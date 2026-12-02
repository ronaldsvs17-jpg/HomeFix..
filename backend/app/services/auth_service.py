"""
Servicio de autenticación: registro, login y verificación por correo.

Flujo de registro seguro:
  1. request_verification: genera token_urlsafe, guarda hash + payload en
     PostgreSQL, envía enlace solo por correo. Nunca se devuelve al cliente.
  2. verify_and_register: valida el token contra el hash en BD, crea la cuenta
     y elimina el registro pendiente.
"""
from __future__ import annotations

import json
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from fastapi import HTTPException, status

from app.models.usuario import RolUsuario
from app.models.verificacion_pendiente import VerificacionPendiente
from app.repositories.usuario_repository import UsuarioRepository
from app.repositories.empresa_repository import EmpresaRepository
from app.repositories.hoja_vida_repository import HojaVidaRepository
from app.schemas.usuario import UsuarioCreate, UsuarioResponse
from app.schemas.empresa import EmpresaCreate
from app.schemas.hoja_vida import HojaVidaCreate
from app.schemas.auth import (
    LoginRequest,
    TokenResponse,
    RequestVerificationResponse,
    VerifyAndRegisterRequest,
    VerifyAndRegisterResponse,
)
from app.core.security import (
    verify_password,
    create_access_token,
    hash_password,
)
from app.core.config import settings
from app.services.email_service import send_verification_email

MAX_VERIFY_ATTEMPTS = 5


def _generate_secure_token() -> str:
    """Token criptográficamente seguro para el enlace de verificación."""
    return secrets.token_urlsafe(32)


class AuthService:
    def __init__(self, db: Session):
        self.db = db
        self.usuario_repo = UsuarioRepository(db)

    def register(self, data: UsuarioCreate):
        if self.usuario_repo.get_by_email(data.email):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="El email ya esta registrado")
        if self.usuario_repo.get_by_documento(data.numero_documento):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="El documento ya esta registrado")

        try:
            usuario = self.usuario_repo.create(data)

            if data.rol_usuario == RolUsuario.CONTRATISTA:
                nit_provisional = f"PROV-{usuario.id_usuario:08d}"
                EmpresaRepository(self.db).create(
                    EmpresaCreate(
                        nombre_empresa=f"{data.nombre} {data.apellido}",
                        nit_empresa=nit_provisional,
                        telefono_empresa=data.telefono,
                        email_empresa=data.email,
                        ubicacion=data.ubicacion,
                    ),
                    id_usuario=usuario.id_usuario,
                )
            elif data.rol_usuario == RolUsuario.EMPLEADO:
                HojaVidaRepository(self.db).create(
                    HojaVidaCreate(url_foto_perfil="https://ejemplo.com/fotos/placeholder.jpg"),
                    id_usuario=usuario.id_usuario,
                )

            self.db.commit()
            self.db.refresh(usuario)
            return usuario
        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No se pudo completar el registro: el teléfono u otro dato único ya está en uso.",
            )
        except HTTPException:
            self.db.rollback()
            raise
        except Exception as e:
            self.db.rollback()
            import traceback
            traceback.print_exc()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"No se pudo completar el registro: {e}",
            )

    def login(self, data: LoginRequest) -> TokenResponse:
        usuario = self.usuario_repo.get_by_email(data.email)
        if not usuario or not verify_password(data.password, usuario.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Correo o contraseña incorrectos",
            )

        token = create_access_token(
            subject=usuario.email,
            extra_claims={"rol": usuario.rol_usuario.value},
        )
        return TokenResponse(access_token=token)

    def request_verification(self, data: UsuarioCreate) -> RequestVerificationResponse:
        """
        Genera token_urlsafe, lo guarda hasheado en PostgreSQL junto con el
        payload de registro, y envía el enlace únicamente por correo.
        """
        email_norm = str(data.email).strip().lower()

        if self.usuario_repo.get_by_email(email_norm):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="El email ya esta registrado",
            )
        if self.usuario_repo.get_by_documento(data.numero_documento):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="El documento ya esta registrado",
            )

        existing = (
            self.db.query(VerificacionPendiente)
            .filter(VerificacionPendiente.email == email_norm)
            .first()
        )
        if existing:
            self.db.delete(existing)
            self.db.flush()

        plain_token = _generate_secure_token()
        token_hash = hash_password(plain_token)
        expires_at = datetime.now(timezone.utc) + timedelta(
            minutes=settings.VERIFICATION_TOKEN_EXPIRE_MINUTES
        )

        payload = data.model_dump(mode="json")
        payload_json = json.dumps(payload, ensure_ascii=False)

        pending = VerificacionPendiente(
            email=email_norm,
            token_hash=token_hash,
            payload_json=payload_json,
            expires_at=expires_at,
            attempts=0,
        )
        self.db.add(pending)
        self.db.commit()

        ok = send_verification_email(
            to_email=email_norm,
            token=plain_token,
            nombre=data.nombre or "",
        )
        if not ok:
            # Si no hay SMTP, dejamos el pendiente y logueamos el enlace (dev)
            if not settings.smtp_configured:
                return RequestVerificationResponse(
                    ok=True,
                    message=(
                        "SMTP no configurado: revisa los logs del servidor para el enlace de verificación. "
                        f"El token caduca en {settings.VERIFICATION_TOKEN_EXPIRE_MINUTES} minutos."
                    ),
                )
            self.db.delete(pending)
            self.db.commit()
            return RequestVerificationResponse(
                ok=False,
                message="No se pudo enviar el correo de verificación. Revisa la configuración SMTP e intenta de nuevo.",
            )

        return RequestVerificationResponse(
            ok=True,
            message=(
                "Te enviamos un enlace de verificación a tu correo electrónico. "
                "Revisa también la carpeta de spam. El enlace caduca en "
                f"{settings.VERIFICATION_TOKEN_EXPIRE_MINUTES} minutos."
            ),
        )

    def resend_verification(self, email: str) -> RequestVerificationResponse:
        """Reenvía el enlace de verificación si hay un registro pendiente vigente."""
        email_norm = str(email).strip().lower()
        pending = (
            self.db.query(VerificacionPendiente)
            .filter(VerificacionPendiente.email == email_norm)
            .first()
        )
        if not pending:
            return RequestVerificationResponse(
                ok=False,
                message="No hay una verificación pendiente para este correo. Regístrate de nuevo.",
            )

        now = datetime.now(timezone.utc)
        expires = pending.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)

        if now > expires:
            self.db.delete(pending)
            self.db.commit()
            return RequestVerificationResponse(
                ok=False,
                message="El registro pendiente expiró. Regístrate de nuevo.",
            )

        try:
            payload_dict = json.loads(pending.payload_json)
            nombre = payload_dict.get("nombre", "")
        except Exception:
            nombre = ""

        plain_token = _generate_secure_token()
        pending.token_hash = hash_password(plain_token)
        pending.expires_at = now + timedelta(minutes=settings.VERIFICATION_TOKEN_EXPIRE_MINUTES)
        pending.attempts = 0
        self.db.commit()

        ok = send_verification_email(to_email=email_norm, token=plain_token, nombre=nombre)
        if not ok and settings.smtp_configured:
            return RequestVerificationResponse(
                ok=False,
                message="No se pudo reenviar el correo. Intenta más tarde.",
            )
        return RequestVerificationResponse(
            ok=True,
            message="Te reenviamos el enlace de verificación. Revisa tu correo (y spam).",
        )

    def verify_by_token(self, token: str) -> VerifyAndRegisterResponse:
        """Valida solo por token (enlace del correo). Busca entre pendientes no expirados."""
        token_clean = str(token).strip()
        if not token_clean or len(token_clean) < 16:
            return VerifyAndRegisterResponse(ok=False, message="Token de verificación inválido.")

        now = datetime.now(timezone.utc)
        candidates = (
            self.db.query(VerificacionPendiente)
            .order_by(VerificacionPendiente.created_at.desc())
            .limit(50)
            .all()
        )

        pending = None
        for row in candidates:
            expires = row.expires_at
            if expires.tzinfo is None:
                expires = expires.replace(tzinfo=timezone.utc)
            if now > expires:
                continue
            if verify_password(token_clean, row.token_hash):
                pending = row
                break

        if not pending:
            return VerifyAndRegisterResponse(
                ok=False,
                message="El enlace no es válido o ya expiró. Solicita uno nuevo o regístrate de nuevo.",
            )

        return self._complete_registration(pending)

    def verify_and_register(self, data: VerifyAndRegisterRequest) -> VerifyAndRegisterResponse:
        """
        Valida el token (con o sin email) y crea la cuenta.
        Si solo viene token, usa verify_by_token.
        """
        token_clean = str(data.token).strip()
        if not token_clean:
            return VerifyAndRegisterResponse(ok=False, message="Token de verificación inválido.")

        # Flujo por enlace: solo token
        if not data.email:
            return self.verify_by_token(token_clean)

        email_norm = str(data.email).strip().lower()
        if len(token_clean) < 4:
            return VerifyAndRegisterResponse(ok=False, message="Token de verificación inválido.")

        pending = (
            self.db.query(VerificacionPendiente)
            .filter(VerificacionPendiente.email == email_norm)
            .first()
        )
        if not pending:
            return VerifyAndRegisterResponse(
                ok=False,
                message="No hay una cuenta pendiente de validación para este correo. Regístrate de nuevo.",
            )

        now = datetime.now(timezone.utc)
        expires = pending.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)

        if now > expires:
            self.db.delete(pending)
            self.db.commit()
            return VerifyAndRegisterResponse(
                ok=False,
                message="El token de validación expiró. Registra la cuenta nuevamente.",
            )

        if pending.attempts >= MAX_VERIFY_ATTEMPTS:
            self.db.delete(pending)
            self.db.commit()
            return VerifyAndRegisterResponse(
                ok=False,
                message="Demasiados intentos fallidos. Registra la cuenta nuevamente.",
            )

        if not verify_password(token_clean, pending.token_hash):
            pending.attempts = (pending.attempts or 0) + 1
            self.db.commit()
            remaining = MAX_VERIFY_ATTEMPTS - pending.attempts
            return VerifyAndRegisterResponse(
                ok=False,
                message=f"El token de validación no es correcto. Te quedan {remaining} intentos.",
            )

        return self._complete_registration(pending)

    def _complete_registration(self, pending: VerificacionPendiente) -> VerifyAndRegisterResponse:
        try:
            payload_dict = json.loads(pending.payload_json)
            create_data = UsuarioCreate.model_validate(payload_dict)
        except Exception:
            self.db.delete(pending)
            self.db.commit()
            return VerifyAndRegisterResponse(
                ok=False,
                message="Los datos del registro pendiente están corruptos. Regístrate de nuevo.",
            )

        try:
            usuario = self.register(create_data)
        except HTTPException as e:
            self.db.delete(pending)
            self.db.commit()
            return VerifyAndRegisterResponse(
                ok=False,
                message=e.detail if isinstance(e.detail, str) else "No se pudo crear la cuenta.",
            )

        self.db.delete(pending)
        self.db.commit()

        access_token = create_access_token(
            subject=usuario.email,
            extra_claims={"rol": usuario.rol_usuario.value},
        )

        return VerifyAndRegisterResponse(
            ok=True,
            message="Cuenta validada correctamente.",
            access_token=access_token,
            usuario=UsuarioResponse.model_validate(usuario),
        )

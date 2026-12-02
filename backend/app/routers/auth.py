"""Endpoints de autenticacion: registro con verificacion por correo, login y usuario actual."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.usuario import UsuarioCreate, UsuarioResponse
from app.schemas.auth import (
    LoginRequest,
    TokenResponse,
    RequestVerificationResponse,
    VerifyAndRegisterRequest,
    VerifyAndRegisterResponse,
    ResendVerificationRequest,
    SendVerificationTokenRequest,
    SendVerificationTokenResponse,
)
from app.services.auth_service import AuthService
from app.services.email_service import send_verification_email
from app.core.dependencies import get_current_user

router = APIRouter(prefix="/auth", tags=["Autenticacion"])


@router.post(
    "/request-verification",
    response_model=RequestVerificationResponse,
    summary="Solicita verificación por correo (genera token y envía enlace)",
)
def request_verification(data: UsuarioCreate, db: Session = Depends(get_db)):
    return AuthService(db).request_verification(data)


@router.post(
    "/verify-and-register",
    response_model=VerifyAndRegisterResponse,
    summary="Valida el token del enlace/correo y crea la cuenta",
)
def verify_and_register(data: VerifyAndRegisterRequest, db: Session = Depends(get_db)):
    return AuthService(db).verify_and_register(data)


@router.post(
    "/resend-verification",
    response_model=RequestVerificationResponse,
    summary="Reenvía el enlace de verificación a un correo pendiente",
)
def resend_verification(data: ResendVerificationRequest, db: Session = Depends(get_db)):
    return AuthService(db).resend_verification(str(data.email))


@router.post("/register", response_model=UsuarioResponse, status_code=201)
def register(data: UsuarioCreate, db: Session = Depends(get_db)):
    """Registro directo (uso interno / legacy). Preferir request-verification + verify-and-register."""
    return AuthService(db).register(data)


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    return AuthService(db).login(data)


@router.get("/me", response_model=UsuarioResponse)
def me(usuario=Depends(get_current_user)):
    return usuario


@router.post(
    "/send-verification-token",
    response_model=SendVerificationTokenResponse,
    summary="[Legacy] Envía un token ya generado por el cliente",
    deprecated=True,
)
def send_verification_token(data: SendVerificationTokenRequest):
    if not data.token or len(data.token.strip()) < 4:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Token de verificación inválido",
        )

    ok = send_verification_email(
        to_email=str(data.email),
        token=data.token.strip(),
        nombre=data.nombre or "",
    )
    if ok:
        return SendVerificationTokenResponse(
            ok=True,
            message="Te enviamos el enlace de verificación a tu correo electrónico. Revisa también la carpeta de spam.",
        )
    return SendVerificationTokenResponse(
        ok=False,
        message="No se pudo enviar el correo. Revisa la configuración SMTP o los logs del servidor.",
    )

"""Schemas Pydantic para autenticacion."""
from typing import Optional

from pydantic import BaseModel, EmailStr

from app.schemas.usuario import UsuarioResponse


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class RequestVerificationResponse(BaseModel):
    ok: bool
    message: str


class VerifyAndRegisterRequest(BaseModel):
    """Email es opcional cuando se verifica por enlace (solo token)."""
    token: str
    email: Optional[EmailStr] = None


class VerifyAndRegisterResponse(BaseModel):
    ok: bool
    message: str
    access_token: Optional[str] = None
    usuario: Optional[UsuarioResponse] = None


class ResendVerificationRequest(BaseModel):
    email: EmailStr


class SendVerificationTokenRequest(BaseModel):
    email: EmailStr
    token: str
    nombre: str = ""


class SendVerificationTokenResponse(BaseModel):
    ok: bool
    message: str

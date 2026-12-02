"""
Envío de correos electrónicos (API HTTP SendGrid / SMTP).
"""
from __future__ import annotations

import json
import logging
import smtplib
import urllib.error
import urllib.request
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from app.core.config import settings

logger = logging.getLogger(__name__)

SENDGRID_API_URL = "https://api.sendgrid.com/v3/mail/send"


def _send_via_sendgrid_api(to_email: str, subject: str, body_text: str, body_html: str) -> bool:
    """Envía el correo usando la API REST de SendGrid por HTTPS (puerto 443)."""
    payload = {
        "personalizations": [{"to": [{"email": to_email}]}],
        "from": {
            "email": settings.EMAIL_FROM,
            "name": settings.EMAIL_FROM_NAME,
        },
        "subject": subject,
        "content": [
            {"type": "text/plain", "value": body_text},
            {"type": "text/html", "value": body_html},
        ],
    }

    req = urllib.request.Request(
        SENDGRID_API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {settings.SMTP_PASSWORD.strip()}",
            "Content-Type": "application/json",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            if resp.status in (200, 202):
                logger.info("Correo de verificación enviado vía SendGrid API a %s", to_email)
                return True
            logger.error("SendGrid API devolvió estado inesperado %s para %s", resp.status, to_email)
            return False
    except urllib.error.HTTPError as e:
        error_body = e.read().decode("utf-8", errors="replace")
        logger.error("Error HTTP SendGrid (%s) enviando a %s: %s", e.code, to_email, error_body)
        return False
    except Exception as e:
        logger.exception("Error conectando con SendGrid API para %s: %s", to_email, e)
        return False


def send_verification_email(to_email: str, token: str, nombre: str = "") -> bool:
    """
    Envía enlace de verificación al correo del usuario.
    Devuelve True si el correo se envió correctamente; False si falló.
    Nunca traga excepciones: siempre se registran en el log.
    """
    verify_url = f"{settings.FRONTEND_URL.rstrip('/')}/verificar-correo?token={token}"
    subject = "HomeFix – Verifica tu correo"
    saludo = f"Hola {nombre}," if nombre else "Hola,"
    expire = settings.VERIFICATION_TOKEN_EXPIRE_MINUTES

    body_text = (
        f"{saludo}\n\n"
        f"Para activar tu cuenta en HomeFix, abre este enlace:\n\n"
        f"{verify_url}\n\n"
        f"El enlace caduca en {expire} minutos.\n\n"
        f"Si no solicitaste esta cuenta, ignora este correo.\n\n"
        f"— El equipo de HomeFix"
    )
    body_html = f"""
    <html>
      <body style="font-family: sans-serif; line-height: 1.5; color: #0A1F18;">
        <p>{saludo}</p>
        <p>Para activar tu cuenta en <strong>HomeFix</strong>, haz clic en el botón:</p>
        <p style="margin: 24px 0;">
          <a href="{verify_url}"
             style="background:#078055;color:#fff;padding:12px 24px;border-radius:10px;
                    text-decoration:none;font-weight:700;display:inline-block;">
            Verificar correo
          </a>
        </p>
        <p style="font-size:13px;color:#4F645B;">
          O copia y pega este enlace en el navegador:<br>
          <a href="{verify_url}">{verify_url}</a>
        </p>
        <p>Caduca en <strong>{expire} minutos</strong>.</p>
        <p style="color:#666;">Si no solicitaste esta cuenta, ignora este correo.</p>
        <p>— El equipo de HomeFix</p>
      </body>
    </html>
    """

    if not settings.smtp_configured:
        logger.error(
            "SMTP/SendGrid no configurado (SMTP_HOST/USER/PASSWORD/EMAIL_FROM). "
            "No se pudo enviar verificación a %s. Enlace de desarrollo: %s",

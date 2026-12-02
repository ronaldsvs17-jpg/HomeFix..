"""
Envío de correos electrónicos (SMTP / SendGrid).
"""
from __future__ import annotations

import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Optional

from app.core.config import settings

logger = logging.getLogger(__name__)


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
            "SMTP no configurado (SMTP_HOST/USER/PASSWORD/EMAIL_FROM). "
            "No se pudo enviar verificación a %s. Enlace de desarrollo: %s",
            to_email,
            verify_url,
        )
        # En desarrollo sin SMTP, imprimir el enlace para pruebas locales
        print(f"[DEV] Verificación para {to_email}: {verify_url}")
        return False

    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM}>"
        msg["To"] = to_email
        msg.attach(MIMEText(body_text, "plain", "utf-8"))
        msg.attach(MIMEText(body_html, "html", "utf-8"))

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=30) as server:
            server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.sendmail(settings.EMAIL_FROM, [to_email], msg.as_string())

        logger.info("Correo de verificación enviado a %s", to_email)
        return True
    except Exception as e:
        logger.exception("Error enviando correo de verificación a %s: %s", to_email, e)
        return False

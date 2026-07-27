"""Send transactional email via Gmail SMTP (configured in Settings)."""

import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from settings_store import load_settings, password_reset_available, smtp_config_from_settings


def smtp_configured() -> bool:
    return password_reset_available()


def send_password_reset_email(*, to_email: str, staff_name: str, token: str) -> None:
    settings = load_settings()
    if not password_reset_available(settings):
        raise RuntimeError(
            'PIN reset email is not configured. Ask a manager to enable it in Settings → PIN Reset.'
        )

    cfg = smtp_config_from_settings(settings)
    reset_url = f"{cfg['app_url']}/reset-password?token={token}"
    subject = 'Kids Collection POS — Reset your PIN'
    text = (
        f"Hello {staff_name},\n\n"
        f"Use this link to reset your POS PIN (expires in 1 hour):\n{reset_url}\n\n"
        "If you did not request this, ignore this email.\n"
    )
    html = f"""
    <p>Hello <strong>{staff_name}</strong>,</p>
    <p>Click below to reset your POS PIN. This link expires in <strong>1 hour</strong>.</p>
    <p><a href="{reset_url}">Reset PIN</a></p>
    <p style="color:#666;font-size:12px">If you did not request this, ignore this email.</p>
    """

    msg = MIMEMultipart('alternative')
    msg['Subject'] = subject
    msg['From'] = cfg['from_addr']
    msg['To'] = to_email
    msg.attach(MIMEText(text, 'plain'))
    msg.attach(MIMEText(html, 'html'))

    with smtplib.SMTP(cfg['host'], cfg['port']) as server:
        server.starttls()
        server.login(cfg['user'], cfg['password'])
        server.sendmail(cfg['from_addr'], [to_email], msg.as_string())

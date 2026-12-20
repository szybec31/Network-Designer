"""Wysyłka e-maili (Gmail SMTP z hasłem aplikacji)."""
import logging
import os
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger(__name__)

SENDER_EMAIL = os.getenv("sender")
APP_PASSWORD = os.getenv("app_key")  # hasło aplikacji Gmail

_HTML_TEMPLATE = """
<html>
  <body style="font-family: Arial, sans-serif; color: #333;">
    <h2 style="color: #007BFF;">{title}</h2>
    {body}
    <hr>
    <p style="font-size: 12px; color: gray;">Jeśli to nie Ty, zignoruj tę wiadomość.</p>
  </body>
</html>
"""


def send_email(receiver, subject, title, text_body, html_body):
    """Wysyła wiadomość w wersji tekstowej i HTML. Zgłasza wyjątek przy błędzie SMTP."""
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = SENDER_EMAIL
    msg["To"] = str(receiver)
    msg.attach(MIMEText(text_body, "plain"))
    msg.attach(MIMEText(_HTML_TEMPLATE.format(title=title, body=html_body), "html"))

    with smtplib.SMTP("smtp.gmail.com", 587) as server:
        server.starttls()
        server.login(SENDER_EMAIL, APP_PASSWORD)
        server.sendmail(SENDER_EMAIL, str(receiver), msg.as_string())

    logger.info("Wysłano e-mail '%s' do %s", subject, receiver)


def send_verification_code(receiver, code):
    send_email(
        receiver,
        subject="Network Designer – kod weryfikacyjny",
        title="Twój kod weryfikacyjny",
        text_body=f"Twój kod weryfikacyjny: {code}",
        html_body=(
            f'<p><b>Twój kod:</b> <span style="font-size: 20px; color: red;">{code}</span></p>'
            "<p>Użyj go, aby potwierdzić swoją tożsamość.</p>"
        ),
    )


def send_activation_link(receiver, link):
    send_email(
        receiver,
        subject="Network Designer – aktywacja konta",
        title="Aktywacja konta",
        text_body=f"Link aktywacyjny: {link}",
        html_body=f'<p>Kliknij, aby aktywować konto: <a href="{link}">aktywuj konto</a></p>',
    )

import secrets
import string

_ALPHABET = string.ascii_letters + string.digits + "!@#$%"


def generate_verify_code():
    """Losowy kod weryfikacyjny 2FA o długości 5–10 znaków."""
    length = 5 + secrets.randbelow(6)
    return "".join(secrets.choice(_ALPHABET) for _ in range(length))

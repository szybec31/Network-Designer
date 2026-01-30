import re
from django.core.exceptions import ValidationError
from django.utils.translation import gettext as _
from PIL import Image

class CustomPasswordValidator:
    def __init__(self, min_length=8):
        self.min_length = min_length
    def validate(self, password, user=None):
        if len(password) < self.min_length:
            raise ValidationError(
                _(f"Hasło musi mieć co najmniej {self.min_length} znaków."),
                code="password_too_short"
            )
        if not re.findall(r'[A-Z]', password):
            raise ValidationError(_("Hasło musi zawierać co najmniej 1 wielką literę."), code="password_no_upper")
        if not re.findall(r'[a-z]', password):
            raise ValidationError(_("Hasło musi zawierać co najmniej 1 małą literę."), code="password_no_lower")
        if not re.findall(r'[0-9]', password):
            raise ValidationError(_("Hasło musi zawierać co najmniej 1 cyfrę."), code="password_no_digit")
        if not re.findall(r'[^\w\s]', password): # wszystko, co nie jest literą, cyfrą ani spacją
            raise ValidationError(_("Hasło musi zawierać co najmniej 1 znak specjalny (np. @, $, !, %, *, ?, &)."), code="password_no_symbol")

    def get_help_text(self):
        return _("Hasło musi zawierać wielką literę, cyfrę i znak specjalny.")


def validate_image_size(image, max_mb=15):
    limit = max_mb * 1024 * 1024
    if image.size > limit:
        raise ValidationError(
            f"Maksymalny rozmiar pliku to {max_mb} MB."
        )

def validate_image_type(image):
    try:
        img = Image.open(image)
        img.verify()
    except Exception:
        raise ValidationError("Nieprawidłowy plik obrazu.")

    if img.format not in ["PNG", "JPEG", "JPG"]:
        raise ValidationError("Dozwolone formaty: PNG, JPG, JPEG.")
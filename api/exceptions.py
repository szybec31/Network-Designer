"""
Jednolity format błędów API.

Każda odpowiedź z błędem ma postać:
    {"detail": "<komunikat po polsku>", "code": "<stały kod błędu>"}

Błędy walidacji formularzy dodatkowo zawierają błędy poszczególnych pól:
    {"detail": "Niepoprawne dane.", "code": "validation_error",
     "fields": {"password": ["..."], "email": ["..."]}}

Frontend może tłumaczyć komunikaty po polu `code`, a `detail` służy jako tekst zapasowy.
"""
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.views import exception_handler


class ApiError(APIException):
    """Błąd aplikacji z własnym kodem i statusem HTTP."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "Wystąpił błąd."
    default_code = "error"

    def __init__(self, detail=None, code=None, status_code=None):
        if status_code is not None:
            self.status_code = status_code
        super().__init__(detail, code)


class NotFound(ApiError):
    status_code = status.HTTP_404_NOT_FOUND
    default_detail = "Nie znaleziono zasobu."
    default_code = "not_found"


class Forbidden(ApiError):
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "Brak dostępu."
    default_code = "forbidden"


def _first_code(detail):
    """Zwraca kod pierwszego błędu z (zagnieżdżonej) struktury ErrorDetail."""
    if isinstance(detail, list):
        return _first_code(detail[0]) if detail else None
    if isinstance(detail, dict):
        return _first_code(next(iter(detail.values()))) if detail else None
    return getattr(detail, "code", None)


def _plain(detail):
    """Zamienia ErrorDetail na zwykłe stringi (zachowując strukturę list/słowników)."""
    if isinstance(detail, list):
        return [_plain(item) for item in detail]
    if isinstance(detail, dict):
        return {key: _plain(value) for key, value in detail.items()}
    return str(detail)


def api_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return None  # nieobsłużony wyjątek -> 500 z Django

    if isinstance(exc, ValidationError) and isinstance(exc.detail, dict):
        fields = _plain(exc.detail)
        non_field = fields.pop("non_field_errors", None)
        response.data = {
            "detail": non_field[0] if non_field else "Niepoprawne dane.",
            "code": "validation_error",
            "fields": fields,
        }
        return response

    detail = getattr(exc, "detail", response.data)
    if isinstance(detail, dict) and "detail" in detail:
        # np. błędy simplejwt: {"detail": ..., "code": ..., "messages": [...]}
        code = detail.get("code") or _first_code(detail["detail"])
        detail = detail["detail"]
    else:
        code = _first_code(detail)

    if isinstance(detail, list):
        detail = detail[0] if detail else ""

    response.data = {"detail": str(detail), "code": str(code or "error")}
    return response

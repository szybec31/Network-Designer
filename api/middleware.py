"""
Middleware działające po obsłużeniu żądania.

DRF przypisuje użytkownika z tokenu JWT także do żądania Django
(Request.user -> _request.user), więc po wykonaniu widoku request.user
jest już zalogowanym użytkownikiem.
"""
import logging

from django.utils.timezone import now

from .models import EndpointLog

logger = logging.getLogger(__name__)

SKIPPED_PREFIXES = ("/static", "/media", "/admin")


def _authenticated_user(request):
    user = getattr(request, "user", None)
    return user if user is not None and user.is_authenticated else None


class EndpointLoggingMiddleware:
    """Zapisuje każde wywołanie endpointu do tabeli EndpointLog."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)

        if not request.path.startswith(SKIPPED_PREFIXES):
            try:
                EndpointLog.objects.create(
                    user=_authenticated_user(request),
                    method=request.method,
                    path=request.path[:255],
                    status_code=response.status_code,
                )
            except Exception:
                # błąd zapisu logu nie może blokować odpowiedzi
                logger.exception("Nie udało się zapisać logu endpointu")

        return response


class LastSeenMiddleware:
    """Aktualizuje znacznik ostatniej aktywności zalogowanego użytkownika."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)

        user = _authenticated_user(request)
        if user is not None:
            user.last_seen = now()
            user.save(update_fields=["last_seen"])

        return response

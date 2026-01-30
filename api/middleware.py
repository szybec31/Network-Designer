from django.utils.timezone import now
from .models import EndpointLog
from django.utils import timezone

def get_user(request):
    user = getattr(request, "user", None)
    return user if user and user.is_authenticated else None

class EndpointLoggingMiddleware:
    """
    Middleware zapisujący każde wywołanie endpointu do bazy danych.
    """
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)

        # pomiń statyczne ścieżki i panel admina
        skip_paths = ["/static", "/media", "/admin"]
        if any(skip in request.path for skip in skip_paths):
            return response

        try:
            EndpointLog.objects.create(
                user=get_user(request),
                method=request.method,
                path=request.path,
                status_code=response.status_code,
                timestamp=now()
            )
        except Exception as e:
            # nie blokuj requesta, jeśli coś pójdzie nie tak
            print(f"[EndpointLoggingMiddleware] Błąd przy zapisie logu: {e}")

        return response


class LastSeenMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)

        if request.user.is_authenticated:
            request.user.last_seen = timezone.now()
            request.user.save(update_fields=["last_seen"])

        return response
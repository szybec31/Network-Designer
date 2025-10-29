import logging
from django.utils.timezone import now
import os
import json

def get_username(request):
    user = getattr(request, "user", None)
    return getattr(user, "username", "Anonymous") if user and user.is_authenticated else "Anonymous"

# zapisywanie logow logowania uzytkownikow
class LoggingMiddleware:
    def __init__(self, get_response, logger_name, skip_paths=None, include_time=False):
        self.get_response = get_response
        self.logger = logging.getLogger(logger_name)
        self.skip_paths = skip_paths or []
        self.include_time = include_time

    def __call__(self, request):
        response = self.get_response(request)

        if any(skip in request.path for skip in self.skip_paths):
            return response

        username = get_username(request)
        path = request.path
        msg = f"{request.method} {path} | user={username} | status={response.status_code}"
        if self.include_time:
            msg = f"{now()} | {msg}"

        self.logger.info(msg)
        return response
# zapisywanie wywolywania endpointow uzytkownikow
class EndpointLoggingMiddleware(LoggingMiddleware):
    def __init__(self, get_response):
        super().__init__(
            get_response,
            logger_name="endpoint_logger",
            skip_paths=["/login", "/token", "/activate", "/google"]
        )

stats_logger = logging.getLogger("stats_logger")

# liczenie wywołań endpointów
STATS_FILE = "logs/stats.json"
endpoint_counters = {}


class EndpointStatsMiddleware:

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)

        skip_paths = ["/token", "/activate", "/google", "/admin", "/static", "/media"]
        if any(skip in request.path for skip in skip_paths):
            return response

        path = request.path
        method = request.method.upper()
        key = f"[{method}] {path}"

        username = getattr(request.user, "username", "Anonymous") \
            if getattr(request, "user", None) and request.user.is_authenticated else "Anonymous"

        # Aktualizacja danych
        if key not in endpoint_counters:
            endpoint_counters[key] = {
                "count": 1,
                "last_user": username,
                "last_called": now().strftime("%Y-%m-%d %H:%M:%S")
            }
        else:
            endpoint_counters[key]["count"] += 1
            endpoint_counters[key]["last_user"] = username
            endpoint_counters[key]["last_called"] = now().strftime("%Y-%m-%d %H:%M:%S")

        # Zapis do pliku JSON
        os.makedirs(os.path.dirname(STATS_FILE), exist_ok=True)
        with open(STATS_FILE, "w", encoding="utf-8") as f:
            json.dump(endpoint_counters, f, ensure_ascii=False, indent=4)

        return response

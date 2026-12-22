"""
ASGI – HTTP (Django) i WebSocket (Django Channels, współpraca na żywo).

Lokalnie `manage.py runserver` uruchamia ten plik przez Daphne (aplikacja "daphne"
w INSTALLED_APPS). Na serwerze: `daphne Network_Designer.asgi:application`
(albo uvicorn) – patrz README.
"""
import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Network_Designer.settings")

# najpierw Django, dopiero potem import kodu, który używa modeli
django_asgi_app = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter  # noqa: E402
from channels.security.websocket import OriginValidator  # noqa: E402
from django.conf import settings  # noqa: E402

from api.live.routing import websocket_urlpatterns  # noqa: E402

application = ProtocolTypeRouter({
    "http": django_asgi_app,
    # uwierzytelnianie tokenem JWT odbywa się w pierwszej wiadomości (api/live/consumers.py)
    "websocket": OriginValidator(URLRouter(websocket_urlpatterns), settings.WEBSOCKET_ALLOWED_ORIGINS),
})

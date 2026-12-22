"""
Połączenie WebSocket (ws/live/) – jedno na kartę przeglądarki.

Klient -> serwer:
    {"type": "auth", "token": "<JWT access>"}          pierwsza wiadomość, wymagana
    {"type": "join", "project": 5}                     otwarcie projektu (obecność + zdarzenia)
    {"type": "leave"}                                  wyjście z projektu
    {"type": "location", "module": "vlan"}             w którym module jest użytkownik
    {"type": "subscribe", "module": "vlan"}            prośba o aktualny stan modułu
    {"type": "ops", "module": "vlan", "ops": [...], "client_id": "...", "batch": 3}
    {"type": "ping"}

Serwer -> klient:
    ready, joined, snapshot, ops (z wersją), rejected, presence, event, error, pong
"""
import asyncio
import logging

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken

from api.live import broadcast
from api.live.documents import LiveError, apply_module_ops, snapshot
from api.models import Projects, UserModel

logger = logging.getLogger(__name__)

AUTH_TIMEOUT = 10  # s na przesłanie tokenu po połączeniu
CLOSE_UNAUTHORIZED = 4401


@database_sync_to_async
def _user_from_token(token):
    try:
        user_id = AccessToken(token)["user_id"]
    except (TokenError, KeyError, TypeError):
        return None
    return UserModel.objects.filter(pk=user_id, is_active=True).first()


@database_sync_to_async
def _project_role(project_id, user):
    from api.views.common import project_role

    project = Projects.objects.filter(pk=project_id).first()
    return project_role(project, user) if project else None


@database_sync_to_async
def _snapshot(project_id, module):
    project = Projects.objects.filter(pk=project_id).first()
    return snapshot(project, module) if project else None


class LiveConsumer(AsyncJsonWebsocketConsumer):

    async def connect(self):
        self.user = None
        self.project_id = None
        self.role = None
        self.module = None
        await self.accept()
        self._auth_timer = asyncio.ensure_future(self._close_if_not_authenticated())

    async def _close_if_not_authenticated(self):
        await asyncio.sleep(AUTH_TIMEOUT)
        if self.user is None:
            await self.close(code=CLOSE_UNAUTHORIZED)

    async def disconnect(self, code):
        if getattr(self, "_auth_timer", None):
            self._auth_timer.cancel()
        await self._leave_project()
        if self.user is not None:
            await self.channel_layer.group_discard(broadcast.user_group(self.user.id), self.channel_name)

    # --- wiadomości od klienta ---

    async def receive_json(self, content, **kwargs):
        if not isinstance(content, dict):
            return
        kind = content.get("type")

        if kind == "ping":
            await self.send_json({"type": "pong"})
            return

        if kind == "auth":
            await self._authenticate(content.get("token"))
            return

        if self.user is None:
            await self.send_json({"type": "error", "code": "not_authenticated", "detail": "Brak uwierzytelnienia."})
            return

        handlers = {
            "join": self._join,
            "leave": lambda _: self._leave_project(),
            "location": self._location,
            "subscribe": self._subscribe,
            "ops": self._ops,
        }
        handler = handlers.get(kind)
        if handler is not None:
            await handler(content)

    async def _authenticate(self, token):
        user = await _user_from_token(token) if isinstance(token, str) else None
        if user is None:
            await self.send_json({"type": "error", "code": "session_expired", "detail": "Sesja wygasła."})
            await self.close(code=CLOSE_UNAUTHORIZED)
            return
        if self.user is None:
            await self.channel_layer.group_add(broadcast.user_group(user.id), self.channel_name)
        self.user = user
        await self.send_json({"type": "ready", "user": self._user_info()})

    async def _join(self, content):
        project_id = content.get("project")
        if not isinstance(project_id, int):
            return
        if project_id == self.project_id:
            await self.send_json({"type": "joined", "project": project_id, "role": self.role})
            return

        await self._leave_project()
        role = await _project_role(project_id, self.user)
        if role is None:
            await self.send_json({"type": "error", "code": "project_forbidden",
                                  "detail": "Brak dostępu do tego projektu.", "project": project_id})
            return

        self.project_id = project_id
        self.role = role
        self.module = None
        await self.channel_layer.group_add(broadcast.project_group(project_id), self.channel_name)
        await self.send_json({"type": "joined", "project": project_id, "role": role})
        await self._presence("join")

    async def _leave_project(self):
        if self.project_id is None:
            return
        await self._presence("leave")
        await self.channel_layer.group_discard(broadcast.project_group(self.project_id), self.channel_name)
        self.project_id = None
        self.role = None
        self.module = None

    async def _location(self, content):
        module = content.get("module")
        self.module = module if isinstance(module, str) and len(module) <= 50 else None
        if self.project_id is not None:
            await self._presence("update")

    async def _subscribe(self, content):
        module = content.get("module")
        if self.project_id is None or not isinstance(module, str):
            return
        try:
            data = await _snapshot(self.project_id, module)
        except LiveError as e:
            await self.send_json({"type": "error", "code": e.code, "detail": e.detail, "module": module})
            return
        if data is not None:
            await self.send_json({"type": "snapshot", **data})

    async def _ops(self, content):
        module = content.get("module")
        batch = content.get("batch")
        if self.project_id is None:
            return
        try:
            await database_sync_to_async(apply_module_ops)(
                self.project_id, module, content.get("ops"), self.user,
                client_id=content.get("client_id"), batch=batch,
            )
        except LiveError as e:
            await self.send_json({"type": "rejected", "module": module, "batch": batch,
                                  "code": e.code, "detail": e.detail})
        # potwierdzenie przychodzi razem z rozesłaną operacją (pola client_id i batch)

    # --- obecność ---

    def _user_info(self):
        return {"id": self.user.id, "username": self.user.username}

    def _presence_message(self, action):
        return {"type": "presence", "action": action, "conn": self.channel_name,
                "user": self._user_info(), "module": self.module}

    async def _presence(self, action):
        await self.channel_layer.group_send(broadcast.project_group(self.project_id),
                                            self._presence_message(action))

    async def presence(self, event):
        """Zdarzenie obecności od innego połączenia w projekcie."""
        if event["conn"] == self.channel_name or self.project_id is None:
            return
        await self.send_json({key: event[key] for key in ("type", "action", "conn", "user", "module")})
        if event["action"] == "join":
            # nowa osoba w projekcie dowiaduje się, kto już w nim jest
            await self.channel_layer.send(event["conn"], self._presence_message("here"))

    # --- zdarzenia rozsyłane przez broadcast ---

    async def forward(self, event):
        message = event["message"]
        if message.get("type") == "event":
            name = message.get("event")
            target = message.get("project")
            if name == "access.changed" and target == self.project_id:
                if message.get("role") is None:
                    await self._leave_project()
                else:
                    self.role = message["role"]
            elif name == "project.deleted" and target == self.project_id:
                await self.channel_layer.group_discard(broadcast.project_group(self.project_id), self.channel_name)
                self.project_id = None
                self.role = None
        await self.send_json(message)

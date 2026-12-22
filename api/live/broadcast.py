"""
Rozsyłanie zdarzeń do połączeń WebSocket.

Grupy kanałów:
    project_<id>  – wszystkie karty, w których otwarty jest dany projekt,
    user_<id>     – wszystkie karty zalogowanego użytkownika (zaproszenia, udostępnienia).

Wywołuj po zatwierdzeniu transakcji (transaction.on_commit), żeby nikt nie dostał
informacji o zmianie, która ostatecznie nie została zapisana.
"""
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction

logger = logging.getLogger(__name__)


def project_group(project_id):
    return f"project_{project_id}"


def user_group(user_id):
    return f"user_{user_id}"


def _send(group, message):
    layer = get_channel_layer()
    if layer is None:
        return
    try:
        async_to_sync(layer.group_send)(group, {"type": "forward", "message": message})
    except Exception:
        # brak połączenia z warstwą kanałów nie może psuć zapisu danych
        logger.exception("Nie udało się rozesłać zdarzenia do grupy %s", group)


def to_project(project_id, message):
    _send(project_group(project_id), message)


def to_user(user_id, message):
    _send(user_group(user_id), message)


def project_event(project_id, event, **data):
    """Zdarzenie w projekcie, np. "project.updated", "buildings.changed" (wysyłane po commit)."""
    message = {"type": "event", "event": event, **data}
    transaction.on_commit(lambda: to_project(project_id, message))


def user_event(user_ids, event, **data):
    """Zdarzenie dla wskazanych użytkowników, np. "friends.changed", "projects.changed"."""
    message = {"type": "event", "event": event, **data}
    ids = list(user_ids)
    transaction.on_commit(lambda: [to_user(user_id, message) for user_id in ids])

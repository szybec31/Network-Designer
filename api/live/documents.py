"""
Moduły projektu edytowane na żywo.

Każdy moduł to jeden dokument JSON w modelu Projects z własnym numerem wersji
(Projects.live_versions). Każda zmiana – operacje z WebSocketu albo zapis przez REST –
przechodzi przez apply_module_ops() / replace_module(): w transakcji z blokadą wiersza
zwiększa wersję, a po zatwierdzeniu transakcji rozsyła zmianę do wszystkich osób w projekcie.
"""
import json

from django.db import transaction

from api.exceptions import ApiError
from api.live import broadcast
from api.live.ops import OpError, apply_ops
from api.models import Projects

MAX_DOCUMENT_BYTES = 2 * 1024 * 1024


def _list():
    return []


def _dict():
    return {}


# moduł -> (pole w Projects, wartość domyślna, wymagany typ dokumentu)
MODULES = {
    "cost": ("cost_estimate", _list, list),
    "vlan": ("vlan", _list, list),
    "ipv4": ("ipv4", _list, list),
    "devices": ("devices", _list, list),
    "topology": ("topology", _dict, dict),
}


class LiveError(Exception):
    """Zmiana odrzucona; `code` i `detail` w formacie błędów API."""

    def __init__(self, detail, code):
        super().__init__(detail)
        self.detail = detail
        self.code = code


def _spec(module):
    try:
        return MODULES[module]
    except KeyError:
        raise LiveError("Nieznany moduł.", "unknown_module")


def module_data(project, module):
    field, default, _ = _spec(module)
    value = getattr(project, field)
    return default() if value is None else value


def module_version(project, module):
    return (project.live_versions or {}).get(module, 0)


def snapshot(project, module):
    return {"module": module, "data": module_data(project, module), "version": module_version(project, module)}


def _validate(module, data):
    _, _, kind = _spec(module)
    if not isinstance(data, kind):
        raise LiveError("Niepoprawny format danych modułu.", "invalid_format")
    if len(json.dumps(data, ensure_ascii=False).encode("utf-8")) > MAX_DOCUMENT_BYTES:
        raise LiveError("Dane modułu są zbyt duże.", "document_too_large")


def _save(project, module, data, user, ops, client_id=None, batch=None):
    """Zapisuje dokument z nową wersją i planuje rozesłanie zmiany po zatwierdzeniu transakcji."""
    field, _, _ = _spec(module)
    versions = dict(project.live_versions or {})
    version = versions.get(module, 0) + 1
    versions[module] = version

    setattr(project, field, data)
    project.live_versions = versions
    project.save(update_fields=[field, "live_versions"])

    message = {
        "type": "ops",
        "module": module,
        "ops": ops,
        "version": version,
        "client_id": client_id,
        "batch": batch,
        "by": {"id": user.id, "username": user.username},
    }
    project_id = project.pk
    transaction.on_commit(lambda: broadcast.to_project(project_id, message))
    return version


def apply_module_ops(project_id, module, ops, user, client_id=None, batch=None):
    """Stosuje operacje z WebSocketu; zwraca nową wersję. Sprawdza prawo do edycji."""
    from api.views.common import check_access, project_role  # unikamy cyklicznego importu

    _spec(module)
    with transaction.atomic():
        project = Projects.objects.select_for_update().filter(pk=project_id).first()
        if project is None:
            raise LiveError("Projekt nie istnieje.", "project_not_found")
        try:
            check_access(project_role(project, user), "write")
        except ApiError as e:
            raise LiveError(str(e.detail), e.get_codes())

        try:
            data = apply_ops(module_data(project, module), ops)
        except OpError as e:
            raise LiveError(str(e), "invalid_ops")
        _validate(module, data)
        return _save(project, module, data, user, ops, client_id, batch)


def replace_module(project, module, data, user):
    """Zapis całego modułu przez REST (PUT/POST); zwraca zapisane dane."""
    try:
        _validate(module, data)
    except LiveError as e:
        raise ApiError(e.detail, e.code)

    with transaction.atomic():
        locked = Projects.objects.select_for_update().get(pk=project.pk)
        _save(locked, module, data, user, [{"op": "set", "path": [], "value": data}])
    return data

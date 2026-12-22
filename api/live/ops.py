"""
Operacje na dokumentach JSON edytowanych na żywo.

Ten sam algorytm jest zaimplementowany we frontendzie (frontend/src/live/ops.js) –
oba muszą działać identycznie, bo serwer i każda przeglądarka stosują te same
operacje w tej samej kolejności i w ten sposób dochodzą do tego samego stanu.

Ścieżka (path) to lista segmentów:
    "klucz"                  – pole obiektu,
    3                        – indeks w tablicy,
    {"by": "id", "eq": 7}    – element tablicy, którego pole `by` ma wartość `eq`.

Operacje:
    {"op": "set",    "path": [...], "value": X}      – ustawia wartość (pusta ścieżka = cały dokument),
    {"op": "del",    "path": [...]}                  – usuwa pole obiektu / element tablicy,
    {"op": "insert", "path": [...], "index": i, "value": X, "by": "id"}
                                                     – wstawia element do tablicy pod `path`;
                                                       gdy podano `by` i element o tym kluczu już
                                                       istnieje, zostaje on zastąpiony,
    {"op": "remove", "path": [...], "by": "id", "eq": 7}  lub  {"op": "remove", "path": [...], "index": i}
                                                     – usuwa element tablicy.

Operacja odwołująca się do elementu, którego już nie ma (np. usuniętego w międzyczasie
przez inną osobę), jest pomijana – tak samo po obu stronach.
"""
import copy

MAX_OPS_PER_BATCH = 500
MAX_PATH_DEPTH = 16


class OpError(ValueError):
    """Operacja ma niepoprawny format."""


class _Missing(Exception):
    """Element wskazany ścieżką nie istnieje – operacja zostaje pominięta."""


def _is_index(seg):
    return isinstance(seg, int) and not isinstance(seg, bool)


def _is_match(seg):
    return isinstance(seg, dict) and isinstance(seg.get("by"), str) and "eq" in seg


def _validate_path(path):
    if not isinstance(path, list) or len(path) > MAX_PATH_DEPTH:
        raise OpError("Niepoprawna ścieżka operacji.")
    for seg in path:
        if not (isinstance(seg, str) or _is_index(seg) or _is_match(seg)):
            raise OpError("Niepoprawny segment ścieżki operacji.")


def _find(array, by, eq):
    for i, item in enumerate(array):
        if isinstance(item, dict) and item.get(by) == eq:
            return i
    return -1


def _key(container, seg):
    """Zamienia segment ścieżki na klucz/indeks w kontenerze albo zgłasza _Missing."""
    if isinstance(container, dict) and isinstance(seg, str):
        return seg
    if isinstance(container, list):
        if _is_index(seg) and 0 <= seg < len(container):
            return seg
        if _is_match(seg):
            index = _find(container, seg["by"], seg["eq"])
            if index >= 0:
                return index
    raise _Missing()


def _walk(doc, path):
    node = doc
    for seg in path:
        node = node[_key(node, seg)]
    return node


def _apply_one(doc, op):
    kind = op.get("op")
    path = op.get("path", [])
    _validate_path(path)

    if kind == "set":
        if "value" not in op:
            raise OpError("Operacja set wymaga wartości.")
        value = copy.deepcopy(op["value"])
        if not path:
            return value
        parent = _walk(doc, path[:-1])
        last = path[-1]
        if isinstance(parent, dict) and isinstance(last, str):
            parent[last] = value
        else:
            parent[_key(parent, last)] = value
        return doc

    if kind == "del":
        if not path:
            raise OpError("Nie można usunąć całego dokumentu.")
        parent = _walk(doc, path[:-1])
        last = path[-1]
        if isinstance(parent, dict) and isinstance(last, str):
            parent.pop(last, None)
        else:
            del parent[_key(parent, last)]
        return doc

    if kind == "insert":
        array = _walk(doc, path)
        index = op.get("index")
        by = op.get("by")
        if not _is_index(index) or "value" not in op:
            raise OpError("Niepoprawna operacja insert.")
        if not isinstance(array, list):
            raise _Missing()
        value = copy.deepcopy(op["value"])
        if isinstance(by, str) and isinstance(value, dict) and by in value:
            existing = _find(array, by, value[by])
            if existing >= 0:
                array[existing] = value
                return doc
        array.insert(max(0, min(index, len(array))), value)
        return doc

    if kind == "remove":
        array = _walk(doc, path)
        if not isinstance(array, list):
            raise _Missing()
        if isinstance(op.get("by"), str) and "eq" in op:
            index = _find(array, op["by"], op["eq"])
        elif _is_index(op.get("index")):
            index = op["index"] if 0 <= op["index"] < len(array) else -1
        else:
            raise OpError("Operacja remove wymaga klucza lub indeksu.")
        if index >= 0:
            array.pop(index)
        return doc

    raise OpError("Nieznany typ operacji.")


def apply_ops(doc, ops):
    """Zwraca nowy dokument po zastosowaniu listy operacji (dokument wejściowy nie jest zmieniany)."""
    if not isinstance(ops, list) or len(ops) > MAX_OPS_PER_BATCH:
        raise OpError("Niepoprawna lista operacji.")

    result = copy.deepcopy(doc)
    for op in ops:
        if not isinstance(op, dict):
            raise OpError("Operacja musi być obiektem.")
        try:
            result = _apply_one(result, op)
        except _Missing:
            continue
    return result

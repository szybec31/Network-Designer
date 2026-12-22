// Operacje na dokumentach JSON edytowanych na żywo.
//
// applyOps() musi działać identycznie jak api/live/ops.py na backendzie: serwer i każda
// przeglądarka stosują te same operacje w tej samej kolejności i dochodzą do tego samego stanu.
// Format ścieżek i operacji – patrz opis w api/live/ops.py.
//
// diff() zamienia zmianę dokumentu (stary -> nowy stan) na listę operacji. Elementy tablic
// są rozpoznawane po kluczu `_key` albo `id` (gdy każdy element ma unikalny), w przeciwnym
// razie po indeksie. Dzięki kluczom dwie osoby mogą jednocześnie edytować różne wiersze.

export const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isIndex = (seg) => Number.isInteger(seg);
const isMatch = (seg) => isObject(seg) && typeof seg.by === "string" && "eq" in seg;

class Missing extends Error {}

export class OpError extends Error {}

function findIndex(array, by, eq) {
  return array.findIndex((item) => isObject(item) && item[by] === eq);
}

function keyOf(container, seg) {
  if (isObject(container) && typeof seg === "string") return seg;
  if (Array.isArray(container)) {
    if (isIndex(seg) && seg >= 0 && seg < container.length) return seg;
    if (isMatch(seg)) {
      const index = findIndex(container, seg.by, seg.eq);
      if (index >= 0) return index;
    }
  }
  throw new Missing();
}

function walk(doc, path) {
  let node = doc;
  for (const seg of path) {
    if (node === null || typeof node !== "object") throw new Missing();
    node = node[keyOf(node, seg)];
  }
  return node;
}

function validatePath(path) {
  if (!Array.isArray(path) || path.length > 16) throw new OpError("path");
  for (const seg of path) {
    if (!(typeof seg === "string" || isIndex(seg) || isMatch(seg))) throw new OpError("segment");
  }
}

function applyOne(doc, op) {
  const path = op.path ?? [];
  validatePath(path);

  switch (op.op) {
    case "set": {
      if (!("value" in op)) throw new OpError("value");
      const value = clone(op.value);
      if (path.length === 0) return value;
      const parent = walk(doc, path.slice(0, -1));
      const last = path[path.length - 1];
      if (isObject(parent) && typeof last === "string") parent[last] = value;
      else if (Array.isArray(parent)) parent[keyOf(parent, last)] = value;
      else throw new Missing();
      return doc;
    }
    case "del": {
      if (path.length === 0) throw new OpError("del root");
      const parent = walk(doc, path.slice(0, -1));
      const last = path[path.length - 1];
      if (isObject(parent) && typeof last === "string") delete parent[last];
      else if (Array.isArray(parent)) parent.splice(keyOf(parent, last), 1);
      else throw new Missing();
      return doc;
    }
    case "insert": {
      const array = walk(doc, path);
      if (!isIndex(op.index) || !("value" in op)) throw new OpError("insert");
      if (!Array.isArray(array)) throw new Missing();
      const value = clone(op.value);
      if (typeof op.by === "string" && isObject(value) && op.by in value) {
        const existing = findIndex(array, op.by, value[op.by]);
        if (existing >= 0) {
          array[existing] = value;
          return doc;
        }
      }
      array.splice(Math.max(0, Math.min(op.index, array.length)), 0, value);
      return doc;
    }
    case "remove": {
      const array = walk(doc, path);
      if (!Array.isArray(array)) throw new Missing();
      let index;
      if (typeof op.by === "string" && "eq" in op) index = findIndex(array, op.by, op.eq);
      else if (isIndex(op.index)) index = op.index >= 0 && op.index < array.length ? op.index : -1;
      else throw new OpError("remove");
      if (index >= 0) array.splice(index, 1);
      return doc;
    }
    default:
      throw new OpError("op");
  }
}

/** Zwraca nowy dokument po zastosowaniu operacji (wejście nie jest zmieniane). */
export function applyOps(doc, ops) {
  let result = clone(doc);
  for (const op of ops) {
    try {
      result = applyOne(result, op);
    } catch (err) {
      if (!(err instanceof Missing)) throw err;
    }
  }
  return result;
}

export function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((item, i) => deepEqual(item, b[i]));
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => key in b && deepEqual(a[key], b[key]));
}

const IDENTITY_KEYS = ["_key", "id"];

// Pole, po którym rozpoznajemy elementy obu tablic (unikalne w każdej z nich), albo null.
function identityKey(a, b) {
  return (
    IDENTITY_KEYS.find((key) =>
      [a, b].every((array) => {
        const seen = new Set();
        return array.every((item) => {
          if (!isObject(item)) return false;
          const value = item[key];
          if (!(typeof value === "string" || typeof value === "number") || seen.has(value)) return false;
          seen.add(value);
          return true;
        });
      })
    ) ?? null
  );
}

function diffArray(a, b, path, ops) {
  const key = identityKey(a, b);

  if (key) {
    const inB = new Set(b.map((item) => item[key]));
    const inA = new Set(a.map((item) => item[key]));
    const keptOrderA = a.filter((item) => inB.has(item[key])).map((item) => item[key]);
    const keptOrderB = b.filter((item) => inA.has(item[key])).map((item) => item[key]);
    if (!deepEqual(keptOrderA, keptOrderB)) {
      // zmieniona kolejność elementów – prościej podmienić całą tablicę
      ops.push({ op: "set", path, value: b });
      return;
    }
    a.forEach((item) => {
      if (!inB.has(item[key])) ops.push({ op: "remove", path, by: key, eq: item[key] });
    });
    const byKey = new Map(a.map((item) => [item[key], item]));
    b.forEach((item, index) => {
      if (byKey.has(item[key])) diff(byKey.get(item[key]), item, [...path, { by: key, eq: item[key] }], ops);
      else ops.push({ op: "insert", path, index, value: item, by: key });
    });
    return;
  }

  const common = Math.min(a.length, b.length);
  for (let i = 0; i < common; i += 1) diff(a[i], b[i], [...path, i], ops);
  for (let i = common; i < b.length; i += 1) ops.push({ op: "insert", path, index: i, value: b[i] });
  for (let i = a.length - 1; i >= common; i -= 1) ops.push({ op: "remove", path, index: i });
}

/** Lista operacji, która zmienia dokument `a` w `b` (oba muszą być czystym JSON-em). */
export function diff(a, b, path = [], ops = []) {
  if (deepEqual(a, b)) return ops;

  if (isObject(a) && isObject(b)) {
    Object.keys(b).forEach((key) => {
      if (key in a) diff(a[key], b[key], [...path, key], ops);
      else ops.push({ op: "set", path: [...path, key], value: b[key] });
    });
    Object.keys(a).forEach((key) => {
      if (!(key in b)) ops.push({ op: "del", path: [...path, key] });
    });
    return ops;
  }

  if (Array.isArray(a) && Array.isArray(b)) {
    diffArray(a, b, path, ops);
    return ops;
  }

  ops.push({ op: "set", path, value: b });
  return ops;
}

/** Unikalny klucz elementu listy (wiersza tabeli, notatki itp.). */
export const newKey = () =>
  window.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Dodaje `_key` elementom listy, które go nie mają (stare dane sprzed współpracy na żywo). */
export const withKeys = (rows) =>
  rows.map((row) => (isObject(row) && !row._key ? { ...row, _key: newKey() } : row));

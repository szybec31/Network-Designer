// Czysta logika okablowania piętra: graf tras kablowych, najkrótsze drogi kabli, długości,
// zestawienie materiałów, numeracja gniazd, historia zmian i konwersja starszego formatu.
import { deepEqual } from "../../live/ops";
import { CABLE_KINDS, DEFAULT_NAMES, DEFAULT_SETTINGS, ITEM_KINDS, PANEL_PORTS } from "./physicalConfig";

export const PARTS = ["items", "routes", "cables"];
export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const num = (value, fallback) => {
  const number = parseFloat(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
};

export function settingsOf(doc) {
  const settings = doc?.settings ?? {};
  return {
    cable: CABLE_KINDS[settings.cable] ? settings.cable : DEFAULT_SETTINGS.cable,
    reserve_m: num(settings.reserve_m, DEFAULT_SETTINGS.reserve_m),
    reserve_pct: num(settings.reserve_pct, DEFAULT_SETTINGS.reserve_pct),
  };
}

export const itemPorts = (item) => {
  const ports = parseInt(item?.ports, 10);
  return Number.isFinite(ports) && ports > 0 ? ports : ITEM_KINDS[item?.kind]?.ports || 1;
};

export const isEndpoint = (item) => Boolean(ITEM_KINDS[item?.kind]?.endpoint);

// ---------- geometria ----------

const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

export const polylineLength = (points = []) =>
  points.reduce((sum, point, i) => (i ? sum + dist(points[i - 1], point) : 0), 0);

/** Rzut punktu na odcinek: { point, t (0..1), distance }. */
export function projectOnSegment(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSq)) : 0;
  const point = [a[0] + t * dx, a[1] + t * dy];
  return { point, t, distance: dist(p, point) };
}

/** Najbliższy punkt na trasach (do przyciągania podczas rysowania): { point, distance } albo null. */
export function nearestOnRoutes(p, routes = [], excludeId = null) {
  let best = null;
  routes.forEach((route) => {
    if (route.id === excludeId) return;
    const points = route.points ?? [];
    points.forEach((vertex) => {
      const d = dist(p, vertex);
      if (!best || d < best.distance - 0.5) best = { point: vertex, distance: d, vertex: true };
    });
    for (let i = 1; i < points.length; i += 1) {
      const hit = projectOnSegment(p, points[i - 1], points[i]);
      if (!best || hit.distance < best.distance - 0.5) best = { point: hit.point, distance: hit.distance, vertex: false };
    }
  });
  return best;
}

// ---------- graf tras kablowych ----------

const key = ([x, y]) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;

/** Punkt przecięcia wnętrz dwóch odcinków albo null (styk końcami obsługuje podział T). */
function crossingPoint([a, b], [c, d]) {
  const r = [b[0] - a[0], b[1] - a[1]];
  const q = [d[0] - c[0], d[1] - c[1]];
  const denom = r[0] * q[1] - r[1] * q[0];
  if (Math.abs(denom) < 1e-9) return null; // równoległe
  const t = ((c[0] - a[0]) * q[1] - (c[1] - a[1]) * q[0]) / denom;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / denom;
  const eps = 1e-6;
  if (t <= eps || t >= 1 - eps || u <= eps || u >= 1 - eps) return null;
  return [Math.round((a[0] + t * r[0]) * 10) / 10, Math.round((a[1] + t * r[1]) * 10) / 10];
}

/**
 * Graf z tras: węzły to punkty załamania, krawędzie to odcinki. Odcinki dzielimy w miejscach,
 * w których leży punkt innej trasy (odgałęzienie typu T) albo trasy się krzyżują (X),
 * więc trasy łączą się bez ręcznego klejenia.
 */
export function buildGraph(routes = [], tolerance = 3) {
  const all = routes.flatMap((route) => route.points ?? []);
  const nodes = new Map();
  const edges = new Map();
  const segments = [];
  const addNode = (p) => {
    const k = key(p);
    if (!nodes.has(k)) nodes.set(k, p);
    return k;
  };
  const link = (a, b) => {
    const ka = addNode(a);
    const kb = addNode(b);
    if (ka === kb) return;
    const length = dist(a, b);
    if (!edges.has(ka)) edges.set(ka, new Map());
    if (!edges.has(kb)) edges.set(kb, new Map());
    edges.get(ka).set(kb, Math.min(length, edges.get(ka).get(kb) ?? Infinity));
    edges.get(kb).set(ka, Math.min(length, edges.get(kb).get(ka) ?? Infinity));
    segments.push([a, b]);
  };
  const pieces = routes.flatMap((route) => {
    const points = route.points ?? [];
    return points.slice(1).map((b, i) => [points[i], b]);
  });
  // skrzyżowania odcinków (X) – ten sam punkt trafia do obu odcinków, więc powstaje wspólny węzeł
  const crossings = pieces.map(() => []);
  for (let i = 0; i < pieces.length; i += 1) {
    for (let j = i + 1; j < pieces.length; j += 1) {
      const p = crossingPoint(pieces[i], pieces[j]);
      if (p) {
        crossings[i].push(p);
        crossings[j].push(p);
      }
    }
  }
  pieces.forEach(([a, b], index) => {
    // punkty innych tras leżące na odcinku (z tolerancją, odgałęzienie T) i skrzyżowania – od a do b
    const cuts = [...all, ...crossings[index]]
      .map((p) => ({ p, hit: projectOnSegment(p, a, b) }))
      .filter(({ hit }) => hit.distance <= tolerance && hit.t > 0 && hit.t < 1)
      .sort((x, y) => x.hit.t - y.hit.t)
      .map(({ p }) => p);
    const chain = [a, ...cuts, b];
    for (let j = 1; j < chain.length; j += 1) link(chain[j - 1], chain[j]);
  });
  return { nodes, edges, segments };
}

/** Najbliższy punkt grafu dla elementu: rzut na najbliższy odcinek. */
function attach(graph, p) {
  let best = null;
  graph.segments.forEach(([a, b]) => {
    const hit = projectOnSegment(p, a, b);
    if (!best || hit.distance < best.distance) best = { ...hit, a, b };
  });
  return best;
}

/** Najkrótsza droga między punktami grafu (Dijkstra) – lista punktów albo null. */
function shortest(graph, startKey, endKey, extra) {
  const neighbours = (k) => {
    const list = [...(graph.edges.get(k) ?? new Map()).entries()];
    (extra.get(k) ?? []).forEach((entry) => list.push(entry));
    return list;
  };
  const distances = new Map([[startKey, 0]]);
  const previous = new Map();
  const visited = new Set();
  const queue = [[0, startKey]];
  while (queue.length) {
    queue.sort((x, y) => x[0] - y[0]);
    const [d, k] = queue.shift();
    if (visited.has(k)) continue;
    visited.add(k);
    if (k === endKey) break;
    neighbours(k).forEach(([next, length]) => {
      const candidate = d + length;
      if (candidate < (distances.get(next) ?? Infinity)) {
        distances.set(next, candidate);
        previous.set(next, k);
        queue.push([candidate, next]);
      }
    });
  }
  if (!distances.has(endKey)) return null;
  const path = [endKey];
  while (path[0] !== startKey) path.unshift(previous.get(path[0]));
  return path;
}

/**
 * Droga kabla między punktami `from` i `to`: zejście do najbliższej trasy, najkrótszy przejazd
 * po trasach i zejście do celu. Bez tras (albo gdy trasy nie są połączone) – linia prosta.
 * Zwraca { points, routed }.
 */
export function routePath(graph, from, to) {
  if (!graph.segments.length) return { points: [from, to], routed: false };
  const start = attach(graph, from);
  const end = attach(graph, to);
  const extra = new Map();
  const addExtra = (k1, k2, length) => {
    if (!extra.has(k1)) extra.set(k1, []);
    extra.get(k1).push([k2, length]);
  };
  const nodes = new Map(graph.nodes);
  const join = (hit, name) => {
    nodes.set(name, hit.point);
    [hit.a, hit.b].forEach((end_) => {
      const k = key(end_);
      const length = dist(hit.point, end_);
      addExtra(name, k, length);
      addExtra(k, name, length);
    });
  };
  join(start, "@start");
  join(end, "@end");
  // oba punkty na tym samym odcinku – bezpośrednio po nim
  if (start.a === end.a && start.b === end.b) {
    const length = dist(start.point, end.point);
    addExtra("@start", "@end", length);
  }
  const path = shortest({ ...graph, nodes }, "@start", "@end", extra);
  if (!path) return { points: [from, to], routed: false };
  const points = [from, ...path.map((k) => nodes.get(k)), to];
  // usuwamy powtórzone punkty (np. element leżący dokładnie na trasie)
  const clean = points.filter((p, i) => i === 0 || dist(p, points[i - 1]) > 0.01);
  return { points: clean, routed: true };
}

// ---------- kable ----------

/** Długość kabla w metrach: przebieg × (1 + zapas %) + zapas na końcach. Null bez skali. */
export function cableMeters(pixels, pxPerMeter, settings) {
  if (!pxPerMeter) return null;
  const meters = pixels / pxPerMeter;
  return meters * (1 + settings.reserve_pct / 100) + settings.reserve_m;
}

/** Przebiegi wszystkich kabli: { [cable.id]: { points, routed, meters, over } }. */
export function computeCables(doc, pxPerMeter) {
  const settings = settingsOf(doc);
  const items = new Map((doc?.items ?? []).map((item) => [item.id, item]));
  const graph = buildGraph(doc?.routes ?? []);
  const result = {};
  (doc?.cables ?? []).forEach((cable) => {
    const a = items.get(cable.from);
    const b = items.get(cable.to);
    if (!a || !b) return;
    const from = [a.x, a.y];
    const to = [b.x, b.y];
    const path = cable.waypoints?.length
      ? { points: [from, ...cable.waypoints, to], routed: true, manual: true }
      : routePath(graph, from, to);
    const meters = cableMeters(polylineLength(path.points), pxPerMeter, settings);
    const kind = CABLE_KINDS[cable.kind] ?? CABLE_KINDS[settings.cable];
    result[cable.id] = { ...path, meters, over: meters !== null && meters > kind.maxLength };
  });
  return result;
}

/** Kable podłączone do elementu. */
export const cablesOf = (doc, itemId) => (doc?.cables ?? []).filter((c) => c.from === itemId || c.to === itemId);

/**
 * Nowe kable dla punktów abonenckich bez kabla: do szafy przypisanej do punktu albo do najbliższej
 * (po trasach). Zwraca { cables, assignments: { itemId: rackId } }.
 */
export function planCables(doc) {
  const settings = settingsOf(doc);
  const items = doc?.items ?? [];
  const racks = items.filter((item) => item.kind === "rack");
  if (!racks.length) return { cables: [], assignments: {} };
  const connected = new Set((doc?.cables ?? []).flatMap((c) => [c.from, c.to]));
  const graph = buildGraph(doc?.routes ?? []);
  const cables = [];
  const assignments = {};
  items.filter((item) => isEndpoint(item) && !connected.has(item.id)).forEach((item) => {
    let rack = racks.find((r) => r.id === item.rack);
    if (!rack) {
      rack = racks
        .map((r) => ({ r, length: polylineLength(routePath(graph, [item.x, item.y], [r.x, r.y]).points) }))
        .sort((x, y) => x.length - y.length)[0].r;
      assignments[item.id] = rack.id;
    }
    cables.push({ id: newId(), from: item.id, to: rack.id, kind: settings.cable, count: itemPorts(item) });
  });
  return { cables, assignments };
}

const pad = (n) => String(n).padStart(2, "0");

/**
 * Numeracja punktów abonenckich według szafy: porty panelu krosowego kolejno od najkrótszego kabla,
 * np. PD1-01, PD1-02/03 (gniazdo podwójne). Zwraca { [itemId]: name }.
 */
export function numberItems(doc, pxPerMeter) {
  const items = doc?.items ?? [];
  const byId = new Map(items.map((item) => [item.id, item]));
  const paths = computeCables(doc, pxPerMeter || 1);
  const names = {};
  items.filter((item) => item.kind === "rack").forEach((rack) => {
    const linked = (doc?.cables ?? [])
      .filter((c) => c.to === rack.id || c.from === rack.id)
      .map((c) => ({ item: byId.get(c.from === rack.id ? c.to : c.from), length: polylineLength(paths[c.id]?.points) }))
      .filter(({ item }) => item && isEndpoint(item))
      .sort((a, b) => a.length - b.length);
    let port = 1;
    const seen = new Set();
    linked.forEach(({ item }) => {
      if (seen.has(item.id)) return;
      seen.add(item.id);
      const ports = itemPorts(item);
      const prefix = rack.name || DEFAULT_NAMES.rack;
      names[item.id] = ports > 1 ? `${prefix}-${pad(port)}/${pad(port + ports - 1)}` : `${prefix}-${pad(port)}`;
      port += ports;
    });
  });
  return names;
}

/** Kolejna wolna nazwa elementu danego rodzaju, np. PD2, AP3. */
export function nextName(items = [], kind) {
  const prefix = DEFAULT_NAMES[kind] ?? "X";
  const used = new Set(items.map((item) => item.name));
  let n = items.filter((item) => item.kind === kind).length + 1;
  while (used.has(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
}

// ---------- zestawienie ----------

/** Zestawienie okablowania piętra i uwagi. */
export function summarize(doc, pxPerMeter) {
  const settings = settingsOf(doc);
  const items = doc?.items ?? [];
  const cables = doc?.cables ?? [];
  const paths = computeCables(doc, pxPerMeter);
  const endpoints = items.filter(isEndpoint);
  const racks = items.filter((item) => item.kind === "rack");
  const connected = new Set(cables.flatMap((c) => [c.from, c.to]));

  const byKind = {};
  cables.forEach((cable) => {
    const kind = CABLE_KINDS[cable.kind] ? cable.kind : settings.cable;
    const count = Math.max(1, parseInt(cable.count, 10) || 1);
    const entry = byKind[kind] ?? { kind, cables: 0, meters: 0 };
    entry.cables += count;
    entry.meters += (paths[cable.id]?.meters ?? 0) * count;
    byKind[kind] = entry;
  });
  Object.values(byKind).forEach((entry) => {
    entry.reels = entry.meters ? Math.ceil(entry.meters / CABLE_KINDS[entry.kind].reel) : 0;
  });

  const rackPorts = racks.map((rack) => {
    const ports = cables
      .filter((c) => c.to === rack.id || c.from === rack.id)
      .reduce((sum, c) => sum + Math.max(1, parseInt(c.count, 10) || 1), 0);
    return { rack, ports, panels: Math.ceil(ports / PANEL_PORTS) };
  });

  const lengths = Object.values(paths).map((p) => p.meters ?? 0);
  const warnings = [];
  if (!pxPerMeter) warnings.push({ level: "warn", key: "no_scale" });
  if (!racks.length && endpoints.length) warnings.push({ level: "warn", key: "no_rack" });
  endpoints.filter((item) => !connected.has(item.id)).forEach((item) =>
    warnings.push({ level: "info", key: "not_connected", name: item.name, kind: item.kind, target: item.id }));
  cables.forEach((cable) => {
    const path = paths[cable.id];
    const name = items.find((i) => i.id === cable.from)?.name || "—";
    if (!path) warnings.push({ level: "error", key: "cable_broken", name, target: cable.id });
    else if (path.over) {
      warnings.push({ level: "error", key: "cable_too_long", name, target: cable.id,
        meters: Math.round(path.meters), max: (CABLE_KINDS[cable.kind] ?? CABLE_KINDS[settings.cable]).maxLength });
    } else if (!path.routed && (doc?.routes ?? []).length) {
      warnings.push({ level: "info", key: "cable_unrouted", name, target: cable.id });
    }
  });

  return {
    settings,
    endpoints: endpoints.length,
    ports: endpoints.reduce((sum, item) => sum + itemPorts(item), 0),
    racks: rackPorts,
    byKind: Object.values(byKind),
    cables: cables.reduce((sum, c) => sum + Math.max(1, parseInt(c.count, 10) || 1), 0),
    longest: lengths.length ? Math.max(...lengths) : 0,
    routesLength: pxPerMeter ? (doc?.routes ?? []).reduce((s, r) => s + polylineLength(r.points), 0) / pxPerMeter : null,
    paths,
    warnings,
  };
}

// ---------- historia (cofnij / ponów) ----------

/** Zmienione elementy: { part: [{ id, before, after }] } albo null. */
export function diffDoc(prev = {}, next = {}) {
  const action = {};
  PARTS.forEach((part) => {
    const before = new Map((prev[part] ?? []).map((item) => [item.id, item]));
    const after = new Map((next[part] ?? []).map((item) => [item.id, item]));
    const changes = [];
    new Set([...before.keys(), ...after.keys()]).forEach((id) => {
      const a = before.get(id) ?? null;
      const b = after.get(id) ?? null;
      if (!deepEqual(a, b)) changes.push({ id, before: a, after: b });
    });
    if (changes.length) action[part] = changes;
  });
  if (!deepEqual(prev.settings, next.settings)) action.settings = { before: prev.settings, after: next.settings };
  return Object.keys(action).length ? action : null;
}

function revertItem(current, before, after) {
  const result = { ...current };
  new Set([...Object.keys(before), ...Object.keys(after)]).forEach((field) => {
    if (deepEqual(current[field], after[field])) {
      if (field in before) result[field] = before[field];
      else delete result[field];
    }
  });
  return result;
}

/** Dokument po cofnięciu akcji; pola zmienione w międzyczasie przez inne osoby zostają. */
export function revertDoc(doc = {}, action) {
  const result = { ...doc };
  PARTS.forEach((part) => {
    if (!action[part]) return;
    const list = [...(result[part] ?? [])];
    action[part].forEach(({ id, before, after }) => {
      const index = list.findIndex((item) => item.id === id);
      if (before === null) {
        if (index >= 0) list.splice(index, 1);
      } else if (after === null) {
        if (index < 0) list.push(before);
      } else if (index >= 0) {
        list[index] = revertItem(list[index], before, after);
      }
    });
    result[part] = list;
  });
  if (action.settings) result.settings = action.settings.before;
  // kable nie mogą wskazywać usuniętych elementów
  const ids = new Set((result.items ?? []).map((item) => item.id));
  result.cables = (result.cables ?? []).filter((c) => ids.has(c.from) && ids.has(c.to));
  return result;
}

export const invertAction = (action) => {
  const inverted = {};
  Object.entries(action).forEach(([part, changes]) => {
    inverted[part] = part === "settings"
      ? { before: changes.after, after: changes.before }
      : changes.map(({ id, before, after }) => ({ id, before: after, after: before }));
  });
  return inverted;
};

/** Łączy kolejne akcje (np. wpisywanie nazwy) w jeden krok cofania. */
export function mergeActions(first, second) {
  const merged = {};
  new Set([...Object.keys(first), ...Object.keys(second)]).forEach((part) => {
    if (part === "settings") {
      merged.settings = { before: (first.settings ?? second.settings).before, after: (second.settings ?? first.settings).after };
      return;
    }
    const byId = new Map();
    (first[part] ?? []).forEach((c) => byId.set(c.id, { ...c }));
    (second[part] ?? []).forEach((c) => {
      const prev = byId.get(c.id);
      byId.set(c.id, prev ? { id: c.id, before: prev.before, after: c.after } : { ...c });
    });
    const changes = [...byId.values()].filter((c) => !deepEqual(c.before, c.after));
    if (changes.length) merged[part] = changes;
  });
  return merged;
}

// ---------- starszy format ----------

const LEGACY_SIZE = { width: 900, height: 600, icon: 48 };
const LEGACY_DEVICE = { Switch: "device", Router: "device", Server: "device" };

export const isLegacy = (doc) =>
  doc && doc.version !== 2 && ["devices", "racks", "sockets", "edges"].some((k) => (doc[k] ?? []).length);

/**
 * Konwersja starszego schematu (plan rozciągnięty do 900×600, ikony 48 px, graf wierzchołków)
 * do formatu 2 w pikselach planu: szafy, gniazda i urządzenia zostają, krawędzie stają się trasami.
 */
export function convertLegacy(doc, width, height) {
  const sx = width / LEGACY_SIZE.width;
  const sy = height / LEGACY_SIZE.height;
  const half = LEGACY_SIZE.icon / 2;
  const at = (o) => [Math.round((o.x + half) * sx * 10) / 10, Math.round((o.y + half) * sy * 10) / 10];
  const items = [];
  const position = new Map();
  (doc.racks ?? []).forEach((r, i) => {
    const [x, y] = at(r);
    position.set(r.id, [x, y]);
    items.push({ id: String(r.id), kind: "rack", x, y, name: `PD${i + 1}` });
  });
  (doc.sockets ?? []).forEach((s) => {
    const [x, y] = at(s);
    position.set(s.id, [x, y]);
    items.push({ id: String(s.id), kind: "outlet", x, y, name: s.socketNumber ? `G${s.socketNumber}` : "", ports: 1 });
  });
  (doc.devices ?? []).forEach((d) => {
    const [x, y] = at(d);
    position.set(d.id, [x, y]);
    items.push({ id: String(d.id), kind: LEGACY_DEVICE[d.type] ?? "device", x, y, name: d.type ?? "" });
  });
  (doc.vertices ?? []).forEach((v) => position.set(v.id, [Math.round(v.x * sx * 10) / 10, Math.round(v.y * sy * 10) / 10]));
  const routes = (doc.edges ?? [])
    .map((e) => [position.get(e.from), position.get(e.to)])
    .filter(([a, b]) => a && b)
    .map((points) => ({ id: newId(), kind: "tray", points }));
  return { version: 2, items, routes, cables: [], settings: { ...DEFAULT_SETTINGS } };
}

/** Lista kabli do CSV: [nagłówek, ...wiersze]. */
export function cableRows(doc, summary, t) {
  const items = new Map((doc?.items ?? []).map((item) => [item.id, item]));
  const header = [t("physical:csv_label"), t("physical:csv_from"), t("physical:csv_to"), t("physical:csv_kind"),
    t("physical:csv_count"), t("physical:csv_length")];
  const rows = (doc?.cables ?? []).map((cable) => {
    const from = items.get(cable.from);
    const to = items.get(cable.to);
    const meters = summary.paths[cable.id]?.meters;
    return [cable.label || from?.name || "", from?.name || "", to?.name || "", t(`physical:cable_${cable.kind}`),
      Math.max(1, parseInt(cable.count, 10) || 1), meters == null ? "" : meters.toFixed(1)];
  });
  return [header, ...rows];
}

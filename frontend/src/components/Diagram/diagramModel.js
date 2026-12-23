// Czysta logika edytora schematu: historia zmian, powielanie, granice, kontrola poprawności.
import { deepEqual } from "../../live/ops";
import { DEVICE_SIZE, GRID, deviceType } from "./diagramConfig";

export const PARTS = ["devices", "connections", "zones", "notes"];
// po czym rozpoznajemy element danej części schematu
export const itemKey = (part, item) => (part === "devices" || part === "notes" ? item.id : item._key);

export const snap = (value, enabled = true) => (enabled ? Math.round(value / GRID) * GRID : Math.round(value));

/** Unikalny identyfikator liczbowy (urządzenia, notatki) – połączenia wskazują urządzenia po id. */
export const uniqueId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);

// ---------- historia (cofnij / ponów) ----------
//
// Akcja zapamiętuje tylko zmienione elementy: { part: [{ key, before, after }] } (before/after = null,
// gdy element nie istniał). Cofnięcie przywraca je pole po polu, a pola zmienione w międzyczasie
// przez inne osoby zostają nietknięte – cofamy własną zmianę, nie cudzą pracę.

export function diffAction(prev = {}, next = {}) {
  const action = {};
  PARTS.forEach((part) => {
    const before = new Map((prev[part] ?? []).map((item) => [itemKey(part, item), item]));
    const after = new Map((next[part] ?? []).map((item) => [itemKey(part, item), item]));
    const changes = [];
    new Set([...before.keys(), ...after.keys()]).forEach((key) => {
      if (key === undefined) return;
      const a = before.get(key) ?? null;
      const b = after.get(key) ?? null;
      if (!deepEqual(a, b)) changes.push({ key, before: a, after: b });
    });
    if (changes.length) action[part] = changes;
  });
  return Object.keys(action).length ? action : null;
}

/** Łączy dwie kolejne akcje w jedną: stan "przed" z pierwszej, "po" z drugiej. */
export function mergeActions(first, second) {
  const merged = {};
  new Set([...Object.keys(first), ...Object.keys(second)]).forEach((part) => {
    const byKey = new Map();
    (first[part] ?? []).forEach((c) => byKey.set(c.key, { ...c }));
    (second[part] ?? []).forEach((c) => {
      const prev = byKey.get(c.key);
      byKey.set(c.key, prev ? { key: c.key, before: prev.before, after: c.after } : { ...c });
    });
    const changes = [...byKey.values()].filter((c) => !deepEqual(c.before, c.after));
    if (changes.length) merged[part] = changes;
  });
  return merged;
}

function revertItem(current, before, after) {
  if (current === null) return before; // usunięty w międzyczasie albo dodany przez akcję
  const result = { ...current };
  new Set([...Object.keys(before), ...Object.keys(after)]).forEach((field) => {
    if (deepEqual(current[field], after[field])) {
      if (field in before) result[field] = before[field];
      else delete result[field];
    }
  });
  return result;
}

/** Topologia po cofnięciu akcji (redo = applyInverse z zamienionymi before/after). */
export function applyInverse(topology = {}, action) {
  const result = { ...topology };
  Object.entries(action).forEach(([part, changes]) => {
    let list = [...(result[part] ?? [])];
    changes.forEach(({ key, before, after }) => {
      const index = list.findIndex((item) => itemKey(part, item) === key);
      const current = index >= 0 ? list[index] : null;
      if (before === null) {
        if (index >= 0) list.splice(index, 1); // element dodany przez akcję – usuwamy
      } else if (after === null) {
        if (index < 0) list.push(before); // element usunięty przez akcję – przywracamy
      } else if (index >= 0) {
        list[index] = revertItem(current, before, after);
      }
    });
    if (part === "devices") {
      // połączenia nie mogą wskazywać usuniętych urządzeń
      const ids = new Set(list.map((device) => device.id));
      result.connections = (result.connections ?? []).filter((conn) => ids.has(conn.fromId) && ids.has(conn.toId));
    }
    result[part] = list;
  });
  return result;
}

export const invertAction = (action) =>
  Object.fromEntries(
    Object.entries(action).map(([part, changes]) => [
      part,
      changes.map(({ key, before, after }) => ({ key, before: after, after: before })),
    ])
  );

// ---------- operacje na zaznaczeniu ----------

/** Zaznaczenie: { devices: Set(id), connections: Set(_key), zones: Set(_key), notes: Set(id) } */
export const emptySelection = () => ({ devices: new Set(), connections: new Set(), zones: new Set(), notes: new Set() });
export const selectionSize = (sel) => PARTS.reduce((sum, part) => sum + sel[part].size, 0);

export function removeSelection(topology, sel) {
  const devices = (topology.devices ?? []).filter((device) => !sel.devices.has(device.id));
  const ids = new Set(devices.map((device) => device.id));
  return {
    ...topology,
    devices,
    connections: (topology.connections ?? []).filter(
      (conn) => !sel.connections.has(conn._key) && ids.has(conn.fromId) && ids.has(conn.toId)
    ),
    zones: (topology.zones ?? []).filter((zone) => !sel.zones.has(zone._key)),
    notes: (topology.notes ?? []).filter((note) => !sel.notes.has(note.id)),
  };
}

export function moveSelection(topology, sel, dx, dy) {
  const move = (part, set) => (topology[part] ?? []).map((item) =>
    set.has(itemKey(part, item)) ? { ...item, x: item.x + dx, y: item.y + dy } : item);
  return { ...topology, devices: move("devices", sel.devices), zones: move("zones", sel.zones), notes: move("notes", sel.notes) };
}

/**
 * Kopia zaznaczonych urządzeń (z połączeniami między nimi), stref i notatek przesunięta o `offset`.
 * Zwraca { topology, selection } – nowa topologia i zaznaczenie kopii.
 */
export function duplicateSelection(topology, sel, newKey, offset = GRID * 2) {
  const idMap = new Map();
  const devices = (topology.devices ?? [])
    .filter((device) => sel.devices.has(device.id))
    .map((device) => {
      const id = uniqueId() + idMap.size;
      idMap.set(device.id, id);
      // kopia nie dziedziczy adresu IP – adresy muszą być unikalne
      const { ip, ...rest } = device;
      return { ...rest, id, x: device.x + offset, y: device.y + offset };
    });
  const connections = (topology.connections ?? [])
    .filter((conn) => idMap.has(conn.fromId) && idMap.has(conn.toId))
    .map((conn) => ({ ...conn, _key: newKey(), fromId: idMap.get(conn.fromId), toId: idMap.get(conn.toId) }));
  const zones = (topology.zones ?? [])
    .filter((zone) => sel.zones.has(zone._key))
    .map((zone) => ({ ...zone, _key: newKey(), x: zone.x + offset, y: zone.y + offset }));
  const notes = (topology.notes ?? [])
    .filter((note) => sel.notes.has(note.id))
    .map((note, i) => ({ ...note, id: uniqueId() + 500 + i, x: note.x + offset, y: note.y + offset }));

  return {
    topology: {
      ...topology,
      devices: [...(topology.devices ?? []), ...devices],
      connections: [...(topology.connections ?? []), ...connections],
      zones: [...(topology.zones ?? []), ...zones],
      notes: [...(topology.notes ?? []), ...notes],
    },
    selection: {
      devices: new Set(devices.map((d) => d.id)),
      connections: new Set(connections.map((c) => c._key)),
      zones: new Set(zones.map((z) => z._key)),
      notes: new Set(notes.map((n) => n.id)),
    },
  };
}

/** Prostokąt obejmujący wszystkie elementy schematu (z marginesem na podpisy urządzeń). */
export function contentBounds(topology, noteWidth = (note) => (note.text?.length ?? 0) * (note.fontSize ?? 16) * 0.6) {
  const boxes = [
    ...(topology.devices ?? []).map((d) => ({ x: d.x - 30, y: d.y, w: DEVICE_SIZE + 60, h: DEVICE_SIZE + 44 })),
    ...(topology.zones ?? []).map((z) => ({ x: z.x, y: z.y, w: z.width, h: z.height })),
    ...(topology.notes ?? []).map((n) => ({ x: n.x, y: n.y, w: noteWidth(n), h: (n.fontSize ?? 16) * 1.4 })),
  ];
  if (!boxes.length) return null;
  const minX = Math.min(...boxes.map((b) => b.x));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxX = Math.max(...boxes.map((b) => b.x + b.w));
  const maxY = Math.max(...boxes.map((b) => b.y + b.h));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

// ---------- adresy IP ----------

const IP_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
export const isValidIp = (ip) => IP_RE.test(String(ip ?? "").trim());
export const ipToInt = (ip) => ip.split(".").reduce((acc, part) => acc * 256 + Number(part), 0);
export const intToIp = (n) => [24, 16, 8, 0].map((shift) => Math.floor(n / 2 ** shift) % 256).join(".");

/** Podsieć z modułu adresacji przypisana do VLAN-u (po nazwie grupy). */
export const subnetForVlan = (subnets, vlanName) =>
  vlanName ? (subnets ?? []).find((row) => row.vlan && row.vlan === vlanName) ?? null : null;

export function ipInSubnet(ip, subnet) {
  if (!isValidIp(ip) || !subnet?.first_host || !subnet?.last_host) return null;
  const value = ipToInt(ip);
  return value >= ipToInt(subnet.first_host) && value <= ipToInt(subnet.last_host);
}

/** Pierwszy wolny adres hosta w podsieci (pomijając adresy użyte na schemacie). */
export function nextFreeIp(subnet, devices) {
  if (!subnet?.first_host || !subnet?.last_host) return null;
  const used = new Set(devices.filter((d) => isValidIp(d.ip)).map((d) => ipToInt(d.ip.trim())));
  for (let n = ipToInt(subnet.first_host); n <= ipToInt(subnet.last_host); n += 1) {
    if (!used.has(n)) return intToIp(n);
  }
  return null;
}

// ---------- kontrola schematu ----------
//
// Ustalenia { level: error|warning|info, key: diagram:check_<key>, params, target: { part, key } }.

const WIRELESS_HOSTS = ["AP", "Router", "MobilePhone", "Laptop"];
const LEVEL_ORDER = { error: 0, warning: 1, info: 2 };

export function checkTopology(topology, { vlans = [], subnets = [] } = {}) {
  const devices = topology.devices ?? [];
  const connections = topology.connections ?? [];
  const byId = new Map(devices.map((d) => [d.id, d]));
  const findings = [];
  const add = (level, key, params, target) => findings.push({ level, key, params, target });
  const label = (d) => d.name || deviceType(d) || `#${d.id}`;

  const degree = new Map(devices.map((d) => [d.id, 0]));
  connections.forEach((conn) => {
    if (byId.has(conn.fromId) && byId.has(conn.toId)) {
      degree.set(conn.fromId, degree.get(conn.fromId) + 1);
      degree.set(conn.toId, degree.get(conn.toId) + 1);
    }
  });
  devices.forEach((d) => {
    if (devices.length > 1 && degree.get(d.id) === 0) add("warning", "isolated", { name: label(d) }, { part: "devices", key: d.id });
  });

  const names = new Map();
  devices.forEach((d) => {
    const name = (d.name ?? "").trim().toLowerCase();
    if (!name) return;
    names.set(name, [...(names.get(name) ?? []), d]);
  });
  names.forEach((list) => {
    if (list.length > 1) add("warning", "duplicate_name", { name: list[0].name, count: list.length }, { part: "devices", key: list[1].id });
  });

  const ips = new Map();
  const vlanNames = new Set(vlans.map((v) => String(v.work_group ?? "").trim()).filter(Boolean));
  devices.forEach((d) => {
    const ip = (d.ip ?? "").trim();
    if (ip) {
      if (!isValidIp(ip)) {
        add("error", "invalid_ip", { name: label(d), ip }, { part: "devices", key: d.id });
      } else {
        ips.set(ip, [...(ips.get(ip) ?? []), d]);
        const subnet = subnetForVlan(subnets, d.vlan);
        if (subnet && ipInSubnet(ip, subnet) === false) {
          add("error", "ip_outside", { name: label(d), ip, vlan: d.vlan, network: `${subnet.network}${subnet.prefix}` },
            { part: "devices", key: d.id });
        }
      }
    }
    if (d.vlan && vlanNames.size > 0 && !vlanNames.has(d.vlan)) {
      add("warning", "unknown_vlan", { name: label(d), vlan: d.vlan }, { part: "devices", key: d.id });
    }
  });
  ips.forEach((list, ip) => {
    if (list.length > 1) add("error", "duplicate_ip", { ip, names: list.map(label).join(", ") }, { part: "devices", key: list[1].id });
  });

  connections.forEach((conn) => {
    const a = byId.get(conn.fromId);
    const b = byId.get(conn.toId);
    const typeA = a && deviceType(a);
    const typeB = b && deviceType(b);
    if (conn.type === "wifi" && typeA && typeB && !WIRELESS_HOSTS.includes(typeA) && !WIRELESS_HOSTS.includes(typeB)) {
      add("warning", "wifi_no_ap", { from: label(a), to: label(b) }, { part: "connections", key: conn._key });
    }
  });

  return findings.sort((x, y) => LEVEL_ORDER[x.level] - LEVEL_ORDER[y.level]);
}

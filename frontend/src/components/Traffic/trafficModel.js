// Szacowanie ruchu sieciowego na podstawie grup roboczych.
//
// Dokument "traffic" (edytowany na żywo):
// { settings: { concurrency, growth, utilization },     – wartości w procentach
//   profiles: { <zasób>: { dest, down, up, basis } },   – nadpisane profile zasobów
//   groups:   { <_key grupy>: { concurrency } } }        – jednoczesność dla wybranej grupy
//
// Profil zasobu mówi, dokąd płynie ruch (dest) i ile kb/s pobiera (down – do grupy)
// i wysyła (up – z grupy) jeden aktywny użytkownik albo jedno urządzenie (basis).
// Wszystkie przepływności liczone są w kb/s.

import { estimateHosts } from "../Workgroups/workgroupConfig";

export const DESTINATIONS = ["internet", "server", "lan"];
export const BASES = ["user", "device"];

export const DEFAULT_SETTINGS = { concurrency: 70, growth: 30, utilization: 70 };

// Typowe wartości na jednego aktywnego użytkownika (kb/s) – punkt wyjścia do dopasowania
export const DEFAULT_PROFILES = {
  internet: { dest: "internet", down: 2000, up: 300, basis: "user" },
  email: { dest: "internet", down: 200, up: 100, basis: "user" },
  file_server: { dest: "server", down: 2000, up: 800, basis: "user" },
  erp: { dest: "server", down: 300, up: 150, basis: "user" },
  crm: { dest: "server", down: 250, up: 100, basis: "user" },
  database: { dest: "server", down: 500, up: 200, basis: "user" },
  printers: { dest: "lan", down: 20, up: 300, basis: "user" },
  voip: { dest: "server", down: 100, up: 100, basis: "user" },
  video: { dest: "internet", down: 2500, up: 2500, basis: "user" },
  web_apps: { dest: "server", down: 400, up: 150, basis: "user" },
  cloud: { dest: "internet", down: 1500, up: 700, basis: "user" },
  remote_access: { dest: "internet", down: 600, up: 600, basis: "user" },
  cameras: { dest: "server", down: 0, up: 4000, basis: "device" },
  backup: { dest: "server", down: 50, up: 1500, basis: "user" },
};
export const CUSTOM_PROFILE = { dest: "server", down: 200, up: 100, basis: "user" };

// Typowe przepływności łączy (Mb/s)
export const INTERNET_LINKS = [10, 20, 50, 100, 200, 300, 500, 600, 1000, 2000, 5000, 10000];
export const LAN_LINKS = [100, 1000, 2500, 5000, 10000, 25000, 40000, 100000];

// Realna przepływność jednego punktu dostępowego Wi-Fi 6 przy wielu klientach (kb/s)
export const WIFI_AP_CAPACITY = 200000;

const toNumber = (value, fallback = 0) => {
  const number = parseFloat(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
};

const percent = (value, fallback) => {
  const number = parseFloat(value);
  return Number.isFinite(number) && number > 0 ? Math.min(number, 100) : fallback;
};

export function settingsOf(doc) {
  const settings = doc?.settings ?? {};
  return {
    concurrency: percent(settings.concurrency, DEFAULT_SETTINGS.concurrency),
    growth: toNumber(settings.growth, DEFAULT_SETTINGS.growth),
    utilization: percent(settings.utilization, DEFAULT_SETTINGS.utilization),
  };
}

/** Profil zasobu: nadpisany w projekcie, domyślny z katalogu albo ogólny dla własnych zasobów. */
export function profileOf(doc, resource) {
  const base = DEFAULT_PROFILES[resource] ?? CUSTOM_PROFILE;
  const custom = doc?.profiles?.[resource] ?? {};
  return {
    dest: DESTINATIONS.includes(custom.dest) ? custom.dest : base.dest,
    down: toNumber(custom.down, base.down),
    up: toNumber(custom.up, base.up),
    basis: BASES.includes(custom.basis) ? custom.basis : base.basis,
  };
}

export const isCustomized = (doc, resource) => Boolean(doc?.profiles?.[resource]);

/** Jednoczesność (%) grupy: własna albo ogólna z ustawień. */
export function groupConcurrency(doc, group) {
  return percent(doc?.groups?.[group._key]?.concurrency, settingsOf(doc).concurrency);
}

const emptyFlow = () => ({ down: 0, up: 0 });
const emptyFlows = () => Object.fromEntries(DESTINATIONS.map((dest) => [dest, emptyFlow()]));

/** Przepływność wymagana dla ruchu `kbps` z zapasem na rozwój i dopuszczalnym obciążeniem łącza. */
export function requiredCapacity(kbps, settings) {
  return (kbps * (1 + settings.growth / 100)) / (settings.utilization / 100);
}

/** Najmniejsze typowe łącze (Mb/s), które mieści wymaganą przepływność (kb/s); null – większe niż lista. */
export function suggestLink(requiredKbps, links) {
  if (requiredKbps <= 0) return 0;
  return links.find((mbps) => mbps * 1000 >= requiredKbps) ?? null;
}

/** Ruch jednej grupy: przepływy do Internetu, serwerowni i sieci lokalnej oraz udział zasobów. */
export function groupTraffic(doc, group) {
  const concurrency = groupConcurrency(doc, group);
  const users = toNumber(group.users);
  const activeUsers = Math.ceil((users * concurrency) / 100);
  const devices = estimateHosts(group);
  const flows = emptyFlows();
  const resources = [];
  (group.resources ?? []).forEach((resource) => {
    const profile = profileOf(doc, resource);
    const count = profile.basis === "device" ? devices : activeUsers;
    const down = profile.down * count;
    const up = profile.up * count;
    flows[profile.dest].down += down;
    flows[profile.dest].up += up;
    resources.push({ resource, dest: profile.dest, count, down, up });
  });
  const down = DESTINATIONS.reduce((sum, dest) => sum + flows[dest].down, 0);
  const up = DESTINATIONS.reduce((sum, dest) => sum + flows[dest].up, 0);
  return { group, concurrency, activeUsers, devices, flows, resources, down, up };
}

/** Pełne zestawienie ruchu projektu. */
export function analyzeTraffic(doc, groups = []) {
  const settings = settingsOf(doc);
  const rows = groups.map((group) => {
    const row = groupTraffic(doc, group);
    const required = requiredCapacity(Math.max(row.down, row.up), settings);
    return { ...row, required, link: suggestLink(required, LAN_LINKS) };
  });

  const totals = emptyFlows();
  const byResource = new Map();
  rows.forEach((row) => {
    DESTINATIONS.forEach((dest) => {
      totals[dest].down += row.flows[dest].down;
      totals[dest].up += row.flows[dest].up;
    });
    row.resources.forEach((item) => {
      const entry = byResource.get(item.resource) ?? { resource: item.resource, dest: item.dest, down: 0, up: 0, groups: 0 };
      entry.down += item.down;
      entry.up += item.up;
      entry.groups += 1;
      byResource.set(item.resource, entry);
    });
  });

  const internetRequired = requiredCapacity(Math.max(totals.internet.down, totals.internet.up), settings);
  const serverRequired = requiredCapacity(Math.max(totals.server.down, totals.server.up), settings);

  return {
    settings,
    rows,
    totals,
    internet: { ...totals.internet, required: internetRequired, link: suggestLink(internetRequired, INTERNET_LINKS) },
    server: { ...totals.server, required: serverRequired, link: suggestLink(serverRequired, LAN_LINKS) },
    resources: [...byResource.values()].sort((a, b) => b.down + b.up - (a.down + a.up)),
    warnings: trafficWarnings(rows),
  };
}

/** Uwagi do wyników (klucze traffic:warn_<klucz>). */
export function trafficWarnings(rows) {
  const warnings = [];
  rows.forEach((row) => {
    const name = row.group.name || "—";
    if (!row.group.resources?.length) warnings.push({ key: "no_resources", name });
    else if (row.down + row.up === 0) warnings.push({ key: "no_traffic", name });
    if (row.group.access === "wireless" && Math.max(row.down, row.up) > WIFI_AP_CAPACITY) {
      warnings.push({ key: "wifi_heavy", name, aps: Math.ceil(Math.max(row.down, row.up) / WIFI_AP_CAPACITY) });
    }
    if (row.link === null) warnings.push({ key: "group_too_big", name });
  });
  return warnings;
}

/** Przepływność w czytelnych jednostkach: kb/s, Mb/s albo Gb/s. */
export function formatRate(kbps, language = "pl") {
  const format = (value, digits) =>
    new Intl.NumberFormat(language, { maximumFractionDigits: digits }).format(value);
  if (!kbps) return "0";
  if (kbps < 1000) return `${format(kbps, 0)} kb/s`;
  const mbps = kbps / 1000;
  if (mbps < 1000) return `${format(mbps, mbps < 100 ? 1 : 0)} Mb/s`;
  return `${format(mbps / 1000, 2)} Gb/s`;
}

/** Łącze z listy (Mb/s) w czytelnej postaci. */
export function formatLink(mbps, language = "pl") {
  if (mbps === null || mbps === undefined) return null;
  return formatRate(mbps * 1000, language);
}

// Grupy robocze: słowniki pól, szablony typowych działów i reguły ostrzeżeń.
//
// Wiersz grupy (dokument "workgroups" edytowany na żywo):
// { _key, name, users, devices_per_user, shared_devices, resources: [...], location,
//   access, sensitivity, priority, notes }
// Zasoby to klucze z RESOURCES albo własne nazwy wpisane przez użytkownika.
// Etykiety: public/locales/<język>/workgroups.json (res_<klucz>, access_<...>, ...).

export const RESOURCES = [
  "internet",
  "email",
  "file_server",
  "erp",
  "crm",
  "database",
  "printers",
  "voip",
  "video",
  "web_apps",
  "cloud",
  "remote_access",
  "cameras",
  "backup",
];

export const ACCESS = ["wired", "wireless", "both"];
export const SENSITIVITY = ["public", "internal", "confidential", "restricted"];
export const PRIORITY = ["low", "medium", "high"];

export const SENSITIVE = ["confidential", "restricted"];
export const MAX_HOSTS_IN_24 = 254; // tyle hostów mieści podsieć /24

export const EMPTY_GROUP = {
  name: "",
  users: 0,
  devices_per_user: 1,
  shared_devices: 0,
  resources: [],
  location: "",
  access: "wired",
  sensitivity: "internal",
  priority: "medium",
  notes: "",
};

// Typowe działy – punkt wyjścia do dopasowania (nazwa: workgroups:tpl_<id>)
export const TEMPLATES = [
  { id: "management", users: 4, devices_per_user: 2, shared_devices: 1,
    resources: ["email", "erp", "file_server", "video", "remote_access", "internet"],
    access: "both", sensitivity: "restricted", priority: "high" },
  { id: "accounting", users: 6, devices_per_user: 1, shared_devices: 2,
    resources: ["erp", "database", "file_server", "email", "printers", "backup"],
    access: "wired", sensitivity: "confidential", priority: "high" },
  { id: "hr", users: 3, devices_per_user: 1, shared_devices: 1,
    resources: ["erp", "file_server", "email", "printers"],
    access: "wired", sensitivity: "confidential", priority: "medium" },
  { id: "sales", users: 10, devices_per_user: 2, shared_devices: 1,
    resources: ["crm", "email", "voip", "internet", "video"],
    access: "both", sensitivity: "internal", priority: "medium" },
  { id: "it", users: 3, devices_per_user: 2, shared_devices: 2,
    resources: ["remote_access", "database", "file_server", "backup", "internet", "cloud"],
    access: "both", sensitivity: "restricted", priority: "high" },
  { id: "production", users: 15, devices_per_user: 0.5, shared_devices: 3,
    resources: ["erp", "printers", "web_apps"],
    access: "wired", sensitivity: "internal", priority: "medium" },
  { id: "guests", users: 20, devices_per_user: 1, shared_devices: 0,
    resources: ["internet"],
    access: "wireless", sensitivity: "public", priority: "low" },
  { id: "cctv", users: 0, devices_per_user: 1, shared_devices: 8,
    resources: ["cameras", "backup"],
    access: "wired", sensitivity: "internal", priority: "medium" },
];

const toNumber = (value) => {
  const number = parseFloat(value);
  return Number.isNaN(number) || number < 0 ? 0 : number;
};

/** Szacowana liczba hostów: użytkownicy × urządzenia na osobę + urządzenia współdzielone. */
export function estimateHosts(group) {
  const perUser = group.devices_per_user === "" || group.devices_per_user == null ? 1 : toNumber(group.devices_per_user);
  return Math.ceil(toNumber(group.users) * perUser + toNumber(group.shared_devices));
}

const normalize = (name) => (name || "").trim().toLowerCase();

/** Lista kluczy ostrzeżeń (workgroups:warn_<klucz>) dla grupy – pomagają poprawić podział. */
export function groupWarnings(group, groups) {
  const warnings = [];
  const name = normalize(group.name);
  if (!name) warnings.push("name_missing");
  else if (groups.filter((other) => normalize(other.name) === name).length > 1) warnings.push("duplicate_name");
  if (estimateHosts(group) === 0) warnings.push("no_hosts");
  if (!group.resources?.length) warnings.push("no_resources");
  if (SENSITIVE.includes(group.sensitivity) && group.access !== "wired") warnings.push("sensitive_wireless");
  if (estimateHosts(group) > MAX_HOSTS_IN_24) warnings.push("large_group");
  return warnings;
}

/** Etykieta zasobu: tłumaczenie dla zasobów z katalogu, własna nazwa dla pozostałych. */
export const resourceLabel = (t, resource) =>
  RESOURCES.includes(resource) ? t(`workgroups:res_${resource}`) : resource;

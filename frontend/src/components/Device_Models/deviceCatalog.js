// Katalog modułu "Modele urządzeń": typy, parametry, szablony i powiązanie ze schematem logicznym.
//
// Model urządzenia (dokument "devices" edytowany na żywo):
// { _key, type, vendor, name, price, spare, shop_url,
//   access_ports, access_speed, uplink_ports, uplink_speed,   – porty (urządzenia sieciowe)
//   poe, poe_budget,                                          – zasilanie PoE (switche)
//   poe_draw,                                                 – pobór PoE (AP, kamery, telefony)
//   wifi_standard, max_clients,                               – punkty dostępowe
//   rack_units, power_w,                                      – szafa rack, zasilanie
//   specs: [...] }                                            – pozostałe parametry (dowolny tekst)
//
// Urządzenie na schemacie: { id, type, name, img, model_key, model } – model_key wskazuje model,
// `model` (nazwa) zostaje dla zgodności ze starszymi danymi i dla asystenta AI.

export const SPEEDS = ["100M", "1G", "2.5G", "5G", "10G", "25G", "40G", "100G"];
export const WIFI_STANDARDS = ["Wi-Fi 5", "Wi-Fi 6", "Wi-Fi 6E", "Wi-Fi 7"];

// Grupy parametrów pokazywane w formularzu zależnie od typu
const PORTS = "ports";
const POE_SOURCE = "poe_source";
const POE_CONSUMER = "poe_consumer";
const WIFI = "wifi";
const RACK = "rack";

// typ modelu -> ikona, grupy parametrów, typowy pobór PoE (W), czy to przełącznik
export const MODEL_TYPES = {
  router: { icon: "/icons/ruter.png", groups: [PORTS, RACK] },
  switch_l2: { icon: "/icons/switchL2.png", groups: [PORTS, POE_SOURCE, RACK], switch: true },
  switch_l3: { icon: "/icons/switchL3.png", groups: [PORTS, POE_SOURCE, RACK], switch: true },
  firewall: { icon: "/icons/firewall.png", groups: [PORTS, RACK] },
  ips: { icon: "/icons/ips.png", groups: [PORTS, RACK] },
  ap: { icon: "/icons/AP.png", groups: [PORTS, POE_CONSUMER, WIFI], poe: 15 },
  server: { icon: "/icons/serwer.png", groups: [PORTS, RACK] },
  pc: { icon: "/icons/pc.png", groups: [] },
  laptop: { icon: "/icons/laptop.png", groups: [] },
  printer: { icon: "/icons/printer.png", groups: [] },
  voip: { icon: "/icons/voip.png", groups: [POE_CONSUMER], poe: 5 },
  camera: { icon: "/icons/camera.png", groups: [POE_CONSUMER], poe: 7 },
  phone: { icon: "/icons/mobilephone.png", groups: [] },
  modem: { icon: "/icons/modem.png", groups: [PORTS] },
  other: { icon: null, groups: [PORTS, POE_CONSUMER, RACK] },
};

export const hasGroup = (type, group) => (MODEL_TYPES[type] ?? MODEL_TYPES.other).groups.includes(group);
export const GROUPS = { PORTS, POE_SOURCE, POE_CONSUMER, WIFI, RACK };

// Typ urządzenia na schemacie (klucz z palety Diagram.jsx) -> typ modelu
const DIAGRAM_TO_MODEL = {
  Router: "router",
  Switch: "switch_l2",
  Switch3: "switch_l3",
  Firewall: "firewall",
  ASA: "firewall",
  IPS: "ips",
  AP: "ap",
  Server: "server",
  PC: "pc",
  Laptop: "laptop",
  Printer: "printer",
  VoIP: "voip",
  CameraIP: "camera",
  MobilePhone: "phone",
  Modem: "modem",
  Cloud: null, // Internet – bez modelu
};

// Starsze urządzenia na schemacie nie mają pola `type` – rozpoznajemy je po ikonie
const ICON_TO_DIAGRAM = {
  "/icons/ruter.png": "Router",
  "/icons/switchL2.png": "Switch",
  "/icons/switchL3.png": "Switch3",
  "/icons/firewall.png": "Firewall",
  "/icons/asa.png": "ASA",
  "/icons/ips.png": "IPS",
  "/icons/AP.png": "AP",
  "/icons/serwer.png": "Server",
  "/icons/pc.png": "PC",
  "/icons/laptop.png": "Laptop",
  "/icons/printer.png": "Printer",
  "/icons/voip.png": "VoIP",
  "/icons/camera.png": "CameraIP",
  "/icons/mobilephone.png": "MobilePhone",
  "/icons/modem.png": "Modem",
  "/icons/internet.png": "Cloud",
};

/** Typ modelu odpowiadający urządzeniu ze schematu; null – urządzenie bez modelu (Internet). */
export function deviceModelType(device) {
  const diagramType = device.type ?? ICON_TO_DIAGRAM[device.img];
  if (!diagramType) return "other";
  return diagramType in DIAGRAM_TO_MODEL ? DIAGRAM_TO_MODEL[diagramType] : "other";
}

/** Model przypisany do urządzenia (po kluczu, a w starszych danych – po nazwie). */
export function findModel(models, device) {
  if (device.model_key) return models.find((model) => model._key === device.model_key) ?? null;
  if (device.model) return models.find((model) => model.name === device.model) ?? null;
  return null;
}

/** Pełna nazwa modelu (producent + model) – używana też jako nazwa pozycji w kosztorysie. */
export const modelLabel = (model) => [model.vendor, model.name].filter(Boolean).join(" ").trim();

export const num = (value) => {
  const number = parseFloat(value);
  return Number.isNaN(number) || number < 0 ? 0 : number;
};

/** Pobór PoE urządzenia: z modelu albo typowy dla jego typu (W). */
export const poeDraw = (model, type) => (model && num(model.poe_draw) > 0 ? num(model.poe_draw) : MODEL_TYPES[type]?.poe ?? 0);

export const EMPTY_MODEL = {
  type: "switch_l2",
  vendor: "",
  name: "",
  price: "",
  currency: "PLN",
  spare: 0,
  shop_url: "",
  access_ports: "",
  access_speed: "1G",
  uplink_ports: "",
  uplink_speed: "10G",
  poe: false,
  poe_budget: "",
  poe_draw: "",
  wifi_standard: "Wi-Fi 6",
  max_clients: "",
  rack_units: "",
  power_w: "",
  specs: [],
};

// Ogólne szablony (bez konkretnych producentów i cen – te uzupełnia użytkownik).
// Nazwa: device:tpl_<id>
export const TEMPLATES = [
  { id: "access24poe", type: "switch_l2", access_ports: 24, access_speed: "1G", uplink_ports: 4, uplink_speed: "10G",
    poe: true, poe_budget: 370, rack_units: 1, power_w: 450 },
  { id: "access48poe", type: "switch_l2", access_ports: 48, access_speed: "1G", uplink_ports: 4, uplink_speed: "10G",
    poe: true, poe_budget: 740, rack_units: 1, power_w: 900 },
  { id: "access24", type: "switch_l2", access_ports: 24, access_speed: "1G", uplink_ports: 4, uplink_speed: "1G",
    poe: false, rack_units: 1, power_w: 40 },
  { id: "core", type: "switch_l3", access_ports: 24, access_speed: "10G", uplink_ports: 4, uplink_speed: "40G",
    poe: false, rack_units: 1, power_w: 250 },
  { id: "router", type: "router", access_ports: 4, access_speed: "1G", uplink_ports: 2, uplink_speed: "10G",
    rack_units: 1, power_w: 60 },
  { id: "firewall", type: "firewall", access_ports: 8, access_speed: "1G", uplink_ports: 2, uplink_speed: "10G",
    rack_units: 1, power_w: 80 },
  { id: "ap", type: "ap", access_ports: 1, access_speed: "2.5G", poe_draw: 15, wifi_standard: "Wi-Fi 6", max_clients: 50 },
  { id: "camera", type: "camera", poe_draw: 7 },
  { id: "voip", type: "voip", poe_draw: 5 },
  { id: "server", type: "server", access_ports: 2, access_speed: "10G", rack_units: 1, power_w: 400 },
];

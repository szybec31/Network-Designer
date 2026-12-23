// Konfiguracja edytora schematu logicznego: typy urządzeń i połączeń.
//
// Schemat (dokument "topology" edytowany na żywo):
// { devices:     [{ id, type, x, y, name, img, ip, vlan, model_key, model, description }],
//   connections: [{ _key, fromId, toId, type, from_port, to_port, label }],
//   zones:       [{ _key, x, y, width, height, name, stroke, fill }],
//   notes:       [{ id, x, y, text, fontSize, fill }] }
// x, y urządzenia to lewy górny róg ikony (DEVICE_SIZE × DEVICE_SIZE).

export const DEVICE_SIZE = 64;
export const GRID = 20;

// typ -> ikona i nazwa domyślna (klucz tłumaczenia albo nazwa stała)
export const DEVICE_TYPES = {
  Router: { image: "/icons/ruter.png", name: "Router" },
  Switch: { image: "/icons/switchL2.png", name: "Switch L2" },
  Switch3: { image: "/icons/switchL3.png", name: "Switch L3" },
  Firewall: { image: "/icons/firewall.png", nameKey: "diagram:firewall" },
  ASA: { image: "/icons/asa.png", name: "ASA" },
  IPS: { image: "/icons/ips.png", name: "IPS/IDS" },
  AP: { image: "/icons/AP.png", name: "AP" },
  Server: { image: "/icons/serwer.png", nameKey: "diagram:server" },
  PC: { image: "/icons/pc.png", name: "PC" },
  Laptop: { image: "/icons/laptop.png", name: "Laptop" },
  Printer: { image: "/icons/printer.png", nameKey: "diagram:printer" },
  VoIP: { image: "/icons/voip.png", name: "VoIP" },
  CameraIP: { image: "/icons/camera.png", nameKey: "diagram:camera" },
  MobilePhone: { image: "/icons/mobilephone.png", nameKey: "diagram:phone" },
  Modem: { image: "/icons/modem.png", name: "Modem" },
  Cloud: { image: "/icons/internet.png", name: "Internet" },
};

export const deviceTypeName = (type, t) => {
  const config = DEVICE_TYPES[type];
  if (!config) return type;
  return config.nameKey ? t(config.nameKey) : config.name;
};

// typ połączenia -> wygląd linii (label: klucz tłumaczenia)
export const CONNECTION_TYPES = {
  copper: { labelKey: "diagram:twisted", icon: "/icons/copper.png", color: "#1f2937", width: 3 },
  fiber: { labelKey: "diagram:fiber", icon: "/icons/fiber.png", color: "#d4a017", width: 3 },
  vpn: { labelKey: "diagram:vpn", icon: "/icons/vpn.png", color: "#2563eb", width: 4, dash: [14, 6] },
  wifi: { labelKey: "diagram:wifi", icon: "/icons/wifi.png", color: "#475569", width: 2.5, dash: [8, 6] },
  bluetooth: { labelKey: "diagram:blue", icon: "/icons/bluetooth.png", color: "#4338ca", width: 2.5, dash: [4, 5] },
  console: { labelKey: "diagram:console", icon: "/icons/console.png", color: "#0891b2", width: 2.5 },
  serial: { labelKey: "diagram:serial", icon: "/icons/serial.png", color: "#dc2626", width: 3 },
  usb: { labelKey: "diagram:usb", icon: "/icons/usb.png", color: "#7e22ce", width: 2.5 },
};

export const ZONE_COLORS = ["#2563eb", "#16a34a", "#dc2626", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#475569"];
export const NOTE_COLORS = ["#111827", "#2563eb", "#dc2626", "#16a34a", "#d97706", "#7c3aed"];

export const MAX_LINKS_BETWEEN = 3;

// Starsze urządzenia nie mają pola `type` – rozpoznajemy je po ikonie
const TYPE_BY_IMAGE = Object.fromEntries(Object.entries(DEVICE_TYPES).map(([type, config]) => [config.image, type]));
export const deviceType = (device) => device.type ?? TYPE_BY_IMAGE[device.img] ?? null;

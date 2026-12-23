// Okablowanie strukturalne piętra: rodzaje elementów, tras i kabli.
//
// Dokument "physical:<floor_id>" (edytowany na żywo), współrzędne w pikselach oryginalnego planu:
// { version: 2,
//   items:  [{ id, kind, x, y, name, ports, rack, note, units }],   – szafy, gniazda, AP, kamery...
//   routes: [{ id, kind, points: [[x, y], ...], name }],            – trasy kablowe (korytka, kanały)
//   cables: [{ id, from, to, kind, count, label, waypoints?: [[x, y]] }], – kable gniazdo → szafa
//   settings: { cable, reserve_m, reserve_pct } }
// Kabel bez `waypoints` jest prowadzony automatycznie najkrótszą drogą po trasach kablowych.

export const ITEM_KINDS = {
  rack: { icon: "/icons/rack.png", color: "#6366f1", ports: 0, endpoint: false },
  outlet: { icon: "/icons/socket.png", color: "#0ea5e9", ports: 2, endpoint: true },
  ap: { icon: "/icons/AP.png", color: "#22c55e", ports: 1, endpoint: true },
  camera: { icon: "/icons/camera.png", color: "#f97316", ports: 1, endpoint: true },
  printer: { icon: "/icons/printer.png", color: "#a855f7", ports: 1, endpoint: true },
  phone: { icon: "/icons/voip.png", color: "#14b8a6", ports: 1, endpoint: true },
  device: { icon: "/icons/pc.png", color: "#64748b", ports: 1, endpoint: true },
};

export const ROUTE_KINDS = {
  tray: { color: "#f59e0b", width: 6, dash: null },
  duct: { color: "#10b981", width: 5, dash: [14, 6] },
  ceiling: { color: "#8b5cf6", width: 5, dash: [4, 6] },
  floor: { color: "#ec4899", width: 5, dash: [18, 6, 4, 6] },
};

// maxLength – maksymalna długość łącza stałego (m): skrętka 90 m (ISO/IEC 11801),
// światłowody dla 10 Gb/s: OM4 ok. 400 m, OS2 do 10 km
export const CABLE_KINDS = {
  cat6: { color: "#2563eb", maxLength: 90, reel: 305 },
  cat6a: { color: "#0891b2", maxLength: 90, reel: 500 },
  om4: { color: "#d946ef", maxLength: 400, reel: 1000 },
  os2: { color: "#eab308", maxLength: 10000, reel: 1000 },
};

export const DEFAULT_SETTINGS = { cable: "cat6", reserve_m: 3, reserve_pct: 10 };
export const PANEL_PORTS = 24; // porty jednego panelu krosowego
export const ITEM_SIZE = 34; // rozmiar ikony na ekranie (px), niezależnie od powiększenia

export const DEFAULT_NAMES = { rack: "PD", outlet: "G", ap: "AP", camera: "CAM", printer: "PRN", phone: "TEL", device: "DEV" };

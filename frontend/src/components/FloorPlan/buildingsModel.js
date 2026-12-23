// Budynki i piętra: pomocnicze funkcje wspólne dla modułów, które korzystają z planów
// (plany pięter, tory kablowe, Wi-Fi, grupy robocze...).
//
// Piętro z API: { floor_id, title, level, image, image_width, image_height,
//                 scale: { points: [[x1, y1], [x2, y2]], distance_m, px_per_m } | null, building }
// Punkty skali i wymiary są w pikselach oryginalnego obrazu planu.

/** Nazwa kondygnacji: parter, piętro N albo poziom podziemny -N. */
export function levelLabel(level, t) {
  const value = Number(level) || 0;
  if (value === 0) return t("floorplan:level_ground");
  if (value > 0) return t("floorplan:level_above", { level: value });
  return t("floorplan:level_below", { level: value });
}

/** Piętra posortowane od najniższej kondygnacji. */
export const sortFloors = (floors = []) =>
  [...floors].sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || a.floor_id - b.floor_id);

/** Proponowana kondygnacja nowego piętra: o jeden wyżej niż najwyższe. */
export const nextLevel = (floors = []) =>
  floors.length ? Math.max(...floors.map((floor) => Number(floor.level) || 0)) + 1 : 0;

/** Wymiary planu w metrach (gdy piętro ma skalę i znane wymiary obrazu), inaczej null. */
export function floorSize(floor) {
  const ratio = floor?.scale?.px_per_m;
  if (!ratio || !floor.image_width || !floor.image_height) return null;
  return {
    width: floor.image_width / ratio,
    height: floor.image_height / ratio,
    area: (floor.image_width / ratio) * (floor.image_height / ratio),
  };
}

/** Odległość dwóch punktów w pikselach. */
export const pixelDistance = ([x1, y1], [x2, y2]) => Math.hypot(x2 - x1, y2 - y1);

/** Etykieta lokalizacji "Budynek · Piętro" (np. do grup roboczych). */
export const locationLabel = (building, floor) => (floor ? `${building.name} · ${floor.title}` : building.name);

/** Wszystkie lokalizacje projektu: każdy budynek i każde jego piętro. */
export function locationOptions(buildings = []) {
  return buildings.flatMap((building) => [
    locationLabel(building),
    ...sortFloors(building.floors).map((floor) => locationLabel(building, floor)),
  ]);
}

/** Wymiary w metrach w czytelnej postaci, np. "42,5 × 18 m". */
export function formatMeters(value, language = "pl") {
  return new Intl.NumberFormat(language, { maximumFractionDigits: value < 10 ? 1 : 0 }).format(value);
}

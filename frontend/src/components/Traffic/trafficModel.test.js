import { analyzeTraffic, formatRate, groupTraffic, profileOf, requiredCapacity, suggestLink, LAN_LINKS } from "./trafficModel";

const office = { _key: "g1", name: "Biuro", users: 10, devices_per_user: 1, shared_devices: 0,
  resources: ["internet", "erp", "printers"], access: "wired" };
const cctv = { _key: "g2", name: "Monitoring", users: 0, devices_per_user: 1, shared_devices: 8,
  resources: ["cameras"], access: "wired" };

describe("trafficModel", () => {
  it("liczy ruch grupy według aktywnych użytkowników i kierunków", () => {
    const row = groupTraffic({}, office); // 70% z 10 = 7 aktywnych
    expect(row.activeUsers).toBe(7);
    expect(row.flows.internet).toEqual({ down: 14000, up: 2100 });
    expect(row.flows.server).toEqual({ down: 2100, up: 1050 });
    expect(row.flows.lan).toEqual({ down: 140, up: 2100 });
  });

  it("kamery liczy na urządzenie, bez jednoczesności", () => {
    const row = groupTraffic({ settings: { concurrency: 10 } }, cctv);
    expect(row.flows.server.up).toBe(32000);
  });

  it("uwzględnia profile i jednoczesność ustawione w projekcie", () => {
    const doc = { profiles: { erp: { dest: "internet", down: 1000 } }, groups: { g1: { concurrency: 50 } } };
    expect(profileOf(doc, "erp")).toEqual({ dest: "internet", down: 1000, up: 150, basis: "user" });
    const row = groupTraffic(doc, office); // 5 aktywnych
    expect(row.flows.internet.down).toBe(5 * 2000 + 5 * 1000);
    expect(row.flows.server.down).toBe(0);
  });

  it("sumuje projekt i dobiera łącza z zapasem", () => {
    const result = analyzeTraffic({}, [office, cctv]);
    expect(result.server.up).toBe(1050 + 32000);
    // 33 050 kb/s × 1,3 / 0,7 ≈ 61 379 kb/s → łącze 100 Mb/s
    expect(result.server.link).toBe(100);
    // Internet: 14 000 kb/s × 1,3 / 0,7 = 26 000 kb/s → 50 Mb/s
    expect(result.internet.link).toBe(50);
    expect(result.resources[0].resource).toBe("cameras");
  });

  it("dobiera łącze i formatuje jednostki", () => {
    expect(requiredCapacity(700, { growth: 0, utilization: 70 })).toBeCloseTo(1000);
    expect(suggestLink(0, LAN_LINKS)).toBe(0);
    expect(suggestLink(150000, LAN_LINKS)).toBe(1000);
    expect(suggestLink(1e9, LAN_LINKS)).toBeNull();
    expect(formatRate(850)).toBe("850 kb/s");
    expect(formatRate(14000)).toBe("14 Mb/s");
    expect(formatRate(2500000, "en")).toBe("2.5 Gb/s");
  });

  it("ostrzega przed ciężkim ruchem Wi-Fi i grupą bez zasobów", () => {
    const wifi = { _key: "g3", name: "Goście", users: 200, resources: ["video"], access: "wireless" };
    const empty = { _key: "g4", name: "Pusta", users: 3, resources: [] };
    const keys = analyzeTraffic({}, [wifi, empty]).warnings.map((w) => w.key);
    expect(keys).toEqual(["wifi_heavy", "no_resources"]);
  });
});

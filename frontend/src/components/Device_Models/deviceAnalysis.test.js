import { analyze, buildBom } from "./deviceAnalysis";
import { deviceModelType, findModel } from "./deviceCatalog";

const switch24 = { _key: "sw", type: "switch_l2", name: "SW24", price: 1000, spare: 1, access_ports: 24,
  uplink_ports: 2, poe: true, poe_budget: 20, rack_units: 1, power_w: 50 };
const ap = { _key: "ap", type: "ap", name: "AP", price: 500, poe_draw: 15, max_clients: 30 };
const unusedModel = { _key: "x", type: "router", name: "R" };

const topology = {
  devices: [
    { id: 1, type: "Switch", name: "SW-1", model_key: "sw" },
    { id: 2, type: "AP", name: "AP-1", model_key: "ap" },
    { id: 3, type: "AP", name: "AP-2", model: "AP" }, // starsze dane: model po nazwie
    { id: 4, img: "/icons/pc.png", name: "PC-1" },
    { id: 5, img: "/icons/internet.png", name: "Internet" },
  ],
  connections: [
    { fromId: 1, toId: 2, type: "copper" },
    { fromId: 3, toId: 1, type: "copper" },
    { fromId: 1, toId: 4, type: "copper" },
    { fromId: 1, toId: 5, type: "fiber" },
    { fromId: 1, toId: 5, type: "fiber" },
    { fromId: 1, toId: 5, type: "fiber" },
  ],
};

test("typ urządzenia ze schematu i przypisany model", () => {
  expect(deviceModelType(topology.devices[3])).toBe("pc");
  expect(deviceModelType(topology.devices[4])).toBeNull();
  expect(findModel([switch24, ap], topology.devices[2])).toBe(ap);
});

test("zestawienie liczy sztuki ze schematu i zapas", () => {
  const bom = buildBom([switch24, ap, unusedModel], topology.devices);
  expect(bom.rows.map((row) => [row.model.name, row.onDiagram, row.total])).toEqual([
    ["SW24", 1, 2],
    ["AP", 2, 2],
    ["R", 0, 0],
  ]);
  expect(bom.total).toBe(3000);

  // ceny w różnych walutach – suma przeliczona na walutę podsumowania
  const priced = [{ ...switch24, price: 100, currency: "EUR" }, ap, unusedModel];
  const mixed = buildBom(priced, topology.devices, { EUR: 4 }, "PLN");
  expect(mixed.rows[0].currency).toBe("EUR");
  expect(mixed.total).toBe(bom.total - bom.rows[0].value + mixed.rows[0].value * 4);
  expect(buildBom(priced, topology.devices, {}, "PLN").sum.missing).toEqual(["EUR"]);
});

test("analiza: PoE, światłowody, brak modelu, zapotrzebowanie", () => {
  const workgroups = [
    { name: "Biuro", users: 30, access: "wired" },
    { name: "Goście", users: 70, access: "wireless" },
  ];
  const keys = analyze({ models: [switch24, ap, unusedModel], topology, workgroups }).map((f) => `${f.level}:${f.key}`);
  expect(keys).toEqual([
    "error:poe_budget", // 2 × 15 W > 20 W
    "error:wired_short", // 30 hostów, 24 porty
    "warning:unassigned", // PC-1 bez modelu (Internet się nie liczy)
    "warning:fiber", // 3 światłowody, 2 uplinki
    "warning:wireless_short", // 70 klientów, 2 × 30
    "info:unused",
    "info:rack",
  ]);
});

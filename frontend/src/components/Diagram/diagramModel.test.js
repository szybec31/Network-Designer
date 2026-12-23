import {
  applyInverse,
  checkTopology,
  diffAction,
  duplicateSelection,
  emptySelection,
  invertAction,
  ipInSubnet,
  moveSelection,
  nextFreeIp,
  removeSelection,
} from "./diagramModel";

const topology = {
  devices: [
    { id: 1, type: "Router", x: 0, y: 0, name: "R1", ip: "10.0.0.1", vlan: "Biuro" },
    { id: 2, type: "Switch", x: 200, y: 0, name: "SW1" },
    { id: 3, type: "PC", x: 400, y: 0, name: "PC1", ip: "10.0.0.1" },
    { img: "/icons/pc.png", id: 4, x: 400, y: 200, name: "PC1" },
  ],
  connections: [
    { _key: "c1", fromId: 1, toId: 2, type: "copper" },
    { _key: "c2", fromId: 2, toId: 3, type: "copper" },
    { _key: "c3", fromId: 3, toId: 4, type: "wifi" },
  ],
  zones: [{ _key: "z1", x: 0, y: 0, width: 100, height: 100, name: "DMZ" }],
  notes: [],
};

test("cofnięcie własnej zmiany nie nadpisuje cudzych zmian", () => {
  const moved = moveSelection(topology, { ...emptySelection(), devices: new Set([2]) }, 20, 0);
  const action = diffAction(topology, moved);
  expect(action.devices).toHaveLength(1);
  // w międzyczasie ktoś inny zmienił nazwę przesuniętego urządzenia
  const remote = { ...moved, devices: moved.devices.map((d) => (d.id === 2 ? { ...d, name: "Core" } : d)) };
  const undone = applyInverse(remote, action);
  expect(undone.devices.find((d) => d.id === 2)).toMatchObject({ x: 200, name: "Core" });
  // ponowienie
  expect(applyInverse(undone, invertAction(action)).devices.find((d) => d.id === 2).x).toBe(220);
});

test("usunięcie zaznaczenia zabiera połączenia, a cofnięcie je przywraca", () => {
  const sel = { ...emptySelection(), devices: new Set([2]) };
  const removed = removeSelection(topology, sel);
  expect(removed.devices.map((d) => d.id)).toEqual([1, 3, 4]);
  expect(removed.connections.map((c) => c._key)).toEqual(["c3"]);
  const restored = applyInverse(removed, diffAction(topology, removed));
  expect(restored.devices).toHaveLength(4);
  expect(restored.connections.map((c) => c._key).sort()).toEqual(["c1", "c2", "c3"]);
  expect(diffAction(topology, topology)).toBeNull();
});

test("powielenie kopiuje połączenia między zaznaczonymi i pomija adres IP", () => {
  let n = 0;
  const { topology: result, selection } = duplicateSelection(
    topology,
    { ...emptySelection(), devices: new Set([1, 2]) },
    () => `k${(n += 1)}`
  );
  expect(result.devices).toHaveLength(6);
  const copies = result.devices.filter((d) => selection.devices.has(d.id));
  expect(copies.map((d) => [d.name, d.x, d.ip])).toEqual([["R1", 40, undefined], ["SW1", 240, undefined]]);
  expect(result.connections).toHaveLength(4);
  const copy = result.connections[3];
  expect(selection.devices.has(copy.fromId) && selection.devices.has(copy.toId)).toBe(true);
});

test("adresy IP w podsieci VLAN-u", () => {
  const subnet = { vlan: "Biuro", network: "10.0.0.0", prefix: "/29", first_host: "10.0.0.1", last_host: "10.0.0.6" };
  expect(ipInSubnet("10.0.0.6", subnet)).toBe(true);
  expect(ipInSubnet("10.0.0.7", subnet)).toBe(false);
  expect(ipInSubnet("abc", subnet)).toBeNull();
  expect(nextFreeIp(subnet, topology.devices)).toBe("10.0.0.2");
});

test("kontrola schematu", () => {
  const subnets = [{ vlan: "Biuro", network: "10.0.1.0", prefix: "/24", first_host: "10.0.1.1", last_host: "10.0.1.254" }];
  const findings = checkTopology(
    { ...topology, devices: [...topology.devices, { id: 5, type: "Server", x: 0, y: 400, name: "SRV", ip: "300.1.1.1", vlan: "Inny" }] },
    { vlans: [{ work_group: "Biuro" }], subnets }
  );
  const keys = findings.map((f) => f.key);
  expect(keys).toEqual(expect.arrayContaining([
    "invalid_ip", "ip_outside", "duplicate_ip", "isolated", "duplicate_name", "unknown_vlan",
  ]));
  expect(keys).toContain("wifi_no_ap"); // PC–PC przez Wi-Fi bez punktu dostępowego (PC4 rozpoznany po ikonie)
});

describe("mergeActions", () => {
  it("łączy kolejne zmiany pola w jeden krok cofania", () => {
    const { mergeActions, diffAction, applyInverse } = require("./diagramModel");
    const t0 = { devices: [{ id: "a", name: "R" }] };
    const t1 = { devices: [{ id: "a", name: "R1" }] };
    const t2 = { devices: [{ id: "a", name: "R12" }] };
    const merged = mergeActions(diffAction(t0, t1), diffAction(t1, t2));
    expect(applyInverse(t2, merged).devices).toEqual(t0.devices);
    expect(merged.devices).toHaveLength(1);
  });
});

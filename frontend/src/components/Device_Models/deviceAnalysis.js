// Zestawienie sprzętu i analiza, czy zaplanowany sprzęt wystarczy.
//
// Wynik analizy to lista ustaleń { level, key, params }:
//   level – "error" | "warning" | "ok" | "info",
//   key   – klucz tłumaczenia device:check_<key>, params – wartości do wstawienia.
import { estimateHosts } from "../Workgroups/workgroupConfig";
import { currencyOf, sumIn } from "../../currency/currency";
import { MODEL_TYPES, deviceModelType, findModel, modelLabel, num, poeDraw } from "./deviceCatalog";

// połączenia zajmujące port sieciowy (pozostałe: Wi-Fi, VPN, konsola, USB…)
const WIRED_LINKS = ["copper", "fiber"];
const RECOMMENDED_RESERVE = 1.2; // zapas 20% portów dostępowych
const LEVEL_ORDER = { error: 0, warning: 1, ok: 2, info: 3 };

const ports = (model) => num(model.access_ports) + num(model.uplink_ports);
const deviceName = (device) => device.name || `#${device.id}`;

/**
 * Zestawienie: ile sztuk każdego modelu jest na schemacie, zapas, razem, wartość (w walucie modelu).
 * `total` – suma w walucie `display` przeliczona kursami `rates` (patrz currency/currency.js).
 */
export function buildBom(models, devices, rates = {}, display = "PLN") {
  const rows = models.map((model) => {
    const onDiagram = devices.filter((device) => findModel(models, device) === model).length;
    const spare = num(model.spare);
    const total = onDiagram + spare;
    const price = num(model.price);
    return { model, onDiagram, spare, total, price, currency: currencyOf(model.currency), value: total * price };
  });
  const sum = sumIn(rows.map((row) => ({ amount: row.value, currency: row.currency })), display, rates);
  return { rows, total: sum.total, sum };
}

export function analyze({ models = [], topology = {}, workgroups = [] }) {
  const devices = topology.devices ?? [];
  const connections = topology.connections ?? [];
  const byId = new Map(devices.map((device) => [device.id, device]));
  const findings = [];
  const add = (level, key, params = {}) => findings.push({ level, key, params });

  // --- urządzenia bez modelu, modele nieużywane ---
  const unassigned = devices.filter((device) => deviceModelType(device) !== null && !findModel(models, device));
  if (unassigned.length > 0) {
    add("warning", "unassigned", { count: unassigned.length, names: unassigned.slice(0, 5).map(deviceName).join(", ") });
  }
  const { rows } = buildBom(models, devices);
  const unused = rows.filter((row) => row.total === 0).map((row) => modelLabel(row.model) || "—");
  if (unused.length > 0) add("info", "unused", { names: unused.join(", ") });

  // --- porty: połączenia przewodowe na schemacie a porty modelu ---
  const links = (device, types = WIRED_LINKS) =>
    connections.filter(
      (conn) => types.includes(conn.type) && (conn.fromId === device.id || conn.toId === device.id)
    );
  let portChecks = 0;
  let portProblems = 0;
  devices.forEach((device) => {
    const model = findModel(models, device);
    if (!model || ports(model) === 0) return;
    portChecks += 1;
    const used = links(device).length;
    if (used > ports(model)) {
      portProblems += 1;
      add("error", "ports", { device: deviceName(device), links: used, ports: ports(model) });
    }
    const fiber = links(device, ["fiber"]).length;
    if (fiber > num(model.uplink_ports)) {
      portProblems += 1;
      add("warning", "fiber", { device: deviceName(device), fiber, uplinks: num(model.uplink_ports) });
    }
  });
  if (portChecks > 0 && portProblems === 0) add("ok", "ports_ok", { count: portChecks });

  // --- PoE: urządzenia zasilane PoE podłączone kablem miedzianym do przełącznika ---
  devices.forEach((device) => {
    const model = findModel(models, device);
    if (!model || !MODEL_TYPES[model.type]?.switch) return;
    const consumers = links(device, ["copper"])
      .map((conn) => byId.get(conn.fromId === device.id ? conn.toId : conn.fromId))
      .filter((other) => other && MODEL_TYPES[deviceModelType(other)]?.poe);
    if (consumers.length === 0) return;

    const draw = consumers.reduce((sum, other) => sum + poeDraw(findModel(models, other), deviceModelType(other)), 0);
    const budget = num(model.poe_budget);
    const params = { device: deviceName(device), count: consumers.length, draw, budget };
    if (!model.poe) add("error", "poe_missing", params);
    else if (budget > 0 && draw > budget) add("error", "poe_budget", params);
    else add("ok", "poe_ok", params);
  });

  // --- zapotrzebowanie z grup roboczych ---
  if (workgroups.length === 0) {
    add("info", "no_workgroups");
  } else {
    const wired = workgroups
      .filter((group) => group.access !== "wireless")
      .reduce((sum, group) => sum + estimateHosts(group), 0);
    const wireless = workgroups
      .filter((group) => group.access === "wireless" || group.access === "both")
      .reduce((sum, group) => sum + estimateHosts(group), 0);

    const placed = devices.map((device) => ({ device, model: findModel(models, device) }));
    const accessPorts = placed
      .filter(({ model }) => model && MODEL_TYPES[model.type]?.switch)
      .reduce((sum, { model }) => sum + num(model.access_ports), 0);

    if (wired > 0) {
      const recommended = Math.ceil(wired * RECOMMENDED_RESERVE);
      const params = { need: wired, have: accessPorts, recommended };
      if (accessPorts < wired) add("error", "wired_short", params);
      else if (accessPorts < recommended) add("warning", "wired_tight", params);
      else add("ok", "wired_ok", params);
    }

    if (wireless > 0) {
      const aps = placed.filter(({ device }) => deviceModelType(device) === "ap");
      const capacity = aps.reduce((sum, { model }) => sum + (model ? num(model.max_clients) : 0), 0);
      const params = { need: wireless, have: capacity, aps: aps.length };
      if (aps.length === 0) add("error", "no_ap", params);
      else if (capacity > 0 && capacity < wireless) add("warning", "wireless_short", params);
      else if (capacity > 0) add("ok", "wireless_ok", params);
    }
  }

  // --- szafa rack: miejsce i zasilanie sprzętu z zestawienia ---
  const units = rows.reduce((sum, row) => sum + num(row.model.rack_units) * row.total, 0);
  const power = rows.reduce((sum, row) => sum + num(row.model.power_w) * row.total, 0);
  if (units > 0 || power > 0) add("info", "rack", { units, power });

  return findings.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
}

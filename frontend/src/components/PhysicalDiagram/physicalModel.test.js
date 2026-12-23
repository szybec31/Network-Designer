import {
  buildGraph, computeCables, convertLegacy, diffDoc, numberItems, planCables, polylineLength, revertDoc,
  routePath, summarize,
} from "./physicalModel";

// korytarz poziomy y=0 od x=0 do 100 i odgałęzienie pionowe x=50 w dół do y=60 (styk typu T)
const routes = [
  { id: "r1", kind: "tray", points: [[0, 0], [100, 0]] },
  { id: "r2", kind: "tray", points: [[50, 0], [50, 60]] },
];

describe("physicalModel – trasy", () => {
  it("łączy trasy w punkcie T i prowadzi kabel najkrótszą drogą", () => {
    const graph = buildGraph(routes);
    expect(graph.edges.get("50,0").size).toBe(3);
    // gniazdo pod odgałęzieniem, szafa przy prawym końcu korytarza
    const path = routePath(graph, [60, 50], [100, 10]);
    expect(path.routed).toBe(true);
    expect(path.points).toEqual([[60, 50], [50, 50], [50, 0], [100, 0], [100, 10]]);
    expect(polylineLength(path.points)).toBe(10 + 50 + 50 + 10);
  });

  it("łączy trasy, które się krzyżują, i trasy kończące się blisko innej", () => {
    const crossing = buildGraph([
      { id: "h", points: [[0, 50], [100, 50]] },
      { id: "v", points: [[40, 0], [40, 100]] },
      { id: "near", points: [[80, 52], [80, 90]] }, // koniec 2 px od korytarza
    ]);
    expect(crossing.edges.get("40,50").size).toBe(4);
    const path = routePath(crossing, [40, 105], [80, 95]);
    expect(path.routed).toBe(true);
    expect(path.points).toEqual([[40, 105], [40, 100], [40, 50], [80, 52], [80, 90], [80, 95]]);
  });

  it("bez tras prowadzi kabel prosto", () => {
    expect(routePath(buildGraph([]), [0, 0], [3, 4])).toEqual({ points: [[0, 0], [3, 4]], routed: false });
  });
});

describe("physicalModel – kable i zestawienie", () => {
  const doc = {
    version: 2,
    items: [
      { id: "pd", kind: "rack", x: 100, y: 10, name: "PD1" },
      { id: "g1", kind: "outlet", x: 60, y: 50, ports: 2 },
      { id: "g2", kind: "outlet", x: 10, y: 10, ports: 1 },
      { id: "ap", kind: "ap", x: 95, y: 5 },
    ],
    routes,
    cables: [],
    settings: { reserve_m: 3, reserve_pct: 0 },
  };

  it("planuje kable do szafy i numeruje gniazda od najbliższego", () => {
    const { cables, assignments } = planCables(doc);
    expect(cables.map((c) => [c.from, c.to, c.count])).toEqual([["g1", "pd", 2], ["g2", "pd", 1], ["ap", "pd", 1]]);
    expect(assignments).toEqual({ g1: "pd", g2: "pd", ap: "pd" });
    const names = numberItems({ ...doc, cables }, 1);
    expect(names).toEqual({ ap: "PD1-01", g2: "PD1-02", g1: "PD1-03/04" });
  });

  it("liczy metry ze skalą i zapasem, ostrzega o za długim kablu", () => {
    const cables = [{ id: "c1", from: "g1", to: "pd", kind: "cat6", count: 2 }];
    // 120 px przy 2 px/m = 60 m + 3 m zapasu
    expect(computeCables({ ...doc, cables }, 2).c1.meters).toBe(63);
    const summary = summarize({ ...doc, cables }, 2);
    expect(summary.byKind).toEqual([{ kind: "cat6", cables: 2, meters: 126, reels: 1 }]);
    expect(summary.racks[0]).toMatchObject({ ports: 2, panels: 1 });
    const long = summarize({ ...doc, cables }, 1); // 120 m + 3 m > 90 m
    expect(long.warnings.some((w) => w.key === "cable_too_long")).toBe(true);
  });

  it("cofa zmianę elementu i usuwa kable do usuniętych elementów", () => {
    const before = { ...doc, cables: [{ id: "c1", from: "g1", to: "pd" }] };
    const after = { ...before, items: before.items.map((i) => (i.id === "g1" ? { ...i, x: 70 } : i)) };
    const action = diffDoc(before, after);
    expect(revertDoc(after, action).items[1].x).toBe(60);
    const withoutRack = { ...before, items: before.items.filter((i) => i.id !== "pd") };
    expect(revertDoc(withoutRack, diffDoc(before, before) ?? {}).cables).toEqual([]);
  });

  it("konwertuje starszy format do pikseli planu", () => {
    const legacy = { sockets: [{ id: 1, x: 426, y: 276, socketNumber: 3 }], racks: [{ id: 2, x: 0, y: 0 }],
      vertices: [], edges: [{ from: 1, to: 2 }] };
    const result = convertLegacy(legacy, 1800, 1200);
    expect(result.items.find((i) => i.kind === "outlet")).toMatchObject({ x: 900, y: 600, name: "G3" });
    expect(result.routes[0].points).toEqual([[900, 600], [48, 48]]);
  });
});

import { applyOps, diff, OpError, withKeys } from "./ops";

// Te same przypadki co LiveOpsTests w api/tests.py – oba algorytmy muszą dawać ten sam wynik.
describe("applyOps", () => {
  test("set, del, insert, remove", () => {
    const doc = { devices: [{ id: 1, x: 0 }, { id: 2, x: 5 }], notes: [] };
    const ops = [
      { op: "set", path: ["devices", { by: "id", eq: 2 }, "x"], value: 9 },
      { op: "insert", path: ["notes"], index: 0, value: { id: "a", text: "hi" }, by: "id" },
      { op: "remove", path: ["devices"], by: "id", eq: 1 },
      { op: "set", path: ["zones"], value: [] },
      { op: "del", path: ["notes", 0, "text"] },
    ];
    expect(applyOps(doc, ops)).toEqual({ devices: [{ id: 2, x: 9 }], notes: [{ id: "a" }], zones: [] });
    expect(doc.devices[1].x).toBe(5);
  });

  test("operacje na nieistniejących elementach są pomijane", () => {
    const doc = [{ _key: "a", v: 1 }];
    const ops = [
      { op: "set", path: [{ by: "_key", eq: "zz" }, "v"], value: 2 },
      { op: "remove", path: [], by: "_key", eq: "zz" },
      { op: "set", path: [5, "v"], value: 2 },
      { op: "insert", path: [], index: 99, value: { _key: "a", v: 7 }, by: "_key" },
    ];
    expect(applyOps(doc, ops)).toEqual([{ _key: "a", v: 7 }]);
    expect(applyOps(doc, [{ op: "set", path: [], value: [] }])).toEqual([]);
  });

  test("niepoprawne operacje", () => {
    expect(() => applyOps({}, [{ op: "boom" }])).toThrow(OpError);
    expect(() => applyOps({}, [{ op: "set", path: [true] }])).toThrow(OpError);
    expect(() => applyOps({}, [{ op: "del", path: [] }])).toThrow(OpError);
  });
});

describe("diff", () => {
  const roundtrip = (a, b) => {
    const ops = diff(a, b);
    expect(applyOps(a, ops)).toEqual(b);
    return ops;
  };

  test("zmiana pola w wierszu z kluczem daje jedną operację", () => {
    const a = [{ _key: "a", hosts: 1 }, { _key: "b", hosts: 2 }];
    const ops = roundtrip(a, [{ _key: "a", hosts: 1 }, { _key: "b", hosts: 5 }]);
    expect(ops).toEqual([{ op: "set", path: [{ by: "_key", eq: "b" }, "hosts"], value: 5 }]);
  });

  test("dodawanie, usuwanie i zmiana kolejności", () => {
    const a = { devices: [{ id: 1 }, { id: 2 }, { id: 3 }], connections: [{ fromId: 1, toId: 2 }] };
    roundtrip(a, { devices: [{ id: 1 }, { id: 4 }, { id: 3 }], connections: [] });
    roundtrip(a, { devices: [{ id: 3 }, { id: 1 }], connections: [{ fromId: 1, toId: 2 }, { fromId: 2, toId: 3 }] });
    roundtrip([1, 2, 3], [1, 3]);
    roundtrip({ a: 1, b: { c: 2 } }, { b: { c: 3 }, d: null });
    expect(diff({ a: [1] }, { a: [1] })).toEqual([]);
  });

  test("równoległe zmiany różnych wierszy łączą się", () => {
    const base = [{ _key: "a", v: 1 }, { _key: "b", v: 1 }];
    const mine = diff(base, [{ _key: "a", v: 2 }, { _key: "b", v: 1 }]);
    const theirs = diff(base, [{ _key: "b", v: 1 }]); // ktoś usunął wiersz "a"
    // serwer zastosował najpierw cudzą zmianę, potem moją – moja zmiana usuniętego wiersza jest pomijana
    expect(applyOps(applyOps(base, theirs), mine)).toEqual([{ _key: "b", v: 1 }]);
  });

  test("withKeys dodaje klucze tylko tam, gdzie ich brak", () => {
    const rows = withKeys([{ _key: "x" }, { a: 1 }]);
    expect(rows[0]._key).toBe("x");
    expect(typeof rows[1]._key).toBe("string");
  });
});

import {
  INTERVIEW_TEMPLATE,
  applyTemplate,
  autoLayout,
  colorOf,
  hiddenIds,
  kindCounts,
  makeChild,
  moveSubtree,
  removeSubtree,
  subtreeIds,
} from "./mindmapModel";

const base = [
  { id: "r", parent: null, text: "Biuro", x: 0, y: 0 },
  { id: "a", parent: "r", text: "Użytkownicy", x: 250, y: 0 },
  { id: "a1", parent: "a", text: "Ilu?", x: 500, y: 0, kind: "question" },
  { id: "a2", parent: "a", text: "Działy", x: 500, y: 64 },
  { id: "a21", parent: "a2", text: "Księgowość", x: 750, y: 64, kind: "requirement" },
  { id: "b", parent: "r", text: "Budżet", x: -250, y: 0, color: "#fff" },
];

test("poddrzewo, zwijanie, usuwanie i przesuwanie", () => {
  expect([...subtreeIds(base, "a2")].sort()).toEqual(["a2", "a21"]);
  const collapsed = base.map((node) => (node.id === "a" ? { ...node, collapsed: true } : node));
  expect([...hiddenIds(collapsed)].sort()).toEqual(["a1", "a2", "a21"]);
  expect(removeSubtree(base, "a").map((node) => node.id)).toEqual(["r", "b"]);
  expect(removeSubtree(base, "r")).toBe(base); // węzła głównego nie usuwamy
  const moved = moveSubtree(base, "a2", 10, 5);
  expect(moved.find((node) => node.id === "a21")).toMatchObject({ x: 760, y: 69 });
  expect(moved.find((node) => node.id === "a1")).toMatchObject({ x: 500, y: 0 });
});

test("nowe węzły rosną po stronie gałęzi", () => {
  const child = makeChild(base, "b", "Termin");
  expect(child).toMatchObject({ parent: "b", x: -500, y: 0, kind: "idea" });
  const sibling = makeChild(base, "a", "Goście");
  expect(sibling).toMatchObject({ x: 500, y: 128 });
  // trzecia gałąź główna – strona z mniejszą liczbą gałęzi (tu remis -> prawa)
  expect(makeChild(base, "r").x).toBe(250);
});

test("kolory gałęzi i liczniki rodzajów", () => {
  expect(colorOf(base, "a21")).toBe(colorOf(base, "a"));
  expect(colorOf(base, "b")).toBe("#fff");
  expect(colorOf(base, "r")).toBeNull();
  expect(kindCounts(base)).toEqual({ idea: 3, question: 1, requirement: 1, risk: 0 });
});

test("automatyczne ułożenie i szablon wywiadu", () => {
  const laid = autoLayout(base);
  const byId = Object.fromEntries(laid.map((node) => [node.id, node]));
  expect(byId.a.x).toBeGreaterThan(0);
  expect(byId.b.x).toBeLessThan(0);
  expect(byId.a21.x).toBe(750);
  expect(byId.a1.y).toBeLessThan(byId.a2.y); // kolejność rodzeństwa zachowana

  const withTemplate = applyTemplate([base[0]], INTERVIEW_TEMPLATE, (key) => key);
  expect(withTemplate.filter((node) => node.parent === "r")).toHaveLength(INTERVIEW_TEMPLATE.length);
  expect(withTemplate.filter((node) => node.kind === "question")).toHaveLength(18);
  // ponowne dodanie szablonu nie duplikuje gałęzi ani pytań
  expect(applyTemplate(withTemplate, INTERVIEW_TEMPLATE, (key) => key)).toHaveLength(withTemplate.length);
});

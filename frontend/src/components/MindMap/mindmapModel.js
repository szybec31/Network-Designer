// Mapa myśli: drzewo węzłów zapisane jako płaska lista (dokument "mindmap" edytowany na żywo).
//
// Węzeł: { id, parent, text, x, y, kind, color, note, collapsed }
//   parent – id rodzica, null dla węzła głównego (tematu projektu),
//   x, y   – środek węzła na płótnie,
//   kind   – idea | question | requirement | risk,
//   color  – kolor gałęzi (ustawiany na gałęziach głównych, dziedziczony niżej).
import { newKey } from "../../live/ops";

export const KINDS = ["idea", "question", "requirement", "risk"];
export const KIND_ICON = { idea: "", question: "?", requirement: "✓", risk: "!" };

export const BRANCH_COLORS = ["#22d3ee", "#a78bfa", "#34d399", "#fbbf24", "#f472b6", "#60a5fa", "#fb923c", "#f87171"];

const LEVEL_GAP = 250; // odstęp poziomy między poziomami drzewa
const ROW_GAP = 64; // odstęp pionowy między liśćmi

export const rootOf = (nodes) => nodes.find((node) => node.parent == null) ?? null;

export function childrenMap(nodes) {
  const map = new Map();
  nodes.forEach((node) => {
    if (node.parent == null) return;
    if (!map.has(node.parent)) map.set(node.parent, []);
    map.get(node.parent).push(node);
  });
  return map;
}

/** Id węzła i wszystkich jego potomków. */
export function subtreeIds(nodes, id) {
  const children = childrenMap(nodes);
  const ids = new Set();
  const stack = [id];
  while (stack.length) {
    const current = stack.pop();
    if (ids.has(current)) continue;
    ids.add(current);
    (children.get(current) ?? []).forEach((child) => stack.push(child.id));
  }
  return ids;
}

/** Węzły ukryte, bo któryś z przodków jest zwinięty. */
export function hiddenIds(nodes) {
  const hidden = new Set();
  nodes
    .filter((node) => node.collapsed)
    .forEach((node) => subtreeIds(nodes, node.id).forEach((id) => id !== node.id && hidden.add(id)));
  return hidden;
}

export function depthOf(nodes, id) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  let depth = 0;
  let node = byId.get(id);
  while (node && node.parent != null && depth < 100) {
    node = byId.get(node.parent);
    depth += 1;
  }
  return depth;
}

/** Gałąź główna (dziecko węzła głównego), do której należy węzeł; null dla węzła głównego. */
export function branchOf(nodes, id) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  let node = byId.get(id);
  let guard = 0;
  while (node && node.parent != null && guard < 100) {
    const parent = byId.get(node.parent);
    if (!parent || parent.parent == null) return node;
    node = parent;
    guard += 1;
  }
  return null;
}

/** Kolor węzła: własny albo kolor gałęzi głównej (kolejny z palety, jeśli nie ustawiony). */
export function colorOf(nodes, id) {
  const node = nodes.find((item) => item.id === id);
  if (node?.color) return node.color;
  const branch = branchOf(nodes, id);
  if (!branch) return null;
  if (branch.color) return branch.color;
  const root = rootOf(nodes);
  const index = nodes.filter((item) => item.parent === root?.id).findIndex((item) => item.id === branch.id);
  return BRANCH_COLORS[Math.max(index, 0) % BRANCH_COLORS.length];
}

/** Strona, po której rośnie gałąź: 1 w prawo, -1 w lewo (gałęzie główne – wg położenia względem środka). */
export function sideOf(nodes, id) {
  const root = rootOf(nodes);
  const branch = branchOf(nodes, id);
  if (!root || !branch) return 1;
  return branch.x < root.x ? -1 : 1;
}

export const createRoot = (text) => ({ id: newKey(), parent: null, text, x: 0, y: 0, kind: "idea" });

/** Nowy węzeł podrzędny – pod ostatnim rodzeństwem, po stronie gałęzi. */
export function makeChild(nodes, parentId, text = "") {
  const parent = nodes.find((node) => node.id === parentId);
  if (!parent) return null;
  const siblings = nodes.filter((node) => node.parent === parentId);
  let side;
  if (parent.parent == null) {
    // gałęzie główne na przemian w prawo i w lewo
    const right = siblings.filter((node) => node.x >= parent.x).length;
    const left = siblings.length - right;
    side = right <= left ? 1 : -1;
  } else {
    side = sideOf(nodes, parentId);
  }
  const sameSide = siblings.filter((node) => (node.x >= parent.x ? 1 : -1) === side);
  const lowest = sameSide.reduce((max, node) => Math.max(max, node.y), -Infinity);
  const y = sameSide.length ? lowest + ROW_GAP : parent.y;
  return { id: newKey(), parent: parentId, text, x: parent.x + side * LEVEL_GAP, y, kind: "idea" };
}

/** Usunięcie węzła z potomkami (węzła głównego nie usuwamy). */
export function removeSubtree(nodes, id) {
  const node = nodes.find((item) => item.id === id);
  if (!node || node.parent == null) return nodes;
  const ids = subtreeIds(nodes, id);
  return nodes.filter((item) => !ids.has(item.id));
}

/** Przesunięcie węzła razem z potomkami. */
export function moveSubtree(nodes, id, dx, dy) {
  const ids = subtreeIds(nodes, id);
  return nodes.map((node) => (ids.has(node.id) ? { ...node, x: node.x + dx, y: node.y + dy } : node));
}

/**
 * Automatyczne ułożenie: gałęzie główne po obu stronach tematu (podział wg wielkości),
 * każde poddrzewo zajmuje tyle wierszy, ile ma widocznych liści.
 */
export function autoLayout(nodes) {
  const root = rootOf(nodes);
  if (!root) return nodes;
  const children = childrenMap(nodes);
  const kids = (id) => {
    const node = nodes.find((item) => item.id === id);
    return node?.collapsed ? [] : children.get(id) ?? [];
  };
  const leaves = new Map();
  const countLeaves = (id) => {
    const list = kids(id);
    const count = list.length === 0 ? 1 : list.reduce((sum, child) => sum + countLeaves(child.id), 0);
    leaves.set(id, count);
    return count;
  };
  countLeaves(root.id);

  // podział gałęzi głównych na prawą i lewą stronę tak, by obie były podobnej wysokości
  const branches = children.get(root.id) ?? [];
  const total = branches.reduce((sum, branch) => sum + leaves.get(branch.id), 0);
  const right = [];
  const left = [];
  let rightCount = 0;
  branches.forEach((branch) => {
    if (right.length === 0 || rightCount < total / 2) {
      right.push(branch);
      rightCount += leaves.get(branch.id);
    } else {
      left.push(branch);
    }
  });

  const position = new Map([[root.id, { x: root.x, y: root.y }]]);
  const place = (node, depth, side, top) => {
    const height = leaves.get(node.id) * ROW_GAP;
    position.set(node.id, { x: root.x + side * depth * LEVEL_GAP, y: top + height / 2 - ROW_GAP / 2 });
    let cursor = top;
    kids(node.id).forEach((child) => {
      place(child, depth + 1, side, cursor);
      cursor += leaves.get(child.id) * ROW_GAP;
    });
  };
  [[right, 1], [left, -1]].forEach(([list, side]) => {
    const height = list.reduce((sum, branch) => sum + leaves.get(branch.id), 0) * ROW_GAP;
    let cursor = root.y - height / 2 + ROW_GAP / 2;
    list.forEach((branch) => {
      place(branch, 1, side, cursor - ROW_GAP / 2);
      cursor += leaves.get(branch.id) * ROW_GAP;
    });
  });

  return nodes.map((node) => {
    const pos = position.get(node.id);
    return pos && (pos.x !== node.x || pos.y !== node.y) ? { ...node, ...pos } : node;
  });
}

/** Dodanie gałęzi z szablonu: [{ key, children: [klucze] }] -> teksty przez `label(key)`. */
export function applyTemplate(nodes, template, label) {
  const root = rootOf(nodes);
  if (!root) return nodes;
  let result = [...nodes];
  template.forEach((branch) => {
    const existing = result.find((node) => node.parent === root.id && node.text === label(branch.key));
    let branchNode = existing;
    if (!branchNode) {
      branchNode = makeChild(result, root.id, label(branch.key));
      result = [...result, branchNode];
    }
    branch.children.forEach((key) => {
      const text = label(key);
      if (result.some((node) => node.parent === branchNode.id && node.text === text)) return;
      result = [...result, { ...makeChild(result, branchNode.id, text), kind: "question" }];
    });
  });
  return autoLayout(result);
}

// Szablon wywiadu z klientem: gałęzie z pytaniami (teksty: mindmap:tpl_<klucz>)
export const INTERVIEW_TEMPLATE = [
  { key: "users", children: ["users_count", "users_groups", "users_guests"] },
  { key: "location", children: ["location_buildings", "location_rack", "location_distance"] },
  { key: "services", children: ["services_apps", "services_cloud", "services_voice"] },
  { key: "security", children: ["security_data", "security_rules", "security_remote"] },
  { key: "infrastructure", children: ["infrastructure_existing", "infrastructure_wan", "infrastructure_wifi"] },
  { key: "budget", children: ["budget_amount", "budget_deadline", "budget_growth"] },
];

/** Liczba węzłów każdego rodzaju (bez węzła głównego). */
export function kindCounts(nodes) {
  const counts = Object.fromEntries(KINDS.map((kind) => [kind, 0]));
  nodes.forEach((node) => {
    if (node.parent != null) counts[KINDS.includes(node.kind) ? node.kind : "idea"] += 1;
  });
  return counts;
}

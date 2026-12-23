import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import LiveNote from "../../live/LiveNote";
import { useLiveDocument, useProjectLive } from "../../live/ProjectLive";
import { newKey, withKeys } from "../../live/ops";
import { confirmDelete, confirmDialog, notify } from "../../ui/notify";
import { EMPTY_GROUP } from "../Workgroups/workgroupConfig";
import {
  BRANCH_COLORS,
  INTERVIEW_TEMPLATE,
  KINDS,
  KIND_ICON,
  applyTemplate,
  autoLayout,
  childrenMap,
  colorOf,
  createRoot,
  depthOf,
  hiddenIds,
  kindCounts,
  makeChild,
  moveSubtree,
  removeSubtree,
  rootOf,
  sideOf,
  subtreeIds,
} from "./mindmapModel";
import "./MindMap.css";

const FONT_FAMILY = "Inter, 'Segoe UI', system-ui, sans-serif";
const KIND_COLOR = { question: "#fbbf24", requirement: "#34d399", risk: "#f87171" };
const MAX_TEXT_WIDTH = 210;
const MIN_SCALE = 0.25;
const MAX_SCALE = 2;

// --- pomiar i zawijanie tekstu węzła ---
let measureContext = null;
function measure(text, font) {
  if (!measureContext) measureContext = document.createElement("canvas").getContext("2d");
  measureContext.font = font;
  return measureContext.measureText(text).width;
}

function nodeBox(node, depth) {
  const size = depth === 0 ? 18 : depth === 1 ? 15 : 13.5;
  const weight = depth <= 1 ? 700 : 500;
  const font = `${weight} ${size}px ${FONT_FAMILY}`;
  const words = (node.text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  words.forEach((word) => {
    const candidate = line ? `${line} ${word}` : word;
    if (line && measure(candidate, font) > MAX_TEXT_WIDTH) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  });
  if (line || lines.length === 0) lines.push(line);
  const textWidth = Math.max(...lines.map((item) => measure(item, font)), 24);
  const icon = KIND_ICON[node.kind] ? 24 : 0;
  const padX = depth === 0 ? 22 : 14;
  const lineHeight = size * 1.3;
  return {
    lines,
    size,
    weight,
    lineHeight,
    icon,
    width: textWidth + padX * 2 + icon,
    height: lines.length * lineHeight + (depth === 0 ? 24 : 16),
  };
}

const MindMap = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const { project } = useProjectLive();
  const { data, setData, loaded, canEdit, lastChange } = useLiveDocument("mindmap");
  const { data: workgroups, setData: setWorkgroups } = useLiveDocument("workgroups");

  const nodes = useMemo(() => (Array.isArray(data?.nodes) ? data.nodes : []), [data]);
  const setNodes = useCallback(
    (change) => setData((prev) => ({ ...(prev ?? {}), nodes: change(Array.isArray(prev?.nodes) ? prev.nodes : []) })),
    [setData]
  );

  const wrapRef = useRef(null);
  const svgRef = useRef(null);
  const [size, setSize] = useState({ width: 900, height: 600 });
  const [view, setView] = useState(null); // { x, y, scale }
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null); // { id, text, isNew }
  const [drag, setDrag] = useState(null); // { id, ids, startX, startY, dx, dy, moved }
  const [pan, setPan] = useState(null);
  const rootCreated = useRef(false);

  const root = rootOf(nodes);
  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const hidden = useMemo(() => hiddenIds(nodes), [nodes]);
  const children = useMemo(() => childrenMap(nodes), [nodes]);
  const depths = useMemo(() => new Map(nodes.map((node) => [node.id, depthOf(nodes, node.id)])), [nodes]);
  const boxes = useMemo(
    () => new Map(nodes.map((node) => [node.id, nodeBox(node, depths.get(node.id))])),
    [nodes, depths]
  );
  const visible = nodes.filter((node) => !hidden.has(node.id));
  const selectedNode = selected ? byId.get(selected) : null;

  // nowa mapa: węzeł główny z tytułem projektu
  useEffect(() => {
    if (!loaded || !canEdit || root || rootCreated.current) return;
    rootCreated.current = true;
    setNodes((prev) => (rootOf(prev) ? prev : [createRoot(project?.title || t("mindmap:root"))]));
  }, [loaded, canEdit, root, project, setNodes, t]);

  // rozmiar płótna
  useLayoutEffect(() => {
    const element = wrapRef.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // pozycja węzła z uwzględnieniem przeciągania
  const posOf = useCallback(
    (node) =>
      drag?.ids.has(node.id) ? { x: node.x + drag.dx, y: node.y + drag.dy } : { x: node.x, y: node.y },
    [drag]
  );

  const fitView = useCallback(() => {
    const list = nodes.filter((node) => !hidden.has(node.id));
    if (list.length === 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    list.forEach((node) => {
      const box = boxes.get(node.id);
      minX = Math.min(minX, node.x - box.width / 2);
      maxX = Math.max(maxX, node.x + box.width / 2);
      minY = Math.min(minY, node.y - box.height / 2);
      maxY = Math.max(maxY, node.y + box.height / 2);
    });
    const pad = 60;
    const scale = Math.min(
      MAX_SCALE,
      Math.max(MIN_SCALE, Math.min((size.width - pad * 2) / (maxX - minX || 1), (size.height - pad * 2) / (maxY - minY || 1), 1.1))
    );
    setView({
      scale,
      x: size.width / 2 - ((minX + maxX) / 2) * scale,
      y: size.height / 2 - ((minY + maxY) / 2) * scale,
    });
  }, [nodes, hidden, boxes, size]);

  // pierwsze dopasowanie widoku po wczytaniu mapy
  useEffect(() => {
    if (!view && root && size.width > 0) fitView();
  }, [view, root, size, fitView]);

  const viewState = view ?? { x: size.width / 2, y: size.height / 2, scale: 1 };

  const toWorld = (clientX, clientY) => {
    const rect = svgRef.current.getBoundingClientRect();
    return {
      x: (clientX - rect.left - viewState.x) / viewState.scale,
      y: (clientY - rect.top - viewState.y) / viewState.scale,
    };
  };

  // przybliżanie kółkiem myszy względem kursora
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      setView((prev) => {
        const current = prev ?? { x: rect.width / 2, y: rect.height / 2, scale: 1 };
        const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, current.scale * Math.exp(-e.deltaY * 0.0015)));
        const k = scale / current.scale;
        return { scale, x: px - (px - current.x) * k, y: py - (py - current.y) * k };
      });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);

  const zoomBy = (factor) =>
    setView((prev) => {
      const current = prev ?? viewState;
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, current.scale * factor));
      const k = scale / current.scale;
      const cx = size.width / 2;
      const cy = size.height / 2;
      return { scale, x: cx - (cx - current.x) * k, y: cy - (cy - current.y) * k };
    });

  const centerOn = (node) =>
    setView((prev) => {
      const scale = (prev ?? viewState).scale;
      return { scale, x: size.width / 2 - node.x * scale, y: size.height / 2 - node.y * scale };
    });

  // ---------- edycja węzłów ----------
  const updateNode = (nodeId, changes) =>
    setNodes((prev) => prev.map((node) => (node.id === nodeId ? { ...node, ...changes } : node)));

  const addChild = (parentId) => {
    if (!canEdit || !byId.has(parentId)) return;
    const child = makeChild(nodes, parentId, "");
    // rodzic zwinięty – rozwijamy, żeby nowy węzeł był widoczny
    setNodes((prev) => [...prev.map((node) => (node.id === parentId ? { ...node, collapsed: false } : node)), child]);
    setSelected(child.id);
    setEditing({ id: child.id, text: "", isNew: true });
  };

  const addSibling = (nodeId) => {
    const node = byId.get(nodeId);
    if (!node) return;
    addChild(node.parent ?? node.id);
  };

  const removeNode = async (nodeId) => {
    const node = byId.get(nodeId);
    if (!canEdit || !node || node.parent == null) return;
    const count = subtreeIds(nodes, nodeId).size - 1;
    if (count > 0 && !(await confirmDelete(t("mindmap:delete_confirm", { name: node.text || "—", count })))) return;
    setNodes((prev) => removeSubtree(prev, nodeId));
    setSelected(node.parent);
  };

  const toggleCollapse = (nodeId) => {
    const node = byId.get(nodeId);
    if (!canEdit || !node || !(children.get(nodeId)?.length > 0)) return;
    updateNode(nodeId, { collapsed: !node.collapsed });
  };

  const commitEditing = (cancel = false, { keepFocus = false } = {}) => {
    if (!editing) return;
    const text = editing.text.trim();
    if (editing.isNew && (cancel || !text)) {
      setNodes((prev) => removeSubtree(prev, editing.id));
      setSelected(byId.get(editing.id)?.parent ?? null);
    } else if (!cancel && text && text !== byId.get(editing.id)?.text) {
      updateNode(editing.id, { text });
    }
    setEditing(null);
    if (!keepFocus) wrapRef.current?.focus();
  };

  const startEditing = (nodeId) => {
    const node = byId.get(nodeId);
    if (canEdit && node) setEditing({ id: nodeId, text: node.text || "", isNew: false });
  };

  const handleKeyDown = (e) => {
    if (editing || !selectedNode) return;
    if (e.target.closest?.("input, textarea, select")) return;
    const keys = {
      Tab: () => addChild(selectedNode.id),
      Enter: () => addSibling(selectedNode.id),
      F2: () => startEditing(selectedNode.id),
      Delete: () => removeNode(selectedNode.id),
      Backspace: () => removeNode(selectedNode.id),
      " ": () => toggleCollapse(selectedNode.id),
      Escape: () => setSelected(null),
    };
    if (keys[e.key]) {
      e.preventDefault();
      keys[e.key]();
    }
  };

  // ---------- przeciąganie węzłów i przesuwanie widoku ----------
  const onNodePointerDown = (e, node) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    setSelected(node.id);
    wrapRef.current?.focus();
    if (!canEdit) return;
    const start = toWorld(e.clientX, e.clientY);
    svgRef.current.setPointerCapture(e.pointerId);
    setDrag({ id: node.id, ids: subtreeIds(nodes, node.id), startX: start.x, startY: start.y, dx: 0, dy: 0, moved: false });
  };

  const onBackgroundPointerDown = (e) => {
    if (e.button !== 0) return;
    svgRef.current.setPointerCapture(e.pointerId);
    setPan({ x: e.clientX, y: e.clientY, view: viewState, moved: false });
  };

  const onPointerMove = (e) => {
    if (drag) {
      const point = toWorld(e.clientX, e.clientY);
      const dx = point.x - drag.startX;
      const dy = point.y - drag.startY;
      setDrag((prev) => prev && { ...prev, dx, dy, moved: prev.moved || Math.abs(dx) + Math.abs(dy) > 3 });
    } else if (pan) {
      const dx = e.clientX - pan.x;
      const dy = e.clientY - pan.y;
      setView({ ...pan.view, x: pan.view.x + dx, y: pan.view.y + dy });
      if (!pan.moved && Math.abs(dx) + Math.abs(dy) > 3) setPan((prev) => prev && { ...prev, moved: true });
    }
  };

  const onPointerUp = () => {
    if (drag) {
      if (drag.moved) setNodes((prev) => moveSubtree(prev, drag.id, drag.dx, drag.dy));
      setDrag(null);
    }
    if (pan) {
      if (!pan.moved) setSelected(null);
      setPan(null);
    }
  };

  // ---------- narzędzia ----------
  const addTemplate = async () => {
    const confirmed = await confirmDialog({
      title: t("mindmap:template"),
      message: t("mindmap:template_confirm"),
      confirmLabel: t("mindmap:template_add"),
    });
    if (!confirmed) return;
    setNodes((prev) => applyTemplate(prev, INTERVIEW_TEMPLATE, (key) => t(`mindmap:tpl_${key}`)));
    setView(null); // dopasowanie widoku do nowej mapy
  };

  const arrange = () => {
    setNodes((prev) => autoLayout(prev));
    setView(null);
  };

  const toWorkgroups = async (node) => {
    const names = (children.get(node.id) ?? []).map((child) => child.text.trim()).filter(Boolean);
    const existing = new Set((workgroups ?? []).map((group) => String(group.name ?? "").trim().toLowerCase()));
    const fresh = [...new Set(names)].filter((name) => !existing.has(name.toLowerCase()));
    if (fresh.length === 0) {
      notify.info(t("mindmap:wg_nothing"));
      return;
    }
    const confirmed = await confirmDialog({
      title: t("mindmap:to_workgroups"),
      message: t("mindmap:wg_confirm", { count: fresh.length, names: fresh.join(", ") }),
      confirmLabel: t("mindmap:to_workgroups"),
    });
    if (!confirmed) return;
    setWorkgroups((prev) => [
      ...withKeys(prev ?? []),
      ...fresh.map((name) => ({ ...EMPTY_GROUP, _key: newKey(), name })),
    ]);
    notify.success(t("mindmap:wg_done", { count: fresh.length }));
  };

  const exportPng = () => {
    const list = nodes.filter((node) => !hidden.has(node.id));
    if (!list.length || !svgRef.current) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    list.forEach((node) => {
      const box = boxes.get(node.id);
      minX = Math.min(minX, node.x - box.width / 2);
      maxX = Math.max(maxX, node.x + box.width / 2 + 20);
      minY = Math.min(minY, node.y - box.height / 2);
      maxY = Math.max(maxY, node.y + box.height / 2);
    });
    const pad = 40;
    const width = Math.ceil(maxX - minX + pad * 2);
    const height = Math.ceil(maxY - minY + pad * 2);
    const clone = svgRef.current.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", width);
    clone.setAttribute("height", height);
    clone.querySelector(".mm-viewport").setAttribute("transform", `translate(${pad - minX} ${pad - minY})`);
    const background = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    background.setAttribute("width", width);
    background.setAttribute("height", height);
    background.setAttribute("fill", "#0b1220");
    clone.insertBefore(background, clone.firstChild);
    clone.querySelectorAll(".mm-selection").forEach((element) => element.remove());

    const source = new XMLSerializer().serializeToString(clone);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = width * 2;
      canvas.height = height * 2;
      const context = canvas.getContext("2d");
      context.scale(2, 2);
      context.drawImage(image, 0, 0);
      const link = document.createElement("a");
      link.download = `mapa_mysli_projekt_${id}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    };
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  };

  // ---------- rysowanie ----------
  const edges = visible
    .filter((node) => node.parent != null && byId.has(node.parent))
    .map((node) => {
      const parent = byId.get(node.parent);
      const a = posOf(parent);
      const b = posOf(node);
      const side = b.x >= a.x ? 1 : -1;
      const x1 = a.x + (side * boxes.get(parent.id).width) / 2;
      const x2 = b.x - (side * boxes.get(node.id).width) / 2;
      const mid = (x1 + x2) / 2;
      const depth = depths.get(node.id);
      return (
        <path
          key={`e-${node.id}`}
          d={`M ${x1} ${a.y} C ${mid} ${a.y}, ${mid} ${b.y}, ${x2} ${b.y}`}
          fill="none"
          stroke={colorOf(nodes, node.id) ?? "#64748b"}
          strokeOpacity={depth === 1 ? 0.9 : 0.6}
          strokeWidth={depth === 1 ? 3 : 2}
          strokeLinecap="round"
        />
      );
    });

  const renderNode = (node) => {
    const depth = depths.get(node.id);
    const box = boxes.get(node.id);
    const { x, y } = posOf(node);
    const color = colorOf(nodes, node.id) ?? "#64748b";
    const isRoot = depth === 0;
    const left = x - box.width / 2;
    const top = y - box.height / 2;
    const fill = isRoot ? "#22d3ee" : depth === 1 ? `${color}2e` : "#162032";
    const stroke = isRoot ? "#67e8f9" : depth === 1 ? color : `${color}88`;
    const textColor = isRoot ? "#06202a" : "#e5edf7";
    const hiddenCount = node.collapsed ? subtreeIds(nodes, node.id).size - 1 : 0;
    const side = isRoot ? 1 : sideOf(nodes, node.id);
    const textStart = left + (isRoot ? 22 : 14) + box.icon;
    const isSelected = selected === node.id;

    return (
      <g
        key={node.id}
        className={`mm-node ${isSelected ? "mm-selected" : ""} ${canEdit ? "editable" : ""}`}
        onPointerDown={(e) => onNodePointerDown(e, node)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          startEditing(node.id);
        }}
      >
        <title>{node.note ? `${node.text}\n\n${node.note}` : node.text}</title>
        {isSelected && (
          <rect className="mm-selection" x={left - 5} y={top - 5} width={box.width + 10} height={box.height + 10} rx={isRoot ? 18 : 13}
            fill="none" stroke="#22d3ee" strokeWidth="2" strokeOpacity="0.85" strokeDasharray="5 4" />
        )}
        <rect x={left} y={top} width={box.width} height={box.height} rx={isRoot ? 14 : 10}
          fill={fill} stroke={stroke} strokeWidth={isRoot ? 0 : 1.5} />
        {box.icon > 0 && (
          <g>
            <circle cx={left + (isRoot ? 22 : 14) + 9} cy={y} r="9" fill={KIND_COLOR[node.kind]} />
            <text x={left + (isRoot ? 22 : 14) + 9} y={y + 4} textAnchor="middle" fontSize="12" fontWeight="800"
              fontFamily={FONT_FAMILY} fill="#0b1220">{KIND_ICON[node.kind]}</text>
          </g>
        )}
        <text fontFamily={FONT_FAMILY} fontSize={box.size} fontWeight={box.weight} fill={textColor}>
          {box.lines.map((line, index) => (
            <tspan key={index} x={textStart} y={top + box.height / 2 + (index - (box.lines.length - 1) / 2) * box.lineHeight + box.size * 0.35}>
              {line || (index === 0 && !node.text ? "…" : "")}
            </tspan>
          ))}
        </text>
        {node.note && (
          <circle cx={left + box.width - 7} cy={top + 7} r="3" fill={isRoot ? "#06202a" : "#94a3b8"} />
        )}
        {hiddenCount > 0 && (
          <g onPointerDown={(e) => { e.stopPropagation(); toggleCollapse(node.id); }} className="mm-toggle">
            <circle cx={x + (side * box.width) / 2 + side * 14} cy={y} r="11" fill="#0b1220" stroke={color ?? "#64748b"} strokeWidth="1.5" />
            <text x={x + (side * box.width) / 2 + side * 14} y={y + 4} textAnchor="middle" fontSize="11" fontWeight="700"
              fontFamily={FONT_FAMILY} fill="#e5edf7">{hiddenCount}</text>
          </g>
        )}
      </g>
    );
  };

  const counts = kindCounts(nodes);
  const questions = nodes.filter((node) => node.kind === "question" && node.parent != null);
  const editingNode = editing ? byId.get(editing.id) : null;
  const editingBox = editingNode ? boxes.get(editingNode.id) : null;
  const selectedDepth = selectedNode ? depths.get(selectedNode.id) : null;
  const selectedChildren = selectedNode ? children.get(selectedNode.id) ?? [] : [];

  return (
    <PageLayout backTo={`/project/${id}`} info={["mindmap:info_p1", "mindmap:info_p2"]}>
      <main className="main-content mindmap-page">
        <section className="card mindmap-card">
          <div className="mindmap-toolbar">
            <div className="toolbar-group">
              {canEdit && (
                <>
                  <button className="btn-primary btn-sm" onClick={() => root && addChild(root.id)}>
                    + {t("mindmap:add_branch")}
                  </button>
                  <button className="btn-ghost btn-sm" onClick={addTemplate}>{t("mindmap:template")}</button>
                  <button className="btn-ghost btn-sm" onClick={arrange}>{t("mindmap:arrange")}</button>
                </>
              )}
            </div>
            <div className="toolbar-group">
              <button className="btn-ghost btn-sm btn-icon" onClick={() => zoomBy(1 / 1.2)} aria-label={t("mindmap:zoom_out")}>−</button>
              <span className="zoom-level">{Math.round(viewState.scale * 100)}%</span>
              <button className="btn-ghost btn-sm btn-icon" onClick={() => zoomBy(1.2)} aria-label={t("mindmap:zoom_in")}>+</button>
              <button className="btn-ghost btn-sm" onClick={fitView}>{t("mindmap:fit")}</button>
              <button className="btn-ghost btn-sm" onClick={exportPng}>⤓ PNG</button>
            </div>
          </div>

          <div
            ref={wrapRef}
            className={`mindmap-canvas ${pan?.moved ? "panning" : ""}`}
            tabIndex={0}
            onKeyDown={handleKeyDown}
          >
            <svg
              ref={svgRef}
              width={size.width}
              height={size.height}
              onPointerDown={onBackgroundPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              <g className="mm-viewport" transform={`translate(${viewState.x} ${viewState.y}) scale(${viewState.scale})`}>
                <g>{edges}</g>
                <g>{visible.map(renderNode)}</g>
              </g>
            </svg>

            {editingNode && editingBox && (
              <input
                key={editing.id}
                className="mm-edit"
                autoFocus
                value={editing.text}
                placeholder={t("mindmap:new_node")}
                maxLength={200}
                style={{
                  left: viewState.x + editingNode.x * viewState.scale,
                  top: viewState.y + editingNode.y * viewState.scale,
                  width: Math.max(180, editingBox.width * viewState.scale + 40),
                }}
                onChange={(e) => setEditing((prev) => ({ ...prev, text: e.target.value }))}
                onBlur={() => commitEditing()}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter") commitEditing();
                  if (e.key === "Escape") commitEditing(true);
                  if (e.key === "Tab") {
                    e.preventDefault();
                    const nodeId = editing.id;
                    const hasText = Boolean(editing.text.trim());
                    commitEditing(false, { keepFocus: hasText });
                    if (hasText) addChild(nodeId);
                  }
                }}
              />
            )}

            {loaded && nodes.length <= 1 && canEdit && (
              <div className="mindmap-empty">
                <p>{t("mindmap:empty")}</p>
                <button className="btn-primary btn-sm" onClick={addTemplate}>{t("mindmap:template")}</button>
              </div>
            )}
          </div>
          <div className="mindmap-footer">
            <span className="muted">{canEdit ? t("mindmap:shortcuts") : t("mindmap:shortcuts_view")}</span>
            <LiveNote lastChange={lastChange} canEdit={canEdit} />
          </div>
        </section>

        <aside className="card mindmap-panel">
          {selectedNode ? (
            <>
              <h3>{selectedDepth === 0 ? t("mindmap:topic") : t("mindmap:node")}</h3>
              <div className="field">
                <label htmlFor="mm-text">{t("mindmap:text")}</label>
                <textarea id="mm-text" rows={2} value={selectedNode.text} disabled={!canEdit} maxLength={200}
                  onChange={(e) => updateNode(selectedNode.id, { text: e.target.value })} />
              </div>

              {selectedDepth > 0 && (
                <div className="field">
                  <span className="field-label">{t("mindmap:kind")}</span>
                  <div className="kind-picker">
                    {KINDS.map((kind) => (
                      <button key={kind} type="button" disabled={!canEdit}
                        className={`chip kind-${kind} ${(selectedNode.kind || "idea") === kind ? "selected" : ""}`}
                        onClick={() => updateNode(selectedNode.id, { kind })}>
                        {KIND_ICON[kind] && <span className="kind-dot">{KIND_ICON[kind]}</span>}
                        {t(`mindmap:kind_${kind}`)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {selectedDepth === 1 && (
                <div className="field">
                  <span className="field-label">{t("mindmap:color")}</span>
                  <div className="color-picker">
                    {BRANCH_COLORS.map((color) => (
                      <button key={color} type="button" disabled={!canEdit} aria-label={color}
                        className={`swatch ${colorOf(nodes, selectedNode.id) === color ? "selected" : ""}`}
                        style={{ background: color }}
                        onClick={() => updateNode(selectedNode.id, { color })} />
                    ))}
                  </div>
                </div>
              )}

              <div className="field">
                <label htmlFor="mm-note">{t("mindmap:note")}</label>
                <textarea id="mm-note" rows={4} value={selectedNode.note ?? ""} disabled={!canEdit}
                  placeholder={t("mindmap:note_placeholder")} maxLength={2000}
                  onChange={(e) => updateNode(selectedNode.id, { note: e.target.value })} />
              </div>

              {canEdit && (
                <div className="panel-actions">
                  <button className="btn-sm" onClick={() => addChild(selectedNode.id)}>+ {t("mindmap:add_child")}</button>
                  {selectedDepth > 0 && (
                    <button className="btn-sm btn-ghost" onClick={() => addSibling(selectedNode.id)}>
                      + {t("mindmap:add_sibling")}
                    </button>
                  )}
                  {selectedChildren.length > 0 && (
                    <button className="btn-sm btn-ghost" onClick={() => toggleCollapse(selectedNode.id)}>
                      {selectedNode.collapsed ? t("mindmap:expand") : t("mindmap:collapse")}
                    </button>
                  )}
                  {selectedChildren.length > 0 && (
                    <button className="btn-sm btn-ghost" onClick={() => toWorkgroups(selectedNode)}
                      title={t("mindmap:to_workgroups_hint")}>
                      {t("mindmap:to_workgroups")}
                    </button>
                  )}
                  {selectedDepth > 0 && (
                    <button className="btn-sm btn-danger" onClick={() => removeNode(selectedNode.id)}>
                      {t("common:delete")}
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <h3>{t("mindmap:summary")}</h3>
              <ul className="kind-summary">
                {KINDS.map((kind) => (
                  <li key={kind}>
                    <span className={`kind-dot kind-${kind}`}>{KIND_ICON[kind] || "•"}</span>
                    <span>{t(`mindmap:kind_${kind}_plural`)}</span>
                    <strong>{counts[kind]}</strong>
                  </li>
                ))}
              </ul>
              <h4 className="section-label">{t("mindmap:open_questions")}</h4>
              {questions.length === 0 ? (
                <p className="muted small">{t("mindmap:no_questions")}</p>
              ) : (
                <ul className="question-list">
                  {questions.map((node) => (
                    <li key={node.id}>
                      <button type="button" className="link-button" onClick={() => { setSelected(node.id); centerOn(node); }}>
                        {node.text || "…"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="muted small panel-hint">{t("mindmap:panel_hint")}</p>
            </>
          )}
        </aside>
      </main>
    </PageLayout>
  );
};

export default MindMap;

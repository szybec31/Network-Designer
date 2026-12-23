import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import useImage from "use-image";
import { Circle, Group, Image as KonvaImage, Label, Layer, Line, Rect, Stage, Tag, Text } from "react-konva";
import PageLayout from "../Layout/PageLayout";
import LiveNote from "../../live/LiveNote";
import { useLiveDocument } from "../../live/ProjectLive";
import { api, mediaUrl } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import { confirmDialog, notify } from "../../ui/notify";
import useBuildings from "../FloorPlan/useBuildings";
import { levelLabel, sortFloors } from "../FloorPlan/buildingsModel";
import PhysicalPanel from "./PhysicalPanel";
import { CABLE_KINDS, DEFAULT_SETTINGS, ITEM_KINDS, ITEM_SIZE, ROUTE_KINDS } from "./physicalConfig";
import {
  cableRows, convertLegacy, diffDoc, invertAction, isLegacy, itemPorts, mergeActions, nearestOnRoutes,
  newId, nextName, numberItems, planCables, polylineLength, revertDoc, summarize,
} from "./physicalModel";
import "./PhysicalDiagram.css";

const ACCENT = "#0ea5e9";
const MIN_SCALE = 0.05;
const MAX_SCALE = 6;
const SNAP_PX = 14; // przyciąganie do tras w pikselach ekranu
const HISTORY_LIMIT = 100;
const GROUP_WINDOW_MS = 1500;
const ITEM_ORDER = ["rack", "outlet", "ap", "camera", "printer", "phone", "device"];

const flat = (points) => points.flat();
const isTyping = (target) => target?.closest?.("input, textarea, select, [contenteditable]");

/** Element na planie: ikona w kółku (szafa w kwadracie) o stałym rozmiarze na ekranie. */
const ItemNode = ({ item, scale, selected, linkSource, warning, draggable, onDown, onDragMove, onDragEnd }) => {
  const config = ITEM_KINDS[item.kind] ?? ITEM_KINDS.device;
  const [image] = useImage(config.icon);
  const half = ITEM_SIZE / 2;
  const label = item.name || "";
  return (
    <Group x={item.x} y={item.y} scaleX={1 / scale} scaleY={1 / scale} draggable={draggable}
      onMouseDown={onDown} onTap={onDown} onDragMove={onDragMove} onDragEnd={onDragEnd}>
      {(selected || linkSource) && (
        <Circle name="ui" radius={half + 9} stroke={linkSource ? "#16a34a" : ACCENT} strokeWidth={2.5}
          dash={linkSource ? undefined : [6, 4]} fill="rgba(14,165,233,0.08)" />
      )}
      {item.kind === "rack" ? (
        <Rect x={-half - 3} y={-half - 3} width={ITEM_SIZE + 6} height={ITEM_SIZE + 6} cornerRadius={6}
          fill="#ffffff" stroke={config.color} strokeWidth={3} shadowColor="#000" shadowOpacity={0.25} shadowBlur={6}
          perfectDrawEnabled={false} shadowForStrokeEnabled={false} />
      ) : (
        <Circle radius={half + 2} fill="#ffffff" stroke={warning ? "#f59e0b" : config.color} strokeWidth={warning ? 3 : 2.5}
          shadowColor="#000" shadowOpacity={0.25} shadowBlur={6} />
      )}
      <KonvaImage image={image} x={-half + 5} y={-half + 5} width={ITEM_SIZE - 10} height={ITEM_SIZE - 10} />
      {label && (
        <Label x={0} y={half + 6} offsetX={label.length * 3.6 + 2}>
          <Tag fill="rgba(255,255,255,0.92)" cornerRadius={3} />
          <Text text={label} fontSize={12} fontStyle="bold" fill="#0f172a" padding={2} />
        </Label>
      )}
    </Group>
  );
};

// Okablowanie strukturalne piętra: punkty abonenckie, punkty dystrybucyjne (szafy), trasy kablowe
// i kable wyznaczane automatycznie po trasach. Dokument piętra jest edytowany na żywo.
const FloorEditor = () => {
  const { t, i18n } = useTranslation();
  const { id, buildingId, floorId } = useParams();
  const navigate = useNavigate();
  const notifyError = useApiNotify();
  const { buildings, reload: reloadBuildings, loaded: buildingsLoaded } = useBuildings(id, { onError: notifyError });
  const { data, setData, loaded, canEdit, lastChange } = useLiveDocument(`physical:${floorId}`);

  const building = buildings.find((b) => String(b.building_id) === String(buildingId));
  const floor = building?.floors?.find((f) => String(f.floor_id) === String(floorId));
  const [image] = useImage(mediaUrl(floor?.image), "anonymous");
  const width = floor?.image_width || image?.width || 0;
  const height = floor?.image_height || image?.height || 0;
  const pxPerMeter = floor?.scale?.px_per_m || null;

  const doc = useMemo(() => (data && !isLegacy(data) ? data : { version: 2 }), [data]);
  const items = useMemo(() => doc.items ?? [], [doc]);
  const routes = useMemo(() => doc.routes ?? [], [doc]);
  const cables = useMemo(() => doc.cables ?? [], [doc]);
  const summary = useMemo(() => summarize(doc, pxPerMeter), [doc, pxPerMeter]);

  const stageRef = useRef(null);
  const wrapRef = useRef(null);
  const [size, setSize] = useState({ width: 800, height: 600 });
  const [view, setView] = useState(null);
  const [tool, setTool] = useState("select"); // select | route | cable | scale
  const [routeKind, setRouteKind] = useState("tray");
  const [selection, setSelection] = useState(null); // { part, id }
  const [draft, setDraft] = useState(null); // rysowana trasa: { points: [[x,y]...] }
  const [linkFrom, setLinkFrom] = useState(null); // początek kabla (id elementu)
  const [scalePoints, setScalePoints] = useState([]);
  const [scaleDistance, setScaleDistance] = useState("");
  const [pointer, setPointer] = useState(null);
  const [shiftDown, setShiftDown] = useState(false);
  const [, setHistoryTick] = useState(0);
  const undoRef = useRef([]);
  const redoRef = useRef([]);
  const lastGroupRef = useRef(null);
  const viewState = view ?? { x: 0, y: 0, scale: 1 };

  // ---------- starszy format ----------
  const converted = useRef(false);
  useEffect(() => {
    if (!loaded || !canEdit || !width || converted.current || !isLegacy(data)) return;
    converted.current = true;
    setData(() => convertLegacy(data, width, height));
    notify.info(t("physical:legacy_converted"));
  }, [loaded, canEdit, width, height, data, setData, t]);

  // ---------- zmiany z historią ----------
  const commit = useCallback((change, group = null) => {
    setData((prev) => {
      const base = prev && !isLegacy(prev) ? prev : { version: 2 };
      const next = { version: 2, ...change(base) };
      const action = diffDoc(base, next);
      if (action) {
        const now = Date.now();
        const last = lastGroupRef.current;
        const stack = undoRef.current;
        if (group && last && last.group === group && now - last.time < GROUP_WINDOW_MS && stack.length) {
          stack[stack.length - 1] = mergeActions(stack[stack.length - 1], action);
        } else {
          undoRef.current = [...stack.slice(-HISTORY_LIMIT + 1), action];
        }
        lastGroupRef.current = group ? { group, time: now } : null;
        redoRef.current = [];
        setHistoryTick((n) => n + 1);
      }
      return next;
    });
  }, [setData]);

  const undo = useCallback(() => {
    const action = undoRef.current.pop();
    if (!action) return;
    setData((prev) => revertDoc(prev ?? {}, action));
    redoRef.current.push(action);
    lastGroupRef.current = null;
    setHistoryTick((n) => n + 1);
  }, [setData]);

  const redo = useCallback(() => {
    const action = redoRef.current.pop();
    if (!action) return;
    setData((prev) => revertDoc(prev ?? {}, invertAction(action)));
    undoRef.current.push(action);
    setHistoryTick((n) => n + 1);
  }, [setData]);

  const updateIn = useCallback((part, itemId, changes) => {
    commit((prev) => ({
      ...prev,
      [part]: (prev[part] ?? []).map((entry) => {
        if (entry.id !== itemId) return entry;
        const next = { ...entry, ...changes };
        Object.keys(changes).forEach((field) => changes[field] === undefined && delete next[field]);
        return next;
      }),
    }), `${part}:${itemId}:${Object.keys(changes).sort().join(",")}`);
  }, [commit]);

  const setSettings = (changes) =>
    commit((prev) => ({ ...prev, settings: { ...DEFAULT_SETTINGS, ...(prev.settings ?? {}), ...changes } }), "settings");

  // ---------- widok ----------
  useLayoutEffect(() => {
    const element = wrapRef.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: Math.floor(entry.contentRect.width), height: Math.floor(entry.contentRect.height) }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fitView = useCallback(() => {
    if (!width || !height) return;
    const scale = Math.min((size.width - 40) / width, (size.height - 40) / height);
    setView({ scale, x: (size.width - width * scale) / 2, y: (size.height - height * scale) / 2 });
  }, [width, height, size]);

  useEffect(() => {
    if (!view && width && size.width > 100) fitView();
  }, [view, width, size, fitView]);

  const zoomAt = (factor, center) => {
    setView((prev) => {
      const current = prev ?? viewState;
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, current.scale * factor));
      const focus = center ?? { x: size.width / 2, y: size.height / 2 };
      const wx = (focus.x - current.x) / current.scale;
      const wy = (focus.y - current.y) / current.scale;
      return { scale, x: focus.x - wx * scale, y: focus.y - wy * scale };
    });
  };

  const onWheel = (e) => {
    e.evt.preventDefault();
    zoomAt(Math.exp(-e.evt.deltaY * 0.0015), stageRef.current.getPointerPosition());
  };

  const worldPointer = () => {
    const p = stageRef.current?.getPointerPosition();
    if (!p) return null;
    return [(p.x - viewState.x) / viewState.scale, (p.y - viewState.y) / viewState.scale];
  };

  // przyciąganie: do tras (punkty i odcinki), z Shiftem – poziomo/pionowo od poprzedniego punktu
  const snapPoint = (point, last) => {
    let p = point;
    if (shiftDown && last) {
      p = Math.abs(p[0] - last[0]) > Math.abs(p[1] - last[1]) ? [p[0], last[1]] : [last[0], p[1]];
    }
    const hit = nearestOnRoutes(p, routes);
    if (hit && hit.distance * viewState.scale < SNAP_PX) return hit.point.map((v) => Math.round(v * 10) / 10);
    return p.map((v) => Math.round(v * 10) / 10);
  };

  // ---------- narzędzia ----------
  const resetTools = () => {
    setDraft(null);
    setLinkFrom(null);
    setScalePoints([]);
    setScaleDistance("");
  };

  const chooseTool = (next) => {
    resetTools();
    setTool(next);
    if (next !== "select") setSelection(null);
  };

  const finishRoute = useCallback(() => {
    if (draft && draft.points.length >= 2) {
      const route = { id: newId(), kind: routeKind, points: draft.points };
      commit((prev) => ({ ...prev, routes: [...(prev.routes ?? []), route] }));
    }
    setDraft(null);
  }, [draft, routeKind, commit]);

  const addItem = (kind, at) => {
    if (!canEdit || !width) return;
    const center = at ?? [
      (size.width / 2 - viewState.x) / viewState.scale,
      (size.height / 2 - viewState.y) / viewState.scale,
    ];
    // nie kładziemy elementu na innym
    const minGap = (ITEM_SIZE * 1.4) / viewState.scale;
    let [x, y] = center;
    for (let i = 0; i < 30 && items.some((item) => Math.hypot(item.x - x, item.y - y) < minGap); i += 1) {
      x += minGap;
      if (i % 5 === 4) {
        x = center[0];
        y += minGap;
      }
    }
    const item = {
      id: newId(), kind, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10,
      name: nextName(items, kind),
    };
    if (kind === "outlet") item.ports = ITEM_KINDS.outlet.ports;
    const racks = items.filter((i) => i.kind === "rack");
    if (ITEM_KINDS[kind].endpoint && racks.length === 1) item.rack = racks[0].id;
    commit((prev) => ({ ...prev, items: [...(prev.items ?? []), item] }));
    setTool("select");
    setSelection({ part: "items", id: item.id });
  };

  const connect = (fromId, toId) => {
    if (fromId === toId) return;
    const from = items.find((i) => i.id === fromId);
    const to = items.find((i) => i.id === toId);
    // kabel zawsze od punktu abonenckiego do szafy (gdy jedna strona jest szafą)
    const [a, b] = from.kind === "rack" && to.kind !== "rack" ? [to, from] : [from, to];
    if (cables.some((c) => (c.from === a.id && c.to === b.id) || (c.from === b.id && c.to === a.id))) {
      notify.info(t("physical:cable_exists"));
      return;
    }
    const cable = { id: newId(), from: a.id, to: b.id, kind: summary.settings.cable, count: a.kind === "rack" ? 1 : itemPorts(a) };
    commit((prev) => ({
      ...prev,
      cables: [...(prev.cables ?? []), cable],
      items: b.kind === "rack" && !a.rack
        ? (prev.items ?? []).map((i) => (i.id === a.id ? { ...i, rack: b.id } : i))
        : prev.items,
    }));
    setSelection({ part: "cables", id: cable.id });
  };

  const onItemDown = (item) => (e) => {
    e.cancelBubble = true;
    if (tool === "cable" && canEdit) {
      if (!linkFrom) setLinkFrom(item.id);
      else {
        connect(linkFrom, item.id);
        setLinkFrom(null);
      }
      return;
    }
    if (tool === "select") setSelection({ part: "items", id: item.id });
  };

  const onStageClick = (e) => {
    const point = worldPointer();
    if (!point) return;
    if (tool === "route" && canEdit) {
      const last = draft?.points[draft.points.length - 1];
      const p = snapPoint(point, last);
      // ponowne kliknięcie ostatniego punktu (także dwuklik) kończy trasę
      if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) * viewState.scale < 8) {
        finishRoute();
        return;
      }
      setDraft({ points: [...(draft?.points ?? []), p] });
      return;
    }
    if (tool === "scale" && canEdit) {
      if (scalePoints.length < 2) setScalePoints((prev) => [...prev, point.map((v) => Math.round(v * 10) / 10)]);
      return;
    }
    // kliknięcie elementu (obsłużone w onMouseDown) też dochodzi tu jako click – reagujemy tylko na puste tło
    const onBackground = e.target === stageRef.current || e.target.name() === "plan";
    if (tool === "cable") {
      if (onBackground) setLinkFrom(null);
      return;
    }
    if (onBackground) setSelection(null);
  };

  const onStageMove = () => {
    if (tool === "route" || tool === "scale" || (tool === "cable" && linkFrom)) setPointer(worldPointer());
  };

  const saveScale = async () => {
    const meters = parseFloat(String(scaleDistance).replace(",", "."));
    if (!(meters > 0)) {
      notify.warning(t("floorplan:scale_distance_required"));
      return;
    }
    try {
      await api.patch(`/api/projects/${id}/buildings/${buildingId}/floors/${floorId}/`, {
        scale: { points: scalePoints, distance_m: meters },
      });
      await reloadBuildings();
      notify.success(t("physical:scale_saved", { meters }));
      chooseTool("select");
    } catch (err) {
      notifyError(err);
    }
  };

  // ---------- usuwanie ----------
  const removeSelected = useCallback(() => {
    if (!selection || !canEdit) return;
    const { part, id: targetId } = selection;
    commit((prev) => {
      const next = { ...prev, [part]: (prev[part] ?? []).filter((entry) => entry.id !== targetId) };
      if (part === "items") {
        next.cables = (prev.cables ?? []).filter((c) => c.from !== targetId && c.to !== targetId);
        next.items = next.items.map((item) => {
          if (item.rack !== targetId) return item;
          const { rack, ...rest } = item; // punkt traci przypisanie do usuniętej szafy
          return rest;
        });
      }
      return next;
    });
    setSelection(null);
  }, [selection, canEdit, commit]);

  const removeRoutePoint = (routeId, index) =>
    commit((prev) => ({
      ...prev,
      routes: (prev.routes ?? []).map((r) => (r.id === routeId ? { ...r, points: r.points.filter((_, i) => i !== index) } : r))
        .filter((r) => r.points.length >= 2),
    }));

  // ---------- akcje zestawienia ----------
  const generateCables = async () => {
    const plan = planCables(doc);
    if (!items.some((i) => i.kind === "rack")) {
      notify.warning(t("physical:need_rack"));
      return;
    }
    if (!plan.cables.length) {
      notify.info(t("physical:nothing_to_connect"));
      return;
    }
    commit((prev) => ({
      ...prev,
      cables: [...(prev.cables ?? []), ...plan.cables],
      items: (prev.items ?? []).map((item) => (plan.assignments[item.id] ? { ...item, rack: plan.assignments[item.id] } : item)),
    }));
    notify.success(t("physical:cables_generated", { count: plan.cables.length }));
  };

  const renumber = async () => {
    const names = numberItems(doc, pxPerMeter);
    if (!Object.keys(names).length) {
      notify.info(t("physical:nothing_to_number"));
      return;
    }
    const ok = await confirmDialog({
      title: t("physical:renumber"),
      message: t("physical:renumber_confirm", { count: Object.keys(names).length }),
      confirmLabel: t("physical:renumber"),
    });
    if (!ok) return;
    commit((prev) => ({ ...prev, items: (prev.items ?? []).map((item) => (names[item.id] ? { ...item, name: names[item.id] } : item)) }));
  };

  const downloadCsv = () => {
    const rows = cableRows(doc, summary, t);
    const cell = (v) => (/[",\n;]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const csv = rows.map((row) => row.map(cell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `kable_${(floor?.title || "pietro").replace(/\s+/g, "_")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportPng = () => {
    const stage = stageRef.current;
    if (!stage || !width) return;
    const hidden = stage.find(".ui").filter((node) => node.visible());
    hidden.forEach((node) => node.hide());
    const uri = stage.toDataURL({
      x: viewState.x, y: viewState.y, width: width * viewState.scale, height: height * viewState.scale,
      pixelRatio: Math.min(4, Math.max(1, 1 / viewState.scale)),
    });
    hidden.forEach((node) => node.show());
    const link = document.createElement("a");
    link.download = `okablowanie_${(floor?.title || "pietro").replace(/\s+/g, "_")}.png`;
    link.href = uri;
    link.click();
  };

  // ---------- klawiatura ----------
  useEffect(() => {
    const onKey = (e) => {
      setShiftDown(e.shiftKey);
      if (e.type !== "keydown" || isTyping(e.target)) return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (e.key === "Escape") {
        if (draft) setDraft(null);
        else if (linkFrom) setLinkFrom(null);
        else if (tool !== "select") chooseTool("select");
        else setSelection(null);
      } else if (e.key === "Enter" && draft) {
        finishRoute();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selection) {
        e.preventDefault();
        removeSelected();
      } else if (ctrl && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (ctrl && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if (!ctrl && !e.altKey && e.key.toLowerCase() === "v") {
        chooseTool("select");
      } else if (!ctrl && !e.altKey && e.key.toLowerCase() === "c" && canEdit) {
        chooseTool("cable");
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
    };
  }, [draft, linkFrom, tool, selection, finishRoute, removeSelected, undo, redo, chooseTool, canEdit]);

  // upuszczenie elementu z palety
  const onDrop = (e) => {
    e.preventDefault();
    const kind = e.dataTransfer.getData("application/x-physical-kind");
    if (!kind) return;
    stageRef.current.setPointersPositions(e);
    addItem(kind, worldPointer());
  };

  // ---------- rysowanie ----------
  const s = viewState.scale;
  const selected = selection && (doc[selection.part] ?? []).find((entry) => entry.id === selection.id);
  const warnTargets = new Set(summary.warnings.filter((w) => w.key === "not_connected").map((w) => w.target));
  const highlightCables = new Set(
    selection?.part === "items" ? cables.filter((c) => c.from === selection.id || c.to === selection.id).map((c) => c.id) : []
  );
  if (selection?.part === "cables") highlightCables.add(selection.id);
  const floors = sortFloors(building?.floors ?? []);
  const linkSourceItem = linkFrom && items.find((i) => i.id === linkFrom);
  const draftEnd = draft && pointer ? snapPoint(pointer, draft.points[draft.points.length - 1]) : null;

  if (buildingsLoaded && !floor) {
    return (
      <PageLayout backTo={`/project/${id}/physical`}>
        <main className="main-content">
          <div className="card empty-state"><p>{t("physical:floor_missing")}</p></div>
        </main>
      </PageLayout>
    );
  }

  return (
    <PageLayout backTo={`/project/${id}/physical`} info={["physical:info_p1", "physical:info_p2"]}>
      <main className="main-content physical-page">
        <aside className="card physical-palette">
          <span className="section-label">{t("physical:palette_items")}</span>
          <p className="muted palette-hint">{t("physical:palette_hint")}</p>
          <div className="physical-palette-grid">
            {ITEM_ORDER.map((kind) => (
              <button key={kind} type="button" className="palette-item" disabled={!canEdit || !width}
                draggable={canEdit} onDragStart={(e) => e.dataTransfer.setData("application/x-physical-kind", kind)}
                onClick={() => addItem(kind)} title={t(`physical:kind_${kind}_hint`)}>
                <span className="palette-icon" style={{ borderColor: ITEM_KINDS[kind].color }}>
                  <img src={ITEM_KINDS[kind].icon} alt="" />
                </span>
                <span>{t(`physical:kind_${kind}`)}</span>
              </button>
            ))}
          </div>
          <span className="section-label">{t("physical:palette_routes")}</span>
          <div className="route-kinds">
            {Object.entries(ROUTE_KINDS).map(([kind, cfg]) => (
              <button key={kind} type="button" disabled={!canEdit}
                className={`route-kind ${tool === "route" && routeKind === kind ? "active" : ""}`}
                onClick={() => { chooseTool("route"); setRouteKind(kind); }}>
                <svg width="34" height="10" aria-hidden="true">
                  <line x1="2" y1="5" x2="32" y2="5" stroke={cfg.color} strokeWidth={cfg.width - 1}
                    strokeDasharray={cfg.dash?.join(" ")} strokeLinecap="round" />
                </svg>
                {t(`physical:route_${kind}`)}
              </button>
            ))}
          </div>
          <p className="muted palette-hint">{t("physical:route_hint")}</p>
        </aside>

        <section className="card physical-card">
          <div className="physical-header">
            <div>
              <h2>{floor?.title ?? "…"}</h2>
              <span className="muted">
                {building?.name}{floor ? ` · ${levelLabel(floor.level, t)}` : ""}
                {pxPerMeter ? ` · ${t("physical:scale_value", { value: Math.round(pxPerMeter * 10) / 10 })}` : ""}
              </span>
            </div>
            <div className="actions">
              {floors.length > 1 && (
                <select value={floorId} aria-label={t("physical:switch_floor")}
                  onChange={(e) => navigate(`/project/${id}/building/${buildingId}/floor/${e.target.value}/physical`)}>
                  {floors.map((f) => (
                    <option key={f.floor_id} value={f.floor_id}>{levelLabel(f.level, t)} – {f.title}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="physical-toolbar">
            {[
              ["select", "tool_select"],
              ["cable", "tool_cable"],
              ["scale", "tool_scale"],
            ].map(([key, label]) => (
              <button key={key} type="button" className={`btn-sm ${tool === key ? "tool-active" : "btn-ghost"}`}
                disabled={key !== "select" && !canEdit} onClick={() => chooseTool(key)}>
                {t(`physical:${label}`)}
              </button>
            ))}
            <span className="toolbar-sep" />
            <button className="btn-sm btn-ghost btn-icon" disabled={!canEdit || !undoRef.current.length} onClick={undo}
              title={t("physical:undo")} aria-label={t("physical:undo")}>↶</button>
            <button className="btn-sm btn-ghost btn-icon" disabled={!canEdit || !redoRef.current.length} onClick={redo}
              title={t("physical:redo")} aria-label={t("physical:redo")}>↷</button>
            <span className="toolbar-sep" />
            <button className="btn-sm btn-ghost btn-icon" onClick={() => zoomAt(1 / 1.2)} aria-label={t("physical:zoom_out")}>−</button>
            <span className="zoom-value">{Math.round(s * 100)}%</span>
            <button className="btn-sm btn-ghost btn-icon" onClick={() => zoomAt(1.2)} aria-label={t("physical:zoom_in")}>+</button>
            <button className="btn-sm btn-ghost" onClick={fitView}>{t("physical:fit")}</button>
            <span className="toolbar-grow" />
            <button className="btn-sm btn-ghost" onClick={exportPng} disabled={!width}>⤓ PNG</button>
            <button className="btn-sm btn-ghost" onClick={downloadCsv} disabled={!cables.length}>⤓ CSV</button>
          </div>

          {tool !== "select" && (
            <div className="tool-bar">
              {tool === "route" && (
                <>
                  <span>{t(draft ? "physical:route_drawing" : "physical:route_start", { kind: t(`physical:route_${routeKind}`) })}</span>
                  <div className="actions">
                    {draft && <button className="btn-sm btn-ghost" onClick={() => setDraft(null)}>{t("common:cancel")}</button>}
                    {draft?.points.length >= 2 && <button className="btn-sm btn-primary" onClick={finishRoute}>{t("physical:route_finish")}</button>}
                    {!draft && <button className="btn-sm btn-ghost" onClick={() => chooseTool("select")}>{t("physical:done")}</button>}
                  </div>
                </>
              )}
              {tool === "cable" && (
                <>
                  <span>{linkSourceItem ? t("physical:cable_to", { name: linkSourceItem.name || t(`physical:kind_${linkSourceItem.kind}`) }) : t("physical:cable_from")}</span>
                  <button className="btn-sm btn-ghost" onClick={() => chooseTool("select")}>{t("physical:done")}</button>
                </>
              )}
              {tool === "scale" && (
                <>
                  <span>{scalePoints.length < 2 ? t("floorplan:scale_click", { n: scalePoints.length + 1 }) : t("floorplan:scale_enter")}</span>
                  <div className="actions">
                    {scalePoints.length === 2 && (
                      <label className="scale-distance">
                        <input type="number" min="0" step="0.01" autoFocus value={scaleDistance}
                          onChange={(e) => setScaleDistance(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && saveScale()} aria-label={t("floorplan:scale_distance")} />
                        m
                      </label>
                    )}
                    {scalePoints.length > 0 && <button className="btn-sm btn-ghost" onClick={() => setScalePoints([])}>{t("floorplan:scale_again")}</button>}
                    <button className="btn-sm btn-ghost" onClick={() => chooseTool("select")}>{t("common:cancel")}</button>
                    {scalePoints.length === 2 && <button className="btn-sm btn-primary" onClick={saveScale}>{t("floorplan:scale_save")}</button>}
                  </div>
                </>
              )}
            </div>
          )}

          <div ref={wrapRef} className={`physical-canvas tool-${tool}`} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
            {size.width > 0 && size.height > 0 && (
            <Stage
              ref={stageRef}
              width={size.width}
              height={size.height}
              x={viewState.x}
              y={viewState.y}
              scaleX={s}
              scaleY={s}
              draggable
              onDragEnd={(e) => {
                if (e.target === stageRef.current) setView({ ...viewState, x: e.target.x(), y: e.target.y() });
              }}
              onWheel={onWheel}
              onClick={onStageClick}
              onTap={onStageClick}
              onMouseMove={onStageMove}
            >
              <Layer>
                {image && <KonvaImage name="plan" image={image} width={width} height={height} />}
              </Layer>

              {/* trasy kablowe */}
              <Layer>
                {routes.map((route) => {
                  const cfg = ROUTE_KINDS[route.kind] ?? ROUTE_KINDS.tray;
                  const isSel = selection?.part === "routes" && selection.id === route.id;
                  return (
                    <Group key={route.id}>
                      {isSel && (
                        <Line name="ui" points={flat(route.points)} stroke={ACCENT} strokeWidth={(cfg.width + 10) / s}
                          opacity={0.35} lineCap="round" lineJoin="round" listening={false} />
                      )}
                      <Line points={flat(route.points)} stroke={cfg.color} strokeWidth={cfg.width / s}
                        dash={cfg.dash?.map((d) => d / s)} lineCap="round" lineJoin="round" opacity={0.85}
                        hitStrokeWidth={16 / s}
                        onMouseDown={(e) => {
                          if (tool !== "select") return;
                          e.cancelBubble = true;
                          setSelection({ part: "routes", id: route.id });
                        }} />
                    </Group>
                  );
                })}
                {draft && (
                  <Line name="ui" points={flat([...draft.points, ...(draftEnd ? [draftEnd] : [])])}
                    stroke={ROUTE_KINDS[routeKind].color} strokeWidth={ROUTE_KINDS[routeKind].width / s}
                    dash={[8 / s, 6 / s]} lineCap="round" listening={false} />
                )}
                {draft?.points.map(([x, y], i) => (
                  <Circle key={i} name="ui" x={x} y={y} radius={4 / s} fill="#fff" stroke={ROUTE_KINDS[routeKind].color}
                    strokeWidth={2 / s} listening={false} />
                ))}
                {tool === "route" && draftEnd && !draft && (
                  <Circle name="ui" x={draftEnd[0]} y={draftEnd[1]} radius={5 / s} stroke={ROUTE_KINDS[routeKind].color}
                    strokeWidth={2 / s} listening={false} />
                )}
              </Layer>

              {/* kable */}
              <Layer>
                {cables.map((cable) => {
                  const path = summary.paths[cable.id];
                  if (!path) return null;
                  const cfg = CABLE_KINDS[cable.kind] ?? CABLE_KINDS.cat6;
                  const hot = highlightCables.has(cable.id);
                  return (
                    <Line key={cable.id} points={flat(path.points)}
                      stroke={path.over ? "#ef4444" : cfg.color} strokeWidth={(hot ? 3.5 : 1.6) / s}
                      dash={path.routed ? undefined : [6 / s, 5 / s]} opacity={hot || !selection ? 0.95 : 0.45}
                      lineJoin="round" hitStrokeWidth={10 / s}
                      onMouseDown={(e) => {
                        if (tool !== "select") return;
                        e.cancelBubble = true;
                        setSelection({ part: "cables", id: cable.id });
                      }} />
                  );
                })}
                {linkSourceItem && pointer && (
                  <Line name="ui" points={[linkSourceItem.x, linkSourceItem.y, ...pointer]} stroke="#16a34a"
                    strokeWidth={2 / s} dash={[6 / s, 5 / s]} listening={false} />
                )}
              </Layer>

              {/* elementy i uchwyty */}
              <Layer>
                {items.map((item) => (
                  <ItemNode key={item.id} item={item} scale={s}
                    selected={selection?.part === "items" && selection.id === item.id}
                    linkSource={linkFrom === item.id}
                    warning={warnTargets.has(item.id)}
                    draggable={canEdit && tool === "select"}
                    onDown={onItemDown(item)}
                    onDragEnd={(e) => {
                      const x = Math.round(e.target.x() * 10) / 10;
                      const y = Math.round(e.target.y() * 10) / 10;
                      updateIn("items", item.id, { x, y });
                    }} />
                ))}
                {selection?.part === "routes" && selected && canEdit && selected.points.map(([x, y], index) => (
                  <Circle key={index} name="ui" x={x} y={y} radius={6 / s} fill="#ffffff" stroke={ACCENT} strokeWidth={2 / s}
                    draggable
                    onMouseDown={(e) => { e.cancelBubble = true; }}
                    onDblClick={(e) => { e.cancelBubble = true; removeRoutePoint(selected.id, index); }}
                    onDragEnd={(e) => {
                      const point = [Math.round(e.target.x() * 10) / 10, Math.round(e.target.y() * 10) / 10];
                      updateIn("routes", selected.id, { points: selected.points.map((p, i) => (i === index ? point : p)) });
                    }} />
                ))}
                {(tool === "scale" ? scalePoints : []).map(([x, y], i) => (
                  <Circle key={i} name="ui" x={x} y={y} radius={6 / s} fill="rgba(239,68,68,0.3)" stroke="#ef4444" strokeWidth={2 / s} listening={false} />
                ))}
                {tool === "scale" && scalePoints.length === 1 && pointer && (
                  <Line name="ui" points={[...scalePoints[0], ...pointer]} stroke="#ef4444" strokeWidth={2 / s} dash={[8 / s, 5 / s]} listening={false} />
                )}
                {tool === "scale" && scalePoints.length === 2 && (
                  <Line name="ui" points={flat(scalePoints)} stroke="#ef4444" strokeWidth={2.5 / s} dash={[8 / s, 5 / s]} listening={false} />
                )}
              </Layer>
            </Stage>
            )}
            {!image && floor && <div className="canvas-loading muted">{t("physical:loading_plan")}</div>}
          </div>
          <div className="physical-footer">
            <span className="muted">{t("physical:footer_hint")}</span>
            <LiveNote lastChange={lastChange} canEdit={canEdit} />
          </div>
        </section>

        <PhysicalPanel
          doc={doc}
          summary={summary}
          selection={selection}
          selected={selected}
          canEdit={canEdit}
          pxPerMeter={pxPerMeter}
          language={i18n.language}
          onUpdate={updateIn}
          onDelete={removeSelected}
          onSelect={(next) => { setTool("select"); setSelection(next); }}
          onSettings={setSettings}
          onGenerate={generateCables}
          onRenumber={renumber}
          onScaleTool={() => chooseTool("scale")}
          routeLength={(route) => (pxPerMeter ? polylineLength(route.points) / pxPerMeter : null)}
        />
      </main>
    </PageLayout>
  );
};

/** Osobna instancja edytora dla każdego piętra: widok, zaznaczenie i historia cofania nie przechodzą między piętrami. */
const PhysicalDiagram = () => {
  const { floorId } = useParams();
  return <FloorEditor key={floorId} />;
};

export default PhysicalDiagram;

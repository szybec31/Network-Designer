import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import useImage from "use-image";
import Konva from "konva";
import { Group, Image as KonvaImage, Label, Layer, Line, Rect, Stage, Tag, Text, Transformer } from "react-konva";
import PageLayout from "../Layout/PageLayout";
import LiveNote from "../../live/LiveNote";
import { useLiveDocument } from "../../live/ProjectLive";
import { newKey, withKeys } from "../../live/ops";
import { confirmDialog, notify } from "../../ui/notify";
import PropertiesPanel from "./PropertiesPanel";
import {
  CONNECTION_TYPES, DEVICE_SIZE, DEVICE_TYPES, GRID, MAX_LINKS_BETWEEN, ZONE_COLORS, deviceTypeName,
} from "./diagramConfig";
import {
  PARTS, applyInverse, checkTopology, contentBounds, diffAction, duplicateSelection, emptySelection, invertAction,
  itemKey, moveSelection, removeSelection, selectionSize, snap, uniqueId,
  mergeActions,
} from "./diagramModel";
import "./Diagram.css";

const ACCENT = "#0ea5e9";
const MIN_SCALE = 0.2;
const MAX_SCALE = 2.5;
const HISTORY_LIMIT = 100;
const GROUP_WINDOW_MS = 1500;
const HALF = DEVICE_SIZE / 2;

const isTyping = (target) => target?.closest?.("input, textarea, select, [contenteditable]");

const FONT = "Arial";
let measureCtx = null;
const textWidth = (text, size, bold = false) => {
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * size * 0.6;
  measureCtx.font = `${bold ? "bold " : ""}${size}px ${FONT}`;
  return measureCtx.measureText(text).width;
};

/** Podpis z jasnym tłem, wyśrodkowany w punkcie (x, y). */
const TagText = ({ x, y, text, color = "#111827", size = 11, bold = false, listening = false }) => {
  const width = textWidth(text, size, bold) + 4;
  return (
    <Label x={x} y={y} offsetX={width / 2} offsetY={(size + 4) / 2} listening={listening}>
      <Tag fill="rgba(255,255,255,0.9)" cornerRadius={3} pointerDirection="none" />
      <Text text={text} fontSize={size} fontFamily={FONT} fontStyle={bold ? "bold" : "normal"} padding={2} fill={color} />
    </Label>
  );
};

const DeviceNode = ({ device, x, y, selected, linkSource, draggable, onSelect, onDragStart, onDragMove, onDragEnd, onDblClick }) => {
  const [image] = useImage(device.img);
  const secondary = [device.ip, device.vlan].filter(Boolean).join(" · ");
  return (
    <Group
      x={x}
      y={y}
      draggable={draggable}
      onMouseDown={onSelect}
      onTap={onSelect}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragEnd={onDragEnd}
      onDblClick={onDblClick}
      onDblTap={onDblClick}
    >
      {(selected || linkSource) && (
        <Rect name="ui" x={-7} y={-7} width={DEVICE_SIZE + 14} height={DEVICE_SIZE + 14} cornerRadius={10}
          stroke={linkSource ? "#16a34a" : ACCENT} strokeWidth={2} dash={linkSource ? undefined : [6, 4]}
          fill={linkSource ? "rgba(22,163,74,0.08)" : "rgba(14,165,233,0.06)"} />
      )}
      <Rect width={DEVICE_SIZE} height={DEVICE_SIZE} fill="rgba(0,0,0,0)" />
      <KonvaImage image={image} width={DEVICE_SIZE} height={DEVICE_SIZE} />
      {device.name && <TagText x={HALF} y={DEVICE_SIZE + 11} text={device.name} size={13} bold listening />}
      {secondary && <TagText x={HALF} y={DEVICE_SIZE + 27} text={secondary} color="#475569" listening />}
    </Group>
  );
};


const Diagram = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const { data, setData: setTopology, canEdit, lastChange, loaded } = useLiveDocument("topology");
  const { data: vlanData } = useLiveDocument("vlan");
  const { data: ipv4Data } = useLiveDocument("ipv4");
  const { data: modelData } = useLiveDocument("devices");

  const topology = useMemo(() => data ?? {}, [data]);
  const devices = useMemo(() => topology.devices ?? [], [topology]);
  const connections = useMemo(() => topology.connections ?? [], [topology]);
  const zones = useMemo(() => topology.zones ?? [], [topology]);
  const notes = useMemo(() => topology.notes ?? [], [topology]);
  const vlans = useMemo(() => vlanData ?? [], [vlanData]);
  const subnets = useMemo(() => (Array.isArray(ipv4Data) ? ipv4Data : []), [ipv4Data]);
  const models = useMemo(() => modelData ?? [], [modelData]);

  const stageRef = useRef(null);
  const wrapRef = useRef(null);
  const zoneRefs = useRef(new Map());
  const transformerRef = useRef(null);
  const dragRef = useRef(null);
  const undoRef = useRef([]);
  const redoRef = useRef([]);

  const [size, setSize] = useState({ width: 800, height: 600 });
  const [view, setView] = useState(null);
  const [tool, setTool] = useState("select"); // select | zone | connect
  const [linkType, setLinkType] = useState(null);
  const [linkFrom, setLinkFrom] = useState(null);
  const [pointer, setPointer] = useState(null);
  const [selection, setSelection] = useState(emptySelection);
  const [drag, setDrag] = useState(null); // { dx, dy } dla zaznaczenia w trakcie przeciągania
  const [zoneDraft, setZoneDraft] = useState(null);
  const [box, setBox] = useState(null);
  const [shiftDown, setShiftDown] = useState(false);
  const [snapOn, setSnapOn] = useState(true);
  const [withLegend, setWithLegend] = useState(true);
  const [focusName, setFocusName] = useState(0);
  const [, setHistoryTick] = useState(0);

  // ---------- zmiany z historią ----------
  // `group` łączy kolejne zmiany tego samego pola (np. pisanie nazwy) w jeden krok cofania.
  const lastGroupRef = useRef(null);
  const commit = useCallback(
    (change, group = null) => {
      setTopology((prev) => {
        const base = prev ?? {};
        const next = change(base);
        const action = diffAction(base, next);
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
    },
    [setTopology]
  );

  const undo = useCallback(() => {
    const action = undoRef.current.pop();
    if (!action) return;
    setTopology((prev) => applyInverse(prev ?? {}, action));
    redoRef.current.push(action);
    setHistoryTick((n) => n + 1);
  }, [setTopology]);

  const redo = useCallback(() => {
    const action = redoRef.current.pop();
    if (!action) return;
    setTopology((prev) => applyInverse(prev ?? {}, invertAction(action)));
    undoRef.current.push(action);
    setHistoryTick((n) => n + 1);
  }, [setTopology]);

  // starsze strefy i połączenia dostają klucze – usuwanie i edycja nie opierają się na indeksach
  useEffect(() => {
    if (!loaded || !canEdit) return;
    if (zones.some((z) => !z._key) || connections.some((c) => !c._key)) {
      setTopology((prev) => ({ ...prev, zones: withKeys(prev?.zones ?? []), connections: withKeys(prev?.connections ?? []) }));
    }
  }, [loaded, canEdit, zones, connections, setTopology]);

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
    const bounds = contentBounds(topology);
    if (!bounds) {
      setView({ x: 40, y: 40, scale: 1 });
      return;
    }
    const pad = 50;
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE,
      Math.min((size.width - pad * 2) / bounds.width, (size.height - pad * 2) / bounds.height, 1.2)));
    setView({
      scale,
      x: size.width / 2 - (bounds.x + bounds.width / 2) * scale,
      y: size.height / 2 - (bounds.y + bounds.height / 2) * scale,
    });
  }, [topology, size]);

  useEffect(() => {
    if (!view && loaded && size.width > 100) fitView();
  }, [view, loaded, size, fitView]);

  const viewState = view ?? { x: 40, y: 40, scale: 1 };

  const zoomAt = useCallback((factor, center) => {
    setView((prev) => {
      const current = prev ?? { x: 40, y: 40, scale: 1 };
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, current.scale * factor));
      const k = scale / current.scale;
      const c = center ?? { x: size.width / 2, y: size.height / 2 };
      return { scale, x: c.x - (c.x - current.x) * k, y: c.y - (c.y - current.y) * k };
    });
  }, [size]);

  const centerOn = (x, y) =>
    setView((prev) => {
      const scale = (prev ?? viewState).scale;
      return { scale, x: size.width / 2 - x * scale, y: size.height / 2 - y * scale };
    });

  const worldPointer = () => stageRef.current?.getRelativePointerPosition() ?? null;

  // ---------- zaznaczenie ----------
  const select = useCallback((part, key, additive = false) => {
    setSelection((prev) => {
      if (!additive) {
        const next = emptySelection();
        next[part].add(key);
        return next;
      }
      const next = { ...prev, [part]: new Set(prev[part]) };
      if (next[part].has(key)) next[part].delete(key);
      else next[part].add(key);
      return next;
    });
  }, []);

  const clearSelection = () => setSelection(emptySelection());
  const isSelected = (part, key) => selection[part].has(key);
  const count = selectionSize(selection);

  // zaznaczenie zawiera tylko istniejące elementy (inna osoba mogła coś usunąć)
  useEffect(() => {
    setSelection((prev) => {
      let changed = false;
      const next = emptySelection();
      PARTS.forEach((part) => {
        const keys = new Set((topology[part] ?? []).map((item) => itemKey(part, item)));
        prev[part].forEach((key) => (keys.has(key) ? next[part].add(key) : (changed = true)));
      });
      return changed ? next : prev;
    });
  }, [topology]);

  const single = useMemo(() => {
    if (count !== 1) return null;
    const part = PARTS.find((p) => selection[p].size === 1);
    const key = [...selection[part]][0];
    const item = (topology[part] ?? []).find((it) => itemKey(part, it) === key);
    return item ? { part, key, item } : null;
  }, [count, selection, topology]);

  // ---------- edycja ----------
  const updateItem = useCallback((part, key, changes) => {
    const group = `${part}:${key}:${Object.keys(changes).sort().join(",")}`;
    commit((prev) => ({
      ...prev,
      [part]: (prev[part] ?? []).map((item) => {
        if (itemKey(part, item) !== key) return item;
        const next = { ...item, ...changes };
        Object.keys(changes).forEach((field) => changes[field] === undefined && delete next[field]);
        return next;
      }),
    }), group);
  }, [commit]);

  const addDevice = (type, at) => {
    const config = DEVICE_TYPES[type];
    if (!config || !canEdit) return;
    const center = at ?? {
      x: (size.width / 2 - viewState.x) / viewState.scale - HALF,
      y: (size.height / 2 - viewState.y) / viewState.scale - HALF,
    };
    let x = snap(center.x, snapOn);
    let y = snap(center.y, snapOn);
    // nowe urządzenie nie może zasłonić innego (ikona z podpisem) – szukamy wolnego miejsca obok
    const taken = (px, py) => devices.some((d) => Math.abs(d.x - px) < DEVICE_SIZE + 40 && Math.abs(d.y - py) < DEVICE_SIZE + 40);
    for (let step = 1; taken(x, y) && step < 40; step += 1) {
      x = snap(center.x + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * (DEVICE_SIZE + 56), snapOn);
      if (step % 8 === 0) y += DEVICE_SIZE + 60;
    }
    const device = { id: uniqueId(), type, x, y, name: deviceTypeName(type, t), img: config.image };
    commit((prev) => ({ ...prev, devices: [...(prev.devices ?? []), device] }));
    select("devices", device.id);
  };

  const addNote = () => {
    if (!canEdit) return;
    const note = {
      id: uniqueId(),
      x: snap((size.width / 2 - viewState.x) / viewState.scale - 60, snapOn),
      y: snap((size.height / 2 - viewState.y) / viewState.scale, snapOn),
      text: t("diagram:note_placeholeder"),
      fontSize: 16,
      fill: "#111827",
    };
    commit((prev) => ({ ...prev, notes: [...(prev.notes ?? []), note] }));
    select("notes", note.id);
  };

  const deleteSelection = useCallback(() => {
    if (!canEdit || selectionSize(selection) === 0) return;
    const sel = selection;
    commit((prev) => removeSelection(prev, sel));
    setSelection(emptySelection());
  }, [canEdit, selection, commit]);

  const duplicate = useCallback(() => {
    if (!canEdit || selectionSize(selection) === 0) return;
    let copied = null;
    commit((prev) => {
      const result = duplicateSelection(prev, selection, newKey);
      copied = result.selection;
      return result.topology;
    });
    if (copied) setSelection(copied);
  }, [canEdit, selection, commit]);

  const clearAll = async () => {
    const confirmed = await confirmDialog({
      title: t("diagram:clear_all"),
      message: t("diagram:clear_confirm"),
      confirmLabel: t("diagram:clear_all"),
      danger: true,
    });
    if (!confirmed) return;
    commit((prev) => ({ ...prev, devices: [], connections: [], zones: [], notes: [] }));
    clearSelection();
  };

  const connect = (toId) => {
    if (linkFrom === null) {
      setLinkFrom(toId);
      return;
    }
    if (linkFrom === toId) return;
    const between = connections.filter((c) =>
      (c.fromId === linkFrom && c.toId === toId) || (c.fromId === toId && c.toId === linkFrom)).length;
    if (between >= MAX_LINKS_BETWEEN) {
      notify.warning(t("diagram:max_links"));
      return;
    }
    const conn = { _key: newKey(), fromId: linkFrom, toId, type: linkType };
    commit((prev) => ({ ...prev, connections: [...(prev.connections ?? []), conn] }));
    setLinkFrom(null);
  };

  const chooseLinkType = (type) => {
    if (linkType === type && tool === "connect") {
      setTool("select");
      setLinkType(null);
    } else {
      setTool("connect");
      setLinkType(type);
      clearSelection();
    }
    setLinkFrom(null);
  };

  const setSelectTool = () => {
    setTool("select");
    setLinkType(null);
    setLinkFrom(null);
    setZoneDraft(null);
  };

  // ---------- przeciąganie elementów (całe zaznaczenie) ----------
  const startDrag = (part, item) => (e) => {
    const key = itemKey(part, item);
    let sel = selection;
    if (!selection[part].has(key)) {
      sel = emptySelection();
      sel[part].add(key);
      setSelection(sel);
    }
    dragRef.current = { sel, part, key, startX: item.x, startY: item.y };
    e.cancelBubble = true;
  };

  const moveDrag = (e) => {
    const state = dragRef.current;
    if (!state) return;
    setDrag({ dx: e.target.x() - state.startX, dy: e.target.y() - state.startY });
  };

  const endDrag = (e) => {
    const state = dragRef.current;
    if (!state) return;
    e.cancelBubble = true;
    const x = snap(e.target.x(), snapOn);
    const y = snap(e.target.y(), snapOn);
    e.target.position({ x, y });
    const dx = x - state.startX;
    const dy = y - state.startY;
    dragRef.current = null;
    setDrag(null);
    if (dx || dy) commit((prev) => moveSelection(prev, state.sel, dx, dy));
  };

  const offset = (part, item) =>
    drag && isSelected(part, itemKey(part, item)) ? { x: item.x + drag.dx, y: item.y + drag.dy } : { x: item.x, y: item.y };

  const itemProps = (part, item) => ({
    draggable: canEdit && tool === "select",
    onDragStart: startDrag(part, item),
    onDragMove: moveDrag,
    onDragEnd: endDrag,
  });

  const onItemDown = (part, item) => (e) => {
    if (tool === "zone") return;
    e.cancelBubble = true;
    if (tool === "connect") {
      if (part === "devices") connect(item.id);
      return;
    }
    const key = itemKey(part, item);
    const additive = e.evt?.shiftKey || e.evt?.ctrlKey || e.evt?.metaKey;
    if (additive) select(part, key, true);
    else if (!isSelected(part, key)) select(part, key);
  };

  // ---------- strefy: zmiana rozmiaru ----------
  const singleZoneKey = single?.part === "zones" && tool === "select" && canEdit ? single.key : null;
  useEffect(() => {
    const transformer = transformerRef.current;
    if (!transformer) return;
    const node = singleZoneKey ? zoneRefs.current.get(singleZoneKey) : null;
    transformer.nodes(node ? [node] : []);
    transformer.getLayer()?.batchDraw();
  }, [singleZoneKey, zones]);

  const onZoneTransformEnd = (zone) => (e) => {
    const node = e.target;
    const width = Math.max(40, snap(node.width() * node.scaleX(), snapOn));
    const height = Math.max(40, snap(node.height() * node.scaleY(), snapOn));
    const x = snap(node.x(), snapOn);
    const y = snap(node.y(), snapOn);
    node.scale({ x: 1, y: 1 });
    node.position({ x, y });
    updateItem("zones", zone._key, { x, y, width, height });
  };

  // ---------- zdarzenia płótna ----------
  const onStageMouseDown = (e) => {
    const stage = stageRef.current;
    const onEmpty = e.target === stage;
    if (tool === "zone" && canEdit) {
      const p = worldPointer();
      setZoneDraft({ x0: snap(p.x, snapOn), y0: snap(p.y, snapOn), x1: p.x, y1: p.y });
      return;
    }
    if (!onEmpty) return;
    if (tool === "connect") {
      setLinkFrom(null);
      return;
    }
    if (e.evt.shiftKey) {
      const p = worldPointer();
      setBox({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
    }
  };

  // kliknięcie w puste miejsce (bez przesuwania widoku) czyści zaznaczenie
  const onStageClick = (e) => {
    if (e.target === stageRef.current && tool === "select" && !e.evt.shiftKey) clearSelection();
  };

  const onStageMouseMove = () => {
    if (zoneDraft || box || (tool === "connect" && linkFrom !== null)) {
      const p = worldPointer();
      if (!p) return;
      if (zoneDraft) setZoneDraft((prev) => prev && { ...prev, x1: p.x, y1: p.y });
      else if (box) setBox((prev) => prev && { ...prev, x1: p.x, y1: p.y });
      else setPointer(p);
    }
  };

  const onStageMouseUp = () => {
    if (zoneDraft) {
      const x = Math.min(zoneDraft.x0, snap(zoneDraft.x1, snapOn));
      const y = Math.min(zoneDraft.y0, snap(zoneDraft.y1, snapOn));
      const width = Math.abs(snap(zoneDraft.x1, snapOn) - zoneDraft.x0);
      const height = Math.abs(snap(zoneDraft.y1, snapOn) - zoneDraft.y0);
      setZoneDraft(null);
      if (width >= 40 && height >= 40) {
        const color = ZONE_COLORS[zones.length % ZONE_COLORS.length];
        const zone = {
          _key: newKey(), x, y, width, height, stroke: color, fill: `${color}14`,
          name: `${t("diagram:zone")} ${zones.length + 1}`,
        };
        commit((prev) => ({ ...prev, zones: [...(prev.zones ?? []), zone] }));
        setTool("select");
        select("zones", zone._key);
      }
    }
    if (box) {
      const minX = Math.min(box.x0, box.x1);
      const maxX = Math.max(box.x0, box.x1);
      const minY = Math.min(box.y0, box.y1);
      const maxY = Math.max(box.y0, box.y1);
      const inside = (x, y) => x >= minX && x <= maxX && y >= minY && y <= maxY;
      const next = emptySelection();
      devices.forEach((d) => inside(d.x + HALF, d.y + HALF) && next.devices.add(d.id));
      notes.forEach((n) => inside(n.x, n.y) && next.notes.add(n.id));
      zones.forEach((z) => inside(z.x, z.y) && inside(z.x + z.width, z.y + z.height) && next.zones.add(z._key));
      setSelection(next);
      setBox(null);
    }
  };

  const onWheel = (e) => {
    e.evt.preventDefault();
    const stage = stageRef.current;
    zoomAt(Math.exp(-e.evt.deltaY * 0.0015), stage.getPointerPosition());
  };

  const onStageDrag = (e) => {
    if (e.target !== stageRef.current) return;
    setView((prev) => ({ ...(prev ?? viewState), x: e.target.x(), y: e.target.y() }));
  };

  // upuszczenie urządzenia z palety
  const onDrop = (e) => {
    e.preventDefault();
    const type = e.dataTransfer.getData("application/x-device-type");
    if (!type || !canEdit) return;
    const stage = stageRef.current;
    stage.setPointersPositions(e);
    const p = stage.getRelativePointerPosition();
    addDevice(type, { x: p.x - HALF, y: p.y - HALF });
  };

  // ---------- klawiatura ----------
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Shift") setShiftDown(true);
      if (isTyping(e.target) || document.querySelector(".modal-backdrop")) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (e.key === "Escape") {
        setSelectTool();
        clearSelection();
      } else if (!canEdit) {
        return;
      } else if (ctrl && key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (ctrl && (key === "y" || (key === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if (ctrl && key === "d") {
        e.preventDefault();
        duplicate();
      } else if (ctrl && key === "a") {
        e.preventDefault();
        setSelection({
          devices: new Set(devices.map((d) => d.id)),
          connections: new Set(),
          zones: new Set(zones.map((z) => z._key)),
          notes: new Set(notes.map((n) => n.id)),
        });
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteSelection();
      } else if (e.key.startsWith("Arrow") && selectionSize(selection) > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 1 : GRID;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        const sel = selection;
        commit((prev) => moveSelection(prev, sel, dx, dy));
      }
    };
    const onKeyUp = (e) => e.key === "Shift" && setShiftDown(false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [canEdit, undo, redo, duplicate, deleteSelection, selection, devices, zones, notes, commit]);

  // ---------- eksport PNG ----------
  const exportPng = () => {
    const stage = stageRef.current;
    const bounds = contentBounds(topology, (note) => (note.text?.length ?? 0) * (note.fontSize ?? 16) * 0.6);
    if (!stage || !bounds) {
      notify.info(t("diagram:export_empty"));
      return;
    }
    const pad = 40;
    const usedTypes = Object.keys(CONNECTION_TYPES).filter((type) => connections.some((c) => c.type === type));
    const legendHeight = withLegend && usedTypes.length ? 40 + Math.ceil(usedTypes.length / 3) * 24 : 0;
    const area = {
      x: bounds.x - pad,
      y: bounds.y - pad,
      width: Math.max(bounds.width + pad * 2, withLegend && usedTypes.length ? 560 : 0),
      height: bounds.height + pad * 2 + legendHeight,
    };

    const saved = { x: stage.x(), y: stage.y(), scale: stage.scaleX() };
    stage.position({ x: 0, y: 0 });
    stage.scale({ x: 1, y: 1 });
    const hidden = stage.find(".ui").filter((node) => node.visible());
    hidden.forEach((node) => node.hide());
    transformerRef.current?.hide();

    const extras = new Konva.Layer();
    const background = new Konva.Rect({ ...area, fill: "#ffffff" });
    const backgroundLayer = new Konva.Layer();
    backgroundLayer.add(background);
    stage.add(backgroundLayer);
    backgroundLayer.moveToBottom();
    if (legendHeight) {
      const top = bounds.y + bounds.height + pad;
      extras.add(new Konva.Text({ x: area.x + pad, y: top, text: t("diagram:legend"), fontSize: 14, fontStyle: "bold", fill: "#111827" }));
      usedTypes.forEach((type, index) => {
        const config = CONNECTION_TYPES[type];
        const x = area.x + pad + (index % 3) * 170;
        const y = top + 28 + Math.floor(index / 3) * 24;
        extras.add(new Konva.Line({ points: [x, y + 7, x + 40, y + 7], stroke: config.color, strokeWidth: config.width, dash: config.dash }));
        extras.add(new Konva.Text({ x: x + 50, y, text: t(config.labelKey), fontSize: 13, fill: "#111827" }));
      });
    }
    stage.add(extras);

    const uri = stage.toDataURL({ ...area, pixelRatio: 2 });

    extras.destroy();
    backgroundLayer.destroy();
    hidden.forEach((node) => node.show());
    transformerRef.current?.show();
    stage.position({ x: saved.x, y: saved.y });
    stage.scale({ x: saved.scale, y: saved.scale });
    stage.batchDraw();

    const link = document.createElement("a");
    link.download = `schemat_logiczny_projekt_${id}.png`;
    link.href = uri;
    link.click();
  };

  // ---------- rysowanie ----------
  const findings = useMemo(() => checkTopology(topology, { vlans, subnets }), [topology, vlans, subnets]);

  const selectTarget = (target) => {
    setSelectTool();
    select(target.part, target.key);
    const item = (topology[target.part] ?? []).find((it) => itemKey(target.part, it) === target.key);
    if (target.part === "devices" && item) centerOn(item.x + HALF, item.y + HALF);
    if (target.part === "connections" && item) {
      const a = devices.find((d) => d.id === item.fromId);
      const b = devices.find((d) => d.id === item.toId);
      if (a && b) centerOn((a.x + b.x) / 2 + HALF, (a.y + b.y) / 2 + HALF);
    }
  };

  const devicePos = new Map(devices.map((d) => [d.id, offset("devices", d)]));
  const pairIndex = new Map();
  const renderedLinks = connections.map((conn) => {
    const a = devicePos.get(conn.fromId);
    const b = devicePos.get(conn.toId);
    if (!a || !b) return null;
    const pair = [conn.fromId, conn.toId].sort().join("-");
    const total = connections.filter((c) => [c.fromId, c.toId].sort().join("-") === pair).length;
    const index = pairIndex.get(pair) ?? 0;
    pairIndex.set(pair, index + 1);
    const x1 = a.x + HALF;
    const y1 = a.y + HALF;
    const x2 = b.x + HALF;
    const y2 = b.y + HALF;
    const length = Math.hypot(x2 - x1, y2 - y1) || 1;
    const shift = 12 * (index - (total - 1) / 2);
    const ox = ((y2 - y1) / length) * shift;
    const oy = (-(x2 - x1) / length) * shift;
    const style = CONNECTION_TYPES[conn.type] ?? { color: "#94a3b8", width: 2 };
    const selected = isSelected("connections", conn._key);
    const at = (k) => ({ x: x1 + ox + (x2 - x1) * k, y: y1 + oy + (y2 - y1) * k });
    // podpisy portów poza ikonami urządzeń
    const portK = Math.min(0.4, (HALF + 22) / length);
    return (
      <Fragment key={conn._key ?? `${conn.fromId}-${conn.toId}-${index}`}>
        {selected && (
          <Line name="ui" points={[x1 + ox, y1 + oy, x2 + ox, y2 + oy]} stroke={ACCENT} strokeWidth={style.width + 8}
            opacity={0.35} lineCap="round" listening={false} />
        )}
        <Line
          points={[x1 + ox, y1 + oy, x2 + ox, y2 + oy]}
          stroke={style.color}
          strokeWidth={style.width}
          dash={style.dash}
          hitStrokeWidth={16}
          onMouseDown={onItemDown("connections", conn)}
          onTap={onItemDown("connections", conn)}
        />
        {conn.from_port && <TagText {...at(portK)} text={conn.from_port} />}
        {conn.to_port && <TagText {...at(1 - portK)} text={conn.to_port} />}
        {conn.label && <TagText {...at(0.5)} text={conn.label} color={style.color} size={12} />}
      </Fragment>
    );
  });

  const linkSourcePos = linkFrom !== null ? devicePos.get(linkFrom) : null;
  const cursorClass = tool === "zone" ? "tool-zone" : tool === "connect" ? "tool-connect" : shiftDown ? "tool-box" : "";

  return (
    <PageLayout backTo={`/project/${id}`} info={["diagram:info_p1", "diagram:info_p2"]}>
      <main className="main-content wide diagram-editor">
        <aside className="card editor-panel">
          <h4 className="section-label">{t("diagram:device_header")}</h4>
          <p className="panel-hint muted">{t("diagram:palette_hint")}</p>
          <div className="palette">
            {Object.entries(DEVICE_TYPES).map(([type, config]) => (
              <button
                key={type}
                className="palette-item"
                disabled={!canEdit}
                draggable={canEdit}
                onDragStart={(e) => e.dataTransfer.setData("application/x-device-type", type)}
                onClick={() => addDevice(type)}
                title={deviceTypeName(type, t)}
              >
                <span className="icon-tile"><img src={config.image} alt="" /></span>
                <span>{deviceTypeName(type, t)}</span>
              </button>
            ))}
          </div>

          <h4 className="section-label">{t("diagram:connection_header")}</h4>
          <p className={`conn-mode ${tool === "connect" ? "on" : ""}`}>
            {tool !== "connect"
              ? t("diagram:connect_hint")
              : linkFrom === null
                ? t("diagram:connect_first")
                : t("diagram:connect_second")}
          </p>
          <div className="palette">
            {Object.entries(CONNECTION_TYPES).map(([type, config]) => (
              <button key={type} disabled={!canEdit} onClick={() => chooseLinkType(type)}
                className={`palette-item ${tool === "connect" && linkType === type ? "active" : ""}`}>
                <span className="icon-tile"><img src={config.icon} alt="" /></span>
                <span>{t(config.labelKey)}</span>
              </button>
            ))}
          </div>
        </aside>

        <section className="card diagram-card">
          <div className="diagram-toolbar">
            <div className="toolbar-group">
              <button className={`btn-sm ${tool === "select" ? "active-tool" : "btn-ghost"}`} onClick={setSelectTool}>
                {t("diagram:tool_select")}
              </button>
              <button className={`btn-sm ${tool === "zone" ? "active-tool" : "btn-ghost"}`} disabled={!canEdit}
                onClick={() => { setSelectTool(); setTool(tool === "zone" ? "select" : "zone"); clearSelection(); }}>
                {t("diagram:tool_zone")}
              </button>
              <button className="btn-sm btn-ghost" disabled={!canEdit} onClick={addNote}>{t("diagram:btn_note")}</button>
              <span className="toolbar-sep" />
              <button className="btn-sm btn-ghost btn-icon" disabled={!canEdit || undoRef.current.length === 0}
                onClick={undo} title={t("diagram:undo")} aria-label={t("diagram:undo")}>↶</button>
              <button className="btn-sm btn-ghost btn-icon" disabled={!canEdit || redoRef.current.length === 0}
                onClick={redo} title={t("diagram:redo")} aria-label={t("diagram:redo")}>↷</button>
              <label className="check snap-toggle">
                <input type="checkbox" checked={snapOn} onChange={(e) => setSnapOn(e.target.checked)} />
                {t("diagram:snap")}
              </label>
            </div>
            <div className="toolbar-group">
              <button className="btn-sm btn-ghost btn-icon" onClick={() => zoomAt(1 / 1.2)} aria-label={t("diagram:zoom_out")}>−</button>
              <span className="zoom-level">{Math.round(viewState.scale * 100)}%</span>
              <button className="btn-sm btn-ghost btn-icon" onClick={() => zoomAt(1.2)} aria-label={t("diagram:zoom_in")}>+</button>
              <button className="btn-sm btn-ghost" onClick={fitView}>{t("diagram:fit")}</button>
              <span className="toolbar-sep" />
              <label className="check snap-toggle">
                <input type="checkbox" checked={withLegend} onChange={(e) => setWithLegend(e.target.checked)} />
                {t("diagram:with_legend")}
              </label>
              <button className="btn-sm" onClick={exportPng}>⤓ PNG</button>
              {canEdit && <button className="btn-sm btn-ghost danger-text" onClick={clearAll}>{t("diagram:clear_all")}</button>}
            </div>
          </div>

          <div
            ref={wrapRef}
            className={`diagram-canvas ${cursorClass}`}
            style={{
              backgroundSize: `${GRID * viewState.scale}px ${GRID * viewState.scale}px`,
              backgroundPosition: `${viewState.x}px ${viewState.y}px`,
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDrop}
          >
            <Stage
              ref={stageRef}
              width={size.width}
              height={size.height}
              x={viewState.x}
              y={viewState.y}
              scaleX={viewState.scale}
              scaleY={viewState.scale}
              draggable={tool !== "zone" && !shiftDown && !box}
              onClick={onStageClick}
              onTap={onStageClick}
              onDragMove={onStageDrag}
              onDragEnd={onStageDrag}
              onWheel={onWheel}
              onMouseDown={onStageMouseDown}
              onTouchStart={onStageMouseDown}
              onMouseMove={onStageMouseMove}
              onMouseUp={onStageMouseUp}
              onTouchEnd={onStageMouseUp}
            >
              <Layer>
                {zones.map((zone) => {
                  const pos = offset("zones", zone);
                  return (
                    <Fragment key={zone._key ?? `${zone.x}-${zone.y}`}>
                      <Rect
                        ref={(node) => (node ? zoneRefs.current.set(zone._key, node) : zoneRefs.current.delete(zone._key))}
                        x={pos.x}
                        y={pos.y}
                        width={zone.width}
                        height={zone.height}
                        fill={zone.fill || "rgba(37,99,235,0.08)"}
                        stroke={zone.stroke || "#2563eb"}
                        strokeWidth={isSelected("zones", zone._key) ? 3 : 2}
                        dash={isSelected("zones", zone._key) ? [8, 4] : undefined}
                        cornerRadius={6}
                        {...itemProps("zones", zone)}
                        onMouseDown={onItemDown("zones", zone)}
                        onTap={onItemDown("zones", zone)}
                        onTransformEnd={onZoneTransformEnd(zone)}
                      />
                      <Text x={pos.x + 8} y={pos.y + 8} width={Math.max(20, zone.width - 16)} text={zone.name}
                        fontSize={14} fontStyle="bold" fill={zone.stroke || "#2563eb"} listening={false} wrap="word" />
                    </Fragment>
                  );
                })}
              </Layer>

              <Layer>{renderedLinks}</Layer>

              <Layer>
                {devices.map((device) => {
                  const pos = offset("devices", device);
                  return (
                    <DeviceNode
                      key={device.id}
                      device={device}
                      x={pos.x}
                      y={pos.y}
                      selected={isSelected("devices", device.id)}
                      linkSource={linkFrom === device.id}
                      {...itemProps("devices", device)}
                      onSelect={onItemDown("devices", device)}
                      onDblClick={() => {
                        if (tool !== "select") return;
                        select("devices", device.id);
                        setFocusName((n) => n + 1);
                      }}
                    />
                  );
                })}
                {notes.map((note) => {
                  const pos = offset("notes", note);
                  const selected = isSelected("notes", note.id);
                  return (
                    <Label key={note.id} x={pos.x} y={pos.y} {...itemProps("notes", note)}
                      onMouseDown={onItemDown("notes", note)} onTap={onItemDown("notes", note)}>
                      <Tag stroke={selected ? ACCENT : undefined} dash={[5, 3]} strokeWidth={selected ? 1.5 : 0}
                        fill="rgba(255,255,255,0.01)" cornerRadius={4} />
                      <Text text={note.text} fontSize={note.fontSize ?? 16} fill={note.fill ?? "#111827"} padding={4} />
                    </Label>
                  );
                })}
              </Layer>

              <Layer>
                {linkSourcePos && pointer && (
                  <Line name="ui" points={[linkSourcePos.x + HALF, linkSourcePos.y + HALF, pointer.x, pointer.y]}
                    stroke={CONNECTION_TYPES[linkType]?.color ?? ACCENT} strokeWidth={2} dash={[6, 4]} listening={false} />
                )}
                {zoneDraft && (
                  <Rect name="ui" x={Math.min(zoneDraft.x0, zoneDraft.x1)} y={Math.min(zoneDraft.y0, zoneDraft.y1)}
                    width={Math.abs(zoneDraft.x1 - zoneDraft.x0)} height={Math.abs(zoneDraft.y1 - zoneDraft.y0)}
                    stroke={ZONE_COLORS[zones.length % ZONE_COLORS.length]} strokeWidth={2} dash={[6, 4]} listening={false} />
                )}
                {box && (
                  <Rect name="ui" x={Math.min(box.x0, box.x1)} y={Math.min(box.y0, box.y1)}
                    width={Math.abs(box.x1 - box.x0)} height={Math.abs(box.y1 - box.y0)}
                    stroke={ACCENT} strokeWidth={1} dash={[4, 3]} fill="rgba(14,165,233,0.08)" listening={false} />
                )}
                <Transformer ref={transformerRef} rotateEnabled={false} keepRatio={false} ignoreStroke
                  anchorSize={9} borderStroke={ACCENT} anchorStroke={ACCENT}
                  boundBoxFunc={(oldBox, newBox) => (newBox.width < 40 || newBox.height < 40 ? oldBox : newBox)} />
              </Layer>
            </Stage>
          </div>
          <div className="diagram-footer">
            <span className="muted">{t("diagram:footer_hint")}</span>
            <LiveNote lastChange={lastChange} canEdit={canEdit} />
          </div>
        </section>

        <aside className="card editor-panel props-panel">
          <PropertiesPanel
            topology={topology}
            selected={single}
            count={count}
            canEdit={canEdit}
            update={updateItem}
            onDelete={deleteSelection}
            onDuplicate={duplicate}
            onSelect={selectTarget}
            findings={findings}
            vlans={vlans}
            subnets={subnets}
            models={models}
            focusName={focusName}
          />
        </aside>
      </main>
    </PageLayout>
  );
};

export default Diagram;

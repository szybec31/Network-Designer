import { Fragment, useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import useImage from "use-image";
import { Stage, Layer, Image as KonvaImage, Text, Line, Rect } from "react-konva";
import PageLayout from "../Layout/PageLayout";
import EditModal from "./EditModal.jsx";
import { API_URL } from "../../api/client";
import LiveNote from "../../live/LiveNote";
import { useLiveDocument } from "../../live/ProjectLive";
import { newKey } from "../../live/ops";
import "./Diagram.css";
import { notify } from "../../ui/notify";

// Unikalny identyfikator elementu schematu – dwie osoby dodające urządzenie w tej samej chwili
// nie mogą dostać tego samego id (na nim opierają się połączenia).
const uniqueId = () => Date.now() * 100 + Math.floor(Math.random() * 100);

const Device = ({ id, x, y, name, img, draggable, onDragMove, onDoubleClick, onClick }) => {
    const [image] = useImage(img);
    return(
    <>
    <KonvaImage
      x={x}
      y={y}
      width={64}
      height={64}
      image={image}
      draggable={draggable}
      onClick={onClick}
      onDragMove={onDragMove}
      dragBoundFunc={(pos) => {
        const maxX = 1000 - 64;
        const maxY = 1000 - 84;
        return {
          x: Math.max(0, Math.min(pos.x, maxX)),
          y: Math.max(0, Math.min(pos.y, maxY)),
        };
      }}
    />
      <Text
        x={x}
        y={y + 68}
        text={name}
        fontSize={14}
        width={64}
        height={40}
        align="center"
        wrap="none"
        onDblClick={() => onDoubleClick && onDoubleClick()}
      />
  </>
);
};

const Diagram = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const stageRef = useRef(null);

  // Schemat edytowany na żywo: {devices, connections, zones, notes} – zmiany zapisują się automatycznie.
  const { data: topology, setData: setTopology, canEdit, lastChange } = useLiveDocument("topology");
  const devices = topology?.devices ?? [];
  const connections = topology?.connections ?? [];
  const zones = topology?.zones ?? [];
  const notes = topology?.notes ?? [];
  // settery części schematu o tej samej postaci co setState (wartość albo funkcja)
  const setPart = useCallback(
    (part) => (next) =>
      setTopology((prev) => {
        const current = prev?.[part] ?? [];
        return { ...prev, [part]: typeof next === "function" ? next(current) : next };
      }),
    [setTopology]
  );
  const setDevices = setPart("devices");
  const setConnections = setPart("connections");
  const setZones = setPart("zones");
  const setNotes = setPart("notes");
  // podgląd rysowanej strefy wymaga odświeżania przy ruchu myszy
  const [, rerender] = useReducer((x) => x + 1, 0);

const DEVICE_TYPES = {
  Router: { name: 'Router', image: "/icons/ruter.png" },
  Switch: { name: 'Switch L2', image: "/icons/switchL2.png" },
  Switch3: { name: 'Switch L3', image: "/icons/switchL3.png" },
  Firewall: { name: t('diagram:firewall'), image: "/icons/firewall.png" },
  PC: { name: 'PC', image: "/icons/pc.png" },
  Laptop: { name: 'Laptop', image: "/icons/laptop.png" },
  AP: { name: 'AP', image: "/icons/AP.png" },
  ASA: { name: 'ASA', image: "/icons/asa.png" },
  IPS: { name: 'IPS/IDS', image: "/icons/ips.png" },
  Server: { name: t('diagram:server'), image: "/icons/serwer.png" },
  Printer: { name: t('diagram:printer'), image: "/icons/printer.png" },
  VoIP: { name: 'VoIP', image: "/icons/voip.png" },
  Cloud: { name: 'Cloud', image: "/icons/internet.png" },
  CameraIP: { name: t('diagram:camera'), image: "/icons/camera.png" },
  MobilePhone: { name: t('diagram:phone'), image: "/icons/mobilephone.png" },
  Modem: { name: 'Modem', image: "/icons/modem.png" },
};

  const [linkType, setLinkType] = useState(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState(null);
  const CONNECTION_TYPES = {
      copper: {
        label: t('diagram:twisted'),
        icon: "/icons/copper.png",
        style: { color: "black", width: 3 }
      },
      fiber: {
        label: t('diagram:fiber'),
        icon: "/icons/fiber.png",
        style: { color: "gold", width: 3 }
      },
      vpn: {
        label: t('diagram:vpn'),
        icon: "/icons/vpn.png",
        style: { color: "blue", width: 5 }
      },
      wifi: {
        label: t('diagram:wifi'),
        icon: "/icons/wifi.png",
        style: { color: "black", width: 3, dash: [10, 5] }
      },
      bluetooth: {
        label: t('diagram:blue'),
        icon: "/icons/bluetooth.png",
        style: { color: "#2700FF", width: 3, dash: [10, 5] }
      },
      console: {
        label: t('diagram:console'),
        icon: "/icons/console.png",
        style: { color: "#0FF9FF", width: 3 }
      },
      serial: {
        label: t('diagram:serial'),
        icon: "/icons/serial.png",
        style: { color: "#ED1C24", width: 3 }
      },
      usb: {
        label: t('diagram:usb'),
        icon: "/icons/usb.png",
        style: { color: "#882091", width: 3 }
      }
    };


  const [zoneDrawing, setZoneDrawing] = useState(false);
  const [zoneStart, setZoneStart] = useState(null); // {x, y}
  const [zoneStroke, setZoneStroke] = useState("#0000ff");

const hexToRgba = (hex, alpha = 0.3) => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const [deleteMode, setDeleteMode] = useState(false);

const [editingItem, setEditingItem] = useState(null);




const getLinkIndex = (fromId, toId, connections, currentIndex) => {
  const relatedLinks = connections
    .map((c, idx) => ({ c, idx }))
    .filter(({ c }) => c.fromId === fromId && c.toId === toId);

  const index = relatedLinks.findIndex(({ idx }) => idx === currentIndex);
  return index;
};

const getLinkCount = (id1, id2, connections) =>
  connections.filter(c =>
    (c.fromId === id1 && c.toId === id2) ||
    (c.fromId === id2 && c.toId === id1)
  ).length;

const handleDeviceClick = (clickedId) => {
  if (!linkType) return;

  if (selectedDeviceId === null) {
    setSelectedDeviceId(clickedId);
  } else if (selectedDeviceId !== clickedId) {
    const fromId = selectedDeviceId;
    const toId = clickedId;

    if (getLinkCount(fromId, toId, connections) >= 3) {
      notify.warning(t("diagram:max_links"));
      return;
    }

    setConnections(prev => [
      ...prev,
      { _key: newKey(), fromId, toId, type: linkType }
    ]);

    setSelectedDeviceId(null);
  }

};
    useEffect(() => {
        const handleMove = () => {
        if (zoneDrawing && zoneStart) {
          rerender();
        }
        };

        window.addEventListener("mousemove", handleMove);
        return () => window.removeEventListener("mousemove", handleMove);
    }, [zoneDrawing, zoneStart]);


      const handleDragMove = (id, e) => {
        setDevices((prev) =>
          prev.map((d) =>
            d.id === id ? { ...d, x: e.target.x(), y: e.target.y() } : d
          )
        );
      };

    const addDevice = (type) => {
      const newId = uniqueId();
      const config = DEVICE_TYPES[type];
      if (!config) return;

      const newDevice = {
        id: newId,
        x: 500,
        y: 500,
        name: config.name,
        img: config.image
      };
      setDevices(prev => [...prev, newDevice]);
    };


/* Funkcje akcji - projektu */

/* Pobierz obraz - wszystkie warstwy */
  const handleDownload = () => {
    const uri = stageRef.current.toDataURL({ pixelRatio: 2 });
    const link = document.createElement('a');
    link.download = 'Diagram.png';
    link.href = uri;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleDownloadLegend = () => {
  const link = document.createElement("a");
  link.href = `${API_URL}/api/legend/`;
  link.download = "legend.png";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
/* Wyczyść projekt - poza tłem i rozmiarami */
const handleClear = () => {
    setTopology((prev) => ({ ...prev, devices: [], connections: [], zones: [], notes: [] }));
    setEditingItem(null);
};

    return(
        <PageLayout backTo={`/project/${id}`} info={["diagram:info_p1"]}>

            <main className="main-content wide diagram-editor">
                <aside className="card editor-panel">
                  <h4 className="section-label">{t("diagram:device_header")}</h4>
                  <div className="palette">
                    {Object.entries(DEVICE_TYPES).map(([type, { name, image }]) => (
                      <button key={type} className="palette-item" disabled={!canEdit} onClick={() => addDevice(type)}>
                        {image && (
                          <span className="icon-tile">
                            <img src={image} alt="" />
                          </span>
                        )}
                        <span>{name}</span>
                      </button>
                    ))}
                  </div>
                </aside>

                <div className={`container-canvas ${zoneDrawing ? "drawing" : ""} ${deleteMode ? "deleting" : ""}`}>

                {/* Modal edycji (urządzenie / strefa / notatka) */}
                <EditModal
                  item={editingItem}
                  onSave={(item, newValue) => {
                    // delegujemy do funkcji poniżej (możesz też wyciągnąć do osobnej funkcji)
                    if (!item) return;
                    if (item.type === "device") {
                      setDevices(prev => prev.map(d => d.id === item.id ? { ...d, name: newValue } : d));
                    } else if (item.type === "zone") {
                      setZones(prev => prev.map((z, i) => i === item.index ? { ...z, name: newValue } : z));
                    } else if (item.type === "note") {
                      setNotes(prev => prev.map(n => n.id === item.id ? { ...n, text: newValue } : n));
                    }
                    setEditingItem(null);
                  }}
                  onCancel={() => setEditingItem(null)}
                />


                <Stage ref={stageRef} width={1000} height={1000}
                  onMouseDown={(e) => {
                    if (!zoneDrawing || !canEdit) return;
                    const pos = e.target.getStage().getPointerPosition();
                    setZoneStart(pos);
                  }}
                  onMouseUp={(e) => {
                    if (!zoneDrawing || !zoneStart) return;
                    const end = e.target.getStage().getPointerPosition();
                    const newZone = {
                      x: Math.min(zoneStart.x, end.x),
                      y: Math.min(zoneStart.y, end.y),
                      width: Math.abs(zoneStart.x - end.x),
                      height: Math.abs(zoneStart.y - end.y),
                      _key: newKey(),
                      name: `${t("diagram:zone")} ${zones.length + 1}`,
                      fill: hexToRgba(zoneStroke, 0.1),
                      stroke: zoneStroke,
                    };
                    setZones((prev) => [...prev, newZone]);
                    setZoneStart(null);
                  }}
                  >

                      <Layer>
                        <Rect x={0} y={0} width={1000} height={1000} fill="white" />
                        {zones.map((zone, i) => (
                        <Fragment key={zone._key ?? i}>
                          <Rect
                            x={zone.x}
                            y={zone.y}
                            width={zone.width}
                            height={zone.height}
                            fill={zone.fill || "rgba(0,128,255,0.1)"}
                            stroke={zone.stroke || "blue"}
                            strokeWidth={2}
                            cornerRadius={4}
                            onClick={() => {
                                if (deleteMode) {
                                setZones((prev) => prev.filter((_, index2) => index2 !== i));
                                }
                            }}
                            onDblClick={() => canEdit && setEditingItem({ type: "zone", index: i, name: zone.name })}
                          />
                          <Text
                            x={zone.x + 5}
                            y={zone.y + 5}
                            text={zone.name}
                            width={zone.width - 10}
                            wrap="word"
                            fontSize={14}
                            fill={zone.stroke}
                          />
                        </Fragment>
                        ))}
                        {zoneDrawing && zoneStart && (
                        <Rect
                            x={Math.min(zoneStart.x, stageRef.current.getPointerPosition()?.x || zoneStart.x)}
                            y={Math.min(zoneStart.y, stageRef.current.getPointerPosition()?.y || zoneStart.y)}
                            width={Math.abs((stageRef.current.getPointerPosition()?.x || zoneStart.x) - zoneStart.x)}
                            height={Math.abs((stageRef.current.getPointerPosition()?.y || zoneStart.y) - zoneStart.y)}
                            stroke="blue"
                            dash={[4, 4]}
                            strokeWidth={2}
                        />
                        )}
                        </Layer>

                      <Layer>
                            {connections.map((conn, i) => {
                              const from = devices.find(d => d.id === conn.fromId);
                              const to = devices.find(d => d.id === conn.toId);
                              if (!from || !to) return null;
                              const totalLinks = getLinkCount(from.id, to.id, connections);

                                 const { style } = CONNECTION_TYPES[conn.type] || { style: { color: "gray", width: 1 } };
                                 const linkIndex = getLinkIndex(from.id, to.id, connections, i);
                                 const offset = 10 * (linkIndex - (totalLinks - 1) / 2);
                                 const dx = to.x - from.x;
                                 const dy = to.y - from.y;
                                 const length = Math.sqrt(dx * dx + dy * dy);

                                 // Wektor prostopadły (unit vector)
                                 const offsetX = (dy / length) * offset;
                                 const offsetY = (-dx / length) * offset;

                              return (
                                <Line
                                  key={conn._key ?? i}
                                  points={[
                                      from.x + 32 + offsetX,
                                      from.y + 32 + offsetY,
                                      to.x + 32 + offsetX,
                                      to.y + 32 + offsetY,]}
                                  stroke={style.color}
                                  strokeWidth={style.width}
                                  dash={style.dash}
                                  onClick={() => {
                                    if (deleteMode) {
                                      setConnections((prev) => prev.filter((_, index2) => index2 !== i));
                                    }
                                  }}
                                />
                              );
                            })}
                      </Layer>

                        {/* Notatki */}
                      <Layer>
                          {notes.map(note => (
                            <Text
                              key={note.id}
                              x={note.x}
                              y={note.y}
                              text={note.text}
                              fontSize={note.fontSize}
                              fill={note.fill}
                              draggable={canEdit}
                              dragBoundFunc={(pos) => {
                                const textWidth = note.text.length * (note.fontSize / 2); // uproszczone oszacowanie szerokości
                                const textHeight = note.fontSize + 6; // wysokość linii

                                const maxX = 1000 - textWidth;
                                const maxY = 1000 - textHeight;

                                return {
                                  x: Math.max(0, Math.min(pos.x, maxX)),
                                  y: Math.max(0, Math.min(pos.y, maxY)),
                                };
                              }}
                              onDragEnd={e => {
                                setNotes(prev =>
                                  prev.map(n =>
                                    n.id === note.id
                                      ? { ...n, x: e.target.x(), y: e.target.y() }
                                      : n
                                  )
                                );
                              }}
                              onDblClick={() => canEdit && setEditingItem({ type: "note", id: note.id, text: note.text })}
                              onClick={() => {
                                if (deleteMode) {
                                  setNotes(prev => prev.filter(n => n.id !== note.id));
                                }
                              }}
                            />
                          ))}

                      </Layer>


                      <Layer>
                        {/* Urządzenia */}
                        {devices.map((d) =>
                          d.img ? (
                            <Device
                              key={d.id}
                              id={d.id}
                              x={d.x}
                              y={d.y}
                              name={d.name}
                              img={d.img}
                              draggable={canEdit}
                              onDragMove={(e) => handleDragMove(d.id, e)}
                              onDoubleClick={() => canEdit && setEditingItem({ type: "device", id: d.id, name: d.name })}
                              onClick={() => {
                                if (deleteMode) {
                                      setDevices((prev) => prev.filter((dev) => dev.id !== d.id));
                                      setConnections((prev) =>
                                        prev.filter((c) => c.fromId !== d.id && c.toId !== d.id)
                                      );
                                  } else {

                                  handleDeviceClick(d.id);}
                              }}
                            />
                          ) : null
                        )}
                      </Layer>
                </Stage>

                </div>

                <aside className="card editor-panel">
                    <LiveNote lastChange={lastChange} canEdit={canEdit} />

                    <h4 className="section-label">{t("diagram:tool_header")}</h4>
                    <div className="tool-list">
                        <button
                          className="tool-btn"
                          disabled={!canEdit}
                          onClick={() => {
                            const newNote = {
                              id: uniqueId(),
                              x: 200,
                              y: 200,
                              text: t("diagram:note_placeholeder"),
                              fontSize: 16,
                              fill: "black"
                            };
                            setNotes(prev => [...prev, newNote]);
                          }}
                        >
                          {t("diagram:btn_note")}
                        </button>
                        <button className="tool-btn" onClick={handleDownload}>{t("diagram:btn_diagram")}</button>
                        <button className="tool-btn" onClick={handleDownloadLegend}>{t("diagram:btn_legend")}</button>
                        <button
                          className={`tool-btn ${deleteMode ? "active danger" : ""}`}
                          disabled={!canEdit}
                          onClick={() => setDeleteMode(!deleteMode)}
                        >
                            {deleteMode ? t("diagram:del_off_mode") : t("diagram:del_on_mode")}
                        </button>
                        <button className="tool-btn danger" disabled={!canEdit} onClick={handleClear}>{t("diagram:clear_all")}</button>
                    </div>

                    <h4 className="section-label">{t("diagram:zone_header")}</h4>
                    <div className="tool-row">
                        <button
                          onClick={() => setZoneDrawing(!zoneDrawing)}
                          disabled={!canEdit}
                          className={`tool-btn ${zoneDrawing ? "active" : ""}`}
                        >
                          {zoneDrawing ? t("diagram:btn_off_mode_zone") : t("diagram:btn_on_mode_zone")}
                        </button>

                        <input
                          type="color"
                          title={t("diagram:zone_header")}
                          value={zoneStroke}
                          onChange={(e) => setZoneStroke(e.target.value)}
                        />
                      </div>

                    <h4 className="section-label">{t("diagram:connection_header")}</h4>
                    <p className="conn-mode">
                      {t("diagram:label_conn_mode")}{" "}
                      <strong className={linkType ? "on" : ""}>
                        {linkType ? CONNECTION_TYPES[linkType].label : t("diagram:inactive")}
                      </strong>
                    </p>

                    <div className="palette">
                      {Object.entries(CONNECTION_TYPES).map(([type, { label, icon }]) => (
                        <button
                          key={type}
                          className={`palette-item ${linkType === type ? "active" : ""}`}
                          disabled={!canEdit}
                          onClick={() => {
                            setLinkType(linkType === type ? null : type);
                            setSelectedDeviceId(null);
                          }}
                        >
                          <span className="icon-tile">
                            <img src={icon} alt="" />
                          </span>
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                </aside>
            </main>
        </PageLayout>

    )}
export default Diagram;
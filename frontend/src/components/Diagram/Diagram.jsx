import React, {useEffect, useState} from 'react';
import { useNavigate } from 'react-router-dom';
import { useParams } from 'react-router-dom';
import useImage from 'use-image';
import { useRef } from 'react';
import { Stage, Layer, Image as KonvaImage, Text, Line, Rect } from "react-konva";
import InfoBox from '../InfoBox';
import '../style.css';
import './Diagram.css';
import EditModal from "./EditModal.jsx"
import { handleApiError } from '../handleApiError'

const Device = ({ id, x, y, name, img, onDragMove, onDoubleClick, onClick  }) => {
    const [image] = useImage(img);
    return(
    <>
    <KonvaImage
      x={x}
      y={y}
      width={64}
      height={64}
      image={image}
      draggable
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
        align="center"
        onDblClick={() => onDoubleClick && onDoubleClick()}
      />
  </>
);
};

const Diagram = () => {
  const token = localStorage.getItem("access");
  const navigate = useNavigate();
  const { id } = useParams();
  const [error, setError] = useState(null);
  const makeNav = (path) => () => navigate(path);
  const makeNavProject = () => () => navigate(`/project/${id}/`);
  const stageRef = useRef(null);

const DEVICE_TYPES = {
  Router: { name: 'Router', image: "/static/icons/ruter.png" },
  Switch: { name: 'Switch L2', image: "/static/icons/switchL2.png" },
  Switch3: { name: 'Switch L3', image: "/static/icons/switchL3.png" },
  Firewall: { name: 'Zapora Ogniowa', image: "/static/icons/firewall.png" },
  PC: { name: 'PC', image: "/static/icons/pc.png" },
  Laptop: { name: 'Laptop', image: "/static/icons/laptop.png" },
  AP: { name: 'AP', image: "/static/icons/AP.png" },
  ASA: { name: 'ASA', image: "/static/icons/asa.png" },
  IPS: { name: 'IPS/IDS', image: "/static/icons/ips.png" },
  Server: { name: 'Serwer', image: "/static/icons/serwer.png" },
  Printer: { name: 'Drukarka', image: "/static/icons/printer.png" },
  VoIP: { name: 'VoIP', image: "/static/icons/voip.png" },
  Cloud: { name: 'Chmura', image: "/static/icons/internet.png" },
  CameraIP: { name: 'Kamera IP', image: "/static/icons/camera.png" },
  MobilePhone: { name: 'Mobile Phone', image: "/static/icons/mobilephone.png" },
  Modem: { name: 'Modem', image: "/static/icons/modem.png" },
};



  const [devices, setDevices] = useState([]);
  const [deviceTypes, setDeviceTypes] = useState({});



  const [linkType, setLinkType] = useState(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState(null);
  const [connections, setConnections] = useState([]);
  const CONNECTION_TYPES = {
      copper: {
        label: "Kabel Skrętka",
        icon: "/static/icons/copper.png",
        style: { color: "black", width: 3 }
      },
      fiber: {
        label: "Kabel Światłowód",
        icon: "/static/icons/fiber.png",
        style: { color: "gold", width: 3 }
      },
      vpn: {
        label: "Tunel VPN",
        icon: "/static/icons/vpn.png",
        style: { color: "blue", width: 5 }
      },
      wifi: {
        label: "Połączenie Wi-Fi",
        icon: "/static/icons/wifi.png",
        style: { color: "black", width: 3, dash: [10, 5] }
      },
      bluetooth: {
        label: "Połączenie Bluetooth",
        icon: "/static/icons/bluetooth.png",
        style: { color: "#2700FF", width: 3, dash: [10, 5] }
      },
      console: {
        label: "Kabel Konsolowy",
        icon: "/static/icons/console.png",
        style: { color: "#0FF9FF", width: 3 }
      },
      serial: {
        label: "Serial DCE/DTE",
        icon: "/static/icons/serial.png",
        style: { color: "#ED1C24", width: 3 }
      },
      usb: {
        label: "Kabel USB",
        icon: "/static/icons/usb.png",
        style: { color: "#882091", width: 3 }
      }
    };


  const [zoneDrawing, setZoneDrawing] = useState(false);
  const [zoneStart, setZoneStart] = useState(null); // {x, y}
  const [zones, setZones] = useState([]);
  const [zoneStroke, setZoneStroke] = useState("#0000ff");

const hexToRgba = (hex, alpha = 0.3) => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const [deleteMode, setDeleteMode] = useState(false);

const [notes, setNotes] = useState([]);
const [editingItem, setEditingItem] = useState(null);




useEffect(() => {
  const fetchDiagram = async () => {
    try {
      const res = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/topology/`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      const handled = await handleApiError(res, navigate);
      if (handled) return;
      if (!res.ok) throw new Error("Nie udało się pobrać danych");
      const data = await res.json();

      setDevices(data.devices || []);
      setConnections(data.connections || []);
      setZones(data.zones || []);
      setNotes(data.notes || []);
    } catch (err) {
      setError(err.message);
    }
  };

  fetchDiagram();
}, [id, token]);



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
      alert("Nie można dodać więcej niż 3 połączenia między tymi urządzeniami.");
      return;
    }

    setConnections(prev => [
      ...prev,
      { fromId, toId, type: linkType }
    ]);

    setSelectedDeviceId(null);
  }

};
    useEffect(() => {
        const handleMove = () => {
        if (zoneDrawing && zoneStart) {
          // wymuś re-render przez ustawienie jakiegoś stanu
          setZones(z => [...z]); // pseudo-trigger, może być osobny stan np. zonePreview
        }
        };

        window.addEventListener("mousemove", handleMove);
        return () => window.removeEventListener("mousemove", handleMove);
    }, [zoneDrawing, zoneStart]);

    useEffect(() => {
      setDeviceTypes(DEVICE_TYPES); // just use static paths
    }, []);

      const handleDragMove = (id, e) => {
        setDevices((prev) =>
          prev.map((d) =>
            d.id === id ? { ...d, x: e.target.x(), y: e.target.y() } : d
          )
        );
      };

    const addDevice = (type) => {
      const newId = devices.length ? Math.max(...devices.map(d => d.id)) + 1 : 1;
      const config = deviceTypes[type];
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
  link.href = `https://network-designer.szybec31.pl/api/legend/`; // Twój endpoint
  link.download = "legend.png"; // nazwa pliku do pobrania
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
/* Wyczyść projekt - poza tłem i rozmiarami */
const handleClear = () => {
    setDevices([]);
    setConnections([]);
    setZones([]);
    setNotes([]);
    setEditingItem(null);
};
const saveDiagram = async () => {
  const diagramData = {
    devices,
    connections,
    zones,
    notes
  };

  try {
    const response = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/topology/`, {
      method: "POST",
      headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(diagramData)
    });

    if (response.ok) {
      alert("Schemat zapisany!");
      console.log("diagramData:", diagramData);
    } else {
      alert("Błąd zapisu schematu.");
    }
  } catch (error) {
    console.error("Błąd sieci:", error);
  }
};

    return(
        <div className="page">
            <header className="header">
                <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
                <button onClick={makeNavProject()} >Powrót</button>
            </header>
            <InfoBox>
                Twórz graficzną reprezentację swojej sieci komputerowej za pomocą intuicyjnego edytora.
                Przeciągaj i upuszczaj ikony urządzeń, łącz je oraz projektuj topologię sieci dostosowaną do swoich potrzeb.
            </InfoBox>
            <main className="main-content">
                <div className="bar-container">
                    <h3>Urządzenia</h3>
                <div className="container-devices">
                {Object.entries(deviceTypes).map(([type, { name, image }]) => (
                  <button key={type} className="buttons" style={{ height: "95px" }} onClick={() => addDevice(type)}>
                    {image && <img src={image} alt={name} className="device-icon" />}
                    <span>{name}</span>
                  </button>
                ))}

                </div>


                </div>

                <div className="container-canvas">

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
                    if (!zoneDrawing) return;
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
                      name: `Strefa ${zones.length + 1}`,
                      fill: hexToRgba(zoneStroke, 0.1),
                      stroke: zoneStroke,
                    };
                    setZones([...zones, newZone]);
                    setZoneStart(null);
                  }}
                  >

                      <Layer>
                        <Rect x={0} y={0} width={1000} height={1000} fill="white" />
                        {zones.map((zone, i) => (
                        <React.Fragment key={i}>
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
                            onDblClick={() => setEditingItem({ type: "zone", index: i, name: zone.name })}
                          />
                          <Text
                            x={zone.x + 5}
                            y={zone.y + 5}
                            text={zone.name}
                            fontSize={14}
                            fill={zone.stroke}
                          />
                        </React.Fragment>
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
                                  key={i}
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
                              draggable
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
                              onDblClick={() => setEditingItem({ type: "note", id: note.id, text: note.text })}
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
                              onDragMove={(e) => handleDragMove(d.id, e)}
                              onDoubleClick={() => setEditingItem({ type: "device", id: d.id, name: d.name })}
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

                <div className="bar-container">
                    <h3>Narzędzia akcji</h3>
                    <div className="container-devices">
                        <button className="buttons-specials" onClick={saveDiagram}>Zapisz Schemat</button>
                        <button
                          className="buttons-specials"
                          onClick={() => {
                            const newNote = {
                              id: Date.now(),
                              x: 200,
                              y: 200,
                              text: "Nowa notatka",
                              fontSize: 16,
                              fill: "black"
                            };
                            setNotes(prev => [...prev, newNote]);
                          }}
                        >
                          Dodaj notatkę
                        </button>
                        <button className="buttons" onClick={handleDownload}>Pobierz Schemat</button>
                        <button className="buttons" onClick={handleDownloadLegend}>Pobierz Legendę</button>
                        <button className="buttons" onClick={() => setDeleteMode(!deleteMode)}>
                            {deleteMode ? "Wyłącz Tryb Usuwania" : "Włącz Tryb Usuwania"}
                        </button>
                        <button className="buttons" onClick={handleClear}>Wyczyść Wszystko</button>
                    </div>

                    <h3>Rysowanie Strefy</h3>
                    <div className="container-devices">
                        <button
                          onClick={() => setZoneDrawing(!zoneDrawing)}
                          className={`buttons ${zoneDrawing ? "active-button" : ""}`}
                        >
                          {zoneDrawing ? "Zakończ Rysowanie Strefy" : "Rysuj Strefę"}
                        </button>

                        <input
                          className="buttons"
                          type="color"
                          value={zoneStroke}
                          onChange={(e) => setZoneStroke(e.target.value)}
                        />
                      </div>

                    <h3>Rodzaje połączeń</h3>
                    <p>Tryb łączenia: {linkType ? CONNECTION_TYPES[linkType].label : "Nieaktywne"}</p>

                    <div className="container-devices">
                      {Object.entries(CONNECTION_TYPES).map(([type, { label, icon }]) => (
                        <button
                          key={type}
                          className={`buttons ${linkType === type ? "active-button" : ""}`}
                          onClick={() => {
                            setLinkType(linkType === type ? null : type);
                            setSelectedDeviceId(null);
                          }}
                        >
                          <img src={icon} alt={label} />
                          {label}
                        </button>
                      ))}
                    </div>
                </div>
            </main>

            <footer className="footer">
                <p>Semestr Zimowy 2025/2026 - Network Designer</p>
                <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
            </footer>
        </div>

    )}
export default Diagram;
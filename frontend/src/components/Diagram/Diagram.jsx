import React, {useEffect, useState} from 'react';
import { useNavigate } from 'react-router-dom';
import { useParams } from 'react-router-dom';
import useImage from 'use-image';
import { useRef } from 'react';
import { Stage, Layer, Image as KonvaImage, Text, Line, Rect } from "react-konva";
import '../style.css';
import './Diagram.css';

const Device = ({ id, x, y, name, img, onDragMove, onDoubleClick, onClick  }) => (
  <>
    <KonvaImage
      x={x}
      y={y}
      width={64}
      height={64}
      image={img}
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
        onDblClick={() => onDoubleClick({ id, x, y, name })}
      />
  </>
);

const Diagram = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const [error, setError] = useState(null);
  const makeNav = (path) => () => navigate(path);
  const makeNavProject = () => () => navigate(`/project/${id}/`);
  const stageRef = useRef(null);


  const [routerImg] = useImage("/icons/ruter.png");
  const [switchImg] = useImage("/icons/switchL2.png");
  const [switch3Img] = useImage("/icons/switchL3.png");
  const [firewallImg] = useImage("/icons/firewall.png");
  const [pcImg] = useImage("/icons/pc.png");
  const [laptopImg] = useImage("/icons/laptop.png");
  const [APImg] = useImage("/icons/AP.png");
  const [ipsImg] = useImage("/icons/ips.png");
  const [serwerImg] = useImage("/icons/serwer.png");
  const [printerImg] = useImage("/icons/printer.png");
  const [voipImg] = useImage("/icons/voip.png");
  const [cloudImg] = useImage("/icons/internet.png");

    const DEVICE_TYPES = {
      Router: { name: 'Router', image: routerImg },
      Switch: { name: 'Switch', image: switchImg },
      Switch3: { name: 'Switch', image: switch3Img },
      Firewall: { name: 'Firewall', image: firewallImg },
      PC: { name: 'PC', image: pcImg },

      Laptop: { name: 'Laptop', image: laptopImg },
      AP: { name: 'AP', image: APImg },
      IPS: { name: 'IPS/IDS', image: ipsImg },
      Server: { name: 'Serwer', image: serwerImg },
      Printer: { name: 'Printer', image: printerImg },
      VoIP: { name: 'VoIP', image: voipImg },
      Cloud: { name: 'Cloud', image: cloudImg },
    };


  const [devices, setDevices] = useState([]);
  const [deviceTypes, setDeviceTypes] = useState({});
  const [editingDevice, setEditingDevice] = useState(null);



  const [linkType, setLinkType] = useState(null); // 'copper', 'fiber', 'vpn', 'wifi', itp.
  const [selectedDeviceId, setSelectedDeviceId] = useState(null);
  const [connections, setConnections] = useState([]);
  const cableIcons = {
    copper: "/icons/copper.png",
    fiber: "/icons/fiber.png",
    vpn: "/icons/vpn.png",
    wifi: "/icons/wifi.png",
  };

  const [zoneDrawing, setZoneDrawing] = useState(false);
  const [zoneStart, setZoneStart] = useState(null); // {x, y}
  const [zones, setZones] = useState([]);
  const pointer = stageRef.current?.getPointerPosition();
  const [editingZone, setEditingZone] = useState(null);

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
      alert("Nie można dodać więcej niż 3 połączenia między tymi urządzeniami (łącznie, niezależnie od kierunku).");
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
        setDeviceTypes({
          Router: { name: 'Router', image: routerImg },
          Switch: { name: 'Switch L2', image: switchImg },
          Switch3: { name: 'Switch L3', image: switch3Img },
          Firewall: { name: 'Firewall', image: firewallImg },
          PC: { name: 'PC', image: pcImg },

          Laptop: { name: 'Laptop', image: laptopImg },
          AP: { name: 'AP', image: APImg },
          IPS: { name: 'IPS/IDS', image: ipsImg },
          Server: { name: 'Serwer', image: serwerImg },
          Printer: { name: 'Drukarka', image: printerImg },
          VoIP: { name: 'VoIP', image: voipImg },
          Cloud: { name: 'Chmura', image: cloudImg },
          });
    }, [routerImg, switchImg, switch3Img, firewallImg, pcImg, laptopImg, APImg, ipsImg, serwerImg, printerImg, voipImg, cloudImg]);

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
        x: 50 + newId * 30,
        y: 50,
        name: config.name,
        img: config.image
      };
      setDevices(prev => [...prev, newDevice]);
    };

    const handleDoubleClick = (device) => {
        if (!stageRef.current) return;

        const stage = stageRef.current.getStage();
        const transform = stage.getAbsoluteTransform().copy();
        transform.invert();

        const pos = transform.point({ x: device.x , y: device.y + 68 }); // środek tekstu
        const box = stage.container().getBoundingClientRect();
        setEditingDevice({
            id: device.id,
            x: box.left + pos.x,
            y: box.top + pos.y,
            name: device.name,
          });
    };

    const handleEditChange = (e) => {
      const newName = e.target.value;
      setEditingDevice((prev) => ({ ...prev, name: newName }));
    };

    const handleEditBlur = () => {
      setDevices((prev) =>
        prev.map((d) =>
          d.id === editingDevice.id ? { ...d, name: editingDevice.name } : d
        )
      );
      setEditingDevice(null);
    };

    return(
        <div className="page">
            <header className="header">
                <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
                <button onClick={makeNavProject()} >Powrót</button>
            </header>

            <main className="main-content">
                <div className="bar-container">
                    <h3>Urządzenia</h3>
                <div className="container-devices">
                {Object.entries(deviceTypes).map(([type, { name, image }]) => (
                  <button key={type} className="buttons" onClick={() => addDevice(type)}>
                    {image && <img src={image.src} alt={name} className="device-icon" />}
                    <span>{name}</span>
                  </button>
                ))}

                </div>

                </div>

                <div className="container-canvas">
                      {editingDevice && (
                      <input
                        autoFocus
                        value={editingDevice.name}
                        onChange={handleEditChange}
                        onBlur={handleEditBlur}
                        style={{
                          position: 'absolute',
                          top: editingDevice.y,
                          left: editingDevice.x,
                          width: '64px',
                          fontSize: '14px',
                          zIndex: 10,
                        }}
                      />
                    )}

                    {editingZone && (
                      <input
                        autoFocus
                        value={editingZone.name}
                        onChange={(e) =>
                          setEditingZone((prev) => ({ ...prev, name: e.target.value }))
                        }
                        onBlur={() => {
                          setZones((prev) =>
                            prev.map((z, idx) =>
                              idx === editingZone.index ? { ...z, name: editingZone.name } : z
                            )
                          );
                          setEditingZone(null);
                        }}
                        style={{
                          position: "absolute",
                          top: editingZone.y,
                          left: editingZone.x,
                          width: "100px",
                          fontSize: "14px",
                          zIndex: 10,
                        }}
                      />
                    )}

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
                    };
                    setZones([...zones, newZone]);
                    setZoneStart(null);
                  }}
                  >
                      <Layer>
                            <Rect x={0} y={0} width={1000} height={1000} fill="white" />
                            {connections.map((conn, i) => {
                              const from = devices.find(d => d.id === conn.fromId);
                              const to = devices.find(d => d.id === conn.toId);
                              const totalLinks = getLinkCount(from.id, to.id, connections);
                              if (!from || !to) return null;

                                const styleMap = {
                                    copper: { color: "black", width: 3 },
                                    fiber: { color: "gold", width: 3 },
                                    vpn: { color: "blue", width: 5, },
                                    wifi: { color: "black", width: 1.5, dash: [10, 5] },
                                };
                                 const style = styleMap[conn.type] || { color: "gray", width: 1 };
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
                                />
                              );
                            })}
                      </Layer>

                      <Layer>
                        {zones.map((zone, i) => (
                        <React.Fragment key={i}>
                          <Rect
                            x={zone.x}
                            y={zone.y}
                            width={zone.width}
                            height={zone.height}
                            fill="rgba(0, 128, 255, 0.1)"
                            stroke="blue"
                            strokeWidth={2}
                            cornerRadius={4}
                            onDblClick={(e) => {
                            const stage = stageRef.current.getStage();
                            const pointer = stage.getPointerPosition();
                            const containerBox = stage.container().getBoundingClientRect();
                            setEditingZone({
                              index: i,
                              name: zone.name,
                              x: containerBox.left + pointer.x,
                              y: containerBox.top + pointer.y,
                            });
                          }}
                          />
                          <Text
                            x={zone.x + 5}
                            y={zone.y + 5}
                            text={zone.name}
                            fontSize={14}
                            fill="blue"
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
                              onDoubleClick={handleDoubleClick}
                              onClick={() => handleDeviceClick(d.id)}
                            />
                          ) : null
                        )}
                      </Layer>
                </Stage>

                </div>

                <div className="bar-container">
                    <h3>Rodzaje połączeń</h3>
                    <p>Tryb łączenia: {linkType || "Nieaktywne"}</p>

                    <div className="container-devices">
                      {["copper", "fiber", "vpn", "wifi"].map((type) => (
                        <button
                          key={type}
                          className={`buttons ${linkType === type ? "active-button" : ""}`}
                          onClick={() => {
                            setLinkType(linkType === type ? null : type);
                            setSelectedDeviceId(null);
                          }}
                        >
                          <img src={cableIcons[type]}/>
                          {type.toUpperCase()}
                        </button>
                      ))}
                    </div>
                    <h3>Strefy</h3>
                    <button
                      onClick={() => setZoneDrawing(!zoneDrawing)}
                      className={zoneDrawing ? "active-button" : ""}
                    >
                      {zoneDrawing ? "Zakończ rysowanie strefy" : "Rysuj strefę"}
                    </button>
                </div>
            </main>

            <footer className="footer">
                <p>Semestr Zimowy 2025/2026 - Network Designer</p>
                <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
            </footer>
        </div>

    )}
export default Diagram;
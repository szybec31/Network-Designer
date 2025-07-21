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
        const maxY = 600 - 84;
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

const getLinkIndex = (fromId, toId, allConnections, currentIndex) => {
  const sameLinks = allConnections.filter(
    (conn) =>
      (conn.fromId === fromId && conn.toId === toId) ||
      (conn.fromId === toId && conn.toId === fromId)
  );

  const indexInSame = sameLinks.findIndex(
    (conn) => conn === allConnections[currentIndex]
  );

  return indexInSame;
};

const handleDeviceClick = (clickedId) => {
  if (!linkType) return;

  if (selectedDeviceId === null) {
    setSelectedDeviceId(clickedId);
  } else if (selectedDeviceId !== clickedId) {
    setConnections((prev) => [
      ...prev,
      { fromId: selectedDeviceId, toId: clickedId, type: linkType }
    ]);
    setSelectedDeviceId(null);
  }
};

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
                <div className="container-devices">
                {Object.entries(deviceTypes).map(([type, { name, image }]) => (
                  <button key={type} className="device-button" onClick={() => addDevice(type)}>
                    {image && <img src={image.src} alt={name} className="device-icon" />}
                    <span>{name}</span>
                  </button>
                ))}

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

                <Stage ref={stageRef} width={1000} height={600} >

                      <Layer>
                            <Rect x={0} y={0} width={1000} height={600} fill="white" />
                            {connections.map((conn, i) => {
                              const from = devices.find(d => d.id === conn.fromId);
                              const to = devices.find(d => d.id === conn.toId);
                              if (!from || !to) return null;

                                const styleMap = {
                                    copper: { color: "black", width: 3 },
                                    fiber: { color: "gold", width: 3 },
                                    vpn: { color: "blue", width: 5, },
                                    wifi: { color: "black", width: 1.5, dash: [10, 5] },
                                };
                                 const style = styleMap[conn.type] || { color: "gray", width: 1 };
                                 const linkIndex = getLinkIndex(conn.fromId, conn.toId, connections, i);
                                 const offset = 10 * linkIndex;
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

                <div className="container-devices">

                    <div className="link-buttons">
                      <p>Tryb łączenia: {linkType || "brak"}</p>
                      {["copper", "fiber", "vpn", "wifi"].map((type) => (
                        <button
                          key={type}
                          className={`link-button $linkType === type ? "active-button" : ""}`}
                          onClick={() => {
                            setLinkType(linkType === type ? null : type);
                            setSelectedDeviceId(null);
                          }}
                        >
                          <img className="link-icon" src={cableIcons[type]} />
                          {type.toUpperCase()}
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
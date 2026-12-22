import { useCallback, useState, useEffect, useMemo, useRef } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {Stage,Layer,Image as KonvaImage,Line,Circle,Group,Text,Rect,} from "react-konva";
import useImage from "use-image";
import PageLayout from "../Layout/PageLayout";
import { api, mediaUrl } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import "./PhysicalDiagram.css";
import { notify } from "../../ui/notify";
import { useLiveEvent, useProjectLive } from "../../live/ProjectLive";
import { live } from "../../live/connection";

/* =========================
   KONFIGURACJA URZĄDZEŃ
========================= */
const DEVICE_TYPES = [
  { type: "Switch", icon: "/icons/switchL2.png", category: "device" },
  { type: "Router", icon: "/icons/ruter.png", category: "device" },
  { type: "Server", icon: "/icons/serwer.png", category: "device" },
  { type: "Rack Cabinet", icon: "/icons/rack.png", category: "rack" },
  { type: "Wall Socket", icon: "/icons/socket.png", category: "socket" },
];

/* =========================
   MODY OPERACYJNE
========================= */
const MODES = {
  SELECT: 'select',
  DRAW: 'draw',
  MOVE: 'move',
  EXPORT: 'export',
  CALIBRATE: 'calibrate'
};

/* =========================
   TŁO – PLAN PIĘTRA
========================= */
const FloorBackground = ({ imageUrl }) => {
  const [image] = useImage(imageUrl, 'anonymous');
  if (!image) return null;
  return <KonvaImage image={image} width={900} height={600} />;
};

/* =========================
   WĘZEŁ (URZĄDZENIE/RACK/GNIAZDO) - UPROSZCZONA
========================= */
const DiagramNode = ({
  node,
  onMove,
  onConnect,
  onSelect,
  isSelected,
  mode,
  isExportMode
}) => {
  const [image] = useImage(node.icon, 'anonymous');
  const [isHovered, setIsHovered] = useState(false);

  if (!image) return null;

  // Wszystkie obiekty mają ten sam rozmiar dla spójności
  const size = { width: 48, height: 48 };
  const centerX = size.width / 2;
  const centerY = size.height / 2;

  return (
    <Group
      x={node.x}
      y={node.y}
      draggable={mode === MODES.MOVE}
      onDragMove={(e) => {
        if (mode !== MODES.MOVE) return;
        const { x, y } = e.target.position();
        onMove(node.id, x, y, node.category);
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={(e) => {
        e.cancelBubble = true;
        if (mode === MODES.DRAW) {
          onConnect(node.id, node.x + centerX, node.y + centerY, node.category);
        } else if (mode === MODES.SELECT || mode === MODES.MOVE) {
          onSelect(node.id, node.category);
        }
      }}
      onTap={(e) => {
        e.cancelBubble = true;
        if (mode === MODES.DRAW) {
          onConnect(node.id, node.x + centerX, node.y + centerY, node.category);
        } else if (mode === MODES.SELECT || mode === MODES.MOVE) {
          onSelect(node.id, node.category);
        }
      }}
    >
      {/* Obramowanie jeśli zaznaczone */}
      {isSelected && !isExportMode && (
        <Rect
          x={-5}
          y={-5}
          width={size.width + 10}
          height={size.height + 10}
          stroke="#4299e1"
          strokeWidth={2}
          dash={[5, 5]}
        />
      )}

      {/* Ikona obiektu */}
      <KonvaImage
        image={image}
        width={size.width}
        height={size.height}
      />

      {/* Nazwa obiektu */}
      <Text
        x={-15}
        y={size.height + 5}
        text={node.type}
        fontSize={isExportMode ? 14 : 12}
        fill={isExportMode ? "#000" : "#333"}
        width={size.width + 30}
        align="center"
        fontStyle={isExportMode ? "bold" : "normal"}
      />

      {/* Numer gniazda */}
      {node.category === 'socket' && node.socketNumber && (
        <Text
          x={centerX}
          y={centerY + size.height / 2 + 15}
          text={`#${node.socketNumber}`}
          fontSize={10}
          fill="#2d3748"
          align="center"
        />
      )}

      {/* Wskaźnik łączenia */}
      {mode === MODES.DRAW && isHovered && !isExportMode && (
        <Circle
          x={centerX}
          y={centerY}
          radius={8}
          fill="#48bb78"
          stroke="white"
          strokeWidth={2}
        />
      )}
    </Group>
  );
};

/* =========================
   POMOCNICZE (GEOMETRIA)
========================= */
const dist = (x1, y1, x2, y2) =>
  Math.hypot(x2 - x1, y2 - y1);

const pointLineDistance = (point, lineStart, lineEnd) => {
  const A = point.x - lineStart.x;
  const B = point.y - lineStart.y;
  const C = lineEnd.x - lineStart.x;
  const D = lineEnd.y - lineStart.y;

  const dot = A * C + B * D;
  const lenSq = C * C + D * D;
  let param = -1;
  if (lenSq !== 0) param = dot / lenSq;

  let xx, yy;
  if (param < 0) {
    xx = lineStart.x;
    yy = lineStart.y;
  } else if (param > 1) {
    xx = lineEnd.x;
    yy = lineEnd.y;
  } else {
    xx = lineStart.x + param * C;
    yy = lineStart.y + param * D;
  }

  return {
    distance: dist(point.x, point.y, xx, yy),
    point: { x: xx, y: yy },
    param
  };
};

/* =========================
   ROZMIARY OBIEKTÓW (przed głównym komponentem!)
========================= */
const getObjectSize = (category) => {
  // Wszystkie obiekty mają ten sam rozmiar dla spójności
  return { width: 48, height: 48 };
};

/* =========================
   GŁÓWNY KOMPONENT
========================= */
const PhysicalDiagram = () => {
  const { t } = useTranslation();
  const { id: projectId, floorId } = useParams();
  const notifyError = useApiNotify();

  const stageRef = useRef(null);


  // dane piętra (tytuł, obraz planu) przychodzą razem ze schematem z backendu
  const [floor, setFloor] = useState(null);
  const floorImage = mediaUrl(floor?.image);
  const physicalUrl = `/api/projects/${projectId}/floors/${floorId}/physical/`;

  /* ===== STAN APLIKACJI ===== */
  const [mode, setMode] = useState(MODES.SELECT);
  const [selectedElement, setSelectedElement] = useState(null);

  /* ===== OBIEKTY - OSOBNE TABLICE ===== */
  const [devices, setDevices] = useState([]); // Switch, Router, Server
  const [racks, setRacks] = useState([]);     // Rack Cabinets
  const [sockets, setSockets] = useState([]); // Wall Sockets
  const [socketCounter, setSocketCounter] = useState(1); // Licznik gniazd

  /* ===== GRAF KABLI ===== */
  const [vertices, setVertices] = useState([]);
  const [edges, setEdges] = useState([]);

  /* ===== SKALA ===== */
  const [scale, setScale] = useState({
    pixelDistance: 0,    // odległość w pikselach
    realDistance: 0,     // odległość w metrach
    ratio: 0,            // piksele na metr
    isCalibrated: false,
    calibrationPoints: [] // punkty do kalibracji
  });

  /* ===== RYSOWANIE KABLI ===== */
  const [drawingState, setDrawingState] = useState({
    startPoint: null,
    currentLinePoints: null,
    tempVertices: [],
  });

  /* ===== POŁĄCZ WSZYSTKIE OBIEKTY DLA ŁATWEGO DOSTĘPU ===== */
  const getAllObjects = useMemo(() => {
    return [
      ...devices.map(d => ({ ...d, category: 'device' })),
      ...racks.map(r => ({ ...r, category: 'rack' })),
      ...sockets.map(s => ({ ...s, category: 'socket' })),
    ];
  }, [devices, racks, sockets]);

  /* ===== USUŃ OSIEROCONE WIERZCHOŁKI ===== */
  const removeOrphanedVertices = (currentVertices, currentEdges) => {
    const verticesInUse = new Set();
    currentEdges.forEach(edge => {
      if (edge.fromType === 'vertex') verticesInUse.add(edge.from);
      if (edge.toType === 'vertex') verticesInUse.add(edge.to);
    });

    return currentVertices.filter(v => verticesInUse.has(v.id));
  };

  /* ===== STATYSTYKI ===== */
  const stats = useMemo(() => {
    const realEdgesCount = edges.filter(edge =>
      edge.fromType !== 'temp' && edge.toType !== 'temp'
    ).length;

    // Obliczanie rzeczywistej odległości kabli jeśli skala jest ustawiona
    let totalCableLength = 0;
    if (scale.isCalibrated && scale.ratio > 0) {
      edges.forEach(edge => {
        let startX, startY, endX, endY;

        // Znajdź punkty początkowy i końcowy krawędzi
        const fromObj = getAllObjects.find(o => o.id === edge.fromDevice) ||
                       vertices.find(v => v.id === edge.from);
        const toObj = getAllObjects.find(o => o.id === edge.toDevice) ||
                     vertices.find(v => v.id === edge.to);

        if (fromObj && toObj) {
          const sizeFrom = getObjectSize(fromObj.category);
          const sizeTo = getObjectSize(toObj.category);

          startX = fromObj.x + (sizeFrom.width / 2);
          startY = fromObj.y + (sizeFrom.height / 2);
          endX = toObj.x + (sizeTo.width / 2);
          endY = toObj.y + (sizeTo.height / 2);

          const pixelDistance = dist(startX, startY, endX, endY);
          totalCableLength += pixelDistance / scale.ratio;
        }
      });
    }

    return {
      devices: devices.length,
      racks: racks.length,
      sockets: sockets.length,
      vertices: vertices.length,
      cables: realEdgesCount,
      totalCableLength: scale.isCalibrated ? totalCableLength.toFixed(2) : null,
    };
  }, [devices.length, racks.length, sockets.length, vertices.length, edges, scale, getAllObjects]);

  /* ===== DODAWANIE OBIEKTU ===== */
  const addObject = (objConfig) => {
    const newId = crypto.randomUUID();
    const newObj = {
      id: newId,
      type: objConfig.type,
      icon: objConfig.icon,
      category: objConfig.category,
      x: 200,
      y: 150,
    };

    if (objConfig.category === 'socket') {
      // Dodaj numer gniazda
      newObj.socketNumber = socketCounter;
      setSockets(prev => [...prev, newObj]);
      setSocketCounter(prev => prev + 1);
    } else if (objConfig.category === 'rack') {
      setRacks(prev => [...prev, newObj]);
    } else {
      setDevices(prev => [...prev, newObj]);
    }

    setSelectedElement({ type: objConfig.category, id: newId });
    setMode(MODES.MOVE);
  };

  /* ===== PRZESUWANIE OBIEKTU ===== */
  const moveObject = (id, x, y, category) => {
    if (category === 'socket') {
      setSockets(prev => prev.map(o => o.id === id ? { ...o, x, y } : o));
    } else if (category === 'rack') {
      setRacks(prev => prev.map(o => o.id === id ? { ...o, x, y } : o));
    } else {
      setDevices(prev => prev.map(o => o.id === id ? { ...o, x, y } : o));
    }
  };

  /* ===== ZAZNACZ OBIEKT ===== */
  const handleObjectSelect = (objectId, category) => {
    if (mode === MODES.SELECT || mode === MODES.MOVE) {
      setSelectedElement({ type: category, id: objectId });
    }
  };

  /* ===== KALIBRACJA SKALI ===== */
  const handleCalibrationClick = (e) => {
    if (mode !== MODES.CALIBRATE) return;

    const stage = e.target.getStage();
    const pos = stage.getPointerPosition();

    const newPoint = { x: pos.x, y: pos.y };

    if (scale.calibrationPoints.length < 2) {
      setScale(prev => ({
        ...prev,
        calibrationPoints: [...prev.calibrationPoints, newPoint]
      }));

      // Jeśli mamy 2 punkty, oblicz skalę
      if (scale.calibrationPoints.length === 1) {
        const p1 = scale.calibrationPoints[0];
        const p2 = newPoint;
        const pixelDistance = dist(p1.x, p1.y, p2.x, p2.y);

        // Poproś użytkownika o podanie rzeczywistej odległości
        const realDistance = prompt(
          `Zmierzono ${pixelDistance.toFixed(0)} pikseli.\nPodaj rzeczywistą odległość w metrach:`,
          "1.0"
        );

        if (realDistance && !isNaN(parseFloat(realDistance)) && parseFloat(realDistance) > 0) {
          const ratio = pixelDistance / parseFloat(realDistance);
          setScale({
            pixelDistance,
            realDistance: parseFloat(realDistance),
            ratio,
            isCalibrated: true,
            calibrationPoints: []
          });
          notify.success(`Skala ustawiona: ${ratio.toFixed(2)} pikseli na metr\n(1 metr = ${ratio.toFixed(0)} px)`);
          setMode(MODES.SELECT);
        } else {
          notify.warning("Nieprawidłowa wartość. Kalibracja anulowana.");
          setScale(prev => ({ ...prev, calibrationPoints: [] }));
        }
      }
    }
  };

  /* ===== OBSŁUGA KLIKNIĘCIA NA OBIEKT W TRYBIE RYSOWANIA ===== */
  const handleObjectConnect = (objectId, x, y, category) => {
    if (mode !== MODES.DRAW) return;

    const objectPoint = {
      type: category,
      id: objectId,
      x, y
    };

    if (!drawingState.startPoint) {
      // Zacznij rysowanie od obiektu
      setDrawingState({
        startPoint: objectPoint,
        currentLinePoints: [x, y, x, y],
        tempVertices: [],
      });
    } else {
      // Zakończ rysowanie na obiekcie LUB kontynuuj od obiektu
      if (drawingState.startPoint.id === objectId) {
        // Kliknięto ten sam obiekt - nic nie rób
        return;
      }

      // Zakończ rysowanie na obiekcie
      finishDrawing(objectPoint, false); // false = nie przechodź do SELECT
    }
  };

  /* ===== KLIK NA CANVAS ===== */
  const handleStageClick = (e) => {
    // Tryb kalibracji
    if (mode === MODES.CALIBRATE) {
      handleCalibrationClick(e);
      return;
    }

    const stage = e.target.getStage();
    const pos = stage.getPointerPosition();

    // Tryb EXPORT - brak interakcji
    if (mode === MODES.EXPORT) return;

    // Sprawdź czy kliknięto na obiekt
    const hitObject = getAllObjects.find(obj => {
      const size = getObjectSize(obj.category);
      return pos.x >= obj.x &&
             pos.x <= obj.x + size.width &&
             pos.y >= obj.y &&
             pos.y <= obj.y + size.height;
    });

    if (hitObject) {
      e.cancelBubble = true;

      if (mode === MODES.DRAW) {
        const size = getObjectSize(hitObject.category);
        handleObjectConnect(
          hitObject.id,
          hitObject.x + size.width / 2,
          hitObject.y + size.height / 2,
          hitObject.category
        );
      } else if (mode === MODES.SELECT || mode === MODES.MOVE) {
        handleObjectSelect(hitObject.id, hitObject.category);
      }
      return;
    }

    // Tryb SELECT - zaznaczanie elementów
    if (mode === MODES.SELECT) {
      // Sprawdź czy kliknięto na wierzchołek
      const hitVertex = vertices.find(
        (v) => dist(v.x, v.y, pos.x, pos.y) < 10
      );

      if (hitVertex) {
        e.cancelBubble = true;
        setSelectedElement({ type: 'vertex', id: hitVertex.id });
        return;
      }

      // Sprawdź czy kliknięto na kabel
      const clickedEdge = edges.find(edge => {
        const fromVertex = vertices.find(v => v.id === edge.from);
        const toVertex = vertices.find(v => v.id === edge.to);
        const fromDevice = edge.fromType === 'device' || edge.fromType === 'rack' || edge.fromType === 'socket' ?
          getAllObjects.find(o => o.id === edge.fromDevice) : null;
        const toDevice = edge.toType === 'device' || edge.toType === 'rack' || edge.toType === 'socket' ?
          getAllObjects.find(o => o.id === edge.toDevice) : null;

        let startX, startY, endX, endY;

        if (fromDevice) {
          const size = getObjectSize(fromDevice.category);
          startX = fromDevice.x + (size.width / 2);
          startY = fromDevice.y + (size.height / 2);
        } else if (fromVertex) {
          startX = fromVertex.x;
          startY = fromVertex.y;
        }

        if (toDevice) {
          const size = getObjectSize(toDevice.category);
          endX = toDevice.x + (size.width / 2);
          endY = toDevice.y + (size.height / 2);
        } else if (toVertex) {
          endX = toVertex.x;
          endY = toVertex.y;
        }

        if (!startX || !startY || !endX || !endY) return false;

        const result = pointLineDistance(
          { x: pos.x, y: pos.y },
          { x: startX, y: startY },
          { x: endX, y: endY }
        );

        return result.distance < 8;
      });

      if (clickedEdge) {
        e.cancelBubble = true;
        setSelectedElement({ type: 'edge', id: clickedEdge.id });
        return;
      }

      // Kliknięto w puste miejsce - odznacz wszystko
      setSelectedElement(null);
      return;
    }

    // Tryb DRAW - rysowanie kabli
    if (mode === MODES.DRAW) {
      // Sprawdź czy kliknięto na istniejący wierzchołek
      const hitVertex = vertices.find(
        (v) => dist(v.x, v.y, pos.x, pos.y) < 10
      );

      if (hitVertex) {
        e.cancelBubble = true;
        const vertexPoint = {
          type: 'vertex',
          id: hitVertex.id,
          x: hitVertex.x,
          y: hitVertex.y
        };

        if (!drawingState.startPoint) {
          // Zacznij rysowanie od wierzchołka
          setDrawingState({
            startPoint: vertexPoint,
            currentLinePoints: [hitVertex.x, hitVertex.y, hitVertex.x, hitVertex.y],
            tempVertices: [],
          });
        } else {
          // Zakończ rysowanie na wierzchołku LUB kontynuuj
          if (drawingState.startPoint.id === hitVertex.id) {
            // Kliknięto ten sam wierzchołek - nic nie rób
            return;
          }

          // Zakończ rysowanie
          finishDrawing(vertexPoint, false);
        }
        return;
      }

      // Sprawdź czy kliknięto na linię (aby wstawić wierzchołek)
      const clickedEdge = edges.find(edge => {
        const fromVertex = vertices.find(v => v.id === edge.from);
        const toVertex = vertices.find(v => v.id === edge.to);
        const fromDevice = edge.fromType === 'device' || edge.fromType === 'rack' || edge.fromType === 'socket' ?
          getAllObjects.find(o => o.id === edge.fromDevice) : null;
        const toDevice = edge.toType === 'device' || edge.toType === 'rack' || edge.toType === 'socket' ?
          getAllObjects.find(o => o.id === edge.toDevice) : null;

        let startX, startY, endX, endY;

        if (fromDevice) {
          const size = getObjectSize(fromDevice.category);
          startX = fromDevice.x + (size.width / 2);
          startY = fromDevice.y + (size.height / 2);
        } else if (fromVertex) {
          startX = fromVertex.x;
          startY = fromVertex.y;
        }

        if (toDevice) {
          const size = getObjectSize(toDevice.category);
          endX = toDevice.x + (size.width / 2);
          endY = toDevice.y + (size.height / 2);
        } else if (toVertex) {
          endX = toVertex.x;
          endY = toVertex.y;
        }

        if (!startX || !startY || !endX || !endY) return false;

        const result = pointLineDistance(
          { x: pos.x, y: pos.y },
          { x: startX, y: startY },
          { x: endX, y: endY }
        );

        return result.distance < 10 && result.param > 0 && result.param < 1;
      });

      if (clickedEdge) {
        e.cancelBubble = true;

        // Znajdź punkt na linii
        const fromVertex = vertices.find(v => v.id === clickedEdge.from);
        const toVertex = vertices.find(v => v.id === clickedEdge.to);
        const fromDevice = clickedEdge.fromType === 'device' || clickedEdge.fromType === 'rack' || clickedEdge.fromType === 'socket' ?
          getAllObjects.find(o => o.id === clickedEdge.fromDevice) : null;
        const toDevice = clickedEdge.toType === 'device' || clickedEdge.toType === 'rack' || clickedEdge.toType === 'socket' ?
          getAllObjects.find(o => o.id === clickedEdge.toDevice) : null;

        let startX, startY, endX, endY;

        if (fromDevice) {
          const size = getObjectSize(fromDevice.category);
          startX = fromDevice.x + (size.width / 2);
          startY = fromDevice.y + (size.height / 2);
        } else if (fromVertex) {
          startX = fromVertex.x;
          startY = fromVertex.y;
        }

        if (toDevice) {
          const size = getObjectSize(toDevice.category);
          endX = toDevice.x + (size.width / 2);
          endY = toDevice.y + (size.height / 2);
        } else if (toVertex) {
          endX = toVertex.x;
          endY = toVertex.y;
        }

        if (!startX || !startY || !endX || !endY) return;

        const result = pointLineDistance(
          { x: pos.x, y: pos.y },
          { x: startX, y: startY },
          { x: endX, y: endY }
        );

        // Dodaj nowy wierzchołek
        const newVertexId = crypto.randomUUID();
        const newVertex = {
          id: newVertexId,
          x: result.point.x,
          y: result.point.y
        };

        setVertices(prev => [...prev, newVertex]);

        // Podziel krawędź na dwie
        const newEdges = [
          {
            id: crypto.randomUUID(),
            from: clickedEdge.from,
            to: newVertexId,
            fromType: clickedEdge.fromType,
            toType: 'vertex',
            fromDevice: clickedEdge.fromDevice,
            toDevice: clickedEdge.toDevice
          },
          {
            id: crypto.randomUUID(),
            from: newVertexId,
            to: clickedEdge.to,
            fromType: 'vertex',
            toType: clickedEdge.toType,
            fromDevice: clickedEdge.fromDevice,
            toDevice: clickedEdge.toDevice
          }
        ];

        setEdges(prev => [
          ...prev.filter(e => e.id !== clickedEdge.id),
          ...newEdges
        ]);

        if (drawingState.startPoint) {
          setDrawingState({
            startPoint: { type: 'vertex', id: newVertexId, x: newVertex.x, y: newVertex.y },
            currentLinePoints: [newVertex.x, newVertex.y, newVertex.x, newVertex.y],
            tempVertices: [],
          });
        } else {
          setSelectedElement({ type: 'vertex', id: newVertexId });
          setMode(MODES.MOVE);
        }
        return;
      }

      // Kliknięto w puste miejsce
      if (!drawingState.startPoint) {
        // Zacznij nową ścieżkę z wierzchołkiem
        const newVertexId = crypto.randomUUID();
        setVertices(prev => [...prev, {
          id: newVertexId,
          x: pos.x,
          y: pos.y
        }]);

        setDrawingState({
          startPoint: { type: 'vertex', id: newVertexId, x: pos.x, y: pos.y },
          currentLinePoints: [pos.x, pos.y, pos.x, pos.y],
          tempVertices: [],
        });
      } else {
        // Kontynuuj istniejącą ścieżkę - dodaj stały wierzchołek
        const newVertexId = crypto.randomUUID();
        setVertices(prev => [...prev, {
          id: newVertexId,
          x: pos.x,
          y: pos.y
        }]);

        // Dodaj krawędź od poprzedniego punktu do nowego
        setEdges(prev => [...prev, {
          id: crypto.randomUUID(),
          from: drawingState.startPoint.id,
          to: newVertexId,
          fromType: drawingState.startPoint.type,
          toType: 'vertex',
          fromDevice: drawingState.startPoint.type === 'device' ||
                     drawingState.startPoint.type === 'rack' ||
                     drawingState.startPoint.type === 'socket' ?
                     drawingState.startPoint.id : undefined,
          toDevice: undefined
        }]);

        // Kontynuuj rysowanie od nowego wierzchołka
        setDrawingState({
          startPoint: { type: 'vertex', id: newVertexId, x: pos.x, y: pos.y },
          currentLinePoints: [pos.x, pos.y, pos.x, pos.y],
          tempVertices: [],
        });
      }
    }
  };

  /* ===== RUCH MYSZĄ W TRYBIE RYSOWANIA ===== */
  const handleStageMouseMove = (e) => {
    if (mode !== MODES.DRAW || !drawingState.startPoint || mode === MODES.EXPORT) return;

    const stage = e.target.getStage();
    const pos = stage.getPointerPosition();

    setDrawingState(prev => ({
      ...prev,
      currentLinePoints: [prev.startPoint.x, prev.startPoint.y, pos.x, pos.y],
    }));
  };

  /* ===== ZAKOŃCZ RYSOWANIE (z opcją przejścia do SELECT) ===== */
  const finishDrawing = (endPoint, switchToSelect = false) => {
    if (!drawingState.startPoint || drawingState.startPoint.id === endPoint.id) {
      setDrawingState({ startPoint: null, currentLinePoints: null, tempVertices: [] });
      return;
    }

    const newEdge = {
      id: crypto.randomUUID(),
      from: drawingState.startPoint.id,
      to: endPoint.id,
      fromType: drawingState.startPoint.type,
      toType: endPoint.type,
      fromDevice: drawingState.startPoint.type === 'device' ||
                 drawingState.startPoint.type === 'rack' ||
                 drawingState.startPoint.type === 'socket' ?
                 drawingState.startPoint.id : undefined,
      toDevice: endPoint.type === 'device' ||
                endPoint.type === 'rack' ||
                endPoint.type === 'socket' ?
                endPoint.id : undefined,
    };

    setEdges(prev => [...prev, newEdge]);
    setDrawingState({ startPoint: null, currentLinePoints: null, tempVertices: [] });

    // Tylko jeśli użytkownik chce przejść do SELECT
    if (switchToSelect) {
      setMode(MODES.SELECT);
    }
  };

  /* ===== MANUALNE ZAKOŃCZENIE RYSOWANIA ===== */
  const finishDrawingManually = () => {
    if (drawingState.startPoint) {
      setDrawingState({ startPoint: null, currentLinePoints: null, tempVertices: [] });
    }
    // Pozostajemy w trybie DRAW, aby móc rysować dalej
  };

  /* ===== USUŃ ZAZNACZONY ELEMENT ===== */
  const deleteSelected = () => {
    if (!selectedElement || mode === MODES.EXPORT || mode === MODES.CALIBRATE) return;

    if (selectedElement.type === 'device') {
      setDevices(prev => prev.filter(d => d.id !== selectedElement.id));
    } else if (selectedElement.type === 'rack') {
      setRacks(prev => prev.filter(r => r.id !== selectedElement.id));
    } else if (selectedElement.type === 'socket') {
      setSockets(prev => prev.filter(s => s.id !== selectedElement.id));
    } else if (selectedElement.type === 'vertex') {
      // Usuń wierzchołek
      const newVertices = vertices.filter(v => v.id !== selectedElement.id);
      // Usuń wszystkie krawędzie związane z tym wierzchołkiem
      const newEdges = edges.filter(
        edge => edge.from !== selectedElement.id && edge.to !== selectedElement.id
      );
      setEdges(newEdges);
      // Usuń osierocone wierzchołki
      setVertices(removeOrphanedVertices(newVertices, newEdges));
    } else if (selectedElement.type === 'edge') {
      // Usuń krawędź
      const edgeToDelete = edges.find(e => e.id === selectedElement.id);
      if (!edgeToDelete) return;

      const newEdges = edges.filter(e => e.id !== selectedElement.id);
      setEdges(newEdges);

      if (edgeToDelete.fromType === 'vertex' || edgeToDelete.toType === 'vertex') {
        setVertices(prev => removeOrphanedVertices(prev, newEdges));
      }
    }

    // Usuń krawędzie związane z usuniętym obiektem
    if (selectedElement.type === 'device' || selectedElement.type === 'rack' || selectedElement.type === 'socket') {
      const newEdges = edges.filter(edge =>
        edge.fromDevice !== selectedElement.id &&
        edge.toDevice !== selectedElement.id
      );
      setEdges(newEdges);
    }

    setSelectedElement(null);
  };

  /* ===== EKSPORT DO OBRAZKA ===== */
  const exportToImage = () => {
    const stage = document.querySelector('.konvajs-content canvas');
    if (!stage) return;

    const dataURL = stage.toDataURL({
      mimeType: 'image/png',
      quality: 1,
      pixelRatio: 2 // wyższa rozdzielczość
    });

    const link = document.createElement('a');
    link.download = `plan-${floor?.title || 'sieci'}-${new Date().toISOString().slice(0,10)}.png`;
    link.href = dataURL;
    link.click();
  };

  /* ===== OBSŁUGA KLAWISZY ===== */
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (mode === MODES.DRAW && drawingState.startPoint) {
          finishDrawingManually();
        } else {
          setMode(MODES.SELECT);
          setSelectedElement(null);
        }
      }
      if (e.key === 'Delete' && selectedElement && mode !== MODES.EXPORT && mode !== MODES.CALIBRATE) {
        deleteSelected();
      }
      if (e.key === 'd' && e.ctrlKey) {
        e.preventDefault();
        setMode(MODES.DRAW);
        setDrawingState({ startPoint: null, currentLinePoints: null, tempVertices: [] });
      }
      if (e.key === 'm' && e.ctrlKey) {
        e.preventDefault();
        setMode(MODES.MOVE);
      }
      if (e.key === 's' && e.ctrlKey) {
        e.preventDefault();
        setMode(MODES.SELECT);
      }
      if (e.key === 'k' && e.ctrlKey) {
        e.preventDefault();
        setMode(MODES.CALIBRATE);
      }
      if (e.key === 'e' && e.ctrlKey) {
        e.preventDefault();
        setMode(MODES.EXPORT);
      }
      if (e.key === 'Enter' && mode === MODES.DRAW && drawingState.startPoint) {
        // Enter - zakończ rysowanie
        finishDrawingManually();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, drawingState, selectedElement]);

  /* ===== CZY TRYB EXPORT ===== */
  const isExportMode = mode === MODES.EXPORT;
  const isCalibrateMode = mode === MODES.CALIBRATE;

// Pobierz dane fizyczne z backendu
const loadPhysicalData = useCallback(() => {
  api.get(physicalUrl)
    .then((data) => {
      setFloor(data.floor);
      setDevices(data.devices);
      setRacks(data.racks);
      setSockets(data.sockets);
      setVertices(data.vertices);
      setEdges(data.edges);
      setScale(data.scale);
      setSocketCounter(data.socket_counter);
    })
    .catch(notifyError);
}, [physicalUrl, notifyError]);

useEffect(() => {
  loadPhysicalData();
}, [loadPhysicalData]);

// Inna osoba zapisała schemat tego piętra – wczytujemy jej wersję.
// (Moduł zapisuje całość przyciskiem "Zapisz"; edycja na żywo – po przebudowie modułu.)
const { canEdit } = useProjectLive() ?? {};
useLiveEvent("physical.changed", (message) => {
  if (String(message.floor) !== String(floorId) || message.by?.id === live.user?.id) return;
  loadPhysicalData();
  notify.info(t("live:physical_reloaded", { user: message.by?.username }));
});

// Zapisz dane fizyczne do backendu
const savePhysicalData = async () => {
  const physicalData = {
    devices,
    racks,
    sockets,
    vertices,
    edges,
    scale,
    socket_counter: socketCounter
  };

  try {
    const saved = await api.put(physicalUrl, physicalData);
    setEdges(saved.edges || []); // backend dolicza długości kabli (length_m)
    notify.success("Dane fizyczne zapisane!");
  } catch (err) {
    notifyError(err);
  }
};


const handleDownload = () => {
  if (!stageRef.current) return;
  exportWithBackground();
};

const exportWithBackground = () => {
  const stage = stageRef.current;

  const uri = stage.toDataURL({
    pixelRatio: 2,
    mimeType: 'image/png'
  });

  downloadURI(uri, `diagram-${projectId}.png`);
};


const downloadURI = (uri, name) => {
  const link = document.createElement('a');
  link.href = uri;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};


return (
  <PageLayout backTo={`/project/${projectId}/physical`} info={["physicalSelect:info_p1", "physicalSelect:info_p2"]}>

    <div className="FloorName">{floor?.title || "Physical diagram"}</div>

    {/* WSZYSTKO W JEDNYM diagram-wrapper */}
    <div className="diagram-wrapper">

      {/* LEWY PANEL - TYLKO DODAWANIE OBIEKTÓW */}
      <div className="left-panel">
        <div className="object-panel">
          <h3>Dodaj obiekt</h3>
          <div className="object-categories">
            <h4>Urządzenia:</h4>
            {DEVICE_TYPES.filter(d => d.category === 'device').map((d) => (
              <button key={d.type} onClick={() => addObject(d)} className="device-btn">
                <img src={d.icon} alt={d.type} className="device-icon" />
                {d.type}
              </button>
            ))}

            <h4>Infrastruktura:</h4>
            {DEVICE_TYPES.filter(d => d.category !== 'device').map((d) => (
              <button key={d.type} onClick={() => addObject(d)} className={`device-btn ${d.category}-btn`}>
                <img src={d.icon} alt={d.type} className="device-icon" />
                {d.type}
              </button>
            ))}

          {/* Zaznaczony element */}
          {selectedElement && mode !== MODES.EXPORT && mode !== MODES.CALIBRATE && (
            <div className="selected-info">
              <hr />
              <h4>Zaznaczony element</h4>
              <div className="selected-details">
                <p>
                  <strong>Typ:</strong>
                  {selectedElement.type === 'device' && ' Urządzenie'}
                  {selectedElement.type === 'rack' && ' Szafa rack'}
                  {selectedElement.type === 'socket' && ' Gniazdo ścienne'}
                  {selectedElement.type === 'vertex' && ' Wierzchołek'}
                  {selectedElement.type === 'edge' && ' Kabel'}
                </p>
                <button
                  onClick={deleteSelected}
                  className="delete-selected-btn"
                >
                  🗑 Usuń zaznaczone
                </button>
                <small>Lub naciśnij Delete</small>
              </div>
            </div>
          )}
          </div>
        </div>
      </div>

      {/* ŚRODKOWY BLOK - DIAGRAM */}
      <div className="diagram-main-area">
        <div className="floor-canvas">
          <Stage
            width={900}
            height={600}
            ref={stageRef}
            onClick={handleStageClick}
            onMouseMove={handleStageMouseMove}
            className={isExportMode ? "export-mode" : ""}
          >
            <Layer>
              <FloorBackground imageUrl={floorImage} />
            </Layer>

            {/* Linia kalibracji skali */}
            {isCalibrateMode && scale.calibrationPoints.length > 0 && (
              <Layer>
                {scale.calibrationPoints.map((point, index) => (
                  <Circle
                    key={`cal-${index}`}
                    x={point.x}
                    y={point.y}
                    radius={8}
                    fill="#e53e3e"
                    stroke="white"
                    strokeWidth={2}
                  />
                ))}
                {scale.calibrationPoints.length === 2 && (
                  <Line
                    points={[
                      scale.calibrationPoints[0].x,
                      scale.calibrationPoints[0].y,
                      scale.calibrationPoints[1].x,
                      scale.calibrationPoints[1].y
                    ]}
                    stroke="#e53e3e"
                    strokeWidth={3}
                    dash={[10, 5]}
                  />
                )}
                <Text
                  x={10}
                  y={10}
                  text="Kliknij dwa punkty o znanej odległości"
                  fontSize={16}
                  fill="#e53e3e"
                  fontStyle="bold"
                />
              </Layer>
            )}

            {/* Istniejące kable */}
            <Layer>
              {edges.map((edge) => {
                // Znajdź punkty początkowy i końcowy
                let startX, startY, endX, endY;

                if (edge.fromType === 'device' || edge.fromType === 'rack' || edge.fromType === 'socket') {
                  const obj = getAllObjects.find(o => o.id === edge.fromDevice);
                  if (obj) {
                    const size = getObjectSize(obj.category);
                    startX = obj.x + (size.width / 2);
                    startY = obj.y + (size.height / 2);
                  }
                } else {
                  const vertex = vertices.find(v => v.id === edge.from);
                  if (vertex) {
                    startX = vertex.x;
                    startY = vertex.y;
                  }
                }

                if (edge.toType === 'device' || edge.toType === 'rack' || edge.toType === 'socket') {
                  const obj = getAllObjects.find(o => o.id === edge.toDevice);
                  if (obj) {
                    const size = getObjectSize(obj.category);
                    endX = obj.x + (size.width / 2);
                    endY = obj.y + (size.height / 2);
                  }
                } else {
                  const vertex = vertices.find(v => v.id === edge.to);
                  if (vertex) {
                    endX = vertex.x;
                    endY = vertex.y;
                  }
                }

                if (!startX || !startY || !endX || !endY) return null;

                const isSelected = !isExportMode && selectedElement?.type === 'edge' &&
                                 selectedElement.id === edge.id;

                return (
                  <Line
                    key={edge.id}
                    points={[startX, startY, endX, endY]}
                    stroke={isSelected ? "#4299e1" : (isExportMode ? "#000" : "#2c5282")}
                    strokeWidth={isExportMode ? 4 : (isSelected ? 3 : 2)}
                    lineCap="round"
                    lineJoin="round"
                  />
                );
              })}

              {/* Tymczasowa linia podczas rysowania */}
              {!isExportMode && mode === MODES.DRAW && drawingState.currentLinePoints && (
                <Line
                  points={drawingState.currentLinePoints}
                  stroke="#4299e1"
                  strokeWidth={2}
                  dash={[5, 5]}
                />
              )}
            </Layer>

            {/* Stałe wierzchołki - widoczne tylko jeśli NIE jest tryb export */}
            {!isExportMode && (
              <Layer>
                {vertices.map((v) => {
                  const isSelected = selectedElement?.type === 'vertex' &&
                                   selectedElement.id === v.id;

                  return (
                    <Circle
                      key={v.id}
                      x={v.x}
                      y={v.y}
                      radius={isSelected ? 8 : 6}
                      fill={isSelected ? "#4299e1" : "#ed8936"}
                      stroke="white"
                      strokeWidth={2}
                      draggable={mode === MODES.MOVE}
                      onDragMove={(e) => {
                        const { x, y } = e.target.position();
                        setVertices((prev) =>
                          prev.map((p) =>
                            p.id === v.id ? { ...p, x, y } : p
                          )
                        );
                      }}
                    />
                  );
                })}
              </Layer>
            )}

            {/* Obiekty */}
            <Layer>
              {getAllObjects.map((obj) => {
                const isSelected = !isExportMode && selectedElement?.type === obj.category &&
                                 selectedElement.id === obj.id;

                return (
                  <DiagramNode
                    key={obj.id}
                    node={obj}
                    onMove={moveObject}
                    onConnect={handleObjectConnect}
                    onSelect={handleObjectSelect}
                    isSelected={isSelected}
                    mode={mode}
                    isExportMode={isExportMode}
                  />
                );
              })}
            </Layer>
          </Stage>
        </div>
      </div>

      {/* PRAWY PANEL - WSZYSTKIE KONTROLKI */}
      <div className="right-panel">
        <div className="object-panel">
          {/* Przełączniki trybów */}
          <div className="mode-selector">
            <h3>Tryb pracy</h3>
            <div className="mode-buttons">
              <button
                onClick={() => setMode(MODES.SELECT)}
                className={`mode-btn ${mode === MODES.SELECT ? 'active' : ''}`}
              >
                <div className="mode-icon">✓</div>
                <span>Zaznaczanie</span>
              </button>
              <button
                onClick={() => setMode(MODES.DRAW)}
                className={`mode-btn ${mode === MODES.DRAW ? 'active' : ''}`}
              >
                <div className="mode-icon">⎗</div>
                <span>Rysowanie</span>
              </button>
              <button
                onClick={() => setMode(MODES.MOVE)}
                className={`mode-btn ${mode === MODES.MOVE ? 'active' : ''}`}
              >
                <div className="mode-icon">⇄</div>
                <span>Przesuwanie</span>
              </button>
              <button
                onClick={() => setMode(MODES.CALIBRATE)}
                className={`mode-btn ${mode === MODES.CALIBRATE ? 'active' : ''} calibrate-btn`}
              >
                <div className="mode-icon">📏</div>
                <span>Kalibracja</span>
              </button>
              <button
                onClick={() => {
                    setMode(MODES.EXPORT);
                    handleDownload(); // Wywołaj eksport od razu
                  }}
                  className={`mode-btn ${mode === MODES.EXPORT ? 'active' : ''} export-btn`}
                  title="Eksportuj diagram do PNG"
                >
                <div className="mode-icon">📷</div>
                <span>Export</span>
              </button>
              {canEdit && (
                <button
                  onClick={savePhysicalData}
                  className={`mode-btn export-btn`}
                >
                  <div className="mode-icon">💾</div>
                  <span>Zapisz</span>
                </button>
              )}
            </div>

            <div className="mode-info">
              <p>
                <strong>Aktualny tryb:</strong>
                {mode === MODES.SELECT && ' Zaznaczanie'}
                {mode === MODES.DRAW && ' Rysowanie kabli'}
                {mode === MODES.MOVE && ' Przesuwanie'}
                {mode === MODES.CALIBRATE && ' Kalibracja skali'}
                {mode === MODES.EXPORT && ' Do pobrania'}
              </p>

              {mode === MODES.DRAW && drawingState.startPoint && (
                <p className="drawing-active">
                  <strong>Rysuję kabel...</strong><br/>
                  ESC - anuluj | Enter - zakończ
                </p>
              )}

              {scale.isCalibrated && (
                <p className="scale-info">
                  <strong>Skala:</strong> 1m = {scale.ratio.toFixed(0)}px
                </p>
              )}
            </div>
          </div>

          <hr />

          {/* Przycisk zakończenia rysowania */}
          {mode === MODES.DRAW && drawingState.startPoint && (
            <div className="drawing-controls">
              <hr />
              <h4>Rysowanie aktywne</h4>
              <button
                onClick={finishDrawingManually}
                className="finish-drawing-btn"
              >
                ✓ Zakończ rysowanie
              </button>
              <small>Lub naciśnij Enter</small>
            </div>
          )}

          {/* Informacja o kalibracji */}
          {mode === MODES.CALIBRATE && (
            <div className="calibration-info">
              <hr />
              <h4>Kalibracja skali</h4>
              <p>Kliknij na planie w dwa punkty o znanej odległości.</p>
              <p>Po drugim kliknięciu podaj odległość w metrach.</p>
              <button
                onClick={() => {
                  setScale(prev => ({ ...prev, calibrationPoints: [] }));
                  setMode(MODES.SELECT);
                }}
                className="cancel-calibration-btn"
              >
                ✗ Anuluj kalibrację
              </button>
            </div>
          )}

          {/* Statystyki z długością kabli */}
          <div className="stats">
            <h4>Statystyki:</h4>
            <div className="stats-grid">
              <div className="stat-item">
                <div className="stat-value">{stats.devices}</div>
                <div className="stat-label">Urządzeń</div>
              </div>
              <div className="stat-item">
                <div className="stat-value">{stats.racks}</div>
                <div className="stat-label">Szaf</div>
              </div>
              <div className="stat-item">
                <div className="stat-value">{stats.sockets}</div>
                <div className="stat-label">Gniazd</div>
              </div>
              <div className="stat-item">
                <div className="stat-value">{stats.cables}</div>
                <div className="stat-label">Kabli</div>
              </div>
              {stats.totalCableLength && (
                <div className="stat-item full-width">
                  <div className="stat-value">{stats.totalCableLength}m</div>
                  <div className="stat-label">Łączna długość kabli</div>
                </div>
              )}
            </div>
          </div>

          {/* Skala */}
          {scale.isCalibrated && (
            <div className="scale-display">
              <h4>Skala planu</h4>
              <p>1 metr = {scale.ratio.toFixed(0)} pikseli</p>
              <p>Kalibrowano: {scale.realDistance}m = {scale.pixelDistance.toFixed(0)}px</p>
              <button
                onClick={() => setMode(MODES.CALIBRATE)}
                className="recalibrate-btn"
              >
                ↻ Przebrób skalę
              </button>
            </div>
          )}

        </div>
      </div>

    </div>
  </PageLayout>
);}

export default PhysicalDiagram;
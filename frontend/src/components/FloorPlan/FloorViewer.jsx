import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { mediaUrl } from "../../api/client";
import { notify } from "../../ui/notify";
import { floorSize, formatMeters, levelLabel, pixelDistance } from "./buildingsModel";

// Podgląd planu piętra z ustawianiem skali: dwa kliknięcia na planie + odległość w metrach.
// Skala zapisana przy piętrze (w pikselach oryginalnego obrazu) jest dostępna dla innych modułów.
const FloorViewer = ({ projectId, building, floors, index, canEdit, onIndex, onClose, onEdit, onDelete, onSaveScale }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const floor = floors[index];
  const [natural, setNatural] = useState(null);
  const [calibrating, setCalibrating] = useState(false);
  const [points, setPoints] = useState([]);
  const [distance, setDistance] = useState("");

  const width = floor?.image_width || natural?.width;
  const height = floor?.image_height || natural?.height;

  // przy zmianie piętra kończymy kalibrację
  useEffect(() => {
    setCalibrating(false);
    setPoints([]);
    setDistance("");
    setNatural(null);
  }, [floor?.floor_id]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.("input")) return;
      if (e.key === "Escape") {
        if (calibrating) setCalibrating(false);
        else onClose();
      }
      if (e.key === "ArrowLeft" && index > 0) onIndex(index - 1);
      if (e.key === "ArrowRight" && index < floors.length - 1) onIndex(index + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [calibrating, index, floors.length, onClose, onIndex]);

  if (!floor) return null;

  const size = floorSize({ ...floor, image_width: width, image_height: height });
  const lang = i18n.language;
  const shown = calibrating ? points : floor.scale?.points ?? [];
  const marker = width ? Math.max(width, height) / 140 : 6;

  const startCalibration = () => {
    setPoints([]);
    setDistance("");
    setCalibrating(true);
  };

  const onPlanClick = (e) => {
    if (!calibrating || !width || points.length >= 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const point = [
      Math.round(((e.clientX - rect.left) / rect.width) * width * 10) / 10,
      Math.round(((e.clientY - rect.top) / rect.height) * height * 10) / 10,
    ];
    setPoints((prev) => [...prev, point]);
  };

  const saveScale = async () => {
    const meters = parseFloat(String(distance).replace(",", "."));
    if (!(meters > 0)) {
      notify.warning(t("floorplan:scale_distance_required"));
      return;
    }
    if (pixelDistance(points[0], points[1]) < 5) {
      notify.warning(t("floorplan:scale_points_close"));
      return;
    }
    const saved = await onSaveScale(floor, { points, distance_m: meters });
    if (saved) setCalibrating(false);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal floor-viewer" onClick={(e) => e.stopPropagation()}>
        <button className="btn-ghost btn-icon modal-close" onClick={onClose} aria-label={t("common:close")}>✕</button>

        <div className="viewer-header">
          <span className="badge accent">{levelLabel(floor.level, t)}</span>
          <div>
            <h3>{floor.title}</h3>
            <span className="muted">
              {building.name}
              {width ? ` · ${width} × ${height} px` : ""}
            </span>
          </div>
          <div className="viewer-size">
            {size ? (
              <>
                <strong>{formatMeters(size.width, lang)} × {formatMeters(size.height, lang)} m</strong>
                <span className="muted">
                  {t("floorplan:scale_info", { area: formatMeters(size.area, lang), ratio: formatMeters(floor.scale.px_per_m, lang) })}
                </span>
              </>
            ) : (
              <span className="badge muted">{t("floorplan:no_scale")}</span>
            )}
          </div>
        </div>

        <div className={`viewer-stage ${calibrating ? "calibrating" : ""}`}>
          <div className="viewer-plan">
            <img
              src={mediaUrl(floor.image)}
              alt={floor.title}
              onLoad={(e) => setNatural({ width: e.target.naturalWidth, height: e.target.naturalHeight })}
            />
            {width > 0 && (
              <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" onClick={onPlanClick}>
                {shown.length === 2 && (
                  <line x1={shown[0][0]} y1={shown[0][1]} x2={shown[1][0]} y2={shown[1][1]}
                    className="scale-line" vectorEffect="non-scaling-stroke" />
                )}
                {shown.map(([x, y], i) => (
                  <circle key={i} cx={x} cy={y} r={marker} className="scale-point" vectorEffect="non-scaling-stroke" />
                ))}
                {!calibrating && shown.length === 2 && (
                  <text x={(shown[0][0] + shown[1][0]) / 2} y={(shown[0][1] + shown[1][1]) / 2 - marker * 1.6}
                    fontSize={marker * 3} className="scale-label" textAnchor="middle">
                    {formatMeters(floor.scale.distance_m, lang)} m
                  </text>
                )}
              </svg>
            )}
          </div>
        </div>

        {calibrating ? (
          <div className="calibration-bar">
            <span className="calibration-step">
              {points.length < 2 ? t("floorplan:scale_click", { n: points.length + 1 }) : t("floorplan:scale_enter")}
            </span>
            {points.length === 2 && (
              <label className="calibration-distance">
                <input type="number" min="0" step="0.01" value={distance} autoFocus
                  onChange={(e) => setDistance(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && saveScale()}
                  aria-label={t("floorplan:scale_distance")} />
                <span>m</span>
              </label>
            )}
            <div className="actions">
              {points.length > 0 && (
                <button className="btn-ghost btn-sm" onClick={() => setPoints([])}>{t("floorplan:scale_again")}</button>
              )}
              <button className="btn-ghost btn-sm" onClick={() => setCalibrating(false)}>{t("common:cancel")}</button>
              {points.length === 2 && (
                <button className="btn-primary btn-sm" onClick={saveScale}>{t("floorplan:scale_save")}</button>
              )}
            </div>
          </div>
        ) : (
          <div className="viewer-actions">
            <div className="actions">
              <button className="btn-sm" disabled={index === 0} onClick={() => onIndex(index - 1)}>
                ← {t("floorplan:prevFloor")}
              </button>
              <span className="muted viewer-counter">{index + 1} / {floors.length}</span>
              <button className="btn-sm" disabled={index === floors.length - 1} onClick={() => onIndex(index + 1)}>
                {t("floorplan:nextFloor")} →
              </button>
            </div>
            <div className="actions">
              {canEdit && (
                <>
                  <button className="btn-sm" onClick={startCalibration} disabled={!width}>
                    📏 {floor.scale ? t("floorplan:scale_change") : t("floorplan:scale_set")}
                  </button>
                  {floor.scale && (
                    <button className="btn-sm btn-ghost" onClick={() => onSaveScale(floor, null)}>
                      {t("floorplan:scale_remove")}
                    </button>
                  )}
                  <button className="btn-sm" onClick={() => onEdit(floor)}>{t("floorplan:edit")}</button>
                  <button className="btn-sm btn-danger" onClick={() => onDelete(floor)}>{t("common:delete")}</button>
                </>
              )}
              <button className="btn-sm btn-primary"
                onClick={() => navigate(`/project/${projectId}/building/${building.building_id}/floor/${floor.floor_id}/physical`)}>
                {t("floorplan:open_physical")} →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default FloorViewer;

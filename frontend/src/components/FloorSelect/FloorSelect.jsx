import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import { mediaUrl } from "../../api/client";
import { useApiError } from "../../hooks/useApiError";
import useBuildings from "../FloorPlan/useBuildings";
import { floorSize, formatMeters, levelLabel, sortFloors } from "../FloorPlan/buildingsModel";
import "../FloorPlan/Buildings.css";

// Wybór piętra przed otwarciem edytora: schematu fizycznego (mode="physical") lub planu WiFi (mode="wifi").
const MODES = {
  physical: { ns: "physicalSelect" },
  wifi: { ns: "wifiSelect" },
};

const FloorSelect = ({ mode }) => {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const handleError = useApiError();
  const [error, setError] = useState(null);
  const { buildings, loaded } = useBuildings(id, { onError: (err) => setError(handleError(err)) });
  const { ns } = MODES[mode];

  return (
    <PageLayout backTo={`/project/${id}`} info={[`${ns}:info_p1`, `${ns}:info_p2`]}>
      <main className="main-content buildings-main">
        <div className="buildings-page">
          <div className="buildings-header">
            <h1>{t(`${ns}:title`)}</h1>
            <button className="btn-ghost" onClick={() => navigate(`/project/${id}/floor-plan`)}>
              {t("floorplan:manage_buildings")}
            </button>
          </div>

          {error && <div className="error-text">{error}</div>}
          {loaded && buildings.length === 0 && !error && (
            <p className="card empty-state">{t(`${ns}:noBuildings`)}</p>
          )}

          <div className="buildings-list">
            {buildings.map(({ building_id, name, description, floors = [] }) => (
              <section key={building_id} className="card building-section">
                <div className="building-header">
                  <div className="building-heading">
                    <span className="building-icon" aria-hidden="true">🏢</span>
                    <div>
                      <h2 className="building-title">{name}</h2>
                      {description && <span className="muted building-meta">{description}</span>}
                    </div>
                  </div>
                </div>

                <div className="floor-grid">
                  {floors.length === 0 ? (
                    <p className="muted">{t(`${ns}:noFloors`)}</p>
                  ) : (
                    sortFloors(floors).map((floor) => {
                      const size = floorSize(floor);
                      return (
                        <button
                          key={floor.floor_id}
                          type="button"
                          className="floor-tile selectable"
                          onClick={() => navigate(`/project/${id}/building/${building_id}/floor/${floor.floor_id}/${mode}`)}
                        >
                          <span className="floor-thumb">
                            <img src={mediaUrl(floor.image)} alt="" loading="lazy" />
                            <span className="badge accent floor-level">{levelLabel(floor.level, t)}</span>
                          </span>
                          <span className="floor-title">{floor.title}</span>
                          {size && (
                            <span className="floor-meta">
                              📏 {formatMeters(size.width, i18n.language)} × {formatMeters(size.height, i18n.language)} m
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </section>
            ))}
          </div>
        </div>
      </main>
    </PageLayout>
  );
};

export default FloorSelect;

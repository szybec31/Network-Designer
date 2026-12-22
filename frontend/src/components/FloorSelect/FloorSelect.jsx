import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import { api, mediaUrl } from "../../api/client";
import { useApiError } from "../../hooks/useApiError";
import "../FloorPlan/Buildings.css";
import { useLiveEvent } from "../../live/ProjectLive";

// Wybór piętra przed otwarciem edytora: schematu fizycznego (mode="physical") lub planu WiFi (mode="wifi").
const MODES = {
  physical: { ns: "physicalSelect" },
  wifi: { ns: "wifiSelect" },
};

const FloorSelect = ({ mode }) => {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const handleError = useApiError();
  const [buildings, setBuildings] = useState([]);
  const [error, setError] = useState(null);
  const { ns } = MODES[mode];

  const fetchBuildings = useCallback(() => {
    api.get(`/api/projects/${id}/buildings/`)
      .then(setBuildings)
      .catch((err) => setError(handleError(err)));
  }, [id, handleError]);

  useEffect(() => {
    fetchBuildings();
  }, [fetchBuildings]);
  useLiveEvent("buildings.changed", fetchBuildings);

  return (
    <PageLayout backTo={`/project/${id}`} info={[`${ns}:info_p1`, `${ns}:info_p2`]}>
      <main className="main-content">
        <div className="buildings-page">
          <div className="buildings-header">
            <h1>{t(`${ns}:title`)}</h1>
          </div>

          {error && <div className="error-text">{error}</div>}
          {buildings.length === 0 && !error && <p className="empty-state">{t(`${ns}:noBuildings`)}</p>}

          <div className="buildings-list">
            {buildings.map(({ building_id, name, floors = [] }) => (
              <section key={building_id} className="card building-section">
                <div className="building-header">
                  <h2 className="building-title">{name}</h2>
                </div>

                <div className="floor-grid">
                  {floors.length === 0 ? (
                    <p className="empty-state">{t(`${ns}:noFloors`)}</p>
                  ) : (
                    floors.map((floor) => (
                      <div
                        key={floor.floor_id}
                        className="floor-tile selectable"
                        onClick={() => navigate(`/project/${id}/building/${building_id}/floor/${floor.floor_id}/${mode}`)}
                      >
                        <img src={mediaUrl(floor.image)} alt={floor.title} />
                        <div className="floor-title">{floor.title}</div>
                      </div>
                    ))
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

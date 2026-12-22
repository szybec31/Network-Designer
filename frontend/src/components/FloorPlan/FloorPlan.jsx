import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import PageLayout from "../Layout/PageLayout";
import { api, mediaUrl } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import "./Buildings.css";
import { confirmDelete, notify } from "../../ui/notify";
import { useLiveEvent, useProjectLive } from "../../live/ProjectLive";

// Budynki projektu i plany ich pięter (obrazy).
const FloorPlansPage = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const notifyError = useApiNotify();

  const [buildings, setBuildings] = useState([]);
  const [buildingName, setBuildingName] = useState("");

  const [activeBuildingId, setActiveBuildingId] = useState(null);
  const [floorTitle, setFloorTitle] = useState("");
  const [floorImage, setFloorImage] = useState(null);
  const [loading, setLoading] = useState(false);

  // podgląd planu piętra: budynek + indeks piętra
  const [preview, setPreview] = useState(null);
  const previewBuilding = preview && buildings.find((b) => b.building_id === preview.buildingId);
  const previewFloors = previewBuilding?.floors || [];
  const selectedPlan = preview ? previewFloors[preview.index] : null;

  const buildingsUrl = `/api/projects/${id}/buildings/`;

  const fetchBuildings = useCallback(() => {
    api.get(buildingsUrl).then(setBuildings).catch(notifyError);
  }, [buildingsUrl, notifyError]);

  useEffect(() => {
    fetchBuildings();
  }, [fetchBuildings]);

  // budynki i piętra zmienione przez inną osobę w projekcie
  const { canEdit } = useProjectLive() ?? {};
  useLiveEvent("buildings.changed", fetchBuildings);

  const updateBuilding = (buildingId, update) =>
    setBuildings((prev) => prev.map((b) => (b.building_id === buildingId ? update(b) : b)));

  const handleAddBuilding = async (e) => {
    e.preventDefault();
    if (!buildingName.trim()) {
      notify.warning(t("floorplan:buildingNameRequired"));
      return;
    }
    try {
      const building = await api.post(buildingsUrl, { name: buildingName.trim() });
      setBuildings((prev) => [...prev, { ...building, floors: [] }]);
      setBuildingName("");
    } catch (err) {
      notifyError(err);
    }
  };

  const resetFloorForm = () => {
    setActiveBuildingId(null);
    setFloorTitle("");
    setFloorImage(null);
  };

  const handleAddFloor = async (e, buildingId) => {
    e.preventDefault();
    if (!floorTitle.trim()) {
      notify.warning(t("floorplan:floorTitleRequired"));
      return;
    }
    if (!floorImage) {
      notify.warning(t("floorplan:floorImageRequired"));
      return;
    }

    const formData = new FormData();
    formData.append("title", floorTitle.trim());
    formData.append("image", floorImage);

    setLoading(true);
    try {
      const floor = await api.post(`${buildingsUrl}${buildingId}/floors/`, formData);
      updateBuilding(buildingId, (b) => ({ ...b, floors: [...(b.floors || []), floor] }));
      resetFloorForm();
    } catch (err) {
      notifyError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteBuilding = async (buildingId) => {
    if (!(await confirmDelete(t("floorplan:confirmDeleteBuilding")))) return;
    try {
      await api.delete(`${buildingsUrl}${buildingId}/`);
      setBuildings((prev) => prev.filter((b) => b.building_id !== buildingId));
    } catch (err) {
      notifyError(err);
    }
  };

  const handleDeleteFloor = async (floorId, buildingId) => {
    if (!(await confirmDelete(t("floorplan:confirmDeleteFloor")))) return;
    try {
      await api.delete(`${buildingsUrl}${buildingId}/floors/${floorId}/`);
      updateBuilding(buildingId, (b) => ({ ...b, floors: b.floors.filter((f) => f.floor_id !== floorId) }));
    } catch (err) {
      notifyError(err);
    }
  };

  const closePreview = () => setPreview(null);
  const goPrevFloor = () => setPreview((p) => ({ ...p, index: Math.max(0, p.index - 1) }));
  const goNextFloor = () => setPreview((p) => ({ ...p, index: Math.min(previewFloors.length - 1, p.index + 1) }));

  /* =========================
     RENDER
  ========================= */
  return (
    <PageLayout backTo={`/project/${id}`} info={["floorplan:info_p1", "floorplan:info_p2"]}>
      <main className="main-content">
        <div className="buildings-page">
          <div className="buildings-header">
            <h1>{t("floorplan:title")}</h1>

            {/* =========================
                PANEL DODAWANIA BUDYNKU
            ========================= */}
            {canEdit && (
              <div className="add-building-panel">
                <form className="add-building-form" onSubmit={handleAddBuilding}>
                  <input
                    placeholder={t("floorplan:buildingPlaceholder")}
                    value={buildingName}
                    onChange={(e) => setBuildingName(e.target.value)}
                  />
                  <button type="submit" className="btn-primary">+ {t("floorplan:addBuildingBtn")}</button>
                </form>
              </div>
            )}
          </div>

          <div className="buildings-list">
            {buildings.length === 0 && (
              <p className="empty-state">{t("floorplan:noBuildings")}</p>
            )}

            {buildings.map((building) => (
              <section
                key={building.building_id}
                className="card building-section"
              >
                <div className="building-header">
                  <h2 className="building-title">{building.name}</h2>

                  {canEdit && (
                    <button
                      className="btn-danger btn-sm"
                      onClick={() => handleDeleteBuilding(building.building_id)}
                    >
                      {t("floorplan:deleteBuildingBtn")}
                    </button>
                  )}
                </div>

                <div className="floor-grid">
                  {(building.floors || []).map((plan, index) => (
                    <div
                      key={plan.floor_id}
                      className="floor-tile selectable"
                      onClick={() => setPreview({ buildingId: building.building_id, index })}
                    >
                      {canEdit && (
                        <button
                          className="btn-danger btn-icon floor-delete"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteFloor(plan.floor_id, building.building_id);
                          }}
                        >
                          ✕
                        </button>
                      )}
                      <img
                        src={mediaUrl(plan.image)}
                        alt={plan.title}
                      />
                      <div className="floor-title">{plan.title}</div>
                    </div>
                  ))}

                  {canEdit && (
                    <div className="floor-tile add-floor-tile">
                      {activeBuildingId === building.building_id ? (
                        <form
                          className="inline-floor-form"
                          onSubmit={(e) => handleAddFloor(e, building.building_id)}
                        >
                          <input
                            placeholder={t("floorplan:floorPlaceholder")}
                            value={floorTitle}
                            onChange={(e) => setFloorTitle(e.target.value)}
                          />

                          <input
                            type="file"
                            accept="image/png,image/jpeg"
                            onChange={(e) => setFloorImage(e.target.files[0])}
                          />

                          <div className="form-actions">
                            <button type="button" className="btn-ghost" onClick={resetFloorForm}>
                              ✕
                            </button>
                            <button type="submit" className="btn-primary" disabled={loading}>
                              ✓
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div
                          className="add-floor-trigger"
                          onClick={() =>
                            setActiveBuildingId(building.building_id)
                          }
                        >
                          <span>+</span>
                          <p>{t("floorplan:addFloorBtn")}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>
            ))}
          </div>
        </div>

        {/* =========================
            MODAL PODGLĄDU
        ========================= */}
        {selectedPlan && (
          <div
            className="modal-backdrop"
            onClick={closePreview}
          >
            <div
              className="modal preview-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={mediaUrl(selectedPlan.image)}
                alt={selectedPlan.title}
                className="modal-image"
              />
              <div className="modal-title">
                {selectedPlan.title}
              </div>
              <button
                className="btn-ghost btn-icon modal-close"
                onClick={closePreview}
              >
                ✕
              </button>

              <div className="modal-nav">
                <button
                  onClick={goPrevFloor}
                  disabled={preview.index === 0}
                >
                  ← {t("floorplan:prevFloor")}
                </button>

                <button
                  onClick={goNextFloor}
                  disabled={preview.index === previewFloors.length - 1}
                >
                  {t("floorplan:nextFloor")} →
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </PageLayout>
  );
};

export default FloorPlansPage;
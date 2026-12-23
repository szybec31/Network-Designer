import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import PageLayout from "../Layout/PageLayout";
import { api, mediaUrl } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import { confirmDelete, notify } from "../../ui/notify";
import { useProjectLive } from "../../live/ProjectLive";
import FloorForm from "./FloorForm";
import FloorViewer from "./FloorViewer";
import useBuildings from "./useBuildings";
import { floorSize, formatMeters, levelLabel, nextLevel, sortFloors } from "./buildingsModel";
import "./Buildings.css";

const EMPTY_BUILDING = { name: "", description: "" };

/** Formularz nazwy i opisu budynku (dodawanie i edycja). */
const BuildingFields = ({ value, onChange, onSubmit, onCancel, submitLabel, autoFocus }) => {
  const { t } = useTranslation();
  return (
    <form className="building-form" onSubmit={onSubmit}>
      <input value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })}
        placeholder={t("floorplan:buildingPlaceholder")} maxLength={150} autoFocus={autoFocus}
        aria-label={t("floorplan:building_name")} />
      <input value={value.description} onChange={(e) => onChange({ ...value, description: e.target.value })}
        placeholder={t("floorplan:descriptionPlaceholder")} maxLength={300} className="building-description-input"
        aria-label={t("floorplan:building_description")} />
      <div className="actions">
        {onCancel && <button type="button" className="btn-ghost" onClick={onCancel}>{t("common:cancel")}</button>}
        <button type="submit" className="btn-primary">{submitLabel}</button>
      </div>
    </form>
  );
};

// Budynki projektu i plany ich pięter. Piętra mają kondygnację i skalę (metry), dzięki czemu
// inne moduły (tory kablowe, Wi-Fi, grupy robocze) mogą korzystać z planów i wymiarów.
const FloorPlansPage = () => {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const notifyError = useApiNotify();
  const { canEdit } = useProjectLive() ?? {};
  const { buildings, setBuildings, loaded } = useBuildings(id, { onError: notifyError });

  const [newBuilding, setNewBuilding] = useState(EMPTY_BUILDING);
  const [editingBuilding, setEditingBuilding] = useState(null); // { id, name, description }
  const [floorForm, setFloorForm] = useState(null); // { building, floor | null }
  const [viewer, setViewer] = useState(null); // { buildingId, floorId }

  const buildingsUrl = `/api/projects/${id}/buildings/`;
  const floorsUrl = (buildingId) => `${buildingsUrl}${buildingId}/floors/`;

  const replaceBuilding = (buildingId, update) =>
    setBuildings((prev) => prev.map((b) => (b.building_id === buildingId ? update(b) : b)));
  const replaceFloor = (buildingId, floor) =>
    replaceBuilding(buildingId, (b) => ({
      ...b,
      floors: sortFloors((b.floors ?? []).map((f) => (f.floor_id === floor.floor_id ? floor : f))),
    }));

  // --- budynki ---
  const addBuilding = async (e) => {
    e.preventDefault();
    if (!newBuilding.name.trim()) {
      notify.warning(t("floorplan:buildingNameRequired"));
      return;
    }
    try {
      const building = await api.post(buildingsUrl, {
        name: newBuilding.name.trim(),
        description: newBuilding.description.trim(),
      });
      setBuildings((prev) => [...prev, { ...building, floors: [] }]);
      setNewBuilding(EMPTY_BUILDING);
    } catch (err) {
      notifyError(err);
    }
  };

  const saveBuilding = async (e) => {
    e.preventDefault();
    if (!editingBuilding.name.trim()) {
      notify.warning(t("floorplan:buildingNameRequired"));
      return;
    }
    try {
      const saved = await api.patch(`${buildingsUrl}${editingBuilding.id}/`, {
        name: editingBuilding.name.trim(),
        description: editingBuilding.description.trim(),
      });
      replaceBuilding(editingBuilding.id, (b) => ({ ...b, ...saved }));
      setEditingBuilding(null);
    } catch (err) {
      notifyError(err);
    }
  };

  const deleteBuilding = async (building) => {
    const floors = building.floors?.length ?? 0;
    const message = floors
      ? t("floorplan:confirmDeleteBuilding", { name: building.name, count: floors })
      : t("floorplan:confirmDeleteBuildingEmpty", { name: building.name });
    if (!(await confirmDelete(message))) return;
    try {
      await api.delete(`${buildingsUrl}${building.building_id}/`);
      setBuildings((prev) => prev.filter((b) => b.building_id !== building.building_id));
    } catch (err) {
      notifyError(err);
    }
  };

  // --- piętra ---
  const saveFloor = async ({ title, level, image }) => {
    const { building, floor } = floorForm;
    const form = new FormData();
    form.append("title", title);
    form.append("level", String(level));
    if (image) form.append("image", image);
    try {
      if (floor) {
        const saved = await api.patch(`${floorsUrl(building.building_id)}${floor.floor_id}/`, form);
        replaceFloor(building.building_id, saved);
        if (image && floor.scale) notify.info(t("floorplan:scale_reset"));
      } else {
        const saved = await api.post(floorsUrl(building.building_id), form);
        replaceBuilding(building.building_id, (b) => ({ ...b, floors: sortFloors([...(b.floors ?? []), saved]) }));
        notify.success(t("floorplan:floor_added", { title }));
      }
      setFloorForm(null);
    } catch (err) {
      notifyError(err);
    }
  };

  const deleteFloor = async (building, floor) => {
    if (!(await confirmDelete(t("floorplan:confirmDeleteFloor", { title: floor.title })))) return;
    try {
      await api.delete(`${floorsUrl(building.building_id)}${floor.floor_id}/`);
      replaceBuilding(building.building_id, (b) => ({ ...b, floors: b.floors.filter((f) => f.floor_id !== floor.floor_id) }));
      setViewer(null);
    } catch (err) {
      notifyError(err);
    }
  };

  const saveScale = async (building, floor, scale) => {
    try {
      const saved = await api.patch(`${floorsUrl(building.building_id)}${floor.floor_id}/`, { scale });
      // wynik (wymiary w metrach) widać od razu w podglądzie – bez dodatkowego powiadomienia
      replaceFloor(building.building_id, saved);
      return true;
    } catch (err) {
      notifyError(err);
      return false;
    }
  };

  // --- widok ---
  const lang = i18n.language;
  const allFloors = buildings.flatMap((b) => b.floors ?? []);
  const stats = {
    buildings: buildings.length,
    floors: allFloors.length,
    scaled: allFloors.filter((f) => f.scale).length,
    area: allFloors.reduce((sum, f) => sum + (floorSize(f)?.area ?? 0), 0),
  };

  const viewerBuilding = viewer && buildings.find((b) => b.building_id === viewer.buildingId);
  const viewerFloors = viewerBuilding ? sortFloors(viewerBuilding.floors) : [];
  const viewerIndex = viewerFloors.findIndex((f) => f.floor_id === viewer?.floorId);

  return (
    <PageLayout backTo={`/project/${id}`} info={["floorplan:info_p1", "floorplan:info_p2"]}>
      <main className="main-content buildings-main">
        <div className="buildings-page">
          <section className="card buildings-intro">
            <div className="buildings-intro-text">
              <h2>{t("floorplan:title")}</h2>
              <p className="muted">{t("floorplan:subtitle")}</p>
            </div>
            <div className="stat-row buildings-stats">
              <div className="stat-tile">
                <span className="stat-value">{stats.buildings}</span>
                <span className="stat-label">{t("floorplan:stat_buildings")}</span>
              </div>
              <div className="stat-tile">
                <span className="stat-value">{stats.floors}</span>
                <span className="stat-label">{t("floorplan:stat_floors")}</span>
              </div>
              <div className="stat-tile">
                <span className="stat-value">{stats.scaled}/{stats.floors}</span>
                <span className="stat-label">{t("floorplan:stat_scaled")}</span>
              </div>
              <div className="stat-tile">
                <span className="stat-value">{stats.area ? `${formatMeters(stats.area, lang)} m²` : "—"}</span>
                <span className="stat-label">{t("floorplan:stat_area")}</span>
              </div>
            </div>
            {canEdit && (
              <div className="add-building">
                <span className="section-label">{t("floorplan:addBuildingBtn")}</span>
                <BuildingFields value={newBuilding} onChange={setNewBuilding} onSubmit={addBuilding}
                  submitLabel={`+ ${t("floorplan:addBuildingBtn")}`} />
              </div>
            )}
          </section>

          {loaded && buildings.length === 0 && (
            <div className="card empty-state">
              <p>{t(canEdit ? "floorplan:noBuildings" : "floorplan:noBuildings_viewer")}</p>
            </div>
          )}

          <div className="buildings-list">
            {buildings.map((building) => {
              const floors = sortFloors(building.floors);
              const isEditing = editingBuilding?.id === building.building_id;
              return (
                <section key={building.building_id} className="card building-section">
                  <div className="building-header">
                    {isEditing ? (
                      <BuildingFields value={editingBuilding} autoFocus
                        onChange={(value) => setEditingBuilding({ ...editingBuilding, ...value })}
                        onSubmit={saveBuilding} onCancel={() => setEditingBuilding(null)} submitLabel={t("common:save")} />
                    ) : (
                      <>
                        <div className="building-heading">
                          <span className="building-icon" aria-hidden="true">🏢</span>
                          <div>
                            <h2 className="building-title">{building.name}</h2>
                            <span className="muted building-meta">
                              {building.description ? `${building.description} · ` : ""}
                              {t("floorplan:floor_count", { count: floors.length })}
                            </span>
                          </div>
                        </div>
                        {canEdit && (
                          <div className="actions">
                            <button className="btn-sm btn-ghost"
                              onClick={() => setEditingBuilding({ id: building.building_id, name: building.name, description: building.description ?? "" })}>
                              {t("floorplan:edit")}
                            </button>
                            <button className="btn-sm btn-danger" onClick={() => deleteBuilding(building)}>
                              {t("floorplan:deleteBuildingBtn")}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <div className="floor-grid">
                    {floors.map((floor) => {
                      const size = floorSize(floor);
                      return (
                        <button key={floor.floor_id} type="button" className="floor-tile selectable"
                          onClick={() => setViewer({ buildingId: building.building_id, floorId: floor.floor_id })}>
                          <span className="floor-thumb">
                            <img src={mediaUrl(floor.image)} alt="" loading="lazy" />
                            <span className="badge accent floor-level">{levelLabel(floor.level, t)}</span>
                          </span>
                          <span className="floor-title">{floor.title}</span>
                          <span className="floor-meta">
                            {size ? (
                              <>📏 {formatMeters(size.width, lang)} × {formatMeters(size.height, lang)} m</>
                            ) : (
                              <span className="muted">{t("floorplan:no_scale")}</span>
                            )}
                          </span>
                        </button>
                      );
                    })}

                    {canEdit && (
                      <button type="button" className="floor-tile add-floor-tile"
                        onClick={() => setFloorForm({ building, floor: null })}>
                        <span className="add-floor-plus">+</span>
                        <span>{t("floorplan:addFloorBtn")}</span>
                        <span className="muted">{levelLabel(nextLevel(floors), t)}</span>
                      </button>
                    )}
                    {!canEdit && floors.length === 0 && <p className="muted">{t("floorplan:noFloors")}</p>}
                  </div>
                </section>
              );
            })}
          </div>
        </div>

        {floorForm && (
          <FloorForm
            isNew={!floorForm.floor}
            buildingName={floorForm.building.name}
            initial={floorForm.floor ?? { title: "", level: nextLevel(floorForm.building.floors) }}
            onSave={saveFloor}
            onClose={() => setFloorForm(null)}
          />
        )}

        {viewerBuilding && viewerIndex >= 0 && !floorForm && (
          <FloorViewer
            projectId={id}
            building={viewerBuilding}
            floors={viewerFloors}
            index={viewerIndex}
            canEdit={canEdit}
            onIndex={(index) => setViewer({ buildingId: viewerBuilding.building_id, floorId: viewerFloors[index].floor_id })}
            onClose={() => setViewer(null)}
            onEdit={(floor) => setFloorForm({ building: viewerBuilding, floor })}
            onDelete={(floor) => deleteFloor(viewerBuilding, floor)}
            onSaveScale={(floor, scale) => saveScale(viewerBuilding, floor, scale)}
          />
        )}
      </main>
    </PageLayout>
  );
};

export default FloorPlansPage;

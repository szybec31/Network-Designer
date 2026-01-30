import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams, useNavigate } from "react-router-dom";
import "./FloorPlan.css";

const FloorPlansPage = () => {
  const { t } = useTranslation("common");
  const { id } = useParams(); // projectId
  const navigate = useNavigate();
  const token = localStorage.getItem("access");

  const [buildings, setBuildings] = useState([]);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [error, setError] = useState(null);

  const [showBuildingForm, setShowBuildingForm] = useState(false);
  const [buildingName, setBuildingName] = useState("");

  const [activeBuildingId, setActiveBuildingId] = useState(null);
  const [floorTitle, setFloorTitle] = useState("");
  const [floorImage, setFloorImage] = useState(null);
  const [loading, setLoading] = useState(false);

  const [activeBuilding, setActiveBuilding] = useState(null);
  const [activeFloorIndex, setActiveFloorIndex] = useState(null);

  /* =========================
     FETCH BUDYNKÓW PROJEKTU
  ========================= */
  const fetchBuildings = async () => {
    try {
      const res = await fetch(
        `${process.env.REACT_APP_API_URL}/api/projects/${id}/buildings/`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      setBuildings(data);
    } catch {
      setError("Nie udało się pobrać budynków.");
    }
  };

  useEffect(() => {
    if (token) fetchBuildings();
    else setError("Brak tokenu.");
  }, [id, token]);

  /* =========================
     DODAJ BUDYNEK
  ========================= */
  const handleAddBuilding = async (e) => {
    e.preventDefault();
    if (!buildingName) return;

    const res = await fetch(
      `${process.env.REACT_APP_API_URL}/api/projects/${id}/buildings/`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: buildingName }),
      }
    );

    const newBuilding = await res.json();
    setBuildings((prev) => [...prev, { ...newBuilding, floors: [] }]);
    setBuildingName("");
    setShowBuildingForm(false);
  };

  /* =========================
     DODAJ PIĘTRO DO BUDYNKU
  ========================= */
  const handleAddFloor = async (e, buildingId) => {
    e.preventDefault();
    if (!floorTitle || !floorImage) return;

    const formData = new FormData();
    formData.append("title", floorTitle);
    formData.append("image", floorImage);

    setLoading(true);
    const res = await fetch(
      `${process.env.REACT_APP_API_URL}/api/buildings/${buildingId}/floor-plans/`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      }
    );

    const newFloor = await res.json();

    setBuildings((prev) =>
      prev.map((b) =>
        b.building_id === buildingId
          ? { ...b, floors: [...(b.floors || []), newFloor] }
          : b
      )
    );

    setFloorTitle("");
    setFloorImage(null);
    setActiveBuildingId(null);
    setLoading(false);
  };


const goPrevFloor = () => {
  if (activeFloorIndex > 0) {
    const newIndex = activeFloorIndex - 1;
    setActiveFloorIndex(newIndex);
    setSelectedPlan(activeBuilding.floors[newIndex]);
  }
};

const goNextFloor = () => {
  if (activeFloorIndex < activeBuilding.floors.length - 1) {
    const newIndex = activeFloorIndex + 1;
    setActiveFloorIndex(newIndex);
    setSelectedPlan(activeBuilding.floors[newIndex]);
  }
};
/* Usuniecie budynku i piętra */

const handleDeleteBuilding = async (buildingId) => {
  if (!window.confirm("Usunąć budynek i wszystkie piętra?")) return;

  await fetch(
    `${process.env.REACT_APP_API_URL}/api/projects/${buildingId}/buildings/`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  setBuildings((prev) =>
    prev.filter((b) => b.building_id !== buildingId)
  );
};

const handleDeleteFloor = async (floorId, buildingId) => {
  if (!window.confirm("Usunąć to piętro?")) return;

  await fetch(
    `${process.env.REACT_APP_API_URL}/api/buildings/${floorId}/floor-plans/`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  setBuildings((prev) =>
    prev.map((b) =>
      b.building_id === buildingId
        ? {
            ...b,
            floors: b.floors.filter((f) => f.floor_id !== floorId),
          }
        : b
    )
  );
};


  return (
    <div className="page">
      <header className="header">
        <div className="logo" onClick={() => navigate("/dashboard")}>
          Network Designer
        </div>
        <button onClick={() => navigate(`/project/${id}`)}>Powrót</button>
      </header>

      <main className="main-content">
        <div className="content-container">

        <div className="main-panel">
        <h1 className="page-title">Budynki i piętra</h1>
        {error && <div className="error">{error}</div>}

        {/* =========================
            PANEL DODAWANIA BUDYNKU
        ========================= */}
        <div className="add-building-panel">
          <form onSubmit={handleAddBuilding}>
            <input
              placeholder="Nazwa nowego budynku"
              value={buildingName}
              onChange={(e) => setBuildingName(e.target.value)}
            />
            <button type="submit">+ Dodaj budynek</button>
          </form>
        </div>
        </div>

        <div className="buildings-list">
            {buildings.map((building) => (
              <section
                key={building.building_id}
                className="building-section"
              >
                <div className="building-header">
                  <h2 className="building-title">{building.name}</h2>

                  <button
                    className="delete-building-btn"
                    onClick={() => handleDeleteBuilding(building.building_id)}
                  >
                    Usuń budynek
                  </button>
                </div>

                <div className="floor-grid">

                  {(building.floors || []).map((plan, index) => (
                    <div
                      key={plan.floor_id}
                      className="floor-tile"
                      onClick={() => {
                          setActiveBuilding(building);
                          setActiveFloorIndex(index);
                          setSelectedPlan(plan);}}
                    >
                      <button
                        className="delete-floor-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteFloor(plan.floor_id, building.building_id);
                        }}
                      >
                        ✕
                      </button>
                      <img
                        src={`http://localhost:8000${plan.image}`}
                        alt={plan.title}
                      />
                      <div className="floor-title">{plan.title}</div>
                    </div>

                  ))}

                    <div className="floor-tile add-floor-tile">
                      {activeBuildingId === building.building_id ? (
                        <form
                          className="inline-floor-form"
                          onSubmit={(e) => handleAddFloor(e, building.building_id)}
                        >
                          <input
                            placeholder="Nazwa piętra"
                            value={floorTitle}
                            onChange={(e) => setFloorTitle(e.target.value)}
                          />

                          <input
                            type="file"
                            accept="image/png,image/jpeg"
                            onChange={(e) => setFloorImage(e.target.files[0])}
                          />

                          <div className="form-actions">
                            <button
                              type="button"
                              onClick={() => setActiveBuildingId(null)}
                            >
                              ✕
                            </button>
                            <button type="submit" disabled={loading}>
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
                          <p>Dodaj piętro</p>
                        </div>
                      )}
                    </div>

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
            className="modal-overlay"
            onClick={() => setSelectedPlan(null)}
          >
            <div
              className="modal-content"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={`http://localhost:8000${selectedPlan.image}`}
                alt={selectedPlan.title}
                className="modal-image"
              />
              <div className="modal-title">
                {selectedPlan.title}
              </div>
              <button
                className="modal-close"
                onClick={() => setSelectedPlan(null)}
              >
                ✕
              </button>
            <div className="modal-nav">
              <button
                onClick={goPrevFloor}
                disabled={activeFloorIndex === 0}
              >
                ← Poprzednie
              </button>

              <button
                onClick={goNextFloor}
                disabled={
                  activeFloorIndex === activeBuilding.floors.length - 1
                }
              >
                Następne →
              </button>
            </div>

            </div>
          </div>
        )}
      </main>

      <footer className="footer">
        <p>{t("common:footer1")}</p>
        <p>{t("common:footer2")}</p>
      </footer>
    </div>
  );
};

export default FloorPlansPage;

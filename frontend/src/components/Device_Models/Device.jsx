import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import { api } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import "./Device.css";
import { confirmDelete, notify } from "../../ui/notify";

const EMPTY_FORM = { name: "", shop_url: "", specs: [] };

// Formularz dodawania modelu urządzenia (okno modalne).
const DeviceModelForm = ({ onSave, onClose }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState(EMPTY_FORM);
  const [spec, setSpec] = useState("");

  const addSpec = () => {
    if (!spec.trim()) return;
    setForm((prev) => ({ ...prev, specs: [...prev.specs, spec.trim()] }));
    setSpec("");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({ ...form, name: form.name.trim(), shop_url: form.shop_url.trim() });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <form onSubmit={handleSubmit} className="device-form">
          <h3>{t("device:addDeviceTitle")}</h3>

          <div className="field">
            <label htmlFor="model-name">{t("device:nameLabel")}</label>
            <input
              id="model-name"
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              required
              placeholder={t("device:namePlaceholder")}
            />
          </div>

          <div className="field">
            <label htmlFor="model-url">{t("device:urlLabel")}</label>
            <input
              id="model-url"
              type="url"
              value={form.shop_url}
              onChange={(e) => setForm((prev) => ({ ...prev, shop_url: e.target.value }))}
              required
              placeholder="https://..."
            />
          </div>

          <div className="field">
            <label htmlFor="model-spec">{t("device:specLabel")}</label>
            <div className="spec-input-group">
              <input id="model-spec" value={spec} onChange={(e) => setSpec(e.target.value)} placeholder={t("device:specPlaceholder")} />
              <button type="button" onClick={addSpec}>
                {t("device:addSpecBtn")}
              </button>
            </div>
          </div>

          {form.specs.length > 0 && (
            <div className="specs-list">
              <h4 className="section-label">{t("device:specsList")}</h4>
              <ul className="spec-chips">
                {form.specs.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="actions">
            <button type="button" onClick={onClose} className="btn-ghost">{t("device:cancelBtn")}</button>
            <button type="submit" className="btn-primary">{t("device:saveBtn")}</button>
          </div>
        </form>
      </div>
    </div>
  );
};

const DeviceModels = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const notifyError = useApiNotify();
  const [showForm, setShowForm] = useState(false);
  const [deviceModels, setDeviceModels] = useState([]);
  const [topology, setTopology] = useState({ devices: [], connections: [], zones: [], notes: [] });

  useEffect(() => {
    Promise.all([api.get(`/api/projects/${id}/devices/`), api.get(`/api/projects/${id}/topology/`)])
      .then(([models, diagram]) => {
        setDeviceModels(models);
        setTopology({
          devices: diagram.devices || [],
          connections: diagram.connections || [],
          zones: diagram.zones || [],
          notes: diagram.notes || [],
        });
      })
      .catch(notifyError);
  }, [id, notifyError]);

  const addDeviceModel = async (model) => {
    try {
      setDeviceModels(await api.post(`/api/projects/${id}/devices/`, model));
      setShowForm(false);
      notify.success(t("device:addModelSuccess"));
    } catch (err) {
      notifyError(err);
    }
  };

  const deleteDeviceModel = async (index) => {
    if (!(await confirmDelete(t("device:confirmDelete")))) return;
    try {
      setDeviceModels(await api.delete(`/api/projects/${id}/devices/${index}/`));
    } catch (err) {
      notifyError(err);
    }
  };

  // Przypisanie modelu do urządzenia na schemacie logicznym (zapis całej topologii)
  const assignModel = async (index, model) => {
    const updated = {
      ...topology,
      devices: topology.devices.map((device, i) => (i === index ? { ...device, model } : device)),
    };
    setTopology(updated);
    try {
      await api.put(`/api/projects/${id}/topology/`, updated);
    } catch (err) {
      notifyError(err);
    }
  };

  
  return (
    <PageLayout backTo={`/project/${id}`} info={["device:info_p1", "device:info_p2"]} >
      <main className="main-content">
        {showForm && <DeviceModelForm onSave={addDeviceModel} onClose={() => setShowForm(false)} />}

        <div className="devices-container">
          <section className="card">
            <div className="card-header">
              <h2>{t("device:modelsTitle")}</h2>
              <button className="btn-primary" onClick={() => setShowForm(true)}>+ {t("device:addDeviceBtn")}</button>
            </div>

            {deviceModels.length === 0 ? (
              <p className="empty-state">{t("device:noModels")}</p>
            ) : (
              <div className="models-grid">
                {deviceModels.map((model, index) => (
                  <div key={index} className="model-card">
                    <h3>{model.name}</h3>
                    <a href={model.shop_url} target="_blank" rel="noopener noreferrer" className="shop-link">
                      {t("device:shopLink")} ↗
                    </a>
                    {model.specs?.length > 0 && (
                      <div className="model-specs">
                        <h4 className="section-label">{t("device:specs")}</h4>
                        <ul className="spec-chips">
                          {model.specs.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <button onClick={() => deleteDeviceModel(index)} className="btn-danger btn-sm delete-model-btn">
                      {t("device:deleteBtn")}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {topology.devices.length > 0 && (
            <section className="card">
              <h2>{t("device:assignmentTitle")}</h2>
              <div className="table-wrap">
                <table className="table assignment-table">
                  <thead>
                    <tr>
                      <th>{t("device:diagramCol")}</th>
                      <th>{t("device:labelCol")}</th>
                      <th>{t("device:modelCol")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topology.devices.map((device, index) => (
                      <tr key={device.id ?? index}>
                        <td>
                          {device.img && (
                            <span className="icon-tile device-thumb">
                              <img src={device.img} alt={device.name || ""} />
                            </span>
                          )}
                        </td>
                        <td>{device.name || "-"}</td>
                        <td>
                          <select
                            value={device.model || ""}
                            onChange={(e) => assignModel(index, e.target.value)}
                          >
                            <option value="">{t("device:selectModel")}</option>
                            {deviceModels.map((model, i) => (
                              <option key={i} value={model.name}>{model.name}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </main>
    </PageLayout>
  );
};

export default DeviceModels;

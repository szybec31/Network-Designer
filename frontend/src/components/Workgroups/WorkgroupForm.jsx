import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ACCESS, PRIORITY, RESOURCES, SENSITIVITY, estimateHosts, resourceLabel } from "./workgroupConfig";

// Okno dodawania / edycji grupy roboczej.
const WorkgroupForm = ({ initial, isNew, onSave, onClose, locations = [] }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState(initial);
  const [customResource, setCustomResource] = useState("");

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const toggleResource = (resource) =>
    setForm((prev) => ({
      ...prev,
      resources: prev.resources.includes(resource)
        ? prev.resources.filter((item) => item !== resource)
        : [...prev.resources, resource],
    }));

  const addCustomResource = () => {
    const name = customResource.trim();
    if (name && !form.resources.includes(name)) setForm((prev) => ({ ...prev, resources: [...prev.resources, name] }));
    setCustomResource("");
  };

  const customResources = form.resources.filter((resource) => !RESOURCES.includes(resource));

  const handleSubmit = (e) => {
    e.preventDefault();
    const number = (value, fallback = 0) => (value === "" || value == null ? fallback : Math.max(0, Number(value)));
    onSave({
      ...form,
      name: form.name.trim(),
      location: form.location.trim(),
      notes: form.notes.trim(),
      users: number(form.users),
      devices_per_user: number(form.devices_per_user, 1),
      shared_devices: number(form.shared_devices),
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal workgroup-modal" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="btn-ghost btn-icon modal-close" onClick={onClose} aria-label={t("common:close")}>
          ✕
        </button>
        <form onSubmit={handleSubmit} className="workgroup-form">
          <h3>{isNew ? t("workgroups:add_title") : t("workgroups:edit_title")}</h3>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="wg-name">{t("workgroups:col_name")}</label>
              <input id="wg-name" value={form.name} onChange={set("name")} required autoFocus
                placeholder={t("workgroups:name_placeholder")} />
            </div>
            <div className="field">
              <label htmlFor="wg-location">{t("workgroups:location")}</label>
              <input id="wg-location" value={form.location} onChange={set("location")}
                placeholder={t("workgroups:location_placeholder")} list="wg-locations" />
              {/* podpowiedzi z modułu „Plany pięter”: budynki i ich piętra */}
              <datalist id="wg-locations">
                {locations.map((location) => (
                  <option key={location} value={location} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="form-grid three">
            <div className="field">
              <label htmlFor="wg-users">{t("workgroups:col_users")}</label>
              <input id="wg-users" type="number" min="0" value={form.users} onChange={set("users")} />
            </div>
            <div className="field">
              <label htmlFor="wg-per-user">{t("workgroups:devices_per_user")}</label>
              <input id="wg-per-user" type="number" min="0" step="0.5" value={form.devices_per_user}
                onChange={set("devices_per_user")} />
            </div>
            <div className="field">
              <label htmlFor="wg-shared">{t("workgroups:shared_devices")}</label>
              <input id="wg-shared" type="number" min="0" value={form.shared_devices} onChange={set("shared_devices")} />
            </div>
          </div>
          <p className="field-hint hosts-estimate">
            {t("workgroups:hosts_hint")} <strong>{estimateHosts(form)}</strong>
          </p>

          <div className="field">
            <span className="field-label">{t("workgroups:col_resources")}</span>
            <div className="chip-picker">
              {RESOURCES.map((resource) => (
                <button
                  key={resource}
                  type="button"
                  className={`chip ${form.resources.includes(resource) ? "selected" : ""}`}
                  aria-pressed={form.resources.includes(resource)}
                  onClick={() => toggleResource(resource)}
                >
                  {resourceLabel(t, resource)}
                </button>
              ))}
              {customResources.map((resource) => (
                <button key={resource} type="button" className="chip selected custom" onClick={() => toggleResource(resource)}
                  title={t("workgroups:remove_resource")}>
                  {resource} ✕
                </button>
              ))}
            </div>
            <div className="custom-resource">
              <input
                value={customResource}
                onChange={(e) => setCustomResource(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomResource();
                  }
                }}
                placeholder={t("workgroups:custom_resource")}
              />
              <button type="button" onClick={addCustomResource}>+ {t("workgroups:add_resource")}</button>
            </div>
          </div>

          <div className="form-grid three">
            <div className="field">
              <label htmlFor="wg-access">{t("workgroups:col_access")}</label>
              <select id="wg-access" value={form.access} onChange={set("access")}>
                {ACCESS.map((value) => <option key={value} value={value}>{t(`workgroups:access_${value}`)}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="wg-sensitivity">{t("workgroups:col_sensitivity")}</label>
              <select id="wg-sensitivity" value={form.sensitivity} onChange={set("sensitivity")}>
                {SENSITIVITY.map((value) => <option key={value} value={value}>{t(`workgroups:sens_${value}`)}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="wg-priority">{t("workgroups:col_priority")}</label>
              <select id="wg-priority" value={form.priority} onChange={set("priority")}>
                {PRIORITY.map((value) => <option key={value} value={value}>{t(`workgroups:prio_${value}`)}</option>)}
              </select>
            </div>
          </div>
          <p className="field-hint">{t(`workgroups:sens_${form.sensitivity}_hint`)}</p>

          <div className="field">
            <label htmlFor="wg-notes">{t("workgroups:col_notes")}</label>
            <textarea id="wg-notes" rows="3" value={form.notes} onChange={set("notes")}
              placeholder={t("workgroups:notes_placeholder")} />
          </div>

          <div className="actions">
            <button type="button" className="btn-ghost" onClick={onClose}>{t("common:cancel")}</button>
            <button type="submit" className="btn-primary">{isNew ? t("workgroups:add_btn") : t("workgroups:save_btn")}</button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default WorkgroupForm;

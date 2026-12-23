import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { GROUPS, MODEL_TYPES, SPEEDS, WIFI_STANDARDS, hasGroup } from "./deviceCatalog";
import { CurrencySelect } from "../../currency/CurrencySettings";

const NUMBER_FIELDS = [
  "price", "access_ports", "uplink_ports", "poe_budget", "poe_draw", "max_clients", "rack_units", "power_w",
];

// Okno dodawania / edycji modelu urządzenia. Pola parametrów zależą od typu urządzenia.
const ModelForm = ({ initial, isNew, onSave, onClose }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState(initial);
  const [spec, setSpec] = useState("");

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  const show = (group) => hasGroup(form.type, group);

  const addSpec = () => {
    const value = spec.trim();
    if (value) setForm((prev) => ({ ...prev, specs: [...(prev.specs ?? []), value] }));
    setSpec("");
  };
  const removeSpec = (index) =>
    setForm((prev) => ({ ...prev, specs: prev.specs.filter((_, i) => i !== index) }));

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = { ...form, name: form.name.trim(), vendor: form.vendor.trim(), shop_url: form.shop_url.trim() };
    NUMBER_FIELDS.forEach((field) => {
      const value = cleaned[field];
      cleaned[field] = value === "" || value == null ? "" : Math.max(0, Number(value));
    });
    onSave(cleaned);
  };

  const numberField = (field, label, extra = {}) => (
    <div className="field">
      <label htmlFor={`m-${field}`}>{label}</label>
      <input id={`m-${field}`} type="number" min="0" value={form[field] ?? ""} onChange={set(field)} {...extra} />
    </div>
  );

  const speedSelect = (field, label) => (
    <div className="field">
      <label htmlFor={`m-${field}`}>{label}</label>
      <select id={`m-${field}`} value={form[field] || "1G"} onChange={set(field)}>
        {SPEEDS.map((speed) => <option key={speed} value={speed}>{speed}</option>)}
      </select>
    </div>
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal model-modal" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="btn-ghost btn-icon modal-close" onClick={onClose} aria-label={t("common:close")}>
          ✕
        </button>
        <form onSubmit={handleSubmit} className="model-form">
          <h3>{isNew ? t("device:addDeviceTitle") : t("device:editTitle")}</h3>

          <div className="form-grid three">
            <div className="field">
              <label htmlFor="m-type">{t("device:typeLabel")}</label>
              <select id="m-type" value={form.type} onChange={set("type")}>
                {Object.keys(MODEL_TYPES).map((type) => (
                  <option key={type} value={type}>{t(`device:type_${type}`)}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="m-vendor">{t("device:vendorLabel")}</label>
              <input id="m-vendor" value={form.vendor} onChange={set("vendor")} placeholder={t("device:vendorPlaceholder")} />
            </div>
            <div className="field">
              <label htmlFor="m-name">{t("device:nameLabel")}</label>
              <input id="m-name" value={form.name} onChange={set("name")} required autoFocus
                placeholder={t("device:namePlaceholder")} />
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="m-price">{t("device:priceLabel")}</label>
              <div className="price-input">
                <input id="m-price" type="number" min="0" step="0.01" value={form.price ?? ""} onChange={set("price")} />
                <CurrencySelect
                  value={form.currency}
                  label={t("currency:currency")}
                  onChange={(value) => setForm((prev) => ({ ...prev, currency: value }))}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="m-url">{t("device:urlLabel")}</label>
              <input id="m-url" type="url" value={form.shop_url} onChange={set("shop_url")} placeholder="https://..." />
            </div>
          </div>

          {show(GROUPS.PORTS) && (
            <fieldset className="param-group">
              <legend>{t("device:group_ports")}</legend>
              <div className="form-grid four">
                {numberField("access_ports", t("device:accessPorts"))}
                {speedSelect("access_speed", t("device:speed"))}
                {numberField("uplink_ports", t("device:uplinkPorts"))}
                {speedSelect("uplink_speed", t("device:speed"))}
              </div>
            </fieldset>
          )}

          {(show(GROUPS.POE_SOURCE) || show(GROUPS.POE_CONSUMER)) && (
            <fieldset className="param-group">
              <legend>{t("device:group_poe")}</legend>
              <div className="form-grid">
                {show(GROUPS.POE_SOURCE) && (
                  <>
                    <label className="check poe-check">
                      <input type="checkbox" checked={Boolean(form.poe)}
                        onChange={(e) => setForm((prev) => ({ ...prev, poe: e.target.checked }))} />
                      {t("device:poeSource")}
                    </label>
                    {form.poe && numberField("poe_budget", t("device:poeBudget"))}
                  </>
                )}
                {show(GROUPS.POE_CONSUMER) &&
                  numberField("poe_draw", t("device:poeDraw"), {
                    placeholder: t("device:poeTypical", { watts: MODEL_TYPES[form.type]?.poe ?? 0 }),
                  })}
              </div>
            </fieldset>
          )}

          {show(GROUPS.WIFI) && (
            <fieldset className="param-group">
              <legend>{t("device:group_wifi")}</legend>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="m-wifi">{t("device:wifiStandard")}</label>
                  <select id="m-wifi" value={form.wifi_standard || "Wi-Fi 6"} onChange={set("wifi_standard")}>
                    {WIFI_STANDARDS.map((standard) => <option key={standard} value={standard}>{standard}</option>)}
                  </select>
                </div>
                {numberField("max_clients", t("device:maxClients"))}
              </div>
            </fieldset>
          )}

          {show(GROUPS.RACK) && (
            <fieldset className="param-group">
              <legend>{t("device:group_rack")}</legend>
              <div className="form-grid">
                {numberField("rack_units", t("device:rackUnits"))}
                {numberField("power_w", t("device:powerW"))}
              </div>
            </fieldset>
          )}

          <div className="field">
            <label htmlFor="m-spec">{t("device:specLabel")}</label>
            <div className="spec-input-group">
              <input
                id="m-spec"
                value={spec}
                onChange={(e) => setSpec(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSpec();
                  }
                }}
                placeholder={t("device:specPlaceholder")}
              />
              <button type="button" onClick={addSpec}>+ {t("device:addSpecBtn")}</button>
            </div>
            {form.specs?.length > 0 && (
              <ul className="spec-chips removable">
                {form.specs.map((item, i) => (
                  <li key={`${item}-${i}`}>
                    {item}
                    <button type="button" className="chip-remove" onClick={() => removeSpec(i)}
                      aria-label={t("device:deleteBtn")}>✕</button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="actions">
            <button type="button" onClick={onClose} className="btn-ghost">{t("common:cancel")}</button>
            <button type="submit" className="btn-primary">{t("device:saveBtn")}</button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ModelForm;

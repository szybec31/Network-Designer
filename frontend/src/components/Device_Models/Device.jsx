import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import LiveNote from "../../live/LiveNote";
import { useLiveDocument } from "../../live/ProjectLive";
import { deepEqual, newKey, withKeys } from "../../live/ops";
import { confirmDelete, confirmDialog, notify } from "../../ui/notify";
import ModelForm from "./ModelForm";
import { EMPTY_MODEL, GROUPS, MODEL_TYPES, TEMPLATES, deviceModelType, findModel, hasGroup, modelLabel, num } from "./deviceCatalog";
import { analyze, buildBom } from "./deviceAnalysis";
import "./Device.css";
import { useCurrency } from "../../currency/useCurrency";
import { CurrencySettings, CurrencyTotal } from "../../currency/CurrencySettings";

const LEVEL_ICON = { error: "✕", warning: "⚠", ok: "✓", info: "i" };

/** Najważniejsze parametry modelu jako krótkie etykiety (karty, szablony). */
function paramChips(model, t) {
  const chips = [];
  const type = model.type;
  if (hasGroup(type, GROUPS.PORTS)) {
    if (num(model.access_ports) > 0) chips.push(`${num(model.access_ports)}× ${model.access_speed || "1G"}`);
    if (num(model.uplink_ports) > 0) chips.push(`${num(model.uplink_ports)}× ${model.uplink_speed || "1G"} uplink`);
  }
  if (hasGroup(type, GROUPS.POE_SOURCE) && model.poe) {
    chips.push(num(model.poe_budget) > 0 ? `PoE ${num(model.poe_budget)} W` : "PoE");
  }
  if (hasGroup(type, GROUPS.POE_CONSUMER) && num(model.poe_draw) > 0) {
    chips.push(t("device:chip_poe_draw", { watts: num(model.poe_draw) }));
  }
  if (hasGroup(type, GROUPS.WIFI)) {
    if (model.wifi_standard) chips.push(model.wifi_standard);
    if (num(model.max_clients) > 0) chips.push(t("device:chip_clients", { count: num(model.max_clients) }));
  }
  if (hasGroup(type, GROUPS.RACK)) {
    if (num(model.rack_units) > 0) chips.push(`${num(model.rack_units)}U`);
    if (num(model.power_w) > 0) chips.push(`${num(model.power_w)} W`);
  }
  return chips;
}

const TypeIcon = ({ type, className = "" }) => {
  const icon = MODEL_TYPES[type]?.icon;
  return (
    <span className={`type-icon ${className}`}>
      {icon ? <img src={icon} alt="" /> : <span aria-hidden="true">?</span>}
    </span>
  );
};

// Modele urządzeń: katalog modeli, przypisanie do schematu, zestawienie sprzętu i analiza – wszystko na żywo.
const DeviceModels = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const { data: modelsData, setData: setModels, canEdit, lastChange, loaded } = useLiveDocument("devices");
  const { data: topology, setData: setTopology } = useLiveDocument("topology");
  const { data: cost, setData: setCost } = useLiveDocument("cost");
  const { data: workgroupsData } = useLiveDocument("workgroups");
  const currency = useCurrency();

  const [editing, setEditing] = useState(null); // { key, original, form }
  const [showTemplates, setShowTemplates] = useState(false);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [showAllModels, setShowAllModels] = useState(false);
  const [bulk, setBulk] = useState({ type: "", model: "" });

  const models = useMemo(() => modelsData ?? [], [modelsData]);
  const devices = useMemo(() => topology?.devices ?? [], [topology]);
  const workgroups = workgroupsData ?? [];

  // starsze modele dostają raz klucz (przypisania na schemacie wskazują model po kluczu)
  // i typ rozpoznany z urządzeń, do których są przypisane
  useEffect(() => {
    if (!loaded || !canEdit || !models.some((model) => !model._key || !model.type)) return;
    setModels((prev) => {
      const list = prev ?? [];
      return withKeys(list).map((model, index) => {
        if (model.type) return model;
        const used = devices.find((device) => findModel(list, device) === list[index]);
        return { ...model, type: (used && deviceModelType(used)) || "other" };
      });
    });
  }, [loaded, canEdit, models, devices, setModels]);

  const bom = useMemo(
    () => buildBom(models, devices, currency.rates, currency.display),
    [models, devices, currency.rates, currency.display]
  );
  const usage = useMemo(() => new Map(bom.rows.map((row) => [row.model, row.onDiagram])), [bom]);
  const findings = useMemo(
    () => analyze({ models, topology: topology ?? {}, workgroups }),
    [models, topology, workgroups]
  );

  // urządzenia ze schematu, które mogą mieć model (bez chmury Internet)
  const assignable = devices.filter((device) => deviceModelType(device) !== null);
  const unassignedCount = assignable.filter((device) => !findModel(models, device)).length;
  const diagramTypes = [...new Set(assignable.map(deviceModelType))];

  const visibleModels = models.filter((model) => {
    if (typeFilter && model.type !== typeFilter) return false;
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return [modelLabel(model), ...(model.specs ?? []), t(`device:type_${model.type}`)]
      .some((text) => String(text).toLowerCase().includes(query));
  });

  const modelsForType = (type) => models.filter((model) => showAllModels || model.type === type || !model.type);

  // ---------- modele ----------
  const openNew = (preset = {}) => {
    const form = { ...EMPTY_MODEL, ...preset, specs: [...(preset.specs ?? [])] };
    setEditing({ key: null, original: form, form });
  };

  const openEdit = (model) => {
    // porównujemy z zapisanym modelem, nie z formularzem – wartości domyślne pól, których model
    // jeszcze nie miał, też zostaną zapisane
    setEditing({ key: model._key, original: { ...model }, form: { ...EMPTY_MODEL, ...model } });
  };

  const duplicate = (model) => {
    const { _key, ...fields } = model;
    openNew({ ...fields, name: t("device:copy_of", { name: model.name }) });
  };

  const openTemplate = (template) => {
    const { id: templateId, ...fields } = template;
    setShowTemplates(false);
    openNew({ ...fields, name: t(`device:tpl_${templateId}`) });
  };

  const saveModel = (form) => {
    if (editing.key === null) {
      setModels((prev) => [...withKeys(prev), { _key: newKey(), ...form }]);
      notify.success(t("device:addModelSuccess"));
      setEditing(null);
      return;
    }
    // zapisujemy tylko zmienione pola – nie nadpisujemy zmian innych osób w tym samym modelu
    const changes = Object.fromEntries(
      Object.entries(form).filter(([field, value]) => !deepEqual(value, editing.original[field]))
    );
    const current = models.find((model) => model._key === editing.key);
    if (!current) {
      notify.warning(t("device:deleted_meanwhile"));
    } else if (Object.keys(changes).length > 0) {
      setModels((prev) => prev.map((model) => (model._key === editing.key ? { ...model, ...changes } : model)));
      // nazwa modelu jest zapisana także przy urządzeniach na schemacie
      if ("name" in changes) {
        const key = editing.key;
        const oldName = current.name;
        setTopology((prev) => ({
          ...prev,
          devices: (prev?.devices ?? []).map((device) =>
            device.model_key === key || (!device.model_key && device.model === oldName)
              ? { ...device, model_key: key, model: changes.name }
              : device
          ),
        }));
      }
    }
    setEditing(null);
  };

  const removeModel = async (model) => {
    const used = usage.get(model) ?? 0;
    const message = used > 0
      ? t("device:confirmDeleteUsed", { name: modelLabel(model), count: used })
      : t("device:confirmDelete", { name: modelLabel(model) });
    if (!(await confirmDelete(message))) return;
    setModels((prev) => prev.filter((item) => item._key !== model._key));
    if (used > 0) {
      setTopology((prev) => ({
        ...prev,
        devices: (prev?.devices ?? []).map((device) => {
          if (device.model_key === model._key || (!device.model_key && device.model === model.name)) {
            const { model_key, model: _name, ...rest } = device;
            return rest;
          }
          return device;
        }),
      }));
    }
  };

  // ---------- przypisanie ----------
  const assign = (predicate, modelKey) => {
    const model = models.find((item) => item._key === modelKey);
    setTopology((prev) => ({
      ...prev,
      devices: (prev?.devices ?? []).map((device) => {
        if (!predicate(device)) return device;
        if (!model) {
          const { model_key, model: _name, ...rest } = device;
          return rest;
        }
        return { ...device, model_key: model._key, model: model.name };
      }),
    }));
  };

  const assignOne = (device, modelKey) => assign((item) => item.id === device.id, modelKey);

  const assignBulk = () => {
    if (!bulk.type || !bulk.model) return;
    const count = assignable.filter((device) => deviceModelType(device) === bulk.type).length;
    assign((device) => deviceModelType(device) === bulk.type, bulk.model);
    notify.success(t("device:bulk_done", { count }));
  };

  // ---------- zestawienie ----------
  const setSpare = (model, value) => {
    const spare = value === "" ? "" : Math.max(0, Math.floor(Number(value)) || 0);
    setModels((prev) => prev.map((item) => (item._key === model._key ? { ...item, spare } : item)));
  };

  const bomRows = bom.rows.filter((row) => row.total > 0);

  const exportToCost = async () => {
    if (bomRows.length === 0) {
      notify.warning(t("device:cost_nothing"));
      return;
    }
    const confirmed = await confirmDialog({
      title: t("device:to_cost"),
      message: t("device:cost_confirm", { count: bomRows.length }),
      confirmLabel: t("device:to_cost"),
    });
    if (!confirmed) return;

    const normalize = (text) => String(text ?? "").trim().toLowerCase();
    const existing = new Set((cost ?? []).map((row) => normalize(row.item)));
    const updated = bomRows.filter((row) => existing.has(normalize(modelLabel(row.model)))).length;

    setCost((prev) => {
      const rows = withKeys(prev ?? []);
      bomRows.forEach((row) => {
        const item = modelLabel(row.model);
        const quantity = String(row.total);
        const price = row.price > 0 ? String(row.price) : "";
        const total = parseFloat((row.total * row.price).toFixed(2));
        const index = rows.findIndex((costRow) => normalize(costRow.item) === normalize(item));
        if (index >= 0) {
          const old = rows[index];
          rows[index] = price
            ? { ...old, quantity, price, currency: row.currency, total }
            : { ...old, quantity, total: parseFloat(((parseFloat(old.price) || 0) * row.total).toFixed(2)) };
        } else {
          rows.push({ _key: newKey(), item, quantity, price, currency: row.currency, total });
        }
      });
      return rows;
    });
    notify.success(t("device:cost_done", { added: bomRows.length - updated, updated }));
  };

  const stats = [
    ["models", models.length],
    ["devices", assignable.length],
    ["unassigned", unassignedCount],
    ["value", currency.format(bom.total, currency.display)],
  ];

  return (
    <PageLayout backTo={`/project/${id}`} info={["device:info_p1", "device:info_p2"]}>
      <main className="main-content devices-page">
        {editing && (
          <ModelForm
            initial={editing.form}
            isNew={editing.key === null}
            onSave={saveModel}
            onClose={() => setEditing(null)}
          />
        )}

        {showTemplates && (
          <div className="modal-backdrop" onClick={() => setShowTemplates(false)}>
            <div className="modal templates-modal" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="btn-ghost btn-icon modal-close" onClick={() => setShowTemplates(false)}
                aria-label={t("common:close")}>✕</button>
              <h3>{t("device:templates")}</h3>
              <p className="muted templates-intro">{t("device:templates_intro")}</p>
              <div className="template-grid">
                {TEMPLATES.map((template) => (
                  <button key={template.id} type="button" className="template-card device-template"
                    onClick={() => openTemplate(template)}>
                    <span className="template-title">
                      <TypeIcon type={template.type} className="small" />
                      {t(`device:tpl_${template.id}`)}
                    </span>
                    <span className="template-params">{paramChips(template, t).join(" · ")}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ---------- Modele ---------- */}
        <section className="card">
          <div className="card-header devices-header">
            <div>
              <h2>{t("device:modelsTitle")}</h2>
              <p className="muted">{t("device:intro")}</p>
            </div>
            {canEdit && (
              <div className="toolbar">
                <button className="btn-ghost" onClick={() => setShowTemplates(true)}>{t("device:templates")}</button>
                <button className="btn-primary" onClick={() => openNew()}>+ {t("device:addDeviceBtn")}</button>
              </div>
            )}
          </div>

          <div className="stat-row">
            {stats.map(([key, value]) => (
              <div key={key} className={`stat-tile ${key === "unassigned" && value > 0 ? "warn" : ""}`}>
                <span className="stat-value">{value}</span>
                <span className="stat-label">{t(`device:stat_${key}`)}</span>
              </div>
            ))}
          </div>

          {models.length > 0 && (
            <div className="model-filters">
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder={t("device:search")} aria-label={t("device:search")} />
              <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label={t("device:typeLabel")}>
                <option value="">{t("device:all_types")}</option>
                {Object.keys(MODEL_TYPES).map((type) => (
                  <option key={type} value={type}>{t(`device:type_${type}`)}</option>
                ))}
              </select>
            </div>
          )}

          {models.length === 0 ? (
            <div className="empty-state">
              <p>{t("device:noModels")}</p>
              {canEdit && (
                <button className="btn-ghost" onClick={() => setShowTemplates(true)}>{t("device:templates")}</button>
              )}
            </div>
          ) : visibleModels.length === 0 ? (
            <p className="empty-state">{t("device:no_results")}</p>
          ) : (
            <div className="models-grid">
              {visibleModels.map((model, index) => {
                const used = usage.get(model) ?? 0;
                const chips = paramChips(model, t);
                return (
                  <article key={model._key ?? index} className="model-card">
                    <header className="model-card-head">
                      <TypeIcon type={model.type || "other"} />
                      <div className="model-title">
                        <span className="model-type">{t(`device:type_${model.type || "other"}`)}</span>
                        <h3>{modelLabel(model) || "—"}</h3>
                      </div>
                    </header>

                    {chips.length > 0 && (
                      <ul className="spec-chips">
                        {chips.map((chip) => <li key={chip} className="param">{chip}</li>)}
                      </ul>
                    )}
                    {model.specs?.length > 0 && (
                      <ul className="spec-chips">
                        {model.specs.map((item, i) => <li key={`${item}-${i}`}>{item}</li>)}
                      </ul>
                    )}

                    <div className="model-meta">
                      <span className="model-price">
                        {num(model.price) > 0 ? currency.format(num(model.price), model.currency) : t("device:no_price")}
                      </span>
                      <span className={`badge ${used > 0 ? "accent" : "muted"}`}>
                        {t("device:used_count", { count: used })}
                      </span>
                    </div>

                    <footer className="model-card-foot">
                      {model.shop_url ? (
                        <a href={model.shop_url} target="_blank" rel="noopener noreferrer" className="shop-link">
                          {t("device:shopLink")} ↗
                        </a>
                      ) : <span />}
                      {canEdit && (
                        <div className="model-actions">
                          <button className="btn-ghost btn-sm" onClick={() => openEdit(model)}>{t("device:edit")}</button>
                          <button className="btn-ghost btn-sm" onClick={() => duplicate(model)}>{t("device:duplicate")}</button>
                          <button className="btn-danger btn-sm" onClick={() => removeModel(model)}>{t("device:deleteBtn")}</button>
                        </div>
                      )}
                    </footer>
                  </article>
                );
              })}
            </div>
          )}
          <LiveNote lastChange={lastChange} canEdit={canEdit} />
        </section>

        {/* ---------- Przypisanie ---------- */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2>{t("device:assignmentTitle")}</h2>
              <p className="muted">{t("device:assignment_intro")}</p>
            </div>
            {assignable.length > 0 && (
              <label className="check">
                <input type="checkbox" checked={showAllModels} onChange={(e) => setShowAllModels(e.target.checked)} />
                {t("device:show_all_models")}
              </label>
            )}
          </div>

          {assignable.length === 0 ? (
            <p className="empty-state">{t("device:no_diagram")}</p>
          ) : (
            <>
              {canEdit && models.length > 0 && (
                <div className="bulk-assign">
                  <span className="bulk-label">{t("device:bulk_label")}</span>
                  <select value={bulk.type} onChange={(e) => setBulk({ type: e.target.value, model: "" })}
                    aria-label={t("device:typeLabel")}>
                    <option value="">{t("device:bulk_type")}</option>
                    {diagramTypes.map((type) => (
                      <option key={type} value={type}>
                        {t(`device:type_${type}`)} ({assignable.filter((d) => deviceModelType(d) === type).length})
                      </option>
                    ))}
                  </select>
                  <select value={bulk.model} disabled={!bulk.type}
                    onChange={(e) => setBulk((prev) => ({ ...prev, model: e.target.value }))}
                    aria-label={t("device:modelCol")}>
                    <option value="">{t("device:selectModel")}</option>
                    {bulk.type && modelsForType(bulk.type).map((model) => (
                      <option key={model._key} value={model._key}>{modelLabel(model)}</option>
                    ))}
                  </select>
                  <button className="btn-primary btn-sm" disabled={!bulk.model} onClick={assignBulk}>
                    {t("device:bulk_apply")}
                  </button>
                </div>
              )}

              <div className="table-wrap">
                <table className="table assignment-table">
                  <thead>
                    <tr>
                      <th>{t("device:diagramCol")}</th>
                      <th>{t("device:labelCol")}</th>
                      <th>{t("device:typeLabel")}</th>
                      <th>{t("device:modelCol")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignable.map((device, index) => {
                      const type = deviceModelType(device);
                      const model = findModel(models, device);
                      const options = modelsForType(type);
                      return (
                        <tr key={device.id ?? index} className={model ? "" : "unassigned"}>
                          <td>
                            {device.img && (
                              <span className="icon-tile device-thumb">
                                <img src={device.img} alt="" />
                              </span>
                            )}
                          </td>
                          <td>{device.name || "-"}</td>
                          <td className="muted">{t(`device:type_${type}`)}</td>
                          <td>
                            <div className="assign-cell">
                              <select value={model?._key ?? ""} disabled={!canEdit}
                                onChange={(e) => assignOne(device, e.target.value)}>
                                <option value="">{t("device:selectModel")}</option>
                                {model && !options.includes(model) && (
                                  <option value={model._key}>{modelLabel(model)}</option>
                                )}
                                {options.map((item) => (
                                  <option key={item._key ?? modelLabel(item)} value={item._key}>{modelLabel(item)}</option>
                                ))}
                              </select>
                              {!model && <span className="warn-icon" title={t("device:no_model_title")}>⚠</span>}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {/* ---------- Zestawienie i analiza ---------- */}
        <div className="devices-bottom">
          <section className="card bom-card">
            <div className="card-header">
              <div>
                <h2>{t("device:bom_title")}</h2>
                <p className="muted">{t("device:bom_intro")}</p>
              </div>
              {canEdit && bomRows.length > 0 && (
                <button className="btn-primary" onClick={exportToCost}>{t("device:to_cost")}</button>
              )}
            </div>

            {models.length > 0 && <CurrencySettings currency={currency} />}

            {models.length === 0 ? (
              <p className="empty-state">{t("device:noModels")}</p>
            ) : (
              <div className="table-wrap">
                <table className="table bom-table">
                  <thead>
                    <tr>
                      <th>{t("device:modelCol")}</th>
                      <th className="num">{t("device:bom_diagram")}</th>
                      <th className="num">{t("device:bom_spare")}</th>
                      <th className="num">{t("device:bom_total")}</th>
                      <th className="num">{t("device:bom_price")}</th>
                      <th className="num">{t("device:bom_value")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bom.rows.map((row, index) => (
                      <tr key={row.model._key ?? index} className={row.total === 0 ? "idle" : ""}>
                        <td>
                          <span className="bom-model">
                            <TypeIcon type={row.model.type || "other"} className="small" />
                            {modelLabel(row.model) || "—"}
                          </span>
                        </td>
                        <td className="num">{row.onDiagram}</td>
                        <td className="num">
                          <input type="number" min="0" className="spare-input" value={row.model.spare ?? 0}
                            disabled={!canEdit} onChange={(e) => setSpare(row.model, e.target.value)}
                            aria-label={t("device:bom_spare")} />
                        </td>
                        <td className="num strong">{row.total}</td>
                        <td className="num">{row.price > 0 ? currency.format(row.price, row.currency) : "—"}</td>
                        <td className="num">{row.price > 0 ? currency.format(row.value, row.currency) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={5}>{t("device:bom_sum")}</td>
                      <td className="num strong">
                        <CurrencyTotal
                          currency={currency}
                          items={bom.rows.map((row) => ({ amount: row.value, currency: row.currency }))}
                        />
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>

          <section className="card analysis-card">
            <h2>{t("device:analysis_title")}</h2>
            <p className="muted">{t("device:analysis_intro")}</p>
            <ul className="findings">
              {findings.map((finding, index) => (
                <li key={`${finding.key}-${index}`} className={`finding ${finding.level}`}>
                  <span className="finding-icon" aria-hidden="true">{LEVEL_ICON[finding.level]}</span>
                  <span>{t(`device:check_${finding.key}`, finding.params)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
    </PageLayout>
  );
};

export default DeviceModels;

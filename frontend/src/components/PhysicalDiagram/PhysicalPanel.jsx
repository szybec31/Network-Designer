import { useTranslation } from "react-i18next";
import { CABLE_KINDS, ITEM_KINDS, PANEL_PORTS, ROUTE_KINDS } from "./physicalConfig";
import { cablesOf, isEndpoint, itemPorts } from "./physicalModel";

const meters = (value, language) =>
  value == null ? "—" : `${new Intl.NumberFormat(language, { maximumFractionDigits: value < 10 ? 1 : 0 }).format(value)} m`;

const LEVEL_ICON = { error: "✕", warn: "⚠", info: "ℹ" };

/** Pole liczbowe – pusta wartość usuwa pole. */
const NumberInput = ({ value, onChange, disabled, min = 0, step = 1, id }) => (
  <input id={id} type="number" min={min} step={step} value={value ?? ""} disabled={disabled}
    onChange={(e) => {
      const raw = e.target.value;
      if (raw === "") return onChange(undefined);
      const number = parseFloat(raw);
      if (Number.isFinite(number) && number >= min) onChange(number);
    }} />
);

// Panel po prawej: właściwości zaznaczonego elementu, trasy lub kabla,
// a bez zaznaczenia – zestawienie okablowania, uwagi i ustawienia.
const PhysicalPanel = ({
  doc, summary, selection, selected, canEdit, pxPerMeter, language,
  onUpdate, onDelete, onSelect, onSettings, onGenerate, onRenumber, onScaleTool, routeLength,
}) => {
  const { t } = useTranslation();
  const items = doc.items ?? [];
  const racks = items.filter((item) => item.kind === "rack");
  const nameOf = (itemId) => {
    const item = items.find((i) => i.id === itemId);
    return item ? item.name || t(`physical:kind_${item.kind}`) : "—";
  };

  const header = (title, subtitle, color) => (
    <div className="props-header">
      <span className="props-swatch" style={{ background: color }} />
      <div>
        <span className="section-label">{subtitle}</span>
        <h3>{title}</h3>
      </div>
    </div>
  );

  // ---------- element ----------
  if (selection?.part === "items" && selected) {
    const item = selected;
    const config = ITEM_KINDS[item.kind] ?? ITEM_KINDS.device;
    const update = (changes) => onUpdate("items", item.id, changes);
    const linked = cablesOf(doc, item.id);
    const rackPorts = summary.racks.find((r) => r.rack.id === item.id);
    return (
      <aside className="card props-panel physical-props">
        {header(item.name || t(`physical:kind_${item.kind}`), t(`physical:kind_${item.kind}`), config.color)}
        <div className="field">
          <label htmlFor="ph-name">{t("physical:name")}</label>
          <input id="ph-name" value={item.name ?? ""} disabled={!canEdit} maxLength={40}
            placeholder={item.kind === "outlet" ? t("physical:outlet_name_hint") : ""}
            onChange={(e) => update({ name: e.target.value })} />
        </div>

        {isEndpoint(item) && (
          <>
            <div className="field">
              <label htmlFor="ph-ports">{t("physical:ports")}</label>
              <select id="ph-ports" value={itemPorts(item)} disabled={!canEdit}
                onChange={(e) => update({ ports: Number(e.target.value) })}>
                {[1, 2, 4].map((n) => <option key={n} value={n}>{t("physical:ports_value", { count: n })}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ph-rack">{t("physical:rack")}</label>
              <select id="ph-rack" value={item.rack ?? ""} disabled={!canEdit}
                onChange={(e) => update({ rack: e.target.value || undefined })}>
                <option value="">{t("physical:rack_nearest")}</option>
                {racks.map((rack) => <option key={rack.id} value={rack.id}>{rack.name || t("physical:kind_rack")}</option>)}
              </select>
              <span className="field-hint">{t("physical:rack_hint")}</span>
            </div>
          </>
        )}

        {item.kind === "rack" && (
          <>
            <div className="field">
              <label htmlFor="ph-units">{t("physical:units")}</label>
              <NumberInput id="ph-units" value={item.units} disabled={!canEdit} min={1}
                onChange={(units) => update({ units })} />
            </div>
            <div className="rack-ports">
              <strong>{t("physical:rack_ports", { count: rackPorts?.ports ?? 0 })}</strong>
              <span className="muted">
                {t("physical:rack_panels", { count: rackPorts?.panels ?? 0, ports: PANEL_PORTS })}
              </span>
            </div>
          </>
        )}

        <div className="field">
          <label htmlFor="ph-note">{t("physical:note")}</label>
          <textarea id="ph-note" rows={2} value={item.note ?? ""} disabled={!canEdit}
            onChange={(e) => update({ note: e.target.value })} />
        </div>

        <span className="section-label">{t("physical:cables_of", { count: linked.length })}</span>
        <ul className="link-list">
          {linked.map((cable) => {
            const path = summary.paths[cable.id];
            return (
              <li key={cable.id}>
                <button type="button" className="link-row" onClick={() => onSelect({ part: "cables", id: cable.id })}>
                  <span className="cable-dot" style={{ background: CABLE_KINDS[cable.kind]?.color }} />
                  <span>{nameOf(cable.from === item.id ? cable.to : cable.from)}</span>
                  <span className={`muted ${path?.over ? "danger-text" : ""}`}>{meters(path?.meters, language)}</span>
                </button>
              </li>
            );
          })}
          {!linked.length && <li className="muted">{t("physical:no_cables")}</li>}
        </ul>

        {canEdit && <button className="btn-danger btn-sm" onClick={onDelete}>{t("common:delete")}</button>}
      </aside>
    );
  }

  // ---------- trasa ----------
  if (selection?.part === "routes" && selected) {
    const route = selected;
    const length = routeLength(route);
    return (
      <aside className="card props-panel physical-props">
        {header(route.name || t(`physical:route_${route.kind}`), t("physical:route"), ROUTE_KINDS[route.kind]?.color)}
        <div className="field">
          <label htmlFor="ph-route-kind">{t("physical:route_kind")}</label>
          <select id="ph-route-kind" value={route.kind} disabled={!canEdit}
            onChange={(e) => onUpdate("routes", route.id, { kind: e.target.value })}>
            {Object.keys(ROUTE_KINDS).map((kind) => <option key={kind} value={kind}>{t(`physical:route_${kind}`)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="ph-route-name">{t("physical:name")}</label>
          <input id="ph-route-name" value={route.name ?? ""} disabled={!canEdit} maxLength={60}
            onChange={(e) => onUpdate("routes", route.id, { name: e.target.value })} />
        </div>
        <dl className="props-facts">
          <dt>{t("physical:length")}</dt>
          <dd>{length == null ? t("physical:no_scale_short") : meters(length, language)}</dd>
          <dt>{t("physical:points")}</dt>
          <dd>{route.points.length}</dd>
        </dl>
        <p className="field-hint props-hint">{t("physical:route_edit_hint")}</p>
        {canEdit && <button className="btn-danger btn-sm" onClick={onDelete}>{t("common:delete")}</button>}
      </aside>
    );
  }

  // ---------- kabel ----------
  if (selection?.part === "cables" && selected) {
    const cable = selected;
    const path = summary.paths[cable.id];
    const update = (changes) => onUpdate("cables", cable.id, changes);
    const kind = CABLE_KINDS[cable.kind] ?? CABLE_KINDS.cat6;
    return (
      <aside className="card props-panel physical-props">
        {header(`${nameOf(cable.from)} → ${nameOf(cable.to)}`, t("physical:cable"), kind.color)}
        <div className="field">
          <label htmlFor="ph-cable-kind">{t("physical:cable_kind")}</label>
          <select id="ph-cable-kind" value={cable.kind} disabled={!canEdit} onChange={(e) => update({ kind: e.target.value })}>
            {Object.keys(CABLE_KINDS).map((k) => <option key={k} value={k}>{t(`physical:cable_${k}`)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="ph-cable-count">{t("physical:cable_count")}</label>
          <NumberInput id="ph-cable-count" value={cable.count} min={1} disabled={!canEdit} onChange={(count) => update({ count })} />
        </div>
        <div className="field">
          <label htmlFor="ph-cable-label">{t("physical:cable_label")}</label>
          <input id="ph-cable-label" value={cable.label ?? ""} disabled={!canEdit} maxLength={40}
            placeholder={nameOf(cable.from)} onChange={(e) => update({ label: e.target.value })} />
        </div>
        <dl className="props-facts">
          <dt>{t("physical:length")}</dt>
          <dd className={path?.over ? "danger-text" : ""}>
            {pxPerMeter ? meters(path?.meters, language) : t("physical:no_scale_short")}
            {path?.over && ` (${t("physical:limit", { max: kind.maxLength })})`}
          </dd>
          <dt>{t("physical:routing")}</dt>
          <dd>{path?.routed ? t("physical:routed") : t("physical:straight")}</dd>
        </dl>
        <p className="field-hint props-hint">{t("physical:cable_hint", { reserve: summary.settings.reserve_m, pct: summary.settings.reserve_pct })}</p>
        {canEdit && <button className="btn-danger btn-sm" onClick={onDelete}>{t("common:delete")}</button>}
      </aside>
    );
  }

  // ---------- zestawienie ----------
  const settings = summary.settings;
  return (
    <aside className="card props-panel physical-props">
      <h3>{t("physical:summary")}</h3>
      <div className="summary-tiles">
        <div><strong>{summary.endpoints}</strong><span>{t("physical:sum_points")}</span></div>
        <div><strong>{summary.ports}</strong><span>{t("physical:sum_ports")}</span></div>
        <div><strong>{summary.cables}</strong><span>{t("physical:sum_cables")}</span></div>
        <div><strong>{meters(summary.longest || null, language)}</strong><span>{t("physical:sum_longest")}</span></div>
      </div>

      {summary.byKind.length > 0 && (
        <ul className="bom-list">
          {summary.byKind.map((entry) => (
            <li key={entry.kind}>
              <span className="bom-name"><span className="cable-dot" style={{ background: CABLE_KINDS[entry.kind].color }} />{t(`physical:cable_${entry.kind}`)}</span>
              <strong>{pxPerMeter ? meters(entry.meters, language) : "—"}</strong>
              {entry.reels > 0 && <span className="bom-sub">{t("physical:reels", { count: entry.reels, reel: CABLE_KINDS[entry.kind].reel })}</span>}
            </li>
          ))}
          {summary.racks.map(({ rack, ports, panels }) => (
            <li key={rack.id}>
              <span className="bom-name">{rack.name || t("physical:kind_rack")}</span>
              <strong>{t("physical:rack_ports", { count: ports })}</strong>
              <span className="bom-sub">{t("physical:rack_panels", { count: panels, ports: PANEL_PORTS })}</span>
            </li>
          ))}
          {summary.routesLength != null && summary.routesLength > 0 && (
            <li>
              <span className="bom-name">{t("physical:routes_total")}</span>
              <strong>{meters(summary.routesLength, language)}</strong>
            </li>
          )}
        </ul>
      )}

      {canEdit && (
        <div className="summary-actions">
          <button className="btn-primary btn-sm" onClick={onGenerate}>{t("physical:generate")}</button>
          <button className="btn-sm" onClick={onRenumber}>{t("physical:renumber")}</button>
          {!pxPerMeter && <button className="btn-sm" onClick={onScaleTool}>📏 {t("physical:set_scale")}</button>}
        </div>
      )}

      {summary.warnings.length > 0 && (
        <>
          <span className="section-label">{t("physical:check")}</span>
          <ul className="findings">
            {summary.warnings.slice(0, 12).map((w, index) => (
              <li key={index}>
                <button type="button" className={`finding ${w.level}`} disabled={!w.target}
                  onClick={() => w.target && onSelect({ part: w.key.startsWith("cable") ? "cables" : "items", id: w.target })}>
                  <span className="finding-icon" aria-hidden="true">{LEVEL_ICON[w.level]}</span>
                  <span>{t(`physical:warn_${w.key}`, { ...w, name: w.name || (w.kind ? t(`physical:kind_${w.kind}`) : "—") })}</span>
                </button>
              </li>
            ))}
            {summary.warnings.length > 12 && <li className="muted">{t("physical:more_warnings", { count: summary.warnings.length - 12 })}</li>}
          </ul>
        </>
      )}

      <span className="section-label">{t("physical:settings")}</span>
      <div className="settings-grid">
        <div className="field">
          <label htmlFor="ph-default-cable">{t("physical:default_cable")}</label>
          <select id="ph-default-cable" value={settings.cable} disabled={!canEdit} onChange={(e) => onSettings({ cable: e.target.value })}>
            {Object.keys(CABLE_KINDS).map((k) => <option key={k} value={k}>{t(`physical:cable_${k}`)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="ph-reserve">{t("physical:reserve_m")}</label>
          <NumberInput id="ph-reserve" value={settings.reserve_m} step={0.5} disabled={!canEdit}
            onChange={(v) => onSettings({ reserve_m: v ?? 0 })} />
        </div>
        <div className="field">
          <label htmlFor="ph-reserve-pct">{t("physical:reserve_pct")}</label>
          <NumberInput id="ph-reserve-pct" value={settings.reserve_pct} disabled={!canEdit}
            onChange={(v) => onSettings({ reserve_pct: v ?? 0 })} />
        </div>
      </div>
      <p className="field-hint props-hint">{t("physical:settings_hint")}</p>
    </aside>
  );
};

export default PhysicalPanel;

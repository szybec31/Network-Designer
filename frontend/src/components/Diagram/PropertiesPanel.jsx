import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { deviceModelType, findModel, modelLabel } from "../Device_Models/deviceCatalog";
import { CONNECTION_TYPES, DEVICE_TYPES, NOTE_COLORS, ZONE_COLORS, deviceType, deviceTypeName } from "./diagramConfig";
import { ipInSubnet, isValidIp, nextFreeIp, subnetForVlan } from "./diagramModel";

const LEVEL_ICON = { error: "✕", warning: "⚠", info: "i" };

const Swatches = ({ colors, value, onChange, disabled }) => (
  <div className="swatches">
    {colors.map((color) => (
      <button key={color} type="button" disabled={disabled} aria-label={color} style={{ background: color }}
        className={`swatch ${value === color ? "selected" : ""}`} onClick={() => onChange(color)} />
    ))}
  </div>
);

const DeviceProps = ({ device, topology, canEdit, update, vlans, subnets, models, focusName, onSelect }) => {
  const { t } = useTranslation();
  const nameRef = useRef(null);
  useEffect(() => {
    if (focusName && nameRef.current) {
      nameRef.current.focus();
      nameRef.current.select();
    }
  }, [focusName]);

  const type = deviceType(device);
  const devices = topology.devices ?? [];
  const byId = new Map(devices.map((d) => [d.id, d]));
  const subnet = subnetForVlan(subnets, device.vlan);
  const ip = (device.ip ?? "").trim();
  const inSubnet = ip ? ipInSubnet(ip, subnet) : null;
  const modelType = deviceModelType(device);
  const model = findModel(models, device);
  const modelOptions = models.filter((m) => !m.type || m.type === modelType);
  const vlanNames = vlans.map((v) => String(v.work_group ?? "").trim()).filter(Boolean);
  const links = (topology.connections ?? []).filter((c) => c.fromId === device.id || c.toId === device.id);
  const set = (changes) => update("devices", device.id, changes);

  return (
    <>
      <div className="props-title">
        {DEVICE_TYPES[type] && <img src={DEVICE_TYPES[type].image} alt="" />}
        <div>
          <span className="props-kind">{type ? deviceTypeName(type, t) : t("diagram:device")}</span>
          <h3>{device.name || "—"}</h3>
        </div>
      </div>

      <div className="field">
        <label htmlFor="dp-name">{t("diagram:name")}</label>
        <input id="dp-name" ref={nameRef} value={device.name ?? ""} maxLength={40} disabled={!canEdit}
          onChange={(e) => set({ name: e.target.value })} />
      </div>

      {modelType !== null && (
        <>
          <div className="field">
            <label htmlFor="dp-vlan">VLAN</label>
            <select id="dp-vlan" value={device.vlan ?? ""} disabled={!canEdit} onChange={(e) => set({ vlan: e.target.value })}>
              <option value="">—</option>
              {device.vlan && !vlanNames.includes(device.vlan) && <option value={device.vlan}>{device.vlan}</option>}
              {vlans.filter((v) => v.work_group).map((v) => (
                <option key={v._key ?? v.work_group} value={v.work_group}>
                  {v.id ? `${v.id} – ` : ""}{v.work_group}
                </option>
              ))}
            </select>
            {vlanNames.length === 0 && <span className="field-hint">{t("diagram:no_vlans")}</span>}
          </div>

          <div className="field">
            <label htmlFor="dp-ip">{t("diagram:ip")}</label>
            <div className="input-with-button">
              <input id="dp-ip" value={device.ip ?? ""} disabled={!canEdit} placeholder="192.168.1.10"
                className={ip && (!isValidIp(ip) || inSubnet === false) ? "invalid" : ""}
                onChange={(e) => set({ ip: e.target.value.trim() })} />
              {canEdit && subnet && (
                <button type="button" className="btn-sm btn-ghost" title={t("diagram:next_ip_hint")}
                  onClick={() => { const free = nextFreeIp(subnet, devices); if (free) set({ ip: free }); }}>
                  {t("diagram:next_ip")}
                </button>
              )}
            </div>
            {ip && !isValidIp(ip) && <span className="field-hint error">{t("diagram:ip_invalid")}</span>}
            {subnet && (
              <span className={`field-hint ${inSubnet === false ? "error" : ""}`}>
                {t("diagram:subnet_hint", { network: `${subnet.network}${subnet.prefix}`, first: subnet.first_host, last: subnet.last_host })}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="dp-model">{t("diagram:model")}</label>
            <select id="dp-model" value={model?._key ?? ""} disabled={!canEdit}
              onChange={(e) => {
                const chosen = models.find((m) => m._key === e.target.value);
                set(chosen ? { model_key: chosen._key, model: chosen.name } : { model_key: undefined, model: undefined });
              }}>
              <option value="">{modelOptions.length ? t("diagram:no_model") : t("diagram:no_models")}</option>
              {model && !modelOptions.includes(model) && <option value={model._key}>{modelLabel(model)}</option>}
              {modelOptions.map((m) => <option key={m._key ?? m.name} value={m._key}>{modelLabel(m)}</option>)}
            </select>
          </div>
        </>
      )}

      <div className="field">
        <label htmlFor="dp-desc">{t("diagram:description")}</label>
        <textarea id="dp-desc" rows={3} value={device.description ?? ""} disabled={!canEdit} maxLength={500}
          placeholder={t("diagram:description_placeholder")} onChange={(e) => set({ description: e.target.value })} />
      </div>

      <div className="field">
        <span className="field-label">{t("diagram:links", { count: links.length })}</span>
        {links.length === 0 ? (
          <span className="field-hint">{t("diagram:no_links")}</span>
        ) : (
          <ul className="link-list">
            {links.map((conn) => {
              const otherId = conn.fromId === device.id ? conn.toId : conn.fromId;
              const port = conn.fromId === device.id ? conn.from_port : conn.to_port;
              const style = CONNECTION_TYPES[conn.type];
              return (
                <li key={conn._key}>
                  <button type="button" className="link-row" onClick={() => onSelect({ part: "connections", key: conn._key })}>
                    <span className="link-swatch" style={{ background: style?.color ?? "#94a3b8" }} />
                    <span className="link-target">{byId.get(otherId)?.name || "—"}</span>
                    <span className="muted">{port || (style ? t(style.labelKey) : conn.type)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
};

const ConnectionProps = ({ conn, topology, canEdit, update, onSelect }) => {
  const { t } = useTranslation();
  const byId = new Map((topology.devices ?? []).map((d) => [d.id, d]));
  const from = byId.get(conn.fromId);
  const to = byId.get(conn.toId);
  const set = (changes) => update("connections", conn._key, changes);
  return (
    <>
      <div className="props-title">
        <span className="link-swatch big" style={{ background: CONNECTION_TYPES[conn.type]?.color ?? "#94a3b8" }} />
        <div>
          <span className="props-kind">{t("diagram:connection")}</span>
          <h3>
            <button type="button" className="inline-link" onClick={() => onSelect({ part: "devices", key: conn.fromId })}>{from?.name || "—"}</button>
            {" ↔ "}
            <button type="button" className="inline-link" onClick={() => onSelect({ part: "devices", key: conn.toId })}>{to?.name || "—"}</button>
          </h3>
        </div>
      </div>
      <div className="field">
        <label htmlFor="cp-type">{t("diagram:link_type")}</label>
        <select id="cp-type" value={conn.type} disabled={!canEdit} onChange={(e) => set({ type: e.target.value })}>
          {Object.entries(CONNECTION_TYPES).map(([type, config]) => (
            <option key={type} value={type}>{t(config.labelKey)}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="cp-from">{t("diagram:port_of", { name: from?.name || "—" })}</label>
        <input id="cp-from" value={conn.from_port ?? ""} maxLength={30} disabled={!canEdit} placeholder="Gi0/1"
          onChange={(e) => set({ from_port: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="cp-to">{t("diagram:port_of", { name: to?.name || "—" })}</label>
        <input id="cp-to" value={conn.to_port ?? ""} maxLength={30} disabled={!canEdit} placeholder="Gi0/24"
          onChange={(e) => set({ to_port: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="cp-label">{t("diagram:link_label")}</label>
        <input id="cp-label" value={conn.label ?? ""} maxLength={40} disabled={!canEdit} placeholder={t("diagram:link_label_placeholder")}
          onChange={(e) => set({ label: e.target.value })} />
      </div>
    </>
  );
};

const ZoneProps = ({ zone, canEdit, update }) => {
  const { t } = useTranslation();
  const set = (changes) => update("zones", zone._key, changes);
  return (
    <>
      <div className="props-title">
        <span className="zone-swatch" style={{ borderColor: zone.stroke }} />
        <div>
          <span className="props-kind">{t("diagram:zone")}</span>
          <h3>{zone.name || "—"}</h3>
        </div>
      </div>
      <div className="field">
        <label htmlFor="zp-name">{t("diagram:name")}</label>
        <input id="zp-name" value={zone.name ?? ""} maxLength={50} disabled={!canEdit} onChange={(e) => set({ name: e.target.value })} />
      </div>
      <div className="field">
        <span className="field-label">{t("diagram:color")}</span>
        <Swatches colors={ZONE_COLORS} value={zone.stroke} disabled={!canEdit}
          onChange={(color) => set({ stroke: color, fill: `${color}14` })} />
      </div>
      <span className="field-hint">{t("diagram:zone_hint")}</span>
    </>
  );
};

const NoteProps = ({ note, canEdit, update }) => {
  const { t } = useTranslation();
  const set = (changes) => update("notes", note.id, changes);
  return (
    <>
      <div className="props-title">
        <span className="note-glyph">T</span>
        <div>
          <span className="props-kind">{t("diagram:note_label")}</span>
          <h3>{(note.text ?? "").slice(0, 30) || "—"}</h3>
        </div>
      </div>
      <div className="field">
        <label htmlFor="np-text">{t("diagram:text")}</label>
        <textarea id="np-text" rows={3} value={note.text ?? ""} maxLength={300} disabled={!canEdit}
          onChange={(e) => set({ text: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="np-size">{t("diagram:font_size")}</label>
        <select id="np-size" value={note.fontSize ?? 16} disabled={!canEdit} onChange={(e) => set({ fontSize: Number(e.target.value) })}>
          {[12, 14, 16, 20, 24, 32].map((size) => <option key={size} value={size}>{size}px</option>)}
        </select>
      </div>
      <div className="field">
        <span className="field-label">{t("diagram:color")}</span>
        <Swatches colors={NOTE_COLORS} value={note.fill} disabled={!canEdit} onChange={(color) => set({ fill: color })} />
      </div>
    </>
  );
};

/** Panel po prawej: właściwości zaznaczonego elementu albo kontrola schematu. */
const PropertiesPanel = ({
  topology, selected, count, canEdit, update, onDelete, onDuplicate, onSelect, findings, vlans, subnets, models, focusName,
}) => {
  const { t } = useTranslation();

  if (count > 1) {
    return (
      <>
        <h3>{t("diagram:multi_selected", { count })}</h3>
        <p className="muted small">{t("diagram:multi_hint")}</p>
        {canEdit && (
          <div className="panel-actions">
            <button className="btn-sm" onClick={onDuplicate}>{t("diagram:duplicate")}</button>
            <button className="btn-sm btn-danger" onClick={onDelete}>{t("common:delete")}</button>
          </div>
        )}
      </>
    );
  }

  if (selected) {
    const props = { topology, canEdit, update, onSelect };
    let body = null;
    if (selected.part === "devices") {
      body = <DeviceProps device={selected.item} vlans={vlans} subnets={subnets} models={models} focusName={focusName} {...props} />;
    } else if (selected.part === "connections") {
      body = <ConnectionProps conn={selected.item} {...props} />;
    } else if (selected.part === "zones") {
      body = <ZoneProps zone={selected.item} {...props} />;
    } else {
      body = <NoteProps note={selected.item} {...props} />;
    }
    return (
      <>
        {body}
        {canEdit && (
          <div className="panel-actions">
            {selected.part !== "connections" && (
              <button className="btn-sm btn-ghost" onClick={onDuplicate}>{t("diagram:duplicate")}</button>
            )}
            <button className="btn-sm btn-danger" onClick={onDelete}>{t("common:delete")}</button>
          </div>
        )}
      </>
    );
  }

  const devices = topology.devices ?? [];
  return (
    <>
      <h3>{t("diagram:check_title")}</h3>
      <p className="muted small">
        {t("diagram:stats", { devices: devices.length, links: (topology.connections ?? []).length })}
      </p>
      {devices.length === 0 ? (
        <p className="muted small">{t("diagram:empty_hint")}</p>
      ) : findings.length === 0 ? (
        <p className="check-ok">✓ {t("diagram:check_ok")}</p>
      ) : (
        <ul className="findings">
          {findings.map((finding, index) => (
            <li key={`${finding.key}-${index}`}>
              <button type="button" className={`finding ${finding.level}`} onClick={() => finding.target && onSelect(finding.target)}>
                <span className="finding-icon" aria-hidden="true">{LEVEL_ICON[finding.level]}</span>
                <span>{t(`diagram:check_${finding.key}`, finding.params)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <h4 className="section-label">{t("diagram:shortcuts_title")}</h4>
      <ul className="shortcut-list">
        {["select", "pan", "box", "connect", "delete", "undo", "duplicate", "nudge"].map((key) => (
          <li key={key}>{t(`diagram:shortcut_${key}`)}</li>
        ))}
      </ul>
    </>
  );
};

export default PropertiesPanel;

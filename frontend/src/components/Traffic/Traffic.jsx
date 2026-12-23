import { useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import LiveNote from "../../live/LiveNote";
import { useLiveDocument } from "../../live/ProjectLive";
import { notify } from "../../ui/notify";
import { resourceLabel } from "../Workgroups/workgroupConfig";
import {
  BASES,
  DEFAULT_SETTINGS,
  DESTINATIONS,
  analyzeTraffic,
  formatLink,
  formatRate,
  isCustomized,
  profileOf,
} from "./trafficModel";
import "./Traffic.css";

const HINTS = ["hint_1", "hint_2", "hint_3", "hint_4", "hint_5"];
const DEST_CLASS = { internet: "dest-internet", server: "dest-server", lan: "dest-lan" };

/** Pole liczbowe: pusta wartość = brak nadpisania (wartość domyślna jako podpowiedź). */
const NumberField = ({ value, placeholder, onChange, disabled, min = 0, max, suffix, label }) => (
  <span className="num-field">
    <input
      type="number"
      min={min}
      max={max}
      value={value ?? ""}
      placeholder={placeholder}
      disabled={disabled}
      aria-label={label}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        const raw = e.target.value;
        if (raw === "") return onChange(undefined);
        const number = parseFloat(raw);
        if (Number.isFinite(number) && number >= min) onChange(max ? Math.min(number, max) : number);
      }}
    />
    {suffix && <span className="num-suffix">{suffix}</span>}
  </span>
);

const csvCell = (value) => {
  const text = String(value ?? "");
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

// Szacowanie ruchu (etap zbierania informacji): na podstawie grup roboczych i profili zasobów
// liczy ruch do i z Internetu, serwerowni i sieci lokalnej oraz dobiera przepływność łączy.
const Traffic = () => {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, setData, loaded, canEdit, lastChange } = useLiveDocument("traffic");
  const { data: groupData, loaded: groupsLoaded } = useLiveDocument("workgroups");
  const doc = useMemo(() => data ?? {}, [data]);
  const groups = useMemo(() => groupData ?? [], [groupData]);
  const lang = i18n.language;
  const rate = (kbps) => formatRate(kbps, lang);
  const link = (mbps) => formatLink(mbps, lang) ?? t("traffic:link_over");

  const result = useMemo(() => analyzeTraffic(doc, groups), [doc, groups]);
  const { settings } = result;

  // --- zmiany dokumentu (tylko zmienione pola – bez nadpisywania zmian innych osób) ---
  const setSection = (section, key, value) =>
    setData((prev) => {
      const current = { ...(prev?.[section] ?? {}) };
      if (value === undefined) delete current[key];
      else current[key] = value;
      return { ...(prev ?? {}), [section]: current };
    });

  const setSetting = (key, value) => setSection("settings", key, value);

  const setGroupConcurrency = (groupKey, value) =>
    setSection("groups", groupKey, value === undefined ? undefined : { concurrency: value });

  const setProfile = (resource, field, value) =>
    setData((prev) => {
      const profiles = { ...(prev?.profiles ?? {}) };
      const next = { ...profileOf(prev, resource), ...(profiles[resource] ?? {}) };
      if (value === undefined) delete next[field];
      else next[field] = value;
      profiles[resource] = next;
      return { ...(prev ?? {}), profiles };
    });

  const resetProfile = (resource) =>
    setData((prev) => {
      const profiles = { ...(prev?.profiles ?? {}) };
      delete profiles[resource];
      return { ...(prev ?? {}), profiles };
    });

  const resetAll = () => {
    setData(() => ({}));
    notify.success(t("traffic:reset_done"));
  };

  // --- eksport ---
  const downloadCSV = () => {
    const header = [
      t("traffic:col_group"), t("traffic:col_active"),
      `${t("traffic:dest_internet")} ↓ [kb/s]`, `${t("traffic:dest_internet")} ↑ [kb/s]`,
      `${t("traffic:dest_server")} ↓ [kb/s]`, `${t("traffic:dest_server")} ↑ [kb/s]`,
      `${t("traffic:dest_lan")} ↓ [kb/s]`, `${t("traffic:dest_lan")} ↑ [kb/s]`,
      `${t("traffic:col_total")} ↓ [kb/s]`, `${t("traffic:col_total")} ↑ [kb/s]`, t("traffic:col_link") + " [Mb/s]",
    ];
    const rows = result.rows.map((row) => [
      row.group.name, row.activeUsers,
      ...DESTINATIONS.flatMap((dest) => [Math.round(row.flows[dest].down), Math.round(row.flows[dest].up)]),
      Math.round(row.down), Math.round(row.up), row.link ?? "",
    ]);
    const csv = [header, ...rows].map((line) => line.map(csvCell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `ruch_sieciowy_projekt_${id}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const ready = loaded && groupsLoaded;
  const maxResource = Math.max(1, ...result.resources.map((item) => item.down + item.up));
  const usedResources = result.resources.map((item) => item.resource);

  const summary = [
    {
      key: "internet",
      down: { label: t("traffic:sum_download"), value: result.internet.down },
      up: { label: t("traffic:sum_upload"), value: result.internet.up },
      link: result.internet.link,
      linkLabel: t("traffic:sum_internet_link"),
    },
    {
      key: "server",
      down: { label: t("traffic:sum_from_server"), value: result.server.down },
      up: { label: t("traffic:sum_to_server"), value: result.server.up },
      link: result.server.link,
      linkLabel: t("traffic:sum_server_link"),
    },
    {
      key: "lan",
      down: { label: t("traffic:sum_download"), value: result.totals.lan.down },
      up: { label: t("traffic:sum_upload"), value: result.totals.lan.up },
    },
  ];

  return (
    <PageLayout backTo={`/project/${id}`} info={["traffic:info_p1", "traffic:info_p2"]}>
      <main className="main-content traffic-page">
        <section className="card">
          <div className="card-header traffic-header">
            <div>
              <h2>{t("traffic:title")}</h2>
              <p className="muted">{t("traffic:subtitle")}</p>
            </div>
            <div className="traffic-settings">
              {[
                ["concurrency", 1, 100],
                ["growth", 0, 500],
                ["utilization", 10, 100],
              ].map(([key, min, max]) => (
                <label key={key} className="field compact" title={t(`traffic:set_${key}_hint`)}>
                  <span>{t(`traffic:set_${key}`)}</span>
                  <NumberField
                    value={doc.settings?.[key]}
                    placeholder={String(DEFAULT_SETTINGS[key])}
                    min={min}
                    max={max}
                    suffix="%"
                    disabled={!canEdit}
                    label={t(`traffic:set_${key}`)}
                    onChange={(value) => setSetting(key, value)}
                  />
                </label>
              ))}
            </div>
          </div>

          {ready && groups.length === 0 ? (
            <div className="empty-state">
              <p>{t("traffic:empty")}</p>
              <button className="btn-primary" onClick={() => navigate(`/project/${id}/workgroups`)}>
                {t("traffic:go_workgroups")}
              </button>
            </div>
          ) : (
            <>
              <div className="traffic-summary">
                {summary.map((card) => (
                  <div key={card.key} className={`traffic-card ${DEST_CLASS[card.key]}`}>
                    <div className="traffic-card-title">
                      <span className="dest-dot" />
                      {t(`traffic:dest_${card.key}`)}
                    </div>
                    <div className="traffic-card-flows">
                      <div>
                        <span className="flow-value">↓ {rate(card.down.value)}</span>
                        <span className="muted">{card.down.label}</span>
                      </div>
                      <div>
                        <span className="flow-value">↑ {rate(card.up.value)}</span>
                        <span className="muted">{card.up.label}</span>
                      </div>
                    </div>
                    {card.linkLabel ? (
                      <div className="traffic-card-link">
                        <span className="muted">{card.linkLabel}</span>
                        <strong>{card.link ? link(card.link) : "—"}</strong>
                      </div>
                    ) : (
                      <div className="traffic-card-link">
                        <span className="muted">{t("traffic:sum_lan_note")}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <p className="muted traffic-formula">
                {t("traffic:formula", {
                  growth: settings.growth,
                  utilization: settings.utilization,
                })}
              </p>

              <div className="table-wrap">
                <table className="table traffic-table">
                  <thead>
                    <tr>
                      <th rowSpan={2}>{t("traffic:col_group")}</th>
                      <th rowSpan={2} className="num">{t("traffic:col_active")}</th>
                      {DESTINATIONS.map((dest) => (
                        <th key={dest} colSpan={2} className={`num group-head ${DEST_CLASS[dest]}`}>
                          <span className="dest-dot" /> {t(`traffic:dest_${dest}`)}
                        </th>
                      ))}
                      <th colSpan={2} className="num group-head">{t("traffic:col_total")}</th>
                      <th rowSpan={2} className="num">{t("traffic:col_link")}</th>
                    </tr>
                    <tr>
                      {[...DESTINATIONS, "total"].map((dest) => [
                        <th key={`${dest}-d`} className="num sub-head" title={t("traffic:down_hint")}>↓</th>,
                        <th key={`${dest}-u`} className="num sub-head" title={t("traffic:up_hint")}>↑</th>,
                      ])}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row, index) => (
                      <tr key={row.group._key ?? index}>
                        <td>
                          <strong>{row.group.name || "—"}</strong>
                          <div className="muted row-meta">
                            {t("traffic:row_meta", { users: Number(row.group.users) || 0, devices: row.devices })}
                          </div>
                        </td>
                        <td className="num">
                          <div className="active-cell">
                            <strong>{row.activeUsers}</strong>
                            <NumberField
                              value={doc.groups?.[row.group._key]?.concurrency}
                              placeholder={String(settings.concurrency)}
                              min={1}
                              max={100}
                              suffix="%"
                              disabled={!canEdit || !row.group._key}
                              label={t("traffic:group_concurrency", { name: row.group.name || "—" })}
                              onChange={(value) => setGroupConcurrency(row.group._key, value)}
                            />
                          </div>
                        </td>
                        {DESTINATIONS.map((dest) => [
                          <td key={`${dest}-d`} className="num rate">{rate(row.flows[dest].down)}</td>,
                          <td key={`${dest}-u`} className="num rate">{rate(row.flows[dest].up)}</td>,
                        ])}
                        <td className="num rate total">{rate(row.down)}</td>
                        <td className="num rate total">{rate(row.up)}</td>
                        <td className="num">
                          {row.link === 0 ? (
                            <span className="muted">—</span>
                          ) : (
                            <span className={`badge ${row.link ? "accent" : "danger"}`}
                              title={t("traffic:required", { value: rate(row.required) })}>
                              {link(row.link)}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td><strong>{t("traffic:col_sum")}</strong></td>
                      <td className="num">
                        <strong>{result.rows.reduce((sum, row) => sum + row.activeUsers, 0)}</strong>
                      </td>
                      {DESTINATIONS.map((dest) => [
                        <td key={`${dest}-d`} className="num rate">{rate(result.totals[dest].down)}</td>,
                        <td key={`${dest}-u`} className="num rate">{rate(result.totals[dest].up)}</td>,
                      ])}
                      <td className="num rate total">{rate(result.rows.reduce((sum, row) => sum + row.down, 0))}</td>
                      <td className="num rate total">{rate(result.rows.reduce((sum, row) => sum + row.up, 0))}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>

              {result.warnings.length > 0 && (
                <ul className="traffic-warnings">
                  {result.warnings.map((warning, index) => (
                    <li key={index}>
                      <span className="warn-icon">⚠</span>
                      {t(`traffic:warn_${warning.key}`, warning)}
                    </li>
                  ))}
                </ul>
              )}

              <div className="toolbar">
                <div className="actions">
                  {canEdit && (
                    <button className="btn-ghost" onClick={resetAll}>{t("traffic:reset_all")}</button>
                  )}
                </div>
                <div className="actions">
                  <button onClick={downloadCSV}>⤓ {t("traffic:download_csv")}</button>
                </div>
              </div>
            </>
          )}
          <LiveNote lastChange={lastChange} canEdit={canEdit} />
        </section>

        {groups.length > 0 && (
          <div className="traffic-columns">
            <section className="card">
              <h3>{t("traffic:resources_title")}</h3>
              <p className="muted">{t("traffic:resources_intro")}</p>
              {result.resources.length === 0 ? (
                <p className="muted">{t("traffic:resources_empty")}</p>
              ) : (
                <ul className="resource-bars">
                  {result.resources.map((item) => (
                    <li key={item.resource}>
                      <div className="resource-bar-label">
                        <span>
                          <span className={`dest-dot ${DEST_CLASS[item.dest]}`} /> {resourceLabel(t, item.resource)}
                        </span>
                        <span className="muted">↓ {rate(item.down)} · ↑ {rate(item.up)}</span>
                      </div>
                      <div className="resource-bar">
                        <span
                          className={`bar-down ${DEST_CLASS[item.dest]}`}
                          style={{ width: `${(item.down / maxResource) * 100}%` }}
                        />
                        <span
                          className={`bar-up ${DEST_CLASS[item.dest]}`}
                          style={{ width: `${(item.up / maxResource) * 100}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card">
              <h3>{t("traffic:profiles_title")}</h3>
              <p className="muted">{t("traffic:profiles_intro")}</p>
              {usedResources.length === 0 ? (
                <p className="muted">{t("traffic:resources_empty")}</p>
              ) : (
                <div className="table-wrap">
                  <table className="table profiles-table">
                    <thead>
                      <tr>
                        <th>{t("traffic:col_resource")}</th>
                        <th>{t("traffic:col_dest")}</th>
                        <th className="num">↓ kb/s</th>
                        <th className="num">↑ kb/s</th>
                        <th>{t("traffic:col_basis")}</th>
                        <th aria-label={t("traffic:reset")} />
                      </tr>
                    </thead>
                    <tbody>
                      {usedResources.map((resource) => {
                        const profile = profileOf(doc, resource);
                        const custom = isCustomized(doc, resource);
                        return (
                          <tr key={resource} className={custom ? "customized" : ""}>
                            <td>{resourceLabel(t, resource)}</td>
                            <td>
                              <select value={profile.dest} disabled={!canEdit}
                                onChange={(e) => setProfile(resource, "dest", e.target.value)}>
                                {DESTINATIONS.map((dest) => (
                                  <option key={dest} value={dest}>{t(`traffic:dest_${dest}`)}</option>
                                ))}
                              </select>
                            </td>
                            {["down", "up"].map((field) => (
                              <td key={field} className="num">
                                <NumberField
                                  value={profile[field]}
                                  disabled={!canEdit}
                                  label={`${resourceLabel(t, resource)} ${field === "down" ? "↓" : "↑"}`}
                                  onChange={(value) => setProfile(resource, field, value ?? 0)}
                                />
                              </td>
                            ))}
                            <td>
                              <select value={profile.basis} disabled={!canEdit}
                                onChange={(e) => setProfile(resource, "basis", e.target.value)}>
                                {BASES.map((basis) => (
                                  <option key={basis} value={basis}>{t(`traffic:basis_${basis}`)}</option>
                                ))}
                              </select>
                            </td>
                            <td className="row-actions">
                              {custom && canEdit && (
                                <button className="btn-sm btn-ghost btn-icon" title={t("traffic:reset")}
                                  onClick={() => resetProfile(resource)}>
                                  ↺
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        <details className="card traffic-hints">
          <summary>{t("traffic:hints_title")}</summary>
          <ol>
            {HINTS.map((key) => (
              <li key={key}>{t(`traffic:${key}`)}</li>
            ))}
          </ol>
        </details>
      </main>
    </PageLayout>
  );
};

export default Traffic;


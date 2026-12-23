import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import WorkgroupForm from "./WorkgroupForm";
import useBuildings from "../FloorPlan/useBuildings";
import { locationOptions } from "../FloorPlan/buildingsModel";
import LiveNote from "../../live/LiveNote";
import { useLiveDocument } from "../../live/ProjectLive";
import { deepEqual, newKey, withKeys } from "../../live/ops";
import { downloadFile } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import { confirmDelete, confirmDialog, notify } from "../../ui/notify";
import {
  EMPTY_GROUP,
  SENSITIVE,
  TEMPLATES,
  estimateHosts,
  groupWarnings,
  resourceLabel,
} from "./workgroupConfig";
import "./Workgroups.css";

const SENSITIVITY_BADGE = { public: "muted", internal: "accent", confidential: "", restricted: "danger" };
const HINTS = ["hint_1", "hint_2", "hint_3", "hint_4", "hint_5", "hint_6"];

// Grupy robocze (etap zbierania informacji): kto korzysta z sieci, z jakich zasobów
// i jakie ma wymagania. Tabela jest edytowana na żywo; grupy można przenieść do modułu VLAN.
const Workgroups = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const notifyError = useApiNotify();
  const { data, setData, loaded, canEdit, lastChange } = useLiveDocument("workgroups");
  const { setData: setVlans } = useLiveDocument("vlan");
  const groups = data ?? [];
  // budynki i piętra z modułu „Plany pięter” – podpowiedzi lokalizacji grupy
  const { buildings } = useBuildings(id);
  // edytowana grupa: { key (null = nowa), original, form }
  const [editing, setEditing] = useState(null);
  const [showTemplates, setShowTemplates] = useState(false);

  // starsze wiersze bez klucza dostają go raz – zmiany różnych osób trafiają wtedy do właściwych grup
  useEffect(() => {
    if (loaded && canEdit && groups.some((group) => !group._key)) setData((prev) => withKeys(prev));
  }, [loaded, canEdit, groups, setData]);

  const openNew = (template) => {
    const form = { ...EMPTY_GROUP, ...template };
    setEditing({ key: null, original: form, form });
  };

  const openEdit = (group) => {
    const form = { ...EMPTY_GROUP, ...group };
    setEditing({ key: group._key, original: form, form });
  };

  const saveGroup = (form) => {
    if (editing.key === null) {
      setData((prev) => [...withKeys(prev), { _key: newKey(), ...form }]);
    } else {
      // zapisujemy tylko zmienione pola – nie nadpisujemy zmian innych osób w tej samej grupie
      const changes = Object.fromEntries(
        Object.entries(form).filter(([field, value]) => !deepEqual(value, editing.original[field]))
      );
      if (!groups.some((group) => group._key === editing.key)) {
        notify.warning(t("workgroups:deleted_meanwhile"));
      } else {
        setData((prev) => prev.map((group) => (group._key === editing.key ? { ...group, ...changes } : group)));
      }
    }
    setEditing(null);
  };

  const addTemplate = (template) => {
    const { id: templateId, ...fields } = template;
    setData((prev) => [
      ...withKeys(prev),
      { ...EMPTY_GROUP, ...fields, _key: newKey(), name: t(`workgroups:tpl_${templateId}`) },
    ]);
    setShowTemplates(false);
    notify.success(t("workgroups:template_added", { name: t(`workgroups:tpl_${templateId}`) }));
  };

  const removeGroup = async (group) => {
    if (!(await confirmDelete(t("workgroups:delete_confirm", { name: group.name || "—" })))) return;
    setData((prev) => prev.filter((item) => item._key !== group._key));
  };

  // Przeniesienie do VLAN: grupy o tej samej nazwie dostają nową liczbę hostów, pozostałe – nowy VLAN.
  const exportToVlan = async () => {
    const candidates = groups.filter((group) => group.name?.trim() && estimateHosts(group) > 0);
    if (candidates.length === 0) {
      notify.warning(t("workgroups:vlan_nothing"));
      return;
    }
    const confirmed = await confirmDialog({
      title: t("workgroups:to_vlan"),
      message: t("workgroups:vlan_confirm", { count: candidates.length }),
      confirmLabel: t("workgroups:to_vlan"),
    });
    if (!confirmed) return;

    let added = 0;
    let updated = 0;
    setVlans((prev) => {
      const rows = withKeys(prev ?? []);
      const byName = new Map(rows.map((row) => [String(row.work_group).trim().toLowerCase(), row]));
      const usedIds = new Set(rows.map((row) => Number(row.id)).filter(Boolean));
      let nextId = 10;
      const freeId = () => {
        while (usedIds.has(nextId)) nextId += 10;
        usedIds.add(nextId);
        return nextId;
      };
      const result = rows.map((row) => ({ ...row }));
      candidates.forEach((group) => {
        const hosts = String(estimateHosts(group));
        const existing = byName.get(group.name.trim().toLowerCase());
        if (existing) {
          result.find((row) => row._key === existing._key).hosts = hosts;
          updated += 1;
        } else {
          result.push({ _key: newKey(), id: String(freeId()), work_group: group.name.trim(), hosts });
          added += 1;
        }
      });
      return result;
    });
    notify.success(t("workgroups:vlan_done", { added, updated }));
  };

  const downloadCSV = () =>
    downloadFile(`/api/projects/${id}/workgroups/export/`, `grupy_robocze_projekt_${id}.csv`).catch(notifyError);

  const totals = {
    groups: groups.length,
    users: groups.reduce((sum, group) => sum + (Number(group.users) || 0), 0),
    hosts: groups.reduce((sum, group) => sum + estimateHosts(group), 0),
    sensitive: groups.filter((group) => SENSITIVE.includes(group.sensitivity)).length,
  };

  return (
    <PageLayout backTo={`/project/${id}`} info={["workgroups:info_p1", "workgroups:info_p2"]}>
      <main className="main-content workgroups-page">
        {editing && (
          <WorkgroupForm
            initial={editing.form}
            isNew={editing.key === null}
            onSave={saveGroup}
            onClose={() => setEditing(null)}
            locations={locationOptions(buildings)}
          />
        )}

        {showTemplates && (
          <div className="modal-backdrop" onClick={() => setShowTemplates(false)}>
            <div className="modal workgroup-modal" onClick={(e) => e.stopPropagation()}>
              <button className="btn-ghost btn-icon modal-close" onClick={() => setShowTemplates(false)}
                aria-label={t("common:close")}>
                ✕
              </button>
              <h3>{t("workgroups:templates_title")}</h3>
              <p className="muted templates-intro">{t("workgroups:templates_intro")}</p>
              <div className="template-grid">
                {TEMPLATES.map((template) => (
                  <button key={template.id} className="template-card" onClick={() => addTemplate(template)}>
                    <strong>{t(`workgroups:tpl_${template.id}`)}</strong>
                    <span className="muted">
                      {t("workgroups:template_meta", { users: template.users, hosts: estimateHosts(template) })}
                    </span>
                    <span className="template-resources">
                      {template.resources.map((resource) => resourceLabel(t, resource)).join(", ")}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <section className="card">
          <div className="card-header workgroups-header">
            <div>
              <h2>{t("workgroups:title")}</h2>
              <p className="muted">{t("workgroups:subtitle")}</p>
            </div>
            {canEdit && (
              <div className="actions">
                <button className="btn-ghost" onClick={() => setShowTemplates(true)}>{t("workgroups:from_template")}</button>
                <button className="btn-primary" onClick={() => openNew()}>+ {t("workgroups:add_btn")}</button>
              </div>
            )}
          </div>

          <div className="stat-row">
            {["groups", "users", "hosts", "sensitive"].map((key) => (
              <div key={key} className="stat-tile">
                <span className="stat-value">{totals[key]}</span>
                <span className="stat-label">{t(`workgroups:stat_${key}`)}</span>
              </div>
            ))}
          </div>

          {loaded && groups.length === 0 ? (
            <div className="empty-state">
              <p>{t("workgroups:empty")}</p>
              {canEdit && (
                <button className="btn-primary" onClick={() => setShowTemplates(true)}>
                  {t("workgroups:from_template")}
                </button>
              )}
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table workgroups-table">
                <thead>
                  <tr>
                    <th>{t("workgroups:col_name")}</th>
                    <th className="num">{t("workgroups:col_users")}</th>
                    <th className="num">{t("workgroups:col_hosts")}</th>
                    <th>{t("workgroups:col_resources")}</th>
                    <th>{t("workgroups:col_access")}</th>
                    <th>{t("workgroups:col_sensitivity")}</th>
                    <th>{t("workgroups:col_priority")}</th>
                    <th>{t("workgroups:col_notes")}</th>
                    <th aria-label={t("workgroups:actions")} />
                  </tr>
                </thead>
                <tbody>
                  {groups.map((group, index) => {
                    const warnings = groupWarnings(group, groups);
                    return (
                      <tr
                        key={group._key ?? index}
                        className={canEdit ? "clickable" : ""}
                        onClick={canEdit ? () => openEdit(group) : undefined}
                      >
                        <td>
                          <div className="group-name">
                            {warnings.length > 0 && (
                              <span
                                className="warn-icon"
                                title={warnings.map((warning) => t(`workgroups:warn_${warning}`)).join("\n")}
                                aria-label={t("workgroups:warnings")}
                              >
                                ⚠
                              </span>
                            )}
                            <strong>{group.name || "—"}</strong>
                          </div>
                          {group.location && <div className="muted group-location">{group.location}</div>}
                        </td>
                        <td className="num">{group.users || 0}</td>
                        <td className="num">
                          <strong>{estimateHosts(group)}</strong>
                        </td>
                        <td>
                          <ul className="spec-chips">
                            {(group.resources ?? []).map((resource) => (
                              <li key={resource}>{resourceLabel(t, resource)}</li>
                            ))}
                          </ul>
                        </td>
                        <td>{t(`workgroups:access_${group.access || "wired"}`)}</td>
                        <td>
                          <span className={`badge ${SENSITIVITY_BADGE[group.sensitivity] ?? "muted"}`}>
                            {t(`workgroups:sens_${group.sensitivity || "internal"}`)}
                          </span>
                        </td>
                        <td>
                          <span className={`priority priority-${group.priority || "medium"}`}>
                            {t(`workgroups:prio_${group.priority || "medium"}`)}
                          </span>
                        </td>
                        <td className="group-notes" title={group.notes}>{group.notes}</td>
                        <td className="row-actions">
                          {canEdit && (
                            <button
                              className="btn-sm btn-icon btn-ghost"
                              title={t("workgroups:delete")}
                              onClick={(e) => {
                                e.stopPropagation();
                                removeGroup(group);
                              }}
                            >
                              ✕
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

          <div className="toolbar">
            <div className="actions">
              {canEdit && (
                <button onClick={exportToVlan}>
                  → {t("workgroups:to_vlan")}
                </button>
              )}
            </div>
            <div className="actions">
              <button onClick={downloadCSV}>⤓ {t("workgroups:download_csv")}</button>
            </div>
          </div>
          <LiveNote lastChange={lastChange} canEdit={canEdit} />
        </section>

        <details className="card workgroup-hints">
          <summary>{t("workgroups:hints_title")}</summary>
          <ol>
            {HINTS.map((key) => (
              <li key={key}>{t(`workgroups:${key}`)}</li>
            ))}
          </ol>
          <p className="muted">{t("workgroups:hints_rule")}</p>
        </details>
      </main>
    </PageLayout>
  );
};

export default Workgroups;

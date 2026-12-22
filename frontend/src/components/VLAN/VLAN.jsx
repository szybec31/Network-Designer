import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import LiveNote from "../../live/LiveNote";
import { useLiveDocument } from "../../live/ProjectLive";
import { newKey, withKeys } from "../../live/ops";
import { downloadFile } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import { blockNegativeNumberKeys } from "../../utils/inputs";
import "./VLAN.css";

const emptyRow = () => ({ _key: newKey(), id: "", work_group: "", hosts: "" });

// Tabela VLAN-ów edytowana na żywo – zmiany zapisują się automatycznie.
const VLAN = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const notifyError = useApiNotify();
  const { data, setData, loaded, canEdit, lastChange } = useLiveDocument("vlan");
  const rows = data ?? [];

  const update = (change) => setData((prev) => change(withKeys(prev)));

  // indeks dotyczy aktualnie wyświetlanych wierszy; diff i tak rozpoznaje wiersze po kluczu _key
  const handleChange = (index, field, value) =>
    update((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  const addRow = () => update((prev) => [...prev, emptyRow()]);
  const removeRow = (index) => update((prev) => prev.filter((_, i) => i !== index));

  const downloadCSV = () => downloadFile(`/api/projects/${id}/vlans/export/`, `vlan_projekt_${id}.csv`).catch(notifyError);

  return (
    <PageLayout backTo={`/project/${id}`} info={["vlan:info_p1", "vlan:info_p2"]}>
      <main className="main-content">
        <div className="card module-card vlan-card">
          <h2>{t("vlan:title")}</h2>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("vlan:vlanId")}</th>
                  <th>{t("vlan:name")}</th>
                  <th>{t("vlan:quantity")}</th>
                  {canEdit && <th aria-label={t("vlan:removeRow")} />}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row._key ?? index}>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={row.id}
                        disabled={!canEdit}
                        onKeyDown={blockNegativeNumberKeys}
                        onChange={(e) => handleChange(index, "id", e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        value={row.work_group}
                        disabled={!canEdit}
                        onChange={(e) => handleChange(index, "work_group", e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={row.hosts}
                        disabled={!canEdit}
                        onKeyDown={blockNegativeNumberKeys}
                        onChange={(e) => handleChange(index, "hosts", e.target.value)}
                      />
                    </td>
                    {canEdit && (
                      <td className="row-actions">
                        <button
                          className="btn-sm btn-icon btn-ghost"
                          title={t("vlan:removeRow")}
                          onClick={() => removeRow(index)}
                        >
                          ✕
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {loaded && rows.length === 0 && <p className="empty-state">{t("live:no_rows")}</p>}
          </div>

          <div className="toolbar">
            <div className="actions">
              {canEdit && <button onClick={addRow}>+ {t("vlan:addRow")}</button>}
            </div>
            <div className="actions">
              <button onClick={downloadCSV}>⤓ {t("vlan:downloadCSV")}</button>
            </div>
          </div>
          <LiveNote lastChange={lastChange} canEdit={canEdit} />
        </div>
      </main>
    </PageLayout>
  );
};

export default VLAN;

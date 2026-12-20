import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import { api, downloadFile } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import { blockNegativeNumberKeys } from "../../utils/inputs";
import "./VLAN.css";
import { notify } from "../../ui/notify";

const emptyRow = () => ({ id: "", work_group: "", hosts: "" });

const VLAN = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const notifyError = useApiNotify();
  const [rows, setRows] = useState([emptyRow()]);

  useEffect(() => {
    api.get(`/api/projects/${id}/vlans/`)
      .then((data) => data.length > 0 && setRows(data))
      .catch(notifyError);
  }, [id, notifyError]);

  const handleChange = (index, field, value) => {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const addRow = () => setRows((prev) => [...prev, emptyRow()]);
  const removeRow = () => setRows((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));

  const handleSave = async () => {
    try {
      setRows(await api.put(`/api/projects/${id}/vlans/`, rows));
      notify.success(t("vlan:saveSuccess"));
    } catch (err) {
      notifyError(err);
    }
  };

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
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={index}>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={row.id}
                        onKeyDown={blockNegativeNumberKeys}
                        onChange={(e) => handleChange(index, "id", e.target.value)}
                      />
                    </td>
                    <td>
                      <input value={row.work_group} onChange={(e) => handleChange(index, "work_group", e.target.value)} />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        value={row.hosts}
                        onKeyDown={blockNegativeNumberKeys}
                        onChange={(e) => handleChange(index, "hosts", e.target.value)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="toolbar">
            <div className="actions">
              <button onClick={addRow}>+ {t("vlan:addRow")}</button>
              <button className="btn-ghost" onClick={removeRow}>− {t("vlan:removeRow")}</button>
            </div>
            <div className="actions">
              <button onClick={downloadCSV}>⤓ {t("vlan:downloadCSV")}</button>
              <button className="btn-primary" onClick={handleSave}>{t("vlan:handleSave")}</button>
            </div>
          </div>
        </div>
      </main>
    </PageLayout>
  );
};

export default VLAN;

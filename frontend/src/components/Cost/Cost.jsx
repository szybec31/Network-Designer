import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import { api, downloadFile } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import { blockNegativeNumberKeys } from "../../utils/inputs";
import "./Cost.css";
import { notify } from "../../ui/notify";

const emptyRow = (item = "") => ({ item, quantity: "", price: "", total: 0 });

const rowTotal = ({ quantity, price }) => {
  const q = parseFloat(quantity);
  const p = parseFloat(price);
  return Number.isNaN(q) || Number.isNaN(p) ? 0 : parseFloat((q * p).toFixed(2));
};

const CostTable = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const notifyError = useApiNotify();
  const [rows, setRows] = useState([emptyRow()]);
  const [deviceModels, setDeviceModels] = useState([]);

  useEffect(() => {
    Promise.all([api.get(`/api/projects/${id}/cost-estimate/`), api.get(`/api/projects/${id}/devices/`)])
      .then(([estimate, models]) => {
        if (estimate.length > 0) setRows(estimate);
        setDeviceModels(models);
      })
      .catch(notifyError);
  }, [id, notifyError]);

  const handleChange = (index, field, value) => {
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const updated = { ...row, [field]: value };
        return { ...updated, total: rowTotal(updated) };
      })
    );
  };

  const addRow = () => setRows((prev) => [...prev, emptyRow()]);
  const removeRow = () => setRows((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));

  const addAllModelsToCost = () => {
    if (deviceModels.length === 0) {
      notify.warning(t("cost:noModels"));
      return;
    }
    setRows((prev) => [...prev, ...deviceModels.map((model) => emptyRow(model.name || t("cost:unknownDevice")))]);
  };

  const handleSave = async () => {
    try {
      setRows(await api.put(`/api/projects/${id}/cost-estimate/`, rows));
      notify.success(t("cost:saveSuccess"));
    } catch (err) {
      notifyError(err);
    }
  };

  const downloadCSV = () =>
    downloadFile(`/api/projects/${id}/cost-estimate/export/`, `kosztorys_projekt_${id}.csv`).catch(notifyError);

  const totalSum = rows.reduce((sum, row) => sum + (parseFloat(row.total) || 0), 0).toFixed(2);

  return (
    <PageLayout backTo={`/project/${id}`} info={["cost:info_p1", "cost:info_p2"]}>
      <main className="main-content">
        <div className="card module-card cost-card">
          <h2>{t("cost:title")}</h2>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th className="device">{t("cost:col1")}</th>
                  <th className="quantity num">{t("cost:col2")}</th>
                  <th className="cost num">{t("cost:col3")}</th>
                  <th className="total num">{t("cost:sum1")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={index}>
                    <td>
                      <input value={row.item} onChange={(e) => handleChange(index, "item", e.target.value)} />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        className="num"
                        value={row.quantity}
                        onKeyDown={blockNegativeNumberKeys}
                        onChange={(e) => handleChange(index, "quantity", e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="num"
                        value={row.price}
                        onKeyDown={blockNegativeNumberKeys}
                        onChange={(e) => handleChange(index, "price", e.target.value)}
                      />
                    </td>
                    <td className="num">{(parseFloat(row.total) || 0).toFixed(2)}</td>
                  </tr>
                ))}
                <tr className="summary">
                  <td colSpan="3">{t("cost:sum")}</td>
                  <td className="num">{totalSum}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="toolbar">
            <div className="actions">
              <button onClick={addRow}>+ {t("cost:addRow")}</button>
              <button className="btn-ghost" onClick={removeRow}>− {t("cost:removeRow")}</button>
              <button className="btn-ghost" onClick={addAllModelsToCost}>{t("cost:load_models")}</button>
            </div>
            <div className="actions">
              <button onClick={downloadCSV}>⤓ {t("cost:downloadCSV")}</button>
              <button className="btn-primary" onClick={handleSave}>{t("cost:handleSave")}</button>
            </div>
          </div>
        </div>
      </main>
    </PageLayout>
  );
};

export default CostTable;

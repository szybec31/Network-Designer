import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import LiveNote from "../../live/LiveNote";
import { useLiveDocument } from "../../live/ProjectLive";
import { newKey, withKeys } from "../../live/ops";
import { downloadFile } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import { blockNegativeNumberKeys } from "../../utils/inputs";
import "./Cost.css";
import { notify } from "../../ui/notify";
import { useCurrency } from "../../currency/useCurrency";
import { CurrencySelect, CurrencySettings, CurrencyTotal } from "../../currency/CurrencySettings";
import { modelLabel } from "../Device_Models/deviceCatalog";

const emptyRow = (item = "", price = "", currency = "PLN") =>
  ({ _key: newKey(), item, quantity: "", price, currency, total: 0 });

const rowTotal = ({ quantity, price }) => {
  const q = parseFloat(quantity);
  const p = parseFloat(price);
  return Number.isNaN(q) || Number.isNaN(p) ? 0 : parseFloat((q * p).toFixed(2));
};

// Kosztorys edytowany na żywo – zmiany zapisują się automatycznie.
const CostTable = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const notifyError = useApiNotify();
  const { data, setData, loaded, canEdit, lastChange } = useLiveDocument("cost");
  const { data: deviceModels } = useLiveDocument("devices");
  const rows = data ?? [];
  const currency = useCurrency();

  const update = (change) => setData((prev) => change(withKeys(prev)));

  // indeks dotyczy aktualnie wyświetlanych wierszy; diff i tak rozpoznaje wiersze po kluczu _key
  const handleChange = (index, field, value) =>
    update((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const updated = { ...row, [field]: value };
        return { ...updated, total: rowTotal(updated) };
      })
    );

  const addRow = () => update((prev) => [...prev, emptyRow()]);
  const removeRow = (index) => update((prev) => prev.filter((_, i) => i !== index));

  const addAllModelsToCost = () => {
    if (!deviceModels?.length) {
      notify.warning(t("cost:noModels"));
      return;
    }
    update((prev) => [
      ...prev,
      ...deviceModels.map((model) =>
        emptyRow(modelLabel(model) || t("cost:unknownDevice"), model.price ? String(model.price) : "", model.currency)
      ),
    ]);
  };

  const downloadCSV = () =>
    downloadFile(`/api/projects/${id}/cost-estimate/export/`, `kosztorys_projekt_${id}.csv`).catch(notifyError);


  return (
    <PageLayout backTo={`/project/${id}`} info={["cost:info_p1", "cost:info_p2"]}>
      <main className="main-content">
        <div className="card module-card cost-card">
          <h2>{t("cost:title")}</h2>
          <CurrencySettings currency={currency} />

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th className="device">{t("cost:col1")}</th>
                  <th className="quantity num">{t("cost:col2")}</th>
                  <th className="cost num">{t("cost:col3")}</th>
                  <th className="currency">{t("currency:currency")}</th>
                  <th className="total num">{t("cost:sum1")}</th>
                  {canEdit && <th aria-label={t("cost:removeRow")} />}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row._key ?? index}>
                    <td>
                      <input
                        value={row.item}
                        disabled={!canEdit}
                        onChange={(e) => handleChange(index, "item", e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        className="num"
                        value={row.quantity}
                        disabled={!canEdit}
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
                        disabled={!canEdit}
                        onKeyDown={blockNegativeNumberKeys}
                        onChange={(e) => handleChange(index, "price", e.target.value)}
                      />
                    </td>
                    <td>
                      <CurrencySelect
                        value={row.currency}
                        disabled={!canEdit}
                        label={t("currency:currency")}
                        onChange={(value) => handleChange(index, "currency", value)}
                      />
                    </td>
                    <td className="num">{currency.format(parseFloat(row.total) || 0, row.currency)}</td>
                    {canEdit && (
                      <td className="row-actions">
                        <button
                          className="btn-sm btn-icon btn-ghost"
                          title={t("cost:removeRow")}
                          onClick={() => removeRow(index)}
                        >
                          ✕
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
                <tr className="summary">
                  <td colSpan="4">{t("cost:sum")}</td>
                  <td className="num">
                    <CurrencyTotal
                      currency={currency}
                      items={rows.map((row) => ({ amount: parseFloat(row.total) || 0, currency: row.currency }))}
                    />
                  </td>
                  {canEdit && <td />}
                </tr>
              </tbody>
            </table>
            {loaded && rows.length === 0 && <p className="empty-state">{t("live:no_rows")}</p>}
          </div>

          <div className="toolbar">
            <div className="actions">
              {canEdit && (
                <>
                  <button onClick={addRow}>+ {t("cost:addRow")}</button>
                  <button className="btn-ghost" onClick={addAllModelsToCost}>{t("cost:load_models")}</button>
                </>
              )}
            </div>
            <div className="actions">
              <button onClick={downloadCSV}>⤓ {t("cost:downloadCSV")}</button>
            </div>
          </div>
          <LiveNote lastChange={lastChange} canEdit={canEdit} />
        </div>
      </main>
    </PageLayout>
  );
};

export default CostTable;

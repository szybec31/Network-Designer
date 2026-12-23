import { useTranslation } from "react-i18next";
import { CURRENCIES, BASE_CURRENCY } from "./currency";
import "./currency.css";

/** Pasek walut: waluta podsumowania, kursy (z NBP albo ręczne) i przycisk pobrania kursów. */
export const CurrencySettings = ({ currency }) => {
  const { t } = useTranslation();
  const { display, rates, settings, canEdit, fetching, fetchRates, setDisplay, setRate } = currency;
  const foreign = CURRENCIES.filter((code) => code !== BASE_CURRENCY);

  return (
    <div className="currency-bar">
      <label className="currency-field">
        <span>{t("currency:display")}</span>
        <select value={display} disabled={!canEdit} onChange={(e) => setDisplay(e.target.value)}>
          {CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
        </select>
      </label>

      <div className="currency-rates">
        {foreign.map((code) => (
          <label key={code} className="currency-field rate">
            <span>1 {code} =</span>
            <input
              type="number"
              min="0"
              step="0.0001"
              value={rates[code] ?? ""}
              disabled={!canEdit}
              placeholder="—"
              onChange={(e) => setRate(code, e.target.value)}
              aria-label={t("currency:rate_for", { code })}
            />
            <span>{BASE_CURRENCY}</span>
          </label>
        ))}
      </div>

      <div className="currency-meta">
        <span className="currency-source muted">
          {settings.source === "NBP" && settings.date
            ? t("currency:source_nbp", { date: settings.date })
            : settings.rates
              ? t("currency:source_manual")
              : t("currency:source_none")}
        </span>

        {canEdit && (
          <button type="button" className="btn-ghost btn-sm" disabled={fetching} onClick={() => fetchRates()}>
            {fetching ? t("currency:fetching") : t("currency:fetch")}
          </button>
        )}
      </div>
    </div>
  );
};

/** Suma w walucie podsumowania; przy kilku walutach – rozbicie i ostrzeżenie o brakującym kursie. */
export const CurrencyTotal = ({ currency, items }) => {
  const { t } = useTranslation();
  const { total, byCurrency, missing } = currency.total(items);
  const codes = Object.keys(byCurrency);
  const mixed = codes.length > 1 || (codes.length === 1 && codes[0] !== currency.display);

  return (
    <span className="currency-total">
      <strong>{currency.format(total, currency.display)}</strong>
      {mixed && (
        <span className="currency-breakdown muted">
          {t("currency:including")} {codes.map((code) => currency.format(byCurrency[code], code)).join(" + ")}
        </span>
      )}
      {missing.length > 0 && (
        <span className="currency-missing">⚠ {t("currency:missing_rate", { codes: missing.join(", ") })}</span>
      )}
    </span>
  );
};

/** Pole wyboru waluty pojedynczej ceny. */
export const CurrencySelect = ({ value, onChange, disabled, label, className = "" }) => (
  <select
    className={`currency-select ${className}`}
    value={CURRENCIES.includes(value) ? value : BASE_CURRENCY}
    disabled={disabled}
    onChange={(e) => onChange(e.target.value)}
    aria-label={label}
  >
    {CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
  </select>
);

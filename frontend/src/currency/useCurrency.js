import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../api/client";
import { useLiveDocument } from "../live/ProjectLive";
import { useApiNotify } from "../hooks/useApiError";
import { notify } from "../ui/notify";
import { BASE_CURRENCY, currencyOf, formatMoney, sumIn } from "./currency";

/**
 * Ustawienia walut projektu (dokument "currency" edytowany na żywo):
 * waluta podsumowania, kursy i ich źródło. Gdy projekt nie ma jeszcze kursów,
 * osoba z prawem edycji pobiera je raz automatycznie z NBP.
 */
export function useCurrency() {
  const { t, i18n } = useTranslation();
  const notifyError = useApiNotify();
  const { data, setData, loaded, canEdit } = useLiveDocument("currency");
  const [fetching, setFetching] = useState(false);
  const autoFetched = useRef(false);

  const settings = useMemo(() => data ?? {}, [data]);
  const display = currencyOf(settings.display);
  const rates = useMemo(() => settings.rates ?? {}, [settings]);

  const fetchRates = useCallback(
    async ({ silent = false } = {}) => {
      setFetching(true);
      try {
        const result = await api.get("/api/exchange-rates/");
        setData((prev) => ({ ...(prev ?? {}), rates: result.rates, date: result.date, source: "NBP" }));
        if (!silent) notify.success(t("currency:rates_fetched", { date: result.date }));
      } catch (err) {
        if (!silent) notifyError(err);
      } finally {
        setFetching(false);
      }
    },
    [setData, notifyError, t]
  );

  useEffect(() => {
    if (!loaded || !canEdit || autoFetched.current || settings.rates) return;
    autoFetched.current = true;
    fetchRates({ silent: true });
  }, [loaded, canEdit, settings.rates, fetchRates]);

  const setDisplay = (currency) => setData((prev) => ({ ...(prev ?? {}), display: currencyOf(currency) }));

  const setRate = (currency, value) =>
    setData((prev) => ({
      ...(prev ?? {}),
      rates: { ...(prev?.rates ?? {}), [currency]: value === "" ? "" : Number(value) },
      source: "manual",
    }));

  // kwota w podanej walucie; brak waluty (starsze dane) = PLN, nie waluta podsumowania
  const format = useCallback((amount, currency) => formatMoney(amount, currency, i18n.language), [i18n.language]);

  const total = useCallback((items) => sumIn(items, display, rates), [display, rates]);

  return {
    settings,
    display,
    rates,
    loaded,
    canEdit,
    fetching,
    fetchRates,
    setDisplay,
    setRate,
    format,
    total,
    base: BASE_CURRENCY,
  };
}

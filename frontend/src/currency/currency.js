// Waluty cen w kosztorysie i modelach urządzeń.
//
// Każda cena ma własną walutę (PLN, EUR, USD; brak waluty = PLN). Projekt ma walutę podsumowania
// i kursy walut: rates = { EUR: 4.25, USD: 3.9 } – cena 1 jednostki w złotych (jak w tabeli NBP).

export const CURRENCIES = ["PLN", "EUR", "USD"];
export const BASE_CURRENCY = "PLN";

export const currencyOf = (value) => (CURRENCIES.includes(value) ? value : BASE_CURRENCY);

/** Kurs waluty w złotych; null, gdy kursu nie ma (nie da się przeliczyć). */
export function rateOf(currency, rates) {
  const code = currencyOf(currency);
  if (code === BASE_CURRENCY) return 1;
  const rate = parseFloat(rates?.[code]);
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

/** Przeliczenie kwoty między walutami przez złotówki; null, gdy brakuje kursu. */
export function convert(amount, from, to, rates) {
  const source = currencyOf(from);
  const target = currencyOf(to);
  if (source === target) return amount;
  const a = rateOf(source, rates);
  const b = rateOf(target, rates);
  return a === null || b === null ? null : (amount * a) / b;
}

/**
 * Suma kwot w różnych walutach.
 * @param items [{ amount, currency }]
 * @returns { total – suma w walucie `to` (bez kwot, których nie da się przeliczyć),
 *            byCurrency – sumy w walutach źródłowych, missing – waluty bez kursu }
 */
export function sumIn(items, to, rates) {
  const byCurrency = {};
  const missing = new Set();
  let total = 0;
  items.forEach(({ amount, currency }) => {
    const value = Number(amount) || 0;
    if (value === 0) return;
    const code = currencyOf(currency);
    byCurrency[code] = (byCurrency[code] ?? 0) + value;
    const converted = convert(value, code, to, rates);
    if (converted === null) missing.add(code);
    else total += converted;
  });
  return { total, byCurrency, missing: [...missing] };
}

/** Kwota z symbolem waluty w formacie języka interfejsu, np. "1 200,00 zł" / "€1,200.00". */
export function formatMoney(amount, currency, language = "pl") {
  const locale = language?.startsWith("en") ? "en-US" : "pl-PL";
  const value = Number(amount) || 0;
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency: currencyOf(currency) }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currencyOf(currency)}`;
  }
}

import { convert, formatMoney, rateOf, sumIn } from "./currency";

const rates = { EUR: 4.25, USD: 4 };

test("kursy i przeliczanie przez złotówki", () => {
  expect(rateOf("PLN", {})).toBe(1);
  expect(rateOf(undefined, {})).toBe(1); // brak waluty = PLN
  expect(rateOf("EUR", {})).toBeNull();
  expect(convert(100, "EUR", "PLN", rates)).toBe(425);
  expect(convert(425, "PLN", "EUR", rates)).toBe(100);
  expect(convert(100, "USD", "EUR", rates)).toBeCloseTo(94.1176, 3);
  expect(convert(100, "USD", "USD", {})).toBe(100);
  expect(convert(100, "USD", "PLN", { EUR: 4 })).toBeNull();
});

test("suma kwot w różnych walutach", () => {
  const items = [
    { amount: 100, currency: "EUR" },
    { amount: 50 },
    { amount: 10, currency: "USD" },
  ];
  expect(sumIn(items, "PLN", rates)).toEqual({ total: 515, byCurrency: { EUR: 100, PLN: 50, USD: 10 }, missing: [] });
  expect(sumIn(items, "PLN", { EUR: 4.25 })).toEqual({
    total: 475,
    byCurrency: { EUR: 100, PLN: 50, USD: 10 },
    missing: ["USD"],
  });
});

test("format kwoty zależny od języka", () => {
  expect(formatMoney(12000, "PLN", "pl").replace(/\s/g, " ")).toBe("12 000,00 zł");
  expect(formatMoney(1200, "EUR", "en")).toBe("€1,200.00");
});

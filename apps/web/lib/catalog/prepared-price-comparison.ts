/** A dated official quote already authenticated by the presentation producer.
 * This pure helper performs no fetch and grants no preparation authority. */
export type PreparedOfficialRate = Readonly<{
  currency: string;
  cbrRate: number;
  nominal: number;
  effectiveRate: number;
  rateDate: string;
  rateSource: "cbr" | "cbr_live";
}>;

export type PreparedPriceComparison = Readonly<{
  previousEffectiveRate: number;
  previousRateDate: string;
  rateDelta: number;
}>;

function exactDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function checkedQuote(value: PreparedOfficialRate) {
  if (!value || !/^[A-Z]{3}$/.test(value.currency) ||
      !["cbr", "cbr_live"].includes(value.rateSource) || !exactDate(value.rateDate) ||
      ![value.cbrRate, value.nominal, value.effectiveRate].every(n => typeof n === "number" && Number.isFinite(n) && n > 0) ||
      !Number.isSafeInteger(value.nominal) || value.effectiveRate !== value.cbrRate / value.nominal) {
    throw Error("prepared_price_comparison_quote");
  }
}

/** Compare a saved calculation quote with an older official publication.
 * Only presentation metadata is returned: callers keep the original current
 * quote, source/pricing dates, saved ledgers and every monetary total intact.
 * The producer must separately bind both quotes to authenticated raw evidence. */
export function preparedCurrencyRateComparison(
  current: PreparedOfficialRate,
  previous: PreparedOfficialRate,
): PreparedPriceComparison {
  checkedQuote(current);
  checkedQuote(previous);
  if (current.currency !== previous.currency) throw Error("prepared_price_comparison_currency");
  if (previous.rateDate >= current.rateDate) throw Error("prepared_price_comparison_chronology");
  return {
    previousEffectiveRate: previous.effectiveRate,
    previousRateDate: previous.rateDate,
    rateDelta: current.effectiveRate - previous.effectiveRate,
  };
}

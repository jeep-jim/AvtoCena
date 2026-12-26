// One immutable quote per pricing run. Never substitute a retail or cash quote.
export function chinaInvoice(cny: number, raw: string, now = Date.now()) {
  const q = JSON.parse(raw);
  const observed = Date.parse(q.observedAt), expires = Date.parse(q.expiresAt);
  if (q.product !== 'VTB_PLUS_ONLINE_RUB_TO_CNY' || !(observed <= now && now < expires)
      || !Number.isFinite(cny) || cny < 1 || !Array.isArray(q.tiers) || !q.tiers.length)
    throw new Error('china_invoice_quote_unavailable');
  let effectiveRate = 0, previous = 0;
  for (const tier of q.tiers) {
    if (!Number.isSafeInteger(tier.fromCny) || tier.fromCny <= previous ||
        (!previous && tier.fromCny !== 1) || !Number.isFinite(tier.rubPerCny) || tier.rubPerCny <= 0)
      throw new Error('china_invoice_invalid_tier');
    previous = tier.fromCny;
    if (cny >= previous) effectiveRate = tier.rubPerCny;
  }
  const sourcePriceRub = Math.round(cny * effectiveRate);
  if (!Number.isSafeInteger(sourcePriceRub) || sourcePriceRub <= 0) throw new Error('china_invoice_amount');
  return {effectiveRate, sourcePriceRub, rateSource:'vtb_plus_online', rateDate:q.observedAt, expiresAt:q.expiresAt};
}

import assert from "node:assert/strict";
import test from "node:test";
import { calculateAvtocenaFromBusinessConfig } from "../packages/engine/src/calculation/calculateAvtocena";
import { applyMarketLogisticsUsdRate, MARKET_LOGISTICS_USD } from "../apps/web/lib/catalog/market-logistics";

const now = new Date().toISOString();
const rate = (usd: number) => ({
  currency: "USD",
  cbrRate: 90,
  nominal: 1,
  effectiveRate: 90,
  rateDate: now,
  rateSource: "cbr" as const,
  sourcePrice: usd,
  sourcePriceRub: usd * 90,
});

test("all market logistics tariffs use the owner USD amounts and the official USD rate", () => {
  const expected = { korea: 1200, china: 1500, georgia: 2500, uae: 4000, europe: 4500, japan: 1000 } as const;
  assert.deepEqual(MARKET_LOGISTICS_USD, expected);
  for (const [market, usd] of Object.entries(expected)) {
    const config = applyMarketLogisticsUsdRate(market as keyof typeof expected, { logisticsRub: 1 }, rate(usd));
    assert.equal(config.logisticsRub, usd * 90, market);
    assert.equal(config.logisticsUsd, usd, market);
    assert.equal(config.logisticsRateStatus, "ready", market);
    assert.equal(config.logisticsRateSource, "cbr", market);
  }
});

test("non-official or stale USD rates cannot silently price logistics", () => {
  const fallback = applyMarketLogisticsUsdRate("china", { logisticsRub: 250000 }, { ...rate(1500), rateSource: "fallback_env" });
  assert.equal(fallback.logisticsRateStatus, "unavailable");
  assert.equal(fallback.logisticsRub, 250000);

  const stale = applyMarketLogisticsUsdRate("china", { logisticsRub: 250000 }, {
    ...rate(1500),
    rateDate: "2026-01-01",
  });
  assert.equal(stale.logisticsRateStatus, "unavailable");
});


test("Europe logistics replaces the previous tariff using the official USD rate", () => {
  const previous = { logisticsRub: 360000, logisticsUsd: 4000 };
  const config = applyMarketLogisticsUsdRate("europe", previous, rate(4500));
  assert.equal(config.logisticsUsd, 4500);
  assert.equal(config.logisticsRub, 405000);
});

test("UAE freight replaces the old USD and RUB values once, separately from seller currency and Russian delivery", () => {
  const previous = Object.freeze({ currency: "AED", logisticsRub: 450_000, logisticsUsd: 3_000, rfDeliveryRub: 120_000 });
  for (const [usdRub, expectedRub] of [[86.1234, 344_494], [90, 360_000]]) {
    const config = applyMarketLogisticsUsdRate("uae", previous, {
      ...rate(1), rateSource: "cbr_live", cbrRate: usdRub, effectiveRate: usdRub, sourcePriceRub: Math.round(usdRub),
    });
    assert.equal(config.logisticsRateStatus, "ready");
    assert.equal(config.logisticsCurrency, "USD");
    assert.equal(config.logisticsUsd, 4_000);
    assert.equal(config.logisticsUsdRateRub, usdRub);
    assert.equal(config.logisticsRub, expectedRub);
    assert.equal(config.currency, "AED");
    const quote = calculateAvtocenaFromBusinessConfig({ marketId: "uae", marketConfig: config, sourcePriceRub: 1_000_000 });
    assert.deepEqual(quote.breakdown.filter(line => line.id === "logistics").map(line => line.amountRub), [expectedRub]);
    assert.equal(quote.breakdown.find(line => line.id === "rf-delivery")?.amountRub, 120_000);
    assert.equal(quote.totalRub, 1_000_000 + expectedRub + 120_000);
  }
  for (const invalid of [null, { ...rate(1), rateSource: "fallback_env" as const }, { ...rate(1), rateDate: "2000-01-01" }]) {
    const config = applyMarketLogisticsUsdRate("uae", previous, invalid);
    assert.equal(config.logisticsUsd, 4_000);
    assert.equal(config.logisticsRateStatus, "unavailable");
  }
});

import test, {before, after} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {createRequire} from "node:module";
import {build} from "esbuild";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {preparedCurrencyRateComparison, type PreparedOfficialRate} from "../apps/web/lib/catalog/prepared-price-comparison";

let ui: any, directory: string;
before(async () => {
  await fs.mkdir("artifacts", {recursive: true});
  directory = await fs.mkdtemp(path.resolve("artifacts/georgia-price-trend-"));
  const outfile = path.join(directory, "price.cjs");
  await build({
    stdin: {contents: `export {CatalogPrice} from './apps/web/components/catalog/CatalogPrice';
      export {PriceTrend,withLiveRate,resolvePriceTrend} from './apps/web/components/catalog/PriceTrend';
      export {InlineOfferParameters} from './apps/web/components/catalog/InlineOfferParameters';
      export {priceCardForCity} from './apps/web/lib/catalog/card-city-delivery';`, resolveDir: process.cwd(), loader: "ts"},
    outfile, platform: "node", format: "cjs", bundle: true, packages: "external", jsx: "automatic",
    tsconfig: "apps/web/tsconfig.json", logLevel: "silent",
  });
  ui = createRequire(import.meta.url)(outfile);
});
after(async () => { if (directory) await fs.rm(directory, {recursive: true, force: true}); });

const generationId = "gen_georgia_47642613918_1";
// These public fields were observed on 2026-12-07. They deliberately contain
// no previous quote: a saved full total is not evidence of currency movement.
const observedRate: PreparedOfficialRate = Object.freeze({currency: "USD", cbrRate: 83.3782,
  nominal: 1, effectiveRate: 83.3782, rateDate: "2026-12-05", rateSource: "cbr_live"});
const observedCars = [
  {id: "e46172f48368291200902cbf", sourceOfferId: "951653", sourcePrice: 34500,
    sellerPriceRub: 2876548, baseRub: 4840133, cityRub: 4940133, otherCityRub: 4945133},
  {id: "e9d3c1484e17b816f8a8be2a", sourceOfferId: "900410", sourcePrice: 16500,
    sellerPriceRub: 1375740, baseRub: 2124947, cityRub: 2224947, otherCityRub: 2229947},
] as const;
function offer(car: typeof observedCars[number] = observedCars[0], comparison = {}) {
  const rate = {...observedRate, sourcePrice: car.sourcePrice, sourcePriceRub: car.sellerPriceRub, ...comparison};
  return {id: car.id, sourceOfferId: car.sourceOfferId, sourceId: "autopapa_georgia_open", market: "georgia", fuel: "petrol",
    totalRub: car.baseRub, sourcePrice: car.sourcePrice, sourceCurrency: "USD", sellerPriceRub: car.sellerPriceRub,
    catalogPricingMode: "seller", calculationStatus: "needs_data", calculationSnapshot: {currencyRate: rate},
    savedCalculationPreview: {totalRub: car.cityRub, currencyRate: {...rate}, deliveryCity: "Новокузнецк"},
    preparedGeorgiaSelection: {version: 1, generationId, city: "Новокузнецк"},
    preparedGeorgiaCityPrices: {version: 1, generationId, baseRub: car.baseRub,
      values: {"Новокузнецк": car.cityRub, "Красноярск": car.otherCityRub, __unquoted__: car.baseRub},
      quoteStatuses: {"Новокузнецк": "estimated", "Красноярск": "estimated", __unquoted__: "needs_quote"}},
  };
}
const renderCard = (row: any) => renderToStaticMarkup(createElement(ui.CatalogPrice, {offer: row, label: "2021 г."}));
const renderPanel = (row: any) => renderToStaticMarkup(createElement(ui.PriceTrend, {
  offer: ui.priceCardForCity(row, row.preparedGeorgiaSelection.city).offer, panel: true,
}));
const renderedMoney = (value: number) => new Intl.NumberFormat("ru-RU").format(value);
// Synthetic authenticated-quote pairs exercise both signs; they are not
// claimed to be the historical CBR publication for the two observed cars.
const previousQuote = (effectiveRate: number): PreparedOfficialRate => ({...observedRate,
  cbrRate: effectiveRate, effectiveRate, rateDate: "2026-12-04", rateSource: "cbr"});

test("prepared Georgia renders saved up/down comparisons in both catalog and detail without changing city prices", () => {
  for (const [previous, direction] of [[83.2782, "up"], [83.4782, "down"]] as const) {
    const comparison = preparedCurrencyRateComparison(observedRate, previousQuote(previous));
    for (const car of observedCars) {
      const row = offer(car, comparison), before = structuredClone(row);
      for (const html of [renderCard(row), renderPanel(row)]) {
        assert.ok(html.includes(`ac-price--${direction}`));
        assert.ok(html.includes(renderedMoney(car.cityRub)));
        assert.match(html, /ac-price-trend-delta/);
      }
      assert.equal(ui.resolvePriceTrend(row)?.deltaRub, Math.round(car.sourcePrice * comparison.rateDelta));
      assert.deepEqual(row, before);
      const otherCity = {...row, preparedGeorgiaSelection: {...row.preparedGeorgiaSelection, city: "Красноярск"}};
      assert.ok(renderCard(otherCity).includes(renderedMoney(car.otherCityRub)));
      assert.ok(renderCard(otherCity).includes(`ac-price--${direction}`));
    }
  }
});

test("observed Georgia full prices remain neutral without a saved previous publication", () => {
  for (const car of observedCars) {
    const row = {...offer(car), priceDeltaRub: -100000, previousTotalRub: 9999999};
    for (const html of [renderCard(row), renderPanel(row)]) {
      assert.match(html, /ac-price--flat/);
      assert.doesNotMatch(html, /ac-price-trend-delta|ac-price--up|ac-price--down/);
      assert.ok(html.includes(renderedMoney(car.cityRub)));
    }
  }
});

test("prepared detail consumes the enriched saved calculation comparison through InlineOfferParameters", () => {
  const row = offer(observedCars[0], preparedCurrencyRateComparison(observedRate, previousQuote(83.2782)));
  const draft = {year: "2021", engineCc: "2500", fuel: "petrol", powerHp: "194", deliveryCity: "Новокузнецк"};
  const calculation = {totalRub: observedCars[0].cityRub, currencyRate: row.calculationSnapshot.currencyRate,
    breakdown: [{id: "car", label: "Цена автомобиля", amountRub: observedCars[0].sellerPriceRub}]};
  const before = structuredClone(calculation);
  const html = renderToStaticMarkup(createElement(ui.InlineOfferParameters, {
    offerId: row.id, initial: draft, initialScenario: {draft, calculation}, initialCurrencyRate: observedRate,
    priceIdentity: row, preparedGeorgiaCityContext: true, deliveryMarket: "georgia", autoCalculate: false,
    price: null, children: null,
  }));
  assert.match(html, /ac-price--up/);
  assert.match(html, /ac-price-trend-delta/);
  assert.match(html, /Стоимость под ключ/);
  assert.ok(html.includes(renderedMoney(observedCars[0].cityRub)));
  assert.ok(html.includes(`data-share-prepared-georgia="${generationId}"`));
  assert.deepEqual(calculation, before);
});

test("equal authenticated rates remain neutral rather than inheriting an old total delta", () => {
  const row = {...offer(observedCars[0], preparedCurrencyRateComparison(observedRate, previousQuote(83.3782))), priceDeltaRub: -900};
  assert.match(renderCard(row), /ac-price--flat/);
  assert.doesNotMatch(renderPanel(row), /ac-price-trend-delta/);
});

test("the same dated comparison works on ordinary and prepared cards", () => {
  const row = {...offer(observedCars[0], preparedCurrencyRateComparison(observedRate, previousQuote(83.2782))),
    preparedGeorgiaSelection: undefined, preparedGeorgiaCityPrices: undefined};
  assert.match(renderCard(row), /ac-price--up/);
  assert.match(renderCard(row), /ac-price-trend-delta/);
});

test("the common feed updates the Georgian comparison and preserves the city amount", () => {
  const row = offer(observedCars[0], preparedCurrencyRateComparison(observedRate, previousQuote(83.4782)));
  const before = structuredClone(row);
  const priced = ui.withLiveRate(row, {...previousQuote(84), rateDate: "2026-12-07",
    previousRateDate: observedRate.rateDate, previousEffectiveRate:observedRate.effectiveRate});
  assert.equal(ui.resolvePriceTrend(priced)?.direction,"up");
  assert.equal(priced.totalRub,row.totalRub);
  assert.deepEqual(row, before);
  assert.ok(renderCard(row).includes("ac-price--down"));
});

test("seller-only rows do not acquire a full-price tone from currency comparison", () => {
  const full = offer(observedCars[0], preparedCurrencyRateComparison(observedRate, previousQuote(83.2782)));
  const row = {...full, totalRub: null, savedCalculationPreview: undefined,
    preparedGeorgiaCityPrices: {...full.preparedGeorgiaCityPrices, baseRub: null,
      values: {"Новокузнецк": null, "Красноярск": null, __unquoted__: null}}};
  const html = renderCard(row);
  assert.match(html, /ac-price--flat/);
  assert.doesNotMatch(html, /ac-price-trend-delta|ac-price--up|ac-price--down/);
  assert.ok(html.includes(renderedMoney(observedCars[0].sellerPriceRub)));
  assert.ok(!html.includes(renderedMoney(observedCars[0].cityRub)));
});

test("electrified highlighting and Green stock availability retain their existing semantics", () => {
  const row = offer(observedCars[0], preparedCurrencyRateComparison(observedRate, previousQuote(83.2782)));
  assert.match(renderCard({...row, fuel: "electric"}), /ac-price--electrified/);
  const html = renderCard({...row, id: "green-123", sourceId: "akebono_green_japan_open", market: "japan",
    preparedGeorgiaSelection: undefined, preparedGeorgiaCityPrices: undefined, offerType: "fixed"});
  assert.match(html, /ac-price--down/);
  assert.match(html, /В наличии/);
  assert.doesNotMatch(html, /ac-price-trend-delta/);
});

test("comparison metadata preserves the entire original quote and uses actual older publication date", () => {
  const previous = Object.freeze({...previousQuote(83.4782), rateDate: "2026-12-02"});
  const currentBefore = structuredClone(observedRate), previousBefore = structuredClone(previous);
  const result = preparedCurrencyRateComparison(observedRate, previous);
  assert.deepEqual(result, {previousEffectiveRate: 83.4782, previousRateDate: "2026-12-02", rateDelta: 83.3782 - 83.4782});
  assert.deepEqual(Object.keys(result).sort(), ["previousEffectiveRate", "previousRateDate", "rateDelta"]);
  assert.deepEqual(observedRate, currentBefore);
  assert.deepEqual(previous, previousBefore);
});

test("comparison rejects currency, date, nominal, rate and authority mismatches", () => {
  const valid = previousQuote(83.4782);
  for (const patch of [
    {currency: "EUR"}, {currency: "usd"}, {rateDate: "2026-12-05"}, {rateDate: "2026-12-06"},
    {rateDate: "2026-02-30"}, {rateDate: "2026-12-04T00:00:00Z"}, {nominal: 0}, {nominal: 1.5},
    {effectiveRate: 0}, {effectiveRate: NaN}, {effectiveRate: Infinity}, {cbrRate: 80},
    {rateSource: "fallback_env"}, {rateSource: "atb_akebono"}, {cbrRate: "83.4782"},
  ]) assert.throws(() => preparedCurrencyRateComparison(observedRate, {...valid, ...patch} as PreparedOfficialRate), /prepared_price_comparison_/);
  assert.throws(() => preparedCurrencyRateComparison({...observedRate, effectiveRate: 0}, valid), /prepared_price_comparison_quote/);
  assert.throws(() => preparedCurrencyRateComparison(observedRate, null as any), /prepared_price_comparison_quote/);
});

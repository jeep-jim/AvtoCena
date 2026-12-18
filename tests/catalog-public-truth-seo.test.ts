import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { parseDubicarsCurrentListing } from "../apps/web/lib/catalog/dubicars-current-source";
import { catalogPowerSanity, parseCatalogHorsepowerToken, publicCatalogPowerHp } from "../apps/web/lib/catalog/power-sanity";
import { normalizeVehicleOfferSpecs } from "../apps/web/lib/catalog/spec-normalization";

const page = fs.readFileSync(new URL("../apps/web/app/(public)/cars/offer/[id]/page.tsx", import.meta.url), "utf8");
const layout = fs.readFileSync(new URL("../apps/web/app/(public)/cars/offer/[id]/layout.tsx", import.meta.url), "utf8");
const presentation = fs.readFileSync(new URL("../apps/web/lib/catalog/presentation.ts", import.meta.url), "utf8");
const currentDubicars = fs.readFileSync(new URL("../apps/web/lib/catalog/dubicars-current-source.ts", import.meta.url), "utf8");
const exactDubicars = fs.readFileSync(new URL("../apps/web/lib/catalog/dubicars-exact-source.ts", import.meta.url), "utf8");
const postPersistAudit = fs.readFileSync(new URL("../scripts/catalog-live-postpersist-audit.mjs", import.meta.url), "utf8");

test("horsepower tokens keep thousands separators instead of truncating 1,997 to 997", () => {
  assert.equal(parseCatalogHorsepowerToken("Horsepower 1,997 HP"), 1997);
  assert.equal(parseCatalogHorsepowerToken("Horsepower 238 HP"), 238);
});

test("gross combustion power-density outliers fail closed for public display", () => {
  const suspect = { engineCc: 2000, fuel: "petrol", powertrainKind: "combustion", powerHp: 997 } as any;
  const result = catalogPowerSanity(suspect);
  assert.equal(result.suspicious, true);
  assert.equal(result.reason, "combustion_power_density_outlier");
  assert.equal(publicCatalogPowerHp(suspect), undefined);

  const normal = { engineCc: 2000, fuel: "petrol", powertrainKind: "combustion", powerHp: 238 } as any;
  assert.equal(publicCatalogPowerHp(normal), 238);
});

test("a Hybrid identity can never be published with a combustion calculation", () => {
  const result = catalogPowerSanity({
    make: "Honda",
    model: "Grace Hybrid",
    fuel: "petrol",
    engineCc: 1496,
    powertrainKind: "combustion",
    powerHp: 110,
    powerDataSource: "marketplace detail:Power",
  } as any);
  assert.equal(result.suspicious, true);
  assert.equal(result.reason, "powertrain_identity_conflict");
});

test("catalog power sanity distinguishes sourced 100 hp from the legacy fallback", () => {
  const unproven = catalogPowerSanity({ powerHp: 100, engineCc: 1598, powertrainKind: "combustion" } as any);
  assert.equal(unproven.suspicious, true);
  assert.equal(unproven.reason, "unproven_exact_100_hp");

  const sourced = catalogPowerSanity({ powerHp: 100, engineCc: 1598, powertrainKind: "combustion", powerDataSource: "Mashina detail:1:explicit-unit" } as any);
  assert.equal(sourced.suspicious, false);

  const fallback = catalogPowerSanity({ powerHp: 100, engineCc: 1598, powertrainKind: "combustion", powerDataSource: "power_scenario:fallback_100" } as any);
  assert.equal(fallback.suspicious, true);
  assert.equal(fallback.reason, "unconfirmed_power_scenario");

  const compactFallback = catalogPowerSanity({
    engineCc: 1598,
    powertrainKind: "combustion",
    calculationSnapshot: {
      powerScenario: { horsepower: 100, utilizationPowerKw: 73.55 },
    },
  } as any);
  assert.equal(compactFallback.suspicious, true);
  assert.equal(compactFallback.reason, "unconfirmed_power_scenario");

  const conflictingCompactFallback = catalogPowerSanity({
    powerHp: 150,
    engineCc: 1598,
    powertrainKind: "combustion",
    powerDataSource: "marketplace detail:Power",
    calculationSnapshot: {
      powerScenario: { horsepower: 100, utilizationPowerKw: 73.55 },
    },
  } as any);
  assert.equal(conflictingCompactFallback.suspicious, true);
  assert.equal(conflictingCompactFallback.reason, "unconfirmed_power_scenario");
});

test("catalog power sanity allows only combustion knowledge references", () => {
  const combustionReference = catalogPowerSanity({
    powerHp: 190,
    engineCc: 1984,
    fuel: "petrol",
    powertrainKind: "combustion",
    powerDataConfidence: "estimated",
    powerDataSource: "power_scenario:knowledge_reference",
  } as any);
  assert.equal(combustionReference.suspicious, false);

  const compactCombustionReference = catalogPowerSanity({
    powerHp: 190,
    engineCc: 1984,
    fuel: "petrol",
    powertrainKind: "combustion",
    powerDataConfidence: "estimated",
    calculationSnapshot: {
      powerScenario: {
        horsepower: 190,
        utilizationPowerKw: 139.74,
        source: "knowledge_reference",
      },
    },
  } as any);
  assert.equal(compactCombustionReference.suspicious, false);

  const electricReference = catalogPowerSanity({
    powerHp: 190,
    powerKw: 140,
    fuel: "electric",
    powertrainKind: "electric",
    powerDataConfidence: "estimated",
    powerDataSource: "power_scenario:knowledge_reference",
  } as any);
  assert.equal(electricReference.suspicious, true);
  assert.equal(electricReference.reason, "electrified_power_scenario");
});

test("normalization removes legacy 100 hp placeholders but preserves sourced 100 hp", () => {
  const fallback = normalizeVehicleOfferSpecs({
    market: "korea", make: "Audi", model: "A6", year: 2023,
    engineCc: 1984, powertrainKind: "combustion", powerHp: 100, powerKw: 73.55,
    powerDataSource: "power_scenario:fallback_100",
  } as any);
  assert.equal(fallback.powerHp, undefined);
  assert.equal(fallback.powerKw, undefined);

  const sourced = normalizeVehicleOfferSpecs({
    market: "georgia", make: "Example", model: "Real 100", year: 2023,
    engineCc: 1298, powertrainKind: "combustion", powerHp: 100, powerKw: 73.55,
    powerDataSource: "MyAuto detail:1:explicit-unit",
  } as any);
  assert.equal(sourced.powerHp, 100);
});

test("normalization removes a historical 997 hp marketplace typo and its derived kW", () => {
  const normalized = normalizeVehicleOfferSpecs({
    sourceId: "dubicars_uae_exact",
    market: "uae",
    make: "Lexus",
    model: "RX300",
    year: 2021,
    engineCc: 2000,
    fuel: "petrol",
    powertrainKind: "combustion",
    powerHp: 997,
    powerKw: 733.28,
    operational: { raw: { horsepower: "997 HP" } },
  } as any);
  assert.equal(normalized.powerHp, undefined);
  assert.equal(normalized.powerKw, undefined);
  assert.equal(normalized.engineCc, undefined);
  assert.equal(normalized.operational?.semanticEvidence?.powerHp?.source, "uae_manual_specifications_required");
  assert.equal(normalized.catalogPricingMode, "seller");
  assert.equal(normalized.totalRub, null);
});

test("DubiCars source typo 1,997 HP is retained as source reality but not published as vehicle power", () => {
  const markup = `
    <html><head><meta property="og:title" content="Lexus RX300 2.0 TURBO RIGHT HAND"></head><body>
    <h1>Lexus RX300 2.0 TURBO RIGHT HAND</h1>
    <section>Model year 2021 Make Lexus Model RX300 Trim Other Color Blue Engine capacity 2 L Cylinders 4 Cylinders Horsepower 1,997 HP Transmission Automatic Drive type Four Wheel Drive Vehicle type SUV/Crossover Fuel Type Petrol Kilometers 41,000 Km Updated on 22 Aug 2026</section>
    <img src="https://cdn.example.com/images/abcdef/w_1200x800/car/123e4567-e89b-12d3-a456-426614174000.jpg">
    <img src="https://cdn.example.com/images/abcdef/w_1200x800/car/223e4567-e89b-12d3-a456-426614174001.jpg">
    </body></html>`;
  const row = parseDubicarsCurrentListing(markup, "https://www.dubicars.com/2021-lexus-rx300-20-turbo-right-hand-952952.html");
  assert.ok(row);
  assert.equal(row?.make, "Lexus");
  assert.match(String(row?.model || ""), /RX300/i);
  assert.equal(row?.engineCc, undefined);
  assert.equal(row?.powerHp, undefined);
});

test("both DubiCars adapters use full-token horsepower parsing", () => {
  assert.match(currentDubicars, /parseCatalogHorsepowerToken/);
  assert.match(exactDubicars, /parseCatalogHorsepowerToken/);
  assert.doesNotMatch(currentDubicars, /Horsepower\\s\*\[:：\]\?\\s\*\(\[0-9\]\{2,4\}\)/);
});

test("offer detail keeps one compact specification surface without a duplicated facts block", () => {
  assert.match(page, /ac-offer-spec-grid/);
  assert.doesNotMatch(page, /id="vehicle-facts-heading"/);
  assert.doesNotMatch(page, /Характеристики \{o\.makeLabel\} \{o\.modelLabel\}/);
  assert.doesNotMatch(page, /readableFacts|factualSummary/);
  assert.match(page, /publicCatalogPowerHp\(raw\)/);
  assert.match(presentation, /other\|другое\|прочее\|прочий/);
});

test("vehicle JSON-LD uses the same safe power contract", () => {
  assert.match(layout, /offerStructuredData\(offer\)/);
  assert.match(layout, /safeJsonLd\(structuredData\)/);
  const structuredData = fs.readFileSync(new URL("../apps/web/lib/catalog/offer-structured-data.ts", import.meta.url), "utf8");
  assert.match(structuredData, /publicCatalogPowerHp\(offer\)/);
  assert.match(structuredData, /"@type": "EngineSpecification"/);
  assert.match(structuredData, /engineDisplacement/);
  assert.match(structuredData, /enginePower/);
  assert.match(structuredData, /bodyType:/);
  assert.match(structuredData, /driveWheelConfiguration:/);
});

test("post-publish audit blocks any asserted market that still contains suspicious horsepower", () => {
  assert.match(postPersistAudit, /catalogPowerSanity/);
  assert.match(postPersistAudit, /suspiciousPowerCount/);
  assert.match(postPersistAudit, /suspiciousPowerSamples/);
  assert.match(postPersistAudit, /suspicious_power/);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  CATALOG_V2_DEFAULT_POLICY,
  classifyCatalogV2Offer,
  isCatalogLowPowerOffer,
  isCompletedJapanAuction,
  isJapanAuctionOffer,
  selectCatalogV2MarketOffers,
} from "../apps/web/lib/catalog/catalog-v2-policy";
import {
  assertCatalogV2SourceRegistry,
  CATALOG_V2_SOURCE_SLOTS,
} from "../apps/web/lib/catalog/catalog-v2-source-registry";
import { catalogImportSources } from "../apps/web/lib/catalog/importer";
import type { VehicleOffer } from "../apps/web/lib/catalog/types";

function offer(id: string, overrides: Partial<VehicleOffer> = {}): VehicleOffer {
  const year = new Date().getFullYear() - 2;
  return {
    id,
    sourceId: "test_source",
    sourceOfferId: id,
    market: "korea",
    make: "Hyundai",
    model: "Elantra",
    year,
    mileageKm: 50_000,
    engineCc: 1_600,
    fuel: "Бензин",
    transmission: "Автомат",
    drive: "Передний",
    bodyType: "Седан",
    powerHp: 150,
    sourcePrice: 1_000_000,
    sourceCurrency: "RUB",
    totalRub: 2_500_000,
    status: "active",
    offerType: "fixed",
    priceMode: "fixed",
    calculationStatus: "ready",
    firstSeenAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    images: [{ id: `${id}-image`, url: `https://example.test/${id}.jpg`, objectKey: `${id}.jpg`, checksum: id, size: 100_000, mimeType: "image/jpeg" }],
    calculationSnapshot: {
      customs: { status: "ready", totalCustomsRub: 500_000 },
      breakdown: [
        { id: "car", title: "Цена автомобиля", amountRub: 1_000_000 },
        { id: "customs", title: "Таможенные платежи", amountRub: 500_000 },
      ],
    },
    operational: { sourceUrl: `https://example.test/${id}` },
    ...overrides,
  } as VehicleOffer;
}

function policy(overrides: Partial<typeof CATALOG_V2_DEFAULT_POLICY> = {}) {
  return { ...CATALOG_V2_DEFAULT_POLICY, ...overrides };
}

test("Catalog V2 source registry keeps every configured adapter valid", () => {
  assert.equal(assertCatalogV2SourceRegistry(), true);
  assert.equal(Object.keys(CATALOG_V2_SOURCE_SLOTS).length, 6);
  const adapters = new Map(catalogImportSources.map((source) => [source.sourceId, source]));
  const failures: string[] = [];
  for (const [market, slots] of Object.entries(CATALOG_V2_SOURCE_SLOTS)) {
    for (const slot of slots) {
      const adapter = adapters.get(slot.sourceId);
      if (!adapter) failures.push(`${market}:${slot.sourceId}:missing`);
      else if (adapter.market !== market && adapter.market !== "multi") failures.push(`${market}:${slot.sourceId}:actual=${adapter.market}`);
    }
  }
  assert.deepEqual(failures, []);
});

test("default production policy has no count ceiling and ranks affordable low-power cars", () => {
  assert.equal(CATALOG_V2_DEFAULT_POLICY.maximumPerMarket, Number.MAX_SAFE_INTEGER);
  assert.equal(CATALOG_V2_DEFAULT_POLICY.priorityTarget, 24_000);
  assert.equal(CATALOG_V2_DEFAULT_POLICY.lowPowerMinShare, 0.8);
  assert.equal(CATALOG_V2_DEFAULT_POLICY.priorityMaxPowerHp, 160);
  assert.equal(CATALOG_V2_DEFAULT_POLICY.priorityMaxTotalRub, 15_000_000);
});

test("commercial priority is <=160 hp and <=15m while low-power ranking is price-independent", () => {
  assert.equal(classifyCatalogV2Offer(offer("priority")).tier, "priority");
  assert.equal(classifyCatalogV2Offer(offer("power", { powerHp: 161 })).tier, "recent");
  assert.equal(classifyCatalogV2Offer(offer("price", { totalRub: 15_000_001 })).tier, "recent");
  assert.equal(isCatalogLowPowerOffer(offer("expensive-low-power", { totalRub: 9_000_000, powerHp: 150 })), true);
  assert.equal(isCatalogLowPowerOffer(offer("high-power", { powerHp: 161 })), false);
});

test("year gates keep Japan at 2008+ and the 2015 minimum for Korea", () => {
  assert.equal(classifyCatalogV2Offer(offer("korea-2014", { year: 2014 })).reason, "year");
  assert.equal(classifyCatalogV2Offer(offer("korea-2015", { year: 2015 })).eligible,true);
  const japan2007 = offer("japan-2007", { market: "japan", year: 2007, sourceId: "jpauc_japan_past_open", offerType: "auction", catalogKind: "auction_result", auctionResult: "sold", status: "sold" });
  assert.equal(classifyCatalogV2Offer(japan2007).reason, "year");
  const japan2008 = offer("japan-2008", { market: "japan", year: 2008, sourceId: "jpauc_japan_past_open", offerType: "auction", catalogKind: "auction_result", auctionResult: "sold", status: "sold" });
  assert.equal(classifyCatalogV2Offer(japan2008).eligible, true);
});

test("low-power cars sort first but high-power cars still fill remaining capacity", () => {
  const rows = [
    ...Array.from({ length: 8 }, (_, index) => offer(`low-${index}`, { powerHp: 150 })),
    ...Array.from({ length: 20 }, (_, index) => offer(`high-${index}`, { powerHp: 220 })),
  ];
  const result = selectCatalogV2MarketOffers(rows, policy({ maximumPerMarket: 10, priorityTarget: 8 }));
  assert.equal(result.selected.length, 10);
  assert.equal(result.lowPowerCount, 8);
  assert.equal(result.selected.filter((row) => Number(row.powerHp || 0) > 160).length, 2);
  assert.equal(result.selected.slice(0, 8).every((row) => Number(row.powerHp || 0) <= 160), true);
  assert.equal(result.rejected.fallback_locked, undefined);
});

test("selection fills a market instead of shrinking it when low-power stock is scarce", () => {
  const rows = [
    ...Array.from({ length: 4 }, (_, index) => offer(`low-${index}`, { powerHp: 150 })),
    ...Array.from({ length: 20 }, (_, index) => offer(`high-${index}`, { powerHp: 220 })),
  ];
  const result = selectCatalogV2MarketOffers(rows, policy({ maximumPerMarket: 10, priorityTarget: 8 }));
  assert.equal(result.selected.length, 10);
  assert.equal(result.lowPowerCount, 4);
  assert.equal(result.selected.filter((row) => Number(row.powerHp || 0) > 160).length, 6);
  assert.equal(result.selected.slice(0, 4).every((row) => Number(row.powerHp || 0) <= 160), true);
  assert.equal(result.fallbackUnlocked, true);
});

test("affordable recent low-power cars sort ahead of old expensive high-power cars", () => {
  const rows = [
    offer("old-expensive", { year: 2020, powerHp: 220, totalRub: 8_000_000 }),
    offer("recent-cheap", { year: 2025, powerHp: 120, totalRub: 2_000_000 }),
    offer("recent-cheap-2", { year: 2024, powerHp: 130, totalRub: 2_200_000 }),
    offer("recent-cheap-3", { year: 2023, powerHp: 140, totalRub: 2_400_000 }),
    offer("recent-cheap-4", { year: 2022, powerHp: 150, totalRub: 2_600_000 }),
  ];
  const result = selectCatalogV2MarketOffers(rows, policy({ maximumPerMarket: 5, priorityTarget: 4 }));
  assert.equal(result.selected[0].id, "recent-cheap");
  assert.equal(result.selected.at(-1)?.id, "old-expensive");
});

test("Japan supports fixed listings but auction rows must be completed", () => {
  const fixedListing = offer("fixed", { market: "japan", sourceId: "jpcenter_japan_catalog_open" });
  assert.equal(isJapanAuctionOffer(fixedListing), false);
  assert.equal(classifyCatalogV2Offer(fixedListing).eligible, true);

  const currentAuction = offer("current-auction", {
    market: "japan",
    sourceId: "jpauc_japan_current_open",
    offerType: "auction",
    status: "active",
  });
  assert.equal(isJapanAuctionOffer(currentAuction), true);
  assert.equal(isCompletedJapanAuction(currentAuction), false);
  assert.equal(classifyCatalogV2Offer(currentAuction).reason, "japan_auction_not_completed");

  const missingFinalPrice = offer("missing-final-price", {
    market: "japan",
    sourceId: "jpauc_japan_past_open",
    sourcePrice: 0,
    offerType: "auction",
    catalogKind: "auction_result",
    auctionResult: "sold",
    status: "sold",
  });
  assert.equal(classifyCatalogV2Offer(missingFinalPrice).reason, "source_price_missing");

  const completedAuction = offer("completed-auction", {
    market: "japan",
    sourceId: "jpauc_japan_past_open",
    offerType: "auction",
    catalogKind: "auction_result",
    auctionResult: "sold",
    status: "sold",
    powerHp: 200,
  });
  assert.equal(isCompletedJapanAuction(completedAuction), true);
  assert.equal(classifyCatalogV2Offer(completedAuction).tier, "japan_auction");
  const result = selectCatalogV2MarketOffers([fixedListing, currentAuction, missingFinalPrice, completedAuction], policy({ priorityTarget: 0, lowPowerMinShare: 0 }));
  assert.deepEqual(result.selected.map((row) => row.id).sort(), ["completed-auction", "fixed"]);
});

test("completed Japanese <=160 hp <=15m lot enters the priority layer", () => {
  const auction = offer("japan-priority", {
    market: "japan",
    sourceId: "carvector_japan_stat_open",
    offerType: "auction",
    catalogKind: "auction_result",
    auctionResult: "sold",
    status: "sold",
  });
  const classification = classifyCatalogV2Offer(auction);
  assert.equal(classification.eligible, true);
  assert.equal(classification.tier, "priority");
  assert.equal(classification.reason, "japan_completed_priority");
});

test("incomplete calculation remains eligible inventory but cannot masquerade as low-power priority", () => {
  const pending = offer("pending", {
    totalRub: null,
    powerHp: undefined,
    calculationStatus: "needs_customs_data",
    calculationSnapshot: undefined,
  });
  const classification = classifyCatalogV2Offer(pending);
  assert.equal(classification.eligible, true);
  assert.equal(classification.tier, "recent");
  const selected = selectCatalogV2MarketOffers([pending]);
  assert.equal(selected.selected.length, 1);
  assert.equal(selected.lowPowerCount, 0);
});


test("hybrids, EVs and unknown engines never count as the cheap combustion power group", () => {
  for (const patch of [
    { fuel: "hybrid", powertrainKind: "other_hybrid" },
    { fuel: "hybrid", powertrainKind: "series_hybrid" },
    { fuel: "electric", powertrainKind: "electric" },
    { fuel: "hybrid", powertrainKind: "combustion" },
    { fuel: undefined, powertrainKind: "unknown" },
  ] as Partial<VehicleOffer>[]) {
    const row = offer("electrified", { ...patch, powerHp: 150 });
    assert.equal(isCatalogLowPowerOffer(row), false);
    assert.equal(classifyCatalogV2Offer(row).tier, "recent");
    assert.equal(classifyCatalogV2Offer(row).eligible, true);
  }
});

test("one hundred Camry rows cannot crowd seven other available models out of a limited market", () => {
  const rows = [
    ...Array.from({ length: 100 }, (_, i) => offer(`camry-${i}`, { make: "Toyota", model: "Camry", year: 2020 + i % 5 })),
    ...["Corolla", "Yaris", "RAV4", "Prius", "Auris", "Avensis", "C-HR"].map(model => offer(model, { make: "Toyota", model })),
  ];
  const result = selectCatalogV2MarketOffers(rows, policy({ maximumPerMarket: 10 }));
  assert.equal(new Set(result.selected.map(row => row.model)).size, 8);
  assert.equal(result.selected.filter(row => row.model === "Camry").length, 3);
});

test("market selection retains broad model-year inventory across source websites", () => {
  const rows = Array.from({ length: 80 }, (_, i) => offer(`same-${i}`, { sourceId: i % 2 ? "encar_direct" : "kcar_korea_open" }));
  const result = selectCatalogV2MarketOffers(rows);
  assert.equal(result.selected.length, 80);
  assert.equal(result.rejected.model_year_quota || 0, 0);
});

test("price never rejects a valid listing even with legacy worker options", () => {
  const row = offer("luxury", { totalRub: 15_000_001 });
  assert.equal(classifyCatalogV2Offer(row).reason, "market_year_eligible");
  assert.equal(classifyCatalogV2Offer(row, policy({ hardMaxTotalRub: 100_000_000 })).reason, "market_year_eligible");
});

test('seller-only listings above fifteen million remain eligible',()=>{
 for(const market of ['china','uae','korea','europe','georgia'] as const){
  const seller=offer('price-cap',{market,totalRub:undefined,catalogPricingMode:'seller',sellerPriceRub:30_000_000});
  assert.equal(classifyCatalogV2Offer(seller).reason,'market_year_eligible');
  assert.equal(classifyCatalogV2Offer({...seller,sellerPriceRub:15_000_001},{...CATALOG_V2_DEFAULT_POLICY,hardMaxTotalRub:99_000_000}).reason,'market_year_eligible');
  assert.equal(classifyCatalogV2Offer({...seller,sellerPriceRub:15_000_000}).eligible,true);
 }
});

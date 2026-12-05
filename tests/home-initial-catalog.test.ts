import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const page = fs.readFileSync("apps/web/app/(public)/page.tsx", "utf8");
const client = fs.readFileSync("apps/web/components/home/HomePageClient.tsx", "utf8");
const homeRoute = fs.readFileSync("apps/web/app/api/catalog/home/route.ts", "utf8");

test("home page supplies a bounded server snapshot and recovers from storage errors", () => {
  assert.match(page, /const snapshotPromise=timing\.measure\("snapshot",\(\)=>readHomeCatalogSnapshot\(10\)\)\.then\(value=>\{\s*timing\.setGeneration\(value\.generationId\);return value;\s*\}\);/);
  assert.match(page, /const catalogPromise=snapshotPromise\.then\(value=>timing\.measure\("counts",\(\)=>withAjesCount\(value\)\)\)\.catch/);
  assert.match(page, /const catalogPricingPromise=snapshotPromise\.then/);
  assert.match(page, /const pricedItems=catalogFailed\?catalog\.items:pricedSnapshotItems/);
  assert.equal((page.match(/readHomeCatalogSnapshot\(10\)/g) || []).length, 1);
  assert.match(page, /return \{ items: \[\], marketCounts: \{\}, total: 0, countIncomplete:true, marketCountInfo:\{\} \}/);
  assert.match(page, /initialCity=\{fromQuery \|\| fromCookie\}/);
  assert.match(page, /initialOffers=\{pricedItems\}/);
  assert.match(page, /initialMarketCounts=\{catalog.marketCounts\}/);
  assert.match(page, /initialCount=\{catalog.total \+ \(green\?\.total \|\| 0\)\}/);
  assert.match(page, /readGreenCornerSelection\(\{city:fromQuery\|\|fromCookie\},true,10\)/);
});

test("home API reads shared indexes once instead of seven complete searches", () => {
  const storage = fs.readFileSync("apps/web/lib/catalog/storage.ts", "utf8");
  const start = storage.indexOf("async function readHomeCatalogSnapshotOriginal");
  const end = storage.indexOf("\nfunction isPrivateHost", start);
  const implementation = storage.slice(start, end);
  assert.match(homeRoute, /readHomeCatalogSnapshot\(10\)/);
  assert.match(implementation, /offers-by-id\.json/);
  assert.match(implementation, /order-updatedAt\.json/);
  assert.match(implementation, /market\/\$\{cleanShard\(market\)\}\.json/);
  assert.doesNotMatch(implementation, /searchOffers\(/);
  assert.match(storage, /const retainedMarkets=MARKETS\.filter\(legacyAggregateMarketAllowed\)/);
  assert.match(storage, /if\(editorialHasHidden\(market\)&&!homeSnapshotMarketIsEmpty\(snapshot,market\)\)/);
});

test("home client renders a stable skeleton and loads one catalog snapshot in the background", () => {
  assert.match(client, /function CatalogLoadingSkeleton/);
  assert.match(client, /catalogStatus === "loading" \? <CatalogLoadingSkeleton \/>/);
  assert.match(client, /fetch\(`\/api\/catalog\/home\?_=/);
  assert.doesNotMatch(client, /marketIds\.map\(\(id\) => fetch\(`\/api\/catalog\/search\?market=/);
  assert.match(client, /setCatalogStatus\("ready"\)/);
});

// Explicit synthetic integration against the accepted, unchanged runtime.
// No supplier, REG, production-data or serving-state access is performed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { normalizeEuropeSavedSourceBatch, prepareEuropeSavedSourceBatch } from '../scripts/catalog-next/europe-prepare-saved-batch.ts';
import { retainEuropeSourceResponse } from '../scripts/catalog-next/europe-saved-source.mjs';
import { buildEuropeSearchRequest, buildEuropeDetailRequest } from '../scripts/catalog-next/europe-source-request.mjs';
import { sealEuropePricingContext, runEuropePricingContextBatch } from '../scripts/catalog-next/europe-pricing-context.mjs';

const runtimeRoot = process.env.EUROPE_TEST_RUNTIME_ROOT;
assert.ok(runtimeRoot && path.isAbsolute(runtimeRoot), 'EUROPE_TEST_RUNTIME_ROOT is mandatory');
const runtimeSha = '1d5bb7455c162a65bf06e1b20f392122badfad66', runtimeTree = '7cd6380a11f4daf812974b06b44cc3aa0cb81248';
const policy = JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/europe-source-policy.json', import.meta.url), 'utf8'));
const listedAt = '2026-11-22T10:00:00.000Z', detailAt = '2026-11-22T10:05:00.000Z';
const snapshotEnd = '2026-11-22T11:00:00.000Z', pricingAsOf = '2026-11-24T11:00:00.000Z';
const hash = value => createHash('sha256').update(value).digest('hex');
const offerId = id => hash('mobile_de_open:' + id).slice(0, 24);
const listing = (id, extra = {}) => ({ id, make: 'Volkswagen', model: 'Golf', title: 'Volkswagen Golf TSI', vc: 'Car',
  price: { grossAmount: 10000, grossCurrency: 'EUR' },
  attr: { fr: '01/2022', cc: '1498 cm³', pw: '110 kW (150 PS)', ft: 'Benzin', tr: 'Automatik', c: 'Limousine' }, ...extra });

async function fixture(t, { sourceObservedAt = snapshotEnd, empty = false } = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'europe-saved-pricing-check-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  // The only business/knowledge/editorial values read by the real calculator
  // below are these explicit synthetic fixtures, not production observations.
  const editorial = { id: offerId('91002'), market: 'europe', sourceId: 'mobile_de_open', sourceOfferId: '91002',
    make: 'Volkswagen', model: 'Golf', title: 'Synthetic editorial title', photos: null, status: 'hidden', reason: 'fixture',
    sellerPrice: { amount: 12500, currency: 'EUR' }, specifications: { transmission: 'manual' },
    version: 'fixture-1', updatedAt: listedAt, updatedBy: 'fixture', updatedByName: 'Fixture', originalTitle: '', originalPhoto: '' };
  const values = {
    'markets/markets.json': [{ id: 'europe', versions: [{ id: 'fixture-europe', version: 1, status: 'active', active: true,
      effectiveFrom: '2020-01-01T00:00:00.000Z', currency: 'EUR', securityDepositRub: 160000,
      topAvtoCommissionRub: 90000, logisticsRub: 350000, brokerRub: 35000, svhRub: 35000,
      laboratoryRub: 50000, sbktsRub: 0, eptsRub: 0, rfDeliveryRub: 120000, otherFixedExpensesRub: 0 }] }],
    'catalog-editorial/current.json': { revision: 'fixture-1', entries: { [editorial.id]: editorial } },
    'knowledge/encyclopedia/calculation-v1.json': { version: 1, models: {}, digest: hash('{}'), createdAt: listedAt },
    'catalog/vehicle-encyclopedia-v2/manifest.json': { schemaVersion: 2, workspace: 'vehicle-encyclopedia-v2', productionConnected: false,
      collections: { brand: { records: 0 }, model: { records: 0 }, variant: { records: 0 } } },
    'catalog/vehicle-encyclopedia-v2/chunks/brands-0001.json': { schemaVersion: 2, entityType: 'brand', records: [] },
    'catalog/vehicle-encyclopedia-v2/chunks/models-0001.json': { schemaVersion: 2, entityType: 'model', records: [] },
    'catalog/vehicle-encyclopedia-v2/chunks/variants-0001.json': { schemaVersion: 2, entityType: 'variant', records: [] },
    'catalog/knowledge-core/manifest.json': { schemaVersion: 1, status: 'ready', runtimeContract: { power30Min: 'never infer' },
      counts: { compiledCanonicalModels: 0, compiledSourceVariants: 0 } },
    'catalog/knowledge-core/chunks/models-0001.json': { schemaVersion: 1, entityType: 'compiled_model', records: [] },
    'catalog/knowledge-core/chunks/variants-0001.json': { schemaVersion: 1, entityType: 'compiled_variant', records: [] },
    'catalog/power-reference/30-minute-power.json': [],
    'catalog/power-knowledge/vehicles.json': [],
  };
  for (const [name, value] of Object.entries(values)) {
    const filename = path.join(directory, 'data', name); await fs.mkdir(path.dirname(filename), { recursive: true });
    await fs.writeFile(filename, JSON.stringify(value));
  }
  const fx = { version: 1, market: 'europe', runId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', pricingAsOf, observedAt: pricingAsOf,
    rates: Object.fromEntries(Object.entries({ EUR: 95, USD: 85, RUB: 1 }).map(([currency, rate]) => [currency,
      { currency, cbrRate: rate, nominal: 1, effectiveRate: rate, rateDate: '2026-11-24', rateSource: 'cbr', fetchedAt: pricingAsOf }])) };
  const sealed = await sealEuropePricingContext({ directory, runtimeRoot, runtimeSha, runtimeTree, sourceObservedAt,
    fxBatch: { receipt: fx, receiptSha256: hash(JSON.stringify(fx)) } });
  const objects = new Map(); let creates = 0;
  const storage = {
    async read(key) { return objects.has(key) ? Buffer.from(objects.get(key)) : null; },
    async create(key, bytes) { creates++; assert.equal(objects.has(key), false); objects.set(key, Buffer.from(bytes)); },
  };
  const identity = { runId: '803', attempt: '1' };
  const retain = async (request, payload, receivedAt) => retainEuropeSourceResponse({ identity, policy, request, storage,
    response: { status: 200, contentType: 'application/json', bytes: Buffer.from(JSON.stringify(payload)), receivedAt },
    assertAuthority: async () => {}, now: () => new Date(Date.parse(receivedAt) + 1000).toISOString() });
  const originals = empty ? [] : [listing('91001'), listing('91002', { price: { grossCurrency: 'EUR' } }),
    listing('91003', { attr: { fr: '2022', cc: '1.5 litres', pw: '150 PS', ft: 'Benzin' } }),
    listing('91004'), listing('91004', { price: { grossAmount: 12000, grossCurrency: 'EUR' } }),
    listing('91005', { attr: {} }), listing('91006', { price: { grossCurrency: 'EUR' } })];
  const srp = await retain(buildEuropeSearchRequest({ policy, pageNumber: 1 }),
    { searchResults: { items: originals, numResultsTotal: originals.length, numPages: empty ? 0 : 1 } }, listedAt);
  const details = [];
  if (!empty) {
    const vip = await retain(buildEuropeDetailRequest({ sourceOfferId: '91001' }), {
      ad: { id: '91001', makeKey: 'Volkswagen', modelKey: 'Golf', title: 'Volkswagen Golf TSI', price: { grossAmount: 10000 },
        attributes: [{ tag: 'firstRegistration', value: '01/2022' }, { tag: 'cubicCapacity', value: '1498 cm³' },
          { tag: 'power', value: '110 kW (150 PS)' }, { tag: 'fuel', value: 'Benzin' }] },
    }, detailAt);
    details.push({ sourceOfferId: '91001', expectedReceiptSha256: vip.receiptSha256 });
  }
  const input = { identity, policy, storage: { read: storage.read }, page: { pageNumber: 1, expectedReceiptSha256: srp.receiptSha256 },
    details, pricingContext: { directory, runtimeRoot, expectedReceiptSha256: sealed.receiptSha256 } };
  return { input, originals, directory, creates: () => creates };
}

test('actual accepted worker produces identical full outputs directly and through receipt/normalizer glue, including editorial review rows', async t => {
  const f = await fixture(t), captures = f.creates(); let network = 0;
  t.mock.method(globalThis, 'fetch', async () => { network++; throw Error('no network'); });
  const normalized = await normalizeEuropeSavedSourceBatch(f.input);
  const direct = await runEuropePricingContextBatch({ ...f.input.pricingContext,
    offers: normalized.rows.filter(row => row.pricingEligible).map(row => row.normalization.offer) });
  const connected = await prepareEuropeSavedSourceBatch(f.input);
  assert.equal(connected.status, 'pricing_complete'); assert.equal(connected.counts.rawRows, 7);
  assert.deepEqual(connected.rows.filter(row => row.pricingEligible).map(row => row.pricedOffer), direct.offers);
  assert.deepEqual(connected.rows.map(row => row.normalization.raw.srp), f.originals);
  assert.equal(connected.rows[0].pricedOffer.updatedAt, detailAt);
  assert.equal(connected.rows[1].pricedOffer.updatedAt, listedAt);
  assert.equal(connected.pricing.sourceObservedAt, snapshotEnd); assert.equal(connected.pricing.pricingAsOf, pricingAsOf);
  assert.equal(connected.pricing.runtimeSha, runtimeSha); assert.equal(connected.pricing.workerRows, 4);
  assert.ok(connected.rows[0].pricedOffer.totalRub > 0);
  const edited = connected.rows[1];
  assert.equal(edited.disposition, 'retained_unpriced'); assert.equal(edited.normalization.offer.sourcePrice, null);
  assert.equal(edited.pricedOffer.sourcePrice, 12500); assert.equal(edited.pricedOffer.transmission, 'manual');
  assert.equal(edited.pricedOffer.editorialTitle, 'Synthetic editorial title'); assert.ok(edited.pricedOffer.totalRub > 0);
  assert.equal(connected.rows[2].disposition, 'retained_technical_review'); assert.ok(connected.rows[2].pricedOffer);
  assert.equal(connected.rows[3].pricedOffer, null); assert.equal(connected.rows[4].pricedOffer, null);
  assert.equal(connected.rows[5].normalization.offer, null); assert.equal(connected.rows[6].pricedOffer.sourcePrice, null);
  assert.equal(connected.rows[6].pricedOffer.totalRub, null);
  assert.equal(connected.pricing.networkAttempts, 0); assert.equal(connected.pricing.storageWrites, 0); assert.equal(connected.pricing.unsealedReads, 0);
  assert.equal(f.creates(), captures); assert.equal(network, 0);
  assert.equal(connected.sourceCompleteness, false); assert.equal(connected.publicationAuthority, false); assert.equal(connected.withdrawalAuthority, false);
});

test('a pricing context ending before a verified VIP observation cannot price the batch', async t => {
  const f = await fixture(t, { sourceObservedAt: '2026-11-22T10:01:00.000Z' });
  await assert.rejects(prepareEuropeSavedSourceBatch(f.input), /europe_saved_batch_context_predates_response/);
});

test('a valid empty saved response remains explicitly empty and invokes no pricing worker', async t => {
  const f = await fixture(t, { empty: true }), result = await prepareEuropeSavedSourceBatch(f.input);
  assert.equal(result.status, 'empty_response'); assert.equal(result.rows.length, 0);
  assert.equal(result.pricing.workerInvoked, false); assert.equal(result.sourceCompleteness, false);
});

test('a changed sealed editorial input fails the connection instead of returning a new or fallback price', async t => {
  const f = await fixture(t);
  await fs.writeFile(path.join(f.directory, 'data/catalog-editorial/current.json'), '{"revision":"changed","entries":{}}');
  await assert.rejects(prepareEuropeSavedSourceBatch(f.input), /europe_context_inputs_changed/);
});

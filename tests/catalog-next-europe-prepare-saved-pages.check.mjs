// Explicit integration with the unchanged accepted 1d calculator. Every raw,
// business, FX and knowledge input below is a synthetic local fixture.
// No supplier, REG, website or production-state access is performed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { prepareEuropeSavedSourcePages } from '../scripts/catalog-next/europe-prepare-saved-pages.ts';
import { prepareEuropeSavedSourceBatch } from '../scripts/catalog-next/europe-prepare-saved-batch.ts';
import { sealEuropePricingContext } from '../scripts/catalog-next/europe-pricing-context.mjs';
import { savedEuropePagesFixture, consumeEuropePages as consume, europePageListing as listing,
  europePageDetail as detail } from './helpers/europe-saved-pages-fixture.mjs';

const runtimeRoot = process.env.EUROPE_TEST_RUNTIME_ROOT;
assert.ok(runtimeRoot && path.isAbsolute(runtimeRoot), 'EUROPE_TEST_RUNTIME_ROOT is mandatory');
const runtimeSha = '1d5bb7455c162a65bf06e1b20f392122badfad66', runtimeTree = '7cd6380a11f4daf812974b06b44cc3aa0cb81248';
const sourceEnd = '2026-11-22T11:00:00.000Z', pricingAsOf = '2026-11-24T11:00:00.000Z';
const secondListed = '2026-11-22T10:10:00.000Z', lastDetail = '2026-11-22T10:20:00.000Z';
const hash = value => createHash('sha256').update(value).digest('hex');

async function fixture(t, { sourceObservedAt = sourceEnd, single = false, empty = false } = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'europe-pages-pricing-check-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const values = {
    'markets/markets.json': [{ id: 'europe', versions: [{ id: 'fixture-europe', version: 1, status: 'active', active: true,
      effectiveFrom: '2020-01-01T00:00:00.000Z', currency: 'EUR', securityDepositRub: 160000,
      topAvtoCommissionRub: 90000, logisticsRub: 350000, brokerRub: 35000, svhRub: 35000,
      laboratoryRub: 50000, sbktsRub: 0, eptsRub: 0, rfDeliveryRub: 120000, otherFixedExpensesRub: 0 }] }],
    'catalog-editorial/current.json': { revision: 'synthetic-pages-1', entries: {} },
    'knowledge/encyclopedia/calculation-v1.json': { version: 1, models: {}, digest: hash('{}') },
    'catalog/vehicle-encyclopedia-v2/manifest.json': { schemaVersion: 2, workspace: 'vehicle-encyclopedia-v2', productionConnected: false,
      collections: { brand: { records: 0 }, model: { records: 0 }, variant: { records: 0 } } },
    'catalog/vehicle-encyclopedia-v2/chunks/brands-0001.json': { schemaVersion: 2, entityType: 'brand', records: [] },
    'catalog/vehicle-encyclopedia-v2/chunks/models-0001.json': { schemaVersion: 2, entityType: 'model', records: [] },
    'catalog/vehicle-encyclopedia-v2/chunks/variants-0001.json': { schemaVersion: 2, entityType: 'variant', records: [] },
    'catalog/knowledge-core/manifest.json': { schemaVersion: 1, status: 'ready', runtimeContract: { power30Min: 'never infer' },
      counts: { compiledCanonicalModels: 0, compiledSourceVariants: 0 } },
    'catalog/knowledge-core/chunks/models-0001.json': { schemaVersion: 1, entityType: 'compiled_model', records: [] },
    'catalog/knowledge-core/chunks/variants-0001.json': { schemaVersion: 1, entityType: 'compiled_variant', records: [] },
    'catalog/power-reference/30-minute-power.json': [], 'catalog/power-knowledge/vehicles.json': [],
  };
  for (const [name, value] of Object.entries(values)) {
    const file = path.join(directory, 'data', name); await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(value));
  }
  const fx = { version: 1, market: 'europe', runId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', pricingAsOf, observedAt: pricingAsOf,
    rates: Object.fromEntries(Object.entries({ EUR: 95, USD: 85, RUB: 1 }).map(([currency, rate]) => [currency,
      { currency, cbrRate: rate, nominal: 1, effectiveRate: rate, rateDate: '2026-11-24', rateSource: 'cbr', fetchedAt: pricingAsOf }])) };
  const sealed = await sealEuropePricingContext({ directory, runtimeRoot, runtimeSha, runtimeTree, sourceObservedAt,
    fxBatch: { receipt: fx, receiptSha256: hash(JSON.stringify(fx)) } });
  const specifications = [{ pageNumber: 1, rows: empty ? [] : [listing('91001'), listing('91002'), listing('91003', { price: { grossCurrency: 'EUR' } })] }];
  if (!single && !empty) specifications.push({ pageNumber: 2, at: secondListed,
    rows: [listing('91002', { price: { grossAmount: 1, grossCurrency: 'EUR' } }), listing('91004'), listing('91005', { attr: {} }), listing('91006')] });
  const saved = await savedEuropePagesFixture(specifications);
  if (!empty) await saved.addDetail(1, '91001');
  if (!single && !empty) await saved.addDetail(2, '91006', detail('91006'), lastDetail);
  return { ...saved, input: { ...saved.input, pricingContext: { directory, runtimeRoot, expectedReceiptSha256: sealed.receiptSha256 } } };
}

// Observe the real existing worker's unchanged stdin; forward the exact bytes
// to the real child. This is not a pricing mock or a new production hook.
function observeWorkers(t, beforeSpawn = () => {}) {
  const actual = childProcess.spawn, calls = [];
  t.mock.method(childProcess, 'spawn', function (command, args, options) {
    assert.ok(args.at(-1).endsWith('/europe-pricing-context-worker.mjs'));
    beforeSpawn(); const child = actual.call(this, command, args, options), end = child.stdin.end.bind(child.stdin);
    child.stdin.end = (...values) => {
      const input = JSON.parse(String(values[0]));
      calls.push({ ids: input.offers.map(row => row.sourceOfferId), observedAt: input.offers.map(row => row.updatedAt) });
      return end(...values);
    };
    return child;
  });
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  return calls;
}

test('real sealed worker receives only globally unique offers in per-page batches and preserves every observation date', async t => {
  const f = await fixture(t), before = [...f.objects.entries()].map(([key, bytes]) => [key, Buffer.from(bytes)]);
  f.events.length = 0;
  const calls = observeWorkers(t, () => assert(f.events.some(event => event.operation === 'read' && event.key.endsWith('/source/details/91006.bin')),
    'even the first worker must follow verification of the latest supplied VIP'));
  const result = await consume(prepareEuropeSavedSourcePages(f.input));
  assert.deepEqual(calls.map(call => call.ids), [['91001', '91003'], ['91004', '91006']]);
  assert.deepEqual(calls.map(call => call.observedAt), [['2026-11-22T10:05:00.000Z', '2026-11-22T10:00:00.000Z'], [secondListed, lastDetail]]);
  assert.deepEqual(result.pages.map(page => page.pricing.workerRows), [2, 2]);
  assert.equal(result.pages[0].rows[1].pricedOffer, null); assert.equal(result.pages[1].rows[0].pricedOffer, null);
  assert.equal(result.pages[1].rows[2].pricedOffer, null); assert.equal(result.pages[1].rows[2].normalization.offer, null);
  const unpriced = result.pages[0].rows[2]; assert.equal(unpriced.pricedOffer.sourcePrice, null); assert.equal(unpriced.pricedOffer.totalRub, null);
  for (const page of result.pages) {
    assert.equal(page.status, 'pricing_complete'); assert.equal(page.sourceSet.replayComplete, false);
    assert.equal(page.pricing.contextReceiptSha256, f.input.pricingContext.expectedReceiptSha256);
    assert.equal(page.pricing.sourceObservedAt, sourceEnd); assert.equal(page.pricing.pricingAsOf, pricingAsOf);
    assert.equal(page.pricing.runtimeSha, runtimeSha); assert.equal(page.pricing.networkAttempts, 0);
    assert.equal(page.pricing.storageWrites, 0); assert.equal(page.pricing.unsealedReads, 0);
    for (const row of page.rows.filter(row => row.pricedOffer)) {
      assert.equal(row.pricedOffer.updatedAt, row.sourceObservedAt); assert.equal(row.pricedOffer.firstSeenAt, row.normalization.offer.firstSeenAt);
      assert.equal(row.pricedOffer.id, row.normalization.offer.id);
      if (row.sourceOfferId !== '91003') assert.ok(row.pricedOffer.totalRub > 0);
    }
  }
  assert.equal(result.terminal.latestResponseObservedAt, lastDetail); assert.equal(result.terminal.replayComplete, true);
  assert.equal(result.terminal.workerInvocations, 2); assert.equal(result.terminal.workerRows, 4);
  assert.equal(result.terminal.sourceCompleteness, false); assert.equal(result.terminal.publicationAuthority, false);
  assert.deepEqual([...f.objects.entries()], before); assert(f.events.every(event => event.operation === 'read'));
});

test('the context must cover a later page VIP before any worker, even when it covers the first page', async t => {
  const f = await fixture(t, { sourceObservedAt: '2026-11-22T10:15:00.000Z' }), calls = observeWorkers(t);
  await assert.rejects(prepareEuropeSavedSourcePages(f.input).next(), /europe_saved_pages_context_predates_response/);
  assert.deepEqual(calls, []);
});

test('a later corrupt receipt cannot start an earlier worker with an otherwise valid sealed context', async t => {
  const f = await fixture(t), calls = observeWorkers(t);
  f.input.pages[1].details[0].expectedReceiptSha256 = 'f'.repeat(64);
  await assert.rejects(prepareEuropeSavedSourcePages(f.input).next(), /europe_saved_source_receipt_missing_or_changed/);
  assert.deepEqual(calls, []);
});

test('a failed replay after one priced page has no completion, no second worker and no publication authority', async t => {
  const f = await fixture(t), calls = observeWorkers(t), iterator = prepareEuropeSavedSourcePages(f.input);
  const first = await iterator.next(); assert.equal(first.done, false); assert.equal(first.value.status, 'pricing_complete');
  assert.equal(first.value.sourceSet.replayComplete, false); assert.equal(first.value.publicationAuthority, false);
  f.objects.set(f.receipts.get(2).receiptKey, Buffer.from('{"changed":true}'));
  await assert.rejects(iterator.next(), /europe_saved_source_receipt_missing_or_changed/);
  assert.deepEqual(await iterator.next(), { value: undefined, done: true }); assert.equal(calls.length, 1);
});

test('valid empty receipts invoke no real worker and do not attest collector completeness', async t => {
  const f = await fixture(t, { empty: true }), calls = observeWorkers(t), result = await consume(prepareEuropeSavedSourcePages(f.input));
  assert.deepEqual(calls, []); assert.equal(result.pages[0].status, 'empty_response');
  assert.equal(result.pages[0].pricing.workerInvoked, false); assert.equal(result.terminal.workerInvocations, 0);
  assert.equal(result.terminal.sourceCompleteness, false); assert.equal(result.terminal.withdrawalAuthority, false);
});

test('the original page pricing API and a one-page supplied set produce identical complete priced rows', async t => {
  const f = await fixture(t, { single: true }), calls = observeWorkers(t);
  const { pageNumber, expectedReceiptSha256, details } = f.input.pages[0];
  const legacy = await prepareEuropeSavedSourceBatch({ ...f.input, page: { pageNumber, expectedReceiptSha256 }, details });
  const { pages } = await consume(prepareEuropeSavedSourcePages(f.input));
  assert.equal(calls.length, 2); assert.deepEqual(calls[0], calls[1]);
  assert.deepEqual(pages[0].rows.map(({ pageNumber: _page, ...row }) => row), legacy.rows);
  assert.deepEqual(pages[0].pricing, legacy.pricing); assert.deepEqual(pages[0].counts, legacy.counts);
  assert.equal(legacy.crossPageDuplicates, 'not_checked'); assert.equal(pages[0].crossPageDuplicates, 'checked_in_supplied_pages');
});

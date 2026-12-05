import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normalizeEuropeSavedSourceBatch, prepareEuropeSavedSourceBatch } from '../scripts/catalog-next/europe-prepare-saved-batch';
import { retainEuropeSourceResponse } from '../scripts/catalog-next/europe-saved-source.mjs';
import { buildEuropeSearchRequest, buildEuropeDetailRequest } from '../scripts/catalog-next/europe-source-request.mjs';
import { europeRawSourcePageKey } from '../scripts/catalog-next/europe-source-contract.mjs';

const policy = JSON.parse(fs.readFileSync(new URL('../.github/operations/catalog-next/europe-source-policy.json', import.meta.url), 'utf8'));
const identity = { runId: '802', attempt: '1' };
const listedAt = '2026-11-22T10:00:00.000Z', detailedAt = '2026-11-22T10:05:00.000Z';
const listing = (id = '462337527', extra = {}) => ({ id, make: 'Volkswagen', model: 'Taigo', title: 'Volkswagen Taigo 1.0 TSI',
  price: { grossAmount: 23990, grossCurrency: 'EUR' }, vc: 'Car',
  attr: { fr: '01/2022', ml: '12,000 km', cc: '999 cm³', pw: '110 kW (150 PS)', ft: 'Benzin', tr: 'Automatik', c: 'SUV' }, ...extra });
const detail = (id = '462337527', extra = {}) => ({ id, makeKey: 'Volkswagen', modelKey: 'Taigo', title: 'Volkswagen Taigo 1.0 TSI',
  price: { grossAmount: 23990 }, attributes: [{ tag: 'firstRegistration', value: '01/2022' },
    { tag: 'cubicCapacity', value: '999 cm³' }, { tag: 'power', value: '110 kW (150 PS)' }, { tag: 'fuel', value: 'Benzin' }], ...extra });
async function fixture(rows: unknown[] = [listing()], options: { status?: number; bytes?: Buffer; total?: number } = {}) {
  const objects = new Map<string, Buffer>(), events: string[] = [];
  const storage = {
    async read(key: string) { events.push('read:' + key); return objects.has(key) ? Buffer.from(objects.get(key)!) : null; },
    async create(key: string, bytes: Uint8Array) { events.push('create:' + key); assert.equal(objects.has(key), false); objects.set(key, Buffer.from(bytes)); },
  };
  const save = async (request: ReturnType<typeof buildEuropeSearchRequest> | ReturnType<typeof buildEuropeDetailRequest>,
    payload: unknown, at: string, status = 200, bytes?: Buffer) => retainEuropeSourceResponse({
    identity, policy, request, storage, assertAuthority: async () => {},
    response: { status, contentType: 'application/json', bytes: bytes ?? Buffer.from(JSON.stringify(payload)), receivedAt: at },
    now: () => new Date(Date.parse(at) + 1000).toISOString(),
  });
  const page = await save(buildEuropeSearchRequest({ policy, pageNumber: 1 }),
    { searchResults: { items: rows, numResultsTotal: options.total ?? rows.length, numPages: rows.length ? 1 : 0 } },
    listedAt, options.status, options.bytes);
  const input = { identity, policy, storage: { read: storage.read }, page: { pageNumber: 1, expectedReceiptSha256: page.receiptSha256 },
    details: [] as Array<{ sourceOfferId: string; expectedReceiptSha256: string }> };
  const addDetail = async (sourceOfferId: string, ad: unknown, at = detailedAt, status = 200, bytes?: Buffer) => {
    const saved = await save(buildEuropeDetailRequest({ sourceOfferId }), { ad }, at, status, bytes);
    input.details.push({ sourceOfferId, expectedReceiptSha256: saved.receiptSha256 }); return saved;
  };
  return { input, objects, events, addDetail };
}

test('receipt-verified SRP/VIP connects to the real normalizer and retains both timestamps without writes', async t => {
  let requests = 0; t.mock.method(globalThis, 'fetch', async () => { requests++; throw Error('forbidden network'); });
  const f = await fixture([listing(), listing('462337528')]); await f.addDetail('462337527', detail()); f.events.length = 0;
  const result = await normalizeEuropeSavedSourceBatch(f.input);
  assert.equal(result.status, 'normalized'); assert.equal(result.responses.length, 2); assert.equal(result.counts.rawRows, 2);
  assert.equal(result.rows[0].source.listing.receivedAt, listedAt); assert.equal(result.rows[0].source.detail?.receivedAt, detailedAt);
  assert.equal(result.rows[0].sourceObservedAt, detailedAt); assert.equal(result.rows[0].normalization.offer?.updatedAt, detailedAt);
  assert.equal(result.rows[1].sourceObservedAt, listedAt); assert.equal(result.rows[1].normalization.offer?.updatedAt, listedAt);
  assert.equal(result.rows[0].normalization.offer?.productionDate, undefined);
  assert.equal(result.rows[0].normalization.offer?.id, 'adade09528affa2fe80a15e6');
  assert.deepEqual(result.rows[0].normalization.raw, { srp: listing(), vip: detail() });
  assert.equal(f.events.length, 4); assert.ok(f.events.every(value => value.startsWith('read:'))); assert.equal(requests, 0);
  assert.equal(result.sourceCompleteness, false); assert.equal(result.publicationAuthority, false); assert.equal(result.withdrawalAuthority, false);
});

test('all malformed, unknown, old, future-year, unpriced and conflicting technical observations survive', async () => {
  const originals = [null, listing('../private'), listing('462337528', { attr: {} }),
    listing('462337529', { attr: { fr: '2014' } }), listing('462337530', { price: { grossCurrency: 'EUR' } }),
    listing('462337531', { attr: { fr: '2100', cc: '199 cm³', pw: '3000 PS', ft: 'Benzin' } })];
  const f = await fixture(originals), result = await normalizeEuropeSavedSourceBatch(f.input);
  assert.equal(result.counts.rawRows, originals.length); assert.deepEqual(result.rows.map(row => row.normalization.raw.srp), originals);
  assert.deepEqual(result.rows.map(row => row.disposition), ['retained_invalid_row', 'retained_invalid_row', 'retained_unknown_year',
    'retained_outside_year', 'retained_unpriced', 'retained_technical_review']);
  assert.equal(result.rows[4].pricingEligible, true); assert.equal(result.rows[5].pricingEligible, true);
  assert.equal(result.rows[5].normalization.offer?.year, 2100);
  assert.equal(result.rows[4].normalization.offer?.sourcePrice, null);
});

test('all duplicate occurrences stay outside pricing with their differing prices preserved', async () => {
  const original = [listing(), listing('462337528'), listing('462337527', { price: { grossAmount: 1, grossCurrency: 'EUR' } })];
  const f = await fixture(original), result = await normalizeEuropeSavedSourceBatch(f.input);
  assert.deepEqual(result.rows.map(row => row.pricingEligible), [false, true, false]);
  assert.equal(result.counts.duplicateRows, 2); assert.equal(result.rows[0].disposition, 'retained_duplicate_source_id');
  assert.equal(result.rows[2].disposition, 'retained_duplicate_source_id');
  assert.deepEqual(result.rows.map(row => row.normalization.raw.srp), original); assert.equal(result.crossPageDuplicates, 'not_checked');
});

test('refusal, invalid JSON and invalid pagination never become a prepared empty batch', async () => {
  for (const options of [{ status: 403, bytes: Buffer.from('<html>refused</html>') }, { bytes: Buffer.from('{unfinished') }, { total: 0 }]) {
    const f = await fixture([listing()], options);
    const result = await prepareEuropeSavedSourceBatch({ ...f.input,
      pricingContext: { directory: '/not-opened', runtimeRoot: '/not-opened', expectedReceiptSha256: '0'.repeat(64) } });
    assert.equal(result.status, 'source_response_unusable'); assert.equal(result.pricing, null);
    assert.ok(result.rows.every(row => !row.pricingEligible)); assert.equal(result.publicationAuthority, false);
    if (options.total === 0) { assert.equal(result.rows.length, 1); assert.deepEqual(result.rows[0].normalization.raw.srp, listing()); }
  }
  const empty = await normalizeEuropeSavedSourceBatch((await fixture([])).input);
  assert.equal(empty.status, 'empty_response'); assert.equal(empty.responses[0].status, 'ready'); assert.equal(empty.rows.length, 0);
});

test('failed and mismatched pinned VIP responses cannot silently fall back to a successful SRP-only price', async () => {
  for (const [status, ad, bytes, expected] of [
    [403, detail(), Buffer.from('refused'), 'http_refused'],
    [200, detail(), Buffer.from('{'), 'invalid_json'],
    [200, detail('999'), undefined, 'vip_identity_mismatch'],
  ] as const) {
    const f = await fixture(); await f.addDetail('462337527', ad, detailedAt, status, bytes);
    const result = await normalizeEuropeSavedSourceBatch(f.input), row = result.rows[0];
    assert.equal(row.disposition, 'retained_detail_response'); assert.equal(row.pricingEligible, false);
    assert.equal(row.source.detail?.status, expected);
    if (expected === 'vip_identity_mismatch') {
      assert.equal(row.normalization.disposition, 'retained_detail_conflict');
      assert.deepEqual(row.normalization.raw.vip, detail('999'));
    }
  }
});

test('raw, receipt and run identity tampering fails before normalization can supply offers', async () => {
  const f = await fixture();
  await assert.rejects(normalizeEuropeSavedSourceBatch({ ...f.input,
    page: { pageNumber: 1, expectedReceiptSha256: 'f'.repeat(64) } }), /receipt_missing_or_changed/);
  await assert.rejects(normalizeEuropeSavedSourceBatch({ ...f.input, identity: { runId: '803', attempt: '1' } }), /receipt_missing_or_changed/);
  const key = europeRawSourcePageKey(identity, 'first-registration-2015-plus', 1);
  f.objects.set(key, Buffer.from('{"private":"do-not-disclose"}'));
  await assert.rejects(normalizeEuropeSavedSourceBatch(f.input), error => error instanceof Error
    && error.message === 'europe_saved_source_raw_missing_or_changed');
});

test('detail references are exact, unique and matched to listing IDs, with no unrelated storage read', async () => {
  const f = await fixture(); const pin = { sourceOfferId: '999', expectedReceiptSha256: 'f'.repeat(64) };
  f.events.length = 0;
  await assert.rejects(normalizeEuropeSavedSourceBatch({ ...f.input, details: [pin] }), /unmatched_detail_pin/);
  assert.equal(f.events.length, 2); f.events.length = 0;
  await assert.rejects(normalizeEuropeSavedSourceBatch({ ...f.input, details: [pin, pin] }), /duplicate_detail_pin/);
  assert.equal(f.events.length, 0);
  await assert.rejects(normalizeEuropeSavedSourceBatch({ ...f.input,
    details: [{ sourceOfferId: '../private', expectedReceiptSha256: 'f'.repeat(64) }] }), /source_offer_id/);
  assert.equal(f.events.length, 0);
});

test('a saved older detail keeps its own date and cannot refresh the newer listing observation', async () => {
  const f = await fixture(); const old = '2026-11-21T10:00:00.000Z'; await f.addDetail('462337527', detail(), old);
  const result = await normalizeEuropeSavedSourceBatch(f.input), row = result.rows[0];
  assert.equal(row.sourceObservedAt, listedAt); assert.equal(row.source.detail?.receivedAt, old);
  assert.ok(row.issues.includes('detail_predates_listing')); assert.equal(row.normalization.offer?.updatedAt, listedAt);
});

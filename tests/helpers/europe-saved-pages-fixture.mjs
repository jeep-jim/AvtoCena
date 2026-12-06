// Explicit synthetic mobile adapter responses, never supplier observations.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { retainEuropeSourceResponse } from '../../scripts/catalog-next/europe-saved-source.mjs';
import { buildEuropeSearchRequest, buildEuropeDetailRequest } from '../../scripts/catalog-next/europe-source-request.mjs';

export const europePagesPolicy = JSON.parse(fs.readFileSync(new URL('../../.github/operations/catalog-next/europe-source-policy.json', import.meta.url), 'utf8'));
export const europePageListedAt = '2026-11-22T10:00:00.000Z';
export const europePageDetailedAt = '2026-11-22T10:05:00.000Z';
export const europePageListing = (id = '91001', extra = {}) => ({ id, make: 'Volkswagen', model: 'Golf', title: 'Volkswagen Golf TSI', vc: 'Car',
  price: { grossAmount: 10000, grossCurrency: 'EUR' },
  attr: { fr: '01/2022', cc: '1498 cm³', pw: '110 kW (150 PS)', ft: 'Benzin', tr: 'Automatik', c: 'Limousine' }, ...extra });
export const europePageDetail = (id = '91001', extra = {}) => ({ id, makeKey: 'Volkswagen', modelKey: 'Golf', title: 'Volkswagen Golf TSI',
  price: { grossAmount: 10000 }, attributes: [{ tag: 'firstRegistration', value: '01/2022' },
    { tag: 'cubicCapacity', value: '1498 cm³' }, { tag: 'power', value: '110 kW (150 PS)' }, { tag: 'fuel', value: 'Benzin' }], ...extra });

export async function savedEuropePagesFixture(specifications = [{ pageNumber: 1, rows: [europePageListing()] }]) {
  const identity = { runId: '804', attempt: '1' }, objects = new Map(), events = [], receipts = new Map();
  const policy = structuredClone(europePagesPolicy);
  const storage = {
    async read(key) { events.push({ operation: 'read', key }); return objects.has(key) ? Buffer.from(objects.get(key)) : null; },
    async create(key, bytes) { events.push({ operation: 'create', key }); assert.equal(objects.has(key), false); objects.set(key, Buffer.from(bytes)); },
  };
  const save = (request, payload, at, { status = 200, bytes, contentType = 'application/json' } = {}) => retainEuropeSourceResponse({
    identity, policy, request, storage, assertAuthority: async () => {},
    response: { status, contentType, bytes: bytes ?? Buffer.from(JSON.stringify(payload)), receivedAt: at },
    now: () => new Date(Date.parse(at) + 1000).toISOString(),
  });
  const total = specifications.reduce((sum, page) => sum + page.rows.length, 0);
  const pageCount = total ? Math.max(...specifications.map(page => page.pageNumber)) : 0;
  const pages = [];
  for (const specification of specifications) {
    const { pageNumber, rows, at = europePageListedAt, ...options } = specification;
    const receipt = await save(buildEuropeSearchRequest({ policy, pageNumber }),
      { searchResults: { items: rows, numResultsTotal: options.total ?? total, numPages: options.pageCount ?? pageCount } }, at, options);
    pages.push({ pageNumber, expectedReceiptSha256: receipt.receiptSha256, details: [] }); receipts.set(pageNumber, receipt);
  }
  const input = { identity, policy, storage: { read: storage.read }, pages };
  const addDetail = async (pageNumber, sourceOfferId, ad = europePageDetail(sourceOfferId), at = europePageDetailedAt, options = {}) => {
    const receipt = await save(buildEuropeDetailRequest({ sourceOfferId }), { ad }, at, options);
    pages.find(page => page.pageNumber === pageNumber).details.push({ sourceOfferId, expectedReceiptSha256: receipt.receiptSha256 });
    return receipt;
  };
  return { input, objects, events, receipts, addDetail };
}

export async function consumeEuropePages(iterator) {
  const pages = [];
  for (;;) { const step = await iterator.next(); if (step.done) return { pages, terminal: step.value }; pages.push(step.value); }
}

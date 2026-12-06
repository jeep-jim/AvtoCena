import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEuropeSavedSourcePages, prepareEuropeSavedSourcePages } from '../scripts/catalog-next/europe-prepare-saved-pages';
import { normalizeEuropeSavedSourceBatch } from '../scripts/catalog-next/europe-prepare-saved-batch';
import { europeRawSourcePageKey } from '../scripts/catalog-next/europe-source-contract.mjs';
import { savedEuropePagesFixture as fixture, consumeEuropePages as consume, europePageListing as listing,
  europePageDetail as detail, europePageListedAt as listedAt, europePageDetailedAt as detailedAt } from './helpers/europe-saved-pages-fixture.mjs';

const unopenedContext = { directory: '/not-opened', runtimeRoot: '/not-opened', expectedReceiptSha256: '0'.repeat(64) };
const rawKey = (input: any, pageNumber: number) => europeRawSourcePageKey(input.identity, 'first-registration-2015-plus', pageNumber);

test('cross-page identical and conflicting duplicates retain every occurrence and never select a winner', async t => {
  let network = 0; t.mock.method(globalThis, 'fetch', async () => { network++; throw Error('forbidden network'); });
  const a = listing('91001'), b = listing('91002');
  const originals = [[a, b, listing('91003')], [a, listing('91002', { price: { grossAmount: 1, grossCurrency: 'EUR' } }), listing('91004')]];
  const f = await fixture(originals.map((rows, index) => ({ pageNumber: index + 1, rows })));
  await f.addDetail(1, '91001', detail('91001')); f.input.pages[1].details.push({ ...f.input.pages[0].details[0] });
  const before = [...f.objects.entries()].map(([key, bytes]: [string, Buffer]) => [key, Buffer.from(bytes)]);
  f.events.length = 0;
  const result = await consume(normalizeEuropeSavedSourcePages(f.input));
  assert.deepEqual(result.pages.map((page: any) => page.rows.map((row: any) => row.normalization.raw.srp)), originals);
  assert.deepEqual(result.pages.map((page: any) => page.rows.map((row: any) => row.pricingEligible)), [[false, false, true], [false, false, true]]);
  assert.deepEqual(result.pages.flatMap((page: any) => page.rows.map((row: any) => [row.pageNumber, row.index])), [[1,0],[1,1],[1,2],[2,0],[2,1],[2,2]]);
  for (const page of result.pages) {
    assert.equal(page.counts.rawRows, 3); assert.equal(page.counts.duplicateRows, 2);
    for (const row of page.rows.slice(0, 2)) { assert.equal(row.disposition, 'retained_duplicate_source_id'); assert(row.issues.includes('duplicate_source_id_in_supplied_pages')); }
    assert.equal(page.rows[0].source.listing.receivedAt, listedAt); assert.equal(page.rows[0].source.detail.receivedAt, detailedAt);
    assert.equal(page.rows[0].sourceObservedAt, detailedAt); assert.equal(page.rows[0].normalization.offer.updatedAt, detailedAt);
    assert.equal(page.sourceSet.replayComplete, false); assert.equal(page.crossPageDuplicates, 'checked_in_supplied_pages');
    for (const field of ['sourceCompleteness', 'publicationAuthority', 'withdrawalAuthority']) assert.equal(page[field], false);
  }
  assert.equal(result.terminal.replayComplete, true); assert.equal(result.terminal.replayedPages, 2);
  assert.equal(result.terminal.duplicateSourceIds, 2); assert.equal(result.terminal.duplicateRows, 4);
  assert.equal(result.terminal.crossPageDuplicateSourceIds, 2); assert.equal(result.terminal.latestResponseObservedAt, detailedAt);
  assert.equal(result.terminal.sourceCompleteness, false); assert.equal(result.terminal.publicationAuthority, false);
  assert.deepEqual([...f.objects.entries()], before); assert(f.events.every((event: any) => event.operation === 'read')); assert.equal(network, 0);
});

test('all raw IDs participate, including unknown years and missing prices; within-page duplicate policy is unchanged', async () => {
  const originals = [[listing('91001'), listing('91002'), listing('91002'), listing('91003', { attr: { fr: '2014' } })],
    [listing('91001', { attr: {} }), listing('91004', { price: { grossCurrency: 'EUR' } }), null, listing('../invalid')]];
  const f = await fixture(originals.map((rows, index) => ({ pageNumber: index + 1, rows })));
  const { pages, terminal } = await consume(normalizeEuropeSavedSourcePages(f.input));
  assert.deepEqual(pages.map((page: any) => page.rows.map((row: any) => row.normalization.raw.srp)), originals);
  assert.deepEqual(pages.map((page: any) => page.rows.map((row: any) => row.pricingEligible)), [[false, false, false, false], [false, true, false, false]]);
  assert.equal(pages[1].rows[0].normalization.disposition, 'retained_unknown_year');
  assert.equal(pages[1].rows[1].normalization.offer.sourcePrice, null); assert.equal(pages[1].rows[1].disposition, 'retained_unpriced');
  assert.equal(pages[1].rows[2].sourceOfferId, null); assert.equal(pages[1].rows[3].sourceOfferId, null);
  assert(pages[0].rows[1].issues.includes('duplicate_source_id_in_batch'));
  assert.equal(pages[0].rows[1].issues.includes('duplicate_source_id_in_supplied_pages'), false);
  assert.equal(terminal.rawRows, 8); assert.equal(terminal.duplicateSourceIds, 2); assert.equal(terminal.crossPageDuplicateSourceIds, 1);
});

test('sparse, out-of-order page pins and exact long IDs are not turned into collector coverage', async () => {
  const f = await fixture([{ pageNumber: 4001, rows: [listing('9007199254740993')] }, { pageNumber: 1, rows: [listing('9007199254740995')] }]);
  const result = await consume(normalizeEuropeSavedSourcePages(f.input));
  assert.deepEqual(result.pages.map((page: any) => page.pageNumber), [4001, 1]);
  assert.deepEqual(result.pages.map((page: any) => page.rows[0].sourceOfferId), ['9007199254740993', '9007199254740995']);
  assert.equal(result.terminal.suppliedPages, 2); assert.equal(result.terminal.uniqueSourceIds, 2);
  assert.equal(result.terminal.duplicateSourceIds, 0); assert.equal(result.terminal.scope, 'explicit_saved_page_pins');
  assert.equal(result.terminal.sourceCompleteness, false); assert.equal(result.terminal.withdrawalAuthority, false);
});

test('a later missing/corrupted SRP or VIP fails preflight before the first yield or pricing context', async () => {
  for (const kind of ['receipt', 'raw', 'vip']) {
    const f = await fixture([{ pageNumber: 1, rows: [listing('91001')] }, { pageNumber: 2, rows: [listing('91002')] }]);
    if (kind === 'receipt') f.input.pages[1].expectedReceiptSha256 = 'f'.repeat(64);
    if (kind === 'raw') f.objects.delete(rawKey(f.input, 2));
    if (kind === 'vip') { await f.addDetail(2, '91002'); f.input.pages[1].details[0].expectedReceiptSha256 = 'f'.repeat(64); }
    const iterator = prepareEuropeSavedSourcePages({ ...f.input, pricingContext: unopenedContext });
    await assert.rejects(iterator.next(), /europe_saved_source_(?:receipt|raw)_missing_or_changed/);
    assert.deepEqual(await iterator.next(), { value: undefined, done: true });
  }
});

test('a later refusal, malformed page or refused VIP blocks every worker and never reports empty', async () => {
  for (const kind of ['refusal', 'malformed', 'vip']) {
    const f = await fixture([{ pageNumber: 1, rows: [listing('91001')] }, { pageNumber: 2, rows: [listing('91002')],
      ...(kind === 'refusal' ? { status: 403, bytes: Buffer.from('refused') } : kind === 'malformed' ? { bytes: Buffer.from('{') } : {}) }]);
    if (kind === 'vip') await f.addDetail(2, '91002', detail('91002'), detailedAt, { status: 403 });
    const result = await consume(prepareEuropeSavedSourcePages({ ...f.input, pricingContext: unopenedContext }));
    assert.equal(result.pages[0].rows.length, 1, 'the earlier valid observation is retained');
    for (const page of result.pages) {
      assert.equal(page.status, 'source_set_unusable'); assert.equal(page.pricing, null);
      assert.equal(page.sourceSet.usable, false); assert(page.rows.every((row: any) => !row.pricingEligible));
    }
    assert.equal(result.terminal.workerInvocations, 0); assert.equal(result.terminal.workerRows, 0);
    assert.equal(result.terminal.sourceCompleteness, false);
  }
});

test('a receipt changed after preflight aborts replay without a successful terminal record', async () => {
  const f = await fixture([{ pageNumber: 1, rows: [listing('91001')] }, { pageNumber: 2, rows: [listing('91002')] }]);
  const iterator = normalizeEuropeSavedSourcePages(f.input), first = await iterator.next();
  assert.equal(first.done, false); assert.equal(first.value.sourceSet.replayComplete, false);
  const receiptKey = f.receipts.get(2).receiptKey; assert.equal(typeof receiptKey, 'string');
  f.objects.set(receiptKey, Buffer.from('{"not":"the pinned receipt"}'));
  await assert.rejects(iterator.next(), /europe_saved_source_receipt_missing_or_changed/);
  assert.deepEqual(await iterator.next(), { value: undefined, done: true });
});

test('caller pin mutation cannot replace or extend the captured set, and cancellation has no completion', async () => {
  const f = await fixture([{ pageNumber: 1, rows: [listing('91001')] }, { pageNumber: 2, rows: [listing('91002')] }]);
  const iterator = normalizeEuropeSavedSourcePages(f.input), first = await iterator.next();
  assert.equal(first.done, false);
  assert.equal(first.value.sourceSet.suppliedPages, 2);
  f.input.pages[1].expectedReceiptSha256 = 'f'.repeat(64); f.input.pages.push({ pageNumber: 3, expectedReceiptSha256: 'f'.repeat(64), details: [] });
  const rest = await consume(iterator); assert.equal(rest.pages.length, 1); assert.equal(rest.pages[0].pageNumber, 2);
  assert.equal(rest.terminal.suppliedPages, 2); assert.equal(rest.terminal.replayedPages, 2);
  const other = await fixture(), cancelled = normalizeEuropeSavedSourcePages(other.input);
  const partial = await cancelled.next(); assert.equal(partial.done, false); assert.equal(partial.value.sourceSet.replayComplete, false);
  assert.deepEqual(await cancelled.return(undefined as never), { value: undefined, done: true });
});

test('empty or duplicate page inputs and wrong owner policy fail before any source read', async () => {
  const f = await fixture();
  for (const input of [{ ...f.input, pages: [] }, { ...f.input, pages: [f.input.pages[0], f.input.pages[0]] },
    { ...f.input, pages: [null] }, { ...f.input, policy: { ...f.input.policy, sourceId: 'autoscout' } },
    { ...f.input, policy: { ...f.input.policy, scope: { ...f.input.policy.scope, years: { mode: 'range', min: 2020, max: null } } } }]) {
    f.events.length = 0;
    await assert.rejects(normalizeEuropeSavedSourcePages(input as any).next(), /europe_(?:saved_pages_|policy_)/);
    assert.equal(f.events.length, 0);
  }
});

test('a valid empty receipt is explicit; the original single-page API retains its old rows and scope', async () => {
  const empty = await fixture([{ pageNumber: 1, rows: [] }]), result = await consume(normalizeEuropeSavedSourcePages(empty.input));
  assert.equal(result.pages[0].status, 'empty_response'); assert.equal(result.terminal.rawRows, 0);
  assert.equal(result.terminal.usable, true); assert.equal(result.terminal.sourceCompleteness, false);
  const f = await fixture([{ pageNumber: 1, rows: [listing('91001'), listing('91002'), listing('91002')] }]);
  await f.addDetail(1, '91001');
  const { pageNumber, expectedReceiptSha256, details } = f.input.pages[0];
  const legacy = await normalizeEuropeSavedSourceBatch({ ...f.input, page: { pageNumber, expectedReceiptSha256 }, details });
  const single = (await consume(normalizeEuropeSavedSourcePages(f.input))).pages[0];
  assert.deepEqual(single.rows.map(({ pageNumber: _page, ...row }: any) => row), legacy.rows);
  assert.deepEqual(single.responses, legacy.responses); assert.deepEqual(single.counts, legacy.counts);
  assert.equal(legacy.crossPageDuplicates, 'not_checked'); assert.equal(single.crossPageDuplicates, 'checked_in_supplied_pages');
});

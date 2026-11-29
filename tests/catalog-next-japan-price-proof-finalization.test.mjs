import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {sourcePriceOrderReport} from './helpers/japan-source-price-order-report-fixture.mjs';
import {japanSourcePriceOrderAcceptancePassed} from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {verifyJapanCrossoverAppend} from '../scripts/catalog-next/japan-crossover-browser.mjs';
import {finalizeJapanSourcePriceProof, validateJapanBrowserFinalProofs,
  observeJapanSourcePriceReadiness, japanSourcePriceContinuation}
  from '../scripts/catalog-next/japan-source-price-order-browser.mjs';

const NOW = Date.parse('2026-11-29T21:38:13.780Z');
const TTL = 30 * 60_000, iso = value => new Date(value).toISOString();
const hash = value => createHash('sha256').update(value).digest('hex');
const gates = ['japanUiPassed', 'japanSourceCountPassed', 'japanA4Power160ContinuationPassed',
  'japanSourcePriceOrderPassed', 'japanPriceSortPassed', 'japanCountDisplayPassed', 'japanCrossoverPower160Passed'];

function reportAt(now = NOW) {
  const report = sourcePriceOrderReport(iso(now));
  Object.assign(report, {passed: false, japanUiPassed: true,
    japanCrossoverPower160Required: true, japanCrossoverPower160Passed: true});
  const rows = Array.from({length: 48}, (_, index) => ({id: 'ajes-stats-fixture-' + index,
    bodyType: 'suv', powerHp: index < 30 ? 150 : null}));
  const items = rows.slice(24).map(row => ({...row, market: 'japan',
    ...(row.powerHp === null ? {japanPowerUnknown: true} : {})}));
  const page = {observedAt: iso(now - 1000), sourcePages: 1, receiptsSha256: hash('receipts'),
    sourceReceiptsFresh: true, shown: 24};
  const cursor = 'j2.k.2.0.2.' + hash('query') + '.' + hash('epoch') + '.-';
  report.checks.crossoverPower160 = {contract: 'japan-crossover-power160-browser-v1',
    city: 'Новокузнецк', bodyType: 'suv', powerTo: 160, documentStatus: 200,
    ...verifyJapanCrossoverAppend({before: rows.slice(0, 24), items, after: rows}),
    firstPage: {...page, kind: 'rendered-ssr', page: 1, afterSha256: hash(''), ssrBindingMatched: true},
    nextPage: {...page, kind: 'append-api', status: 200, stale: false, partial: false, interrupted: false, total: null},
    cursor, continuationCursor: cursor, sameFilter: true, cityPreserved: true,
    bodyControlPreserved: true, powerControlPreserved: true, followedEmittedCursor: true,
    explicitApiReads: 0, ordinaryAppendRequests: 1, liveExhaustiveScan: false, pageErrors: 0, alerts: 0};
  return report;
}

function countDate(report, observedAt) {
  for (const value of report.checks.priceSort.counts) {
    value.summary.observedAt = observedAt;
    value.summary.sourceCountProof.sourceObservedAt = observedAt;
    value.ui.observedAt = observedAt;
  }
  for (const check of report.checks.priceSort.checks) {
    check.initialCount.observedAt = observedAt;
    check.finalCount.observedAt = observedAt;
  }
}

function replacePriceProof(report, now) {
  report.checks.priceSort = sourcePriceOrderReport(iso(now)).checks.priceSort;
  report.japanSourcePriceOrderPassed = true;
}

test('fresh proofs incur no extra reads and browser shutdown does not advance their common validation time', async () => {
  const report = reportAt(); let clock = NOW, reads = 0;
  const before = structuredClone(report.checks.priceSort);
  assert.equal(await finalizeJapanSourcePriceProof({report, requiredGates: gates, now: () => clock,
    rerun: async () => { reads++; }, health: async () => { reads++; }}), true);
  assert.equal(reads, 0); assert.equal(report.checkedAt, iso(NOW));
  assert.equal(report.checks.priceSortFreshnessRecheck, undefined);
  assert.deepEqual(report.checks.priceSort, before);
  clock += TTL;
  assert.equal(validateJapanBrowserFinalProofs(report, gates), true);
  assert.equal(report.checkedAt, iso(NOW), 'closing the browser is not a new observation');
  assert(Object.values(report.checks.finalProofValidation.proofs).every(value => value === true));
  report.japanUiPassed = false;
  assert.equal(validateJapanBrowserFinalProofs(report, gates), false, 'a late close-time gate failure still revokes success');
  assert.equal(report.checkedAt, iso(NOW));
});

test('the observed 30 minute plus 10.679 second race triggers one complete bound proof rerun', async () => {
  const report = reportAt(); countDate(report, '2026-11-29T21:08:03.101Z');
  const prior = report.checks.priceSort, priorCopy = structuredClone(prior);
  assert.equal(japanSourcePriceOrderAcceptancePassed(report), false, 'unchanged strict validator rejects expired proof');
  const calls = []; let clock = NOW;
  const result = await finalizeJapanSourcePriceProof({report, requiredGates: gates, now: () => clock,
    rerun: async () => { calls.push('ordinary-price-journey'); clock += 1000; replacePriceProof(report, clock); },
    health: async () => { calls.push('health'); clock += 2000; }});
  assert.equal(result, true); assert.deepEqual(calls, ['ordinary-price-journey', 'health']);
  assert.equal(report.checkedAt, iso(NOW + 3000));
  assert.equal(japanSourcePriceOrderAcceptancePassed(report), true);
  assert.deepEqual(prior, priorCopy, 'historical summaries and DOM observations are never rewritten');
  const recheck = report.checks.priceSortFreshnessRecheck;
  assert.equal(recheck.attempts, 1); assert.equal(recheck.status, 'completed');
  assert.equal(recheck.reason, 'count_proof_expired_before_final_validation');
  assert.equal(recheck.priorProofSha256, hash(JSON.stringify(priorCopy)));
  assert.deepEqual(recheck.expiredCounts.map(value => value.ageMs), [TTL + 10679, TTL + 10679]);
  assert.equal(recheck.finishedAt, report.checkedAt);
  assert.equal(recheck.explicitCountReadLimit, 2); assert.equal(recheck.ordinaryAppendRequestLimit, 2);
  assert.equal(report.checks.priceSort.explicitApiReads, 2);
  assert.equal(report.checks.priceSort.ordinaryAppendRequests, 2);
});

test('freshness recovery does not run after SUV failure or another failed required gate', async () => {
  for (const flag of ['japanCrossoverPower160Passed', 'japanUiPassed']) {
    const report = reportAt(); countDate(report, iso(NOW - TTL)); report[flag] = false;
    let calls = 0;
    assert.equal(await finalizeJapanSourcePriceProof({report, requiredGates: gates, now: () => NOW,
      rerun: async () => { calls++; }, health: async () => { calls++; }}), false);
    assert.equal(calls, 0); assert.equal(report.checks.priceSortFreshnessRecheck, undefined);
    assert.equal(report.japanSourcePriceOrderPassed, false);
    assert.equal(report[flag], false);
  }
});

test('an already failed browser report is never rescued by a count-only symptom', async () => {
  const report = reportAt(); countDate(report, iso(NOW - TTL));
  report.error = {stage: 'stability_crossover_power160', code: 'japan_browser_check_failed'};
  let calls = 0;
  assert.equal(await finalizeJapanSourcePriceProof({report, requiredGates: gates, now: () => NOW,
    rerun: async () => { calls++; }, health: async () => { calls++; }}), false);
  assert.equal(calls, 0);
});

test('malformed, future and explicitly stale count proofs do not grant a freshness retry', async () => {
  for (const change of [
    report => { report.checks.priceSort.counts[0].summary.observedAt = 'invalid'; },
    report => { countDate(report, iso(NOW + 1)); },
    report => { report.checks.priceSort.counts[0].summary.stale = true; },
  ]) {
    const report = reportAt(); countDate(report, iso(NOW - TTL)); change(report); let calls = 0;
    assert.equal(await finalizeJapanSourcePriceProof({report, requiredGates: gates, now: () => NOW,
      rerun: async () => { calls++; }, health: async () => { calls++; }}), false);
    assert.equal(calls, 0); assert.equal(report.checks.priceSortFreshnessRecheck, undefined);
  }
});

test('a different expired final proof blocks recovery without widening the source journey', async () => {
  const report = reportAt(); countDate(report, iso(NOW - TTL));
  report.checks.sourceCount.summary.observedAt = iso(NOW - TTL);
  report.checks.sourceCount.summary.sourceCountProof.sourceObservedAt = iso(NOW - TTL);
  report.checks.sourceCount.ui.observedAt = iso(NOW - TTL);
  let calls = 0;
  assert.equal(await finalizeJapanSourcePriceProof({report, requiredGates: gates, now: () => NOW,
    rerun: async () => { calls++; }, health: async () => { calls++; }}), false);
  assert.equal(calls, 0); assert.equal(report.japanSourceCountPassed, false);
});

test('all other proofs are revalidated at the real post-health time even when price recovery succeeds', async () => {
  const report = reportAt(); countDate(report, iso(NOW - TTL));
  const expiry = iso(NOW - TTL + 500);
  report.checks.crossoverPower160.firstPage.observedAt = expiry;
  report.checks.crossoverPower160.nextPage.observedAt = expiry;
  let clock = NOW, calls = 0;
  assert.equal(await finalizeJapanSourcePriceProof({report, requiredGates: gates, now: () => clock,
    rerun: async () => { calls++; replacePriceProof(report, clock); },
    health: async () => { clock += 501; }}), false);
  assert.equal(calls, 1); assert.equal(report.japanSourcePriceOrderPassed, true);
  assert.equal(report.japanCrossoverPower160Passed, false);
  assert.equal(report.checkedAt, iso(NOW + 501));
});

test('a stale reread fails closed and the same report can never request a second retry', async () => {
  const report = reportAt(); countDate(report, iso(NOW - TTL)); let calls = 0;
  const rerun = async () => { calls++; report.japanSourcePriceOrderPassed = true; };
  const options = {report, requiredGates: gates, now: () => NOW, rerun, health: async () => {}};
  assert.equal(await finalizeJapanSourcePriceProof(options), false);
  assert.equal(await finalizeJapanSourcePriceProof(options), false);
  assert.equal(calls, 1); assert.equal(report.checks.priceSortFreshnessRecheck.attempts, 1);
});

test('a failed ordinary rerun preserves original error, dates and a redacted failed-attempt record', async () => {
  const report = reportAt(); countDate(report, iso(NOW - TTL));
  report.checks.priceSort.privateFixture = 'PRIVATE_NOT_FOR_RECHECK_METADATA';
  const original = structuredClone(report.checks.priceSort), failure = Error('japan_browser_source_price_count_response');
  let clock = NOW, healthCalls = 0;
  await assert.rejects(finalizeJapanSourcePriceProof({report, requiredGates: gates, now: () => clock,
    rerun: async () => { clock += 1000; throw failure; }, health: async () => { healthCalls++; }}), error => error === failure);
  assert.equal(healthCalls, 0); assert.equal(report.passed, false); assert.equal(report.japanSourcePriceOrderPassed, false);
  assert.deepEqual(report.checks.priceSort, original);
  assert.equal(report.checks.priceSortFreshnessRecheck.status, 'failed');
  assert.equal(report.checkedAt, iso(NOW + 1000));
  assert.equal(JSON.stringify(report.checks.priceSortFreshnessRecheck).includes('PRIVATE_'), false);
});

test('expired LIST proof alone does not trigger the narrow COUNT recovery', async () => {
  const report = reportAt(); report.checks.priceSort.checks[0].nextPage.observedAt = iso(NOW - TTL);
  let calls = 0;
  assert.equal(await finalizeJapanSourcePriceProof({report, requiredGates: gates, now: () => NOW,
    rerun: async () => { calls++; }, health: async () => { calls++; }}), false);
  assert.equal(calls, 0);
});

async function cursorDiagnostic(cursor) {
  const more = {getAttribute: () => '/cars/japan?page=2&after=' + cursor};
  const root = {querySelector: () => null, querySelectorAll: selector => selector === 'a.ac-catalog-more[role="button"]' ? [more] : []};
  const document = {querySelector: () => null,
    querySelectorAll: selector => selector === 'main.ac-ajes-catalog' ? [root] : []};
  return observeJapanSourcePriceReadiness({evaluate: (fn, value) => runInNewContext('(' + fn.toString() + ')(value)',
    {value, document, location: {origin: 'https://avtocena.com'}, URL})}, async () => ({status: 'fixture'}));
}

test('readiness diagnostic decodes j3 partition offsets while strict price cursors remain j2', async () => {
  const cursor = 'j3.k.p.7.3.2.' + hash('query') + '.' + hash('epoch') + '.' + hash('membership');
  const result = await cursorDiagnostic(cursor), continuation = result.dom.continuation;
  assert.equal(continuation.cursorVersion, 'j3'); assert.equal(continuation.powerPhase, 'k');
  assert.equal(continuation.sourcePartition, 'p'); assert.equal(continuation.sourcePage, 7);
  assert.equal(continuation.withinPageSkip, 3);
  const tail = await cursorDiagnostic('j3.u.t.8.0.2.' + hash('query') + '.' + hash('epoch') + '.-');
  assert.equal(tail.dom.continuation.sourcePartition, 't'); assert.equal(tail.dom.continuation.sourcePage, 8);
  assert.equal(tail.dom.continuation.withinPageSkip, 0);
  const ordinary = await cursorDiagnostic('j2.k.2.0.2.' + hash('query') + '.' + hash('epoch') + '.-');
  assert.equal(ordinary.dom.continuation.sourcePartition, null); assert.equal(ordinary.dom.continuation.sourcePage, 2);
  assert.throws(() => japanSourcePriceContinuation('/cars?market=japan&city=' + encodeURIComponent('Новокузнецк')
    + '&powerTo=160&sort=totalRub&page=2&after=' + cursor, {sort: 'totalRub'}), /cursor/);
  for (const invalid of [cursor.replace('.p.', '.x.'), cursor.replace('.7.3.', '.7.49.'), cursor.replace('.7.3.2.', '.7.3.3.')]) {
    const value = (await cursorDiagnostic(invalid)).dom.continuation;
    assert.equal(value.sourcePartition, null); assert.equal(value.sourcePage, null); assert.equal(value.withinPageSkip, null);
  }
});

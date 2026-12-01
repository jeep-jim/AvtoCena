import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import * as scope from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {JAPAN_CATALOG_FAILURE_TEST_FILES, JAPAN_SOURCE_SELECTION_RECOVERY_TEST_FILES}
  from '../scripts/catalog-next/check-photo-runtime-tests.mjs';
import {japanCrossoverRequirement, japanCrossoverSelection, verifyJapanCrossoverRows, verifyJapanCrossoverAppend,
  japanCrossoverAcceptancePassed, readJapanCrossoverFirstPage, runJapanCrossoverBrowser,
  observeJapanCrossoverFailure, JAPAN_CROSSOVER_PAGE} from '../scripts/catalog-next/japan-crossover-browser.mjs';
import {readJapanSsrPageEvidence} from '../scripts/catalog-next/japan-browser-acceptance.mjs';
import {checkedJapanPaginationCursor} from '../scripts/catalog-next/japan-browser-acceptance.mjs';
import {checkedJapanSourceCountCursor} from '../scripts/catalog-next/japan-source-count-browser.mjs';
import {checkedJapanCrossoverCursor, japanCrossoverContinuationMatches} from '../scripts/catalog-next/japan-crossover-proof.mjs';
import {sourcePriceOrderReport} from './helpers/japan-source-price-order-report-fixture.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const cursor = 'j2.k.2.0.2.' + hash('crossover') + '.' + hash('epoch') + '.-';
const rows = Array.from({length: 48}, (_, index) => ({id: 'ajes-stats-crossover-' + index, bodyType: 'suv', powerHp: index < 30 ? 150 : null}));
const items = rows.slice(24).map(row => ({id: row.id, market: 'japan', bodyType: 'suv',
  ...(row.powerHp === null ? {japanPowerUnknown: true} : {japanSupplierPower: {offerId: row.id, hp: row.powerHp, unit: 'hp', source: 'ajes_pw'}})}));
const appendHref = '/cars?' + new URLSearchParams({market: 'japan', city: 'Новокузнецк', bodyType: 'suv', powerTo: '160', page: '2', after: cursor});
const partitionCursor = ({phase = 'k', partition = 'p', sourcePage = 2, skip = 0, page = 2,
  query = hash('crossover'), epoch = hash('epoch'), membership = skip ? hash('membership') : '-'} = {}) =>
  `j3.${phase}.${partition}.${sourcePage}.${skip}.${page}.${query}.${epoch}.${membership}`;
function partitionReport(options) {
  const value = report();
  value.checks.crossoverPower160.cursor = value.checks.crossoverPower160.continuationCursor = partitionCursor(options);
  return value;
}
function rejectedPartitionReports() {
  return [
    partitionCursor({partition: 'x'}), partitionCursor().replace('j3.k.p.', 'j3.k.'),
    partitionCursor().replace('j3.', 'j2.'), partitionCursor({sourcePage: 1_000_001}),
    partitionCursor({sourcePage: '02'}), partitionCursor({skip: 25}), partitionCursor({skip: '01'}),
    partitionCursor({page: 3}), partitionCursor({skip: 1, membership: '-'}),
    partitionCursor({skip: 0, membership: hash('membership')}), partitionCursor({epoch: 'A'.repeat(64)}),
    partitionCursor() + '.extra',
  ].map(cursor => { const value = report();
    value.checks.crossoverPower160.cursor = value.checks.crossoverPower160.continuationCursor = cursor; return value; });
}
function report() {
  const value = sourcePriceOrderReport();
  Object.assign(value, {japanCrossoverPower160Required: true, japanCrossoverPower160Passed: true});
  const observedAt = '2026-11-28T11:59:00.000Z';
  const page = {observedAt, sourcePages: 1, receiptsSha256: hash('receipts'), sourceReceiptsFresh: true, shown: 24};
  value.checks.crossoverPower160 = {contract: 'japan-crossover-power160-browser-v1', city: 'Новокузнецк', bodyType: 'suv', powerTo: 160,
    documentStatus: 200, ...verifyJapanCrossoverAppend({before: rows.slice(0, 24), items, after: rows}),
    firstPage: {...page, kind: 'rendered-ssr', page: 1, afterSha256: hash(''), ssrBindingMatched: true},
    nextPage: {...page, kind: 'append-api', status: 200, stale: false, partial: false, interrupted: false, total: null},
    cursor, continuationCursor: cursor, sameFilter: true, cityPreserved: true, bodyControlPreserved: true,
    powerControlPreserved: true, followedEmittedCursor: true, explicitApiReads: 0, ordinaryAppendRequests: 1,
    liveExhaustiveScan: false, pageErrors: 0, alerts: 0};
  return value;
}
function rejected() {
  return [
    value => { delete value.checks.crossoverPower160; },
    value => { value.checks = null; },
    value => { const proof = value.checks.crossoverPower160; proof.cursor = proof.continuationCursor = cursor.replace('.2.0.2.', '.1000001.0.2.'); },
    value => { const proof = value.checks.crossoverPower160; proof.cursor = proof.continuationCursor = cursor.replace('.2.0.2.', '.2.25.2.'); },
    value => { delete value.japanCrossoverPower160Required; },
    value => { value.japanCrossoverPower160Passed = false; },
    value => { value.checks.crossoverPower160.bodyType = 'hatchback'; },
    value => { value.checks.crossoverPower160.city = 'Москва'; },
    value => { value.checks.crossoverPower160.added = 0; },
    value => { value.checks.crossoverPower160.loadedAfter = 24; },
    value => { value.checks.crossoverPower160.duplicateIds = 1; },
    value => { value.checks.crossoverPower160.powerControlPreserved = false; },
    value => { value.checks.crossoverPower160.bodyControlPreserved = false; },
    value => { value.checks.crossoverPower160.oldIdsPreserved = false; },
    value => { value.checks.crossoverPower160.cursor = 'bad'; },
    value => { value.checks.crossoverPower160.nextPage.status = 409; },
    value => { value.checks.crossoverPower160.nextPage.partial = true; },
    value => { value.checks.crossoverPower160.nextPage.interrupted = true; },
    value => { value.checks.crossoverPower160.firstPage.ssrBindingMatched = false; },
    value => { value.checks.crossoverPower160.firstPage.kind = 'independent-api'; },
    value => { value.checks.crossoverPower160.firstPage.observedAt = '2026-11-28T11:00:00.000Z'; },
    value => { value.checks.crossoverPower160.explicitApiReads = 1; },
    value => { value.checks.crossoverPower160.liveExhaustiveScan = true; },
    value => { value.checks.crossoverPower160.powers[0] = 200; },
    value => { const proof = value.checks.crossoverPower160; proof.powers[47] = 150; proof.powersSha256 = hash(JSON.stringify(proof.powers)); },
  ].map(change => { const value = report(); change(value); return value; });
}

test('selection is a distinct exact profile, preserving every existing price, source and A4 gate', () => {
  const plan = {codeScope: scope.JAPAN_STABILITY_CODE_SCOPE, runtimeFiles: [...scope.JAPAN_STABILITY_SOURCE_SELECTION_CODE_PATHS],
    retainedRuntime: scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY};
  for (const name of ['isExactJapanStabilityScope', 'japanObservedTimingRequired', 'japanPowerOrderRequired',
    'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired', 'japanSourceCountRequired',
    'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired', 'japanSourceSelectionRequired'])
    assert.equal(scope[name](plan), true, name);
  assert.equal(scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_CODE_PATHS.length, 24);
  assert.equal(scope.JAPAN_STABILITY_SOURCE_PRICE_CANDIDATE_CODE_PATHS.length, 28);
  assert.equal(scope.JAPAN_STABILITY_SOURCE_SELECTION_CODE_PATHS.length, 41);
  assert.equal(scope.japanSourceSelectionRequired({...plan, runtimeFiles: [...scope.JAPAN_STABILITY_SOURCE_PRICE_CANDIDATE_CODE_PATHS]}), false);
  assert.equal(scope.japanSourceSelectionRequired({...plan, runtimeFiles: [...scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_CODE_PATHS]}), false);
  for (const files of [plan.runtimeFiles.slice(1), [...plan.runtimeFiles, 'apps/web/lib/catalog/china-local-reader.ts'],
    [...plan.runtimeFiles, plan.runtimeFiles[0]]]) assert.equal(scope.isExactJapanStabilityScope({...plan, runtimeFiles: files}), false);
  assert.equal(scope.japanExactCountRequired(plan), false);
  assert(plan.runtimeFiles.every(file => scope.japanStabilityCompatibilityPaths(plan).includes(file)));
});

test('the screenshot selection and emitted continuation reject changed city, filters and arbitrary reads', () => {
  assert.equal(japanCrossoverRequirement('1'), true);
  for (const value of [undefined, '0']) assert.equal(japanCrossoverRequirement(value), false);
  for (const value of [true, null, 1, '']) assert.throws(() => japanCrossoverRequirement(value));
  assert.equal(japanCrossoverSelection(JAPAN_CROSSOVER_PAGE), null);
  assert.equal(japanCrossoverSelection(appendHref, {append: true, expectedCursor: cursor}), cursor);
  for (const href of [appendHref + '&bodyType=suv', appendHref + '&sort=totalRub', appendHref.replace('powerTo=160', 'powerTo=161'),
    appendHref.replace('bodyType=suv', 'bodyType=sedan'), appendHref.replace('page=2', 'page=3'), appendHref + '&countOnly=1',
    'https://supplier.example' + appendHref]) assert.throws(() => japanCrossoverSelection(href, {append: true}));
});

test('observed 24-to-48 rows must preserve body, power, identity, order and unknown lane', () => {
  assert.equal(verifyJapanCrossoverAppend({before: rows.slice(0, 24), items, after: rows}).loadedAfter, 48);
  for (const patch of [{bodyType: 'sedan'}, {powerHp: 161}, {id: rows[0].id}]) {
    const wrong = structuredClone(rows); Object.assign(wrong[24], patch);
    assert.throws(() => verifyJapanCrossoverRows(wrong));
  }
  const restarted = structuredClone(rows); restarted[47].powerHp = 150;
  assert.throws(() => verifyJapanCrossoverRows(restarted));
  const wrong = structuredClone(items); wrong[0].japanSupplierPower.offerId = 'ajes-stats-other';
  assert.throws(() => verifyJapanCrossoverAppend({before: rows.slice(0, 24), items: wrong, after: rows}));
  const swapped = structuredClone(rows); [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
  assert.throws(() => verifyJapanCrossoverAppend({before: rows.slice(0, 24), items, after: swapped}));
});

test('partition cursor belongs only to the exact crossover query and never broadens ordinary j2 gates', () => {
  for (const phase of ['k', 'u']) for (const partition of ['p', 't']) {
    const value = partitionCursor({phase, partition}), href = appendHref.replace(encodeURIComponent(cursor), encodeURIComponent(value));
    const parsed = checkedJapanCrossoverCursor(value);
    assert.equal(parsed.version, 'j3'); assert.equal(parsed.phase, phase); assert.equal(parsed.partition, partition);
    assert.equal(japanCrossoverSelection(href, {append: true, expectedCursor: value}), value);
    assert.equal(japanCrossoverAcceptancePassed(partitionReport({phase, partition})), true);
    assert.throws(() => checkedJapanSourceCountCursor(value));
    assert.throws(() => checkedJapanPaginationCursor(value, 2, {requirePowerOrder: true}));
    for (const invalid of [href + '&sort=totalRub', href.replace('bodyType=suv', 'bodyType=sedan'),
      href.replace('powerTo=160', 'powerTo=161'), href.replace('powerTo=160&', ''), href + '&bodyType=suv'])
      assert.throws(() => japanCrossoverSelection(invalid, {append: true}));
  }
  for (const value of rejectedPartitionReports()) {
    assert.throws(() => checkedJapanCrossoverCursor(value.checks.crossoverPower160.cursor));
    assert.equal(japanCrossoverAcceptancePassed(value), false);
  }
  assert.equal(checkedJapanCrossoverCursor(cursor).version, 'j2');
  assert.equal(checkedJapanCrossoverCursor(partitionCursor({skip: 24})).acceptedSkip, 24);
  const short = partitionReport(); short.checks.crossoverPower160.firstPage.shown = 5;
  assert.equal(japanCrossoverAcceptancePassed(short), false);
});

test('partition continuation binds query and epoch and moves forward through kp, kt, up, ut', () => {
  const lanes = [['k', 'p'], ['k', 't'], ['u', 'p'], ['u', 't']];
  for (let before = 0; before < lanes.length; before++) for (let after = 0; after < lanes.length; after++) {
    const prior = checkedJapanCrossoverCursor(partitionCursor({phase: lanes[before][0], partition: lanes[before][1]}));
    const next = checkedJapanCrossoverCursor(partitionCursor({phase: lanes[after][0], partition: lanes[after][1],
      sourcePage: after === before ? 3 : 1, page: 3}), 3);
    assert.equal(japanCrossoverContinuationMatches(prior, next), after >= before);
  }
  const previous = checkedJapanCrossoverCursor(partitionCursor({skip: 5}));
  for (const options of [{skip: 5}, {skip: 4}, {sourcePage: 1}, {query: hash('different query')}, {epoch: hash('different epoch')}]) {
    const next = checkedJapanCrossoverCursor(partitionCursor({...options, page: 3}), 3);
    assert.equal(japanCrossoverContinuationMatches(previous, next), false);
  }
  assert.equal(japanCrossoverContinuationMatches(previous,
    checkedJapanCrossoverCursor(partitionCursor({skip: 6, page: 3}), 3)), true);
  assert.equal(japanCrossoverContinuationMatches(previous,
    checkedJapanCrossoverCursor(cursor.replace('.2.0.2.', '.3.0.3.'), 3)), false);
});

function crossoverReadinessFixture({shown = 0, malformed = false} = {}) {
  const observedAt = new Date().toISOString(), calls = {dom: 0, receipts: 0, rows: 0, values: 0};
  const timeout = Object.assign(Error('controlled crossover readiness timeout'), {name: 'TimeoutError'});
  const receipts = Array.from({length: 8}, (_, index) => ({version: 1,
    requestId: '12345678-1234-4234-8234-' + String(index + 1).padStart(12, '0'),
    queryHash: hash('crossover-source'), table: 'stats', kind: 'list', page: index + 1, pageSize: 24,
    startedAt: observedAt, finishedAt: observedAt, stage: 'storage', supplierAttempted: false,
    outcome: 'fresh', observedAt}));
  const annotation = JSON.stringify({version: 1, page: 1, afterSha256: hash(''), receipts, omitted: 0,
    ...(malformed ? {private: 'PRIVATE_RECEIPT_DATA'} : {})});
  const cards = rows.slice(0, shown).map(row => ({
    textContent: '150 л.с.',
    getAttribute: name => name === 'data-catalog-body-type' ? 'suv' : name === 'data-japan-power-phase' ? 'known' : null,
    querySelector: () => null,
    querySelectorAll: selector => selector === 'a[href]' ? [{getAttribute: () => '/cars/offer/' + row.id}] : [],
  }));
  const count = {getAttribute: name => name === 'data-japan-loaded-count' ? String(shown) : 'partial'};
  const more = {getAttribute: () => appendHref.replace(encodeURIComponent(cursor),
    encodeURIComponent(cursor.replace('.2.0.2.', '.9.0.2.')))};
  const form = {querySelector: selector => selector.includes('name="sort"') ? null
    : selector.includes('name="bodyType"') ? {value: 'suv'} : {checked: true}};
  const root = {getAttribute: () => annotation,
    querySelector: selector => selector.startsWith('[data-japan-loaded-count') ? count : null,
    querySelectorAll: selector => selector === 'article.ac-catalog-card,article.ac-catalog-list-row' ? cards
      : selector === 'a.ac-catalog-more[role="button"]' ? [more]
      : selector === 'p[role="status"]' && !shown ? [{textContent: 'Показана часть автомобилей. Полный список пока недоступен.'}] : [],
  };
  const document = {querySelectorAll: selector => selector === 'main.ac-ajes-catalog' ? [root] : [],
    querySelector: selector => selector === 'main.ac-ajes-catalog' ? root : form};
  const evaluate = (fn, input) => structuredClone(runInNewContext('(' + fn.toString() + ')(input)',
    {document, location: {origin: 'https://avtocena.com'}, URL, input}));
  const view = {
    evaluate: async (fn, input) => { calls.dom++; return evaluate(fn, input); },
    waitForFunction: async (fn, input, options) => {
      const kind = input.attribute ? 'receipts' : 'rows'; calls[kind]++;
      assert.equal(options.timeout, kind === 'receipts' ? 5000 : 60000);
      const value = evaluate(fn, input); if (!value) throw timeout;
      return {jsonValue: async () => value, dispose: async () => {}};
    },
    locator: selector => { assert.equal(selector, 'main.ac-ajes-catalog'); return {
      locator: selector => { assert.equal(selector, 'article.ac-catalog-card,article.ac-catalog-list-row'); return {
        evaluateAll: async fn => { calls.values++; return evaluate(fn, cards); },
      }; },
    }; },
    goto: async () => assert.fail('readiness diagnostics cannot navigate'),
    request: {get: async () => assert.fail('readiness diagnostics cannot make API requests')},
  };
  return {view, calls, receipts, timeout};
}

test('crossover retains empty scan-limited DOM and eight SSR receipts before and after the unchanged row timeout', async () => {
  const fixture = crossoverReadinessFixture(), progress = {phase: 'navigate'};
  await assert.rejects(readJapanCrossoverFirstPage(fixture.view, {progress, readSsrPageEvidence: readJapanSsrPageEvidence}),
    error => error === fixture.timeout);
  assert.equal(progress.firstPageReadiness.failure.timeout, true);
  for (const observation of [progress.firstPageReadiness.beforeWait, progress.firstPageReadiness.failure.observation]) {
    assert.equal(observation.dom.shown, 0); assert.equal(observation.dom.loadedCount, 0);
    assert.equal(observation.dom.power160Checked, true); assert.equal(observation.dom.incompleteNotice, true);
    assert.equal(observation.dom.continuation.sourcePage, 9);
    assert.equal(observation.dom.continuation.withinPageSkip, 0);
    assert.deepEqual(observation.sourceReadEvidence.receipts, fixture.receipts);
    assert.equal(observation.sourceReadEvidence.bindingMatched, true);
  }
  assert.deepEqual(fixture.calls, {dom: 2, receipts: 2, rows: 1, values: 0});
  assert.equal(progress.phase, 'navigate'); assert.equal(progress.firstPage, undefined);
});

test('crossover readiness still requires all 24 actual SUV rows and never promotes diagnostics to a proof', async () => {
  const fixture = crossoverReadinessFixture({shown: 24}), progress = {phase: 'navigate'};
  assert.deepEqual(await readJapanCrossoverFirstPage(fixture.view,
    {progress, readSsrPageEvidence: readJapanSsrPageEvidence}), rows.slice(0, 24));
  assert.equal(progress.firstPageReadiness.failure, undefined);
  assert.deepEqual(fixture.calls, {dom: 1, receipts: 1, rows: 1, values: 1});
  assert.equal(progress.phase, 'navigate'); assert.equal(progress.firstPage, undefined);
});

function crossoverHydrationJourney() {
  const fixture = crossoverReadinessFixture({shown: 24}), view = fixture.view, priorLocator = view.locator;
  const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => {resolve = yes; reject = no;});
    return {promise, resolve, reject}; };
  const entered = deferred(), hydrated = deferred(), listeners = new Map();
  const calls = {documents: 0, clicks: 0, responses: 0}, stages = [];
  const responseTimeout = Object.assign(Error('PRIVATE_RESPONSE_TIMEOUT'), {name: 'TimeoutError'});
  const marker = {async waitFor(options) {
    assert.deepEqual(options, {state: 'attached', timeout: 30_000});
    entered.resolve(); await hydrated.promise;
  }};
  const form = {async waitFor({state}) { assert.equal(state, 'visible'); }, locator(selector) {
    assert.equal(selector, 'button[aria-label="Расширенные фильтры"]:enabled[aria-busy="false"]'); return marker;
  }};
  const more = {count: async () => 1, getAttribute: async () => appendHref,
    click: async () => { calls.clicks++; }};
  Object.assign(view, {
    on: (event, listener) => { listeners.set(event, listener); },
    off: (event, listener) => { assert.equal(listeners.get(event), listener); listeners.delete(event); },
    setViewportSize: async () => {}, url: () => 'https://avtocena.com' + JAPAN_CROSSOVER_PAGE,
    goto: async url => { assert.equal(url, view.url()); calls.documents++; return {status: () => 200}; },
    waitForResponse: () => { calls.responses++; return Promise.reject(responseTimeout); },
    locator: selector => {
      if (selector.startsWith('form.ac-catalog-filter-panel:visible')) return form;
      const catalog = priorLocator(selector), priorChild = catalog.locator;
      return {...catalog, locator: child => child === 'a.ac-catalog-more[role="button"]' ? more : priorChild(child)};
    },
  });
  const report = {japanCrossoverPower160Required: true, checks: {}};
  const run = () => runJapanCrossoverBrowser({context: {newPage: async () => view}, report,
    capture: async () => assert.fail('an incomplete append cannot pass'), onStage: stage => stages.push(stage), onPage: () => {},
    readSsrPageEvidence: readJapanSsrPageEvidence,
    verifyPage: () => assert.fail('no append response'), verifyFullPage: () => assert.fail('no append response'),
    verifyPowerPage: () => assert.fail('no append response'), verifyVehiclePolicy: () => assert.fail('no append response'),
    pageReadEvidence: () => assert.fail('no append response')});
  return {entered, hydrated, calls, stages, report, run, responseTimeout, listeners};
}

test('SSR crossover rows cannot trigger an append before delayed controls hydrate', async () => {
  const f = crossoverHydrationJourney(); let settled = false;
  const pending = f.run().then(() => {settled = true; return null;}, error => {settled = true; return error;});
  await f.entered.promise;
  const progress = f.report.checks.crossoverPower160Progress;
  assert.equal(progress.firstPageReadiness.beforeWait.dom.shown, 24);
  assert.equal(progress.phase, 'controls_wait'); assert.equal(progress.controlsReady, undefined);
  assert.equal(settled, false); assert.deepEqual(f.calls, {documents: 1, clicks: 0, responses: 0});
  f.hydrated.resolve(); assert.equal(await pending, f.responseTimeout);
  assert.equal(progress.controlsReady, true); assert.equal(progress.controlsReadiness.readyChecks, 1);
  assert.deepEqual(f.calls, {documents: 1, clicks: 1, responses: 1});
  assert.equal(progress.appendClickCompleted, true); assert.equal(progress.appendResponseObserved, false);
  assert.equal(progress.failure.phase, 'append'); assert.equal(progress.failure.timeout, true);
  assert.equal(f.report.japanCrossoverPower160Passed, undefined); assert.equal(f.report.checks.crossoverPower160, undefined);
  assert.equal(f.listeners.has('request'), false); assert.equal(f.listeners.has('requestfailed'), false);
  assert.doesNotMatch(JSON.stringify(f.report), /PRIVATE_/);
});

test('missing hydration fails before click or API wait and preserves the original failure', async () => {
  const f = crossoverHydrationJourney(), timeout = Object.assign(Error('PRIVATE_HYDRATION_TIMEOUT'), {name: 'TimeoutError'});
  const pending = f.run().then(() => null, error => error);
  await f.entered.promise; f.hydrated.reject(timeout);
  assert.equal(await pending, timeout);
  assert.deepEqual(f.calls, {documents: 1, clicks: 0, responses: 0});
  const progress = f.report.checks.crossoverPower160Progress;
  assert.equal(progress.controlsReady, undefined); assert.equal(progress.failure.phase, 'controls_wait');
  assert.equal(progress.failure.timeout, true); assert.equal(progress.firstPageReadiness.beforeWait.dom.shown, 24);
  assert.equal(f.report.japanCrossoverPower160Passed, undefined);
  assert.doesNotMatch(JSON.stringify(f.report), /PRIVATE_/);
});

test('append failure observation distinguishes fallback navigation without leaking query or page contents', async () => {
  const root = {querySelector: () => ({getAttribute: () => '24'}), querySelectorAll: selector =>
    selector === 'article.ac-catalog-card,article.ac-catalog-list-row' ? Array(24).fill({textContent: 'PRIVATE_CARD_TEXT'})
      : selector === 'a.ac-catalog-more[role="button"]' ? [{getAttribute: () => 'false'}] : []};
  const form = {querySelector: () => ({disabled: false, getAttribute: () => 'false'}), getAttribute: () => 'false'};
  const document = {querySelectorAll: () => [root], querySelector: () => form};
  const href = 'https://avtocena.com/cars?page=2&after=PRIVATE_CURSOR&private=PRIVATE_QUERY#PRIVATE_FRAGMENT';
  const observation = await observeJapanCrossoverFailure({evaluate: async (fn, input) => structuredClone(
    runInNewContext('(' + fn.toString() + ')(input)', {document, location: {href}, URL, input}))});
  assert.deepEqual(observation, {status: 'recorded', sameOrigin: true, catalogRoute: true, page: 2, hasAfter: true,
    roots: 1, shown: 24, loadedCount: 24, controlsReady: true, continuationControls: 1, continuationBusy: false, alerts: 0});
  assert.doesNotMatch(JSON.stringify(observation), /PRIVATE_|https?:|after=/);
  assert.deepEqual(await observeJapanCrossoverFailure({evaluate: async () => { throw Error('PRIVATE_DOM_ERROR'); }}),
    {status: 'unavailable'});
});

test('crossover preserves the row error when observations fail and omits malformed private receipt data', async () => {
  const fixture = crossoverReadinessFixture({malformed: true}), progress = {};
  await assert.rejects(readJapanCrossoverFirstPage(fixture.view, {progress, readSsrPageEvidence: readJapanSsrPageEvidence}),
    error => error === fixture.timeout);
  for (const observation of [progress.firstPageReadiness.beforeWait, progress.firstPageReadiness.failure.observation]) {
    assert.equal(observation.sourceReadEvidence.status, 'omitted');
    assert.deepEqual(observation.sourceReadEvidence.receipts, []);
  }
  const broken = crossoverReadinessFixture(), failure = {};
  broken.view.evaluate = async () => { throw Error('PRIVATE_DOM_ERROR'); };
  await assert.rejects(readJapanCrossoverFirstPage(broken.view, {progress: failure,
    readSsrPageEvidence: async () => { throw Error('PRIVATE_RECEIPT_ERROR'); }}), error => error === broken.timeout);
  for (const observation of [failure.firstPageReadiness.beforeWait, failure.firstPageReadiness.failure.observation]) {
    assert.deepEqual(observation.dom, {status: 'unavailable'});
    assert.deepEqual(observation.sourceReadEvidence, {status: 'unavailable'});
  }
  assert.doesNotMatch(JSON.stringify([progress, failure]), /PRIVATE_/);
});

test('complete source selection requires crossover plus all prior source-price proofs', () => {
  assert.equal(scope.japanSourceSelectionAcceptancePassed(report()), true);
  assert.equal(scope.japanSourceSelectionAcceptancePassed(sourcePriceOrderReport()), false);
  for (const value of rejected()) assert.equal(japanCrossoverAcceptancePassed(value), false);
  const value = report(); value.japanSourcePriceOrderPassed = false;
  assert.equal(japanCrossoverAcceptancePassed(value), true);
  assert.equal(scope.japanSourceSelectionAcceptancePassed(value), false);
});

test('Python host requires the same exact successor and independently rejects incomplete crossover evidence', () => {
  const values = [report(), ...['k', 'u'].flatMap(phase => ['p', 't'].map(partition => partitionReport({phase, partition}))),
    partitionReport({skip: 24}), ...rejected(), ...rejectedPartitionReports()], source = `import importlib.util,json,sys\nfrom pathlib import Path\np=Path(sys.argv[1])/'scripts/catalog-next/release-host.py'\ns=importlib.util.spec_from_file_location('host',p)\nm=importlib.util.module_from_spec(s);s.loader.exec_module(m)\nv=json.load(sys.stdin)\nfiles=sorted(m.checked_japan_stability_image_files(v['files'],True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY))\nprint(json.dumps({'files':files,'results':[m.japan_crossover_acceptance_passed(x) for x in v['reports']]}))`;
  const child = spawnSync('python3', ['-c', source, root], {encoding: 'utf8', input: JSON.stringify({files: scope.JAPAN_STABILITY_SOURCE_SELECTION_CODE_PATHS, reports: values})});
  assert.equal(child.status, 0, child.stderr);
  const parsed = JSON.parse(child.stdout);
  assert.deepEqual(parsed.files, [...scope.JAPAN_STABILITY_SOURCE_SELECTION_CODE_PATHS].sort());
  assert.deepEqual(parsed.results, values.map(japanCrossoverAcceptancePassed));
});

test('controller, live producer, host seal and exact-runtime fixture all retain the mandatory crossover gate', () => {
  const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  assert.match(read('scripts/catalog-next/daily-release.mjs'), /CATALOG_JAPAN_CROSSOVER_POWER160_REQUIRED: japanSourceSelectionRequired\(servingPlan\)/);
  assert.match(read('scripts/catalog-next/daily-release.mjs'), /if \(japanSourceSelectionRequired\(servingPlan\)\) need\(japanSourceSelectionAcceptancePassed/);
  assert.match(read('scripts/catalog-next/japan-browser-acceptance.mjs'), /if\(requireCrossoverPower160\)await runJapanCrossoverBrowser/);
  assert.match(read('scripts/catalog-next/release-host.py'), /if runtime_profile in \(JAPAN_STABILITY_SOURCE_SELECTION_CODE_FILES, JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_FILES, JAPAN_STABILITY_CATALOG_FAILURE_CODE_FILES, JAPAN_STABILITY_PIPELINE_FAILURE_CODE_FILES, JAPAN_STABILITY_HTTP_FAILURE_CODE_FILES, JAPAN_STABILITY_STORAGE_READ_RETRY_CODE_FILES, JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_FILES, JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_FILES, JAPAN_STABILITY_BODY_EVIDENCE_CODE_FILES, JAPAN_STABILITY_CATALOG_UI_CODE_FILES, JAPAN_STABILITY_ADMITTED_PRICING_CODE_FILES, PRIVACY_UI_CODE_FILES, JAPAN_UI_PHOTO_CODE_FILES, COOKIE_NOTICE_CODE_FILES, NUMERIC_COUNT_UI_CODE_FILES, STRICT_NUMERIC_COUNT_UI_CODE_FILES, JAPAN_SANCTIONS_UI_CODE_FILES, SELECTION_CITY_SHARING_CODE_FILES\):\n\s+need\(japan_crossover_acceptance_passed/);
  assert.match(read('tests/browser/japan-price-sort.mjs'), /const journey=runJapanCrossoverBrowser/);
  assert.match(read('tests/browser/japan-price-sort.mjs'), /releaseScript\(\);await journey;/);
  assert.match(read('tests/browser/japan-price-sort.mjs'), /need\(japanCrossoverAcceptancePassed\(result\),'crossover_proof'\)/);
});

test('selection recovery preserves the exact historical profile and every live gate in both verifiers', () => {
  const files = scope.JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_PATHS;
  const plan = {codeScope: scope.JAPAN_STABILITY_CODE_SCOPE, runtimeFiles: [...files],
    retainedRuntime: scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY};
  assert.equal(files.length, 44);
  assert.equal(scope.JAPAN_STABILITY_SOURCE_SELECTION_CODE_PATHS.length, 41);
  for (const name of ['isExactJapanStabilityScope', 'japanObservedTimingRequired', 'japanPowerOrderRequired',
    'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired', 'japanSourceCountRequired',
    'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired', 'japanSourceSelectionRequired'])
    assert.equal(scope[name](plan), true, name);
  assert.equal(scope.japanExactCountRequired(plan), false);
  assert(files.every(file => scope.japanStabilityCompatibilityPaths(plan).includes(file)));
  for (const changed of [files.slice(1), [...files, files[0]], [...files, 'apps/web/lib/catalog/china-local-reader.ts']])
    assert.equal(scope.isExactJapanStabilityScope({...plan, runtimeFiles: changed}), false);
  const source = `import importlib.util,json,sys\nfrom pathlib import Path\np=Path(sys.argv[1])/'scripts/catalog-next/release-host.py'\ns=importlib.util.spec_from_file_location('host',p)\nm=importlib.util.module_from_spec(s);s.loader.exec_module(m)\nv=json.load(sys.stdin)\nprint(json.dumps(sorted(m.checked_japan_stability_image_files(v,True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY))))`;
  const child = spawnSync('python3', ['-c', source, root], {encoding: 'utf8', input: JSON.stringify(files)});
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), [...files].sort());
});

test('catalog failure evidence keeps the full selection acceptance and native recovery suite', () => {
  const files = scope.JAPAN_STABILITY_CATALOG_FAILURE_CODE_PATHS;
  const plan = {codeScope: scope.JAPAN_STABILITY_CODE_SCOPE, runtimeFiles: [...files],
    retainedRuntime: scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY};
  assert.equal(files.length, 48);
  assert.equal(scope.JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_PATHS.length, 44);
  assert.equal(scope.JAPAN_STABILITY_SOURCE_SELECTION_CODE_PATHS.length, 41);
  for (const name of ['isExactJapanStabilityScope', 'japanObservedTimingRequired', 'japanPowerOrderRequired',
    'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired', 'japanSourceCountRequired',
    'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired', 'japanSourceSelectionRequired'])
    assert.equal(scope[name](plan), true, name);
  assert.equal(scope.japanExactCountRequired(plan), false);
  for (const changed of [files.slice(1), [...files, files[0]], [...files, 'packages/engine/index.ts']])
    assert.equal(scope.isExactJapanStabilityScope({...plan, runtimeFiles: changed}), false);
  assert(JAPAN_SOURCE_SELECTION_RECOVERY_TEST_FILES.every(file => JAPAN_CATALOG_FAILURE_TEST_FILES.includes(file)));
  assert(JAPAN_CATALOG_FAILURE_TEST_FILES.includes('tests/ajes-read-receipt.test.ts'));
  assert(files.every(file => scope.japanStabilityCompatibilityPaths(plan).includes(file)));
  assert.equal(scope.japanSourceSelectionAcceptancePassed(report()), true);
  for (const failed of rejected()) assert.equal(scope.japanSourceSelectionAcceptancePassed(failed), false);
});

test('pipeline observation preserves historical profiles and every live gate in both verifiers', () => {
  const files = scope.JAPAN_STABILITY_PIPELINE_FAILURE_CODE_PATHS;
  const plan = {codeScope: scope.JAPAN_STABILITY_CODE_SCOPE, runtimeFiles: [...files],
    retainedRuntime: scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY};
  assert.equal(files.length, 49);
  assert.equal(scope.JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_PATHS.length, 44);
  assert.equal(scope.JAPAN_STABILITY_SOURCE_SELECTION_CODE_PATHS.length, 41);
  for (const name of ['isExactJapanStabilityScope', 'japanObservedTimingRequired', 'japanPowerOrderRequired',
    'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired', 'japanSourceCountRequired',
    'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired', 'japanSourceSelectionRequired'])
    assert.equal(scope[name](plan), true, name);
  assert.equal(scope.japanExactCountRequired(plan), false);
  assert(files.every(file => scope.japanStabilityCompatibilityPaths(plan).includes(file)));
  for (const changed of [files.slice(1), [...files, files[0]], [...files, 'apps/web/lib/catalog/china-local-reader.ts']])
    assert.equal(scope.isExactJapanStabilityScope({...plan, runtimeFiles: changed}), false);
  const source = `import importlib.util,json,sys\nfrom pathlib import Path\np=Path(sys.argv[1])/'scripts/catalog-next/release-host.py'\ns=importlib.util.spec_from_file_location('host',p)\nm=importlib.util.module_from_spec(s);s.loader.exec_module(m)\nv=json.load(sys.stdin)\nprint(json.dumps(sorted(m.checked_japan_stability_image_files(v,True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY))))`;
  const child = spawnSync('python3', ['-c', source, root], {encoding: 'utf8', input: JSON.stringify(files)});
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), [...files].sort());
});

test('HTTP failure receipt successor admits only its exact 52 paths and retains all ten Japan gates', () => {
  const files = scope.JAPAN_STABILITY_HTTP_FAILURE_CODE_PATHS;
  assert(Array.isArray(files), 'the HTTP receipt successor must have its own closed profile');
  assert.equal(files.length, 52);
  assert(Object.isFrozen(files));
  const preceding = scope.JAPAN_STABILITY_PIPELINE_FAILURE_CODE_PATHS;
  assert.equal(preceding.length, 49);
  assert(preceding.every(file => files.includes(file)));
  assert.deepEqual(files.filter(file => !preceding.includes(file)), [
    'apps/web/lib/catalog/ajes-read-receipt.ts',
    'apps/web/lib/catalog/ajes-ssr-read-evidence.ts',
    'tests/ajes-ssr-read-evidence.test.ts',
  ]);
  assert.deepEqual(files, [...new Set(files)].sort());
  const plan = {codeScope: scope.JAPAN_STABILITY_CODE_SCOPE, runtimeFiles: [...files],
    retainedRuntime: scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY};
  assert.equal(scope.isExactJapanStabilityScope(plan), true);
  for (const name of ['japanObservedTimingRequired', 'japanPowerOrderRequired', 'japanSourceNamesRequired',
    'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired', 'japanSourceCountRequired',
    'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired', 'japanSourceSelectionRequired'])
    assert.equal(scope[name](plan), true, name);
  assert.equal(scope.japanExactCountRequired(plan), false);
  assert.equal(scope.japanSourceBoundedIncrementalRequired(plan), false);
  assert(files.every(file => scope.japanStabilityCompatibilityPaths(plan).includes(file)));
  assert.equal(scope.japanSourceSelectionAcceptancePassed(report()), true);
  for (const failed of rejected()) assert.equal(scope.japanSourceSelectionAcceptancePassed(failed), false);
  const badFiles = [
    ...files.map(file => files.filter(name => name !== file)),
    [...files, files[0]], [...files, 'packages/engine/index.ts'],
    [...files.slice(1), 'apps/web/lib/catalog/china-local-reader.ts'],
  ];
  for (const runtimeFiles of badFiles)
    assert.equal(scope.isExactJapanStabilityScope({...plan, runtimeFiles}), false);
  for (const patch of [{retainedRuntime: scope.JAPAN_STABILITY_RETAINED_RUNTIME},
    {acceptancePolicy: undefined}, {countAcceptance: undefined},
    {countAcceptance: scope.JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY}])
    assert.equal(scope.isExactJapanStabilityScope({...plan, ...patch}), false);
  const source = `import importlib.util,json,sys
from pathlib import Path
p=Path(sys.argv[1])/'scripts/catalog-next/release-host.py'
s=importlib.util.spec_from_file_location('host',p)
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
v=json.load(sys.stdin)
accepted=m.checked_japan_stability_image_files(v['files'],True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY)
assert accepted==m.JAPAN_STABILITY_HTTP_FAILURE_CODE_FILES
for files in v['badFiles']:
 try: m.checked_japan_stability_image_files(files,True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY)
 except m.ReleaseError: pass
 else: raise AssertionError('non-exact HTTP receipt profile accepted')
print(json.dumps(sorted(accepted)))`;
  const child = spawnSync('python3', ['-B', '-c', source, root], {encoding: 'utf8', input: JSON.stringify({files, badFiles})});
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), [...files].sort());
});

test('storage read retry successor admits only its exact 55 paths and preserves every live gate', () => {
  const files = scope.JAPAN_STABILITY_STORAGE_READ_RETRY_CODE_PATHS;
  assert(Array.isArray(files), 'the scoped storage retry must have its own closed profile');
  const preceding = scope.JAPAN_STABILITY_HTTP_FAILURE_CODE_PATHS;
  assert.equal(preceding.length, 52);
  assert.equal(files.length, 55);
  assert(Object.isFrozen(files));
  assert(preceding.every(file => files.includes(file)));
  assert.deepEqual(files.filter(file => !preceding.includes(file)), [
    'apps/web/lib/catalog/ajes-runtime.ts',
    'apps/web/lib/data.ts',
    'tests/ajes-storage-read-retry.test.ts',
  ]);
  assert.deepEqual(files, [...new Set(files)].sort());
  const plan = {codeScope: scope.JAPAN_STABILITY_CODE_SCOPE, runtimeFiles: [...files],
    retainedRuntime: scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY};
  assert.equal(scope.isExactJapanStabilityScope(plan), true);
  for (const name of ['japanObservedTimingRequired', 'japanPowerOrderRequired', 'japanSourceNamesRequired',
    'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired', 'japanSourceCountRequired',
    'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired', 'japanSourceSelectionRequired'])
    assert.equal(scope[name](plan), true, name);
  assert.equal(scope.japanExactCountRequired(plan), false);
  assert.equal(scope.japanSourceBoundedIncrementalRequired(plan), false);
  assert(files.every(file => scope.japanStabilityCompatibilityPaths(plan).includes(file)));
  assert.equal(scope.japanSourceSelectionAcceptancePassed(report()), true);
  for (const failed of rejected()) assert.equal(scope.japanSourceSelectionAcceptancePassed(failed), false);
  const badFiles = [...files.map(file => files.filter(name => name !== file)),
    [...files, files[0]], [...files, 'packages/engine/index.ts'],
    [...files.slice(1), 'apps/web/lib/catalog/china-local-reader.ts']];
  for (const runtimeFiles of badFiles)
    assert.equal(scope.isExactJapanStabilityScope({...plan, runtimeFiles}), false);
  for (const patch of [{retainedRuntime: scope.JAPAN_STABILITY_RETAINED_RUNTIME},
    {acceptancePolicy: undefined}, {countAcceptance: undefined},
    {countAcceptance: scope.JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY}])
    assert.equal(scope.isExactJapanStabilityScope({...plan, ...patch}), false);
  const source = `import importlib.util,json,sys
from pathlib import Path
p=Path(sys.argv[1])/'scripts/catalog-next/release-host.py'
s=importlib.util.spec_from_file_location('host',p)
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
v=json.load(sys.stdin)
accepted=m.checked_japan_stability_image_files(v['files'],True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY)
assert accepted==m.JAPAN_STABILITY_STORAGE_READ_RETRY_CODE_FILES
for files in v['badFiles']:
 try: m.checked_japan_stability_image_files(files,True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY)
 except m.ReleaseError: pass
 else: raise AssertionError('non-exact storage retry profile accepted')
print(json.dumps(sorted(accepted)))`;
  const child = spawnSync('python3', ['-B', '-c', source, root], {encoding: 'utf8', input: JSON.stringify({files, badFiles})});
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), [...files].sort());
});


test('critical-read recovery has its own exact 53 paths while preserving HTTP52 and every live gate', () => {
  const files = scope.JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_PATHS;
  const preceding = scope.JAPAN_STABILITY_HTTP_FAILURE_CODE_PATHS;
  const added = 'tests/ajes-critical-read-recovery.test.ts';
  assert.equal(files.length, 53);
  assert.equal(preceding.length, 52);
  assert(Object.isFrozen(files));
  assert.deepEqual(files, [...new Set(files)].sort());
  assert.deepEqual(files.filter(file => !preceding.includes(file)), [added]);
  assert.deepEqual(files.filter(file => file !== added), preceding);
  const plan = {codeScope: scope.JAPAN_STABILITY_CODE_SCOPE, runtimeFiles: [...files],
    retainedRuntime: scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY};
  assert.equal(scope.japanStabilityCodePaths(plan), files);
  assert.equal(scope.isExactJapanStabilityScope(plan), true);
  for (const name of ['japanObservedTimingRequired', 'japanPowerOrderRequired', 'japanSourceNamesRequired',
    'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired', 'japanSourceCountRequired',
    'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired', 'japanSourceSelectionRequired'])
    assert.equal(scope[name](plan), true, name);
  assert.equal(scope.japanExactCountRequired(plan), false);
  assert.equal(scope.japanSourceBoundedIncrementalRequired(plan), false);
  assert(files.every(file => scope.japanStabilityCompatibilityPaths(plan).includes(file)));
  assert.equal(scope.japanSourceSelectionAcceptancePassed(report()), true);
  for (const failed of rejected()) assert.equal(scope.japanSourceSelectionAcceptancePassed(failed), false);
  // Removing just the successor test restores the independently valid historical HTTP52 profile.
  const historical = {...plan, runtimeFiles: [...preceding]};
  assert.equal(scope.isExactJapanStabilityScope(historical), true);
  assert.equal(scope.japanStabilityCodePaths(historical), preceding);
  const badFiles = [
    ...files.filter(file => file !== added).map(file => files.filter(name => name !== file)),
    [...files, files[0]], [...files, 'packages/engine/index.ts'],
    [...files, 'apps/web/lib/data.ts'], [...files, 'apps/web/lib/catalog/china-local-reader.ts'],
  ];
  for (const runtimeFiles of badFiles)
    assert.equal(scope.isExactJapanStabilityScope({...plan, runtimeFiles}), false);
  for (const patch of [{retainedRuntime: scope.JAPAN_STABILITY_RETAINED_RUNTIME},
    {acceptancePolicy: undefined}, {countAcceptance: undefined},
    {countAcceptance: scope.JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY}])
    assert.equal(scope.isExactJapanStabilityScope({...plan, ...patch}), false);
  const source = `import importlib.util,json,sys
from pathlib import Path
p=Path(sys.argv[1])/'scripts/catalog-next/release-host.py'
s=importlib.util.spec_from_file_location('host',p)
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
v=json.load(sys.stdin)
accepted=m.checked_japan_stability_image_files(v['files'],True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY)
assert accepted==m.JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_FILES
assert m.checked_japan_stability_image_files(v['preceding'],True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY)==m.JAPAN_STABILITY_HTTP_FAILURE_CODE_FILES
assert accepted in m.JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES
for files in v['badFiles']:
 try: m.checked_japan_stability_image_files(files,True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY)
 except m.ReleaseError: pass
 else: raise AssertionError('non-exact critical-read recovery profile accepted')
print(json.dumps(sorted(accepted)))`;
  const child = spawnSync('python3', ['-B', '-c', source, root], {encoding: 'utf8', input: JSON.stringify({files, preceding, badFiles})});
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), [...files].sort());
});

test('literal-source restoration has exact 58 paths and preserves all preceding acceptance gates', () => {
  const files = scope.JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_PATHS;
  const preceding = scope.JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_PATHS;
  const additions = ['apps/web/lib/catalog/market-selection.ts', 'tests/ajes-filtered-page.test.ts', 'tests/ajes-model-loader.test.ts',
    'tests/japan-literal-source-selection.test.ts', 'tests/model-directory-markets.test.ts'];
  assert.equal(files.length, 58);
  assert.equal(preceding.length, 53);
  assert(Object.isFrozen(files));
  assert.deepEqual(files, [...new Set(files)].sort());
  assert.deepEqual(files.filter(file => !preceding.includes(file)), additions);
  assert.deepEqual(files.filter(file => !additions.includes(file)), preceding);
  const plan = {codeScope: scope.JAPAN_STABILITY_CODE_SCOPE, runtimeFiles: [...files],
    retainedRuntime: scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY};
  assert.equal(scope.japanStabilityCodePaths(plan), files);
  assert.equal(scope.isExactJapanStabilityScope(plan), true);
  for (const name of ['japanObservedTimingRequired', 'japanPowerOrderRequired', 'japanSourceNamesRequired',
    'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired', 'japanSourceCountRequired',
    'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired', 'japanSourceSelectionRequired'])
    assert.equal(scope[name](plan), true, name);
  assert.equal(scope.japanExactCountRequired(plan), false);
  assert.equal(scope.japanSourceBoundedIncrementalRequired(plan), false);
  assert(files.every(file => scope.japanStabilityCompatibilityPaths(plan).includes(file)));
  assert.equal(scope.japanSourceSelectionAcceptancePassed(report()), true);
  for (const failed of rejected()) assert.equal(scope.japanSourceSelectionAcceptancePassed(failed), false);
  assert.equal(scope.japanStabilityCodePaths({...plan, runtimeFiles: [...preceding]}), preceding);
  const badFiles = [
    ...files.map(file => files.filter(name => name !== file)),
    [...files, files[0]], [...files, 'packages/engine/index.ts'],
    [...files, 'apps/web/lib/data.ts'], [...files, 'apps/web/lib/catalog/china-local-reader.ts'],
  ];
  for (const runtimeFiles of badFiles)
    assert.equal(scope.isExactJapanStabilityScope({...plan, runtimeFiles}), false);
  for (const patch of [{retainedRuntime: scope.JAPAN_STABILITY_RETAINED_RUNTIME},
    {acceptancePolicy: undefined}, {countAcceptance: undefined},
    {countAcceptance: scope.JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY}])
    assert.equal(scope.isExactJapanStabilityScope({...plan, ...patch}), false);
  const source = `import importlib.util,json,sys
from pathlib import Path
p=Path(sys.argv[1])/'scripts/catalog-next/release-host.py'
s=importlib.util.spec_from_file_location('host',p)
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
v=json.load(sys.stdin)
accepted=m.checked_japan_stability_image_files(v['files'],True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY)
assert accepted==m.JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_FILES
assert m.checked_japan_stability_image_files(v['preceding'],True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY)==m.JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_FILES
assert accepted in m.JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES
for files in v['badFiles']:
 try: m.checked_japan_stability_image_files(files,True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY)
 except m.ReleaseError: pass
 else: raise AssertionError('non-exact literal-source restoration profile accepted')
print(json.dumps(sorted(accepted)))`;
  const child = spawnSync('python3', ['-B', '-c', source, root], {encoding: 'utf8', input: JSON.stringify({files, preceding, badFiles})});
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), [...files].sort());
});

test('body evidence has exact 62 paths, preserves the 58-path profile and requires every live Japan gate', () => {
  const files = scope.JAPAN_STABILITY_BODY_EVIDENCE_CODE_PATHS;
  const preceding = scope.JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_PATHS;
  const additions = ['apps/web/lib/catalog/ajes-admission.ts', 'apps/web/lib/catalog/japan-body-evidence.ts',
    'apps/web/lib/catalog/pickup-body.ts', 'tests/japan-body-evidence.test.ts'];
  assert.equal(files.length, 62);
  assert.equal(preceding.length, 58);
  assert(Object.isFrozen(files));
  assert.deepEqual(files, [...new Set(files)].sort());
  assert.deepEqual(files.filter(file => !preceding.includes(file)), additions);
  assert.deepEqual(files.filter(file => !additions.includes(file)), preceding);
  const plan = {codeScope: scope.JAPAN_STABILITY_CODE_SCOPE, runtimeFiles: [...files],
    retainedRuntime: scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY};
  assert.equal(scope.japanStabilityCodePaths(plan), files);
  for (const name of ['isExactJapanStabilityScope', 'japanObservedTimingRequired', 'japanPowerOrderRequired',
    'japanSourceNamesRequired', 'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired',
    'japanSourceCountRequired', 'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired',
    'japanSourceSelectionRequired']) assert.equal(scope[name](plan), true, name);
  assert.equal(scope.japanExactCountRequired(plan), false);
  assert.equal(scope.japanSourceBoundedIncrementalRequired(plan), false);
  assert(files.every(file => scope.japanStabilityCompatibilityPaths(plan).includes(file)));
  assert.equal(scope.japanSourceSelectionAcceptancePassed(report()), true);
  for (const failed of rejected()) assert.equal(scope.japanSourceSelectionAcceptancePassed(failed), false);
  assert.equal(scope.japanStabilityCodePaths({...plan, runtimeFiles: [...preceding]}), preceding);
  const badFiles = [
    ...files.map(file => files.filter(name => name !== file)),
    [...files, files[0]], [...files, 'packages/engine/index.ts'],
    [...files, 'apps/web/lib/encyclopedia/calculation-index.ts'], [...files, 'apps/web/lib/data.ts'],
    [...files, 'apps/web/lib/catalog/china-local-reader.ts'],
  ];
  for (const runtimeFiles of badFiles)
    assert.equal(scope.isExactJapanStabilityScope({...plan, runtimeFiles}), false);
  for (const patch of [{retainedRuntime: scope.JAPAN_STABILITY_RETAINED_RUNTIME},
    {acceptancePolicy: undefined}, {countAcceptance: undefined},
    {countAcceptance: scope.JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY}])
    assert.equal(scope.isExactJapanStabilityScope({...plan, ...patch}), false);
  const source = `import importlib.util,json,sys
from pathlib import Path
p=Path(sys.argv[1])/'scripts/catalog-next/release-host.py'
s=importlib.util.spec_from_file_location('host',p)
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
v=json.load(sys.stdin)
accepted=m.checked_japan_stability_image_files(v['files'],True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY)
assert accepted==m.JAPAN_STABILITY_BODY_EVIDENCE_CODE_FILES
assert m.checked_japan_stability_image_files(v['preceding'],True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY)==m.JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_FILES
assert accepted in m.JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES
for files in v['badFiles']:
 try: m.checked_japan_stability_image_files(files,True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY)
 except m.ReleaseError: pass
 else: raise AssertionError('non-exact body evidence profile accepted')
print(json.dumps(sorted(accepted)))`;
  const child = spawnSync('python3', ['-B', '-c', source, root], {encoding: 'utf8', input: JSON.stringify({files, preceding, badFiles})});
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), [...files].sort());
});

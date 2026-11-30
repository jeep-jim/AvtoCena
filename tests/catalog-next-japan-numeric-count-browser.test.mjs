import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {japanNumericCountRequirement, japanNumericLabelOnlyRequirement, verifyJapanSourceCountVisible, readVisibleSourceCount,
  checkedJapanA4Power160ContinuationBrowserFixture, runJapanSourceCountBrowser}
  from '../scripts/catalog-next/japan-source-count-browser.mjs';
import {verifyJapanPriceSortCount, runJapanPriceSortBrowser}
  from '../scripts/catalog-next/japan-price-sort-browser.mjs';
import {validateJapanBrowserFinalProofs}
  from '../scripts/catalog-next/japan-source-price-order-browser.mjs';
import {sourcePriceOrderReport} from './helpers/japan-source-price-order-report-fixture.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const numberText = value => value.toLocaleString('ru-RU');
const now = Date.now(), checkedAt = new Date(now).toISOString();
const gates = ['japanSourceCountPassed', 'japanA4Power160ContinuationPassed', 'japanSourcePriceOrderPassed'];

function numericReport() {
  const report = sourcePriceOrderReport(checkedAt);
  report.japanNumericCountRequired = true;
  const observations = [report.checks.sourceCount.ui,
    ...report.checks.priceSort.counts.map(value => value.ui),
    ...report.checks.priceSort.checks.flatMap(value => [value.initialCount, value.finalCount])];
  for (const value of observations) value.label = numberText(value.sourceTotal);
  return report;
}

function observation(value) {
  return {...value.ui, sourceTotal: String(value.ui.sourceTotal), loadedCount: String(value.ui.loadedCount),
    proofKind: 'japan-source-count', exactCount: null, text: value.ui.label};
}

test('numeric count option is explicit; strings and truthy values cannot activate a new contract', () => {
  for (const value of [undefined, '0']) assert.equal(japanNumericCountRequirement(value), false);
  assert.equal(japanNumericCountRequirement('1'), true);
  for (const value of [true, false, null, 0, 1, 'true', '', '2'])
    assert.throws(() => japanNumericCountRequirement(value), /numeric_count_option/);
});

test('strict numeric-only capability has its own explicit parser and cannot be inferred from old numeric mode', () => {
  for (const value of [undefined, '0']) assert.equal(japanNumericLabelOnlyRequirement(value), false);
  assert.equal(japanNumericLabelOnlyRequirement('1'), true);
  for (const value of [true, false, null, 0, 1, 'true', '', '2'])
    assert.throws(() => japanNumericLabelOnlyRequirement(value), /numeric_label_only_option/);
});

test('strict known badges contain only the aggregate digits across their complete visible text', () => {
  const value = numericReport().checks.priceSort.counts[1], input = observation(value);
  const options = {loaded: 24, total: null, countSummary: value.summary, query: value.query,
    countAcceptance: 'japan-source-count-v1', auctionDatabaseLabel: true, numericCountLabel: true, numericLabelOnly: true};
  assert.equal(verifyJapanPriceSortCount(input, options).sourceCount.sourceTotal, value.summary.total);
  for (const text of ['В базе аукционов: ' + input.label, 'По последним данным: ' + input.label,
    input.label + '\nданные на 30.11.2026', input.label + '\nПоказано 24', input.label + ' авто'])
    assert.throws(() => verifyJapanPriceSortCount({...input, text}, options), /single_count_label/);
  assert.throws(() => verifyJapanSourceCountVisible({...input, text: input.label + '\nданные на 30.11.2026'},
    {...options, summary: value.summary, now}), /single_count_label/);
  const exact = {status: 'exact', loadedCount: '24', exactCount: '1234', text: '1\u00a0234', label: '1\u00a0234'};
  const exactOptions = {loaded: 24, total: 1234, requireExactCount: true, numericCountLabel: true, numericLabelOnly: true};
  assert.equal(verifyJapanPriceSortCount(exact, exactOptions).exact, true);
  assert.throws(() => verifyJapanPriceSortCount({...exact, text: '1 234\nданные на 30.11.2026'}, exactOptions), /single_count_label/);
  assert.equal(verifyJapanPriceSortCount({status: 'exact', loadedCount: '0', exactCount: '0', text: '0', label: '0'},
    {...exactOptions, loaded: 0, total: 0}).exact, true);
});

test('strict unknown badge is empty only without a known aggregate and never substitutes loaded cards or a fake zero', () => {
  const input = {status: 'partial', loadedCount: '24', exactCount: null, text: '', label: ''};
  const options = {loaded: 24, total: null, countAcceptance: 'japan-source-count-v1', numericCountLabel: true, numericLabelOnly: true};
  assert.equal(verifyJapanPriceSortCount(input, options).exact, false);
  for (const status of ['pending', 'stale']) assert.equal(verifyJapanPriceSortCount({...input, status}, options).exact, false);
  for (const text of ['Количество уточняется', 'Показано 24 · общий итог уточняется', '24', '0'])
    assert.throws(() => verifyJapanPriceSortCount({...input, text, label: text}, options), /count_visible/);
  assert.throws(() => verifyJapanPriceSortCount(input, {...options, total: 24}), /count_visible/);
  assert.throws(() => verifyJapanPriceSortCount({...input, status: 'stale'}, {...options,
    countSummary: {...numericReport().checks.priceSort.counts[0].summary, stale: true}}), /count_visible/);
  assert.throws(() => verifyJapanPriceSortCount(input, {...options, numericLabelOnly: false}), /count_visible/);
  assert.throws(() => verifyJapanPriceSortCount(input, {...options, numericCountLabel: false}), /numeric_label_only_option/);
});

test('strict producer flags must agree before any visitor page can be opened', async () => {
  const report = numericReport(); report.japanNumericLabelOnlyRequired = true;
  await assert.rejects(runJapanSourceCountBrowser({report, numericCountLabel: true, numericLabelOnly: false}), /profile/);
  await assert.rejects(runJapanSourceCountBrowser({report: numericReport(), numericCountLabel: true, numericLabelOnly: true}), /profile/);
  await assert.rejects(runJapanPriceSortBrowser({report, numericCountLabel: true, numericLabelOnly: false}), /numeric_label_only_option/);
  await assert.rejects(runJapanPriceSortBrowser({report: numericReport(), numericCountLabel: true, numericLabelOnly: true}), /numeric_label_only_option/);
});

test('numeric source labels retain exact query, date, proof and loaded bindings in both source scopes', () => {
  for (const value of numericReport().checks.priceSort.counts) {
    const input = observation(value);
    const options = {summary: value.summary, query: value.query, loaded: 24, now,
      auctionDatabaseLabel: true, numericCountLabel: true};
    const checked = verifyJapanSourceCountVisible(input, options);
    assert.equal(checked.sourceTotal, value.summary.total);
    assert.equal(checked.requestedQueryHash, value.summary.sourceCountProof.requestedQueryHash);
    assert.equal(checked.observedAt, value.summary.observedAt);
    assert.equal(checked.status, value.summary.sourceScopeComplete ? 'bounded' : 'source');
    assert.throws(() => verifyJapanSourceCountVisible(input, {...options, numericCountLabel: false}), /visible_label/);
    for (const numericCountLabel of ['true', '1', 1, null])
      assert.throws(() => verifyJapanSourceCountVisible(input, {...options, numericCountLabel}), /visible_label/);
    for (const patch of [{label: 'В базе аукционов: ' + input.label}, {label: 'Найдено до ' + input.label},
      {label: 'В источнике: ' + input.label}, {label: '24'}, {label: input.label + ' авто'},
      {exactCount: input.sourceTotal}, {sourceTotal: '24'}, {loadedCount: '48'},
      {requestedQueryHash: hash('another query')}, {observedAt: checkedAt}, {proofKind: 'japan-admitted-census'}])
      assert.throws(() => verifyJapanSourceCountVisible({...input, ...patch}, options), /source_count_/);
  }
  const value = sourcePriceOrderReport(checkedAt).checks.priceSort.counts[0];
  const input = observation(value), options = {summary: value.summary, query: value.query, loaded: 24, now, auctionDatabaseLabel: true};
  assert.doesNotThrow(() => verifyJapanSourceCountVisible(input, options), 'historical auction labels remain accepted only in their original mode');
  assert.throws(() => verifyJapanSourceCountVisible(input, {...options, numericCountLabel: true}), /visible_label/);
});

test('ordinary visible-count reader forwards the numeric mode without changing its independent summary', async () => {
  const value = numericReport().checks.priceSort.counts[0], input = observation(value);
  const attrs = {'data-japan-count-status': input.status, 'data-japan-loaded-count': input.loadedCount,
    'data-japan-source-total': input.sourceTotal, 'data-japan-count-proof': input.proofKind,
    'data-japan-count-query-hash': input.requestedQueryHash, 'data-japan-count-observed-at': input.observedAt,
    'data-catalog-market-count': null};
  let headingText = input.label;
  const badge = {waitFor: async () => {}, count: async () => 1, innerText: async () => headingText,
    getAttribute: async name => attrs[name], locator: selector => selector === '[data-japan-count-label]'
      ? {count: async () => 1, isVisible: async () => true, innerText: async () => input.label}
      : {count: async () => 0}};
  const view = {locator: () => badge, waitForFunction: async () => {}};
  const before = JSON.stringify(value.summary);
  const result = await readVisibleSourceCount(view, value.summary, 24, value.query,
    {auctionDatabaseLabel: true, numericCountLabel: true});
  assert.equal(result.label, input.label); assert.equal(result.sourceTotal, value.summary.total);
  assert.equal(JSON.stringify(value.summary), before);
  headingText = input.label + '\nПоказано 24.';
  await assert.rejects(readVisibleSourceCount(view, value.summary, 24, value.query,
    {auctionDatabaseLabel: true, numericCountLabel: true}), /single_count_label/);
  headingText = input.label;
  await assert.rejects(readVisibleSourceCount(view, value.summary, 24, value.query, {auctionDatabaseLabel: true}), /visible_label/);
});

test('price journey numeric mode preserves source/exact/unknown semantics and rejects a hidden prefix', () => {
  const value = numericReport().checks.priceSort.counts[1], input = observation(value);
  const options = {loaded: 24, total: null, countSummary: value.summary, query: value.query,
    countAcceptance: 'japan-source-count-v1', auctionDatabaseLabel: true, numericCountLabel: true};
  assert.equal(verifyJapanPriceSortCount(input, options).exact, false);
  assert.equal(verifyJapanPriceSortCount(input, options).sourceCount.sourceTotal, 1000);
  assert.throws(() => verifyJapanPriceSortCount({...input, exactCount: '1000'}, options), /visible/);
  assert.throws(() => verifyJapanPriceSortCount({...input, label: 'В базе аукционов: ' + input.label}, options), /visible_label/);
  assert.throws(() => verifyJapanPriceSortCount(input, {...options, numericCountLabel: '1'}), /numeric_count_option/);
  const exact = {status: 'exact', loadedCount: '24', exactCount: '1234', text: '1\u00a0234', label: '1\u00a0234'};
  const exactOptions = {loaded: 24, total: 1234, requireExactCount: true, numericCountLabel: true};
  assert.equal(verifyJapanPriceSortCount(exact, exactOptions).exact, true);
  assert.throws(() => verifyJapanPriceSortCount({...exact, label: 'Найдено 1 234'}, exactOptions), /false_exact_count/);
  assert.equal(verifyJapanPriceSortCount({...exact, label: 'Найдено 1 234'}, {...exactOptions, numericCountLabel: false}).exact, true);
  const pending = {status: 'partial', loadedCount: '24', exactCount: null, text: 'Количество уточняется'};
  assert.equal(verifyJapanPriceSortCount(pending, options).exact, false);
  assert.throws(() => verifyJapanPriceSortCount({...pending, text: '24'}, options), /count_visible/);
});

test('browser producers reject numeric report/option mismatch before opening a visitor page', async () => {
  const report = numericReport();
  await assert.rejects(runJapanSourceCountBrowser({report, numericCountLabel: false}), /profile/);
  await assert.rejects(runJapanSourceCountBrowser({report: sourcePriceOrderReport(), numericCountLabel: true}), /profile/);
  await assert.rejects(runJapanPriceSortBrowser({report, numericCountLabel: false}), /numeric_count_option/);
  await assert.rejects(runJapanPriceSortBrowser({report: sourcePriceOrderReport(), numericCountLabel: true}), /numeric_count_option/);
});

test('final proofs derive numeric count mode only from the versioned report flag', () => {
  assert.equal(validateJapanBrowserFinalProofs(sourcePriceOrderReport(checkedAt), gates), true);
  const report = numericReport();
  assert.equal(validateJapanBrowserFinalProofs(report, gates), true);
  assert.deepEqual(report.checks.finalProofValidation.proofs, Object.fromEntries(gates.map(flag => [flag, true])));
  for (const flag of [undefined, false, 'true', 1]) {
    const changed = numericReport(); changed.japanNumericCountRequired = flag;
    assert.equal(validateJapanBrowserFinalProofs(changed, gates), false, String(flag));
  }
  const legacy = sourcePriceOrderReport(checkedAt); legacy.japanNumericCountRequired = true;
  assert.equal(validateJapanBrowserFinalProofs(legacy, gates), false, 'a new flag must not accept legacy visible prefixes');
});

function fixtureArtifact(numericCountLabel) {
  const report = numericCountLabel ? numericReport() : sourcePriceOrderReport(checkedAt);
  const expected = {runtimeSha: 'a'.repeat(40), runtimeTree: 'b'.repeat(40), helperSha256: hash('source-helper'),
    sourcePriceOrderRequired: true, numericCountLabel};
  const transition = {status: 200, renderedBefore: 12, added: 24, loadedAfter: 36,
    cursor: report.checks.a4Power160Continuation.attempts[0].cursor, addedIdsSha256: hash('added'), cursorStable: true,
    evidenceEpochStable: true, oldIdsPreserved: true, duplicateIds: 0, runtimeResolver: true, runtimePowerReader: true,
    sourceReadsFresh: true, selectionCompletenessClaimed: false};
  const value = {passed: true, checkedAt, japanA4Power160ContinuationRequired: true, japanA4Power160ContinuationPassed: true,
    controlledBackendContract: 'runtime-resolver-and-power-reader-v1', proof: report.checks.a4Power160Continuation,
    controlledTransitions: [['fresh', 'stale'], ['stale', 'fresh'], ['fresh', 'missing'], ['missing', 'fresh']]
      .map(([from, to]) => ({...transition, from, to, firstSelectionIncomplete: from !== 'fresh', nextSelectionIncomplete: to !== 'fresh'}))};
  return {expected, artifact: {version: 1, kind: 'japan-exact-count-browser-v1', passed: true,
    runtimeSha: expected.runtimeSha, runtimeTree: expected.runtimeTree, japanSourcePriceOrderRequired: true,
    ...(numericCountLabel ? {japanNumericCountRequired: true} : {}),
    helperSha256: {'scripts/catalog-next/japan-source-count-browser.mjs': expected.helperSha256},
    componentSha256: Object.fromEntries(['apps/web/lib/catalog/ajes-model-resolution.ts', 'apps/web/lib/catalog/ajes-filtered-page.ts',
      'apps/web/lib/catalog/ajes-ssr-read-evidence.ts'].map(file => [file, hash(file)])),
    productionRequests: 0, supplierRequests: 0, forbiddenTransportAttempts: 0,
    liveSourceAccepted: false, backendCensusAccepted: false, countProofContract: 'controlled-ui-mock-v1',
    cases: ['preserved_controls', 'remounted_controls'].map(name => ({name, passed: true, pageErrors: 0,
      sourceCountAcceptance: {passed: true, countAcceptance: report.countAcceptance, japanSourcePriceOrderRequired: true,
        ...(numericCountLabel ? {japanNumericCountRequired: true} : {}),
        sourceCount: structuredClone(report.checks.sourceCount), modelCoverage: structuredClone(report.checks.modelCoverage)},
      a4Power160ContinuationAcceptance: structuredClone(value)}))}};
}

test('checked local fixture binds the expected label mode to outer and nested proofs without replacing historical fixtures', () => {
  for (const numericCountLabel of [false, true]) {
    const {artifact, expected} = fixtureArtifact(numericCountLabel);
    assert.equal(checkedJapanA4Power160ContinuationBrowserFixture(artifact, expected).controlledTransitions, 8);
    assert.throws(() => checkedJapanA4Power160ContinuationBrowserFixture(artifact,
      {...expected, numericCountLabel: !numericCountLabel}), /fixture_binding/);
    const changed = structuredClone(artifact);
    changed.cases[1].sourceCountAcceptance.japanNumericCountRequired = !numericCountLabel;
    assert.throws(() => checkedJapanA4Power160ContinuationBrowserFixture(changed, expected), /fixture_proof/);
    assert.throws(() => checkedJapanA4Power160ContinuationBrowserFixture(artifact,
      {...expected, numericCountLabel: '1'}), /fixture_binding/);
  }
});

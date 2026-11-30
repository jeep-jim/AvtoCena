import {COOKIE_NOTICE_RETAINED_RUNTIME, COOKIE_NOTICE_RETAINED_IMAGE, COOKIE_NOTICE_EXACT_SOURCE_PROOF, COOKIE_NOTICE_CODE_PATHS}
  from '../scripts/catalog-next/cookie-notice-code-scope.mjs';
import {NUMERIC_COUNT_UI_RETAINED_RUNTIME, NUMERIC_COUNT_UI_RETAINED_IMAGE, NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF, NUMERIC_COUNT_UI_CODE_PATHS}
  from '../scripts/catalog-next/numeric-count-ui-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as scope from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {createChinaState, inspectChinaPublicationState, validateChinaGenerationReference} from '../scripts/catalog-next/china-state.mjs';
import {JAPAN_UI_PHOTO_RETAINED_RUNTIME, JAPAN_UI_PHOTO_RETAINED_IMAGE, JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF}
  from '../scripts/catalog-next/japan-ui-photo-code-scope.mjs';
import {sourcePriceOrderReport} from './helpers/japan-source-price-order-report-fixture.mjs';
import {verifyJapanCrossoverAppend} from '../scripts/catalog-next/japan-crossover-browser.mjs';
import {japanCatalogUiAcceptancePassed} from '../scripts/catalog-next/japan-catalog-ui-browser.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const digest = value => hash(JSON.stringify(ordered(value)));
const checkedAt = '2026-11-28T12:00:00.000Z';
const observedAt = '2026-11-28T11:59:00.000Z';
const plan = () => ({codeScope: scope.JAPAN_STABILITY_CODE_SCOPE,
  retainedRuntime: scope.JAPAN_STABILITY_CATALOG_UI_RETAINED_RUNTIME,
  runtimeFiles: [...scope.JAPAN_STABILITY_CATALOG_UI_CODE_PATHS],
  acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY});

function numericReport() {
  const report = sourcePriceOrderReport(checkedAt);
  report.japanNumericCountRequired = true;
  const strip = ui => { ui.label = ui.label.replace(/^В базе аукционов: /, ''); };
  strip(report.checks.sourceCount.ui);
  report.checks.priceSort.counts.forEach(value => strip(value.ui));
  report.checks.priceSort.checks.forEach(value => { strip(value.initialCount); strip(value.finalCount); });
  const rows = Array.from({length: 48}, (_, i) => ({id: 'ajes-stats-ui-' + i, bodyType: 'suv', powerHp: i < 30 ? 150 : null}));
  const items = rows.slice(24).map(row => ({id: row.id, market: 'japan', bodyType: 'suv',
    ...(row.powerHp === null ? {japanPowerUnknown: true}
      : {japanSupplierPower: {offerId: row.id, hp: row.powerHp, unit: 'hp', source: 'ajes_pw'}})}));
  const page = {observedAt, sourcePages: 1, receiptsSha256: hash('receipts'), sourceReceiptsFresh: true, shown: 24};
  const cursor = 'j3.k.p.2.0.2.' + hash('crossover') + '.' + hash('epoch') + '.-';
  Object.assign(report, {japanCrossoverPower160Required: true, japanCrossoverPower160Passed: true});
  report.checks.crossoverPower160 = {contract: 'japan-crossover-power160-browser-v1', city: 'Новокузнецк', bodyType: 'suv', powerTo: 160,
    documentStatus: 200, ...verifyJapanCrossoverAppend({before: rows.slice(0, 24), items, after: rows}),
    firstPage: {...page, kind: 'rendered-ssr', page: 1, afterSha256: hash(''), ssrBindingMatched: true},
    nextPage: {...page, kind: 'append-api', status: 200, stale: false, partial: false, interrupted: false, total: null},
    cursor, continuationCursor: cursor, sameFilter: true, cityPreserved: true, bodyControlPreserved: true,
    powerControlPreserved: true, followedEmittedCursor: true, explicitApiReads: 0, ordinaryAppendRequests: 1,
    liveExhaustiveScan: false, pageErrors: 0, alerts: 0};
  const uiCursor = cursor.replace('j3.k.p.', 'j2.k.');
  Object.assign(report, {japanCatalogUiRequired: true, japanCatalogUiPassed: true});
  report.checks.catalogUi = {...structuredClone(report.checks.crossoverPower160), contract: 'japan-catalog-ui-browser-v1',
    make: 'Audi', brandSelectedThroughLogo: true, japanSelectedThroughUi: true, powerSelectedThroughUi: true,
    canonicalSelection: true, uniqueBrandChips: true, allMakesAudi: true, failedSearchResponses: 0,
    cursor: uiCursor, continuationCursor: uiCursor, nextCursor: null,
    nextPage: {...report.checks.crossoverPower160.nextPage, scanLimited: false, selectionIncomplete: false},
    layout: {contract: 'rendered-catalog-grid-v1', cards: 48, batches: 2, nonzeroCards: 48, blankChildren: 0, holes: 0,
      photoRegions: 48, blankPhotoRegions: 0, boundedScrolls: 16, photoAvailabilityDiagnosticOnly: true,
      photos: {decoded: 45, placeholder: 1, pending: 1, failed: 1}},
    directory: [['Audi', 'audi'], ['Mercedes-Benz', 'mercedes-benz'], ['Alfa Romeo', 'alfa-romeo']].map(([brand, slug], index) =>
      index ? {brand, slug, status: 'absent'} : {brand, slug, status: 'checked', occurrences: 1,
        labelCanonical: true, hrefCanonical: true, logoCanonical: true, decoded: true}),
    aggregate: {total: 1020, sectionSum: 1020, precision: 'source-upper-bound', numericLabel: true,
      sourcePrecisionPreserved: true, exactAdmittedTotalClaimed: false, sections: [
        {market: 'japan', total: 1000, precision: 'source-upper-bound', numericLabel: true,
          sourceCount: {status: 'bounded', sourceTotal: 1000,
            requestedQueryHash: hash(JSON.stringify({city: 'Новокузнецк', make: 'Audi', market: 'japan'})),
            observedAt, loadedCount: 6, proofKind: 'japan-source-count'}},
        {market: 'china', total: 20, precision: 'exact', numericLabel: true}]}};
  return report;
}

test('catalog UI has an exact new predecessor and inherits every R6 gate and compatibility path', () => {
  const value = plan(), files = scope.JAPAN_STABILITY_CATALOG_UI_CODE_PATHS;
  assert(files.length > 0, 'the exact reviewed delta must be filled before publication');
  assert(Object.isFrozen(files)); assert.deepEqual(files, [...new Set(files)].sort());
  assert.equal(value.retainedRuntime, 'f26793ce858e5dc3e94fa706e3bca632ba2f893f');
  assert.equal(scope.JAPAN_STABILITY_CATALOG_UI_RETAINED_IMAGE,
    'sha256:8dcccb5452aa266a2208e6c2494d8d8a347bec096fb2a7eb778738094379c73c');
  for (const name of ['isExactJapanStabilityScope', 'japanObservedTimingRequired', 'japanPowerOrderRequired',
    'japanSourceNamesRequired', 'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired',
    'japanSourceCountRequired', 'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired',
    'japanSourceSelectionRequired', 'japanNumericCountRequired']) assert.equal(scope[name](value), true, name);
  assert.equal(scope.japanExactCountRequired(value), false);
  assert.equal(scope.japanSourceBoundedIncrementalRequired(value), false);
  const preceding = {...value, retainedRuntime: scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    runtimeFiles: [...scope.JAPAN_STABILITY_BODY_EVIDENCE_CODE_PATHS]};
  assert.equal(scope.isExactJapanStabilityScope(preceding), true);
  assert.equal(scope.japanNumericCountRequired(preceding), false);
  assert.deepEqual(scope.japanStabilityCompatibilityPaths(value),
    [...new Set([...scope.japanStabilityCompatibilityPaths(preceding), ...files])].sort());
  for (const removed of files) assert.equal(scope.isExactJapanStabilityScope({...value,
    runtimeFiles: files.filter(name => name !== removed)}), false, removed);
  for (const patch of [{runtimeFiles: []}, {runtimeFiles: [...files, files[0]]},
    ...['packages/engine/src/index.ts', 'apps/web/lib/data.ts', 'apps/web/lib/encyclopedia/calculation-index.ts',
      'apps/web/lib/catalog/china-local-reader.ts'].map(file => ({runtimeFiles: [...files, file]})),
    {retainedRuntime: scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME},
    {acceptancePolicy: undefined}, {countAcceptance: undefined}, {countAcceptance: scope.JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY}])
    assert.equal(scope.isExactJapanStabilityScope({...value, ...patch}), false);
  assert.equal(scope.japanNumericCountRequired({}), false);
  assert.throws(() => scope.japanNumericCountRequired({...value, runtimeFiles: []}), /numeric_count_scope/);
});

test('Python and JS bind the same exact UI delta to f267 and refuse historical or widened manifests', () => {
  const result = spawnSync('python3', ['-I', '-B', '-c', `
import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host','scripts/catalog-next/release-host.py')
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
v=json.load(sys.stdin);files=v['runtimeFiles'];assert files
assert m.checked_japan_stability_image_files(files,True,v['retainedRuntime'],m.JAPAN_SOURCE_COUNT_POLICY)==m.JAPAN_STABILITY_CATALOG_UI_CODE_FILES
for rejected,observed,retained,policy in [(files[1:],True,v['retainedRuntime'],m.JAPAN_SOURCE_COUNT_POLICY),
 (files+[files[0]],True,v['retainedRuntime'],m.JAPAN_SOURCE_COUNT_POLICY),
 (files+['packages/engine/src/index.ts'],True,v['retainedRuntime'],m.JAPAN_SOURCE_COUNT_POLICY),
 (files,False,v['retainedRuntime'],m.JAPAN_SOURCE_COUNT_POLICY),
 (files,True,m.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY),
 (files,True,v['retainedRuntime'],None)]:
 try:m.checked_japan_stability_image_files(rejected,observed,retained,policy)
 except m.ReleaseError:pass
 else:raise AssertionError('invalid profile accepted')
print(json.dumps({'files':sorted(m.JAPAN_STABILITY_CATALOG_UI_CODE_FILES),'image':m.JAPAN_STABILITY_CATALOG_UI_RETAINED_IMAGE}))
`], {cwd: root, input: JSON.stringify(plan()), encoding: 'utf8', maxBuffer: 512 * 1024});
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {files: plan().runtimeFiles, image: scope.JAPAN_STABILITY_CATALOG_UI_RETAINED_IMAGE});
});

test('numeric copy changes no count provenance, TTL, A4 or source-price requirement in either validator', () => {
  const mutations = [report => { report.checks.sourceCount.summary.upperBound = false; },
    report => { report.checks.sourceCount.summary.precision = 'exact'; },
    report => { report.checks.sourceCount.ui.requestedQueryHash = hash('different'); },
    report => { report.checkedAt = '2026-11-28T12:29:00.000Z'; },
    report => { report.checks.a4Power160Continuation.attempts[0].duplicateIds = 1; },
    report => { report.checks.priceSort.counts[1].summary.sourceCountProof.sourceTotal++; },
    report => { report.checks.priceSort.checks[0].sourcePrices[1] = 9999999; },
    report => { report.japanNumericCountRequired = 'true'; },
    report => { report.checks.sourceCount.ui.label = 'В базе аукционов: 1 234'; },
    report => { report.checks.priceSort.counts[0].ui.label = 'В базе аукционов: 1 000'; }];
  const reports = [numericReport(), sourcePriceOrderReport(), ...mutations.map(change => {
    const report = numericReport(); change(report); return report;
  })];
  const check = report => [scope.japanSourceCountAcceptancePassed(report, {auctionDatabaseLabel: true, numericCountLabel: true}),
    scope.japanA4Power160ContinuationAcceptancePassed(report, {auctionDatabaseLabel: true, numericCountLabel: true}),
    scope.japanSourcePriceOrderAcceptancePassed(report)];
  assert.deepEqual(check(reports[0]), [true, true, true]);
  assert.deepEqual(check(reports[1]), [false, false, true]);
  for (const report of reports.slice(2)) assert(check(report).includes(false));
  assert.equal(scope.japanSourceCountAcceptancePassed(reports[0], {numericCountLabel: 'true'}), false);
  const result = spawnSync('python3', ['-I', '-B', '-c', `
import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host','scripts/catalog-next/release-host.py')
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
reports=json.load(sys.stdin)
assert not m.japan_source_count_acceptance_passed(reports[0],numeric_count_label='true')
print(json.dumps([[m.japan_source_count_acceptance_passed(r,auction_database_label=True,numeric_count_label=True),
 m.japan_a4_power160_continuation_acceptance_passed(r,auction_database_label=True,numeric_count_label=True),
 m.japan_source_price_order_acceptance_passed(r)] for r in reports]))
`], {cwd: root, input: JSON.stringify(reports), encoding: 'utf8', maxBuffer: 512 * 1024});
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), reports.map(check));
});

test('Python and JS independently reject tampered canonical UI, count sum, cursor and fresh admission proofs', () => {
  const changes = [report => { delete report.japanCatalogUiRequired; }, report => { report.japanCatalogUiPassed = false; },
    report => { delete report.checks.catalogUi; }, report => { report.checks.catalogUi = null; },
    report => { report.checkedAt = '2026-11-28T12:29:00.000Z'; },
    report => { report.checks.catalogUi.directory[0].occurrences = 2; },
    report => { report.checks.catalogUi.directory[0].status = 'absent'; },
    report => { report.checks.catalogUi.directory[0].decoded = false; },
    report => { report.checks.catalogUi.directory[1] = {brand: 'Mercedes Benz', slug: 'mercedes-benz', status: 'absent'}; },
    report => { report.checks.catalogUi.aggregate.total++; },
    report => { report.checks.catalogUi.aggregate.sections[0].sourceCount.requestedQueryHash = hash('wrong selection'); },
    report => { report.checks.catalogUi.aggregate.sections[0].sourceCount.loadedCount = 7; },
    report => { report.checks.catalogUi.aggregate.exactAdmittedTotalClaimed = true; },
    report => { report.checks.catalogUi.aggregate.sections[0].precision = 'exact'; },
    report => { report.checks.catalogUi.aggregate.sections.push({...report.checks.catalogUi.aggregate.sections[1]}); },
    report => { report.checks.catalogUi.aggregate = null; },
    report => { report.checks.catalogUi.nextPage.status = 409; },
    report => { report.checks.catalogUi.nextPage.scanLimited = true; },
    report => { report.checks.catalogUi.nextPage.selectionIncomplete = true; },
    report => { report.checks.catalogUi.nextPage.sourcePages = 9; },
    report => { report.checks.catalogUi.firstPage.ssrBindingMatched = false; },
    report => { delete report.checks.catalogUi.nextCursor; },
    report => { report.checks.catalogUi.nextCursor = report.checks.catalogUi.cursor.replace('.2.0.2.', '.2.0.3.'); },
    report => { report.checks.catalogUi.cursor = report.checks.catalogUi.continuationCursor = report.checks.crossoverPower160.cursor; },
    report => { report.checks.catalogUi.duplicateIds = 1; }, report => { report.checks.catalogUi.allMakesAudi = false; },
    report => { report.checks.catalogUi.failedSearchResponses = 1; }, report => { report.checks.catalogUi.pageErrors = 1; },
    report => { report.checks.catalogUi.explicitApiReads = 1; },
    report => { report.checks.catalogUi.powers[0] = 200; },
    report => { const p = report.checks.catalogUi; p.powers.fill(null); p.powersSha256 = hash(JSON.stringify(p.powers)); },
    report => { delete report.checks.catalogUi.layout; }, report => { report.checks.catalogUi.layout.holes = 1; },
    report => { report.checks.catalogUi.layout.blankChildren = 1; }, report => { report.checks.catalogUi.layout.nonzeroCards = 47; },
    report => { report.checks.catalogUi.layout.blankPhotoRegions = 1; }, report => { report.checks.catalogUi.layout.boundedScrolls = 49; },
    report => { report.checks.catalogUi.layout.photos.decoded = 44; },
  ];
  const forward = numericReport(); forward.checks.catalogUi.nextCursor = forward.checks.catalogUi.cursor.replace('.2.0.2.', '.3.0.3.');
  const reports = [numericReport(), forward, ...changes.map(change => { const report = numericReport(); change(report); return report; })];
  const expected = reports.map(japanCatalogUiAcceptancePassed);
  assert.deepEqual(expected, [true, true, ...changes.map(() => false)]);
  const child = spawnSync('python3', ['-I', '-B', '-c', `
import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host','scripts/catalog-next/release-host.py')
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
print(json.dumps([m.japan_catalog_ui_acceptance_passed(row) for row in json.load(sys.stdin)]))
`], {cwd: root, input: JSON.stringify(reports), encoding: 'utf8', maxBuffer: 512 * 1024});
  assert.equal(child.status, 0, child.stderr); assert.deepEqual(JSON.parse(child.stdout), expected);
});

const empty = () => ({found: false, etag: null, sha256: null, value: null});
function memoryStorage() {
  const values = new Map(); let sequence = 0;
  return {async read(name) { return structuredClone(values.get(name) ?? empty()); },
    async compareAndSwap(name, previous, value) {
      assert.equal((values.get(name) ?? empty()).etag, previous.etag);
      values.set(name, {found: true, etag: '"test-' + ++sequence + '"', sha256: digest(value), value: structuredClone(value)});
    }};
}
function addRubDisplayProof(speed) {
  Object.assign(speed, {japanRubPriceDisplayRequired: true, japanRubPriceDisplayPassed: true});
  speed.checks.priceSort.priceDisplay = 'japan-rub-primary-price-v1';
  for (const check of speed.checks.priceSort.checks) check.rubPriceDisplay = Object.fromEntries(
    [['initial', 24], ['final', 48]].map(([name, shown]) => [name, {shown, sourceAttributeOnly: true,
      oneVisibleRubPricePerCard: true, visibleYenPrices: 0, minimumFontPx: 22, minimumFontWeight: 600,
      rubPricesSha256: hash('synthetic RUB:' + check.sort + ':' + name)}]));
}
function evidence(reference, nonce, previous, change = () => {}) {
  const timing = {timingPolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, speedGateRequired: false, speedPassed: null, timingObserved: true};
  let speed, details;
  if (previous) {
    speed = {...numericReport(), version: 1, kind: 'catalog-japan-browser-v1', codeScope: scope.JAPAN_STABILITY_CODE_SCOPE,
      release: reference.runtimeSha, nonce, generationManifestSha256: reference.generationManifestSha256, oracleSha256: hash('oracle'),
      passed: true, productionMutations: 0, directSupplierApiRequests: 0, japanPreviewCalculationRequests: 1, ...timing};
    for (const flag of ['japanFreshnessPassed', 'japanPowerApiPassed', 'japanUiPassed', 'japanVisibilityPassed', 'readOnlyBrowserFence',
      'japanPetrolPowerUiPassed', 'japanDetailPowerInputPassed', 'japanDeliveredCalculationPassed', 'japanFullPagesPassed',
      'japanPagination24Passed', 'japanCatalogWarningRemovedPassed', 'japanModelSelectionPassed', 'japanCombinedFiltersPassed',
      'japanRelatedCardsPassed', 'japanVehiclePolicyPassed', 'japanPowerOrderPassed', 'japanBrandDirectoryPassed']) speed[flag] = true;
    if (previous.value.current.runtimeSha === JAPAN_UI_PHOTO_RETAINED_RUNTIME
      && reference.runtimeSha === JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF.runtimeSha
      || COOKIE_NOTICE_CODE_PATHS.length > 0 && previous.value.current.runtimeSha === COOKIE_NOTICE_RETAINED_RUNTIME
      && reference.runtimeSha === COOKIE_NOTICE_EXACT_SOURCE_PROOF.runtimeSha
      || NUMERIC_COUNT_UI_CODE_PATHS.length > 0 && previous.value.current.runtimeSha === NUMERIC_COUNT_UI_RETAINED_RUNTIME
      && reference.runtimeSha === NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.runtimeSha) addRubDisplayProof(speed);
  } else speed = {release: reference.runtimeSha, passed: true, browserPassed: true, speedGuard: {passed: true}};
  const receipt = {version: 1, kind: 'china-host-acceptance-v1', release: reference.runtimeSha, pricingRuntimeSha: reference.pricingRuntimeSha,
    generationId: reference.generationId, generationManifestSha256: reference.generationManifestSha256,
    privateGenerationReceiptSha256: reference.receiptSha256, sourceDescriptorSha256: reference.sourceDescriptorSha256,
    sourceCursor: reference.sourceCursor, sourceObservedAt: reference.sourceObservedAt, imageId: reference.imageId,
    nonce, acceptedAt: checkedAt, retainedContainerId: hash('retained-container'),
    ...(previous ? {transition: 'code-update', previousAcceptedETag: previous.etag, previousAcceptedStateSha256: previous.sha256,
      retainedRuntimeSha: previous.value.current.runtimeSha, retainedImageId: previous.value.current.imageId,
      acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY,
      codeScope: scope.JAPAN_STABILITY_CODE_SCOPE} : {})};
  change({speed, receipt});
  const browserSpeedBytes = Buffer.from(JSON.stringify(speed));
  details = {version: 1, kind: previous ? 'japan-code-browser-details-v1' : 'china-browser-details-v1',
    release: reference.runtimeSha, nonce, passed: true, generationManifestSha256: reference.generationManifestSha256,
    precedingSpeedReportSha256: hash(browserSpeedBytes), ...(previous ? {...timing, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY,
      retainedChinaOraclePassed: true, unrelatedBrowserBenchmarksExecuted: false, oracleSha256: hash('oracle'),
      japanReportBase64: browserSpeedBytes.toString('base64'), japanReportSha256: hash(browserSpeedBytes)} : {})};
  const browserDetailsBytes = Buffer.from(JSON.stringify(details));
  receipt.browser = {release: reference.runtimeSha, nonce, passed: true, functionalPassed: true,
    ...(previous ? {...timing, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY} : {speedPassed: true}),
    reportSha256: hash(Buffer.concat([browserSpeedBytes, browserDetailsBytes])), speedReportSha256: hash(browserSpeedBytes),
    detailsReportSha256: hash(browserDetailsBytes)};
  const raw = Buffer.from(JSON.stringify(receipt));
  return {hostReceiptBase64: raw.toString('base64'), hostReceiptSha256: hash(raw), browserSpeedBytes, browserDetailsBytes};
}

test('state CAS binds numeric evidence to accepted f267/image8dcc and rejects resealed weakened gates', async () => {
  const storage = memoryStorage(), state = createChinaState({storage, now: () => checkedAt});
  const owner = {runId: '101', attempt: '1', revision: '1'.repeat(40)}, nonce = 'b'.repeat(32);
  const current = {market: 'china', generationId: 'gen_china_101_1', owner, receiptSha256: hash('receipt'),
    sourceDescriptorSha256: hash('source'), generationManifestSha256: hash('manifest'), sourceCursor: 100,
    sourceObservedAt: observedAt, runtimeSha: scope.JAPAN_STABILITY_CATALOG_UI_RETAINED_RUNTIME,
    pricingRuntimeSha: 'c'.repeat(40), imageId: scope.JAPAN_STABILITY_CATALOG_UI_RETAINED_IMAGE};
  const initialNonce = 'a'.repeat(32), expiresAt = '2026-11-28T13:00:00Z';
  const initialLease = await state.acquireLease({previous: empty(), owner, nonce: initialNonce, expiresAt});
  const first = await state.commit({lease: initialLease,
    ...await state.reserve({lease: initialLease, previous: empty(), previousIntent: empty(), candidate: current}),
    evidence: evidence(current, initialNonce)});
  await state.releaseLease({lease: initialLease});
  const lease = await state.acquireLease({previous: await state.read('lease'), owner, nonce, expiresAt});
  const candidate = {...current, runtimeSha: 'd'.repeat(40), imageId: 'sha256:' + hash('candidate-image')};
  const staged = await state.reserve({lease, previous: first.accepted, previousIntent: first.intent, candidate, transition: 'code-update'});
  const before = {accepted: await state.read('accepted'), intent: await state.read('intent')};
  for (const [change, expected] of [
    [({receipt}) => { receipt.retainedImageId = scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_IMAGE; }, /count_acceptance_scope/],
    [({speed}) => { delete speed.japanNumericCountRequired; }, /japan_numeric_count_binding/],
    [({speed}) => { speed.japanNumericCountRequired = false; }, /japan_numeric_count_binding/],
    [({speed}) => { speed.japanNumericCountRequired = 'true'; }, /japan_numeric_count_binding/],
    [({speed}) => { speed.japanRubPriceDisplayRequired = false; }, /japan_rub_price_binding/],
    [({speed}) => { addRubDisplayProof(speed); }, /japan_rub_price_binding/],
    [({speed}) => { speed.checks.sourceCount.ui.label = 'В базе аукционов: 1 234'; }, /japan_source_count_binding/],
    [({speed}) => { speed.checks.sourceCount.summary.upperBound = false; }, /japan_source_count_binding/],
    [({speed}) => { speed.japanA4Power160ContinuationPassed = false; }, /japan_a4_power160_continuation_binding/],
    [({speed}) => { speed.japanSourcePriceOrderPassed = false; }, /japan_source_price_order_binding/],
    [({speed}) => { delete speed.japanCrossoverPower160Required; delete speed.japanCrossoverPower160Passed;
      delete speed.checks.crossoverPower160; }, /japan_source_selection_binding/],
    [({speed}) => { delete speed.japanCatalogUiRequired; delete speed.japanCatalogUiPassed;
      delete speed.checks.catalogUi; }, /japan_catalog_ui_binding/],
    [({speed}) => { speed.checks.catalogUi.failedSearchResponses = 1; }, /japan_catalog_ui_binding/],
    [({speed}) => { speed.checks.catalogUi.aggregate.exactAdmittedTotalClaimed = true; }, /japan_catalog_ui_binding/],
    [({speed}) => { speed.checks.catalogUi.layout.blankChildren = 1; }, /japan_catalog_ui_binding/],
  ]) {
    await assert.rejects(state.commit({lease, ...staged, evidence: evidence(candidate, nonce, first.accepted, change)}), expected);
    assert.deepEqual({accepted: await state.read('accepted'), intent: await state.read('intent')}, before);
  }
  const committed = await state.commit({lease, ...staged, evidence: evidence(candidate, nonce, first.accepted)});
  assert.deepEqual(committed.accepted.value.rollback, first.accepted.value.current);
  assert.equal(committed.accepted.value.current.runtimeSha, candidate.runtimeSha);
  for (const key of ['generationId', 'generationManifestSha256', 'receiptSha256', 'sourceDescriptorSha256',
    'sourceCursor', 'sourceObservedAt', 'pricingRuntimeSha']) assert.equal(committed.accepted.value.current[key], current[key], key);
});

for (const [label, retainedRuntime, retainedImage, runtimeSha] of [
  ['UI/photo', JAPAN_UI_PHOTO_RETAINED_RUNTIME, JAPAN_UI_PHOTO_RETAINED_IMAGE, JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF.runtimeSha],
  ...(COOKIE_NOTICE_CODE_PATHS.length > 0
    ? [['cookie notice', COOKIE_NOTICE_RETAINED_RUNTIME, COOKIE_NOTICE_RETAINED_IMAGE, COOKIE_NOTICE_EXACT_SOURCE_PROOF.runtimeSha]] : []),
  ...(NUMERIC_COUNT_UI_CODE_PATHS.length > 0
    ? [['numeric-only UI', NUMERIC_COUNT_UI_RETAINED_RUNTIME, NUMERIC_COUNT_UI_RETAINED_IMAGE, NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.runtimeSha]] : []),
]) test('state CAS accepts the exact ' + label + ' successor with sealed RUB proof and preserves retained data, rollback and lease', async () => {
  const storage = memoryStorage(), state = createChinaState({storage, now: () => checkedAt});
  const owner = {runId: '102', attempt: '1', revision: '1'.repeat(40)}, nonce = 'b'.repeat(32);
  const current = {market: 'china', generationId: 'gen_china_102_1', owner, receiptSha256: hash('receipt'),
    sourceDescriptorSha256: hash('source'), generationManifestSha256: hash('manifest'), sourceCursor: 100,
    sourceObservedAt: observedAt, runtimeSha: retainedRuntime,
    pricingRuntimeSha: 'c'.repeat(40), imageId: retainedImage};
  const initialNonce = 'a'.repeat(32), expiresAt = '2026-11-28T13:00:00Z';
  const initialLease = await state.acquireLease({previous: empty(), owner, nonce: initialNonce, expiresAt});
  const first = await state.commit({lease: initialLease,
    ...await state.reserve({lease: initialLease, previous: empty(), previousIntent: empty(), candidate: current}),
    evidence: evidence(current, initialNonce)});
  await state.releaseLease({lease: initialLease});
  const lease = await state.acquireLease({previous: await state.read('lease'), owner, nonce, expiresAt});
  const candidate = {...current, runtimeSha: runtimeSha,
    imageId: 'sha256:' + hash('synthetic reviewed candidate-image')};
  const staged = await state.reserve({lease, previous: first.accepted, previousIntent: first.intent, candidate, transition: 'code-update'});
  const valid = evidence(candidate, nonce, first.accepted);
  const acceptedReference = {...candidate, proof: {kind: 'china-accepted-proof-v1',
    hostReceiptBase64: valid.hostReceiptBase64, hostReceiptSha256: valid.hostReceiptSha256}};
  assert.doesNotThrow(() => validateChinaGenerationReference(acceptedReference, {requireAccepted: true}));
  for (const change of [
    (reference, receipt) => { reference.runtimeSha = receipt.release = 'd'.repeat(40); },
    (_reference, receipt) => { receipt.retainedImageId = 'sha256:' + hash('unreviewed retained image'); },
    (_reference, receipt) => { receipt.retainedRuntimeSha = 'e'.repeat(40); },
  ]) {
    const reference = structuredClone(acceptedReference), receipt = JSON.parse(Buffer.from(valid.hostReceiptBase64, 'base64'));
    change(reference, receipt);
    const raw = Buffer.from(JSON.stringify(receipt));
    reference.proof.hostReceiptBase64 = raw.toString('base64'); reference.proof.hostReceiptSha256 = hash(raw);
    assert.throws(() => validateChinaGenerationReference(reference, {requireAccepted: true}), /count_acceptance_scope/);
  }
  const before = {accepted: await state.read('accepted'), intent: await state.read('intent')};
  for (const [change, expected] of [
    [({receipt}) => { receipt.retainedImageId = scope.JAPAN_STABILITY_CATALOG_UI_RETAINED_IMAGE; }, /count_acceptance_scope/],
    [({speed}) => { delete speed.japanNumericCountRequired; }, /japan_numeric_count_binding/],
    [({speed}) => { delete speed.japanRubPriceDisplayRequired; }, /japan_rub_price_binding/],
    [({speed}) => { speed.japanRubPriceDisplayRequired = 'true'; }, /japan_rub_price_binding/],
    [({speed}) => { speed.japanRubPriceDisplayPassed = false; }, /japan_rub_price_binding/],
    [({speed}) => { delete speed.checks.priceSort.priceDisplay; }, /japan_rub_price_binding/],
    [({speed}) => { delete speed.checks.priceSort.checks[0].rubPriceDisplay.initial; }, /japan_rub_price_binding/],
    [({speed}) => { speed.checks.priceSort.checks[0].rubPriceDisplay.final.minimumFontPx = 17; }, /japan_rub_price_binding/],
    [({speed}) => { speed.checks.priceSort.checks[1].rubPriceDisplay.initial.sourceAttributeOnly = false; }, /japan_rub_price_binding/],
    [({speed}) => { speed.checks.sourceCount.summary.upperBound = false; }, /japan_source_count_binding/],
    [({speed}) => { speed.japanA4Power160ContinuationPassed = false; }, /japan_a4_power160_continuation_binding/],
    [({speed}) => { speed.checks.priceSort.checks[0].sourcePrices[1] = 9999999; }, /japan_source_price_order_binding/],
    [({speed}) => { speed.checks.priceSort.checks[0].firstPage.sourceReceiptsFresh = false; }, /japan_source_price_order_binding/],
    [({speed}) => { speed.checks.priceSort.checks[1].continuationCursor = 'changed'; }, /japan_source_price_order_binding/],
    [({speed}) => { delete speed.checks.crossoverPower160; }, /japan_source_selection_binding/],
    [({speed}) => { speed.checks.catalogUi.layout.blankChildren = 1; }, /japan_catalog_ui_binding/],
  ]) {
    await assert.rejects(state.commit({lease, ...staged, evidence: evidence(candidate, nonce, first.accepted, change)}), expected);
    assert.deepEqual({accepted: await state.read('accepted'), intent: await state.read('intent')}, before);
  }
  const committed = await state.commit({lease, ...staged, evidence: valid});
  assert.equal(inspectChinaPublicationState(committed).status, 'resolved');
  assert.equal(committed.intent.value.status, 'committed');
  assert.equal(committed.intent.value.resolution.kind, 'accepted');
  assert.equal(committed.accepted.value.pending, null);
  assert.deepEqual(committed.accepted.value.rollback, first.accepted.value.current);
  assert.equal(committed.accepted.value.current.runtimeSha, candidate.runtimeSha);
  for (const key of ['market', 'generationId', 'owner', 'generationManifestSha256', 'receiptSha256', 'sourceDescriptorSha256',
    'sourceCursor', 'sourceObservedAt', 'pricingRuntimeSha']) assert.deepEqual(committed.accepted.value.current[key], current[key], key);
  assert.deepEqual((await state.read('accepted')).value.current, committed.accepted.value.current);
  await state.releaseLease({lease});
  assert.equal((await state.read('lease')).value.status, 'released');
});

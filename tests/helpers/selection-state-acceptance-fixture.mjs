// Synthetic offline state evidence only. These fixtures never read production,
// contact a supplier or host, or claim live-release acceptance.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as scope from '../../scripts/catalog-next/japan-stability-code-scope.mjs';
import {createChinaState} from '../../scripts/catalog-next/china-state.mjs';
import {SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF, SELECTION_CITY_SHARING_RETAINED_RUNTIME,
  SELECTION_CITY_SHARING_RETAINED_IMAGE} from '../../scripts/catalog-next/selection-city-sharing-code-scope.mjs';
import {sourcePriceOrderReport} from './japan-source-price-order-report-fixture.mjs';
import {verifyJapanCrossoverAppend} from '../../scripts/catalog-next/japan-crossover-browser.mjs';

export const selectionStateHash = value => createHash('sha256').update(value).digest('hex');
const hash = selectionStateHash;
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const digest = value => hash(JSON.stringify(ordered(value)));
export const SELECTION_STATE_CHECKED_AT = '2026-11-28T12:00:00.000Z';
export const SELECTION_STATE_EXPIRES_AT = '2026-11-28T13:00:00Z';
const checkedAt = SELECTION_STATE_CHECKED_AT, observedAt = '2026-11-28T11:59:00.000Z';
export const selectionEmptyState = () => ({found: false, etag: null, sha256: null, value: null});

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

function addRubDisplayProof(speed) {
  Object.assign(speed, {japanRubPriceDisplayRequired: true, japanRubPriceDisplayPassed: true});
  speed.checks.priceSort.priceDisplay = 'japan-rub-primary-price-v1';
  for (const check of speed.checks.priceSort.checks) check.rubPriceDisplay = Object.fromEntries(
    [['initial', 24], ['final', 48]].map(([name, shown]) => [name, {shown, sourceAttributeOnly: true,
      oneVisibleRubPricePerCard: true, visibleYenPrices: 0, minimumFontPx: 22, minimumFontWeight: 600,
      rubPricesSha256: hash('synthetic RUB:' + check.sort + ':' + name)}]));
}
export function selectionAcceptanceEvidence(reference, nonce, previous, change = () => {}) {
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
    addRubDisplayProof(speed);
    Object.assign(speed, {japanNumericLabelOnlyRequired: true, japanSanctionsUiRequired: true, japanSanctionsUiPassed: true});
    speed.checks.sanctionsUi = {contract: 'japan-sanctions-ui-browser-v1', detail: {
      standalonePowerDuplicateAbsent: true, powerEditorPreserved: true, powerEditorEditable: true,
      powerKind: 'supplier-preview', expectedEditorHp: 150, editorHp: 150, supplierHp: 150,
      supplierPreviewEligible: true,
    }};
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

export async function selectionStateFixture() {
  const values = new Map(), writes = []; let sequence = 0;
  const control = {beforeWrite: null, now: checkedAt};
  const storage = {
    async read(name) { return structuredClone(values.get(name) ?? selectionEmptyState()); },
    async compareAndSwap(name, previous, value) {
      if (control.beforeWrite) await control.beforeWrite(name, previous, value);
      assert.equal((values.get(name) ?? selectionEmptyState()).etag, previous.etag, 'synthetic conditional conflict');
      values.set(name, {found: true, etag: '"selection-test-' + ++sequence + '"', sha256: digest(value), value: structuredClone(value)});
      writes.push({name, previous: structuredClone(previous), value: structuredClone(value)});
    },
  };
  const state = createChinaState({storage, now: () => control.now});
  const owner = {runId: '103', attempt: '1', revision: '1'.repeat(40)}, nonce = 'b'.repeat(32);
  const current = {market: 'china', generationId: 'gen_china_103_1', owner, receiptSha256: hash('synthetic receipt'),
    sourceDescriptorSha256: hash('synthetic source'), generationManifestSha256: hash('synthetic manifest'), sourceCursor: 100,
    sourceObservedAt: observedAt, runtimeSha: SELECTION_CITY_SHARING_RETAINED_RUNTIME,
    pricingRuntimeSha: 'c'.repeat(40), imageId: SELECTION_CITY_SHARING_RETAINED_IMAGE};
  const initialNonce = 'a'.repeat(32), expiresAt = SELECTION_STATE_EXPIRES_AT;
  const initialLease = await state.acquireLease({previous: selectionEmptyState(), owner, nonce: initialNonce, expiresAt});
  const first = await state.commit({lease: initialLease,
    ...await state.reserve({lease: initialLease, previous: selectionEmptyState(), previousIntent: selectionEmptyState(), candidate: current}),
    evidence: selectionAcceptanceEvidence(current, initialNonce)});
  await state.releaseLease({lease: initialLease});
  const lease = await state.acquireLease({previous: await state.read('lease'), owner, nonce, expiresAt});
  const candidate = {...current, runtimeSha: SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF.runtimeSha,
    imageId: 'sha256:' + hash('synthetic selection candidate-image')};
  const staged = await state.reserve({lease, previous: first.accepted, previousIntent: first.intent,
    candidate, transition: 'code-update'});
  return {state, storage, control, writes, owner, nonce, current, candidate, first, lease, staged,
    evidence: selectionAcceptanceEvidence(candidate, nonce, first.accepted)};
}

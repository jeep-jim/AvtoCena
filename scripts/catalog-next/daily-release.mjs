import {priorRemovalB493,verificationRootB493} from './prior-removalB493.mjs';
import {retryHealthRead} from './retry-health-read.mjs';
import {priorRemoval163,verificationRoot163,requireAbsent163} from './prior-removal163.mjs';
import {japanLifecycleFor} from './japan-first-results-select.mjs';
import * as successorNational from './japan-national-successor-scope.mjs';
import {JAPAN_CANDIDATE_WARMUP_POLICY, runJapanCandidateWarmup, checkedJapanCandidateWarmupProof,
  japanCandidateWarmupProofSha256} from './japan-candidate-warmup.mjs';
import {checkedJapanCandidateFailure,japanCandidateFailureFromObservation} from './japan-candidate-diagnostics.mjs';
import {JAPAN_NATIONAL_RUNTIME,japanNationalCodeProducerPassed} from './japan-national-code-scope.mjs';
import {chinaPreparationTransitionPassed} from './management-preparation-runtime.mjs';
import {isCatalogBrandModelProfile,checkedCatalogBrandModelAcceptedPredecessor} from './catalog-brand-model-code-scope.mjs';
import {readCatalogBrandModelFixtures,catalogBrandModelFixtureProofPassed} from './catalog-brand-model-code-browser.mjs';
import {isCatalogRecoveryProfile,checkedCatalogRecoveryAcceptedPredecessor} from './catalog-recovery-code-scope.mjs';
import {isEuropeModelSearchSpeedProfile,checkedEuropeModelSearchSpeedAcceptedPredecessor} from './europe-model-search-speed-code-scope.mjs';
import {isEuropeModelSearchProfile,checkedEuropeModelSearchAcceptedPredecessor} from './europe-model-search-code-scope.mjs';
import {isJapanDrivePageFillEuropeProfile,checkedJapanDrivePageFillEuropeAcceptedPredecessor} from './japan-drive-page-fill-europe-code-scope.mjs';
import {readJapanDrivePageFillEuropeFixtures,japanDrivePageFillEuropeFixtureProofPassed,japanDrivePageFillEuropeLiveEvidencePassed} from './japan-drive-page-fill-europe-code-browser.mjs';
import {EUROPE_LOCAL_CODE_SCOPE, EUROPE_LOCAL_TIMING_POLICY, isEuropeLocalProfile, europeLocalSourceProofPassed, checkedEuropeLocalTarget, checkedEuropeServerTimingObservation} from './europe-code-family.mjs';
import {readEuropeLocalFixtures, europeLocalFixtureProofPassed, europeLocalLiveAcceptancePassed} from './europe-local-code-browser.mjs';
import {isJapanSharedLinksFamilyProfile as isJapanSharedLinksProfile,isJapanDriveFamilyProfile as isJapanDriveProfile,isGeorgiaRecommendationsFamilyProfile as isGeorgiaRecommendationsProfile} from './georgia-gallery-code-scope.mjs';
import {japanDriveLiveAcceptancePassed} from './japan-drive-code-browser.mjs';
import {georgiaRecommendationsLiveAcceptancePassed} from './georgia-recommendations-browser.mjs';
import {japanSharedLinksLiveAcceptancePassed} from './japan-shared-links-code-browser.mjs';
import {GEORGIA_LOCAL_CODE_SCOPE, GEORGIA_LOCAL_TIMING_POLICY, isGeorgiaLocalProfile, georgiaLocalSourceProofPassed, checkedGeorgiaLocalTarget, checkedGeorgiaBundledKnowledgeProof, checkedGeorgiaServerTimingObservation} from './georgia-local-code-scope.mjs';
import {readGeorgiaLocalFixtures, georgiaLocalFixtureProofPassed, georgiaLocalLiveAcceptancePassed} from './georgia-local-code-browser.mjs';
import {GREEN_LOCAL_CODE_SCOPE, GREEN_LOCAL_TIMING_POLICY, isGreenLocalProfile, greenLocalSourceProofPassed, checkedGreenLocalTarget, checkedGreenBundledKnowledgeProof, checkedGreenServerTimingObservation} from './green-local-code-scope.mjs';
import {readGreenLocalFixtures, greenLocalFixtureProofPassed, greenLocalLiveAcceptancePassed} from './green-local-code-browser.mjs';
import {KOREA_LOCAL_CODE_SCOPE, KOREA_LOCAL_TIMING_POLICY, isKoreaLocalProfile, koreaLocalSourceProofPassed, checkedKoreaLocalTarget, checkedKoreaServerTimingObservation} from './korea-local-code-scope.mjs';
import {readKoreaLocalFixtures, koreaLocalFixtureProofPassed, koreaLocalLiveAcceptancePassed} from './korea-local-code-browser.mjs';
import {UAE_LOCAL_CODE_SCOPE, UAE_LOCAL_TIMING_POLICY, isUaeLocalProfile, uaeLocalSourceProofPassed, checkedUaeLocalTarget, checkedUaeServerTimingObservation} from './uae-local-code-scope.mjs';
import {readUaeLocalFixtures, uaeLocalFixtureProofPassed, uaeLocalLiveAcceptancePassed} from './uae-local-code-browser.mjs';
import {isSelectionUsabilityFamilyProfile, isRestoredSharingFamilyProfile, isSelectionSocialPreviewFamilyProfile as isSelectionSocialPreviewProfile, selectionSocialPreviewFamilySourceProofPassed as selectionSocialPreviewSourceProofPassed} from './selection-usability-code-scope.mjs';
import {selectionUsabilityLiveAcceptancePassed} from './selection-usability-live.mjs';
import {isJapanChassisReliabilityFamilyProfile as isJapanChassisReliabilityProfile} from './selection-usability-code-scope.mjs';
import {japanChassisReliabilityLiveAcceptancePassed} from './japan-chassis-reliability-live.mjs';
import {checkedSharingRestorationLiveDiagnostic, SHARING_RESTORATION_LIVE_DIAGNOSTIC_LIMIT} from './sharing-restoration-live-adapter.mjs';
import {readSelectionSocialPreviewFixtures, selectionSocialPreviewFixtureProofPassed} from './selection-social-preview-browser.mjs';
import {japanMiniRelatedCountLiveAcceptancePassed} from './japan-mini-related-count-live.mjs';
import {isJapanMiniRelatedCountProfile, japanMiniRelatedCountSourceProofPassed} from './japan-mini-related-count-code-scope.mjs';
import {readJapanMiniRelatedCountFixtures, japanMiniRelatedCountFixtureProofPassed} from './japan-mini-related-count-browser.mjs';
import {isSelectionCitySharingProfile, selectionCitySharingSourceProofPassed} from './selection-city-sharing-code-scope.mjs';
import {readSelectionCitySharingFixtures, selectionCitySharingFixtureProofPassed} from './selection-city-sharing-browser.mjs';
import {isJapanSanctionsUiProfile, japanSanctionsUiSourceProofPassed} from './japan-sanctions-ui-code-scope.mjs';
import {isStrictNumericCountUiProfile, strictNumericCountUiSourceProofPassed} from './strict-numeric-count-ui-code-scope.mjs';
import {isNumericCountUiProfile, numericCountUiSourceProofPassed} from './numeric-count-ui-code-scope.mjs';
import {isCookieNoticeProfile, cookieNoticeSourceProofPassed} from './cookie-notice-code-scope.mjs';
import {isPrivacyUiProfile, PRIVACY_UI_PROTECTED_EXCEPTIONS, privacyUiSourceProofPassed} from './privacy-ui-code-scope.mjs';
import {isJapanUiPhotoProfile, japanUiPhotoSourceProofPassed} from './japan-ui-photo-code-scope.mjs';
import fs from 'node:fs/promises';
import {japanCatalogUiAcceptancePassed} from './japan-catalog-ui-browser.mjs';
import {constants as fsConstants, createReadStream, createWriteStream} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {pipeline} from 'node:stream/promises';
import {createGzip} from 'node:zlib';
import {types} from 'node:util';
import {verifyFrozenSpeedBaselines} from '../verify-frozen-speed-baselines.mjs';
import {verifyServingCompatibility, servingPricingCompatibilityPassed} from './serving-compatibility.mjs';
import {createPrivateChinaGenerationStorage} from './generation-storage.mjs';
import {createPrivateChinaImageStorage, checkedChinaImageStorageFailure} from './image-storage.mjs';
import {restorePrivateChinaGeneration} from './private-generation.mjs';
import {openChinaSshSession, checkedServerSpeedReport, checkedHomePhaseTimingReport, checkedJapanServerTimingObservation,
  checkedTerminalAppImageCleanupReport, terminalAppImageCleanupPending,
  terminalAppImageCleanupFailureDiagnostic} from './release-ssh.mjs';
import {verifyChinaPhotoCodeRuntime} from './photo-code-scope.mjs';
import {verifyChinaImageStorageProof} from './build-release-image.mjs';
import {CRM_CHINA_CODE_SCOPE, CRM_CHINA_PROTECTED_EXCEPTIONS} from './crm-china-code-scope.mjs';
import {CRM_JAPAN_PHOTO_CODE_SCOPE} from './crm-japan-photo-code-scope.mjs';
import {JAPAN_PAGINATION_CODE_SCOPE} from './japan-pagination-code-scope.mjs';
import {JAPAN_STABILITY_CODE_SCOPE, japanPowerOrderRequired, japanSourceNamesRequired, japanBrandDirectoryRequired, japanPriceSortRequired, japanExactCountRequired,
  japanSourceBoundedIncrementalRequired, japanLiteralFamilyRequired, japanSourceBoundedAcceptancePassed,
  japanSourceCountRequired, japanSourceCountAcceptancePassed, japanCountAcceptance,
  japanA4Power160ContinuationRequired, japanA4Power160ContinuationAcceptancePassed,
  japanSourcePriceOrderRequired, japanSourcePriceOrderAcceptancePassed, japanSourceSelectionRequired, japanSourceSelectionAcceptancePassed, japanNumericCountRequired, japanNumericLabelOnlyRequired, japanSanctionsUiRequired, japanSanctionsUiAcceptancePassed,
  japanRubPriceDisplayRequired, japanRubPriceDisplayAcceptancePassed,
  JAPAN_OBSERVED_TIMING_POLICY, japanObservedTimingRequired} from './japan-stability-code-scope.mjs';
import {checkedCrmChinaManifestProof, checkedCrmChinaEvidence, verifyCrmChinaUnauthorizedAccess} from './crm-china-status-proof.mjs';
import {readJapanPhotoRetryFixture, checkedJapanPhotoRetryEvidence} from './japan-photo-retry-proof.mjs';
import {readJapanPaginationFixture} from './japan-pagination-fixture.mjs';
import {readJapanFilterDirectoryFixture} from './japan-filter-directory-proof.mjs';
import {validateChinaGenerationReference, validateChinaAcceptedState, validateChinaPublicationIntent,
  validateChinaCodeTransition, inspectChinaPublicationState, checkedChinaStateStorageFailure} from './china-state.mjs';

const CALCULATION = '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90';
const HASH = /^[a-f0-9]{64}$/;
// An operating-space policy floor, not an estimate of Docker overhead. Image
// content-store and unpacked-snapshot bytes are reserved separately below.
const CODE_DISK_OPERATING_RESERVE = 2 * 1024 ** 3;
const JAPAN_BROWSER_REPORT_LIMIT = 256 * 1024;
const JAPAN_BROWSER_DETAILS_LIMIT = 512 * 1024;
const JAPAN_BROWSER_CODE_SCOPES = new Set(['catalog-japan-recovery-v1', 'catalog-japan-completion-v1',
  'catalog-japan-completion-v2', 'catalog-japan-usability-v1', JAPAN_PAGINATION_CODE_SCOPE, JAPAN_STABILITY_CODE_SCOPE]);
const names = Object.freeze(['GENERATION.json', 'details.sqlite', 'query.sqlite', 'FILTER_SEMANTICS.json',
  'FX_RECEIPT.json', 'RECONCILIATION.json', 'DISPOSITIONS.ndjson']);
const need = (value, code) => { if (!value) throw Error('china_daily_release_' + code); };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

// A failed child never supplies acceptance evidence. Narrow its local report
// to a closed phase name before the temporary browser directory is removed.
const chinaBrowserStages = new Set(['homepage', 'homepage_api', 'general_power_catalog', 'model_city_catalog',
  'model_city_detail', 'back_to_filters', 'release_after']);
const chinaBrowserReasons = new Set(['check_failed', 'release_changed', 'home_response', 'section_ambiguous',
  'section_count', 'section_ids', 'card_context', 'card_price', 'filtered_power', 'visible_power_hp',
  'visible_power_kw', 'visible_certified_power', 'home_duplicate_id', 'home_api_response', 'home_api_authority',
  'home_api_ids', 'home_api_generation', 'home_api_price', 'general_response', 'general_power_control',
  'model_city_response', 'priced_detail_sample', 'detail_city_context', 'detail_id', 'detail_price',
  'visible_detail_price', 'back_url', 'back_filter_make', 'back_filter_model', 'back_filter_city']);

async function observeChinaBrowserFailure(file, candidate, nonce, speedRaw, progress) {
  try {
    const result = JSON.parse(await readBoundedRegularFile(file, 256 * 1024));
    const {checks, error} = result;
    if (result.version !== 1 || result.kind !== 'china-browser-details-v1' || result.passed !== false
      || result.phase !== 'after_existing_speed_gate' || result.explicitMutationActions !== 0 || result.explicitSupplierRequests !== 0
      || result.release !== candidate.runtimeSha || result.nonce !== nonce
      || result.generationManifestSha256 !== candidate.generationManifestSha256 || result.precedingSpeedReportSha256 !== hash(speedRaw)
      || !Array.isArray(checks) || ![1, 2].includes(checks.length) || checks[0]?.width !== 390
      || (checks.length === 2 && (checks[0].releaseAfterMatched !== true || checks[1]?.width !== 1280))
      || checks.at(-1).releaseAfterMatched === true || !chinaBrowserStages.has(error?.stage)
      || typeof error.timeout !== 'boolean' || typeof error.code !== 'string' || !error.code.startsWith('china_browser_')) return;
    const reason = error.code.slice('china_browser_'.length);
    if (!chinaBrowserReasons.has(reason)) return;
    await progress('release_browser_' + checks.at(-1).width + '_' + error.stage + '_' + (error.timeout ? 'timeout' : reason));
  } catch { /* Missing, malformed or unreadable diagnostics cannot alter rollback. */ }
}

async function readBoundedRegularFile(file, limit) {
  const handle = await fs.open(file, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW | fsConstants.O_NONBLOCK);
  try {
    const stat = await handle.stat();
    need(stat.isFile() && stat.size > 0 && stat.size <= limit, 'sharing_restoration_diagnostic_size');
    const raw = Buffer.alloc(limit + 1);
    let length = 0;
    while (length < raw.length) {
      const {bytesRead} = await handle.read(raw, length, raw.length - length, length);
      if (bytesRead === 0) break;
      length += bytesRead;
    }
    need(length === stat.size && length <= limit, 'sharing_restoration_diagnostic_size');
    return raw.subarray(0, length);
  } finally { await handle.close(); }
}

/** A diagnostic never grants acceptance or replaces the original gate failure. */
export async function preserveSharingRestorationLiveDiagnostic({root, diagnosticPath, mainReportPath, expected}) {
  try {
    const mainRaw = await readBoundedRegularFile(mainReportPath, JAPAN_BROWSER_REPORT_LIMIT);
    const diagnosticRaw = await readBoundedRegularFile(diagnosticPath, SHARING_RESTORATION_LIVE_DIAGNOSTIC_LIMIT);
    const diagnostic = checkedSharingRestorationLiveDiagnostic(JSON.parse(diagnosticRaw), {
      ...expected, mainReportSha256:hash(mainRaw), mainReportBytes:mainRaw.length,
    });
    const sanitized = Buffer.from(JSON.stringify(diagnostic) + '\n');
    need(sanitized.length <= SHARING_RESTORATION_LIVE_DIAGNOSTIC_LIMIT, 'sharing_restoration_diagnostic_size');
    await fs.writeFile(path.join(root, 'catalog-next-sharing-restoration-live-diagnostic.json'), sanitized,
      {flag:'wx', mode:0o600});
    return true;
  } catch { return false; }
}

/** Only finite metadata may survive an unbound report. No observed header,
 * error, URL, response body or arbitrary child output is copied here. */
export function japanBrowserBindingFailureDiagnostic(raw, {expected, childExitCode, startedAt, finishedAt, observedTiming = false}) {
  const limit = observedTiming === true ? JAPAN_BROWSER_REPORT_LIMIT : 128 * 1024;
  const fields = ['version', 'kind', 'codeScope', 'countAcceptance', 'release', 'nonce',
    'generationManifestSha256', 'oracleSha256', 'checkedAtValid', 'checkedAtAfterStart', 'checkedAtNotFuture'];
  const headerMatches = Object.fromEntries(fields.map(key => [key, null]));
  const time = value => Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000 ? value : null;
  let reason = 'size', json = 'not_checked';
  if (Buffer.isBuffer(raw) && raw.length <= limit) {
    let report;
    try { report = JSON.parse(raw); json = 'parsed'; }
    catch { json = 'invalid'; reason = 'json'; }
    if (json === 'parsed') {
      reason = 'header';
      let checkedAt = NaN;
      try { checkedAt = Date.parse(report?.checkedAt); } catch {}
      Object.assign(headerMatches, {
        version: report?.version === 1, kind: report?.kind === 'catalog-japan-browser-v1',
        codeScope: report?.codeScope === expected.codeScope,
        countAcceptance: report?.countAcceptance === expected.countAcceptance,
        release: report?.release === expected.release, nonce: report?.nonce === expected.nonce,
        generationManifestSha256: report?.generationManifestSha256 === expected.generationManifestSha256,
        oracleSha256: report?.oracleSha256 === expected.oracleSha256,
        checkedAtValid: Number.isFinite(checkedAt),
        checkedAtAfterStart: Number.isFinite(checkedAt) && checkedAt >= startedAt,
        checkedAtNotFuture: Number.isFinite(checkedAt) && checkedAt <= finishedAt,
      });
    }
  }
  return {version: 1, kind: 'japan-browser-binding-failure-v1', reason,
    reportBytes: Buffer.isBuffer(raw) ? raw.length : null, reportLimitBytes: limit,
    reportSha256: Buffer.isBuffer(raw) && raw.length <= limit ? hash(raw) : null,
    json, headerMatches,
    childExitCode: Number.isSafeInteger(childExitCode) && Math.abs(childExitCode) <= 2147483647 ? childExitCode : null,
    startedAtMs: time(startedAt), finishedAtMs: time(finishedAt),
    elapsedMs: time(startedAt) !== null && time(finishedAt) !== null && finishedAt >= startedAt ? finishedAt - startedAt : null};
}

const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const equal = (a, b) => JSON.stringify(ordered(a)) === JSON.stringify(ordered(b));
const digest = value => hash(JSON.stringify(ordered(value)));
const sameFile = (a, b) => a.dev === b.dev && a.ino === b.ino && a.size === b.size
  && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;
async function seal(filename) {
  const before = await fs.lstat(filename);
  need(before.isFile() && !before.isSymbolicLink() && before.nlink === 1, 'file_type');
  const sum = createHash('sha256'); let size = 0;
  for await (const bytes of createReadStream(filename)) { size += bytes.length; sum.update(bytes); }
  need(size === before.size && sameFile(before, await fs.lstat(filename)), 'file_changed');
  return {bytes: size, sha256: sum.digest('hex')};
}
async function pack(filename, directory, name) {
  const raw = await seal(filename), packed = path.join(directory, name + '.gz');
  await pipeline(createReadStream(filename), createGzip({level: 6}), createWriteStream(packed, {mode: 0o600, flags: 'wx'}));
  const compressed = await seal(packed);
  need(equal(raw, await seal(filename)), 'pack_changed');
  return {packed, descriptor: {name, ...raw, compressedBytes: compressed.bytes, compressedSha256: compressed.sha256}};
}
async function runChild({root, script, args = [], env, cwd, timeout = 600000}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, 'scripts/run-node-with-resources.mjs'),
      '--import', pathToFileURL(path.join(root, 'node_modules/tsx/dist/loader.mjs')).href, script, ...args],
    {cwd, env, stdio: ['ignore', 'pipe', 'pipe']});
    // Only bound, parsed aggregate reports may leave this process. A child
    // exception can contain private paths or a commercial record.
    child.stdout.on('data', () => {}); child.stderr.on('data', () => {});
    const timer = setTimeout(() => { child.kill('SIGTERM'); reject(Error('china_daily_release_child_timeout')); }, timeout);
    child.once('error', () => { clearTimeout(timer); reject(Error('china_daily_release_child_start')); });
    child.once('close', code => { clearTimeout(timer); resolve(code); });
  });
}
export async function checkedChinaDailyReleaseHealth(runtimeSha) {
  const signal = AbortSignal.timeout(15000);
  let response, value;
  try { response = await fetch('https://avtocena.com/api/health', {cache: 'no-store', signal}); }
  catch { throw Error('china_daily_release_health_' + (signal.aborted ? 'timeout' : 'transport')); }
  need(response.ok, 'health_status');
  try { value = await response.json(); }
  catch { throw Error('china_daily_release_health_' + (signal.aborted ? 'timeout' : 'json')); }
  need(value !== null && typeof value === 'object' && !Array.isArray(value)
    && value.ok === true && value.releaseSha === runtimeSha && value.calculationVersion === CALCULATION, 'health_identity');
}
function decode(value, limit = 256 * 1024) {
  need(typeof value === 'string' && value.length <= (limit === 256 * 1024 ? 350000 : 4 * Math.ceil(limit / 3)), 'receipt_size');
  const bytes = Buffer.from(value, 'base64');
  need(bytes.length > 0 && bytes.length <= limit && bytes.toString('base64') === value, 'receipt_encoding');
  return bytes;
}

/** Authenticated host bytes remain private to the controller. The existing
 * immutable manifest/oracle and all seven local files must match the accepted
 * reference. Only the candidate UI revision may change in the reused oracle. */
const europePreservedTargets = value => ({
  preservedKoreaTarget:checkedKoreaLocalTarget(value.preservedKoreaTarget),
  preservedUaeTarget:checkedUaeLocalTarget(value.preservedUaeTarget),
  preservedGreenTarget:checkedGreenLocalTarget(value.preservedGreenTarget),
  preservedGeorgiaTarget:checkedGeorgiaLocalTarget(value.preservedGeorgiaTarget),
});
const europePreservedPassed = Object.freeze(['retainedKoreaPointerPassed','retainedUaePointerPassed',
  'retainedGreenPointerPassed','retainedGeorgiaPointerPassed']);
export function checkedChinaCodePreflight(value, previous, runtimeSha, {includeManifestBytes = false, includeKorea = false, includeUae = false, includeEurope = false, includeGreen = false, includeGeorgia = false} = {}) {
  const current = validateChinaGenerationReference(previous, {requireAccepted: true});
  need(value && HASH.test(value.previousPlanSha256 ?? '') && HASH.test(value.previousOracleSha256 ?? '')
    && /^[a-f0-9]{40}$/.test(runtimeSha ?? '') && runtimeSha !== current.runtimeSha, 'code_preflight');
  need(Array.isArray(value.generationFiles) && value.generationFiles.length === names.length
    && new Set(value.generationFiles.map(row => row?.name)).size === names.length
    && value.generationFiles.every(row => row && names.includes(row.name)
      && Number.isSafeInteger(row.bytes) && row.bytes > 0 && HASH.test(row.sha256 ?? '')
      && Number.isSafeInteger(row.compressedBytes) && row.compressedBytes > 0
      && HASH.test(row.compressedSha256 ?? '')), 'code_files');
  need(Number.isSafeInteger(value.generationBytes) && value.generationBytes > 0
    && value.generationBytes === value.generationFiles.reduce((total, row) => total + row.bytes, 0)
    && Number.isSafeInteger(value.availableDiskBytes) && value.availableDiskBytes >= 0, 'code_capacity_observation');
  const manifestRaw = decode(value.generationManifestBase64), oldOracleRaw = decode(value.acceptanceBase64);
  need(hash(manifestRaw) === current.generationManifestSha256
    && hash(oldOracleRaw) === value.previousOracleSha256, 'code_content_hash');
  const generation = JSON.parse(manifestRaw), oracle = JSON.parse(oldOracleRaw);
  need(generation.kind === 'china-local-generation-v1' && generation.market === 'china'
    && generation.generationId === current.generationId && generation.runtimeSha === current.pricingRuntimeSha
    && generation.prepared === true && generation.source?.supplierLatestVerified === true
    && generation.source.cursor === current.sourceCursor && generation.source.sourceObservedAt === current.sourceObservedAt
    && Number.isSafeInteger(generation.rows) && generation.rows > 0, 'code_manifest');
  need(value.generationFiles.find(row => row.name === 'GENERATION.json').sha256 === current.generationManifestSha256
    && value.generationFiles.find(row => row.name === 'GENERATION.json').bytes === manifestRaw.length, 'code_manifest_file');
  need(oracle.version === 1 && oracle.kind === 'local-native-reader-http-expectations-v1'
    && oracle.runtimeSha === current.runtimeSha && oracle.pricingRuntimeSha === current.pricingRuntimeSha
    && oracle.expectedGeneration === current.generationId && oracle.generationManifestSha256 === current.generationManifestSha256
    && oracle.syntheticExpectations === true && oracle.httpVerified === false
    && Array.isArray(oracle.cases) && oracle.cases.length >= 8 && oracle.cases.length <= 32
    && oracle.cases.every(row => typeof row?.name === 'string'
      && typeof row.path === 'string' && row.path.startsWith('/api/catalog/search?') && row.path.length <= 4096
      && Number.isSafeInteger(row.total) && row.total >= 0 && Array.isArray(row.ids) && row.ids.length <= 24
      && row.ids.every(id => /^[a-f0-9]{24}$/.test(id)) && Array.isArray(row.totalRub)
      && row.totalRub.length === row.ids.length && row.totalRub.every(price => price === null || Number.isFinite(price) && price >= 0)), 'code_oracle');
  if(includeGeorgia)need(value.georgiaBundledKnowledge?.imageId===current.imageId,'georgia_knowledge_retained_image');
  return {previousPlanSha256: value.previousPlanSha256, previousOracleSha256: value.previousOracleSha256,
    generationBytes: value.generationBytes, availableDiskBytes: value.availableDiskBytes,
    generationFiles: value.generationFiles.map(row => ({...row})), generation,
    ...(includeManifestBytes ? {generationManifestBytes: manifestRaw} : {}),
    ...(includeKorea ? {koreaTarget:checkedKoreaLocalTarget(value.koreaTarget)} : {}),
    ...(includeEurope ? {europeTarget:checkedEuropeLocalTarget(value.europeTarget),...europePreservedTargets(value)} : {}),
    ...(includeUae ? {uaeTarget:checkedUaeLocalTarget(value.uaeTarget),
      preservedKoreaTarget:checkedKoreaLocalTarget(value.preservedKoreaTarget)} : {}),
    ...(includeGeorgia ? {georgiaTarget:checkedGeorgiaLocalTarget(value.georgiaTarget),
      preservedKoreaTarget:checkedKoreaLocalTarget(value.preservedKoreaTarget),
      preservedGreenTarget:checkedGreenLocalTarget(value.preservedGreenTarget),
      preservedUaeTarget:checkedUaeLocalTarget(value.preservedUaeTarget),
      georgiaBundledKnowledge:checkedGeorgiaBundledKnowledgeProof(value.georgiaBundledKnowledge)} : {}),
    ...(includeGreen ? {greenTarget:checkedGreenLocalTarget(value.greenTarget),
      preservedKoreaTarget:checkedKoreaLocalTarget(value.preservedKoreaTarget),
      preservedUaeTarget:checkedUaeLocalTarget(value.preservedUaeTarget),
      greenBundledKnowledge:checkedGreenBundledKnowledgeProof(value.greenBundledKnowledge)} : {}),
    oracle: {...oracle, runtimeSha}};
}

/** Production SSH adapter for data-only updates of the already accepted image.
 * Test substitutions are in-process capabilities, never workflow inputs/env.
 * The first-release controller is neither imported nor modified. */
export function createChinaDailyRelease({root, servingRoot, pricingPlan,preparationPlan = pricingPlan, servingPlan, controllerSha, runnerTemp,
  environment = process.env, capabilities = {}, onProgress = () => {}}) {
  const defaults = {verifyCompatibility: verifyServingCompatibility, verifyBaselines: verifyFrozenSpeedBaselines,
    verifyCodeCompatibility: verifyChinaPhotoCodeRuntime,
    generationStorage: owner => createPrivateChinaGenerationStorage({owner, environment}),
    imageStorage: options => createPrivateChinaImageStorage({...options, environment}),
    openSession: openChinaSshSession, runChild, health: sha => retryHealthRead(checkedChinaDailyReleaseHealth, sha), verifyCrmAccess: verifyCrmChinaUnauthorizedAccess,
    async inspectSavedActiveStabilityFailure({env}) {
      const {inspectSavedActiveStabilityFailure} = await import('./japan-usability-saved-failure-20261126.mjs');
      return inspectSavedActiveStabilityFailure({env: {
        REGCLOUD_S3_ACCESS_KEY_ID: env.YC_OBJECT_STORAGE_ACCESS_KEY_ID,
        REGCLOUD_S3_SECRET_ACCESS_KEY: env.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY,
      }});
    },
    async checkControl() {
      need(environment.JSON_STORAGE_DRIVER === 'object', 'storage_driver');
      const [{getJsonStorage}, {assertChinaFeedControl}] = await Promise.all([
        import('../../apps/web/lib/data.ts'), import('./refresh-china-source.mjs')]);
      assertChinaFeedControl(await getJsonStorage().readJson('catalog/operations/collection-controls-v1.json', null));
    }};
  need(capabilities && Object.keys(capabilities).every(key => Object.hasOwn(defaults, key) && typeof capabilities[key] === 'function'), 'capabilities');
  const use = {...defaults, ...capabilities}, privateKey = environment.SSH_PRIVATE_KEY;
  need([root, servingRoot, runnerTemp].every(value => typeof value === 'string' && path.isAbsolute(value))
    && /^[a-f0-9]{40}$/.test(controllerSha ?? '') && typeof onProgress === 'function', 'arguments');
  const verifyRuntime = async () => {
    use.verifyBaselines(root);
    const result = await use.verifyCompatibility({runtimeRoot: servingRoot, servingPlan, pricingPlan});
    need(result.runtimeSha === servingPlan.runtimeSha && result.pricingRuntimeSha === pricingPlan.runtimeSha
      && servingPricingCompatibilityPassed(result, servingPlan), 'runtime_binding');
  };
  const progress = phase => onProgress({phase, market: 'china', applicationBuilds: 0});
  const childEnv = () => ({PATH: environment.PATH, NODE_ENV: 'production', JSON_STORAGE_DRIVER: 'local', TZ: 'Asia/Krasnoyarsk'});
  async function stop(session) { if (session) await session.abort(); }

  async function stage(mode, {candidate, previous, nonce, assertAuthority}) {
    const codeUpdate = mode === 'code-update';
    const lifecycle = codeUpdate && servingPlan.runtimeSha === japanLifecycleFor(servingPlan?.runtimeSha).JAPAN_NATIONAL_RUNTIME;
    const successor = lifecycle || codeUpdate && servingPlan.runtimeSha === successorNational.JAPAN_NATIONAL_RUNTIME;
    const national = successor || codeUpdate && servingPlan.runtimeSha === JAPAN_NATIONAL_RUNTIME;
    const korea = codeUpdate && isKoreaLocalProfile(servingPlan);
    const uae = codeUpdate && isUaeLocalProfile(servingPlan);
    const europe = codeUpdate && !successor && isEuropeLocalProfile(servingPlan);
    const japanPageFillEurope=codeUpdate&&!successor&&(isJapanDrivePageFillEuropeProfile(servingPlan)||isEuropeModelSearchProfile(servingPlan)||isEuropeModelSearchSpeedProfile(servingPlan)||isCatalogRecoveryProfile(servingPlan)||isCatalogBrandModelProfile(servingPlan));
    const japanPageFillFixtures = successor || japanPageFillEurope;
    const georgia = codeUpdate && isGeorgiaLocalProfile(servingPlan);
    const green = codeUpdate && isGreenLocalProfile(servingPlan);
    const observedJapanTiming = successor || codeUpdate && japanObservedTimingRequired(servingPlan);
    const observedTiming = europe || georgia || green || uae || korea || observedJapanTiming;
    const timingPolicy = europe ? EUROPE_LOCAL_TIMING_POLICY : georgia ? GEORGIA_LOCAL_TIMING_POLICY : green ? GREEN_LOCAL_TIMING_POLICY : uae ? UAE_LOCAL_TIMING_POLICY : korea ? KOREA_LOCAL_TIMING_POLICY : JAPAN_OBSERVED_TIMING_POLICY;
    // This exact modern successor retains its reviewed source/fixture lineage
    // and uses the current drive/shared-link functional checks below. Older
    // stability profiles retain their original browser contract unchanged.
    const stabilityCodeUpdate = codeUpdate && !successor && servingPlan.codeScope === JAPAN_STABILITY_CODE_SCOPE;
    const paginationCodeUpdate = codeUpdate && (servingPlan.codeScope === JAPAN_PAGINATION_CODE_SCOPE || stabilityCodeUpdate);
    const photoRetryCodeUpdate = codeUpdate && (servingPlan.codeScope === CRM_JAPAN_PHOTO_CODE_SCOPE || paginationCodeUpdate);
    const crmCodeUpdate = codeUpdate && (servingPlan.codeScope === CRM_CHINA_CODE_SCOPE || photoRetryCodeUpdate);
    const crmProtectedException = codeUpdate && [CRM_CHINA_CODE_SCOPE, CRM_JAPAN_PHOTO_CODE_SCOPE].includes(servingPlan.codeScope);
    candidate = validateChinaGenerationReference(candidate);
    need(!candidate.proof && previous?.found === true && typeof assertAuthority === 'function'
      && /^[a-f0-9]{32}$/.test(nonce ?? ''), 'stage_arguments');
    const prior = validateChinaAcceptedState(previous.value);
    need(prior.current && prior.pending === null && /^"[^"\x00-\x20\x7f]{1,250}"$/.test(previous.etag ?? '')
      && digest(prior) === previous.sha256, 'previous_state');
    if (codeUpdate) {
      validateChinaCodeTransition(candidate, prior.current);
      need(candidate.runtimeSha === servingPlan.runtimeSha && prior.current.runtimeSha === servingPlan.retainedRuntime
        && (national ? (lifecycle ? japanLifecycleFor(servingPlan?.runtimeSha).japanNationalCodeProducerPassed(servingPlan, prior.current) : successor ? successorNational.japanNationalCodeProducerPassed(servingPlan, prior.current) : japanNationalCodeProducerPassed(servingPlan, prior.current))
          && pricingPlan.runtimeSha === servingPlan.pricingRuntimeSha && pricingPlan.runtimeTree === servingPlan.pricingRuntimeTree
          : candidate.pricingRuntimeSha === pricingPlan.runtimeSha), 'code_plan');
      const checked = await use.verifyCodeCompatibility({runtimeRoot: servingRoot, servingPlan, pricingPlan});
      need(checked.frozenHttpOracleReusable === true && checked.retainedRuntime === prior.current.runtimeSha, 'code_scope');
    } else need(candidate.runtimeSha === servingPlan.runtimeSha
      && chinaPreparationTransitionPassed(prior.current,candidate,preparationPlan),'retained_image');
    const guard = async () => { await assertAuthority(); await use.checkControl(); };
    if(codeUpdate&&isCatalogBrandModelProfile(servingPlan))checkedCatalogBrandModelAcceptedPredecessor(prior.current);
    else if(codeUpdate&&isCatalogRecoveryProfile(servingPlan))checkedCatalogRecoveryAcceptedPredecessor(prior.current);
    else if(codeUpdate&&isEuropeModelSearchSpeedProfile(servingPlan))checkedEuropeModelSearchSpeedAcceptedPredecessor(prior.current);
    else if(codeUpdate&&isEuropeModelSearchProfile(servingPlan))checkedEuropeModelSearchAcceptedPredecessor(prior.current);
    else if(japanPageFillEurope)checkedJapanDrivePageFillEuropeAcceptedPredecessor(prior.current);
    await verifyRuntime();
    if(codeUpdate&&isCatalogBrandModelProfile(servingPlan))await readCatalogBrandModelFixtures({runtimeRoot:servingRoot,plan:servingPlan});
    await guard(); await use.health(prior.current.runtimeSha);
    const temporary = await fs.realpath(runnerTemp), directory = await fs.mkdtemp(path.join(temporary, 'china-daily-release-'));
    let session, activated = false, closed = false, acceptedReceiptSha256;
    try {
      let codePreflight, codeImageStorageProof, codeImageArchiveBytes, files, oracle, crmManifestProof, crmBinding;
      // The frozen candidate's offline browser fixture ran before its image
      // build. Missing/failed evidence stops this exact scope before host contact.
      if (korea) await readKoreaLocalFixtures({runtimeRoot:servingRoot,plan:servingPlan});
      if (uae) await readUaeLocalFixtures({runtimeRoot:servingRoot,plan:servingPlan});
      if (europe || successor) await readEuropeLocalFixtures({runtimeRoot:servingRoot,plan:servingPlan});
      if (japanPageFillFixtures) await readJapanDrivePageFillEuropeFixtures({runtimeRoot:servingRoot,plan:servingPlan});
      if (georgia) await readGeorgiaLocalFixtures({runtimeRoot:servingRoot,plan:servingPlan});
      if (green) await readGreenLocalFixtures({runtimeRoot:servingRoot,plan:servingPlan});
      if (paginationCodeUpdate) await readJapanPaginationFixture(path.join(temporary, 'japan-pagination24-browser-report.json'),
        {requirePowerOrder: japanPowerOrderRequired(servingPlan)});
      if (stabilityCodeUpdate) await readJapanFilterDirectoryFixture(path.join(temporary, 'japan-filter-directory-browser-report.json'),
        {requireSourceNames: japanSourceNamesRequired(servingPlan), requireVisibleFallback: japanBrandDirectoryRequired(servingPlan),
          requireLiteralFamily: japanLiteralFamilyRequired(servingPlan)});
      const photoRetryFixture = photoRetryCodeUpdate
        ? await readJapanPhotoRetryFixture(path.join(temporary, 'japan-photo-retry-browser-report.json'),
          {recoveryRequired: isJapanUiPhotoProfile(servingPlan) || isCookieNoticeProfile(servingPlan) || isNumericCountUiProfile(servingPlan) || isStrictNumericCountUiProfile(servingPlan) || isJapanSanctionsUiProfile(servingPlan) || isSelectionCitySharingProfile(servingPlan) || isJapanMiniRelatedCountProfile(servingPlan) || isSelectionSocialPreviewProfile(servingPlan)}) : null;
      const oraclePath = path.join(directory, 'acceptance.json');
      if (codeUpdate) {
        await guard(); await progress('code_verify_accepted_host_files');
        session = await use.openSession({root, directory, privateKey, ...(successor ? {captureSshPeer:true} : {})});
        codePreflight = checkedChinaCodePreflight(await session.call('code_preflight', {previousAccepted: previous,
          ...(europe||successor?{europeLocal:true}:{}),...(korea?{koreaLocal:true}:{}),...(uae?{uaeLocal:true}:{}),...(green?{greenLocal:true}:{}),...(georgia?{georgiaLocal:true}:{})}),
          prior.current, candidate.runtimeSha, {includeManifestBytes: crmCodeUpdate,includeKorea:korea,includeUae:uae,includeEurope:europe||successor,includeGreen:green,includeGeorgia:georgia});
        oracle = codePreflight.oracle;
        await fs.writeFile(oraclePath, JSON.stringify(oracle) + '\n', {mode: 0o600, flag: 'wx'});
        if (crmCodeUpdate) {
          await guard(); await progress('code_crm_manifest');
          const manifestDirectory = path.join(directory, 'crm-status-generation');
          await fs.mkdir(manifestDirectory, {mode: 0o700});
          await fs.writeFile(path.join(manifestDirectory, 'GENERATION.json'), codePreflight.generationManifestBytes,
            {mode: 0o400, flag: 'wx'});
          crmBinding = {runtimeSha: candidate.runtimeSha, pricingRuntimeSha: candidate.pricingRuntimeSha,
            generationManifestSha256: candidate.generationManifestSha256, generationId: candidate.generationId,
            sourceObservedAt: candidate.sourceObservedAt, rows: codePreflight.generation.rows};
          const bindingPath = path.join(directory, 'crm-status-binding.json'), proofPath = path.join(directory, 'crm-manifest-proof.json');
          await fs.writeFile(bindingPath, JSON.stringify(crmBinding) + '\n', {mode: 0o600, flag: 'wx'});
          need(await use.runChild({root, script: path.join(root, 'scripts/catalog-next/crm-china-status-proof.mjs'),
            args: ['--manifest', servingRoot, manifestDirectory, bindingPath, proofPath], env: childEnv(), cwd: directory}) === 0,
          'crm_manifest_failed');
          const proofRaw = await fs.readFile(proofPath);
          need(proofRaw.length <= 16 * 1024, 'crm_manifest_size');
          crmManifestProof = checkedCrmChinaManifestProof(JSON.parse(proofRaw), crmBinding);
          await guard(); await verifyRuntime();
        }
        const imageDirectory = path.join(temporary, 'china-release-build');
        const receiptPath = path.join(imageDirectory, 'image-receipt.json'), imagePath = path.join(imageDirectory, 'image.tar');
        const imageReceiptRaw = await fs.readFile(receiptPath), imageReceipt = JSON.parse(imageReceiptRaw), image = await seal(imagePath);
        need(imageReceipt.version === 1 && imageReceipt.kind === 'china-runtime-image-v1'
          && (imageReceipt.codeScope ?? 'catalog-photo-recovery-v1') === (servingPlan.codeScope ?? 'catalog-photo-recovery-v1')
          && imageReceipt.runtimeSha === candidate.runtimeSha && imageReceipt.runtimeTree === servingPlan.runtimeTree
          && imageReceipt.retainedRuntime === prior.current.runtimeSha && imageReceipt.runtimeDiffSha256 === servingPlan.runtimeDiffSha256
          && imageReceipt.pricingRuntimeSha === pricingPlan.runtimeSha && imageReceipt.imageId === candidate.imageId
          && (!national || imageReceipt.pricingRuntimeTree === pricingPlan.runtimeTree)
          && imageReceipt.acceptancePolicy === servingPlan.acceptancePolicy
          && imageReceipt.countAcceptance === servingPlan.countAcceptance
          && imageReceipt.sha256 === image.sha256 && imageReceipt.bytes === image.bytes
          && Number.isSafeInteger(imageReceipt.imageUnpackedBytes) && imageReceipt.imageUnpackedBytes > 0
          && imageReceipt.archiveRoundTripVerified === true && imageReceipt.privateDataIncluded === false
          && imageReceipt.protectedPathsUnchanged === true && servingPricingCompatibilityPassed(imageReceipt.servingCompatibility, servingPlan),
        'code_image');
        if (korea) {
          need(koreaLocalSourceProofPassed(imageReceipt.koreaLocalReviewedSource,servingPlan)
            && koreaLocalFixtureProofPassed(imageReceipt.koreaLocalFixtures,servingPlan), 'korea_image_scope');
          need(equal(await readKoreaLocalFixtures({runtimeRoot:servingRoot,plan:servingPlan}),imageReceipt.koreaLocalFixtures), 'korea_fixture_binding');
        } else need(!Object.hasOwn(imageReceipt,'koreaLocalReviewedSource') && !Object.hasOwn(imageReceipt,'koreaLocalFixtures'), 'korea_image_scope');
        if (europe || successor) {
          need(europeLocalSourceProofPassed(imageReceipt.europeLocalReviewedSource,servingPlan)
            && europeLocalFixtureProofPassed(imageReceipt.europeLocalFixtures,servingPlan), 'europe_image_scope');
          need(equal(await readEuropeLocalFixtures({runtimeRoot:servingRoot,plan:servingPlan}),imageReceipt.europeLocalFixtures), 'europe_fixture_binding');
        } else need(!Object.hasOwn(imageReceipt,'europeLocalReviewedSource') && !Object.hasOwn(imageReceipt,'europeLocalFixtures'), 'europe_image_scope');
        if(isCatalogBrandModelProfile(servingPlan)){
          need(catalogBrandModelFixtureProofPassed(imageReceipt.catalogBrandModelFixtures,servingPlan),'catalog_brand_model_image_scope');
          need(equal(await readCatalogBrandModelFixtures({runtimeRoot:servingRoot,plan:servingPlan}),imageReceipt.catalogBrandModelFixtures),'catalog_brand_model_fixture_binding');
        }else need(!Object.hasOwn(imageReceipt,'catalogBrandModelFixtures'),'catalog_brand_model_image_scope');
        if(japanPageFillFixtures){
          need(japanDrivePageFillEuropeFixtureProofPassed(imageReceipt.japanDrivePageFillEuropeFixtures,servingPlan),'japan_page_fill_europe_image_scope');
          need(equal(await readJapanDrivePageFillEuropeFixtures({runtimeRoot:servingRoot,plan:servingPlan}),imageReceipt.japanDrivePageFillEuropeFixtures),'japan_page_fill_europe_fixture_binding');
        }else need(!Object.hasOwn(imageReceipt,'japanDrivePageFillEuropeFixtures'),'japan_page_fill_europe_image_scope');
        if (uae) {
          need(uaeLocalSourceProofPassed(imageReceipt.uaeLocalReviewedSource,servingPlan)
            && uaeLocalFixtureProofPassed(imageReceipt.uaeLocalFixtures,servingPlan), 'uae_image_scope');
          need(equal(await readUaeLocalFixtures({runtimeRoot:servingRoot,plan:servingPlan}),imageReceipt.uaeLocalFixtures), 'uae_fixture_binding');
        } else need(!Object.hasOwn(imageReceipt,'uaeLocalReviewedSource') && !Object.hasOwn(imageReceipt,'uaeLocalFixtures'), 'uae_image_scope');
        if (georgia) {
          need(georgiaLocalSourceProofPassed(imageReceipt.georgiaLocalReviewedSource,servingPlan)
            && georgiaLocalFixtureProofPassed(imageReceipt.georgiaLocalFixtures,servingPlan), 'georgia_image_scope');
          need(equal(await readGeorgiaLocalFixtures({runtimeRoot:servingRoot,plan:servingPlan}),imageReceipt.georgiaLocalFixtures), 'georgia_fixture_binding');
        } else need(!Object.hasOwn(imageReceipt,'georgiaLocalReviewedSource') && !Object.hasOwn(imageReceipt,'georgiaLocalFixtures'), 'georgia_image_scope');
        if (green) {
          need(greenLocalSourceProofPassed(imageReceipt.greenLocalReviewedSource,servingPlan)
            && greenLocalFixtureProofPassed(imageReceipt.greenLocalFixtures,servingPlan), 'green_image_scope');
          need(equal(await readGreenLocalFixtures({runtimeRoot:servingRoot,plan:servingPlan}),imageReceipt.greenLocalFixtures), 'green_fixture_binding');
        } else need(!Object.hasOwn(imageReceipt,'greenLocalReviewedSource') && !Object.hasOwn(imageReceipt,'greenLocalFixtures'), 'green_image_scope');
        need(isJapanSanctionsUiProfile(servingPlan) || !Object.hasOwn(imageReceipt, 'japanSanctionsUiReviewedSource'), 'japan_sanctions_ui_image_scope');
        need(isSelectionSocialPreviewProfile(servingPlan) || !Object.hasOwn(imageReceipt, 'selectionSocialPreviewReviewedSource')
          && !Object.hasOwn(imageReceipt, 'selectionSocialPreviewFixtures'), 'selection_social_preview_image_scope');
        need(isJapanMiniRelatedCountProfile(servingPlan) || !Object.hasOwn(imageReceipt, 'japanMiniRelatedCountReviewedSource')
          && !Object.hasOwn(imageReceipt, 'japanMiniRelatedCountFixtures'), 'japan_mini_related_count_image_scope');
        need(isSelectionCitySharingProfile(servingPlan) || !Object.hasOwn(imageReceipt, 'selectionCitySharingReviewedSource')
          && !Object.hasOwn(imageReceipt, 'selectionCitySharingFixtures'), 'selection_city_sharing_image_scope');
        if (crmProtectedException) need(equal(imageReceipt.protectedPathExceptions, CRM_CHINA_PROTECTED_EXCEPTIONS), 'crm_image_scope');
        if (isPrivacyUiProfile(servingPlan)) need(equal(imageReceipt.protectedPathExceptions, PRIVACY_UI_PROTECTED_EXCEPTIONS)
          && privacyUiSourceProofPassed(imageReceipt.privacyUiReviewedSource, servingPlan)
          && !Object.hasOwn(imageReceipt, 'japanUiPhotoReviewedSource')
          && !Object.hasOwn(imageReceipt, 'cookieNoticeReviewedSource')
          && !Object.hasOwn(imageReceipt, 'numericCountUiReviewedSource')
          && !Object.hasOwn(imageReceipt, 'strictNumericCountUiReviewedSource'), 'privacy_ui_image_scope');
        else if (isJapanUiPhotoProfile(servingPlan)) need(!Object.hasOwn(imageReceipt, 'protectedPathExceptions')
          && !Object.hasOwn(imageReceipt, 'privacyUiReviewedSource')
          && !Object.hasOwn(imageReceipt, 'cookieNoticeReviewedSource')
          && !Object.hasOwn(imageReceipt, 'numericCountUiReviewedSource')
          && !Object.hasOwn(imageReceipt, 'strictNumericCountUiReviewedSource')
          && japanUiPhotoSourceProofPassed(imageReceipt.japanUiPhotoReviewedSource, servingPlan), 'japan_ui_photo_image_scope');
        else if (isCookieNoticeProfile(servingPlan)) need(!Object.hasOwn(imageReceipt, 'protectedPathExceptions')
          && !Object.hasOwn(imageReceipt, 'privacyUiReviewedSource') && !Object.hasOwn(imageReceipt, 'japanUiPhotoReviewedSource')
          && !Object.hasOwn(imageReceipt, 'numericCountUiReviewedSource')
          && !Object.hasOwn(imageReceipt, 'strictNumericCountUiReviewedSource')
          && cookieNoticeSourceProofPassed(imageReceipt.cookieNoticeReviewedSource, servingPlan), 'cookie_notice_image_scope');
        else if (isNumericCountUiProfile(servingPlan)) need(!Object.hasOwn(imageReceipt, 'protectedPathExceptions')
          && !Object.hasOwn(imageReceipt, 'privacyUiReviewedSource') && !Object.hasOwn(imageReceipt, 'japanUiPhotoReviewedSource')
          && !Object.hasOwn(imageReceipt, 'cookieNoticeReviewedSource')
          && !Object.hasOwn(imageReceipt, 'strictNumericCountUiReviewedSource')
          && numericCountUiSourceProofPassed(imageReceipt.numericCountUiReviewedSource, servingPlan), 'numeric_count_ui_image_scope');
        else if (isStrictNumericCountUiProfile(servingPlan)) need(!Object.hasOwn(imageReceipt, 'protectedPathExceptions')
          && !Object.hasOwn(imageReceipt, 'privacyUiReviewedSource') && !Object.hasOwn(imageReceipt, 'japanUiPhotoReviewedSource')
          && !Object.hasOwn(imageReceipt, 'cookieNoticeReviewedSource') && !Object.hasOwn(imageReceipt, 'numericCountUiReviewedSource')
          && strictNumericCountUiSourceProofPassed(imageReceipt.strictNumericCountUiReviewedSource, servingPlan), 'strict_numeric_count_ui_image_scope');
        else if (isJapanSanctionsUiProfile(servingPlan)) need(!Object.hasOwn(imageReceipt, 'protectedPathExceptions')
          && !Object.hasOwn(imageReceipt, 'privacyUiReviewedSource') && !Object.hasOwn(imageReceipt, 'japanUiPhotoReviewedSource')
          && !Object.hasOwn(imageReceipt, 'cookieNoticeReviewedSource') && !Object.hasOwn(imageReceipt, 'numericCountUiReviewedSource')
          && !Object.hasOwn(imageReceipt, 'strictNumericCountUiReviewedSource')
          && japanSanctionsUiSourceProofPassed(imageReceipt.japanSanctionsUiReviewedSource, servingPlan), 'japan_sanctions_ui_image_scope');
        else if (isSelectionCitySharingProfile(servingPlan)) {
          need(['protectedPathExceptions', 'privacyUiReviewedSource', 'japanUiPhotoReviewedSource',
            'cookieNoticeReviewedSource', 'numericCountUiReviewedSource', 'strictNumericCountUiReviewedSource',
            'japanSanctionsUiReviewedSource'].every(key => !Object.hasOwn(imageReceipt, key))
            && selectionCitySharingSourceProofPassed(imageReceipt.selectionCitySharingReviewedSource, servingPlan)
            && selectionCitySharingFixtureProofPassed(imageReceipt.selectionCitySharingFixtures, servingPlan), 'selection_city_sharing_image_scope');
          const fixtureProof = await readSelectionCitySharingFixtures({runtimeRoot: servingRoot, plan: servingPlan});
          need(equal(fixtureProof, imageReceipt.selectionCitySharingFixtures), 'selection_city_sharing_fixture_binding');
        }
        else if (isJapanMiniRelatedCountProfile(servingPlan)) {
          need(['protectedPathExceptions', 'privacyUiReviewedSource', 'japanUiPhotoReviewedSource',
            'cookieNoticeReviewedSource', 'numericCountUiReviewedSource', 'strictNumericCountUiReviewedSource',
            'japanSanctionsUiReviewedSource', 'selectionCitySharingReviewedSource', 'selectionCitySharingFixtures']
            .every(key => !Object.hasOwn(imageReceipt, key))
            && japanMiniRelatedCountSourceProofPassed(imageReceipt.japanMiniRelatedCountReviewedSource, servingPlan)
            && japanMiniRelatedCountFixtureProofPassed(imageReceipt.japanMiniRelatedCountFixtures, servingPlan), 'japan_mini_related_count_image_scope');
          const fixtureProof = await readJapanMiniRelatedCountFixtures({runtimeRoot: servingRoot, plan: servingPlan});
          need(equal(fixtureProof, imageReceipt.japanMiniRelatedCountFixtures), 'japan_mini_related_count_fixture_binding');
        }
        else if (isSelectionSocialPreviewProfile(servingPlan)) {
          need(['protectedPathExceptions', 'privacyUiReviewedSource', 'japanUiPhotoReviewedSource',
            'cookieNoticeReviewedSource', 'numericCountUiReviewedSource', 'strictNumericCountUiReviewedSource',
            'japanSanctionsUiReviewedSource', 'selectionCitySharingReviewedSource', 'selectionCitySharingFixtures',
            'japanMiniRelatedCountReviewedSource', 'japanMiniRelatedCountFixtures']
            .every(key => !Object.hasOwn(imageReceipt, key))
            && selectionSocialPreviewSourceProofPassed(imageReceipt.selectionSocialPreviewReviewedSource, servingPlan)
            && selectionSocialPreviewFixtureProofPassed(imageReceipt.selectionSocialPreviewFixtures, servingPlan), 'selection_social_preview_image_scope');
          const fixtureProof = await readSelectionSocialPreviewFixtures({runtimeRoot: servingRoot, plan: servingPlan});
          need(equal(fixtureProof, imageReceipt.selectionSocialPreviewFixtures), 'selection_social_preview_fixture_binding');
        }
        else if (paginationCodeUpdate) need(!Object.hasOwn(imageReceipt, 'protectedPathExceptions')
          && !Object.hasOwn(imageReceipt, 'privacyUiReviewedSource')
          && !Object.hasOwn(imageReceipt, 'japanUiPhotoReviewedSource')
          && !Object.hasOwn(imageReceipt, 'cookieNoticeReviewedSource')
          && !Object.hasOwn(imageReceipt, 'numericCountUiReviewedSource')
          && !Object.hasOwn(imageReceipt, 'strictNumericCountUiReviewedSource'), 'pagination_image_scope');
        const storagePath = path.join(imageDirectory, 'image-storage-proof.json');
        const storageRaw = await fs.readFile(storagePath), storageSeal = await seal(storagePath);
        need(storageRaw.length <= 16 * 1024 && storageRaw.length === storageSeal.bytes
          && hash(storageRaw) === storageSeal.sha256, 'code_storage_file');
        codeImageStorageProof = verifyChinaImageStorageProof(JSON.parse(storageRaw),
          {imageReceipt, imageReceiptSha256: hash(imageReceiptRaw)});
        codeImageArchiveBytes = image.bytes;
        files = {'image.tar': imagePath, 'image-receipt.json': receiptPath};
      } else {
        await progress('daily_restore_runtime_generation');
        const owner = {runId: candidate.owner.runId, attempt: candidate.owner.attempt, revision: candidate.owner.revision};
        const restored = await restorePrivateChinaGeneration({storage: await use.generationStorage(owner), owner,
        expectedReceiptSha256: candidate.receiptSha256, outputDirectory: path.join(directory, 'generation'), names,
        onProgress: value => onProgress({...value, market: 'china'})});
      const binding = restored.receipt.binding;
      need(binding?.market === 'china' && binding.runtimeSha === candidate.pricingRuntimeSha && binding.generationId === candidate.generationId
        && binding.generationManifestSha256 === candidate.generationManifestSha256
        && binding.sourceDescriptorSha256 === candidate.sourceDescriptorSha256, 'generation_binding');
      const generationRaw = await fs.readFile(restored.paths['GENERATION.json']), generation = JSON.parse(generationRaw);
      need(hash(generationRaw) === candidate.generationManifestSha256 && generation.kind === 'china-local-generation-v1'
        && generation.market === 'china' && generation.generationId === candidate.generationId && generation.runtimeSha === candidate.pricingRuntimeSha
        && generation.prepared === true && generation.source?.supplierLatestVerified === true && generation.rows > 0
        && generation.source.cursor === candidate.sourceCursor && generation.source.sourceObservedAt === candidate.sourceObservedAt, 'generation_manifest');
      await guard(); await progress('daily_actual_serving_oracle');
      need(await use.runChild({root, script: path.join(root, 'scripts/catalog-next/acceptance-oracle.mjs'),
        args: [servingRoot, path.join(directory, 'generation'), candidate.generationManifestSha256, oraclePath],
        env: childEnv(), cwd: directory}) === 0, 'oracle_failed');
        oracle = JSON.parse(await fs.readFile(oraclePath));
        files = restored.paths;
      }
      need(oracle.runtimeSha === candidate.runtimeSha && oracle.pricingRuntimeSha === candidate.pricingRuntimeSha
        && oracle.generationManifestSha256 === candidate.generationManifestSha256 && oracle.expectedGeneration === candidate.generationId
        && Array.isArray(oracle.cases) && oracle.cases.length >= 8, 'oracle_binding');
      files = {...files, 'acceptance.json': oraclePath,
        'regcloud-performance-gate.py': path.join(root, 'scripts/regcloud-performance-gate.py'),
        'accepted-speed-baseline.json': path.join(root, 'docs/operations/2026-11-11-accepted-speed-baseline.json')};
      const packed = [];
      for (const [name, filename] of Object.entries(files)) { await guard(); packed.push(await pack(filename, directory, name)); }
      if (codeUpdate) {
        let uploadedRaw = 0, uploadPeak = 0;
        for (const {descriptor} of packed) {
          uploadedRaw += descriptor.bytes;
          uploadPeak = Math.max(uploadPeak, uploadedRaw + descriptor.compressedBytes);
        }
        // The uploaded archive is already in uploadedRaw. Reserve the complete
        // measured content store and unpacked snapshot too, even when some of
        // this exact image may already be cached on the host.
        const imageStorageBytes = codeImageStorageProof.contentBytes + codeImageStorageProof.unpackedBytes;
        const neededBytes = Math.max(uploadPeak, uploadedRaw + codePreflight.generationBytes + imageStorageBytes)
          + CODE_DISK_OPERATING_RESERVE;
        need(Number.isSafeInteger(neededBytes) && codePreflight.availableDiskBytes >= neededBytes, 'code_disk_capacity');
        await onProgress({phase: 'code_capacity_checked', market: 'china',
          generationBytes: codePreflight.generationBytes, imageArchiveBytes: codeImageArchiveBytes,
          imageContentBytes: codeImageStorageProof.contentBytes, imageUnpackedBytes: codeImageStorageProof.unpackedBytes,
          operatingReserveBytes: CODE_DISK_OPERATING_RESERVE,
          availableDiskBytes: codePreflight.availableDiskBytes, neededBytes});
      }
      const plan = {version: 1, market: 'china', mode, retainedRuntime: prior.current.runtimeSha,
        ...(successor ? {japanCandidateWarmupPolicy:JAPAN_CANDIDATE_WARMUP_POLICY} : {}),
        runtimeSha: candidate.runtimeSha, pricingRuntimeSha: candidate.pricingRuntimeSha,
        runtimeTree: servingPlan.runtimeTree, runtimeDiffSha256: servingPlan.runtimeDiffSha256, controllerSha,
        servingCalculationVersion: CALCULATION, generationId: candidate.generationId,
        generationManifestSha256: candidate.generationManifestSha256, privateGenerationReceiptSha256: candidate.receiptSha256,
        sourceDescriptorSha256: candidate.sourceDescriptorSha256, imageId: candidate.imageId, nonce,
        previousAcceptedETag: previous.etag, previousAcceptedStateSha256: previous.sha256, previousAcceptedState: prior,
        files: [...(codePreflight?.generationFiles ?? []), ...packed.map(file => file.descriptor)],
        ...(codeUpdate ? {codeSourcePlanSha256: codePreflight.previousPlanSha256,
          codeSourceOracleSha256: codePreflight.previousOracleSha256,
          codeScope: servingPlan.codeScope ?? 'catalog-photo-recovery-v1', codeImageStorageProof,
          ...(japanCountAcceptance(servingPlan) === undefined ? {} : {countAcceptance: japanCountAcceptance(servingPlan)}),
          ...(observedTiming ? {acceptancePolicy:timingPolicy} : {}),
          ...(korea?{koreaTarget:codePreflight.koreaTarget}:{}),
          ...(europe||successor?{europeTarget:codePreflight.europeTarget,...europePreservedTargets(codePreflight)}:{}),
          ...(uae?{uaeTarget:codePreflight.uaeTarget,preservedKoreaTarget:codePreflight.preservedKoreaTarget}:{}),
          ...(georgia?{georgiaTarget:codePreflight.georgiaTarget,preservedKoreaTarget:codePreflight.preservedKoreaTarget,
            preservedGreenTarget:codePreflight.preservedGreenTarget,preservedUaeTarget:codePreflight.preservedUaeTarget,georgiaBundledKnowledge:codePreflight.georgiaBundledKnowledge}:{}),
          ...(green?{greenTarget:codePreflight.greenTarget,preservedKoreaTarget:codePreflight.preservedKoreaTarget,
            preservedUaeTarget:codePreflight.preservedUaeTarget,greenBundledKnowledge:codePreflight.greenBundledKnowledge}:{})} : {})};
      await guard(); session ??= await use.openSession({root, directory, privateKey, ...(successor ? {captureSshPeer:true} : {})});
      await progress('release_initializing');
      const initialized = await session.call('init', {plan});
      if (!codeUpdate) {
        const admission = initialized?.generationDiskAdmission;
        const uploadedRawBytes = packed.reduce((sum, file) => sum + file.descriptor.bytes, 0);
        const largestCompressedBytes = Math.max(...packed.map(file => file.descriptor.compressedBytes));
        const requiredBytes = uploadedRawBytes + largestCompressedBytes + CODE_DISK_OPERATING_RESERVE;
        need(initialized?.initialized === true && admission?.kind === 'china-generation-disk-admission-v1'
          && admission.uploadedRawBytes === uploadedRawBytes && admission.largestCompressedBytes === largestCompressedBytes
          && admission.operatingReserveBytes === CODE_DISK_OPERATING_RESERVE && admission.requiredBytes === requiredBytes
          && Number.isSafeInteger(admission.availableDiskBytes) && admission.availableDiskBytes >= requiredBytes,
        'generation_disk_admission');
        await onProgress({phase: 'daily_disk_capacity_checked', market: 'china', ...admission});
      }
      const imageProgress = async row => {
        if (!/^image_reg_(?:staging|readback|ready|cleanup|cleanup_failed)$/.test(row?.phase ?? '')) return;
        const safe = {phase: row.phase, market: 'china'};
        for (const name of ['bytes', 'expectedBytes', 'elapsedMs', 'removed'])
          if (Number.isSafeInteger(row[name]) && row[name] >= 0) safe[name] = row[name];
        if (typeof row.completed === 'boolean') safe.completed = row.completed;
        try { await onProgress(safe); } catch { /* Optional observations cannot change publication. */ }
      };
      for (const file of packed) { await guard();
        const transferOptions = {
          expectedBytes: file.descriptor.compressedBytes,
          onProgress: row => onProgress({...row, phase: 'release_' + row.phase, market: 'china'}),
        };
        if (codeUpdate && file.descriptor.name === 'image.tar') {
          // Only this immutable packed code image uses REG transport. Its plan,
          // raw receipt and host verification remain the same as SSH upload.
          const imageStorage = await use.imageStorage({runtimeSha: candidate.runtimeSha, nonce,
            descriptor: file.descriptor, assertAuthority: guard, onProgress: imageProgress});
          need(imageStorage && ['stage', 'downloadSource', 'cleanup'].every(name => typeof imageStorage[name] === 'function')
            && typeof session.uploadFromReg === 'function', 'image_transport');
          try {
            await guard();
            const staged = await imageStorage.stage(file.packed);
            need(staged?.verified === true && staged.bytes === file.descriptor.compressedBytes
              && staged.sha256 === file.descriptor.compressedSha256, 'image_stage_readback');
            await guard();
            // The short-lived signed GET capability stays only in this call.
            const source = await imageStorage.downloadSource();
            const saved = await session.uploadFromReg(file.descriptor.name, source, transferOptions);
            need(saved?.verified === true && saved.file === file.descriptor.name
              && saved.bytes === file.descriptor.bytes, 'upload_readback');
          } finally {
            // Cleanup owns exactly the object created by this invocation. It
            // neither retries a partial transfer nor masks its original error.
            try {
              const cleaned = await imageStorage.cleanup();
              need(cleaned?.completed === true && [0, 1].includes(cleaned.removed), 'image_cleanup');
              await imageProgress({phase: 'image_reg_cleanup', completed: true, removed: cleaned.removed});
            } catch { await imageProgress({phase: 'image_reg_cleanup_failed', completed: false}); }
          }
        } else {
          const saved = await session.upload(file.descriptor.name, file.packed, transferOptions);
          need(saved?.verified === true && saved.file === file.descriptor.name
            && saved.bytes === file.descriptor.bytes, 'upload_readback');
        }
      }
      await guard(); await progress('release_starting');
      const started = await session.call('start');
      need(started?.started === true && started.release === candidate.runtimeSha && started.generationId === candidate.generationId, 'start');
      await progress('release_functional_check');
      const functional = await session.call('functional'); need(functional?.functionalPassed === true && functional.cases?.length >= 8, 'functional');
      if (korea) need(functional.korea?.generationId === plan.koreaTarget.generationId
        && functional.korea?.manifestSha256 === plan.koreaTarget.manifestSha256
        && ['catalogPassed','historyPassed','inspectionPassed'].every(key=>functional.korea[key]===true), 'korea_candidate_functional');
      if (europe) need(functional.europe?.generationId === plan.europeTarget.generationId
        && functional.europe?.manifestSha256 === plan.europeTarget.manifestSha256
        && ['catalogPassed','identityPassed',...europePreservedPassed].every(key=>functional.europe[key]===true)
        && equal(europePreservedTargets(functional.europe),europePreservedTargets(plan)),'europe_candidate_functional');
      if (successor) need(functional.japanPreserved?.retainedEuropePointerPassed === true
        && europePreservedPassed.every(key => functional.japanPreserved[key] === true)
        && equal(checkedEuropeLocalTarget(functional.japanPreserved.europeTarget), plan.europeTarget)
        && equal(europePreservedTargets(functional.japanPreserved), europePreservedTargets(plan)), 'japan_successor_preserved_targets');
      if (uae) need(functional.uae?.generationId === plan.uaeTarget.generationId
        && functional.uae?.manifestSha256 === plan.uaeTarget.manifestSha256
        && ['catalogPassed','identityPassed','retainedKoreaPointerPassed'].every(key=>functional.uae[key]===true)
        && equal(functional.uae.preservedKoreaTarget,plan.preservedKoreaTarget), 'uae_candidate_functional');
      if (georgia) need(functional.georgia?.generationId === plan.georgiaTarget.generationId
        && functional.georgia?.manifestSha256 === plan.georgiaTarget.manifestSha256
        && ['catalogPassed','identityPassed','retainedKoreaPointerPassed','retainedUaePointerPassed','retainedGreenPointerPassed'].every(key=>functional.georgia[key]===true)
        && equal(functional.georgia.preservedKoreaTarget,plan.preservedKoreaTarget)
        && equal(functional.georgia.preservedGreenTarget,plan.preservedGreenTarget)
        && equal(functional.georgia.preservedUaeTarget,plan.preservedUaeTarget), 'georgia_candidate_functional');
      if (green) need(functional.green?.generationId === plan.greenTarget.generationId
        && functional.green?.manifestSha256 === plan.greenTarget.manifestSha256
        && ['catalogPassed','identityPassed','retainedKoreaPointerPassed','retainedUaePointerPassed'].every(key=>functional.green[key]===true)
        && equal(functional.green.preservedKoreaTarget,plan.preservedKoreaTarget)
        && equal(functional.green.preservedUaeTarget,plan.preservedUaeTarget), 'green_candidate_functional');
      let japanCandidateWarmup;
      if (successor) {
        await guard(); await progress('release_japan_candidate_warmup');
        try {
          japanCandidateWarmup = await runJapanCandidateWarmup({session,plan,assertAuthority:guard,onProgress});
        } catch (error) {
          try {
            const failure = error.japanCandidateFailure ? checkedJapanCandidateFailure(error.japanCandidateFailure,plan)
              : japanCandidateFailureFromObservation(session.japanCandidateObservation,plan,error);
            await fs.writeFile(path.join(root,'catalog-next-japan-candidate-warmup-failure.json'),
              JSON.stringify(failure,null,2)+'\n',{flag:'wx',mode:0o600,signal:AbortSignal.timeout(1000)});
          } catch { /* Optional diagnostic never replaces the original gate failure. */ }
          throw error;
        }
        await fs.writeFile(path.join(root,'catalog-next-japan-candidate-warmup.json'),
          JSON.stringify(japanCandidateWarmup,null,2)+'\n',{flag:'wx',mode:0o600});
      }
      await guard(); await progress('release_timing_observation');
      const speed = await session.call('speed');
      const serverTiming = georgia ? checkedGeorgiaServerTimingObservation(speed, {runtimeSha:candidate.runtimeSha,nonce})
        : green ? checkedGreenServerTimingObservation(speed, {runtimeSha:candidate.runtimeSha,nonce})
        : europe ? checkedEuropeServerTimingObservation(speed, {runtimeSha:candidate.runtimeSha,nonce})
        : uae ? checkedUaeServerTimingObservation(speed, {runtimeSha:candidate.runtimeSha,nonce})
        : korea ? checkedKoreaServerTimingObservation(speed, {runtimeSha:candidate.runtimeSha,nonce})
        : observedJapanTiming ? checkedJapanServerTimingObservation(speed, {runtimeSha: candidate.runtimeSha, nonce}) : null;
      if (!codeUpdate) {
        need(speed?.kind === 'china-generation-health-v1' && speed.passed === true && speed.release === candidate.runtimeSha
          && speed.nonce === nonce && speed.generationManifestSha256 === candidate.generationManifestSha256
          && Number.isFinite(speed.healthSeconds) && speed.healthSeconds >= 0, 'generation_health');
      } else if (!observedTiming) need(speed?.speedPassed === true, 'server_speed');
      await guard(); await progress('daily_candidate_checked');
      return {candidate, ...(observedTiming ? {serverTiming} : {}),
        async activate({intent, reservation, assertAuthority: activeAuthority}) {
          need(!activated && !closed && typeof activeAuthority === 'function', 'activation_state');
          validateChinaPublicationIntent(intent?.value);
          need(inspectChinaPublicationState({accepted: reservation, intent}).status === 'reserved'
            && equal(intent.value.candidate, candidate) && intent.value.nonce === nonce
            && (codeUpdate ? intent.value.transition === 'code-update' : intent.value.transition === undefined)
            && intent.value.previous.etag === previous.etag && intent.value.previous.sha256 === previous.sha256, 'reservation_binding');
          activated = true;
          const activeGuard = async () => { await activeAuthority(); await use.checkControl(); };
          await activeGuard(); await verifyRuntime();
          const warmSwitch = successor ? {japanCandidateWarmupSha256:
            japanCandidateWarmupProofSha256(checkedJapanCandidateWarmupProof(japanCandidateWarmup,plan))} : undefined;
          let switched;
          try { switched = await session.call('switch',warmSwitch); }
          catch (error) {
            if (successor) try {
              const failure = error.japanCandidateFailure ? checkedJapanCandidateFailure(error.japanCandidateFailure,plan)
                : japanCandidateFailureFromObservation(session.japanCandidateObservation,plan,error);
              await fs.writeFile(path.join(root,'catalog-next-japan-candidate-warmup-failure.json'),
                JSON.stringify(failure,null,2)+'\n',{flag:'wx',mode:0o600,signal:AbortSignal.timeout(1000)});
            } catch { /* Optional diagnostic never changes switch/rollback authority. */ }
            throw error;
          }
          need(switched?.switched === true && switched.release === candidate.runtimeSha && switched.nonce === nonce, 'switch');
          await use.health(candidate.runtimeSha);
          // Keep the two existing evidence slots for recovery. Only code releases run UI checks.
          let speedRaw, detailsRaw;
          if (!codeUpdate) {
            speedRaw = Buffer.from(JSON.stringify(speed));
            detailsRaw = Buffer.from(JSON.stringify({kind:'china-generation-functional-v1', passed:true,
              release:candidate.runtimeSha, nonce, generationManifestSha256:candidate.generationManifestSha256,
              cases: functional.cases.length, precedingSpeedReportSha256:hash(speedRaw)}));
          } else {
          const browserDirectory = path.join(directory, 'browser'); await fs.mkdir(path.join(browserDirectory, 'docs/operations'), {recursive: true, mode: 0o700});
          await fs.copyFile(path.join(root, 'docs/operations/2026-11-11-accepted-browser-speed-baseline.json'),
            path.join(browserDirectory, 'docs/operations/2026-11-11-accepted-browser-speed-baseline.json'));
          const marker = path.join(browserDirectory, 'marker.json');
          await fs.writeFile(marker, JSON.stringify({release: candidate.runtimeSha,
            phase: europe ? 'independent-europe-functional' : georgia ? 'independent-georgia-functional' : green ? 'independent-green-functional' : uae ? 'independent-uae-functional' : korea ? 'independent-korea-functional' : observedJapanTiming ? 'independent-japan-functional' : 'independent-china-daily',
            verifyPartnerBudgets: false, enforceSpeed: !observedTiming,
            ...(observedTiming ? {timingPolicy} : {})}), {mode: 0o600, flag: 'wx'});
          const browserEnv = {...childEnv(), CHROME_BIN: environment.CHROME_BIN, PLAYWRIGHT_MODULE: environment.PLAYWRIGHT_MODULE,
            OWNER_FILTER_BROWSER_MARKER: marker};
          const speedPath = path.join(browserDirectory, 'owner-filter-browser-report.json');
          const detailsPath = path.join(browserDirectory, 'china-browser-details-report.json');
          let details;
          if (!observedTiming) {
          need(await use.runChild({root, script: path.join(root, 'tests/browser/owner-filter-speed-live.mjs'), args: [], env: browserEnv,
            cwd: browserDirectory}) === 0, 'browser_speed_failed');
          speedRaw = await fs.readFile(speedPath);
          const browser = JSON.parse(speedRaw);
          need(speedRaw.length <= 256 * 1024 && browser.release === candidate.runtimeSha && browser.passed === true
            && browser.browserPassed === true && browser.speedGuard?.passed === true, 'browser_speed_binding');
          await activeGuard();
          const detailsExit = await use.runChild({root, script: path.join(root, 'scripts/catalog-next/browser-acceptance.mjs'), args: [], cwd: browserDirectory,
            env: {...browserEnv, ORACLE_PATH: oraclePath, CHINA_RELEASE_SHA: candidate.runtimeSha, VERIFICATION_NONCE: nonce,
              OWNER_FILTER_BROWSER_REPORT: speedPath, CHINA_BROWSER_DETAILS_OUTPUT: detailsPath}});
          if (detailsExit !== 0) await observeChinaBrowserFailure(detailsPath, candidate, nonce, speedRaw, progress);
          need(detailsExit === 0, 'browser_details_failed');
          detailsRaw = await fs.readFile(detailsPath);
          details = JSON.parse(detailsRaw);
          need(detailsRaw.length <= 256 * 1024 && details.kind === 'china-browser-details-v1' && details.passed === true
            && details.release === candidate.runtimeSha && details.nonce === nonce
            && details.generationManifestSha256 === candidate.generationManifestSha256
            && details.precedingSpeedReportSha256 === hash(speedRaw), 'browser_details_binding');
          } else {
            // The own-market report will be the actual timing evidence. No
            // successful broad browser benchmark is invented for this policy.
            details = {version: 1, kind: europe ? 'europe-code-browser-details-v1' : georgia ? 'georgia-code-browser-details-v1' : green ? 'green-code-browser-details-v1' : uae ? 'uae-code-browser-details-v1' : korea ? 'korea-code-browser-details-v1' : 'japan-code-browser-details-v1', passed: false,
              release: candidate.runtimeSha, nonce, generationManifestSha256: candidate.generationManifestSha256,
              timingPolicy, speedGateRequired: false, speedPassed: null,
              timingObserved: false, retainedChinaOraclePassed: true, unrelatedBrowserBenchmarksExecuted: false,
              oracleSha256: hash(await fs.readFile(oraclePath)), serverTiming};
            detailsRaw = Buffer.from(JSON.stringify(details) + '\n');
          }
          if (successor) {
            // Exact Japan-only successor: retain all reviewed image/fixture
            // proofs above and require fresh own-market functionality. The
            // drive report includes the combined count/DOM/continuation gate.
            need(observedJapanTiming && !europe && timingPolicy === JAPAN_OBSERVED_TIMING_POLICY
              && (lifecycle ? japanLifecycleFor(servingPlan?.runtimeSha).isJapanNationalProfile(servingPlan) && japanLifecycleFor(servingPlan?.runtimeSha).japanNationalReleaseBindingReady()
                : successorNational.isJapanNationalProfile(servingPlan) && successorNational.japanNationalReleaseBindingReady()), 'japan_successor_live_profile');
            const oracleSha256 = hash(await fs.readFile(oraclePath)), japanEvidence = {};
            for (const [label, script, outputName, validate] of [
              ['japanSharedLinks','japan-shared-links-live.mjs','catalog-next-japan-shared-links-browser.json',japanSharedLinksLiveAcceptancePassed],
              ['japanDrive','japan-drive-live.mjs','catalog-next-japan-drive-browser.json',japanDriveLiveAcceptancePassed],
            ]) {
              await activeGuard(); await progress(label === 'japanDrive' ? 'code_japan_drive_browser' : 'code_japan_shared_links_browser');
              const output = path.join(browserDirectory, outputName), startedAt = new Date().toISOString();
              const exit = await use.runChild({root, script:path.join(root,'scripts/catalog-next',script), args:[], cwd:browserDirectory,
                env:{...browserEnv, ORACLE_PATH:oraclePath, EXPECTED_RELEASE_SHA:candidate.runtimeSha, VERIFICATION_NONCE:nonce, OUTPUT:output}});
              const raw = await fs.readFile(output);
              need(raw.length > 0 && raw.length <= 128 * 1024, 'japan_successor_live_size');
              await fs.writeFile(path.join(root,outputName), raw, {flag:'wx',mode:0o600});
              need(exit === 0 && validate(JSON.parse(raw), {runtimeSha:candidate.runtimeSha,nonce,
                generationManifestSha256:candidate.generationManifestSha256,oracleSha256,
                startedAt,finishedAt:new Date().toISOString()}), 'japan_successor_live_binding');
              Object.assign(japanEvidence, {[label+'Required']:true,[label+'Report']:raw.toString('base64'),[label+'ReportSha256']:hash(raw)});
              if (label === 'japanDrive') speedRaw = raw;
            }
            need(Buffer.isBuffer(speedRaw) && japanEvidence.japanDriveReportSha256 === hash(speedRaw), 'japan_successor_timing_report');
            detailsRaw = Buffer.from(JSON.stringify({...details,...japanEvidence,passed:true,timingObserved:true,
              europeTarget:plan.europeTarget,...europePreservedTargets(plan),
              retainedEuropePointerPassed:functional.japanPreserved.retainedEuropePointerPassed,
              ...Object.fromEntries(europePreservedPassed.map(key => [key,functional.japanPreserved[key]])),
              precedingSpeedReportSha256:hash(speedRaw)})+'\n');
            need(detailsRaw.length <= JAPAN_BROWSER_DETAILS_LIMIT, 'browser_details_size');
            await fs.writeFile(detailsPath,detailsRaw,{mode:0o600});
          }
          if (georgia) {
            await activeGuard(); await progress('code_georgia_browser');
            const output=path.join(browserDirectory,'georgia-local-browser.json');
            const startedAt=new Date().toISOString(),oracleSha256=hash(await fs.readFile(oraclePath));
            const exit=await use.runChild({root,script:path.join(root,'scripts/catalog-next/georgia-local-live.mjs'),
              args:[],cwd:browserDirectory,env:{...browserEnv,ORACLE_PATH:oraclePath,EXPECTED_RELEASE_SHA:candidate.runtimeSha,
                VERIFICATION_NONCE:nonce,GEORGIA_GENERATION_ID:plan.georgiaTarget.generationId,
                GEORGIA_MANIFEST_SHA256:plan.georgiaTarget.manifestSha256,OUTPUT:output}});
            const raw=await fs.readFile(output); need(raw.length > 0 && raw.length <= 128*1024, 'georgia_live_size');
            await fs.writeFile(path.join(root,'catalog-next-georgia-local-browser.json'),raw,{flag:'wx',mode:0o600});
            need(exit === 0 && georgiaLocalLiveAcceptancePassed(JSON.parse(raw),{runtimeSha:candidate.runtimeSha,nonce,
              generationManifestSha256:candidate.generationManifestSha256,oracleSha256,georgiaTarget:plan.georgiaTarget,
              startedAt,finishedAt:new Date().toISOString()}), 'georgia_live_binding');
            await progress('code_georgia_browser_passed');
            let japanSharedLinksEvidence={};
            if(isJapanSharedLinksProfile(servingPlan)){
              await activeGuard();await progress('code_japan_shared_links_browser');
              const japanOutput=path.join(browserDirectory,'japan-shared-links-browser.json'),japanStartedAt=new Date().toISOString();
              const japanExit=await use.runChild({root,script:path.join(root,'scripts/catalog-next/japan-shared-links-live.mjs'),
                args:[],cwd:browserDirectory,env:{...browserEnv,ORACLE_PATH:oraclePath,EXPECTED_RELEASE_SHA:candidate.runtimeSha,
                  VERIFICATION_NONCE:nonce,OUTPUT:japanOutput}});
              const japanRaw=await fs.readFile(japanOutput);need(japanRaw.length>0&&japanRaw.length<=128*1024,'japan_shared_links_live_size');
              await fs.writeFile(path.join(root,'catalog-next-japan-shared-links-browser.json'),japanRaw,{flag:'wx',mode:0o600});
              need(japanExit===0&&japanSharedLinksLiveAcceptancePassed(JSON.parse(japanRaw),{runtimeSha:candidate.runtimeSha,nonce,
                generationManifestSha256:candidate.generationManifestSha256,oracleSha256,
                startedAt:japanStartedAt,finishedAt:new Date().toISOString()}),'japan_shared_links_live_binding');
              japanSharedLinksEvidence={japanSharedLinksRequired:true,japanSharedLinksReport:japanRaw.toString('base64'),japanSharedLinksReportSha256:hash(japanRaw)};
            }
            let georgiaRecommendationsEvidence={};
            if(isGeorgiaRecommendationsProfile(servingPlan)){
              await activeGuard();await progress('code_georgia_recommendations_browser');
              const recommendationsOutput=path.join(browserDirectory,'georgia-recommendations-browser.json'),recommendationsStartedAt=new Date().toISOString();
              const recommendationsExit=await use.runChild({root,script:path.join(root,'scripts/catalog-next/georgia-recommendations-live.mjs'),
                args:[],cwd:browserDirectory,env:{...browserEnv,ORACLE_PATH:oraclePath,EXPECTED_RELEASE_SHA:candidate.runtimeSha,
                  VERIFICATION_NONCE:nonce,GEORGIA_GENERATION_ID:plan.georgiaTarget.generationId,
                  GEORGIA_MANIFEST_SHA256:plan.georgiaTarget.manifestSha256,OUTPUT:recommendationsOutput}});
              const recommendationsRaw=await fs.readFile(recommendationsOutput);
              need(recommendationsRaw.length>0&&recommendationsRaw.length<=128*1024,'georgia_recommendations_live_size');
              await fs.writeFile(path.join(root,'catalog-next-georgia-recommendations-browser.json'),recommendationsRaw,{flag:'wx',mode:0o600});
              const recommendationsReport=JSON.parse(recommendationsRaw);
              need(recommendationsExit===0&&georgiaRecommendationsLiveAcceptancePassed(recommendationsReport,{
                runtimeSha:candidate.runtimeSha,nonce,generationManifestSha256:candidate.generationManifestSha256,
                oracleSha256,georgiaTarget:plan.georgiaTarget,startedAt:recommendationsStartedAt,finishedAt:new Date().toISOString()}),
                'georgia_recommendations_live_binding');
              const recommendationsArtifacts=path.join(root,'catalog-next-georgia-recommendations');
              await fs.mkdir(recommendationsArtifacts,{recursive:true,mode:0o700});
              for(const screenshot of recommendationsReport.screenshots){
                const file=path.join(browserDirectory,screenshot.name),stat=await fs.lstat(file);
                need(stat.isFile()&&!stat.isSymbolicLink()&&stat.size===screenshot.bytes&&stat.size<=8*1024**2,'georgia_recommendations_screenshot_file');
                const bytes=await fs.readFile(file);
                need(bytes.length===screenshot.bytes&&hash(bytes)===screenshot.sha256
                  &&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.toString('ascii',12,16)==='IHDR'
                  &&bytes.readUInt32BE(16)===screenshot.width&&bytes.readUInt32BE(20)>0,'georgia_recommendations_screenshot_bytes');
                await fs.writeFile(path.join(recommendationsArtifacts,screenshot.name),bytes,{flag:'wx',mode:0o600});
              }
              georgiaRecommendationsEvidence={georgiaRecommendationsRequired:true,georgiaRecommendationsReport:recommendationsRaw.toString('base64'),
                georgiaRecommendationsReportSha256:hash(recommendationsRaw)};
            }
            let japanDriveEvidence={};
            if(isJapanDriveProfile(servingPlan)){
              await activeGuard();await progress('code_japan_drive_browser');
              const driveOutput=path.join(browserDirectory,'japan-drive-browser.json'),driveStartedAt=new Date().toISOString();
              const driveExit=await use.runChild({root,script:path.join(root,'scripts/catalog-next/japan-drive-live.mjs'),
                args:[],cwd:browserDirectory,env:{...browserEnv,ORACLE_PATH:oraclePath,EXPECTED_RELEASE_SHA:candidate.runtimeSha,
                  VERIFICATION_NONCE:nonce,OUTPUT:driveOutput}});
              const driveRaw=await fs.readFile(driveOutput);need(driveRaw.length>0&&driveRaw.length<=128*1024,'japan_drive_live_size');
              await fs.writeFile(path.join(root,'catalog-next-japan-drive-browser.json'),driveRaw,{flag:'wx',mode:0o600});
              need(driveExit===0&&japanDriveLiveAcceptancePassed(JSON.parse(driveRaw),{runtimeSha:candidate.runtimeSha,nonce,
                generationManifestSha256:candidate.generationManifestSha256,oracleSha256,
                startedAt:driveStartedAt,finishedAt:new Date().toISOString()}),'japan_drive_live_binding');
              japanDriveEvidence={japanDriveRequired:true,japanDriveReport:driveRaw.toString('base64'),japanDriveReportSha256:hash(driveRaw)};
            }
            speedRaw=raw;
            detailsRaw=Buffer.from(JSON.stringify({...details,...japanSharedLinksEvidence,...georgiaRecommendationsEvidence,...japanDriveEvidence,passed:true,timingObserved:true,georgiaTarget:plan.georgiaTarget,
              preservedKoreaTarget:plan.preservedKoreaTarget,preservedUaeTarget:plan.preservedUaeTarget,
              preservedGreenTarget:plan.preservedGreenTarget,
              retainedKoreaPointerPassed:true,retainedUaePointerPassed:true,retainedGreenPointerPassed:true,
              precedingSpeedReportSha256:hash(raw),georgiaReport:raw.toString('base64'),georgiaReportSha256:hash(raw)})+'\n');
            need(detailsRaw.length <= 256*1024,'browser_details_size');
            await fs.writeFile(detailsPath,detailsRaw,{mode:0o600});
          }
          if (green) {
            await activeGuard(); await progress('code_green_browser');
            const output=path.join(browserDirectory,'green-local-browser.json');
            const startedAt=new Date().toISOString(),oracleSha256=hash(await fs.readFile(oraclePath));
            const exit=await use.runChild({root,script:path.join(root,'scripts/catalog-next/green-local-live.mjs'),
              args:[],cwd:browserDirectory,env:{...browserEnv,ORACLE_PATH:oraclePath,EXPECTED_RELEASE_SHA:candidate.runtimeSha,
                VERIFICATION_NONCE:nonce,GREEN_GENERATION_ID:plan.greenTarget.generationId,
                GREEN_MANIFEST_SHA256:plan.greenTarget.manifestSha256,OUTPUT:output}});
            const raw=await fs.readFile(output); need(raw.length > 0 && raw.length <= 128*1024, 'green_live_size');
            await fs.writeFile(path.join(root,'catalog-next-green-local-browser.json'),raw,{flag:'wx',mode:0o600});
            need(exit === 0 && greenLocalLiveAcceptancePassed(JSON.parse(raw),{runtimeSha:candidate.runtimeSha,nonce,
              generationManifestSha256:candidate.generationManifestSha256,oracleSha256,greenTarget:plan.greenTarget,
              startedAt,finishedAt:new Date().toISOString()}), 'green_live_binding');
            speedRaw=raw;
            detailsRaw=Buffer.from(JSON.stringify({...details,passed:true,timingObserved:true,greenTarget:plan.greenTarget,
              preservedKoreaTarget:plan.preservedKoreaTarget,preservedUaeTarget:plan.preservedUaeTarget,
              retainedKoreaPointerPassed:true,retainedUaePointerPassed:true,
              precedingSpeedReportSha256:hash(raw),greenReport:raw.toString('base64'),greenReportSha256:hash(raw)})+'\n');
            need(detailsRaw.length <= 256*1024,'browser_details_size');
            await fs.writeFile(detailsPath,detailsRaw,{mode:0o600});
          }
          if (europe) {
            await activeGuard(); await progress('code_europe_browser');
            const output=path.join(browserDirectory,'europe-local-browser.json');
            const startedAt=new Date().toISOString(),oracleSha256=hash(await fs.readFile(oraclePath));
            const exit=await use.runChild({root,script:path.join(root,'scripts/catalog-next/europe-local-live.mjs'),
              args:[],cwd:browserDirectory,env:{...browserEnv,ORACLE_PATH:oraclePath,EXPECTED_RELEASE_SHA:candidate.runtimeSha,
                VERIFICATION_NONCE:nonce,EUROPE_GENERATION_ID:plan.europeTarget.generationId,
                EUROPE_MANIFEST_SHA256:plan.europeTarget.manifestSha256,
                ...Object.fromEntries(['Korea','Uae','Green','Georgia'].flatMap(name=>[
                  ['PRESERVED_'+name.toUpperCase()+'_GENERATION_ID',plan['preserved'+name+'Target'].generationId],
                  ['PRESERVED_'+name.toUpperCase()+'_MANIFEST_SHA256',plan['preserved'+name+'Target'].manifestSha256]])),OUTPUT:output}});
            const raw=await fs.readFile(output); need(raw.length > 0 && raw.length <= 128*1024, 'europe_live_size');
            await fs.writeFile(path.join(root,'catalog-next-europe-local-browser.json'),raw,{flag:'wx',mode:0o600});
            need(exit === 0 && europeLocalLiveAcceptancePassed(JSON.parse(raw),{runtimeSha:candidate.runtimeSha,nonce,
              generationManifestSha256:candidate.generationManifestSha256,oracleSha256,europeTarget:plan.europeTarget,...europePreservedTargets(plan),
              startedAt,finishedAt:new Date().toISOString()}), 'europe_live_binding');
            speedRaw=raw;
            let japanEvidence={};
            if(japanPageFillEurope){
              // A code-only successor preserves the existing Europe cut and
              // independently exercises the owner's unsorted Japan route.
              for(const [label,script,outputName,validate] of [
                ['japanSharedLinks','japan-shared-links-live.mjs','catalog-next-japan-shared-links-browser.json',japanSharedLinksLiveAcceptancePassed],
                ['japanDrive','japan-drive-live.mjs','catalog-next-japan-drive-browser.json',japanDriveLiveAcceptancePassed],
              ]){
                await activeGuard();await progress(label==='japanDrive'?'code_japan_drive_browser':'code_japan_shared_links_browser');
                const output=path.join(browserDirectory,outputName),startedAt=new Date().toISOString();
                const exit=await use.runChild({root,script:path.join(root,'scripts/catalog-next',script),args:[],cwd:browserDirectory,
                  env:{...browserEnv,ORACLE_PATH:oraclePath,EXPECTED_RELEASE_SHA:candidate.runtimeSha,VERIFICATION_NONCE:nonce,OUTPUT:output}});
                const bytes=await fs.readFile(output);need(bytes.length>0&&bytes.length<=128*1024,'japan_page_fill_europe_live_size');
                await fs.writeFile(path.join(root,outputName),bytes,{flag:'wx',mode:0o600});
                need(exit===0&&validate(JSON.parse(bytes),{runtimeSha:candidate.runtimeSha,nonce,
                  generationManifestSha256:candidate.generationManifestSha256,oracleSha256,
                  startedAt,finishedAt:new Date().toISOString()}),'japan_page_fill_europe_live_binding');
                Object.assign(japanEvidence,{[label+'Required']:true,[label+'Report']:bytes.toString('base64'),[label+'ReportSha256']:hash(bytes)});
              }
              need(japanDrivePageFillEuropeLiveEvidencePassed(japanEvidence,{runtimeSha:candidate.runtimeSha,nonce,
                generationManifestSha256:candidate.generationManifestSha256,oracleSha256}),'japan_page_fill_europe_live_evidence');
            }
            detailsRaw=Buffer.from(JSON.stringify({...details,...japanEvidence,passed:true,timingObserved:true,europeTarget:plan.europeTarget,
              ...europePreservedTargets(plan),...Object.fromEntries(europePreservedPassed.map(key=>[key,true])),
              precedingSpeedReportSha256:hash(raw),europeReportBase64:raw.toString('base64'),europeReportSha256:hash(raw)})+'\n');
            need(detailsRaw.length <= 256*1024,'browser_details_size');
            await fs.writeFile(detailsPath,detailsRaw,{mode:0o600});
          }
          if (uae) {
            await activeGuard(); await progress('code_uae_browser');
            const output=path.join(browserDirectory,'uae-local-browser.json');
            const startedAt=new Date().toISOString(),oracleSha256=hash(await fs.readFile(oraclePath));
            const exit=await use.runChild({root,script:path.join(root,'scripts/catalog-next/uae-local-live.mjs'),
              args:[],cwd:browserDirectory,env:{...browserEnv,ORACLE_PATH:oraclePath,EXPECTED_RELEASE_SHA:candidate.runtimeSha,
                VERIFICATION_NONCE:nonce,UAE_GENERATION_ID:plan.uaeTarget.generationId,
                UAE_MANIFEST_SHA256:plan.uaeTarget.manifestSha256,OUTPUT:output}});
            const raw=await fs.readFile(output); need(raw.length > 0 && raw.length <= 128*1024, 'uae_live_size');
            await fs.writeFile(path.join(root,'catalog-next-uae-local-browser.json'),raw,{flag:'wx',mode:0o600});
            need(exit === 0 && uaeLocalLiveAcceptancePassed(JSON.parse(raw),{runtimeSha:candidate.runtimeSha,nonce,
              generationManifestSha256:candidate.generationManifestSha256,oracleSha256,uaeTarget:plan.uaeTarget,
              startedAt,finishedAt:new Date().toISOString()}), 'uae_live_binding');
            speedRaw=raw;
            detailsRaw=Buffer.from(JSON.stringify({...details,passed:true,timingObserved:true,uaeTarget:plan.uaeTarget,
              preservedKoreaTarget:plan.preservedKoreaTarget,retainedKoreaPointerPassed:true,
              precedingSpeedReportSha256:hash(raw),uaeReportBase64:raw.toString('base64'),uaeReportSha256:hash(raw)})+'\n');
            need(detailsRaw.length <= 256*1024,'browser_details_size');
            await fs.writeFile(detailsPath,detailsRaw,{mode:0o600});
          }
          if (korea) {
            await activeGuard(); await progress('code_korea_browser');
            const output=path.join(browserDirectory,'korea-local-browser.json');
            const startedAt=new Date().toISOString(),oracleSha256=hash(await fs.readFile(oraclePath));
            const exit=await use.runChild({root,script:path.join(root,'scripts/catalog-next/korea-local-live.mjs'),
              args:[],cwd:browserDirectory,env:{...browserEnv,ORACLE_PATH:oraclePath,EXPECTED_RELEASE_SHA:candidate.runtimeSha,
                VERIFICATION_NONCE:nonce,KOREA_GENERATION_ID:plan.koreaTarget.generationId,
                KOREA_MANIFEST_SHA256:plan.koreaTarget.manifestSha256,OUTPUT:output}});
            const raw=await fs.readFile(output); need(raw.length > 0 && raw.length <= 128*1024, 'korea_live_size');
            await fs.writeFile(path.join(root,'catalog-next-korea-local-browser.json'),raw,{flag:'wx',mode:0o600});
            need(exit === 0 && koreaLocalLiveAcceptancePassed(JSON.parse(raw),{runtimeSha:candidate.runtimeSha,nonce,
              generationManifestSha256:candidate.generationManifestSha256,oracleSha256,koreaTarget:plan.koreaTarget,
              startedAt,finishedAt:new Date().toISOString()}), 'korea_live_binding');
            speedRaw=raw;
            detailsRaw=Buffer.from(JSON.stringify({...details,passed:true,timingObserved:true,koreaTarget:plan.koreaTarget,
              precedingSpeedReportSha256:hash(raw),koreaReportBase64:raw.toString('base64'),koreaReportSha256:hash(raw)})+'\n');
            need(detailsRaw.length <= 256*1024,'browser_details_size');
            await fs.writeFile(detailsPath,detailsRaw,{mode:0o600});
          }
          if (crmCodeUpdate && !observedJapanTiming) {
            const crmStartedAt = Date.now();
            await activeGuard(); await verifyRuntime(); await use.health(candidate.runtimeSha);
            await progress('code_crm_access_boundary');
            checkedCrmChinaManifestProof(crmManifestProof, crmBinding);
            const access = await use.verifyCrmAccess();
            await use.health(candidate.runtimeSha); await activeGuard();
            const crm = checkedCrmChinaEvidence({version: 1, kind: 'china-crm-operations-proof-v1',
              codeScope: servingPlan.codeScope, release: candidate.runtimeSha, nonce, checkedAt: new Date().toISOString(),
              pricingRuntimeSha: candidate.pricingRuntimeSha, generationManifestSha256: candidate.generationManifestSha256,
              generationId: candidate.generationId, sourceObservedAt: candidate.sourceObservedAt, rows: crmBinding.rows,
              oracleSha256: hash(await fs.readFile(oraclePath)), passed: true, manifestHelperPassed: true,
              middlewareBoundaryPassed: true, ...access,
              productionMutations: 0, directSupplierRequests: 0, signedInRequests: 0},
            {candidate, nonce, oracleSha256: hash(await fs.readFile(oraclePath)), rows: crmBinding.rows,
              codeScope: servingPlan.codeScope, startedAt: crmStartedAt});
            const crmRaw = Buffer.from(JSON.stringify(crm) + '\n');
            await fs.writeFile(path.join(root, 'catalog-next-crm-china-operations-report.json'), crmRaw, {mode: 0o600, flag: 'wx'});
            const extraDetails = {...details, crmChinaReportBase64: crmRaw.toString('base64'),
              crmChinaReportSha256: hash(crmRaw)};
            detailsRaw = Buffer.from(JSON.stringify(extraDetails) + '\n');
            need(detailsRaw.length <= 256 * 1024, 'browser_details_size');
            await fs.writeFile(detailsPath, detailsRaw, {mode: 0o600});
          }
          if (photoRetryCodeUpdate) {
            const photoStartedAt = Date.now(), oracleSha256 = hash(await fs.readFile(oraclePath));
            const photo = checkedJapanPhotoRetryEvidence({version: 1, kind: 'japan-photo-retry-proof-v1',
              codeScope: servingPlan.codeScope, release: candidate.runtimeSha, nonce, checkedAt: new Date().toISOString(),
              oracleSha256, fixtureBase64: photoRetryFixture.toString('base64'), fixtureSha256: hash(photoRetryFixture),
              passed: true, directSupplierRequests: 0, productionMutations: 0},
            {candidate, nonce, oracleSha256, codeScope: servingPlan.codeScope, startedAt: photoStartedAt,
              recoveryRequired: isJapanUiPhotoProfile(servingPlan) || isCookieNoticeProfile(servingPlan) || isNumericCountUiProfile(servingPlan) || isStrictNumericCountUiProfile(servingPlan) || isJapanSanctionsUiProfile(servingPlan) || isSelectionCitySharingProfile(servingPlan) || isJapanMiniRelatedCountProfile(servingPlan) || isSelectionSocialPreviewProfile(servingPlan)});
            const photoRaw = Buffer.from(JSON.stringify(photo) + '\n');
            await fs.writeFile(path.join(root, 'catalog-next-japan-photo-retry-report.json'), photoRaw, {mode: 0o600, flag: 'wx'});
            detailsRaw = Buffer.from(JSON.stringify({...JSON.parse(detailsRaw),
              japanPhotoRetryReportBase64: photoRaw.toString('base64'), japanPhotoRetryReportSha256: hash(photoRaw)}) + '\n');
            need(detailsRaw.length <= 256 * 1024, 'browser_details_size');
            await fs.writeFile(detailsPath, detailsRaw, {mode: 0o600});
          }
          if (codeUpdate && plan.codeScope === 'catalog-photo-recovery-v1') {
            await activeGuard(); await progress('code_photo_browser');
            const photoOutput = path.join(root, 'catalog-next-photo-browser-report.json');
            need(await use.runChild({root, script: path.join(root, 'scripts/catalog-next/photo-japan-browser-acceptance.mjs'),
              args: ['--photo-only'], cwd: browserDirectory, env: {...browserEnv, ORACLE_PATH: oraclePath,
                EXPECTED_RELEASE_SHA: candidate.runtimeSha, VERIFICATION_NONCE: nonce, OUTPUT: photoOutput}}) === 0,
            'photo_browser_failed');
            const photoRaw = await fs.readFile(photoOutput), photo = JSON.parse(photoRaw);
            need(photoRaw.length <= 128 * 1024 && photo.version === 1 && photo.kind === 'china-photo-browser-v1'
              && photo.codeScope === plan.codeScope && photo.release === candidate.runtimeSha && photo.nonce === nonce
              && photo.generationManifestSha256 === candidate.generationManifestSha256
              && photo.oracleSha256 === hash(await fs.readFile(oraclePath))
              && photo.passed === true && photo.chinaPhotoPassed === true && photo.readOnlyBrowserFence === true
              && ['productionMutations', 'directSupplierRequests', 'explicitJapanApiRequests', 'japanUiNavigations']
                .every(key => photo[key] === 0), 'photo_browser_binding');
            detailsRaw = Buffer.from(JSON.stringify({...details, photoReportBase64: photoRaw.toString('base64'),
              photoReportSha256: hash(photoRaw)}) + '\n');
            need(detailsRaw.length <= 256 * 1024, 'browser_details_size');
            await fs.writeFile(detailsPath, detailsRaw, {mode: 0o600});
          }
          if (codeUpdate && servingPlan.codeScope === 'catalog-photo-japan-power-v1') {
            await activeGuard(); await progress('code_photo_japan_browser');
            const photoJapanOutput = path.join(root, 'catalog-next-photo-japan-browser-report.json');
            need(await use.runChild({root, script: path.join(root, 'scripts/catalog-next/photo-japan-browser-acceptance.mjs'),
              args: [], cwd: browserDirectory, env: {...browserEnv, ORACLE_PATH: oraclePath,
                EXPECTED_RELEASE_SHA: candidate.runtimeSha, VERIFICATION_NONCE: nonce, OUTPUT: photoJapanOutput}}) === 0,
            'photo_japan_browser_failed');
            const photoJapanRaw = await fs.readFile(photoJapanOutput), photoJapan = JSON.parse(photoJapanRaw);
            need(photoJapanRaw.length <= 128 * 1024 && photoJapan.version === 1
              && photoJapan.kind === 'china-photo-japan-browser-v1'
              && photoJapan.release === candidate.runtimeSha && photoJapan.nonce === nonce
              && photoJapan.generationManifestSha256 === candidate.generationManifestSha256
              && photoJapan.oracleSha256 === hash(await fs.readFile(oraclePath))
              && ['passed', 'chinaPhotoPassed', 'japanFreshnessPassed', 'japanPowerApiPassed', 'japanUiPassed']
                .every(key => photoJapan[key] === true), 'photo_japan_browser_binding');
            detailsRaw = Buffer.from(JSON.stringify({...details, photoJapanReportBase64: photoJapanRaw.toString('base64'),
              photoJapanReportSha256: hash(photoJapanRaw)}) + '\n');
            need(detailsRaw.length <= 256 * 1024, 'browser_details_size');
            await fs.writeFile(detailsPath, detailsRaw, {mode: 0o600});
          }
          if (codeUpdate && (isJapanMiniRelatedCountProfile(servingPlan) || isSelectionSocialPreviewProfile(servingPlan))) {
            // Preserve the bounded MINI/count journey for both exact successors.
            // Social previews and clipboard behavior have separately sealed fixtures;
            // client selection tokens never become public controller inputs.
            await activeGuard(); await progress('code_japan_mini_related_count_browser');
            const liveOutput = path.join(browserDirectory, 'japan-mini-related-count-live.json');
            const liveStartedAt = Date.now(), oracleSha256 = hash(await fs.readFile(oraclePath));
            const restorationDiagnostics = isRestoredSharingFamilyProfile(servingPlan);
            const diagnosticPath = path.join(browserDirectory, 'sharing-restoration-live-diagnostic.json');
            let liveExit;
            try {
              liveExit = await use.runChild({root, script: path.join(root, restorationDiagnostics
                ? 'scripts/catalog-next/sharing-restoration-live.mjs' : 'scripts/catalog-next/japan-mini-related-count-live.mjs'),
                args: [], cwd: browserDirectory, env: {...browserEnv, ORACLE_PATH: oraclePath,
                  EXPECTED_RELEASE_SHA: candidate.runtimeSha, VERIFICATION_NONCE: nonce,
                  CATALOG_CODE_SCOPE: plan.codeScope, OUTPUT: liveOutput,
                  ...(restorationDiagnostics ? {SHARING_RESTORATION_LIVE_DIAGNOSTIC_OUTPUT:diagnosticPath} : {})}});
            } finally {
              if (restorationDiagnostics) await preserveSharingRestorationLiveDiagnostic({root, diagnosticPath,
                mainReportPath:liveOutput, expected:{release:candidate.runtimeSha, nonceSha256:hash(nonce),
                  oracleSha256, generationManifestSha256:candidate.generationManifestSha256,
                  startedAt:liveStartedAt, finishedAt:Date.now()}});
            }
            const liveRaw = await fs.readFile(liveOutput);
            need(liveRaw.length > 0 && liveRaw.length <= JAPAN_BROWSER_REPORT_LIMIT, 'japan_mini_related_count_live_size');
            const live = JSON.parse(liveRaw), checkedAt = Date.parse(live.checkedAt);
            need(live.release === candidate.runtimeSha && live.nonce === nonce
              && live.codeScope === plan.codeScope && live.countAcceptance === servingPlan.countAcceptance
              && live.generationManifestSha256 === candidate.generationManifestSha256 && live.oracleSha256 === oracleSha256
              && Number.isFinite(checkedAt) && checkedAt >= liveStartedAt && checkedAt <= Date.now(),
            'japan_mini_related_count_live_binding');
            await fs.writeFile(path.join(root, 'catalog-next-japan-mini-related-count-live.json'), liveRaw, {flag:'wx', mode:0o600});
            need(liveExit === 0 && japanMiniRelatedCountLiveAcceptancePassed(live), 'japan_mini_related_count_live');
            speedRaw = liveRaw;
            detailsRaw = Buffer.from(JSON.stringify({...JSON.parse(detailsRaw), passed:true, timingObserved:true,
              precedingSpeedReportSha256:hash(speedRaw), countAcceptance:servingPlan.countAcceptance,
              japanReportBase64:liveRaw.toString('base64'), japanReportSha256:hash(liveRaw)}) + '\n');
            need(detailsRaw.length <= JAPAN_BROWSER_DETAILS_LIMIT, 'browser_details_size');
            await fs.writeFile(detailsPath, detailsRaw, {mode:0o600});
          }
          if (codeUpdate && isSelectionUsabilityFamilyProfile(servingPlan)) {
            await activeGuard(); await progress('code_selection_chassis_live');
            const output = path.join(browserDirectory, 'selection-usability-live.json');
            const startedAt = new Date().toISOString(), oracleSha256 = hash(await fs.readFile(oraclePath));
            const code = await use.runChild({root, script:path.join(root, 'scripts/catalog-next/selection-usability-live.mjs'),
              args:[], cwd:browserDirectory, env:{...browserEnv, ORACLE_PATH:oraclePath,
                EXPECTED_RELEASE_SHA:candidate.runtimeSha, VERIFICATION_NONCE:nonce, OUTPUT:output}});
            const raw = await fs.readFile(output);
            need(raw.length > 0 && raw.length <= 64 * 1024, 'selection_usability_live_size');
            await fs.writeFile(path.join(root, 'catalog-next-selection-usability-live.json'), raw, {flag:'wx',mode:0o600});
            const report = JSON.parse(raw);
            need(code === 0 && selectionUsabilityLiveAcceptancePassed(report, {runtimeSha:candidate.runtimeSha,
              nonceSha256:hash(nonce), oracleSha256, generationManifestSha256:candidate.generationManifestSha256,
              startedAt, finishedAt:new Date().toISOString()}), 'selection_usability_live');
            detailsRaw = Buffer.from(JSON.stringify({...JSON.parse(detailsRaw),
              selectionUsabilityReportBase64:raw.toString('base64'), selectionUsabilityReportSha256:hash(raw)}) + '\n');
            need(detailsRaw.length <= JAPAN_BROWSER_DETAILS_LIMIT, 'browser_details_size');
            await fs.writeFile(detailsPath, detailsRaw, {mode:0o600});
          }
          if (codeUpdate && isJapanChassisReliabilityProfile(servingPlan)) {
            await activeGuard(); await progress('code_japan_fit_chassis_live');
            const output = path.join(browserDirectory, 'japan-chassis-reliability-live.json');
            const startedAt = new Date().toISOString(), oracleSha256 = hash(await fs.readFile(oraclePath));
            const code = await use.runChild({root, script:path.join(root, 'scripts/catalog-next/japan-chassis-reliability-live.mjs'),
              args:[], cwd:browserDirectory, env:{...browserEnv, ORACLE_PATH:oraclePath,
                EXPECTED_RELEASE_SHA:candidate.runtimeSha, VERIFICATION_NONCE:nonce, OUTPUT:output}});
            const raw = await fs.readFile(output);
            need(raw.length > 0 && raw.length <= 64 * 1024, 'japan_chassis_reliability_live_size');
            await fs.writeFile(path.join(root, 'catalog-next-japan-chassis-reliability-live.json'), raw, {flag:'wx',mode:0o600});
            const report = JSON.parse(raw);
            need(code === 0 && japanChassisReliabilityLiveAcceptancePassed(report, {runtimeSha:candidate.runtimeSha,
              nonceSha256:hash(nonce), oracleSha256, generationManifestSha256:candidate.generationManifestSha256,
              startedAt, finishedAt:new Date().toISOString()}), 'japan_chassis_reliability_live');
            detailsRaw = Buffer.from(JSON.stringify({...JSON.parse(detailsRaw),
              japanChassisReliabilityReportBase64:raw.toString('base64'), japanChassisReliabilityReportSha256:hash(raw)}) + '\n');
            need(detailsRaw.length <= JAPAN_BROWSER_DETAILS_LIMIT, 'browser_details_size');
            await fs.writeFile(detailsPath, detailsRaw, {mode:0o600});
          }
          if (codeUpdate && !successor && JAPAN_BROWSER_CODE_SCOPES.has(plan.codeScope) && !isJapanMiniRelatedCountProfile(servingPlan)
            && !isSelectionSocialPreviewProfile(servingPlan)) {
            await activeGuard(); await progress('code_japan_browser');
            const japanOutput = path.join(browserDirectory, 'japan-browser-report.json'), japanStartedAt = Date.now();
            let failedJapanStage;
            try {
              const japanExit = await use.runChild({root, script: path.join(root, 'scripts/catalog-next/japan-browser-acceptance.mjs'),
                args: [], cwd: browserDirectory, env: {...browserEnv, ORACLE_PATH: oraclePath,
                  EXPECTED_RELEASE_SHA: candidate.runtimeSha, VERIFICATION_NONCE: nonce, OUTPUT: japanOutput,
                  CATALOG_CODE_SCOPE: plan.codeScope,
                  ...(observedJapanTiming ? {CATALOG_JAPAN_TIMING_POLICY: JAPAN_OBSERVED_TIMING_POLICY} : {}),
                  CATALOG_JAPAN_POWER_ORDER_REQUIRED: japanPowerOrderRequired(servingPlan) ? '1' : '0',
                  CATALOG_JAPAN_PRICE_SORT_REQUIRED: japanPriceSortRequired(servingPlan) ? '1' : '0',
                  CATALOG_JAPAN_EXACT_COUNT_REQUIRED: japanExactCountRequired(servingPlan) ? '1' : '0',
                  CATALOG_JAPAN_MODEL_COVERAGE_REQUIRED: japanSourceBoundedIncrementalRequired(servingPlan) || japanSourceCountRequired(servingPlan) ? '1' : '0',
                  CATALOG_JAPAN_SOURCE_COUNT_REQUIRED: japanSourceCountRequired(servingPlan) ? '1' : '0',
                  CATALOG_JAPAN_A4_POWER160_CONTINUATION_REQUIRED: japanA4Power160ContinuationRequired(servingPlan) ? '1' : '0',
                  CATALOG_JAPAN_CROSSOVER_POWER160_REQUIRED: japanSourceSelectionRequired(servingPlan) ? '1' : '0',
                  CATALOG_JAPAN_SOURCE_PRICE_ORDER_REQUIRED: japanSourcePriceOrderRequired(servingPlan) ? '1' : '0',
                  CATALOG_JAPAN_RUB_PRICE_DISPLAY_REQUIRED: japanRubPriceDisplayRequired(servingPlan) ? '1' : '0',
                  CATALOG_JAPAN_NUMERIC_COUNT_REQUIRED: japanNumericCountRequired(servingPlan) ? '1' : '0',
                  CATALOG_JAPAN_NUMERIC_LABEL_ONLY_REQUIRED: japanNumericLabelOnlyRequired(servingPlan) ? '1' : '0',
                  CATALOG_JAPAN_SANCTIONS_UI_REQUIRED: japanSanctionsUiRequired(servingPlan) ? '1' : '0',
                  CATALOG_JAPAN_BRAND_DIRECTORY_REQUIRED: japanBrandDirectoryRequired(servingPlan) ? '1' : '0'}});
              let japanRaw;
              try { japanRaw = await fs.readFile(japanOutput); }
              catch (error) { need(japanExit === 0, 'japan_browser_failed'); throw error; }
              try {
                await onProgress({phase: 'code_japan_report_observed', market: 'china', applicationBuilds: 0,
                  bytes: japanRaw.length, exitCode: Number.isSafeInteger(japanExit) ? japanExit : null,
                  sha256: hash(japanRaw)});
              } catch { /* An optional observation cannot replace the gate failure. */ }
              let japan, bindingFinishedAt;
              try {
                need(japanRaw.length <= (observedJapanTiming ? JAPAN_BROWSER_REPORT_LIMIT : 128 * 1024), 'japan_browser_binding');
                japan = JSON.parse(japanRaw);
                const checkedAt = Date.parse(japan.checkedAt);
                need(japan.version === 1 && japan.kind === 'catalog-japan-browser-v1' && japan.codeScope === plan.codeScope
                  && japan.countAcceptance === servingPlan.countAcceptance
                  && japan.release === candidate.runtimeSha && japan.nonce === nonce
                  && japan.generationManifestSha256 === candidate.generationManifestSha256
                  && japan.oracleSha256 === hash(await fs.readFile(oraclePath))
                  && Number.isFinite(checkedAt) && checkedAt >= japanStartedAt && checkedAt <= (bindingFinishedAt = Date.now()), 'japan_browser_binding');
              } catch (error) {
                try {
                  const diagnostic = japanBrowserBindingFailureDiagnostic(japanRaw, {
                    expected: {codeScope: plan.codeScope, countAcceptance: servingPlan.countAcceptance,
                      release: candidate.runtimeSha, nonce, generationManifestSha256: candidate.generationManifestSha256,
                      oracleSha256: hash(await fs.readFile(oraclePath))}, childExitCode: japanExit,
                    startedAt: japanStartedAt, finishedAt: bindingFinishedAt ?? Date.now(), observedTiming: observedJapanTiming});
                  await fs.writeFile(path.join(root, 'catalog-next-japan-browser-binding-failure.json'),
                    JSON.stringify(diagnostic) + '\n', {flag: 'wx', mode: 0o600});
                } catch { /* Keep the exact original rejection if diagnostics cannot be saved. */ }
                throw error;
              }
              // Keep the exact bound report after staging cleanup, including a
              // failed gate's diagnostic report. Copying it never grants acceptance.
              await fs.writeFile(path.join(root, 'catalog-next-japan-browser-report.json'), japanRaw, {flag: 'wx', mode: 0o600});
              if (japan.passed === false && typeof japan.error?.stage === 'string'
                && /^[a-z][a-z0-9_]{0,79}$/.test(japan.error.stage))
                failedJapanStage = japan.error.stage;
              need(japanExit === 0, 'japan_browser_failed');
              need(['passed', 'japanFreshnessPassed', 'japanPowerApiPassed', 'japanUiPassed', 'japanVisibilityPassed', 'readOnlyBrowserFence']
                  .every(key => japan[key] === true)
                && ['productionMutations', 'directSupplierApiRequests'].every(key => japan[key] === 0), 'japan_browser_binding');
              if (['catalog-japan-completion-v1', 'catalog-japan-completion-v2', 'catalog-japan-usability-v1', JAPAN_PAGINATION_CODE_SCOPE, JAPAN_STABILITY_CODE_SCOPE].includes(plan.codeScope)) need(
                ['japanPetrolPowerUiPassed', 'japanDetailPowerInputPassed', 'japanDeliveredCalculationPassed']
                  .every(key => japan[key] === true)
                && Number.isSafeInteger(japan.japanPreviewCalculationRequests) && japan.japanPreviewCalculationRequests >= 1
                && japan.japanPreviewCalculationRequests <= 2, 'japan_browser_binding');
              if (plan.codeScope === 'catalog-japan-usability-v1') need(
                ['japanBrandDirectoryPassed','japanFullPagesPassed','japanKnownPowerOrderPassed','japanVehiclePolicyPassed','japanQuietCatalogPassed']
                  .every(key => japan[key] === true), 'japan_browser_binding');
              if (paginationCodeUpdate) need(['japanFullPagesPassed', 'japanPagination24Passed', 'japanCatalogWarningRemovedPassed']
                .every(key => japan[key] === true), 'japan_browser_binding');
              if (stabilityCodeUpdate) need(['japanModelSelectionPassed', 'japanCombinedFiltersPassed',
                'japanRelatedCardsPassed', 'japanVehiclePolicyPassed'].every(key => japan[key] === true), 'japan_browser_binding');
              if (japanPowerOrderRequired(servingPlan)) need(japan.japanPowerOrderPassed === true, 'japan_browser_binding');
              if (japanBrandDirectoryRequired(servingPlan)) need(japan.japanBrandDirectoryPassed === true, 'japan_browser_binding');
              if (japanPriceSortRequired(servingPlan)) need(japan.japanPriceSortRequired === true && japan.japanPriceSortPassed === true
                && japan.japanCountDisplayPassed === true, 'japan_browser_binding');
              if (japanExactCountRequired(servingPlan)) need(japan.japanExactCountRequired === true && japan.japanExactCountPassed === true
                && japan.japanModelCoveragePassed === true, 'japan_browser_binding');
              if (japanSourceBoundedIncrementalRequired(servingPlan)) need(japanSourceBoundedAcceptancePassed(japan), 'japan_browser_binding');
              const sourcePriceOrder = japanSourcePriceOrderRequired(servingPlan);
              const numericCountLabel = japanNumericCountRequired(servingPlan);
              need(japanSanctionsUiRequired(servingPlan) ? japanSanctionsUiAcceptancePassed(japan)
                : japan.japanSanctionsUiRequired === undefined && japan.japanSanctionsUiPassed === undefined
                  && japan.checks?.sanctionsUi === undefined, 'japan_sanctions_ui_binding');
              need(japanNumericLabelOnlyRequired(servingPlan) ? japan.japanNumericLabelOnlyRequired === true
                : japan.japanNumericLabelOnlyRequired === undefined || japan.japanNumericLabelOnlyRequired === false,
              'japan_numeric_label_only_binding');
              need(numericCountLabel ? japan.japanNumericCountRequired === true
                : japan.japanNumericCountRequired === undefined || japan.japanNumericCountRequired === false, 'japan_numeric_count_binding');
              if (numericCountLabel) need(japanCatalogUiAcceptancePassed(japan), 'japan_catalog_ui_binding');
              if (japanSourceCountRequired(servingPlan)) need(japanSourceCountAcceptancePassed(japan,
                {auctionDatabaseLabel: sourcePriceOrder,numericCountLabel}), 'japan_browser_binding');
              if (japanA4Power160ContinuationRequired(servingPlan)) need(japanA4Power160ContinuationAcceptancePassed(japan,
                {auctionDatabaseLabel: sourcePriceOrder,numericCountLabel}), 'japan_browser_binding');
              if (sourcePriceOrder) need(japanSourcePriceOrderAcceptancePassed(japan), 'japan_browser_binding');
              need(japanRubPriceDisplayRequired(servingPlan)
                ? japanRubPriceDisplayAcceptancePassed(japan)
                : !Object.hasOwn(japan, 'japanRubPriceDisplayRequired') && !Object.hasOwn(japan, 'japanRubPriceDisplayPassed')
                  && !Object.hasOwn(japan.checks?.priceSort ?? {}, 'priceDisplay'), 'japan_rub_price_binding');
              if (japanSourceSelectionRequired(servingPlan)) need(japanSourceSelectionAcceptancePassed(japan), 'japan_browser_binding');
              if (observedJapanTiming) {
                need(japan.timingPolicy === JAPAN_OBSERVED_TIMING_POLICY && japan.speedGateRequired === false
                  && japan.speedPassed === null && japan.timingObserved === true, 'japan_timing_binding');
                speedRaw = japanRaw;
              }
              // Preserve the already bound CRM/photo evidence when this profile
              // additionally verifies Japan's ordinary 24-row continuation.
              detailsRaw = Buffer.from(JSON.stringify({...JSON.parse(detailsRaw), japanReportBase64: japanRaw.toString('base64'),
                japanReportSha256: hash(japanRaw),
                ...(japanCountAcceptance(servingPlan) === undefined ? {} : {countAcceptance: japanCountAcceptance(servingPlan)}),
                ...(observedJapanTiming ? {passed: true, timingObserved: true, precedingSpeedReportSha256: hash(speedRaw)} : {})}) + '\n');
              need(detailsRaw.length <= (observedJapanTiming ? JAPAN_BROWSER_DETAILS_LIMIT : 256 * 1024), 'browser_details_size');
              await fs.writeFile(detailsPath, detailsRaw, {mode: 0o600});
            } catch (error) {
              if (stabilityCodeUpdate && failedJapanStage !== undefined) {
                // Read only the five bounded saved slots while this candidate
                // still serves. Rollback may overwrite them with older code.
                // Diagnostics cannot replace the original gate failure.
                try {
                  const saved = await use.inspectSavedActiveStabilityFailure({env: environment});
                  const raw = Buffer.from(JSON.stringify({...saved, capture: {version: 1, stage: 'before_rollback',
                    runtimeSha: servingPlan.runtimeSha, controllerSha, nonce, failedStage: failedJapanStage,
                    capturedAt: new Date().toISOString()}}, null, 2) + '\n');
                  need(raw.length <= 32 * 1024, 'japan_failure_snapshot_size');
                  await fs.writeFile(path.join(root, 'catalog-next-japan-source-failure-report.json'), raw,
                    {mode: 0o600, flag: 'wx', signal: AbortSignal.timeout(1000)});
                } catch {}
              }
              throw error;
            }
          }
          }
          if (georgia) await progress('code_post_browser_authority');
          await activeGuard();
          if (georgia) await progress('code_post_browser_health');
          await use.health(candidate.runtimeSha);
          if (georgia) await progress('code_browser_evidence');
          const saved = await session.call('browser_evidence', {speedBase64: speedRaw.toString('base64'), detailsBase64: detailsRaw.toString('base64')});
          need(saved?.saved === true && saved.speedReportSha256 === hash(speedRaw) && saved.detailsReportSha256 === hash(detailsRaw), 'browser_persistence');
          if (georgia) await progress('code_browser_accept');
          const outcome = await session.call('accept', {verdict: {release: candidate.runtimeSha, nonce, passed: true,
            functionalPassed: true, speedPassed: !codeUpdate || observedTiming ? null : true,
            ...(!codeUpdate ? {verification:'china-generation-http-v1', browserExecuted:false} : {}),
            ...(codeUpdate && japanCountAcceptance(servingPlan) !== undefined ? {countAcceptance: japanCountAcceptance(servingPlan)} : {}),
            ...(observedTiming ? {timingPolicy, speedGateRequired: false, timingObserved: true} : {}),
            reportSha256: hash(Buffer.concat([speedRaw, detailsRaw])),
            speedReportSha256: hash(speedRaw), detailsReportSha256: hash(detailsRaw)}});
          if (georgia) await progress('code_host_receipt_validation');
          need(outcome?.accepted === true && HASH.test(outcome.hostReceiptSha256 ?? '')
            && hash(decode(outcome.hostReceiptBase64)) === outcome.hostReceiptSha256, 'host_acceptance');
          const proof = {kind: 'china-accepted-proof-v1', hostReceiptBase64: outcome.hostReceiptBase64, hostReceiptSha256: outcome.hostReceiptSha256};
          validateChinaGenerationReference({...candidate, proof}, {requireAccepted: true});
          const receipt = JSON.parse(decode(outcome.hostReceiptBase64));
          need(receipt.nonce === nonce && receipt.browser.reportSha256 === hash(Buffer.concat([speedRaw, detailsRaw])), 'host_browser_binding');
          acceptedReceiptSha256 = outcome.hostReceiptSha256;
          if (georgia) await progress('code_host_receipt_validated');
          return {kind: 'accepted', evidence: {...proof, browserSpeedBytes: speedRaw, browserDetailsBytes: detailsRaw}};
        },
        async afterCommit({accepted, intent, assertAuthority: committedAuthority}) {
          need(!closed && acceptedReceiptSha256 && typeof committedAuthority === 'function', 'retire_state');
          need(inspectChinaPublicationState({accepted, intent}).status === 'resolved'
            && accepted.value.current?.generationId === candidate.generationId
            && accepted.value.current.proof.hostReceiptSha256 === acceptedReceiptSha256
            && equal(intent.value.candidate, candidate), 'retire_commit');
          await committedAuthority();
          const result = await session.call('retire', {acceptedState: accepted.value,
            acceptedETag: accepted.etag, acceptedStateSha256: accepted.sha256});
          await committedAuthority();
          need(Number.isSafeInteger(result?.retiredContainers) && result.retiredContainers >= 0 && result.retiredContainers <= 1
            && result.directoriesDeleted === 0 && result.imagesDeleted === 0
            && Number.isSafeInteger(result.filesDeleted) && result.filesDeleted >= 0
            && Number.isSafeInteger(result.freedBytes) && result.freedBytes >= 0, 'retire_result');
          return {completed: true, retiredContainers: result.retiredContainers, filesDeleted: result.filesDeleted, freedBytes: result.freedBytes};
        },
        async close() {
          if (closed) return; closed = true;
          try { await session.close(); }
          catch (error) { await stop(session); throw error; }
          // The durable private generation remains in REG; remove only this
          // invocation's restored/compressed working copy after the host closes.
          await fs.rm(directory, {recursive: true, force: true});
        },
      };
    } catch (error) {
      await stop(session); await fs.rm(directory, {recursive: true, force: true});
      const failure = Error(/^china_[a-z0-9_]+$/.test(error?.message ?? '') ? error.message : 'china_daily_release_stage_failed');
      // Optional public observations must survive normalization without ever
      // replacing the gate failure or changing the rollback path.
      try { failure.stateStorageFailure = checkedChinaStateStorageFailure(error?.stateStorageFailure); } catch {}
      try {
        const descriptor = error && typeof error === 'object' && !types.isProxy(error)
          ? Object.getOwnPropertyDescriptor(error, 'imageStorageFailure') : undefined;
        if (descriptor && Object.hasOwn(descriptor, 'value'))
          failure.imageStorageFailure = checkedChinaImageStorageFailure(descriptor.value);
      } catch {}
      try { if (error?.serverSpeed !== undefined) failure.serverSpeed = checkedServerSpeedReport(error.serverSpeed); } catch {}
      try { if (error?.homePhaseTiming !== undefined)
        failure.homePhaseTiming = checkedHomePhaseTimingReport(error.homePhaseTiming, {runtimeSha: candidate.runtimeSha, nonce}); } catch {}
      throw failure;
    }
  }

  async function recoverRelease({intent, assertAuthority}) {
    validateChinaPublicationIntent(intent?.value);
    need(typeof assertAuthority === 'function', 'recovery_authority'); await assertAuthority();
    const directory = await fs.mkdtemp(path.join(await fs.realpath(runnerTemp), 'china-daily-recovery-')); let session;
    try {
      session = await use.openSession({root, directory, privateKey});
      const outcome = await session.call('recover', {runtimeSha: intent.value.candidate.runtimeSha, nonce: intent.value.nonce});
      await session.close(); session = null; await assertAuthority();
      if (outcome?.status === 'pending') return null;
      if (outcome?.status === 'accepted') {
        const receipt = JSON.parse(decode(outcome.hostReceiptBase64));
        const detailsLimit = receipt.transition === 'code-update' && receipt.codeScope === JAPAN_STABILITY_CODE_SCOPE
          && receipt.acceptancePolicy === JAPAN_OBSERVED_TIMING_POLICY
          ? JAPAN_BROWSER_DETAILS_LIMIT : 256 * 1024;
        return {kind: 'accepted', evidence: {
          hostReceiptBase64: outcome.hostReceiptBase64, hostReceiptSha256: outcome.hostReceiptSha256,
          browserSpeedBytes: decode(outcome.browserSpeedBase64), browserDetailsBytes: decode(outcome.browserDetailsBase64, detailsLimit)}};
      }
      need(outcome?.status === 'rolled_back', 'recovery_status');
      decode(outcome.hostRollbackBase64);
      return {kind: 'rolled_back', evidence: {hostRollbackBase64: outcome.hostRollbackBase64, hostRollbackSha256: outcome.hostRollbackSha256}};
    } finally { await stop(session); await fs.rm(directory, {recursive: true, force: true}); }
  }
  async function retireHost({previousAccepted, acceptedPublication, readState, assertAuthority}) {
    need(typeof readState === 'function' && typeof assertAuthority === 'function', 'retirement_authority');
    validateChinaAcceptedState(previousAccepted?.value);
    need(inspectChinaPublicationState(acceptedPublication).status === 'resolved', 'retirement_publication');
    await assertAuthority(); const currentState = await readState(); await assertAuthority();
    const directory = await fs.mkdtemp(path.join(await fs.realpath(runnerTemp), 'china-daily-retirement-')); let session;
    try {
      session = await use.openSession({root, directory, privateKey});
      const result = await session.call('retire_recovery', {previousAccepted, acceptedPublication, currentState});
      await session.close(); session = null; await assertAuthority();
      need(Number.isSafeInteger(result?.retiredContainers) && result.retiredContainers >= 0 && result.retiredContainers <= 1
        && result.directoriesDeleted === 0 && result.imagesDeleted === 0
        && Number.isSafeInteger(result.filesDeleted) && result.filesDeleted >= 0
        && Number.isSafeInteger(result.freedBytes) && result.freedBytes >= 0, 'retirement_result');
      return {completed: true, retiredContainers: result.retiredContainers, filesDeleted: result.filesDeleted, freedBytes: result.freedBytes};
    } finally { await stop(session); await fs.rm(directory, {recursive: true, force: true}); }
  }

  /** Separate from container/private-file retirement. Only the resolved private
   * publication authorizes a target; a caller cannot supply an image ID. */
  async function retireTerminalAppImage({publication, readState, assertAuthority}) {
    // Failure attribution is observational; the existing phase/removal flags still decide uncertainty.
    let directory, session, phase = 'proof', failurePhase = 'proof', removalRequested = false;
    try {
      need(typeof readState === 'function' && typeof assertAuthority === 'function', 'app_image_authority');
      publication = structuredClone({accepted: publication?.accepted, intent: publication?.intent});
      need(inspectChinaPublicationState(publication).status === 'resolved', 'app_image_publication');
      const intent = publication.intent.value;
      const target = intent?.status === 'committed' ? intent.previous.value?.rollback
        : intent?.status === 'aborted' && intent.transition === 'code-update'
          && intent.resolution?.kind === 'rolled_back' ? intent.candidate : null;
      const witnessSha256 = digest(publication);
      const authority = async () => {
        phase = 'authority'; failurePhase = 'authority';
        await assertAuthority();
        const value = await readState();
        await assertAuthority();
        const currentState = {accepted: value?.accepted, intent: value?.intent};
        need(inspectChinaPublicationState(currentState).status === 'resolved'
          && equal(currentState, publication), 'app_image_authority_changed');
        return currentState;
      };
      const checkedResult = value => {
        phase = 'proof'; failurePhase = 'result_binding';
        const result = checkedTerminalAppImageCleanupReport(value);
        need(result.witnessSha256 === witnessSha256
          && (target ? result.status !== 'not_applicable' && result.runtimeSha === target.runtimeSha && result.imageId === target.imageId
            : result.status === 'not_applicable'), 'app_image_result_binding');
        return result;
      };
      await authority();
      phase = 'proof'; failurePhase = 'policy';
      // Reuse the reviewed absolute pins without invoking its legacy cleanup.
      // The host independently pins these exact source bytes before import.
      const filename = path.join(root, 'scripts/regcloud-release-retention.py');
      const before = await fs.lstat(filename);
      need(before.isFile() && !before.isSymbolicLink() && before.nlink === 1 && before.size > 0
        && before.size <= 64 * 1024, 'app_image_policy');
      const raw = await fs.readFile(filename);
      need(raw.length === before.size && sameFile(before, await fs.lstat(filename)), 'app_image_policy_changed');
      directory = await fs.mkdtemp(path.join(await fs.realpath(runnerTemp), 'china-terminal-app-image-'));
      phase = 'transport'; failurePhase = 'host_prepare';
      const searchRollback = priorRemovalB493(witnessSha256, intent);
      const historical = searchRollback || priorRemoval163(witnessSha256, intent);
      const verificationRoot = searchRollback ? await verificationRootB493(root, directory)
        : historical ? await verificationRoot163(root, directory) : root;
      session = await use.openSession({root: verificationRoot, directory, privateKey});
      const currentState = await authority();
      phase = 'transport'; failurePhase = 'host_prepare';
      let value = await session.call('retire_terminal_app_image', {action: 'prepare', publication, currentState,
        policySource: raw.toString('utf8'), policySourceSha256: hash(raw)});
      if (historical) requireAbsent163(value);
      if (value?.kind === 'china-terminal-app-image-prepared-v1') {
        phase = 'proof'; failurePhase = 'prepare_binding';
        need(value.version === 1 && Object.keys(value).sort().join(',') ===
          ['version', 'kind', 'runtimeSha', 'imageId', 'witnessSha256'].sort().join(',')
          && target && value.runtimeSha === target.runtimeSha && value.imageId === target.imageId
          && value.witnessSha256 === witnessSha256, 'app_image_prepare_binding');
        const refreshed = await authority();
        phase = 'transport'; failurePhase = 'host_remove';
        removalRequested = true;
        value = await session.call('retire_terminal_app_image', {action: 'remove', publication, currentState: refreshed});
      }
      const result = checkedResult(value);
      await authority();
      phase = 'close'; failurePhase = 'close';
      const closed = await session.close();
      need(closed?.closed === true && closed?.readOnly === false, 'app_image_close');
      session = null;
      await authority();
      return result;
    } catch (cause) {
      const error = Error('china_daily_release_app_image_cleanup_failed');
      try {
        const evidence = cause && ['object', 'function'].includes(typeof cause) && !types.isProxy(cause)
          ? Object.getOwnPropertyDescriptor(cause, 'stateStorageFailure') : undefined;
        if (evidence && Object.hasOwn(evidence, 'value') && !types.isProxy(evidence.value))
          error.stateStorageFailure = checkedChinaStateStorageFailure(evidence.value);
      } catch {}
      const descriptor = cause && ['object', 'function'].includes(typeof cause) && !types.isProxy(cause)
        ? Object.getOwnPropertyDescriptor(cause, 'appImageCleanup') : undefined;
      const pending = descriptor && Object.hasOwn(descriptor, 'value')
        ? terminalAppImageCleanupPending(cause)
        : Object.freeze({version: 1, kind: 'china-terminal-app-image-cleanup-v1', completed: false,
          status: 'pending', uncertain: removalRequested || phase === 'close',
          errorCode: phase === 'authority' ? 'authority_unavailable'
            : ['transport', 'close'].includes(phase) ? 'transport_unknown' : 'proof_invalid'});
      error.appImageCleanup = Object.freeze({...pending,
        failureDiagnostic: terminalAppImageCleanupFailureDiagnostic(cause, failurePhase)});
      throw error;
    } finally {
      await stop(session);
      if (directory) await fs.rm(directory, {recursive: true, force: true});
    }
  }
  return Object.freeze({stageRelease: args => stage('generation-update', args),
    stageCodeRelease: args => stage('code-update', args), recoverRelease, retireHost, retireTerminalAppImage});
}


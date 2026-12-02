import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {isSelectionSocialPreviewFamilyProfile as isLegacySelectionSocialPreviewProfile,
  isSelectionSharingCompatibilityProfile} from './selection-sharing-compatibility-code-scope.mjs';
import {isRestoredSharingFamilyProfile, isSelectionUsabilityFamilyProfile, isSelectionEntryFamilyProfile} from './selection-usability-code-scope.mjs';
import {isJapanChassisReliabilityFamilyProfile as isJapanChassisReliabilityProfile} from './selection-usability-code-scope.mjs';
import {JAPAN_CHASSIS_RELIABILITY_FIXTURES,checkedJapanChassisReliabilityFixture} from './japan-chassis-reliability-browser.mjs';
import {SELECTION_USABILITY_FIXTURES, SELECTION_ENTRY_FIXTURES, checkedStaffSelectionEntryFixture, checkedSelectionNavigationFixture,
  checkedSelectionFilterUsabilityFixture} from './selection-usability-browser.mjs';
import {checkedJapanMiniRelatedCountFixture} from './japan-mini-related-count-browser.mjs';
import {checkedPreparedChinaDetailCityFixture,
  checkedSelectionSanctionsFixture} from './selection-city-sharing-browser.mjs';
import {checkedDealerSelectionSharingFixture} from './sharing-restoration-browser.mjs';

const need = (value, code) => { if (!value) throw Error('selection_social_preview_fixture_' + code); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value, expected) => object(value) && Object.keys(value).length === expected.length
  && expected.every(key => Object.hasOwn(value, key));
const empty = value => Array.isArray(value) && value.length === 0;
const hash = value => createHash('sha256').update(value).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const identity = (report, plan, treeKey = 'runtimeTree') => revision(plan?.runtimeSha) && revision(plan?.runtimeTree)
  && report?.runtimeSha === plan.runtimeSha && report?.[treeKey] === plan.runtimeTree;
const time = report => typeof report.startedAt === 'string' && typeof report.finishedAt === 'string'
  && Number.isFinite(Date.parse(report.startedAt)) && Number.isFinite(Date.parse(report.finishedAt))
  && Date.parse(report.finishedAt) >= Date.parse(report.startedAt);
const pngName = name => typeof name === 'string' && /^[\w.-]+\.png$/.test(name);
const isSelectionSocialPreviewProfile = plan => isLegacySelectionSocialPreviewProfile(plan) || isRestoredSharingFamilyProfile(plan);
const clipboardChecks = Object.freeze(['customTitleStored', 'filtersAndCityPreserved', 'urlOnly',
  'deniedClipboardVisible', 'manualSelection', 'responsiveFallback', 'retryReusesLink', 'missingClipboardVisible',
  'titleChangeInvalidates', 'filtersChangeInvalidates', 'closeReopenPreserves', 'nativeCancelDoesNotCopy',
  'repeatedNativeDeniedFallsBack', 'successfulRetry', 'stalePreparationNotShared', 'noRawError', 'noFalseCopied']);
// Fixed by the real compiled-route fixture before the runtime is frozen.
export const SELECTION_SOCIAL_HTTP_CASES = Object.freeze([
  {id:'default-all-agents', checks:['completeHead', 'allUserAgents', 'sameHtml', 'noServerRedirect', 'compactHtml']},
  {id:'custom-title', checks:['storedTitle', 'headTitle', 'escapedHtml', 'noScriptInjection']},
  {id:'legacy-links', checks:['originalTokens', 'previousRevision', 'newRevision', 'unchangedRecords', 'filtersPreserved']},
  {id:'dealer-photo-fallbacks', checks:['banner', 'mobileBanner', 'extraBanner', 'logo', 'headerIcon', 'noInventedImage', 'jpegMetadata',
    'staticAssetJpeg', 'staticAssetBounds', 'staticAssetTraversal', 'staticAssetHeadParity']},
  {id:'unavailable-private', checks:['missing404', 'unpublished404', 'noPrivateLeak', 'storageFailure503']},
  {id:'legacy-offer', checks:['stableIdentity', 'calculationContext', 'canonicalPreserved', 'websiteDestination', 'noSelectionLookup']},
  {id:'redirect-city-fallbacks', checks:['selectionCity', 'blockedStorage', 'offerPreserved', 'invalidCity', 'unsafeTargetRejected']},
  {id:'head-parity', checks:['success', 'missing', 'unavailable', 'noBody', 'sameHeaders']},
].map(row => Object.freeze({id:row.id, checks:Object.freeze(row.checks)})));

// The successor adds checks without changing the accepted R2 receipt contract.
export const SELECTION_SHARING_COMPATIBILITY_SOCIAL_HTTP_CASES = Object.freeze([
  ...SELECTION_SOCIAL_HTTP_CASES,
  Object.freeze({id:'public-preview-robots', checks:Object.freeze(['shortLinkAllowed',
    'uploadedDealerPhotoAllowed', 'staticDealerPhotoAllowed', 'catalogPhotosPreserved',
    'privateApiBlocked', 'sitemapsPreserved'])}),
]);
export const SELECTION_SHARING_COMPATIBILITY_CLIPBOARD_CHECKS = Object.freeze([
  ...clipboardChecks, 'legacyRetryInsideClick', 'deniedAsyncNativeClipboard', 'missingAsyncNativeClipboard',
  'actualClipboardTextMatches', 'nativeCopyFailureVisible', 'temporaryCopyFieldCleanup', 'staleAsyncFailureNotCopied',
]);
export const SHARING_RESTORATION_CLIPBOARD_CHECKS = Object.freeze([
  ...SELECTION_SHARING_COMPATIBILITY_CLIPBOARD_CHECKS.filter(name => name !== 'urlOnly'),
  'captionAndUrl', 'linkRemainsVisible',
]);
const socialCasesForPlan = plan => isSelectionSharingCompatibilityProfile(plan)
  ? SELECTION_SHARING_COMPATIBILITY_SOCIAL_HTTP_CASES : SELECTION_SOCIAL_HTTP_CASES;
const clipboardChecksForPlan = plan => isRestoredSharingFamilyProfile(plan) ? SHARING_RESTORATION_CLIPBOARD_CHECKS
  : isSelectionSharingCompatibilityProfile(plan) ? SELECTION_SHARING_COMPATIBILITY_CLIPBOARD_CHECKS : clipboardChecks;

export function checkedSelectionSocialHttpFixture(report, plan) {
  if (isRestoredSharingFamilyProfile(plan)) return checkedSharingRestorationNextFixture(report, plan);
  need(keys(report, ['version', 'kind', 'mode', 'runtimeSha', 'runtimeTree', 'workingTreeClean',
    'startedAt', 'finishedAt', 'passed', 'httpVerified', 'browserVerified', 'externalRequests', 'pageErrors', 'realMessengerDeliveryTested', 'cases', 'screenshots'])
    && report.version === 1 && report.kind === 'selection-social-preview-http-v1' && report.mode === 'local-fixture'
    && report.passed === true && report.httpVerified === true && report.browserVerified === false
    && report.workingTreeClean === true && identity(report, plan) && time(report)
    && report.realMessengerDeliveryTested === false && empty(report.externalRequests) && empty(report.pageErrors)
    && empty(report.screenshots), 'social_report');
  const cases = socialCasesForPlan(plan);
  need(cases.length > 0 && Array.isArray(report.cases)
    && report.cases.length === cases.length, 'social_matrix');
  const expected = new Map(cases.map(row => [row.id, row.checks]));
  for (const row of report.cases) {
    const checks = expected.get(row?.id);
    need(checks && expected.delete(row.id) && keys(row, ['id', 'passed', 'checks']) && row.passed === true
      && keys(row.checks, checks) && checks.every(key => row.checks[key] === true), 'social_checks');
  }
  need(expected.size === 0, 'social_matrix');
  return report;
}

// The historical compiled-route receipt cannot stand in for a real Next response.
// These additional contracts apply only to the exact restoration successor.
export const SHARING_RESTORATION_NEXT_CASES = Object.freeze([
  {id:'default-crawler-head', checks:['realNext', 'crawlerHead', 'defaultTitle', 'description', 'canonical']},
  {id:'custom-crawler-head', checks:['realNext', 'crawlerHead', 'storedTitle', 'escapedText', 'photoPreserved']},
  {id:'issued-token-compatibility', checks:['originalTokens', 'previousRevision', 'currentRevision', 'unchangedRecords', 'filtersPreserved']},
  {id:'public-jpeg', checks:['actualRoute', 'jpegDecoded', 'headParity', 'publicCache']},
  {id:'unavailable-private', checks:['legacySoft404Status', 'noindexNofollow', 'noPrivateLeak', 'noSelectionMetadata']},
  {id:'head-parity', checks:['success', 'missing', 'unpublished', 'noBody']},
  {id:'redirect-city-390', checks:['realHydration', 'exactDestination', 'selectionCity', 'priorCityReplaced', 'blockedLocalStorage', 'noScriptLink', 'noPageErrors']},
  {id:'redirect-city-1440', checks:['realHydration', 'exactDestination', 'selectionCity', 'priorCityReplaced', 'blockedLocalStorage', 'noScriptLink', 'noPageErrors']},
  {id:'public-preview-robots', checks:['shortLinkAllowed', 'dealerPhotoAllowed', 'privateApiBlocked', 'sitemapsPreserved']},
].map(row => Object.freeze({id:row.id, checks:Object.freeze(row.checks)})));
export const SHARING_RESTORATION_OFFER_CASES = Object.freeze([
  {scenario:'legacy-message', checks:['captionAndUrl', 'savedCalculationPreserved', 'cityPreserved', 'dealerPreserved', 'defaultAndEstimatePreserved', 'miniPreserved', 'readyUrlVisible', 'explicitSendUsesNative', 'nativeDialogShareAccessible']},
  {scenario:'unfinished-calculation', checks:['missingPowerShareAllowed', 'pendingShareAllowed', 'invalidEstimateOmitted', 'staleTotalOmitted', 'unsafeSpecsOmitted', 'noCalculationRequests', 'currentDraftCityPreserved']},
  {scenario:'clipboard-recovery', checks:['realCopyPaste', 'urlVisibleAfterSuccess', 'noFalseSuccess', 'trustedClick', 'noExtraShortenerCall', 'fullMessageCopied']},
  {scenario:'cancel-and-stale', checks:['nativeCancelNoCopy', 'staleResponseSuppressed', 'readyUrlInvalidatedOnChange', 'newParametersProduceNewTarget']},
].map(row => Object.freeze({scenario:row.scenario, checks:Object.freeze(row.checks)})));

function checkedRestorationScreenshots(report, suffix, code) {
  need(Array.isArray(report.screenshots) && report.screenshots.length === 2, code);
  const widths = new Set([390, 1440]);
  for (const row of report.screenshots) need(keys(row, ['width', 'height', 'path', 'sha256'])
    && widths.delete(row.width) && row.height === 850
    && row.path === row.width + suffix && digest(row.sha256), code);
  need(widths.size === 0, code);
}

export function checkedSharingRestorationNextFixture(report, plan) {
  need(isRestoredSharingFamilyProfile(plan) && keys(report, ['version', 'kind', 'mode', 'runtimeSha', 'runtimeTree',
    'workingTreeClean', 'startedAt', 'finishedAt', 'passed', 'httpVerified', 'browserVerified', 'productionNextVerified',
    'realMessengerDeliveryTested', 'externalRequests', 'pageErrors', 'nextBuildId', 'screenshots', 'cases'])
    && report.version === 1 && report.kind === 'selection-social-preview-next-v1' && report.mode === 'local-fixture'
    && report.passed === true && report.httpVerified === true && report.browserVerified === true
    && report.productionNextVerified === true && report.workingTreeClean === true && identity(report, plan) && time(report)
    && report.realMessengerDeliveryTested === false && empty(report.externalRequests) && empty(report.pageErrors)
    && typeof report.nextBuildId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(report.nextBuildId), 'next_report');
  need(Array.isArray(report.cases) && report.cases.length === SHARING_RESTORATION_NEXT_CASES.length, 'next_matrix');
  const expected = new Map(SHARING_RESTORATION_NEXT_CASES.map(row => [row.id, row.checks]));
  for (const row of report.cases) {
    const checks = expected.get(row?.id);
    need(checks && expected.delete(row.id) && keys(row, ['id', 'passed', 'checks']) && row.passed === true
      && keys(row.checks, checks) && checks.every(key => row.checks[key] === true), 'next_checks');
  }
  need(expected.size === 0, 'next_matrix');
  checkedRestorationScreenshots(report, '-next-preview.png', 'next_screenshots');
  return report;
}

export function checkedSharingRestorationOfferFixture(report, plan) {
  need(isRestoredSharingFamilyProfile(plan) && keys(report, ['version', 'kind', 'passed', 'source', 'workingTreeClean',
    'startedAt', 'finishedAt', 'cases', 'screenshots', 'externalRequests', 'pageErrors', 'realMessengerDeliveryTested'])
    && report.version === 1 && report.kind === 'offer-sharing-restoration-browser-v1'
    && report.passed === true && report.workingTreeClean === true && time(report)
    && keys(report.source, ['runtimeSha', 'runtimeTreeSha']) && identity(report.source, plan, 'runtimeTreeSha')
    && empty(report.externalRequests) && empty(report.pageErrors) && report.realMessengerDeliveryTested === false, 'offer_report');
  const expected = new Map([390, 1440].flatMap(width => SHARING_RESTORATION_OFFER_CASES.map(row =>
    [width + ':' + row.scenario, row.checks])));
  need(Array.isArray(report.cases) && report.cases.length === expected.size, 'offer_matrix');
  for (const row of report.cases) {
    const key = row?.width + ':' + row?.scenario, checks = expected.get(key);
    need(checks && expected.delete(key) && keys(row, ['width', 'scenario', 'passed', 'checks']) && row.passed === true
      && keys(row.checks, checks) && checks.every(name => row.checks[name] === true), 'offer_checks');
  }
  need(expected.size === 0, 'offer_matrix');
  checkedRestorationScreenshots(report, '-offer-ready.png', 'offer_screenshots');
  return report;
}

export function checkedSelectionClipboardFixture(report, plan) {
  need(keys(report, ['version', 'kind', 'passed', 'source', 'workingTreeClean', 'startedAt', 'finishedAt',
    'cases', 'screenshots', 'externalRequests', 'pageErrors', 'realMessengerDeliveryTested'])
    && report.version === 1 && report.kind === 'dealer-selection-clipboard-browser-v1'
    && report.passed === true && report.workingTreeClean === true && time(report)
    && keys(report.source, ['runtimeSha', 'runtimeTreeSha']) && identity(report.source, plan, 'runtimeTreeSha')
    && empty(report.externalRequests) && empty(report.pageErrors) && report.realMessengerDeliveryTested === false,
  'clipboard_report');
  need(Array.isArray(report.cases) && report.cases.length === 2
    && Array.isArray(report.screenshots) && report.screenshots.length === 2, 'clipboard_matrix');
  const requiredChecks = clipboardChecksForPlan(plan);
  const widths = new Set([390, 1440]), screenshotWidths = new Set([390, 1440]);
  for (const row of report.cases) need(keys(row, ['id', 'width', 'checks']) && widths.delete(row.width)
    && row.id === 'clipboard-fallback-' + row.width && keys(row.checks, requiredChecks)
    && requiredChecks.every(key => row.checks[key] === true), 'clipboard_checks');
  for (const row of report.screenshots) need(keys(row, ['width', 'height', 'path', 'sha256'])
    && screenshotWidths.delete(row.width) && row.height === 850
    && row.path === row.width + '-clipboard-denied.png' && digest(row.sha256), 'clipboard_screenshots');
  need(widths.size === 0 && screenshotWidths.size === 0, 'clipboard_matrix');
  return report;
}

const descriptors = Object.freeze({
  city: {file:'artifacts/prepared-china-detail-city/results.json', contract:'prepared-china-detail-city-browser-v1', caseCount:12, screenshotCount:24},
  sharing: {file:'artifacts/dealer-selection/results.json', contract:'dealer-selection-sharing-browser-v1', caseCount:4, screenshotCount:0},
  sanctions: {file:'artifacts/japan-sanctions-guide/results.json', contract:'japan-sanctions-guide-successor-browser-v1', caseCount:4, screenshotCount:28},
  corrections: {file:'artifacts/japan-mini-related-count/results.json', contract:'japan-mini-related-count-browser-v1', caseCount:2, screenshotCount:2},
  social: {file:'artifacts/selection-social-preview/results.json', contract:'selection-social-preview-http-v1', caseCount:SELECTION_SOCIAL_HTTP_CASES.length, screenshotCount:0},
  clipboard: {file:'artifacts/dealer-selection-share-fallback/results.json', contract:'dealer-selection-clipboard-browser-v1', caseCount:2, screenshotCount:2},
});

const descriptorsForPlan = plan => isRestoredSharingFamilyProfile(plan) ? {
  ...descriptors,
  social:{...descriptors.social, contract:'selection-social-preview-next-v1', caseCount:SHARING_RESTORATION_NEXT_CASES.length, screenshotCount:2},
  offerSharing:{file:'artifacts/offer-share/results.json', contract:'offer-sharing-restoration-browser-v1', caseCount:8, screenshotCount:2},
  ...(isSelectionUsabilityFamilyProfile(plan) ? SELECTION_USABILITY_FIXTURES : {}),
  ...(isSelectionEntryFamilyProfile(plan) ? SELECTION_ENTRY_FIXTURES : {}),
  ...(isJapanChassisReliabilityProfile(plan) ? JAPAN_CHASSIS_RELIABILITY_FIXTURES : {}),
} : isSelectionSharingCompatibilityProfile(plan)
  ? {...descriptors, social:{...descriptors.social, caseCount:SELECTION_SHARING_COMPATIBILITY_SOCIAL_HTTP_CASES.length}}
  : descriptors;

export function selectionSocialPreviewFixtureProofPassed(proof, plan) {
  if (!isSelectionSocialPreviewProfile(plan)
    || !keys(proof, ['version', 'kind', 'passed', 'runtimeSha', 'runtimeTree', 'offlineFixtures',
      'externalRequests', 'pageErrors', 'realMessengerDeliveryTested', 'reports'])
    || proof.version !== 1 || proof.kind !== 'selection-social-preview-fixture-proof-v1' || proof.passed !== true
    || !identity(proof, plan) || proof.offlineFixtures !== true || proof.externalRequests !== 0
    || proof.pageErrors !== 0 || proof.realMessengerDeliveryTested !== false || !keys(proof.reports, Object.keys(descriptorsForPlan(plan)))) return false;
  return Object.entries(descriptorsForPlan(plan)).every(([name, expected]) => {
    const row = proof.reports[name];
    return expected.caseCount > 0 && keys(row, ['contract', 'sha256', 'bytes', 'caseCount', 'screenshotCount', 'screenshotManifestSha256'])
      && row.contract === expected.contract && row.caseCount === expected.caseCount && row.screenshotCount === expected.screenshotCount
      && digest(row.sha256) && digest(row.screenshotManifestSha256)
      && Number.isSafeInteger(row.bytes) && row.bytes > 0 && row.bytes <= 256 * 1024;
  });
}

async function regularFile(filename, maximum) {
  const stat = await fs.lstat(filename);
  need(stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1 && stat.size > 0 && stat.size <= maximum, 'file');
  const raw = await fs.readFile(filename);
  need(raw.length === stat.size, 'file_size');
  return raw;
}

export async function readSelectionSocialPreviewFixtures({runtimeRoot, plan}) {
  need(isSelectionSocialPreviewProfile(plan), 'scope');
  const root = await fs.realpath(runtimeRoot), reports = {};
  for (const [name, expected] of Object.entries(descriptorsForPlan(plan))) {
    const filename = path.join(root, expected.file), raw = await regularFile(filename, 256 * 1024);
    const report = JSON.parse(raw);
    if (name === 'city') checkedPreparedChinaDetailCityFixture(report, plan);
    else if (name === 'sharing') checkedDealerSelectionSharingFixture(report, plan);
    else if (name === 'sanctions') checkedSelectionSanctionsFixture(report, plan);
    else if (name === 'corrections') checkedJapanMiniRelatedCountFixture(report, plan);
    else if (name === 'social') checkedSelectionSocialHttpFixture(report, plan);
    else if (name === 'offerSharing') checkedSharingRestorationOfferFixture(report, plan);
    else if (name === 'navigation') checkedSelectionNavigationFixture(report, plan);
    else if (name === 'filters') checkedSelectionFilterUsabilityFixture(report, plan);
    else if (name === 'staffEntry') checkedStaffSelectionEntryFixture(report, plan);
    else if (name === 'chassisReliability') checkedJapanChassisReliabilityFixture(report, plan);
    else checkedSelectionClipboardFixture(report, plan);
    const screenshots = [];
    const sealed = name === 'corrections' || name === 'clipboard' || name === 'navigation' || name === 'filters' || name === 'staffEntry' || name === 'chassisReliability'
      || isRestoredSharingFamilyProfile(plan) && (name === 'social' || name === 'offerSharing');
    const images = sealed ? report.screenshots.map(row => ({...row, file:row.path}))
      : name === 'social' || name === 'sharing' ? []
        : report.cases.flatMap(row => (name === 'sanctions'
          ? [...row.screenshots, row.normalNavigationScreenshot] : row.screenshots).map(file => ({file, width:row.width})));
    for (const row of images) {
      need(pngName(row.file) && !screenshots.some(item => item.file === row.file), 'screenshot_path');
      const png = await regularFile(path.join(path.dirname(filename), row.file), 32 * 1024 ** 2);
      need(png.length >= 24 && png.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
        && png.toString('ascii', 12, 16) === 'IHDR' && png.readUInt32BE(16) === row.width
        && png.readUInt32BE(20) > 0, 'screenshot_png');
      if (sealed) need(hash(png) === row.sha256 && png.readUInt32BE(20) === row.height, 'screenshot_bytes');
      if (name === 'navigation' || name === 'filters' || name === 'staffEntry' || name === 'chassisReliability') need(png.length === row.bytes, 'screenshot_length');
      screenshots.push({file:row.file, sha256:hash(png), bytes:png.length, width:png.readUInt32BE(16), height:png.readUInt32BE(20)});
    }
    need(screenshots.length === expected.screenshotCount, 'screenshot_count');
    screenshots.sort((a, b) => a.file.localeCompare(b.file, 'en'));
    reports[name] = {contract:expected.contract, sha256:hash(raw), bytes:raw.length, caseCount:expected.caseCount,
      screenshotCount:screenshots.length, screenshotManifestSha256:hash(JSON.stringify(screenshots))};
  }
  const proof = {version:1, kind:'selection-social-preview-fixture-proof-v1', passed:true,
    runtimeSha:plan.runtimeSha, runtimeTree:plan.runtimeTree, offlineFixtures:true, externalRequests:0, pageErrors:0,
    realMessengerDeliveryTested:false, reports};
  need(selectionSocialPreviewFixtureProofPassed(proof, plan), 'proof');
  return proof;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [planFile, runtimeRoot, output] = process.argv.slice(2);
  need(planFile && runtimeRoot && output && process.argv.length === 5, 'arguments');
  const plan = JSON.parse(await fs.readFile(planFile));
  const proof = await readSelectionSocialPreviewFixtures({runtimeRoot, plan});
  await fs.writeFile(output, JSON.stringify(proof, null, 2) + '\n', {flag:'wx'});
  console.log(JSON.stringify(proof));
}

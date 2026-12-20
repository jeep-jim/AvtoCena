import {japanLifecycleFor} from './japan-first-results-select.mjs';
import * as successorJapan from './japan-national-successor-scope.mjs';
import {catalogRailReceipt} from './catalog-rail-code-scope.mjs';
import {catalogBrandModelReceipt} from './catalog-brand-model-code-scope.mjs';
import {catalogRecoveryReceipt} from './catalog-recovery-code-scope.mjs';
import {europeModelSearchSpeedReceipt} from './europe-model-search-speed-code-scope.mjs';
import {europeModelSearchReceipt} from './europe-model-search-code-scope.mjs';
import {japanDrivePageFillEuropeReceipt} from './japan-drive-page-fill-europe-code-scope.mjs';
import {japanDrivePageFillEuropeLiveEvidencePassed} from './japan-drive-page-fill-europe-code-browser.mjs';
import {japanSharedLinksFamilyReceipt as japanSharedLinksReceipt,japanDriveFamilyReceipt as japanDriveReceipt,georgiaRecommendationsFamilyReceipt as georgiaRecommendationsReceipt} from './georgia-gallery-code-scope.mjs';
import {japanDriveLiveAcceptancePassed} from './japan-drive-code-browser.mjs';
import {georgiaRecommendationsLiveAcceptancePassed} from './georgia-recommendations-browser.mjs';
import {japanSharedLinksLiveAcceptancePassed} from './japan-shared-links-code-browser.mjs';
import {GEORGIA_LOCAL_CODE_SCOPE, GEORGIA_LOCAL_TIMING_POLICY, GEORGIA_LOCAL_EXACT_SOURCE_PROOF, georgiaLocalBindingReady, georgiaLocalReceipt, georgiaObservedTiming, checkedGeorgiaLocalTarget, checkedGeorgiaBundledKnowledgeProof} from './georgia-local-code-scope.mjs';
import {georgiaLocalLiveAcceptancePassed} from './georgia-local-code-browser.mjs';
import {GREEN_LOCAL_CODE_SCOPE, GREEN_LOCAL_TIMING_POLICY, GREEN_LOCAL_EXACT_SOURCE_PROOF, greenLocalBindingReady, greenLocalReceipt, greenObservedTiming, checkedGreenLocalTarget, checkedGreenBundledKnowledgeProof} from './green-local-code-scope.mjs';
import {greenLocalLiveAcceptancePassed} from './green-local-code-browser.mjs';
import {KOREA_LOCAL_CODE_SCOPE, KOREA_LOCAL_TIMING_POLICY, KOREA_LOCAL_EXACT_SOURCE_PROOF, koreaLocalBindingReady, koreaLocalReceipt, koreaObservedTiming, checkedKoreaLocalTarget} from './korea-local-code-scope.mjs';
import {koreaLocalLiveAcceptancePassed} from './korea-local-code-browser.mjs';
import {UAE_LOCAL_CODE_SCOPE, UAE_LOCAL_TIMING_POLICY, UAE_LOCAL_EXACT_SOURCE_PROOF, uaeLocalBindingReady, uaeLocalReceipt, uaeObservedTiming, checkedUaeLocalTarget} from './uae-local-code-scope.mjs';
import {uaeLocalLiveAcceptancePassed} from './uae-local-code-browser.mjs';
import {EUROPE_LOCAL_CODE_SCOPE, EUROPE_LOCAL_TIMING_POLICY, EUROPE_LOCAL_EXACT_SOURCE_PROOF, europeLocalBindingReady, europeLocalReceipt, europeObservedTiming, checkedEuropeLocalTarget} from './europe-code-family.mjs';
import {europeLocalLiveAcceptancePassed,checkedEuropePreservedTargets} from './europe-local-code-browser.mjs';
import {CATALOG_FILTER_CONTROLS_UI_RETAINED_RUNTIME, CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE,
  CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF, catalogFilterControlsUiBindingReady} from './catalog-filter-controls-ui-code-scope.mjs';
import {JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME, JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE,
  JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF, japanDetailFilterStabilityBindingReady} from './japan-detail-filter-stability-code-scope.mjs';
import {JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_RUNTIME, JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE,
  JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF, japanChassisPublicDtoBindingReady} from './japan-chassis-public-dto-code-scope.mjs';
import {JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_RUNTIME, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE,
  JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF, japanChassisFixtureCompatibilityBindingReady} from './japan-chassis-fixture-compatibility-code-scope.mjs';
import {JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED_RUNTIME, JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED_IMAGE,
  JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF, japanChassisSourceRecoveryBindingReady} from './japan-chassis-source-recovery-code-scope.mjs';
import {JAPAN_CHASSIS_RELIABILITY_RETAINED_RUNTIME, JAPAN_CHASSIS_RELIABILITY_RETAINED_IMAGE,
  JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF, japanChassisReliabilityBindingReady} from './japan-chassis-reliability-code-scope.mjs';
import {SELECTION_USABILITY_RETAINED_RUNTIME, SELECTION_USABILITY_RETAINED_IMAGE, SELECTION_USABILITY_EXACT_SOURCE_PROOF, selectionUsabilityBindingReady,
  SELECTION_ENTRY_RETAINED_RUNTIME, SELECTION_ENTRY_RETAINED_IMAGE, SELECTION_ENTRY_EXACT_SOURCE_PROOF, selectionEntryBindingReady} from './selection-usability-code-scope.mjs';
import {selectionUsabilityLiveAcceptancePassed} from './selection-usability-live.mjs';
import {japanChassisReliabilityLiveAcceptancePassed} from './japan-chassis-reliability-live.mjs';
import {SHARING_RESTORATION_RETAINED_RUNTIME, SHARING_RESTORATION_RETAINED_IMAGE, SHARING_RESTORATION_EXACT_SOURCE_PROOF, sharingRestorationBindingReady} from './sharing-restoration-code-scope.mjs';
import {SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME, SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE,
  SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF, selectionSharingCompatibilityBindingReady} from './selection-sharing-compatibility-code-scope.mjs';
import {SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME, SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE,
  SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, selectionSocialPreviewBindingReady} from './selection-social-preview-code-scope.mjs';
import {japanMiniRelatedCountLiveAcceptancePassed} from './japan-mini-related-count-live.mjs';
import {JAPAN_MINI_RELATED_COUNT_RETAINED_RUNTIME, JAPAN_MINI_RELATED_COUNT_RETAINED_IMAGE, JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF,
  japanMiniRelatedCountBindingReady} from './japan-mini-related-count-code-scope.mjs';
import {JAPAN_SANCTIONS_UI_RETAINED_RUNTIME, JAPAN_SANCTIONS_UI_RETAINED_IMAGE, JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF}
  from './japan-sanctions-ui-code-scope.mjs';
import {SELECTION_CITY_SHARING_RETAINED_RUNTIME, SELECTION_CITY_SHARING_RETAINED_IMAGE, SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF}
  from './selection-city-sharing-code-scope.mjs';
import {japanSanctionsUiAcceptancePassed} from './japan-sanctions-ui-browser.mjs';
import {STRICT_NUMERIC_COUNT_UI_RETAINED_RUNTIME, STRICT_NUMERIC_COUNT_UI_RETAINED_IMAGE, STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF}
  from './strict-numeric-count-ui-code-scope.mjs';
import {NUMERIC_COUNT_UI_RETAINED_RUNTIME, NUMERIC_COUNT_UI_RETAINED_IMAGE, NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF}
  from './numeric-count-ui-code-scope.mjs';
import {COOKIE_NOTICE_RETAINED_RUNTIME, COOKIE_NOTICE_RETAINED_IMAGE, COOKIE_NOTICE_EXACT_SOURCE_PROOF}
  from './cookie-notice-code-scope.mjs';
import {PRIVACY_UI_RETAINED_RUNTIME, PRIVACY_UI_RETAINED_IMAGE} from './privacy-ui-code-scope.mjs';
import {JAPAN_UI_PHOTO_RETAINED_RUNTIME, JAPAN_UI_PHOTO_RETAINED_IMAGE, JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF}
  from './japan-ui-photo-code-scope.mjs';
import {createHash} from 'node:crypto';
import {signRawGcS3Request} from '../lib/catalog-raw-gc-s3.mjs';
import {privateOwnerAcl, nonGrantingPolicy} from './private-storage.mjs';
import {JAPAN_OBSERVED_TIMING_POLICY, JAPAN_STABILITY_CODE_SCOPE, JAPAN_STABILITY_EXACT_COUNT_RETAINED_RUNTIME,
  JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY, japanSourceBoundedAcceptancePassed, JAPAN_SOURCE_COUNT_POLICY,
  JAPAN_STABILITY_SOURCE_COUNT_RETAINED_RUNTIME, JAPAN_STABILITY_SOURCE_COUNT_RETAINED_IMAGE,
  JAPAN_STABILITY_MODEL_CURSOR_RETAINED_RUNTIME, JAPAN_STABILITY_MODEL_CURSOR_RETAINED_IMAGE,
  JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME, JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_IMAGE,
  JAPAN_STABILITY_CATALOG_UI_RETAINED_RUNTIME, JAPAN_STABILITY_CATALOG_UI_RETAINED_IMAGE,
  japanSourceCountAcceptancePassed, japanA4Power160ContinuationAcceptancePassed,
  japanSourcePriceOrderAcceptancePassed, japanSourceSelectionAcceptancePassed,
  japanRubPriceDisplayAcceptancePassed} from './japan-stability-code-scope.mjs';
import {japanCatalogUiAcceptancePassed} from './japan-catalog-ui-browser.mjs';

export const CHINA_STATE_KEYS = Object.freeze(Object.fromEntries(['accepted', 'intent', 'lease']
  .map(name => [name, `catalog/market-rebuild/v1/china/${name}.json`])));
const HASH = /^[a-f0-9]{64}$/, REVISION = /^[a-f0-9]{40}$/, NONCE = /^[a-f0-9]{32}$/;
const LIMIT = 256 * 1024;
const JAPAN_BROWSER_DETAILS_LIMIT = 512 * 1024;
const fail = code => { throw Error('china_state_' + code); };
const need = (condition, code) => { if (!condition) fail(code); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hash = value => createHash('sha256').update(value).digest('hex');
const integer = value => Number.isSafeInteger(value) && value >= 0;
const instant = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(value)
  && Number.isFinite(Date.parse(value));
const etag = value => typeof value === 'string' && /^"[^"\x00-\x20\x7f]{1,250}"$/.test(value);
const keys = (value, required, optional = []) => object(value) && required.every(key => Object.hasOwn(value, key))
  && Object.keys(value).every(key => required.includes(key) || optional.includes(key));
const ordered = value => Array.isArray(value) ? value.map(ordered) : object(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const encoded = value => Buffer.from(JSON.stringify(ordered(value)));
const digest = value => hash(encoded(value));
const equal = (a, b) => digest(a) === digest(b);
const clone = value => JSON.parse(JSON.stringify(value));
const observedTiming = value => value?.timingPolicy === JAPAN_OBSERVED_TIMING_POLICY
  && value.speedGateRequired === false && value.speedPassed === null && value.timingObserved === true;
const japanUiPhotoReceipt = receipt => receipt?.release === JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === JAPAN_UI_PHOTO_RETAINED_RUNTIME
  && receipt.retainedImageId === JAPAN_UI_PHOTO_RETAINED_IMAGE;
const cookieNoticeReceipt = receipt => REVISION.test(COOKIE_NOTICE_EXACT_SOURCE_PROOF.runtimeSha ?? '')
  && REVISION.test(COOKIE_NOTICE_RETAINED_RUNTIME ?? '')
  && /^sha256:[a-f0-9]{64}$/.test(COOKIE_NOTICE_RETAINED_IMAGE ?? '')
  && receipt?.release === COOKIE_NOTICE_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === COOKIE_NOTICE_RETAINED_RUNTIME
  && receipt.retainedImageId === COOKIE_NOTICE_RETAINED_IMAGE;
const numericCountUiReceipt = receipt => REVISION.test(NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.runtimeSha ?? '')
  && REVISION.test(NUMERIC_COUNT_UI_RETAINED_RUNTIME ?? '')
  && /^sha256:[a-f0-9]{64}$/.test(NUMERIC_COUNT_UI_RETAINED_IMAGE ?? '')
  && receipt?.release === NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === NUMERIC_COUNT_UI_RETAINED_RUNTIME
  && receipt.retainedImageId === NUMERIC_COUNT_UI_RETAINED_IMAGE;
const strictNumericCountUiReceipt = receipt => REVISION.test(STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.runtimeSha ?? '')
  && receipt?.release === STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === STRICT_NUMERIC_COUNT_UI_RETAINED_RUNTIME
  && receipt.retainedImageId === STRICT_NUMERIC_COUNT_UI_RETAINED_IMAGE;
const japanSanctionsUiReceipt = receipt => REVISION.test(JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF.runtimeSha ?? '')
  && receipt?.release === JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === JAPAN_SANCTIONS_UI_RETAINED_RUNTIME
  && receipt.retainedImageId === JAPAN_SANCTIONS_UI_RETAINED_IMAGE;
const selectionCitySharingReceipt = receipt => REVISION.test(SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF.runtimeSha ?? '')
  && receipt?.release === SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === SELECTION_CITY_SHARING_RETAINED_RUNTIME
  && receipt.retainedImageId === SELECTION_CITY_SHARING_RETAINED_IMAGE;
const japanMiniRelatedCountReceipt = receipt => japanMiniRelatedCountBindingReady()
  && receipt?.release === JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === JAPAN_MINI_RELATED_COUNT_RETAINED_RUNTIME
  && receipt.retainedImageId === JAPAN_MINI_RELATED_COUNT_RETAINED_IMAGE;
const selectionSocialPreviewReceipt = receipt => selectionSocialPreviewBindingReady()
  && receipt?.release === SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME
  && receipt.retainedImageId === SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE;
const selectionSharingCompatibilityReceipt = receipt => selectionSharingCompatibilityBindingReady()
  && receipt?.release === SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME
  && receipt.retainedImageId === SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE;
const selectionUsabilityReceipt = receipt => selectionUsabilityBindingReady()
  && receipt?.release === SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === SELECTION_USABILITY_RETAINED_RUNTIME
  && receipt.retainedImageId === SELECTION_USABILITY_RETAINED_IMAGE;
const selectionEntryReceipt = receipt => selectionEntryBindingReady()
  && receipt?.release === SELECTION_ENTRY_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === SELECTION_ENTRY_RETAINED_RUNTIME
  && receipt.retainedImageId === SELECTION_ENTRY_RETAINED_IMAGE;
const japanChassisReliabilityReceipt = receipt => japanChassisReliabilityBindingReady()
  && receipt?.release === JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === JAPAN_CHASSIS_RELIABILITY_RETAINED_RUNTIME
  && receipt.retainedImageId === JAPAN_CHASSIS_RELIABILITY_RETAINED_IMAGE;
const japanChassisSourceRecoveryReceipt = receipt => japanChassisSourceRecoveryBindingReady()
  && receipt?.release === JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED_RUNTIME
  && receipt.retainedImageId === JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED_IMAGE;
const japanChassisFixtureCompatibilityReceipt = receipt => japanChassisFixtureCompatibilityBindingReady()
  && receipt?.release === JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_RUNTIME
  && receipt.retainedImageId === JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE;
const japanChassisPublicDtoReceipt = receipt => japanChassisPublicDtoBindingReady()
  && receipt?.release === JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_RUNTIME
  && receipt.retainedImageId === JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE;
const japanDetailFilterStabilityReceipt = receipt => japanDetailFilterStabilityBindingReady()
  && receipt?.release === JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME
  && receipt.retainedImageId === JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE;
const catalogFilterControlsUiReceipt = receipt => catalogFilterControlsUiBindingReady()
  && receipt?.release === CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === CATALOG_FILTER_CONTROLS_UI_RETAINED_RUNTIME
  && receipt.retainedImageId === CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE;
const japanChassisReliabilityFamilyReceipt = receipt =>
  japanChassisReliabilityReceipt(receipt) || japanChassisSourceRecoveryReceipt(receipt) || japanChassisFixtureCompatibilityReceipt(receipt) || japanChassisPublicDtoReceipt(receipt) || japanDetailFilterStabilityReceipt(receipt) || catalogFilterControlsUiReceipt(receipt);
const sharingRestorationReceipt = receipt => sharingRestorationBindingReady()
  && receipt?.release === SHARING_RESTORATION_EXACT_SOURCE_PROOF.runtimeSha
  && receipt.retainedRuntimeSha === SHARING_RESTORATION_RETAINED_RUNTIME
  && receipt.retainedImageId === SHARING_RESTORATION_RETAINED_IMAGE;
function immutable(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(immutable); Object.freeze(value); }
  return value;
}
function parse(bytes, code, limit = LIMIT) {
  need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= limit, code);
  try { return JSON.parse(bytes.toString('utf8')); } catch { fail(code); }
}
function owner(value) {
  need(keys(value, ['runId', 'attempt', 'revision']) && typeof value.runId === 'string' && /^[1-9]\d{0,19}$/.test(value.runId)
    && typeof value.attempt === 'string' && /^[1-9]\d{0,5}$/.test(value.attempt) && REVISION.test(value.revision ?? ''), 'owner');
}
function hostProof(value, reference) {
  need(keys(value, ['kind', 'hostReceiptBase64', 'hostReceiptSha256']) && value.kind === 'china-accepted-proof-v1'
    && HASH.test(value.hostReceiptSha256 ?? '') && typeof value.hostReceiptBase64 === 'string'
    && value.hostReceiptBase64.length <= 64 * 1024, 'proof');
  const bytes = Buffer.from(value.hostReceiptBase64, 'base64');
  need(bytes.toString('base64') === value.hostReceiptBase64 && hash(bytes) === value.hostReceiptSha256, 'proof_bytes');
  const receipt = parse(bytes, 'host_receipt');
  need(receipt?.version === 1 && receipt.kind === 'china-host-acceptance-v1'
    && receipt.release === reference.runtimeSha && receipt.pricingRuntimeSha === reference.pricingRuntimeSha
    && receipt.generationId === reference.generationId
    && receipt.generationManifestSha256 === reference.generationManifestSha256
    && receipt.privateGenerationReceiptSha256 === reference.receiptSha256
    && receipt.sourceDescriptorSha256 === reference.sourceDescriptorSha256 && receipt.imageId === reference.imageId
    && receipt.sourceCursor === reference.sourceCursor && receipt.sourceObservedAt === reference.sourceObservedAt
    && NONCE.test(receipt.nonce ?? '') && instant(receipt.acceptedAt)
    && Date.parse(receipt.acceptedAt) >= Date.parse(reference.sourceObservedAt)
    && HASH.test(receipt.retainedContainerId ?? ''), 'host_binding');
  const browser = receipt.browser;
  const koreaPolicy = receipt.acceptancePolicy === KOREA_LOCAL_TIMING_POLICY;
  const uaePolicy = receipt.acceptancePolicy === UAE_LOCAL_TIMING_POLICY;
  const europePolicy = receipt.acceptancePolicy === EUROPE_LOCAL_TIMING_POLICY;
  const georgiaPolicy = receipt.acceptancePolicy === GEORGIA_LOCAL_TIMING_POLICY;
  const greenPolicy = receipt.acceptancePolicy === GREEN_LOCAL_TIMING_POLICY;
  const japanPolicy = receipt.acceptancePolicy === JAPAN_OBSERVED_TIMING_POLICY;
  if (receipt.release === japanLifecycleFor(receipt?.release).JAPAN_NATIONAL_RUNTIME
    && ['transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag','previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId']
      .some(key => Object.hasOwn(receipt,key))) {
    need(japanLifecycleFor(receipt?.release).japanNationalReceipt(receipt), 'japan_lifecycle_code_receipt');
    checkedEuropeLocalTarget(receipt.europeTarget);
    checkedEuropePreservedTargets(receipt);
  }
  if (receipt.release === successorJapan.JAPAN_NATIONAL_RUNTIME
    && ['transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag','previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId']
      .some(key => Object.hasOwn(receipt,key))) {
    need(successorJapan.japanNationalReceipt(receipt), 'japan_successor_code_receipt');
    checkedEuropeLocalTarget(receipt.europeTarget);
    checkedEuropePreservedTargets(receipt);
  }
  if (koreaPolicy || receipt.codeScope === KOREA_LOCAL_CODE_SCOPE || receipt.release === KOREA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha
    && ['transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag','previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId']
      .some(key => Object.hasOwn(receipt,key))) {
    need(koreaLocalBindingReady() && koreaLocalReceipt(receipt), 'korea_code_receipt');
    checkedKoreaLocalTarget(receipt.koreaTarget);
  }
  if (europePolicy || receipt.codeScope === EUROPE_LOCAL_CODE_SCOPE || receipt.release === EUROPE_LOCAL_EXACT_SOURCE_PROOF.runtimeSha
    && ['transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag','previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId']
      .some(key => Object.hasOwn(receipt,key))) {
    need(europeLocalBindingReady() && europeLocalReceipt(receipt), 'europe_code_receipt');
    checkedEuropeLocalTarget(receipt.europeTarget);
    checkedEuropePreservedTargets(receipt);
  }
  if (uaePolicy || receipt.codeScope === UAE_LOCAL_CODE_SCOPE || receipt.release === UAE_LOCAL_EXACT_SOURCE_PROOF.runtimeSha
    && ['transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag','previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId']
      .some(key => Object.hasOwn(receipt,key))) {
    need(uaeLocalBindingReady() && uaeLocalReceipt(receipt), 'uae_code_receipt');
    checkedUaeLocalTarget(receipt.uaeTarget);
    checkedKoreaLocalTarget(receipt.preservedKoreaTarget);
  }
  if (georgiaPolicy || receipt.codeScope === GEORGIA_LOCAL_CODE_SCOPE || receipt.release === GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha
    && ['transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag','previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId']
      .some(key => Object.hasOwn(receipt,key))) {
    need(georgiaLocalBindingReady() && georgiaLocalReceipt(receipt), 'georgia_code_receipt');
    checkedGeorgiaLocalTarget(receipt.georgiaTarget);
    checkedKoreaLocalTarget(receipt.preservedKoreaTarget);
    checkedUaeLocalTarget(receipt.preservedUaeTarget);
    checkedGreenLocalTarget(receipt.preservedGreenTarget);
    need(Number.isSafeInteger(receipt.georgiaRows) && receipt.georgiaRows >= 0, 'georgia_code_rows');
    checkedGeorgiaBundledKnowledgeProof(receipt.georgiaBundledKnowledge);
    need(receipt.georgiaBundledKnowledge.imageId===receipt.retainedImageId, 'georgia_knowledge_retained_image');
  }
  if (greenPolicy || receipt.codeScope === GREEN_LOCAL_CODE_SCOPE || receipt.release === GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeSha
    && ['transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag','previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId']
      .some(key => Object.hasOwn(receipt,key))) {
    need(greenLocalBindingReady() && greenLocalReceipt(receipt), 'green_code_receipt');
    checkedGreenLocalTarget(receipt.greenTarget);
    checkedKoreaLocalTarget(receipt.preservedKoreaTarget);
    checkedUaeLocalTarget(receipt.preservedUaeTarget);
    need(Number.isSafeInteger(receipt.greenRows) && receipt.greenRows >= 0, 'green_code_rows');
    checkedGreenBundledKnowledgeProof(receipt.greenBundledKnowledge);
  }
  if (receipt.release === CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF.runtimeSha) {
    need(catalogFilterControlsUiBindingReady(), 'filter_controls_ui_unbound');
    // A later generation update has no code-transition fields. A code receipt
    // must not borrow a historical tuple from the legacy policy alternatives.
    if (['transition', 'codeScope', 'acceptancePolicy', 'countAcceptance', 'previousAcceptedETag',
      'previousAcceptedStateSha256', 'retainedRuntimeSha', 'retainedImageId'].some(key => Object.hasOwn(receipt, key)))
      need(receipt.transition === 'code-update' && receipt.codeScope === JAPAN_STABILITY_CODE_SCOPE
        && japanPolicy && receipt.countAcceptance === JAPAN_SOURCE_COUNT_POLICY
        && catalogFilterControlsUiReceipt(receipt), 'filter_controls_ui_code_receipt');
  }
  if (receipt.release === JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF.runtimeSha) {
    need(japanDetailFilterStabilityBindingReady(), 'detail_filter_unbound');
    // A later generation update has no code-transition fields. A code receipt
    // must not borrow a historical tuple from the legacy policy alternatives.
    if (['transition', 'codeScope', 'acceptancePolicy', 'countAcceptance', 'previousAcceptedETag',
      'previousAcceptedStateSha256', 'retainedRuntimeSha', 'retainedImageId'].some(key => Object.hasOwn(receipt, key)))
      need(receipt.transition === 'code-update' && receipt.codeScope === JAPAN_STABILITY_CODE_SCOPE
        && japanPolicy && receipt.countAcceptance === JAPAN_SOURCE_COUNT_POLICY
        && japanDetailFilterStabilityReceipt(receipt), 'detail_filter_code_receipt');
  }
  if (Object.hasOwn(receipt, 'acceptancePolicy')) need((japanPolicy && receipt.codeScope === JAPAN_STABILITY_CODE_SCOPE
    || koreaPolicy && koreaLocalReceipt(receipt) || uaePolicy && uaeLocalReceipt(receipt) || europePolicy && europeLocalReceipt(receipt) || greenPolicy && greenLocalReceipt(receipt) || georgiaPolicy && georgiaLocalReceipt(receipt))
    && receipt.transition === 'code-update', 'timing_policy_scope');
  if (Object.hasOwn(receipt, 'countAcceptance')) need(japanPolicy && receipt.transition === 'code-update'
    && receipt.codeScope === JAPAN_STABILITY_CODE_SCOPE
    && (receipt.countAcceptance === JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY
      && receipt.retainedRuntimeSha === JAPAN_STABILITY_EXACT_COUNT_RETAINED_RUNTIME
      || receipt.countAcceptance === JAPAN_SOURCE_COUNT_POLICY
        && (receipt.retainedRuntimeSha === JAPAN_STABILITY_SOURCE_COUNT_RETAINED_RUNTIME
          && receipt.retainedImageId === JAPAN_STABILITY_SOURCE_COUNT_RETAINED_IMAGE
          || receipt.retainedRuntimeSha === JAPAN_STABILITY_MODEL_CURSOR_RETAINED_RUNTIME
            && receipt.retainedImageId === JAPAN_STABILITY_MODEL_CURSOR_RETAINED_IMAGE
          || receipt.retainedRuntimeSha === JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME
            && receipt.retainedImageId === JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_IMAGE
          || receipt.retainedRuntimeSha === JAPAN_STABILITY_CATALOG_UI_RETAINED_RUNTIME
            && receipt.retainedImageId === JAPAN_STABILITY_CATALOG_UI_RETAINED_IMAGE
          || receipt.retainedRuntimeSha === PRIVACY_UI_RETAINED_RUNTIME
            && receipt.retainedImageId === PRIVACY_UI_RETAINED_IMAGE
          || japanUiPhotoReceipt(receipt) || cookieNoticeReceipt(receipt) || numericCountUiReceipt(receipt) || strictNumericCountUiReceipt(receipt) || japanSanctionsUiReceipt(receipt) || selectionCitySharingReceipt(receipt) || japanMiniRelatedCountReceipt(receipt) || selectionSocialPreviewReceipt(receipt) || selectionSharingCompatibilityReceipt(receipt) || sharingRestorationReceipt(receipt) || selectionUsabilityReceipt(receipt) || selectionEntryReceipt(receipt) || japanChassisReliabilityFamilyReceipt(receipt))), 'count_acceptance_scope');
  const httpOnly = receipt.transition === undefined && browser?.verification === 'china-generation-http-v1'
    && browser.browserExecuted === false && browser.speedPassed === null;
  need(browser?.release === receipt.release && browser.nonce === receipt.nonce && browser.passed === true
    && browser.functionalPassed === true && (europePolicy ? europeObservedTiming(browser) : georgiaPolicy ? georgiaObservedTiming(browser) : greenPolicy ? greenObservedTiming(browser) : uaePolicy ? uaeObservedTiming(browser) : koreaPolicy ? koreaObservedTiming(browser) : japanPolicy ? observedTiming(browser) : httpOnly || browser.speedPassed === true)
    && browser.countAcceptance === receipt.countAcceptance
    && ['reportSha256', 'speedReportSha256', 'detailsReportSha256'].every(key => HASH.test(browser[key] ?? '')), 'browser_binding');
  if (Object.hasOwn(receipt, 'transition')) {
    need(receipt.transition === 'code-update' && etag(receipt.previousAcceptedETag)
      && HASH.test(receipt.previousAcceptedStateSha256 ?? '') && REVISION.test(receipt.retainedRuntimeSha ?? '')
      && /^sha256:[a-f0-9]{64}$/.test(receipt.retainedImageId ?? '')
      && receipt.retainedRuntimeSha !== receipt.release && receipt.retainedImageId !== receipt.imageId, 'code_update_host_binding');
  }
  return receipt;
}

function rollbackProof(value, intent) {
  need(keys(value, ['kind', 'hostRollbackBase64', 'hostRollbackSha256']) && value.kind === 'china-rollback-proof-v1'
    && HASH.test(value.hostRollbackSha256 ?? '') && typeof value.hostRollbackBase64 === 'string'
    && value.hostRollbackBase64.length <= 64 * 1024, 'rollback_proof');
  const bytes = Buffer.from(value.hostRollbackBase64, 'base64');
  need(bytes.toString('base64') === value.hostRollbackBase64 && hash(bytes) === value.hostRollbackSha256, 'rollback_proof_bytes');
  const receipt = parse(bytes, 'rollback_receipt'), reference = intent.candidate, previous = intent.previous.value?.current;
  need(receipt?.version === 1 && receipt.kind === 'china-host-rollback-v1' && receipt.nonce === intent.nonce
    && receipt.release === reference.runtimeSha && receipt.pricingRuntimeSha === reference.pricingRuntimeSha
    && receipt.generationId === reference.generationId && receipt.generationManifestSha256 === reference.generationManifestSha256
    && receipt.privateGenerationReceiptSha256 === reference.receiptSha256 && receipt.sourceDescriptorSha256 === reference.sourceDescriptorSha256
    && receipt.imageId === reference.imageId && receipt.previousAcceptedETag === intent.previous.etag
    && receipt.previousAcceptedStateSha256 === intent.previous.sha256 && instant(receipt.rolledBackAt)
    && Date.parse(receipt.rolledBackAt) >= Date.parse(intent.createdAt) && HASH.test(receipt.retainedContainerId ?? '')
    && REVISION.test(receipt.retainedRuntimeSha ?? '') && /^sha256:[a-f0-9]{64}$/.test(receipt.retainedImageId ?? '')
    && receipt.retainedRunning === true && receipt.ingressRestored === true && receipt.candidateRemoved === true, 'rollback_binding');
  if (previous) need(receipt.retainedRuntimeSha === previous.runtimeSha && receipt.retainedImageId === previous.imageId, 'rollback_previous');
  return receipt;
}

/** A reference is usable as a source only with requireAccepted:true. A candidate
 * has no proof. Proof bytes come from the authenticated release host, never a
 * locally invented "passed" flag; their SHA and every generation binding persist. */
export function validateChinaGenerationReference(value, {requireAccepted = false} = {}) {
  need(keys(value, ['market', 'generationId', 'owner', 'receiptSha256', 'sourceDescriptorSha256',
    'generationManifestSha256', 'sourceCursor', 'sourceObservedAt', 'runtimeSha', 'pricingRuntimeSha', 'imageId'], ['proof']), 'reference');
  owner(value.owner);
  need(value.market === 'china' && value.generationId === `gen_china_${value.owner.runId}_${value.owner.attempt}`
    && ['receiptSha256', 'sourceDescriptorSha256', 'generationManifestSha256'].every(key => HASH.test(value[key] ?? ''))
    && integer(value.sourceCursor) && instant(value.sourceObservedAt) && REVISION.test(value.runtimeSha ?? '')
    && REVISION.test(value.pricingRuntimeSha ?? '')
    && /^sha256:[a-f0-9]{64}$/.test(value.imageId ?? ''), 'reference_binding');
  if (Object.hasOwn(value, 'proof')) hostProof(value.proof, value);
  else need(!requireAccepted, 'accepted_proof_required');
  return immutable(clone(value));
}

const dataIdentity = reference => Object.fromEntries(['market', 'generationId', 'owner', 'receiptSha256',
  'sourceDescriptorSha256', 'generationManifestSha256', 'sourceCursor', 'sourceObservedAt', 'pricingRuntimeSha']
  .map(key => [key, reference[key]]));

/** A code publication changes only the serving application identity. Its data
 * remains the exact accepted generation; it never relabels or reprices it. */
export function validateChinaCodeTransition(candidate, previous) {
  candidate = validateChinaGenerationReference(candidate);
  previous = validateChinaGenerationReference(previous, {requireAccepted: true});
  need(!Object.hasOwn(candidate, 'proof'), 'candidate_is_not_accepted');
  need(equal(dataIdentity(candidate), dataIdentity(previous)), 'code_update_data_identity');
  need(candidate.runtimeSha !== previous.runtimeSha && candidate.imageId !== previous.imageId, 'code_update_runtime');
  return candidate;
}

function codeTransitionProof(receipt, candidate, previous, previousETag, previousStateSha256) {
  const {proof: _candidateProof, ...unproved} = candidate;
  validateChinaCodeTransition(unproved, previous);
  need(receipt.transition === 'code-update' && receipt.previousAcceptedETag === previousETag
    && receipt.previousAcceptedStateSha256 === previousStateSha256
    && receipt.retainedRuntimeSha === previous.runtimeSha && receipt.retainedImageId === previous.imageId,
  'code_update_predecessor');
  need(receipt.nonce !== hostProof(previous.proof, previous).nonce, 'code_update_nonce');
}

export function validateChinaAcceptedState(value) {
  need(keys(value, ['version', 'kind', 'market', 'revision', 'current', 'rollback', 'commit', 'pending'])
    && value.version === 1 && value.kind === 'china-accepted-state-v1' && value.market === 'china'
    && integer(value.revision) && value.revision > 0, 'accepted_state');
  if (value.current === null) need(value.rollback === null && value.commit === null, 'bootstrap_not_accepted');
  else {
    validateChinaGenerationReference(value.current, {requireAccepted: true});
    const proof = hostProof(value.current.proof, value.current), commit = value.commit;
    need(keys(commit, ['nonce', 'intentSha256', 'previousETag', 'previousStateSha256', 'acceptedAt'])
      && commit.nonce === proof.nonce && HASH.test(commit.intentSha256 ?? '') && commit.acceptedAt === proof.acceptedAt
      && (commit.previousETag === null || etag(commit.previousETag))
      && (commit.previousStateSha256 === null || HASH.test(commit.previousStateSha256 ?? ''))
      && (commit.previousETag === null) === (commit.previousStateSha256 === null), 'commit');
    if (value.rollback !== null) {
      validateChinaGenerationReference(value.rollback, {requireAccepted: true});
      if (proof.transition === 'code-update')
        codeTransitionProof(proof, value.current, value.rollback, commit.previousETag, commit.previousStateSha256);
      else need(value.rollback.generationId !== value.current.generationId, 'rollback_identity');
    }
    else need(proof.transition !== 'code-update', 'code_update_rollback_required');
  }
  if (value.pending !== null) {
    need(keys(value.pending, ['nonce', 'intentSha256', 'candidateSha256', 'createdAt'])
      && NONCE.test(value.pending.nonce ?? '') && HASH.test(value.pending.intentSha256 ?? '')
      && HASH.test(value.pending.candidateSha256 ?? '') && instant(value.pending.createdAt), 'pending');
  }
  return immutable(clone(value));
}

function observation(name, value) {
  need(Object.hasOwn(CHINA_STATE_KEYS, name), 'key');
  need(keys(value, ['found', 'etag', 'sha256', 'value']) && typeof value.found === 'boolean', 'observation');
  if (!value.found) need(value.etag === null && value.sha256 === null && value.value === null, 'absent_observation');
  else {
    need(etag(value.etag) && HASH.test(value.sha256 ?? '') && digest(value.value) === value.sha256, 'observation_binding');
    validate(name, value.value);
  }
  return immutable(clone(value));
}
const absent = () => ({found: false, etag: null, sha256: null, value: null});
const sameObservation = (a, b) => a.found === b.found && a.etag === b.etag && a.sha256 === b.sha256;
function pendingForm(value) { return {...value, status: 'pending', resolution: null}; }
const intentDigest = value => digest(pendingForm(value));

export function validateChinaPublicationIntent(value) {
  need(keys(value, ['version', 'kind', 'market', 'revision', 'nonce', 'owner', 'createdAt', 'candidate', 'previous', 'status', 'resolution'], ['transition'])
    && value.version === 1 && value.kind === 'china-publication-intent-v1' && value.market === 'china'
    && integer(value.revision) && value.revision > 0 && NONCE.test(value.nonce ?? '') && instant(value.createdAt)
    && ['pending', 'committed', 'aborted'].includes(value.status), 'intent');
  owner(value.owner); validateChinaGenerationReference(value.candidate);
  need(!Object.hasOwn(value.candidate, 'proof'), 'candidate_is_not_accepted');
  observation('accepted', value.previous);
  need(!value.previous.found || value.previous.value.pending === null, 'previous_pending');
  if (Object.hasOwn(value, 'transition')) {
    need(value.transition === 'code-update' && value.previous.value?.current, 'code_update_previous_required');
    validateChinaCodeTransition(value.candidate, value.previous.value.current);
  } else need(value.candidate.generationId !== value.previous.value?.current?.generationId, 'candidate_is_current');
  if (value.status === 'pending') need(value.resolution === null, 'pending_resolution');
  else {
    need(keys(value.resolution, ['kind', 'at', 'acceptedETag', 'acceptedSha256', 'hostReceiptSha256'], ['rollbackProof'])
      && instant(value.resolution.at) && etag(value.resolution.acceptedETag) && HASH.test(value.resolution.acceptedSha256 ?? '')
      && (value.status === 'committed'
        ? value.resolution.kind === 'accepted' && HASH.test(value.resolution.hostReceiptSha256 ?? '') && !value.resolution.rollbackProof
        : ['never_reserved', 'rolled_back'].includes(value.resolution.kind) && value.resolution.hostReceiptSha256 === null), 'intent_resolution');
    if (value.resolution.kind === 'rolled_back') rollbackProof(value.resolution.rollbackProof, value);
    else need(!Object.hasOwn(value.resolution, 'rollbackProof'), 'unexpected_rollback_proof');
  }
  return immutable(clone(value));
}

export function validateChinaLease(value) {
  need(keys(value, ['version', 'kind', 'market', 'epoch', 'owner', 'nonce', 'status', 'acquiredAt', 'expiresAt', 'releasedAt'])
    && value.version === 1 && value.kind === 'china-market-lease-v1' && value.market === 'china'
    && integer(value.epoch) && value.epoch > 0 && NONCE.test(value.nonce ?? '')
    && ['held', 'released'].includes(value.status) && instant(value.acquiredAt) && instant(value.expiresAt)
    && Date.parse(value.expiresAt) > Date.parse(value.acquiredAt)
    && (value.status === 'held' ? value.releasedAt === null : instant(value.releasedAt)), 'lease');
  owner(value.owner); return immutable(clone(value));
}
function validate(name, value) {
  if (name === 'accepted') return validateChinaAcceptedState(value);
  if (name === 'intent') return validateChinaPublicationIntent(value);
  if (name === 'lease') return validateChinaLease(value);
  fail('key');
}

const TRANSIENT_READ_CAUSES = new Set(['TIME_LIMIT', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN',
  'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET']);
const REQUEST_TIMEOUT_MS = 30_000, READ_BUDGET_MS = 45_000, READ_RETRY_DELAY_MS = 250;
const STATE_READ_ATTEMPTS = 3, STATE_READ_TIMEOUT_MS = 15_000;

/** Only typed, bounded transport facts may accompany a public release report.
 * URLs, credentials, response bodies and exception text never enter evidence. */
export function checkedChinaStateStorageFailure(value) {
  const fields = ['version', 'kind', 'method', 'target', 'part', 'phase', 'attempts', 'cause'];
  let prototype, descriptors;
  try {
    prototype = Object.getPrototypeOf(value);
    descriptors = Object.getOwnPropertyDescriptors(value);
  } catch { fail('storage_failure_evidence'); }
  need((prototype === Object.prototype || prototype === null)
    && Reflect.ownKeys(descriptors).length === fields.length
    && fields.every(key => Object.hasOwn(descriptors, key) && Object.hasOwn(descriptors[key], 'value')),
  'storage_failure_evidence');
  // Capture own data once; never invoke getters or toJSON while projecting a failure.
  const result = Object.fromEntries(fields.map(key => [key, descriptors[key].value]));
  need(result.version === 1 && result.kind === 'china-state-storage-failure-v1'
    && ['GET', 'PUT'].includes(result.method)
    && ['bucket', 'accepted', 'intent', 'lease'].includes(result.target)
    && ['acl', 'policy', 'document'].includes(result.part)
    && ['headers', 'body'].includes(result.phase)
    && Number.isSafeInteger(result.attempts) && result.attempts >= 1
    && result.attempts <= (result.method === 'GET' ? STATE_READ_ATTEMPTS : 1)
    && (result.cause === 'UNKNOWN' || TRANSIENT_READ_CAUSES.has(result.cause)), 'storage_failure_evidence');
  need(result.method !== 'PUT' || result.target !== 'bucket' && result.part === 'document', 'storage_failure_evidence');
  need(result.part !== 'policy' || result.target === 'bucket', 'storage_failure_evidence');
  return Object.freeze(result);
}

function transportCause(error, signal) {
  if (signal.aborted && signal.reason?.name === 'TimeoutError' || error?.name === 'TimeoutError') return 'TIME_LIMIT';
  const code = error?.cause?.code ?? error?.code;
  return TRANSIENT_READ_CAUSES.has(code) ? code : 'UNKNOWN';
}

/** REG capability with exactly three private keys. There are no lists, deletes,
 * unconditional or retried PUTs, generic prefixes or neighbour-state access.
 * Transient GET transport failures have bounded, freshly signed retries.
 * All opted-in reads including ACL and policy split each existing 45-second GET budget across
 * up to three attempts, so two stalled connections leave one recovery chance.
 * Fresh ownership/expiry checks and every PUT stay intact.
 * A lost PUT reply remains the state machine's exact-readback responsibility. */
export function createChinaPreparationStorage(options) {
  return openChinaStorage(options, true);
}
export function createChinaStateStorage(options) {
  return openChinaStorage(options, false);
}
function openChinaStorage({environment = process.env, fetcher = fetch,
  retryTransientReads = false, clock = Date.now, pause = ms => new Promise(resolve => setTimeout(resolve, ms))} = {}, preparationOnly) {
  need(typeof fetcher === 'function' && typeof retryTransientReads === 'boolean'
    && typeof clock === 'function' && typeof pause === 'function', 'storage_capability');
  for (const [key, value] of Object.entries({YC_OBJECT_STORAGE_ENDPOINT: 'https://s3.regru.cloud',
    YC_OBJECT_STORAGE_REGION: 'us-east-1', YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751',
    YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/'})) need(environment[key] === value, 'storage_configuration');
  const accessKeyId = environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID, secretAccessKey = environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
  need(typeof accessKeyId === 'string' && /^[A-Za-z0-9_+=./-]{1,256}$/.test(accessKeyId)
    && typeof secretAccessKey === 'string' && secretAccessKey.length > 0 && secretAccessKey.length <= 1024
    && !/[\r\n\x00]/.test(secretAccessKey), 'storage_credentials');
  let privacy;
  const request = async (method, name, query = {}, body, headers = {}) => {
    need(name === null || Object.hasOwn(CHINA_STATE_KEYS, name), 'key');
    need(!preparationOnly || method === 'GET' || name === 'lease', 'preparation_read_only');
    const key = preparationOnly && name === 'lease'
      ? 'catalog/market-rebuild/v1/china/preparation-lease.json' : CHINA_STATE_KEYS[name];
    const target = '/avtocena-staging-8120751' + (name === null ? '' : '/migration-staging/full-20261011/' + key);
    const part = Object.hasOwn(query, 'acl') ? 'acl' : Object.hasOwn(query, 'policy') ? 'policy' : 'document';
    const maxAttempts = method === 'GET' && retryTransientReads ? STATE_READ_ATTEMPTS : 1;
    const attemptTimeoutMs = maxAttempts === STATE_READ_ATTEMPTS ? STATE_READ_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
    const deadline = clock() + (maxAttempts > 1 ? READ_BUDGET_MS : REQUEST_TIMEOUT_MS);
    for (let attempts = 1; ; attempts++) {
      const at = clock(), remaining = deadline - at;
      need(Number.isSafeInteger(at) && remaining > 0, 'storage_clock');
      const signed = signRawGcS3Request({method, host: 's3.regru.cloud', path: target, query, body: body ?? '', headers,
        region: 'us-east-1', accessKeyId, secretAccessKey, at});
      const signal = AbortSignal.timeout(Math.min(attemptTimeoutMs, remaining));
      let phase = 'headers', responseStatus;
      try {
        const response = await fetcher('https://s3.regru.cloud' + signed.canonicalPath + (signed.canonicalQuery ? '?' + signed.canonicalQuery : ''),
          {method, headers: signed.headers, body, redirect: 'error', signal});
        responseStatus = response.status;
        phase = 'body';
        const parts = []; let size = 0;
        for await (const part of response.body ?? []) {
          size += part.byteLength; need(size <= LIMIT, 'storage_response_size'); parts.push(Buffer.from(part));
        }
        return {status: response.status, data: Buffer.concat(parts, size), etag: response.headers.get('etag')};
      } catch (error) {
        const cause = transportCause(error, signal);
        const failure = Error('china_state_' + (phase === 'headers' ? 'storage_transport' : 'storage_response_incomplete'));
        failure.stateStorageFailure = checkedChinaStateStorageFailure({version: 1, kind: 'china-state-storage-failure-v1',
          method, target: name ?? 'bucket', part, phase, attempts, cause});
        // HTTP/ACL/schema failures are checked outside this transport catch and
        // cannot be retried. An unknown exception (including blocked redirects)
        // also fails closed. Every successful read still undergoes exact CAS,
        // privacy, document and lease-expiry validation in its original caller.
        if (method !== 'GET' || attempts >= maxAttempts || !TRANSIENT_READ_CAUSES.has(cause)
          || responseStatus !== undefined && ![200, 404].includes(responseStatus)
          || deadline - clock() <= READ_RETRY_DELAY_MS) throw failure;
        await pause(READ_RETRY_DELAY_MS);
        if (clock() >= deadline) throw failure;
      }
    }
  };
  async function assertPrivateBucket() {
    const acl = await request('GET', null, {acl: ''}); need(acl.status === 200, 'bucket_acl');
    const ownerId = privateOwnerAcl(acl.data.toString());
    const policy = await request('GET', null, {policy: ''});
    const next = {owner: ownerId, policySha256: nonGrantingPolicy(policy.status, policy.data.toString())};
    if (privacy) need(equal(privacy, next), 'privacy_changed'); else privacy = next;
    return {verified: true};
  }
  async function read(name) {
    need(privacy, 'privacy_not_checked');
    need(Object.hasOwn(CHINA_STATE_KEYS, name), 'key');
    const acl = await request('GET', name, {acl: ''});
    if (acl.status === 404) {
      const missing = await request('GET', name);
      need(missing.status === 404, 'missing_changed'); return immutable(absent());
    }
    need(acl.status === 200 && privateOwnerAcl(acl.data.toString()) === privacy.owner, 'object_acl');
    const result = await request('GET', name); need(result.status === 200 && etag(result.etag), 'read');
    const value = validate(name, parse(result.data, 'document'));
    need(result.data.equals(encoded(value)), 'canonical_document');
    return immutable({found: true, etag: result.etag, sha256: hash(result.data), value});
  }
  async function compareAndSwap(name, previous, next) {
    need(privacy, 'privacy_not_checked'); observation(name, previous); validate(name, next);
    const body = encoded(next); need(body.length <= LIMIT, 'document_size');
    // Native REG conditional PUT expects the opaque ETag without its HTTP quotes.
    // Sign precisely the header being sent; never retry a 409/412 with a fresh ETag.
    const condition = previous.found ? {'if-match': previous.etag.slice(1, -1)} : {'if-none-match': '*'};
    const response = await request('PUT', name, {}, body, {'content-type': 'application/json', 'x-amz-acl': 'private', ...condition});
    if (response.status === 409 || response.status === 412) fail('conflict');
    need(response.status === 200 || response.status === 201, 'write_failed');
  }
  return Object.freeze({assertPrivateBucket, read, compareAndSwap});
}

function emptyAccepted(revision) {
  return {version: 1, kind: 'china-accepted-state-v1', market: 'china', revision,
    current: null, rollback: null, commit: null, pending: null};
}
function reservedValue(intent) {
  const previous = intent.previous.value ?? emptyAccepted(0);
  return {...previous, revision: previous.revision + 1, pending: {nonce: intent.nonce, intentSha256: intentDigest(intent),
    candidateSha256: digest(intent.candidate), createdAt: intent.createdAt}};
}
function rolledBackValue(intent) {
  const previous = intent.previous.value ?? emptyAccepted(0);
  return {...previous, revision: previous.revision + 2, pending: null};
}
function committedMatches(state, intent) {
  if (!state?.current || state.pending !== null || state.commit.nonce !== intent.nonce || state.commit.intentSha256 !== intentDigest(intent)) return false;
  const {proof, ...candidate} = state.current;
  return equal(candidate, intent.candidate) && equal(state.rollback, intent.previous.value?.current ?? null)
    && state.commit.previousETag === intent.previous.etag && state.commit.previousStateSha256 === intent.previous.sha256;
}

/** Read-only reconciliation. A missing host proof never becomes acceptance or
 * rollback by inference from a timeout/expired lease. An unresolved reservation
 * remains protected until its real host outcome can be reconciled. */
export function inspectChinaPublicationState({accepted, intent}) {
  observation('accepted', accepted); observation('intent', intent);
  if (!intent.found) return {status: accepted.value?.pending ? 'conflict' : 'idle'};
  const saved = intent.value;
  if (saved.status !== 'pending') return {status: !accepted.value?.pending && accepted.etag === saved.resolution.acceptedETag
    && accepted.sha256 === saved.resolution.acceptedSha256 ? 'resolved' : 'conflict'};
  if (sameObservation(accepted, saved.previous)) return {status: 'unreserved'};
  if (accepted.found && equal(accepted.value, reservedValue(saved))) return {status: 'reserved'};
  if (accepted.found && committedMatches(accepted.value, saved)) return {status: 'accepted_needs_finalization'};
  const previous = saved.previous.value ?? emptyAccepted(0);
  if (accepted.found && equal(accepted.value, {...previous, revision: previous.revision + 1, pending: null}))
    return {status: 'unreserved_abort_needs_finalization'};
  if (accepted.found && equal(accepted.value, rolledBackValue(saved))) return {status: 'rollback_needs_evidence'};
  return {status: 'conflict'};
}

// Only the original, resolved publication can attest the worker's source.
export function chinaPreparationCommit(pair) {
  const intent = pair.intent.value;
  if (intent?.status !== 'committed' || inspectChinaPublicationState(pair).status !== 'resolved'
    || !committedMatches(pair.accepted.value, intent)) return null;
  return pair.accepted.value.commit.intentSha256;
}

// Only a verified code switch can preserve an in-flight data preparation.
export function committedChinaCodeParent(pair) {
  const intent = pair.intent.value;
  if (intent?.transition !== 'code-update' || intent.status !== 'committed'
    || inspectChinaPublicationState(pair).status !== 'resolved'
    || !committedMatches(pair.accepted.value, intent)) return null;
  return intent.previous;
}

export function protectedChinaGenerations({accepted, intent}) {
  observation('accepted', accepted); observation('intent', intent);
  const reconciliation = inspectChinaPublicationState({accepted, intent}).status;
  const references = new Map();
  const add = ref => { if (ref) references.set(`${ref.generationId}:${ref.receiptSha256}`, ref); };
  add(accepted.value?.current); add(accepted.value?.rollback);
  // Keep the full intent closure even when the accepted/intent pair is uncertain.
  if (intent.found && (intent.value.status === 'pending' || reconciliation === 'conflict')) {
    add(intent.value.candidate); add(intent.value.previous.value?.current); add(intent.value.previous.value?.rollback);
  }
  return immutable({reconciliation, references: [...references.values()], deletionPermitted: false});
}

function acceptanceProof(candidate, intent, evidence) {
  need(object(evidence), 'acceptance_evidence');
  const proof = {kind: 'china-accepted-proof-v1', hostReceiptBase64: evidence.hostReceiptBase64,
    hostReceiptSha256: evidence.hostReceiptSha256};
  const receipt = hostProof(proof, candidate);
  need(receipt.nonce === intent.nonce && Date.parse(receipt.acceptedAt) >= Date.parse(intent.createdAt), 'acceptance_intent');
  if (intent.transition === 'code-update')
    codeTransitionProof(receipt, candidate, intent.previous.value.current, intent.previous.etag, intent.previous.sha256);
  else need(receipt.transition === undefined, 'unexpected_code_update_proof');
  const detailsLimit = receipt.transition === 'code-update' && receipt.codeScope === JAPAN_STABILITY_CODE_SCOPE
    && receipt.acceptancePolicy === JAPAN_OBSERVED_TIMING_POLICY
    ? JAPAN_BROWSER_DETAILS_LIMIT : LIMIT;
  const speed = parse(evidence.browserSpeedBytes, 'speed_report'), details = parse(evidence.browserDetailsBytes, 'details_report', detailsLimit);
  need(speed.countAcceptance === receipt.countAcceptance && details.countAcceptance === receipt.countAcceptance,
    'count_acceptance_binding');
  need(hash(evidence.browserSpeedBytes) === receipt.browser.speedReportSha256
    && hash(evidence.browserDetailsBytes) === receipt.browser.detailsReportSha256
    && hash(Buffer.concat([evidence.browserSpeedBytes, evidence.browserDetailsBytes])) === receipt.browser.reportSha256, 'report_hashes');
  const koreaPolicy = koreaLocalReceipt(receipt);
  const uaePolicy = uaeLocalReceipt(receipt);
  const successor = japanLifecycleFor(receipt?.release).japanNationalReceipt(receipt) || successorJapan.japanNationalReceipt(receipt);
  const europePolicy = !successor && europeLocalReceipt(receipt);
  const georgiaPolicy = georgiaLocalReceipt(receipt);
  const greenPolicy = greenLocalReceipt(receipt);
  const japanPolicy = receipt.acceptancePolicy === JAPAN_OBSERVED_TIMING_POLICY;
  const miniRelatedCount = japanMiniRelatedCountReceipt(receipt);
  const socialPreview = selectionSocialPreviewReceipt(receipt) || selectionSharingCompatibilityReceipt(receipt) || sharingRestorationReceipt(receipt) || selectionUsabilityReceipt(receipt) || selectionEntryReceipt(receipt) || japanChassisReliabilityFamilyReceipt(receipt);
  const httpOnly = receipt.transition === undefined && receipt.browser.verification === 'china-generation-http-v1';
  if (httpOnly) need(speed.kind === 'china-generation-health-v1' && speed.nonce === intent.nonce
    && speed.generationManifestSha256 === candidate.generationManifestSha256
    && Number.isFinite(speed.healthSeconds) && speed.healthSeconds >= 0
    && Number.isSafeInteger(details.cases) && details.cases >= 8, 'generation_http_binding');
  need(speed.release === candidate.runtimeSha && speed.passed === true && (successor
    ? japanDriveLiveAcceptancePassed(speed,{runtimeSha:candidate.runtimeSha,nonce:intent.nonce,
        generationManifestSha256:candidate.generationManifestSha256,oracleSha256:details.oracleSha256,
        startedAt:intent.createdAt,finishedAt:receipt.acceptedAt})
    : europePolicy
    ? europeLocalLiveAcceptancePassed(speed,{runtimeSha:candidate.runtimeSha,nonce:intent.nonce,
        generationManifestSha256:candidate.generationManifestSha256,oracleSha256:details.oracleSha256,europeTarget:receipt.europeTarget,
        ...checkedEuropePreservedTargets(receipt),startedAt:intent.createdAt,finishedAt:receipt.acceptedAt})
    : georgiaPolicy
    ? speed.emptyComplete === (receipt.georgiaRows === 0) && georgiaLocalLiveAcceptancePassed(speed,{runtimeSha:candidate.runtimeSha,nonce:intent.nonce,
        generationManifestSha256:candidate.generationManifestSha256,oracleSha256:details.oracleSha256,georgiaTarget:receipt.georgiaTarget,
        startedAt:intent.createdAt,finishedAt:receipt.acceptedAt})
    : greenPolicy
    ? speed.emptyComplete === (receipt.greenRows === 0) && greenLocalLiveAcceptancePassed(speed,{runtimeSha:candidate.runtimeSha,nonce:intent.nonce,
        generationManifestSha256:candidate.generationManifestSha256,oracleSha256:details.oracleSha256,greenTarget:receipt.greenTarget,
        startedAt:intent.createdAt,finishedAt:receipt.acceptedAt})
    : uaePolicy
    ? uaeLocalLiveAcceptancePassed(speed,{runtimeSha:candidate.runtimeSha,nonce:intent.nonce,
        generationManifestSha256:candidate.generationManifestSha256,oracleSha256:details.oracleSha256,uaeTarget:receipt.uaeTarget,
        startedAt:intent.createdAt,finishedAt:receipt.acceptedAt})
    : koreaPolicy
    ? koreaLocalLiveAcceptancePassed(speed,{runtimeSha:candidate.runtimeSha,nonce:intent.nonce,
        generationManifestSha256:candidate.generationManifestSha256,oracleSha256:details.oracleSha256,koreaTarget:receipt.koreaTarget,
        startedAt:intent.createdAt,finishedAt:receipt.acceptedAt})
    : japanPolicy
    ? speed.kind === (miniRelatedCount || socialPreview ? 'japan-mini-related-count-live-v1' : 'catalog-japan-browser-v1') && speed.codeScope === JAPAN_STABILITY_CODE_SCOPE
      && speed.nonce === intent.nonce && speed.generationManifestSha256 === candidate.generationManifestSha256
      && observedTiming(speed)
    : httpOnly || speed.browserPassed === true && speed.speedGuard?.passed === true), 'speed_report_binding');
  need(details.kind === (httpOnly ? 'china-generation-functional-v1' : europePolicy ? 'europe-code-browser-details-v1' : georgiaPolicy ? 'georgia-code-browser-details-v1' : greenPolicy ? 'green-code-browser-details-v1' : uaePolicy ? 'uae-code-browser-details-v1' : koreaPolicy ? 'korea-code-browser-details-v1' : japanPolicy ? 'japan-code-browser-details-v1' : 'china-browser-details-v1')
    && details.passed === true && details.release === candidate.runtimeSha
    && details.nonce === intent.nonce && details.generationManifestSha256 === candidate.generationManifestSha256
    && details.precedingSpeedReportSha256 === receipt.browser.speedReportSha256, 'details_report_binding');
  if (georgiaPolicy) {
    need(georgiaObservedTiming(details) && details.retainedChinaOraclePassed === true
      && details.unrelatedBrowserBenchmarksExecuted === false && details.oracleSha256 === speed.oracleSha256
      && equal(checkedGeorgiaLocalTarget(details.georgiaTarget), checkedGeorgiaLocalTarget(receipt.georgiaTarget))
      && details.retainedKoreaPointerPassed === true && details.retainedUaePointerPassed === true && details.retainedGreenPointerPassed === true
      && equal(checkedKoreaLocalTarget(details.preservedKoreaTarget),checkedKoreaLocalTarget(receipt.preservedKoreaTarget))
      && equal(checkedUaeLocalTarget(details.preservedUaeTarget),checkedUaeLocalTarget(receipt.preservedUaeTarget))
      && equal(checkedGreenLocalTarget(details.preservedGreenTarget),checkedGreenLocalTarget(receipt.preservedGreenTarget))
      && details.georgiaReport === evidence.browserSpeedBytes.toString('base64')
      && details.georgiaReportSha256 === receipt.browser.speedReportSha256, 'georgia_timing_report_binding');
    if(georgiaRecommendationsReceipt(receipt)){
      need(details.georgiaRecommendationsRequired===true&&typeof details.georgiaRecommendationsReport==='string'
        &&/^[A-Za-z0-9+/]+={0,2}$/.test(details.georgiaRecommendationsReport),'georgia_recommendations_report');
      const raw=Buffer.from(details.georgiaRecommendationsReport,'base64');
      need(raw.length>0&&raw.length<=128*1024&&raw.toString('base64')===details.georgiaRecommendationsReport
        &&hash(raw)===details.georgiaRecommendationsReportSha256,'georgia_recommendations_report_hash');
      need(georgiaRecommendationsLiveAcceptancePassed(JSON.parse(raw),{runtimeSha:candidate.runtimeSha,nonce:intent.nonce,
        generationManifestSha256:candidate.generationManifestSha256,oracleSha256:details.oracleSha256,georgiaTarget:receipt.georgiaTarget,
        startedAt:intent.createdAt,finishedAt:receipt.acceptedAt}),'georgia_recommendations_report_binding');
    }
    if(japanSharedLinksReceipt(receipt)){
      need(details.japanSharedLinksRequired===true&&typeof details.japanSharedLinksReport==='string'
        &&/^[A-Za-z0-9+/]+={0,2}$/.test(details.japanSharedLinksReport),'japan_shared_links_report');
      const raw=Buffer.from(details.japanSharedLinksReport,'base64');
      need(raw.length>0&&raw.length<=128*1024&&raw.toString('base64')===details.japanSharedLinksReport
        &&hash(raw)===details.japanSharedLinksReportSha256,'japan_shared_links_report_hash');
      need(japanSharedLinksLiveAcceptancePassed(JSON.parse(raw),{runtimeSha:candidate.runtimeSha,nonce:intent.nonce,
        generationManifestSha256:candidate.generationManifestSha256,oracleSha256:details.oracleSha256,
        startedAt:intent.createdAt,finishedAt:receipt.acceptedAt}),'japan_shared_links_report_binding');
    }
    if(japanDriveReceipt(receipt)){
      need(details.japanDriveRequired===true&&typeof details.japanDriveReport==='string'
        &&/^[A-Za-z0-9+/]+={0,2}$/.test(details.japanDriveReport),'japan_drive_report');
      const raw=Buffer.from(details.japanDriveReport,'base64');
      need(raw.length>0&&raw.length<=128*1024&&raw.toString('base64')===details.japanDriveReport
        &&hash(raw)===details.japanDriveReportSha256,'japan_drive_report_hash');
      need(japanDriveLiveAcceptancePassed(JSON.parse(raw),{runtimeSha:candidate.runtimeSha,nonce:intent.nonce,
        generationManifestSha256:candidate.generationManifestSha256,oracleSha256:details.oracleSha256,
        startedAt:intent.createdAt,finishedAt:receipt.acceptedAt}),'japan_drive_report_binding');
    }
  }
  if (greenPolicy) {
    need(greenObservedTiming(details) && details.retainedChinaOraclePassed === true
      && details.unrelatedBrowserBenchmarksExecuted === false && details.oracleSha256 === speed.oracleSha256
      && equal(checkedGreenLocalTarget(details.greenTarget), checkedGreenLocalTarget(receipt.greenTarget))
      && details.retainedKoreaPointerPassed === true && details.retainedUaePointerPassed === true
      && equal(checkedKoreaLocalTarget(details.preservedKoreaTarget),checkedKoreaLocalTarget(receipt.preservedKoreaTarget))
      && equal(checkedUaeLocalTarget(details.preservedUaeTarget),checkedUaeLocalTarget(receipt.preservedUaeTarget))
      && details.greenReport === evidence.browserSpeedBytes.toString('base64')
      && details.greenReportSha256 === receipt.browser.speedReportSha256, 'green_timing_report_binding');
  }
  if (europePolicy) {
    need(europeObservedTiming(details) && details.retainedChinaOraclePassed === true
      && details.unrelatedBrowserBenchmarksExecuted === false && details.oracleSha256 === speed.oracleSha256
      && equal(checkedEuropeLocalTarget(details.europeTarget), checkedEuropeLocalTarget(receipt.europeTarget))
      && ['retainedKoreaPointerPassed','retainedUaePointerPassed','retainedGreenPointerPassed','retainedGeorgiaPointerPassed'].every(key=>details[key]===true)
      && equal(checkedEuropePreservedTargets(details),checkedEuropePreservedTargets(receipt))
      && details.europeReportBase64 === evidence.browserSpeedBytes.toString('base64')
      && details.europeReportSha256 === receipt.browser.speedReportSha256, 'europe_timing_report_binding');
    if(catalogBrandModelReceipt(receipt)||catalogRailReceipt(receipt)||japanDrivePageFillEuropeReceipt(receipt)||europeModelSearchReceipt(receipt)||catalogRecoveryReceipt(receipt)||europeModelSearchSpeedReceipt(receipt))need(japanDrivePageFillEuropeLiveEvidencePassed(details,{runtimeSha:candidate.runtimeSha,nonce:intent.nonce,
      generationManifestSha256:candidate.generationManifestSha256,oracleSha256:details.oracleSha256,
      startedAt:intent.createdAt,finishedAt:receipt.acceptedAt}),'japan_page_fill_europe_report_binding');
  }
  if (uaePolicy) {
    need(uaeObservedTiming(details) && details.retainedChinaOraclePassed === true
      && details.unrelatedBrowserBenchmarksExecuted === false && details.oracleSha256 === speed.oracleSha256
      && equal(checkedUaeLocalTarget(details.uaeTarget), checkedUaeLocalTarget(receipt.uaeTarget))
      && details.retainedKoreaPointerPassed === true
      && equal(checkedKoreaLocalTarget(details.preservedKoreaTarget),checkedKoreaLocalTarget(receipt.preservedKoreaTarget))
      && details.uaeReportBase64 === evidence.browserSpeedBytes.toString('base64')
      && details.uaeReportSha256 === receipt.browser.speedReportSha256, 'uae_timing_report_binding');
  }
  if (koreaPolicy) {
    need(koreaObservedTiming(details) && details.retainedChinaOraclePassed === true
      && details.unrelatedBrowserBenchmarksExecuted === false && details.oracleSha256 === speed.oracleSha256
      && equal(checkedKoreaLocalTarget(details.koreaTarget), checkedKoreaLocalTarget(receipt.koreaTarget))
      && details.koreaReportBase64 === evidence.browserSpeedBytes.toString('base64')
      && details.koreaReportSha256 === receipt.browser.speedReportSha256, 'korea_timing_report_binding');
  }
  if (successor) {
    need(japanPolicy && observedTiming(details) && details.retainedChinaOraclePassed === true
      && details.unrelatedBrowserBenchmarksExecuted === false && HASH.test(details.oracleSha256 ?? '')
      && speed.oracleSha256 === details.oracleSha256
      && equal(checkedEuropeLocalTarget(details.europeTarget),checkedEuropeLocalTarget(receipt.europeTarget))
      && equal(checkedEuropePreservedTargets(details),checkedEuropePreservedTargets(receipt))
      && ['retainedEuropePointerPassed','retainedKoreaPointerPassed','retainedUaePointerPassed','retainedGreenPointerPassed','retainedGeorgiaPointerPassed']
        .every(key => details[key] === true)
      && details.japanDriveReport === evidence.browserSpeedBytes.toString('base64')
      && details.japanDriveReportSha256 === receipt.browser.speedReportSha256, 'japan_successor_timing_report_binding');
    for (const [label, validate] of [['japanSharedLinks',japanSharedLinksLiveAcceptancePassed],['japanDrive',japanDriveLiveAcceptancePassed]]) {
      const encoded = details[label+'Report'];
      need(details[label+'Required'] === true && typeof encoded === 'string'
        && /^[A-Za-z0-9+/]+={0,2}$/.test(encoded), 'japan_successor_live_report');
      const raw = Buffer.from(encoded,'base64');
      need(raw.length > 0 && raw.length <= 128*1024 && raw.toString('base64') === encoded
        && hash(raw) === details[label+'ReportSha256'], 'japan_successor_live_report_hash');
      need(validate(parse(raw,'japan_successor_live_report',128*1024), {runtimeSha:candidate.runtimeSha,nonce:intent.nonce,
        generationManifestSha256:candidate.generationManifestSha256,oracleSha256:details.oracleSha256,
        startedAt:intent.createdAt,finishedAt:receipt.acceptedAt}), 'japan_successor_live_report_binding');
    }
  }
  if (japanPolicy && !successor) {
    need(observedTiming(details) && details.retainedChinaOraclePassed === true
      && details.unrelatedBrowserBenchmarksExecuted === false && HASH.test(details.oracleSha256 ?? '')
      && speed.oracleSha256 === details.oracleSha256
      && details.japanReportBase64 === evidence.browserSpeedBytes.toString('base64')
      && details.japanReportSha256 === receipt.browser.speedReportSha256, 'japan_timing_report_binding');
    if (miniRelatedCount || socialPreview) {
      need(japanMiniRelatedCountLiveAcceptancePassed(speed), 'japan_mini_related_count_live_binding');
      if (selectionUsabilityReceipt(receipt) || selectionEntryReceipt(receipt) || japanChassisReliabilityFamilyReceipt(receipt)) {
        const encoded = details.selectionUsabilityReportBase64;
        need(typeof encoded === 'string' && encoded.length > 0 && encoded.length <= 88 * 1024, 'selection_usability_live_report');
        const raw = Buffer.from(encoded, 'base64');
        need(raw.length <= 64 * 1024 && raw.toString('base64') === encoded
          && hash(raw) === details.selectionUsabilityReportSha256, 'selection_usability_live_hash');
        const report = parse(raw, 'selection_usability_live', 64 * 1024);
        need(selectionUsabilityLiveAcceptancePassed(report, {runtimeSha:candidate.runtimeSha,
          nonceSha256:hash(intent.nonce), oracleSha256:details.oracleSha256,
          generationManifestSha256:candidate.generationManifestSha256}), 'selection_usability_live_binding');
      }
      if (japanChassisReliabilityFamilyReceipt(receipt)) {
        const encoded = details.japanChassisReliabilityReportBase64;
        need(typeof encoded === 'string' && encoded.length > 0 && encoded.length <= 88 * 1024, 'japan_chassis_reliability_live_report');
        const raw = Buffer.from(encoded, 'base64');
        need(raw.length <= 64 * 1024 && raw.toString('base64') === encoded
          && hash(raw) === details.japanChassisReliabilityReportSha256, 'japan_chassis_reliability_live_hash');
        const report = parse(raw, 'japan_chassis_reliability_live', 64 * 1024);
        need(japanChassisReliabilityLiveAcceptancePassed(report, {runtimeSha:candidate.runtimeSha,
          nonceSha256:hash(intent.nonce), oracleSha256:details.oracleSha256,
          generationManifestSha256:candidate.generationManifestSha256}), 'japan_chassis_reliability_live_binding');
      }
    } else {
    need(['japanFreshnessPassed', 'japanPowerApiPassed', 'japanUiPassed', 'japanVisibilityPassed', 'readOnlyBrowserFence',
      'japanPetrolPowerUiPassed', 'japanDetailPowerInputPassed', 'japanDeliveredCalculationPassed', 'japanFullPagesPassed',
      'japanPagination24Passed', 'japanCatalogWarningRemovedPassed', 'japanModelSelectionPassed', 'japanCombinedFiltersPassed',
      'japanRelatedCardsPassed', 'japanVehiclePolicyPassed', 'japanPowerOrderPassed', 'japanBrandDirectoryPassed']
      .every(key => speed[key] === true)
      && speed.productionMutations === 0 && speed.directSupplierApiRequests === 0
      && Number.isSafeInteger(speed.japanPreviewCalculationRequests)
      && speed.japanPreviewCalculationRequests >= 1 && speed.japanPreviewCalculationRequests <= 2, 'japan_functional_binding');
    const sourceBounded = receipt.countAcceptance === JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY;
    const sourceCount = receipt.countAcceptance === JAPAN_SOURCE_COUNT_POLICY;
    const uiPhoto = japanUiPhotoReceipt(receipt) || cookieNoticeReceipt(receipt) || numericCountUiReceipt(receipt) || strictNumericCountUiReceipt(receipt) || japanSanctionsUiReceipt(receipt) || selectionCitySharingReceipt(receipt) || japanMiniRelatedCountReceipt(receipt);
    need(strictNumericCountUiReceipt(receipt) || japanSanctionsUiReceipt(receipt) || selectionCitySharingReceipt(receipt) || japanMiniRelatedCountReceipt(receipt) ? speed.japanNumericLabelOnlyRequired === true
      : speed.japanNumericLabelOnlyRequired === undefined || speed.japanNumericLabelOnlyRequired === false,
    'japan_numeric_label_only_binding');
    need(japanSanctionsUiReceipt(receipt) || selectionCitySharingReceipt(receipt) || japanMiniRelatedCountReceipt(receipt) ? japanSanctionsUiAcceptancePassed(speed)
      : speed.japanSanctionsUiRequired === undefined && speed.japanSanctionsUiPassed === undefined
        && speed.checks?.sanctionsUi === undefined, 'japan_sanctions_ui_binding');
    const numericCountLabel = uiPhoto
      || [JAPAN_STABILITY_CATALOG_UI_RETAINED_RUNTIME, PRIVACY_UI_RETAINED_RUNTIME].includes(receipt.retainedRuntimeSha);
    need(numericCountLabel ? sourceCount && speed.japanNumericCountRequired === true
      : !Object.hasOwn(speed, 'japanNumericCountRequired') || speed.japanNumericCountRequired === false,
    'japan_numeric_count_binding');
    need(uiPhoto ? sourceCount && japanRubPriceDisplayAcceptancePassed(speed)
      : !Object.hasOwn(speed, 'japanRubPriceDisplayRequired') && !Object.hasOwn(speed, 'japanRubPriceDisplayPassed'),
    'japan_rub_price_binding');
    if (sourceBounded || sourceCount || ['japanPriceSortRequired', 'japanPriceSortPassed', 'japanCountDisplayPassed'].some(key => Object.hasOwn(speed, key)))
      need(speed.japanPriceSortRequired === true && speed.japanPriceSortPassed === true
        && speed.japanCountDisplayPassed === true, 'japan_price_sort_binding');
    if (sourceBounded) need(japanSourceBoundedAcceptancePassed(speed), 'japan_source_bounded_binding');
    else if (sourceCount) {
      const sourcePriceOrder = numericCountLabel
        || receipt.retainedRuntimeSha === JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME;
      need(japanSourceCountAcceptancePassed(speed, {auctionDatabaseLabel: sourcePriceOrder, numericCountLabel}), 'japan_source_count_binding');
      if (sourcePriceOrder || receipt.retainedRuntimeSha === JAPAN_STABILITY_MODEL_CURSOR_RETAINED_RUNTIME)
        need(japanA4Power160ContinuationAcceptancePassed(speed, {auctionDatabaseLabel: sourcePriceOrder, numericCountLabel}), 'japan_a4_power160_continuation_binding');
      if (sourcePriceOrder) need(japanSourcePriceOrderAcceptancePassed(speed), 'japan_source_price_order_binding');
      if (numericCountLabel || ['japanCrossoverPower160Required', 'japanCrossoverPower160Passed'].some(key => Object.hasOwn(speed, key)))
        need(sourcePriceOrder && japanSourceSelectionAcceptancePassed(speed), 'japan_source_selection_binding');
      if (numericCountLabel) need(japanCatalogUiAcceptancePassed(speed), 'japan_catalog_ui_binding');
    }
    else if (intent.previous.value.current.runtimeSha === JAPAN_STABILITY_EXACT_COUNT_RETAINED_RUNTIME
      || ['japanExactCountRequired', 'japanExactCountPassed', 'japanModelCoveragePassed'].some(key => Object.hasOwn(speed, key)))
      need(speed.japanExactCountRequired === true && speed.japanExactCountPassed === true
        && speed.japanModelCoveragePassed === true, 'japan_exact_count_binding');
    }
  }
  return {proof, receipt};
}

/** State transitions are private and conditional. Call reserve before any host
 * switch, then commit only after receiving the authenticated host ACCEPTED bytes
 * and the exact two browser reports. This module does not switch the website. */
export function createChinaState({storage, now = () => new Date().toISOString()} = {}) {
  need(typeof storage?.read === 'function' && typeof storage?.compareAndSwap === 'function', 'storage_capability');
  const clock = () => { const value = now(); need(instant(value), 'clock'); return value; };
  const read = async name => observation(name, await storage.read(name));
  async function current(name, expected) {
    observation(name, expected); const actual = await read(name);
    need(sameObservation(actual, expected), 'conflict'); return actual;
  }
  async function writeOnce(name, previous, next) {
    observation(name, previous); validate(name, next);
    let failure = false;
    try { await storage.compareAndSwap(name, previous, next); } catch { failure = true; }
    // A lost PUT response is resolved by exact readback, never by a new PUT.
    const actual = await read(name);
    if (actual.found && actual.sha256 === digest(next) && actual.etag !== previous.etag) return actual;
    if (failure && sameObservation(actual, previous)) fail('write_not_committed');
    fail('conflict');
  }
  async function activeLease(lease) {
    const actual = await current('lease', lease);
    need(actual.found && actual.value.status === 'held' && Date.parse(actual.value.expiresAt) > Date.parse(clock()), 'lease_not_active');
    return actual.value;
  }
  async function acquireLease({previous, owner: holder, nonce, expiresAt}) {
    observation('lease', previous); owner(holder); const at = clock();
    need(NONCE.test(nonce ?? '') && instant(expiresAt) && Date.parse(expiresAt) > Date.parse(at), 'lease_request');
    need(!previous.found || previous.value.status === 'released' || Date.parse(previous.value.expiresAt) <= Date.parse(at), 'lease_held');
    return writeOnce('lease', previous, {version: 1, kind: 'china-market-lease-v1', market: 'china',
      epoch: (previous.value?.epoch ?? 0) + 1, owner: holder, nonce, status: 'held', acquiredAt: at, expiresAt, releasedAt: null});
  }
  async function renewLease({lease, expiresAt}) {
    const previous = await activeLease(lease);
    need(instant(expiresAt) && Date.parse(expiresAt) > Date.parse(previous.expiresAt), 'lease_extension');
    return writeOnce('lease', lease, {...previous, expiresAt});
  }
  async function releaseLease({lease}) {
    const previous = await activeLease(lease);
    return writeOnce('lease', lease, {...previous, status: 'released', releasedAt: clock()});
  }
  async function reserveSavedIntent({lease, intent}) {
    await activeLease(lease); await current('intent', intent);
    need(intent.found && intent.value.status === 'pending', 'intent_not_pending');
    // Use only the recorded previous ETag, even after an interruption.
    const accepted = await read('accepted');
    if (accepted.found && equal(accepted.value, reservedValue(intent.value))) return accepted;
    need(sameObservation(accepted, intent.value.previous), 'conflict');
    return writeOnce('accepted', intent.value.previous, reservedValue(intent.value));
  }
  async function reserve({lease, previous, previousIntent, candidate, transition}) {
    const holder = await activeLease(lease); observation('accepted', previous); observation('intent', previousIntent);
    candidate = validateChinaGenerationReference(candidate);
    need(!Object.hasOwn(candidate, 'proof') && (!previous.found || previous.value.pending === null), 'reservation_pending');
    need(!previousIntent.found || (previousIntent.value.status !== 'pending'
      && previousIntent.value.resolution.acceptedETag === previous.etag && previousIntent.value.resolution.acceptedSha256 === previous.sha256), 'unresolved_intent');
    await current('accepted', previous);
    const value = {version: 1, kind: 'china-publication-intent-v1', market: 'china', revision: (previousIntent.value?.revision ?? 0) + 1,
      nonce: holder.nonce, owner: holder.owner, createdAt: clock(), candidate, previous, status: 'pending', resolution: null,
      ...(transition !== undefined ? {transition} : {})};
    const intent = await writeOnce('intent', previousIntent, value);
    const reservation = await reserveSavedIntent({lease, intent});
    return immutable({intent, reservation});
  }
  async function finalize({lease, intent, accepted}) {
    await activeLease(lease); await current('intent', intent); await current('accepted', accepted);
    need(intent.found && intent.value.status === 'pending', 'intent_not_pending');
    const status = inspectChinaPublicationState({accepted, intent}).status;
    const committed = status === 'accepted_needs_finalization';
    need(committed || status === 'unreserved_abort_needs_finalization', 'resolution_unproved');
    const next = {...intent.value, status: committed ? 'committed' : 'aborted', resolution: {
      kind: committed ? 'accepted' : 'never_reserved', at: clock(), acceptedETag: accepted.etag, acceptedSha256: accepted.sha256,
      hostReceiptSha256: committed ? accepted.value.current.proof.hostReceiptSha256 : null}};
    return writeOnce('intent', intent, next);
  }
  async function commit({lease, intent, reservation, evidence}) {
    await activeLease(lease); await current('intent', intent);
    need(intent.found && intent.value.status === 'pending' && reservation.found
      && equal(reservation.value, reservedValue(intent.value)), 'reservation');
    const {proof, receipt} = acceptanceProof(intent.value.candidate, intent.value, evidence);
    await current('accepted', reservation);
    const next = {...reservation.value, revision: reservation.value.revision + 1,
      current: {...intent.value.candidate, proof}, rollback: intent.value.previous.value?.current ?? null, pending: null,
      commit: {nonce: intent.value.nonce, intentSha256: intentDigest(intent.value), previousETag: intent.value.previous.etag,
        previousStateSha256: intent.value.previous.sha256, acceptedAt: receipt.acceptedAt}};
    const accepted = await writeOnce('accepted', reservation, next);
    const completed = await finalize({lease, intent, accepted});
    return immutable({accepted, intent: completed});
  }
  async function abandonUnreserved({lease, intent}) {
    await activeLease(lease); await current('intent', intent);
    need(intent.found && intent.value.status === 'pending', 'intent_not_pending');
    const previous = intent.value.previous;
    await current('accepted', previous);
    // A revision write fences a concurrent late reservation before cancelling.
    const value = previous.value ?? emptyAccepted(0);
    const accepted = await writeOnce('accepted', previous, {...value, revision: value.revision + 1, pending: null});
    const completed = await finalize({lease, intent, accepted});
    return immutable({accepted, intent: completed});
  }
  async function finalizeRollback({lease, intent, accepted, evidence}) {
    await activeLease(lease); await current('intent', intent); await current('accepted', accepted);
    need(intent.found && intent.value.status === 'pending' && accepted.found
      && equal(accepted.value, rolledBackValue(intent.value)), 'rollback_state');
    const proof = {kind: 'china-rollback-proof-v1', hostRollbackBase64: evidence?.hostRollbackBase64,
      hostRollbackSha256: evidence?.hostRollbackSha256};
    rollbackProof(proof, intent.value);
    const completed = await writeOnce('intent', intent, {...intent.value, status: 'aborted', resolution: {
      kind: 'rolled_back', at: clock(), acceptedETag: accepted.etag, acceptedSha256: accepted.sha256,
      hostReceiptSha256: null, rollbackProof: proof}});
    return immutable({accepted, intent: completed});
  }
  async function abortReserved({lease, intent, reservation, evidence}) {
    await activeLease(lease); await current('intent', intent);
    need(intent.found && intent.value.status === 'pending' && reservation.found
      && equal(reservation.value, reservedValue(intent.value)), 'reservation');
    rollbackProof({kind: 'china-rollback-proof-v1', hostRollbackBase64: evidence?.hostRollbackBase64,
      hostRollbackSha256: evidence?.hostRollbackSha256}, intent.value);
    await current('accepted', reservation);
    const accepted = await writeOnce('accepted', reservation, rolledBackValue(intent.value));
    return finalizeRollback({lease, intent, accepted, evidence});
  }
  return Object.freeze({read, acquireLease, renewLease, releaseLease, reserve, reserveSavedIntent,
    commit, finalize, abandonUnreserved, abortReserved, finalizeRollback});
}

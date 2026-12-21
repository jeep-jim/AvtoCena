import {japanLifecycleFor} from './japan-first-results-select.mjs';
import * as successorNational from './japan-national-successor-scope.mjs';
import * as initialDrive from './japan-national-initial-scope.mjs';
import {isJapanNationalProfile,JAPAN_NATIONAL_CODE_PATHS} from './japan-national-code-scope.mjs';
import {isCatalogIdentityProfile,CATALOG_IDENTITY_CODE_PATHS} from './catalog-identity-code-scope.mjs';
import {isJapanDriveCompleteProfile,JAPAN_DRIVE_COMPLETE_CODE_PATHS} from './japan-drive-complete-code-scope.mjs';
import {isJapanDriveSpeedProfile,JAPAN_DRIVE_SPEED_CODE_PATHS} from './japan-drive-speed-code-scope.mjs';
import {isCatalogAwdProfile,CATALOG_AWD_CODE_PATHS} from './catalog-brand-model-awd-code-scope.mjs';
import {isCatalogRailProfile,CATALOG_RAIL_CODE_PATHS} from './catalog-rail-code-scope.mjs';
import {isCatalogBrandModelProfile,CATALOG_BRAND_MODEL_CODE_PATHS} from './catalog-brand-model-code-scope.mjs';
import {isCatalogRecoveryProfile,CATALOG_RECOVERY_CODE_PATHS} from './catalog-recovery-code-scope.mjs';
import {isEuropeModelSearchSpeedProfile,EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS} from './europe-model-search-speed-code-scope.mjs';
import {isJapanDrivePageFillEuropeProfile,JAPAN_DRIVE_PAGE_FILL_EUROPE_CODE_PATHS} from './japan-drive-page-fill-europe-code-scope.mjs';
import {isEuropeModelSearchProfile,EUROPE_MODEL_SEARCH_CODE_PATHS} from './europe-model-search-code-scope.mjs';
import {isJapanDrivePageFillProfile} from './japan-drive-page-fill-code-scope.mjs';
import {isJapanDriveCountProfile,JAPAN_DRIVE_COUNT_CODE_PATHS} from './japan-drive-count-code-scope.mjs';
import {isJapanSharedLinksFamilyProfile as isJapanSharedLinksProfile,isGeorgiaGalleryProfile,isGeorgiaRecommendationsFamilyProfile} from './georgia-gallery-code-scope.mjs';
import {JAPAN_DRIVE_CODE_PATHS} from './japan-drive-code-scope.mjs';
import {JAPAN_SHARED_LINKS_CODE_PATHS} from './japan-shared-links-code-scope.mjs';
import {GEORGIA_RECOMMENDATIONS_CODE_PATHS} from './georgia-recommendations-code-scope.mjs';
import {isGeorgiaUiProfile} from './georgia-ui-code-scope.mjs';
import {isGeorgiaFilterProfile} from './georgia-filter-code-scope.mjs';
import {GEORGIA_PRESENTATION_CODE_PATHS} from './georgia-presentation-code-scope.mjs';
import {GEORGIA_LOCAL_CODE_SCOPE,GEORGIA_LOCAL_CODE_PATHS,georgiaLocalCodePaths,isGeorgiaLocalProfile} from './georgia-local-code-scope.mjs';
import {GREEN_LOCAL_CODE_SCOPE,GREEN_LOCAL_CODE_PATHS,isGreenLocalProfile} from './green-local-code-scope.mjs';
import {KOREA_LOCAL_CODE_SCOPE,KOREA_LOCAL_CODE_PATHS,isKoreaLocalProfile} from './korea-local-code-scope.mjs';
import {UAE_LOCAL_CODE_SCOPE,UAE_LOCAL_CODE_PATHS,isUaeLocalProfile} from './uae-local-code-scope.mjs';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_CODE_PATHS,isEuropeLocalProfile} from './europe-code-family.mjs';
import {CATALOG_FILTER_CONTROLS_UI_CODE_PATHS, CATALOG_FILTER_CONTROLS_UI_REVIEWED_FILES} from './catalog-filter-controls-ui-code-scope.mjs';
import {JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS, JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES} from './japan-detail-filter-stability-code-scope.mjs';
import {JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS, JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES} from './japan-chassis-public-dto-code-scope.mjs';
import {JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REVIEWED_FILES} from './japan-chassis-fixture-compatibility-code-scope.mjs';
import {JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS, JAPAN_CHASSIS_SOURCE_RECOVERY_REVIEWED_FILES} from './japan-chassis-source-recovery-code-scope.mjs';
import {JAPAN_CHASSIS_RELIABILITY_CODE_PATHS, JAPAN_CHASSIS_RELIABILITY_REVIEWED_FILES} from './japan-chassis-reliability-code-scope.mjs';
import {SELECTION_USABILITY_CODE_PATHS, SELECTION_USABILITY_REVIEWED_FILES, SELECTION_ENTRY_CODE_PATHS, SELECTION_ENTRY_REVIEWED_FILES} from './selection-usability-code-scope.mjs';
import {SHARING_RESTORATION_CODE_PATHS, SHARING_RESTORATION_REVIEWED_FILES} from './sharing-restoration-code-scope.mjs';
import {SELECTION_SHARING_COMPATIBILITY_CODE_PATHS, SELECTION_SHARING_COMPATIBILITY_REVIEWED_FILES} from './selection-sharing-compatibility-code-scope.mjs';
import {SELECTION_SOCIAL_PREVIEW_CODE_PATHS, SELECTION_SOCIAL_PREVIEW_REVIEWED_FILES} from './selection-social-preview-code-scope.mjs';
import {JAPAN_MINI_RELATED_COUNT_CODE_PATHS, JAPAN_MINI_RELATED_COUNT_REVIEWED_FILES} from './japan-mini-related-count-code-scope.mjs';
import {SELECTION_CITY_SHARING_CODE_PATHS, SELECTION_CITY_SHARING_REVIEWED_FILES} from './selection-city-sharing-code-scope.mjs';
import {JAPAN_SANCTIONS_UI_CODE_PATHS, JAPAN_SANCTIONS_UI_REVIEWED_FILES} from './japan-sanctions-ui-code-scope.mjs';
import {STRICT_NUMERIC_COUNT_UI_CODE_PATHS, STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES} from './strict-numeric-count-ui-code-scope.mjs';
import {NUMERIC_COUNT_UI_CODE_PATHS, NUMERIC_COUNT_UI_REVIEWED_FILES} from './numeric-count-ui-code-scope.mjs';
import {COOKIE_NOTICE_CODE_PATHS, COOKIE_NOTICE_REVIEWED_FILES} from './cookie-notice-code-scope.mjs';
import {PRIVACY_UI_CODE_PATHS, PRIVACY_UI_REVIEWED_FILES} from './privacy-ui-code-scope.mjs';
import {JAPAN_UI_PHOTO_CODE_PATHS, JAPAN_UI_PHOTO_REVIEWED_FILES} from './japan-ui-photo-code-scope.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {checkedCatalogCodeScope, CHINA_PHOTO_JAPAN_CODE_PATHS, JAPAN_RECOVERY_CODE_PATHS,
  JAPAN_COMPLETION_CODE_PATHS, JAPAN_COMPLETION_V2_CODE_PATHS, JAPAN_USABILITY_CODE_PATHS} from './photo-code-scope.mjs';
import {checkChinaRuntimeTests, CHINA_RUNTIME_TEST_FILES, verifyRuntimeTestsCheckout, runNativeTests}
  from './check-runtime-tests.mjs';
import {CRM_CHINA_CODE_SCOPE, CRM_CHINA_CODE_PATHS} from './crm-china-code-scope.mjs';
import {CRM_JAPAN_PHOTO_CODE_SCOPE} from './crm-japan-photo-code-scope.mjs';
import {JAPAN_PAGINATION_CODE_SCOPE, JAPAN_PAGINATION_CODE_PATHS} from './japan-pagination-code-scope.mjs';
import {JAPAN_STABILITY_CODE_SCOPE, JAPAN_STABILITY_CODE_PATHS,
  JAPAN_STABILITY_SOURCE_PRICE_ORDER_CODE_PATHS, JAPAN_STABILITY_SOURCE_PRICE_CANDIDATE_CODE_PATHS,
  JAPAN_STABILITY_SOURCE_SELECTION_CODE_PATHS, JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_PATHS,
  JAPAN_STABILITY_CATALOG_FAILURE_CODE_PATHS, JAPAN_STABILITY_PIPELINE_FAILURE_CODE_PATHS,
  JAPAN_STABILITY_HTTP_FAILURE_CODE_PATHS, JAPAN_STABILITY_STORAGE_READ_RETRY_CODE_PATHS, JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_PATHS,
  JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_PATHS, JAPAN_STABILITY_BODY_EVIDENCE_CODE_PATHS,
  JAPAN_STABILITY_CATALOG_UI_CODE_PATHS, JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS, japanSourceSelectionRequired,
  japanStabilityCodePaths, japanSourcePriceOrderRequired} from './japan-stability-code-scope.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const PHOTO_SCOPE = 'catalog-photo-recovery-v1', COMBINED_SCOPE = 'catalog-photo-japan-power-v1';
const JAPAN_SCOPE = 'catalog-japan-recovery-v1';
const JAPAN_COMPLETION_SCOPE = 'catalog-japan-completion-v1';
const JAPAN_COMPLETION_V2_SCOPE = 'catalog-japan-completion-v2';
const JAPAN_USABILITY_SCOPE = 'catalog-japan-usability-v1';
const need = (condition, code) => { if (!condition) throw Error('china_photo_runtime_tests_' + code); };
// Every changed unit test in the reviewed model/search/save and Japan delta is
// mandatory alongside the retained native suites. Browser fixtures run in CI.
export const CATALOG_RECOVERY_RUNTIME_TEST_FILES=Object.freeze(CATALOG_RECOVERY_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)));
export const CATALOG_BRAND_MODEL_RUNTIME_TEST_FILES=Object.freeze([...new Set([...CATALOG_RECOVERY_RUNTIME_TEST_FILES,...CATALOG_RAIL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),...CATALOG_BRAND_MODEL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name))])].sort());
export const EUROPE_MODEL_SEARCH_SPEED_RUNTIME_TEST_FILES=Object.freeze([
  "tests/ajes-model-recovery.test.ts",
  "tests/catalog-deferred-recommendations.test.ts",
  "tests/catalog-filter-facets-wire.test.ts",
  "tests/catalog-model-text-selection.test.ts",
  "tests/europe-model-search.test.ts",
  "tests/georgia-offer-structured-data.test.ts",
  "tests/georgia-recommendations.test.ts",
  "tests/green-offer-structured-data.test.ts",
  "tests/japan-drive-visible-pricing.test.ts",
  "tests/market-model-discovery.test.ts",
  "tests/model-discovery-query.test.ts",
  "tests/offer-navigation-performance.test.ts",
  "tests/offer-share.test.ts",
  "tests/partial-saved-calculation-input.test.ts",
  "tests/prepared-china-detail-city.test.ts",
  "tests/prepared-current-offer.test.ts",
  "tests/prepared-editorial-detail.test.ts",
  "tests/prepared-recommendations-route.test.ts",
  "tests/prepared-saved-calculation.test.ts",
  "tests/public-page-recovery.test.ts",
  "tests/saved-offer-route.test.ts"
]);
export const EUROPE_MODEL_SEARCH_RUNTIME_TEST_FILES=Object.freeze([
  'tests/ajes-count-unavailable.test.ts',
  'tests/ajes-empty-page-validation.test.ts',
  'tests/ajes-japan-only.test.ts',
  'tests/ajes-model-recovery.test.ts',
  'tests/ajes-source-count.test.ts',
  'tests/catalog-deferred-recommendations.test.ts',
  'tests/catalog-filter-facets-wire.test.ts',
  'tests/catalog-model-text-selection.test.ts',
  'tests/europe-model-search.test.ts',
  'tests/georgia-offer-structured-data.test.ts',
  'tests/georgia-recommendations.test.ts',
  'tests/green-offer-structured-data.test.ts',
  'tests/japan-drive-count.test.ts',
  'tests/japan-drive-visible-pricing.test.ts',
  'tests/japan-source-power.test.ts',
  'tests/market-model-discovery.test.ts',
  'tests/model-discovery-query.test.ts',
  'tests/offer-navigation-performance.test.ts',
  'tests/offer-share.test.ts',
  'tests/partial-saved-calculation-input.test.ts',
  'tests/prepared-china-detail-city.test.ts',
  'tests/prepared-current-offer.test.ts',
  'tests/prepared-editorial-detail.test.ts',
  'tests/prepared-recommendations-route.test.ts',
  'tests/prepared-saved-calculation.test.ts',
  'tests/public-page-recovery.test.ts',
  'tests/saved-offer-route.test.ts',
]);
// This is the previous photo CI common suite. AJ and PW globs below expand
// against the exact source tree, and no caller can replace the selected files.
export const PHOTO_COMMON_TEST_FILES = Object.freeze([
  'tests/catalog-photo-retry.test.ts',
  'tests/photo-proxy.test.ts',
  'tests/catalog-detail-read-cache.test.ts',
  'tests/catalog-japan-filter-rail.test.ts',
  'tests/catalog-market-page-boundary.test.ts',
]);
// Retain every accepted China assertion, every changed Japan test, and the
// adjacent native AJ/drive/power/source suite reviewed for this recovery. The
// committed source already fixes the old fixtures; a compatibility patch is
// neither opened nor applied for this profile.
export const JAPAN_RECOVERY_TEST_FILES = Object.freeze([...new Set([
  ...CHINA_RUNTIME_TEST_FILES,
  ...PHOTO_COMMON_TEST_FILES,
  ...JAPAN_RECOVERY_CODE_PATHS.filter(name => name.startsWith('tests/')),
  'tests/ajes-catalog-progressive.test.ts',
  'tests/ajes-count-display.test.ts',
  'tests/ajes-count-progressive.test.ts',
  'tests/ajes-detail-queue-recovery.test.ts',
  'tests/ajes-filtered-page.test.ts',
  'tests/ajes-japan-feed.test.ts',
  'tests/ajes-japan-only.test.ts',
  'tests/ajes-list-admission.test.ts',
  'tests/ajes-market-preview.test.ts',
  'tests/ajes-model-loader.test.ts',
  'tests/ajes-model-recovery.test.ts',
  'tests/ajes-page-cache-recovery.test.ts',
  'tests/ajes-page-failure-evidence.test.ts',
  'tests/ajes-persistence-isolation.test.ts',
  'tests/ajes-prepared-admission.test.ts',
  'tests/ajes-queue-fallback.test.ts',
  'tests/ajes-queue-unavailable.test.ts',
  'tests/ajes-rail-late-count.test.ts',
  'tests/ajes-ready-metadata.test.ts',
  'tests/ajes-recovery-isolation.test.ts',
  'tests/ajes-retired-tables.test.ts',
  'tests/catalog-detail-read-cache.test.ts',
  'tests/japan-auction-statistics-source.test.ts',
  'tests/japan-carvector-jpauc-exact-scale.test.ts',
  'tests/japan-chassis-drive.test.ts',
  'tests/japan-default-fuel.test.ts',
  'tests/japan-delivered-preview.test.ts',
  'tests/japan-drive-saved-search.test.ts',
  'tests/japan-drive-sql-budget.test.ts',
  'tests/japan-drive.test.ts',
  'tests/japan-owner-exclusions.test.ts',
  'tests/japan-preview-consistency.test.ts',
  'tests/japan-sheet-restriction-display.test.ts',
  'tests/japan-source-power.test.ts',
  'tests/japan-stepwgn-owner-power.test.ts',
  'tests/japan-ui-completion.test.ts',
])].sort());
export const JAPAN_COMPLETION_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_RECOVERY_TEST_FILES,
  ...JAPAN_COMPLETION_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
  'tests/selection-city-persistence.test.ts',
])].sort());
export const JAPAN_COMPLETION_V2_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_COMPLETION_TEST_FILES,
  ...JAPAN_COMPLETION_V2_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());

export const JAPAN_USABILITY_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_COMPLETION_V2_TEST_FILES,
  ...JAPAN_USABILITY_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());
export const CRM_CHINA_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_COMPLETION_V2_TEST_FILES,
  ...CRM_CHINA_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
  'tests/catalog-collection-controls.test.ts',
])].sort());

export const JAPAN_PAGINATION_TEST_FILES = Object.freeze([...new Set([
  ...CRM_CHINA_TEST_FILES,
  ...JAPAN_PAGINATION_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());

export const JAPAN_STABILITY_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_PAGINATION_TEST_FILES,
  ...JAPAN_STABILITY_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());

export const JAPAN_SOURCE_PRICE_ORDER_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_STABILITY_TEST_FILES,
  ...JAPAN_STABILITY_SOURCE_PRICE_ORDER_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());
export const JAPAN_SOURCE_PRICE_CANDIDATE_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_SOURCE_PRICE_ORDER_TEST_FILES,
  ...JAPAN_STABILITY_SOURCE_PRICE_CANDIDATE_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());

export const JAPAN_SOURCE_SELECTION_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_SOURCE_PRICE_ORDER_TEST_FILES,
  ...JAPAN_STABILITY_SOURCE_SELECTION_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());
export const JAPAN_SOURCE_SELECTION_RECOVERY_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_SOURCE_SELECTION_TEST_FILES,
  ...JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());
export const JAPAN_CATALOG_FAILURE_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_SOURCE_SELECTION_RECOVERY_TEST_FILES,
  ...JAPAN_STABILITY_CATALOG_FAILURE_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());

export const JAPAN_PIPELINE_FAILURE_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_SOURCE_SELECTION_RECOVERY_TEST_FILES,
  ...JAPAN_STABILITY_PIPELINE_FAILURE_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());

export const JAPAN_HTTP_FAILURE_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_PIPELINE_FAILURE_TEST_FILES,
  ...JAPAN_STABILITY_HTTP_FAILURE_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());

export const JAPAN_STORAGE_READ_RETRY_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_HTTP_FAILURE_TEST_FILES,
  ...JAPAN_STABILITY_STORAGE_READ_RETRY_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
  'tests/regcloud-storage-compatibility.test.ts',
  'tests/storage-read-fairness.test.ts',
  'tests/performance-regression.test.ts',
])].sort());

export const JAPAN_CRITICAL_READ_RECOVERY_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_HTTP_FAILURE_TEST_FILES,
  ...JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());

export const JAPAN_LITERAL_SOURCE_SELECTION_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_CRITICAL_READ_RECOVERY_TEST_FILES,
  ...JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());

export const JAPAN_BODY_EVIDENCE_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_LITERAL_SOURCE_SELECTION_TEST_FILES,
  ...JAPAN_STABILITY_BODY_EVIDENCE_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
  'tests/catalog-pickup-markets.test.ts',
])].sort());

export const JAPAN_CATALOG_UI_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_BODY_EVIDENCE_TEST_FILES,
  ...JAPAN_STABILITY_CATALOG_UI_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());

export const JAPAN_ADMITTED_PRICING_TEST_FILES = Object.freeze([...new Set([
  ...JAPAN_CATALOG_UI_TEST_FILES,
  ...JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name)),
])].sort());

async function selectedFiles(runtimeRoot, codeScope, plan) {
  let tracked;
  try {
    tracked = String(execFileSync('/usr/bin/git', ['--no-optional-locks', 'ls-tree', '-r', '--name-only', '-z', 'HEAD', '--', 'tests'],
      {cwd: runtimeRoot, env: {PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'},
        maxBuffer: 2 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe']})).split('\0').filter(Boolean);
  } catch { throw Error('china_photo_runtime_tests_tracked_tests'); }
  const sourceFiles = new Set(tracked);
  if (codeScope === GEORGIA_LOCAL_CODE_SCOPE) {
    need(isGeorgiaLocalProfile(plan), 'georgia_scope');
    const files=[...new Set([...CHINA_RUNTIME_TEST_FILES,
      'tests/crm-new-section-access.test.ts','tests/crm-staff-permissions-route.test.ts',
      'tests/crm-private-access.test.ts','tests/dealer-access.test.ts',
      'tests/paid-korea-report-contract.test.ts','tests/paid-korea-report-reader.test.ts','tests/paid-korea-report-render.test.ts',
      'tests/korea-year-policy.test.ts','tests/prepared-china-detail-city.test.ts',
      ...KOREA_LOCAL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      'tests/offer-share.test.ts','tests/short-share.test.ts',
      ...GREEN_LOCAL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      ...GEORGIA_LOCAL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      ...((isGeorgiaRecommendationsFamilyProfile(plan)||isJapanSharedLinksProfile(plan)||isGeorgiaFilterProfile(plan)||isGeorgiaUiProfile(plan))?GEORGIA_PRESENTATION_CODE_PATHS:[]).filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      ...((isGeorgiaRecommendationsFamilyProfile(plan)||isJapanSharedLinksProfile(plan))?JAPAN_ADMITTED_PRICING_TEST_FILES:[]),
      ...(isGeorgiaRecommendationsFamilyProfile(plan)?JAPAN_SHARED_LINKS_CODE_PATHS:[]).filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      ...(isGeorgiaRecommendationsFamilyProfile(plan)?GEORGIA_RECOMMENDATIONS_CODE_PATHS:[]).filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      ...(isGeorgiaGalleryProfile(plan)?GEORGIA_RECOMMENDATIONS_CODE_PATHS:[]).filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      ...((isJapanDriveCountProfile(plan)||isJapanDrivePageFillProfile(plan))?JAPAN_DRIVE_CODE_PATHS:[]).filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      ...(isJapanDrivePageFillProfile(plan)?JAPAN_DRIVE_COUNT_CODE_PATHS:[]).filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      ...georgiaLocalCodePaths(plan).filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      ...UAE_LOCAL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name))])].sort();
    // Both source contracts must be exercised by the exact reviewed C3 tree;
    // retaining only the v1 suite cannot validate provider-preserving serving.
    need(['tests/georgia-local-reader.test.ts','tests/georgia-composite-reader.test.ts'].every(name=>files.includes(name)),'georgia_reader_suite');
    if(isJapanDrivePageFillProfile(plan))need(['tests/ajes-settings-rsc.test.ts','tests/ajes-catalog-progressive.test.ts']
      .every(name=>files.includes(name)),'japan_page_fill_suite');
    for (const filename of files) {
      need(sourceFiles.has(filename), 'test_missing');
      const stat=await fs.lstat(path.join(runtimeRoot,filename));
      need(stat.isFile() && !stat.isSymbolicLink() && stat.nlink===1,'test_file');
    }
    return files;
  }
  if (codeScope === GREEN_LOCAL_CODE_SCOPE) {
    need(isGreenLocalProfile(plan), 'green_scope');
    const files=[...new Set([...CHINA_RUNTIME_TEST_FILES,
      'tests/crm-new-section-access.test.ts','tests/crm-staff-permissions-route.test.ts',
      'tests/crm-private-access.test.ts','tests/dealer-access.test.ts',
      'tests/paid-korea-report-contract.test.ts','tests/paid-korea-report-reader.test.ts','tests/paid-korea-report-render.test.ts',
      'tests/korea-year-policy.test.ts','tests/prepared-china-detail-city.test.ts',
      ...KOREA_LOCAL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      'tests/offer-share.test.ts','tests/short-share.test.ts',
      ...GREEN_LOCAL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      ...UAE_LOCAL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name))])].sort();
    for (const filename of files) {
      need(sourceFiles.has(filename), 'test_missing');
      const stat=await fs.lstat(path.join(runtimeRoot,filename));
      need(stat.isFile() && !stat.isSymbolicLink() && stat.nlink===1,'test_file');
    }
    return files;
  }
  if (codeScope === EUROPE_LOCAL_CODE_SCOPE || japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan) || successorNational.isJapanNationalProfile(plan)) {
    need(isEuropeLocalProfile(plan), 'europe_scope');
    const files=[...new Set([...CHINA_RUNTIME_TEST_FILES,
      'tests/crm-new-section-access.test.ts','tests/crm-staff-permissions-route.test.ts',
      'tests/crm-private-access.test.ts','tests/dealer-access.test.ts',
      'tests/paid-korea-report-contract.test.ts','tests/paid-korea-report-reader.test.ts','tests/paid-korea-report-render.test.ts',
      'tests/korea-year-policy.test.ts','tests/prepared-china-detail-city.test.ts',
      ...KOREA_LOCAL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      ...[...UAE_LOCAL_CODE_PATHS,...GREEN_LOCAL_CODE_PATHS,...GEORGIA_LOCAL_CODE_PATHS,...EUROPE_LOCAL_CODE_PATHS,
        ...(isCatalogRecoveryProfile(plan)||isCatalogBrandModelProfile(plan)?CATALOG_RECOVERY_CODE_PATHS:[]),
        ...(japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)?japanLifecycleFor(plan?.runtimeSha).JAPAN_NATIONAL_CODE_PATHS:[]),
        ...(plan.runtimeSha === 'f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296'?[...japanLifecycleFor(plan.retainedRuntime).JAPAN_NATIONAL_CODE_PATHS,...japanLifecycleFor(japanLifecycleFor(plan.retainedRuntime).JAPAN_NATIONAL_RETAINED_RUNTIME).JAPAN_NATIONAL_CODE_PATHS,...japanLifecycleFor(null).JAPAN_NATIONAL_CODE_PATHS]:[]),
        ...(plan.runtimeSha === '6721b3804bb3d0d5d5668678f90fc0f8b518bab3'?[...japanLifecycleFor(plan.retainedRuntime).JAPAN_NATIONAL_CODE_PATHS,...japanLifecycleFor(null).JAPAN_NATIONAL_CODE_PATHS]:[]),
        ...(plan.runtimeSha === '9c045ef7a64c26c87da07f2534c66087c259b57d'?japanLifecycleFor(null).JAPAN_NATIONAL_CODE_PATHS:[]),
        ...(japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)||successorNational.isJapanNationalProfile(plan)?successorNational.JAPAN_NATIONAL_CODE_PATHS:[]),
        ...(japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)||successorNational.isJapanNationalProfile(plan)||isJapanNationalProfile(plan)?JAPAN_NATIONAL_CODE_PATHS:[]),
        ...(japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)||successorNational.isJapanNationalProfile(plan)||isJapanNationalProfile(plan)||initialDrive.isJapanNationalProfile(plan)?initialDrive.JAPAN_NATIONAL_CODE_PATHS:[]),
        ...(japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)||successorNational.isJapanNationalProfile(plan)||isJapanNationalProfile(plan)||initialDrive.isJapanNationalProfile(plan)||isCatalogIdentityProfile(plan)?CATALOG_IDENTITY_CODE_PATHS:[]),
        ...(japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)||successorNational.isJapanNationalProfile(plan)||isJapanNationalProfile(plan)||initialDrive.isJapanNationalProfile(plan)||isCatalogIdentityProfile(plan)||isJapanDriveCompleteProfile(plan)?JAPAN_DRIVE_COMPLETE_CODE_PATHS:[]),
        ...(japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)||successorNational.isJapanNationalProfile(plan)||isJapanNationalProfile(plan)||initialDrive.isJapanNationalProfile(plan)||isCatalogIdentityProfile(plan)||isJapanDriveCompleteProfile(plan)||isJapanDriveSpeedProfile(plan)?JAPAN_DRIVE_SPEED_CODE_PATHS:[]),
        ...(isJapanDriveSpeedProfile(plan)||isCatalogAwdProfile(plan)?CATALOG_AWD_CODE_PATHS:[]),
        ...(isCatalogBrandModelProfile(plan)?[...CATALOG_RAIL_CODE_PATHS,...CATALOG_BRAND_MODEL_CODE_PATHS]:[]),
        ...(isEuropeModelSearchSpeedProfile(plan)?EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS:[]),
        ...(isEuropeModelSearchProfile(plan)?EUROPE_MODEL_SEARCH_CODE_PATHS:[]),
        ...((isJapanDrivePageFillEuropeProfile(plan)||isEuropeModelSearchProfile(plan)||isEuropeModelSearchSpeedProfile(plan)||isCatalogRecoveryProfile(plan)||isCatalogBrandModelProfile(plan))?[...JAPAN_DRIVE_PAGE_FILL_EUROPE_CODE_PATHS,...JAPAN_DRIVE_COUNT_CODE_PATHS,...JAPAN_DRIVE_CODE_PATHS,...JAPAN_SHARED_LINKS_CODE_PATHS,...GEORGIA_RECOMMENDATIONS_CODE_PATHS]:[])].filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      ...((isJapanDrivePageFillEuropeProfile(plan)||isEuropeModelSearchProfile(plan)||isEuropeModelSearchSpeedProfile(plan)||isCatalogRecoveryProfile(plan)||isCatalogBrandModelProfile(plan))?JAPAN_ADMITTED_PRICING_TEST_FILES:[])])].sort();
    if(isJapanDrivePageFillEuropeProfile(plan)||isEuropeModelSearchProfile(plan)||isEuropeModelSearchSpeedProfile(plan)||isCatalogRecoveryProfile(plan)||isCatalogBrandModelProfile(plan))need(['tests/ajes-settings-rsc.test.ts','tests/ajes-catalog-progressive.test.ts','tests/europe-local-reader.test.ts'].every(name=>files.includes(name)),'japan_page_fill_europe_suite');
    if(isEuropeModelSearchProfile(plan))need([...EUROPE_MODEL_SEARCH_RUNTIME_TEST_FILES,'tests/europe-local-reader.test.ts'].every(name=>files.includes(name)),'europe_model_search_suite');
    if(isCatalogRecoveryProfile(plan))need([...CATALOG_RECOVERY_RUNTIME_TEST_FILES,'tests/europe-local-reader.test.ts'].every(name=>files.includes(name)),'catalog_recovery_suite');
    if(isCatalogBrandModelProfile(plan))need([...CATALOG_BRAND_MODEL_RUNTIME_TEST_FILES,'tests/europe-local-reader.test.ts'].every(name=>files.includes(name)),'catalog_brand_model_suite');
    if(isEuropeModelSearchSpeedProfile(plan))need([...EUROPE_MODEL_SEARCH_SPEED_RUNTIME_TEST_FILES,'tests/europe-local-reader.test.ts'].every(name=>files.includes(name)),'europe_model_search_speed_suite');
    for (const filename of files) {
      need(sourceFiles.has(filename), 'test_missing');
      const stat=await fs.lstat(path.join(runtimeRoot,filename));
      need(stat.isFile() && !stat.isSymbolicLink() && stat.nlink===1,'test_file');
    }
    return files;
  }
  if (codeScope === UAE_LOCAL_CODE_SCOPE) {
    need(isUaeLocalProfile(plan), 'uae_scope');
    const files=[...new Set([...CHINA_RUNTIME_TEST_FILES,
      'tests/crm-new-section-access.test.ts','tests/crm-staff-permissions-route.test.ts',
      'tests/crm-private-access.test.ts','tests/dealer-access.test.ts',
      'tests/paid-korea-report-contract.test.ts','tests/paid-korea-report-reader.test.ts','tests/paid-korea-report-render.test.ts',
      'tests/korea-year-policy.test.ts','tests/prepared-china-detail-city.test.ts',
      ...KOREA_LOCAL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)),
      ...UAE_LOCAL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name))])].sort();
    for (const filename of files) {
      need(sourceFiles.has(filename), 'test_missing');
      const stat=await fs.lstat(path.join(runtimeRoot,filename));
      need(stat.isFile() && !stat.isSymbolicLink() && stat.nlink===1,'test_file');
    }
    return files;
  }
  if (codeScope === KOREA_LOCAL_CODE_SCOPE) {
    need(isKoreaLocalProfile(plan), 'korea_scope');
    const files=[...new Set([...CHINA_RUNTIME_TEST_FILES,
      'tests/paid-korea-report-contract.test.ts','tests/paid-korea-report-reader.test.ts','tests/paid-korea-report-render.test.ts',
      'tests/korea-year-policy.test.ts','tests/prepared-china-detail-city.test.ts',
      ...KOREA_LOCAL_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name))])].sort();
    for (const filename of files) {
      need(sourceFiles.has(filename), 'test_missing');
      const stat=await fs.lstat(path.join(runtimeRoot,filename));
      need(stat.isFile() && !stat.isSymbolicLink() && stat.nlink===1,'test_file');
    }
    return files;
  }
  const aj = tracked.filter(name => /^tests\/ajes-[^/]+\.test\.ts$/.test(name));
  const power = tracked.filter(name => /^tests\/japan-pw-[^/]+\.test\.ts$/.test(name));
  need(aj.length > 0, 'aj_tests_missing');
  if (codeScope === COMBINED_SCOPE) {
    const required = CHINA_PHOTO_JAPAN_CODE_PATHS.filter(name => /^tests\/japan-pw-[^/]+\.test\.ts$/.test(name));
    need(power.length > 0 && required.every(name => power.includes(name)), 'power_tests_missing');
  }
  const files = [...new Set([...PHOTO_COMMON_TEST_FILES, ...aj,
    ...(codeScope === JAPAN_STABILITY_CODE_SCOPE && japanSourceSelectionRequired(plan)
      ? (japanStabilityCodePaths(plan) === SELECTION_SOCIAL_PREVIEW_CODE_PATHS || japanStabilityCodePaths(plan) === SELECTION_SHARING_COMPATIBILITY_CODE_PATHS || japanStabilityCodePaths(plan) === SHARING_RESTORATION_CODE_PATHS || japanStabilityCodePaths(plan) === SELECTION_USABILITY_CODE_PATHS || japanStabilityCodePaths(plan) === SELECTION_ENTRY_CODE_PATHS || japanStabilityCodePaths(plan) === JAPAN_CHASSIS_RELIABILITY_CODE_PATHS || japanStabilityCodePaths(plan) === JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS || japanStabilityCodePaths(plan) === JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS || japanStabilityCodePaths(plan) === JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS || japanStabilityCodePaths(plan) === JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS || japanStabilityCodePaths(plan) === CATALOG_FILTER_CONTROLS_UI_CODE_PATHS)
        ? [...JAPAN_ADMITTED_PRICING_TEST_FILES, 'tests/catalog-presentation.test.ts', 'tests/catalog-display-identity.test.ts',
          'tests/catalog-encyclopedia-identity-master.test.ts', 'tests/offer-share.test.ts',
          'tests/short-share.test.ts', 'tests/short-share-browser.test.ts', 'tests/dealer-selection-share.test.ts',
          ...[...PRIVACY_UI_REVIEWED_FILES, ...JAPAN_UI_PHOTO_REVIEWED_FILES,
          ...COOKIE_NOTICE_REVIEWED_FILES, ...NUMERIC_COUNT_UI_REVIEWED_FILES, ...STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES,
          ...JAPAN_SANCTIONS_UI_REVIEWED_FILES, ...SELECTION_CITY_SHARING_REVIEWED_FILES, ...JAPAN_MINI_RELATED_COUNT_REVIEWED_FILES,
          ...SELECTION_SOCIAL_PREVIEW_REVIEWED_FILES,
          ...([SELECTION_SHARING_COMPATIBILITY_CODE_PATHS, SHARING_RESTORATION_CODE_PATHS, SELECTION_USABILITY_CODE_PATHS, SELECTION_ENTRY_CODE_PATHS, JAPAN_CHASSIS_RELIABILITY_CODE_PATHS, JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS, JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS, JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS, CATALOG_FILTER_CONTROLS_UI_CODE_PATHS].includes(japanStabilityCodePaths(plan)) ? SELECTION_SHARING_COMPATIBILITY_REVIEWED_FILES : []),
          ...([SHARING_RESTORATION_CODE_PATHS, SELECTION_USABILITY_CODE_PATHS, SELECTION_ENTRY_CODE_PATHS, JAPAN_CHASSIS_RELIABILITY_CODE_PATHS, JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS, JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS, JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS, CATALOG_FILTER_CONTROLS_UI_CODE_PATHS].includes(japanStabilityCodePaths(plan)) ? SHARING_RESTORATION_REVIEWED_FILES : []),
          ...([SELECTION_USABILITY_CODE_PATHS, SELECTION_ENTRY_CODE_PATHS, JAPAN_CHASSIS_RELIABILITY_CODE_PATHS, JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS, JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS, JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS, CATALOG_FILTER_CONTROLS_UI_CODE_PATHS].includes(japanStabilityCodePaths(plan)) ? SELECTION_USABILITY_REVIEWED_FILES : []),
          ...([SELECTION_ENTRY_CODE_PATHS, JAPAN_CHASSIS_RELIABILITY_CODE_PATHS, JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS, JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS, JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS, CATALOG_FILTER_CONTROLS_UI_CODE_PATHS].includes(japanStabilityCodePaths(plan)) ? SELECTION_ENTRY_REVIEWED_FILES : []),
          ...(japanStabilityCodePaths(plan) === JAPAN_CHASSIS_RELIABILITY_CODE_PATHS ? JAPAN_CHASSIS_RELIABILITY_REVIEWED_FILES : []),
          ...(japanStabilityCodePaths(plan) === JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS ? JAPAN_CHASSIS_SOURCE_RECOVERY_REVIEWED_FILES : []),
          ...([JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS, JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS, JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS, CATALOG_FILTER_CONTROLS_UI_CODE_PATHS].includes(japanStabilityCodePaths(plan)) ? JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REVIEWED_FILES : []),
          ...([JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS, JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS, CATALOG_FILTER_CONTROLS_UI_CODE_PATHS].includes(japanStabilityCodePaths(plan)) ? JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES : []),
          ...([JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS, CATALOG_FILTER_CONTROLS_UI_CODE_PATHS].includes(japanStabilityCodePaths(plan)) ? JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES : []),
          ...(japanStabilityCodePaths(plan) === CATALOG_FILTER_CONTROLS_UI_CODE_PATHS ? CATALOG_FILTER_CONTROLS_UI_REVIEWED_FILES : [])]
          .filter(row => row.afterSha256 !== null && /^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(row.path)).map(row => row.path)]
        : japanStabilityCodePaths(plan) === JAPAN_MINI_RELATED_COUNT_CODE_PATHS
        ? [...JAPAN_ADMITTED_PRICING_TEST_FILES, 'tests/catalog-presentation.test.ts', 'tests/catalog-display-identity.test.ts',
          'tests/catalog-encyclopedia-identity-master.test.ts', 'tests/offer-share.test.ts', ...[...PRIVACY_UI_REVIEWED_FILES, ...JAPAN_UI_PHOTO_REVIEWED_FILES,
          ...COOKIE_NOTICE_REVIEWED_FILES, ...NUMERIC_COUNT_UI_REVIEWED_FILES, ...STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES,
          ...JAPAN_SANCTIONS_UI_REVIEWED_FILES, ...SELECTION_CITY_SHARING_REVIEWED_FILES, ...JAPAN_MINI_RELATED_COUNT_REVIEWED_FILES]
          .filter(row => row.afterSha256 !== null && /^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(row.path)).map(row => row.path)]
        : japanStabilityCodePaths(plan) === SELECTION_CITY_SHARING_CODE_PATHS
        ? [...JAPAN_ADMITTED_PRICING_TEST_FILES, ...[...PRIVACY_UI_REVIEWED_FILES, ...JAPAN_UI_PHOTO_REVIEWED_FILES,
          ...COOKIE_NOTICE_REVIEWED_FILES, ...NUMERIC_COUNT_UI_REVIEWED_FILES, ...STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES,
          ...JAPAN_SANCTIONS_UI_REVIEWED_FILES, ...SELECTION_CITY_SHARING_REVIEWED_FILES]
          .filter(row => row.afterSha256 !== null && /^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(row.path)).map(row => row.path)]
        : japanStabilityCodePaths(plan) === JAPAN_SANCTIONS_UI_CODE_PATHS
        ? [...JAPAN_ADMITTED_PRICING_TEST_FILES, ...[...PRIVACY_UI_REVIEWED_FILES, ...JAPAN_UI_PHOTO_REVIEWED_FILES,
          ...COOKIE_NOTICE_REVIEWED_FILES, ...NUMERIC_COUNT_UI_REVIEWED_FILES, ...STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES, ...JAPAN_SANCTIONS_UI_REVIEWED_FILES]
          .filter(row => row.afterSha256 !== null && /^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(row.path)).map(row => row.path)]
        : japanStabilityCodePaths(plan) === STRICT_NUMERIC_COUNT_UI_CODE_PATHS
        ? [...JAPAN_ADMITTED_PRICING_TEST_FILES, ...[...PRIVACY_UI_REVIEWED_FILES, ...JAPAN_UI_PHOTO_REVIEWED_FILES,
          ...COOKIE_NOTICE_REVIEWED_FILES, ...NUMERIC_COUNT_UI_REVIEWED_FILES, ...STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES]
          .filter(row => row.afterSha256 !== null && /^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(row.path)).map(row => row.path)]
        : japanStabilityCodePaths(plan) === NUMERIC_COUNT_UI_CODE_PATHS
        ? [...JAPAN_ADMITTED_PRICING_TEST_FILES, ...[...PRIVACY_UI_REVIEWED_FILES, ...JAPAN_UI_PHOTO_REVIEWED_FILES,
          ...COOKIE_NOTICE_REVIEWED_FILES, ...NUMERIC_COUNT_UI_REVIEWED_FILES]
          .filter(row => row.afterSha256 !== null && /^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(row.path)).map(row => row.path)]
        : japanStabilityCodePaths(plan) === COOKIE_NOTICE_CODE_PATHS
        ? [...JAPAN_ADMITTED_PRICING_TEST_FILES, ...[...PRIVACY_UI_REVIEWED_FILES, ...JAPAN_UI_PHOTO_REVIEWED_FILES, ...COOKIE_NOTICE_REVIEWED_FILES]
          .filter(row => row.afterSha256 !== null && /^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(row.path)).map(row => row.path)]
        : japanStabilityCodePaths(plan) === JAPAN_UI_PHOTO_CODE_PATHS
        ? [...JAPAN_ADMITTED_PRICING_TEST_FILES, ...[...PRIVACY_UI_REVIEWED_FILES, ...JAPAN_UI_PHOTO_REVIEWED_FILES]
          .filter(row => row.afterSha256 !== null && /^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(row.path)).map(row => row.path)]
        : japanStabilityCodePaths(plan) === PRIVACY_UI_CODE_PATHS
        ? [...JAPAN_ADMITTED_PRICING_TEST_FILES, ...PRIVACY_UI_REVIEWED_FILES.filter(row => row.afterSha256 !== null
          && /^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(row.path)).map(row => row.path)]
        : japanStabilityCodePaths(plan) === JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS
        ? JAPAN_ADMITTED_PRICING_TEST_FILES : japanStabilityCodePaths(plan) === JAPAN_STABILITY_CATALOG_UI_CODE_PATHS
        ? JAPAN_CATALOG_UI_TEST_FILES : japanStabilityCodePaths(plan) === JAPAN_STABILITY_BODY_EVIDENCE_CODE_PATHS
        ? JAPAN_BODY_EVIDENCE_TEST_FILES : japanStabilityCodePaths(plan) === JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_PATHS
        ? JAPAN_LITERAL_SOURCE_SELECTION_TEST_FILES : japanStabilityCodePaths(plan) === JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_PATHS
        ? JAPAN_CRITICAL_READ_RECOVERY_TEST_FILES : japanStabilityCodePaths(plan) === JAPAN_STABILITY_STORAGE_READ_RETRY_CODE_PATHS
        ? JAPAN_STORAGE_READ_RETRY_TEST_FILES : japanStabilityCodePaths(plan) === JAPAN_STABILITY_HTTP_FAILURE_CODE_PATHS
        ? JAPAN_HTTP_FAILURE_TEST_FILES : japanStabilityCodePaths(plan) === JAPAN_STABILITY_PIPELINE_FAILURE_CODE_PATHS
        ? JAPAN_PIPELINE_FAILURE_TEST_FILES : japanStabilityCodePaths(plan) === JAPAN_STABILITY_CATALOG_FAILURE_CODE_PATHS
        ? JAPAN_CATALOG_FAILURE_TEST_FILES : japanStabilityCodePaths(plan) === JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_PATHS
        ? JAPAN_SOURCE_SELECTION_RECOVERY_TEST_FILES : JAPAN_SOURCE_SELECTION_TEST_FILES : []),
    ...(codeScope === JAPAN_STABILITY_CODE_SCOPE ? japanSourcePriceOrderRequired(plan)
      ? japanStabilityCodePaths(plan) === JAPAN_STABILITY_SOURCE_PRICE_CANDIDATE_CODE_PATHS
        ? JAPAN_SOURCE_PRICE_CANDIDATE_TEST_FILES : JAPAN_SOURCE_PRICE_ORDER_TEST_FILES
      : JAPAN_STABILITY_TEST_FILES
      : codeScope === JAPAN_PAGINATION_CODE_SCOPE ? JAPAN_PAGINATION_TEST_FILES
      : codeScope === CRM_JAPAN_PHOTO_CODE_SCOPE ? CRM_CHINA_TEST_FILES
      : codeScope === CRM_CHINA_CODE_SCOPE ? CRM_CHINA_TEST_FILES
      : codeScope === JAPAN_USABILITY_SCOPE ? JAPAN_USABILITY_TEST_FILES
      : codeScope === JAPAN_COMPLETION_V2_SCOPE ? JAPAN_COMPLETION_V2_TEST_FILES
      : codeScope === JAPAN_COMPLETION_SCOPE ? JAPAN_COMPLETION_TEST_FILES
      : codeScope === JAPAN_SCOPE ? JAPAN_RECOVERY_TEST_FILES
      : codeScope === PHOTO_SCOPE ? CHINA_RUNTIME_TEST_FILES : power)])].sort();
  for (const filename of files) {
    need(sourceFiles.has(filename), 'test_missing');
    const stat = await fs.lstat(path.join(runtimeRoot, filename));
    need(stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1, 'test_file');
  }
  return files;
}

/** Photo-only keeps its accepted Japan code and therefore its reviewed legacy
 * test-fixture patch. The combined source already contains those fixture fixes
 * and must run every PW assertion without that patch. Japan recovery runs the
 * native retained China and Japan suites without a patch. All profiles retain
 * the exact offline runner, source identity checks, and a nonzero-exit gate. */
export async function checkPhotoRuntimeTests({runtimeRoot, plan, patchPath,
  runTests = runNativeTests, onProgress = () => {}}) {
  need([EUROPE_LOCAL_CODE_SCOPE, GEORGIA_LOCAL_CODE_SCOPE, GREEN_LOCAL_CODE_SCOPE, UAE_LOCAL_CODE_SCOPE, KOREA_LOCAL_CODE_SCOPE, PHOTO_SCOPE, COMBINED_SCOPE, JAPAN_SCOPE, JAPAN_COMPLETION_SCOPE, JAPAN_COMPLETION_V2_SCOPE, JAPAN_USABILITY_SCOPE, CRM_CHINA_CODE_SCOPE, CRM_JAPAN_PHOTO_CODE_SCOPE, JAPAN_PAGINATION_CODE_SCOPE, JAPAN_STABILITY_CODE_SCOPE].includes(plan?.codeScope), 'scope');
  const codeScope = checkedCatalogCodeScope(plan);
  need(typeof runTests === 'function' && typeof onProgress === 'function', 'callbacks');
  runtimeRoot = await fs.realpath(runtimeRoot);
  verifyRuntimeTestsCheckout(runtimeRoot, plan);
  const files = await selectedFiles(runtimeRoot, codeScope, plan);
  if (codeScope === PHOTO_SCOPE) {
    const result = await checkChinaRuntimeTests({runtimeRoot, plan, patchPath,
      runTests: async input => {
        need(input.runtimeRoot === runtimeRoot && JSON.stringify(input.files) === JSON.stringify(CHINA_RUNTIME_TEST_FILES), 'base_suite');
        return runTests({runtimeRoot, files});
      },
      onProgress: event => onProgress({...event, codeScope, testFiles: files}),
    });
    return {...result, codeScope, testFiles: files};
  }
  let exitCode;
  try {
    await onProgress({phase: 'china_photo_runtime_tests', runtimeSha: plan.runtimeSha, codeScope, testFiles: files, compatibilityPatchApplied: false});
    exitCode = await runTests({runtimeRoot, files});
    need(exitCode === 0, 'failed');
  } finally { verifyRuntimeTestsCheckout(runtimeRoot, plan); }
  const result = {version: 1, runtimeSha: plan.runtimeSha, runtimeTree: plan.runtimeTree, codeScope,
    testFiles: files, compatibilityPatchApplied: false, passed: true, runtimeRestored: true, exitCode};
  await onProgress({phase: 'china_photo_runtime_tests_passed', ...result});
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length === 3, 'arguments');
    const plan = JSON.parse(await fs.readFile(path.join(ROOT, '.github/operations/catalog-next/china-code-serving-plan.json'), 'utf8'));
    await checkPhotoRuntimeTests({runtimeRoot: process.argv[2], plan,
      patchPath: path.join(ROOT, '.github/operations/catalog-next/runtime-test-compatibility.patch'),
      onProgress: value => console.log(JSON.stringify(value))});
  } catch (error) {
    console.error(/^china_(?:photo_runtime_tests|runtime_tests|photo_scope)_[a-z_]+$/.test(error?.message ?? '')
      ? error.message : 'china_photo_runtime_tests_failed');
    process.exitCode = 1;
  }
}

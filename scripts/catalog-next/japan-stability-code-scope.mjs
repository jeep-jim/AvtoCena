import {japanLifecycleFor} from './japan-first-results-select.mjs';
import * as successorNational from './japan-national-successor-scope.mjs';
import {CATALOG_FILTER_CONTROLS_UI_CODE_PATHS, CATALOG_FILTER_CONTROLS_UI_RETAINED_RUNTIME,
  isCatalogFilterControlsUiProfile} from './catalog-filter-controls-ui-code-scope.mjs';
import {JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS, JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME, JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF,
  isJapanDetailFilterStabilityProfile} from './japan-detail-filter-stability-code-scope.mjs';
import {JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS, JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_RUNTIME, JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF,
  isJapanChassisPublicDtoProfile} from './japan-chassis-public-dto-code-scope.mjs';
import {JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_RUNTIME, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF,
  isJapanChassisFixtureCompatibilityProfile} from './japan-chassis-fixture-compatibility-code-scope.mjs';
import {JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS, JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED_RUNTIME,
  isJapanChassisSourceRecoveryProfile} from './japan-chassis-source-recovery-code-scope.mjs';
import {SELECTION_USABILITY_CODE_PATHS, SELECTION_USABILITY_RETAINED_RUNTIME, SELECTION_USABILITY_EXACT_SOURCE_PROOF, isSelectionUsabilityProfile,
  SELECTION_ENTRY_CODE_PATHS, SELECTION_ENTRY_RETAINED_RUNTIME, SELECTION_ENTRY_EXACT_SOURCE_PROOF, isSelectionEntryProfile} from './selection-usability-code-scope.mjs';
import {JAPAN_CHASSIS_RELIABILITY_CODE_PATHS, JAPAN_CHASSIS_RELIABILITY_RETAINED_RUNTIME,
  isJapanChassisReliabilityProfile} from './japan-chassis-reliability-code-scope.mjs';
import {SHARING_RESTORATION_CODE_PATHS, SHARING_RESTORATION_RETAINED_RUNTIME, SHARING_RESTORATION_EXACT_SOURCE_PROOF, isSharingRestorationProfile} from './sharing-restoration-code-scope.mjs';
import {SELECTION_SHARING_COMPATIBILITY_CODE_PATHS, SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME, SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF, isSelectionSharingCompatibilityProfile} from './selection-sharing-compatibility-code-scope.mjs';
import {SELECTION_SOCIAL_PREVIEW_CODE_PATHS, SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME, SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, isSelectionSocialPreviewProfile} from './selection-social-preview-code-scope.mjs';
import {JAPAN_MINI_RELATED_COUNT_CODE_PATHS, JAPAN_MINI_RELATED_COUNT_RETAINED_RUNTIME, JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF, isJapanMiniRelatedCountProfile} from './japan-mini-related-count-code-scope.mjs';
import {SELECTION_CITY_SHARING_CODE_PATHS, SELECTION_CITY_SHARING_RETAINED_RUNTIME, SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF, isSelectionCitySharingProfile} from './selection-city-sharing-code-scope.mjs';
import {JAPAN_SANCTIONS_UI_CODE_PATHS, JAPAN_SANCTIONS_UI_RETAINED_RUNTIME, isJapanSanctionsUiProfile} from './japan-sanctions-ui-code-scope.mjs';
export {japanSanctionsUiAcceptancePassed} from './japan-sanctions-ui-browser.mjs';
import {STRICT_NUMERIC_COUNT_UI_CODE_PATHS, STRICT_NUMERIC_COUNT_UI_RETAINED_RUNTIME, isStrictNumericCountUiProfile} from './strict-numeric-count-ui-code-scope.mjs';
import {NUMERIC_COUNT_UI_CODE_PATHS, NUMERIC_COUNT_UI_RETAINED_RUNTIME, isNumericCountUiProfile} from './numeric-count-ui-code-scope.mjs';
import {COOKIE_NOTICE_CODE_PATHS, COOKIE_NOTICE_RETAINED_RUNTIME, isCookieNoticeProfile} from './cookie-notice-code-scope.mjs';
import {PRIVACY_UI_CODE_PATHS, PRIVACY_UI_RETAINED_RUNTIME} from './privacy-ui-code-scope.mjs';
export {PRIVACY_UI_CODE_PATHS, PRIVACY_UI_RETAINED_RUNTIME, PRIVACY_UI_RETAINED_IMAGE} from './privacy-ui-code-scope.mjs';
import {JAPAN_UI_PHOTO_CODE_PATHS, JAPAN_UI_PHOTO_RETAINED_RUNTIME, isJapanUiPhotoProfile} from './japan-ui-photo-code-scope.mjs';
export {JAPAN_UI_PHOTO_CODE_PATHS, JAPAN_UI_PHOTO_RETAINED_RUNTIME, JAPAN_UI_PHOTO_RETAINED_IMAGE} from './japan-ui-photo-code-scope.mjs';
import {JAPAN_PAGINATION_CODE_PATHS} from './japan-pagination-code-scope.mjs';
import {createHash} from 'node:crypto';
import {japanCrossoverAcceptancePassed} from './japan-crossover-proof.mjs';

/** Exact Japan-only delta from accepted a5ca to the reviewed source plan.
 * The source plan separately pins the complete SHA, tree and binary diff hash.
 * Every retained pagination file remains mandatory; unrelated paths cannot be
 * authorized through this scope.
 */
export const JAPAN_STABILITY_CODE_SCOPE = 'catalog-japan-stability-v1';
export const JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY = 'japan-source-bounded-incremental-v1';
export const JAPAN_STABILITY_RETAINED_RUNTIME = 'a5ca426eec2663eb17c2df69fe2bfed46e2b8740';
export const JAPAN_STABILITY_CODE_PATHS = Object.freeze([
  'apps/web/app/api/catalog/brand-counts/route.ts',
  'apps/web/app/api/catalog/recommendations/data.ts',
  'apps/web/app/api/catalog/source-models/route.ts',
  'apps/web/components/catalog/AjesCatalog.tsx',
  'apps/web/components/catalog/CatalogBrandMultiSelect.tsx',
  'apps/web/components/catalog/CatalogFilters.tsx',
  'apps/web/components/catalog/CatalogLoadMore.tsx',
  'apps/web/components/catalog/RelatedOffersView.tsx',
  'apps/web/components/catalog/VehicleModelSearch.tsx',
  'apps/web/components/catalog/catalog-load-more-action.tsx',
  'apps/web/lib/catalog/ajes-catalog.ts',
  'apps/web/lib/catalog/ajes-client.ts',
  'apps/web/lib/catalog/ajes-error-response.ts',
  'apps/web/lib/catalog/ajes-filtered-page.ts',
  'apps/web/lib/catalog/ajes-model-resolution.ts',
  'apps/web/lib/catalog/ajes-query-cache.ts',
  'apps/web/lib/catalog/ajes-query.ts',
  'apps/web/lib/catalog/ajes-read-receipt.ts',
  'apps/web/lib/catalog/ajes-request-diagnostic.ts',
  'apps/web/lib/catalog/ajes-runtime.ts',
  'apps/web/lib/catalog/ajes-ssr-read-evidence.ts',
  'apps/web/lib/catalog/inventory-admission.ts',
  'apps/web/lib/catalog/japan-vehicle-policy.ts',
  'apps/web/lib/catalog/model-suggestion-loader.ts',
  'apps/web/lib/catalog/related-card-visibility.ts',
  'tests/ajes-catalog-progressive.test.ts',
  'tests/ajes-count-progressive.test.ts',
  'tests/ajes-detail-queue-recovery.test.ts',
  'tests/ajes-empty-page-validation.test.ts',
  'tests/ajes-filtered-page.test.ts',
  'tests/ajes-japan-feed.test.ts',
  'tests/ajes-japan-only.test.ts',
  'tests/ajes-model-loader.test.ts',
  'tests/ajes-model-recovery.test.ts',
  'tests/ajes-prepared-admission.test.ts',
  'tests/ajes-query-stability.test.ts',
  'tests/ajes-queue-fallback.test.ts',
  'tests/ajes-read-receipt.test.ts',
  'tests/ajes-ssr-read-evidence.test.ts',
  'tests/browser/ajes-pagination-fixture.tsx',
  'tests/browser/ajes-pagination.mjs',
  'tests/browser/japan-filter-directory.mjs',
  'tests/browser/model-suggestions.mjs',
  'tests/japan-drive-sql-budget.test.ts',
  'tests/japan-model-directory-metadata.test.ts',
  'tests/japan-recommendations.test.ts',
  'tests/japan-source-power.test.ts',
  'tests/japan-vehicle-policy.test.ts',
  'tests/related-offer-selection.test.ts',
]);

/** The UI correction preserves Japan source names and the power provenance
 * shown with a saved calculation preview. Preserve the original exact 49-file
 * profile for its existing receipts; the successor adds three reviewed views. */
export const JAPAN_STABILITY_UI_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_CODE_PATHS,
  'apps/web/components/catalog/BrandLogoRail.tsx',
  'apps/web/components/catalog/CatalogCard.tsx',
  'apps/web/components/catalog/CatalogContent.tsx',
].sort());
/** The ordered power walk supplies one immutable evidence snapshot to the
 * ordinary Japan reader; no protected editor or calculation source changes. */
export const JAPAN_STABILITY_POWER_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_UI_CODE_PATHS,
  'apps/web/lib/catalog/ajes-public.ts',
].sort());
/** The final visible-directory repair also removes the long summary from
 * Japan's general-catalog and home rails. Both views are an exact successor,
 * with the stronger live directory and fallback-fixture proofs mandatory. */
export const JAPAN_STABILITY_RAILS_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_POWER_CODE_PATHS,
  'apps/web/components/catalog/AjesRail.tsx',
  'apps/web/components/home/HomeJapanFilteredRail.tsx',
  'tests/japan-rail-visibility.test.ts',
].sort());
/** The owner-directed independent release keeps timing as observations and
 * removes the retained home's dependency on the obsolete aggregate reader.
 * This policy is authorized only for reviewed successors, never old receipts. */
export const JAPAN_OBSERVED_TIMING_POLICY = 'japan-functional-observed-timing-v1';
export const JAPAN_STABILITY_HOME_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_RAILS_CODE_PATHS,
  'apps/web/lib/catalog/storage.ts',
  'tests/catalog-next-home-isolation.test.ts',
].sort());
/** Metadata recovery also updates the existing TTL regression's positive
 * source fixture. Preserve the exact 58-file profile and its receipts. */
export const JAPAN_STABILITY_METADATA_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_HOME_CODE_PATHS,
  'tests/ajes-ready-metadata.test.ts',
].sort());
/** Price sorting and truthful loaded counts start from the accepted B9 image.
 * Its earlier 59-file delta remains immutable historical evidence. */
export const JAPAN_STABILITY_PRICE_SORT_RETAINED_RUNTIME = 'b9e9122b75f4e588088d0241476b18df7f047d96';
export const JAPAN_STABILITY_PRICE_SORT_CODE_PATHS = Object.freeze([
  'apps/web/components/catalog/AjesCatalog.tsx',
  'apps/web/components/catalog/CatalogLoadMore.tsx',
  'apps/web/components/catalog/CatalogSelectionContext.tsx',
  'apps/web/components/catalog/JapanCatalogCount.tsx',
  'apps/web/lib/catalog/ajes-catalog.ts',
  'apps/web/lib/catalog/ajes-count-display.ts',
  'tests/ajes-catalog-progressive.test.ts',
  'tests/ajes-count-display.test.ts',
  'tests/ajes-ssr-read-evidence.test.ts',
  'tests/browser/ajes-pagination.mjs',
  'tests/japan-source-power.test.ts',
]);
/** Exact admitted counts and complete model selections are a separate
 * successor. The accepted loaded-count release remains the rollback image. */
export const JAPAN_STABILITY_EXACT_COUNT_RETAINED_RUNTIME = '20fd18d12b3f5c7aabef860e1b53da0d505dfd64';
export const JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS = Object.freeze([
  'apps/web/components/catalog/AjesCatalog.tsx',
  'apps/web/components/catalog/AjesRail.tsx',
  'apps/web/components/catalog/CatalogFilters.tsx',
  'apps/web/components/catalog/CatalogLoadMore.tsx',
  'apps/web/components/catalog/CatalogSelectionContext.tsx',
  'apps/web/components/catalog/JapanCatalogCount.tsx',
  'apps/web/components/catalog/VehicleModelSearch.tsx',
  'apps/web/components/catalog/catalog-load-more-action.tsx',
  'apps/web/components/home/HomeJapanFilteredRail.tsx',
  'apps/web/lib/catalog/ajes-admission.ts',
  'apps/web/lib/catalog/ajes-catalog.ts',
  'apps/web/lib/catalog/ajes-census-protocol.ts',
  'apps/web/lib/catalog/ajes-census.ts',
  'apps/web/lib/catalog/ajes-client.ts',
  'apps/web/lib/catalog/ajes-count-display.ts',
  'apps/web/lib/catalog/ajes-count-pricing-context.ts',
  'apps/web/lib/catalog/ajes-filtered-page.ts',
  'apps/web/lib/catalog/ajes-make-resolution.ts',
  'apps/web/lib/catalog/ajes-model-resolution.ts',
  'apps/web/lib/catalog/ajes-public.ts',
  'apps/web/lib/catalog/ajes-query-cache.ts',
  'apps/web/lib/catalog/ajes-query.ts',
  'apps/web/lib/catalog/ajes-read-receipt.ts',
  'apps/web/lib/catalog/ajes-request-diagnostic.ts',
  'apps/web/lib/catalog/ajes-saved-search.ts',
  'tests/ajes-catalog-progressive.test.ts',
  'tests/ajes-census.test.ts',
  'tests/ajes-count-display.test.ts',
  'tests/ajes-count-pricing-context.test.ts',
  'tests/ajes-count-progressive.test.ts',
  'tests/ajes-filtered-page.test.ts',
  'tests/ajes-japan-feed.test.ts',
  'tests/ajes-japan-only.test.ts',
  'tests/ajes-model-recovery.test.ts',
  'tests/ajes-query-stability.test.ts',
  'tests/ajes-rail-late-count.test.ts',
  'tests/ajes-ssr-read-evidence.test.ts',
  'tests/browser/ajes-pagination.mjs',
  'tests/browser/japan-filter-directory.mjs',
  'tests/catalog-japan-filter-rail.test.ts',
  'tests/catalog-page-request.test.ts',
  'tests/home-japan-preview.test.ts',
  'tests/japan-drive-saved-search.test.ts',
  'tests/japan-model-directory-metadata.test.ts',
  'tests/japan-rail-visibility.test.ts',
  'tests/japan-source-power.test.ts',
]);
/** A distinct successor reports the provider's scalar candidate count without
 * relabeling it as a complete admitted census. Its accepted 7f image is retained. */
export const JAPAN_SOURCE_COUNT_POLICY = 'japan-source-count-v1';
export const JAPAN_STABILITY_SOURCE_COUNT_RETAINED_RUNTIME = '7f7a316905cd8109352431ed4722108b3449c3ec';
export const JAPAN_STABILITY_SOURCE_COUNT_RETAINED_IMAGE = 'sha256:59b6be6c59c0895b42cf6766fcba0150d862d3dfc7e09ce2e51f6e17ea7177c0';
export const JAPAN_STABILITY_SOURCE_COUNT_CODE_PATHS = Object.freeze([
  'apps/web/app/(public)/api/catalog/search/route.ts',
  'apps/web/components/catalog/CatalogFilters.tsx',
  'apps/web/components/catalog/CatalogSelectionContext.tsx',
  'apps/web/components/catalog/JapanCatalogCount.tsx',
  'apps/web/lib/catalog/ajes-catalog.ts',
  'apps/web/lib/catalog/ajes-count-display.ts',
  'apps/web/lib/catalog/ajes-filtered-page.ts',
  'apps/web/lib/catalog/ajes-source-count.ts',
  'tests/ajes-catalog-count-continuation.test.ts',
  'tests/ajes-catalog-progressive.test.ts',
  'tests/ajes-count-display.test.ts',
  'tests/ajes-count-progressive.test.ts',
  'tests/ajes-filtered-page.test.ts',
  'tests/ajes-model-recovery.test.ts',
  'tests/ajes-source-count-display.test.ts',
  'tests/ajes-source-count.test.ts',
  'tests/japan-rail-visibility.test.ts',
  'tests/japan-source-power.test.ts',
]);
/** Keep the accepted source-count profile above intact. This smaller successor
 * stabilizes literal model membership and requires its own filtered journey. */
export const JAPAN_STABILITY_MODEL_CURSOR_RETAINED_RUNTIME = '66537bb7470645acf995ab8a792a4fadb98ad1e4';
export const JAPAN_STABILITY_MODEL_CURSOR_RETAINED_IMAGE = 'sha256:1086ca08d15c553e436796ab9d79df6538a62d4e8f163e81c76f64d22241a9b7';
export const JAPAN_STABILITY_MODEL_CURSOR_CODE_PATHS = Object.freeze([
  'apps/web/lib/catalog/ajes-model-resolution.ts',
  'tests/ajes-count-display.test.ts',
  'tests/ajes-model-cursor-continuity.test.ts',
  'tests/ajes-model-recovery.test.ts',
  'tests/japan-model-directory-metadata.test.ts',
]);
/** The next exact delta restores source order and independent visible counts.
 * Its predecessor is the accepted cursor repair; historical profiles stay exact. */
export const JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME = '5b1e513dc9af3735e3b757c6fe7da763aa92837e';
export const JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_IMAGE = 'sha256:164288e7d6f3836982d440e255727a7bcfa566b2c98acd54f31e0e0f724540d6';
export const JAPAN_STABILITY_SOURCE_PRICE_ORDER_CODE_PATHS = Object.freeze([
  'apps/web/components/catalog/AjesCatalog.tsx',
  'apps/web/components/catalog/AjesRail.tsx',
  'apps/web/components/catalog/CatalogCard.tsx',
  'apps/web/components/catalog/CatalogLoadMore.tsx',
  'apps/web/components/catalog/CatalogSortSelect.tsx',
  'apps/web/components/catalog/JapanCatalogCount.tsx',
  'apps/web/components/catalog/japan-count-request.ts',
  'apps/web/components/home/HomeJapanFilteredRail.tsx',
  'apps/web/lib/catalog/ajes-catalog.ts',
  'apps/web/lib/catalog/ajes-count-display.ts',
  'apps/web/lib/catalog/catalog-sort.ts',
  'tests/ajes-catalog-count-continuation.test.ts',
  'tests/ajes-catalog-progressive.test.ts',
  'tests/ajes-count-display.test.ts',
  'tests/ajes-model-cursor-continuity.test.ts',
  'tests/ajes-model-recovery.test.ts',
  'tests/ajes-query-stability.test.ts',
  'tests/ajes-source-count-display.test.ts',
  'tests/browser/ajes-pagination-fixture.tsx',
  'tests/home-japan-preview.test.ts',
  'tests/japan-auction-sort-label.test.ts',
  'tests/japan-count-lifecycle.test.ts',
  'tests/japan-rail-visibility.test.ts',
  'tests/japan-source-power.test.ts',
]);
/** The K-only source candidate query is an exact successor of the failed f83
 * attempt. Preserve that 24-file receipt profile; both retain accepted 5b1 and
 * require the same complete source-order, count, model and continuation proof. */
export const JAPAN_STABILITY_SOURCE_PRICE_CANDIDATE_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_SOURCE_PRICE_ORDER_CODE_PATHS,
  'apps/web/lib/catalog/ajes-query.ts',
  'apps/web/lib/catalog/japan-known-power-query.ts',
  'tests/japan-known-power-query.test.ts',
  'tests/helpers/ajes-mysql-oracle.ts',
].sort());
/** Separate successor for bounded source selection and the reported crossover
 * route. Historical source-order receipts retain their exact 24-file profile. */
export const JAPAN_STABILITY_SOURCE_SELECTION_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_SOURCE_PRICE_ORDER_CODE_PATHS,
  'apps/web/lib/catalog/ajes-client.ts',
  'apps/web/lib/catalog/ajes-filtered-page.ts',
  'apps/web/lib/catalog/ajes-offer.ts',
  'apps/web/lib/catalog/ajes-query.ts',
  'apps/web/lib/catalog/ajes-source-selection.ts',
  'apps/web/lib/catalog/japan-body-selection.ts',
  'apps/web/lib/catalog/japan-source-body.ts',
  'apps/web/lib/catalog/japan-source-selection-sql.ts',
  'apps/web/lib/catalog/japan-source-selection.ts',
  'tests/ajes-count-progressive.test.ts',
  'tests/ajes-japan-only.test.ts',
  'tests/ajes-saved-source-fields.test.ts',
  'tests/ajes-source-selection-page.test.ts',
  'tests/ajes-source-selection.test.ts',
  'tests/japan-body-selection.test.ts',
  'tests/japan-source-body.test.ts',
  'tests/japan-source-selection.test.ts',
].sort());
/** Preserve the original selection receipt. This successor repairs candidate
 * completeness and records bounded non-success HTTP response marker facts. */
export const JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_SOURCE_SELECTION_CODE_PATHS,
  'apps/web/lib/catalog/ajes-request-diagnostic.ts',
  'tests/ajes-http-failure-diagnostic.test.ts',
  'tests/japan-source-selection-completeness.test.ts',
].sort());
/** Record the actual catalog failure boundary without changing the retained
 * selection, pricing, source limits or any live acceptance requirement. */
export const JAPAN_STABILITY_CATALOG_FAILURE_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_PATHS,
  'apps/web/lib/catalog/ajes-error-response.ts',
  'apps/web/lib/catalog/ajes-public.ts',
  'apps/web/lib/catalog/ajes-read-receipt.ts',
  'tests/ajes-read-receipt.test.ts',
].sort());
/** Observe a failed ordinary request without changing its outcome. Keep the
 * preceding 44-path profile immutable; the successor adds only the public
 * error boundary, its caller, enrichment observation and regression proof. */
export const JAPAN_STABILITY_PIPELINE_FAILURE_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_PATHS,
  'apps/web/app/(public)/api/catalog/search/route.ts',
  'apps/web/lib/catalog/ajes-error-response.ts',
  'apps/web/lib/catalog/ajes-public.ts',
  'tests/ajes-catalog-failure-diagnostic.test.ts',
  'tests/catalog-market-page-boundary.test.ts',
].sort());
/** Preserve the preceding pipeline profile. This exact successor carries the
 * already inspected HTTP classification on the current read receipt and keeps
 * the same receipt usable in the bounded SSR annotation. */
export const JAPAN_STABILITY_HTTP_FAILURE_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_PIPELINE_FAILURE_CODE_PATHS,
  'apps/web/lib/catalog/ajes-read-receipt.ts',
  'apps/web/lib/catalog/ajes-ssr-read-evidence.ts',
  'tests/ajes-ssr-read-evidence.test.ts',
].sort());
/** Scope the existing storage retry budget to AJ read prerequisites and retain
 * every path and acceptance gate of the preceding HTTP receipt profile. */
export const JAPAN_STABILITY_STORAGE_READ_RETRY_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_HTTP_FAILURE_CODE_PATHS,
  'apps/web/lib/catalog/ajes-runtime.ts',
  'apps/web/lib/data.ts',
  'tests/ajes-storage-read-retry.test.ts',
].sort());
/** Keep the HTTP-evidence profile intact. Its exact successor changes the
 * existing AJ client and adds only the mandatory critical-read recovery test. */
export const JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_HTTP_FAILURE_CODE_PATHS,
  'tests/ajes-critical-read-recovery.test.ts',
].sort());
/** Restore literal Japan source selection and the global model picker through
 * an exact successor. Keep the critical-read profile and all its gates intact. */
export const JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_PATHS,
  'apps/web/lib/catalog/market-selection.ts',
  'tests/ajes-filtered-page.test.ts',
  'tests/ajes-model-loader.test.ts',
  'tests/japan-literal-source-selection.test.ts',
  'tests/model-directory-markets.test.ts',
].sort());
/** Keep the literal-source profile immutable. The body-evidence successor adds
 * its Japan helper, admission/read accessor bindings and native regression. */
export const JAPAN_STABILITY_BODY_EVIDENCE_CODE_PATHS = Object.freeze([
  ...JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_PATHS,
  'apps/web/lib/catalog/ajes-admission.ts',
  'apps/web/lib/catalog/japan-body-evidence.ts',
  'apps/web/lib/catalog/pickup-body.ts',
  'tests/japan-body-evidence.test.ts',
].sort());
/** Exact catalog UI delta from accepted R6. Count copy is separately versioned;
 * inherited R6 source, ordering, body and pricing guards remain mandatory. */
export const JAPAN_STABILITY_CATALOG_UI_RETAINED_RUNTIME = 'f26793ce858e5dc3e94fa706e3bca632ba2f893f';
export const JAPAN_STABILITY_CATALOG_UI_RETAINED_IMAGE = 'sha256:8dcccb5452aa266a2208e6c2494d8d8a347bec096fb2a7eb778738094379c73c';
export const JAPAN_STABILITY_CATALOG_UI_CODE_PATHS = Object.freeze([
  'apps/web/components/catalog/AjesCatalog.tsx',
  'apps/web/components/catalog/BrandLogoRail.tsx',
  'apps/web/components/catalog/CatalogBrandMultiSelect.tsx',
  'apps/web/components/catalog/CatalogContent.tsx',
  'apps/web/components/catalog/CatalogCountLabel.tsx',
  'apps/web/components/catalog/CatalogFilters.tsx',
  'apps/web/components/catalog/VehicleModelSearch.tsx',
  'apps/web/components/catalog/catalog-sidebar.css',
  'apps/web/lib/catalog/ajes-count-display.ts',
  'apps/web/lib/catalog/ajes-error-response.ts',
  'apps/web/lib/catalog/brand-navigation.ts',
  'apps/web/lib/catalog/brands.ts',
  'apps/web/lib/catalog/catalog-routes.ts',
  'tests/ajes-catalog-failure-diagnostic.test.ts',
  'tests/ajes-catalog-progressive.test.ts',
  'tests/ajes-count-display.test.ts',
  'tests/ajes-source-count-display.test.ts',
  'tests/browser/catalog-short-results-layout-fixture.tsx',
  'tests/browser/catalog-short-results-layout.mjs',
  'tests/browser/japan-filter-directory.mjs',
  'tests/catalog-brand-navigation.test.ts',
  'tests/catalog-japan-filter-rail.test.ts',
  'tests/catalog-reference-routes.test.ts',
  'tests/japan-model-directory-metadata.test.ts',
].sort());
/** The UI correction plus the admitted AJ pricing orchestration. The shared
 * pricing module has one separately checked export-only suffix; no formula,
 * prior function body, source selection or identity guard is exempted. */
export const JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS = Object.freeze([...new Set([
  ...JAPAN_STABILITY_CATALOG_UI_CODE_PATHS,
  'apps/web/lib/catalog/ajes-admitted-pricing.ts',
  'apps/web/lib/catalog/ajes-catalog.ts',
  'apps/web/lib/catalog/ajes-count-pricing-context.ts',
  'apps/web/lib/catalog/live-business-pricing.ts',
  'tests/ajes-admitted-pricing.test.ts',
  'tests/ajes-catalog-count-continuation.test.ts',
  'tests/ajes-catalog-failure-diagnostic.test.ts',
  'tests/ajes-count-pricing-context.test.ts',
  'tests/ajes-count-progressive.test.ts',
  'tests/ajes-japan-only.test.ts',
  'tests/ajes-model-cursor-continuity.test.ts',
  'tests/ajes-model-recovery.test.ts',
  'tests/japan-source-power.test.ts',
  'tests/browser/ajes-pagination.mjs',
])].sort());
const sourcePriceOrderProfiles = Object.freeze([
  JAPAN_STABILITY_SOURCE_PRICE_ORDER_CODE_PATHS, JAPAN_STABILITY_SOURCE_PRICE_CANDIDATE_CODE_PATHS,
  JAPAN_STABILITY_SOURCE_SELECTION_CODE_PATHS, JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_PATHS,
  JAPAN_STABILITY_CATALOG_FAILURE_CODE_PATHS, JAPAN_STABILITY_PIPELINE_FAILURE_CODE_PATHS,
  JAPAN_STABILITY_HTTP_FAILURE_CODE_PATHS, JAPAN_STABILITY_STORAGE_READ_RETRY_CODE_PATHS, JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_PATHS,
  JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_PATHS, JAPAN_STABILITY_BODY_EVIDENCE_CODE_PATHS,
  JAPAN_STABILITY_CATALOG_UI_CODE_PATHS, JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS, PRIVACY_UI_CODE_PATHS, JAPAN_UI_PHOTO_CODE_PATHS, COOKIE_NOTICE_CODE_PATHS, NUMERIC_COUNT_UI_CODE_PATHS, STRICT_NUMERIC_COUNT_UI_CODE_PATHS, JAPAN_SANCTIONS_UI_CODE_PATHS, SELECTION_CITY_SHARING_CODE_PATHS, JAPAN_MINI_RELATED_COUNT_CODE_PATHS, SELECTION_SOCIAL_PREVIEW_CODE_PATHS, SELECTION_SHARING_COMPATIBILITY_CODE_PATHS, SHARING_RESTORATION_CODE_PATHS, SELECTION_USABILITY_CODE_PATHS, SELECTION_ENTRY_CODE_PATHS, JAPAN_CHASSIS_RELIABILITY_CODE_PATHS, JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS, JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS, JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS, CATALOG_FILTER_CONTROLS_UI_CODE_PATHS]);
const reviewedProfiles = Object.freeze([JAPAN_STABILITY_CODE_PATHS, JAPAN_STABILITY_UI_CODE_PATHS,
  JAPAN_STABILITY_POWER_CODE_PATHS, JAPAN_STABILITY_RAILS_CODE_PATHS, JAPAN_STABILITY_HOME_CODE_PATHS,
  JAPAN_STABILITY_METADATA_CODE_PATHS, JAPAN_STABILITY_PRICE_SORT_CODE_PATHS, JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS,
  JAPAN_STABILITY_SOURCE_COUNT_CODE_PATHS, JAPAN_STABILITY_MODEL_CURSOR_CODE_PATHS, ...sourcePriceOrderProfiles]);

export function japanStabilityCodePaths(plan) {
  if (japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)) return japanLifecycleFor(plan?.runtimeSha).JAPAN_NATIONAL_CODE_PATHS;
  if (successorNational.isJapanNationalProfile(plan)) return successorNational.JAPAN_NATIONAL_CODE_PATHS;
  const files = plan?.runtimeFiles;
  if (!Array.isArray(files) || new Set(files).size !== files.length) return null;
  return reviewedProfiles.find(paths => paths.length > 0 && files.length === paths.length && paths.every(name => files.includes(name))) ?? null;
}

export function isExactJapanStabilityScope(plan) {
  if (japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)) return true;
  if (successorNational.isJapanNationalProfile(plan)) return true;
  const paths = japanStabilityCodePaths(plan);
  return JAPAN_STABILITY_CODE_PATHS.length > 0
    && JAPAN_PAGINATION_CODE_PATHS.every(name => JAPAN_STABILITY_CODE_PATHS.includes(name))
    && plan?.codeScope === JAPAN_STABILITY_CODE_SCOPE
    && plan.retainedRuntime === (paths === CATALOG_FILTER_CONTROLS_UI_CODE_PATHS ? CATALOG_FILTER_CONTROLS_UI_RETAINED_RUNTIME
      : paths === JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS ? JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME
      : paths === JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS ? JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_RUNTIME
      : paths === JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS ? JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_RUNTIME
      : paths === JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS ? JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED_RUNTIME
      : paths === JAPAN_CHASSIS_RELIABILITY_CODE_PATHS ? JAPAN_CHASSIS_RELIABILITY_RETAINED_RUNTIME
      : paths === SELECTION_ENTRY_CODE_PATHS ? SELECTION_ENTRY_RETAINED_RUNTIME
      : paths === SELECTION_USABILITY_CODE_PATHS ? SELECTION_USABILITY_RETAINED_RUNTIME
      : paths === SHARING_RESTORATION_CODE_PATHS ? SHARING_RESTORATION_RETAINED_RUNTIME
      : paths === SELECTION_SHARING_COMPATIBILITY_CODE_PATHS ? SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME
      : paths === SELECTION_SOCIAL_PREVIEW_CODE_PATHS ? SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME
      : paths === JAPAN_MINI_RELATED_COUNT_CODE_PATHS ? JAPAN_MINI_RELATED_COUNT_RETAINED_RUNTIME
      : paths === SELECTION_CITY_SHARING_CODE_PATHS ? SELECTION_CITY_SHARING_RETAINED_RUNTIME
      : paths === JAPAN_SANCTIONS_UI_CODE_PATHS ? JAPAN_SANCTIONS_UI_RETAINED_RUNTIME
      : paths === STRICT_NUMERIC_COUNT_UI_CODE_PATHS ? STRICT_NUMERIC_COUNT_UI_RETAINED_RUNTIME
      : paths === NUMERIC_COUNT_UI_CODE_PATHS ? NUMERIC_COUNT_UI_RETAINED_RUNTIME
      : paths === COOKIE_NOTICE_CODE_PATHS ? COOKIE_NOTICE_RETAINED_RUNTIME
      : paths === JAPAN_UI_PHOTO_CODE_PATHS ? JAPAN_UI_PHOTO_RETAINED_RUNTIME
      : paths === PRIVACY_UI_CODE_PATHS ? PRIVACY_UI_RETAINED_RUNTIME
      : [JAPAN_STABILITY_CATALOG_UI_CODE_PATHS, JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS].includes(paths)
      ? JAPAN_STABILITY_CATALOG_UI_RETAINED_RUNTIME : sourcePriceOrderProfiles.includes(paths)
      ? JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME : paths === JAPAN_STABILITY_MODEL_CURSOR_CODE_PATHS
      ? JAPAN_STABILITY_MODEL_CURSOR_RETAINED_RUNTIME : paths === JAPAN_STABILITY_SOURCE_COUNT_CODE_PATHS
      ? JAPAN_STABILITY_SOURCE_COUNT_RETAINED_RUNTIME : paths === JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS
      ? JAPAN_STABILITY_EXACT_COUNT_RETAINED_RUNTIME : paths === JAPAN_STABILITY_PRICE_SORT_CODE_PATHS
        ? JAPAN_STABILITY_PRICE_SORT_RETAINED_RUNTIME : JAPAN_STABILITY_RETAINED_RUNTIME)
    && paths !== null
    && (paths !== COOKIE_NOTICE_CODE_PATHS || isCookieNoticeProfile(plan))
    && (paths !== NUMERIC_COUNT_UI_CODE_PATHS || isNumericCountUiProfile(plan))
    && (paths !== STRICT_NUMERIC_COUNT_UI_CODE_PATHS || isStrictNumericCountUiProfile(plan))
    && (paths !== JAPAN_SANCTIONS_UI_CODE_PATHS || isJapanSanctionsUiProfile(plan))
    && (paths !== SELECTION_CITY_SHARING_CODE_PATHS || isSelectionCitySharingProfile(plan))
    && (paths !== JAPAN_MINI_RELATED_COUNT_CODE_PATHS || isJapanMiniRelatedCountProfile(plan))
    && (paths !== SELECTION_SOCIAL_PREVIEW_CODE_PATHS || isSelectionSocialPreviewProfile(plan))
    && (paths !== SELECTION_SHARING_COMPATIBILITY_CODE_PATHS || isSelectionSharingCompatibilityProfile(plan))
    && (paths !== SHARING_RESTORATION_CODE_PATHS || isSharingRestorationProfile(plan))
    && (paths !== SELECTION_USABILITY_CODE_PATHS || isSelectionUsabilityProfile(plan))
    && (paths !== SELECTION_ENTRY_CODE_PATHS || isSelectionEntryProfile(plan))
    && (paths !== JAPAN_CHASSIS_RELIABILITY_CODE_PATHS || isJapanChassisReliabilityProfile(plan))
    && (paths !== JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS || isJapanChassisSourceRecoveryProfile(plan))
    && (paths !== JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS || isJapanChassisFixtureCompatibilityProfile(plan))
    && (paths !== JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS || isJapanChassisPublicDtoProfile(plan))
    && (paths !== JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS || isJapanDetailFilterStabilityProfile(plan))
    && (paths !== CATALOG_FILTER_CONTROLS_UI_CODE_PATHS || isCatalogFilterControlsUiProfile(plan))
    && ([JAPAN_STABILITY_HOME_CODE_PATHS, JAPAN_STABILITY_METADATA_CODE_PATHS, JAPAN_STABILITY_PRICE_SORT_CODE_PATHS,
      JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS, JAPAN_STABILITY_SOURCE_COUNT_CODE_PATHS, JAPAN_STABILITY_MODEL_CURSOR_CODE_PATHS,
      ...sourcePriceOrderProfiles].includes(paths)
      ? plan.acceptancePolicy === JAPAN_OBSERVED_TIMING_POLICY
      : plan.acceptancePolicy === undefined)
    && ([JAPAN_STABILITY_SOURCE_COUNT_CODE_PATHS, JAPAN_STABILITY_MODEL_CURSOR_CODE_PATHS, ...sourcePriceOrderProfiles].includes(paths) ? plan.countAcceptance === JAPAN_SOURCE_COUNT_POLICY
      : plan.countAcceptance === undefined || (paths === JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS
        && plan.countAcceptance === JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY));
}

export function japanObservedTimingRequired(plan) {
  if (japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)) return true;
  if (successorNational.isJapanNationalProfile(plan)) return true;
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_observed_timing_scope');
  return [JAPAN_STABILITY_HOME_CODE_PATHS, JAPAN_STABILITY_METADATA_CODE_PATHS,
    JAPAN_STABILITY_PRICE_SORT_CODE_PATHS, JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS,
    JAPAN_STABILITY_SOURCE_COUNT_CODE_PATHS, JAPAN_STABILITY_MODEL_CURSOR_CODE_PATHS,
    ...sourcePriceOrderProfiles].includes(japanStabilityCodePaths(plan));
}

export function japanPowerOrderRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_power_order_scope');
  return [JAPAN_STABILITY_POWER_CODE_PATHS, JAPAN_STABILITY_RAILS_CODE_PATHS,
    JAPAN_STABILITY_HOME_CODE_PATHS, JAPAN_STABILITY_METADATA_CODE_PATHS,
    JAPAN_STABILITY_PRICE_SORT_CODE_PATHS, JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS,
    JAPAN_STABILITY_SOURCE_COUNT_CODE_PATHS, JAPAN_STABILITY_MODEL_CURSOR_CODE_PATHS,
    ...sourcePriceOrderProfiles].includes(japanStabilityCodePaths(plan));
}

export function japanBrandDirectoryRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_brand_directory_scope');
  return [JAPAN_STABILITY_RAILS_CODE_PATHS, JAPAN_STABILITY_HOME_CODE_PATHS,
    JAPAN_STABILITY_METADATA_CODE_PATHS, JAPAN_STABILITY_PRICE_SORT_CODE_PATHS, JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS,
    JAPAN_STABILITY_SOURCE_COUNT_CODE_PATHS, JAPAN_STABILITY_MODEL_CURSOR_CODE_PATHS,
    ...sourcePriceOrderProfiles].includes(japanStabilityCodePaths(plan));
}

export function japanPriceSortRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_price_sort_scope');
  return [JAPAN_STABILITY_PRICE_SORT_CODE_PATHS, JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS,
    JAPAN_STABILITY_SOURCE_COUNT_CODE_PATHS, JAPAN_STABILITY_MODEL_CURSOR_CODE_PATHS,
    ...sourcePriceOrderProfiles].includes(japanStabilityCodePaths(plan));
}

export function japanExactCountRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_exact_count_scope');
  return japanStabilityCodePaths(plan) === JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS
    && plan.countAcceptance === undefined;
}

/** This separately named profile accepts the reviewed source/model corrections
 * with live directory coverage. It does not assert a positive admitted census;
 * a plan without the marker retains the original strict exact-count contract. */
export function japanSourceBoundedIncrementalRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_count_acceptance_scope');
  return plan.countAcceptance === JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY;
}

export function japanLiteralFamilyRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_literal_family_scope');
  return [JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS, JAPAN_STABILITY_SOURCE_COUNT_CODE_PATHS,
    JAPAN_STABILITY_MODEL_CURSOR_CODE_PATHS, ...sourcePriceOrderProfiles].includes(japanStabilityCodePaths(plan));
}

export function japanSourceBoundedAcceptancePassed(report) {
  return report?.countAcceptance === JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY && japanModelCoverageAcceptancePassed(report);
}

export function japanSourceCountRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_source_count_scope');
  return [JAPAN_STABILITY_SOURCE_COUNT_CODE_PATHS, JAPAN_STABILITY_MODEL_CURSOR_CODE_PATHS,
    ...sourcePriceOrderProfiles].includes(japanStabilityCodePaths(plan));
}

export function japanA4Power160ContinuationRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_a4_power160_continuation_scope');
  return [JAPAN_STABILITY_MODEL_CURSOR_CODE_PATHS, ...sourcePriceOrderProfiles].includes(japanStabilityCodePaths(plan));
}

export function japanSourcePriceOrderRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_source_price_order_scope');
  return sourcePriceOrderProfiles.includes(japanStabilityCodePaths(plan));
}

/** Only this exact transition changes the visible count copy; its source,
 * freshness, precision and continuation evidence remain mandatory. */
export function japanNumericCountRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_numeric_count_scope');
  return [JAPAN_STABILITY_CATALOG_UI_CODE_PATHS, JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS, PRIVACY_UI_CODE_PATHS, JAPAN_UI_PHOTO_CODE_PATHS, COOKIE_NOTICE_CODE_PATHS, NUMERIC_COUNT_UI_CODE_PATHS, STRICT_NUMERIC_COUNT_UI_CODE_PATHS, JAPAN_SANCTIONS_UI_CODE_PATHS, SELECTION_CITY_SHARING_CODE_PATHS, JAPAN_MINI_RELATED_COUNT_CODE_PATHS, SELECTION_SOCIAL_PREVIEW_CODE_PATHS, SELECTION_SHARING_COMPATIBILITY_CODE_PATHS, SHARING_RESTORATION_CODE_PATHS, SELECTION_USABILITY_CODE_PATHS, SELECTION_ENTRY_CODE_PATHS, JAPAN_CHASSIS_RELIABILITY_CODE_PATHS, JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS, JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS, JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS, CATALOG_FILTER_CONTROLS_UI_CODE_PATHS].includes(japanStabilityCodePaths(plan));
}

/** Visible unknown counts may be empty only in the explicitly reviewed successor. */
export function japanNumericLabelOnlyRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_numeric_label_only_scope');
  return isStrictNumericCountUiProfile(plan) || isJapanSanctionsUiProfile(plan) || isSelectionCitySharingProfile(plan) || isJapanMiniRelatedCountProfile(plan) || isSelectionSocialPreviewProfile(plan) || isSelectionSharingCompatibilityProfile(plan) || isSharingRestorationProfile(plan) || isSelectionUsabilityProfile(plan) || isSelectionEntryProfile(plan) || isJapanChassisReliabilityProfile(plan) || isJapanChassisSourceRecoveryProfile(plan) || isJapanChassisFixtureCompatibilityProfile(plan) || isJapanChassisPublicDtoProfile(plan) || isJapanDetailFilterStabilityProfile(plan) || isCatalogFilterControlsUiProfile(plan);
}

/** Only the independently reviewed sanctions presentation changes the detail power layout. */
export function japanSanctionsUiRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_sanctions_ui_scope');
  return isJapanSanctionsUiProfile(plan) || isSelectionCitySharingProfile(plan) || isJapanMiniRelatedCountProfile(plan) || isSelectionSocialPreviewProfile(plan) || isSelectionSharingCompatibilityProfile(plan) || isSharingRestorationProfile(plan) || isSelectionUsabilityProfile(plan) || isSelectionEntryProfile(plan) || isJapanChassisReliabilityProfile(plan) || isJapanChassisSourceRecoveryProfile(plan) || isJapanChassisFixtureCompatibilityProfile(plan) || isJapanChassisPublicDtoProfile(plan) || isJapanDetailFilterStabilityProfile(plan) || isCatalogFilterControlsUiProfile(plan);
}

export function japanAdmittedPricingRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_admitted_pricing_scope');
  return [JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS, PRIVACY_UI_CODE_PATHS, JAPAN_UI_PHOTO_CODE_PATHS, COOKIE_NOTICE_CODE_PATHS, NUMERIC_COUNT_UI_CODE_PATHS, STRICT_NUMERIC_COUNT_UI_CODE_PATHS, JAPAN_SANCTIONS_UI_CODE_PATHS, SELECTION_CITY_SHARING_CODE_PATHS, JAPAN_MINI_RELATED_COUNT_CODE_PATHS, SELECTION_SOCIAL_PREVIEW_CODE_PATHS, SELECTION_SHARING_COMPATIBILITY_CODE_PATHS, SHARING_RESTORATION_CODE_PATHS, SELECTION_USABILITY_CODE_PATHS, SELECTION_ENTRY_CODE_PATHS, JAPAN_CHASSIS_RELIABILITY_CODE_PATHS, JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS, JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS, JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS, CATALOG_FILTER_CONTROLS_UI_CODE_PATHS].includes(japanStabilityCodePaths(plan));
}

/** The visible RUB price and inert FINISH metadata are required only for the
 * exact successor; historical source-price DOM contracts remain unchanged. */
export function japanRubPriceDisplayRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_rub_price_scope');
  return isJapanUiPhotoProfile(plan) || isCookieNoticeProfile(plan) || isNumericCountUiProfile(plan) || isStrictNumericCountUiProfile(plan) || isJapanSanctionsUiProfile(plan) || isSelectionCitySharingProfile(plan) || isJapanMiniRelatedCountProfile(plan) || isSelectionSocialPreviewProfile(plan) || isSelectionSharingCompatibilityProfile(plan) || isSharingRestorationProfile(plan) || isSelectionUsabilityProfile(plan) || isSelectionEntryProfile(plan) || isJapanChassisReliabilityProfile(plan) || isJapanChassisSourceRecoveryProfile(plan) || isJapanChassisFixtureCompatibilityProfile(plan) || isJapanChassisPublicDtoProfile(plan) || isJapanDetailFilterStabilityProfile(plan) || isCatalogFilterControlsUiProfile(plan);
}

export function japanSourceSelectionRequired(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_source_selection_scope');
  return [JAPAN_STABILITY_SOURCE_SELECTION_CODE_PATHS, JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_PATHS,
    JAPAN_STABILITY_CATALOG_FAILURE_CODE_PATHS, JAPAN_STABILITY_PIPELINE_FAILURE_CODE_PATHS,
    JAPAN_STABILITY_HTTP_FAILURE_CODE_PATHS, JAPAN_STABILITY_STORAGE_READ_RETRY_CODE_PATHS, JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_PATHS,
    JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_PATHS, JAPAN_STABILITY_BODY_EVIDENCE_CODE_PATHS,
    JAPAN_STABILITY_CATALOG_UI_CODE_PATHS, JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS, PRIVACY_UI_CODE_PATHS, JAPAN_UI_PHOTO_CODE_PATHS, COOKIE_NOTICE_CODE_PATHS, NUMERIC_COUNT_UI_CODE_PATHS, STRICT_NUMERIC_COUNT_UI_CODE_PATHS, JAPAN_SANCTIONS_UI_CODE_PATHS, SELECTION_CITY_SHARING_CODE_PATHS, JAPAN_MINI_RELATED_COUNT_CODE_PATHS, SELECTION_SOCIAL_PREVIEW_CODE_PATHS, SELECTION_SHARING_COMPATIBILITY_CODE_PATHS, SHARING_RESTORATION_CODE_PATHS, SELECTION_USABILITY_CODE_PATHS, SELECTION_ENTRY_CODE_PATHS, JAPAN_CHASSIS_RELIABILITY_CODE_PATHS, JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS, JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS, JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS, CATALOG_FILTER_CONTROLS_UI_CODE_PATHS]
    .includes(japanStabilityCodePaths(plan));
}

export function japanSourceSelectionAcceptancePassed(report) {
  return japanSourcePriceOrderAcceptancePassed(report) && japanCrossoverAcceptancePassed(report);
}

/** The marker is a code-transition contract, never a daily generation policy. */
export function japanCountAcceptance(plan) {
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return undefined;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_count_acceptance_scope');
  return plan.countAcceptance;
}

function japanModelCoverageAcceptancePassed(report) {
  const proof = report?.checks?.modelCoverage;
  return report?.japanModelCoverageRequired === true && report.japanModelCoveragePassed === true
    && report.japanExactCountRequired === false && report.japanExactCountPassed === null
    && Number.isSafeInteger(proof?.sourcePairs) && proof.sourcePairs > 0
    && proof.accessiblePairs === proof.sourcePairs
    && proof.coverageContract === 'directory-and-visible-cards-v1'
    && Number.isSafeInteger(proof.cardBackedExtraPairs) && proof.cardBackedExtraPairs >= 0
    && Number.isSafeInteger(proof.visibleCardPairs) && proof.visibleCardPairs >= 1 && proof.visibleCardPairs <= 24
    && proof.cardBackedExtraPairs <= proof.visibleCardPairs
    && Number.isSafeInteger(proof.optionPairs) && proof.optionPairs === proof.sourcePairs + proof.cardBackedExtraPairs
    && proof.uiEqualsDirectory === (proof.cardBackedExtraPairs === 0) && proof.allOptionsSourceBacked === true
    && ['allSourceModelsAccessible', 'noForeignModels', 'sourceMatchesUi', 'typedFamilyNotNarrowed', 'countHonest', 'fullPage']
      .every(key => proof[key] === true)
    && ['AUDI', 'Audi'].includes(proof.make) && proof.typedBase === 'A4'
    && ['pairsSha256', 'optionPairsSha256', 'cardBackedExtraPairsSha256', 'visibleCardPairsSha256', 'cardProvenanceSha256']
      .every(key => /^[a-f0-9]{64}$/.test(proof[key] ?? ''))
    && (proof.optionPairsSha256 === proof.pairsSha256) === proof.uiEqualsDirectory
    && Number.isSafeInteger(proof.modelExpansions) && proof.modelExpansions >= 0
    && (proof.modelExpansions > 0) === (proof.optionPairs > 60)
    && proof.modelExpansions <= Math.ceil(proof.optionPairs / 60) - 1
    && Number.isSafeInteger(proof.sourceFamilyModels) && proof.sourceFamilyModels > 0
    && proof.sourceFamilyModels <= proof.sourcePairs
    && proof.directory?.status === 200 && proof.directory.stale === false
    && proof.directory.sourcePairs === proof.sourcePairs && proof.directory.pairsSha256 === proof.pairsSha256
    && proof.directory.browserMatchesApi === true
    && Number.isSafeInteger(proof.selection?.shown) && proof.selection.shown >= 1 && proof.selection.shown <= 24
    && proof.selection.observedSourceNamesOnly === true
    && proof.explicitApiReads === 3 && proof.liveExhaustiveScan === false && proof.pageErrors === 0;
}

function sourceCountCursor(value) {
  if (typeof value !== 'string' || value.length > 320) return false;
  const ordinary = /^j1\.([1-9]\d{0,6})\.(\d{1,2})\.([1-9]\d{0,6})\.([a-f0-9]{64})\.(-|[a-f0-9]{64})$/.exec(value);
  if (ordinary) return Number(ordinary[1]) <= 1_000_000 && Number(ordinary[2]) <= 23
    && Number(ordinary[3]) <= 1_000_000 && (Number(ordinary[2]) === 0) === (ordinary[5] === '-');
  const power = /^j2\.([ku])\.([1-9]\d{0,6})\.(\d{1,2})\.([1-9]\d{0,6})\.([a-f0-9]{64})\.([a-f0-9]{64})\.(-|[a-f0-9]{64})$/.exec(value);
  return Boolean(power) && Number(power[2]) <= 1_000_000 && Number(power[3]) <= 24
    && Number(power[4]) <= 1_000_000 && (Number(power[3]) === 0) === (power[7] === '-');
}

/** Candidate counts are accepted only with their own source and UI evidence.
 * Data freshness is separate from request duration; elapsed speed is not a gate. */
export function japanSourceCountAcceptancePassed(report, {auctionDatabaseLabel = false, numericCountLabel = false} = {}) {
  const proof = report?.checks?.sourceCount, summary = proof?.summary, source = summary?.sourceCountProof;
  const ui = proof?.ui, pagination = proof?.pagination;
  const checkedAt = Date.parse(report?.checkedAt), observedAt = Date.parse(summary?.observedAt);
  const integer = value => Number.isSafeInteger(value) && value >= 0;
  const hash64 = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
  const totalText = integer(summary?.total) ? String(summary.total).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : undefined;
  return typeof auctionDatabaseLabel === 'boolean' && typeof numericCountLabel === 'boolean'
    && report?.countAcceptance === JAPAN_SOURCE_COUNT_POLICY && japanModelCoverageAcceptancePassed(report)
    && report.japanSourceCountRequired === true && report.japanSourceCountPassed === true
    && proof?.contract === 'japan-source-count-browser-v1'
    && integer(summary?.total) && summary.total > 0 && summary.stale === false
    && summary.upperBound === true && summary.precision === 'source-upper-bound'
    && summary.selectionScope === 'source-candidates' && typeof summary.sourceScopeComplete === 'boolean'
    && !Object.hasOwn(summary, 'countProof') && !Object.hasOwn(summary, 'knownTotal') && !Object.hasOwn(summary, 'unknownTotal')
    && source?.version === 1 && source.kind === 'japan-source-count' && source.predicateVersion === 'japan-source-candidates-v1'
    && ['requestedQueryHash', 'sourceQueryHash', 'evidenceEpoch'].every(key => hash64(source[key]))
    && source.sourceTotal === summary.total && source.sourceObservedAt === summary.observedAt
    && source.sourceScopeComplete === summary.sourceScopeComplete && typeof source.directoryComplete === 'boolean'
    && (!source.sourceScopeComplete || source.directoryComplete)
    && Number.isFinite(checkedAt) && Number.isFinite(observedAt) && observedAt <= checkedAt
    && checkedAt - observedAt < 30 * 60_000
    && proof.queryHashVerified === true && proof.independentCount === true
    && proof.admittedTotal === null && proof.positiveAdmittedCensusClaimed === false
    && ui?.status === (source.sourceScopeComplete ? 'bounded' : 'source')
    && ui.sourceTotal === summary.total && ui.requestedQueryHash === source.requestedQueryHash
    && ui.observedAt === summary.observedAt && integer(ui.loadedCount) && ui.loadedCount >= 1 && ui.loadedCount <= 24
    && ui.sourceTotal >= ui.loadedCount
    && typeof ui.label === 'string' && ui.label.replace(/[\u00a0\u202f]/g, ' ')
      === (numericCountLabel ? '' : auctionDatabaseLabel ? 'В базе аукционов: ' : source.sourceScopeComplete ? 'Найдено до ' : 'В источнике: ') + totalText
    && pagination?.sameFilter === true && sourceCountCursor(pagination.cursorBeforeCount)
    && pagination.cursorAfterCount === pagination.cursorBeforeCount
    && pagination.continuationCursor === pagination.cursorBeforeCount && pagination.continuationFollowed === true
    && pagination.loadedBefore === ui.loadedCount && integer(pagination.loadedAfter)
    && pagination.loadedAfter > pagination.loadedBefore && pagination.loadedAfter <= pagination.loadedBefore + 24
    && pagination.duplicateIds === 0 && pagination.freshSourcePages === true
    && proof.liveExhaustiveScan === false && proof.pageErrors === 0;
}

/** A filtered continuation is separate from an exhaustive selection proof.
 * The bounded reader may honestly report partial pages while both ordinary
 * appends must return fresh, useful rows under the selected public filters. */
export function japanA4Power160ContinuationAcceptancePassed(report, options) {
  if (!japanSourceCountAcceptancePassed(report, options)) return false;
  const proof = report?.checks?.a4Power160Continuation;
  const checkedAt = Date.parse(report?.checkedAt);
  const hash64 = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
  const positivePageSize = value => Number.isSafeInteger(value) && value >= 1 && value <= 24;
  const pagePassed = (page, shown) => {
    const observedAt = Date.parse(page?.observedAt);
    return page?.status === 200 && page.shown === shown && positivePageSize(shown)
      && Number.isFinite(checkedAt) && Number.isFinite(observedAt) && observedAt <= checkedAt
      && checkedAt - observedAt < 30 * 60_000
      && page.stale === false && page.interrupted === false
      && ['partial', 'scanLimited', 'selectionIncomplete', 'hasMore'].every(key => typeof page[key] === 'boolean')
      && (!page.scanLimited || page.hasMore && page.shown < 24)
      && Number.isSafeInteger(page.sourcePages) && page.sourcePages >= 1 && page.sourcePages <= 8
      && hash64(page.receiptsSha256) && page.sourceReceiptsFresh === true
      && page.total === null && page.selectionCompletenessClaimed === false;
  };
  const renderedPagePassed = (page, shown, index) => {
    const observedAt = Date.parse(page?.observedAt);
    return page?.kind === 'rendered-ssr' && (page.status === 200 || index === 0 && page.status === null)
      && page.shown === shown && positivePageSize(shown) && page.page === 1
      && page.afterSha256 === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
      && page.ssrBindingMatched === true
      && Number.isFinite(checkedAt) && Number.isFinite(observedAt) && observedAt <= checkedAt
      && checkedAt - observedAt < 30 * 60_000 && page.stale === false
      && ['partial', 'scanLimited', 'selectionIncomplete', 'interrupted'].every(key => page[key] === null)
      && Number.isSafeInteger(page.sourcePages) && page.sourcePages >= 1 && page.sourcePages <= 8
      && hash64(page.receiptsSha256) && page.sourceReceiptsFresh === true
      && page.total === null && page.hasMore === true && page.selectionCompletenessClaimed === false;
  };
  const names = ['after_power_toggle', 'after_first_page_navigation'];
  return report.japanA4Power160ContinuationRequired === true && report.japanA4Power160ContinuationPassed === true
    && proof?.contract === 'japan-a4-power160-continuation-browser-v1'
    && proof.selection?.market === 'japan' && proof.selection.make === 'Audi' && proof.selection.model === 'A4'
    && proof.selection.city === 'Новокузнецк' && proof.selection.powerTo === 160 && proof.toggledThroughUi === true
    && proof.firstPageNavigation?.status === 200 && proof.firstPageNavigation.sameFilter === true
    && proof.firstPageNavigation.powerChecked === true && proof.firstPageNavigation.cityPreserved === true
    && Array.isArray(proof.attempts) && proof.attempts.length === names.length
    && proof.attempts.every((attempt, index) => attempt?.name === names[index]
      && attempt.status === 200 && attempt.sameFilter === true
      && typeof attempt.cursor === 'string' && attempt.cursor.startsWith('j2.') && sourceCountCursor(attempt.cursor)
      && attempt.continuationCursor === attempt.cursor
      && positivePageSize(attempt.loadedBefore) && positivePageSize(attempt.added)
      && attempt.loadedAfter === attempt.loadedBefore + attempt.added && attempt.duplicateIds === 0
      && ['oldIdsPreserved', 'orderPreserved', 'knownBeforeUnknown'].every(key => attempt[key] === true)
      && renderedPagePassed(attempt.firstPage, attempt.loadedBefore, index)
      && pagePassed(attempt.nextPage, attempt.added)
      && ['beforeIdsSha256', 'addedIdsSha256', 'afterIdsSha256'].every(key => hash64(attempt[key])))
    && proof.explicitApiReads === 0 && proof.ordinaryAppendRequests === 2 && proof.firstPageNavigations === 1
    && proof.fullSelectionExhaustionClaimed === false && proof.liveExhaustiveScan === false && proof.pageErrors === 0;
}

/** The successor proves the raw supplier price order within each power lane
 * over the actual combined 48 rows. Known power always precedes unknown power;
 * source JPY order is never presented as delivered RUB order. */
export function japanSourcePriceOrderAcceptancePassed(report) {
  const proof = report?.checks?.priceSort, checkedAt = Date.parse(report?.checkedAt);
  const hash64 = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
  const hash = value => createHash('sha256').update(value).digest('hex');
  const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
  const fresh = value => Number.isFinite(Date.parse(value)) && Date.parse(value) <= checkedAt
    && checkedAt - Date.parse(value) < 30 * 60_000;
  const label = total => (report?.japanNumericCountRequired === true ? '' : 'В базе аукционов: ')
    + String(total).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const uiPassed = (ui, summary, loaded) => ui?.status === (summary.sourceScopeComplete ? 'bounded' : 'source')
    && ui.sourceTotal === summary.total && ui.sourceTotal >= loaded && ui.loadedCount === loaded
    && ui.requestedQueryHash === summary.sourceCountProof.requestedQueryHash && ui.observedAt === summary.observedAt
    && typeof ui.label === 'string' && ui.label.replace(/[\u00a0\u202f]/g, ' ') === label(summary.total);
  const countPassed = (value, power) => {
    const summary = value?.summary, source = summary?.sourceCountProof;
    const request = {city: 'Новокузнецк', market: 'japan', ...(power ? {powerTo: '160'} : {})};
    return value?.selection === (power ? 'power160' : 'plain') && value.independentCount === true
      && value.queryHashVerified === true && value.admittedTotal === null
      && Number.isSafeInteger(summary?.total) && summary.total >= 24 && summary.stale === false && fresh(summary.observedAt)
      && summary.upperBound === true && summary.precision === 'source-upper-bound' && summary.selectionScope === 'source-candidates'
      && typeof summary.sourceScopeComplete === 'boolean'
      && !['countProof', 'knownTotal', 'unknownTotal'].some(key => Object.hasOwn(summary, key))
      && source?.version === 1 && source.kind === 'japan-source-count' && source.predicateVersion === 'japan-source-candidates-v1'
      && source.requestedQueryHash === hash(JSON.stringify(request))
      && hash64(source.sourceQueryHash) && hash64(source.evidenceEpoch)
      && source.sourceTotal === summary.total && source.sourceObservedAt === summary.observedAt
      && source.sourceScopeComplete === summary.sourceScopeComplete && typeof source.directoryComplete === 'boolean'
      && (!source.sourceScopeComplete || source.directoryComplete) && uiPassed(value.ui, summary, 24);
  };
  const pagePassed = (page, ssr) => page?.kind === (ssr ? 'rendered-ssr' : 'append-api')
    && page.shown === 24 && page.sourceReceiptsFresh === true && fresh(page.observedAt)
    && Number.isSafeInteger(page.sourcePages) && page.sourcePages >= 1 && page.sourcePages <= 8
    && hash64(page.receiptsSha256) && (ssr ? page.page === 1 && page.afterSha256 === hash('') && page.ssrBindingMatched === true
      : page.status === 200 && page.stale === false && page.partial === false && page.total === null);
  if (!Number.isFinite(checkedAt) || report?.countAcceptance !== JAPAN_SOURCE_COUNT_POLICY
    || Object.hasOwn(report, 'japanNumericCountRequired') && typeof report.japanNumericCountRequired !== 'boolean'
    || Object.hasOwn(report, 'japanNumericLabelOnlyRequired') && typeof report.japanNumericLabelOnlyRequired !== 'boolean'
    || report.japanNumericLabelOnlyRequired === true && report.japanNumericCountRequired !== true
    || report.japanSourcePriceOrderRequired !== true || report.japanSourcePriceOrderPassed !== true
    || report.japanPriceSortRequired !== true || report.japanPriceSortPassed !== true || report.japanCountDisplayPassed !== true
    || proof?.contract !== 'japan-source-price-order-browser-v2' || proof.selectedThroughUi !== true
    || proof.city !== 'Новокузнецк' || proof.powerTo !== 160 || proof.priceBasis !== 'source_FINISH_JPY'
    || proof.priceOrderScope !== 'source_order_within_power_lanes_across_append' || proof.sourcePriceOrderAcrossPages !== true
    || proof.globalDeliveredPriceOrderClaimed !== false || proof.powerLanesReordered !== false
    || proof.explicitApiReads !== 2 || proof.ordinaryAppendRequests !== 2 || proof.liveExhaustiveScan !== false || proof.pageErrors !== 0
    || proof.countRequestedQueryChangesWithPower !== true || proof.countSourceQueryPreservedWithPower !== true
    || !Array.isArray(proof.counts) || proof.counts.length !== 2 || !countPassed(proof.counts[0], false) || !countPassed(proof.counts[1], true)
    || proof.counts[0].summary.sourceCountProof.sourceQueryHash !== proof.counts[1].summary.sourceCountProof.sourceQueryHash
    || proof.counts[0].summary.sourceCountProof.requestedQueryHash === proof.counts[1].summary.sourceCountProof.requestedQueryHash
    || JSON.stringify(proof.directions) !== JSON.stringify(['totalRubDesc', 'totalRub'])
    || !Array.isArray(proof.checks) || proof.checks.length !== 2) return false;
  if (report.japanRubPriceDisplayRequired === true) {
    if (!japanRubPriceDisplayAcceptancePassed(report)) return false;
  } else if (Object.hasOwn(report, 'japanRubPriceDisplayRequired') || Object.hasOwn(report, 'japanRubPriceDisplayPassed')
    || Object.hasOwn(proof, 'priceDisplay') || proof.checks.some(check => check !== null && typeof check === 'object'
      && Object.hasOwn(check, 'rubPriceDisplay'))) return false;
  const summary = proof.counts[1].summary;
  return proof.checks.every((check, index) => check?.sort === proof.directions[index] && check.status === 200
    && check.loadedBefore === 24 && check.added === 24 && check.loadedAfter === 48 && check.shown === 48 && check.duplicateIds === 0
    && ['oldIdsPreserved', 'orderPreserved', 'sourcePricesMatchApi', 'sourcePriceOrder',
      'sourcePriceOrderWithinPowerLanes', 'knownBeforeUnknown', 'sameFilter', 'followedEmittedCursor']
      .every(key => check[key] === true)
    && typeof check.cursor === 'string' && check.cursor.startsWith('j2.') && sourceCountCursor(check.cursor)
    && check.continuationCursor === check.cursor && pagePassed(check.firstPage, true) && pagePassed(check.nextPage, false)
    && ['beforeIdsSha256', 'addedIdsSha256', 'afterIdsSha256', 'idsSha256', 'sourcePricesSha256', 'powerLanesSha256']
      .every(key => hash64(check[key]))
    && check.idsSha256 === check.afterIdsSha256 && Array.isArray(check.sourcePrices) && check.sourcePrices.length === 48
    && Array.isArray(check.powerLanes) && check.powerLanes.length === check.sourcePrices.length
    && check.powerLanesSha256 === hash(JSON.stringify(check.powerLanes))
    && check.powerLanes.every((lane, position) => ['known', 'unknown'].includes(lane)
      && (position === 0 || check.powerLanes[position - 1] !== 'unknown' || lane === 'unknown'))
    && check.sourcePrices.every((price, position) => positive(price) && (position === 0
      || check.powerLanes[position - 1] !== check.powerLanes[position]
      || (index === 0 ? check.sourcePrices[position - 1] >= price : check.sourcePrices[position - 1] <= price)))
    && uiPassed(check.initialCount, summary, 24) && uiPassed(check.finalCount, summary, 48))
    && proof.checks[0].cursor !== proof.checks[1].cursor;
}

/** The new UI keeps raw FINISH only as card metadata. The same two actual
 * append journeys must also observe exactly one visible, full-size RUB price
 * on each initial and appended card. Historical receipts cannot borrow it. */
export function japanRubPriceDisplayAcceptancePassed(report) {
  const proof = report?.checks?.priceSort;
  const display = (value, shown) => value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === 7 && value.shown === shown && value.sourceAttributeOnly === true
    && value.oneVisibleRubPricePerCard === true && value.visibleYenPrices === 0
    && typeof value.minimumFontPx === 'number' && Number.isFinite(value.minimumFontPx) && value.minimumFontPx >= 18
    && value.minimumFontWeight === 600
    && typeof value.rubPricesSha256 === 'string' && /^[a-f0-9]{64}$/.test(value.rubPricesSha256);
  return report?.japanRubPriceDisplayRequired === true && report.japanRubPriceDisplayPassed === true
    && report.japanSourcePriceOrderRequired === true && report.japanSourcePriceOrderPassed === true
    && proof?.contract === 'japan-source-price-order-browser-v2' && proof.priceDisplay === 'japan-rub-primary-price-v1'
    && Array.isArray(proof.checks) && proof.checks.length === 2
    && proof.checks.every((check, index) => check?.sort === ['totalRubDesc', 'totalRub'][index]
      && check.rubPriceDisplay !== null && typeof check.rubPriceDisplay === 'object'
      && !Array.isArray(check.rubPriceDisplay) && Object.keys(check.rubPriceDisplay).length === 2
      && display(check.rubPriceDisplay.initial, 24) && display(check.rubPriceDisplay.final, 48));
}

/** Compatibility with the fixed pricing ancestor includes accepted B9 bytes,
 * while each new image's own runtime diff is only its reviewed delta. */
export function japanStabilityCompatibilityPaths(plan) {
  if (japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)) return japanLifecycleFor(plan?.runtimeSha).JAPAN_NATIONAL_PRICING_FILES;
  if (successorNational.isJapanNationalProfile(plan)) return successorNational.JAPAN_NATIONAL_PRICING_FILES;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_compatibility_scope');
  const paths = japanStabilityCodePaths(plan);
  if (paths === CATALOG_FILTER_CONTROLS_UI_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    ...JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF, runtimeFiles: [...JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS]}), ...paths])].sort();
  if (paths === JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    ...JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF, runtimeFiles: [...JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS]}), ...paths])].sort();
  if (paths === JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    ...JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF, runtimeFiles: [...JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS]}), ...paths])].sort();
  if (paths === JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    ...SELECTION_ENTRY_EXACT_SOURCE_PROOF, runtimeFiles: [...SELECTION_ENTRY_CODE_PATHS]}), ...paths])].sort();
  if (paths === JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    ...SELECTION_ENTRY_EXACT_SOURCE_PROOF, runtimeFiles: [...SELECTION_ENTRY_CODE_PATHS]}), ...paths])].sort();
  if (paths === JAPAN_CHASSIS_RELIABILITY_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    ...SELECTION_ENTRY_EXACT_SOURCE_PROOF, runtimeFiles: [...SELECTION_ENTRY_CODE_PATHS]}), ...paths])].sort();
  if (paths === SELECTION_ENTRY_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    ...SELECTION_USABILITY_EXACT_SOURCE_PROOF, runtimeFiles: [...SELECTION_USABILITY_CODE_PATHS]}), ...paths])].sort();
  if (paths === SELECTION_USABILITY_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    ...SHARING_RESTORATION_EXACT_SOURCE_PROOF, runtimeFiles: [...SHARING_RESTORATION_CODE_PATHS]}), ...paths])].sort();
  if (paths === SHARING_RESTORATION_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    ...SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF, runtimeFiles: [...SELECTION_SHARING_COMPATIBILITY_CODE_PATHS]}), ...paths])].sort();
  if (paths === SELECTION_SHARING_COMPATIBILITY_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    ...SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, runtimeFiles: [...SELECTION_SOCIAL_PREVIEW_CODE_PATHS]}), ...paths])].sort();
  if (paths === SELECTION_SOCIAL_PREVIEW_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    ...JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF, runtimeFiles: [...JAPAN_MINI_RELATED_COUNT_CODE_PATHS]}), ...paths])].sort();
  if (paths === JAPAN_MINI_RELATED_COUNT_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    ...SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF, runtimeFiles: [...SELECTION_CITY_SHARING_CODE_PATHS]}), ...paths])].sort();
  if (paths === SELECTION_CITY_SHARING_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    retainedRuntime: JAPAN_SANCTIONS_UI_RETAINED_RUNTIME, runtimeFiles: [...JAPAN_SANCTIONS_UI_CODE_PATHS]}), ...paths])].sort();
  if (paths === JAPAN_SANCTIONS_UI_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    retainedRuntime: STRICT_NUMERIC_COUNT_UI_RETAINED_RUNTIME, runtimeFiles: [...STRICT_NUMERIC_COUNT_UI_CODE_PATHS]}), ...paths])].sort();
  if (paths === STRICT_NUMERIC_COUNT_UI_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    retainedRuntime: NUMERIC_COUNT_UI_RETAINED_RUNTIME, runtimeFiles: [...NUMERIC_COUNT_UI_CODE_PATHS]}), ...paths])].sort();
  if (paths === NUMERIC_COUNT_UI_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    retainedRuntime: COOKIE_NOTICE_RETAINED_RUNTIME, runtimeFiles: [...COOKIE_NOTICE_CODE_PATHS]}), ...paths])].sort();
  if (paths === COOKIE_NOTICE_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    retainedRuntime: JAPAN_UI_PHOTO_RETAINED_RUNTIME, runtimeFiles: [...JAPAN_UI_PHOTO_CODE_PATHS]}), ...paths])].sort();
  if (paths === JAPAN_UI_PHOTO_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    retainedRuntime: PRIVACY_UI_RETAINED_RUNTIME, runtimeFiles: [...PRIVACY_UI_CODE_PATHS]}), ...paths])].sort();
  if (paths === PRIVACY_UI_CODE_PATHS) return [...new Set([...japanStabilityCompatibilityPaths({...plan,
    retainedRuntime: JAPAN_STABILITY_CATALOG_UI_RETAINED_RUNTIME, runtimeFiles: [...JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS]}), ...paths])].sort();
  if (sourcePriceOrderProfiles.includes(paths))
    return [...new Set([...JAPAN_STABILITY_METADATA_CODE_PATHS, ...JAPAN_STABILITY_PRICE_SORT_CODE_PATHS,
      ...JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS, ...JAPAN_STABILITY_SOURCE_COUNT_CODE_PATHS,
      ...JAPAN_STABILITY_MODEL_CURSOR_CODE_PATHS,
      ...([JAPAN_STABILITY_CATALOG_UI_CODE_PATHS, JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS].includes(paths)
        ? JAPAN_STABILITY_BODY_EVIDENCE_CODE_PATHS : []),
      ...paths])].sort();
  if (paths === JAPAN_STABILITY_MODEL_CURSOR_CODE_PATHS)
    return [...new Set([...JAPAN_STABILITY_METADATA_CODE_PATHS, ...JAPAN_STABILITY_PRICE_SORT_CODE_PATHS,
      ...JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS, ...JAPAN_STABILITY_SOURCE_COUNT_CODE_PATHS, ...paths])].sort();
  if (paths === JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS || paths === JAPAN_STABILITY_SOURCE_COUNT_CODE_PATHS)
    return [...new Set([...JAPAN_STABILITY_METADATA_CODE_PATHS, ...JAPAN_STABILITY_PRICE_SORT_CODE_PATHS,
      ...JAPAN_STABILITY_EXACT_COUNT_CODE_PATHS, ...paths])].sort();
  return paths === JAPAN_STABILITY_PRICE_SORT_CODE_PATHS
    ? [...new Set([...JAPAN_STABILITY_METADATA_CODE_PATHS, ...paths])].sort() : paths;
}

export function japanSourceNamesRequired(plan) {
  if (japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)) return false;
  if (successorNational.isJapanNationalProfile(plan)) return false;
  if (plan?.codeScope !== JAPAN_STABILITY_CODE_SCOPE) return false;
  if (!isExactJapanStabilityScope(plan)) throw Error('japan_stability_source_names_scope');
  return japanStabilityCodePaths(plan) !== JAPAN_STABILITY_CODE_PATHS;
}


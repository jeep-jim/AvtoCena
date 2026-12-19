Warning: truncated output (original token count: 674264)
... 1648477 bytes omitted ...

"""One exact China runtime/data installation, preserving the serving process.

The caller sends a pinned plan and checked files over authenticated SSH. The
only shared server mutation is the application ingress compare-and-swap. No
catalog, encyclopedia, settings or another market's storage key is writable.
"""
import base64
import copy
import datetime
import fcntl
import gzip
import hashlib
import http.client
import importlib.util
import json
import math
import os
from pathlib import Path
import re
import select
import signal
import socket
import sqlite3
import ssl
import stat
import subprocess
import sys
import tarfile
import time
from urllib.parse import urlencode

CONFIG = Path('/etc/nginx/conf.d/avtocena-prepare.conf')
BASE = Path('/opt/avtocena/releases')
CALCULATION = '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'
RETAINED = '56d6b94fea70457e0ce2b0820596da9972846b90'
FILE_NAMES = {'GENERATION.json', 'details.sqlite', 'query.sqlite', 'FILTER_SEMANTICS.json', 'FX_RECEIPT.json',
              'RECONCILIATION.json', 'DISPOSITIONS.ndjson', 'image.tar', 'regcloud-performance-gate.py',
              'accepted-speed-baseline.json', 'acceptance.json'}
GENERATION_FILES = {'GENERATION.json', 'details.sqlite', 'query.sqlite', 'FILTER_SEMANTICS.json',
                    'FX_RECEIPT.json', 'RECONCILIATION.json', 'DISPOSITIONS.ndjson'}
CODE_UPLOAD_FILES = (FILE_NAMES - GENERATION_FILES) | {'image-receipt.json'}
PHOTO_CODE_FILES = {'apps/web/components/catalog/CatalogCover.tsx', 'apps/web/components/catalog/CatalogCard.tsx',
                    'apps/web/components/catalog/protected-photo-retry.ts', 'tests/catalog-photo-retry.test.ts',
                    'tests/browser/catalog-photo-recovery-fixture.tsx', 'tests/browser/catalog-photo-recovery.mjs'}
PHOTO_CODE_SCOPE = 'catalog-photo-recovery-v1'
PHOTO_JAPAN_CODE_SCOPE = 'catalog-photo-japan-power-v1'
JAPAN_CODE_SCOPE = 'catalog-japan-recovery-v1'
JAPAN_COMPLETION_CODE_SCOPE = 'catalog-japan-completion-v1'
JAPAN_COMPLETION_RETAINED = '36c7ea726e7f070d10dbc65afc6538f13c0c1a24'
JAPAN_COMPLETION_V2_CODE_SCOPE = 'catalog-japan-completion-v2'
JAPAN_USABILITY_CODE_SCOPE = 'catalog-japan-usability-v1'
JAPAN_USABILITY_RETAINED = '077cbb17626ab0c64e7f06db055fef9252ad21c0'
CRM_CHINA_CODE_SCOPE = 'catalog-crm-china-operations-v1'
CRM_CHINA_RETAINED = '077cbb17626ab0c64e7f06db055fef9252ad21c0'
CRM_CHINA_CODE_FILES = {
    'apps/web/app/(crm)/api/crm/china-catalog-status/route.ts',
    'apps/web/components/site/CollectionControls.tsx',
    'apps/web/lib/catalog/china-catalog-status.ts',
    'apps/web/lib/catalog/collection-controls-schema.ts',
    'tests/browser/collection-controls.mjs',
    'tests/china-catalog-status.test.ts',
}
CRM_CHINA_PROTECTED_EXCEPTIONS = [
    'apps/web/app/(crm)/api/crm/china-catalog-status/route.ts',
    'apps/web/components/site/CollectionControls.tsx',
]
CRM_JAPAN_PHOTO_CODE_SCOPE = 'catalog-crm-japan-photo-retry-v1'
CRM_JAPAN_PHOTO_CODE_FILES = CRM_CHINA_CODE_FILES | {
    'apps/web/components/catalog/protected-photo-retry.ts',
    'tests/catalog-photo-retry.test.ts',
    'tests/browser/catalog-photo-retry-fixture.tsx',
    'tests/browser/catalog-photo-retry.mjs',
}
JAPAN_PAGINATION_CODE_SCOPE = 'catalog-japan-pagination24-v1'
JAPAN_PAGINATION_RETAINED = 'a5ca426eec2663eb17c2df69fe2bfed46e2b8740'
JAPAN_STABILITY_CODE_SCOPE = 'catalog-japan-stability-v1'
JAPAN_STABILITY_RETAINED = 'a5ca426eec2663eb17c2df69fe2bfed46e2b8740'
# Exact reviewed delta from a5ca; keep identical to the JS source scope.
JAPAN_STABILITY_CODE_FILES = {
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
}
# Keep the previous exact profile readable. Japan source-name and provenance
# repairs add three views; runtime SHA/tree/diff stay independently pinned.
JAPAN_STABILITY_UI_CODE_FILES = JAPAN_STABILITY_CODE_FILES | {
    'apps/web/components/catalog/BrandLogoRail.tsx',
    'apps/web/components/catalog/CatalogCard.tsx',
    'apps/web/components/catalog/CatalogContent.tsx',
}
JAPAN_STABILITY_POWER_CODE_FILES = JAPAN_STABILITY_UI_CODE_FILES | {
    'apps/web/lib/catalog/ajes-public.ts',
}
JAPAN_STABILITY_RAILS_CODE_FILES = JAPAN_STABILITY_POWER_CODE_FILES | {
    'apps/web/components/catalog/AjesRail.tsx',
    'apps/web/components/home/HomeJapanFilteredRail.tsx',
    'tests/japan-rail-visibility.test.ts',
}
JAPAN_OBSERVED_TIMING_POLICY = 'japan-functional-observed-timing-v1'
JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY = 'japan-source-bounded-incremental-v1'
JAPAN_SOURCE_COUNT_POLICY = 'japan-source-count-v1'
JAPAN_STABILITY_SOURCE_COUNT_RETAINED = '7f7a316905cd8109352431ed4722108b3449c3ec'
JAPAN_STABILITY_SOURCE_COUNT_RETAINED_IMAGE = 'sha256:59b6be6c59c0895b42cf6766fcba0150d862d3dfc7e09ce2e51f6e17ea7177c0'
JAPAN_STABILITY_SOURCE_COUNT_CODE_FILES = {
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
}
JAPAN_STABILITY_MODEL_CURSOR_RETAINED = '66537bb7470645acf995ab8a792a4fadb98ad1e4'
JAPAN_STABILITY_MODEL_CURSOR_RETAINED_IMAGE = 'sha256:1086ca08d15c553e436796ab9d79df6538a62d4e8f163e81c76f64d22241a9b7'
JAPAN_STABILITY_MODEL_CURSOR_CODE_FILES = {
    'apps/web/lib/catalog/ajes-model-resolution.ts',
    'tests/ajes-count-display.test.ts',
    'tests/ajes-model-cursor-continuity.test.ts',
    'tests/ajes-model-recovery.test.ts',
    'tests/japan-model-directory-metadata.test.ts',
}
JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED = '5b1e513dc9af3735e3b757c6fe7da763aa92837e'
JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_IMAGE = 'sha256:164288e7d6f3836982d440e255727a7bcfa566b2c98acd54f31e0e0f724540d6'
# Exact reviewed successor delta from the accepted model-cursor runtime.
JAPAN_STABILITY_SOURCE_PRICE_ORDER_CODE_FILES = {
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
}
JAPAN_STABILITY_SOURCE_PRICE_CANDIDATE_CODE_FILES = JAPAN_STABILITY_SOURCE_PRICE_ORDER_CODE_FILES | {
    'apps/web/lib/catalog/ajes-query.ts',
    'apps/web/lib/catalog/japan-known-power-query.ts',
    'tests/japan-known-power-query.test.ts',
    'tests/helpers/ajes-mysql-oracle.ts',
}
# Separate reviewed selection successor; the original 24-file profile is unchanged.
JAPAN_STABILITY_SOURCE_SELECTION_CODE_FILES = JAPAN_STABILITY_SOURCE_PRICE_ORDER_CODE_FILES | {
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
}
JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_FILES = JAPAN_STABILITY_SOURCE_SELECTION_CODE_FILES | {
    'apps/web/lib/catalog/ajes-request-diagnostic.ts',
    'tests/ajes-http-failure-diagnostic.test.ts',
    'tests/japan-source-selection-completeness.test.ts',
}
JAPAN_STABILITY_CATALOG_FAILURE_CODE_FILES = JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_FILES | {
    'apps/web/lib/catalog/ajes-error-response.ts',
    'apps/web/lib/catalog/ajes-public.ts',
    'apps/web/lib/catalog/ajes-read-receipt.ts',
    'tests/ajes-read-receipt.test.ts',
}
JAPAN_STABILITY_PIPELINE_FAILURE_CODE_FILES = JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_FILES | {
    'apps/web/app/(public)/api/catalog/search/route.ts',
    'apps/web/lib/catalog/ajes-error-response.ts',
    'apps/web/lib/catalog/ajes-public.ts',
    'tests/ajes-catalog-failure-diagnostic.test.ts',
    'tests/catalog-market-page-boundary.test.ts',
}
JAPAN_STABILITY_HTTP_FAILURE_CODE_FILES = JAPAN_STABILITY_PIPELINE_FAILURE_CODE_FILES | {
    'apps/web/lib/catalog/ajes-read-receipt.ts',
    'apps/web/lib/catalog/ajes-ssr-read-evidence.ts',
    'tests/ajes-ssr-read-evidence.test.ts',
}
JAPAN_STABILITY_STORAGE_READ_RETRY_CODE_FILES = JAPAN_STABILITY_HTTP_FAILURE_CODE_FILES | {
    'apps/web/lib/catalog/ajes-runtime.ts',
    'apps/web/lib/data.ts',
    'tests/ajes-storage-read-retry.test.ts',
}
JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_FILES = JAPAN_STABILITY_HTTP_FAILURE_CODE_FILES | {
    'tests/ajes-critical-read-recovery.test.ts',
}
JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_FILES = JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_FILES | {
    'apps/web/lib/catalog/market-selection.ts',
    'tests/ajes-filtered-page.test.ts',
    'tests/ajes-model-loader.test.ts',
    'tests/japan-literal-source-selection.test.ts',
    'tests/model-directory-markets.test.ts',
}
# Preserve the 58-path literal-source receipt and every existing live gate.
JAPAN_STABILITY_BODY_EVIDENCE_CODE_FILES = JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_FILES | {
    'apps/web/lib/catalog/ajes-admission.ts',
    'apps/web/lib/catalog/japan-body-evidence.ts',
    'apps/web/lib/catalog/pickup-body.ts',
    'tests/japan-body-evidence.test.ts',
}
# Exact reviewed catalog UI delta from the accepted R6 image. Historical
# manifests and every prior source, ordering, body and pricing gate stay intact.
JAPAN_STABILITY_CATALOG_UI_RETAINED = 'f26793ce858e5dc3e94fa706e3bca632ba2f893f'
JAPAN_STABILITY_CATALOG_UI_RETAINED_IMAGE = 'sha256:8dcccb5452aa266a2208e6c2494d8d8a347bec096fb2a7eb778738094379c73c'
JAPAN_STABILITY_CATALOG_UI_CODE_FILES = {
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
}
JAPAN_STABILITY_ADMITTED_PRICING_CODE_FILES = JAPAN_STABILITY_CATALOG_UI_CODE_FILES | {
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
}
# Exact reviewed owner-requested delta; historical profile constants remain unchanged.
PRIVACY_UI_RETAINED = 'cf0f5c07cb33ca77d9ef3f0129d1ffb8cf1dcc11'
PRIVACY_UI_RETAINED_IMAGE = 'sha256:b8c94846facce7815ab17ef960fef81e16309d233bd4cfe4c1618490dadfb096'
PRIVACY_UI_CODE_FILES = {'.github/workflows/ci.yml',
 '.github/workflows/crm-telegram-delivery.yml',
 '.github/workflows/verify-autobot.yml',
 '.github/workflows/verify-metrika-leads.yml',
 '.github/workflows/yandex-direct-feed.yml',
 'apps/web/app/(crm)/api/crm/analytics/route.ts',
 'apps/web/app/(crm)/api/crm/settings/metrika/route.ts',
 'apps/web/app/(crm)/crm-responsive.css',
 'apps/web/app/(crm)/crm/leads/page.tsx',
 'apps/web/app/(crm)/crm/page.tsx',
 'apps/web/app/(crm)/crm/settings/metrika/page.tsx',
 'apps/web/app/(crm)/crm/site/page.tsx',
 'apps/web/app/(public)/api/privacy-request/route.ts',
 'apps/web/app/(public)/cars/offer/[id]/page.tsx',
 'apps/web/app/(public)/consent/page.tsx',
 'apps/web/app/(public)/cookies/page.tsx',
 'apps/web/app/(public)/feeds/yandex-auto/[file]/route.ts',
 'apps/web/app/(public)/layout.tsx',
 'apps/web/app/(public)/terms/page.tsx',
 'apps/web/components/analytics/AnalyticsChoiceNotice.tsx',
 'apps/web/components/analytics/ConsentMetrika.tsx',
 'apps/web/components/analytics/YandexMetrikaRouteTracker.tsx',
 'apps/web/components/autobot/Autobot.tsx',
 'apps/web/components/catalog/CatalogFilters.tsx',
 'apps/web/components/catalog/CatalogHelpForm.tsx',
 'apps/web/components/catalog/JapanCatalogCount.tsx',
 'apps/web/components/catalog/MarketResultCount.tsx',
 'apps/web/components/catalog/OfferLeadForm.tsx',
 'apps/web/components/catalog/catalog-sidebar.css',
 'apps/web/components/crm/ActivityFeed.tsx',
 'apps/web/components/crm/CrmLeadCard.tsx',
 'apps/web/components/crm/LeadActions.tsx',
 'apps/web/components/crm/LeadBoard.tsx',
 'apps/web/components/crm/LeadStatusHelp.tsx',
 'apps/web/components/crm/SiteAnalytics.tsx',
 'apps/web/components/crm/StaffPermissions.tsx',
 'apps/web/components/crm/settings/MetrikaSettings.tsx',
 'apps/web/components/dealers/DealerLeadActions.tsx',
 'apps/web/components/dealers/DealerRequestContent.tsx',
 'apps/web/components/home/HomePageClient.tsx',
 'apps/web/components/layout/PublicLegalFooter.tsx',
 'apps/web/components/leads/PhoneInput.tsx',
 'apps/web/components/leads/PublicLeadCapture.tsx',
 'apps/web/components/leads/PublicLeadCaptureV2.tsx',
 'apps/web/components/results/LeadForm.tsx',
 'apps/web/lib/attribution.ts',
 'apps/web/lib/catalog/offer-metadata.ts',
 'apps/web/lib/catalog/offer-share.ts',
 'apps/web/lib/catalog/yandex-direct-feed.ts',
 'apps/web/lib/catalog/yandex-direct-scenario.ts',
 'apps/web/lib/crm-permissions.ts',
 'apps/web/lib/crm.ts',
 'apps/web/lib/lead-intake.ts',
 'apps/web/lib/lead-submit-client.ts',
 'apps/web/lib/metrika-client.ts',
 'apps/web/lib/metrika-crm.ts',
 'apps/web/lib/metrika-pageviews.ts',
 'apps/web/lib/metrika-reports.ts',
 'apps/web/lib/privacy-consent.ts',
 'apps/web/lib/privacy-documents.ts',
 'docs/advertising/yandex-direct-feed.md',
 'docs/integrations/metrika-crm.md',
 'scripts/crm-metrika-delivery.ts',
 'scripts/publish-yandex-direct-feed.mjs',
 'scripts/verify-lead-recovery.ts',
 'tests/browser/analytics-choice-fixture.tsx',
 'tests/browser/analytics-choice.mjs',
 'tests/browser/catalog-sidebar-check.mjs',
 'tests/browser/crm-mobile-layout.mjs',
 'tests/browser/metrika-fixture.tsx',
 'tests/browser/metrika.mjs',
 'tests/browser/qr-gallery-preview.mjs',
 'tests/browser/review-management.mjs',
 'tests/browser/site-chat.mjs',
 'tests/catalog-editable-power-scenario.test.ts',
 'tests/crm-new-section-access.test.ts',
 'tests/crm-staff-permissions-route.test.ts',
 'tests/dealer-document-workspace.test.ts',
 'tests/lead-submit-client.test.ts',
 'tests/metrika-crm.test.ts',
 'tests/miniapp-lead-source.test.ts',
 'tests/offer-navigation-performance.test.ts',
 'tests/offer-share.test.ts',
 'tests/privacy-consent.test.ts',
 'tests/privacy-routes.test.ts',
 'tests/reg-service-destinations.test.mjs',
 'tests/yandex-direct-feed.test.ts',
 'tests/yandex-metrika.test.ts'}
PRIVACY_UI_PROTECTED_EXCEPTIONS = ['apps/web/app/(crm)/api/crm/analytics/route.ts',
 'apps/web/app/(crm)/api/crm/settings/metrika/route.ts',
 'apps/web/app/(crm)/crm-responsive.css',
 'apps/web/app/(crm)/crm/leads/page.tsx',
 'apps/web/app/(crm)/crm/page.tsx',
 'apps/web/app/(crm)/crm/settings/metrika/page.tsx',
 'apps/web/app/(crm)/crm/site/page.tsx']
PRIVACY_UI_EXACT_SOURCE_PROOF = {'version': 1,
 'kind': 'owner-privacy-ui-source-v1',
 'retainedRuntime': 'cf0f5c07cb33ca77d9ef3f0129d1ffb8cf1dcc11',
 'runtimeSha': 'e7934c27983331cb51dca5aa1917341bbdca9732',
 'runtimeTree': 'baf2495e9cb848f35deb596afcdc119000583e78',
 'runtimeDiffSha256': 'c6e811c9119ef9ed27dcff43e59211620e89038056d96e7c4ce97c0348d82441',
 'manifestSha256': 'fd566c232f7611ef39eb4ba072be3d2b689b55d67e1f585736616700f5dcd759',
 'files': 88}

# Exact reviewed UI/photo successor of accepted release 71.
JAPAN_UI_PHOTO_RETAINED = 'e7934c27983331cb51dca5aa1917341bbdca9732'
JAPAN_UI_PHOTO_RETAINED_IMAGE = 'sha256:dc3bbd030f879fa5c0f15aa4f6c825af309f3c60636d2cad4030ec52e4b2b3fd'
JAPAN_UI_PHOTO_CODE_FILES = {'apps/web/components/catalog/CatalogCard.tsx',
 'apps/web/components/catalog/CatalogCover.tsx',
 'apps/web/components/catalog/MarketResultCount.tsx',
 'apps/web/components/catalog/PhotoBrowser.tsx',
 'apps/web/components/catalog/RecoverablePhoto.tsx',
 'apps/web/components/catalog/SellerPrice.tsx',
 'apps/web/components/catalog/VehicleGallery.tsx',
 'apps/web/components/catalog/catalog-sidebar.css',
 'apps/web/components/catalog/protected-photo-retry.ts',
 'tests/browser/catalog-photo-retry-fixture.tsx',
 'tests/browser/catalog-photo-retry.mjs',
 'tests/browser/catalog-sidebar-check.mjs',
 'tests/browser/catalog-sidebar-fixture.tsx',
 'tests/catalog-japan-price-display.test.ts',
 'tests/catalog-photo-retry.test.ts'}
JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF = {'version': 1,
 'kind': 'japan-ui-photo-source-v1',
 'retainedRuntime': 'e7934c27983331cb51dca5aa1917341bbdca9732',
 'runtimeSha': '2f38102fd1c46e480684805ec879626c70e6eaa2',
 'runtimeTree': '7de11790c6654c4d1e067bfb6e78816f230d581e',
 'runtimeDiffSha256': '166dadb8708b3e61f213f9364d9442233cd5acc5f117feb47f293162e9d9816c',
 'manifestSha256': '44a17db6e76ac306dfe33ebccdec40b1820074c8731bfebef168b6173f2ab9b2',
 'files': 15}

# Not an authorization until the accepted predecessor and exact cookie source are bound.
COOKIE_NOTICE_RETAINED = 'e7934c27983331cb51dca5aa1917341bbdca9732'
COOKIE_NOTICE_RETAINED_IMAGE = 'sha256:dc3bbd030f879fa5c0f15aa4f6c825af309f3c60636d2cad4030ec52e4b2b3fd'
COOKIE_NOTICE_CODE_FILES = {
 'apps/web/app/(public)/layout.tsx',
 'apps/web/components/catalog/CatalogCard.tsx',
 'apps/web/components/catalog/CatalogCover.tsx',
 'apps/web/components/catalog/MarketResultCount.tsx',
 'apps/web/components/catalog/PhotoBrowser.tsx',
 'apps/web/components/catalog/RecoverablePhoto.tsx',
 'apps/web/components/catalog/SellerPrice.tsx',
 'apps/web/components/catalog/VehicleGallery.tsx',
 'apps/web/components/catalog/catalog-sidebar.css',
 'apps/web/components/catalog/protected-photo-retry.ts',
 'apps/web/components/legal/CookieNotice.tsx',
 'apps/web/lib/catalog/ajes-admitted-pricing.ts',
 'apps/web/lib/catalog/ajes-client.ts',
 'apps/web/lib/catalog/ajes-critical-read.ts',
 'apps/web/lib/cookie-notice.ts',
 'tests/ajes-pricing-read-recovery.test.ts',
 'tests/browser/catalog-photo-retry-fixture.tsx',
 'tests/browser/catalog-photo-retry.mjs',
 'tests/browser/catalog-sidebar-check.mjs',
 'tests/browser/catalog-sidebar-fixture.tsx',
 'tests/browser/cookie-notice-fixture.tsx',
 'tests/browser/cookie-notice.mjs',
 'tests/catalog-japan-price-display.test.ts',
 'tests/catalog-photo-retry.test.ts',
 'tests/cookie-notice.test.ts'}
COOKIE_NOTICE_EXACT_SOURCE_PROOF = {'version': 1,
 'kind': 'cookie-notice-source-v1',
 'retainedRuntime': 'e7934c27983331cb51dca5aa1917341bbdca9732',
 'runtimeSha': '70369b89422f8c32cb0e1c46b74248610be1dec2',
 'runtimeTree': 'a4d2beabb2c6a547ad851de2130873103330b8df',
 'runtimeDiffSha256': 'e65efe3f92a3af4ccc954ae93af7cc28a3912b315fd185c667c047a0a3661430',
 'manifestSha256': 'cb7838458757973c0f89040fbe84846339c3ba959c4023db768e2feb3ee49ee0',
 'files': 25}

# Separately reviewed numeric-only UI successor; the accepted cookie proof stays immutable.
NUMERIC_COUNT_UI_RETAINED = '70369b89422f8c32cb0e1c46b74248610be1dec2'
NUMERIC_COUNT_UI_RETAINED_IMAGE = 'sha256:fab9d166f88050113d33b6a52e617a75055eb9de41c2fea5cfb1117d83bb39bf'
NUMERIC_COUNT_UI_CODE_FILES = {'apps/web/app/(public)/results/results-impl.tsx',
 'apps/web/components/catalog/CatalogCountLabel.tsx',
 'apps/web/components/catalog/CatalogFilters.tsx',
 'apps/web/components/catalog/CatalogLoadMore.tsx',
 'apps/web/components/catalog/DealerGreenCatalog.tsx',
 'apps/web/components/catalog/JapanCatalogCount.tsx',
 'apps/web/components/home/HomePageClient.tsx',
 'tests/ajes-count-display.test.ts',
 'tests/browser/ajes-pagination.mjs',
 'tests/browser/catalog-load-more.mjs',
 'tests/browser/catalog-navigation-recovery.mjs',
 'tests/browser/catalog-sidebar-check.mjs',
 'tests/browser/home-count.mjs',
 'tests/browser/mobile-filter-overlays.mjs',
 'tests/browser/sticky-catalog.mjs',
 'tests/catalog-japan-filter-rail.test.ts'}
NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF = {'version': 1,
 'kind': 'numeric-count-ui-source-v1',
 'retainedRuntime': '70369b89422f8c32cb0e1c46b74248610be1dec2',
 'runtimeSha': 'eddcd5564093a8982bf07e935167db91a887d5d1',
 'runtimeTree': '547fc5391153013a69241664671c64a3f3f1d0f2',
 'runtimeDiffSha256': 'c933f95b15c5a98a6ca259ae953541a87b4cd85d5f22537f827c399794fd1f19',
 'manifestSha256': 'd70154a0fcdc6bbf65a6ef86fdaf84f57f23ef109a5df1300bc8e868abbb97eb',
 'files': 16}

# Separately reviewed strict numeric display successor of accepted release78.
# Exact reviewed runtime bytes are frozen independently; the accepted UI proof
# remains unchanged.
STRICT_NUMERIC_COUNT_UI_RETAINED = 'eddcd5564093a8982bf07e935167db91a887d5d1'
STRICT_NUMERIC_COUNT_UI_RETAINED_IMAGE = 'sha256:abb4b54d222a6894f4644c0de09c683f39b7a6b032251111fa2156e6dcc4f3cb'
STRICT_NUMERIC_COUNT_UI_CODE_FILES = {'apps/web/components/catalog/CatalogContent.tsx',
 'apps/web/components/catalog/CatalogCountLabel.tsx',
 'apps/web/components/catalog/CatalogFilters.tsx',
 'apps/web/components/catalog/JapanRailFrame.tsx',
 'apps/web/components/dealers/DealerOfferMarkets.tsx',
 'apps/web/components/home/HomePageClient.tsx',
 'apps/web/lib/catalog/ajes-count-display.ts',
 'tests/ajes-count-display.test.ts',
 'tests/ajes-source-count-display.test.ts',
 'tests/browser/home-count.mjs',
 'tests/browser/mobile-filter-overlays.mjs',
 'tests/catalog-japan-filter-rail.test.ts',
 'tests/encyclopedia-directory-aliases.test.ts',
 'tests/japan-rail-visibility.test.ts'}
STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF = {'version': 1,
 'kind': 'strict-numeric-count-ui-source-v1',
 'retainedRuntime': STRICT_NUMERIC_COUNT_UI_RETAINED,
 'runtimeSha': 'd203af11272e75009a5e8bed3baae5bbb89502a9',
 'runtimeTree': '32c53007789fc8c684d585c037c9d830a5d332a2',
 'runtimeDiffSha256': '3ccdf2f6b1d2c79bef063c281eeecf1e148339abb277ca2f77472dab3ba93831',
 'manifestSha256': 'e64ab6756cf1c99afb4772c1614e765bf6debd327af66bb5332dd93a77432d06',
 'files': 14}

# Separately reviewed sanctions presentation successor of accepted release79.
# All previous source proofs remain frozen; only these exact UI/test bytes pass.
JAPAN_SANCTIONS_UI_RETAINED = 'd203af11272e75009a5e8bed3baae5bbb89502a9'
JAPAN_SANCTIONS_UI_RETAINED_IMAGE = 'sha256:09a2712389370bfd1afae7456cf24b31fa313ee1d206203532d64fc5157ac822'
JAPAN_SANCTIONS_UI_CODE_FILES = {
    'apps/web/app/(public)/cars/offer/[id]/page.tsx',
    'apps/web/components/catalog/AuctionCardPrice.tsx',
    'apps/web/components/catalog/InlineOfferParameters.tsx',
    'apps/web/components/catalog/JapanAuctionBadges.tsx',
    'apps/web/components/catalog/JapanSanctionsGuide.tsx',
    'apps/web/components/catalog/SellerPrice.tsx',
    'apps/web/lib/catalog/japan-sanctions-display.ts',
    'apps/web/lib/catalog/japan-sanctions-reference.ts',
    'tests/browser/japan-sanctions-guide-fixture.tsx',
    'tests/browser/japan-sanctions-guide.mjs',
    'tests/japan-sanctions-guide.test.ts',
}
JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF = {
    'version': 1, 'kind': 'japan-sanctions-ui-source-v1',
    'retainedRuntime': JAPAN_SANCTIONS_UI_RETAINED,
    'runtimeSha': '6c0abce91fd092c3d556149ead931d9b41d1430f',
    'runtimeTree': '1e74d9e28b57ee2ba38e1bc927d7a342e3c6d757',
    'runtimeDiffSha256': '52ff7643b03c08e134c4f774f4e9f3ed695e3c6a234f06cdd30b0e5749e5f947',
    'manifestSha256': 'b62579393032add02ecccdaccb26cb67846b433840e76dfb69a1e6cc16a09793',
    'files': 11,
}


# Separately reviewed seventeen-file successor of accepted release81. Unknown bindings reject.
SELECTION_CITY_SHARING_RETAINED = '6c0abce91fd092c3d556149ead931d9b41d1430f'
SELECTION_CITY_SHARING_RETAINED_IMAGE = 'sha256:4851c70cff38995ee68c767e008c8398a3f40c9d87c1226b738a31833b10b97b'
SELECTION_CITY_SHARING_REQUIRED_FILES = {
    'apps/web/app/(public)/cars/offer/[id]/page.tsx',
    'apps/web/components/catalog/JapanSanctionsGuide.tsx',
    'apps/web/components/dealers/DealerSelectionShare.tsx',
    'apps/web/components/layout/RoutePreloader.tsx',
    'apps/web/lib/catalog/prepared-china-detail-city.ts',
    'apps/web/lib/catalog/short-share.ts',
    'tests/browser/crm-mobile-layout.mjs',
    'tests/browser/dealer-selection.mjs',
    'tests/browser/japan-sanctions-guide-fixture.tsx',
    'tests/browser/japan-sanctions-guide.mjs',
    'tests/browser/prepared-china-detail-city-fixture.tsx',
    'tests/browser/prepared-china-detail-city.mjs',
    'tests/catalog-editable-power-scenario.test.ts',
    'tests/dealer-selection-share.test.ts',
    'tests/japan-sanctions-guide.test.ts',
    'tests/japan-ui-completion.test.ts',
    'tests/prepared-china-detail-city.test.ts',
}
SELECTION_CITY_SHARING_REVIEWED_FILES = [{'path': 'apps/web/app/(public)/cars/offer/[id]/page.tsx',
  'beforeMode': '100644',
  'beforeSha256': 'abae376e77bbb132fca80ed81ee2d1e6cb6d94b2feab24aeeed6266c02fb1415',
  'afterMode': '100644',
  'afterSha256': '71707f8975929041a11083ba4c353d3e3b6986813897b5c353e80836f51564e0'},
 {'path': 'apps/web/components/catalog/JapanSanctionsGuide.tsx',
  'beforeMode': '100644',
  'beforeSha256': 'a592a21b97fdd5fab74536b4aff0a9f9e28c1ff4ee2ec5de88cd33aa3d9ca4f2',
  'afterMode': '100644',
  'afterSha256': '19dc5e8b0997ceb9c942027adfc8342ddd926701d8ea1075a1cd5bcf0977633a'},
 {'path': 'apps/web/components/dealers/DealerSelectionShare.tsx',
  'beforeMode': '100644',
  'beforeSha256': '53a2bc24d77e7fc93b5ab3d0db60a3327b0fa94758bd0f59d38936e3b1672c6f',
  'afterMode': '100644',
  'afterSha256': '3f6ce316f07b139d04be9d0ca3afacf9dfddad0d91f2d65113b545db1dba2c0b'},
 {'path': 'apps/web/components/layout/RoutePreloader.tsx',
  'beforeMode': '100644',
  'beforeSha256': 'c8e96dfaf70d345069fd7e485798474af0f494a314aa6f29da2f6eff9e401305',
  'afterMode': '100644',
  'afterSha256': '756b361bc181d6a1510e1df1c0910003c3232a67a48795010139acb0da6bbca7'},
 {'path': 'apps/web/lib/catalog/prepared-china-detail-city.ts',
  'beforeMode': '100644',
  'beforeSha256': 'e50eeda3079dd123e360dfde3da0a54eb1c640b0b5a949e4e72b9884c5c1247b',
  'afterMode': '100644',
  'afterSha256': '608b1b6bef439d87e81a6166944f2c915ce02aea5b46476ccd7b4801d722c50c'},
 {'path': 'apps/web/lib/catalog/short-share.ts',
  'beforeMode': '100644',
  'beforeSha256': '7793193a3901c464f8dde8c0d7451d93092001091b1cde06b3b73c41005e9c60',
  'afterMode': '100644',
  'afterSha256': '5df3b2bcf9a0c491cb318599fe51101a8f873bebcf7b65390dde0cf23820de88'},
 {'path': 'tests/browser/crm-mobile-layout.mjs',
  'beforeMode': '100644',
  'beforeSha256': '05a3a5ddfd980f3c74033e1d8f1bdc73f2648b6841efad57f602d1c5fa777b96',
  'afterMode': '100644',
  'afterSha256': 'ca76497033838fad9de86c0ad9d9b6248034a8d41552d152feea330eb4a80590'},
 {'path': 'tests/browser/dealer-selection.mjs',
  'beforeMode': '100644',
  'beforeSha256': '2178d5069e3b376c5ce0994781e82b434f113631f929c0e17bf597f14db11b5d',
  'afterMode': '100644',
  'afterSha256': 'f294380e905669245ac0d6049121d79e5c6e9fbad7645db25ea79e8516cdabd7'},
 {'path': 'tests/browser/japan-sanctions-guide-fixture.tsx',
  'beforeMode': '100644',
  'beforeSha256': 'b6cd3aac805f7c67a21af0be96ad7c16188ee4a9c5103a2918f2592fa9649d12',
  'afterMode': '100644',
  'afterSha256': '7dad60ea2650d6378f5273fac4b7cf7825c9ab4fdc4ca44f5ca911923a31fa7c'},
 {'path': 'tests/browser/japan-sanctions-guide.mjs',
  'beforeMode': '100644',
  'beforeSha256': 'b8eb898442ceb59867885e7b0f34e5f23bc7013062726573ce1e2ee337fbdee0',
  'afterMode': '100644',
  'afterSha256': '9985182d7b56a6daddff5ce3e3524cffbbfc2673d48b773cc38926daf5804b4e'},
 {'path': 'tests/browser/prepared-china-detail-city-fixture.tsx',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': '21c199fba5ac596ddef1070fe981dba1750b8a3f56b2487bccdb9c6a95bd2f5e'},
 {'path': 'tests/browser/prepared-china-detail-city.mjs',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': 'b0fc85a99919de1ec9d45e313f4e4d55f113c65a82c3c3dc9a53c797415ccefc'},
 {'path': 'tests/catalog-editable-power-scenario.test.ts',
  'beforeMode': '100644',
  'beforeSha256': 'dc92cfd40fc1579112bdf1061125b1e6bffecae08fe2ec4681fc330b829c3b29',
  'afterMode': '100644',
  'afterSha256': '78a81b7ffb94ef8a83cdc5e1a14170b538395e2ba856f9c9262b90293d72ea9d'},
 {'path': 'tests/dealer-selection-share.test.ts',
  'beforeMode': '100644',
  'beforeSha256': 'fcd65f986b27fe7acad42b7f3c6f54906b11e1177b65d4406e2ab1942c3d5797',
  'afterMode': '100644',
  'afterSha256': 'c2fed981329174ad37a4faadcb191f3c54cb125b033700778c169caaa06bc971'},
 {'path': 'tests/japan-sanctions-guide.test.ts',
  'beforeMode': '100644',
  'beforeSha256': '200e34370efcab0dc8c69fcae746bd12872e26d95abd15e488337043ee888e7e',
  'afterMode': '100644',
  'afterSha256': '86d9bd50074de8312e94f8f7319cff27c0adb1b80aa106511cd901c0a011aa36'},
 {'path': 'tests/japan-ui-completion.test.ts',
  'beforeMode': '100644',
  'beforeSha256': 'bb032a95f1a51b276075f66b513e52537ac34880262a166df07802aa7862b113',
  'afterMode': '100644',
  'afterSha256': 'b1278eed3c13643d85f630475c71436f49d3f5e1f88db98620b49da9e1eba118'},
 {'path': 'tests/prepared-china-detail-city.test.ts',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': 'e591bdda477685949c320845fe8d308ff316de1b378e12ab05a63429f4b2d304'}]
SELECTION_CITY_SHARING_CODE_FILES = {row['path'] for row in SELECTION_CITY_SHARING_REVIEWED_FILES}
SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF = {'version': 1,
 'kind': 'selection-city-sharing-source-v1',
 'retainedRuntime': '6c0abce91fd092c3d556149ead931d9b41d1430f',
 'runtimeSha': '27558a99671fadc349669e9b4ad2e1010fbb6dd0',
 'runtimeTree': '228bf40f83fe88edb0b623e9331e8604e2a7e04f',
 'runtimeDiffSha256': 'ab6ba750203bae4e7f1887c2b169984bf0adfcdb3c8d2204aa6c8fe2ecc9ac33',
 'manifestSha256': 'cc46faf4fbd76eeafc7c6c753cafc07e5544772658c44aaf772c308d375fd7ee',
 'files': 17}



# Separately reviewed MINI presentation / related-count successor of accepted R5.
# Exact source bytes are pinned in both host and controller.
JAPAN_MINI_RELATED_COUNT_RETAINED = '27558a99671fadc349669e9b4ad2e1010fbb6dd0'
JAPAN_MINI_RELATED_COUNT_RETAINED_IMAGE = 'sha256:be0ce5d72a55eb2d19e656129547746e08f7bf953dd9de50db0b46b81ca6c887'
JAPAN_MINI_RELATED_COUNT_REQUIRED_FILES = {
    'apps/web/app/(public)/cars/offer/[id]/page.tsx',
    'apps/web/app/api/catalog/recommendations/data.ts',
    'apps/web/components/catalog/RelatedOffersView.tsx',
    'apps/web/components/catalog/recommendation-types.ts',
    'apps/web/lib/catalog/display-identity.ts',
    'apps/web/lib/catalog/encyclopedia-identity-master.ts',
    'apps/web/lib/catalog/japan-mini-presentation.ts',
    'apps/web/lib/catalog/offer-url.ts',
    'apps/web/lib/catalog/presentation.ts',
    'tests/browser/japan-mini-related-count-fixture.tsx',
    'tests/browser/japan-mini-related-count.mjs',
    'tests/japan-mini-presentation.test.ts',
    'tests/japan-recommendations.test.ts',
    'tests/offer-navigation-performance.test.ts',
}
JAPAN_MINI_RELATED_COUNT_REVIEWED_FILES = [{'path': 'apps/web/app/(public)/cars/offer/[id]/page.tsx',
  'beforeMode': '100644',
  'beforeSha256': '71707f8975929041a11083ba4c353d3e3b6986813897b5c353e80836f51564e0',
  'afterMode': '100644',
  'afterSha256': '2d11c368ac6a216799d2922d29deb758d9937a93521bdd84608f5c56268b3417'},
 {'path': 'apps/web/app/api/catalog/recommendations/data.ts',
  'beforeMode': '100644',
  'beforeSha256': 'e9654e1173999ad3565b11eee86f7814b10101efea366b44cf349453f5704e3e',
  'afterMode': '100644',
  'afterSha256': 'a7692091c1b0025e90a09c08068211c22745cc1a65c0bc8d9dc60f170c547ef6'},
 {'path': 'apps/web/components/catalog/RelatedOffersView.tsx',
  'beforeMode': '100644',
  'beforeSha256': 'be823c431a3de4deed67b8368a1ec2427dbd167419ef7f28d820307c0f4dc529',
  'afterMode': '100644',
  'afterSha256': 'd158dc990511cfc9e98a9d628cf76f6075261b95f50739871770520b5552ec1a'},
 {'path': 'apps/web/components/catalog/recommendation-types.ts',
  'beforeMode': '100644',
  'beforeSha256': '3353ae0610cd777155d548cd6e22c6c6a0115ee01a62bbab77b520b90e3cd158',
  'afterMode': '100644',
  'afterSha256': '537e3ef21d11ac78b36c22fd8f5ce65f4ff95651238c14071c06be93a146f4b1'},
 {'path': 'apps/web/lib/catalog/display-identity.ts',
  'beforeMode': '100644',
  'beforeSha256': '7175d4f19b6e701e86fc6e12dbe3b3d28ef522e75cba084f8c82bafcc2e4416f',
  'afterMode': '100644',
  'afterSha256': '47b1560400108f1ef051284ed6886e3b98d5d78955d75c7974ee00e7f02e904f'},
 {'path': 'apps/web/lib/catalog/encyclopedia-identity-master.ts',
  'beforeMode': '100644',
  'beforeSha256': '3d05e44194ba4e45168e6dbbabd732e483908a7389bc3e7acfca7003e4b26cd5',
  'afterMode': '100644',
  'afterSha256': 'ed2f7ac4d2b35f002f25b55c9b138adf93ee41783406942df280837f7bac4997'},
 {'path': 'apps/web/lib/catalog/japan-mini-presentation.ts',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': 'b24294f0e1b17fbbc3a76e64089c1ede093a165ac75f1d0bfda35d092a31aa28'},
 {'path': 'apps/web/lib/catalog/offer-url.ts',
  'beforeMode': '100644',
  'beforeSha256': '5ef758d40ba42d0d4ba7b0c47c256c32fbe8d2ee2f7a923a8303ded90493de97',
  'afterMode': '100644',
  'afterSha256': '6da86177f5a39dc247ed6c91e91437f38370a9cefbd6ae0195763b8e42bc9161'},
 {'path': 'apps/web/lib/catalog/presentation.ts',
  'beforeMode': '100644',
  'beforeSha256': '226df44a48f33952a8c2226b90f00762cd1e95bd3c4d31ac580a47e9dc030e0a',
  'afterMode': '100644',
  'afterSha256': '512109a47594be2d3a6a3e5179df02165114e4aebaecdd47c0132c9f297424c4'},
 {'path': 'tests/browser/japan-mini-related-count-fixture.tsx',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': 'ffbe4720fb46afe6593a8a388885688dc2c0585995b2850c0be38f81b3735b9f'},
 {'path': 'tests/browser/japan-mini-related-count.mjs',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': '57a0734f9c5a05f3278f03bfc618a6003d9f73774f2a406a40f9565382f01fbf'},
 {'path': 'tests/japan-mini-presentation.test.ts',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': '6e1edbe3bd5b52af605fb8cb1ffc34567ca32470684b038cf75317616f8eb31a'},
 {'path': 'tests/japan-recommendations.test.ts',
  'beforeMode': '100644',
  'beforeSha256': 'df76b5c8f4197de188d3c97538f80a26c8e30e669ee54da90ced5cfd35061455',
  'afterMode': '100644',
  'afterSha256': 'ce41955934466d2b71f9b4fe5772fe9058137e1428b384ea11cc770f69f9c27d'},
 {'path': 'tests/offer-navigation-performance.test.ts',
  'beforeMode': '100644',
  'beforeSha256': 'c7b74eb2c860330abd8d5fbe7311928df5d76b964f0fac2f579bef62e9895e0e',
  'afterMode': '100644',
  'afterSha256': '4639fd65c2b33b3e6705c82bb67744b1ea011087eb3ffdd7fe740c67cd062694'}]
JAPAN_MINI_RELATED_COUNT_CODE_FILES = {row['path'] for row in JAPAN_MINI_RELATED_COUNT_REVIEWED_FILES}
JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF = {'version': 1,
 'kind': 'japan-mini-related-count-source-v1',
 'retainedRuntime': '27558a99671fadc349669e9b4ad2e1010fbb6dd0',
 'runtimeSha': '88a17d804fb049477d893d69d79defe70b928dd5',
 'runtimeTree': '14696ea1093f0526458ccc4bf61cdfad0720132d',
 'runtimeDiffSha256': '99594c8ef202447af04630f97012d39c0a2e5efefe43456872b28da3f26a6578',
 'manifestSha256': '3b9113671655c36ea2a5b2a4c3da00bd65eec049a87089a3704848d77a395bf0',
 'files': 14}

JAPAN_ADMITTED_PRICING_EXPORT_ONLY_PROOF = {
    'version': 1, 'kind': 'japan-admitted-pricing-export-only-v1',
    'file': 'apps/web/lib/catalog/live-business-pricing.ts', 'exportName': 'attachCurrentCurrencyRate',
    'mode': '100644', 'beforeBytes': 22430, 'afterBytes': 22469, 'suffixBytes': 39,
    'beforeSha256': '14bf55355dacbeb56168e1cf0d31feb306ba4c67bda78e47199c316439e42f11',
    'afterSha256': 'ad36937f1638eebc5693771e16eb1d2cbe05c06427b1c8b92b47a472e0cee8ef',
    'suffixSha256': '0b115ad8aad448899c0be67a573e3bcca0ebcbd1fd7dca6e2ffe9f962fbc3b42',
    'originalBytesRetained': True,
}
CHINA_PROTECTED_PRICING_PATHS = (
    'packages', 'data', 'scripts/catalog-next', 'apps/web/lib/encyclopedia',
    'apps/web/lib/data.ts', 'apps/web/lib/business-settings.ts', 'apps/web/lib/effective-market-settings.ts',
    'apps/web/lib/catalog/rates.ts', 'apps/web/lib/catalog/customs-pricing.ts',
    'apps/web/lib/catalog/live-business-pricing.ts', 'apps/web/lib/catalog/market-logistics.ts',
    'apps/web/lib/catalog/city-delivery.ts', 'apps/web/lib/catalog/estimated-market-config.ts',
    'apps/web/lib/catalog/editorial.ts', 'apps/web/lib/catalog/editorial-specifications.ts',
    'apps/web/lib/catalog/china-cny-price.ts', 'apps/web/lib/encyclopedia/calculation-index.ts',
)
SELECTION_SOCIAL_PREVIEW_RETAINED = '88a17d804fb049477d893d69d79defe70b928dd5'
SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE = 'sha256:b9cac54f7dca00d2e98af0c01f60d94a294193f946ca8df30fe055575d4ec129'
SELECTION_SOCIAL_PREVIEW_REQUIRED_FILES = set(['apps/web/app/(public)/api/dealers/social-image/[asset]/route.ts',
 'apps/web/app/(public)/s/[token]/page.tsx',
 'apps/web/app/(public)/s/[token]/route.ts',
 'apps/web/components/dealers/DealerSelectionShare.tsx',
 'apps/web/lib/catalog/short-share-document.ts',
 'apps/web/lib/catalog/short-share-page.ts',
 'apps/web/lib/catalog/short-share.ts',
 'apps/web/lib/catalog/social-image.ts',
 'apps/web/lib/dealers/selection-share-server.ts',
 'apps/web/lib/dealers/social-preview-assets.ts',
 'tests/browser/dealer-selection-share-fallback-fixture.tsx',
 'tests/browser/dealer-selection-share-fallback.mjs',
 'tests/browser/selection-social-preview.mjs',
 'tests/catalog-reference-share-context.test.ts',
 'tests/dealer-selection-clipboard.test.ts',
 'tests/dealer-selection-share.test.ts',
 'tests/helpers/selection-social-preview-fixture.mjs',
 'tests/selection-social-preview.test.ts'])
SELECTION_SOCIAL_PREVIEW_REVIEWED_FILES = [{'path': 'apps/web/app/(public)/api/dealers/social-image/[asset]/route.ts',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': 'c1c790e8581e5cbd30cc4c7a7bc62455931906933b2bbd3786be6936877a97ed'},
 {'path': 'apps/web/app/(public)/s/[token]/page.tsx',
  'beforeMode': '100644',
  'beforeSha256': 'e7c009b4814116712479069d204c21ece65ce40d9b4fd6f5fc9f836c5671d483',
  'afterMode': None,
  'afterSha256': None},
 {'path': 'apps/web/app/(public)/s/[token]/route.ts',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': '9ad303a6d14a882b490a5560904a2f3575745dc7b283a8dfef1a5a218855cb83'},
 {'path': 'apps/web/components/dealers/DealerSelectionShare.tsx',
  'beforeMode': '100644',
  'beforeSha256': '3f6ce316f07b139d04be9d0ca3afacf9dfddad0d91f2d65113b545db1dba2c0b',
  'afterMode': '100644',
  'afterSha256': 'ac8ab4f06f5361c2af250cf8cf968dc3bf610314def82849af8302d936d2ae55'},
 {'path': 'apps/web/lib/catalog/short-share-document.ts',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': 'b2e810b1653d62af3f2d908f7fbb53f67f7e26f41553feb3b28f006c91a4ef84'},
 {'path': 'apps/web/lib/catalog/short-share-page.ts',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': '6c9704205d2968d6b927e64cf58cfc19bb41eaccb0543d9e2d2b507d5ef6f629'},
 {'path': 'apps/web/lib/catalog/short-share.ts',
  'beforeMode': '100644',
  'beforeSha256': '5df3b2bcf9a0c491cb318599fe51101a8f873bebcf7b65390dde0cf23820de88',
  'afterMode': '100644',
  'afterSha256': 'afebd612bf0866db4d4f3917dd41d3f1f2331f0d793b21154f2a8b90758a966a'},
 {'path': 'apps/web/lib/catalog/social-image.ts',
  'beforeMode': '100644',
  'beforeSha256': '2046408e230c070b14a855ad2d8e2998ed4c30378849d3002c4ca8b754df729d',
  'afterMode': '100644',
  'afterSha256': '07cddc8353a69780a74e2add7851a01909356b7e2fcd5c3c0e7be5f639bde4ac'},
 {'path': 'apps/web/lib/dealers/selection-share-server.ts',
  'beforeMode': '100644',
  'beforeSha256': '26fdb29acdebf4916f12555604a0bdf70b45a6b2de13ae7cb2db17af8d8d8999',
  'afterMode': '100644',
  'afterSha256': 'f623a9fe27b3a1ad2b615878b64262bd689bc2009a4bfa054a46b8b497a7d7c9'},
 {'path': 'apps/web/lib/dealers/social-preview-assets.ts',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': 'f8c49c7a2d4cfe9f5419194144e1f037b312f68d5fea60c0024c5e908f416aba'},
 {'path': 'tests/browser/dealer-selection-share-fallback-fixture.tsx',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': '0290057c01e457b21b2e36edd1dbf060c2574083594224ac969b41e13d7ce683'},
 {'path': 'tests/browser/dealer-selection-share-fallback.mjs',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': '47b6f7f14a77d0310e6f098ed857e97880b341044d8d1d61acffa8869b05b6fb'},
 {'path': 'tests/browser/selection-social-preview.mjs',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': 'e0a079e74d44bbfea3c42a1b466fa60395e13fa8dfe587895b826c7a226f120b'},
 {'path': 'tests/catalog-reference-share-context.test.ts',
  'beforeMode': '100644',
  'beforeSha256': '5e19928fc1920261adc3a1dd6ceae5fb2d5f55bf4d1b46cac714ab7089a3d80c',
  'afterMode': '100644',
  'afterSha256': '1f3c82aa5e8d37f7ad82a65cb67d74f79f075e2c92497b99803a832020aa7e5a'},
 {'path': 'tests/dealer-selection-clipboard.test.ts',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': '58ecd10ed996b123a819ba838b33ed4bf466fd673a0d3c98885bc880ed907223'},
 {'path': 'tests/dealer-selection-share.test.ts',
  'beforeMode': '100644',
  'beforeSha256': 'c2fed981329174ad37a4faadcb191f3c54cb125b033700778c169caaa06bc971',
  'afterMode': '100644',
  'afterSha256': '86d13fac396914039a3b6c494a4ab216522cfa52e13b6159362841143b8bafc3'},
 {'path': 'tests/helpers/selection-social-preview-fixture.mjs',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': 'cd87334a4f239c32554b905e4d07f272dbd08b02fc77e96525d64f66820d6e16'},
 {'path': 'tests/selection-social-preview.test.ts',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': 'a11a5d65f5997030622d7f9a68cfb13a9ffb5e4dbdb7c762caffe867b46215cd'}]
SELECTION_SOCIAL_PREVIEW_CODE_FILES = {row['path'] for row in SELECTION_SOCIAL_PREVIEW_REVIEWED_FILES}
SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF = {'version': 1,
 'kind': 'selection-social-preview-source-v1',
 'retainedRuntime': '88a17d804fb049477d893d69d79defe70b928dd5',
 'runtimeSha': 'd3d505fcd969a6a0d984def99bc4f71c2a43d210',
 'runtimeTree': '9439507a9d0ce68e8572a45f72d5b7e9150d913f',
 'runtimeDiffSha256': '3036732592bd97d990886c8663e1ba1d630e234e5a3a028bdf55efb60021c386',
 'manifestSha256': 'f98d282d716955e382834224033134a7428cb162f528b33eda040854f84c02e0',
 'files': 18}


# Exact reviewed eight-file sharing successor of accepted R2; independent host bindings.
SELECTION_SHARING_COMPATIBILITY_RETAINED = 'd3d505fcd969a6a0d984def99bc4f71c2a43d210'
SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE = 'sha256:ab2de51d116da6a8a09b4fa2fdc8e3b284d7ab17e5a6ae004911ed3d2ac0cc64'
SELECTION_SHARING_COMPATIBILITY_REQUIRED_FILES = set(['apps/web/app/robots.txt/route.ts',
 'apps/web/components/dealers/DealerSelectionShare.tsx',
 'apps/web/lib/dealers/selection-clipboard.ts',
 'tests/browser/dealer-selection-share-fallback.mjs',
 'tests/browser/dealer-selection.mjs',
 'tests/dealer-selection-clipboard.test.ts',
 'tests/helpers/selection-social-preview-fixture.mjs',
 'tests/selection-social-preview.test.ts'])
SELECTION_SHARING_COMPATIBILITY_REVIEWED_FILES = [{'path': 'apps/web/app/robots.txt/route.ts',
  'beforeMode': '100644',
  'beforeSha256': '61d48803947bd808adb851939daeaf2d350055094c0dfa85a11a141d6fc971b5',
  'afterMode': '100644',
  'afterSha256': '059a042d1c4358144905f47648a21197865b17147f1ae33cb953c77068c699a7'},
 {'path': 'apps/web/components/dealers/DealerSelectionShare.tsx',
  'beforeMode': '100644',
  'beforeSha256': 'ac8ab4f06f5361c2af250cf8cf968dc3bf610314def82849af8302d936d2ae55',
  'afterMode': '100644',
  'afterSha256': 'dae25fc22167ede9fd1a4ebc51e1804453711105ad1d79181cdbe04ba14fc95a'},
 {'path': 'apps/web/lib/dealers/selection-clipboard.ts',
  'beforeMode': None,
  'beforeSha256': None,
  'afterMode': '100644',
  'afterSha256': 'fe1d643a661564add722cea368cf1bcdb97e2639d43742db4157c60daa12ae2a'},
 {'path': 'tests/browser/dealer-selection-share-fallback.mjs',
  'beforeMode': '100644',
  'beforeSha256': '47b6f7f14a77d0310e6f098ed857e97880b341044d8d1d61acffa8869b05b6fb',
  'afterMode': '100644',
  'afterSha256': 'c70546a05995fc4f5e11f723f1bcde970dc4566ce2ad8f34ad7ad9ec85b6bac8'},
 {'path': 'tests/browser/dealer-selection.mjs',
  'beforeMode': '100644',
  'beforeSha256': 'f294380e905669245ac0d6049121d79e5c6e9fbad7645db25ea79e8516cdabd7',
  'afterMode': '100644',
  'afterSha256': '071ce8861f81c56b54644bfd1a813fe561b507c8f944a8785ce1e1d5a0bf5a37'},
 {'path': 'tests/dealer-selection-clipboard.test.ts',
  'beforeMode': '100644',
  'beforeSha256': '58ecd10ed996b123a819ba838b33ed4bf466fd673a0d3c98885bc880ed907223',
  'afterMode': '100644',
  'afterSha256': '27a08a8cf5f2ba802864ece2ffd3f0a9df83c8199f00c3a649a0e4ee979216cc'},
 {'path': 'tests/helpers/selection-social-preview-fixture.mjs',
  'beforeMode': '100644',
  'beforeSha256': 'cd87334a4f239c32554b905e4d07f272dbd08b02fc77e96525d64f66820d6e16',
  'afterMode': '100644',
  'afterSha256': '9777daf374310dd3a151f88902c47f47c157213810797396c229d967e752fa15'},
 {'path': 'tests/selection-social-preview.test.ts',
  'beforeMode': '100644',
  'beforeSha256': 'a11a5d65f5997030622d7f9a68cfb13a9ffb5e4dbdb7c762caffe867b46215cd',
  'afterMode': '100644',
  'afterSha256': '54777a5b2b0fde8797672f6fc1706d7cbeb371e7edcc8261deda4c270fe7b458'}]
SELECTION_SHARING_COMPATIBILITY_CODE_FILES = {row['path'] for row in SELECTION_SHARING_COMPATIBILITY_REVIEWED_FILES}
SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF = {'version': 1,
 'kind': 'selection-sharing-compatibility-source-v1',
 'retainedRuntime': 'd3d505fcd969a6a0d984def99bc4f71c2a43d210',
 'runtimeSha': 'c9f9e7f4a98e78c3ba9a6415f30dbcc2f0a1100f',
 'runtimeTree': '7687716839286fe9edbbd5f146de2ab7bf8795a0',
 'runtimeDiffSha256': 'ed56dc49c1ca12d9f7924738ab45d2461e5e09489ac4f7e7b5273d61b1cf9dab',
 'manifestSha256': 'cc5293e94e8dadd5f673b9587b64336abe9f9859acc21d38f025896548896f7d',
 'files': 8}

# Exact historical-sharing restoration successor; unbound until reviewed source is frozen.
SELECTION_USABILITY_RETAINED = '03784d47d85a1e07edfecbb58c6ad8898889cdd3'
SELECTION_USABILITY_RETAINED_IMAGE = 'sha256:0f2fef5f2c432409af036d5fc87a4d70e6f000c30b0536dd7bc2c9ad6f3abdd7'
SELECTION_USABILITY_REQUIRED_FILES = {'apps/web/lib/catalog/ajes-chassis-protocol.ts', 'apps/web/components/catalog/catalog-sidebar.css', 'apps/web/components/dealers/DealerBrowsingContext.tsx', 'tests/browser/selection-filter-usability.mjs', 'apps/web/lib/catalog/ajes-read-receipt.ts', 'apps/web/components/catalog/ShareLinkButton.tsx', 'apps/web/components/catalog/CatalogFilters.tsx', 'apps/web/components/dealers/DealerProfileContent.tsx', 'apps/web/lib/catalog/ajes-query.ts', 'tests/catalog-filter-scroll.test.ts', 'apps/web/lib/catalog/ajes-request-diagnostic.ts', 'apps/web/app/api/catalog/source-chassis/route.ts', 'apps/web/lib/catalog/ajes-client.ts', 'apps/web/lib/catalog/social-image.ts', 'apps/web/lib/catalog/offer-metadata.ts', 'tests/helpers/selection-social-preview-fixture.mjs', 'apps/web/components/catalog/CatalogChassisSelect.tsx', 'apps/web/lib/catalog/japan-chassis-options.ts', 'apps/web/components/dealers/StartDealerSelection.tsx', 'apps/web/app/(public)/s/[token]/page.tsx', 'apps/web/components/dealers/DealerSelectionShare.tsx', 'tests/japan-chassis-directory.test.ts', 'apps/web/components/catalog/CatalogFilterUiEnhancer.tsx', 'apps/web/components/catalog/MobileCatalogDropdowns.css', 'tests/browser/selection-filter-usability-fixture.tsx', 'apps/web/components/layout/RoutePreloader.tsx', 'apps/web/lib/catalog/ajes-catalog.ts', 'apps/web/lib/catalog/ajes-query-cache.ts', 'apps/web/lib/catalog/filter-scroll.ts', 'tests/dealer-selection-share.test.ts', 'tests/browser/selection-navigation-fixture.tsx', 'apps/web/components/layout/PublicRouteScroll.tsx', 'tests/browser/selection-navigation.mjs', 'apps/web/components/catalog/BrandLogoRail.tsx', 'apps/web/components/ui/useShareStatus.ts', 'apps/web/lib/catalog/ajes-chassis-directory.ts'}
SELECTION_USABILITY_REVIEWED_FILES = [{'path': 'apps/web/app/(public)/s/[token]/page.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'e7c009b4814116712479069d204c21ece65ce40d9b4fd6f5fc9f836c5671d483', 'afterSha256': '9a8775a388d0878720de77158da2b3c086def7fe5a2961b85572dca92f39a2f8'}, {'path': 'apps/web/app/api/catalog/source-chassis/route.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'c78aeb6677ed012637709c29ccf11f443ce3911312ddace6b320dc04f500884e'}, {'path': 'apps/web/components/catalog/BrandLogoRail.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'd318a0084801800ba0209124604519247fa01e7b0cb80257dbfb80dbdb815d56', 'afterSha256': 'cb421a9b2346df03a5ae1119e8cc0e7c86cdfb49a1455331fb7931a0082845b2'}, {'path': 'apps/web/components/catalog/CatalogChassisSelect.tsx', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '602f03d5bce780055c8413b225e179c452ab1552056bdd7e88d81aed86c2a163'}, {'path': 'apps/web/components/catalog/CatalogFilterUiEnhancer.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'f3ded125fd8f80d1c17160ea858b6b329e04cb84865f2ba2c2af54dff9b0802c', 'afterSha256': '5b7d76a4f9072f2e6e3b8821fd039192aa3cbc78dd32c7ec016924dc668269de'}, {'path': 'apps/web/components/catalog/CatalogFilters.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '113fdb4536641cbbd87bd72a7216f77ff75bbe0945d6d24c246531fed78d93f0', 'afterSha256': 'bfe6a08ac9748b2a3d56c2a495404d4a10606d7393b0b5701ecf7a927fe67376'}, {'path': 'apps/web/components/catalog/MobileCatalogDropdowns.css', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '55a8a85c7c435503bb9aa1033a146f5956ded68e794f518a2a03d794bc4641ae', 'afterSha256': '3688b210ef39267867ae8d151cc882bbaf0db189f5b1a8bd92fef7d2b3c8da87'}, {'path': 'apps/web/components/catalog/ShareLinkButton.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '325e599b9bb0f6d7c86f36457f720970521e43a9bf4a712b0c5a96635b50b7a4', 'afterSha256': '78c6915b287d53376085ffb1ca471450e0201fdf46502d3d5049d85ef9330a83'}, {'path': 'apps/web/components/catalog/catalog-sidebar.css', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'd957ff2a67618916bb882726174f3b6adac6ac5a139421353392ca573772bc60', 'afterSha256': '53446bc4653aad9598be894e0c553d6041cf0d5608c2ec4dd9a14b0b98ff20b1'}, {'path': 'apps/web/components/dealers/DealerBrowsingContext.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '49ef1519472219d114a5686b03cb2eefab2e08b085fbe95895b436833b472a91', 'afterSha256': '2af999b676a8b3d3dda798db153cbea1b0eab78da343feae12f1d2448ef2e84a'}, {'path': 'apps/web/components/dealers/DealerProfileContent.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '22c186ecf0714fbe14537f28888f6a87d1fe0b3753f67aef0ecb77605f67ad11', 'afterSha256': 'd6711dc0d8a91b538fb4817ccc1c112d3d41b1dbd27dfcc20271efbd23eb2acf'}, {'path': 'apps/web/components/dealers/DealerSelectionShare.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'a5eb9d3b5ab115b8c45baa3fb0df7a789caf070aec992ff865ad881d2db2d3e6', 'afterSha256': '2351cb465b4968e878680aadb385b48e243492a2ca2e5a8346c9efe88993c8d8'}, {'path': 'apps/web/components/dealers/StartDealerSelection.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '1f36e4f85dac6b3a1abff88a2db61b4fb9ad704bf211eefe5250551dc15f5619', 'afterSha256': '9c9c79584539ff8bf2d12aa9d85cdfbea8714cc5caa1d2ab516b29b5031efb4d'}, {'path': 'apps/web/components/layout/PublicRouteScroll.tsx', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'b7a6a218898557143e16442d4d902751e94b0d5bd5e9215f08eadab782e8adbc'}, {'path': 'apps/web/components/layout/RoutePreloader.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '756b361bc181d6a1510e1df1c0910003c3232a67a48795010139acb0da6bbca7', 'afterSha256': '1895672ab7c989daea4b9bfadb3c3971dc6b8c2d427d2182127ee20e05bcb266'}, {'path': 'apps/web/components/ui/useShareStatus.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '193d0f4b5e5315961dcaba4a0d1a5b0920328b6384fa974e80185ddefcec7f4e'}, {'path': 'apps/web/lib/catalog/ajes-catalog.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '19d10c4753194d650a3249add8af7fe93ec63d2b02e0d29094fdde812c990762', 'afterSha256': 'df024f761c24611532d19168dd7dcf339428d54bc2edcc17a6c42fcf784e48af'}, {'path': 'apps/web/lib/catalog/ajes-chassis-directory.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '3e148cb956e94deec7c7407d61b02693764c80633b2e015b4f79ed6ad8131b6b'}, {'path': 'apps/web/lib/catalog/ajes-chassis-protocol.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '42c59cdf4454620ade2a96381ab97915c058039bf3a8af24634346cd9f7afae0'}, {'path': 'apps/web/lib/catalog/ajes-client.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '2f5c40ee6cd9cbb674a845b0e2f17c1817f9cedde45c2c661f36d2615faeca24', 'afterSha256': '5940ac82aeb2970db7b143d3dbe4ee0b0509cc30a41a3fb2f1df3cb7722fbb9c'}, {'path': 'apps/web/lib/catalog/ajes-query-cache.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'f7ffea24387f89ac019c7cef149ee0d30f3aed704d19c57d553c97277063c215', 'afterSha256': '683aabe20ff4624814953e93133fbe8e9771d446046773fe27bed638f4e1438f'}, {'path': 'apps/web/lib/catalog/ajes-query.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '62eeb81502bb1d606b61b2d410b86a8ab3dcec8a92b635f01cd721dcf83ac729', 'afterSha256': '3ed88e159948ec0c825f34a7c21bcf92d92faa53dad308e0406383aee07a1191'}, {'path': 'apps/web/lib/catalog/ajes-read-receipt.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '2413f972378270060f490e917e5c7df29746fd10f92c008b045838bb538b183e', 'afterSha256': '9caa4e473d54b2bd14b95846027cb0600428836ccaf2830d1107aec0c776123f'}, {'path': 'apps/web/lib/catalog/ajes-request-diagnostic.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '172d2b0dc343a66d25472841220dfe4db6dfb34f79f53c95d4a553fd2933f8dc', 'afterSha256': '3e40f2495ef523084d6644e1f0d93caec3a4c9f31262c4bae2bf776d3096ae0b'}, {'path': 'apps/web/lib/catalog/filter-scroll.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'f0f8685b9df8c6d81807cad709681842137c32d593f204e29a1e6f8bb3236f8b', 'afterSha256': '011d1800852f3af830a1b7dcd8878ef2e93052fa0f1f9472d2c434c05e8730e2'}, {'path': 'apps/web/lib/catalog/japan-chassis-options.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '1dd49d67e11bd695dcd10f4247d43eb94963dda8b3771d117ef29155a30b0f73'}, {'path': 'apps/web/lib/catalog/offer-metadata.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '99b98616f4ba0f1eb6fa574aa4a900b40d160f6225a293c4bbdf17c5ebe32e45', 'afterSha256': '43c19ce1def163ef3db702237ada1d314b5a3a0c0f12d5a6ddb147d3dce26392'}, {'path': 'apps/web/lib/catalog/social-image.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '07cddc8353a69780a74e2add7851a01909356b7e2fcd5c3c0e7be5f639bde4ac', 'afterSha256': '75c229183c8823bc0564e2c258c2e3fa1c448b7f2c5db3048ed9cc551803fb0d'}, {'path': 'tests/browser/selection-filter-usability-fixture.tsx', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '0795ee757afcac05de69fd6813f601f1339dd5ac4dc7b3d4c863f62d391fe787'}, {'path': 'tests/browser/selection-filter-usability.mjs', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '71812ce0924665a181a24093a237b042b450995dccf6f9d05a34dc44d50a097b'}, {'path': 'tests/browser/selection-navigation-fixture.tsx', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'a352fea93754a02561648d65ab7ae800f1858ca61ee141587588f94404201497'}, {'path': 'tests/browser/selection-navigation.mjs', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'f26d01657cfbfc31a3ed77a4066c144b9e17b4c2c5bad22d16fca5631b0c03b9'}, {'path': 'tests/catalog-filter-scroll.test.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '916b2b75c2815fda0c4f4d9bc7e5a434e3ece2af24b96f54c3c12cee8cca23b0', 'afterSha256': '089c5409a59fcef0c6b978ebe3fed088fdd51cebdd6981aa307dbe7f8ee58a9f'}, {'path': 'tests/dealer-selection-share.test.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'e072ff7204435b66c3177aba4db0992a460e6c6fd32a34ad90f7e162ad3059ee', 'afterSha256': '770a6c74befd1c7376c7ddbafcef8f968670bed8a7036bb64e3851251309903b'}, {'path': 'tests/helpers/selection-social-preview-fixture.mjs', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '7e399f14b3e5601024cff108f86c2e331e54b2729b23ce723b283caea8b002fe', 'afterSha256': '5b601080731fffd85e048ee5e57c5635ea1c589c7f143cbe6e908f6007cd02d1'}, {'path': 'tests/japan-chassis-directory.test.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'a40754c996b7285c4e0c331ffbc592fe46bc4a3f9738cc19c77715d5ce55322b'}]
SELECTION_USABILITY_CODE_FILES = {row['path'] for row in SELECTION_USABILITY_REVIEWED_FILES}
SELECTION_USABILITY_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'selection-usability-source-v1', 'retainedRuntime': '03784d47d85a1e07edfecbb58c6ad8898889cdd3', 'runtimeSha': '1fb5f54ff219af88c59ef3bef20f40825fd2ec56', 'runtimeTree': '13149934c8ed78f578afa9c271c8eb773e14d491', 'runtimeDiffSha256': '4e4ef78ac492f170a7d787f0597e5b36d604e797da4360a3602805cac8b8fe8d', 'manifestSha256': '3a3f5c8fec5d592bbf2f2b62079f42bff7ed78206d35a1f8ac7028198e1af68a', 'files': 36}

# Exact native staff-entry successor; historical usability authority is immutable.
SELECTION_ENTRY_RETAINED = '1fb5f54ff219af88c59ef3bef20f40825fd2ec56'
SELECTION_ENTRY_RETAINED_IMAGE = 'sha256:b5dccf068d69fce0e8d03855f92c9150269a7c91126f42ac18566987889f4442'
SELECTION_ENTRY_REQUIRED_FILES = {
    'apps/web/components/crm/CrmLiveAlerts.tsx',
    'apps/web/components/dealers/DealerSelectionShare.tsx',
    'tests/browser/staff-selection-entry-fixture.tsx',
    'tests/browser/staff-selection-entry.mjs',
}
SELECTION_ENTRY_REVIEWED_FILES = [{'path': 'apps/web/components/crm/CrmLiveAlerts.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'f236cc468c2a29be15bd1045d0fe24d1320c8fb018f246f717cec9cf52a4ae53', 'afterSha256': 'c484185e2ae0d9cdd29888265ac9637245d0a38309035b1aa4ca10a26eb4143c'}, {'path': 'apps/web/components/dealers/DealerSelectionShare.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '2351cb465b4968e878680aadb385b48e243492a2ca2e5a8346c9efe88993c8d8', 'afterSha256': '0b16dfc6b922e7b87c80ae2d4217f18bb2aea9ab0a15d59fa37d7845a0aa72c6'}, {'path': 'tests/browser/staff-selection-entry-fixture.tsx', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'c5f9aba27b3e26d42b7ba4ed1d5a9370322a17c5d575ca324c90c0bdeda1e6bc'}, {'path': 'tests/browser/staff-selection-entry.mjs', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '038b9bbe395b4c29cca5f934ebfab12eef925c33688033e3b619188cf3f87d60'}]
SELECTION_ENTRY_CODE_FILES = {row['path'] for row in SELECTION_ENTRY_REVIEWED_FILES}
SELECTION_ENTRY_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'staff-selection-entry-source-v1', 'retainedRuntime': '1fb5f54ff219af88c59ef3bef20f40825fd2ec56', 'runtimeSha': 'cf1a2c03a1b36a46e7784aed801223fd161279fb', 'runtimeTree': '6f625ea7ef274b0562f917ba4c963b52181a87c2', 'runtimeDiffSha256': '6c0ad219cfd5da4bd2a816b7ea01264dc5462b431668e34435f98a56b4a1f44b', 'manifestSha256': 'f1e4b463dec7a95416150be731e7572ebbb3b50710fdd49c56654bc11fc8f993', 'files': 4}

SHARING_RESTORATION_RETAINED = 'c9f9e7f4a98e78c3ba9a6415f30dbcc2f0a1100f'
SHARING_RESTORATION_RETAINED_IMAGE = 'sha256:45f64992e507bd8dc8a87e30a12cebbf324e10253a1a580be29119d820f6d76c'
SHARING_RESTORATION_REQUIRED_FILES = set(['apps/web/app/(public)/s/[token]/page.tsx', 'apps/web/app/(public)/s/[token]/route.ts', 'apps/web/components/catalog/InlineOfferParameters.tsx', 'apps/web/components/catalog/ShareLinkButton.tsx', 'apps/web/components/dealers/DealerSelectionShare.tsx', 'apps/web/lib/catalog/offer-share.ts', 'apps/web/lib/catalog/short-share-document.ts', 'apps/web/lib/catalog/short-share-page.ts', 'apps/web/lib/catalog/short-share.ts', 'apps/web/lib/dealers/selection-clipboard.ts', 'tests/browser/dealer-selection-share-fallback.mjs', 'tests/browser/dealer-selection.mjs', 'tests/browser/offer-share-fixture.tsx', 'tests/browser/offer-share.mjs', 'tests/browser/selection-social-preview.mjs', 'tests/catalog-reference-share-context.test.ts', 'tests/dealer-selection-clipboard.test.ts', 'tests/dealer-selection-share.test.ts', 'tests/helpers/selection-social-preview-fixture.mjs', 'tests/offer-share.test.ts', 'tests/selection-social-preview.test.ts', 'tests/short-share.test.ts'])
SHARING_RESTORATION_REVIEWED_FILES = [{'path': 'apps/web/app/(public)/s/[token]/page.tsx', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'e7c009b4814116712479069d204c21ece65ce40d9b4fd6f5fc9f836c5671d483'}, {'path': 'apps/web/app/(public)/s/[token]/route.ts', 'beforeMode': '100644', 'beforeSha256': '9ad303a6d14a882b490a5560904a2f3575745dc7b283a8dfef1a5a218855cb83', 'afterMode': None, 'afterSha256': None}, {'path': 'apps/web/components/catalog/InlineOfferParameters.tsx', 'beforeMode': '100644', 'beforeSha256': 'fdaaa06036f52e690013fb5313e4bd0d89f9c08d55223ce3749d128be0cb50b5', 'afterMode': '100644', 'afterSha256': 'e19312fb46af5f7e28466e521ba905607dfc0514b660fc4824198c876ce0ac94'}, {'path': 'apps/web/components/catalog/ShareLinkButton.tsx', 'beforeMode': '100644', 'beforeSha256': '3eabe16d87c6a6f36d4f541abed2051dffb2dcf590e935fdb7b544d6e7b9d542', 'afterMode': '100644', 'afterSha256': '325e599b9bb0f6d7c86f36457f720970521e43a9bf4a712b0c5a96635b50b7a4'}, {'path': 'apps/web/components/dealers/DealerSelectionShare.tsx', 'beforeMode': '100644', 'beforeSha256': 'dae25fc22167ede9fd1a4ebc51e1804453711105ad1d79181cdbe04ba14fc95a', 'afterMode': '100644', 'afterSha256': 'a5eb9d3b5ab115b8c45baa3fb0df7a789caf070aec992ff865ad881d2db2d3e6'}, {'path': 'apps/web/lib/catalog/offer-share.ts', 'beforeMode': '100644', 'beforeSha256': '8095d32b5c15b7dac38f626b121a371d2bf0ce9d0b1cf034f8981a76eb4ce20e', 'afterMode': '100644', 'afterSha256': 'e1152aa4a50f4373bd006a3d2d96b7faa3f79a9530eb4867451327470cf60081'}, {'path': 'apps/web/lib/catalog/short-share-document.ts', 'beforeMode': '100644', 'beforeSha256': 'b2e810b1653d62af3f2d908f7fbb53f67f7e26f41553feb3b28f006c91a4ef84', 'afterMode': None, 'afterSha256': None}, {'path': 'apps/web/lib/catalog/short-share-page.ts', 'beforeMode': '100644', 'beforeSha256': '6c9704205d2968d6b927e64cf58cfc19bb41eaccb0543d9e2d2b507d5ef6f629', 'afterMode': None, 'afterSha256': None}, {'path': 'apps/web/lib/catalog/short-share.ts', 'beforeMode': '100644', 'beforeSha256': 'afebd612bf0866db4d4f3917dd41d3f1f2331f0d793b21154f2a8b90758a966a', 'afterMode': '100644', 'afterSha256': 'a20c4be26cef93097fc69772ba5cd549e7b00306860804b82bb5aaac44dfcbe5'}, {'path': 'apps/web/lib/dealers/selection-clipboard.ts', 'beforeMode': '100644', 'beforeSha256': 'fe1d643a661564add722cea368cf1bcdb97e2639d43742db4157c60daa12ae2a', 'afterMode': '100644', 'afterSha256': '396e110fb9eaec333796692232725cb288806ddf53393a49a86bf5f81efbf064'}, {'path': 'tests/browser/dealer-selection-share-fallback.mjs', 'beforeMode': '100644', 'beforeSha256': 'c70546a05995fc4f5e11f723f1bcde970dc4566ce2ad8f34ad7ad9ec85b6bac8', 'afterMode': '100644', 'afterSha256': 'a0fc5f37a83b8dedfc46b4232d6445217d6ec24cb77c1598fe13eba359c69fd4'}, {'path': 'tests/browser/dealer-selection.mjs', 'beforeMode': '100644', 'beforeSha256': '071ce8861f81c56b54644bfd1a813fe561b507c8f944a8785ce1e1d5a0bf5a37', 'afterMode': '100644', 'afterSha256': '65c0c5800c1578262d9d8ec561e0482847892b0458e270b7037dde6d0d706051'}, {'path': 'tests/browser/offer-share-fixture.tsx', 'beforeMode': '100644', 'beforeSha256': '78fb292123985f080f2f6283ba7b08bd03987c24bceab1a840abfefef1217c61', 'afterMode': '100644', 'afterSha256': '0270023b043823e701618739a62decb7fca991baa7ba4ab52edeb404abe5795c'}, {'path': 'tests/browser/offer-share.mjs', 'beforeMode': '100644', 'beforeSha256': '4010f006b66a8d291860898d34a1772878da897da691b413c7a91af10978b606', 'afterMode': '100644', 'afterSha256': '49cafc065ce5298d359a286e370ca96439e48554079ef5525e609ce76f7a9fe6'}, {'path': 'tests/browser/selection-social-preview.mjs', 'beforeMode': '100644', 'beforeSha256': 'e0a079e74d44bbfea3c42a1b466fa60395e13fa8dfe587895b826c7a226f120b', 'afterMode': '100644', 'afterSha256': '27038bd7b48566bcb678abcc98f00d1bb3ce3d51e82e2b9f67f799352f424c97'}, {'path': 'tests/catalog-reference-share-context.test.ts', 'beforeMode': '100644', 'beforeSha256': '1f3c82aa5e8d37f7ad82a65cb67d74f79f075e2c92497b99803a832020aa7e5a', 'afterMode': '100644', 'afterSha256': '5e19928fc1920261adc3a1dd6ceae5fb2d5f55bf4d1b46cac714ab7089a3d80c'}, {'path': 'tests/dealer-selection-clipboard.test.ts', 'beforeMode': '100644', 'beforeSha256': '27a08a8cf5f2ba802864ece2ffd3f0a9df83c8199f00c3a649a0e4ee979216cc', 'afterMode': '100644', 'afterSha256': '1d79223cd773913298cc33bdea56c822f0055938cff51b28775f30e8bf89b663'}, {'path': 'tests/dealer-selection-share.test.ts', 'beforeMode': '100644', 'beforeSha256': '86d13fac396914039a3b6c494a4ab216522cfa52e13b6159362841143b8bafc3', 'afterMode': '100644', 'afterSha256': 'e072ff7204435b66c3177aba4db0992a460e6c6fd32a34ad90f7e162ad3059ee'}, {'path': 'tests/helpers/selection-social-preview-fixture.mjs', 'beforeMode': '100644', 'beforeSha256': '9777daf374310dd3a151f88902c47f47c157213810797396c229d967e752fa15', 'afterMode': '100644', 'afterSha256': '7e399f14b3e5601024cff108f86c2e331e54b2729b23ce723b283caea8b002fe'}, {'path': 'tests/offer-share.test.ts', 'beforeMode': '100644', 'beforeSha256': 'aabb635f6d1b0fcc3fbf745e6effe042ea7a559ca0a06e0fa7a912432881a26d', 'afterMode': '100644', 'afterSha256': 'fdf5a17eb48d1d4e96f0dca77bfdf3cad546d376f3aa551c50b16f291b5c2aa3'}, {'path': 'tests/selection-social-preview.test.ts', 'beforeMode': '100644', 'beforeSha256': '54777a5b2b0fde8797672f6fc1706d7cbeb371e7edcc8261deda4c270fe7b458', 'afterMode': '100644', 'afterSha256': 'e83feedbab0cece526d0e0278b065cec60a4153226aa36148946d8c681440d81'}, {'path': 'tests/short-share.test.ts', 'beforeMode': '100644', 'beforeSha256': '19a002fe9b1ada17f894885ff7a332ace30dd29f9e8718adb33223387191503d', 'afterMode': '100644', 'afterSha256': '27e8cfc62f3f4c9cc2b69be752d9b18d5d87569b08fc5cedf7c74a2d9b58fdf3'}]
SHARING_RESTORATION_CODE_FILES = {row['path'] for row in SHARING_RESTORATION_REVIEWED_FILES}
SHARING_RESTORATION_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'sharing-restoration-source-v1', 'retainedRuntime': 'c9f9e7f4a98e78c3ba9a6415f30dbcc2f0a1100f', 'runtimeSha': '03784d47d85a1e07edfecbb58c6ad8898889cdd3', 'runtimeTree': 'e9edb150789f4588e80d476d99f7cc98743cb0a8', 'runtimeDiffSha256': '3b88ff6d715448c69556e74cdfee97df920b88fe5ca7366506148a505cd002af', 'manifestSha256': 'fa386b56bc9e4d37892a7a18f8a0178bd7c17b67fe52fc4584974978b03b73b2', 'files': 22}


# Exact additive chassis reliability successor. Native source binding is required.
JAPAN_CHASSIS_RELIABILITY_RETAINED = 'cf1a2c03a1b36a46e7784aed801223fd161279fb'
JAPAN_CHASSIS_RELIABILITY_RETAINED_IMAGE = 'sha256:00f48577c52c64a707b49b574e127e1eabf755bc1ebaee117a431c0bb026e23b'
JAPAN_CHASSIS_RELIABILITY_REQUIRED_FILES = {
    'apps/web/components/catalog/CatalogCard.tsx',
    'apps/web/components/catalog/CatalogChassisContext.tsx',
    'apps/web/components/catalog/CatalogChassisSelect.tsx',
    'apps/web/components/catalog/CatalogSelectionContext.tsx',
    'apps/web/lib/catalog/ajes-chassis-directory.ts',
    'apps/web/lib/catalog/ajes-chassis-protocol.ts',
    'apps/web/lib/catalog/japan-observed-chassis.ts',
    'tests/browser/japan-chassis-reliability-fixture.tsx',
    'tests/browser/japan-chassis-reliability.mjs',
    'tests/japan-chassis-corpus.test.ts',
    'tests/japan-chassis-directory.test.ts',
    'tests/japan-chassis-route-integration.test.ts',
    'tests/japan-observed-chassis.test.ts',
}
JAPAN_CHASSIS_RELIABILITY_REVIEWED_FILES = [{'path': 'apps/web/components/catalog/CatalogCard.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'f8fbf12cae608c858526c9090f9f97540fb90adf5f7e5b613f9b00e337c8eff7', 'afterSha256': '0087df24ecb3bfc44a295c44ceaa7fc481ddbe10ee3d11cd8cc219cb1718a783'}, {'path': 'apps/web/components/catalog/CatalogChassisContext.tsx', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '2be6ee1f0a12c6ef53b57f04722c2f7510ab6921e734f2afcf226a5e159903e4'}, {'path': 'apps/web/components/catalog/CatalogChassisSelect.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '602f03d5bce780055c8413b225e179c452ab1552056bdd7e88d81aed86c2a163', 'afterSha256': '5d18a436c19abee6bc3ca0c91a79751109c797ee83543cf60fdb3378c8406d06'}, {'path': 'apps/web/components/catalog/CatalogSelectionContext.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '84cb22329e7c9f5ebd5941ba52a0abc43246b04f0da7b152393fa28697d07458', 'afterSha256': 'b00d3bedc048f348e8499afbb9e8084b5524abe82f86350f3a645b57f032236e'}, {'path': 'apps/web/lib/catalog/ajes-chassis-directory.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '3e148cb956e94deec7c7407d61b02693764c80633b2e015b4f79ed6ad8131b6b', 'afterSha256': 'bdf08a5497c0d47c72d49b67e12a102a437944b73867c437839051156313ddc7'}, {'path': 'apps/web/lib/catalog/ajes-chassis-protocol.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '42c59cdf4454620ade2a96381ab97915c058039bf3a8af24634346cd9f7afae0', 'afterSha256': 'c3271116358cb330fe55365343de21102d1f396459a43d122e5c59ac18597168'}, {'path': 'apps/web/lib/catalog/japan-observed-chassis.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'b365b9c0d12dc82df29170a05fef812554d9efe3b991fd6b2b897aa0d4491236'}, {'path': 'tests/browser/japan-chassis-reliability-fixture.tsx', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'bef179ddecf512687acbd955dc7e1df9c8caccd1c7447bdb89b67c0291d12ca2'}, {'path': 'tests/browser/japan-chassis-reliability.mjs', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '958d249878237f484fdff9759e000cbae5c81139d81fc3af0375dc7802e18ea7'}, {'path': 'tests/japan-chassis-corpus.test.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '38126b0d5592315fdd6eab38f8ed7135f1195343b3d2fb60f4ed93bf242c5bae'}, {'path': 'tests/japan-chassis-directory.test.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'a40754c996b7285c4e0c331ffbc592fe46bc4a3f9738cc19c77715d5ce55322b', 'afterSha256': '567a3a8c069bfebadb707cb7ef572a01fc37cc64eda1d4b56b07b875ab80a4bc'}, {'path': 'tests/japan-chassis-route-integration.test.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '3bf1832ae68a852fa1a24a6ac5ce022bb37660ac56bd088e43989dfe1256ecbf'}, {'path': 'tests/japan-observed-chassis.test.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'd2540815668448c84cc79b108b6325c17c21b4fc44caef8866b3444e65c2bb6f'}]
JAPAN_CHASSIS_RELIABILITY_CODE_FILES = {row['path'] for row in JAPAN_CHASSIS_RELIABILITY_REVIEWED_FILES}
JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'japan-chassis-reliability-source-v1', 'retainedRuntime': 'cf1a2c03a1b36a46e7784aed801223fd161279fb', 'runtimeSha': 'c07ba29700736c43514b655d79581a0603f85c0a', 'runtimeTree': 'beea34169a78a6e2329c01cb5751b521ec537a15', 'runtimeDiffSha256': '572b8f5fa7bf25f23d9c218236a1433c8ed148f508157fa0afccb600c9d2ea79', 'manifestSha256': '5bc8ce6f69e7cf7aae5ccd53cd486f197f0ef09cd5a87ba0e75e8a3d5207352f', 'files': 13}

# Additive native bindings; the accepted predecessor and all historical profiles remain frozen.
JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED = 'cf1a2c03a1b36a46e7784aed801223fd161279fb'
JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED_IMAGE = 'sha256:00f48577c52c64a707b49b574e127e1eabf755bc1ebaee117a431c0bb026e23b'
JAPAN_CHASSIS_SOURCE_RECOVERY_REQUIRED_FILES = {
    'apps/web/components/catalog/CatalogCard.tsx',
    'apps/web/components/catalog/CatalogChassisContext.tsx',
    'apps/web/components/catalog/CatalogChassisSelect.tsx',
    'apps/web/components/catalog/CatalogSelectionContext.tsx',
    'apps/web/lib/catalog/ajes-chassis-directory.ts',
    'apps/web/lib/catalog/ajes-chassis-parser.ts',
    'apps/web/lib/catalog/ajes-chassis-protocol.ts',
    'apps/web/lib/catalog/ajes-client.ts',
    'apps/web/lib/catalog/ajes-read-receipt.ts',
    'apps/web/lib/catalog/ajes-request-diagnostic.ts',
    'apps/web/lib/catalog/japan-observed-chassis.ts',
    'tests/browser/japan-chassis-reliability-fixture.tsx',
    'tests/browser/japan-chassis-reliability.mjs',
    'tests/japan-chassis-corpus.test.ts',
    'tests/japan-chassis-directory.test.ts',
    'tests/japan-chassis-parser.test.ts',
    'tests/japan-chassis-route-integration.test.ts',
    'tests/japan-observed-chassis.test.ts',
}
JAPAN_CHASSIS_SOURCE_RECOVERY_REVIEWED_FILES = [{'path': 'apps/web/components/catalog/CatalogCard.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'f8fbf12cae608c858526c9090f9f97540fb90adf5f7e5b613f9b00e337c8eff7', 'afterSha256': '0087df24ecb3bfc44a295c44ceaa7fc481ddbe10ee3d11cd8cc219cb1718a783'}, {'path': 'apps/web/components/catalog/CatalogChassisContext.tsx', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '2be6ee1f0a12c6ef53b57f04722c2f7510ab6921e734f2afcf226a5e159903e4'}, {'path': 'apps/web/components/catalog/CatalogChassisSelect.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '602f03d5bce780055c8413b225e179c452ab1552056bdd7e88d81aed86c2a163', 'afterSha256': '5d18a436c19abee6bc3ca0c91a79751109c797ee83543cf60fdb3378c8406d06'}, {'path': 'apps/web/components/catalog/CatalogSelectionContext.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '84cb22329e7c9f5ebd5941ba52a0abc43246b04f0da7b152393fa28697d07458', 'afterSha256': 'b00d3bedc048f348e8499afbb9e8084b5524abe82f86350f3a645b57f032236e'}, {'path': 'apps/web/lib/catalog/ajes-chassis-directory.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '3e148cb956e94deec7c7407d61b02693764c80633b2e015b4f79ed6ad8131b6b', 'afterSha256': 'bdf08a5497c0d47c72d49b67e12a102a437944b73867c437839051156313ddc7'}, {'path': 'apps/web/lib/catalog/ajes-chassis-parser.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'fdcf3a60da66ce8a6b8174bed101b25d2a058b0b4c0d9c87fe4a5eb2ffc9c318'}, {'path': 'apps/web/lib/catalog/ajes-chassis-protocol.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '42c59cdf4454620ade2a96381ab97915c058039bf3a8af24634346cd9f7afae0', 'afterSha256': '9e954ea1678361c404fca887c38e023174e81b3d40d7a757278a17c1287597df'}, {'path': 'apps/web/lib/catalog/ajes-client.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '5940ac82aeb2970db7b143d3dbe4ee0b0509cc30a41a3fb2f1df3cb7722fbb9c', 'afterSha256': '0ee3e9fe0ef6d534ddf6f1cf583d97b130bdcbb72c30374bd295008852532c11'}, {'path': 'apps/web/lib/catalog/ajes-read-receipt.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '9caa4e473d54b2bd14b95846027cb0600428836ccaf2830d1107aec0c776123f', 'afterSha256': 'f4c1ed44d58476072e10f83031424e4677538572ae032e4eded0188eaa489b41'}, {'path': 'apps/web/lib/catalog/ajes-request-diagnostic.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '3e40f2495ef523084d6644e1f0d93caec3a4c9f31262c4bae2bf776d3096ae0b', 'afterSha256': 'b762e9c9f1f24fdbcb81a9c0a225d9a385bce03a90acc8b0c9a8c1fb15210150'}, {'path': 'apps/web/lib/catalog/japan-observed-chassis.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'b365b9c0d12dc82df29170a05fef812554d9efe3b991fd6b2b897aa0d4491236'}, {'path': 'tests/browser/japan-chassis-reliability-fixture.tsx', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'bef179ddecf512687acbd955dc7e1df9c8caccd1c7447bdb89b67c0291d12ca2'}, {'path': 'tests/browser/japan-chassis-reliability.mjs', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '958d249878237f484fdff9759e000cbae5c81139d81fc3af0375dc7802e18ea7'}, {'path': 'tests/japan-chassis-corpus.test.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '38126b0d5592315fdd6eab38f8ed7135f1195343b3d2fb60f4ed93bf242c5bae'}, {'path': 'tests/japan-chassis-directory.test.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'a40754c996b7285c4e0c331ffbc592fe46bc4a3f9738cc19c77715d5ce55322b', 'afterSha256': 'b5a9f3cc7e2ef3075a560475a33a2fb7b8b3041789d24a12779a6a7899fe8d02'}, {'path': 'tests/japan-chassis-parser.test.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '88d961da5b46a07de6ac2f3cb194d306d430e15219cc6b5c7ad35ac43530372e'}, {'path': 'tests/japan-chassis-route-integration.test.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'a64a31ed23903b53400739ab6c9879a58e4ea73031a3c9203f092518d568d21b'}, {'path': 'tests/japan-observed-chassis.test.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'd2540815668448c84cc79b108b6325c17c21b4fc44caef8866b3444e65c2bb6f'}]
JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_FILES = {row['path'] for row in JAPAN_CHASSIS_SOURCE_RECOVERY_REVIEWED_FILES}
JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'japan-chassis-source-recovery-source-v1', 'retainedRuntime': 'cf1a2c03a1b36a46e7784aed801223fd161279fb', 'runtimeSha': '4aa3867f83b1866d1f5f196c5cf9117d80b94103', 'runtimeTree': '725e43f6d594c4b811cc8c168d5200397c27be83', 'runtimeDiffSha256': 'a3e84c7d410d0e820c856ef0043075405de0a165e6d32f3af5f9245258c93011', 'manifestSha256': 'cb7cf4a461a9d96118eddc55871dbc5307d80cb44d58b68f4e950b01ebe0b224', 'files': 18}

JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED = 'cf1a2c03a1b36a46e7784aed801223fd161279fb'
JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE = 'sha256:00f48577c52c64a707b49b574e127e1eabf755bc1ebaee117a431c0bb026e23b'
JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REQUIRED_FILES = set(['apps/web/components/catalog/CatalogCard.tsx', 'apps/web/components/catalog/CatalogChassisContext.tsx', 'apps/web/components/catalog/CatalogChassisSelect.tsx', 'apps/web/components/catalog/CatalogSelectionContext.tsx', 'apps/web/lib/catalog/ajes-chassis-directory.ts', 'apps/web/lib/catalog/ajes-chassis-parser.ts', 'apps/web/lib/catalog/ajes-chassis-protocol.ts', 'apps/web/lib/catalog/ajes-client.ts', 'apps/web/lib/catalog/ajes-read-receipt.ts', 'apps/web/lib/catalog/ajes-request-diagnostic.ts', 'apps/web/lib/catalog/japan-observed-chassis.ts', 'tests/ajes-catalog-progressive.test.ts', 'tests/browser/japan-chassis-reliability-fixture.tsx', 'tests/browser/japan-chassis-reliability.mjs', 'tests/japan-chassis-corpus.test.ts', 'tests/japan-chassis-directory.test.ts', 'tests/japan-chassis-parser.test.ts', 'tests/japan-chassis-route-integration.test.ts', 'tests/japan-observed-chassis.test.ts'])
JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REVIEWED_FILES = [{'path': 'apps/web/components/catalog/CatalogCard.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'f8fbf12cae608c858526c9090f9f97540fb90adf5f7e5b613f9b00e337c8eff7', 'afterSha256': '0087df24ecb3bfc44a295c44ceaa7fc481ddbe10ee3d11cd8cc219cb1718a783'}, {'path': 'apps/web/components/catalog/CatalogChassisContext.tsx', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '2be6ee1f0a12c6ef53b57f04722c2f7510ab6921e734f2afcf226a5e159903e4'}, {'path': 'apps/web/components/catalog/CatalogChassisSelect.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '602f03d5bce780055c8413b225e179c452ab1552056bdd7e88d81aed86c2a163', 'afterSha256': '5d18a436c19abee6bc3ca0c91a79751109c797ee83543cf60fdb3378c8406d06'}, {'path': 'apps/web/components/catalog/CatalogSelectionContext.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '84cb22329e7c9f5ebd5941ba52a0abc43246b04f0da7b152393fa28697d07458', 'afterSha256': 'b00d3bedc048f348e8499afbb9e8084b5524abe82f86350f3a645b57f032236e'}, {'path': 'apps/web/lib/catalog/ajes-chassis-directory.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '3e148cb956e94deec7c7407d61b02693764c80633b2e015b4f79ed6ad8131b6b', 'afterSha256': 'bdf08a5497c0d47c72d49b67e12a102a437944b73867c437839051156313ddc7'}, {'path': 'apps/web/lib/catalog/ajes-chassis-parser.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'fdcf3a60da66ce8a6b8174bed101b25d2a058b0b4c0d9c87fe4a5eb2ffc9c318'}, {'path': 'apps/web/lib/catalog/ajes-chassis-protocol.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '42c59cdf4454620ade2a96381ab97915c058039bf3a8af24634346cd9f7afae0', 'afterSha256': '9e954ea1678361c404fca887c38e023174e81b3d40d7a757278a17c1287597df'}, {'path': 'apps/web/lib/catalog/ajes-client.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '5940ac82aeb2970db7b143d3dbe4ee0b0509cc30a41a3fb2f1df3cb7722fbb9c', 'afterSha256': '0ee3e9fe0ef6d534ddf6f1cf583d97b130bdcbb72c30374bd295008852532c11'}, {'path': 'apps/web/lib/catalog/ajes-read-receipt.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '9caa4e473d54b2bd14b95846027cb0600428836ccaf2830d1107aec0c776123f', 'afterSha256': 'f4c1ed44d58476072e10f83031424e4677538572ae032e4eded0188eaa489b41'}, {'path': 'apps/web/lib/catalog/ajes-request-diagnostic.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '3e40f2495ef523084d6644e1f0d93caec3a4c9f31262c4bae2bf776d3096ae0b', 'afterSha256': 'b762e9c9f1f24fdbcb81a9c0a225d9a385bce03a90acc8b0c9a8c1fb15210150'}, {'path': 'apps/web/lib/catalog/japan-observed-chassis.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'b365b9c0d12dc82df29170a05fef812554d9efe3b991fd6b2b897aa0d4491236'}, {'path': 'tests/ajes-catalog-progressive.test.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'c6879e080911f1305ab01feb7227eb0ad4fb477933b69a48ef626588a5e177b2', 'afterSha256': 'e82833c018df8cb666d2b71d0cd27a4701e133112e2eb5c6a596137e29589b7f'}, {'path': 'tests/browser/japan-chassis-reliability-fixture.tsx', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'bef179ddecf512687acbd955dc7e1df9c8caccd1c7447bdb89b67c0291d12ca2'}, {'path': 'tests/browser/japan-chassis-reliability.mjs', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '958d249878237f484fdff9759e000cbae5c81139d81fc3af0375dc7802e18ea7'}, {'path': 'tests/japan-chassis-corpus.test.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '38126b0d5592315fdd6eab38f8ed7135f1195343b3d2fb60f4ed93bf242c5bae'}, {'path': 'tests/japan-chassis-directory.test.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'a40754c996b7285c4e0c331ffbc592fe46bc4a3f9738cc19c77715d5ce55322b', 'afterSha256': 'b5a9f3cc7e2ef3075a560475a33a2fb7b8b3041789d24a12779a6a7899fe8d02'}, {'path': 'tests/japan-chassis-parser.test.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '88d961da5b46a07de6ac2f3cb194d306d430e15219cc6b5c7ad35ac43530372e'}, {'path': 'tests/japan-chassis-route-integration.test.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'a64a31ed23903b53400739ab6c9879a58e4ea73031a3c9203f092518d568d21b'}, {'path': 'tests/japan-observed-chassis.test.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'd2540815668448c84cc79b108b6325c17c21b4fc44caef8866b3444e65c2bb6f'}]
JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_FILES = {row['path'] for row in JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REVIEWED_FILES}
JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'japan-chassis-fixture-compatibility-source-v1', 'retainedRuntime': 'cf1a2c03a1b36a46e7784aed801223fd161279fb', 'runtimeSha': '1b7b6e655026b840f0ed9e1947c60bfd8218c9b4', 'runtimeTree': '439789eb36ef69d88f471f4bef110c084d393e5a', 'runtimeDiffSha256': '223e50b897ea5d9cb32b854fc2b8651418d84aaef442eabd5db2cb3eeb76ae21', 'manifestSha256': '324230428ee6b1a5f585721162c7b95cb0ac4fb4184a63ae172d45bdfc7c1951', 'files': 19}


JAPAN_CHASSIS_PUBLIC_DTO_RETAINED = '1b7b6e655026b840f0ed9e1947c60bfd8218c9b4'
JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE = 'sha256:b3b80497bfeae86ee3bae64416121e3dbda4463336b7af0164fa2160cdce57bf'
JAPAN_CHASSIS_PUBLIC_DTO_REQUIRED_FILES = {'apps/web/lib/catalog/japan-observed-chassis.ts', 'apps/web/lib/catalog/storage.ts', 'apps/web/lib/catalog/types.ts', 'tests/browser/dealer-selection.mjs', 'tests/browser/japan-chassis-reliability-fixture.tsx', 'tests/browser/japan-chassis-reliability.mjs', 'tests/helpers/japan-chassis-public-offers.ts', 'tests/japan-observed-chassis.test.ts'}
JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES = [{'path': 'apps/web/lib/catalog/japan-observed-chassis.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'b365b9c0d12dc82df29170a05fef812554d9efe3b991fd6b2b897aa0d4491236', 'afterSha256': 'e9f231c700cab9f524ae6c47b1cbb428aa9b9dcdf57c7c6435337d60a27ef9ce'}, {'path': 'apps/web/lib/catalog/storage.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '8fc413c77b2141689791ce8155b04db476981a118a65c3d3f98a855181523e74', 'afterSha256': 'c870c5df287bba315a20bd6a195ff3e4b74b233e6ca6428db9c643c5c5d7a587'}, {'path': 'apps/web/lib/catalog/types.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'bdc269049056adbe000190ba49f673e155f5407822de8251b217ae23d1751f16', 'afterSha256': 'd9e3a5de98aaaa9a4fc2c0665123ad100b1ec36bbe179401fd5189eb6b4199b9'}, {'path': 'tests/browser/dealer-selection.mjs', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '65c0c5800c1578262d9d8ec561e0482847892b0458e270b7037dde6d0d706051', 'afterSha256': 'b8f69a3635fdfb26fe9a1b48fb0191a2252a0985ccdd8eb5a83b5fcfaf2d58c3'}, {'path': 'tests/browser/japan-chassis-reliability-fixture.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'bef179ddecf512687acbd955dc7e1df9c8caccd1c7447bdb89b67c0291d12ca2', 'afterSha256': 'cc4c7a2fc9a7dd3d17be78218cd727d3c8832d060c4639c695c1f2a29c6f800b'}, {'path': 'tests/browser/japan-chassis-reliability.mjs', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '958d249878237f484fdff9759e000cbae5c81139d81fc3af0375dc7802e18ea7', 'afterSha256': 'aaa6cbaa53e3b6606c14708ceeb73e5df60ee6ce9f80f18e41592d98dd1627c7'}, {'path': 'tests/helpers/japan-chassis-public-offers.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'a196c24227c9603f461947fb2214c944ef0246c1912598f07e49432e6fa01c37'}, {'path': 'tests/japan-observed-chassis.test.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'd2540815668448c84cc79b108b6325c17c21b4fc44caef8866b3444e65c2bb6f', 'afterSha256': '752527fff343a0f9bf03b0a7ed8a512e3ed6a41674ecabe990cf3957922896cf'}]
JAPAN_CHASSIS_PUBLIC_DTO_CODE_FILES = {row['path'] for row in JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES}
JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'japan-chassis-public-dto-source-v1', 'retainedRuntime': '1b7b6e655026b840f0ed9e1947c60bfd8218c9b4', 'runtimeSha': '69b4e127f79fd0428259a26bf9f84c42ebe91ce3', 'runtimeTree': '054f28f3b1675f9d2e5876d428269a0a58b62aa5', 'runtimeDiffSha256': 'd146867defcf1cd915497ea09adb8f59b0a4fa26c6ccc0384ba093932f6fbb5b', 'manifestSha256': '0e2646b585c2d5bf6576ed3f7a938c8577e8f60392601c4c277cd13692f0d26f', 'files': 8}

# Exact detail/filter successor; release96 run47036355498 accepted the retained image.
# Frozen audit SHA256: 0ead73251cdbc0f52cdecc20fe0e43d41ce43f2d026f203c478d458a652dd746.
JAPAN_DETAIL_FILTER_STABILITY_RETAINED = '69b4e127f79fd0428259a26bf9f84c42ebe91ce3'
JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE = 'sha256:13e8e88602d0d72d5dcafb74c960c09435175f0bef03f010604c9a45fce82321'
JAPAN_DETAIL_FILTER_STABILITY_REQUIRED_FILES = {'apps/web/components/layout/OverlayBackHistory.tsx', 'apps/web/lib/catalog/offer-url.ts', 'tests/offer-url-ajes-identity.test.ts', 'tests/browser/catalog-filter-persistence.mjs', 'apps/web/lib/catalog/ajes-client.ts', 'tests/ajes-empty-detail-validation.test.ts', 'apps/web/components/catalog/CatalogFilterDisclosure.tsx', 'tests/browser/catalog-filter-persistence-fixture.tsx', 'apps/web/app/(public)/layout.tsx', 'apps/web/components/catalog/CatalogFilters.tsx'}
JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES = [{'path': 'apps/web/app/(public)/layout.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'f211fde009e183c7121b0fe3f43de752dc48dd3d2bd4921912eed0d06d13aeba', 'afterSha256': 'ec62ffc260c02b0ece7319c054df89d0db56e509927117e632424901101c72e3'}, {'path': 'apps/web/components/catalog/CatalogFilterDisclosure.tsx', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '585c4bc9a86f2e284b6b90f2bc79f16e9ae11b54ca4a40b43591cab4f7e7cbeb'}, {'path': 'apps/web/components/catalog/CatalogFilters.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'bfe6a08ac9748b2a3d56c2a495404d4a10606d7393b0b5701ecf7a927fe67376', 'afterSha256': 'ca5e5259f8bd650a2fb1a26dd9ab4355051bf15851b4bc366360dac319c298ca'}, {'path': 'apps/web/components/layout/OverlayBackHistory.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '184ec9a22b24c2c4bc95f3318c462a381d5ea88c819673cc6f110ae765a120fd', 'afterSha256': 'bf5f32504b5b739c291fe0d466d3d73e25d465de2b66bb515b9835ca2d7ebdd9'}, {'path': 'apps/web/lib/catalog/ajes-client.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '0ee3e9fe0ef6d534ddf6f1cf583d97b130bdcbb72c30374bd295008852532c11', 'afterSha256': 'd7e4bb0461dd6b20f2aef0e0df37284697364945744346e37e8181a29bdb8a5c'}, {'path': 'apps/web/lib/catalog/offer-url.ts', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '6da86177f5a39dc247ed6c91e91437f38370a9cefbd6ae0195763b8e42bc9161', 'afterSha256': '19112119de5e63ba2325252f55ac98b9f6b4b44c40f5dad499c3f06d157166de'}, {'path': 'tests/ajes-empty-detail-validation.test.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': 'ab46689c6120d320cf49ddf13a1ef202f67399ac6e735eb1b074a317cf9088ad'}, {'path': 'tests/browser/catalog-filter-persistence-fixture.tsx', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '82061977bed37e6f60b1577f80261672db2456a81032a0602eb07eae46befc73'}, {'path': 'tests/browser/catalog-filter-persistence.mjs', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '0a6d01c65b611723eb0a2cc37c4b9e09266ce11155afac754b6927f55274aca7'}, {'path': 'tests/offer-url-ajes-identity.test.ts', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '04b74d69a8f94a7160bccaddc9eaa4fa18b3a067e68a58c7f46448288a77b78d'}]
JAPAN_DETAIL_FILTER_STABILITY_CODE_FILES = {row['path'] for row in JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES}
JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'japan-detail-filter-stability-source-v1', 'retainedRuntime': '69b4e127f79fd0428259a26bf9f84c42ebe91ce3', 'runtimeSha': '7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622', 'runtimeTree': 'f655925c5fca276b87e57b41b431a0586bf68d0a', 'runtimeDiffSha256': 'e461902d41c1395a6f7f5a54fe10961ed638a309da4d1813e4c87b5726b6b53b', 'manifestSha256': 'c04a1d0de2e8aea4bf37fb286496ef1e4b4f05eb0ae4ca5b178b82f5e51129e6', 'files': 10}


# Exact UI-only successor of accepted release97. Unbound placeholders fail closed.
CATALOG_FILTER_CONTROLS_UI_RETAINED = '7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622'
CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE = 'sha256:214db439c58f4dd7b7ac649c408fad142adbaa23c5f2293c8f05ec0205c31227'
CATALOG_FILTER_CONTROLS_UI_REQUIRED_FILES = set(['apps/web/components/catalog/CatalogFilterUiEnhancer.tsx', 'apps/web/components/catalog/CatalogFilters.tsx', 'apps/web/components/catalog/VehicleModelSearch.tsx', 'apps/web/components/catalog/catalog-sidebar.css', 'tests/browser/catalog-filter-controls-fixture.tsx', 'tests/browser/catalog-filter-controls.mjs', 'tests/browser/model-search-controls.mjs', 'tests/browser/model-suggestions.mjs'])
CATALOG_FILTER_CONTROLS_UI_REVIEWED_FILES = [{'path': 'apps/web/components/catalog/CatalogFilterUiEnhancer.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '5b7d76a4f9072f2e6e3b8821fd039192aa3cbc78dd32c7ec016924dc668269de', 'afterSha256': '4cf4f590d4eff8aaccba34625a6aa23ceaed10c3c13e106da1b8339c35883f54'}, {'path': 'apps/web/components/catalog/CatalogFilters.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'ca5e5259f8bd650a2fb1a26dd9ab4355051bf15851b4bc366360dac319c298ca', 'afterSha256': 'c38c0880ab8643662babe19e0c0df1b2021c2b6daff4e52593b7d8fb9fadafcd'}, {'path': 'apps/web/components/catalog/VehicleModelSearch.tsx', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'e99063b42e93443ec39196e9a3ee13d8920458b9d2105a135e4402af31ff18e6', 'afterSha256': 'ae143501a90ba7c21fc93d4be779226c1faf55e7c2b80b090b95ffde7ec3a9a9'}, {'path': 'apps/web/components/catalog/catalog-sidebar.css', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '53446bc4653aad9598be894e0c553d6041cf0d5608c2ec4dd9a14b0b98ff20b1', 'afterSha256': '1eb08897cb20b14777026a41155378426e15a766244d559672b2b583b0d45d2e'}, {'path': 'tests/browser/catalog-filter-controls-fixture.tsx', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '886d7ee122d7864a5e9094cf3c0d4f87d3a24ddf53f4324bb3178fb96242879f'}, {'path': 'tests/browser/catalog-filter-controls.mjs', 'beforeMode': None, 'afterMode': '100644', 'beforeSha256': None, 'afterSha256': '5b68bd4f0d8c2c991ce25f1f95661cca235b4f7bf91ee0252c15926d2d23a017'}, {'path': 'tests/browser/model-search-controls.mjs', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': '73206d4875316eae9c8d8a3ab83fcb02d3c603f454ba460cb58832ddec117bf9', 'afterSha256': '8c090e00d4baa5ea6f2bff1129c622a075d1b3752f5185b61d8c0b0d61edc7e5'}, {'path': 'tests/browser/model-suggestions.mjs', 'beforeMode': '100644', 'afterMode': '100644', 'beforeSha256': 'ec9b154d8776c74b744b0925937fd1b87a19c8049cca8e709fc3e78362610ec0', 'afterSha256': 'cd646e6b835283517e3df45b4b6753f0572842c949b3f6982f5e4789ea71ff8d'}]
CATALOG_FILTER_CONTROLS_UI_CODE_FILES = {row['path'] for row in CATALOG_FILTER_CONTROLS_UI_REVIEWED_FILES}
CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'catalog-filter-controls-ui-source-v1', 'retainedRuntime': '7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622', 'runtimeSha': 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64', 'runtimeTree': '105a853720cf186816b3a8704401cbd1390734a2', 'runtimeDiffSha256': 'f520ae7486021f68cd59a7aa82d2967780bce3ed19e752b20b6d26dec26f5c12', 'manifestSha256': '2c6368bbcb1296a00e84da7e6dae3caf95f19a5728a042c9e505efeb300a8241', 'files': 8}

JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES = (
    JAPAN_STABILITY_SOURCE_PRICE_ORDER_CODE_FILES, JAPAN_STABILITY_SOURCE_PRICE_CANDIDATE_CODE_FILES,
    JAPAN_STABILITY_SOURCE_SELECTION_CODE_FILES, JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_FILES,
    JAPAN_STABILITY_CATALOG_FAILURE_CODE_FILES, JAPAN_STABILITY_PIPELINE_FAILURE_CODE_FILES,
    JAPAN_STABILITY_HTTP_FAILURE_CODE_FILES, JAPAN_STABILITY_STORAGE_READ_RETRY_CODE_FILES, JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_FILES,
    JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_FILES, JAPAN_STABILITY_BODY_EVIDENCE_CODE_FILES,
    JAPAN_STABILITY_CATALOG_UI_CODE_FILES, JAPAN_STABILITY_ADMITTED_PRICING_CODE_FILES, PRIVACY_UI_CODE_FILES, JAPAN_UI_PHOTO_CODE_FILES, COOKIE_NOTICE_CODE_FILES, NUMERIC_COUNT_UI_CODE_FILES, STRICT_NUMERIC_COUNT_UI_CODE_FILES, JAPAN_SANCTIONS_UI_CODE_FILES, SELECTION_CITY_SHARING_CODE_FILES, JAPAN_MINI_RELATED_COUNT_CODE_FILES, SELECTION_SOCIAL_PREVIEW_CODE_FILES, SELECTION_SHARING_COMPATIBILITY_CODE_FILES, SHARING_RESTORATION_CODE_FILES, SELECTION_USABILITY_CODE_FILES, SELECTION_ENTRY_CODE_FILES, JAPAN_CHASSIS_RELIABILITY_CODE_FILES, JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_FILES, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_FILES, JAPAN_CHASSIS_PUBLIC_DTO_CODE_FILES, JAPAN_DETAIL_FILTER_STABILITY_CODE_FILES, CATALOG_FILTER_CONTROLS_UI_CODE_FILES)
JAPAN_STABILITY_HOME_CODE_FILES = JAPAN_STABILITY_RAILS_CODE_FILES | {
    'apps/web/lib/catalog/storage.ts', 'tests/catalog-next-home-isolation.test.ts',
}
JAPAN_STABILITY_METADATA_CODE_FILES = JAPAN_STABILITY_HOME_CODE_FILES | {
    'tests/ajes-ready-metadata.test.ts',
}
JAPAN_STABILITY_PRICE_SORT_RETAINED = 'b9e9122b75f4e588088d0241476b18df7f047d96'
JAPAN_STABILITY_PRICE_SORT_CODE_FILES = {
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
}
JAPAN_STABILITY_EXACT_COUNT_RETAINED = '20fd18d12b3f5c7aabef860e1b53da0d505dfd64'
JAPAN_STABILITY_EXACT_COUNT_CODE_FILES = {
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
}
JAPAN_PAGINATION_CODE_FILES = {
    "apps/web/components/catalog/AjesCatalog.tsx",
    "apps/web/components/catalog/CatalogLoadMore.tsx",
    "apps/web/components/catalog/catalog-load-more-action.tsx",
    "apps/web/lib/catalog/ajes-catalog.ts",
    "apps/web/lib/catalog/ajes-filtered-page.ts",
    "tests/ajes-catalog-progressive.test.ts",
    "tests/ajes-count-progressive.test.ts",
    "tests/ajes-filtered-page.test.ts",
    "tests/browser/ajes-pagination-fixture.tsx",
    "tests/browser/ajes-pagination.mjs",
    "tests/japan-source-power.test.ts"
}
PHOTO_JAPAN_CODE_FILES = PHOTO_CODE_FILES | {
    'apps/web/app/(public)/api/catalog/search/route.ts',
    'apps/web/app/(public)/cars/offer/[id]/page.tsx',
    'apps/web/app/(public)/page.tsx',
    'apps/web/components/catalog/AjesCatalog.tsx',
    'apps/web/components/catalog/AjesRail.tsx',
    'apps/web/components/catalog/CatalogCard.tsx',
    'apps/web/components/catalog/CatalogContent.tsx',
    'apps/web/components/catalog/JapanSourcePowerNotice.tsx',
    'apps/web/lib/catalog/ajes-catalog.ts',
    'apps/web/lib/catalog/ajes-client.ts',
    'apps/web/lib/catalog/ajes-result-filter.ts',
    'apps/web/lib/catalog/detail-read-cache.ts',
    'apps/web/lib/catalog/japan-source-power.ts',
    'apps/web/lib/catalog/storage.ts',
    'tests/ajes-catalog-progressive.test.ts',
    'tests/ajes-count-display.test.ts',
    'tests/ajes-japan-only.test.ts',
    'tests/catalog-japan-filter-rail.test.ts',
    'tests/catalog-market-page-boundary.test.ts',
    'tests/ajes-detail-freshness.test.ts',
    'tests/japan-pw-first.test.ts',
    'tests/japan-pw-results.test.ts',
}
JAPAN_CODE_FILES = {
    'apps/web/app/(public)/cars/offer/[id]/page.tsx',
    'apps/web/app/(public)/page.tsx',
    'apps/web/components/catalog/AjesCatalog.tsx',
    'apps/web/components/catalog/AjesRail.tsx',
    'apps/web/components/catalog/CatalogCard.tsx',
    'apps/web/components/catalog/CatalogContent.tsx',
    'apps/web/components/catalog/JapanRailFrame.tsx',
    'apps/web/components/home/HomeJapanFilteredRail.tsx',
    'apps/web/components/home/HomePageClient.tsx',
    'apps/web/lib/catalog/ajes-catalog.ts',
    'apps/web/lib/catalog/ajes-client.ts',
    'apps/web/lib/catalog/ajes-error-response.ts',
    'apps/web/lib/catalog/ajes-query.ts',
    'apps/web/lib/catalog/ajes-result-filter.ts',
    'apps/web/lib/catalog/detail-read-cache.ts',
    'apps/web/lib/catalog/japan-source-power.ts',
    'apps/web/lib/catalog/storage.ts',
    'apps/web/lib/catalog/types.ts',
    'tests/ajes-catalog-progressive.test.ts',
    'tests/ajes-count-display.test.ts',
    'tests/ajes-disabled-response.test.ts',
    'tests/ajes-japan-feed.test.ts',
    'tests/ajes-japan-only.test.ts',
    'tests/ajes-rail-late-count.test.ts',
    'tests/catalog-current-read-model-empty-market-policy.test.ts',
    'tests/catalog-editable-power-scenario.test.ts',
    'tests/catalog-market-page-boundary.test.ts',
    'tests/catalog-market-page-city.test.ts',
    'tests/catalog-next-home-isolation.test.ts',
    'tests/catalog-next-home-parallel.test.ts',
    'tests/home-editorial-empty.test.ts',
    'tests/home-initial-catalog.test.ts',
    'tests/home-japan-preview.test.ts',
    'tests/japan-rail-visibility.test.ts',
    'tests/japan-source-power.test.ts',
    'tests/offer-navigation-performance.test.ts',
    'tests/public-page-recovery.test.ts',
}
JAPAN_COMPLETION_CODE_FILES = {
    'apps/web/components/catalog/CatalogFilters.tsx',
    'apps/web/components/catalog/InlineOfferParameters.tsx',
    'apps/web/lib/catalog/ajes-power-estimate.ts',
    'apps/web/lib/catalog/japan-source-power.ts',
    'apps/web/lib/location/selected-city.ts',
    'tests/ajes-catalog-progressive.test.ts',
    'tests/browser/japan-catalog-city-fixture.tsx',
    'tests/browser/japan-catalog-city.mjs',
    'tests/japan-catalog-city.test.ts',
    'tests/japan-delivered-preview.test.ts',
    'tests/japan-preview-consistency.test.ts',
    'tests/japan-source-power.test.ts',
}
JAPAN_COMPLETION_V2_CODE_FILES = JAPAN_COMPLETION_CODE_FILES | {
    'apps/web/lib/catalog/ajes-client.ts',
    'apps/web/lib/catalog/ajes-public.ts',
    'apps/web/lib/catalog/detail-read-cache.ts',
    'tests/ajes-empty-page-validation.test.ts',
    'tests/ajes-prepared-admission.test.ts',
    'tests/ajes-recovery-isolation.test.ts',
    'tests/ajes-list-admission.test.ts',
}
JAPAN_USABILITY_CODE_FILES = {
  "apps/web/app/api/catalog/brand-counts/route.ts",
  "apps/web/components/catalog/AjesCatalog.tsx",
  "apps/web/components/catalog/AjesRail.tsx",
  "apps/web/components/catalog/BrandLogoRail.tsx",
  "apps/web/components/catalog/CatalogBrandMultiSelect.tsx",
  "apps/web/components/catalog/CatalogLoadMore.tsx",
  "apps/web/components/catalog/catalog-load-more-action.tsx",
  "apps/web/components/catalog/page-request-error.ts",
  "apps/web/components/home/HomeJapanFilteredRail.tsx",
  "apps/web/lib/catalog/ajes-catalog.ts",
  "apps/web/lib/catalog/ajes-client.ts",
  "apps/web/lib/catalog/ajes-error-response.ts",
  "apps/web/lib/catalog/ajes-offer.ts",
  "apps/web/lib/catalog/ajes-power-page.ts",
  "apps/web/lib/catalog/ajes-public.ts",
  "apps/web/lib/catalog/ajes-query-cache.ts",
  "apps/web/lib/catalog/ajes-query.ts",
  "apps/web/lib/catalog/ajes-read-evidence.ts",
  "apps/web/lib/catalog/ajes-runtime.ts",
  "apps/web/lib/catalog/ajes-saved-search.ts",
  "apps/web/lib/catalog/japan-brand-directory.ts",
  "apps/web/lib/catalog/japan-power-query.ts",
  "apps/web/lib/catalog/japan-source-power.ts",
  "apps/web/lib/catalog/japan-vehicle-policy.ts",
  "tests/ajes-catalog-progressive.test.ts",
  "tests/ajes-count-progressive.test.ts",
  "tests/ajes-empty-page-validation.test.ts",
  "tests/ajes-japan-feed.test.ts",
  "tests/ajes-model-recovery.test.ts",
  "tests/ajes-power-page.test.ts",
  "tests/ajes-prepared-admission.test.ts",
  "tests/ajes-queue-fallback.test.ts",
  "tests/ajes-read-evidence.test.ts",
  "tests/ajes-ready-metadata.test.ts",
  "tests/browser/japan-brand-directory-fixture.tsx",
  "tests/browser/japan-brand-directory.mjs",
  "tests/catalog-page-request.test.ts",
  "tests/japan-brand-directory.test.ts",
  "tests/japan-drive-sql-budget.test.ts",
  "tests/japan-power-query.test.ts",
  "tests/japan-rail-visibility.test.ts",
  "tests/japan-source-power.test.ts",
  "tests/japan-vehicle-admission.test.ts",
}

# Independent Korea successor; empty source binding cannot authorize a release.
KOREA_LOCAL_CODE_SCOPE = 'catalog-korea-local-v1'
KOREA_LOCAL_TIMING_POLICY = 'korea-functional-observed-timing-v1'
KOREA_LOCAL_RETAINED = 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64'
KOREA_LOCAL_RETAINED_IMAGE = 'sha256:676d941c4efdb8cbdc8ccb4256716ded77d29f475d45f003a1983ecf06521958'
KOREA_LOCAL_REQUIRED_FILES = set(['apps/web/app/api/catalog/korea-report/paid-report-reader.ts', 'apps/web/app/api/catalog/korea-report/route.ts', 'apps/web/components/catalog/PaidKoreaReportPanel.tsx', 'apps/web/components/catalog/paid-korea-report-contract.ts', 'apps/web/lib/catalog/korea-local-reader.ts', 'apps/web/lib/catalog/korea-year-policy.ts', 'tests/browser/paid-korea-report.mjs'])
KOREA_LOCAL_REVIEWED_FILES = [{'path': 'apps/web/app/(public)/api/catalog/search/route.ts', 'beforeMode': '100644', 'beforeSha256': 'aec4ecba278ce2e9bd5af45200608028bd7a79056c338872652cf3c686d0c816', 'afterMode': '100644', 'afterSha256': 'e398d92c864a9dd0d80ef2d427e2c2f6cc47c24f98d81d630e3603732ccdb5fa'}, {'path': 'apps/web/app/(public)/cars/offer/[id]/history-identity.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '787863b2107b129101f789ee2ed49b4084a3e84df20e001b938e940f60fbe597'}, {'path': 'apps/web/app/(public)/cars/offer/[id]/page.tsx', 'beforeMode': '100644', 'beforeSha256': '2d11c368ac6a216799d2922d29deb758d9937a93521bdd84608f5c56268b3417', 'afterMode': '100644', 'afterSha256': 'c500ec9ae7b3db8c4d856b6768701ace6c5dc3b98bb6078ce2cb352a3666e745'}, {'path': 'apps/web/app/api/catalog/colors/route.ts', 'beforeMode': '100644', 'beforeSha256': '37253fd796593ab138b7ed349ee5dd315f84f77403c6664693365f4557da4db9', 'afterMode': '100644', 'afterSha256': '1b0565ac54878459028244aed12290666e6251dba74a37052084c03c44f7e4fb'}, {'path': 'apps/web/app/api/catalog/korea-report/paid-report-reader.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '337679f891db8db50f834e43c108464fddc8bc5959c88134557a4d69e101048c'}, {'path': 'apps/web/app/api/catalog/korea-report/route.ts', 'beforeMode': '100644', 'beforeSha256': 'ce1528c474f478e9aab727af5f7e647f2d45163bbb1af88ac9636066dc01f764', 'afterMode': '100644', 'afterSha256': '9dd055fc2b5271799b3c396a0b70aad972266b5368cf8e2eebd13da61a3db56c'}, {'path': 'apps/web/app/api/catalog/models/route.ts', 'beforeMode': '100644', 'beforeSha256': '24cecbed074d875df3162f855251cd9ba6c11abdd9b7f7f42cca517b844fe906', 'afterMode': '100644', 'afterSha256': '5ae8fca118a1ee6d358b1b4d49119af671da72fcd9c1d9e311a850760d63e851'}, {'path': 'apps/web/app/api/catalog/recommendations/data.ts', 'beforeMode': '100644', 'beforeSha256': 'a7692091c1b0025e90a09c08068211c22745cc1a65c0bc8d9dc60f170c547ef6', 'afterMode': '100644', 'afterSha256': 'b933f00563518902b906740fe51b6b324a2260048ad33866bcfd778961a47e44'}, {'path': 'apps/web/app/api/catalog/recommendations/handler.ts', 'beforeMode': '100644', 'beforeSha256': '0bb522aabf4c4925510c5ae35cb1184d1778134d17e2aba419b76e21b2250a55', 'afterMode': '100644', 'afterSha256': '78700bd757d16299253ce6af4668632e2edbc90c5bd010c7f197aff587214989'}, {'path': 'apps/web/components/catalog/CatalogFilters.tsx', 'beforeMode': '100644', 'beforeSha256': 'c38c0880ab8643662babe19e0c0df1b2021c2b6daff4e52593b7d8fb9fadafcd', 'afterMode': '100644', 'afterSha256': '983897583e6ac1a09e77c7ffd83aed27e1448526c660fb1712f7cfaf336b2379'}, {'path': 'apps/web/components/catalog/DeferredOfferRecommendations.tsx', 'beforeMode': '100644', 'beforeSha256': 'b41a9f414b38c3cf18443c68ae37f9383445a9b3d3e3dfe3d33d0e8035f4369d', 'afterMode': '100644', 'afterSha256': 'd2d19b6f963b4748edce486af9bd4369b845dd0ef0f8a47d380136f9bba2ef01'}, {'path': 'apps/web/components/catalog/InlineOfferParameters.tsx', 'beforeMode': '100644', 'beforeSha256': 'e19312fb46af5f7e28466e521ba905607dfc0514b660fc4824198c876ce0ac94', 'afterMode': '100644', 'afterSha256': '145072e7a1faabee2204da7d7bcbf44662eabf7f6f308be37b19a958de889e44'}, {'path': 'apps/web/components/catalog/OfferSpecificationsDisclosure.tsx', 'beforeMode': '100644', 'beforeSha256': 'd5521f8c8b7e492bbb33febd3273e67d07d601ca072976b21f5f306fbeaef3e6', 'afterMode': '100644', 'afterSha256': '551e5f6cd5f4f16a719c8150af8ce402c5c447e3058f4ec5ba7f8a3599a3dda9'}, {'path': 'apps/web/components/catalog/PaidKoreaReportPanel.tsx', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'ac23e07d5d03a45f3a3e1fc9cc110fb4f7ac7ac5332a0c914f4bd47c00d5588c'}, {'path': 'apps/web/components/catalog/paid-korea-report-contract.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '8dc65b4c678f78db532e57d7b05884a58343cf26d549621e2baab5d344f2897a'}, {'path': 'apps/web/instrumentation.ts', 'beforeMode': '100644', 'beforeSha256': 'c14e8d18a18c72324a75627305e451d720637a6bee5b35a4159752e3cf07f62d', 'afterMode': '100644', 'afterSha256': '5e824bc75add8a534d277d3d623b718d63a98f0849cacfee8f265b8ae030b27d'}, {'path': 'apps/web/lib/catalog/card-city-delivery.ts', 'beforeMode': '100644', 'beforeSha256': 'b64813ec326286a56a4220b8b981e74c718422b6e1d9d36b56df6c14914deaca', 'afterMode': '100644', 'afterSha256': 'fe861a1d1e9cef0723ae220f586a83713b9d0f483a63db06842c937e387cdb65'}, {'path': 'apps/web/lib/catalog/inventory-admission.ts', 'beforeMode': '100644', 'beforeSha256': 'af6f6a906393282fb8d780b85350eae615d5e7b504b2d6a722975b466b5ee331', 'afterMode': '100644', 'afterSha256': '0f0e77ee70eecff70702c594f8517251bbd2ea0e3f427bf169e9d3d5b8a7a866'}, {'path': 'apps/web/lib/catalog/korea-city-query.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '89d32e925583519e32551c55198b7805842c4610c1dd73185824a99853972ff0'}, {'path': 'apps/web/lib/catalog/korea-local-reader.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'ec09da0f3c85b34ce321966d21082712f46c2018e4de1eb38ec94e77f7701b46'}, {'path': 'apps/web/lib/catalog/korea-saved-recommendations.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'd3830c71fb80e06164201ac0ac148defbefb19952a3312818740654253e748a5'}, {'path': 'apps/web/lib/catalog/korea-year-policy.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '1d0551799d6dc816c1cd37d8d0c9069c73f4c7500dcc0c809150df60966faf95'}, {'path': 'apps/web/lib/catalog/live-business-pricing.ts', 'beforeMode': '100644', 'beforeSha256': 'ad36937f1638eebc5693771e16eb1d2cbe05c06427b1c8b92b47a472e0cee8ef', 'afterMode': '100644', 'afterSha256': '5a05178245aa97a906f2d6a623318fcecc590f823baf2d0fd9de63301028a852'}, {'path': 'apps/web/lib/catalog/market-page.ts', 'beforeMode': '100644', 'beforeSha256': '4b3fc96814091164390b3a8b7dffa5302024e530f6466e17b9da020d6fe764df', 'afterMode': '100644', 'afterSha256': '9bb55df29a37676fbc781a216e9f28cc914efe48cc810976e31037ca71a06c81'}, {'path': 'apps/web/lib/catalog/offer-display-data.ts', 'beforeMode': '100644', 'beforeSha256': '6d7c914fd6e0f45405d6ddd16840c21326ec5f0c9a4ef072bde029ef64e32d9c', 'afterMode': '100644', 'afterSha256': 'c071ad1f2fb403c6a8a8d5cbc121bd8b4a89e6832f79a1f6eb17979765069b52'}, {'path': 'apps/web/lib/catalog/offer-page-data.ts', 'beforeMode': '100644', 'beforeSha256': 'dd7b42e4e485318dab9ddcb39e8213d56a400e5485bcc912ea7ace0c77df7ae6', 'afterMode': '100644', 'afterSha256': '6a5a12e2d6836bd7d3287bce2e47b001fc53e8745f3c5f12b4b9506157780983'}, {'path': 'apps/web/lib/catalog/offer-quality.ts', 'beforeMode': '100644', 'beforeSha256': 'd7b83bea586dbb8999ef1680a0a15767621c482c4066f727dde07d0f550b38fc', 'afterMode': '100644', 'afterSha256': '4e9404fbbe08c65bd93b25cb6dca0d564beaf28f0757c0c154ec77ba3ffb87b2'}, {'path': 'apps/web/lib/catalog/offer-url.ts', 'beforeMode': '100644', 'beforeSha256': '19112119de5e63ba2325252f55ac98b9f6b4b44c40f5dad499c3f06d157166de', 'afterMode': '100644', 'afterSha256': 'f213313cddc8ebd0820ac2cddeacddd8b31807424351a2dcf58641d44c27a244'}, {'path': 'apps/web/lib/catalog/prepared-korea-detail-city.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'e009c70c94f7648d990381751df47038d064d6ef18ad0d1ffc03322ca7986988'}, {'path': 'apps/web/lib/catalog/storage.ts', 'beforeMode': '100644', 'beforeSha256': 'c870c5df287bba315a20bd6a195ff3e4b74b233e6ca6428db9c643c5c5d7a587', 'afterMode': '100644', 'afterSha256': '370b3316893a067ac6faee0252f3f1fb0a428c6310db68c5e9732d5bc7418bc8'}, {'path': 'scripts/catalog-next/korea-pricing-worker-prices.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'cd6e1bd4232f64faad64ef8fda732be07fdc5884aea691a1f3154f24afd90e25'}, {'path': 'scripts/catalog-next/korea-query-index.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '47ae41e838ce8b9f9cb02851711a5d4f7efb7413e48429033c1288d4df78f44c'}, {'path': 'scripts/catalog-next/korea-query-semantics.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '6b38106e4f11a55fecda2b891f186cd789f176256a325469748ea6157ff6c975'}, {'path': 'tests/browser/paid-korea-report-fixture.tsx', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'bfb04525341a992108f682f982ba71455e5dec8011764d0d9d30a43c18a09763'}, {'path': 'tests/browser/paid-korea-report.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '1814b35d7a57eec0046bd0663cad3713a2f880fc72d44ffb1d425f85ed607f08'}, {'path': 'tests/catalog-model-year-quota.test.ts', 'beforeMode': '100644', 'beforeSha256': 'cbf8f8c7d89d6177aee8e49d625cdd159e0c5d1986bf520d8725421f765875f3', 'afterMode': '100644', 'afterSha256': '0677ff8a0dedf3cec4dadcffeb23c3c33b289798ce460bab5808f6752ac4d062'}, {'path': 'tests/catalog-next-local-reader.test.ts', 'beforeMode': '100644', 'beforeSha256': 'abfbaaba431384e8349a60c221054ba27f1d29ed676e27afd1e401befbe7e44e', 'afterMode': '100644', 'afterSha256': '727a184ac52cf4795913cd29c59fb40066bbf65437459e2c8078f8a10cb01c8b'}, {'path': 'tests/catalog-operations.test.ts', 'beforeMode': '100644', 'beforeSha256': '50f405c44adcbc4b3a104d823fcc168ebb151d06a35ad074789e861f6861497b', 'afterMode': '100644', 'afterSha256': 'cf4fb75930a804519def73f5beade14b9226d6283be89933fa66fbb1bdd063b2'}, {'path': 'tests/catalog-owner-open-inventory.test.ts', 'beforeMode': '100644', 'beforeSha256': '79c887cdc7eff5ad2cc34f31a2fb01511d20ee525b527945e2fd1590e0aa8e92', 'afterMode': '100644', 'afterSha256': '7dd56057bf07d39446dca75025d8cc54c91897652ef28eb0fada853747988737'}, {'path': 'tests/china-year-policy.test.ts', 'beforeMode': '100644', 'beforeSha256': 'c087d73a6e4ddeff1ae7e85fce1a7118e72337bb79ed962e8fefe611afd990da', 'afterMode': '100644', 'afterSha256': 'd1a034c3514d6432347153e511103b88d308769daf8fc0bc4de55679c5f5c0b2'}, {'path': 'tests/fixtures/paid-korea-report.json', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '0a92685f0cc4fdb79670f4e721f4fba10eacb356c0a638a6d4da38be7548d81a'}, {'path': 'tests/helpers/korea-local-reader-fixture.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '838d58da71b9d23e1d56a8fbabaaf23a46c6b9237c326849ba56f175a3ebd1b8'}, {'path': 'tests/home-editorial-empty.test.ts', 'beforeMode': '100644', 'beforeSha256': '0831350d0e1c4e34e7d32593bd793ecf8db0bda87ce70dc397876ae9f15f2bc4', 'afterMode': '100644', 'afterSha256': 'b006d97d4ca3193da012781c051f9edf5efba0220735faed31528a167734c19d'}, {'path': 'tests/kcar-calendar-year.test.ts', 'beforeMode': '100644', 'beforeSha256': '86ee48434cb7ff166d312b780cb20ae7e673946268ddb7e543f5f924b9f93930', 'afterMode': '100644', 'afterSha256': 'd2fbcab8cfd5055ed49dc6035f21c010ec4877ac9b974868ada4cb910586f06b'}, {'path': 'tests/korea-local-reader.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '8aa19675672a8f4e4f8c964447d3d41b0506bb69c034a2cbad5a20adbcd25d77'}, {'path': 'tests/korea-year-policy.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'eec283ff2bb733c1a2163f760337fe277f7709a9de2215b73f5002086eefe0e3'}, {'path': 'tests/offer-navigation-performance.test.ts', 'beforeMode': '100644', 'beforeSha256': '4639fd65c2b33b3e6705c82bb67744b1ea011087eb3ffdd7fe740c67cd062694', 'afterMode': '100644', 'afterSha256': '511006b09d9afecb17558798c2f713d8215f934d898ff9da363a0af6f5aa1019'}, {'path': 'tests/paid-korea-report-contract.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '396f34033c407021c7965cb11285a43d7acd6089d54743a1c24bfe9f0b49d565'}, {'path': 'tests/paid-korea-report-reader.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '4996c6333c0fe6d17e96267f14efe97ef6a3cd517ae75e3b128e3ef57661262f'}, {'path': 'tests/paid-korea-report-render.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '9326f37bf481bbb0ed8c4dff73d1410e03d98f17e3e28a3d24e94161645af275'}, {'path': 'tests/prepared-china-detail-city.test.ts', 'beforeMode': '100644', 'beforeSha256': 'e591bdda477685949c320845fe8d308ff316de1b378e12ab05a63429f4b2d304', 'afterMode': '100644', 'afterSha256': 'b120eeb1d11dc4566284b61e02a899849788a2bbcc723e2e99bdb7358a7ef12c'}]
KOREA_LOCAL_CODE_FILES = {row['path'] for row in KOREA_LOCAL_REVIEWED_FILES}
KOREA_LOCAL_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'catalog-korea-local-source-v1', 'retainedRuntime': 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64', 'runtimeSha': 'a2305966a5144be2aa3410a3826520bc63b785d4', 'runtimeTree': '947dad15da4855adca29bf1f51def9a2024992c7', 'runtimeDiffSha256': 'd5b4f2fb042dd7f7935589ec9cd3658c9c836353706cf038847b9a95885b63c8', 'manifestSha256': '9375f07afe2a672121a67f0aa3297fc79ebe8f52ab35a4825a969d195242db5e', 'files': 51}
KOREA_LOCAL_ROOT = Path('/opt/avtocena/catalog-korea')
KOREA_LOCAL_MOUNT = '/run/avtocena-korea-catalog'


# Exact independently reviewed UAE source and accepted Korea predecessor.
UAE_LOCAL_CODE_SCOPE = 'catalog-uae-local-v1'
UAE_LOCAL_TIMING_POLICY = 'uae-functional-observed-timing-v1'
UAE_LOCAL_RETAINED = 'a2305966a5144be2aa3410a3826520bc63b785d4'
UAE_LOCAL_RETAINED_IMAGE = 'sha256:f758a0b73ed5d932b236dbf560dae00931c62e5907ca0b94b00998f031bde540'
UAE_LOCAL_REQUIRED_FILES = {'apps/web/lib/catalog/uae-local-reader.ts', 'scripts/catalog-next/uae-pricing-worker-prices.mjs', 'scripts/catalog-next/uae-query-index.mjs', 'scripts/catalog-next/uae-query-semantics.mjs'}
UAE_LOCAL_REVIEWED_FILES = [{'path': 'apps/web/app/(public)/api/catalog/search/route.ts', 'beforeMode': '100644', 'beforeSha256': 'e398d92c864a9dd0d80ef2d427e2c2f6cc47c24f98d81d630e3603732ccdb5fa', 'afterMode': '100644', 'afterSha256': '89ba422c5212683227b27af9f0c7c2d5ddc6fb4525b9433e51bbad9d7267ee33'}, {'path': 'apps/web/app/(public)/cars/offer/[id]/page.tsx', 'beforeMode': '100644', 'beforeSha256': 'c500ec9ae7b3db8c4d856b6768701ace6c5dc3b98bb6078ce2cb352a3666e745', 'afterMode': '100644', 'afterSha256': '70427cb0e78eebb2a8a240fa6f843524d18c3484b1f9a42a0e98089e5b221d92'}, {'path': 'apps/web/app/api/catalog/colors/route.ts', 'beforeMode': '100644', 'beforeSha256': '1b0565ac54878459028244aed12290666e6251dba74a37052084c03c44f7e4fb', 'afterMode': '100644', 'afterSha256': 'e65090a4cc3cfc3f39200c5d0878b8e070be8a8b41b4c4b6308751c1f7f57c86'}, {'path': 'apps/web/app/api/catalog/models/route.ts', 'beforeMode': '100644', 'beforeSha256': '5ae8fca118a1ee6d358b1b4d49119af671da72fcd9c1d9e311a850760d63e851', 'afterMode': '100644', 'afterSha256': 'ba5a2c7251798db33bbca0ccb32df3ea3e17d16bb95bb762c145cd8a75ebdcd2'}, {'path': 'apps/web/app/api/catalog/recommendations/data.ts', 'beforeMode': '100644', 'beforeSha256': 'b933f00563518902b906740fe51b6b324a2260048ad33866bcfd778961a47e44', 'afterMode': '100644', 'afterSha256': '5ef515ed9b4d2b6f78f77bd0962da593d10d685cceb2e0cd0fa98815a4e0521d'}, {'path': 'apps/web/app/api/catalog/recommendations/handler.ts', 'beforeMode': '100644', 'beforeSha256': '78700bd757d16299253ce6af4668632e2edbc90c5bd010c7f197aff587214989', 'afterMode': '100644', 'afterSha256': '144173ba0af960dfdc05a998abf17cc735cc0014249eeaa9919e74c1d2a2fe14'}, {'path': 'apps/web/components/catalog/InlineOfferParameters.tsx', 'beforeMode': '100644', 'beforeSha256': '145072e7a1faabee2204da7d7bcbf44662eabf7f6f308be37b19a958de889e44', 'afterMode': '100644', 'afterSha256': 'f758265fc578977ef723705009f5bf4f5455986a431dbf2f56897282f8d216e1'}, {'path': 'apps/web/instrumentation.ts', 'beforeMode': '100644', 'beforeSha256': '5e824bc75add8a534d277d3d623b718d63a98f0849cacfee8f265b8ae030b27d', 'afterMode': '100644', 'afterSha256': 'dadf29645f2bc644dbc246f11d204cb7ab6a00d7b7836123326a83b7c9d77206'}, {'path': 'apps/web/lib/catalog/card-city-delivery.ts', 'beforeMode': '100644', 'beforeSha256': 'fe861a1d1e9cef0723ae220f586a83713b9d0f483a63db06842c937e387cdb65', 'afterMode': '100644', 'afterSha256': 'f28d9e9f1c4377fbbd53323745e33c8de6dd72a538e87a24ba3200b8ab469c8b'}, {'path': 'apps/web/lib/catalog/dubicars-owner-policy.ts', 'beforeMode': '100644', 'beforeSha256': '185fb35e10f2d904d17f51be82d33007d6d72e8612b3ec520a6311b7ca749979', 'afterMode': '100644', 'afterSha256': 'b2819fd3a9050155bbf58b3b8a4ebac774d48e3956d276485a2b932c206fdaf2'}, {'path': 'apps/web/lib/catalog/live-business-pricing.ts', 'beforeMode': '100644', 'beforeSha256': '5a05178245aa97a906f2d6a623318fcecc590f823baf2d0fd9de63301028a852', 'afterMode': '100644', 'afterSha256': '2b79f0e9530e809805af50175e32a4c563af92a98001a715a3967d1b7fa0288b'}, {'path': 'apps/web/lib/catalog/market-page.ts', 'beforeMode': '100644', 'beforeSha256': '9bb55df29a37676fbc781a216e9f28cc914efe48cc810976e31037ca71a06c81', 'afterMode': '100644', 'afterSha256': '2dccc06bb739a9cee142275c5544d81860b0fe260f0f266cdd788452fe4ac97b'}, {'path': 'apps/web/lib/catalog/offer-display-data.ts', 'beforeMode': '100644', 'beforeSha256': 'c071ad1f2fb403c6a8a8d5cbc121bd8b4a89e6832f79a1f6eb17979765069b52', 'afterMode': '100644', 'afterSha256': '1f14dd096298af67eaa450ed7b3261fd0ad66806a70d5b83b60070bc7bbdf203'}, {'path': 'apps/web/lib/catalog/offer-page-data.ts', 'beforeMode': '100644', 'beforeSha256': '6a5a12e2d6836bd7d3287bce2e47b001fc53e8745f3c5f12b4b9506157780983', 'afterMode': '100644', 'afterSha256': '41983e4fc43b81e4c69f0c29835cb866c1871918f0c81af39b4cb71abaf3c971'}, {'path': 'apps/web/lib/catalog/offer-url.ts', 'beforeMode': '100644', 'beforeSha256': 'f213313cddc8ebd0820ac2cddeacddd8b31807424351a2dcf58641d44c27a244', 'afterMode': '100644', 'afterSha256': 'e35fda0595c2788a05820c5d1f57d0b748627a5081d55bcff09b51afc27afb7f'}, {'path': 'apps/web/lib/catalog/prepared-uae-detail-city.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'e1ab9f519085b96860eec90e853726699ee51899f99ea9c921028677b573bc96'}, {'path': 'apps/web/lib/catalog/storage.ts', 'beforeMode': '100644', 'beforeSha256': '370b3316893a067ac6faee0252f3f1fb0a428c6310db68c5e9732d5bc7418bc8', 'afterMode': '100644', 'afterSha256': '2ea89850ffe157029b84d5219920ade58547a15c61b702db6cf73d3032ace28c'}, {'path': 'apps/web/lib/catalog/uae-city-query.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '2e0eb5d7a59a063f05af44583a40a2df6050df88b34fa4b2a5083b991dd3cd36'}, {'path': 'apps/web/lib/catalog/uae-local-reader.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '24c0ceaa7e86d2f83c0dcdc6b3fd22542c5c58b497d42cef3729b134a859a45a'}, {'path': 'apps/web/lib/catalog/uae-saved-recommendations.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'e9dfb6f10a59ff734a63e45103488ae835a354e0bd17a817aac865916be88396'}, {'path': 'scripts/catalog-next/uae-pricing-worker-prices.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'bba98b62ed07736b80792b3cf7edfd19fbb58f41c53631e9054a27098f6f8261'}, {'path': 'scripts/catalog-next/uae-query-index.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '60f1f877b58fe2697785a77ece3a0bb581efda9b697f6b8102da0ce5da5e003d'}, {'path': 'scripts/catalog-next/uae-query-semantics.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'be089bf79054c27bfcc372b8ab2e33223de027bf1a549f5dd435337be2591e82'}, {'path': 'tests/browser/uae-local-reader-fixture.tsx', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'e31dfea63772c94abb776d17ebc5e8f00c672ea8373f929347c1d2d830065e05'}, {'path': 'tests/browser/uae-local-reader.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'df86f2d588fb7618886b59ad9e0943b242fdff8b57095ce25fd6dd1e5e782ad4'}, {'path': 'tests/catalog-next-local-reader.test.ts', 'beforeMode': '100644', 'beforeSha256': '727a184ac52cf4795913cd29c59fb40066bbf65437459e2c8078f8a10cb01c8b', 'afterMode': '100644', 'afterSha256': '885aedfdc857a9464b20dd1518e7fa0f4e3e3f9e9febcdee2a9be0a5c6c7393a'}, {'path': 'tests/helpers/uae-local-reader-fixture.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'd34b345407588fe96b33a46ea8e894c42f67bb78ae5674e750d11bf01e54c6ef'}, {'path': 'tests/home-editorial-empty.test.ts', 'beforeMode': '100644', 'beforeSha256': 'b006d97d4ca3193da012781c051f9edf5efba0220735faed31528a167734c19d', 'afterMode': '100644', 'afterSha256': '11c54457a34716224f040ed06219e621e02a8ed119b787abffd863112689e917'}, {'path': 'tests/korea-local-reader.test.ts', 'beforeMode': '100644', 'beforeSha256': '8aa19675672a8f4e4f8c964447d3d41b0506bb69c034a2cbad5a20adbcd25d77', 'afterMode': '100644', 'afterSha256': 'b1279eadfc78ffe990b6e00bd7ab829732a117c6377487e9d02056bc6f2a5c5b'}, {'path': 'tests/prepared-china-detail-city.test.ts', 'beforeMode': '100644', 'beforeSha256': 'b120eeb1d11dc4566284b61e02a899849788a2bbcc723e2e99bdb7358a7ef12c', 'afterMode': '100644', 'afterSha256': 'fedd7b23db711bbd50b01b251702e905ee46bc3c8c0301f4b6ee9a062cc97bfa'}, {'path': 'tests/uae-local-reader.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'f5a899ccf6782876489fa7822af3b02f7fba9647ac54a3ae6115727ef0c5ff3d'}]
UAE_LOCAL_CODE_FILES = {row['path'] for row in UAE_LOCAL_REVIEWED_FILES}
UAE_LOCAL_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'catalog-uae-local-source-v1', 'retainedRuntime': 'a2305966a5144be2aa3410a3826520bc63b785d4', 'runtimeSha': '1d5bb7455c162a65bf06e1b20f392122badfad66', 'runtimeTree': '7cd6380a11f4daf812974b06b44cc3aa0cb81248', 'runtimeDiffSha256': '86be3fe948cc12eb50610a820b88bd5115f4a76021b4650248e9188308e2a5a3', 'manifestSha256': 'dfda5251db6c1439adca6abea7378eba847084eab96d28987ad51e6f1bd50c26', 'files': 31}
# Exact Europe feed reader successor. Empty reviewed pins cannot authorize a release.
EUROPE_LOCAL_CODE_SCOPE = 'catalog-europe-local-v1'
EUROPE_LOCAL_TIMING_POLICY = 'europe-functional-observed-timing-v1'
EUROPE_LOCAL_RETAINED = 'cddbf8b56612f71b4a18f55417adde16704109ad'
EUROPE_LOCAL_RETAINED_IMAGE = 'sha256:97c51cdbbb1543d18f05f8ab7ac36dbc772d653b73c28ef27600b773b6793693'
EUROPE_LOCAL_REQUIRED_FILES = {'apps/web/lib/catalog/europe-local-reader.ts', 'scripts/catalog-next/europe-pricing-worker-prices.mjs', 'scripts/catalog-next/europe-query-index.mjs', 'scripts/catalog-next/europe-query-semantics.mjs'}
EUROPE_LOCAL_REVIEWED_FILES = [{'path': 'apps/web/app/(public)/api/catalog/search/route.ts', 'beforeMode': '100644', 'beforeSha256': '2f0be2ff362ea0b2e3588a62329e089ab8004dc02b728b95d4f1dc356f14d323', 'afterMode': '100644', 'afterSha256': '0eddb0653fc782203a0f4bbc5561b7dd1480d6e214975df773af50a42eb8f03f'}, {'path': 'apps/web/app/(public)/cars/offer/[id]/page.tsx', 'beforeMode': '100644', 'beforeSha256': '53fc66ef6b77aef02bc8f68db717d2feb4efb89f28ac100d5776f7fbe047df15', 'afterMode': '100644', 'afterSha256': '65a456db602a3bd79cd2c5b164f7375a05c001db4fc6b64de7b785204006772d'}, {'path': 'apps/web/app/api/catalog/colors/route.ts', 'beforeMode': '100644', 'beforeSha256': '20b9dc35324e8350903030c991ab69a998c7adcdeb9ca7c66b9a0f09041665b6', 'afterMode': '100644', 'afterSha256': '7e0b4f086a2d482bf80094297a98e1067cf0eff160339e7faf669d752700570b'}, {'path': 'apps/web/app/api/catalog/models/route.ts', 'beforeMode': '100644', 'beforeSha256': 'fd655cfe2aaa49304b951a2dbc92f18178342c2e79bdc59a74151eb5329cb1b5', 'afterMode': '100644', 'afterSha256': '09a3393e8e04c3f5c345d25c26917e571b482939b98980078abf2a1f21b69167'}, {'path': 'apps/web/app/api/catalog/recommendations/data.ts', 'beforeMode': '100644', 'beforeSha256': '84ec059f55921a7e0431a783c5adb1f0b6220a1e481797f829a7ed0e84cd08c8', 'afterMode': '100644', 'afterSha256': '6835ad56b016ddaa62b17ed390be9040af78e726a5b12dae88a71c4c0c2d82f1'}, {'path': 'apps/web/components/catalog/CatalogCard.tsx', 'beforeMode': '100644', 'beforeSha256': '42cbe46d661705470d2a251fc593ee580978d3f3d95660ccf90da91630eb44e1', 'afterMode': '100644', 'afterSha256': '8e81bb86fa9478bf8a286a3e39b8e215f50ca7471b0e439925bbd0a5ecdc373d'}, {'path': 'apps/web/components/catalog/CatalogPrice.tsx', 'beforeMode': '100644', 'beforeSha256': '9d3f2798f4d277b86876c4abd9bb3320dcbc1bcd36b88c7277ceab21b2d072a9', 'afterMode': '100644', 'afterSha256': '45f79c3f73b508a43bf7f0314fe09f20cf4022c9c54c7364f4b12f26fdab0899'}, {'path': 'apps/web/components/catalog/InlineOfferParameters.tsx', 'beforeMode': '100644', 'beforeSha256': 'e8d7541afa3365ce4e84189951f605408e327d369de80b88fdf20937e688e703', 'afterMode': '100644', 'afterSha256': '5cdabf3ea0bb34274ba017233ca3deef69548ba4838a18adff6a6d271729ba45'}, {'path': 'apps/web/components/catalog/VehicleGallery.tsx', 'beforeMode': '100644', 'beforeSha256': '5055dbee70898f14f9e5e81165e357f3b23c8cb0c04103683ef3e96db6bca115', 'afterMode': '100644', 'afterSha256': 'b74dc19435df013117b5c256792038f57eabd9dc36f37f4c9d7073e00872c210'}, {'path': 'apps/web/instrumentation.ts', 'beforeMode': '100644', 'beforeSha256': '9dc75aab0f06c546950d3b849105cdaf9d49a220ffe97ce033a201f3941ec168', 'afterMode': '100644', 'afterSha256': '51d8dd0bede75d49621e392a08bf47c7ec42a3411f7f9992bd622a09446224e9'}, {'path': 'apps/web/lib/catalog/card-city-delivery.ts', 'beforeMode': '100644', 'beforeSha256': '26ca62a3ff2b0966b78226a4189198994a4b966d661b6656baa92157470d4e19', 'afterMode': '100644', 'afterSha256': '7f361a233716128807bc5325b635f76cc3cfd530b19e9c69b2860fc93c0f71c4'}, {'path': 'apps/web/lib/catalog/collection-controls-schema.ts', 'beforeMode': '100644', 'beforeSha256': '2bfd1ad9e391406665c572cd0491b8a29283b90569b7df1d04b318f43c6691b5', 'afterMode': '100644', 'afterSha256': '5447233e523cb4b2250699a979d48924b904bb24c5ce3ea444e07c600fb6d99d'}, {'path': 'apps/web/lib/catalog/collection-controls.ts', 'beforeMode': '100644', 'beforeSha256': 'c8a7cbedd86f44d5b25eb764a2c858b53e720f85f3f15af92ab7b546ef331a4d', 'afterMode': '100644', 'afterSha256': 'c75685826ce33c24a4d807e48afb63996bf56a88e9098d7a907a5ea078ac7d15'}, {'path': 'apps/web/lib/catalog/europe-city-query.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '8d3a88a6aa8f8e33668630a20ef575e3fafa6ab712f00697880110a6d7cb3ac9'}, {'path': 'apps/web/lib/catalog/europe-local-reader.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '868427bcc47951e471cf1af2a5b40833be979ba26acff2d8a676c543f043a7ce'}, {'path': 'apps/web/lib/catalog/europe-saved-recommendations.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'c3b6037fabc9bfc57952982c315c1e58222c04a1d6cb990495dd8010a4de17ee'}, {'path': 'apps/web/lib/catalog/image-quality.ts', 'beforeMode': '100644', 'beforeSha256': 'b92fbf1e5853efed2169653920d6b0bfe1d6174d3cfed4418fa82a18dfe48005', 'afterMode': '100644', 'afterSha256': 'fe5aeef8b3d934e54dae0f404837eafcdbb3d99908ee2b166786a7d5d143d20a'}, {'path': 'apps/web/lib/catalog/inventory-admission.ts', 'beforeMode': '100644', 'beforeSha256': 'd35f6a29970333aaeaa5150aef3b6abce1d42e58b0cc2bf596222306ac97b124', 'afterMode': '100644', 'afterSha256': '84ad58ee77f76268ae74875f5f6efa779f978216ef6e91f80fc85aa119a6b472'}, {'path': 'apps/web/lib/catalog/live-business-pricing.ts', 'beforeMode': '100644', 'beforeSha256': '335ba235286b5a8df524890a2fb9e7e22f5e4f2a83937e39af674ee017a73430', 'afterMode': '100644', 'afterSha256': 'd985e1effb491e041371d8ea6caa92c67a675d9a0fe65b2d5c4270e901ae194c'}, {'path': 'apps/web/lib/catalog/market-page.ts', 'beforeMode': '100644', 'beforeSha256': '74ff0046313b28464cece26b92f38b0f5b574e5f3cc138bbb196cb7471bc7140', 'afterMode': '100644', 'afterSha256': 'cf05333d76b60f443755028910705ca38d90c3ac1cd6fa4a8df38c823d3eea81'}, {'path': 'apps/web/lib/catalog/mobilede-owner-policy.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'e0a93096a9b2cfdb14fe087aabd625d2d5d6c254d76442f2c8cd731db167217e'}, {'path': 'apps/web/lib/catalog/offer-display-data.ts', 'beforeMode': '100644', 'beforeSha256': 'c5b6cc06f329f14edf2fd6c85c568610780c28da253a7f91a689946ca7f31e9b', 'afterMode': '100644', 'afterSha256': '42946f62b8d0110df9463458464e1288e227211b926000151f10a86d281c6385'}, {'path': 'apps/web/lib/catalog/offer-page-data.ts', 'beforeMode': '100644', 'beforeSha256': 'a9c1b057ed86df90b5c0471fabdd813a4937482636fd263b49c74fc42403dbfe', 'afterMode': '100644', 'afterSha256': '759fe37da0fa84a6d449827e0c332d2126f89db8a0fb9d742ae92dae40c31073'}, {'path': 'apps/web/lib/catalog/offer-quality.ts', 'beforeMode': '100644', 'beforeSha256': '0ff7b5e51cc4c3bd0a1ab43a4cf138147bb21895a29ae7af73732962af1bf091', 'afterMode': '100644', 'afterSha256': '9d672d52fd17b932adb27c16905aeb3ae154291cc974f219a9157dce39010dae'}, {'path': 'apps/web/lib/catalog/offer-url.ts', 'beforeMode': '100644', 'beforeSha256': 'f4587e6f917a009baf0be682c53b1e0f9f3ac862e4e2b71ae7bfcd3ed2cdc1e0', 'afterMode': '100644', 'afterSha256': 'bad4d584c804a3b006c15250fa72b6a835f646617fb24a9ab3e2591cca7909b9'}, {'path': 'apps/web/lib/catalog/prepared-europe-detail-city.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '3161fba85dcdc1b766591d2c624def5d15a5c8ed83bfb0aa1e00d5cacb667d2a'}, {'path': 'apps/web/lib/catalog/storage.ts', 'beforeMode': '100644', 'beforeSha256': '4dea231d5700b93e093b722c69d523d9a99275ab18ff8308e21ba6b02cee0c95', 'afterMode': '100644', 'afterSha256': 'd23cde60cc09466268946777a4fb25575b60150f2cb051757ea87cb24a5d5dd9'}, {'path': 'scripts/catalog-next/europe-pricing-worker-prices.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '9cdc8a07a134cb17a50799ec0eadfbf6844ab5ce4e0b7ad0621020511b6b8af6'}, {'path': 'scripts/catalog-next/europe-query-index.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '9e84b8810b3902aabdc472abdb1ab6b8a180b008843681609dc7ec893ff5a6ec'}, {'path': 'scripts/catalog-next/europe-query-semantics.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '73f4dc5fc7e62e3bb3296bba1154bceccb5daadf83cb59a8f8f7194a3ee65b87'}, {'path': 'tests/browser/europe-local-reader-fixture.tsx', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '8c8faebda5c5294f681611df83666070e82af839c45e6f9b3f7a5bcf029ff71d'}, {'path': 'tests/browser/europe-local-reader.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '26381e91e37d02babc0b357f320c631346ca9006d418e9d4b55ee644b31db57a'}, {'path': 'tests/europe-local-reader.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '44fad92d9e872efb0d77c4e01dca1ea6237df52f5c5f909742f5941f8ddbae89'}, {'path': 'tests/helpers/europe-local-reader-fixture.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'fb15c5232c3179f4813bbeb5d979bb1ec001f43f14ba1d86278b658af528c85e'}, {'path': 'tests/home-editorial-empty.test.ts', 'beforeMode': '100644', 'beforeSha256': '379900d6a4136b09220bfe3a2f410f6b4d0549174487c1787733e0907cbb5cb9', 'afterMode': '100644', 'afterSha256': 'ca289297932a32f1debd30c96bda7a538d35d1d4de6779c8903267adb832eba6'}, {'path': 'tests/offer-navigation-performance.test.ts', 'beforeMode': '100644', 'beforeSha256': '0f6f431049bd5b6f45e582cc5a9dee81e72143e8f3abf31556e4ea4449c4198c', 'afterMode': '100644', 'afterSha256': 'a6e7b5f68ed6fc910ff8aad4e10e01873f2f1cba9a363e86bff58ebbcdab9f6b'}, {'path': 'tests/prepared-china-detail-city.test.ts', 'beforeMode': '100644', 'beforeSha256': '67b4de7867f94f3b87a9d420e6068ec48956955bd2669fd4f2639adc987ed558', 'afterMode': '100644', 'afterSha256': '9e24cd828bdb94248b7d1b2272410968d1326f45b4b366a57cdce7db173cc484'}]
EUROPE_LOCAL_CODE_FILES = {row['path'] for row in EUROPE_LOCAL_REVIEWED_FILES}
EUROPE_LOCAL_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'catalog-europe-local-source-v1', 'retainedRuntime': 'cddbf8b56612f71b4a18f55417adde16704109ad', 'runtimeSha': 'd507e2cf1b5821d47497023e79150a45ea57a8af', 'runtimeTree': '0fa80e3bf6d2f17fdd519865a052a0434d705d81', 'runtimeDiffSha256': '51aa0c97e6017685ea60b88f073a881dbcb92945eaedb205df45562790b468f4', 'manifestSha256': '4d9b6f72c9eac3c9599eda9691c7a4f06fd7b99ce8468c0bef8b90fb65fdebb4', 'files': 37}
EUROPE_LOCAL_PRICING_RUNTIME = '64c6338e0db23c8999096bceefbf113c0136fe15'
EUROPE_LOCAL_PRICING_TREE = 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3'
EUROPE_LOCAL_RETAINED_PRICING_DIFF = '65f7491efb076ae66dcd1e0aadc821f805c4536d881bd99ace5febf6d0b4ffa0'
EUROPE_LOCAL_CANDIDATE_PRICING_DIFF = '614b7dd3a190e8bf1298fab5e4198819388d9bbbef469ffc61972e9c1995ef85'
EUROPE_LOCAL_CANDIDATE_PRICING_FILES = ('.github/workflows/ci.yml', '.github/workflows/crm-telegram-delivery.yml', '.github/workflows/verify-autobot.yml', '.github/workflows/verify-japan-drive-native.yml', '.github/workflows/verify-metrika-leads.yml', '.github/workflows/yandex-direct-feed.yml', 'apps/web/app/(crm)/api/crm/analytics/route.ts', 'apps/web/app/(crm)/api/crm/china-catalog-status/route.ts', 'apps/web/app/(crm)/api/crm/settings/metrika/route.ts', 'apps/web/app/(crm)/crm-responsive.css', 'apps/web/app/(crm)/crm/leads/page.tsx', 'apps/web/app/(crm)/crm/page.tsx', 'apps/web/app/(crm)/crm/settings/metrika/page.tsx', 'apps/web/app/(crm)/crm/site/page.tsx', 'apps/web/app/(public)/api/catalog/search/route.ts', 'apps/web/app/(public)/api/dealers/social-image/[asset]/route.ts', 'apps/web/app/(public)/api/privacy-request/route.ts', 'apps/web/app/(public)/cars/offer/[id]/history-identity.ts', 'apps/web/app/(public)/cars/offer/[id]/layout.tsx', 'apps/web/app/(public)/cars/offer/[id]/page.tsx', 'apps/web/app/(public)/consent/page.tsx', 'apps/web/app/(public)/cookies/page.tsx', 'apps/web/app/(public)/favorites/page.tsx', 'apps/web/app/(public)/feeds/yandex-auto/[file]/route.ts', 'apps/web/app/(public)/layout.tsx', 'apps/web/app/(public)/page.tsx', 'apps/web/app/(public)/results/results-impl.tsx', 'apps/web/app/(public)/s/[token]/page.tsx', 'apps/web/app/(public)/terms/page.tsx', 'apps/web/app/api/catalog/brand-counts/route.ts', 'apps/web/app/api/catalog/colors/route.ts', 'apps/web/app/api/catalog/georgia/route.ts', 'apps/web/app/api/catalog/green/route.ts', 'apps/web/app/api/catalog/home/route.ts', 'apps/web/app/api/catalog/korea-report/paid-report-reader.ts', 'apps/web/app/api/catalog/korea-report/route.ts', 'apps/web/app/api/catalog/models/route.ts', 'apps/web/app/api/catalog/recommendations/data.ts', 'apps/web/app/api/catalog/recommendations/handler.ts', 'apps/web/app/api/catalog/saved-previews/route.ts', 'apps/web/app/api/catalog/source-chassis/route.ts', 'apps/web/app/api/catalog/source-models/route.ts', 'apps/web/app/catalog-filter-compact.css', 'apps/web/app/robots.txt/route.ts', 'apps/web/components/analytics/AnalyticsChoiceNotice.tsx', 'apps/web/components/analytics/ConsentMetrika.tsx', 'apps/web/components/analytics/YandexMetrikaRouteTracker.tsx', 'apps/web/components/autobot/Autobot.tsx', 'apps/web/components/catalog/AjesCatalog.tsx', 'apps/web/components/catalog/AjesRail.tsx', 'apps/web/components/catalog/AuctionCardPrice.tsx', 'apps/web/components/catalog/BrandLogoRail.tsx', 'apps/web/components/catalog/CatalogBrandMultiSelect.tsx', 'apps/web/components/catalog/CatalogCard.tsx', 'apps/web/components/catalog/CatalogChassisContext.tsx', 'apps/web/components/catalog/CatalogChassisSelect.tsx', 'apps/web/components/catalog/CatalogContent.tsx', 'apps/web/components/catalog/CatalogCountLabel.tsx', 'apps/web/components/catalog/CatalogCover.tsx', 'apps/web/components/catalog/CatalogFilterDisclosure.tsx', 'apps/web/components/catalog/CatalogFilterUiEnhancer.tsx', 'apps/web/components/catalog/CatalogFilters.tsx', 'apps/web/components/catalog/CatalogHelpForm.tsx', 'apps/web/components/catalog/CatalogLoadMore.tsx', 'apps/web/components/catalog/CatalogPrice.tsx', 'apps/web/components/catalog/CatalogSelectionContext.tsx', 'apps/web/components/catalog/CatalogSortSelect.tsx', 'apps/web/components/catalog/DealerGreenCatalog.tsx', 'apps/web/components/catalog/DeferredOfferRecommendations.tsx', 'apps/web/components/catalog/FavoriteToggle.tsx', 'apps/web/components/catalog/GeorgiaCatalog.tsx', 'apps/web/components/catalog/GeorgiaCatalogView.tsx', 'apps/web/components/catalog/GreenCornerCatalog.tsx', 'apps/web/components/catalog/InlineOfferParameters.tsx', 'apps/web/components/catalog/JapanAuctionBadges.tsx', 'apps/web/components/catalog/JapanCatalogCount.tsx', 'apps/web/components/catalog/JapanRailFrame.tsx', 'apps/web/components/catalog/JapanSanctionsGuide.tsx', 'apps/web/components/catalog/MobileCatalogDropdowns.css', 'apps/web/components/catalog/OfferLeadForm.tsx', 'apps/web/components/catalog/OfferSpecificationsDisclosure.tsx', 'apps/web/components/catalog/PaidKoreaReportPanel.tsx', 'apps/web/components/catalog/PhotoBrowser.tsx', 'apps/web/components/catalog/PriceTrend.tsx', 'apps/web/components/catalog/RecoverablePhoto.tsx', 'apps/web/components/catalog/RelatedOffersView.tsx', 'apps/web/components/catalog/SellerPrice.tsx', 'apps/web/components/catalog/ShareLinkButton.tsx', 'apps/web/components/catalog/VehicleGallery.tsx', 'apps/web/components/catalog/VehicleModelSearch.tsx', 'apps/web/components/catalog/catalog-load-more-action.tsx', 'apps/web/components/catalog/catalog-sidebar.css', 'apps/web/components/catalog/green-corner-load-more-action.tsx', 'apps/web/components/catalog/japan-count-request.ts', 'apps/web/components/catalog/paid-korea-report-contract.ts', 'apps/web/components/catalog/protected-photo-retry.ts', 'apps/web/components/catalog/recommendation-types.ts', 'apps/web/components/catalog/useSavedCalculationPreview.ts', 'apps/web/components/crm/ActivityFeed.tsx', 'apps/web/components/crm/CrmLeadCard.tsx', 'apps/web/components/crm/CrmLiveAlerts.tsx', 'apps/web/components/crm/LeadActions.tsx', 'apps/web/components/crm/LeadBoard.tsx', 'apps/web/components/crm/LeadStatusHelp.tsx', 'apps/web/components/crm/SiteAnalytics.tsx', 'apps/web/components/crm/StaffPermissions.tsx', 'apps/web/components/crm/settings/MetrikaSettings.tsx', 'apps/web/components/dealers/DealerBrowsingContext.tsx', 'apps/web/components/dealers/DealerLeadActions.tsx', 'apps/web/components/dealers/DealerOfferMarkets.tsx', 'apps/web/components/dealers/DealerProfileContent.tsx', 'apps/web/components/dealers/DealerRequestContent.tsx', 'apps/web/components/dealers/DealerSelectionShare.tsx', 'apps/web/components/dealers/StartDealerSelection.tsx', 'apps/web/components/home/HomeJapanFilteredRail.tsx', 'apps/web/components/home/HomePageClient.tsx', 'apps/web/components/layout/OverlayBackHistory.tsx', 'apps/web/components/layout/PublicLegalFooter.tsx', 'apps/web/components/layout/PublicRouteScroll.tsx', 'apps/web/components/layout/RoutePreloader.tsx', 'apps/web/components/leads/PhoneInput.tsx', 'apps/web/components/leads/PublicLeadCapture.tsx', 'apps/web/components/leads/PublicLeadCaptureV2.tsx', 'apps/web/components/legal/CookieNotice.tsx', 'apps/web/components/results/LeadForm.tsx', 'apps/web/components/site/CollectionControls.tsx', 'apps/web/components/ui/useShareStatus.ts', 'apps/web/instrumentation.ts', 'apps/web/lib/attribution.ts', 'apps/web/lib/catalog/ajes-admission.ts', 'apps/web/lib/catalog/ajes-admitted-pricing.ts', 'apps/web/lib/catalog/ajes-catalog.ts', 'apps/web/lib/catalog/ajes-census-protocol.ts', 'apps/web/lib/catalog/ajes-census.ts', 'apps/web/lib/catalog/ajes-chassis-directory.ts', 'apps/web/lib/catalog/ajes-chassis-parser.ts', 'apps/web/lib/catalog/ajes-chassis-protocol.ts', 'apps/web/lib/catalog/ajes-client.ts', 'apps/web/lib/catalog/ajes-count-display.ts', 'apps/web/lib/catalog/ajes-count-pricing-context.ts', 'apps/web/lib/catalog/ajes-count-unavailable.ts', 'apps/web/lib/catalog/ajes-critical-read.ts', 'apps/web/lib/catalog/ajes-error-response.ts', 'apps/web/lib/catalog/ajes-filtered-page.ts', 'apps/web/lib/catalog/ajes-make-resolution.ts', 'apps/web/lib/catalog/ajes-model-resolution.ts', 'apps/web/lib/catalog/ajes-offer.ts', 'apps/web/lib/catalog/ajes-power-estimate.ts', 'apps/web/lib/catalog/ajes-public.ts', 'apps/web/lib/catalog/ajes-query-cache.ts', 'apps/web/lib/catalog/ajes-query.ts', 'apps/web/lib/catalog/ajes-read-receipt.ts', 'apps/web/lib/catalog/ajes-request-diagnostic.ts', 'apps/web/lib/catalog/ajes-result-filter.ts', 'apps/web/lib/catalog/ajes-runtime.ts', 'apps/web/lib/catalog/ajes-saved-search.ts', 'apps/web/lib/catalog/ajes-source-count.ts', 'apps/web/lib/catalog/ajes-source-selection.ts', 'apps/web/lib/catalog/ajes-ssr-read-evidence.ts', 'apps/web/lib/catalog/auction-grade-filter.ts', 'apps/web/lib/catalog/autopapa-georgia-source.ts', 'apps/web/lib/catalog/brand-navigation.ts', 'apps/web/lib/catalog/brands.ts', 'apps/web/lib/catalog/card-city-delivery.ts', 'apps/web/lib/catalog/catalog-filter-query.ts', 'apps/web/lib/catalog/catalog-routes.ts', 'apps/web/lib/catalog/catalog-sort.ts', 'apps/web/lib/catalog/china-catalog-status.ts', 'apps/web/lib/catalog/china-city-query.mjs', 'apps/web/lib/catalog/china-local-reader.ts', 'apps/web/lib/catalog/collection-controls-schema.ts', 'apps/web/lib/catalog/collection-controls.ts', 'apps/web/lib/catalog/detail-read-cache.ts', 'apps/web/lib/catalog/display-enrichment.ts', 'apps/web/lib/catalog/display-identity.ts', 'apps/web/lib/catalog/dubicars-owner-policy.ts', 'apps/web/lib/catalog/editorial.ts', 'apps/web/lib/catalog/encyclopedia-identity-master.ts', 'apps/web/lib/catalog/europe-city-query.mjs', 'apps/web/lib/catalog/europe-local-reader.ts', 'apps/web/lib/catalog/europe-saved-recommendations.ts', 'apps/web/lib/catalog/filter-scroll.ts', 'apps/web/lib/catalog/georgia-detail-presentation.ts', 'apps/web/lib/catalog/georgia-local-reader.ts', 'apps/web/lib/catalog/georgia-prepared-guard.ts', 'apps/web/lib/catalog/georgia-saved-recommendations.ts', 'apps/web/lib/catalog/georgia-year-policy.ts', 'apps/web/lib/catalog/green-corner.ts', 'apps/web/lib/catalog/green-detail-presentation.ts', 'apps/web/lib/catalog/green-local-reader.ts', 'apps/web/lib/catalog/green-prepared-guard.ts', 'apps/web/lib/catalog/green-saved-recommendations.ts', 'apps/web/lib/catalog/home-phase-timing.ts', 'apps/web/lib/catalog/image-quality.ts', 'apps/web/lib/catalog/inventory-admission.ts', 'apps/web/lib/catalog/japan-body-evidence.ts', 'apps/web/lib/catalog/japan-body-selection.ts', 'apps/web/lib/catalog/japan-chassis-options.ts', 'apps/web/lib/catalog/japan-delivered-preview.ts', 'apps/web/lib/catalog/japan-drive.ts', 'apps/web/lib/catalog/japan-mini-presentation.ts', 'apps/web/lib/catalog/japan-observed-chassis.ts', 'apps/web/lib/catalog/japan-sanctions-display.ts', 'apps/web/lib/catalog/japan-sanctions-reference.ts', 'apps/web/lib/catalog/japan-source-body.ts', 'apps/web/lib/catalog/japan-source-power.ts', 'apps/web/lib/catalog/japan-source-selection-sql.ts', 'apps/web/lib/catalog/japan-source-selection.ts', 'apps/web/lib/catalog/japan-vehicle-policy.ts', 'apps/web/lib/catalog/korea-city-query.mjs', 'apps/web/lib/catalog/korea-local-reader.ts', 'apps/web/lib/catalog/korea-saved-recommendations.ts', 'apps/web/lib/catalog/korea-year-policy.ts', 'apps/web/lib/catalog/live-business-pricing.ts', 'apps/web/lib/catalog/management-knowledge.ts', 'apps/web/lib/catalog/management-previews.ts', 'apps/web/lib/catalog/market-page.ts', 'apps/web/lib/catalog/market-selection.ts', 'apps/web/lib/catalog/mobilede-owner-policy.ts', 'apps/web/lib/catalog/model-suggestion-loader.ts', 'apps/web/lib/catalog/myauto-list-source.ts', 'apps/web/lib/catalog/offer-display-data.ts', 'apps/web/lib/catalog/offer-metadata.ts', 'apps/web/lib/catalog/offer-page-data.ts', 'apps/web/lib/catalog/offer-parameter-draft.ts', 'apps/web/lib/catalog/offer-quality.ts', 'apps/web/lib/catalog/offer-share.ts', 'apps/web/lib/catalog/offer-structured-data.ts', 'apps/web/lib/catalog/offer-url.ts', 'apps/web/lib/catalog/pickup-body.ts', 'apps/web/lib/catalog/prepared-china-detail-city.ts', 'apps/web/lib/catalog/prepared-europe-detail-city.ts', 'apps/web/lib/catalog/prepared-korea-detail-city.ts', 'apps/web/lib/catalog/prepared-price-comparison.ts', 'apps/web/lib/catalog/prepared-uae-detail-city.ts', 'apps/web/lib/catalog/presentation.ts', 'apps/web/lib/catalog/related-card-visibility.ts', 'apps/web/lib/catalog/safe-public-pricing.ts', 'apps/web/lib/catalog/saved-calculation-previews.ts', 'apps/web/lib/catalog/short-share.ts', 'apps/web/lib/catalog/social-image.ts', 'apps/web/lib/catalog/source-table-displacement.ts', 'apps/web/lib/catalog/spec-normalization.ts', 'apps/web/lib/catalog/storage.ts', 'apps/web/lib/catalog/types.ts', 'apps/web/lib/catalog/uae-city-query.mjs', 'apps/web/lib/catalog/uae-local-reader.ts', 'apps/web/lib/catalog/uae-saved-recommendations.ts', 'apps/web/lib/catalog/yandex-direct-feed.ts', 'apps/web/lib/catalog/yandex-direct-scenario.ts', 'apps/web/lib/cookie-notice.ts', 'apps/web/lib/crm-permissions.ts', 'apps/web/lib/crm.ts', 'apps/web/lib/dealers/public-showcase.ts', 'apps/web/lib/dealers/selection-clipboard.ts', 'apps/web/lib/dealers/selection-share-server.ts', 'apps/web/lib/dealers/selection-share.ts', 'apps/web/lib/dealers/social-preview-assets.ts', 'apps/web/lib/encyclopedia/calculation-index.ts', 'apps/web/lib/encyclopedia/japan-chassis-drive.ts', 'apps/web/lib/encyclopedia/japan-chassis-drive/manifest.ts', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0000.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0001.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0002.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0003.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0004.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0005.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0006.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0007.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0008.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0009.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0010.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0011.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0012.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0013.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0014.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0015.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0016.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0017.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0018.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0019.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0020.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0021.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0022.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0023.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0024.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0025.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0026.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0027.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0028.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0029.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0030.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0031.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0032.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0033.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0034.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0035.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0036.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0037.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0038.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0039.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0040.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0041.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0042.json', 'apps/web/lib/encyclopedia/japan-chassis-drive/part-0043.json', 'apps/web/lib/lead-intake.ts', 'apps/web/lib/lead-submit-client.ts', 'apps/web/lib/location/selected-city.ts', 'apps/web/lib/metrika-client.ts', 'apps/web/lib/metrika-crm.ts', 'apps/web/lib/metrika-pageviews.ts', 'apps/web/lib/metrika-reports.ts', 'apps/web/lib/privacy-consent.ts', 'apps/web/lib/privacy-documents.ts', 'docs/advertising/yandex-direct-feed.md', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/README.md', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/canonical-make-names.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/extraction-issues.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/inputs.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/manifest.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/manufacturer-evidence.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0000.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0001.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0002.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0003.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0004.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0005.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0006.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0007.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0008.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0009.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0010.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0011.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0012.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0013.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0014.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0015.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0016.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0017.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0018.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0019.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0020.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0021.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0022.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0023.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0024.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0025.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0026.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0027.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0028.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0029.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0030.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0031.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0032.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0033.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0034.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0035.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0036.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0037.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0038.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0039.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0040.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0041.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/prior-runtime.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/qualified-brand-code-evidence.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/reviewed-make-aliases.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/source-cell-verification.json', 'docs/encyclopedia/japan-chassis-drive-2026-12-08/source-manifest.json', 'docs/integrations/metrika-crm.md', 'scripts/catalog-next/europe-pricing-worker-prices.mjs', 'scripts/catalog-next/europe-query-index.mjs', 'scripts/catalog-next/europe-query-semantics.mjs', 'scripts/catalog-next/georgia-generation.mjs', 'scripts/catalog-next/georgia-query-index.mjs', 'scripts/catalog-next/green-generation.mjs', 'scripts/catalog-next/green-query-index.mjs', 'scripts/catalog-next/korea-pricing-worker-prices.mjs', 'scripts/catalog-next/korea-query-index.mjs', 'scripts/catalog-next/korea-query-semantics.mjs', 'scripts/catalog-next/uae-pricing-worker-prices.mjs', 'scripts/catalog-next/uae-query-index.mjs', 'scripts/catalog-next/uae-query-semantics.mjs', 'scripts/crm-metrika-delivery.ts', 'scripts/encyclopedia/build-japan-drive-reference-20261208.py', 'scripts/encyclopedia/research-batch.mjs', 'scripts/encyclopedia/test-japan-drive-reference-20261208.py', 'scripts/publish-yandex-direct-feed.mjs', 'scripts/verify-lead-recovery.ts', 'tests/ajes-admitted-pricing.test.ts', 'tests/ajes-catalog-count-continuation.test.ts', 'tests/ajes-catalog-failure-diagnostic.test.ts', 'tests/ajes-catalog-progressive.test.ts', 'tests/ajes-census.test.ts', 'tests/ajes-count-display.test.ts', 'tests/ajes-count-pricing-context.test.ts', 'tests/ajes-count-progressive.test.ts', 'tests/ajes-count-unavailable.test.ts', 'tests/ajes-critical-read-recovery.test.ts', 'tests/ajes-detail-queue-recovery.test.ts', 'tests/ajes-disabled-response.test.ts', 'tests/ajes-empty-detail-validation.test.ts', 'tests/ajes-empty-page-validation.test.ts', 'tests/ajes-filtered-page.test.ts', 'tests/ajes-http-failure-diagnostic.test.ts', 'tests/ajes-japan-feed.test.ts', 'tests/ajes-japan-only.test.ts', 'tests/ajes-list-admission.test.ts', 'tests/ajes-model-cursor-continuity.test.ts', 'tests/ajes-model-loader.test.ts', 'tests/ajes-model-recovery.test.ts', 'tests/ajes-prepared-admission.test.ts', 'tests/ajes-pricing-read-recovery.test.ts', 'tests/ajes-query-stability.test.ts', 'tests/ajes-queue-fallback.test.ts', 'tests/ajes-rail-late-count.test.ts', 'tests/ajes-read-receipt.test.ts', 'tests/ajes-ready-metadata.test.ts', 'tests/ajes-recovery-isolation.test.ts', 'tests/ajes-saved-source-fields.test.ts', 'tests/ajes-source-count-display.test.ts', 'tests/ajes-source-count.test.ts', 'tests/ajes-source-selection-page.test.ts', 'tests/ajes-source-selection.test.ts', 'tests/ajes-ssr-read-evidence.test.ts', 'tests/browser/ajes-pagination-fixture.tsx', 'tests/browser/ajes-pagination.mjs', 'tests/browser/analytics-choice-fixture.tsx', 'tests/browser/analytics-choice.mjs', 'tests/browser/catalog-filter-controls-fixture.tsx', 'tests/browser/catalog-filter-controls.mjs', 'tests/browser/catalog-filter-persistence-fixture.tsx', 'tests/browser/catalog-filter-persistence.mjs', 'tests/browser/catalog-load-more.mjs', 'tests/browser/catalog-navigation-recovery.mjs', 'tests/browser/catalog-photo-retry-fixture.tsx', 'tests/browser/catalog-photo-retry.mjs', 'tests/browser/catalog-range-commit-fixture.tsx', 'tests/browser/catalog-range-commit.mjs', 'tests/browser/catalog-short-results-layout-fixture.tsx', 'tests/browser/catalog-short-results-layout.mjs', 'tests/browser/catalog-sidebar-check.mjs', 'tests/browser/catalog-sidebar-fixture.tsx', 'tests/browser/collection-controls.mjs', 'tests/browser/cookie-notice-fixture.tsx', 'tests/browser/cookie-notice.mjs', 'tests/browser/crm-mobile-layout.mjs', 'tests/browser/dealer-selection-share-fallback-fixture.tsx', 'tests/browser/dealer-selection-share-fallback.mjs', 'tests/browser/dealer-selection.mjs', 'tests/browser/europe-local-reader-fixture.tsx', 'tests/browser/europe-local-reader.mjs', 'tests/browser/georgia-local-reader-fixture.tsx', 'tests/browser/georgia-local-reader.mjs', 'tests/browser/georgia-related-offers-fixture.tsx', 'tests/browser/georgia-related-offers.mjs', 'tests/browser/green-local-reader-fixture.tsx', 'tests/browser/green-local-reader.mjs', 'tests/browser/home-count.mjs', 'tests/browser/japan-catalog-city-fixture.tsx', 'tests/browser/japan-catalog-city.mjs', 'tests/browser/japan-chassis-reliability-fixture.tsx', 'tests/browser/japan-chassis-reliability.mjs', 'tests/browser/japan-drive-count-fixture.tsx', 'tests/browser/japan-drive-count.mjs', 'tests/browser/japan-drive-fixture.tsx', 'tests/browser/japan-drive.mjs', 'tests/browser/japan-filter-directory.mjs', 'tests/browser/japan-mini-related-count-fixture.tsx', 'tests/browser/japan-mini-related-count.mjs', 'tests/browser/japan-sanctions-guide-fixture.tsx', 'tests/browser/japan-sanctions-guide.mjs', 'tests/browser/japan-shared-links-fixture.tsx', 'tests/browser/japan-shared-links.mjs', 'tests/browser/metrika-fixture.tsx', 'tests/browser/metrika.mjs', 'tests/browser/mobile-filter-overlays.mjs', 'tests/browser/model-search-controls.mjs', 'tests/browser/model-suggestions.mjs', 'tests/browser/offer-share-fixture.tsx', 'tests/browser/offer-share.mjs', 'tests/browser/paid-korea-report-fixture.tsx', 'tests/browser/paid-korea-report.mjs', 'tests/browser/prepared-china-detail-city-fixture.tsx', 'tests/browser/prepared-china-detail-city.mjs', 'tests/browser/qr-gallery-preview.mjs', 'tests/browser/review-management.mjs', 'tests/browser/selection-filter-usability-fixture.tsx', 'tests/browser/selection-filter-usability.mjs', 'tests/browser/selection-navigation-fixture.tsx', 'tests/browser/selection-navigation.mjs', 'tests/browser/selection-social-preview.mjs', 'tests/browser/site-chat.mjs', 'tests/browser/staff-selection-entry-fixture.tsx', 'tests/browser/staff-selection-entry.mjs', 'tests/browser/sticky-catalog.mjs', 'tests/browser/uae-local-reader-fixture.tsx', 'tests/browser/uae-local-reader.mjs', 'tests/catalog-brand-navigation.test.ts', 'tests/catalog-current-read-model-empty-market-policy.test.ts', 'tests/catalog-editable-power-scenario.test.ts', 'tests/catalog-filter-scroll.test.ts', 'tests/catalog-japan-filter-rail.test.ts', 'tests/catalog-japan-price-display.test.ts', 'tests/catalog-japan-redirect.test.ts', 'tests/catalog-market-page-boundary.test.ts', 'tests/catalog-market-page-city.test.ts', 'tests/catalog-model-year-quota.test.ts', 'tests/catalog-multiselect.test.ts', 'tests/catalog-next-home-isolation.test.ts', 'tests/catalog-next-home-parallel.test.ts', 'tests/catalog-next-home-phase-timing.test.ts', 'tests/catalog-next-local-reader.test.ts', 'tests/catalog-next-query-index.test.ts', 'tests/catalog-operations.test.ts', 'tests/catalog-owner-open-inventory.test.ts', 'tests/catalog-page-request.test.ts', 'tests/catalog-photo-retry.test.ts', 'tests/catalog-reference-routes.test.ts', 'tests/china-catalog-status.test.ts', 'tests/china-year-policy.test.ts', 'tests/cookie-notice.test.ts', 'tests/crm-new-section-access.test.ts', 'tests/crm-staff-permissions-route.test.ts', 'tests/dealer-document-workspace.test.ts', 'tests/dealer-selection-clipboard.test.ts', 'tests/dealer-selection-share.test.ts', 'tests/encyclopedia-directory-aliases.test.ts', 'tests/europe-local-reader.test.ts', 'tests/fixtures/paid-korea-report.json', 'tests/georgia-composite-reader.test.ts', 'tests/georgia-local-reader.test.ts', 'tests/georgia-offer-structured-data.test.ts', 'tests/georgia-price-trend-render.test.ts', 'tests/georgia-recommendations.test.ts', 'tests/georgia-year-policy.test.ts', 'tests/green-local-reader.test.ts', 'tests/green-offer-structured-data.test.ts', 'tests/helpers/europe-local-reader-fixture.mjs', 'tests/helpers/georgia-local-reader-fixture.mjs', 'tests/helpers/green-local-reader-fixture.mjs', 'tests/helpers/japan-chassis-public-offers.ts', 'tests/helpers/korea-local-reader-fixture.mjs', 'tests/helpers/selection-social-preview-fixture.mjs', 'tests/helpers/uae-local-reader-fixture.mjs', 'tests/home-editorial-empty.test.ts', 'tests/home-initial-catalog.test.ts', 'tests/home-japan-preview.test.ts', 'tests/japan-auction-sort-label.test.ts', 'tests/japan-body-evidence.test.ts', 'tests/japan-body-selection.test.ts', 'tests/japan-catalog-city.test.ts', 'tests/japan-chassis-corpus.test.ts', 'tests/japan-chassis-directory.test.ts', 'tests/japan-chassis-drive.test.ts', 'tests/japan-chassis-parser.test.ts', 'tests/japan-chassis-route-integration.test.ts', 'tests/japan-count-lifecycle.test.ts', 'tests/japan-default-fuel.test.ts', 'tests/japan-delivered-preview.test.ts', 'tests/japan-drive-admission.test.ts', 'tests/japan-drive-candidate-page.test.ts', 'tests/japan-drive-pricing-regression.test.ts', 'tests/japan-drive-saved-search.test.ts', 'tests/japan-drive-sql-budget.test.ts', 'tests/japan-drive.test.ts', 'tests/japan-literal-source-selection.test.ts', 'tests/japan-mini-presentation.test.ts', 'tests/japan-model-directory-metadata.test.ts', 'tests/japan-multi-chassis.test.ts', 'tests/japan-observed-chassis.test.ts', 'tests/japan-preview-consistency.test.ts', 'tests/japan-rail-visibility.test.ts', 'tests/japan-recommendations.test.ts', 'tests/japan-sanctions-guide.test.ts', 'tests/japan-shared-links-routing.test.ts', 'tests/japan-shared-query.test.ts', 'tests/japan-source-body.test.ts', 'tests/japan-source-power.test.ts', 'tests/japan-source-selection-completeness.test.ts', 'tests/japan-source-selection.test.ts', 'tests/japan-ui-completion.test.ts', 'tests/japan-vehicle-policy.test.ts', 'tests/kcar-calendar-year.test.ts', 'tests/korea-local-reader.test.ts', 'tests/korea-year-policy.test.ts', 'tests/lead-submit-client.test.ts', 'tests/metrika-crm.test.ts', 'tests/miniapp-lead-source.test.ts', 'tests/model-directory-markets.test.ts', 'tests/offer-navigation-performance.test.ts', 'tests/offer-share.test.ts', 'tests/offer-url-ajes-identity.test.ts', 'tests/paid-korea-report-contract.test.ts', 'tests/paid-korea-report-reader.test.ts', 'tests/paid-korea-report-render.test.ts', 'tests/prepared-china-detail-city.test.ts', 'tests/privacy-consent.test.ts', 'tests/privacy-routes.test.ts', 'tests/public-page-recovery.test.ts', 'tests/reg-service-destinations.test.mjs', 'tests/related-offer-selection.test.ts', 'tests/selection-social-preview.test.ts', 'tests/short-share.test.ts', 'tests/uae-local-reader.test.ts', 'tests/yandex-direct-feed.test.ts', 'tests/yandex-metrika.test.ts')
EUROPE_LOCAL_ROOT = Path('/opt/avtocena/catalog-europe')
EUROPE_LOCAL_MOUNT = '/run/avtocena-europe-catalog'

UAE_LOCAL_ROOT = Path('/opt/avtocena/catalog-uae')
UAE_LOCAL_MOUNT = '/run/avtocena-uae-catalog'

# Green is enabled only after the independently reviewed successor is bound.
GREEN_LOCAL_CODE_SCOPE = 'catalog-green-local-v1'
GREEN_LOCAL_TIMING_POLICY = 'green-functional-observed-timing-v1'
GREEN_LOCAL_PROTECTED_EXCEPTIONS = ['apps/web/lib/encyclopedia/calculation-index.ts']
GREEN_BUNDLED_RUNTIME_TREE = '7cd6380a11f4daf812974b06b44cc3aa0cb81248'
GREEN_BUNDLED_GIT_FILES = [{'gitBlobSha1': '0f3aab7b7c5af10fc621d221754fee42ee0365d7', 'path': 'data/catalog/knowledge-core/chunks/models-0001.json'}, {'gitBlobSha1': 'ef632b550d2fc99e55633eec445ff978ef2e8afd', 'path': 'data/catalog/knowledge-core/chunks/models-0002.json'}, {'gitBlobSha1': '3bb46e3a13c8dba8b0cf0b7941ea3e69344266a7', 'path': 'data/catalog/knowledge-core/chunks/models-0003.json'}, {'gitBlobSha1': 'c748ff6381314c51187c9e22b1e5e6d61aaaa7d2', 'path': 'data/catalog/knowledge-core/chunks/models-0004.json'}, {'gitBlobSha1': 'e221bb642efe2b7051582033c30d9369de55f5d6', 'path': 'data/catalog/knowledge-core/chunks/variants-0001.json'}, {'gitBlobSha1': '981aa845a76e33b931b631b83911919df9bca890', 'path': 'data/catalog/knowledge-core/chunks/variants-0002.json'}, {'gitBlobSha1': '76ff8c0872a7845fb214f00032038c8e3d62f067', 'path': 'data/catalog/knowledge-core/chunks/variants-0003.json'}, {'gitBlobSha1': '53ea4e27f13c04ab6742ffd5c5bdfa50b6409b1a', 'path': 'data/catalog/knowledge-core/chunks/variants-0004.json'}, {'gitBlobSha1': '9b51280a1d6353f125a51cb5be04e52bedd07d22', 'path': 'data/catalog/knowledge-core/chunks/variants-0005.json'}, {'gitBlobSha1': 'c611e65f2ca8c87e9e44e067bba6a690aee872fd', 'path': 'data/catalog/knowledge-core/chunks/variants-0006.json'}, {'gitBlobSha1': 'bb32f6505643a3354950ad861ce6cd1ce81400d5', 'path': 'data/catalog/knowledge-core/chunks/variants-0007.json'}, {'gitBlobSha1': '2ba620983a0ce8f3763d042c1476f861766a77cc', 'path': 'data/catalog/knowledge-core/chunks/variants-0008.json'}, {'gitBlobSha1': '6977229686da50228542ef60ec799e9bc4d1b57f', 'path': 'data/catalog/knowledge-core/chunks/variants-0009.json'}, {'gitBlobSha1': 'e51013dd43d4e935b69966ae0eec71cfefee258f', 'path': 'data/catalog/knowledge-core/chunks/variants-0010.json'}, {'gitBlobSha1': '2d4d71efa6048a354d345fea3368547327b3cf93', 'path': 'data/catalog/knowledge-core/chunks/variants-0011.json'}, {'gitBlobSha1': '73e3868171bd2eab54012f57a238cbe14814d47d', 'path': 'data/catalog/knowledge-core/chunks/variants-0012.json'}, {'gitBlobSha1': '6d21f92966d5afab2ed3827c28788b075501dd83', 'path': 'data/catalog/knowledge-core/chunks/variants-0013.json'}, {'gitBlobSha1': 'c8aec41dd5f1b5182251e1db381556e72d16371f', 'path': 'data/catalog/knowledge-core/chunks/variants-0014.json'}, {'gitBlobSha1': '3fbbc2f608d5e9f1aa259eb78064b5f7ea3ee70e', 'path': 'data/catalog/knowledge-core/chunks/variants-0015.json'}, {'gitBlobSha1': 'ae9d6e8ae278e7cd8306b97571266f17e56c7a60', 'path': 'data/catalog/knowledge-core/chunks/variants-0016.json'}, {'gitBlobSha1': '0b215849f32f45cffe6d7bb00301ec683d119196', 'path': 'data/catalog/knowledge-core/chunks/variants-0017.json'}, {'gitBlobSha1': 'c45cf4e350e4b10f4b8ebdc9b4efe6c81f38cac0', 'path': 'data/catalog/knowledge-core/chunks/variants-0018.json'}, {'gitBlobSha1': '6ff0f22a5d442440e5fc0997d29fb5aad350ad77', 'path': 'data/catalog/knowledge-core/chunks/variants-0019.json'}, {'gitBlobSha1': '9f61efae9e05cd2025f1f6690b584f8f3e041040', 'path': 'data/catalog/knowledge-core/chunks/variants-0020.json'}, {'gitBlobSha1': 'd71345c03cb5c2a042c26d2ea69e84d7c66763b5', 'path': 'data/catalog/knowledge-core/chunks/variants-0021.json'}, {'gitBlobSha1': 'c361f4a417a711cb2986ce1d83e5d861a1a1d446', 'path': 'data/catalog/knowledge-core/chunks/variants-0022.json'}, {'gitBlobSha1': '0888d11a75bd8d2e5ba7502344a1a7f58c0fbfcb', 'path': 'data/catalog/knowledge-core/chunks/variants-0023.json'}, {'gitBlobSha1': '1fa52126d895948a5c16b56ce4a92dd4dd8b8b91', 'path': 'data/catalog/knowledge-core/chunks/variants-0024.json'}, {'gitBlobSha1': 'f0e6eb9e6f2e07bb945d4d55030c646eccab35de', 'path': 'data/catalog/knowledge-core/chunks/variants-0025.json'}, {'gitBlobSha1': 'e539e9ad36dbc9242edcbfd0a9119600088fc0dd', 'path': 'data/catalog/knowledge-core/chunks/variants-0026.json'}, {'gitBlobSha1': '4051096333ba0eb989168ab6f4c24cc813595479', 'path': 'data/catalog/knowledge-core/chunks/variants-0027.json'}, {'gitBlobSha1': 'deb785efb0e7560cae55c4ed8b1ab98136c3746b', 'path': 'data/catalog/knowledge-core/chunks/variants-0028.json'}, {'gitBlobSha1': 'fa799b0fb05019d025152bec3d07903e76a0c0e6', 'path': 'data/catalog/knowledge-core/chunks/variants-0029.json'}, {'gitBlobSha1': '769d7706c0bbb918f1bd18bd757315563d5bc1b1', 'path': 'data/catalog/knowledge-core/chunks/variants-0030.json'}, {'gitBlobSha1': 'b6aaa7fd27c34fc1ffb079bdb5b973233dbc690a', 'path': 'data/catalog/knowledge-core/chunks/variants-0031.json'}, {'gitBlobSha1': 'c7eab0c0a99db342d89049648a9dd8af293358a4', 'path': 'data/catalog/knowledge-core/chunks/variants-0032.json'}, {'gitBlobSha1': 'cd2c966c1dd89a5d4f007fbb9fc1613553485ea9', 'path': 'data/catalog/knowledge-core/chunks/variants-0033.json'}, {'gitBlobSha1': '6286b6f1c13faf411b00402c46966433689c4e31', 'path': 'data/catalog/knowledge-core/chunks/variants-0034.json'}, {'gitBlobSha1': '13ab02877a3ba538ec37fa7b74c6fe902ad12740', 'path': 'data/catalog/knowledge-core/chunks/variants-0035.json'}, {'gitBlobSha1': '004e484a4a1671ce0e15f13d119517c72fb391ef', 'path': 'data/catalog/knowledge-core/chunks/variants-0036.json'}, {'gitBlobSha1': 'ca7ab53c8895621599891cfcea682675103fd8c9', 'path': 'data/catalog/knowledge-core/chunks/variants-0037.json'}, {'gitBlobSha1': '76a045507421d986fefcb089f2dad47d9a50e805', 'path': 'data/catalog/knowledge-core/chunks/variants-0038.json'}, {'gitBlobSha1': '9fb63a3adb27dc09ecf69f416ae9e2d72b8859ff', 'path': 'data/catalog/knowledge-core/chunks/variants-0039.json'}, {'gitBlobSha1': '77ca1c4ef612098a9acb4492ab36840ff1c9c132', 'path': 'data/catalog/knowledge-core/chunks/variants-0040.json'}, {'gitBlobSha1': 'bbf5b31bb4b41d54e34af73f92a28083cf158e89', 'path': 'data/catalog/knowledge-core/chunks/variants-0041.json'}, {'gitBlobSha1': '4a32716bc00f5d35365e99dadfdd595a09ef47c4', 'path': 'data/catalog/knowledge-core/chunks/variants-0042.json'}, {'gitBlobSha1': 'b0852e82477a96a8d417963694bab9e29d8bed21', 'path': 'data/catalog/knowledge-core/chunks/variants-0043.json'}, {'gitBlobSha1': 'e1664dcbb53ec6ec7af96b8201a5ebc0df02babe', 'path': 'data/catalog/knowledge-core/chunks/variants-0044.json'}, {'gitBlobSha1': 'd4666cf5c0ffe01e5df83896af2d887d20f843d1', 'path': 'data/catalog/knowledge-core/chunks/variants-0045.json'}, {'gitBlobSha1': '03ef1570b5538ddcd96ed01a2a2da1c65388e927', 'path': 'data/catalog/knowledge-core/chunks/variants-0046.json'}, {'gitBlobSha1': '1c51a5102fb800ca1b5ae5b5ace0ba93948b7d22', 'path': 'data/catalog/knowledge-core/chunks/variants-0047.json'}, {'gitBlobSha1': 'ea00dfc306a496f098782c26473073cb4644f839', 'path': 'data/catalog/knowledge-core/chunks/variants-0048.json'}, {'gitBlobSha1': '73cc533d827eb5f1fdf6a5f4a97dc08531a28e0c', 'path': 'data/catalog/knowledge-core/chunks/variants-0049.json'}, {'gitBlobSha1': 'a5ec772a739bc564ef6dc461a5533819b00a92ef', 'path': 'data/catalog/knowledge-core/manifest.json'}, {'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c', 'path': 'data/catalog/power-knowledge/vehicles.json'}, {'gitBlobSha1': '76f476ead4f82b191a2b047e9df6e62ec54d6d46', 'path': 'data/catalog/power-reference/30-minute-power.json'}, {'gitBlobSha1': '5cea6a0202e6ad0986bb5f23518d2bbb0cdd2f1c', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/brands-0001.json'}, {'gitBlobSha1': 'ca4d5e78629e4c7567d67930d02654a78ce7e1df', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/brands-0002.json'}, {'gitBlobSha1': 'a837e4b1f0189cbef6f0649531216a6b96c7f0ea', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/models-0001.json'}, {'gitBlobSha1': 'cfa44e5ba379740140f8965ebd62a568ed0ecaf2', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/models-0002.json'}, {'gitBlobSha1': 'bfb24158e9c55d92a715dee00ab9ad429d0484ba', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/models-0003.json'}, {'gitBlobSha1': 'b3d96eb4efe61232bba3e748ca81a7a86f5a09c0', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/models-0004.json'}, {'gitBlobSha1': 'd286913c53a9eae985c4da4e36d89c577d4fd609', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/models-0005.json'}, {'gitBlobSha1': '2b3d4d17c6e86ecedb110ef7ab2b6e7f3c5a2133', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/models-0006.json'}, {'gitBlobSha1': '5b12ddef470d3cbe338d6b3ba02e574f81d356bc', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/models-0007.json'}, {'gitBlobSha1': 'b06cf2c8ee0b09474f9e5bae9fff89291809f9bc', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0001.json'}, {'gitBlobSha1': '4c09ac6daa6d5b2cc4c846634caf113699c1cfe5', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0002.json'}, {'gitBlobSha1': '4b45b6fe2b11aa8d733520252a1c6d91efd74060', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0003.json'}, {'gitBlobSha1': '1132850c654ff330be50561733892284c8da9259', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0004.json'}, {'gitBlobSha1': '3c9d317d02ead930609ecda7a377784b1a3d87c4', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0005.json'}, {'gitBlobSha1': '09978ef8f1113127f232bc19774adef13676edec', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0006.json'}, {'gitBlobSha1': '708fdcd0dc14a20baf9fd3927670398b72fc0e9e', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0007.json'}, {'gitBlobSha1': '01cefda1b32d5b5b827233c7428a6290cff50b00', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0008.json'}, {'gitBlobSha1': 'da266bf83cfe223d8ca016c61fee468f21face9d', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0009.json'}, {'gitBlobSha1': '93dc38680722fdc70d840e95c58b129cab85322a', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0010.json'}, {'gitBlobSha1': 'be01a5e45fe4e8aa90d7c2d2999311f9fce4ebf4', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0011.json'}, {'gitBlobSha1': '4d8d7c4bb2a9868a66a20041884a81477592daa9', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0012.json'}, {'gitBlobSha1': '8512c19f4601fbbefbc9f300bebee6c3eefb2586', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0013.json'}, {'gitBlobSha1': 'd72744b6e228e094dbe523e2180846236079b443', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0014.json'}, {'gitBlobSha1': 'cf830d7831c9bc2ffef1d58899d2f38bcea16ea5', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0015.json'}, {'gitBlobSha1': 'b0e07e465f2eae47af134eba7fed3061714ff8ff', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0016.json'}, {'gitBlobSha1': 'f9f8b5a2090f8dd3e53e6b33d8d6e5c27fc985d1', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0017.json'}, {'gitBlobSha1': '59f948101c2fe7e8eaa8a0ba60684c653dd4c7d0', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0018.json'}, {'gitBlobSha1': '9238cb32612c6eb4db17e4c9951ac4882464057c', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0019.json'}, {'gitBlobSha1': 'c9ad8dc9e2d29e83aa87137e3d3ded1b058bdbda', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0020.json'}, {'gitBlobSha1': 'faeb9f1bf4e0cd7c22d4a10739203a93d5d53918', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0021.json'}, {'gitBlobSha1': '1bf351d5a5dcbc9858f2c4bf445f7598b5cdf1b8', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0022.json'}, {'gitBlobSha1': '813ea2ac5ac86ae48f302f1731e568a6c94659fa', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0023.json'}, {'gitBlobSha1': '4a0055588cc5464af7cfb775908faaa3a832c6c0', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0024.json'}, {'gitBlobSha1': '8eb2dfa16f9379c1af3177bedf9226743d31eccb', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0025.json'}, {'gitBlobSha1': '441d171ad7c7ffcb2179e9450dffd4de539b2d74', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0026.json'}, {'gitBlobSha1': '699ddcb2ac72b371eb1f7573db6dcdbc00e8ac79', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0027.json'}, {'gitBlobSha1': 'bb48672bad6c0303d9a96cbffa1510f83ba45fa9', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0028.json'}, {'gitBlobSha1': '27aa51b0838ea82232129af4d1028e2c45ecf106', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0029.json'}, {'gitBlobSha1': 'b7d57c7346c76927f9aafb7f18011c3607b13b85', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0030.json'}, {'gitBlobSha1': 'f9c37ea6832765922b642b903c7f4c6980579b9e', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0031.json'}, {'gitBlobSha1': '54bb14e5af6479802e3123036a59ad2d79f815c7', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0032.json'}, {'gitBlobSha1': 'f677831b8ae9dcb80ad8b646ada9d9692d1b0f66', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0033.json'}, {'gitBlobSha1': 'c4f9c322c8e118e8a0fcdfdf9620fbe08d5e322b', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0034.json'}, {'gitBlobSha1': 'cc730a70b9d8a6a9495a5496e867ff99d24c44d5', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0035.json'}, {'gitBlobSha1': 'bf20b1d38044b76642903fbe958d8c7a89dbe364', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0036.json'}, {'gitBlobSha1': 'f6d660ca543c3db8321620c3133834e426894695', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0037.json'}, {'gitBlobSha1': 'b0cbf81a9142e302b8028f77e4fe99de54511ee5', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0038.json'}, {'gitBlobSha1': 'b5f9cf785f0f0c77999c34ef05bb551f3eeb1c78', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0039.json'}, {'gitBlobSha1': 'a0bd388acbcb634171b0fa8af406dceb5227a6a8', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0040.json'}, {'gitBlobSha1': '02ec84b766833bb9a3efcd72739ceb8b9a88efa2', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0041.json'}, {'gitBlobSha1': '34cb4ecb3047f3d53a01b82868901e6db7c30855', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0042.json'}, {'gitBlobSha1': 'e5057c36ff70d5fd0ea52b030bad93f0af3fc480', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0043.json'}, {'gitBlobSha1': 'c6bc0a8175dfd711883589aeb6ac2664e1f850bb', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0044.json'}, {'gitBlobSha1': 'f7bd6cfb2782073c42c6935701086d7c3d5d53c2', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0045.json'}, {'gitBlobSha1': 'd6f0e6835d4e796e8f1b1139f7b9eed460b3d3d6', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0046.json'}, {'gitBlobSha1': '5e64710bca4364b575c142d6eaecc1b1d69f3491', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0047.json'}, {'gitBlobSha1': 'fb070ddaa679ea0419726b6c1acd575762cb0665', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0048.json'}, {'gitBlobSha1': 'e1120f7cad5f7781385bc02f43bd5ab491cc4ddf', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0049.json'}, {'gitBlobSha1': '9909b9a4590a8c65dcfa2e6fde93540b8aab1af7', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0050.json'}, {'gitBlobSha1': '9c17c768883efc1a894b29d33a384500541639f9', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0051.json'}, {'gitBlobSha1': '7a362cb1b5c2db5be0f1465053eb5399648c690e', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0052.json'}, {'gitBlobSha1': '700d76d97228adcc48b92306d8db705469016601', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0053.json'}, {'gitBlobSha1': 'def4bd9b5b098c7a22b7bd4908049f76e0695106', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0054.json'}, {'gitBlobSha1': '773a30b02b0d4d0da3fe552b0838f7b961755b18', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0055.json'}, {'gitBlobSha1': 'aa0bf05e39ba2ce91e962a063870197c114d3d03', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0056.json'}, {'gitBlobSha1': 'c9654ace6b4b6a0866dd02fd306902a75c76b38e', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0057.json'}, {'gitBlobSha1': '956fe92c1e67588e8f637c0c4db72d363d9fe5ab', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0058.json'}, {'gitBlobSha1': 'f07eb6ec5691699dee3640a3dfffb4697a4c7a97', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0059.json'}, {'gitBlobSha1': 'f1c6e16bf1ce2281c4611868012c731fa3bf4567', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0060.json'}, {'gitBlobSha1': '8fa264ff341132cc5cef2782edc1f2c079162a3b', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0061.json'}, {'gitBlobSha1': '39b7af36919d1a8aaf3db4eb41238ab455b80bcf', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0062.json'}, {'gitBlobSha1': '2c09b13ec641f5337ad8b5c6bf22e681e249eba0', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0063.json'}, {'gitBlobSha1': '984a28d3e38cd68d004af9ae6a6ab6ee0c181102', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0064.json'}, {'gitBlobSha1': '2f33a21ee0fb25fc8e4a09b5dbb95d6ced5826ea', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0065.json'}, {'gitBlobSha1': 'faf3b392e6b57e9d22f145f1b168100ec8628778', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0066.json'}, {'gitBlobSha1': '518e8b32d80b219a7cbdea4b87b3dbd1878a2e52', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0067.json'}, {'gitBlobSha1': '967be02801a4a205badbd9bda66f9a69ce5de1b3', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0068.json'}, {'gitBlobSha1': 'fcb9188697a910fc4e3525e2612d1662a2c152ea', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0069.json'}, {'gitBlobSha1': '911322875b947a791c514707d3ed2c2a0b0322ce', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0070.json'}, {'gitBlobSha1': '619b9c7b749cf359d8ff99b52daca4d1c54d5d2b', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0071.json'}, {'gitBlobSha1': '6b6c7aad691e826f9b76e2153a385fc9808b35b5', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0072.json'}, {'gitBlobSha1': '735e2fbe8e4bf574391b764ac1f18da8fb88a425', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0073.json'}, {'gitBlobSha1': '78fe13a9b4171d99cbc6d0f3ec8f12e0bf838331', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0074.json'}, {'gitBlobSha1': '2867af02ffe6b16d395752880d278e1cfc27cdb1', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0075.json'}, {'gitBlobSha1': '8ca05ad066bf8095e26b65ecac718435e30e2052', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0076.json'}, {'gitBlobSha1': '0d71cb65b15f745f6f2478119f874d3b2ca6b04f', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0077.json'}, {'gitBlobSha1': '285e033270fb7d365acccc75250eb4d9dae5fc69', 'path': 'data/catalog/vehicle-encyclopedia-v2/manifest.json'}]
GREEN_BUNDLED_ANCILLARY_GIT_FILES = [{'gitBlobSha1': '2ed27d47e699f2ea9f01ed3f539ff4d967b95631', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/_template.json'}, {'gitBlobSha1': 'afde51b14e0a73faa3a92e61c8be23394192527a', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/facelifts-0001.json'}, {'gitBlobSha1': '3df2c7baf96ea7fe30eebbe7733bfaac3de8d81e', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/generations-0001.json'}, {'gitBlobSha1': '91da01ab31e472473779b26e76defa43cefb56a8', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/generations-0002.json'}, {'gitBlobSha1': '2d7cd11bd3bc0843d20a86d2b107a97b0c480313', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/generations-0003.json'}, {'gitBlobSha1': '5391ebf246c1bb46c70ba20c0b1922a03c276793', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/generations-0004.json'}, {'gitBlobSha1': '01c732c8aa7a8e3dcade0f056b9a2cea42188adf', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/generations-0005.json'}, {'gitBlobSha1': '071879766116cab0df15e522c35efd61be8a138b', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/generations-0006.json'}, {'gitBlobSha1': 'bcaed994ac437a068c89f4ecadb617854b9a9abf', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/media-0001.json'}, {'gitBlobSha1': '460b33805445e0121da089de292885fcd26f95d1', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/media-0002.json'}, {'gitBlobSha1': '473d2194fd8ce6314e5b3a584a0f309b74eab4f3', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/sources-0001.json'}, {'gitBlobSha1': '0618e5d3a7d6a37e5272e040ee086b62e4b6b6a9', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/sources-0002.json'}, {'gitBlobSha1': '92ea05fc55c6cde1e216e4121c61e9411ea633ec', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/sources-0003.json'}, {'gitBlobSha1': '0810a0b0d4384f983eec2ce3971141015e9ca171', 'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/sources-0004.json'}]
GREEN_BUNDLED_GIT_INVENTORY_SHA256 = '752a8de8b87408f32efb735bb87549cecc161da6b1973630461b686935fc5cac'
GREEN_LOCAL_RETAINED = '1d5bb7455c162a65bf06e1b20f392122badfad66'
GREEN_LOCAL_RETAINED_IMAGE = 'sha256:a3864195aefc5b73a3c9d803df05f9341d9e526dee8dd91dbdc9851e1957ec56'
GREEN_LOCAL_REQUIRED_FILES = {'apps/web/lib/catalog/green-local-reader.ts', 'apps/web/lib/catalog/green-prepared-guard.ts', 'scripts/catalog-next/green-query-index.mjs'}
GREEN_LOCAL_REVIEWED_FILES = [{'path': 'apps/web/app/(public)/api/catalog/search/route.ts', 'beforeMode': '100644', 'beforeSha256': '89ba422c5212683227b27af9f0c7c2d5ddc6fb4525b9433e51bbad9d7267ee33', 'afterMode': '100644', 'afterSha256': '1a69bfaf8db629eae08aa36f0378fbea99a150dc487a01e538fea86c0b1a8e12'}, {'path': 'apps/web/app/(public)/cars/offer/[id]/layout.tsx', 'beforeMode': '100644', 'beforeSha256': '6e1a274650353aec8fc24782daa0a7135148a6ee8bc899defc460712e335a327', 'afterMode': '100644', 'afterSha256': '759fed0c364a895d275803cb84c0e97951502dd8c07c4ce4a7bb9ca181b11c63'}, {'path': 'apps/web/app/(public)/cars/offer/[id]/page.tsx', 'beforeMode': '100644', 'beforeSha256': '70427cb0e78eebb2a8a240fa6f843524d18c3484b1f9a42a0e98089e5b221d92', 'afterMode': '100644', 'afterSha256': '2b820b2f98b681208456bb7bf027f37d3b3f7418276c0ebbc71773e08442122e'}, {'path': 'apps/web/app/(public)/favorites/page.tsx', 'beforeMode': '100644', 'beforeSha256': '996326b560d90afde879700e5031b75634712ada3b88abcb369506f99563f499', 'afterMode': '100644', 'afterSha256': '2317c1e237fe0efaad12d350ba6431953d18ccd62b0d403f56070b6a61d0a21c'}, {'path': 'apps/web/app/(public)/page.tsx', 'beforeMode': '100644', 'beforeSha256': '794a2e7d8723f937223ac51bdd842ecff31dcac488a4a0f7213f3da90a7042e6', 'afterMode': '100644', 'afterSha256': 'e513149d46f87a12ccb45e87578152195b96d84d686b77d8fc1debfc70732161'}, {'path': 'apps/web/app/api/catalog/brand-counts/route.ts', 'beforeMode': '100644', 'beforeSha256': '9d19b3678932fe8c9722abe2329ba95794882cd87f294680fe1a1ecb3922a289', 'afterMode': '100644', 'afterSha256': '2a73b52f41fd1a29c4c76fb11b04618c5391ccf70cb616f250bd0e00e8320242'}, {'path': 'apps/web/app/api/catalog/colors/route.ts', 'beforeMode': '100644', 'beforeSha256': 'e65090a4cc3cfc3f39200c5d0878b8e070be8a8b41b4c4b6308751c1f7f57c86', 'afterMode': '100644', 'afterSha256': 'db981ec3a1d4e0c287894efe788a8b88d125c6007ff377ea21cff53a1ef322f0'}, {'path': 'apps/web/app/api/catalog/green/route.ts', 'beforeMode': '100644', 'beforeSha256': '20dff1e0e61f2dfd697c99d5b505e721c34618c195e4788aecd74d98a33a20e2', 'afterMode': '100644', 'afterSha256': '859a599fe5042a746a4e9efa4d0545b6741da44d0a4300d94fd59e35e099f04a'}, {'path': 'apps/web/app/api/catalog/home/route.ts', 'beforeMode': '100644', 'beforeSha256': 'b66e7a710482b3c42ff5b14de2997ae7574e0f3cd010e350860894ae3aed0b9f', 'afterMode': '100644', 'afterSha256': '338515c97a5f0afcf7f5e6244b2f5af26602faebde87d0cb52296778e19c3588'}, {'path': 'apps/web/app/api/catalog/models/route.ts', 'beforeMode': '100644', 'beforeSha256': 'ba5a2c7251798db33bbca0ccb32df3ea3e17d16bb95bb762c145cd8a75ebdcd2', 'afterMode': '100644', 'afterSha256': '7bd9d5a21ae3680632ce0e207d01a98c0e79d61574be4865878408a4aba0aeea'}, {'path': 'apps/web/app/api/catalog/recommendations/data.ts', 'beforeMode': '100644', 'beforeSha256': '5ef515ed9b4d2b6f78f77bd0962da593d10d685cceb2e0cd0fa98815a4e0521d', 'afterMode': '100644', 'afterSha256': 'cdfcc29ab829cbe1bfb8031b173ba15c06b12ff86aa3c26278e6e0e609620c7a'}, {'path': 'apps/web/app/api/catalog/saved-previews/route.ts', 'beforeMode': '100644', 'beforeSha256': '1a6abb7319c1c0cb68bad330756932e521e62cceaa221c02cd808b4d16b0943f', 'afterMode': '100644', 'afterSha256': '3bed1769a57ac603d0bdc787ee3701cbe43972788a398c3e8309480ef4d26ca0'}, {'path': 'apps/web/components/catalog/CatalogCard.tsx', 'beforeMode': '100644', 'beforeSha256': '0087df24ecb3bfc44a295c44ceaa7fc481ddbe10ee3d11cd8cc219cb1718a783', 'afterMode': '100644', 'afterSha256': '728d14252d2df4b989d637dd9d59711d0bbc70f9ad79774cecd759dd5370e5ad'}, {'path': 'apps/web/components/catalog/CatalogContent.tsx', 'beforeMode': '100644', 'beforeSha256': '9f3ab6dbe59593abb7d2b4fcdb735f319fcc6b22cca8012e1e2a42073ffd7368', 'afterMode': '100644', 'afterSha256': '41577b53edb2a89449a175f1bf20051ca0b801c68cbbbc924faeba6134469200'}, {'path': 'apps/web/components/catalog/CatalogFilters.tsx', 'beforeMode': '100644', 'beforeSha256': '983897583e6ac1a09e77c7ffd83aed27e1448526c660fb1712f7cfaf336b2379', 'afterMode': '100644', 'afterSha256…162152 tokens truncated…t_guard(ingress, CONFIG.read_bytes(), retained_identity,
                                          current, retained_raw_mounts, 'reuse_retained_changed'))
            need(diagnosis_json(old_directory / 'PLAN.json')[1] == old_plan_raw and
                 diagnosis_json(old_directory / 'ROLLED_BACK.json')[1] == rollback_raw and
                 not (old_directory / 'ACCEPTED.json').exists() and not (old_directory / 'ACCEPTED.pending').exists(), 'reuse_source_changed')
            rows = docker('GET', '/containers/json?all=1')
            need(isinstance(rows, list) and len(rows) <= 1024, 'reuse_containers')
            for item in rows:
                row = docker('GET', '/containers/' + item['Id'] + '/json')
                need(row.get('Config', {}).get('Labels', {}).get('avtocena.china.nonce') not in {source['nonce'], plan['nonce']},
                     'reuse_candidate_exists')
                for mount in row.get('Mounts', []):
                    mounted = mount.get('Source')
                    if not mounted:
                        continue
                    need(isinstance(mounted, str) and Path(mounted).is_absolute(), 'reuse_mount_path')
                    mounted = Path(mounted).resolve()
                    need(all(mounted != scope and mounted not in scope.parents and scope not in mounted.parents
                             for scope in (old_directory, directory)), 'reuse_mounted')
        fence()
        already_copied = directory.exists()
        if already_copied:
            private_directory(directory); private_directory(directory / 'generation')
            need(diagnosis_json(directory / 'PLAN.json')[1] == json_bytes(plan) and
                 not (directory / 'ACCEPTED.json').exists() and not (directory / 'ROLLED_BACK.json').exists() and
                 not (directory / 'ACCEPTED.pending').exists() and
                 diagnosis_json(directory / 'REUSED.json')[0] == copy_proof, 'reuse_existing_copy')
        else:
            disk = os.statvfs(BASE)
            # Worst case for ordinary copies, plus bounded metadata/headroom.
            # This test precedes mkdir, PLAN, temporary files or any write.
            need(disk.f_bavail * disk.f_frsize >= total_bytes + 64 * 1024 * 1024, 'reuse_disk_capacity')
        for descriptor in plan['files']:
            filename = source_path(descriptor['name'])
            need(file_sha(filename) == descriptor['sha256'] and
                 reuse_file_identity(filename) == identities[descriptor['name']], 'reuse_source_hash')
        generation, generation_raw = diagnosis_json(source_path('GENERATION.json'))
        oracle, oracle_raw = diagnosis_json(source_path('acceptance.json'))
        need(generation.get('generationId') == plan['generationId'] and generation.get('runtimeSha') == plan['pricingRuntimeSha'] and
             generation.get('prepared') is True and generation.get('source', {}).get('supplierLatestVerified') is True, 'reuse_generation')
        need(oracle.get('version') == 1 and oracle.get('runtimeSha') == plan['runtimeSha'] and
             oracle.get('pricingRuntimeSha') == plan['pricingRuntimeSha'] and
             oracle.get('generationManifestSha256') == plan['generationManifestSha256'] and
             isinstance(oracle.get('cases'), list) and len(oracle['cases']) >= 8, 'reuse_oracle')
        fence()
        if not already_copied:
            host = Host(plan)
            for descriptor in plan['files']:
                fence()
                reuse_copy_file(source_path(descriptor['name']), target_path(descriptor['name']), descriptor,
                                identities[descriptor['name']])
            new_file(directory / 'REUSED.json', json_bytes(copy_proof))
            for folder in (directory / 'generation', directory, directory.parent):
                fd = os.open(folder, os.O_RDONLY | os.O_DIRECTORY)
                try: os.fsync(fd)
                finally: os.close(fd)
        else:
            for descriptor in plan['files']:
                filename = target_path(descriptor['name'])
                identity = reuse_file_identity(filename)
                need(identity[2] == descriptor['bytes'] and identity[:2] != identities[descriptor['name']][:2] and
                     file_sha(filename) == descriptor['sha256'] and reuse_file_identity(filename) == identity, 'reuse_copy_readback')
            host = Host.__new__(Host)
            host.initialize_session(plan)
        fence()
        host.uploaded = set(FILE_NAMES)
        host.reuse_verified = True
        host.reuse_retained_identity = retained_identity
        host.retained_raw_mounts = retained_raw_mounts
        host.retained_mount_order_variations = mount_order_variations
        host.lock = lock
        lock = None
        return host, {'initialized': True, 'reused': True, 'plan': plan,
                      'generationBase64': base64.b64encode(generation_raw).decode(), 'oracleBase64': base64.b64encode(oracle_raw).decode(),
                      'copiedFiles': len(plan['files']), 'copiedBytes': total_bytes}
    finally:
        if lock is not None:
            os.close(lock)


REG_IMAGE_HOST = 's3.regru.cloud'
REG_IMAGE_SIGNED_HEADERS = 'host;if-match;x-amz-content-sha256;x-amz-date'
REG_IMAGE_MAX_AGE_SECONDS = 15 * 60
REG_IMAGE_HEADERS_SECONDS = 5 * 60
REG_IMAGE_IDLE_SECONDS = 5 * 60


def checked_reg_image_source(plan, source):
    """One signed GET for the image already bound by this exact release plan.

    Only a signature and its fixed scalar inputs cross SSH. The host derives
    the complete object path; it accepts no URL, query, arbitrary headers,
    master credential, alternate object or destination from the caller.
    """
    need(code_update(plan) and isinstance(source, dict) and
         set(source) == {'amzDate', 'credential', 'signature', 'etag'}, 'reg_image_capability')
    need(isinstance(source['amzDate'], str) and re.fullmatch(r'\d{8}T\d{6}Z', source['amzDate']) and
         isinstance(source['signature'], str) and re.fullmatch(r'[a-f0-9]{64}', source['signature']) and
         isinstance(source['etag'], str) and re.fullmatch(r'"[a-f0-9]{32}"', source['etag']), 'reg_image_capability')
    scope = '/' + source['amzDate'][:8] + '/us-east-1/s3/aws4_request'
    credential = source['credential']
    need(isinstance(credential, str) and credential.endswith(scope) and
         re.fullmatch(r'[A-Za-z0-9_+=./-]{1,256}', credential[:-len(scope)]), 'reg_image_capability')
    try:
        issued = datetime.datetime.strptime(source['amzDate'], '%Y%m%dT%H%M%SZ').replace(
            tzinfo=datetime.timezone.utc).timestamp()
    except (ValueError, OverflowError):
        raise ReleaseError('china_host_reg_image_capability')
    now = time.time()
    need(-60 <= now - issued < REG_IMAGE_MAX_AGE_SECONDS, 'reg_image_expired')
    descriptor = next((row for row in plan['files'] if row['name'] == 'image.tar'), None)
    need(descriptor is not None and re.fullmatch(r'[a-f0-9]{40}', plan['runtimeSha']) and
         re.fullmatch(r'[a-f0-9]{32}', plan['nonce']) and
         re.fullmatch(r'[a-f0-9]{64}', descriptor['compressedSha256']), 'reg_image_binding')
    target = '/avtocena-staging-8120751/migration-staging/full-20261011/' + \
        'catalog/market-rebuild/v1/china/code-images/' + plan['runtimeSha'] + '/' + plan['nonce'] + '/' + \
        descriptor['compressedSha256'] + '/image.tar.gz'
    headers = {'host': REG_IMAGE_HOST, 'if-match': source['etag'], 'x-amz-content-sha256': sha(b''),
               'x-amz-date': source['amzDate'], 'accept-encoding': 'identity',
               'authorization': 'AWS4-HMAC-SHA256 Credential=' + credential + ', SignedHeaders=' +
               REG_IMAGE_SIGNED_HEADERS + ', Signature=' + source['signature']}
    return target, headers, descriptor


# BEGIN EXACT C6 PRIVATE PROC OBSERVER fae7e06f561cd85f4c4534a5f17cd0a6939496bd89237a8b0bc7406beb1eb498
"""Bounded proc-only observations for an independently verified private candidate.

No CLI, network, subprocess, signal, container command, database read or write.
The host owns Docker image/env/mount/restart verification and must keep its
ordinary guards before/after each call. A private seal is never an artifact.
"""
import os as _jpc_os
import re as _jpc_re
import stat as _jpc_stat
import time as _jpc_time

JPC_KIND = 'japan-private-count-proc-v1'
JPC_STATES = ('R', 'S', 'D', 'Z', 'T', 't', 'X', 'I', 'P')
JPC_WAITS = ('running', 'io_wait', 'page_wait', 'writeback', 'rpc', 'nfs', 'cifs', 'fuse', 'futex', 'poll', 'other', 'unavailable')
JPC_CALLS = ('running', 'no_syscall', 'read', 'write', 'sync', 'metadata', 'open', 'wait', 'poll', 'network', 'other', 'unavailable')
JPC_FS = ('block_fs', 'network_fs', 'overlay', 'fuse', 'tmpfs', 'other', 'unknown', 'not_applicable', 'unavailable')
JPC_MARKETS = ('china', 'korea', 'europe', 'uae', 'green', 'georgia')
JPC_FILES = tuple(m + '_' + kind for m in JPC_MARKETS for kind in ('query', 'details')) + ('calculation', 'unknown', 'not_applicable', 'unavailable')
# Linux x86-64 ABI only; the host already requires image Architecture=amd64.
JPC_SYSCALLS = {0: ('read', 0), 17: ('read', 0), 19: ('read', 0), 295: ('read', 0), 327: ('read', 0),
                1: ('write', 0), 18: ('write', 0), 20: ('write', 0), 74: ('sync', 0), 75: ('sync', 0),
                5: ('metadata', 0), 257: ('open', None), 262: ('metadata', None), 332: ('metadata', None),
                202: ('wait', None), 7: ('poll', None), 23: ('poll', None), 232: ('poll', None),
                270: ('poll', None), 271: ('poll', None), 281: ('poll', None),
                42: ('network', None), 45: ('network', None), 47: ('network', None)}
JPC_WAIT_SYMBOLS = {'0': 'unavailable', 'io_schedule': 'io_wait', 'folio_wait_bit_common': 'page_wait',
                    'wait_on_page_bit_common': 'page_wait', 'folio_wait_writeback': 'writeback',
                    'wait_on_page_writeback': 'writeback', 'rpc_wait_bit_killable': 'rpc',
                    'rpc_wait_for_completion_task': 'rpc', 'nfs_wait_bit_killable': 'nfs',
                    'cifs_wait_bit_killable': 'cifs', 'request_wait_answer': 'fuse',
                    'futex_wait_queue': 'futex', 'futex_wait_queue_me': 'futex',
                    'do_epoll_wait': 'poll', 'ep_poll': 'poll', 'do_poll': 'poll'}


class _JpcInvalid(Exception):
    pass


def _jpc_need(value):
    if not value:
        raise _JpcInvalid()


def _jpc_uint(value, maximum=2**53 - 1):
    _jpc_need(isinstance(value, str) and bool(_jpc_re.fullmatch(r'[0-9]{1,20}', value)))
    result = int(value)
    _jpc_need(result <= maximum)
    return result


def _jpc_path(value):
    _jpc_need(isinstance(value, str) and 1 < len(value) <= 4096 and value.startswith('/')
              and all(part not in ('', '.', '..') for part in value[1:].split('/'))
              and not any(ord(c) < 32 or ord(c) == 127 for c in value))
    return value


class _JpcProc:
    """Only fixed proc paths; no followed final links or application file opens."""
    @staticmethod
    def _open(path, directory=False):
        _jpc_path(path)
        parts = path[1:].split('/')
        _jpc_need(parts[0] in ('proc', 'sys'))
        if parts[0] == 'sys':
            _jpc_need(parts[:3] == ['sys', 'fs', 'cgroup'] and parts[-1] == 'cgroup.procs')
        fd = _jpc_os.open('/' + parts[0], _jpc_os.O_RDONLY | _jpc_os.O_DIRECTORY | _jpc_os.O_NOFOLLOW)
        try:
            for index, part in enumerate(parts[1:]):
                last = index == len(parts) - 2
                flags = _jpc_os.O_RDONLY | _jpc_os.O_NOFOLLOW | _jpc_os.O_NONBLOCK
                if not last or directory:
                    flags |= _jpc_os.O_DIRECTORY
                child = _jpc_os.open(part, flags, dir_fd=fd)
                _jpc_os.close(fd)
                fd = child
            return fd
        except BaseException:
            _jpc_os.close(fd)
            raise

    def read(self, path, limit):
        _jpc_need(bool(_jpc_re.fullmatch(r'/proc/[1-9][0-9]{0,9}/(?:stat|cgroup|task/[1-9][0-9]{0,9}/(?:stat|cgroup|wchan|syscall|mountinfo|fdinfo/[0-9]{1,10}))', path))
                  or path.startswith('/sys/fs/cgroup/') and path.endswith('/cgroup.procs'))
        fd = self._open(path)
        try:
            _jpc_need(_jpc_stat.S_ISREG(_jpc_os.fstat(fd).st_mode))
            raw = bytearray()
            while len(raw) <= limit:
                part = _jpc_os.read(fd, min(4096, limit + 1 - len(raw)))
                if not part:
                    break
                raw.extend(part)
            return bytes(raw)
        finally:
            _jpc_os.close(fd)

    def tasks(self, pid, limit):
        fd = self._open('/proc/' + str(pid) + '/task', directory=True)
        try:
            result = []
            with _jpc_os.scandir(fd) as entries:
                for entry in entries:
                    result.append(entry.name)
                    _jpc_need(len(result) <= limit)
            return result
        finally:
            _jpc_os.close(fd)

    def link(self, pid, tid, number):
        fd = self._open('/proc/' + str(pid) + '/task/' + str(tid) + '/fd', directory=True)
        try:
            return _jpc_os.readlink(str(number), dir_fd=fd)
        finally:
            _jpc_os.close(fd)


class _JpcBudget:
    def __init__(self, backend, clock, budget_ms):
        _jpc_need(type(budget_ms) is int and 1 <= budget_ms <= 250)
        self.backend, self.clock = backend, clock
        self.start = clock()
        self.end = self.start + budget_ms / 1000
        self.reads, self.bytes = 0, 0

    def check(self):
        _jpc_need(self.clock() < self.end and self.reads <= 512 and self.bytes <= 262144)

    def _before(self):
        self.check()
        _jpc_need(self.reads < 512)
        self.reads += 1

    def read(self, path, limit=8192):
        remaining = 262144 - self.bytes
        _jpc_need(remaining > 0)
        # Reserve one byte for oversize detection without exceeding the total cap.
        cap = min(limit, remaining - 1)
        self._before()
        raw = self.backend.read(path, cap)
        _jpc_need(isinstance(raw, bytes))
        self.bytes += len(raw)
        self.check()
        _jpc_need(len(raw) <= cap)
        return raw

    def tasks(self, pid):
        _jpc_need(262144 - self.bytes >= 650)
        self._before()
        names = self.backend.tasks(pid, 64)
        _jpc_need(isinstance(names, list) and 0 < len(names) <= 64)
        _jpc_need(all(isinstance(v, str) and _jpc_re.fullmatch(r'[1-9][0-9]{0,9}', v) for v in names))
        self.bytes += sum(len(v) for v in names)
        self.check()
        _jpc_need(len(set(names)) == len(names))
        return tuple(sorted(int(v) for v in names))

    def link(self, pid, tid, number):
        _jpc_need(262144 - self.bytes >= 4096)
        self._before()
        value = self.backend.link(pid, tid, number)
        _jpc_need(isinstance(value, str) and len(value.encode('utf8')) <= 4096)
        self.bytes += len(value.encode('utf8'))
        self.check()
        return value

    def elapsed(self):
        return max(0, round((self.clock() - self.start) * 1000))


def _jpc_stat_row(raw):
    text = raw.decode('utf8', 'strict')
    split = text.rfind(')')
    _jpc_need(split > 0)
    fields = text[split + 1:].split()
    _jpc_need(len(fields) >= 20 and fields[0] in JPC_STATES)
    return {'state': fields[0], 'threads': _jpc_uint(fields[17], 64), 'start': _jpc_uint(fields[19])}


def _jpc_identity(value):
    keys = {'containerId', 'imageId', 'runtimeSha', 'nonce', 'initPid', 'port'}
    _jpc_need(isinstance(value, dict) and set(value) == keys)
    for key, regex in [('containerId', r'[a-f0-9]{64}'), ('imageId', r'sha256:[a-f0-9]{64}'),
                       ('runtimeSha', r'[a-f0-9]{40}'), ('nonce', r'[a-f0-9]{32}')]:
        _jpc_need(isinstance(value[key], str) and bool(_jpc_re.fullmatch(regex, value[key])))
    _jpc_need(type(value['initPid']) is int and 0 < value['initPid'] < 2**31
              and type(value['port']) is int and 0 < value['port'] <= 65535)
    return dict(value)


def _jpc_binds(binds):
    _jpc_need(isinstance(binds, (list, tuple)) and 0 < len(binds) <= 32)
    result = []
    for value in binds:
        _jpc_need(isinstance(value, str) and len(value) <= 8192)
        parts = value.split(':')
        _jpc_need(len(parts) == 3 and parts[2] == 'ro')
        result.append((_jpc_path(parts[0]), _jpc_path(parts[1])))
    _jpc_need(len(set(dst for _, dst in result)) == len(result))
    return tuple(result)


def _jpc_group(raw, cid):
    value = raw.decode('ascii', 'strict').strip()
    _jpc_need(value.startswith('0::/') and '\n' not in value)
    relative = _jpc_path(value[3:])
    _jpc_need(relative.endswith('/docker-' + cid + '.scope') or relative.endswith('/' + cid))
    return relative


def _jpc_check_init(io, seal):
    identity = _jpc_identity(seal['identity'])
    base = '/proc/' + str(identity['initPid'])
    _jpc_need(_jpc_group(io.read(base + '/cgroup'), identity['containerId']) == seal['cgroup'])
    _jpc_need(_jpc_stat_row(io.read(base + '/stat'))['start'] == seal['startTicks'])
    _jpc_need(_jpc_group(io.read(base + '/cgroup'), identity['containerId']) == seal['cgroup'])


def jpc_bind(identity, binds, *, backend=None, clock=_jpc_time.monotonic, budget_ms=250):
    """Private one-time seal after verified Docker identity. Never serialize it."""
    try:
        io = _JpcBudget(backend or _JpcProc(), clock, budget_ms)
        identity = _jpc_identity(identity)
        _jpc_need(_jpc_os.uname().machine == 'x86_64')
        mounts = _jpc_binds(binds)
        base = '/proc/' + str(identity['initPid'])
        group = _jpc_group(io.read(base + '/cgroup'), identity['containerId'])
        start = _jpc_stat_row(io.read(base + '/stat'))['start']
        seal = {'identity': identity, 'cgroup': group, 'startTicks': start, 'binds': mounts}
        _jpc_check_init(io, seal)
        return seal
    except Exception:
        return None


def _jpc_call(raw):
    text = raw.decode('ascii', 'strict').strip()
    if text == 'running':
        return 'running', None
    parts = text.split()
    _jpc_need(len(parts) in (3, 9))
    if parts[0] == '-1':
        _jpc_need(len(parts) == 3 and all(_jpc_re.fullmatch(r'(?:0x[0-9a-fA-F]{1,16}|[0-9]{1,20})', v) for v in parts[1:]))
        return 'no_syscall', None
    number = _jpc_uint(parts[0], 10000)
    _jpc_need(len(parts) == 9 and all(_jpc_re.fullmatch(r'(?:0x[0-9a-fA-F]{1,16}|[0-9]{1,20})', v) for v in parts[1:]))
    kind, arg = JPC_SYSCALLS.get(number, ('other', None))
    fd = int(parts[1 + arg], 16 if parts[1 + arg].startswith('0x') else 10) if arg is not None else None
    _jpc_need(fd is None or 0 <= fd < 2**31)
    return kind, fd


def _jpc_fdinfo(raw):
    values = {}
    for line in raw.decode('ascii', 'strict').splitlines():
        fields = line.split()
        if fields and fields[0] in ('mnt_id:', 'ino:'):
            _jpc_need(len(fields) == 2 and fields[0] not in values)
            values[fields[0]] = _jpc_uint(fields[1])
    _jpc_need(set(values) == {'mnt_id:', 'ino:'})
    return values


def _jpc_mounts(raw):
    result = {}
    lines = raw.decode('utf8', 'strict').splitlines()
    _jpc_need(0 < len(lines) <= 128)
    for line in lines:
        left, right = line.split(' - ')
        fields, tail = left.split(), right.split()
        _jpc_need(len(fields) >= 6 and len(tail) == 3)
        number = _jpc_uint(fields[0])
        _jpc_need(number not in result)
        fs = tail[0]
        result[number] = ('network_fs' if fs in ('nfs', 'nfs4', 'cifs', 'smb3') else
                          'block_fs' if fs in ('ext2', 'ext3', 'ext4', 'xfs', 'btrfs', 'zfs') else
                          'overlay' if fs == 'overlay' else 'tmpfs' if fs == 'tmpfs' else
                          'fuse' if fs == 'fuse' or fs.startswith('fuse.') else 'other')
    return result


def _jpc_file_label(target, binds):
    # Exact file names under actual verified readonly binds, never basename-only.
    labels = set()
    for src, dst in binds:
        translated = target if target == dst or target.startswith(dst + '/') else (
            dst + target[len(src):] if target == src or target.startswith(src + '/') else None)
        if translated is None:
            continue
        if dst == '/app/data/knowledge/encyclopedia/calculation-v1.json' and translated == dst:
            labels.add('calculation')
        if dst == '/run/avtocena-china-generation':
            match = _jpc_re.fullmatch(_jpc_re.escape(dst) + r'/(query|details)\.sqlite', translated)
            if match:
                labels.add('china_' + match[1])
        for market in JPC_MARKETS[1:]:
            if dst == '/run/avtocena-' + market + '-catalog':
                match = _jpc_re.fullmatch(_jpc_re.escape(dst) + '/generations/gen_' + market + r'_[1-9][0-9]*_[1-9][0-9]*/(query|details)\.sqlite', translated)
                if match:
                    labels.add(market + '_' + match[1])
    _jpc_need(len(labels) <= 1)
    return next(iter(labels)) if labels else 'unknown'


def jpc_snapshot(seal, *, backend=None, clock=_jpc_time.monotonic, budget_ms=250):
    """Sanitized non-atomic observations; any detected identity change fails closed."""
    io = None
    try:
        io = _JpcBudget(backend or _JpcProc(), clock, budget_ms)
        _jpc_need(isinstance(seal, dict) and set(seal) == {'identity', 'cgroup', 'startTicks', 'binds'})
        _jpc_need(type(seal['startTicks']) is int and 0 <= seal['startTicks'] < 2**53)
        _jpc_need(isinstance(seal['binds'], tuple) and 0 < len(seal['binds']) <= 32)
        _jpc_need(all(isinstance(pair, tuple) and len(pair) == 2 for pair in seal['binds']))
        _jpc_need(_jpc_binds([src + ':' + dst + ':ro' for src, dst in seal['binds']]) == seal['binds'])
        _jpc_need(_jpc_os.uname().machine == 'x86_64')
        _jpc_check_init(io, seal)
        cid = seal['identity']['containerId']
        group = _jpc_group(('0::' + seal['cgroup']).encode(), cid)
        members_path = '/sys/fs/cgroup' + group + '/cgroup.procs'
        members_raw = io.read(members_path, 4096)
        members = tuple(sorted(_jpc_uint(v, 2**31 - 1) for v in members_raw.decode('ascii').splitlines()))
        _jpc_need(0 < len(members) <= 8 and len(set(members)) == len(members) and members[0] > 0
                  and seal['identity']['initPid'] in members)
        leaders, threads, task_sets, rows, mounts_raw = {}, {}, {}, [], {}
        for pid in members:
            base = '/proc/' + str(pid)
            _jpc_need(_jpc_group(io.read(base + '/cgroup'), cid) == group)
            leader = _jpc_stat_row(io.read(base + '/stat'))
            tasks = io.tasks(pid)
            _jpc_need(pid in tasks and len(tasks) == leader['threads'] and len(rows) + len(tasks) <= 64)
            leaders[pid], task_sets[pid] = leader, tasks
            for tid in tasks:
                task = base + '/task/' + str(tid)
                _jpc_need(_jpc_group(io.read(task + '/cgroup'), cid) == group)
                row = _jpc_stat_row(io.read(task + '/stat'))
                _jpc_need(tid != pid or row['start'] == leader['start'])
                threads[(pid, tid)] = row
                rows.append((pid, tid, task, row['state']))
        candidates = sorted((r for r in rows if r[3] == 'D' or r[3] == 'S' and r[0] == r[1]),
                            key=lambda r: (r[3] != 'D', r[0], r[1]))
        selected = candidates[:8]
        waits, calls = dict.fromkeys(JPC_WAITS, 0), dict.fromkeys(JPC_CALLS, 0)
        files, filesystems = dict.fromkeys(JPC_FILES, 0), dict.fromkeys(JPC_FS, 0)
        observations = []
        for pid, tid, task, observed_state in selected:
            try:
                symbol = io.read(task + '/wchan', 256).decode('ascii', 'strict').strip()
                _jpc_need(bool(_jpc_re.fullmatch(r'[a-zA-Z0-9_]{1,128}', symbol)))
                wait = JPC_WAIT_SYMBOLS.get(symbol, 'other')
            except PermissionError:
                wait = 'unavailable'
            try:
                syscall = io.read(task + '/syscall', 1024)
                kind, number = _jpc_call(syscall)
            except PermissionError:
                syscall, kind, number = None, 'unavailable', None
            fs_kind = file_kind = 'unavailable' if kind == 'unavailable' else 'not_applicable'
            if number is not None:
                mounts_raw[task] = io.read(task + '/mountinfo', 65536)
                mount = _jpc_mounts(mounts_raw[task])
                info_path = task + '/fdinfo/' + str(number)
                info = _jpc_fdinfo(io.read(info_path, 4096))
                target = io.link(pid, tid, number)
                fs_kind = mount.get(info['mnt_id:'], 'unknown')
                file_kind = _jpc_file_label(target, seal['binds'])
                _jpc_need(io.link(pid, tid, number) == target and _jpc_fdinfo(io.read(info_path, 4096)) == info)
            if syscall is not None:
                _jpc_need(io.read(task + '/syscall', 1024) == syscall)
            waits[wait] += 1
            calls[kind] += 1
            filesystems[fs_kind] += 1
            files[file_kind] += 1
            observations.append({'state': observed_state, 'waitCategory': wait, 'syscallKind': kind,
                                 'filesystemKind': fs_kind, 'fileLabel': file_kind})
        for pid in members:
            base = '/proc/' + str(pid)
            _jpc_need(io.tasks(pid) == task_sets[pid])
            for tid in task_sets[pid]:
                task = base + '/task/' + str(tid)
                _jpc_need(_jpc_stat_row(io.read(task + '/stat'))['start'] == threads[(pid, tid)]['start'])
                _jpc_need(_jpc_group(io.read(task + '/cgroup'), cid) == group)
                if task in mounts_raw:
                    _jpc_need(io.read(task + '/mountinfo', 65536) == mounts_raw[task])
            after = _jpc_stat_row(io.read(base + '/stat'))
            _jpc_need(after['start'] == leaders[pid]['start'] and after['threads'] == leaders[pid]['threads'])
            _jpc_need(_jpc_group(io.read(base + '/cgroup'), cid) == group)
        _jpc_need(tuple(sorted(_jpc_uint(v, 2**31 - 1) for v in io.read(members_path, 4096).decode('ascii').splitlines())) == members)
        _jpc_check_init(io, seal)
        io.check()
        return {'version': 1, 'kind': JPC_KIND, 'state': 'read', 'atomic': False, 'elapsedMs': io.elapsed(),
                'procReads': io.reads, 'procBytes': io.bytes,
                'leaders': {'observed': len(leaders), 'states': {k: sum(v['state'] == k for v in leaders.values()) for k in JPC_STATES}},
                'threads': {'observed': len(threads), 'states': {k: sum(v['state'] == k for v in threads.values()) for k in JPC_STATES}},
                'diagnosedThreads': len(selected), 'uninspectedWaiters': sum(r[3] in ('D', 'S') for r in rows) - len(selected),
                'waitCategories': waits, 'syscallKinds': calls, 'filesystemKinds': filesystems, 'fileLabels': files,
                'observations': observations}
    except Exception:
        return {'version': 1, 'kind': JPC_KIND, 'state': 'unavailable',
                'elapsedMs': io.elapsed() if io is not None else 0,
                'procReads': io.reads if io is not None else 0, 'procBytes': io.bytes if io is not None else 0}
# END EXACT C6 PRIVATE PROC OBSERVER

# BEGIN EXACT C6 JAPAN CANDIDATE WARMUP
"""Exact C6 private candidate gate; embedded verbatim in release-host.py.

No entry point, source refresh, alternate authentication or caller-selected URL.
The surrounding host owns the candidate, retained snapshot, lease and rollback.
"""

import ipaddress as jcw_ipaddress
from html.parser import HTMLParser as JcwHtmlParser

JAPAN_CANDIDATE_WARMUP_POLICY = 'japan-private-candidate-count-v1'
JAPAN_CANDIDATE_WARMUP_SECONDS = 20 * 60
JAPAN_CANDIDATE_HTTP_SECONDS = {'ssr':45, 'count':15, 'list':30}
JAPAN_CANDIDATE_CALL_SECONDS = 75
JAPAN_CANDIDATE_MAX_BYTES = 20 * 1024 * 1024
JAPAN_CANDIDATE_BASE_QUERY_HASH = sha(json_bytes({'city':'Новокузнецк','drive':'awd','market':'japan'}))


class _JapanCandidateOptionalDeadline(BaseException):
    pass


def japan_candidate_optional(operation):
    """Bound optional proc observation without masking cancellation or gates."""
    remaining, interval = signal.getitimer(signal.ITIMER_REAL)
    if interval != 0 or 0 < remaining < 0.6:
        return None
    previous = signal.getsignal(signal.SIGALRM)
    started = time.monotonic()
    result = None
    original_error = None
    def restore():
        signal.setitimer(signal.ITIMER_REAL,0)
        signal.signal(signal.SIGALRM,previous)
        if remaining > 0:
            signal.setitimer(signal.ITIMER_REAL,max(0.001,remaining-(time.monotonic()-started)))
    try:
        try:
            signal.signal(signal.SIGALRM,lambda *_: (_ for _ in ()).throw(_JapanCandidateOptionalDeadline()))
            signal.setitimer(signal.ITIMER_REAL,0.5)
            result = operation()
        except BaseException as error:
            original_error = error
        finally:
            restore()
    except _JapanCandidateOptionalDeadline:
        # A one-shot optional alarm may arrive during its own cleanup. Retry
        # restoration, preserving any earlier TERM/HUP/control exception.
        restore()
        if original_error is None:
            original_error = _JapanCandidateOptionalDeadline()
    if isinstance(original_error,ReleaseError):
        raise original_error
    if isinstance(original_error,(_JapanCandidateOptionalDeadline,Exception)):
        return None
    if original_error is not None:
        raise original_error
    return result


def japan_candidate_sample(state, phase, force=False):
    now = time.monotonic()
    if not force and now - state.get('sampledAt',-1000) < 30:
        return
    observation = japan_candidate_optional(lambda:jpc_snapshot(state.get('procSeal')))
    sample = {'phase':phase, 'checkedAt':japan_candidate_time(),
        'elapsedMs':round((time.monotonic()-state['started'])*1000),
        'state':observation.get('state','unavailable') if isinstance(observation,dict) else 'unavailable',
        'observation':observation}
    samples = state.setdefault('samples',[])
    samples.append(sample)
    if len(samples) > 9:
        del samples[1]
    state['sampledAt'] = now


def japan_candidate_failure(state, plan, step, error):
    code = str(error) if isinstance(error,ReleaseError) else 'china_host_operation_failed'
    if not (re.fullmatch(r'china_host_japan_candidate_[a-z_]+',code) or code in
            ('china_host_candidate_changed','china_host_retained_changed','china_host_ingress_changed',
             'china_host_health_identity','china_host_http_response','china_host_terminated','china_host_disconnected')):
        code = 'china_host_operation_failed'
    return {'version':1, 'kind':'japan-candidate-failure-v1', 'policy':JAPAN_CANDIDATE_WARMUP_POLICY,
        'runtimeSha':plan['runtimeSha'], 'controllerSha':plan['controllerSha'], 'imageId':plan['imageId'],
        'nonceSha256':sha(plan['nonce'].encode()), 'candidateSha256':state.get('candidateSha256'),
        'step':step, 'failedAt':japan_candidate_time(), 'elapsedMs':round((time.monotonic()-state['started'])*1000),
        'errorCode':code, 'ingressSwitched':False, 'samples':copy.deepcopy(state.get('samples',[]))}


def japan_candidate_observation(state, plan, step):
    return {'version':1, 'kind':'japan-candidate-observation-v1', 'policy':JAPAN_CANDIDATE_WARMUP_POLICY,
        'runtimeSha':plan['runtimeSha'], 'controllerSha':plan['controllerSha'], 'imageId':plan['imageId'],
        'nonceSha256':sha(plan['nonce'].encode()), 'candidateSha256':state.get('candidateSha256'),
        'step':step, 'observedAt':japan_candidate_time(), 'elapsedMs':round((time.monotonic()-state['started'])*1000),
        'ingressSwitched':False, 'samples':copy.deepcopy(state.get('samples',[]))}


def japan_candidate_policy(plan):
    return japan_combined_identity(plan) and \
        plan.get('japanCandidateWarmupPolicy') == JAPAN_CANDIDATE_WARMUP_POLICY


def japan_candidate_time():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def japan_candidate_query_hash(lane):
    need(lane in ('combined', 'base'), 'japan_candidate_lane')
    return JAPAN_COMBINED_QUERY_HASH if lane == 'combined' else JAPAN_CANDIDATE_BASE_QUERY_HASH


def japan_candidate_route(lane, kind):
    need(lane in ('combined', 'base') and kind in ('ssr', 'count', 'list'), 'japan_candidate_route')
    if kind == 'count':
        return japan_combined_count_url() if lane == 'combined' else japan_drive_scalar_count_url()
    query = [('drive', 'awd')]
    if lane == 'combined':
        query += [('powerTo', '160'), ('hideSanctioned', '1')]
    query += [('city', 'Новокузнецк')]
    if kind == 'list':
        query += [('market', 'japan'), ('pageSize', '24'), ('page', '1')]
    return ('/cars/japan?' if kind == 'ssr' else '/api/catalog/search?') + urlencode(query)


def japan_candidate_http(port, route, kind):
    """One fixed ordinary GET; bounded body and total wall-clock read time."""
    need(type(port) is int and 3004 <= port <= 3010 and kind in ('ssr','count','list')
         and route in {japan_candidate_route(lane, kind) for lane in ('combined','base')}, 'japan_candidate_http_scope')
    # Same authenticated SSH-proxy provenance as the reviewed performance
    # helper. Never use a chosen visitor, server address or loopback identity.
    peer_fields = os.environ.get('SSH_CONNECTION', '').split()
    need(len(peer_fields) == 4, 'japan_candidate_peer_missing')
    try:
        peer = jcw_ipaddress.ip_address(peer_fields[0])
    except ValueError:
        raise ReleaseError('china_host_japan_candidate_peer_invalid') from None
    need(peer.is_global, 'japan_candidate_peer_not_public')
    deadline = time.monotonic() + JAPAN_CANDIDATE_HTTP_SECONDS[kind]
    connection = http.client.HTTPConnection('127.0.0.1', port, timeout=JAPAN_CANDIDATE_HTTP_SECONDS[kind])
    try:
        connection.request('GET', route, headers={'Host':'avtocena.com', 'Accept':'text/html' if kind == 'ssr' else 'application/json',
                                                 'Accept-Encoding':'identity', 'Connection':'close', 'X-Real-IP':str(peer)})
        response = connection.getresponse()
        expected_mime = 'text/html' if kind == 'ssr' else 'application/json'
        need(response.status == 200 and response.getheader('Content-Type','').split(';',1)[0].strip().lower() == expected_mime
             and response.getheader('Content-Encoding','identity').lower() == 'identity', 'japan_candidate_http_response')
        chunks, size = [], 0
        while True:
            if response.isclosed():
                break
            remaining = deadline - time.monotonic()
            need(remaining > 0, 'japan_candidate_http_deadline')
            sock = connection.sock or getattr(getattr(response.fp, 'raw', None), '_sock', None)
            need(sock is not None, 'japan_candidate_http_socket')
            sock.settimeout(remaining)
            chunk = response.read1(min(64 * 1024, JAPAN_CANDIDATE_MAX_BYTES + 1 - size))
            if not chunk:
                break
            chunks.append(chunk); size += len(chunk)
            need(size <= JAPAN_CANDIDATE_MAX_BYTES, 'japan_candidate_http_size')
        need(size > 0 and time.monotonic() <= deadline, 'japan_candidate_http_deadline')
        raw = b''.join(chunks)
        return raw, {'httpStatus':200, 'mimeCategory':'html' if kind == 'ssr' else 'json',
                     'bodySha256':sha(raw), 'bytes':len(raw)}
    except (TimeoutError, socket.timeout):
        raise ReleaseError('china_host_japan_candidate_http_deadline') from None
    finally:
        connection.close()


def japan_candidate_ssr(raw):
    # The native main annotation exposes actual SSR errors without parsing a
    # Flight stream, inventing a ticket, or disclosing response text.
    class Parser(JcwHtmlParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.catalogs = []
        def handle_starttag(self, tag, attrs):
            values = dict(attrs)
            if tag == 'main' and 'ac-ajes-catalog' in values.get('class','').split():
                need(len(values) == len(attrs), 'japan_candidate_ssr_attributes')
                self.catalogs.append(values)
    parser = Parser()
    try:
        parser.feed(raw.decode('utf-8')); parser.close()
    except (ValueError,UnicodeError):
        raise ReleaseError('china_host_japan_candidate_ssr_html') from None
    need(len(parser.catalogs) == 1, 'japan_candidate_ssr_catalog')
    attrs = parser.catalogs[0]
    need(not attrs.get('data-japan-result-error') and all(attrs.get(key) in (None,'false','') for key in
         ('data-japan-refresh-required','data-japan-result-partial','data-japan-result-stale')), 'japan_candidate_ssr_failure')
    annotation = attrs.get('data-japan-source-receipts')
    need(isinstance(annotation,str) and len(annotation.encode()) <= 8192, 'japan_candidate_ssr_evidence')
    try:
        evidence = json.loads(annotation)
    except ValueError:
        raise ReleaseError('china_host_japan_candidate_ssr_evidence') from None
    need(isinstance(evidence,dict) and evidence.get('version') == 1 and evidence.get('page') == 1
         and evidence.get('afterSha256') == sha(b'') and evidence.get('omitted') == 0
         and isinstance(evidence.get('receipts'),list) and 0 < len(evidence['receipts']) <= 8
         and all(isinstance(row,dict) and row.get('kind') == 'list' and row.get('table') == 'stats'
             and row.get('outcome') == 'fresh' and row.get('reason') != 'visitor_restricted' for row in evidence['receipts']),
         'japan_candidate_ssr_evidence')


def japan_candidate_fresh_count(count, lane, checked_at):
    """Same redacted exact-count contract as C5, without browser API counters."""
    try:
        if lane == 'combined':
            valid = japan_combined_count_passed(count)
        else:
            valid = isinstance(count,dict) and set(count) == {'url','httpStatus','mimeCategory','bodySha256','checkedAt',
                'total','countIncomplete','itemRows','countSummary','probes'} and count['url'] == japan_drive_scalar_count_url() \
                and type(count['httpStatus']) is int and count['httpStatus'] == 200 and count['mimeCategory'] == 'json' \
                and isinstance(count['bodySha256'],str) and bool(re.fullmatch(r'[a-f0-9]{64}',count['bodySha256'])) \
                and type(count['total']) is int and 48 < count['total'] <= 24000000 \
                and count['countIncomplete'] is False and type(count['itemRows']) is int and count['itemRows'] == 0 \
                and type(count['probes']) is int and count['probes'] == 1 and national_summary_matches(count['countSummary'],count)
        if not valid:
            return False
        observed = japan_drive_scalar_count_time(count['countSummary']['observedAt'])
        read_at = japan_drive_scalar_count_time(count['checkedAt'])
        now = japan_drive_scalar_count_time(checked_at)
        return observed <= read_at <= now < observed + 1800000
    except (KeyError,ValueError,TypeError,AttributeError,ReleaseError):
        return False


def japan_candidate_count(value, transport, lane, checked_at):
    # Explicit source failures and arbitrary extra fields are never pending.
    need(isinstance(value,dict) and set(value) == {'ok','total','countSummary','countIncomplete','items','requestedQueryHash'}
         and value['ok'] is True and value['items'] == [] and value['requestedQueryHash'] == japan_candidate_query_hash(lane),
         'japan_candidate_count_envelope')
    if value['total'] is None:
        need(value['countSummary'] is None and value['countIncomplete'] is True, 'japan_candidate_pending')
        return None
    count = {'url':japan_candidate_route(lane,'count'), **{key:transport[key] for key in ('httpStatus','mimeCategory','bodySha256')},
        'checkedAt':checked_at, 'total':value['total'], 'countIncomplete':value['countIncomplete'],
        'itemRows':0, 'countSummary':value['countSummary'], 'probes':1}
    if lane == 'combined':
        count['requestedQueryHash'] = value['requestedQueryHash']
    need(japan_candidate_fresh_count(count,lane,checked_at), 'japan_candidate_count')
    return count


def japan_candidate_current_counts(host, rows):
    """Recheck the native evidence epoch without restarting SSR/LIST/aggregate."""
    candidate_sha = host.japan_candidate_state['candidateSha256']
    for lane in ('combined','base'):
        need(canonical_sha(protected_identity(host.verify_candidate())) == candidate_sha, 'japan_candidate_changed')
        raw, transport = japan_candidate_http(host.port,japan_candidate_route(lane,'count'),'count')
        try:
            value = json.loads(raw)
        except (ValueError,UnicodeError):
            raise ReleaseError('china_host_japan_candidate_json') from None
        current = japan_candidate_count(value,transport,lane,japan_candidate_time())
        original = rows[lane]['count']
        need(current is not None and current['total'] == original['total']
             and current['countSummary'] == original['countSummary'], 'japan_candidate_current_count')
        need(canonical_sha(protected_identity(host.verify_candidate())) == candidate_sha, 'japan_candidate_changed')


def japan_candidate_receipts(value):
    rows = value.get('sourceReceipts')
    if not isinstance(rows,list):
        rows = [value['sourceReceipt']] if 'sourceReceipt' in value else []
    required = {'version','requestId','queryHash','table','kind','page','pageSize','startedAt','finishedAt','stage','supplierAttempted','outcome'}
    optional = {'reason','observedAt','httpFailure'}
    need(type(value.get('reads')) is int and 1 <= value['reads'] <= 8 and len(rows) == value['reads']
         and value.get('sourceReceiptsLimited',False) is False, 'japan_candidate_receipts')
    seen = set()
    for row in rows:
        need(isinstance(row,dict) and required <= set(row) <= required | optional
             and type(row['version']) is int and row['version'] == 1
             and isinstance(row['requestId'],str) and bool(re.fullmatch(r'[a-f0-9-]{36}',row['requestId']))
             and row['requestId'] not in seen and isinstance(row['queryHash'],str) and bool(re.fullmatch(r'[a-f0-9]{64}',row['queryHash']))
             and row['kind'] == 'list' and row['table'] == 'stats' and type(row['pageSize']) is int and row['pageSize'] == 48
             and type(row['page']) is int and 1 <= row['page'] <= 1000000 and row['outcome'] == 'fresh'
             and row['stage'] in ('query','access','storage','supplier','empty_verification','cooldown','queue')
             and type(row['supplierAttempted']) is bool and row.get('reason') != 'visitor_restricted', 'japan_candidate_receipt')
        for field in ('startedAt','finishedAt'):
            need(isinstance(row[field],str) and bool(re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z',row[field])), 'japan_candidate_receipt_time')
        start = datetime.datetime.fromisoformat(row['startedAt'].replace('Z','+00:00'))
        finish = datetime.datetime.fromisoformat(row['finishedAt'].replace('Z','+00:00'))
        need(start <= finish, 'japan_candidate_receipt_time')
        seen.add(row['requestId'])


def japan_candidate_list(value, lane, count, checked_at):
    need(japan_candidate_fresh_count(count,lane,checked_at), 'japan_candidate_list_count')
    need(isinstance(value,dict) and value.get('ok') is True and type(value.get('page')) is int and value['page'] == 1
         and type(value.get('pageSize')) is int and value['pageSize'] == 24 and isinstance(value.get('items'),list)
         and 0 < len(value['items']) <= 24 and type(value.get('total')) is int and value['total'] == count['total']
         and national_summary_matches(value.get('countSummary'),count) and type(value.get('hasMore')) is bool
         and all(value.get(key) is False for key in ('partial','stale','interrupted'))
         and type(value.get('reads')) is int and value['reads'] >= 1
         and type(value.get('sourceScopeComplete')) is bool
         and all(value.get(key) != 'visitor_restricted' for key in ('reason','error')), 'japan_candidate_list')
    ids = []
    for row in value['items']:
        need(isinstance(row,dict) and isinstance(row.get('id'),str) and bool(re.fullmatch(r'ajes-[a-z0-9]+-[a-zA-Z0-9_-]+',row['id']))
             and row.get('market') == 'japan' and row.get('drive') == 'awd', 'japan_candidate_classification')
        ids.append(row['id'])
    need(len(set(ids)) == len(ids) and len(ids) <= count['total'], 'japan_candidate_list_membership')
    cursor = value.get('nextCursor')
    need(isinstance(cursor,str) and 0 < len(cursor) <= 2048 if value['hasMore'] else cursor is None, 'japan_candidate_cursor')
    page_count = last_cursor = None
    if lane == 'base':
        need(len(ids) == 24 and value['hasMore'] is True and value['sourceScopeComplete'] is True
             and value.get('scanLimited') is False, 'japan_candidate_base_complete')
        japan_candidate_receipts(value)
        nav = value.get('japanNavigation'); page_count = (count['total'] + 23) // 24
        need(isinstance(nav,dict) and type(nav.get('total')) is int and nav['total'] == count['total']
             and type(nav.get('pageCount')) is int and nav['pageCount'] == page_count and isinstance(nav.get('cursors'),dict)
             and nav['cursors'].get('2') == cursor, 'japan_candidate_navigation')
        last_cursor = nav['cursors'].get(str(page_count))
        need(isinstance(last_cursor,str) and bool(re.fullmatch(r'j5\.[1-9]\d{0,6}\.0\.[1-9]\d{0,6}\.[a-f0-9]{64}\.-\.[a-f0-9]{64}',last_cursor))
             and int(last_cursor.split('.')[3]) == page_count, 'japan_candidate_tail')
    return {'queryHash':japan_candidate_query_hash(lane), 'rows':len(ids), 'idsSha256':sha(json_bytes(ids)),
        'total':value['total'], 'countSummary':value['countSummary'], 'hasMore':value['hasMore'],
        'nextCursorSha256':sha(cursor.encode()) if cursor is not None else None,
        'pageCount':page_count, 'lastCursorSha256':sha(last_cursor.encode()) if last_cursor is not None else None,
        'classificationPassed':True, 'sourceScopeComplete':value['sourceScopeComplete'], 'reads':value['reads'], 'complete':True}


def japan_candidate_proof_fresh(value, plan, candidate_sha, checked_at):
    try:
        need(isinstance(value,dict) and set(value) == {'version','kind','policy','runtimeSha','controllerSha','imageId','nonceSha256',
            'candidateSha256','startedAt','checkedAt','elapsedMs','passed','base','combined','ingressSwitched','postSwitchAcceptanceRequired'}, 'japan_candidate_proof_shape')
        need(japan_candidate_policy(plan) and type(value['version']) is int and value['version'] == 1 and value['kind'] == 'japan-candidate-warmup-v1'
             and value['policy'] == JAPAN_CANDIDATE_WARMUP_POLICY and value['runtimeSha'] == plan['runtimeSha']
             and value['controllerSha'] == plan['controllerSha'] and value['imageId'] == plan['imageId']
             and value['nonceSha256'] == sha(plan['nonce'].encode()) and value['candidateSha256'] == candidate_sha
             and value['passed'] is True and value['ingressSwitched'] is False and value['postSwitchAcceptanceRequired'] is True
             and type(value['elapsedMs']) is int and 0 <= value['elapsedMs'] <= JAPAN_CANDIDATE_WARMUP_SECONDS * 1000, 'japan_candidate_proof_binding')
        start = japan_drive_scalar_count_time(value['startedAt']); end = japan_drive_scalar_count_time(value['checkedAt'])
        need(start <= end <= japan_drive_scalar_count_time(checked_at) and end-start <= JAPAN_CANDIDATE_WARMUP_SECONDS*1000+1000, 'japan_candidate_proof_time')
        for lane in ('combined','base'):
            row = value[lane]
            need(isinstance(row,dict) and set(row) == {'queryHash','ssr','count','list'} and row['queryHash'] == japan_candidate_query_hash(lane)
                 and japan_candidate_fresh_count(row['count'],lane,checked_at)
                 and start <= japan_drive_scalar_count_time(row['count']['checkedAt']) <= end
                 and row['list']['total'] == row['count']['total'] and national_summary_matches(row['list']['countSummary'],row['count']), 'japan_candidate_proof_count')
            ssr = row['ssr']; listed = row['list']
            digest = lambda item:isinstance(item,str) and bool(re.fullmatch(r'[a-f0-9]{64}',item))
            need(isinstance(ssr,dict) and set(ssr) == {'httpStatus','mimeCategory','bodySha256','bytes'}
                 and type(ssr['httpStatus']) is int and ssr['httpStatus'] == 200 and ssr['mimeCategory'] == 'html'
                 and digest(ssr['bodySha256']) and type(ssr['bytes']) is int and 0 < ssr['bytes'] <= JAPAN_CANDIDATE_MAX_BYTES,
                 'japan_candidate_proof_ssr')
            need(isinstance(listed,dict) and set(listed) == {'queryHash','rows','idsSha256','total','countSummary','hasMore',
                 'nextCursorSha256','pageCount','lastCursorSha256','classificationPassed','sourceScopeComplete','reads','complete'}
                 and listed['queryHash'] == japan_candidate_query_hash(lane) and type(listed['rows']) is int
                 and 0 < listed['rows'] <= 24 and listed['rows'] <= row['count']['total'] and digest(listed['idsSha256'])
                 and type(listed['hasMore']) is bool
                 and (digest(listed['nextCursorSha256']) if listed['hasMore'] else listed['nextCursorSha256'] is None)
                 and listed['classificationPassed'] is True and listed['complete'] is True
                 and type(listed['sourceScopeComplete']) is bool and type(listed['reads']) is int and listed['reads'] >= 1,
                 'japan_candidate_proof_list')
            if lane == 'base':
                need(listed['rows'] == 24 and listed['hasMore'] is True and listed['sourceScopeComplete'] is True
                     and listed['reads'] <= 8 and type(listed['pageCount']) is int
                     and listed['pageCount'] == (row['count']['total']+23)//24 and digest(listed['lastCursorSha256']),
                     'japan_candidate_proof_navigation')
            else:
                need(listed['pageCount'] is None and listed['lastCursorSha256'] is None, 'japan_candidate_proof_navigation')
        need(value['combined']['count']['total'] <= value['base']['count']['total'], 'japan_candidate_proof_totals')
        return True
    except (KeyError,ValueError,TypeError,AttributeError,ReleaseError):
        return False
# END EXACT C6 JAPAN CANDIDATE WARMUP

class Host:
    def __init__(self, plan):
        validate_plan(plan)
        if code_update(plan):
            checked_code_image_storage_proof(plan)
        # Refuse an inadmissible data update before any attempt directory,
        # PLAN.json or upload is written. No old generation is removed here.
        admission = generation_disk_admission(plan, BASE) if generation_update(plan) else None
        self.plan = plan
        self.directory = BASE / plan['runtimeSha'] / 'china-next' / plan['nonce']
        need(BASE.resolve() == BASE and BASE.is_dir() and BASE.stat().st_uid == 0 and not BASE.stat().st_mode & 0o022, 'release_root')
        for parent in (self.directory.parent.parent, self.directory.parent):
            parent.mkdir(mode=0o700, exist_ok=True)
            need(parent.resolve() == parent and parent.is_dir() and parent.stat().st_uid == 0 and stat.S_IMODE(parent.stat().st_mode) == 0o700, 'release_parent')
        self.directory.mkdir(mode=0o700)
        new_file(self.directory / 'PLAN.json', json_bytes(plan))
        self.generation = self.directory / 'generation'
        self.generation.mkdir(mode=0o700)
        self.initialize_session(plan)
        self.generation_disk_admission = admission

    def initialize_session(self, plan):
        self.plan = plan
        self.directory = BASE / plan['runtimeSha'] / 'china-next' / plan['nonce']
        self.generation = self.directory / 'generation'
        self.uploaded = set()
        self.candidate = None
        self.switched = False
        self.accepted = False
        self.functional_passed = False
        self.speed_passed = False
        self.timing_observed = False
        self.verdict_deadline = None
        self.japan_candidate_state = None
        self.japan_candidate_proof = None
        self.japan_candidate_switch_sha = None
        self.lock = None
        self.original = self.proposed = None
        self.retained = None
        self.restart = 'no'

    def file_path(self, name):
        return (self.generation if name in {'GENERATION.json', 'details.sqlite', 'query.sqlite', 'FILTER_SEMANTICS.json',
                                            'FX_RECEIPT.json', 'RECONCILIATION.json', 'DISPOSITIONS.ndjson'} else self.directory) / name

    def prepare_code_generation(self):
        """Copy the already accepted immutable generation into this nonce.
        Preserve independent inode ownership for the existing retirement path;
        no network restore, hard link, repricing or source refresh is involved."""
        need(code_update(self.plan) and self.lock is not None and self.retained is not None, 'code_copy_phase')
        previous, receipt, _ = accepted_predecessor(self.plan)
        directory, previous_plan = reference_plan(previous, receipt)
        source_plan_sha = self.plan['codeSourcePlanSha256']
        need(file_sha(directory / 'PLAN.json') == source_plan_sha, 'code_source_plan_changed')
        old_files = {row['name']: row for row in previous_plan['files']}
        new_files = {row['name']: row for row in self.plan['files']}
        need(all(old_files.get(name) == new_files.get(name) for name in GENERATION_FILES), 'code_generation_descriptors')
        check_mounted_reference(self.retained, previous, receipt['nonce'])
        regular(directory / 'acceptance.json', 256 * 1024)
        old_raw = (directory / 'acceptance.json').read_bytes()
        need(sha(old_raw) == self.plan['codeSourceOracleSha256'] == old_files['acceptance.json']['sha256'] and
             len(old_raw) == old_files['acceptance.json']['bytes'], 'code_oracle_changed')
        old_oracle = json.loads(old_raw)
        checked_code_oracle(old_oracle, previous)
        regular(self.directory / 'acceptance.json', 256 * 1024)
        new_raw = (self.directory / 'acceptance.json').read_bytes()
        need(len(new_raw) == new_files['acceptance.json']['bytes'] and
             sha(new_raw) == new_files['acceptance.json']['sha256'] and
             json.loads(new_raw) == {**old_oracle, 'runtimeSha': self.plan['runtimeSha']}, 'code_oracle_scope')
        regular(self.directory / 'image-receipt.json', 256 * 1024)
        image_raw = (self.directory / 'image-receipt.json').read_bytes()
        need(len(image_raw) == new_files['image-receipt.json']['bytes'] and
             sha(image_raw) == new_files['image-receipt.json']['sha256'], 'code_image_receipt_hash')
        image = json.loads(image_raw)
        scope = code_scope(self.plan)
        required_code_files = CODE_SCOPE_FILES[scope]
        if japan_recovery_identity(self.plan):
            required_code_files=JAPAN_RECOVERY_CODE_FILES
        elif japan_first_results_identity(self.plan):
            required_code_files=JAPAN_FIRST_RESULTS_CODE_FILES
        elif japan_lifecycle_identity(self.plan):
            required_code_files=JAPAN_LIFECYCLE_CODE_FILES
        if japan_national_successor_identity(self.plan):
            required_code_files=JAPAN_NATIONAL_SUCCESSOR_CODE_FILES
        if scope == EUROPE_LOCAL_CODE_SCOPE and japan_national_identity(self.plan):
            required_code_files=JAPAN_NATIONAL_CODE_FILES
        if scope == EUROPE_LOCAL_CODE_SCOPE and japan_national_initial_identity(self.plan):
            required_code_files=JAPAN_NATIONAL_INITIAL_CODE_FILES
        if scope == EUROPE_LOCAL_CODE_SCOPE and catalog_identity_identity(self.plan):
            required_code_files=CATALOG_IDENTITY_CODE_FILES
        if scope == EUROPE_LOCAL_CODE_SCOPE and japan_drive_complete_identity(self.plan):
            required_code_files=JAPAN_DRIVE_COMPLETE_CODE_FILES
        if scope == EUROPE_LOCAL_CODE_SCOPE and japan_drive_speed_identity(self.plan):
            required_code_files=JAPAN_DRIVE_SPEED_CODE_FILES
        if scope == EUROPE_LOCAL_CODE_SCOPE and catalog_awd_identity(self.plan):
            required_code_files=CATALOG_AWD_CODE_FILES
        if scope == EUROPE_LOCAL_CODE_SCOPE and catalog_brand_model_identity(self.plan):
            required_code_files=CATALOG_BRAND_MODEL_CODE_FILES
        if scope == EUROPE_LOCAL_CODE_SCOPE and catalog_rail_identity(self.plan):
            required_code_files=CATALOG_RAIL_CODE_FILES
        if scope == EUROPE_LOCAL_CODE_SCOPE and catalog_recovery_identity(self.plan):
            required_code_files=CATALOG_RECOVERY_CODE_FILES
        if scope == EUROPE_LOCAL_CODE_SCOPE and europe_model_search_speed_identity(self.plan):
            required_code_files=EUROPE_MODEL_SEARCH_SPEED_CODE_FILES
        if scope == EUROPE_LOCAL_CODE_SCOPE and europe_model_search_identity(self.plan):
            required_code_files=EUROPE_MODEL_SEARCH_CODE_FILES
        if scope == EUROPE_LOCAL_CODE_SCOPE and japan_drive_page_fill_europe_identity(self.plan):
            required_code_files=JAPAN_DRIVE_PAGE_FILL_EUROPE_CODE_FILES
        if scope == GEORGIA_LOCAL_CODE_SCOPE and georgia_gallery_identity(self.plan):
            required_code_files=GEORGIA_GALLERY_CODE_FILES
        elif scope == GEORGIA_LOCAL_CODE_SCOPE and japan_drive_page_fill_identity(self.plan):
            required_code_files=JAPAN_DRIVE_PAGE_FILL_CODE_FILES
        elif scope == GEORGIA_LOCAL_CODE_SCOPE and japan_drive_count_identity(self.plan):
            required_code_files=JAPAN_DRIVE_COUNT_CODE_FILES
        elif scope == GEORGIA_LOCAL_CODE_SCOPE and japan_drive_identity(self.plan):
            required_code_files=JAPAN_DRIVE_CODE_FILES
        elif scope == GEORGIA_LOCAL_CODE_SCOPE and georgia_recommendations_identity(self.plan):
            required_code_files=GEORGIA_RECOMMENDATIONS_CODE_FILES
        elif scope == GEORGIA_LOCAL_CODE_SCOPE and japan_shared_links_identity(self.plan):
            required_code_files=JAPAN_SHARED_LINKS_CODE_FILES
        elif scope == GEORGIA_LOCAL_CODE_SCOPE and georgia_filter_identity(self.plan):
            required_code_files=GEORGIA_FILTER_CODE_FILES
        elif scope == GEORGIA_LOCAL_CODE_SCOPE and georgia_ui_identity(self.plan):
            required_code_files=GEORGIA_UI_CODE_FILES
        elif scope == GEORGIA_LOCAL_CODE_SCOPE and georgia_presentation_identity(self.plan):
            required_code_files=GEORGIA_PRESENTATION_CODE_FILES
        if scope == JAPAN_STABILITY_CODE_SCOPE:
            required_code_files = checked_japan_stability_image_files(image.get('runtimeFiles'), japan_observed_timing(self.plan),
                                                                      self.plan.get('retainedRuntime'), self.plan.get('countAcceptance'))
        need(image.get('version') == 1 and image.get('kind') == 'china-runtime-image-v1' and image.get('market') == 'china' and
             china_code_image_pricing_matches(self.plan, image, previous) and
             all(image.get(key) == self.plan[key] for key in ('runtimeSha', 'runtimeTree',
                                                            'runtimeDiffSha256', 'retainedRuntime', 'imageId')) and
             image.get('bytes') == new_files['image.tar']['bytes'] and image.get('sha256') == new_files['image.tar']['sha256'] and
             image.get('platform') == 'linux/amd64' and image.get('archiveRoundTripVerified') is True and
             image.get('protectedPathsUnchanged') is True and image.get('privateDataIncluded') is False and
             serving_pricing_compatibility_passed(image.get('servingCompatibility'), image) and
             image.get('codeScope', PHOTO_CODE_SCOPE) == scope and
             isinstance(image.get('runtimeFiles'), list) and len(image['runtimeFiles']) == len(required_code_files) and
             all(isinstance(name, str) for name in image['runtimeFiles']) and
             set(image['runtimeFiles']) == required_code_files and
             type(image.get('imageUnpackedBytes')) is int and image['imageUnpackedBytes'] > 0, 'code_image_receipt')
        if scope == KOREA_LOCAL_CODE_SCOPE:
            need(korea_local_source_passed(image.get('koreaLocalReviewedSource'),image)
                 and korea_local_fixture_passed(image.get('koreaLocalFixtures'),image), 'korea_image_binding')
        else:
            need('koreaLocalReviewedSource' not in image and 'koreaLocalFixtures' not in image, 'korea_image_scope')
        if scope == EUROPE_LOCAL_CODE_SCOPE or japan_combined_identity(self.plan):
            need(europe_local_source_passed(image.get('europeLocalReviewedSource'),image)
                 and europe_local_fixture_passed(image.get('europeLocalFixtures'),image), 'europe_image_binding')
        else:
            need('europeLocalReviewedSource' not in image and 'europeLocalFixtures' not in image, 'europe_image_scope')
        if catalog_rail_identity(self.plan):
            need(catalog_rail_fixture_passed(image.get('catalogBrandModelFixtures'),image),'catalog_rail_image_binding')
        elif japan_recovery_identity(self.plan):
            need(image.get('protectedPathExceptions') == japan_combined_panel_paths(self.plan)
                 and japan_recovery_fixture_passed(image.get('catalogBrandModelFixtures'),image),'japan_recovery_image_binding')
        elif japan_first_results_identity(self.plan):
            need(image.get('protectedPathExceptions') == list(JAPAN_FIRST_RESULTS_PROJECTED_PRICING_PATHS)
                 and japan_first_results_fixture_passed(image.get('catalogBrandModelFixtures'),image),'japan_first_results_image_binding')
        elif japan_lifecycle_identity(self.plan):
            need(image.get('protectedPathExceptions') == list(JAPAN_LIFECYCLE_PROJECTED_PRICING_PATHS)
                 and japan_lifecycle_fixture_passed(image.get('catalogBrandModelFixtures'),image),'japan_lifecycle_image_binding')
        elif japan_national_successor_identity(self.plan):
            need(image.get('protectedPathExceptions') == list(JAPAN_NATIONAL_SUCCESSOR_PROJECTED_PRICING_PATHS)
                 and japan_national_successor_fixture_passed(image.get('catalogBrandModelFixtures'),image),'japan_national_successor_image_binding')
        elif japan_national_identity(self.plan):
            need(image.get('protectedPathExceptions') == list(JAPAN_NATIONAL_PROJECTED_PRICING_PATHS)
                 and japan_national_fixture_passed(image.get('catalogBrandModelFixtures'),image),'japan_national_image_binding')
        elif japan_national_initial_identity(self.plan):
            need(image.get('protectedPathExceptions') == list(JAPAN_NATIONAL_INITIAL_PROJECTED_PRICING_PATHS)
                 and japan_national_initial_fixture_passed(image.get('catalogBrandModelFixtures'),image),'japan_national_initial_image_binding')
        elif catalog_identity_identity(self.plan):
            need(image.get('protectedPathExceptions') == list(CATALOG_IDENTITY_PROJECTED_PRICING_PATHS)
                 and catalog_identity_fixture_passed(image.get('catalogBrandModelFixtures'),image),'catalog_identity_image_binding')
        elif japan_drive_complete_identity(self.plan):
            need(japan_drive_complete_fixture_passed(image.get('catalogBrandModelFixtures'),image),'japan_drive_complete_image_binding')
        elif japan_drive_speed_identity(self.plan):
            need(japan_drive_speed_fixture_passed(image.get('catalogBrandModelFixtures'),image),'japan_drive_speed_image_binding')
        elif catalog_awd_identity(self.plan):
            need(catalog_awd_fixture_passed(image.get('catalogBrandModelFixtures'),image),'catalog_awd_image_binding')
        elif catalog_brand_model_identity(self.plan):
            need(catalog_brand_model_fixture_passed(image.get('catalogBrandModelFixtures'),image),'catalog_brand_model_image_binding')
        else:
            need('catalogBrandModelFixtures' not in image,'catalog_brand_model_image_scope')
        if japan_drive_page_fill_europe_identity(self.plan) or europe_model_search_identity(self.plan) or europe_model_search_speed_identity(self.plan) or japan_combined_identity(self.plan) or japan_national_identity(self.plan) or japan_national_initial_identity(self.plan) or catalog_identity_identity(self.plan) or japan_drive_complete_identity(self.plan) or japan_drive_speed_identity(self.plan) or catalog_awd_identity(self.plan) or catalog_brand_model_identity(self.plan) or catalog_recovery_identity(self.plan):
            need(japan_drive_page_fill_europe_fixture_passed(image.get('japanDrivePageFillEuropeFixtures'),image),'japan_page_fill_europe_image_binding')
        else:
            need('japanDrivePageFillEuropeFixtures' not in image,'japan_page_fill_europe_image_scope')
        if scope == UAE_LOCAL_CODE_SCOPE:
            need(uae_local_source_passed(image.get('uaeLocalReviewedSource'),image)
                 and uae_local_fixture_passed(image.get('uaeLocalFixtures'),image), 'uae_image_binding')
        else:
            need('uaeLocalReviewedSource' not in image and 'uaeLocalFixtures' not in image, 'uae_image_scope')
        if scope == GEORGIA_LOCAL_CODE_SCOPE:
            need(georgia_local_image_passed(image,self.plan), 'georgia_image_binding')
        else:
            need('georgiaLocalReviewedSource' not in image and 'georgiaLocalFixtures' not in image, 'georgia_image_scope')
        if scope == GREEN_LOCAL_CODE_SCOPE:
            need(green_local_image_passed(image,self.plan), 'green_image_binding')
        else:
            need('greenLocalReviewedSource' not in image and 'greenLocalFixtures' not in image, 'green_image_scope')
        need(image.get('acceptancePolicy') == self.plan.get('acceptancePolicy'), 'timing_policy_image_binding')
        need(image.get('countAcceptance') == self.plan.get('countAcceptance')
             and ('countAcceptance' in image) == ('countAcceptance' in self.plan), 'count_acceptance_image_binding')
        if scope in (CRM_CHINA_CODE_SCOPE, CRM_JAPAN_PHOTO_CODE_SCOPE):
            need(image.get('protectedPathExceptions') == CRM_CHINA_PROTECTED_EXCEPTIONS, 'code_crm_image_scope')
        need(required_code_files == JAPAN_SANCTIONS_UI_CODE_FILES or 'japanSanctionsUiReviewedSource' not in image,
             'code_japan_sanctions_ui_image_scope')
        need(required_code_files in (SELECTION_SOCIAL_PREVIEW_CODE_FILES, SELECTION_SHARING_COMPATIBILITY_CODE_FILES, SHARING_RESTORATION_CODE_FILES, SELECTION_USABILITY_CODE_FILES, SELECTION_ENTRY_CODE_FILES, JAPAN_CHASSIS_RELIABILITY_CODE_FILES, JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_FILES, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_FILES, JAPAN_CHASSIS_PUBLIC_DTO_CODE_FILES, JAPAN_DETAIL_FILTER_STABILITY_CODE_FILES, CATALOG_FILTER_CONTROLS_UI_CODE_FILES) or
             'selectionSocialPreviewReviewedSource' not in image and 'selectionSocialPreviewFixtures' not in image,
             'code_selection_social_preview_image_scope')
        need(required_code_files == JAPAN_MINI_RELATED_COUNT_CODE_FILES or
             'japanMiniRelatedCountReviewedSource' not in image and 'japanMiniRelatedCountFixtures' not in image,
             'code_japan_mini_related_count_image_scope')
        need(required_code_files == SELECTION_CITY_SHARING_CODE_FILES or
             'selectionCitySharingReviewedSource' not in image and 'selectionCitySharingFixtures' not in image,
             'code_selection_city_sharing_image_scope')
        if required_code_files == PRIVACY_UI_CODE_FILES:
            need(image.get('protectedPathExceptions') == PRIVACY_UI_PROTECTED_EXCEPTIONS and
                 privacy_ui_source_proof_passed(image.get('privacyUiReviewedSource'), image)
                 and 'japanUiPhotoReviewedSource' not in image
                 and 'cookieNoticeReviewedSource' not in image
                 and 'numericCountUiReviewedSource' not in image
                 and 'strictNumericCountUiReviewedSource' not in image, 'code_privacy_ui_image_scope')
        elif required_code_files == JAPAN_UI_PHOTO_CODE_FILES:
            need('protectedPathExceptions' not in image and 'privacyUiReviewedSource' not in image and
                 'cookieNoticeReviewedSource' not in image and 'numericCountUiReviewedSource' not in image and
                 'strictNumericCountUiReviewedSource' not in image and
                 japan_ui_photo_source_proof_passed(image.get('japanUiPhotoReviewedSource'), image), 'code_japan_ui_photo_image_scope')
        elif required_code_files == COOKIE_NOTICE_CODE_FILES:
            need('protectedPathExceptions' not in image and 'privacyUiReviewedSource' not in image and
                 'japanUiPhotoReviewedSource' not in image and
                 'numericCountUiReviewedSource' not in image and
                 'strictNumericCountUiReviewedSource' not in image and
                 cookie_notice_source_proof_passed(image.get('cookieNoticeReviewedSource'), image), 'code_cookie_notice_image_scope')
        elif required_code_files == NUMERIC_COUNT_UI_CODE_FILES:
            need('protectedPathExceptions' not in image and 'privacyUiReviewedSource' not in image and
                 'japanUiPhotoReviewedSource' not in image and 'cookieNoticeReviewedSource' not in image and
                 'strictNumericCountUiReviewedSource' not in image and
                 numeric_count_ui_source_proof_passed(image.get('numericCountUiReviewedSource'), image), 'code_numeric_count_ui_image_scope')
        elif required_code_files == STRICT_NUMERIC_COUNT_UI_CODE_FILES:
            need('protectedPathExceptions' not in image and 'privacyUiReviewedSource' not in image and
                 'japanUiPhotoReviewedSource' not in image and 'cookieNoticeReviewedSource' not in image and
                 'numericCountUiReviewedSource' not in image and
                 strict_numeric_count_ui_source_proof_passed(image.get('strictNumericCountUiReviewedSource'), image), 'code_strict_numeric_count_ui_image_scope')
        elif required_code_files == JAPAN_SANCTIONS_UI_CODE_FILES:
            need('protectedPathExceptions' not in image and 'privacyUiReviewedSource' not in image and
                 'japanUiPhotoReviewedSource' not in image and 'cookieNoticeReviewedSource' not in image and
                 'numericCountUiReviewedSource' not in image and 'strictNumericCountUiReviewedSource' not in image and
                 japan_sanctions_ui_source_proof_passed(image.get('japanSanctionsUiReviewedSource'), image),
                 'code_japan_sanctions_ui_image_scope')
        elif required_code_files == SELECTION_CITY_SHARING_CODE_FILES:
            need(all(key not in image for key in ('protectedPathExceptions', 'privacyUiReviewedSource',
                 'japanUiPhotoReviewedSource', 'cookieNoticeReviewedSource', 'numericCountUiReviewedSource',
                 'strictNumericCountUiReviewedSource', 'japanSanctionsUiReviewedSource')) and
                 selection_city_sharing_source_proof_passed(image.get('selectionCitySharingReviewedSource'), image) and
                 selection_city_sharing_fixture_proof_passed(image.get('selectionCitySharingFixtures'), image),
                 'code_selection_city_sharing_image_scope')
        elif required_code_files == JAPAN_MINI_RELATED_COUNT_CODE_FILES:
            need(all(key not in image for key in ('protectedPathExceptions', 'privacyUiReviewedSource',
                 'japanUiPhotoReviewedSource', 'cookieNoticeReviewedSource', 'numericCountUiReviewedSource',
                 'strictNumericCountUiReviewedSource', 'japanSanctionsUiReviewedSource',
                 'selectionCitySharingReviewedSource', 'selectionCitySharingFixtures')) and
                 japan_mini_related_count_source_proof_passed(image.get('japanMiniRelatedCountReviewedSource'), image) and
                 japan_mini_related_count_fixture_proof_passed(image.get('japanMiniRelatedCountFixtures'), image),
                 'code_japan_mini_related_count_image_scope')
        elif required_code_files in (SELECTION_SOCIAL_PREVIEW_CODE_FILES, SELECTION_SHARING_COMPATIBILITY_CODE_FILES, SHARING_RESTORATION_CODE_FILES, SELECTION_USABILITY_CODE_FILES, SELECTION_ENTRY_CODE_FILES, JAPAN_CHASSIS_RELIABILITY_CODE_FILES, JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_FILES, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_FILES, JAPAN_CHASSIS_PUBLIC_DTO_CODE_FILES, JAPAN_DETAIL_FILTER_STABILITY_CODE_FILES, CATALOG_FILTER_CONTROLS_UI_CODE_FILES):
            need(all(key not in image for key in ('protectedPathExceptions', 'privacyUiReviewedSource',
                 'japanUiPhotoReviewedSource', 'cookieNoticeReviewedSource', 'numericCountUiReviewedSource',
                 'strictNumericCountUiReviewedSource', 'japanSanctionsUiReviewedSource',
                 'selectionCitySharingReviewedSource', 'selectionCitySharingFixtures',
                 'japanMiniRelatedCountReviewedSource', 'japanMiniRelatedCountFixtures')) and
                 selection_social_preview_family_source_proof_passed(image.get('selectionSocialPreviewReviewedSource'), image) and
                 selection_social_preview_fixture_proof_passed(image.get('selectionSocialPreviewFixtures'), image),
                 'code_selection_social_preview_image_scope')
        elif japan_combined_identity(self.plan):
            need(image.get('protectedPathExceptions') == japan_combined_panel_paths(self.plan) and all(key not in image for key in
                 ('privacyUiReviewedSource','japanUiPhotoReviewedSource','cookieNoticeReviewedSource',
                  'numericCountUiReviewedSource','strictNumericCountUiReviewedSource')),'japan_national_successor_protected_image')
        elif scope in (JAPAN_PAGINATION_CODE_SCOPE, JAPAN_STABILITY_CODE_SCOPE):
            need('protectedPathExceptions' not in image and 'privacyUiReviewedSource' not in image
                 and 'japanUiPhotoReviewedSource' not in image
                 and 'cookieNoticeReviewedSource' not in image
                 and 'numericCountUiReviewedSource' not in image
                 and 'strictNumericCountUiReviewedSource' not in image, 'code_pagination_image_scope')
        storage = checked_code_image_storage_proof(self.plan, image)
        # Uploaded archives already occupy disk. Reserve the complete packed
        # content and actual unpacked snapshots measured in the isolated daemon.
        # Docker 29.1.3 inspect.Size in historical receipts is packed-only.
        copied_bytes = sum(new_files[name]['bytes'] for name in GENERATION_FILES)
        self.code_image_storage_bytes = storage['contentBytes'] + storage['unpackedBytes']
        usage = os.statvfs(self.directory)
        need(usage.f_bavail * usage.f_frsize >= copied_bytes + self.code_image_storage_bytes + RELEASE_DISK_OPERATING_RESERVE,
             'code_disk_space')
        identities = {name: reuse_file_identity(directory / 'generation' / name) for name in GENERATION_FILES}
        need(all(identities[name][2] == new_files[name]['bytes'] for name in GENERATION_FILES), 'code_source_size')
        for name in sorted(GENERATION_FILES):
            self.guard()
            need(file_sha(directory / 'PLAN.json') == source_plan_sha, 'code_source_plan_changed')
            reuse_copy_file(directory / 'generation' / name, self.generation / name, new_files[name], identities[name])
        generation_reference({**previous, 'runtimeSha': self.plan['runtimeSha']}, self.plan['nonce'])
        need(all(reuse_file_identity(directory / 'generation' / name) == identities[name] for name in GENERATION_FILES) and
             file_sha(directory / 'PLAN.json') == source_plan_sha, 'code_source_changed')
        descriptor = os.open(self.generation, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(descriptor)
        finally:
            os.close(descriptor)
        self.guard()
        self.code_generation_copy = {'files': len(GENERATION_FILES), 'bytes': copied_bytes,
                                     'sourceDownloads': 0, 'generationId': self.plan['generationId']}

    def upload_from_reg(self, name, source, on_progress=None):
        need(name == 'image.tar' and code_update(self.plan) and name not in self.uploaded and
             not self.candidate and not self.switched and not self.accepted, 'reg_image_scope')
        target, headers, descriptor = checked_reg_image_source(self.plan, source)
        # This phase precedes start/switch. Never replace an active browser or
        # other operation's alarm. The absolute alarm bounds connect/header
        # stalls, including trickling headers which reset socket idle timeouts.
        need(signal.getitimer(signal.ITIMER_REAL) == (0.0, 0.0), 'reg_image_deadline_state')
        previous_handler = signal.getsignal(signal.SIGALRM)
        connection = response = None
        deadline = time.monotonic() + REG_IMAGE_HEADERS_SECONDS

        def live():
            left = deadline - time.monotonic()
            need(left > 0, 'reg_image_deadline')
            return left

        def expired(*_):
            raise ReleaseError('china_host_reg_image_deadline')

        signal.signal(signal.SIGALRM, expired)
        try:
            signal.setitimer(signal.ITIMER_REAL, REG_IMAGE_HEADERS_SECONDS)
            # Direct HTTPS ignores proxy environment variables and has no
            # redirect machinery. Normal system TLS certificate/hostname
            # validation remains enabled for the single fixed REG endpoint.
            connection = http.client.HTTPSConnection(REG_IMAGE_HOST, 443,
                timeout=min(REG_IMAGE_IDLE_SECONDS, live()), context=ssl.create_default_context())
            connection.request('GET', target, headers=headers)
            response = connection.getresponse()
            live()
            need(response.status == 200, 'reg_image_http')
            metadata = {}
            for key, value in response.getheaders():
                key = key.lower()
                if key in {'content-length', 'content-encoding', 'transfer-encoding', 'content-range', 'etag', 'location'}:
                    need(key not in metadata, 'reg_image_headers')
                    metadata[key] = value
            need(metadata.get('content-length') == str(descriptor['compressedBytes']) and
                 metadata.get('etag') == source['etag'] and
                 metadata.get('content-encoding', 'identity').lower() == 'identity' and
                 not any(key in metadata for key in ('transfer-encoding', 'content-range', 'location')),
                 'reg_image_headers')
            # SigV4 authorizes this GET when it opens. After the exact object
            # and length are confirmed, preserve a progressing transfer across
            # signature age; the socket and SSH byte-progress timers bound idle
            # work without imposing another total download duration.
            signal.setitimer(signal.ITIMER_REAL, 0)

            class ImageBody:
                received = 0

                def read(body, size):
                    if connection.sock is not None:
                        connection.sock.settimeout(REG_IMAGE_IDLE_SECONDS)
                    try:
                        chunk = response.read1(size)
                    except TimeoutError:
                        raise ReleaseError('china_host_reg_image_idle_timeout') from None
                    need(isinstance(chunk, bytes) and len(chunk) <= size, 'reg_image_body')
                    first = body.received == 0
                    body.received += len(chunk)
                    if first and chunk and on_progress is not None:
                        # The first real byte starts body liveness immediately;
                        # a slow header phase cannot consume the first 30s of
                        # the existing periodic byte-progress interval.
                        on_progress({'phase': 'receiving', 'receivedBytes': body.received,
                                     'expectedBytes': descriptor['compressedBytes']})
                    if body.received == descriptor['compressedBytes']:
                        connection.close()
                    return chunk

            return self.upload(name, ImageBody(), on_progress)
        except ReleaseError:
            raise
        except (OSError, http.client.HTTPException):
            raise ReleaseError('china_host_reg_image_transport') from None
        finally:
            signal.setitimer(signal.ITIMER_REAL, 0)
            signal.signal(signal.SIGALRM, previous_handler)
            if response is not None:
                response.close()
            if connection is not None:
                connection.close()

    def upload(self, name, stream, on_progress=None):
        need(name in expected_files(self.plan) and name not in self.uploaded and not self.candidate, 'upload_scope')
        descriptor = next(f for f in self.plan['files'] if f['name'] == name)
        data_update = generation_update(self.plan)
        if data_update:
            # A different disk consumer may have invalidated init admission.
            # Both the compressed transport and raw result coexist temporarily.
            require_generation_space(self.directory, descriptor['compressedBytes'] + descriptor['bytes'])
        packed = self.directory / (name + '.incoming.gz')
        digest = hashlib.sha256()
        remaining = descriptor['compressedBytes']
        last_progress = None

        def progress(phase, force=False):
            nonlocal last_progress
            if on_progress is None:
                return
            now = time.monotonic()
            if force or last_progress is None or now - last_progress >= 30:
                # Counts describe bytes read by this host, not a durable or
                # accepted release. Never include payload, path or metadata.
                on_progress({'phase': phase, 'receivedBytes': descriptor['compressedBytes'] - remaining,
                             'expectedBytes': descriptor['compressedBytes']})
                last_progress = now

        fd = os.open(packed, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, 'wb') as target:
            progress('receiving', True)
            while remaining:
                chunk = stream.read(min(1024 * 1024, remaining))
                need(chunk, 'upload_incomplete')
                if data_update:
                    require_generation_space(self.directory, len(chunk))
                target.write(chunk)
                digest.update(chunk)
                remaining -= len(chunk)
                progress('receiving')
            progress('verifying', True)
            target.flush()
            os.fsync(target.fileno())
        if data_update:
            require_generation_space(self.directory, descriptor['bytes'])
        need(digest.hexdigest() == descriptor['compressedSha256'], 'upload_checksum')
        filename = self.file_path(name)
        digest = hashlib.sha256()
        total = 0
        fd = os.open(filename, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o400)
        with os.fdopen(fd, 'wb') as target, gzip.open(packed, 'rb') as source:
            for chunk in iter(lambda: source.read(1024 * 1024), b''):
                total += len(chunk)
                need(total <= descriptor['bytes'], 'decoded_size')
                if data_update:
                    require_generation_space(self.directory, len(chunk))
                digest.update(chunk)
                target.write(chunk)
            target.flush()
            os.fsync(target.fileno())
        if data_update:
            require_generation_space(self.directory)
        need(total == descriptor['bytes'] and digest.hexdigest() == descriptor['sha256'], 'decoded_checksum')
        need(file_sha(filename) == descriptor['sha256'], 'local_readback')
        packed.unlink()
        self.uploaded.add(name)
        return {'file': name, 'bytes': total, 'verified': True}

    def guard(self):
        need(self.lock is not None and self.retained is not None, 'not_locked')
        current = docker('GET', '/containers/' + self.retained['Id'] + '/json')
        regular(CONFIG, 1024 * 1024)
        ingress = CONFIG.read_bytes()
        need(ingress == (self.proposed if self.switched else self.original), 'ingress_changed')
        raw_mounts = getattr(self, 'retained_raw_mounts', self.retained['Mounts'])
        changed_order = retained_snapshot_guard(ingress, ingress, self.retained_identity, current, raw_mounts, 'retained_changed')
        self.retained_mount_order_variations = getattr(self, 'retained_mount_order_variations', 0) + int(changed_order)
        health(self.old_port, retained_runtime(self.plan))

    def start(self):
        if japan_combined_identity(self.plan):
            need(japan_candidate_policy(self.plan), 'japan_candidate_policy_required')
        need(self.uploaded == expected_files(self.plan) and self.candidate is None, 'upload_not_complete')
        if generation_update(self.plan):
            require_generation_space(self.directory)
        if not getattr(self, 'reuse_verified', False):
            self.lock = os.open('/run/lock/avtocena-runtime-change.lock', os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
            info = os.fstat(self.lock)
            need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1, 'runtime_lock')
            fcntl.flock(self.lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        else:
            need(self.lock is not None, 'reuse_lock_lost')
        regular(CONFIG, 1024 * 1024)
        self.original = CONFIG.read_bytes()
        self.old_port = backend(self.original)
        rows = docker('GET', '/containers/json?all=1')
        inspected = [docker('GET', '/containers/' + row['Id'] + '/json') for row in rows]
        serving = [row for row in inspected if any(str(binding.get('HostPort', '')) == str(self.old_port)
                   for bindings in (row.get('HostConfig', {}).get('PortBindings') or {}).values() for binding in bindings)]
        need(len(serving) == 1, 'serving_container')
        self.retained = serving[0]
        if getattr(self, 'reuse_verified', False):
            changed_order = retained_snapshot_guard(self.original, CONFIG.read_bytes(), self.reuse_retained_identity,
                self.retained, self.retained_raw_mounts, 'reuse_retained_changed')
            self.retained_mount_order_variations += int(changed_order)
        else:
            self.retained_raw_mounts = copy.deepcopy(self.retained['Mounts'])
            self.retained_mount_order_variations = 0
        env = env_map(self.retained)
        need(env.get('AVTOCENA_RELEASE_SHA') == retained_runtime(self.plan) and env.get('AVTOCENA_CALCULATION_VERSION') == CALCULATION and
             self.retained['State']['Running'] and not self.retained['HostConfig']['Privileged'], 'serving_identity')
        need(self.retained['Config'].get('WorkingDir') == '/app' and self.retained['Config'].get('User', '') in ('', 'root', '0'), 'serving_config')
        if georgia_observed_timing(self.plan):
            self.georgia_bundled_knowledge=verify_georgia_bundled_knowledge(self.retained)
            need(self.georgia_bundled_knowledge == self.plan['georgiaBundledKnowledge'], 'georgia_knowledge_preflight_changed')
        if green_observed_timing(self.plan):
            self.green_bundled_knowledge=verify_green_bundled_knowledge(self.retained)
            need(self.green_bundled_knowledge == self.plan['greenBundledKnowledge'], 'green_knowledge_preflight_changed')
        mounts = self.retained.get('Mounts', [])
        need(mounts and all(row.get('Type') == 'bind' and row.get('RW') is False and
             row.get('Destination') != '/var/run/docker.sock' for row in mounts), 'serving_mounts')
        private = [row for row in mounts if row['Destination'] == '/app/data/knowledge/encyclopedia/calculation-v1.json']
        need(len(private) == 1 and file_sha(Path(private[0]['Source'])) ==
             '66cc4ce64e0469daad2991251f88887dcd3a07cc26510ca1b58696bcea348a3c', 'encyclopedia_unchanged')
        previous_generation = None
        if accepted_update(self.plan):
            previous, previous_receipt, previous_raw = accepted_predecessor(self.plan)
            outcome = read_outcome({'runtimeSha': previous['runtimeSha'], 'nonce': previous_receipt['nonce']})
            need(outcome.get('status') == 'accepted' and
                 outcome.get('hostReceiptBase64') == base64.b64encode(previous_raw).decode() and
                 outcome.get('hostReceiptSha256') == sha(previous_raw), 'predecessor_not_accepted')
            previous_generation = check_mounted_reference(self.retained, previous, previous_receipt['nonce'])
        self.retained_identity = protected_identity(self.retained)
        self.guard()
        if code_update(self.plan):
            self.prepare_code_generation()
        claimed = {int(binding['HostPort']) for row in inspected for bindings in
                   (row.get('HostConfig', {}).get('PortBindings') or {}).values() for binding in bindings
                   if str(binding.get('HostPort', '')).isdigit()}
        ports = [port for port in range(3004, 3011) if port not in claimed]
        need(ports, 'candidate_port_unavailable')
        self.port = ports[0]
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            probe.bind(('127.0.0.1', self.port))
        if not generation_update(self.plan) and not getattr(self, 'reuse_verified', False):
            if code_update(self.plan):
                # Re-observe after the potentially large generation copy. A
                # concurrent disk consumer must not invalidate preflight.
                usage = os.statvfs(self.directory)
                need(usage.f_bavail * usage.f_frsize >= self.code_image_storage_bytes + RELEASE_DISK_OPERATING_RESERVE,
                     'code_disk_space')
            info = docker('GET', '/info')
            need(info.get('ServerVersion') == '29.1.3' and
                 ['driver-type', 'io.containerd.snapshotter.v1'] in info.get('DriverStatus', []), 'image_store')
            command(['/usr/bin/docker', 'load', '--input', str(self.directory / 'image.tar')], timeout=900)
        image = docker('GET', '/images/' + self.plan['imageId'] + '/json')
        need(image.get('Id') == self.plan['imageId'] and image.get('Os') == 'linux' and image.get('Architecture') == 'amd64' and
             image['Config'].get('Labels', {}).get('org.opencontainers.image.revision') == self.plan['runtimeSha'], 'image_identity')
        if code_update(self.plan):
            need(image.get('Descriptor', {}).get('digest') == self.plan['imageId'], 'code_image_descriptor')
        generation = json.loads((self.generation / 'GENERATION.json').read_bytes())
        need(generation.get('generationId') == self.plan['generationId'] and generation.get('runtimeSha') == self.plan['pricingRuntimeSha'] and
             generation.get('prepared') is True and generation.get('source', {}).get('supplierLatestVerified') is True, 'generation_identity')
        if accepted_update(self.plan):
            env = china_generation_environment(self.plan, previous, previous_generation, generation, env)
            env['CATALOG_CHINA_LOCAL_MANIFEST_SHA256'] = self.plan['generationManifestSha256']
            if code_update(self.plan):
                # All other environment entries retain their values and order.
                env['AVTOCENA_RELEASE_SHA'] = self.plan['runtimeSha']
            candidate_env = [item.split('=', 1)[0] + '=' + env[item.split('=', 1)[0]] for item in self.retained['Config']['Env']]
            old_mount = next(row for row in mounts if row['Destination'] == GENERATION_MOUNT)
            old_bind = old_mount['Source'] + ':' + GENERATION_MOUNT + ':ro'
            retained_binds = self.retained['HostConfig'].get('Binds')
            need(isinstance(retained_binds, list) and retained_binds.count(old_bind) == 1 and len(retained_binds) == len(mounts),
                 'data_only_bindings')
            binds = [str(self.generation) + ':' + GENERATION_MOUNT + ':ro' if item == old_bind else item for item in retained_binds]
        else:
            env.update(AVTOCENA_RELEASE_SHA=self.plan['runtimeSha'], AVTOCENA_BUILD_CALCULATION_VERSION=generation['calculationVersion'],
                       CATALOG_CHINA_LOCAL_GENERATION_DIR=GENERATION_MOUNT,
                       CATALOG_CHINA_LOCAL_MANIFEST_SHA256=self.plan['generationManifestSha256'],
                       CATALOG_CHINA_LOCAL_RUNTIME_SHA=self.plan['pricingRuntimeSha'],
                       CATALOG_HOME_PHASE_TIMING='1', CATALOG_HOME_PHASE_TIMING_MAX_UPTIME_SECONDS='1800')
            candidate_env = [key + '=' + value for key, value in sorted(env.items())]
            binds = [row['Source'] + ':' + row['Destination'] + ':ro' for row in mounts]
            need(not any(row['Destination'] == GENERATION_MOUNT for row in mounts), 'generation_mount_collision')
            binds.append(str(self.generation) + ':' + GENERATION_MOUNT + ':ro')
        if korea_observed_timing(self.plan):
            binds,candidate_env=add_korea_local_mount(self.plan,env,mounts,binds,candidate_env)
        if europe_observed_timing(self.plan) or japan_combined_identity(self.plan):
            binds,candidate_env=add_europe_local_mount(self.plan,env,mounts,binds,candidate_env)
        if uae_observed_timing(self.plan):
            binds,candidate_env=add_uae_local_mount(self.plan,env,mounts,binds,candidate_env)
        if georgia_observed_timing(self.plan):
            binds,candidate_env=add_georgia_local_mount(self.plan,env,mounts,binds,candidate_env)
        if green_observed_timing(self.plan):
            binds,candidate_env=add_green_local_mount(self.plan,env,mounts,binds,candidate_env)
        self.spec = {'Image': self.plan['imageId'], 'WorkingDir': '/app',
                     'Entrypoint': copy.deepcopy(self.retained['Config']['Entrypoint']),
                     'Cmd': copy.deepcopy(self.retained['Config']['Cmd']),
                     'Env': candidate_env,
                     'Labels': {'avtocena.application': 'web', 'avtocena.role': 'independent-china',
                                'org.opencontainers.image.revision': self.plan['runtimeSha'], 'avtocena.china.nonce': self.plan['nonce']},
                     'ExposedPorts': {'3000/tcp': {}},
                     'HostConfig': {'Privileged': False, 'NetworkMode': 'bridge', 'Binds': binds,
                                    'PortBindings': {'3000/tcp': [{'HostIp': '127.0.0.1', 'HostPort': str(self.port)}]},
                                    'RestartPolicy': {'Name': 'no', 'MaximumRetryCount': 0}}}
        self.guard()
        name = 'avtocena-china-next-' + self.plan['runtimeSha'][:12] + '-' + self.plan['nonce'][:8]
        created = docker('POST', '/containers/create?name=' + name, self.spec)
        self.candidate = created.get('Id')
        need(re.fullmatch(r'[a-f0-9]{64}', self.candidate or ''), 'candidate_identity')
        docker('POST', '/containers/' + self.candidate + '/start')
        self.wait_startup()
        self.verify_candidate()
        return {'started': True, 'release': self.plan['runtimeSha'], 'generationId': self.plan['generationId'],
                'startup': self.startup_report, 'retainedMountOrderVariations': self.retained_mount_order_variations,
                **({'codeGenerationCopy': self.code_generation_copy} if code_update(self.plan) else {})}

    def wait_startup(self):
        started = time.monotonic()
        deadline = started + 900
        attempts = 0
        category = 'not_checked'
        candidate = None
        def finish(reason):
            self.startup_report = {'version': 1, 'kind': 'china-host-startup-v1', 'ready': reason == 'ready',
                                   'elapsedSeconds': round(time.monotonic() - started, 4), 'attempts': attempts,
                                   'health': category, 'candidate': candidate, 'reason': reason}
            # Persist and transmit safe metadata before cleanup can remove the
            # process. No environment, log text, card or supplier data is kept.
            new_file(self.directory / 'STARTUP.json', json_bytes(self.startup_report))
            fd = os.open(self.directory, os.O_RDONLY | os.O_DIRECTORY)
            try: os.fsync(fd)
            finally: os.close(fd)
        while True:
            try:
                row = docker('GET', '/containers/' + self.candidate + '/json')
                state = row.get('State', {})
                need(row.get('Id') == self.candidate and row.get('Image') == self.plan['imageId'] and
                     row.get('Config', {}).get('Labels', {}).get('avtocena.china.nonce') == self.plan['nonce'] and
                     type(state.get('Running')) is bool and type(state.get('OOMKilled')) is bool and
                     type(state.get('ExitCode')) is int and type(row.get('RestartCount')) is int and
                     state.get('Status') in {'created', 'restarting', 'running', 'removing', 'paused', 'exited', 'dead'},
                     'candidate_changed')
                candidate = {'running': state['Running'], 'status': state['Status'], 'exitCode': state['ExitCode'],
                             'oomKilled': state['OOMKilled'], 'restartCount': row['RestartCount']}
            except Exception:
                finish('inspect_unavailable')
                raise ReleaseError('china_host_candidate_inspection') from None
            if candidate['oomKilled']:
                finish('oom')
                raise ReleaseError('china_host_candidate_oom')
            if not candidate['running']:
                finish('exited')
                raise ReleaseError('china_host_candidate_exited')
            if candidate['restartCount'] != 0:
                finish('restarted')
                raise ReleaseError('china_host_candidate_restarted')
            attempts += 1
            ready = False
            try:
                health(self.port, self.plan['runtimeSha'])
                ready = True
            except ConnectionRefusedError:
                category = 'connection_refused'
            except (TimeoutError, socket.timeout):
                category = 'timeout'
            except json.JSONDecodeError:
                category = 'invalid_json'
            except ReleaseError as error:
                category = {'china_host_health_identity': 'identity_mismatch', 'china_host_http_response': 'http_response'}.get(str(error), 'unavailable')
            except OSError:
                category = 'connection_error'
            except Exception:
                category = 'unavailable'
            if ready:
                category = 'ok'
                finish('ready')
                return
            if time.monotonic() >= deadline:
                finish('timeout')
                raise ReleaseError('china_host_candidate_startup') from None
            time.sleep(max(0, min(1, deadline - time.monotonic())))

    def verify_candidate(self):
        self.guard()
        if europe_observed_timing(self.plan) or japan_combined_identity(self.plan):
            assert_europe_preserved_targets(self.plan)
        if georgia_observed_timing(self.plan):
            assert_georgia_preserved_targets(self.plan)
        if green_observed_timing(self.plan):
            assert_green_preserved_targets(self.plan)
        if korea_observed_timing(self.plan):
            need(read_korea_local_target() == self.plan['koreaTarget'], 'korea_target_changed')
        if uae_observed_timing(self.plan):
            need(read_uae_local_target() == self.plan['uaeTarget'], 'uae_target_changed')
            need(read_korea_local_target() == self.plan['preservedKoreaTarget'], 'uae_korea_target_changed')
        row = docker('GET', '/containers/' + self.candidate + '/json')
        need(row['Id'] == self.candidate and row['Image'] == self.plan['imageId'] and row['State']['Running'] and
             row['RestartCount'] == 0 and row['Config']['Env'] == self.spec['Env'] and row['Config']['Cmd'] == self.spec['Cmd'] and
             row['Config']['Entrypoint'] == self.spec['Entrypoint'] and row['HostConfig']['Binds'] == self.spec['HostConfig']['Binds'] and
             row['HostConfig']['PortBindings'] == self.spec['HostConfig']['PortBindings'] and not row['HostConfig']['Privileged'] and
             row['HostConfig']['RestartPolicy']['Name'] == self.restart, 'candidate_changed')
        health(self.port, self.plan['runtimeSha'])
        return row

    def functional(self):
        def checked_http(operation, code):
            try:
                return operation()
            except ReleaseError as error:
                # Only the exact Georgia profile adds a fixed local stage. The
                # response status/size gate and every other failure stay intact.
                if georgia_observed_timing(self.plan) and str(error) == 'china_host_http_response':
                    raise ReleaseError(code) from None
                raise

        checked_http(self.verify_candidate, 'china_host_georgia_functional_candidate_http_response')
        oracle = json.loads((self.directory / 'acceptance.json').read_bytes())
        need(oracle.get('version') == 1 and oracle.get('runtimeSha') == self.plan['runtimeSha'] and
             oracle.get('generationManifestSha256') == self.plan['generationManifestSha256'], 'oracle_identity')
        checked = []
        for case in oracle['cases']:
            need(case['path'].startswith('/api/catalog/search?') and 'market=china' in case['path'], 'oracle_route')
            started = time.monotonic()
            value = checked_http(lambda: response_json(self.port, case['path']),
                                 'china_host_georgia_functional_china_oracle_http_response')
            need(value.get('ok') is not False and not any(value.get(key) for key in ('partial', 'stale', 'interrupted', 'countIncomplete')),
                 'incomplete_search')
            need(value.get('total') == case['total'] and [row['id'] for row in value.get('items', [])] == case['ids'], 'search_oracle')
            need([row.get('totalRub') for row in value['items']] == case['totalRub'], 'price_oracle')
            checked.append({'name': case['name'], 'total': case['total'], 'items': len(case['ids']),
                            'seconds': round(time.monotonic() - started, 4)})
        need(len(checked) >= 8, 'oracle_coverage')
        korea_check=None
        if korea_observed_timing(self.plan):
            target=self.plan['koreaTarget']
            value=response_json(self.port,'/api/catalog/search?'+urlencode({'market':'korea','city':'Новокузнецк','page':'1','pageSize':'24'}),korea_target=target)
            need(value.get('ok') is True and value.get('generationId') == target['generationId']
                 and value.get('preparedKorea',{}).get('generationId') == target['generationId']
                 and value.get('preparedKorea',{}).get('manifestSha256') == target['manifestSha256']
                 and type(value.get('total')) is int and value['total'] > 0 and isinstance(value.get('items'),list)
                 and 0 < len(value['items']) <= 24 and not any(value.get(key) for key in ('partial','stale','interrupted','countIncomplete')), 'korea_candidate_search')
            for row in value['items']:
                need(row.get('market') == 'korea' and row.get('paidEncar') is True and type(row.get('year')) is int
                     and row['year'] >= 2015 and row.get('preparedKoreaSelection',{}).get('generationId') == target['generationId']
                     and row.get('preparedKoreaSelection',{}).get('city') == 'Новокузнецк', 'korea_candidate_admission')
            row=value['items'][0]
            lot=read_korea_candidate_identity(target,row.get('id'))
            need('sourceOfferId' not in row or row['sourceOfferId'] == lot, 'korea_candidate_identity')
            for kind in ('history','inspection'):
                report=response_json(self.port,'/api/catalog/korea-report?'+urlencode({'id':row['id'],'lot':lot,'kind':kind,
                                     'preparedCut':target['generationId']}),korea_target=target)
                need(report.get('version') == 3 and report.get('provider') == 'auto_api_encar' and report.get('offerId') == row['id']
                     and report.get('lot') == lot and report.get('kind') == kind, 'korea_candidate_report')
            need(read_korea_local_target() == target, 'korea_target_changed')
            korea_check={'generationId':target['generationId'],'manifestSha256':target['manifestSha256'],
                         'catalogPassed':True,'historyPassed':True,'inspectionPassed':True}
        europe_check=None
        if europe_observed_timing(self.plan):
            target=self.plan['europeTarget'];manifest=read_europe_generation_manifest(target)
            value=response_json(self.port,'/api/catalog/search?'+urlencode({'market':'europe','city':'Новокузнецк',
                                'page':'1','pageSize':'24','preparedCut':target['generationId']}),europe_target=target)
            need(value.get('ok') is True and value.get('generationId') == target['generationId']
                 and value.get('preparedEurope',{}).get('generationId') == target['generationId']
                 and value.get('preparedEurope',{}).get('manifestSha256') == target['manifestSha256']
                 and type(value.get('total')) is int and value['total'] == manifest['rows'] and isinstance(value.get('items'),list)
                 and len(value['items']) == min(24,manifest['rows']) and not any(value.get(key) for key in ('partial','stale','interrupted','countIncomplete')), 'europe_candidate_search')
            ids=set()
            for row in value['items']:
                need(isinstance(row,dict) and row.get('market') == 'europe' and row.get('paidMobilede') is True
                     and isinstance(row.get('id'),str) and re.fullmatch(r'[a-f0-9]{24}',row['id']) and row['id'] not in ids
                     and row.get('preparedEuropeSelection',{}).get('generationId') == target['generationId']
                     and row.get('preparedEuropeSelection',{}).get('city') == 'Новокузнецк', 'europe_candidate_admission')
                ids.add(row['id'])
            assert_europe_preserved_targets(self.plan)
            europe_check={'generationId':target['generationId'],'manifestSha256':target['manifestSha256'],
                       'rows':manifest['rows'],'sourceRows':manifest['sourceRows'],
                       'catalogPassed':True,'identityPassed':True,'retainedKoreaPointerPassed':True,'retainedUaePointerPassed':True,
                       'retainedGreenPointerPassed':True,'retainedGeorgiaPointerPassed':True,**checked_europe_preserved_targets(self.plan)}
        uae_check=None
        if uae_observed_timing(self.plan):
            target=self.plan['uaeTarget']
            value=response_json(self.port,'/api/catalog/search?'+urlencode({'market':'uae','city':'Новокузнецк',
                                'page':'1','pageSize':'24','preparedCut':target['generationId']}),uae_target=target)
            need(value.get('ok') is True and value.get('generationId') == target['generationId']
                 and value.get('preparedUae',{}).get('generationId') == target['generationId']
                 and value.get('preparedUae',{}).get('manifestSha256') == target['manifestSha256']
                 and type(value.get('total')) is int and value['total'] > 0 and isinstance(value.get('items'),list)
                 and 0 < len(value['items']) <= 24 and not any(value.get(key) for key in ('partial','stale','interrupted','countIncomplete')), 'uae_candidate_search')
            ids=set()
            for row in value['items']:
                need(isinstance(row,dict) and row.get('market') == 'uae' and row.get('paidDubicars') is True
                     and isinstance(row.get('id'),str) and re.fullmatch(r'[a-f0-9]{24}',row['id']) and row['id'] not in ids
                     and row.get('preparedUaeSelection',{}).get('generationId') == target['generationId']
                     and row.get('preparedUaeSelection',{}).get('city') == 'Новокузнецк', 'uae_candidate_admission')
                ids.add(row['id'])
            need(read_uae_local_target() == target, 'uae_target_changed')
            need(read_korea_local_target() == self.plan['preservedKoreaTarget'], 'uae_korea_target_changed')
            uae_check={'generationId':target['generationId'],'manifestSha256':target['manifestSha256'],
                       'catalogPassed':True,'identityPassed':True,'retainedKoreaPointerPassed':True,
                       'preservedKoreaTarget':self.plan['preservedKoreaTarget']}
        georgia_check=None
        if georgia_observed_timing(self.plan):
            target=self.plan['georgiaTarget'];manifest=read_georgia_generation_manifest(target)
            value=checked_http(lambda: response_json(self.port,'/api/catalog/georgia?'+urlencode({'market':'georgia','city':'Красноярск','page':'1','pageSize':'1',
                                'preparedCut':target['generationId']}),georgia_target=target),
                               'china_host_georgia_functional_catalog_http_response')
            need(value.get('ok') is True and value.get('generationId') == target['generationId']
                 and value.get('preparedGeorgia',{}).get('generationId') == target['generationId']
                 and value.get('preparedGeorgia',{}).get('manifestSha256') == target['manifestSha256']
                 and type(value.get('total')) is int and value['total'] == manifest['rows']
                 and isinstance(value.get('items'),list) and len(value['items']) == min(1,manifest['rows'])
                 and not any(value.get(key) for key in ('partial','stale','interrupted','countIncomplete')), 'georgia_candidate_search')
            for row in value['items']:checked_georgia_public_row(row,target)
            assert_georgia_preserved_targets(self.plan)
            georgia_check={**target,'rows':manifest['rows'],'sourceRows':manifest['sourceRows'],'emptyComplete':manifest['rows'] == 0,
                         'catalogPassed':True,'identityPassed':True,'retainedKoreaPointerPassed':True,'retainedUaePointerPassed':True,'retainedGreenPointerPassed':True,
                         'preservedKoreaTarget':self.plan['preservedKoreaTarget'],'preservedUaeTarget':self.plan['preservedUaeTarget'],'preservedGreenTarget':self.plan['preservedGreenTarget']}
        green_check=None
        if green_observed_timing(self.plan):
            target=self.plan['greenTarget'];manifest=read_green_generation_manifest(target)
            value=response_json(self.port,'/api/catalog/green?'+urlencode({'city':'Красноярск','page':'1','pageSize':'1',
                                'preparedCut':target['generationId']}),green_target=target)
            need(value.get('ok') is True and value.get('generationId') == target['generationId']
                 and value.get('preparedGreen',{}).get('generationId') == target['generationId']
                 and value.get('preparedGreen',{}).get('manifestSha256') == target['manifestSha256']
                 and type(value.get('total')) is int and value['total'] == manifest['rows']
                 and isinstance(value.get('items'),list) and len(value['items']) == min(1,manifest['rows'])
                 and not any(value.get(key) for key in ('partial','stale','interrupted','countIncomplete')), 'green_candidate_search')
            for row in value['items']:
                need(isinstance(row,dict) and row.get('market') == 'japan' and row.get('sourceId') == 'akebono_green_japan_open'
                     and row.get('offerType') == 'fixed' and isinstance(row.get('id'),str) and re.fullmatch(r'green-[0-9]+',row['id'])
                     and isinstance(row.get('sourceOfferId'),str) and row['id'] == 'green-'+row['sourceOfferId']
                     and (row.get('year') is None or type(row.get('year')) is int and row['year'] > 0)
                     and row.get('preparedGreenSelection',{}).get('generationId') == target['generationId']
                     and row.get('preparedGreenSelection',{}).get('city') == 'Красноярск', 'green_candidate_admission')
            assert_green_preserved_targets(self.plan)
            green_check={**target,'rows':manifest['rows'],'sourceRows':manifest['sourceRows'],'emptyComplete':manifest['rows'] == 0,
                         'catalogPassed':True,'identityPassed':True,'retainedKoreaPointerPassed':True,'retainedUaePointerPassed':True,
                         'preservedKoreaTarget':self.plan['preservedKoreaTarget'],'preservedUaeTarget':self.plan['preservedUaeTarget']}
        japan_preserved=None
        if japan_combined_identity(self.plan):
            # The Japan-only release preserves the already accepted neighbours.
            # Verify immutable targets and candidate mounts without new business
            # requests or a neighbouring market refresh.
            assert_europe_preserved_targets(self.plan)
            japan_preserved={'europeTarget':self.plan['europeTarget'],**checked_europe_preserved_targets(self.plan),
                'retainedEuropePointerPassed':True,'retainedKoreaPointerPassed':True,'retainedUaePointerPassed':True,
                'retainedGreenPointerPassed':True,'retainedGeorgiaPointerPassed':True}
        self.functional_passed = True
        return {'functionalPassed': True, 'cases': checked, **({'japanPreserved':japan_preserved} if japan_preserved is not None else {}), **({'korea':korea_check} if korea_check is not None else {}),
                **({'uae':uae_check} if uae_check is not None else {}), **({'europe':europe_check} if europe_check is not None else {}), **({'green':green_check} if green_check is not None else {}), **({'georgia':georgia_check} if georgia_check is not None else {})}

    def japan_candidate(self, params):
        need(japan_candidate_policy(self.plan) and self.functional_passed and not self.switched and not self.accepted
             and isinstance(params,dict) and set(params) == {'step'}, 'japan_candidate_phase')
        step = params['step']
        need(step in ('start_combined','read_combined','list_combined','start_base','read_base','list_base','seal'), 'japan_candidate_step')
        if self.japan_candidate_state is None:
            need(step == 'start_combined', 'japan_candidate_order')
            self.japan_candidate_state = {'started':time.monotonic(), 'startedAt':japan_candidate_time(),
                'next':'start_combined', 'candidateSha256':None, 'base':{}, 'combined':{}}
        state = self.japan_candidate_state
        need(state['next'] == step and self.japan_candidate_proof is None, 'japan_candidate_order')
        remaining = state['started'] + JAPAN_CANDIDATE_WARMUP_SECONDS - time.monotonic()
        need(remaining > 0 and signal.getitimer(signal.ITIMER_REAL) == (0.0,0.0), 'japan_candidate_deadline')
        previous_handler = signal.getsignal(signal.SIGALRM)
        signal.signal(signal.SIGALRM, lambda *_: (_ for _ in ()).throw(ReleaseError('china_host_japan_candidate_call_deadline')))
        signal.setitimer(signal.ITIMER_REAL,min(JAPAN_CANDIDATE_CALL_SECONDS,remaining))
        try:
            row = self.verify_candidate()
            candidate_sha = canonical_sha(protected_identity(row))
            if state['candidateSha256'] is None:
                state['candidateSha256'] = candidate_sha
            need(candidate_sha == state['candidateSha256'], 'japan_candidate_changed')
            if 'procSeal' not in state:
                state['procSeal'] = japan_candidate_optional(lambda:jpc_bind({
                    'containerId':row['Id'], 'imageId':row['Image'], 'runtimeSha':self.plan['runtimeSha'],
                    'nonce':self.plan['nonce'], 'initPid':row['State']['Pid'], 'port':self.port}, self.spec['HostConfig']['Binds']))
                japan_candidate_sample(state,'before',force=True)
            else:
                japan_candidate_sample(state,'pending')
            binding = {'version':1, 'kind':'japan-candidate-step-v1', 'policy':JAPAN_CANDIDATE_WARMUP_POLICY,
                'runtimeSha':self.plan['runtimeSha'], 'controllerSha':self.plan['controllerSha'], 'imageId':self.plan['imageId'],
                'nonceSha256':sha(self.plan['nonce'].encode()), 'candidateSha256':candidate_sha}
            lane = 'base' if step.endswith('_base') else 'combined'
            if step.startswith('start_'):
                raw, transport = japan_candidate_http(self.port,japan_candidate_route(lane,'ssr'),'ssr')
                japan_candidate_ssr(raw)
                state[lane] = {'queryHash':japan_candidate_query_hash(lane), 'ssr':transport}
                result = transport; outcome = 'started'; state['next'] = 'read_' + lane
            elif step.startswith('read_'):
                raw, transport = japan_candidate_http(self.port,japan_candidate_route(lane,'count'),'count')
                try:
                    value = json.loads(raw)
                except (ValueError,UnicodeError):
                    raise ReleaseError('china_host_japan_candidate_json') from None
                count = japan_candidate_count(value,transport,lane,japan_candidate_time())
                result = {'requestedQueryHash':japan_candidate_query_hash(lane), 'count':count}
                outcome = 'pending' if count is None else 'ready'
                if count is not None:
                    state[lane]['count'] = count; state['next'] = 'list_' + lane
            elif step.startswith('list_'):
                # Exactly one ordinary LIST per lane. Missing navigation is a
                # functional failure, never guessed to mean asynchronous work.
                raw, transport = japan_candidate_http(self.port,japan_candidate_route(lane,'list'),'list')
                try:
                    value = json.loads(raw)
                except (ValueError,UnicodeError):
                    raise ReleaseError('china_host_japan_candidate_json') from None
                result = japan_candidate_list(value,lane,state[lane]['count'],japan_candidate_time())
                state[lane]['list'] = result; outcome = 'ready'
                state['next'] = 'start_base' if lane == 'combined' else 'seal'
            else:
                japan_candidate_current_counts(self,state)
                checked_at = japan_candidate_time()
                result = {**binding, 'kind':'japan-candidate-warmup-v1', 'startedAt':state['startedAt'],
                    'checkedAt':checked_at, 'elapsedMs':round((time.monotonic()-state['started'])*1000),
                    'passed':True, 'base':state['base'], 'combined':state['combined'],
                    'ingressSwitched':False, 'postSwitchAcceptanceRequired':True}
                need(japan_candidate_proof_fresh(result,self.plan,candidate_sha,checked_at), 'japan_candidate_seal')
                outcome = 'sealed'
            # The response is not evidence until the exact candidate and
            # retained runtime pass again after the ordinary HTTP operation.
            need(canonical_sha(protected_identity(self.verify_candidate())) == candidate_sha, 'japan_candidate_changed')
            need(time.monotonic() <= state['started'] + JAPAN_CANDIDATE_WARMUP_SECONDS, 'japan_candidate_deadline')
            if step == 'seal':
                self.japan_candidate_proof = copy.deepcopy(result)
                new_file(self.directory / 'JAPAN_CANDIDATE_WARMUP.json',json_bytes(result))
                state['next'] = 'done'
            return {**binding, 'step':step, 'state':outcome, 'checkedAt':japan_candidate_time(),
                'elapsedMs':round((time.monotonic()-state['started'])*1000), 'result':result}
        except BaseException as error:
            # Preserve only the bounded sanitized observations while the
            # candidate still exists. This runs before the outer cleanup;
            # diagnostic failure never replaces the original gate error.
            try:
                japan_candidate_sample(state,'failed',force=True)
                self.japan_candidate_failure = japan_candidate_failure(state,self.plan,step,error)
            except Exception:
                self.japan_candidate_failure = None
            raise
        finally:
            signal.setitimer(signal.ITIMER_REAL,0)
            signal.signal(signal.SIGALRM,previous_handler)

    def save_home_timing(self, since):
        self.home_phase_timing = None
        env = getattr(self, 'spec', {}).get('Env', [])
        if 'CATALOG_HOME_PHASE_TIMING=1' not in env or 'CATALOG_HOME_PHASE_TIMING_MAX_UPTIME_SECONDS=1800' not in env:
            return
        try:
            value = capture_home_timing(self.candidate, since, self.plan)
            if value is not None:
                new_file(self.directory / 'HOME_PHASE_TIMING.json', json_bytes(value))
                self.home_phase_timing = value
        except ReleaseError:
            # Cancellation still enters the existing rollback path.
            raise
        except Exception:
            # Optional diagnostics cannot replace a gate failure or make a
            # failed gate successful. Raw Docker/error text is never emitted.
            pass

    def speed(self):
        self.verify_candidate()
        if japan_observed_timing(self.plan) or korea_observed_timing(self.plan) or uae_observed_timing(self.plan) or green_observed_timing(self.plan) or georgia_observed_timing(self.plan) or europe_observed_timing(self.plan):
            # Owner-authorized Japan policy: measure actual health, without
            # replaying unrelated home/China latency benchmarks. Readiness and
            # the immutable retained-data oracle remain functional gates.
            need(self.functional_passed, 'timing_before_functional')
            started = time.monotonic()
            health(self.port, self.plan['runtimeSha'])
            report = {'version': 1, 'kind': 'europe-server-timing-observation-v1' if europe_observed_timing(self.plan) else 'georgia-server-timing-observation-v1' if georgia_observed_timing(self.plan) else 'green-server-timing-observation-v1' if green_observed_timing(self.plan) else 'uae-server-timing-observation-v1' if uae_observed_timing(self.plan) else 'korea-server-timing-observation-v1' if korea_observed_timing(self.plan) else 'japan-server-timing-observation-v1',
                      'release': self.plan['runtimeSha'], 'nonce': self.plan['nonce'],
                      'timingPolicy': EUROPE_LOCAL_TIMING_POLICY if europe_observed_timing(self.plan) else GEORGIA_LOCAL_TIMING_POLICY if georgia_observed_timing(self.plan) else GREEN_LOCAL_TIMING_POLICY if green_observed_timing(self.plan) else UAE_LOCAL_TIMING_POLICY if uae_observed_timing(self.plan) else KOREA_LOCAL_TIMING_POLICY if korea_observed_timing(self.plan) else JAPAN_OBSERVED_TIMING_POLICY, 'speedGateRequired': False,
                      'speedPassed': None, 'timingObserved': True, 'broadServerBenchmarkExecuted': False,
                      'healthSeconds': round(time.monotonic() - started, 4),
                      'baselineSha256': '32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59'}
            new_file(self.directory / 'SERVER_TIMING.json', json_bytes(report))
            self.timing_observed = True
            return report
        # Reuse the unchanged accepted baseline and its complete warm/expired
        # response checks, scoped to China and shared integrity routes.
        env = {'PATH': '/usr/bin:/bin', 'AVTOCENA_RELEASE_MARKETS': 'china', 'AVTOCENA_SPEED_BASELINE_MODE': 'enforce',
               'AVTOCENA_SPEED_BASELINE': str(self.directory / 'accepted-speed-baseline.json')}
        since = int(time.time())
        try:
            process = subprocess.run(['/usr/bin/python3', '-I', '-B', str(self.directory / 'regcloud-performance-gate.py'),
                                      'http://127.0.0.1:' + str(self.port), self.plan['runtimeSha']],
                                     stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env, timeout=1500)
        finally:
            self.save_home_timing(since)
        rows = []
        for line in process.stdout.splitlines():
            try:
                value = json.loads(line)
                if isinstance(value, dict):
                    rows.append(value)
            except ValueError:
                pass
        new_file(self.directory / 'server-speed-result.json', json_bytes({'exitCode': process.returncode, 'samples': rows}))
        need(process.returncode == 0, 'server_speed_failed')
        self.verify_candidate()
        self.speed_passed = True
        return {'speedPassed': True, 'samples': rows,
                **({'homePhaseTiming': self.home_phase_timing} if self.home_phase_timing is not None else {})}

    def replace_config(self, expected, wanted):
        regular(CONFIG, 1024 * 1024)
        need(CONFIG.read_bytes() == expected, 'ingress_compare_failed')
        old_stat = CONFIG.stat()
        temporary = CONFIG.with_name(CONFIG.name + '.china-' + self.plan['nonce'])
        new_file(temporary, wanted, stat.S_IMODE(old_stat.st_mode))
        need(CONFIG.read_bytes() == expected, 'ingress_compare_failed')
        os.replace(temporary, CONFIG)
        command(['/usr/sbin/nginx', '-t'])
        command(['/usr/bin/systemctl', 'reload', 'nginx'])

    def switch(self, params=None):
        if japan_combined_identity(self.plan):
            need(japan_candidate_policy(self.plan) and isinstance(params,dict)
                 and set(params) == {'japanCandidateWarmupSha256'}, 'japan_candidate_switch_binding')
            candidate_sha = canonical_sha(protected_identity(self.verify_candidate()))
            need(japan_candidate_proof_fresh(self.japan_candidate_proof,self.plan,candidate_sha,japan_candidate_time())
                 and params['japanCandidateWarmupSha256'] == canonical_sha(self.japan_candidate_proof), 'japan_candidate_switch_proof')
            regular(self.directory / 'JAPAN_CANDIDATE_WARMUP.json',32*1024)
            need((self.directory / 'JAPAN_CANDIDATE_WARMUP.json').read_bytes() == json_bytes(self.japan_candidate_proof),
                 'japan_candidate_switch_file')
            try:
                japan_candidate_current_counts(self,self.japan_candidate_proof)
            except BaseException as error:
                try:
                    japan_candidate_sample(self.japan_candidate_state,'failed',force=True)
                    self.japan_candidate_failure = japan_candidate_failure(self.japan_candidate_state,self.plan,'switch',error)
                except Exception:
                    self.japan_candidate_failure = None
                raise
            self.japan_candidate_switch_sha = params['japanCandidateWarmupSha256']
        else:
            need(params in (None,{}), 'switch_params')
        if japan_observed_timing(self.plan) or korea_observed_timing(self.plan) or uae_observed_timing(self.plan) or green_observed_timing(self.plan) or georgia_observed_timing(self.plan) or europe_observed_timing(self.plan):
            need(self.functional_passed and self.timing_observed and not self.switched and not self.accepted, 'switch_before_checks')
        else:
            need(self.functional_passed and self.speed_passed and not self.switched and not self.accepted, 'switch_before_checks')
        self.verify_candidate()
        needle = b'proxy_pass http://127.0.0.1:' + str(self.old_port).encode() + b';'
        need(self.original.count(needle) == 1, 'ingress_replace_scope')
        self.proposed = self.original.replace(needle, b'proxy_pass http://127.0.0.1:' + str(self.port).encode() + b';')
        # Mark before the mutation so a failed validation/reload still restores.
        self.switched = True
        self.verdict_deadline = time.monotonic() + 900
        self.replace_config(self.original, self.proposed)
        self.verify_candidate()
        return {'switched': True, 'nonce': self.plan['nonce'], 'release': self.plan['runtimeSha']}

    def accept(self, verdict):
        if japan_candidate_policy(self.plan):
            need(self.japan_candidate_switch_sha is not None and self.japan_candidate_proof is not None
                 and self.japan_candidate_switch_sha == canonical_sha(self.japan_candidate_proof), 'japan_candidate_accept_binding')
        if japan_observed_timing(self.plan) or korea_observed_timing(self.plan) or uae_observed_timing(self.plan) or green_observed_timing(self.plan) or georgia_observed_timing(self.plan) or europe_observed_timing(self.plan):
            need(self.switched and self.functional_passed and self.timing_observed and not self.accepted, 'accept_before_switch')
        else:
            need(self.switched and self.functional_passed and self.speed_passed and not self.accepted, 'accept_before_switch')
        need(self.verdict_deadline is not None and time.monotonic() <= self.verdict_deadline, 'browser_deadline')
        self.verify_candidate()
        need(verdict.get('release') == self.plan['runtimeSha'] and verdict.get('nonce') == self.plan['nonce'] and
             verdict.get('countAcceptance') == self.plan.get('countAcceptance') and
             ('countAcceptance' in verdict) == ('countAcceptance' in self.plan) and
             verdict.get('passed') is True and verdict.get('functionalPassed') is True and
             (europe_timing_fields(verdict) if europe_observed_timing(self.plan) else georgia_timing_fields(verdict) if georgia_observed_timing(self.plan) else green_timing_fields(verdict) if green_observed_timing(self.plan) else uae_timing_fields(verdict) if uae_observed_timing(self.plan) else korea_timing_fields(verdict) if korea_observed_timing(self.plan) else observed_timing_fields(verdict) if japan_observed_timing(self.plan) else verdict.get('speedPassed') is True) and
             all(re.fullmatch(r'[a-f0-9]{64}', verdict.get(key, '')) for key in
                 ('reportSha256', 'speedReportSha256', 'detailsReportSha256')), 'browser_verdict')
        reports = []
        for name, field in [('BROWSER_SPEED.json', 'speedReportSha256'), ('BROWSER_DETAILS.json', 'detailsReportSha256')]:
            regular(self.directory / name, browser_report_limit(self.plan, name))
            raw = (self.directory / name).read_bytes()
            need(sha(raw) == verdict[field], 'browser_evidence_hash')
            reports.append(raw)
        need(sha(b''.join(reports)) == verdict['reportSha256'], 'browser_evidence_hash')
        docker('POST', '/containers/' + self.candidate + '/update', {'RestartPolicy': {'Name': 'unless-stopped', 'MaximumRetryCount': 0}})
        self.restart = 'unless-stopped'
        self.verify_candidate()
        generation_bytes = (self.generation / 'GENERATION.json').read_bytes()
        need(sha(generation_bytes) == self.plan['generationManifestSha256'], 'accepted_generation_changed')
        generation = json.loads(generation_bytes)
        accepted_at = datetime.datetime.now(datetime.timezone.utc).isoformat().replace('+00:00', 'Z')
        proof = {'version': 1, 'kind': 'china-host-acceptance-v1', 'release': self.plan['runtimeSha'],
                 'generationId': self.plan['generationId'], 'generationManifestSha256': self.plan['generationManifestSha256'],
                 'privateGenerationReceiptSha256': self.plan['privateGenerationReceiptSha256'],
                 'sourceDescriptorSha256': self.plan['sourceDescriptorSha256'], 'imageId': self.plan['imageId'],
                 'pricingRuntimeSha': generation['runtimeSha'], 'sourceCursor': generation['source']['cursor'], 'sourceObservedAt': generation['source']['sourceObservedAt'],
                 'nonce': self.plan['nonce'], 'browser': verdict, 'acceptedAt': accepted_at, 'retainedContainerId': self.retained['Id']}
        if code_update(self.plan):
            proof.update(transition='code-update', previousAcceptedETag=self.plan['previousAcceptedETag'],
                         previousAcceptedStateSha256=self.plan['previousAcceptedStateSha256'],
                         retainedRuntimeSha=retained_runtime(self.plan), retainedImageId=self.retained['Image'])
        if korea_observed_timing(self.plan):
            proof.update(acceptancePolicy=KOREA_LOCAL_TIMING_POLICY,codeScope=KOREA_LOCAL_CODE_SCOPE,koreaTarget=self.plan['koreaTarget'])
        if europe_observed_timing(self.plan):
            proof.update(acceptancePolicy=EUROPE_LOCAL_TIMING_POLICY,codeScope=EUROPE_LOCAL_CODE_SCOPE,
                         europeTarget=self.plan['europeTarget'],**checked_europe_preserved_targets(self.plan))
        if uae_observed_timing(self.plan):
            proof.update(acceptancePolicy=UAE_LOCAL_TIMING_POLICY,codeScope=UAE_LOCAL_CODE_SCOPE,
                         uaeTarget=self.plan['uaeTarget'],preservedKoreaTarget=self.plan['preservedKoreaTarget'])
        if georgia_observed_timing(self.plan):
            knowledge=verify_georgia_bundled_knowledge(self.retained)
            need(knowledge == self.plan['georgiaBundledKnowledge'] == self.georgia_bundled_knowledge,
                 'georgia_knowledge_preflight_changed')
            georgia_manifest=checked_georgia_knowledge_binding(self.plan['georgiaTarget'],knowledge)
            proof.update(acceptancePolicy=GEORGIA_LOCAL_TIMING_POLICY,codeScope=GEORGIA_LOCAL_CODE_SCOPE,
                         georgiaTarget=self.plan['georgiaTarget'],preservedKoreaTarget=self.plan['preservedKoreaTarget'],
                         preservedUaeTarget=self.plan['preservedUaeTarget'],preservedGreenTarget=self.plan['preservedGreenTarget'],
                         georgiaRows=georgia_manifest['rows'],
                         georgiaBundledKnowledge=knowledge)
        if green_observed_timing(self.plan):
            knowledge=verify_green_bundled_knowledge(self.retained)
            need(knowledge == self.plan['greenBundledKnowledge'] == self.green_bundled_knowledge,
                 'green_knowledge_preflight_changed')
            green_manifest=checked_green_knowledge_binding(self.plan['greenTarget'],knowledge)
            proof.update(acceptancePolicy=GREEN_LOCAL_TIMING_POLICY,codeScope=GREEN_LOCAL_CODE_SCOPE,
                         greenTarget=self.plan['greenTarget'],preservedKoreaTarget=self.plan['preservedKoreaTarget'],
                         preservedUaeTarget=self.plan['preservedUaeTarget'],
                         greenRows=green_manifest['rows'],
                         greenBundledKnowledge=knowledge)
        if japan_observed_timing(self.plan):
            proof.update(acceptancePolicy=JAPAN_OBSERVED_TIMING_POLICY, codeScope=JAPAN_STABILITY_CODE_SCOPE)
            if japan_combined_identity(self.plan):
                proof.update(europeTarget=self.plan['europeTarget'],**checked_europe_preserved_targets(self.plan))
                if japan_candidate_policy(self.plan):
                    proof.update(japanCandidateWarmupPolicy=JAPAN_CANDIDATE_WARMUP_POLICY,
                                 japanCandidateWarmupSha256=self.japan_candidate_switch_sha)
        if self.plan.get('countAcceptance') in (JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY, JAPAN_SOURCE_COUNT_POLICY):
            proof.update(countAcceptance=self.plan['countAcceptance'])
        encoded = json_bytes(proof)
        # The durable receipt is the commit point, including when SSH closes
        # immediately after the atomic rename. No partial terminal receipt is
        # visible, and deferred cancellation runs only after accepted is set.
        self.acceptance_receipt_sha = sha(encoded)
        pending = self.directory / 'ACCEPTED.pending'
        terminal = self.directory / 'ACCEPTED.json'
        previous_mask = signal.pthread_sigmask(signal.SIG_BLOCK, {signal.SIGTERM, signal.SIGHUP, signal.SIGALRM})
        try:
            need(not terminal.exists() and not (self.directory / 'ROLLED_BACK.json').exists(), 'acceptance_terminal_exists')
            new_file(pending, encoded)
            os.replace(pending, terminal)
            self.accepted = True
            directory_fd = os.open(self.directory, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
        finally:
            signal.pthread_sigmask(signal.SIG_SETMASK, previous_mask)
        return {'accepted': True, 'release': self.plan['runtimeSha'], 'pricingRuntimeSha': self.plan['pricingRuntimeSha'], 'generationId': self.plan['generationId'],
                'generationManifestSha256': self.plan['generationManifestSha256'], 'sourceDescriptorSha256': self.plan['sourceDescriptorSha256'],
                'privateGenerationReceiptSha256': self.plan['privateGenerationReceiptSha256'], 'imageId': self.plan['imageId'],
                'hostReceiptSha256': sha(encoded), 'hostReceiptBase64': base64.b64encode(encoded).decode(),
                'acceptedAt': accepted_at, 'nonce': self.plan['nonce'],
                'browserReportSha256': verdict['reportSha256'],
                'encyclopediaWrites': 0, 'otherMarketWrites': 0, 'retainedRuntime': retained_runtime(self.plan)}

    def browser_evidence(self, params):
        need(self.switched and not self.accepted and self.verdict_deadline is not None and
             time.monotonic() <= self.verdict_deadline, 'browser_evidence_phase')
        self.verify_candidate()
        speed_raw, speed = decode_report(params.get('speedBase64'))
        details_raw, details = decode_report(params.get('detailsBase64'), browser_report_limit(self.plan, 'BROWSER_DETAILS.json'))
        korea = korea_observed_timing(self.plan)
        uae = uae_observed_timing(self.plan)
        europe = europe_observed_timing(self.plan)
        georgia = georgia_observed_timing(self.plan)
        green = green_observed_timing(self.plan)
        observed = japan_observed_timing(self.plan)
        successor = japan_combined_identity(self.plan)
        mini_related_count = japan_mini_related_count_plan(self.plan)
        social_preview = selection_social_preview_family_host_plan(self.plan)
        timing_bound = japan_drive_live_passed(speed,self.plan,file_sha(self.directory / 'acceptance.json')) if successor else europe_live_passed(speed,self.plan,file_sha(self.directory / 'acceptance.json')) if europe else georgia_live_passed(speed,self.plan,file_sha(self.directory / 'acceptance.json'),read_georgia_generation_manifest(self.plan['georgiaTarget'])['rows']) if georgia else green_live_passed(speed,self.plan,file_sha(self.directory / 'acceptance.json'),read_green_generation_manifest(self.plan['greenTarget'])['rows']) if green else uae_live_passed(speed,self.plan,file_sha(self.directory / 'acceptance.json')) if uae else korea_live_passed(speed,self.plan,file_sha(self.directory / 'acceptance.json')) if korea else (observed_timing_fields(speed) and speed.get('kind') ==
                        ('japan-mini-related-count-live-v1' if mini_related_count or social_preview else 'catalog-japan-browser-v1')
                        and speed.get('nonce') == self.plan['nonce']) if observed else \
            (speed.get('browserPassed') is True and speed.get('speedGuard', {}).get('passed') is True)
        need(speed.get('release') == self.plan['runtimeSha'] and speed.get('passed') is True and timing_bound and
             all(value.get('countAcceptance') == self.plan.get('countAcceptance') and
                 ('countAcceptance' in value) == ('countAcceptance' in self.plan) for value in (speed, details)) and
             details.get('kind') == ('europe-code-browser-details-v1' if europe else 'georgia-code-browser-details-v1' if georgia else 'green-code-browser-details-v1' if green else 'uae-code-browser-details-v1' if uae else 'korea-code-browser-details-v1' if korea else 'japan-code-browser-details-v1' if observed else 'china-browser-details-v1') and
             details.get('passed') is True and
             details.get('release') == self.plan['runtimeSha'] and details.get('nonce') == self.plan['nonce'] and
             details.get('generationManifestSha256') == self.plan['generationManifestSha256'] and
             details.get('precedingSpeedReportSha256') == sha(speed_raw), 'browser_evidence_binding')
        if georgia:
            need(georgia_timing_fields(details) and details.get('retainedChinaOraclePassed') is True
                 and details.get('unrelatedBrowserBenchmarksExecuted') is False
                 and details.get('oracleSha256') == file_sha(self.directory / 'acceptance.json')
                 and details.get('georgiaReport') == params['speedBase64']
                 and details.get('georgiaReportSha256') == sha(speed_raw)
                 and checked_georgia_target(details.get('georgiaTarget')) == self.plan['georgiaTarget']
                 and details.get('retainedKoreaPointerPassed') is True and details.get('retainedUaePointerPassed') is True and details.get('retainedGreenPointerPassed') is True
                 and checked_korea_target(details.get('preservedKoreaTarget')) == self.plan['preservedKoreaTarget']
                 and checked_uae_target(details.get('preservedUaeTarget')) == self.plan['preservedUaeTarget']
                 and checked_green_target(details.get('preservedGreenTarget')) == self.plan['preservedGreenTarget'], 'georgia_browser_binding')
            if georgia_recommendations_family_identity(self.plan):
                recommendations_raw,recommendations_report=decode_report(details.get('georgiaRecommendationsReport'),128*1024)
                need(details.get('georgiaRecommendationsRequired') is True and details.get('georgiaRecommendationsReportSha256') == sha(recommendations_raw)
                     and georgia_recommendations_live_passed(recommendations_report,self.plan,file_sha(self.directory / 'acceptance.json')), 'georgia_recommendations_browser_binding')
            if japan_shared_links_family_identity(self.plan):
                japan_raw,japan_report=decode_report(details.get('japanSharedLinksReport'),128*1024)
                need(details.get('japanSharedLinksRequired') is True and details.get('japanSharedLinksReportSha256') == sha(japan_raw)
                     and japan_shared_links_live_passed(japan_report,self.plan,file_sha(self.directory / 'acceptance.json')), 'japan_shared_links_browser_binding')
            if japan_drive_family_identity(self.plan):
                drive_raw,drive_report=decode_report(details.get('japanDriveReport'),128*1024)
                need(details.get('japanDriveRequired') is True and details.get('japanDriveReportSha256') == sha(drive_raw)
                     and japan_drive_live_passed(drive_report,self.plan,file_sha(self.directory / 'acceptance.json')), 'japan_drive_browser_binding')
            regular(self.directory / 'SERVER_TIMING.json',16*1024)
            need(details.get('serverTiming') == json.loads((self.directory / 'SERVER_TIMING.json').read_bytes()), 'georgia_server_timing_binding')
        if green:
            need(green_timing_fields(details) and details.get('retainedChinaOraclePassed') is True
                 and details.get('unrelatedBrowserBenchmarksExecuted') is False
                 and details.get('oracleSha256') == file_sha(self.directory / 'acceptance.json')
                 and details.get('greenReport') == params['speedBase64']
                 and details.get('greenReportSha256') == sha(speed_raw)
                 and checked_green_target(details.get('greenTarget')) == self.plan['greenTarget']
                 and details.get('retainedKoreaPointerPassed') is True and details.get('retainedUaePointerPassed') is True
                 and checked_korea_target(details.get('preservedKoreaTarget')) == self.plan['preservedKoreaTarget']
                 and checked_uae_target(details.get('preservedUaeTarget')) == self.plan['preservedUaeTarget'], 'green_browser_binding')
            regular(self.directory / 'SERVER_TIMING.json',16*1024)
            need(details.get('serverTiming') == json.loads((self.directory / 'SERVER_TIMING.json').read_bytes()), 'green_server_timing_binding')
        if europe:
            need(europe_timing_fields(details) and details.get('retainedChinaOraclePassed') is True
                 and details.get('unrelatedBrowserBenchmarksExecuted') is False
                 and details.get('oracleSha256') == file_sha(self.directory / 'acceptance.json')
                 and details.get('europeReportBase64') == params['speedBase64']
                 and details.get('europeReportSha256') == sha(speed_raw)
                 and checked_europe_target(details.get('europeTarget')) == self.plan['europeTarget']
                 and all(details.get(key) is True for key in ('retainedKoreaPointerPassed','retainedUaePointerPassed',
                     'retainedGreenPointerPassed','retainedGeorgiaPointerPassed'))
                 and checked_europe_preserved_targets(details) == checked_europe_preserved_targets(self.plan), 'europe_browser_binding')
            regular(self.directory / 'SERVER_TIMING.json',16*1024)
            need(details.get('serverTiming') == json.loads((self.directory / 'SERVER_TIMING.json').read_bytes()), 'europe_server_timing_binding')
            if japan_drive_page_fill_europe_identity(self.plan) or europe_model_search_identity(self.plan) or europe_model_search_speed_identity(self.plan) or japan_combined_identity(self.plan) or japan_national_identity(self.plan) or japan_national_initial_identity(self.plan) or catalog_identity_identity(self.plan) or japan_drive_complete_identity(self.plan) or japan_drive_speed_identity(self.plan) or catalog_awd_identity(self.plan) or catalog_brand_model_identity(self.plan) or catalog_recovery_identity(self.plan):
                need(japan_drive_page_fill_europe_live_evidence_passed(details,self.plan,file_sha(self.directory / 'acceptance.json')),'japan_page_fill_europe_browser_binding')
        if uae:
            need(uae_timing_fields(details) and details.get('retainedChinaOraclePassed') is True
                 and details.get('unrelatedBrowserBenchmarksExecuted') is False
                 and details.get('oracleSha256') == file_sha(self.directory / 'acceptance.json')
                 and details.get('uaeReportBase64') == params['speedBase64']
                 and details.get('uaeReportSha256') == sha(speed_raw)
                 and checked_uae_target(details.get('uaeTarget')) == self.plan['uaeTarget']
                 and details.get('retainedKoreaPointerPassed') is True
                 and checked_korea_target(details.get('preservedKoreaTarget')) == self.plan['preservedKoreaTarget'], 'uae_browser_binding')
            regular(self.directory / 'SERVER_TIMING.json',16*1024)
            need(details.get('serverTiming') == json.loads((self.directory / 'SERVER_TIMING.json').read_bytes()), 'uae_server_timing_binding')
        if korea:
            need(korea_timing_fields(details) and details.get('retainedChinaOraclePassed') is True
                 and details.get('unrelatedBrowserBenchmarksExecuted') is False
                 and details.get('oracleSha256') == file_sha(self.directory / 'acceptance.json')
                 and details.get('koreaReportBase64') == params['speedBase64']
                 and details.get('koreaReportSha256') == sha(speed_raw)
                 and checked_korea_target(details.get('koreaTarget')) == self.plan['koreaTarget'], 'korea_browser_binding')
            regular(self.directory / 'SERVER_TIMING.json',16*1024)
            need(details.get('serverTiming') == json.loads((self.directory / 'SERVER_TIMING.json').read_bytes()), 'korea_server_timing_binding')
        if observed:
            need(observed_timing_fields(details) and details.get('retainedChinaOraclePassed') is True
                 and details.get('unrelatedBrowserBenchmarksExecuted') is False,
                 'japan_observed_timing_binding')
            if successor:
                need(details.get('oracleSha256') == file_sha(self.directory / 'acceptance.json')
                     and details.get('japanDriveRequired') is True
                     and details.get('japanDriveReport') == params['speedBase64']
                     and details.get('japanDriveReportSha256') == sha(speed_raw)
                     and japan_drive_live_passed(speed,self.plan,file_sha(self.directory / 'acceptance.json'))
                     and checked_europe_target(details.get('europeTarget')) == self.plan['europeTarget']
                     and checked_europe_preserved_targets(details) == checked_europe_preserved_targets(self.plan)
                     and all(details.get(key) is True for key in ('retainedEuropePointerPassed','retainedKoreaPointerPassed',
                         'retainedUaePointerPassed','retainedGreenPointerPassed','retainedGeorgiaPointerPassed')),
                     'japan_successor_browser_binding')
                shared_raw,shared=decode_report(details.get('japanSharedLinksReport'),128*1024)
                need(details.get('japanSharedLinksRequired') is True
                     and details.get('japanSharedLinksReportSha256') == sha(shared_raw)
                     and japan_shared_links_live_passed(shared,self.plan,file_sha(self.directory / 'acceptance.json')),
                     'japan_successor_shared_links_binding')
                assert_europe_preserved_targets(self.plan)
            regular(self.directory / 'SERVER_TIMING.json', 16 * 1024)
            need(details.get('serverTiming') == json.loads((self.directory / 'SERVER_TIMING.json').read_bytes()),
                 'japan_server_timing_binding')
        if not observed and code_update(self.plan) and code_scope(self.plan) in (CRM_CHINA_CODE_SCOPE, CRM_JAPAN_PHOTO_CODE_SCOPE, JAPAN_PAGINATION_CODE_SCOPE, JAPAN_STABILITY_CODE_SCOPE):
            need(isinstance(details.get('crmChinaReportBase64'), str) and
                 isinstance(details.get('crmChinaReportSha256'), str) and
                 re.fullmatch(r'[a-f0-9]{64}', details['crmChinaReportSha256']), 'crm_browser_binding')
            crm_raw, crm = decode_report(details['crmChinaReportBase64'])
            oracle_sha = next(row['sha256'] for row in self.plan['files'] if row['name'] == 'acceptance.json')
            manifest_file = self.generation / 'GENERATION.json'
            regular(manifest_file, 256 * 1024)
            manifest_raw = manifest_file.read_bytes()
            need(sha(manifest_raw) == self.plan['generationManifestSha256'], 'crm_manifest_binding')
            manifest = json.loads(manifest_raw)
            need(set(crm) == {'version', 'kind', 'codeScope', 'release', 'nonce', 'checkedAt', 'pricingRuntimeSha',
                 'generationManifestSha256', 'generationId', 'sourceObservedAt', 'rows', 'oracleSha256', 'passed',
                 'manifestHelperPassed', 'middlewareBoundaryPassed', 'unauthorizedStatus', 'unauthorizedContentTypeJson',
                 'unauthorizedBodyIsAuthRequired', 'unauthorizedSetCookieAbsent',
                 'unsignedAccessDenied', 'productionMutations', 'directSupplierRequests', 'signedInRequests'} and
                 len(crm_raw) <= 16 * 1024 and sha(crm_raw) == details['crmChinaReportSha256'] and
                 type(crm.get('version')) is int and crm['version'] == 1 and crm.get('kind') == 'china-crm-operations-proof-v1' and
                 crm.get('codeScope') == code_scope(self.plan) and crm.get('release') == self.plan['runtimeSha'] and
                 crm.get('nonce') == self.plan['nonce'] and crm.get('pricingRuntimeSha') == self.plan['pricingRuntimeSha'] and
                 crm.get('generationManifestSha256') == self.plan['generationManifestSha256'] and
                 crm.get('generationId') == self.plan['generationId'] == manifest.get('generationId') and
                 crm.get('sourceObservedAt') == manifest.get('source', {}).get('sourceObservedAt') ==
                    self.plan['previousAcceptedState']['current']['sourceObservedAt'] and
                 type(crm.get('rows')) is int and crm['rows'] > 0 and crm['rows'] == manifest.get('rows') and
                 crm.get('oracleSha256') == oracle_sha and
                 isinstance(crm.get('checkedAt'), str) and
                 re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z', crm['checkedAt']) and
                 all(crm.get(key) is True for key in ('passed', 'manifestHelperPassed', 'middlewareBoundaryPassed',
                     'unauthorizedContentTypeJson', 'unauthorizedBodyIsAuthRequired', 'unauthorizedSetCookieAbsent', 'unsignedAccessDenied')) and
                 type(crm.get('unauthorizedStatus')) is int and crm['unauthorizedStatus'] == 401 and
                 all(type(crm.get(key)) is int and crm[key] == 0 for key in
                     ('productionMutations', 'directSupplierRequests', 'signedInRequests')), 'crm_browser_binding')
        if not successor and code_update(self.plan) and code_scope(self.plan) in (CRM_JAPAN_PHOTO_CODE_SCOPE, JAPAN_PAGINATION_CODE_SCOPE, JAPAN_STABILITY_CODE_SCOPE):
            oracle_sha = next(row['sha256'] for row in self.plan['files'] if row['name'] == 'acceptance.json')
            need(isinstance(details.get('japanPhotoRetryReportBase64'), str) and
                 isinstance(details.get('japanPhotoRetryReportSha256'), str) and
                 re.fullmatch(r'[a-f0-9]{64}', details['japanPhotoRetryReportSha256']), 'japan_photo_retry_binding')
            retry_raw, retry = decode_report(details['japanPhotoRetryReportBase64'])
            need(0 < len(retry_raw) <= 32 * 1024 and sha(retry_raw) == details['japanPhotoRetryReportSha256'] and
                 set(retry) == {'version', 'kind', 'codeScope', 'release', 'nonce', 'checkedAt', 'oracleSha256',
                                'fixtureBase64', 'fixtureSha256', 'passed', 'directSupplierRequests', 'productionMutations'} and
                 type(retry.get('version')) is int and retry['version'] == 1 and
                 retry.get('kind') == 'japan-photo-retry-proof-v1' and
                 retry.get('codeScope') == code_scope(self.plan) and
                 retry.get('release') == self.plan['runtimeSha'] and retry.get('nonce') == self.plan['nonce'] and
                 retry.get('oracleSha256') == oracle_sha and retry.get('passed') is True and
                 all(type(retry.get(key)) is int and retry[key] == 0 for key in
                     ('directSupplierRequests', 'productionMutations')) and
                 isinstance(retry.get('checkedAt'), str) and
                 re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z', retry['checkedAt']) and
                 isinstance(retry.get('fixtureSha256'), str) and
                 re.fullmatch(r'[a-f0-9]{64}', retry['fixtureSha256']), 'japan_photo_retry_binding')
            try:
                timestamp = datetime.datetime.fromisoformat(retry['checkedAt'].replace('Z', '+00:00'))
                need(timestamp.isoformat(timespec='milliseconds').replace('+00:00', 'Z') == retry['checkedAt'],
                     'japan_photo_retry_date')
            except (ValueError, TypeError):
                need(False, 'japan_photo_retry_date')
            fixture_raw, fixture = decode_report(retry.get('fixtureBase64'))
            need(0 < len(fixture_raw) <= 16 * 1024 and sha(fixture_raw) == retry['fixtureSha256'] and
                 japan_photo_retry_fixture_passed(fixture,
                     recovery_required=self.plan.get('retainedRuntime') == JAPAN_UI_PHOTO_RETAINED or
                     cookie_notice_binding_ready() and self.plan.get('retainedRuntime') == COOKIE_NOTICE_RETAINED or
                     numeric_count_ui_binding_ready() and self.plan.get('retainedRuntime') == NUMERIC_COUNT_UI_RETAINED or
                     strict_numeric_count_ui_binding_ready() and self.plan.get('retainedRuntime') == STRICT_NUMERIC_COUNT_UI_RETAINED or
                     japan_sanctions_ui_binding_ready() and self.plan.get('retainedRuntime') == JAPAN_SANCTIONS_UI_RETAINED or
                     selection_city_sharing_binding_ready() and self.plan.get('retainedRuntime') == SELECTION_CITY_SHARING_RETAINED or
                     japan_mini_related_count_binding_ready() and self.plan.get('retainedRuntime') == JAPAN_MINI_RELATED_COUNT_RETAINED or
                     selection_social_preview_binding_ready() and self.plan.get('retainedRuntime') == SELECTION_SOCIAL_PREVIEW_RETAINED or
                     selection_sharing_compatibility_binding_ready() and self.plan.get('retainedRuntime') == SELECTION_SHARING_COMPATIBILITY_RETAINED or
                     selection_usability_binding_ready() and self.plan.get('retainedRuntime') == SELECTION_USABILITY_RETAINED or
                     selection_entry_identity(self.plan) or japan_chassis_reliability_family_identity(self.plan) or
                     sharing_restoration_binding_ready() and self.plan.get('retainedRuntime') == SHARING_RESTORATION_RETAINED), 'japan_photo_retry_fixture')
        if code_update(self.plan) and code_scope(self.plan) == PHOTO_CODE_SCOPE:
            need(isinstance(details.get('photoReportBase64'), str) and
                 isinstance(details.get('photoReportSha256'), str) and
                 re.fullmatch(r'[a-f0-9]{64}', details['photoReportSha256']), 'photo_browser_binding')
            photo_raw, photo = decode_report(details['photoReportBase64'])
            oracle_sha = next(row['sha256'] for row in self.plan['files'] if row['name'] == 'acceptance.json')
            need(len(photo_raw) <= 128 * 1024 and sha(photo_raw) == details['photoReportSha256'] and
                 photo.get('version') == 1 and photo.get('kind') == 'china-photo-browser-v1' and
                 photo.get('codeScope') == PHOTO_CODE_SCOPE and
                 photo.get('release') == self.plan['runtimeSha'] and photo.get('nonce') == self.plan['nonce'] and
                 photo.get('generationManifestSha256') == self.plan['generationManifestSha256'] and
                 photo.get('oracleSha256') == oracle_sha and photo.get('passed') is True and
                 photo.get('chinaPhotoPassed') is True and photo.get('readOnlyBrowserFence') is True and
                 all(type(photo.get(key)) is int and photo[key] == 0 for key in
                     ('productionMutations', 'directSupplierRequests', 'explicitJapanApiRequests', 'japanUiNavigations')),
                 'photo_browser_binding')
        if code_update(self.plan) and code_scope(self.plan) == PHOTO_JAPAN_CODE_SCOPE:
            need(isinstance(details.get('photoJapanReportBase64'), str) and
                 isinstance(details.get('photoJapanReportSha256'), str) and
                 re.fullmatch(r'[a-f0-9]{64}', details['photoJapanReportSha256']), 'photo_japan_browser_binding')
            photo_raw, photo = decode_report(details['photoJapanReportBase64'])
            oracle_sha = next(row['sha256'] for row in self.plan['files'] if row['name'] == 'acceptance.json')
            need(sha(photo_raw) == details['photoJapanReportSha256'] and
                 photo.get('version') == 1 and photo.get('kind') == 'china-photo-japan-browser-v1' and
                 photo.get('release') == self.plan['runtimeSha'] and photo.get('nonce') == self.plan['nonce'] and
                 photo.get('generationManifestSha256') == self.plan['generationManifestSha256'] and
                 photo.get('oracleSha256') == oracle_sha and
                 all(photo.get(key) is True for key in ('passed', 'chinaPhotoPassed', 'japanFreshnessPassed',
                                                       'japanPowerApiPassed', 'japanUiPassed')),
                 'photo_japan_browser_binding')
        if mini_related_count:
            # Only the new requested route is live. Exact source and all retained
            # offline behavior proofs remain mandatory in the verified image.
            oracle_sha = next(row['sha256'] for row in self.plan['files'] if row['name'] == 'acceptance.json')
            need(code_update(self.plan) and observed and
                 speed.get('codeScope') == code_scope(self.plan) and
                 speed.get('generationManifestSha256') == self.plan['generationManifestSha256'] and
                 speed.get('oracleSha256') == oracle_sha and details.get('oracleSha256') == oracle_sha and
                 details.get('japanReportBase64') == base64.b64encode(speed_raw).decode() and
                 details.get('japanReportSha256') == sha(speed_raw) and
                 japan_mini_related_count_live_acceptance_passed(speed), 'japan_mini_related_count_live_binding')
            image_descriptor = next(row for row in self.plan['files'] if row['name'] == 'image-receipt.json')
            regular(self.directory / 'image-receipt.json', 256 * 1024)
            image_raw = (self.directory / 'image-receipt.json').read_bytes()
            need(len(image_raw) == image_descriptor['bytes'] and sha(image_raw) == image_descriptor['sha256'],
                 'code_image_receipt_hash')
            image = json.loads(image_raw)
            need(japan_mini_related_count_source_proof_passed(image.get('japanMiniRelatedCountReviewedSource'), image) and
                 japan_mini_related_count_fixture_proof_passed(image.get('japanMiniRelatedCountFixtures'), image) and
                 all(image.get(key) == self.plan.get(key) for key in
                     ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime', 'countAcceptance', 'acceptancePolicy')),
                 'japan_mini_related_count_fixture_binding')
        if social_preview:
            # The unchanged MINI live proof is runtime/nonce/oracle bound.
            # Fresh social/clipboard and retained fixtures are sealed in this image.
            oracle_sha = next(row['sha256'] for row in self.plan['files'] if row['name'] == 'acceptance.json')
            need(code_update(self.plan) and observed and
                 speed.get('codeScope') == code_scope(self.plan) and
                 speed.get('generationManifestSha256') == self.plan['generationManifestSha256'] and
                 speed.get('oracleSha256') == oracle_sha and details.get('oracleSha256') == oracle_sha and
                 details.get('japanReportBase64') == base64.b64encode(speed_raw).decode() and
                 details.get('japanReportSha256') == sha(speed_raw) and
                 japan_mini_related_count_live_acceptance_passed(speed), 'selection_social_preview_live_binding')
            image_descriptor = next(row for row in self.plan['files'] if row['name'] == 'image-receipt.json')
            regular(self.directory / 'image-receipt.json', 256 * 1024)
            image_raw = (self.directory / 'image-receipt.json').read_bytes()
            need(len(image_raw) == image_descriptor['bytes'] and sha(image_raw) == image_descriptor['sha256'],
                 'code_image_receipt_hash')
            image = json.loads(image_raw)
            need(selection_social_preview_family_source_proof_passed(image.get('selectionSocialPreviewReviewedSource'), image) and
                 selection_social_preview_fixture_proof_passed(image.get('selectionSocialPreviewFixtures'), image) and
                 all(image.get(key) == self.plan.get(key) for key in
                     ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime', 'countAcceptance', 'acceptancePolicy')),
                 'selection_social_preview_fixture_binding')
            if selection_usability_identity(self.plan) or selection_entry_identity(self.plan) or japan_chassis_reliability_family_identity(self.plan):
                usability_raw, usability = decode_report(details.get('selectionUsabilityReportBase64'), 64 * 1024)
                need(sha(usability_raw) == details.get('selectionUsabilityReportSha256') and
                     selection_usability_live_acceptance_passed(usability, {
                         'runtimeSha': self.plan['runtimeSha'], 'nonceSha256': sha(self.plan['nonce'].encode()),
                         'oracleSha256': oracle_sha, 'generationManifestSha256': self.plan['generationManifestSha256']}),
                     'selection_usability_live_binding')
            if japan_chassis_reliability_family_identity(self.plan):
                chassis_raw, chassis = decode_report(details.get('japanChassisReliabilityReportBase64'), 64 * 1024)
                need(sha(chassis_raw) == details.get('japanChassisReliabilityReportSha256') and
                     japan_chassis_reliability_live_acceptance_passed(chassis, {
                         'runtimeSha': self.plan['runtimeSha'], 'nonceSha256': sha(self.plan['nonce'].encode()),
                         'oracleSha256': oracle_sha, 'generationManifestSha256': self.plan['generationManifestSha256']}),
                     'japan_chassis_reliability_live_binding')
        if not successor and not mini_related_count and not social_preview and code_update(self.plan) and code_scope(self.plan) in (JAPAN_CODE_SCOPE, JAPAN_COMPLETION_CODE_SCOPE, JAPAN_COMPLETION_V2_CODE_SCOPE, JAPAN_USABILITY_CODE_SCOPE, JAPAN_PAGINATION_CODE_SCOPE, JAPAN_STABILITY_CODE_SCOPE):
            # This session's nonce and the live browser deadline above bind
            # freshness without assuming the runner and host clocks are equal.
            need(isinstance(details.get('japanReportBase64'), str) and
                 isinstance(details.get('japanReportSha256'), str) and
                 re.fullmatch(r'[a-f0-9]{64}', details['japanReportSha256']), 'japan_browser_binding')
            japan_raw, japan = decode_report(details['japanReportBase64'])
            oracle_sha = next(row['sha256'] for row in self.plan['files'] if row['name'] == 'acceptance.json')
            need(len(japan_raw) <= (JAPAN_BROWSER_REPORT_BYTES if observed else 128 * 1024) and
                 sha(japan_raw) == details['japanReportSha256'] and
                 type(japan.get('version')) is int and japan['version'] == 1 and japan.get('kind') == 'catalog-japan-browser-v1' and
                 japan.get('codeScope') == code_scope(self.plan) and
                 japan.get('release') == self.plan['runtimeSha'] and japan.get('nonce') == self.plan['nonce'] and
                 japan.get('generationManifestSha256') == self.plan['generationManifestSha256'] and
                 japan.get('oracleSha256') == oracle_sha and
                 all(japan.get(key) is True for key in ('passed', 'japanFreshnessPassed', 'japanPowerApiPassed',
                                                       'japanUiPassed', 'japanVisibilityPassed', 'readOnlyBrowserFence')) and
                 all(type(japan.get(key)) is int and japan[key] == 0 for key in
                     ('productionMutations', 'directSupplierApiRequests')), 'japan_browser_binding')
            if observed:
                need(japan_raw == speed_raw and observed_timing_fields(japan), 'japan_observed_timing_binding')
            if code_scope(self.plan) in (JAPAN_COMPLETION_CODE_SCOPE, JAPAN_COMPLETION_V2_CODE_SCOPE, JAPAN_USABILITY_CODE_SCOPE, JAPAN_PAGINATION_CODE_SCOPE, JAPAN_STABILITY_CODE_SCOPE):
                need(all(japan.get(key) is True for key in ('japanPetrolPowerUiPassed', 'japanDetailPowerInputPassed',
                                                          'japanDeliveredCalculationPassed')) and
                     type(japan.get('japanPreviewCalculationRequests')) is int and
                     1 <= japan['japanPreviewCalculationRequests'] <= 2, 'japan_browser_binding')
            if code_scope(self.plan) == JAPAN_USABILITY_CODE_SCOPE:
                need(all(japan.get(key) is True for key in ('japanBrandDirectoryPassed', 'japanFullPagesPassed',
                     'japanKnownPowerOrderPassed', 'japanVehiclePolicyPassed', 'japanQuietCatalogPassed')), 'japan_browser_binding')
            if code_scope(self.plan) in (JAPAN_PAGINATION_CODE_SCOPE, JAPAN_STABILITY_CODE_SCOPE):
                need(all(japan.get(key) is True for key in ('japanFullPagesPassed', 'japanPagination24Passed', 'japanCatalogWarningRemovedPassed')),
                     'japan_browser_binding')
            if code_scope(self.plan) != JAPAN_STABILITY_CODE_SCOPE:
                need('japanNumericLabelOnlyRequired' not in japan or japan['japanNumericLabelOnlyRequired'] is False,
                     'japan_numeric_label_only_binding')
                need(japan_sanctions_ui_report_binding_passed(japan, False), 'japan_sanctions_ui_binding')
            if code_scope(self.plan) == JAPAN_STABILITY_CODE_SCOPE:
                need(all(japan.get(key) is True for key in ('japanModelSelectionPassed', 'japanCombinedFiltersPassed',
                     'japanRelatedCardsPassed', 'japanVehiclePolicyPassed')), 'japan_browser_binding')
                # Bind the stronger live cursor/order proof to this exact
                # already-verified image manifest, never to a report's claim.
                image_descriptor = next(row for row in self.plan['files'] if row['name'] == 'image-receipt.json')
                regular(self.directory / 'image-receipt.json', 256 * 1024)
                image_raw = (self.directory / 'image-receipt.json').read_bytes()
                need(len(image_raw) == image_descriptor['bytes'] and sha(image_raw) == image_descriptor['sha256'],
                     'code_image_receipt_hash')
                image = json.loads(image_raw)
                need(image.get('countAcceptance') == self.plan.get('countAcceptance')
                     and ('countAcceptance' in image) == ('countAcceptance' in self.plan), 'count_acceptance_image_binding')
                runtime_profile = checked_japan_stability_image_files(image.get('runtimeFiles'), observed,
                    self.plan.get('retainedRuntime'), self.plan.get('countAcceptance'))
                need(runtime_profile != SELECTION_CITY_SHARING_CODE_FILES or
                     selection_city_sharing_fixture_proof_passed(image.get('selectionCitySharingFixtures'), image),
                     'selection_city_sharing_fixture_binding')
                numeric_count = runtime_profile in (JAPAN_STABILITY_CATALOG_UI_CODE_FILES, JAPAN_STABILITY_ADMITTED_PRICING_CODE_FILES, PRIVACY_UI_CODE_FILES, JAPAN_UI_PHOTO_CODE_FILES, COOKIE_NOTICE_CODE_FILES, NUMERIC_COUNT_UI_CODE_FILES, STRICT_NUMERIC_COUNT_UI_CODE_FILES, JAPAN_SANCTIONS_UI_CODE_FILES, SELECTION_CITY_SHARING_CODE_FILES)
                need(japan_rub_price_display_acceptance_passed(japan) if runtime_profile in (JAPAN_UI_PHOTO_CODE_FILES, COOKIE_NOTICE_CODE_FILES, NUMERIC_COUNT_UI_CODE_FILES, STRICT_NUMERIC_COUNT_UI_CODE_FILES, JAPAN_SANCTIONS_UI_CODE_FILES, SELECTION_CITY_SHARING_CODE_FILES) else
                     'japanRubPriceDisplayRequired' not in japan and 'japanRubPriceDisplayPassed' not in japan
                     and 'priceDisplay' not in japan.get('checks', {}).get('priceSort', {}), 'japan_rub_price_binding')
                need(japan.get('japanNumericCountRequired') is True if numeric_count else
                     'japanNumericCountRequired' not in japan or japan['japanNumericCountRequired'] is False,
                     'japan_numeric_count_binding')
                need(japan.get('japanNumericLabelOnlyRequired') is True if runtime_profile in (STRICT_NUMERIC_COUNT_UI_CODE_FILES, JAPAN_SANCTIONS_UI_CODE_FILES, SELECTION_CITY_SHARING_CODE_FILES) else
                     'japanNumericLabelOnlyRequired' not in japan or japan['japanNumericLabelOnlyRequired'] is False,
                     'japan_numeric_label_only_binding')
                need(japan_sanctions_ui_report_binding_passed(japan, runtime_profile in (JAPAN_SANCTIONS_UI_CODE_FILES, SELECTION_CITY_SHARING_CODE_FILES)),
                     'japan_sanctions_ui_binding')
                if runtime_profile in (JAPAN_STABILITY_POWER_CODE_FILES, JAPAN_STABILITY_RAILS_CODE_FILES,
                                       JAPAN_STABILITY_HOME_CODE_FILES, JAPAN_STABILITY_METADATA_CODE_FILES,
                                       JAPAN_STABILITY_PRICE_SORT_CODE_FILES, JAPAN_STABILITY_EXACT_COUNT_CODE_FILES,
                                       JAPAN_STABILITY_SOURCE_COUNT_CODE_FILES, JAPAN_STABILITY_MODEL_CURSOR_CODE_FILES,
                                       *JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES):
                    need(japan.get('japanPowerOrderPassed') is True, 'japan_browser_binding')
                if runtime_profile in (JAPAN_STABILITY_RAILS_CODE_FILES, JAPAN_STABILITY_HOME_CODE_FILES,
                                       JAPAN_STABILITY_METADATA_CODE_FILES, JAPAN_STABILITY_PRICE_SORT_CODE_FILES, JAPAN_STABILITY_EXACT_COUNT_CODE_FILES,
                                       JAPAN_STABILITY_SOURCE_COUNT_CODE_FILES, JAPAN_STABILITY_MODEL_CURSOR_CODE_FILES,
                                       *JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES):
                    need(japan.get('japanBrandDirectoryPassed') is True, 'japan_browser_binding')
                if runtime_profile in (JAPAN_STABILITY_PRICE_SORT_CODE_FILES, JAPAN_STABILITY_EXACT_COUNT_CODE_FILES,
                                       JAPAN_STABILITY_SOURCE_COUNT_CODE_FILES, JAPAN_STABILITY_MODEL_CURSOR_CODE_FILES,
                                       *JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES):
                    need(all(japan.get(key) is True for key in ('japanPriceSortRequired', 'japanPriceSortPassed', 'japanCountDisplayPassed')),
                         'japan_browser_binding')
                if runtime_profile == JAPAN_STABILITY_EXACT_COUNT_CODE_FILES:
                    if self.plan.get('countAcceptance') == JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY:
                        need(japan_source_bounded_acceptance_passed(japan), 'japan_browser_binding')
                    else:
                        need(all(japan.get(key) is True for key in ('japanExactCountRequired', 'japanExactCountPassed', 'japanModelCoveragePassed')),
                             'japan_browser_binding')
                if runtime_profile in (JAPAN_STABILITY_SOURCE_COUNT_CODE_FILES, JAPAN_STABILITY_MODEL_CURSOR_CODE_FILES,
                                       *JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES):
                    need(japan_source_count_acceptance_passed(japan,
                         auction_database_label=runtime_profile in JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES,
                         numeric_count_label=numeric_count), 'japan_browser_binding')
                if runtime_profile in (JAPAN_STABILITY_MODEL_CURSOR_CODE_FILES, *JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES):
                    need(japan_a4_power160_continuation_acceptance_passed(japan,
                         auction_database_label=runtime_profile in JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES,
                         numeric_count_label=numeric_count), 'japan_browser_binding')
                if runtime_profile in JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES:
                    need(japan_source_price_order_acceptance_passed(japan), 'japan_browser_binding')
                if runtime_profile in (JAPAN_STABILITY_SOURCE_SELECTION_CODE_FILES, JAPAN_STABILITY_SOURCE_SELECTION_RECOVERY_CODE_FILES, JAPAN_STABILITY_CATALOG_FAILURE_CODE_FILES, JAPAN_STABILITY_PIPELINE_FAILURE_CODE_FILES, JAPAN_STABILITY_HTTP_FAILURE_CODE_FILES, JAPAN_STABILITY_STORAGE_READ_RETRY_CODE_FILES, JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_FILES, JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_FILES, JAPAN_STABILITY_BODY_EVIDENCE_CODE_FILES, JAPAN_STABILITY_CATALOG_UI_CODE_FILES, JAPAN_STABILITY_ADMITTED_PRICING_CODE_FILES, PRIVACY_UI_CODE_FILES, JAPAN_UI_PHOTO_CODE_FILES, COOKIE_NOTICE_CODE_FILES, NUMERIC_COUNT_UI_CODE_FILES, STRICT_NUMERIC_COUNT_UI_CODE_FILES, JAPAN_SANCTIONS_UI_CODE_FILES, SELECTION_CITY_SHARING_CODE_FILES):
                    need(japan_crossover_acceptance_passed(japan), 'japan_browser_binding')
                if numeric_count:
                    need(japan_catalog_ui_acceptance_passed(japan), 'japan_catalog_ui_binding')
        for name, raw in [('BROWSER_SPEED.json', speed_raw), ('BROWSER_DETAILS.json', details_raw)]:
            new_file(self.directory / name, raw)
            need(file_sha(self.directory / name) == sha(raw), 'browser_evidence_readback')
        return {'saved': True, 'speedReportSha256': sha(speed_raw), 'detailsReportSha256': sha(details_raw)}

    def retire(self, params):
        """After the private accepted-state CAS, retire only the former rollback
        process and its verified bulk files. Preserve historical proofs/images."""
        need(accepted_update(self.plan) and self.accepted, 'retire_before_acceptance')
        self.verify_candidate()
        state = params.get('acceptedState')
        need(isinstance(state, dict) and state.get('version') == 1 and state.get('market') == 'china' and
             state.get('kind') == 'china-accepted-state-v1' and state.get('pending') is None and
             type(state.get('revision')) is int and state['revision'] == self.plan['previousAcceptedState']['revision'] + 2,
             'retire_state')
        need(canonical_sha(state) == params.get('acceptedStateSha256') and
             isinstance(params.get('acceptedETag'), str) and
             re.fullmatch(r'"[^"\x00-\x20\x7f]{1,250}"', params['acceptedETag']) and
             params['acceptedETag'] != self.plan['previousAcceptedETag'], 'retire_state_hash')
        current = state.get('current')
        receipt, raw = accepted_reference_receipt(current)
        terminal = self.directory / 'ACCEPTED.json'
        regular(terminal, 256 * 1024)
        commit = state.get('commit')
        need(raw == terminal.read_bytes() and receipt['nonce'] == self.plan['nonce'] and
             current['generationId'] == self.plan['generationId'] and isinstance(commit, dict) and
             commit.get('nonce') == self.plan['nonce'] and commit.get('acceptedAt') == receipt.get('acceptedAt') and
             commit.get('previousETag') == self.plan['previousAcceptedETag'] and
             commit.get('previousStateSha256') == self.plan['previousAcceptedStateSha256'] and
             state.get('rollback') == self.plan['previousAcceptedState']['current'], 'retire_commit')
        verify_live_reference(current, self.plan['nonce'])
        return retire_reference(self.plan['previousAcceptedState'].get('rollback'), [state['current'], state['rollback']],
                                {self.candidate, self.retained['Id']}, self.verify_candidate)

    def cleanup_failed_code_files(self):
        """Remove only this never-accepted attempt's verified local copies.

        The caller still owns the runtime lock and has restored the retained
        application. Historical proofs, manifests, images in Docker and every
        current/rollback deployment are preserved. This is not a general GC.
        """
        data_attempt = generation_update(self.plan)
        if data_attempt:
            need(self.uploaded == expected_files(self.plan), 'generation_cleanup_incomplete')
        need(accepted_update(self.plan) and not self.accepted and not self.switched and self.candidate is None
             and self.lock is not None and self.retained is not None, 'code_cleanup_phase')
        plan, plan_raw = diagnosis_json(self.directory / 'PLAN.json')
        need(plan == self.plan, 'code_cleanup_plan')
        validate_plan(plan)
        previous, previous_receipt, _ = accepted_predecessor(plan)
        protected = [value for value in (plan['previousAcceptedState'].get('current'),
                                        plan['previousAcceptedState'].get('rollback')) if value is not None]
        need((plan['runtimeSha'], plan['nonce']) not in {deployment_identity(value) for value in protected},
             'code_cleanup_protected')
        for value in protected:
            verified_history(value)
        rollback, rollback_raw = diagnosis_json(self.directory / 'ROLLED_BACK.json')
        bindings = {'nonce': 'nonce', 'release': 'runtimeSha', 'pricingRuntimeSha': 'pricingRuntimeSha',
                    'generationId': 'generationId', 'generationManifestSha256': 'generationManifestSha256',
                    'privateGenerationReceiptSha256': 'privateGenerationReceiptSha256',
                    'sourceDescriptorSha256': 'sourceDescriptorSha256', 'imageId': 'imageId',
                    'previousAcceptedETag': 'previousAcceptedETag',
                    'previousAcceptedStateSha256': 'previousAcceptedStateSha256'}
        need(rollback.get('version') == 1 and rollback.get('kind') == 'china-host-rollback-v1'
             and all(rollback.get(left) == plan[right] for left, right in bindings.items())
             and rollback.get('retainedContainerId') == self.retained['Id']
             and rollback.get('retainedImageId') == previous['imageId']
             and rollback.get('retainedRuntimeSha') == previous['runtimeSha']
             and all(rollback.get(key) is True for key in ('retainedRunning', 'ingressRestored', 'candidateRemoved')),
             'code_cleanup_rollback')

        def fence():
            self.guard()
            for parent in (BASE, self.directory.parent.parent, self.directory.parent, self.directory, self.generation):
                private_directory(parent)
            need(not (self.directory / 'ACCEPTED.json').exists() and not (self.directory / 'ACCEPTED.json').is_symlink()
                 and diagnosis_json(self.directory / 'PLAN.json')[1] == plan_raw
                 and diagnosis_json(self.directory / 'ROLLED_BACK.json')[1] == rollback_raw, 'code_cleanup_proof_changed')
            check_mounted_reference(docker('GET', '/containers/' + self.retained['Id'] + '/json'), previous,
                                    previous_receipt['nonce'])
            # Stopped containers also retain bind references and must block
            # deletion. A parent-directory bind protects the whole subtree.
            for row in docker('GET', '/containers/json?all=1'):
                inspected = docker('GET', '/containers/' + row['Id'] + '/json')
                for mount in inspected.get('Mounts', []):
                    source = mount.get('Source')
                    if not source:
                        continue
                    need(isinstance(source, str) and Path(source).is_absolute(), 'code_cleanup_mount_path')
                    mounted = Path(source).resolve()
                    need(mounted != self.directory and mounted not in self.directory.parents
                         and self.directory not in mounted.parents, 'code_cleanup_mounted')

        fence()
        # The rollback directory entry must be durable before deleting any
        # bulk copy; retaining only an fsynced file is insufficient on a crash.
        rollback_directory = os.open(self.directory, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(rollback_directory)
        finally:
            os.close(rollback_directory)
        # Validate every existing target before the first unlink. A partial
        # generation copy is already removed by reuse_copy_file on failure.
        targets = []
        for descriptor in plan['files']:
            if descriptor['name'] not in HOST_BULK_FILES:
                continue
            filename = self.file_path(descriptor['name'])
            try:
                before = regular(filename)
            except FileNotFoundError:
                continue
            need(before.st_size == descriptor['bytes'] and file_sha(filename) == descriptor['sha256'],
                 'code_cleanup_file_hash')
            identity = (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns, before.st_ctime_ns)
            need(reuse_file_identity(filename) == identity, 'code_cleanup_file_changed')
            targets.append((filename, identity))
        deleted = freed = 0
        for filename, identity in targets:
            fence()
            need(reuse_file_identity(filename) == identity, 'code_cleanup_file_changed')
            filename.unlink()
            deleted += 1
            freed += identity[2]
        for parent in (self.directory, self.generation):
            descriptor = os.open(parent, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(descriptor)
            finally:
                os.close(descriptor)
        fence()
        kind = 'china-failed-generation-bulk-cleanup-v1' if data_attempt else 'china-failed-code-bulk-cleanup-v1'
        result = {'version': 1, 'kind': kind, 'runtimeSha': plan['runtimeSha'],
                  'nonce': plan['nonce'], 'planSha256': sha(plan_raw), 'rollbackSha256': sha(rollback_raw),
                  'filesDeleted': deleted, 'logicalBytesDeleted': freed, 'completed': True,
                  'imagesDeleted': 0, 'directoriesDeleted': 0, 'protectedDeploymentsPreserved': True}
        receipt = self.directory / ('FAILED_GENERATION_CLEANUP.json' if data_attempt else 'FAILED_CODE_CLEANUP.json')
        if not receipt.exists():
            new_file(receipt, json_bytes(result))
            receipt_directory = os.open(self.directory, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(receipt_directory)
            finally:
                os.close(receipt_directory)
        else:
            saved, _ = diagnosis_json(receipt)
            need(deleted == 0 and all(saved.get(key) == result[key] for key in
                 ('version', 'kind', 'runtimeSha', 'nonce', 'planSha256', 'rollbackSha256', 'completed',
                  'imagesDeleted', 'directoriesDeleted', 'protectedDeploymentsPreserved')), 'code_cleanup_receipt_changed')
            result = saved
        if data_attempt:
            self.generation_failed_cleanup = result
        else:
            self.code_failed_cleanup = result
        return result

    def cleanup(self):
        terminal = self.directory / 'ACCEPTED.json'
        if not self.accepted and terminal.exists():
            # Also covers a non-signal exception after rename and before the
            # in-memory flag. A valid terminal acceptance is never rolled back.
            regular(terminal, 256 * 1024)
            need(getattr(self, 'acceptance_receipt_sha', None) == file_sha(terminal), 'acceptance_terminal_changed')
            self.accepted = True
        if self.accepted:
            return
        if self.switched:
            # Restore only our exact ingress edit; never overwrite a stranger's.
            current = CONFIG.read_bytes()
            if current == self.proposed:
                self.replace_config(self.proposed, self.original)
            else:
                need(current == self.original, 'rollback_ingress_changed')
            health(self.old_port, retained_runtime(self.plan))
            self.switched = False
        if self.candidate:
            row = docker('GET', '/containers/' + self.candidate + '/json')
            need(row['Config']['Labels'].get('avtocena.china.nonce') == self.plan['nonce'], 'cleanup_foreign_container')
            if row['State']['Running']:
                docker('POST', '/containers/' + self.candidate + '/stop?t=10')
            docker('DELETE', '/containers/' + self.candidate + '?v=false&force=false')
            self.candidate = None
        if self.retained is not None and self.original is not None and self.lock is not None and hasattr(self, 'retained_identity'):
            self.guard()
            proof = {'version': 1, 'kind': 'china-host-rollback-v1', 'nonce': self.plan['nonce'],
                     'release': self.plan['runtimeSha'], 'pricingRuntimeSha': self.plan['pricingRuntimeSha'],
                     'generationId': self.plan['generationId'], 'generationManifestSha256': self.plan['generationManifestSha256'],
                     'privateGenerationReceiptSha256': self.plan['privateGenerationReceiptSha256'],
                     'sourceDescriptorSha256': self.plan['sourceDescriptorSha256'], 'imageId': self.plan['imageId'],
                     'previousAcceptedETag': self.plan.get('previousAcceptedETag'),
                     'previousAcceptedStateSha256': self.plan.get('previousAcceptedStateSha256'),
                     'rolledBackAt': datetime.datetime.now(datetime.timezone.utc).isoformat().replace('+00:00', 'Z'),
                     'retainedContainerId': self.retained['Id'], 'retainedRuntimeSha': retained_runtime(self.plan),
                     'retainedImageId': self.retained['Image'], 'retainedRunning': True,
                     'ingressRestored': True, 'candidateRemoved': True}
            if not (self.directory / 'ROLLED_BACK.json').exists():
                new_file(self.directory / 'ROLLED_BACK.json', json_bytes(proof))
            if code_update(self.plan) or (generation_update(self.plan) and self.uploaded == expected_files(self.plan)):
                self.cleanup_failed_code_files()


def main():
    signal.signal(signal.SIGTERM, lambda *_: (_ for _ in ()).throw(ReleaseError('china_host_terminated')))
    signal.signal(signal.SIGHUP, lambda *_: (_ for _ in ()).throw(ReleaseError('china_host_disconnected')))
    signal.signal(signal.SIGALRM, lambda *_: (_ for _ in ()).throw(ReleaseError('china_host_browser_deadline')))
    host = None
    host_cleanup_completed = False
    resolved_cleanup = None
    image_cleanup = None
    recovered = maintenance = diagnosed = pruned = witness_pruned = False
    emit({'kind': 'ready', 'protocol': 1})
    try:
        while True:
            if host and host.switched and not host.accepted:
                remaining = host.verdict_deadline - time.monotonic()
                need(remaining > 0, 'browser_deadline')
                signal.setitimer(signal.ITIMER_REAL, remaining)
            try:
                raw = sys.stdin.buffer.readline(BROWSER_EVIDENCE_INPUT_BYTES + 1)
            finally:
                signal.setitimer(signal.ITIMER_REAL, 0)
            need(raw and len(raw) <= BROWSER_EVIDENCE_INPUT_BYTES, 'protocol_input')
            call = json.loads(raw)
            identity, method = call['id'], call['method']
            need(method == 'browser_evidence' or len(raw) <= PROTOCOL_INPUT_BYTES, 'protocol_input')
            need(type(identity) is int and identity > 0, 'protocol_id')
            need(not diagnosed or method in {'diagnose', 'close'}, 'diagnosis_read_only')
            need(image_cleanup is None or method in {'retire_terminal_app_image', 'close'}, 'app_image_protocol_scope')
            need(not pruned or method in {'prune_failed_uploads', 'close'}, 'prune_protocol_scope')
            need(not witness_pruned or method in {'prune_failed_witness', 'close'}, 'witness_protocol_scope')
            need(resolved_cleanup is None or method in {'prune_resolved_failed_uploads', 'close'}, 'resolved_protocol_scope')
            params = call.get('params', {})
            if method == 'diagnose':
                need(host is None, 'diagnosis_after_init')
                value = diagnose_startup(params)
                recovered = diagnosed = True
            elif method == 'recover':
                need(host is None, 'recovery_after_init')
                value = read_outcome(params)
                recovered = True
            elif method == 'code_preflight':
                need(host is None, 'code_preflight_after_init')
                value = code_preflight(params)
                recovered = True
            elif method == 'retire_recovery':
                need(host is None, 'recovery_after_init')
                value = retire_recovery(params)
                recovered = maintenance = True
            elif method == 'retire_terminal_app_image':
                need(host is None and resolved_cleanup is None and not (diagnosed or pruned or witness_pruned), 'app_image_protocol_scope')
                if image_cleanup is None:
                    need(not recovered, 'app_image_protocol_scope')
                    image_cleanup = TerminalAppImageCleanup(params)
                    value = image_cleanup.prepared()
                else:
                    value = image_cleanup.remove(params)
                recovered = maintenance = True
            elif method == 'prune_failed_uploads':
                need(host is None, 'prune_after_init')
                value = prune_failed_uploads(params)
                recovered = maintenance = pruned = True
            elif method == 'prune_failed_witness':
                need(host is None, 'witness_after_init')
                value = prune_failed_witness(params)
                recovered = maintenance = witness_pruned = True
            elif method == 'prune_resolved_failed_uploads':
                need(host is None and not (diagnosed or pruned or witness_pruned), 'resolved_protocol_scope')
                if resolved_cleanup is None:
                    need(not recovered and isinstance(params, dict) and set(params) == {'action', 'authority'}
                         and params['action'] == 'prepare', 'resolved_prepare')
                    resolved_cleanup = ResolvedFailedUploadCleanup(params['authority'])
                    value = resolved_cleanup.prepared()
                elif params.get('action') == 'unlink':
                    value = resolved_cleanup.step(params)
                else:
                    value = resolved_cleanup.finish(params)
                recovered = maintenance = True
            elif method == 'close' and host is None:
                need(recovered, 'close_uninitialized')
                need(resolved_cleanup is None or resolved_cleanup.finished, 'resolved_close_incomplete')
                need(image_cleanup is None or image_cleanup.finished, 'app_image_close_incomplete')
                emit({'kind': 'result', 'id': identity, 'value': {'closed': True, 'readOnly': not maintenance}})
                return
            elif method == 'resume_init':
                need(host is None, 'already_initialized')
                host, value = resume_failed_upload(params)
            elif method == 'init':
                need(host is None, 'already_initialized')
                host = Host(params['plan'])
                value = {'initialized': True}
                if generation_update(host.plan):
                    value['generationDiskAdmission'] = host.generation_disk_admission
            else:
                need(host is not None, 'not_initialized')
                if method == 'upload':
                    need(isinstance(params, dict) and
                         (set(params) == {'name'} or set(params) == {'name', 'regSource'}), 'upload_params')
                    emit({'kind': 'upload-ready', 'id': identity})
                    observe = lambda observation: emit({'kind': 'upload-progress', 'id': identity,
                                                        'value': observation})
                    value = host.upload_from_reg(params['name'], params['regSource'], observe) if 'regSource' in params \
                        else host.upload(params['name'], sys.stdin.buffer, observe)
                elif method == 'start':
                    value = host.start()
                elif method == 'functional':
                    value = host.functional()
                elif method == 'japan_candidate':
                    value = host.japan_candidate(params)
                elif method == 'speed':
                    value = host.speed()
                elif method == 'switch':
                    value = host.switch(params)
                elif method == 'accept':
                    value = host.accept(params['verdict'])
                elif method == 'browser_evidence':
                    value = host.browser_evidence(params)
                elif method == 'retire':
                    value = host.retire(params)
                elif method == 'close':
                    # The controller reconciles immediately after this reply.
                    # Finish rollback and persist its witness before allowing
                    # it to close SSH or read the durable outcome. This reply
                    # is not acceptance evidence; recover still verifies the
                    # exact nonce, retained deployment and rollback receipt.
                    host.cleanup()
                    host_cleanup_completed = True
                    emit({'kind': 'result', 'id': identity, 'value': {'closed': True, 'accepted': host.accepted}})
                    return
                else:
                    raise ReleaseError('china_host_unknown_method')
            reply = {'kind': 'result', 'id': identity, 'value': value}
            if method == 'japan_candidate' and host is not None and isinstance(host.japan_candidate_state,dict):
                reply['japanCandidateObservation'] = japan_candidate_observation(host.japan_candidate_state,host.plan,params['step'])
            emit(reply)
    except BaseException as error:
        # A transport failure may send TERM/HUP immediately after this error.
        # Rollback must finish even when the controller has already gone away.
        signal.setitimer(signal.ITIMER_REAL, 0)
        for cancellation in (signal.SIGTERM, signal.SIGHUP, signal.SIGALRM):
            signal.signal(cancellation, signal.SIG_IGN)
        code = str(error) if isinstance(error, ReleaseError) else 'china_host_operation_failed'
        if locals().get('method') == 'retire_terminal_app_image' and not isinstance(error, ReleaseError):
            code = terminal_app_image_exception_code(error)
        try:
            reply = {'kind': 'error', 'id': locals().get('identity'), 'code': code}
            if locals().get('method') == 'retire_terminal_app_image':
                reply['appImageCleanup'] = image_cleanup.pending() if image_cleanup is not None else {
                    'version': 1, 'kind': 'china-terminal-app-image-cleanup-v1', 'completed': False,
                    'status': 'pending', 'uncertain': False, 'errorCode': 'proof_invalid'}
            if host is not None and hasattr(host, 'startup_report'):
                reply['startup'] = host.startup_report
            if host is not None and locals().get('method') in ('japan_candidate','switch') \
                    and isinstance(getattr(host,'japan_candidate_failure',None),dict):
                reply['japanCandidateFailure'] = host.japan_candidate_failure
            if isinstance(error, ReleaseError) and hasattr(error, 'retained_fence'):
                reply['retainedFence'] = error.retained_fence
            if host is not None and locals().get('method') == 'speed':
                if getattr(host, 'home_phase_timing', None) is not None:
                    reply['homePhaseTiming'] = host.home_phase_timing
                try:
                    # Same bounded sanitizer as the read-only diagnosis. A
                    # broken/missing diagnostic must not replace the gate's
                    # original failure or prevent the existing rollback.
                    reply['serverSpeed'] = saved_speed_diagnosis(host.directory, host.plan)
                except Exception:
                    pass
            emit(reply)
        except (BrokenPipeError, OSError):
            pass
        raise
    finally:
        if image_cleanup is not None:
            image_cleanup.close()
        if resolved_cleanup is not None:
            resolved_cleanup.close()
        if host:
            try:
                if not host_cleanup_completed:
                    host.cleanup()
            finally:
                if host.lock is not None:
                    os.close(host.lock)


if __name__ == '__main__':
    main()


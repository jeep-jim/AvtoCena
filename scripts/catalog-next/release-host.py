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
GREEN_LOCAL_REVIEWED_FILES = [{'path': 'apps/web/app/(public)/api/catalog/search/route.ts', 'beforeMode': '100644', 'beforeSha256': '89ba422c5212683227b27af9f0c7c2d5ddc6fb4525b9433e51bbad9d7267ee33', 'afterMode': '100644', 'afterSha256': '1a69bfaf8db629eae08aa36f0378fbea99a150dc487a01e538fea86c0b1a8e12'}, {'path': 'apps/web/app/(public)/cars/offer/[id]/layout.tsx', 'beforeMode': '100644', 'beforeSha256': '6e1a274650353aec8fc24782daa0a7135148a6ee8bc899defc460712e335a327', 'afterMode': '100644', 'afterSha256': '759fed0c364a895d275803cb84c0e97951502dd8c07c4ce4a7bb9ca181b11c63'}, {'path': 'apps/web/app/(public)/cars/offer/[id]/page.tsx', 'beforeMode': '100644', 'beforeSha256': '70427cb0e78eebb2a8a240fa6f843524d18c3484b1f9a42a0e98089e5b221d92', 'afterMode': '100644', 'afterSha256': '2b820b2f98b681208456bb7bf027f37d3b3f7418276c0ebbc71773e08442122e'}, {'path': 'apps/web/app/(public)/favorites/page.tsx', 'beforeMode': '100644', 'beforeSha256': '996326b560d90afde879700e5031b75634712ada3b88abcb369506f99563f499', 'afterMode': '100644', 'afterSha256': '2317c1e237fe0efaad12d350ba6431953d18ccd62b0d403f56070b6a61d0a21c'}, {'path': 'apps/web/app/(public)/page.tsx', 'beforeMode': '100644', 'beforeSha256': '794a2e7d8723f937223ac51bdd842ecff31dcac488a4a0f7213f3da90a7042e6', 'afterMode': '100644', 'afterSha256': 'e513149d46f87a12ccb45e87578152195b96d84d686b77d8fc1debfc70732161'}, {'path': 'apps/web/app/api/catalog/brand-counts/route.ts', 'beforeMode': '100644', 'beforeSha256': '9d19b3678932fe8c9722abe2329ba95794882cd87f294680fe1a1ecb3922a289', 'afterMode': '100644', 'afterSha256': '2a73b52f41fd1a29c4c76fb11b04618c5391ccf70cb616f250bd0e00e8320242'}, {'path': 'apps/web/app/api/catalog/colors/route.ts', 'beforeMode': '100644', 'beforeSha256': 'e65090a4cc3cfc3f39200c5d0878b8e070be8a8b41b4c4b6308751c1f7f57c86', 'afterMode': '100644', 'afterSha256': 'db981ec3a1d4e0c287894efe788a8b88d125c6007ff377ea21cff53a1ef322f0'}, {'path': 'apps/web/app/api/catalog/green/route.ts', 'beforeMode': '100644', 'beforeSha256': '20dff1e0e61f2dfd697c99d5b505e721c34618c195e4788aecd74d98a33a20e2', 'afterMode': '100644', 'afterSha256': '859a599fe5042a746a4e9efa4d0545b6741da44d0a4300d94fd59e35e099f04a'}, {'path': 'apps/web/app/api/catalog/home/route.ts', 'beforeMode': '100644', 'beforeSha256': 'b66e7a710482b3c42ff5b14de2997ae7574e0f3cd010e350860894ae3aed0b9f', 'afterMode': '100644', 'afterSha256': '338515c97a5f0afcf7f5e6244b2f5af26602faebde87d0cb52296778e19c3588'}, {'path': 'apps/web/app/api/catalog/models/route.ts', 'beforeMode': '100644', 'beforeSha256': 'ba5a2c7251798db33bbca0ccb32df3ea3e17d16bb95bb762c145cd8a75ebdcd2', 'afterMode': '100644', 'afterSha256': '7bd9d5a21ae3680632ce0e207d01a98c0e79d61574be4865878408a4aba0aeea'}, {'path': 'apps/web/app/api/catalog/recommendations/data.ts', 'beforeMode': '100644', 'beforeSha256': '5ef515ed9b4d2b6f78f77bd0962da593d10d685cceb2e0cd0fa98815a4e0521d', 'afterMode': '100644', 'afterSha256': 'cdfcc29ab829cbe1bfb8031b173ba15c06b12ff86aa3c26278e6e0e609620c7a'}, {'path': 'apps/web/app/api/catalog/saved-previews/route.ts', 'beforeMode': '100644', 'beforeSha256': '1a6abb7319c1c0cb68bad330756932e521e62cceaa221c02cd808b4d16b0943f', 'afterMode': '100644', 'afterSha256': '3bed1769a57ac603d0bdc787ee3701cbe43972788a398c3e8309480ef4d26ca0'}, {'path': 'apps/web/components/catalog/CatalogCard.tsx', 'beforeMode': '100644', 'beforeSha256': '0087df24ecb3bfc44a295c44ceaa7fc481ddbe10ee3d11cd8cc219cb1718a783', 'afterMode': '100644', 'afterSha256': '728d14252d2df4b989d637dd9d59711d0bbc70f9ad79774cecd759dd5370e5ad'}, {'path': 'apps/web/components/catalog/CatalogContent.tsx', 'beforeMode': '100644', 'beforeSha256': '9f3ab6dbe59593abb7d2b4fcdb735f319fcc6b22cca8012e1e2a42073ffd7368', 'afterMode': '100644', 'afterSha256': '41577b53edb2a89449a175f1bf20051ca0b801c68cbbbc924faeba6134469200'}, {'path': 'apps/web/components/catalog/CatalogFilters.tsx', 'beforeMode': '100644', 'beforeSha256': '983897583e6ac1a09e77c7ffd83aed27e1448526c660fb1712f7cfaf336b2379', 'afterMode': '100644', 'afterSha256': '584117f5dfd1813b77297cced2feec14d45799dbf9d3139e04098878c970983b'}, {'path': 'apps/web/components/catalog/CatalogPrice.tsx', 'beforeMode': '100644', 'beforeSha256': '99631ba7bc0cedd4138d806803ec3afe7a95f9bbe5d66087b355f90c6b55b181', 'afterMode': '100644', 'afterSha256': '9b2ed5cb405f2ec8e41cf43d1c401b55579fd2a78ff3241d84542fbff4ef0e75'}, {'path': 'apps/web/components/catalog/DealerGreenCatalog.tsx', 'beforeMode': '100644', 'beforeSha256': '99e862ef31dc8288ad4965a868089bb22fda2b3c546d9daabe88d2e2107da710', 'afterMode': '100644', 'afterSha256': 'be5cd037f17e5016532990b33dc9a0104106bb9b257e0a49a68b35e9df157bcc'}, {'path': 'apps/web/components/catalog/FavoriteToggle.tsx', 'beforeMode': '100644', 'beforeSha256': '47a70b8b719e2c99c4e252c21f6281ba14896f6dfa7c996685cbb13a86245f24', 'afterMode': '100644', 'afterSha256': '9149295811140810b01624e231d8813b3d19cedc904d0f70fba74fa4b0b37312'}, {'path': 'apps/web/components/catalog/GreenCornerCatalog.tsx', 'beforeMode': '100644', 'beforeSha256': '47a29d53c51349ded0da73a0bf3431ea7567952d8b0b65b5340b7e5734ab765a', 'afterMode': '100644', 'afterSha256': '7ff8f913056b5d36606f927e13bae6f4671aeb33134387690b70dd22221abd57'}, {'path': 'apps/web/components/catalog/InlineOfferParameters.tsx', 'beforeMode': '100644', 'beforeSha256': 'f758265fc578977ef723705009f5bf4f5455986a431dbf2f56897282f8d216e1', 'afterMode': '100644', 'afterSha256': '0f7267de30e62e246fa8d32a5c1472667458b94ecdb117770a52f2f954ccbe29'}, {'path': 'apps/web/components/catalog/PriceTrend.tsx', 'beforeMode': '100644', 'beforeSha256': 'b30d7186c70106e57367538014c0f2f4a2475a3df225ef6cc2bc5c2b46610e81', 'afterMode': '100644', 'afterSha256': 'db54b99e4fc7cbc85d9d70b2623e5870434201ca3d2e1c0d34e5ccf29741ba89'}, {'path': 'apps/web/components/catalog/ShareLinkButton.tsx', 'beforeMode': '100644', 'beforeSha256': '78c6915b287d53376085ffb1ca471450e0201fdf46502d3d5049d85ef9330a83', 'afterMode': '100644', 'afterSha256': '912351a87a531ae4c33e8785461ed10b6353ff5fbed12b91a59964ea3e26b894'}, {'path': 'apps/web/components/catalog/green-corner-load-more-action.tsx', 'beforeMode': '100644', 'beforeSha256': '51fd5d03c4514ce3eb555ccc61710f8432baa197c6c90c7250ec4027156439b6', 'afterMode': '100644', 'afterSha256': '5bf77e6de5e9145081d56454ab10a00bbecca7f2d8d8d9145f775e72b9dda8d5'}, {'path': 'apps/web/components/catalog/useSavedCalculationPreview.ts', 'beforeMode': '100644', 'beforeSha256': '37cdc381493bd64bc7360c93bbe4c553d445e1c03b1c7f48905ceb69d0ffd7fc', 'afterMode': '100644', 'afterSha256': 'fc801e0550b54e6d697d5f432bbb101b79e045c7cbab03fea0d72c84595422f2'}, {'path': 'apps/web/components/dealers/DealerOfferMarkets.tsx', 'beforeMode': '100644', 'beforeSha256': '83f5b5fefb361dc21caeec7fe17e305c0703cc08e0a6ede7ae0dc08aac54a273', 'afterMode': '100644', 'afterSha256': '0d86541ee41604c138f4aac165f93c23ff5df93ea02f40dbf5e76e12dbd00c84'}, {'path': 'apps/web/instrumentation.ts', 'beforeMode': '100644', 'beforeSha256': 'dadf29645f2bc644dbc246f11d204cb7ab6a00d7b7836123326a83b7c9d77206', 'afterMode': '100644', 'afterSha256': '650db75b6e3d53c8da8032c74288bd3f6165f59bc1ed15d8718f125d228f00b9'}, {'path': 'apps/web/lib/catalog/card-city-delivery.ts', 'beforeMode': '100644', 'beforeSha256': 'f28d9e9f1c4377fbbd53323745e33c8de6dd72a538e87a24ba3200b8ab469c8b', 'afterMode': '100644', 'afterSha256': 'd548072f26498819748559f2e5cdfae5f0c3a4061a6fef73fc3f269c020fedd3'}, {'path': 'apps/web/lib/catalog/display-enrichment.ts', 'beforeMode': '100644', 'beforeSha256': '6fe14ae813236d430897fe849fad5385c20fbd489ed358c0349a2fc1d117e38a', 'afterMode': '100644', 'afterSha256': 'ed480a3d409ea9570e20bad80dd3af6d122a7bab9e10529fbe57fa0c65e47f19'}, {'path': 'apps/web/lib/catalog/display-identity.ts', 'beforeMode': '100644', 'beforeSha256': '47b1560400108f1ef051284ed6886e3b98d5d78955d75c7974ee00e7f02e904f', 'afterMode': '100644', 'afterSha256': '2e833e35207b3d314ccef0212045c39f4b6665ef480f206e03d8386c7a459c6c'}, {'path': 'apps/web/lib/catalog/editorial.ts', 'beforeMode': '100644', 'beforeSha256': '614386a39756443b6ed4bd1ef4ea0a9d6e70986ff832db899b52101f58d0aef0', 'afterMode': '100644', 'afterSha256': '93b34151707f521bf73cda03d26c20a998350ed4934d44dcc0842da5f4525978'}, {'path': 'apps/web/lib/catalog/green-corner.ts', 'beforeMode': '100644', 'beforeSha256': '313c81f94dd3d016b1a17556e4f6212a16249af1cf95745f905944977bb20167', 'afterMode': '100644', 'afterSha256': '9007b63ccbf89b3c78ca2e387af106bbffbe3c0202b698b51e5f5e4484f4b8db'}, {'path': 'apps/web/lib/catalog/green-detail-presentation.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '75f4b490bc0f28fd04a3fff59801d2c5935886230fb0f278f6b7e473d5644194'}, {'path': 'apps/web/lib/catalog/green-local-reader.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '345ae8c64bb4762a2ed9c7cb43c88160eea5368deb6f9f31a75e8a75a374fa5c'}, {'path': 'apps/web/lib/catalog/green-prepared-guard.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'fdc02d42ceaa419134aadcd2e06cf8a6577305d0e52290274259a2c3df731425'}, {'path': 'apps/web/lib/catalog/green-saved-recommendations.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '52de36fb26109449519a08ef8dc98ff21d9bdea03f38acd4f6b2957082f94527'}, {'path': 'apps/web/lib/catalog/japan-delivered-preview.ts', 'beforeMode': '100644', 'beforeSha256': '1b74af472cbfd2934cf97cb65b832bbab134b966d17c03b316c754b53bccb4c3', 'afterMode': '100644', 'afterSha256': '00134b267462de84d7a9ed4a514e8be8ed8390ea75f5225deefc90c663cdc5c0'}, {'path': 'apps/web/lib/catalog/live-business-pricing.ts', 'beforeMode': '100644', 'beforeSha256': '2b79f0e9530e809805af50175e32a4c563af92a98001a715a3967d1b7fa0288b', 'afterMode': '100644', 'afterSha256': '6e2c1c921b9c164982bc51bf763ebd91146bb3af3c44834e80e8cb6f74bc2550'}, {'path': 'apps/web/lib/catalog/management-knowledge.ts', 'beforeMode': '100644', 'beforeSha256': '4f76cc185bf83039ece391ca560a8546cbeea5b67e7b7283094ae1b277574b4b', 'afterMode': '100644', 'afterSha256': 'e88697472dad411e172d51f00e23f20d417a8d71f485ba4b1dc1722a4b24d3e9'}, {'path': 'apps/web/lib/catalog/management-previews.ts', 'beforeMode': '100644', 'beforeSha256': 'd62edf2948a91a3bd8c86d7291cf9b1bc9dbbf4aaa247f5dbd7ce26d8a408b66', 'afterMode': '100644', 'afterSha256': '6cd3f090f311a5ac77d731bcb15af2757dc0c30b3c42027c2fda9f362e65682a'}, {'path': 'apps/web/lib/catalog/offer-display-data.ts', 'beforeMode': '100644', 'beforeSha256': '1f14dd096298af67eaa450ed7b3261fd0ad66806a70d5b83b60070bc7bbdf203', 'afterMode': '100644', 'afterSha256': '941489475bb206d3758b2ed28a57b09690da31ccd7a13b7ef835594ac256450e'}, {'path': 'apps/web/lib/catalog/offer-metadata.ts', 'beforeMode': '100644', 'beforeSha256': '43c19ce1def163ef3db702237ada1d314b5a3a0c0f12d5a6ddb147d3dce26392', 'afterMode': '100644', 'afterSha256': 'ec47c78ccf0a48e4133992d71051a70349c2705134a97fb6cf40a7ccdf06b1b6'}, {'path': 'apps/web/lib/catalog/offer-page-data.ts', 'beforeMode': '100644', 'beforeSha256': '41983e4fc43b81e4c69f0c29835cb866c1871918f0c81af39b4cb71abaf3c971', 'afterMode': '100644', 'afterSha256': '1ddf981c8b2511070dd69b81beae6d8e11371072a45f7e5262e20fcfffd15b6c'}, {'path': 'apps/web/lib/catalog/offer-parameter-draft.ts', 'beforeMode': '100644', 'beforeSha256': '175eeee1ec96b2b12172cd95ef26e0dcc03eb142219b1925da3728a09fc34e54', 'afterMode': '100644', 'afterSha256': 'e44ca4e3682905ae03fbb4d4bb196ae44909ae2666f424077819a5b22bf84dc0'}, {'path': 'apps/web/lib/catalog/offer-share.ts', 'beforeMode': '100644', 'beforeSha256': 'e1152aa4a50f4373bd006a3d2d96b7faa3f79a9530eb4867451327470cf60081', 'afterMode': '100644', 'afterSha256': '8212d91d223c16a8798c622cb34b0fa68eb3a87ff8a068e0cb0fdc5f10517c75'}, {'path': 'apps/web/lib/catalog/offer-structured-data.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'dc820cc6855ca00cf8c64e989f0e722be2b8a6642d55013d3886236b36ea6bb4'}, {'path': 'apps/web/lib/catalog/offer-url.ts', 'beforeMode': '100644', 'beforeSha256': 'e35fda0595c2788a05820c5d1f57d0b748627a5081d55bcff09b51afc27afb7f', 'afterMode': '100644', 'afterSha256': '4899064b4f399608d851effe0faeda4403c5f5e6c3c21d1c0883e894fff82bf1'}, {'path': 'apps/web/lib/catalog/presentation.ts', 'beforeMode': '100644', 'beforeSha256': '512109a47594be2d3a6a3e5179df02165114e4aebaecdd47c0132c9f297424c4', 'afterMode': '100644', 'afterSha256': '80f978289de7236f8687803f778f1a0e0cacaff658b12b74892d33b25207bbd5'}, {'path': 'apps/web/lib/catalog/safe-public-pricing.ts', 'beforeMode': '100644', 'beforeSha256': '9f0483a4f16c813d5c423304491d29879725b5f66c7b824582bfacd71061c96c', 'afterMode': '100644', 'afterSha256': '78abba022aba4f322b059a2f16f37dea3f3f41f7bfff1c22465d2632f333d5b8'}, {'path': 'apps/web/lib/catalog/saved-calculation-previews.ts', 'beforeMode': '100644', 'beforeSha256': 'f5bfbb98e37a7ff4916d4a064017dc41f19d9cc386f8c03e36c29120e88be5ba', 'afterMode': '100644', 'afterSha256': 'ff73124b34eac87c9c4bb4445262a699367fea65c2815069ecd98c0b99ccc2a4'}, {'path': 'apps/web/lib/catalog/short-share.ts', 'beforeMode': '100644', 'beforeSha256': 'a20c4be26cef93097fc69772ba5cd549e7b00306860804b82bb5aaac44dfcbe5', 'afterMode': '100644', 'afterSha256': 'bff662348676d28ab46d5d9e14304665e7f9a21f7dd0cf1835f630c527fafe91'}, {'path': 'apps/web/lib/catalog/source-table-displacement.ts', 'beforeMode': '100644', 'beforeSha256': '3768ea039694c69e4bd14840d18b390892ab8a403bb8060190d00ce59562dc32', 'afterMode': '100644', 'afterSha256': '98b0fc88b2123a8eb545906f742907e409c3fa0681ad5342ddec13fc643e2eb8'}, {'path': 'apps/web/lib/catalog/spec-normalization.ts', 'beforeMode': '100644', 'beforeSha256': '0662cbbf729d4a3aadcfadd75f60c49237f3ec48bf6614972b059f8e2a8b2cf6', 'afterMode': '100644', 'afterSha256': 'af7a116170a9034ea2d10b99e13fec392c078a7e68ac63fbbcc4403778aaf89c'}, {'path': 'apps/web/lib/catalog/storage.ts', 'beforeMode': '100644', 'beforeSha256': '2ea89850ffe157029b84d5219920ade58547a15c61b702db6cf73d3032ace28c', 'afterMode': '100644', 'afterSha256': '195eb543f9b2aa80ee7e09031029a58d2966a28b96d9bdc32594af5d8db04855'}, {'path': 'apps/web/lib/encyclopedia/calculation-index.ts', 'beforeMode': '100644', 'beforeSha256': 'e1deceebdaae7598d357879e286cb51a84ea9e3aeeb8677881dad065fe71d2c7', 'afterMode': '100644', 'afterSha256': 'b7ca1d5971e88151c583ac6e54f1c07b751f3d397d836b7b8926ad322567d43e'}, {'path': 'scripts/catalog-next/green-generation.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '6f7c6662be3c0775eb1cee818a3a4ba020f5a18c0b211940ac2561c42d8c3ff5'}, {'path': 'scripts/catalog-next/green-query-index.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '1202cfc3d63419582259ee160b18adcda8731bb8be6471b0f2d894807530b3a8'}, {'path': 'tests/ajes-japan-only.test.ts', 'beforeMode': '100644', 'beforeSha256': '54a52a1d544fddcbac6e21fbda3c930530c848cd260861d045f02f43c3e0a8c7', 'afterMode': '100644', 'afterSha256': '2c1fc1c26248480f2e03129a69b5b553f695f14971ddf929a8196963f8614e53'}, {'path': 'tests/browser/green-local-reader-fixture.tsx', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'f45b35f318af45d6187478f94e89335bf41809f116d31de79c1c71cae9a238b0'}, {'path': 'tests/browser/green-local-reader.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '1618eeacfd8b05fe9d3009da6663585c56cf7cdc8b634d0786741b2ce9318b50'}, {'path': 'tests/catalog-editable-power-scenario.test.ts', 'beforeMode': '100644', 'beforeSha256': '78a81b7ffb94ef8a83cdc5e1a14170b538395e2ba856f9c9262b90293d72ea9d', 'afterMode': '100644', 'afterSha256': '3c739d86ac31d6d6e4f6ea77e17bc8c1982b6c03b77f2be36e34f16de5576160'}, {'path': 'tests/catalog-market-page-boundary.test.ts', 'beforeMode': '100644', 'beforeSha256': '86f4794beb91040a08af3b83b89e9abac9292df7fe084332b47ba372444008c0', 'afterMode': '100644', 'afterSha256': '79185f965c8ac6bb3d487e96dd49c4d37947cb1272edd998bbe8057884ec6e09'}, {'path': 'tests/catalog-next-home-isolation.test.ts', 'beforeMode': '100644', 'beforeSha256': '0e1f5ed6ec3e16c94d038b2a33108b377d715e1d940560799a6309e2c7e2a473', 'afterMode': '100644', 'afterSha256': '16c037954ada09d611cc3a0dd481fc2072fb3ee23bd7cb86c42c903e3226e4dd'}, {'path': 'tests/catalog-next-home-parallel.test.ts', 'beforeMode': '100644', 'beforeSha256': '5bbd41331e93d6e884e8792b5916fc18c2fe15d9395df31a5e5218bb02dedbfd', 'afterMode': '100644', 'afterSha256': 'f27e439ed62ee5c197cc8c5fe6f10f1a624050398f774be448758d14bb03eddb'}, {'path': 'tests/catalog-next-local-reader.test.ts', 'beforeMode': '100644', 'beforeSha256': '885aedfdc857a9464b20dd1518e7fa0f4e3e3f9e9febcdee2a9be0a5c6c7393a', 'afterMode': '100644', 'afterSha256': '660866fb0f78d05ff17291ced01f9d9f3eeb600bab524449a6a06a2d4c1f55e7'}, {'path': 'tests/green-local-reader.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '9493af888e018cf17541205aad2f9d5432e02d83b5dcebad94a5cdb7a1d361ff'}, {'path': 'tests/green-offer-structured-data.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '5319f45ae87a7f6a132cdf4ade2698d3078e60726c968f998f113140cc0c145e'}, {'path': 'tests/helpers/green-local-reader-fixture.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'a62947d4b452a22805bb107dd91d5b9a350332180c973ace838595d7eb67714b'}, {'path': 'tests/home-initial-catalog.test.ts', 'beforeMode': '100644', 'beforeSha256': '5c5852384c43e089891d98ae2e785e0ce6a1caf8b63d8d37f6a0ef318dc52a74', 'afterMode': '100644', 'afterSha256': '16975688d9aa96cd85845cc04a2450d8130c65a694bcf36683b85f111cf76e71'}, {'path': 'tests/korea-local-reader.test.ts', 'beforeMode': '100644', 'beforeSha256': 'b1279eadfc78ffe990b6e00bd7ab829732a117c6377487e9d02056bc6f2a5c5b', 'afterMode': '100644', 'afterSha256': 'aaad983d0fbacf321e15c3753a5da37d24517e88f3b9cecaec7b119610f8432b'}, {'path': 'tests/offer-navigation-performance.test.ts', 'beforeMode': '100644', 'beforeSha256': '511006b09d9afecb17558798c2f713d8215f934d898ff9da363a0af6f5aa1019', 'afterMode': '100644', 'afterSha256': '02ffadc6dc42be5e422e2fb037ec885f74f2ee23747002c355c9763350cd422b'}, {'path': 'tests/prepared-china-detail-city.test.ts', 'beforeMode': '100644', 'beforeSha256': 'fedd7b23db711bbd50b01b251702e905ee46bc3c8c0301f4b6ee9a062cc97bfa', 'afterMode': '100644', 'afterSha256': 'c4dbb4015112514d03c37b904e720ebeacc6a7a851397f5a0308cb524d82028a'}, {'path': 'tests/public-page-recovery.test.ts', 'beforeMode': '100644', 'beforeSha256': '650954193bd9cab944c029f34cae1db3e1addd750b9d23822ee2c24917ddbd11', 'afterMode': '100644', 'afterSha256': 'c264465a74eac71a96c3309cf2217eec7bad199684453af29acff1d5b3120157'}, {'path': 'tests/uae-local-reader.test.ts', 'beforeMode': '100644', 'beforeSha256': 'f5a899ccf6782876489fa7822af3b02f7fba9647ac54a3ae6115727ef0c5ff3d', 'afterMode': '100644', 'afterSha256': 'a654dedf36b2735ed9b846da5621140c883fc9d78bb68aaa2f7bcad24050772a'}]
GREEN_LOCAL_CODE_FILES = {row['path'] for row in GREEN_LOCAL_REVIEWED_FILES}
GREEN_LOCAL_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'catalog-green-local-source-v1', 'retainedRuntime': '1d5bb7455c162a65bf06e1b20f392122badfad66', 'runtimeSha': 'b638952e1c32255b2aa44999894c4712532cdafb', 'runtimeTree': '04d2966ef769c9e959c46692ce09cc8836714e3d', 'runtimeDiffSha256': 'ec3bd02dbf3fd641430fd7d735ecc441c6beb109a30d8d03c386685f364ffa88', 'manifestSha256': '490b608d90ba6316f06624167724fedc7c05f688bf7ecb89db3233c5fee98730', 'files': 73}
GREEN_LOCAL_PRICING_ORIGINALS = {'apps/web/lib/catalog/live-business-pricing.ts': '2b79f0e9530e809805af50175e32a4c563af92a98001a715a3967d1b7fa0288b', 'apps/web/lib/catalog/editorial.ts': '614386a39756443b6ed4bd1ef4ea0a9d6e70986ff832db899b52101f58d0aef0', 'apps/web/lib/encyclopedia/calculation-index.ts': 'e1deceebdaae7598d357879e286cb51a84ea9e3aeeb8677881dad065fe71d2c7'}
GREEN_LOCAL_ROOT = Path('/opt/avtocena/catalog-green')
GREEN_LOCAL_MOUNT = '/run/avtocena-green-catalog'
GREEN_SOURCE_SCOPE_SHA256 = '56231302b07461c1692ad70f3bebe8f5ae3ab62091c24765a96b0b6332afb2ec'


# Exact Georgia successor; retained image is filled only from the accepted Green release.
GEORGIA_LOCAL_CODE_SCOPE = 'catalog-georgia-local-v1'
GEORGIA_LOCAL_TIMING_POLICY = 'georgia-functional-observed-timing-v1'
GEORGIA_LOCAL_PROTECTED_EXCEPTIONS = ['apps/web/lib/encyclopedia/calculation-index.ts']
GEORGIA_LOCAL_RETAINED = 'b638952e1c32255b2aa44999894c4712532cdafb'
GEORGIA_LOCAL_RETAINED_IMAGE = 'sha256:b0e38aa62d01ea5b06046a9b834159288835c3dbd5151fc2be424e865f8f2148'
GEORGIA_LOCAL_REVIEWED_FILES = [{'path': 'apps/web/app/(public)/api/catalog/search/route.ts', 'beforeMode': '100644', 'beforeSha256': '1a69bfaf8db629eae08aa36f0378fbea99a150dc487a01e538fea86c0b1a8e12', 'afterMode': '100644', 'afterSha256': 'e0c6a27bc0caa5ccb524ea318e2b5741a6d934d33935b7e9970e388379f72831'}, {'path': 'apps/web/app/(public)/cars/offer/[id]/layout.tsx', 'beforeMode': '100644', 'beforeSha256': '759fed0c364a895d275803cb84c0e97951502dd8c07c4ce4a7bb9ca181b11c63', 'afterMode': '100644', 'afterSha256': '550d52a6820d119b384d68bc0029fce7271085eae16b918dea8e444109162d92'}, {'path': 'apps/web/app/(public)/cars/offer/[id]/page.tsx', 'beforeMode': '100644', 'beforeSha256': '2b820b2f98b681208456bb7bf027f37d3b3f7418276c0ebbc71773e08442122e', 'afterMode': '100644', 'afterSha256': '53fc66ef6b77aef02bc8f68db717d2feb4efb89f28ac100d5776f7fbe047df15'}, {'path': 'apps/web/app/api/catalog/brand-counts/route.ts', 'beforeMode': '100644', 'beforeSha256': '2a73b52f41fd1a29c4c76fb11b04618c5391ccf70cb616f250bd0e00e8320242', 'afterMode': '100644', 'afterSha256': 'a92b369cd9f7d8b87908fc9de3145a73d96b076f9dbcd530e450de543d4113de'}, {'path': 'apps/web/app/api/catalog/colors/route.ts', 'beforeMode': '100644', 'beforeSha256': 'db981ec3a1d4e0c287894efe788a8b88d125c6007ff377ea21cff53a1ef322f0', 'afterMode': '100644', 'afterSha256': '20b9dc35324e8350903030c991ab69a998c7adcdeb9ca7c66b9a0f09041665b6'}, {'path': 'apps/web/app/api/catalog/georgia/route.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'a9ff722946e9614697a48d789476d8812b9066f5224f3b61edc14f02a6738cd0'}, {'path': 'apps/web/app/api/catalog/models/route.ts', 'beforeMode': '100644', 'beforeSha256': '7bd9d5a21ae3680632ce0e207d01a98c0e79d61574be4865878408a4aba0aeea', 'afterMode': '100644', 'afterSha256': 'fd655cfe2aaa49304b951a2dbc92f18178342c2e79bdc59a74151eb5329cb1b5'}, {'path': 'apps/web/app/api/catalog/recommendations/data.ts', 'beforeMode': '100644', 'beforeSha256': 'cdfcc29ab829cbe1bfb8031b173ba15c06b12ff86aa3c26278e6e0e609620c7a', 'afterMode': '100644', 'afterSha256': '84ec059f55921a7e0431a783c5adb1f0b6220a1e481797f829a7ed0e84cd08c8'}, {'path': 'apps/web/app/api/catalog/saved-previews/route.ts', 'beforeMode': '100644', 'beforeSha256': '3bed1769a57ac603d0bdc787ee3701cbe43972788a398c3e8309480ef4d26ca0', 'afterMode': '100644', 'afterSha256': '5394b67041667f5ad708a934bdf276018a3ef053154a3a3a23ecab6cb0158353'}, {'path': 'apps/web/components/catalog/CatalogCard.tsx', 'beforeMode': '100644', 'beforeSha256': '728d14252d2df4b989d637dd9d59711d0bbc70f9ad79774cecd759dd5370e5ad', 'afterMode': '100644', 'afterSha256': 'c9c0b2f6db1484d7b86210ca8e16f913195db073f668449cbe0d53bef666417f'}, {'path': 'apps/web/components/catalog/CatalogContent.tsx', 'beforeMode': '100644', 'beforeSha256': '41577b53edb2a89449a175f1bf20051ca0b801c68cbbbc924faeba6134469200', 'afterMode': '100644', 'afterSha256': 'f5ddd3862669640321de0a03dce6eadbd3302202e5071a45ee2f826eba4d25cc'}, {'path': 'apps/web/components/catalog/CatalogFilters.tsx', 'beforeMode': '100644', 'beforeSha256': '584117f5dfd1813b77297cced2feec14d45799dbf9d3139e04098878c970983b', 'afterMode': '100644', 'afterSha256': 'f46bba2ef0f7f174011edd2d82b42c66cf8da1d576c8a05db4333c16e9c75d07'}, {'path': 'apps/web/components/catalog/CatalogPrice.tsx', 'beforeMode': '100644', 'beforeSha256': '9b2ed5cb405f2ec8e41cf43d1c401b55579fd2a78ff3241d84542fbff4ef0e75', 'afterMode': '100644', 'afterSha256': '8e456f9747b96ed2be5f20452958aa3c0f79f51fc0a598d4f2b6079fa6ffbeec'}, {'path': 'apps/web/components/catalog/FavoriteToggle.tsx', 'beforeMode': '100644', 'beforeSha256': '9149295811140810b01624e231d8813b3d19cedc904d0f70fba74fa4b0b37312', 'afterMode': '100644', 'afterSha256': '2c1bf63bd5bc7fe236f35215e6036e003ea6a013f9db2c7f5639379b36f33bc8'}, {'path': 'apps/web/components/catalog/GeorgiaCatalog.tsx', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '1ded9574dee2e504e271eed282e47e072eb898f00605624e38c1a05bfd0ebee6'}, {'path': 'apps/web/components/catalog/InlineOfferParameters.tsx', 'beforeMode': '100644', 'beforeSha256': '0f7267de30e62e246fa8d32a5c1472667458b94ecdb117770a52f2f954ccbe29', 'afterMode': '100644', 'afterSha256': 'e8d7541afa3365ce4e84189951f605408e327d369de80b88fdf20937e688e703'}, {'path': 'apps/web/components/catalog/PriceTrend.tsx', 'beforeMode': '100644', 'beforeSha256': 'db54b99e4fc7cbc85d9d70b2623e5870434201ca3d2e1c0d34e5ccf29741ba89', 'afterMode': '100644', 'afterSha256': 'deb40e0e194d54dbb9885be63df5b058dc5949f034025a5bfc2fae8f4bc78d4d'}, {'path': 'apps/web/components/catalog/ShareLinkButton.tsx', 'beforeMode': '100644', 'beforeSha256': '912351a87a531ae4c33e8785461ed10b6353ff5fbed12b91a59964ea3e26b894', 'afterMode': '100644', 'afterSha256': '11afa5b3d06e82229100f152daa1c66b4c0dd3c9b78dbb8c5508f10f3eeea9e7'}, {'path': 'apps/web/components/catalog/VehicleModelSearch.tsx', 'beforeMode': '100644', 'beforeSha256': 'ae143501a90ba7c21fc93d4be779226c1faf55e7c2b80b090b95ffde7ec3a9a9', 'afterMode': '100644', 'afterSha256': 'ab798b6aaf76fbb6c4da4edbb360988ceb221ac1fc2aed0d97a09685b67b7b23'}, {'path': 'apps/web/components/catalog/catalog-load-more-action.tsx', 'beforeMode': '100644', 'beforeSha256': 'd16e92ad336405f57c55ee27a5a034834e181a9ca6f010d4f0c300f50c9ea624', 'afterMode': '100644', 'afterSha256': '41b6c6ce7a71681686fd5eb3ba16f36aa669a31c64a9fcb61d3d623045cf0750'}, {'path': 'apps/web/components/catalog/useSavedCalculationPreview.ts', 'beforeMode': '100644', 'beforeSha256': 'fc801e0550b54e6d697d5f432bbb101b79e045c7cbab03fea0d72c84595422f2', 'afterMode': '100644', 'afterSha256': '3cc7e3ffbc507bf9d3b76ae284528d2fc6e836d4b58ba8cbb31b6360bfd4f47e'}, {'path': 'apps/web/instrumentation.ts', 'beforeMode': '100644', 'beforeSha256': '650db75b6e3d53c8da8032c74288bd3f6165f59bc1ed15d8718f125d228f00b9', 'afterMode': '100644', 'afterSha256': '9dc75aab0f06c546950d3b849105cdaf9d49a220ffe97ce033a201f3941ec168'}, {'path': 'apps/web/lib/catalog/autopapa-georgia-source.ts', 'beforeMode': '100644', 'beforeSha256': '36f8e7e81dc9ecf3d3b31b43b79f1affaa444d50e0f5da3df51a1531d802c58f', 'afterMode': '100644', 'afterSha256': '1aee80ba6773a105cc6b933da8006698c6708eb92494614280e5a07cddadad4c'}, {'path': 'apps/web/lib/catalog/card-city-delivery.ts', 'beforeMode': '100644', 'beforeSha256': 'd548072f26498819748559f2e5cdfae5f0c3a4061a6fef73fc3f269c020fedd3', 'afterMode': '100644', 'afterSha256': '26ca62a3ff2b0966b78226a4189198994a4b966d661b6656baa92157470d4e19'}, {'path': 'apps/web/lib/catalog/display-enrichment.ts', 'beforeMode': '100644', 'beforeSha256': 'ed480a3d409ea9570e20bad80dd3af6d122a7bab9e10529fbe57fa0c65e47f19', 'afterMode': '100644', 'afterSha256': '41d9d1e56eab466c875853b91a6a9889944b659a9df7233c211abdf2f528fffe'}, {'path': 'apps/web/lib/catalog/display-identity.ts', 'beforeMode': '100644', 'beforeSha256': '2e833e35207b3d314ccef0212045c39f4b6665ef480f206e03d8386c7a459c6c', 'afterMode': '100644', 'afterSha256': '62c4a4411f19f80172159f8fe17d2215e5dd775818a0082ef155e94fd3779c5a'}, {'path': 'apps/web/lib/catalog/editorial.ts', 'beforeMode': '100644', 'beforeSha256': '93b34151707f521bf73cda03d26c20a998350ed4934d44dcc0842da5f4525978', 'afterMode': '100644', 'afterSha256': 'cba06a05ec32022f9fc5f31e4886cccb4131033abaa56aac265568485b06f1ff'}, {'path': 'apps/web/lib/catalog/georgia-detail-presentation.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'e9ead5c37447d887ee0bf971a1d88c6a4e6753e05fce18bf1e982064c5648d33'}, {'path': 'apps/web/lib/catalog/georgia-local-reader.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '024f23aae95d37f73cd26366131e4c4451114e545d90bedd80801a9df048dfd0'}, {'path': 'apps/web/lib/catalog/georgia-prepared-guard.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '7e87903e27f0e5f1c51739fde2083577cc7817c76dc5a35e1cc031c2be85ec72'}, {'path': 'apps/web/lib/catalog/georgia-saved-recommendations.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '69e049cc6cfb0c05af62ff1de4708ff306a869e067ed38d4c21d003c5ced9019'}, {'path': 'apps/web/lib/catalog/georgia-year-policy.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'dc1c03ee33501505324036d677ccf23845df40954a9b6f9ea6d766a1eb31401c'}, {'path': 'apps/web/lib/catalog/inventory-admission.ts', 'beforeMode': '100644', 'beforeSha256': '0f0e77ee70eecff70702c594f8517251bbd2ea0e3f427bf169e9d3d5b8a7a866', 'afterMode': '100644', 'afterSha256': 'd35f6a29970333aaeaa5150aef3b6abce1d42e58b0cc2bf596222306ac97b124'}, {'path': 'apps/web/lib/catalog/japan-delivered-preview.ts', 'beforeMode': '100644', 'beforeSha256': '00134b267462de84d7a9ed4a514e8be8ed8390ea75f5225deefc90c663cdc5c0', 'afterMode': '100644', 'afterSha256': 'a19bfb40177190ee67c4e71d84d192489df2582f4f888249cec763fe59e46d43'}, {'path': 'apps/web/lib/catalog/live-business-pricing.ts', 'beforeMode': '100644', 'beforeSha256': '6e2c1c921b9c164982bc51bf763ebd91146bb3af3c44834e80e8cb6f74bc2550', 'afterMode': '100644', 'afterSha256': '335ba235286b5a8df524890a2fb9e7e22f5e4f2a83937e39af674ee017a73430'}, {'path': 'apps/web/lib/catalog/management-knowledge.ts', 'beforeMode': '100644', 'beforeSha256': 'e88697472dad411e172d51f00e23f20d417a8d71f485ba4b1dc1722a4b24d3e9', 'afterMode': '100644', 'afterSha256': '3176f8bfcbcfbb6947419bf39bd2d6614ddd52616445d31326cce87a074a4914'}, {'path': 'apps/web/lib/catalog/management-previews.ts', 'beforeMode': '100644', 'beforeSha256': '6cd3f090f311a5ac77d731bcb15af2757dc0c30b3c42027c2fda9f362e65682a', 'afterMode': '100644', 'afterSha256': 'd4c04d2d45f18ceb18808d4564478105c6e0a727f767ba95598275e813c8dbc7'}, {'path': 'apps/web/lib/catalog/market-page.ts', 'beforeMode': '100644', 'beforeSha256': '2dccc06bb739a9cee142275c5544d81860b0fe260f0f266cdd788452fe4ac97b', 'afterMode': '100644', 'afterSha256': '74ff0046313b28464cece26b92f38b0f5b574e5f3cc138bbb196cb7471bc7140'}, {'path': 'apps/web/lib/catalog/myauto-list-source.ts', 'beforeMode': '100644', 'beforeSha256': 'f26edbb410db4885edfb2b80e02e1a3be3fa0afe75e023f3751c8c04ac0167ee', 'afterMode': '100644', 'afterSha256': '0bb05c763919823af286687c7d4acc4c0fdb5f37d2c926eec689c7e9e31512ba'}, {'path': 'apps/web/lib/catalog/offer-display-data.ts', 'beforeMode': '100644', 'beforeSha256': '941489475bb206d3758b2ed28a57b09690da31ccd7a13b7ef835594ac256450e', 'afterMode': '100644', 'afterSha256': 'c5b6cc06f329f14edf2fd6c85c568610780c28da253a7f91a689946ca7f31e9b'}, {'path': 'apps/web/lib/catalog/offer-metadata.ts', 'beforeMode': '100644', 'beforeSha256': 'ec47c78ccf0a48e4133992d71051a70349c2705134a97fb6cf40a7ccdf06b1b6', 'afterMode': '100644', 'afterSha256': 'e99be7ac3551560a8cef5415a288cab0df03c090c0ba1f13b866be97a7fde1cb'}, {'path': 'apps/web/lib/catalog/offer-page-data.ts', 'beforeMode': '100644', 'beforeSha256': '1ddf981c8b2511070dd69b81beae6d8e11371072a45f7e5262e20fcfffd15b6c', 'afterMode': '100644', 'afterSha256': 'a9c1b057ed86df90b5c0471fabdd813a4937482636fd263b49c74fc42403dbfe'}, {'path': 'apps/web/lib/catalog/offer-quality.ts', 'beforeMode': '100644', 'beforeSha256': '4e9404fbbe08c65bd93b25cb6dca0d564beaf28f0757c0c154ec77ba3ffb87b2', 'afterMode': '100644', 'afterSha256': '0ff7b5e51cc4c3bd0a1ab43a4cf138147bb21895a29ae7af73732962af1bf091'}, {'path': 'apps/web/lib/catalog/offer-share.ts', 'beforeMode': '100644', 'beforeSha256': '8212d91d223c16a8798c622cb34b0fa68eb3a87ff8a068e0cb0fdc5f10517c75', 'afterMode': '100644', 'afterSha256': 'd3c36b008ff336752389c0b4c38729b75758f5ec716260c64f729899144e89f5'}, {'path': 'apps/web/lib/catalog/offer-structured-data.ts', 'beforeMode': '100644', 'beforeSha256': 'dc820cc6855ca00cf8c64e989f0e722be2b8a6642d55013d3886236b36ea6bb4', 'afterMode': '100644', 'afterSha256': '2e26a30fa544e8a19e47ca71afeea2bd0db7940132aa219b6fdc8c71229177e4'}, {'path': 'apps/web/lib/catalog/offer-url.ts', 'beforeMode': '100644', 'beforeSha256': '4899064b4f399608d851effe0faeda4403c5f5e6c3c21d1c0883e894fff82bf1', 'afterMode': '100644', 'afterSha256': 'f4587e6f917a009baf0be682c53b1e0f9f3ac862e4e2b71ae7bfcd3ed2cdc1e0'}, {'path': 'apps/web/lib/catalog/safe-public-pricing.ts', 'beforeMode': '100644', 'beforeSha256': '78abba022aba4f322b059a2f16f37dea3f3f41f7bfff1c22465d2632f333d5b8', 'afterMode': '100644', 'afterSha256': 'abff7323510473d036c35f226b83447f62bb6f0a356173088b05a184408f28ae'}, {'path': 'apps/web/lib/catalog/saved-calculation-previews.ts', 'beforeMode': '100644', 'beforeSha256': 'ff73124b34eac87c9c4bb4445262a699367fea65c2815069ecd98c0b99ccc2a4', 'afterMode': '100644', 'afterSha256': '85210ec7dcd3780709abbae3f5d8f2612b86849ff28526f88a475e48c4a3c95a'}, {'path': 'apps/web/lib/catalog/short-share.ts', 'beforeMode': '100644', 'beforeSha256': 'bff662348676d28ab46d5d9e14304665e7f9a21f7dd0cf1835f630c527fafe91', 'afterMode': '100644', 'afterSha256': '30a8455549fb179f8a22467b7e8138a8cebed6f96b878601ec72b74eb07e5567'}, {'path': 'apps/web/lib/catalog/source-table-displacement.ts', 'beforeMode': '100644', 'beforeSha256': '98b0fc88b2123a8eb545906f742907e409c3fa0681ad5342ddec13fc643e2eb8', 'afterMode': '100644', 'afterSha256': '0a1424390179a49f81d5b5ddb9e6886f90dbe0a27113cfa443d04881fdb0f703'}, {'path': 'apps/web/lib/catalog/spec-normalization.ts', 'beforeMode': '100644', 'beforeSha256': 'af7a116170a9034ea2d10b99e13fec392c078a7e68ac63fbbcc4403778aaf89c', 'afterMode': '100644', 'afterSha256': '1215bbed4105bc754c21dfd22fc2015a6d2c3afd6e1339cb3e37ebce7e8ad044'}, {'path': 'apps/web/lib/catalog/storage.ts', 'beforeMode': '100644', 'beforeSha256': '195eb543f9b2aa80ee7e09031029a58d2966a28b96d9bdc32594af5d8db04855', 'afterMode': '100644', 'afterSha256': '4dea231d5700b93e093b722c69d523d9a99275ab18ff8308e21ba6b02cee0c95'}, {'path': 'apps/web/lib/encyclopedia/calculation-index.ts', 'beforeMode': '100644', 'beforeSha256': 'b7ca1d5971e88151c583ac6e54f1c07b751f3d397d836b7b8926ad322567d43e', 'afterMode': '100644', 'afterSha256': '8e73d1cab3dc53ddbfa4c81a38ff5db3f58eac1af50383e8b4c38a62a847ad89'}, {'path': 'apps/web/lib/location/selected-city.ts', 'beforeMode': '100644', 'beforeSha256': 'f20121ef9a84d3ebb5528a7a8ea33d25b65dacea41cc889adf530ac50d6ca044', 'afterMode': '100644', 'afterSha256': 'd704353f2655fd92e18fa975700a7e38ab1185ea4956099248566607c7bcd9f8'}, {'path': 'scripts/catalog-next/georgia-generation.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '4e0a4bea84aa7cfc6257baf5a170571b6241dfc84f354c4f8f794a70a92fa912'}, {'path': 'scripts/catalog-next/georgia-query-index.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '0d49c591c5192b8b2e745b40dfd9652119801b9a0d831a61fcfeaae6f2b47135'}, {'path': 'tests/browser/georgia-local-reader-fixture.tsx', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '8599e5eda6ff76225dca7f6b8cbb842fcd8f30de60fa8dfb1af0db13d0422e4a'}, {'path': 'tests/browser/georgia-local-reader.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'c5646f3df2f6dbd9ce534b39ef054451e6834aba81af6515202999998bc20c6e'}, {'path': 'tests/catalog-editable-power-scenario.test.ts', 'beforeMode': '100644', 'beforeSha256': '3c739d86ac31d6d6e4f6ea77e17bc8c1982b6c03b77f2be36e34f16de5576160', 'afterMode': '100644', 'afterSha256': '41d102cd30c72552b5f3180dc04db1aeb34f65716fab2b665f0bc91ec4f82fba'}, {'path': 'tests/catalog-model-year-quota.test.ts', 'beforeMode': '100644', 'beforeSha256': '0677ff8a0dedf3cec4dadcffeb23c3c33b289798ce460bab5808f6752ac4d062', 'afterMode': '100644', 'afterSha256': 'd22c3ebef213062251326f1778c2a6165b3c3be3cc8054d399767ba925ea8527'}, {'path': 'tests/catalog-operations.test.ts', 'beforeMode': '100644', 'beforeSha256': 'cf4fb75930a804519def73f5beade14b9226d6283be89933fa66fbb1bdd063b2', 'afterMode': '100644', 'afterSha256': 'a7937298252c10a8b0c8ac29f35cdb96df88365c2ae18c24b97e290aa1315532'}, {'path': 'tests/catalog-owner-open-inventory.test.ts', 'beforeMode': '100644', 'beforeSha256': '7dd56057bf07d39446dca75025d8cc54c91897652ef28eb0fada853747988737', 'afterMode': '100644', 'afterSha256': 'f529e5854ba82606ea441e360da0657e2b1b47cf77765ed42c2b38691371b9c1'}, {'path': 'tests/china-year-policy.test.ts', 'beforeMode': '100644', 'beforeSha256': 'd1a034c3514d6432347153e511103b88d308769daf8fc0bc4de55679c5f5c0b2', 'afterMode': '100644', 'afterSha256': '3f1f36aec3df90efc63fa20bbc0b45e40328d387812381824376c4330de3aafc'}, {'path': 'tests/georgia-composite-reader.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '1303f8cbc0c39df163516d3ef832db294b616e8f4efd468604f4146c7754e006'}, {'path': 'tests/georgia-local-reader.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'f9d345f39d93a5ca9cdd9a3473461bb800353b7302ef478377d987a3cd151a65'}, {'path': 'tests/georgia-offer-structured-data.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'd7a08a3d6a9485666a2a3d7a6f7d2733f93b59047178c2e55440a1aca8ccc6f6'}, {'path': 'tests/georgia-year-policy.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '6f1513f4172fbdc1787678a8e73bce3f0c762ee77405c4692a163750267693f1'}, {'path': 'tests/helpers/georgia-local-reader-fixture.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'a1721f379e0f33ddbaeb07ceac75f021c9c30db0a60a567fb9b32ebbd8536232'}, {'path': 'tests/home-editorial-empty.test.ts', 'beforeMode': '100644', 'beforeSha256': '11c54457a34716224f040ed06219e621e02a8ed119b787abffd863112689e917', 'afterMode': '100644', 'afterSha256': '379900d6a4136b09220bfe3a2f410f6b4d0549174487c1787733e0907cbb5cb9'}, {'path': 'tests/korea-year-policy.test.ts', 'beforeMode': '100644', 'beforeSha256': 'eec283ff2bb733c1a2163f760337fe277f7709a9de2215b73f5002086eefe0e3', 'afterMode': '100644', 'afterSha256': '4eeb9dd3ace826ffdce956b75c745878244ec983ab6053f53b01b3304645eb60'}, {'path': 'tests/offer-navigation-performance.test.ts', 'beforeMode': '100644', 'beforeSha256': '02ffadc6dc42be5e422e2fb037ec885f74f2ee23747002c355c9763350cd422b', 'afterMode': '100644', 'afterSha256': '0f6f431049bd5b6f45e582cc5a9dee81e72143e8f3abf31556e4ea4449c4198c'}, {'path': 'tests/prepared-china-detail-city.test.ts', 'beforeMode': '100644', 'beforeSha256': 'c4dbb4015112514d03c37b904e720ebeacc6a7a851397f5a0308cb524d82028a', 'afterMode': '100644', 'afterSha256': '67b4de7867f94f3b87a9d420e6068ec48956955bd2669fd4f2639adc987ed558'}]
GEORGIA_LOCAL_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'catalog-georgia-local-source-v1', 'retainedRuntime': 'b638952e1c32255b2aa44999894c4712532cdafb', 'runtimeSha': '21abbc5081cfda6175d237fd3a3b11c0d6b7194b', 'runtimeTree': '6a5af28bd375e828c31255a207c0d2c5fd4419b2', 'runtimeDiffSha256': '547e91aee68c646ffee42aa725dc364be6116547b46077eda4918c11932a4cb3', 'manifestSha256': 'b2268eff37c5da4f8ef6ac4459a6d3b4f78b0bdf5f3f8cbe5431781b3a338349', 'files': 72}
GEORGIA_LOCAL_PRICING_ORIGINALS = {'apps/web/lib/catalog/live-business-pricing.ts': '6e2c1c921b9c164982bc51bf763ebd91146bb3af3c44834e80e8cb6f74bc2550', 'apps/web/lib/catalog/editorial.ts': '93b34151707f521bf73cda03d26c20a998350ed4934d44dcc0842da5f4525978', 'apps/web/lib/encyclopedia/calculation-index.ts': 'b7ca1d5971e88151c583ac6e54f1c07b751f3d397d836b7b8926ad322567d43e'}
GEORGIA_LOCAL_REQUIRED_FILES = {'apps/web/lib/catalog/georgia-local-reader.ts', 'scripts/catalog-next/georgia-query-index.mjs', 'apps/web/lib/catalog/georgia-prepared-guard.ts'}
GEORGIA_LOCAL_CODE_FILES = {row['path'] for row in GEORGIA_LOCAL_REVIEWED_FILES}
GEORGIA_LOCAL_ROOT = Path('/opt/avtocena/catalog-georgia')
GEORGIA_LOCAL_MOUNT = '/run/avtocena-georgia-catalog'
GEORGIA_BUNDLED_RUNTIME = '1d5bb7455c162a65bf06e1b20f392122badfad66'
GEORGIA_BUNDLED_RUNTIME_TREE = '7cd6380a11f4daf812974b06b44cc3aa0cb81248'
# Exact Georgia reader inventory includes legacy direct vehicle-knowledge JSON.
# Whole archives also bind ancillary files; only selected files enter the pricing receipt.
GEORGIA_BUNDLED_GIT_FILES = [{'path': 'data/catalog/knowledge-core/chunks/models-0001.json', 'gitBlobSha1': '0f3aab7b7c5af10fc621d221754fee42ee0365d7'}, {'path': 'data/catalog/knowledge-core/chunks/models-0002.json', 'gitBlobSha1': 'ef632b550d2fc99e55633eec445ff978ef2e8afd'}, {'path': 'data/catalog/knowledge-core/chunks/models-0003.json', 'gitBlobSha1': '3bb46e3a13c8dba8b0cf0b7941ea3e69344266a7'}, {'path': 'data/catalog/knowledge-core/chunks/models-0004.json', 'gitBlobSha1': 'c748ff6381314c51187c9e22b1e5e6d61aaaa7d2'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0001.json', 'gitBlobSha1': 'e221bb642efe2b7051582033c30d9369de55f5d6'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0002.json', 'gitBlobSha1': '981aa845a76e33b931b631b83911919df9bca890'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0003.json', 'gitBlobSha1': '76ff8c0872a7845fb214f00032038c8e3d62f067'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0004.json', 'gitBlobSha1': '53ea4e27f13c04ab6742ffd5c5bdfa50b6409b1a'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0005.json', 'gitBlobSha1': '9b51280a1d6353f125a51cb5be04e52bedd07d22'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0006.json', 'gitBlobSha1': 'c611e65f2ca8c87e9e44e067bba6a690aee872fd'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0007.json', 'gitBlobSha1': 'bb32f6505643a3354950ad861ce6cd1ce81400d5'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0008.json', 'gitBlobSha1': '2ba620983a0ce8f3763d042c1476f861766a77cc'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0009.json', 'gitBlobSha1': '6977229686da50228542ef60ec799e9bc4d1b57f'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0010.json', 'gitBlobSha1': 'e51013dd43d4e935b69966ae0eec71cfefee258f'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0011.json', 'gitBlobSha1': '2d4d71efa6048a354d345fea3368547327b3cf93'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0012.json', 'gitBlobSha1': '73e3868171bd2eab54012f57a238cbe14814d47d'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0013.json', 'gitBlobSha1': '6d21f92966d5afab2ed3827c28788b075501dd83'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0014.json', 'gitBlobSha1': 'c8aec41dd5f1b5182251e1db381556e72d16371f'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0015.json', 'gitBlobSha1': '3fbbc2f608d5e9f1aa259eb78064b5f7ea3ee70e'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0016.json', 'gitBlobSha1': 'ae9d6e8ae278e7cd8306b97571266f17e56c7a60'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0017.json', 'gitBlobSha1': '0b215849f32f45cffe6d7bb00301ec683d119196'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0018.json', 'gitBlobSha1': 'c45cf4e350e4b10f4b8ebdc9b4efe6c81f38cac0'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0019.json', 'gitBlobSha1': '6ff0f22a5d442440e5fc0997d29fb5aad350ad77'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0020.json', 'gitBlobSha1': '9f61efae9e05cd2025f1f6690b584f8f3e041040'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0021.json', 'gitBlobSha1': 'd71345c03cb5c2a042c26d2ea69e84d7c66763b5'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0022.json', 'gitBlobSha1': 'c361f4a417a711cb2986ce1d83e5d861a1a1d446'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0023.json', 'gitBlobSha1': '0888d11a75bd8d2e5ba7502344a1a7f58c0fbfcb'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0024.json', 'gitBlobSha1': '1fa52126d895948a5c16b56ce4a92dd4dd8b8b91'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0025.json', 'gitBlobSha1': 'f0e6eb9e6f2e07bb945d4d55030c646eccab35de'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0026.json', 'gitBlobSha1': 'e539e9ad36dbc9242edcbfd0a9119600088fc0dd'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0027.json', 'gitBlobSha1': '4051096333ba0eb989168ab6f4c24cc813595479'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0028.json', 'gitBlobSha1': 'deb785efb0e7560cae55c4ed8b1ab98136c3746b'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0029.json', 'gitBlobSha1': 'fa799b0fb05019d025152bec3d07903e76a0c0e6'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0030.json', 'gitBlobSha1': '769d7706c0bbb918f1bd18bd757315563d5bc1b1'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0031.json', 'gitBlobSha1': 'b6aaa7fd27c34fc1ffb079bdb5b973233dbc690a'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0032.json', 'gitBlobSha1': 'c7eab0c0a99db342d89049648a9dd8af293358a4'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0033.json', 'gitBlobSha1': 'cd2c966c1dd89a5d4f007fbb9fc1613553485ea9'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0034.json', 'gitBlobSha1': '6286b6f1c13faf411b00402c46966433689c4e31'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0035.json', 'gitBlobSha1': '13ab02877a3ba538ec37fa7b74c6fe902ad12740'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0036.json', 'gitBlobSha1': '004e484a4a1671ce0e15f13d119517c72fb391ef'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0037.json', 'gitBlobSha1': 'ca7ab53c8895621599891cfcea682675103fd8c9'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0038.json', 'gitBlobSha1': '76a045507421d986fefcb089f2dad47d9a50e805'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0039.json', 'gitBlobSha1': '9fb63a3adb27dc09ecf69f416ae9e2d72b8859ff'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0040.json', 'gitBlobSha1': '77ca1c4ef612098a9acb4492ab36840ff1c9c132'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0041.json', 'gitBlobSha1': 'bbf5b31bb4b41d54e34af73f92a28083cf158e89'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0042.json', 'gitBlobSha1': '4a32716bc00f5d35365e99dadfdd595a09ef47c4'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0043.json', 'gitBlobSha1': 'b0852e82477a96a8d417963694bab9e29d8bed21'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0044.json', 'gitBlobSha1': 'e1664dcbb53ec6ec7af96b8201a5ebc0df02babe'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0045.json', 'gitBlobSha1': 'd4666cf5c0ffe01e5df83896af2d887d20f843d1'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0046.json', 'gitBlobSha1': '03ef1570b5538ddcd96ed01a2a2da1c65388e927'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0047.json', 'gitBlobSha1': '1c51a5102fb800ca1b5ae5b5ace0ba93948b7d22'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0048.json', 'gitBlobSha1': 'ea00dfc306a496f098782c26473073cb4644f839'}, {'path': 'data/catalog/knowledge-core/chunks/variants-0049.json', 'gitBlobSha1': '73cc533d827eb5f1fdf6a5f4a97dc08531a28e0c'}, {'path': 'data/catalog/knowledge-core/manifest.json', 'gitBlobSha1': 'a5ec772a739bc564ef6dc461a5533819b00a92ef'}, {'path': 'data/catalog/power-knowledge/vehicles.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/power-reference/30-minute-power.json', 'gitBlobSha1': '76f476ead4f82b191a2b047e9df6e62ec54d6d46'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/brands-0001.json', 'gitBlobSha1': '5cea6a0202e6ad0986bb5f23518d2bbb0cdd2f1c'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/brands-0002.json', 'gitBlobSha1': 'ca4d5e78629e4c7567d67930d02654a78ce7e1df'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/models-0001.json', 'gitBlobSha1': 'a837e4b1f0189cbef6f0649531216a6b96c7f0ea'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/models-0002.json', 'gitBlobSha1': 'cfa44e5ba379740140f8965ebd62a568ed0ecaf2'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/models-0003.json', 'gitBlobSha1': 'bfb24158e9c55d92a715dee00ab9ad429d0484ba'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/models-0004.json', 'gitBlobSha1': 'b3d96eb4efe61232bba3e748ca81a7a86f5a09c0'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/models-0005.json', 'gitBlobSha1': 'd286913c53a9eae985c4da4e36d89c577d4fd609'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/models-0006.json', 'gitBlobSha1': '2b3d4d17c6e86ecedb110ef7ab2b6e7f3c5a2133'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/models-0007.json', 'gitBlobSha1': '5b12ddef470d3cbe338d6b3ba02e574f81d356bc'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0001.json', 'gitBlobSha1': 'b06cf2c8ee0b09474f9e5bae9fff89291809f9bc'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0002.json', 'gitBlobSha1': '4c09ac6daa6d5b2cc4c846634caf113699c1cfe5'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0003.json', 'gitBlobSha1': '4b45b6fe2b11aa8d733520252a1c6d91efd74060'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0004.json', 'gitBlobSha1': '1132850c654ff330be50561733892284c8da9259'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0005.json', 'gitBlobSha1': '3c9d317d02ead930609ecda7a377784b1a3d87c4'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0006.json', 'gitBlobSha1': '09978ef8f1113127f232bc19774adef13676edec'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0007.json', 'gitBlobSha1': '708fdcd0dc14a20baf9fd3927670398b72fc0e9e'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0008.json', 'gitBlobSha1': '01cefda1b32d5b5b827233c7428a6290cff50b00'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0009.json', 'gitBlobSha1': 'da266bf83cfe223d8ca016c61fee468f21face9d'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0010.json', 'gitBlobSha1': '93dc38680722fdc70d840e95c58b129cab85322a'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0011.json', 'gitBlobSha1': 'be01a5e45fe4e8aa90d7c2d2999311f9fce4ebf4'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0012.json', 'gitBlobSha1': '4d8d7c4bb2a9868a66a20041884a81477592daa9'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0013.json', 'gitBlobSha1': '8512c19f4601fbbefbc9f300bebee6c3eefb2586'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0014.json', 'gitBlobSha1': 'd72744b6e228e094dbe523e2180846236079b443'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0015.json', 'gitBlobSha1': 'cf830d7831c9bc2ffef1d58899d2f38bcea16ea5'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0016.json', 'gitBlobSha1': 'b0e07e465f2eae47af134eba7fed3061714ff8ff'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0017.json', 'gitBlobSha1': 'f9f8b5a2090f8dd3e53e6b33d8d6e5c27fc985d1'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0018.json', 'gitBlobSha1': '59f948101c2fe7e8eaa8a0ba60684c653dd4c7d0'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0019.json', 'gitBlobSha1': '9238cb32612c6eb4db17e4c9951ac4882464057c'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0020.json', 'gitBlobSha1': 'c9ad8dc9e2d29e83aa87137e3d3ded1b058bdbda'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0021.json', 'gitBlobSha1': 'faeb9f1bf4e0cd7c22d4a10739203a93d5d53918'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0022.json', 'gitBlobSha1': '1bf351d5a5dcbc9858f2c4bf445f7598b5cdf1b8'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0023.json', 'gitBlobSha1': '813ea2ac5ac86ae48f302f1731e568a6c94659fa'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0024.json', 'gitBlobSha1': '4a0055588cc5464af7cfb775908faaa3a832c6c0'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0025.json', 'gitBlobSha1': '8eb2dfa16f9379c1af3177bedf9226743d31eccb'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0026.json', 'gitBlobSha1': '441d171ad7c7ffcb2179e9450dffd4de539b2d74'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0027.json', 'gitBlobSha1': '699ddcb2ac72b371eb1f7573db6dcdbc00e8ac79'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0028.json', 'gitBlobSha1': 'bb48672bad6c0303d9a96cbffa1510f83ba45fa9'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0029.json', 'gitBlobSha1': '27aa51b0838ea82232129af4d1028e2c45ecf106'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0030.json', 'gitBlobSha1': 'b7d57c7346c76927f9aafb7f18011c3607b13b85'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0031.json', 'gitBlobSha1': 'f9c37ea6832765922b642b903c7f4c6980579b9e'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0032.json', 'gitBlobSha1': '54bb14e5af6479802e3123036a59ad2d79f815c7'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0033.json', 'gitBlobSha1': 'f677831b8ae9dcb80ad8b646ada9d9692d1b0f66'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0034.json', 'gitBlobSha1': 'c4f9c322c8e118e8a0fcdfdf9620fbe08d5e322b'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0035.json', 'gitBlobSha1': 'cc730a70b9d8a6a9495a5496e867ff99d24c44d5'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0036.json', 'gitBlobSha1': 'bf20b1d38044b76642903fbe958d8c7a89dbe364'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0037.json', 'gitBlobSha1': 'f6d660ca543c3db8321620c3133834e426894695'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0038.json', 'gitBlobSha1': 'b0cbf81a9142e302b8028f77e4fe99de54511ee5'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0039.json', 'gitBlobSha1': 'b5f9cf785f0f0c77999c34ef05bb551f3eeb1c78'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0040.json', 'gitBlobSha1': 'a0bd388acbcb634171b0fa8af406dceb5227a6a8'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0041.json', 'gitBlobSha1': '02ec84b766833bb9a3efcd72739ceb8b9a88efa2'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0042.json', 'gitBlobSha1': '34cb4ecb3047f3d53a01b82868901e6db7c30855'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0043.json', 'gitBlobSha1': 'e5057c36ff70d5fd0ea52b030bad93f0af3fc480'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0044.json', 'gitBlobSha1': 'c6bc0a8175dfd711883589aeb6ac2664e1f850bb'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0045.json', 'gitBlobSha1': 'f7bd6cfb2782073c42c6935701086d7c3d5d53c2'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0046.json', 'gitBlobSha1': 'd6f0e6835d4e796e8f1b1139f7b9eed460b3d3d6'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0047.json', 'gitBlobSha1': '5e64710bca4364b575c142d6eaecc1b1d69f3491'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0048.json', 'gitBlobSha1': 'fb070ddaa679ea0419726b6c1acd575762cb0665'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0049.json', 'gitBlobSha1': 'e1120f7cad5f7781385bc02f43bd5ab491cc4ddf'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0050.json', 'gitBlobSha1': '9909b9a4590a8c65dcfa2e6fde93540b8aab1af7'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0051.json', 'gitBlobSha1': '9c17c768883efc1a894b29d33a384500541639f9'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0052.json', 'gitBlobSha1': '7a362cb1b5c2db5be0f1465053eb5399648c690e'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0053.json', 'gitBlobSha1': '700d76d97228adcc48b92306d8db705469016601'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0054.json', 'gitBlobSha1': 'def4bd9b5b098c7a22b7bd4908049f76e0695106'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0055.json', 'gitBlobSha1': '773a30b02b0d4d0da3fe552b0838f7b961755b18'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0056.json', 'gitBlobSha1': 'aa0bf05e39ba2ce91e962a063870197c114d3d03'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0057.json', 'gitBlobSha1': 'c9654ace6b4b6a0866dd02fd306902a75c76b38e'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0058.json', 'gitBlobSha1': '956fe92c1e67588e8f637c0c4db72d363d9fe5ab'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0059.json', 'gitBlobSha1': 'f07eb6ec5691699dee3640a3dfffb4697a4c7a97'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0060.json', 'gitBlobSha1': 'f1c6e16bf1ce2281c4611868012c731fa3bf4567'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0061.json', 'gitBlobSha1': '8fa264ff341132cc5cef2782edc1f2c079162a3b'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0062.json', 'gitBlobSha1': '39b7af36919d1a8aaf3db4eb41238ab455b80bcf'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0063.json', 'gitBlobSha1': '2c09b13ec641f5337ad8b5c6bf22e681e249eba0'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0064.json', 'gitBlobSha1': '984a28d3e38cd68d004af9ae6a6ab6ee0c181102'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0065.json', 'gitBlobSha1': '2f33a21ee0fb25fc8e4a09b5dbb95d6ced5826ea'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0066.json', 'gitBlobSha1': 'faf3b392e6b57e9d22f145f1b168100ec8628778'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0067.json', 'gitBlobSha1': '518e8b32d80b219a7cbdea4b87b3dbd1878a2e52'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0068.json', 'gitBlobSha1': '967be02801a4a205badbd9bda66f9a69ce5de1b3'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0069.json', 'gitBlobSha1': 'fcb9188697a910fc4e3525e2612d1662a2c152ea'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0070.json', 'gitBlobSha1': '911322875b947a791c514707d3ed2c2a0b0322ce'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0071.json', 'gitBlobSha1': '619b9c7b749cf359d8ff99b52daca4d1c54d5d2b'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0072.json', 'gitBlobSha1': '6b6c7aad691e826f9b76e2153a385fc9808b35b5'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0073.json', 'gitBlobSha1': '735e2fbe8e4bf574391b764ac1f18da8fb88a425'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0074.json', 'gitBlobSha1': '78fe13a9b4171d99cbc6d0f3ec8f12e0bf838331'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0075.json', 'gitBlobSha1': '2867af02ffe6b16d395752880d278e1cfc27cdb1'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0076.json', 'gitBlobSha1': '8ca05ad066bf8095e26b65ecac718435e30e2052'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/variants-0077.json', 'gitBlobSha1': '0d71cb65b15f745f6f2478119f874d3b2ca6b04f'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/manifest.json', 'gitBlobSha1': '285e033270fb7d365acccc75250eb4d9dae5fc69'}, {'path': 'data/catalog/vehicle-knowledge/models-0001-5191fcf0-d67c-499d-845d-1602e2cdfd08.json', 'gitBlobSha1': '5bd75c90c21977c8d5f5a6ab161f87ccd0e985ee'}, {'path': 'data/catalog/vehicle-knowledge/models-0002-da27175b-6035-4ab2-b200-38fb7091ee98.json', 'gitBlobSha1': '79a422c4f4616bbfd5604db923deb0e90587cd2b'}, {'path': 'data/catalog/vehicle-knowledge/models-0003-09f55372-e2c7-4bde-b55e-e43a531f5ee6.json', 'gitBlobSha1': 'e47254f26958108341a88136975e6955f6c9e519'}, {'path': 'data/catalog/vehicle-knowledge/models-0004-d5777c11-2d0e-489b-8755-ee99cd0713a3.json', 'gitBlobSha1': 'a3c45d00b0c36e214c11ebf9f9bdf8102391f1e8'}, {'path': 'data/catalog/vehicle-knowledge/models-0005-120cf36c-17b7-451b-951f-f8cb87b7bd13.json', 'gitBlobSha1': '8db24a60e97d6e4b2a09716bd536dd2995c89713'}, {'path': 'data/catalog/vehicle-knowledge/models-0006-1e532411-8bda-440b-b78f-b8030a441911.json', 'gitBlobSha1': '110607d7f6749607e44c31f8c9f336c22ef923d2'}, {'path': 'data/catalog/vehicle-knowledge/models-0007-f4472321-9176-4d18-8eba-70a338ee55d6.json', 'gitBlobSha1': 'f7746f1563aef2105916c09d92ced738a611189d'}, {'path': 'data/catalog/vehicle-knowledge/models-0008-a549ce37-5ecb-4a6a-8d7a-3472af395569.json', 'gitBlobSha1': '82d7ad057aafde327fbfe0bc0b7432592296b851'}, {'path': 'data/catalog/vehicle-knowledge/models-0009-431c986c-4701-4a1b-a4a3-b86c6fd5c4ff.json', 'gitBlobSha1': 'b9c9b21c3ed6cb98f99490c5d58975743cbd6f25'}, {'path': 'data/catalog/vehicle-knowledge/models-0010-5acdadd4-648e-4a80-b87e-aff91bc832cf.json', 'gitBlobSha1': 'c6e1b37018974430753b8ea4409c84dc443489e6'}, {'path': 'data/catalog/vehicle-knowledge/models-0011-3d0107d6-75c4-46f9-9442-b9bc97cb56d3.json', 'gitBlobSha1': 'b1fea2151b89f9dfc4600aee5c909c5bda8c35b2'}, {'path': 'data/catalog/vehicle-knowledge/models-0012-a048b6dc-2ac8-40b7-9301-179c4578644e.json', 'gitBlobSha1': '428fef84e9d0b8403ba12c550fd87f8fd54c85ea'}, {'path': 'data/catalog/vehicle-knowledge/models-0013-94b0eea4-8123-4f18-93fd-a795ed67456e.json', 'gitBlobSha1': '790fe60c30d061360e03e1b387d6e861a536f1ae'}, {'path': 'data/catalog/vehicle-knowledge/models-0014-cc6bcf69-7455-4b51-aacd-b06f889f1f02.json', 'gitBlobSha1': '20efb9dbb0615f7eef0200117dccecce7176bf5b'}, {'path': 'data/catalog/vehicle-knowledge/models-0015-b6d98f28-5564-479d-b984-a2ed4f10056b.json', 'gitBlobSha1': '79865424a885730d9effb847cd1b6c419e858bfb'}, {'path': 'data/catalog/vehicle-knowledge/models-0016-60bf96b3-cc23-4a56-b5d9-f23ae916bc6d.json', 'gitBlobSha1': '20ad0dda2b8534f17acccd5ea99c14613073d707'}, {'path': 'data/catalog/vehicle-knowledge/models-0017-a417d743-9fb1-4294-b872-3b08d7632b3e.json', 'gitBlobSha1': '5619e6ca83f73bd9ea356951bf02c11e4ff7db6b'}, {'path': 'data/catalog/vehicle-knowledge/models-0018-5c5c5179-6c01-4a78-8af8-c72f9a549473.json', 'gitBlobSha1': 'a8a5ad0a33740064fa08a34f3ecafe0fe31cd283'}, {'path': 'data/catalog/vehicle-knowledge/models-0019-5c3e94b0-f4dc-4f00-bb15-638d2d04c449.json', 'gitBlobSha1': 'bb6efe0b9724fe31bf90a4d1fedcf7a70ba96aef'}, {'path': 'data/catalog/vehicle-knowledge/models-0020-42f3f70f-cc37-4395-bc09-00a0a3ddca24.json', 'gitBlobSha1': '353ddee313c042ce5a39f3894b554dbf0aaa6f28'}, {'path': 'data/catalog/vehicle-knowledge/models-index.json', 'gitBlobSha1': '4dae2f5d4b88711c0dedb2b21d331ab1eaa71c25'}, {'path': 'data/catalog/vehicle-knowledge/models.json', 'gitBlobSha1': '02d50a0ac57d2f2e941872cf6d7107db2e59a671'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-models.json', 'gitBlobSha1': 'ea9a0ea9669d9baab3bb8a428733e63daa564efd'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-runtime-variants-0001.json', 'gitBlobSha1': '9715e90b3cb14b833b5058961282a35e48076277'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-0001.json', 'gitBlobSha1': 'be7f7d7a2bd8baa12c5e25a5e42b5340eebaeb08'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-0002.json', 'gitBlobSha1': '005923b8a3d7feca16c0ac5ebc26b5e52310afb3'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-0003.json', 'gitBlobSha1': 'c56d82d93c1e3814e96754ec69938f2e28c1f051'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-0004.json', 'gitBlobSha1': '46957829590a2f551308af38d33c0ad5d4ffb6b8'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-0005.json', 'gitBlobSha1': '10cb3efb2d5fac6e053caf0ab033a8c4c08cfd04'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-0006.json', 'gitBlobSha1': 'a97c68b47fee5dddbd48aab0dc91039dba50515c'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-0007.json', 'gitBlobSha1': '67278cd53f73a34c7e4dcce775ab4b2991ab8402'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-0008.json', 'gitBlobSha1': '9ab6def2e6e25788c8465389f1499dd204bc04c0'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-0009.json', 'gitBlobSha1': '13d3f1b35d23b3ca667aa4ac33807deb09168d38'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-0010.json', 'gitBlobSha1': 'fe04cf63cba997ae50698fbbdc2619d43aebca21'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-0011.json', 'gitBlobSha1': '34d0c210f3150555160f791605fff99a2a23cd5a'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-0012.json', 'gitBlobSha1': 'a287025c6e652c85afa0f6991d004792b858ddf0'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-0013.json', 'gitBlobSha1': 'c22e0a49cef8e94f69b46f6f57d1a5d009a15219'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-all-index.json', 'gitBlobSha1': '51fa846294b223a437e960bc3177049b7d4c52fb'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-variants-index.json', 'gitBlobSha1': 'b00a065df5aac0841080cb9e247743e3031af4bd'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-verified-variants-index.json', 'gitBlobSha1': '9d355d67b4874fec74e27f9d5ec24b5872b05261'}, {'path': 'data/catalog/vehicle-knowledge/v2-bridge-verified-variants.json', 'gitBlobSha1': 'a98440d0d1c4d3ddf3e6d22dcb249eb81a88a132'}, {'path': 'data/catalog/vehicle-knowledge/variant-build-report.json', 'gitBlobSha1': '4cd2523c077ed44a61430ae860a5a0fbbd3ab9e5'}, {'path': 'data/catalog/vehicle-knowledge/variants-0001-4814d66f-eba7-48a0-bc5e-e3b94a85a3b5.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0002-412c6dd3-da25-4994-a23a-cc5664cbc92c.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0003-4a7bbc74-87e0-4217-a748-0a149b140524.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0004-f345dcc0-5bb3-40e0-b3fa-e164d44ddb44.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0005-a40333a0-0de2-47b3-b784-83fd791bcabc.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0006-3c0a05fb-070f-491c-93d8-2e9a509babdb.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0007-0666d7d8-74af-4786-b81d-b0df390762eb.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0008-1e06fb5c-d740-465f-bb06-89b93f497f98.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0009-7a0ff8a6-f784-4c57-b0f7-f8362a0a4157.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0010-a38eb57d-16f0-461b-bd61-320d2be28d8a.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0011-76aa1d46-6e72-4cba-b6fb-451040313675.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0012-773ba272-d98e-4bc5-af23-7d70a6977b26.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0013-1ca1852c-cb8e-4ca2-b01e-ee5974b37d1f.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0014-ac87d298-6e5c-416a-a553-45a23e7bf6d1.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0015-68340be4-7ce6-4621-b61c-610f74bc3b46.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0016-bf138a1c-23fa-445d-8b9e-1b040f6ea134.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0017-1dbacba3-bcd1-45cf-b870-0b69e2efaa96.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0018-624501f3-325c-4d2a-a2cf-a0a03d441755.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0019-d9447d4f-558d-418a-9f40-4bbb99ff4453.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0020-b8be4c66-3133-4f7c-8408-af2dc82cf28e.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0021-6c2de4a4-7010-443e-8f9e-a99cf8c77a04.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0022-289de590-10dd-4d20-a53c-d9098df34276.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0023-8df3e719-33f4-417d-9ed5-3fe3027e3e4f.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0024-21645544-8c8d-48cb-a247-0f666271e385.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0025-1ef6a34f-9653-4ff4-bfcd-2a2de51f1e24.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0026-30ee3c17-33eb-4485-a54e-b7d315f08d30.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0027-7f0ae58e-4756-4462-a55d-e4e1c4a85ff6.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0028-4c955422-9777-47b8-9485-d17e021eea5f.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0029-eb333d60-2dd5-4b10-b981-d079c07a5a7b.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0030-4ca01f07-23ab-4edd-bad7-24146ad0f577.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0031-dce6a3ee-aa9d-401f-8d9c-24b387caca2a.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0032-2bcc71a3-17b0-4a9d-9d41-a53a60a5f9d6.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0033-fd476b57-e683-4d7b-a3cd-1ebd38f90910.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0034-c52c638c-cd1d-4180-9bc0-5a45671eeec7.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0035-9e4bec42-20cf-45fb-ae48-7465dcc6063e.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0036-d236289f-d79c-44dd-8a06-cbfb2836a1f2.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0037-8c40ebc2-9169-4880-8c54-a1d623d4007b.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0038-f0e18977-17dc-49a1-b529-26e884b9fc7e.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0039-b1a9e75f-9421-47e9-9dc0-c295cf3df7cf.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0040-0ec3ee5f-1c70-459c-a106-562d2dc6b4c5.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0041-2554b90f-fff6-49ae-8737-675dad74f9c9.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0042-9c1417d9-8503-4e99-882f-8f985958b444.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0043-7d69aaf2-c2c8-46e3-801b-4f24a44d3129.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0044-b96818f4-4df1-4bb6-b14f-0e9436275457.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0045-612f32c6-c263-491e-8baa-d9635c7e2040.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0046-ba479dea-8f84-4502-a496-2becdc8db4c6.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0047-bfe6a51b-f204-4118-b99a-68c1a59af8e0.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0048-3eb783dd-1db9-48b6-8c8f-b76e1938539d.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0049-42688066-94f1-4320-9b4d-e0436db400bf.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0050-0aa53878-c1a6-4ca7-adb1-b6a3e2139d37.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0051-d0a560a9-b57f-417a-8664-62614e95de9b.json', 'gitBlobSha1': 'c7ef261196f8c7ca10475cba2bac392d47bac6e9'}, {'path': 'data/catalog/vehicle-knowledge/variants-0052-4e720b72-ad6c-4b22-bc5a-9ddefdf0a295.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0053-6532c599-c7b8-4db9-80bb-d661be91167c.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0054-30ec66b9-41f6-4a5f-8bef-8f62763d6147.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0055-f9be0c2b-a6aa-4d0c-af6b-87356d86080f.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0056-3047365b-b7c1-4c83-a0cd-2118690ca2a6.json', 'gitBlobSha1': '8de033af83b7e598107b8a39d73dbfc17b4b8bc6'}, {'path': 'data/catalog/vehicle-knowledge/variants-0057-572a085a-44d7-42a8-9294-17e59a2dc97f.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0058-34d8de53-9f8f-4f5f-9b31-d840f2b1ce2e.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0059-8b9f0ff6-b648-4b2c-9653-38bccb103d2e.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0060-c8af12bc-c632-4fca-bf0f-23f335952ceb.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0061-789e42c8-6f77-45ea-a443-44d2d25d6c69.json', 'gitBlobSha1': '87dfc8310d90019c0d6acfe449d68641b6e20f2a'}, {'path': 'data/catalog/vehicle-knowledge/variants-0062-e4d8de69-15f5-4a7e-ad0d-e468219c75a3.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-0063-3e12c751-c781-412b-8e8f-c16cc1244915.json', 'gitBlobSha1': 'fe51488c7066f6687ef680d6bfaa4f7768ef205c'}, {'path': 'data/catalog/vehicle-knowledge/variants-index.json', 'gitBlobSha1': 'd9aee64e4ae393c35e9985848676b3c824d52b43'}, {'path': 'data/catalog/vehicle-knowledge/variants.json', 'gitBlobSha1': 'c7270686adf63743f14df11f2ebf01258fb30b12'}]
GEORGIA_BUNDLED_ANCILLARY_GIT_FILES = [{'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/_template.json', 'gitBlobSha1': '2ed27d47e699f2ea9f01ed3f539ff4d967b95631'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/facelifts-0001.json', 'gitBlobSha1': 'afde51b14e0a73faa3a92e61c8be23394192527a'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/generations-0001.json', 'gitBlobSha1': '3df2c7baf96ea7fe30eebbe7733bfaac3de8d81e'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/generations-0002.json', 'gitBlobSha1': '91da01ab31e472473779b26e76defa43cefb56a8'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/generations-0003.json', 'gitBlobSha1': '2d7cd11bd3bc0843d20a86d2b107a97b0c480313'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/generations-0004.json', 'gitBlobSha1': '5391ebf246c1bb46c70ba20c0b1922a03c276793'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/generations-0005.json', 'gitBlobSha1': '01c732c8aa7a8e3dcade0f056b9a2cea42188adf'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/generations-0006.json', 'gitBlobSha1': '071879766116cab0df15e522c35efd61be8a138b'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/media-0001.json', 'gitBlobSha1': 'bcaed994ac437a068c89f4ecadb617854b9a9abf'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/media-0002.json', 'gitBlobSha1': '460b33805445e0121da089de292885fcd26f95d1'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/sources-0001.json', 'gitBlobSha1': '473d2194fd8ce6314e5b3a584a0f309b74eab4f3'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/sources-0002.json', 'gitBlobSha1': '0618e5d3a7d6a37e5272e040ee086b62e4b6b6a9'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/sources-0003.json', 'gitBlobSha1': '92ea05fc55c6cde1e216e4121c61e9411ea633ec'}, {'path': 'data/catalog/vehicle-encyclopedia-v2/chunks/sources-0004.json', 'gitBlobSha1': '0810a0b0d4384f983eec2ce3971141015e9ca171'}, {'path': 'data/catalog/vehicle-knowledge/ATTRIBUTION.md', 'gitBlobSha1': '9d4f6708496ba009a8e862dadb4336b8eb7826cb'}, {'path': 'data/catalog/vehicle-knowledge/encyclopedia-verified/verified-corpus-index.json', 'gitBlobSha1': '9bc20e4251cb8d5d4b7c32745c4df33d5da699e9'}, {'path': 'data/catalog/vehicle-knowledge/encyclopedia-verified/verified-corpus-part-01.json', 'gitBlobSha1': '9b8ed77c3ae6aac0475a6353580471a9e7713c75'}, {'path': 'data/catalog/vehicle-knowledge/encyclopedia-verified/verified-corpus-part-02.json', 'gitBlobSha1': '40a12dbe249a7a5d475cf1718396a731aa2821e7'}, {'path': 'data/catalog/vehicle-knowledge/encyclopedia-verified/verified-corpus-part-03.json', 'gitBlobSha1': '77740589c3798611616fec190a251fccfbcc674c'}, {'path': 'data/catalog/vehicle-knowledge/encyclopedia-verified/verified-corpus-part-04.json', 'gitBlobSha1': '3e13414fc967911d63464d3d065316ce96f3f3e5'}]
GEORGIA_BUNDLED_GIT_INVENTORY_SHA256 = '1eddf3a52c8c65d9b608e3784389d025750da28123f49c1010d804080775c393'


# Exact accepted-C4 presentation successor; C4/B5 historical validators remain valid.
GEORGIA_PRESENTATION_RETAINED = '21abbc5081cfda6175d237fd3a3b11c0d6b7194b'
GEORGIA_PRESENTATION_RETAINED_IMAGE = 'sha256:8509f037d29891f4fc2d21f9ce2aa185abb53050ec6fab8d9398a8c2ac1e76c2'
GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'catalog-georgia-presentation-source-v1', 'retainedRuntime': '21abbc5081cfda6175d237fd3a3b11c0d6b7194b', 'runtimeSha': 'c57909c8456dfd81ce7175f9e7bf59d4190bf2f3', 'runtimeTree': 'e0e9b5b8bfe91c698cf834fe818948ba98651007', 'runtimeDiffSha256': '1ca83f09c917b3bc5d08033fc658b2eeee415062109f9ac6375e01f2e376a178', 'manifestSha256': '5505a84d08cb00c0b12863ceaa3da9599eba62e7c457c9abb80c3dd99b751792', 'files': 3}
GEORGIA_PRESENTATION_REVIEWED_FILES = [{'path': 'apps/web/components/catalog/PriceTrend.tsx', 'beforeMode': '100644', 'beforeSha256': 'deb40e0e194d54dbb9885be63df5b058dc5949f034025a5bfc2fae8f4bc78d4d', 'afterMode': '100644', 'afterSha256': '921747ea70550c32319f535f00c00e2d4852842427a6b297f94472cc75306c96'}, {'path': 'apps/web/lib/catalog/prepared-price-comparison.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '24c2910cab78546d6bf57b5a0ba069dd67b23a9d266ca34952c51ae8f828c316'}, {'path': 'tests/georgia-price-trend-render.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '627860bd47567e3b1c0b55113791bbb6fed000d0f8ba1c9c08e4cb40b615473a'}]
GEORGIA_PRESENTATION_PRICING_ORIGINALS = {'apps/web/lib/catalog/live-business-pricing.ts': '335ba235286b5a8df524890a2fb9e7e22f5e4f2a83937e39af674ee017a73430', 'apps/web/lib/catalog/editorial.ts': 'cba06a05ec32022f9fc5f31e4886cccb4131033abaa56aac265568485b06f1ff', 'apps/web/lib/encyclopedia/calculation-index.ts': '8e73d1cab3dc53ddbfa4c81a38ff5db3f58eac1af50383e8b4c38a62a847ad89', 'scripts/catalog-next/georgia-generation.mjs': '4e0a4bea84aa7cfc6257baf5a170571b6241dfc84f354c4f8f794a70a92fa912', 'scripts/catalog-next/georgia-query-index.mjs': '0d49c591c5192b8b2e745b40dfd9652119801b9a0d831a61fcfeaae6f2b47135'}
GEORGIA_PRESENTATION_RETAINED_PRICING_DIFF = 'eca9ca71c2472ba155476b494ce9f08189da97e9072b3e2310da0810d43bb7ea'
GEORGIA_PRESENTATION_CODE_FILES = {row['path'] for row in GEORGIA_PRESENTATION_REVIEWED_FILES}

# Independently reviewed C6 successor; historical C4/C5 profiles remain fixed.
GEORGIA_UI_RETAINED = 'c57909c8456dfd81ce7175f9e7bf59d4190bf2f3'
GEORGIA_UI_RETAINED_IMAGE = 'sha256:472e9bb23f67d80fde3f8c97a0919462929124bff5d86d0d0f07693c2400c75b'
GEORGIA_UI_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'catalog-georgia-ui-source-v1', 'retainedRuntime': 'c57909c8456dfd81ce7175f9e7bf59d4190bf2f3', 'runtimeSha': '6e493dd3c8ddf86dc44904391ca69cd9454d39c5', 'runtimeTree': '58589ee12b4b2428706658c8b5e0f509577c2570', 'runtimeDiffSha256': '05678f68a3484cb8db87831198ada0a2f498aea8f75244b2b058aa66c439e4ce', 'manifestSha256': '3d14a205447802638773bc2adc6ad15ac231d04ebd75a043f716dcb030035d1c', 'files': 7}
GEORGIA_UI_REVIEWED_FILES = [{'path': 'apps/web/components/catalog/CatalogCard.tsx', 'beforeMode': '100644', 'beforeSha256': 'c9c0b2f6db1484d7b86210ca8e16f913195db073f668449cbe0d53bef666417f', 'afterMode': '100644', 'afterSha256': '069afd55a2a8e0eaddfe759bc88b329545dbb81eb74f3c7c37a45259d7be5c20'}, {'path': 'apps/web/components/catalog/CatalogLoadMore.tsx', 'beforeMode': '100644', 'beforeSha256': '3d6beaa1d888cf196c1c204856247cd9087cfc6014d9cb2dbd9c16624c108956', 'afterMode': '100644', 'afterSha256': 'd14b4146b314ccd19545766d2f525972f95bdc7e46587ea5127303a21a74942e'}, {'path': 'apps/web/components/catalog/GeorgiaCatalog.tsx', 'beforeMode': '100644', 'beforeSha256': '1ded9574dee2e504e271eed282e47e072eb898f00605624e38c1a05bfd0ebee6', 'afterMode': '100644', 'afterSha256': 'b60d8101b74477e5d7b2614418a53f749fe6ee84e0488636a7df0ffa1afe6a3b'}, {'path': 'apps/web/components/catalog/GeorgiaCatalogView.tsx', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '2f082da08065039263666166879bfc9703270cb9392e6368c7b020eaf12f9623'}, {'path': 'tests/browser/georgia-local-reader-fixture.tsx', 'beforeMode': '100644', 'beforeSha256': '8599e5eda6ff76225dca7f6b8cbb842fcd8f30de60fa8dfb1af0db13d0422e4a', 'afterMode': '100644', 'afterSha256': '425ff025d80f0d970b37cebc977b994a534a0f2afb405711185bd767135b386e'}, {'path': 'tests/browser/georgia-local-reader.mjs', 'beforeMode': '100644', 'beforeSha256': 'c5646f3df2f6dbd9ce534b39ef054451e6834aba81af6515202999998bc20c6e', 'afterMode': '100644', 'afterSha256': '40bfab60580032dea27d41b38fab7a3576716985a518a4c1a03b74adda26964f'}, {'path': 'tests/helpers/georgia-local-reader-fixture.mjs', 'beforeMode': '100644', 'beforeSha256': 'a1721f379e0f33ddbaeb07ceac75f021c9c30db0a60a567fb9b32ebbd8536232', 'afterMode': '100644', 'afterSha256': 'ba9610c54354f6ba52f0210ffe65b6984c0289b843bbd4ad8d464319d3fe1f04'}]
GEORGIA_UI_PRICING_ORIGINALS = {'apps/web/lib/catalog/live-business-pricing.ts': '335ba235286b5a8df524890a2fb9e7e22f5e4f2a83937e39af674ee017a73430', 'apps/web/lib/catalog/editorial.ts': 'cba06a05ec32022f9fc5f31e4886cccb4131033abaa56aac265568485b06f1ff', 'apps/web/lib/encyclopedia/calculation-index.ts': '8e73d1cab3dc53ddbfa4c81a38ff5db3f58eac1af50383e8b4c38a62a847ad89', 'scripts/catalog-next/georgia-generation.mjs': '4e0a4bea84aa7cfc6257baf5a170571b6241dfc84f354c4f8f794a70a92fa912', 'scripts/catalog-next/georgia-query-index.mjs': '0d49c591c5192b8b2e745b40dfd9652119801b9a0d831a61fcfeaae6f2b47135'}
GEORGIA_UI_RETAINED_PRICING_DIFF = '5781e81f91adc8c302f2ad892a593f83480eb6969b05861069a5ae92c407a938'
GEORGIA_UI_REQUIRED_FILES = {'apps/web/components/catalog/CatalogCard.tsx', 'apps/web/components/catalog/CatalogLoadMore.tsx', 'apps/web/components/catalog/GeorgiaCatalog.tsx', 'apps/web/components/catalog/GeorgiaCatalogView.tsx', 'tests/browser/georgia-local-reader-fixture.tsx', 'tests/browser/georgia-local-reader.mjs', 'tests/helpers/georgia-local-reader-fixture.mjs'}
GEORGIA_UI_CODE_FILES = {row['path'] for row in GEORGIA_UI_REVIEWED_FILES}
GEORGIA_UI_FIXTURE_FLAGS = ('sharedMarketLayoutPassed','brandNavigationPassed','compactChipsPassed','emptyBodyRecoveryPassed')

# Independently reviewed C7 filter successor; all historical profiles remain fixed.
GEORGIA_FILTER_RETAINED = '6e493dd3c8ddf86dc44904391ca69cd9454d39c5'
GEORGIA_FILTER_RETAINED_IMAGE = 'sha256:008d83ce10722a9d23013de15f4ca66906078c83381f9459bf454278a1da8ab5'
GEORGIA_FILTER_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'catalog-georgia-filter-source-v1', 'retainedRuntime': '6e493dd3c8ddf86dc44904391ca69cd9454d39c5', 'runtimeSha': '4acf5fe2613fc5ed7142a066c4041e8e80c7cc1e', 'runtimeTree': '3c558ea3159ca98b44065974b231da5823186573', 'runtimeDiffSha256': 'a11ace1256984201035ec3e7cc86344d8189144bac748be7720dded55c221179', 'manifestSha256': 'a6446cb40729d94526ba130df75340060b73c76fdee590424c5590f753b02f21', 'files': 2}
GEORGIA_FILTER_REVIEWED_FILES = [{'path': 'apps/web/lib/catalog/georgia-local-reader.ts', 'beforeMode': '100644', 'beforeSha256': '024f23aae95d37f73cd26366131e4c4451114e545d90bedd80801a9df048dfd0', 'afterMode': '100644', 'afterSha256': '77a05b416ac0e07ce21a93f47d31bd5acb192e47c80b13a7b29b08fbaf2c43f1'}, {'path': 'tests/georgia-local-reader.test.ts', 'beforeMode': '100644', 'beforeSha256': 'f9d345f39d93a5ca9cdd9a3473461bb800353b7302ef478377d987a3cd151a65', 'afterMode': '100644', 'afterSha256': '0a0740a280bc575541c3eadcb3e85ef28ecd42fdf14a29011f82eeb71c699ff4'}]
GEORGIA_FILTER_PRICING_ORIGINALS = {'apps/web/lib/catalog/live-business-pricing.ts': '335ba235286b5a8df524890a2fb9e7e22f5e4f2a83937e39af674ee017a73430', 'apps/web/lib/catalog/editorial.ts': 'cba06a05ec32022f9fc5f31e4886cccb4131033abaa56aac265568485b06f1ff', 'apps/web/lib/encyclopedia/calculation-index.ts': '8e73d1cab3dc53ddbfa4c81a38ff5db3f58eac1af50383e8b4c38a62a847ad89', 'scripts/catalog-next/georgia-generation.mjs': '4e0a4bea84aa7cfc6257baf5a170571b6241dfc84f354c4f8f794a70a92fa912', 'scripts/catalog-next/georgia-query-index.mjs': '0d49c591c5192b8b2e745b40dfd9652119801b9a0d831a61fcfeaae6f2b47135'}
GEORGIA_FILTER_RETAINED_PRICING_DIFF = '6c8017f92e40fcba42c82cb434ec9dac66e9d1f6aa121c8dc99509d5b05dca83'
GEORGIA_FILTER_REQUIRED_FILES = {'tests/georgia-local-reader.test.ts', 'apps/web/lib/catalog/georgia-local-reader.ts'}
GEORGIA_FILTER_FIXTURE_FLAGS = ('sharedMarketLayoutPassed', 'brandNavigationPassed', 'compactChipsPassed', 'emptyBodyRecoveryPassed', 'budgetAliasPageApiCountsPassed', 'filterQueryMatrixPassed')
GEORGIA_FILTER_RUNTIME_TEST_NAMES = ['Georgia actual year control uses the fixed 2015 floor and retains Green historical and ordinary Japan limits', 'Georgia SQL serves every qualifying source ID without a photo or price quota through list, count, facets and API', 'Georgia complete empty publication is readable and an incomplete provider publication is rejected', 'Georgia saved active-business, manual and seller-preview ledgers match every city without new pricing or private serialization', 'Georgia SQL budget uses exact saved city money and every supported numeric and categorical filter changes the page', 'Georgia actual filter budget URL selects the same saved city rows in page, APIs, counts and facets', 'Georgia actual filter query names independently select the saved rows and preserve the existing power selection', 'Georgia dictionaries and scoped previews use saved rows and retain the requested generation and city', 'Georgia actual card and detail favorites retain fractional city prices after serialization and generation acceptance', 'Georgia plain sharing preserves the saved city and generation while explicit user estimates remain detached', 'Georgia ordinary metadata never calculates seller-only or unpriced saved rows', 'Georgia startup corruption stays rejected and cannot be hidden by a fabricated serialized marker', 'Georgia failure never blocks a confirmed foreign saved preview or imports a legacy Georgia preview']
GEORGIA_FILTER_CODE_FILES = {row['path'] for row in GEORGIA_FILTER_REVIEWED_FILES}


CODE_SCOPE_FILES = {GEORGIA_LOCAL_CODE_SCOPE: GEORGIA_LOCAL_CODE_FILES, GREEN_LOCAL_CODE_SCOPE: GREEN_LOCAL_CODE_FILES, UAE_LOCAL_CODE_SCOPE: UAE_LOCAL_CODE_FILES, KOREA_LOCAL_CODE_SCOPE: KOREA_LOCAL_CODE_FILES, PHOTO_CODE_SCOPE: PHOTO_CODE_FILES, PHOTO_JAPAN_CODE_SCOPE: PHOTO_JAPAN_CODE_FILES,
                    JAPAN_CODE_SCOPE: JAPAN_CODE_FILES, JAPAN_COMPLETION_CODE_SCOPE: JAPAN_COMPLETION_CODE_FILES,
                    JAPAN_COMPLETION_V2_CODE_SCOPE: JAPAN_COMPLETION_V2_CODE_FILES,
                    JAPAN_USABILITY_CODE_SCOPE: JAPAN_USABILITY_CODE_FILES,
                    CRM_CHINA_CODE_SCOPE: CRM_CHINA_CODE_FILES,
                    CRM_JAPAN_PHOTO_CODE_SCOPE: CRM_JAPAN_PHOTO_CODE_FILES,
                    JAPAN_PAGINATION_CODE_SCOPE: JAPAN_PAGINATION_CODE_FILES,
                    JAPAN_STABILITY_CODE_SCOPE: JAPAN_STABILITY_CODE_FILES}
GENERATION_MOUNT = '/run/avtocena-china-generation'
HOST_BULK_FILES = {'details.sqlite', 'query.sqlite', 'DISPOSITIONS.ndjson', 'FILTER_SEMANTICS.json',
                   'FX_RECEIPT.json', 'RECONCILIATION.json', 'image.tar'}
# Keep the serving process out of disk exhaustion while staging. This is an
# operating-space policy floor; measured image content and unpack bytes are
# additional reservations, not assumed to fit inside this floor.
RELEASE_DISK_OPERATING_RESERVE = 2 * 1024 ** 3
FAILED_UPLOAD_RUNTIME = '822f925bb30c4e07010f6e14b6574f1b4bd6306e'
FAILED_UPLOAD_GENERATION = 'gen_china_45369451603_1'
FAILED_UPLOAD_WITNESS = {
    'runtimeSha': '5e62f9ff3a0079b07cd13b8ab912c5720dd22250',
    'pricingRuntimeSha': '64c6338e0db23c8999096bceefbf113c0136fe15',
    'generationId': FAILED_UPLOAD_GENERATION,
    'generationManifestSha256': 'd5745797cc162b82e0c0f0b1f49fef65f18f0d6649666562337183b18084dd75',
    'privateGenerationReceiptSha256': '25f5277665bcc1a72879d9a7e55cb39fc7d4bd57a061be2593d3a6a9d9f1cc22',
    'nonce': '2d015d0beef2af9f076bd1d47987dd88',
    'planSha256': '773cb37c8ecae1de789c895888fd2e56264b73503def96a32c86ee845283338c',
    'rollbackSha256': '3a431be4e34714930ce483f28575c797df5f49687a2157ab2be21d31016a8a06',
    'imageId': 'sha256:7af5df7fa93163687fcb5c0e1ad834176234319de13a4dd92ddc1d954fcc9381',
}
FAILED_UPLOAD_TARGETS = (
    {'nonce': '2ab6a761ac784094d102edd7be8708af',
     'planSha256': '998a10e522b1aacf493a309e9280075660816cb0d6926246884148f594d6d036',
     'rollbackSha256': '40d76cec42314ab0085d4ee216ecfa85f3a0910e8f7e4b32f5eb22daddcc0030'},
    {'nonce': 'ae835461a771911c083739ddbf03bead',
     'planSha256': '09ef828f1b541f85a9eecb1b1c58305f8a6a3c379222ecc6b2ad57b41168a22f',
     'rollbackSha256': 'b26506fabb43efa22e8b38c8163e8f0098a775d0ca33c8e3259124b0b5ce7f28'},
)
FAILED_UPLOAD_BULK_FILES = ('details.sqlite', 'query.sqlite', 'DISPOSITIONS.ndjson', 'image.tar')
FAILED_WITNESS_ACCEPTED_RUNTIME = '99c45a3b5d8439bbc1ee34702ba41340ada08125'
FAILED_WITNESS_TARGETS = (FAILED_UPLOAD_WITNESS, {
    **FAILED_UPLOAD_WITNESS,
    'runtimeSha': '860e1ff601c6852eb3b1474982e52e3a5300c4af',
    'nonce': 'df9db7228781df26f92a990a011eb1bd',
    'planSha256': '27888989f2a0e90e235f7a497fcce912ece493e9f5add5c40005e02ad991d9b2',
    'rollbackSha256': 'd550834e33b9cd9bf9b1be10c4c8f5358563d6aa56b2ba87794c9d5df9fdb5dd',
    'imageId': 'sha256:3c0389d7fcd0986a850d2f87c3259a75bddff3b0090ed0aef56eb1e190ef2238',
}, {
    **FAILED_UPLOAD_WITNESS,
    'runtimeSha': '1518035b9e6b717cd364ae8d13e63d0127899112',
    'nonce': '92ec4a21446a23bed345fd789b2b3cc5',
    'planSha256': '2b038c3566322b7be1f4e622716b8aed85e6e318fd323d31098db05dbb469964',
    'rollbackSha256': '6f86011baf31bf183c5b156586b4c9b8a6aa22a0648c2d5f3de4c6f6e57538e9',
    'imageId': 'sha256:0a1d136f6b292f9d027354fe8db3c14e12079e689e3f7b5773a7b014860213ea',
})
FAILED_WITNESS_BULK_BYTES = (13041560320, 13041559296, 13041561344)
RESOLVED_CLEANUP_WITNESS = {
    **FAILED_UPLOAD_WITNESS,
    'runtimeSha': '38895e53f7f770ee68edb0b8ad53056468b928a5',
    'nonce': '4567cf493328df1e43c586c84ba0f801',
    'planSha256': 'f181c53b79dc0d0d4345745de5d460dd6741cae3462d60a9d1f7d1acbd90b7b4',
    'rollbackSha256': 'f837bbab9d46863c5c02e7fa87d7e0adb0bcf070f5219879b2d526d9568f98b0',
    'imageId': 'sha256:c8fca211f0b5a7beede7e62ed6384b81ecc2c40f78f948053365392073f0c47e',
}
RESOLVED_CLEANUP_TARGETS = ({
    **FAILED_UPLOAD_WITNESS,
    'runtimeSha': '38895e53f7f770ee68edb0b8ad53056468b928a5',
    'nonce': 'bb85ea435dc8bbf6f28809be2ec0b447',
    'planSha256': '9309d5e0b06e2d4e34aefe9e9c09add5f3a54900dfd4130d02ab1f1966efa994',
    'rollbackSha256': '6e2e1f838df5d9dd7e8a4d61e3277096432c068c8e55b8519bdd5df502c7812e',
    'imageId': 'sha256:7c093eedb12cd825ba204d8f3758438a834d5bcece80c7a25f0040e4147159d9',
}, {
    **FAILED_UPLOAD_WITNESS,
    'runtimeSha': '38895e53f7f770ee68edb0b8ad53056468b928a5',
    'nonce': '4272af0282816d6454e7e62119d6eb68',
    'planSha256': '69752a498c9497b363b5ca1357d9ab136aeffeb99c4dcc16433f6bd2ad81f9d7',
    'rollbackSha256': 'a35e4d794482d9d21f918508e447c7ce5c2aed7e7968a76d1aa1800a8a0ed5b4',
    'imageId': 'sha256:c883ec9bd2203f5fbdac0da2860826da9ed8cd2233008feb567d128699dcbb54',
})
RESOLVED_CLEANUP_BULK_BYTES = (13041560320, 13041560320)

# Diagnostic bounds are independent of every acceptance route and threshold.
# Only logs from the existing speed gate's candidate/window are read.
HOME_TIMING_LOG_LINES = 2048
HOME_TIMING_LOG_BYTES = 512 * 1024
HOME_TIMING_ROWS = 512
HOME_TIMING_CAPTURE_SECONDS = 5
HOME_TIMING_PHASES = {'dealer', 'snapshot', 'counts', 'green', 'greenPricing', 'catalogPricing',
                      'dealerRail', 'japanRail', 'snapshotContext', 'snapshotBody', 'snapshotPrepared',
                      'snapshotManifest', 'snapshotOverview', 'snapshotProjection', 'snapshotEditorialPrepared'} | {
                          'snapshotEditorial:' + market for market in ('china', 'japan', 'korea', 'uae', 'europe', 'georgia')}


class ReleaseError(Exception):
    pass


def need(condition, code):
    if not condition:
        raise ReleaseError('china_host_' + code)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def json_bytes(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()


def canonical_sha(value):
    return sha(json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode())


def file_sha(filename):
    digest = hashlib.sha256()
    with filename.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def emit(value):
    sys.stdout.write(json.dumps(value, ensure_ascii=True, separators=(',', ':')) + '\n')
    sys.stdout.flush()


def regular(filename, maximum=None):
    metadata = filename.lstat()
    need(stat.S_ISREG(metadata.st_mode) and metadata.st_nlink == 1 and not filename.is_symlink(), 'regular_file')
    need(filename.resolve() == filename and metadata.st_uid == 0, 'file_owner')
    if maximum is not None:
        need(metadata.st_size <= maximum, 'file_size')
    return metadata


def new_file(filename, content, mode=0o400):
    fd = os.open(filename, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, mode)
    with os.fdopen(fd, 'wb') as stream:
        stream.write(content)
        stream.flush()
        os.fsync(stream.fileno())


class Docker(http.client.HTTPConnection):
    def __init__(self):
        super().__init__('localhost', timeout=90)

    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(self.timeout)
        self.sock.connect('/var/run/docker.sock')


def docker(method, target, body=None):
    connection = Docker()
    try:
        connection.request(method, target, body=json_bytes(body) if body is not None else None,
                           headers={'Content-Type': 'application/json'})
        response = connection.getresponse()
        raw = response.read(16 * 1024 * 1024 + 1)
        need(len(raw) <= 16 * 1024 * 1024 and response.status in (200, 201, 204), 'docker_http_' + str(response.status))
        return json.loads(raw) if raw else None
    finally:
        connection.close()


class HomeTimingTimeout(Exception):
    pass


def home_timing_row(line):
    """Copy only typed, bounded existing spans; never copy arbitrary log fields."""
    if not line.startswith(b'home_phase ') or len(line) > 16 * 1024:
        return None
    try:
        row = json.loads(line[len(b'home_phase '):])
        if not isinstance(row, dict) or row.get('phase') not in HOME_TIMING_PHASES:
            return None
        if not isinstance(row.get('trace'), str) or not re.fullmatch(
                r'[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}', row['trace']):
            return None
        if type(row.get('ms')) not in (int, float) or not math.isfinite(row['ms']) or not 0 <= row['ms'] <= 86400000 or type(row.get('ok')) is not bool:
            return None
        for key in ('policyDate', 'completedPolicyDate'):
            if not isinstance(row.get(key), str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', row[key]) or datetime.date.fromisoformat(row[key]).isoformat() != row[key]:
                return None
        clean = {key: row[key] for key in ('trace', 'phase', 'ms', 'ok', 'policyDate', 'completedPolicyDate')}
        if isinstance(row.get('generation'), str) and re.fullmatch(r'gen_[0-9]{1,20}_[a-z0-9-]{1,80}', row['generation']):
            clean['generation'] = row['generation']
        return clean
    except (ValueError, TypeError, OverflowError, RecursionError):
        return None


def home_timing_rows(raw):
    """Decode bounded non-TTY Docker frames, including split/interleaved lines."""
    limited = len(raw) > HOME_TIMING_LOG_BYTES
    raw = raw[:HOME_TIMING_LOG_BYTES]
    pending = {1: bytearray(), 2: bytearray()}
    rows, lines, rejected, offset = [], 0, 0, 0
    while offset < len(raw):
        if len(raw) - offset < 8:
            limited = True
            break
        header = raw[offset:offset + 8]
        if header[0] not in pending or header[1:4] != b'\x00\x00\x00':
            raise ValueError('home_timing_frame')
        size = int.from_bytes(header[4:8], 'big')
        offset += 8
        if size > len(raw) - offset:
            limited = True
            break
        stream = pending[header[0]]
        stream.extend(raw[offset:offset + size])
        offset += size
        while b'\n' in stream:
            line, _, remainder = stream.partition(b'\n')
            stream[:] = remainder
            if lines == HOME_TIMING_LOG_LINES or len(rows) == HOME_TIMING_ROWS:
                limited = True
                break
            lines += 1
            row = home_timing_row(bytes(line))
            if row is not None:
                rows.append(row)
            elif line.startswith(b'home_phase '):
                rejected += 1
        if limited and (lines == HOME_TIMING_LOG_LINES or len(rows) == HOME_TIMING_ROWS):
            break
    limited = limited or lines == HOME_TIMING_LOG_LINES or len(rows) == HOME_TIMING_ROWS or any(pending.values())
    return {'logBytes': len(raw), 'logLines': lines, 'rejectedRows': rejected, 'limited': limited, 'rows': rows}


def capture_home_timing(candidate, since, plan):
    """One read with a total wall-clock deadline, byte cap and Docker line cap."""
    if not re.fullmatch(r'[a-f0-9]{64}', candidate or '') or type(since) is not int:
        raise ValueError('home_timing_identity')
    # Never replace an existing alarm (in particular the browser rollback timer).
    if signal.getitimer(signal.ITIMER_REAL) != (0.0, 0.0):
        return None
    previous_handler = signal.getsignal(signal.SIGALRM)
    def timeout(*_):
        raise HomeTimingTimeout()
    connection = Docker()
    connection.timeout = HOME_TIMING_CAPTURE_SECONDS
    try:
        signal.signal(signal.SIGALRM, timeout)
        signal.setitimer(signal.ITIMER_REAL, HOME_TIMING_CAPTURE_SECONDS)
        target = '/containers/' + candidate + '/logs?' + urlencode({'stdout': 1, 'stderr': 1, 'follow': 0,
            'timestamps': 0, 'tail': HOME_TIMING_LOG_LINES, 'since': since, 'until': int(time.time()) + 1})
        connection.request('GET', target)
        response = connection.getresponse()
        if response.status != 200:
            raise ValueError('home_timing_http')
        result = home_timing_rows(response.read(HOME_TIMING_LOG_BYTES + 1))
        return {'version': 1, 'kind': 'china-home-phase-timing-v1', 'runtimeSha': plan['runtimeSha'],
                'nonce': plan['nonce'], **result}
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, previous_handler)
        connection.close()


def command(args, timeout=120):
    process = subprocess.run(args, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                             timeout=timeout, env={'PATH': '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'})
    need(process.returncode == 0, 'command_failed')
    return process.stdout


def env_map(container):
    values = container['Config']['Env']
    need(isinstance(values, list) and all(isinstance(v, str) and '=' in v and '\n' not in v and '\r' not in v for v in values), 'environment')
    result = dict(v.split('=', 1) for v in values)
    need(len(result) == len(values), 'environment_duplicates')
    return result


def backend(raw):
    found = re.findall(rb'(?m)^\s*proxy_pass http://127\.0\.0\.1:(\d+);\s*$', raw)
    need(len(found) == 1 and 3000 <= int(found[0]) < 4000, 'ingress_backend')
    return int(found[0])


def response_json(port, route, timeout=30, korea_target=None, uae_target=None, green_target=None, georgia_target=None):
    connection = http.client.HTTPConnection('127.0.0.1', port, timeout=timeout)
    try:
        connection.request('GET', route, headers={'Host': 'avtocena.com', 'Accept': 'application/json', 'Connection': 'close'})
        response = connection.getresponse()
        raw = response.read(20 * 1024 * 1024 + 1)
        need(response.status == 200 and len(raw) <= 20 * 1024 * 1024, 'http_response')
        if korea_target is not None:
            target=checked_korea_target(korea_target)
            need(response.getheader('x-avtocena-korea-generation') == target['generationId']
                 and response.getheader('x-avtocena-korea-manifest') == target['manifestSha256'], 'korea_response_generation')
        if uae_target is not None:
            target=checked_uae_target(uae_target)
            need(response.getheader('x-avtocena-uae-generation') == target['generationId']
                 and response.getheader('x-avtocena-uae-manifest') == target['manifestSha256'], 'uae_response_generation')
        if georgia_target is not None:
            target=checked_georgia_target(georgia_target)
            need(response.getheader('x-avtocena-georgia-generation') == target['generationId']
                 and response.getheader('x-avtocena-georgia-manifest') == target['manifestSha256'], 'georgia_response_generation')
        if green_target is not None:
            target=checked_green_target(green_target)
            need(response.getheader('x-avtocena-green-generation') == target['generationId']
                 and response.getheader('x-avtocena-green-manifest') == target['manifestSha256'], 'green_response_generation')
        return json.loads(raw)
    finally:
        connection.close()


def health(port, release):
    value = response_json(port, '/api/health', 5)
    need(value.get('ok') is True and value.get('releaseSha') == release and value.get('calculationVersion') == CALCULATION, 'health_identity')


def canonical_mounts(mounts):
    need(isinstance(mounts, list) and all(isinstance(row, dict) for row in mounts), 'mounts_shape')
    pairs = [(json.dumps(row, sort_keys=True, ensure_ascii=False, separators=(',', ':'), allow_nan=False), row) for row in mounts]
    need(len({key for key, _ in pairs}) == len(pairs), 'mounts_duplicate')
    # Docker builds this array from a map. Preserve every attribute and every
    # row; only the order is immaterial to container identity.
    return [row for _, row in sorted(pairs, key=lambda pair: pair[0])]


def protected_identity(container):
    return {key: container[key] for key in ('Id', 'Image', 'Config', 'HostConfig')} | {
        'Mounts': canonical_mounts(container['Mounts']),
        'Pid': container['State']['Pid'], 'StartedAt': container['State']['StartedAt'],
        'RestartCount': container['RestartCount'], 'Running': container['State']['Running']}


def retained_snapshot_guard(original_ingress, actual_ingress, expected, actual, raw_mounts, code):
    current = protected_identity(actual)
    if original_ingress == actual_ingress and expected == current:
        return raw_mounts != actual['Mounts'] and canonical_mounts(raw_mounts) == current['Mounts']
    error = ReleaseError('china_host_' + code)
    pid = lambda value: value if type(value) is int and 0 <= value <= 2147483647 else None
    started = lambda value: value if isinstance(value, str) and re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z', value) else None
    error.retained_fence = {'version': 1, 'kind': 'china-host-retained-fence-v1',
        'ingressChanged': original_ingress != actual_ingress,
        'changedFields': [key for key in expected if expected[key] != current.get(key)],
        'mountOrderOnly': raw_mounts != actual['Mounts'] and canonical_mounts(raw_mounts) == current['Mounts'],
        'beforePid': pid(expected['Pid']), 'afterPid': pid(current['Pid']),
        'beforeStartedAt': started(expected['StartedAt']), 'afterStartedAt': started(current['StartedAt'])}
    raise error


def generation_update(plan):
    return plan.get('mode') == 'generation-update'


def code_update(plan):
    return plan.get('mode') == 'code-update'


def code_scope(plan):
    scope = plan.get('codeScope', PHOTO_CODE_SCOPE)
    need(isinstance(scope, str) and scope in CODE_SCOPE_FILES, 'code_scope')
    return scope


def korea_local_binding_ready():
    proof, rows = KOREA_LOCAL_EXACT_SOURCE_PROOF, KOREA_LOCAL_REVIEWED_FILES
    if not (isinstance(proof, dict) and set(proof) == {'version','kind','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','manifestSha256','files'}
            and proof.get('version') == 1 and proof.get('kind') == 'catalog-korea-local-source-v1'
            and proof.get('retainedRuntime') == KOREA_LOCAL_RETAINED and type(proof.get('files')) is int
            and proof['files'] > 0 and len(rows) == proof['files'] and len(KOREA_LOCAL_CODE_FILES) == len(rows)
            and KOREA_LOCAL_REQUIRED_FILES <= KOREA_LOCAL_CODE_FILES
            and all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha','runtimeTree'))
            and proof['runtimeSha'] != KOREA_LOCAL_RETAINED
            and all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256','manifestSha256'))):
        return False
    for row in rows:
        if not (isinstance(row,dict) and set(row) == {'path','beforeMode','afterMode','beforeSha256','afterSha256'}
                and isinstance(row.get('path'),str) and row['path'] and not row['path'].startswith('/')
                and not re.search(r'[\x00-\x1f\x7f\\]',row['path']) and all(part not in ('','.','..') for part in row['path'].split('/'))):
            return False
        for prefix in ('before','after'):
            if not ((row[prefix+'Mode'] is None and row[prefix+'Sha256'] is None) or
                    row[prefix+'Mode'] in ('100644','100755') and isinstance(row[prefix+'Sha256'],str)
                    and re.fullmatch(r'[a-f0-9]{64}',row[prefix+'Sha256'])):
                return False
        if row['beforeMode'] == row['afterMode'] and row['beforeSha256'] == row['afterSha256']:
            return False
    return [row['path'] for row in rows] == sorted(KOREA_LOCAL_CODE_FILES) and sha(json.dumps(rows,separators=(',',':')).encode()) == proof['manifestSha256']


def korea_local_identity(plan):
    return korea_local_binding_ready() and isinstance(plan,dict) and plan.get('codeScope') == KOREA_LOCAL_CODE_SCOPE and \
        plan.get('retainedRuntime') == KOREA_LOCAL_RETAINED and all(plan.get(key) == KOREA_LOCAL_EXACT_SOURCE_PROOF[key]
            for key in ('runtimeSha','runtimeTree','runtimeDiffSha256')) and \
        plan.get('acceptancePolicy') == KOREA_LOCAL_TIMING_POLICY and 'countAcceptance' not in plan


def korea_local_plan(plan):
    return korea_local_identity(plan) and isinstance(plan.get('runtimeFiles'),list) and \
        len(plan['runtimeFiles']) == len(KOREA_LOCAL_CODE_FILES) and all(isinstance(name,str) for name in plan['runtimeFiles']) and \
        set(plan['runtimeFiles']) == KOREA_LOCAL_CODE_FILES


def korea_observed_timing(plan):
    return code_update(plan) and korea_local_identity(plan)


def korea_timing_fields(value):
    return isinstance(value,dict) and value.get('timingPolicy') == KOREA_LOCAL_TIMING_POLICY and \
        value.get('speedGateRequired') is False and 'speedPassed' in value and value['speedPassed'] is None and \
        value.get('timingObserved') is True


def checked_korea_target(value):
    need(isinstance(value,dict) and set(value) == {'generationId','manifestSha256'} and
         isinstance(value.get('generationId'),str) and re.fullmatch(r'gen_korea_[1-9][0-9]*_[1-9][0-9]*',value['generationId']) and
         isinstance(value.get('manifestSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['manifestSha256']), 'korea_target')
    return dict(value)


def read_korea_local_target():
    # Preflight and each candidate guard re-observe the exact local pointer.
    # Database checksums and report bindings are separately enforced by reader.
    for directory in (KOREA_LOCAL_ROOT,KOREA_LOCAL_ROOT / 'generations'):
        info=directory.lstat()
        need(stat.S_ISDIR(info.st_mode) and not stat.S_ISLNK(info.st_mode) and info.st_uid == 0
             and stat.S_IMODE(info.st_mode) in (0o555,0o755), 'korea_directory')
    pointer=KOREA_LOCAL_ROOT / 'accepted.json'; info=pointer.lstat()
    need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
         and stat.S_IMODE(info.st_mode) in (0o400,0o600) and 0 < info.st_size <= 4096, 'korea_pointer')
    raw=pointer.read_bytes(); value=json.loads(raw)
    need(set(value) == {'version','kind','market','current','rollback'} and value.get('version') == 1
         and value.get('kind') == 'korea-local-accepted-v1' and value.get('market') == 'korea', 'korea_pointer')
    target=checked_korea_target(value.get('current'))
    if value.get('rollback') is not None:
        checked_korea_target(value['rollback'])
    directory=KOREA_LOCAL_ROOT / 'generations' / target['generationId']; info=directory.lstat()
    need(stat.S_ISDIR(info.st_mode) and not stat.S_ISLNK(info.st_mode) and info.st_uid == 0
         and stat.S_IMODE(info.st_mode) in (0o555,0o755), 'korea_generation_directory')
    manifest_file=directory / 'GENERATION.json'; info=manifest_file.lstat()
    need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
         and stat.S_IMODE(info.st_mode) in (0o400,0o444) and 0 < info.st_size <= 1024*1024, 'korea_manifest_file')
    manifest_raw=manifest_file.read_bytes(); manifest=json.loads(manifest_raw)
    need(sha(manifest_raw) == target['manifestSha256'] and manifest.get('version') == 1
         and manifest.get('kind') == 'korea-local-generation-v1' and manifest.get('market') == 'korea'
         and manifest.get('generationId') == target['generationId'] and manifest.get('minimumYear') == 2015
         and manifest.get('source',{}).get('identity',{}).get('provider') == 'auto_api_encar'
         and manifest.get('source',{}).get('identity',{}).get('scope',{}).get('year_from') == 2015, 'korea_manifest')
    need(pointer.read_bytes() == raw, 'korea_pointer_changed')
    return target


def read_korea_candidate_identity(target, offer_id):
    # The public search projection deliberately omits the supplier lot. Read
    # exactly one saved detail from the authenticated, read-only generation;
    # subsequent pinned report requests exercise the runtime's locator checks.
    target=checked_korea_target(target)
    need(isinstance(offer_id,str) and re.fullmatch(r'[a-f0-9]{24}',offer_id), 'korea_candidate_identity')
    need(read_korea_local_target() == target, 'korea_target_changed')
    directory=KOREA_LOCAL_ROOT / 'generations' / target['generationId']
    manifest_raw=(directory / 'GENERATION.json').read_bytes()
    need(sha(manifest_raw) == target['manifestSha256'], 'korea_manifest')
    manifest=json.loads(manifest_raw); descriptor=manifest.get('files',{}).get('details')
    need(isinstance(descriptor,dict) and descriptor.get('name') == 'details.sqlite'
         and type(descriptor.get('bytes')) is int and descriptor['bytes'] > 0
         and isinstance(descriptor.get('sha256'),str) and re.fullmatch(r'[a-f0-9]{64}',descriptor['sha256']), 'korea_detail_descriptor')
    filename=directory / 'details.sqlite'
    def identity():
        info=regular(filename)
        need(stat.S_IMODE(info.st_mode) in (0o400,0o444) and info.st_size == descriptor['bytes'], 'korea_detail_file')
        return (info.st_dev,info.st_ino,info.st_size,info.st_mtime_ns,info.st_ctime_ns)
    before=identity()
    need(file_sha(filename) == descriptor['sha256'] and identity() == before, 'korea_detail_checksum')
    connection=sqlite3.connect(filename.as_uri()+'?mode=ro&immutable=1',uri=True,timeout=5)
    try:
        connection.enable_load_extension(False)
        connection.execute('PRAGMA trusted_schema=OFF')
        connection.execute('PRAGMA query_only=ON')
        deadline=time.monotonic()+10
        connection.set_progress_handler(lambda: time.monotonic() >= deadline,1000)
        # Bound the full JSON before returning it from SQLite to Python.
        rows=connection.execute("SELECT CASE WHEN typeof(full_json)='text' AND length(CAST(full_json AS BLOB)) BETWEEN 1 AND ? "
                                "THEN full_json END,full_sha256 FROM offers WHERE id=? LIMIT 2",(4*1024*1024,offer_id)).fetchall()
    except sqlite3.Error:
        need(False, 'korea_detail_sqlite')
    finally:
        connection.close()
    need(identity() == before, 'korea_detail_changed')
    need(read_korea_local_target() == target, 'korea_target_changed')
    need(len(rows) == 1 and isinstance(rows[0][0],str) and sha(rows[0][0].encode()) == rows[0][1], 'korea_detail_row_checksum')
    offer=json.loads(rows[0][0])
    need(isinstance(offer,dict) and offer.get('id') == offer_id and offer.get('market') == 'korea'
         and offer.get('sourceId') == 'encar_direct' and isinstance(offer.get('operational'),dict)
         and offer['operational'].get('provider') == 'auto_api_encar' and type(offer.get('year')) is int
         and 2015 <= offer['year'] <= 9007199254740991, 'korea_detail_identity')
    lot=offer.get('sourceOfferId')
    need(isinstance(lot,str) and re.fullmatch(r'[0-9]{6,10}',lot)
         and sha(('encar_direct:'+lot).encode())[:24] == offer_id, 'korea_candidate_identity')
    return lot



def add_korea_local_mount(plan,env,mounts,binds,candidate_env):
    need(korea_observed_timing(plan), 'korea_mount_scope')
    need(read_korea_local_target() == checked_korea_target(plan.get('koreaTarget')), 'korea_target_changed')
    need('CATALOG_KOREA_LOCAL_ROOT' not in env and not any(row.get('Destination') == KOREA_LOCAL_MOUNT for row in mounts), 'korea_mount_collision')
    return (list(binds) + [str(KOREA_LOCAL_ROOT) + ':' + KOREA_LOCAL_MOUNT + ':ro'],
            list(candidate_env) + ['CATALOG_KOREA_LOCAL_ROOT=' + KOREA_LOCAL_MOUNT])


def korea_local_source_passed(value,plan):
    exact=KOREA_LOCAL_EXACT_SOURCE_PROOF
    return korea_local_plan(plan) and isinstance(value,dict) and set(value) == set(exact) and all(
        type(value[key]) is type(expected) and value[key] == expected for key,expected in exact.items())


def korea_local_pricing_passed(proof,plan):
    p=proof.get('koreaLocalPricingProjection') if isinstance(proof,dict) else None
    return korea_local_identity(plan) and isinstance(p,dict) and p.get('version') == 1 and \
        p.get('kind') == 'korea-local-pricing-projection-v1' and p.get('runtimeSha') == plan.get('runtimeSha') and \
        p.get('retainedRuntime') == KOREA_LOCAL_RETAINED and p.get('reviewedManifestSha256') == KOREA_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'] and \
        p.get('formulasUnchanged') is True and p.get('chinaPricingUnchanged') is True and \
        p.get('sharedPricingOriginalSha256') == 'ad36937f1638eebc5693771e16eb1d2cbe05c06427b1c8b92b47a472e0cee8ef' and p.get('workerOriginalSha256') == '0d8c93feee6cb1eaf69fdd31e4b4e30a9baf2a4cdafad69f6ed138a00761d73c' and \
        proof.get('protectedPricingPathsUnchanged') is False and proof.get('otherProtectedPricingPathsUnchanged') is True and \
        proof.get('runtimeSha') == plan.get('runtimeSha') and proof.get('runtimeTree') == plan.get('runtimeTree') and \
        proof.get('pricingRuntimeSha') == '64c6338e0db23c8999096bceefbf113c0136fe15' and proof.get('pricingRuntimeTree') == 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3' and \
        proof.get('retainedPricingToServingDiffSha256') == '10fc91f9df8af11ecc512956d37c70e885107a69f91030f93f8763bd2e871783' and 'sharedPricingExportOnly' not in proof


def korea_local_fixture_passed(value,plan):
    names=[str(width)+'-'+theme+'-'+kind+'.png' for width in (390,1440) for theme in ('light','dark') for kind in ('history','inspection')]
    return korea_local_plan(plan) and isinstance(value,dict) and value.get('version') == 1 and \
        value.get('kind') == 'korea-local-fixtures-v1' and value.get('runtimeSha') == plan.get('runtimeSha') and \
        value.get('reviewedManifestSha256') == KOREA_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'] and value.get('passed') is True and \
        isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) and value.get('cases') == 5 and \
        isinstance(value.get('screenshots'),list) and len(value['screenshots']) == 8 and all(isinstance(row,dict) and row.get('name') == names[index] and
            isinstance(row.get('sha256'),str) and re.fullmatch(r'[a-f0-9]{64}',row['sha256']) and type(row.get('bytes')) is int and row['bytes'] > 24
            for index,row in enumerate(value['screenshots']))


def korea_live_passed(report,plan,oracle_sha):
    try:
        return isinstance(report,dict) and report.get('version') == 1 and report.get('kind') == 'korea-local-browser-v1' and \
            report.get('codeScope') == KOREA_LOCAL_CODE_SCOPE and korea_timing_fields(report) and report.get('passed') is True and \
            report.get('release') == plan['runtimeSha'] and report.get('nonce') == plan['nonce'] and \
            report.get('generationManifestSha256') == plan['generationManifestSha256'] and report.get('oracleSha256') == oracle_sha and \
            checked_korea_target(report.get('koreaTarget')) == checked_korea_target(plan.get('koreaTarget')) and \
            all(report.get(key) is True for key in ('catalogPassed','filterPassed','paginationPassed','sameCityDetailPassed','historyPassed',
                'inspectionPassed','identityPassed','readOnlyBrowserFence','generationPinnedPassed')) and \
            all(type(report.get(key)) is int and report[key] == 0 for key in ('productionMutations','directSupplierApiRequests','unexpectedRequests')) and \
            type(report.get('apiRequests')) is int and 8 <= report['apiRequests'] <= 32 and \
            type(report.get('siteRequests')) is int and report['apiRequests'] <= report['siteRequests'] <= 256 and \
            type(report.get('elapsedMs')) in (int,float) and math.isfinite(report['elapsedMs']) and 0 <= report['elapsedMs'] <= 240000
    except (ReleaseError,KeyError,TypeError):
        return False



# The UAE successor has its own exact admission scope; no unsealed profile is admitted.
def uae_local_binding_ready():
    proof, rows = UAE_LOCAL_EXACT_SOURCE_PROOF, UAE_LOCAL_REVIEWED_FILES
    if not (isinstance(proof, dict) and set(proof) == {'version','kind','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','manifestSha256','files'}
            and proof.get('version') == 1 and proof.get('kind') == 'catalog-uae-local-source-v1'
            and proof.get('retainedRuntime') == UAE_LOCAL_RETAINED and type(proof.get('files')) is int
            and proof['files'] > 0 and len(rows) == proof['files'] and len(UAE_LOCAL_CODE_FILES) == len(rows)
            and UAE_LOCAL_REQUIRED_FILES <= UAE_LOCAL_CODE_FILES
            and all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha','runtimeTree'))
            and proof['runtimeSha'] != UAE_LOCAL_RETAINED
            and all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256','manifestSha256'))):
        return False
    for row in rows:
        if not (isinstance(row,dict) and set(row) == {'path','beforeMode','afterMode','beforeSha256','afterSha256'}
                and isinstance(row.get('path'),str) and row['path'] and not row['path'].startswith('/')
                and not re.search(r'[\x00-\x1f\x7f\\]',row['path']) and all(part not in ('','.','..') for part in row['path'].split('/'))):
            return False
        for prefix in ('before','after'):
            if not ((row[prefix+'Mode'] is None and row[prefix+'Sha256'] is None) or
                    row[prefix+'Mode'] in ('100644','100755') and isinstance(row[prefix+'Sha256'],str)
                    and re.fullmatch(r'[a-f0-9]{64}',row[prefix+'Sha256'])):
                return False
        if row['beforeMode'] == row['afterMode'] and row['beforeSha256'] == row['afterSha256']:
            return False
    return [row['path'] for row in rows] == sorted(UAE_LOCAL_CODE_FILES) and sha(json.dumps(rows,separators=(',',':')).encode()) == proof['manifestSha256']

def uae_local_identity(plan):
    return uae_local_binding_ready() and isinstance(plan,dict) and plan.get('codeScope') == UAE_LOCAL_CODE_SCOPE and \
        plan.get('retainedRuntime') == UAE_LOCAL_RETAINED and all(plan.get(key) == UAE_LOCAL_EXACT_SOURCE_PROOF[key]
            for key in ('runtimeSha','runtimeTree','runtimeDiffSha256')) and \
        plan.get('acceptancePolicy') == UAE_LOCAL_TIMING_POLICY and 'countAcceptance' not in plan

def uae_local_plan(plan):
    return uae_local_identity(plan) and isinstance(plan.get('runtimeFiles'),list) and \
        len(plan['runtimeFiles']) == len(UAE_LOCAL_CODE_FILES) and all(isinstance(name,str) for name in plan['runtimeFiles']) and \
        set(plan['runtimeFiles']) == UAE_LOCAL_CODE_FILES

def uae_observed_timing(plan):
    return code_update(plan) and uae_local_identity(plan)

def uae_timing_fields(value):
    return isinstance(value,dict) and value.get('timingPolicy') == UAE_LOCAL_TIMING_POLICY and \
        value.get('speedGateRequired') is False and 'speedPassed' in value and value['speedPassed'] is None and \
        value.get('timingObserved') is True

def checked_uae_target(value):
    need(isinstance(value,dict) and set(value) == {'generationId','manifestSha256'} and
         isinstance(value.get('generationId'),str) and re.fullmatch(r'gen_uae_[1-9][0-9]*_[1-9][0-9]*',value['generationId']) and
         isinstance(value.get('manifestSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['manifestSha256']), 'uae_target')
    return dict(value)

def read_uae_local_target():
    # Preflight and each candidate guard re-observe the exact local pointer.
    # Database checksums and report bindings are separately enforced by reader.
    for directory in (UAE_LOCAL_ROOT,UAE_LOCAL_ROOT / 'generations'):
        info=directory.lstat()
        need(stat.S_ISDIR(info.st_mode) and not stat.S_ISLNK(info.st_mode) and info.st_uid == 0
             and stat.S_IMODE(info.st_mode) in (0o555,0o755), 'uae_directory')
    pointer=UAE_LOCAL_ROOT / 'accepted.json'; info=pointer.lstat()
    need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
         and stat.S_IMODE(info.st_mode) in (0o400,0o600) and 0 < info.st_size <= 4096, 'uae_pointer')
    raw=pointer.read_bytes(); value=json.loads(raw)
    need(set(value) == {'version','kind','market','current','rollback'} and value.get('version') == 1
         and value.get('kind') == 'uae-local-accepted-v1' and value.get('market') == 'uae', 'uae_pointer')
    target=checked_uae_target(value.get('current'))
    if value.get('rollback') is not None:
        checked_uae_target(value['rollback'])
    directory=UAE_LOCAL_ROOT / 'generations' / target['generationId']; info=directory.lstat()
    need(stat.S_ISDIR(info.st_mode) and not stat.S_ISLNK(info.st_mode) and info.st_uid == 0
         and stat.S_IMODE(info.st_mode) in (0o555,0o755), 'uae_generation_directory')
    manifest_file=directory / 'GENERATION.json'; info=manifest_file.lstat()
    need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
         and stat.S_IMODE(info.st_mode) in (0o400,0o444) and 0 < info.st_size <= 1024*1024, 'uae_manifest_file')
    manifest_raw=manifest_file.read_bytes(); manifest=json.loads(manifest_raw)
    need(sha(manifest_raw) == target['manifestSha256'] and manifest.get('version') == 1
         and manifest.get('kind') == 'uae-local-generation-v1' and manifest.get('market') == 'uae'
         and manifest.get('schemaVersion') == 1
         and manifest.get('generationId') == target['generationId'] and 'minimumYear' in manifest and manifest['minimumYear'] is None
         and manifest.get('source',{}).get('identity',{}).get('provider') == 'auto_api_dubicars'
         and manifest.get('source',{}).get('identity',{}).get('version') == 2
         and manifest.get('source',{}).get('identity',{}).get('market') == 'uae'
         and manifest.get('source',{}).get('identity',{}).get('scope') == {'platform':'dubicars','endpoint':'offers'}
         and manifest.get('source',{}).get('identity',{}).get('scopeSha256') == 'cfdbcfa88dbccd164163281601e4f63668f005043af8614a20c8789401ce63b9', 'uae_manifest')
    need(pointer.read_bytes() == raw, 'uae_pointer_changed')
    return target

def uae_local_source_passed(value,plan):
    exact=UAE_LOCAL_EXACT_SOURCE_PROOF
    return uae_local_plan(plan) and isinstance(value,dict) and set(value) == set(exact) and all(
        type(value[key]) is type(expected) and value[key] == expected for key,expected in exact.items())


def add_uae_local_mount(plan,env,mounts,binds,candidate_env):
    need(uae_observed_timing(plan), 'uae_mount_scope')
    need(read_uae_local_target() == checked_uae_target(plan.get('uaeTarget')), 'uae_target_changed')
    need(read_korea_local_target() == checked_korea_target(plan.get('preservedKoreaTarget')), 'uae_korea_target_changed')
    korea=[row for row in mounts if row.get('Destination') == KOREA_LOCAL_MOUNT]
    need(env.get('CATALOG_KOREA_LOCAL_ROOT') == KOREA_LOCAL_MOUNT and len(korea) == 1
         and korea[0].get('Type') == 'bind' and korea[0].get('Source') == str(KOREA_LOCAL_ROOT)
         and korea[0].get('RW') is False
         and binds.count(str(KOREA_LOCAL_ROOT)+':'+KOREA_LOCAL_MOUNT+':ro') == 1
         and candidate_env.count('CATALOG_KOREA_LOCAL_ROOT='+KOREA_LOCAL_MOUNT) == 1, 'uae_korea_mount')
    need('CATALOG_UAE_LOCAL_ROOT' not in env and not any(row.get('Destination') == UAE_LOCAL_MOUNT for row in mounts), 'uae_mount_collision')
    return (list(binds) + [str(UAE_LOCAL_ROOT)+':'+UAE_LOCAL_MOUNT+':ro'],
            list(candidate_env) + ['CATALOG_UAE_LOCAL_ROOT='+UAE_LOCAL_MOUNT])

def uae_local_pricing_passed(proof,plan):
    p=proof.get('uaeLocalPricingProjection') if isinstance(proof,dict) else None
    return uae_local_identity(plan) and isinstance(p,dict) and p.get('version') == 1 and \
        p.get('kind') == 'uae-local-pricing-projection-v1' and p.get('runtimeSha') == plan.get('runtimeSha') and \
        p.get('retainedRuntime') == UAE_LOCAL_RETAINED and p.get('reviewedManifestSha256') == UAE_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'] and \
        p.get('formulasUnchanged') is True and p.get('chinaPricingUnchanged') is True and p.get('koreaPricingUnchanged') is True and \
        p.get('sharedPricingOriginalSha256') == '5a05178245aa97a906f2d6a623318fcecc590f823baf2d0fd9de63301028a852' and p.get('workerOriginalSha256') == '0d8c93feee6cb1eaf69fdd31e4b4e30a9baf2a4cdafad69f6ed138a00761d73c' and \
        proof.get('protectedPricingPathsUnchanged') is False and proof.get('otherProtectedPricingPathsUnchanged') is True and \
        proof.get('runtimeSha') == plan.get('runtimeSha') and proof.get('runtimeTree') == plan.get('runtimeTree') and \
        proof.get('pricingRuntimeSha') == '64c6338e0db23c8999096bceefbf113c0136fe15' and proof.get('pricingRuntimeTree') == 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3' and \
        proof.get('retainedPricingToServingDiffSha256') == 'af8f7dd4bb812c764ddc04ebb7978453b01ff51b9fadee6a0c4b1b85e58cab02' and 'sharedPricingExportOnly' not in proof

def uae_local_fixture_passed(value,plan):
    names=[str(width)+'-'+kind+'.png' for width in (390,1440) for kind in ('catalog','detail')]
    return uae_local_plan(plan) and isinstance(value,dict) and value.get('version') == 1 and \
        value.get('kind') == 'uae-local-fixtures-v1' and value.get('mode') == 'controlled-runtime-fixture' and value.get('runtimeSha') == plan.get('runtimeSha') and value.get('runtimeTree') == plan.get('runtimeTree') and \
        value.get('reviewedManifestSha256') == UAE_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'] and value.get('passed') is True and \
        isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) and value.get('cases') == 6 and \
        isinstance(value.get('screenshots'),list) and len(value['screenshots']) == 4 and all(isinstance(row,dict) and row.get('name') == names[index] and
            isinstance(row.get('sha256'),str) and re.fullmatch(r'[a-f0-9]{64}',row['sha256']) and type(row.get('bytes')) is int and row['bytes'] > 24
            for index,row in enumerate(value['screenshots']))

def uae_live_passed(report,plan,oracle_sha):
    try:
        return isinstance(report,dict) and report.get('version') == 1 and report.get('kind') == 'uae-local-browser-v1' and \
            report.get('codeScope') == UAE_LOCAL_CODE_SCOPE and uae_timing_fields(report) and report.get('passed') is True and \
            report.get('release') == plan['runtimeSha'] and report.get('nonce') == plan['nonce'] and \
            report.get('generationManifestSha256') == plan['generationManifestSha256'] and report.get('oracleSha256') == oracle_sha and \
            checked_uae_target(report.get('uaeTarget')) == checked_uae_target(plan.get('uaeTarget')) and \
            all(report.get(key) is True for key in ('catalogPassed','filterPassed','paginationPassed','sameCityDetailPassed',
                'identityPassed','readOnlyBrowserFence','generationPinnedPassed')) and \
            all(type(report.get(key)) is int and report[key] == 0 for key in ('productionMutations','directSupplierApiRequests','unexpectedRequests')) and \
            type(report.get('apiRequests')) is int and 6 <= report['apiRequests'] <= 32 and \
            type(report.get('siteRequests')) is int and report['apiRequests'] <= report['siteRequests'] <= 256 and \
            type(report.get('elapsedMs')) in (int,float) and math.isfinite(report['elapsedMs']) and 0 <= report['elapsedMs'] <= 240000
    except (ReleaseError,KeyError,TypeError):
        return False



# Exact Japan shared-link successor of the installed C7 runtime. These pins
# bind the reviewed direct successor without rewriting historical profiles.
JAPAN_SHARED_LINKS_RETAINED = '4acf5fe2613fc5ed7142a066c4041e8e80c7cc1e'
JAPAN_SHARED_LINKS_RETAINED_IMAGE = 'sha256:cd64b017002aa5e923a2a5e83203ea2cff48609e7e778aab8c4f21aa7252e2b0'
JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'japan-shared-links-source-v1', 'retainedRuntime': '4acf5fe2613fc5ed7142a066c4041e8e80c7cc1e', 'runtimeSha': 'eaf038b01410a29b6f209473ce8eec7b06fd3130', 'runtimeTree': '358db8b28d51a9e68facba50bca653b08200d5f6', 'runtimeDiffSha256': '2650cf139f7f016f82025323d3d207d1f344bd3febf9818bbe5becf2ac2c8842', 'manifestSha256': '10ab7df123548e450125f8c57d125980628734cce0f636e05e389bfe3bfdf635', 'files': 33}
JAPAN_SHARED_LINKS_REVIEWED_FILES = [{'path': 'apps/web/app/(public)/api/catalog/search/route.ts', 'beforeMode': '100644', 'beforeSha256': 'e0c6a27bc0caa5ccb524ea318e2b5741a6d934d33935b7e9970e388379f72831', 'afterMode': '100644', 'afterSha256': 'b43c14087dcc2b012ebeba3c08e5ab438d9bf308ab4578dc4048c095c31e6cde'}, {'path': 'apps/web/app/catalog-filter-compact.css', 'beforeMode': '100644', 'beforeSha256': 'eb0565dff2498dc2ef45ae4d89433fe675028ef5458ddc7cf901879abf542383', 'afterMode': '100644', 'afterSha256': '247555ab1f4df1cc90bb04dad9dc9c50a035ecf1101af1d80c419cf85c88019f'}, {'path': 'apps/web/components/catalog/AjesCatalog.tsx', 'beforeMode': '100644', 'beforeSha256': 'f653d4cc03f49185ad5f6b5b91ecac292c9f9d9f0162255ee4b951d6e9d287ae', 'afterMode': '100644', 'afterSha256': 'ed4fe424f42ef21fe24b8bddf12e35274082e4d1839e7814d7a5c60ed1849156'}, {'path': 'apps/web/components/catalog/CatalogChassisSelect.tsx', 'beforeMode': '100644', 'beforeSha256': '5d18a436c19abee6bc3ca0c91a79751109c797ee83543cf60fdb3378c8406d06', 'afterMode': '100644', 'afterSha256': '157fe1a83d10d3d62217d5120e99d5b1bec7d97731345965d3a71bb68b1d5fdf'}, {'path': 'apps/web/components/catalog/CatalogFilters.tsx', 'beforeMode': '100644', 'beforeSha256': 'f46bba2ef0f7f174011edd2d82b42c66cf8da1d576c8a05db4333c16e9c75d07', 'afterMode': '100644', 'afterSha256': '0ca8ce9074fb17b4515bffc3adfda7dc0ecd86673871c1d60a0ac9c0fb5907e4'}, {'path': 'apps/web/lib/catalog/ajes-catalog.ts', 'beforeMode': '100644', 'beforeSha256': 'df024f761c24611532d19168dd7dcf339428d54bc2edcc17a6c42fcf784e48af', 'afterMode': '100644', 'afterSha256': 'bde3c06cc1e538aafc29a9a49baa2b15356c627196b29ca684b923e6f901588a'}, {'path': 'apps/web/lib/catalog/ajes-census.ts', 'beforeMode': '100644', 'beforeSha256': '21b937da0e7c8e87d16f3f36cb1680730ec8454c6380137d411fb998a92bfe91', 'afterMode': '100644', 'afterSha256': '99d5a3ad868f935d2a62f8d46661e43343a8acd38ff136405b50dc8e63ed973e'}, {'path': 'apps/web/lib/catalog/ajes-query.ts', 'beforeMode': '100644', 'beforeSha256': '3ed88e159948ec0c825f34a7c21bcf92d92faa53dad308e0406383aee07a1191', 'afterMode': '100644', 'afterSha256': '91f70519d5a1ff04045b76c1b241ea0e020b395b2f241967a85c38c4a28452bb'}, {'path': 'apps/web/lib/catalog/ajes-result-filter.ts', 'beforeMode': '100644', 'beforeSha256': 'c415f6cb843f64e53942a7b4583e62a77146004ef152c55b11554d05d197538b', 'afterMode': '100644', 'afterSha256': '0016240f47e85805b89cc56d95d7099e3e1a3a9b4b1e003bb7f8dc112a7dd54e'}, {'path': 'apps/web/lib/catalog/ajes-saved-search.ts', 'beforeMode': '100644', 'beforeSha256': '50c1f72da31587c15087c1898381e11e5a6820bd81d8caf7d3181fd5fa8ff431', 'afterMode': '100644', 'afterSha256': 'a1eda7a7fdd5d826f0a6de9249096898c3d8c7fd93c8f6390db2303c32a711da'}, {'path': 'apps/web/lib/catalog/auction-grade-filter.ts', 'beforeMode': '100644', 'beforeSha256': '344c2f2c1d7860d1b97954e310efc29a45f2f2aca3944e6c0fe19c461eb3a5a9', 'afterMode': '100644', 'afterSha256': '4fa5e3d14fa9a27e1ac0db7fd982ad7f19dc87545a23df2ce096031bd96c6d9a'}, {'path': 'apps/web/lib/catalog/catalog-filter-query.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '3b0bc109ad7da787829202780d192e5fc9b550870182dc5f2ad3a266b536a75c'}, {'path': 'apps/web/lib/catalog/catalog-routes.ts', 'beforeMode': '100644', 'beforeSha256': '98ed8292a3312c12781d21a1f47ca91c6cd5e557310b583d5574c686fda32824', 'afterMode': '100644', 'afterSha256': '9855c39b63d4650ee34d72662dc7bf6c6f23c447e14b3a6f0a1471f053c62b0b'}, {'path': 'apps/web/lib/dealers/selection-share.ts', 'beforeMode': '100644', 'beforeSha256': 'bffc265e7ea3c4bcf34cd46f37a2047cb7c9d95b73b332fe76433f6ad769fe87', 'afterMode': '100644', 'afterSha256': '0610ff2b94ef4449d8c9b8c3a925e63793249093a79004a8ba1c873a0bd71801'}, {'path': 'tests/ajes-admitted-pricing.test.ts', 'beforeMode': '100644', 'beforeSha256': '29bcbd4b4dde8ab21e5d74c84ed3e9a6eec344d95833796306d8116529cc98db', 'afterMode': '100644', 'afterSha256': '4815c4c693b7686aa29b7f87c7daa8b13cd6675de4514d76c72b898dd96d3af0'}, {'path': 'tests/ajes-catalog-count-continuation.test.ts', 'beforeMode': '100644', 'beforeSha256': 'de625c7bc8a99b48d347d00f4f0452a2e4631752a88b71a64d3a56be22834bf4', 'afterMode': '100644', 'afterSha256': '4a3ee246386a99c4e0561bc5315778d0170846e99cc97a4e1f3d310ae74bf372'}, {'path': 'tests/ajes-catalog-failure-diagnostic.test.ts', 'beforeMode': '100644', 'beforeSha256': '887faf5b0f880c3a093f4c27ed0e24bcbd06252a44a32e186f28804c4e42cf5d', 'afterMode': '100644', 'afterSha256': '34cba0375b623065e9b5da850c6350693f0069bc49a0093ad7c1db9f12e2b3b2'}, {'path': 'tests/ajes-catalog-progressive.test.ts', 'beforeMode': '100644', 'beforeSha256': 'e82833c018df8cb666d2b71d0cd27a4701e133112e2eb5c6a596137e29589b7f', 'afterMode': '100644', 'afterSha256': 'e13de94f7371e053a50f90a2e3040c97454514c14cd1eea852b8f736ec465576'}, {'path': 'tests/ajes-model-cursor-continuity.test.ts', 'beforeMode': '100644', 'beforeSha256': 'fe1598063916f94745fbda69a501c9873a25715ff9a0751156ba1d110a29dc77', 'afterMode': '100644', 'afterSha256': 'e8390fe42fb42c2ab14645f079d3e8a1d9c549808c404357a0ae2bfeb6ad08a6'}, {'path': 'tests/ajes-model-recovery.test.ts', 'beforeMode': '100644', 'beforeSha256': '2cb3af1be7b89c2ce5f90a727049ed5db6d778339e6d91f769a9b603b5275d26', 'afterMode': '100644', 'afterSha256': '2a183a903b8edca3cf6c77cb112d293827b3162c80519fc9e7934de4951be526'}, {'path': 'tests/ajes-pricing-read-recovery.test.ts', 'beforeMode': '100644', 'beforeSha256': '7ff70da558caaac060fe100c95f43f2d55fafe01685ea492cbb5d34bed717191', 'afterMode': '100644', 'afterSha256': '2db128329527451d5009332aec7030cc8a3a81f0fda61b85a562adb524f413f7'}, {'path': 'tests/ajes-query-stability.test.ts', 'beforeMode': '100644', 'beforeSha256': '57cf12c432cdc4275af36d156efd51d6f7caa5e6f56e122799b9a0ed50311390', 'afterMode': '100644', 'afterSha256': '109e54b3704adb5face7fe7d200895ca775a2904973c7540e096f5c72eecf85d'}, {'path': 'tests/ajes-source-count.test.ts', 'beforeMode': '100644', 'beforeSha256': 'eb3edd867e15ffcfa793ec1a338c22e6e7b043dbf0f9e1ef82947662d68c855f', 'afterMode': '100644', 'afterSha256': '26a561f321f6fa9c6ca462acf4c01b92254f0a6a9298747632f6ada86765d342'}, {'path': 'tests/browser/japan-chassis-reliability.mjs', 'beforeMode': '100644', 'beforeSha256': 'aaa6cbaa53e3b6606c14708ceeb73e5df60ee6ce9f80f18e41592d98dd1627c7', 'afterMode': '100644', 'afterSha256': '44559531a69febb8cf29ad721ad5855d04cfaf012641c6532adde752953c4833'}, {'path': 'tests/browser/japan-shared-links-fixture.tsx', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '243c4f390d1b1b560639c119b00e251489ffcd83dab57723ead4b45d2e52c8a9'}, {'path': 'tests/browser/japan-shared-links.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '6c387180b18c39521ae0f9e319ebbc714eac628a843f1801cb86d3d825278bb4'}, {'path': 'tests/catalog-japan-filter-rail.test.ts', 'beforeMode': '100644', 'beforeSha256': 'a5e29c255b11ce9bb4330c9906342d6f5dd9db40d557dd025307dcf2f49929a1', 'afterMode': '100644', 'afterSha256': 'b495ff02788e31a121cbdeaf128d680c7eaf1ec0611f08c9e9fa9ea0c5af37b3'}, {'path': 'tests/catalog-japan-redirect.test.ts', 'beforeMode': '100644', 'beforeSha256': 'fed50d0c76f4094094e9d8adb702d846ab315bf4a220522bdc9326d187163f00', 'afterMode': '100644', 'afterSha256': '6cd8d3b7015d44b9ba4943330ec25092a3f044b8e25bb09f9a905103eace12a8'}, {'path': 'tests/japan-model-directory-metadata.test.ts', 'beforeMode': '100644', 'beforeSha256': '33391ad07130b44a39317c1cc9adc206c1f4c5a4af402083beb4c53224301221', 'afterMode': '100644', 'afterSha256': '36ca0ba9cb96a3f8373658ea6e52b07da3671a0101e5b771dad0a4ddb4f8b81a'}, {'path': 'tests/japan-multi-chassis.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': 'd65483537adfc8b5d1c87f5eaf6130b8538c22037f9db3ee67212c830fa6d421'}, {'path': 'tests/japan-recommendations.test.ts', 'beforeMode': '100644', 'beforeSha256': 'ce41955934466d2b71f9b4fe5772fe9058137e1428b384ea11cc770f69f9c27d', 'afterMode': '100644', 'afterSha256': '9f14252dda8b2eb79eca0250c221222af920a2d3cb0820161c74e2ee782ce48a'}, {'path': 'tests/japan-shared-links-routing.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '060d3ed6ef077d38d8bcc00a34bde45bc98150e5dd8770ee51cac9ba6f9f109e'}, {'path': 'tests/japan-shared-query.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '1fc550fc41a71c1d8f7e57023e7b3c47e55035089049f30708d869b591ef8753'}]
JAPAN_SHARED_LINKS_CODE_FILES = {row['path'] for row in JAPAN_SHARED_LINKS_REVIEWED_FILES}
JAPAN_SHARED_LINKS_REQUIRED_FILES = set(['apps/web/app/(public)/api/catalog/search/route.ts', 'apps/web/app/catalog-filter-compact.css', 'apps/web/components/catalog/AjesCatalog.tsx', 'apps/web/components/catalog/CatalogChassisSelect.tsx', 'apps/web/components/catalog/CatalogFilters.tsx', 'apps/web/lib/catalog/ajes-catalog.ts', 'apps/web/lib/catalog/ajes-census.ts', 'apps/web/lib/catalog/ajes-query.ts', 'apps/web/lib/catalog/ajes-result-filter.ts', 'apps/web/lib/catalog/ajes-saved-search.ts', 'apps/web/lib/catalog/auction-grade-filter.ts', 'apps/web/lib/catalog/catalog-filter-query.ts', 'apps/web/lib/catalog/catalog-routes.ts', 'apps/web/lib/dealers/selection-share.ts', 'tests/ajes-admitted-pricing.test.ts', 'tests/ajes-catalog-count-continuation.test.ts', 'tests/ajes-catalog-failure-diagnostic.test.ts', 'tests/ajes-catalog-progressive.test.ts', 'tests/ajes-model-cursor-continuity.test.ts', 'tests/ajes-model-recovery.test.ts', 'tests/ajes-pricing-read-recovery.test.ts', 'tests/ajes-query-stability.test.ts', 'tests/ajes-source-count.test.ts', 'tests/browser/japan-chassis-reliability.mjs', 'tests/browser/japan-shared-links-fixture.tsx', 'tests/browser/japan-shared-links.mjs', 'tests/catalog-japan-filter-rail.test.ts', 'tests/catalog-japan-redirect.test.ts', 'tests/japan-model-directory-metadata.test.ts', 'tests/japan-multi-chassis.test.ts', 'tests/japan-recommendations.test.ts', 'tests/japan-shared-links-routing.test.ts', 'tests/japan-shared-query.test.ts'])
JAPAN_SHARED_LINKS_PRICING_ORIGINALS = GEORGIA_UI_PRICING_ORIGINALS
JAPAN_SHARED_LINKS_RETAINED_PRICING_DIFF = '0f90460c5e971250c8fdccc11bb90620a64483a635aa9f3f0eefcab049568fe4'
JAPAN_SHARED_LINKS_FIXTURE_FLAGS = ('legacyUrl','canonicalUrl','filterRoundTrip','grades','city','selectionTarget','multiValueFilters','filterTextContrast','multiChassis')
JAPAN_SHARED_LINKS_SCREENSHOTS = ['legacy-restored-390.png','canonical-recipient-390.png','legacy-restored-1280.png','canonical-recipient-1280.png','filters-light-390.png','filters-dark-390.png','filters-light-1280.png','filters-dark-1280.png']
JAPAN_SHARED_LINKS_LEGACY_URL = 'https://avtocena.com/cars/japan/Honda/STEP%20WAGON?chassis=RP7&auctionGrade=3.5%257C4%257C5%257C4.5&mileageTo=60000&engineTo=1500&sort=totalRub&city=%D0%92%D0%BB%D0%B0%D0%B4%D0%B8%D0%B2%D0%BE%D1%81%D1%82%D0%BE%D0%BA'
JAPAN_SHARED_LINKS_CANONICAL_URL = JAPAN_SHARED_LINKS_LEGACY_URL.replace('3.5%257C4%257C5%257C4.5','3.5%7C4%7C5%7C4.5')
JAPAN_SHARED_LINKS_MULTI_CHASSIS = ['RP6','RP7']
JAPAN_SHARED_LINKS_MULTI_LEGACY_URL = JAPAN_SHARED_LINKS_LEGACY_URL.replace('chassis=RP7','chassis=RP6%257CRP7')
JAPAN_SHARED_LINKS_MULTI_CANONICAL_URL = JAPAN_SHARED_LINKS_CANONICAL_URL.replace('chassis=RP7','chassis=RP6%7CRP7')
JAPAN_SHARED_LINKS_MULTI_CASE_FLAGS = ('dropdownStayedOpen','searchPreserved','individuallyRemoved','clearRestoresAny',
    'manualEntryPreserved','unfinishedManualEditNotSubmitted','sourceCaseNormalized','chipRemovesOnlyOne','anonymousRecipient','sharedSelection','scopePreserved','passed')


def japan_shared_links_binding_ready():
    proof,rows=JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF,JAPAN_SHARED_LINKS_REVIEWED_FILES
    if not (isinstance(JAPAN_SHARED_LINKS_RETAINED_IMAGE,str) and re.fullmatch(r'sha256:[a-f0-9]{64}',JAPAN_SHARED_LINKS_RETAINED_IMAGE)
            and isinstance(proof,dict) and set(proof) == {'version','kind','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','manifestSha256','files'}
            and proof.get('version') == 1 and proof.get('kind') == 'japan-shared-links-source-v1'
            and proof.get('retainedRuntime') == JAPAN_SHARED_LINKS_RETAINED and type(proof.get('files')) is int and proof['files'] > 0 and len(rows) == proof['files']
            and all(isinstance(proof.get(key),str) and re.fullmatch(r'[a-f0-9]{40}',proof[key]) for key in ('runtimeSha','runtimeTree'))
            and proof['runtimeSha'] != proof['retainedRuntime']
            and re.fullmatch(r'[a-f0-9]{64}',proof.get('runtimeDiffSha256',''))
            and JAPAN_SHARED_LINKS_CODE_FILES and JAPAN_SHARED_LINKS_CODE_FILES == JAPAN_SHARED_LINKS_REQUIRED_FILES
            and len(JAPAN_SHARED_LINKS_CODE_FILES) == len(rows)):
        return False
    for row in rows:
        if not (isinstance(row,dict) and set(row) == {'path','beforeMode','afterMode','beforeSha256','afterSha256'}
                and isinstance(row.get('path'),str) and row['path'] and not row['path'].startswith('/')
                and not re.search(r'[\x00-\x1f\x7f\\]',row['path']) and all(part not in ('','.','..') for part in row['path'].split('/'))
                and row['beforeSha256'] != row['afterSha256']
                and row['afterMode'] == '100644' and re.fullmatch(r'[a-f0-9]{64}',row.get('afterSha256',''))
                and (row['beforeMode'] is None and row['beforeSha256'] is None or row['beforeMode'] == '100644'
                     and isinstance(row['beforeSha256'],str) and re.fullmatch(r'[a-f0-9]{64}',row['beforeSha256']))):
            return False
    return [row['path'] for row in rows] == sorted(JAPAN_SHARED_LINKS_CODE_FILES) and sha(json.dumps(rows,separators=(',',':')).encode()) == proof['manifestSha256']

def japan_shared_links_identity(plan):
    return japan_shared_links_binding_ready() and isinstance(plan,dict) and plan.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE \
        and all(plan.get(key) == JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF[key] for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime')) \
        and plan.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY and 'countAcceptance' not in plan

def japan_shared_links_plan(plan):
    return japan_shared_links_identity(plan) and isinstance(plan.get('runtimeFiles'),list) \
        and len(plan['runtimeFiles']) == len(JAPAN_SHARED_LINKS_CODE_FILES) \
        and all(isinstance(name,str) for name in plan['runtimeFiles']) and set(plan['runtimeFiles']) == JAPAN_SHARED_LINKS_CODE_FILES

def japan_shared_links_pricing_passed(proof,plan):
    p=proof.get('georgiaLocalPricingProjection') if isinstance(proof,dict) else None
    if japan_shared_links_identity(plan):
        return isinstance(p,dict) and p.get('version') == 1 and p.get('kind') == 'japan-shared-links-pricing-projection-v1' \
            and p.get('runtimeSha') == plan.get('runtimeSha') and p.get('retainedRuntime') == JAPAN_SHARED_LINKS_RETAINED \
            and p.get('reviewedManifestSha256') == JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF['manifestSha256'] \
            and p.get('originalPricingFiles') == JAPAN_SHARED_LINKS_PRICING_ORIGINALS \
            and all(p.get(key) is True for key in ('acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged',
                'koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved')) \
            and proof.get('protectedPricingPathsUnchanged') is False and proof.get('otherProtectedPricingPathsUnchanged') is True \
            and proof.get('runtimeSha') == plan.get('runtimeSha') and proof.get('runtimeTree') == plan.get('runtimeTree') \
            and proof.get('pricingRuntimeSha') == '64c6338e0db23c8999096bceefbf113c0136fe15' \
            and proof.get('pricingRuntimeTree') == 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3' \
            and proof.get('retainedPricingToServingDiffSha256') == JAPAN_SHARED_LINKS_RETAINED_PRICING_DIFF \
            and 'sharedPricingExportOnly' not in proof
    return False

def japan_shared_links_receipt(receipt):
    return japan_shared_links_binding_ready() and isinstance(receipt,dict) and receipt.get('release') == JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF['runtimeSha'] \
        and receipt.get('transition') == 'code-update' and receipt.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE \
        and receipt.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY and 'countAcceptance' not in receipt \
        and receipt.get('retainedRuntimeSha') == JAPAN_SHARED_LINKS_RETAINED and receipt.get('retainedImageId') == JAPAN_SHARED_LINKS_RETAINED_IMAGE


def japan_shared_links_georgia_runtime_passed(value,plan):
    fields={'version','kind','runtimeSha','runtimeTree','reviewedManifestSha256','reportSha256','tests','passed',
        'failures','cancelled','skipped','todo','testNames','budgetAliasPageApiCountsPassed','filterQueryMatrixPassed'}
    return japan_shared_links_plan(plan) and isinstance(value,dict) and set(value) == fields \
        and type(value.get('version')) is int and value['version'] == 1 and value.get('kind') == 'japan-shared-links-georgia-runtime-tests-v1' \
        and value.get('runtimeSha') == plan.get('runtimeSha') and value.get('runtimeTree') == plan.get('runtimeTree') \
        and value.get('reviewedManifestSha256') == JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF['manifestSha256'] \
        and isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) \
        and type(value.get('tests')) is int and value['tests'] == len(GEORGIA_FILTER_RUNTIME_TEST_NAMES) and value.get('passed') is True \
        and all(type(value.get(key)) is int and value[key] == 0 for key in ('failures','cancelled','skipped','todo')) \
        and value.get('testNames') == GEORGIA_FILTER_RUNTIME_TEST_NAMES \
        and value.get('budgetAliasPageApiCountsPassed') is True and value.get('filterQueryMatrixPassed') is True


def japan_shared_links_multi_chassis_fixture_passed(value):
    return isinstance(value,dict) and type(value.get('version')) is int and value['version'] == 1 \
        and value.get('kind') == 'japan-multi-chassis-fixtures-v1' and type(value.get('cases')) is int and value['cases'] == 4 \
        and value.get('selectedCodes') == JAPAN_SHARED_LINKS_MULTI_CHASSIS and value.get('canonicalValue') == 'RP6|RP7' \
        and value.get('displayValue') == 'RP6, RP7' and all(value.get(key) is True for key in JAPAN_SHARED_LINKS_MULTI_CASE_FLAGS) \
        and type(value.get('labelMeasurements')) is int and value['labelMeasurements'] == 8 \
        and type(value.get('minimumLabelContrast')) in (int,float) and math.isfinite(value['minimumLabelContrast']) \
        and 4.5 <= value['minimumLabelContrast'] <= 21


def japan_shared_links_fixture_passed(value,plan):
    return japan_shared_links_family_plan(plan) and isinstance(value,dict) and value.get('version') == 1 \
        and value.get('kind') == 'japan-shared-links-fixtures-v1' and value.get('mode') == 'controlled-runtime-fixture' \
        and value.get('runtimeSha') == plan.get('runtimeSha') and value.get('runtimeTree') == plan.get('runtimeTree') \
        and value.get('reviewedManifestSha256') == japan_shared_links_family_source(plan)['manifestSha256'] \
        and value.get('runtimeDirty') is False and value.get('passed') is True \
        and isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) \
        and type(value.get('cases')) is int and value['cases'] == 10 and type(value.get('externalRequests')) is int and value['externalRequests'] == 0 \
        and value.get('viewports') == [390,1280] and value.get('themes') == ['light','dark'] \
        and isinstance(value.get('checks'),dict) and all(value['checks'].get(key) is True for key in JAPAN_SHARED_LINKS_FIXTURE_FLAGS) \
        and japan_shared_links_multi_chassis_fixture_passed(value.get('multiChassisProof')) \
        and isinstance(value.get('screenshots'),list) and len(value['screenshots']) == len(JAPAN_SHARED_LINKS_SCREENSHOTS) \
        and all(isinstance(row,dict) and row.get('name') == JAPAN_SHARED_LINKS_SCREENSHOTS[index] \
            and isinstance(row.get('sha256'),str) and re.fullmatch(r'[a-f0-9]{64}',row['sha256']) \
            and type(row.get('bytes')) is int and row['bytes'] > 24 for index,row in enumerate(value['screenshots']))


def japan_shared_links_multi_chassis_live_passed(value):
    return isinstance(value,dict) and value.get('chassisCodes') == JAPAN_SHARED_LINKS_MULTI_CHASSIS \
        and value.get('legacyUrl') == JAPAN_SHARED_LINKS_MULTI_LEGACY_URL and value.get('canonicalUrl') == JAPAN_SHARED_LINKS_MULTI_CANONICAL_URL \
        and all(value.get(key) is True for key in ('legacyApiPassed','canonicalApiPassed','equalResultsPassed','countSemanticsPassed',
            'cardsPassed','filterStatePassed','cityPassed','paginationQueryPassed')) \
        and type(value.get('firstPageRows')) is int and 0 < value['firstPageRows'] <= 24 \
        and isinstance(value.get('firstPageIdsSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['firstPageIdsSha256']) \
        and value.get('sourceState') in ('complete','source_incomplete') \
        and (value.get('countCase') == 'unknown_preserved' and value.get('total') is None and value.get('sourceState') == 'source_incomplete' \
             or value.get('countCase') == 'same_numeric_total' and type(value.get('total')) is int and value['total'] >= value['firstPageRows']) \
        and isinstance(value.get('browserObservations'),list) and len(value['browserObservations']) == 2 \
        and all(isinstance(row,dict) and type(row.get('width')) is int and row['width'] == [390,1280][index] \
            and type(row.get('rows')) is int and row['rows'] == value['firstPageRows'] and row.get('idsSha256') == value['firstPageIdsSha256'] \
            and row.get('displayValue') == 'RP6, RP7' \
            and row.get('countStatus') in ('exact','stale','bounded','source','partial','pending') \
            for index,row in enumerate(value['browserObservations']))


def japan_shared_links_live_passed(report,plan,oracle_sha):
    try:
        digest=lambda value:isinstance(value,str) and re.fullmatch(r'[a-f0-9]{64}',value)
        checked=report.get('checkedAt');valid_time=isinstance(checked,str) and datetime.datetime.fromisoformat(checked.replace('Z','+00:00')).tzinfo is not None
        pagination=(report.get('paginationCase') == 'next_page' and report.get('nextPagePassed') is True
            and type(report.get('secondPageRows')) is int and 0 < report['secondPageRows'] <= 24 and digest(report.get('secondPageIdsSha256'))) or (
            report.get('paginationCase') == 'complete_single_page' and report.get('sourceState') == 'complete'
            and report.get('nextPagePassed') is None and report.get('secondPageRows') == 0) or (
            report.get('paginationCase') == 'source_incomplete' and report.get('sourceState') == 'source_incomplete'
            and report.get('nextPagePassed') is None and report.get('secondPageRows') is None)
        return japan_shared_links_family_identity(plan) and isinstance(report,dict) and report.get('version') == 1 \
            and report.get('kind') == 'japan-shared-links-live-v1' and report.get('passed') is True \
            and report.get('release') == plan['runtimeSha'] and report.get('nonce') == plan['nonce'] \
            and report.get('generationManifestSha256') == plan['generationManifestSha256'] and report.get('oracleSha256') == oracle_sha and digest(oracle_sha) \
            and report.get('legacyUrl') == JAPAN_SHARED_LINKS_LEGACY_URL and report.get('canonicalUrl') == JAPAN_SHARED_LINKS_CANONICAL_URL \
            and report.get('city') == 'Владивосток' and report.get('grades') == ['3.5','4','4.5','5'] and report.get('viewports') == [390,1280] \
            and all(report.get(key) is True for key in ('legacyApiPassed','canonicalApiPassed','equalResultsPassed','countSemanticsPassed',
                'cardsPassed','filterStatePassed','cityPassed','paginationQueryPassed','backNavigationPassed','lightThemePassed','readOnlyBrowserFence','multiChassisPassed')) \
            and japan_shared_links_multi_chassis_live_passed(report.get('multiChassis')) \
            and type(report.get('firstPageRows')) is int and 0 < report['firstPageRows'] <= 24 and digest(report.get('firstPageIdsSha256')) \
            and report.get('sourceState') in ('complete','source_incomplete') and pagination and valid_time \
            and all(type(report.get(key)) is int and report[key] == 0 for key in ('productionMutations','directSupplierApiRequests','unexpectedRequests')) \
            and type(report.get('apiRequests')) is int and 10 <= report['apiRequests'] <= 40 \
            and type(report.get('siteRequests')) is int and report['apiRequests'] <= report['siteRequests'] <= 320 \
            and type(report.get('elapsedMs')) in (int,float) and math.isfinite(report['elapsedMs']) and 0 <= report['elapsedMs'] <= 180000
    except (ReleaseError,KeyError,TypeError,ValueError,AttributeError):
        return False



# Exact successor of J1. Unbound preparation identity never authorizes admission.
GEORGIA_RECOMMENDATIONS_RETAINED = 'eaf038b01410a29b6f209473ce8eec7b06fd3130'
GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE = 'sha256:f46f9894861ebc10842cd8713612782c0facbec0782120f39d098841c1ce5c60'
GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'georgia-recommendations-source-v1', 'retainedRuntime': 'eaf038b01410a29b6f209473ce8eec7b06fd3130', 'runtimeSha': 'f0dfda7c45d5e42ee3d3656a00c7f45272753b93', 'runtimeTree': '736ed4f93b5c83ab9b0fb52d5ff7008bef7b8cd3', 'runtimeDiffSha256': 'ddf094bdc567ad99d3230a1ba09622f74ff0928db4c36279c13d955e3e2a151b', 'manifestSha256': 'b47381fa6c5705caa4dad32433eb3b907c0809c5233061347bcca458a7abbd95', 'files': 9}
GEORGIA_RECOMMENDATIONS_REVIEWED_FILES = [{'path': 'apps/web/app/api/catalog/recommendations/handler.ts', 'beforeMode': '100644', 'beforeSha256': '144173ba0af960dfdc05a998abf17cc735cc0014249eeaa9919e74c1d2a2fe14', 'afterMode': '100644', 'afterSha256': '444ac804d7063cabd56ae032ebf397b9fb26ba77ed9082c4ed35a77fa1cb9095'}, {'path': 'apps/web/components/catalog/CatalogCard.tsx', 'beforeMode': '100644', 'beforeSha256': '069afd55a2a8e0eaddfe759bc88b329545dbb81eb74f3c7c37a45259d7be5c20', 'afterMode': '100644', 'afterSha256': '34564fd793a6e27361fb74202fd980053bdcb4cd4344b5a14c1e1179d8a3c734'}, {'path': 'apps/web/components/catalog/CatalogPrice.tsx', 'beforeMode': '100644', 'beforeSha256': '8e456f9747b96ed2be5f20452958aa3c0f79f51fc0a598d4f2b6079fa6ffbeec', 'afterMode': '100644', 'afterSha256': '9d3f2798f4d277b86876c4abd9bb3320dcbc1bcd36b88c7277ceab21b2d072a9'}, {'path': 'apps/web/components/catalog/DeferredOfferRecommendations.tsx', 'beforeMode': '100644', 'beforeSha256': 'd2d19b6f963b4748edce486af9bd4369b845dd0ef0f8a47d380136f9bba2ef01', 'afterMode': '100644', 'afterSha256': '1192cfe0934e52d89db7009abfcff6860859e32ff4dffd8984bbd398062b5dab'}, {'path': 'apps/web/components/catalog/RelatedOffersView.tsx', 'beforeMode': '100644', 'beforeSha256': 'd158dc990511cfc9e98a9d628cf76f6075261b95f50739871770520b5552ec1a', 'afterMode': '100644', 'afterSha256': 'c840d12ec2a0fa9b53a95ec40885a349ff0ef698d86c50bba2dc23fab412f8a4'}, {'path': 'apps/web/lib/catalog/georgia-saved-recommendations.ts', 'beforeMode': '100644', 'beforeSha256': '69e049cc6cfb0c05af62ff1de4708ff306a869e067ed38d4c21d003c5ced9019', 'afterMode': '100644', 'afterSha256': '70171b8f84dd8cb1ca2bccea8e5358805c11186fd1b364e919fd989159c4a37d'}, {'path': 'tests/browser/georgia-related-offers-fixture.tsx', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '65da75c1a33f10edbc0057b47716a2347646f51e0291d828a40a2fc6d24d5f97'}, {'path': 'tests/browser/georgia-related-offers.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '6a183754d0c6f228a85c174dbf19038bb6c352d51208295691ed2845de14880e'}, {'path': 'tests/georgia-recommendations.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '4830ea999b9cf2ff391ee3bb3962f98068f5f73f3cc6bb24b85b5b82ab2bf104'}]
GEORGIA_RECOMMENDATIONS_CODE_FILES = {row['path'] for row in GEORGIA_RECOMMENDATIONS_REVIEWED_FILES}
GEORGIA_RECOMMENDATIONS_REQUIRED_FILES = {'tests/browser/georgia-related-offers-fixture.tsx', 'apps/web/components/catalog/RelatedOffersView.tsx', 'tests/browser/georgia-related-offers.mjs', 'apps/web/lib/catalog/georgia-saved-recommendations.ts', 'tests/georgia-recommendations.test.ts', 'apps/web/components/catalog/DeferredOfferRecommendations.tsx', 'apps/web/app/api/catalog/recommendations/handler.ts', 'apps/web/components/catalog/CatalogPrice.tsx', 'apps/web/components/catalog/CatalogCard.tsx'}
GEORGIA_RECOMMENDATIONS_PRICING_ORIGINALS = GEORGIA_UI_PRICING_ORIGINALS
GEORGIA_RECOMMENDATIONS_RETAINED_PRICING_DIFF = '619a219f6c7fe8cb800df22dd7e5dcf77f0fa66605fdd1b74115de07360a8371'

def georgia_recommendations_binding_ready():
    proof,rows=GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,GEORGIA_RECOMMENDATIONS_REVIEWED_FILES
    if not (isinstance(GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE,str) and re.fullmatch(r'sha256:[a-f0-9]{64}',GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE)
            and isinstance(proof,dict) and set(proof) == {'version','kind','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','manifestSha256','files'}
            and proof.get('version') == 1 and proof.get('kind') == 'georgia-recommendations-source-v1'
            and proof.get('retainedRuntime') == GEORGIA_RECOMMENDATIONS_RETAINED and type(proof.get('files')) is int and proof['files'] > 0 and len(rows) == proof['files']
            and all(isinstance(proof.get(key),str) and re.fullmatch(r'[a-f0-9]{40}',proof[key]) for key in ('runtimeSha','runtimeTree'))
            and proof['runtimeSha'] != proof['retainedRuntime']
            and re.fullmatch(r'[a-f0-9]{64}',proof.get('runtimeDiffSha256',''))
            and GEORGIA_RECOMMENDATIONS_CODE_FILES and GEORGIA_RECOMMENDATIONS_CODE_FILES == GEORGIA_RECOMMENDATIONS_REQUIRED_FILES
            and len(GEORGIA_RECOMMENDATIONS_CODE_FILES) == len(rows)):
        return False
    for row in rows:
        if not (isinstance(row,dict) and set(row) == {'path','beforeMode','afterMode','beforeSha256','afterSha256'}
                and isinstance(row.get('path'),str) and row['path'] and not row['path'].startswith('/')
                and not re.search(r'[\x00-\x1f\x7f\\]',row['path']) and all(part not in ('','.','..') for part in row['path'].split('/'))
                and row['beforeSha256'] != row['afterSha256']
                and row['afterMode'] == '100644' and re.fullmatch(r'[a-f0-9]{64}',row.get('afterSha256',''))
                and (row['beforeMode'] is None and row['beforeSha256'] is None or row['beforeMode'] == '100644'
                     and isinstance(row['beforeSha256'],str) and re.fullmatch(r'[a-f0-9]{64}',row['beforeSha256']))):
            return False
    return [row['path'] for row in rows] == sorted(GEORGIA_RECOMMENDATIONS_CODE_FILES) and sha(json.dumps(rows,separators=(',',':')).encode()) == proof['manifestSha256']

def georgia_recommendations_identity(plan):
    return georgia_recommendations_binding_ready() and isinstance(plan,dict) and plan.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE \
        and all(plan.get(key) == GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF[key] for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime')) \
        and plan.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY and 'countAcceptance' not in plan

def georgia_recommendations_plan(plan):
    return georgia_recommendations_identity(plan) and isinstance(plan.get('runtimeFiles'),list) \
        and len(plan['runtimeFiles']) == len(GEORGIA_RECOMMENDATIONS_CODE_FILES) \
        and all(isinstance(name,str) for name in plan['runtimeFiles']) and set(plan['runtimeFiles']) == GEORGIA_RECOMMENDATIONS_CODE_FILES

def georgia_recommendations_pricing_passed(proof,plan):
    p=proof.get('georgiaLocalPricingProjection') if isinstance(proof,dict) else None
    if georgia_recommendations_identity(plan):
        return isinstance(p,dict) and p.get('version') == 1 and p.get('kind') == 'georgia-recommendations-pricing-projection-v1' \
            and p.get('runtimeSha') == plan.get('runtimeSha') and p.get('retainedRuntime') == GEORGIA_RECOMMENDATIONS_RETAINED \
            and p.get('reviewedManifestSha256') == GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF['manifestSha256'] \
            and p.get('originalPricingFiles') == GEORGIA_RECOMMENDATIONS_PRICING_ORIGINALS \
            and all(p.get(key) is True for key in ('acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged',
                'koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved')) \
            and proof.get('protectedPricingPathsUnchanged') is False and proof.get('otherProtectedPricingPathsUnchanged') is True \
            and proof.get('runtimeSha') == plan.get('runtimeSha') and proof.get('runtimeTree') == plan.get('runtimeTree') \
            and proof.get('pricingRuntimeSha') == '64c6338e0db23c8999096bceefbf113c0136fe15' \
            and proof.get('pricingRuntimeTree') == 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3' \
            and proof.get('retainedPricingToServingDiffSha256') == GEORGIA_RECOMMENDATIONS_RETAINED_PRICING_DIFF \
            and 'sharedPricingExportOnly' not in proof
    return False

def georgia_recommendations_receipt(receipt):
    return georgia_recommendations_binding_ready() and isinstance(receipt,dict) and receipt.get('release') == GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF['runtimeSha'] \
        and receipt.get('transition') == 'code-update' and receipt.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE \
        and receipt.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY and 'countAcceptance' not in receipt \
        and receipt.get('retainedRuntimeSha') == GEORGIA_RECOMMENDATIONS_RETAINED and receipt.get('retainedImageId') == GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE

def georgia_recommendations_georgia_runtime_passed(value,plan):
    fields={'version','kind','runtimeSha','runtimeTree','reviewedManifestSha256','reportSha256','tests','passed',
        'failures','cancelled','skipped','todo','testNames','budgetAliasPageApiCountsPassed','filterQueryMatrixPassed'}
    return georgia_recommendations_plan(plan) and isinstance(value,dict) and set(value) == fields \
        and type(value.get('version')) is int and value['version'] == 1 and value.get('kind') == 'georgia-recommendations-georgia-runtime-tests-v1' \
        and value.get('runtimeSha') == plan.get('runtimeSha') and value.get('runtimeTree') == plan.get('runtimeTree') \
        and value.get('reviewedManifestSha256') == GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF['manifestSha256'] \
        and isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) \
        and type(value.get('tests')) is int and value['tests'] == len(GEORGIA_FILTER_RUNTIME_TEST_NAMES) and value.get('passed') is True \
        and all(type(value.get(key)) is int and value[key] == 0 for key in ('failures','cancelled','skipped','todo')) \
        and value.get('testNames') == GEORGIA_FILTER_RUNTIME_TEST_NAMES \
        and value.get('budgetAliasPageApiCountsPassed') is True and value.get('filterQueryMatrixPassed') is True

def georgia_recommendations_japan_fixture_passed(value,plan):
    return georgia_recommendations_plan(plan) and isinstance(value,dict) and value.get('version') == 1 \
        and value.get('kind') == 'georgia-recommendations-japan-fixtures-v1' and value.get('mode') == 'controlled-runtime-fixture' \
        and value.get('runtimeSha') == plan.get('runtimeSha') and value.get('runtimeTree') == plan.get('runtimeTree') \
        and value.get('reviewedManifestSha256') == GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF['manifestSha256'] \
        and value.get('runtimeDirty') is False and value.get('passed') is True \
        and isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) \
        and type(value.get('cases')) is int and value['cases'] == 10 and type(value.get('externalRequests')) is int and value['externalRequests'] == 0 \
        and value.get('viewports') == [390,1280] and value.get('themes') == ['light','dark'] \
        and isinstance(value.get('checks'),dict) and all(value['checks'].get(key) is True for key in JAPAN_SHARED_LINKS_FIXTURE_FLAGS) \
        and japan_shared_links_multi_chassis_fixture_passed(value.get('multiChassisProof')) \
        and isinstance(value.get('screenshots'),list) and len(value['screenshots']) == len(JAPAN_SHARED_LINKS_SCREENSHOTS) \
        and all(isinstance(row,dict) and row.get('name') == JAPAN_SHARED_LINKS_SCREENSHOTS[index] \
            and isinstance(row.get('sha256'),str) and re.fullmatch(r'[a-f0-9]{64}',row['sha256']) \
            and type(row.get('bytes')) is int and row['bytes'] > 24 for index,row in enumerate(value['screenshots']))

GEORGIA_RECOMMENDATIONS_FIXTURE_FLAGS = ('requestContextPassed','sameModelPassed','sameMarketPassed','crossMarketPassed','neighborIsolationPassed',
    'cardIdentityPassed','savedPricesPassed','mileagePassed','cityPassed','generationLinksPassed','currentExcludedPassed',
    'duplicatesExcludedPassed','navigationPassed','backNavigationPassed','noUnexpectedRequestsPassed','ssrBuildPassed')
GEORGIA_RECOMMENDATIONS_SCREENSHOTS = ['390-full.png','390-neighbor-failed.png','1440-full.png','1440-neighbor-failed.png']
GEORGIA_RECOMMENDATIONS_LIVE_FLAGS = ('apiPassed','sameMarketPassed','cityPassed','pricePassed','publicDtoPassed','identityPassed',
    'navigationPassed','backNavigationPassed','generationPinnedPassed','readOnlyFencePassed','healthBeforePassed','healthAfterPassed')


def georgia_recommendations_fixture_passed(value,plan):
    cases=[(width,scenario) for width in (390,1440) for scenario in ('full','neighbor-failed')]
    return georgia_recommendations_family_plan(plan) and isinstance(value,dict) and type(value.get('version')) is int and value['version'] == 1 \
        and value.get('kind') == 'georgia-recommendations-fixtures-v1' and value.get('mode') == 'controlled-runtime-fixture' \
        and value.get('runtimeSha') == plan.get('runtimeSha') and value.get('runtimeTree') == plan.get('runtimeTree') \
        and value.get('reviewedManifestSha256') == georgia_recommendations_family_source(plan)['manifestSha256'] \
        and value.get('runtimeDirty') is False and value.get('passed') is True \
        and isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) \
        and value.get('viewports') == [390,1440] and isinstance(value.get('cases'),list) and len(value['cases']) == len(cases) \
        and all(isinstance(row,dict) and type(row.get('width')) is int and (row['width'],row.get('scenario')) == cases[index] \
            and row.get('passed') is True for index,row in enumerate(value['cases'])) \
        and all(type(value.get(key)) is int and value[key] == 0 for key in ('externalRequests','providerAndFxRequests')) \
        and all(value.get(key) is True for key in GEORGIA_RECOMMENDATIONS_FIXTURE_FLAGS) \
        and isinstance(value.get('screenshots'),list) and len(value['screenshots']) == 4 \
        and all(isinstance(row,dict) and row.get('name') == GEORGIA_RECOMMENDATIONS_SCREENSHOTS[index] \
            and isinstance(row.get('sha256'),str) and re.fullmatch(r'[a-f0-9]{64}',row['sha256']) \
            and type(row.get('bytes')) is int and row['bytes'] > 24 for index,row in enumerate(value['screenshots']))


def georgia_recommendations_observation_passed(value,width):
    identifier=lambda value:isinstance(value,str) and 0 < len(value) <= 256 and not re.search(r'[\x00-\x1f\x7f]',value)
    identifiers=lambda value:isinstance(value,list) and 0 < len(value) <= 4 and all(identifier(item) for item in value) and len(set(value)) == len(value)
    if not (isinstance(value,dict) and type(value.get('width')) is int and value['width'] == width and identifier(value.get('currentId'))
            and identifiers(value.get('sameModelIds')) and identifiers(value.get('marketIds'))
            and type(value.get('pageErrors')) is int and value['pageErrors'] == 0
            and type(value.get('browserResponses')) is int and 1 <= value['browserResponses'] <= 32
            and isinstance(value.get('crossMarketGroups'),list) and len(value['crossMarketGroups']) <= 5
            and all(isinstance(row,dict) and row.get('market') in ('china','japan','korea','uae','europe','green') and identifiers(row.get('itemsIds'))
                for row in value['crossMarketGroups'])
            and len({row['market'] for row in value['crossMarketGroups']}) == len(value['crossMarketGroups'])
            and type(value.get('savedCrossNavigationCandidates')) is int and 0 <= value['savedCrossNavigationCandidates'] <= 20
            and (value.get('crossMarketCase') == 'available_saved' and len(value['crossMarketGroups']) >= 1 and value['savedCrossNavigationCandidates'] >= 1 and value.get('crossCardNavigationPassed') is True
                or value.get('crossMarketCase') == 'no_available_saved_offer' and value['savedCrossNavigationCandidates'] == 0 and 'crossCardNavigationPassed' in value and value['crossCardNavigationPassed'] is None)
            and all(value.get(key) is True for key in ('ownCardNavigationPassed','backPassed','pricePassed','cityPassed','identityPassed'))):
        return False
    selected=value['sameModelIds']+value['marketIds']+[item for row in value['crossMarketGroups'] for item in row['itemsIds']]
    return value['currentId'] not in selected and len(set(selected)) == len(selected)


def georgia_recommendations_request_journal_passed(report):
    rows=report.get('allowedRequests')
    return isinstance(rows,list) and len(rows) == report.get('siteRequests') \
        and sum(row.get('api') is True for row in rows if isinstance(row,dict)) == report.get('apiRequests') \
        and all(isinstance(row,dict) and row.get('origin') == 'https://avtocena.com' and row.get('method') in ('GET','HEAD') \
            and isinstance(row.get('path'),str) and row['path'].startswith('/') and not re.search(r'[\x00-\x20\x7f?#\\]',row['path']) \
            and type(row.get('api')) is bool and row['api'] == (row['path'] == '/api' or row['path'].startswith('/api/')) \
            and (not row['api'] or row['path'] in ('/api/health','/api/catalog/georgia','/api/catalog/recommendations')) for row in rows)


def georgia_recommendations_live_passed(report,plan,oracle_sha):
    if not isinstance(report,dict) or not georgia_recommendations_family_identity(plan):
        return False
    try:
        digest=lambda value:isinstance(value,str) and re.fullmatch(r'[a-f0-9]{64}',value)
        checked=report.get('checkedAt');valid_time=isinstance(checked,str) and datetime.datetime.fromisoformat(checked.replace('Z','+00:00')).tzinfo is not None
        return type(report.get('version')) is int and report['version'] == 1 \
            and report.get('kind') == 'georgia-recommendations-live-v1' and report.get('passed') is True \
            and 'failure' not in report and 'failureDiagnostic' not in report \
            and report.get('release') == plan.get('runtimeSha') and report.get('nonce') == plan.get('nonce') \
            and isinstance(report.get('nonce'),str) and re.fullmatch(r'[a-f0-9]{32}',report['nonce']) \
            and digest(report.get('generationManifestSha256')) and report['generationManifestSha256'] == plan.get('generationManifestSha256') \
            and digest(report.get('oracleSha256')) and report['oracleSha256'] == oracle_sha \
            and checked_georgia_target(report.get('georgiaTarget')) == checked_georgia_target(plan.get('georgiaTarget')) \
            and report.get('city') == 'Владивосток' and report.get('viewports') == [390,1440] \
            and all(report.get(key) is True for key in GEORGIA_RECOMMENDATIONS_LIVE_FLAGS) \
            and report.get('timingObserved') is True and report.get('speedGateRequired') is False and 'speedPassed' in report and report['speedPassed'] is None \
            and all(type(report.get(key)) is int and report[key] == 0 for key in ('productionMutations','directSupplierApiRequests','unexpectedRequests')) \
            and type(report.get('apiRequests')) is int and 6 <= report['apiRequests'] <= 32 \
            and type(report.get('siteRequests')) is int and report['apiRequests'] <= report['siteRequests'] <= 256 \
            and georgia_recommendations_request_journal_passed(report) \
            and isinstance(report.get('screenshots'),list) and len(report['screenshots']) == 2 \
            and all(isinstance(row,dict) and row.get('name') == str([390,1440][index])+'-recommendations.png' \
                and type(row.get('width')) is int and row['width'] == [390,1440][index] and digest(row.get('sha256')) \
                and type(row.get('bytes')) is int and 24 < row['bytes'] <= 8*1024**2 for index,row in enumerate(report['screenshots'])) \
            and type(report.get('elapsedMs')) in (int,float) and math.isfinite(report['elapsedMs']) and 0 <= report['elapsedMs'] <= 240000 \
            and isinstance(report.get('observations'),list) and len(report['observations']) == 2 \
            and all(georgia_recommendations_observation_passed(row,[390,1440][index]) for index,row in enumerate(report['observations'])) \
            and report.get('crossMarketCase') == ['no_available_saved_offer','partially_available_saved','available_saved'][sum(row.get('crossMarketCase') == 'available_saved' for row in report['observations'])] \
            and 'otherMarketsPassed' in report and report['otherMarketsPassed'] is (True if report['crossMarketCase'] == 'available_saved' else None) and valid_time
    except (ValueError,TypeError,KeyError,ReleaseError):
        return False


def georgia_filter_binding_ready():
    proof,rows=GEORGIA_FILTER_EXACT_SOURCE_PROOF,GEORGIA_FILTER_REVIEWED_FILES
    if not (isinstance(proof,dict) and set(proof) == {'version','kind','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','manifestSha256','files'}
            and proof.get('version') == 1 and proof.get('kind') == 'catalog-georgia-filter-source-v1'
            and proof.get('retainedRuntime') == GEORGIA_FILTER_RETAINED and type(proof.get('files')) is int and proof['files'] > 0 and len(rows) == proof['files']
            and all(isinstance(proof.get(key),str) and re.fullmatch(r'[a-f0-9]{40}',proof[key]) for key in ('runtimeSha','runtimeTree'))
            and proof['runtimeSha'] != proof['retainedRuntime']
            and re.fullmatch(r'[a-f0-9]{64}',proof.get('runtimeDiffSha256',''))
            and GEORGIA_FILTER_CODE_FILES == GEORGIA_FILTER_REQUIRED_FILES):
        return False
    for row in rows:
        if not (set(row) == {'path','beforeMode','afterMode','beforeSha256','afterSha256'}
                and row['afterMode'] == '100644' and re.fullmatch(r'[a-f0-9]{64}',row.get('afterSha256',''))
                and (row['beforeMode'] is None and row['beforeSha256'] is None or row['beforeMode'] == '100644'
                     and isinstance(row['beforeSha256'],str) and re.fullmatch(r'[a-f0-9]{64}',row['beforeSha256']))):
            return False
    return [row['path'] for row in rows] == sorted(GEORGIA_FILTER_CODE_FILES) and sha(json.dumps(rows,separators=(',',':')).encode()) == proof['manifestSha256']

def georgia_filter_identity(plan):
    return georgia_filter_binding_ready() and isinstance(plan,dict) and plan.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE \
        and all(plan.get(key) == GEORGIA_FILTER_EXACT_SOURCE_PROOF[key] for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime')) \
        and plan.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY and 'countAcceptance' not in plan

def georgia_filter_plan(plan):
    return georgia_filter_identity(plan) and isinstance(plan.get('runtimeFiles'),list) \
        and len(plan['runtimeFiles']) == len(GEORGIA_FILTER_CODE_FILES) \
        and all(isinstance(name,str) for name in plan['runtimeFiles']) and set(plan['runtimeFiles']) == GEORGIA_FILTER_CODE_FILES

def georgia_filter_pricing_passed(proof,plan):
    p=proof.get('georgiaLocalPricingProjection') if isinstance(proof,dict) else None
    if georgia_filter_identity(plan):
        return isinstance(p,dict) and p.get('version') == 1 and p.get('kind') == 'georgia-filter-pricing-projection-v1' \
            and p.get('runtimeSha') == plan.get('runtimeSha') and p.get('retainedRuntime') == GEORGIA_FILTER_RETAINED \
            and p.get('reviewedManifestSha256') == GEORGIA_FILTER_EXACT_SOURCE_PROOF['manifestSha256'] \
            and p.get('originalPricingFiles') == GEORGIA_FILTER_PRICING_ORIGINALS \
            and all(p.get(key) is True for key in ('acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged',
                'koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved')) \
            and proof.get('protectedPricingPathsUnchanged') is False and proof.get('otherProtectedPricingPathsUnchanged') is True \
            and proof.get('runtimeSha') == plan.get('runtimeSha') and proof.get('runtimeTree') == plan.get('runtimeTree') \
            and proof.get('pricingRuntimeSha') == '64c6338e0db23c8999096bceefbf113c0136fe15' \
            and proof.get('pricingRuntimeTree') == 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3' \
            and proof.get('retainedPricingToServingDiffSha256') == GEORGIA_FILTER_RETAINED_PRICING_DIFF \
            and 'sharedPricingExportOnly' not in proof
    return False

def georgia_filter_runtime_passed(value,plan):
    fields={'version','kind','runtimeSha','runtimeTree','reviewedManifestSha256','reportSha256','tests','passed',
        'failures','cancelled','skipped','todo','testNames','budgetAliasPageApiCountsPassed','filterQueryMatrixPassed'}
    return georgia_filter_plan(plan) and isinstance(value,dict) and set(value) == fields \
        and type(value.get('version')) is int and value['version'] == 1 and value.get('kind') == 'georgia-filter-runtime-tests-v1' \
        and value.get('runtimeSha') == plan.get('runtimeSha') and value.get('runtimeTree') == plan.get('runtimeTree') \
        and value.get('reviewedManifestSha256') == GEORGIA_FILTER_EXACT_SOURCE_PROOF['manifestSha256'] \
        and isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) \
        and type(value.get('tests')) is int and value['tests'] == len(GEORGIA_FILTER_RUNTIME_TEST_NAMES) and value.get('passed') is True \
        and all(type(value.get(key)) is int and value[key] == 0 for key in ('failures','cancelled','skipped','todo')) \
        and value.get('testNames') == GEORGIA_FILTER_RUNTIME_TEST_NAMES \
        and value.get('budgetAliasPageApiCountsPassed') is True and value.get('filterQueryMatrixPassed') is True


def georgia_filter_fixture_passed(value,plan):
    return georgia_filter_plan(plan) and isinstance(value,dict) \
        and all(value.get(key) is True for key in GEORGIA_FILTER_FIXTURE_FLAGS) \
        and georgia_filter_runtime_passed(value.get('filterRuntimeProof'),plan)


def georgia_ui_binding_ready():
    proof,rows=GEORGIA_UI_EXACT_SOURCE_PROOF,GEORGIA_UI_REVIEWED_FILES
    if not (isinstance(proof,dict) and set(proof) == {'version','kind','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','manifestSha256','files'}
            and proof.get('version') == 1 and proof.get('kind') == 'catalog-georgia-ui-source-v1'
            and proof.get('retainedRuntime') == GEORGIA_UI_RETAINED and type(proof.get('files')) is int and proof['files'] > 0 and len(rows) == proof['files']
            and all(isinstance(proof.get(key),str) and re.fullmatch(r'[a-f0-9]{40}',proof[key]) for key in ('runtimeSha','runtimeTree'))
            and proof['runtimeSha'] != proof['retainedRuntime']
            and re.fullmatch(r'[a-f0-9]{64}',proof.get('runtimeDiffSha256',''))
            and GEORGIA_UI_CODE_FILES == GEORGIA_UI_REQUIRED_FILES):
        return False
    for row in rows:
        if not (set(row) == {'path','beforeMode','afterMode','beforeSha256','afterSha256'}
                and row['afterMode'] == '100644' and re.fullmatch(r'[a-f0-9]{64}',row.get('afterSha256',''))
                and (row['beforeMode'] is None and row['beforeSha256'] is None or row['beforeMode'] == '100644'
                     and isinstance(row['beforeSha256'],str) and re.fullmatch(r'[a-f0-9]{64}',row['beforeSha256']))):
            return False
    return [row['path'] for row in rows] == sorted(GEORGIA_UI_CODE_FILES) and sha(json.dumps(rows,separators=(',',':')).encode()) == proof['manifestSha256']


def georgia_ui_identity(plan):
    return georgia_ui_binding_ready() and isinstance(plan,dict) and plan.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE \
        and all(plan.get(key) == GEORGIA_UI_EXACT_SOURCE_PROOF[key] for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime')) \
        and plan.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY and 'countAcceptance' not in plan


def georgia_ui_plan(plan):
    return georgia_ui_identity(plan) and isinstance(plan.get('runtimeFiles'),list) \
        and len(plan['runtimeFiles']) == len(GEORGIA_UI_CODE_FILES) \
        and all(isinstance(name,str) for name in plan['runtimeFiles']) and set(plan['runtimeFiles']) == GEORGIA_UI_CODE_FILES


def georgia_presentation_binding_ready():
    proof,rows=GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF,GEORGIA_PRESENTATION_REVIEWED_FILES
    if not (isinstance(proof,dict) and set(proof) == {'version','kind','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','manifestSha256','files'}
            and proof.get('version') == 1 and proof.get('kind') == 'catalog-georgia-presentation-source-v1'
            and proof.get('retainedRuntime') == GEORGIA_PRESENTATION_RETAINED and proof.get('files') == 3 and len(rows) == 3
            and all(isinstance(proof.get(key),str) and re.fullmatch(r'[a-f0-9]{40}',proof[key]) for key in ('runtimeSha','runtimeTree'))
            and proof['runtimeSha'] != proof['retainedRuntime']
            and re.fullmatch(r'[a-f0-9]{64}',proof.get('runtimeDiffSha256',''))
            and GEORGIA_PRESENTATION_CODE_FILES == {'apps/web/components/catalog/PriceTrend.tsx',
                'apps/web/lib/catalog/prepared-price-comparison.ts','tests/georgia-price-trend-render.test.ts'}):
        return False
    for row in rows:
        if not (set(row) == {'path','beforeMode','afterMode','beforeSha256','afterSha256'}
                and row['afterMode'] == '100644' and re.fullmatch(r'[a-f0-9]{64}',row.get('afterSha256',''))
                and (row['beforeMode'] is None and row['beforeSha256'] is None or row['beforeMode'] == '100644'
                     and isinstance(row['beforeSha256'],str) and re.fullmatch(r'[a-f0-9]{64}',row['beforeSha256']))):
            return False
    return [row['path'] for row in rows] == sorted(GEORGIA_PRESENTATION_CODE_FILES) and sha(json.dumps(rows,separators=(',',':')).encode()) == proof['manifestSha256']


def georgia_presentation_identity(plan):
    return georgia_presentation_binding_ready() and isinstance(plan,dict) and plan.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE \
        and all(plan.get(key) == GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF[key] for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime')) \
        and plan.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY and 'countAcceptance' not in plan


def georgia_presentation_plan(plan):
    return georgia_presentation_identity(plan) and isinstance(plan.get('runtimeFiles'),list) \
        and len(plan['runtimeFiles']) == len(GEORGIA_PRESENTATION_CODE_FILES) \
        and all(isinstance(name,str) for name in plan['runtimeFiles']) and set(plan['runtimeFiles']) == GEORGIA_PRESENTATION_CODE_FILES


# Separate exact successor of accepted CODE123. Pending source pins fail closed.
JAPAN_DRIVE_RETAINED = "f0dfda7c45d5e42ee3d3656a00c7f45272753b93"
JAPAN_DRIVE_RETAINED_IMAGE = "sha256:59e4013924174bd91dc06fc2e47ff05391a894fab90ce6aecf58aa8e1d2f8624"
JAPAN_DRIVE_EXACT_SOURCE_PROOF = {"version":1,"kind":"japan-drive-source-v1","retainedRuntime":"f0dfda7c45d5e42ee3d3656a00c7f45272753b93","runtimeSha":"8f04ee098658b4c0930f3c47e69a23040a8af462","runtimeTree":"113d4413d87795460f98605664c27cbcfd0233ef","runtimeDiffSha256":"b1c69f13cffc4ae34283a06bd7492c82ac38a801402c0394a7e22ccbd29e3d9d","manifestSha256":"f1ffbb69699e404394b237a02198a87dee3384026174ab89d3d008c9445b8663","files":131}
JAPAN_DRIVE_REVIEWED_FILES = [{"path":".github/workflows/verify-japan-drive-native.yml","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"cd44410b0301f43c7800c5f50cf25ccb7fe9c67ef2dfaae68a61a126d04f2fe8"},{"path":"apps/web/app/(public)/api/catalog/search/route.ts","beforeMode":"100644","beforeSha256":"b43c14087dcc2b012ebeba3c08e5ab438d9bf308ab4578dc4048c095c31e6cde","afterMode":"100644","afterSha256":"2f0be2ff362ea0b2e3588a62329e089ab8004dc02b728b95d4f1dc356f14d323"},{"path":"apps/web/lib/catalog/ajes-admission.ts","beforeMode":"100644","beforeSha256":"924c972a32e6e68c91888646b9358a67c3e063189ee948ccdece6d00ae9823a9","afterMode":"100644","afterSha256":"8037d7ef2c98fdb2545c21ce35d2be7701f1264f696e3c17144cd95e3f2a1834"},{"path":"apps/web/lib/catalog/ajes-catalog.ts","beforeMode":"100644","beforeSha256":"bde3c06cc1e538aafc29a9a49baa2b15356c627196b29ca684b923e6f901588a","afterMode":"100644","afterSha256":"6ee8d524f26aecacf766a005c48e211f3e274d9daa1e74b1065d222b2bf555f5"},{"path":"apps/web/lib/catalog/ajes-count-unavailable.ts","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"873baffec102622aff9036ea0d6d6d658c93fd571208cb179f3ab6e65e0795f1"},{"path":"apps/web/lib/catalog/ajes-query.ts","beforeMode":"100644","beforeSha256":"91f70519d5a1ff04045b76c1b241ea0e020b395b2f241967a85c38c4a28452bb","afterMode":"100644","afterSha256":"7b723f5e4ab3fd64f76d8e60c93c12f779c2f86c353b0b9c1b943b774d0e5c27"},{"path":"apps/web/lib/catalog/ajes-saved-search.ts","beforeMode":"100644","beforeSha256":"a1eda7a7fdd5d826f0a6de9249096898c3d8c7fd93c8f6390db2303c32a711da","afterMode":"100644","afterSha256":"4c2cb75736f5daec7a43d2935633b7e83200aa600bcc005885450a3ef1cf878e"},{"path":"apps/web/lib/catalog/japan-drive.ts","beforeMode":"100644","beforeSha256":"a576c3613243f64517924d5f794b40a08a8db7413433f8ed1f5aeb9b8cc34cc1","afterMode":"100644","afterSha256":"0256704e133b4ee518b5839067fcc00eadd431f2584c90e4c8a3ba2f8ae57165"},{"path":"apps/web/lib/encyclopedia/calculation-index.ts","beforeMode":"100644","beforeSha256":"8e73d1cab3dc53ddbfa4c81a38ff5db3f58eac1af50383e8b4c38a62a847ad89","afterMode":"100644","afterSha256":"ffbd985c8112ad1c56ab926af869d3a1daac774e60ff8c9e96912bb0029a81d9"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive.ts","beforeMode":"100644","beforeSha256":"55bef9334d00b149137593a5bae9e4b70a25e01838322231ee5fd0e24b1d4867","afterMode":"100644","afterSha256":"e91ab24d6b6287b78bc446bc523c531d71a500baff8a8facd2e73f0f3afe957f"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/manifest.ts","beforeMode":"100644","beforeSha256":"a561a2f525da8d28746734d103f081eb60bfd2f0e3d63797cab07edc25a015f6","afterMode":"100644","afterSha256":"0a24d90c49faeb770e8013d17afcaee34060c5b5e6694b1aae63daad6a15ee9c"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0000.json","beforeMode":"100644","beforeSha256":"23ab77bdc76b967c0201168a2a9269010958793c972b46b40cd5308e815f8455","afterMode":"100644","afterSha256":"4499c2a163f0fbf303fc3945ec8d752d8e2f609cf1d0b7d6c02bc0f83ec46626"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0001.json","beforeMode":"100644","beforeSha256":"95674105de5b5dc6157013cf1ad104072828de40d06c1f01fd69c3369a19ca0e","afterMode":"100644","afterSha256":"efac6ba1373c127a4cb7b522022b7cf297db88933f0fa62025f69ed916f74a25"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0002.json","beforeMode":"100644","beforeSha256":"dc4f2360f9f7e637ff77cf0435e64358501384605a36d2de5bff4ceacce814b5","afterMode":"100644","afterSha256":"c56db21dadfbbcb9742129e89703bcfd5a712be79e48cd53d52ccfea3b2cb30d"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0003.json","beforeMode":"100644","beforeSha256":"384d6acc930d76286cf71b5a1c5b5c826038868e2922d071d61083ec99e6ba73","afterMode":"100644","afterSha256":"cc17ea00a91a964b896c7a1f020c56961928cc428f4a2b627b335f521e6e9aff"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0004.json","beforeMode":"100644","beforeSha256":"7fcdb0317c0754abb0c78a7c75e0165db2ef9aa374e7563300af456e69e0f703","afterMode":"100644","afterSha256":"bf7d961c6ac3ce7d1bddb808f223eb9189338f923cdbb6bad3113b624067d646"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0005.json","beforeMode":"100644","beforeSha256":"f05c3ea21e2cb7871e92fabaf6e5fe66e12eb584e4d671ddf95ad4c3d3608087","afterMode":"100644","afterSha256":"8ad08786c0423c06c94300ad3ae07990952333586a2728c23a3a9f310ec179a7"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0006.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"a66efcbc8d3593dd193ba2a35d7d584e6524d7e507b1ca9d0f5b7b4ff8b3d8b5"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0007.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"1dbbe6f4e07bb6bc88d004b8d7776d5722bd312c4fccbbb2101bb258f121ca83"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0008.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"aaffeca7dbd5c49a27b286d3afd519f02ae17476f23a0b02938708f7527f0d23"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0009.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"4891830910cd00ae2e2f91d3725c2579130ea667b2655a4b021005408e2c7907"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0010.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"aceae795ab6c70e7d5109ebb093a19a5947f6818fc8fcd719b79d2529b565077"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0011.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"a837e6b4351fafe860a6b9af72c239cd32ef757c1d91b8ca5d353a9082379272"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0012.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"878e03cd624e937a9fb02f86848dbf7f158a1d54b3962c3c75948b611c5fcfbb"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0013.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"efc3f40d2afeca6804b096fd39240c9445dd3d1bbc55d386851ef8309a440cf9"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0014.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"9cb02316b621dca6e80f30f146ed2d17e1077df9a70bfa6a9b65bb1826631629"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0015.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"74802496ab9738dbacd1aa2400cd49b09d215e14e858f74b11cf25bcc67a4af8"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0016.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"fe8f09b627de241bcaf390652eebc7f1994306ffb2c04d85532b4164992612e5"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0017.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"01a1b3120a0dbb24581034fa38c13dd787a7f6d19a323615b567089855f3f14d"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0018.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"0314b4c6c033676f159e863be4931500975e0abe77f6b733c5716b1eb47d2d18"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0019.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"feef15a626b2b26e4cb5f13981baf4e1a6e7b39522b06264b7c39f1db1e21433"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0020.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"b84fe5d52d2672b1acf1f0671691d8cc93145ed86cb8e16e30cf8b589098dcc6"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0021.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"7720b6159192c68df52d1404762b70c50983cfb68e889ce450b9266ad98f990e"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0022.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"414208e6559439d511ac77bc69ea5d36a78cb52896d9dfbc03c71325825c3da0"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0023.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"488248eb3038343e841783370b87e9b45dbe915ed63027362385224cd9d7ddc8"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0024.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"48fe3aa8218758584b8655f966ebe588303dffc77e3c3ba315ccd526b43e6149"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0025.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"be68a7523071671db18d605a2aaf1e60e7d610a7ddc10f383989e7a7e4c9e2e6"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0026.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"b29fb211357943f7ab5c0995f50b48d9effe8761e8ec2222d39702d31682d9a8"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0027.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"1197247d507bab397b52e2455d66beab389f00d9dba5ef960db9931081d109c0"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0028.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"f59d11259f19c14765069a7228d304797332270bff1f0be5525045a475e0700c"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0029.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"3e30c92413f5ea0a211f16c96c468cf79e0d6b7c171e38a94f66cd081dbd9534"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0030.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"0cdc2b0018242800b6dacf1481dc7369eb9945fbd9eec33cd9866a81862cf64f"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0031.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"ccd8769cb01798a5acad8e5eb27985d12aeb7a166b483ccd130e3815577493eb"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0032.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"73ca44421b5d515113cdc523ad5b4e75e328dc05cb5cd495338f668ed61d85a9"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0033.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"5fc931b21c52668d605599a9d55f7199e9e0c60b3d55de44c5a5abe5b9c70490"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0034.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"b2089205e5ca2ef5b4a94976095a8690cd4568ad92071a51b45e5c40e0487cbc"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0035.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"11572e64c4638a0910e727a625ccca59c6c182088563dc56270ccf558abe5c55"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0036.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"51be81293783c8170fb9ae73d0c9487a3ad8d59980793de30c4ce1b5525ce42f"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0037.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"2ab4f5accdc43e9ab9d15e9f2d2352eb7a4467c85f64fb79f040c514426624ea"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0038.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"901598c11a4dc27e6b15f8727db20de5cbb9535c1f859a157994df8d2f331294"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0039.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"ed1906c98bcf71937c19e1a151150dfabfdbb508757ff2e7caf8026269626f3d"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0040.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"502048e3d89d623b113ef1a444aca3f7045a28eb39a08862a91432d4099d1213"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0041.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"d209b17a83915c19905828f49729e5363703e3635555d835e0c9078545f0b7a0"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0042.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"a3c38f93ed426ebdb78e335d9dc0357a2af16e13c68015ff4c0457b3858f941b"},{"path":"apps/web/lib/encyclopedia/japan-chassis-drive/part-0043.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"e239059fb98ed5783f406c39ace68ce6b8405f7f0a2c666310c022bb32b6ab8a"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/README.md","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"a9b1ea7ea249e9d6f659a00637121b312b61ed2b7b9bc37526ee8bb6fe386f4f"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/canonical-make-names.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"71b519e612c344020195293e31644c3e14de8423a0d891615386d83a69e9533b"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/extraction-issues.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"f1ada4393b3ba6cd1965da2b98097d3bc3e7872c28d31218a0f4bf5594afbe06"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/inputs.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"76aa83de0d91a2a5a02f864d81d7a21230f9f2e8b17987443152022c94927211"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/manifest.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"a73e658b547a1ae0738ef1b26c6bc2b8c09086dce48411800834cad0d10a3f32"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/manufacturer-evidence.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"3874fd3bb67c5a29be488ddaa5e4b8777e296e103df2dd88c9e6fc65e41bce15"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0000.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"5b9922a168d84333a5fcfdf477d9bf37c06ef99918e991414c2f7c5e8dcedc76"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0001.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"6950d82c6e67834e64da6f7adf40ef7ea3d5ab77f7ae01edc1c88ecab6a98650"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0002.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"8008a915f5f35f98b288cb760adde9a8331316c419237484284d4e0e303ddf8f"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0003.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"d0366d36880f77c65f1775ba5a35c7bc695c029dfb4a27d23a9dde3e8fb2979c"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0004.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"509b03abe7525108a6283e6b5d0cf937bb6d6bcdf94eab9a7f1ad9dac1837db1"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0005.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"0106110ba1a2b2cc0ee5093dcc84262536b68a2716657a290ed64ff13794c9fc"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0006.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"b3663bded5f689f381ed427ae538e2523b8975e9aeee744989ffc1dc6ef517bf"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0007.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"cbb0ed6abdcbfda30c00bbae7d73761342b000b6b786fe884d21479361f08ec0"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0008.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"a3590565ab81f3167bf172293d236b7c8b7f7795c9bdf399ea99d316def4251f"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0009.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"1b9df32726cb98fa33c89a7d2029790f4fd85fe0fc9573cc1489158800630381"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0010.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"8ae46b87a798294d0ff0188d6e899d129f9cd509b1f28fa7eae5b543cc1bdf36"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0011.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"6e9a26d595397ef718c7f6b65db995106f852c927f96ee4689db062f495a9436"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0012.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"2f212adef99ced177558358a87f29ab5049e3993c30eec290efc75a66099f781"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0013.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"ccd538556c2a170fc3ee3d27776f72721047649445c3ff280c902587a925fdf4"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0014.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"7df97f70d7bf4109450b102fa491e99901fc0395d5d2abf153ec065b6393bb8f"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0015.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"f4d5e228bbb738245f6c784f632e718658a03c4d739c4ddb363a4016d29c8fe0"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0016.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"49c25b67f110a1a5341fdf6488e2a343b379f4c99541750b49d88856f54413e8"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0017.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"6aeac5b1b4362ae5ca099a2e66abde97a8280d59d67941ef3c24de743a2fc480"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0018.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"3c695192422bcbb356f2966410b2bf0fb7c87df17504454fad831ece8317e3d3"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0019.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"29e40cec8d476e212176664be5381bfcbd832dd027bf98595decf4d7fd04b444"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0020.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"8088e151d00637b315777562203c89c70a7c855768c80d8569e472d6e7e6e293"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0021.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"312ab7ed46e88308bb7f1f97e5fc8889bc0cbc597f79e05ba6f660bb3cb02b2e"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0022.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"2b006b084b52702b6ea58855578d8ea1bcebe6a2b2b57d77af7eb5c87209809d"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0023.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"31b5c1b4412712408f37e1f5efc081aca05f2034f7b9e256bb52831131862ab5"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0024.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"49a613edf97d271e3d5acd7d5363eaa17a9d44aaf912459b514a31b36868e83e"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0025.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"83e05fd898e826e5dd832dcf5f68b0ec6979c4d82bf0b06587f7ce0e0b7a9134"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0026.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"133869c40e14e57c9aa255400ab41a9c69b9e3e57afce7933303bd6c9e66af4d"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0027.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"eef10f585cd17643e166f4321b005aeb8a5c42bd8d176fd77fcc54bdeb9645ce"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0028.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"9391300fd5f48233ba2b97cd3ba79ee860efe0c7759f5f92ea15c066849efa96"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0029.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"c7299ba6335d329a5d0e3d3d3ae9ae58cf1665ea8162987b1c0db9ac297c4e96"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0030.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"0527a8fdd44627b1a1ce320b7359e9fe74eb64cdca9732ca96f17293914a574f"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0031.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"8650764ecc6462b88b446ec60782e138506a1f594c0bbbe8b8ca34586389e587"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0032.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"bdc3f479e0bb69cb968db1a27c9493efc15c8c33e611bf63fbd11dddea26b78e"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0033.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"156c51d5d5c35012162c93cd6c795032ed6cb82a6fa6773677b21b9fe58720bb"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0034.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"6b39bac61d2ac1c769bc027211465cb0cbb01179e97971863f268061cd28f2e9"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0035.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"1054670021c3e50013860aceb318691cd4485319d79afa0ae2b7e9aea6db047b"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0036.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"71ef4a6128416ad5646443c0803ced251a15d4e0a34b37ac38f0517403867c78"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0037.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"2595243dcde38b7e2671a1e3de6a9e706134c2b9da121212df0d35b50653ef1e"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0038.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"891c3f1d4f741e25c98f5c25d1417f58ad9ea5b1dd47e5f5d08ffe87a4b0931d"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0039.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"1927379480520721d2b85eed08f1e05ef6368ef520dd088a78b327135c18c723"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0040.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"5cba0ad78127196ee067177984c3fe2fad99d686638f0ef554ece03291dea025"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0041.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"9de3ade16ff9c19f8d1f7477be506420b885be4de9d87611e393bd0314447324"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/prior-runtime.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"939d393be4c8d0933b6c57ef72322a235d6d9ce322fa7f5e10bd3cd1a54a24ca"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/qualified-brand-code-evidence.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"0b9311e4297890bf48e97c9d8002b647ec18cafb45c49f5c7a6189f9df884191"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/reviewed-make-aliases.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"a4fac7484c2978982398d1846d998dce050c84d4f192758fe15c0bb651c911ba"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/source-cell-verification.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"cad00cd00a80bb49e7844127f3bdc1a5722038652f9988488c9f28116c5e7801"},{"path":"docs/encyclopedia/japan-chassis-drive-2026-12-08/source-manifest.json","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"9269edc14f1720559cd1e689adb9402a25a187d3fd538a2932d232032d0bff85"},{"path":"scripts/encyclopedia/build-japan-drive-reference-20261208.py","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"462ddb0ca8977f4335268ebfdc5bdf76b5f95132daa92c9043e9a658dbeafcd1"},{"path":"scripts/encyclopedia/research-batch.mjs","beforeMode":"100644","beforeSha256":"e6649de6a6c8622afee62d51c8592d0088b9cace4f27d9847a451fba69b2a5c3","afterMode":"100644","afterSha256":"30540cae1c166a6aab929489613f849b9c42d87553ac7593724f42dcf4e8bf7d"},{"path":"scripts/encyclopedia/test-japan-drive-reference-20261208.py","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"b2454bb52afce839c821de3e7fa1f08365b85178a2e59565c2b2974362409b66"},{"path":"tests/ajes-admitted-pricing.test.ts","beforeMode":"100644","beforeSha256":"4815c4c693b7686aa29b7f87c7daa8b13cd6675de4514d76c72b898dd96d3af0","afterMode":"100644","afterSha256":"2607a8353e250d15c2665699c7684b9d6c34056c552713a2f97a5bcb9c0a1455"},{"path":"tests/ajes-catalog-failure-diagnostic.test.ts","beforeMode":"100644","beforeSha256":"34cba0375b623065e9b5da850c6350693f0069bc49a0093ad7c1db9f12e2b3b2","afterMode":"100644","afterSha256":"d1d1d4228a12dded9596053be103e7b8c49e120cab719fabe12932780fbb5ee1"},{"path":"tests/ajes-count-unavailable.test.ts","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"7b2b7c3a917fc1fdeb124f226cf630cdcdc1eb2a93138c39a579b25007521204"},{"path":"tests/ajes-empty-page-validation.test.ts","beforeMode":"100644","beforeSha256":"28222ce34580fe857a36e5d8ad13ec7d601cc3fec7fbc9bf63f877f07d09502d","afterMode":"100644","afterSha256":"24bf8f385e4fde80e2dc1c51226cbb66212dd9aec317b16aa9fb562a98660bbd"},{"path":"tests/ajes-japan-only.test.ts","beforeMode":"100644","beforeSha256":"2c1fc1c26248480f2e03129a69b5b553f695f14971ddf929a8196963f8614e53","afterMode":"100644","afterSha256":"05589ab1ef4a43640d01028856f8d1efd75e6124e78e29477b6d1b217db7a3a2"},{"path":"tests/ajes-query-stability.test.ts","beforeMode":"100644","beforeSha256":"109e54b3704adb5face7fe7d200895ca775a2904973c7540e096f5c72eecf85d","afterMode":"100644","afterSha256":"e0989a9403db864da145e7bdff1e94c873262f31a8b83f9c54fb4a8151215b8e"},{"path":"tests/ajes-saved-source-fields.test.ts","beforeMode":"100644","beforeSha256":"693f5c872bac4b4ad1ec95f96785b6cc829e6a5e0486e6fddb596cac366c225d","afterMode":"100644","afterSha256":"e832f56a1650b8b0b454f041c119d68ffb9897eeace05b9469c4f2e7db0f5f95"},{"path":"tests/ajes-source-count.test.ts","beforeMode":"100644","beforeSha256":"26a561f321f6fa9c6ca462acf4c01b92254f0a6a9298747632f6ada86765d342","afterMode":"100644","afterSha256":"c26977403ecf08ec182c7cd8251b7e124ea9921eafed488f8af20dd265611c91"},{"path":"tests/browser/japan-drive-fixture.tsx","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"61c1d257bf47157045d8afbabe35f38bae8f3e72c1603069ce1a6dc73c3af025"},{"path":"tests/browser/japan-drive.mjs","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"fa56efe5cc625595237bde02d043041b75d839677d8333578199f040dbeeed01"},{"path":"tests/catalog-multiselect.test.ts","beforeMode":"100644","beforeSha256":"0f85c3e37961c2213c765644aba850bfb5b5132ea46a76a54ed843c89849bea6","afterMode":"100644","afterSha256":"d7bf4b68dab18e84a06073e5522f842325fac02597f93991a7abeee1bd4768cd"},{"path":"tests/japan-chassis-drive.test.ts","beforeMode":"100644","beforeSha256":"43b3ccbe9273f82c8e5a797618e591dce27eaafc249a9d39be11e8f8e1f200f6","afterMode":"100644","afterSha256":"94699a44022b972c59212dac651a0623670922161b0e4e55a4aafb868299837d"},{"path":"tests/japan-default-fuel.test.ts","beforeMode":"100644","beforeSha256":"b89cc7a7e315c13fced20485872e6d56daf76ab29225823fd56cd3b34678fce6","afterMode":"100644","afterSha256":"de43dda0a5dcced461d08ef7c64169c05c9c8bd7d81d2d0a281f9c6161ee916b"},{"path":"tests/japan-drive-admission.test.ts","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"cb532973455bfd17574b2cf73148352f6e37a1c03a9defd783b48cc22f97b577"},{"path":"tests/japan-drive-candidate-page.test.ts","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"e0d67bab6f964b83dfa1809d7fabfd22eb6d88a61bdb1594aefac1588010e402"},{"path":"tests/japan-drive-pricing-regression.test.ts","beforeMode":None,"beforeSha256":None,"afterMode":"100644","afterSha256":"74af5bfd365edac29fa32ef8d762631bb7718342dacd8826a6e7a63d1a6cf003"},{"path":"tests/japan-drive-saved-search.test.ts","beforeMode":"100644","beforeSha256":"93ef2df6e0fd22156fc91ba4019bbb5571440efdf689df1274e7402b8dd29cfb","afterMode":"100644","afterSha256":"270a522e704068e2639361bd0fdb5adfaccc411c2f98649ab87f41942c2520a6"},{"path":"tests/japan-drive-sql-budget.test.ts","beforeMode":"100644","beforeSha256":"616cbafdc229d2edd9b82f1f704e68b28bf588ba83d38101543b6aca4a70c0c9","afterMode":"100644","afterSha256":"a6cff323af1d78ac0869ba0235733166d8e79c7fad30052484d128abc13edba3"},{"path":"tests/japan-drive.test.ts","beforeMode":"100644","beforeSha256":"b7ceb14fc2b9555e7cacdcf33df67bc590541c996013def58ebdbec0d1774cc3","afterMode":"100644","afterSha256":"aab93803a6dfeb8ee2bf349c506c8369abb7dbecdfcd5d0bcd1a1d57e1ffd61c"},{"path":"tests/japan-source-selection.test.ts","beforeMode":"100644","beforeSha256":"aac25e7a7bb15c30d551ed88af3ce3f8dfd949598da2556c1290f04debc966a0","afterMode":"100644","afterSha256":"186a6a53a017637700caeaab537b5dcd092b45ce837ac05cd3ad63faabdf7b44"}]
JAPAN_DRIVE_REQUIRED_FILES = set([".github/workflows/verify-japan-drive-native.yml","apps/web/app/(public)/api/catalog/search/route.ts","apps/web/lib/catalog/ajes-admission.ts","apps/web/lib/catalog/ajes-catalog.ts","apps/web/lib/catalog/ajes-count-unavailable.ts","apps/web/lib/catalog/ajes-query.ts","apps/web/lib/catalog/ajes-saved-search.ts","apps/web/lib/catalog/japan-drive.ts","apps/web/lib/encyclopedia/calculation-index.ts","apps/web/lib/encyclopedia/japan-chassis-drive.ts","apps/web/lib/encyclopedia/japan-chassis-drive/manifest.ts","apps/web/lib/encyclopedia/japan-chassis-drive/part-0000.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0001.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0002.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0003.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0004.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0005.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0006.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0007.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0008.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0009.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0010.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0011.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0012.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0013.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0014.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0015.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0016.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0017.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0018.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0019.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0020.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0021.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0022.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0023.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0024.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0025.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0026.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0027.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0028.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0029.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0030.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0031.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0032.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0033.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0034.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0035.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0036.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0037.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0038.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0039.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0040.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0041.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0042.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0043.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/README.md","docs/encyclopedia/japan-chassis-drive-2026-12-08/canonical-make-names.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/extraction-issues.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/inputs.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/manifest.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/manufacturer-evidence.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0000.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0001.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0002.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0003.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0004.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0005.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0006.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0007.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0008.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0009.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0010.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0011.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0012.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0013.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0014.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0015.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0016.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0017.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0018.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0019.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0020.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0021.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0022.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0023.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0024.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0025.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0026.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0027.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0028.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0029.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0030.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0031.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0032.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0033.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0034.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0035.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0036.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0037.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0038.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0039.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0040.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/mlit-groups-0041.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/prior-runtime.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/qualified-brand-code-evidence.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/reviewed-make-aliases.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/source-cell-verification.json","docs/encyclopedia/japan-chassis-drive-2026-12-08/source-manifest.json","scripts/encyclopedia/build-japan-drive-reference-20261208.py","scripts/encyclopedia/research-batch.mjs","scripts/encyclopedia/test-japan-drive-reference-20261208.py","tests/ajes-admitted-pricing.test.ts","tests/ajes-catalog-failure-diagnostic.test.ts","tests/ajes-count-unavailable.test.ts","tests/ajes-empty-page-validation.test.ts","tests/ajes-japan-only.test.ts","tests/ajes-query-stability.test.ts","tests/ajes-saved-source-fields.test.ts","tests/ajes-source-count.test.ts","tests/browser/japan-drive-fixture.tsx","tests/browser/japan-drive.mjs","tests/catalog-multiselect.test.ts","tests/japan-chassis-drive.test.ts","tests/japan-default-fuel.test.ts","tests/japan-drive-admission.test.ts","tests/japan-drive-candidate-page.test.ts","tests/japan-drive-pricing-regression.test.ts","tests/japan-drive-saved-search.test.ts","tests/japan-drive-sql-budget.test.ts","tests/japan-drive.test.ts","tests/japan-source-selection.test.ts"])
JAPAN_DRIVE_CODE_FILES = {row['path'] for row in JAPAN_DRIVE_REVIEWED_FILES}
JAPAN_DRIVE_PROTECTED_EXCEPTIONS = ["apps/web/lib/encyclopedia/calculation-index.ts","apps/web/lib/encyclopedia/japan-chassis-drive.ts","apps/web/lib/encyclopedia/japan-chassis-drive/manifest.ts","apps/web/lib/encyclopedia/japan-chassis-drive/part-0000.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0001.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0002.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0003.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0004.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0005.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0006.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0007.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0008.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0009.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0010.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0011.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0012.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0013.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0014.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0015.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0016.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0017.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0018.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0019.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0020.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0021.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0022.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0023.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0024.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0025.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0026.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0027.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0028.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0029.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0030.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0031.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0032.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0033.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0034.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0035.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0036.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0037.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0038.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0039.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0040.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0041.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0042.json","apps/web/lib/encyclopedia/japan-chassis-drive/part-0043.json"]
JAPAN_DRIVE_CALCULATION_PATH = 'apps/web/lib/encyclopedia/calculation-index.ts'
JAPAN_DRIVE_CALCULATION_BEFORE_SHA256 = JAPAN_SHARED_LINKS_PRICING_ORIGINALS[JAPAN_DRIVE_CALCULATION_PATH]
JAPAN_DRIVE_PRICING_ORIGINALS = {key:value for key,value in JAPAN_SHARED_LINKS_PRICING_ORIGINALS.items() if key != JAPAN_DRIVE_CALCULATION_PATH}
JAPAN_DRIVE_RETAINED_PRICING_DIFF = "1a1e441c4c39924cf47602244313f06fe0e7944f3017f4b0a778b7165efb0d51"
JAPAN_DRIVE_FIXTURE_FLAGS = ('candidateClassification','sourcePriority','ambiguousUnknown','twoWheelExclusion','manualPriority','noChassis','filterRoundTrip','sharedUrl','city','back')
JAPAN_DRIVE_SCREENSHOTS = ['japan-drive-390.png','japan-drive-1280.png']
JAPAN_DRIVE_AWD_IDS = ['rp7','named','description','explicit']
JAPAN_DRIVE_CASE_PROOFS = [dict(name=name,viewport=viewport,
    idsSha256=sha(json.dumps(sorted(JAPAN_DRIVE_AWD_IDS+['rp6','rp8','manual']) if name == 'drive-switch-and-back' else JAPAN_DRIVE_AWD_IDS,separators=(',',':')).encode()),
    **({'restoredIdsSha256':sha(json.dumps(JAPAN_DRIVE_AWD_IDS,separators=(',',':')).encode())} if name == 'drive-switch-and-back' else {}))
    for viewport in (390,1280) for name in ('global-drive-control','shared-link-reload','drive-switch-and-back')]
JAPAN_DRIVE_LIVE_FLAGS = ('awdApiPassed','fwdApiPassed','classificationPassed','cardsPassed','filterStatePassed','cityPassed','countSemanticsPassed','paginationQueryPassed','backNavigationPassed','readOnlyBrowserFence')


def japan_drive_binding_ready():
    proof,rows=JAPAN_DRIVE_EXACT_SOURCE_PROOF,JAPAN_DRIVE_REVIEWED_FILES
    if not (isinstance(JAPAN_DRIVE_RETAINED_IMAGE,str) and re.fullmatch(r'sha256:[a-f0-9]{64}',JAPAN_DRIVE_RETAINED_IMAGE)
            and isinstance(proof,dict) and set(proof) == {'version','kind','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','manifestSha256','files'}
            and type(proof.get('version')) is int and proof.get('version') == 1 and proof.get('kind') == 'japan-drive-source-v1' and proof.get('retainedRuntime') == JAPAN_DRIVE_RETAINED
            and type(proof.get('files')) is int and proof['files'] > 0 and len(rows) == proof['files']
            and all(isinstance(proof.get(key),str) and re.fullmatch(r'[a-f0-9]{40}',proof[key]) for key in ('runtimeSha','runtimeTree'))
            and proof['runtimeSha'] != proof['retainedRuntime']
            and all(isinstance(proof.get(key),str) and re.fullmatch(r'[a-f0-9]{64}',proof[key]) for key in ('runtimeDiffSha256','manifestSha256'))
            and JAPAN_DRIVE_CODE_FILES == JAPAN_DRIVE_REQUIRED_FILES and len(JAPAN_DRIVE_CODE_FILES) == len(rows)):
        return False
    for row in rows:
        if not (isinstance(row,dict) and set(row) == {'path','beforeMode','afterMode','beforeSha256','afterSha256'}
                and isinstance(row.get('path'),str) and row['path'] and not row['path'].startswith('/')
                and not re.search(r'[\x00-\x1f\x7f\\]',row['path']) and all(part not in ('','.','..') for part in row['path'].split('/'))):return False
        if not (row['afterMode'] == '100644' and isinstance(row['afterSha256'],str) and re.fullmatch(r'[a-f0-9]{64}',row['afterSha256'])
                and (row['beforeMode'] is None and row['beforeSha256'] is None or row['beforeMode'] == '100644'
                     and isinstance(row['beforeSha256'],str) and re.fullmatch(r'[a-f0-9]{64}',row['beforeSha256']))
                and row['beforeSha256'] != row['afterSha256']):return False
    return [row['path'] for row in rows] == sorted(JAPAN_DRIVE_CODE_FILES) and sha(json.dumps(rows,separators=(',',':')).encode()) == proof['manifestSha256'] \
        and JAPAN_DRIVE_PROTECTED_EXCEPTIONS == sorted(name for name in JAPAN_DRIVE_CODE_FILES if name.startswith('apps/web/lib/encyclopedia/')) \
        and any(row['path'] == JAPAN_DRIVE_CALCULATION_PATH and row['beforeSha256'] == JAPAN_DRIVE_CALCULATION_BEFORE_SHA256 for row in rows) \
        and georgia_recommendations_binding_ready() and GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF['runtimeSha'] == JAPAN_DRIVE_RETAINED \
        and not (JAPAN_DRIVE_CODE_FILES & GEORGIA_RECOMMENDATIONS_CODE_FILES)


def japan_drive_identity(plan):
    return japan_drive_binding_ready() and isinstance(plan,dict) and plan.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE \
        and all(plan.get(key) == JAPAN_DRIVE_EXACT_SOURCE_PROOF[key] for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime')) \
        and plan.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY and 'countAcceptance' not in plan


def japan_drive_plan(plan):
    return japan_drive_identity(plan) and isinstance(plan.get('runtimeFiles'),list) and len(plan['runtimeFiles']) == len(JAPAN_DRIVE_CODE_FILES) \
        and all(isinstance(name,str) for name in plan['runtimeFiles']) and set(plan['runtimeFiles']) == JAPAN_DRIVE_CODE_FILES


def japan_drive_receipt(receipt):
    return japan_drive_binding_ready() and isinstance(receipt,dict) and receipt.get('release') == JAPAN_DRIVE_EXACT_SOURCE_PROOF['runtimeSha'] \
        and receipt.get('transition') == 'code-update' and receipt.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE \
        and receipt.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY and 'countAcceptance' not in receipt \
        and receipt.get('retainedRuntimeSha') == JAPAN_DRIVE_RETAINED and receipt.get('retainedImageId') == JAPAN_DRIVE_RETAINED_IMAGE


# Exact full-gallery successor of the accepted recommendations runtime.
# The retained image is its observed f0 acceptance; Japan-drive remains separate.
GEORGIA_GALLERY_RETAINED = 'f0dfda7c45d5e42ee3d3656a00c7f45272753b93'
GEORGIA_GALLERY_RETAINED_IMAGE = 'sha256:59e4013924174bd91dc06fc2e47ff05391a894fab90ce6aecf58aa8e1d2f8624'
GEORGIA_GALLERY_EXACT_SOURCE_PROOF = {'version': 1, 'kind': 'georgia-gallery-source-v1', 'retainedRuntime': 'f0dfda7c45d5e42ee3d3656a00c7f45272753b93', 'runtimeSha': '41d6bd6f6dd92645afec4dcdf06d45fbaf47a5f3', 'runtimeTree': '840c8e784f27b1a85a3145fccfe83570fca38e4f', 'runtimeDiffSha256': '8e0073dbd02c297f42c122483051fcb065d59b49576e7c4fe8e463b34cefa082', 'manifestSha256': 'c17f9ae9c3c076420c2f08a49de699ae00d4b625d9f59a8a06ab4a8cb4f23f95', 'files': 7}
GEORGIA_GALLERY_REVIEWED_FILES = [{'path': 'apps/web/app/(public)/cars/offer/[id]/page.tsx', 'beforeMode': '100644', 'beforeSha256': '53fc66ef6b77aef02bc8f68db717d2feb4efb89f28ac100d5776f7fbe047df15', 'afterMode': '100644', 'afterSha256': 'b4481aa563792719e7b0abc136011a5d5bbf6294a7df06eff86010cf552bd0ec'}, {'path': 'apps/web/components/catalog/VehicleGallery.tsx', 'beforeMode': '100644', 'beforeSha256': '5055dbee70898f14f9e5e81165e357f3b23c8cb0c04103683ef3e96db6bca115', 'afterMode': '100644', 'afterSha256': '562a0681c43ecb8e832c0f4add990dbc8235955d4262ab656f1a9bd0e6bd3ba6'}, {'path': 'apps/web/lib/catalog/image-quality.ts', 'beforeMode': '100644', 'beforeSha256': 'b92fbf1e5853efed2169653920d6b0bfe1d6174d3cfed4418fa82a18dfe48005', 'afterMode': '100644', 'afterSha256': '61419572e6b1194196d66b2103af1e19a8568b73ab9e92b66dc54a3fe7731e9e'}, {'path': 'apps/web/lib/catalog/offer-images.ts', 'beforeMode': '100644', 'beforeSha256': '3b9cf361972ae98f96e5fce232236bbf87046da013af9f1f07b4d83a0f774018', 'afterMode': '100644', 'afterSha256': 'fd91b1fb754acf49ede1efbf76daa0e4d2a145318402d827479dc1c6f6cb33a5'}, {'path': 'tests/browser/georgia-full-gallery-fixture.tsx', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '35a5c25c4e37d94ae37c5514f4c49e84daa62e94f4049c6ee631017b64c8065b'}, {'path': 'tests/browser/georgia-full-gallery.mjs', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '83f36917657e79efa16662e79b41717dd9da91b19525bd95a2236976ef9a5020'}, {'path': 'tests/georgia-full-gallery.test.ts', 'beforeMode': None, 'beforeSha256': None, 'afterMode': '100644', 'afterSha256': '7edb31cc1009c3342b57dbbfd3f761398d36e79afc0c9785c86cba071db5419f'}]
GEORGIA_GALLERY_PRICING_ORIGINALS = {'apps/web/lib/catalog/live-business-pricing.ts': '335ba235286b5a8df524890a2fb9e7e22f5e4f2a83937e39af674ee017a73430', 'apps/web/lib/catalog/editorial.ts': 'cba06a05ec32022f9fc5f31e4886cccb4131033abaa56aac265568485b06f1ff', 'scripts/catalog-next/georgia-generation.mjs': '4e0a4bea84aa7cfc6257baf5a170571b6241dfc84f354c4f8f794a70a92fa912', 'scripts/catalog-next/georgia-query-index.mjs': '0d49c591c5192b8b2e745b40dfd9652119801b9a0d831a61fcfeaae6f2b47135', 'apps/web/lib/encyclopedia/calculation-index.ts': '8e73d1cab3dc53ddbfa4c81a38ff5db3f58eac1af50383e8b4c38a62a847ad89'}
GEORGIA_GALLERY_RUNTIME_TEST_NAMES = ['Georgia retains every supplied vehicle photo beyond thirty without changing order, deduplication or other markets', 'actual Georgia detail renders all 37 then 41 saved photos while catalog covers, city, cut and prices remain bound']
GEORGIA_GALLERY_SCREENSHOTS = ['gallery-390.png', 'modal-390.png', 'gallery-1440.png', 'modal-1440.png']
GEORGIA_GALLERY_SOURCE_HASHES = {'apps/web/lib/catalog/image-quality.ts': '61419572e6b1194196d66b2103af1e19a8568b73ab9e92b66dc54a3fe7731e9e', 'apps/web/lib/catalog/offer-images.ts': 'fd91b1fb754acf49ede1efbf76daa0e4d2a145318402d827479dc1c6f6cb33a5', 'apps/web/components/catalog/VehicleGallery.tsx': '562a0681c43ecb8e832c0f4add990dbc8235955d4262ab656f1a9bd0e6bd3ba6', 'apps/web/components/catalog/PhotoBrowser.tsx': '54902b64d836008151af4245d76210dba1300014d0e0ce4bf3ad734e407f57bf', 'apps/web/components/catalog/RecoverablePhoto.tsx': '59444063e58a7a0746b92648c99268f57c600b316ef89f9ecc8af5fbd591dc7d', 'apps/web/app/(public)/cars/offer/[id]/page.tsx': 'b4481aa563792719e7b0abc136011a5d5bbf6294a7df06eff86010cf552bd0ec', 'tests/georgia-full-gallery.test.ts': '7edb31cc1009c3342b57dbbfd3f761398d36e79afc0c9785c86cba071db5419f', 'tests/browser/georgia-full-gallery-fixture.tsx': '35a5c25c4e37d94ae37c5514f4c49e84daa62e94f4049c6ee631017b64c8065b', 'tests/browser/georgia-full-gallery.mjs': '83f36917657e79efa16662e79b41717dd9da91b19525bd95a2236976ef9a5020'}
GEORGIA_GALLERY_REQUIRED_FILES = {'tests/browser/georgia-full-gallery-fixture.tsx', 'apps/web/lib/catalog/image-quality.ts', 'tests/georgia-full-gallery.test.ts', 'apps/web/app/(public)/cars/offer/[id]/page.tsx', 'apps/web/components/catalog/VehicleGallery.tsx', 'apps/web/lib/catalog/offer-images.ts', 'tests/browser/georgia-full-gallery.mjs'}
GEORGIA_GALLERY_CODE_FILES = {row['path'] for row in GEORGIA_GALLERY_REVIEWED_FILES}
GEORGIA_GALLERY_RETAINED_PRICING_DIFF = '1a1e441c4c39924cf47602244313f06fe0e7944f3017f4b0a778b7165efb0d51'


def georgia_gallery_binding_ready():
    proof,rows=GEORGIA_GALLERY_EXACT_SOURCE_PROOF,GEORGIA_GALLERY_REVIEWED_FILES
    if not (isinstance(GEORGIA_GALLERY_RETAINED_IMAGE,str) and re.fullmatch(r'sha256:[a-f0-9]{64}',GEORGIA_GALLERY_RETAINED_IMAGE)
            and isinstance(proof,dict) and set(proof) == {'version','kind','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','manifestSha256','files'}
            and type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'georgia-gallery-source-v1'
            and proof.get('retainedRuntime') == GEORGIA_GALLERY_RETAINED
            and type(proof.get('files')) is int and proof['files'] > 0 and len(rows) == proof['files']
            and all(isinstance(proof.get(key),str) and re.fullmatch(r'[a-f0-9]{40}',proof[key]) for key in ('runtimeSha','runtimeTree'))
            and proof['runtimeSha'] != proof['retainedRuntime']
            and all(isinstance(proof.get(key),str) and re.fullmatch(r'[a-f0-9]{64}',proof[key]) for key in ('runtimeDiffSha256','manifestSha256'))
            and GEORGIA_GALLERY_CODE_FILES == GEORGIA_GALLERY_REQUIRED_FILES and len(GEORGIA_GALLERY_CODE_FILES) == len(rows)):
        return False
    for row in rows:
        if not (isinstance(row,dict) and set(row) == {'path','beforeMode','afterMode','beforeSha256','afterSha256'}
                and isinstance(row.get('path'),str) and row['path'] and not row['path'].startswith('/')
                and not re.search(r'[\x00-\x1f\x7f\\]',row['path']) and all(part not in ('','.','..') for part in row['path'].split('/'))):return False
        if not (row['afterMode'] == '100644' and isinstance(row['afterSha256'],str) and re.fullmatch(r'[a-f0-9]{64}',row['afterSha256'])
                and (row['beforeMode'] is None and row['beforeSha256'] is None or row['beforeMode'] == '100644'
                     and isinstance(row['beforeSha256'],str) and re.fullmatch(r'[a-f0-9]{64}',row['beforeSha256']))
                and row['beforeSha256'] != row['afterSha256']):return False
    return [row['path'] for row in rows] == sorted(GEORGIA_GALLERY_CODE_FILES) and sha(json.dumps(rows,separators=(',',':')).encode()) == proof['manifestSha256'] \
        and georgia_recommendations_binding_ready() and GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF['runtimeSha'] == GEORGIA_GALLERY_RETAINED \
        and not (GEORGIA_GALLERY_CODE_FILES & GEORGIA_RECOMMENDATIONS_CODE_FILES)


def georgia_gallery_identity(plan):
    return georgia_gallery_binding_ready() and isinstance(plan,dict) and plan.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE \
        and all(plan.get(key) == GEORGIA_GALLERY_EXACT_SOURCE_PROOF[key] for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime')) \
        and plan.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY and 'countAcceptance' not in plan


def georgia_gallery_plan(plan):
    return georgia_gallery_identity(plan) and isinstance(plan.get('runtimeFiles'),list) and len(plan['runtimeFiles']) == len(GEORGIA_GALLERY_CODE_FILES) \
        and all(isinstance(name,str) for name in plan['runtimeFiles']) and set(plan['runtimeFiles']) == GEORGIA_GALLERY_CODE_FILES


def georgia_gallery_receipt(receipt):
    return georgia_gallery_binding_ready() and isinstance(receipt,dict) and receipt.get('release') == GEORGIA_GALLERY_EXACT_SOURCE_PROOF['runtimeSha'] \
        and receipt.get('transition') == 'code-update' and receipt.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE \
        and receipt.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY and 'countAcceptance' not in receipt \
        and receipt.get('retainedRuntimeSha') == GEORGIA_GALLERY_RETAINED and receipt.get('retainedImageId') == GEORGIA_GALLERY_RETAINED_IMAGE


def georgia_gallery_pricing_passed(proof,plan):
    p=proof.get('georgiaLocalPricingProjection') if isinstance(proof,dict) else None
    return georgia_gallery_identity(plan) and isinstance(p,dict) and type(p.get('version')) is int and p['version'] == 1 \
        and p.get('kind') == 'georgia-gallery-pricing-projection-v1' and p.get('runtimeSha') == plan['runtimeSha'] \
        and p.get('retainedRuntime') == GEORGIA_GALLERY_RETAINED and p.get('reviewedManifestSha256') == GEORGIA_GALLERY_EXACT_SOURCE_PROOF['manifestSha256'] \
        and p.get('originalPricingFiles') == GEORGIA_GALLERY_PRICING_ORIGINALS \
        and all(p.get(key) is True for key in ('acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged',
            'koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved')) \
        and proof.get('protectedPricingPathsUnchanged') is False and proof.get('otherProtectedPricingPathsUnchanged') is True \
        and proof.get('runtimeSha') == plan['runtimeSha'] and proof.get('runtimeTree') == plan['runtimeTree'] \
        and proof.get('pricingRuntimeSha') == '64c6338e0db23c8999096bceefbf113c0136fe15' \
        and proof.get('pricingRuntimeTree') == 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3' \
        and proof.get('retainedPricingToServingDiffSha256') == GEORGIA_GALLERY_RETAINED_PRICING_DIFF and 'sharedPricingExportOnly' not in proof


def georgia_gallery_georgia_runtime_passed(value,plan):
    fields={'version','kind','runtimeSha','runtimeTree','reviewedManifestSha256','reportSha256','tests','passed','failures','cancelled','skipped','todo','testNames','budgetAliasPageApiCountsPassed','filterQueryMatrixPassed'}
    return georgia_gallery_plan(plan) and isinstance(value,dict) and set(value) == fields and type(value.get('version')) is int and value['version'] == 1 \
        and value.get('kind') == 'georgia-gallery-georgia-runtime-tests-v1' and value.get('runtimeSha') == plan['runtimeSha'] \
        and value.get('runtimeTree') == plan['runtimeTree'] and value.get('reviewedManifestSha256') == GEORGIA_GALLERY_EXACT_SOURCE_PROOF['manifestSha256'] \
        and isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) \
        and type(value.get('tests')) is int and value['tests'] == len(GEORGIA_FILTER_RUNTIME_TEST_NAMES) and value.get('passed') is True \
        and all(type(value.get(key)) is int and value[key] == 0 for key in ('failures','cancelled','skipped','todo')) \
        and value.get('testNames') == GEORGIA_FILTER_RUNTIME_TEST_NAMES \
        and value.get('budgetAliasPageApiCountsPassed') is True and value.get('filterQueryMatrixPassed') is True


def georgia_gallery_runtime_passed(value,plan):
    return georgia_gallery_plan(plan) and isinstance(value,dict) and type(value.get('version')) is int and value['version'] == 1 \
        and value.get('kind') == 'georgia-gallery-runtime-tests-v1' and value.get('runtimeSha') == plan['runtimeSha'] \
        and value.get('runtimeTree') == plan['runtimeTree'] and value.get('reviewedManifestSha256') == GEORGIA_GALLERY_EXACT_SOURCE_PROOF['manifestSha256'] \
        and isinstance(value.get('tapSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['tapSha256']) and value.get('passed') is True \
        and all(type(value.get(key)) is int and value[key] == 2 for key in ('tests','pass')) \
        and all(type(value.get(key)) is int and value[key] == 0 for key in ('fail','cancelled','skipped','todo')) \
        and value.get('testNames') == GEORGIA_GALLERY_RUNTIME_TEST_NAMES


def georgia_gallery_case_passed(row,width):
    return isinstance(row,dict) and row.get('width') == width and row.get('passed') is True \
        and row.get('photos') == 37 and row.get('updatedPhotos') == 41 and row.get('openedPhotos') == [31,37,41] \
        and row.get('modalTiles') == 37 and row.get('otherMarketPhotos') == 30 \
        and all(row.get(key) is True for key in ('nextAndPreviousWrap','cityAndCutPreserved','backForward','warmReload')) \
        and all(type(row.get(key)) is int and row[key] == 0 for key in ('pageErrors','externalRequests','apiRequests','httpFailures')) \
        and type(row.get('requestCount')) is int and 0 < row['requestCount'] <= 4096 \
        and type(row.get('imageRequests')) is int and 0 < row['imageRequests'] <= row['requestCount']


def georgia_gallery_fixture_passed(value,plan):
    return georgia_gallery_plan(plan) and isinstance(value,dict) and type(value.get('version')) is int and value['version'] == 1 \
        and value.get('kind') == 'georgia-gallery-fixtures-v1' and value.get('mode') == 'controlled-runtime-fixture' \
        and value.get('runtimeSha') == plan['runtimeSha'] and value.get('runtimeTree') == plan['runtimeTree'] \
        and value.get('reviewedManifestSha256') == GEORGIA_GALLERY_EXACT_SOURCE_PROOF['manifestSha256'] \
        and value.get('runtimeDirty') is False and value.get('passed') is True \
        and isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) \
        and value.get('viewports') == [390,1440] and value.get('sourceHashes') == GEORGIA_GALLERY_SOURCE_HASHES \
        and georgia_gallery_runtime_passed(value.get('runtimeProof'),plan) \
        and isinstance(value.get('cases'),list) and len(value['cases']) == 2 \
        and all(georgia_gallery_case_passed(row,(390,1440)[i]) for i,row in enumerate(value['cases'])) \
        and isinstance(value.get('screenshots'),list) and len(value['screenshots']) == 4 \
        and all(isinstance(row,dict) and row.get('name') == GEORGIA_GALLERY_SCREENSHOTS[i] and row.get('width') == (390,390,1440,1440)[i]
                and isinstance(row.get('sha256'),str) and re.fullmatch(r'[a-f0-9]{64}',row['sha256'])
                and type(row.get('bytes')) is int and 24 < row['bytes'] <= 8*1024**2 for i,row in enumerate(value['screenshots']))


def japan_drive_family_identity(plan):return japan_drive_identity(plan)
def japan_drive_family_plan(plan):return japan_drive_plan(plan)
def japan_drive_family_source(plan):return JAPAN_DRIVE_EXACT_SOURCE_PROOF

def japan_shared_links_family_identity(plan):return georgia_gallery_identity(plan) or japan_drive_identity(plan) or japan_shared_links_identity(plan)
def japan_shared_links_family_plan(plan):return georgia_gallery_plan(plan) or japan_drive_plan(plan) or japan_shared_links_plan(plan)
def japan_shared_links_family_source(plan):return GEORGIA_GALLERY_EXACT_SOURCE_PROOF if georgia_gallery_identity(plan) else JAPAN_DRIVE_EXACT_SOURCE_PROOF if japan_drive_identity(plan) else JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF

def georgia_recommendations_family_identity(plan):return georgia_gallery_identity(plan) or japan_drive_identity(plan) or georgia_recommendations_identity(plan)
def georgia_recommendations_family_plan(plan):return georgia_gallery_plan(plan) or japan_drive_plan(plan) or georgia_recommendations_plan(plan)
def georgia_recommendations_family_source(plan):return GEORGIA_GALLERY_EXACT_SOURCE_PROOF if georgia_gallery_identity(plan) else JAPAN_DRIVE_EXACT_SOURCE_PROOF if japan_drive_identity(plan) else GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF


def japan_drive_pricing_passed(proof,plan):
    p=proof.get('georgiaLocalPricingProjection') if isinstance(proof,dict) else None
    if not japan_drive_identity(plan) or not isinstance(p,dict):return False
    row=next(row for row in JAPAN_DRIVE_REVIEWED_FILES if row['path'] == JAPAN_DRIVE_CALCULATION_PATH)
    projection={'path':JAPAN_DRIVE_CALCULATION_PATH,'beforeSha256':row['beforeSha256'],'afterSha256':row['afterSha256'],
        'projectedSha256':JAPAN_DRIVE_CALCULATION_BEFORE_SHA256,'exactEdits':3,'field':'drive','scope':'japan_ajes_generic_fill_and_drive_provenance'}
    return type(p.get('version')) is int and p.get('version') == 1 and p.get('kind') == 'japan-drive-pricing-projection-v1' and p.get('runtimeSha') == plan['runtimeSha'] \
        and p.get('retainedRuntime') == JAPAN_DRIVE_RETAINED and p.get('reviewedManifestSha256') == JAPAN_DRIVE_EXACT_SOURCE_PROOF['manifestSha256'] \
        and p.get('unchangedPricingFiles') == JAPAN_DRIVE_PRICING_ORIGINALS and p.get('calculationProjection') == projection \
        and all(p.get(key) is True for key in ('formulasUnchanged','nonDriveCalculationBytesUnchanged','chinaPricingUnchanged',
            'koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','georgiaPricingUnchanged','acceptedEncyclopediaDataPreserved')) \
        and 'acceptedPricingPathsUnchanged' not in p and 'encyclopediaBytesPreserved' not in p \
        and proof.get('protectedPricingPathsUnchanged') is False and proof.get('otherProtectedPricingPathsUnchanged') is True \
        and proof.get('runtimeSha') == plan['runtimeSha'] and proof.get('runtimeTree') == plan['runtimeTree'] \
        and proof.get('pricingRuntimeSha') == '64c6338e0db23c8999096bceefbf113c0136fe15' \
        and proof.get('pricingRuntimeTree') == 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3' \
        and proof.get('retainedPricingToServingDiffSha256') == JAPAN_DRIVE_RETAINED_PRICING_DIFF and 'sharedPricingExportOnly' not in proof


def japan_drive_georgia_runtime_passed(value,plan):
    fields={'version','kind','runtimeSha','runtimeTree','reviewedManifestSha256','reportSha256','tests','passed','failures','cancelled','skipped','todo','testNames','budgetAliasPageApiCountsPassed','filterQueryMatrixPassed'}
    return japan_drive_plan(plan) and isinstance(value,dict) and set(value) == fields and type(value.get('version')) is int and value.get('version') == 1 \
        and value.get('kind') == 'japan-drive-georgia-runtime-tests-v1' and value.get('runtimeSha') == plan['runtimeSha'] \
        and value.get('runtimeTree') == plan['runtimeTree'] and value.get('reviewedManifestSha256') == JAPAN_DRIVE_EXACT_SOURCE_PROOF['manifestSha256'] \
        and isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) \
        and type(value.get('tests')) is int and value['tests'] == len(GEORGIA_FILTER_RUNTIME_TEST_NAMES) and value.get('passed') is True \
        and all(type(value.get(key)) is int and value[key] == 0 for key in ('failures','cancelled','skipped','todo')) \
        and value.get('testNames') == GEORGIA_FILTER_RUNTIME_TEST_NAMES \
        and value.get('budgetAliasPageApiCountsPassed') is True and value.get('filterQueryMatrixPassed') is True


def japan_drive_fixture_passed(value,plan):
    return japan_drive_family_plan(plan) and isinstance(value,dict) and type(value.get('version')) is int and value.get('version') == 1 and value.get('kind') == 'japan-drive-fixtures-v1' \
        and value.get('mode') == 'controlled-runtime-fixture' and value.get('runtimeSha') == plan['runtimeSha'] and value.get('runtimeTree') == plan['runtimeTree'] \
        and value.get('reviewedManifestSha256') == japan_drive_family_source(plan)['manifestSha256'] and value.get('runtimeDirty') is False \
        and value.get('passed') is True and isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) \
        and type(value.get('cases')) is int and value['cases'] == 6 and type(value.get('externalRequests')) is int and value['externalRequests'] == 0 \
        and value.get('viewports') == [390,1280] and value.get('classification') == {'cars':11,'awd':4,'fwd':3} \
        and value.get('caseObservations') == JAPAN_DRIVE_CASE_PROOFS \
        and isinstance(value.get('checks'),dict) and set(value['checks']) == set(JAPAN_DRIVE_FIXTURE_FLAGS) and all(value['checks'].get(k) is True for k in JAPAN_DRIVE_FIXTURE_FLAGS) \
        and isinstance(value.get('screenshots'),list) and len(value['screenshots']) == 2 \
        and all(isinstance(row,dict) and row.get('name') == JAPAN_DRIVE_SCREENSHOTS[i] and isinstance(row.get('sha256'),str)
                and re.fullmatch(r'[a-f0-9]{64}',row['sha256']) and type(row.get('bytes')) is int and row['bytes'] > 24
                and row.get('width') == (390,1280)[i] and type(row.get('height')) is int and 0 < row['height'] <= 16000
                and row.get('pngDecoded') is True for i,row in enumerate(value['screenshots']))


def japan_drive_catalog_url(drive):
    return 'https://avtocena.com/cars/japan?'+urlencode([('drive',drive),('sort','totalRub'),('city','Владивосток')])


def japan_drive_live_passed(report,plan,oracle_sha):
    try:
        digest=lambda value:isinstance(value,str) and re.fullmatch(r'[a-f0-9]{64}',value)
        checked=report.get('checkedAt');valid_time=isinstance(checked,str) and datetime.datetime.fromisoformat(checked.replace('Z','+00:00')).tzinfo is not None
        if not (japan_drive_family_identity(plan) and isinstance(report,dict) and type(report.get('version')) is int and report.get('version') == 1 and report.get('kind') == 'japan-drive-live-v1'
                and report.get('passed') is True and report.get('release') == plan['runtimeSha'] and report.get('nonce') == plan['nonce']
                and report.get('generationManifestSha256') == plan['generationManifestSha256'] and report.get('oracleSha256') == oracle_sha and digest(oracle_sha)
                and report.get('city') == 'Владивосток' and report.get('viewports') == [390,1280]
                and all(report.get(key) is True for key in JAPAN_DRIVE_LIVE_FLAGS)
                and isinstance(report.get('queries'),list) and len(report['queries']) == 2):return False
        for i,row in enumerate(report['queries']):
            if not (isinstance(row,dict) and row.get('drive') == ('awd','fwd')[i] and row.get('url') == japan_drive_catalog_url(row['drive'])
                    and row.get('passed') is True and type(row.get('rows')) is int and 0 < row['rows'] <= 24 and digest(row.get('idsSha256'))
                    and row.get('sourceState') == 'source_incomplete' and row.get('sourceScopeComplete') is False
                    and type(row.get('hasMore')) is bool and 'total' in row and row['total'] is None):return False
        observations=report.get('browserObservations')
        if not isinstance(observations,list) or len(observations) != 6:return False
        for i,row in enumerate(observations):
            drive='awd' if i < 2 or i >= 4 else 'fwd';query=report['queries'][0 if drive == 'awd' else 1]
            if not (isinstance(row,dict) and row.get('label') == ('awd' if i < 2 else 'fwd' if i < 4 else 'back')
                    and row.get('width') == (390,1280)[i%2] and row.get('drive') == drive and type(row.get('rows')) is int and row['rows'] == query['rows']
                    and row.get('idsSha256') == query['idsSha256'] and row.get('countStatus') in ('stale','bounded','source','partial','pending')):return False
        return valid_time and all(type(report.get(key)) is int and report[key] == 0 for key in ('productionMutations','directSupplierApiRequests','unexpectedRequests')) \
            and type(report.get('apiRequests')) is int and 4 <= report['apiRequests'] <= 20 \
            and type(report.get('siteRequests')) is int and report['apiRequests'] <= report['siteRequests'] <= 240 \
            and type(report.get('elapsedMs')) in (int,float) and math.isfinite(report['elapsedMs']) and 0 <= report['elapsedMs'] <= 180000
    except (ReleaseError,KeyError,TypeError,ValueError,AttributeError):return False


def georgia_profile_source(plan):
    if georgia_gallery_identity(plan):return GEORGIA_GALLERY_EXACT_SOURCE_PROOF
    if japan_drive_identity(plan):return JAPAN_DRIVE_EXACT_SOURCE_PROOF
    if georgia_recommendations_identity(plan):return GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF
    if japan_shared_links_identity(plan):return JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF
    if georgia_filter_identity(plan):return GEORGIA_FILTER_EXACT_SOURCE_PROOF
    if georgia_ui_identity(plan):return GEORGIA_UI_EXACT_SOURCE_PROOF
    return GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF if georgia_presentation_identity(plan) else GEORGIA_LOCAL_EXACT_SOURCE_PROOF


def georgia_profile_retained_image(plan):
    if georgia_gallery_identity(plan):return GEORGIA_GALLERY_RETAINED_IMAGE
    if japan_drive_identity(plan):return JAPAN_DRIVE_RETAINED_IMAGE
    if georgia_recommendations_identity(plan):return GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE
    if japan_shared_links_identity(plan):return JAPAN_SHARED_LINKS_RETAINED_IMAGE
    if georgia_filter_identity(plan):return GEORGIA_FILTER_RETAINED_IMAGE
    if georgia_ui_identity(plan):return GEORGIA_UI_RETAINED_IMAGE
    return GEORGIA_PRESENTATION_RETAINED_IMAGE if georgia_presentation_identity(plan) else GEORGIA_LOCAL_RETAINED_IMAGE


def georgia_receipt_identity(receipt):
    if georgia_gallery_receipt(receipt):return True
    if japan_drive_receipt(receipt):return True
    if georgia_recommendations_receipt(receipt):return True
    if japan_shared_links_receipt(receipt):return True
    if isinstance(receipt,dict) and receipt.get('release') == GEORGIA_FILTER_EXACT_SOURCE_PROOF['runtimeSha']:
        return georgia_filter_binding_ready() and receipt.get('transition') == 'code-update' \
            and receipt.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE and receipt.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY \
            and 'countAcceptance' not in receipt and receipt.get('retainedRuntimeSha') == GEORGIA_FILTER_RETAINED \
            and receipt.get('retainedImageId') == GEORGIA_FILTER_RETAINED_IMAGE
    if isinstance(receipt,dict) and receipt.get('release') == GEORGIA_UI_EXACT_SOURCE_PROOF['runtimeSha']:
        return georgia_ui_binding_ready() and receipt.get('transition') == 'code-update' \
            and receipt.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE and receipt.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY \
            and 'countAcceptance' not in receipt and receipt.get('retainedRuntimeSha') == GEORGIA_UI_RETAINED \
            and receipt.get('retainedImageId') == GEORGIA_UI_RETAINED_IMAGE
    presentation=isinstance(receipt,dict) and receipt.get('release') == GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF['runtimeSha']
    proof=GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF if presentation else GEORGIA_LOCAL_EXACT_SOURCE_PROOF
    image=GEORGIA_PRESENTATION_RETAINED_IMAGE if presentation else GEORGIA_LOCAL_RETAINED_IMAGE
    return (georgia_presentation_binding_ready() if presentation else georgia_local_binding_ready()) \
        and isinstance(receipt,dict) and receipt.get('transition') == 'code-update' and receipt.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE \
        and receipt.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY and 'countAcceptance' not in receipt \
        and receipt.get('release') == proof['runtimeSha'] and receipt.get('retainedRuntimeSha') == proof['retainedRuntime'] \
        and receipt.get('retainedImageId') == image


def georgia_local_binding_ready():
    proof, rows = GEORGIA_LOCAL_EXACT_SOURCE_PROOF, GEORGIA_LOCAL_REVIEWED_FILES
    if not (isinstance(proof, dict) and set(proof) == {'version','kind','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','manifestSha256','files'}
            and proof.get('version') == 1 and proof.get('kind') == 'catalog-georgia-local-source-v1'
            and proof.get('retainedRuntime') == GEORGIA_LOCAL_RETAINED and isinstance(GEORGIA_LOCAL_RETAINED_IMAGE,str)
            and re.fullmatch(r'sha256:[a-f0-9]{64}',GEORGIA_LOCAL_RETAINED_IMAGE) and type(proof.get('files')) is int
            and proof['files'] > 0 and len(rows) == proof['files'] and len(GEORGIA_LOCAL_CODE_FILES) == len(rows)
            and GEORGIA_LOCAL_REQUIRED_FILES <= GEORGIA_LOCAL_CODE_FILES
            and all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha','runtimeTree'))
            and proof['runtimeSha'] != GEORGIA_LOCAL_RETAINED
            and all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256','manifestSha256'))):
        return False
    for row in rows:
        if not (isinstance(row,dict) and set(row) == {'path','beforeMode','afterMode','beforeSha256','afterSha256'}
                and isinstance(row.get('path'),str) and row['path'] and not row['path'].startswith('/')
                and not re.search(r'[\x00-\x1f\x7f\\]',row['path']) and all(part not in ('','.','..') for part in row['path'].split('/'))):
            return False
        for prefix in ('before','after'):
            if not ((row[prefix+'Mode'] is None and row[prefix+'Sha256'] is None) or
                    row[prefix+'Mode'] in ('100644','100755') and isinstance(row[prefix+'Sha256'],str)
                    and re.fullmatch(r'[a-f0-9]{64}',row[prefix+'Sha256'])):
                return False
        if row['beforeMode'] == row['afterMode'] and row['beforeSha256'] == row['afterSha256']:
            return False
    return [row['path'] for row in rows] == sorted(GEORGIA_LOCAL_CODE_FILES) and sha(json.dumps(rows,separators=(',',':')).encode()) == proof['manifestSha256']


def georgia_local_identity(plan):
    if georgia_gallery_identity(plan):return True
    if japan_drive_identity(plan):return True
    if georgia_recommendations_identity(plan):return True
    if japan_shared_links_identity(plan):return True
    if georgia_filter_identity(plan):return True
    if georgia_ui_identity(plan):return True
    if georgia_presentation_identity(plan):return True
    return georgia_local_binding_ready() and isinstance(plan,dict) and plan.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE and \
        plan.get('retainedRuntime') == GEORGIA_LOCAL_RETAINED and all(plan.get(key) == GEORGIA_LOCAL_EXACT_SOURCE_PROOF[key]
            for key in ('runtimeSha','runtimeTree','runtimeDiffSha256')) and \
        plan.get('acceptancePolicy') == GEORGIA_LOCAL_TIMING_POLICY and 'countAcceptance' not in plan


def georgia_local_plan(plan):
    if georgia_gallery_identity(plan):return georgia_gallery_plan(plan)
    if japan_drive_identity(plan):return japan_drive_plan(plan)
    if georgia_recommendations_identity(plan):return georgia_recommendations_plan(plan)
    if japan_shared_links_identity(plan):return japan_shared_links_plan(plan)
    if georgia_filter_identity(plan):return georgia_filter_plan(plan)
    if georgia_ui_identity(plan):return georgia_ui_plan(plan)
    if georgia_presentation_identity(plan):return georgia_presentation_plan(plan)
    return georgia_local_identity(plan) and isinstance(plan.get('runtimeFiles'),list) and \
        len(plan['runtimeFiles']) == len(GEORGIA_LOCAL_CODE_FILES) and all(isinstance(name,str) for name in plan['runtimeFiles']) and \
        set(plan['runtimeFiles']) == GEORGIA_LOCAL_CODE_FILES


def georgia_observed_timing(plan):
    return code_update(plan) and georgia_local_identity(plan)


def georgia_timing_fields(value):
    return isinstance(value,dict) and value.get('timingPolicy') == GEORGIA_LOCAL_TIMING_POLICY and \
        value.get('speedGateRequired') is False and 'speedPassed' in value and value['speedPassed'] is None and \
        value.get('timingObserved') is True


def checked_georgia_target(value):
    need(isinstance(value,dict) and set(value) == {'generationId','manifestSha256'} and
         isinstance(value.get('generationId'),str) and re.fullmatch(r'gen_georgia_[1-9][0-9]*_[1-9][0-9]*',value['generationId']) and
         isinstance(value.get('manifestSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['manifestSha256']), 'georgia_target')
    return dict(value)


def checked_georgia_public_row(row,target):
    # The exact runtime publicOffer DTO removes sourceId. Its remaining public
    # lot key and stable hash still bind it to exactly one of the two providers.
    need(isinstance(row,dict) and row.get('market') == 'georgia' and row.get('offerType') == 'fixed'
         and isinstance(row.get('id'),str) and re.fullmatch(r'[a-f0-9]{24}',row['id'])
         and isinstance(row.get('sourceOfferId'),str) and re.fullmatch(r'[0-9]+',row['sourceOfferId']), 'georgia_candidate_admission')
    matches=[source for source in ('autopapa_georgia_open','myauto_georgia_list')
             if row['id'] == sha((source+':'+row['sourceOfferId']).encode())[:24]]
    need(len(matches) == 1 and ('sourceId' not in row or row['sourceId'] == matches[0])
         and type(row.get('year')) is int and row['year'] >= 2015
         and isinstance(row.get('preparedGeorgiaSelection'),dict)
         and row['preparedGeorgiaSelection'].get('generationId') == target['generationId']
         and row['preparedGeorgiaSelection'].get('city') == 'Красноярск', 'georgia_candidate_admission')
    return row


def georgia_local_source_passed(value,plan):
    exact=georgia_profile_source(plan)
    return georgia_local_plan(plan) and isinstance(value,dict) and set(value) == set(exact) and all(
        type(value[key]) is type(expected) and value[key] == expected for key,expected in exact.items())


def georgia_local_fixture_passed(value,plan):
    names=[str(width)+'-'+kind+'.png' for width in (390,1440) for kind in ('catalog','detail')]
    return georgia_local_plan(plan) and isinstance(value,dict) and value.get('version') == 1 and \
        value.get('kind') == 'georgia-local-fixtures-v1' and value.get('mode') == 'controlled-runtime-fixture' and value.get('runtimeSha') == plan.get('runtimeSha') and value.get('runtimeTree') == plan.get('runtimeTree') and \
        value.get('reviewedManifestSha256') == georgia_profile_source(plan)['manifestSha256'] and value.get('passed') is True and \
        isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) and value.get('cases') == 6 and \
        (not (georgia_recommendations_identity(plan) or japan_shared_links_family_identity(plan) or georgia_ui_identity(plan)) or all(value.get(key) is True for key in GEORGIA_UI_FIXTURE_FLAGS)) and \
        (not georgia_filter_identity(plan) or georgia_filter_fixture_passed(value,plan)) and \
        (not japan_shared_links_family_identity(plan) or japan_shared_links_fixture_passed(value.get('japanSharedLinksFixtures'),plan)
         and (georgia_gallery_georgia_runtime_passed(value.get('filterRuntimeProof'),plan) if georgia_gallery_identity(plan) else japan_drive_georgia_runtime_passed(value.get('filterRuntimeProof'),plan) if japan_drive_identity(plan) else japan_shared_links_georgia_runtime_passed(value.get('filterRuntimeProof'),plan))
         and all(value.get(key) is True for key in GEORGIA_FILTER_FIXTURE_FLAGS)) and \
        (not japan_drive_family_identity(plan) or japan_drive_fixture_passed(value.get('japanDriveFixtures'),plan)) and \
        (not georgia_recommendations_identity(plan) or georgia_recommendations_japan_fixture_passed(value.get('japanSharedLinksFixtures'),plan)
         and georgia_recommendations_georgia_runtime_passed(value.get('filterRuntimeProof'),plan)
         and georgia_recommendations_fixture_passed(value.get('recommendationFixtures'),plan)
         and all(value.get(key) is True for key in GEORGIA_FILTER_FIXTURE_FLAGS)) and \
        (not georgia_gallery_identity(plan) or georgia_gallery_fixture_passed(value.get('galleryFixtures'),plan)) and \
        (not (georgia_gallery_identity(plan) or japan_drive_family_identity(plan)) or georgia_recommendations_fixture_passed(value.get('recommendationFixtures'),plan)) and \
        isinstance(value.get('screenshots'),list) and len(value['screenshots']) == 4 and all(isinstance(row,dict) and row.get('name') == names[index] and
            isinstance(row.get('sha256'),str) and re.fullmatch(r'[a-f0-9]{64}',row['sha256']) and type(row.get('bytes')) is int and row['bytes'] > 24
            for index,row in enumerate(value['screenshots']))



def checked_georgia_provider_preserving_source(source,manifest):
    """Verify a completed assembly without relabelling retained MyAuto as fresh.

    The AutoPapa traversal and the immutable published baseline have separate
    proofs. This path grants no upstream completeness or withdrawal authority
    for MyAuto and does not change the existing two-complete-provider schema.
    """
    natural=lambda value:type(value) is int and 0 <= value <= 9007199254740991
    positive=lambda value:natural(value) and value > 0
    digest=lambda value:isinstance(value,str) and re.fullmatch(r'[a-f0-9]{64}',value)
    def instant(value):
        if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z',value):return False
        try:datetime.datetime.fromisoformat(value.replace('Z','+00:00'));return True
        except ValueError:return False
    def owner(value):
        return isinstance(value,dict) and set(value) == {'runId','attempt','revision'} and all(
            isinstance(value.get(key),str) and re.fullmatch(r'[1-9][0-9]*',value[key]) for key in ('runId','attempt')) and \
            isinstance(value.get('revision'),str) and re.fullmatch(r'[a-f0-9]{40}',value['revision'])
    ids=['autopapa_georgia_open','myauto_georgia_list']
    fields={'version','kind','market','sourceRoot','collection','sourceCollectionSha','sourceStartedAt','sourceObservedAt',
            'sourceFinishedAt','sourceCount','totalPageCount','assemblyComplete','captureComplete','marketCoverageComplete',
            'requiredSourceIds','freshSourceIds','providerReferences','providers','retainedBaseline','paginationProof',
            'publicationAuthority','withdrawalAuthority','sourceIdentity'}
    need(isinstance(source,dict) and set(source) == fields and type(source.get('version')) is int and source['version'] == 2
         and source.get('kind') == 'georgia-provider-preserving-source-v2' and source.get('market') == 'georgia'
         and owner(source.get('sourceIdentity')) and source.get('assemblyComplete') is True
         and source.get('captureComplete') is False and source.get('marketCoverageComplete') is False
         and source.get('publicationAuthority') is False and source.get('withdrawalAuthority') is False
         and source.get('requiredSourceIds') == ids and source.get('freshSourceIds') == ids[:1], 'georgia_preserving_source')
    identity=source['sourceIdentity'];root='catalog/market-rebuild/v1/georgia/runs/'+identity['runId']+'/'+identity['attempt']+'/source/'
    collection=source.get('collection')
    need(source['sourceRoot'] == root and isinstance(collection,dict) and set(collection) == {'key','bytes','sha256'}
         and collection.get('key') == root+'collection.json' and positive(collection.get('bytes'))
         and digest(collection.get('sha256')) and source['sourceCollectionSha'] == collection['sha256'], 'georgia_preserving_collection')
    providers=source['providers'];references=source['providerReferences']
    need(isinstance(providers,list) and len(providers) == 2 and all(isinstance(row,dict) for row in providers)
         and isinstance(references,list) and len(references) == 1 and isinstance(references[0],dict), 'georgia_preserving_providers')
    fresh,retained=providers;reference=references[0];reference_owner=reference.get('identity')
    need(set(reference) == {'sourceId','identity','sourceRoot','collectionSha256'} and reference.get('sourceId') == ids[0]
         and owner(reference_owner) and digest(reference.get('collectionSha256')), 'georgia_preserving_reference')
    provider_root='catalog/market-rebuild/v1/georgia/runs/'+reference_owner['runId']+'/'+reference_owner['attempt']+'/source/providers/'+ids[0]+'/'
    need(reference.get('sourceRoot') == provider_root and provider_root != root and fresh.get('providerReference') == reference,
         'georgia_preserving_reference')
    proof=fresh.get('paginationProof')
    need(fresh.get('sourceId') == ids[0] and fresh.get('status') == 'captured_complete'
         and natural(fresh.get('sourceCount')) and natural(fresh.get('rawRows')) and positive(fresh.get('pageCount'))
         and isinstance(proof,dict) and type(proof.get('version')) is int and proof['version'] == 1
         and proof.get('kind') in ('autopapa-observed-next-chain-proof-v1','autopapa-observed-next-chain-proof-v2')
         and digest(proof.get('scopeSha256')) and proof.get('pageCount') == fresh['pageCount']
         and proof.get('rawRows') == fresh['rawRows'] and proof.get('uniqueSourceIds') == fresh['sourceCount']
         and natural(proof.get('duplicateRows')) and proof['rawRows'] == proof['uniqueSourceIds']+proof['duplicateRows']
         and type(proof.get('firstPage')) is int and proof['firstPage'] == 1 and proof.get('terminalPage') == fresh['pageCount']
         and digest(proof.get('terminalReceiptSha256'))
         and all(proof.get(key) is True for key in ('fixedRequestScope','continuousObservedNext','terminalPagerProven','allCanonicalRowsAccountedFor'))
         and proof.get('canonicalSelection') == 'latest_source_observation' and proof.get('upstreamAtomicSnapshot') is False,
         'georgia_preserving_fresh_proof')
    if proof['kind'].endswith('-v2'):
        need(all(proof.get(key) is True for key in ('fixedRequestScope','continuousObservedNext','terminalPagerProven','terminalReachedAllAdvertisedPages'))
             and type(proof.get('firstPage')) is int and proof['firstPage'] == 1
             and proof.get('terminalPage') == proof['pageCount'] and positive(proof.get('requestCount'))
             and proof['requestCount'] >= proof['pageCount'] and positive(proof.get('highestAdvertisedPage'))
             and proof['highestAdvertisedPage'] <= proof['pageCount'], 'georgia_preserving_terminal')
    need(all(instant(fresh.get(key)) for key in ('sourceStartedAt','sourceObservedAt','sourceFinishedAt'))
         and fresh['sourceStartedAt'] <= fresh['sourceObservedAt'] <= fresh['sourceFinishedAt'], 'georgia_preserving_fresh_time')
    baseline=source['retainedBaseline']
    baseline_fields={'version','kind','sourceId','rowCount','snapshotUpdatedAt','sourceObservedAt','availability',
                     'publishedManifestSha256','publishedMarketEntrySha256','retainedRowsSha256','objectInventorySha256',
                     'objectCount','verifiedAt','upstreamComplete','storageReadbackVerified'}
    need(isinstance(baseline,dict) and set(baseline) == baseline_fields and type(baseline.get('version')) is int and baseline['version'] == 1
         and baseline.get('kind') == 'georgia-retained-published-provider-v1' and baseline.get('sourceId') == ids[1]
         and natural(baseline.get('rowCount')) and positive(baseline.get('objectCount')) and instant(baseline.get('verifiedAt'))
         and baseline.get('upstreamComplete') is False and baseline.get('storageReadbackVerified') is True
         and all(digest(baseline.get(key)) for key in ('publishedManifestSha256','retainedRowsSha256','objectInventorySha256')),
         'georgia_preserving_baseline')
    observed=baseline['sourceObservedAt'];snapshot=baseline['snapshotUpdatedAt']
    need(observed is None or instant(observed) and observed <= baseline['verifiedAt'], 'georgia_preserving_retained_time')
    if baseline['availability'] == 'published_provider_available':
        need(baseline['rowCount'] > 0 and instant(snapshot) and digest(baseline['publishedMarketEntrySha256']), 'georgia_preserving_baseline_available')
    else:
        need(baseline['rowCount'] == 0 and observed is None and baseline['retainedRowsSha256'] == sha(b'[]'), 'georgia_preserving_baseline_empty')
        if baseline['availability'] == 'published_provider_empty':
            need(instant(snapshot) and digest(baseline['publishedMarketEntrySha256']), 'georgia_preserving_baseline_empty')
        else:
            need(baseline['availability'] == 'published_georgia_absent' and snapshot is None and baseline['publishedMarketEntrySha256'] is None,
                 'georgia_preserving_baseline_absent')
    need(snapshot is None or snapshot <= baseline['verifiedAt'], 'georgia_preserving_retained_time')
    baseline_sha=sha(json_bytes(baseline))
    need(set(retained) == {'sourceId','status','sourceCount','rawRows','pageCount','paginationProof','sourceObservedAt','snapshotUpdatedAt','baselineSha256'}
         and retained.get('sourceId') == ids[1] and retained.get('status') == 'retained_previous'
         and natural(retained.get('sourceCount')) and retained['sourceCount'] == baseline['rowCount']
         and retained.get('rawRows') is None and retained.get('pageCount') is None and retained.get('paginationProof') is None
         and retained.get('sourceObservedAt') == observed and retained.get('snapshotUpdatedAt') == snapshot
         and retained.get('baselineSha256') == baseline_sha, 'georgia_preserving_retained_binding')
    assembly=source['paginationProof']
    need(isinstance(assembly,dict) and set(assembly) == {'version','kind','freshProviderProofSha256','retainedBaselineSha256','sourceCount'}
         and type(assembly.get('version')) is int and assembly['version'] == 2 and assembly.get('kind') == 'georgia-provider-preserving-proof-v2'
         and assembly.get('freshProviderProofSha256') == sha(json_bytes(proof)) and assembly.get('retainedBaselineSha256') == baseline_sha
         and natural(source['sourceCount']) and source['sourceCount'] == fresh['sourceCount']+baseline['rowCount']
         and source['sourceCount'] == manifest['sourceRows'] and assembly.get('sourceCount') == source['sourceCount']
         and source.get('totalPageCount') == fresh['pageCount'], 'georgia_preserving_reconciliation')
    need(all(instant(manifest.get(key)) for key in ('sourceObservedAt','pricingAsOf'))
         and all(source[key] == fresh[key] for key in ('sourceStartedAt','sourceObservedAt','sourceFinishedAt'))
         and source['sourceObservedAt'] == manifest['sourceObservedAt'] and source['sourceFinishedAt'] <= manifest['pricingAsOf']
         and baseline['verifiedAt'] <= manifest['pricingAsOf'], 'georgia_preserving_time')
    reconciliation=manifest.get('reconciliation')
    need(isinstance(reconciliation,dict) and reconciliation.get('assemblyComplete') is True
         and natural(reconciliation.get('retainedInputRows')) and reconciliation['retainedInputRows'] == retained['sourceCount']
         and natural(reconciliation.get('sourceRawRows')) and reconciliation['sourceRawRows'] == fresh['rawRows'],
         'georgia_preserving_reconciliation')
    return source


def checked_georgia_field_enrichment(manifest,target):
    """Validate only the explicit saved-field derivative and inherited evidence.
    This metadata does not authorize source, pricing, host or pointer writes.
    The serving files still pass the complete original manifest checks."""
    target=checked_georgia_target(target)
    digest=lambda value:isinstance(value,str) and re.fullmatch(r'[a-f0-9]{64}',value)
    generation=lambda value:isinstance(value,str) and re.fullmatch(r'gen_georgia_[1-9]\d*_[1-9]\d*',value)
    fields={'version','kind','parent','evidence','sourceDescriptorSha256','providerCollectionSha256','policy','inheritedPresentation',
            'monetaryFieldsPreserved','cityLedgersPreserved','sourceAndPricingDatesPreserved','galleriesPreserved','pricingInputsPreserved'}
    need(isinstance(manifest,dict) and isinstance(manifest.get('fieldEnrichment'),dict),'georgia_field_manifest')
    value=manifest['fieldEnrichment'];parent=value.get('parent');files=manifest.get('files');source=manifest.get('source')
    need(set(value) == fields and type(value.get('version')) is int and value['version'] == 1
         and value.get('kind') == 'georgia-saved-field-derivative-v1'
         and value.get('policy') == 'fill_missing_preserve_existing_v1'
         and all(value.get(key) is True for key in ('monetaryFieldsPreserved','cityLedgersPreserved','sourceAndPricingDatesPreserved',
                                                   'galleriesPreserved','pricingInputsPreserved')),
         'georgia_field_manifest')
    need(isinstance(parent,dict) and set(parent) == {'generationId','manifestSha256','receiptSha256'}
         and generation(parent.get('generationId')) and parent['generationId'] != target['generationId']
         and digest(parent.get('manifestSha256')) and parent['manifestSha256'] != target['manifestSha256']
         and digest(parent.get('receiptSha256')),'georgia_field_parent')
    need(isinstance(files,dict) and isinstance(files.get('source'),dict) and isinstance(files.get('fieldEnrichment'),dict)
         and value.get('evidence') == files['fieldEnrichment'] and files['fieldEnrichment'].get('name') == 'FIELD_ENRICHMENT.json'
         and digest(value.get('sourceDescriptorSha256')) and value['sourceDescriptorSha256'] == files['source'].get('sha256')
         and isinstance(source,dict) and source.get('version') == 2 and source.get('kind') == 'georgia-provider-preserving-source-v2'
         and isinstance(source.get('providerReferences'),list) and len(source['providerReferences']) == 1
         and isinstance(source['providerReferences'][0],dict)
         and source['providerReferences'][0].get('sourceId') == 'autopapa_georgia_open'
         and digest(value.get('providerCollectionSha256'))
         and value['providerCollectionSha256'] == source['providerReferences'][0].get('collectionSha256'),
         'georgia_field_source')
    inherited=value['inheritedPresentation'];presentation=manifest.get('presentationEnrichment')
    if presentation is None:
        need(inherited is None,'georgia_field_inherited_absent')
    else:
        expected={'generationId','manifestSha256','enrichmentSha256','evidence'}
        if 'gallerySource' in files:expected.add('gallerySource')
        if 'retainedGallerySource' in files:expected.add('retainedGallerySource')
        need(isinstance(inherited,dict) and set(inherited) == expected
             and inherited.get('generationId') == parent['generationId'] and inherited.get('manifestSha256') == parent['manifestSha256']
             and inherited.get('enrichmentSha256') == sha(json_bytes(presentation))
             and inherited.get('evidence') == files.get('presentation')
             and all(inherited.get(key) == files[key] for key in ('gallerySource','retainedGallerySource') if key in files),
             'georgia_field_inherited_binding')
    return value


def checked_georgia_gallery_repair_enrichment(manifest,target):
    """Bind the one reviewed two-level gallery repair. Its private raw replay and
    reverse bridges are checked by the controller before host mutation. This
    metadata check does not create that proof or permit a new repair chain.
    """
    target=checked_georgia_target(target)
    natural=lambda value:type(value) is int and 0 <= value <= 9007199254740991
    fields={'version','kind','parent','evidence','photoSource','coverage','fieldParent','fieldGenerationId','fieldEvidence',
            'inheritedFieldSha256','inheritedPresentationSha256','parentGalleryEvidenceSha256','selectionPlanSha256',
            'allNonImageFieldsPreserved','pricingInputsPreserved','sourceAndPricingDatesPreserved'}
    value=manifest.get('galleryEnrichment');files=manifest.get('files');field=manifest.get('fieldEnrichment')
    need(isinstance(value,dict) and set(value) == fields and type(value.get('version')) is int and value['version'] == 2
         and value.get('kind') == 'georgia-saved-gallery-repair-v2'
         and all(value.get(key) is True for key in ('allNonImageFieldsPreserved','pricingInputsPreserved','sourceAndPricingDatesPreserved'))
         and isinstance(field,dict) and field.get('kind') == 'georgia-saved-field-derivative-v1', 'georgia_gallery_repair_manifest')
    expected_parent={'generationId': 'gen_georgia_48010990342_1', 'manifestSha256': '88666e2e2bbeaa37a0468e907d291f0fc6e34e17d93136809459d60c61d67171', 'sourceObservedAt': '2026-12-06T10:42:25.698Z', 'pricingAsOf': '2026-12-06T11:22:14.100Z', 'sourceRoot': 'catalog/market-rebuild/v1/georgia/runs/47640686836/1/source/', 'receiptSha256': '16c812470afed747041867124f55195afee38a792228b710f4c8cc2a0eceee32', 'runtimeSha': '1d5bb7455c162a65bf06e1b20f392122badfad66', 'sourceReceiptSha256': '529c79fba5114414338da3631f606d58eeda453a450761ed081592bc35e2250a', 'owner': {'runId': '48010990342', 'attempt': '1', 'revision': '57ccc2d505d9423cff6b5e3b68da866279ff119b'}}
    expected_field={'generationId': 'gen_georgia_47780624586_1', 'manifestSha256': '017f9130f93045f906c19f486704bf27b7d8332f34c31102a817c93873a07910', 'sourceObservedAt': '2026-12-06T10:42:25.698Z', 'pricingAsOf': '2026-12-06T11:22:14.100Z', 'sourceRoot': 'catalog/market-rebuild/v1/georgia/runs/47640686836/1/source/', 'receiptSha256': 'f87b1f973bfd140335a44738f4a3992e86efb6dfdc3aee1b150c4d71e1e2e837', 'runtimeSha': '1d5bb7455c162a65bf06e1b20f392122badfad66', 'sourceReceiptSha256': '529c79fba5114414338da3631f606d58eeda453a450761ed081592bc35e2250a', 'owner': {'runId': '47780624586', 'attempt': '1', 'revision': 'b35cc2540896c611a73b2a8648cdbd39cf2761cf'}}
    parent=value.get('parent')
    need(parent == expected_parent and value.get('fieldParent') == expected_field
         and value.get('fieldGenerationId') == expected_field['generationId']
         and target['generationId'] not in (parent['generationId'],expected_field['generationId'])
         and target['manifestSha256'] not in (parent['manifestSha256'],expected_field['manifestSha256'])
         and parent['sourceObservedAt'] == manifest.get('sourceObservedAt') and parent['pricingAsOf'] == manifest.get('pricingAsOf')
         and parent['runtimeSha'] == manifest.get('pricingRuntimeSha')
         and isinstance(manifest.get('source'),dict) and parent['sourceRoot'] == manifest['source'].get('sourceRoot')
         and parent['sourceReceiptSha256'] == manifest['source'].get('sourceCollectionSha'), 'georgia_gallery_repair_parent')
    photo={'name':'PHOTO_GALLERY_SOURCE.ndjson','bytes':1011436886,
           'sha256':'d4d0fa8af957256c12d7103f71551769f40fad4b54d6cc43fa29876d25c0f26a'}
    need(isinstance(files,dict) and isinstance(files.get('galleryEnrichment'),dict)
         and value.get('evidence') == files['galleryEnrichment'] and files['galleryEnrichment'].get('name') == 'GALLERY_ENRICHMENT.json'
         and value.get('photoSource') == files.get('photoGallerySource') == photo
         and value.get('fieldEvidence') == files.get('fieldEnrichment') == field.get('evidence')
         and value.get('inheritedFieldSha256') == sha(json_bytes(field))
         and value.get('inheritedPresentationSha256') == sha(json_bytes(manifest.get('presentationEnrichment')))
         and value.get('parentGalleryEvidenceSha256') == '54622d771aa006e25f96596522b639c31166e7eee96e162a3d2ecf342fe8b1fa'
         and value.get('selectionPlanSha256') == '7dd967c41ec6303d8d7549af6ef8cae28d9ff33436adfd4ca77cee07ec9dfa9f',
         'georgia_gallery_repair_inherited_binding')
    coverage=value.get('coverage')
    counts={'eligibleRows','attemptedRows','completeRows','unavailableRows','transportFailureRows','challengeRows','httpFailureRows',
            'parseFailureRows','unattemptedRows',
            'changedRows','retainedRows','images'}
    need(isinstance(coverage,dict) and set(coverage) == counts | {'fullCensus','galleryCoverageComplete'}
         and all(natural(coverage.get(key)) for key in counts)
         and coverage['eligibleRows'] <= manifest['sourceRows']
         and coverage['attemptedRows']+coverage['unattemptedRows'] == coverage['eligibleRows']
         and sum(coverage[key] for key in ('completeRows','unavailableRows','transportFailureRows','challengeRows','httpFailureRows','parseFailureRows')) == coverage['attemptedRows']
         and coverage['retainedRows'] == coverage['eligibleRows']-coverage['completeRows']
         and coverage['changedRows'] <= coverage['completeRows'] <= coverage['images']
         and type(coverage['fullCensus']) is bool and (not coverage['fullCensus'] or coverage['attemptedRows'] == coverage['eligibleRows'])
         and coverage['galleryCoverageComplete'] is (coverage['fullCensus'] and coverage['completeRows'] == coverage['eligibleRows']),
         'georgia_gallery_repair_coverage')
    need(manifest.get('sourceRows') == 14600 and manifest.get('rows') == 14600
         and coverage['eligibleRows'] == 14600 and coverage['attemptedRows'] == 14600
         and coverage['completeRows'] == 14577 and coverage['images'] == 210279
         and coverage['parseFailureRows'] == 13 and coverage['httpFailureRows'] == 10
         and coverage['retainedRows'] == 23 and coverage['fullCensus'] is True
         and coverage['galleryCoverageComplete'] is False, 'georgia_gallery_repair_reviewed_coverage')
    return value


def checked_georgia_gallery_enrichment(manifest,target):
    """Admit the explicit photo derivative without rebasing its FIELD evidence.
    The controller verifies the raw journal and reversible FIELD bridge before
    installation. This serving-metadata gate binds that proof to its exact
    historical FIELD parent; it neither restores raw data nor authorizes writes.
    """
    if isinstance(manifest.get('galleryEnrichment'),dict) and manifest['galleryEnrichment'].get('kind') == 'georgia-saved-gallery-repair-v2':
        return checked_georgia_gallery_repair_enrichment(manifest,target)
    target=checked_georgia_target(target)
    digest=lambda value:isinstance(value,str) and re.fullmatch(r'[a-f0-9]{64}',value)
    natural=lambda value:type(value) is int and 0 <= value <= 9007199254740991
    fields={'version','kind','parent','evidence','photoSource','coverage','fieldGenerationId','fieldEvidence',
            'inheritedFieldSha256','inheritedPresentationSha256','allNonImageFieldsPreserved',
            'pricingInputsPreserved','sourceAndPricingDatesPreserved'}
    value=manifest.get('galleryEnrichment');files=manifest.get('files');field=manifest.get('fieldEnrichment')
    need(isinstance(value,dict) and set(value) == fields and type(value.get('version')) is int and value['version'] == 1
         and value.get('kind') == 'georgia-saved-gallery-derivative-v1'
         and all(value.get(key) is True for key in ('allNonImageFieldsPreserved','pricingInputsPreserved','sourceAndPricingDatesPreserved'))
         and isinstance(field,dict) and field.get('kind') == 'georgia-saved-field-derivative-v1', 'georgia_gallery_manifest')
    parent=value.get('parent');owner=parent.get('owner') if isinstance(parent,dict) else None
    need(isinstance(parent,dict) and set(parent) == {'generationId','manifestSha256','sourceObservedAt','pricingAsOf','runtimeSha',
                                                   'sourceRoot','receiptSha256','sourceReceiptSha256','owner'}
         and isinstance(owner,dict) and set(owner) == {'runId','attempt','revision'}
         and all(isinstance(owner.get(key),str) and re.fullmatch(r'[1-9][0-9]*',owner[key]) for key in ('runId','attempt'))
         and isinstance(owner.get('revision'),str) and re.fullmatch(r'[a-f0-9]{40}',owner['revision'])
         and parent.get('generationId') == 'gen_georgia_'+owner['runId']+'_'+owner['attempt']
         and parent['generationId'] != target['generationId'] and value.get('fieldGenerationId') == parent['generationId']
         and all(digest(parent.get(key)) for key in ('manifestSha256','receiptSha256','sourceReceiptSha256'))
         and parent['manifestSha256'] != target['manifestSha256']
         and parent.get('sourceObservedAt') == manifest.get('sourceObservedAt') and parent.get('pricingAsOf') == manifest.get('pricingAsOf')
         and parent.get('runtimeSha') == manifest.get('pricingRuntimeSha')
         and isinstance(manifest.get('source'),dict) and parent.get('sourceRoot') == manifest['source'].get('sourceRoot')
         and parent['sourceReceiptSha256'] == manifest['source'].get('sourceCollectionSha'), 'georgia_gallery_parent')
    need(isinstance(files,dict) and isinstance(files.get('galleryEnrichment'),dict) and isinstance(files.get('photoGallerySource'),dict)
         and value.get('evidence') == files['galleryEnrichment'] and files['galleryEnrichment'].get('name') == 'GALLERY_ENRICHMENT.json'
         and value.get('photoSource') == files['photoGallerySource'] and files['photoGallerySource'].get('name') == 'PHOTO_GALLERY_SOURCE.ndjson'
         and value.get('fieldEvidence') == files.get('fieldEnrichment') and value['fieldEvidence'] == field.get('evidence')
         and value.get('inheritedFieldSha256') == sha(json_bytes(field))
         and value.get('inheritedPresentationSha256') == sha(json_bytes(manifest.get('presentationEnrichment'))),
         'georgia_gallery_inherited_binding')
    coverage=value.get('coverage')
    counts={'eligibleRows','attemptedRows','completeRows','unavailableRows','transportFailureRows','challengeRows','httpFailureRows',
            'parseFailureRows','unattemptedRows',
            'changedRows','retainedRows','images'}
    need(isinstance(coverage,dict) and set(coverage) == counts | {'fullCensus','galleryCoverageComplete'}
         and all(natural(coverage.get(key)) for key in counts)
         and coverage['eligibleRows'] <= manifest['sourceRows']
         and coverage['attemptedRows']+coverage['unattemptedRows'] == coverage['eligibleRows']
         and sum(coverage[key] for key in ('completeRows','unavailableRows','transportFailureRows','challengeRows','httpFailureRows','parseFailureRows')) == coverage['attemptedRows']
         and coverage['retainedRows'] == coverage['eligibleRows']-coverage['completeRows']
         and coverage['changedRows'] <= coverage['completeRows'] <= coverage['images']
         and type(coverage['fullCensus']) is bool and (not coverage['fullCensus'] or coverage['attemptedRows'] == coverage['eligibleRows'])
         and coverage['galleryCoverageComplete'] is (coverage['fullCensus'] and coverage['completeRows'] == coverage['eligibleRows']),
         'georgia_gallery_coverage')
    return value


def checked_georgia_manifest(manifest,target):
    """Bind a complete two-provider source or a proven provider-preserving assembly.
    Both schemas reconcile canonical IDs, chronology and immutable references
    before a dormant Georgia generation can be mounted for serving."""
    target=checked_georgia_target(target)
    natural=lambda value:type(value) is int and 0 <= value <= 9007199254740991
    digest=lambda value:isinstance(value,str) and re.fullmatch(r'[a-f0-9]{64}',value)
    def instant(value):
        if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z',value):return False
        try:datetime.datetime.fromisoformat(value.replace('Z','+00:00'));return True
        except ValueError:return False
    def source_identity(value):
        return isinstance(value,dict) and set(value) == {'runId','attempt','revision'} and all(
            isinstance(value.get(key),str) and re.fullmatch(r'[1-9][0-9]*',value[key]) for key in ('runId','attempt')) and \
            isinstance(value.get('revision'),str) and re.fullmatch(r'[a-f0-9]{40}',value['revision'])
    need(isinstance(manifest,dict) and manifest.get('version') == 1 and manifest.get('schemaVersion') == 1
         and manifest.get('kind') == 'georgia-local-generation-v1' and manifest.get('market') == 'georgia'
         and manifest.get('vehicleMarket') == 'georgia' and type(manifest.get('minimumYear')) is int and manifest['minimumYear'] == 2015
         and manifest.get('generationId') == target['generationId'] and manifest.get('prepared') is True
         and manifest.get('published') is False and manifest.get('activationAuthorized') is False
         and manifest.get('pricingRuntimeSha') == GEORGIA_BUNDLED_RUNTIME
         and digest(manifest.get('georgiaBundledKnowledgeReceiptSha256')) and natural(manifest.get('rows'))
         and natural(manifest.get('sourceRows')) and manifest['rows'] <= manifest['sourceRows'], 'georgia_manifest')
    source=manifest.get('source');need(isinstance(source,dict),'georgia_source')
    identity=source.get('sourceIdentity');need(source_identity(identity),'georgia_source_identity')
    root='catalog/market-rebuild/v1/georgia/runs/'+identity['runId']+'/'+identity['attempt']+'/source/'
    preserving=source.get('version') == 2 and source.get('kind') == 'georgia-provider-preserving-source-v2'
    count=manifest['sourceRows']
    if preserving:
        checked_georgia_provider_preserving_source(source,manifest)
    else:
        ids=['autopapa_georgia_open','myauto_georgia_list'];providers=source.get('providers');references=source.get('providerReferences')
        need(source.get('version') == 1 and source.get('kind') == 'georgia-generation-source-v1' and source.get('market') == 'georgia'
             and source.get('sourceRoot') == root and source.get('captureComplete') is True and source.get('marketCoverageComplete') is True
             and source.get('requiredSourceIds') == ids and source.get('publicationAuthority') is False and source.get('withdrawalAuthority') is False
             and isinstance(providers,list) and len(providers) == 2 and isinstance(references,list) and len(references) == 2
             and source.get('sourceObservedAt') == manifest.get('sourceObservedAt') and source.get('sourceCount') == manifest['sourceRows'], 'georgia_source')
        collection=source.get('collection')
        need(isinstance(collection,dict) and set(collection) == {'key','bytes','sha256'} and collection.get('key') in ('collection.json',root+'collection.json')
             and natural(collection.get('bytes')) and collection['bytes'] > 0 and digest(collection.get('sha256'))
             and source.get('sourceCollectionSha') == collection['sha256'], 'georgia_source_collection')
        count=manifest['sourceRows'];unique=raw_rows=pages=0;roots={root}
        for index,provider in enumerate(providers):
            reference=references[index];need(isinstance(provider,dict) and isinstance(reference,dict),'georgia_provider')
            owner=reference.get('identity');need(source_identity(owner),'georgia_provider_identity')
            base='catalog/market-rebuild/v1/georgia/runs/'+owner['runId']+'/'+owner['attempt']+'/source/'
            need(set(reference) == {'sourceId','identity','sourceRoot','collectionSha256'} and reference.get('sourceId') == ids[index]
                 and reference.get('sourceRoot') in (base,base+'providers/'+ids[index]+'/') and reference['sourceRoot'] not in roots
                 and digest(reference.get('collectionSha256')) and provider.get('providerReference') == reference, 'georgia_provider_reference')
            roots.add(reference['sourceRoot']);proof=provider.get('paginationProof')
            need(provider.get('sourceId') == ids[index] and provider.get('status') == 'captured_complete'
                 and natural(provider.get('sourceCount')) and natural(provider.get('rawRows')) and natural(provider.get('pageCount'))
                 and provider['pageCount'] > 0 and isinstance(proof,dict) and proof.get('version') == 1
                 and isinstance(proof.get('kind'),str) and digest(proof.get('scopeSha256'))
                 and proof.get('pageCount') == provider['pageCount'] and proof.get('rawRows') == provider['rawRows']
                 and proof.get('uniqueSourceIds') == provider['sourceCount'] and natural(proof.get('duplicateRows'))
                 and proof['rawRows'] == proof['uniqueSourceIds']+proof['duplicateRows']
                 and proof.get('allCanonicalRowsAccountedFor') is True and proof.get('upstreamAtomicSnapshot') is False,'georgia_provider_pagination')
            need(all(instant(provider.get(key)) for key in ('sourceStartedAt','sourceObservedAt','sourceFinishedAt'))
                 and provider['sourceStartedAt'] <= provider['sourceObservedAt'] <= provider['sourceFinishedAt'],'georgia_provider_time')
            unique+=provider['sourceCount'];raw_rows+=provider['rawRows'];pages+=provider['pageCount']
        pagination=source.get('paginationProof')
        need(unique == count and source.get('totalPageCount') == pages and isinstance(pagination,dict) and pagination.get('version') == 1
             and pagination.get('kind') == 'georgia-provider-pagination-proof-v1'
             and pagination.get('scopeSha256') == sha(json_bytes({'version':1,'kind':'georgia-complete-own-provider-bindings-v1','requiredSourceIds':ids,'providerReferences':references})+b'\n')
             and pagination.get('rawRows') == raw_rows and pagination.get('uniqueSourceIds') == unique and pagination.get('providers') == providers,
             'georgia_source_pagination')
        need(all(instant(manifest.get(key)) for key in ('sourceObservedAt','pricingAsOf')) and source.get('sourceStartedAt') == min(row['sourceStartedAt'] for row in providers)
             and source['sourceObservedAt'] == max(row['sourceObservedAt'] for row in providers)
             and source.get('sourceFinishedAt') == max(row['sourceFinishedAt'] for row in providers)
             and source['sourceFinishedAt'] <= manifest['pricingAsOf'],'georgia_manifest_time')
    need(all(digest(manifest.get(key)) for key in ('contextReceiptSha256','pricingReceiptSha256','sourceSnapshotSha256','filterSemanticsSha256')),
         'georgia_manifest_digest')
    files=manifest.get('files');required={'details':'details.sqlite','query':'query.sqlite','semantics':'FILTER_SEMANTICS.json','fx':'FX_RECEIPT.json',
        'context':'RUNTIME_CONTEXT.json','source':'SOURCE.json','normalized':'NORMALIZED.json','reconciliation':'RECONCILIATION.json','dispositions':'DISPOSITIONS.ndjson'}
    enrichment=manifest.get('presentationEnrichment')
    if 'presentationEnrichment' in manifest:
        # These descriptors bind the private presentation evidence. The data
        # installer still mirrors only its serving files; do not fetch or copy
        # raw gallery archives during an application-code release.
        need(isinstance(enrichment,dict) and type(enrichment.get('version')) is int and enrichment['version'] == 1
             and enrichment.get('kind') in ('georgia-saved-presentation-derivative-v1','georgia-prepared-presentation-completion-v1')
             and all(enrichment.get(key) is True for key in ('monetaryFieldsPreserved','cityLedgersPreserved','sourceAndPricingDatesPreserved'))
             and enrichment.get('parentFxReceiptSha256') == manifest['pricingReceiptSha256']
             and isinstance(enrichment.get('normalizedHistoricalRates'),dict) and isinstance(enrichment.get('gallery'),dict),
             'georgia_presentation_manifest')
        saved=enrichment['kind'] == 'georgia-saved-presentation-derivative-v1'
        provenance='parent' if saved else 'preparedInput';binding=enrichment.get(provenance)
        fields={'version','kind',provenance,'parentFxReceiptSha256','normalizedHistoricalRates','gallery','evidence',
                'monetaryFieldsPreserved','cityLedgersPreserved','sourceAndPricingDatesPreserved'}
        need(fields <= set(enrichment) <= fields | {'scope','gallerySource','retainedGalleries'}
             and isinstance(binding,dict) and set(binding) == ({'generationId','manifestSha256'} if saved else
                 {'generationId','manifestSha256','contextReceiptSha256'})
             and isinstance(binding.get('generationId'),str) and re.fullmatch(r'gen_georgia_[1-9]\d*_[1-9]\d*',binding['generationId'])
             and digest(binding.get('manifestSha256'))
             and (binding['generationId'] != target['generationId'] if saved else
                 binding['generationId'] == target['generationId'] and binding['contextReceiptSha256'] == manifest['contextReceiptSha256']),
             'georgia_presentation_binding')
        scope=enrichment.get('scope')
        need('scope' not in enrichment or scope in ('partial_saved_gallery','price_comparison_only','price_comparison_with_retained_galleries'),
             'georgia_presentation_scope')
        need('gallerySource' in enrichment or scope == 'price_comparison_only','georgia_presentation_scope')
        need(scope != 'partial_saved_gallery' or saved and 'gallerySource' in enrichment,'georgia_presentation_scope')
        retained=enrichment.get('retainedGalleries')
        need(('retainedGalleries' in enrichment) == (scope == 'price_comparison_with_retained_galleries')
             and ('retainedGalleries' not in enrichment or not saved and isinstance(retained,dict)
                  and type(retained.get('version')) is int and retained['version'] == 1
                  and retained.get('kind') == 'georgia-accepted-gallery-retention-v1'
                  and set(retained) == {'version','kind','previous','sourceSnapshotSha256','file','retainedRows','currentCaptureRows',
                                       'images','sourceRequests','historicalFxRequests'}
                  and isinstance(retained.get('previous'),dict) and source_identity(retained['previous'].get('owner'))
                  and retained['previous'].get('generationId') == 'gen_georgia_'+retained['previous']['owner']['runId']+'_'+retained['previous']['owner']['attempt']
                  and retained['previous']['generationId'] != target['generationId']
                  and all(digest(retained['previous'].get(key)) for key in ('manifestSha256','receiptSha256'))
                  and all(natural(retained.get(key)) for key in ('retainedRows','currentCaptureRows','images','sourceRequests','historicalFxRequests'))
                  and 0 < retained['retainedRows']+retained['currentCaptureRows'] <= retained['images']
                  and retained['sourceRequests'] == retained['historicalFxRequests'] == 0
                  and retained.get('sourceSnapshotSha256') == manifest['sourceSnapshotSha256'] and 'gallerySource' in enrichment),
             'georgia_presentation_retained_binding')
        required['presentation']='PRESENTATION.json'
        if 'gallerySource' in enrichment:required['gallerySource']='GALLERY_SOURCE.ndjson'
        if 'retainedGalleries' in enrichment:required['retainedGallerySource']='RETAINED_GALLERY_SOURCE.ndjson'
    if 'fieldEnrichment' in manifest:
        checked_georgia_field_enrichment(manifest,target)
        required['fieldEnrichment']='FIELD_ENRICHMENT.json'
    if 'galleryEnrichment' in manifest:
        checked_georgia_gallery_enrichment(manifest,target)
        required['galleryEnrichment']='GALLERY_ENRICHMENT.json'
        required['photoGallerySource']='PHOTO_GALLERY_SOURCE.ndjson'
    need(isinstance(files,dict) and set(files) == set(required),'georgia_manifest_files')
    for key,name in required.items():
        row=files[key]
        empty_gallery=key == 'gallerySource' and 'scope' not in enrichment and enrichment['gallery'].get('galleryComplete') is True and \
            all(type(enrichment['gallery'].get(field)) is int and enrichment['gallery'][field] == 0
                for field in ('eligibleRows','attemptedRows','completeRows','retainedRows','httpUnavailableRows','parseFailureRows','images'))
        need(isinstance(row,dict) and set(row) == {'name','bytes','sha256'} and row.get('name') == name and natural(row.get('bytes'))
             and (row['bytes'] > 0 or row['bytes'] == 0 and (name == 'DISPOSITIONS.ndjson' and count == 0 or
                  empty_gallery and row.get('sha256') == sha(b''))) and digest(row.get('sha256')),'georgia_manifest_file')
    if enrichment is not None:
        need(enrichment['evidence'] == files['presentation']
             and ('gallerySource' not in enrichment or enrichment['gallerySource'] == files['gallerySource'])
             and ('retainedGalleries' not in enrichment or enrichment['retainedGalleries'].get('file') == files['retainedGallerySource']),
             'georgia_presentation_file_binding')
    source_raw=json_bytes(source);need(files['source']['bytes'] == len(source_raw) and files['source']['sha256'] == sha(source_raw),'georgia_source_descriptor')
    if count == 0:need(files['dispositions']['bytes'] == 0 and files['dispositions']['sha256'] == sha(b''),'georgia_empty_dispositions')
    reconciliation=manifest.get('reconciliation');cities=manifest.get('cityKeys')
    need(isinstance(cities,list) and len(cities) > 0 and len(cities) == len(set(cities)) and all(isinstance(city,str) and city for city in cities)
         and manifest.get('cityLedgerCodec') == 'gzip-georgia-city-prices-v1' and manifest.get('canonicalOrder') == 'runtime-display-source-balance-v1', 'georgia_manifest_cities')
    need(isinstance(reconciliation,dict) and reconciliation.get('version') == 1 and reconciliation.get('kind') == 'georgia-generation-reconciliation-v1'
         and reconciliation.get('market') == 'georgia' and reconciliation.get('generationId') == target['generationId'] and reconciliation.get('minimumYear') == 2015
         and reconciliation.get('allInputRowsAccountedFor') is True and reconciliation.get('captureComplete') is (not preserving) and reconciliation.get('marketCoverageComplete') is (not preserving)
         and reconciliation.get('sourceRows') == count and reconciliation.get('processedRows') == count and reconciliation.get('admittedRows') == manifest['rows']
         and natural(reconciliation.get('excludedRows')) and reconciliation['excludedRows'] == count-manifest['rows']
         and reconciliation.get('cityCount') == len(cities) and reconciliation.get('cityPriceRows') == manifest['rows']*len(cities)
         and reconciliation.get('sourceApiCalls') == 0 and reconciliation.get('otherMarketsWritten') is False and reconciliation.get('missingValuesInvented') is False,
         'georgia_reconciliation')
    return manifest


def read_georgia_generation_manifest(target):
    target=checked_georgia_target(target)
    directory=GEORGIA_LOCAL_ROOT / 'generations' / target['generationId'];info=directory.lstat()
    need(stat.S_ISDIR(info.st_mode) and not stat.S_ISLNK(info.st_mode) and info.st_uid == 0
         and stat.S_IMODE(info.st_mode) in (0o555,0o755), 'georgia_generation_directory')
    manifest_file=directory / 'GENERATION.json';info=manifest_file.lstat()
    need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
         and stat.S_IMODE(info.st_mode) in (0o400,0o444) and 0 < info.st_size <= 1024*1024, 'georgia_manifest_file')
    raw=manifest_file.read_bytes();need(len(raw) == info.st_size and sha(raw) == target['manifestSha256'], 'georgia_manifest_hash')
    return checked_georgia_manifest(json.loads(raw),target)


def read_georgia_local_target():
    for directory in (GEORGIA_LOCAL_ROOT,GEORGIA_LOCAL_ROOT / 'generations'):
        info=directory.lstat()
        need(stat.S_ISDIR(info.st_mode) and not stat.S_ISLNK(info.st_mode) and info.st_uid == 0
             and stat.S_IMODE(info.st_mode) in (0o555,0o755), 'georgia_directory')
    pointer=GEORGIA_LOCAL_ROOT / 'accepted.json';info=pointer.lstat()
    need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
         and stat.S_IMODE(info.st_mode) in (0o400,0o600) and 0 < info.st_size <= 4096, 'georgia_pointer')
    raw=pointer.read_bytes();value=json.loads(raw)
    need(isinstance(value,dict) and set(value) == {'version','kind','market','current','rollback'}
         and value.get('version') == 1 and value.get('kind') == 'georgia-local-accepted-v1' and value.get('market') == 'georgia', 'georgia_pointer')
    target=checked_georgia_target(value.get('current'))
    if value.get('rollback') is not None: checked_georgia_target(value['rollback'])
    read_georgia_generation_manifest(target)
    need(pointer.read_bytes() == raw, 'georgia_pointer_changed')
    return target


def assert_georgia_preserved_targets(plan):
    need(read_georgia_local_target() == checked_georgia_target(plan.get('georgiaTarget')), 'georgia_target_changed')
    checked_georgia_knowledge_binding(plan['georgiaTarget'],plan.get('georgiaBundledKnowledge'))
    need(read_korea_local_target() == checked_korea_target(plan.get('preservedKoreaTarget')), 'georgia_korea_target_changed')
    need(read_uae_local_target() == checked_uae_target(plan.get('preservedUaeTarget')), 'georgia_uae_target_changed')
    need(read_green_local_target() == checked_green_target(plan.get('preservedGreenTarget')), 'georgia_green_target_changed')


def add_georgia_local_mount(plan,env,mounts,binds,candidate_env):
    need(georgia_observed_timing(plan), 'georgia_mount_scope');assert_georgia_preserved_targets(plan)
    for market,root,mount in (('korea',KOREA_LOCAL_ROOT,KOREA_LOCAL_MOUNT),('uae',UAE_LOCAL_ROOT,UAE_LOCAL_MOUNT),('green',GREEN_LOCAL_ROOT,GREEN_LOCAL_MOUNT)):
        retained=[row for row in mounts if row.get('Destination') == mount]
        entry='CATALOG_'+market.upper()+'_LOCAL_ROOT'
        need(env.get(entry) == mount and len(retained) == 1 and retained[0].get('Type') == 'bind'
             and retained[0].get('Source') == str(root) and retained[0].get('RW') is False
             and binds.count(str(root)+':'+mount+':ro') == 1 and candidate_env.count(entry+'='+mount) == 1,
             'georgia_'+market+'_mount')
    if georgia_gallery_identity(plan) or japan_drive_family_identity(plan) or georgia_recommendations_identity(plan) or japan_shared_links_identity(plan) or georgia_filter_identity(plan) or georgia_ui_identity(plan) or georgia_presentation_identity(plan):
        retained=[row for row in mounts if row.get('Destination') == GEORGIA_LOCAL_MOUNT or row.get('Source') == str(GEORGIA_LOCAL_ROOT)]
        need(env.get('CATALOG_GEORGIA_LOCAL_ROOT') == GEORGIA_LOCAL_MOUNT and len(retained) == 1
             and retained[0].get('Type') == 'bind' and retained[0].get('Source') == str(GEORGIA_LOCAL_ROOT)
             and retained[0].get('Destination') == GEORGIA_LOCAL_MOUNT and retained[0].get('RW') is False
             and binds.count(str(GEORGIA_LOCAL_ROOT)+':'+GEORGIA_LOCAL_MOUNT+':ro') == 1
             and sum(row.split(':',1)[0] == str(GEORGIA_LOCAL_ROOT) for row in binds) == 1
             and candidate_env.count('CATALOG_GEORGIA_LOCAL_ROOT='+GEORGIA_LOCAL_MOUNT) == 1
             and sum(row.split('=',1)[0] == 'CATALOG_GEORGIA_LOCAL_ROOT' for row in candidate_env) == 1,'georgia_presentation_mount')
        return (list(binds),list(candidate_env))
    need('CATALOG_GEORGIA_LOCAL_ROOT' not in env and not any(row.get('Destination') == GEORGIA_LOCAL_MOUNT
         or row.get('Source') == str(GEORGIA_LOCAL_ROOT) for row in mounts)
         and not any(row.split('=',1)[0] == 'CATALOG_GEORGIA_LOCAL_ROOT' for row in candidate_env), 'georgia_mount_collision')
    return (list(binds)+[str(GEORGIA_LOCAL_ROOT)+':'+GEORGIA_LOCAL_MOUNT+':ro'],
            list(candidate_env)+['CATALOG_GEORGIA_LOCAL_ROOT='+GEORGIA_LOCAL_MOUNT])


def georgia_ui_pricing_passed(proof,plan):
    p=proof.get('georgiaLocalPricingProjection') if isinstance(proof,dict) else None
    if georgia_ui_identity(plan):
        return isinstance(p,dict) and p.get('version') == 1 and p.get('kind') == 'georgia-ui-pricing-projection-v1' \
            and p.get('runtimeSha') == plan.get('runtimeSha') and p.get('retainedRuntime') == GEORGIA_UI_RETAINED \
            and p.get('reviewedManifestSha256') == GEORGIA_UI_EXACT_SOURCE_PROOF['manifestSha256'] \
            and p.get('originalPricingFiles') == GEORGIA_UI_PRICING_ORIGINALS \
            and all(p.get(key) is True for key in ('acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged',
                'koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved')) \
            and proof.get('protectedPricingPathsUnchanged') is False and proof.get('otherProtectedPricingPathsUnchanged') is True \
            and proof.get('runtimeSha') == plan.get('runtimeSha') and proof.get('runtimeTree') == plan.get('runtimeTree') \
            and proof.get('pricingRuntimeSha') == '64c6338e0db23c8999096bceefbf113c0136fe15' \
            and proof.get('pricingRuntimeTree') == 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3' \
            and proof.get('retainedPricingToServingDiffSha256') == GEORGIA_UI_RETAINED_PRICING_DIFF \
            and 'sharedPricingExportOnly' not in proof
    return False


def georgia_local_pricing_passed(proof,plan):
    if georgia_gallery_identity(plan):return georgia_gallery_pricing_passed(proof,plan)
    if japan_drive_identity(plan):return japan_drive_pricing_passed(proof,plan)
    if georgia_recommendations_identity(plan):return georgia_recommendations_pricing_passed(proof,plan)
    if japan_shared_links_identity(plan):return japan_shared_links_pricing_passed(proof,plan)
    if georgia_filter_identity(plan):return georgia_filter_pricing_passed(proof,plan)
    if georgia_ui_identity(plan):return georgia_ui_pricing_passed(proof,plan)
    p=proof.get('georgiaLocalPricingProjection') if isinstance(proof,dict) else None
    if georgia_presentation_identity(plan):
        return isinstance(p,dict) and p.get('version') == 1 and p.get('kind') == 'georgia-presentation-pricing-projection-v1' \
            and p.get('runtimeSha') == plan.get('runtimeSha') and p.get('retainedRuntime') == GEORGIA_PRESENTATION_RETAINED \
            and p.get('reviewedManifestSha256') == GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF['manifestSha256'] \
            and p.get('originalPricingFiles') == GEORGIA_PRESENTATION_PRICING_ORIGINALS \
            and all(p.get(key) is True for key in ('acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged',
                'koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved')) \
            and proof.get('protectedPricingPathsUnchanged') is False and proof.get('otherProtectedPricingPathsUnchanged') is True \
            and proof.get('runtimeSha') == plan.get('runtimeSha') and proof.get('runtimeTree') == plan.get('runtimeTree') \
            and proof.get('pricingRuntimeSha') == '64c6338e0db23c8999096bceefbf113c0136fe15' \
            and proof.get('pricingRuntimeTree') == 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3' \
            and proof.get('retainedPricingToServingDiffSha256') == GEORGIA_PRESENTATION_RETAINED_PRICING_DIFF \
            and 'sharedPricingExportOnly' not in proof
    return georgia_local_identity(plan) and isinstance(p,dict) and p.get('version') == 1 \
        and p.get('kind') == 'georgia-local-pricing-projection-v1' and p.get('runtimeSha') == plan.get('runtimeSha') \
        and p.get('retainedRuntime') == GEORGIA_LOCAL_RETAINED and p.get('reviewedManifestSha256') == GEORGIA_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'] \
        and p.get('originalPricingFiles') == GEORGIA_LOCAL_PRICING_ORIGINALS \
        and all(p.get(key) is True for key in ('formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved')) \
        and proof.get('protectedPricingPathsUnchanged') is False and proof.get('otherProtectedPricingPathsUnchanged') is True \
        and proof.get('runtimeSha') == plan.get('runtimeSha') and proof.get('runtimeTree') == plan.get('runtimeTree') \
        and proof.get('pricingRuntimeSha') == '64c6338e0db23c8999096bceefbf113c0136fe15' \
        and proof.get('pricingRuntimeTree') == 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3' \
        and proof.get('retainedPricingToServingDiffSha256') == '4d74bc26bc0c756384c6a0c4c055b0959c188e1384c075fc54676a5f40ba6957' \
        and 'sharedPricingExportOnly' not in proof


def georgia_local_image_passed(image,plan):
    # The transport plan carries the fixed runtime identity. The complete
    # reviewed file list belongs to the separately sealed image receipt.
    return isinstance(image,dict) and georgia_local_identity(plan) and georgia_local_plan(image) \
        and ('runtimeFiles' not in plan or georgia_local_plan(plan)) \
        and all(image.get(key) == plan.get(key) for key in ('codeScope','retainedRuntime',
            'runtimeSha','runtimeTree','runtimeDiffSha256','acceptancePolicy')) \
        and image.get('protectedPathExceptions') == (JAPAN_DRIVE_PROTECTED_EXCEPTIONS if japan_drive_identity(plan) else [] if georgia_gallery_identity(plan) or georgia_recommendations_identity(plan) or japan_shared_links_identity(plan) or georgia_filter_identity(plan) or georgia_ui_identity(plan) or georgia_presentation_identity(plan) else GEORGIA_LOCAL_PROTECTED_EXCEPTIONS) \
        and georgia_local_source_passed(image.get('georgiaLocalReviewedSource'),image) \
        and georgia_local_fixture_passed(image.get('georgiaLocalFixtures'),image) \
        and georgia_local_pricing_passed(image.get('servingCompatibility'),plan)


GEORGIA_BUNDLED_SCOPES = ('/app/data/catalog/vehicle-encyclopedia-v2', '/app/data/catalog/knowledge-core',
    '/app/data/catalog/power-reference/30-minute-power.json', '/app/data/catalog/power-knowledge/vehicles.json',
    '/app/data/catalog/vehicle-knowledge')
GEORGIA_BUNDLED_ARCHIVES = (GEORGIA_BUNDLED_SCOPES[0]+'/chunks', GEORGIA_BUNDLED_SCOPES[1]+'/chunks',
    GEORGIA_BUNDLED_SCOPES[0]+'/manifest.json', GEORGIA_BUNDLED_SCOPES[1]+'/manifest.json',
    GEORGIA_BUNDLED_SCOPES[2], GEORGIA_BUNDLED_SCOPES[3], GEORGIA_BUNDLED_SCOPES[4])
GEORGIA_BUNDLED_DIRECTORY_ARCHIVES = frozenset((GEORGIA_BUNDLED_ARCHIVES[0], GEORGIA_BUNDLED_ARCHIVES[1], GEORGIA_BUNDLED_ARCHIVES[6]))
GEORGIA_BUNDLED_MAX_BYTES = 512 * 1024 * 1024


def georgia_container_path(value):
    need(isinstance(value,str) and value.startswith('/') and not value.startswith('//') and not re.search(r'[\x00-\x1f\x7f\\]',value)
         and str(Path(value)) == value and not any(part in ('.','..') for part in value.split('/')), 'georgia_knowledge_path')
    return Path(value)


def georgia_knowledge_mount_guard(container):
    """All effective and requested Docker mount representations are checked.
    Read-only mounts still override Git data and are therefore rejected here."""
    scopes=[Path(name) for name in GEORGIA_BUNDLED_SCOPES]
    def destination(value):
        target=georgia_container_path(value)
        need(all(target != scope and target not in scope.parents and scope not in target.parents for scope in scopes),
             'georgia_knowledge_mount_override')
    need(isinstance(container,dict) and isinstance(container.get('Mounts'),list)
         and isinstance(container.get('HostConfig'),dict) and isinstance(container.get('Config'),dict), 'georgia_knowledge_mounts')
    for row in container['Mounts']:
        need(isinstance(row,dict), 'georgia_knowledge_mounts');destination(row.get('Destination'))
    config=container['HostConfig']
    need(type(config.get('ReadonlyRootfs')) is bool, 'georgia_knowledge_rootfs')
    binds=[] if config.get('Binds') is None else config['Binds']
    need(isinstance(binds,list), 'georgia_knowledge_mounts')
    for row in binds:
        need(isinstance(row,str) and 2 <= len(row.split(':')) <= 3, 'georgia_knowledge_mounts')
        destination(row.split(':')[1])
    mounts=[] if config.get('Mounts') is None else config['Mounts']
    need(isinstance(mounts,list), 'georgia_knowledge_mounts')
    for row in mounts:
        need(isinstance(row,dict) and ('Target' in row or 'Destination' in row)
             and not ('Target' in row and 'Destination' in row and row['Target'] != row['Destination']), 'georgia_knowledge_mounts')
        destination(row.get('Target',row.get('Destination')))
    tmpfs={} if config.get('Tmpfs') is None else config['Tmpfs']
    volumes={} if container['Config'].get('Volumes') is None else container['Config']['Volumes']
    need(isinstance(tmpfs,dict) and isinstance(volumes,dict) and config.get('VolumesFrom') in (None,[]), 'georgia_knowledge_mounts')
    for target in (*tmpfs,*volumes):destination(target)
    return config['ReadonlyRootfs']


def checked_georgia_bundled_knowledge(proof):
    fields={'version','kind','runtimeSha','runtimeTree','imageId','gitInventorySha256','receiptSha256','files','bytes',
        'verifiedArchiveFiles','verifiedArchiveBytes','archivesRead','rootFilesystemReadOnly','mountOverridesPresent','filesystemEqualityVerified'}
    need(isinstance(proof,dict) and set(proof) == fields and proof.get('version') == 1
         and proof.get('kind') == 'georgia-accepted-bundled-knowledge-v1'
         and proof.get('runtimeSha') == GEORGIA_BUNDLED_RUNTIME and proof.get('runtimeTree') == GEORGIA_BUNDLED_RUNTIME_TREE
         and isinstance(proof.get('imageId'),str) and proof.get('imageId') in (GEORGIA_LOCAL_RETAINED_IMAGE,GEORGIA_PRESENTATION_RETAINED_IMAGE,GEORGIA_UI_RETAINED_IMAGE,GEORGIA_FILTER_RETAINED_IMAGE,JAPAN_SHARED_LINKS_RETAINED_IMAGE,GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE,*([JAPAN_DRIVE_RETAINED_IMAGE] if japan_drive_binding_ready() else []),*([GEORGIA_GALLERY_RETAINED_IMAGE] if georgia_gallery_binding_ready() else []))
         and proof.get('gitInventorySha256') == GEORGIA_BUNDLED_GIT_INVENTORY_SHA256
         and isinstance(proof.get('receiptSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',proof['receiptSha256'])
         and type(proof.get('files')) is int and proof['files'] == 250
         and type(proof.get('verifiedArchiveFiles')) is int and proof['verifiedArchiveFiles'] == 270
         and type(proof.get('archivesRead')) is int and proof['archivesRead'] == 7
         and type(proof.get('bytes')) is int and type(proof.get('verifiedArchiveBytes')) is int
         and 0 < proof['bytes'] <= proof['verifiedArchiveBytes'] <= GEORGIA_BUNDLED_MAX_BYTES
         and type(proof.get('rootFilesystemReadOnly')) is bool and proof.get('mountOverridesPresent') is False
         and proof.get('filesystemEqualityVerified') is True, 'georgia_knowledge_proof')
    return proof


def checked_georgia_knowledge_binding(target,proof):
    proof=checked_georgia_bundled_knowledge(proof)
    manifest=read_georgia_generation_manifest(target)
    need(manifest['georgiaBundledKnowledgeReceiptSha256'] == proof['receiptSha256'], 'georgia_knowledge_generation_binding')
    return manifest


def georgia_archive_stat(response,filename,directory):
    value=response.getheader('X-Docker-Container-Path-Stat')
    need(isinstance(value,str) and 0 < len(value) <= 8192, 'georgia_knowledge_stat')
    try:statistic=json.loads(base64.b64decode(value,validate=True))
    except (ValueError,TypeError):need(False,'georgia_knowledge_stat')
    # Docker's API uses Go FileMode: bit 31 is a directory; all other type
    # flags, links and special modes are rejected rather than followed.
    need(isinstance(statistic,dict) and statistic.get('name') == Path(filename).name
         and type(statistic.get('size')) is int and statistic['size'] >= 0
         and type(statistic.get('mode')) is int and statistic['mode'] & ~0o777 == ((1 << 31) if directory else 0)
         and statistic.get('linkTarget') == '', 'georgia_knowledge_stat')
    return statistic


class GeorgiaArchiveReader:
    def __init__(self,response,budget):self.response=response;self.budget=budget
    def read(self,size):
        need(type(size) is int and size >= 0 and time.monotonic() < self.budget['deadline'], 'georgia_knowledge_archive_bound')
        raw=self.response.read(min(size,64*1024,GEORGIA_BUNDLED_MAX_BYTES-self.budget['bytes']+1))
        self.budget['bytes']+=len(raw)
        need(self.budget['bytes'] <= GEORGIA_BUNDLED_MAX_BYTES and time.monotonic() < self.budget['deadline'], 'georgia_knowledge_archive_bound')
        return raw


def verify_georgia_bundled_knowledge(container):
    """Hash exact Git-bound accepted FS inputs through read-only Docker archives.
    Nothing is extracted, executed or written, and no file content is returned.
    Whole chunk directories prove absence of extra reader-matching filenames."""
    readonly=georgia_knowledge_mount_guard(container)
    retained_image=container.get('Image')
    retained_runtimes={GEORGIA_LOCAL_RETAINED_IMAGE:GEORGIA_LOCAL_RETAINED,GEORGIA_PRESENTATION_RETAINED_IMAGE:GEORGIA_PRESENTATION_RETAINED,GEORGIA_UI_RETAINED_IMAGE:GEORGIA_UI_RETAINED,GEORGIA_FILTER_RETAINED_IMAGE:GEORGIA_FILTER_RETAINED,**({JAPAN_SHARED_LINKS_RETAINED_IMAGE:JAPAN_SHARED_LINKS_RETAINED} if japan_shared_links_binding_ready() else {}),**({GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE:GEORGIA_RECOMMENDATIONS_RETAINED} if georgia_recommendations_binding_ready() else {}),**({JAPAN_DRIVE_RETAINED_IMAGE:JAPAN_DRIVE_RETAINED} if japan_drive_binding_ready() else {}),**({GEORGIA_GALLERY_RETAINED_IMAGE:GEORGIA_GALLERY_RETAINED} if georgia_gallery_binding_ready() else {})}
    need(retained_image in retained_runtimes
         and env_map(container).get('AVTOCENA_RELEASE_SHA') == retained_runtimes[retained_image]
         and re.fullmatch(r'[a-f0-9]{64}',container.get('Id','')), 'georgia_knowledge_runtime')
    inventory=sorted(GEORGIA_BUNDLED_GIT_FILES+GEORGIA_BUNDLED_ANCILLARY_GIT_FILES,key=lambda row:row['path'])
    need(len(inventory) == 270 and len(GEORGIA_BUNDLED_GIT_FILES) == 250
         and len({row['path'] for row in inventory}) == 270
         and canonical_sha(inventory) == GEORGIA_BUNDLED_GIT_INVENTORY_SHA256, 'georgia_knowledge_inventory')
    expected={row['path']:row['gitBlobSha1'] for row in inventory};found={}
    budget={'bytes':0,'deadline':time.monotonic()+120}
    def request(method,filename):
        need(time.monotonic() < budget['deadline'], 'georgia_knowledge_archive_bound')
        connection=Docker();connection.timeout=min(30,max(1,budget['deadline']-time.monotonic()))
        try:
            connection.request(method,'/containers/'+container['Id']+'/archive?'+urlencode({'path':filename}))
            response=connection.getresponse();need(response.status == 200, 'georgia_knowledge_archive_http')
            return connection,response
        except BaseException:connection.close();raise
    parents=sorted({str(parent) for filename in GEORGIA_BUNDLED_ARCHIVES for parent in Path(filename).parents if str(parent) != '/'})
    def ancestor_stats():
        result={}
        for filename in parents:
            connection,response=request('HEAD',filename)
            try:result[filename]=georgia_archive_stat(response,filename,True);need(response.read(1) == b'', 'georgia_knowledge_head_body')
            finally:connection.close()
        return result
    try:
        ancestors=ancestor_stats()
        for filename in GEORGIA_BUNDLED_ARCHIVES:
            directory=filename in GEORGIA_BUNDLED_DIRECTORY_ARCHIVES;relative=filename.removeprefix('/app/')
            chosen={name:oid for name,oid in expected.items() if name.startswith(relative+'/')} if directory else {relative:expected[relative]}
            root=Path(filename).name;members={};directories=set()
            expected_directories={relative}|{str(parent) for name in chosen for parent in Path(name).parents
                if str(parent).startswith(relative+'/')} if directory else set()
            connection,response=request('GET',filename)
            try:
                statistic=georgia_archive_stat(response,filename,directory);reader=GeorgiaArchiveReader(response,budget)
                with tarfile.open(fileobj=reader,mode='r|') as archive:
                    for member in archive:
                        name=member.name.rstrip('/') if member.isdir() else member.name
                        need(isinstance(name,str) and name and not name.startswith('/') and not re.search(r'[\x00-\x1f\x7f\\]',name)
                             and all(part not in ('','.','..') for part in name.split('/')) and not member.linkname,
                             'georgia_knowledge_archive_member')
                        full=relative if name == root else relative+'/'+name[len(root)+1:] if directory and name.startswith(root+'/') else None
                        if directory and member.isdir():
                            need(full in expected_directories and full not in directories and member.size == 0,
                                 'georgia_knowledge_archive_member')
                            directories.add(full);continue
                        need(member.isfile() and full in chosen and full not in members
                             and type(member.size) is int and 0 < member.size <= 64*1024*1024,
                             'georgia_knowledge_archive_member')
                        if not directory:need(member.size == statistic['size'], 'georgia_knowledge_archive_size')
                        blob=hashlib.sha1(b'blob '+str(member.size).encode()+b'\0');digest=hashlib.sha256();size=0
                        source=archive.extractfile(member);need(source is not None,'georgia_knowledge_archive_member')
                        with source:
                            for raw in iter(lambda:source.read(64*1024),b''):size+=len(raw);blob.update(raw);digest.update(raw)
                        need(size == member.size and blob.hexdigest() == chosen[full], 'georgia_knowledge_file_hash')
                        members[full]={'path':full,'gitBlobSha1':chosen[full],'bytes':size,'sha256':digest.hexdigest()}
                    # Drain the tar stream, including buffered bytes, so a
                    # concatenated archive cannot hide after an end marker.
                    while True:
                        trailing=archive.fileobj.read(64*1024)
                        if not trailing:break
                        need(not any(trailing), 'georgia_knowledge_archive_trailer')
                need(set(members) == set(chosen) and directories == expected_directories, 'georgia_knowledge_file_set')
                found.update(members)
            finally:connection.close()
        need(set(found) == set(expected) and ancestor_stats() == ancestors, 'georgia_knowledge_files_changed')
        selected=[found[row['path']] for row in GEORGIA_BUNDLED_GIT_FILES]
        receipt={'version':1,'kind':'georgia-bundled-knowledge-v1','runtimeSha':GEORGIA_BUNDLED_RUNTIME,
                 'runtimeTree':GEORGIA_BUNDLED_RUNTIME_TREE,'files':selected}
        return checked_georgia_bundled_knowledge({'version':1,'kind':'georgia-accepted-bundled-knowledge-v1',
            'runtimeSha':GEORGIA_BUNDLED_RUNTIME,'runtimeTree':GEORGIA_BUNDLED_RUNTIME_TREE,'imageId':retained_image,
            'gitInventorySha256':GEORGIA_BUNDLED_GIT_INVENTORY_SHA256,'receiptSha256':canonical_sha(receipt),
            'files':len(selected),'bytes':sum(row['bytes'] for row in selected),'verifiedArchiveFiles':len(found),
            'verifiedArchiveBytes':sum(row['bytes'] for row in found.values()),'archivesRead':len(GEORGIA_BUNDLED_ARCHIVES),
            'rootFilesystemReadOnly':readonly,'mountOverridesPresent':False,'filesystemEqualityVerified':True})
    except ReleaseError:raise
    except Exception:need(False,'georgia_knowledge_archive_read')


def georgia_live_passed(report,plan,oracle_sha,rows=None):
    try:
        empty=report.get('emptyComplete')
        detail=(empty is True and report.get('detailCase') == 'not_applicable_complete_empty' and 'sameCityDetailPassed' in report
                and report['sameCityDetailPassed'] is None) or (empty is False and report.get('detailCase') in ('priced','unpriced')
                and report.get('sameCityDetailPassed') is True)
        checked=report.get('checkedAt');valid_time=isinstance(checked,str) and datetime.datetime.fromisoformat(checked.replace('Z','+00:00')).tzinfo is not None
        return isinstance(report,dict) and report.get('version') == 1 and report.get('kind') == 'georgia-local-browser-v1' \
            and report.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE and georgia_timing_fields(report) and report.get('passed') is True \
            and report.get('release') == plan['runtimeSha'] and report.get('nonce') == plan['nonce'] \
            and report.get('generationManifestSha256') == plan['generationManifestSha256'] and report.get('oracleSha256') == oracle_sha \
            and isinstance(oracle_sha,str) and re.fullmatch(r'[a-f0-9]{64}',oracle_sha) \
            and checked_georgia_target(report.get('georgiaTarget')) == checked_georgia_target(plan.get('georgiaTarget')) \
            and all(report.get(key) is True for key in ('catalogPassed','filterPassed','paginationPassed','identityPassed',
                'readOnlyBrowserFence','generationPinnedPassed','backNavigationPassed')) and detail and valid_time \
            and (rows is None or type(rows) is int and rows >= 0 and empty == (rows == 0)) \
            and all(type(report.get(key)) is int and report[key] == 0 for key in ('productionMutations','directSupplierApiRequests','unexpectedRequests')) \
            and type(report.get('apiRequests')) is int and 6 <= report['apiRequests'] <= 32 \
            and type(report.get('siteRequests')) is int and report['apiRequests'] <= report['siteRequests'] <= 256 \
            and type(report.get('elapsedMs')) in (int,float) and math.isfinite(report['elapsedMs']) and 0 <= report['elapsedMs'] <= 240000
    except (ReleaseError,KeyError,TypeError,ValueError,AttributeError):
        return False


def green_local_binding_ready():
    proof, rows = GREEN_LOCAL_EXACT_SOURCE_PROOF, GREEN_LOCAL_REVIEWED_FILES
    if not (isinstance(proof, dict) and set(proof) == {'version','kind','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','manifestSha256','files'}
            and proof.get('version') == 1 and proof.get('kind') == 'catalog-green-local-source-v1'
            and proof.get('retainedRuntime') == GREEN_LOCAL_RETAINED and type(proof.get('files')) is int
            and proof['files'] > 0 and len(rows) == proof['files'] and len(GREEN_LOCAL_CODE_FILES) == len(rows)
            and GREEN_LOCAL_REQUIRED_FILES <= GREEN_LOCAL_CODE_FILES
            and all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha','runtimeTree'))
            and proof['runtimeSha'] != GREEN_LOCAL_RETAINED
            and all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256','manifestSha256'))):
        return False
    for row in rows:
        if not (isinstance(row,dict) and set(row) == {'path','beforeMode','afterMode','beforeSha256','afterSha256'}
                and isinstance(row.get('path'),str) and row['path'] and not row['path'].startswith('/')
                and not re.search(r'[\x00-\x1f\x7f\\]',row['path']) and all(part not in ('','.','..') for part in row['path'].split('/'))):
            return False
        for prefix in ('before','after'):
            if not ((row[prefix+'Mode'] is None and row[prefix+'Sha256'] is None) or
                    row[prefix+'Mode'] in ('100644','100755') and isinstance(row[prefix+'Sha256'],str)
                    and re.fullmatch(r'[a-f0-9]{64}',row[prefix+'Sha256'])):
                return False
        if row['beforeMode'] == row['afterMode'] and row['beforeSha256'] == row['afterSha256']:
            return False
    return [row['path'] for row in rows] == sorted(GREEN_LOCAL_CODE_FILES) and sha(json.dumps(rows,separators=(',',':')).encode()) == proof['manifestSha256']


def green_local_identity(plan):
    return green_local_binding_ready() and isinstance(plan,dict) and plan.get('codeScope') == GREEN_LOCAL_CODE_SCOPE and \
        plan.get('retainedRuntime') == GREEN_LOCAL_RETAINED and all(plan.get(key) == GREEN_LOCAL_EXACT_SOURCE_PROOF[key]
            for key in ('runtimeSha','runtimeTree','runtimeDiffSha256')) and \
        plan.get('acceptancePolicy') == GREEN_LOCAL_TIMING_POLICY and 'countAcceptance' not in plan


def green_local_plan(plan):
    return green_local_identity(plan) and isinstance(plan.get('runtimeFiles'),list) and \
        len(plan['runtimeFiles']) == len(GREEN_LOCAL_CODE_FILES) and all(isinstance(name,str) for name in plan['runtimeFiles']) and \
        set(plan['runtimeFiles']) == GREEN_LOCAL_CODE_FILES


def green_observed_timing(plan):
    return code_update(plan) and green_local_identity(plan)


def green_timing_fields(value):
    return isinstance(value,dict) and value.get('timingPolicy') == GREEN_LOCAL_TIMING_POLICY and \
        value.get('speedGateRequired') is False and 'speedPassed' in value and value['speedPassed'] is None and \
        value.get('timingObserved') is True


def checked_green_target(value):
    need(isinstance(value,dict) and set(value) == {'generationId','manifestSha256'} and
         isinstance(value.get('generationId'),str) and re.fullmatch(r'gen_green_[1-9][0-9]*_[1-9][0-9]*',value['generationId']) and
         isinstance(value.get('manifestSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['manifestSha256']), 'green_target')
    return dict(value)


def green_local_source_passed(value,plan):
    exact=GREEN_LOCAL_EXACT_SOURCE_PROOF
    return green_local_plan(plan) and isinstance(value,dict) and set(value) == set(exact) and all(
        type(value[key]) is type(expected) and value[key] == expected for key,expected in exact.items())


def green_local_fixture_passed(value,plan):
    names=[str(width)+'-'+kind+'.png' for width in (390,1440) for kind in ('catalog','detail')]
    return green_local_plan(plan) and isinstance(value,dict) and value.get('version') == 1 and \
        value.get('kind') == 'green-local-fixtures-v1' and value.get('mode') == 'controlled-runtime-fixture' and value.get('runtimeSha') == plan.get('runtimeSha') and value.get('runtimeTree') == plan.get('runtimeTree') and \
        value.get('reviewedManifestSha256') == GREEN_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'] and value.get('passed') is True and \
        isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) and value.get('cases') == 6 and \
        isinstance(value.get('screenshots'),list) and len(value['screenshots']) == 4 and all(isinstance(row,dict) and row.get('name') == names[index] and
            isinstance(row.get('sha256'),str) and re.fullmatch(r'[a-f0-9]{64}',row['sha256']) and type(row.get('bytes')) is int and row['bytes'] > 24
            for index,row in enumerate(value['screenshots']))



def checked_green_manifest(manifest, target):
    """Validate the actual Green builder contract, including its complete raw
    source proof. The installed manifest contains SOURCE.json inline; its
    descriptor binds those same bytes kept in the private generation archive."""
    target=checked_green_target(target)
    need(isinstance(manifest,dict) and manifest.get('version') == 1 and manifest.get('schemaVersion') == 1
         and manifest.get('kind') == 'green-local-generation-v1' and manifest.get('market') == 'green'
         and manifest.get('vehicleMarket') == 'japan' and 'minimumYear' in manifest and manifest['minimumYear'] is None
         and manifest.get('generationId') == target['generationId'] and manifest.get('prepared') is True
         and manifest.get('published') is False and manifest.get('activationAuthorized') is False
         and manifest.get('pricingRuntimeSha') == GREEN_LOCAL_RETAINED
         and isinstance(manifest.get('greenBundledKnowledgeReceiptSha256'),str)
         and re.fullmatch(r'[a-f0-9]{64}',manifest['greenBundledKnowledgeReceiptSha256'])
         and type(manifest.get('rows')) is int and 0 <= manifest['rows'] <= 9007199254740991
         and type(manifest.get('sourceRows')) is int and manifest['rows'] <= manifest['sourceRows'] <= 9007199254740991,
         'green_manifest')
    source=manifest.get('source');need(isinstance(source,dict), 'green_source')
    identity=source.get('sourceIdentity');proof=source.get('paginationProof')
    need(set(source) == {'version','kind','market','sourceRoot','sourceIdentity','sourceCollectionSha','sourceObservedAt','captureComplete','paginationProof'}
         and source.get('version') == 1 and source.get('kind') == 'green-generation-source-v1'
         and source.get('market') == 'green' and source.get('captureComplete') is True
         and isinstance(identity,dict) and set(identity) == {'runId','attempt','revision'}
         and all(isinstance(identity.get(key),str) and re.fullmatch(r'[1-9][0-9]*',identity[key]) for key in ('runId','attempt'))
         and isinstance(identity.get('revision'),str) and re.fullmatch(r'[a-f0-9]{40}',identity['revision'])
         and source.get('sourceRoot') == 'catalog/market-rebuild/v1/green/runs/'+identity['runId']+'/'+identity['attempt']+'/source/'
         and isinstance(source.get('sourceCollectionSha'),str) and re.fullmatch(r'[a-f0-9]{64}',source['sourceCollectionSha'])
         and source.get('sourceObservedAt') == manifest.get('sourceObservedAt'), 'green_source')
    for key in ('sourceObservedAt','pricingAsOf'):
        value=manifest.get(key)
        need(isinstance(value,str) and re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z',value), 'green_manifest_time')
        try: datetime.datetime.fromisoformat(value.replace('Z','+00:00'))
        except ValueError: need(False, 'green_manifest_time')
    need(manifest['sourceObservedAt'] <= manifest['pricingAsOf'], 'green_manifest_time')
    count=manifest['sourceRows'];pages=max(1,(count+49)//50)
    need(isinstance(proof,dict) and proof.get('version') == 1 and proof.get('kind') == 'green-declared-stock-pagination-proof-v1'
         and proof.get('scopeSha256') == GREEN_SOURCE_SCOPE_SHA256 and type(proof.get('pageSize')) is int and proof['pageSize'] == 50
         and all(type(proof.get(key)) is int and proof[key] == count for key in ('providerReportedCount','rawRows','uniqueSourceIds'))
         and type(proof.get('pageCount')) is int and proof['pageCount'] == pages
         and all(proof.get(key) is True for key in ('fixedRequestScope','stableTotalCount','exactPageCardinality','uniqueIds'))
         and type(proof.get('terminalOffset')) is int and proof['terminalOffset'] == (pages-1)*50
         and type(proof.get('terminalRows')) is int and proof['terminalRows'] == count-(pages-1)*50
         and proof.get('upstreamAtomicSnapshot') is False, 'green_source_pagination')
    need(all(isinstance(manifest.get(key),str) and re.fullmatch(r'[a-f0-9]{64}',manifest[key]) for key in
             ('contextReceiptSha256','pricingReceiptSha256','sourceSnapshotSha256','filterSemanticsSha256')),
         'green_manifest_digest')
    files=manifest.get('files');need(isinstance(files,dict), 'green_manifest_files')
    required={'details':'details.sqlite','query':'query.sqlite','semantics':'FILTER_SEMANTICS.json','fx':'FX_RECEIPT.json',
              'context':'RUNTIME_CONTEXT.json','source':'SOURCE.json','normalized':'NORMALIZED.json',
              'reconciliation':'RECONCILIATION.json','dispositions':'DISPOSITIONS.ndjson'}
    need(set(files) == set(required), 'green_manifest_files')
    for key,name in required.items():
        row=files[key]
        need(isinstance(row,dict) and set(row) == {'name','bytes','sha256'} and row.get('name') == name
             and type(row.get('bytes')) is int and (row['bytes'] > 0 or name == 'DISPOSITIONS.ndjson' and row['bytes'] == 0 and count == 0)
             and isinstance(row.get('sha256'),str) and re.fullmatch(r'[a-f0-9]{64}',row['sha256']), 'green_manifest_file')
    source_raw=json_bytes(source)
    need(files['source']['bytes'] == len(source_raw) and files['source']['sha256'] == sha(source_raw), 'green_source_descriptor')
    if count == 0:
        need(files['dispositions']['bytes'] == 0 and files['dispositions']['sha256'] == sha(b''), 'green_empty_dispositions')
    reconciliation=manifest.get('reconciliation')
    need(isinstance(reconciliation,dict) and reconciliation.get('version') == 1
         and reconciliation.get('kind') == 'green-generation-reconciliation-v1' and reconciliation.get('market') == 'green'
         and reconciliation.get('generationId') == target['generationId'] and reconciliation.get('allInputRowsAccountedFor') is True
         and reconciliation.get('sourceRows') == count and reconciliation.get('processedRows') == count
         and reconciliation.get('admittedRows') == manifest['rows'] and type(reconciliation.get('excludedRows')) is int
         and reconciliation['excludedRows'] == count-manifest['rows'] and reconciliation.get('sourceApiCalls') == 0
         and reconciliation.get('otherMarketsWritten') is False and reconciliation.get('missingValuesInvented') is False,
         'green_reconciliation')
    return manifest


def read_green_generation_manifest(target):
    target=checked_green_target(target)
    directory=GREEN_LOCAL_ROOT / 'generations' / target['generationId'];info=directory.lstat()
    need(stat.S_ISDIR(info.st_mode) and not stat.S_ISLNK(info.st_mode) and info.st_uid == 0
         and stat.S_IMODE(info.st_mode) in (0o555,0o755), 'green_generation_directory')
    manifest_file=directory / 'GENERATION.json';info=manifest_file.lstat()
    need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
         and stat.S_IMODE(info.st_mode) in (0o400,0o444) and 0 < info.st_size <= 1024*1024, 'green_manifest_file')
    raw=manifest_file.read_bytes();need(len(raw) == info.st_size and sha(raw) == target['manifestSha256'], 'green_manifest_hash')
    return checked_green_manifest(json.loads(raw),target)


def read_green_local_target():
    for directory in (GREEN_LOCAL_ROOT,GREEN_LOCAL_ROOT / 'generations'):
        info=directory.lstat()
        need(stat.S_ISDIR(info.st_mode) and not stat.S_ISLNK(info.st_mode) and info.st_uid == 0
             and stat.S_IMODE(info.st_mode) in (0o555,0o755), 'green_directory')
    pointer=GREEN_LOCAL_ROOT / 'accepted.json';info=pointer.lstat()
    need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
         and stat.S_IMODE(info.st_mode) in (0o400,0o600) and 0 < info.st_size <= 4096, 'green_pointer')
    raw=pointer.read_bytes();value=json.loads(raw)
    need(isinstance(value,dict) and set(value) == {'version','kind','market','current','rollback'}
         and value.get('version') == 1 and value.get('kind') == 'green-local-accepted-v1' and value.get('market') == 'green', 'green_pointer')
    target=checked_green_target(value.get('current'))
    if value.get('rollback') is not None: checked_green_target(value['rollback'])
    read_green_generation_manifest(target)
    need(pointer.read_bytes() == raw, 'green_pointer_changed')
    return target


def assert_green_preserved_targets(plan):
    need(read_green_local_target() == checked_green_target(plan.get('greenTarget')), 'green_target_changed')
    checked_green_knowledge_binding(plan['greenTarget'],plan.get('greenBundledKnowledge'))
    need(read_korea_local_target() == checked_korea_target(plan.get('preservedKoreaTarget')), 'green_korea_target_changed')
    need(read_uae_local_target() == checked_uae_target(plan.get('preservedUaeTarget')), 'green_uae_target_changed')


def add_green_local_mount(plan,env,mounts,binds,candidate_env):
    need(green_observed_timing(plan), 'green_mount_scope');assert_green_preserved_targets(plan)
    for market,root,mount in (('korea',KOREA_LOCAL_ROOT,KOREA_LOCAL_MOUNT),('uae',UAE_LOCAL_ROOT,UAE_LOCAL_MOUNT)):
        retained=[row for row in mounts if row.get('Destination') == mount]
        entry='CATALOG_'+market.upper()+'_LOCAL_ROOT'
        need(env.get(entry) == mount and len(retained) == 1 and retained[0].get('Type') == 'bind'
             and retained[0].get('Source') == str(root) and retained[0].get('RW') is False
             and binds.count(str(root)+':'+mount+':ro') == 1 and candidate_env.count(entry+'='+mount) == 1,
             'green_'+market+'_mount')
    need('CATALOG_GREEN_LOCAL_ROOT' not in env and not any(row.get('Destination') == GREEN_LOCAL_MOUNT
         or row.get('Source') == str(GREEN_LOCAL_ROOT) for row in mounts)
         and not any(row.split('=',1)[0] == 'CATALOG_GREEN_LOCAL_ROOT' for row in candidate_env), 'green_mount_collision')
    return (list(binds)+[str(GREEN_LOCAL_ROOT)+':'+GREEN_LOCAL_MOUNT+':ro'],
            list(candidate_env)+['CATALOG_GREEN_LOCAL_ROOT='+GREEN_LOCAL_MOUNT])


def green_local_pricing_passed(proof,plan):
    p=proof.get('greenLocalPricingProjection') if isinstance(proof,dict) else None
    return green_local_identity(plan) and isinstance(p,dict) and p.get('version') == 1 \
        and p.get('kind') == 'green-local-pricing-projection-v1' and p.get('runtimeSha') == plan.get('runtimeSha') \
        and p.get('retainedRuntime') == GREEN_LOCAL_RETAINED and p.get('reviewedManifestSha256') == GREEN_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'] \
        and p.get('originalPricingFiles') == GREEN_LOCAL_PRICING_ORIGINALS \
        and all(p.get(key) is True for key in ('formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged','encyclopediaBytesPreserved')) \
        and proof.get('protectedPricingPathsUnchanged') is False and proof.get('otherProtectedPricingPathsUnchanged') is True \
        and proof.get('runtimeSha') == plan.get('runtimeSha') and proof.get('runtimeTree') == plan.get('runtimeTree') \
        and proof.get('pricingRuntimeSha') == '64c6338e0db23c8999096bceefbf113c0136fe15' \
        and proof.get('pricingRuntimeTree') == 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3' \
        and proof.get('retainedPricingToServingDiffSha256') == '6d9c5e4c9b78f3afb0297d0ddf84fe89f2b9dacf409fbce706b61214c7624060' \
        and 'sharedPricingExportOnly' not in proof


def green_local_image_passed(image,plan):
    # The transport plan carries the fixed runtime identity. The complete
    # reviewed file list belongs to the separately sealed image receipt.
    return isinstance(image,dict) and green_local_identity(plan) and green_local_plan(image) \
        and ('runtimeFiles' not in plan or green_local_plan(plan)) \
        and all(image.get(key) == plan.get(key) for key in ('codeScope','retainedRuntime',
            'runtimeSha','runtimeTree','runtimeDiffSha256','acceptancePolicy')) \
        and image.get('protectedPathExceptions') == GREEN_LOCAL_PROTECTED_EXCEPTIONS \
        and green_local_source_passed(image.get('greenLocalReviewedSource'),image) \
        and green_local_fixture_passed(image.get('greenLocalFixtures'),image) \
        and green_local_pricing_passed(image.get('servingCompatibility'),plan)


GREEN_BUNDLED_SCOPES = ('/app/data/catalog/vehicle-encyclopedia-v2', '/app/data/catalog/knowledge-core',
    '/app/data/catalog/power-reference/30-minute-power.json', '/app/data/catalog/power-knowledge/vehicles.json')
GREEN_BUNDLED_ARCHIVES = (GREEN_BUNDLED_SCOPES[0]+'/chunks', GREEN_BUNDLED_SCOPES[1]+'/chunks',
    GREEN_BUNDLED_SCOPES[0]+'/manifest.json', GREEN_BUNDLED_SCOPES[1]+'/manifest.json',
    GREEN_BUNDLED_SCOPES[2], GREEN_BUNDLED_SCOPES[3])
GREEN_BUNDLED_MAX_BYTES = 512 * 1024 * 1024


def green_container_path(value):
    need(isinstance(value,str) and value.startswith('/') and not value.startswith('//') and not re.search(r'[\x00-\x1f\x7f\\]',value)
         and str(Path(value)) == value and not any(part in ('.','..') for part in value.split('/')), 'green_knowledge_path')
    return Path(value)


def green_knowledge_mount_guard(container):
    """All effective and requested Docker mount representations are checked.
    Read-only mounts still override Git data and are therefore rejected here."""
    scopes=[Path(name) for name in GREEN_BUNDLED_SCOPES]
    def destination(value):
        target=green_container_path(value)
        need(all(target != scope and target not in scope.parents and scope not in target.parents for scope in scopes),
             'green_knowledge_mount_override')
    need(isinstance(container,dict) and isinstance(container.get('Mounts'),list)
         and isinstance(container.get('HostConfig'),dict) and isinstance(container.get('Config'),dict), 'green_knowledge_mounts')
    for row in container['Mounts']:
        need(isinstance(row,dict), 'green_knowledge_mounts');destination(row.get('Destination'))
    config=container['HostConfig']
    need(type(config.get('ReadonlyRootfs')) is bool, 'green_knowledge_rootfs')
    binds=[] if config.get('Binds') is None else config['Binds']
    need(isinstance(binds,list), 'green_knowledge_mounts')
    for row in binds:
        need(isinstance(row,str) and 2 <= len(row.split(':')) <= 3, 'green_knowledge_mounts')
        destination(row.split(':')[1])
    mounts=[] if config.get('Mounts') is None else config['Mounts']
    need(isinstance(mounts,list), 'green_knowledge_mounts')
    for row in mounts:
        need(isinstance(row,dict) and ('Target' in row or 'Destination' in row)
             and not ('Target' in row and 'Destination' in row and row['Target'] != row['Destination']), 'green_knowledge_mounts')
        destination(row.get('Target',row.get('Destination')))
    tmpfs={} if config.get('Tmpfs') is None else config['Tmpfs']
    volumes={} if container['Config'].get('Volumes') is None else container['Config']['Volumes']
    need(isinstance(tmpfs,dict) and isinstance(volumes,dict) and config.get('VolumesFrom') in (None,[]), 'green_knowledge_mounts')
    for target in (*tmpfs,*volumes):destination(target)
    return config['ReadonlyRootfs']


def checked_green_bundled_knowledge(proof):
    fields={'version','kind','runtimeSha','runtimeTree','imageId','gitInventorySha256','receiptSha256','files','bytes',
        'verifiedArchiveFiles','verifiedArchiveBytes','archivesRead','rootFilesystemReadOnly','mountOverridesPresent','filesystemEqualityVerified'}
    need(isinstance(proof,dict) and set(proof) == fields and proof.get('version') == 1
         and proof.get('kind') == 'green-accepted-bundled-knowledge-v1'
         and proof.get('runtimeSha') == GREEN_LOCAL_RETAINED and proof.get('runtimeTree') == GREEN_BUNDLED_RUNTIME_TREE
         and proof.get('imageId') == GREEN_LOCAL_RETAINED_IMAGE
         and proof.get('gitInventorySha256') == GREEN_BUNDLED_GIT_INVENTORY_SHA256
         and isinstance(proof.get('receiptSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',proof['receiptSha256'])
         and type(proof.get('files')) is int and proof['files'] == 143
         and type(proof.get('verifiedArchiveFiles')) is int and proof['verifiedArchiveFiles'] == 157
         and type(proof.get('archivesRead')) is int and proof['archivesRead'] == 6
         and type(proof.get('bytes')) is int and type(proof.get('verifiedArchiveBytes')) is int
         and 0 < proof['bytes'] <= proof['verifiedArchiveBytes'] <= GREEN_BUNDLED_MAX_BYTES
         and type(proof.get('rootFilesystemReadOnly')) is bool and proof.get('mountOverridesPresent') is False
         and proof.get('filesystemEqualityVerified') is True, 'green_knowledge_proof')
    return proof


def checked_green_knowledge_binding(target,proof):
    proof=checked_green_bundled_knowledge(proof)
    manifest=read_green_generation_manifest(target)
    need(manifest['greenBundledKnowledgeReceiptSha256'] == proof['receiptSha256'], 'green_knowledge_generation_binding')
    return manifest


def green_archive_stat(response,filename,directory):
    value=response.getheader('X-Docker-Container-Path-Stat')
    need(isinstance(value,str) and 0 < len(value) <= 8192, 'green_knowledge_stat')
    try:statistic=json.loads(base64.b64decode(value,validate=True))
    except (ValueError,TypeError):need(False,'green_knowledge_stat')
    # Docker's API uses Go FileMode: bit 31 is a directory; all other type
    # flags, links and special modes are rejected rather than followed.
    need(isinstance(statistic,dict) and statistic.get('name') == Path(filename).name
         and type(statistic.get('size')) is int and statistic['size'] >= 0
         and type(statistic.get('mode')) is int and statistic['mode'] & ~0o777 == ((1 << 31) if directory else 0)
         and statistic.get('linkTarget') == '', 'green_knowledge_stat')
    return statistic


class GreenArchiveReader:
    def __init__(self,response,budget):self.response=response;self.budget=budget
    def read(self,size):
        need(type(size) is int and size >= 0 and time.monotonic() < self.budget['deadline'], 'green_knowledge_archive_bound')
        raw=self.response.read(min(size,64*1024,GREEN_BUNDLED_MAX_BYTES-self.budget['bytes']+1))
        self.budget['bytes']+=len(raw)
        need(self.budget['bytes'] <= GREEN_BUNDLED_MAX_BYTES and time.monotonic() < self.budget['deadline'], 'green_knowledge_archive_bound')
        return raw


def verify_green_bundled_knowledge(container):
    """Hash exact Git-bound accepted FS inputs through read-only Docker archives.
    Nothing is extracted, executed or written, and no file content is returned.
    Whole chunk directories prove absence of extra reader-matching filenames."""
    readonly=green_knowledge_mount_guard(container)
    need(container.get('Image') == GREEN_LOCAL_RETAINED_IMAGE
         and env_map(container).get('AVTOCENA_RELEASE_SHA') == GREEN_LOCAL_RETAINED
         and re.fullmatch(r'[a-f0-9]{64}',container.get('Id','')), 'green_knowledge_runtime')
    inventory=sorted(GREEN_BUNDLED_GIT_FILES+GREEN_BUNDLED_ANCILLARY_GIT_FILES,key=lambda row:row['path'])
    need(len(inventory) == 157 and len(GREEN_BUNDLED_GIT_FILES) == 143
         and len({row['path'] for row in inventory}) == 157
         and canonical_sha(inventory) == GREEN_BUNDLED_GIT_INVENTORY_SHA256, 'green_knowledge_inventory')
    expected={row['path']:row['gitBlobSha1'] for row in inventory};found={}
    budget={'bytes':0,'deadline':time.monotonic()+120}
    def request(method,filename):
        need(time.monotonic() < budget['deadline'], 'green_knowledge_archive_bound')
        connection=Docker();connection.timeout=min(30,max(1,budget['deadline']-time.monotonic()))
        try:
            connection.request(method,'/containers/'+container['Id']+'/archive?'+urlencode({'path':filename}))
            response=connection.getresponse();need(response.status == 200, 'green_knowledge_archive_http')
            return connection,response
        except BaseException:connection.close();raise
    parents=sorted({str(parent) for filename in GREEN_BUNDLED_ARCHIVES for parent in Path(filename).parents if str(parent) != '/'})
    def ancestor_stats():
        result={}
        for filename in parents:
            connection,response=request('HEAD',filename)
            try:result[filename]=green_archive_stat(response,filename,True);need(response.read(1) == b'', 'green_knowledge_head_body')
            finally:connection.close()
        return result
    try:
        ancestors=ancestor_stats()
        for filename in GREEN_BUNDLED_ARCHIVES:
            directory=filename.endswith('/chunks');relative=filename.removeprefix('/app/')
            chosen={name:oid for name,oid in expected.items() if name.startswith(relative+'/')} if directory else {relative:expected[relative]}
            root=Path(filename).name;members={};root_seen=False
            connection,response=request('GET',filename)
            try:
                statistic=green_archive_stat(response,filename,directory);reader=GreenArchiveReader(response,budget)
                with tarfile.open(fileobj=reader,mode='r|') as archive:
                    for member in archive:
                        name=member.name.rstrip('/') if member.isdir() else member.name
                        need(isinstance(name,str) and name and not name.startswith('/') and not re.search(r'[\x00-\x1f\x7f\\]',name)
                             and all(part not in ('','.','..') for part in name.split('/')) and not member.linkname,
                             'green_knowledge_archive_member')
                        if directory and name == root and member.isdir():
                            need(not root_seen and member.size == 0,'green_knowledge_archive_member');root_seen=True;continue
                        full=relative+'/'+name[len(root)+1:] if directory and name.startswith(root+'/') else relative if not directory and name == root else None
                        need(member.isfile() and full in chosen and full not in members
                             and type(member.size) is int and 0 < member.size <= 64*1024*1024,
                             'green_knowledge_archive_member')
                        if not directory:need(member.size == statistic['size'], 'green_knowledge_archive_size')
                        blob=hashlib.sha1(b'blob '+str(member.size).encode()+b'\0');digest=hashlib.sha256();size=0
                        source=archive.extractfile(member);need(source is not None,'green_knowledge_archive_member')
                        with source:
                            for raw in iter(lambda:source.read(64*1024),b''):size+=len(raw);blob.update(raw);digest.update(raw)
                        need(size == member.size and blob.hexdigest() == chosen[full], 'green_knowledge_file_hash')
                        members[full]={'path':full,'gitBlobSha1':chosen[full],'bytes':size,'sha256':digest.hexdigest()}
                    # Drain the tar stream, including buffered bytes, so a
                    # concatenated archive cannot hide after an end marker.
                    while True:
                        trailing=archive.fileobj.read(64*1024)
                        if not trailing:break
                        need(not any(trailing), 'green_knowledge_archive_trailer')
                need(set(members) == set(chosen) and (root_seen or not directory), 'green_knowledge_file_set')
                found.update(members)
            finally:connection.close()
        need(set(found) == set(expected) and ancestor_stats() == ancestors, 'green_knowledge_files_changed')
        selected=[found[row['path']] for row in GREEN_BUNDLED_GIT_FILES]
        receipt={'version':1,'kind':'green-bundled-knowledge-v1','runtimeSha':GREEN_LOCAL_RETAINED,
                 'runtimeTree':GREEN_BUNDLED_RUNTIME_TREE,'files':selected}
        return checked_green_bundled_knowledge({'version':1,'kind':'green-accepted-bundled-knowledge-v1',
            'runtimeSha':GREEN_LOCAL_RETAINED,'runtimeTree':GREEN_BUNDLED_RUNTIME_TREE,'imageId':GREEN_LOCAL_RETAINED_IMAGE,
            'gitInventorySha256':GREEN_BUNDLED_GIT_INVENTORY_SHA256,'receiptSha256':canonical_sha(receipt),
            'files':len(selected),'bytes':sum(row['bytes'] for row in selected),'verifiedArchiveFiles':len(found),
            'verifiedArchiveBytes':sum(row['bytes'] for row in found.values()),'archivesRead':len(GREEN_BUNDLED_ARCHIVES),
            'rootFilesystemReadOnly':readonly,'mountOverridesPresent':False,'filesystemEqualityVerified':True})
    except ReleaseError:raise
    except Exception:need(False,'green_knowledge_archive_read')


def green_live_passed(report,plan,oracle_sha,rows=None):
    try:
        empty=report.get('emptyComplete')
        detail=(empty is True and report.get('detailCase') == 'not_applicable_complete_empty' and 'sameCityDetailPassed' in report
                and report['sameCityDetailPassed'] is None) or (empty is False and report.get('detailCase') in ('priced','unpriced')
                and report.get('sameCityDetailPassed') is True)
        checked=report.get('checkedAt');valid_time=isinstance(checked,str) and datetime.datetime.fromisoformat(checked.replace('Z','+00:00')).tzinfo is not None
        return isinstance(report,dict) and report.get('version') == 1 and report.get('kind') == 'green-local-browser-v1' \
            and report.get('codeScope') == GREEN_LOCAL_CODE_SCOPE and green_timing_fields(report) and report.get('passed') is True \
            and report.get('release') == plan['runtimeSha'] and report.get('nonce') == plan['nonce'] \
            and report.get('generationManifestSha256') == plan['generationManifestSha256'] and report.get('oracleSha256') == oracle_sha \
            and isinstance(oracle_sha,str) and re.fullmatch(r'[a-f0-9]{64}',oracle_sha) \
            and checked_green_target(report.get('greenTarget')) == checked_green_target(plan.get('greenTarget')) \
            and all(report.get(key) is True for key in ('catalogPassed','filterPassed','paginationPassed','identityPassed',
                'readOnlyBrowserFence','generationPinnedPassed','backNavigationPassed')) and detail and valid_time \
            and (rows is None or type(rows) is int and rows >= 0 and empty == (rows == 0)) \
            and all(type(report.get(key)) is int and report[key] == 0 for key in ('productionMutations','directSupplierApiRequests','unexpectedRequests')) \
            and type(report.get('apiRequests')) is int and 6 <= report['apiRequests'] <= 32 \
            and type(report.get('siteRequests')) is int and report['apiRequests'] <= report['siteRequests'] <= 256 \
            and type(report.get('elapsedMs')) in (int,float) and math.isfinite(report['elapsedMs']) and 0 <= report['elapsedMs'] <= 240000
    except (ReleaseError,KeyError,TypeError,ValueError,AttributeError):
        return False


def japan_observed_timing(plan):
    return code_update(plan) and code_scope(plan) == JAPAN_STABILITY_CODE_SCOPE and \
        plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY



def checked_japan_stability_image_files(files, observed, retained_runtime=JAPAN_STABILITY_RETAINED, count_acceptance=None):
    """Both image admission phases use the same exact historical profiles."""
    need(isinstance(files, list) and all(isinstance(name, str) for name in files)
         and len(files) == len(set(files)), 'code_image_receipt')
    profiles = (JAPAN_STABILITY_CODE_FILES, JAPAN_STABILITY_UI_CODE_FILES, JAPAN_STABILITY_POWER_CODE_FILES,
                JAPAN_STABILITY_RAILS_CODE_FILES, JAPAN_STABILITY_HOME_CODE_FILES, JAPAN_STABILITY_METADATA_CODE_FILES,
                JAPAN_STABILITY_PRICE_SORT_CODE_FILES, JAPAN_STABILITY_EXACT_COUNT_CODE_FILES,
                JAPAN_STABILITY_SOURCE_COUNT_CODE_FILES, JAPAN_STABILITY_MODEL_CURSOR_CODE_FILES,
                *JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES)
    selected = next((profile for profile in profiles if profile and set(files) == profile), None)
    need(selected is not None, 'code_image_receipt')
    need(selected != COOKIE_NOTICE_CODE_FILES or cookie_notice_binding_ready(), 'code_cookie_notice_unbound')
    need(selected != NUMERIC_COUNT_UI_CODE_FILES or numeric_count_ui_binding_ready(), 'code_numeric_count_ui_unbound')
    need(selected != STRICT_NUMERIC_COUNT_UI_CODE_FILES or strict_numeric_count_ui_binding_ready(), 'code_strict_numeric_count_ui_unbound')
    need(selected != JAPAN_SANCTIONS_UI_CODE_FILES or japan_sanctions_ui_binding_ready(), 'code_japan_sanctions_ui_unbound')
    need(selected != SELECTION_CITY_SHARING_CODE_FILES or selection_city_sharing_binding_ready(), 'code_selection_city_sharing_unbound')
    need(selected != JAPAN_MINI_RELATED_COUNT_CODE_FILES or japan_mini_related_count_binding_ready(), 'code_japan_mini_related_count_unbound')
    need(selected != SELECTION_SOCIAL_PREVIEW_CODE_FILES or selection_social_preview_binding_ready(), 'code_selection_social_preview_unbound')
    need(selected != SELECTION_SHARING_COMPATIBILITY_CODE_FILES or selection_sharing_compatibility_binding_ready(), 'code_selection_sharing_compatibility_unbound')
    need(selected != SHARING_RESTORATION_CODE_FILES or sharing_restoration_binding_ready(), 'code_sharing_restoration_unbound')
    need(selected != SELECTION_USABILITY_CODE_FILES or selection_usability_binding_ready(), 'code_selection_usability_unbound')
    need(selected != SELECTION_ENTRY_CODE_FILES or selection_entry_binding_ready(), 'code_selection_entry_unbound')
    need(selected != JAPAN_CHASSIS_RELIABILITY_CODE_FILES or japan_chassis_reliability_binding_ready(), 'code_japan_chassis_reliability_unbound')
    need(selected != JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_FILES or japan_chassis_source_recovery_binding_ready(), 'code_japan_chassis_source_recovery_unbound')
    need(selected != JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_FILES or japan_chassis_fixture_compatibility_binding_ready(), 'code_japan_chassis_fixture_compatibility_unbound')
    need(selected != JAPAN_CHASSIS_PUBLIC_DTO_CODE_FILES or japan_chassis_public_dto_binding_ready(), 'code_japan_chassis_public_dto_unbound')
    need(selected != JAPAN_DETAIL_FILTER_STABILITY_CODE_FILES or japan_detail_filter_stability_binding_ready(), 'code_japan_detail_filter_stability_unbound')
    need(selected != CATALOG_FILTER_CONTROLS_UI_CODE_FILES or catalog_filter_controls_ui_binding_ready(), 'code_catalog_filter_controls_ui_unbound')
    need(retained_runtime == (CATALOG_FILTER_CONTROLS_UI_RETAINED if selected == CATALOG_FILTER_CONTROLS_UI_CODE_FILES
                             else JAPAN_DETAIL_FILTER_STABILITY_RETAINED if selected == JAPAN_DETAIL_FILTER_STABILITY_CODE_FILES
                             else JAPAN_CHASSIS_PUBLIC_DTO_RETAINED if selected == JAPAN_CHASSIS_PUBLIC_DTO_CODE_FILES
                             else JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED if selected == JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_FILES
                             else JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED if selected == JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_FILES
                             else JAPAN_CHASSIS_RELIABILITY_RETAINED if selected == JAPAN_CHASSIS_RELIABILITY_CODE_FILES
                             else SELECTION_ENTRY_RETAINED if selected == SELECTION_ENTRY_CODE_FILES
                             else SELECTION_USABILITY_RETAINED if selected == SELECTION_USABILITY_CODE_FILES
                             else SHARING_RESTORATION_RETAINED if selected == SHARING_RESTORATION_CODE_FILES
                             else SELECTION_SHARING_COMPATIBILITY_RETAINED if selected == SELECTION_SHARING_COMPATIBILITY_CODE_FILES
                             else SELECTION_SOCIAL_PREVIEW_RETAINED if selected == SELECTION_SOCIAL_PREVIEW_CODE_FILES
                             else JAPAN_MINI_RELATED_COUNT_RETAINED if selected == JAPAN_MINI_RELATED_COUNT_CODE_FILES
                             else SELECTION_CITY_SHARING_RETAINED if selected == SELECTION_CITY_SHARING_CODE_FILES
                             else JAPAN_SANCTIONS_UI_RETAINED if selected == JAPAN_SANCTIONS_UI_CODE_FILES
                             else STRICT_NUMERIC_COUNT_UI_RETAINED if selected == STRICT_NUMERIC_COUNT_UI_CODE_FILES
                             else NUMERIC_COUNT_UI_RETAINED if selected == NUMERIC_COUNT_UI_CODE_FILES
                             else COOKIE_NOTICE_RETAINED if selected == COOKIE_NOTICE_CODE_FILES
                             else JAPAN_UI_PHOTO_RETAINED if selected == JAPAN_UI_PHOTO_CODE_FILES
                             else PRIVACY_UI_RETAINED if selected == PRIVACY_UI_CODE_FILES
                             else JAPAN_STABILITY_CATALOG_UI_RETAINED if selected in
                             (JAPAN_STABILITY_CATALOG_UI_CODE_FILES, JAPAN_STABILITY_ADMITTED_PRICING_CODE_FILES)
                             else JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED if selected in JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES
                             else JAPAN_STABILITY_MODEL_CURSOR_RETAINED if selected == JAPAN_STABILITY_MODEL_CURSOR_CODE_FILES
                             else JAPAN_STABILITY_SOURCE_COUNT_RETAINED if selected == JAPAN_STABILITY_SOURCE_COUNT_CODE_FILES
                             else JAPAN_STABILITY_EXACT_COUNT_RETAINED if selected == JAPAN_STABILITY_EXACT_COUNT_CODE_FILES
                             else JAPAN_STABILITY_PRICE_SORT_RETAINED if selected == JAPAN_STABILITY_PRICE_SORT_CODE_FILES
                             else JAPAN_STABILITY_RETAINED), 'code_stability_predecessor')
    need(type(observed) is bool and observed == (selected in
         (JAPAN_STABILITY_HOME_CODE_FILES, JAPAN_STABILITY_METADATA_CODE_FILES,
          JAPAN_STABILITY_PRICE_SORT_CODE_FILES, JAPAN_STABILITY_EXACT_COUNT_CODE_FILES,
          JAPAN_STABILITY_SOURCE_COUNT_CODE_FILES, JAPAN_STABILITY_MODEL_CURSOR_CODE_FILES,
          *JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES)), 'timing_policy_image_scope')
    need((count_acceptance == JAPAN_SOURCE_COUNT_POLICY if selected in (JAPAN_STABILITY_SOURCE_COUNT_CODE_FILES,
          JAPAN_STABILITY_MODEL_CURSOR_CODE_FILES, *JAPAN_STABILITY_SOURCE_PRICE_CODE_PROFILES)
          else count_acceptance is None or (selected == JAPAN_STABILITY_EXACT_COUNT_CODE_FILES
          and count_acceptance == JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY)), 'count_acceptance_image_scope')
    return selected


def serving_pricing_compatibility_passed(proof, plan):
    """Only the exact admitted-pricing profile may present the fixed byte proof."""
    if not isinstance(proof, dict) or not isinstance(plan, dict):
        return False
    if plan.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE:
        return georgia_local_pricing_passed(proof,plan)
    if plan.get('codeScope') == GREEN_LOCAL_CODE_SCOPE:
        return green_local_pricing_passed(proof,plan)
    if plan.get('codeScope') == KOREA_LOCAL_CODE_SCOPE:
        return korea_local_pricing_passed(proof,plan)
    if plan.get('codeScope') == UAE_LOCAL_CODE_SCOPE:
        return uae_local_pricing_passed(proof,plan)
    selected = None
    if plan.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE:
        try:
            selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
                plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY,
                plan.get('retainedRuntime'), plan.get('countAcceptance'))
        except ReleaseError:
            return False
    if selected not in (JAPAN_STABILITY_ADMITTED_PRICING_CODE_FILES, PRIVACY_UI_CODE_FILES, JAPAN_UI_PHOTO_CODE_FILES, COOKIE_NOTICE_CODE_FILES, NUMERIC_COUNT_UI_CODE_FILES, STRICT_NUMERIC_COUNT_UI_CODE_FILES, JAPAN_SANCTIONS_UI_CODE_FILES, SELECTION_CITY_SHARING_CODE_FILES, JAPAN_MINI_RELATED_COUNT_CODE_FILES, SELECTION_SOCIAL_PREVIEW_CODE_FILES, SELECTION_SHARING_COMPATIBILITY_CODE_FILES, SHARING_RESTORATION_CODE_FILES, SELECTION_USABILITY_CODE_FILES, SELECTION_ENTRY_CODE_FILES, JAPAN_CHASSIS_RELIABILITY_CODE_FILES, JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_FILES, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_FILES, JAPAN_CHASSIS_PUBLIC_DTO_CODE_FILES, JAPAN_DETAIL_FILTER_STABILITY_CODE_FILES, CATALOG_FILTER_CONTROLS_UI_CODE_FILES):
        return proof.get('protectedPricingPathsUnchanged') is True and \
            'sharedPricingExportOnly' not in proof and 'otherProtectedPricingPathsUnchanged' not in proof
    exact, exported, files = JAPAN_ADMITTED_PRICING_EXPORT_ONLY_PROOF, proof.get('sharedPricingExportOnly'), proof.get('pricingToServingFiles')
    return type(proof.get('version')) is int and proof['version'] == 1 and \
        proof.get('kind') == 'china-serving-pricing-compatibility-v1' and \
        all(isinstance(proof.get(key), str) and re.fullmatch('[a-f0-9]{40}', proof[key]) and proof[key] == plan.get(key)
            for key in ('runtimeSha', 'runtimeTree', 'pricingRuntimeSha', 'pricingRuntimeTree')) and \
        isinstance(proof.get('pricingToServingDiffSha256'), str) and bool(re.fullmatch('[a-f0-9]{64}', proof['pricingToServingDiffSha256'])) and \
        ('pricingToServingDiffSha256' not in plan or proof['pricingToServingDiffSha256'] == plan['pricingToServingDiffSha256']) and \
        isinstance(files, list) and all(isinstance(name, str) for name in files) and len(set(files)) == len(files) and \
        [name for name in files if any(name == prefix or name.startswith(prefix + '/') for prefix in CHINA_PROTECTED_PRICING_PATHS)] == [exact['file']] and \
        ('pricingToServingFiles' not in plan or isinstance(plan['pricingToServingFiles'], list) and
         all(isinstance(name, str) for name in plan['pricingToServingFiles']) and files == sorted(plan['pricingToServingFiles'])) and \
        proof.get('protectedPricingPathsUnchanged') is False and proof.get('otherProtectedPricingPathsUnchanged') is True and \
        isinstance(exported, dict) and set(exported) == set(exact) and \
        all(type(exported[key]) is type(value) and exported[key] == value for key, value in exact.items())


def privacy_ui_source_proof_passed(proof, plan):
    if not isinstance(proof, dict) or not isinstance(plan, dict):
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY,
            plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    expected = PRIVACY_UI_EXACT_SOURCE_PROOF
    return bool(PRIVACY_UI_CODE_FILES) and selected == PRIVACY_UI_CODE_FILES and expected.get('version') == 1 and \
        set(proof) == set(expected) and all(type(proof[key]) is type(value) and proof[key] == value for key, value in expected.items()) and \
        all(plan.get(key) == expected.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def japan_ui_photo_source_proof_passed(proof, plan):
    if not isinstance(proof, dict) or not isinstance(plan, dict):
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY,
            plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    expected = JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF
    return bool(JAPAN_UI_PHOTO_CODE_FILES) and selected == JAPAN_UI_PHOTO_CODE_FILES and expected.get('version') == 1 and \
        set(proof) == set(expected) and all(type(proof[key]) is type(value) and proof[key] == value for key, value in expected.items()) and \
        all(plan.get(key) == expected.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))



def cookie_notice_binding_ready():
    proof = COOKIE_NOTICE_EXACT_SOURCE_PROOF
    return bool(COOKIE_NOTICE_CODE_FILES) and isinstance(COOKIE_NOTICE_RETAINED, str) and \
        bool(re.fullmatch(r'[a-f0-9]{40}', COOKIE_NOTICE_RETAINED)) and \
        isinstance(COOKIE_NOTICE_RETAINED_IMAGE, str) and bool(re.fullmatch(r'sha256:[a-f0-9]{64}', COOKIE_NOTICE_RETAINED_IMAGE)) and \
        all(isinstance(proof.get(key), str) and bool(re.fullmatch(r'[a-f0-9]{40}', proof[key])) for key in ('runtimeSha', 'runtimeTree')) and \
        all(isinstance(proof.get(key), str) and bool(re.fullmatch(r'[a-f0-9]{64}', proof[key])) for key in ('runtimeDiffSha256', 'manifestSha256')) and \
        proof.get('retainedRuntime') == COOKIE_NOTICE_RETAINED and proof.get('files') == len(COOKIE_NOTICE_CODE_FILES)


def cookie_notice_source_proof_passed(proof, plan):
    if not cookie_notice_binding_ready() or not isinstance(proof, dict) or not isinstance(plan, dict):
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY,
            plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    expected = COOKIE_NOTICE_EXACT_SOURCE_PROOF
    return selected == COOKIE_NOTICE_CODE_FILES and expected.get('version') == 1 and \
        set(proof) == set(expected) and all(type(proof[key]) is type(value) and proof[key] == value for key, value in expected.items()) and \
        all(plan.get(key) == expected.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def numeric_count_ui_binding_ready():
    proof = NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF
    return bool(NUMERIC_COUNT_UI_CODE_FILES) and isinstance(NUMERIC_COUNT_UI_RETAINED, str) and \
        bool(re.fullmatch(r'[a-f0-9]{40}', NUMERIC_COUNT_UI_RETAINED)) and \
        isinstance(NUMERIC_COUNT_UI_RETAINED_IMAGE, str) and bool(re.fullmatch(r'sha256:[a-f0-9]{64}', NUMERIC_COUNT_UI_RETAINED_IMAGE)) and \
        all(isinstance(proof.get(key), str) and bool(re.fullmatch(r'[a-f0-9]{40}', proof[key])) for key in ('runtimeSha', 'runtimeTree')) and \
        all(isinstance(proof.get(key), str) and bool(re.fullmatch(r'[a-f0-9]{64}', proof[key])) for key in ('runtimeDiffSha256', 'manifestSha256')) and \
        proof.get('retainedRuntime') == NUMERIC_COUNT_UI_RETAINED and proof.get('files') == len(NUMERIC_COUNT_UI_CODE_FILES)


def numeric_count_ui_source_proof_passed(proof, plan):
    if not numeric_count_ui_binding_ready() or not isinstance(proof, dict) or not isinstance(plan, dict):
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY,
            plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    expected = NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF
    return selected == NUMERIC_COUNT_UI_CODE_FILES and expected.get('version') == 1 and \
        set(proof) == set(expected) and all(type(proof[key]) is type(value) and proof[key] == value for key, value in expected.items()) and \
        all(plan.get(key) == expected.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def strict_numeric_count_ui_binding_ready():
    proof = STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF
    return bool(STRICT_NUMERIC_COUNT_UI_CODE_FILES) and isinstance(STRICT_NUMERIC_COUNT_UI_RETAINED, str) and \
        bool(re.fullmatch(r'[a-f0-9]{40}', STRICT_NUMERIC_COUNT_UI_RETAINED)) and \
        isinstance(STRICT_NUMERIC_COUNT_UI_RETAINED_IMAGE, str) and bool(re.fullmatch(r'sha256:[a-f0-9]{64}', STRICT_NUMERIC_COUNT_UI_RETAINED_IMAGE)) and \
        all(isinstance(proof.get(key), str) and bool(re.fullmatch(r'[a-f0-9]{40}', proof[key])) for key in ('runtimeSha', 'runtimeTree')) and \
        all(isinstance(proof.get(key), str) and bool(re.fullmatch(r'[a-f0-9]{64}', proof[key])) for key in ('runtimeDiffSha256', 'manifestSha256')) and \
        proof.get('retainedRuntime') == STRICT_NUMERIC_COUNT_UI_RETAINED and proof.get('files') == len(STRICT_NUMERIC_COUNT_UI_CODE_FILES)


def strict_numeric_count_ui_source_proof_passed(proof, plan):
    if not strict_numeric_count_ui_binding_ready() or not isinstance(proof, dict) or not isinstance(plan, dict):
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY,
            plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    expected = STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF
    return selected == STRICT_NUMERIC_COUNT_UI_CODE_FILES and expected.get('version') == 1 and \
        set(proof) == set(expected) and all(type(proof[key]) is type(value) and proof[key] == value for key, value in expected.items()) and \
        all(plan.get(key) == expected.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def japan_sanctions_ui_binding_ready():
    proof = JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF
    return bool(JAPAN_SANCTIONS_UI_CODE_FILES) and isinstance(JAPAN_SANCTIONS_UI_RETAINED, str) and \
        bool(re.fullmatch(r'[a-f0-9]{40}', JAPAN_SANCTIONS_UI_RETAINED)) and \
        isinstance(JAPAN_SANCTIONS_UI_RETAINED_IMAGE, str) and bool(re.fullmatch(r'sha256:[a-f0-9]{64}', JAPAN_SANCTIONS_UI_RETAINED_IMAGE)) and \
        type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'japan-sanctions-ui-source-v1' and \
        all(isinstance(proof.get(key), str) and bool(re.fullmatch(r'[a-f0-9]{40}', proof[key])) for key in ('runtimeSha', 'runtimeTree')) and \
        all(isinstance(proof.get(key), str) and bool(re.fullmatch(r'[a-f0-9]{64}', proof[key])) for key in ('runtimeDiffSha256', 'manifestSha256')) and \
        proof.get('retainedRuntime') == JAPAN_SANCTIONS_UI_RETAINED and type(proof.get('files')) is int and \
        proof['files'] == len(JAPAN_SANCTIONS_UI_CODE_FILES)


def japan_sanctions_ui_source_proof_passed(proof, plan):
    if not japan_sanctions_ui_binding_ready() or not isinstance(proof, dict) or not isinstance(plan, dict) or \
            plan.get('codeScope') != JAPAN_STABILITY_CODE_SCOPE:
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY,
            plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    expected = JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF
    return selected == JAPAN_SANCTIONS_UI_CODE_FILES and set(proof) == set(expected) and \
        all(type(proof[key]) is type(value) and proof[key] == value for key, value in expected.items()) and \
        all(plan.get(key) == expected.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def selection_city_sharing_binding_ready():
    proof, rows, files = SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF, SELECTION_CITY_SHARING_REVIEWED_FILES, SELECTION_CITY_SHARING_CODE_FILES
    if not (bool(files) and SELECTION_CITY_SHARING_REQUIRED_FILES <= files and len(rows) == len(files) and
            isinstance(SELECTION_CITY_SHARING_RETAINED, str) and re.fullmatch(r'[a-f0-9]{40}', SELECTION_CITY_SHARING_RETAINED) and
            isinstance(SELECTION_CITY_SHARING_RETAINED_IMAGE, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', SELECTION_CITY_SHARING_RETAINED_IMAGE) and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'selection-city-sharing-source-v1' and
            proof.get('retainedRuntime') == SELECTION_CITY_SHARING_RETAINED and proof.get('runtimeSha') != SELECTION_CITY_SHARING_RETAINED and
            type(proof.get('files')) is int and proof['files'] == len(files) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha', 'runtimeTree')) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256', 'manifestSha256'))):
        return False
    if [row['path'] for row in rows] != sorted(files):
        return False
    for row in rows:
        if not (isinstance(row, dict) and set(row) == {'path', 'beforeMode', 'beforeSha256', 'afterMode', 'afterSha256'} and
                isinstance(row.get('path'), str) and row['path'] and not row['path'].startswith('/') and
                not re.search(r'[\x00-\x1f\x7f\\]', row['path']) and all(part not in ('', '.', '..') for part in row['path'].split('/')) and
                row.get('afterMode') in ('100644', '100755') and isinstance(row.get('afterSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['afterSha256']) and
                ((row.get('beforeMode') is None and row.get('beforeSha256') is None) or
                 (row.get('beforeMode') in ('100644', '100755') and isinstance(row.get('beforeSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['beforeSha256']))) and
                (row['beforeMode'] != row['afterMode'] or row['beforeSha256'] != row['afterSha256'])):
            return False
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest() == proof['manifestSha256']


def selection_city_sharing_source_proof_passed(proof, plan):
    if not selection_city_sharing_binding_ready() or not isinstance(proof, dict) or not isinstance(plan, dict) or plan.get('codeScope') != JAPAN_STABILITY_CODE_SCOPE:
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY, plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    exact = SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF
    return selected == SELECTION_CITY_SHARING_CODE_FILES and set(proof) == set(exact) and \
        all(type(proof[key]) is type(value) and proof[key] == value for key, value in exact.items()) and \
        all(plan.get(key) == exact.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def selection_city_sharing_fixture_proof_passed(proof, plan):
    if not selection_city_sharing_source_proof_passed(SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF, plan) or not isinstance(proof, dict):
        return False
    if not (set(proof) == {'version', 'kind', 'passed', 'runtimeSha', 'runtimeTree', 'offlineFixtures',
                         'externalRequests', 'pageErrors', 'realMessengerDeliveryTested', 'reports'} and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'selection-city-sharing-fixture-proof-v1' and
            proof.get('passed') is True and proof.get('offlineFixtures') is True and proof.get('realMessengerDeliveryTested') is False and
            all(proof.get(key) == plan.get(key) for key in ('runtimeSha', 'runtimeTree')) and
            all(type(proof.get(key)) is int and proof[key] == 0 for key in ('externalRequests', 'pageErrors')) and
            isinstance(proof.get('reports'), dict) and set(proof['reports']) == {'city', 'sharing', 'sanctions'}):
        return False
    for name, contract, cases, screenshots in (
            ('city', 'prepared-china-detail-city-browser-v1', 12, 24),
            ('sharing', 'dealer-selection-sharing-browser-v1', 4, 0),
            ('sanctions', 'japan-sanctions-guide-successor-browser-v1', 4, 28)):
        row = proof['reports'][name]
        if not (isinstance(row, dict) and set(row) == {'contract', 'sha256', 'bytes', 'caseCount', 'screenshotCount', 'screenshotManifestSha256'} and
                row.get('contract') == contract and type(row.get('caseCount')) is int and row['caseCount'] == cases and
                type(row.get('screenshotCount')) is int and row['screenshotCount'] == screenshots and
                type(row.get('bytes')) is int and 0 < row['bytes'] <= 256 * 1024 and
                all(isinstance(row.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', row[key]) for key in ('sha256', 'screenshotManifestSha256'))):
            return False
    return True


def japan_mini_related_count_binding_ready():
    proof, rows, files = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF, JAPAN_MINI_RELATED_COUNT_REVIEWED_FILES, JAPAN_MINI_RELATED_COUNT_CODE_FILES
    if not (bool(files) and JAPAN_MINI_RELATED_COUNT_REQUIRED_FILES <= files and len(rows) == len(files) and
            isinstance(JAPAN_MINI_RELATED_COUNT_RETAINED, str) and re.fullmatch(r'[a-f0-9]{40}', JAPAN_MINI_RELATED_COUNT_RETAINED) and
            isinstance(JAPAN_MINI_RELATED_COUNT_RETAINED_IMAGE, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', JAPAN_MINI_RELATED_COUNT_RETAINED_IMAGE) and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'japan-mini-related-count-source-v1' and
            proof.get('retainedRuntime') == JAPAN_MINI_RELATED_COUNT_RETAINED and proof.get('runtimeSha') != JAPAN_MINI_RELATED_COUNT_RETAINED and
            type(proof.get('files')) is int and proof['files'] == len(files) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha', 'runtimeTree')) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256', 'manifestSha256'))):
        return False
    if [row['path'] for row in rows] != sorted(files):
        return False
    for row in rows:
        if not (isinstance(row, dict) and set(row) == {'path', 'beforeMode', 'beforeSha256', 'afterMode', 'afterSha256'} and
                isinstance(row.get('path'), str) and row['path'] and not row['path'].startswith('/') and
                not re.search(r'[\x00-\x1f\x7f\\]', row['path']) and all(part not in ('', '.', '..') for part in row['path'].split('/')) and
                row.get('afterMode') in ('100644', '100755') and isinstance(row.get('afterSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['afterSha256']) and
                ((row.get('beforeMode') is None and row.get('beforeSha256') is None) or
                 (row.get('beforeMode') in ('100644', '100755') and isinstance(row.get('beforeSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['beforeSha256']))) and
                (row['beforeMode'] != row['afterMode'] or row['beforeSha256'] != row['afterSha256'])):
            return False
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest() == proof['manifestSha256']


def japan_mini_related_count_plan(plan):
    exact = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF
    return japan_mini_related_count_binding_ready() and isinstance(plan, dict) and \
        plan.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE and \
        plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY and \
        plan.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and \
        all(plan.get(key) == exact[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def japan_mini_related_count_source_proof_passed(proof, plan):
    if not japan_mini_related_count_binding_ready() or not isinstance(proof, dict) or not isinstance(plan, dict) or plan.get('codeScope') != JAPAN_STABILITY_CODE_SCOPE:
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY, plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    exact = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF
    return selected == JAPAN_MINI_RELATED_COUNT_CODE_FILES and set(proof) == set(exact) and \
        all(type(proof[key]) is type(value) and proof[key] == value for key, value in exact.items()) and \
        all(plan.get(key) == exact.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def japan_mini_related_count_fixture_proof_passed(proof, plan):
    if not japan_mini_related_count_source_proof_passed(JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF, plan) or not isinstance(proof, dict):
        return False
    if not (set(proof) == {'version', 'kind', 'passed', 'runtimeSha', 'runtimeTree', 'offlineFixtures',
                         'externalRequests', 'pageErrors', 'realMessengerDeliveryTested', 'reports'} and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'japan-mini-related-count-fixture-proof-v1' and
            proof.get('passed') is True and proof.get('offlineFixtures') is True and proof.get('realMessengerDeliveryTested') is False and
            all(proof.get(key) == plan.get(key) for key in ('runtimeSha', 'runtimeTree')) and
            all(type(proof.get(key)) is int and proof[key] == 0 for key in ('externalRequests', 'pageErrors')) and
            isinstance(proof.get('reports'), dict) and set(proof['reports']) == {'city', 'sharing', 'sanctions', 'corrections'}):
        return False
    for name, contract, cases, screenshots in (
            ('city', 'prepared-china-detail-city-browser-v1', 12, 24),
            ('sharing', 'dealer-selection-sharing-browser-v1', 4, 0),
            ('sanctions', 'japan-sanctions-guide-successor-browser-v1', 4, 28),
            ('corrections', 'japan-mini-related-count-browser-v1', 2, 2)):
        row = proof['reports'][name]
        if not (isinstance(row, dict) and set(row) == {'contract', 'sha256', 'bytes', 'caseCount', 'screenshotCount', 'screenshotManifestSha256'} and
                row.get('contract') == contract and type(row.get('caseCount')) is int and row['caseCount'] == cases and
                type(row.get('screenshotCount')) is int and row['screenshotCount'] == screenshots and
                type(row.get('bytes')) is int and 0 < row['bytes'] <= 256 * 1024 and
                all(isinstance(row.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', row[key]) for key in ('sha256', 'screenshotManifestSha256'))):
            return False
    return True


def selection_social_preview_binding_ready():
    proof, rows, files = SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, SELECTION_SOCIAL_PREVIEW_REVIEWED_FILES, SELECTION_SOCIAL_PREVIEW_CODE_FILES
    if not (bool(files) and SELECTION_SOCIAL_PREVIEW_REQUIRED_FILES <= files and len(rows) == len(files) and
            isinstance(SELECTION_SOCIAL_PREVIEW_RETAINED, str) and re.fullmatch(r'[a-f0-9]{40}', SELECTION_SOCIAL_PREVIEW_RETAINED) and
            isinstance(SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE) and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'selection-social-preview-source-v1' and
            proof.get('retainedRuntime') == SELECTION_SOCIAL_PREVIEW_RETAINED and proof.get('runtimeSha') != SELECTION_SOCIAL_PREVIEW_RETAINED and
            type(proof.get('files')) is int and proof['files'] == len(files) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha', 'runtimeTree')) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256', 'manifestSha256'))):
        return False
    if [row['path'] for row in rows] != sorted(files):
        return False
    for row in rows:
        if not (isinstance(row, dict) and set(row) == {'path', 'beforeMode', 'beforeSha256', 'afterMode', 'afterSha256'} and
                isinstance(row.get('path'), str) and row['path'] and not row['path'].startswith('/') and
                not re.search(r'[\x00-\x1f\x7f\\]', row['path']) and all(part not in ('', '.', '..') for part in row['path'].split('/')) and
                ((row.get('afterMode') is None and row.get('afterSha256') is None) or
                 (row.get('afterMode') in ('100644', '100755') and isinstance(row.get('afterSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['afterSha256']))) and
                ((row.get('beforeMode') is None and row.get('beforeSha256') is None) or
                 (row.get('beforeMode') in ('100644', '100755') and isinstance(row.get('beforeSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['beforeSha256']))) and
                (row['beforeMode'] != row['afterMode'] or row['beforeSha256'] != row['afterSha256'])):
            return False
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest() == proof['manifestSha256']


def selection_social_preview_plan(plan):
    exact = SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF
    return selection_social_preview_binding_ready() and isinstance(plan, dict) and \
        plan.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE and \
        plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY and \
        plan.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and \
        all(plan.get(key) == exact[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def selection_social_preview_source_proof_passed(proof, plan):
    if not selection_social_preview_binding_ready() or not isinstance(proof, dict) or not isinstance(plan, dict) or plan.get('codeScope') != JAPAN_STABILITY_CODE_SCOPE:
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY, plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    exact = SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF
    return selected == SELECTION_SOCIAL_PREVIEW_CODE_FILES and set(proof) == set(exact) and \
        all(type(proof[key]) is type(value) and proof[key] == value for key, value in exact.items()) and \
        all(plan.get(key) == exact.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def selection_sharing_compatibility_binding_ready():
    proof, rows, files = SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF, SELECTION_SHARING_COMPATIBILITY_REVIEWED_FILES, SELECTION_SHARING_COMPATIBILITY_CODE_FILES
    if not (bool(files) and SELECTION_SHARING_COMPATIBILITY_REQUIRED_FILES <= files and len(rows) == len(files) and
            isinstance(SELECTION_SHARING_COMPATIBILITY_RETAINED, str) and re.fullmatch(r'[a-f0-9]{40}', SELECTION_SHARING_COMPATIBILITY_RETAINED) and
            isinstance(SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE) and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'selection-sharing-compatibility-source-v1' and
            proof.get('retainedRuntime') == SELECTION_SHARING_COMPATIBILITY_RETAINED and proof.get('runtimeSha') != SELECTION_SHARING_COMPATIBILITY_RETAINED and
            type(proof.get('files')) is int and proof['files'] == len(files) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha', 'runtimeTree')) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256', 'manifestSha256'))):
        return False
    if [row['path'] for row in rows] != sorted(files):
        return False
    for row in rows:
        if not (isinstance(row, dict) and set(row) == {'path', 'beforeMode', 'beforeSha256', 'afterMode', 'afterSha256'} and
                isinstance(row.get('path'), str) and row['path'] and not row['path'].startswith('/') and
                not re.search(r'[\x00-\x1f\x7f\\]', row['path']) and all(part not in ('', '.', '..') for part in row['path'].split('/')) and
                ((row.get('afterMode') is None and row.get('afterSha256') is None) or
                 (row.get('afterMode') in ('100644', '100755') and isinstance(row.get('afterSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['afterSha256']))) and
                ((row.get('beforeMode') is None and row.get('beforeSha256') is None) or
                 (row.get('beforeMode') in ('100644', '100755') and isinstance(row.get('beforeSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['beforeSha256']))) and
                (row['beforeMode'] != row['afterMode'] or row['beforeSha256'] != row['afterSha256'])):
            return False
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest() == proof['manifestSha256']


def selection_sharing_compatibility_identity(plan):
    exact = SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF
    return selection_sharing_compatibility_binding_ready() and isinstance(plan, dict) and \
        plan.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE and \
        plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY and \
        plan.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and \
        all(plan.get(key) == exact[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def selection_sharing_compatibility_plan(plan):
    return selection_sharing_compatibility_identity(plan) and \
        isinstance(plan.get('runtimeFiles'), list) and all(isinstance(name, str) for name in plan['runtimeFiles']) and \
        len(plan['runtimeFiles']) == len(set(plan['runtimeFiles'])) and \
        set(plan['runtimeFiles']) == SELECTION_SHARING_COMPATIBILITY_CODE_FILES


def selection_sharing_compatibility_source_proof_passed(proof, plan):
    if not selection_sharing_compatibility_binding_ready() or not isinstance(proof, dict) or not isinstance(plan, dict) or plan.get('codeScope') != JAPAN_STABILITY_CODE_SCOPE:
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY, plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    exact = SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF
    return selected == SELECTION_SHARING_COMPATIBILITY_CODE_FILES and set(proof) == set(exact) and \
        all(type(proof[key]) is type(value) and proof[key] == value for key, value in exact.items()) and \
        all(plan.get(key) == exact.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))

def selection_usability_binding_ready():
    proof, rows, files = SELECTION_USABILITY_EXACT_SOURCE_PROOF, SELECTION_USABILITY_REVIEWED_FILES, SELECTION_USABILITY_CODE_FILES
    if not (bool(files) and SELECTION_USABILITY_REQUIRED_FILES <= files and len(rows) == len(files) and
            isinstance(SELECTION_USABILITY_RETAINED, str) and re.fullmatch(r'[a-f0-9]{40}', SELECTION_USABILITY_RETAINED) and
            isinstance(SELECTION_USABILITY_RETAINED_IMAGE, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', SELECTION_USABILITY_RETAINED_IMAGE) and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'selection-usability-source-v1' and
            proof.get('retainedRuntime') == SELECTION_USABILITY_RETAINED and proof.get('runtimeSha') != SELECTION_USABILITY_RETAINED and
            type(proof.get('files')) is int and proof['files'] == len(files) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha', 'runtimeTree')) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256', 'manifestSha256'))):
        return False
    if [row['path'] for row in rows] != sorted(files):
        return False
    for row in rows:
        if not (isinstance(row, dict) and set(row) == {'path', 'beforeMode', 'beforeSha256', 'afterMode', 'afterSha256'} and
                isinstance(row.get('path'), str) and row['path'] and not row['path'].startswith('/') and
                not re.search(r'[\x00-\x1f\x7f\\]', row['path']) and all(part not in ('', '.', '..') for part in row['path'].split('/')) and
                ((row.get('afterMode') is None and row.get('afterSha256') is None) or
                 (row.get('afterMode') in ('100644', '100755') and isinstance(row.get('afterSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['afterSha256']))) and
                ((row.get('beforeMode') is None and row.get('beforeSha256') is None) or
                 (row.get('beforeMode') in ('100644', '100755') and isinstance(row.get('beforeSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['beforeSha256']))) and
                (row['beforeMode'] != row['afterMode'] or row['beforeSha256'] != row['afterSha256'])):
            return False
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest() == proof['manifestSha256']


def selection_usability_identity(plan):
    exact = SELECTION_USABILITY_EXACT_SOURCE_PROOF
    return selection_usability_binding_ready() and isinstance(plan, dict) and \
        plan.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE and \
        plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY and \
        plan.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and \
        all(plan.get(key) == exact[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def selection_usability_plan(plan):
    return selection_usability_identity(plan) and \
        isinstance(plan.get('runtimeFiles'), list) and all(isinstance(name, str) for name in plan['runtimeFiles']) and \
        len(plan['runtimeFiles']) == len(set(plan['runtimeFiles'])) and \
        set(plan['runtimeFiles']) == SELECTION_USABILITY_CODE_FILES


def selection_usability_source_proof_passed(proof, plan):
    if not selection_usability_binding_ready() or not isinstance(proof, dict) or not isinstance(plan, dict) or plan.get('codeScope') != JAPAN_STABILITY_CODE_SCOPE:
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY, plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    exact = SELECTION_USABILITY_EXACT_SOURCE_PROOF
    return selected == SELECTION_USABILITY_CODE_FILES and set(proof) == set(exact) and \
        all(type(proof[key]) is type(value) and proof[key] == value for key, value in exact.items()) and \
        all(plan.get(key) == exact.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))



def selection_entry_binding_ready():
    proof, rows, files = SELECTION_ENTRY_EXACT_SOURCE_PROOF, SELECTION_ENTRY_REVIEWED_FILES, SELECTION_ENTRY_CODE_FILES
    if not (bool(files) and SELECTION_ENTRY_REQUIRED_FILES <= files and len(rows) == len(files) and
            isinstance(SELECTION_ENTRY_RETAINED, str) and re.fullmatch(r'[a-f0-9]{40}', SELECTION_ENTRY_RETAINED) and
            isinstance(SELECTION_ENTRY_RETAINED_IMAGE, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', SELECTION_ENTRY_RETAINED_IMAGE) and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'staff-selection-entry-source-v1' and
            proof.get('retainedRuntime') == SELECTION_ENTRY_RETAINED and proof.get('runtimeSha') != SELECTION_ENTRY_RETAINED and
            type(proof.get('files')) is int and proof['files'] == len(files) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha', 'runtimeTree')) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256', 'manifestSha256'))):
        return False
    if [row['path'] for row in rows] != sorted(files):
        return False
    for row in rows:
        if not (isinstance(row, dict) and set(row) == {'path', 'beforeMode', 'beforeSha256', 'afterMode', 'afterSha256'} and
                isinstance(row.get('path'), str) and row['path'] and not row['path'].startswith('/') and
                not re.search(r'[\x00-\x1f\x7f\\]', row['path']) and all(part not in ('', '.', '..') for part in row['path'].split('/')) and
                ((row.get('afterMode') is None and row.get('afterSha256') is None) or
                 (row.get('afterMode') in ('100644', '100755') and isinstance(row.get('afterSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['afterSha256']))) and
                ((row.get('beforeMode') is None and row.get('beforeSha256') is None) or
                 (row.get('beforeMode') in ('100644', '100755') and isinstance(row.get('beforeSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['beforeSha256']))) and
                (row['beforeMode'] != row['afterMode'] or row['beforeSha256'] != row['afterSha256'])):
            return False
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest() == proof['manifestSha256']


def selection_entry_identity(plan):
    exact = SELECTION_ENTRY_EXACT_SOURCE_PROOF
    return selection_entry_binding_ready() and isinstance(plan, dict) and \
        plan.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE and \
        plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY and \
        plan.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and \
        all(plan.get(key) == exact[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def selection_entry_plan(plan):
    return selection_entry_identity(plan) and \
        isinstance(plan.get('runtimeFiles'), list) and all(isinstance(name, str) for name in plan['runtimeFiles']) and \
        len(plan['runtimeFiles']) == len(set(plan['runtimeFiles'])) and \
        set(plan['runtimeFiles']) == SELECTION_ENTRY_CODE_FILES


def selection_entry_source_proof_passed(proof, plan):
    if not selection_entry_binding_ready() or not isinstance(proof, dict) or not isinstance(plan, dict) or plan.get('codeScope') != JAPAN_STABILITY_CODE_SCOPE:
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY, plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    exact = SELECTION_ENTRY_EXACT_SOURCE_PROOF
    return selected == SELECTION_ENTRY_CODE_FILES and set(proof) == set(exact) and \
        all(type(proof[key]) is type(value) and proof[key] == value for key, value in exact.items()) and \
        all(plan.get(key) == exact.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))



def japan_chassis_reliability_binding_ready():
    proof, rows, files = JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF, JAPAN_CHASSIS_RELIABILITY_REVIEWED_FILES, JAPAN_CHASSIS_RELIABILITY_CODE_FILES
    if not (isinstance(proof, dict) and set(proof) == {'version', 'kind', 'retainedRuntime', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'manifestSha256', 'files'} and bool(files) and JAPAN_CHASSIS_RELIABILITY_REQUIRED_FILES <= files and len(rows) == len(files) and
            isinstance(JAPAN_CHASSIS_RELIABILITY_RETAINED, str) and re.fullmatch(r'[a-f0-9]{40}', JAPAN_CHASSIS_RELIABILITY_RETAINED) and
            isinstance(JAPAN_CHASSIS_RELIABILITY_RETAINED_IMAGE, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', JAPAN_CHASSIS_RELIABILITY_RETAINED_IMAGE) and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'japan-chassis-reliability-source-v1' and
            proof.get('retainedRuntime') == JAPAN_CHASSIS_RELIABILITY_RETAINED and proof.get('runtimeSha') != JAPAN_CHASSIS_RELIABILITY_RETAINED and
            type(proof.get('files')) is int and proof['files'] == len(files) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha', 'runtimeTree')) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256', 'manifestSha256'))):
        return False
    if [row['path'] for row in rows] != sorted(files):
        return False
    for row in rows:
        if not (isinstance(row, dict) and set(row) == {'path', 'beforeMode', 'beforeSha256', 'afterMode', 'afterSha256'} and
                isinstance(row.get('path'), str) and row['path'] and not row['path'].startswith('/') and
                not re.search(r'[\x00-\x1f\x7f\\]', row['path']) and all(part not in ('', '.', '..') for part in row['path'].split('/')) and
                ((row.get('afterMode') is None and row.get('afterSha256') is None) or
                 (row.get('afterMode') in ('100644', '100755') and isinstance(row.get('afterSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['afterSha256']))) and
                ((row.get('beforeMode') is None and row.get('beforeSha256') is None) or
                 (row.get('beforeMode') in ('100644', '100755') and isinstance(row.get('beforeSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['beforeSha256']))) and
                (row['beforeMode'] != row['afterMode'] or row['beforeSha256'] != row['afterSha256'])):
            return False
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest() == proof['manifestSha256']


def japan_chassis_reliability_identity(plan):
    exact = JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF
    return japan_chassis_reliability_binding_ready() and isinstance(plan, dict) and \
        plan.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE and \
        plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY and \
        plan.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and \
        all(plan.get(key) == exact[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def japan_chassis_reliability_plan(plan):
    return japan_chassis_reliability_identity(plan) and \
        isinstance(plan.get('runtimeFiles'), list) and all(isinstance(name, str) for name in plan['runtimeFiles']) and \
        len(plan['runtimeFiles']) == len(set(plan['runtimeFiles'])) and \
        set(plan['runtimeFiles']) == JAPAN_CHASSIS_RELIABILITY_CODE_FILES


def japan_chassis_reliability_source_proof_passed(proof, plan):
    if not japan_chassis_reliability_plan(plan) or not isinstance(proof, dict):
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY, plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    exact = JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF
    return selected == JAPAN_CHASSIS_RELIABILITY_CODE_FILES and set(proof) == set(exact) and \
        all(type(proof[key]) is type(value) and proof[key] == value for key, value in exact.items()) and \
        all(plan.get(key) == exact.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))



def japan_chassis_source_recovery_binding_ready():
    proof, rows, files = JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF, JAPAN_CHASSIS_SOURCE_RECOVERY_REVIEWED_FILES, JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_FILES
    if not (isinstance(proof, dict) and set(proof) == {'version', 'kind', 'retainedRuntime', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'manifestSha256', 'files'} and bool(files) and JAPAN_CHASSIS_SOURCE_RECOVERY_REQUIRED_FILES <= files and len(rows) == len(files) and
            isinstance(JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED, str) and re.fullmatch(r'[a-f0-9]{40}', JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED) and
            isinstance(JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED_IMAGE, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED_IMAGE) and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'japan-chassis-source-recovery-source-v1' and
            proof.get('retainedRuntime') == JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED and proof.get('runtimeSha') != JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED and
            type(proof.get('files')) is int and proof['files'] == len(files) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha', 'runtimeTree')) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256', 'manifestSha256'))):
        return False
    if [row['path'] for row in rows] != sorted(files):
        return False
    for row in rows:
        if not (isinstance(row, dict) and set(row) == {'path', 'beforeMode', 'beforeSha256', 'afterMode', 'afterSha256'} and
                isinstance(row.get('path'), str) and row['path'] and not row['path'].startswith('/') and
                not re.search(r'[\x00-\x1f\x7f\\]', row['path']) and all(part not in ('', '.', '..') for part in row['path'].split('/')) and
                ((row.get('afterMode') is None and row.get('afterSha256') is None) or
                 (row.get('afterMode') in ('100644', '100755') and isinstance(row.get('afterSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['afterSha256']))) and
                ((row.get('beforeMode') is None and row.get('beforeSha256') is None) or
                 (row.get('beforeMode') in ('100644', '100755') and isinstance(row.get('beforeSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['beforeSha256']))) and
                (row['beforeMode'] != row['afterMode'] or row['beforeSha256'] != row['afterSha256'])):
            return False
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest() == proof['manifestSha256']


def japan_chassis_source_recovery_identity(plan):
    exact = JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF
    return japan_chassis_source_recovery_binding_ready() and isinstance(plan, dict) and \
        plan.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE and \
        plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY and \
        plan.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and \
        all(plan.get(key) == exact[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def japan_chassis_source_recovery_plan(plan):
    return japan_chassis_source_recovery_identity(plan) and \
        isinstance(plan.get('runtimeFiles'), list) and all(isinstance(name, str) for name in plan['runtimeFiles']) and \
        len(plan['runtimeFiles']) == len(set(plan['runtimeFiles'])) and \
        set(plan['runtimeFiles']) == JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_FILES


def japan_chassis_source_recovery_source_proof_passed(proof, plan):
    if not japan_chassis_source_recovery_plan(plan) or not isinstance(proof, dict):
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY, plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    exact = JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF
    return selected == JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_FILES and set(proof) == set(exact) and \
        all(type(proof[key]) is type(value) and proof[key] == value for key, value in exact.items()) and \
        all(plan.get(key) == exact.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))



def japan_chassis_fixture_compatibility_binding_ready():
    proof, rows, files = JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REVIEWED_FILES, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_FILES
    if not (isinstance(proof, dict) and set(proof) == {'version', 'kind', 'retainedRuntime', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'manifestSha256', 'files'} and bool(files) and JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REQUIRED_FILES <= files and len(rows) == len(files) and
            isinstance(JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED, str) and re.fullmatch(r'[a-f0-9]{40}', JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED) and
            isinstance(JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE) and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'japan-chassis-fixture-compatibility-source-v1' and
            proof.get('retainedRuntime') == JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED and proof.get('runtimeSha') != JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED and
            type(proof.get('files')) is int and proof['files'] == len(files) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha', 'runtimeTree')) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256', 'manifestSha256'))):
        return False
    if [row['path'] for row in rows] != sorted(files):
        return False
    for row in rows:
        if not (isinstance(row, dict) and set(row) == {'path', 'beforeMode', 'beforeSha256', 'afterMode', 'afterSha256'} and
                isinstance(row.get('path'), str) and row['path'] and not row['path'].startswith('/') and
                not re.search(r'[\x00-\x1f\x7f\\]', row['path']) and all(part not in ('', '.', '..') for part in row['path'].split('/')) and
                ((row.get('afterMode') is None and row.get('afterSha256') is None) or
                 (row.get('afterMode') in ('100644', '100755') and isinstance(row.get('afterSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['afterSha256']))) and
                ((row.get('beforeMode') is None and row.get('beforeSha256') is None) or
                 (row.get('beforeMode') in ('100644', '100755') and isinstance(row.get('beforeSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['beforeSha256']))) and
                (row['beforeMode'] != row['afterMode'] or row['beforeSha256'] != row['afterSha256'])):
            return False
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest() == proof['manifestSha256']


def japan_chassis_fixture_compatibility_identity(plan):
    exact = JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF
    return japan_chassis_fixture_compatibility_binding_ready() and isinstance(plan, dict) and \
        plan.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE and \
        plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY and \
        plan.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and \
        all(plan.get(key) == exact[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def japan_chassis_fixture_compatibility_plan(plan):
    return japan_chassis_fixture_compatibility_identity(plan) and \
        isinstance(plan.get('runtimeFiles'), list) and all(isinstance(name, str) for name in plan['runtimeFiles']) and \
        len(plan['runtimeFiles']) == len(set(plan['runtimeFiles'])) and \
        set(plan['runtimeFiles']) == JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_FILES


def japan_chassis_fixture_compatibility_source_proof_passed(proof, plan):
    if not japan_chassis_fixture_compatibility_plan(plan) or not isinstance(proof, dict):
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY, plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    exact = JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF
    return selected == JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_FILES and set(proof) == set(exact) and \
        all(type(proof[key]) is type(value) and proof[key] == value for key, value in exact.items()) and \
        all(plan.get(key) == exact.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))



def japan_chassis_public_dto_binding_ready():
    proof, rows, files = JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF, JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES, JAPAN_CHASSIS_PUBLIC_DTO_CODE_FILES
    if not (isinstance(proof, dict) and set(proof) == {'version', 'kind', 'retainedRuntime', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'manifestSha256', 'files'} and bool(files) and JAPAN_CHASSIS_PUBLIC_DTO_REQUIRED_FILES <= files and len(rows) == len(files) and
            isinstance(JAPAN_CHASSIS_PUBLIC_DTO_RETAINED, str) and re.fullmatch(r'[a-f0-9]{40}', JAPAN_CHASSIS_PUBLIC_DTO_RETAINED) and
            isinstance(JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE) and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'japan-chassis-public-dto-source-v1' and
            proof.get('retainedRuntime') == JAPAN_CHASSIS_PUBLIC_DTO_RETAINED and proof.get('runtimeSha') != JAPAN_CHASSIS_PUBLIC_DTO_RETAINED and
            type(proof.get('files')) is int and proof['files'] == len(files) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha', 'runtimeTree')) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256', 'manifestSha256'))):
        return False
    if [row['path'] for row in rows] != sorted(files):
        return False
    for row in rows:
        if not (isinstance(row, dict) and set(row) == {'path', 'beforeMode', 'beforeSha256', 'afterMode', 'afterSha256'} and
                isinstance(row.get('path'), str) and row['path'] and not row['path'].startswith('/') and
                not re.search(r'[\x00-\x1f\x7f\\]', row['path']) and all(part not in ('', '.', '..') for part in row['path'].split('/')) and
                ((row.get('afterMode') is None and row.get('afterSha256') is None) or
                 (row.get('afterMode') in ('100644', '100755') and isinstance(row.get('afterSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['afterSha256']))) and
                ((row.get('beforeMode') is None and row.get('beforeSha256') is None) or
                 (row.get('beforeMode') in ('100644', '100755') and isinstance(row.get('beforeSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['beforeSha256']))) and
                (row['beforeMode'] != row['afterMode'] or row['beforeSha256'] != row['afterSha256'])):
            return False
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest() == proof['manifestSha256']


def japan_chassis_public_dto_identity(plan):
    exact = JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF
    return japan_chassis_public_dto_binding_ready() and isinstance(plan, dict) and \
        plan.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE and \
        plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY and \
        plan.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and \
        all(plan.get(key) == exact[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def japan_chassis_public_dto_plan(plan):
    return japan_chassis_public_dto_identity(plan) and \
        isinstance(plan.get('runtimeFiles'), list) and all(isinstance(name, str) for name in plan['runtimeFiles']) and \
        len(plan['runtimeFiles']) == len(set(plan['runtimeFiles'])) and \
        set(plan['runtimeFiles']) == JAPAN_CHASSIS_PUBLIC_DTO_CODE_FILES


def japan_chassis_public_dto_source_proof_passed(proof, plan):
    if not japan_chassis_public_dto_plan(plan) or not isinstance(proof, dict):
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY, plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    exact = JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF
    return selected == JAPAN_CHASSIS_PUBLIC_DTO_CODE_FILES and set(proof) == set(exact) and \
        all(type(proof[key]) is type(value) and proof[key] == value for key, value in exact.items()) and \
        all(plan.get(key) == exact.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))



def japan_detail_filter_stability_binding_ready():
    proof, rows, files = JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF, JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES, JAPAN_DETAIL_FILTER_STABILITY_CODE_FILES
    if not (isinstance(proof, dict) and set(proof) == {'version', 'kind', 'retainedRuntime', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'manifestSha256', 'files'} and bool(files) and JAPAN_DETAIL_FILTER_STABILITY_REQUIRED_FILES <= files and len(rows) == len(files) and
            isinstance(JAPAN_DETAIL_FILTER_STABILITY_RETAINED, str) and re.fullmatch(r'[a-f0-9]{40}', JAPAN_DETAIL_FILTER_STABILITY_RETAINED) and
            isinstance(JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE) and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'japan-detail-filter-stability-source-v1' and
            proof.get('retainedRuntime') == JAPAN_DETAIL_FILTER_STABILITY_RETAINED and proof.get('runtimeSha') != JAPAN_DETAIL_FILTER_STABILITY_RETAINED and
            type(proof.get('files')) is int and proof['files'] == len(files) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha', 'runtimeTree')) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256', 'manifestSha256'))):
        return False
    if [row['path'] for row in rows] != sorted(files):
        return False
    for row in rows:
        if not (isinstance(row, dict) and set(row) == {'path', 'beforeMode', 'beforeSha256', 'afterMode', 'afterSha256'} and
                isinstance(row.get('path'), str) and row['path'] and not row['path'].startswith('/') and
                not re.search(r'[\x00-\x1f\x7f\\]', row['path']) and all(part not in ('', '.', '..') for part in row['path'].split('/')) and
                ((row.get('afterMode') is None and row.get('afterSha256') is None) or
                 (row.get('afterMode') in ('100644', '100755') and isinstance(row.get('afterSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['afterSha256']))) and
                ((row.get('beforeMode') is None and row.get('beforeSha256') is None) or
                 (row.get('beforeMode') in ('100644', '100755') and isinstance(row.get('beforeSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['beforeSha256']))) and
                (row['beforeMode'] != row['afterMode'] or row['beforeSha256'] != row['afterSha256'])):
            return False
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest() == proof['manifestSha256']


def japan_detail_filter_stability_identity(plan):
    exact = JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF
    return japan_detail_filter_stability_binding_ready() and isinstance(plan, dict) and \
        plan.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE and \
        plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY and \
        plan.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and \
        all(plan.get(key) == exact[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def japan_detail_filter_stability_plan(plan):
    return japan_detail_filter_stability_identity(plan) and \
        isinstance(plan.get('runtimeFiles'), list) and all(isinstance(name, str) for name in plan['runtimeFiles']) and \
        len(plan['runtimeFiles']) == len(set(plan['runtimeFiles'])) and \
        set(plan['runtimeFiles']) == JAPAN_DETAIL_FILTER_STABILITY_CODE_FILES


def japan_detail_filter_stability_source_proof_passed(proof, plan):
    if not japan_detail_filter_stability_plan(plan) or not isinstance(proof, dict):
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY, plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    exact = JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF
    return selected == JAPAN_DETAIL_FILTER_STABILITY_CODE_FILES and set(proof) == set(exact) and \
        all(type(proof[key]) is type(value) and proof[key] == value for key, value in exact.items()) and \
        all(plan.get(key) == exact.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))



def catalog_filter_controls_ui_binding_ready():
    proof, rows, files = CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF, CATALOG_FILTER_CONTROLS_UI_REVIEWED_FILES, CATALOG_FILTER_CONTROLS_UI_CODE_FILES
    if not (isinstance(proof, dict) and set(proof) == {'version', 'kind', 'retainedRuntime', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'manifestSha256', 'files'} and bool(files) and bool(CATALOG_FILTER_CONTROLS_UI_REQUIRED_FILES) and CATALOG_FILTER_CONTROLS_UI_REQUIRED_FILES <= files and len(rows) == len(files) and
            isinstance(CATALOG_FILTER_CONTROLS_UI_RETAINED, str) and re.fullmatch(r'[a-f0-9]{40}', CATALOG_FILTER_CONTROLS_UI_RETAINED) and
            isinstance(CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE) and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'catalog-filter-controls-ui-source-v1' and
            proof.get('retainedRuntime') == CATALOG_FILTER_CONTROLS_UI_RETAINED and proof.get('runtimeSha') != CATALOG_FILTER_CONTROLS_UI_RETAINED and
            type(proof.get('files')) is int and proof['files'] == len(files) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha', 'runtimeTree')) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256', 'manifestSha256'))):
        return False
    if [row['path'] for row in rows] != sorted(files):
        return False
    for row in rows:
        if not (isinstance(row, dict) and set(row) == {'path', 'beforeMode', 'beforeSha256', 'afterMode', 'afterSha256'} and
                isinstance(row.get('path'), str) and row['path'] and not row['path'].startswith('/') and
                not re.search(r'[\x00-\x1f\x7f\\]', row['path']) and all(part not in ('', '.', '..') for part in row['path'].split('/')) and
                ((row.get('afterMode') is None and row.get('afterSha256') is None) or
                 (row.get('afterMode') in ('100644', '100755') and isinstance(row.get('afterSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['afterSha256']))) and
                ((row.get('beforeMode') is None and row.get('beforeSha256') is None) or
                 (row.get('beforeMode') in ('100644', '100755') and isinstance(row.get('beforeSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['beforeSha256']))) and
                (row['beforeMode'] != row['afterMode'] or row['beforeSha256'] != row['afterSha256'])):
            return False
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest() == proof['manifestSha256']


def catalog_filter_controls_ui_identity(plan):
    exact = CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF
    return catalog_filter_controls_ui_binding_ready() and isinstance(plan, dict) and \
        plan.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE and \
        plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY and \
        plan.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and \
        all(plan.get(key) == exact[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def catalog_filter_controls_ui_plan(plan):
    return catalog_filter_controls_ui_identity(plan) and \
        isinstance(plan.get('runtimeFiles'), list) and all(isinstance(name, str) for name in plan['runtimeFiles']) and \
        len(plan['runtimeFiles']) == len(set(plan['runtimeFiles'])) and \
        set(plan['runtimeFiles']) == CATALOG_FILTER_CONTROLS_UI_CODE_FILES


def catalog_filter_controls_ui_source_proof_passed(proof, plan):
    if not catalog_filter_controls_ui_plan(plan) or not isinstance(proof, dict):
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY, plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    exact = CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF
    return selected == CATALOG_FILTER_CONTROLS_UI_CODE_FILES and set(proof) == set(exact) and \
        all(type(proof[key]) is type(value) and proof[key] == value for key, value in exact.items()) and \
        all(plan.get(key) == exact.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))



def japan_chassis_reliability_family_identity(plan):
    return japan_chassis_reliability_identity(plan) or japan_chassis_source_recovery_identity(plan) or japan_chassis_fixture_compatibility_identity(plan) or japan_chassis_public_dto_identity(plan) or japan_detail_filter_stability_identity(plan) or catalog_filter_controls_ui_identity(plan)


def japan_chassis_reliability_family_plan(plan):
    return japan_chassis_reliability_plan(plan) or japan_chassis_source_recovery_plan(plan) or japan_chassis_fixture_compatibility_plan(plan) or japan_chassis_public_dto_plan(plan) or japan_detail_filter_stability_plan(plan) or catalog_filter_controls_ui_plan(plan)


def sharing_restoration_binding_ready():
    proof, rows, files = SHARING_RESTORATION_EXACT_SOURCE_PROOF, SHARING_RESTORATION_REVIEWED_FILES, SHARING_RESTORATION_CODE_FILES
    if not (bool(files) and SHARING_RESTORATION_REQUIRED_FILES <= files and len(rows) == len(files) and
            isinstance(SHARING_RESTORATION_RETAINED, str) and re.fullmatch(r'[a-f0-9]{40}', SHARING_RESTORATION_RETAINED) and
            isinstance(SHARING_RESTORATION_RETAINED_IMAGE, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', SHARING_RESTORATION_RETAINED_IMAGE) and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'sharing-restoration-source-v1' and
            proof.get('retainedRuntime') == SHARING_RESTORATION_RETAINED and proof.get('runtimeSha') != SHARING_RESTORATION_RETAINED and
            type(proof.get('files')) is int and proof['files'] == len(files) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha', 'runtimeTree')) and
            all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) for key in ('runtimeDiffSha256', 'manifestSha256'))):
        return False
    if [row['path'] for row in rows] != sorted(files):
        return False
    for row in rows:
        if not (isinstance(row, dict) and set(row) == {'path', 'beforeMode', 'beforeSha256', 'afterMode', 'afterSha256'} and
                isinstance(row.get('path'), str) and row['path'] and not row['path'].startswith('/') and
                not re.search(r'[\x00-\x1f\x7f\\]', row['path']) and all(part not in ('', '.', '..') for part in row['path'].split('/')) and
                ((row.get('afterMode') is None and row.get('afterSha256') is None) or
                 (row.get('afterMode') in ('100644', '100755') and isinstance(row.get('afterSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['afterSha256']))) and
                ((row.get('beforeMode') is None and row.get('beforeSha256') is None) or
                 (row.get('beforeMode') in ('100644', '100755') and isinstance(row.get('beforeSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', row['beforeSha256']))) and
                (row['beforeMode'] != row['afterMode'] or row['beforeSha256'] != row['afterSha256'])):
            return False
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest() == proof['manifestSha256']


def sharing_restoration_identity(plan):
    exact = SHARING_RESTORATION_EXACT_SOURCE_PROOF
    return sharing_restoration_binding_ready() and isinstance(plan, dict) and \
        plan.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE and \
        plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY and \
        plan.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and \
        all(plan.get(key) == exact[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))


def sharing_restoration_plan(plan):
    return sharing_restoration_identity(plan) and \
        isinstance(plan.get('runtimeFiles'), list) and all(isinstance(name, str) for name in plan['runtimeFiles']) and \
        len(plan['runtimeFiles']) == len(set(plan['runtimeFiles'])) and \
        set(plan['runtimeFiles']) == SHARING_RESTORATION_CODE_FILES


def sharing_restoration_source_proof_passed(proof, plan):
    if not sharing_restoration_binding_ready() or not isinstance(proof, dict) or not isinstance(plan, dict) or plan.get('codeScope') != JAPAN_STABILITY_CODE_SCOPE:
        return False
    try:
        selected = checked_japan_stability_image_files(plan.get('runtimeFiles'),
            plan.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY, plan.get('retainedRuntime'), plan.get('countAcceptance'))
    except ReleaseError:
        return False
    exact = SHARING_RESTORATION_EXACT_SOURCE_PROOF
    return selected == SHARING_RESTORATION_CODE_FILES and set(proof) == set(exact) and \
        all(type(proof[key]) is type(value) and proof[key] == value for key, value in exact.items()) and \
        all(plan.get(key) == exact.get(key) for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'))



def selection_social_preview_family_plan(plan):
    return selection_social_preview_plan(plan) or selection_sharing_compatibility_plan(plan) or sharing_restoration_plan(plan) or selection_usability_plan(plan) or selection_entry_plan(plan) or japan_chassis_reliability_family_plan(plan)


def selection_social_preview_family_host_plan(plan):
    """The init plan carries exact identity; file admission uses its bound image receipt.

    Keep full image/source/fixture matching strict. If a caller also supplies
    runtimeFiles, they must still match the complete reviewed profile.
    """
    return isinstance(plan, dict) and code_update(plan) and \
        (selection_social_preview_plan(plan) or
         selection_sharing_compatibility_identity(plan) and
         ('runtimeFiles' not in plan or selection_sharing_compatibility_plan(plan)) or
         sharing_restoration_identity(plan) and
         ('runtimeFiles' not in plan or sharing_restoration_plan(plan)) or
         selection_usability_identity(plan) and
         ('runtimeFiles' not in plan or selection_usability_plan(plan)) or
         selection_entry_identity(plan) and
         ('runtimeFiles' not in plan or selection_entry_plan(plan)) or
         japan_chassis_reliability_identity(plan) and
         ('runtimeFiles' not in plan or japan_chassis_reliability_plan(plan)) or
         japan_chassis_source_recovery_identity(plan) and
         ('runtimeFiles' not in plan or japan_chassis_source_recovery_plan(plan)) or
         japan_chassis_fixture_compatibility_identity(plan) and
         ('runtimeFiles' not in plan or japan_chassis_fixture_compatibility_plan(plan)) or
         japan_chassis_public_dto_identity(plan) and
         ('runtimeFiles' not in plan or japan_chassis_public_dto_plan(plan)) or
         japan_detail_filter_stability_identity(plan) and
         ('runtimeFiles' not in plan or japan_detail_filter_stability_plan(plan)) or
         catalog_filter_controls_ui_identity(plan) and
         ('runtimeFiles' not in plan or catalog_filter_controls_ui_plan(plan)))


def selection_social_preview_family_source_proof_passed(proof, plan):
    if catalog_filter_controls_ui_plan(plan):
        return catalog_filter_controls_ui_source_proof_passed(proof, plan)
    if japan_detail_filter_stability_plan(plan):
        return japan_detail_filter_stability_source_proof_passed(proof, plan)
    if japan_chassis_public_dto_plan(plan):
        return japan_chassis_public_dto_source_proof_passed(proof, plan)
    if japan_chassis_fixture_compatibility_plan(plan):
        return japan_chassis_fixture_compatibility_source_proof_passed(proof, plan)
    if japan_chassis_source_recovery_plan(plan):
        return japan_chassis_source_recovery_source_proof_passed(proof, plan)
    if japan_chassis_reliability_plan(plan):
        return japan_chassis_reliability_source_proof_passed(proof, plan)
    if selection_entry_plan(plan):
        return selection_entry_source_proof_passed(proof, plan)
    if selection_usability_plan(plan):
        return selection_usability_source_proof_passed(proof, plan)
    if sharing_restoration_plan(plan):
        return sharing_restoration_source_proof_passed(proof, plan)
    if selection_sharing_compatibility_plan(plan):
        return selection_sharing_compatibility_source_proof_passed(proof, plan)
    return selection_social_preview_source_proof_passed(proof, plan)


def selection_social_preview_fixture_proof_passed(proof, plan):
    controls = catalog_filter_controls_ui_plan(plan)
    detail_filter = japan_detail_filter_stability_plan(plan)
    public_dto = japan_chassis_public_dto_plan(plan)
    fixture_compatibility = japan_chassis_fixture_compatibility_plan(plan)
    recovery = japan_chassis_source_recovery_plan(plan)
    chassis = japan_chassis_reliability_plan(plan) or recovery or fixture_compatibility or public_dto or detail_filter or controls
    entry = selection_entry_plan(plan) or chassis
    usability = selection_usability_plan(plan) or entry
    restoration = sharing_restoration_plan(plan) or usability
    successor = selection_sharing_compatibility_plan(plan)
    expected = CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF if controls else \
        JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF if detail_filter else \
        JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF if public_dto else \
        JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF if fixture_compatibility else \
        JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF if recovery else \
        JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF if chassis else \
        SELECTION_ENTRY_EXACT_SOURCE_PROOF if entry else \
        SELECTION_USABILITY_EXACT_SOURCE_PROOF if usability else \
        SHARING_RESTORATION_EXACT_SOURCE_PROOF if restoration else \
        SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF if successor else SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF
    if not selection_social_preview_family_source_proof_passed(expected, plan) or not isinstance(proof, dict):
        return False
    if not (set(proof) == {'version', 'kind', 'passed', 'runtimeSha', 'runtimeTree', 'offlineFixtures',
                         'externalRequests', 'pageErrors', 'realMessengerDeliveryTested', 'reports'} and
            type(proof.get('version')) is int and proof['version'] == 1 and proof.get('kind') == 'selection-social-preview-fixture-proof-v1' and
            proof.get('passed') is True and proof.get('offlineFixtures') is True and proof.get('realMessengerDeliveryTested') is False and
            all(proof.get(key) == plan.get(key) for key in ('runtimeSha', 'runtimeTree')) and
            all(type(proof.get(key)) is int and proof[key] == 0 for key in ('externalRequests', 'pageErrors')) and
            isinstance(proof.get('reports'), dict) and set(proof['reports']) ==
            ({'city', 'sharing', 'sanctions', 'corrections', 'social', 'clipboard', 'offerSharing', 'navigation', 'filters', 'staffEntry', 'chassisReliability'} if chassis else
             {'city', 'sharing', 'sanctions', 'corrections', 'social', 'clipboard', 'offerSharing', 'navigation', 'filters', 'staffEntry'} if entry else
             {'city', 'sharing', 'sanctions', 'corrections', 'social', 'clipboard', 'offerSharing', 'navigation', 'filters'} if usability else
             {'city', 'sharing', 'sanctions', 'corrections', 'social', 'clipboard', 'offerSharing'} if restoration else
             {'city', 'sharing', 'sanctions', 'corrections', 'social', 'clipboard'})):
        return False
    contracts = [
            ('city', 'prepared-china-detail-city-browser-v1', 12, 24),
            ('sharing', 'dealer-selection-sharing-browser-v1', 4, 0),
            ('sanctions', 'japan-sanctions-guide-successor-browser-v1', 4, 28),
            ('corrections', 'japan-mini-related-count-browser-v1', 2, 2),
            ('social', 'selection-social-preview-next-v1' if restoration else 'selection-social-preview-http-v1',
             9 if restoration or successor else 8, 2 if restoration else 0),
            ('clipboard', 'dealer-selection-clipboard-browser-v1', 2, 2)]
    if restoration:
        contracts.append(('offerSharing', 'offer-sharing-restoration-browser-v1', 8, 2))
    if usability:
        contracts.extend([('navigation', 'selection-navigation-browser-v1', 10, 4),
                          ('filters', 'selection-filter-usability-browser-v1', 9, 5)])
    if entry:
        contracts.append(('staffEntry', 'staff-selection-entry-browser-v1', 10, 4))
    if chassis:
        contracts.append(('chassisReliability', 'japan-chassis-reliability-browser-v1', 12, 4))
    for name, contract, cases, screenshots in contracts:
        row = proof['reports'][name]
        if not (isinstance(row, dict) and set(row) == {'contract', 'sha256', 'bytes', 'caseCount', 'screenshotCount', 'screenshotManifestSha256'} and
                row.get('contract') == contract and type(row.get('caseCount')) is int and row['caseCount'] == cases and
                type(row.get('screenshotCount')) is int and row['screenshotCount'] == screenshots and
                type(row.get('bytes')) is int and 0 < row['bytes'] <= 256 * 1024 and
                all(isinstance(row.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', row[key]) for key in ('sha256', 'screenshotManifestSha256'))):
            return False
    return True


def selection_usability_live_acceptance_passed(report, binding=None):
    """Independent, exact admission for four bounded public chassis reads.

    The historical MINI/count proof remains mandatory. This additional proof
    applies only to the separately pinned usability successor.
    """
    def keys(value, names):
        return isinstance(value, dict) and set(value) == set(names)

    def digest(value, width=64):
        return isinstance(value, str) and re.fullmatch('[a-f0-9]{' + str(width) + '}', value) is not None

    def integer(value, minimum=0, maximum=9007199254740991):
        return type(value) is int and minimum <= value <= maximum

    def stamp(value):
        if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z', value):
            raise ValueError('timestamp')
        parsed = datetime.datetime.fromisoformat(value[:-1] + '+00:00')
        return parsed.timestamp() * 1000

    try:
        if not (keys(report, ['version', 'kind', 'codeScope', 'runtimeSha', 'nonceSha256', 'oracleSha256',
                            'generationManifestSha256', 'startedAt', 'finishedAt', 'passed', 'readOnly',
                            'responseSubstitution', 'productionMutations', 'directSupplierApiRequests',
                            'publicRequests', 'redirectResponses', 'checks']) and
                type(report['version']) is int and report['version'] == 1 and
                report['kind'] == 'selection-usability-live-v1' and report['codeScope'] == JAPAN_STABILITY_CODE_SCOPE and
                digest(report['runtimeSha'], 40) and
                all(digest(report[key]) for key in ('nonceSha256', 'oracleSha256', 'generationManifestSha256')) and
                report['passed'] is True and report['readOnly'] is True and report['responseSubstitution'] is False and
                all(integer(report[key], 0, 0) for key in ('productionMutations', 'directSupplierApiRequests', 'redirectResponses')) and
                integer(report['publicRequests'], 4, 4)):
            return False
        started, finished = stamp(report['startedAt']), stamp(report['finishedAt'])
        if not 0 <= finished - started <= 125000:
            return False
        if binding is not None:
            required = {'runtimeSha', 'nonceSha256', 'oracleSha256', 'generationManifestSha256'}
            if not (isinstance(binding, dict) and required <= set(binding) <= required | {'startedAt', 'finishedAt'} and
                    all(binding[key] == report[key] for key in required)):
                return False
            if 'startedAt' in binding and started < stamp(binding['startedAt']):
                return False
            if 'finishedAt' in binding and finished > stamp(binding['finishedAt']):
                return False
        checks = report['checks']
        if not (keys(checks, ['scope', 'health', 'directory', 'warmMatches']) and
                checks['scope'] == 'japan-honda-n-box-chassis' and checks['warmMatches'] is True and
                isinstance(checks['health'], list) and len(checks['health']) == 2 and
                isinstance(checks['directory'], list) and len(checks['directory']) == 2):
            return False
        for phase, row in zip(('before', 'after'), checks['health']):
            if not (keys(row, ['phase', 'status', 'releaseSha', 'calculationVersion', 'capturedAt', 'bodySha256']) and
                    row['phase'] == phase and integer(row['status'], 200, 200) and
                    row['releaseSha'] == report['runtimeSha'] and row['calculationVersion'] == CALCULATION and digest(row['bodySha256'])):
                return False
            stamp(row['capturedAt'])
        for phase, row in zip(('first', 'warm'), checks['directory']):
            if not (keys(row, ['phase', 'status', 'bodySha256', 'responseBytes', 'codesCount', 'codesSha256',
                              'observedAt', 'capturedAt', 'stale', 'complete']) and
                    row['phase'] == phase and integer(row['status'], 200, 200) and digest(row['bodySha256']) and
                    integer(row['responseBytes'], 1, 256 * 1024) and integer(row['codesCount'], 1, 5000) and
                    digest(row['codesSha256']) and row['stale'] is False and row['complete'] is True):
                return False
            source, captured = stamp(row['observedAt']), stamp(row['capturedAt'])
            if not (0 <= captured - source < 1800000 and finished - source < 1800000):
                return False
        first, warm = checks['directory']
        if any(first[key] != warm[key] for key in ('codesCount', 'codesSha256', 'observedAt')):
            return False
        order = [started, *[stamp(row['capturedAt']) for row in (checks['health'][0], first, warm, checks['health'][1])], finished]
        return all(left <= right for left, right in zip(order, order[1:]))
    except (KeyError, TypeError, ValueError, OverflowError, OSError):
        return False


def japan_chassis_reliability_live_acceptance_passed(report, binding=None):
    """Independent, exact admission for four bounded public chassis reads.

    The historical MINI/count and N BOX proofs remain mandatory. This separate
    proof requires the real FIT directory to include the owner-observed GS6 code.
    """
    def keys(value, names):
        return isinstance(value, dict) and set(value) == set(names)

    def digest(value, width=64):
        return isinstance(value, str) and re.fullmatch('[a-f0-9]{' + str(width) + '}', value) is not None

    def integer(value, minimum=0, maximum=9007199254740991):
        return type(value) is int and minimum <= value <= maximum

    def stamp(value):
        if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z', value):
            raise ValueError('timestamp')
        parsed = datetime.datetime.fromisoformat(value[:-1] + '+00:00')
        return parsed.timestamp() * 1000

    try:
        if not (keys(report, ['version', 'kind', 'codeScope', 'runtimeSha', 'nonceSha256', 'oracleSha256',
                            'generationManifestSha256', 'startedAt', 'finishedAt', 'passed', 'readOnly',
                            'responseSubstitution', 'productionMutations', 'directSupplierApiRequests',
                            'publicRequests', 'redirectResponses', 'checks']) and
                type(report['version']) is int and report['version'] == 1 and
                report['kind'] == 'japan-chassis-reliability-live-v1' and report['codeScope'] == JAPAN_STABILITY_CODE_SCOPE and
                digest(report['runtimeSha'], 40) and
                all(digest(report[key]) for key in ('nonceSha256', 'oracleSha256', 'generationManifestSha256')) and
                report['passed'] is True and report['readOnly'] is True and report['responseSubstitution'] is False and
                all(integer(report[key], 0, 0) for key in ('productionMutations', 'directSupplierApiRequests', 'redirectResponses')) and
                integer(report['publicRequests'], 4, 4)):
            return False
        started, finished = stamp(report['startedAt']), stamp(report['finishedAt'])
        if not 0 <= finished - started <= 125000:
            return False
        if binding is not None:
            required = {'runtimeSha', 'nonceSha256', 'oracleSha256', 'generationManifestSha256'}
            if not (isinstance(binding, dict) and required <= set(binding) <= required | {'startedAt', 'finishedAt'} and
                    all(binding[key] == report[key] for key in required)):
                return False
            if 'startedAt' in binding and started < stamp(binding['startedAt']):
                return False
            if 'finishedAt' in binding and finished > stamp(binding['finishedAt']):
                return False
        checks = report['checks']
        if not (keys(checks, ['scope', 'health', 'directory', 'warmMatches']) and
                checks['scope'] == 'japan-honda-fit-chassis' and checks['warmMatches'] is True and
                isinstance(checks['health'], list) and len(checks['health']) == 2 and
                isinstance(checks['directory'], list) and len(checks['directory']) == 2):
            return False
        for phase, row in zip(('before', 'after'), checks['health']):
            if not (keys(row, ['phase', 'status', 'releaseSha', 'calculationVersion', 'capturedAt', 'bodySha256']) and
                    row['phase'] == phase and integer(row['status'], 200, 200) and
                    row['releaseSha'] == report['runtimeSha'] and row['calculationVersion'] == CALCULATION and digest(row['bodySha256'])):
                return False
            stamp(row['capturedAt'])
        for phase, row in zip(('first', 'warm'), checks['directory']):
            if not (keys(row, ['phase', 'status', 'bodySha256', 'responseBytes', 'codesCount', 'codesSha256',
                              'observedAt', 'capturedAt', 'stale', 'complete', 'requiredCodePresent']) and
                    row['phase'] == phase and integer(row['status'], 200, 200) and digest(row['bodySha256']) and
                    integer(row['responseBytes'], 1, 256 * 1024) and integer(row['codesCount'], 1, 5000) and
                    digest(row['codesSha256']) and row['stale'] is False and row['complete'] is True and row['requiredCodePresent'] is True):
                return False
            source, captured = stamp(row['observedAt']), stamp(row['capturedAt'])
            if not (0 <= captured - source < 1800000 and finished - source < 1800000):
                return False
        first, warm = checks['directory']
        if any(first[key] != warm[key] for key in ('codesCount', 'codesSha256', 'observedAt')):
            return False
        order = [started, *[stamp(row['capturedAt']) for row in (checks['health'][0], first, warm, checks['health'][1])], finished]
        return all(left <= right for left, right in zip(order, order[1:]))
    except (KeyError, TypeError, ValueError, OverflowError, OSError):
        return False


def japan_mini_related_count_live_acceptance_passed(report):
    """Independent admission for the exact requested public MINI/count journey.

    This carries no success claims about historical live Japan investigations.
    Source identity and retained behavior are checked separately on the image.
    """
    def keys(value, expected):
        return isinstance(value, dict) and set(value) == set(expected)

    def natural(value):
        return type(value) is int and 0 <= value <= 9007199254740991

    def number(value, expected):
        return natural(value) and value == expected

    def digest(value, width=64):
        return isinstance(value, str) and re.fullmatch('[a-f0-9]{' + str(width) + '}', value) is not None

    def duration(value):
        return type(value) in (int, float) and math.isfinite(value) and value >= 0

    def timestamp(value):
        if not (isinstance(value, str) and len(value) <= 32 and
                re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z', value)):
            raise ValueError('timestamp')
        return int(datetime.datetime.fromisoformat(value.replace('Z', '+00:00')).timestamp() * 1000)

    def normalize(value):
        return re.sub(r'\s+', ' ', value.replace('\u00a0', ' ').replace('\u202f', ' ')).strip() if isinstance(value, str) else ''

    def check(value):
        if not value:
            raise ValueError('report')

    query_hash = '847043a77033f668eb45c3ba9d16ca80794934cdaaa1fb1a8bb93192962360db'
    target_path = '/cars/offer/ajes-stats-72zZtSVvDKpoFAq/bmw-mini-2013'
    brand_href = '/cars/japan/BMW/MINI'
    all_href = '/cars/japan?stock=all'
    root_keys = ('version', 'kind', 'codeScope', 'countAcceptance', 'release', 'nonce',
        'generationManifestSha256', 'oracleSha256', 'checkedAt', 'passed', 'timingPolicy', 'speedGateRequired',
        'speedPassed', 'timingObserved', 'timings', 'readOnlyBrowserFence', 'productionMutations',
        'directSupplierApiRequests', 'japanPreviewCalculationRequests', 'unrelatedBrowserBenchmarksExecuted',
        'blockedRequests', 'relatedRequests', 'supplierImageRequests', 'pageErrors', 'checks')
    source_keys = ('total', 'stale', 'observedAt', 'upperBound', 'precision', 'selectionScope',
                   'sourceScopeComplete', 'sourceCountProof')
    proof_keys = ('version', 'kind', 'predicateVersion', 'requestedQueryHash', 'sourceQueryHash',
        'evidenceEpoch', 'sourceTotal', 'sourceObservedAt', 'sourceScopeComplete', 'directoryComplete')
    api_keys = ('status', 'bodySha256', 'requestMarkets', 'sourceMake', 'sourceModel', 'modelTitle',
        'partial', 'sourceCountSummary', 'stockTotal', 'marketPreviewCount', 'loadedAuctionCount', 'previewIdsSha256')
    dom_keys = ('countLabel', 'displayTotal', 'status', 'exactCount', 'sourceTotal', 'stockTotal', 'proofKind',
        'requestedQueryHash', 'observedAt', 'loadedAuctionCount', 'marketPreviewCount', 'stockAllHref',
        'numericOnly', 'previewMatchesApi', 'previewIdsSha256')
    try:
        check(keys(report, root_keys) and number(report['version'], 1) and
              report['kind'] == 'japan-mini-related-count-live-v1' and report['codeScope'] == JAPAN_STABILITY_CODE_SCOPE and
              report['countAcceptance'] == JAPAN_SOURCE_COUNT_POLICY and digest(report['release'], 40) and
              digest(report['nonce'], 32) and digest(report['generationManifestSha256']) and digest(report['oracleSha256']) and
              report['passed'] is True and report['timingPolicy'] == JAPAN_OBSERVED_TIMING_POLICY and
              report['speedGateRequired'] is False and report['speedPassed'] is None and report['timingObserved'] is True and
              report['readOnlyBrowserFence'] is True and all(number(report[key], 0) for key in
                ('productionMutations', 'directSupplierApiRequests', 'japanPreviewCalculationRequests', 'pageErrors')) and
              report['unrelatedBrowserBenchmarksExecuted'] is False and number(report['relatedRequests'], 2) and
              natural(report['supplierImageRequests']))
        now = timestamp(report['checkedAt'])
        blocked = report['blockedRequests']
        check(keys(blocked, ('mutation', 'external', 'private', 'unrelated', 'redirect')) and
              all(natural(value) for value in blocked.values()))
        checks = report['checks']
        check(keys(checks, ('targetPath', 'recommendationScope', 'responseSubstitution', 'health', 'cases')) and
              checks['targetPath'] == target_path and checks['recommendationScope'] == 'same-market-japan-only' and
              checks['responseSubstitution'] is False and isinstance(checks['health'], list) and len(checks['health']) == 2 and
              isinstance(checks['cases'], list) and len(checks['cases']) == 2)
        for index, row in enumerate(checks['health']):
            check(keys(row, ('phase', 'status', 'releaseSha', 'calculationVersion')) and
                  row['phase'] == ('before', 'after')[index] and number(row['status'], 200) and
                  row['releaseSha'] == report['release'] and row['calculationVersion'] == CALCULATION)
        previous_observed = None
        for index, row in enumerate(checks['cases']):
            check(keys(row, ('viewport', 'passed', 'documentStatus', 'pathPreserved', 'title', 'breadcrumb', 'api', 'dom', 'durationMs', 'observedAt')) and
                  keys(row['viewport'], ('width', 'height')) and number(row['viewport']['width'], (390, 1440)[index]) and
                  number(row['viewport']['height'], 850) and row['passed'] is True and number(row['documentStatus'], 200) and
                  row['pathPreserved'] is True and row['title'] == 'MINI' and keys(row['breadcrumb'], ('label', 'href')) and
                  row['breadcrumb']['label'] == 'MINI' and row['breadcrumb']['href'] == brand_href and duration(row['durationMs']))
            case_observed = timestamp(row['observedAt'])
            check(case_observed <= now and (previous_observed is None or case_observed >= previous_observed))
            previous_observed = case_observed
            api = row['api']
            check(keys(api, api_keys) and number(api['status'], 200) and digest(api['bodySha256']) and
                  api['requestMarkets'] == 'japan' and api['sourceMake'] == 'BMW' and isinstance(api['sourceModel'], str) and
                  re.fullmatch('mini', api['sourceModel'], re.IGNORECASE) is not None and api['modelTitle'] == 'MINI' and
                  type(api['partial']) is bool and natural(api['stockTotal']) and natural(api['marketPreviewCount']) and
                  1 <= api['marketPreviewCount'] <= 4 and natural(api['loadedAuctionCount']) and
                  1 <= api['loadedAuctionCount'] <= 8 and digest(api['previewIdsSha256']))
            summary = api['sourceCountSummary']
            check(keys(summary, source_keys) and natural(summary['total']) and summary['total'] > 0 and
                  type(summary['stale']) is bool and summary['upperBound'] is True and summary['precision'] == 'source-upper-bound' and
                  summary['selectionScope'] == 'source-candidates' and type(summary['sourceScopeComplete']) is bool)
            proof = summary['sourceCountProof']
            check(keys(proof, proof_keys) and number(proof['version'], 1) and proof['kind'] == 'japan-source-count' and
                  proof['predicateVersion'] == 'japan-source-candidates-v1' and
                  all(digest(proof[key]) for key in ('requestedQueryHash', 'sourceQueryHash', 'evidenceEpoch')) and
                  proof['requestedQueryHash'] == query_hash and number(proof['sourceTotal'], summary['total']) and
                  proof['sourceObservedAt'] == summary['observedAt'] and
                  proof['sourceScopeComplete'] is summary['sourceScopeComplete'] and type(proof['directoryComplete']) is bool and
                  (not proof['sourceScopeComplete'] or proof['directoryComplete']))
            source_observed = timestamp(summary['observedAt'])
            age = case_observed - source_observed
            stale = summary['stale'] or age >= 30 * 60 * 1000
            check(0 <= age < (7 * 24 * 60 * 60 * 1000 if stale else 30 * 60 * 1000) and
                  summary['total'] >= api['loadedAuctionCount'] and natural(summary['total'] + api['stockTotal']))
            acceptance_age = now - source_observed
            acceptance_stale = summary['stale'] or acceptance_age >= 30 * 60 * 1000
            check(0 <= acceptance_age < (7 * 24 * 60 * 60 * 1000 if acceptance_stale else 30 * 60 * 1000))
            status = 'stale' if stale else 'bounded' if summary['sourceScopeComplete'] else 'source'
            total, dom = summary['total'] + api['stockTotal'], row['dom']
            check(keys(dom, dom_keys) and normalize(dom['countLabel']) == format(total, ',').replace(',', ' ') and
                  number(dom['displayTotal'], total) and dom['status'] == status and dom['exactCount'] is None and
                  number(dom['sourceTotal'], summary['total']) and number(dom['stockTotal'], api['stockTotal']) and
                  dom['proofKind'] == 'japan-source-count' and dom['requestedQueryHash'] == query_hash and
                  dom['observedAt'] == summary['observedAt'] and number(dom['loadedAuctionCount'], api['loadedAuctionCount']) and
                  number(dom['marketPreviewCount'], api['marketPreviewCount']) and dom['stockAllHref'] == all_href and
                  dom['numericOnly'] is True and dom['previewMatchesApi'] is True and dom['previewIdsSha256'] == api['previewIdsSha256'])
        timings = report['timings']
        check(keys(timings, ('version', 'unit', 'scope', 'latencyThresholdApplied', 'samples')) and number(timings['version'], 1) and
              timings['unit'] == 'ms' and timings['scope'] == 'japan-mini-related-count' and timings['latencyThresholdApplied'] is False and
              isinstance(timings['samples'], list) and len(timings['samples']) == 2)
        for index, sample in enumerate(timings['samples']):
            check(keys(sample, ('name', 'durationMs')) and sample['name'] == 'mini_related_' + str((390, 1440)[index]) and
                  duration(sample['durationMs']) and sample['durationMs'] == checks['cases'][index]['durationMs'])
        return True
    except (ValueError, TypeError, KeyError, IndexError, OverflowError, AttributeError):
        return False


def japan_photo_retry_fixture_passed(fixture, recovery_required=False):
    if not isinstance(fixture, dict) or type(recovery_required) is not bool:
        return False
    keys = {'version', 'kind', 'passed', 'widths', 'caseCount', 'checks'}
    checks = {'transientRecovery', 'persistentFailureBound', 'sourceChangeCancellation',
              'unmountCancellation', 'exactUrl', 'noExternalRequests', 'protectedPhotoPreserved', 'lazyLoadRecovery'}
    if recovery_required:
        keys |= {'recoveryCaseCount', 'recoveryChecks'}
    if not (set(fixture) == keys and type(fixture.get('version')) is int and fixture['version'] == 1 and
            fixture.get('kind') == 'japan-photo-retry-browser-v1' and fixture.get('passed') is True and
            fixture.get('widths') == [1440, 390] and type(fixture.get('caseCount')) is int and fixture['caseCount'] == 12 and
            isinstance(fixture.get('checks'), dict) and set(fixture['checks']) == checks and
            all(fixture['checks'][key] is True for key in checks)):
        return False
    recovery = {'preHydrationFailure', 'manualRetry', 'decodedPreview', 'onlineBound'}
    return not recovery_required or type(fixture.get('recoveryCaseCount')) is int and fixture['recoveryCaseCount'] == 8 and \
        isinstance(fixture.get('recoveryChecks'), dict) and set(fixture['recoveryChecks']) == recovery and \
        all(fixture['recoveryChecks'][key] is True for key in recovery)


def japan_source_bounded_acceptance_passed(report):
    return isinstance(report, dict) and report.get('countAcceptance') == JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY and \
        japan_model_coverage_acceptance_passed(report)


def japan_model_coverage_acceptance_passed(report):
    if not isinstance(report, dict):
        return False
    checks = report.get('checks')
    proof = checks.get('modelCoverage') if isinstance(checks, dict) else None
    return report.get('japanModelCoverageRequired') is True and report.get('japanModelCoveragePassed') is True and \
        report.get('japanExactCountRequired') is False and 'japanExactCountPassed' in report and \
        report['japanExactCountPassed'] is None and isinstance(proof, dict) and \
        type(proof.get('sourcePairs')) is int and 0 < proof['sourcePairs'] <= 9007199254740991 and \
        type(proof.get('accessiblePairs')) is int and proof['accessiblePairs'] == proof['sourcePairs'] and \
        proof.get('coverageContract') == 'directory-and-visible-cards-v1' and \
        type(proof.get('cardBackedExtraPairs')) is int and proof['cardBackedExtraPairs'] >= 0 and \
        type(proof.get('visibleCardPairs')) is int and 1 <= proof['visibleCardPairs'] <= 24 and \
        proof['cardBackedExtraPairs'] <= proof['visibleCardPairs'] and \
        type(proof.get('optionPairs')) is int and 0 < proof['optionPairs'] <= 9007199254740991 and \
        proof['optionPairs'] == proof['sourcePairs'] + proof['cardBackedExtraPairs'] and \
        proof.get('uiEqualsDirectory') is (proof['cardBackedExtraPairs'] == 0) and \
        proof.get('allOptionsSourceBacked') is True and \
        all(proof.get(key) is True for key in ('allSourceModelsAccessible', 'noForeignModels', 'sourceMatchesUi',
            'typedFamilyNotNarrowed', 'countHonest', 'fullPage')) and \
        proof.get('make') in ('AUDI', 'Audi') and proof.get('typedBase') == 'A4' and \
        all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key]) is not None for key in
            ('pairsSha256', 'optionPairsSha256', 'cardBackedExtraPairsSha256', 'visibleCardPairsSha256', 'cardProvenanceSha256')) and \
        (proof['optionPairsSha256'] == proof['pairsSha256']) == proof['uiEqualsDirectory'] and \
        type(proof.get('modelExpansions')) is int and proof['modelExpansions'] >= 0 and \
        (proof['modelExpansions'] > 0) == (proof['optionPairs'] > 60) and \
        proof['modelExpansions'] <= (proof['optionPairs'] + 59) // 60 - 1 and \
        type(proof.get('sourceFamilyModels')) is int and 0 < proof['sourceFamilyModels'] <= proof['sourcePairs'] and \
        isinstance(proof.get('directory'), dict) and proof['directory'].get('status') == 200 and \
        proof['directory'].get('stale') is False and type(proof['directory'].get('sourcePairs')) is int and \
        proof['directory']['sourcePairs'] == proof['sourcePairs'] and \
        proof['directory'].get('pairsSha256') == proof['pairsSha256'] and \
        proof['directory'].get('browserMatchesApi') is True and \
        isinstance(proof.get('selection'), dict) and type(proof['selection'].get('shown')) is int and \
        1 <= proof['selection']['shown'] <= 24 and proof['selection'].get('observedSourceNamesOnly') is True and \
        type(proof.get('explicitApiReads')) is int and proof['explicitApiReads'] == 3 and \
        proof.get('liveExhaustiveScan') is False and type(proof.get('pageErrors')) is int and proof['pageErrors'] == 0


def source_count_cursor(value):
    if not isinstance(value, str) or len(value) > 320:
        return False
    ordinary = re.fullmatch(r'j1\.([1-9]\d{0,6})\.(\d{1,2})\.([1-9]\d{0,6})\.([a-f0-9]{64})\.(-|[a-f0-9]{64})', value)
    if ordinary:
        return int(ordinary[1]) <= 1000000 and int(ordinary[2]) <= 23 and int(ordinary[3]) <= 1000000 and \
            (int(ordinary[2]) == 0) == (ordinary[5] == '-')
    power = re.fullmatch(r'j2\.([ku])\.([1-9]\d{0,6})\.(\d{1,2})\.([1-9]\d{0,6})\.([a-f0-9]{64})\.([a-f0-9]{64})\.(-|[a-f0-9]{64})', value)
    return bool(power) and int(power[2]) <= 1000000 and int(power[3]) <= 24 and int(power[4]) <= 1000000 and \
        (int(power[3]) == 0) == (power[7] == '-')


def japan_source_count_acceptance_passed(report, auction_database_label=False, numeric_count_label=False):
    if type(auction_database_label) is not bool or type(numeric_count_label) is not bool or not isinstance(report, dict) or not japan_model_coverage_acceptance_passed(report):
        return False
    proof = report.get('checks', {}).get('sourceCount')
    if not isinstance(proof, dict):
        return False
    summary, ui, pagination = proof.get('summary'), proof.get('ui'), proof.get('pagination')
    if not all(isinstance(value, dict) for value in (summary, ui, pagination)):
        return False
    source = summary.get('sourceCountProof')
    if not isinstance(source, dict):
        return False
    integer = lambda value: type(value) is int and 0 <= value <= 9007199254740991
    hash64 = lambda value: isinstance(value, str) and re.fullmatch(r'[a-f0-9]{64}', value) is not None
    try:
        checked_at = datetime.datetime.fromisoformat(report['checkedAt'].replace('Z', '+00:00'))
        observed_at = datetime.datetime.fromisoformat(summary['observedAt'].replace('Z', '+00:00'))
        age = (checked_at - observed_at).total_seconds()
    except (KeyError, TypeError, ValueError, AttributeError):
        return False
    total = summary.get('total')
    total_text = f'{total:,}'.replace(',', ' ') if integer(total) else None
    # This is the counter's data freshness contract, not a request speed test.
    return report.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and \
        report.get('japanSourceCountRequired') is True and report.get('japanSourceCountPassed') is True and \
        proof.get('contract') == 'japan-source-count-browser-v1' and integer(total) and total > 0 and \
        summary.get('stale') is False and summary.get('upperBound') is True and \
        summary.get('precision') == 'source-upper-bound' and summary.get('selectionScope') == 'source-candidates' and \
        type(summary.get('sourceScopeComplete')) is bool and \
        all(key not in summary for key in ('countProof', 'knownTotal', 'unknownTotal')) and \
        type(source.get('version')) is int and source['version'] == 1 and source.get('kind') == 'japan-source-count' and \
        source.get('predicateVersion') == 'japan-source-candidates-v1' and \
        all(hash64(source.get(key)) for key in ('requestedQueryHash', 'sourceQueryHash', 'evidenceEpoch')) and \
        integer(source.get('sourceTotal')) and source['sourceTotal'] == total and \
        source.get('sourceObservedAt') == summary['observedAt'] and \
        source.get('sourceScopeComplete') is summary['sourceScopeComplete'] and type(source.get('directoryComplete')) is bool and \
        (not source['sourceScopeComplete'] or source['directoryComplete']) and 0 <= age < 30 * 60 and \
        proof.get('queryHashVerified') is True and proof.get('independentCount') is True and \
        'admittedTotal' in proof and proof['admittedTotal'] is None and proof.get('positiveAdmittedCensusClaimed') is False and \
        ui.get('status') == ('bounded' if source['sourceScopeComplete'] else 'source') and \
        integer(ui.get('sourceTotal')) and ui['sourceTotal'] == total and \
        ui.get('requestedQueryHash') == source['requestedQueryHash'] and ui.get('observedAt') == summary['observedAt'] and \
        integer(ui.get('loadedCount')) and 1 <= ui['loadedCount'] <= 24 and ui['sourceTotal'] >= ui['loadedCount'] and isinstance(ui.get('label'), str) and \
        ui['label'].replace('\u00a0', ' ').replace('\u202f', ' ') == \
            ('' if numeric_count_label else 'В базе аукционов: ' if auction_database_label else 'Найдено до ' if source['sourceScopeComplete'] else 'В источнике: ') + total_text and \
        pagination.get('sameFilter') is True and source_count_cursor(pagination.get('cursorBeforeCount')) and \
        pagination.get('cursorAfterCount') == pagination['cursorBeforeCount'] and \
        pagination.get('continuationCursor') == pagination['cursorBeforeCount'] and pagination.get('continuationFollowed') is True and \
        integer(pagination.get('loadedBefore')) and pagination['loadedBefore'] == ui['loadedCount'] and \
        integer(pagination.get('loadedAfter')) and pagination['loadedBefore'] < pagination['loadedAfter'] <= pagination['loadedBefore'] + 24 and \
        type(pagination.get('duplicateIds')) is int and pagination['duplicateIds'] == 0 and pagination.get('freshSourcePages') is True and \
        proof.get('liveExhaustiveScan') is False and type(proof.get('pageErrors')) is int and proof['pageErrors'] == 0


def japan_a4_power160_continuation_acceptance_passed(report, auction_database_label=False, numeric_count_label=False):
    if not japan_source_count_acceptance_passed(report, auction_database_label=auction_database_label,
                                              numeric_count_label=numeric_count_label):
        return False
    proof = report.get('checks', {}).get('a4Power160Continuation')
    if not isinstance(proof, dict):
        return False
    selection, navigation, attempts = proof.get('selection'), proof.get('firstPageNavigation'), proof.get('attempts')
    if not isinstance(selection, dict) or not isinstance(navigation, dict) or not isinstance(attempts, list):
        return False
    hash64 = lambda value: isinstance(value, str) and re.fullmatch(r'[a-f0-9]{64}', value) is not None
    page_size = lambda value: type(value) is int and 1 <= value <= 24
    try:
        checked_at = datetime.datetime.fromisoformat(report['checkedAt'].replace('Z', '+00:00'))
    except (KeyError, TypeError, ValueError, AttributeError):
        return False

    def page_passed(page, shown):
        if not isinstance(page, dict):
            return False
        try:
            observed_at = datetime.datetime.fromisoformat(page['observedAt'].replace('Z', '+00:00'))
            age = (checked_at - observed_at).total_seconds()
        except (KeyError, TypeError, ValueError, AttributeError):
            return False
        # Data timestamps are observed evidence; browser duration is not a gate.
        return type(page.get('status')) is int and page['status'] == 200 and \
            page_size(shown) and type(page.get('shown')) is int and page['shown'] == shown and 0 <= age < 30 * 60 and \
            page.get('stale') is False and page.get('interrupted') is False and \
            all(type(page.get(key)) is bool for key in ('partial', 'scanLimited', 'selectionIncomplete', 'hasMore')) and \
            (not page['scanLimited'] or page['hasMore'] and page['shown'] < 24) and \
            type(page.get('sourcePages')) is int and 1 <= page['sourcePages'] <= 8 and \
            hash64(page.get('receiptsSha256')) and page.get('sourceReceiptsFresh') is True and \
            'total' in page and page['total'] is None and page.get('selectionCompletenessClaimed') is False

    def rendered_page_passed(page, shown, index):
        if not isinstance(page, dict):
            return False
        try:
            observed_at = datetime.datetime.fromisoformat(page['observedAt'].replace('Z', '+00:00'))
            age = (checked_at - observed_at).total_seconds()
        except (KeyError, TypeError, ValueError, AttributeError):
            return False
        return page.get('kind') == 'rendered-ssr' and 'status' in page and \
            (type(page['status']) is int and page['status'] == 200 or index == 0 and page['status'] is None) and \
            page_size(shown) and type(page.get('shown')) is int and page['shown'] == shown and \
            type(page.get('page')) is int and page['page'] == 1 and \
            page.get('afterSha256') == 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' and \
            page.get('ssrBindingMatched') is True and 0 <= age < 30 * 60 and page.get('stale') is False and \
            all(key in page and page[key] is None for key in ('partial', 'scanLimited', 'selectionIncomplete', 'interrupted')) and \
            type(page.get('sourcePages')) is int and 1 <= page['sourcePages'] <= 8 and \
            hash64(page.get('receiptsSha256')) and page.get('sourceReceiptsFresh') is True and \
            'total' in page and page['total'] is None and page.get('hasMore') is True and \
            page.get('selectionCompletenessClaimed') is False

    names = ('after_power_toggle', 'after_first_page_navigation')
    if len(attempts) != len(names):
        return False
    for index, (attempt, name) in enumerate(zip(attempts, names)):
        if not isinstance(attempt, dict):
            return False
        cursor = attempt.get('cursor')
        if not (attempt.get('name') == name and type(attempt.get('status')) is int and attempt['status'] == 200 and
                attempt.get('sameFilter') is True and isinstance(cursor, str) and cursor.startswith('j2.') and
                source_count_cursor(cursor) and attempt.get('continuationCursor') == cursor and
                page_size(attempt.get('loadedBefore')) and page_size(attempt.get('added')) and
                type(attempt.get('loadedAfter')) is int and attempt['loadedAfter'] == attempt['loadedBefore'] + attempt['added'] and
                type(attempt.get('duplicateIds')) is int and attempt['duplicateIds'] == 0 and
                all(attempt.get(key) is True for key in ('oldIdsPreserved', 'orderPreserved', 'knownBeforeUnknown')) and
                rendered_page_passed(attempt.get('firstPage'), attempt['loadedBefore'], index) and
                page_passed(attempt.get('nextPage'), attempt['added']) and
                all(hash64(attempt.get(key)) for key in ('beforeIdsSha256', 'addedIdsSha256', 'afterIdsSha256'))):
            return False
    return report.get('japanA4Power160ContinuationRequired') is True and report.get('japanA4Power160ContinuationPassed') is True and \
        proof.get('contract') == 'japan-a4-power160-continuation-browser-v1' and \
        selection.get('market') == 'japan' and selection.get('make') == 'Audi' and selection.get('model') == 'A4' and \
        selection.get('city') == 'Новокузнецк' and type(selection.get('powerTo')) is int and selection['powerTo'] == 160 and \
        proof.get('toggledThroughUi') is True and type(navigation.get('status')) is int and navigation['status'] == 200 and \
        all(navigation.get(key) is True for key in ('sameFilter', 'powerChecked', 'cityPreserved')) and \
        type(proof.get('explicitApiReads')) is int and proof['explicitApiReads'] == 0 and \
        type(proof.get('ordinaryAppendRequests')) is int and proof['ordinaryAppendRequests'] == 2 and \
        type(proof.get('firstPageNavigations')) is int and proof['firstPageNavigations'] == 1 and \
        proof.get('fullSelectionExhaustionClaimed') is False and proof.get('liveExhaustiveScan') is False and \
        type(proof.get('pageErrors')) is int and proof['pageErrors'] == 0


def japan_crossover_acceptance_passed(report):
    if not isinstance(report, dict):
        return False
    checks = report.get('checks')
    proof = checks.get('crossoverPower160') if isinstance(checks, dict) else None
    if not isinstance(proof, dict):
        return False
    digest = lambda value: isinstance(value, str) and re.fullmatch(r'[a-f0-9]{64}', value) is not None
    same_int = lambda value, expected: type(value) is int and value == expected
    try:
        checked = datetime.datetime.fromisoformat(report['checkedAt'].replace('Z', '+00:00'))
    except (KeyError, TypeError, ValueError, AttributeError):
        return False

    def fresh(value):
        try:
            observed = datetime.datetime.fromisoformat(value.replace('Z', '+00:00'))
            return 0 <= (checked - observed).total_seconds() < 30 * 60
        except (TypeError, ValueError, AttributeError):
            return False

    def page(value, ssr):
        if not isinstance(value, dict):
            return False
        return value.get('kind') == ('rendered-ssr' if ssr else 'append-api') and same_int(value.get('shown'), 24) and \
            value.get('sourceReceiptsFresh') is True and fresh(value.get('observedAt')) and \
            type(value.get('sourcePages')) is int and 1 <= value['sourcePages'] <= 8 and digest(value.get('receiptsSha256')) and \
            (same_int(value.get('page'), 1) and value.get('afterSha256') == sha(b'') and value.get('ssrBindingMatched') is True if ssr else
             same_int(value.get('status'), 200) and value.get('stale') is False and value.get('partial') is False and
             value.get('interrupted') is False and 'total' in value and value['total'] is None)

    cursor, powers = proof.get('cursor'), proof.get('powers')
    # j3 is confined to this body+power journey. Generic power/count/price
    # validators intentionally retain their j2-only contracts.
    matched = re.fullmatch(r'(j2|j3)\.[ku]\.(?:([pt])\.)?([1-9]\d{0,6})\.(0|[1-9]\d?)\.2\.[a-f0-9]{64}\.[a-f0-9]{64}\.(-|[a-f0-9]{64})', cursor) if isinstance(cursor, str) and len(cursor) <= 320 else None
    if not (report.get('japanCrossoverPower160Required') is True and report.get('japanCrossoverPower160Passed') is True and
            proof.get('contract') == 'japan-crossover-power160-browser-v1' and proof.get('city') == 'Новокузнецк' and
            proof.get('bodyType') == 'suv' and same_int(proof.get('powerTo'), 160) and
            all(same_int(proof.get(key), value) for key, value in (('documentStatus', 200), ('loadedBefore', 24),
                ('added', 24), ('loadedAfter', 48), ('duplicateIds', 0), ('pageErrors', 0), ('alerts', 0),
                ('explicitApiReads', 0), ('ordinaryAppendRequests', 1))) and proof.get('liveExhaustiveScan') is False and
            all(proof.get(key) is True for key in ('sameFilter', 'cityPreserved', 'bodyControlPreserved', 'powerControlPreserved',
                'oldIdsPreserved', 'orderPreserved', 'followedEmittedCursor', 'allBodiesSuv', 'knownBeforeUnknown', 'powerValuesMatchApi')) and
            all(digest(proof.get(key)) for key in ('beforeIdsSha256', 'addedIdsSha256', 'afterIdsSha256', 'powersSha256')) and
            isinstance(cursor, str) and cursor == proof.get('continuationCursor') and
            matched and ((matched[1] == 'j3') == (matched[2] is not None)) and
            int(matched[3]) <= 1000000 and int(matched[4]) <= 24 and ((int(matched[4]) == 0) == (matched[5] == '-')) and
            page(proof.get('firstPage'), True) and page(proof.get('nextPage'), False) and
            isinstance(powers, list) and len(powers) == 48 and proof['powersSha256'] == sha(json.dumps(powers, separators=(',', ':')).encode())):
        return False
    unknown = False
    for value in powers:
        if value is None:
            unknown = True
        elif unknown or type(value) not in (int, float) or not math.isfinite(value) or not 0 < value <= 160:
            return False
    return True


def japan_catalog_ui_acceptance_passed(report):
    """The accepted R6 successor must prove the ordinary canonical Audi UI path.

    Count copy remains bound to fresh source-candidate metadata; the aggregate
    is a sum of visible market sections, never an admitted Japan census.
    """
    if not isinstance(report, dict) or not isinstance(report.get('checks'), dict):
        return False
    proof = report['checks'].get('catalogUi')
    if not isinstance(proof, dict):
        return False
    natural = lambda value: type(value) is int and 0 <= value <= 9007199254740991
    same_int = lambda value, expected: type(value) is int and value == expected
    digest = lambda value: isinstance(value, str) and re.fullmatch(r'[a-f0-9]{64}', value) is not None
    try:
        checked = datetime.datetime.fromisoformat(report['checkedAt'].replace('Z', '+00:00'))
    except (KeyError, TypeError, ValueError, AttributeError):
        return False

    def fresh(value):
        try:
            observed = datetime.datetime.fromisoformat(value.replace('Z', '+00:00'))
            return 0 <= (checked - observed).total_seconds() < 30 * 60
        except (TypeError, ValueError, AttributeError):
            return False

    def cursor(value, page=2):
        matched = re.fullmatch(r'j2\.([ku])\.([1-9]\d{0,6})\.(0|[1-9]\d?)\.([1-9]\d{0,6})\.([a-f0-9]{64})\.([a-f0-9]{64})\.(-|[a-f0-9]{64})', value) if isinstance(value, str) else None
        if not (matched and int(matched[2]) <= 1000000 and int(matched[3]) <= 24 and int(matched[4]) == page
                and ((int(matched[3]) == 0) == (matched[7] == '-'))):
            return None
        return (matched[1], int(matched[2]), int(matched[3]), matched[5], matched[6], matched[7])

    def forward(before, after):
        return after is not None and before[3:5] == after[3:5] and (before[0] == 'k' and after[0] == 'u' or
            before[0] == after[0] and (after[1] > before[1] or
                after[1] == before[1] and after[2] > before[2] and after[5] == before[5]))

    def page(value, ssr):
        return isinstance(value, dict) and value.get('kind') == ('rendered-ssr' if ssr else 'append-api') and \
            same_int(value.get('shown'), 24) and value.get('sourceReceiptsFresh') is True and fresh(value.get('observedAt')) and \
            natural(value.get('sourcePages')) and 1 <= value['sourcePages'] <= 8 and digest(value.get('receiptsSha256')) and \
            (same_int(value.get('page'), 1) and value.get('afterSha256') == sha(b'') and value.get('ssrBindingMatched') is True if ssr else
             same_int(value.get('status'), 200) and all(value.get(key) is False for key in
                ('stale', 'partial', 'interrupted', 'scanLimited', 'selectionIncomplete')) and 'total' in value and value['total'] is None)

    first_cursor = cursor(proof.get('cursor'))
    if not (report.get('japanNumericCountRequired') is True and report.get('japanCatalogUiRequired') is True and
            report.get('japanCatalogUiPassed') is True and proof.get('contract') == 'japan-catalog-ui-browser-v1' and
            proof.get('make') == 'Audi' and proof.get('city') == 'Новокузнецк' and same_int(proof.get('powerTo'), 160) and
            all(same_int(proof.get(key), value) for key, value in (('documentStatus', 200), ('loadedBefore', 24), ('added', 24),
                ('loadedAfter', 48), ('duplicateIds', 0), ('explicitApiReads', 0), ('ordinaryAppendRequests', 1),
                ('pageErrors', 0), ('alerts', 0), ('failedSearchResponses', 0))) and proof.get('liveExhaustiveScan') is False and
            all(proof.get(key) is True for key in ('brandSelectedThroughLogo', 'japanSelectedThroughUi', 'powerSelectedThroughUi',
                'canonicalSelection', 'uniqueBrandChips', 'oldIdsPreserved', 'orderPreserved', 'allMakesAudi',
                'knownBeforeUnknown', 'powerValuesMatchApi', 'followedEmittedCursor')) and first_cursor is not None and
            proof.get('continuationCursor') == proof['cursor'] and 'nextCursor' in proof and
            (proof['nextCursor'] is None or forward(first_cursor, cursor(proof['nextCursor'], 3))) and
            page(proof.get('firstPage'), True) and page(proof.get('nextPage'), False) and
            all(digest(proof.get(key)) for key in ('beforeIdsSha256', 'addedIdsSha256', 'afterIdsSha256', 'powersSha256'))):
        return False
    aggregate = proof.get('aggregate')
    if not (isinstance(aggregate, dict) and natural(aggregate.get('total')) and aggregate['total'] > 0 and
            aggregate.get('numericLabel') is True and isinstance(aggregate.get('sections'), list) and 1 <= len(aggregate['sections']) <= 7):
        return False
    sections = aggregate['sections']
    markets = ('japan', 'china', 'korea', 'uae', 'europe', 'georgia', 'green')
    if not (all(isinstance(row, dict) and row.get('market') in markets and natural(row.get('total')) and
                row.get('numericLabel') is True for row in sections) and len({row['market'] for row in sections}) == len(sections)):
        return False
    japan = next((row for row in sections if row['market'] == 'japan'), None)
    source = japan.get('sourceCount') if japan is not None else None
    source_hash = sha(json.dumps({'city': 'Новокузнецк', 'make': 'Audi', 'market': 'japan'}, ensure_ascii=False, separators=(',', ':')).encode())
    if not (japan is not None and japan.get('precision') in ('source-upper-bound', 'source-candidates') and
            isinstance(source, dict) and source.get('proofKind') == 'japan-source-count' and source.get('requestedQueryHash') == source_hash and
            same_int(source.get('sourceTotal'), japan['total']) and natural(source.get('loadedCount')) and source['loadedCount'] <= 6 and
            japan['total'] >= source['loadedCount'] and source.get('status') == ('bounded' if japan['precision'] == 'source-upper-bound' else 'source') and
            fresh(source.get('observedAt')) and all(row.get('precision') == 'exact' for row in sections if row['market'] != 'japan')):
        return False
    total = sum(row['total'] for row in sections)
    if not (natural(total) and total == aggregate['total'] and same_int(aggregate.get('sectionSum'), total) and
            aggregate.get('precision') == japan['precision'] and aggregate.get('sourcePrecisionPreserved') is True and
            aggregate.get('exactAdmittedTotalClaimed') is False):
        return False
    layout = proof.get('layout')
    if not (isinstance(layout, dict) and layout.get('contract') == 'rendered-catalog-grid-v1' and
            all(same_int(layout.get(key), value) for key, value in (('cards', 48), ('batches', 2), ('nonzeroCards', 48),
                ('blankChildren', 0), ('holes', 0), ('photoRegions', 48), ('blankPhotoRegions', 0))) and
            natural(layout.get('boundedScrolls')) and 1 <= layout['boundedScrolls'] <= 48 and
            layout.get('photoAvailabilityDiagnosticOnly') is True and isinstance(layout.get('photos'), dict) and
            all(natural(layout['photos'].get(key)) for key in ('decoded', 'placeholder', 'pending', 'failed')) and
            sum(layout['photos'][key] for key in ('decoded', 'placeholder', 'pending', 'failed')) == 48):
        return False
    directory, brands = proof.get('directory'), (('Audi', 'audi'), ('Mercedes-Benz', 'mercedes-benz'), ('Alfa Romeo', 'alfa-romeo'))
    if not (isinstance(directory, list) and len(directory) == len(brands) and all(isinstance(row, dict) and
            row.get('brand') == brands[index][0] and row.get('slug') == brands[index][1] and
            (index > 0 and row.get('status') == 'absent' or row.get('status') == 'checked' and same_int(row.get('occurrences'), 1) and
             all(row.get(key) is True for key in ('labelCanonical', 'hrefCanonical', 'logoCanonical', 'decoded')))
            for index, row in enumerate(directory))):
        return False
    powers = proof.get('powers')
    if not (isinstance(powers, list) and len(powers) == 48 and proof['powersSha256'] == sha(json.dumps(powers, separators=(',', ':')).encode())):
        return False
    unknown, known = False, 0
    for value in powers:
        if value is None:
            unknown = True
        elif unknown or type(value) not in (int, float) or not math.isfinite(value) or not 0 < value <= 160:
            return False
        else:
            known += 1
    return known > 0


def japan_source_price_order_acceptance_passed(report):
    """Bind both ordinary 24-to-48 walks to source-price order in power lanes.

    Known power precedes unknown power across the append. This is not a
    delivered-price census. The sealed whole report binds price arrays and
    their producer hashes without reserializing fractional numbers.
    """
    if not isinstance(report, dict) or not isinstance(report.get('checks'), dict) or \
            any(key in report and type(report[key]) is not bool for key in
                ('japanNumericCountRequired', 'japanNumericLabelOnlyRequired')) or \
            (report.get('japanNumericLabelOnlyRequired') is True and report.get('japanNumericCountRequired') is not True):
        return False
    proof = report['checks'].get('priceSort')
    if not isinstance(proof, dict):
        return False
    if report.get('japanRubPriceDisplayRequired') is True:
        if not japan_rub_price_display_acceptance_passed(report):
            return False
    elif 'japanRubPriceDisplayRequired' in report or 'japanRubPriceDisplayPassed' in report or \
            'priceDisplay' in proof or any(isinstance(check, dict) and 'rubPriceDisplay' in check
                                         for check in (proof['checks'] if isinstance(proof.get('checks'), list) else [])):
        return False
    integer = lambda value: type(value) is int and 0 <= value <= 9007199254740991
    hash64 = lambda value: isinstance(value, str) and re.fullmatch(r'[a-f0-9]{64}', value) is not None
    equal_integer = lambda value, expected: type(value) is int and value == expected
    digest = lambda value: hashlib.sha256(value.encode('utf-8')).hexdigest()
    try:
        checked_at = datetime.datetime.fromisoformat(report['checkedAt'].replace('Z', '+00:00'))
    except (KeyError, TypeError, ValueError, AttributeError):
        return False

    def positive(value):
        try:
            return type(value) in (int, float) and math.isfinite(value) and value > 0
        except (OverflowError, ValueError):
            return False

    def fresh(value):
        try:
            observed_at = datetime.datetime.fromisoformat(value.replace('Z', '+00:00'))
            return 0 <= (checked_at - observed_at).total_seconds() < 30 * 60
        except (TypeError, ValueError, AttributeError):
            return False

    def ui_passed(ui, summary, loaded):
        source = summary.get('sourceCountProof')
        return isinstance(ui, dict) and isinstance(source, dict) and \
            ui.get('status') == ('bounded' if summary['sourceScopeComplete'] else 'source') and \
            integer(ui.get('sourceTotal')) and ui['sourceTotal'] == summary['total'] and ui['sourceTotal'] >= loaded and \
            equal_integer(ui.get('loadedCount'), loaded) and \
            ui.get('requestedQueryHash') == source['requestedQueryHash'] and ui.get('observedAt') == summary['observedAt'] and \
            isinstance(ui.get('label'), str) and ui['label'].replace('\u00a0', ' ').replace('\u202f', ' ') == \
            ('' if report.get('japanNumericCountRequired') is True else 'В базе аукционов: ') + f"{summary['total']:,}".replace(',', ' ')

    def count_passed(value, power):
        if not isinstance(value, dict) or not isinstance(value.get('summary'), dict):
            return False
        summary = value['summary']
        source = summary.get('sourceCountProof')
        if not isinstance(source, dict):
            return False
        request = {'city': 'Новокузнецк', 'market': 'japan'}
        if power:
            request['powerTo'] = '160'
        request_hash = digest(json.dumps(request, ensure_ascii=False, separators=(',', ':')))
        return value.get('selection') == ('power160' if power else 'plain') and value.get('independentCount') is True and \
            value.get('queryHashVerified') is True and 'admittedTotal' in value and value['admittedTotal'] is None and \
            integer(summary.get('total')) and summary['total'] >= 24 and summary.get('stale') is False and fresh(summary.get('observedAt')) and \
            summary.get('upperBound') is True and summary.get('precision') == 'source-upper-bound' and \
            summary.get('selectionScope') == 'source-candidates' and type(summary.get('sourceScopeComplete')) is bool and \
            all(key not in summary for key in ('countProof', 'knownTotal', 'unknownTotal')) and \
            equal_integer(source.get('version'), 1) and source.get('kind') == 'japan-source-count' and \
            source.get('predicateVersion') == 'japan-source-candidates-v1' and source.get('requestedQueryHash') == request_hash and \
            hash64(source.get('sourceQueryHash')) and hash64(source.get('evidenceEpoch')) and \
            integer(source.get('sourceTotal')) and source['sourceTotal'] == summary['total'] and \
            source.get('sourceObservedAt') == summary['observedAt'] and source.get('sourceScopeComplete') is summary['sourceScopeComplete'] and \
            type(source.get('directoryComplete')) is bool and (not source['sourceScopeComplete'] or source['directoryComplete']) and \
            ui_passed(value.get('ui'), summary, 24)

    def page_passed(page, ssr):
        if not isinstance(page, dict):
            return False
        return page.get('kind') == ('rendered-ssr' if ssr else 'append-api') and equal_integer(page.get('shown'), 24) and \
            page.get('sourceReceiptsFresh') is True and fresh(page.get('observedAt')) and \
            integer(page.get('sourcePages')) and 1 <= page['sourcePages'] <= 8 and hash64(page.get('receiptsSha256')) and \
            (equal_integer(page.get('page'), 1) and page.get('afterSha256') == digest('') and page.get('ssrBindingMatched') is True if ssr else
             equal_integer(page.get('status'), 200) and page.get('stale') is False and page.get('partial') is False and
             'total' in page and page['total'] is None)

    counts, checks = proof.get('counts'), proof.get('checks')
    if not (report.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and
            all(report.get(key) is True for key in ('japanSourcePriceOrderRequired', 'japanSourcePriceOrderPassed',
                'japanPriceSortRequired', 'japanPriceSortPassed', 'japanCountDisplayPassed')) and
            proof.get('contract') == 'japan-source-price-order-browser-v2' and proof.get('selectedThroughUi') is True and
            proof.get('city') == 'Новокузнецк' and equal_integer(proof.get('powerTo'), 160) and
            proof.get('priceBasis') == 'source_FINISH_JPY' and
            proof.get('priceOrderScope') == 'source_order_within_power_lanes_across_append' and
            proof.get('sourcePriceOrderAcrossPages') is True and proof.get('globalDeliveredPriceOrderClaimed') is False and
            proof.get('powerLanesReordered') is False and equal_integer(proof.get('explicitApiReads'), 2) and
            equal_integer(proof.get('ordinaryAppendRequests'), 2) and proof.get('liveExhaustiveScan') is False and
            equal_integer(proof.get('pageErrors'), 0) and proof.get('countRequestedQueryChangesWithPower') is True and
            proof.get('countSourceQueryPreservedWithPower') is True and
            isinstance(counts, list) and len(counts) == 2 and count_passed(counts[0], False) and count_passed(counts[1], True) and
            counts[0]['summary']['sourceCountProof']['sourceQueryHash'] == counts[1]['summary']['sourceCountProof']['sourceQueryHash'] and
            counts[0]['summary']['sourceCountProof']['requestedQueryHash'] != counts[1]['summary']['sourceCountProof']['requestedQueryHash'] and
            proof.get('directions') == ['totalRubDesc', 'totalRub'] and isinstance(checks, list) and len(checks) == 2):
        return False
    summary = counts[1]['summary']
    for index, check in enumerate(checks):
        if not isinstance(check, dict):
            return False
        cursor, prices, lanes = check.get('cursor'), check.get('sourcePrices'), check.get('powerLanes')
        if not (check.get('sort') == proof['directions'][index] and equal_integer(check.get('status'), 200) and
                all(equal_integer(check.get(key), expected) for key, expected in
                    (('loadedBefore', 24), ('added', 24), ('loadedAfter', 48), ('shown', 48), ('duplicateIds', 0))) and
                all(check.get(key) is True for key in ('oldIdsPreserved', 'orderPreserved', 'sourcePricesMatchApi',
                    'sourcePriceOrder', 'sourcePriceOrderWithinPowerLanes', 'knownBeforeUnknown',
                    'sameFilter', 'followedEmittedCursor')) and
                isinstance(cursor, str) and cursor.startswith('j2.') and source_count_cursor(cursor) and
                check.get('continuationCursor') == cursor and page_passed(check.get('firstPage'), True) and page_passed(check.get('nextPage'), False) and
                all(hash64(check.get(key)) for key in ('beforeIdsSha256', 'addedIdsSha256', 'afterIdsSha256',
                    'idsSha256', 'sourcePricesSha256', 'powerLanesSha256')) and
                check['idsSha256'] == check['afterIdsSha256'] and isinstance(prices, list) and len(prices) == 48 and
                isinstance(lanes, list) and len(lanes) == len(prices) and
                check['powerLanesSha256'] == digest(json.dumps(lanes, separators=(',', ':'))) and
                all(lane in ('known', 'unknown') for lane in lanes) and
                all(lanes[position - 1] != 'unknown' or lanes[position] == 'unknown'
                    for position in range(1, len(lanes))) and
                all(positive(price) for price in prices) and
                all(lanes[position - 1] != lanes[position] or
                    (prices[position - 1] >= prices[position] if index == 0 else prices[position - 1] <= prices[position])
                    for position in range(1, len(prices))) and
                ui_passed(check.get('initialCount'), summary, 24) and ui_passed(check.get('finalCount'), summary, 48)):
            return False
    return checks[0]['cursor'] != checks[1]['cursor']


def observed_timing_fields(value):
    return value.get('timingPolicy') == JAPAN_OBSERVED_TIMING_POLICY and \
        value.get('speedGateRequired') is False and 'speedPassed' in value and \
        value['speedPassed'] is None and value.get('timingObserved') is True


def accepted_update(plan):
    return generation_update(plan) or code_update(plan)


def expected_files(plan):
    if code_update(plan):
        return CODE_UPLOAD_FILES
    return FILE_NAMES - {'image.tar'} if generation_update(plan) else FILE_NAMES


def described_files(plan):
    return expected_files(plan) | GENERATION_FILES if code_update(plan) else expected_files(plan)


def require_generation_space(directory, additional_bytes=0):
    """Re-observe actual available blocks before a data-update disk write."""
    need(type(additional_bytes) is int and additional_bytes >= 0, 'generation_disk_request')
    usage = os.statvfs(directory)
    available = usage.f_bavail * usage.f_frsize
    need(available >= additional_bytes + RELEASE_DISK_OPERATING_RESERVE, 'generation_disk_space')
    return available


def generation_disk_admission(plan, directory):
    need(generation_update(plan), 'generation_capacity_mode')
    raw_bytes = sum(item['bytes'] for item in plan['files'])
    compressed_bytes = max(item['compressedBytes'] for item in plan['files'])
    # Upload order is unrestricted: the largest compressed input may be last,
    # while every raw file (including its own decoded bytes) is still present.
    available = require_generation_space(directory, raw_bytes + compressed_bytes)
    return {'kind': 'china-generation-disk-admission-v1', 'uploadedRawBytes': raw_bytes,
            'largestCompressedBytes': compressed_bytes, 'operatingReserveBytes': RELEASE_DISK_OPERATING_RESERVE,
            'requiredBytes': raw_bytes + compressed_bytes + RELEASE_DISK_OPERATING_RESERVE,
            'availableDiskBytes': available}


def retained_runtime(plan):
    return plan.get('retainedRuntime', RETAINED)


def accepted_reference_receipt(reference):
    need(isinstance(reference, dict), 'predecessor_reference')
    proof = reference.get('proof')
    need(reference.get('market') == 'china' and isinstance(proof, dict) and
         proof.get('kind') == 'china-accepted-proof-v1', 'predecessor_proof')
    raw, receipt = decode_report(proof.get('hostReceiptBase64'))
    need(len(raw) <= 48 * 1024 and sha(raw) == proof.get('hostReceiptSha256') and
         receipt.get('version') == 1 and receipt.get('kind') == 'china-host-acceptance-v1' and
         re.fullmatch(r'[a-f0-9]{32}', receipt.get('nonce', '')), 'predecessor_proof_hash')
    bindings = {'runtimeSha': 'release', 'pricingRuntimeSha': 'pricingRuntimeSha', 'imageId': 'imageId',
                'generationId': 'generationId', 'generationManifestSha256': 'generationManifestSha256',
                'receiptSha256': 'privateGenerationReceiptSha256', 'sourceDescriptorSha256': 'sourceDescriptorSha256',
                'sourceCursor': 'sourceCursor', 'sourceObservedAt': 'sourceObservedAt'}
    need(all(reference.get(left) == receipt.get(right) and left in reference and right in receipt
             for left, right in bindings.items()), 'predecessor_reference')
    if receipt.get('release') == GEORGIA_LOCAL_EXACT_SOURCE_PROOF.get('runtimeSha') or receipt.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE:
        if any(key in receipt for key in ('transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag','previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId')):
            need(georgia_receipt_identity(receipt),'georgia_code_receipt')
            checked_georgia_target(receipt.get('georgiaTarget'))
            need(type(receipt.get('georgiaRows')) is int and 0 <= receipt['georgiaRows'] <= 9007199254740991,
                 'georgia_code_receipt')
            checked_georgia_bundled_knowledge(receipt.get('georgiaBundledKnowledge'))
            need(receipt['georgiaBundledKnowledge']['imageId'] == receipt['retainedImageId'],'georgia_knowledge_retained_image')
            checked_korea_target(receipt.get('preservedKoreaTarget'))
            checked_uae_target(receipt.get('preservedUaeTarget'))
            checked_green_target(receipt.get('preservedGreenTarget'))
    if receipt.get('release') == GREEN_LOCAL_EXACT_SOURCE_PROOF.get('runtimeSha') or receipt.get('codeScope') == GREEN_LOCAL_CODE_SCOPE:
        if any(key in receipt for key in ('transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag','previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId')):
            need(green_local_binding_ready() and receipt.get('transition') == 'code-update'
                 and receipt.get('codeScope') == GREEN_LOCAL_CODE_SCOPE and receipt.get('acceptancePolicy') == GREEN_LOCAL_TIMING_POLICY
                 and 'countAcceptance' not in receipt and receipt.get('release') == GREEN_LOCAL_EXACT_SOURCE_PROOF['runtimeSha']
                 and receipt.get('retainedRuntimeSha') == GREEN_LOCAL_RETAINED and receipt.get('retainedImageId') == GREEN_LOCAL_RETAINED_IMAGE,
                 'green_code_receipt')
            checked_green_target(receipt.get('greenTarget'))
            need(type(receipt.get('greenRows')) is int and 0 <= receipt['greenRows'] <= 9007199254740991,
                 'green_code_receipt')
            checked_green_bundled_knowledge(receipt.get('greenBundledKnowledge'))
            checked_korea_target(receipt.get('preservedKoreaTarget'))
            checked_uae_target(receipt.get('preservedUaeTarget'))
    if receipt.get('release') == UAE_LOCAL_EXACT_SOURCE_PROOF.get('runtimeSha') or receipt.get('codeScope') == UAE_LOCAL_CODE_SCOPE:
        if any(key in receipt for key in ('transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag','previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId')):
            need(uae_local_binding_ready() and receipt.get('transition') == 'code-update'
                 and receipt.get('codeScope') == UAE_LOCAL_CODE_SCOPE and receipt.get('acceptancePolicy') == UAE_LOCAL_TIMING_POLICY
                 and 'countAcceptance' not in receipt and receipt.get('release') == UAE_LOCAL_EXACT_SOURCE_PROOF['runtimeSha']
                 and receipt.get('retainedRuntimeSha') == UAE_LOCAL_RETAINED and receipt.get('retainedImageId') == UAE_LOCAL_RETAINED_IMAGE,
                 'uae_code_receipt')
            checked_uae_target(receipt.get('uaeTarget'))
            checked_korea_target(receipt.get('preservedKoreaTarget'))
    if receipt.get('release') == KOREA_LOCAL_EXACT_SOURCE_PROOF['runtimeSha'] or receipt.get('codeScope') == KOREA_LOCAL_CODE_SCOPE:
        if any(key in receipt for key in ('transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag','previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId')):
            need(korea_local_binding_ready() and receipt.get('transition') == 'code-update'
                 and receipt.get('codeScope') == KOREA_LOCAL_CODE_SCOPE and receipt.get('acceptancePolicy') == KOREA_LOCAL_TIMING_POLICY
                 and 'countAcceptance' not in receipt and receipt.get('release') == KOREA_LOCAL_EXACT_SOURCE_PROOF['runtimeSha']
                 and receipt.get('retainedRuntimeSha') == KOREA_LOCAL_RETAINED and receipt.get('retainedImageId') == KOREA_LOCAL_RETAINED_IMAGE,
                 'korea_code_receipt')
            checked_korea_target(receipt.get('koreaTarget'))
    if receipt.get('release') == CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF['runtimeSha']:
        need(catalog_filter_controls_ui_binding_ready(), 'filter_controls_ui_unbound')
        if any(key in receipt for key in ('transition', 'codeScope', 'acceptancePolicy', 'countAcceptance',
                'previousAcceptedETag', 'previousAcceptedStateSha256', 'retainedRuntimeSha', 'retainedImageId')):
            need(receipt.get('transition') == 'code-update' and receipt.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE and
                 receipt.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY and
                 receipt.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and
                 receipt.get('retainedRuntimeSha') == CATALOG_FILTER_CONTROLS_UI_RETAINED and
                 receipt.get('retainedImageId') == CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE and
                 receipt.get('retainedImageId') != receipt.get('imageId') and
                 isinstance(receipt.get('previousAcceptedETag'), str) and
                 re.fullmatch(r'"[^"\x00-\x20\x7f]{1,250}"', receipt['previousAcceptedETag']) and
                 isinstance(receipt.get('previousAcceptedStateSha256'), str) and
                 re.fullmatch(r'[a-f0-9]{64}', receipt['previousAcceptedStateSha256']),
                 'filter_controls_ui_code_receipt')
    if receipt.get('release') == JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF['runtimeSha']:
        need(japan_detail_filter_stability_binding_ready(), 'detail_filter_unbound')
        if any(key in receipt for key in ('transition', 'codeScope', 'acceptancePolicy', 'countAcceptance',
                'previousAcceptedETag', 'previousAcceptedStateSha256', 'retainedRuntimeSha', 'retainedImageId')):
            need(receipt.get('transition') == 'code-update' and receipt.get('codeScope') == JAPAN_STABILITY_CODE_SCOPE and
                 receipt.get('acceptancePolicy') == JAPAN_OBSERVED_TIMING_POLICY and
                 receipt.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY and
                 receipt.get('retainedRuntimeSha') == JAPAN_DETAIL_FILTER_STABILITY_RETAINED and
                 receipt.get('retainedImageId') == JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE and
                 receipt.get('retainedImageId') != receipt.get('imageId') and
                 isinstance(receipt.get('previousAcceptedETag'), str) and
                 re.fullmatch(r'"[^"\x00-\x20\x7f]{1,250}"', receipt['previousAcceptedETag']) and
                 isinstance(receipt.get('previousAcceptedStateSha256'), str) and
                 re.fullmatch(r'[a-f0-9]{64}', receipt['previousAcceptedStateSha256']),
                 'detail_filter_code_receipt')
    return receipt, raw


def accepted_predecessor(plan):
    """Authenticate the exact supplied state observation against its retained
    host receipt. Local receipt and mounted-generation checks happen at start."""
    state = plan.get('previousAcceptedState')
    need(isinstance(state, dict) and state.get('version') == 1 and
         state.get('kind') == 'china-accepted-state-v1' and state.get('market') == 'china' and
         type(state.get('revision')) is int and state['revision'] > 0 and state.get('pending') is None and
         isinstance(state.get('current'), dict), 'predecessor_state')
    need(canonical_sha(state) == plan.get('previousAcceptedStateSha256') and
         isinstance(plan.get('previousAcceptedETag'), str), 'predecessor_state_hash')
    reference = state['current']
    receipt, raw = accepted_reference_receipt(reference)
    commit = state.get('commit')
    need(isinstance(commit, dict) and commit.get('nonce') == receipt['nonce'] and
         commit.get('acceptedAt') == receipt.get('acceptedAt'), 'predecessor_commit')
    need(plan.get('retainedRuntime') == reference.get('runtimeSha') and plan.get('nonce') != receipt['nonce'],
         'predecessor_identity')
    if code_update(plan):
        bindings = {'pricingRuntimeSha': 'pricingRuntimeSha', 'generationId': 'generationId',
                    'generationManifestSha256': 'generationManifestSha256',
                    'privateGenerationReceiptSha256': 'receiptSha256', 'sourceDescriptorSha256': 'sourceDescriptorSha256'}
        need(plan.get('runtimeSha') != reference.get('runtimeSha') and plan.get('imageId') != reference.get('imageId') and
             all(plan.get(left) == reference.get(right) for left, right in bindings.items()), 'code_only_identity')
    else:
        need(all(plan.get(key) == reference.get(key) for key in ('runtimeSha', 'pricingRuntimeSha', 'imageId')) and
             plan.get('generationId') != reference.get('generationId'), 'data_only_identity')
    return reference, receipt, raw


def japan_rub_price_display_acceptance_passed(report):
    if not isinstance(report, dict) or not isinstance(report.get('checks'), dict):
        return False
    proof = report['checks'].get('priceSort')
    if not isinstance(proof, dict):
        return False

    def display(value, shown):
        return isinstance(value, dict) and set(value) == {'shown', 'sourceAttributeOnly', 'oneVisibleRubPricePerCard',
            'visibleYenPrices', 'minimumFontPx', 'minimumFontWeight', 'rubPricesSha256'} and \
            type(value.get('shown')) is int and value['shown'] == shown and value.get('sourceAttributeOnly') is True and \
            value.get('oneVisibleRubPricePerCard') is True and type(value.get('visibleYenPrices')) is int and value['visibleYenPrices'] == 0 and \
            type(value.get('minimumFontPx')) in (int, float) and math.isfinite(value['minimumFontPx']) and value['minimumFontPx'] >= 18 and \
            type(value.get('minimumFontWeight')) in (int, float) and value['minimumFontWeight'] == 600 and \
            isinstance(value.get('rubPricesSha256'), str) and bool(re.fullmatch('[a-f0-9]{64}', value['rubPricesSha256']))

    checks = proof.get('checks')
    return all(report.get(key) is True for key in ('japanRubPriceDisplayRequired', 'japanRubPriceDisplayPassed',
            'japanSourcePriceOrderRequired', 'japanSourcePriceOrderPassed')) and \
        proof.get('contract') == 'japan-source-price-order-browser-v2' and proof.get('priceDisplay') == 'japan-rub-primary-price-v1' and \
        isinstance(checks, list) and len(checks) == 2 and all(isinstance(check, dict) and
            check.get('sort') == ('totalRubDesc' if index == 0 else 'totalRub') and
            isinstance(check.get('rubPriceDisplay'), dict) and set(check['rubPriceDisplay']) == {'initial', 'final'} and
            display(check['rubPriceDisplay']['initial'], 24) and display(check['rubPriceDisplay']['final'], 48)
            for index, check in enumerate(checks))


def japan_sanctions_ui_acceptance_passed(report):
    """Only the exact successor may replace the old duplicate detail paragraph.

    Supplier PW remains governed by the existing API/grid/list proofs. An
    ineligible hybrid/EV PW is never required to seed a certified-power editor.
    """
    if not isinstance(report, dict) or not isinstance(report.get('checks'), dict):
        return False
    proof = report['checks'].get('sanctionsUi')
    if not (all(report.get(key) is True for key in
                ('japanSanctionsUiRequired', 'japanSanctionsUiPassed', 'japanNumericLabelOnlyRequired')) and
            isinstance(proof, dict) and set(proof) == {'contract', 'detail'} and
            proof.get('contract') == 'japan-sanctions-ui-browser-v1'):
        return False
    detail = proof.get('detail')
    keys = {'standalonePowerDuplicateAbsent', 'powerEditorPreserved', 'powerEditorEditable', 'powerKind',
            'expectedEditorHp', 'editorHp', 'supplierHp', 'supplierPreviewEligible'}
    if not (isinstance(detail, dict) and set(detail) == keys and
            all(detail.get(key) is True for key in
                ('standalonePowerDuplicateAbsent', 'powerEditorPreserved', 'powerEditorEditable')) and
            type(detail.get('supplierPreviewEligible')) is bool):
        return False

    def positive(value):
        try:
            return type(value) in (int, float) and value > 0 and math.isfinite(value)
        except OverflowError:
            return False

    expected, editor, supplier = detail['expectedEditorHp'], detail['editorHp'], detail['supplierHp']
    if not (all(value is None or positive(value) for value in (expected, editor)) and
            (supplier is None or type(supplier) is int and 0 < supplier <= 9007199254740991)):
        return False
    if detail['powerKind'] == 'supplier-preview':
        return detail['supplierPreviewEligible'] is True and supplier is not None and expected == supplier == editor
    if detail['powerKind'] == 'local':
        return positive(expected) and editor == expected
    return detail['powerKind'] == 'unseeded' and detail['supplierPreviewEligible'] is False and expected is None


def japan_sanctions_ui_report_binding_passed(report, required):
    if not isinstance(report, dict) or type(required) is not bool:
        return False
    if required:
        return japan_sanctions_ui_acceptance_passed(report)
    return 'japanSanctionsUiRequired' not in report and 'japanSanctionsUiPassed' not in report and \
        (not isinstance(report.get('checks'), dict) or 'sanctionsUi' not in report['checks'])


# CODE111 is a verified, rolled-back Green image. Its small image receipt is
# retained after bulk retirement. These immutable pins are for reading that
# terminal history only; they never extend the active deployment profile.
GREEN_CODE111_TERMINAL_PLAN = {
    'mode': 'code-update', 'codeScope': 'catalog-green-local-v1',
    'acceptancePolicy': 'green-functional-observed-timing-v1',
    'runtimeSha': 'd09cf6625293b59ac41e3ba26617ad638d77ad6c',
    'runtimeTree': '5e5a0e7ac2029e9bd15fe542f156215baa0ed75b',
    'runtimeDiffSha256': '818ae9c8774cc11f8cdd3a448ee4a9ec487c9e16df79dd275b1ec1b88d6847cb',
    'imageId': 'sha256:c9e50f8c6b815b777444593f5e8f432518219a19dd085ed259add177430892e5',
    'controllerSha': '3cd37b015abebeac806a20f7690f8ed7b32609f0',
    'retainedRuntime': '1d5bb7455c162a65bf06e1b20f392122badfad66',
    'pricingRuntimeSha': '64c6338e0db23c8999096bceefbf113c0136fe15',
}
GREEN_CODE111_IMAGE_RECEIPT_SHA256 = 'b68da9b6950a909ec0d1648167510fcd261d9cac2441c447cd92d0333185c03e'
GREEN_CODE111_IMAGE_RECEIPT_BYTES = 30734

# CODE125 never became accepted. Keep its exact public build proof readable
# after the active Japan profile moves to a new direct-f0 candidate. These pins
# authorize only the already-resolved rollback image phase, never deployment,
# ordinary recovery, a retained runtime, or an accepted serving-chain member.
JAPAN_DRIVE_CODE125_TERMINAL_PLAN = {
    'mode': 'code-update', 'codeScope': 'catalog-georgia-local-v1',
    'acceptancePolicy': 'georgia-functional-observed-timing-v1',
    'runtimeSha': '6596aced647235fa4cc80b48cd941f30e4878c82',
    'runtimeTree': '26d8940e3f487d946f64e2df5620e9618f02b91b',
    'runtimeDiffSha256': 'b2f3ef1994b516b8b0d870a5b3940228ebcb05336cd7fba4c4bf2a0087184968',
    'imageId': 'sha256:82ce45a5b95d9550f2671cb22b2f27e7278f157bf5779897b2896e2b40c35e39',
    # Host PLAN stores invocation.sourceSha (the marker), not its approved parent.
    'controllerSha': 'c81602590c71042707bcc327aba9fa11f6f9951e',
    'retainedRuntime': 'f0dfda7c45d5e42ee3d3656a00c7f45272753b93',
    'pricingRuntimeSha': '64c6338e0db23c8999096bceefbf113c0136fe15',
}
JAPAN_DRIVE_CODE125_OWNER = {
    'runId': '47975053662', 'attempt': '1',
    'revision': 'c81602590c71042707bcc327aba9fa11f6f9951e',
}
JAPAN_DRIVE_CODE125_APPROVED_SOURCE_SHA = '52593aa79e0520e308a5bd55f492e6fa47e92e36'
JAPAN_DRIVE_CODE125_RETAINED_IMAGE = 'sha256:59e4013924174bd91dc06fc2e47ff05391a894fab90ce6aecf58aa8e1d2f8624'
JAPAN_DRIVE_CODE125_IMAGE_RECEIPT_SHA256 = '28a1e256e16307006ba66801cd79705da434287d0432b2ed23483072e02b5fe6'
JAPAN_DRIVE_CODE125_IMAGE_RECEIPT_BYTES = 60492
JAPAN_DRIVE_CODE125_SERVING_PLAN_SHA256 = 'e688f66647a16b3786c9cf72ff3dbe7043a93e0a8297a028e81ab5b542053c21'
JAPAN_DRIVE_CODE125_SOURCE_PROOF = {
    'version': 1, 'kind': 'japan-drive-source-v1',
    'retainedRuntime': 'f0dfda7c45d5e42ee3d3656a00c7f45272753b93',
    'runtimeSha': '6596aced647235fa4cc80b48cd941f30e4878c82',
    'runtimeTree': '26d8940e3f487d946f64e2df5620e9618f02b91b',
    'runtimeDiffSha256': 'b2f3ef1994b516b8b0d870a5b3940228ebcb05336cd7fba4c4bf2a0087184968',
    'manifestSha256': '8705ec4f702540d50cede5a287cce091b744e77db933d654fd0af4ca37ff6a1a',
    'files': 123,
}


def checked_japan_drive_code125_terminal_plan(plan, image_receipt_raw, intent):
    need(all(plan.get(key) == value for key, value in JAPAN_DRIVE_CODE125_TERMINAL_PLAN.items())
         and 'countAcceptance' not in plan, 'japan_code125_terminal_history_plan')
    need(isinstance(intent, dict) and intent.get('owner') == JAPAN_DRIVE_CODE125_OWNER
         and intent.get('status') == 'aborted' and intent.get('transition') == 'code-update'
         and intent.get('resolution', {}).get('kind') == 'rolled_back', 'japan_code125_terminal_history_owner')
    need(isinstance(image_receipt_raw, bytes) and len(image_receipt_raw) == JAPAN_DRIVE_CODE125_IMAGE_RECEIPT_BYTES
         and sha(image_receipt_raw) == JAPAN_DRIVE_CODE125_IMAGE_RECEIPT_SHA256,
         'japan_code125_terminal_history_receipt')
    image = json.loads(image_receipt_raw)
    need(image.get('georgiaLocalReviewedSource') == JAPAN_DRIVE_CODE125_SOURCE_PROOF
         and all(image.get(key) == plan[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256',
                  'imageId', 'retainedRuntime', 'pricingRuntimeSha', 'codeScope', 'acceptancePolicy')),
         'japan_code125_terminal_history_source')
    # Reconstruct the immutable 5259 serving plan from its exact image receipt;
    # the source-plan hash is not confused with codeSourcePlanSha256, which
    # authenticates the previous accepted host PLAN and varies with live data.
    serving = {
        'version': 1, 'market': 'china', 'minimumYear': 2014,
        'source': {'owner': {'runId': '45349439965', 'attempt': '1',
                   'revision': 'be1da8b4c7c54ccfb8285a96a4b8d702aec52741'},
                   'receiptSha256': 'ba1475890fdee71c5a4a16b3461e3f7e03ae62bda6d6a20fb3175d75eb494edb'},
        'encyclopedia': {'bindingReleaseSha': '83ff17075e9188dcf227c8752dc064248d5f42e0',
                         'expectedIndexDigest': 'bf2c72cb7a260ef093c0a43c2b0dad9c4c9094a4d6dc3811dd0d7f7626b0d72b'},
        **{key: image[key] for key in ('retainedRuntime', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256',
             'runtimeFiles', 'pricingRuntimeSha', 'pricingRuntimeTree', 'codeScope', 'acceptancePolicy')},
        **{key: image['servingCompatibility'][key] for key in ('pricingToServingDiffSha256', 'pricingToServingFiles')},
    }
    need(canonical_sha(serving) == JAPAN_DRIVE_CODE125_SERVING_PLAN_SHA256,
         'japan_code125_terminal_history_serving_plan')
    checked_code_image_storage_proof(plan, image)
    return _validate_plan(plan, terminal_japan_drive=True)


# CODE126 never became accepted. Keep its exact public build proof readable
# after the active Japan profile moves to a new direct-f0 candidate. These pins
# authorize only the already-resolved rollback image phase, never deployment,
# ordinary recovery, a retained runtime, or an accepted serving-chain member.
JAPAN_DRIVE_CODE126_TERMINAL_PLAN = {
    'mode': 'code-update', 'codeScope': 'catalog-georgia-local-v1',
    'acceptancePolicy': 'georgia-functional-observed-timing-v1',
    'runtimeSha': '82ae8799aaca9152a588c0abd8a71c2f7318c327',
    'runtimeTree': 'a7e004403909abf75a71e80781f97bc9dd18af53',
    'runtimeDiffSha256': 'ab29599dfda35b082398e0927ef1ccf58b98a5ebe6456c72fff733f711611f3a',
    'imageId': 'sha256:4995e5f72df41898582df601c7154df7e64a3a02fdc758eb59657e346f5807a2',
    # Host PLAN stores invocation.sourceSha (the marker), not its approved parent.
    'controllerSha': '3f6f22cb5db5b74a6eb0df2887b045298d7678f0',
    'retainedRuntime': 'f0dfda7c45d5e42ee3d3656a00c7f45272753b93',
    'pricingRuntimeSha': '64c6338e0db23c8999096bceefbf113c0136fe15',
}
JAPAN_DRIVE_CODE126_OWNER = {
    'runId': '47990010228', 'attempt': '1',
    'revision': '3f6f22cb5db5b74a6eb0df2887b045298d7678f0',
}
JAPAN_DRIVE_CODE126_APPROVED_SOURCE_SHA = '4673dd36f4b16c5e4112fbd92cbfba8506b29dd7'
JAPAN_DRIVE_CODE126_RETAINED_IMAGE = 'sha256:59e4013924174bd91dc06fc2e47ff05391a894fab90ce6aecf58aa8e1d2f8624'
JAPAN_DRIVE_CODE126_IMAGE_RECEIPT_SHA256 = '57f3aa5e5d3457dfe7273e99f0b54a118051c541379b625cc0c42f83164d20ce'
JAPAN_DRIVE_CODE126_IMAGE_RECEIPT_BYTES = 60841
JAPAN_DRIVE_CODE126_SERVING_PLAN_SHA256 = 'c89b20aebe31c4ded4d0712252a54ad4447b25d69e059581e3d8c6848c33f60b'
JAPAN_DRIVE_CODE126_SOURCE_PROOF = {
    'version': 1, 'kind': 'japan-drive-source-v1',
    'retainedRuntime': 'f0dfda7c45d5e42ee3d3656a00c7f45272753b93',
    'runtimeSha': '82ae8799aaca9152a588c0abd8a71c2f7318c327',
    'runtimeTree': 'a7e004403909abf75a71e80781f97bc9dd18af53',
    'runtimeDiffSha256': 'ab29599dfda35b082398e0927ef1ccf58b98a5ebe6456c72fff733f711611f3a',
    'manifestSha256': '7df1f12b491a14265f60f2c49664713d80d1cc178e043c3a4438662490160cf0',
    'files': 128,
}


def checked_japan_drive_code126_terminal_plan(plan, image_receipt_raw, intent):
    need(all(plan.get(key) == value for key, value in JAPAN_DRIVE_CODE126_TERMINAL_PLAN.items())
         and 'countAcceptance' not in plan, 'japan_code126_terminal_history_plan')
    need(isinstance(intent, dict) and intent.get('owner') == JAPAN_DRIVE_CODE126_OWNER
         and intent.get('status') == 'aborted' and intent.get('transition') == 'code-update'
         and intent.get('resolution', {}).get('kind') == 'rolled_back', 'japan_code126_terminal_history_owner')
    need(isinstance(image_receipt_raw, bytes) and len(image_receipt_raw) == JAPAN_DRIVE_CODE126_IMAGE_RECEIPT_BYTES
         and sha(image_receipt_raw) == JAPAN_DRIVE_CODE126_IMAGE_RECEIPT_SHA256,
         'japan_code126_terminal_history_receipt')
    image = json.loads(image_receipt_raw)
    need(image.get('georgiaLocalReviewedSource') == JAPAN_DRIVE_CODE126_SOURCE_PROOF
         and all(image.get(key) == plan[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256',
                  'imageId', 'retainedRuntime', 'pricingRuntimeSha', 'codeScope', 'acceptancePolicy')),
         'japan_code126_terminal_history_source')
    # Reconstruct the immutable 4673 serving plan from its exact image receipt;
    # the source-plan hash is not confused with codeSourcePlanSha256, which
    # authenticates the previous accepted host PLAN and varies with live data.
    serving = {
        'version': 1, 'market': 'china', 'minimumYear': 2014,
        'source': {'owner': {'runId': '45349439965', 'attempt': '1',
                   'revision': 'be1da8b4c7c54ccfb8285a96a4b8d702aec52741'},
                   'receiptSha256': 'ba1475890fdee71c5a4a16b3461e3f7e03ae62bda6d6a20fb3175d75eb494edb'},
        'encyclopedia': {'bindingReleaseSha': '83ff17075e9188dcf227c8752dc064248d5f42e0',
                         'expectedIndexDigest': 'bf2c72cb7a260ef093c0a43c2b0dad9c4c9094a4d6dc3811dd0d7f7626b0d72b'},
        **{key: image[key] for key in ('retainedRuntime', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256',
             'runtimeFiles', 'pricingRuntimeSha', 'pricingRuntimeTree', 'codeScope', 'acceptancePolicy')},
        **{key: image['servingCompatibility'][key] for key in ('pricingToServingDiffSha256', 'pricingToServingFiles')},
    }
    need(canonical_sha(serving) == JAPAN_DRIVE_CODE126_SERVING_PLAN_SHA256,
         'japan_code126_terminal_history_serving_plan')
    checked_code_image_storage_proof(plan, image)
    return _validate_plan(plan, terminal_japan_drive=True)


# CODE127 never became accepted. Keep its exact public build proof readable
# after the active Japan profile moves to a new direct-f0 candidate. These pins
# authorize only the already-resolved rollback image phase, never deployment,
# ordinary recovery, a retained runtime, or an accepted serving-chain member.
JAPAN_DRIVE_CODE127_TERMINAL_PLAN = {
    'mode': 'code-update', 'codeScope': 'catalog-georgia-local-v1',
    'acceptancePolicy': 'georgia-functional-observed-timing-v1',
    'runtimeSha': '5788e08b3ac622c5eca4344fe0d2e17834ace2a1',
    'runtimeTree': 'b771612d47889b815d51305fc8407ddc882ea42f',
    'runtimeDiffSha256': '3b24cb7965ce2c54760c99883ba36ccbb8d9a79945ff909d82e2ee77af8b90cf',
    'imageId': 'sha256:d82448ac3e04e9898e14ad8e909f0edc15cec6654a34b7643a9ff1347067d5de',
    # Host PLAN stores invocation.sourceSha (the marker), not its approved parent.
    'controllerSha': 'd75abd012909dcd27c3f745c4c83f9fd577742e7',
    'retainedRuntime': 'f0dfda7c45d5e42ee3d3656a00c7f45272753b93',
    'pricingRuntimeSha': '64c6338e0db23c8999096bceefbf113c0136fe15',
}
JAPAN_DRIVE_CODE127_OWNER = {
    'runId': '48035574742', 'attempt': '1',
    'revision': 'd75abd012909dcd27c3f745c4c83f9fd577742e7',
}
JAPAN_DRIVE_CODE127_APPROVED_SOURCE_SHA = '8539356dbc21f531a143b409c262c42b74cab799'
JAPAN_DRIVE_CODE127_RETAINED_IMAGE = 'sha256:59e4013924174bd91dc06fc2e47ff05391a894fab90ce6aecf58aa8e1d2f8624'
JAPAN_DRIVE_CODE127_IMAGE_RECEIPT_SHA256 = '1467277234e157f52c318acca47fde7bf453c9c9148d138aeea88487d69866d1'
JAPAN_DRIVE_CODE127_IMAGE_RECEIPT_BYTES = 60841
JAPAN_DRIVE_CODE127_SERVING_PLAN_SHA256 = 'f87892fdb074a1564ccd2f16379533d4aec9b770180564919c17199079e6fc88'
JAPAN_DRIVE_CODE127_SOURCE_PROOF = {
    'version': 1, 'kind': 'japan-drive-source-v1',
    'retainedRuntime': 'f0dfda7c45d5e42ee3d3656a00c7f45272753b93',
    'runtimeSha': '5788e08b3ac622c5eca4344fe0d2e17834ace2a1',
    'runtimeTree': 'b771612d47889b815d51305fc8407ddc882ea42f',
    'runtimeDiffSha256': '3b24cb7965ce2c54760c99883ba36ccbb8d9a79945ff909d82e2ee77af8b90cf',
    'manifestSha256': 'f5fbac5afb354ca61279e64514021683881e4384ae2d3e02fcd883da3f11c526',
    'files': 128,
}


def checked_japan_drive_code127_terminal_plan(plan, image_receipt_raw, intent):
    need(all(plan.get(key) == value for key, value in JAPAN_DRIVE_CODE127_TERMINAL_PLAN.items())
         and 'countAcceptance' not in plan, 'japan_code127_terminal_history_plan')
    need(isinstance(intent, dict) and intent.get('owner') == JAPAN_DRIVE_CODE127_OWNER
         and intent.get('status') == 'aborted' and intent.get('transition') == 'code-update'
         and intent.get('resolution', {}).get('kind') == 'rolled_back', 'japan_code127_terminal_history_owner')
    need(isinstance(image_receipt_raw, bytes) and len(image_receipt_raw) == JAPAN_DRIVE_CODE127_IMAGE_RECEIPT_BYTES
         and sha(image_receipt_raw) == JAPAN_DRIVE_CODE127_IMAGE_RECEIPT_SHA256,
         'japan_code127_terminal_history_receipt')
    image = json.loads(image_receipt_raw)
    need(image.get('georgiaLocalReviewedSource') == JAPAN_DRIVE_CODE127_SOURCE_PROOF
         and all(image.get(key) == plan[key] for key in ('runtimeSha', 'runtimeTree', 'runtimeDiffSha256',
                  'imageId', 'retainedRuntime', 'pricingRuntimeSha', 'codeScope', 'acceptancePolicy')),
         'japan_code127_terminal_history_source')
    # Reconstruct the immutable 8539 serving plan from its exact image receipt;
    # the source-plan hash is not confused with codeSourcePlanSha256, which
    # authenticates the previous accepted host PLAN and varies with live data.
    serving = {
        'version': 1, 'market': 'china', 'minimumYear': 2014,
        'source': {'owner': {'runId': '45349439965', 'attempt': '1',
                   'revision': 'be1da8b4c7c54ccfb8285a96a4b8d702aec52741'},
                   'receiptSha256': 'ba1475890fdee71c5a4a16b3461e3f7e03ae62bda6d6a20fb3175d75eb494edb'},
        'encyclopedia': {'bindingReleaseSha': '83ff17075e9188dcf227c8752dc064248d5f42e0',
                         'expectedIndexDigest': 'bf2c72cb7a260ef093c0a43c2b0dad9c4c9094a4d6dc3811dd0d7f7626b0d72b'},
        **{key: image[key] for key in ('retainedRuntime', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256',
             'runtimeFiles', 'pricingRuntimeSha', 'pricingRuntimeTree', 'codeScope', 'acceptancePolicy')},
        **{key: image['servingCompatibility'][key] for key in ('pricingToServingDiffSha256', 'pricingToServingFiles')},
    }
    need(canonical_sha(serving) == JAPAN_DRIVE_CODE127_SERVING_PLAN_SHA256,
         'japan_code127_terminal_history_serving_plan')
    checked_code_image_storage_proof(plan, image)
    return _validate_plan(plan, terminal_japan_drive=True)


def validate_plan(plan):
    """All init, deployment and ordinary recovery paths use the active profile."""
    return _validate_plan(plan)


def validate_terminal_rollback_plan(plan, image_receipt_raw=None, *, terminal_intent=None):
    """Read one exact historical image only inside resolved rollback cleanup.

    The caller separately binds the private intent, unchanged accepted state,
    rollback receipt, retired-files proof and both host locks. No input flag can
    enable this path in validate_plan or any deployment/recovery protocol.
    """
    if plan.get('runtimeSha') == JAPAN_DRIVE_CODE125_TERMINAL_PLAN['runtimeSha']:
        return checked_japan_drive_code125_terminal_plan(plan, image_receipt_raw, terminal_intent)
    if plan.get('runtimeSha') == JAPAN_DRIVE_CODE126_TERMINAL_PLAN['runtimeSha']:
        return checked_japan_drive_code126_terminal_plan(plan, image_receipt_raw, terminal_intent)
    if plan.get('runtimeSha') == JAPAN_DRIVE_CODE127_TERMINAL_PLAN['runtimeSha']:
        return checked_japan_drive_code127_terminal_plan(plan, image_receipt_raw, terminal_intent)
    if plan.get('runtimeSha') != GREEN_CODE111_TERMINAL_PLAN['runtimeSha']:
        return validate_plan(plan)
    need(all(plan.get(key) == value for key, value in GREEN_CODE111_TERMINAL_PLAN.items())
         and 'countAcceptance' not in plan, 'green_terminal_history_plan')
    need(isinstance(image_receipt_raw, bytes) and len(image_receipt_raw) == GREEN_CODE111_IMAGE_RECEIPT_BYTES
         and sha(image_receipt_raw) == GREEN_CODE111_IMAGE_RECEIPT_SHA256, 'green_terminal_history_receipt')
    proof = plan.get('codeImageStorageProof')
    need(isinstance(proof, dict) and proof.get('imageReceiptSha256') == GREEN_CODE111_IMAGE_RECEIPT_SHA256,
         'green_terminal_history_receipt')
    # The normal storage-proof validator also binds this hash to the exact
    # image-receipt descriptor in PLAN and checks the unchanged image proof.
    return _validate_plan(plan, terminal_green=True)


def _validate_plan(plan, *, terminal_green=False, terminal_japan_drive=False):
    need(plan.get('mode') in (None, 'generation-update', 'code-update'), 'plan_mode')
    if plan.get('codeScope') == GEORGIA_LOCAL_CODE_SCOPE or code_update(plan) and (
            plan.get('retainedRuntime') == GEORGIA_LOCAL_RETAINED
            or GEORGIA_LOCAL_EXACT_SOURCE_PROOF.get('runtimeSha') is not None and plan.get('runtimeSha') == GEORGIA_LOCAL_EXACT_SOURCE_PROOF['runtimeSha']):
        need(code_update(plan) and (georgia_local_identity(plan) or terminal_japan_drive), 'georgia_code_identity')
        checked_georgia_target(plan.get('georgiaTarget'))
        checked_korea_target(plan.get('preservedKoreaTarget'))
        checked_uae_target(plan.get('preservedUaeTarget'))
        checked_green_target(plan.get('preservedGreenTarget'))
        checked_georgia_bundled_knowledge(plan.get('georgiaBundledKnowledge'))
        retained_image = JAPAN_DRIVE_CODE125_RETAINED_IMAGE if terminal_japan_drive else georgia_profile_retained_image(plan)
        need(plan.get('previousAcceptedState',{}).get('current',{}).get('imageId') == retained_image
             and plan['georgiaBundledKnowledge']['imageId'] == retained_image, 'georgia_retained_image')
    elif 'georgiaTarget' in plan or 'preservedGreenTarget' in plan or 'georgiaBundledKnowledge' in plan:
        need(False, 'georgia_target_scope')
    if plan.get('codeScope') == GREEN_LOCAL_CODE_SCOPE or code_update(plan) and (
            plan.get('retainedRuntime') == GREEN_LOCAL_RETAINED
            or GREEN_LOCAL_EXACT_SOURCE_PROOF.get('runtimeSha') is not None and plan.get('runtimeSha') == GREEN_LOCAL_EXACT_SOURCE_PROOF['runtimeSha']):
        need(code_update(plan) and (green_local_identity(plan) or terminal_green), 'green_code_identity')
        checked_green_target(plan.get('greenTarget'))
        checked_korea_target(plan.get('preservedKoreaTarget'))
        checked_uae_target(plan.get('preservedUaeTarget'))
        checked_green_bundled_knowledge(plan.get('greenBundledKnowledge'))
        need(plan.get('previousAcceptedState',{}).get('current',{}).get('imageId') == GREEN_LOCAL_RETAINED_IMAGE, 'green_retained_image')
    elif 'greenTarget' in plan or 'preservedUaeTarget' in plan and not (georgia_observed_timing(plan) or terminal_japan_drive) or 'greenBundledKnowledge' in plan:
        need(False, 'green_target_scope')
    if plan.get('codeScope') == UAE_LOCAL_CODE_SCOPE or code_update(plan) and (
            plan.get('retainedRuntime') == UAE_LOCAL_RETAINED
            or UAE_LOCAL_EXACT_SOURCE_PROOF.get('runtimeSha') is not None and plan.get('runtimeSha') == UAE_LOCAL_EXACT_SOURCE_PROOF['runtimeSha']):
        need(code_update(plan) and uae_local_identity(plan), 'uae_code_identity')
        checked_uae_target(plan.get('uaeTarget'))
        checked_korea_target(plan.get('preservedKoreaTarget'))
        need(plan.get('previousAcceptedState',{}).get('current',{}).get('imageId') == UAE_LOCAL_RETAINED_IMAGE, 'uae_retained_image')
    elif 'uaeTarget' in plan or 'preservedKoreaTarget' in plan and not (green_observed_timing(plan) or georgia_observed_timing(plan) or terminal_green or terminal_japan_drive):
        need(False, 'uae_target_scope')
    if plan.get('codeScope') == KOREA_LOCAL_CODE_SCOPE or plan.get('retainedRuntime') == KOREA_LOCAL_RETAINED and code_update(plan):
        need(code_update(plan) and korea_local_identity(plan), 'korea_code_identity')
        checked_korea_target(plan.get('koreaTarget'))
        need(plan.get('previousAcceptedState',{}).get('current',{}).get('imageId') == KOREA_LOCAL_RETAINED_IMAGE, 'korea_retained_image')
    elif 'koreaTarget' in plan:
        need(False, 'korea_target_scope')
    if plan.get('runtimeSha') == CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF['runtimeSha']:
        need(catalog_filter_controls_ui_binding_ready(), 'code_catalog_filter_controls_ui_unbound')
        need(accepted_update(plan), 'code_catalog_filter_controls_ui_mode')
        if code_update(plan) or any(key in plan for key in ('codeScope', 'acceptancePolicy', 'countAcceptance',
                'codeSourcePlanSha256', 'codeSourceOracleSha256', 'codeImageStorageProof')):
            need(code_update(plan) and catalog_filter_controls_ui_identity(plan),
                 'code_catalog_filter_controls_ui_identity')
    if plan.get('runtimeSha') == JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF['runtimeSha']:
        need(japan_detail_filter_stability_binding_ready(), 'code_japan_detail_filter_stability_unbound')
        need(accepted_update(plan), 'code_japan_detail_filter_stability_mode')
        if code_update(plan) or any(key in plan for key in ('codeScope', 'acceptancePolicy', 'countAcceptance',
                'codeSourcePlanSha256', 'codeSourceOracleSha256', 'codeImageStorageProof')):
            need(code_update(plan) and japan_detail_filter_stability_identity(plan),
                 'code_japan_detail_filter_stability_identity')
    if 'acceptancePolicy' in plan:
        need(japan_observed_timing(plan) or korea_observed_timing(plan) or uae_observed_timing(plan) or green_observed_timing(plan) or georgia_observed_timing(plan) or terminal_green or terminal_japan_drive, 'timing_policy_scope')
    if 'countAcceptance' in plan:
        need(japan_observed_timing(plan) and
             ((plan.get('retainedRuntime') == JAPAN_STABILITY_EXACT_COUNT_RETAINED and
               plan['countAcceptance'] == JAPAN_SOURCE_BOUNDED_INCREMENTAL_POLICY) or
              (plan.get('retainedRuntime') in (JAPAN_STABILITY_SOURCE_COUNT_RETAINED, JAPAN_STABILITY_MODEL_CURSOR_RETAINED,
                                             JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED, JAPAN_STABILITY_CATALOG_UI_RETAINED, PRIVACY_UI_RETAINED, JAPAN_UI_PHOTO_RETAINED) and
               plan['countAcceptance'] == JAPAN_SOURCE_COUNT_POLICY) or
              (cookie_notice_binding_ready() and plan.get('retainedRuntime') == COOKIE_NOTICE_RETAINED and
               plan['countAcceptance'] == JAPAN_SOURCE_COUNT_POLICY) or
              (numeric_count_ui_binding_ready() and plan.get('retainedRuntime') == NUMERIC_COUNT_UI_RETAINED and
               plan['countAcceptance'] == JAPAN_SOURCE_COUNT_POLICY) or
              (strict_numeric_count_ui_binding_ready() and plan.get('retainedRuntime') == STRICT_NUMERIC_COUNT_UI_RETAINED and
               plan['countAcceptance'] == JAPAN_SOURCE_COUNT_POLICY) or
              (japan_sanctions_ui_binding_ready() and plan.get('retainedRuntime') == JAPAN_SANCTIONS_UI_RETAINED and
               plan['countAcceptance'] == JAPAN_SOURCE_COUNT_POLICY) or
              (selection_city_sharing_binding_ready() and plan.get('retainedRuntime') == SELECTION_CITY_SHARING_RETAINED and
               plan['countAcceptance'] == JAPAN_SOURCE_COUNT_POLICY) or
              (japan_mini_related_count_binding_ready() and plan.get('retainedRuntime') == JAPAN_MINI_RELATED_COUNT_RETAINED and
               plan['countAcceptance'] == JAPAN_SOURCE_COUNT_POLICY) or
              (selection_social_preview_binding_ready() and plan.get('retainedRuntime') == SELECTION_SOCIAL_PREVIEW_RETAINED and
               plan['countAcceptance'] == JAPAN_SOURCE_COUNT_POLICY) or
              (selection_sharing_compatibility_binding_ready() and plan.get('retainedRuntime') == SELECTION_SHARING_COMPATIBILITY_RETAINED and
               plan['countAcceptance'] == JAPAN_SOURCE_COUNT_POLICY) or
              (selection_usability_binding_ready() and plan.get('retainedRuntime') == SELECTION_USABILITY_RETAINED and
               plan['countAcceptance'] == JAPAN_SOURCE_COUNT_POLICY) or
              selection_entry_identity(plan) or japan_chassis_reliability_family_identity(plan) or
              (sharing_restoration_binding_ready() and plan.get('retainedRuntime') == SHARING_RESTORATION_RETAINED and
               plan['countAcceptance'] == JAPAN_SOURCE_COUNT_POLICY)), 'count_acceptance_scope')
    need(plan.get('version') == 1 and plan.get('market') == 'china' and
         (accepted_update(plan) or plan.get('retainedRuntime') == RETAINED) and
         plan.get('servingCalculationVersion') == CALCULATION, 'plan_scope')
    for key in ('runtimeSha', 'pricingRuntimeSha', 'runtimeTree', 'controllerSha'):
        need(re.fullmatch(r'[a-f0-9]{40}', plan.get(key, '')), 'plan_revision')
    for key in ('runtimeDiffSha256', 'generationManifestSha256', 'privateGenerationReceiptSha256', 'sourceDescriptorSha256'):
        need(re.fullmatch(r'[a-f0-9]{64}', plan.get(key, '')), 'plan_digest')
    need(re.fullmatch(r'gen_china_[1-9]\d*_[1-9]\d*', plan.get('generationId', '')) and
         re.fullmatch(r'[a-f0-9]{32}', plan.get('nonce', '')) and
         re.fullmatch(r'sha256:[a-f0-9]{64}', plan.get('imageId', '')), 'plan_identity')
    files = plan.get('files', [])
    required = described_files(plan)
    need(isinstance(files, list) and {f['name'] for f in files} == required and len(files) == len(required), 'plan_files')
    for file in files:
        need(type(file.get('bytes')) is int and file['bytes'] > 0 and re.fullmatch(r'[a-f0-9]{64}', file.get('sha256', '')) and
             type(file.get('compressedBytes')) is int and file['compressedBytes'] > 0 and
             re.fullmatch(r'[a-f0-9]{64}', file.get('compressedSha256', '')), 'plan_file')
    need(next(f for f in files if f['name'] == 'GENERATION.json')['sha256'] == plan['generationManifestSha256'], 'plan_generation')
    need(next(f for f in files if f['name'] == 'accepted-speed-baseline.json')['sha256'] ==
         '32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59', 'speed_baseline')
    previous_etag, previous_sha = plan.get('previousAcceptedETag'), plan.get('previousAcceptedStateSha256')
    need((previous_etag is None and previous_sha is None) or
         (isinstance(previous_etag, str) and re.fullmatch(r'"[^"\x00-\x20\x7f]{1,250}"', previous_etag) and
          isinstance(previous_sha, str) and re.fullmatch(r'[a-f0-9]{64}', previous_sha)), 'previous_state')
    if accepted_update(plan):
        reference, _, _ = accepted_predecessor(plan)
        if plan.get('countAcceptance') == JAPAN_SOURCE_COUNT_POLICY:
            need((reference.get('runtimeSha'), reference.get('imageId')) in (
                 (JAPAN_STABILITY_SOURCE_COUNT_RETAINED, JAPAN_STABILITY_SOURCE_COUNT_RETAINED_IMAGE),
                 (JAPAN_STABILITY_MODEL_CURSOR_RETAINED, JAPAN_STABILITY_MODEL_CURSOR_RETAINED_IMAGE),
                 (JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED, JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_IMAGE),
                 (JAPAN_STABILITY_CATALOG_UI_RETAINED, JAPAN_STABILITY_CATALOG_UI_RETAINED_IMAGE),
                 (PRIVACY_UI_RETAINED, PRIVACY_UI_RETAINED_IMAGE),
                 (JAPAN_UI_PHOTO_RETAINED, JAPAN_UI_PHOTO_RETAINED_IMAGE)) or
                 (cookie_notice_binding_ready() and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (COOKIE_NOTICE_RETAINED, COOKIE_NOTICE_RETAINED_IMAGE)) or
                 (numeric_count_ui_binding_ready() and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (NUMERIC_COUNT_UI_RETAINED, NUMERIC_COUNT_UI_RETAINED_IMAGE)) or
                 (strict_numeric_count_ui_binding_ready() and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (STRICT_NUMERIC_COUNT_UI_RETAINED, STRICT_NUMERIC_COUNT_UI_RETAINED_IMAGE)) or
                 (japan_sanctions_ui_binding_ready() and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (JAPAN_SANCTIONS_UI_RETAINED, JAPAN_SANCTIONS_UI_RETAINED_IMAGE)) or
                 (selection_city_sharing_binding_ready() and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (SELECTION_CITY_SHARING_RETAINED, SELECTION_CITY_SHARING_RETAINED_IMAGE)) or
                 (japan_mini_related_count_binding_ready() and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (JAPAN_MINI_RELATED_COUNT_RETAINED, JAPAN_MINI_RELATED_COUNT_RETAINED_IMAGE)) or
                 (selection_social_preview_binding_ready() and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (SELECTION_SOCIAL_PREVIEW_RETAINED, SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE)) or
                 (selection_sharing_compatibility_binding_ready() and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (SELECTION_SHARING_COMPATIBILITY_RETAINED, SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE)) or
                 (selection_usability_binding_ready() and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (SELECTION_USABILITY_RETAINED, SELECTION_USABILITY_RETAINED_IMAGE)) or
                 (selection_entry_identity(plan) and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (SELECTION_ENTRY_RETAINED, SELECTION_ENTRY_RETAINED_IMAGE)) or
                 (japan_chassis_reliability_identity(plan) and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (JAPAN_CHASSIS_RELIABILITY_RETAINED, JAPAN_CHASSIS_RELIABILITY_RETAINED_IMAGE)) or
                 (japan_chassis_source_recovery_identity(plan) and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED, JAPAN_CHASSIS_SOURCE_RECOVERY_RETAINED_IMAGE)) or
                 (japan_chassis_fixture_compatibility_identity(plan) and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE)) or
                 (japan_chassis_public_dto_identity(plan) and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (JAPAN_CHASSIS_PUBLIC_DTO_RETAINED, JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE)) or
                 (catalog_filter_controls_ui_identity(plan) and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (CATALOG_FILTER_CONTROLS_UI_RETAINED, CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE)) or
                 (japan_detail_filter_stability_identity(plan) and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (JAPAN_DETAIL_FILTER_STABILITY_RETAINED, JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE)) or
                 (sharing_restoration_binding_ready() and (reference.get('runtimeSha'), reference.get('imageId')) ==
                  (SHARING_RESTORATION_RETAINED, SHARING_RESTORATION_RETAINED_IMAGE)),
                 'source_count_retained_image')
        if code_update(plan):
            scope = code_scope(plan)
            need(scope not in (JAPAN_COMPLETION_CODE_SCOPE, JAPAN_COMPLETION_V2_CODE_SCOPE)
                 or plan.get('retainedRuntime') == JAPAN_COMPLETION_RETAINED,
                 'code_completion_predecessor')
            need(scope != JAPAN_USABILITY_CODE_SCOPE or plan.get('retainedRuntime') == JAPAN_USABILITY_RETAINED,
                 'code_usability_predecessor')
            need(scope not in (CRM_CHINA_CODE_SCOPE, CRM_JAPAN_PHOTO_CODE_SCOPE)
                 or plan.get('retainedRuntime') == CRM_CHINA_RETAINED,
                 'code_crm_predecessor')
            need(scope != JAPAN_PAGINATION_CODE_SCOPE or plan.get('retainedRuntime') == JAPAN_PAGINATION_RETAINED,
                 'code_pagination_predecessor')
            need(scope != JAPAN_STABILITY_CODE_SCOPE or
                 ((plan.get('retainedRuntime') in (JAPAN_STABILITY_RETAINED, JAPAN_STABILITY_PRICE_SORT_RETAINED,
                                               JAPAN_STABILITY_EXACT_COUNT_RETAINED, JAPAN_STABILITY_SOURCE_COUNT_RETAINED,
                                               JAPAN_STABILITY_MODEL_CURSOR_RETAINED, JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED,
                                               JAPAN_STABILITY_CATALOG_UI_RETAINED, PRIVACY_UI_RETAINED, JAPAN_UI_PHOTO_RETAINED) or
                  cookie_notice_binding_ready() and plan.get('retainedRuntime') == COOKIE_NOTICE_RETAINED or
                  numeric_count_ui_binding_ready() and plan.get('retainedRuntime') == NUMERIC_COUNT_UI_RETAINED or
                  strict_numeric_count_ui_binding_ready() and plan.get('retainedRuntime') == STRICT_NUMERIC_COUNT_UI_RETAINED or
                  japan_sanctions_ui_binding_ready() and plan.get('retainedRuntime') == JAPAN_SANCTIONS_UI_RETAINED or
                  selection_city_sharing_binding_ready() and plan.get('retainedRuntime') == SELECTION_CITY_SHARING_RETAINED or
                  japan_mini_related_count_binding_ready() and plan.get('retainedRuntime') == JAPAN_MINI_RELATED_COUNT_RETAINED or
                  selection_social_preview_binding_ready() and plan.get('retainedRuntime') == SELECTION_SOCIAL_PREVIEW_RETAINED or
                  selection_sharing_compatibility_binding_ready() and plan.get('retainedRuntime') == SELECTION_SHARING_COMPATIBILITY_RETAINED or
                  selection_usability_binding_ready() and plan.get('retainedRuntime') == SELECTION_USABILITY_RETAINED or
                  selection_entry_identity(plan) or japan_chassis_reliability_family_identity(plan) or
                  sharing_restoration_binding_ready() and plan.get('retainedRuntime') == SHARING_RESTORATION_RETAINED) and
                  bool(JAPAN_STABILITY_CODE_FILES) and JAPAN_PAGINATION_CODE_FILES <= JAPAN_STABILITY_CODE_FILES),
                 'code_stability_predecessor')
            need(all(isinstance(plan.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', plan[key])
                     for key in ('codeSourcePlanSha256', 'codeSourceOracleSha256')), 'code_source_binding')
    else:
        need('previousAcceptedState' not in plan, 'unexpected_predecessor')
    # Existing accepted/rollback records predate storage proofs. Their original
    # PLAN bytes remain valid history; only a new code Host init requires one.
    if 'codeImageStorageProof' in plan:
        checked_code_image_storage_proof(plan)


def checked_code_image_storage_proof(plan, image_receipt=None):
    proof = plan.get('codeImageStorageProof')
    keys = {'version', 'kind', 'imageId', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'platform',
            'archiveBytes', 'archiveSha256', 'imageReceiptSha256', 'configSha256', 'rootFsSha256',
            'manifestId', 'contentBytes', 'unpackedBytes', 'totalBytes', 'builder'}
    need(code_update(plan) and isinstance(proof, dict) and set(proof) == keys and
         proof.get('version') == 1 and proof.get('kind') == 'china-image-storage-v1', 'code_storage_proof')
    files = {row['name']: row for row in plan['files']}
    need(all(proof.get(key) == plan.get(key) for key in ('imageId', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256')) and
         isinstance(proof.get('manifestId'), str) and re.fullmatch(r'sha256:[a-f0-9]{64}', proof['manifestId']) and
         proof.get('platform') == 'linux/amd64' and
         all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{64}', proof[key])
             for key in ('archiveSha256', 'imageReceiptSha256', 'configSha256', 'rootFsSha256')) and
         proof.get('archiveBytes') == files['image.tar']['bytes'] and
         proof.get('archiveSha256') == files['image.tar']['sha256'] and
         proof.get('imageReceiptSha256') == files['image-receipt.json']['sha256'], 'code_storage_binding')
    need(proof.get('builder') == {'version': '29.1.3', 'driver': 'overlayfs', 'driverType': 'io.containerd.snapshotter.v1'},
         'code_storage_builder')
    need(all(type(proof.get(key)) is int and 0 < proof[key] <= 9007199254740991
             for key in ('archiveBytes', 'contentBytes', 'unpackedBytes', 'totalBytes')) and
         proof['contentBytes'] <= proof['archiveBytes'] and
         proof['totalBytes'] == proof['contentBytes'] + proof['unpackedBytes'], 'code_storage_bytes')
    if image_receipt is not None:
        need(all(proof[key] == image_receipt.get(key) for key in
                 ('imageId', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'configSha256', 'rootFsSha256', 'platform', 'builder')) and
             proof['archiveBytes'] == image_receipt.get('bytes') and proof['archiveSha256'] == image_receipt.get('sha256'),
             'code_storage_receipt')
    return proof


BROWSER_REPORT_BYTES = 256 * 1024
JAPAN_BROWSER_REPORT_BYTES = 256 * 1024
JAPAN_BROWSER_DETAILS_BYTES = 512 * 1024
PROTOCOL_INPUT_BYTES = 1024 * 1024
BROWSER_EVIDENCE_INPUT_BYTES = 2 * 1024 * 1024


def browser_report_limit(plan, name):
    # The details envelope contains the complete Japan report as Base64. Apply
    # its larger finite bound consistently when ingesting or rereading proof.
    return JAPAN_BROWSER_DETAILS_BYTES if name == 'BROWSER_DETAILS.json' and \
        japan_observed_timing(plan) else BROWSER_REPORT_BYTES


def decode_report(value, maximum=BROWSER_REPORT_BYTES):
    need(isinstance(value, str) and len(value) <= 4 * ((maximum + 2) // 3), 'browser_evidence_size')
    try:
        raw = base64.b64decode(value, validate=True)
        decoded = json.loads(raw)
    except (ValueError, TypeError):
        raise ReleaseError('china_host_browser_evidence_encoding') from None
    need(0 < len(raw) <= maximum and isinstance(decoded, dict) and base64.b64encode(raw).decode() == value,
         'browser_evidence_encoding')
    return raw, decoded


def private_directory(directory):
    need(directory.resolve() == directory and directory.is_dir() and directory.stat().st_uid == 0 and
         not directory.stat().st_mode & 0o022, 'recovery_directory')


def diagnosis_json(filename):
    """Only bounded metadata is read here; never checksum the uploaded databases."""
    before = regular(filename, 256 * 1024)
    raw = filename.read_bytes()
    after = regular(filename, 256 * 1024)
    need((before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns, before.st_ctime_ns) ==
         (after.st_dev, after.st_ino, after.st_size, after.st_mtime_ns, after.st_ctime_ns), 'diagnosis_file_changed')
    value = json.loads(raw)
    need(isinstance(value, dict), 'diagnosis_json')
    return value, raw


def diagnosis_events(plan, since, until):
    """Docker's bounded historical event buffer may outlive a removed container.
    Return only fixed event names, times, numeric exit codes and OOM flags."""
    actions = {'create', 'start', 'die', 'oom', 'stop', 'kill', 'destroy', 'restart'}
    filters = {'type': ['container'], 'label': ['avtocena.china.nonce=' + plan['nonce'],
               'org.opencontainers.image.revision=' + plan['runtimeSha']], 'event': sorted(actions)}
    target = '/events?' + urlencode({'since': str(since), 'until': str(until), 'filters': json.dumps(filters)})
    connection = Docker()
    connection.timeout = 15
    try:
        connection.request('GET', target)
        response = connection.getresponse()
        raw = response.read(1024 * 1024 + 1)
        need(response.status == 200 and len(raw) <= 1024 * 1024, 'diagnosis_events_response')
        rows = []
        for line in raw.splitlines():
            value = json.loads(line)
            attributes = value.get('Actor', {}).get('Attributes', {})
            action, when = value.get('Action'), value.get('time')
            need(value.get('Type') == 'container' and action in actions and type(when) is int and since <= when <= until and
                 attributes.get('avtocena.china.nonce') == plan['nonce'] and
                 attributes.get('org.opencontainers.image.revision') == plan['runtimeSha'], 'diagnosis_event_scope')
            exit_code = attributes.get('exitCode')
            need(exit_code is None or (isinstance(exit_code, str) and re.fullmatch(r'-?\d{1,8}', exit_code)),
                 'diagnosis_event_exit')
            rows.append({'action': action, 'time': when, 'exitCode': int(exit_code) if exit_code is not None else None,
                         'oom': action == 'oom'})
            need(len(rows) <= 512, 'diagnosis_events_bound')
        return {'available': True, 'reason': None if rows else 'empty', 'rows': rows}
    except Exception:
        # No Docker response, daemon error, arbitrary label or raw log escapes.
        return {'available': False, 'reason': 'unavailable', 'rows': []}
    finally:
        connection.close()


def saved_startup_diagnosis(directory):
    filename = directory / 'STARTUP.json'
    if not filename.exists():
        return None
    value, _ = diagnosis_json(filename)
    keys = {'version', 'kind', 'ready', 'elapsedSeconds', 'attempts', 'health', 'candidate', 'reason'}
    need(set(value) == keys and value.get('version') == 1 and value.get('kind') == 'china-host-startup-v1' and
         type(value.get('ready')) is bool and type(value.get('elapsedSeconds')) in (int, float) and
         math.isfinite(value['elapsedSeconds']) and 0 <= value['elapsedSeconds'] <= 3600 and
         type(value.get('attempts')) is int and 0 <= value['attempts'] <= 10000 and
         value.get('health') in {'not_checked', 'ok', 'connection_refused', 'timeout', 'invalid_json', 'identity_mismatch',
                                 'http_response', 'connection_error', 'unavailable'} and
         value.get('reason') in {'ready', 'timeout', 'exited', 'oom', 'restarted', 'inspect_unavailable'} and
         value['ready'] == (value['reason'] == 'ready') and (not value['ready'] or value['health'] == 'ok'), 'diagnosis_startup')
    candidate = value['candidate']
    need(candidate is None or (isinstance(candidate, dict) and set(candidate) == {'running', 'status', 'exitCode', 'oomKilled', 'restartCount'} and
         type(candidate.get('running')) is bool and type(candidate.get('oomKilled')) is bool and
         type(candidate.get('exitCode')) is int and abs(candidate['exitCode']) <= 2147483647 and
         type(candidate.get('restartCount')) is int and 0 <= candidate['restartCount'] <= 10000 and
         candidate.get('status') in {'created', 'restarting', 'running', 'removing', 'paused', 'exited', 'dead'}), 'diagnosis_startup')
    return value


def saved_speed_sample(row, paths):
    need(isinstance(row, dict), 'diagnosis_speed_sample')
    phases = {'warm', 'after_ttl', 'after_directory_ttl'}
    def numbers(names):
        need(all(type(row.get(name)) in (int, float) and math.isfinite(row[name]) and 0 <= row[name] <= 86400
                 for name in names), 'diagnosis_speed_number')
        return {name: row[name] for name in names}
    def booleans(names):
        need(all(type(row.get(name)) is bool for name in names), 'diagnosis_speed_boolean')
        return {name: row[name] for name in names}
    if row.get('performanceGate') == 'summary':
        need(row.get('marketScope') == 'china' and
             all(isinstance(row.get(name), list) and len(row[name]) <= 64 and all(path in paths for path in row[name])
                 for name in ('routes', 'acceptedBaselineRoutes')) and
             all(type(row.get(name)) is int and 0 <= row[name] <= 10000 for name in ('samples', 'slowSamples')),
             'diagnosis_speed_summary')
        return {'performanceGate': 'summary', 'marketScope': 'china', 'routes': list(row['routes']),
                'acceptedBaselineRoutes': list(row['acceptedBaselineRoutes']), 'samples': row['samples'], 'slowSamples': row['slowSamples'],
                **booleans(('functionalPassed', 'performanceAccepted', 'latencyBlocking', 'acceptedBaselineEnforced'))}
    need(isinstance(row.get('path'), str) and row['path'] in paths, 'diagnosis_speed_route')
    route = {'path': row['path']}
    if row.get('performanceRequest') in {'started', 'complete', 'failed'}:
        result = {**route, 'performanceRequest': row['performanceRequest']}
        if row['performanceRequest'] != 'started':
            result.update(numbers(('seconds',)))
        if row['performanceRequest'] == 'complete':
            result.update(booleans(('functionalPassed',)))
        if row['performanceRequest'] == 'failed':
            errors = {'AssertionError', 'HTTPError', 'URLError', 'TimeoutError', 'JSONDecodeError', 'RemoteDisconnected',
                      'IncompleteRead', 'ConnectionResetError', 'ConnectionRefusedError', 'ValueError', 'KeyError', 'TypeError',
                      'OSError', 'SSLError', 'UnicodeDecodeError'}
            result['errorType'] = row.get('errorType') if row.get('errorType') in errors else 'other'
        return result
    if row.get('speedBaseline') in phases:
        result = {**route, 'speedBaseline': row['speedBaseline'],
                  **numbers(('referenceSeconds', 'measurementNoiseSeconds', 'ceilingSeconds', 'seconds')),
                  **booleans(('blocking', 'passed'))}
        if 'recheckSeconds' in row or 'recheckMedianSeconds' in row:
            values = row.get('recheckSeconds')
            need(isinstance(values, list) and len(values) == 3 and
                 all(type(value) in (int, float) and math.isfinite(value) and 0 <= value <= 86400 for value in values),
                 'diagnosis_speed_recheck')
            result.update(recheckSeconds=list(values), **numbers(('recheckMedianSeconds',)))
        return result
    if row.get('performanceGate') in phases:
        return {**route, 'performanceGate': row['performanceGate'], **numbers(('seconds', 'ceiling')),
                **booleans(('passed', 'functionalPassed', 'latencyBlocking'))}
    raise ReleaseError('china_host_diagnosis_speed_sample')


def saved_speed_diagnosis(directory, plan):
    filename = directory / 'server-speed-result.json'
    if not filename.exists():
        return {'present': False, 'sha256': None, 'exitCode': None, 'samples': [], 'rejectedSamples': 0}
    # Authenticate the exact uploaded gate and frozen reference before exposing
    # only their known public route/sample fields. Neither file is executed.
    for name in ('regcloud-performance-gate.py', 'accepted-speed-baseline.json'):
        expected = next(row for row in plan['files'] if row['name'] == name)
        regular(directory / name, 256 * 1024)
        raw = (directory / name).read_bytes()
        need(len(raw) == expected['bytes'] and sha(raw) == expected['sha256'], 'diagnosis_speed_source')
    baseline, _ = diagnosis_json(directory / 'accepted-speed-baseline.json')
    paths = {row['path'] for row in baseline['samples']}
    paths.add('/cars?market=china')
    value, raw = diagnosis_json(filename)
    need(set(value) == {'exitCode', 'samples'} and type(value.get('exitCode')) is int and -255 <= value['exitCode'] <= 255 and
         isinstance(value.get('samples'), list) and len(value['samples']) <= 512, 'diagnosis_speed_report')
    samples = []
    rejected = 0
    for row in value['samples']:
        try:
            samples.append(saved_speed_sample(row, paths))
        except (ReleaseError, TypeError, ValueError):
            rejected += 1
    return {'present': True, 'sha256': sha(raw), 'exitCode': value['exitCode'], 'samples': samples, 'rejectedSamples': rejected}


def diagnose_startup(params):
    """Inspect exactly one failed first-release upload. No init, start, stop,
    file write, application request, state mutation or image load is reachable."""
    keys = {'runtimeSha', 'pricingRuntimeSha', 'generationId', 'generationManifestSha256',
            'controllerSha', 'imageId', 'since', 'until'}
    need(isinstance(params, dict) and set(params) == keys, 'diagnosis_selector')
    for name in ('runtimeSha', 'pricingRuntimeSha', 'controllerSha'):
        need(isinstance(params[name], str) and re.fullmatch(r'[a-f0-9]{40}', params[name]), 'diagnosis_selector')
    need(re.fullmatch(r'gen_china_[1-9]\d*_[1-9]\d*', params.get('generationId', '')) and
         re.fullmatch(r'[a-f0-9]{64}', params.get('generationManifestSha256', '')) and
         re.fullmatch(r'sha256:[a-f0-9]{64}', params.get('imageId', '')), 'diagnosis_selector')
    times = []
    for name in ('since', 'until'):
        need(isinstance(params[name], str) and re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ', params[name]),
             'diagnosis_window')
        times.append(int(datetime.datetime.fromisoformat(params[name].replace('Z', '+00:00')).timestamp()))
    since, until = times
    need(0 < until - since <= 300 and until <= int(time.time()), 'diagnosis_window')
    parent = BASE / params['runtimeSha'] / 'china-next'
    for directory in (BASE, parent.parent, parent):
        private_directory(directory)
    children = list(parent.iterdir())
    need(len(children) <= 200, 'diagnosis_directory_bound')
    matches = []
    for directory in children:
        if not re.fullmatch(r'[a-f0-9]{32}', directory.name):
            continue
        private_directory(directory)
        plan_file = directory / 'PLAN.json'
        if not plan_file.exists():
            continue
        plan, raw = diagnosis_json(plan_file)
        if all(plan.get(key) == params[key] for key in keys - {'since', 'until'}):
            validate_plan(plan)
            need(not generation_update(plan) and plan['nonce'] == directory.name, 'diagnosis_plan')
            matches.append((directory, plan, raw))
    need(len(matches) == 1, 'diagnosis_unique_plan')
    directory, plan, plan_raw = matches[0]
    need(not (directory / 'ACCEPTED.json').exists() and not (directory / 'ACCEPTED.pending').exists(), 'diagnosis_accepted')
    rollback, rollback_raw = diagnosis_json(directory / 'ROLLED_BACK.json')
    bindings = {'nonce': 'nonce', 'release': 'runtimeSha', 'pricingRuntimeSha': 'pricingRuntimeSha',
                'generationId': 'generationId', 'generationManifestSha256': 'generationManifestSha256',
                'imageId': 'imageId', 'privateGenerationReceiptSha256': 'privateGenerationReceiptSha256',
                'sourceDescriptorSha256': 'sourceDescriptorSha256'}
    need(rollback.get('version') == 1 and rollback.get('kind') == 'china-host-rollback-v1' and
         all(rollback.get(left) == plan[right] for left, right in bindings.items()) and
         rollback.get('retainedRuntimeSha') == RETAINED and rollback.get('retainedRunning') is True and
         rollback.get('candidateRemoved') is True and rollback.get('ingressRestored') is True and
         re.fullmatch(r'[a-f0-9]{64}', rollback.get('retainedContainerId', '')) and
         re.fullmatch(r'sha256:[a-f0-9]{64}', rollback.get('retainedImageId', '')), 'diagnosis_rollback')
    generation_directory = directory / 'generation'
    private_directory(generation_directory)
    generation, generation_raw = diagnosis_json(generation_directory / 'GENERATION.json')
    need(sha(generation_raw) == plan['generationManifestSha256'] and generation.get('generationId') == plan['generationId'] and
         generation.get('runtimeSha') == plan['pricingRuntimeSha'] and generation.get('prepared') is True, 'diagnosis_generation')
    generation_names = {'GENERATION.json', 'details.sqlite', 'query.sqlite', 'FILTER_SEMANTICS.json',
                        'FX_RECEIPT.json', 'RECONCILIATION.json', 'DISPOSITIONS.ndjson'}
    files = []
    for descriptor in plan['files']:
        filename = (generation_directory if descriptor['name'] in generation_names else directory) / descriptor['name']
        try:
            info = regular(filename)
        except FileNotFoundError:
            files.append({'name': descriptor['name'], 'present': False, 'bytes': None, 'expectedBytes': descriptor['bytes'],
                          'sizeMatches': False, 'private': False})
            continue
        files.append({'name': descriptor['name'], 'present': True, 'bytes': info.st_size, 'expectedBytes': descriptor['bytes'],
                      'sizeMatches': info.st_size == descriptor['bytes'], 'private': stat.S_IMODE(info.st_mode) == 0o400})
    regular(CONFIG, 1024 * 1024)
    ingress = CONFIG.read_bytes()
    retained = docker('GET', '/containers/' + rollback['retainedContainerId'] + '/json')
    identity = protected_identity(retained)
    env = env_map(retained)
    need(retained.get('Image') == rollback['retainedImageId'] and retained['State']['Running'] is True and
         env.get('AVTOCENA_RELEASE_SHA') == RETAINED and env.get('AVTOCENA_CALCULATION_VERSION') == CALCULATION and
         any(str(binding.get('HostPort', '')) == str(backend(ingress)) for bindings in
             (retained.get('HostConfig', {}).get('PortBindings') or {}).values() for binding in bindings),
         'diagnosis_retained')
    try:
        image = docker('GET', '/images/' + plan['imageId'] + '/json')
        image_result = {'present': True, 'identityMatches': image.get('Id') == plan['imageId'] and image.get('Os') == 'linux' and
                        image.get('Architecture') == 'amd64' and
                        image.get('Config', {}).get('Labels', {}).get('org.opencontainers.image.revision') == plan['runtimeSha']}
    except ReleaseError as error:
        if str(error) != 'china_host_docker_http_404':
            raise
        image_result = {'present': False, 'identityMatches': False}
    filter_query = urlencode({'filters': json.dumps({'label': ['avtocena.china.nonce=' + plan['nonce']]})})
    containers = docker('GET', '/containers/json?all=1&' + filter_query)
    need(isinstance(containers, list) and len(containers) <= 1, 'diagnosis_candidates')
    candidate = {'present': False, 'running': None, 'status': None, 'exitCode': None, 'oomKilled': None}
    if containers:
        row = docker('GET', '/containers/' + containers[0]['Id'] + '/json')
        labels = row.get('Config', {}).get('Labels', {})
        state = row.get('State', {})
        need(row.get('Image') == plan['imageId'] and labels.get('avtocena.china.nonce') == plan['nonce'] and
             labels.get('org.opencontainers.image.revision') == plan['runtimeSha'] and
             labels.get('avtocena.role') == 'independent-china' and type(state.get('Running')) is bool and
             type(state.get('ExitCode')) is int and type(state.get('OOMKilled')) is bool and
             state.get('Status') in {'created', 'restarting', 'running', 'removing', 'paused', 'exited', 'dead'}, 'diagnosis_candidate')
        candidate = {'present': True, 'running': state['Running'], 'status': state['Status'],
                     'exitCode': state['ExitCode'], 'oomKilled': state['OOMKilled']}
    events = diagnosis_events(plan, since, until)
    startup = saved_startup_diagnosis(directory)
    server_speed = saved_speed_diagnosis(directory, plan)
    need(CONFIG.read_bytes() == ingress and
         protected_identity(docker('GET', '/containers/' + retained['Id'] + '/json')) == identity,
         'diagnosis_retained_changed')
    need(diagnosis_json(directory / 'PLAN.json')[1] == plan_raw and
         diagnosis_json(directory / 'ROLLED_BACK.json')[1] == rollback_raw and not (directory / 'ACCEPTED.json').exists(),
         'diagnosis_changed')
    disk = os.statvfs(BASE)
    free_bytes = disk.f_bavail * disk.f_frsize
    need(type(free_bytes) is int and 0 <= free_bytes <= 9007199254740991, 'diagnosis_disk_capacity')
    return {'version': 1, 'kind': 'china-host-startup-diagnosis-v1', 'readOnly': True, 'selector': dict(params),
            'nonce': plan['nonce'], 'planSha256': sha(plan_raw), 'rollbackSha256': sha(rollback_raw), 'outcome': 'rolled_back',
            'files': files, 'generationVerified': True, 'image': image_result, 'diskFreeBytes': free_bytes,
            'startup': startup, 'serverSpeed': server_speed,
            'retained': {'identityConfirmed': True, 'running': True}, 'candidate': candidate, 'events': events}


def check_mounted_reference(container, reference, nonce, *, require_running=True):
    env = env_map(container)
    running = container.get('State', {}).get('Running')
    need(container.get('Image') == reference['imageId'] and type(running) is bool and (running or not require_running) and
         env.get('AVTOCENA_RELEASE_SHA') == reference['runtimeSha'] and
         env.get('AVTOCENA_CALCULATION_VERSION') == CALCULATION and
         env.get('CATALOG_CHINA_LOCAL_RUNTIME_SHA') == reference['pricingRuntimeSha'] and
         env.get('CATALOG_CHINA_LOCAL_MANIFEST_SHA256') == reference['generationManifestSha256'] and
         env.get('CATALOG_CHINA_LOCAL_GENERATION_DIR') == GENERATION_MOUNT and
         container['Config'].get('Labels', {}).get('avtocena.china.nonce') == nonce, 'mounted_reference')
    mounts = [row for row in container.get('Mounts', []) if row.get('Destination') == GENERATION_MOUNT]
    directory = BASE / reference['runtimeSha'] / 'china-next' / nonce / 'generation'
    need(len(mounts) == 1 and mounts[0].get('Type') == 'bind' and mounts[0].get('RW') is False and
         mounts[0].get('Source') == str(directory), 'mounted_generation')
    return generation_reference(reference, nonce)


def generation_reference(reference, nonce):
    directory = BASE / reference['runtimeSha'] / 'china-next' / nonce / 'generation'
    for parent in (BASE, directory.parent.parent.parent, directory.parent.parent, directory.parent):
        private_directory(parent)
    private_directory(directory)
    filename = directory / 'GENERATION.json'
    regular(filename, 256 * 1024)
    raw = filename.read_bytes()
    need(sha(raw) == reference['generationManifestSha256'], 'mounted_generation_hash')
    generation = json.loads(raw)
    need(generation.get('generationId') == reference['generationId'] and
         generation.get('runtimeSha') == reference['pricingRuntimeSha'] and generation.get('prepared') is True and
         generation.get('source', {}).get('cursor') == reference['sourceCursor'] and
         generation.get('source', {}).get('sourceObservedAt') == reference['sourceObservedAt'], 'mounted_generation_identity')
    return generation


def verify_live_reference(reference, nonce):
    """A historical receipt is not evidence that its cut is still serving."""
    regular(CONFIG, 1024 * 1024)
    ingress = CONFIG.read_bytes()
    port = backend(ingress)
    rows = [docker('GET', '/containers/' + item['Id'] + '/json') for item in docker('GET', '/containers/json?all=1')]
    serving = [row for row in rows if any(str(binding.get('HostPort', '')) == str(port)
               for bindings in (row.get('HostConfig', {}).get('PortBindings') or {}).values() for binding in bindings)]
    need(len(serving) == 1, 'serving_container')
    current = serving[0]
    identity = protected_identity(current)
    check_mounted_reference(current, reference, nonce)
    health(port, reference['runtimeSha'])
    need(CONFIG.read_bytes() == ingress and
         protected_identity(docker('GET', '/containers/' + current['Id'] + '/json')) == identity, 'recovery_serving_changed')
    return current


def read_outcome(params, *, verify_current=True):
    """Read only the durable result of one authenticated nonce. No inference
    from elapsed time, a missing receipt, or the current ingress is acceptance."""
    release, nonce = params.get('runtimeSha', ''), params.get('nonce', '')
    need(re.fullmatch(r'[a-f0-9]{40}', release) and re.fullmatch(r'[a-f0-9]{32}', nonce), 'recovery_identity')
    directory = BASE / release / 'china-next' / nonce
    for parent in (BASE, directory.parent.parent, directory.parent, directory):
        private_directory(parent)
    regular(directory / 'PLAN.json', 256 * 1024)
    plan = json.loads((directory / 'PLAN.json').read_bytes())
    validate_plan(plan)
    need(plan['runtimeSha'] == release and plan['nonce'] == nonce, 'recovery_plan')
    accepted, rollback = directory / 'ACCEPTED.json', directory / 'ROLLED_BACK.json'
    need(not (accepted.exists() and rollback.exists()), 'recovery_conflict')
    if accepted.exists():
        regular(accepted, 256 * 1024)
        raw = accepted.read_bytes()
        receipt = json.loads(raw)
        need(receipt.get('release') == release and receipt.get('nonce') == nonce and
             receipt.get('generationManifestSha256') == plan['generationManifestSha256'], 'recovery_receipt')
        reports = []
        for name, field in [('BROWSER_SPEED.json', 'speedReportSha256'), ('BROWSER_DETAILS.json', 'detailsReportSha256')]:
            regular(directory / name, browser_report_limit(plan, name))
            report = (directory / name).read_bytes()
            need(sha(report) == receipt['browser'].get(field), 'recovery_browser')
            reports.append(report)
        need(sha(b''.join(reports)) == receipt['browser'].get('reportSha256'), 'recovery_browser')
        if code_update(plan):
            previous, _, _ = accepted_predecessor(plan)
            need(receipt.get('transition') == 'code-update' and
                 receipt.get('previousAcceptedETag') == plan['previousAcceptedETag'] and
                 receipt.get('previousAcceptedStateSha256') == plan['previousAcceptedStateSha256'] and
                 receipt.get('retainedRuntimeSha') == previous['runtimeSha'] and
                 receipt.get('retainedImageId') == previous['imageId'], 'recovery_code_receipt')
        if accepted_update(plan) and verify_current:
            need(receipt.get('generationId') == plan['generationId'] and receipt.get('pricingRuntimeSha') == plan['pricingRuntimeSha'] and
                 receipt.get('imageId') == plan['imageId'], 'recovery_receipt')
            verify_live_reference({'runtimeSha': release, 'pricingRuntimeSha': plan['pricingRuntimeSha'],
                'imageId': plan['imageId'], 'generationId': plan['generationId'],
                'generationManifestSha256': plan['generationManifestSha256'],
                'sourceCursor': receipt['sourceCursor'], 'sourceObservedAt': receipt['sourceObservedAt']}, nonce)
        return {'status': 'accepted', 'hostReceiptBase64': base64.b64encode(raw).decode(), 'hostReceiptSha256': sha(raw),
                'browserSpeedBase64': base64.b64encode(reports[0]).decode(),
                'browserDetailsBase64': base64.b64encode(reports[1]).decode()}
    if rollback.exists():
        regular(rollback, 256 * 1024)
        raw = rollback.read_bytes()
        receipt = json.loads(raw)
        need(receipt.get('release') == release and receipt.get('nonce') == nonce and
             receipt.get('generationManifestSha256') == plan['generationManifestSha256'], 'recovery_receipt')
        if accepted_update(plan) and verify_current:
            previous, previous_receipt, _ = accepted_predecessor(plan)
            need(receipt.get('retainedRuntimeSha') == previous['runtimeSha'] and
                 receipt.get('retainedImageId') == previous['imageId'] and
                 receipt.get('previousAcceptedETag') == plan['previousAcceptedETag'] and
                 receipt.get('previousAcceptedStateSha256') == plan['previousAcceptedStateSha256'], 'recovery_rollback')
            verify_live_reference(previous, previous_receipt['nonce'])
        return {'status': 'rolled_back', 'hostRollbackBase64': base64.b64encode(raw).decode(), 'hostRollbackSha256': sha(raw)}
    return {'status': 'pending'}


def checked_observation(observation, *, allow_absent=False):
    need(isinstance(observation, dict) and type(observation.get('found')) is bool, 'retire_observation')
    if not observation['found']:
        need(allow_absent and all(observation.get(key) is None for key in ('value', 'etag', 'sha256')), 'retire_observation')
        return None
    need(isinstance(observation.get('etag'), str) and re.fullmatch(r'"[^"\x00-\x20\x7f]{1,250}"', observation['etag']) and
         isinstance(observation.get('sha256'), str) and re.fullmatch(r'[a-f0-9]{64}', observation['sha256']) and
         isinstance(observation.get('value'), dict) and canonical_sha(observation['value']) == observation['sha256'], 'retire_observation')
    return observation['value']


def checked_accepted_observation(observation):
    state = checked_observation(observation)
    need(state.get('version') == 1 and state.get('kind') == 'china-accepted-state-v1' and state.get('market') == 'china' and
         type(state.get('revision')) is int and state['revision'] > 0 and state.get('pending') is None, 'retire_state')
    receipt, _ = accepted_reference_receipt(state.get('current'))
    commit = state.get('commit')
    need(isinstance(commit, dict) and commit.get('nonce') == receipt['nonce'] and
         commit.get('acceptedAt') == receipt.get('acceptedAt') and
         isinstance(commit.get('intentSha256'), str) and re.fullmatch(r'[a-f0-9]{64}', commit['intentSha256']), 'retire_commit')
    if receipt.get('transition') == 'code-update':
        need(isinstance(state.get('rollback'), dict) and
             state['rollback'].get('generationId') == state['current']['generationId'], 'retire_protected')
    if state.get('rollback') is not None:
        rollback_receipt, _ = accepted_reference_receipt(state['rollback'])
        if state['rollback']['generationId'] == state['current']['generationId']:
            current, rollback = state['current'], state['rollback']
            need(same_generation_data(current, rollback) and current['runtimeSha'] != rollback['runtimeSha'] and
                 current['imageId'] != rollback['imageId'] and receipt['nonce'] != rollback_receipt['nonce'] and
                 receipt.get('transition') == 'code-update' and
                 receipt.get('previousAcceptedETag') == commit.get('previousETag') and
                 receipt.get('previousAcceptedStateSha256') == commit.get('previousStateSha256') and
                 receipt.get('retainedRuntimeSha') == rollback['runtimeSha'] and
                 receipt.get('retainedImageId') == rollback['imageId'], 'retire_protected')
    return state


def checked_publication_view(view, *, committed=False):
    need(isinstance(view, dict), 'retire_view')
    state = checked_accepted_observation(view.get('accepted'))
    intent = checked_observation(view.get('intent'), allow_absent=not committed)
    if intent is None:
        return state, None
    need(intent.get('version') == 1 and intent.get('kind') == 'china-publication-intent-v1' and intent.get('market') == 'china' and
         type(intent.get('revision')) is int and intent['revision'] > 0 and
         re.fullmatch(r'[a-f0-9]{32}', intent.get('nonce', '')) and
         intent.get('status') in (('committed',) if committed else ('committed', 'aborted')), 'retire_intent')
    resolution = intent.get('resolution')
    need(isinstance(resolution, dict) and resolution.get('acceptedETag') == view['accepted']['etag'] and
         resolution.get('acceptedSha256') == view['accepted']['sha256'], 'retire_intent_resolution')
    if intent['status'] == 'committed':
        commit = state['commit']
        original = {**intent, 'status': 'pending', 'resolution': None}
        candidate = {key: value for key, value in state['current'].items() if key != 'proof'}
        prior = intent.get('previous')
        prior_value = checked_observation(prior, allow_absent=True)
        need(resolution.get('kind') == 'accepted' and
             resolution.get('hostReceiptSha256') == state['current']['proof']['hostReceiptSha256'] and
             commit['nonce'] == intent['nonce'] and commit['intentSha256'] == canonical_sha(original) and
             commit.get('previousETag') == prior['etag'] and commit.get('previousStateSha256') == prior['sha256'] and
             candidate == intent.get('candidate') and state.get('rollback') == (prior_value.get('current') if prior_value else None),
             'retire_intent_binding')
        if prior_value and candidate['generationId'] == prior_value['current']['generationId']:
            need(intent.get('transition') == 'code-update', 'retire_code_intent')
        else:
            need(intent.get('transition') is None, 'retire_code_intent')
    else:
        need(resolution.get('kind') in ('never_reserved', 'rolled_back') and
             resolution.get('hostReceiptSha256') is None, 'retire_intent_resolution')
    return state, intent


def reference_plan(reference, receipt):
    directory = BASE / reference['runtimeSha'] / 'china-next' / receipt['nonce']
    for parent in (BASE, directory.parent.parent, directory.parent, directory):
        private_directory(parent)
    regular(directory / 'PLAN.json', 256 * 1024)
    plan = json.loads((directory / 'PLAN.json').read_bytes())
    validate_plan(plan)
    bindings = {'runtimeSha': 'runtimeSha', 'pricingRuntimeSha': 'pricingRuntimeSha', 'imageId': 'imageId',
                'generationId': 'generationId', 'generationManifestSha256': 'generationManifestSha256',
                'receiptSha256': 'privateGenerationReceiptSha256', 'sourceDescriptorSha256': 'sourceDescriptorSha256'}
    need(plan.get('nonce') == receipt['nonce'] and all(reference[left] == plan.get(right) for left, right in bindings.items()),
         'retire_plan_binding')
    return directory, plan


def verified_history(reference, previous=None):
    receipt, raw = accepted_reference_receipt(reference)
    outcome = read_outcome({'runtimeSha': reference['runtimeSha'], 'nonce': receipt['nonce']}, verify_current=False)
    need(outcome.get('status') == 'accepted' and outcome.get('hostReceiptBase64') == base64.b64encode(raw).decode() and
         outcome.get('hostReceiptSha256') == sha(raw), 'retire_history')
    _, plan = reference_plan(reference, receipt)
    if previous is not None:
        need(accepted_update(plan) and plan.get('previousAcceptedState') == previous['value'] and
             plan.get('previousAcceptedETag') == previous['etag'] and
             plan.get('previousAcceptedStateSha256') == previous['sha256'], 'retire_original_plan')
    return receipt


def same_generation_data(left, right):
    keys = ('market', 'generationId', 'owner', 'receiptSha256', 'sourceDescriptorSha256',
            'generationManifestSha256', 'sourceCursor', 'sourceObservedAt', 'pricingRuntimeSha')
    return all(key in left and key in right and left[key] == right[key] for key in keys)


def deployment_identity(reference):
    receipt, _ = accepted_reference_receipt(reference)
    return reference['runtimeSha'], receipt['nonce']


def code_preflight(params):
    """Read bounded accepted metadata for a code-only release. No generation
    restore, supplier request, directory creation or host write is performed."""
    need(isinstance(params, dict) and (set(params) == {'previousAccepted'}
         or set(params) == {'previousAccepted','koreaLocal'} and params['koreaLocal'] is True
         or set(params) == {'previousAccepted','uaeLocal'} and params['uaeLocal'] is True
         or set(params) == {'previousAccepted','greenLocal'} and params['greenLocal'] is True
         or set(params) == {'previousAccepted','georgiaLocal'} and params['georgiaLocal'] is True), 'code_preflight_parameters')
    state = checked_accepted_observation(params['previousAccepted'])
    reference = state['current']
    lock = os.open('/run/lock/avtocena-runtime-change.lock', os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
    try:
        info = os.fstat(lock)
        need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1, 'runtime_lock')
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        receipt = verified_history(reference)
        retained = verify_live_reference(reference, receipt['nonce'])
        identity = protected_identity(retained)
        georgia_knowledge=verify_georgia_bundled_knowledge(retained) if params.get('georgiaLocal') is True else None
        georgia_target=read_georgia_local_target() if params.get('georgiaLocal') is True else None
        if georgia_target is not None:checked_georgia_knowledge_binding(georgia_target,georgia_knowledge)
        green_knowledge=verify_green_bundled_knowledge(retained) if params.get('greenLocal') is True else None
        green_target=read_green_local_target() if params.get('greenLocal') is True else None
        if green_target is not None:checked_green_knowledge_binding(green_target,green_knowledge)
        regular(CONFIG, 1024 * 1024)
        ingress = CONFIG.read_bytes()
        directory, plan = reference_plan(reference, receipt)
        plan_sha = file_sha(directory / 'PLAN.json')
        raw_manifest = (directory / 'generation' / 'GENERATION.json').read_bytes()
        need(sha(raw_manifest) == reference['generationManifestSha256'], 'code_manifest_changed')
        regular(directory / 'acceptance.json', 256 * 1024)
        raw_oracle = (directory / 'acceptance.json').read_bytes()
        descriptor = next(row for row in plan['files'] if row['name'] == 'acceptance.json')
        need(len(raw_oracle) == descriptor['bytes'] and sha(raw_oracle) == descriptor['sha256'], 'code_oracle_changed')
        checked_code_oracle(json.loads(raw_oracle), reference)
        need(file_sha(directory / 'PLAN.json') == plan_sha and CONFIG.read_bytes() == ingress and
             protected_identity(docker('GET', '/containers/' + retained['Id'] + '/json')) == identity,
             'code_preflight_changed')
        disk = os.statvfs(BASE)
        generation_files = [row for row in plan['files'] if row['name'] in GENERATION_FILES]
        return {'version': 1, 'kind': 'china-code-preflight-v1', 'runtimeSha': reference['runtimeSha'],
                'generationId': reference['generationId'], 'previousPlanSha256': plan_sha,
                'previousOracleSha256': sha(raw_oracle),
                'generationFiles': generation_files,
                'generationBytes': sum(row['bytes'] for row in generation_files),
                'availableDiskBytes': disk.f_bavail * disk.f_frsize,
                'generationManifestBase64': base64.b64encode(raw_manifest).decode(),
                'acceptanceBase64': base64.b64encode(raw_oracle).decode(),
                'supplierRequests': 0, 'generationWrites': 0,
                **({'koreaTarget': read_korea_local_target()} if params.get('koreaLocal') is True else {}),
                **({'uaeTarget': read_uae_local_target(), 'preservedKoreaTarget':read_korea_local_target()}
                   if params.get('uaeLocal') is True else {}),
                **({'georgiaTarget':georgia_target,'preservedKoreaTarget':read_korea_local_target(),
                    'preservedUaeTarget':read_uae_local_target(),'preservedGreenTarget':read_green_local_target(),'georgiaBundledKnowledge':georgia_knowledge}
                   if params.get('georgiaLocal') is True else {}),
                **({'greenTarget':green_target,'preservedKoreaTarget':read_korea_local_target(),
                    'preservedUaeTarget':read_uae_local_target(),'greenBundledKnowledge':green_knowledge}
                   if params.get('greenLocal') is True else {})}
    finally:
        os.close(lock)


def checked_code_oracle(oracle, reference):
    need(isinstance(oracle, dict) and oracle.get('version') == 1 and
         oracle.get('kind') == 'local-native-reader-http-expectations-v1' and
         oracle.get('runtimeSha') == reference['runtimeSha'] and
         oracle.get('pricingRuntimeSha') == reference['pricingRuntimeSha'] and
         oracle.get('expectedGeneration') == reference['generationId'] and
         oracle.get('generationManifestSha256') == reference['generationManifestSha256'] and
         isinstance(oracle.get('cases'), list) and len(oracle['cases']) >= 8, 'code_oracle_identity')


def collect_local_generation_files(reference, receipt, assert_current):
    directory, plan = reference_plan(reference, receipt)
    generation_reference(reference, receipt['nonce'])
    descriptors = [row for row in plan['files'] if row['name'] in HOST_BULK_FILES]
    plan_sha = file_sha(directory / 'PLAN.json')
    def fence():
        assert_current()
        for parent in (BASE, directory.parent.parent, directory.parent, directory, directory / 'generation'):
            private_directory(parent)
        regular(directory / 'PLAN.json', 256 * 1024)
        need(file_sha(directory / 'PLAN.json') == plan_sha, 'retire_plan_changed')
        rows = [docker('GET', '/containers/' + item['Id'] + '/json') for item in docker('GET', '/containers/json?all=1')]
        for row in rows:
            for mount in row.get('Mounts', []):
                source = mount.get('Source')
                if not source:
                    continue
                need(isinstance(source, str) and Path(source).is_absolute(), 'retire_mount_path')
                mounted = Path(source).resolve()
                need(mounted != directory and mounted not in directory.parents and directory not in mounted.parents,
                     'retire_files_mounted')
    deleted = freed = 0
    for descriptor in descriptors:
        fence()
        filename = (directory if descriptor['name'] == 'image.tar' else directory / 'generation') / descriptor['name']
        try:
            filename.lstat()
        except FileNotFoundError:
            continue
        before = regular(filename)
        need(before.st_size == descriptor['bytes'] and file_sha(filename) == descriptor['sha256'], 'retire_file_hash')
        fence()
        after = regular(filename)
        need(all(getattr(before, name) == getattr(after, name) for name in
                 ('st_dev', 'st_ino', 'st_size', 'st_mtime_ns', 'st_ctime_ns')), 'retire_file_changed')
        filename.unlink()
        parent_fd = os.open(filename.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(parent_fd)
        finally:
            os.close(parent_fd)
        need(not filename.exists(), 'retire_file_still_present')
        deleted += 1
        freed += descriptor['bytes']
    fence()
    # Also make a previous interrupted unlink durable when this attempt found
    # the file already absent (including image.tar in the nonce directory).
    for parent in (directory, directory / 'generation'):
        parent_fd = os.open(parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(parent_fd)
        finally:
            os.close(parent_fd)
    return {'filesDeleted': deleted, 'freedBytes': freed}


def retire_reference(obsolete, protected_references, protected_ids, assert_current):
    """One immutable task target. Its pinned bulk files are removed only after
    its process and every mount reference are gone; proofs and images remain."""
    assert_current()
    result = {'retiredContainers': 0, 'directoriesDeleted': 0, 'imagesDeleted': 0, 'filesDeleted': 0, 'freedBytes': 0}
    if obsolete is None:
        return {**result, 'reason': 'no_previous_rollback'}
    protected = {deployment_identity(reference) for reference in protected_references if reference}
    need(obsolete.get('market') == 'china' and obsolete.get('runtimeSha') != RETAINED and
         deployment_identity(obsolete) not in protected, 'retire_protected')
    old_receipt = verified_history(obsolete)
    rows = [docker('GET', '/containers/' + item['Id'] + '/json') for item in docker('GET', '/containers/json?all=1')]
    targets = [row for row in rows if row['Config'].get('Labels', {}).get('avtocena.china.nonce') == old_receipt['nonce']]
    if not targets:
        return {**result, **collect_local_generation_files(obsolete, old_receipt, assert_current), 'reason': 'already_absent'}
    need(len(targets) == 1, 'retire_ambiguous')
    target = targets[0]
    need(target['Id'] not in protected_ids and target['Config'].get('Labels', {}).get('avtocena.application') == 'web' and
         target['Config'].get('Labels', {}).get('avtocena.role') == 'independent-china', 'retire_foreign')
    check_mounted_reference(target, obsolete, old_receipt['nonce'], require_running=False)
    identity = protected_identity(target)
    assert_current()
    need(protected_identity(docker('GET', '/containers/' + target['Id'] + '/json')) == identity, 'retire_target_changed')
    if target['State']['Running']:
        docker('POST', '/containers/' + target['Id'] + '/stop?t=10')
    stopped = docker('GET', '/containers/' + target['Id'] + '/json')
    check_mounted_reference(stopped, obsolete, old_receipt['nonce'], require_running=False)
    # Stop changes process state; Docker may also return the same mount map in
    # another order. Preserve every mount and attribute in the identity fence.
    need(not stopped['State']['Running'] and
         all(stopped[key] == target[key] for key in ('Id', 'Image', 'Config', 'HostConfig')) and
         canonical_mounts(stopped['Mounts']) == canonical_mounts(target['Mounts']),
         'retire_target_changed')
    assert_current()
    docker('DELETE', '/containers/' + target['Id'] + '?v=false&force=false')
    assert_current()
    return {**result, **collect_local_generation_files(obsolete, old_receipt, assert_current),
            'retiredContainers': 1, 'generationId': obsolete['generationId']}


def retire_recovery(params):
    """Authenticated retry of one queued post-commit cleanup. The caller holds
    the China lease and sends fresh pinned accepted/intent observations. This
    function takes the host lock but never initializes a candidate or a nonce
    directory. All eligibility comes from the original committed witness."""
    previous_observation = params.get('previousAccepted')
    previous = checked_accepted_observation(previous_observation)
    original_view = params.get('acceptedPublication')
    original, original_intent = checked_publication_view(original_view, committed=True)
    need(original_intent['previous'] == previous_observation and
         original['revision'] == previous['revision'] + 2 and original.get('rollback') == previous['current'], 'retire_successor')
    fresh, _ = checked_publication_view(params.get('currentState'))
    need(fresh['revision'] >= original['revision'], 'retire_state_older')
    obsolete = previous.get('rollback')
    protected = [fresh['current'], fresh.get('rollback')]
    need(obsolete is None or all(reference is None or deployment_identity(reference) != deployment_identity(obsolete) for reference in protected),
         'retire_protected')
    lock = os.open('/run/lock/avtocena-runtime-change.lock', os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
    try:
        metadata = os.fstat(lock)
        need(stat.S_ISREG(metadata.st_mode) and metadata.st_uid == 0 and metadata.st_nlink == 1, 'runtime_lock')
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        verified_history(previous['current'])
        verified_history(original['current'], previous_observation)
        current_receipt = verified_history(fresh['current'])
        current = verify_live_reference(fresh['current'], current_receipt['nonce'])
        ingress = CONFIG.read_bytes()
        guarded = [(current, fresh['current'], current_receipt['nonce'])]
        if fresh.get('rollback') is not None:
            rollback_receipt = verified_history(fresh['rollback'])
            rows = [docker('GET', '/containers/' + item['Id'] + '/json') for item in docker('GET', '/containers/json?all=1')]
            rollback = [row for row in rows if row['Config'].get('Labels', {}).get('avtocena.china.nonce') == rollback_receipt['nonce']]
            need(len(rollback) == 1 and rollback[0]['Id'] != current['Id'], 'retire_rollback')
            check_mounted_reference(rollback[0], fresh['rollback'], rollback_receipt['nonce'])
            guarded.append((rollback[0], fresh['rollback'], rollback_receipt['nonce']))
        identities = {row['Id']: protected_identity(row) for row, _, _ in guarded}
        def assert_current():
            regular(CONFIG, 1024 * 1024)
            need(CONFIG.read_bytes() == ingress, 'ingress_changed')
            for row, reference, nonce in guarded:
                actual = docker('GET', '/containers/' + row['Id'] + '/json')
                need(protected_identity(actual) == identities[row['Id']], 'retire_protected_changed')
                check_mounted_reference(actual, reference, nonce)
            health(backend(ingress), fresh['current']['runtimeSha'])
            need(CONFIG.read_bytes() == ingress, 'ingress_changed')
        return retire_reference(obsolete, protected, set(identities), assert_current)
    finally:
        os.close(lock)



# This is a separate terminal-image phase. Existing retire/file-cleanup methods
# retain their imagesDeleted == 0 contract, and no legacy pruning entry is called.
APP_IMAGE_RETENTION_POLICY_SHA256 = 'e04ffcae01be1216df266866e4492d723c9f7c0289c597d2639b198d87f32366'


def app_image_references(value, trail=(), depth=0):
    """Keep operational and historical references distinguishable; do not erase
    every image mentioned by a terminal intent or by an encoded receipt."""
    need(depth <= 24, 'app_image_reference_depth')
    found = []
    if isinstance(value, dict):
        for encoded, hashed, name in (
                ('hostReceiptBase64', 'hostReceiptSha256', 'hostReceipt'),
                ('hostRollbackBase64', 'hostRollbackSha256', 'hostRollback')):
            if encoded in value:
                raw, decoded = decode_report(value[encoded])
                need(len(raw) <= 256 * 1024 and sha(raw) == value.get(hashed), 'app_image_reference_hash')
                found.extend(app_image_references(decoded, trail + (name,), depth + 1))
        for key, child in value.items():
            if key in ('imageId', 'retainedImageId'):
                need(isinstance(child, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', child), 'app_image_reference')
                found.append((trail + (key,), child))
            elif isinstance(child, (dict, list)):
                found.extend(app_image_references(child, trail + (key,), depth + 1))
    elif isinstance(value, list):
        for index, child in enumerate(value):
            found.extend(app_image_references(child, trail + (str(index),), depth + 1))
    return found


class TerminalAppImageCleanup:
    """One image authorized by a resolved committed/rolled-back publication.
    Prepare/remove share both host locks; the controller refreshes its private
    authority between calls. No caller-supplied image target is accepted."""

    def __init__(self, params):
        self.locks, self.proofs = [], []
        self.finished = self.inflight = False
        self.terminal = None
        self.target = self.target_directory = self.target_nonce = None
        try:
            need(isinstance(params, dict) and set(params) == {'action', 'publication', 'currentState',
                 'policySource', 'policySourceSha256'} and params['action'] == 'prepare', 'app_image_prepare')
            self.publication = copy.deepcopy(params['publication'])
            self.witness_sha = canonical_sha(self.publication)
            state, intent = self.authority(params)
            source = params['policySource']
            need(isinstance(source, str) and 0 < len(source.encode()) <= 64 * 1024 and
                 params['policySourceSha256'] == sha(source.encode()) == APP_IMAGE_RETENTION_POLICY_SHA256,
                 'app_image_policy')
            # The immutable reviewed module's __main__ entry never executes.
            policy = importlib.util.module_from_spec(importlib.util.spec_from_loader('app_image_pins', loader=None))
            exec(compile(source, '<reviewed-retention-pins>', 'exec'), policy.__dict__)
            need(callable(getattr(policy, 'pinned_image', None)), 'app_image_policy')
            self.policy = policy
            for name in ('avtocena-staging-prepare', 'avtocena-runtime-change'):
                fd = os.open('/run/lock/' + name + '.lock', os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
                self.locks.append(fd)
                info = os.fstat(fd)
                need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1, 'app_image_lock')
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            self.state, self.intent = state, intent
            self.before = self.free()
            self.select_target()
            if self.target is None:
                self.terminal = self.result('not_applicable', 'no_terminal_image')
                return
            self.pin_protected()
            self.containers_before = self.containers()
            self.container_hashes = {key: protected_identity(row) for key, row in self.containers_before.items()}
            self.images_before = self.images()
            self.ingress = CONFIG.read_bytes()
            self.assert_protected()
            protected_ids = {reference['imageId'] for reference in (state['current'], state.get('rollback')) if reference}
            if self.target['imageId'] in protected_ids:
                self.terminal = self.result('protected', 'current_or_rollback')
                return
            if self.target['runtimeSha'] == RETAINED:
                self.terminal = self.result('protected', 'retained_bootstrap')
                return
            if any(row.get('Image') == self.target['imageId'] for row in self.containers_before.values()):
                self.terminal = self.result('protected', 'container_reference')
                return
            self.check_references()
            self.require_retired_files()
            image = self.inspect_target()
            if image is None:
                need(self.target['imageId'] not in self.images_before, 'app_image_absence')
                self.terminal = self.result('already_absent', 'already_absent')
                return
            need(isinstance(image, dict) and image.get('Id') == self.target['imageId'] and
                 self.target['imageId'] in self.images_before, 'app_image_image_identity')
            if self.policy.pinned_image(image):
                self.terminal = self.result('protected', 'pinned_image')
                return
            if not self.eligible_image(image):
                self.terminal = self.result('protected', 'ineligible_image')
                return
            self.validate_image(image)
            self.image_hash = canonical_sha(image)
            self.fence()
        except BaseException:
            self.close()
            raise

    def authority(self, params):
        need(params.get('publication') == self.publication and params.get('currentState') == self.publication,
             'app_image_authority_changed')
        # The private lease is fenced by the controller, not pinned here: its
        # own successful renewals must not invalidate an accepted/intent fence.
        return checked_publication_view(params['currentState'])

    def pin(self, filename):
        regular(filename, 256 * 1024)
        raw = filename.read_bytes()
        need(len(raw) <= 256 * 1024, 'app_image_proof_size')
        value = json.loads(raw)
        need(isinstance(value, dict), 'app_image_proof')
        self.proofs.append((filename, sha(raw)))
        return value, raw

    def select_target(self):
        state, intent = self.state, self.intent
        if intent is None:
            return
        if intent['status'] == 'committed':
            previous = checked_accepted_observation(intent['previous'])
            need(state['revision'] == previous['revision'] + 2 and state.get('rollback') == previous['current'],
                 'app_image_successor')
            target = previous.get('rollback')
            if target is None:
                return
            # This exact predecessor is the same target as retire_reference.
            receipt = verified_history(target)
            directory, _ = reference_plan(target, receipt)
            self.target = {'runtimeSha': target['runtimeSha'], 'imageId': target['imageId']}
            self.target_nonce, self.target_directory = receipt['nonce'], directory
            self.target_plan, _ = self.pin(directory / 'PLAN.json')
            self.pin(directory / 'ACCEPTED.json')
            generation_reference(target, receipt['nonce'])
            self.pin(directory / 'generation' / 'GENERATION.json')
            verified_history(state['current'], intent['previous'])
            self.mode = 'retired_predecessor'
            return
        if intent.get('transition') != 'code-update' or intent.get('resolution', {}).get('kind') != 'rolled_back':
            return
        previous = checked_accepted_observation(intent['previous'])
        need(state == {**previous, 'revision': previous['revision'] + 2, 'pending': None},
             'app_image_rollback_state')
        candidate = intent.get('candidate')
        need(isinstance(candidate, dict) and re.fullmatch(r'[a-f0-9]{40}', candidate.get('runtimeSha', '')) and
             re.fullmatch(r'sha256:[a-f0-9]{64}', candidate.get('imageId', '')) and
             same_generation_data(candidate, previous['current']), 'app_image_candidate')
        directory = BASE / candidate['runtimeSha'] / 'china-next' / intent['nonce']
        for parent in (BASE, directory.parent.parent, directory.parent, directory, directory / 'generation'):
            private_directory(parent)
        plan, plan_raw = self.pin(directory / 'PLAN.json')
        historical_image_raw = None
        if plan.get('runtimeSha') in (GREEN_CODE111_TERMINAL_PLAN['runtimeSha'], JAPAN_DRIVE_CODE125_TERMINAL_PLAN['runtimeSha'],
                                     JAPAN_DRIVE_CODE126_TERMINAL_PLAN['runtimeSha'],
                                     JAPAN_DRIVE_CODE127_TERMINAL_PLAN['runtimeSha']):
            _, historical_image_raw = self.pin(directory / 'image-receipt.json')
        validate_terminal_rollback_plan(plan, historical_image_raw, terminal_intent=intent)
        need(code_update(plan) and plan.get('runtimeSha') == candidate['runtimeSha'] and
             plan.get('imageId') == candidate['imageId'] and plan.get('nonce') == intent['nonce'] and
             plan.get('previousAcceptedState') == previous and
             plan.get('previousAcceptedETag') == intent['previous']['etag'] and
             plan.get('previousAcceptedStateSha256') == intent['previous']['sha256'] and
             all(plan.get(key) == candidate[key] for key in
                 ('pricingRuntimeSha', 'generationId', 'generationManifestSha256', 'sourceDescriptorSha256')) and
             plan.get('privateGenerationReceiptSha256') == candidate['receiptSha256'], 'app_image_failed_plan')
        self.require_absent(directory / 'ACCEPTED.json', 'app_image_failed_accepted')
        proof = intent['resolution'].get('rollbackProof')
        try:
            rollback, rollback_raw = self.pin(directory / 'ROLLED_BACK.json')
        except FileNotFoundError:
            need(False, 'app_image_rollback_proof')
        # Keep every read_outcome rollback binding without passing historical
        # deployment authority into that ordinary recovery API. ACCEPTED.json
        # was required absent above; both exact receipt representations must
        # match the already-resolved private intent.
        need(rollback.get('release') == plan['runtimeSha'] and rollback.get('nonce') == plan['nonce']
             and rollback.get('generationManifestSha256') == plan['generationManifestSha256'], 'recovery_receipt')
        need(isinstance(proof, dict) and base64.b64encode(rollback_raw).decode() == proof.get('hostRollbackBase64')
             and sha(rollback_raw) == proof.get('hostRollbackSha256'), 'app_image_rollback_proof')
        cleanup, _ = self.pin(directory / 'FAILED_CODE_CLEANUP.json')
        need(sha(rollback_raw) == proof['hostRollbackSha256'] and
             rollback.get('retainedRuntimeSha') == previous['current']['runtimeSha'] and
             rollback.get('retainedImageId') == previous['current']['imageId'] and
             all(rollback.get(key) is True for key in ('retainedRunning', 'candidateRemoved', 'ingressRestored')),
             'app_image_rollback_proof')
        need(cleanup.get('version') == 1 and cleanup.get('kind') == 'china-failed-code-bulk-cleanup-v1' and
             cleanup.get('runtimeSha') == candidate['runtimeSha'] and cleanup.get('nonce') == intent['nonce'] and
             cleanup.get('planSha256') == sha(plan_raw) and cleanup.get('rollbackSha256') == sha(rollback_raw) and
             cleanup.get('completed') is True and cleanup.get('protectedDeploymentsPreserved') is True and
             type(cleanup.get('imagesDeleted')) is int and cleanup['imagesDeleted'] == 0 and
             type(cleanup.get('directoriesDeleted')) is int and cleanup['directoriesDeleted'] == 0,
             'app_image_bulk_cleanup')
        self.target = {'runtimeSha': candidate['runtimeSha'], 'imageId': candidate['imageId']}
        self.target_nonce, self.target_directory, self.target_plan = intent['nonce'], directory, plan
        self.mode = 'confirmed_rollback'

    def pin_protected(self):
        self.protected = []
        for reference in (self.state['current'], self.state.get('rollback')):
            if reference is None:
                continue
            receipt = verified_history(reference)
            directory, _ = reference_plan(reference, receipt)
            generation_reference(reference, receipt['nonce'])
            for name in ('PLAN.json', 'ACCEPTED.json'):
                self.pin(directory / name)
            self.pin(directory / 'generation' / 'GENERATION.json')
            self.protected.append((reference, receipt['nonce']))

    @staticmethod
    def require_absent(filename, code):
        try:
            filename.lstat()
        except FileNotFoundError:
            return
        need(False, code)

    def require_retired_files(self):
        # A stopped or foreign container is an absolute image reference; no
        # container/file is removed by this phase, even when an old bulk remains.
        need(not any(row.get('Config', {}).get('Labels', {}).get('avtocena.china.nonce') == self.target_nonce
                     for row in self.containers().values()), 'app_image_retirement_incomplete')
        for descriptor in self.target_plan['files']:
            if descriptor['name'] in HOST_BULK_FILES:
                filename = (self.target_directory if descriptor['name'] == 'image.tar'
                            else self.target_directory / 'generation') / descriptor['name']
                self.require_absent(filename, 'app_image_retirement_incomplete')
        if self.mode == 'confirmed_rollback':
            self.require_absent(self.target_directory / 'ACCEPTED.json', 'app_image_failed_accepted')

    def check_references(self):
        for trail, image in app_image_references(self.publication):
            if image != self.target['imageId']:
                continue
            if self.mode == 'retired_predecessor':
                allowed = trail[:5] == ('intent', 'value', 'previous', 'value', 'rollback') or trail in (
                    ('accepted', 'value', 'rollback', 'proof', 'hostReceipt', 'retainedImageId'),
                    ('intent', 'value', 'previous', 'value', 'current', 'proof', 'hostReceipt', 'retainedImageId'))
                if not allowed:
                    allowed = self.retired_bundled_knowledge_reference(trail)
            else:
                allowed = trail == ('intent', 'value', 'candidate', 'imageId') or trail == (
                    'intent', 'value', 'resolution', 'rollbackProof', 'hostRollback', 'imageId')
            need(allowed, 'app_image_other_reference')

    def retired_bundled_knowledge_reference(self, trail):
        # The exact accepted B5 and Georgia C4/C5/C6 releases copied verified
        # bundled bytes into their images. CODE120 also accepted the exact C7
        # image pinned below; unknown C7 images remain outside this scope.
        # Their hash-bound receipt records where bytes came
        # from; it is not a live Docker dependency on the retired source image.
        # Only the two already-authenticated ancestral receipts are eligible.
        roots = (('accepted', 'value', 'rollback'),
                 ('intent', 'value', 'previous', 'value', 'current'))
        families = {
            'greenBundledKnowledge': (GREEN_LOCAL_EXACT_SOURCE_PROOF['runtimeSha'],
                                     GREEN_LOCAL_RETAINED, GREEN_LOCAL_CODE_SCOPE, checked_green_bundled_knowledge),
            'georgiaBundledKnowledge': (GEORGIA_LOCAL_EXACT_SOURCE_PROOF['runtimeSha'],
                                       GEORGIA_LOCAL_RETAINED, GEORGIA_LOCAL_CODE_SCOPE, checked_georgia_bundled_knowledge)}
        field = trail[-2] if len(trail) >= 2 else None
        if field not in families:
            return False
        suffix = ('proof', 'hostReceipt', field, 'imageId')
        root = next((value for value in roots if trail == value + suffix), None)
        if self.mode != 'retired_predecessor' or root is None:
            return False
        reference = self.publication
        for key in root:
            if not isinstance(reference, dict):
                return False
            reference = reference.get(key)
        try:
            receipt, _ = accepted_reference_receipt(reference)
            runtime, retained, scope, check = families[field]
            if (field == 'georgiaBundledKnowledge' and georgia_presentation_binding_ready() and
                    receipt.get('release') == GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF['runtimeSha']):
                runtime, retained = GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF['runtimeSha'], GEORGIA_PRESENTATION_RETAINED
            elif (field == 'georgiaBundledKnowledge' and georgia_ui_binding_ready() and
                    receipt.get('release') == GEORGIA_UI_EXACT_SOURCE_PROOF['runtimeSha'] and
                    receipt.get('retainedImageId') == GEORGIA_UI_RETAINED_IMAGE):
                runtime, retained = GEORGIA_UI_EXACT_SOURCE_PROOF['runtimeSha'], GEORGIA_UI_RETAINED
            elif (field == 'georgiaBundledKnowledge' and georgia_filter_binding_ready() and
                    receipt.get('release') == GEORGIA_FILTER_EXACT_SOURCE_PROOF['runtimeSha'] and
                    receipt.get('imageId') == 'sha256:cd64b017002aa5e923a2a5e83203ea2cff48609e7e778aab8c4f21aa7252e2b0' and
                    receipt.get('retainedImageId') == GEORGIA_FILTER_RETAINED_IMAGE):
                runtime, retained = GEORGIA_FILTER_EXACT_SOURCE_PROOF['runtimeSha'], GEORGIA_FILTER_RETAINED
            elif (field == 'georgiaBundledKnowledge' and japan_shared_links_binding_ready() and
                    receipt.get('release') == JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF['runtimeSha'] and
                    receipt.get('imageId') == 'sha256:f46f9894861ebc10842cd8713612782c0facbec0782120f39d098841c1ce5c60' and
                    receipt.get('retainedImageId') == JAPAN_SHARED_LINKS_RETAINED_IMAGE):
                runtime, retained = JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF['runtimeSha'], JAPAN_SHARED_LINKS_RETAINED
            elif (field == 'georgiaBundledKnowledge' and japan_drive_binding_ready() and georgia_recommendations_binding_ready() and
                    receipt.get('release') == GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF['runtimeSha'] == JAPAN_DRIVE_RETAINED and
                    receipt.get('imageId') == JAPAN_DRIVE_RETAINED_IMAGE and
                    receipt.get('retainedImageId') == GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE):
                runtime, retained = GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF['runtimeSha'], GEORGIA_RECOMMENDATIONS_RETAINED
            elif (field == 'georgiaBundledKnowledge' and georgia_gallery_binding_ready() and georgia_recommendations_binding_ready() and
                    receipt.get('release') == GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF['runtimeSha'] == GEORGIA_GALLERY_RETAINED and
                    receipt.get('imageId') == GEORGIA_GALLERY_RETAINED_IMAGE and
                    receipt.get('retainedImageId') == GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE):
                runtime, retained = GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF['runtimeSha'], GEORGIA_RECOMMENDATIONS_RETAINED
            proof = check(receipt.get(field))
        except ReleaseError:
            return False
        return (receipt.get('release') == runtime and
                receipt.get('transition') == 'code-update' and receipt.get('codeScope') == scope and
                receipt.get('retainedRuntimeSha') == retained == self.target.get('runtimeSha') and
                receipt.get('retainedImageId') == proof['imageId'] == self.target['imageId'] and
                reference.get('imageId') != self.target['imageId'])

    @staticmethod
    def free():
        usage = os.statvfs(BASE)
        return usage.f_bavail * usage.f_frsize

    @staticmethod
    def containers():
        rows = docker('GET', '/containers/json?all=1')
        need(isinstance(rows, list), 'app_image_containers')
        result = {}
        for item in rows:
            need(isinstance(item, dict) and isinstance(item.get('Id'), str) and
                 re.fullmatch(r'[a-f0-9]{64}', item['Id']) and item['Id'] not in result, 'app_image_container_identity')
            row = docker('GET', '/containers/' + item['Id'] + '/json')
            need(row.get('Id') == item['Id'] and isinstance(row.get('Image'), str) and
                 re.fullmatch(r'sha256:[a-f0-9]{64}', row['Image']), 'app_image_container_identity')
            result[item['Id']] = row
        return result

    @staticmethod
    def images():
        rows = docker('GET', '/images/json?all=1')
        need(isinstance(rows, list), 'app_image_images')
        ids = [row.get('Id') for row in rows if isinstance(row, dict)]
        need(len(ids) == len(rows) and all(isinstance(value, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', value)
             for value in ids) and len(set(ids)) == len(ids), 'app_image_image_identity')
        return set(ids)

    def inspect_target(self):
        try:
            return docker('GET', '/images/' + self.target['imageId'] + '/json')
        except ReleaseError as error:
            if str(error) == 'china_host_docker_http_404':
                return None
            raise

    def eligible_image(self, image):
        config = image.get('Config')
        labels = config.get('Labels') if isinstance(config, dict) else None
        if not isinstance(labels, dict):
            return False
        tags, digests = image.get('RepoTags') or [], image.get('RepoDigests') or []
        return (image.get('Os') == 'linux' and image.get('Architecture') == 'amd64' and
                labels.get('org.opencontainers.image.revision') == self.target['runtimeSha'] and
                labels.get('org.opencontainers.image.source') == 'https://github.com/jeep-jim/AvtoCena' and
                labels.get('avtocena.application') == 'web' and
                isinstance(tags, list) and len(tags) == 1 and isinstance(tags[0], str) and
                re.fullmatch(r'avtocena-china-runtime:' + self.target['runtimeSha'] + r'-[a-f0-9]{12}', tags[0]) is not None and
                digests == ['avtocena-china-runtime@' + self.target['imageId']])

    def validate_image(self, image):
        need(image.get('Id') == self.target['imageId'] and self.eligible_image(image), 'app_image_owner')
        need(not self.policy.pinned_image(image), 'app_image_pinned')

    def assert_protected(self):
        need(CONFIG.read_bytes() == self.ingress, 'app_image_ingress_changed')
        for reference, nonce in self.protected:
            rows = [row for row in self.containers().values()
                    if row.get('Config', {}).get('Labels', {}).get('avtocena.china.nonce') == nonce]
            need(len(rows) == 1, 'app_image_protected_container')
            check_mounted_reference(rows[0], reference, nonce)
        verify_live_reference(self.state['current'], self.protected[0][1])
        for filename, digest in self.proofs:
            regular(filename, 256 * 1024)
            need(file_sha(filename) == digest, 'app_image_proof_changed')

    def fence(self, *, removed=False):
        self.assert_protected()
        rows = self.containers()
        need({key: protected_identity(row) for key, row in rows.items()} == self.container_hashes,
             'app_image_container_changed')
        expected = self.images_before - ({self.target['imageId']} if removed else set())
        need(self.images() == expected, 'app_image_image_set_changed')
        self.check_references()
        self.require_retired_files()
        image = self.inspect_target()
        if removed:
            need(image is None, 'app_image_delete_not_confirmed')
        else:
            need(image is not None and canonical_sha(image) == self.image_hash, 'app_image_changed')
            self.validate_image(image)
        return rows

    def result(self, status, reason):
        after = self.free()
        self.finished = True
        return {'version': 1, 'kind': 'china-terminal-app-image-cleanup-v1', 'completed': True,
                'status': status, 'uncertain': False, 'imagesRemoved': 1 if status == 'removed' else 0,
                'runtimeSha': self.target['runtimeSha'] if self.target else None,
                'imageId': self.target['imageId'] if self.target else None,
                'witnessSha256': self.witness_sha, 'diskFreeBytesBefore': self.before, 'diskFreeBytesAfter': after,
                'measuredFreeBytesChange': after - self.before, 'reason': reason}

    def prepared(self):
        if self.terminal is not None:
            return self.terminal
        return {'version': 1, 'kind': 'china-terminal-app-image-prepared-v1',
                **self.target, 'witnessSha256': self.witness_sha}

    def remove(self, params):
        need(not self.finished and isinstance(params, dict) and set(params) == {'action', 'publication', 'currentState'}
             and params['action'] == 'remove', 'app_image_sequence')
        self.authority(params)
        self.fence()
        self.before = self.free()
        self.inflight = True
        result = docker('DELETE', '/images/' + self.target['imageId'] + '?force=false&noprune=true')
        need(isinstance(result, list), 'app_image_delete_reply')
        self.fence(removed=True)
        self.inflight = False
        return self.result('removed', 'exact_terminal_image')

    def pending(self):
        return {'version': 1, 'kind': 'china-terminal-app-image-cleanup-v1', 'completed': False,
                'status': 'pending', 'uncertain': self.inflight,
                'errorCode': 'delete_not_confirmed' if self.inflight else 'proof_invalid'}

    def close(self):
        for fd in reversed(self.locks):
            os.close(fd)
        self.locks = []


def reuse_lock():
    lock = os.open('/run/lock/avtocena-runtime-change.lock', os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
    try:
        info = os.fstat(lock)
        need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1, 'runtime_lock')
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return lock
    except BaseException:
        os.close(lock)
        raise


def prune_failed_uploads(params):
    """Remove eight old failed-upload files before first China acceptance.

    The newer, fully hashed failed upload remains a protected local witness.
    The same generation stays in REG; no proof, image, directory, publication
    state, ingress or container is changed. Missing old files are resumable.
    """
    need(isinstance(params, dict) and set(params) == {'publicationState', 'leaseExpiresAt'}, 'prune_parameters')
    view = params['publicationState']
    need(isinstance(view, dict) and set(view) == {'accepted', 'intent'}, 'prune_unaccepted_state')
    for observation in view.values():
        need(isinstance(observation, dict) and set(observation) == {'found', 'etag', 'sha256', 'value'}
             and observation['found'] is False and all(observation[key] is None for key in ('etag', 'sha256', 'value')),
             'prune_unaccepted_state')
    expiry = params.get('leaseExpiresAt')
    need(isinstance(expiry, str) and re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z', expiry), 'prune_lease')
    deadline = datetime.datetime.fromisoformat(expiry.replace('Z', '+00:00')).timestamp()
    need(time.time() < deadline <= time.time() + 2 * 60 * 60, 'prune_lease')
    lock = reuse_lock()
    try:
        witness = FAILED_UPLOAD_WITNESS
        witness_directory = BASE / witness['runtimeSha'] / 'china-next' / witness['nonce']
        def check_directories(directory):
            for parent in (BASE, directory.parent.parent, directory.parent, directory, directory / 'generation'):
                private_directory(parent)
        check_directories(witness_directory)
        witness_plan, witness_plan_raw = diagnosis_json(witness_directory / 'PLAN.json')
        witness_rollback, witness_rollback_raw = diagnosis_json(witness_directory / 'ROLLED_BACK.json')
        need(sha(witness_plan_raw) == witness['planSha256'] and sha(witness_rollback_raw) == witness['rollbackSha256'],
             'prune_witness_proof')
        validate_plan(witness_plan)
        need(not generation_update(witness_plan)
             and all(witness_plan[key] == value for key, value in witness.items() if key not in ('planSha256', 'rollbackSha256'))
             and witness_plan.get('previousAcceptedETag') is None and witness_plan.get('previousAcceptedStateSha256') is None,
             'prune_witness_plan')
        bindings = {'nonce': 'nonce', 'release': 'runtimeSha', 'pricingRuntimeSha': 'pricingRuntimeSha',
                    'generationId': 'generationId', 'generationManifestSha256': 'generationManifestSha256',
                    'imageId': 'imageId', 'privateGenerationReceiptSha256': 'privateGenerationReceiptSha256',
                    'sourceDescriptorSha256': 'sourceDescriptorSha256'}
        def checked_rollback(rollback, plan):
            need(rollback.get('version') == 1 and rollback.get('kind') == 'china-host-rollback-v1'
                 and all(rollback.get(left) == plan[right] for left, right in bindings.items())
                 and rollback.get('retainedRuntimeSha') == RETAINED and rollback.get('retainedRunning') is True
                 and rollback.get('candidateRemoved') is True and rollback.get('ingressRestored') is True
                 and re.fullmatch(r'[a-f0-9]{64}', rollback.get('retainedContainerId', ''))
                 and re.fullmatch(r'sha256:[a-f0-9]{64}', rollback.get('retainedImageId', '')), 'prune_rollback')
        checked_rollback(witness_rollback, witness_plan)
        regular(CONFIG, 1024 * 1024)
        ingress = CONFIG.read_bytes()
        retained = docker('GET', '/containers/' + witness_rollback['retainedContainerId'] + '/json')
        retained_env = env_map(retained)
        need(retained['Image'] == witness_rollback['retainedImageId'] and retained['State']['Running'] is True
             and retained_env.get('AVTOCENA_RELEASE_SHA') == RETAINED
             and retained_env.get('AVTOCENA_CALCULATION_VERSION') == CALCULATION
             and any(str(binding.get('HostPort', '')) == str(backend(ingress)) for ports in
                     (retained.get('HostConfig', {}).get('PortBindings') or {}).values() for binding in ports), 'prune_retained')
        retained_identity = protected_identity(retained)
        generation_names = {'GENERATION.json', 'details.sqlite', 'query.sqlite', 'FILTER_SEMANTICS.json',
                            'FX_RECEIPT.json', 'RECONCILIATION.json', 'DISPOSITIONS.ndjson'}
        witness_files = {}
        for descriptor in witness_plan['files']:
            filename = (witness_directory / 'generation' if descriptor['name'] in generation_names else witness_directory) / descriptor['name']
            identity = reuse_file_identity(filename)
            need(identity[2] == descriptor['bytes'], 'prune_witness_size')
            witness_files[filename] = (identity, descriptor)
        witness_proofs = {witness_directory / name: reuse_file_identity(witness_directory / name)
                          for name in ('PLAN.json', 'ROLLED_BACK.json')}
        targets = []
        for target in FAILED_UPLOAD_TARGETS:
            directory = BASE / FAILED_UPLOAD_RUNTIME / 'china-next' / target['nonce']
            check_directories(directory)
            plan, plan_raw = diagnosis_json(directory / 'PLAN.json')
            rollback, rollback_raw = diagnosis_json(directory / 'ROLLED_BACK.json')
            need(sha(plan_raw) == target['planSha256'] and sha(rollback_raw) == target['rollbackSha256'], 'prune_proof_hash')
            validate_plan(plan)
            need(not generation_update(plan) and plan['runtimeSha'] == FAILED_UPLOAD_RUNTIME
                 and plan['nonce'] == target['nonce'] and plan['generationId'] == FAILED_UPLOAD_GENERATION
                 and all(plan[key] == witness_plan[key] for key in ('generationManifestSha256', 'privateGenerationReceiptSha256',
                                                                    'pricingRuntimeSha', 'sourceDescriptorSha256')),
                 'prune_plan')
            checked_rollback(rollback, plan)
            need(rollback['retainedContainerId'] == retained['Id'] and rollback['retainedImageId'] == retained['Image'], 'prune_rollback')
            descriptors = {row['name']: row for row in plan['files'] if row['name'] in FAILED_UPLOAD_BULK_FILES}
            need(set(descriptors) == set(FAILED_UPLOAD_BULK_FILES), 'prune_files')
            proofs = {directory / name: reuse_file_identity(directory / name) for name in ('PLAN.json', 'ROLLED_BACK.json')}
            targets.append((directory, target, plan_raw, rollback_raw, descriptors, proofs))
        pending, absent_paths = {}, set()
        for directory, _, _, _, descriptors, _ in targets:
            for name in FAILED_UPLOAD_BULK_FILES:
                filename = (directory if name == 'image.tar' else directory / 'generation') / name
                try:
                    identity = reuse_file_identity(filename)
                except FileNotFoundError:
                    absent_paths.add(filename)
                    continue
                need(identity[2] == descriptors[name]['bytes'], 'prune_file_hash')
                pending[filename] = (identity, descriptors[name])
        absent = len(absent_paths)

        def fence():
            need(time.time() < deadline, 'prune_lease_expired')
            regular(CONFIG, 1024 * 1024)
            need(CONFIG.read_bytes() == ingress, 'ingress_changed')
            need(protected_identity(docker('GET', '/containers/' + retained['Id'] + '/json')) == retained_identity,
                 'prune_protected_changed')
            health(backend(ingress), RETAINED)
            check_directories(witness_directory)
            need(not os.path.lexists(witness_directory / 'ACCEPTED.json')
                 and not os.path.lexists(witness_directory / 'ACCEPTED.pending'), 'prune_witness_accepted')
            need(diagnosis_json(witness_directory / 'PLAN.json')[1] == witness_plan_raw
                 and diagnosis_json(witness_directory / 'ROLLED_BACK.json')[1] == witness_rollback_raw, 'prune_witness_proof')
            for filename, identity in witness_proofs.items():
                need(reuse_file_identity(filename) == identity, 'prune_witness_changed')
            for filename, (identity, _) in witness_files.items():
                need(reuse_file_identity(filename) == identity, 'prune_witness_changed')
            image = docker('GET', '/images/' + witness['imageId'] + '/json')
            need(image.get('Id') == witness['imageId'] and image.get('Os') == 'linux' and image.get('Architecture') == 'amd64'
                 and image.get('Config', {}).get('Labels', {}).get('org.opencontainers.image.revision') == witness['runtimeSha'],
                 'prune_witness_image')
            for directory, _, plan_raw, rollback_raw, _, proofs in targets:
                check_directories(directory)
                need(diagnosis_json(directory / 'PLAN.json')[1] == plan_raw
                     and diagnosis_json(directory / 'ROLLED_BACK.json')[1] == rollback_raw, 'prune_proof_changed')
                for filename, identity in proofs.items():
                    need(reuse_file_identity(filename) == identity, 'prune_proof_changed')
                need(not os.path.lexists(directory / 'ACCEPTED.json') and not os.path.lexists(directory / 'ACCEPTED.pending'),
                     'prune_accepted_target')
            for filename, (identity, _) in pending.items():
                need(reuse_file_identity(filename) == identity, 'prune_file_changed')
            need(all(not os.path.lexists(filename) for filename in absent_paths), 'prune_file_appeared')
            rows = docker('GET', '/containers/json?all=1')
            need(isinstance(rows, list) and len(rows) <= 1024, 'prune_containers')
            scopes = [witness_directory, *(directory for directory, *_ in targets)]
            nonces = {witness['nonce'], *(target['nonce'] for target in FAILED_UPLOAD_TARGETS)}
            for item in rows:
                row = docker('GET', '/containers/' + item['Id'] + '/json')
                need(row.get('Config', {}).get('Labels', {}).get('avtocena.china.nonce') not in nonces, 'prune_candidate_exists')
                for mount in row.get('Mounts', []):
                    source = mount.get('Source')
                    if not source:
                        continue
                    need(isinstance(source, str) and Path(source).is_absolute(), 'prune_mount_path')
                    mounted = Path(source).resolve()
                    need(all(mounted != directory and mounted not in directory.parents and directory not in mounted.parents
                             for directory in scopes), 'prune_files_mounted')
            need(CONFIG.read_bytes() == ingress, 'ingress_changed')

        # One complete hash pass over the protected witness and every remaining
        # target precedes deletion. Later fences compare identities and proofs;
        # they do not rehash these bulk files before each of the eight unlinks.
        fence()
        for files, code in ((witness_files, 'prune_witness_hash'), (pending, 'prune_file_hash')):
            for filename, (identity, descriptor) in files.items():
                fence()
                need(file_sha(filename) == descriptor['sha256'] and reuse_file_identity(filename) == identity, code)
        fence()
        deleted = freed = 0
        for filename in list(pending):
            fence()
            identity, descriptor = pending[filename]
            need(reuse_file_identity(filename) == identity, 'prune_file_changed')
            filename.unlink()
            directory_fd = os.open(filename.parent, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
            need(not os.path.lexists(filename), 'prune_file_still_present')
            del pending[filename]
            absent_paths.add(filename)
            deleted += 1
            freed += descriptor['bytes']
        # Also make an interrupted prior unlink durable on a resumed run.
        for directory, *_ in targets:
            for folder in (directory, directory / 'generation'):
                directory_fd = os.open(folder, os.O_RDONLY | os.O_DIRECTORY)
                try:
                    os.fsync(directory_fd)
                finally:
                    os.close(directory_fd)
        fence()
        return {'version': 2, 'kind': 'china-failed-upload-prune-v2', 'phase': 'before-first-acceptance', 'completed': True,
                'liveRuntimeSha': RETAINED, 'protectedFailedAttempt': dict(witness), 'protectedFilesVerified': len(witness_files),
                'targetRuntimeSha': FAILED_UPLOAD_RUNTIME, 'targetNonces': [target['nonce'] for target in FAILED_UPLOAD_TARGETS],
                'filesDeleted': deleted, 'freedBytes': freed, 'alreadyAbsentFiles': absent,
                'retiredContainers': 0, 'imagesDeleted': 0, 'directoriesDeleted': 0,
                'privateGenerationDeletes': 0, 'acceptedStateWrites': 0, 'intentStateWrites': 0}
    finally:
        os.close(lock)


def prune_failed_witness(params):
    """Retire one of three fixed failed bulk copies after exact acceptance.

    Earlier 822 bulk copies must already be absent. All small proofs, the live
    accepted generation, retained 56, images and REG objects are preserved.
    """
    need(isinstance(params, dict) and set(params) == {'currentState', 'leaseExpiresAt', 'targetIndex'}, 'witness_parameters')
    target_index = params['targetIndex']
    need(type(target_index) is int and target_index in (0, 1, 2), 'witness_target')
    expiry = params.get('leaseExpiresAt')
    need(isinstance(expiry, str) and re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z', expiry), 'witness_lease')
    deadline = datetime.datetime.fromisoformat(expiry.replace('Z', '+00:00')).timestamp()
    need(time.time() < deadline <= time.time() + 2 * 60 * 60, 'witness_lease')
    state, _ = checked_publication_view(params['currentState'], committed=True)
    reference, target = state['current'], FAILED_WITNESS_TARGETS[target_index]
    need(reference['runtimeSha'] == FAILED_WITNESS_ACCEPTED_RUNTIME and state.get('rollback') is None
         and reference['generationId'] == target['generationId']
         and reference['pricingRuntimeSha'] == target['pricingRuntimeSha']
         and reference['generationManifestSha256'] == target['generationManifestSha256']
         and reference['receiptSha256'] == target['privateGenerationReceiptSha256'], 'witness_current')
    lock = reuse_lock()
    try:
        accepted_receipt = verified_history(reference)
        current = verify_live_reference(reference, accepted_receipt['nonce'])
        current_directory, current_plan = reference_plan(reference, accepted_receipt)
        need(not generation_update(current_plan), 'witness_first_acceptance')
        retained = docker('GET', '/containers/' + accepted_receipt['retainedContainerId'] + '/json')
        retained_env = env_map(retained)
        need(retained['Id'] != current['Id'] and retained['State']['Running'] is True
             and retained_env.get('AVTOCENA_RELEASE_SHA') == RETAINED
             and retained_env.get('AVTOCENA_CALCULATION_VERSION') == CALCULATION, 'witness_retained')
        ingress = CONFIG.read_bytes()
        protected = {row['Id']: protected_identity(row) for row in (current, retained)}
        generation_names = {'GENERATION.json', 'details.sqlite', 'query.sqlite', 'FILTER_SEMANTICS.json',
                            'FX_RECEIPT.json', 'RECONCILIATION.json', 'DISPOSITIONS.ndjson'}
        def check_directories(directory):
            for parent in (BASE, directory.parent.parent, directory.parent, directory, directory / 'generation'):
                private_directory(parent)
        def location(directory, name):
            return (directory / 'generation' if name in generation_names else directory) / name
        def disk_free_bytes():
            disk = os.statvfs(BASE)
            available = disk.f_bavail * disk.f_frsize
            need(type(available) is int and 0 <= available <= 9007199254740991, 'witness_disk_capacity')
            return available
        check_directories(current_directory)
        protected_files = {}
        for descriptor in current_plan['files']:
            filename = location(current_directory, descriptor['name'])
            identity = reuse_file_identity(filename)
            need(identity[2] == descriptor['bytes'], 'witness_current_file')
            protected_files[filename] = identity
        for name in ('PLAN.json', 'ACCEPTED.json', 'BROWSER_SPEED.json', 'BROWSER_DETAILS.json'):
            filename = current_directory / name
            protected_files[filename] = reuse_file_identity(filename)

        directory = BASE / target['runtimeSha'] / 'china-next' / target['nonce']
        need(directory != current_directory and directory not in current_directory.parents
             and current_directory not in directory.parents and target['nonce'] != accepted_receipt['nonce'],
             'witness_current_alias')
        check_directories(directory)
        plan, plan_raw = diagnosis_json(directory / 'PLAN.json')
        rollback, rollback_raw = diagnosis_json(directory / 'ROLLED_BACK.json')
        need(sha(plan_raw) == target['planSha256'] and sha(rollback_raw) == target['rollbackSha256'], 'witness_proof')
        validate_plan(plan)
        need(not generation_update(plan)
             and all(plan[key] == value for key, value in target.items() if key not in ('planSha256', 'rollbackSha256'))
             and plan['sourceDescriptorSha256'] == reference['sourceDescriptorSha256'], 'witness_plan')
        bindings = {'nonce': 'nonce', 'release': 'runtimeSha', 'pricingRuntimeSha': 'pricingRuntimeSha',
                    'generationId': 'generationId', 'generationManifestSha256': 'generationManifestSha256',
                    'imageId': 'imageId', 'privateGenerationReceiptSha256': 'privateGenerationReceiptSha256',
                    'sourceDescriptorSha256': 'sourceDescriptorSha256'}
        need(rollback.get('version') == 1 and rollback.get('kind') == 'china-host-rollback-v1'
             and all(rollback.get(left) == plan[right] for left, right in bindings.items())
             and rollback.get('retainedRuntimeSha') == RETAINED and rollback.get('retainedRunning') is True
             and rollback.get('candidateRemoved') is True and rollback.get('ingressRestored') is True
             and rollback.get('retainedContainerId') == retained['Id']
             and rollback.get('retainedImageId') == retained['Image'], 'witness_rollback')
        proof_identities = {directory / name: reuse_file_identity(directory / name) for name in ('PLAN.json', 'ROLLED_BACK.json')}
        descriptors = {row['name']: row for row in plan['files'] if row['name'] in FAILED_UPLOAD_BULK_FILES}
        need(set(descriptors) == set(FAILED_UPLOAD_BULK_FILES)
             and sum(row['bytes'] for row in descriptors.values()) == FAILED_WITNESS_BULK_BYTES[target_index], 'witness_files')
        earlier = []
        for old in FAILED_UPLOAD_TARGETS:
            old_directory = BASE / FAILED_UPLOAD_RUNTIME / 'china-next' / old['nonce']
            check_directories(old_directory)
            old_proofs = {}
            for name, expected in (('PLAN.json', old['planSha256']), ('ROLLED_BACK.json', old['rollbackSha256'])):
                filename = old_directory / name
                _, raw = diagnosis_json(filename)
                need(sha(raw) == expected, 'witness_earlier_proof')
                old_proofs[filename] = (reuse_file_identity(filename), raw)
            earlier.append((old_directory, old_proofs))
        pending, absent_paths = {}, set()
        for name, descriptor in descriptors.items():
            filename = location(directory, name)
            try:
                identity = reuse_file_identity(filename)
            except FileNotFoundError:
                absent_paths.add(filename)
                continue
            need(identity[2] == descriptor['bytes'], 'witness_file_hash')
            pending[filename] = (identity, descriptor)
        absent = len(absent_paths)

        scopes = [directory, *(old_directory for old_directory, _ in earlier)]
        # A Docker bind source may name an alias of a target, a bulk file or
        # any ancestor (including above BASE). Resolved paths alone cannot
        # establish that those inodes are unmounted.
        mount_directories = {}
        for scope in scopes:
            for folder in (scope, scope / 'generation', *scope.parents):
                info = folder.stat()
                mount_directories[folder] = (info.st_dev, info.st_ino)

        def fence():
            need(time.time() < deadline, 'witness_lease_expired')
            regular(CONFIG, 1024 * 1024)
            need(CONFIG.read_bytes() == ingress, 'ingress_changed')
            for identity, expected in protected.items():
                need(protected_identity(docker('GET', '/containers/' + identity + '/json')) == expected, 'witness_protected_changed')
            need(verified_history(reference) == accepted_receipt, 'witness_acceptance_changed')
            check_mounted_reference(docker('GET', '/containers/' + current['Id'] + '/json'), reference, accepted_receipt['nonce'])
            health(backend(ingress), reference['runtimeSha'])
            check_directories(current_directory)
            for filename, identity in protected_files.items():
                need(reuse_file_identity(filename) == identity, 'witness_current_changed')
            check_directories(directory)
            need(not os.path.lexists(directory / 'ACCEPTED.json') and not os.path.lexists(directory / 'ACCEPTED.pending'),
                 'witness_target_accepted')
            need(diagnosis_json(directory / 'PLAN.json')[1] == plan_raw
                 and diagnosis_json(directory / 'ROLLED_BACK.json')[1] == rollback_raw, 'witness_proof_changed')
            for filename, identity in proof_identities.items():
                need(reuse_file_identity(filename) == identity, 'witness_proof_changed')
            for old_directory, old_proofs in earlier:
                check_directories(old_directory)
                need(not os.path.lexists(old_directory / 'ACCEPTED.json') and not os.path.lexists(old_directory / 'ACCEPTED.pending'),
                     'witness_earlier_accepted')
                for filename, (identity, raw) in old_proofs.items():
                    need(reuse_file_identity(filename) == identity and diagnosis_json(filename)[1] == raw, 'witness_earlier_proof')
                need(all(not os.path.lexists(location(old_directory, name)) for name in FAILED_UPLOAD_BULK_FILES),
                     'witness_earlier_bulk_present')
            for filename, (identity, _) in pending.items():
                need(reuse_file_identity(filename) == identity, 'witness_file_changed')
            need(all(not os.path.lexists(filename) for filename in absent_paths), 'witness_file_appeared')
            for folder, expected in mount_directories.items():
                info = folder.stat()
                need((info.st_dev, info.st_ino) == expected, 'witness_directory_changed')
            scope_ids = {mount_directories[scope] for scope in scopes}
            watched_ids = set(mount_directories.values()) | {identity[:2] for identity, _ in pending.values()}
            watched_ids.update(identity[:2] for identity in proof_identities.values())
            watched_ids.update(identity[:2] for _, old_proofs in earlier for identity, _ in old_proofs.values())
            rows = docker('GET', '/containers/json?all=1')
            need(isinstance(rows, list) and len(rows) <= 1024, 'witness_containers')
            nonces = {target['nonce'], *(old['nonce'] for old in FAILED_UPLOAD_TARGETS)}
            for item in rows:
                row = docker('GET', '/containers/' + item['Id'] + '/json')
                need(row.get('Config', {}).get('Labels', {}).get('avtocena.china.nonce') not in nonces, 'witness_candidate_exists')
                for mount in row.get('Mounts', []):
                    source = mount.get('Source')
                    if not source:
                        continue
                    need(isinstance(source, str) and Path(source).is_absolute(), 'witness_mount_path')
                    mounted = Path(source).resolve()
                    need(all(mounted != scope and mounted not in scope.parents and scope not in mounted.parents for scope in scopes),
                         'witness_files_mounted')
                    info = mounted.stat()
                    need((info.st_dev, info.st_ino) not in watched_ids, 'witness_mount_inode_alias')
                    for parent in mounted.parents:
                        info = parent.stat()
                        need((info.st_dev, info.st_ino) not in scope_ids, 'witness_mount_inode_alias')
            need(CONFIG.read_bytes() == ingress, 'ingress_changed')

        fence()
        # Check every remaining target before the first unlink. The accepted
        # current is protected by its persisted browser proof and file identities.
        for filename, (identity, descriptor) in pending.items():
            need(file_sha(filename) == descriptor['sha256'] and reuse_file_identity(filename) == identity, 'witness_file_hash')
        fence()
        free_before = disk_free_bytes()
        deleted = freed = 0
        for filename in list(pending):
            fence()
            identity, descriptor = pending[filename]
            need(reuse_file_identity(filename) == identity, 'witness_file_changed')
            filename.unlink()
            directory_fd = os.open(filename.parent, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
            need(not os.path.lexists(filename), 'witness_file_still_present')
            del pending[filename]
            absent_paths.add(filename)
            deleted += 1
            freed += descriptor['bytes']
        for folder in (directory, directory / 'generation'):
            directory_fd = os.open(folder, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
        fence()
        free_after = disk_free_bytes()
        return {'version': 1, 'kind': 'china-failed-witness-prune-v1', 'phase': 'after-first-acceptance', 'completed': True,
                'runtimeSha': reference['runtimeSha'], 'generationId': reference['generationId'],
                'targetIndex': target_index, 'targetFailedAttempt': dict(target), 'earlierBulkFilesAbsent': 8,
                'filesDeleted': deleted, 'freedBytes': freed, 'alreadyAbsentFiles': absent,
                'diskFreeBytesBefore': free_before, 'diskFreeBytesAfter': free_after,
                'retiredContainers': 0, 'imagesDeleted': 0, 'directoriesDeleted': 0,
                'privateGenerationDeletes': 0, 'acceptedStateWrites': 0, 'intentStateWrites': 0}
    finally:
        os.close(lock)


class ResolvedFailedUploadCleanup:
    """One fixed, resolved 860 rollback permits eight local bulk unlinks.

    Preparation seals every witness/remaining-target hash under the runtime
    flock. Each subsequent request carries freshly read REG state and lease;
    the controller cannot request an arbitrary path, target or unlink order.
    Disconnecting releases only this flock, with no publication-state writes.
    """
    def __init__(self, authority):
        self.lock = None
        self.finished = False
        self.next_index = self.deleted = self.logical_bytes = 0
        self.authority = copy.deepcopy(authority)
        self.check_authority(authority)
        self.lock = reuse_lock()
        try:
            self.prepare()
        except BaseException:
            self.close()
            raise

    def check_authority(self, authority):
        need(isinstance(authority, dict) and set(authority) == {'publicationState', 'lease'}, 'resolved_authority')
        need(authority == self.authority, 'resolved_authority_changed')
        view = authority['publicationState']
        need(isinstance(view, dict) and set(view) == {'accepted', 'intent'}, 'resolved_state')
        for observation in (*view.values(), authority['lease']):
            need(isinstance(observation, dict) and set(observation) == {'found', 'etag', 'sha256', 'value'}, 'resolved_observation')
        state = checked_observation(view['accepted'])
        need(set(state) == {'version', 'kind', 'market', 'revision', 'current', 'rollback', 'commit', 'pending'}
             and state['version'] == 1 and state['kind'] == 'china-accepted-state-v1' and state['market'] == 'china'
             and type(state['revision']) is int and state['revision'] > 0
             and all(state[key] is None for key in ('current', 'rollback', 'commit', 'pending')), 'resolved_empty_state')
        intent = checked_observation(view['intent'])
        target = RESOLVED_CLEANUP_WITNESS
        need(set(intent) == {'version', 'kind', 'market', 'revision', 'nonce', 'owner', 'createdAt', 'candidate', 'previous', 'status', 'resolution'}
             and intent['version'] == 1 and intent['kind'] == 'china-publication-intent-v1' and intent['market'] == 'china'
             and type(intent['revision']) is int and intent['revision'] > 0 and intent['nonce'] == target['nonce']
             and intent['status'] == 'aborted', 'resolved_intent')
        previous = checked_observation(intent['previous'], allow_absent=True)
        if previous is not None:
            need(set(previous) == set(state) and all(previous[key] == state[key] for key in state if key != 'revision')
                 and type(previous['revision']) is int and previous['revision'] > 0, 'resolved_previous')
        need(state['revision'] == (previous['revision'] if previous else 0) + 2, 'resolved_revision')
        candidate = intent['candidate']
        bindings = {'runtimeSha': 'runtimeSha', 'pricingRuntimeSha': 'pricingRuntimeSha', 'generationId': 'generationId',
                    'generationManifestSha256': 'generationManifestSha256', 'receiptSha256': 'privateGenerationReceiptSha256',
                    'imageId': 'imageId'}
        need(isinstance(candidate, dict) and set(candidate) == {'market', 'generationId', 'owner', 'receiptSha256', 'sourceDescriptorSha256',
             'generationManifestSha256', 'sourceCursor', 'sourceObservedAt', 'runtimeSha', 'pricingRuntimeSha', 'imageId'}
             and candidate['market'] == 'china' and all(candidate[key] == target[value] for key, value in bindings.items()), 'resolved_candidate')
        resolution = intent['resolution']
        need(isinstance(resolution, dict) and set(resolution) == {'kind', 'at', 'acceptedETag', 'acceptedSha256', 'hostReceiptSha256', 'rollbackProof'}
             and resolution['kind'] == 'rolled_back' and resolution['hostReceiptSha256'] is None
             and resolution['acceptedETag'] == view['accepted']['etag'] and resolution['acceptedSha256'] == view['accepted']['sha256'],
             'resolved_resolution')
        proof = resolution['rollbackProof']
        need(isinstance(proof, dict) and set(proof) == {'kind', 'hostRollbackBase64', 'hostRollbackSha256'}
             and proof['kind'] == 'china-rollback-proof-v1' and proof['hostRollbackSha256'] == target['rollbackSha256'], 'resolved_rollback_proof')
        raw, rollback = decode_report(proof['hostRollbackBase64'])
        need(sha(raw) == target['rollbackSha256'] and rollback.get('version') == 1 and rollback.get('kind') == 'china-host-rollback-v1'
             and rollback.get('nonce') == intent['nonce'] and rollback.get('release') == target['runtimeSha']
             and all(rollback.get(value) == candidate[key] for key, value in bindings.items() if key != 'runtimeSha')
             and rollback.get('sourceDescriptorSha256') == candidate['sourceDescriptorSha256']
             and rollback.get('previousAcceptedETag') == intent['previous']['etag']
             and rollback.get('previousAcceptedStateSha256') == intent['previous']['sha256']
             and rollback.get('retainedRuntimeSha') == RETAINED and rollback.get('retainedRunning') is True
             and rollback.get('ingressRestored') is True and rollback.get('candidateRemoved') is True, 'resolved_rollback_binding')
        lease = checked_observation(authority['lease'])
        need(set(lease) == {'version', 'kind', 'market', 'epoch', 'owner', 'nonce', 'status', 'acquiredAt', 'expiresAt', 'releasedAt'}
             and lease['version'] == 1 and lease['kind'] == 'china-market-lease-v1' and lease['market'] == 'china'
             and type(lease['epoch']) is int and lease['epoch'] > 0 and lease['status'] == 'held' and lease['releasedAt'] is None
             and isinstance(lease['nonce'], str) and re.fullmatch(r'[a-f0-9]{32}', lease['nonce'])
             and lease['nonce'] not in {row['nonce'] for row in (*RESOLVED_CLEANUP_TARGETS, RESOLVED_CLEANUP_WITNESS)}, 'resolved_lease')
        for instant in (lease['acquiredAt'], lease['expiresAt']):
            need(isinstance(instant, str) and re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z', instant), 'resolved_lease')
        acquired = datetime.datetime.fromisoformat(lease['acquiredAt'].replace('Z', '+00:00')).timestamp()
        self.deadline = datetime.datetime.fromisoformat(lease['expiresAt'].replace('Z', '+00:00')).timestamp()
        need(acquired <= time.time() < self.deadline <= acquired + 2 * 60 * 60, 'resolved_lease_expired')

    @staticmethod
    def directory_identity(folder):
        private_directory(folder)
        info = folder.stat()
        return info.st_dev, info.st_ino, info.st_mode, info.st_uid

    @staticmethod
    def location(directory, name):
        return (directory if name in {'image.tar', 'regcloud-performance-gate.py', 'accepted-speed-baseline.json', 'acceptance.json'}
                else directory / 'generation') / name

    @staticmethod
    def disk_free_bytes():
        disk = os.statvfs(BASE)
        value = disk.f_bavail * disk.f_frsize
        need(type(value) is int and 0 <= value <= 9007199254740991, 'resolved_disk_capacity')
        return value

    def prepare(self):
        self.cuts, self.directories, self.proofs, self.kept, self.pending, self.absent = [], {}, {}, {}, {}, set()
        # A bind alias of /opt/avtocena, /opt or / still contains the protected
        # cuts even though its source path is outside BASE. Ancestors need only
        # stable directory identities; they need not have private permissions.
        self.mount_ancestors = {}
        for folder in BASE.parents:
            info = folder.stat()
            need(stat.S_ISDIR(info.st_mode), 'resolved_directory_changed')
            self.mount_ancestors[folder] = (info.st_dev, info.st_ino)
        for binding in (RESOLVED_CLEANUP_WITNESS, *RESOLVED_CLEANUP_TARGETS):
            directory = BASE / binding['runtimeSha'] / 'china-next' / binding['nonce']
            for folder in (BASE, directory.parent.parent, directory.parent, directory, directory / 'generation'):
                identity = self.directory_identity(folder)
                need(folder not in self.directories or self.directories[folder] == identity, 'resolved_directory_changed')
                self.directories[folder] = identity
            plan, plan_raw = diagnosis_json(directory / 'PLAN.json')
            rollback, rollback_raw = diagnosis_json(directory / 'ROLLED_BACK.json')
            need(sha(plan_raw) == binding['planSha256'] and sha(rollback_raw) == binding['rollbackSha256'], 'resolved_proof_hash')
            validate_plan(plan)
            need(not generation_update(plan) and all(plan.get(key) == value for key, value in binding.items()
                 if key not in ('planSha256', 'rollbackSha256')), 'resolved_plan')
            rollback_bindings = {'nonce': 'nonce', 'release': 'runtimeSha', 'pricingRuntimeSha': 'pricingRuntimeSha',
                'generationId': 'generationId', 'generationManifestSha256': 'generationManifestSha256',
                'privateGenerationReceiptSha256': 'privateGenerationReceiptSha256', 'sourceDescriptorSha256': 'sourceDescriptorSha256',
                'imageId': 'imageId', 'previousAcceptedETag': 'previousAcceptedETag', 'previousAcceptedStateSha256': 'previousAcceptedStateSha256'}
            need(rollback.get('version') == 1 and rollback.get('kind') == 'china-host-rollback-v1'
                 and all(rollback.get(left) == plan.get(right) for left, right in rollback_bindings.items())
                 and rollback.get('retainedRuntimeSha') == RETAINED and rollback.get('retainedRunning') is True
                 and rollback.get('candidateRemoved') is True and rollback.get('ingressRestored') is True
                 and re.fullmatch(r'[a-f0-9]{64}', rollback.get('retainedContainerId', ''))
                 and re.fullmatch(r'sha256:[a-f0-9]{64}', rollback.get('retainedImageId', '')), 'resolved_rollback')
            for name, raw in (('PLAN.json', plan_raw), ('ROLLED_BACK.json', rollback_raw)):
                self.proofs[directory / name] = (reuse_file_identity(directory / name), raw)
            self.cuts.append((directory, plan, rollback))
        view = self.authority['publicationState']
        witness_plan = self.cuts[0][1]
        intent = view['intent']['value']
        for _, plan, _ in self.cuts:
            need(plan['previousAcceptedETag'] == intent['previous']['etag'] and
                 plan['previousAcceptedStateSha256'] == intent['previous']['sha256'], 'resolved_witness_predecessor')
        need(self.proofs[self.cuts[0][0] / 'ROLLED_BACK.json'][1] ==
             base64.b64decode(intent['resolution']['rollbackProof']['hostRollbackBase64']), 'resolved_local_rollback')
        need(all(plan['sourceDescriptorSha256'] == witness_plan['sourceDescriptorSha256'] for _, plan, _ in self.cuts)
             and intent['candidate']['sourceDescriptorSha256'] == witness_plan['sourceDescriptorSha256'], 'resolved_source_binding')
        generation_reference({**intent['candidate'], 'runtimeSha': RESOLVED_CLEANUP_WITNESS['runtimeSha']}, RESOLVED_CLEANUP_WITNESS['nonce'])
        retained_receipt = self.cuts[0][2]
        regular(CONFIG, 1024 * 1024)
        self.ingress = CONFIG.read_bytes()
        retained = docker('GET', '/containers/' + retained_receipt['retainedContainerId'] + '/json')
        retained_env = env_map(retained)
        need(retained['Id'] == retained_receipt['retainedContainerId'] and retained['Image'] == retained_receipt['retainedImageId']
             and retained['State']['Running'] is True and retained_env.get('AVTOCENA_RELEASE_SHA') == RETAINED
             and retained_env.get('AVTOCENA_CALCULATION_VERSION') == CALCULATION
             and any(str(binding.get('HostPort', '')) == str(backend(self.ingress)) for ports in
                 (retained.get('HostConfig', {}).get('PortBindings') or {}).values() for binding in ports), 'resolved_retained')
        self.retained_id, self.retained_identity = retained['Id'], protected_identity(retained)
        need(all(rollback['retainedContainerId'] == retained['Id'] and rollback['retainedImageId'] == retained['Image']
                 for _, _, rollback in self.cuts), 'resolved_retained_proofs')
        self.ordered_files = []
        for index, (directory, plan, _) in enumerate(self.cuts):
            descriptors = {row['name']: row for row in plan['files']}
            if index:
                need(sum(descriptors[name]['bytes'] for name in FAILED_UPLOAD_BULK_FILES) == RESOLVED_CLEANUP_BULK_BYTES[index - 1],
                     'resolved_bulk_bytes')
                self.ordered_files.extend((self.location(directory, name), descriptors[name]) for name in FAILED_UPLOAD_BULK_FILES)
            for descriptor in plan['files']:
                filename = self.location(directory, descriptor['name'])
                target = index > 0 and descriptor['name'] in FAILED_UPLOAD_BULK_FILES
                try:
                    identity = reuse_file_identity(filename)
                except FileNotFoundError:
                    need(target, 'resolved_protected_missing')
                    self.absent.add(filename)
                    continue
                need(identity[2] == descriptor['bytes'], 'resolved_file_size')
                (self.pending if target else self.kept)[filename] = (identity, descriptor)
        self.initial_absent = len(self.absent)
        self.absent_bytes = sum(descriptor['bytes'] for filename, descriptor in self.ordered_files if filename in self.absent)
        self.fence()
        # Hash all 11 witness files and all surviving target files before the
        # first unlink. Subsequent fences preserve their inode/time identities.
        for files in (self.kept, self.pending):
            for filename, (identity, descriptor) in files.items():
                self.fence()
                need(file_sha(filename) == descriptor['sha256'] and reuse_file_identity(filename) == identity, 'resolved_file_hash')
        self.fence()
        self.free_before = self.disk_free_bytes()

    def fence(self):
        self.check_authority(self.authority)
        regular(CONFIG, 1024 * 1024)
        need(CONFIG.read_bytes() == self.ingress, 'ingress_changed')
        need(protected_identity(docker('GET', '/containers/' + self.retained_id + '/json')) == self.retained_identity, 'resolved_retained_changed')
        health(backend(self.ingress), RETAINED)
        for directory, expected in self.directories.items():
            need(self.directory_identity(directory) == expected, 'resolved_directory_changed')
        for directory, expected in self.mount_ancestors.items():
            info = directory.stat()
            need(stat.S_ISDIR(info.st_mode) and (info.st_dev, info.st_ino) == expected, 'resolved_directory_changed')
        identities = []
        for filename, (identity, raw) in self.proofs.items():
            need(reuse_file_identity(filename) == identity and diagnosis_json(filename)[1] == raw, 'resolved_proof_changed')
            identities.append(identity[:2])
        for files in (self.kept, self.pending):
            for filename, (identity, _) in files.items():
                need(reuse_file_identity(filename) == identity, 'resolved_file_changed')
                identities.append(identity[:2])
        need(len(identities) == len(set(identities)), 'resolved_inode_alias')
        need(all(not os.path.lexists(filename) for filename in self.absent), 'resolved_file_appeared')
        for directory, _, _ in self.cuts:
            need(not os.path.lexists(directory / 'ACCEPTED.json') and not os.path.lexists(directory / 'ACCEPTED.pending'), 'resolved_accepted_file')
        witness = RESOLVED_CLEANUP_WITNESS
        image = docker('GET', '/images/' + witness['imageId'] + '/json')
        need(image.get('Id') == witness['imageId'] and image.get('Os') == 'linux' and image.get('Architecture') == 'amd64'
             and image.get('Config', {}).get('Labels', {}).get('org.opencontainers.image.revision') == witness['runtimeSha'], 'resolved_witness_image')
        rows = docker('GET', '/containers/json?all=1')
        need(isinstance(rows, list) and len(rows) <= 1024, 'resolved_containers')
        scopes = [directory for directory, _, _ in self.cuts]
        scope_ids = {self.directories[scope][:2] for scope in scopes}
        watched_ids = (set(identities) | {identity[:2] for identity in self.directories.values()}
                       | set(self.mount_ancestors.values()))
        nonces = {row['nonce'] for row in (witness, *RESOLVED_CLEANUP_TARGETS)}
        for item in rows:
            need(isinstance(item, dict) and isinstance(item.get('Id'), str) and re.fullmatch(r'[a-f0-9]{64}', item['Id']), 'resolved_containers')
            row = docker('GET', '/containers/' + item['Id'] + '/json')
            need(row.get('Config', {}).get('Labels', {}).get('avtocena.china.nonce') not in nonces, 'resolved_candidate_exists')
            need(isinstance(row.get('Mounts'), list), 'resolved_mounts')
            for mount in row['Mounts']:
                source = mount.get('Source')
                if not source:
                    continue
                need(isinstance(source, str) and Path(source).is_absolute(), 'resolved_mount_path')
                mounted = Path(source).resolve()
                need(all(mounted != scope and mounted not in scope.parents and scope not in mounted.parents for scope in scopes),
                     'resolved_files_mounted')
                info = mounted.stat()
                need((info.st_dev, info.st_ino) not in watched_ids, 'resolved_mount_inode_alias')
                for parent in mounted.parents:
                    info = parent.stat()
                    need((info.st_dev, info.st_ino) not in scope_ids, 'resolved_mount_inode_alias')
        need(CONFIG.read_bytes() == self.ingress, 'ingress_changed')

    def prepared(self):
        return {'version': 1, 'kind': 'china-resolved-cleanup-prepared-v1', 'prepared': True,
                'liveRuntimeSha': RETAINED, 'protectedFailedAttempt': dict(RESOLVED_CLEANUP_WITNESS), 'protectedFilesVerified': 11,
                'targetFailedAttempts': [dict(row) for row in RESOLVED_CLEANUP_TARGETS],
                'targetFileBytes': [descriptor['bytes'] for _, descriptor in self.ordered_files],
                'alreadyAbsentFiles': self.initial_absent, 'alreadyAbsentBytes': self.absent_bytes}

    def step(self, params):
        need(isinstance(params, dict) and set(params) == {'action', 'authority', 'index'} and params['action'] == 'unlink'
             and type(params['index']) is int and params['index'] == self.next_index < 8 and not self.finished, 'resolved_step')
        self.check_authority(params['authority'])
        self.fence()
        filename, descriptor = self.ordered_files[self.next_index]
        deleted = filename in self.pending
        if deleted:
            identity, _ = self.pending[filename]
            parent_fd = os.open(filename.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC)
            try:
                parent = os.fstat(parent_fd)
                need((parent.st_dev, parent.st_ino) == self.directories[filename.parent][:2], 'resolved_directory_changed')
                info = os.stat(filename.name, dir_fd=parent_fd, follow_symlinks=False)
                need(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and stat.S_IMODE(info.st_mode) == 0o400
                     and (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns) == identity, 'resolved_file_changed')
                need(time.time() < self.deadline, 'resolved_lease_expired')
                os.unlink(filename.name, dir_fd=parent_fd)
                os.fsync(parent_fd)
            finally:
                os.close(parent_fd)
            need(not os.path.lexists(filename), 'resolved_file_still_present')
            del self.pending[filename]
            self.absent.add(filename)
            self.deleted += 1
            self.logical_bytes += descriptor['bytes']
        self.next_index += 1
        self.fence()
        return {'version': 1, 'kind': 'china-resolved-cleanup-step-v1', 'index': params['index'],
                'deleted': deleted, 'alreadyAbsent': not deleted, 'logicalBytesUnlinked': descriptor['bytes'] if deleted else 0}

    def finish(self, params):
        need(isinstance(params, dict) and set(params) == {'action', 'authority'} and params['action'] == 'finish'
             and self.next_index == 8 and not self.pending and not self.finished, 'resolved_finish')
        self.check_authority(params['authority'])
        self.fence()
        # Also persist directory metadata after a resumed, already-absent unlink.
        for directory, _, _ in self.cuts[1:]:
            for folder in (directory, directory / 'generation'):
                fd = os.open(folder, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC)
                try:
                    info = os.fstat(fd)
                    need((info.st_dev, info.st_ino) == self.directories[folder][:2], 'resolved_directory_changed')
                    os.fsync(fd)
                finally:
                    os.close(fd)
        self.fence()
        self.finished = True
        return {'version': 1, 'kind': 'china-resolved-failed-upload-prune-v1', 'phase': 'after-resolved-rollback', 'completed': True,
                'liveRuntimeSha': RETAINED, 'protectedFailedAttempt': dict(RESOLVED_CLEANUP_WITNESS), 'protectedFilesVerified': 11,
                'targetFailedAttempts': [dict(row) for row in RESOLVED_CLEANUP_TARGETS],
                'filesDeleted': self.deleted, 'logicalBytesUnlinked': self.logical_bytes,
                'alreadyAbsentFiles': self.initial_absent, 'alreadyAbsentBytes': self.absent_bytes,
                'diskFreeBytesBefore': self.free_before, 'diskFreeBytesAfter': self.disk_free_bytes(),
                'retiredContainers': 0, 'imagesDeleted': 0, 'directoriesDeleted': 0,
                'privateGenerationDeletes': 0, 'acceptedStateWrites': 0, 'intentStateWrites': 0}

    def close(self):
        if self.lock is not None:
            os.close(self.lock)
            self.lock = None


def reuse_file_identity(filename):
    info = regular(filename)
    need(stat.S_IMODE(info.st_mode) == 0o400, 'reuse_file_permissions')
    return (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns)


def reuse_copy_file(source, target, descriptor, identity):
    """A new private inode, never a hard link, with verified source and readback.
    Only this invocation's incomplete new file is removed on a copy failure."""
    need(reuse_file_identity(source) == identity, 'reuse_source_changed')
    source_fd = os.open(source, os.O_RDONLY | os.O_NOFOLLOW)
    target_fd = None
    created = False
    try:
        source_stat = os.fstat(source_fd)
        need((source_stat.st_dev, source_stat.st_ino, source_stat.st_size,
              source_stat.st_mtime_ns, source_stat.st_ctime_ns) == identity, 'reuse_source_changed')
        target_fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o400)
        created = True
        digest = hashlib.sha256()
        total = 0
        with os.fdopen(target_fd, 'wb') as output:
            target_fd = None
            while True:
                block = os.read(source_fd, 1024 * 1024)
                if not block:
                    break
                total += len(block)
                need(total <= descriptor['bytes'], 'reuse_copy_size')
                digest.update(block)
                output.write(block)
            output.flush()
            os.fsync(output.fileno())
        need(total == descriptor['bytes'] and digest.hexdigest() == descriptor['sha256'], 'reuse_copy_hash')
        need(reuse_file_identity(source) == identity, 'reuse_source_changed')
        copied = reuse_file_identity(target)
        need(copied[:2] != identity[:2] and copied[2] == descriptor['bytes'] and
             file_sha(target) == descriptor['sha256'] and reuse_file_identity(target) == copied, 'reuse_copy_readback')
    except BaseException:
        if target_fd is not None:
            os.close(target_fd)
        # The caller supplies an absent path below its newly created private
        # nonce. Existing files are never unlinked by this helper.
        if created and target.exists():
            regular(target)
            target.unlink()
        raise
    finally:
        os.close(source_fd)


def resume_failed_upload(params):
    """Copy one pinned, fully rolled-back first release into a fresh nonce.
    The installed image is reused; all publication gates remain in Host.start
    and its existing methods. No original byte, receipt or container is changed."""
    need(isinstance(params, dict) and set(params) == {'source', 'nonce', 'controllerSha',
         'previousAcceptedETag', 'previousAcceptedStateSha256'}, 'reuse_parameters')
    source = params.get('source')
    need(isinstance(source, dict) and set(source) == {'runtimeSha', 'nonce', 'planSha256', 'rollbackSha256'} and
         re.fullmatch(r'[a-f0-9]{40}', source.get('runtimeSha', '')) and
         re.fullmatch(r'[a-f0-9]{32}', source.get('nonce', '')) and
         all(re.fullmatch(r'[a-f0-9]{64}', source.get(key, '')) for key in ('planSha256', 'rollbackSha256')) and
         re.fullmatch(r'[a-f0-9]{32}', params.get('nonce', '')) and params['nonce'] != source['nonce'] and
         re.fullmatch(r'[a-f0-9]{40}', params.get('controllerSha', '')), 'reuse_identity')
    old_directory = BASE / source['runtimeSha'] / 'china-next' / source['nonce']
    for directory in (BASE, old_directory.parent.parent, old_directory.parent, old_directory, old_directory / 'generation'):
        private_directory(directory)
    old_plan, old_plan_raw = diagnosis_json(old_directory / 'PLAN.json')
    validate_plan(old_plan)
    need(not generation_update(old_plan) and old_plan['runtimeSha'] == source['runtimeSha'] and
         old_plan['nonce'] == source['nonce'] and sha(old_plan_raw) == source['planSha256'], 'reuse_plan')
    need(not (old_directory / 'ACCEPTED.json').exists() and not (old_directory / 'ACCEPTED.pending').exists(), 'reuse_accepted')
    rollback, rollback_raw = diagnosis_json(old_directory / 'ROLLED_BACK.json')
    bindings = {'nonce': 'nonce', 'release': 'runtimeSha', 'pricingRuntimeSha': 'pricingRuntimeSha', 'imageId': 'imageId',
                'generationId': 'generationId', 'generationManifestSha256': 'generationManifestSha256',
                'privateGenerationReceiptSha256': 'privateGenerationReceiptSha256', 'sourceDescriptorSha256': 'sourceDescriptorSha256'}
    need(sha(rollback_raw) == source['rollbackSha256'] and rollback.get('version') == 1 and
         rollback.get('kind') == 'china-host-rollback-v1' and all(rollback.get(left) == old_plan[right] for left, right in bindings.items()) and
         rollback.get('candidateRemoved') is True and rollback.get('ingressRestored') is True and
         rollback.get('retainedRunning') is True and rollback.get('retainedRuntimeSha') == RETAINED and
         re.fullmatch(r'[a-f0-9]{64}', rollback.get('retainedContainerId', '')) and
         re.fullmatch(r'sha256:[a-f0-9]{64}', rollback.get('retainedImageId', '')), 'reuse_rollback')
    need(all(params[key] == old_plan.get(key) for key in ('previousAcceptedETag', 'previousAcceptedStateSha256')),
         'reuse_state_changed')
    plan = {**copy.deepcopy(old_plan), 'nonce': params['nonce'], 'controllerSha': params['controllerSha'], 'reuseSource': dict(source)}
    validate_plan(plan)
    directory = old_directory.parent / plan['nonce']
    generation_names = {'GENERATION.json', 'details.sqlite', 'query.sqlite', 'FILTER_SEMANTICS.json',
                        'FX_RECEIPT.json', 'RECONCILIATION.json', 'DISPOSITIONS.ndjson'}
    source_path = lambda name: (old_directory / 'generation' if name in generation_names else old_directory) / name
    target_path = lambda name: (directory / 'generation' if name in generation_names else directory) / name
    identities = {row['name']: reuse_file_identity(source_path(row['name'])) for row in plan['files']}
    need(all(identities[row['name']][2] == row['bytes'] for row in plan['files']), 'reuse_source_size')
    total_bytes = sum(row['bytes'] for row in plan['files'])
    copy_proof = {'version': 1, 'kind': 'china-host-local-reuse-v1', 'source': source,
                  'planSha256': sha(json_bytes(plan)), 'copiedFiles': len(plan['files']), 'copiedBytes': total_bytes}
    lock = reuse_lock()
    host = None
    try:
        regular(CONFIG, 1024 * 1024)
        ingress = CONFIG.read_bytes()
        retained = docker('GET', '/containers/' + rollback['retainedContainerId'] + '/json')
        retained_identity = protected_identity(retained)
        retained_raw_mounts = copy.deepcopy(retained['Mounts'])
        mount_order_variations = 0
        retained_env = env_map(retained)
        need(retained['Image'] == rollback['retainedImageId'] and retained['State']['Running'] is True and
             retained_env.get('AVTOCENA_RELEASE_SHA') == RETAINED and retained_env.get('AVTOCENA_CALCULATION_VERSION') == CALCULATION and
             any(str(binding.get('HostPort', '')) == str(backend(ingress)) for bindings in
                 (retained.get('HostConfig', {}).get('PortBindings') or {}).values() for binding in bindings), 'reuse_retained')
        image = docker('GET', '/images/' + plan['imageId'] + '/json')
        need(image.get('Id') == plan['imageId'] and image.get('Os') == 'linux' and image.get('Architecture') == 'amd64' and
             image.get('Config', {}).get('Labels', {}).get('org.opencontainers.image.revision') == plan['runtimeSha'], 'reuse_image')
        def fence():
            nonlocal mount_order_variations
            current = docker('GET', '/containers/' + retained['Id'] + '/json')
            mount_order_variations += int(retained_snapshot_guard(ingress, CONFIG.read_bytes(), retained_identity,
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
        if scope == GEORGIA_LOCAL_CODE_SCOPE and georgia_gallery_identity(self.plan):
            required_code_files=GEORGIA_GALLERY_CODE_FILES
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
             all(image.get(key) == self.plan[key] for key in ('runtimeSha', 'pricingRuntimeSha', 'runtimeTree',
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
            need(generation['calculationVersion'] == previous_generation.get('calculationVersion') ==
                 env.get('AVTOCENA_BUILD_CALCULATION_VERSION'), 'data_only_calculation_version')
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
        self.functional_passed = True
        return {'functionalPassed': True, 'cases': checked, **({'korea':korea_check} if korea_check is not None else {}),
                **({'uae':uae_check} if uae_check is not None else {}), **({'green':green_check} if green_check is not None else {}), **({'georgia':georgia_check} if georgia_check is not None else {})}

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
        if japan_observed_timing(self.plan) or korea_observed_timing(self.plan) or uae_observed_timing(self.plan) or green_observed_timing(self.plan) or georgia_observed_timing(self.plan):
            # Owner-authorized Japan policy: measure actual health, without
            # replaying unrelated home/China latency benchmarks. Readiness and
            # the immutable retained-data oracle remain functional gates.
            need(self.functional_passed, 'timing_before_functional')
            started = time.monotonic()
            health(self.port, self.plan['runtimeSha'])
            report = {'version': 1, 'kind': 'georgia-server-timing-observation-v1' if georgia_observed_timing(self.plan) else 'green-server-timing-observation-v1' if green_observed_timing(self.plan) else 'uae-server-timing-observation-v1' if uae_observed_timing(self.plan) else 'korea-server-timing-observation-v1' if korea_observed_timing(self.plan) else 'japan-server-timing-observation-v1',
                      'release': self.plan['runtimeSha'], 'nonce': self.plan['nonce'],
                      'timingPolicy': GEORGIA_LOCAL_TIMING_POLICY if georgia_observed_timing(self.plan) else GREEN_LOCAL_TIMING_POLICY if green_observed_timing(self.plan) else UAE_LOCAL_TIMING_POLICY if uae_observed_timing(self.plan) else KOREA_LOCAL_TIMING_POLICY if korea_observed_timing(self.plan) else JAPAN_OBSERVED_TIMING_POLICY, 'speedGateRequired': False,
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

    def switch(self):
        if japan_observed_timing(self.plan) or korea_observed_timing(self.plan) or uae_observed_timing(self.plan) or green_observed_timing(self.plan) or georgia_observed_timing(self.plan):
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
        if japan_observed_timing(self.plan) or korea_observed_timing(self.plan) or uae_observed_timing(self.plan) or green_observed_timing(self.plan) or georgia_observed_timing(self.plan):
            need(self.switched and self.functional_passed and self.timing_observed and not self.accepted, 'accept_before_switch')
        else:
            need(self.switched and self.functional_passed and self.speed_passed and not self.accepted, 'accept_before_switch')
        need(self.verdict_deadline is not None and time.monotonic() <= self.verdict_deadline, 'browser_deadline')
        self.verify_candidate()
        need(verdict.get('release') == self.plan['runtimeSha'] and verdict.get('nonce') == self.plan['nonce'] and
             verdict.get('countAcceptance') == self.plan.get('countAcceptance') and
             ('countAcceptance' in verdict) == ('countAcceptance' in self.plan) and
             verdict.get('passed') is True and verdict.get('functionalPassed') is True and
             (georgia_timing_fields(verdict) if georgia_observed_timing(self.plan) else green_timing_fields(verdict) if green_observed_timing(self.plan) else uae_timing_fields(verdict) if uae_observed_timing(self.plan) else korea_timing_fields(verdict) if korea_observed_timing(self.plan) else observed_timing_fields(verdict) if japan_observed_timing(self.plan) else verdict.get('speedPassed') is True) and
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
        georgia = georgia_observed_timing(self.plan)
        green = green_observed_timing(self.plan)
        observed = japan_observed_timing(self.plan)
        mini_related_count = japan_mini_related_count_plan(self.plan)
        social_preview = selection_social_preview_family_host_plan(self.plan)
        timing_bound = georgia_live_passed(speed,self.plan,file_sha(self.directory / 'acceptance.json'),read_georgia_generation_manifest(self.plan['georgiaTarget'])['rows']) if georgia else green_live_passed(speed,self.plan,file_sha(self.directory / 'acceptance.json'),read_green_generation_manifest(self.plan['greenTarget'])['rows']) if green else uae_live_passed(speed,self.plan,file_sha(self.directory / 'acceptance.json')) if uae else korea_live_passed(speed,self.plan,file_sha(self.directory / 'acceptance.json')) if korea else (observed_timing_fields(speed) and speed.get('kind') ==
                        ('japan-mini-related-count-live-v1' if mini_related_count or social_preview else 'catalog-japan-browser-v1')
                        and speed.get('nonce') == self.plan['nonce']) if observed else \
            (speed.get('browserPassed') is True and speed.get('speedGuard', {}).get('passed') is True)
        need(speed.get('release') == self.plan['runtimeSha'] and speed.get('passed') is True and timing_bound and
             all(value.get('countAcceptance') == self.plan.get('countAcceptance') and
                 ('countAcceptance' in value) == ('countAcceptance' in self.plan) for value in (speed, details)) and
             details.get('kind') == ('georgia-code-browser-details-v1' if georgia else 'green-code-browser-details-v1' if green else 'uae-code-browser-details-v1' if uae else 'korea-code-browser-details-v1' if korea else 'japan-code-browser-details-v1' if observed else 'china-browser-details-v1') and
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
        if code_update(self.plan) and code_scope(self.plan) in (CRM_JAPAN_PHOTO_CODE_SCOPE, JAPAN_PAGINATION_CODE_SCOPE, JAPAN_STABILITY_CODE_SCOPE):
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
        if not mini_related_count and not social_preview and code_update(self.plan) and code_scope(self.plan) in (JAPAN_CODE_SCOPE, JAPAN_COMPLETION_CODE_SCOPE, JAPAN_COMPLETION_V2_CODE_SCOPE, JAPAN_USABILITY_CODE_SCOPE, JAPAN_PAGINATION_CODE_SCOPE, JAPAN_STABILITY_CODE_SCOPE):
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
        """Remove only this never-accepted code attempt's verified local copies.

        The caller still owns the runtime lock and has restored the retained
        application. Historical proofs, manifests, images in Docker and every
        current/rollback deployment are preserved. This is not a general GC.
        """
        need(code_update(self.plan) and not self.accepted and not self.switched and self.candidate is None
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
        result = {'version': 1, 'kind': 'china-failed-code-bulk-cleanup-v1', 'runtimeSha': plan['runtimeSha'],
                  'nonce': plan['nonce'], 'planSha256': sha(plan_raw), 'rollbackSha256': sha(rollback_raw),
                  'filesDeleted': deleted, 'logicalBytesDeleted': freed, 'completed': True,
                  'imagesDeleted': 0, 'directoriesDeleted': 0, 'protectedDeploymentsPreserved': True}
        receipt = self.directory / 'FAILED_CODE_CLEANUP.json'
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
            if code_update(self.plan):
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
                elif method == 'speed':
                    value = host.speed()
                elif method == 'switch':
                    value = host.switch()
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
            emit({'kind': 'result', 'id': identity, 'value': value})
    except BaseException as error:
        # A transport failure may send TERM/HUP immediately after this error.
        # Rollback must finish even when the controller has already gone away.
        signal.setitimer(signal.ITIMER_REAL, 0)
        for cancellation in (signal.SIGTERM, signal.SIGHUP, signal.SIGALRM):
            signal.signal(cancellation, signal.SIG_IGN)
        code = str(error) if isinstance(error, ReleaseError) else 'china_host_operation_failed'
        try:
            reply = {'kind': 'error', 'id': locals().get('identity'), 'code': code}
            if locals().get('method') == 'retire_terminal_app_image':
                reply['appImageCleanup'] = image_cleanup.pending() if image_cleanup is not None else {
                    'version': 1, 'kind': 'china-terminal-app-image-cleanup-v1', 'completed': False,
                    'status': 'pending', 'uncertain': False, 'errorCode': 'proof_invalid'}
            if host is not None and hasattr(host, 'startup_report'):
                reply['startup'] = host.startup_report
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


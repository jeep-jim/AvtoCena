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


CODE_SCOPE_FILES = {EUROPE_LOCAL_CODE_SCOPE: EUROPE_LOCAL_CODE_FILES, GEORGIA_LOCAL_CODE_SCOPE: GEORGIA_LOCAL_CODE_FILES, GREEN_LOCAL_CODE_SCOPE: GREEN_LOCAL_CODE_FILES, UAE_LOCAL_CODE_SCOPE: UAE_LOCAL_CODE_FILES, KOREA_LOCAL_CODE_SCOPE: KOREA_LOCAL_CODE_FILES, PHOTO_CODE_SCOPE: PHOTO_CODE_FILES, PHOTO_JAPAN_CODE_SCOPE: PHOTO_JAPAN_CODE_FILES,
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


def response_json(port, route, timeout=30, korea_target=None, uae_target=None, green_target=None, georgia_target=None, europe_target=None):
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
        if europe_target is not None:
            target=checked_europe_target(europe_target)
            need(response.getheader('x-avtocena-europe-generation') == target['generationId']
                 and response.getheader('x-avtocena-europe-manifest') == target['manifestSha256'], 'europe_response_generation')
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



# Europe has its own paid feed authority and preserves every installed local market.
def europe_local_binding_ready():
    proof, rows = EUROPE_LOCAL_EXACT_SOURCE_PROOF, EUROPE_LOCAL_REVIEWED_FILES
    if not (isinstance(proof, dict) and set(proof) == {'version','kind','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','manifestSha256','files'}
            and proof.get('version') == 1 and proof.get('kind') == 'catalog-europe-local-source-v1'
            and proof.get('retainedRuntime') == EUROPE_LOCAL_RETAINED and type(proof.get('files')) is int
            and proof['files'] > 0 and len(rows) == proof['files'] and len(EUROPE_LOCAL_CODE_FILES) == len(rows)
            and EUROPE_LOCAL_REQUIRED_FILES <= EUROPE_LOCAL_CODE_FILES
            and all(isinstance(proof.get(key), str) and re.fullmatch(r'[a-f0-9]{40}', proof[key]) for key in ('runtimeSha','runtimeTree'))
            and proof['runtimeSha'] not in (EUROPE_LOCAL_RETAINED, '0' * 40)
            and proof['runtimeTree'] != '0' * 40
            and isinstance(EUROPE_LOCAL_RETAINED_IMAGE,str) and re.fullmatch(r'sha256:[a-f0-9]{64}',EUROPE_LOCAL_RETAINED_IMAGE)
            and EUROPE_LOCAL_RETAINED_IMAGE != 'sha256:' + '0' * 64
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
    return [row['path'] for row in rows] == sorted(EUROPE_LOCAL_CODE_FILES) and sha(json.dumps(rows,separators=(',',':')).encode()) == proof['manifestSha256']

def europe_local_identity(plan):
    if japan_combined_identity(plan):return True
    if japan_national_identity(plan):return True
    if japan_national_initial_identity(plan):return True
    if catalog_identity_identity(plan):return True
    if japan_drive_complete_identity(plan):return True
    if japan_drive_speed_identity(plan):return True
    if catalog_awd_identity(plan):return True
    if catalog_brand_model_identity(plan):return True
    if catalog_rail_identity(plan):return True
    if catalog_recovery_identity(plan):return True
    if europe_model_search_speed_identity(plan):return True
    if europe_model_search_identity(plan) or japan_drive_page_fill_europe_identity(plan):return True
    return europe_local_binding_ready() and isinstance(plan,dict) and plan.get('codeScope') == EUROPE_LOCAL_CODE_SCOPE and \
        plan.get('retainedRuntime') == EUROPE_LOCAL_RETAINED and all(plan.get(key) == EUROPE_LOCAL_EXACT_SOURCE_PROOF[key]
            for key in ('runtimeSha','runtimeTree','runtimeDiffSha256')) and \
        plan.get('acceptancePolicy') == EUROPE_LOCAL_TIMING_POLICY and 'countAcceptance' not in plan

def europe_local_plan(plan):
    if japan_recovery_identity(plan):return japan_recovery_plan(plan)
    if japan_first_results_identity(plan):return japan_first_results_plan(plan)
    if japan_lifecycle_identity(plan):return japan_lifecycle_plan(plan)
    if japan_national_successor_identity(plan):return japan_national_successor_plan(plan)
    if japan_national_identity(plan):return japan_national_plan(plan)
    if japan_national_initial_identity(plan):return japan_national_initial_plan(plan)
    if catalog_identity_identity(plan):return catalog_identity_plan(plan)
    if japan_drive_complete_identity(plan):return japan_drive_complete_plan(plan)
    if japan_drive_speed_identity(plan):return japan_drive_speed_plan(plan)
    if catalog_awd_identity(plan):return catalog_awd_plan(plan)
    if catalog_brand_model_identity(plan):return catalog_brand_model_plan(plan)
    if catalog_rail_identity(plan):return catalog_rail_plan(plan)
    if catalog_recovery_identity(plan):return catalog_recovery_plan(plan)
    if europe_model_search_speed_identity(plan):return europe_model_search_speed_plan(plan)
    if europe_model_search_identity(plan):return europe_model_search_plan(plan)
    if japan_drive_page_fill_europe_identity(plan):return japan_drive_page_fill_europe_plan(plan)
    return europe_local_identity(plan) and isinstance(plan.get('runtimeFiles'),list) and \
        len(plan['runtimeFiles']) == len(EUROPE_LOCAL_CODE_FILES) and all(isinstance(name,str) for name in plan['runtimeFiles']) and \
        set(plan['runtimeFiles']) == EUROPE_LOCAL_CODE_FILES

def europe_observed_timing(plan):
    return code_update(plan) and not japan_combined_identity(plan) and europe_local_identity(plan)

def europe_timing_fields(value):
    return isinstance(value,dict) and value.get('timingPolicy') == EUROPE_LOCAL_TIMING_POLICY and \
        value.get('speedGateRequired') is False and 'speedPassed' in value and value['speedPassed'] is None and \
        value.get('timingObserved') is True

def checked_europe_target(value):
    need(isinstance(value,dict) and set(value) == {'generationId','manifestSha256'} and
         isinstance(value.get('generationId'),str) and re.fullmatch(r'gen_europe_[1-9][0-9]*_[1-9][0-9]*',value['generationId']) and
         isinstance(value.get('manifestSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['manifestSha256']), 'europe_target')
    return dict(value)

def read_europe_generation_manifest(target, *, verify_files=False):
    target=checked_europe_target(target)
    for directory in (EUROPE_LOCAL_ROOT,EUROPE_LOCAL_ROOT / 'generations',EUROPE_LOCAL_ROOT / 'generations' / target['generationId']):
        info=directory.lstat()
        need(stat.S_ISDIR(info.st_mode) and not stat.S_ISLNK(info.st_mode) and directory.resolve() == directory
             and info.st_uid == 0 and stat.S_IMODE(info.st_mode) in (0o555,0o755), 'europe_directory')
    directory=EUROPE_LOCAL_ROOT / 'generations' / target['generationId']
    manifest_file=directory / 'GENERATION.json';info=regular(manifest_file,1024*1024)
    need(stat.S_IMODE(info.st_mode) in (0o400,0o444) and info.st_size > 0,'europe_manifest_file')
    raw=manifest_file.read_bytes();manifest=json.loads(raw)
    need(isinstance(manifest,dict) and sha(raw) == target['manifestSha256'] and manifest.get('version') == 1
         and manifest.get('kind') == 'europe-local-generation-v1' and manifest.get('market') == 'europe'
         and manifest.get('schemaVersion') == 1 and manifest.get('generationId') == target['generationId']
         and 'minimumYear' in manifest and manifest['minimumYear'] is None
         and type(manifest.get('rows')) is int and 0 < manifest['rows'] <= 9007199254740991
         and type(manifest.get('sourceRows')) is int and manifest['rows'] <= manifest['sourceRows'] <= 9007199254740991,
         'europe_manifest')
    source=manifest.get('source');identity=source.get('identity') if isinstance(source,dict) else None
    need(isinstance(identity,dict) and set(identity) == {'version','market','provider','runId','attempt','producerSha','scope','scopeSha256'}
         and identity.get('version') == 2 and identity.get('provider') == 'auto_api_mobilede' and identity.get('market') == 'europe'
         and identity.get('scope') == {'platform':'mobilede','endpoint':'offers'}
         and identity.get('scopeSha256') == '2a138a1b8919ca5651d7d95f6e765dea158acf5319a2fd6ee4c3508980daa2b8'
         and all(isinstance(identity.get(key),str) and re.fullmatch(r'[1-9][0-9]*',identity[key])
             and int(identity[key]) <= 9007199254740991 for key in ('runId','attempt'))
         and isinstance(identity.get('producerSha'),str) and re.fullmatch(r'[a-f0-9]{40}',identity['producerSha'])
         and identity['producerSha'] != '0' * 40
         and source.get('sourceRoot') == 'catalog/market-rebuild/v1/europe/runs/'+identity['runId']+'/'+identity['attempt']+'/source/'
         and isinstance(source.get('receiptSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',source['receiptSha256']), 'europe_source')
    reconciliation=manifest.get('reconciliation')
    need(isinstance(reconciliation,dict) and reconciliation.get('kind') == 'europe-generation-reconciliation-v1'
         and reconciliation.get('generationId') == target['generationId'] and reconciliation.get('market') == 'europe'
         and 'minimumYear' in reconciliation and reconciliation['minimumYear'] is None
         and reconciliation.get('sourceComplete') is True and reconciliation.get('allInputRowsAccountedFor') is True
         and reconciliation.get('sourceRows') == manifest['sourceRows'] and reconciliation.get('admittedRows') == manifest['rows'],
         'europe_reconciliation')
    expected={'details':'details.sqlite','semantics':'FILTER_SEMANTICS.json','fx':'FX_RECEIPT.json','context':'RUNTIME_CONTEXT.json',
              'source':'SOURCE.json','dispositions':'DISPOSITIONS.ndjson','reconciliation':'RECONCILIATION.json'}
    files=manifest.get('files');query=manifest.get('queryIndex')
    need(isinstance(files,dict) and set(files) == set(expected) and isinstance(query,dict)
         and query.get('kind') == 'europe-query-index-v1' and query.get('rows') == manifest['rows']
         and query.get('binding',{}).get('market') == 'europe' and query.get('binding',{}).get('generationId') == target['generationId']
         and query.get('binding',{}).get('sourceReceiptSha256') == source['receiptSha256'], 'europe_generation_files')
    descriptors=[(files[key],name) for key,name in expected.items()]+[(query.get('file'),'query.sqlite')]
    # Private source/context archives stay in REG; only serving data is installed.
    private_names={'SOURCE.json','RUNTIME_CONTEXT.json'}
    need({path.name for path in directory.iterdir()} == {'GENERATION.json','query.sqlite'} | (set(expected.values()) - private_names),
         'europe_generation_file_set')
    for row,name in descriptors:
        need(isinstance(row,dict) and set(row) == {'name','bytes','sha256'} and row.get('name') == name
             and type(row.get('bytes')) is int and 0 < row['bytes'] <= 9007199254740991
             and isinstance(row.get('sha256'),str) and re.fullmatch(r'[a-f0-9]{64}',row['sha256']), 'europe_generation_file')
        if name in private_names:continue
        path=directory / name;before=regular(path)
        need(before.st_size == row['bytes'] and stat.S_IMODE(before.st_mode) in (0o400,0o444),'europe_generation_file')
        if verify_files:
            need(file_sha(path) == row['sha256'],'europe_generation_checksum')
            after=regular(path)
            need((before.st_dev,before.st_ino,before.st_size,before.st_mtime_ns,before.st_ctime_ns) ==
                 (after.st_dev,after.st_ino,after.st_size,after.st_mtime_ns,after.st_ctime_ns),'europe_generation_file_changed')
    if verify_files:
        for name in ('query.sqlite','details.sqlite'):
            database=sqlite3.connect('file:'+str(directory / name)+'?mode=ro&immutable=1',uri=True)
            try:need(database.execute('PRAGMA quick_check').fetchone() == ('ok',),'europe_generation_integrity')
            finally:database.close()
    need(manifest_file.read_bytes() == raw,'europe_manifest_changed')
    return manifest


def read_europe_local_target(*, verify_files=False):
    # Check the immutable full data once in preflight/start. Later guards keep
    # checking exact root-owned pointer, manifest, descriptors and file metadata.
    pointer=EUROPE_LOCAL_ROOT / 'accepted.json';info=regular(pointer,4096)
    need(stat.S_IMODE(info.st_mode) in (0o400,0o600) and info.st_size > 0,'europe_pointer')
    raw=pointer.read_bytes();value=json.loads(raw)
    need(isinstance(value,dict) and set(value) == {'version','kind','market','current','rollback'} and value.get('version') == 1
         and value.get('kind') == 'europe-local-accepted-v1' and value.get('market') == 'europe','europe_pointer')
    target=checked_europe_target(value.get('current'))
    if value.get('rollback') is not None:checked_europe_target(value['rollback'])
    read_europe_generation_manifest(target,verify_files=verify_files)
    need(pointer.read_bytes() == raw,'europe_pointer_changed')
    return target


def checked_europe_preserved_targets(value):
    return {'preservedKoreaTarget':checked_korea_target(value.get('preservedKoreaTarget')),
            'preservedUaeTarget':checked_uae_target(value.get('preservedUaeTarget')),
            'preservedGreenTarget':checked_green_target(value.get('preservedGreenTarget')),
            'preservedGeorgiaTarget':checked_georgia_target(value.get('preservedGeorgiaTarget'))}


def assert_europe_preserved_targets(plan, *, verify_files=False):
    need(read_europe_local_target(verify_files=verify_files) == checked_europe_target(plan.get('europeTarget')),'europe_target_changed')
    expected=checked_europe_preserved_targets(plan)
    for market,field,reader in (('korea','preservedKoreaTarget',read_korea_local_target),('uae','preservedUaeTarget',read_uae_local_target),
            ('green','preservedGreenTarget',read_green_local_target),('georgia','preservedGeorgiaTarget',read_georgia_local_target)):
        need(reader() == expected[field],'europe_'+market+'_target_changed')

def europe_local_source_passed(value,plan):
    exact=europe_family_source(plan)
    return europe_local_plan(plan) and isinstance(value,dict) and set(value) == set(exact) and all(
        type(value[key]) is type(expected) and value[key] == expected for key,expected in exact.items())


def add_europe_local_mount(plan,env,mounts,binds,candidate_env):
    need(europe_observed_timing(plan) or japan_combined_identity(plan), 'europe_mount_scope');assert_europe_preserved_targets(plan,verify_files=True)
    for market,root,mount in (('korea',KOREA_LOCAL_ROOT,KOREA_LOCAL_MOUNT),('uae',UAE_LOCAL_ROOT,UAE_LOCAL_MOUNT),
            ('green',GREEN_LOCAL_ROOT,GREEN_LOCAL_MOUNT),('georgia',GEORGIA_LOCAL_ROOT,GEORGIA_LOCAL_MOUNT)):
        retained=[row for row in mounts if row.get('Destination') == mount or row.get('Source') == str(root)]
        entry='CATALOG_'+market.upper()+'_LOCAL_ROOT'
        need(env.get(entry) == mount and len(retained) == 1 and retained[0].get('Type') == 'bind'
             and retained[0].get('Source') == str(root) and retained[0].get('Destination') == mount and retained[0].get('RW') is False
             and binds.count(str(root)+':'+mount+':ro') == 1 and sum(row.split(':',1)[0] == str(root) for row in binds) == 1
             and candidate_env.count(entry+'='+mount) == 1 and sum(row.split('=',1)[0] == entry for row in candidate_env) == 1,
             'europe_'+market+'_mount')
    if japan_combined_identity(plan) or japan_national_identity(plan) or japan_national_initial_identity(plan) or catalog_identity_identity(plan) or japan_drive_complete_identity(plan) or japan_drive_speed_identity(plan) or catalog_awd_identity(plan) or catalog_brand_model_identity(plan) or catalog_rail_identity(plan) or catalog_recovery_identity(plan) or europe_model_search_speed_identity(plan) or europe_model_search_identity(plan) or japan_drive_page_fill_europe_identity(plan):
        retained=[row for row in mounts if row.get('Destination') == EUROPE_LOCAL_MOUNT or row.get('Source') == str(EUROPE_LOCAL_ROOT)]
        entry='CATALOG_EUROPE_LOCAL_ROOT'
        need(env.get(entry) == EUROPE_LOCAL_MOUNT and len(retained) == 1 and retained[0].get('Type') == 'bind'
             and retained[0].get('Source') == str(EUROPE_LOCAL_ROOT) and retained[0].get('Destination') == EUROPE_LOCAL_MOUNT
             and retained[0].get('RW') is False and binds.count(str(EUROPE_LOCAL_ROOT)+':'+EUROPE_LOCAL_MOUNT+':ro') == 1
             and sum(row.split(':',1)[0] == str(EUROPE_LOCAL_ROOT) or row.split(':')[1:2] == [EUROPE_LOCAL_MOUNT] for row in binds) == 1
             and candidate_env.count(entry+'='+EUROPE_LOCAL_MOUNT) == 1
             and sum(row.split('=',1)[0] == entry for row in candidate_env) == 1,'europe_retained_mount')
        return list(binds),list(candidate_env)
    need('CATALOG_EUROPE_LOCAL_ROOT' not in env and not any(row.get('Destination') == EUROPE_LOCAL_MOUNT
         or row.get('Source') == str(EUROPE_LOCAL_ROOT) for row in mounts)
         and not any(row.split('=',1)[0] == 'CATALOG_EUROPE_LOCAL_ROOT' for row in candidate_env)
         and not any(row.split(':',1)[0] == str(EUROPE_LOCAL_ROOT) or row.split(':')[1:2] == [EUROPE_LOCAL_MOUNT] for row in binds),
         'europe_mount_collision')
    return (list(binds)+[str(EUROPE_LOCAL_ROOT)+':'+EUROPE_LOCAL_MOUNT+':ro'],
            list(candidate_env)+['CATALOG_EUROPE_LOCAL_ROOT='+EUROPE_LOCAL_MOUNT])

def europe_local_pricing_passed(proof,plan):
    if japan_recovery_identity(plan):return japan_recovery_pricing_passed(proof,plan)
    if japan_first_results_identity(plan):return japan_first_results_pricing_passed(proof,plan)
    if japan_lifecycle_identity(plan):return japan_lifecycle_pricing_passed(proof,plan)
    if japan_national_successor_identity(plan):return japan_national_successor_pricing_passed(proof,plan)
    if japan_national_identity(plan):return japan_national_pricing_passed(proof,plan)
    if japan_national_initial_identity(plan):return japan_national_initial_pricing_passed(proof,plan)
    if catalog_identity_identity(plan):return catalog_identity_pricing_passed(proof,plan)
    if japan_drive_complete_identity(plan):return japan_drive_complete_pricing_passed(proof,plan)
    if japan_drive_speed_identity(plan):return japan_drive_speed_pricing_passed(proof,plan)
    if catalog_awd_identity(plan):return catalog_awd_pricing_passed(proof,plan)
    if catalog_brand_model_identity(plan):return catalog_brand_model_pricing_passed(proof,plan)
    if catalog_rail_identity(plan):return catalog_rail_pricing_passed(proof,plan)
    if catalog_recovery_identity(plan):return catalog_recovery_pricing_passed(proof,plan)
    if europe_model_search_speed_identity(plan):return europe_model_search_speed_pricing_passed(proof,plan)
    if europe_model_search_identity(plan):return europe_model_search_pricing_passed(proof,plan)
    if japan_drive_page_fill_europe_identity(plan):return japan_drive_page_fill_europe_pricing_passed(proof,plan)
    p=proof.get('europeLocalPricingProjection') if isinstance(proof,dict) else None
    shared=next((row for row in EUROPE_LOCAL_REVIEWED_FILES if row['path'] == 'apps/web/lib/catalog/live-business-pricing.ts'),{})
    return europe_local_identity(plan) and isinstance(proof,dict) and type(proof.get('version')) is int and proof['version'] == 1 and \
        proof.get('kind') == 'china-serving-pricing-compatibility-v1' and \
        proof.get('pricingToServingDiffSha256') == EUROPE_LOCAL_CANDIDATE_PRICING_DIFF and \
        isinstance(proof.get('pricingToServingFiles'),list) and proof['pricingToServingFiles'] == list(EUROPE_LOCAL_CANDIDATE_PRICING_FILES) and \
        isinstance(p,dict) and p.get('version') == 1 and \
        p.get('kind') == 'europe-local-pricing-projection-v1' and p.get('runtimeSha') == plan.get('runtimeSha') and \
        p.get('retainedRuntime') == EUROPE_LOCAL_RETAINED and p.get('reviewedManifestSha256') == EUROPE_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'] and \
        all(p.get(key) is True for key in ('formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged',
            'greenPricingUnchanged','georgiaPricingUnchanged','encyclopediaBytesPreserved')) and \
        isinstance(shared.get('beforeSha256'),str) and p.get('sharedPricingOriginalSha256') == shared['beforeSha256'] and \
        proof.get('protectedPricingPathsUnchanged') is False and proof.get('otherProtectedPricingPathsUnchanged') is True and \
        proof.get('runtimeSha') == plan.get('runtimeSha') and proof.get('runtimeTree') == plan.get('runtimeTree') and \
        proof.get('pricingRuntimeSha') == EUROPE_LOCAL_PRICING_RUNTIME and proof.get('pricingRuntimeTree') == EUROPE_LOCAL_PRICING_TREE and \
        proof.get('retainedPricingToServingDiffSha256') == EUROPE_LOCAL_RETAINED_PRICING_DIFF and 'sharedPricingExportOnly' not in proof

def europe_local_fixture_passed(value,plan):
    names=[str(width)+'-'+kind+'.png' for width in (390,1440) for kind in ('catalog','detail')]
    return europe_local_plan(plan) and isinstance(value,dict) and value.get('version') == 1 and \
        value.get('kind') == 'europe-local-fixtures-v1' and value.get('mode') == 'controlled-runtime-fixture' and value.get('runtimeSha') == plan.get('runtimeSha') and value.get('runtimeTree') == plan.get('runtimeTree') and \
        value.get('reviewedManifestSha256') == europe_family_source(plan)['manifestSha256'] and value.get('passed') is True and value.get('allPhotosPassed') is True and \
        isinstance(value.get('reportSha256'),str) and re.fullmatch(r'[a-f0-9]{64}',value['reportSha256']) and value.get('cases') == 6 and \
        isinstance(value.get('screenshots'),list) and len(value['screenshots']) == 4 and all(isinstance(row,dict) and row.get('name') == names[index] and
            isinstance(row.get('sha256'),str) and re.fullmatch(r'[a-f0-9]{64}',row['sha256']) and type(row.get('bytes')) is int and row['bytes'] > 24
            for index,row in enumerate(value['screenshots']))

def europe_saved_detail_witnesses_passed(report):
    # New recovery evidence is additive; historical profiles retain their gates.
    try:
        if not isinstance(report,dict):return False
        proof=report.get('detailWitnesses');cases=proof.get('cases') if isinstance(proof,dict) else None
        digest=lambda value:isinstance(value,str) and re.fullmatch(r'[a-f0-9]{64}',value) is not None
        positive=lambda value:type(value) in (int,float) and math.isfinite(value) and 0 < value <= 9007199254740991
        keys={'backPassed','displayedTotalRub','draftSha256','galleryImageCount','galleryPassed','identitySha256',
              'ledgerRows','ledgerSha256','listTotalRub','navigationPassed','parametersPassed','state','versionSha256','viewports'}
        if not isinstance(proof,dict) or set(proof) != {'candidateLimit','cases','kind','version'} or type(proof.get('version')) is not int or \
           proof['version'] != 1 or proof.get('kind') != 'europe-saved-detail-witnesses-v1' or type(proof.get('candidateLimit')) is not int or \
           proof['candidateLimit'] != 3 or not isinstance(cases,list) or not 1 <= len(cases) <= 3 or \
           type(report.get('detailClickAttempts')) is not int or report['detailClickAttempts'] != len(cases) or \
           type(report.get('detailHttpResponses')) is not int or not len(cases) <= report['detailHttpResponses'] <= 256 or \
           type(report.get('detailHttpFailures')) is not int or report['detailHttpFailures'] != 0 or report.get('backNavigationPassed') is not True:
            return False
        if any(not isinstance(row,dict) or set(row) != keys for row in cases) or len({row['identitySha256'] for row in cases}) != len(cases):return False
        for index,row in enumerate(cases):
            if not digest(row['identitySha256']) or not positive(row['listTotalRub']) or \
               not all(row[key] is True for key in ('parametersPassed','galleryPassed','navigationPassed','backPassed')) or \
               type(row['galleryImageCount']) is not int or not 2 <= row['galleryImageCount'] <= 9007199254740991 or row['viewports'] != [390,1440]:return False
            if index == len(cases)-1:
                if row['state'] != 'pristine' or any(row[key] is not None for key in ('versionSha256','draftSha256','ledgerSha256')) or \
                   type(row['ledgerRows']) is not int or row['ledgerRows'] != 0 or not positive(row['displayedTotalRub']) or \
                   row['displayedTotalRub'] != row['listTotalRub'] or row['galleryImageCount'] != report.get('galleryImageCount'):return False
            elif not digest(row['versionSha256']) or not digest(row['draftSha256']):return False
            elif row['state'] == 'restored_saved_edit_requires_quote':
                if row['displayedTotalRub'] is not None or row['ledgerSha256'] is not None or type(row['ledgerRows']) is not int or row['ledgerRows'] != 0:return False
            elif row['state'] == 'restored_saved_quote':
                if not positive(row['displayedTotalRub']) or not digest(row['ledgerSha256']) or type(row['ledgerRows']) is not int or not 1 <= row['ledgerRows'] <= 128:return False
            else:return False
        return True
    except (KeyError,TypeError,ValueError):return False

def europe_live_passed(report,plan,oracle_sha):
    try:
        return isinstance(report,dict) and report.get('version') == 1 and report.get('kind') == 'europe-local-browser-v1' and \
            report.get('codeScope') == EUROPE_LOCAL_CODE_SCOPE and europe_timing_fields(report) and report.get('passed') is True and \
            report.get('release') == plan['runtimeSha'] and report.get('nonce') == plan['nonce'] and \
            report.get('generationManifestSha256') == plan['generationManifestSha256'] and report.get('oracleSha256') == oracle_sha and \
            checked_europe_target(report.get('europeTarget')) == checked_europe_target(plan.get('europeTarget')) and \
            checked_europe_preserved_targets(report) == checked_europe_preserved_targets(plan) and \
            report.get('allPhotosPassed') is True and type(report.get('galleryImageCount')) is int and report['galleryImageCount'] >= 2 and \
            report.get('galleryViewports') == [390,1440] and \
            (plan.get('runtimeSha') != EUROPE_MODEL_SEARCH_RUNTIME or europe_model_search_live_passed(report) and europe_recommendations_live_passed(report)) and \
            (plan.get('runtimeSha') not in (JAPAN_RECOVERY_RUNTIME, JAPAN_FIRST_RESULTS_RUNTIME, JAPAN_LIFECYCLE_RUNTIME,JAPAN_NATIONAL_SUCCESSOR_RUNTIME,JAPAN_NATIONAL_RUNTIME,JAPAN_NATIONAL_INITIAL_RUNTIME,CATALOG_IDENTITY_RUNTIME,JAPAN_DRIVE_COMPLETE_RUNTIME,JAPAN_DRIVE_SPEED_RUNTIME,CATALOG_AWD_RUNTIME,CATALOG_BRAND_MODEL_RUNTIME,CATALOG_RAIL_RUNTIME) or europe_model_search_live_passed(report) and europe_recommendations_live_passed(report) and europe_saved_detail_witnesses_passed(report)) and \
            (plan.get('runtimeSha') != CATALOG_RECOVERY_RUNTIME or europe_model_search_live_passed(report) and europe_recommendations_live_passed(report) and europe_saved_detail_witnesses_passed(report)) and \
            (plan.get('runtimeSha') != EUROPE_MODEL_SEARCH_SPEED_RUNTIME or europe_model_search_live_passed(report) and europe_recommendations_live_passed(report)) and \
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
            and report.get('city') == 'Ğ’Ğ»Ğ°Ğ´Ğ¸Ğ²Ğ¾ÑÑ‚Ğ¾Ğº' and report.get('grades') == ['3.5','4','4.5','5'] and report.get('viewports') == [390,1280] \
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
        and valueÛ;Û›Ê×¬¢h­µç[Û™H[™ˆ\Ú[œİ[˜ÙJİ]K™Ù]
	Øİ\œ™[	ÊKXİ
K	Ü™YXÙ\ÜÛÜ—Üİ]IÊBˆ™YY
Ø[›ÛšXØ[ÜÚJİ]JHOH[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ÊH[™ˆ\Ú[œİ[˜ÙJ[‹™Ù]
	Ü™]š[İ\ĞXØÙ\YUYÉÊKİŠK	Ü™YXÙ\ÜÛÜ—Üİ]WÚ\Ú	ÊBˆ™Y™\™[˜ÙHHİ]VÉØİ\œ™[	×Bˆ™XÙZ\˜]ÈHXØÙ\YÜ™Y™\™[˜ÙWÜ™XÙZ\
™Y™\™[˜ÙJBˆÛÛ[Z]Hİ]K™Ù]
	ØÛÛ[Z]	ÊBˆ™YY
\Ú[œİ[˜ÙJÛÛ[Z]Xİ
H[™ÛÛ[Z]™Ù]
	Û›Û˜ÙIÊHOH™XÙZ\ÉÛ›Û˜ÙI×H[™ˆÛÛ[Z]™Ù]
	ØXØÙ\Y]	ÊHOH™XÙZ\™Ù]
	ØXØÙ\Y]	ÊK	Ü™YXÙ\ÜÛÜ—ØÛÛ[Z]	ÊBˆ™YY
[‹™Ù]
	Ü™]Z[™Y[[YIÊHOH™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊH[™[‹™Ù]
	Û›Û˜ÙIÊHOH™XÙZ\ÉÛ›Û˜ÙI×Kˆ	Ü™YXÙ\ÜÛÜ—ÚY[]IÊBˆYˆÛÙWİ\]J[ŠN‚ˆš[™[™ÜÈHÉÜšXÚ[™Ô[[YTÚIÎˆ	ÜšXÚ[™Ô[[YTÚIË	ÙÙ[™\˜][Û’Y	Îˆ	ÙÙ[™\˜][Û’Y	Ëˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Îˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ëˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Îˆ	Ü™XÙZ\ÚLM‰Ë	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰Îˆ	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰ßBˆ™YY
[‹™Ù]
	Ü[[YTÚIÊHOH™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊH[™[‹™Ù]
	Ú[XYÙRY	ÊHOH™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊH[™ˆ[
[‹™Ù]
Y
HOH™Y™\™[˜ÙK™Ù]
šYÚ
H›ÜˆYšYÚ[ˆš[™[™ÜËš][\Ê
JK	ØÛÙWÛÛ›WÚY[]IÊBˆ[ÙN‚ˆ™YY
[
[‹™Ù]
Ù^JHOH™Y™\™[˜ÙK™Ù]
Ù^JH›ÜˆÙ^H[ˆ
	Ü[[YTÚIË	Ú[XYÙRY	ÊJH[™ˆ
[‹™Ù]
	ÜšXÚ[™Ô[[YTÚIÊHOH™Y™\™[˜ÙK™Ù]
	ÜšXÚ[™Ô[[YTÚIÊHÜˆX[˜YÙ[Y[Ü™\\˜][Û—İ˜[œÚ][ÛŠ[‹™Y™\™[˜ÙJJH[™ˆ[‹™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH™Y™\™[˜ÙK™Ù]
	ÙÙ[™\˜][Û’Y	ÊK	Ù]WÛÛ›WÚY[]IÊBˆ™]\›ˆ™Y™\™[˜ÙK™XÙZ\˜]Â‚‚™Yˆ˜\[—ÜX—ÜšXÙWÙ\Ü^WØXØÙ\[˜ÙWÜ\ÜÙY
™\Ü
N‚ˆYˆ›İ\Ú[œİ[˜ÙJ™\ÜXİ
HÜˆ›İ\Ú[œİ[˜ÙJ™\Ü™Ù]
	ØÚXÚÜÉÊKXİ
N‚ˆ™]\›ˆ˜[ÙBˆ›ÛÙˆH™\ÜÉØÚXÚÜÉ×K™Ù]
	ÜšXÙTÛÜ	ÊBˆYˆ›İ\Ú[œİ[˜ÙJ›ÛÙ‹Xİ
N‚ˆ™]\›ˆ˜[ÙB‚ˆYˆ\Ü^J˜[YKÚİÛŠN‚ˆ™]\›ˆ\Ú[œİ[˜ÙJ˜[YKXİ
H[™Ù]
˜[YJHOHÉÜÚİÛ‰Ë	ÜÛİ\˜ÙP]šX]SÛ›IË	ÛÛ™Uš\ÚX›TX”šXÙT\Ø\™	Ëˆ	İš\ÚX›VY[”šXÙ\ÉË	ÛZ[š[][Q›Û	Ë	ÛZ[š[][Q›ÛÙZYÚ	Ë	ÜX”šXÙ\ÔÚLM‰ßH[™ˆ\J˜[YK™Ù]
	ÜÚİÛ‰ÊJH\È[[™˜[YVÉÜÚİÛ‰×HOHÚİÛˆ[™˜[YK™Ù]
	ÜÛİ\˜ÙP]šX]SÛ›IÊH\ÈYH[™ˆ˜[YK™Ù]
	ÛÛ™Uš\ÚX›TX”šXÙT\Ø\™	ÊH\ÈYH[™\J˜[YK™Ù]
	İš\ÚX›VY[”šXÙ\ÉÊJH\È[[™˜[YVÉİš\ÚX›VY[”šXÙ\É×HOH[™ˆ\J˜[YK™Ù]
	ÛZ[š[][Q›Û	ÊJH[ˆ
[›Ø]
H[™X]š\Ùš[š]J˜[YVÉÛZ[š[][Q›Û	×JH[™˜[YVÉÛZ[š[][Q›Û	×HHN[™ˆ\J˜[YK™Ù]
	ÛZ[š[][Q›ÛÙZYÚ	ÊJH[ˆ
[›Ø]
H[™˜[YVÉÛZ[š[][Q›ÛÙZYÚ	×HOHŒ[™ˆ\Ú[œİ[˜ÙJ˜[YK™Ù]
	ÜX”šXÙ\ÔÚLM‰ÊKİŠH[™›ÛÛ
™K™[X]Ú
	ÖØKYŒNW^ÍIË˜[YVÉÜX”šXÙ\ÔÚLM‰×JJB‚ˆÚXÚÜÈH›ÛÙ‹™Ù]
	ØÚXÚÜÉÊBˆ™]\›ˆ[
™\Ü™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[ˆ
	Ú˜\[”X”šXÙQ\Ü^T™\]Z\™Y	Ë	Ú˜\[”X”šXÙQ\Ü^T\ÜÙY	Ëˆ	Ú˜\[”Ûİ\˜ÙTšXÙSÜ™\”™\]Z\™Y	Ë	Ú˜\[”Ûİ\˜ÙTšXÙSÜ™\”\ÜÙY	ÊJH[™ˆ›ÛÙ‹™Ù]
	ØÛÛ˜Xİ	ÊHOH	Ú˜\[‹\Ûİ\˜ÙK\šXÙK[Ü™\‹Xœ›İÜÙ\‹]Œ‰È[™›ÛÙ‹™Ù]
	ÜšXÙQ\Ü^IÊHOH	Ú˜\[‹\X‹\š[X\K\šXÙK]ŒIÈ[™ˆ\Ú[œİ[˜ÙJÚXÚÜË\İ
H[™[ŠÚXÚÜÊHOHˆ[™[
\Ú[œİ[˜ÙJÚXÚËXİ
H[™ˆÚXÚË™Ù]
	ÜÛÜ	ÊHOH
	İİ[X‘\ØÉÈYˆ[™^OH[ÙH	İİ[X‰ÊH[™ˆ\Ú[œİ[˜ÙJÚXÚË™Ù]
	ÜX”šXÙQ\Ü^IÊKXİ
H[™Ù]
ÚXÚÖÉÜX”šXÙQ\Ü^I×JHOHÉÚ[š]X[	Ë	Ùš[˜[	ßH[™ˆ\Ü^JÚXÚÖÉÜX”šXÙQ\Ü^I×VÉÚ[š]X[	×K
H[™\Ü^JÚXÚÖÉÜX”šXÙQ\Ü^I×VÉÙš[˜[	×K
Bˆ›Üˆ[™^ÚXÚÈ[ˆ[[Y\˜]JÚXÚÜÊJB‚‚™Yˆ˜\[—ÜØ[˜İ[Ûœ×İZWØXØÙ\[˜ÙWÜ\ÜÙY
™\Ü
N‚ˆˆˆ“Û›HH^XİİXØÙ\ÜÛÜˆX^H™\XÙHHÛ\XØ]H]Z[\˜YÜ˜\‚‚ˆİ\Y\ˆÈ™[XZ[œÈÛİ™\›™YHH^\İ[™ÈTKÙÜšYÛ\İ›ÛÙœËˆ[‚ˆ[™[YÚX›HXœšYÑUˆÈ\È™]™\ˆ™\]Z\™YÈÙYYHÙ\YšYY\İÙ\ˆY]Ü‹‚ˆˆˆ‚ˆYˆ›İ\Ú[œİ[˜ÙJ™\ÜXİ
HÜˆ›İ\Ú[œİ[˜ÙJ™\Ü™Ù]
	ØÚXÚÜÉÊKXİ
N‚ˆ™]\›ˆ˜[ÙBˆ›ÛÙˆH™\ÜÉØÚXÚÜÉ×K™Ù]
	ÜØ[˜İ[ÛœÕZIÊBˆYˆ›İ
[
™\Ü™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[‚ˆ
	Ú˜\[”Ø[˜İ[ÛœÕZT™\]Z\™Y	Ë	Ú˜\[”Ø[˜İ[ÛœÕZT\ÜÙY	Ë	Ú˜\[“[Y\šXÓX™[Û›T™\]Z\™Y	ÊJH[™ˆ\Ú[œİ[˜ÙJ›ÛÙ‹Xİ
H[™Ù]
›ÛÙŠHOHÉØÛÛ˜Xİ	Ë	Ù]Z[	ßH[™ˆ›ÛÙ‹™Ù]
	ØÛÛ˜Xİ	ÊHOH	Ú˜\[‹\Ø[˜İ[ÛœË]ZKXœ›İÜÙ\‹]ŒIÊN‚ˆ™]\›ˆ˜[ÙBˆ]Z[H›ÛÙ‹™Ù]
	Ù]Z[	ÊBˆÙ^\ÈHÉÜİ[™[Û™TİÙ\‘\XØ]PXœÙ[	Ë	ÜİÙ\‘Y]Ü”™\Ù\™Y	Ë	ÜİÙ\‘Y]Ü‘Y]X›IË	ÜİÙ\’Ú[™	Ëˆ	Ù^XİYY]Ü’	Ë	ÙY]Ü’	Ë	Üİ\Y\’	Ë	Üİ\Y\”™]šY]Ñ[YÚX›IßBˆYˆ›İ
\Ú[œİ[˜ÙJ]Z[Xİ
H[™Ù]
]Z[
HOHÙ^\È[™ˆ[
]Z[™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[‚ˆ
	Üİ[™[Û™TİÙ\‘\XØ]PXœÙ[	Ë	ÜİÙ\‘Y]Ü”™\Ù\™Y	Ë	ÜİÙ\‘Y]Ü‘Y]X›IÊJH[™ˆ\J]Z[™Ù]
	Üİ\Y\”™]šY]Ñ[YÚX›IÊJH\È›ÛÛ
N‚ˆ™]\›ˆ˜[ÙB‚ˆYˆÜÚ]]™J˜[YJN‚ˆN‚ˆ™]\›ˆ\J˜[YJH[ˆ
[›Ø]
H[™˜[YHˆ[™X]š\Ùš[š]J˜[YJBˆ^Ù\İ™\™›İÑ\œ›Ü‚ˆ™]\›ˆ˜[ÙB‚ˆ^XİYY]Ü‹İ\Y\ˆH]Z[ÉÙ^XİYY]Ü’	×K]Z[ÉÙY]Ü’	×K]Z[ÉÜİ\Y\’	×BˆYˆ›İ
[
˜[YH\È›Û™HÜˆÜÚ]]™J˜[YJH›Üˆ˜[YH[ˆ
^XİYY]ÜŠJH[™ˆ
İ\Y\ˆ\È›Û™HÜˆ\Jİ\Y\ŠH\È[[™İ\Y\ˆHLÌNNLMÍNLJJN‚ˆ™]\›ˆ˜[ÙBˆYˆ]Z[ÉÜİÙ\’Ú[™	×HOH	Üİ\Y\‹\™]šY]ÉÎ‚ˆ™]\›ˆ]Z[ÉÜİ\Y\”™]šY]Ñ[YÚX›I×H\ÈYH[™İ\Y\ˆ\È›İ›Û™H[™^XİYOHİ\Y\ˆOHY]Ü‚ˆYˆ]Z[ÉÜİÙ\’Ú[™	×HOH	ÛØØ[	Î‚ˆ™]\›ˆÜÚ]]™J^XİY
H[™Y]ÜˆOH^XİYˆ™]\›ˆ]Z[ÉÜİÙ\’Ú[™	×HOH	İ[œÙYYY	È[™]Z[ÉÜİ\Y\”™]šY]Ñ[YÚX›I×H\È˜[ÙH[™^XİY\È›Û™B‚‚™Yˆ˜\[—ÜØ[˜İ[Ûœ×İZWÜ™\ÜØš[™[™×Ü\ÜÙY
™\Ü™\]Z\™Y
N‚ˆYˆ›İ\Ú[œİ[˜ÙJ™\ÜXİ
HÜˆ\J™\]Z\™Y
H\È›İ›ÛÛ‚ˆ™]\›ˆ˜[ÙBˆYˆ™\]Z\™Y‚ˆ™]\›ˆ˜\[—ÜØ[˜İ[Ûœ×İZWØXØÙ\[˜ÙWÜ\ÜÙY
™\Ü
Bˆ™]\›ˆ	Ú˜\[”Ø[˜İ[ÛœÕZT™\]Z\™Y	È›İ[ˆ™\Ü[™	Ú˜\[”Ø[˜İ[ÛœÕZT\ÜÙY	È›İ[ˆ™\Ü[™ˆ
›İ\Ú[œİ[˜ÙJ™\Ü™Ù]
	ØÚXÚÜÉÊKXİ
HÜˆ	ÜØ[˜İ[ÛœÕZIÈ›İ[ˆ™\ÜÉØÚXÚÜÉ×JB‚‚ˆÈÓÑLLLH\ÈH™\šYšYY›ÛYX˜XÚÈÜ™Y[ˆ[XYÙKˆ]ÈÛX[[XYÙH™XÙZ\\ÂˆÈ™]Z[™YY\ˆ[È™]\™[Y[ˆ\ÙH[[]]X›H[œÈ\™H›Üˆ™XY[™È]ˆÈ\›Z[˜[\İÜHÛ›NÈ^H™]™\ˆ^[™HXİ]™H\Ş[Y[›Ùš[K‚‘Ô‘QS—ĞÓÑLLLWÕT“RSSÔSˆHÂˆ	Û[ÙIÎˆ	ØÛÙK]\]IË	ØÛÙTØÛÜIÎˆ	ØØ][ÙËYÜ™Y[‹[ØØ[]ŒIËˆ	ØXØÙ\[˜ÙTÛXŞIÎˆ	ÙÜ™Y[‹Y[˜İ[Û˜[[ØœÙ\™Y][Z[™Ë]ŒIËˆ	Ü[[YTÚIÎˆ	ÙXÙŒLLØNXXÍYLØ˜LŒMØYŒÎÍØY˜ÉËˆ	Ü[[YU™YIÎˆ	ÍYMXLMØXÌŒYNX™MY™MM™ŒMMŒŒMX˜XLYÍX‰Ëˆ	Ü[[YQY™”ÚLM‰Îˆ	ÎNYNXÎÍÍØÌLYÙØMYMNYXÍØÎYLM™ÎYÍXŒYXÌXØØ‰Ëˆ	Ú[XYÙRY	Îˆ	ÜÚLM˜ÎYMLÍ˜MXÍÍÍNLÙYNÌLNŒNXLNYYYNXYMÍÍÌL™MIËˆ	ØÛÛ›Û\”ÚIÎˆ	ÌØÙÍØŒMXX™X™XXÎ˜LŒÍLYØŒÌŒYŒ	Ëˆ	Ü™]Z[™Y[[YIÎˆ	ÌYX˜ÍMXÌMŒ˜MX™Œ™LXŒŒŒÎLŒLŒ˜˜Y˜Y‰Ëˆ	ÜšXÚ[™Ô[[YTÚIÎˆ	ÍÍŒÌÎLŒŒØÎNNLM˜˜ÙYY˜™ŒLLØÌLÍ™™LMIËŸB‘Ô‘QS—ĞÓÑLLLWÒSPQÑWÔ‘PÑRTÔÒLMˆH	ØNXMLNLYXÌMMÍLL˜ÙŒYXØXÌXÍØÙL™ÌÌÌNXÌÙIÂ‘Ô‘QS—ĞÓÑLLLWÒSPQÑWÔ‘PÑRTĞ–UTÈHÌÌÍ‚ˆÈÓÑLLH™]™\ˆ™XØ[YHXØÙ\YˆÙY\]È^XİX›XÈZ[›ÛÙˆ™XYX›BˆÈY\ˆHXİ]™H˜\[ˆ›Ùš[H[İ™\ÈÈH™]È\™XİYŒØ[™Y]Kˆ\ÙH[œÂˆÈ]]Üš^™HÛ›HH[™XYK\™\ÛÛ™Y›Û˜XÚÈ[XYÙH\ÙK™]™\ˆ\Ş[Y[ˆÈÜ™[˜\H™XÛİ™\KH™]Z[™Y[[YKÜˆ[ˆXØÙ\YÙ\š[™ËXÚZ[ˆY[X™\‹‚’TS—Ñ’U‘WĞÓÑLLWÕT“RSSÔSˆHÂˆ	Û[ÙIÎˆ	ØÛÙK]\]IË	ØÛÙTØÛÜIÎˆ	ØØ][ÙËYÙ[Ü™ÚXK[ØØ[]ŒIËˆ	ØXØÙ\[˜ÙTÛXŞIÎˆ	ÙÙ[Ü™ÚXKY[˜İ[Û˜[[ØœÙ\™Y][Z[™Ë]ŒIËˆ	Ü[[YTÚIÎˆ	ÍNM˜XÙYÌŒÍY˜MØÎÙMYŒÌMÎÎ‰Ëˆ	Ü[[YU™YIÎˆ	Ì™MLÙÙM™L™MŒŒNMŒNŒ˜LX‰Ëˆ	Ü[[YQY™”ÚLM‰Îˆ	ØŒ™ŒÙYŒNNMLM˜ŒÌMXŒÎMŒX˜ØŒLÌÍ˜ÙÙ˜˜MÍ™Œ˜LÌNM	Ëˆ	Ú[XYÙRY	Îˆ	ÜÚLM˜ÙMXMXMYMMLŒÌXØŒŒ˜Œ™ŒÙMÌÎŒMMØ™MÍÎNMØŒM™L˜ÌÍYLÎIËˆÈÜİSˆİÜ™\È[›ØØ][Û‹œÛİ\˜ÙTÚH
HX\šÙ\ŠK›İ]È\›İ™Y\™[‚ˆ	ØÛÛ›Û\”ÚIÎˆ	ØÎMŒNLÍÌLÌØ˜ØÌÌØX˜NY˜LLY™NMLYIËˆ	Ü™]Z[™Y[[YIÎˆ	ÙŒ™MØÍYYM™YLÙÍM˜LÍÙLÌÍLØLÉËˆ	ÜšXÚ[™Ô[[YTÚIÎˆ	ÍÍŒÌÎLŒŒØÎNNLM˜˜ÙYY˜™ŒLLØÌLÍ™™LMIËŸB’TS—Ñ’U‘WĞÓÑLLWÓÕÓ‘TˆHÂˆ	Ü[’Y	Îˆ	ÍÎMÍLLÍŒ‰Ë	Ø][\	Îˆ	ÌIËˆ	Ü™]š\Ú[Û‰Îˆ	ØÎMŒNLÍÌLÌØ˜ØÌÌØX˜NY˜LLY™NMLYIËŸB’TS—Ñ’U‘WĞÓÑLLWĞT“Õ‘QÔÓÕTÑWÔÒHH	ÍLNLØXMÎYLLŒLÌMX™MYL™M™˜MÙNL™LÍ‰Â’TS—Ñ’U‘WĞÓÑLLWÔ‘URS‘QÒSPQÑHH	ÜÚLMNYMLÎLMÍ™LYÌ™˜Ì™MÙ™ŒLÎLXNM˜XLÙM˜YXÙNXNLY™Œ	Â’TS—Ñ’U‘WĞÓÑLLWÒSPQÑWÔ‘PÑRTÔÒLMˆH	ÌLYLM™LMŒÌÌ˜˜MXÙÎMÌYMÍÙÌ˜Œ™YŒÍÌÌ™L˜Y™M‰Â’TS—Ñ’U‘WĞÓÑLLWÒSPQÑWÔ‘PÑRTĞ–UTÈHŒL‚’TS—Ñ’U‘WĞÓÑLLWÔÑT•’S‘×ÔS—ÔÒLMˆH	ÙMØLM˜ŒÍÎ˜ÎXÙÌ™™ŒÙ™MÌØNLÙLNMØLNXXXMŒLØÌŒIÂ’TS—Ñ’U‘WĞÓÑLLWÔÓÕTÑWÔ“ÓÑˆHÂˆ	İ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	Ú˜\[‹Yš]™K\Ûİ\˜ÙK]ŒIËˆ	Ü™]Z[™Y[[YIÎˆ	ÙŒ™MØÍYYM™YLÙÍM˜LÍÙLÌÍLØLÉËˆ	Ü[[YTÚIÎˆ	ÍNM˜XÙYÌŒÍY˜MØÎÙMYŒÌMÎÎ‰Ëˆ	Ü[[YU™YIÎˆ	Ì™MLÙÙM™L™MŒŒNMŒNŒ˜LX‰Ëˆ	Ü[[YQY™”ÚLM‰Îˆ	ØŒ™ŒÙYŒNNMLM˜ŒÌMXŒÎMŒX˜ØŒLÌÍ˜ÙÙ˜˜MÍ™Œ˜LÌNM	Ëˆ	ÛX[šY™\İÚLM‰Îˆ	ÎÌYXÍÌMLÙYMXLØØÙLLXÍMÍÙLÌÙM™YØLÍÙ™˜LXIËˆ	Ùš[\ÉÎˆLŒËŸB‚‚™YˆÚXÚÙYÚ˜\[—Ùš]™WØÛÙLLWİ\›Z[˜[Ü[Š[‹[XYÙWÜ™XÙZ\Ü˜]Ë[[
N‚ˆ™YY
[
[‹™Ù]
Ù^JHOH˜[YH›ÜˆÙ^K˜[YH[ˆTS—Ñ’U‘WĞÓÑLLWÕT“RSSÔS‹š][\Ê
JBˆ[™	ØÛİ[XØÙ\[˜ÙIÈ›İ[ˆ[‹	Ú˜\[—ØÛÙLLWİ\›Z[˜[Ú\İÜWÜ[‰ÊBˆ™YY
\Ú[œİ[˜ÙJ[[Xİ
H[™[[™Ù]
	ÛİÛ™\‰ÊHOHTS—Ñ’U‘WĞÓÑLLWÓÕÓ‘T‚ˆ[™[[™Ù]
	Üİ]\ÉÊHOH	ØX›ÜY	È[™[[™Ù]
	İ˜[œÚ][Û‰ÊHOH	ØÛÙK]\]IÂˆ[™[[™Ù]
	Ü™\ÛÛ][Û‰ËßJK™Ù]
	ÚÚ[™	ÊHOH	Ü›ÛYØ˜XÚÉË	Ú˜\[—ØÛÙLLWİ\›Z[˜[Ú\İÜWÛİÛ™\‰ÊBˆ™YY
\Ú[œİ[˜ÙJ[XYÙWÜ™XÙZ\Ü˜]Ë]\ÊH[™[Š[XYÙWÜ™XÙZ\Ü˜]ÊHOHTS—Ñ’U‘WĞÓÑLLWÒSPQÑWÔ‘PÑRTĞ–UTÂˆ[™ÚJ[XYÙWÜ™XÙZ\Ü˜]ÊHOHTS—Ñ’U‘WĞÓÑLLWÒSPQÑWÔ‘PÑRTÔÒLM‹ˆ	Ú˜\[—ØÛÙLLWİ\›Z[˜[Ú\İÜWÜ™XÙZ\	ÊBˆ[XYÙHHœÛÛ‹›ØYÊ[XYÙWÜ™XÙZ\Ü˜]ÊBˆ™YY
[XYÙK™Ù]
	ÙÙ[Ü™ÚXSØØ[™]šY]ÙYÛİ\˜ÙIÊHOHTS—Ñ’U‘WĞÓÑLLWÔÓÕTÑWÔ“ÓÑ‚ˆ[™[
[XYÙK™Ù]
Ù^JHOH[–ÚÙ^WH›ÜˆÙ^H[ˆ
	Ü[[YTÚIË	Ü[[YU™YIË	Ü[[YQY™”ÚLM‰Ëˆ	Ú[XYÙRY	Ë	Ü™]Z[™Y[[YIË	ÜšXÚ[™Ô[[YTÚIË	ØÛÙTØÛÜIË	ØXØÙ\[˜ÙTÛXŞIÊJKˆ	Ú˜\[—ØÛÙLLWİ\›Z[˜[Ú\İÜWÜÛİ\˜ÙIÊBˆÈ™XÛÛœİXİH[[]]X›HLNHÙ\š[™È[ˆœ›ÛH]È^Xİ[XYÙH™XÙZ\ÂˆÈHÛİ\˜ÙK\[ˆ\Ú\È›İÛÛ™\ÙYÚ]ÛÙTÛİ\˜ÙT[”ÚLM‹ÚXÚˆÈ]][XØ]\ÈH™]š[İ\ÈXØÙ\YÜİSˆ[™˜\šY\ÈÚ]]™H]K‚ˆÙ\š[™ÈHÂˆ	İ™\œÚ[Û‰ÎˆK	ÛX\šÙ]	Îˆ	ØÚ[˜IË	ÛZ[š[][VYX\‰ÎˆŒMˆ	ÜÛİ\˜ÙIÎˆÉÛİÛ™\‰ÎˆÉÜ[’Y	Îˆ	ÍLÍMÎNMIË	Ø][\	Îˆ	ÌIËˆ	Ü™]š\Ú[Û‰Îˆ	Ø™LYNÍØÍMØÙ˜XNM˜MÌ˜YXÍLÍIßKˆ	Ü™XÙZ\ÚLM‰Îˆ	Ø˜LMÍNL™YMÌXÍXMLM˜ŒÍŒYLÙÙLØYMŒ˜™M™˜LŒ˜ŒÌMÍYÍYXMY‰ßKˆ	Ù[˜ŞXÛÜYXIÎˆÉØš[™[™Ô™[X\ÙTÚIÎˆ	ÎÙ™ŒMÌÍYNLNÙŒŒØÎÍL™ÌY™L	Ëˆ	Ù^XİY[™^YÙ\İ	Îˆ	Ø™Œ˜ÍÌ˜ØØLŒYŒLØÌMØÌ˜ŒYXÍÎLMM™ÌÎLYÙÍŒ˜ŒÌ˜‰ßKˆ
ŠÚÙ^Nˆ[XYÙVÚÙ^WH›ÜˆÙ^H[ˆ
	Ü™]Z[™Y[[YIË	Ü[[YTÚIË	Ü[[YU™YIË	Ü[[YQY™”ÚLM‰Ëˆ	Ü[[YQš[\ÉË	ÜšXÚ[™Ô[[YTÚIË	ÜšXÚ[™Ô[[YU™YIË	ØÛÙTØÛÜIË	ØXØÙ\[˜ÙTÛXŞIÊ_Kˆ
ŠÚÙ^Nˆ[XYÙVÉÜÙ\š[™ĞÛÛ\]Xš[]I×VÚÙ^WH›ÜˆÙ^H[ˆ
	ÜšXÚ[™ÕÔÙ\š[™ÑY™”ÚLM‰Ë	ÜšXÚ[™ÕÔÙ\š[™Ñš[\ÉÊ_KˆBˆ™YY
Ø[›ÛšXØ[ÜÚJÙ\š[™ÊHOHTS—Ñ’U‘WĞÓÑLLWÔÑT•’S‘×ÔS—ÔÒLM‹ˆ	Ú˜\[—ØÛÙLLWİ\›Z[˜[Ú\İÜWÜÙ\š[™×Ü[‰ÊBˆÚXÚÙYØÛÙWÚ[XYÙWÜİÜ˜YÙWÜ›ÛÙŠ[‹[XYÙJBˆ™]\›ˆİ˜[Y]WÜ[Š[‹\›Z[˜[Ú˜\[—Ùš]™OUYJB‚‚ˆÈÓÑLLˆ™]™\ˆ™XØ[YHXØÙ\YˆÙY\]È^XİX›XÈZ[›ÛÙˆ™XYX›BˆÈY\ˆHXİ]™H˜\[ˆ›Ùš[H[İ™\ÈÈH™]È\™XİYŒØ[™Y]Kˆ\ÙH[œÂˆÈ]]Üš^™HÛ›HH[™XYK\™\ÛÛ™Y›Û˜XÚÈ[XYÙH\ÙK™]™\ˆ\Ş[Y[ˆÈÜ™[˜\H™XÛİ™\KH™]Z[™Y[[YKÜˆ[ˆXØÙ\YÙ\š[™ËXÚZ[ˆY[X™\‹‚’TS—Ñ’U‘WĞÓÑLL—ÕT“RSSÔSˆHÂˆ	Û[ÙIÎˆ	ØÛÙK]\]IË	ØÛÙTØÛÜIÎˆ	ØØ][ÙËYÙ[Ü™ÚXK[ØØ[]ŒIËˆ	ØXØÙ\[˜ÙTÛXŞIÎˆ	ÙÙ[Ü™ÚXKY[˜İ[Û˜[[ØœÙ\™Y][Z[™Ë]ŒIËˆ	Ü[[YTÚIÎˆ	Î˜YNÎNXXXØNLML˜MNÌX™MÌXÌ™ÌÌNÌÌÉËˆ	Ü[[YU™YIÎˆ	ØMÙLÎLXX™ÍXMÌYNÎYMØ˜ÎYNYLÉËˆ	Ü[[YQY™”ÚLM‰Îˆ	ØXŒMNNY™LÍXŒŒÎNLLÙYŒXØÙNNMYX™MM˜ÍÌ™™™ÌÌÙÌLMŒLYŒØIËˆ	Ú[XYÙRY	Îˆ	ÜÚLMNMYMYÌ™NNN™ŒXÍÌMMÙMLØL™™ÍÍNXNMMÙLÍ™NØL‰ËˆÈÜİSˆİÜ™\È[›ØØ][Û‹œÛİ\˜ÙTÚH
HX\šÙ\ŠK›İ]È\›İ™Y\™[‚ˆ	ØÛÛ›Û\”ÚIÎˆ	ÌÙ™ŒŒ˜ØYXÍM™XŒŒØŒLNÍÎŒ	Ëˆ	Ü™]Z[™Y[[YIÎˆ	ÙŒ™MØÍYYM™YLÙÍM˜LÍÙLÌÍLØLÉËˆ	ÜšXÚ[™Ô[[YTÚIÎˆ	ÍÍŒÌÎLŒŒØÎNNLM˜˜ÙYY˜™ŒLLØÌLÍ™™LMIËŸB’TS—Ñ’U‘WĞÓÑLL—ÓÕÓ‘TˆHÂˆ	Ü[’Y	Îˆ	ÍÎNLLŒ	Ë	Ø][\	Îˆ	ÌIËˆ	Ü™]š\Ú[Û‰Îˆ	ÌÙ™ŒŒ˜ØYXÍM™XŒŒØŒLNÍÎŒ	ËŸB’TS—Ñ’U‘WĞÓÑLL—ĞT“Õ‘QÔÓÕTÑWÔÒHH	ÍÌÙÍ™ŒM˜ÍYMLL™˜™L˜Ø™˜˜NL˜ŒYÉÂ’TS—Ñ’U‘WĞÓÑLL—Ô‘URS‘QÒSPQÑHH	ÜÚLMNYMLÎLMÍ™LYÌ™˜Ì™MÙ™ŒLÎLXNM˜XLÙM˜YXÙNXNLY™Œ	Â’TS—Ñ’U‘WĞÓÑLL—ÒSPQÑWÔ‘PÑRTÔÒLMˆH	ÍMÙŒØXMYMYÍMÙ™MÌÌÙNNYŒMLLNLXÍMLÍÎXŒXØÌÍ™ÌMŒÙIÂ’TS—Ñ’U‘WĞÓÑLL—ÒSPQÑWÔ‘PÑRTĞ–UTÈHŒB’TS—Ñ’U‘WĞÓÑLL—ÔÑT•’S‘×ÔS—ÔÒLMˆH	ØÎXŒŒYX™LÌXÍYÌLŒL˜MMYØŒYYLNMNYLÙÍÌÌÙŒ‰Â’TS—Ñ’U‘WĞÓÑLL—ÔÓÕTÑWÔ“ÓÑˆHÂˆ	İ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	Ú˜\[‹Yš]™K\Ûİ\˜ÙK]ŒIËˆ	Ü™]Z[™Y[[YIÎˆ	ÙŒ™MØÍYYM™YLÙÍM˜LÍÙLÌÍLØLÉËˆ	Ü[[YTÚIÎˆ	Î˜YNÎNXXXØNLML˜MNÌX™MÌXÌ™ÌÌNÌÌÉËˆ	Ü[[YU™YIÎˆ	ØMÙLÎLXX™ÍXMÌYNÎYMØ˜ÎYNYLÉËˆ	Ü[[YQY™”ÚLM‰Îˆ	ØXŒMNNY™LÍXŒŒÎNLLÙYŒXØÙNNMYX™MM˜ÍÌ™™™ÌÌÙÌLMŒLYŒØIËˆ	ÛX[šY™\İÚLM‰Îˆ	ÍÙŒYŒL˜LXLMYŒŒ˜ÍMÌLÙXØÌMÎLØÌØMÎŒLMŒÙŒ	Ëˆ	Ùš[\ÉÎˆLŸB‚‚™YˆÚXÚÙYÚ˜\[—Ùš]™WØÛÙLL—İ\›Z[˜[Ü[Š[‹[XYÙWÜ™XÙZ\Ü˜]Ë[[
N‚ˆ™YY
[
[‹™Ù]
Ù^JHOH˜[YH›ÜˆÙ^K˜[YH[ˆTS—Ñ’U‘WĞÓÑLL—ÕT“RSSÔS‹š][\Ê
JBˆ[™	ØÛİ[XØÙ\[˜ÙIÈ›İ[ˆ[‹	Ú˜\[—ØÛÙLL—İ\›Z[˜[Ú\İÜWÜ[‰ÊBˆ™YY
\Ú[œİ[˜ÙJ[[Xİ
H[™[[™Ù]
	ÛİÛ™\‰ÊHOHTS—Ñ’U‘WĞÓÑLL—ÓÕÓ‘T‚ˆ[™[[™Ù]
	Üİ]\ÉÊHOH	ØX›ÜY	È[™[[™Ù]
	İ˜[œÚ][Û‰ÊHOH	ØÛÙK]\]IÂˆ[™[[™Ù]
	Ü™\ÛÛ][Û‰ËßJK™Ù]
	ÚÚ[™	ÊHOH	Ü›ÛYØ˜XÚÉË	Ú˜\[—ØÛÙLL—İ\›Z[˜[Ú\İÜWÛİÛ™\‰ÊBˆ™YY
\Ú[œİ[˜ÙJ[XYÙWÜ™XÙZ\Ü˜]Ë]\ÊH[™[Š[XYÙWÜ™XÙZ\Ü˜]ÊHOHTS—Ñ’U‘WĞÓÑLL—ÒSPQÑWÔ‘PÑRTĞ–UTÂˆ[™ÚJ[XYÙWÜ™XÙZ\Ü˜]ÊHOHTS—Ñ’U‘WĞÓÑLL—ÒSPQÑWÔ‘PÑRTÔÒLM‹ˆ	Ú˜\[—ØÛÙLL—İ\›Z[˜[Ú\İÜWÜ™XÙZ\	ÊBˆ[XYÙHHœÛÛ‹›ØYÊ[XYÙWÜ™XÙZ\Ü˜]ÊBˆ™YY
[XYÙK™Ù]
	ÙÙ[Ü™ÚXSØØ[™]šY]ÙYÛİ\˜ÙIÊHOHTS—Ñ’U‘WĞÓÑLL—ÔÓÕTÑWÔ“ÓÑ‚ˆ[™[
[XYÙK™Ù]
Ù^JHOH[–ÚÙ^WH›ÜˆÙ^H[ˆ
	Ü[[YTÚIË	Ü[[YU™YIË	Ü[[YQY™”ÚLM‰Ëˆ	Ú[XYÙRY	Ë	Ü™]Z[™Y[[YIË	ÜšXÚ[™Ô[[YTÚIË	ØÛÙTØÛÜIË	ØXØÙ\[˜ÙTÛXŞIÊJKˆ	Ú˜\[—ØÛÙLL—İ\›Z[˜[Ú\İÜWÜÛİ\˜ÙIÊBˆÈ™XÛÛœİXİH[[]]X›HÌÈÙ\š[™È[ˆœ›ÛH]È^Xİ[XYÙH™XÙZ\ÂˆÈHÛİ\˜ÙK\[ˆ\Ú\È›İÛÛ™\ÙYÚ]ÛÙTÛİ\˜ÙT[”ÚLM‹ÚXÚˆÈ]][XØ]\ÈH™]š[İ\ÈXØÙ\YÜİSˆ[™˜\šY\ÈÚ]]™H]K‚ˆÙ\š[™ÈHÂˆ	İ™\œÚ[Û‰ÎˆK	ÛX\šÙ]	Îˆ	ØÚ[˜IË	ÛZ[š[][VYX\‰ÎˆŒMˆ	ÜÛİ\˜ÙIÎˆÉÛİÛ™\‰ÎˆÉÜ[’Y	Îˆ	ÍLÍMÎNMIË	Ø][\	Îˆ	ÌIËˆ	Ü™]š\Ú[Û‰Îˆ	Ø™LYNÍØÍMØÙ˜XNM˜MÌ˜YXÍLÍIßKˆ	Ü™XÙZ\ÚLM‰Îˆ	Ø˜LMÍNL™YMÌXÍXMLM˜ŒÍŒYLÙÙLØYMŒ˜™M™˜LŒ˜ŒÌMÍYÍYXMY‰ßKˆ	Ù[˜ŞXÛÜYXIÎˆÉØš[™[™Ô™[X\ÙTÚIÎˆ	ÎÙ™ŒMÌÍYNLNÙŒŒØÎÍL™ÌY™L	Ëˆ	Ù^XİY[™^YÙ\İ	Îˆ	Ø™Œ˜ÍÌ˜ØØLŒYŒLØÌMØÌ˜ŒYXÍÎLMM™ÌÎLYÙÍŒ˜ŒÌ˜‰ßKˆ
ŠÚÙ^Nˆ[XYÙVÚÙ^WH›ÜˆÙ^H[ˆ
	Ü™]Z[™Y[[YIË	Ü[[YTÚIË	Ü[[YU™YIË	Ü[[YQY™”ÚLM‰Ëˆ	Ü[[YQš[\ÉË	ÜšXÚ[™Ô[[YTÚIË	ÜšXÚ[™Ô[[YU™YIË	ØÛÙTØÛÜIË	ØXØÙ\[˜ÙTÛXŞIÊ_Kˆ
ŠÚÙ^Nˆ[XYÙVÉÜÙ\š[™ĞÛÛ\]Xš[]I×VÚÙ^WH›ÜˆÙ^H[ˆ
	ÜšXÚ[™ÕÔÙ\š[™ÑY™”ÚLM‰Ë	ÜšXÚ[™ÕÔÙ\š[™Ñš[\ÉÊ_KˆBˆ™YY
Ø[›ÛšXØ[ÜÚJÙ\š[™ÊHOHTS—Ñ’U‘WĞÓÑLL—ÔÑT•’S‘×ÔS—ÔÒLM‹ˆ	Ú˜\[—ØÛÙLL—İ\›Z[˜[Ú\İÜWÜÙ\š[™×Ü[‰ÊBˆÚXÚÙYØÛÙWÚ[XYÙWÜİÜ˜YÙWÜ›ÛÙŠ[‹[XYÙJBˆ™]\›ˆİ˜[Y]WÜ[Š[‹\›Z[˜[Ú˜\[—Ùš]™OUYJB‚‚ˆÈÓÑLLÈ™]™\ˆ™XØ[YHXØÙ\YˆÙY\]È^XİX›XÈZ[›ÛÙˆ™XYX›BˆÈY\ˆHXİ]™H˜\[ˆ›Ùš[H[İ™\ÈÈH™]È\™XİYŒØ[™Y]Kˆ\ÙH[œÂˆÈ]]Üš^™HÛ›HH[™XYK\™\ÛÛ™Y›Û˜XÚÈ[XYÙH\ÙK™]™\ˆ\Ş[Y[ˆÈÜ™[˜\H™XÛİ™\KH™]Z[™Y[[YKÜˆ[ˆXØÙ\YÙ\š[™ËXÚZ[ˆY[X™\‹‚’TS—Ñ’U‘WĞÓÑLL×ÕT“RSSÔSˆHÂˆ	Û[ÙIÎˆ	ØÛÙK]\]IË	ØÛÙTØÛÜIÎˆ	ØØ][ÙËYÙ[Ü™ÚXK[ØØ[]ŒIËˆ	ØXØÙ\[˜ÙTÛXŞIÎˆ	ÙÙ[Ü™ÚXKY[˜İ[Û˜[[ØœÙ\™Y][Z[™Ë]ŒIËˆ	Ü[[YTÚIÎˆ	ÍMÎLŒØXÍŒŒ˜ÍYXØMÍ™L™LMÎÍXÙL˜LIËˆ	Ü[[YU™YIÎˆ	ØÍÌMŒL™ÎXMYLLÌY˜ÎÙÎ™XM™‰Ëˆ	Ü[[YQY™”ÚLM‰Îˆ	ÌØŒØÎMXÙL˜ÍMÍŒÎNNØ˜LÍ˜ØØ˜XMÎNMY™LY™L™YMÍØYLÙ‰Ëˆ	Ú[XYÙRY	Îˆ	ÜÚLM™XÌÙLNNNLMYNLYŒYÌMXÙXÍMLÍÍØNY™ŒLÍÌÙYIËˆÈÜİSˆİÜ™\È[›ØØ][Û‹œÛİ\˜ÙTÚH
HX\šÙ\ŠK›İ]È\›İ™Y\™[‚ˆ	ØÛÛ›Û\”ÚIÎˆ	ÙÍXX™LLYÙØÌÙÍXÍÎÙY™MÍÍÍ™MÉËˆ	Ü™]Z[™Y[[YIÎˆ	ÙŒ™MØÍYYM™YLÙÍM˜LÍÙLÌÍLØLÉËˆ	ÜšXÚ[™Ô[[YTÚIÎˆ	ÍÍŒÌÎLŒŒØÎNNLM˜˜ÙYY˜™ŒLLØÌLÍ™™LMIËŸB’TS—Ñ’U‘WĞÓÑLL×ÓÕÓ‘TˆHÂˆ	Ü[’Y	Îˆ	ÍÍMMÍÍ‰Ë	Ø][\	Îˆ	ÌIËˆ	Ü™]š\Ú[Û‰Îˆ	ÙÍXX™LLYÙØÌÙÍXÍÎÙY™MÍÍÍ™MÉËŸB’TS—Ñ’U‘WĞÓÑLL×ĞT“Õ‘QÔÓÕTÑWÔÒHH	ÎLÎLÍM™˜ÌŒYLÌXLMØXÌŒ˜Í˜ÍØXÎNIÂ’TS—Ñ’U‘WĞÓÑLL×Ô‘URS‘QÒSPQÑHH	ÜÚLMNYMLÎLMÍ™LYÌ™˜Ì™MÙ™ŒLÎLXNM˜XLÙM˜YXÙNXNLY™Œ	Â’TS—Ñ’U‘WĞÓÑLL×ÒSPQÑWÔ‘PÑRTÔÒLMˆH	ÌMÌÍÌŒÍLMMÙL˜ÌÌNXØØMÙ™MØ™LØÎXÎLMLÎYYXNÙN™IÂ’TS—Ñ’U‘WĞÓÑLL×ÒSPQÑWÔ‘PÑRTĞ–UTÈHŒB’TS—Ñ’U‘WĞÓÑLL×ÔÑT•’S‘×ÔS—ÔÒLMˆH	ÙÎL™™ŒÍLMMØÙ™ŒMŒÍÎMLÌÙYXÎXÍÌNMLNXÌMÌNNLÎYM™˜Î	Â’TS—Ñ’U‘WĞÓÑLL×ÔÓÕTÑWÔ“ÓÑˆHÂˆ	İ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	Ú˜\[‹Yš]™K\Ûİ\˜ÙK]ŒIËˆ	Ü™]Z[™Y[[YIÎˆ	ÙŒ™MØÍYYM™YLÙÍM˜LÍÙLÌÍLØLÉËˆ	Ü[[YTÚIÎˆ	ÍMÎLŒØXÍŒŒ˜ÍYXØMÍ™L™LMÎÍXÙL˜LIËˆ	Ü[[YU™YIÎˆ	ØÍÌMŒL™ÎXMYLLÌY˜ÎÙÎ™XM™‰Ëˆ	Ü[[YQY™”ÚLM‰Îˆ	ÌØŒØÎMXÙL˜ÍMÍŒÎNNØ˜LÍ˜ØØ˜XMÎNMY™LY™L™YMÍØYLÙ‰Ëˆ	ÛX[šY™\İÚLM‰Îˆ	ÙY˜˜XÍXY˜ŒÍMØMŒLÎYMLMŒMÎYMÎYL™ÙL™˜ÙÙLÙŒLXÍL‰Ëˆ	Ùš[\ÉÎˆLŸB‚‚™YˆÚXÚÙYÚ˜\[—Ùš]™WØÛÙLL×İ\›Z[˜[Ü[Š[‹[XYÙWÜ™XÙZ\Ü˜]Ë[[
N‚ˆ™YY
[
[‹™Ù]
Ù^JHOH˜[YH›ÜˆÙ^K˜[YH[ˆTS—Ñ’U‘WĞÓÑLL×ÕT“RSSÔS‹š][\Ê
JBˆ[™	ØÛİ[XØÙ\[˜ÙIÈ›İ[ˆ[‹	Ú˜\[—ØÛÙLL×İ\›Z[˜[Ú\İÜWÜ[‰ÊBˆ™YY
\Ú[œİ[˜ÙJ[[Xİ
H[™[[™Ù]
	ÛİÛ™\‰ÊHOHTS—Ñ’U‘WĞÓÑLL×ÓÕÓ‘T‚ˆ[™[[™Ù]
	Üİ]\ÉÊHOH	ØX›ÜY	È[™[[™Ù]
	İ˜[œÚ][Û‰ÊHOH	ØÛÙK]\]IÂˆ[™[[™Ù]
	Ü™\ÛÛ][Û‰ËßJK™Ù]
	ÚÚ[™	ÊHOH	Ü›ÛYØ˜XÚÉË	Ú˜\[—ØÛÙLL×İ\›Z[˜[Ú\İÜWÛİÛ™\‰ÊBˆ™YY
\Ú[œİ[˜ÙJ[XYÙWÜ™XÙZ\Ü˜]Ë]\ÊH[™[Š[XYÙWÜ™XÙZ\Ü˜]ÊHOHTS—Ñ’U‘WĞÓÑLL×ÒSPQÑWÔ‘PÑRTĞ–UTÂˆ[™ÚJ[XYÙWÜ™XÙZ\Ü˜]ÊHOHTS—Ñ’U‘WĞÓÑLL×ÒSPQÑWÔ‘PÑRTÔÒLM‹ˆ	Ú˜\[—ØÛÙLL×İ\›Z[˜[Ú\İÜWÜ™XÙZ\	ÊBˆ[XYÙHHœÛÛ‹›ØYÊ[XYÙWÜ™XÙZ\Ü˜]ÊBˆ™YY
[XYÙK™Ù]
	ÙÙ[Ü™ÚXSØØ[™]šY]ÙYÛİ\˜ÙIÊHOHTS—Ñ’U‘WĞÓÑLL×ÔÓÕTÑWÔ“ÓÑ‚ˆ[™[
[XYÙK™Ù]
Ù^JHOH[–ÚÙ^WH›ÜˆÙ^H[ˆ
	Ü[[YTÚIË	Ü[[YU™YIË	Ü[[YQY™”ÚLM‰Ëˆ	Ú[XYÙRY	Ë	Ü™]Z[™Y[[YIË	ÜšXÚ[™Ô[[YTÚIË	ØÛÙTØÛÜIË	ØXØÙ\[˜ÙTÛXŞIÊJKˆ	Ú˜\[—ØÛÙLL×İ\›Z[˜[Ú\İÜWÜÛİ\˜ÙIÊBˆÈ™XÛÛœİXİH[[]]X›HLÎHÙ\š[™È[ˆœ›ÛH]È^Xİ[XYÙH™XÙZ\ÂˆÈHÛİ\˜ÙK\[ˆ\Ú\È›İÛÛ™\ÙYÚ]ÛÙTÛİ\˜ÙT[”ÚLM‹ÚXÚˆÈ]][XØ]\ÈH™]š[İ\ÈXØÙ\YÜİSˆ[™˜\šY\ÈÚ]]™H]K‚ˆÙ\š[™ÈHÂˆ	İ™\œÚ[Û‰ÎˆK	ÛX\šÙ]	Îˆ	ØÚ[˜IË	ÛZ[š[][VYX\‰ÎˆŒMˆ	ÜÛİ\˜ÙIÎˆÉÛİÛ™\‰ÎˆÉÜ[’Y	Îˆ	ÍLÍMÎNMIË	Ø][\	Îˆ	ÌIËˆ	Ü™]š\Ú[Û‰Îˆ	Ø™LYNÍØÍMØÙ˜XNM˜MÌ˜YXÍLÍIßKˆ	Ü™XÙZ\ÚLM‰Îˆ	Ø˜LMÍNL™YMÌXÍXMLM˜ŒÍŒYLÙÙLØYMŒ˜™M™˜LŒ˜ŒÌMÍYÍYXMY‰ßKˆ	Ù[˜ŞXÛÜYXIÎˆÉØš[™[™Ô™[X\ÙTÚIÎˆ	ÎÙ™ŒMÌÍYNLNÙŒŒØÎÍL™ÌY™L	Ëˆ	Ù^XİY[™^YÙ\İ	Îˆ	Ø™Œ˜ÍÌ˜ØØLŒYŒLØÌMØÌ˜ŒYXÍÎLMM™ÌÎLYÙÍŒ˜ŒÌ˜‰ßKˆ
ŠÚÙ^Nˆ[XYÙVÚÙ^WH›ÜˆÙ^H[ˆ
	Ü™]Z[™Y[[YIË	Ü[[YTÚIË	Ü[[YU™YIË	Ü[[YQY™”ÚLM‰Ëˆ	Ü[[YQš[\ÉË	ÜšXÚ[™Ô[[YTÚIË	ÜšXÚ[™Ô[[YU™YIË	ØÛÙTØÛÜIË	ØXØÙ\[˜ÙTÛXŞIÊ_Kˆ
ŠÚÙ^Nˆ[XYÙVÉÜÙ\š[™ĞÛÛ\]Xš[]I×VÚÙ^WH›ÜˆÙ^H[ˆ
	ÜšXÚ[™ÕÔÙ\š[™ÑY™”ÚLM‰Ë	ÜšXÚ[™ÕÔÙ\š[™Ñš[\ÉÊ_KˆBˆ™YY
Ø[›ÛšXØ[ÜÚJÙ\š[™ÊHOHTS—Ñ’U‘WĞÓÑLL×ÔÑT•’S‘×ÔS—ÔÒLM‹ˆ	Ú˜\[—ØÛÙLL×İ\›Z[˜[Ú\İÜWÜÙ\š[™×Ü[‰ÊBˆÚXÚÙYØÛÙWÚ[XYÙWÜİÜ˜YÙWÜ›ÛÙŠ[‹[XYÙJBˆ™]\›ˆİ˜[Y]WÜ[Š[‹\›Z[˜[Ú˜\[—Ùš]™OUYJB‚‚ˆÈÓÑLMH›ÛY˜XÚË[™]È\›Z[˜[™XÙZ\İ\š]™Y™[[İ˜[ÙˆBˆÈ˜Z[Y[XYÙKˆ]][XØ]HÛ›HH^Xİ\İÜšXØ[ÛX[\™XÛÜ™[™\‚ˆÈH™\ÛÛ™Y[[ˆ™]™\ˆ™K\™YÚ\İ\ˆHÛ[[YH\È\ŞXX›K‚’TS—Ñ’U‘WĞÓÑLMWÕT“RSSÔSˆHÂˆ	Û[ÙIÎˆ	ØÛÙK]\]IËˆ	ØÛÙTØÛÜIÎˆ	ØØ][ÙËY]\›ÜK[ØØ[]ŒIËˆ	ØXØÙ\[˜ÙTÛXŞIÎˆ	Ù]\›ÜKY[˜İ[Û˜[[ØœÙ\™Y][Z[™Ë]ŒIËˆ	Ü[[YTÚIÎˆ	ÌNXŒ™YYMØ˜Ù™NNNMXÌ™˜Ù˜XÍŒÉËˆ	Ü[[YU™YIÎˆ	ÍLÎYXØØLY˜LM˜ÙŒ˜ÙNÌ˜YNMXN	Ëˆ	Ü[[YQY™”ÚLM‰Îˆ	ÎLØÌNÎÌŒM™ÎLMYMLŒMŒYNXÍ˜MÎMÌØÍXŒ˜™YYLÉËˆ	Ú[XYÙRY	Îˆ	ÜÚLMŒLÌ™YÌÌLMÌÍ™Y˜Ù™LXL™™NÎX˜ÙMXÌLÌÍLNØ˜Œ˜ŒŒYNÌ‰Ëˆ	Ü™]Z[™Y[[YIÎˆ	ØLLŒ˜YYYÎŒ˜ÍŒNÍÌLMXL™YY	ËˆÈH[œİ[YÙ[™\˜][ÛˆØ\È›ÙXÙYHH™]Z[™Y\XØ][Û‹‚ˆÈ]È›ÙXÙ\ˆØ\È™\Ù\™YXÜ›ÜÜÈHÛÙK[Û›H›Û˜XÚÈ
[ˆLNMLLLÌLŠK‚ˆ	ÜšXÚ[™Ô[[YTÚIÎˆ	ØLLŒ˜YYYÎŒ˜ÍŒNÍÌLMXL™YY	Ëˆ	ØÛÛ›Û\”ÚIÎˆ	ÍØØLÙ™MÙYYÍLÌÍ™MÍŒNXÍÌÉËŸB’TS—Ñ’U‘WĞÓÑLMWÓÕÓ‘TˆHÂˆ	Ü[’Y	Îˆ	ÍLŒÎL‰Ëˆ	Ø][\	Îˆ	ÌIËˆ	Ü™]š\Ú[Û‰Îˆ	ÍØØLÙ™MÙYYÍLÌÍ™MÍŒNXÍÌÉËŸB’TS—Ñ’U‘WĞÓÑLMWĞT“Õ‘QÔÓÕTÑWÔÒHH	Ì˜XMÙYÎLÌ˜ÌXLLÍØMM™M˜L˜ØMÎMÌ‰Â’TS—Ñ’U‘WĞÓÑLMWÔ‘URS‘QÒSPQÑHH	ÜÚLM˜˜LM˜ŒŒŒMØ™ŒÌÍYYŒ˜ÌŒMŒMÙŒ˜LÙNMNY˜MŒ˜™LŒØÍL™™MLIÂ’TS—Ñ’U‘WĞÓÑLMWÒSPQÑWÔ‘PÑRTÔÒLMˆH	ØÍLÌMŒL™˜ÌNØLYMŒ™MYXŒÌØÌÎ˜XMŒ˜ÌÙLYŒXØÌØ‰Â’TS—Ñ’U‘WĞÓÑLMWÒSPQÑWÔ‘PÑRTĞ–UTÈHLLLŒÌÂ’TS—Ñ’U‘WĞÓÑLMWÔÕÔQÑWÔÒLMˆH	Ì™YÌ˜˜XŒÍ™YLÌMÌ™NM™ŒŒØØMYXÍXÎLXÍYØLŒ˜Í™XL˜ÙNIÂ’TS—Ñ’U‘WĞÓÑLMWÔÑT•’S‘×ÔS—ÔÒLMˆH	ØÎXÙMÍLMÍŒÙMX˜LŒLMLMLŒÍLXMMÌŒMÍ	Â’TS—Ñ’U‘WĞÓÑLMWÔÓÕTÑWÔ“ÓÑˆHÂˆ	İ™\œÚ[Û‰ÎˆKˆ	ÚÚ[™	Îˆ	Ú˜\[‹[˜][Û˜[Yš]™K\Ûİ\˜ÙK]ŒIËˆ	Ü™]Z[™Y[[YIÎˆ	ØLLŒ˜YYYÎŒ˜ÍŒNÍÌLMXL™YY	Ëˆ	Ü[[YTÚIÎˆ	ÌNXŒ™YYMØ˜Ù™NNNMXÌ™˜Ù˜XÍŒÉËˆ	Ü[[YU™YIÎˆ	ÍLÎYXØØLY˜LM˜ÙŒ˜ÙNÌ˜YNMXN	Ëˆ	Ü[[YQY™”ÚLM‰Îˆ	ÎLØÌNÎÌŒM™ÎLMYMLŒMŒYNXÍ˜MÎMÌØÍXŒ˜™YYLÉËˆ	ÛX[šY™\İÚLM‰Îˆ	Ì™ÌMÌMY˜ÙX™™˜™Y˜ŒYYMX˜MÌMŒÙ˜MLMXØÙŒL™	Ëˆ	Ùš[\ÉÎˆËŸB‚‚™YˆÚXÚÙYÚ˜\[—Ùš]™WØÛÙLMWİ\›Z[˜[Ü[Š[‹[XYÙWÜ™XÙZ\Ü˜]Ë[[
N‚ˆ™YY
[
[‹™Ù]
Ù^JHOH˜[YH›ÜˆÙ^K˜[YH[ˆTS—Ñ’U‘WĞÓÑLMWÕT“RSSÔS‹š][\Ê
JBˆ[™	ØÛİ[XØÙ\[˜ÙIÈ›İ[ˆ[‹	Ú˜\[—ØÛÙLMWİ\›Z[˜[Ú\İÜWÜ[‰ÊBˆ™YY
\Ú[œİ[˜ÙJ[[Xİ
H[™[[™Ù]
	ÛİÛ™\‰ÊHOHTS—Ñ’U‘WĞÓÑLMWÓÕÓ‘T‚ˆ[™[[™Ù]
	Üİ]\ÉÊHOH	ØX›ÜY	È[™[[™Ù]
	İ˜[œÚ][Û‰ÊHOH	ØÛÙK]\]IÂˆ[™[[™Ù]
	Ü™\ÛÛ][Û‰ËßJK™Ù]
	ÚÚ[™	ÊHOH	Ü›ÛYØ˜XÚÉË	Ú˜\[—ØÛÙLMWİ\›Z[˜[Ú\İÜWÛİÛ™\‰ÊBˆ™YY
\Ú[œİ[˜ÙJ[XYÙWÜ™XÙZ\Ü˜]Ë]\ÊH[™[Š[XYÙWÜ™XÙZ\Ü˜]ÊHOHTS—Ñ’U‘WĞÓÑLMWÒSPQÑWÔ‘PÑRTĞ–UTÂˆ[™ÚJ[XYÙWÜ™XÙZ\Ü˜]ÊHOHTS—Ñ’U‘WĞÓÑLMWÒSPQÑWÔ‘PÑRTÔÒLM‹ˆ	Ú˜\[—ØÛÙLMWİ\›Z[˜[Ú\İÜWÜ™XÙZ\	ÊBˆ[XYÙHHœÛÛ‹›ØYÊ[XYÙWÜ™XÙZ\Ü˜]ÊBˆ™YY
[XYÙK™Ù]
	Ù]\›ÜSØØ[™]šY]ÙYÛİ\˜ÙIÊHOHTS—Ñ’U‘WĞÓÑLMWÔÓÕTÑWÔ“ÓÑ‚ˆ[™[
[XYÙK™Ù]
Ù^JHOH[–ÚÙ^WH›ÜˆÙ^H[ˆ
	Ü[[YTÚIË	Ü[[YU™YIË	Ü[[YQY™”ÚLM‰Ëˆ	Ú[XYÙRY	Ë	Ü™]Z[™Y[[YIË	ØÛÙTØÛÜIË	ØXØÙ\[˜ÙTÛXŞIÊJKˆ	Ú˜\[—ØÛÙLMWİ\›Z[˜[Ú\İÜWÜÛİ\˜ÙIÊBˆÈH[XYÙH[œÈHÛÛ\\š\ÛÛˆ˜\Ù[[™K[™\[™[HÙˆHXİX[ˆÈ]H›ÙXÙ\ˆ]][XØ]YHH™YXÙ\ÜÛÜˆ[™›Û˜XÚÈ™XÙZ\Ë‚ˆ™YY
[XYÙK™Ù]
	ÜšXÚ[™Ô[[YTÚIÊHOH	ÍÍŒÌÎLŒŒØÎNNLM˜˜ÙYY˜™ŒLLØÌLÍ™™LMIÂˆ[™[XYÙK™Ù]
	ÜšXÚ[™Ô[[YU™YIÊHOH	Ù™˜ÌYŒMÌLÌM˜™˜ŒÍÍ™ŒYNLYÌÌÍ™˜ŒÉÂˆ[™[–ÉÜšXÚ[™Ô[[YTÚI×HOH[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	ÜšXÚ[™Ô[[YTÚIÊBˆ[™[–ÉÜšXÚ[™Ô[[YTÚI×HOH[[™Ù]
	ØØ[™Y]IËßJK™Ù]
	ÜšXÚ[™Ô[[YTÚIÊKˆ	Ú˜\[—ØÛÙLMWİ\›Z[˜[Ú\İÜWÜšXÚ[™ÉÊBˆÈ™XÛÛœİXİH[[]]X›H˜Ù\š[™È[ˆœ›ÛH]È^Xİ[XYÙH™XÙZ\ÂˆÈHÛİ\˜ÙK\[ˆ\Ú\È›İÛÛ™\ÙYÚ]ÛÙTÛİ\˜ÙT[”ÚLM‹ÚXÚˆÈ]][XØ]\ÈH™]š[İ\ÈXØÙ\YÜİSˆ[™˜\šY\ÈÚ]]™H]K‚ˆÙ\š[™ÈHÂˆ	İ™\œÚ[Û‰ÎˆK	ÛX\šÙ]	Îˆ	ØÚ[˜IË	ÛZ[š[][VYX\‰ÎˆŒMˆ	ÜÛİ\˜ÙIÎˆÉÛİÛ™\‰ÎˆÉÜ[’Y	Îˆ	ÍLÍMÎNMIË	Ø][\	Îˆ	ÌIËˆ	Ü™]š\Ú[Û‰Îˆ	Ø™LYNÍØÍMØÙ˜XNM˜MÌ˜YXÍLÍIßKˆ	Ü™XÙZ\ÚLM‰Îˆ	Ø˜LMÍNL™YMÌXÍXMLM˜ŒÍŒYLÙÙLØYMŒ˜™M™˜LŒ˜ŒÌMÍYÍYXMY‰ßKˆ	Ù[˜ŞXÛÜYXIÎˆÉØš[™[™Ô™[X\ÙTÚIÎˆ	ÎÙ™ŒMÌÍYNLNÙŒŒØÎÍL™ÌY™L	Ëˆ	Ù^XİY[™^YÙ\İ	Îˆ	Ø™Œ˜ÍÌ˜ØØLŒYŒLØÌMØÌ˜ŒYXÍÎLMM™ÌÎLYÙÍŒ˜ŒÌ˜‰ßKˆ
ŠÚÙ^Nˆ[XYÙVÚÙ^WH›ÜˆÙ^H[ˆ
	Ü™]Z[™Y[[YIË	Ü[[YTÚIË	Ü[[YU™YIË	Ü[[YQY™”ÚLM‰Ëˆ	Ü[[YQš[\ÉË	ÜšXÚ[™Ô[[YTÚIË	ÜšXÚ[™Ô[[YU™YIË	ØÛÙTØÛÜIË	ØXØÙ\[˜ÙTÛXŞIÊ_Kˆ
ŠÚÙ^Nˆ[XYÙVÉÜÙ\š[™ĞÛÛ\]Xš[]I×VÚÙ^WH›ÜˆÙ^H[ˆ
	ÜšXÚ[™ÕÔÙ\š[™ÑY™”ÚLM‰Ë	ÜšXÚ[™ÕÔÙ\š[™Ñš[\ÉÊ_KˆBˆ™YY
Ø[›ÛšXØ[ÜÚJÙ\š[™ÊHOHTS—Ñ’U‘WĞÓÑLMWÔÑT•’S‘×ÔS—ÔÒLM‹ˆ	Ú˜\[—ØÛÙLMWİ\›Z[˜[Ú\İÜWÜÙ\š[™×Ü[‰ÊBˆİÜ˜YÙHHÚXÚÙYØÛÙWÚ[XYÙWÜİÜ˜YÙWÜ›ÛÙŠ[‹[XYÙJBˆ™YY
Ø[›ÛšXØ[ÜÚJİÜ˜YÙJHOHTS—Ñ’U‘WĞÓÑLMWÔÕÔQÑWÔÒLM‹	Ú˜\[—ØÛÙLMWİ\›Z[˜[Ú\İÜWÜİÜ˜YÙIÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOBˆTS—Ñ’U‘WĞÓÑLMWÕT“RSSÔS–ÉÜ™]Z[™Y[[YI×K	Ú˜\[—ØÛÙLMWİ\›Z[˜[Ú\İÜWÜ\™[	ÊBˆ™]\›ˆİ˜[Y]WÜ[Š[‹\›Z[˜[Û˜][Û˜[UYJB‚‚™Yˆ˜[Y]WÜ[Š[ŠN‚ˆˆˆ[[š]\Ş[Y[[™Ü™[˜\H™XÛİ™\H]È\ÙHHXİ]™H›Ùš[Kˆˆˆ‚ˆ™]\›ˆİ˜[Y]WÜ[Š[ŠB‚‚™Yˆ˜[Y]Wİ\›Z[˜[Ü›Û˜XÚ×Ü[Š[‹[XYÙWÜ™XÙZ\Ü˜]ÏS›Û™K
‹\›Z[˜[Ú[[S›Û™JN‚ˆˆˆ”™XYÛ™H^Xİ\İÜšXØ[[XYÙHÛ›H[œÚYH™\ÛÛ™Y›Û˜XÚÈÛX[\‚‚ˆHØ[\ˆÙ\\˜][Hš[™ÈHš]˜]H[[[˜Ú[™ÙYXØÙ\Yİ]Kˆ›Û˜XÚÈ™XÙZ\™]\™YYš[\È›ÛÙˆ[™›İÜİØÚÜËˆ›È[œ]›YÈØ[‚ˆ[˜X›H\È][ˆ˜[Y]WÜ[ˆÜˆ[H\Ş[Y[Ü™XÛİ™\H›İØÛÛ‚ˆˆˆ‚ˆYˆ[‹™Ù]
	Ü[[YTÚIÊHOHTS—Ñ’U‘WĞÓÑLLWÕT“RSSÔS–ÉÜ[[YTÚI×N‚ˆ™]\›ˆÚXÚÙYÚ˜\[—Ùš]™WØÛÙLLWİ\›Z[˜[Ü[Š[‹[XYÙWÜ™XÙZ\Ü˜]Ë\›Z[˜[Ú[[
BˆYˆ[‹™Ù]
	Ü[[YTÚIÊHOHTS—Ñ’U‘WĞÓÑLL—ÕT“RSSÔS–ÉÜ[[YTÚI×N‚ˆ™]\›ˆÚXÚÙYÚ˜\[—Ùš]™WØÛÙLL—İ\›Z[˜[Ü[Š[‹[XYÙWÜ™XÙZ\Ü˜]Ë\›Z[˜[Ú[[
BˆYˆ[‹™Ù]
	Ü[[YTÚIÊHOHTS—Ñ’U‘WĞÓÑLL×ÕT“RSSÔS–ÉÜ[[YTÚI×N‚ˆ™]\›ˆÚXÚÙYÚ˜\[—Ùš]™WØÛÙLL×İ\›Z[˜[Ü[Š[‹[XYÙWÜ™XÙZ\Ü˜]Ë\›Z[˜[Ú[[
BˆYˆ[‹™Ù]
	Ü[[YTÚIÊHOHTS—Ñ’U‘WĞÓÑLMWÕT“RSSÔS–ÉÜ[[YTÚI×N‚ˆ™]\›ˆÚXÚÙYÚ˜\[—Ùš]™WØÛÙLMWİ\›Z[˜[Ü[Š[‹[XYÙWÜ™XÙZ\Ü˜]Ë\›Z[˜[Ú[[
BˆYˆ[‹™Ù]
	Ü[[YTÚIÊHOHÔ‘QS—ĞÓÑLLLWÕT“RSSÔS–ÉÜ[[YTÚI×N‚ˆ™]\›ˆ˜[Y]WÜ[Š[ŠBˆ™YY
[
[‹™Ù]
Ù^JHOH˜[YH›ÜˆÙ^K˜[YH[ˆÔ‘QS—ĞÓÑLLLWÕT“RSSÔS‹š][\Ê
JBˆ[™	ØÛİ[XØÙ\[˜ÙIÈ›İ[ˆ[‹	ÙÜ™Y[—İ\›Z[˜[Ú\İÜWÜ[‰ÊBˆ™YY
\Ú[œİ[˜ÙJ[XYÙWÜ™XÙZ\Ü˜]Ë]\ÊH[™[Š[XYÙWÜ™XÙZ\Ü˜]ÊHOHÔ‘QS—ĞÓÑLLLWÒSPQÑWÔ‘PÑRTĞ–UTÂˆ[™ÚJ[XYÙWÜ™XÙZ\Ü˜]ÊHOHÔ‘QS—ĞÓÑLLLWÒSPQÑWÔ‘PÑRTÔÒLM‹	ÙÜ™Y[—İ\›Z[˜[Ú\İÜWÜ™XÙZ\	ÊBˆ›ÛÙˆH[‹™Ù]
	ØÛÙR[XYÙTİÜ˜YÙT›ÛÙ‰ÊBˆ™YY
\Ú[œİ[˜ÙJ›ÛÙ‹Xİ
H[™›ÛÙ‹™Ù]
	Ú[XYÙT™XÙZ\ÚLM‰ÊHOHÔ‘QS—ĞÓÑLLLWÒSPQÑWÔ‘PÑRTÔÒLM‹ˆ	ÙÜ™Y[—İ\›Z[˜[Ú\İÜWÜ™XÙZ\	ÊBˆÈH›Ü›X[İÜ˜YÙK\›ÛÙˆ˜[Y]Üˆ[ÛÈš[™È\È\ÚÈH^XİˆÈ[XYÙK\™XÙZ\\ØÜš\Üˆ[ˆSˆ[™ÚXÚÜÈH[˜Ú[™ÙY[XYÙH›ÛÙ‹‚ˆ™]\›ˆİ˜[Y]WÜ[Š[‹\›Z[˜[ÙÜ™Y[UYJB‚‚™Yˆİ˜[Y]WÜ[Š[‹
‹\›Z[˜[ÙÜ™Y[Q˜[ÙK\›Z[˜[Ú˜\[—Ùš]™OQ˜[ÙK\›Z[˜[Û˜][Û˜[Q˜[ÙJN‚ˆYˆ	Ú˜\[Ø[™Y]UØ\›]\ÛXŞIÈ[ˆ[‚ˆ™YY
˜\[—ØØ[™Y]WÜÛXŞJ[ŠK	Ú˜\[—ØØ[™Y]WÜÛXŞWÜØÛÜIÊBˆÈZ[H]H™Yœ™\Ú™]Z[œÈH]][XØ]Y[›š[™È[XYÙKˆÛ›HBˆÈÛÙH[œİ[][ÛˆX^H˜[YHH™XÙY[™È[XYÙHÜˆ]XÚÛÙH›ÛÙœË‚ˆYˆÙ[™\˜][Û—İ\]J[ŠH[™[‹™Ù]
	Ü[[YTÚIÊH[ˆ
TS—Ô‘PÓÕ‘T–WÔ•S•SQKTS—Ñ’T”ÕÔ‘TÕS×Ô•S•SQKTS—ÓQ‘PÖPÓWÔ•S•SQJN‚ˆ›ÛÙ‹™XYHH

TS—Ô‘PÓÕ‘T–WÑVPÕÔÓÕTÑWÔ“ÓÑ‹˜\[—Ü™XÛİ™\WÜ™[X\ÙWØš[™[™×Ü™XYJHYˆ[–ÉÜ[[YTÚI×HOHTS—Ô‘PÓÕ‘T–WÔ•S•SQH[ÙH
TS—Ñ’T”ÕÔ‘TÕS×ÑVPÕÔÓÕTÑWÔ“ÓÑ‹˜\[—Ùš\œİÜ™\İ[×Ü™[X\ÙWØš[™[™×Ü™XYJBˆYˆ[–ÉÜ[[YTÚI×HOHTS—Ñ’T”ÕÔ‘TÕS×Ô•S•SQH[ÙBˆ
TS—ÓQ‘PÖPÓWÑVPÕÔÓÕTÑWÔ“ÓÑ‹˜\[—ÛY™XŞXÛWÜ™[X\ÙWØš[™[™×Ü™XYJJBˆ™YY
™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOH›ÛÙ–ÉÜ[[YTÚI×Bˆ[™[
[‹™Ù]
Ù^JHOH›ÛÙ–ÚÙ^WH›ÜˆÙ^H[ˆ
	Ü[[YTÚIË	Ü[[YU™YIË	Ü[[YQY™”ÚLM‰ÊJBˆ[™›İ[JÙ^H[ˆ[ˆ›ÜˆÙ^H[ˆ
	ØÛÙTØÛÜIË	ØXØÙ\[˜ÙTÛXŞIË	ØÛİ[XØÙ\[˜ÙIËˆ	ØÛÙTÛİ\˜ÙT[”ÚLM‰Ë	ØÛÙTÛİ\˜ÙSÜ˜XÛTÚLM‰Ë	ØÛÙR[XYÙTİÜ˜YÙT›ÛÙ‰Ë	Ú˜\[Ø[™Y]UØ\›]\ÛXŞIËˆ	Ù]\›ÜU\™Ù]	Ë	ÚÛÜ™XU\™Ù]	Ë	İXYU\™Ù]	Ë	ÙÜ™Y[•\™Ù]	Ë	ÙÙ[Ü™ÚXU\™Ù]	Ë	Ü™\Ù\™YÛÜ™XU\™Ù]	Ëˆ	Ü™\Ù\™YXYU\™Ù]	Ë	Ü™\Ù\™YÜ™Y[•\™Ù]	Ë	Ü™\Ù\™YÙ[Ü™ÚXU\™Ù]	Ë	Ü™\Ù\™Y]\›ÜU\™Ù]	ÊJKˆ	Ú˜\[—Ü™]Z[™YÙÙ[™\˜][Û—ÚY[]IÊBˆÈHÛÛ[[ÛˆXØÙ\YÜ™YXÙ\ÜÛÜˆÚXÚÈ™[İÈ]][XØ]\ÈH^XİˆÈ[XYÙK›ÙXÙ\ˆ˜[œÚ][Û‹™]ÈÙ[™\˜][Ûˆ[™Üİ™XÙZ\‚ˆ[Yˆ[‹™Ù]
	Ü[[YTÚIÊHOHTS—Ô‘PÓÕ‘T–WÔ•S•SQN‚ˆ™YY
ÛÙWİ\]J[ŠH[™˜\[—Ü™XÛİ™\WÚY[]J[ŠH[™˜\[—Ü™XÛİ™\WÜ™[X\ÙWØš[™[™×Ü™XYJ
Kˆ	Ú˜\[—Ü™XÛİ™\WÚY[]IÊBˆš[Ü\[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJBˆ™YY
š[Ü‹™Ù]
	Ü[[YTÚIÊHOHTS—Ô‘PÓÕ‘T–WÔ‘URS‘QÔ•S•SQBˆ[™š[Ü‹™Ù]
	Ú[XYÙRY	ÊHOHTS—Ô‘PÓÕ‘T–WÔ‘URS‘QÒSPQÑK	Ú˜\[—Ü™XÛİ™\WÜ\™[	ÊBˆ[Yˆ[‹™Ù]
	Ü[[YTÚIÊHOHTS—Ñ’T”ÕÔ‘TÕS×Ô•S•SQN‚ˆ™YY
ÛÙWİ\]J[ŠH[™˜\[—Ùš\œİÜ™\İ[×ÚY[]J[ŠH[™˜\[—Ùš\œİÜ™\İ[×Ü™[X\ÙWØš[™[™×Ü™XYJ
Kˆ	Ú˜\[—Ùš\œİÜ™\İ[×ÚY[]IÊBˆš[Ü\[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJBˆ™YY
š[Ü‹™Ù]
	Ü[[YTÚIÊHOHTS—Ñ’T”ÕÔ‘TÕS×Ô‘URS‘QÔ•S•SQBˆ[™š[Ü‹™Ù]
	Ú[XYÙRY	ÊHOHTS—Ñ’T”ÕÔ‘TÕS×Ô‘URS‘QÒSPQÑK	Ú˜\[—Ùš\œİÜ™\İ[×Ü\™[	ÊBˆ[Yˆ[‹™Ù]
	Ü[[YTÚIÊHOHTS—ÓQ‘PÖPÓWÔ•S•SQN‚ˆ™YY
ÛÙWİ\]J[ŠH[™˜\[—ÛY™XŞXÛWÚY[]J[ŠH[™˜\[—ÛY™XŞXÛWÜ™[X\ÙWØš[™[™×Ü™XYJ
Kˆ	Ú˜\[—ÛY™XŞXÛWÚY[]IÊBˆš[Ü\[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJBˆ™YY
š[Ü‹™Ù]
	Ü[[YTÚIÊHOHTS—ÓQ‘PÖPÓWÔ‘URS‘QÔ•S•SQBˆ[™š[Ü‹™Ù]
	Ú[XYÙRY	ÊHOHTS—ÓQ‘PÖPÓWÔ‘URS‘QÒSPQÑK	Ú˜\[—ÛY™XŞXÛWÜ\™[	ÊB‚ˆYˆ[‹™Ù]
	Ü[[YTÚIÊHOHTS—ÓUSÓSÔÕPĞÑTÔÓÔ—Ô•S•SQN‚ˆ™YY
ÛÙWİ\]J[ŠH[™˜\[—Û˜][Û˜[ÜİXØÙ\ÜÛÜ—ÚY[]J[ŠH[™˜\[—Û˜][Û˜[ÜİXØÙ\ÜÛÜ—Ü™[X\ÙWØš[™[™×Ü™XYJ
Kˆ	Ú˜\[—Û˜][Û˜[ÜİXØÙ\ÜÛÜ—ÚY[]IÊBˆš[Ü\[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJBˆ™YY
š[Ü‹™Ù]
	Ü[[YTÚIÊHOHTS—ÓUSÓSÔÕPĞÑTÔÓÔ—Ô‘URS‘QÔ•S•SQBˆ[™š[Ü‹™Ù]
	Ú[XYÙRY	ÊHOHTS—ÓUSÓSÔÕPĞÑTÔÓÔ—Ô‘URS‘QÒSPQÑK	Ú˜\[—Û˜][Û˜[ÜİXØÙ\ÜÛÜ—Ü\™[	ÊB‚ˆ]\›ÜWİ[Z[™ÈH\›Z[˜[Û˜][Û˜[Üˆ]\›ÜWÛØœÙ\™Yİ[Z[™Ê[ŠHÜˆ˜\[—ØÛÛXš[™YÚY[]J[ŠBˆ™YY
[‹™Ù]
	Û[ÙIÊH[ˆ
›Û™K	ÙÙ[™\˜][Û‹]\]IË	ØÛÙK]\]IÊK	Ü[—Û[ÙIÊBˆYˆ˜\[—ØÛÛXš[™YÚY[]J[ŠHÜˆ[‹™Ù]
	ØÛÙTØÛÜIÊHOHUT“ÔWÓĞĞSĞÓÑWÔĞÓÔHÜˆÛÙWİ\]J[ŠH[™
ˆUT“ÔWÓĞĞSÑVPÕÔÓÕTÑWÔ“ÓÑ‹™Ù]
	Ü[[YTÚIÊHOH	Ì	È
ˆ[™[‹™Ù]
	Ü[[YTÚIÊHOHUT“ÔWÓĞĞSÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×JN‚ˆ™YY
ÛÙWİ\]J[ŠH[™
]\›ÜWÛØØ[ÚY[]J[ŠHÜˆ\›Z[˜[Û˜][Û˜[
K	Ù]\›ÜWØÛÙWÚY[]IÊBˆÚXÚÙYÙ]\›ÜWİ\™Ù]
[‹™Ù]
	Ù]\›ÜU\™Ù]	ÊJNØÚXÚÙYÙ]\›ÜWÜ™\Ù\™Yİ\™Ù]Ê[ŠBˆYˆ˜\[—Ü™XÛİ™\WÚY[]J[ŠN‚ˆ™YY
˜\[—Ü™XÛİ™\WÜ™[X\ÙWØš[™[™×Ü™XYJ
K	Ú˜\[—Ü™XÛİ™\WÜ\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHTS—Ô‘PÓÕ‘T–WÔ‘URS‘QÔ•S•SQK	Ú˜\[—Ü™XÛİ™\WÜ\™[	ÊBˆYˆ˜\[—Ùš\œİÜ™\İ[×ÚY[]J[ŠN‚ˆ™YY
˜\[—Ùš\œİÜ™\İ[×Ü™[X\ÙWØš[™[™×Ü™XYJ
K	Ú˜\[—Ùš\œİÜ™\İ[×Ü\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHTS—Ñ’T”ÕÔ‘TÕS×Ô‘URS‘QÔ•S•SQK	Ú˜\[—Ùš\œİÜ™\İ[×Ü\™[	ÊBˆYˆ˜\[—ÛY™XŞXÛWÚY[]J[ŠN‚ˆ™YY
˜\[—ÛY™XŞXÛWÜ™[X\ÙWØš[™[™×Ü™XYJ
K	Ú˜\[—ÛY™XŞXÛWÜ\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHTS—ÓQ‘PÖPÓWÔ‘URS‘QÔ•S•SQK	Ú˜\[—ÛY™XŞXÛWÜ\™[	ÊBˆYˆ˜\[—Û˜][Û˜[ÜİXØÙ\ÜÛÜ—ÚY[]J[ŠN‚ˆ™YY
˜\[—Û˜][Û˜[ÜİXØÙ\ÜÛÜ—Ü™[X\ÙWØš[™[™×Ü™XYJ
K	Ú˜\[—Û˜][Û˜[ÜİXØÙ\ÜÛÜ—Ü\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHTS—ÓUSÓSÔÕPĞÑTÔÓÔ—Ô‘URS‘QÔ•S•SQK	Ú˜\[—Û˜][Û˜[ÜİXØÙ\ÜÛÜ—Ü\™[	ÊBˆYˆ˜\[—Û˜][Û˜[ÚY[]J[ŠN‚ˆ™YY
˜\[—Û˜][Û˜[Ü™[X\ÙWØš[™[™×Ü™XYJ
K	Ú˜\[—Û˜][Û˜[Ü\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHTS—ÓUSÓSÔ‘URS‘QÔ•S•SQK	Ú˜\[—Û˜][Û˜[Ü\™[	ÊBˆYˆ˜\[—Û˜][Û˜[Ú[š]X[ÚY[]J[ŠN‚ˆ™YY
˜\[—Û˜][Û˜[Ú[š]X[Ü™[X\ÙWØš[™[™×Ü™XYJ
K	Ú˜\[—Û˜][Û˜[Ú[š]X[Ü\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHTS—ÓUSÓSÒS’UPSÔ‘URS‘QÔ•S•SQK	Ú˜\[—Û˜][Û˜[Ú[š]X[Ü\™[	ÊBˆYˆØ][Ù×ÚY[]WÚY[]J[ŠN‚ˆ™YY
Ø][Ù×ÚY[]WÜ™[X\ÙWØš[™[™×Ü™XYJ
K	ØØ][Ù×ÚY[]WÜ\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHĞUSÑ×ÒQS•UWÔ‘URS‘QÔ•S•SQK	ØØ][Ù×ÚY[]WÜ\™[	ÊBˆYˆ˜\[—Ùš]™WØÛÛ\]WÚY[]J[ŠN‚ˆ™YY
˜\[—Ùš]™WØÛÛ\]WÜ™[X\ÙWØš[™[™×Ü™XYJ
K	Ú˜\[—Ùš]™WØÛÛ\]WÜ\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHTS—Ñ’U‘WĞÓÓTUWÔ‘URS‘QÔ•S•SQK	Ú˜\[—Ùš]™WØÛÛ\]WÜ\™[	ÊBˆYˆ˜\[—Ùš]™WÜÜYYÚY[]J[ŠN‚ˆ™YY
˜\[—Ùš]™WÜÜYYÜ™[X\ÙWØš[™[™×Ü™XYJ
K	Ú˜\[—Ùš]™WÜÜYYÜ\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHTS—Ñ’U‘WÔÔQQÔ‘URS‘QÔ•S•SQK	Ú˜\[—Ùš]™WÜÜYYÜ\™[	ÊBˆYˆØ][Ù×Ø]ÙÚY[]J[ŠN‚ˆ™YY
Ø][Ù×Ø]ÙÜ™[X\ÙWØš[™[™×Ü™XYJ
K	ØØ][Ù×Ø]ÙÜ\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHĞUSÑ×ĞUÑÔ‘URS‘QÔ•S•SQK	ØØ][Ù×Ø]ÙÜ\™[	ÊBˆYˆØ][Ù×Øœ˜[™Û[Ù[ÚY[]J[ŠN‚ˆ™YY
Ø][Ù×Øœ˜[™Û[Ù[Ü™[X\ÙWØš[™[™×Ü™XYJ
K	ØØ][Ù×Øœ˜[™Û[Ù[Ü\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHĞUSÑ×Ğ”S‘ÓSÑSÔ‘URS‘QÔ•S•SQK	ØØ][Ù×Øœ˜[™Û[Ù[Ü\™[	ÊBˆYˆØ][Ù×Ü™XÛİ™\WÚY[]J[ŠN‚ˆ™YY
Ø][Ù×Ü™XÛİ™\WÜ™[X\ÙWØš[™[™×Ü™XYJ
K	ØØ][Ù×Ü™XÛİ™\WÜ\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHĞUSÑ×Ô‘PÓÕ‘T–WÔ‘URS‘Q	ØØ][Ù×Ü™XÛİ™\WÜ\™[	ÊBˆYˆ]\›ÜWÛ[Ù[ÜÙX\˜ÚÜÜYYÚY[]J[ŠN‚ˆ™YY
]\›ÜWÛ[Ù[ÜÙX\˜ÚÜÜYYÜ™[X\ÙWØš[™[™×Ü™XYJ
K	Ù]\›ÜWÛ[Ù[ÜÙX\˜ÚÜÜYYÜ\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHUT“ÔWÓSÑSÔÑPTÒÔÔQQÔ‘URS‘Q	Ù]\›ÜWÛ[Ù[ÜÙX\˜ÚÜÜYYÜ\™[	ÊBˆYˆ]\›ÜWÛ[Ù[ÜÙX\˜ÚÚY[]J[ŠN‚ˆ™YY
]\›ÜWÛ[Ù[ÜÙX\˜ÚÜ™[X\ÙWØš[™[™×Ü™XYJ
K	Ù]\›ÜWÛ[Ù[ÜÙX\˜ÚÜ\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHUT“ÔWÓSÑSÔÑPTÒÔ‘URS‘Q	Ù]\›ÜWÛ[Ù[ÜÙX\˜ÚÜ\™[	ÊBˆYˆ˜\[—Ùš]™WÜYÙWÙš[Ù]\›ÜWÚY[]J[ŠN‚ˆ™YY
˜\[—Ùš]™WÜYÙWÙš[Ù]\›ÜWÜ™[X\ÙWØš[™[™×Ü™XYJ
K	Ú˜\[—ÜYÙWÙš[Ù]\›ÜWÜ\™[ØXØÙ\[˜ÙWİ[˜›İ[™	ÊBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ü[[YTÚIÊHOHTS—Ñ’U‘WÔQÑWÑ’SÑUT“ÔWÔ‘URS‘Q	Ú˜\[—ÜYÙWÙš[Ù]\›ÜWÜ\™[	ÊBˆ™]Z[™YÚ[XYÙHHTS—Ñ’U‘WĞÓÑLMWÔ‘URS‘QÒSPQÑHYˆ\›Z[˜[Û˜][Û˜[[ÙH]\›ÜWÙ˜[Z[WÜ™]Z[™YÚ[XYÙJ[ŠBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ú[XYÙRY	ÊHOH™]Z[™YÚ[XYÙK	Ù]\›ÜWÜ™]Z[™YÚ[XYÙIÊBˆ[Yˆ	Ù]\›ÜU\™Ù]	È[ˆ[ˆÜˆ	Ü™\Ù\™YÙ[Ü™ÚXU\™Ù]	È[ˆ[‚ˆ™YY
˜[ÙK	Ù]\›ÜWİ\™Ù]ÜØÛÜIÊBˆYˆ[‹™Ù]
	ØÛÙTØÛÜIÊHOHÑSÔ‘ÒPWÓĞĞSĞÓÑWÔĞÓÔHÜˆÛÙWİ\]J[ŠH[™
ˆ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÑSÔ‘ÒPWÓĞĞSÔ‘URS‘QˆÜˆÑSÔ‘ÒPWÓĞĞSÑVPÕÔÓÕTÑWÔ“ÓÑ‹™Ù]
	Ü[[YTÚIÊH\È›İ›Û™H[™[‹™Ù]
	Ü[[YTÚIÊHOHÑSÔ‘ÒPWÓĞĞSÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×JN‚ˆ™YY
ÛÙWİ\]J[ŠH[™
Ù[Ü™ÚXWÛØØ[ÚY[]J[ŠHÜˆ\›Z[˜[Ú˜\[—Ùš]™JK	ÙÙ[Ü™ÚXWØÛÙWÚY[]IÊBˆÚXÚÙYÙÙ[Ü™ÚXWİ\™Ù]
[‹™Ù]
	ÙÙ[Ü™ÚXU\™Ù]	ÊJBˆÚXÚÙYÚÛÜ™XWİ\™Ù]
[‹™Ù]
	Ü™\Ù\™YÛÜ™XU\™Ù]	ÊJBˆÚXÚÙYİXYWİ\™Ù]
[‹™Ù]
	Ü™\Ù\™YXYU\™Ù]	ÊJBˆÚXÚÙYÙÜ™Y[—İ\™Ù]
[‹™Ù]
	Ü™\Ù\™YÜ™Y[•\™Ù]	ÊJBˆÚXÚÙYÙÙ[Ü™ÚXWØ[™YÚÛ›İÛYÙJ[‹™Ù]
	ÙÙ[Ü™ÚXP[™YÛ›İÛYÙIÊJBˆ™]Z[™YÚ[XYÙHHTS—Ñ’U‘WĞÓÑLLWÔ‘URS‘QÒSPQÑHYˆ\›Z[˜[Ú˜\[—Ùš]™H[ÙHÙ[Ü™ÚXWÜ›Ùš[WÜ™]Z[™YÚ[XYÙJ[ŠBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ú[XYÙRY	ÊHOH™]Z[™YÚ[XYÙBˆ[™[–ÉÙÙ[Ü™ÚXP[™YÛ›İÛYÙI×VÉÚ[XYÙRY	×HOH™]Z[™YÚ[XYÙK	ÙÙ[Ü™ÚXWÜ™]Z[™YÚ[XYÙIÊBˆ[Yˆ	ÙÙ[Ü™ÚXU\™Ù]	È[ˆ[ˆÜˆ	Ü™\Ù\™YÜ™Y[•\™Ù]	È[ˆ[ˆ[™›İ]\›ÜWİ[Z[™ÈÜˆ	ÙÙ[Ü™ÚXP[™YÛ›İÛYÙIÈ[ˆ[‚ˆ™YY
˜[ÙK	ÙÙ[Ü™ÚXWİ\™Ù]ÜØÛÜIÊBˆYˆ[‹™Ù]
	ØÛÙTØÛÜIÊHOHÔ‘QS—ÓĞĞSĞÓÑWÔĞÓÔHÜˆÛÙWİ\]J[ŠH[™
ˆ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÔ‘QS—ÓĞĞSÔ‘URS‘QˆÜˆÔ‘QS—ÓĞĞSÑVPÕÔÓÕTÑWÔ“ÓÑ‹™Ù]
	Ü[[YTÚIÊH\È›İ›Û™H[™[‹™Ù]
	Ü[[YTÚIÊHOHÔ‘QS—ÓĞĞSÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×JN‚ˆ™YY
ÛÙWİ\]J[ŠH[™
Ü™Y[—ÛØØ[ÚY[]J[ŠHÜˆ\›Z[˜[ÙÜ™Y[ŠK	ÙÜ™Y[—ØÛÙWÚY[]IÊBˆÚXÚÙYÙÜ™Y[—İ\™Ù]
[‹™Ù]
	ÙÜ™Y[•\™Ù]	ÊJBˆÚXÚÙYÚÛÜ™XWİ\™Ù]
[‹™Ù]
	Ü™\Ù\™YÛÜ™XU\™Ù]	ÊJBˆÚXÚÙYİXYWİ\™Ù]
[‹™Ù]
	Ü™\Ù\™YXYU\™Ù]	ÊJBˆÚXÚÙYÙÜ™Y[—Ø[™YÚÛ›İÛYÙJ[‹™Ù]
	ÙÜ™Y[[™YÛ›İÛYÙIÊJBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ú[XYÙRY	ÊHOHÔ‘QS—ÓĞĞSÔ‘URS‘QÒSPQÑK	ÙÜ™Y[—Ü™]Z[™YÚ[XYÙIÊBˆ[Yˆ	ÙÜ™Y[•\™Ù]	È[ˆ[ˆÜˆ	Ü™\Ù\™YXYU\™Ù]	È[ˆ[ˆ[™›İ
]\›ÜWİ[Z[™ÈÜˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™Ê[ŠHÜˆ\›Z[˜[Ú˜\[—Ùš]™JHÜˆ	ÙÜ™Y[[™YÛ›İÛYÙIÈ[ˆ[‚ˆ™YY
˜[ÙK	ÙÜ™Y[—İ\™Ù]ÜØÛÜIÊBˆYˆ[‹™Ù]
	ØÛÙTØÛÜIÊHOHPQWÓĞĞSĞÓÑWÔĞÓÔHÜˆÛÙWİ\]J[ŠH[™
ˆ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHPQWÓĞĞSÔ‘URS‘QˆÜˆPQWÓĞĞSÑVPÕÔÓÕTÑWÔ“ÓÑ‹™Ù]
	Ü[[YTÚIÊH\È›İ›Û™H[™[‹™Ù]
	Ü[[YTÚIÊHOHPQWÓĞĞSÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×JN‚ˆ™YY
ÛÙWİ\]J[ŠH[™XYWÛØØ[ÚY[]J[ŠK	İXYWØÛÙWÚY[]IÊBˆÚXÚÙYİXYWİ\™Ù]
[‹™Ù]
	İXYU\™Ù]	ÊJBˆÚXÚÙYÚÛÜ™XWİ\™Ù]
[‹™Ù]
	Ü™\Ù\™YÛÜ™XU\™Ù]	ÊJBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ú[XYÙRY	ÊHOHPQWÓĞĞSÔ‘URS‘QÒSPQÑK	İXYWÜ™]Z[™YÚ[XYÙIÊBˆ[Yˆ	İXYU\™Ù]	È[ˆ[ˆÜˆ	Ü™\Ù\™YÛÜ™XU\™Ù]	È[ˆ[ˆ[™›İ
]\›ÜWİ[Z[™ÈÜˆÜ™Y[—ÛØœÙ\™Yİ[Z[™Ê[ŠHÜˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™Ê[ŠHÜˆ\›Z[˜[ÙÜ™Y[ˆÜˆ\›Z[˜[Ú˜\[—Ùš]™JN‚ˆ™YY
˜[ÙK	İXYWİ\™Ù]ÜØÛÜIÊBˆYˆ[‹™Ù]
	ØÛÙTØÛÜIÊHOHÓÔ‘PWÓĞĞSĞÓÑWÔĞÓÔHÜˆ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÓÔ‘PWÓĞĞSÔ‘URS‘Q[™ÛÙWİ\]J[ŠN‚ˆ™YY
ÛÙWİ\]J[ŠH[™ÛÜ™XWÛØØ[ÚY[]J[ŠK	ÚÛÜ™XWØÛÙWÚY[]IÊBˆÚXÚÙYÚÛÜ™XWİ\™Ù]
[‹™Ù]
	ÚÛÜ™XU\™Ù]	ÊJBˆ™YY
[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IËßJK™Ù]
	Øİ\œ™[	ËßJK™Ù]
	Ú[XYÙRY	ÊHOHÓÔ‘PWÓĞĞSÔ‘URS‘QÒSPQÑK	ÚÛÜ™XWÜ™]Z[™YÚ[XYÙIÊBˆ[Yˆ	ÚÛÜ™XU\™Ù]	È[ˆ[‚ˆ™YY
˜[ÙK	ÚÛÜ™XWİ\™Ù]ÜØÛÜIÊBˆYˆ[‹™Ù]
	Ü[[YTÚIÊHOHĞUSÑ×Ñ’ST—ĞÓÓ•“Ó×ÕRWÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×N‚ˆ™YY
Ø][Ù×Ùš[\—ØÛÛ›Û×İZWØš[™[™×Ü™XYJ
K	ØÛÙWØØ][Ù×Ùš[\—ØÛÛ›Û×İZWİ[˜›İ[™	ÊBˆ™YY
XØÙ\Yİ\]J[ŠK	ØÛÙWØØ][Ù×Ùš[\—ØÛÛ›Û×İZWÛ[ÙIÊBˆYˆÛÙWİ\]J[ŠHÜˆ[JÙ^H[ˆ[ˆ›ÜˆÙ^H[ˆ
	ØÛÙTØÛÜIË	ØXØÙ\[˜ÙTÛXŞIË	ØÛİ[XØÙ\[˜ÙIËˆ	ØÛÙTÛİ\˜ÙT[”ÚLM‰Ë	ØÛÙTÛİ\˜ÙSÜ˜XÛTÚLM‰Ë	ØÛÙR[XYÙTİÜ˜YÙT›ÛÙ‰ÊJN‚ˆ™YY
ÛÙWİ\]J[ŠH[™Ø][Ù×Ùš[\—ØÛÛ›Û×İZWÚY[]J[ŠKˆ	ØÛÙWØØ][Ù×Ùš[\—ØÛÛ›Û×İZWÚY[]IÊBˆYˆ[‹™Ù]
	Ü[[YTÚIÊHOHTS—ÑURSÑ’ST—ÔÕP’SUWÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×N‚ˆ™YY
˜\[—Ù]Z[Ùš[\—ÜİXš[]WØš[™[™×Ü™XYJ
K	ØÛÙWÚ˜\[—Ù]Z[Ùš[\—ÜİXš[]Wİ[˜›İ[™	ÊBˆ™YY
XØÙ\Yİ\]J[ŠK	ØÛÙWÚ˜\[—Ù]Z[Ùš[\—ÜİXš[]WÛ[ÙIÊBˆYˆÛÙWİ\]J[ŠHÜˆ[JÙ^H[ˆ[ˆ›ÜˆÙ^H[ˆ
	ØÛÙTØÛÜIË	ØXØÙ\[˜ÙTÛXŞIË	ØÛİ[XØÙ\[˜ÙIËˆ	ØÛÙTÛİ\˜ÙT[”ÚLM‰Ë	ØÛÙTÛİ\˜ÙSÜ˜XÛTÚLM‰Ë	ØÛÙR[XYÙTİÜ˜YÙT›ÛÙ‰ÊJN‚ˆ™YY
ÛÙWİ\]J[ŠH[™˜\[—Ù]Z[Ùš[\—ÜİXš[]WÚY[]J[ŠKˆ	ØÛÙWÚ˜\[—Ù]Z[Ùš[\—ÜİXš[]WÚY[]IÊBˆYˆ	ØXØÙ\[˜ÙTÛXŞIÈ[ˆ[‚ˆ™YY
˜\[—ÛØœÙ\™Yİ[Z[™Ê[ŠHÜˆÛÜ™XWÛØœÙ\™Yİ[Z[™Ê[ŠHÜˆXYWÛØœÙ\™Yİ[Z[™Ê[ŠHÜˆÜ™Y[—ÛØœÙ\™Yİ[Z[™Ê[ŠHÜˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™Ê[ŠHÜˆ]\›ÜWİ[Z[™ÈÜˆ\›Z[˜[ÙÜ™Y[ˆÜˆ\›Z[˜[Ú˜\[—Ùš]™K	İ[Z[™×ÜÛXŞWÜØÛÜIÊBˆYˆ	ØÛİ[XØÙ\[˜ÙIÈ[ˆ[‚ˆ™YY
˜\[—ÛØœÙ\™Yİ[Z[™Ê[ŠH[™ˆ

[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHTS—ÔÕP’SUWÑVPÕĞÓÕS•Ô‘URS‘Q[™ˆ[–ÉØÛİ[XØÙ\[˜ÙI×HOHTS—ÔÓÕTÑWĞ“ÕS‘QÒSÔ‘SQS•SÔÓPÖJHÜ‚ˆ
[‹™Ù]
	Ü™]Z[™Y[[YIÊH[ˆ
TS—ÔÕP’SUWÔÓÕTÑWĞÓÕS•Ô‘URS‘QTS—ÔÕP’SUWÓSÑSĞÕT”ÓÔ—Ô‘URS‘QˆTS—ÔÕP’SUWÔÓÕTÑWÔ’PÑWÓÔ‘T—Ô‘URS‘QTS—ÔÕP’SUWĞĞUSÑ×ÕRWÔ‘URS‘Q’UPÖWÕRWÔ‘URS‘QTS—ÕRWÔÕ×Ô‘URS‘Q
H[™ˆ[–ÉØÛİ[XØÙ\[˜ÙI×HOHTS—ÔÓÕTÑWĞÓÕS•ÔÓPÖJHÜ‚ˆ
ÛÛÚÚYWÛ›İXÙWØš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÓÓÒÒQWÓ“ÕPÑWÔ‘URS‘Q[™ˆ[–ÉØÛİ[XØÙ\[˜ÙI×HOHTS—ÔÓÕTÑWĞÓÕS•ÔÓPÖJHÜ‚ˆ
[Y\šX×ØÛİ[İZWØš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOH•SQT’P×ĞÓÕS•ÕRWÔ‘URS‘Q[™ˆ[–ÉØÛİ[XØÙ\[˜ÙI×HOHTS—ÔÓÕTÑWĞÓÕS•ÔÓPÖJHÜ‚ˆ
İšXİÛ[Y\šX×ØÛİ[İZWØš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÕ’PÕÓ•SQT’P×ĞÓÕS•ÕRWÔ‘URS‘Q[™ˆ[–ÉØÛİ[XØÙ\[˜ÙI×HOHTS—ÔÓÕTÑWĞÓÕS•ÔÓPÖJHÜ‚ˆ
˜\[—ÜØ[˜İ[Ûœ×İZWØš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHTS—ÔĞSÕSÓ”×ÕRWÔ‘URS‘Q[™ˆ[–ÉØÛİ[XØÙ\[˜ÙI×HOHTS—ÔÓÕTÑWĞÓÕS•ÔÓPÖJHÜ‚ˆ
Ù[Xİ[Û—ØÚ]WÜÚ\š[™×Øš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÑSPÕSÓ—ĞÒUWÔÒT’S‘×Ô‘URS‘Q[™ˆ[–ÉØÛİ[XØÙ\[˜ÙI×HOHTS—ÔÓÕTÑWĞÓÕS•ÔÓPÖJHÜ‚ˆ
˜\[—ÛZ[šWÜ™[]YØÛİ[Øš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHTS—ÓRS’WÔ‘SUQĞÓÕS•Ô‘URS‘Q[™ˆ[–ÉØÛİ[XØÙ\[˜ÙI×HOHTS—ÔÓÕTÑWĞÓÕS•ÔÓPÖJHÜ‚ˆ
Ù[Xİ[Û—ÜÛØÚX[Ü™]šY]×Øš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÑSPÕSÓ—ÔÓĞÒPSÔ‘U’QU×Ô‘URS‘Q[™ˆ[–ÉØÛİ[XØÙ\[˜ÙI×HOHTS—ÔÓÕTÑWĞÓÕS•ÔÓPÖJHÜ‚ˆ
Ù[Xİ[Û—ÜÚ\š[™×ØÛÛ\]Xš[]WØš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÑSPÕSÓ—ÔÒT’S‘×ĞÓÓTUP’SUWÔ‘URS‘Q[™ˆ[–ÉØÛİ[XØÙ\[˜ÙI×HOHTS—ÔÓÕTÑWĞÓÕS•ÔÓPÖJHÜ‚ˆ
Ù[Xİ[Û—İ\ØXš[]WØš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÑSPÕSÓ—ÕTĞP’SUWÔ‘URS‘Q[™ˆ[–ÉØÛİ[XØÙ\[˜ÙI×HOHTS—ÔÓÕTÑWĞÓÕS•ÔÓPÖJHÜ‚ˆÙ[Xİ[Û—Ù[WÚY[]J[ŠHÜˆ˜\[—ØÚ\ÜÚ\×Ü™[XXš[]WÙ˜[Z[WÚY[]J[ŠHÜ‚ˆ
Ú\š[™×Ü™\İÜ˜][Û—Øš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÒT’S‘×Ô‘TÕÔUSÓ—Ô‘URS‘Q[™ˆ[–ÉØÛİ[XØÙ\[˜ÙI×HOHTS—ÔÓÕTÑWĞÓÕS•ÔÓPÖJJK	ØÛİ[ØXØÙ\[˜ÙWÜØÛÜIÊBˆ™YY
[‹™Ù]
	İ™\œÚ[Û‰ÊHOHH[™[‹™Ù]
	ÛX\šÙ]	ÊHOH	ØÚ[˜IÈ[™ˆ
XØÙ\Yİ\]J[ŠHÜˆ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOH‘URS‘Q
H[™ˆ[‹™Ù]
	ÜÙ\š[™ĞØ[İ[][Û•™\œÚ[Û‰ÊHOHĞSÕSUSÓ‹	Ü[—ÜØÛÜIÊBˆ›ÜˆÙ^H[ˆ
	Ü[[YTÚIË	ÜšXÚ[™Ô[[YTÚIË	Ü[[YU™YIË	ØÛÛ›Û\”ÚIÊN‚ˆ™YY
™K™[X]Ú
‰ÖØKYŒNW^ÍIË[‹™Ù]
Ù^K	ÉÊJK	Ü[—Ü™]š\Ú[Û‰ÊBˆ›ÜˆÙ^H[ˆ
	Ü[[YQY™”ÚLM‰Ë	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ë	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Ë	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰ÊN‚ˆ™YY
™K™[X]Ú
‰ÖØKYŒNW^ÍIË[‹™Ù]
Ù^K	ÉÊJK	Ü[—ÙYÙ\İ	ÊBˆ™YY
™K™[X]Ú
‰ÙÙ[—ØÚ[˜WÖÌKNWW
—ÖÌKNWW
‰Ë[‹™Ù]
	ÙÙ[™\˜][Û’Y	Ë	ÉÊJH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÌÌŸIË[‹™Ù]
	Û›Û˜ÙIË	ÉÊJH[™ˆ™K™[X]Ú
‰ÜÚLM–ØKYŒNW^ÍIË[‹™Ù]
	Ú[XYÙRY	Ë	ÉÊJK	Ü[—ÚY[]IÊBˆš[\ÈH[‹™Ù]
	Ùš[\ÉË×JBˆ™\]Z\™YH\ØÜšX™YÙš[\Ê[ŠBˆ™YY
\Ú[œİ[˜ÙJš[\Ë\İ
H[™Ù–ÉÛ˜[YI×H›Üˆˆ[ˆš[\ßHOH™\]Z\™Y[™[Šš[\ÊHOH[Š™\]Z\™Y
K	Ü[—Ùš[\ÉÊBˆ›Üˆš[H[ˆš[\Î‚ˆ™YY
\Jš[K™Ù]
	Ø]\ÉÊJH\È[[™š[VÉØ]\É×Hˆ[™™K™[X]Ú
‰ÖØKYŒNW^ÍIËš[K™Ù]
	ÜÚLM‰Ë	ÉÊJH[™ˆ\Jš[K™Ù]
	ØÛÛ\™\ÜÙY]\ÉÊJH\È[[™š[VÉØÛÛ\™\ÜÙY]\É×Hˆ[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÍIËš[K™Ù]
	ØÛÛ\™\ÜÙYÚLM‰Ë	ÉÊJK	Ü[—Ùš[IÊBˆ™YY
™^
ˆ›Üˆˆ[ˆš[\ÈYˆ–ÉÛ˜[YI×HOH	ÑÑS‘TUSÓ‹šœÛÛ‰ÊVÉÜÚLM‰×HOH[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×K	Ü[—ÙÙ[™\˜][Û‰ÊBˆ™YY
™^
ˆ›Üˆˆ[ˆš[\ÈYˆ–ÉÛ˜[YI×HOH	ØXØÙ\Y\ÜYYX˜\Ù[[™KšœÛÛ‰ÊVÉÜÚLM‰×HOBˆ	ÌÌ™˜˜MXÍÙMNÎÍÙXMØ˜ØXÙLXY˜NNMØÌ˜YLMÍÍYLÍNIË	ÜÜYYØ˜\Ù[[™IÊBˆ™]š[İ\×Ù]YË™]š[İ\×ÜÚHH[‹™Ù]
	Ü™]š[İ\ĞXØÙ\YUYÉÊK[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ÊBˆ™YY

™]š[İ\×Ù]YÈ\È›Û™H[™™]š[İ\×ÜÚH\È›Û™JHÜ‚ˆ
\Ú[œİ[˜ÙJ™]š[İ\×Ù]YËİŠH[™™K™[X]Ú
‰È–×ˆ—WŒÙ—^ÌKLH‰Ë™]š[İ\×Ù]YÊH[™ˆ\Ú[œİ[˜ÙJ™]š[İ\×ÜÚKİŠH[™™K™[X]Ú
‰ÖØKYŒNW^ÍIË™]š[İ\×ÜÚJJK	Ü™]š[İ\×Üİ]IÊBˆYˆXØÙ\Yİ\]J[ŠN‚ˆ™Y™\™[˜ÙKËÈHXØÙ\YÜ™YXÙ\ÜÛÜŠ[ŠBˆYˆ[‹™Ù]
	ØÛİ[XØÙ\[˜ÙIÊHOHTS—ÔÓÕTÑWĞÓÕS•ÔÓPÖN‚ˆ™YY

™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJH[ˆ
ˆ
TS—ÔÕP’SUWÔÓÕTÑWĞÓÕS•Ô‘URS‘QTS—ÔÕP’SUWÔÓÕTÑWĞÓÕS•Ô‘URS‘QÒSPQÑJKˆ
TS—ÔÕP’SUWÓSÑSĞÕT”ÓÔ—Ô‘URS‘QTS—ÔÕP’SUWÓSÑSĞÕT”ÓÔ—Ô‘URS‘QÒSPQÑJKˆ
TS—ÔÕP’SUWÔÓÕTÑWÔ’PÑWÓÔ‘T—Ô‘URS‘QTS—ÔÕP’SUWÔÓÕTÑWÔ’PÑWÓÔ‘T—Ô‘URS‘QÒSPQÑJKˆ
TS—ÔÕP’SUWĞĞUSÑ×ÕRWÔ‘URS‘QTS—ÔÕP’SUWĞĞUSÑ×ÕRWÔ‘URS‘QÒSPQÑJKˆ
’UPÖWÕRWÔ‘URS‘Q’UPÖWÕRWÔ‘URS‘QÒSPQÑJKˆ
TS—ÕRWÔÕ×Ô‘URS‘QTS—ÕRWÔÕ×Ô‘URS‘QÒSPQÑJJHÜ‚ˆ
ÛÛÚÚYWÛ›İXÙWØš[™[™×Ü™XYJ
H[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
ÓÓÒÒQWÓ“ÕPÑWÔ‘URS‘QÓÓÒÒQWÓ“ÕPÑWÔ‘URS‘QÒSPQÑJJHÜ‚ˆ
[Y\šX×ØÛİ[İZWØš[™[™×Ü™XYJ
H[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
•SQT’P×ĞÓÕS•ÕRWÔ‘URS‘Q•SQT’P×ĞÓÕS•ÕRWÔ‘URS‘QÒSPQÑJJHÜ‚ˆ
İšXİÛ[Y\šX×ØÛİ[İZWØš[™[™×Ü™XYJ
H[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
Õ’PÕÓ•SQT’P×ĞÓÕS•ÕRWÔ‘URS‘QÕ’PÕÓ•SQT’P×ĞÓÕS•ÕRWÔ‘URS‘QÒSPQÑJJHÜ‚ˆ
˜\[—ÜØ[˜İ[Ûœ×İZWØš[™[™×Ü™XYJ
H[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
TS—ÔĞSÕSÓ”×ÕRWÔ‘URS‘QTS—ÔĞSÕSÓ”×ÕRWÔ‘URS‘QÒSPQÑJJHÜ‚ˆ
Ù[Xİ[Û—ØÚ]WÜÚ\š[™×Øš[™[™×Ü™XYJ
H[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
ÑSPÕSÓ—ĞÒUWÔÒT’S‘×Ô‘URS‘QÑSPÕSÓ—ĞÒUWÔÒT’S‘×Ô‘URS‘QÒSPQÑJJHÜ‚ˆ
˜\[—ÛZ[šWÜ™[]YØÛİ[Øš[™[™×Ü™XYJ
H[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
TS—ÓRS’WÔ‘SUQĞÓÕS•Ô‘URS‘QTS—ÓRS’WÔ‘SUQĞÓÕS•Ô‘URS‘QÒSPQÑJJHÜ‚ˆ
Ù[Xİ[Û—ÜÛØÚX[Ü™]šY]×Øš[™[™×Ü™XYJ
H[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
ÑSPÕSÓ—ÔÓĞÒPSÔ‘U’QU×Ô‘URS‘QÑSPÕSÓ—ÔÓĞÒPSÔ‘U’QU×Ô‘URS‘QÒSPQÑJJHÜ‚ˆ
Ù[Xİ[Û—ÜÚ\š[™×ØÛÛ\]Xš[]WØš[™[™×Ü™XYJ
H[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
ÑSPÕSÓ—ÔÒT’S‘×ĞÓÓTUP’SUWÔ‘URS‘QÑSPÕSÓ—ÔÒT’S‘×ĞÓÓTUP’SUWÔ‘URS‘QÒSPQÑJJHÜ‚ˆ
Ù[Xİ[Û—İ\ØXš[]WØš[™[™×Ü™XYJ
H[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
ÑSPÕSÓ—ÕTĞP’SUWÔ‘URS‘QÑSPÕSÓ—ÕTĞP’SUWÔ‘URS‘QÒSPQÑJJHÜ‚ˆ
Ù[Xİ[Û—Ù[WÚY[]J[ŠH[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
ÑSPÕSÓ—ÑS•–WÔ‘URS‘QÑSPÕSÓ—ÑS•–WÔ‘URS‘QÒSPQÑJJHÜ‚ˆ
˜\[—ØÚ\ÜÚ\×Ü™[XXš[]WÚY[]J[ŠH[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
TS—ĞÒTÔÒT×Ô‘SPP’SUWÔ‘URS‘QTS—ĞÒTÔÒT×Ô‘SPP’SUWÔ‘URS‘QÒSPQÑJJHÜ‚ˆ
˜\[—ØÚ\ÜÚ\×ÜÛİ\˜ÙWÜ™XÛİ™\WÚY[]J[ŠH[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
TS—ĞÒTÔÒT×ÔÓÕTÑWÔ‘PÓÕ‘T–WÔ‘URS‘QTS—ĞÒTÔÒT×ÔÓÕTÑWÔ‘PÓÕ‘T–WÔ‘URS‘QÒSPQÑJJHÜ‚ˆ
˜\[—ØÚ\ÜÚ\×Ùš^\™WØÛÛ\]Xš[]WÚY[]J[ŠH[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
TS—ĞÒTÔÒT×Ñ’VT‘WĞÓÓTUP’SUWÔ‘URS‘QTS—ĞÒTÔÒT×Ñ’VT‘WĞÓÓTUP’SUWÔ‘URS‘QÒSPQÑJJHÜ‚ˆ
˜\[—ØÚ\ÜÚ\×ÜX›X×Ù×ÚY[]J[ŠH[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
TS—ĞÒTÔÒT×ÔP“P×Ñ×Ô‘URS‘QTS—ĞÒTÔÒT×ÔP“P×Ñ×Ô‘URS‘QÒSPQÑJJHÜ‚ˆ
Ø][Ù×Ùš[\—ØÛÛ›Û×İZWÚY[]J[ŠH[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
ĞUSÑ×Ñ’ST—ĞÓÓ•“Ó×ÕRWÔ‘URS‘QĞUSÑ×Ñ’ST—ĞÓÓ•“Ó×ÕRWÔ‘URS‘QÒSPQÑJJHÜ‚ˆ
˜\[—Ù]Z[Ùš[\—ÜİXš[]WÚY[]J[ŠH[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
TS—ÑURSÑ’ST—ÔÕP’SUWÔ‘URS‘QTS—ÑURSÑ’ST—ÔÕP’SUWÔ‘URS‘QÒSPQÑJJHÜ‚ˆ
Ú\š[™×Ü™\İÜ˜][Û—Øš[™[™×Ü™XYJ
H[™
™Y™\™[˜ÙK™Ù]
	Ü[[YTÚIÊK™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊJHOBˆ
ÒT’S‘×Ô‘TÕÔUSÓ—Ô‘URS‘QÒT’S‘×Ô‘TÕÔUSÓ—Ô‘URS‘QÒSPQÑJJKˆ	ÜÛİ\˜ÙWØÛİ[Ü™]Z[™YÚ[XYÙIÊBˆYˆÛÙWİ\]J[ŠN‚ˆØÛÜHHÛÙWÜØÛÜJ[ŠBˆ™YY
ØÛÜH›İ[ˆ
TS—ĞÓÓTUSÓ—ĞÓÑWÔĞÓÔKTS—ĞÓÓTUSÓ—ÕŒ—ĞÓÑWÔĞÓÔJBˆÜˆ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHTS—ĞÓÓTUSÓ—Ô‘URS‘Qˆ	ØÛÙWØÛÛ\][Û—Ü™YXÙ\ÜÛÜ‰ÊBˆ™YY
ØÛÜHOHTS—ÕTĞP’SUWĞÓÑWÔĞÓÔHÜˆ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHTS—ÕTĞP’SUWÔ‘URS‘Qˆ	ØÛÙWİ\ØXš[]WÜ™YXÙ\ÜÛÜ‰ÊBˆ™YY
ØÛÜH›İ[ˆ
Ô“WĞÒSWĞÓÑWÔĞÓÔKÔ“WÒTS—ÔÕ×ĞÓÑWÔĞÓÔJBˆÜˆ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÔ“WĞÒSWÔ‘URS‘Qˆ	ØÛÙWØÜ›WÜ™YXÙ\ÜÛÜ‰ÊBˆ™YY
ØÛÜHOHTS—ÔQÒSUSÓ—ĞÓÑWÔĞÓÔHÜˆ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHTS—ÔQÒSUSÓ—Ô‘URS‘Qˆ	ØÛÙWÜYÚ[˜][Û—Ü™YXÙ\ÜÛÜ‰ÊBˆ™YY
ØÛÜHOHTS—ÔÕP’SUWĞÓÑWÔĞÓÔHÜˆ˜\[—ØÛÛXš[™YÚY[]J[ŠHÜ‚ˆ

[‹™Ù]
	Ü™]Z[™Y[[YIÊH[ˆ
TS—ÔÕP’SUWÔ‘URS‘QTS—ÔÕP’SUWÔ’PÑWÔÓÔ•Ô‘URS‘QˆTS—ÔÕP’SUWÑVPÕĞÓÕS•Ô‘URS‘QTS—ÔÕP’SUWÔÓÕTÑWĞÓÕS•Ô‘URS‘QˆTS—ÔÕP’SUWÓSÑSĞÕT”ÓÔ—Ô‘URS‘QTS—ÔÕP’SUWÔÓÕTÑWÔ’PÑWÓÔ‘T—Ô‘URS‘QˆTS—ÔÕP’SUWĞĞUSÑ×ÕRWÔ‘URS‘Q’UPÖWÕRWÔ‘URS‘QTS—ÕRWÔÕ×Ô‘URS‘Q
HÜ‚ˆÛÛÚÚYWÛ›İXÙWØš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÓÓÒÒQWÓ“ÕPÑWÔ‘URS‘QÜ‚ˆ[Y\šX×ØÛİ[İZWØš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOH•SQT’P×ĞÓÕS•ÕRWÔ‘URS‘QÜ‚ˆİšXİÛ[Y\šX×ØÛİ[İZWØš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÕ’PÕÓ•SQT’P×ĞÓÕS•ÕRWÔ‘URS‘QÜ‚ˆ˜\[—ÜØ[˜İ[Ûœ×İZWØš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHTS—ÔĞSÕSÓ”×ÕRWÔ‘URS‘QÜ‚ˆÙ[Xİ[Û—ØÚ]WÜÚ\š[™×Øš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÑSPÕSÓ—ĞÒUWÔÒT’S‘×Ô‘URS‘QÜ‚ˆ˜\[—ÛZ[šWÜ™[]YØÛİ[Øš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHTS—ÓRS’WÔ‘SUQĞÓÕS•Ô‘URS‘QÜ‚ˆÙ[Xİ[Û—ÜÛØÚX[Ü™]šY]×Øš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÑSPÕSÓ—ÔÓĞÒPSÔ‘U’QU×Ô‘URS‘QÜ‚ˆÙ[Xİ[Û—ÜÚ\š[™×ØÛÛ\]Xš[]WØš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÑSPÕSÓ—ÔÒT’S‘×ĞÓÓTUP’SUWÔ‘URS‘QÜ‚ˆÙ[Xİ[Û—İ\ØXš[]WØš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÑSPÕSÓ—ÕTĞP’SUWÔ‘URS‘QÜ‚ˆÙ[Xİ[Û—Ù[WÚY[]J[ŠHÜˆ˜\[—ØÚ\ÜÚ\×Ü™[XXš[]WÙ˜[Z[WÚY[]J[ŠHÜ‚ˆÚ\š[™×Ü™\İÜ˜][Û—Øš[™[™×Ü™XYJ
H[™[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÒT’S‘×Ô‘TÕÔUSÓ—Ô‘URS‘Q
H[™ˆ›ÛÛ
TS—ÔÕP’SUWĞÓÑWÑ’STÊH[™TS—ÔQÒSUSÓ—ĞÓÑWÑ’STÈHTS—ÔÕP’SUWĞÓÑWÑ’STÊKˆ	ØÛÙWÜİXš[]WÜ™YXÙ\ÜÛÜ‰ÊBˆ™YY
[
\Ú[œİ[˜ÙJ[‹™Ù]
Ù^JKİŠH[™™K™[X]Ú
‰ÖØKYŒNW^ÍIË[–ÚÙ^WJBˆ›ÜˆÙ^H[ˆ
	ØÛÙTÛİ\˜ÙT[”ÚLM‰Ë	ØÛÙTÛİ\˜ÙSÜ˜XÛTÚLM‰ÊJK	ØÛÙWÜÛİ\˜ÙWØš[™[™ÉÊBˆ[ÙN‚ˆ™YY
	Ü™]š[İ\ĞXØÙ\Yİ]IÈ›İ[ˆ[‹	İ[™^XİYÜ™YXÙ\ÜÛÜ‰ÊBˆÈ^\İ[™ÈXØÙ\YÜ›Û˜XÚÈ™XÛÜ™È™Y]HİÜ˜YÙH›ÛÙœËˆZ\ˆÜšYÚ[˜[ˆÈSˆ]\È™[XZ[ˆ˜[Y\İÜNÈÛ›HH™]ÈÛÙHÜİ[š]™\]Z\™\ÈÛ™K‚ˆYˆ	ØÛÙR[XYÙTİÜ˜YÙT›ÛÙ‰È[ˆ[‚ˆÚXÚÙYØÛÙWÚ[XYÙWÜİÜ˜YÙWÜ›ÛÙŠ[ŠB‚‚™YˆÚXÚÙYØÛÙWÚ[XYÙWÜİÜ˜YÙWÜ›ÛÙŠ[‹[XYÙWÜ™XÙZ\S›Û™JN‚ˆ›ÛÙˆH[‹™Ù]
	ØÛÙR[XYÙTİÜ˜YÙT›ÛÙ‰ÊBˆÙ^\ÈHÉİ™\œÚ[Û‰Ë	ÚÚ[™	Ë	Ú[XYÙRY	Ë	Ü[[YTÚIË	Ü[[YU™YIË	Ü[[YQY™”ÚLM‰Ë	Ü]›Ü›IËˆ	Ø\˜Ú]™P]\ÉË	Ø\˜Ú]™TÚLM‰Ë	Ú[XYÙT™XÙZ\ÚLM‰Ë	ØÛÛ™šYÔÚLM‰Ë	Ü›ÛİœÔÚLM‰Ëˆ	ÛX[šY™\İY	Ë	ØÛÛ[]\ÉË	İ[œXÚÙY]\ÉË	İİ[]\ÉË	ØZ[\‰ßBˆ™YY
ÛÙWİ\]J[ŠH[™\Ú[œİ[˜ÙJ›ÛÙ‹Xİ
H[™Ù]
›ÛÙŠHOHÙ^\È[™ˆ›ÛÙ‹™Ù]
	İ™\œÚ[Û‰ÊHOHH[™›ÛÙ‹™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜KZ[XYÙK\İÜ˜YÙK]ŒIË	ØÛÙWÜİÜ˜YÙWÜ›ÛÙ‰ÊBˆš[\ÈHÜ›İÖÉÛ˜[YI×Nˆ›İÈ›Üˆ›İÈ[ˆ[–ÉÙš[\É×_Bˆ™YY
[
›ÛÙ‹™Ù]
Ù^JHOH[‹™Ù]
Ù^JH›ÜˆÙ^H[ˆ
	Ú[XYÙRY	Ë	Ü[[YTÚIË	Ü[[YU™YIË	Ü[[YQY™”ÚLM‰ÊJH[™ˆ\Ú[œİ[˜ÙJ›ÛÙ‹™Ù]
	ÛX[šY™\İY	ÊKİŠH[™™K™[X]Ú
‰ÜÚLM–ØKYŒNW^ÍIË›ÛÙ–ÉÛX[šY™\İY	×JH[™ˆ›ÛÙ‹™Ù]
	Ü]›Ü›IÊHOH	Û[^Ø[Y	È[™ˆ[
\Ú[œİ[˜ÙJ›ÛÙ‹™Ù]
Ù^JKİŠH[™™K™[X]Ú
‰ÖØKYŒNW^ÍIË›ÛÙ–ÚÙ^WJBˆ›ÜˆÙ^H[ˆ
	Ø\˜Ú]™TÚLM‰Ë	Ú[XYÙT™XÙZ\ÚLM‰Ë	ØÛÛ™šYÔÚLM‰Ë	Ü›ÛİœÔÚLM‰ÊJH[™ˆ›ÛÙ‹™Ù]
	Ø\˜Ú]™P]\ÉÊHOHš[\ÖÉÚ[XYÙK\‰×VÉØ]\É×H[™ˆ›ÛÙ‹™Ù]
	Ø\˜Ú]™TÚLM‰ÊHOHš[\ÖÉÚ[XYÙK\‰×VÉÜÚLM‰×H[™ˆ›ÛÙ‹™Ù]
	Ú[XYÙT™XÙZ\ÚLM‰ÊHOHš[\ÖÉÚ[XYÙK\™XÙZ\šœÛÛ‰×VÉÜÚLM‰×K	ØÛÙWÜİÜ˜YÙWØš[™[™ÉÊBˆ™YY
›ÛÙ‹™Ù]
	ØZ[\‰ÊHOHÉİ™\œÚ[Û‰Îˆ	ÌKŒKŒÉË	Ùš]™\‰Îˆ	Ûİ™\›^YœÉË	Ùš]™\•\IÎˆ	Ú[Ë˜ÛÛZ[™\™œÛ˜\Úİ\‹ŒIßKˆ	ØÛÙWÜİÜ˜YÙWØZ[\‰ÊBˆ™YY
[
\J›ÛÙ‹™Ù]
Ù^JJH\È[[™›ÛÙ–ÚÙ^WHHLÌNNLMÍNLBˆ›ÜˆÙ^H[ˆ
	Ø\˜Ú]™P]\ÉË	ØÛÛ[]\ÉË	İ[œXÚÙY]\ÉË	İİ[]\ÉÊJH[™ˆ›ÛÙ–ÉØÛÛ[]\É×HH›ÛÙ–ÉØ\˜Ú]™P]\É×H[™ˆ›ÛÙ–Éİİ[]\É×HOH›ÛÙ–ÉØÛÛ[]\É×H
È›ÛÙ–Éİ[œXÚÙY]\É×K	ØÛÙWÜİÜ˜YÙWØ]\ÉÊBˆYˆ[XYÙWÜ™XÙZ\\È›İ›Û™N‚ˆ™YY
[
›ÛÙ–ÚÙ^WHOH[XYÙWÜ™XÙZ\™Ù]
Ù^JH›ÜˆÙ^H[‚ˆ
	Ú[XYÙRY	Ë	Ü[[YTÚIË	Ü[[YU™YIË	Ü[[YQY™”ÚLM‰Ë	ØÛÛ™šYÔÚLM‰Ë	Ü›ÛİœÔÚLM‰Ë	Ü]›Ü›IË	ØZ[\‰ÊJH[™ˆ›ÛÙ–ÉØ\˜Ú]™P]\É×HOH[XYÙWÜ™XÙZ\™Ù]
	Ø]\ÉÊH[™›ÛÙ–ÉØ\˜Ú]™TÚLM‰×HOH[XYÙWÜ™XÙZ\™Ù]
	ÜÚLM‰ÊKˆ	ØÛÙWÜİÜ˜YÙWÜ™XÙZ\	ÊBˆ™]\›ˆ›ÛÙ‚‚‚”“ÕÔÑT—Ô‘TÔ•Ğ–UTÈHMˆ
ˆL’TS—Ğ”“ÕÔÑT—Ô‘TÔ•Ğ–UTÈHMˆ
ˆL’TS—Ğ”“ÕÔÑT—ÑURS×Ğ–UTÈHLLˆ
ˆL”“ÕĞÓÓÒS”UĞ–UTÈHL
ˆL”“ÕÔÑT—ÑU’QSÑWÒS”UĞ–UTÈHˆ
ˆL
ˆL‚‚™Yˆœ›İÜÙ\—Ü™\ÜÛ[Z]
[‹˜[YJN‚ˆÈH]Z[È[™[ÜHÛÛZ[œÈHÛÛ\]H˜\[ˆ™\Ü\È˜\ÙMˆ\BˆÈ]È\™Ù\ˆš[š]H›İ[™ÛÛœÚ\İ[HÚ[ˆ[™Ù\İ[™ÈÜˆ™\™XY[™È›ÛÙ‹‚ˆ™]\›ˆTS—Ğ”“ÕÔÑT—ÑURS×Ğ–UTÈYˆ˜[YHOH	Ğ”“ÕÔÑT—ÑURSËšœÛÛ‰È[™ˆ˜\[—ÛØœÙ\™Yİ[Z[™Ê[ŠH[ÙH”“ÕÔÑT—Ô‘TÔ•Ğ–UTÂ‚‚™YˆXÛÙWÜ™\Ü
˜[YKX^[][OP”“ÕÔÑT—Ô‘TÔ•Ğ–UTÊN‚ˆ™YY
\Ú[œİ[˜ÙJ˜[YKİŠH[™[Š˜[YJHH
ˆ

X^[][H
ÈŠHËÈÊK	Øœ›İÜÙ\—Ù]šY[˜ÙWÜÚ^™IÊBˆN‚ˆ˜]ÈH˜\ÙM˜XÛÙJ˜[YK˜[Y]OUYJBˆXÛÙYHœÛÛ‹›ØYÊ˜]ÊBˆ^Ù\
˜[YQ\œ›Ü‹\Q\œ›ÜŠN‚ˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİØœ›İÜÙ\—Ù]šY[˜ÙWÙ[˜ÛÙ[™ÉÊHœ›ÛH›Û™Bˆ™YY
[Š˜]ÊHHX^[][H[™\Ú[œİ[˜ÙJXÛÙYXİ
H[™˜\ÙM˜[˜ÛÙJ˜]ÊK™XÛÙJ
HOH˜[YKˆ	Øœ›İÜÙ\—Ù]šY[˜ÙWÙ[˜ÛÙ[™ÉÊBˆ™]\›ˆ˜]ËXÛÙY‚‚™Yˆš]˜]WÙ\™XİÜJ\™XİÜJN‚ˆ™YY
\™XİÜKœ™\ÛÛ™J
HOH\™XİÜH[™\™XİÜKš\×Ù\Š
H[™\™XİÜKœİ]

KœİİZYOH[™ˆ›İ\™XİÜKœİ]

KœİÛ[ÙH	ˆÌŒ‹	Ü™XÛİ™\WÙ\™XİÜIÊB‚‚™YˆXYÛ›ÜÚ\×ÚœÛÛŠš[[˜[YJN‚ˆˆˆ“Û›H›İ[™YY]Y]H\È™XY\™NÈ™]™\ˆÚXÚÜİ[HH\ØYY]X˜\Ù\Ëˆˆˆ‚ˆ™Y›Ü™HH™Yİ[\Šš[[˜[YKMˆ
ˆL
Bˆ˜]ÈHš[[˜[YKœ™XYØ]\Ê
BˆY\ˆH™Yİ[\Šš[[˜[YKMˆ
ˆL
Bˆ™YY

™Y›Ü™KœİÙ]‹™Y›Ü™KœİÚ[›Ë™Y›Ü™KœİÜÚ^™K™Y›Ü™KœİÛ][YWÛœË™Y›Ü™KœİØİ[YWÛœÊHOBˆ
Y\‹œİÙ]‹Y\‹œİÚ[›ËY\‹œİÜÚ^™KY\‹œİÛ][YWÛœËY\‹œİØİ[YWÛœÊK	ÙXYÛ›ÜÚ\×Ùš[WØÚ[™ÙY	ÊBˆ˜[YHHœÛÛ‹›ØYÊ˜]ÊBˆ™YY
\Ú[œİ[˜ÙJ˜[YKXİ
K	ÙXYÛ›ÜÚ\×ÚœÛÛ‰ÊBˆ™]\›ˆ˜[YK˜]Â‚‚™YˆXYÛ›ÜÚ\×Ù]™[Ê[‹Ú[˜ÙK[[
N‚ˆˆˆ‘ØÚÙ\‰ÜÈ›İ[™Y\İÜšXØ[]™[Y™™\ˆX^Hİ]]™HH™[[İ™YÛÛZ[™\‹‚ˆ™]\›ˆÛ›Hš^Y]™[˜[Y\Ë[Y\Ë[Y\šXÈ^]ÛÙ\È[™ÓÓH›YÜËˆˆˆ‚ˆXİ[ÛœÈHÉØÜ™X]IË	Üİ\	Ë	ÙYIË	ÛÛÛIË	ÜİÜ	Ë	ÚÚ[	Ë	Ù\İ›ŞIË	Ü™\İ\	ßBˆš[\œÈHÉİ\IÎˆÉØÛÛZ[™\‰×K	ÛX™[	ÎˆÉØ]ØÙ[˜K˜Ú[˜K››Û˜ÙOIÈ
È[–ÉÛ›Û˜ÙI×Kˆ	ÛÜ™Ë›Ü[˜ÛÛZ[™\œËš[XYÙKœ™]š\Ú[ÛIÈ
È[–ÉÜ[[YTÚI×WK	Ù]™[	ÎˆÛÜY
Xİ[ÛœÊ_Bˆ\™Ù]H	ËÙ]™[ÏÉÈ
È\›[˜ÛÙJÉÜÚ[˜ÙIÎˆİŠÚ[˜ÙJK	İ[[	ÎˆİŠ[[
K	Ùš[\œÉÎˆœÛÛ‹™[\Êš[\œÊ_JBˆÛÛ›™Xİ[ÛˆHØÚÙ\Š
BˆÛÛ›™Xİ[Û‹[Y[İ]HMBˆN‚ˆÛÛ›™Xİ[Û‹œ™\]Y\İ
	ÑÑU	Ë\™Ù]
Bˆ™\ÜÛœÙHHÛÛ›™Xİ[Û‹™Ù]™\ÜÛœÙJ
Bˆ˜]ÈH™\ÜÛœÙKœ™XY
L
ˆL
ÈJBˆ™YY
™\ÜÛœÙKœİ]\ÈOHŒ[™[Š˜]ÊHHL
ˆL	ÙXYÛ›ÜÚ\×Ù]™[×Ü™\ÜÛœÙIÊBˆ›İÜÈH×Bˆ›Üˆ[™H[ˆ˜]ËœÜ][™\Ê
N‚ˆ˜[YHHœÛÛ‹›ØYÊ[™JBˆ]šX]\ÈH˜[YK™Ù]
	ĞXİÜ‰ËßJK™Ù]
	Ğ]šX]\ÉËßJBˆXİ[Û‹Ú[ˆH˜[YK™Ù]
	ĞXİ[Û‰ÊK˜[YK™Ù]
	İ[YIÊBˆ™YY
˜[YK™Ù]
	Õ\IÊHOH	ØÛÛZ[™\‰È[™Xİ[Ûˆ[ˆXİ[ÛœÈ[™\JÚ[ŠH\È[[™Ú[˜ÙHHÚ[ˆH[[[™ˆ]šX]\Ë™Ù]
	Ø]ØÙ[˜K˜Ú[˜K››Û˜ÙIÊHOH[–ÉÛ›Û˜ÙI×H[™ˆ]šX]\Ë™Ù]
	ÛÜ™Ë›Ü[˜ÛÛZ[™\œËš[XYÙKœ™]š\Ú[Û‰ÊHOH[–ÉÜ[[YTÚI×K	ÙXYÛ›ÜÚ\×Ù]™[ÜØÛÜIÊBˆ^]ØÛÙHH]šX]\Ë™Ù]
	Ù^]ÛÙIÊBˆ™YY
^]ØÛÙH\È›Û™HÜˆ
\Ú[œİ[˜ÙJ^]ØÛÙKİŠH[™™K™[X]Ú
‰ËO×ÌKIË^]ØÛÙJJKˆ	ÙXYÛ›ÜÚ\×Ù]™[Ù^]	ÊBˆ›İÜË˜\[™
ÉØXİ[Û‰ÎˆXİ[Û‹	İ[YIÎˆÚ[‹	Ù^]ÛÙIÎˆ[
^]ØÛÙJHYˆ^]ØÛÙH\È›İ›Û™H[ÙH›Û™Kˆ	ÛÛÛIÎˆXİ[ÛˆOH	ÛÛÛIßJBˆ™YY
[Š›İÜÊHHLL‹	ÙXYÛ›ÜÚ\×Ù]™[×Ø›İ[™	ÊBˆ™]\›ˆÉØ]˜Z[X›IÎˆYK	Ü™X\ÛÛ‰Îˆ›Û™HYˆ›İÜÈ[ÙH	Ù[\IË	Ü›İÜÉÎˆ›İÜßBˆ^Ù\^Ù\[Û‚ˆÈ›ÈØÚÙ\ˆ™\ÜÛœÙKY[[Ûˆ\œ›Ü‹\˜š]˜\HX™[Üˆ˜]ÈÙÈ\ØØ\\Ë‚ˆ™]\›ˆÉØ]˜Z[X›IÎˆ˜[ÙK	Ü™X\ÛÛ‰Îˆ	İ[˜]˜Z[X›IË	Ü›İÜÉÎˆ×_Bˆš[˜[N‚ˆÛÛ›™Xİ[Û‹˜ÛÜÙJ
B‚‚™YˆØ]™YÜİ\\ÙXYÛ›ÜÚ\Ê\™XİÜJN‚ˆš[[˜[YHH\™XİÜHÈ	ÔÕT•TšœÛÛ‰ÂˆYˆ›İš[[˜[YK™^\İÊ
N‚ˆ™]\›ˆ›Û™Bˆ˜[YKÈHXYÛ›ÜÚ\×ÚœÛÛŠš[[˜[YJBˆÙ^\ÈHÉİ™\œÚ[Û‰Ë	ÚÚ[™	Ë	Ü™XYIË	Ù[\ÙYÙXÛÛ™ÉË	Ø][\ÉË	ÚX[	Ë	ØØ[™Y]IË	Ü™X\ÛÛ‰ßBˆ™YY
Ù]
˜[YJHOHÙ^\È[™˜[YK™Ù]
	İ™\œÚ[Û‰ÊHOHH[™˜[YK™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜KZÜİ\İ\\]ŒIÈ[™ˆ\J˜[YK™Ù]
	Ü™XYIÊJH\È›ÛÛ[™\J˜[YK™Ù]
	Ù[\ÙYÙXÛÛ™ÉÊJH[ˆ
[›Ø]
H[™ˆX]š\Ùš[š]J˜[YVÉÙ[\ÙYÙXÛÛ™É×JH[™H˜[YVÉÙ[\ÙYÙXÛÛ™É×HHÍŒ[™ˆ\J˜[YK™Ù]
	Ø][\ÉÊJH\È[[™H˜[YVÉØ][\É×HHL[™ˆ˜[YK™Ù]
	ÚX[	ÊH[ˆÉÛ›İØÚXÚÙY	Ë	ÛÚÉË	ØÛÛ›™Xİ[Û—Ü™Y\ÙY	Ë	İ[Y[İ]	Ë	Ú[˜[YÚœÛÛ‰Ë	ÚY[]WÛZ\ÛX]Ú	Ëˆ	ÚÜ™\ÜÛœÙIË	ØÛÛ›™Xİ[Û—Ù\œ›Ü‰Ë	İ[˜]˜Z[X›IßH[™ˆ˜[YK™Ù]
	Ü™X\ÛÛ‰ÊH[ˆÉÜ™XYIË	İ[Y[İ]	Ë	Ù^]Y	Ë	ÛÛÛIË	Ü™\İ\Y	Ë	Ú[œÜXİİ[˜]˜Z[X›IßH[™ˆ˜[YVÉÜ™XYI×HOH
˜[YVÉÜ™X\ÛÛ‰×HOH	Ü™XYIÊH[™
›İ˜[YVÉÜ™XYI×HÜˆ˜[YVÉÚX[	×HOH	ÛÚÉÊK	ÙXYÛ›ÜÚ\×Üİ\\	ÊBˆØ[™Y]HH˜[YVÉØØ[™Y]I×Bˆ™YY
Ø[™Y]H\È›Û™HÜˆ
\Ú[œİ[˜ÙJØ[™Y]KXİ
H[™Ù]
Ø[™Y]JHOHÉÜ[›š[™ÉË	Üİ]\ÉË	Ù^]ÛÙIË	ÛÛÛRÚ[Y	Ë	Ü™\İ\Ûİ[	ßH[™ˆ\JØ[™Y]K™Ù]
	Ü[›š[™ÉÊJH\È›ÛÛ[™\JØ[™Y]K™Ù]
	ÛÛÛRÚ[Y	ÊJH\È›ÛÛ[™ˆ\JØ[™Y]K™Ù]
	Ù^]ÛÙIÊJH\È[[™XœÊØ[™Y]VÉÙ^]ÛÙI×JHHŒMÍÍÈ[™ˆ\JØ[™Y]K™Ù]
	Ü™\İ\Ûİ[	ÊJH\È[[™HØ[™Y]VÉÜ™\İ\Ûİ[	×HHL[™ˆØ[™Y]K™Ù]
	Üİ]\ÉÊH[ˆÉØÜ™X]Y	Ë	Ü™\İ\[™ÉË	Ü[›š[™ÉË	Ü™[[İš[™ÉË	Ü]\ÙY	Ë	Ù^]Y	Ë	ÙXY	ßJK	ÙXYÛ›ÜÚ\×Üİ\\	ÊBˆ™]\›ˆ˜[YB‚‚™YˆØ]™YÜÜYYÜØ[\J›İË]ÊN‚ˆ™YY
\Ú[œİ[˜ÙJ›İËXİ
K	ÙXYÛ›ÜÚ\×ÜÜYYÜØ[\IÊBˆ\Ù\ÈHÉİØ\›IË	ØY\—İ	Ë	ØY\—Ù\™XİÜWİ	ßBˆYˆ[X™\œÊ˜[Y\ÊN‚ˆ™YY
[
\J›İË™Ù]
˜[YJJH[ˆ
[›Ø]
H[™X]š\Ùš[š]J›İÖÛ˜[YWJH[™H›İÖÛ˜[YWHHˆ›Üˆ˜[YH[ˆ˜[Y\ÊK	ÙXYÛ›ÜÚ\×ÜÜYYÛ[X™\‰ÊBˆ™]\›ˆÛ˜[YNˆ›İÖÛ˜[YWH›Üˆ˜[YH[ˆ˜[Y\ßBˆYˆ›ÛÛX[œÊ˜[Y\ÊN‚ˆ™YY
[
\J›İË™Ù]
˜[YJJH\È›ÛÛ›Üˆ˜[YH[ˆ˜[Y\ÊK	ÙXYÛ›ÜÚ\×ÜÜYYØ›ÛÛX[‰ÊBˆ™]\›ˆÛ˜[YNˆ›İÖÛ˜[YWH›Üˆ˜[YH[ˆ˜[Y\ßBˆYˆ›İË™Ù]
	Ü\™›Ü›X[˜ÙQØ]IÊHOH	Üİ[[X\IÎ‚ˆ™YY
›İË™Ù]
	ÛX\šÙ]ØÛÜIÊHOH	ØÚ[˜IÈ[™ˆ[
\Ú[œİ[˜ÙJ›İË™Ù]
˜[YJK\İ
H[™[Š›İÖÛ˜[YWJHH[™[
][ˆ]È›Üˆ][ˆ›İÖÛ˜[YWJBˆ›Üˆ˜[YH[ˆ
	Ü›İ]\ÉË	ØXØÙ\Y˜\Ù[[™T›İ]\ÉÊJH[™ˆ[
\J›İË™Ù]
˜[YJJH\È[[™H›İÖÛ˜[YWHHL›Üˆ˜[YH[ˆ
	ÜØ[\\ÉË	ÜÛİÔØ[\\ÉÊJKˆ	ÙXYÛ›ÜÚ\×ÜÜYYÜİ[[X\IÊBˆ™]\›ˆÉÜ\™›Ü›X[˜ÙQØ]IÎˆ	Üİ[[X\IË	ÛX\šÙ]ØÛÜIÎˆ	ØÚ[˜IË	Ü›İ]\ÉÎˆ\İ
›İÖÉÜ›İ]\É×JKˆ	ØXØÙ\Y˜\Ù[[™T›İ]\ÉÎˆ\İ
›İÖÉØXØÙ\Y˜\Ù[[™T›İ]\É×JK	ÜØ[\\ÉÎˆ›İÖÉÜØ[\\É×K	ÜÛİÔØ[\\ÉÎˆ›İÖÉÜÛİÔØ[\\É×Kˆ
Š˜›ÛÛX[œÊ
	Ù[˜İ[Û˜[\ÜÙY	Ë	Ü\™›Ü›X[˜ÙPXØÙ\Y	Ë	Û][˜ŞP›ØÚÚ[™ÉË	ØXØÙ\Y˜\Ù[[™Q[™›Ü˜ÙY	ÊJ_Bˆ™YY
\Ú[œİ[˜ÙJ›İË™Ù]
	Ü]	ÊKİŠH[™›İÖÉÜ]	×H[ˆ]Ë	ÙXYÛ›ÜÚ\×ÜÜYYÜ›İ]IÊBˆ›İ]HHÉÜ]	Îˆ›İÖÉÜ]	×_BˆYˆ›İË™Ù]
	Ü\™›Ü›X[˜ÙT™\]Y\İ	ÊH[ˆÉÜİ\Y	Ë	ØÛÛ\]IË	Ù˜Z[Y	ßN‚ˆ™\İ[HÊŠœ›İ]K	Ü\™›Ü›X[˜ÙT™\]Y\İ	Îˆ›İÖÉÜ\™›Ü›X[˜ÙT™\]Y\İ	×_BˆYˆ›İÖÉÜ\™›Ü›X[˜ÙT™\]Y\İ	×HOH	Üİ\Y	Î‚ˆ™\İ[\]J[X™\œÊ
	ÜÙXÛÛ™ÉË
JJBˆYˆ›İÖÉÜ\™›Ü›X[˜ÙT™\]Y\İ	×HOH	ØÛÛ\]IÎ‚ˆ™\İ[\]J›ÛÛX[œÊ
	Ù[˜İ[Û˜[\ÜÙY	Ë
JJBˆYˆ›İÖÉÜ\™›Ü›X[˜ÙT™\]Y\İ	×HOH	Ù˜Z[Y	Î‚ˆ\œ›ÜœÈHÉĞ\ÜÙ\[Û‘\œ›Ü‰Ë	Ò\œ›Ü‰Ë	ÕT“\œ›Ü‰Ë	Õ[Y[İ]\œ›Ü‰Ë	Ò”ÓÓ‘XÛÙQ\œ›Ü‰Ë	Ô™[[İQ\ØÛÛ›™XİY	Ëˆ	Ò[˜ÛÛ\]T™XY	Ë	ĞÛÛ›™Xİ[Û”™\Ù]\œ›Ü‰Ë	ĞÛÛ›™Xİ[Û”™Y\ÙY\œ›Ü‰Ë	Õ˜[YQ\œ›Ü‰Ë	ÒÙ^Q\œ›Ü‰Ë	Õ\Q\œ›Ü‰Ëˆ	ÓÔÑ\œ›Ü‰Ë	ÔÔÓ\œ›Ü‰Ë	Õ[šXÛÙQXÛÙQ\œ›Ü‰ßBˆ™\İ[ÉÙ\œ›Ü•\I×HH›İË™Ù]
	Ù\œ›Ü•\IÊHYˆ›İË™Ù]
	Ù\œ›Ü•\IÊH[ˆ\œ›ÜœÈ[ÙH	Ûİ\‰Âˆ™]\›ˆ™\İ[ˆYˆ›İË™Ù]
	ÜÜYY˜\Ù[[™IÊH[ˆ\Ù\Î‚ˆ™\İ[HÊŠœ›İ]K	ÜÜYY˜\Ù[[™IÎˆ›İÖÉÜÜYY˜\Ù[[™I×Kˆ
Š›[X™\œÊ
	Ü™Y™\™[˜ÙTÙXÛÛ™ÉË	ÛYX\İ\™[Y[›Ú\ÙTÙXÛÛ™ÉË	ØÙZ[[™ÔÙXÛÛ™ÉË	ÜÙXÛÛ™ÉÊJKˆ
Š˜›ÛÛX[œÊ
	Ø›ØÚÚ[™ÉË	Ü\ÜÙY	ÊJ_BˆYˆ	Ü™XÚXÚÔÙXÛÛ™ÉÈ[ˆ›İÈÜˆ	Ü™XÚXÚÓYYX[”ÙXÛÛ™ÉÈ[ˆ›İÎ‚ˆ˜[Y\ÈH›İË™Ù]
	Ü™XÚXÚÔÙXÛÛ™ÉÊBˆ™YY
\Ú[œİ[˜ÙJ˜[Y\Ë\İ
H[™[Š˜[Y\ÊHOHÈ[™ˆ[
\J˜[YJH[ˆ
[›Ø]
H[™X]š\Ùš[š]J˜[YJH[™H˜[YHH›Üˆ˜[YH[ˆ˜[Y\ÊKˆ	ÙXYÛ›ÜÚ\×ÜÜYYÜ™XÚXÚÉÊBˆ™\İ[\]J™XÚXÚÔÙXÛÛ™Ï[\İ
˜[Y\ÊK
Š›[X™\œÊ
	Ü™XÚXÚÓYYX[”ÙXÛÛ™ÉË
JJBˆ™]\›ˆ™\İ[ˆYˆ›İË™Ù]
	Ü\™›Ü›X[˜ÙQØ]IÊH[ˆ\Ù\Î‚ˆ™]\›ˆÊŠœ›İ]K	Ü\™›Ü›X[˜ÙQØ]IÎˆ›İÖÉÜ\™›Ü›X[˜ÙQØ]I×K
Š›[X™\œÊ
	ÜÙXÛÛ™ÉË	ØÙZ[[™ÉÊJKˆ
Š˜›ÛÛX[œÊ
	Ü\ÜÙY	Ë	Ù[˜İ[Û˜[\ÜÙY	Ë	Û][˜ŞP›ØÚÚ[™ÉÊJ_Bˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİÙXYÛ›ÜÚ\×ÜÜYYÜØ[\IÊB‚‚™YˆØ]™YÜÜYYÙXYÛ›ÜÚ\Ê\™XİÜK[ŠN‚ˆš[[˜[YHH\™XİÜHÈ	ÜÙ\™\‹\ÜYY\™\İ[šœÛÛ‰ÂˆYˆ›İš[[˜[YK™^\İÊ
N‚ˆ™]\›ˆÉÜ™\Ù[	Îˆ˜[ÙK	ÜÚLM‰Îˆ›Û™K	Ù^]ÛÙIÎˆ›Û™K	ÜØ[\\ÉÎˆ×K	Ü™Z™XİYØ[\\ÉÎˆBˆÈ]][XØ]HH^Xİ\ØYYØ]H[™œ›Ş™[ˆ™Y™\™[˜ÙH™Y›Ü™H^ÜÚ[™ÂˆÈÛ›HZ\ˆÛ›İÛˆX›XÈ›İ]KÜØ[\HšY[Ëˆ™Z]\ˆš[H\È^Xİ]Y‚ˆ›Üˆ˜[YH[ˆ
	Ü™YØÛİY\\™›Ü›X[˜ÙKYØ]KœIË	ØXØÙ\Y\ÜYYX˜\Ù[[™KšœÛÛ‰ÊN‚ˆ^XİYH™^
›İÈ›Üˆ›İÈ[ˆ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×HOH˜[YJBˆ™Yİ[\Š\™XİÜHÈ˜[YKMˆ
ˆL
Bˆ˜]ÈH
\™XİÜHÈ˜[YJKœ™XYØ]\Ê
Bˆ™YY
[Š˜]ÊHOH^XİYÉØ]\É×H[™ÚJ˜]ÊHOH^XİYÉÜÚLM‰×K	ÙXYÛ›ÜÚ\×ÜÜYYÜÛİ\˜ÙIÊBˆ˜\Ù[[™KÈHXYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	ØXØÙ\Y\ÜYYX˜\Ù[[™KšœÛÛ‰ÊBˆ]ÈHÜ›İÖÉÜ]	×H›Üˆ›İÈ[ˆ˜\Ù[[™VÉÜØ[\\É×_Bˆ]Ë˜Y
	ËØØ\œÏÛX\šÙ]XÚ[˜IÊBˆ˜[YK˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠš[[˜[YJBˆ™YY
Ù]
˜[YJHOHÉÙ^]ÛÙIË	ÜØ[\\ÉßH[™\J˜[YK™Ù]
	Ù^]ÛÙIÊJH\È[[™LMHH˜[YVÉÙ^]ÛÙI×HHMH[™ˆ\Ú[œİ[˜ÙJ˜[YK™Ù]
	ÜØ[\\ÉÊK\İ
H[™[Š˜[YVÉÜØ[\\É×JHHLL‹	ÙXYÛ›ÜÚ\×ÜÜYYÜ™\Ü	ÊBˆØ[\\ÈH×Bˆ™Z™XİYHˆ›Üˆ›İÈ[ˆ˜[YVÉÜØ[\\É×N‚ˆN‚ˆØ[\\Ë˜\[™
Ø]™YÜÜYYÜØ[\J›İË]ÊJBˆ^Ù\
™[X\ÙQ\œ›Ü‹\Q\œ›Ü‹˜[YQ\œ›ÜŠN‚ˆ™Z™XİY
ÏHBˆ™]\›ˆÉÜ™\Ù[	ÎˆYK	ÜÚLM‰ÎˆÚJ˜]ÊK	Ù^]ÛÙIÎˆ˜[YVÉÙ^]ÛÙI×K	ÜØ[\\ÉÎˆØ[\\Ë	Ü™Z™XİYØ[\\ÉÎˆ™Z™XİYB‚‚™YˆXYÛ›ÜÙWÜİ\\
\˜[\ÊN‚ˆˆˆ’[œÜXİ^XİHÛ™H˜Z[Yš\œİ\™[X\ÙH\ØYˆ›È[š]İ\İÜˆš[HÜš]K\XØ][Ûˆ™\]Y\İİ]H]]][ÛˆÜˆ[XYÙHØY\È™XXÚX›Kˆˆˆ‚ˆÙ^\ÈHÉÜ[[YTÚIË	ÜšXÚ[™Ô[[YTÚIË	ÙÙ[™\˜][Û’Y	Ë	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ëˆ	ØÛÛ›Û\”ÚIË	Ú[XYÙRY	Ë	ÜÚ[˜ÙIË	İ[[	ßBˆ™YY
\Ú[œİ[˜ÙJ\˜[\ËXİ
H[™Ù]
\˜[\ÊHOHÙ^\Ë	ÙXYÛ›ÜÚ\×ÜÙ[XİÜ‰ÊBˆ›Üˆ˜[YH[ˆ
	Ü[[YTÚIË	ÜšXÚ[™Ô[[YTÚIË	ØÛÛ›Û\”ÚIÊN‚ˆ™YY
\Ú[œİ[˜ÙJ\˜[\ÖÛ˜[YWKİŠH[™™K™[X]Ú
‰ÖØKYŒNW^ÍIË\˜[\ÖÛ˜[YWJK	ÙXYÛ›ÜÚ\×ÜÙ[XİÜ‰ÊBˆ™YY
™K™[X]Ú
‰ÙÙ[—ØÚ[˜WÖÌKNWW
—ÖÌKNWW
‰Ë\˜[\Ë™Ù]
	ÙÙ[™\˜][Û’Y	Ë	ÉÊJH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÍIË\˜[\Ë™Ù]
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ë	ÉÊJH[™ˆ™K™[X]Ú
‰ÜÚLM–ØKYŒNW^ÍIË\˜[\Ë™Ù]
	Ú[XYÙRY	Ë	ÉÊJK	ÙXYÛ›ÜÚ\×ÜÙ[XİÜ‰ÊBˆ[Y\ÈH×Bˆ›Üˆ˜[YH[ˆ
	ÜÚ[˜ÙIË	İ[[	ÊN‚ˆ™YY
\Ú[œİ[˜ÙJ\˜[\ÖÛ˜[YWKİŠH[™™K™[X]Ú
‰×ÍKWW——‰Ë\˜[\ÖÛ˜[YWJKˆ	ÙXYÛ›ÜÚ\×İÚ[™İÉÊBˆ[Y\Ë˜\[™
[
]][YK™]][YK™œ›ÛZ\ÛÙ›Ü›X]
\˜[\ÖÛ˜[YWKœ™\XÙJ	Ö‰Ë	ÊÌŒ	ÊJK[Y\İ[\

JJBˆÚ[˜ÙK[[H[Y\Âˆ™YY
[[HÚ[˜ÙHHÌ[™[[H[
[YK[YJ
JK	ÙXYÛ›ÜÚ\×İÚ[™İÉÊBˆ\™[HTÑHÈ\˜[\ÖÉÜ[[YTÚI×HÈ	ØÚ[˜K[™^	Âˆ›Üˆ\™XİÜH[ˆ
TÑK\™[œ\™[\™[
N‚ˆš]˜]WÙ\™XİÜJ\™XİÜJBˆÚ[™[ˆH\İ
\™[š]\™\Š
JBˆ™YY
[ŠÚ[™[ŠHHŒ	ÙXYÛ›ÜÚ\×Ù\™XİÜWØ›İ[™	ÊBˆX]Ú\ÈH×Bˆ›Üˆ\™XİÜH[ˆÚ[™[‚ˆYˆ›İ™K™[X]Ú
‰ÖØKYŒNW^ÌÌŸIË\™XİÜK›˜[YJN‚ˆÛÛ[YBˆš]˜]WÙ\™XİÜJ\™XİÜJBˆ[—Ùš[HH\™XİÜHÈ	ÔS‹šœÛÛ‰ÂˆYˆ›İ[—Ùš[K™^\İÊ
N‚ˆÛÛ[YBˆ[‹˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠ[—Ùš[JBˆYˆ[
[‹™Ù]
Ù^JHOH\˜[\ÖÚÙ^WH›ÜˆÙ^H[ˆÙ^\ÈHÉÜÚ[˜ÙIË	İ[[	ßJN‚ˆ˜[Y]WÜ[Š[ŠBˆ™YY
›İÙ[™\˜][Û—İ\]J[ŠH[™[–ÉÛ›Û˜ÙI×HOH\™XİÜK›˜[YK	ÙXYÛ›ÜÚ\×Ü[‰ÊBˆX]Ú\Ë˜\[™

\™XİÜK[‹˜]ÊJBˆ™YY
[ŠX]Ú\ÊHOHK	ÙXYÛ›ÜÚ\×İ[š\]YWÜ[‰ÊBˆ\™XİÜK[‹[—Ü˜]ÈHX]Ú\ÖÌBˆ™YY
›İ
\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰ÊK™^\İÊ
H[™›İ
\™XİÜHÈ	ĞPĞÑTQœ[™[™ÉÊK™^\İÊ
K	ÙXYÛ›ÜÚ\×ØXØÙ\Y	ÊBˆ›Û˜XÚË›Û˜XÚ×Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊBˆš[™[™ÜÈHÉÛ›Û˜ÙIÎˆ	Û›Û˜ÙIË	Ü™[X\ÙIÎˆ	Ü[[YTÚIË	ÜšXÚ[™Ô[[YTÚIÎˆ	ÜšXÚ[™Ô[[YTÚIËˆ	ÙÙ[™\˜][Û’Y	Îˆ	ÙÙ[™\˜][Û’Y	Ë	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Îˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ëˆ	Ú[XYÙRY	Îˆ	Ú[XYÙRY	Ë	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Îˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Ëˆ	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰Îˆ	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰ßBˆ™YY
›Û˜XÚË™Ù]
	İ™\œÚ[Û‰ÊHOHH[™›Û˜XÚË™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜KZÜİ\›Û˜XÚË]ŒIÈ[™ˆ[
›Û˜XÚË™Ù]
Y
HOH[–ÜšYÚH›ÜˆYšYÚ[ˆš[™[™ÜËš][\Ê
JH[™ˆ›Û˜XÚË™Ù]
	Ü™]Z[™Y[[YTÚIÊHOH‘URS‘Q[™›Û˜XÚË™Ù]
	Ü™]Z[™Y[›š[™ÉÊH\ÈYH[™ˆ›Û˜XÚË™Ù]
	ØØ[™Y]T™[[İ™Y	ÊH\ÈYH[™›Û˜XÚË™Ù]
	Ú[™Ü™\ÜÔ™\İÜ™Y	ÊH\ÈYH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÍIË›Û˜XÚË™Ù]
	Ü™]Z[™YÛÛZ[™\’Y	Ë	ÉÊJH[™ˆ™K™[X]Ú
‰ÜÚLM–ØKYŒNW^ÍIË›Û˜XÚË™Ù]
	Ü™]Z[™Y[XYÙRY	Ë	ÉÊJK	ÙXYÛ›ÜÚ\×Ü›Û˜XÚÉÊBˆÙ[™\˜][Û—Ù\™XİÜHH\™XİÜHÈ	ÙÙ[™\˜][Û‰Âˆš]˜]WÙ\™XİÜJÙ[™\˜][Û—Ù\™XİÜJBˆÙ[™\˜][Û‹Ù[™\˜][Û—Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠÙ[™\˜][Û—Ù\™XİÜHÈ	ÑÑS‘TUSÓ‹šœÛÛ‰ÊBˆ™YY
ÚJÙ[™\˜][Û—Ü˜]ÊHOH[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×H[™Ù[™\˜][Û‹™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH[–ÉÙÙ[™\˜][Û’Y	×H[™ˆÙ[™\˜][Û‹™Ù]
	Ü[[YTÚIÊHOH[–ÉÜšXÚ[™Ô[[YTÚI×H[™Ù[™\˜][Û‹™Ù]
	Ü™\\™Y	ÊH\ÈYK	ÙXYÛ›ÜÚ\×ÙÙ[™\˜][Û‰ÊBˆÙ[™\˜][Û—Û˜[Y\ÈHÉÑÑS‘TUSÓ‹šœÛÛ‰Ë	Ù]Z[ËœÜ[]IË	Ü]Y\KœÜ[]IË	Ñ’ST—ÔÑSPS•PÔËšœÛÛ‰Ëˆ	Ñ–Ô‘PÑRTšœÛÛ‰Ë	Ô‘PÓÓÒSPUSÓ‹šœÛÛ‰Ë	ÑTÔÔÒUSÓ”Ë›™œÛÛ‰ßBˆš[\ÈH×Bˆ›Üˆ\ØÜš\Üˆ[ˆ[–ÉÙš[\É×N‚ˆš[[˜[YHH
Ù[™\˜][Û—Ù\™XİÜHYˆ\ØÜš\Ü–ÉÛ˜[YI×H[ˆÙ[™\˜][Û—Û˜[Y\È[ÙH\™XİÜJHÈ\ØÜš\Ü–ÉÛ˜[YI×BˆN‚ˆ[™›ÈH™Yİ[\Šš[[˜[YJBˆ^Ù\š[S›İ›İ[™\œ›Ü‚ˆš[\Ë˜\[™
ÉÛ˜[YIÎˆ\ØÜš\Ü–ÉÛ˜[YI×K	Ü™\Ù[	Îˆ˜[ÙK	Ø]\ÉÎˆ›Û™K	Ù^XİY]\ÉÎˆ\ØÜš\Ü–ÉØ]\É×Kˆ	ÜÚ^™SX]Ú\ÉÎˆ˜[ÙK	Üš]˜]IÎˆ˜[Ù_JBˆÛÛ[YBˆš[\Ë˜\[™
ÉÛ˜[YIÎˆ\ØÜš\Ü–ÉÛ˜[YI×K	Ü™\Ù[	ÎˆYK	Ø]\ÉÎˆ[™›ËœİÜÚ^™K	Ù^XİY]\ÉÎˆ\ØÜš\Ü–ÉØ]\É×Kˆ	ÜÚ^™SX]Ú\ÉÎˆ[™›ËœİÜÚ^™HOH\ØÜš\Ü–ÉØ]\É×K	Üš]˜]IÎˆİ]”×ÒSSÑJ[™›ËœİÛ[ÙJHOHÍJBˆ™Yİ[\ŠÓÓ‘’QËL
ˆL
Bˆ[™Ü™\ÜÈHÓÓ‘’QËœ™XYØ]\Ê
Bˆ™]Z[™YHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È›Û˜XÚÖÉÜ™]Z[™YÛÛZ[™\’Y	×H
È	ËÚœÛÛ‰ÊBˆY[]HH›İXİYÚY[]J™]Z[™Y
Bˆ[ˆH[—ÛX\
™]Z[™Y
Bˆ™YY
™]Z[™Y™Ù]
	Ò[XYÙIÊHOH›Û˜XÚÖÉÜ™]Z[™Y[XYÙRY	×H[™™]Z[™YÉÔİ]I×VÉÔ[›š[™É×H\ÈYH[™ˆ[‹™Ù]
	ĞU•ĞÑSWÔ‘SPTÑWÔÒIÊHOH‘URS‘Q[™[‹™Ù]
	ĞU•ĞÑSWĞĞSÕSUSÓ—Õ‘T”ÒSÓ‰ÊHOHĞSÕSUSÓˆ[™ˆ[JİŠš[™[™Ë™Ù]
	ÒÜİÜ	Ë	ÉÊJHOHİŠ˜XÚÙ[™
[™Ü™\ÜÊJH›Üˆš[™[™ÜÈ[‚ˆ
™]Z[™Y™Ù]
	ÒÜİÛÛ™šYÉËßJK™Ù]
	ÔÜš[™[™ÜÉÊHÜˆßJK˜[Y\Ê
H›Üˆš[™[™È[ˆš[™[™ÜÊKˆ	ÙXYÛ›ÜÚ\×Ü™]Z[™Y	ÊBˆN‚ˆ[XYÙHHØÚÙ\Š	ÑÑU	Ë	ËÚ[XYÙ\ËÉÈ
È[–ÉÚ[XYÙRY	×H
È	ËÚœÛÛ‰ÊBˆ[XYÙWÜ™\İ[HÉÜ™\Ù[	ÎˆYK	ÚY[]SX]Ú\ÉÎˆ[XYÙK™Ù]
	ÒY	ÊHOH[–ÉÚ[XYÙRY	×H[™[XYÙK™Ù]
	ÓÜÉÊHOH	Û[^	È[™ˆ[XYÙK™Ù]
	Ğ\˜Ú]Xİ\™IÊHOH	Ø[Y	È[™ˆ[XYÙK™Ù]
	ĞÛÛ™šYÉËßJK™Ù]
	ÓX™[ÉËßJK™Ù]
	ÛÜ™Ë›Ü[˜ÛÛZ[™\œËš[XYÙKœ™]š\Ú[Û‰ÊHOH[–ÉÜ[[YTÚI×_Bˆ^Ù\™[X\ÙQ\œ›Üˆ\È\œ›Ü‚ˆYˆİŠ\œ›ÜŠHOH	ØÚ[˜WÚÜİÙØÚÙ\—ÚÍ	Î‚ˆ˜Z\ÙBˆ[XYÙWÜ™\İ[HÉÜ™\Ù[	Îˆ˜[ÙK	ÚY[]SX]Ú\ÉÎˆ˜[Ù_Bˆš[\—Ü]Y\HH\›[˜ÛÙJÉÙš[\œÉÎˆœÛÛ‹™[\ÊÉÛX™[	ÎˆÉØ]ØÙ[˜K˜Ú[˜K››Û˜ÙOIÈ
È[–ÉÛ›Û˜ÙI×W_J_JBˆÛÛZ[™\œÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÚœÛÛØ[LI‰È
Èš[\—Ü]Y\JBˆ™YY
\Ú[œİ[˜ÙJÛÛZ[™\œË\İ
H[™[ŠÛÛZ[™\œÊHHK	ÙXYÛ›ÜÚ\×ØØ[™Y]\ÉÊBˆØ[™Y]HHÉÜ™\Ù[	Îˆ˜[ÙK	Ü[›š[™ÉÎˆ›Û™K	Üİ]\ÉÎˆ›Û™K	Ù^]ÛÙIÎˆ›Û™K	ÛÛÛRÚ[Y	Îˆ›Û™_BˆYˆÛÛZ[™\œÎ‚ˆ›İÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
ÈÛÛZ[™\œÖÌVÉÒY	×H
È	ËÚœÛÛ‰ÊBˆX™[ÈH›İË™Ù]
	ĞÛÛ™šYÉËßJK™Ù]
	ÓX™[ÉËßJBˆİ]HH›İË™Ù]
	Ôİ]IËßJBˆ™YY
›İË™Ù]
	Ò[XYÙIÊHOH[–ÉÚ[XYÙRY	×H[™X™[Ë™Ù]
	Ø]ØÙ[˜K˜Ú[˜K››Û˜ÙIÊHOH[–ÉÛ›Û˜ÙI×H[™ˆX™[Ë™Ù]
	ÛÜ™Ë›Ü[˜ÛÛZ[™\œËš[XYÙKœ™]š\Ú[Û‰ÊHOH[–ÉÜ[[YTÚI×H[™ˆX™[Ë™Ù]
	Ø]ØÙ[˜Kœ›ÛIÊHOH	Ú[™\[™[XÚ[˜IÈ[™\Jİ]K™Ù]
	Ô[›š[™ÉÊJH\È›ÛÛ[™ˆ\Jİ]K™Ù]
	Ñ^]ÛÙIÊJH\È[[™\Jİ]K™Ù]
	ÓÓÓRÚ[Y	ÊJH\È›ÛÛ[™ˆİ]K™Ù]
	Ôİ]\ÉÊH[ˆÉØÜ™X]Y	Ë	Ü™\İ\[™ÉË	Ü[›š[™ÉË	Ü™[[İš[™ÉË	Ü]\ÙY	Ë	Ù^]Y	Ë	ÙXY	ßK	ÙXYÛ›ÜÚ\×ØØ[™Y]IÊBˆØ[™Y]HHÉÜ™\Ù[	ÎˆYK	Ü[›š[™ÉÎˆİ]VÉÔ[›š[™É×K	Üİ]\ÉÎˆİ]VÉÔİ]\É×Kˆ	Ù^]ÛÙIÎˆİ]VÉÑ^]ÛÙI×K	ÛÛÛRÚ[Y	Îˆİ]VÉÓÓÓRÚ[Y	×_Bˆ]™[ÈHXYÛ›ÜÚ\×Ù]™[Ê[‹Ú[˜ÙK[[
Bˆİ\\HØ]™YÜİ\\ÙXYÛ›ÜÚ\Ê\™XİÜJBˆÙ\™\—ÜÜYYHØ]™YÜÜYYÙXYÛ›ÜÚ\Ê\™XİÜK[ŠBˆ™YY
ÓÓ‘’QËœ™XYØ]\Ê
HOH[™Ü™\ÜÈ[™ˆ›İXİYÚY[]JØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È™]Z[™YÉÒY	×H
È	ËÚœÛÛ‰ÊJHOHY[]Kˆ	ÙXYÛ›ÜÚ\×Ü™]Z[™YØÚ[™ÙY	ÊBˆ™YY
XYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊVÌWHOH[—Ü˜]È[™ˆXYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊVÌWHOH›Û˜XÚ×Ü˜]È[™›İ
\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰ÊK™^\İÊ
Kˆ	ÙXYÛ›ÜÚ\×ØÚ[™ÙY	ÊBˆ\ÚÈHÜËœİ]™œÊTÑJBˆœ™YWØ]\ÈH\ÚË™—Ø˜]˜Z[
ˆ\ÚË™—ÙœœÚ^™Bˆ™YY
\Jœ™YWØ]\ÊH\È[[™Hœ™YWØ]\ÈHLÌNNLMÍNLK	ÙXYÛ›ÜÚ\×Ù\Ú×ØØ\XÚ]IÊBˆ™]\›ˆÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	ØÚ[˜KZÜİ\İ\\YXYÛ›ÜÚ\Ë]ŒIË	Ü™XYÛ›IÎˆYK	ÜÙ[XİÜ‰ÎˆXİ
\˜[\ÊKˆ	Û›Û˜ÙIÎˆ[–ÉÛ›Û˜ÙI×K	Ü[”ÚLM‰ÎˆÚJ[—Ü˜]ÊK	Ü›Û˜XÚÔÚLM‰ÎˆÚJ›Û˜XÚ×Ü˜]ÊK	Ûİ]ÛÛYIÎˆ	Ü›ÛYØ˜XÚÉËˆ	Ùš[\ÉÎˆš[\Ë	ÙÙ[™\˜][Û•™\šYšYY	ÎˆYK	Ú[XYÙIÎˆ[XYÙWÜ™\İ[	Ù\ÚÑœ™YP]\ÉÎˆœ™YWØ]\Ëˆ	Üİ\\	Îˆİ\\	ÜÙ\™\”ÜYY	ÎˆÙ\™\—ÜÜYYˆ	Ü™]Z[™Y	ÎˆÉÚY[]PÛÛ™š\›YY	ÎˆYK	Ü[›š[™ÉÎˆY_K	ØØ[™Y]IÎˆØ[™Y]K	Ù]™[ÉÎˆ]™[ßB‚‚™YˆÚXÚ×Û[İ[YÜ™Y™\™[˜ÙJÛÛZ[™\‹™Y™\™[˜ÙK›Û˜ÙK
‹™\]Z\™WÜ[›š[™ÏUYJN‚ˆ[ˆH[—ÛX\
ÛÛZ[™\ŠBˆ[›š[™ÈHÛÛZ[™\‹™Ù]
	Ôİ]IËßJK™Ù]
	Ô[›š[™ÉÊBˆ™YY
ÛÛZ[™\‹™Ù]
	Ò[XYÙIÊHOH™Y™\™[˜ÙVÉÚ[XYÙRY	×H[™\J[›š[™ÊH\È›ÛÛ[™
[›š[™ÈÜˆ›İ™\]Z\™WÜ[›š[™ÊH[™ˆ[‹™Ù]
	ĞU•ĞÑSWÔ‘SPTÑWÔÒIÊHOH™Y™\™[˜ÙVÉÜ[[YTÚI×H[™ˆ[‹™Ù]
	ĞU•ĞÑSWĞĞSÕSUSÓ—Õ‘T”ÒSÓ‰ÊHOHĞSÕSUSÓˆ[™ˆ[‹™Ù]
	ĞĞUSÑ×ĞÒSWÓĞĞSÔ•S•SQWÔÒIÊHOH™Y™\™[˜ÙVÉÜšXÚ[™Ô[[YTÚI×H[™ˆ[‹™Ù]
	ĞĞUSÑ×ĞÒSWÓĞĞSÓPS’Q‘TÕÔÒLM‰ÊHOH™Y™\™[˜ÙVÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×H[™ˆ[‹™Ù]
	ĞĞUSÑ×ĞÒSWÓĞĞSÑÑS‘TUSÓ—ÑT‰ÊHOHÑS‘TUSÓ—ÓSÕS•[™ˆÛÛZ[™\–ÉĞÛÛ™šYÉ×K™Ù]
	ÓX™[ÉËßJK™Ù]
	Ø]ØÙ[˜K˜Ú[˜K››Û˜ÙIÊHOH›Û˜ÙK	Û[İ[YÜ™Y™\™[˜ÙIÊBˆ[İ[ÈHÜ›İÈ›Üˆ›İÈ[ˆÛÛZ[™\‹™Ù]
	Ó[İ[ÉË×JHYˆ›İË™Ù]
	Ñ\İ[˜][Û‰ÊHOHÑS‘TUSÓ—ÓSÕS•Bˆ\™XİÜHHTÑHÈ™Y™\™[˜ÙVÉÜ[[YTÚI×HÈ	ØÚ[˜K[™^	ÈÈ›Û˜ÙHÈ	ÙÙ[™\˜][Û‰Âˆ™YY
[Š[İ[ÊHOHH[™[İ[ÖÌK™Ù]
	Õ\IÊHOH	Øš[™	È[™[İ[ÖÌK™Ù]
	Ô•ÉÊH\È˜[ÙH[™ˆ[İ[ÖÌK™Ù]
	ÔÛİ\˜ÙIÊHOHİŠ\™XİÜJK	Û[İ[YÙÙ[™\˜][Û‰ÊBˆ™]\›ˆÙ[™\˜][Û—Ü™Y™\™[˜ÙJ™Y™\™[˜ÙK›Û˜ÙJB‚‚™YˆÙ[™\˜][Û—Ü™Y™\™[˜ÙJ™Y™\™[˜ÙK›Û˜ÙJN‚ˆ\™XİÜHHTÑHÈ™Y™\™[˜ÙVÉÜ[[YTÚI×HÈ	ØÚ[˜K[™^	ÈÈ›Û˜ÙHÈ	ÙÙ[™\˜][Û‰Âˆ›Üˆ\™[[ˆ
TÑK\™XİÜKœ\™[œ\™[œ\™[\™XİÜKœ\™[œ\™[\™XİÜKœ\™[
N‚ˆš]˜]WÙ\™XİÜJ\™[
Bˆš]˜]WÙ\™XİÜJ\™XİÜJBˆš[[˜[YHH\™XİÜHÈ	ÑÑS‘TUSÓ‹šœÛÛ‰Âˆ™Yİ[\Šš[[˜[YKMˆ
ˆL
Bˆ˜]ÈHš[[˜[YKœ™XYØ]\Ê
Bˆ™YY
ÚJ˜]ÊHOH™Y™\™[˜ÙVÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×K	Û[İ[YÙÙ[™\˜][Û—Ú\Ú	ÊBˆÙ[™\˜][ÛˆHœÛÛ‹›ØYÊ˜]ÊBˆ™YY
Ù[™\˜][Û‹™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH™Y™\™[˜ÙVÉÙÙ[™\˜][Û’Y	×H[™ˆÙ[™\˜][Û‹™Ù]
	Ü[[YTÚIÊHOH™Y™\™[˜ÙVÉÜšXÚ[™Ô[[YTÚI×H[™Ù[™\˜][Û‹™Ù]
	Ü™\\™Y	ÊH\ÈYH[™ˆÙ[™\˜][Û‹™Ù]
	ÜÛİ\˜ÙIËßJK™Ù]
	Øİ\œÛÜ‰ÊHOH™Y™\™[˜ÙVÉÜÛİ\˜ÙPİ\œÛÜ‰×H[™ˆÙ[™\˜][Û‹™Ù]
	ÜÛİ\˜ÙIËßJK™Ù]
	ÜÛİ\˜ÙSØœÙ\™Y]	ÊHOH™Y™\™[˜ÙVÉÜÛİ\˜ÙSØœÙ\™Y]	×K	Û[İ[YÙÙ[™\˜][Û—ÚY[]IÊBˆ™]\›ˆÙ[™\˜][Û‚‚‚™Yˆ™\šYWÛ]™WÜ™Y™\™[˜ÙJ™Y™\™[˜ÙK›Û˜ÙJN‚ˆˆˆH\İÜšXØ[™XÙZ\\È›İ]šY[˜ÙH]]Èİ]\Èİ[Ù\š[™Ëˆˆˆ‚ˆ™Yİ[\ŠÓÓ‘’QËL
ˆL
Bˆ[™Ü™\ÜÈHÓÓ‘’QËœ™XYØ]\Ê
BˆÜH˜XÚÙ[™
[™Ü™\ÜÊBˆ›İÜÈHÙØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È][VÉÒY	×H
È	ËÚœÛÛ‰ÊH›Üˆ][H[ˆØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÚœÛÛØ[LIÊWBˆÙ\š[™ÈHÜ›İÈ›Üˆ›İÈ[ˆ›İÜÈYˆ[JİŠš[™[™Ë™Ù]
	ÒÜİÜ	Ë	ÉÊJHOHİŠÜ
Bˆ›Üˆš[™[™ÜÈ[ˆ
›İË™Ù]
	ÒÜİÛÛ™šYÉËßJK™Ù]
	ÔÜš[™[™ÜÉÊHÜˆßJK˜[Y\Ê
H›Üˆš[™[™È[ˆš[™[™ÜÊWBˆ™YY
[ŠÙ\š[™ÊHOHK	ÜÙ\š[™×ØÛÛZ[™\‰ÊBˆİ\œ™[HÙ\š[™ÖÌBˆY[]HH›İXİYÚY[]Jİ\œ™[
BˆÚXÚ×Û[İ[YÜ™Y™\™[˜ÙJİ\œ™[™Y™\™[˜ÙK›Û˜ÙJBˆX[
Ü™Y™\™[˜ÙVÉÜ[[YTÚI×JBˆ™YY
ÓÓ‘’QËœ™XYØ]\Ê
HOH[™Ü™\ÜÈ[™ˆ›İXİYÚY[]JØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
Èİ\œ™[ÉÒY	×H
È	ËÚœÛÛ‰ÊJHOHY[]K	Ü™XÛİ™\WÜÙ\š[™×ØÚ[™ÙY	ÊBˆ™]\›ˆİ\œ™[‚‚™Yˆ™XYÛİ]ÛÛYJ\˜[\Ë
‹™\šYWØİ\œ™[UYJN‚ˆˆˆ”™XYÛ›HH\˜X›H™\İ[ÙˆÛ™H]][XØ]Y›Û˜ÙKˆ›È[™™\™[˜ÙBˆœ›ÛH[\ÙY[YKHZ\ÜÚ[™È™XÙZ\ÜˆHİ\œ™[[™Ü™\ÜÈ\ÈXØÙ\[˜ÙKˆˆˆ‚ˆ™[X\ÙK›Û˜ÙHH\˜[\Ë™Ù]
	Ü[[YTÚIË	ÉÊK\˜[\Ë™Ù]
	Û›Û˜ÙIË	ÉÊBˆ™YY
™K™[X]Ú
‰ÖØKYŒNW^ÍIË™[X\ÙJH[™™K™[X]Ú
‰ÖØKYŒNW^ÌÌŸIË›Û˜ÙJK	Ü™XÛİ™\WÚY[]IÊBˆ\™XİÜHHTÑHÈ™[X\ÙHÈ	ØÚ[˜K[™^	ÈÈ›Û˜ÙBˆ›Üˆ\™[[ˆ
TÑK\™XİÜKœ\™[œ\™[\™XİÜKœ\™[\™XİÜJN‚ˆš]˜]WÙ\™XİÜJ\™[
Bˆ™Yİ[\Š\™XİÜHÈ	ÔS‹šœÛÛ‰ËMˆ
ˆL
Bˆ[ˆHœÛÛ‹›ØYÊ
\™XİÜHÈ	ÔS‹šœÛÛ‰ÊKœ™XYØ]\Ê
JBˆ˜[Y]WÜ[Š[ŠBˆ™YY
[–ÉÜ[[YTÚI×HOH™[X\ÙH[™[–ÉÛ›Û˜ÙI×HOH›Û˜ÙK	Ü™XÛİ™\WÜ[‰ÊBˆXØÙ\Y›Û˜XÚÈH\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰Ë\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰Âˆ™YY
›İ
XØÙ\Y™^\İÊ
H[™›Û˜XÚË™^\İÊ
JK	Ü™XÛİ™\WØÛÛ™›Xİ	ÊBˆYˆXØÙ\Y™^\İÊ
N‚ˆ™Yİ[\ŠXØÙ\YMˆ
ˆL
Bˆ˜]ÈHXØÙ\Yœ™XYØ]\Ê
Bˆ™XÙZ\HœÛÛ‹›ØYÊ˜]ÊBˆ™YY
™XÙZ\™Ù]
	Ü™[X\ÙIÊHOH™[X\ÙH[™™XÙZ\™Ù]
	Û›Û˜ÙIÊHOH›Û˜ÙH[™ˆ™XÙZ\™Ù]
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÊHOH[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×K	Ü™XÛİ™\WÜ™XÙZ\	ÊBˆ™\ÜÈH×Bˆ›Üˆ˜[YKšY[[ˆÊ	Ğ”“ÕÔÑT—ÔÔQQšœÛÛ‰Ë	ÜÜYY™\ÜÚLM‰ÊK
	Ğ”“ÕÔÑT—ÑURSËšœÛÛ‰Ë	Ù]Z[Ô™\ÜÚLM‰ÊWN‚ˆ™Yİ[\Š\™XİÜHÈ˜[YKœ›İÜÙ\—Ü™\ÜÛ[Z]
[‹˜[YJJBˆ™\ÜH
\™XİÜHÈ˜[YJKœ™XYØ]\Ê
Bˆ™YY
ÚJ™\Ü
HOH™XÙZ\ÉØœ›İÜÙ\‰×K™Ù]
šY[
K	Ü™XÛİ™\WØœ›İÜÙ\‰ÊBˆ™\ÜË˜\[™
™\Ü
Bˆ™YY
ÚJ‰ÉËš›Ú[Š™\ÜÊJHOH™XÙZ\ÉØœ›İÜÙ\‰×K™Ù]
	Ü™\ÜÚLM‰ÊK	Ü™XÛİ™\WØœ›İÜÙ\‰ÊBˆYˆÛÙWİ\]J[ŠN‚ˆ™]š[İ\ËËÈHXØÙ\YÜ™YXÙ\ÜÛÜŠ[ŠBˆ™YY
™XÙZ\™Ù]
	İ˜[œÚ][Û‰ÊHOH	ØÛÙK]\]IÈ[™ˆ™XÙZ\™Ù]
	Ü™]š[İ\ĞXØÙ\YUYÉÊHOH[–ÉÜ™]š[İ\ĞXØÙ\YUYÉ×H[™ˆ™XÙZ\™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ÊHOH[–ÉÜ™]š[İ\ĞXØÙ\Yİ]TÚLM‰×H[™ˆ™XÙZ\™Ù]
	Ü™]Z[™Y[[YTÚIÊHOH™]š[İ\ÖÉÜ[[YTÚI×H[™ˆ™XÙZ\™Ù]
	Ü™]Z[™Y[XYÙRY	ÊHOH™]š[İ\ÖÉÚ[XYÙRY	×K	Ü™XÛİ™\WØÛÙWÜ™XÙZ\	ÊBˆYˆXØÙ\Yİ\]J[ŠH[™™\šYWØİ\œ™[‚ˆ™YY
™XÙZ\™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH[–ÉÙÙ[™\˜][Û’Y	×H[™™XÙZ\™Ù]
	ÜšXÚ[™Ô[[YTÚIÊHOH[–ÉÜšXÚ[™Ô[[YTÚI×H[™ˆ™XÙZ\™Ù]
	Ú[XYÙRY	ÊHOH[–ÉÚ[XYÙRY	×K	Ü™XÛİ™\WÜ™XÙZ\	ÊBˆ™\šYWÛ]™WÜ™Y™\™[˜ÙJÉÜ[[YTÚIÎˆ™[X\ÙK	ÜšXÚ[™Ô[[YTÚIÎˆ[–ÉÜšXÚ[™Ô[[YTÚI×Kˆ	Ú[XYÙRY	Îˆ[–ÉÚ[XYÙRY	×K	ÙÙ[™\˜][Û’Y	Îˆ[–ÉÙÙ[™\˜][Û’Y	×Kˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Îˆ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×Kˆ	ÜÛİ\˜ÙPİ\œÛÜ‰Îˆ™XÙZ\ÉÜÛİ\˜ÙPİ\œÛÜ‰×K	ÜÛİ\˜ÙSØœÙ\™Y]	Îˆ™XÙZ\ÉÜÛİ\˜ÙSØœÙ\™Y]	×_K›Û˜ÙJBˆ™]\›ˆÉÜİ]\ÉÎˆ	ØXØÙ\Y	Ë	ÚÜİ™XÙZ\˜\ÙM	Îˆ˜\ÙM˜[˜ÛÙJ˜]ÊK™XÛÙJ
K	ÚÜİ™XÙZ\ÚLM‰ÎˆÚJ˜]ÊKˆ	Øœ›İÜÙ\”ÜYY˜\ÙM	Îˆ˜\ÙM˜[˜ÛÙJ™\ÜÖÌJK™XÛÙJ
Kˆ	Øœ›İÜÙ\‘]Z[Ğ˜\ÙM	Îˆ˜\ÙM˜[˜ÛÙJ™\ÜÖÌWJK™XÛÙJ
_BˆYˆ›Û˜XÚË™^\İÊ
N‚ˆ™Yİ[\Š›Û˜XÚËMˆ
ˆL
Bˆ˜]ÈH›Û˜XÚËœ™XYØ]\Ê
Bˆ™XÙZ\HœÛÛ‹›ØYÊ˜]ÊBˆ™YY
™XÙZ\™Ù]
	Ü™[X\ÙIÊHOH™[X\ÙH[™™XÙZ\™Ù]
	Û›Û˜ÙIÊHOH›Û˜ÙH[™ˆ™XÙZ\™Ù]
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÊHOH[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×K	Ü™XÛİ™\WÜ™XÙZ\	ÊBˆYˆXØÙ\Yİ\]J[ŠH[™™\šYWØİ\œ™[‚ˆ™]š[İ\Ë™]š[İ\×Ü™XÙZ\ÈHXØÙ\YÜ™YXÙ\ÜÛÜŠ[ŠBˆ™YY
™XÙZ\™Ù]
	Ü™]Z[™Y[[YTÚIÊHOH™]š[İ\ÖÉÜ[[YTÚI×H[™ˆ™XÙZ\™Ù]
	Ü™]Z[™Y[XYÙRY	ÊHOH™]š[İ\ÖÉÚ[XYÙRY	×H[™ˆ™XÙZ\™Ù]
	Ü™]š[İ\ĞXØÙ\YUYÉÊHOH[–ÉÜ™]š[İ\ĞXØÙ\YUYÉ×H[™ˆ™XÙZ\™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ÊHOH[–ÉÜ™]š[İ\ĞXØÙ\Yİ]TÚLM‰×K	Ü™XÛİ™\WÜ›Û˜XÚÉÊBˆ™\šYWÛ]™WÜ™Y™\™[˜ÙJ™]š[İ\Ë™]š[İ\×Ü™XÙZ\ÉÛ›Û˜ÙI×JBˆ™]\›ˆÉÜİ]\ÉÎˆ	Ü›ÛYØ˜XÚÉË	ÚÜİ›Û˜XÚĞ˜\ÙM	Îˆ˜\ÙM˜[˜ÛÙJ˜]ÊK™XÛÙJ
K	ÚÜİ›Û˜XÚÔÚLM‰ÎˆÚJ˜]Ê_Bˆ™]\›ˆÉÜİ]\ÉÎˆ	Ü[™[™ÉßB‚‚™YˆÚXÚÙYÛØœÙ\˜][ÛŠØœÙ\˜][Û‹
‹[İ×ØXœÙ[Q˜[ÙJN‚ˆ™YY
\Ú[œİ[˜ÙJØœÙ\˜][Û‹Xİ
H[™\JØœÙ\˜][Û‹™Ù]
	Ù›İ[™	ÊJH\È›ÛÛ	Ü™]\™WÛØœÙ\˜][Û‰ÊBˆYˆ›İØœÙ\˜][Û–ÉÙ›İ[™	×N‚ˆ™YY
[İ×ØXœÙ[[™[
ØœÙ\˜][Û‹™Ù]
Ù^JH\È›Û™H›ÜˆÙ^H[ˆ
	İ˜[YIË	Ù]YÉË	ÜÚLM‰ÊJK	Ü™]\™WÛØœÙ\˜][Û‰ÊBˆ™]\›ˆ›Û™Bˆ™YY
\Ú[œİ[˜ÙJØœÙ\˜][Û‹™Ù]
	Ù]YÉÊKİŠH[™™K™[X]Ú
‰È–×ˆ—WŒÙ—^ÌKLH‰ËØœÙ\˜][Û–ÉÙ]YÉ×JH[™ˆ\Ú[œİ[˜ÙJØœÙ\˜][Û‹™Ù]
	ÜÚLM‰ÊKİŠH[™™K™[X]Ú
‰ÖØKYŒNW^ÍIËØœÙ\˜][Û–ÉÜÚLM‰×JH[™ˆ\Ú[œİ[˜ÙJØœÙ\˜][Û‹™Ù]
	İ˜[YIÊKXİ
H[™Ø[›ÛšXØ[ÜÚJØœÙ\˜][Û–Éİ˜[YI×JHOHØœÙ\˜][Û–ÉÜÚLM‰×K	Ü™]\™WÛØœÙ\˜][Û‰ÊBˆ™]\›ˆØœÙ\˜][Û–Éİ˜[YI×B‚‚™YˆÚXÚÙYØXØÙ\YÛØœÙ\˜][ÛŠØœÙ\˜][ÛŠN‚ˆİ]HHÚXÚÙYÛØœÙ\˜][ÛŠØœÙ\˜][ÛŠBˆ™YY
İ]K™Ù]
	İ™\œÚ[Û‰ÊHOHH[™İ]K™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜KXXØÙ\Y\İ]K]ŒIÈ[™İ]K™Ù]
	ÛX\šÙ]	ÊHOH	ØÚ[˜IÈ[™ˆ\Jİ]K™Ù]
	Ü™]š\Ú[Û‰ÊJH\È[[™İ]VÉÜ™]š\Ú[Û‰×Hˆ[™İ]K™Ù]
	Ü[™[™ÉÊH\È›Û™K	Ü™]\™WÜİ]IÊBˆ™XÙZ\ÈHXØÙ\YÜ™Y™\™[˜ÙWÜ™XÙZ\
İ]K™Ù]
	Øİ\œ™[	ÊJBˆÛÛ[Z]Hİ]K™Ù]
	ØÛÛ[Z]	ÊBˆ™YY
\Ú[œİ[˜ÙJÛÛ[Z]Xİ
H[™ÛÛ[Z]™Ù]
	Û›Û˜ÙIÊHOH™XÙZ\ÉÛ›Û˜ÙI×H[™ˆÛÛ[Z]™Ù]
	ØXØÙ\Y]	ÊHOH™XÙZ\™Ù]
	ØXØÙ\Y]	ÊH[™ˆ\Ú[œİ[˜ÙJÛÛ[Z]™Ù]
	Ú[[ÚLM‰ÊKİŠH[™™K™[X]Ú
‰ÖØKYŒNW^ÍIËÛÛ[Z]ÉÚ[[ÚLM‰×JK	Ü™]\™WØÛÛ[Z]	ÊBˆYˆ™XÙZ\™Ù]
	İ˜[œÚ][Û‰ÊHOH	ØÛÙK]\]IÎ‚ˆ™YY
\Ú[œİ[˜ÙJİ]K™Ù]
	Ü›Û˜XÚÉÊKXİ
H[™ˆİ]VÉÜ›Û˜XÚÉ×K™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOHİ]VÉØİ\œ™[	×VÉÙÙ[™\˜][Û’Y	×K	Ü™]\™WÜ›İXİY	ÊBˆYˆİ]K™Ù]
	Ü›Û˜XÚÉÊH\È›İ›Û™N‚ˆ›Û˜XÚ×Ü™XÙZ\ÈHXØÙ\YÜ™Y™\™[˜ÙWÜ™XÙZ\
İ]VÉÜ›Û˜XÚÉ×JBˆYˆİ]VÉÜ›Û˜XÚÉ×VÉÙÙ[™\˜][Û’Y	×HOHİ]VÉØİ\œ™[	×VÉÙÙ[™\˜][Û’Y	×N‚ˆİ\œ™[›Û˜XÚÈHİ]VÉØİ\œ™[	×Kİ]VÉÜ›Û˜XÚÉ×Bˆ™YY
Ø[YWÙÙ[™\˜][Û—Ù]Jİ\œ™[›Û˜XÚÊH[™İ\œ™[ÉÜ[[YTÚI×HOH›Û˜XÚÖÉÜ[[YTÚI×H[™ˆİ\œ™[ÉÚ[XYÙRY	×HOH›Û˜XÚÖÉÚ[XYÙRY	×H[™™XÙZ\ÉÛ›Û˜ÙI×HOH›Û˜XÚ×Ü™XÙZ\ÉÛ›Û˜ÙI×H[™ˆ™XÙZ\™Ù]
	İ˜[œÚ][Û‰ÊHOH	ØÛÙK]\]IÈ[™ˆ™XÙZ\™Ù]
	Ü™]š[İ\ĞXØÙ\YUYÉÊHOHÛÛ[Z]™Ù]
	Ü™]š[İ\ÑUYÉÊH[™ˆ™XÙZ\™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ÊHOHÛÛ[Z]™Ù]
	Ü™]š[İ\Ôİ]TÚLM‰ÊH[™ˆ™XÙZ\™Ù]
	Ü™]Z[™Y[[YTÚIÊHOH›Û˜XÚÖÉÜ[[YTÚI×H[™ˆ™XÙZ\™Ù]
	Ü™]Z[™Y[XYÙRY	ÊHOH›Û˜XÚÖÉÚ[XYÙRY	×K	Ü™]\™WÜ›İXİY	ÊBˆ™]\›ˆİ]B‚‚™YˆÚXÚÙYÜX›XØ][Û—İšY]ÊšY]Ë
‹ÛÛ[Z]YQ˜[ÙJN‚ˆ™YY
\Ú[œİ[˜ÙJšY]ËXİ
K	Ü™]\™WİšY]ÉÊBˆİ]HHÚXÚÙYØXØÙ\YÛØœÙ\˜][ÛŠšY]Ë™Ù]
	ØXØÙ\Y	ÊJBˆ[[HÚXÚÙYÛØœÙ\˜][ÛŠšY]Ë™Ù]
	Ú[[	ÊK[İ×ØXœÙ[[›İÛÛ[Z]Y
BˆYˆ[[\È›Û™N‚ˆ™]\›ˆİ]K›Û™Bˆ™YY
[[™Ù]
	İ™\œÚ[Û‰ÊHOHH[™[[™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜K\X›XØ][Û‹Z[[]ŒIÈ[™[[™Ù]
	ÛX\šÙ]	ÊHOH	ØÚ[˜IÈ[™ˆ\J[[™Ù]
	Ü™]š\Ú[Û‰ÊJH\È[[™[[ÉÜ™]š\Ú[Û‰×Hˆ[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÌÌŸIË[[™Ù]
	Û›Û˜ÙIË	ÉÊJH[™ˆ[[™Ù]
	Üİ]\ÉÊH[ˆ

	ØÛÛ[Z]Y	Ë
HYˆÛÛ[Z]Y[ÙH
	ØÛÛ[Z]Y	Ë	ØX›ÜY	ÊJK	Ü™]\™WÚ[[	ÊBˆ™\ÛÛ][ÛˆH[[™Ù]
	Ü™\ÛÛ][Û‰ÊBˆ™YY
\Ú[œİ[˜ÙJ™\ÛÛ][Û‹Xİ
H[™™\ÛÛ][Û‹™Ù]
	ØXØÙ\YUYÉÊHOHšY]ÖÉØXØÙ\Y	×VÉÙ]YÉ×H[™ˆ™\ÛÛ][Û‹™Ù]
	ØXØÙ\YÚLM‰ÊHOHšY]ÖÉØXØÙ\Y	×VÉÜÚLM‰×K	Ü™]\™WÚ[[Ü™\ÛÛ][Û‰ÊBˆYˆ[[ÉÜİ]\É×HOH	ØÛÛ[Z]Y	Î‚ˆÛÛ[Z]Hİ]VÉØÛÛ[Z]	×BˆÜšYÚ[˜[HÊŠš[[	Üİ]\ÉÎˆ	Ü[™[™ÉË	Ü™\ÛÛ][Û‰Îˆ›Û™_BˆØ[™Y]HHÚÙ^Nˆ˜[YH›ÜˆÙ^K˜[YH[ˆİ]VÉØİ\œ™[	×Kš][\Ê
HYˆÙ^HOH	Ü›ÛÙ‰ßBˆš[ÜˆH[[™Ù]
	Ü™]š[İ\ÉÊBˆš[Ü—İ˜[YHHÚXÚÙYÛØœÙ\˜][ÛŠš[Ü‹[İ×ØXœÙ[UYJBˆ™YY
™\ÛÛ][Û‹™Ù]
	ÚÚ[™	ÊHOH	ØXØÙ\Y	È[™ˆ™\ÛÛ][Û‹™Ù]
	ÚÜİ™XÙZ\ÚLM‰ÊHOHİ]VÉØİ\œ™[	×VÉÜ›ÛÙ‰×VÉÚÜİ™XÙZ\ÚLM‰×H[™ˆÛÛ[Z]ÉÛ›Û˜ÙI×HOH[[ÉÛ›Û˜ÙI×H[™ÛÛ[Z]ÉÚ[[ÚLM‰×HOHØ[›ÛšXØ[ÜÚJÜšYÚ[˜[
H[™ˆÛÛ[Z]™Ù]
	Ü™]š[İ\ÑUYÉÊHOHš[Ü–ÉÙ]YÉ×H[™ÛÛ[Z]™Ù]
	Ü™]š[İ\Ôİ]TÚLM‰ÊHOHš[Ü–ÉÜÚLM‰×H[™ˆØ[™Y]HOH[[™Ù]
	ØØ[™Y]IÊH[™İ]K™Ù]
	Ü›Û˜XÚÉÊHOH
š[Ü—İ˜[YK™Ù]
	Øİ\œ™[	ÊHYˆš[Ü—İ˜[YH[ÙH›Û™JKˆ	Ü™]\™WÚ[[Øš[™[™ÉÊBˆYˆš[Ü—İ˜[YH[™Ø[™Y]VÉÙÙ[™\˜][Û’Y	×HOHš[Ü—İ˜[YVÉØİ\œ™[	×VÉÙÙ[™\˜][Û’Y	×N‚ˆ™YY
[[™Ù]
	İ˜[œÚ][Û‰ÊHOH	ØÛÙK]\]IË	Ü™]\™WØÛÙWÚ[[	ÊBˆ[ÙN‚ˆ™YY
[[™Ù]
	İ˜[œÚ][Û‰ÊH\È›Û™K	Ü™]\™WØÛÙWÚ[[	ÊBˆ[ÙN‚ˆ™YY
™\ÛÛ][Û‹™Ù]
	ÚÚ[™	ÊH[ˆ
	Û™]™\—Ü™\Ù\™Y	Ë	Ü›ÛYØ˜XÚÉÊH[™ˆ™\ÛÛ][Û‹™Ù]
	ÚÜİ™XÙZ\ÚLM‰ÊH\È›Û™K	Ü™]\™WÚ[[Ü™\ÛÛ][Û‰ÊBˆ™]\›ˆİ]K[[‚‚™Yˆ™Y™\™[˜ÙWÜ[Š™Y™\™[˜ÙK™XÙZ\
N‚ˆ\™XİÜHHTÑHÈ™Y™\™[˜ÙVÉÜ[[YTÚI×HÈ	ØÚ[˜K[™^	ÈÈ™XÙZ\ÉÛ›Û˜ÙI×Bˆ›Üˆ\™[[ˆ
TÑK\™XİÜKœ\™[œ\™[\™XİÜKœ\™[\™XİÜJN‚ˆš]˜]WÙ\™XİÜJ\™[
Bˆ™Yİ[\Š\™XİÜHÈ	ÔS‹šœÛÛ‰ËMˆ
ˆL
Bˆ[ˆHœÛÛ‹›ØYÊ
\™XİÜHÈ	ÔS‹šœÛÛ‰ÊKœ™XYØ]\Ê
JBˆ˜[Y]WÜ[Š[ŠBˆš[™[™ÜÈHÉÜ[[YTÚIÎˆ	Ü[[YTÚIË	ÜšXÚ[™Ô[[YTÚIÎˆ	ÜšXÚ[™Ô[[YTÚIË	Ú[XYÙRY	Îˆ	Ú[XYÙRY	Ëˆ	ÙÙ[™\˜][Û’Y	Îˆ	ÙÙ[™\˜][Û’Y	Ë	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Îˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ëˆ	Ü™XÙZ\ÚLM‰Îˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Ë	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰Îˆ	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰ßBˆ™YY
[‹™Ù]
	Û›Û˜ÙIÊHOH™XÙZ\ÉÛ›Û˜ÙI×H[™[
™Y™\™[˜ÙVÛYHOH[‹™Ù]
šYÚ
H›ÜˆYšYÚ[ˆš[™[™ÜËš][\Ê
JKˆ	Ü™]\™WÜ[—Øš[™[™ÉÊBˆ™]\›ˆ\™XİÜK[‚‚‚™Yˆ™\šYšYYÚ\İÜJ™Y™\™[˜ÙK™]š[İ\ÏS›Û™JN‚ˆ™XÙZ\˜]ÈHXØÙ\YÜ™Y™\™[˜ÙWÜ™XÙZ\
™Y™\™[˜ÙJBˆİ]ÛÛYHH™XYÛİ]ÛÛYJÉÜ[[YTÚIÎˆ™Y™\™[˜ÙVÉÜ[[YTÚI×K	Û›Û˜ÙIÎˆ™XÙZ\ÉÛ›Û˜ÙI×_K™\šYWØİ\œ™[Q˜[ÙJBˆ™YY
İ]ÛÛYK™Ù]
	Üİ]\ÉÊHOH	ØXØÙ\Y	È[™İ]ÛÛYK™Ù]
	ÚÜİ™XÙZ\˜\ÙM	ÊHOH˜\ÙM˜[˜ÛÙJ˜]ÊK™XÛÙJ
H[™ˆİ]ÛÛYK™Ù]
	ÚÜİ™XÙZ\ÚLM‰ÊHOHÚJ˜]ÊK	Ü™]\™WÚ\İÜIÊBˆË[ˆH™Y™\™[˜ÙWÜ[Š™Y™\™[˜ÙK™XÙZ\
BˆYˆ™]š[İ\È\È›İ›Û™N‚ˆ™YY
XØÙ\Yİ\]J[ŠH[™[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IÊHOH™]š[İ\ÖÉİ˜[YI×H[™ˆ[‹™Ù]
	Ü™]š[İ\ĞXØÙ\YUYÉÊHOH™]š[İ\ÖÉÙ]YÉ×H[™ˆ[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ÊHOH™]š[İ\ÖÉÜÚLM‰×K	Ü™]\™WÛÜšYÚ[˜[Ü[‰ÊBˆ™]\›ˆ™XÙZ\‚‚™YˆØ[YWÙÙ[™\˜][Û—Ù]JYšYÚ
N‚ˆÙ^\ÈH
	ÛX\šÙ]	Ë	ÙÙ[™\˜][Û’Y	Ë	ÛİÛ™\‰Ë	Ü™XÙZ\ÚLM‰Ë	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰Ëˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ë	ÜÛİ\˜ÙPİ\œÛÜ‰Ë	ÜÛİ\˜ÙSØœÙ\™Y]	Ë	ÜšXÚ[™Ô[[YTÚIÊBˆ™]\›ˆ[
Ù^H[ˆY[™Ù^H[ˆšYÚ[™YÚÙ^WHOHšYÚÚÙ^WH›ÜˆÙ^H[ˆÙ^\ÊB‚‚™Yˆ\Ş[Y[ÚY[]J™Y™\™[˜ÙJN‚ˆ™XÙZ\ÈHXØÙ\YÜ™Y™\™[˜ÙWÜ™XÙZ\
™Y™\™[˜ÙJBˆ™]\›ˆ™Y™\™[˜ÙVÉÜ[[YTÚI×K™XÙZ\ÉÛ›Û˜ÙI×B‚‚™YˆÛÙWÜ™Y›YÚ
\˜[\ÊN‚ˆˆˆ”™XY›İ[™YXØÙ\YY]Y]H›ÜˆHÛÙK[Û›H™[X\ÙKˆ›ÈÙ[™\˜][Û‚ˆ™\İÜ™Kİ\Y\ˆ™\]Y\İ\™XİÜHÜ™X][ÛˆÜˆÜİÜš]H\È\™›Ü›YYˆˆˆ‚ˆ™YY
\Ú[œİ[˜ÙJ\˜[\ËXİ
H[™
Ù]
\˜[\ÊHOHÉÜ™]š[İ\ĞXØÙ\Y	ßBˆÜˆÙ]
\˜[\ÊHOHÉÜ™]š[İ\ĞXØÙ\Y	Ë	ÚÛÜ™XSØØ[	ßH[™\˜[\ÖÉÚÛÜ™XSØØ[	×H\ÈYBˆÜˆÙ]
\˜[\ÊHOHÉÜ™]š[İ\ĞXØÙ\Y	Ë	İXYSØØ[	ßH[™\˜[\ÖÉİXYSØØ[	×H\ÈYBˆÜˆÙ]
\˜[\ÊHOHÉÜ™]š[İ\ĞXØÙ\Y	Ë	Ù]\›ÜSØØ[	ßH[™\˜[\ÖÉÙ]\›ÜSØØ[	×H\ÈYBˆÜˆÙ]
\˜[\ÊHOHÉÜ™]š[İ\ĞXØÙ\Y	Ë	ÙÜ™Y[“ØØ[	ßH[™\˜[\ÖÉÙÜ™Y[“ØØ[	×H\ÈYBˆÜˆÙ]
\˜[\ÊHOHÉÜ™]š[İ\ĞXØÙ\Y	Ë	ÙÙ[Ü™ÚXSØØ[	ßH[™\˜[\ÖÉÙÙ[Ü™ÚXSØØ[	×H\ÈYJK	ØÛÙWÜ™Y›YÚÜ\˜[Y]\œÉÊBˆİ]HHÚXÚÙYØXØÙ\YÛØœÙ\˜][ÛŠ\˜[\ÖÉÜ™]š[İ\ĞXØÙ\Y	×JBˆ™Y™\™[˜ÙHHİ]VÉØİ\œ™[	×BˆØÚÈHÜË›Ü[Š	ËÜ[‹ÛØÚËØ]ØÙ[˜K\[[YKXÚ[™ÙK›ØÚÉËÜË“×Ô‘Ó“HÜË“×Ó“Ñ“ÓÕÈÜË“×ĞÓÑVPÊBˆN‚ˆ[™›ÈHÜË™œİ]
ØÚÊBˆ™YY
İ]”×ÒTÔ‘QÊ[™›ËœİÛ[ÙJH[™[™›ËœİİZYOH[™[™›ËœİÛ›[šÈOHK	Ü[[YWÛØÚÉÊBˆ˜Û™›ØÚÊØÚË˜Û“ĞÒ×ÑV˜Û“ĞÒ×ÓŠBˆ™XÙZ\H™\šYšYYÚ\İÜJ™Y™\™[˜ÙJBˆ™]Z[™YH™\šYWÛ]™WÜ™Y™\™[˜ÙJ™Y™\™[˜ÙK™XÙZ\ÉÛ›Û˜ÙI×JBˆY[]HH›İXİYÚY[]J™]Z[™Y
BˆÙ[Ü™ÚXWÚÛ›İÛYÙO]™\šYWÙÙ[Ü™ÚXWØ[™YÚÛ›İÛYÙJ™]Z[™Y
HYˆ\˜[\Ë™Ù]
	ÙÙ[Ü™ÚXSØØ[	ÊH\ÈYH[ÙH›Û™BˆÙ[Ü™ÚXWİ\™Ù]\™XYÙÙ[Ü™ÚXWÛØØ[İ\™Ù]

HYˆ\˜[\Ë™Ù]
	ÙÙ[Ü™ÚXSØØ[	ÊH\ÈYH[ÙH›Û™BˆYˆÙ[Ü™ÚXWİ\™Ù]\È›İ›Û™N˜ÚXÚÙYÙÙ[Ü™ÚXWÚÛ›İÛYÙWØš[™[™ÊÙ[Ü™ÚXWİ\™Ù]Ù[Ü™ÚXWÚÛ›İÛYÙJBˆÜ™Y[—ÚÛ›İÛYÙO]™\šYWÙÜ™Y[—Ø[™YÚÛ›İÛYÙJ™]Z[™Y
HYˆ\˜[\Ë™Ù]
	ÙÜ™Y[“ØØ[	ÊH\ÈYH[ÙH›Û™BˆÜ™Y[—İ\™Ù]\™XYÙÜ™Y[—ÛØØ[İ\™Ù]

HYˆ\˜[\Ë™Ù]
	ÙÜ™Y[“ØØ[	ÊH\ÈYH[ÙH›Û™BˆYˆÜ™Y[—İ\™Ù]\È›İ›Û™N˜ÚXÚÙYÙÜ™Y[—ÚÛ›İÛYÙWØš[™[™ÊÜ™Y[—İ\™Ù]Ü™Y[—ÚÛ›İÛYÙJBˆ™Yİ[\ŠÓÓ‘’QËL
ˆL
Bˆ[™Ü™\ÜÈHÓÓ‘’QËœ™XYØ]\Ê
Bˆ\™XİÜK[ˆH™Y™\™[˜ÙWÜ[Š™Y™\™[˜ÙK™XÙZ\
Bˆ[—ÜÚHHš[WÜÚJ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊBˆ˜]×ÛX[šY™\İH
\™XİÜHÈ	ÙÙ[™\˜][Û‰ÈÈ	ÑÑS‘TUSÓ‹šœÛÛ‰ÊKœ™XYØ]\Ê
Bˆ™YY
ÚJ˜]×ÛX[šY™\İ
HOH™Y™\™[˜ÙVÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×K	ØÛÙWÛX[šY™\İØÚ[™ÙY	ÊBˆ™Yİ[\Š\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ËMˆ
ˆL
Bˆ˜]×ÛÜ˜XÛHH
\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊKœ™XYØ]\Ê
Bˆ\ØÜš\ÜˆH™^
›İÈ›Üˆ›İÈ[ˆ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×HOH	ØXØÙ\[˜ÙKšœÛÛ‰ÊBˆ™YY
[Š˜]×ÛÜ˜XÛJHOH\ØÜš\Ü–ÉØ]\É×H[™ÚJ˜]×ÛÜ˜XÛJHOH\ØÜš\Ü–ÉÜÚLM‰×K	ØÛÙWÛÜ˜XÛWØÚ[™ÙY	ÊBˆÚXÚÙYØÛÙWÛÜ˜XÛJœÛÛ‹›ØYÊ˜]×ÛÜ˜XÛJK™Y™\™[˜ÙJBˆ™YY
š[WÜÚJ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊHOH[—ÜÚH[™ÓÓ‘’QËœ™XYØ]\Ê
HOH[™Ü™\ÜÈ[™ˆ›İXİYÚY[]JØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È™]Z[™YÉÒY	×H
È	ËÚœÛÛ‰ÊJHOHY[]Kˆ	ØÛÙWÜ™Y›YÚØÚ[™ÙY	ÊBˆ\ÚÈHÜËœİ]™œÊTÑJBˆÙ[™\˜][Û—Ùš[\ÈHÜ›İÈ›Üˆ›İÈ[ˆ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×H[ˆÑS‘TUSÓ—Ñ’ST×Bˆ™]\›ˆÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	ØÚ[˜KXÛÙK\™Y›YÚ]ŒIË	Ü[[YTÚIÎˆ™Y™\™[˜ÙVÉÜ[[YTÚI×Kˆ	ÙÙ[™\˜][Û’Y	Îˆ™Y™\™[˜ÙVÉÙÙ[™\˜][Û’Y	×K	Ü™]š[İ\Ô[”ÚLM‰Îˆ[—ÜÚKˆ	Ü™]š[İ\ÓÜ˜XÛTÚLM‰ÎˆÚJ˜]×ÛÜ˜XÛJKˆ	ÙÙ[™\˜][Û‘š[\ÉÎˆÙ[™\˜][Û—Ùš[\Ëˆ	ÙÙ[™\˜][Û]\ÉÎˆİ[J›İÖÉØ]\É×H›Üˆ›İÈ[ˆÙ[™\˜][Û—Ùš[\ÊKˆ	Ø]˜Z[X›Q\ÚĞ]\ÉÎˆ\ÚË™—Ø˜]˜Z[
ˆ\ÚË™—ÙœœÚ^™Kˆ	ÙÙ[™\˜][Û“X[šY™\İ˜\ÙM	Îˆ˜\ÙM˜[˜ÛÙJ˜]×ÛX[šY™\İ
K™XÛÙJ
Kˆ	ØXØÙ\[˜ÙP˜\ÙM	Îˆ˜\ÙM˜[˜ÛÙJ˜]×ÛÜ˜XÛJK™XÛÙJ
Kˆ	Üİ\Y\”™\]Y\İÉÎˆ	ÙÙ[™\˜][Û•Üš]\ÉÎˆˆ
ŠŠÉÚÛÜ™XU\™Ù]	Îˆ™XYÚÛÜ™XWÛØØ[İ\™Ù]

_HYˆ\˜[\Ë™Ù]
	ÚÛÜ™XSØØ[	ÊH\ÈYH[ÙHßJKˆ
ŠŠÉÙ]\›ÜU\™Ù]	Îœ™XYÙ]\›ÜWÛØØ[İ\™Ù]
™\šYWÙš[\ÏUYJK	Ü™\Ù\™YÛÜ™XU\™Ù]	Îœ™XYÚÛÜ™XWÛØØ[İ\™Ù]

Kˆ	Ü™\Ù\™YXYU\™Ù]	Îœ™XYİXYWÛØØ[İ\™Ù]

K	Ü™\Ù\™YÜ™Y[•\™Ù]	Îœ™XYÙÜ™Y[—ÛØØ[İ\™Ù]

Kˆ	Ü™\Ù\™YÙ[Ü™ÚXU\™Ù]	Îœ™XYÙÙ[Ü™ÚXWÛØØ[İ\™Ù]

_HYˆ\˜[\Ë™Ù]
	Ù]\›ÜSØØ[	ÊH\ÈYH[ÙHßJKˆ
ŠŠÉİXYU\™Ù]	Îˆ™XYİXYWÛØØ[İ\™Ù]

K	Ü™\Ù\™YÛÜ™XU\™Ù]	Îœ™XYÚÛÜ™XWÛØØ[İ\™Ù]

_BˆYˆ\˜[\Ë™Ù]
	İXYSØØ[	ÊH\ÈYH[ÙHßJKˆ
ŠŠÉÙÙ[Ü™ÚXU\™Ù]	Î™Ù[Ü™ÚXWİ\™Ù]	Ü™\Ù\™YÛÜ™XU\™Ù]	Îœ™XYÚÛÜ™XWÛØØ[İ\™Ù]

Kˆ	Ü™\Ù\™YXYU\™Ù]	Îœ™XYİXYWÛØØ[İ\™Ù]

K	Ü™\Ù\™YÜ™Y[•\™Ù]	Îœ™XYÙÜ™Y[—ÛØØ[İ\™Ù]

K	ÙÙ[Ü™ÚXP[™YÛ›İÛYÙIÎ™Ù[Ü™ÚXWÚÛ›İÛYÙ_BˆYˆ\˜[\Ë™Ù]
	ÙÙ[Ü™ÚXSØØ[	ÊH\ÈYH[ÙHßJKˆ
ŠŠÉÙÜ™Y[•\™Ù]	Î™Ü™Y[—İ\™Ù]	Ü™\Ù\™YÛÜ™XU\™Ù]	Îœ™XYÚÛÜ™XWÛØØ[İ\™Ù]

Kˆ	Ü™\Ù\™YXYU\™Ù]	Îœ™XYİXYWÛØØ[İ\™Ù]

K	ÙÜ™Y[[™YÛ›İÛYÙIÎ™Ü™Y[—ÚÛ›İÛYÙ_BˆYˆ\˜[\Ë™Ù]
	ÙÜ™Y[“ØØ[	ÊH\ÈYH[ÙHßJ_Bˆš[˜[N‚ˆÜË˜ÛÜÙJØÚÊB‚‚™YˆÚXÚÙYØÛÙWÛÜ˜XÛJÜ˜XÛK™Y™\™[˜ÙJN‚ˆ™YY
\Ú[œİ[˜ÙJÜ˜XÛKXİ
H[™Ü˜XÛK™Ù]
	İ™\œÚ[Û‰ÊHOHH[™ˆÜ˜XÛK™Ù]
	ÚÚ[™	ÊHOH	ÛØØ[[˜]]™K\™XY\‹ZY^Xİ][ÛœË]ŒIÈ[™ˆÜ˜XÛK™Ù]
	Ü[[YTÚIÊHOH™Y™\™[˜ÙVÉÜ[[YTÚI×H[™ˆÜ˜XÛK™Ù]
	ÜšXÚ[™Ô[[YTÚIÊHOH™Y™\™[˜ÙVÉÜšXÚ[™Ô[[YTÚI×H[™ˆÜ˜XÛK™Ù]
	Ù^XİYÙ[™\˜][Û‰ÊHOH™Y™\™[˜ÙVÉÙÙ[™\˜][Û’Y	×H[™ˆÜ˜XÛK™Ù]
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÊHOH™Y™\™[˜ÙVÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×H[™ˆ\Ú[œİ[˜ÙJÜ˜XÛK™Ù]
	ØØ\Ù\ÉÊK\İ
H[™[ŠÜ˜XÛVÉØØ\Ù\É×JHH	ØÛÙWÛÜ˜XÛWÚY[]IÊB‚‚™YˆÛÛXİÛØØ[ÙÙ[™\˜][Û—Ùš[\Ê™Y™\™[˜ÙK™XÙZ\\ÜÙ\Øİ\œ™[
N‚ˆ\™XİÜK[ˆH™Y™\™[˜ÙWÜ[Š™Y™\™[˜ÙK™XÙZ\
BˆÙ[™\˜][Û—Ü™Y™\™[˜ÙJ™Y™\™[˜ÙK™XÙZ\ÉÛ›Û˜ÙI×JBˆ\ØÜš\ÜœÈHÜ›İÈ›Üˆ›İÈ[ˆ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×H[ˆÔÕĞ•S×Ñ’ST×Bˆ[—ÜÚHHš[WÜÚJ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊBˆYˆ™[˜ÙJ
N‚ˆ\ÜÙ\Øİ\œ™[

Bˆ›Üˆ\™[[ˆ
TÑK\™XİÜKœ\™[œ\™[\™XİÜKœ\™[\™XİÜK\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊN‚ˆš]˜]WÙ\™XİÜJ\™[
Bˆ™Yİ[\Š\™XİÜHÈ	ÔS‹šœÛÛ‰ËMˆ
ˆL
Bˆ™YY
š[WÜÚJ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊHOH[—ÜÚK	Ü™]\™WÜ[—ØÚ[™ÙY	ÊBˆ›İÜÈHÙØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È][VÉÒY	×H
È	ËÚœÛÛ‰ÊH›Üˆ][H[ˆØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÚœÛÛØ[LIÊWBˆ›Üˆ›İÈ[ˆ›İÜÎ‚ˆ›Üˆ[İ[[ˆ›İË™Ù]
	Ó[İ[ÉË×JN‚ˆÛİ\˜ÙHH[İ[™Ù]
	ÔÛİ\˜ÙIÊBˆYˆ›İÛİ\˜ÙN‚ˆÛÛ[YBˆ™YY
\Ú[œİ[˜ÙJÛİ\˜ÙKİŠH[™]
Ûİ\˜ÙJKš\×ØXœÛÛ]J
K	Ü™]\™WÛ[İ[Ü]	ÊBˆ[İ[YH]
Ûİ\˜ÙJKœ™\ÛÛ™J
Bˆ™YY
[İ[YOH\™XİÜH[™[İ[Y›İ[ˆ\™XİÜKœ\™[È[™\™XİÜH›İ[ˆ[İ[Yœ\™[Ëˆ	Ü™]\™WÙš[\×Û[İ[Y	ÊBˆ[]YHœ™YYHˆ›Üˆ\ØÜš\Üˆ[ˆ\ØÜš\ÜœÎ‚ˆ™[˜ÙJ
Bˆš[[˜[YHH
\™XİÜHYˆ\ØÜš\Ü–ÉÛ˜[YI×HOH	Ú[XYÙK\‰È[ÙH\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊHÈ\ØÜš\Ü–ÉÛ˜[YI×BˆN‚ˆš[[˜[YK›İ]

Bˆ^Ù\š[S›İ›İ[™\œ›Ü‚ˆÛÛ[YBˆ™Y›Ü™HH™Yİ[\Šš[[˜[YJBˆ™YY
™Y›Ü™KœİÜÚ^™HOH\ØÜš\Ü–ÉØ]\É×H[™š[WÜÚJš[[˜[YJHOH\ØÜš\Ü–ÉÜÚLM‰×K	Ü™]\™WÙš[WÚ\Ú	ÊBˆ™[˜ÙJ
BˆY\ˆH™Yİ[\Šš[[˜[YJBˆ™YY
[
Ù]]Š™Y›Ü™K˜[YJHOHÙ]]ŠY\‹˜[YJH›Üˆ˜[YH[‚ˆ
	ÜİÙ]‰Ë	ÜİÚ[›ÉË	ÜİÜÚ^™IË	ÜİÛ][YWÛœÉË	ÜİØİ[YWÛœÉÊJK	Ü™]\™WÙš[WØÚ[™ÙY	ÊBˆš[[˜[YK[›[šÊ
Bˆ\™[Ù™HÜË›Ü[Šš[[˜[YKœ\™[ÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–JBˆN‚ˆÜË™œŞ[˜Ê\™[Ù™
Bˆš[˜[N‚ˆÜË˜ÛÜÙJ\™[Ù™
Bˆ™YY
›İš[[˜[YK™^\İÊ
K	Ü™]\™WÙš[WÜİ[Ü™\Ù[	ÊBˆ[]Y
ÏHBˆœ™YY
ÏH\ØÜš\Ü–ÉØ]\É×Bˆ™[˜ÙJ
BˆÈ[ÛÈXZÙHH™]š[İ\È[\œ\Y[›[šÈ\˜X›HÚ[ˆ\È][\›İ[™ˆÈHš[H[™XYHXœÙ[
[˜ÛY[™È[XYÙK\ˆ[ˆH›Û˜ÙH\™XİÜJK‚ˆ›Üˆ\™[[ˆ
\™XİÜK\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊN‚ˆ\™[Ù™HÜË›Ü[Š\™[ÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–JBˆN‚ˆÜË™œŞ[˜Ê\™[Ù™
Bˆš[˜[N‚ˆÜË˜ÛÜÙJ\™[Ù™
Bˆ™]\›ˆÉÙš[\Ñ[]Y	Îˆ[]Y	Ùœ™YY]\ÉÎˆœ™YYB‚‚™Yˆ™]\™WÜ™Y™\™[˜ÙJØœÛÛ]K›İXİYÜ™Y™\™[˜Ù\Ë›İXİYÚYË\ÜÙ\Øİ\œ™[
N‚ˆˆˆ“Û™H[[]]X›H\ÚÈ\™Ù]ˆ]È[›™Y[Èš[\È\™H™[[İ™YÛ›HY\‚ˆ]È›ØÙ\ÜÈ[™]™\H[İ[™Y™\™[˜ÙH\™HÛÛ™NÈ›ÛÙœÈ[™[XYÙ\È™[XZ[‹ˆˆˆ‚ˆ\ÜÙ\Øİ\œ™[

Bˆ™\İ[HÉÜ™]\™YÛÛZ[™\œÉÎˆ	Ù\™XİÜšY\Ñ[]Y	Îˆ	Ú[XYÙ\Ñ[]Y	Îˆ	Ùš[\Ñ[]Y	Îˆ	Ùœ™YY]\ÉÎˆBˆYˆØœÛÛ]H\È›Û™N‚ˆ™]\›ˆÊŠœ™\İ[	Ü™X\ÛÛ‰Îˆ	Û›×Ü™]š[İ\×Ü›Û˜XÚÉßBˆ›İXİYHÙ\Ş[Y[ÚY[]J™Y™\™[˜ÙJH›Üˆ™Y™\™[˜ÙH[ˆ›İXİYÜ™Y™\™[˜Ù\ÈYˆ™Y™\™[˜Ù_Bˆ™YY
ØœÛÛ]K™Ù]
	ÛX\šÙ]	ÊHOH	ØÚ[˜IÈ[™ØœÛÛ]K™Ù]
	Ü[[YTÚIÊHOH‘URS‘Q[™ˆ\Ş[Y[ÚY[]JØœÛÛ]JH›İ[ˆ›İXİY	Ü™]\™WÜ›İXİY	ÊBˆÛÜ™XÙZ\H™\šYšYYÚ\İÜJØœÛÛ]JBˆ›İÜÈHÙØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È][VÉÒY	×H
È	ËÚœÛÛ‰ÊH›Üˆ][H[ˆØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÚœÛÛØ[LIÊWBˆ\™Ù]ÈHÜ›İÈ›Üˆ›İÈ[ˆ›İÜÈYˆ›İÖÉĞÛÛ™šYÉ×K™Ù]
	ÓX™[ÉËßJK™Ù]
	Ø]ØÙ[˜K˜Ú[˜K››Û˜ÙIÊHOHÛÜ™XÙZ\ÉÛ›Û˜ÙI×WBˆYˆ›İ\™Ù]Î‚ˆ™]\›ˆÊŠœ™\İ[
Š˜ÛÛXİÛØØ[ÙÙ[™\˜][Û—Ùš[\ÊØœÛÛ]KÛÜ™XÙZ\\ÜÙ\Øİ\œ™[
K	Ü™X\ÛÛ‰Îˆ	Ø[™XYWØXœÙ[	ßBˆ™YY
[Š\™Ù]ÊHOHK	Ü™]\™WØ[XšYİ[İ\ÉÊBˆ\™Ù]H\™Ù]ÖÌBˆ™YY
\™Ù]ÉÒY	×H›İ[ˆ›İXİYÚYÈ[™\™Ù]ÉĞÛÛ™šYÉ×K™Ù]
	ÓX™[ÉËßJK™Ù]
	Ø]ØÙ[˜K˜\XØ][Û‰ÊHOH	İÙX‰È[™ˆ\™Ù]ÉĞÛÛ™šYÉ×K™Ù]
	ÓX™[ÉËßJK™Ù]
	Ø]ØÙ[˜Kœ›ÛIÊHOH	Ú[™\[™[XÚ[˜IË	Ü™]\™WÙ›Ü™ZYÛ‰ÊBˆÚXÚ×Û[İ[YÜ™Y™\™[˜ÙJ\™Ù]ØœÛÛ]KÛÜ™XÙZ\ÉÛ›Û˜ÙI×K™\]Z\™WÜ[›š[™ÏQ˜[ÙJBˆY[]HH›İXİYÚY[]J\™Ù]
Bˆ\ÜÙ\Øİ\œ™[

Bˆ™YY
›İXİYÚY[]JØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È\™Ù]ÉÒY	×H
È	ËÚœÛÛ‰ÊJHOHY[]K	Ü™]\™Wİ\™Ù]ØÚ[™ÙY	ÊBˆYˆ\™Ù]ÉÔİ]I×VÉÔ[›š[™É×N‚ˆØÚÙ\Š	ÔÔÕ	Ë	ËØÛÛZ[™\œËÉÈ
È\™Ù]ÉÒY	×H
È	ËÜİÜİLL	ÊBˆİÜYHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È\™Ù]ÉÒY	×H
È	ËÚœÛÛ‰ÊBˆÚXÚ×Û[İ[YÜ™Y™\™[˜ÙJİÜYØœÛÛ]KÛÜ™XÙZ\ÉÛ›Û˜ÙI×K™\]Z\™WÜ[›š[™ÏQ˜[ÙJBˆÈİÜÚ[™Ù\È›ØÙ\ÜÈİ]NÈØÚÙ\ˆX^H[ÛÈ™]\›ˆHØ[YH[İ[X\[‚ˆÈ[›İ\ˆÜ™\‹ˆ™\Ù\™H]™\H[İ[[™]šX]H[ˆHY[]H™[˜ÙK‚ˆ™YY
›İİÜYÉÔİ]I×VÉÔ[›š[™É×H[™ˆ[
İÜYÚÙ^WHOH\™Ù]ÚÙ^WH›ÜˆÙ^H[ˆ
	ÒY	Ë	Ò[XYÙIË	ĞÛÛ™šYÉË	ÒÜİÛÛ™šYÉÊJH[™ˆØ[›ÛšXØ[Û[İ[ÊİÜYÉÓ[İ[É×JHOHØ[›ÛšXØ[Û[İ[Ê\™Ù]ÉÓ[İ[É×JKˆ	Ü™]\™Wİ\™Ù]ØÚ[™ÙY	ÊBˆ\ÜÙ\Øİ\œ™[

BˆØÚÙ\Š	ÑSUIË	ËØÛÛZ[™\œËÉÈ
È\™Ù]ÉÒY	×H
È	ÏİY˜[ÙI™›Ü˜ÙOY˜[ÙIÊBˆ\ÜÙ\Øİ\œ™[

Bˆ™]\›ˆÊŠœ™\İ[
Š˜ÛÛXİÛØØ[ÙÙ[™\˜][Û—Ùš[\ÊØœÛÛ]KÛÜ™XÙZ\\ÜÙ\Øİ\œ™[
Kˆ	Ü™]\™YÛÛZ[™\œÉÎˆK	ÙÙ[™\˜][Û’Y	ÎˆØœÛÛ]VÉÙÙ[™\˜][Û’Y	×_B‚‚™Yˆ™]\™WÜ™XÛİ™\J\˜[\ÊN‚ˆˆˆ]][XØ]Y™]HÙˆÛ™H]Y]YYÜİXÛÛ[Z]ÛX[\ˆHØ[\ˆÛÂˆHÚ[˜HX\ÙH[™Ù[™Èœ™\Ú[›™YXØÙ\YÚ[[ØœÙ\˜][ÛœËˆ\Âˆ[˜İ[ÛˆZÙ\ÈHÜİØÚÈ]™]™\ˆ[š]X[^™\ÈHØ[™Y]HÜˆH›Û˜ÙBˆ\™XİÜKˆ[[YÚXš[]HÛÛY\Èœ›ÛHHÜšYÚ[˜[ÛÛ[Z]YÚ]™\ÜËˆˆˆ‚ˆ™]š[İ\×ÛØœÙ\˜][ÛˆH\˜[\Ë™Ù]
	Ü™]š[İ\ĞXØÙ\Y	ÊBˆ™]š[İ\ÈHÚXÚÙYØXØÙ\YÛØœÙ\˜][ÛŠ™]š[İ\×ÛØœÙ\˜][ÛŠBˆÜšYÚ[˜[İšY]ÈH\˜[\Ë™Ù]
	ØXØÙ\YX›XØ][Û‰ÊBˆÜšYÚ[˜[ÜšYÚ[˜[Ú[[HÚXÚÙYÜX›XØ][Û—İšY]ÊÜšYÚ[˜[İšY]ËÛÛ[Z]YUYJBˆ™YY
ÜšYÚ[˜[Ú[[ÉÜ™]š[İ\É×HOH™]š[İ\×ÛØœÙ\˜][Ûˆ[™ˆÜšYÚ[˜[ÉÜ™]š\Ú[Û‰×HOH™]š[İ\ÖÉÜ™]š\Ú[Û‰×H
Èˆ[™ÜšYÚ[˜[™Ù]
	Ü›Û˜XÚÉÊHOH™]š[İ\ÖÉØİ\œ™[	×K	Ü™]\™WÜİXØÙ\ÜÛÜ‰ÊBˆœ™\ÚÈHÚXÚÙYÜX›XØ][Û—İšY]Ê\˜[\Ë™Ù]
	Øİ\œ™[İ]IÊJBˆ™YY
œ™\ÚÉÜ™]š\Ú[Û‰×HHÜšYÚ[˜[ÉÜ™]š\Ú[Û‰×K	Ü™]\™WÜİ]WÛÛ\‰ÊBˆØœÛÛ]HH™]š[İ\Ë™Ù]
	Ü›Û˜XÚÉÊBˆ›İXİYHÙœ™\ÚÉØİ\œ™[	×Kœ™\Ú™Ù]
	Ü›Û˜XÚÉÊWBˆ™YY
ØœÛÛ]H\È›Û™HÜˆ[
™Y™\™[˜ÙH\È›Û™HÜˆ\Ş[Y[ÚY[]J™Y™\™[˜ÙJHOH\Ş[Y[ÚY[]JØœÛÛ]JH›Üˆ™Y™\™[˜ÙH[ˆ›İXİY
Kˆ	Ü™]\™WÜ›İXİY	ÊBˆØÚÈHÜË›Ü[Š	ËÜ[‹ÛØÚËØ]ØÙ[˜K\[[YKXÚ[™ÙK›ØÚÉËÜË“×Ô‘Ó“HÜË“×Ó“Ñ“ÓÕÈÜË“×ĞÓÑVPÊBˆN‚ˆY]Y]HHÜË™œİ]
ØÚÊBˆ™YY
İ]”×ÒTÔ‘QÊY]Y]KœİÛ[ÙJH[™Y]Y]KœİİZYOH[™Y]Y]KœİÛ›[šÈOHK	Ü[[YWÛØÚÉÊBˆ˜Û™›ØÚÊØÚË˜Û“ĞÒ×ÑV˜Û“ĞÒ×ÓŠBˆ™\šYšYYÚ\İÜJ™]š[İ\ÖÉØİ\œ™[	×JBˆ™\šYšYYÚ\İÜJÜšYÚ[˜[ÉØİ\œ™[	×K™]š[İ\×ÛØœÙ\˜][ÛŠBˆİ\œ™[Ü™XÙZ\H™\šYšYYÚ\İÜJœ™\ÚÉØİ\œ™[	×JBˆİ\œ™[H™\šYWÛ]™WÜ™Y™\™[˜ÙJœ™\ÚÉØİ\œ™[	×Kİ\œ™[Ü™XÙZ\ÉÛ›Û˜ÙI×JBˆ[™Ü™\ÜÈHÓÓ‘’QËœ™XYØ]\Ê
BˆİX\™YHÊİ\œ™[œ™\ÚÉØİ\œ™[	×Kİ\œ™[Ü™XÙZ\ÉÛ›Û˜ÙI×JWBˆYˆœ™\Ú™Ù]
	Ü›Û˜XÚÉÊH\È›İ›Û™N‚ˆ›Û˜XÚ×Ü™XÙZ\H™\šYšYYÚ\İÜJœ™\ÚÉÜ›Û˜XÚÉ×JBˆ›İÜÈHÙØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È][VÉÒY	×H
È	ËÚœÛÛ‰ÊH›Üˆ][H[ˆØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÚœÛÛØ[LIÊWBˆ›Û˜XÚÈHÜ›İÈ›Üˆ›İÈ[ˆ›İÜÈYˆ›İÖÉĞÛÛ™šYÉ×K™Ù]
	ÓX™[ÉËßJK™Ù]
	Ø]ØÙ[˜K˜Ú[˜K››Û˜ÙIÊHOH›Û˜XÚ×Ü™XÙZ\ÉÛ›Û˜ÙI×WBˆ™YY
[Š›Û˜XÚÊHOHH[™›Û˜XÚÖÌVÉÒY	×HOHİ\œ™[ÉÒY	×K	Ü™]\™WÜ›Û˜XÚÉÊBˆÚXÚ×Û[İ[YÜ™Y™\™[˜ÙJ›Û˜XÚÖÌKœ™\ÚÉÜ›Û˜XÚÉ×K›Û˜XÚ×Ü™XÙZ\ÉÛ›Û˜ÙI×JBˆİX\™Y˜\[™

›Û˜XÚÖÌKœ™\ÚÉÜ›Û˜XÚÉ×K›Û˜XÚ×Ü™XÙZ\ÉÛ›Û˜ÙI×JJBˆY[]Y\ÈHÜ›İÖÉÒY	×Nˆ›İXİYÚY[]J›İÊH›Üˆ›İËËÈ[ˆİX\™YBˆYˆ\ÜÙ\Øİ\œ™[

N‚ˆ™Yİ[\ŠÓÓ‘’QËL
ˆL
Bˆ™YY
ÓÓ‘’QËœ™XYØ]\Ê
HOH[™Ü™\ÜË	Ú[™Ü™\Ü×ØÚ[™ÙY	ÊBˆ›Üˆ›İË™Y™\™[˜ÙK›Û˜ÙH[ˆİX\™Y‚ˆXİX[HØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È›İÖÉÒY	×H
È	ËÚœÛÛ‰ÊBˆ™YY
›İXİYÚY[]JXİX[
HOHY[]Y\ÖÜ›İÖÉÒY	×WK	Ü™]\™WÜ›İXİYØÚ[™ÙY	ÊBˆÚXÚ×Û[İ[YÜ™Y™\™[˜ÙJXİX[™Y™\™[˜ÙK›Û˜ÙJBˆX[
˜XÚÙ[™
[™Ü™\ÜÊKœ™\ÚÉØİ\œ™[	×VÉÜ[[YTÚI×JBˆ™YY
ÓÓ‘’QËœ™XYØ]\Ê
HOH[™Ü™\ÜË	Ú[™Ü™\Ü×ØÚ[™ÙY	ÊBˆ™]\›ˆ™]\™WÜ™Y™\™[˜ÙJØœÛÛ]K›İXİYÙ]
Y[]Y\ÊK\ÜÙ\Øİ\œ™[
Bˆš[˜[N‚ˆÜË˜ÛÜÙJØÚÊB‚‚‚ˆÈ\È\ÈHÙ\\˜]H\›Z[˜[Z[XYÙH\ÙKˆ^\İ[™È™]\™KÙš[KXÛX[\Y]ÙÂˆÈ™]Z[ˆZ\ˆ[XYÙ\Ñ[]YOHÛÛ˜Xİ[™›ÈYØXŞH[š[™È[H\ÈØ[Y‚TÒSPQÑWÔ‘US•SÓ—ÔÓPÖWÔÒLMˆH	ÙL™˜ØYLX™LLŒM™Œ™ML™ÌŒØÎYØÌXÍNMÙŒÎXŒNNÙŒÌŒÍ‰Â‚‚™Yˆ\Ú[XYÙWÜ™Y™\™[˜Ù\Ê˜[YK˜Z[J
K\L
N‚ˆˆˆ’ÙY\Ü\˜][Û˜[[™\İÜšXØ[™Y™\™[˜Ù\È\İ[™İZ\ÚX›NÈÈ›İ\˜\ÙBˆ]™\H[XYÙHY[[Û™YHH\›Z[˜[[[ÜˆH[ˆ[˜ÛÙY™XÙZ\ˆˆˆ‚ˆ™YY
\H	Ø\Ú[XYÙWÜ™Y™\™[˜ÙWÙ\	ÊBˆ›İ[™H×BˆYˆ\Ú[œİ[˜ÙJ˜[YKXİ
N‚ˆ›Üˆ[˜ÛÙY\ÚY˜[YH[ˆ
ˆ
	ÚÜİ™XÙZ\˜\ÙM	Ë	ÚÜİ™XÙZ\ÚLM‰Ë	ÚÜİ™XÙZ\	ÊKˆ
	ÚÜİ›Û˜XÚĞ˜\ÙM	Ë	ÚÜİ›Û˜XÚÔÚLM‰Ë	ÚÜİ›Û˜XÚÉÊJN‚ˆYˆ[˜ÛÙY[ˆ˜[YN‚ˆ˜]ËXÛÙYHXÛÙWÜ™\Ü
˜[YVÙ[˜ÛÙYJBˆ™YY
[Š˜]ÊHHMˆ
ˆL[™ÚJ˜]ÊHOH˜[YK™Ù]
\ÚY
K	Ø\Ú[XYÙWÜ™Y™\™[˜ÙWÚ\Ú	ÊBˆ›İ[™™^[™
\Ú[XYÙWÜ™Y™\™[˜Ù\ÊXÛÙY˜Z[
È
˜[YK
K\
ÈJJBˆ›ÜˆÙ^KÚ[[ˆ˜[YKš][\Ê
N‚ˆYˆÙ^H[ˆ
	Ú[XYÙRY	Ë	Ü™]Z[™Y[XYÙRY	ÊN‚ˆ™YY
\Ú[œİ[˜ÙJÚ[İŠH[™™K™[X]Ú
‰ÜÚLM–ØKYŒNW^ÍIËÚ[
K	Ø\Ú[XYÙWÜ™Y™\™[˜ÙIÊBˆ›İ[™˜\[™

˜Z[
È
Ù^K
KÚ[
JBˆ[Yˆ\Ú[œİ[˜ÙJÚ[
Xİ\İ
JN‚ˆ›İ[™™^[™
\Ú[XYÙWÜ™Y™\™[˜Ù\ÊÚ[˜Z[
È
Ù^K
K\
ÈJJBˆ[Yˆ\Ú[œİ[˜ÙJ˜[YK\İ
N‚ˆ›Üˆ[™^Ú[[ˆ[[Y\˜]J˜[YJN‚ˆ›İ[™™^[™
\Ú[XYÙWÜ™Y™\™[˜Ù\ÊÚ[˜Z[
È
İŠ[™^
K
K\
ÈJJBˆ™]\›ˆ›İ[™‚‚™Yˆ\›Z[˜[Ø\Ú[XYÙWÙ^Ù\[Û—ØÛÙJ\œ›ÜŠN‚ˆˆˆÛÜÙY^Ù\[Û‹XÛ\ÜËÙ[˜İ[ÛˆX™[ÈÛ›NÈ›Èİ\œ‹]ÈÜˆ˜[Y\Ë‚ˆØœÙ\˜][Û˜[Û›KˆH^\İ[™È˜Z[\™K›Û˜XÚËÛX[\[™[˜Ù\Z[BˆXÚ\Ú[ÛœÈ™[İÈ™[XZ[ˆ[˜Ú[™ÙY[˜ÛY[™È]™\H™[[İ˜[™[˜ÙK‚ˆˆˆ‚ˆÛ\ÜÙ\ÈHĞ›ØÚÚ[™ÒSÑ\œ›Ü‰Ø›ØÚÚ[™×Ú[ÉËš[S›İ›İ[™\œ›Ü‰Ùš[WÛ›İÙ›İ[™	Ëˆ\›Z\ÜÚ[Û‘\œ›Ü‰Ü\›Z\ÜÚ[Û‰Ë[Y[İ]\œ›Ü‰İ[Y[İ]	ËÔÑ\œ›Ü‰ÛÜÉËˆœÛÛ‹’”ÓÓ‘XÛÙQ\œ›Ü‰ÚœÛÛ—ÙXÛÙIË˜[YQ\œ›Ü‰İ˜[YIË\Q\œ›Ü‰İ\IËˆÙ^Q\œ›Ü‰ÚÙ^IË˜[YQ\œ›Ü‰Û˜[YIßBˆÚ]\ÈH
	Ü™\\™IË	Ø]]Üš]IË	ÜÙ[Xİİ\™Ù]	Ë	Ü[—Ü›İXİY	Ë	Ø\ÜÙ\Ü›İXİY	Ë	ØÚXÚ×Ü™Y™\™[˜Ù\ÉË	Ü™\]Z\™WÜ™]\™YÙš[\ÉË	Ú[œÜXİİ\™Ù]	Ë	Ù™[˜ÙIË	Ùœ™YIË	Ü™XYÛİ]ÛÛYIË	Ü™Y™\™[˜ÙWÜ[‰Ë	ÙÙ[™\˜][Û—Ü™Y™\™[˜ÙIË	ØXØÙ\YÜ™YXÙ\ÜÛÜ‰Ë	ØÛÜÙIË	İ[šÛ›İÛ‰ÊBˆÚ[™HÛ\ÜÙ\Ë™Ù]
\J\œ›ÜŠK	İ[™^XİY	ÊBˆÚ]HH	İ[šÛ›İÛ‰Âˆ˜XÙHH\œ›Ü‹—×İ˜XÙX˜XÚ××ÂˆÚ[H˜XÙH\È›İ›Û™N‚ˆœ˜[YHH˜XÙK—Ùœ˜[YBˆYˆœ˜[YK™—ÙÛØ˜[È\ÈÛØ˜[Ê
N‚ˆ˜[YHHœ˜[YK™—ØÛÙK˜Û×Û˜[YBˆYˆ˜[YHOH	××Ú[š]×ÉÈ[™\Ú[œİ[˜ÙJœ˜[YK™—ÛØØ[Ë™Ù]
	ÜÙ[‰ÊK\›Z[˜[\[XYÙPÛX[\
N‚ˆÚ]HH	Ü™\\™IÂˆ[Yˆ˜[YH[ˆÚ]\Î‚ˆÚ]HH˜[YBˆ˜XÙHH˜XÙK—Û™^ˆ™]\›ˆ	ØÚ[˜WÚÜİØ\Ú[XYÙWÙ^Ù\[Û—ÉÈ
ÈÚ[™
È	×ÉÈ
ÈÚ]B‚‚˜Û\ÜÈ\›Z[˜[\[XYÙPÛX[\‚ˆˆˆ“Û™H[XYÙH]]Üš^™YHH™\ÛÛ™YÛÛ[Z]YÜ›ÛYX˜XÚÈX›XØ][Û‹‚ˆ™\\™KÜ™[[İ™HÚ\™H›İÜİØÚÜÎÈHÛÛ›Û\ˆ™Yœ™\Ú\È]Èš]˜]Bˆ]]Üš]H™]ÙY[ˆØ[Ëˆ›ÈØ[\‹\İ\YY[XYÙH\™Ù]\ÈXØÙ\Yˆˆˆ‚‚ˆYˆ×Ú[š]×ÊÙ[‹\˜[\ÊN‚ˆÙ[‹›ØÚÜËÙ[‹œ›ÛÙœÈH×K×BˆÙ[‹™š[š\ÚYHÙ[‹š[™›YÚH˜[ÙBˆÙ[‹\›Z[˜[H›Û™BˆÙ[‹\™Ù]HÙ[‹\™Ù]Ù\™XİÜHHÙ[‹\™Ù]Û›Û˜ÙHH›Û™BˆN‚ˆ™YY
\Ú[œİ[˜ÙJ\˜[\ËXİ
H[™Ù]
\˜[\ÊHOHÉØXİ[Û‰Ë	ÜX›XØ][Û‰Ë	Øİ\œ™[İ]IËˆ	ÜÛXŞTÛİ\˜ÙIË	ÜÛXŞTÛİ\˜ÙTÚLM‰ßH[™\˜[\ÖÉØXİ[Û‰×HOH	Ü™\\™IË	Ø\Ú[XYÙWÜ™\\™IÊBˆÙ[‹œX›XØ][ÛˆHÛÜK™Y\ÛÜJ\˜[\ÖÉÜX›XØ][Û‰×JBˆÙ[‹Ú]™\Ü×ÜÚHHØ[›ÛšXØ[ÜÚJÙ[‹œX›XØ][ÛŠBˆİ]K[[HÙ[‹˜]]Üš]J\˜[\ÊBˆÛİ\˜ÙHH\˜[\ÖÉÜÛXŞTÛİ\˜ÙI×Bˆ™YY
\Ú[œİ[˜ÙJÛİ\˜ÙKİŠH[™[ŠÛİ\˜ÙK™[˜ÛÙJ
JHH
ˆL[™ˆ\˜[\ÖÉÜÛXŞTÛİ\˜ÙTÚLM‰×HOHÚJÛİ\˜ÙK™[˜ÛÙJ
JHOHTÒSPQÑWÔ‘US•SÓ—ÔÓPÖWÔÒLM‹ˆ	Ø\Ú[XYÙWÜÛXŞIÊBˆÈH[[]]X›H™]šY]ÙY[Ù[IÜÈ×ÛXZ[—×È[H™]™\ˆ^Xİ]\Ë‚ˆÛXŞHH[\ÜX‹][›[Ù[WÙœ›ÛWÜÜXÊ[\ÜX‹][œÜX×Ùœ›ÛWÛØY\Š	Ø\Ú[XYÙWÜ[œÉËØY\S›Û™JJBˆ^XÊÛÛ\[JÛİ\˜ÙK	Ï™]šY]ÙY\™][[Û‹\[œÏ‰Ë	Ù^XÉÊKÛXŞK—×ÙXİ×ÊBˆ™YY
Ø[X›JÙ]]ŠÛXŞK	Ü[›™YÚ[XYÙIË›Û™JJK	Ø\Ú[XYÙWÜÛXŞIÊBˆÙ[‹œÛXŞHHÛXŞBˆ›Üˆ˜[YH[ˆ
	Ø]ØÙ[˜K\İYÚ[™Ë\™\\™IË	Ø]ØÙ[˜K\[[YKXÚ[™ÙIÊN‚ˆ™HÜË›Ü[Š	ËÜ[‹ÛØÚËÉÈ
È˜[YH
È	Ë›ØÚÉËÜË“×Ô‘Ó“HÜË“×Ó“Ñ“ÓÕÈÜË“×ĞÓÑVPÊBˆÙ[‹›ØÚÜË˜\[™
™
Bˆ[™›ÈHÜË™œİ]
™
Bˆ™YY
İ]”×ÒTÔ‘QÊ[™›ËœİÛ[ÙJH[™[™›ËœİİZYOH[™[™›ËœİÛ›[šÈOHK	Ø\Ú[XYÙWÛØÚÉÊBˆ˜Û™›ØÚÊ™˜Û“ĞÒ×ÑV˜Û“ĞÒ×ÓŠBˆÙ[‹œİ]KÙ[‹š[[Hİ]K[[ˆÙ[‹˜™Y›Ü™HHÙ[‹™œ™YJ
BˆÙ[‹œÙ[Xİİ\™Ù]

BˆYˆÙ[‹\™Ù]\È›Û™N‚ˆÙ[‹\›Z[˜[HÙ[‹œ™\İ[
	Û›İØ\XØX›IË	Û›×İ\›Z[˜[Ú[XYÙIÊBˆ™]\›‚ˆÙ[‹œ[—Ü›İXİY

BˆÙ[‹˜ÛÛZ[™\œ×Ø™Y›Ü™HHÙ[‹˜ÛÛZ[™\œÊ
BˆÙ[‹˜ÛÛZ[™\—Ú\Ú\ÈHÚÙ^Nˆ›İXİYÚY[]J›İÊH›ÜˆÙ^K›İÈ[ˆÙ[‹˜ÛÛZ[™\œ×Ø™Y›Ü™Kš][\Ê
_BˆÙ[‹š[XYÙ\×Ø™Y›Ü™HHÙ[‹š[XYÙ\Ê
BˆÙ[‹š[™Ü™\ÜÈHÓÓ‘’QËœ™XYØ]\Ê
BˆÙ[‹˜\ÜÙ\Ü›İXİY

Bˆ›İXİYÚYÈHÜ™Y™\™[˜ÙVÉÚ[XYÙRY	×H›Üˆ™Y™\™[˜ÙH[ˆ
İ]VÉØİ\œ™[	×Kİ]K™Ù]
	Ü›Û˜XÚÉÊJHYˆ™Y™\™[˜Ù_BˆYˆÙ[‹\™Ù]ÉÚ[XYÙRY	×H[ˆ›İXİYÚYÎ‚ˆÙ[‹\›Z[˜[HÙ[‹œ™\İ[
	Ü›İXİY	Ë	Øİ\œ™[ÛÜ—Ü›Û˜XÚÉÊBˆ™]\›‚ˆYˆÙ[‹\™Ù]ÉÜ[[YTÚI×HOH‘URS‘Q‚ˆÙ[‹\›Z[˜[HÙ[‹œ™\İ[
	Ü›İXİY	Ë	Ü™]Z[™YØ›Ûİİ˜\	ÊBˆ™]\›‚ˆYˆ[J›İË™Ù]
	Ò[XYÙIÊHOHÙ[‹\™Ù]ÉÚ[XYÙRY	×H›Üˆ›İÈ[ˆÙ[‹˜ÛÛZ[™\œ×Ø™Y›Ü™K˜[Y\Ê
JN‚ˆÙ[‹\›Z[˜[HÙ[‹œ™\İ[
	Ü›İXİY	Ë	ØÛÛZ[™\—Ü™Y™\™[˜ÙIÊBˆ™]\›‚ˆÙ[‹˜ÚXÚ×Ü™Y™\™[˜Ù\Ê
BˆÙ[‹œ™\]Z\™WÜ™]\™YÙš[\Ê
Bˆ[XYÙHHÙ[‹š[œÜXİİ\™Ù]

BˆYˆ[XYÙH\È›Û™N‚ˆ™YY
Ù[‹\™Ù]ÉÚ[XYÙRY	×H›İ[ˆÙ[‹š[XYÙ\×Ø™Y›Ü™K	Ø\Ú[XYÙWØXœÙ[˜ÙIÊBˆÙ[‹\›Z[˜[HÙ[‹œ™\İ[
	Ø[™XYWØXœÙ[	Ë	Ø[™XYWØXœÙ[	ÊBˆ™]\›‚ˆ™YY
\Ú[œİ[˜ÙJ[XYÙKXİ
H[™[XYÙK™Ù]
	ÒY	ÊHOHÙ[‹\™Ù]ÉÚ[XYÙRY	×H[™ˆÙ[‹\™Ù]ÉÚ[XYÙRY	×H[ˆÙ[‹š[XYÙ\×Ø™Y›Ü™K	Ø\Ú[XYÙWÚ[XYÙWÚY[]IÊBˆYˆÙ[‹œÛXŞKœ[›™YÚ[XYÙJ[XYÙJN‚ˆÙ[‹\›Z[˜[HÙ[‹œ™\İ[
	Ü›İXİY	Ë	Ü[›™YÚ[XYÙIÊBˆ™]\›‚ˆYˆ›İÙ[‹™[YÚX›WÚ[XYÙJ[XYÙJN‚ˆÙ[‹\›Z[˜[HÙ[‹œ™\İ[
	Ü›İXİY	Ë	Ú[™[YÚX›WÚ[XYÙIÊBˆ™]\›‚ˆÙ[‹˜[Y]WÚ[XYÙJ[XYÙJBˆÙ[‹š[XYÙWÚ\ÚHØ[›ÛšXØ[ÜÚJ[XYÙJBˆÙ[‹™™[˜ÙJ
Bˆ^Ù\˜\ÙQ^Ù\[Û‚ˆÙ[‹˜ÛÜÙJ
Bˆ˜Z\ÙB‚ˆYˆ]]Üš]JÙ[‹\˜[\ÊN‚ˆ™YY
\˜[\Ë™Ù]
	ÜX›XØ][Û‰ÊHOHÙ[‹œX›XØ][Ûˆ[™\˜[\Ë™Ù]
	Øİ\œ™[İ]IÊHOHÙ[‹œX›XØ][Û‹ˆ	Ø\Ú[XYÙWØ]]Üš]WØÚ[™ÙY	ÊBˆÈHš]˜]HX\ÙH\È™[˜ÙYHHÛÛ›Û\‹›İ[›™Y\™Nˆ]ÂˆÈİÛˆİXØÙ\ÜÙ[™[™]Ø[È]\İ›İ[˜[Y]H[ˆXØÙ\YÚ[[™[˜ÙK‚ˆ™]\›ˆÚXÚÙYÜX›XØ][Û—İšY]Ê\˜[\ÖÉØİ\œ™[İ]I×JB‚ˆYˆ[ŠÙ[‹š[[˜[YJN‚ˆ™Yİ[\Šš[[˜[YKMˆ
ˆL
Bˆ˜]ÈHš[[˜[YKœ™XYØ]\Ê
Bˆ™YY
[Š˜]ÊHHMˆ
ˆL	Ø\Ú[XYÙWÜ›ÛÙ—ÜÚ^™IÊBˆ˜[YHHœÛÛ‹›ØYÊ˜]ÊBˆ™YY
\Ú[œİ[˜ÙJ˜[YKXİ
K	Ø\Ú[XYÙWÜ›ÛÙ‰ÊBˆÙ[‹œ›ÛÙœË˜\[™

š[[˜[YKÚJ˜]ÊJJBˆ™]\›ˆ˜[YK˜]Â‚ˆYˆÙ[Xİİ\™Ù]
Ù[ŠN‚ˆİ]K[[HÙ[‹œİ]KÙ[‹š[[ˆYˆ[[\È›Û™N‚ˆ™]\›‚ˆYˆ[[ÉÜİ]\É×HOH	ØÛÛ[Z]Y	Î‚ˆ™]š[İ\ÈHÚXÚÙYØXØÙ\YÛØœÙ\˜][ÛŠ[[ÉÜ™]š[İ\É×JBˆ™YY
İ]VÉÜ™]š\Ú[Û‰×HOH™]š[İ\ÖÉÜ™]š\Ú[Û‰×H
Èˆ[™İ]K™Ù]
	Ü›Û˜XÚÉÊHOH™]š[İ\ÖÉØİ\œ™[	×Kˆ	Ø\Ú[XYÙWÜİXØÙ\ÜÛÜ‰ÊBˆ\™Ù]H™]š[İ\Ë™Ù]
	Ü›Û˜XÚÉÊBˆYˆ\™Ù]\È›Û™N‚ˆ™]\›‚ˆÈ\È^Xİ™YXÙ\ÜÛÜˆ\ÈHØ[YH\™Ù]\È™]\™WÜ™Y™\™[˜ÙK‚ˆ™XÙZ\H™\šYšYYÚ\İÜJ\™Ù]
Bˆ\™XİÜKÈH™Y™\™[˜ÙWÜ[Š\™Ù]™XÙZ\
BˆÙ[‹\™Ù]HÉÜ[[YTÚIÎˆ\™Ù]ÉÜ[[YTÚI×K	Ú[XYÙRY	Îˆ\™Ù]ÉÚ[XYÙRY	×_BˆÙ[‹\™Ù]Û›Û˜ÙKÙ[‹\™Ù]Ù\™XİÜHH™XÙZ\ÉÛ›Û˜ÙI×K\™XİÜBˆÙ[‹\™Ù]Ü[‹ÈHÙ[‹œ[Š\™XİÜHÈ	ÔS‹šœÛÛ‰ÊBˆÙ[‹œ[Š\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰ÊBˆÙ[™\˜][Û—Ü™Y™\™[˜ÙJ\™Ù]™XÙZ\ÉÛ›Û˜ÙI×JBˆÙ[‹œ[Š\™XİÜHÈ	ÙÙ[™\˜][Û‰ÈÈ	ÑÑS‘TUSÓ‹šœÛÛ‰ÊBˆ™\šYšYYÚ\İÜJİ]VÉØİ\œ™[	×K[[ÉÜ™]š[İ\É×JBˆÙ[‹›[ÙHH	Ü™]\™YÜ™YXÙ\ÜÛÜ‰Âˆ™]\›‚ˆYˆ[[™Ù]
	İ˜[œÚ][Û‰ÊHOH	ØÛÙK]\]IÈÜˆ[[™Ù]
	Ü™\ÛÛ][Û‰ËßJK™Ù]
	ÚÚ[™	ÊHOH	Ü›ÛYØ˜XÚÉÎ‚ˆ™]\›‚ˆ™]š[İ\ÈHÚXÚÙYØXØÙ\YÛØœÙ\˜][ÛŠ[[ÉÜ™]š[İ\É×JBˆ™YY
İ]HOHÊŠœ™]š[İ\Ë	Ü™]š\Ú[Û‰Îˆ™]š[İ\ÖÉÜ™]š\Ú[Û‰×H
È‹	Ü[™[™ÉÎˆ›Û™_Kˆ	Ø\Ú[XYÙWÜ›Û˜XÚ×Üİ]IÊBˆØ[™Y]HH[[™Ù]
	ØØ[™Y]IÊBˆ™YY
\Ú[œİ[˜ÙJØ[™Y]KXİ
H[™™K™[X]Ú
‰ÖØKYŒNW^ÍIËØ[™Y]K™Ù]
	Ü[[YTÚIË	ÉÊJH[™ˆ™K™[X]Ú
‰ÜÚLM–ØKYŒNW^ÍIËØ[™Y]K™Ù]
	Ú[XYÙRY	Ë	ÉÊJH[™ˆØ[YWÙÙ[™\˜][Û—Ù]JØ[™Y]K™]š[İ\ÖÉØİ\œ™[	×JK	Ø\Ú[XYÙWØØ[™Y]IÊBˆ\™XİÜHHTÑHÈØ[™Y]VÉÜ[[YTÚI×HÈ	ØÚ[˜K[™^	ÈÈ[[ÉÛ›Û˜ÙI×Bˆ›Üˆ\™[[ˆ
TÑK\™XİÜKœ\™[œ\™[\™XİÜKœ\™[\™XİÜK\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊN‚ˆš]˜]WÙ\™XİÜJ\™[
Bˆ[‹[—Ü˜]ÈHÙ[‹œ[Š\™XİÜHÈ	ÔS‹šœÛÛ‰ÊBˆ\İÜšXØ[Ú[XYÙWÜ˜]ÈH›Û™BˆYˆ[‹™Ù]
	Ü[[YTÚIÊH[ˆ
Ô‘QS—ĞÓÑLLLWÕT“RSSÔS–ÉÜ[[YTÚI×KTS—Ñ’U‘WĞÓÑLLWÕT“RSSÔS–ÉÜ[[YTÚI×KˆTS—Ñ’U‘WĞÓÑLL—ÕT“RSSÔS–ÉÜ[[YTÚI×KˆTS—Ñ’U‘WĞÓÑLL×ÕT“RSSÔS–ÉÜ[[YTÚI×KˆTS—Ñ’U‘WĞÓÑLMWÕT“RSSÔS–ÉÜ[[YTÚI×JN‚ˆË\İÜšXØ[Ú[XYÙWÜ˜]ÈHÙ[‹œ[Š\™XİÜHÈ	Ú[XYÙK\™XÙZ\šœÛÛ‰ÊBˆ˜[Y]Wİ\›Z[˜[Ü›Û˜XÚ×Ü[Š[‹\İÜšXØ[Ú[XYÙWÜ˜]Ë\›Z[˜[Ú[[Z[[
Bˆ™YY
ÛÙWİ\]J[ŠH[™[‹™Ù]
	Ü[[YTÚIÊHOHØ[™Y]VÉÜ[[YTÚI×H[™ˆ[‹™Ù]
	Ú[XYÙRY	ÊHOHØ[™Y]VÉÚ[XYÙRY	×H[™[‹™Ù]
	Û›Û˜ÙIÊHOH[[ÉÛ›Û˜ÙI×H[™ˆ[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]IÊHOH™]š[İ\È[™ˆ[‹™Ù]
	Ü™]š[İ\ĞXØÙ\YUYÉÊHOH[[ÉÜ™]š[İ\É×VÉÙ]YÉ×H[™ˆ[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ÊHOH[[ÉÜ™]š[İ\É×VÉÜÚLM‰×H[™ˆ[
[‹™Ù]
Ù^JHOHØ[™Y]VÚÙ^WH›ÜˆÙ^H[‚ˆ
	ÜšXÚ[™Ô[[YTÚIË	ÙÙ[™\˜][Û’Y	Ë	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ë	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰ÊJH[™ˆ[‹™Ù]
	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰ÊHOHØ[™Y]VÉÜ™XÙZ\ÚLM‰×K	Ø\Ú[XYÙWÙ˜Z[YÜ[‰ÊBˆÙ[‹œ™\]Z\™WØXœÙ[
\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰Ë	Ø\Ú[XYÙWÙ˜Z[YØXØÙ\Y	ÊBˆ›ÛÙˆH[[ÉÜ™\ÛÛ][Û‰×K™Ù]
	Ü›Û˜XÚÔ›ÛÙ‰ÊBˆN‚ˆ›Û˜XÚË›Û˜XÚ×Ü˜]ÈHÙ[‹œ[Š\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊBˆ^Ù\š[S›İ›İ[™\œ›Ü‚ˆ™YY
˜[ÙK	Ø\Ú[XYÙWÜ›Û˜XÚ×Ü›ÛÙ‰ÊBˆÈÙY\]™\H™XYÛİ]ÛÛYH›Û˜XÚÈš[™[™ÈÚ]İ]\ÜÚ[™È\İÜšXØ[ˆÈ\Ş[Y[]]Üš]H[È]Ü™[˜\H™XÛİ™\HTKˆPĞÑTQšœÛÛ‚ˆÈØ\È™\]Z\™YXœÙ[X›İ™NÈ›İ^Xİ™XÙZ\™\™\Ù[][ÛœÈ]\İˆÈX]ÚH[™XYK\™\ÛÛ™Yš]˜]H[[‚ˆ™YY
›Û˜XÚË™Ù]
	Ü™[X\ÙIÊHOH[–ÉÜ[[YTÚI×H[™›Û˜XÚË™Ù]
	Û›Û˜ÙIÊHOH[–ÉÛ›Û˜ÙI×Bˆ[™›Û˜XÚË™Ù]
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÊHOH[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×K	Ü™XÛİ™\WÜ™XÙZ\	ÊBˆ™YY
\Ú[œİ[˜ÙJ›ÛÙ‹Xİ
H[™˜\ÙM˜[˜ÛÙJ›Û˜XÚ×Ü˜]ÊK™XÛÙJ
HOH›ÛÙ‹™Ù]
	ÚÜİ›Û˜XÚĞ˜\ÙM	ÊBˆ[™ÚJ›Û˜XÚ×Ü˜]ÊHOH›ÛÙ‹™Ù]
	ÚÜİ›Û˜XÚÔÚLM‰ÊK	Ø\Ú[XYÙWÜ›Û˜XÚ×Ü›ÛÙ‰ÊBˆÛX[\ÈHÙ[‹œ[Š\™XİÜHÈ	ÑRSQĞÓÑWĞÓPS•TšœÛÛ‰ÊBˆ™YY
ÚJ›Û˜XÚ×Ü˜]ÊHOH›ÛÙ–ÉÚÜİ›Û˜XÚÔÚLM‰×H[™ˆ›Û˜XÚË™Ù]
	Ü™]Z[™Y[[YTÚIÊHOH™]š[İ\ÖÉØİ\œ™[	×VÉÜ[[YTÚI×H[™ˆ›Û˜XÚË™Ù]
	Ü™]Z[™Y[XYÙRY	ÊHOH™]š[İ\ÖÉØİ\œ™[	×VÉÚ[XYÙRY	×H[™ˆ[
›Û˜XÚË™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[ˆ
	Ü™]Z[™Y[›š[™ÉË	ØØ[™Y]T™[[İ™Y	Ë	Ú[™Ü™\ÜÔ™\İÜ™Y	ÊJKˆ	Ø\Ú[XYÙWÜ›Û˜XÚ×Ü›ÛÙ‰ÊBˆ™YY
ÛX[\™Ù]
	İ™\œÚ[Û‰ÊHOHH[™ÛX[\™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜KY˜Z[YXÛÙKX[ËXÛX[\]ŒIÈ[™ˆÛX[\™Ù]
	Ü[[YTÚIÊHOHØ[™Y]VÉÜ[[YTÚI×H[™ÛX[\™Ù]
	Û›Û˜ÙIÊHOH[[ÉÛ›Û˜ÙI×H[™ˆÛX[\™Ù]
	Ü[”ÚLM‰ÊHOHÚJ[—Ü˜]ÊH[™ÛX[\™Ù]
	Ü›Û˜XÚÔÚLM‰ÊHOHÚJ›Û˜XÚ×Ü˜]ÊH[™ˆÛX[\™Ù]
	ØÛÛ\]Y	ÊH\ÈYH[™ÛX[\™Ù]
	Ü›İXİY\Ş[Y[Ô™\Ù\™Y	ÊH\ÈYH[™ˆ\JÛX[\™Ù]
	Ú[XYÙ\Ñ[]Y	ÊJH\È[[™ÛX[\ÉÚ[XYÙ\Ñ[]Y	×HOH[™ˆ\JÛX[\™Ù]
	Ù\™XİÜšY\Ñ[]Y	ÊJH\È[[™ÛX[\ÉÙ\™XİÜšY\Ñ[]Y	×HOHˆ	Ø\Ú[XYÙWØ[×ØÛX[\	ÊBˆÙ[‹\™Ù]HÉÜ[[YTÚIÎˆØ[™Y]VÉÜ[[YTÚI×K	Ú[XYÙRY	ÎˆØ[™Y]VÉÚ[XYÙRY	×_BˆÙ[‹\™Ù]Û›Û˜ÙKÙ[‹\™Ù]Ù\™XİÜKÙ[‹\™Ù]Ü[ˆH[[ÉÛ›Û˜ÙI×K\™XİÜK[‚ˆÙ[‹›[ÙHH	ØÛÛ™š\›YYÜ›Û˜XÚÉÂ‚ˆYˆ[—Ü›İXİY
Ù[ŠN‚ˆÙ[‹œ›İXİYH×Bˆ›Üˆ™Y™\™[˜ÙH[ˆ
Ù[‹œİ]VÉØİ\œ™[	×KÙ[‹œİ]K™Ù]
	Ü›Û˜XÚÉÊJN‚ˆYˆ™Y™\™[˜ÙH\È›Û™N‚ˆÛÛ[YBˆ™XÙZ\H™\šYšYYÚ\İÜJ™Y™\™[˜ÙJBˆ\™XİÜKÈH™Y™\™[˜ÙWÜ[Š™Y™\™[˜ÙK™XÙZ\
BˆÙ[™\˜][Û—Ü™Y™\™[˜ÙJ™Y™\™[˜ÙK™XÙZ\ÉÛ›Û˜ÙI×JBˆ›Üˆ˜[YH[ˆ
	ÔS‹šœÛÛ‰Ë	ĞPĞÑTQšœÛÛ‰ÊN‚ˆÙ[‹œ[Š\™XİÜHÈ˜[YJBˆÙ[‹œ[Š\™XİÜHÈ	ÙÙ[™\˜][Û‰ÈÈ	ÑÑS‘TUSÓ‹šœÛÛ‰ÊBˆÙ[‹œ›İXİY˜\[™

™Y™\™[˜ÙK™XÙZ\ÉÛ›Û˜ÙI×JJB‚ˆİ]XÛY]ÙˆYˆ™\]Z\™WØXœÙ[
š[[˜[YKÛÙJN‚ˆN‚ˆš[[˜[YK›İ]

Bˆ^Ù\š[S›İ›İ[™\œ›Ü‚ˆ™]\›‚ˆ™YY
˜[ÙKÛÙJB‚ˆYˆ™\]Z\™WÜ™]\™YÙš[\ÊÙ[ŠN‚ˆÈHİÜYÜˆ›Ü™ZYÛˆÛÛZ[™\ˆ\È[ˆXœÛÛ]H[XYÙH™Y™\™[˜ÙNÈ›ÂˆÈÛÛZ[™\‹Ùš[H\È™[[İ™YH\È\ÙK]™[ˆÚ[ˆ[ˆÛ[È™[XZ[œË‚ˆ™YY
›İ[J›İË™Ù]
	ĞÛÛ™šYÉËßJK™Ù]
	ÓX™[ÉËßJK™Ù]
	Ø]ØÙ[˜K˜Ú[˜K››Û˜ÙIÊHOHÙ[‹\™Ù]Û›Û˜ÙBˆ›Üˆ›İÈ[ˆÙ[‹˜ÛÛZ[™\œÊ
K˜[Y\Ê
JK	Ø\Ú[XYÙWÜ™]\™[Y[Ú[˜ÛÛ\]IÊBˆ›Üˆ\ØÜš\Üˆ[ˆÙ[‹\™Ù]Ü[–ÉÙš[\É×N‚ˆYˆ\ØÜš\Ü–ÉÛ˜[YI×H[ˆÔÕĞ•S×Ñ’STÎ‚ˆš[[˜[YHH
Ù[‹\™Ù]Ù\™XİÜHYˆ\ØÜš\Ü–ÉÛ˜[YI×HOH	Ú[XYÙK\‰Âˆ[ÙHÙ[‹\™Ù]Ù\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊHÈ\ØÜš\Ü–ÉÛ˜[YI×BˆÙ[‹œ™\]Z\™WØXœÙ[
š[[˜[YK	Ø\Ú[XYÙWÜ™]\™[Y[Ú[˜ÛÛ\]IÊBˆYˆÙ[‹›[ÙHOH	ØÛÛ™š\›YYÜ›Û˜XÚÉÎ‚ˆÙ[‹œ™\]Z\™WØXœÙ[
Ù[‹\™Ù]Ù\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰Ë	Ø\Ú[XYÙWÙ˜Z[YØXØÙ\Y	ÊB‚ˆYˆÚXÚ×Ü™Y™\™[˜Ù\ÊÙ[ŠN‚ˆ›Üˆ˜Z[[XYÙH[ˆ\Ú[XYÙWÜ™Y™\™[˜Ù\ÊÙ[‹œX›XØ][ÛŠN‚ˆYˆ[XYÙHOHÙ[‹\™Ù]ÉÚ[XYÙRY	×N‚ˆÛÛ[YBˆYˆÙ[‹›[ÙHOH	Ü™]\™YÜ™YXÙ\ÜÛÜ‰Î‚ˆ[İÙYH˜Z[ÎWHOH
	Ú[[	Ë	İ˜[YIË	Ü™]š[İ\ÉË	İ˜[YIË	Ü›Û˜XÚÉÊHÜˆ˜Z[[ˆ
ˆ
	ØXØÙ\Y	Ë	İ˜[YIË	Ü›Û˜XÚÉË	Ü›ÛÙ‰Ë	ÚÜİ™XÙZ\	Ë	Ü™]Z[™Y[XYÙRY	ÊKˆ
	Ú[[	Ë	İ˜[YIË	Ü™]š[İ\ÉË	İ˜[YIË	Øİ\œ™[	Ë	Ü›ÛÙ‰Ë	ÚÜİ™XÙZ\	Ë	Ü™]Z[™Y[XYÙRY	ÊJBˆYˆ›İ[İÙY‚ˆ[İÙYHÙ[‹œ™]\™YØ[™YÚÛ›İÛYÙWÜ™Y™\™[˜ÙJ˜Z[
Bˆ[ÙN‚ˆ[İÙYH˜Z[OH
	Ú[[	Ë	İ˜[YIË	ØØ[™Y]IË	Ú[XYÙRY	ÊHÜˆ˜Z[OH
ˆ	Ú[[	Ë	İ˜[YIË	Ü™\ÛÛ][Û‰Ë	Ü›Û˜XÚÔ›ÛÙ‰Ë	ÚÜİ›Û˜XÚÉË	Ú[XYÙRY	ÊBˆ™YY
[İÙY	Ø\Ú[XYÙWÛİ\—Ü™Y™\™[˜ÙIÊB‚ˆYˆ™]\™YØ[™YÚÛ›İÛYÙWÜ™Y™\™[˜ÙJÙ[‹˜Z[
N‚ˆÈH^XİXØÙ\YH[™Ù[Ü™ÚXHÍĞÍKĞÍˆ™[X\Ù\ÈÛÜYY™\šYšYYˆÈ[™Y]\È[ÈZ\ˆ[XYÙ\ËˆÓÑLLŒ[ÛÈXØÙ\YH^XİÍÂˆÈ[XYÙH[›™Y™[İÎÈ[šÛ›İÛˆÍÈ[XYÙ\È™[XZ[ˆİ]ÚYH\ÈØÛÜK‚ˆÈZ\ˆ\ÚX›İ[™™XÙZ\™XÛÜ™ÈÚ\™H]\ÈØ[YBˆÈœ›ÛNÈ]\È›İH]™HØÚÙ\ˆ\[™[˜ŞHÛˆH™]\™YÛİ\˜ÙH[XYÙK‚ˆÈÛ›HHÛÈ[™XYKX]][XØ]Y[˜Ù\İ˜[™XÙZ\È\™H[YÚX›K‚ˆ›ÛİÈH

	ØXØÙ\Y	Ë	İ˜[YIË	Ü›Û˜XÚÉÊKˆ
	Ú[[	Ë	İ˜[YIË	Ü™]š[İ\ÉË	İ˜[YIË	Øİ\œ™[	ÊJBˆ˜[Z[Y\ÈHÂˆ	ÙÜ™Y[[™YÛ›İÛYÙIÎˆ
Ô‘QS—ÓĞĞSÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×KˆÔ‘QS—ÓĞĞSÔ‘URS‘QÔ‘QS—ÓĞĞSĞÓÑWÔĞÓÔKÚXÚÙYÙÜ™Y[—Ø[™YÚÛ›İÛYÙJKˆ	ÙÙ[Ü™ÚXP[™YÛ›İÛYÙIÎˆ
ÑSÔ‘ÒPWÓĞĞSÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×KˆÑSÔ‘ÒPWÓĞĞSÔ‘URS‘QÑSÔ‘ÒPWÓĞĞSĞÓÑWÔĞÓÔKÚXÚÙYÙÙ[Ü™ÚXWØ[™YÚÛ›İÛYÙJ_BˆšY[H˜Z[ËL—HYˆ[Š˜Z[
HHˆ[ÙH›Û™BˆYˆšY[›İ[ˆ˜[Z[Y\Î‚ˆ™]\›ˆ˜[ÙBˆİY™š^H
	Ü›ÛÙ‰Ë	ÚÜİ™XÙZ\	ËšY[	Ú[XYÙRY	ÊBˆ›ÛİH™^

˜[YH›Üˆ˜[YH[ˆ›ÛİÈYˆ˜Z[OH˜[YH
ÈİY™š^
K›Û™JBˆYˆÙ[‹›[ÙHOH	Ü™]\™YÜ™YXÙ\ÜÛÜ‰ÈÜˆ›Ûİ\È›Û™N‚ˆ™]\›ˆ˜[ÙBˆ™Y™\™[˜ÙHHÙ[‹œX›XØ][Û‚ˆ›ÜˆÙ^H[ˆ›Ûİ‚ˆYˆ›İ\Ú[œİ[˜ÙJ™Y™\™[˜ÙKXİ
N‚ˆ™]\›ˆ˜[ÙBˆ™Y™\™[˜ÙHH™Y™\™[˜ÙK™Ù]
Ù^JBˆN‚ˆ™XÙZ\ÈHXØÙ\YÜ™Y™\™[˜ÙWÜ™XÙZ\
™Y™\™[˜ÙJBˆ[[YK™]Z[™YØÛÜKÚXÚÈH˜[Z[Y\ÖÙšY[BˆYˆ
šY[OH	ÙÙ[Ü™ÚXP[™YÛ›İÛYÙIÈ[™Ù[Ü™ÚXWÜ™\Ù[][Û—Øš[™[™×Ü™XYJ
H[™ˆ™XÙZ\™Ù]
	Ü™[X\ÙIÊHOHÑSÔ‘ÒPWÔ‘TÑS•USÓ—ÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×JN‚ˆ[[YK™]Z[™YHÑSÔ‘ÒPWÔ‘TÑS•USÓ—ÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×KÑSÔ‘ÒPWÔ‘TÑS•USÓ—Ô‘URS‘Qˆ[Yˆ
šY[OH	ÙÙ[Ü™ÚXP[™YÛ›İÛYÙIÈ[™Ù[Ü™ÚXWİZWØš[™[™×Ü™XYJ
H[™ˆ™XÙZ\™Ù]
	Ü™[X\ÙIÊHOHÑSÔ‘ÒPWÕRWÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×H[™ˆ™XÙZ\™Ù]
	Ü™]Z[™Y[XYÙRY	ÊHOHÑSÔ‘ÒPWÕRWÔ‘URS‘QÒSPQÑJN‚ˆ[[YK™]Z[™YHÑSÔ‘ÒPWÕRWÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×KÑSÔ‘ÒPWÕRWÔ‘URS‘Qˆ[Yˆ
šY[OH	ÙÙ[Ü™ÚXP[™YÛ›İÛYÙIÈ[™Ù[Ü™ÚXWÙš[\—Øš[™[™×Ü™XYJ
H[™ˆ™XÙZ\™Ù]
	Ü™[X\ÙIÊHOHÑSÔ‘ÒPWÑ’ST—ÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×H[™ˆ™XÙZ\™Ù]
	Ú[XYÙRY	ÊHOH	ÜÚLM˜ÙŒMÌ˜XMYNLŒØL˜MYNÌŒÙXL˜Ù™ŒYMÙMÍÎXXÍŒŒXXMÌL™L˜Œ	È[™ˆ™XÙZ\™Ù]
	Ü™]Z[™Y[XYÙRY	ÊHOHÑSÔ‘ÒPWÑ’ST—Ô‘URS‘QÒSPQÑJN‚ˆ[[YK™]Z[™YHÑSÔ‘ÒPWÑ’ST—ÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×KÑSÔ‘ÒPWÑ’ST—Ô‘URS‘Qˆ[Yˆ
šY[OH	ÙÙ[Ü™ÚXP[™YÛ›İÛYÙIÈ[™˜\[—ÜÚ\™YÛ[šÜ×Øš[™[™×Ü™XYJ
H[™ˆ™XÙZ\™Ù]
	Ü™[X\ÙIÊHOHTS—ÔÒT‘QÓS’Ô×ÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×H[™ˆ™XÙZ\™Ù]
	Ú[XYÙRY	ÊHOH	ÜÚLM™™NMŒYX˜ÌL˜ÙÌLÍŒLÎ˜Ì˜XØ™XÌÎŒLŒŒÎYNXÌXÙMXÍŒ	È[™ˆ™XÙZ\™Ù]
	Ü™]Z[™Y[XYÙRY	ÊHOHTS—ÔÒT‘QÓS’Ô×Ô‘URS‘QÒSPQÑJN‚ˆ[[YK™]Z[™YHTS—ÔÒT‘QÓS’Ô×ÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×KTS—ÔÒT‘QÓS’Ô×Ô‘URS‘Qˆ[Yˆ
šY[OH	ÙÙ[Ü™ÚXP[™YÛ›İÛYÙIÈ[™˜\[—Ùš]™WÜYÙWÙš[Øš[™[™×Ü™XYJ
H[™˜\[—Ùš]™WØÛİ[Øš[™[™×Ü™XYJ
H[™ˆ™XÙZ\™Ù]
	Ü™[X\ÙIÊHOHTS—Ñ’U‘WĞÓÕS•ÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×HOHTS—Ñ’U‘WÔQÑWÑ’SÔ‘URS‘Q[™ˆ™XÙZ\™Ù]
	Ú[XYÙRY	ÊHOHTS—Ñ’U‘WÔQÑWÑ’SÔ‘URS‘QÒSPQÑH[™ˆ™XÙZ\™Ù]
	Ü™]Z[™Y[XYÙRY	ÊHOHTS—Ñ’U‘WĞÓÕS•Ô‘URS‘QÒSPQÑJN‚ˆ[[YK™]Z[™YHTS—Ñ’U‘WĞÓÕS•ÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×KTS—Ñ’U‘WĞÓÕS•Ô‘URS‘Qˆ[Yˆ
šY[OH	ÙÙ[Ü™ÚXP[™YÛ›İÛYÙIÈ[™˜\[—Ùš]™WØÛİ[Øš[™[™×Ü™XYJ
H[™˜\[—Ùš]™WØš[™[™×Ü™XYJ
H[™ˆ™XÙZ\™Ù]
	Ü™[X\ÙIÊHOHTS—Ñ’U‘WÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×HOHTS—Ñ’U‘WĞÓÕS•Ô‘URS‘Q[™ˆ™XÙZ\™Ù]
	Ú[XYÙRY	ÊHOHTS—Ñ’U‘WĞÓÕS•Ô‘URS‘QÒSPQÑH[™ˆ™XÙZ\™Ù]
	Ü™]Z[™Y[XYÙRY	ÊHOHTS—Ñ’U‘WÔ‘URS‘QÒSPQÑJN‚ˆ[[YK™]Z[™YHTS—Ñ’U‘WÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×KTS—Ñ’U‘WÔ‘URS‘Qˆ[Yˆ
šY[OH	ÙÙ[Ü™ÚXP[™YÛ›İÛYÙIÈ[™˜\[—Ùš]™WØš[™[™×Ü™XYJ
H[™Ù[Ü™ÚXWÜ™XÛÛ[Y[™][Ûœ×Øš[™[™×Ü™XYJ
H[™ˆ™XÙZ\™Ù]
	Ü™[X\ÙIÊHOHÑSÔ‘ÒPWÔ‘PÓÓSQS‘USÓ”×ÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×HOHTS—Ñ’U‘WÔ‘URS‘Q[™ˆ™XÙZ\™Ù]
	Ú[XYÙRY	ÊHOHTS—Ñ’U‘WÔ‘URS‘QÒSPQÑH[™ˆ™XÙZ\™Ù]
	Ü™]Z[™Y[XYÙRY	ÊHOHÑSÔ‘ÒPWÔ‘PÓÓSQS‘USÓ”×Ô‘URS‘QÒSPQÑJN‚ˆ[[YK™]Z[™YHÑSÔ‘ÒPWÔ‘PÓÓSQS‘USÓ”×ÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×KÑSÔ‘ÒPWÔ‘PÓÓSQS‘USÓ”×Ô‘URS‘Qˆ[Yˆ
šY[OH	ÙÙ[Ü™ÚXP[™YÛ›İÛYÙIÈ[™Ù[Ü™ÚXWÙØ[\WØš[™[™×Ü™XYJ
H[™Ù[Ü™ÚXWÜ™XÛÛ[Y[™][Ûœ×Øš[™[™×Ü™XYJ
H[™ˆ™XÙZ\™Ù]
	Ü™[X\ÙIÊHOHÑSÔ‘ÒPWÔ‘PÓÓSQS‘USÓ”×ÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×HOHÑSÔ‘ÒPWÑĞST–WÔ‘URS‘Q[™ˆ™XÙZ\™Ù]
	Ú[XYÙRY	ÊHOHÑSÔ‘ÒPWÑĞST–WÔ‘URS‘QÒSPQÑH[™ˆ™XÙZ\™Ù]
	Ü™]Z[™Y[XYÙRY	ÊHOHÑSÔ‘ÒPWÔ‘PÓÓSQS‘USÓ”×Ô‘URS‘QÒSPQÑJN‚ˆ[[YK™]Z[™YHÑSÔ‘ÒPWÔ‘PÓÓSQS‘USÓ”×ÑVPÕÔÓÕTÑWÔ“ÓÑ–ÉÜ[[YTÚI×KÑSÔ‘ÒPWÔ‘PÓÓSQS‘USÓ”×Ô‘URS‘Qˆ›ÛÙˆHÚXÚÊ™XÙZ\™Ù]
šY[
JBˆ^Ù\™[X\ÙQ\œ›Ü‚ˆ™]\›ˆ˜[ÙBˆ™]\›ˆ
™XÙZ\™Ù]
	Ü™[X\ÙIÊHOH[[YH[™ˆ™XÙZ\™Ù]
	İ˜[œÚ][Û‰ÊHOH	ØÛÙK]\]IÈ[™™XÙZ\™Ù]
	ØÛÙTØÛÜIÊHOHØÛÜH[™ˆ™XÙZ\™Ù]
	Ü™]Z[™Y[[YTÚIÊHOH™]Z[™YOHÙ[‹\™Ù]™Ù]
	Ü[[YTÚIÊH[™ˆ™XÙZ\™Ù]
	Ü™]Z[™Y[XYÙRY	ÊHOH›ÛÙ–ÉÚ[XYÙRY	×HOHÙ[‹\™Ù]ÉÚ[XYÙRY	×H[™ˆ™Y™\™[˜ÙK™Ù]
	Ú[XYÙRY	ÊHOHÙ[‹\™Ù]ÉÚ[XYÙRY	×JB‚ˆİ]XÛY]ÙˆYˆœ™YJ
N‚ˆ\ØYÙHHÜËœİ]™œÊTÑJBˆ™]\›ˆ\ØYÙK™—Ø˜]˜Z[
ˆ\ØYÙK™—ÙœœÚ^™B‚ˆİ]XÛY]ÙˆYˆÛÛZ[™\œÊ
N‚ˆ›İÜÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÚœÛÛØ[LIÊBˆ™YY
\Ú[œİ[˜ÙJ›İÜË\İ
K	Ø\Ú[XYÙWØÛÛZ[™\œÉÊBˆ™\İ[HßBˆ›Üˆ][H[ˆ›İÜÎ‚ˆ™YY
\Ú[œİ[˜ÙJ][KXİ
H[™\Ú[œİ[˜ÙJ][K™Ù]
	ÒY	ÊKİŠH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÍIË][VÉÒY	×JH[™][VÉÒY	×H›İ[ˆ™\İ[	Ø\Ú[XYÙWØÛÛZ[™\—ÚY[]IÊBˆ›İÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È][VÉÒY	×H
È	ËÚœÛÛ‰ÊBˆ™YY
›İË™Ù]
	ÒY	ÊHOH][VÉÒY	×H[™\Ú[œİ[˜ÙJ›İË™Ù]
	Ò[XYÙIÊKİŠH[™ˆ™K™[X]Ú
‰ÜÚLM–ØKYŒNW^ÍIË›İÖÉÒ[XYÙI×JK	Ø\Ú[XYÙWØÛÛZ[™\—ÚY[]IÊBˆ™\İ[Ú][VÉÒY	×WHH›İÂˆ™]\›ˆ™\İ[‚ˆİ]XÛY]ÙˆYˆ[XYÙ\Ê
N‚ˆ›İÜÈHØÚÙ\Š	ÑÑU	Ë	ËÚ[XYÙ\ËÚœÛÛØ[LIÊBˆ™YY
\Ú[œİ[˜ÙJ›İÜË\İ
K	Ø\Ú[XYÙWÚ[XYÙ\ÉÊBˆYÈHÜ›İË™Ù]
	ÒY	ÊH›Üˆ›İÈ[ˆ›İÜÈYˆ\Ú[œİ[˜ÙJ›İËXİ
WBˆ™YY
[ŠYÊHOH[Š›İÜÊH[™[
\Ú[œİ[˜ÙJ˜[YKİŠH[™™K™[X]Ú
‰ÜÚLM–ØKYŒNW^ÍIË˜[YJBˆ›Üˆ˜[YH[ˆYÊH[™[ŠÙ]
YÊJHOH[ŠYÊK	Ø\Ú[XYÙWÚ[XYÙWÚY[]IÊBˆ™]\›ˆÙ]
YÊB‚ˆYˆ[œÜXİİ\™Ù]
Ù[ŠN‚ˆN‚ˆ™]\›ˆØÚÙ\Š	ÑÑU	Ë	ËÚ[XYÙ\ËÉÈ
ÈÙ[‹\™Ù]ÉÚ[XYÙRY	×H
È	ËÚœÛÛ‰ÊBˆ^Ù\™[X\ÙQ\œ›Üˆ\È\œ›Ü‚ˆYˆİŠ\œ›ÜŠHOH	ØÚ[˜WÚÜİÙØÚÙ\—ÚÍ	Î‚ˆ™]\›ˆ›Û™Bˆ˜Z\ÙB‚ˆYˆ[YÚX›WÚ[XYÙJÙ[‹[XYÙJN‚ˆÛÛ™šYÈH[XYÙK™Ù]
	ĞÛÛ™šYÉÊBˆX™[ÈHÛÛ™šYË™Ù]
	ÓX™[ÉÊHYˆ\Ú[œİ[˜ÙJÛÛ™šYËXİ
H[ÙH›Û™BˆYˆ›İ\Ú[œİ[˜ÙJX™[ËXİ
N‚ˆ™]\›ˆ˜[ÙBˆYÜËYÙ\İÈH[XYÙK™Ù]
	Ô™\ÕYÜÉÊHÜˆ×K[XYÙK™Ù]
	Ô™\ÑYÙ\İÉÊHÜˆ×Bˆ™]\›ˆ
[XYÙK™Ù]
	ÓÜÉÊHOH	Û[^	È[™[XYÙK™Ù]
	Ğ\˜Ú]Xİ\™IÊHOH	Ø[Y	È[™ˆX™[Ë™Ù]
	ÛÜ™Ë›Ü[˜ÛÛZ[™\œËš[XYÙKœ™]š\Ú[Û‰ÊHOHÙ[‹\™Ù]ÉÜ[[YTÚI×H[™ˆX™[Ë™Ù]
	ÛÜ™Ë›Ü[˜ÛÛZ[™\œËš[XYÙKœÛİ\˜ÙIÊHOH	ÚÎ‹ËÙÚ]X‹˜ÛÛKÚ™Y\Zš[KĞ]ĞÙ[˜IÈ[™ˆX™[Ë™Ù]
	Ø]ØÙ[˜K˜\XØ][Û‰ÊHOH	İÙX‰È[™ˆ\Ú[œİ[˜ÙJYÜË\İ
H[™[ŠYÜÊHOHH[™\Ú[œİ[˜ÙJYÜÖÌKİŠH[™ˆ™K™[X]Ú
‰Ø]ØÙ[˜KXÚ[˜K\[[YN‰È
ÈÙ[‹\™Ù]ÉÜ[[YTÚI×H
È‰ËVØKYŒNW^ÌLŸIËYÜÖÌJH\È›İ›Û™H[™ˆYÙ\İÈOHÉØ]ØÙ[˜KXÚ[˜K\[[YP	È
ÈÙ[‹\™Ù]ÉÚ[XYÙRY	×WJB‚ˆYˆ˜[Y]WÚ[XYÙJÙ[‹[XYÙJN‚ˆ™YY
[XYÙK™Ù]
	ÒY	ÊHOHÙ[‹\™Ù]ÉÚ[XYÙRY	×H[™Ù[‹™[YÚX›WÚ[XYÙJ[XYÙJK	Ø\Ú[XYÙWÛİÛ™\‰ÊBˆ™YY
›İÙ[‹œÛXŞKœ[›™YÚ[XYÙJ[XYÙJK	Ø\Ú[XYÙWÜ[›™Y	ÊB‚ˆYˆ\ÜÙ\Ü›İXİY
Ù[ŠN‚ˆ™YY
ÓÓ‘’QËœ™XYØ]\Ê
HOHÙ[‹š[™Ü™\ÜË	Ø\Ú[XYÙWÚ[™Ü™\Ü×ØÚ[™ÙY	ÊBˆ›Üˆ™Y™\™[˜ÙK›Û˜ÙH[ˆÙ[‹œ›İXİY‚ˆ›İÜÈHÜ›İÈ›Üˆ›İÈ[ˆÙ[‹˜ÛÛZ[™\œÊ
K˜[Y\Ê
BˆYˆ›İË™Ù]
	ĞÛÛ™šYÉËßJK™Ù]
	ÓX™[ÉËßJK™Ù]
	Ø]ØÙ[˜K˜Ú[˜K››Û˜ÙIÊHOH›Û˜ÙWBˆ™YY
[Š›İÜÊHOHK	Ø\Ú[XYÙWÜ›İXİYØÛÛZ[™\‰ÊBˆÚXÚ×Û[İ[YÜ™Y™\™[˜ÙJ›İÜÖÌK™Y™\™[˜ÙK›Û˜ÙJBˆ™\šYWÛ]™WÜ™Y™\™[˜ÙJÙ[‹œİ]VÉØİ\œ™[	×KÙ[‹œ›İXİYÌVÌWJBˆ›Üˆš[[˜[YKYÙ\İ[ˆÙ[‹œ›ÛÙœÎ‚ˆ™Yİ[\Šš[[˜[YKMˆ
ˆL
Bˆ™YY
š[WÜÚJš[[˜[YJHOHYÙ\İ	Ø\Ú[XYÙWÜ›ÛÙ—ØÚ[™ÙY	ÊB‚ˆYˆ™[˜ÙJÙ[‹
‹™[[İ™YQ˜[ÙJN‚ˆÙ[‹˜\ÜÙ\Ü›İXİY

Bˆ›İÜÈHÙ[‹˜ÛÛZ[™\œÊ
Bˆ™YY
ÚÙ^Nˆ›İXİYÚY[]J›İÊH›ÜˆÙ^K›İÈ[ˆ›İÜËš][\Ê
_HOHÙ[‹˜ÛÛZ[™\—Ú\Ú\Ëˆ	Ø\Ú[XYÙWØÛÛZ[™\—ØÚ[™ÙY	ÊBˆ^XİYHÙ[‹š[XYÙ\×Ø™Y›Ü™HH
ÜÙ[‹\™Ù]ÉÚ[XYÙRY	×_HYˆ™[[İ™Y[ÙHÙ]

JBˆ™YY
Ù[‹š[XYÙ\Ê
HOH^XİY	Ø\Ú[XYÙWÚ[XYÙWÜÙ]ØÚ[™ÙY	ÊBˆÙ[‹˜ÚXÚ×Ü™Y™\™[˜Ù\Ê
BˆÙ[‹œ™\]Z\™WÜ™]\™YÙš[\Ê
Bˆ[XYÙHHÙ[‹š[œÜXİİ\™Ù]

BˆYˆ™[[İ™Y‚ˆ™YY
[XYÙH\È›Û™K	Ø\Ú[XYÙWÙ[]WÛ›İØÛÛ™š\›YY	ÊBˆ[ÙN‚ˆ™YY
[XYÙH\È›İ›Û™H[™Ø[›ÛšXØ[ÜÚJ[XYÙJHOHÙ[‹š[XYÙWÚ\Ú	Ø\Ú[XYÙWØÚ[™ÙY	ÊBˆÙ[‹˜[Y]WÚ[XYÙJ[XYÙJBˆ™]\›ˆ›İÜÂ‚ˆYˆ™\İ[
Ù[‹İ]\Ë™X\ÛÛŠN‚ˆY\ˆHÙ[‹™œ™YJ
BˆÙ[‹™š[š\ÚYHYBˆ™]\›ˆÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	ØÚ[˜K]\›Z[˜[X\Z[XYÙKXÛX[\]ŒIË	ØÛÛ\]Y	ÎˆYKˆ	Üİ]\ÉÎˆİ]\Ë	İ[˜Ù\Z[‰Îˆ˜[ÙK	Ú[XYÙ\Ô™[[İ™Y	ÎˆHYˆİ]\ÈOH	Ü™[[İ™Y	È[ÙHˆ	Ü[[YTÚIÎˆÙ[‹\™Ù]ÉÜ[[YTÚI×HYˆÙ[‹\™Ù][ÙH›Û™Kˆ	Ú[XYÙRY	ÎˆÙ[‹\™Ù]ÉÚ[XYÙRY	×HYˆÙ[‹\™Ù][ÙH›Û™Kˆ	İÚ]™\ÜÔÚLM‰ÎˆÙ[‹Ú]™\Ü×ÜÚK	Ù\ÚÑœ™YP]\Ğ™Y›Ü™IÎˆÙ[‹˜™Y›Ü™K	Ù\ÚÑœ™YP]\ĞY\‰ÎˆY\‹ˆ	ÛYX\İ\™Yœ™YP]\ĞÚ[™ÙIÎˆY\ˆHÙ[‹˜™Y›Ü™K	Ü™X\ÛÛ‰Îˆ™X\ÛÛŸB‚ˆYˆ™\\™Y
Ù[ŠN‚ˆYˆÙ[‹\›Z[˜[\È›İ›Û™N‚ˆ™]\›ˆÙ[‹\›Z[˜[ˆ™]\›ˆÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	ØÚ[˜K]\›Z[˜[X\Z[XYÙK\™\\™Y]ŒIËˆ
ŠœÙ[‹\™Ù]	İÚ]™\ÜÔÚLM‰ÎˆÙ[‹Ú]™\Ü×ÜÚ_B‚ˆYˆ™[[İ™JÙ[‹\˜[\ÊN‚ˆ™YY
›İÙ[‹™š[š\ÚY[™\Ú[œİ[˜ÙJ\˜[\ËXİ
H[™Ù]
\˜[\ÊHOHÉØXİ[Û‰Ë	ÜX›XØ][Û‰Ë	Øİ\œ™[İ]IßBˆ[™\˜[\ÖÉØXİ[Û‰×HOH	Ü™[[İ™IË	Ø\Ú[XYÙWÜÙ\]Y[˜ÙIÊBˆÙ[‹˜]]Üš]J\˜[\ÊBˆÙ[‹™™[˜ÙJ
BˆÙ[‹˜™Y›Ü™HHÙ[‹™œ™YJ
BˆÙ[‹š[™›YÚHYBˆ™\İ[HØÚÙ\Š	ÑSUIË	ËÚ[XYÙ\ËÉÈ
ÈÙ[‹\™Ù]ÉÚ[XYÙRY	×H
È	ÏÙ›Ü˜ÙOY˜[ÙI››Ü[™O]YIÊBˆ™YY
\Ú[œİ[˜ÙJ™\İ[\İ
K	Ø\Ú[XYÙWÙ[]WÜ™\IÊBˆÙ[‹™™[˜ÙJ™[[İ™YUYJBˆÙ[‹š[™›YÚH˜[ÙBˆ™]\›ˆÙ[‹œ™\İ[
	Ü™[[İ™Y	Ë	Ù^Xİİ\›Z[˜[Ú[XYÙIÊB‚ˆYˆ[™[™ÊÙ[ŠN‚ˆ™]\›ˆÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	ØÚ[˜K]\›Z[˜[X\Z[XYÙKXÛX[\]ŒIË	ØÛÛ\]Y	Îˆ˜[ÙKˆ	Üİ]\ÉÎˆ	Ü[™[™ÉË	İ[˜Ù\Z[‰ÎˆÙ[‹š[™›YÚˆ	Ù\œ›ÜÛÙIÎˆ	Ù[]WÛ›İØÛÛ™š\›YY	ÈYˆÙ[‹š[™›YÚ[ÙH	Ü›ÛÙ—Ú[˜[Y	ßB‚ˆYˆÛÜÙJÙ[ŠN‚ˆ›Üˆ™[ˆ™]™\œÙY
Ù[‹›ØÚÜÊN‚ˆÜË˜ÛÜÙJ™
BˆÙ[‹›ØÚÜÈH×B‚‚™Yˆ™]\ÙWÛØÚÊ
N‚ˆØÚÈHÜË›Ü[Š	ËÜ[‹ÛØÚËØ]ØÙ[˜K\[[YKXÚ[™ÙK›ØÚÉËÜË“×Ô‘Ó“HÜË“×Ó“Ñ“ÓÕÈÜË“×ĞÓÑVPÊBˆN‚ˆ[™›ÈHÜË™œİ]
ØÚÊBˆ™YY
İ]”×ÒTÔ‘QÊ[™›ËœİÛ[ÙJH[™[™›ËœİİZYOH[™[™›ËœİÛ›[šÈOHK	Ü[[YWÛØÚÉÊBˆ˜Û™›ØÚÊØÚË˜Û“ĞÒ×ÑV˜Û“ĞÒ×ÓŠBˆ™]\›ˆØÚÂˆ^Ù\˜\ÙQ^Ù\[Û‚ˆÜË˜ÛÜÙJØÚÊBˆ˜Z\ÙB‚‚™Yˆ[™WÙ˜Z[Yİ\ØYÊ\˜[\ÊN‚ˆˆˆ”™[[İ™HZYÚÛ˜Z[Y]\ØYš[\È™Y›Ü™Hš\œİÚ[˜HXØÙ\[˜ÙK‚‚ˆH™]Ù\‹[H\ÚY˜Z[Y\ØY™[XZ[œÈH›İXİYØØ[Ú]™\ÜË‚ˆHØ[YHÙ[™\˜][Ûˆİ^\È[ˆ‘QÎÈ›È›ÛÙ‹[XYÙK\™XİÜKX›XØ][Û‚ˆİ]K[™Ü™\ÜÈÜˆÛÛZ[™\ˆ\ÈÚ[™ÙYˆZ\ÜÚ[™ÈÛš[\È\™H™\İ[XX›K‚ˆˆˆ‚ˆ™YY
\Ú[œİ[˜ÙJ\˜[\ËXİ
H[™Ù]
\˜[\ÊHOHÉÜX›XØ][Û”İ]IË	ÛX\ÙQ^\™\Ğ]	ßK	Ü[™WÜ\˜[Y]\œÉÊBˆšY]ÈH\˜[\ÖÉÜX›XØ][Û”İ]I×Bˆ™YY
\Ú[œİ[˜ÙJšY]ËXİ
H[™Ù]
šY]ÊHOHÉØXØÙ\Y	Ë	Ú[[	ßK	Ü[™Wİ[˜XØÙ\YÜİ]IÊBˆ›ÜˆØœÙ\˜][Ûˆ[ˆšY]Ë˜[Y\Ê
N‚ˆ™YY
\Ú[œİ[˜ÙJØœÙ\˜][Û‹Xİ
H[™Ù]
ØœÙ\˜][ÛŠHOHÉÙ›İ[™	Ë	Ù]YÉË	ÜÚLM‰Ë	İ˜[YIßBˆ[™ØœÙ\˜][Û–ÉÙ›İ[™	×H\È˜[ÙH[™[
ØœÙ\˜][Û–ÚÙ^WH\È›Û™H›ÜˆÙ^H[ˆ
	Ù]YÉË	ÜÚLM‰Ë	İ˜[YIÊJKˆ	Ü[™Wİ[˜XØÙ\YÜİ]IÊBˆ^\HH\˜[\Ë™Ù]
	ÛX\ÙQ^\™\Ğ]	ÊBˆ™YY
\Ú[œİ[˜ÙJ^\KİŠH[™™K™[X]Ú
‰×ÍKWW——
Î——ÌKŸJOÖ‰Ë^\JK	Ü[™WÛX\ÙIÊBˆXY[™HH]][YK™]][YK™œ›ÛZ\ÛÙ›Ü›X]
^\Kœ™\XÙJ	Ö‰Ë	ÊÌŒ	ÊJK[Y\İ[\

Bˆ™YY
[YK[YJ
HXY[™HH[YK[YJ
H
Èˆ
ˆŒ
ˆŒ	Ü[™WÛX\ÙIÊBˆØÚÈH™]\ÙWÛØÚÊ
BˆN‚ˆÚ]™\ÜÈHRSQÕTĞQÕÒU‘TÔÂˆÚ]™\Ü×Ù\™XİÜHHTÑHÈÚ]™\ÜÖÉÜ[[YTÚI×HÈ	ØÚ[˜K[™^	ÈÈÚ]™\ÜÖÉÛ›Û˜ÙI×BˆYˆÚXÚ×Ù\™XİÜšY\Ê\™XİÜJN‚ˆ›Üˆ\™[[ˆ
TÑK\™XİÜKœ\™[œ\™[\™XİÜKœ\™[\™XİÜK\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊN‚ˆš]˜]WÙ\™XİÜJ\™[
BˆÚXÚ×Ù\™XİÜšY\ÊÚ]™\Ü×Ù\™XİÜJBˆÚ]™\Ü×Ü[‹Ú]™\Ü×Ü[—Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠÚ]™\Ü×Ù\™XİÜHÈ	ÔS‹šœÛÛ‰ÊBˆÚ]™\Ü×Ü›Û˜XÚËÚ]™\Ü×Ü›Û˜XÚ×Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠÚ]™\Ü×Ù\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊBˆ™YY
ÚJÚ]™\Ü×Ü[—Ü˜]ÊHOHÚ]™\ÜÖÉÜ[”ÚLM‰×H[™ÚJÚ]™\Ü×Ü›Û˜XÚ×Ü˜]ÊHOHÚ]™\ÜÖÉÜ›Û˜XÚÔÚLM‰×Kˆ	Ü[™WİÚ]™\Ü×Ü›ÛÙ‰ÊBˆ˜[Y]WÜ[ŠÚ]™\Ü×Ü[ŠBˆ™YY
›İÙ[™\˜][Û—İ\]JÚ]™\Ü×Ü[ŠBˆ[™[
Ú]™\Ü×Ü[–ÚÙ^WHOH˜[YH›ÜˆÙ^K˜[YH[ˆÚ]™\ÜËš][\Ê
HYˆÙ^H›İ[ˆ
	Ü[”ÚLM‰Ë	Ü›Û˜XÚÔÚLM‰ÊJBˆ[™Ú]™\Ü×Ü[‹™Ù]
	Ü™]š[İ\ĞXØÙ\YUYÉÊH\È›Û™H[™Ú]™\Ü×Ü[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ÊH\È›Û™Kˆ	Ü[™WİÚ]™\Ü×Ü[‰ÊBˆš[™[™ÜÈHÉÛ›Û˜ÙIÎˆ	Û›Û˜ÙIË	Ü™[X\ÙIÎˆ	Ü[[YTÚIË	ÜšXÚ[™Ô[[YTÚIÎˆ	ÜšXÚ[™Ô[[YTÚIËˆ	ÙÙ[™\˜][Û’Y	Îˆ	ÙÙ[™\˜][Û’Y	Ë	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Îˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ëˆ	Ú[XYÙRY	Îˆ	Ú[XYÙRY	Ë	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Îˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Ëˆ	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰Îˆ	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰ßBˆYˆÚXÚÙYÜ›Û˜XÚÊ›Û˜XÚË[ŠN‚ˆ™YY
›Û˜XÚË™Ù]
	İ™\œÚ[Û‰ÊHOHH[™›Û˜XÚË™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜KZÜİ\›Û˜XÚË]ŒIÂˆ[™[
›Û˜XÚË™Ù]
Y
HOH[–ÜšYÚH›ÜˆYšYÚ[ˆš[™[™ÜËš][\Ê
JBˆ[™›Û˜XÚË™Ù]
	Ü™]Z[™Y[[YTÚIÊHOH‘URS‘Q[™›Û˜XÚË™Ù]
	Ü™]Z[™Y[›š[™ÉÊH\ÈYBˆ[™›Û˜XÚË™Ù]
	ØØ[™Y]T™[[İ™Y	ÊH\ÈYH[™›Û˜XÚË™Ù]
	Ú[™Ü™\ÜÔ™\İÜ™Y	ÊH\ÈYBˆ[™™K™[X]Ú
‰ÖØKYŒNW^ÍIË›Û˜XÚË™Ù]
	Ü™]Z[™YÛÛZ[™\’Y	Ë	ÉÊJBˆ[™™K™[X]Ú
‰ÜÚLM–ØKYŒNW^ÍIË›Û˜XÚË™Ù]
	Ü™]Z[™Y[XYÙRY	Ë	ÉÊJK	Ü[™WÜ›Û˜XÚÉÊBˆÚXÚÙYÜ›Û˜XÚÊÚ]™\Ü×Ü›Û˜XÚËÚ]™\Ü×Ü[ŠBˆ™Yİ[\ŠÓÓ‘’QËL
ˆL
Bˆ[™Ü™\ÜÈHÓÓ‘’QËœ™XYØ]\Ê
Bˆ™]Z[™YHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
ÈÚ]™\Ü×Ü›Û˜XÚÖÉÜ™]Z[™YÛÛZ[™\’Y	×H
È	ËÚœÛÛ‰ÊBˆ™]Z[™YÙ[ˆH[—ÛX\
™]Z[™Y
Bˆ™YY
™]Z[™YÉÒ[XYÙI×HOHÚ]™\Ü×Ü›Û˜XÚÖÉÜ™]Z[™Y[XYÙRY	×H[™™]Z[™YÉÔİ]I×VÉÔ[›š[™É×H\ÈYBˆ[™™]Z[™YÙ[‹™Ù]
	ĞU•ĞÑSWÔ‘SPTÑWÔÒIÊHOH‘URS‘Qˆ[™™]Z[™YÙ[‹™Ù]
	ĞU•ĞÑSWĞĞSÕSUSÓ—Õ‘T”ÒSÓ‰ÊHOHĞSÕSUSÓ‚ˆ[™[JİŠš[™[™Ë™Ù]
	ÒÜİÜ	Ë	ÉÊJHOHİŠ˜XÚÙ[™
[™Ü™\ÜÊJH›ÜˆÜÈ[‚ˆ
™]Z[™Y™Ù]
	ÒÜİÛÛ™šYÉËßJK™Ù]
	ÔÜš[™[™ÜÉÊHÜˆßJK˜[Y\Ê
H›Üˆš[™[™È[ˆÜÊK	Ü[™WÜ™]Z[™Y	ÊBˆ™]Z[™YÚY[]HH›İXİYÚY[]J™]Z[™Y
BˆÙ[™\˜][Û—Û˜[Y\ÈHÉÑÑS‘TUSÓ‹šœÛÛ‰Ë	Ù]Z[ËœÜ[]IË	Ü]Y\KœÜ[]IË	Ñ’ST—ÔÑSPS•PÔËšœÛÛ‰Ëˆ	Ñ–Ô‘PÑRTšœÛÛ‰Ë	Ô‘PÓÓÒSPUSÓ‹šœÛÛ‰Ë	ÑTÔÔÒUSÓ”Ë›™œÛÛ‰ßBˆÚ]™\Ü×Ùš[\ÈHßBˆ›Üˆ\ØÜš\Üˆ[ˆÚ]™\Ü×Ü[–ÉÙš[\É×N‚ˆš[[˜[YHH
Ú]™\Ü×Ù\™XİÜHÈ	ÙÙ[™\˜][Û‰ÈYˆ\ØÜš\Ü–ÉÛ˜[YI×H[ˆÙ[™\˜][Û—Û˜[Y\È[ÙHÚ]™\Ü×Ù\™XİÜJHÈ\ØÜš\Ü–ÉÛ˜[YI×BˆY[]HH™]\ÙWÙš[WÚY[]Jš[[˜[YJBˆ™YY
Y[]VÌ—HOH\ØÜš\Ü–ÉØ]\É×K	Ü[™WİÚ]™\Ü×ÜÚ^™IÊBˆÚ]™\Ü×Ùš[\ÖÙš[[˜[YWHH
Y[]K\ØÜš\ÜŠBˆÚ]™\Ü×Ü›ÛÙœÈHİÚ]™\Ü×Ù\™XİÜHÈ˜[YNˆ™]\ÙWÙš[WÚY[]JÚ]™\Ü×Ù\™XİÜHÈ˜[YJBˆ›Üˆ˜[YH[ˆ
	ÔS‹šœÛÛ‰Ë	Ô“ÓQĞPÒËšœÛÛ‰Ê_Bˆ\™Ù]ÈH×Bˆ›Üˆ\™Ù][ˆRSQÕTĞQÕT‘ÑUÎ‚ˆ\™XİÜHHTÑHÈRSQÕTĞQÔ•S•SQHÈ	ØÚ[˜K[™^	ÈÈ\™Ù]ÉÛ›Û˜ÙI×BˆÚXÚ×Ù\™XİÜšY\Ê\™XİÜJBˆ[‹[—Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊBˆ›Û˜XÚË›Û˜XÚ×Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊBˆ™YY
ÚJ[—Ü˜]ÊHOH\™Ù]ÉÜ[”ÚLM‰×H[™ÚJ›Û˜XÚ×Ü˜]ÊHOH\™Ù]ÉÜ›Û˜XÚÔÚLM‰×K	Ü[™WÜ›ÛÙ—Ú\Ú	ÊBˆ˜[Y]WÜ[Š[ŠBˆ™YY
›İÙ[™\˜][Û—İ\]J[ŠH[™[–ÉÜ[[YTÚI×HOHRSQÕTĞQÔ•S•SQBˆ[™[–ÉÛ›Û˜ÙI×HOH\™Ù]ÉÛ›Û˜ÙI×H[™[–ÉÙÙ[™\˜][Û’Y	×HOHRSQÕTĞQÑÑS‘TUSÓ‚ˆ[™[
[–ÚÙ^WHOHÚ]™\Ü×Ü[–ÚÙ^WH›ÜˆÙ^H[ˆ
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ë	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Ëˆ	ÜšXÚ[™Ô[[YTÚIË	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰ÊJKˆ	Ü[™WÜ[‰ÊBˆÚXÚÙYÜ›Û˜XÚÊ›Û˜XÚË[ŠBˆ™YY
›Û˜XÚÖÉÜ™]Z[™YÛÛZ[™\’Y	×HOH™]Z[™YÉÒY	×H[™›Û˜XÚÖÉÜ™]Z[™Y[XYÙRY	×HOH™]Z[™YÉÒ[XYÙI×K	Ü[™WÜ›Û˜XÚÉÊBˆ\ØÜš\ÜœÈHÜ›İÖÉÛ˜[YI×Nˆ›İÈ›Üˆ›İÈ[ˆ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×H[ˆRSQÕTĞQĞ•S×Ñ’STßBˆ™YY
Ù]
\ØÜš\ÜœÊHOHÙ]
RSQÕTĞQĞ•S×Ñ’STÊK	Ü[™WÙš[\ÉÊBˆ›ÛÙœÈHÙ\™XİÜHÈ˜[YNˆ™]\ÙWÙš[WÚY[]J\™XİÜHÈ˜[YJH›Üˆ˜[YH[ˆ
	ÔS‹šœÛÛ‰Ë	Ô“ÓQĞPÒËšœÛÛ‰Ê_Bˆ\™Ù]Ë˜\[™

\™XİÜK\™Ù][—Ü˜]Ë›Û˜XÚ×Ü˜]Ë\ØÜš\ÜœË›ÛÙœÊJBˆ[™[™ËXœÙ[Ü]ÈHßKÙ]

Bˆ›Üˆ\™XİÜKËËË\ØÜš\ÜœËÈ[ˆ\™Ù]Î‚ˆ›Üˆ˜[YH[ˆRSQÕTĞQĞ•S×Ñ’STÎ‚ˆš[[˜[YHH
\™XİÜHYˆ˜[YHOH	Ú[XYÙK\‰È[ÙH\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊHÈ˜[YBˆN‚ˆY[]HH™]\ÙWÙš[WÚY[]Jš[[˜[YJBˆ^Ù\š[S›İ›İ[™\œ›Ü‚ˆXœÙ[Ü]Ë˜Y
š[[˜[YJBˆÛÛ[YBˆ™YY
Y[]VÌ—HOH\ØÜš\ÜœÖÛ˜[YWVÉØ]\É×K	Ü[™WÙš[WÚ\Ú	ÊBˆ[™[™ÖÙš[[˜[YWHH
Y[]K\ØÜš\ÜœÖÛ˜[YWJBˆXœÙ[H[ŠXœÙ[Ü]ÊB‚ˆYˆ™[˜ÙJ
N‚ˆ™YY
[YK[YJ
HXY[™K	Ü[™WÛX\ÙWÙ^\™Y	ÊBˆ™Yİ[\ŠÓÓ‘’QËL
ˆL
Bˆ™YY
ÓÓ‘’QËœ™XYØ]\Ê
HOH[™Ü™\ÜË	Ú[™Ü™\Ü×ØÚ[™ÙY	ÊBˆ™YY
›İXİYÚY[]JØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È™]Z[™YÉÒY	×H
È	ËÚœÛÛ‰ÊJHOH™]Z[™YÚY[]Kˆ	Ü[™WÜ›İXİYØÚ[™ÙY	ÊBˆX[
˜XÚÙ[™
[™Ü™\ÜÊK‘URS‘Q
BˆÚXÚ×Ù\™XİÜšY\ÊÚ]™\Ü×Ù\™XİÜJBˆ™YY
›İÜËœ]›^\İÊÚ]™\Ü×Ù\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰ÊBˆ[™›İÜËœ]›^\İÊÚ]™\Ü×Ù\™XİÜHÈ	ĞPĞÑTQœ[™[™ÉÊK	Ü[™WİÚ]™\Ü×ØXØÙ\Y	ÊBˆ™YY
XYÛ›ÜÚ\×ÚœÛÛŠÚ]™\Ü×Ù\™XİÜHÈ	ÔS‹šœÛÛ‰ÊVÌWHOHÚ]™\Ü×Ü[—Ü˜]Âˆ[™XYÛ›ÜÚ\×ÚœÛÛŠÚ]™\Ü×Ù\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊVÌWHOHÚ]™\Ü×Ü›Û˜XÚ×Ü˜]Ë	Ü[™WİÚ]™\Ü×Ü›ÛÙ‰ÊBˆ›Üˆš[[˜[YKY[]H[ˆÚ]™\Ü×Ü›ÛÙœËš][\Ê
N‚ˆ™YY
™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	Ü[™WİÚ]™\Ü×ØÚ[™ÙY	ÊBˆ›Üˆš[[˜[YK
Y[]KÊH[ˆÚ]™\Ü×Ùš[\Ëš][\Ê
N‚ˆ™YY
™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	Ü[™WİÚ]™\Ü×ØÚ[™ÙY	ÊBˆ[XYÙHHØÚÙ\Š	ÑÑU	Ë	ËÚ[XYÙ\ËÉÈ
ÈÚ]™\ÜÖÉÚ[XYÙRY	×H
È	ËÚœÛÛ‰ÊBˆ™YY
[XYÙK™Ù]
	ÒY	ÊHOHÚ]™\ÜÖÉÚ[XYÙRY	×H[™[XYÙK™Ù]
	ÓÜÉÊHOH	Û[^	È[™[XYÙK™Ù]
	Ğ\˜Ú]Xİ\™IÊHOH	Ø[Y	Âˆ[™[XYÙK™Ù]
	ĞÛÛ™šYÉËßJK™Ù]
	ÓX™[ÉËßJK™Ù]
	ÛÜ™Ë›Ü[˜ÛÛZ[™\œËš[XYÙKœ™]š\Ú[Û‰ÊHOHÚ]™\ÜÖÉÜ[[YTÚI×Kˆ	Ü[™WİÚ]™\Ü×Ú[XYÙIÊBˆ›Üˆ\™XİÜKË[—Ü˜]Ë›Û˜XÚ×Ü˜]ËË›ÛÙœÈ[ˆ\™Ù]Î‚ˆÚXÚ×Ù\™XİÜšY\Ê\™XİÜJBˆ™YY
XYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊVÌWHOH[—Ü˜]Âˆ[™XYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊVÌWHOH›Û˜XÚ×Ü˜]Ë	Ü[™WÜ›ÛÙ—ØÚ[™ÙY	ÊBˆ›Üˆš[[˜[YKY[]H[ˆ›ÛÙœËš][\Ê
N‚ˆ™YY
™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	Ü[™WÜ›ÛÙ—ØÚ[™ÙY	ÊBˆ™YY
›İÜËœ]›^\İÊ\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰ÊH[™›İÜËœ]›^\İÊ\™XİÜHÈ	ĞPĞÑTQœ[™[™ÉÊKˆ	Ü[™WØXØÙ\Yİ\™Ù]	ÊBˆ›Üˆš[[˜[YK
Y[]KÊH[ˆ[™[™Ëš][\Ê
N‚ˆ™YY
™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	Ü[™WÙš[WØÚ[™ÙY	ÊBˆ™YY
[
›İÜËœ]›^\İÊš[[˜[YJH›Üˆš[[˜[YH[ˆXœÙ[Ü]ÊK	Ü[™WÙš[WØ\X\™Y	ÊBˆ›İÜÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÚœÛÛØ[LIÊBˆ™YY
\Ú[œİ[˜ÙJ›İÜË\İ
H[™[Š›İÜÊHHL	Ü[™WØÛÛZ[™\œÉÊBˆØÛÜ\ÈHİÚ]™\Ü×Ù\™XİÜK
Š\™XİÜH›Üˆ\™XİÜK
—È[ˆ\™Ù]ÊWBˆ›Û˜Ù\ÈHİÚ]™\ÜÖÉÛ›Û˜ÙI×K
Š\™Ù]ÉÛ›Û˜ÙI×H›Üˆ\™Ù][ˆRSQÕTĞQÕT‘ÑUÊ_Bˆ›Üˆ][H[ˆ›İÜÎ‚ˆ›İÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È][VÉÒY	×H
È	ËÚœÛÛ‰ÊBˆ™YY
›İË™Ù]
	ĞÛÛ™šYÉËßJK™Ù]
	ÓX™[ÉËßJK™Ù]
	Ø]ØÙ[˜K˜Ú[˜K››Û˜ÙIÊH›İ[ˆ›Û˜Ù\Ë	Ü[™WØØ[™Y]WÙ^\İÉÊBˆ›Üˆ[İ[[ˆ›İË™Ù]
	Ó[İ[ÉË×JN‚ˆÛİ\˜ÙHH[İ[™Ù]
	ÔÛİ\˜ÙIÊBˆYˆ›İÛİ\˜ÙN‚ˆÛÛ[YBˆ™YY
\Ú[œİ[˜ÙJÛİ\˜ÙKİŠH[™]
Ûİ\˜ÙJKš\×ØXœÛÛ]J
K	Ü[™WÛ[İ[Ü]	ÊBˆ[İ[YH]
Ûİ\˜ÙJKœ™\ÛÛ™J
Bˆ™YY
[
[İ[YOH\™XİÜH[™[İ[Y›İ[ˆ\™XİÜKœ\™[È[™\™XİÜH›İ[ˆ[İ[Yœ\™[Âˆ›Üˆ\™XİÜH[ˆØÛÜ\ÊK	Ü[™WÙš[\×Û[İ[Y	ÊBˆ™YY
ÓÓ‘’QËœ™XYØ]\Ê
HOH[™Ü™\ÜË	Ú[™Ü™\Ü×ØÚ[™ÙY	ÊB‚ˆÈÛ™HÛÛ\]H\Ú\ÜÈİ™\ˆH›İXİYÚ]™\ÜÈ[™]™\H™[XZ[š[™ÂˆÈ\™Ù]™XÙY\È[][Û‹ˆ]\ˆ™[˜Ù\ÈÛÛ\\™HY[]Y\È[™›ÛÙœÎÂˆÈ^HÈ›İ™Z\Ú\ÙH[Èš[\È™Y›Ü™HXXÚÙˆHZYÚ[›[šÜË‚ˆ™[˜ÙJ
Bˆ›Üˆš[\ËÛÙH[ˆ

Ú]™\Ü×Ùš[\Ë	Ü[™WİÚ]™\Ü×Ú\Ú	ÊK
[™[™Ë	Ü[™WÙš[WÚ\Ú	ÊJN‚ˆ›Üˆš[[˜[YK
Y[]K\ØÜš\ÜŠH[ˆš[\Ëš][\Ê
N‚ˆ™[˜ÙJ
Bˆ™YY
š[WÜÚJš[[˜[YJHOH\ØÜš\Ü–ÉÜÚLM‰×H[™™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]KÛÙJBˆ™[˜ÙJ
Bˆ[]YHœ™YYHˆ›Üˆš[[˜[YH[ˆ\İ
[™[™ÊN‚ˆ™[˜ÙJ
BˆY[]K\ØÜš\ÜˆH[™[™ÖÙš[[˜[YWBˆ™YY
™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	Ü[™WÙš[WØÚ[™ÙY	ÊBˆš[[˜[YK[›[šÊ
Bˆ\™XİÜWÙ™HÜË›Ü[Šš[[˜[YKœ\™[ÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–JBˆN‚ˆÜË™œŞ[˜Ê\™XİÜWÙ™
Bˆš[˜[N‚ˆÜË˜ÛÜÙJ\™XİÜWÙ™
Bˆ™YY
›İÜËœ]›^\İÊš[[˜[YJK	Ü[™WÙš[WÜİ[Ü™\Ù[	ÊBˆ[[™[™ÖÙš[[˜[YWBˆXœÙ[Ü]Ë˜Y
š[[˜[YJBˆ[]Y
ÏHBˆœ™YY
ÏH\ØÜš\Ü–ÉØ]\É×BˆÈ[ÛÈXZÙH[ˆ[\œ\Yš[Üˆ[›[šÈ\˜X›HÛˆH™\İ[YY[‹‚ˆ›Üˆ\™XİÜK
—È[ˆ\™Ù]Î‚ˆ›Üˆ›Û\ˆ[ˆ
\™XİÜK\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊN‚ˆ\™XİÜWÙ™HÜË›Ü[Š›Û\‹ÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–JBˆN‚ˆÜË™œŞ[˜Ê\™XİÜWÙ™
Bˆš[˜[N‚ˆÜË˜ÛÜÙJ\™XİÜWÙ™
Bˆ™[˜ÙJ
Bˆ™]\›ˆÉİ™\œÚ[Û‰Îˆ‹	ÚÚ[™	Îˆ	ØÚ[˜KY˜Z[Y]\ØY\[™K]Œ‰Ë	Ü\ÙIÎˆ	Ø™Y›Ü™KYš\œİXXØÙ\[˜ÙIË	ØÛÛ\]Y	ÎˆYKˆ	Û]™T[[YTÚIÎˆ‘URS‘Q	Ü›İXİY˜Z[Y][\	ÎˆXİ
Ú]™\ÜÊK	Ü›İXİYš[\Õ™\šYšYY	Îˆ[ŠÚ]™\Ü×Ùš[\ÊKˆ	İ\™Ù][[YTÚIÎˆRSQÕTĞQÔ•S•SQK	İ\™Ù]›Û˜Ù\ÉÎˆİ\™Ù]ÉÛ›Û˜ÙI×H›Üˆ\™Ù][ˆRSQÕTĞQÕT‘ÑU×Kˆ	Ùš[\Ñ[]Y	Îˆ[]Y	Ùœ™YY]\ÉÎˆœ™YY	Ø[™XYPXœÙ[š[\ÉÎˆXœÙ[ˆ	Ü™]\™YÛÛZ[™\œÉÎˆ	Ú[XYÙ\Ñ[]Y	Îˆ	Ù\™XİÜšY\Ñ[]Y	Îˆˆ	Üš]˜]QÙ[™\˜][Û‘[]\ÉÎˆ	ØXØÙ\Yİ]UÜš]\ÉÎˆ	Ú[[İ]UÜš]\ÉÎˆBˆš[˜[N‚ˆÜË˜ÛÜÙJØÚÊB‚‚™Yˆ[™WÙ˜Z[YİÚ]™\ÜÊ\˜[\ÊN‚ˆˆˆ”™]\™HÛ™HÙˆ™YHš^Y˜Z[Y[ÈÛÜY\ÈY\ˆ^XİXØÙ\[˜ÙK‚‚ˆX\›Y\ˆŒˆ[ÈÛÜY\È]\İ[™XYH™HXœÙ[ˆ[ÛX[›ÛÙœËH]™BˆXØÙ\YÙ[™\˜][Û‹™]Z[™YM‹[XYÙ\È[™‘QÈØš™XİÈ\™H™\Ù\™Y‚ˆˆˆ‚ˆ™YY
\Ú[œİ[˜ÙJ\˜[\ËXİ
H[™Ù]
\˜[\ÊHOHÉØİ\œ™[İ]IË	ÛX\ÙQ^\™\Ğ]	Ë	İ\™Ù][™^	ßK	İÚ]™\Ü×Ü\˜[Y]\œÉÊBˆ\™Ù]Ú[™^H\˜[\ÖÉİ\™Ù][™^	×Bˆ™YY
\J\™Ù]Ú[™^
H\È[[™\™Ù]Ú[™^[ˆ
KŠK	İÚ]™\Ü×İ\™Ù]	ÊBˆ^\HH\˜[\Ë™Ù]
	ÛX\ÙQ^\™\Ğ]	ÊBˆ™YY
\Ú[œİ[˜ÙJ^\KİŠH[™™K™[X]Ú
‰×ÍKWW——
Î——ÌKŸJOÖ‰Ë^\JK	İÚ]™\Ü×ÛX\ÙIÊBˆXY[™HH]][YK™]][YK™œ›ÛZ\ÛÙ›Ü›X]
^\Kœ™\XÙJ	Ö‰Ë	ÊÌŒ	ÊJK[Y\İ[\

Bˆ™YY
[YK[YJ
HXY[™HH[YK[YJ
H
Èˆ
ˆŒ
ˆŒ	İÚ]™\Ü×ÛX\ÙIÊBˆİ]KÈHÚXÚÙYÜX›XØ][Û—İšY]Ê\˜[\ÖÉØİ\œ™[İ]I×KÛÛ[Z]YUYJBˆ™Y™\™[˜ÙK\™Ù]Hİ]VÉØİ\œ™[	×KRSQÕÒU‘TÔ×ÕT‘ÑUÖİ\™Ù]Ú[™^Bˆ™YY
™Y™\™[˜ÙVÉÜ[[YTÚI×HOHRSQÕÒU‘TÔ×ĞPĞÑTQÔ•S•SQH[™İ]K™Ù]
	Ü›Û˜XÚÉÊH\È›Û™Bˆ[™™Y™\™[˜ÙVÉÙÙ[™\˜][Û’Y	×HOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™™Y™\™[˜ÙVÉÜšXÚ[™Ô[[YTÚI×HOH\™Ù]ÉÜšXÚ[™Ô[[YTÚI×Bˆ[™™Y™\™[˜ÙVÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×HOH\™Ù]ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×Bˆ[™™Y™\™[˜ÙVÉÜ™XÙZ\ÚLM‰×HOH\™Ù]ÉÜš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰×K	İÚ]™\Ü×Øİ\œ™[	ÊBˆØÚÈH™]\ÙWÛØÚÊ
BˆN‚ˆXØÙ\YÜ™XÙZ\H™\šYšYYÚ\İÜJ™Y™\™[˜ÙJBˆİ\œ™[H™\šYWÛ]™WÜ™Y™\™[˜ÙJ™Y™\™[˜ÙKXØÙ\YÜ™XÙZ\ÉÛ›Û˜ÙI×JBˆİ\œ™[Ù\™XİÜKİ\œ™[Ü[ˆH™Y™\™[˜ÙWÜ[Š™Y™\™[˜ÙKXØÙ\YÜ™XÙZ\
Bˆ™YY
›İÙ[™\˜][Û—İ\]Jİ\œ™[Ü[ŠK	İÚ]™\Ü×Ùš\œİØXØÙ\[˜ÙIÊBˆ™]Z[™YHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
ÈXØÙ\YÜ™XÙZ\ÉÜ™]Z[™YÛÛZ[™\’Y	×H
È	ËÚœÛÛ‰ÊBˆ™]Z[™YÙ[ˆH[—ÛX\
™]Z[™Y
Bˆ™YY
™]Z[™YÉÒY	×HOHİ\œ™[ÉÒY	×H[™™]Z[™YÉÔİ]I×VÉÔ[›š[™É×H\ÈYBˆ[™™]Z[™YÙ[‹™Ù]
	ĞU•ĞÑSWÔ‘SPTÑWÔÒIÊHOH‘URS‘Qˆ[™™]Z[™YÙ[‹™Ù]
	ĞU•ĞÑSWĞĞSÕSUSÓ—Õ‘T”ÒSÓ‰ÊHOHĞSÕSUSÓ‹	İÚ]™\Ü×Ü™]Z[™Y	ÊBˆ[™Ü™\ÜÈHÓÓ‘’QËœ™XYØ]\Ê
Bˆ›İXİYHÜ›İÖÉÒY	×Nˆ›İXİYÚY[]J›İÊH›Üˆ›İÈ[ˆ
İ\œ™[™]Z[™Y
_BˆÙ[™\˜][Û—Û˜[Y\ÈHÉÑÑS‘TUSÓ‹šœÛÛ‰Ë	Ù]Z[ËœÜ[]IË	Ü]Y\KœÜ[]IË	Ñ’ST—ÔÑSPS•PÔËšœÛÛ‰Ëˆ	Ñ–Ô‘PÑRTšœÛÛ‰Ë	Ô‘PÓÓÒSPUSÓ‹šœÛÛ‰Ë	ÑTÔÔÒUSÓ”Ë›™œÛÛ‰ßBˆYˆÚXÚ×Ù\™XİÜšY\Ê\™XİÜJN‚ˆ›Üˆ\™[[ˆ
TÑK\™XİÜKœ\™[œ\™[\™XİÜKœ\™[\™XİÜK\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊN‚ˆš]˜]WÙ\™XİÜJ\™[
BˆYˆØØ][ÛŠ\™XİÜK˜[YJN‚ˆ™]\›ˆ
\™XİÜHÈ	ÙÙ[™\˜][Û‰ÈYˆ˜[YH[ˆÙ[™\˜][Û—Û˜[Y\È[ÙH\™XİÜJHÈ˜[YBˆYˆ\Ú×Ùœ™YWØ]\Ê
N‚ˆ\ÚÈHÜËœİ]™œÊTÑJBˆ]˜Z[X›HH\ÚË™—Ø˜]˜Z[
ˆ\ÚË™—ÙœœÚ^™Bˆ™YY
\J]˜Z[X›JH\È[[™H]˜Z[X›HHLÌNNLMÍNLK	İÚ]™\Ü×Ù\Ú×ØØ\XÚ]IÊBˆ™]\›ˆ]˜Z[X›BˆÚXÚ×Ù\™XİÜšY\Êİ\œ™[Ù\™XİÜJBˆ›İXİYÙš[\ÈHßBˆ›Üˆ\ØÜš\Üˆ[ˆİ\œ™[Ü[–ÉÙš[\É×N‚ˆš[[˜[YHHØØ][ÛŠİ\œ™[Ù\™XİÜK\ØÜš\Ü–ÉÛ˜[YI×JBˆY[]HH™]\ÙWÙš[WÚY[]Jš[[˜[YJBˆ™YY
Y[]VÌ—HOH\ØÜš\Ü–ÉØ]\É×K	İÚ]™\Ü×Øİ\œ™[Ùš[IÊBˆ›İXİYÙš[\ÖÙš[[˜[YWHHY[]Bˆ›Üˆ˜[YH[ˆ
	ÔS‹šœÛÛ‰Ë	ĞPĞÑTQšœÛÛ‰Ë	Ğ”“ÕÔÑT—ÔÔQQšœÛÛ‰Ë	Ğ”“ÕÔÑT—ÑURSËšœÛÛ‰ÊN‚ˆš[[˜[YHHİ\œ™[Ù\™XİÜHÈ˜[YBˆ›İXİYÙš[\ÖÙš[[˜[YWHH™]\ÙWÙš[WÚY[]Jš[[˜[YJB‚ˆ\™XİÜHHTÑHÈ\™Ù]ÉÜ[[YTÚI×HÈ	ØÚ[˜K[™^	ÈÈ\™Ù]ÉÛ›Û˜ÙI×Bˆ™YY
\™XİÜHOHİ\œ™[Ù\™XİÜH[™\™XİÜH›İ[ˆİ\œ™[Ù\™XİÜKœ\™[Âˆ[™İ\œ™[Ù\™XİÜH›İ[ˆ\™XİÜKœ\™[È[™\™Ù]ÉÛ›Û˜ÙI×HOHXØÙ\YÜ™XÙZ\ÉÛ›Û˜ÙI×Kˆ	İÚ]™\Ü×Øİ\œ™[Ø[X\ÉÊBˆÚXÚ×Ù\™XİÜšY\Ê\™XİÜJBˆ[‹[—Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊBˆ›Û˜XÚË›Û˜XÚ×Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊBˆ™YY
ÚJ[—Ü˜]ÊHOH\™Ù]ÉÜ[”ÚLM‰×H[™ÚJ›Û˜XÚ×Ü˜]ÊHOH\™Ù]ÉÜ›Û˜XÚÔÚLM‰×K	İÚ]™\Ü×Ü›ÛÙ‰ÊBˆ˜[Y]WÜ[Š[ŠBˆ™YY
›İÙ[™\˜][Û—İ\]J[ŠBˆ[™[
[–ÚÙ^WHOH˜[YH›ÜˆÙ^K˜[YH[ˆ\™Ù]š][\Ê
HYˆÙ^H›İ[ˆ
	Ü[”ÚLM‰Ë	Ü›Û˜XÚÔÚLM‰ÊJBˆ[™[–ÉÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰×HOH™Y™\™[˜ÙVÉÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰×K	İÚ]™\Ü×Ü[‰ÊBˆš[™[™ÜÈHÉÛ›Û˜ÙIÎˆ	Û›Û˜ÙIË	Ü™[X\ÙIÎˆ	Ü[[YTÚIË	ÜšXÚ[™Ô[[YTÚIÎˆ	ÜšXÚ[™Ô[[YTÚIËˆ	ÙÙ[™\˜][Û’Y	Îˆ	ÙÙ[™\˜][Û’Y	Ë	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Îˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ëˆ	Ú[XYÙRY	Îˆ	Ú[XYÙRY	Ë	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Îˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Ëˆ	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰Îˆ	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰ßBˆ™YY
›Û˜XÚË™Ù]
	İ™\œÚ[Û‰ÊHOHH[™›Û˜XÚË™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜KZÜİ\›Û˜XÚË]ŒIÂˆ[™[
›Û˜XÚË™Ù]
Y
HOH[–ÜšYÚH›ÜˆYšYÚ[ˆš[™[™ÜËš][\Ê
JBˆ[™›Û˜XÚË™Ù]
	Ü™]Z[™Y[[YTÚIÊHOH‘URS‘Q[™›Û˜XÚË™Ù]
	Ü™]Z[™Y[›š[™ÉÊH\ÈYBˆ[™›Û˜XÚË™Ù]
	ØØ[™Y]T™[[İ™Y	ÊH\ÈYH[™›Û˜XÚË™Ù]
	Ú[™Ü™\ÜÔ™\İÜ™Y	ÊH\ÈYBˆ[™›Û˜XÚË™Ù]
	Ü™]Z[™YÛÛZ[™\’Y	ÊHOH™]Z[™YÉÒY	×Bˆ[™›Û˜XÚË™Ù]
	Ü™]Z[™Y[XYÙRY	ÊHOH™]Z[™YÉÒ[XYÙI×K	İÚ]™\Ü×Ü›Û˜XÚÉÊBˆ›ÛÙ—ÚY[]Y\ÈHÙ\™XİÜHÈ˜[YNˆ™]\ÙWÙš[WÚY[]J\™XİÜHÈ˜[YJH›Üˆ˜[YH[ˆ
	ÔS‹šœÛÛ‰Ë	Ô“ÓQĞPÒËšœÛÛ‰Ê_Bˆ\ØÜš\ÜœÈHÜ›İÖÉÛ˜[YI×Nˆ›İÈ›Üˆ›İÈ[ˆ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×H[ˆRSQÕTĞQĞ•S×Ñ’STßBˆ™YY
Ù]
\ØÜš\ÜœÊHOHÙ]
RSQÕTĞQĞ•S×Ñ’STÊBˆ[™İ[J›İÖÉØ]\É×H›Üˆ›İÈ[ˆ\ØÜš\ÜœË˜[Y\Ê
JHOHRSQÕÒU‘TÔ×Ğ•S×Ğ–UTÖİ\™Ù]Ú[™^K	İÚ]™\Ü×Ùš[\ÉÊBˆX\›Y\ˆH×Bˆ›ÜˆÛ[ˆRSQÕTĞQÕT‘ÑUÎ‚ˆÛÙ\™XİÜHHTÑHÈRSQÕTĞQÔ•S•SQHÈ	ØÚ[˜K[™^	ÈÈÛÉÛ›Û˜ÙI×BˆÚXÚ×Ù\™XİÜšY\ÊÛÙ\™XİÜJBˆÛÜ›ÛÙœÈHßBˆ›Üˆ˜[YK^XİY[ˆ

	ÔS‹šœÛÛ‰ËÛÉÜ[”ÚLM‰×JK
	Ô“ÓQĞPÒËšœÛÛ‰ËÛÉÜ›Û˜XÚÔÚLM‰×JJN‚ˆš[[˜[YHHÛÙ\™XİÜHÈ˜[YBˆË˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠš[[˜[YJBˆ™YY
ÚJ˜]ÊHOH^XİY	İÚ]™\Ü×ÙX\›Y\—Ü›ÛÙ‰ÊBˆÛÜ›ÛÙœÖÙš[[˜[YWHH
™]\ÙWÙš[WÚY[]Jš[[˜[YJK˜]ÊBˆX\›Y\‹˜\[™

ÛÙ\™XİÜKÛÜ›ÛÙœÊJBˆ[™[™ËXœÙ[Ü]ÈHßKÙ]

Bˆ›Üˆ˜[YK\ØÜš\Üˆ[ˆ\ØÜš\ÜœËš][\Ê
N‚ˆš[[˜[YHHØØ][ÛŠ\™XİÜK˜[YJBˆN‚ˆY[]HH™]\ÙWÙš[WÚY[]Jš[[˜[YJBˆ^Ù\š[S›İ›İ[™\œ›Ü‚ˆXœÙ[Ü]Ë˜Y
š[[˜[YJBˆÛÛ[YBˆ™YY
Y[]VÌ—HOH\ØÜš\Ü–ÉØ]\É×K	İÚ]™\Ü×Ùš[WÚ\Ú	ÊBˆ[™[™ÖÙš[[˜[YWHH
Y[]K\ØÜš\ÜŠBˆXœÙ[H[ŠXœÙ[Ü]ÊB‚ˆØÛÜ\ÈHÙ\™XİÜK
ŠÛÙ\™XİÜH›ÜˆÛÙ\™XİÜKÈ[ˆX\›Y\ŠWBˆÈHØÚÙ\ˆš[™Ûİ\˜ÙHX^H˜[YH[ˆ[X\ÈÙˆH\™Ù]H[Èš[HÜ‚ˆÈ[H[˜Ù\İÜˆ
[˜ÛY[™ÈX›İ™HTÑJKˆ™\ÛÛ™Y]È[Û™HØ[››İˆÈ\İX›\Ú]ÜÙH[›Ù\È\™H[›[İ[Y‚ˆ[İ[Ù\™XİÜšY\ÈHßBˆ›ÜˆØÛÜH[ˆØÛÜ\Î‚ˆ›Üˆ›Û\ˆ[ˆ
ØÛÜKØÛÜHÈ	ÙÙ[™\˜][Û‰Ë
œØÛÜKœ\™[ÊN‚ˆ[™›ÈH›Û\‹œİ]

Bˆ[İ[Ù\™XİÜšY\ÖÙ›Û\—HH
[™›ËœİÙ]‹[™›ËœİÚ[›ÊB‚ˆYˆ™[˜ÙJ
N‚ˆ™YY
[YK[YJ
HXY[™K	İÚ]™\Ü×ÛX\ÙWÙ^\™Y	ÊBˆ™Yİ[\ŠÓÓ‘’QËL
ˆL
Bˆ™YY
ÓÓ‘’QËœ™XYØ]\Ê
HOH[™Ü™\ÜË	Ú[™Ü™\Ü×ØÚ[™ÙY	ÊBˆ›ÜˆY[]K^XİY[ˆ›İXİYš][\Ê
N‚ˆ™YY
›İXİYÚY[]JØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
ÈY[]H
È	ËÚœÛÛ‰ÊJHOH^XİY	İÚ]™\Ü×Ü›İXİYØÚ[™ÙY	ÊBˆ™YY
™\šYšYYÚ\İÜJ™Y™\™[˜ÙJHOHXØÙ\YÜ™XÙZ\	İÚ]™\Ü×ØXØÙ\[˜ÙWØÚ[™ÙY	ÊBˆÚXÚ×Û[İ[YÜ™Y™\™[˜ÙJØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
Èİ\œ™[ÉÒY	×H
È	ËÚœÛÛ‰ÊK™Y™\™[˜ÙKXØÙ\YÜ™XÙZ\ÉÛ›Û˜ÙI×JBˆX[
˜XÚÙ[™
[™Ü™\ÜÊK™Y™\™[˜ÙVÉÜ[[YTÚI×JBˆÚXÚ×Ù\™XİÜšY\Êİ\œ™[Ù\™XİÜJBˆ›Üˆš[[˜[YKY[]H[ˆ›İXİYÙš[\Ëš][\Ê
N‚ˆ™YY
™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	İÚ]™\Ü×Øİ\œ™[ØÚ[™ÙY	ÊBˆÚXÚ×Ù\™XİÜšY\Ê\™XİÜJBˆ™YY
›İÜËœ]›^\İÊ\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰ÊH[™›İÜËœ]›^\İÊ\™XİÜHÈ	ĞPĞÑTQœ[™[™ÉÊKˆ	İÚ]™\Ü×İ\™Ù]ØXØÙ\Y	ÊBˆ™YY
XYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊVÌWHOH[—Ü˜]Âˆ[™XYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊVÌWHOH›Û˜XÚ×Ü˜]Ë	İÚ]™\Ü×Ü›ÛÙ—ØÚ[™ÙY	ÊBˆ›Üˆš[[˜[YKY[]H[ˆ›ÛÙ—ÚY[]Y\Ëš][\Ê
N‚ˆ™YY
™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	İÚ]™\Ü×Ü›ÛÙ—ØÚ[™ÙY	ÊBˆ›ÜˆÛÙ\™XİÜKÛÜ›ÛÙœÈ[ˆX\›Y\‚ˆÚXÚ×Ù\™XİÜšY\ÊÛÙ\™XİÜJBˆ™YY
›İÜËœ]›^\İÊÛÙ\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰ÊH[™›İÜËœ]›^\İÊÛÙ\™XİÜHÈ	ĞPĞÑTQœ[™[™ÉÊKˆ	İÚ]™\Ü×ÙX\›Y\—ØXØÙ\Y	ÊBˆ›Üˆš[[˜[YK
Y[]K˜]ÊH[ˆÛÜ›ÛÙœËš][\Ê
N‚ˆ™YY
™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]H[™XYÛ›ÜÚ\×ÚœÛÛŠš[[˜[YJVÌWHOH˜]Ë	İÚ]™\Ü×ÙX\›Y\—Ü›ÛÙ‰ÊBˆ™YY
[
›İÜËœ]›^\İÊØØ][ÛŠÛÙ\™XİÜK˜[YJJH›Üˆ˜[YH[ˆRSQÕTĞQĞ•S×Ñ’STÊKˆ	İÚ]™\Ü×ÙX\›Y\—Ø[×Ü™\Ù[	ÊBˆ›Üˆš[[˜[YK
Y[]KÊH[ˆ[™[™Ëš][\Ê
N‚ˆ™YY
™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	İÚ]™\Ü×Ùš[WØÚ[™ÙY	ÊBˆ™YY
[
›İÜËœ]›^\İÊš[[˜[YJH›Üˆš[[˜[YH[ˆXœÙ[Ü]ÊK	İÚ]™\Ü×Ùš[WØ\X\™Y	ÊBˆ›Üˆ›Û\‹^XİY[ˆ[İ[Ù\™XİÜšY\Ëš][\Ê
N‚ˆ[™›ÈH›Û\‹œİ]

Bˆ™YY

[™›ËœİÙ]‹[™›ËœİÚ[›ÊHOH^XİY	İÚ]™\Ü×Ù\™XİÜWØÚ[™ÙY	ÊBˆØÛÜWÚYÈHÛ[İ[Ù\™XİÜšY\ÖÜØÛÜWH›ÜˆØÛÜH[ˆØÛÜ\ßBˆØ]ÚYÚYÈHÙ]
[İ[Ù\™XİÜšY\Ë˜[Y\Ê
JHÚY[]VÎŒ—H›ÜˆY[]KÈ[ˆ[™[™Ë˜[Y\Ê
_BˆØ]ÚYÚYË\]JY[]VÎŒ—H›ÜˆY[]H[ˆ›ÛÙ—ÚY[]Y\Ë˜[Y\Ê
JBˆØ]ÚYÚYË\]JY[]VÎŒ—H›ÜˆËÛÜ›ÛÙœÈ[ˆX\›Y\ˆ›ÜˆY[]KÈ[ˆÛÜ›ÛÙœË˜[Y\Ê
JBˆ›İÜÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÚœÛÛØ[LIÊBˆ™YY
\Ú[œİ[˜ÙJ›İÜË\İ
H[™[Š›İÜÊHHL	İÚ]™\Ü×ØÛÛZ[™\œÉÊBˆ›Û˜Ù\ÈHİ\™Ù]ÉÛ›Û˜ÙI×K
ŠÛÉÛ›Û˜ÙI×H›ÜˆÛ[ˆRSQÕTĞQÕT‘ÑUÊ_Bˆ›Üˆ][H[ˆ›İÜÎ‚ˆ›İÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È][VÉÒY	×H
È	ËÚœÛÛ‰ÊBˆ™YY
›İË™Ù]
	ĞÛÛ™šYÉËßJK™Ù]
	ÓX™[ÉËßJK™Ù]
	Ø]ØÙ[˜K˜Ú[˜K››Û˜ÙIÊH›İ[ˆ›Û˜Ù\Ë	İÚ]™\Ü×ØØ[™Y]WÙ^\İÉÊBˆ›Üˆ[İ[[ˆ›İË™Ù]
	Ó[İ[ÉË×JN‚ˆÛİ\˜ÙHH[İ[™Ù]
	ÔÛİ\˜ÙIÊBˆYˆ›İÛİ\˜ÙN‚ˆÛÛ[YBˆ™YY
\Ú[œİ[˜ÙJÛİ\˜ÙKİŠH[™]
Ûİ\˜ÙJKš\×ØXœÛÛ]J
K	İÚ]™\Ü×Û[İ[Ü]	ÊBˆ[İ[YH]
Ûİ\˜ÙJKœ™\ÛÛ™J
Bˆ™YY
[
[İ[YOHØÛÜH[™[İ[Y›İ[ˆØÛÜKœ\™[È[™ØÛÜH›İ[ˆ[İ[Yœ\™[È›ÜˆØÛÜH[ˆØÛÜ\ÊKˆ	İÚ]™\Ü×Ùš[\×Û[İ[Y	ÊBˆ[™›ÈH[İ[Yœİ]

Bˆ™YY

[™›ËœİÙ]‹[™›ËœİÚ[›ÊH›İ[ˆØ]ÚYÚYË	İÚ]™\Ü×Û[İ[Ú[›ÙWØ[X\ÉÊBˆ›Üˆ\™[[ˆ[İ[Yœ\™[Î‚ˆ[™›ÈH\™[œİ]

Bˆ™YY

[™›ËœİÙ]‹[™›ËœİÚ[›ÊH›İ[ˆØÛÜWÚYË	İÚ]™\Ü×Û[İ[Ú[›ÙWØ[X\ÉÊBˆ™YY
ÓÓ‘’QËœ™XYØ]\Ê
HOH[™Ü™\ÜË	Ú[™Ü™\Ü×ØÚ[™ÙY	ÊB‚ˆ™[˜ÙJ
BˆÈÚXÚÈ]™\H™[XZ[š[™È\™Ù]™Y›Ü™HHš\œİ[›[šËˆHXØÙ\YˆÈİ\œ™[\È›İXİYH]È\œÚ\İYœ›İÜÙ\ˆ›ÛÙˆ[™š[HY[]Y\Ë‚ˆ›Üˆš[[˜[YK
Y[]K\ØÜš\ÜŠH[ˆ[™[™Ëš][\Ê
N‚ˆ™YY
š[WÜÚJš[[˜[YJHOH\ØÜš\Ü–ÉÜÚLM‰×H[™™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	İÚ]™\Ü×Ùš[WÚ\Ú	ÊBˆ™[˜ÙJ
Bˆœ™YWØ™Y›Ü™HH\Ú×Ùœ™YWØ]\Ê
Bˆ[]YHœ™YYHˆ›Üˆš[[˜[YH[ˆ\İ
[™[™ÊN‚ˆ™[˜ÙJ
BˆY[]K\ØÜš\ÜˆH[™[™ÖÙš[[˜[YWBˆ™YY
™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	İÚ]™\Ü×Ùš[WØÚ[™ÙY	ÊBˆš[[˜[YK[›[šÊ
Bˆ\™XİÜWÙ™HÜË›Ü[Šš[[˜[YKœ\™[ÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–JBˆN‚ˆÜË™œŞ[˜Ê\™XİÜWÙ™
Bˆš[˜[N‚ˆÜË˜ÛÜÙJ\™XİÜWÙ™
Bˆ™YY
›İÜËœ]›^\İÊš[[˜[YJK	İÚ]™\Ü×Ùš[WÜİ[Ü™\Ù[	ÊBˆ[[™[™ÖÙš[[˜[YWBˆXœÙ[Ü]Ë˜Y
š[[˜[YJBˆ[]Y
ÏHBˆœ™YY
ÏH\ØÜš\Ü–ÉØ]\É×Bˆ›Üˆ›Û\ˆ[ˆ
\™XİÜK\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊN‚ˆ\™XİÜWÙ™HÜË›Ü[Š›Û\‹ÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–JBˆN‚ˆÜË™œŞ[˜Ê\™XİÜWÙ™
Bˆš[˜[N‚ˆÜË˜ÛÜÙJ\™XİÜWÙ™
Bˆ™[˜ÙJ
Bˆœ™YWØY\ˆH\Ú×Ùœ™YWØ]\Ê
Bˆ™]\›ˆÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	ØÚ[˜KY˜Z[Y]Ú]™\ÜË\[™K]ŒIË	Ü\ÙIÎˆ	ØY\‹Yš\œİXXØÙ\[˜ÙIË	ØÛÛ\]Y	ÎˆYKˆ	Ü[[YTÚIÎˆ™Y™\™[˜ÙVÉÜ[[YTÚI×K	ÙÙ[™\˜][Û’Y	Îˆ™Y™\™[˜ÙVÉÙÙ[™\˜][Û’Y	×Kˆ	İ\™Ù][™^	Îˆ\™Ù]Ú[™^	İ\™Ù]˜Z[Y][\	ÎˆXİ
\™Ù]
K	ÙX\›Y\[Ñš[\ĞXœÙ[	Îˆˆ	Ùš[\Ñ[]Y	Îˆ[]Y	Ùœ™YY]\ÉÎˆœ™YY	Ø[™XYPXœÙ[š[\ÉÎˆXœÙ[ˆ	Ù\ÚÑœ™YP]\Ğ™Y›Ü™IÎˆœ™YWØ™Y›Ü™K	Ù\ÚÑœ™YP]\ĞY\‰Îˆœ™YWØY\‹ˆ	Ü™]\™YÛÛZ[™\œÉÎˆ	Ú[XYÙ\Ñ[]Y	Îˆ	Ù\™XİÜšY\Ñ[]Y	Îˆˆ	Üš]˜]QÙ[™\˜][Û‘[]\ÉÎˆ	ØXØÙ\Yİ]UÜš]\ÉÎˆ	Ú[[İ]UÜš]\ÉÎˆBˆš[˜[N‚ˆÜË˜ÛÜÙJØÚÊB‚‚˜Û\ÜÈ™\ÛÛ™Y˜Z[Y\ØYÛX[\‚ˆˆˆ“Û™Hš^Y™\ÛÛ™YŒ›Û˜XÚÈ\›Z]ÈZYÚØØ[[È[›[šÜË‚‚ˆ™\\˜][ÛˆÙX[È]™\HÚ]™\ÜËÜ™[XZ[š[™Ë]\™Ù]\Ú[™\ˆH[[YBˆ›ØÚËˆXXÚİXœÙ\]Y[™\]Y\İØ\œšY\Èœ™\ÚH™XY‘QÈİ]H[™X\ÙNÂˆHÛÛ›Û\ˆØ[››İ™\]Y\İ[ˆ\˜š]˜\H]\™Ù]Üˆ[›[šÈÜ™\‹‚ˆ\ØÛÛ›™Xİ[™È™[X\Ù\ÈÛ›H\È›ØÚËÚ]›ÈX›XØ][Û‹\İ]HÜš]\Ë‚ˆˆˆ‚ˆYˆ×Ú[š]×ÊÙ[‹]]Üš]JN‚ˆÙ[‹›ØÚÈH›Û™BˆÙ[‹™š[š\ÚYH˜[ÙBˆÙ[‹›™^Ú[™^HÙ[‹™[]YHÙ[‹›ÙÚXØ[Ø]\ÈHˆÙ[‹˜]]Üš]HHÛÜK™Y\ÛÜJ]]Üš]JBˆÙ[‹˜ÚXÚ×Ø]]Üš]J]]Üš]JBˆÙ[‹›ØÚÈH™]\ÙWÛØÚÊ
BˆN‚ˆÙ[‹œ™\\™J
Bˆ^Ù\˜\ÙQ^Ù\[Û‚ˆÙ[‹˜ÛÜÙJ
Bˆ˜Z\ÙB‚ˆYˆÚXÚ×Ø]]Üš]JÙ[‹]]Üš]JN‚ˆ™YY
\Ú[œİ[˜ÙJ]]Üš]KXİ
H[™Ù]
]]Üš]JHOHÉÜX›XØ][Û”İ]IË	ÛX\ÙIßK	Ü™\ÛÛ™YØ]]Üš]IÊBˆ™YY
]]Üš]HOHÙ[‹˜]]Üš]K	Ü™\ÛÛ™YØ]]Üš]WØÚ[™ÙY	ÊBˆšY]ÈH]]Üš]VÉÜX›XØ][Û”İ]I×Bˆ™YY
\Ú[œİ[˜ÙJšY]ËXİ
H[™Ù]
šY]ÊHOHÉØXØÙ\Y	Ë	Ú[[	ßK	Ü™\ÛÛ™YÜİ]IÊBˆ›ÜˆØœÙ\˜][Ûˆ[ˆ

šY]Ë˜[Y\Ê
K]]Üš]VÉÛX\ÙI×JN‚ˆ™YY
\Ú[œİ[˜ÙJØœÙ\˜][Û‹Xİ
H[™Ù]
ØœÙ\˜][ÛŠHOHÉÙ›İ[™	Ë	Ù]YÉË	ÜÚLM‰Ë	İ˜[YIßK	Ü™\ÛÛ™YÛØœÙ\˜][Û‰ÊBˆİ]HHÚXÚÙYÛØœÙ\˜][ÛŠšY]ÖÉØXØÙ\Y	×JBˆ™YY
Ù]
İ]JHOHÉİ™\œÚ[Û‰Ë	ÚÚ[™	Ë	ÛX\šÙ]	Ë	Ü™]š\Ú[Û‰Ë	Øİ\œ™[	Ë	Ü›Û˜XÚÉË	ØÛÛ[Z]	Ë	Ü[™[™ÉßBˆ[™İ]VÉİ™\œÚ[Û‰×HOHH[™İ]VÉÚÚ[™	×HOH	ØÚ[˜KXXØÙ\Y\İ]K]ŒIÈ[™İ]VÉÛX\šÙ]	×HOH	ØÚ[˜IÂˆ[™\Jİ]VÉÜ™]š\Ú[Û‰×JH\È[[™İ]VÉÜ™]š\Ú[Û‰×Hˆˆ[™[
İ]VÚÙ^WH\È›Û™H›ÜˆÙ^H[ˆ
	Øİ\œ™[	Ë	Ü›Û˜XÚÉË	ØÛÛ[Z]	Ë	Ü[™[™ÉÊJK	Ü™\ÛÛ™YÙ[\WÜİ]IÊBˆ[[HÚXÚÙYÛØœÙ\˜][ÛŠšY]ÖÉÚ[[	×JBˆ\™Ù]H‘TÓÓ‘QĞÓPS•TÕÒU‘TÔÂˆ™YY
Ù]
[[
HOHÉİ™\œÚ[Û‰Ë	ÚÚ[™	Ë	ÛX\šÙ]	Ë	Ü™]š\Ú[Û‰Ë	Û›Û˜ÙIË	ÛİÛ™\‰Ë	ØÜ™X]Y]	Ë	ØØ[™Y]IË	Ü™]š[İ\ÉË	Üİ]\ÉË	Ü™\ÛÛ][Û‰ßBˆ[™[[Éİ™\œÚ[Û‰×HOHH[™[[ÉÚÚ[™	×HOH	ØÚ[˜K\X›XØ][Û‹Z[[]ŒIÈ[™[[ÉÛX\šÙ]	×HOH	ØÚ[˜IÂˆ[™\J[[ÉÜ™]š\Ú[Û‰×JH\È[[™[[ÉÜ™]š\Ú[Û‰×Hˆ[™[[ÉÛ›Û˜ÙI×HOH\™Ù]ÉÛ›Û˜ÙI×Bˆ[™[[ÉÜİ]\É×HOH	ØX›ÜY	Ë	Ü™\ÛÛ™YÚ[[	ÊBˆ™]š[İ\ÈHÚXÚÙYÛØœÙ\˜][ÛŠ[[ÉÜ™]š[İ\É×K[İ×ØXœÙ[UYJBˆYˆ™]š[İ\È\È›İ›Û™N‚ˆ™YY
Ù]
™]š[İ\ÊHOHÙ]
İ]JH[™[
™]š[İ\ÖÚÙ^WHOHİ]VÚÙ^WH›ÜˆÙ^H[ˆİ]HYˆÙ^HOH	Ü™]š\Ú[Û‰ÊBˆ[™\J™]š[İ\ÖÉÜ™]š\Ú[Û‰×JH\È[[™™]š[İ\ÖÉÜ™]š\Ú[Û‰×Hˆ	Ü™\ÛÛ™YÜ™]š[İ\ÉÊBˆ™YY
İ]VÉÜ™]š\Ú[Û‰×HOH
™]š[İ\ÖÉÜ™]š\Ú[Û‰×HYˆ™]š[İ\È[ÙH
H
È‹	Ü™\ÛÛ™YÜ™]š\Ú[Û‰ÊBˆØ[™Y]HH[[ÉØØ[™Y]I×Bˆš[™[™ÜÈHÉÜ[[YTÚIÎˆ	Ü[[YTÚIË	ÜšXÚ[™Ô[[YTÚIÎˆ	ÜšXÚ[™Ô[[YTÚIË	ÙÙ[™\˜][Û’Y	Îˆ	ÙÙ[™\˜][Û’Y	Ëˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Îˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ë	Ü™XÙZ\ÚLM‰Îˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Ëˆ	Ú[XYÙRY	Îˆ	Ú[XYÙRY	ßBˆ™YY
\Ú[œİ[˜ÙJØ[™Y]KXİ
H[™Ù]
Ø[™Y]JHOHÉÛX\šÙ]	Ë	ÙÙ[™\˜][Û’Y	Ë	ÛİÛ™\‰Ë	Ü™XÙZ\ÚLM‰Ë	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰Ëˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ë	ÜÛİ\˜ÙPİ\œÛÜ‰Ë	ÜÛİ\˜ÙSØœÙ\™Y]	Ë	Ü[[YTÚIË	ÜšXÚ[™Ô[[YTÚIË	Ú[XYÙRY	ßBˆ[™Ø[™Y]VÉÛX\šÙ]	×HOH	ØÚ[˜IÈ[™[
Ø[™Y]VÚÙ^WHOH\™Ù]İ˜[YWH›ÜˆÙ^K˜[YH[ˆš[™[™ÜËš][\Ê
JK	Ü™\ÛÛ™YØØ[™Y]IÊBˆ™\ÛÛ][ÛˆH[[ÉÜ™\ÛÛ][Û‰×Bˆ™YY
\Ú[œİ[˜ÙJ™\ÛÛ][Û‹Xİ
H[™Ù]
™\ÛÛ][ÛŠHOHÉÚÚ[™	Ë	Ø]	Ë	ØXØÙ\YUYÉË	ØXØÙ\YÚLM‰Ë	ÚÜİ™XÙZ\ÚLM‰Ë	Ü›Û˜XÚÔ›ÛÙ‰ßBˆ[™™\ÛÛ][Û–ÉÚÚ[™	×HOH	Ü›ÛYØ˜XÚÉÈ[™™\ÛÛ][Û–ÉÚÜİ™XÙZ\ÚLM‰×H\È›Û™Bˆ[™™\ÛÛ][Û–ÉØXØÙ\YUYÉ×HOHšY]ÖÉØXØÙ\Y	×VÉÙ]YÉ×H[™™\ÛÛ][Û–ÉØXØÙ\YÚLM‰×HOHšY]ÖÉØXØÙ\Y	×VÉÜÚLM‰×Kˆ	Ü™\ÛÛ™YÜ™\ÛÛ][Û‰ÊBˆ›ÛÙˆH™\ÛÛ][Û–ÉÜ›Û˜XÚÔ›ÛÙ‰×Bˆ™YY
\Ú[œİ[˜ÙJ›ÛÙ‹Xİ
H[™Ù]
›ÛÙŠHOHÉÚÚ[™	Ë	ÚÜİ›Û˜XÚĞ˜\ÙM	Ë	ÚÜİ›Û˜XÚÔÚLM‰ßBˆ[™›ÛÙ–ÉÚÚ[™	×HOH	ØÚ[˜K\›Û˜XÚË\›ÛÙ‹]ŒIÈ[™›ÛÙ–ÉÚÜİ›Û˜XÚÔÚLM‰×HOH\™Ù]ÉÜ›Û˜XÚÔÚLM‰×K	Ü™\ÛÛ™YÜ›Û˜XÚ×Ü›ÛÙ‰ÊBˆ˜]Ë›Û˜XÚÈHXÛÙWÜ™\Ü
›ÛÙ–ÉÚÜİ›Û˜XÚĞ˜\ÙM	×JBˆ™YY
ÚJ˜]ÊHOH\™Ù]ÉÜ›Û˜XÚÔÚLM‰×H[™›Û˜XÚË™Ù]
	İ™\œÚ[Û‰ÊHOHH[™›Û˜XÚË™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜KZÜİ\›Û˜XÚË]ŒIÂˆ[™›Û˜XÚË™Ù]
	Û›Û˜ÙIÊHOH[[ÉÛ›Û˜ÙI×H[™›Û˜XÚË™Ù]
	Ü™[X\ÙIÊHOH\™Ù]ÉÜ[[YTÚI×Bˆ[™[
›Û˜XÚË™Ù]
˜[YJHOHØ[™Y]VÚÙ^WH›ÜˆÙ^K˜[YH[ˆš[™[™ÜËš][\Ê
HYˆÙ^HOH	Ü[[YTÚIÊBˆ[™›Û˜XÚË™Ù]
	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰ÊHOHØ[™Y]VÉÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰×Bˆ[™›Û˜XÚË™Ù]
	Ü™]š[İ\ĞXØÙ\YUYÉÊHOH[[ÉÜ™]š[İ\É×VÉÙ]YÉ×Bˆ[™›Û˜XÚË™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ÊHOH[[ÉÜ™]š[İ\É×VÉÜÚLM‰×Bˆ[™›Û˜XÚË™Ù]
	Ü™]Z[™Y[[YTÚIÊHOH‘URS‘Q[™›Û˜XÚË™Ù]
	Ü™]Z[™Y[›š[™ÉÊH\ÈYBˆ[™›Û˜XÚË™Ù]
	Ú[™Ü™\ÜÔ™\İÜ™Y	ÊH\ÈYH[™›Û˜XÚË™Ù]
	ØØ[™Y]T™[[İ™Y	ÊH\ÈYK	Ü™\ÛÛ™YÜ›Û˜XÚ×Øš[™[™ÉÊBˆX\ÙHHÚXÚÙYÛØœÙ\˜][ÛŠ]]Üš]VÉÛX\ÙI×JBˆ™YY
Ù]
X\ÙJHOHÉİ™\œÚ[Û‰Ë	ÚÚ[™	Ë	ÛX\šÙ]	Ë	Ù\ØÚ	Ë	ÛİÛ™\‰Ë	Û›Û˜ÙIË	Üİ]\ÉË	ØXÜ]Z\™Y]	Ë	Ù^\™\Ğ]	Ë	Ü™[X\ÙY]	ßBˆ[™X\ÙVÉİ™\œÚ[Û‰×HOHH[™X\ÙVÉÚÚ[™	×HOH	ØÚ[˜K[X\šÙ][X\ÙK]ŒIÈ[™X\ÙVÉÛX\šÙ]	×HOH	ØÚ[˜IÂˆ[™\JX\ÙVÉÙ\ØÚ	×JH\È[[™X\ÙVÉÙ\ØÚ	×Hˆ[™X\ÙVÉÜİ]\É×HOH	Ú[	È[™X\ÙVÉÜ™[X\ÙY]	×H\È›Û™Bˆ[™\Ú[œİ[˜ÙJX\ÙVÉÛ›Û˜ÙI×KİŠH[™™K™[X]Ú
‰ÖØKYŒNW^ÌÌŸIËX\ÙVÉÛ›Û˜ÙI×JBˆ[™X\ÙVÉÛ›Û˜ÙI×H›İ[ˆÜ›İÖÉÛ›Û˜ÙI×H›Üˆ›İÈ[ˆ

”‘TÓÓ‘QĞÓPS•TÕT‘ÑUË‘TÓÓ‘QĞÓPS•TÕÒU‘TÔÊ_K	Ü™\ÛÛ™YÛX\ÙIÊBˆ›Üˆ[œİ[[ˆ
X\ÙVÉØXÜ]Z\™Y]	×KX\ÙVÉÙ^\™\Ğ]	×JN‚ˆ™YY
\Ú[œİ[˜ÙJ[œİ[İŠH[™™K™[X]Ú
‰×ÍKWW——
Î——ÌKŸJOÖ‰Ë[œİ[
K	Ü™\ÛÛ™YÛX\ÙIÊBˆXÜ]Z\™YH]][YK™]][YK™œ›ÛZ\ÛÙ›Ü›X]
X\ÙVÉØXÜ]Z\™Y]	×Kœ™\XÙJ	Ö‰Ë	ÊÌŒ	ÊJK[Y\İ[\

BˆÙ[‹™XY[™HH]][YK™]][YK™œ›ÛZ\ÛÙ›Ü›X]
X\ÙVÉÙ^\™\Ğ]	×Kœ™\XÙJ	Ö‰Ë	ÊÌŒ	ÊJK[Y\İ[\

Bˆ™YY
XÜ]Z\™YH[YK[YJ
HÙ[‹™XY[™HHXÜ]Z\™Y
Èˆ
ˆŒ
ˆŒ	Ü™\ÛÛ™YÛX\ÙWÙ^\™Y	ÊB‚ˆİ]XÛY]ÙˆYˆ\™XİÜWÚY[]J›Û\ŠN‚ˆš]˜]WÙ\™XİÜJ›Û\ŠBˆ[™›ÈH›Û\‹œİ]

Bˆ™]\›ˆ[™›ËœİÙ]‹[™›ËœİÚ[›Ë[™›ËœİÛ[ÙK[™›ËœİİZY‚ˆİ]XÛY]ÙˆYˆØØ][ÛŠ\™XİÜK˜[YJN‚ˆ™]\›ˆ
\™XİÜHYˆ˜[YH[ˆÉÚ[XYÙK\‰Ë	Ü™YØÛİY\\™›Ü›X[˜ÙKYØ]KœIË	ØXØÙ\Y\ÜYYX˜\Ù[[™KšœÛÛ‰Ë	ØXØÙ\[˜ÙKšœÛÛ‰ßBˆ[ÙH\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊHÈ˜[YB‚ˆİ]XÛY]ÙˆYˆ\Ú×Ùœ™YWØ]\Ê
N‚ˆ\ÚÈHÜËœİ]™œÊTÑJBˆ˜[YHH\ÚË™—Ø˜]˜Z[
ˆ\ÚË™—ÙœœÚ^™Bˆ™YY
\J˜[YJH\È[[™H˜[YHHLÌNNLMÍNLK	Ü™\ÛÛ™YÙ\Ú×ØØ\XÚ]IÊBˆ™]\›ˆ˜[YB‚ˆYˆ™\\™JÙ[ŠN‚ˆÙ[‹˜İ]ËÙ[‹™\™XİÜšY\ËÙ[‹œ›ÛÙœËÙ[‹šÙ\Ù[‹œ[™[™ËÙ[‹˜XœÙ[H×KßKßKßKßKÙ]

BˆÈHš[™[X\ÈÙˆÛÜØ]ØÙ[˜KÛÜÜˆÈİ[ÛÛZ[œÈH›İXİYˆÈİ]È]™[ˆİYÚ]ÈÛİ\˜ÙH]\Èİ]ÚYHTÑKˆ[˜Ù\İÜœÈ™YYÛ›BˆÈİX›H\™XİÜHY[]Y\ÎÈ^H™YY›İ]™Hš]˜]H\›Z\ÜÚ[ÛœË‚ˆÙ[‹›[İ[Ø[˜Ù\İÜœÈHßBˆ›Üˆ›Û\ˆ[ˆTÑKœ\™[Î‚ˆ[™›ÈH›Û\‹œİ]

Bˆ™YY
İ]”×ÒTÑTŠ[™›ËœİÛ[ÙJK	Ü™\ÛÛ™YÙ\™XİÜWØÚ[™ÙY	ÊBˆÙ[‹›[İ[Ø[˜Ù\İÜœÖÙ›Û\—HH
[™›ËœİÙ]‹[™›ËœİÚ[›ÊBˆ›Üˆš[™[™È[ˆ
‘TÓÓ‘QĞÓPS•TÕÒU‘TÔË
”‘TÓÓ‘QĞÓPS•TÕT‘ÑUÊN‚ˆ\™XİÜHHTÑHÈš[™[™ÖÉÜ[[YTÚI×HÈ	ØÚ[˜K[™^	ÈÈš[™[™ÖÉÛ›Û˜ÙI×Bˆ›Üˆ›Û\ˆ[ˆ
TÑK\™XİÜKœ\™[œ\™[\™XİÜKœ\™[\™XİÜK\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊN‚ˆY[]HHÙ[‹™\™XİÜWÚY[]J›Û\ŠBˆ™YY
›Û\ˆ›İ[ˆÙ[‹™\™XİÜšY\ÈÜˆÙ[‹™\™XİÜšY\ÖÙ›Û\—HOHY[]K	Ü™\ÛÛ™YÙ\™XİÜWØÚ[™ÙY	ÊBˆÙ[‹™\™XİÜšY\ÖÙ›Û\—HHY[]Bˆ[‹[—Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊBˆ›Û˜XÚË›Û˜XÚ×Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊBˆ™YY
ÚJ[—Ü˜]ÊHOHš[™[™ÖÉÜ[”ÚLM‰×H[™ÚJ›Û˜XÚ×Ü˜]ÊHOHš[™[™ÖÉÜ›Û˜XÚÔÚLM‰×K	Ü™\ÛÛ™YÜ›ÛÙ—Ú\Ú	ÊBˆ˜[Y]WÜ[Š[ŠBˆ™YY
›İÙ[™\˜][Û—İ\]J[ŠH[™[
[‹™Ù]
Ù^JHOH˜[YH›ÜˆÙ^K˜[YH[ˆš[™[™Ëš][\Ê
BˆYˆÙ^H›İ[ˆ
	Ü[”ÚLM‰Ë	Ü›Û˜XÚÔÚLM‰ÊJK	Ü™\ÛÛ™YÜ[‰ÊBˆ›Û˜XÚ×Øš[™[™ÜÈHÉÛ›Û˜ÙIÎˆ	Û›Û˜ÙIË	Ü™[X\ÙIÎˆ	Ü[[YTÚIË	ÜšXÚ[™Ô[[YTÚIÎˆ	ÜšXÚ[™Ô[[YTÚIËˆ	ÙÙ[™\˜][Û’Y	Îˆ	ÙÙ[™\˜][Û’Y	Ë	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Îˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ëˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Îˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Ë	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰Îˆ	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰Ëˆ	Ú[XYÙRY	Îˆ	Ú[XYÙRY	Ë	Ü™]š[İ\ĞXØÙ\YUYÉÎˆ	Ü™]š[İ\ĞXØÙ\YUYÉË	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰Îˆ	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ßBˆ™YY
›Û˜XÚË™Ù]
	İ™\œÚ[Û‰ÊHOHH[™›Û˜XÚË™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜KZÜİ\›Û˜XÚË]ŒIÂˆ[™[
›Û˜XÚË™Ù]
Y
HOH[‹™Ù]
šYÚ
H›ÜˆYšYÚ[ˆ›Û˜XÚ×Øš[™[™ÜËš][\Ê
JBˆ[™›Û˜XÚË™Ù]
	Ü™]Z[™Y[[YTÚIÊHOH‘URS‘Q[™›Û˜XÚË™Ù]
	Ü™]Z[™Y[›š[™ÉÊH\ÈYBˆ[™›Û˜XÚË™Ù]
	ØØ[™Y]T™[[İ™Y	ÊH\ÈYH[™›Û˜XÚË™Ù]
	Ú[™Ü™\ÜÔ™\İÜ™Y	ÊH\ÈYBˆ[™™K™[X]Ú
‰ÖØKYŒNW^ÍIË›Û˜XÚË™Ù]
	Ü™]Z[™YÛÛZ[™\’Y	Ë	ÉÊJBˆ[™™K™[X]Ú
‰ÜÚLM–ØKYŒNW^ÍIË›Û˜XÚË™Ù]
	Ü™]Z[™Y[XYÙRY	Ë	ÉÊJK	Ü™\ÛÛ™YÜ›Û˜XÚÉÊBˆ›Üˆ˜[YK˜]È[ˆ

	ÔS‹šœÛÛ‰Ë[—Ü˜]ÊK
	Ô“ÓQĞPÒËšœÛÛ‰Ë›Û˜XÚ×Ü˜]ÊJN‚ˆÙ[‹œ›ÛÙœÖÙ\™XİÜHÈ˜[YWHH
™]\ÙWÙš[WÚY[]J\™XİÜHÈ˜[YJK˜]ÊBˆÙ[‹˜İ]Ë˜\[™

\™XİÜK[‹›Û˜XÚÊJBˆšY]ÈHÙ[‹˜]]Üš]VÉÜX›XØ][Û”İ]I×BˆÚ]™\Ü×Ü[ˆHÙ[‹˜İ]ÖÌVÌWBˆ[[HšY]ÖÉÚ[[	×VÉİ˜[YI×Bˆ›ÜˆË[‹È[ˆÙ[‹˜İ]Î‚ˆ™YY
[–ÉÜ™]š[İ\ĞXØÙ\YUYÉ×HOH[[ÉÜ™]š[İ\É×VÉÙ]YÉ×H[™ˆ[–ÉÜ™]š[İ\ĞXØÙ\Yİ]TÚLM‰×HOH[[ÉÜ™]š[İ\É×VÉÜÚLM‰×K	Ü™\ÛÛ™YİÚ]™\Ü×Ü™YXÙ\ÜÛÜ‰ÊBˆ™YY
Ù[‹œ›ÛÙœÖÜÙ[‹˜İ]ÖÌVÌHÈ	Ô“ÓQĞPÒËšœÛÛ‰×VÌWHOBˆ˜\ÙM˜XÛÙJ[[ÉÜ™\ÛÛ][Û‰×VÉÜ›Û˜XÚÔ›ÛÙ‰×VÉÚÜİ›Û˜XÚĞ˜\ÙM	×JK	Ü™\ÛÛ™YÛØØ[Ü›Û˜XÚÉÊBˆ™YY
[
[–ÉÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰×HOHÚ]™\Ü×Ü[–ÉÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰×H›ÜˆË[‹È[ˆÙ[‹˜İ]ÊBˆ[™[[ÉØØ[™Y]I×VÉÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰×HOHÚ]™\Ü×Ü[–ÉÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰×K	Ü™\ÛÛ™YÜÛİ\˜ÙWØš[™[™ÉÊBˆÙ[™\˜][Û—Ü™Y™\™[˜ÙJÊŠš[[ÉØØ[™Y]I×K	Ü[[YTÚIÎˆ‘TÓÓ‘QĞÓPS•TÕÒU‘TÔÖÉÜ[[YTÚI×_K‘TÓÓ‘QĞÓPS•TÕÒU‘TÔÖÉÛ›Û˜ÙI×JBˆ™]Z[™YÜ™XÙZ\HÙ[‹˜İ]ÖÌVÌ—Bˆ™Yİ[\ŠÓÓ‘’QËL
ˆL
BˆÙ[‹š[™Ü™\ÜÈHÓÓ‘’QËœ™XYØ]\Ê
Bˆ™]Z[™YHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È™]Z[™YÜ™XÙZ\ÉÜ™]Z[™YÛÛZ[™\’Y	×H
È	ËÚœÛÛ‰ÊBˆ™]Z[™YÙ[ˆH[—ÛX\
™]Z[™Y
Bˆ™YY
™]Z[™YÉÒY	×HOH™]Z[™YÜ™XÙZ\ÉÜ™]Z[™YÛÛZ[™\’Y	×H[™™]Z[™YÉÒ[XYÙI×HOH™]Z[™YÜ™XÙZ\ÉÜ™]Z[™Y[XYÙRY	×Bˆ[™™]Z[™YÉÔİ]I×VÉÔ[›š[™É×H\ÈYH[™™]Z[™YÙ[‹™Ù]
	ĞU•ĞÑSWÔ‘SPTÑWÔÒIÊHOH‘URS‘Qˆ[™™]Z[™YÙ[‹™Ù]
	ĞU•ĞÑSWĞĞSÕSUSÓ—Õ‘T”ÒSÓ‰ÊHOHĞSÕSUSÓ‚ˆ[™[JİŠš[™[™Ë™Ù]
	ÒÜİÜ	Ë	ÉÊJHOHİŠ˜XÚÙ[™
Ù[‹š[™Ü™\ÜÊJH›ÜˆÜÈ[‚ˆ
™]Z[™Y™Ù]
	ÒÜİÛÛ™šYÉËßJK™Ù]
	ÔÜš[™[™ÜÉÊHÜˆßJK˜[Y\Ê
H›Üˆš[™[™È[ˆÜÊK	Ü™\ÛÛ™YÜ™]Z[™Y	ÊBˆÙ[‹œ™]Z[™YÚYÙ[‹œ™]Z[™YÚY[]HH™]Z[™YÉÒY	×K›İXİYÚY[]J™]Z[™Y
Bˆ™YY
[
›Û˜XÚÖÉÜ™]Z[™YÛÛZ[™\’Y	×HOH™]Z[™YÉÒY	×H[™›Û˜XÚÖÉÜ™]Z[™Y[XYÙRY	×HOH™]Z[™YÉÒ[XYÙI×Bˆ›ÜˆËË›Û˜XÚÈ[ˆÙ[‹˜İ]ÊK	Ü™\ÛÛ™YÜ™]Z[™YÜ›ÛÙœÉÊBˆÙ[‹›Ü™\™YÙš[\ÈH×Bˆ›Üˆ[™^
\™XİÜK[‹ÊH[ˆ[[Y\˜]JÙ[‹˜İ]ÊN‚ˆ\ØÜš\ÜœÈHÜ›İÖÉÛ˜[YI×Nˆ›İÈ›Üˆ›İÈ[ˆ[–ÉÙš[\É×_BˆYˆ[™^‚ˆ™YY
İ[J\ØÜš\ÜœÖÛ˜[YWVÉØ]\É×H›Üˆ˜[YH[ˆRSQÕTĞQĞ•S×Ñ’STÊHOH‘TÓÓ‘QĞÓPS•TĞ•S×Ğ–UTÖÚ[™^HWKˆ	Ü™\ÛÛ™YØ[×Ø]\ÉÊBˆÙ[‹›Ü™\™YÙš[\Ë™^[™

Ù[‹›ØØ][ÛŠ\™XİÜK˜[YJK\ØÜš\ÜœÖÛ˜[YWJH›Üˆ˜[YH[ˆRSQÕTĞQĞ•S×Ñ’STÊBˆ›Üˆ\ØÜš\Üˆ[ˆ[–ÉÙš[\É×N‚ˆš[[˜[YHHÙ[‹›ØØ][ÛŠ\™XİÜK\ØÜš\Ü–ÉÛ˜[YI×JBˆ\™Ù]H[™^ˆ[™\ØÜš\Ü–ÉÛ˜[YI×H[ˆRSQÕTĞQĞ•S×Ñ’STÂˆN‚ˆY[]HH™]\ÙWÙš[WÚY[]Jš[[˜[YJBˆ^Ù\š[S›İ›İ[™\œ›Ü‚ˆ™YY
\™Ù]	Ü™\ÛÛ™YÜ›İXİYÛZ\ÜÚ[™ÉÊBˆÙ[‹˜XœÙ[˜Y
š[[˜[YJBˆÛÛ[YBˆ™YY
Y[]VÌ—HOH\ØÜš\Ü–ÉØ]\É×K	Ü™\ÛÛ™YÙš[WÜÚ^™IÊBˆ
Ù[‹œ[™[™ÈYˆ\™Ù][ÙHÙ[‹šÙ\
VÙš[[˜[YWHH
Y[]K\ØÜš\ÜŠBˆÙ[‹š[š]X[ØXœÙ[H[ŠÙ[‹˜XœÙ[
BˆÙ[‹˜XœÙ[Ø]\ÈHİ[J\ØÜš\Ü–ÉØ]\É×H›Üˆš[[˜[YK\ØÜš\Üˆ[ˆÙ[‹›Ü™\™YÙš[\ÈYˆš[[˜[YH[ˆÙ[‹˜XœÙ[
BˆÙ[‹™™[˜ÙJ
BˆÈ\Ú[LHÚ]™\ÜÈš[\È[™[İ\š]š[™È\™Ù]š[\È™Y›Ü™HBˆÈš\œİ[›[šËˆİXœÙ\]Y[™[˜Ù\È™\Ù\™HZ\ˆ[›ÙKİ[YHY[]Y\Ë‚ˆ›Üˆš[\È[ˆ
Ù[‹šÙ\Ù[‹œ[™[™ÊN‚ˆ›Üˆš[[˜[YK
Y[]K\ØÜš\ÜŠH[ˆš[\Ëš][\Ê
N‚ˆÙ[‹™™[˜ÙJ
Bˆ™YY
š[WÜÚJš[[˜[YJHOH\ØÜš\Ü–ÉÜÚLM‰×H[™™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	Ü™\ÛÛ™YÙš[WÚ\Ú	ÊBˆÙ[‹™™[˜ÙJ
BˆÙ[‹™œ™YWØ™Y›Ü™HHÙ[‹™\Ú×Ùœ™YWØ]\Ê
B‚ˆYˆ™[˜ÙJÙ[ŠN‚ˆÙ[‹˜ÚXÚ×Ø]]Üš]JÙ[‹˜]]Üš]JBˆ™Yİ[\ŠÓÓ‘’QËL
ˆL
Bˆ™YY
ÓÓ‘’QËœ™XYØ]\Ê
HOHÙ[‹š[™Ü™\ÜË	Ú[™Ü™\Ü×ØÚ[™ÙY	ÊBˆ™YY
›İXİYÚY[]JØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
ÈÙ[‹œ™]Z[™YÚY
È	ËÚœÛÛ‰ÊJHOHÙ[‹œ™]Z[™YÚY[]K	Ü™\ÛÛ™YÜ™]Z[™YØÚ[™ÙY	ÊBˆX[
˜XÚÙ[™
Ù[‹š[™Ü™\ÜÊK‘URS‘Q
Bˆ›Üˆ\™XİÜK^XİY[ˆÙ[‹™\™XİÜšY\Ëš][\Ê
N‚ˆ™YY
Ù[‹™\™XİÜWÚY[]J\™XİÜJHOH^XİY	Ü™\ÛÛ™YÙ\™XİÜWØÚ[™ÙY	ÊBˆ›Üˆ\™XİÜK^XİY[ˆÙ[‹›[İ[Ø[˜Ù\İÜœËš][\Ê
N‚ˆ[™›ÈH\™XİÜKœİ]

Bˆ™YY
İ]”×ÒTÑTŠ[™›ËœİÛ[ÙJH[™
[™›ËœİÙ]‹[™›ËœİÚ[›ÊHOH^XİY	Ü™\ÛÛ™YÙ\™XİÜWØÚ[™ÙY	ÊBˆY[]Y\ÈH×Bˆ›Üˆš[[˜[YK
Y[]K˜]ÊH[ˆÙ[‹œ›ÛÙœËš][\Ê
N‚ˆ™YY
™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]H[™XYÛ›ÜÚ\×ÚœÛÛŠš[[˜[YJVÌWHOH˜]Ë	Ü™\ÛÛ™YÜ›ÛÙ—ØÚ[™ÙY	ÊBˆY[]Y\Ë˜\[™
Y[]VÎŒ—JBˆ›Üˆš[\È[ˆ
Ù[‹šÙ\Ù[‹œ[™[™ÊN‚ˆ›Üˆš[[˜[YK
Y[]KÊH[ˆš[\Ëš][\Ê
N‚ˆ™YY
™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	Ü™\ÛÛ™YÙš[WØÚ[™ÙY	ÊBˆY[]Y\Ë˜\[™
Y[]VÎŒ—JBˆ™YY
[ŠY[]Y\ÊHOH[ŠÙ]
Y[]Y\ÊJK	Ü™\ÛÛ™YÚ[›ÙWØ[X\ÉÊBˆ™YY
[
›İÜËœ]›^\İÊš[[˜[YJH›Üˆš[[˜[YH[ˆÙ[‹˜XœÙ[
K	Ü™\ÛÛ™YÙš[WØ\X\™Y	ÊBˆ›Üˆ\™XİÜKËÈ[ˆÙ[‹˜İ]Î‚ˆ™YY
›İÜËœ]›^\İÊ\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰ÊH[™›İÜËœ]›^\İÊ\™XİÜHÈ	ĞPĞÑTQœ[™[™ÉÊK	Ü™\ÛÛ™YØXØÙ\YÙš[IÊBˆÚ]™\ÜÈH‘TÓÓ‘QĞÓPS•TÕÒU‘TÔÂˆ[XYÙHHØÚÙ\Š	ÑÑU	Ë	ËÚ[XYÙ\ËÉÈ
ÈÚ]™\ÜÖÉÚ[XYÙRY	×H
È	ËÚœÛÛ‰ÊBˆ™YY
[XYÙK™Ù]
	ÒY	ÊHOHÚ]™\ÜÖÉÚ[XYÙRY	×H[™[XYÙK™Ù]
	ÓÜÉÊHOH	Û[^	È[™[XYÙK™Ù]
	Ğ\˜Ú]Xİ\™IÊHOH	Ø[Y	Âˆ[™[XYÙK™Ù]
	ĞÛÛ™šYÉËßJK™Ù]
	ÓX™[ÉËßJK™Ù]
	ÛÜ™Ë›Ü[˜ÛÛZ[™\œËš[XYÙKœ™]š\Ú[Û‰ÊHOHÚ]™\ÜÖÉÜ[[YTÚI×K	Ü™\ÛÛ™YİÚ]™\Ü×Ú[XYÙIÊBˆ›İÜÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÚœÛÛØ[LIÊBˆ™YY
\Ú[œİ[˜ÙJ›İÜË\İ
H[™[Š›İÜÊHHL	Ü™\ÛÛ™YØÛÛZ[™\œÉÊBˆØÛÜ\ÈHÙ\™XİÜH›Üˆ\™XİÜKËÈ[ˆÙ[‹˜İ]×BˆØÛÜWÚYÈHÜÙ[‹™\™XİÜšY\ÖÜØÛÜWVÎŒ—H›ÜˆØÛÜH[ˆØÛÜ\ßBˆØ]ÚYÚYÈH
Ù]
Y[]Y\ÊHÚY[]VÎŒ—H›ÜˆY[]H[ˆÙ[‹™\™XİÜšY\Ë˜[Y\Ê
_BˆÙ]
Ù[‹›[İ[Ø[˜Ù\İÜœË˜[Y\Ê
JJBˆ›Û˜Ù\ÈHÜ›İÖÉÛ›Û˜ÙI×H›Üˆ›İÈ[ˆ
Ú]™\ÜË
”‘TÓÓ‘QĞÓPS•TÕT‘ÑUÊ_Bˆ›Üˆ][H[ˆ›İÜÎ‚ˆ™YY
\Ú[œİ[˜ÙJ][KXİ
H[™\Ú[œİ[˜ÙJ][K™Ù]
	ÒY	ÊKİŠH[™™K™[X]Ú
‰ÖØKYŒNW^ÍIË][VÉÒY	×JK	Ü™\ÛÛ™YØÛÛZ[™\œÉÊBˆ›İÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È][VÉÒY	×H
È	ËÚœÛÛ‰ÊBˆ™YY
›İË™Ù]
	ĞÛÛ™šYÉËßJK™Ù]
	ÓX™[ÉËßJK™Ù]
	Ø]ØÙ[˜K˜Ú[˜K››Û˜ÙIÊH›İ[ˆ›Û˜Ù\Ë	Ü™\ÛÛ™YØØ[™Y]WÙ^\İÉÊBˆ™YY
\Ú[œİ[˜ÙJ›İË™Ù]
	Ó[İ[ÉÊK\İ
K	Ü™\ÛÛ™YÛ[İ[ÉÊBˆ›Üˆ[İ[[ˆ›İÖÉÓ[İ[É×N‚ˆÛİ\˜ÙHH[İ[™Ù]
	ÔÛİ\˜ÙIÊBˆYˆ›İÛİ\˜ÙN‚ˆÛÛ[YBˆ™YY
\Ú[œİ[˜ÙJÛİ\˜ÙKİŠH[™]
Ûİ\˜ÙJKš\×ØXœÛÛ]J
K	Ü™\ÛÛ™YÛ[İ[Ü]	ÊBˆ[İ[YH]
Ûİ\˜ÙJKœ™\ÛÛ™J
Bˆ™YY
[
[İ[YOHØÛÜH[™[İ[Y›İ[ˆØÛÜKœ\™[È[™ØÛÜH›İ[ˆ[İ[Yœ\™[È›ÜˆØÛÜH[ˆØÛÜ\ÊKˆ	Ü™\ÛÛ™YÙš[\×Û[İ[Y	ÊBˆ[™›ÈH[İ[Yœİ]

Bˆ™YY

[™›ËœİÙ]‹[™›ËœİÚ[›ÊH›İ[ˆØ]ÚYÚYË	Ü™\ÛÛ™YÛ[İ[Ú[›ÙWØ[X\ÉÊBˆ›Üˆ\™[[ˆ[İ[Yœ\™[Î‚ˆ[™›ÈH\™[œİ]

Bˆ™YY

[™›ËœİÙ]‹[™›ËœİÚ[›ÊH›İ[ˆØÛÜWÚYË	Ü™\ÛÛ™YÛ[İ[Ú[›ÙWØ[X\ÉÊBˆ™YY
ÓÓ‘’QËœ™XYØ]\Ê
HOHÙ[‹š[™Ü™\ÜË	Ú[™Ü™\Ü×ØÚ[™ÙY	ÊB‚ˆYˆ™\\™Y
Ù[ŠN‚ˆ™]\›ˆÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	ØÚ[˜K\™\ÛÛ™YXÛX[\\™\\™Y]ŒIË	Ü™\\™Y	ÎˆYKˆ	Û]™T[[YTÚIÎˆ‘URS‘Q	Ü›İXİY˜Z[Y][\	ÎˆXİ
‘TÓÓ‘QĞÓPS•TÕÒU‘TÔÊK	Ü›İXİYš[\Õ™\šYšYY	ÎˆLKˆ	İ\™Ù]˜Z[Y][\ÉÎˆÙXİ
›İÊH›Üˆ›İÈ[ˆ‘TÓÓ‘QĞÓPS•TÕT‘ÑU×Kˆ	İ\™Ù]š[P]\ÉÎˆÙ\ØÜš\Ü–ÉØ]\É×H›ÜˆË\ØÜš\Üˆ[ˆÙ[‹›Ü™\™YÙš[\×Kˆ	Ø[™XYPXœÙ[š[\ÉÎˆÙ[‹š[š]X[ØXœÙ[	Ø[™XYPXœÙ[]\ÉÎˆÙ[‹˜XœÙ[Ø]\ßB‚ˆYˆİ\
Ù[‹\˜[\ÊN‚ˆ™YY
\Ú[œİ[˜ÙJ\˜[\ËXİ
H[™Ù]
\˜[\ÊHOHÉØXİ[Û‰Ë	Ø]]Üš]IË	Ú[™^	ßH[™\˜[\ÖÉØXİ[Û‰×HOH	İ[›[šÉÂˆ[™\J\˜[\ÖÉÚ[™^	×JH\È[[™\˜[\ÖÉÚ[™^	×HOHÙ[‹›™^Ú[™^[™›İÙ[‹™š[š\ÚY	Ü™\ÛÛ™YÜİ\	ÊBˆÙ[‹˜ÚXÚ×Ø]]Üš]J\˜[\ÖÉØ]]Üš]I×JBˆÙ[‹™™[˜ÙJ
Bˆš[[˜[YK\ØÜš\ÜˆHÙ[‹›Ü™\™YÙš[\ÖÜÙ[‹›™^Ú[™^Bˆ[]YHš[[˜[YH[ˆÙ[‹œ[™[™ÂˆYˆ[]Y‚ˆY[]KÈHÙ[‹œ[™[™ÖÙš[[˜[YWBˆ\™[Ù™HÜË›Ü[Šš[[˜[YKœ\™[ÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–HÜË“×Ó“Ñ“ÓÕÈÜË“×ĞÓÑVPÊBˆN‚ˆ\™[HÜË™œİ]
\™[Ù™
Bˆ™YY

\™[œİÙ]‹\™[œİÚ[›ÊHOHÙ[‹™\™XİÜšY\ÖÙš[[˜[YKœ\™[VÎŒ—K	Ü™\ÛÛ™YÙ\™XİÜWØÚ[™ÙY	ÊBˆ[™›ÈHÜËœİ]
š[[˜[YK›˜[YK\—Ù™\\™[Ù™›Ûİ×ÜŞ[[[šÜÏQ˜[ÙJBˆ™YY
İ]”×ÒTÔ‘QÊ[™›ËœİÛ[ÙJH[™[™›ËœİÛ›[šÈOHH[™İ]”×ÒSSÑJ[™›ËœİÛ[ÙJHOHÍˆ[™
[™›ËœİÙ]‹[™›ËœİÚ[›Ë[™›ËœİÜÚ^™K[™›ËœİÛ][YWÛœË[™›ËœİØİ[YWÛœÊHOHY[]K	Ü™\ÛÛ™YÙš[WØÚ[™ÙY	ÊBˆ™YY
[YK[YJ
HÙ[‹™XY[™K	Ü™\ÛÛ™YÛX\ÙWÙ^\™Y	ÊBˆÜË[›[šÊš[[˜[YK›˜[YK\—Ù™\\™[Ù™
BˆÜË™œŞ[˜Ê\™[Ù™
Bˆš[˜[N‚ˆÜË˜ÛÜÙJ\™[Ù™
Bˆ™YY
›İÜËœ]›^\İÊš[[˜[YJK	Ü™\ÛÛ™YÙš[WÜİ[Ü™\Ù[	ÊBˆ[Ù[‹œ[™[™ÖÙš[[˜[YWBˆÙ[‹˜XœÙ[˜Y
š[[˜[YJBˆÙ[‹™[]Y
ÏHBˆÙ[‹›ÙÚXØ[Ø]\È
ÏH\ØÜš\Ü–ÉØ]\É×BˆÙ[‹›™^Ú[™^
ÏHBˆÙ[‹™™[˜ÙJ
Bˆ™]\›ˆÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	ØÚ[˜K\™\ÛÛ™YXÛX[\\İ\]ŒIË	Ú[™^	Îˆ\˜[\ÖÉÚ[™^	×Kˆ	Ù[]Y	Îˆ[]Y	Ø[™XYPXœÙ[	Îˆ›İ[]Y	ÛÙÚXØ[]\Õ[›[šÙY	Îˆ\ØÜš\Ü–ÉØ]\É×HYˆ[]Y[ÙHB‚ˆYˆš[š\Ú
Ù[‹\˜[\ÊN‚ˆ™YY
\Ú[œİ[˜ÙJ\˜[\ËXİ
H[™Ù]
\˜[\ÊHOHÉØXİ[Û‰Ë	Ø]]Üš]IßH[™\˜[\ÖÉØXİ[Û‰×HOH	Ùš[š\Ú	Âˆ[™Ù[‹›™^Ú[™^OH[™›İÙ[‹œ[™[™È[™›İÙ[‹™š[š\ÚY	Ü™\ÛÛ™YÙš[š\Ú	ÊBˆÙ[‹˜ÚXÚ×Ø]]Üš]J\˜[\ÖÉØ]]Üš]I×JBˆÙ[‹™™[˜ÙJ
BˆÈ[ÛÈ\œÚ\İ\™XİÜHY]Y]HY\ˆH™\İ[YY[™XYKXXœÙ[[›[šË‚ˆ›Üˆ\™XİÜKËÈ[ˆÙ[‹˜İ]ÖÌN—N‚ˆ›Üˆ›Û\ˆ[ˆ
\™XİÜK\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊN‚ˆ™HÜË›Ü[Š›Û\‹ÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–HÜË“×Ó“Ñ“ÓÕÈÜË“×ĞÓÑVPÊBˆN‚ˆ[™›ÈHÜË™œİ]
™
Bˆ™YY

[™›ËœİÙ]‹[™›ËœİÚ[›ÊHOHÙ[‹™\™XİÜšY\ÖÙ›Û\—VÎŒ—K	Ü™\ÛÛ™YÙ\™XİÜWØÚ[™ÙY	ÊBˆÜË™œŞ[˜Ê™
Bˆš[˜[N‚ˆÜË˜ÛÜÙJ™
BˆÙ[‹™™[˜ÙJ
BˆÙ[‹™š[š\ÚYHYBˆ™]\›ˆÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	ØÚ[˜K\™\ÛÛ™YY˜Z[Y]\ØY\[™K]ŒIË	Ü\ÙIÎˆ	ØY\‹\™\ÛÛ™Y\›Û˜XÚÉË	ØÛÛ\]Y	ÎˆYKˆ	Û]™T[[YTÚIÎˆ‘URS‘Q	Ü›İXİY˜Z[Y][\	ÎˆXİ
‘TÓÓ‘QĞÓPS•TÕÒU‘TÔÊK	Ü›İXİYš[\Õ™\šYšYY	ÎˆLKˆ	İ\™Ù]˜Z[Y][\ÉÎˆÙXİ
›İÊH›Üˆ›İÈ[ˆ‘TÓÓ‘QĞÓPS•TÕT‘ÑU×Kˆ	Ùš[\Ñ[]Y	ÎˆÙ[‹™[]Y	ÛÙÚXØ[]\Õ[›[šÙY	ÎˆÙ[‹›ÙÚXØ[Ø]\Ëˆ	Ø[™XYPXœÙ[š[\ÉÎˆÙ[‹š[š]X[ØXœÙ[	Ø[™XYPXœÙ[]\ÉÎˆÙ[‹˜XœÙ[Ø]\Ëˆ	Ù\ÚÑœ™YP]\Ğ™Y›Ü™IÎˆÙ[‹™œ™YWØ™Y›Ü™K	Ù\ÚÑœ™YP]\ĞY\‰ÎˆÙ[‹™\Ú×Ùœ™YWØ]\Ê
Kˆ	Ü™]\™YÛÛZ[™\œÉÎˆ	Ú[XYÙ\Ñ[]Y	Îˆ	Ù\™XİÜšY\Ñ[]Y	Îˆˆ	Üš]˜]QÙ[™\˜][Û‘[]\ÉÎˆ	ØXØÙ\Yİ]UÜš]\ÉÎˆ	Ú[[İ]UÜš]\ÉÎˆB‚ˆYˆÛÜÙJÙ[ŠN‚ˆYˆÙ[‹›ØÚÈ\È›İ›Û™N‚ˆÜË˜ÛÜÙJÙ[‹›ØÚÊBˆÙ[‹›ØÚÈH›Û™B‚‚™Yˆ™]\ÙWÙš[WÚY[]Jš[[˜[YJN‚ˆ[™›ÈH™Yİ[\Šš[[˜[YJBˆ™YY
İ]”×ÒSSÑJ[™›ËœİÛ[ÙJHOHÍ	Ü™]\ÙWÙš[WÜ\›Z\ÜÚ[ÛœÉÊBˆ™]\›ˆ
[™›ËœİÙ]‹[™›ËœİÚ[›Ë[™›ËœİÜÚ^™K[™›ËœİÛ][YWÛœË[™›ËœİØİ[YWÛœÊB‚‚™Yˆ™]\ÙWØÛÜWÙš[JÛİ\˜ÙK\™Ù]\ØÜš\Ü‹Y[]JN‚ˆˆˆH™]Èš]˜]H[›ÙK™]™\ˆH\™[šËÚ]™\šYšYYÛİ\˜ÙH[™™XY˜XÚË‚ˆÛ›H\È[›ØØ][Û‰ÜÈ[˜ÛÛ\]H™]Èš[H\È™[[İ™YÛˆHÛÜH˜Z[\™Kˆˆˆ‚ˆ™YY
™]\ÙWÙš[WÚY[]JÛİ\˜ÙJHOHY[]K	Ü™]\ÙWÜÛİ\˜ÙWØÚ[™ÙY	ÊBˆÛİ\˜ÙWÙ™HÜË›Ü[ŠÛİ\˜ÙKÜË“×Ô‘Ó“HÜË“×Ó“Ñ“ÓÕÊBˆ\™Ù]Ù™H›Û™BˆÜ™X]YH˜[ÙBˆN‚ˆÛİ\˜ÙWÜİ]HÜË™œİ]
Ûİ\˜ÙWÙ™
Bˆ™YY

Ûİ\˜ÙWÜİ]œİÙ]‹Ûİ\˜ÙWÜİ]œİÚ[›ËÛİ\˜ÙWÜİ]œİÜÚ^™KˆÛİ\˜ÙWÜİ]œİÛ][YWÛœËÛİ\˜ÙWÜİ]œİØİ[YWÛœÊHOHY[]K	Ü™]\ÙWÜÛİ\˜ÙWØÚ[™ÙY	ÊBˆ\™Ù]Ù™HÜË›Ü[Š\™Ù]ÜË“×ÕÔ“Ó“HÜË“×ĞÔ‘PUÜË“×ÑVÓÜË“×Ó“Ñ“ÓÕËÍ
BˆÜ™X]YHYBˆYÙ\İH\ÚX‹œÚLMŠ
Bˆİ[HˆÚ]ÜË™™Ü[Š\™Ù]Ù™	İØ‰ÊH\Èİ]]‚ˆ\™Ù]Ù™H›Û™BˆÚ[HYN‚ˆ›ØÚÈHÜËœ™XY
Ûİ\˜ÙWÙ™L
ˆL
BˆYˆ›İ›ØÚÎ‚ˆœ™XZÂˆİ[
ÏH[Š›ØÚÊBˆ™YY
İ[H\ØÜš\Ü–ÉØ]\É×K	Ü™]\ÙWØÛÜWÜÚ^™IÊBˆYÙ\İ\]J›ØÚÊBˆİ]]Üš]J›ØÚÊBˆİ]]™›\Ú

BˆÜË™œŞ[˜Êİ]]™š[[›Ê
JBˆ™YY
İ[OH\ØÜš\Ü–ÉØ]\É×H[™YÙ\İš^YÙ\İ

HOH\ØÜš\Ü–ÉÜÚLM‰×K	Ü™]\ÙWØÛÜWÚ\Ú	ÊBˆ™YY
™]\ÙWÙš[WÚY[]JÛİ\˜ÙJHOHY[]K	Ü™]\ÙWÜÛİ\˜ÙWØÚ[™ÙY	ÊBˆÛÜYYH™]\ÙWÙš[WÚY[]J\™Ù]
Bˆ™YY
ÛÜYYÎŒ—HOHY[]VÎŒ—H[™ÛÜYYÌ—HOH\ØÜš\Ü–ÉØ]\É×H[™ˆš[WÜÚJ\™Ù]
HOH\ØÜš\Ü–ÉÜÚLM‰×H[™™]\ÙWÙš[WÚY[]J\™Ù]
HOHÛÜYY	Ü™]\ÙWØÛÜWÜ™XY˜XÚÉÊBˆ^Ù\˜\ÙQ^Ù\[Û‚ˆYˆ\™Ù]Ù™\È›İ›Û™N‚ˆÜË˜ÛÜÙJ\™Ù]Ù™
BˆÈHØ[\ˆİ\Y\È[ˆXœÙ[]™[İÈ]È™]ÛHÜ™X]Yš]˜]BˆÈ›Û˜ÙKˆ^\İ[™Èš[\È\™H™]™\ˆ[›[šÙYH\È[\‹‚ˆYˆÜ™X]Y[™\™Ù]™^\İÊ
N‚ˆ™Yİ[\Š\™Ù]
Bˆ\™Ù][›[šÊ
Bˆ˜Z\ÙBˆš[˜[N‚ˆÜË˜ÛÜÙJÛİ\˜ÙWÙ™
B‚‚™Yˆ™\İ[YWÙ˜Z[Yİ\ØY
\˜[\ÊN‚ˆˆˆÛÜHÛ™H[›™Y[H›ÛYX˜XÚÈš\œİ™[X\ÙH[ÈHœ™\Ú›Û˜ÙK‚ˆH[œİ[Y[XYÙH\È™]\ÙYÈ[X›XØ][ÛˆØ]\È™[XZ[ˆ[ˆÜİœİ\ˆ[™]È^\İ[™ÈY]ÙËˆ›ÈÜšYÚ[˜[]K™XÙZ\ÜˆÛÛZ[™\ˆ\ÈÚ[™ÙYˆˆˆ‚ˆ™YY
\Ú[œİ[˜ÙJ\˜[\ËXİ
H[™Ù]
\˜[\ÊHOHÉÜÛİ\˜ÙIË	Û›Û˜ÙIË	ØÛÛ›Û\”ÚIËˆ	Ü™]š[İ\ĞXØÙ\YUYÉË	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ßK	Ü™]\ÙWÜ\˜[Y]\œÉÊBˆÛİ\˜ÙHH\˜[\Ë™Ù]
	ÜÛİ\˜ÙIÊBˆ™YY
\Ú[œİ[˜ÙJÛİ\˜ÙKXİ
H[™Ù]
Ûİ\˜ÙJHOHÉÜ[[YTÚIË	Û›Û˜ÙIË	Ü[”ÚLM‰Ë	Ü›Û˜XÚÔÚLM‰ßH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÍIËÛİ\˜ÙK™Ù]
	Ü[[YTÚIË	ÉÊJH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÌÌŸIËÛİ\˜ÙK™Ù]
	Û›Û˜ÙIË	ÉÊJH[™ˆ[
™K™[X]Ú
‰ÖØKYŒNW^ÍIËÛİ\˜ÙK™Ù]
Ù^K	ÉÊJH›ÜˆÙ^H[ˆ
	Ü[”ÚLM‰Ë	Ü›Û˜XÚÔÚLM‰ÊJH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÌÌŸIË\˜[\Ë™Ù]
	Û›Û˜ÙIË	ÉÊJH[™\˜[\ÖÉÛ›Û˜ÙI×HOHÛİ\˜ÙVÉÛ›Û˜ÙI×H[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÍIË\˜[\Ë™Ù]
	ØÛÛ›Û\”ÚIË	ÉÊJK	Ü™]\ÙWÚY[]IÊBˆÛÙ\™XİÜHHTÑHÈÛİ\˜ÙVÉÜ[[YTÚI×HÈ	ØÚ[˜K[™^	ÈÈÛİ\˜ÙVÉÛ›Û˜ÙI×Bˆ›Üˆ\™XİÜH[ˆ
TÑKÛÙ\™XİÜKœ\™[œ\™[ÛÙ\™XİÜKœ\™[ÛÙ\™XİÜKÛÙ\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊN‚ˆš]˜]WÙ\™XİÜJ\™XİÜJBˆÛÜ[‹ÛÜ[—Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠÛÙ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊBˆ˜[Y]WÜ[ŠÛÜ[ŠBˆ™YY
›İÙ[™\˜][Û—İ\]JÛÜ[ŠH[™ÛÜ[–ÉÜ[[YTÚI×HOHÛİ\˜ÙVÉÜ[[YTÚI×H[™ˆÛÜ[–ÉÛ›Û˜ÙI×HOHÛİ\˜ÙVÉÛ›Û˜ÙI×H[™ÚJÛÜ[—Ü˜]ÊHOHÛİ\˜ÙVÉÜ[”ÚLM‰×K	Ü™]\ÙWÜ[‰ÊBˆ™YY
›İ
ÛÙ\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰ÊK™^\İÊ
H[™›İ
ÛÙ\™XİÜHÈ	ĞPĞÑTQœ[™[™ÉÊK™^\İÊ
K	Ü™]\ÙWØXØÙ\Y	ÊBˆ›Û˜XÚË›Û˜XÚ×Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠÛÙ\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊBˆš[™[™ÜÈHÉÛ›Û˜ÙIÎˆ	Û›Û˜ÙIË	Ü™[X\ÙIÎˆ	Ü[[YTÚIË	ÜšXÚ[™Ô[[YTÚIÎˆ	ÜšXÚ[™Ô[[YTÚIË	Ú[XYÙRY	Îˆ	Ú[XYÙRY	Ëˆ	ÙÙ[™\˜][Û’Y	Îˆ	ÙÙ[™\˜][Û’Y	Ë	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Îˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ëˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Îˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Ë	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰Îˆ	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰ßBˆ™YY
ÚJ›Û˜XÚ×Ü˜]ÊHOHÛİ\˜ÙVÉÜ›Û˜XÚÔÚLM‰×H[™›Û˜XÚË™Ù]
	İ™\œÚ[Û‰ÊHOHH[™ˆ›Û˜XÚË™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜KZÜİ\›Û˜XÚË]ŒIÈ[™[
›Û˜XÚË™Ù]
Y
HOHÛÜ[–ÜšYÚH›ÜˆYšYÚ[ˆš[™[™ÜËš][\Ê
JH[™ˆ›Û˜XÚË™Ù]
	ØØ[™Y]T™[[İ™Y	ÊH\ÈYH[™›Û˜XÚË™Ù]
	Ú[™Ü™\ÜÔ™\İÜ™Y	ÊH\ÈYH[™ˆ›Û˜XÚË™Ù]
	Ü™]Z[™Y[›š[™ÉÊH\ÈYH[™›Û˜XÚË™Ù]
	Ü™]Z[™Y[[YTÚIÊHOH‘URS‘Q[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÍIË›Û˜XÚË™Ù]
	Ü™]Z[™YÛÛZ[™\’Y	Ë	ÉÊJH[™ˆ™K™[X]Ú
‰ÜÚLM–ØKYŒNW^ÍIË›Û˜XÚË™Ù]
	Ü™]Z[™Y[XYÙRY	Ë	ÉÊJK	Ü™]\ÙWÜ›Û˜XÚÉÊBˆ™YY
[
\˜[\ÖÚÙ^WHOHÛÜ[‹™Ù]
Ù^JH›ÜˆÙ^H[ˆ
	Ü™]š[İ\ĞXØÙ\YUYÉË	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ÊJKˆ	Ü™]\ÙWÜİ]WØÚ[™ÙY	ÊBˆ[ˆHÊŠ˜ÛÜK™Y\ÛÜJÛÜ[ŠK	Û›Û˜ÙIÎˆ\˜[\ÖÉÛ›Û˜ÙI×K	ØÛÛ›Û\”ÚIÎˆ\˜[\ÖÉØÛÛ›Û\”ÚI×K	Ü™]\ÙTÛİ\˜ÙIÎˆXİ
Ûİ\˜ÙJ_Bˆ˜[Y]WÜ[Š[ŠBˆ\™XİÜHHÛÙ\™XİÜKœ\™[È[–ÉÛ›Û˜ÙI×BˆÙ[™\˜][Û—Û˜[Y\ÈHÉÑÑS‘TUSÓ‹šœÛÛ‰Ë	Ù]Z[ËœÜ[]IË	Ü]Y\KœÜ[]IË	Ñ’ST—ÔÑSPS•PÔËšœÛÛ‰Ëˆ	Ñ–Ô‘PÑRTšœÛÛ‰Ë	Ô‘PÓÓÒSPUSÓ‹šœÛÛ‰Ë	ÑTÔÔÒUSÓ”Ë›™œÛÛ‰ßBˆÛİ\˜ÙWÜ]H[X™H˜[YNˆ
ÛÙ\™XİÜHÈ	ÙÙ[™\˜][Û‰ÈYˆ˜[YH[ˆÙ[™\˜][Û—Û˜[Y\È[ÙHÛÙ\™XİÜJHÈ˜[YBˆ\™Ù]Ü]H[X™H˜[YNˆ
\™XİÜHÈ	ÙÙ[™\˜][Û‰ÈYˆ˜[YH[ˆÙ[™\˜][Û—Û˜[Y\È[ÙH\™XİÜJHÈ˜[YBˆY[]Y\ÈHÜ›İÖÉÛ˜[YI×Nˆ™]\ÙWÙš[WÚY[]JÛİ\˜ÙWÜ]
›İÖÉÛ˜[YI×JJH›Üˆ›İÈ[ˆ[–ÉÙš[\É×_Bˆ™YY
[
Y[]Y\ÖÜ›İÖÉÛ˜[YI×WVÌ—HOH›İÖÉØ]\É×H›Üˆ›İÈ[ˆ[–ÉÙš[\É×JK	Ü™]\ÙWÜÛİ\˜ÙWÜÚ^™IÊBˆİ[Ø]\ÈHİ[J›İÖÉØ]\É×H›Üˆ›İÈ[ˆ[–ÉÙš[\É×JBˆÛÜWÜ›ÛÙˆHÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	ØÚ[˜KZÜİ[ØØ[\™]\ÙK]ŒIË	ÜÛİ\˜ÙIÎˆÛİ\˜ÙKˆ	Ü[”ÚLM‰ÎˆÚJœÛÛ—Ø]\Ê[ŠJK	ØÛÜYYš[\ÉÎˆ[Š[–ÉÙš[\É×JK	ØÛÜYY]\ÉÎˆİ[Ø]\ßBˆØÚÈH™]\ÙWÛØÚÊ
BˆÜİH›Û™BˆN‚ˆ™Yİ[\ŠÓÓ‘’QËL
ˆL
Bˆ[™Ü™\ÜÈHÓÓ‘’QËœ™XYØ]\Ê
Bˆ™]Z[™YHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È›Û˜XÚÖÉÜ™]Z[™YÛÛZ[™\’Y	×H
È	ËÚœÛÛ‰ÊBˆ™]Z[™YÚY[]HH›İXİYÚY[]J™]Z[™Y
Bˆ™]Z[™YÜ˜]×Û[İ[ÈHÛÜK™Y\ÛÜJ™]Z[™YÉÓ[İ[É×JBˆ[İ[ÛÜ™\—İ˜\šX][ÛœÈHˆ™]Z[™YÙ[ˆH[—ÛX\
™]Z[™Y
Bˆ™YY
™]Z[™YÉÒ[XYÙI×HOH›Û˜XÚÖÉÜ™]Z[™Y[XYÙRY	×H[™™]Z[™YÉÔİ]I×VÉÔ[›š[™É×H\ÈYH[™ˆ™]Z[™YÙ[‹™Ù]
	ĞU•ĞÑSWÔ‘SPTÑWÔÒIÊHOH‘URS‘Q[™™]Z[™YÙ[‹™Ù]
	ĞU•ĞÑSWĞĞSÕSUSÓ—Õ‘T”ÒSÓ‰ÊHOHĞSÕSUSÓˆ[™ˆ[JİŠš[™[™Ë™Ù]
	ÒÜİÜ	Ë	ÉÊJHOHİŠ˜XÚÙ[™
[™Ü™\ÜÊJH›Üˆš[™[™ÜÈ[‚ˆ
™]Z[™Y™Ù]
	ÒÜİÛÛ™šYÉËßJK™Ù]
	ÔÜš[™[™ÜÉÊHÜˆßJK˜[Y\Ê
H›Üˆš[™[™È[ˆš[™[™ÜÊK	Ü™]\ÙWÜ™]Z[™Y	ÊBˆ[XYÙHHØÚÙ\Š	ÑÑU	Ë	ËÚ[XYÙ\ËÉÈ
È[–ÉÚ[XYÙRY	×H
È	ËÚœÛÛ‰ÊBˆ™YY
[XYÙK™Ù]
	ÒY	ÊHOH[–ÉÚ[XYÙRY	×H[™[XYÙK™Ù]
	ÓÜÉÊHOH	Û[^	È[™[XYÙK™Ù]
	Ğ\˜Ú]Xİ\™IÊHOH	Ø[Y	È[™ˆ[XYÙK™Ù]
	ĞÛÛ™šYÉËßJK™Ù]
	ÓX™[ÉËßJK™Ù]
	ÛÜ™Ë›Ü[˜ÛÛZ[™\œËš[XYÙKœ™]š\Ú[Û‰ÊHOH[–ÉÜ[[YTÚI×K	Ü™]\ÙWÚ[XYÙIÊBˆYˆ™[˜ÙJ
N‚ˆ›Û›ØØ[[İ[ÛÜ™\—İ˜\šX][ÛœÂˆİ\œ™[HØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È™]Z[™YÉÒY	×H
È	ËÚœÛÛ‰ÊBˆ[İ[ÛÜ™\—İ˜\šX][ÛœÈ
ÏH[
™]Z[™YÜÛ˜\ÚİÙİX\™
[™Ü™\ÜËÓÓ‘’QËœ™XYØ]\Ê
K™]Z[™YÚY[]Kˆİ\œ™[™]Z[™YÜ˜]×Û[İ[Ë	Ü™]\ÙWÜ™]Z[™YØÚ[™ÙY	ÊJBˆ™YY
XYÛ›ÜÚ\×ÚœÛÛŠÛÙ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊVÌWHOHÛÜ[—Ü˜]È[™ˆXYÛ›ÜÚ\×ÚœÛÛŠÛÙ\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊVÌWHOH›Û˜XÚ×Ü˜]È[™ˆ›İ
ÛÙ\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰ÊK™^\İÊ
H[™›İ
ÛÙ\™XİÜHÈ	ĞPĞÑTQœ[™[™ÉÊK™^\İÊ
K	Ü™]\ÙWÜÛİ\˜ÙWØÚ[™ÙY	ÊBˆ›İÜÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÚœÛÛØ[LIÊBˆ™YY
\Ú[œİ[˜ÙJ›İÜË\İ
H[™[Š›İÜÊHHL	Ü™]\ÙWØÛÛZ[™\œÉÊBˆ›Üˆ][H[ˆ›İÜÎ‚ˆ›İÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È][VÉÒY	×H
È	ËÚœÛÛ‰ÊBˆ™YY
›İË™Ù]
	ĞÛÛ™šYÉËßJK™Ù]
	ÓX™[ÉËßJK™Ù]
	Ø]ØÙ[˜K˜Ú[˜K››Û˜ÙIÊH›İ[ˆÜÛİ\˜ÙVÉÛ›Û˜ÙI×K[–ÉÛ›Û˜ÙI×_Kˆ	Ü™]\ÙWØØ[™Y]WÙ^\İÉÊBˆ›Üˆ[İ[[ˆ›İË™Ù]
	Ó[İ[ÉË×JN‚ˆ[İ[YH[İ[™Ù]
	ÔÛİ\˜ÙIÊBˆYˆ›İ[İ[Y‚ˆÛÛ[YBˆ™YY
\Ú[œİ[˜ÙJ[İ[YİŠH[™]
[İ[Y
Kš\×ØXœÛÛ]J
K	Ü™]\ÙWÛ[İ[Ü]	ÊBˆ[İ[YH]
[İ[Y
Kœ™\ÛÛ™J
Bˆ™YY
[
[İ[YOHØÛÜH[™[İ[Y›İ[ˆØÛÜKœ\™[È[™ØÛÜH›İ[ˆ[İ[Yœ\™[Âˆ›ÜˆØÛÜH[ˆ
ÛÙ\™XİÜK\™XİÜJJK	Ü™]\ÙWÛ[İ[Y	ÊBˆ™[˜ÙJ
Bˆ[™XYWØÛÜYYH\™XİÜK™^\İÊ
BˆYˆ[™XYWØÛÜYY‚ˆš]˜]WÙ\™XİÜJ\™XİÜJNÈš]˜]WÙ\™XİÜJ\™XİÜHÈ	ÙÙ[™\˜][Û‰ÊBˆ™YY
XYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊVÌWHOHœÛÛ—Ø]\Ê[ŠH[™ˆ›İ
\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰ÊK™^\İÊ
H[™›İ
\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊK™^\İÊ
H[™ˆ›İ
\™XİÜHÈ	ĞPĞÑTQœ[™[™ÉÊK™^\İÊ
H[™ˆXYÛ›ÜÚ\×ÚœÛÛŠ\™XİÜHÈ	Ô‘UTÑQšœÛÛ‰ÊVÌHOHÛÜWÜ›ÛÙ‹	Ü™]\ÙWÙ^\İ[™×ØÛÜIÊBˆ[ÙN‚ˆ\ÚÈHÜËœİ]™œÊTÑJBˆÈÛÜœİØ\ÙH›ÜˆÜ™[˜\HÛÜY\Ë\È›İ[™YY]Y]KÚXY›ÛÛK‚ˆÈ\È\İ™XÙY\ÈZÙ\‹S‹[\Ü˜\Hš[\ÈÜˆ[HÜš]K‚ˆ™YY
\ÚË™—Ø˜]˜Z[
ˆ\ÚË™—ÙœœÚ^™HHİ[Ø]\È
È
ˆL
ˆL	Ü™]\ÙWÙ\Ú×ØØ\XÚ]IÊBˆ›Üˆ\ØÜš\Üˆ[ˆ[–ÉÙš[\É×N‚ˆš[[˜[YHHÛİ\˜ÙWÜ]
\ØÜš\Ü–ÉÛ˜[YI×JBˆ™YY
š[WÜÚJš[[˜[YJHOH\ØÜš\Ü–ÉÜÚLM‰×H[™ˆ™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]Y\ÖÙ\ØÜš\Ü–ÉÛ˜[YI×WK	Ü™]\ÙWÜÛİ\˜ÙWÚ\Ú	ÊBˆÙ[™\˜][Û‹Ù[™\˜][Û—Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠÛİ\˜ÙWÜ]
	ÑÑS‘TUSÓ‹šœÛÛ‰ÊJBˆÜ˜XÛKÜ˜XÛWÜ˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠÛİ\˜ÙWÜ]
	ØXØÙ\[˜ÙKšœÛÛ‰ÊJBˆ™YY
Ù[™\˜][Û‹™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH[–ÉÙÙ[™\˜][Û’Y	×H[™Ù[™\˜][Û‹™Ù]
	Ü[[YTÚIÊHOH[–ÉÜšXÚ[™Ô[[YTÚI×H[™ˆÙ[™\˜][Û‹™Ù]
	Ü™\\™Y	ÊH\ÈYH[™Ù[™\˜][Û‹™Ù]
	ÜÛİ\˜ÙIËßJK™Ù]
	Üİ\Y\“]\İ™\šYšYY	ÊH\ÈYK	Ü™]\ÙWÙÙ[™\˜][Û‰ÊBˆ™YY
Ü˜XÛK™Ù]
	İ™\œÚ[Û‰ÊHOHH[™Ü˜XÛK™Ù]
	Ü[[YTÚIÊHOH[–ÉÜ[[YTÚI×H[™ˆÜ˜XÛK™Ù]
	ÜšXÚ[™Ô[[YTÚIÊHOH[–ÉÜšXÚ[™Ô[[YTÚI×H[™ˆÜ˜XÛK™Ù]
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÊHOH[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×H[™ˆ\Ú[œİ[˜ÙJÜ˜XÛK™Ù]
	ØØ\Ù\ÉÊK\İ
H[™[ŠÜ˜XÛVÉØØ\Ù\É×JHH	Ü™]\ÙWÛÜ˜XÛIÊBˆ™[˜ÙJ
BˆYˆ›İ[™XYWØÛÜYY‚ˆÜİHÜİ
[ŠBˆ›Üˆ\ØÜš\Üˆ[ˆ[–ÉÙš[\É×N‚ˆ™[˜ÙJ
Bˆ™]\ÙWØÛÜWÙš[JÛİ\˜ÙWÜ]
\ØÜš\Ü–ÉÛ˜[YI×JK\™Ù]Ü]
\ØÜš\Ü–ÉÛ˜[YI×JK\ØÜš\Ü‹ˆY[]Y\ÖÙ\ØÜš\Ü–ÉÛ˜[YI×WJBˆ™]×Ùš[J\™XİÜHÈ	Ô‘UTÑQšœÛÛ‰ËœÛÛ—Ø]\ÊÛÜWÜ›ÛÙŠJBˆ›Üˆ›Û\ˆ[ˆ
\™XİÜHÈ	ÙÙ[™\˜][Û‰Ë\™XİÜK\™XİÜKœ\™[
N‚ˆ™HÜË›Ü[Š›Û\‹ÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–JBˆNˆÜË™œŞ[˜Ê™
Bˆš[˜[NˆÜË˜ÛÜÙJ™
Bˆ[ÙN‚ˆ›Üˆ\ØÜš\Üˆ[ˆ[–ÉÙš[\É×N‚ˆš[[˜[YHH\™Ù]Ü]
\ØÜš\Ü–ÉÛ˜[YI×JBˆY[]HH™]\ÙWÙš[WÚY[]Jš[[˜[YJBˆ™YY
Y[]VÌ—HOH\ØÜš\Ü–ÉØ]\É×H[™Y[]VÎŒ—HOHY[]Y\ÖÙ\ØÜš\Ü–ÉÛ˜[YI×WVÎŒ—H[™ˆš[WÜÚJš[[˜[YJHOH\ØÜš\Ü–ÉÜÚLM‰×H[™™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	Ü™]\ÙWØÛÜWÜ™XY˜XÚÉÊBˆÜİHÜİ—×Û™]××ÊÜİ
BˆÜİš[š]X[^™WÜÙ\ÜÚ[ÛŠ[ŠBˆ™[˜ÙJ
BˆÜİ\ØYYHÙ]
’SWÓSQTÊBˆÜİœ™]\ÙWİ™\šYšYYHYBˆÜİœ™]\ÙWÜ™]Z[™YÚY[]HH™]Z[™YÚY[]BˆÜİœ™]Z[™YÜ˜]×Û[İ[ÈH™]Z[™YÜ˜]×Û[İ[ÂˆÜİœ™]Z[™YÛ[İ[ÛÜ™\—İ˜\šX][ÛœÈH[İ[ÛÜ™\—İ˜\šX][ÛœÂˆÜİ›ØÚÈHØÚÂˆØÚÈH›Û™Bˆ™]\›ˆÜİÉÚ[š]X[^™Y	ÎˆYK	Ü™]\ÙY	ÎˆYK	Ü[‰Îˆ[‹ˆ	ÙÙ[™\˜][Û˜\ÙM	Îˆ˜\ÙM˜[˜ÛÙJÙ[™\˜][Û—Ü˜]ÊK™XÛÙJ
K	ÛÜ˜XÛP˜\ÙM	Îˆ˜\ÙM˜[˜ÛÙJÜ˜XÛWÜ˜]ÊK™XÛÙJ
Kˆ	ØÛÜYYš[\ÉÎˆ[Š[–ÉÙš[\É×JK	ØÛÜYY]\ÉÎˆİ[Ø]\ßBˆš[˜[N‚ˆYˆØÚÈ\È›İ›Û™N‚ˆÜË˜ÛÜÙJØÚÊB‚‚”‘Q×ÒSPQÑWÒÔÕH	ÜÌËœ™YÜK˜ÛİY	Â”‘Q×ÒSPQÑWÔÒQÓ‘QÒPQT”ÈH	ÚÜİÚY‹[X]ÚŞX[^‹XÛÛ[\ÚLMŞX[^‹Y]IÂ”‘Q×ÒSPQÑWÓPVĞQÑWÔÑPÓÓ‘ÈHMH
ˆŒ”‘Q×ÒSPQÑWÒPQT”×ÔÑPÓÓ‘ÈHH
ˆŒ”‘Q×ÒSPQÑWÒQWÔÑPÓÓ‘ÈHH
ˆŒ‚‚™YˆÚXÚÙYÜ™Y×Ú[XYÙWÜÛİ\˜ÙJ[‹Ûİ\˜ÙJN‚ˆˆˆ“Û™HÚYÛ™YÑU›ÜˆH[XYÙH[™XYH›İ[™H\È^Xİ™[X\ÙH[‹‚‚ˆÛ›HHÚYÛ˜]\™H[™]Èš^YØØ[\ˆ[œ]ÈÜ›ÜÜÈÔÒˆHÜİ\š]™\ÂˆHÛÛ\]HØš™Xİ]È]XØÙ\È›ÈT“]Y\K\˜š]˜\HXY\œËˆX\İ\ˆÜ™Y[X[[\›˜]HØš™XİÜˆ\İ[˜][Ûˆœ›ÛHHØ[\‹‚ˆˆˆ‚ˆ™YY
ÛÙWİ\]J[ŠH[™\Ú[œİ[˜ÙJÛİ\˜ÙKXİ
H[™ˆÙ]
Ûİ\˜ÙJHOHÉØ[^‘]IË	ØÜ™Y[X[	Ë	ÜÚYÛ˜]\™IË	Ù]YÉßK	Ü™Y×Ú[XYÙWØØ\Xš[]IÊBˆ™YY
\Ú[œİ[˜ÙJÛİ\˜ÙVÉØ[^‘]I×KİŠH[™™K™[X]Ú
‰×ÎUÍŸV‰ËÛİ\˜ÙVÉØ[^‘]I×JH[™ˆ\Ú[œİ[˜ÙJÛİ\˜ÙVÉÜÚYÛ˜]\™I×KİŠH[™™K™[X]Ú
‰ÖØKYŒNW^ÍIËÛİ\˜ÙVÉÜÚYÛ˜]\™I×JH[™ˆ\Ú[œİ[˜ÙJÛİ\˜ÙVÉÙ]YÉ×KİŠH[™™K™[X]Ú
‰È–ØKYŒNW^ÌÌŸH‰ËÛİ\˜ÙVÉÙ]YÉ×JK	Ü™Y×Ú[XYÙWØØ\Xš[]IÊBˆØÛÜHH	ËÉÈ
ÈÛİ\˜ÙVÉØ[^‘]I×VÎH
È	Ëİ\ËYX\İLKÜÌËØ]ÜÍÜ™\]Y\İ	ÂˆÜ™Y[X[HÛİ\˜ÙVÉØÜ™Y[X[	×Bˆ™YY
\Ú[œİ[˜ÙJÜ™Y[X[İŠH[™Ü™Y[X[™[™İÚ]
ØÛÜJH[™ˆ™K™[X]Ú
‰ÖĞKV˜K^ŒNWÊÏK‹ËW^ÌKMŸIËÜ™Y[X[Î‹[[ŠØÛÜJWJK	Ü™Y×Ú[XYÙWØØ\Xš[]IÊBˆN‚ˆ\ÜİYYH]][YK™]][YKœİœ[YJÛİ\˜ÙVÉØ[^‘]I×K	ÉVI[IY	R	SITÖ‰ÊKœ™\XÙJˆš[™›ÏY]][YK[Y^›Û™K]ÊK[Y\İ[\

Bˆ^Ù\
˜[YQ\œ›Ü‹İ™\™›İÑ\œ›ÜŠN‚ˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİÜ™Y×Ú[XYÙWØØ\Xš[]IÊBˆ›İÈH[YK[YJ
Bˆ™YY
MŒH›İÈH\ÜİYY‘Q×ÒSPQÑWÓPVĞQÑWÔÑPÓÓ‘Ë	Ü™Y×Ú[XYÙWÙ^\™Y	ÊBˆ\ØÜš\ÜˆH™^

›İÈ›Üˆ›İÈ[ˆ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×HOH	Ú[XYÙK\‰ÊK›Û™JBˆ™YY
\ØÜš\Üˆ\È›İ›Û™H[™™K™[X]Ú
‰ÖØKYŒNW^ÍIË[–ÉÜ[[YTÚI×JH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÌÌŸIË[–ÉÛ›Û˜ÙI×JH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÍIË\ØÜš\Ü–ÉØÛÛ\™\ÜÙYÚLM‰×JK	Ü™Y×Ú[XYÙWØš[™[™ÉÊBˆ\™Ù]H	ËØ]ØÙ[˜K\İYÚ[™ËNLŒÍLKÛZYÜ˜][Û‹\İYÚ[™ËÙ[LŒŒLLKÉÈ
Èˆ	ØØ][ÙËÛX\šÙ]\™XZ[İŒKØÚ[˜KØÛÙKZ[XYÙ\ËÉÈ
È[–ÉÜ[[YTÚI×H
È	ËÉÈ
È[–ÉÛ›Û˜ÙI×H
È	ËÉÈ
Èˆ\ØÜš\Ü–ÉØÛÛ\™\ÜÙYÚLM‰×H
È	ËÚ[XYÙK\‹™Ş‰ÂˆXY\œÈHÉÚÜİ	Îˆ‘Q×ÒSPQÑWÒÔÕ	ÚY‹[X]Ú	ÎˆÛİ\˜ÙVÉÙ]YÉ×K	ŞX[^‹XÛÛ[\ÚLM‰ÎˆÚJ‰ÉÊKˆ	ŞX[^‹Y]IÎˆÛİ\˜ÙVÉØ[^‘]I×K	ØXØÙ\Y[˜ÛÙ[™ÉÎˆ	ÚY[]IËˆ	Ø]]Üš^˜][Û‰Îˆ	ĞUÔÍRPPËTÒLMˆÜ™Y[X[IÈ
ÈÜ™Y[X[
È	ËÚYÛ™YXY\œÏIÈ
Âˆ‘Q×ÒSPQÑWÔÒQÓ‘QÒPQT”È
È	ËÚYÛ˜]\™OIÈ
ÈÛİ\˜ÙVÉÜÚYÛ˜]\™I×_Bˆ™]\›ˆ\™Ù]XY\œË\ØÜš\Ü‚‚‚ˆÈ‘QÒSˆVPÕÍˆ’UUH“ĞÈĞ”ÑT•‘Tˆ˜YMÙL™MŒXÙYÍLÍMYŒMØÙMLÎMM˜™LŒÍØNŒ˜ÍÍ˜™XŒYXNˆˆˆ›İ[™Y›ØË[Û›HØœÙ\˜][ÛœÈ›Üˆ[ˆ[™\[™[H™\šYšYYš]˜]HØ[™Y]K‚‚“›ÈÓK™]ÛÜšËİXœ›ØÙ\ÜËÚYÛ˜[ÛÛZ[™\ˆÛÛ[X[™]X˜\ÙH™XYÜˆÜš]K‚•HÜİİÛœÈØÚÙ\ˆ[XYÙKÙ[‹Û[İ[Ü™\İ\™\šYšXØ][Ûˆ[™]\İÙY\]Â›Ü™[˜\HİX\™È™Y›Ü™KØY\ˆXXÚØ[ˆHš]˜]HÙX[\È™]™\ˆ[ˆ\Y˜Xİ‚ˆˆˆ‚š[\ÜÜÈ\ÈÚœ×ÛÜÂš[\Ü™H\ÈÚœ×Ü™Bš[\Üİ]\ÈÚœ×Üİ]š[\Ü[YH\ÈÚœ×İ[YB‚’”×ÒÒS‘H	Ú˜\[‹\š]˜]KXÛİ[\›ØË]ŒIÂ’”×ÔÕUTÈH
	Ô‰Ë	ÔÉË	Ñ	Ë	Ö‰Ë	Õ	Ë	İ	Ë	Ö	Ë	ÒIË	Ô	ÊB’”×ÕĞRUÈH
	Ü[›š[™ÉË	Ú[×İØZ]	Ë	ÜYÙWİØZ]	Ë	İÜš]X˜XÚÉË	ÜœÉË	Û™œÉË	ØÚYœÉË	Ù\ÙIË	Ù]^	Ë	ÜÛ	Ë	Ûİ\‰Ë	İ[˜]˜Z[X›IÊB’”×ĞĞSÈH
	Ü[›š[™ÉË	Û›×ÜŞ\ØØ[	Ë	Ü™XY	Ë	İÜš]IË	ÜŞ[˜ÉË	ÛY]Y]IË	ÛÜ[‰Ë	İØZ]	Ë	ÜÛ	Ë	Û™]ÛÜšÉË	Ûİ\‰Ë	İ[˜]˜Z[X›IÊB’”×Ñ”ÈH
	Ø›ØÚ×ÙœÉË	Û™]ÛÜš×ÙœÉË	Ûİ™\›^IË	Ù\ÙIË	İ\œÉË	Ûİ\‰Ë	İ[šÛ›İÛ‰Ë	Û›İØ\XØX›IË	İ[˜]˜Z[X›IÊB’”×ÓPT’ÑUÈH
	ØÚ[˜IË	ÚÛÜ™XIË	Ù]\›ÜIË	İXYIË	ÙÜ™Y[‰Ë	ÙÙ[Ü™ÚXIÊB’”×Ñ’STÈH\JH
È	×ÉÈ
ÈÚ[™›ÜˆH[ˆ”×ÓPT’ÑUÈ›ÜˆÚ[™[ˆ
	Ü]Y\IË	Ù]Z[ÉÊJH
È
	ØØ[İ[][Û‰Ë	İ[šÛ›İÛ‰Ë	Û›İØ\XØX›IË	İ[˜]˜Z[X›IÊBˆÈ[^‹MP’HÛ›NÈHÜİ[™XYH™\]Z\™\È[XYÙH\˜Ú]Xİ\™OX[Y‚’”×ÔÖTĞĞSÈHÌˆ
	Ü™XY	Ë
KMÎˆ
	Ü™XY	Ë
KNNˆ
	Ü™XY	Ë
KMNˆ
	Ü™XY	Ë
KÌÎˆ
	Ü™XY	Ë
KˆNˆ
	İÜš]IË
KNˆ
	İÜš]IË
KŒˆ
	İÜš]IË
KÍˆ
	ÜŞ[˜ÉË
KÍNˆ
	ÜŞ[˜ÉË
KˆNˆ
	ÛY]Y]IË
KMÎˆ
	ÛÜ[‰Ë›Û™JKŒˆ
	ÛY]Y]IË›Û™JKÌÌˆ
	ÛY]Y]IË›Û™JKˆŒˆ
	İØZ]	Ë›Û™JKÎˆ
	ÜÛ	Ë›Û™JKŒÎˆ
	ÜÛ	Ë›Û™JKŒÌˆ
	ÜÛ	Ë›Û™JKˆÌˆ
	ÜÛ	Ë›Û™JKÌNˆ
	ÜÛ	Ë›Û™JKNˆ
	ÜÛ	Ë›Û™JKˆˆ
	Û™]ÛÜšÉË›Û™JKNˆ
	Û™]ÛÜšÉË›Û™JKÎˆ
	Û™]ÛÜšÉË›Û™J_B’”×ÕĞRUÔÖSP“ÓÈHÉÌ	Îˆ	İ[˜]˜Z[X›IË	Ú[×ÜØÚY[IÎˆ	Ú[×İØZ]	Ë	Ù›Û[×İØZ]Øš]ØÛÛ[[Û‰Îˆ	ÜYÙWİØZ]	Ëˆ	İØZ]ÛÛ—ÜYÙWØš]ØÛÛ[[Û‰Îˆ	ÜYÙWİØZ]	Ë	Ù›Û[×İØZ]İÜš]X˜XÚÉÎˆ	İÜš]X˜XÚÉËˆ	İØZ]ÛÛ—ÜYÙWİÜš]X˜XÚÉÎˆ	İÜš]X˜XÚÉË	Üœ×İØZ]Øš]ÚÚ[X›IÎˆ	ÜœÉËˆ	Üœ×İØZ]Ù›Ü—ØÛÛ\][Û—İ\ÚÉÎˆ	ÜœÉË	Û™œ×İØZ]Øš]ÚÚ[X›IÎˆ	Û™œÉËˆ	ØÚYœ×İØZ]Øš]ÚÚ[X›IÎˆ	ØÚYœÉË	Ü™\]Y\İİØZ]Ø[œİÙ\‰Îˆ	Ù\ÙIËˆ	Ù]^İØZ]Ü]Y]YIÎˆ	Ù]^	Ë	Ù]^İØZ]Ü]Y]YWÛYIÎˆ	Ù]^	Ëˆ	Ù×Ù\ÛİØZ]	Îˆ	ÜÛ	Ë	Ù\ÜÛ	Îˆ	ÜÛ	Ë	Ù×ÜÛ	Îˆ	ÜÛ	ßB‚‚˜Û\ÜÈÒœÒ[˜[Y
^Ù\[ÛŠN‚ˆ\ÜÂ‚‚™YˆÚœ×Û™YY
˜[YJN‚ˆYˆ›İ˜[YN‚ˆ˜Z\ÙHÒœÒ[˜[Y

B‚‚™YˆÚœ×İZ[
˜[YKX^[][OLŠŠLÈHJN‚ˆÚœ×Û™YY
\Ú[œİ[˜ÙJ˜[YKİŠH[™›ÛÛ
Úœ×Ü™K™[X]Ú
‰ÖÌNW^ÌKŒIË˜[YJJJBˆ™\İ[H[
˜[YJBˆÚœ×Û™YY
™\İ[HX^[][JBˆ™]\›ˆ™\İ[‚‚™YˆÚœ×Ü]
˜[YJN‚ˆÚœ×Û™YY
\Ú[œİ[˜ÙJ˜[YKİŠH[™H[Š˜[YJHHMˆ[™˜[YKœİ\İÚ]
	ËÉÊBˆ[™[
\›İ[ˆ
	ÉË	Ë‰Ë	Ë‹‰ÊH›Üˆ\[ˆ˜[YVÌN—KœÜ]
	ËÉÊJBˆ[™›İ[JÜ™
ÊHÌˆÜˆÜ™
ÊHOHLÈ›ÜˆÈ[ˆ˜[YJJBˆ™]\›ˆ˜[YB‚‚˜Û\ÜÈÒœÔ›ØÎ‚ˆˆˆ“Û›Hš^Y›ØÈ]ÎÈ›È›ÛİÙYš[˜[[šÜÈÜˆ\XØ][Ûˆš[HÜ[œËˆˆˆ‚ˆİ]XÛY]ÙˆYˆÛÜ[Š]\™XİÜOQ˜[ÙJN‚ˆÚœ×Ü]
]
Bˆ\ÈH]ÌN—KœÜ]
	ËÉÊBˆÚœ×Û™YY
\ÖÌH[ˆ
	Ü›ØÉË	ÜŞ\ÉÊJBˆYˆ\ÖÌHOH	ÜŞ\ÉÎ‚ˆÚœ×Û™YY
\ÖÎŒ×HOHÉÜŞ\ÉË	ÙœÉË	ØÙÜ›İ\	×H[™\ÖËLWHOH	ØÙÜ›İ\œ›ØÜÉÊBˆ™HÚœ×ÛÜË›Ü[Š	ËÉÈ
È\ÖÌKÚœ×ÛÜË“×Ô‘Ó“HÚœ×ÛÜË“×ÑT‘PÕÔ–HÚœ×ÛÜË“×Ó“Ñ“ÓÕÊBˆN‚ˆ›Üˆ[™^\[ˆ[[Y\˜]J\ÖÌN—JN‚ˆ\İH[™^OH[Š\ÊHH‚ˆ›YÜÈHÚœ×ÛÜË“×Ô‘Ó“HÚœ×ÛÜË“×Ó“Ñ“ÓÕÈÚœ×ÛÜË“×Ó“Ó“ĞÒÂˆYˆ›İ\İÜˆ\™XİÜN‚ˆ›YÜÈHÚœ×ÛÜË“×ÑT‘PÕÔ–BˆÚ[HÚœ×ÛÜË›Ü[Š\›YÜË\—Ù™Y™
BˆÚœ×ÛÜË˜ÛÜÙJ™
Bˆ™HÚ[ˆ™]\›ˆ™ˆ^Ù\˜\ÙQ^Ù\[Û‚ˆÚœ×ÛÜË˜ÛÜÙJ™
Bˆ˜Z\ÙB‚ˆYˆ™XY
Ù[‹][Z]
N‚ˆÚœ×Û™YY
›ÛÛ
Úœ×Ü™K™[X]Ú
‰ËÜ›ØËÖÌKNWVÌNW^Ì_KÊÎœİ]ÙÜ›İ\\ÚËÖÌKNWVÌNW^Ì_KÊÎœİ]ÙÜ›İ\ØÚ[ŸŞ\ØØ[[İ[[™›ß™[™›ËÖÌNW^ÌKLJJIË]
JBˆÜˆ]œİ\İÚ]
	ËÜŞ\ËÙœËØÙÜ›İ\ÉÊH[™]™[™İÚ]
	ËØÙÜ›İ\œ›ØÜÉÊJBˆ™HÙ[‹—ÛÜ[Š]
BˆN‚ˆÚœ×Û™YY
Úœ×Üİ]”×ÒTÔ‘QÊÚœ×ÛÜË™œİ]
™
KœİÛ[ÙJJBˆ˜]ÈH]X\œ˜^J
BˆÚ[H[Š˜]ÊHH[Z]‚ˆ\HÚœ×ÛÜËœ™XY
™Z[ŠM‹[Z]
ÈHH[Š˜]ÊJJBˆYˆ›İ\‚ˆœ™XZÂˆ˜]Ë™^[™
\
Bˆ™]\›ˆ]\Ê˜]ÊBˆš[˜[N‚ˆÚœ×ÛÜË˜ÛÜÙJ™
B‚ˆYˆ\ÚÜÊÙ[‹Y[Z]
N‚ˆ™HÙ[‹—ÛÜ[Š	ËÜ›ØËÉÈ
ÈİŠY
H
È	Ëİ\ÚÉË\™XİÜOUYJBˆN‚ˆ™\İ[H×BˆÚ]Úœ×ÛÜËœØØ[™\Š™
H\È[šY\Î‚ˆ›Üˆ[H[ˆ[šY\Î‚ˆ™\İ[˜\[™
[K›˜[YJBˆÚœ×Û™YY
[Š™\İ[
HH[Z]
Bˆ™]\›ˆ™\İ[ˆš[˜[N‚ˆÚœ×ÛÜË˜ÛÜÙJ™
B‚ˆYˆ[šÊÙ[‹YY[X™\ŠN‚ˆ™HÙ[‹—ÛÜ[Š	ËÜ›ØËÉÈ
ÈİŠY
H
È	Ëİ\ÚËÉÈ
ÈİŠY
H
È	ËÙ™	Ë\™XİÜOUYJBˆN‚ˆ™]\›ˆÚœ×ÛÜËœ™XY[šÊİŠ[X™\ŠK\—Ù™Y™
Bˆš[˜[N‚ˆÚœ×ÛÜË˜ÛÜÙJ™
B‚‚˜Û\ÜÈÒœĞYÙ]‚ˆYˆ×Ú[š]×ÊÙ[‹˜XÚÙ[™ÛØÚËYÙ]Û\ÊN‚ˆÚœ×Û™YY
\JYÙ]Û\ÊH\È[[™HHYÙ]Û\ÈHL
BˆÙ[‹˜˜XÚÙ[™Ù[‹˜ÛØÚÈH˜XÚÙ[™ÛØÚÂˆÙ[‹œİ\HÛØÚÊ
BˆÙ[‹™[™HÙ[‹œİ\
ÈYÙ]Û\ÈÈLˆÙ[‹œ™XYËÙ[‹˜]\ÈH‚ˆYˆÚXÚÊÙ[ŠN‚ˆÚœ×Û™YY
Ù[‹˜ÛØÚÊ
HÙ[‹™[™[™Ù[‹œ™XYÈHLLˆ[™Ù[‹˜]\ÈHŒŒM
B‚ˆYˆØ™Y›Ü™JÙ[ŠN‚ˆÙ[‹˜ÚXÚÊ
BˆÚœ×Û™YY
Ù[‹œ™XYÈLLŠBˆÙ[‹œ™XYÈ
ÏHB‚ˆYˆ™XY
Ù[‹][Z]NNLŠN‚ˆ™[XZ[š[™ÈHŒŒMHÙ[‹˜]\ÂˆÚœ×Û™YY
™[XZ[š[™Èˆ
BˆÈ™\Ù\™HÛ™H]H›Üˆİ™\œÚ^™H]Xİ[ÛˆÚ]İ]^ÙYY[™ÈHİ[Ø\‚ˆØ\HZ[Š[Z]™[XZ[š[™ÈHJBˆÙ[‹—Ø™Y›Ü™J
Bˆ˜]ÈHÙ[‹˜˜XÚÙ[™œ™XY
]Ø\
BˆÚœ×Û™YY
\Ú[œİ[˜ÙJ˜]Ë]\ÊJBˆÙ[‹˜]\È
ÏH[Š˜]ÊBˆÙ[‹˜ÚXÚÊ
BˆÚœ×Û™YY
[Š˜]ÊHHØ\
Bˆ™]\›ˆ˜]Â‚ˆYˆ\ÚÜÊÙ[‹Y
N‚ˆÚœ×Û™YY
ŒŒMHÙ[‹˜]\ÈHL
BˆÙ[‹—Ø™Y›Ü™J
Bˆ˜[Y\ÈHÙ[‹˜˜XÚÙ[™\ÚÜÊY
BˆÚœ×Û™YY
\Ú[œİ[˜ÙJ˜[Y\Ë\İ
H[™[Š˜[Y\ÊHH
BˆÚœ×Û™YY
[
\Ú[œİ[˜ÙJ‹İŠH[™Úœ×Ü™K™[X]Ú
‰ÖÌKNWVÌNW^Ì_IËŠH›Üˆˆ[ˆ˜[Y\ÊJBˆÙ[‹˜]\È
ÏHİ[J[ŠŠH›Üˆˆ[ˆ˜[Y\ÊBˆÙ[‹˜ÚXÚÊ
BˆÚœ×Û™YY
[ŠÙ]
˜[Y\ÊJHOH[Š˜[Y\ÊJBˆ™]\›ˆ\JÛÜY
[
ŠH›Üˆˆ[ˆ˜[Y\ÊJB‚ˆYˆ[šÊÙ[‹YY[X™\ŠN‚ˆÚœ×Û™YY
ŒŒMHÙ[‹˜]\ÈHMŠBˆÙ[‹—Ø™Y›Ü™J
Bˆ˜[YHHÙ[‹˜˜XÚÙ[™›[šÊYY[X™\ŠBˆÚœ×Û™YY
\Ú[œİ[˜ÙJ˜[YKİŠH[™[Š˜[YK™[˜ÛÙJ	İ]	ÊJHHMŠBˆÙ[‹˜]\È
ÏH[Š˜[YK™[˜ÛÙJ	İ]	ÊJBˆÙ[‹˜ÚXÚÊ
Bˆ™]\›ˆ˜[YB‚ˆYˆ[\ÙY
Ù[ŠN‚ˆ™]\›ˆX^
›İ[™

Ù[‹˜ÛØÚÊ
HHÙ[‹œİ\
H
ˆL
JB‚‚™YˆÚœ×Üİ]Ü›İÊ˜]ÊN‚ˆ^H˜]Ë™XÛÙJ	İ]	Ë	ÜİšXİ	ÊBˆÜ]H^œ™š[™
	ÊIÊBˆÚœ×Û™YY
Ü]ˆ
BˆšY[ÈH^ÜÜ]
ÈN—KœÜ]

BˆÚœ×Û™YY
[ŠšY[ÊHHŒ[™šY[ÖÌH[ˆ”×ÔÕUTÊBˆ™]\›ˆÉÜİ]IÎˆšY[ÖÌK	İ™XYÉÎˆÚœ×İZ[
šY[ÖÌM×K
K	Üİ\	ÎˆÚœ×İZ[
šY[ÖÌNWJ_B‚‚™YˆÚœ×ÚY[]J˜[YJN‚ˆÙ^\ÈHÉØÛÛZ[™\’Y	Ë	Ú[XYÙRY	Ë	Ü[[YTÚIË	Û›Û˜ÙIË	Ú[š]Y	Ë	ÜÜ	ßBˆÚœ×Û™YY
\Ú[œİ[˜ÙJ˜[YKXİ
H[™Ù]
˜[YJHOHÙ^\ÊBˆ›ÜˆÙ^K™YÙ^[ˆÊ	ØÛÛZ[™\’Y	Ë‰ÖØKYŒNW^ÍIÊK
	Ú[XYÙRY	Ë‰ÜÚLM–ØKYŒNW^ÍIÊKˆ
	Ü[[YTÚIË‰ÖØKYŒNW^ÍIÊK
	Û›Û˜ÙIË‰ÖØKYŒNW^ÌÌŸIÊWN‚ˆÚœ×Û™YY
\Ú[œİ[˜ÙJ˜[YVÚÙ^WKİŠH[™›ÛÛ
Úœ×Ü™K™[X]Ú
™YÙ^˜[YVÚÙ^WJJJBˆÚœ×Û™YY
\J˜[YVÉÚ[š]Y	×JH\È[[™˜[YVÉÚ[š]Y	×HŠŠŒÌBˆ[™\J˜[YVÉÜÜ	×JH\È[[™˜[YVÉÜÜ	×HHMLÍJBˆ™]\›ˆXİ
˜[YJB‚‚™YˆÚœ×Øš[™Êš[™ÊN‚ˆÚœ×Û™YY
\Ú[œİ[˜ÙJš[™Ë
\İ\JJH[™[Šš[™ÊHHÌŠBˆ™\İ[H×Bˆ›Üˆ˜[YH[ˆš[™Î‚ˆÚœ×Û™YY
\Ú[œİ[˜ÙJ˜[YKİŠH[™[Š˜[YJHHNLŠBˆ\ÈH˜[YKœÜ]
	Î‰ÊBˆÚœ×Û™YY
[Š\ÊHOHÈ[™\ÖÌ—HOH	Ü›ÉÊBˆ™\İ[˜\[™

Úœ×Ü]
\ÖÌJKÚœ×Ü]
\ÖÌWJJJBˆÚœ×Û™YY
[ŠÙ]
İ›ÜˆËİ[ˆ™\İ[
JHOH[Š™\İ[
JBˆ™]\›ˆ\J™\İ[
B‚‚™YˆÚœ×ÙÜ›İ\
˜]ËÚY
N‚ˆ˜[YHH˜]Ë™XÛÙJ	Ø\ØÚZIË	ÜİšXİ	ÊKœİš\

BˆÚœ×Û™YY
˜[YKœİ\İÚ]
	Ì‹ÉÊH[™	×‰È›İ[ˆ˜[YJBˆ™[]]™HHÚœ×Ü]
˜[YVÌÎ—JBˆÚœ×Û™YY
™[]]™K™[™İÚ]
	ËÙØÚÙ\‹IÈ
ÈÚY
È	ËœØÛÜIÊHÜˆ™[]]™K™[™İÚ]
	ËÉÈ
ÈÚY
JBˆ™]\›ˆ™[]]™B‚‚™YˆÚœ×ØÚXÚ×Ú[š]
[ËÙX[
N‚ˆY[]HHÚœ×ÚY[]JÙX[ÉÚY[]I×JBˆ˜\ÙHH	ËÜ›ØËÉÈ
ÈİŠY[]VÉÚ[š]Y	×JBˆÚœ×Û™YY
Úœ×ÙÜ›İ\
[Ëœ™XY
˜\ÙH
È	ËØÙÜ›İ\	ÊKY[]VÉØÛÛZ[™\’Y	×JHOHÙX[ÉØÙÜ›İ\	×JBˆÚœ×Û™YY
Úœ×Üİ]Ü›İÊ[Ëœ™XY
˜\ÙH
È	ËÜİ]	ÊJVÉÜİ\	×HOHÙX[ÉÜİ\XÚÜÉ×JBˆÚœ×Û™YY
Úœ×ÙÜ›İ\
[Ëœ™XY
˜\ÙH
È	ËØÙÜ›İ\	ÊKY[]VÉØÛÛZ[™\’Y	×JHOHÙX[ÉØÙÜ›İ\	×JB‚‚™Yˆœ×Øš[™
Y[]Kš[™Ë
‹˜XÚÙ[™S›Û™KÛØÚÏWÚœ×İ[YK›[Û›İÛšXËYÙ]Û\ÏLL
N‚ˆˆˆ”š]˜]HÛ™K][YHÙX[Y\ˆ™\šYšYYØÚÙ\ˆY[]Kˆ™]™\ˆÙ\šX[^™H]ˆˆˆ‚ˆN‚ˆ[ÈHÒœĞYÙ]
˜XÚÙ[™ÜˆÒœÔ›ØÊ
KÛØÚËYÙ]Û\ÊBˆY[]HHÚœ×ÚY[]JY[]JBˆÚœ×Û™YY
Úœ×ÛÜË[˜[YJ
K›XXÚ[™HOH	Ş—Í	ÊBˆ[İ[ÈHÚœ×Øš[™Êš[™ÊBˆ˜\ÙHH	ËÜ›ØËÉÈ
ÈİŠY[]VÉÚ[š]Y	×JBˆÜ›İ\HÚœ×ÙÜ›İ\
[Ëœ™XY
˜\ÙH
È	ËØÙÜ›İ\	ÊKY[]VÉØÛÛZ[™\’Y	×JBˆİ\HÚœ×Üİ]Ü›İÊ[Ëœ™XY
˜\ÙH
È	ËÜİ]	ÊJVÉÜİ\	×BˆÙX[HÉÚY[]IÎˆY[]K	ØÙÜ›İ\	ÎˆÜ›İ\	Üİ\XÚÜÉÎˆİ\	Øš[™ÉÎˆ[İ[ßBˆÚœ×ØÚXÚ×Ú[š]
[ËÙX[
Bˆ™]\›ˆÙX[ˆ^Ù\^Ù\[Û‚ˆ™]\›ˆ›Û™B‚‚™YˆÚœ×ØØ[
˜]ÊN‚ˆ^H˜]Ë™XÛÙJ	Ø\ØÚZIË	ÜİšXİ	ÊKœİš\

BˆYˆ^OH	Ü[›š[™ÉÎ‚ˆ™]\›ˆ	Ü[›š[™ÉË›Û™Bˆ\ÈH^œÜ]

BˆÚœ×Û™YY
[Š\ÊH[ˆ
ËJJBˆYˆ\ÖÌHOH	ËLIÎ‚ˆÚœ×Û™YY
[Š\ÊHOHÈ[™[
Úœ×Ü™K™[X]Ú
‰ÊÎŒÌNXKYKQ—^ÌKMŸ_ÌNW^ÌKŒJIËŠH›Üˆˆ[ˆ\ÖÌN—JJBˆ™]\›ˆ	Û›×ÜŞ\ØØ[	Ë›Û™Bˆ[X™\ˆHÚœ×İZ[
\ÖÌKL
BˆÚœ×Û™YY
[Š\ÊHOHH[™[
Úœ×Ü™K™[X]Ú
‰ÊÎŒÌNXKYKQ—^ÌKMŸ_ÌNW^ÌKŒJIËŠH›Üˆˆ[ˆ\ÖÌN—JJBˆÚ[™\™ÈH”×ÔÖTĞĞSË™Ù]
[X™\‹
	Ûİ\‰Ë›Û™JJBˆ™H[
\ÖÌH
È\™×KMˆYˆ\ÖÌH
È\™×Kœİ\İÚ]
	Ì	ÊH[ÙHL
HYˆ\™È\È›İ›Û™H[ÙH›Û™BˆÚœ×Û™YY
™\È›Û™HÜˆH™ŠŠŒÌJBˆ™]\›ˆÚ[™™‚‚™YˆÚœ×Ù™[™›Ê˜]ÊN‚ˆ˜[Y\ÈHßBˆ›Üˆ[™H[ˆ˜]Ë™XÛÙJ	Ø\ØÚZIË	ÜİšXİ	ÊKœÜ][™\Ê
N‚ˆšY[ÈH[™KœÜ]

BˆYˆšY[È[™šY[ÖÌH[ˆ
	Û[ÚY‰Ë	Ú[›Î‰ÊN‚ˆÚœ×Û™YY
[ŠšY[ÊHOHˆ[™šY[ÖÌH›İ[ˆ˜[Y\ÊBˆ˜[Y\ÖÙšY[ÖÌWHHÚœ×İZ[
šY[ÖÌWJBˆÚœ×Û™YY
Ù]
˜[Y\ÊHOHÉÛ[ÚY‰Ë	Ú[›Î‰ßJBˆ™]\›ˆ˜[Y\Â‚‚™YˆÚœ×Û[İ[Ê˜]ÊN‚ˆ™\İ[HßBˆ[™\ÈH˜]Ë™XÛÙJ	İ]	Ë	ÜİšXİ	ÊKœÜ][™\Ê
BˆÚœ×Û™YY
[Š[™\ÊHHL
Bˆ›Üˆ[™H[ˆ[™\Î‚ˆYšYÚH[™KœÜ]
	ÈH	ÊBˆšY[ËZ[HYœÜ]

KšYÚœÜ]

BˆÚœ×Û™YY
[ŠšY[ÊHHˆ[™[ŠZ[
HOHÊBˆ[X™\ˆHÚœ×İZ[
šY[ÖÌJBˆÚœ×Û™YY
[X™\ˆ›İ[ˆ™\İ[
BˆœÈHZ[ÌBˆ™\İ[Û[X™\—HH
	Û™]ÛÜš×ÙœÉÈYˆœÈ[ˆ
	Û™œÉË	Û™œÍ	Ë	ØÚYœÉË	ÜÛXŒÉÊH[ÙBˆ	Ø›ØÚ×ÙœÉÈYˆœÈ[ˆ
	Ù^‰Ë	Ù^ÉË	Ù^	Ë	ŞœÉË	Ø™œÉË	Ş™œÉÊH[ÙBˆ	Ûİ™\›^IÈYˆœÈOH	Ûİ™\›^IÈ[ÙH	İ\œÉÈYˆœÈOH	İ\œÉÈ[ÙBˆ	Ù\ÙIÈYˆœÈOH	Ù\ÙIÈÜˆœËœİ\İÚ]
	Ù\ÙK‰ÊH[ÙH	Ûİ\‰ÊBˆ™]\›ˆ™\İ[‚‚™YˆÚœ×Ùš[WÛX™[
\™Ù]š[™ÊN‚ˆÈ^Xİš[H˜[Y\È[™\ˆXİX[™\šYšYY™XYÛ›Hš[™Ë™]™\ˆ˜\Ù[˜[YK[Û›K‚ˆX™[ÈHÙ]

Bˆ›ÜˆÜ˜Ëİ[ˆš[™Î‚ˆ˜[œÛ]YH\™Ù]Yˆ\™Ù]OHİÜˆ\™Ù]œİ\İÚ]
İ
È	ËÉÊH[ÙH
ˆİ
È\™Ù]Û[ŠÜ˜ÊN—HYˆ\™Ù]OHÜ˜ÈÜˆ\™Ù]œİ\İÚ]
Ü˜È
È	ËÉÊH[ÙH›Û™JBˆYˆ˜[œÛ]Y\È›Û™N‚ˆÛÛ[YBˆYˆİOH	ËØ\Ù]KÚÛ›İÛYÙKÙ[˜ŞXÛÜYXKØØ[İ[][Û‹]ŒKšœÛÛ‰È[™˜[œÛ]YOHİ‚ˆX™[Ë˜Y
	ØØ[İ[][Û‰ÊBˆYˆİOH	ËÜ[‹Ø]ØÙ[˜KXÚ[˜KYÙ[™\˜][Û‰Î‚ˆX]ÚHÚœ×Ü™K™[X]Ú
Úœ×Ü™K™\ØØ\Jİ
H
È‰ËÊ]Y\_]Z[ÊWœÜ[]IË˜[œÛ]Y
BˆYˆX]Ú‚ˆX™[Ë˜Y
	ØÚ[˜WÉÈ
ÈX]ÚÌWJBˆ›ÜˆX\šÙ][ˆ”×ÓPT’ÑUÖÌN—N‚ˆYˆİOH	ËÜ[‹Ø]ØÙ[˜KIÈ
ÈX\šÙ]
È	ËXØ][ÙÉÎ‚ˆX]ÚHÚœ×Ü™K™[X]Ú
Úœ×Ü™K™\ØØ\Jİ
H
È	ËÙÙ[™\˜][ÛœËÙÙ[—ÉÈ
ÈX\šÙ]
È‰×ÖÌKNWVÌNWJ—ÖÌKNWVÌNWJ‹Ê]Y\_]Z[ÊWœÜ[]IË˜[œÛ]Y
BˆYˆX]Ú‚ˆX™[Ë˜Y
X\šÙ]
È	×ÉÈ
ÈX]ÚÌWJBˆÚœ×Û™YY
[ŠX™[ÊHHJBˆ™]\›ˆ™^
]\ŠX™[ÊJHYˆX™[È[ÙH	İ[šÛ›İÛ‰Â‚‚™Yˆœ×ÜÛ˜\Úİ
ÙX[
‹˜XÚÙ[™S›Û™KÛØÚÏWÚœ×İ[YK›[Û›İÛšXËYÙ]Û\ÏLL
N‚ˆˆˆ”Ø[š]^™Y›Û‹X]ÛZXÈØœÙ\˜][ÛœÎÈ[H]XİYY[]HÚ[™ÙH˜Z[ÈÛÜÙYˆˆˆ‚ˆ[ÈH›Û™BˆN‚ˆ[ÈHÒœĞYÙ]
˜XÚÙ[™ÜˆÒœÔ›ØÊ
KÛØÚËYÙ]Û\ÊBˆÚœ×Û™YY
\Ú[œİ[˜ÙJÙX[Xİ
H[™Ù]
ÙX[
HOHÉÚY[]IË	ØÙÜ›İ\	Ë	Üİ\XÚÜÉË	Øš[™ÉßJBˆÚœ×Û™YY
\JÙX[ÉÜİ\XÚÜÉ×JH\È[[™HÙX[ÉÜİ\XÚÜÉ×HŠŠLÊBˆÚœ×Û™YY
\Ú[œİ[˜ÙJÙX[ÉØš[™É×K\JH[™[ŠÙX[ÉØš[™É×JHHÌŠBˆÚœ×Û™YY
[
\Ú[œİ[˜ÙJZ\‹\JH[™[ŠZ\ŠHOHˆ›ÜˆZ\ˆ[ˆÙX[ÉØš[™É×JJBˆÚœ×Û™YY
Úœ×Øš[™ÊÜÜ˜È
È	Î‰È
Èİ
È	Îœ›ÉÈ›ÜˆÜ˜Ëİ[ˆÙX[ÉØš[™É×WJHOHÙX[ÉØš[™É×JBˆÚœ×Û™YY
Úœ×ÛÜË[˜[YJ
K›XXÚ[™HOH	Ş—Í	ÊBˆÚœ×ØÚXÚ×Ú[š]
[ËÙX[
BˆÚYHÙX[ÉÚY[]I×VÉØÛÛZ[™\’Y	×BˆÜ›İ\HÚœ×ÙÜ›İ\

	Ì‰È
ÈÙX[ÉØÙÜ›İ\	×JK™[˜ÛÙJ
KÚY
BˆY[X™\œ×Ü]H	ËÜŞ\ËÙœËØÙÜ›İ\	È
ÈÜ›İ\
È	ËØÙÜ›İ\œ›ØÜÉÂˆY[X™\œ×Ü˜]ÈH[Ëœ™XY
Y[X™\œ×Ü]MŠBˆY[X™\œÈH\JÛÜY
Úœ×İZ[
‹ŠŠŒÌHHJH›Üˆˆ[ˆY[X™\œ×Ü˜]Ë™XÛÙJ	Ø\ØÚZIÊKœÜ][™\Ê
JJBˆÚœ×Û™YY
[ŠY[X™\œÊHH[™[ŠÙ]
Y[X™\œÊJHOH[ŠY[X™\œÊH[™Y[X™\œÖÌHˆˆ[™ÙX[ÉÚY[]I×VÉÚ[š]Y	×H[ˆY[X™\œÊBˆXY\œË™XYË\Ú×ÜÙ]Ë›İÜË[İ[×Ü˜]ÈHßKßKßK×KßBˆ›ÜˆY[ˆY[X™\œÎ‚ˆ˜\ÙHH	ËÜ›ØËÉÈ
ÈİŠY
BˆÚœ×Û™YY
Úœ×ÙÜ›İ\
[Ëœ™XY
˜\ÙH
È	ËØÙÜ›İ\	ÊKÚY
HOHÜ›İ\
BˆXY\ˆHÚœ×Üİ]Ü›İÊ[Ëœ™XY
˜\ÙH
È	ËÜİ]	ÊJBˆ\ÚÜÈH[Ë\ÚÜÊY
BˆÚœ×Û™YY
Y[ˆ\ÚÜÈ[™[Š\ÚÜÊHOHXY\–Éİ™XYÉ×H[™[Š›İÜÊH
È[Š\ÚÜÊHH
BˆXY\œÖÜYK\Ú×ÜÙ]ÖÜYHHXY\‹\ÚÜÂˆ›ÜˆY[ˆ\ÚÜÎ‚ˆ\ÚÈH˜\ÙH
È	Ëİ\ÚËÉÈ
ÈİŠY
BˆÚœ×Û™YY
Úœ×ÙÜ›İ\
[Ëœ™XY
\ÚÈ
È	ËØÙÜ›İ\	ÊKÚY
HOHÜ›İ\
Bˆ›İÈHÚœ×Üİ]Ü›İÊ[Ëœ™XY
\ÚÈ
È	ËÜİ]	ÊJBˆÚœ×Û™YY
YOHYÜˆ›İÖÉÜİ\	×HOHXY\–ÉÜİ\	×JBˆ™XYÖÊYY
WHH›İÂˆ›İÜË˜\[™

YY\ÚË›İÖÉÜİ]I×JJBˆØ[™Y]\ÈHÛÜY

ˆ›Üˆˆ[ˆ›İÜÈYˆ–Ì×HOH	Ñ	ÈÜˆ–Ì×HOH	ÔÉÈ[™–ÌHOH–ÌWJKˆÙ^O[[X™Hˆ
–Ì×HOH	Ñ	Ë–ÌK–ÌWJJBˆÙ[XİYHØ[™Y]\ÖÎBˆØZ]ËØ[ÈHXİ™œ›ÛZÙ^\Ê”×ÕĞRUË
KXİ™œ›ÛZÙ^\Ê”×ĞĞSË
Bˆš[\Ëš[\Ş\İ[\ÈHXİ™œ›ÛZÙ^\Ê”×Ñ’STË
KXİ™œ›ÛZÙ^\Ê”×Ñ”Ë
BˆØœÙ\˜][ÛœÈH×Bˆ›ÜˆYY\ÚËØœÙ\™YÜİ]H[ˆÙ[XİY‚ˆN‚ˆŞ[X›ÛH[Ëœ™XY
\ÚÈ
È	ËİØÚ[‰ËMŠK™XÛÙJ	Ø\ØÚZIË	ÜİšXİ	ÊKœİš\

BˆÚœ×Û™YY
›ÛÛ
Úœ×Ü™K™[X]Ú
‰ÖØK^KVŒNW×^ÌKLIËŞ[X›Û
JJBˆØZ]H”×ÕĞRUÔÖSP“ÓË™Ù]
Ş[X›Û	Ûİ\‰ÊBˆ^Ù\\›Z\ÜÚ[Û‘\œ›Ü‚ˆØZ]H	İ[˜]˜Z[X›IÂˆN‚ˆŞ\ØØ[H[Ëœ™XY
\ÚÈ
È	ËÜŞ\ØØ[	ËL
BˆÚ[™[X™\ˆHÚœ×ØØ[
Ş\ØØ[
Bˆ^Ù\\›Z\ÜÚ[Û‘\œ›Ü‚ˆŞ\ØØ[Ú[™[X™\ˆH›Û™K	İ[˜]˜Z[X›IË›Û™Bˆœ×ÚÚ[™Hš[WÚÚ[™H	İ[˜]˜Z[X›IÈYˆÚ[™OH	İ[˜]˜Z[X›IÈ[ÙH	Û›İØ\XØX›IÂˆYˆ[X™\ˆ\È›İ›Û™N‚ˆ[İ[×Ü˜]Öİ\Ú×HH[Ëœ™XY
\ÚÈ
È	ËÛ[İ[[™›ÉËMLÍŠBˆ[İ[HÚœ×Û[İ[Ê[İ[×Ü˜]Öİ\Ú×JBˆ[™›×Ü]H\ÚÈ
È	ËÙ™[™›ËÉÈ
ÈİŠ[X™\ŠBˆ[™›ÈHÚœ×Ù™[™›Ê[Ëœ™XY
[™›×Ü]MŠJBˆ\™Ù]H[Ë›[šÊYY[X™\ŠBˆœ×ÚÚ[™H[İ[™Ù]
[™›ÖÉÛ[ÚY‰×K	İ[šÛ›İÛ‰ÊBˆš[WÚÚ[™HÚœ×Ùš[WÛX™[
\™Ù]ÙX[ÉØš[™É×JBˆÚœ×Û™YY
[Ë›[šÊYY[X™\ŠHOH\™Ù][™Úœ×Ù™[™›Ê[Ëœ™XY
[™›×Ü]MŠJHOH[™›ÊBˆYˆŞ\ØØ[\È›İ›Û™N‚ˆÚœ×Û™YY
[Ëœ™XY
\ÚÈ
È	ËÜŞ\ØØ[	ËL
HOHŞ\ØØ[
BˆØZ]ÖİØZ]H
ÏHBˆØ[ÖÚÚ[™H
ÏHBˆš[\Ş\İ[\ÖÙœ×ÚÚ[™H
ÏHBˆš[\ÖÙš[WÚÚ[™H
ÏHBˆØœÙ\˜][ÛœË˜\[™
ÉÜİ]IÎˆØœÙ\™YÜİ]K	İØZ]Ø]YÛÜIÎˆØZ]	ÜŞ\ØØ[Ú[™	ÎˆÚ[™ˆ	Ùš[\Ş\İ[RÚ[™	Îˆœ×ÚÚ[™	Ùš[SX™[	Îˆš[WÚÚ[™JBˆ›ÜˆY[ˆY[X™\œÎ‚ˆ˜\ÙHH	ËÜ›ØËÉÈ
ÈİŠY
BˆÚœ×Û™YY
[Ë\ÚÜÊY
HOH\Ú×ÜÙ]ÖÜYJBˆ›ÜˆY[ˆ\Ú×ÜÙ]ÖÜYN‚ˆ\ÚÈH˜\ÙH
È	Ëİ\ÚËÉÈ
ÈİŠY
BˆÚœ×Û™YY
Úœ×Üİ]Ü›İÊ[Ëœ™XY
\ÚÈ
È	ËÜİ]	ÊJVÉÜİ\	×HOH™XYÖÊYY
WVÉÜİ\	×JBˆÚœ×Û™YY
Úœ×ÙÜ›İ\
[Ëœ™XY
\ÚÈ
È	ËØÙÜ›İ\	ÊKÚY
HOHÜ›İ\
BˆYˆ\ÚÈ[ˆ[İ[×Ü˜]Î‚ˆÚœ×Û™YY
[Ëœ™XY
\ÚÈ
È	ËÛ[İ[[™›ÉËMLÍŠHOH[İ[×Ü˜]Öİ\Ú×JBˆY\ˆHÚœ×Üİ]Ü›İÊ[Ëœ™XY
˜\ÙH
È	ËÜİ]	ÊJBˆÚœ×Û™YY
Y\–ÉÜİ\	×HOHXY\œÖÜYVÉÜİ\	×H[™Y\–Éİ™XYÉ×HOHXY\œÖÜYVÉİ™XYÉ×JBˆÚœ×Û™YY
Úœ×ÙÜ›İ\
[Ëœ™XY
˜\ÙH
È	ËØÙÜ›İ\	ÊKÚY
HOHÜ›İ\
BˆÚœ×Û™YY
\JÛÜY
Úœ×İZ[
‹ŠŠŒÌHHJH›Üˆˆ[ˆ[Ëœ™XY
Y[X™\œ×Ü]MŠK™XÛÙJ	Ø\ØÚZIÊKœÜ][™\Ê
JJHOHY[X™\œÊBˆÚœ×ØÚXÚ×Ú[š]
[ËÙX[
Bˆ[Ë˜ÚXÚÊ
Bˆ™]\›ˆÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ”×ÒÒS‘	Üİ]IÎˆ	Ü™XY	Ë	Ø]ÛZXÉÎˆ˜[ÙK	Ù[\ÙY\ÉÎˆ[Ë™[\ÙY

Kˆ	Ü›ØÔ™XYÉÎˆ[Ëœ™XYË	Ü›ØĞ]\ÉÎˆ[Ë˜]\Ëˆ	ÛXY\œÉÎˆÉÛØœÙ\™Y	Îˆ[ŠXY\œÊK	Üİ]\ÉÎˆÚÎˆİ[J–ÉÜİ]I×HOHÈ›Üˆˆ[ˆXY\œË˜[Y\Ê
JH›ÜˆÈ[ˆ”×ÔÕUTß_Kˆ	İ™XYÉÎˆÉÛØœÙ\™Y	Îˆ[Š™XYÊK	Üİ]\ÉÎˆÚÎˆİ[J–ÉÜİ]I×HOHÈ›Üˆˆ[ˆ™XYË˜[Y\Ê
JH›ÜˆÈ[ˆ”×ÔÕUTß_Kˆ	ÙXYÛ›ÜÙY™XYÉÎˆ[ŠÙ[XİY
K	İ[š[œÜXİYØZ]\œÉÎˆİ[J–Ì×H[ˆ
	Ñ	Ë	ÔÉÊH›Üˆˆ[ˆ›İÜÊHH[ŠÙ[XİY
Kˆ	İØZ]Ø]YÛÜšY\ÉÎˆØZ]Ë	ÜŞ\ØØ[Ú[™ÉÎˆØ[Ë	Ùš[\Ş\İ[RÚ[™ÉÎˆš[\Ş\İ[\Ë	Ùš[SX™[ÉÎˆš[\Ëˆ	ÛØœÙ\˜][ÛœÉÎˆØœÙ\˜][ÛœßBˆ^Ù\^Ù\[Û‚ˆ™]\›ˆÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ”×ÒÒS‘	Üİ]IÎˆ	İ[˜]˜Z[X›IËˆ	Ù[\ÙY\ÉÎˆ[Ë™[\ÙY

HYˆ[È\È›İ›Û™H[ÙHˆ	Ü›ØÔ™XYÉÎˆ[Ëœ™XYÈYˆ[È\È›İ›Û™H[ÙH	Ü›ØĞ]\ÉÎˆ[Ë˜]\ÈYˆ[È\È›İ›Û™H[ÙHBˆÈS‘VPÕÍˆ’UUH“ĞÈĞ”ÑT•‘T‚‚ˆÈ‘QÒSˆVPÕÍˆTSˆĞS‘QUHĞT“UTˆˆˆ‘^XİÍˆš]˜]HØ[™Y]HØ]NÈ[X™YY™\˜˜][H[ˆ™[X\ÙKZÜİœK‚‚“›È[HÚ[Ûİ\˜ÙH™Yœ™\Ú[\›˜]H]][XØ][ÛˆÜˆØ[\‹\Ù[XİYT“‚•Hİ\œ›İ[™[™ÈÜİİÛœÈHØ[™Y]K™]Z[™YÛ˜\ÚİX\ÙH[™›Û˜XÚË‚ˆˆˆ‚‚š[\Ü\Y™\ÜÈ\È˜İ×Ú\Y™\ÜÂ™œ›ÛH[œ\œÙ\ˆ[\ÜS\œÙ\ˆ\È˜İÒ[\œÙ\‚‚’TS—ĞĞS‘QUWÕĞT“UTÔÓPÖHH	Ú˜\[‹\š]˜]KXØ[™Y]KXÛİ[]ŒIÂ’TS—ĞĞS‘QUWÕĞT“UTÔÑPÓÓ‘ÈHŒ
ˆŒ’TS—ĞĞS‘QUWÒÔÑPÓÓ‘ÈHÉÜÜÜ‰ÎK	ØÛİ[	ÎŒMK	Û\İ	ÎŒÌB’TS—ĞĞS‘QUWĞĞSÔÑPÓÓ‘ÈHÍB’TS—ĞĞS‘QUWÓPVĞ–UTÈHŒ
ˆL
ˆL’TS—ĞĞS‘QUWĞTÑWÔUQT–WÒTÒHÚJœÛÛ—Ø]\ÊÉØÚ]IÎ‰ô't/´,´/´.´`ô-ô/t-ta´.‰Ë	Ùš]™IÎ‰Ø]Ù	Ë	ÛX\šÙ]	Î‰Ú˜\[‰ßJJB‚‚˜Û\ÜÈÒ˜\[Ø[™Y]SÜ[Û˜[XY[™J˜\ÙQ^Ù\[ÛŠN‚ˆ\ÜÂ‚‚™Yˆ˜\[—ØØ[™Y]WÛÜ[Û˜[
Ü\˜][ÛŠN‚ˆˆˆ›İ[™Ü[Û˜[›ØÈØœÙ\˜][ÛˆÚ]İ]X\ÚÚ[™ÈØ[˜Ù[][ÛˆÜˆØ]\Ëˆˆˆ‚ˆ™[XZ[š[™Ë[\˜[HÚYÛ˜[™Ù]][Y\ŠÚYÛ˜[’USQT—Ô‘PS
BˆYˆ[\˜[OHÜˆ™[XZ[š[™È‚ˆ™]\›ˆ›Û™Bˆ™]š[İ\ÈHÚYÛ˜[™Ù]ÚYÛ˜[
ÚYÛ˜[”ÒQĞS“JBˆİ\YH[YK›[Û›İÛšXÊ
Bˆ™\İ[H›Û™BˆÜšYÚ[˜[Ù\œ›ÜˆH›Û™BˆYˆ™\İÜ™J
N‚ˆÚYÛ˜[œÙ]][Y\ŠÚYÛ˜[’USQT—Ô‘PS
BˆÚYÛ˜[œÚYÛ˜[
ÚYÛ˜[”ÒQĞS“K™]š[İ\ÊBˆYˆ™[XZ[š[™Èˆ‚ˆÚYÛ˜[œÙ]][Y\ŠÚYÛ˜[’USQT—Ô‘PSX^
ŒK™[XZ[š[™ËJ[YK›[Û›İÛšXÊ
K\İ\Y
JJBˆN‚ˆN‚ˆÚYÛ˜[œÚYÛ˜[
ÚYÛ˜[”ÒQĞS“K[X™H
—Îˆ
È›ÜˆÈ[ˆ

JK›İÊÒ˜\[Ø[™Y]SÜ[Û˜[XY[™J
JJBˆÚYÛ˜[œÙ]][Y\ŠÚYÛ˜[’USQT—Ô‘PSJBˆ™\İ[HÜ\˜][ÛŠ
Bˆ^Ù\˜\ÙQ^Ù\[Ûˆ\È\œ›Ü‚ˆÜšYÚ[˜[Ù\œ›ÜˆH\œ›Ü‚ˆš[˜[N‚ˆ™\İÜ™J
Bˆ^Ù\Ò˜\[Ø[™Y]SÜ[Û˜[XY[™N‚ˆÈHÛ™K\ÚİÜ[Û˜[[\›HX^H\œš]™H\š[™È]ÈİÛˆÛX[\ˆ™]BˆÈ™\İÜ˜][Û‹™\Ù\š[™È[HX\›Y\ˆT“KÒTØÛÛ›Û^Ù\[Û‹‚ˆ™\İÜ™J
BˆYˆÜšYÚ[˜[Ù\œ›Üˆ\È›Û™N‚ˆÜšYÚ[˜[Ù\œ›ÜˆHÒ˜\[Ø[™Y]SÜ[Û˜[XY[™J
BˆYˆ\Ú[œİ[˜ÙJÜšYÚ[˜[Ù\œ›Ü‹™[X\ÙQ\œ›ÜŠN‚ˆ˜Z\ÙHÜšYÚ[˜[Ù\œ›Ü‚ˆYˆ\Ú[œİ[˜ÙJÜšYÚ[˜[Ù\œ›Ü‹
Ò˜\[Ø[™Y]SÜ[Û˜[XY[™K^Ù\[ÛŠJN‚ˆ™]\›ˆ›Û™BˆYˆÜšYÚ[˜[Ù\œ›Üˆ\È›İ›Û™N‚ˆ˜Z\ÙHÜšYÚ[˜[Ù\œ›Ü‚ˆ™]\›ˆ™\İ[‚‚™Yˆ˜\[—ØØ[™Y]WÜØ[\Jİ]K\ÙK›Ü˜ÙOQ˜[ÙJN‚ˆ›İÈH[YK›[Û›İÛšXÊ
BˆYˆ›İ›Ü˜ÙH[™›İÈHİ]K™Ù]
	ÜØ[\Y]	ËLL
HÌ‚ˆ™]\›‚ˆØœÙ\˜][ÛˆH˜\[—ØØ[™Y]WÛÜ[Û˜[
[X™Nšœ×ÜÛ˜\Úİ
İ]K™Ù]
	Ü›ØÔÙX[	ÊJJBˆØ[\HHÉÜ\ÙIÎœ\ÙK	ØÚXÚÙY]	Îš˜\[—ØØ[™Y]Wİ[YJ
Kˆ	Ù[\ÙY\ÉÎœ›İ[™

[YK›[Û›İÛšXÊ
K\İ]VÉÜİ\Y	×JJŒL
Kˆ	Üİ]IÎ›ØœÙ\˜][Û‹™Ù]
	Üİ]IË	İ[˜]˜Z[X›IÊHYˆ\Ú[œİ[˜ÙJØœÙ\˜][Û‹Xİ
H[ÙH	İ[˜]˜Z[X›IËˆ	ÛØœÙ\˜][Û‰Î›ØœÙ\˜][ÛŸBˆØ[\\ÈHİ]KœÙ]Y˜][
	ÜØ[\\ÉË×JBˆØ[\\Ë˜\[™
Ø[\JBˆYˆ[ŠØ[\\ÊHˆN‚ˆ[Ø[\\ÖÌWBˆİ]VÉÜØ[\Y]	×HH›İÂ‚‚™Yˆ˜\[—ØØ[™Y]WÙ˜Z[\™Jİ]K[‹İ\\œ›ÜŠN‚ˆÛÙHHİŠ\œ›ÜŠHYˆ\Ú[œİ[˜ÙJ\œ›Ü‹™[X\ÙQ\œ›ÜŠH[ÙH	ØÚ[˜WÚÜİÛÜ\˜][Û—Ù˜Z[Y	ÂˆYˆ›İ
™K™[X]Ú
‰ØÚ[˜WÚÜİÚ˜\[—ØØ[™Y]WÖØK^—×JÉËÛÙJHÜˆÛÙH[‚ˆ
	ØÚ[˜WÚÜİØØ[™Y]WØÚ[™ÙY	Ë	ØÚ[˜WÚÜİÜ™]Z[™YØÚ[™ÙY	Ë	ØÚ[˜WÚÜİÚ[™Ü™\Ü×ØÚ[™ÙY	Ëˆ	ØÚ[˜WÚÜİÚX[ÚY[]IË	ØÚ[˜WÚÜİÚÜ™\ÜÛœÙIË	ØÚ[˜WÚÜİİ\›Z[˜]Y	Ë	ØÚ[˜WÚÜİÙ\ØÛÛ›™XİY	ÊJN‚ˆÛÙHH	ØÚ[˜WÚÜİÛÜ\˜][Û—Ù˜Z[Y	Âˆ™]\›ˆÉİ™\œÚ[Û‰ÎŒK	ÚÚ[™	Î‰Ú˜\[‹XØ[™Y]KY˜Z[\™K]ŒIË	ÜÛXŞIÎ’TS—ĞĞS‘QUWÕĞT“UTÔÓPÖKˆ	Ü[[YTÚIÎœ[–ÉÜ[[YTÚI×K	ØÛÛ›Û\”ÚIÎœ[–ÉØÛÛ›Û\”ÚI×K	Ú[XYÙRY	Îœ[–ÉÚ[XYÙRY	×Kˆ	Û›Û˜ÙTÚLM‰ÎœÚJ[–ÉÛ›Û˜ÙI×K™[˜ÛÙJ
JK	ØØ[™Y]TÚLM‰Îœİ]K™Ù]
	ØØ[™Y]TÚLM‰ÊKˆ	Üİ\	Îœİ\	Ù˜Z[Y]	Îš˜\[—ØØ[™Y]Wİ[YJ
K	Ù[\ÙY\ÉÎœ›İ[™

[YK›[Û›İÛšXÊ
K\İ]VÉÜİ\Y	×JJŒL
Kˆ	Ù\œ›ÜÛÙIÎ˜ÛÙK	Ú[™Ü™\ÜÔİÚ]ÚY	Î‘˜[ÙK	ÜØ[\\ÉÎ˜ÛÜK™Y\ÛÜJİ]K™Ù]
	ÜØ[\\ÉË×JJ_B‚‚™Yˆ˜\[—ØØ[™Y]WÛØœÙ\˜][ÛŠİ]K[‹İ\
N‚ˆ™]\›ˆÉİ™\œÚ[Û‰ÎŒK	ÚÚ[™	Î‰Ú˜\[‹XØ[™Y]K[ØœÙ\˜][Û‹]ŒIË	ÜÛXŞIÎ’TS—ĞĞS‘QUWÕĞT“UTÔÓPÖKˆ	Ü[[YTÚIÎœ[–ÉÜ[[YTÚI×K	ØÛÛ›Û\”ÚIÎœ[–ÉØÛÛ›Û\”ÚI×K	Ú[XYÙRY	Îœ[–ÉÚ[XYÙRY	×Kˆ	Û›Û˜ÙTÚLM‰ÎœÚJ[–ÉÛ›Û˜ÙI×K™[˜ÛÙJ
JK	ØØ[™Y]TÚLM‰Îœİ]K™Ù]
	ØØ[™Y]TÚLM‰ÊKˆ	Üİ\	Îœİ\	ÛØœÙ\™Y]	Îš˜\[—ØØ[™Y]Wİ[YJ
K	Ù[\ÙY\ÉÎœ›İ[™

[YK›[Û›İÛšXÊ
K\İ]VÉÜİ\Y	×JJŒL
Kˆ	Ú[™Ü™\ÜÔİÚ]ÚY	Î‘˜[ÙK	ÜØ[\\ÉÎ˜ÛÜK™Y\ÛÜJİ]K™Ù]
	ÜØ[\\ÉË×JJ_B‚‚™Yˆ˜\[—ØØ[™Y]WÜÛXŞJ[ŠN‚ˆ™]\›ˆ˜\[—ØÛÛXš[™YÚY[]J[ŠH[™ˆ[‹™Ù]
	Ú˜\[Ø[™Y]UØ\›]\ÛXŞIÊHOHTS—ĞĞS‘QUWÕĞT“UTÔÓPÖB‚‚™Yˆ˜\[—ØØ[™Y]Wİ[YJ
N‚ˆ™]\›ˆ]][YK™]][YK››İÊ]][YK[Y^›Û™K]ÊKš\ÛÙ›Ü›X]
[Y\ÜXÏIÛZ[\ÙXÛÛ™ÉÊKœ™\XÙJ	ÊÌŒ	Ë	Ö‰ÊB‚‚™Yˆ˜\[—ØØ[™Y]WÜ]Y\WÚ\Ú
[™JN‚ˆ™YY
[™H[ˆ
	ØÛÛXš[™Y	Ë	Ø˜\ÙIÊK	Ú˜\[—ØØ[™Y]WÛ[™IÊBˆ™]\›ˆTS—ĞÓÓP’S‘QÔUQT–WÒTÒYˆ[™HOH	ØÛÛXš[™Y	È[ÙHTS—ĞĞS‘QUWĞTÑWÔUQT–WÒTÒ‚‚™Yˆ˜\[—ØØ[™Y]WÜ›İ]J[™KÚ[™
N‚ˆ™YY
[™H[ˆ
	ØÛÛXš[™Y	Ë	Ø˜\ÙIÊH[™Ú[™[ˆ
	ÜÜÜ‰Ë	ØÛİ[	Ë	Û\İ	ÊK	Ú˜\[—ØØ[™Y]WÜ›İ]IÊBˆYˆÚ[™OH	ØÛİ[	Î‚ˆ™]\›ˆ˜\[—ØÛÛXš[™YØÛİ[İ\›

HYˆ[™HOH	ØÛÛXš[™Y	È[ÙH˜\[—Ùš]™WÜØØ[\—ØÛİ[İ\›

Bˆ]Y\HHÊ	Ùš]™IË	Ø]Ù	ÊWBˆYˆ[™HOH	ØÛÛXš[™Y	Î‚ˆ]Y\H
ÏHÊ	ÜİÙ\•ÉË	ÌMŒ	ÊK
	ÚYTØ[˜İ[Û™Y	Ë	ÌIÊWBˆ]Y\H
ÏHÊ	ØÚ]IË	ô't/´,´/´.´`ô-ô/t-ta´.‰ÊWBˆYˆÚ[™OH	Û\İ	Î‚ˆ]Y\H
ÏHÊ	ÛX\šÙ]	Ë	Ú˜\[‰ÊK
	ÜYÙTÚ^™IË	Ì	ÊK
	ÜYÙIË	ÌIÊWBˆ™]\›ˆ
	ËØØ\œËÚ˜\[ÉÈYˆÚ[™OH	ÜÜÜ‰È[ÙH	ËØ\KØØ][ÙËÜÙX\˜ÚÉÊH
È\›[˜ÛÙJ]Y\JB‚‚™Yˆ˜\[—ØØ[™Y]WÚ
Ü›İ]KÚ[™
N‚ˆˆˆ“Û™Hš^YÜ™[˜\HÑUÈ›İ[™Y›ÙH[™İ[Ø[XÛØÚÈ™XY[YKˆˆˆ‚ˆ™YY
\JÜ
H\È[[™ÌHÜHÌL[™Ú[™[ˆ
	ÜÜÜ‰Ë	ØÛİ[	Ë	Û\İ	ÊBˆ[™›İ]H[ˆÚ˜\[—ØØ[™Y]WÜ›İ]J[™KÚ[™
H›Üˆ[™H[ˆ
	ØÛÛXš[™Y	Ë	Ø˜\ÙIÊ_K	Ú˜\[—ØØ[™Y]WÚÜØÛÜIÊBˆÈØ[YH]][XØ]YÔÒ\›ŞH›İ™[˜[˜ÙH\ÈH™]šY]ÙY\™›Ü›X[˜ÙBˆÈ[\‹ˆ™]™\ˆ\ÙHHÚÜÙ[ˆš\Ú]Ü‹Ù\™\ˆY™\ÜÈÜˆÛÜ˜XÚÈY[]K‚ˆY\—ÙšY[ÈHÜË™[š\›Û‹™Ù]
	ÔÔÒĞÓÓ“‘PÕSÓ‰Ë	ÉÊKœÜ]

Bˆ™YY
[ŠY\—ÙšY[ÊHOH	Ú˜\[—ØØ[™Y]WÜY\—ÛZ\ÜÚ[™ÉÊBˆN‚ˆY\ˆH˜İ×Ú\Y™\ÜËš\ØY™\ÜÊY\—ÙšY[ÖÌJBˆ^Ù\˜[YQ\œ›Ü‚ˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİÚ˜\[—ØØ[™Y]WÜY\—Ú[˜[Y	ÊHœ›ÛH›Û™Bˆ™YY
Y\‹š\×ÙÛØ˜[	Ú˜\[—ØØ[™Y]WÜY\—Û›İÜX›XÉÊBˆXY[™HH[YK›[Û›İÛšXÊ
H
ÈTS—ĞĞS‘QUWÒÔÑPÓÓ‘ÖÚÚ[™BˆÛÛ›™Xİ[ÛˆH˜ÛY[’ÛÛ›™Xİ[ÛŠ	ÌLËŒŒŒIËÜ[Y[İ]RTS—ĞĞS‘QUWÒÔÑPÓÓ‘ÖÚÚ[™JBˆN‚ˆÛÛ›™Xİ[Û‹œ™\]Y\İ
	ÑÑU	Ë›İ]KXY\œÏ^ÉÒÜİ	Î‰Ø]ØÙ[˜K˜ÛÛIË	ĞXØÙ\	Î‰İ^Ú[	ÈYˆÚ[™OH	ÜÜÜ‰È[ÙH	Ø\XØ][Û‹ÚœÛÛ‰Ëˆ	ĞXØÙ\Q[˜ÛÙ[™ÉÎ‰ÚY[]IË	ĞÛÛ›™Xİ[Û‰Î‰ØÛÜÙIË	ÖT™X[RT	ÎœİŠY\Š_JBˆ™\ÜÛœÙHHÛÛ›™Xİ[Û‹™Ù]™\ÜÛœÙJ
Bˆ^XİYÛZ[YHH	İ^Ú[	ÈYˆÚ[™OH	ÜÜÜ‰È[ÙH	Ø\XØ][Û‹ÚœÛÛ‰Âˆ™YY
™\ÜÛœÙKœİ]\ÈOHŒ[™™\ÜÛœÙK™Ù]XY\Š	ĞÛÛ[U\IË	ÉÊKœÜ]
	ÎÉËJVÌKœİš\

K›İÙ\Š
HOH^XİYÛZ[YBˆ[™™\ÜÛœÙK™Ù]XY\Š	ĞÛÛ[Q[˜ÛÙ[™ÉË	ÚY[]IÊK›İÙ\Š
HOH	ÚY[]IË	Ú˜\[—ØØ[™Y]WÚÜ™\ÜÛœÙIÊBˆÚ[šÜËÚ^™HH×KˆÚ[HYN‚ˆYˆ™\ÜÛœÙKš\ØÛÜÙY

N‚ˆœ™XZÂˆ™[XZ[š[™ÈHXY[™HH[YK›[Û›İÛšXÊ
Bˆ™YY
™[XZ[š[™Èˆ	Ú˜\[—ØØ[™Y]WÚÙXY[™IÊBˆÛØÚÈHÛÛ›™Xİ[Û‹œÛØÚÈÜˆÙ]]ŠÙ]]Š™\ÜÛœÙK™œ	Ü˜]ÉË›Û™JK	×ÜÛØÚÉË›Û™JBˆ™YY
ÛØÚÈ\È›İ›Û™K	Ú˜\[—ØØ[™Y]WÚÜÛØÚÙ]	ÊBˆÛØÚËœÙ][Y[İ]
™[XZ[š[™ÊBˆÚ[šÈH™\ÜÛœÙKœ™XYJZ[Š
ˆLTS—ĞĞS‘QUWÓPVĞ–UTÈ
ÈHHÚ^™JJBˆYˆ›İÚ[šÎ‚ˆœ™XZÂˆÚ[šÜË˜\[™
Ú[šÊNÈÚ^™H
ÏH[ŠÚ[šÊBˆ™YY
Ú^™HHTS—ĞĞS‘QUWÓPVĞ–UTË	Ú˜\[—ØØ[™Y]WÚÜÚ^™IÊBˆ™YY
Ú^™Hˆ[™[YK›[Û›İÛšXÊ
HHXY[™K	Ú˜\[—ØØ[™Y]WÚÙXY[™IÊBˆ˜]ÈH‰ÉËš›Ú[ŠÚ[šÜÊBˆ™]\›ˆ˜]ËÉÚİ]\ÉÎŒŒ	ÛZ[YPØ]YÛÜIÎ‰Ú[	ÈYˆÚ[™OH	ÜÜÜ‰È[ÙH	ÚœÛÛ‰Ëˆ	Ø›ÙTÚLM‰ÎœÚJ˜]ÊK	Ø]\ÉÎ›[Š˜]Ê_Bˆ^Ù\
[Y[İ]\œ›Ü‹ÛØÚÙ][Y[İ]
N‚ˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİÚ˜\[—ØØ[™Y]WÚÙXY[™IÊHœ›ÛH›Û™Bˆš[˜[N‚ˆÛÛ›™Xİ[Û‹˜ÛÜÙJ
B‚‚™Yˆ˜\[—ØØ[™Y]WÜÜÜŠ˜]ÊN‚ˆÈH˜]]™HXZ[ˆ[››İ][Ûˆ^ÜÙ\ÈXİX[ÔÔˆ\œ›ÜœÈÚ]İ]\œÚ[™ÈBˆÈ›YÚİ™X[K[™[[™ÈHXÚÙ]Üˆ\ØÛÜÚ[™È™\ÜÛœÙH^‚ˆÛ\ÜÈ\œÙ\Š˜İÒ[\œÙ\ŠN‚ˆYˆ×Ú[š]×ÊÙ[ŠN‚ˆİ\\Š
K—×Ú[š]×ÊÛÛ™\ØÚ\œ™YœÏUYJBˆÙ[‹˜Ø][ÙÜÈH×BˆYˆ[™WÜİ\YÊÙ[‹YË]œÊN‚ˆ˜[Y\ÈHXİ
]œÊBˆYˆYÈOH	ÛXZ[‰È[™	ØXËXZ™\ËXØ][ÙÉÈ[ˆ˜[Y\Ë™Ù]
	ØÛ\ÜÉË	ÉÊKœÜ]

N‚ˆ™YY
[Š˜[Y\ÊHOH[Š]œÊK	Ú˜\[—ØØ[™Y]WÜÜÜ—Ø]šX]\ÉÊBˆÙ[‹˜Ø][ÙÜË˜\[™
˜[Y\ÊBˆ\œÙ\ˆH\œÙ\Š
BˆN‚ˆ\œÙ\‹™™YY
˜]Ë™XÛÙJ	İ]‹N	ÊJNÈ\œÙ\‹˜ÛÜÙJ
Bˆ^Ù\
˜[YQ\œ›Ü‹[šXÛÙQ\œ›ÜŠN‚ˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİÚ˜\[—ØØ[™Y]WÜÜÜ—Ú[	ÊHœ›ÛH›Û™Bˆ™YY
[Š\œÙ\‹˜Ø][ÙÜÊHOHK	Ú˜\[—ØØ[™Y]WÜÜÜ—ØØ][ÙÉÊBˆ]œÈH\œÙ\‹˜Ø][ÙÜÖÌBˆ™YY
›İ]œË™Ù]
	Ù]KZ˜\[‹\™\İ[Y\œ›Ü‰ÊH[™[
]œË™Ù]
Ù^JH[ˆ
›Û™K	Ù˜[ÙIË	ÉÊH›ÜˆÙ^H[‚ˆ
	Ù]KZ˜\[‹\™Yœ™\Ú\™\]Z\™Y	Ë	Ù]KZ˜\[‹\™\İ[\\X[	Ë	Ù]KZ˜\[‹\™\İ[\İ[IÊJK	Ú˜\[—ØØ[™Y]WÜÜÜ—Ù˜Z[\™IÊBˆ[››İ][ÛˆH]œË™Ù]
	Ù]KZ˜\[‹\Ûİ\˜ÙK\™XÙZ\ÉÊBˆ™YY
\Ú[œİ[˜ÙJ[››İ][Û‹İŠH[™[Š[››İ][Û‹™[˜ÛÙJ
JHHNL‹	Ú˜\[—ØØ[™Y]WÜÜÜ—Ù]šY[˜ÙIÊBˆN‚ˆ]šY[˜ÙHHœÛÛ‹›ØYÊ[››İ][ÛŠBˆ^Ù\˜[YQ\œ›Ü‚ˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİÚ˜\[—ØØ[™Y]WÜÜÜ—Ù]šY[˜ÙIÊHœ›ÛH›Û™Bˆ™YY
\Ú[œİ[˜ÙJ]šY[˜ÙKXİ
H[™]šY[˜ÙK™Ù]
	İ™\œÚ[Û‰ÊHOHH[™]šY[˜ÙK™Ù]
	ÜYÙIÊHOHBˆ[™]šY[˜ÙK™Ù]
	ØY\”ÚLM‰ÊHOHÚJ‰ÉÊH[™]šY[˜ÙK™Ù]
	ÛÛZ]Y	ÊHOHˆ[™\Ú[œİ[˜ÙJ]šY[˜ÙK™Ù]
	Ü™XÙZ\ÉÊK\İ
H[™[Š]šY[˜ÙVÉÜ™XÙZ\É×JHHˆ[™[
\Ú[œİ[˜ÙJ›İËXİ
H[™›İË™Ù]
	ÚÚ[™	ÊHOH	Û\İ	È[™›İË™Ù]
	İX›IÊHOH	Üİ]ÉÂˆ[™›İË™Ù]
	Ûİ]ÛÛYIÊHOH	Ùœ™\Ú	È[™›İË™Ù]
	Ü™X\ÛÛ‰ÊHOH	İš\Ú]Ü—Ü™\İšXİY	È›Üˆ›İÈ[ˆ]šY[˜ÙVÉÜ™XÙZ\É×JKˆ	Ú˜\[—ØØ[™Y]WÜÜÜ—Ù]šY[˜ÙIÊB‚‚™Yˆ˜\[—ØØ[™Y]WÙœ™\ÚØÛİ[
Ûİ[[™KÚXÚÙYØ]
N‚ˆˆˆ”Ø[YH™YXİY^XİXÛİ[ÛÛ˜Xİ\ÈÍKÚ]İ]œ›İÜÙ\ˆTHÛİ[\œËˆˆˆ‚ˆN‚ˆYˆ[™HOH	ØÛÛXš[™Y	Î‚ˆ˜[YH˜\[—ØÛÛXš[™YØÛİ[Ü\ÜÙY
Ûİ[
Bˆ[ÙN‚ˆ˜[YH\Ú[œİ[˜ÙJÛİ[Xİ
H[™Ù]
Ûİ[
HOHÉİ\›	Ë	Úİ]\ÉË	ÛZ[YPØ]YÛÜIË	Ø›ÙTÚLM‰Ë	ØÚXÚÙY]	Ëˆ	İİ[	Ë	ØÛİ[[˜ÛÛ\]IË	Ú][T›İÜÉË	ØÛİ[İ[[X\IË	Ü›Ø™\ÉßH[™Ûİ[Éİ\›	×HOH˜\[—Ùš]™WÜØØ[\—ØÛİ[İ\›

Hˆ[™\JÛİ[ÉÚİ]\É×JH\È[[™Ûİ[ÉÚİ]\É×HOHŒ[™Ûİ[ÉÛZ[YPØ]YÛÜI×HOH	ÚœÛÛ‰Èˆ[™\Ú[œİ[˜ÙJÛİ[ÉØ›ÙTÚLM‰×KİŠH[™›ÛÛ
™K™[X]Ú
‰ÖØKYŒNW^ÍIËÛİ[ÉØ›ÙTÚLM‰×JJHˆ[™\JÛİ[Éİİ[	×JH\È[[™Ûİ[Éİİ[	×HHˆ[™Ûİ[ÉØÛİ[[˜ÛÛ\]I×H\È˜[ÙH[™\JÛİ[ÉÚ][T›İÜÉ×JH\È[[™Ûİ[ÉÚ][T›İÜÉ×HOHˆ[™\JÛİ[ÉÜ›Ø™\É×JH\È[[™Ûİ[ÉÜ›Ø™\É×HOHH[™˜][Û˜[Üİ[[X\WÛX]Ú\ÊÛİ[ÉØÛİ[İ[[X\I×KÛİ[
BˆYˆ›İ˜[Y‚ˆ™]\›ˆ˜[ÙBˆØœÙ\™YH˜\[—Ùš]™WÜØØ[\—ØÛİ[İ[YJÛİ[ÉØÛİ[İ[[X\I×VÉÛØœÙ\™Y]	×JBˆ™XYØ]H˜\[—Ùš]™WÜØØ[\—ØÛİ[İ[YJÛİ[ÉØÚXÚÙY]	×JBˆ›İÈH˜\[—Ùš]™WÜØØ[\—ØÛİ[İ[YJÚXÚÙYØ]
Bˆ™]\›ˆØœÙ\™YH™XYØ]H›İÈØœÙ\™Y
ÈNˆ^Ù\
Ù^Q\œ›Ü‹˜[YQ\œ›Ü‹\Q\œ›Ü‹]šX]Q\œ›Ü‹™[X\ÙQ\œ›ÜŠN‚ˆ™]\›ˆ˜[ÙB‚‚™Yˆ˜\[—ØØ[™Y]WØÛİ[
˜[YK˜[œÜÜ[™KÚXÚÙYØ]
N‚ˆÈ^XÚ]Ûİ\˜ÙH˜Z[\™\È[™\˜š]˜\H^˜HšY[È\™H™]™\ˆ[™[™Ë‚ˆ™YY
\Ú[œİ[˜ÙJ˜[YKXİ
H[™Ù]
˜[YJHOHÉÛÚÉË	İİ[	Ë	ØÛİ[İ[[X\IË	ØÛİ[[˜ÛÛ\]IË	Ú][\ÉË	Ü™\]Y\İY]Y\R\Ú	ßBˆ[™˜[YVÉÛÚÉ×H\ÈYH[™˜[YVÉÚ][\É×HOH×H[™˜[YVÉÜ™\]Y\İY]Y\R\Ú	×HOH˜\[—ØØ[™Y]WÜ]Y\WÚ\Ú
[™JKˆ	Ú˜\[—ØØ[™Y]WØÛİ[Ù[™[ÜIÊBˆYˆ˜[YVÉİİ[	×H\È›Û™N‚ˆ™YY
˜[YVÉØÛİ[İ[[X\I×H\È›Û™H[™˜[YVÉØÛİ[[˜ÛÛ\]I×H\ÈYK	Ú˜\[—ØØ[™Y]WÜ[™[™ÉÊBˆ™]\›ˆ›Û™BˆÛİ[HÉİ\›	Îš˜\[—ØØ[™Y]WÜ›İ]J[™K	ØÛİ[	ÊK
ŠÚÙ^N˜[œÜÜÚÙ^WH›ÜˆÙ^H[ˆ
	Úİ]\ÉË	ÛZ[YPØ]YÛÜIË	Ø›ÙTÚLM‰Ê_Kˆ	ØÚXÚÙY]	Î˜ÚXÚÙYØ]	İİ[	Î˜[YVÉİİ[	×K	ØÛİ[[˜ÛÛ\]IÎ˜[YVÉØÛİ[[˜ÛÛ\]I×Kˆ	Ú][T›İÜÉÎŒ	ØÛİ[İ[[X\IÎ˜[YVÉØÛİ[İ[[X\I×K	Ü›Ø™\ÉÎŒ_BˆYˆ[™HOH	ØÛÛXš[™Y	Î‚ˆÛİ[ÉÜ™\]Y\İY]Y\R\Ú	×HH˜[YVÉÜ™\]Y\İY]Y\R\Ú	×Bˆ™YY
˜\[—ØØ[™Y]WÙœ™\ÚØÛİ[
Ûİ[[™KÚXÚÙYØ]
K	Ú˜\[—ØØ[™Y]WØÛİ[	ÊBˆ™]\›ˆÛİ[‚‚™Yˆ˜\[—ØØ[™Y]WØİ\œ™[ØÛİ[ÊÜİ›İÜÊN‚ˆˆˆ”™XÚXÚÈH˜]]™H]šY[˜ÙH\ØÚÚ]İ]™\İ\[™ÈÔÔ‹ÓTÕØYÙÜ™YØ]Kˆˆˆ‚ˆØ[™Y]WÜÚHHÜİš˜\[—ØØ[™Y]WÜİ]VÉØØ[™Y]TÚLM‰×Bˆ›Üˆ[™H[ˆ
	ØÛÛXš[™Y	Ë	Ø˜\ÙIÊN‚ˆ™YY
Ø[›ÛšXØ[ÜÚJ›İXİYÚY[]JÜİ™\šYWØØ[™Y]J
JJHOHØ[™Y]WÜÚK	Ú˜\[—ØØ[™Y]WØÚ[™ÙY	ÊBˆ˜]Ë˜[œÜÜH˜\[—ØØ[™Y]WÚ
ÜİœÜ˜\[—ØØ[™Y]WÜ›İ]J[™K	ØÛİ[	ÊK	ØÛİ[	ÊBˆN‚ˆ˜[YHHœÛÛ‹›ØYÊ˜]ÊBˆ^Ù\
˜[YQ\œ›Ü‹[šXÛÙQ\œ›ÜŠN‚ˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİÚ˜\[—ØØ[™Y]WÚœÛÛ‰ÊHœ›ÛH›Û™Bˆİ\œ™[H˜\[—ØØ[™Y]WØÛİ[
˜[YK˜[œÜÜ[™K˜\[—ØØ[™Y]Wİ[YJ
JBˆÜšYÚ[˜[H›İÜÖÛ[™WVÉØÛİ[	×Bˆ™YY
İ\œ™[\È›İ›Û™H[™İ\œ™[Éİİ[	×HOHÜšYÚ[˜[Éİİ[	×Bˆ[™İ\œ™[ÉØÛİ[İ[[X\I×HOHÜšYÚ[˜[ÉØÛİ[İ[[X\I×K	Ú˜\[—ØØ[™Y]WØİ\œ™[ØÛİ[	ÊBˆ™YY
Ø[›ÛšXØ[ÜÚJ›İXİYÚY[]JÜİ™\šYWØØ[™Y]J
JJHOHØ[™Y]WÜÚK	Ú˜\[—ØØ[™Y]WØÚ[™ÙY	ÊB‚‚™Yˆ˜\[—ØØ[™Y]WÜ™XÙZ\Ê˜[YJN‚ˆ›İÜÈH˜[YK™Ù]
	ÜÛİ\˜ÙT™XÙZ\ÉÊBˆYˆ›İ\Ú[œİ[˜ÙJ›İÜË\İ
N‚ˆ›İÜÈHİ˜[YVÉÜÛİ\˜ÙT™XÙZ\	×WHYˆ	ÜÛİ\˜ÙT™XÙZ\	È[ˆ˜[YH[ÙH×Bˆ™\]Z\™YHÉİ™\œÚ[Û‰Ë	Ü™\]Y\İY	Ë	Ü]Y\R\Ú	Ë	İX›IË	ÚÚ[™	Ë	ÜYÙIË	ÜYÙTÚ^™IË	Üİ\Y]	Ë	Ùš[š\ÚY]	Ë	ÜİYÙIË	Üİ\Y\][\Y	Ë	Ûİ]ÛÛYIßBˆÜ[Û˜[HÉÜ™X\ÛÛ‰Ë	ÛØœÙ\™Y]	Ë	Ú˜Z[\™IßBˆ™YY
\J˜[YK™Ù]
	Ü™XYÉÊJH\È[[™HH˜[YVÉÜ™XYÉ×HH[™[Š›İÜÊHOH˜[YVÉÜ™XYÉ×Bˆ[™˜[YK™Ù]
	ÜÛİ\˜ÙT™XÙZ\Ó[Z]Y	Ë˜[ÙJH\È˜[ÙK	Ú˜\[—ØØ[™Y]WÜ™XÙZ\ÉÊBˆÙY[ˆHÙ]

Bˆ›Üˆ›İÈ[ˆ›İÜÎ‚ˆ™YY
\Ú[œİ[˜ÙJ›İËXİ
H[™™\]Z\™YHÙ]
›İÊHH™\]Z\™YÜ[Û˜[ˆ[™\J›İÖÉİ™\œÚ[Û‰×JH\È[[™›İÖÉİ™\œÚ[Û‰×HOHBˆ[™\Ú[œİ[˜ÙJ›İÖÉÜ™\]Y\İY	×KİŠH[™›ÛÛ
™K™[X]Ú
‰ÖØKYŒNKW^ÌÍŸIË›İÖÉÜ™\]Y\İY	×JJBˆ[™›İÖÉÜ™\]Y\İY	×H›İ[ˆÙY[ˆ[™\Ú[œİ[˜ÙJ›İÖÉÜ]Y\R\Ú	×KİŠH[™›ÛÛ
™K™[X]Ú
‰ÖØKYŒNW^ÍIË›İÖÉÜ]Y\R\Ú	×JJBˆ[™›İÖÉÚÚ[™	×HOH	Û\İ	È[™›İÖÉİX›I×HOH	Üİ]ÉÈ[™\J›İÖÉÜYÙTÚ^™I×JH\È[[™›İÖÉÜYÙTÚ^™I×HOHˆ[™\J›İÖÉÜYÙI×JH\È[[™HH›İÖÉÜYÙI×HHL[™›İÖÉÛİ]ÛÛYI×HOH	Ùœ™\Ú	Âˆ[™›İÖÉÜİYÙI×H[ˆ
	Ü]Y\IË	ØXØÙ\ÜÉË	ÜİÜ˜YÙIË	Üİ\Y\‰Ë	Ù[\Wİ™\šYšXØ][Û‰Ë	ØÛÛÛİÛ‰Ë	Ü]Y]YIÊBˆ[™\J›İÖÉÜİ\Y\][\Y	×JH\È›ÛÛ[™›İË™Ù]
	Ü™X\ÛÛ‰ÊHOH	İš\Ú]Ü—Ü™\İšXİY	Ë	Ú˜\[—ØØ[™Y]WÜ™XÙZ\	ÊBˆ›ÜˆšY[[ˆ
	Üİ\Y]	Ë	Ùš[š\ÚY]	ÊN‚ˆ™YY
\Ú[œİ[˜ÙJ›İÖÙšY[KİŠH[™›ÛÛ
™K™[X]Ú
‰×ÍKWW——
Î——ÌßJOÖ‰Ë›İÖÙšY[JJK	Ú˜\[—ØØ[™Y]WÜ™XÙZ\İ[YIÊBˆİ\H]][YK™]][YK™œ›ÛZ\ÛÙ›Ü›X]
›İÖÉÜİ\Y]	×Kœ™\XÙJ	Ö‰Ë	ÊÌŒ	ÊJBˆš[š\ÚH]][YK™]][YK™œ›ÛZ\ÛÙ›Ü›X]
›İÖÉÙš[š\ÚY]	×Kœ™\XÙJ	Ö‰Ë	ÊÌŒ	ÊJBˆ™YY
İ\Hš[š\Ú	Ú˜\[—ØØ[™Y]WÜ™XÙZ\İ[YIÊBˆÙY[‹˜Y
›İÖÉÜ™\]Y\İY	×JB‚‚™Yˆ˜\[—ØØ[™Y]WÛ\İ
˜[YK[™KÛİ[ÚXÚÙYØ]
N‚ˆ™YY
˜\[—ØØ[™Y]WÙœ™\ÚØÛİ[
Ûİ[[™KÚXÚÙYØ]
K	Ú˜\[—ØØ[™Y]WÛ\İØÛİ[	ÊBˆ™YY
\Ú[œİ[˜ÙJ˜[YKXİ
H[™˜[YK™Ù]
	ÛÚÉÊH\ÈYH[™\J˜[YK™Ù]
	ÜYÙIÊJH\È[[™˜[YVÉÜYÙI×HOHBˆ[™\J˜[YK™Ù]
	ÜYÙTÚ^™IÊJH\È[[™˜[YVÉÜYÙTÚ^™I×HOH[™\Ú[œİ[˜ÙJ˜[YK™Ù]
	Ú][\ÉÊK\İ
Bˆ[™[Š˜[YVÉÚ][\É×JHH[™\J˜[YK™Ù]
	İİ[	ÊJH\È[[™˜[YVÉİİ[	×HOHÛİ[Éİİ[	×Bˆ[™˜][Û˜[Üİ[[X\WÛX]Ú\Ê˜[YK™Ù]
	ØÛİ[İ[[X\IÊKÛİ[
H[™\J˜[YK™Ù]
	Ú\Ó[Ü™IÊJH\È›ÛÛˆ[™[
˜[YK™Ù]
Ù^JH\È˜[ÙH›ÜˆÙ^H[ˆ
	Ü\X[	Ë	Üİ[IË	Ú[\œ\Y	ÊJBˆ[™\J˜[YK™Ù]
	Ü™XYÉÊJH\È[[™˜[YVÉÜ™XYÉ×HHBˆ[™\J˜[YK™Ù]
	ÜÛİ\˜ÙTØÛÜPÛÛ\]IÊJH\È›ÛÛˆ[™[
˜[YK™Ù]
Ù^JHOH	İš\Ú]Ü—Ü™\İšXİY	È›ÜˆÙ^H[ˆ
	Ü™X\ÛÛ‰Ë	Ù\œ›Ü‰ÊJK	Ú˜\[—ØØ[™Y]WÛ\İ	ÊBˆYÈH×Bˆ›Üˆ›İÈ[ˆ˜[YVÉÚ][\É×N‚ˆ™YY
\Ú[œİ[˜ÙJ›İËXİ
H[™\Ú[œİ[˜ÙJ›İË™Ù]
	ÚY	ÊKİŠH[™›ÛÛ
™K™[X]Ú
‰ØZ™\ËVØK^ŒNWJËVØK^KVŒNWËWJÉË›İÖÉÚY	×JJBˆ[™›İË™Ù]
	ÛX\šÙ]	ÊHOH	Ú˜\[‰È[™›İË™Ù]
	Ùš]™IÊHOH	Ø]Ù	Ë	Ú˜\[—ØØ[™Y]WØÛ\ÜÚYšXØ][Û‰ÊBˆYË˜\[™
›İÖÉÚY	×JBˆ™YY
[ŠÙ]
YÊJHOH[ŠYÊH[™[ŠYÊHHÛİ[Éİİ[	×K	Ú˜\[—ØØ[™Y]WÛ\İÛY[X™\œÚ\	ÊBˆİ\œÛÜˆH˜[YK™Ù]
	Û™^İ\œÛÜ‰ÊBˆ™YY
\Ú[œİ[˜ÙJİ\œÛÜ‹İŠH[™[Šİ\œÛÜŠHHŒYˆ˜[YVÉÚ\Ó[Ü™I×H[ÙHİ\œÛÜˆ\È›Û™K	Ú˜\[—ØØ[™Y]WØİ\œÛÜ‰ÊBˆYÙWØÛİ[H\İØİ\œÛÜˆH›Û™BˆYˆ[™HOH	Ø˜\ÙIÎ‚ˆ™YY
[ŠYÊHOH[™˜[YVÉÚ\Ó[Ü™I×H\ÈYH[™˜[YVÉÜÛİ\˜ÙTØÛÜPÛÛ\]I×H\ÈYBˆ[™˜[YK™Ù]
	ÜØØ[“[Z]Y	ÊH\È˜[ÙK	Ú˜\[—ØØ[™Y]WØ˜\ÙWØÛÛ\]IÊBˆ˜\[—ØØ[™Y]WÜ™XÙZ\Ê˜[YJBˆ˜]ˆH˜[YK™Ù]
	Ú˜\[“˜]šYØ][Û‰ÊNÈYÙWØÛİ[H
Ûİ[Éİİ[	×H
ÈŒÊHËÈˆ™YY
\Ú[œİ[˜ÙJ˜]‹Xİ
H[™\J˜]‹™Ù]
	İİ[	ÊJH\È[[™˜]–Éİİ[	×HOHÛİ[Éİİ[	×Bˆ[™\J˜]‹™Ù]
	ÜYÙPÛİ[	ÊJH\È[[™˜]–ÉÜYÙPÛİ[	×HOHYÙWØÛİ[[™\Ú[œİ[˜ÙJ˜]‹™Ù]
	Øİ\œÛÜœÉÊKXİ
Bˆ[™˜]–ÉØİ\œÛÜœÉ×K™Ù]
	Ì‰ÊHOHİ\œÛÜ‹	Ú˜\[—ØØ[™Y]WÛ˜]šYØ][Û‰ÊBˆ\İØİ\œÛÜˆH˜]–ÉØİ\œÛÜœÉ×K™Ù]
İŠYÙWØÛİ[
JBˆ™YY
\Ú[œİ[˜ÙJ\İØİ\œÛÜ‹İŠH[™›ÛÛ
™K™[X]Ú
‰ÚW–ÌKNWWÌŸWŒ–ÌKNWWÌŸW–ØKYŒNW^ÍW‹W–ØKYŒNW^ÍIË\İØİ\œÛÜŠJBˆ[™[
\İØİ\œÛÜ‹œÜ]
	Ë‰ÊVÌ×JHOHYÙWØÛİ[	Ú˜\[—ØØ[™Y]WİZ[	ÊBˆ™]\›ˆÉÜ]Y\R\Ú	Îš˜\[—ØØ[™Y]WÜ]Y\WÚ\Ú
[™JK	Ü›İÜÉÎ›[ŠYÊK	ÚYÔÚLM‰ÎœÚJœÛÛ—Ø]\ÊYÊJKˆ	İİ[	Î˜[YVÉİİ[	×K	ØÛİ[İ[[X\IÎ˜[YVÉØÛİ[İ[[X\I×K	Ú\Ó[Ü™IÎ˜[YVÉÚ\Ó[Ü™I×Kˆ	Û™^İ\œÛÜ”ÚLM‰ÎœÚJİ\œÛÜ‹™[˜ÛÙJ
JHYˆİ\œÛÜˆ\È›İ›Û™H[ÙH›Û™Kˆ	ÜYÙPÛİ[	ÎœYÙWØÛİ[	Û\İİ\œÛÜ”ÚLM‰ÎœÚJ\İØİ\œÛÜ‹™[˜ÛÙJ
JHYˆ\İØİ\œÛÜˆ\È›İ›Û™H[ÙH›Û™Kˆ	ØÛ\ÜÚYšXØ][Û”\ÜÙY	Î•YK	ÜÛİ\˜ÙTØÛÜPÛÛ\]IÎ˜[YVÉÜÛİ\˜ÙTØÛÜPÛÛ\]I×K	Ü™XYÉÎ˜[YVÉÜ™XYÉ×K	ØÛÛ\]IÎ•Y_B‚‚™Yˆ˜\[—ØØ[™Y]WÜ›ÛÙ—Ùœ™\Ú
˜[YK[‹Ø[™Y]WÜÚKÚXÚÙYØ]
N‚ˆN‚ˆ™YY
\Ú[œİ[˜ÙJ˜[YKXİ
H[™Ù]
˜[YJHOHÉİ™\œÚ[Û‰Ë	ÚÚ[™	Ë	ÜÛXŞIË	Ü[[YTÚIË	ØÛÛ›Û\”ÚIË	Ú[XYÙRY	Ë	Û›Û˜ÙTÚLM‰Ëˆ	ØØ[™Y]TÚLM‰Ë	Üİ\Y]	Ë	ØÚXÚÙY]	Ë	Ù[\ÙY\ÉË	Ü\ÜÙY	Ë	Ø˜\ÙIË	ØÛÛXš[™Y	Ë	Ú[™Ü™\ÜÔİÚ]ÚY	Ë	ÜÜİİÚ]ÚXØÙ\[˜ÙT™\]Z\™Y	ßK	Ú˜\[—ØØ[™Y]WÜ›ÛÙ—ÜÚ\IÊBˆ™YY
˜\[—ØØ[™Y]WÜÛXŞJ[ŠH[™\J˜[YVÉİ™\œÚ[Û‰×JH\È[[™˜[YVÉİ™\œÚ[Û‰×HOHH[™˜[YVÉÚÚ[™	×HOH	Ú˜\[‹XØ[™Y]K]Ø\›]\]ŒIÂˆ[™˜[YVÉÜÛXŞI×HOHTS—ĞĞS‘QUWÕĞT“UTÔÓPÖH[™˜[YVÉÜ[[YTÚI×HOH[–ÉÜ[[YTÚI×Bˆ[™˜[YVÉØÛÛ›Û\”ÚI×HOH[–ÉØÛÛ›Û\”ÚI×H[™˜[YVÉÚ[XYÙRY	×HOH[–ÉÚ[XYÙRY	×Bˆ[™˜[YVÉÛ›Û˜ÙTÚLM‰×HOHÚJ[–ÉÛ›Û˜ÙI×K™[˜ÛÙJ
JH[™˜[YVÉØØ[™Y]TÚLM‰×HOHØ[™Y]WÜÚBˆ[™˜[YVÉÜ\ÜÙY	×H\ÈYH[™˜[YVÉÚ[™Ü™\ÜÔİÚ]ÚY	×H\È˜[ÙH[™˜[YVÉÜÜİİÚ]ÚXØÙ\[˜ÙT™\]Z\™Y	×H\ÈYBˆ[™\J˜[YVÉÙ[\ÙY\É×JH\È[[™H˜[YVÉÙ[\ÙY\É×HHTS—ĞĞS‘QUWÕĞT“UTÔÑPÓÓ‘È
ˆL	Ú˜\[—ØØ[™Y]WÜ›ÛÙ—Øš[™[™ÉÊBˆİ\H˜\[—Ùš]™WÜØØ[\—ØÛİ[İ[YJ˜[YVÉÜİ\Y]	×JNÈ[™H˜\[—Ùš]™WÜØØ[\—ØÛİ[İ[YJ˜[YVÉØÚXÚÙY]	×JBˆ™YY
İ\H[™H˜\[—Ùš]™WÜØØ[\—ØÛİ[İ[YJÚXÚÙYØ]
H[™[™\İ\HTS—ĞĞS‘QUWÕĞT“UTÔÑPÓÓ‘ÊŒL
ÌL	Ú˜\[—ØØ[™Y]WÜ›ÛÙ—İ[YIÊBˆ›Üˆ[™H[ˆ
	ØÛÛXš[™Y	Ë	Ø˜\ÙIÊN‚ˆ›İÈH˜[YVÛ[™WBˆ™YY
\Ú[œİ[˜ÙJ›İËXİ
H[™Ù]
›İÊHOHÉÜ]Y\R\Ú	Ë	ÜÜÜ‰Ë	ØÛİ[	Ë	Û\İ	ßH[™›İÖÉÜ]Y\R\Ú	×HOH˜\[—ØØ[™Y]WÜ]Y\WÚ\Ú
[™JBˆ[™˜\[—ØØ[™Y]WÙœ™\ÚØÛİ[
›İÖÉØÛİ[	×K[™KÚXÚÙYØ]
Bˆ[™İ\H˜\[—Ùš]™WÜØØ[\—ØÛİ[İ[YJ›İÖÉØÛİ[	×VÉØÚXÚÙY]	×JHH[™ˆ[™›İÖÉÛ\İ	×VÉİİ[	×HOH›İÖÉØÛİ[	×VÉİİ[	×H[™˜][Û˜[Üİ[[X\WÛX]Ú\Ê›İÖÉÛ\İ	×VÉØÛİ[İ[[X\I×K›İÖÉØÛİ[	×JK	Ú˜\[—ØØ[™Y]WÜ›ÛÙ—ØÛİ[	ÊBˆÜÜˆH›İÖÉÜÜÜ‰×NÈ\İYH›İÖÉÛ\İ	×BˆYÙ\İH[X™H][Nš\Ú[œİ[˜ÙJ][KİŠH[™›ÛÛ
™K™[X]Ú
‰ÖØKYŒNW^ÍIË][JJBˆ™YY
\Ú[œİ[˜ÙJÜÜ‹Xİ
H[™Ù]
ÜÜŠHOHÉÚİ]\ÉË	ÛZ[YPØ]YÛÜIË	Ø›ÙTÚLM‰Ë	Ø]\ÉßBˆ[™\JÜÜ–ÉÚİ]\É×JH\È[[™ÜÜ–ÉÚİ]\É×HOHŒ[™ÜÜ–ÉÛZ[YPØ]YÛÜI×HOH	Ú[	Âˆ[™YÙ\İ
ÜÜ–ÉØ›ÙTÚLM‰×JH[™\JÜÜ–ÉØ]\É×JH\È[[™ÜÜ–ÉØ]\É×HHTS—ĞĞS‘QUWÓPVĞ–UTËˆ	Ú˜\[—ØØ[™Y]WÜ›ÛÙ—ÜÜÜ‰ÊBˆ™YY
\Ú[œİ[˜ÙJ\İYXİ
H[™Ù]
\İY
HOHÉÜ]Y\R\Ú	Ë	Ü›İÜÉË	ÚYÔÚLM‰Ë	İİ[	Ë	ØÛİ[İ[[X\IË	Ú\Ó[Ü™IËˆ	Û™^İ\œÛÜ”ÚLM‰Ë	ÜYÙPÛİ[	Ë	Û\İİ\œÛÜ”ÚLM‰Ë	ØÛ\ÜÚYšXØ][Û”\ÜÙY	Ë	ÜÛİ\˜ÙTØÛÜPÛÛ\]IË	Ü™XYÉË	ØÛÛ\]IßBˆ[™\İYÉÜ]Y\R\Ú	×HOH˜\[—ØØ[™Y]WÜ]Y\WÚ\Ú
[™JH[™\J\İYÉÜ›İÜÉ×JH\È[ˆ[™\İYÉÜ›İÜÉ×HH[™\İYÉÜ›İÜÉ×HH›İÖÉØÛİ[	×VÉİİ[	×H[™YÙ\İ
\İYÉÚYÔÚLM‰×JBˆ[™\J\İYÉÚ\Ó[Ü™I×JH\È›ÛÛˆ[™
YÙ\İ
\İYÉÛ™^İ\œÛÜ”ÚLM‰×JHYˆ\İYÉÚ\Ó[Ü™I×H[ÙH\İYÉÛ™^İ\œÛÜ”ÚLM‰×H\È›Û™JBˆ[™\İYÉØÛ\ÜÚYšXØ][Û”\ÜÙY	×H\ÈYH[™\İYÉØÛÛ\]I×H\ÈYBˆ[™\J\İYÉÜÛİ\˜ÙTØÛÜPÛÛ\]I×JH\È›ÛÛ[™\J\İYÉÜ™XYÉ×JH\È[[™\İYÉÜ™XYÉ×HHKˆ	Ú˜\[—ØØ[™Y]WÜ›ÛÙ—Û\İ	ÊBˆYˆ[™HOH	Ø˜\ÙIÎ‚ˆ™YY
\İYÉÜ›İÜÉ×HOH[™\İYÉÚ\Ó[Ü™I×H\ÈYH[™\İYÉÜÛİ\˜ÙTØÛÜPÛÛ\]I×H\ÈYBˆ[™\İYÉÜ™XYÉ×HH[™\J\İYÉÜYÙPÛİ[	×JH\È[ˆ[™\İYÉÜYÙPÛİ[	×HOH
›İÖÉØÛİ[	×VÉİİ[	×JÌŒÊKËÌ[™YÙ\İ
\İYÉÛ\İİ\œÛÜ”ÚLM‰×JKˆ	Ú˜\[—ØØ[™Y]WÜ›ÛÙ—Û˜]šYØ][Û‰ÊBˆ[ÙN‚ˆ™YY
\İYÉÜYÙPÛİ[	×H\È›Û™H[™\İYÉÛ\İİ\œÛÜ”ÚLM‰×H\È›Û™K	Ú˜\[—ØØ[™Y]WÜ›ÛÙ—Û˜]šYØ][Û‰ÊBˆ™YY
˜[YVÉØÛÛXš[™Y	×VÉØÛİ[	×VÉİİ[	×HH˜[YVÉØ˜\ÙI×VÉØÛİ[	×VÉİİ[	×K	Ú˜\[—ØØ[™Y]WÜ›ÛÙ—İİ[ÉÊBˆ™]\›ˆYBˆ^Ù\
Ù^Q\œ›Ü‹˜[YQ\œ›Ü‹\Q\œ›Ü‹]šX]Q\œ›Ü‹™[X\ÙQ\œ›ÜŠN‚ˆ™]\›ˆ˜[ÙBˆÈS‘VPÕÍˆTSˆĞS‘QUHĞT“UT‚˜Û\ÜÈÜİ‚ˆYˆ×Ú[š]×ÊÙ[‹[ŠN‚ˆ˜[Y]WÜ[Š[ŠBˆYˆÛÙWİ\]J[ŠN‚ˆÚXÚÙYØÛÙWÚ[XYÙWÜİÜ˜YÙWÜ›ÛÙŠ[ŠBˆÈ™Y\ÙH[ˆ[˜YZ\ÜÚX›H]H\]H™Y›Ü™H[H][\\™XİÜKˆÈS‹šœÛÛˆÜˆ\ØY\ÈÜš][‹ˆ›ÈÛÙ[™\˜][Ûˆ\È™[[İ™Y\™K‚ˆYZ\ÜÚ[ÛˆHÙ[™\˜][Û—Ù\Ú×ØYZ\ÜÚ[ÛŠ[‹TÑJHYˆÙ[™\˜][Û—İ\]J[ŠH[ÙH›Û™BˆÙ[‹œ[ˆH[‚ˆÙ[‹™\™XİÜHHTÑHÈ[–ÉÜ[[YTÚI×HÈ	ØÚ[˜K[™^	ÈÈ[–ÉÛ›Û˜ÙI×Bˆ™YY
TÑKœ™\ÛÛ™J
HOHTÑH[™TÑKš\×Ù\Š
H[™TÑKœİ]

KœİİZYOH[™›İTÑKœİ]

KœİÛ[ÙH	ˆÌŒ‹	Ü™[X\ÙWÜ›Ûİ	ÊBˆ›Üˆ\™[[ˆ
Ù[‹™\™XİÜKœ\™[œ\™[Ù[‹™\™XİÜKœ\™[
N‚ˆ\™[›ZÙ\Š[ÙOLÍÌ^\İÛÚÏUYJBˆ™YY
\™[œ™\ÛÛ™J
HOH\™[[™\™[š\×Ù\Š
H[™\™[œİ]

KœİİZYOH[™İ]”×ÒSSÑJ\™[œİ]

KœİÛ[ÙJHOHÍÌ	Ü™[X\ÙWÜ\™[	ÊBˆÙ[‹™\™XİÜK›ZÙ\Š[ÙOLÍÌ
Bˆ™]×Ùš[JÙ[‹™\™XİÜHÈ	ÔS‹šœÛÛ‰ËœÛÛ—Ø]\Ê[ŠJBˆÙ[‹™Ù[™\˜][ÛˆHÙ[‹™\™XİÜHÈ	ÙÙ[™\˜][Û‰ÂˆÙ[‹™Ù[™\˜][Û‹›ZÙ\Š[ÙOLÍÌ
BˆÙ[‹š[š]X[^™WÜÙ\ÜÚ[ÛŠ[ŠBˆÙ[‹™Ù[™\˜][Û—Ù\Ú×ØYZ\ÜÚ[ÛˆHYZ\ÜÚ[Û‚‚ˆYˆ[š]X[^™WÜÙ\ÜÚ[ÛŠÙ[‹[ŠN‚ˆÙ[‹œ[ˆH[‚ˆÙ[‹™\™XİÜHHTÑHÈ[–ÉÜ[[YTÚI×HÈ	ØÚ[˜K[™^	ÈÈ[–ÉÛ›Û˜ÙI×BˆÙ[‹™Ù[™\˜][ÛˆHÙ[‹™\™XİÜHÈ	ÙÙ[™\˜][Û‰ÂˆÙ[‹\ØYYHÙ]

BˆÙ[‹˜Ø[™Y]HH›Û™BˆÙ[‹œİÚ]ÚYH˜[ÙBˆÙ[‹˜XØÙ\YH˜[ÙBˆÙ[‹™[˜İ[Û˜[Ü\ÜÙYH˜[ÙBˆÙ[‹œÜYYÜ\ÜÙYH˜[ÙBˆÙ[‹[Z[™×ÛØœÙ\™YH˜[ÙBˆÙ[‹™\™XİÙXY[™HH›Û™BˆÙ[‹š˜\[—ØØ[™Y]WÜİ]HH›Û™BˆÙ[‹š˜\[—ØØ[™Y]WÜ›ÛÙˆH›Û™BˆÙ[‹š˜\[—ØØ[™Y]WÜİÚ]ÚÜÚHH›Û™BˆÙ[‹›ØÚÈH›Û™BˆÙ[‹›ÜšYÚ[˜[HÙ[‹œ›ÜÜÙYH›Û™BˆÙ[‹œ™]Z[™YH›Û™BˆÙ[‹œ™\İ\H	Û›ÉÂ‚ˆYˆš[WÜ]
Ù[‹˜[YJN‚ˆ™]\›ˆ
Ù[‹™Ù[™\˜][ÛˆYˆ˜[YH[ˆÉÑÑS‘TUSÓ‹šœÛÛ‰Ë	Ù]Z[ËœÜ[]IË	Ü]Y\KœÜ[]IË	Ñ’ST—ÔÑSPS•PÔËšœÛÛ‰Ëˆ	Ñ–Ô‘PÑRTšœÛÛ‰Ë	Ô‘PÓÓÒSPUSÓ‹šœÛÛ‰Ë	ÑTÔÔÒUSÓ”Ë›™œÛÛ‰ßH[ÙHÙ[‹™\™XİÜJHÈ˜[YB‚ˆYˆ™\\™WØÛÙWÙÙ[™\˜][ÛŠÙ[ŠN‚ˆˆˆÛÜHH[™XYHXØÙ\Y[[]]X›HÙ[™\˜][Ûˆ[È\È›Û˜ÙK‚ˆ™\Ù\™H[™\[™[[›ÙHİÛ™\œÚ\›ÜˆH^\İ[™È™]\™[Y[]Âˆ›È™]ÛÜšÈ™\İÜ™K\™[šË™\šXÚ[™ÈÜˆÛİ\˜ÙH™Yœ™\Ú\È[›Û™Yˆˆˆ‚ˆ™YY
ÛÙWİ\]JÙ[‹œ[ŠH[™Ù[‹›ØÚÈ\È›İ›Û™H[™Ù[‹œ™]Z[™Y\È›İ›Û™K	ØÛÙWØÛÜWÜ\ÙIÊBˆ™]š[İ\Ë™XÙZ\ÈHXØÙ\YÜ™YXÙ\ÜÛÜŠÙ[‹œ[ŠBˆ\™XİÜK™]š[İ\×Ü[ˆH™Y™\™[˜ÙWÜ[Š™]š[İ\Ë™XÙZ\
BˆÛİ\˜ÙWÜ[—ÜÚHHÙ[‹œ[–ÉØÛÙTÛİ\˜ÙT[”ÚLM‰×Bˆ™YY
š[WÜÚJ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊHOHÛİ\˜ÙWÜ[—ÜÚK	ØÛÙWÜÛİ\˜ÙWÜ[—ØÚ[™ÙY	ÊBˆÛÙš[\ÈHÜ›İÖÉÛ˜[YI×Nˆ›İÈ›Üˆ›İÈ[ˆ™]š[İ\×Ü[–ÉÙš[\É×_Bˆ™]×Ùš[\ÈHÜ›İÖÉÛ˜[YI×Nˆ›İÈ›Üˆ›İÈ[ˆÙ[‹œ[–ÉÙš[\É×_Bˆ™YY
[
ÛÙš[\Ë™Ù]
˜[YJHOH™]×Ùš[\Ë™Ù]
˜[YJH›Üˆ˜[YH[ˆÑS‘TUSÓ—Ñ’STÊK	ØÛÙWÙÙ[™\˜][Û—Ù\ØÜš\ÜœÉÊBˆÚXÚ×Û[İ[YÜ™Y™\™[˜ÙJÙ[‹œ™]Z[™Y™]š[İ\Ë™XÙZ\ÉÛ›Û˜ÙI×JBˆ™Yİ[\Š\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ËMˆ
ˆL
BˆÛÜ˜]ÈH
\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊKœ™XYØ]\Ê
Bˆ™YY
ÚJÛÜ˜]ÊHOHÙ[‹œ[–ÉØÛÙTÛİ\˜ÙSÜ˜XÛTÚLM‰×HOHÛÙš[\ÖÉØXØÙ\[˜ÙKšœÛÛ‰×VÉÜÚLM‰×H[™ˆ[ŠÛÜ˜]ÊHOHÛÙš[\ÖÉØXØÙ\[˜ÙKšœÛÛ‰×VÉØ]\É×K	ØÛÙWÛÜ˜XÛWØÚ[™ÙY	ÊBˆÛÛÜ˜XÛHHœÛÛ‹›ØYÊÛÜ˜]ÊBˆÚXÚÙYØÛÙWÛÜ˜XÛJÛÛÜ˜XÛK™]š[İ\ÊBˆ™Yİ[\ŠÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ËMˆ
ˆL
Bˆ™]×Ü˜]ÈH
Ù[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊKœ™XYØ]\Ê
Bˆ™YY
[Š™]×Ü˜]ÊHOH™]×Ùš[\ÖÉØXØÙ\[˜ÙKšœÛÛ‰×VÉØ]\É×H[™ˆÚJ™]×Ü˜]ÊHOH™]×Ùš[\ÖÉØXØÙ\[˜ÙKšœÛÛ‰×VÉÜÚLM‰×H[™ˆœÛÛ‹›ØYÊ™]×Ü˜]ÊHOHÊŠ›ÛÛÜ˜XÛK	Ü[[YTÚIÎˆÙ[‹œ[–ÉÜ[[YTÚI×_K	ØÛÙWÛÜ˜XÛWÜØÛÜIÊBˆ™Yİ[\ŠÙ[‹™\™XİÜHÈ	Ú[XYÙK\™XÙZ\šœÛÛ‰ËMˆ
ˆL
Bˆ[XYÙWÜ˜]ÈH
Ù[‹™\™XİÜHÈ	Ú[XYÙK\™XÙZ\šœÛÛ‰ÊKœ™XYØ]\Ê
Bˆ™YY
[Š[XYÙWÜ˜]ÊHOH™]×Ùš[\ÖÉÚ[XYÙK\™XÙZ\šœÛÛ‰×VÉØ]\É×H[™ˆÚJ[XYÙWÜ˜]ÊHOH™]×Ùš[\ÖÉÚ[XYÙK\™XÙZ\šœÛÛ‰×VÉÜÚLM‰×K	ØÛÙWÚ[XYÙWÜ™XÙZ\Ú\Ú	ÊBˆ[XYÙHHœÛÛ‹›ØYÊ[XYÙWÜ˜]ÊBˆØÛÜHHÛÙWÜØÛÜJÙ[‹œ[ŠBˆ™\]Z\™YØÛÙWÙš[\ÈHÓÑWÔĞÓÔWÑ’STÖÜØÛÜWBˆYˆ˜\[—Ü™XÛİ™\WÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏRTS—Ô‘PÓÕ‘T–WĞÓÑWÑ’STÂˆ[Yˆ˜\[—Ùš\œİÜ™\İ[×ÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏRTS—Ñ’T”ÕÔ‘TÕS×ĞÓÑWÑ’STÂˆ[Yˆ˜\[—ÛY™XŞXÛWÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏRTS—ÓQ‘PÖPÓWĞÓÑWÑ’STÂˆYˆ˜\[—Û˜][Û˜[ÜİXØÙ\ÜÛÜ—ÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏRTS—ÓUSÓSÔÕPĞÑTÔÓÔ—ĞÓÑWÑ’STÂˆYˆØÛÜHOHUT“ÔWÓĞĞSĞÓÑWÔĞÓÔH[™˜\[—Û˜][Û˜[ÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏRTS—ÓUSÓSĞÓÑWÑ’STÂˆYˆØÛÜHOHUT“ÔWÓĞĞSĞÓÑWÔĞÓÔH[™˜\[—Û˜][Û˜[Ú[š]X[ÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏRTS—ÓUSÓSÒS’UPSĞÓÑWÑ’STÂˆYˆØÛÜHOHUT“ÔWÓĞĞSĞÓÑWÔĞÓÔH[™Ø][Ù×ÚY[]WÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏPĞUSÑ×ÒQS•UWĞÓÑWÑ’STÂˆYˆØÛÜHOHUT“ÔWÓĞĞSĞÓÑWÔĞÓÔH[™˜\[—Ùš]™WØÛÛ\]WÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏRTS—Ñ’U‘WĞÓÓTUWĞÓÑWÑ’STÂˆYˆØÛÜHOHUT“ÔWÓĞĞSĞÓÑWÔĞÓÔH[™˜\[—Ùš]™WÜÜYYÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏRTS—Ñ’U‘WÔÔQQĞÓÑWÑ’STÂˆYˆØÛÜHOHUT“ÔWÓĞĞSĞÓÑWÔĞÓÔH[™Ø][Ù×Ø]ÙÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏPĞUSÑ×ĞUÑĞÓÑWÑ’STÂˆYˆØÛÜHOHUT“ÔWÓĞĞSĞÓÑWÔĞÓÔH[™Ø][Ù×Øœ˜[™Û[Ù[ÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏPĞUSÑ×Ğ”S‘ÓSÑSĞÓÑWÑ’STÂˆYˆØÛÜHOHUT“ÔWÓĞĞSĞÓÑWÔĞÓÔH[™Ø][Ù×Ü˜Z[ÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏPĞUSÑ×ÔRSĞÓÑWÑ’STÂˆYˆØÛÜHOHUT“ÔWÓĞĞSĞÓÑWÔĞÓÔH[™Ø][Ù×Ü™XÛİ™\WÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏPĞUSÑ×Ô‘PÓÕ‘T–WĞÓÑWÑ’STÂˆYˆØÛÜHOHUT“ÔWÓĞĞSĞÓÑWÔĞÓÔH[™]\›ÜWÛ[Ù[ÜÙX\˜ÚÜÜYYÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏQUT“ÔWÓSÑSÔÑPTÒÔÔQQĞÓÑWÑ’STÂˆYˆØÛÜHOHUT“ÔWÓĞĞSĞÓÑWÔĞÓÔH[™]\›ÜWÛ[Ù[ÜÙX\˜ÚÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏQUT“ÔWÓSÑSÔÑPTÒĞÓÑWÑ’STÂˆYˆØÛÜHOHUT“ÔWÓĞĞSĞÓÑWÔĞÓÔH[™˜\[—Ùš]™WÜYÙWÙš[Ù]\›ÜWÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏRTS—Ñ’U‘WÔQÑWÑ’SÑUT“ÔWĞÓÑWÑ’STÂˆYˆØÛÜHOHÑSÔ‘ÒPWÓĞĞSĞÓÑWÔĞÓÔH[™Ù[Ü™ÚXWÙØ[\WÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏQÑSÔ‘ÒPWÑĞST–WĞÓÑWÑ’STÂˆ[YˆØÛÜHOHÑSÔ‘ÒPWÓĞĞSĞÓÑWÔĞÓÔH[™˜\[—Ùš]™WÜYÙWÙš[ÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏRTS—Ñ’U‘WÔQÑWÑ’SĞÓÑWÑ’STÂˆ[YˆØÛÜHOHÑSÔ‘ÒPWÓĞĞSĞÓÑWÔĞÓÔH[™˜\[—Ùš]™WØÛİ[ÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏRTS—Ñ’U‘WĞÓÕS•ĞÓÑWÑ’STÂˆ[YˆØÛÜHOHÑSÔ‘ÒPWÓĞĞSĞÓÑWÔĞÓÔH[™˜\[—Ùš]™WÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏRTS—Ñ’U‘WĞÓÑWÑ’STÂˆ[YˆØÛÜHOHÑSÔ‘ÒPWÓĞĞSĞÓÑWÔĞÓÔH[™Ù[Ü™ÚXWÜ™XÛÛ[Y[™][Ûœ×ÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏQÑSÔ‘ÒPWÔ‘PÓÓSQS‘USÓ”×ĞÓÑWÑ’STÂˆ[YˆØÛÜHOHÑSÔ‘ÒPWÓĞĞSĞÓÑWÔĞÓÔH[™˜\[—ÜÚ\™YÛ[šÜ×ÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏRTS—ÔÒT‘QÓS’Ô×ĞÓÑWÑ’STÂˆ[YˆØÛÜHOHÑSÔ‘ÒPWÓĞĞSĞÓÑWÔĞÓÔH[™Ù[Ü™ÚXWÙš[\—ÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏQÑSÔ‘ÒPWÑ’ST—ĞÓÑWÑ’STÂˆ[YˆØÛÜHOHÑSÔ‘ÒPWÓĞĞSĞÓÑWÔĞÓÔH[™Ù[Ü™ÚXWİZWÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏQÑSÔ‘ÒPWÕRWĞÓÑWÑ’STÂˆ[YˆØÛÜHOHÑSÔ‘ÒPWÓĞĞSĞÓÑWÔĞÓÔH[™Ù[Ü™ÚXWÜ™\Ù[][Û—ÚY[]JÙ[‹œ[ŠN‚ˆ™\]Z\™YØÛÙWÙš[\ÏQÑSÔ‘ÒPWÔ‘TÑS•USÓ—ĞÓÑWÑ’STÂˆYˆØÛÜHOHTS—ÔÕP’SUWĞÓÑWÔĞÓÔN‚ˆ™\]Z\™YØÛÙWÙš[\ÈHÚXÚÙYÚ˜\[—ÜİXš[]WÚ[XYÙWÙš[\Ê[XYÙK™Ù]
	Ü[[YQš[\ÉÊK˜\[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠKˆÙ[‹œ[‹™Ù]
	Ü™]Z[™Y[[YIÊKÙ[‹œ[‹™Ù]
	ØÛİ[XØÙ\[˜ÙIÊJBˆ™YY
[XYÙK™Ù]
	İ™\œÚ[Û‰ÊHOHH[™[XYÙK™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜K\[[YKZ[XYÙK]ŒIÈ[™[XYÙK™Ù]
	ÛX\šÙ]	ÊHOH	ØÚ[˜IÈ[™ˆÚ[˜WØÛÙWÚ[XYÙWÜšXÚ[™×ÛX]Ú\ÊÙ[‹œ[‹[XYÙK™]š[İ\ÊH[™ˆ[
[XYÙK™Ù]
Ù^JHOHÙ[‹œ[–ÚÙ^WH›ÜˆÙ^H[ˆ
	Ü[[YTÚIË	Ü[[YU™YIËˆ	Ü[[YQY™”ÚLM‰Ë	Ü™]Z[™Y[[YIË	Ú[XYÙRY	ÊJH[™ˆ[XYÙK™Ù]
	Ø]\ÉÊHOH™]×Ùš[\ÖÉÚ[XYÙK\‰×VÉØ]\É×H[™[XYÙK™Ù]
	ÜÚLM‰ÊHOH™]×Ùš[\ÖÉÚ[XYÙK\‰×VÉÜÚLM‰×H[™ˆ[XYÙK™Ù]
	Ü]›Ü›IÊHOH	Û[^Ø[Y	È[™[XYÙK™Ù]
	Ø\˜Ú]™T›İ[™š\™\šYšYY	ÊH\ÈYH[™ˆ[XYÙK™Ù]
	Ü›İXİY]Õ[˜Ú[™ÙY	ÊH\ÈYH[™[XYÙK™Ù]
	Üš]˜]Q]R[˜ÛYY	ÊH\È˜[ÙH[™ˆÙ\š[™×ÜšXÚ[™×ØÛÛ\]Xš[]WÜ\ÜÙY
[XYÙK™Ù]
	ÜÙ\š[™ĞÛÛ\]Xš[]IÊK[XYÙJH[™ˆ[XYÙK™Ù]
	ØÛÙTØÛÜIËÕ×ĞÓÑWÔĞÓÔJHOHØÛÜH[™ˆ\Ú[œİ[˜ÙJ[XYÙK™Ù]
	Ü[[YQš[\ÉÊK\İ
H[™[Š[XYÙVÉÜ[[YQš[\É×JHOH[Š™\]Z\™YØÛÙWÙš[\ÊH[™ˆ[
\Ú[œİ[˜ÙJ˜[YKİŠH›Üˆ˜[YH[ˆ[XYÙVÉÜ[[YQš[\É×JH[™ˆÙ]
[XYÙVÉÜ[[YQš[\É×JHOH™\]Z\™YØÛÙWÙš[\È[™ˆ\J[XYÙK™Ù]
	Ú[XYÙU[œXÚÙY]\ÉÊJH\È[[™[XYÙVÉÚ[XYÙU[œXÚÙY]\É×Hˆ	ØÛÙWÚ[XYÙWÜ™XÙZ\	ÊBˆYˆØÛÜHOHÓÔ‘PWÓĞĞSĞÓÑWÔĞÓÔN‚ˆ™YY
ÛÜ™XWÛØØ[ÜÛİ\˜ÙWÜ\ÜÙY
[XYÙK™Ù]
	ÚÛÜ™XSØØ[™]šY]ÙYÛİ\˜ÙIÊK[XYÙJBˆ[™ÛÜ™XWÛØØ[Ùš^\™WÜ\ÜÙY
[XYÙK™Ù]
	ÚÛÜ™XSØØ[š^\™\ÉÊK[XYÙJK	ÚÛÜ™XWÚ[XYÙWØš[™[™ÉÊBˆ[ÙN‚ˆ™YY
	ÚÛÜ™XSØØ[™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™	ÚÛÜ™XSØØ[š^\™\ÉÈ›İ[ˆ[XYÙK	ÚÛÜ™XWÚ[XYÙWÜØÛÜIÊBˆYˆØÛÜHOHUT“ÔWÓĞĞSĞÓÑWÔĞÓÔHÜˆ˜\[—ØÛÛXš[™YÚY[]JÙ[‹œ[ŠN‚ˆ™YY
]\›ÜWÛØØ[ÜÛİ\˜ÙWÜ\ÜÙY
[XYÙK™Ù]
	Ù]\›ÜSØØ[™]šY]ÙYÛİ\˜ÙIÊK[XYÙJBˆ[™]\›ÜWÛØØ[Ùš^\™WÜ\ÜÙY
[XYÙK™Ù]
	Ù]\›ÜSØØ[š^\™\ÉÊK[XYÙJK	Ù]\›ÜWÚ[XYÙWØš[™[™ÉÊBˆ[ÙN‚ˆ™YY
	Ù]\›ÜSØØ[™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™	Ù]\›ÜSØØ[š^\™\ÉÈ›İ[ˆ[XYÙK	Ù]\›ÜWÚ[XYÙWÜØÛÜIÊBˆYˆØ][Ù×Ü˜Z[ÚY[]JÙ[‹œ[ŠN‚ˆ™YY
Ø][Ù×Ü˜Z[Ùš^\™WÜ\ÜÙY
[XYÙK™Ù]
	ØØ][ÙĞœ˜[™[Ù[š^\™\ÉÊK[XYÙJK	ØØ][Ù×Ü˜Z[Ú[XYÙWØš[™[™ÉÊBˆ[Yˆ˜\[—Ü™XÛİ™\WÚY[]JÙ[‹œ[ŠN‚ˆ™YY
[XYÙK™Ù]
	Ü›İXİY]^Ù\[ÛœÉÊHOH˜\[—ØÛÛXš[™YÜ[™[Ü]ÊÙ[‹œ[ŠBˆ[™˜\[—Ü™XÛİ™\WÙš^\™WÜ\ÜÙY
[XYÙK™Ù]
	ØØ][ÙĞœ˜[™[Ù[š^\™\ÉÊK[XYÙJK	Ú˜\[—Ü™XÛİ™\WÚ[XYÙWØš[™[™ÉÊBˆ[Yˆ˜\[—Ùš\œİÜ™\İ[×ÚY[]JÙ[‹œ[ŠN‚ˆ™YY
[XYÙK™Ù]
	Ü›İXİY]^Ù\[ÛœÉÊHOH\İ
TS—Ñ’T”ÕÔ‘TÕS×Ô“Ò‘PÕQÔ’PÒS‘×ÔUÊBˆ[™˜\[—Ùš\œİÜ™\İ[×Ùš^\™WÜ\ÜÙY
[XYÙK™Ù]
	ØØ][ÙĞœ˜[™[Ù[š^\™\ÉÊK[XYÙJK	Ú˜\[—Ùš\œİÜ™\İ[×Ú[XYÙWØš[™[™ÉÊBˆ[Yˆ˜\[—ÛY™XŞXÛWÚY[]JÙ[‹œ[ŠN‚ˆ™YY
[XYÙK™Ù]
	Ü›İXİY]^Ù\[ÛœÉÊHOH\İ
TS—ÓQ‘PÖPÓWÔ“Ò‘PÕQÔ’PÒS‘×ÔUÊBˆ[™˜\[—ÛY™XŞXÛWÙš^\™WÜ\ÜÙY
[XYÙK™Ù]
	ØØ][ÙĞœ˜[™[Ù[š^\™\ÉÊK[XYÙJK	Ú˜\[—ÛY™XŞXÛWÚ[XYÙWØš[™[™ÉÊBˆ[Yˆ˜\[—Û˜][Û˜[ÜİXØÙ\ÜÛÜ—ÚY[]JÙ[‹œ[ŠN‚ˆ™YY
[XYÙK™Ù]
	Ü›İXİY]^Ù\[ÛœÉÊHOH\İ
TS—ÓUSÓSÔÕPĞÑTÔÓÔ—Ô“Ò‘PÕQÔ’PÒS‘×ÔUÊBˆ[™˜\[—Û˜][Û˜[ÜİXØÙ\ÜÛÜ—Ùš^\™WÜ\ÜÙY
[XYÙK™Ù]
	ØØ][ÙĞœ˜[™[Ù[š^\™\ÉÊK[XYÙJK	Ú˜\[—Û˜][Û˜[ÜİXØÙ\ÜÛÜ—Ú[XYÙWØš[™[™ÉÊBˆ[Yˆ˜\[—Û˜][Û˜[ÚY[]JÙ[‹œ[ŠN‚ˆ™YY
[XYÙK™Ù]
	Ü›İXİY]^Ù\[ÛœÉÊHOH\İ
TS—ÓUSÓSÔ“Ò‘PÕQÔ’PÒS‘×ÔUÊBˆ[™˜\[—Û˜][Û˜[Ùš^\™WÜ\ÜÙY
[XYÙK™Ù]
	ØØ][ÙĞœ˜[™[Ù[š^\™\ÉÊK[XYÙJK	Ú˜\[—Û˜][Û˜[Ú[XYÙWØš[™[™ÉÊBˆ[Yˆ˜\[—Û˜][Û˜[Ú[š]X[ÚY[]JÙ[‹œ[ŠN‚ˆ™YY
[XYÙK™Ù]
	Ü›İXİY]^Ù\[ÛœÉÊHOH\İ
TS—ÓUSÓSÒS’UPSÔ“Ò‘PÕQÔ’PÒS‘×ÔUÊBˆ[™˜\[—Û˜][Û˜[Ú[š]X[Ùš^\™WÜ\ÜÙY
[XYÙK™Ù]
	ØØ][ÙĞœ˜[™[Ù[š^\™\ÉÊK[XYÙJK	Ú˜\[—Û˜][Û˜[Ú[š]X[Ú[XYÙWØš[™[™ÉÊBˆ[YˆØ][Ù×ÚY[]WÚY[]JÙ[‹œ[ŠN‚ˆ™YY
[XYÙK™Ù]
	Ü›İXİY]^Ù\[ÛœÉÊHOH\İ
ĞUSÑ×ÒQS•UWÔ“Ò‘PÕQÔ’PÒS‘×ÔUÊBˆ[™Ø][Ù×ÚY[]WÙš^\™WÜ\ÜÙY
[XYÙK™Ù]
	ØØ][ÙĞœ˜[™[Ù[š^\™\ÉÊK[XYÙJK	ØØ][Ù×ÚY[]WÚ[XYÙWØš[™[™ÉÊBˆ[Yˆ˜\[—Ùš]™WØÛÛ\]WÚY[]JÙ[‹œ[ŠN‚ˆ™YY
˜\[—Ùš]™WØÛÛ\]WÙš^\™WÜ\ÜÙY
[XYÙK™Ù]
	ØØ][ÙĞœ˜[™[Ù[š^\™\ÉÊK[XYÙJK	Ú˜\[—Ùš]™WØÛÛ\]WÚ[XYÙWØš[™[™ÉÊBˆ[Yˆ˜\[—Ùš]™WÜÜYYÚY[]JÙ[‹œ[ŠN‚ˆ™YY
˜\[—Ùš]™WÜÜYYÙš^\™WÜ\ÜÙY
[XYÙK™Ù]
	ØØ][ÙĞœ˜[™[Ù[š^\™\ÉÊK[XYÙJK	Ú˜\[—Ùš]™WÜÜYYÚ[XYÙWØš[™[™ÉÊBˆ[YˆØ][Ù×Ø]ÙÚY[]JÙ[‹œ[ŠN‚ˆ™YY
Ø][Ù×Ø]ÙÙš^\™WÜ\ÜÙY
[XYÙK™Ù]
	ØØ][ÙĞœ˜[™[Ù[š^\™\ÉÊK[XYÙJK	ØØ][Ù×Ø]ÙÚ[XYÙWØš[™[™ÉÊBˆ[YˆØ][Ù×Øœ˜[™Û[Ù[ÚY[]JÙ[‹œ[ŠN‚ˆ™YY
Ø][Ù×Øœ˜[™Û[Ù[Ùš^\™WÜ\ÜÙY
[XYÙK™Ù]
	ØØ][ÙĞœ˜[™[Ù[š^\™\ÉÊK[XYÙJK	ØØ][Ù×Øœ˜[™Û[Ù[Ú[XYÙWØš[™[™ÉÊBˆ[ÙN‚ˆ™YY
	ØØ][ÙĞœ˜[™[Ù[š^\™\ÉÈ›İ[ˆ[XYÙK	ØØ][Ù×Øœ˜[™Û[Ù[Ú[XYÙWÜØÛÜIÊBˆYˆ˜\[—Ùš]™WÜYÙWÙš[Ù]\›ÜWÚY[]JÙ[‹œ[ŠHÜˆ]\›ÜWÛ[Ù[ÜÙX\˜ÚÚY[]JÙ[‹œ[ŠHÜˆ]\›ÜWÛ[Ù[ÜÙX\˜ÚÜÜYYÚY[]JÙ[‹œ[ŠHÜˆ˜\[—ØÛÛXš[™YÚY[]JÙ[‹œ[ŠHÜˆ˜\[—Û˜][Û˜[ÚY[]JÙ[‹œ[ŠHÜˆ˜\[—Û˜][Û˜[Ú[š]X[ÚY[]JÙ[‹œ[ŠHÜˆØ][Ù×ÚY[]WÚY[]JÙ[‹œ[ŠHÜˆ˜\[—Ùš]™WØÛÛ\]WÚY[]JÙ[‹œ[ŠHÜˆ˜\[—Ùš]™WÜÜYYÚY[]JÙ[‹œ[ŠHÜˆØ][Ù×Ø]ÙÚY[]JÙ[‹œ[ŠHÜˆØ][Ù×Øœ˜[™Û[Ù[ÚY[]JÙ[‹œ[ŠHÜˆØ][Ù×Ü™XÛİ™\WÚY[]JÙ[‹œ[ŠN‚ˆ™YY
˜\[—Ùš]™WÜYÙWÙš[Ù]\›ÜWÙš^\™WÜ\ÜÙY
[XYÙK™Ù]
	Ú˜\[‘š]™TYÙQš[]\›ÜQš^\™\ÉÊK[XYÙJK	Ú˜\[—ÜYÙWÙš[Ù]\›ÜWÚ[XYÙWØš[™[™ÉÊBˆ[ÙN‚ˆ™YY
	Ú˜\[‘š]™TYÙQš[]\›ÜQš^\™\ÉÈ›İ[ˆ[XYÙK	Ú˜\[—ÜYÙWÙš[Ù]\›ÜWÚ[XYÙWÜØÛÜIÊBˆYˆØÛÜHOHPQWÓĞĞSĞÓÑWÔĞÓÔN‚ˆ™YY
XYWÛØØ[ÜÛİ\˜ÙWÜ\ÜÙY
[XYÙK™Ù]
	İXYSØØ[™]šY]ÙYÛİ\˜ÙIÊK[XYÙJBˆ[™XYWÛØØ[Ùš^\™WÜ\ÜÙY
[XYÙK™Ù]
	İXYSØØ[š^\™\ÉÊK[XYÙJK	İXYWÚ[XYÙWØš[™[™ÉÊBˆ[ÙN‚ˆ™YY
	İXYSØØ[™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™	İXYSØØ[š^\™\ÉÈ›İ[ˆ[XYÙK	İXYWÚ[XYÙWÜØÛÜIÊBˆYˆØÛÜHOHÑSÔ‘ÒPWÓĞĞSĞÓÑWÔĞÓÔN‚ˆ™YY
Ù[Ü™ÚXWÛØØ[Ú[XYÙWÜ\ÜÙY
[XYÙKÙ[‹œ[ŠK	ÙÙ[Ü™ÚXWÚ[XYÙWØš[™[™ÉÊBˆ[ÙN‚ˆ™YY
	ÙÙ[Ü™ÚXSØØ[™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™	ÙÙ[Ü™ÚXSØØ[š^\™\ÉÈ›İ[ˆ[XYÙK	ÙÙ[Ü™ÚXWÚ[XYÙWÜØÛÜIÊBˆYˆØÛÜHOHÔ‘QS—ÓĞĞSĞÓÑWÔĞÓÔN‚ˆ™YY
Ü™Y[—ÛØØ[Ú[XYÙWÜ\ÜÙY
[XYÙKÙ[‹œ[ŠK	ÙÜ™Y[—Ú[XYÙWØš[™[™ÉÊBˆ[ÙN‚ˆ™YY
	ÙÜ™Y[“ØØ[™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™	ÙÜ™Y[“ØØ[š^\™\ÉÈ›İ[ˆ[XYÙK	ÙÜ™Y[—Ú[XYÙWÜØÛÜIÊBˆ™YY
[XYÙK™Ù]
	ØXØÙ\[˜ÙTÛXŞIÊHOHÙ[‹œ[‹™Ù]
	ØXØÙ\[˜ÙTÛXŞIÊK	İ[Z[™×ÜÛXŞWÚ[XYÙWØš[™[™ÉÊBˆ™YY
[XYÙK™Ù]
	ØÛİ[XØÙ\[˜ÙIÊHOHÙ[‹œ[‹™Ù]
	ØÛİ[XØÙ\[˜ÙIÊBˆ[™
	ØÛİ[XØÙ\[˜ÙIÈ[ˆ[XYÙJHOH
	ØÛİ[XØÙ\[˜ÙIÈ[ˆÙ[‹œ[ŠK	ØÛİ[ØXØÙ\[˜ÙWÚ[XYÙWØš[™[™ÉÊBˆYˆØÛÜH[ˆ
Ô“WĞÒSWĞÓÑWÔĞÓÔKÔ“WÒTS—ÔÕ×ĞÓÑWÔĞÓÔJN‚ˆ™YY
[XYÙK™Ù]
	Ü›İXİY]^Ù\[ÛœÉÊHOHÔ“WĞÒSWÔ“ÕPÕQÑVÑTSÓ”Ë	ØÛÙWØÜ›WÚ[XYÙWÜØÛÜIÊBˆ™YY
™\]Z\™YØÛÙWÙš[\ÈOHTS—ÔĞSÕSÓ”×ÕRWĞÓÑWÑ’STÈÜˆ	Ú˜\[”Ø[˜İ[ÛœÕZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙKˆ	ØÛÙWÚ˜\[—ÜØ[˜İ[Ûœ×İZWÚ[XYÙWÜØÛÜIÊBˆ™YY
™\]Z\™YØÛÙWÙš[\È[ˆ
ÑSPÕSÓ—ÔÓĞÒPSÔ‘U’QU×ĞÓÑWÑ’STËÑSPÕSÓ—ÔÒT’S‘×ĞÓÓTUP’SUWĞÓÑWÑ’STËÒT’S‘×Ô‘TÕÔUSÓ—ĞÓÑWÑ’STËÑSPÕSÓ—ÕTĞP’SUWĞÓÑWÑ’STËÑSPÕSÓ—ÑS•–WĞÓÑWÑ’STËTS—ĞÒTÔÒT×Ô‘SPP’SUWĞÓÑWÑ’STËTS—ĞÒTÔÒT×ÔÓÕTÑWÔ‘PÓÕ‘T–WĞÓÑWÑ’STËTS—ĞÒTÔÒT×Ñ’VT‘WĞÓÓTUP’SUWĞÓÑWÑ’STËTS—ĞÒTÔÒT×ÔP“P×Ñ×ĞÓÑWÑ’STËTS—ÑURSÑ’ST—ÔÕP’SUWĞÓÑWÑ’STËĞUSÑ×Ñ’ST—ĞÓÓ•“Ó×ÕRWĞÓÑWÑ’STÊHÜ‚ˆ	ÜÙ[Xİ[Û”ÛØÚX[™]šY]Ô™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™	ÜÙ[Xİ[Û”ÛØÚX[™]šY]Ñš^\™\ÉÈ›İ[ˆ[XYÙKˆ	ØÛÙWÜÙ[Xİ[Û—ÜÛØÚX[Ü™]šY]×Ú[XYÙWÜØÛÜIÊBˆ™YY
™\]Z\™YØÛÙWÙš[\ÈOHTS—ÓRS’WÔ‘SUQĞÓÕS•ĞÓÑWÑ’STÈÜ‚ˆ	Ú˜\[“Z[šT™[]YÛİ[™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™	Ú˜\[“Z[šT™[]YÛİ[š^\™\ÉÈ›İ[ˆ[XYÙKˆ	ØÛÙWÚ˜\[—ÛZ[šWÜ™[]YØÛİ[Ú[XYÙWÜØÛÜIÊBˆ™YY
™\]Z\™YØÛÙWÙš[\ÈOHÑSPÕSÓ—ĞÒUWÔÒT’S‘×ĞÓÑWÑ’STÈÜ‚ˆ	ÜÙ[Xİ[ÛÚ]TÚ\š[™Ô™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™	ÜÙ[Xİ[ÛÚ]TÚ\š[™Ñš^\™\ÉÈ›İ[ˆ[XYÙKˆ	ØÛÙWÜÙ[Xİ[Û—ØÚ]WÜÚ\š[™×Ú[XYÙWÜØÛÜIÊBˆYˆ™\]Z\™YØÛÙWÙš[\ÈOH’UPÖWÕRWĞÓÑWÑ’STÎ‚ˆ™YY
[XYÙK™Ù]
	Ü›İXİY]^Ù\[ÛœÉÊHOH’UPÖWÕRWÔ“ÕPÕQÑVÑTSÓ”È[™ˆš]˜XŞWİZWÜÛİ\˜ÙWÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	Üš]˜XŞUZT™]šY]ÙYÛİ\˜ÙIÊK[XYÙJBˆ[™	Ú˜\[•ZTİÔ™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙBˆ[™	ØÛÛÚÚYS›İXÙT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙBˆ[™	Û[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙBˆ[™	ÜİšXİ[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙK	ØÛÙWÜš]˜XŞWİZWÚ[XYÙWÜØÛÜIÊBˆ[Yˆ™\]Z\™YØÛÙWÙš[\ÈOHTS—ÕRWÔÕ×ĞÓÑWÑ’STÎ‚ˆ™YY
	Ü›İXİY]^Ù\[ÛœÉÈ›İ[ˆ[XYÙH[™	Üš]˜XŞUZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆ	ØÛÛÚÚYS›İXÙT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™	Û[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆ	ÜİšXİ[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆ˜\[—İZWÜİ×ÜÛİ\˜ÙWÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	Ú˜\[•ZTİÔ™]šY]ÙYÛİ\˜ÙIÊK[XYÙJK	ØÛÙWÚ˜\[—İZWÜİ×Ú[XYÙWÜØÛÜIÊBˆ[Yˆ™\]Z\™YØÛÙWÙš[\ÈOHÓÓÒÒQWÓ“ÕPÑWĞÓÑWÑ’STÎ‚ˆ™YY
	Ü›İXİY]^Ù\[ÛœÉÈ›İ[ˆ[XYÙH[™	Üš]˜XŞUZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆ	Ú˜\[•ZTİÔ™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆ	Û[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆ	ÜİšXİ[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆÛÛÚÚYWÛ›İXÙWÜÛİ\˜ÙWÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	ØÛÛÚÚYS›İXÙT™]šY]ÙYÛİ\˜ÙIÊK[XYÙJK	ØÛÙWØÛÛÚÚYWÛ›İXÙWÚ[XYÙWÜØÛÜIÊBˆ[Yˆ™\]Z\™YØÛÙWÙš[\ÈOH•SQT’P×ĞÓÕS•ÕRWĞÓÑWÑ’STÎ‚ˆ™YY
	Ü›İXİY]^Ù\[ÛœÉÈ›İ[ˆ[XYÙH[™	Üš]˜XŞUZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆ	Ú˜\[•ZTİÔ™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™	ØÛÛÚÚYS›İXÙT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆ	ÜİšXİ[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆ[Y\šX×ØÛİ[İZWÜÛİ\˜ÙWÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	Û[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÊK[XYÙJK	ØÛÙWÛ[Y\šX×ØÛİ[İZWÚ[XYÙWÜØÛÜIÊBˆ[Yˆ™\]Z\™YØÛÙWÙš[\ÈOHÕ’PÕÓ•SQT’P×ĞÓÕS•ÕRWĞÓÑWÑ’STÎ‚ˆ™YY
	Ü›İXİY]^Ù\[ÛœÉÈ›İ[ˆ[XYÙH[™	Üš]˜XŞUZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆ	Ú˜\[•ZTİÔ™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™	ØÛÛÚÚYS›İXÙT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆ	Û[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆİšXİÛ[Y\šX×ØÛİ[İZWÜÛİ\˜ÙWÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	ÜİšXİ[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÊK[XYÙJK	ØÛÙWÜİšXİÛ[Y\šX×ØÛİ[İZWÚ[XYÙWÜØÛÜIÊBˆ[Yˆ™\]Z\™YØÛÙWÙš[\ÈOHTS—ÔĞSÕSÓ”×ÕRWĞÓÑWÑ’STÎ‚ˆ™YY
	Ü›İXİY]^Ù\[ÛœÉÈ›İ[ˆ[XYÙH[™	Üš]˜XŞUZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆ	Ú˜\[•ZTİÔ™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™	ØÛÛÚÚYS›İXÙT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆ	Û[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™	ÜİšXİ[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙH[™ˆ˜\[—ÜØ[˜İ[Ûœ×İZWÜÛİ\˜ÙWÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	Ú˜\[”Ø[˜İ[ÛœÕZT™]šY]ÙYÛİ\˜ÙIÊK[XYÙJKˆ	ØÛÙWÚ˜\[—ÜØ[˜İ[Ûœ×İZWÚ[XYÙWÜØÛÜIÊBˆ[Yˆ™\]Z\™YØÛÙWÙš[\ÈOHÑSPÕSÓ—ĞÒUWÔÒT’S‘×ĞÓÑWÑ’STÎ‚ˆ™YY
[
Ù^H›İ[ˆ[XYÙH›ÜˆÙ^H[ˆ
	Ü›İXİY]^Ù\[ÛœÉË	Üš]˜XŞUZT™]šY]ÙYÛİ\˜ÙIËˆ	Ú˜\[•ZTİÔ™]šY]ÙYÛİ\˜ÙIË	ØÛÛÚÚYS›İXÙT™]šY]ÙYÛİ\˜ÙIË	Û[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIËˆ	ÜİšXİ[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIË	Ú˜\[”Ø[˜İ[ÛœÕZT™]šY]ÙYÛİ\˜ÙIÊJH[™ˆÙ[Xİ[Û—ØÚ]WÜÚ\š[™×ÜÛİ\˜ÙWÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	ÜÙ[Xİ[ÛÚ]TÚ\š[™Ô™]šY]ÙYÛİ\˜ÙIÊK[XYÙJH[™ˆÙ[Xİ[Û—ØÚ]WÜÚ\š[™×Ùš^\™WÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	ÜÙ[Xİ[ÛÚ]TÚ\š[™Ñš^\™\ÉÊK[XYÙJKˆ	ØÛÙWÜÙ[Xİ[Û—ØÚ]WÜÚ\š[™×Ú[XYÙWÜØÛÜIÊBˆ[Yˆ™\]Z\™YØÛÙWÙš[\ÈOHTS—ÓRS’WÔ‘SUQĞÓÕS•ĞÓÑWÑ’STÎ‚ˆ™YY
[
Ù^H›İ[ˆ[XYÙH›ÜˆÙ^H[ˆ
	Ü›İXİY]^Ù\[ÛœÉË	Üš]˜XŞUZT™]šY]ÙYÛİ\˜ÙIËˆ	Ú˜\[•ZTİÔ™]šY]ÙYÛİ\˜ÙIË	ØÛÛÚÚYS›İXÙT™]šY]ÙYÛİ\˜ÙIË	Û[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIËˆ	ÜİšXİ[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIË	Ú˜\[”Ø[˜İ[ÛœÕZT™]šY]ÙYÛİ\˜ÙIËˆ	ÜÙ[Xİ[ÛÚ]TÚ\š[™Ô™]šY]ÙYÛİ\˜ÙIË	ÜÙ[Xİ[ÛÚ]TÚ\š[™Ñš^\™\ÉÊJH[™ˆ˜\[—ÛZ[šWÜ™[]YØÛİ[ÜÛİ\˜ÙWÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	Ú˜\[“Z[šT™[]YÛİ[™]šY]ÙYÛİ\˜ÙIÊK[XYÙJH[™ˆ˜\[—ÛZ[šWÜ™[]YØÛİ[Ùš^\™WÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	Ú˜\[“Z[šT™[]YÛİ[š^\™\ÉÊK[XYÙJKˆ	ØÛÙWÚ˜\[—ÛZ[šWÜ™[]YØÛİ[Ú[XYÙWÜØÛÜIÊBˆ[Yˆ™\]Z\™YØÛÙWÙš[\È[ˆ
ÑSPÕSÓ—ÔÓĞÒPSÔ‘U’QU×ĞÓÑWÑ’STËÑSPÕSÓ—ÔÒT’S‘×ĞÓÓTUP’SUWĞÓÑWÑ’STËÒT’S‘×Ô‘TÕÔUSÓ—ĞÓÑWÑ’STËÑSPÕSÓ—ÕTĞP’SUWĞÓÑWÑ’STËÑSPÕSÓ—ÑS•–WĞÓÑWÑ’STËTS—ĞÒTÔÒT×Ô‘SPP’SUWĞÓÑWÑ’STËTS—ĞÒTÔÒT×ÔÓÕTÑWÔ‘PÓÕ‘T–WĞÓÑWÑ’STËTS—ĞÒTÔÒT×Ñ’VT‘WĞÓÓTUP’SUWĞÓÑWÑ’STËTS—ĞÒTÔÒT×ÔP“P×Ñ×ĞÓÑWÑ’STËTS—ÑURSÑ’ST—ÔÕP’SUWĞÓÑWÑ’STËĞUSÑ×Ñ’ST—ĞÓÓ•“Ó×ÕRWĞÓÑWÑ’STÊN‚ˆ™YY
[
Ù^H›İ[ˆ[XYÙH›ÜˆÙ^H[ˆ
	Ü›İXİY]^Ù\[ÛœÉË	Üš]˜XŞUZT™]šY]ÙYÛİ\˜ÙIËˆ	Ú˜\[•ZTİÔ™]šY]ÙYÛİ\˜ÙIË	ØÛÛÚÚYS›İXÙT™]šY]ÙYÛİ\˜ÙIË	Û[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIËˆ	ÜİšXİ[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIË	Ú˜\[”Ø[˜İ[ÛœÕZT™]šY]ÙYÛİ\˜ÙIËˆ	ÜÙ[Xİ[ÛÚ]TÚ\š[™Ô™]šY]ÙYÛİ\˜ÙIË	ÜÙ[Xİ[ÛÚ]TÚ\š[™Ñš^\™\ÉËˆ	Ú˜\[“Z[šT™[]YÛİ[™]šY]ÙYÛİ\˜ÙIË	Ú˜\[“Z[šT™[]YÛİ[š^\™\ÉÊJH[™ˆÙ[Xİ[Û—ÜÛØÚX[Ü™]šY]×Ù˜[Z[WÜÛİ\˜ÙWÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	ÜÙ[Xİ[Û”ÛØÚX[™]šY]Ô™]šY]ÙYÛİ\˜ÙIÊK[XYÙJH[™ˆÙ[Xİ[Û—ÜÛØÚX[Ü™]šY]×Ùš^\™WÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	ÜÙ[Xİ[Û”ÛØÚX[™]šY]Ñš^\™\ÉÊK[XYÙJKˆ	ØÛÙWÜÙ[Xİ[Û—ÜÛØÚX[Ü™]šY]×Ú[XYÙWÜØÛÜIÊBˆ[Yˆ˜\[—ØÛÛXš[™YÚY[]JÙ[‹œ[ŠN‚ˆ™YY
[XYÙK™Ù]
	Ü›İXİY]^Ù\[ÛœÉÊHOH˜\[—ØÛÛXš[™YÜ[™[Ü]ÊÙ[‹œ[ŠH[™[
Ù^H›İ[ˆ[XYÙH›ÜˆÙ^H[‚ˆ
	Üš]˜XŞUZT™]šY]ÙYÛİ\˜ÙIË	Ú˜\[•ZTİÔ™]šY]ÙYÛİ\˜ÙIË	ØÛÛÚÚYS›İXÙT™]šY]ÙYÛİ\˜ÙIËˆ	Û[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIË	ÜİšXİ[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÊJK	Ú˜\[—Û˜][Û˜[ÜİXØÙ\ÜÛÜ—Ü›İXİYÚ[XYÙIÊBˆ[YˆØÛÜH[ˆ
TS—ÔQÒSUSÓ—ĞÓÑWÔĞÓÔKTS—ÔÕP’SUWĞÓÑWÔĞÓÔJN‚ˆ™YY
	Ü›İXİY]^Ù\[ÛœÉÈ›İ[ˆ[XYÙH[™	Üš]˜XŞUZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙBˆ[™	Ú˜\[•ZTİÔ™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙBˆ[™	ØÛÛÚÚYS›İXÙT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙBˆ[™	Û[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙBˆ[™	ÜİšXİ[Y\šXĞÛİ[ZT™]šY]ÙYÛİ\˜ÙIÈ›İ[ˆ[XYÙK	ØÛÙWÜYÚ[˜][Û—Ú[XYÙWÜØÛÜIÊBˆİÜ˜YÙHHÚXÚÙYØÛÙWÚ[XYÙWÜİÜ˜YÙWÜ›ÛÙŠÙ[‹œ[‹[XYÙJBˆÈ\ØYY\˜Ú]™\È[™XYHØØİ\H\ÚËˆ™\Ù\™HHÛÛ\]HXÚÙYˆÈÛÛ[[™XİX[[œXÚÙYÛ˜\ÚİÈYX\İ\™Y[ˆH\ÛÛ]YY[[Û‹‚ˆÈØÚÙ\ˆKŒKŒÈ[œÜXİ”Ú^™H[ˆ\İÜšXØ[™XÙZ\È\ÈXÚÙY[Û›K‚ˆÛÜYYØ]\ÈHİ[J™]×Ùš[\ÖÛ˜[YWVÉØ]\É×H›Üˆ˜[YH[ˆÑS‘TUSÓ—Ñ’STÊBˆÙ[‹˜ÛÙWÚ[XYÙWÜİÜ˜YÙWØ]\ÈHİÜ˜YÙVÉØÛÛ[]\É×H
ÈİÜ˜YÙVÉİ[œXÚÙY]\É×Bˆ\ØYÙHHÜËœİ]™œÊÙ[‹™\™XİÜJBˆ™YY
\ØYÙK™—Ø˜]˜Z[
ˆ\ØYÙK™—ÙœœÚ^™HHÛÜYYØ]\È
ÈÙ[‹˜ÛÙWÚ[XYÙWÜİÜ˜YÙWØ]\È
È‘SPTÑWÑTÒ×ÓÔTUS‘×Ô‘TÑT•‘Kˆ	ØÛÙWÙ\Ú×ÜÜXÙIÊBˆY[]Y\ÈHÛ˜[YNˆ™]\ÙWÙš[WÚY[]J\™XİÜHÈ	ÙÙ[™\˜][Û‰ÈÈ˜[YJH›Üˆ˜[YH[ˆÑS‘TUSÓ—Ñ’STßBˆ™YY
[
Y[]Y\ÖÛ˜[YWVÌ—HOH™]×Ùš[\ÖÛ˜[YWVÉØ]\É×H›Üˆ˜[YH[ˆÑS‘TUSÓ—Ñ’STÊK	ØÛÙWÜÛİ\˜ÙWÜÚ^™IÊBˆ›Üˆ˜[YH[ˆÛÜY
ÑS‘TUSÓ—Ñ’STÊN‚ˆÙ[‹™İX\™

Bˆ™YY
š[WÜÚJ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊHOHÛİ\˜ÙWÜ[—ÜÚK	ØÛÙWÜÛİ\˜ÙWÜ[—ØÚ[™ÙY	ÊBˆ™]\ÙWØÛÜWÙš[J\™XİÜHÈ	ÙÙ[™\˜][Û‰ÈÈ˜[YKÙ[‹™Ù[™\˜][ÛˆÈ˜[YK™]×Ùš[\ÖÛ˜[YWKY[]Y\ÖÛ˜[YWJBˆÙ[™\˜][Û—Ü™Y™\™[˜ÙJÊŠœ™]š[İ\Ë	Ü[[YTÚIÎˆÙ[‹œ[–ÉÜ[[YTÚI×_KÙ[‹œ[–ÉÛ›Û˜ÙI×JBˆ™YY
[
™]\ÙWÙš[WÚY[]J\™XİÜHÈ	ÙÙ[™\˜][Û‰ÈÈ˜[YJHOHY[]Y\ÖÛ˜[YWH›Üˆ˜[YH[ˆÑS‘TUSÓ—Ñ’STÊH[™ˆš[WÜÚJ\™XİÜHÈ	ÔS‹šœÛÛ‰ÊHOHÛİ\˜ÙWÜ[—ÜÚK	ØÛÙWÜÛİ\˜ÙWØÚ[™ÙY	ÊBˆ\ØÜš\ÜˆHÜË›Ü[ŠÙ[‹™Ù[™\˜][Û‹ÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–JBˆN‚ˆÜË™œŞ[˜Ê\ØÜš\ÜŠBˆš[˜[N‚ˆÜË˜ÛÜÙJ\ØÜš\ÜŠBˆÙ[‹™İX\™

BˆÙ[‹˜ÛÙWÙÙ[™\˜][Û—ØÛÜHHÉÙš[\ÉÎˆ[ŠÑS‘TUSÓ—Ñ’STÊK	Ø]\ÉÎˆÛÜYYØ]\Ëˆ	ÜÛİ\˜ÙQİÛ›ØYÉÎˆ	ÙÙ[™\˜][Û’Y	ÎˆÙ[‹œ[–ÉÙÙ[™\˜][Û’Y	×_B‚ˆYˆ\ØYÙœ›ÛWÜ™YÊÙ[‹˜[YKÛİ\˜ÙKÛ—Ü›ÙÜ™\ÜÏS›Û™JN‚ˆ™YY
˜[YHOH	Ú[XYÙK\‰È[™ÛÙWİ\]JÙ[‹œ[ŠH[™˜[YH›İ[ˆÙ[‹\ØYY[™ˆ›İÙ[‹˜Ø[™Y]H[™›İÙ[‹œİÚ]ÚY[™›İÙ[‹˜XØÙ\Y	Ü™Y×Ú[XYÙWÜØÛÜIÊBˆ\™Ù]XY\œË\ØÜš\ÜˆHÚXÚÙYÜ™Y×Ú[XYÙWÜÛİ\˜ÙJÙ[‹œ[‹Ûİ\˜ÙJBˆÈ\È\ÙH™XÙY\Èİ\ÜİÚ]Úˆ™]™\ˆ™\XÙH[ˆXİ]™Hœ›İÜÙ\ˆÜ‚ˆÈİ\ˆÜ\˜][Û‰ÜÈ[\›KˆHXœÛÛ]H[\›H›İ[™ÈÛÛ›™XİÚXY\‚ˆÈİ[Ë[˜ÛY[™ÈšXÚÛ[™ÈXY\œÈÚXÚ™\Ù]ÛØÚÙ]YH[Y[İ]Ë‚ˆ™YY
ÚYÛ˜[™Ù]][Y\ŠÚYÛ˜[’USQT—Ô‘PS
HOH
ŒŒ
K	Ü™Y×Ú[XYÙWÙXY[™WÜİ]IÊBˆ™]š[İ\×Ú[™\ˆHÚYÛ˜[™Ù]ÚYÛ˜[
ÚYÛ˜[”ÒQĞS“JBˆÛÛ›™Xİ[ÛˆH™\ÜÛœÙHH›Û™BˆXY[™HH[YK›[Û›İÛšXÊ
H
È‘Q×ÒSPQÑWÒPQT”×ÔÑPÓÓ‘Â‚ˆYˆ]™J
N‚ˆYHXY[™HH[YK›[Û›İÛšXÊ
Bˆ™YY
Yˆ	Ü™Y×Ú[XYÙWÙXY[™IÊBˆ™]\›ˆY‚ˆYˆ^\™Y

—ÊN‚ˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİÜ™Y×Ú[XYÙWÙXY[™IÊB‚ˆÚYÛ˜[œÚYÛ˜[
ÚYÛ˜[”ÒQĞS“K^\™Y
BˆN‚ˆÚYÛ˜[œÙ]][Y\ŠÚYÛ˜[’USQT—Ô‘PS‘Q×ÒSPQÑWÒPQT”×ÔÑPÓÓ‘ÊBˆÈ\™XİÈYÛ›Ü™\È›ŞH[š\›Û›Y[˜\šXX›\È[™\È›ÂˆÈ™Y\™XİXXÚ[™\Kˆ›Ü›X[Ş\İ[HÈÙ\YšXØ]KÚÜİ˜[YBˆÈ˜[Y][Ûˆ™[XZ[œÈ[˜X›Y›ÜˆHÚ[™ÛHš^Y‘QÈ[™Ú[‚ˆÛÛ›™Xİ[ÛˆH˜ÛY[’ĞÛÛ›™Xİ[ÛŠ‘Q×ÒSPQÑWÒÔÕËˆ[Y[İ][Z[Š‘Q×ÒSPQÑWÒQWÔÑPÓÓ‘Ë]™J
JKÛÛ^\ÜÛ˜Ü™X]WÙY˜][ØÛÛ^

JBˆÛÛ›™Xİ[Û‹œ™\]Y\İ
	ÑÑU	Ë\™Ù]XY\œÏZXY\œÊBˆ™\ÜÛœÙHHÛÛ›™Xİ[Û‹™Ù]™\ÜÛœÙJ
Bˆ]™J
Bˆ™YY
™\ÜÛœÙKœİ]\ÈOHŒ	Ü™Y×Ú[XYÙWÚ	ÊBˆY]Y]HHßBˆ›ÜˆÙ^K˜[YH[ˆ™\ÜÛœÙK™Ù]XY\œÊ
N‚ˆÙ^HHÙ^K›İÙ\Š
BˆYˆÙ^H[ˆÉØÛÛ[[[™İ	Ë	ØÛÛ[Y[˜ÛÙ[™ÉË	İ˜[œÙ™\‹Y[˜ÛÙ[™ÉË	ØÛÛ[\˜[™ÙIË	Ù]YÉË	ÛØØ][Û‰ßN‚ˆ™YY
Ù^H›İ[ˆY]Y]K	Ü™Y×Ú[XYÙWÚXY\œÉÊBˆY]Y]VÚÙ^WHH˜[YBˆ™YY
Y]Y]K™Ù]
	ØÛÛ[[[™İ	ÊHOHİŠ\ØÜš\Ü–ÉØÛÛ\™\ÜÙY]\É×JH[™ˆY]Y]K™Ù]
	Ù]YÉÊHOHÛİ\˜ÙVÉÙ]YÉ×H[™ˆY]Y]K™Ù]
	ØÛÛ[Y[˜ÛÙ[™ÉË	ÚY[]IÊK›İÙ\Š
HOH	ÚY[]IÈ[™ˆ›İ[JÙ^H[ˆY]Y]H›ÜˆÙ^H[ˆ
	İ˜[œÙ™\‹Y[˜ÛÙ[™ÉË	ØÛÛ[\˜[™ÙIË	ÛØØ][Û‰ÊJKˆ	Ü™Y×Ú[XYÙWÚXY\œÉÊBˆÈÚYÕ]]Üš^™\È\ÈÑUÚ[ˆ]Ü[œËˆY\ˆH^XİØš™XİˆÈ[™[™İ\™HÛÛ™š\›YY™\Ù\™HH›ÙÜ™\ÜÚ[™È˜[œÙ™\ˆXÜ›ÜÜÂˆÈÚYÛ˜]\™HYÙNÈHÛØÚÙ][™ÔÒ]K\›ÙÜ™\ÜÈ[Y\œÈ›İ[™YBˆÈÛÜšÈÚ]İ][\ÜÚ[™È[›İ\ˆİ[İÛ›ØY\˜][Û‹‚ˆÚYÛ˜[œÙ]][Y\ŠÚYÛ˜[’USQT—Ô‘PS
B‚ˆÛ\ÜÈ[XYÙP›ÙN‚ˆ™XÙZ]™YH‚ˆYˆ™XY
›ÙKÚ^™JN‚ˆYˆÛÛ›™Xİ[Û‹œÛØÚÈ\È›İ›Û™N‚ˆÛÛ›™Xİ[Û‹œÛØÚËœÙ][Y[İ]
‘Q×ÒSPQÑWÒQWÔÑPÓÓ‘ÊBˆN‚ˆÚ[šÈH™\ÜÛœÙKœ™XYJÚ^™JBˆ^Ù\[Y[İ]\œ›Ü‚ˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİÜ™Y×Ú[XYÙWÚYWİ[Y[İ]	ÊHœ›ÛH›Û™Bˆ™YY
\Ú[œİ[˜ÙJÚ[šË]\ÊH[™[ŠÚ[šÊHHÚ^™K	Ü™Y×Ú[XYÙWØ›ÙIÊBˆš\œİH›ÙKœ™XÙZ]™YOHˆ›ÙKœ™XÙZ]™Y
ÏH[ŠÚ[šÊBˆYˆš\œİ[™Ú[šÈ[™Û—Ü›ÙÜ™\ÜÈ\È›İ›Û™N‚ˆÈHš\œİ™X[]Hİ\È›ÙH]™[™\ÜÈ[[YYX][NÂˆÈHÛİÈXY\ˆ\ÙHØ[››İÛÛœİ[YHHš\œİÌÈÙ‚ˆÈH^\İ[™È\š[ÙXÈ]K\›ÙÜ™\ÜÈ[\˜[‚ˆÛ—Ü›ÙÜ™\ÜÊÉÜ\ÙIÎˆ	Ü™XÙZ]š[™ÉË	Ü™XÙZ]™Y]\ÉÎˆ›ÙKœ™XÙZ]™Yˆ	Ù^XİY]\ÉÎˆ\ØÜš\Ü–ÉØÛÛ\™\ÜÙY]\É×_JBˆYˆ›ÙKœ™XÙZ]™YOH\ØÜš\Ü–ÉØÛÛ\™\ÜÙY]\É×N‚ˆÛÛ›™Xİ[Û‹˜ÛÜÙJ
Bˆ™]\›ˆÚ[šÂ‚ˆ™]\›ˆÙ[‹\ØY
˜[YK[XYÙP›ÙJ
KÛ—Ü›ÙÜ™\ÜÊBˆ^Ù\™[X\ÙQ\œ›Ü‚ˆ˜Z\ÙBˆ^Ù\
ÔÑ\œ›Ü‹˜ÛY[’^Ù\[ÛŠN‚ˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİÜ™Y×Ú[XYÙWİ˜[œÜÜ	ÊHœ›ÛH›Û™Bˆš[˜[N‚ˆÚYÛ˜[œÙ]][Y\ŠÚYÛ˜[’USQT—Ô‘PS
BˆÚYÛ˜[œÚYÛ˜[
ÚYÛ˜[”ÒQĞS“K™]š[İ\×Ú[™\ŠBˆYˆ™\ÜÛœÙH\È›İ›Û™N‚ˆ™\ÜÛœÙK˜ÛÜÙJ
BˆYˆÛÛ›™Xİ[Ûˆ\È›İ›Û™N‚ˆÛÛ›™Xİ[Û‹˜ÛÜÙJ
B‚ˆYˆ\ØY
Ù[‹˜[YKİ™X[KÛ—Ü›ÙÜ™\ÜÏS›Û™JN‚ˆ™YY
˜[YH[ˆ^XİYÙš[\ÊÙ[‹œ[ŠH[™˜[YH›İ[ˆÙ[‹\ØYY[™›İÙ[‹˜Ø[™Y]K	İ\ØYÜØÛÜIÊBˆ\ØÜš\ÜˆH™^
ˆ›Üˆˆ[ˆÙ[‹œ[–ÉÙš[\É×HYˆ–ÉÛ˜[YI×HOH˜[YJBˆ]Wİ\]HHÙ[™\˜][Û—İ\]JÙ[‹œ[ŠBˆYˆ]Wİ\]N‚ˆÈHY™™\™[\ÚÈÛÛœİ[Y\ˆX^H]™H[˜[Y]Y[š]YZ\ÜÚ[Û‹‚ˆÈ›İHÛÛ\™\ÜÙY˜[œÜÜ[™˜]È™\İ[ÛÙ^\İ[\Ü˜\š[K‚ˆ™\]Z\™WÙÙ[™\˜][Û—ÜÜXÙJÙ[‹™\™XİÜK\ØÜš\Ü–ÉØÛÛ\™\ÜÙY]\É×H
È\ØÜš\Ü–ÉØ]\É×JBˆXÚÙYHÙ[‹™\™XİÜHÈ
˜[YH
È	Ëš[˜ÛÛZ[™Ë™Ş‰ÊBˆYÙ\İH\ÚX‹œÚLMŠ
Bˆ™[XZ[š[™ÈH\ØÜš\Ü–ÉØÛÛ\™\ÜÙY]\É×Bˆ\İÜ›ÙÜ™\ÜÈH›Û™B‚ˆYˆ›ÙÜ™\ÜÊ\ÙK›Ü˜ÙOQ˜[ÙJN‚ˆ›Û›ØØ[\İÜ›ÙÜ™\ÜÂˆYˆÛ—Ü›ÙÜ™\ÜÈ\È›Û™N‚ˆ™]\›‚ˆ›İÈH[YK›[Û›İÛšXÊ
BˆYˆ›Ü˜ÙHÜˆ\İÜ›ÙÜ™\ÜÈ\È›Û™HÜˆ›İÈH\İÜ›ÙÜ™\ÜÈHÌ‚ˆÈÛİ[È\ØÜšX™H]\È™XYH\ÈÜİ›İH\˜X›HÜ‚ˆÈXØÙ\Y™[X\ÙKˆ™]™\ˆ[˜ÛYH^[ØY]ÜˆY]Y]K‚ˆÛ—Ü›ÙÜ™\ÜÊÉÜ\ÙIÎˆ\ÙK	Ü™XÙZ]™Y]\ÉÎˆ\ØÜš\Ü–ÉØÛÛ\™\ÜÙY]\É×HH™[XZ[š[™Ëˆ	Ù^XİY]\ÉÎˆ\ØÜš\Ü–ÉØÛÛ\™\ÜÙY]\É×_JBˆ\İÜ›ÙÜ™\ÜÈH›İÂ‚ˆ™HÜË›Ü[ŠXÚÙYÜË“×ÕÔ“Ó“HÜË“×ĞÔ‘PUÜË“×ÑVÓÜË“×Ó“Ñ“ÓÕËÍŒ
BˆÚ]ÜË™™Ü[Š™	İØ‰ÊH\È\™Ù]‚ˆ›ÙÜ™\ÜÊ	Ü™XÙZ]š[™ÉËYJBˆÚ[H™[XZ[š[™Î‚ˆÚ[šÈHİ™X[Kœ™XY
Z[ŠL
ˆL™[XZ[š[™ÊJBˆ™YY
Ú[šË	İ\ØYÚ[˜ÛÛ\]IÊBˆYˆ]Wİ\]N‚ˆ™\]Z\™WÙÙ[™\˜][Û—ÜÜXÙJÙ[‹™\™XİÜK[ŠÚ[šÊJBˆ\™Ù]Üš]JÚ[šÊBˆYÙ\İ\]JÚ[šÊBˆ™[XZ[š[™ÈOH[ŠÚ[šÊBˆ›ÙÜ™\ÜÊ	Ü™XÙZ]š[™ÉÊBˆ›ÙÜ™\ÜÊ	İ™\šYZ[™ÉËYJBˆ\™Ù]™›\Ú

BˆÜË™œŞ[˜Ê\™Ù]™š[[›Ê
JBˆYˆ]Wİ\]N‚ˆ™\]Z\™WÙÙ[™\˜][Û—ÜÜXÙJÙ[‹™\™XİÜK\ØÜš\Ü–ÉØ]\É×JBˆ™YY
YÙ\İš^YÙ\İ

HOH\ØÜš\Ü–ÉØÛÛ\™\ÜÙYÚLM‰×K	İ\ØYØÚXÚÜİ[IÊBˆš[[˜[YHHÙ[‹™š[WÜ]
˜[YJBˆYÙ\İH\ÚX‹œÚLMŠ
Bˆİ[Hˆ™HÜË›Ü[Šš[[˜[YKÜË“×ÕÔ“Ó“HÜË“×ĞÔ‘PUÜË“×ÑVÓÜË“×Ó“Ñ“ÓÕËÍ
BˆÚ]ÜË™™Ü[Š™	İØ‰ÊH\È\™Ù]Şš\›Ü[ŠXÚÙY	Ü˜‰ÊH\ÈÛİ\˜ÙN‚ˆ›ÜˆÚ[šÈ[ˆ]\Š[X™NˆÛİ\˜ÙKœ™XY
L
ˆL
K‰ÉÊN‚ˆİ[
ÏH[ŠÚ[šÊBˆ™YY
İ[H\ØÜš\Ü–ÉØ]\É×K	ÙXÛÙYÜÚ^™IÊBˆYˆ]Wİ\]N‚ˆ™\]Z\™WÙÙ[™\˜][Û—ÜÜXÙJÙ[‹™\™XİÜK[ŠÚ[šÊJBˆYÙ\İ\]JÚ[šÊBˆ\™Ù]Üš]JÚ[šÊBˆ\™Ù]™›\Ú

BˆÜË™œŞ[˜Ê\™Ù]™š[[›Ê
JBˆYˆ]Wİ\]N‚ˆ™\]Z\™WÙÙ[™\˜][Û—ÜÜXÙJÙ[‹™\™XİÜJBˆ™YY
İ[OH\ØÜš\Ü–ÉØ]\É×H[™YÙ\İš^YÙ\İ

HOH\ØÜš\Ü–ÉÜÚLM‰×K	ÙXÛÙYØÚXÚÜİ[IÊBˆ™YY
š[WÜÚJš[[˜[YJHOH\ØÜš\Ü–ÉÜÚLM‰×K	ÛØØ[Ü™XY˜XÚÉÊBˆXÚÙY[›[šÊ
BˆÙ[‹\ØYY˜Y
˜[YJBˆ™]\›ˆÉÙš[IÎˆ˜[YK	Ø]\ÉÎˆİ[	İ™\šYšYY	ÎˆY_B‚ˆYˆİX\™
Ù[ŠN‚ˆ™YY
Ù[‹›ØÚÈ\È›İ›Û™H[™Ù[‹œ™]Z[™Y\È›İ›Û™K	Û›İÛØÚÙY	ÊBˆİ\œ™[HØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
ÈÙ[‹œ™]Z[™YÉÒY	×H
È	ËÚœÛÛ‰ÊBˆ™Yİ[\ŠÓÓ‘’QËL
ˆL
Bˆ[™Ü™\ÜÈHÓÓ‘’QËœ™XYØ]\Ê
Bˆ™YY
[™Ü™\ÜÈOH
Ù[‹œ›ÜÜÙYYˆÙ[‹œİÚ]ÚY[ÙHÙ[‹›ÜšYÚ[˜[
K	Ú[™Ü™\Ü×ØÚ[™ÙY	ÊBˆ˜]×Û[İ[ÈHÙ]]ŠÙ[‹	Ü™]Z[™YÜ˜]×Û[İ[ÉËÙ[‹œ™]Z[™YÉÓ[İ[É×JBˆÚ[™ÙYÛÜ™\ˆH™]Z[™YÜÛ˜\ÚİÙİX\™
[™Ü™\ÜË[™Ü™\ÜËÙ[‹œ™]Z[™YÚY[]Kİ\œ™[˜]×Û[İ[Ë	Ü™]Z[™YØÚ[™ÙY	ÊBˆÙ[‹œ™]Z[™YÛ[İ[ÛÜ™\—İ˜\šX][ÛœÈHÙ]]ŠÙ[‹	Ü™]Z[™YÛ[İ[ÛÜ™\—İ˜\šX][ÛœÉË
H
È[
Ú[™ÙYÛÜ™\ŠBˆX[
Ù[‹›ÛÜÜ™]Z[™YÜ[[YJÙ[‹œ[ŠJB‚ˆYˆİ\
Ù[ŠN‚ˆYˆ˜\[—ØÛÛXš[™YÚY[]JÙ[‹œ[ŠN‚ˆ™YY
˜\[—ØØ[™Y]WÜÛXŞJÙ[‹œ[ŠK	Ú˜\[—ØØ[™Y]WÜÛXŞWÜ™\]Z\™Y	ÊBˆ™YY
Ù[‹\ØYYOH^XİYÙš[\ÊÙ[‹œ[ŠH[™Ù[‹˜Ø[™Y]H\È›Û™K	İ\ØYÛ›İØÛÛ\]IÊBˆYˆÙ[™\˜][Û—İ\]JÙ[‹œ[ŠN‚ˆ™\]Z\™WÙÙ[™\˜][Û—ÜÜXÙJÙ[‹™\™XİÜJBˆYˆ›İÙ]]ŠÙ[‹	Ü™]\ÙWİ™\šYšYY	Ë˜[ÙJN‚ˆÙ[‹›ØÚÈHÜË›Ü[Š	ËÜ[‹ÛØÚËØ]ØÙ[˜K\[[YKXÚ[™ÙK›ØÚÉËÜË“×Ô‘Ó“HÜË“×Ó“Ñ“ÓÕÈÜË“×ĞÓÑVPÊBˆ[™›ÈHÜË™œİ]
Ù[‹›ØÚÊBˆ™YY
İ]”×ÒTÔ‘QÊ[™›ËœİÛ[ÙJH[™[™›ËœİİZYOH[™[™›ËœİÛ›[šÈOHK	Ü[[YWÛØÚÉÊBˆ˜Û™›ØÚÊÙ[‹›ØÚË˜Û“ĞÒ×ÑV˜Û“ĞÒ×ÓŠBˆ[ÙN‚ˆ™YY
Ù[‹›ØÚÈ\È›İ›Û™K	Ü™]\ÙWÛØÚ×ÛÜİ	ÊBˆ™Yİ[\ŠÓÓ‘’QËL
ˆL
BˆÙ[‹›ÜšYÚ[˜[HÓÓ‘’QËœ™XYØ]\Ê
BˆÙ[‹›ÛÜÜH˜XÚÙ[™
Ù[‹›ÜšYÚ[˜[
Bˆ›İÜÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÚœÛÛØ[LIÊBˆ[œÜXİYHÙØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È›İÖÉÒY	×H
È	ËÚœÛÛ‰ÊH›Üˆ›İÈ[ˆ›İÜ×BˆÙ\š[™ÈHÜ›İÈ›Üˆ›İÈ[ˆ[œÜXİYYˆ[JİŠš[™[™Ë™Ù]
	ÒÜİÜ	Ë	ÉÊJHOHİŠÙ[‹›ÛÜÜ
Bˆ›Üˆš[™[™ÜÈ[ˆ
›İË™Ù]
	ÒÜİÛÛ™šYÉËßJK™Ù]
	ÔÜš[™[™ÜÉÊHÜˆßJK˜[Y\Ê
H›Üˆš[™[™È[ˆš[™[™ÜÊWBˆ™YY
[ŠÙ\š[™ÊHOHK	ÜÙ\š[™×ØÛÛZ[™\‰ÊBˆÙ[‹œ™]Z[™YHÙ\š[™ÖÌBˆYˆÙ]]ŠÙ[‹	Ü™]\ÙWİ™\šYšYY	Ë˜[ÙJN‚ˆÚ[™ÙYÛÜ™\ˆH™]Z[™YÜÛ˜\ÚİÙİX\™
Ù[‹›ÜšYÚ[˜[ÓÓ‘’QËœ™XYØ]\Ê
KÙ[‹œ™]\ÙWÜ™]Z[™YÚY[]KˆÙ[‹œ™]Z[™YÙ[‹œ™]Z[™YÜ˜]×Û[İ[Ë	Ü™]\ÙWÜ™]Z[™YØÚ[™ÙY	ÊBˆÙ[‹œ™]Z[™YÛ[İ[ÛÜ™\—İ˜\šX][ÛœÈ
ÏH[
Ú[™ÙYÛÜ™\ŠBˆ[ÙN‚ˆÙ[‹œ™]Z[™YÜ˜]×Û[İ[ÈHÛÜK™Y\ÛÜJÙ[‹œ™]Z[™YÉÓ[İ[É×JBˆÙ[‹œ™]Z[™YÛ[İ[ÛÜ™\—İ˜\šX][ÛœÈHˆ[ˆH[—ÛX\
Ù[‹œ™]Z[™Y
Bˆ™YY
[‹™Ù]
	ĞU•ĞÑSWÔ‘SPTÑWÔÒIÊHOH™]Z[™YÜ[[YJÙ[‹œ[ŠH[™[‹™Ù]
	ĞU•ĞÑSWĞĞSÕSUSÓ—Õ‘T”ÒSÓ‰ÊHOHĞSÕSUSÓˆ[™ˆÙ[‹œ™]Z[™YÉÔİ]I×VÉÔ[›š[™É×H[™›İÙ[‹œ™]Z[™YÉÒÜİÛÛ™šYÉ×VÉÔš]š[YÙY	×K	ÜÙ\š[™×ÚY[]IÊBˆ™YY
Ù[‹œ™]Z[™YÉĞÛÛ™šYÉ×K™Ù]
	ÕÛÜšÚ[™Ñ\‰ÊHOH	ËØ\	È[™Ù[‹œ™]Z[™YÉĞÛÛ™šYÉ×K™Ù]
	Õ\Ù\‰Ë	ÉÊH[ˆ
	ÉË	Ü›Ûİ	Ë	Ì	ÊK	ÜÙ\š[™×ØÛÛ™šYÉÊBˆYˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆÙ[‹™Ù[Ü™ÚXWØ[™YÚÛ›İÛYÙO]™\šYWÙÙ[Ü™ÚXWØ[™YÚÛ›İÛYÙJÙ[‹œ™]Z[™Y
Bˆ™YY
Ù[‹™Ù[Ü™ÚXWØ[™YÚÛ›İÛYÙHOHÙ[‹œ[–ÉÙÙ[Ü™ÚXP[™YÛ›İÛYÙI×K	ÙÙ[Ü™ÚXWÚÛ›İÛYÙWÜ™Y›YÚØÚ[™ÙY	ÊBˆYˆÜ™Y[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆÙ[‹™Ü™Y[—Ø[™YÚÛ›İÛYÙO]™\šYWÙÜ™Y[—Ø[™YÚÛ›İÛYÙJÙ[‹œ™]Z[™Y
Bˆ™YY
Ù[‹™Ü™Y[—Ø[™YÚÛ›İÛYÙHOHÙ[‹œ[–ÉÙÜ™Y[[™YÛ›İÛYÙI×K	ÙÜ™Y[—ÚÛ›İÛYÙWÜ™Y›YÚØÚ[™ÙY	ÊBˆ[İ[ÈHÙ[‹œ™]Z[™Y™Ù]
	Ó[İ[ÉË×JBˆ™YY
[İ[È[™[
›İË™Ù]
	Õ\IÊHOH	Øš[™	È[™›İË™Ù]
	Ô•ÉÊH\È˜[ÙH[™ˆ›İË™Ù]
	Ñ\İ[˜][Û‰ÊHOH	Ëİ˜\‹Ü[‹ÙØÚÙ\‹œÛØÚÉÈ›Üˆ›İÈ[ˆ[İ[ÊK	ÜÙ\š[™×Û[İ[ÉÊBˆš]˜]HHÜ›İÈ›Üˆ›İÈ[ˆ[İ[ÈYˆ›İÖÉÑ\İ[˜][Û‰×HOH	ËØ\Ù]KÚÛ›İÛYÙKÙ[˜ŞXÛÜYXKØØ[İ[][Û‹]ŒKšœÛÛ‰×Bˆ™YY
[Šš]˜]JHOHH[™š[WÜÚJ]
š]˜]VÌVÉÔÛİ\˜ÙI×JJHOBˆ	Í˜ØÍÙMLYXYNLLLYÙÙØLØØÌLLØLXNM˜˜ÙXLÍLØÉË	Ù[˜ŞXÛÜYXWİ[˜Ú[™ÙY	ÊBˆ™]š[İ\×ÙÙ[™\˜][ÛˆH›Û™BˆYˆXØÙ\Yİ\]JÙ[‹œ[ŠN‚ˆ™]š[İ\Ë™]š[İ\×Ü™XÙZ\™]š[İ\×Ü˜]ÈHXØÙ\YÜ™YXÙ\ÜÛÜŠÙ[‹œ[ŠBˆİ]ÛÛYHH™XYÛİ]ÛÛYJÉÜ[[YTÚIÎˆ™]š[İ\ÖÉÜ[[YTÚI×K	Û›Û˜ÙIÎˆ™]š[İ\×Ü™XÙZ\ÉÛ›Û˜ÙI×_JBˆ™YY
İ]ÛÛYK™Ù]
	Üİ]\ÉÊHOH	ØXØÙ\Y	È[™ˆİ]ÛÛYK™Ù]
	ÚÜİ™XÙZ\˜\ÙM	ÊHOH˜\ÙM˜[˜ÛÙJ™]š[İ\×Ü˜]ÊK™XÛÙJ
H[™ˆİ]ÛÛYK™Ù]
	ÚÜİ™XÙZ\ÚLM‰ÊHOHÚJ™]š[İ\×Ü˜]ÊK	Ü™YXÙ\ÜÛÜ—Û›İØXØÙ\Y	ÊBˆ™]š[İ\×ÙÙ[™\˜][ÛˆHÚXÚ×Û[İ[YÜ™Y™\™[˜ÙJÙ[‹œ™]Z[™Y™]š[İ\Ë™]š[İ\×Ü™XÙZ\ÉÛ›Û˜ÙI×JBˆÙ[‹œ™]Z[™YÚY[]HH›İXİYÚY[]JÙ[‹œ™]Z[™Y
BˆÙ[‹™İX\™

BˆYˆÛÙWİ\]JÙ[‹œ[ŠN‚ˆÙ[‹œ™\\™WØÛÙWÙÙ[™\˜][ÛŠ
BˆÛZ[YYHÚ[
š[™[™ÖÉÒÜİÜ	×JH›Üˆ›İÈ[ˆ[œÜXİY›Üˆš[™[™ÜÈ[‚ˆ
›İË™Ù]
	ÒÜİÛÛ™šYÉËßJK™Ù]
	ÔÜš[™[™ÜÉÊHÜˆßJK˜[Y\Ê
H›Üˆš[™[™È[ˆš[™[™ÜÂˆYˆİŠš[™[™Ë™Ù]
	ÒÜİÜ	Ë	ÉÊJKš\ÙYÚ]

_BˆÜÈHÜÜ›ÜˆÜ[ˆ˜[™ÙJÌÌLJHYˆÜ›İ[ˆÛZ[YYBˆ™YY
ÜË	ØØ[™Y]WÜÜİ[˜]˜Z[X›IÊBˆÙ[‹œÜHÜÖÌBˆÚ]ÛØÚÙ]œÛØÚÙ]
ÛØÚÙ]Q—ÒS‘UÛØÚÙ]”ÓĞÒ×ÔÕ‘PSJH\È›Ø™N‚ˆ›Ø™K˜š[™

	ÌLËŒŒŒIËÙ[‹œÜ
JBˆYˆ›İÙ[™\˜][Û—İ\]JÙ[‹œ[ŠH[™›İÙ]]ŠÙ[‹	Ü™]\ÙWİ™\šYšYY	Ë˜[ÙJN‚ˆYˆÛÙWİ\]JÙ[‹œ[ŠN‚ˆÈ™K[ØœÙ\™HY\ˆHİ[X[H\™ÙHÙ[™\˜][ÛˆÛÜKˆBˆÈÛÛ˜İ\œ™[\ÚÈÛÛœİ[Y\ˆ]\İ›İ[˜[Y]H™Y›YÚ‚ˆ\ØYÙHHÜËœİ]™œÊÙ[‹™\™XİÜJBˆ™YY
\ØYÙK™—Ø˜]˜Z[
ˆ\ØYÙK™—ÙœœÚ^™HHÙ[‹˜ÛÙWÚ[XYÙWÜİÜ˜YÙWØ]\È
È‘SPTÑWÑTÒ×ÓÔTUS‘×Ô‘TÑT•‘Kˆ	ØÛÙWÙ\Ú×ÜÜXÙIÊBˆ[™›ÈHØÚÙ\Š	ÑÑU	Ë	ËÚ[™›ÉÊBˆ™YY
[™›Ë™Ù]
	ÔÙ\™\•™\œÚ[Û‰ÊHOH	ÌKŒKŒÉÈ[™ˆÉÙš]™\‹]\IË	Ú[Ë˜ÛÛZ[™\™œÛ˜\Úİ\‹ŒI×H[ˆ[™›Ë™Ù]
	Ñš]™\”İ]\ÉË×JK	Ú[XYÙWÜİÜ™IÊBˆÛÛ[X[™
ÉËİ\Ü‹Øš[‹ÙØÚÙ\‰Ë	ÛØY	Ë	ËKZ[œ]	ËİŠÙ[‹™\™XİÜHÈ	Ú[XYÙK\‰ÊWK[Y[İ]NL
Bˆ[XYÙHHØÚÙ\Š	ÑÑU	Ë	ËÚ[XYÙ\ËÉÈ
ÈÙ[‹œ[–ÉÚ[XYÙRY	×H
È	ËÚœÛÛ‰ÊBˆ™YY
[XYÙK™Ù]
	ÒY	ÊHOHÙ[‹œ[–ÉÚ[XYÙRY	×H[™[XYÙK™Ù]
	ÓÜÉÊHOH	Û[^	È[™[XYÙK™Ù]
	Ğ\˜Ú]Xİ\™IÊHOH	Ø[Y	È[™ˆ[XYÙVÉĞÛÛ™šYÉ×K™Ù]
	ÓX™[ÉËßJK™Ù]
	ÛÜ™Ë›Ü[˜ÛÛZ[™\œËš[XYÙKœ™]š\Ú[Û‰ÊHOHÙ[‹œ[–ÉÜ[[YTÚI×K	Ú[XYÙWÚY[]IÊBˆYˆÛÙWİ\]JÙ[‹œ[ŠN‚ˆ™YY
[XYÙK™Ù]
	Ñ\ØÜš\Ü‰ËßJK™Ù]
	ÙYÙ\İ	ÊHOHÙ[‹œ[–ÉÚ[XYÙRY	×K	ØÛÙWÚ[XYÙWÙ\ØÜš\Ü‰ÊBˆÙ[™\˜][ÛˆHœÛÛ‹›ØYÊ
Ù[‹™Ù[™\˜][ÛˆÈ	ÑÑS‘TUSÓ‹šœÛÛ‰ÊKœ™XYØ]\Ê
JBˆ™YY
Ù[™\˜][Û‹™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOHÙ[‹œ[–ÉÙÙ[™\˜][Û’Y	×H[™Ù[™\˜][Û‹™Ù]
	Ü[[YTÚIÊHOHÙ[‹œ[–ÉÜšXÚ[™Ô[[YTÚI×H[™ˆÙ[™\˜][Û‹™Ù]
	Ü™\\™Y	ÊH\ÈYH[™Ù[™\˜][Û‹™Ù]
	ÜÛİ\˜ÙIËßJK™Ù]
	Üİ\Y\“]\İ™\šYšYY	ÊH\ÈYK	ÙÙ[™\˜][Û—ÚY[]IÊBˆYˆXØÙ\Yİ\]JÙ[‹œ[ŠN‚ˆ[ˆHÚ[˜WÙÙ[™\˜][Û—Ù[š\›Û›Y[
Ù[‹œ[‹™]š[İ\Ë™]š[İ\×ÙÙ[™\˜][Û‹Ù[™\˜][Û‹[ŠBˆ[–ÉĞĞUSÑ×ĞÒSWÓĞĞSÓPS’Q‘TÕÔÒLM‰×HHÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×BˆYˆÛÙWİ\]JÙ[‹œ[ŠN‚ˆÈ[İ\ˆ[š\›Û›Y[[šY\È™]Z[ˆZ\ˆ˜[Y\È[™Ü™\‹‚ˆ[–ÉĞU•ĞÑSWÔ‘SPTÑWÔÒI×HHÙ[‹œ[–ÉÜ[[YTÚI×BˆØ[™Y]WÙ[ˆHÚ][KœÜ]
	ÏIËJVÌH
È	ÏIÈ
È[–Ú][KœÜ]
	ÏIËJVÌWH›Üˆ][H[ˆÙ[‹œ™]Z[™YÉĞÛÛ™šYÉ×VÉÑ[‰×WBˆÛÛ[İ[H™^
›İÈ›Üˆ›İÈ[ˆ[İ[ÈYˆ›İÖÉÑ\İ[˜][Û‰×HOHÑS‘TUSÓ—ÓSÕS•
BˆÛØš[™HÛÛ[İ[ÉÔÛİ\˜ÙI×H
È	Î‰È
ÈÑS‘TUSÓ—ÓSÕS•
È	Îœ›ÉÂˆ™]Z[™YØš[™ÈHÙ[‹œ™]Z[™YÉÒÜİÛÛ™šYÉ×K™Ù]
	Ğš[™ÉÊBˆ™YY
\Ú[œİ[˜ÙJ™]Z[™YØš[™Ë\İ
H[™™]Z[™YØš[™Ë˜Ûİ[
ÛØš[™
HOHH[™[Š™]Z[™YØš[™ÊHOH[Š[İ[ÊKˆ	Ù]WÛÛ›WØš[™[™ÜÉÊBˆš[™ÈHÜİŠÙ[‹™Ù[™\˜][ÛŠH
È	Î‰È
ÈÑS‘TUSÓ—ÓSÕS•
È	Îœ›ÉÈYˆ][HOHÛØš[™[ÙH][H›Üˆ][H[ˆ™]Z[™YØš[™×Bˆ[ÙN‚ˆ[‹\]JU•ĞÑSWÔ‘SPTÑWÔÒO\Ù[‹œ[–ÉÜ[[YTÚI×KU•ĞÑSWĞ•RSĞĞSÕSUSÓ—Õ‘T”ÒSÓYÙ[™\˜][Û–ÉØØ[İ[][Û•™\œÚ[Û‰×KˆĞUSÑ×ĞÒSWÓĞĞSÑÑS‘TUSÓ—ÑTQÑS‘TUSÓ—ÓSÕS•ˆĞUSÑ×ĞÒSWÓĞĞSÓPS’Q‘TÕÔÒLM\Ù[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×KˆĞUSÑ×ĞÒSWÓĞĞSÔ•S•SQWÔÒO\Ù[‹œ[–ÉÜšXÚ[™Ô[[YTÚI×KˆĞUSÑ×ÒÓQWÔTÑWÕSRS‘ÏIÌIËĞUSÑ×ÒÓQWÔTÑWÕSRS‘×ÓPVÕTSQWÔÑPÓÓ‘ÏIÌN	ÊBˆØ[™Y]WÙ[ˆHÚÙ^H
È	ÏIÈ
È˜[YH›ÜˆÙ^K˜[YH[ˆÛÜY
[‹š][\Ê
JWBˆš[™ÈHÜ›İÖÉÔÛİ\˜ÙI×H
È	Î‰È
È›İÖÉÑ\İ[˜][Û‰×H
È	Îœ›ÉÈ›Üˆ›İÈ[ˆ[İ[×Bˆ™YY
›İ[J›İÖÉÑ\İ[˜][Û‰×HOHÑS‘TUSÓ—ÓSÕS•›Üˆ›İÈ[ˆ[İ[ÊK	ÙÙ[™\˜][Û—Û[İ[ØÛÛ\Ú[Û‰ÊBˆš[™Ë˜\[™
İŠÙ[‹™Ù[™\˜][ÛŠH
È	Î‰È
ÈÑS‘TUSÓ—ÓSÕS•
È	Îœ›ÉÊBˆYˆÛÜ™XWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆš[™ËØ[™Y]WÙ[XYÚÛÜ™XWÛØØ[Û[İ[
Ù[‹œ[‹[‹[İ[Ëš[™ËØ[™Y]WÙ[ŠBˆYˆ]\›ÜWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆ˜\[—ØÛÛXš[™YÚY[]JÙ[‹œ[ŠN‚ˆš[™ËØ[™Y]WÙ[XYÙ]\›ÜWÛØØ[Û[İ[
Ù[‹œ[‹[‹[İ[Ëš[™ËØ[™Y]WÙ[ŠBˆYˆXYWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆš[™ËØ[™Y]WÙ[XYİXYWÛØØ[Û[İ[
Ù[‹œ[‹[‹[İ[Ëš[™ËØ[™Y]WÙ[ŠBˆYˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆš[™ËØ[™Y]WÙ[XYÙÙ[Ü™ÚXWÛØØ[Û[İ[
Ù[‹œ[‹[‹[İ[Ëš[™ËØ[™Y]WÙ[ŠBˆYˆÜ™Y[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆš[™ËØ[™Y]WÙ[XYÙÜ™Y[—ÛØØ[Û[İ[
Ù[‹œ[‹[‹[İ[Ëš[™ËØ[™Y]WÙ[ŠBˆÙ[‹œÜXÈHÉÒ[XYÙIÎˆÙ[‹œ[–ÉÚ[XYÙRY	×K	ÕÛÜšÚ[™Ñ\‰Îˆ	ËØ\	Ëˆ	Ñ[\Ú[	ÎˆÛÜK™Y\ÛÜJÙ[‹œ™]Z[™YÉĞÛÛ™šYÉ×VÉÑ[\Ú[	×JKˆ	ĞÛY	ÎˆÛÜK™Y\ÛÜJÙ[‹œ™]Z[™YÉĞÛÛ™šYÉ×VÉĞÛY	×JKˆ	Ñ[‰ÎˆØ[™Y]WÙ[‹ˆ	ÓX™[ÉÎˆÉØ]ØÙ[˜K˜\XØ][Û‰Îˆ	İÙX‰Ë	Ø]ØÙ[˜Kœ›ÛIÎˆ	Ú[™\[™[XÚ[˜IËˆ	ÛÜ™Ë›Ü[˜ÛÛZ[™\œËš[XYÙKœ™]š\Ú[Û‰ÎˆÙ[‹œ[–ÉÜ[[YTÚI×K	Ø]ØÙ[˜K˜Ú[˜K››Û˜ÙIÎˆÙ[‹œ[–ÉÛ›Û˜ÙI×_Kˆ	Ñ^ÜÙYÜÉÎˆÉÌÌİÜ	Îˆß_Kˆ	ÒÜİÛÛ™šYÉÎˆÉÔš]š[YÙY	Îˆ˜[ÙK	Ó™]ÛÜšÓ[ÙIÎˆ	ØœšYÙIË	Ğš[™ÉÎˆš[™Ëˆ	ÔÜš[™[™ÜÉÎˆÉÌÌİÜ	ÎˆŞÉÒÜİ\	Îˆ	ÌLËŒŒŒIË	ÒÜİÜ	ÎˆİŠÙ[‹œÜ
_W_Kˆ	Ô™\İ\ÛXŞIÎˆÉÓ˜[YIÎˆ	Û›ÉË	ÓX^[][T™]PÛİ[	Îˆ__BˆÙ[‹™İX\™

Bˆ˜[YHH	Ø]ØÙ[˜KXÚ[˜K[™^IÈ
ÈÙ[‹œ[–ÉÜ[[YTÚI×VÎŒL—H
È	ËIÈ
ÈÙ[‹œ[–ÉÛ›Û˜ÙI×VÎBˆÜ™X]YHØÚÙ\Š	ÔÔÕ	Ë	ËØÛÛZ[™\œËØÜ™X]OÛ˜[YOIÈ
È˜[YKÙ[‹œÜXÊBˆÙ[‹˜Ø[™Y]HHÜ™X]Y™Ù]
	ÒY	ÊBˆ™YY
™K™[X]Ú
‰ÖØKYŒNW^ÍIËÙ[‹˜Ø[™Y]HÜˆ	ÉÊK	ØØ[™Y]WÚY[]IÊBˆØÚÙ\Š	ÔÔÕ	Ë	ËØÛÛZ[™\œËÉÈ
ÈÙ[‹˜Ø[™Y]H
È	ËÜİ\	ÊBˆÙ[‹ØZ]Üİ\\

BˆÙ[‹™\šYWØØ[™Y]J
Bˆ™]\›ˆÉÜİ\Y	ÎˆYK	Ü™[X\ÙIÎˆÙ[‹œ[–ÉÜ[[YTÚI×K	ÙÙ[™\˜][Û’Y	ÎˆÙ[‹œ[–ÉÙÙ[™\˜][Û’Y	×Kˆ	Üİ\\	ÎˆÙ[‹œİ\\Ü™\Ü	Ü™]Z[™Y[İ[Ü™\•˜\šX][ÛœÉÎˆÙ[‹œ™]Z[™YÛ[İ[ÛÜ™\—İ˜\šX][ÛœËˆ
ŠŠÉØÛÙQÙ[™\˜][ÛÛÜIÎˆÙ[‹˜ÛÙWÙÙ[™\˜][Û—ØÛÜ_HYˆÛÙWİ\]JÙ[‹œ[ŠH[ÙHßJ_B‚ˆYˆØZ]Üİ\\
Ù[ŠN‚ˆİ\YH[YK›[Û›İÛšXÊ
BˆXY[™HHİ\Y
ÈLˆ][\ÈHˆØ]YÛÜHH	Û›İØÚXÚÙY	ÂˆØ[™Y]HH›Û™BˆYˆš[š\Ú
™X\ÛÛŠN‚ˆÙ[‹œİ\\Ü™\ÜHÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	ØÚ[˜KZÜİ\İ\\]ŒIË	Ü™XYIÎˆ™X\ÛÛˆOH	Ü™XYIËˆ	Ù[\ÙYÙXÛÛ™ÉÎˆ›İ[™
[YK›[Û›İÛšXÊ
HHİ\Y
K	Ø][\ÉÎˆ][\Ëˆ	ÚX[	ÎˆØ]YÛÜK	ØØ[™Y]IÎˆØ[™Y]K	Ü™X\ÛÛ‰Îˆ™X\ÛÛŸBˆÈ\œÚ\İ[™˜[œÛZ]ØY™HY]Y]H™Y›Ü™HÛX[\Ø[ˆ™[[İ™HBˆÈ›ØÙ\ÜËˆ›È[š\›Û›Y[ÙÈ^Ø\™Üˆİ\Y\ˆ]H\ÈÙ\‚ˆ™]×Ùš[JÙ[‹™\™XİÜHÈ	ÔÕT•TšœÛÛ‰ËœÛÛ—Ø]\ÊÙ[‹œİ\\Ü™\Ü
JBˆ™HÜË›Ü[ŠÙ[‹™\™XİÜKÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–JBˆNˆÜË™œŞ[˜Ê™
Bˆš[˜[NˆÜË˜ÛÜÙJ™
BˆÚ[HYN‚ˆN‚ˆ›İÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
ÈÙ[‹˜Ø[™Y]H
È	ËÚœÛÛ‰ÊBˆİ]HH›İË™Ù]
	Ôİ]IËßJBˆ™YY
›İË™Ù]
	ÒY	ÊHOHÙ[‹˜Ø[™Y]H[™›İË™Ù]
	Ò[XYÙIÊHOHÙ[‹œ[–ÉÚ[XYÙRY	×H[™ˆ›İË™Ù]
	ĞÛÛ™šYÉËßJK™Ù]
	ÓX™[ÉËßJK™Ù]
	Ø]ØÙ[˜K˜Ú[˜K››Û˜ÙIÊHOHÙ[‹œ[–ÉÛ›Û˜ÙI×H[™ˆ\Jİ]K™Ù]
	Ô[›š[™ÉÊJH\È›ÛÛ[™\Jİ]K™Ù]
	ÓÓÓRÚ[Y	ÊJH\È›ÛÛ[™ˆ\Jİ]K™Ù]
	Ñ^]ÛÙIÊJH\È[[™\J›İË™Ù]
	Ô™\İ\Ûİ[	ÊJH\È[[™ˆİ]K™Ù]
	Ôİ]\ÉÊH[ˆÉØÜ™X]Y	Ë	Ü™\İ\[™ÉË	Ü[›š[™ÉË	Ü™[[İš[™ÉË	Ü]\ÙY	Ë	Ù^]Y	Ë	ÙXY	ßKˆ	ØØ[™Y]WØÚ[™ÙY	ÊBˆØ[™Y]HHÉÜ[›š[™ÉÎˆİ]VÉÔ[›š[™É×K	Üİ]\ÉÎˆİ]VÉÔİ]\É×K	Ù^]ÛÙIÎˆİ]VÉÑ^]ÛÙI×Kˆ	ÛÛÛRÚ[Y	Îˆİ]VÉÓÓÓRÚ[Y	×K	Ü™\İ\Ûİ[	Îˆ›İÖÉÔ™\İ\Ûİ[	×_Bˆ^Ù\^Ù\[Û‚ˆš[š\Ú
	Ú[œÜXİİ[˜]˜Z[X›IÊBˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİØØ[™Y]WÚ[œÜXİ[Û‰ÊHœ›ÛH›Û™BˆYˆØ[™Y]VÉÛÛÛRÚ[Y	×N‚ˆš[š\Ú
	ÛÛÛIÊBˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİØØ[™Y]WÛÛÛIÊBˆYˆ›İØ[™Y]VÉÜ[›š[™É×N‚ˆš[š\Ú
	Ù^]Y	ÊBˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİØØ[™Y]WÙ^]Y	ÊBˆYˆØ[™Y]VÉÜ™\İ\Ûİ[	×HOH‚ˆš[š\Ú
	Ü™\İ\Y	ÊBˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİØØ[™Y]WÜ™\İ\Y	ÊBˆ][\È
ÏHBˆ™XYHH˜[ÙBˆN‚ˆX[
Ù[‹œÜÙ[‹œ[–ÉÜ[[YTÚI×JBˆ™XYHHYBˆ^Ù\ÛÛ›™Xİ[Û”™Y\ÙY\œ›Ü‚ˆØ]YÛÜHH	ØÛÛ›™Xİ[Û—Ü™Y\ÙY	Âˆ^Ù\
[Y[İ]\œ›Ü‹ÛØÚÙ][Y[İ]
N‚ˆØ]YÛÜHH	İ[Y[İ]	Âˆ^Ù\œÛÛ‹’”ÓÓ‘XÛÙQ\œ›Ü‚ˆØ]YÛÜHH	Ú[˜[YÚœÛÛ‰Âˆ^Ù\™[X\ÙQ\œ›Üˆ\È\œ›Ü‚ˆØ]YÛÜHHÉØÚ[˜WÚÜİÚX[ÚY[]IÎˆ	ÚY[]WÛZ\ÛX]Ú	Ë	ØÚ[˜WÚÜİÚÜ™\ÜÛœÙIÎˆ	ÚÜ™\ÜÛœÙIßK™Ù]
İŠ\œ›ÜŠK	İ[˜]˜Z[X›IÊBˆ^Ù\ÔÑ\œ›Ü‚ˆØ]YÛÜHH	ØÛÛ›™Xİ[Û—Ù\œ›Ü‰Âˆ^Ù\^Ù\[Û‚ˆØ]YÛÜHH	İ[˜]˜Z[X›IÂˆYˆ™XYN‚ˆØ]YÛÜHH	ÛÚÉÂˆš[š\Ú
	Ü™XYIÊBˆ™]\›‚ˆYˆ[YK›[Û›İÛšXÊ
HHXY[™N‚ˆš[š\Ú
	İ[Y[İ]	ÊBˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİØØ[™Y]WÜİ\\	ÊHœ›ÛH›Û™Bˆ[YKœÛY\
X^
Z[ŠKXY[™HH[YK›[Û›İÛšXÊ
JJJB‚ˆYˆ™\šYWØØ[™Y]JÙ[ŠN‚ˆÙ[‹™İX\™

BˆYˆ]\›ÜWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆ˜\[—ØÛÛXš[™YÚY[]JÙ[‹œ[ŠN‚ˆ\ÜÙ\Ù]\›ÜWÜ™\Ù\™Yİ\™Ù]ÊÙ[‹œ[ŠBˆYˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ\ÜÙ\ÙÙ[Ü™ÚXWÜ™\Ù\™Yİ\™Ù]ÊÙ[‹œ[ŠBˆYˆÜ™Y[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ\ÜÙ\ÙÜ™Y[—Ü™\Ù\™Yİ\™Ù]ÊÙ[‹œ[ŠBˆYˆÛÜ™XWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ™YY
™XYÚÛÜ™XWÛØØ[İ\™Ù]

HOHÙ[‹œ[–ÉÚÛÜ™XU\™Ù]	×K	ÚÛÜ™XWİ\™Ù]ØÚ[™ÙY	ÊBˆYˆXYWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ™YY
™XYİXYWÛØØ[İ\™Ù]

HOHÙ[‹œ[–ÉİXYU\™Ù]	×K	İXYWİ\™Ù]ØÚ[™ÙY	ÊBˆ™YY
™XYÚÛÜ™XWÛØØ[İ\™Ù]

HOHÙ[‹œ[–ÉÜ™\Ù\™YÛÜ™XU\™Ù]	×K	İXYWÚÛÜ™XWİ\™Ù]ØÚ[™ÙY	ÊBˆ›İÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
ÈÙ[‹˜Ø[™Y]H
È	ËÚœÛÛ‰ÊBˆ™YY
›İÖÉÒY	×HOHÙ[‹˜Ø[™Y]H[™›İÖÉÒ[XYÙI×HOHÙ[‹œ[–ÉÚ[XYÙRY	×H[™›İÖÉÔİ]I×VÉÔ[›š[™É×H[™ˆ›İÖÉÔ™\İ\Ûİ[	×HOH[™›İÖÉĞÛÛ™šYÉ×VÉÑ[‰×HOHÙ[‹œÜXÖÉÑ[‰×H[™›İÖÉĞÛÛ™šYÉ×VÉĞÛY	×HOHÙ[‹œÜXÖÉĞÛY	×H[™ˆ›İÖÉĞÛÛ™šYÉ×VÉÑ[\Ú[	×HOHÙ[‹œÜXÖÉÑ[\Ú[	×H[™›İÖÉÒÜİÛÛ™šYÉ×VÉĞš[™É×HOHÙ[‹œÜXÖÉÒÜİÛÛ™šYÉ×VÉĞš[™É×H[™ˆ›İÖÉÒÜİÛÛ™šYÉ×VÉÔÜš[™[™ÜÉ×HOHÙ[‹œÜXÖÉÒÜİÛÛ™šYÉ×VÉÔÜš[™[™ÜÉ×H[™›İ›İÖÉÒÜİÛÛ™šYÉ×VÉÔš]š[YÙY	×H[™ˆ›İÖÉÒÜİÛÛ™šYÉ×VÉÔ™\İ\ÛXŞI×VÉÓ˜[YI×HOHÙ[‹œ™\İ\	ØØ[™Y]WØÚ[™ÙY	ÊBˆX[
Ù[‹œÜÙ[‹œ[–ÉÜ[[YTÚI×JBˆ™]\›ˆ›İÂ‚ˆYˆ[˜İ[Û˜[
Ù[ŠN‚ˆYˆÚXÚÙYÚ
Ü\˜][Û‹ÛÙJN‚ˆN‚ˆ™]\›ˆÜ\˜][ÛŠ
Bˆ^Ù\™[X\ÙQ\œ›Üˆ\È\œ›Ü‚ˆÈÛ›HH^XİÙ[Ü™ÚXH›Ùš[HYÈHš^YØØ[İYÙKˆBˆÈ™\ÜÛœÙHİ]\ËÜÚ^™HØ]H[™]™\Hİ\ˆ˜Z[\™Hİ^H[Xİ‚ˆYˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[™İŠ\œ›ÜŠHOH	ØÚ[˜WÚÜİÚÜ™\ÜÛœÙIÎ‚ˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠÛÙJHœ›ÛH›Û™Bˆ˜Z\ÙB‚ˆÚXÚÙYÚ
Ù[‹™\šYWØØ[™Y]K	ØÚ[˜WÚÜİÙÙ[Ü™ÚXWÙ[˜İ[Û˜[ØØ[™Y]WÚÜ™\ÜÛœÙIÊBˆÜ˜XÛHHœÛÛ‹›ØYÊ
Ù[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊKœ™XYØ]\Ê
JBˆ™YY
Ü˜XÛK™Ù]
	İ™\œÚ[Û‰ÊHOHH[™Ü˜XÛK™Ù]
	Ü[[YTÚIÊHOHÙ[‹œ[–ÉÜ[[YTÚI×H[™ˆÜ˜XÛK™Ù]
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÊHOHÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×K	ÛÜ˜XÛWÚY[]IÊBˆÚXÚÙYH×Bˆ›ÜˆØ\ÙH[ˆÜ˜XÛVÉØØ\Ù\É×N‚ˆ™YY
Ø\ÙVÉÜ]	×Kœİ\İÚ]
	ËØ\KØØ][ÙËÜÙX\˜ÚÉÊH[™	ÛX\šÙ]XÚ[˜IÈ[ˆØ\ÙVÉÜ]	×K	ÛÜ˜XÛWÜ›İ]IÊBˆİ\YH[YK›[Û›İÛšXÊ
Bˆ˜[YHHÚXÚÙYÚ
[X™Nˆ™\ÜÛœÙWÚœÛÛŠÙ[‹œÜØ\ÙVÉÜ]	×JKˆ	ØÚ[˜WÚÜİÙÙ[Ü™ÚXWÙ[˜İ[Û˜[ØÚ[˜WÛÜ˜XÛWÚÜ™\ÜÛœÙIÊBˆ™YY
˜[YK™Ù]
	ÛÚÉÊH\È›İ˜[ÙH[™›İ[J˜[YK™Ù]
Ù^JH›ÜˆÙ^H[ˆ
	Ü\X[	Ë	Üİ[IË	Ú[\œ\Y	Ë	ØÛİ[[˜ÛÛ\]IÊJKˆ	Ú[˜ÛÛ\]WÜÙX\˜Ú	ÊBˆ™YY
˜[YK™Ù]
	İİ[	ÊHOHØ\ÙVÉİİ[	×H[™Ü›İÖÉÚY	×H›Üˆ›İÈ[ˆ˜[YK™Ù]
	Ú][\ÉË×JWHOHØ\ÙVÉÚYÉ×K	ÜÙX\˜ÚÛÜ˜XÛIÊBˆ™YY
Ü›İË™Ù]
	İİ[X‰ÊH›Üˆ›İÈ[ˆ˜[YVÉÚ][\É×WHOHØ\ÙVÉİİ[X‰×K	ÜšXÙWÛÜ˜XÛIÊBˆÚXÚÙY˜\[™
ÉÛ˜[YIÎˆØ\ÙVÉÛ˜[YI×K	İİ[	ÎˆØ\ÙVÉİİ[	×K	Ú][\ÉÎˆ[ŠØ\ÙVÉÚYÉ×JKˆ	ÜÙXÛÛ™ÉÎˆ›İ[™
[YK›[Û›İÛšXÊ
HHİ\Y
_JBˆ™YY
[ŠÚXÚÙY
HH	ÛÜ˜XÛWØÛİ™\˜YÙIÊBˆÛÜ™XWØÚXÚÏS›Û™BˆYˆÛÜ™XWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ\™Ù]\Ù[‹œ[–ÉÚÛÜ™XU\™Ù]	×Bˆ˜[YO\™\ÜÛœÙWÚœÛÛŠÙ[‹œÜ	ËØ\KØØ][ÙËÜÙX\˜ÚÉÊİ\›[˜ÛÙJÉÛX\šÙ]	Î‰ÚÛÜ™XIË	ØÚ]IÎ‰ô't/´,´/´.´`ô-ô/t-ta´.‰Ë	ÜYÙIÎ‰ÌIË	ÜYÙTÚ^™IÎ‰Ì	ßJKÛÜ™XWİ\™Ù]]\™Ù]
Bˆ™YY
˜[YK™Ù]
	ÛÚÉÊH\ÈYH[™˜[YK™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™˜[YK™Ù]
	Ü™\\™YÛÜ™XIËßJK™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™˜[YK™Ù]
	Ü™\\™YÛÜ™XIËßJK™Ù]
	ÛX[šY™\İÚLM‰ÊHOH\™Ù]ÉÛX[šY™\İÚLM‰×Bˆ[™\J˜[YK™Ù]
	İİ[	ÊJH\È[[™˜[YVÉİİ[	×Hˆ[™\Ú[œİ[˜ÙJ˜[YK™Ù]
	Ú][\ÉÊK\İ
Bˆ[™[Š˜[YVÉÚ][\É×JHH[™›İ[J˜[YK™Ù]
Ù^JH›ÜˆÙ^H[ˆ
	Ü\X[	Ë	Üİ[IË	Ú[\œ\Y	Ë	ØÛİ[[˜ÛÛ\]IÊJK	ÚÛÜ™XWØØ[™Y]WÜÙX\˜Ú	ÊBˆ›Üˆ›İÈ[ˆ˜[YVÉÚ][\É×N‚ˆ™YY
›İË™Ù]
	ÛX\šÙ]	ÊHOH	ÚÛÜ™XIÈ[™›İË™Ù]
	ÜZY[˜Ø\‰ÊH\ÈYH[™\J›İË™Ù]
	ŞYX\‰ÊJH\È[ˆ[™›İÖÉŞYX\‰×HHŒMH[™›İË™Ù]
	Ü™\\™YÛÜ™XTÙ[Xİ[Û‰ËßJK™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™›İË™Ù]
	Ü™\\™YÛÜ™XTÙ[Xİ[Û‰ËßJK™Ù]
	ØÚ]IÊHOH	ô't/´,´/´.´`ô-ô/t-ta´.‰Ë	ÚÛÜ™XWØØ[™Y]WØYZ\ÜÚ[Û‰ÊBˆ›İÏ]˜[YVÉÚ][\É×VÌBˆİ\™XYÚÛÜ™XWØØ[™Y]WÚY[]J\™Ù]›İË™Ù]
	ÚY	ÊJBˆ™YY
	ÜÛİ\˜ÙSÙ™™\’Y	È›İ[ˆ›İÈÜˆ›İÖÉÜÛİ\˜ÙSÙ™™\’Y	×HOHİ	ÚÛÜ™XWØØ[™Y]WÚY[]IÊBˆ›ÜˆÚ[™[ˆ
	Ú\İÜIË	Ú[œÜXİ[Û‰ÊN‚ˆ™\Ü\™\ÜÛœÙWÚœÛÛŠÙ[‹œÜ	ËØ\KØØ][ÙËÚÛÜ™XK\™\ÜÉÊİ\›[˜ÛÙJÉÚY	Îœ›İÖÉÚY	×K	Ûİ	Î›İ	ÚÚ[™	ÎšÚ[™ˆ	Ü™\\™Yİ]	Î\™Ù]ÉÙÙ[™\˜][Û’Y	×_JKÛÜ™XWİ\™Ù]]\™Ù]
Bˆ™YY
™\Ü™Ù]
	İ™\œÚ[Û‰ÊHOHÈ[™™\Ü™Ù]
	Ü›İšY\‰ÊHOH	Ø]]×Ø\WÙ[˜Ø\‰È[™™\Ü™Ù]
	ÛÙ™™\’Y	ÊHOH›İÖÉÚY	×Bˆ[™™\Ü™Ù]
	Ûİ	ÊHOHİ[™™\Ü™Ù]
	ÚÚ[™	ÊHOHÚ[™	ÚÛÜ™XWØØ[™Y]WÜ™\Ü	ÊBˆ™YY
™XYÚÛÜ™XWÛØØ[İ\™Ù]

HOH\™Ù]	ÚÛÜ™XWİ\™Ù]ØÚ[™ÙY	ÊBˆÛÜ™XWØÚXÚÏ^ÉÙÙ[™\˜][Û’Y	Î\™Ù]ÉÙÙ[™\˜][Û’Y	×K	ÛX[šY™\İÚLM‰Î\™Ù]ÉÛX[šY™\İÚLM‰×Kˆ	ØØ][ÙÔ\ÜÙY	Î•YK	Ú\İÜT\ÜÙY	Î•YK	Ú[œÜXİ[Û”\ÜÙY	Î•Y_Bˆ]\›ÜWØÚXÚÏS›Û™BˆYˆ]\›ÜWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ\™Ù]\Ù[‹œ[–ÉÙ]\›ÜU\™Ù]	×NÛX[šY™\İ\™XYÙ]\›ÜWÙÙ[™\˜][Û—ÛX[šY™\İ
\™Ù]
Bˆ˜[YO\™\ÜÛœÙWÚœÛÛŠÙ[‹œÜ	ËØ\KØØ][ÙËÜÙX\˜ÚÉÊİ\›[˜ÛÙJÉÛX\šÙ]	Î‰Ù]\›ÜIË	ØÚ]IÎ‰ô't/´,´/´.´`ô-ô/t-ta´.‰Ëˆ	ÜYÙIÎ‰ÌIË	ÜYÙTÚ^™IÎ‰Ì	Ë	Ü™\\™Yİ]	Î\™Ù]ÉÙÙ[™\˜][Û’Y	×_JK]\›ÜWİ\™Ù]]\™Ù]
Bˆ™YY
˜[YK™Ù]
	ÛÚÉÊH\ÈYH[™˜[YK™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™˜[YK™Ù]
	Ü™\\™Y]\›ÜIËßJK™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™˜[YK™Ù]
	Ü™\\™Y]\›ÜIËßJK™Ù]
	ÛX[šY™\İÚLM‰ÊHOH\™Ù]ÉÛX[šY™\İÚLM‰×Bˆ[™\J˜[YK™Ù]
	İİ[	ÊJH\È[[™˜[YVÉİİ[	×HOHX[šY™\İÉÜ›İÜÉ×H[™\Ú[œİ[˜ÙJ˜[YK™Ù]
	Ú][\ÉÊK\İ
Bˆ[™[Š˜[YVÉÚ][\É×JHOHZ[ŠX[šY™\İÉÜ›İÜÉ×JH[™›İ[J˜[YK™Ù]
Ù^JH›ÜˆÙ^H[ˆ
	Ü\X[	Ë	Üİ[IË	Ú[\œ\Y	Ë	ØÛİ[[˜ÛÛ\]IÊJK	Ù]\›ÜWØØ[™Y]WÜÙX\˜Ú	ÊBˆYÏ\Ù]

Bˆ›Üˆ›İÈ[ˆ˜[YVÉÚ][\É×N‚ˆ™YY
\Ú[œİ[˜ÙJ›İËXİ
H[™›İË™Ù]
	ÛX\šÙ]	ÊHOH	Ù]\›ÜIÈ[™›İË™Ù]
	ÜZY[Øš[YIÊH\ÈYBˆ[™\Ú[œİ[˜ÙJ›İË™Ù]
	ÚY	ÊKİŠH[™™K™[X]Ú
‰ÖØKYŒNW^ÌIË›İÖÉÚY	×JH[™›İÖÉÚY	×H›İ[ˆYÂˆ[™›İË™Ù]
	Ü™\\™Y]\›ÜTÙ[Xİ[Û‰ËßJK™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™›İË™Ù]
	Ü™\\™Y]\›ÜTÙ[Xİ[Û‰ËßJK™Ù]
	ØÚ]IÊHOH	ô't/´,´/´.´`ô-ô/t-ta´.‰Ë	Ù]\›ÜWØØ[™Y]WØYZ\ÜÚ[Û‰ÊBˆYË˜Y
›İÖÉÚY	×JBˆ\ÜÙ\Ù]\›ÜWÜ™\Ù\™Yİ\™Ù]ÊÙ[‹œ[ŠBˆ]\›ÜWØÚXÚÏ^ÉÙÙ[™\˜][Û’Y	Î\™Ù]ÉÙÙ[™\˜][Û’Y	×K	ÛX[šY™\İÚLM‰Î\™Ù]ÉÛX[šY™\İÚLM‰×Kˆ	Ü›İÜÉÎ›X[šY™\İÉÜ›İÜÉ×K	ÜÛİ\˜ÙT›İÜÉÎ›X[šY™\İÉÜÛİ\˜ÙT›İÜÉ×Kˆ	ØØ][ÙÔ\ÜÙY	Î•YK	ÚY[]T\ÜÙY	Î•YK	Ü™]Z[™YÛÜ™XTÚ[\”\ÜÙY	Î•YK	Ü™]Z[™YXYTÚ[\”\ÜÙY	Î•YKˆ	Ü™]Z[™YÜ™Y[”Ú[\”\ÜÙY	Î•YK	Ü™]Z[™YÙ[Ü™ÚXTÚ[\”\ÜÙY	Î•YK
Š˜ÚXÚÙYÙ]\›ÜWÜ™\Ù\™Yİ\™Ù]ÊÙ[‹œ[Š_BˆXYWØÚXÚÏS›Û™BˆYˆXYWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ\™Ù]\Ù[‹œ[–ÉİXYU\™Ù]	×Bˆ˜[YO\™\ÜÛœÙWÚœÛÛŠÙ[‹œÜ	ËØ\KØØ][ÙËÜÙX\˜ÚÉÊİ\›[˜ÛÙJÉÛX\šÙ]	Î‰İXYIË	ØÚ]IÎ‰ô't/´,´/´.´`ô-ô/t-ta´.‰Ëˆ	ÜYÙIÎ‰ÌIË	ÜYÙTÚ^™IÎ‰Ì	Ë	Ü™\\™Yİ]	Î\™Ù]ÉÙÙ[™\˜][Û’Y	×_JKXYWİ\™Ù]]\™Ù]
Bˆ™YY
˜[YK™Ù]
	ÛÚÉÊH\ÈYH[™˜[YK™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™˜[YK™Ù]
	Ü™\\™YXYIËßJK™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™˜[YK™Ù]
	Ü™\\™YXYIËßJK™Ù]
	ÛX[šY™\İÚLM‰ÊHOH\™Ù]ÉÛX[šY™\İÚLM‰×Bˆ[™\J˜[YK™Ù]
	İİ[	ÊJH\È[[™˜[YVÉİİ[	×Hˆ[™\Ú[œİ[˜ÙJ˜[YK™Ù]
	Ú][\ÉÊK\İ
Bˆ[™[Š˜[YVÉÚ][\É×JHH[™›İ[J˜[YK™Ù]
Ù^JH›ÜˆÙ^H[ˆ
	Ü\X[	Ë	Üİ[IË	Ú[\œ\Y	Ë	ØÛİ[[˜ÛÛ\]IÊJK	İXYWØØ[™Y]WÜÙX\˜Ú	ÊBˆYÏ\Ù]

Bˆ›Üˆ›İÈ[ˆ˜[YVÉÚ][\É×N‚ˆ™YY
\Ú[œİ[˜ÙJ›İËXİ
H[™›İË™Ù]
	ÛX\šÙ]	ÊHOH	İXYIÈ[™›İË™Ù]
	ÜZYXšXØ\œÉÊH\ÈYBˆ[™\Ú[œİ[˜ÙJ›İË™Ù]
	ÚY	ÊKİŠH[™™K™[X]Ú
‰ÖØKYŒNW^ÌIË›İÖÉÚY	×JH[™›İÖÉÚY	×H›İ[ˆYÂˆ[™›İË™Ù]
	Ü™\\™YXYTÙ[Xİ[Û‰ËßJK™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™›İË™Ù]
	Ü™\\™YXYTÙ[Xİ[Û‰ËßJK™Ù]
	ØÚ]IÊHOH	ô't/´,´/´.´`ô-ô/t-ta´.‰Ë	İXYWØØ[™Y]WØYZ\ÜÚ[Û‰ÊBˆYË˜Y
›İÖÉÚY	×JBˆ™YY
™XYİXYWÛØØ[İ\™Ù]

HOH\™Ù]	İXYWİ\™Ù]ØÚ[™ÙY	ÊBˆ™YY
™XYÚÛÜ™XWÛØØ[İ\™Ù]

HOHÙ[‹œ[–ÉÜ™\Ù\™YÛÜ™XU\™Ù]	×K	İXYWÚÛÜ™XWİ\™Ù]ØÚ[™ÙY	ÊBˆXYWØÚXÚÏ^ÉÙÙ[™\˜][Û’Y	Î\™Ù]ÉÙÙ[™\˜][Û’Y	×K	ÛX[šY™\İÚLM‰Î\™Ù]ÉÛX[šY™\İÚLM‰×Kˆ	ØØ][ÙÔ\ÜÙY	Î•YK	ÚY[]T\ÜÙY	Î•YK	Ü™]Z[™YÛÜ™XTÚ[\”\ÜÙY	Î•YKˆ	Ü™\Ù\™YÛÜ™XU\™Ù]	ÎœÙ[‹œ[–ÉÜ™\Ù\™YÛÜ™XU\™Ù]	×_BˆÙ[Ü™ÚXWØÚXÚÏS›Û™BˆYˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ\™Ù]\Ù[‹œ[–ÉÙÙ[Ü™ÚXU\™Ù]	×NÛX[šY™\İ\™XYÙÙ[Ü™ÚXWÙÙ[™\˜][Û—ÛX[šY™\İ
\™Ù]
Bˆ˜[YOXÚXÚÙYÚ
[X™Nˆ™\ÜÛœÙWÚœÛÛŠÙ[‹œÜ	ËØ\KØØ][ÙËÙÙ[Ü™ÚXOÉÊİ\›[˜ÛÙJÉÛX\šÙ]	Î‰ÙÙ[Ü™ÚXIË	ØÚ]IÎ‰ô&´`4,4`t/t/´cô`4`t.‰Ë	ÜYÙIÎ‰ÌIË	ÜYÙTÚ^™IÎ‰ÌIËˆ	Ü™\\™Yİ]	Î\™Ù]ÉÙÙ[™\˜][Û’Y	×_JKÙ[Ü™ÚXWİ\™Ù]]\™Ù]
Kˆ	ØÚ[˜WÚÜİÙÙ[Ü™ÚXWÙ[˜İ[Û˜[ØØ][Ù×ÚÜ™\ÜÛœÙIÊBˆ™YY
˜[YK™Ù]
	ÛÚÉÊH\ÈYH[™˜[YK™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™˜[YK™Ù]
	Ü™\\™YÙ[Ü™ÚXIËßJK™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™˜[YK™Ù]
	Ü™\\™YÙ[Ü™ÚXIËßJK™Ù]
	ÛX[šY™\İÚLM‰ÊHOH\™Ù]ÉÛX[šY™\İÚLM‰×Bˆ[™\J˜[YK™Ù]
	İİ[	ÊJH\È[[™˜[YVÉİİ[	×HOHX[šY™\İÉÜ›İÜÉ×Bˆ[™\Ú[œİ[˜ÙJ˜[YK™Ù]
	Ú][\ÉÊK\İ
H[™[Š˜[YVÉÚ][\É×JHOHZ[ŠKX[šY™\İÉÜ›İÜÉ×JBˆ[™›İ[J˜[YK™Ù]
Ù^JH›ÜˆÙ^H[ˆ
	Ü\X[	Ë	Üİ[IË	Ú[\œ\Y	Ë	ØÛİ[[˜ÛÛ\]IÊJK	ÙÙ[Ü™ÚXWØØ[™Y]WÜÙX\˜Ú	ÊBˆ›Üˆ›İÈ[ˆ˜[YVÉÚ][\É×N˜ÚXÚÙYÙÙ[Ü™ÚXWÜX›X×Ü›İÊ›İË\™Ù]
Bˆ\ÜÙ\ÙÙ[Ü™ÚXWÜ™\Ù\™Yİ\™Ù]ÊÙ[‹œ[ŠBˆÙ[Ü™ÚXWØÚXÚÏ^ÊŠ\™Ù]	Ü›İÜÉÎ›X[šY™\İÉÜ›İÜÉ×K	ÜÛİ\˜ÙT›İÜÉÎ›X[šY™\İÉÜÛİ\˜ÙT›İÜÉ×K	Ù[\PÛÛ\]IÎ›X[šY™\İÉÜ›İÜÉ×HOHˆ	ØØ][ÙÔ\ÜÙY	Î•YK	ÚY[]T\ÜÙY	Î•YK	Ü™]Z[™YÛÜ™XTÚ[\”\ÜÙY	Î•YK	Ü™]Z[™YXYTÚ[\”\ÜÙY	Î•YK	Ü™]Z[™YÜ™Y[”Ú[\”\ÜÙY	Î•YKˆ	Ü™\Ù\™YÛÜ™XU\™Ù]	ÎœÙ[‹œ[–ÉÜ™\Ù\™YÛÜ™XU\™Ù]	×K	Ü™\Ù\™YXYU\™Ù]	ÎœÙ[‹œ[–ÉÜ™\Ù\™YXYU\™Ù]	×K	Ü™\Ù\™YÜ™Y[•\™Ù]	ÎœÙ[‹œ[–ÉÜ™\Ù\™YÜ™Y[•\™Ù]	×_BˆÜ™Y[—ØÚXÚÏS›Û™BˆYˆÜ™Y[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ\™Ù]\Ù[‹œ[–ÉÙÜ™Y[•\™Ù]	×NÛX[šY™\İ\™XYÙÜ™Y[—ÙÙ[™\˜][Û—ÛX[šY™\İ
\™Ù]
Bˆ˜[YO\™\ÜÛœÙWÚœÛÛŠÙ[‹œÜ	ËØ\KØØ][ÙËÙÜ™Y[ÉÊİ\›[˜ÛÙJÉØÚ]IÎ‰ô&´`4,4`t/t/´cô`4`t.‰Ë	ÜYÙIÎ‰ÌIË	ÜYÙTÚ^™IÎ‰ÌIËˆ	Ü™\\™Yİ]	Î\™Ù]ÉÙÙ[™\˜][Û’Y	×_JKÜ™Y[—İ\™Ù]]\™Ù]
Bˆ™YY
˜[YK™Ù]
	ÛÚÉÊH\ÈYH[™˜[YK™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™˜[YK™Ù]
	Ü™\\™YÜ™Y[‰ËßJK™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™˜[YK™Ù]
	Ü™\\™YÜ™Y[‰ËßJK™Ù]
	ÛX[šY™\İÚLM‰ÊHOH\™Ù]ÉÛX[šY™\İÚLM‰×Bˆ[™\J˜[YK™Ù]
	İİ[	ÊJH\È[[™˜[YVÉİİ[	×HOHX[šY™\İÉÜ›İÜÉ×Bˆ[™\Ú[œİ[˜ÙJ˜[YK™Ù]
	Ú][\ÉÊK\İ
H[™[Š˜[YVÉÚ][\É×JHOHZ[ŠKX[šY™\İÉÜ›İÜÉ×JBˆ[™›İ[J˜[YK™Ù]
Ù^JH›ÜˆÙ^H[ˆ
	Ü\X[	Ë	Üİ[IË	Ú[\œ\Y	Ë	ØÛİ[[˜ÛÛ\]IÊJK	ÙÜ™Y[—ØØ[™Y]WÜÙX\˜Ú	ÊBˆ›Üˆ›İÈ[ˆ˜[YVÉÚ][\É×N‚ˆ™YY
\Ú[œİ[˜ÙJ›İËXİ
H[™›İË™Ù]
	ÛX\šÙ]	ÊHOH	Ú˜\[‰È[™›İË™Ù]
	ÜÛİ\˜ÙRY	ÊHOH	ØZÙX›Û›×ÙÜ™Y[—Ú˜\[—ÛÜ[‰Âˆ[™›İË™Ù]
	ÛÙ™™\•\IÊHOH	Ùš^Y	È[™\Ú[œİ[˜ÙJ›İË™Ù]
	ÚY	ÊKİŠH[™™K™[X]Ú
‰ÙÜ™Y[‹VÌNWJÉË›İÖÉÚY	×JBˆ[™\Ú[œİ[˜ÙJ›İË™Ù]
	ÜÛİ\˜ÙSÙ™™\’Y	ÊKİŠH[™›İÖÉÚY	×HOH	ÙÜ™Y[‹IÊÜ›İÖÉÜÛİ\˜ÙSÙ™™\’Y	×Bˆ[™
›İË™Ù]
	ŞYX\‰ÊH\È›Û™HÜˆ\J›İË™Ù]
	ŞYX\‰ÊJH\È[[™›İÖÉŞYX\‰×Hˆ
Bˆ[™›İË™Ù]
	Ü™\\™YÜ™Y[”Ù[Xİ[Û‰ËßJK™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOH\™Ù]ÉÙÙ[™\˜][Û’Y	×Bˆ[™›İË™Ù]
	Ü™\\™YÜ™Y[”Ù[Xİ[Û‰ËßJK™Ù]
	ØÚ]IÊHOH	ô&´`4,4`t/t/´cô`4`t.‰Ë	ÙÜ™Y[—ØØ[™Y]WØYZ\ÜÚ[Û‰ÊBˆ\ÜÙ\ÙÜ™Y[—Ü™\Ù\™Yİ\™Ù]ÊÙ[‹œ[ŠBˆÜ™Y[—ØÚXÚÏ^ÊŠ\™Ù]	Ü›İÜÉÎ›X[šY™\İÉÜ›İÜÉ×K	ÜÛİ\˜ÙT›İÜÉÎ›X[šY™\İÉÜÛİ\˜ÙT›İÜÉ×K	Ù[\PÛÛ\]IÎ›X[šY™\İÉÜ›İÜÉ×HOHˆ	ØØ][ÙÔ\ÜÙY	Î•YK	ÚY[]T\ÜÙY	Î•YK	Ü™]Z[™YÛÜ™XTÚ[\”\ÜÙY	Î•YK	Ü™]Z[™YXYTÚ[\”\ÜÙY	Î•YKˆ	Ü™\Ù\™YÛÜ™XU\™Ù]	ÎœÙ[‹œ[–ÉÜ™\Ù\™YÛÜ™XU\™Ù]	×K	Ü™\Ù\™YXYU\™Ù]	ÎœÙ[‹œ[–ÉÜ™\Ù\™YXYU\™Ù]	×_Bˆ˜\[—Ü™\Ù\™YS›Û™BˆYˆ˜\[—ØÛÛXš[™YÚY[]JÙ[‹œ[ŠN‚ˆÈH˜\[‹[Û›H™[X\ÙH™\Ù\™\ÈH[™XYHXØÙ\Y™ZYÚ›İ\œË‚ˆÈ™\šYH[[]]X›H\™Ù]È[™Ø[™Y]H[İ[ÈÚ]İ]™]È\Ú[™\ÜÂˆÈ™\]Y\İÈÜˆH™ZYÚ›İ\š[™ÈX\šÙ]™Yœ™\Ú‚ˆ\ÜÙ\Ù]\›ÜWÜ™\Ù\™Yİ\™Ù]ÊÙ[‹œ[ŠBˆ˜\[—Ü™\Ù\™Y^ÉÙ]\›ÜU\™Ù]	ÎœÙ[‹œ[–ÉÙ]\›ÜU\™Ù]	×K
Š˜ÚXÚÙYÙ]\›ÜWÜ™\Ù\™Yİ\™Ù]ÊÙ[‹œ[ŠKˆ	Ü™]Z[™Y]\›ÜTÚ[\”\ÜÙY	Î•YK	Ü™]Z[™YÛÜ™XTÚ[\”\ÜÙY	Î•YK	Ü™]Z[™YXYTÚ[\”\ÜÙY	Î•YKˆ	Ü™]Z[™YÜ™Y[”Ú[\”\ÜÙY	Î•YK	Ü™]Z[™YÙ[Ü™ÚXTÚ[\”\ÜÙY	Î•Y_BˆÙ[‹™[˜İ[Û˜[Ü\ÜÙYHYBˆ™]\›ˆÉÙ[˜İ[Û˜[\ÜÙY	ÎˆYK	ØØ\Ù\ÉÎˆÚXÚÙY
ŠŠÉÚ˜\[”™\Ù\™Y	Îš˜\[—Ü™\Ù\™YHYˆ˜\[—Ü™\Ù\™Y\È›İ›Û™H[ÙHßJK
ŠŠÉÚÛÜ™XIÎšÛÜ™XWØÚXÚßHYˆÛÜ™XWØÚXÚÈ\È›İ›Û™H[ÙHßJKˆ
ŠŠÉİXYIÎXYWØÚXÚßHYˆXYWØÚXÚÈ\È›İ›Û™H[ÙHßJK
ŠŠÉÙ]\›ÜIÎ™]\›ÜWØÚXÚßHYˆ]\›ÜWØÚXÚÈ\È›İ›Û™H[ÙHßJK
ŠŠÉÙÜ™Y[‰Î™Ü™Y[—ØÚXÚßHYˆÜ™Y[—ØÚXÚÈ\È›İ›Û™H[ÙHßJK
ŠŠÉÙÙ[Ü™ÚXIÎ™Ù[Ü™ÚXWØÚXÚßHYˆÙ[Ü™ÚXWØÚXÚÈ\È›İ›Û™H[ÙHßJ_B‚ˆYˆ˜\[—ØØ[™Y]JÙ[‹\˜[\ÊN‚ˆ™YY
˜\[—ØØ[™Y]WÜÛXŞJÙ[‹œ[ŠH[™Ù[‹™[˜İ[Û˜[Ü\ÜÙY[™›İÙ[‹œİÚ]ÚY[™›İÙ[‹˜XØÙ\Yˆ[™\Ú[œİ[˜ÙJ\˜[\ËXİ
H[™Ù]
\˜[\ÊHOHÉÜİ\	ßK	Ú˜\[—ØØ[™Y]WÜ\ÙIÊBˆİ\H\˜[\ÖÉÜİ\	×Bˆ™YY
İ\[ˆ
	Üİ\ØÛÛXš[™Y	Ë	Ü™XYØÛÛXš[™Y	Ë	Û\İØÛÛXš[™Y	Ë	Üİ\Ø˜\ÙIË	Ü™XYØ˜\ÙIË	Û\İØ˜\ÙIË	ÜÙX[	ÊK	Ú˜\[—ØØ[™Y]WÜİ\	ÊBˆYˆÙ[‹š˜\[—ØØ[™Y]WÜİ]H\È›Û™N‚ˆ™YY
İ\OH	Üİ\ØÛÛXš[™Y	Ë	Ú˜\[—ØØ[™Y]WÛÜ™\‰ÊBˆÙ[‹š˜\[—ØØ[™Y]WÜİ]HHÉÜİ\Y	Î[YK›[Û›İÛšXÊ
K	Üİ\Y]	Îš˜\[—ØØ[™Y]Wİ[YJ
Kˆ	Û™^	Î‰Üİ\ØÛÛXš[™Y	Ë	ØØ[™Y]TÚLM‰Î“›Û™K	Ø˜\ÙIÎßK	ØÛÛXš[™Y	Îß_Bˆİ]HHÙ[‹š˜\[—ØØ[™Y]WÜİ]Bˆ™YY
İ]VÉÛ™^	×HOHİ\[™Ù[‹š˜\[—ØØ[™Y]WÜ›ÛÙˆ\È›Û™K	Ú˜\[—ØØ[™Y]WÛÜ™\‰ÊBˆ™[XZ[š[™ÈHİ]VÉÜİ\Y	×H
ÈTS—ĞĞS‘QUWÕĞT“UTÔÑPÓÓ‘ÈH[YK›[Û›İÛšXÊ
Bˆ™YY
™[XZ[š[™Èˆ[™ÚYÛ˜[™Ù]][Y\ŠÚYÛ˜[’USQT—Ô‘PS
HOH
ŒŒ
K	Ú˜\[—ØØ[™Y]WÙXY[™IÊBˆ™]š[İ\×Ú[™\ˆHÚYÛ˜[™Ù]ÚYÛ˜[
ÚYÛ˜[”ÒQĞS“JBˆÚYÛ˜[œÚYÛ˜[
ÚYÛ˜[”ÒQĞS“K[X™H
—Îˆ
È›ÜˆÈ[ˆ

JK›İÊ™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİÚ˜\[—ØØ[™Y]WØØ[ÙXY[™IÊJJBˆÚYÛ˜[œÙ]][Y\ŠÚYÛ˜[’USQT—Ô‘PSZ[ŠTS—ĞĞS‘QUWĞĞSÔÑPÓÓ‘Ë™[XZ[š[™ÊJBˆN‚ˆ›İÈHÙ[‹™\šYWØØ[™Y]J
BˆØ[™Y]WÜÚHHØ[›ÛšXØ[ÜÚJ›İXİYÚY[]J›İÊJBˆYˆİ]VÉØØ[™Y]TÚLM‰×H\È›Û™N‚ˆİ]VÉØØ[™Y]TÚLM‰×HHØ[™Y]WÜÚBˆ™YY
Ø[™Y]WÜÚHOHİ]VÉØØ[™Y]TÚLM‰×K	Ú˜\[—ØØ[™Y]WØÚ[™ÙY	ÊBˆYˆ	Ü›ØÔÙX[	È›İ[ˆİ]N‚ˆİ]VÉÜ›ØÔÙX[	×HH˜\[—ØØ[™Y]WÛÜ[Û˜[
[X™Nšœ×Øš[™
Âˆ	ØÛÛZ[™\’Y	Îœ›İÖÉÒY	×K	Ú[XYÙRY	Îœ›İÖÉÒ[XYÙI×K	Ü[[YTÚIÎœÙ[‹œ[–ÉÜ[[YTÚI×Kˆ	Û›Û˜ÙIÎœÙ[‹œ[–ÉÛ›Û˜ÙI×K	Ú[š]Y	Îœ›İÖÉÔİ]I×VÉÔY	×K	ÜÜ	ÎœÙ[‹œÜKÙ[‹œÜXÖÉÒÜİÛÛ™šYÉ×VÉĞš[™É×JJBˆ˜\[—ØØ[™Y]WÜØ[\Jİ]K	Ø™Y›Ü™IË›Ü˜ÙOUYJBˆ[ÙN‚ˆ˜\[—ØØ[™Y]WÜØ[\Jİ]K	Ü[™[™ÉÊBˆš[™[™ÈHÉİ™\œÚ[Û‰ÎŒK	ÚÚ[™	Î‰Ú˜\[‹XØ[™Y]K\İ\]ŒIË	ÜÛXŞIÎ’TS—ĞĞS‘QUWÕĞT“UTÔÓPÖKˆ	Ü[[YTÚIÎœÙ[‹œ[–ÉÜ[[YTÚI×K	ØÛÛ›Û\”ÚIÎœÙ[‹œ[–ÉØÛÛ›Û\”ÚI×K	Ú[XYÙRY	ÎœÙ[‹œ[–ÉÚ[XYÙRY	×Kˆ	Û›Û˜ÙTÚLM‰ÎœÚJÙ[‹œ[–ÉÛ›Û˜ÙI×K™[˜ÛÙJ
JK	ØØ[™Y]TÚLM‰Î˜Ø[™Y]WÜÚ_Bˆ[™HH	Ø˜\ÙIÈYˆİ\™[™İÚ]
	×Ø˜\ÙIÊH[ÙH	ØÛÛXš[™Y	ÂˆYˆİ\œİ\İÚ]
	Üİ\ÉÊN‚ˆ˜]Ë˜[œÜÜH˜\[—ØØ[™Y]WÚ
Ù[‹œÜ˜\[—ØØ[™Y]WÜ›İ]J[™K	ÜÜÜ‰ÊK	ÜÜÜ‰ÊBˆ˜\[—ØØ[™Y]WÜÜÜŠ˜]ÊBˆİ]VÛ[™WHHÉÜ]Y\R\Ú	Îš˜\[—ØØ[™Y]WÜ]Y\WÚ\Ú
[™JK	ÜÜÜ‰Î˜[œÜÜBˆ™\İ[H˜[œÜÜÈİ]ÛÛYHH	Üİ\Y	ÎÈİ]VÉÛ™^	×HH	Ü™XYÉÈ
È[™Bˆ[Yˆİ\œİ\İÚ]
	Ü™XYÉÊN‚ˆ˜]Ë˜[œÜÜH˜\[—ØØ[™Y]WÚ
Ù[‹œÜ˜\[—ØØ[™Y]WÜ›İ]J[™K	ØÛİ[	ÊK	ØÛİ[	ÊBˆN‚ˆ˜[YHHœÛÛ‹›ØYÊ˜]ÊBˆ^Ù\
˜[YQ\œ›Ü‹[šXÛÙQ\œ›ÜŠN‚ˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİÚ˜\[—ØØ[™Y]WÚœÛÛ‰ÊHœ›ÛH›Û™BˆÛİ[H˜\[—ØØ[™Y]WØÛİ[
˜[YK˜[œÜÜ[™K˜\[—ØØ[™Y]Wİ[YJ
JBˆ™\İ[HÉÜ™\]Y\İY]Y\R\Ú	Îš˜\[—ØØ[™Y]WÜ]Y\WÚ\Ú
[™JK	ØÛİ[	Î˜Ûİ[Bˆİ]ÛÛYHH	Ü[™[™ÉÈYˆÛİ[\È›Û™H[ÙH	Ü™XYIÂˆYˆÛİ[\È›İ›Û™N‚ˆİ]VÛ[™WVÉØÛİ[	×HHÛİ[Èİ]VÉÛ™^	×HH	Û\İÉÈ
È[™Bˆ[Yˆİ\œİ\İÚ]
	Û\İÉÊN‚ˆÈ^XİHÛ™HÜ™[˜\HTÕ\ˆ[™KˆZ\ÜÚ[™È˜]šYØ][Ûˆ\ÈBˆÈ[˜İ[Û˜[˜Z[\™K™]™\ˆİY\ÜÙYÈYX[ˆ\Ş[˜Ú›Û›İ\ÈÛÜšË‚ˆ˜]Ë˜[œÜÜH˜\[—ØØ[™Y]WÚ
Ù[‹œÜ˜\[—ØØ[™Y]WÜ›İ]J[™K	Û\İ	ÊK	Û\İ	ÊBˆN‚ˆ˜[YHHœÛÛ‹›ØYÊ˜]ÊBˆ^Ù\
˜[YQ\œ›Ü‹[šXÛÙQ\œ›ÜŠN‚ˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİÚ˜\[—ØØ[™Y]WÚœÛÛ‰ÊHœ›ÛH›Û™Bˆ™\İ[H˜\[—ØØ[™Y]WÛ\İ
˜[YK[™Kİ]VÛ[™WVÉØÛİ[	×K˜\[—ØØ[™Y]Wİ[YJ
JBˆİ]VÛ[™WVÉÛ\İ	×HH™\İ[Èİ]ÛÛYHH	Ü™XYIÂˆİ]VÉÛ™^	×HH	Üİ\Ø˜\ÙIÈYˆ[™HOH	ØÛÛXš[™Y	È[ÙH	ÜÙX[	Âˆ[ÙN‚ˆ˜\[—ØØ[™Y]WØİ\œ™[ØÛİ[ÊÙ[‹İ]JBˆÚXÚÙYØ]H˜\[—ØØ[™Y]Wİ[YJ
Bˆ™\İ[HÊŠ˜š[™[™Ë	ÚÚ[™	Î‰Ú˜\[‹XØ[™Y]K]Ø\›]\]ŒIË	Üİ\Y]	Îœİ]VÉÜİ\Y]	×Kˆ	ØÚXÚÙY]	Î˜ÚXÚÙYØ]	Ù[\ÙY\ÉÎœ›İ[™

[YK›[Û›İÛšXÊ
K\İ]VÉÜİ\Y	×JJŒL
Kˆ	Ü\ÜÙY	Î•YK	Ø˜\ÙIÎœİ]VÉØ˜\ÙI×K	ØÛÛXš[™Y	Îœİ]VÉØÛÛXš[™Y	×Kˆ	Ú[™Ü™\ÜÔİÚ]ÚY	Î‘˜[ÙK	ÜÜİİÚ]ÚXØÙ\[˜ÙT™\]Z\™Y	Î•Y_Bˆ™YY
˜\[—ØØ[™Y]WÜ›ÛÙ—Ùœ™\Ú
™\İ[Ù[‹œ[‹Ø[™Y]WÜÚKÚXÚÙYØ]
K	Ú˜\[—ØØ[™Y]WÜÙX[	ÊBˆİ]ÛÛYHH	ÜÙX[Y	ÂˆÈH™\ÜÛœÙH\È›İ]šY[˜ÙH[[H^XİØ[™Y]H[™ˆÈ™]Z[™Y[[YH\ÜÈYØZ[ˆY\ˆHÜ™[˜\HÜ\˜][Û‹‚ˆ™YY
Ø[›ÛšXØ[ÜÚJ›İXİYÚY[]JÙ[‹™\šYWØØ[™Y]J
JJHOHØ[™Y]WÜÚK	Ú˜\[—ØØ[™Y]WØÚ[™ÙY	ÊBˆ™YY
[YK›[Û›İÛšXÊ
HHİ]VÉÜİ\Y	×H
ÈTS—ĞĞS‘QUWÕĞT“UTÔÑPÓÓ‘Ë	Ú˜\[—ØØ[™Y]WÙXY[™IÊBˆYˆİ\OH	ÜÙX[	Î‚ˆÙ[‹š˜\[—ØØ[™Y]WÜ›ÛÙˆHÛÜK™Y\ÛÜJ™\İ[
Bˆ™]×Ùš[JÙ[‹™\™XİÜHÈ	ÒTS—ĞĞS‘QUWÕĞT“UTšœÛÛ‰ËœÛÛ—Ø]\Ê™\İ[
JBˆİ]VÉÛ™^	×HH	ÙÛ™IÂˆ™]\›ˆÊŠ˜š[™[™Ë	Üİ\	Îœİ\	Üİ]IÎ›İ]ÛÛYK	ØÚXÚÙY]	Îš˜\[—ØØ[™Y]Wİ[YJ
Kˆ	Ù[\ÙY\ÉÎœ›İ[™

[YK›[Û›İÛšXÊ
K\İ]VÉÜİ\Y	×JJŒL
K	Ü™\İ[	Îœ™\İ[Bˆ^Ù\˜\ÙQ^Ù\[Ûˆ\È\œ›Ü‚ˆÈ™\Ù\™HÛ›HH›İ[™YØ[š]^™YØœÙ\˜][ÛœÈÚ[HBˆÈØ[™Y]Hİ[^\İËˆ\È[œÈ™Y›Ü™HHİ]\ˆÛX[\ÂˆÈXYÛ›ÜİXÈ˜Z[\™H™]™\ˆ™\XÙ\ÈHÜšYÚ[˜[Ø]H\œ›Ü‹‚ˆN‚ˆ˜\[—ØØ[™Y]WÜØ[\Jİ]K	Ù˜Z[Y	Ë›Ü˜ÙOUYJBˆÙ[‹š˜\[—ØØ[™Y]WÙ˜Z[\™HH˜\[—ØØ[™Y]WÙ˜Z[\™Jİ]KÙ[‹œ[‹İ\\œ›ÜŠBˆ^Ù\^Ù\[Û‚ˆÙ[‹š˜\[—ØØ[™Y]WÙ˜Z[\™HH›Û™Bˆ˜Z\ÙBˆš[˜[N‚ˆÚYÛ˜[œÙ]][Y\ŠÚYÛ˜[’USQT—Ô‘PS
BˆÚYÛ˜[œÚYÛ˜[
ÚYÛ˜[”ÒQĞS“K™]š[İ\×Ú[™\ŠB‚ˆYˆØ]™WÚÛYWİ[Z[™ÊÙ[‹Ú[˜ÙJN‚ˆÙ[‹šÛYWÜ\ÙWİ[Z[™ÈH›Û™Bˆ[ˆHÙ]]ŠÙ[‹	ÜÜXÉËßJK™Ù]
	Ñ[‰Ë×JBˆYˆ	ĞĞUSÑ×ÒÓQWÔTÑWÕSRS‘ÏLIÈ›İ[ˆ[ˆÜˆ	ĞĞUSÑ×ÒÓQWÔTÑWÕSRS‘×ÓPVÕTSQWÔÑPÓÓ‘ÏLN	È›İ[ˆ[‚ˆ™]\›‚ˆN‚ˆ˜[YHHØ\\™WÚÛYWİ[Z[™ÊÙ[‹˜Ø[™Y]KÚ[˜ÙKÙ[‹œ[ŠBˆYˆ˜[YH\È›İ›Û™N‚ˆ™]×Ùš[JÙ[‹™\™XİÜHÈ	ÒÓQWÔTÑWÕSRS‘ËšœÛÛ‰ËœÛÛ—Ø]\Ê˜[YJJBˆÙ[‹šÛYWÜ\ÙWİ[Z[™ÈH˜[YBˆ^Ù\™[X\ÙQ\œ›Ü‚ˆÈØ[˜Ù[][Ûˆİ[[\œÈH^\İ[™È›Û˜XÚÈ]‚ˆ˜Z\ÙBˆ^Ù\^Ù\[Û‚ˆÈÜ[Û˜[XYÛ›ÜİXÜÈØ[››İ™\XÙHHØ]H˜Z[\™HÜˆXZÙHBˆÈ˜Z[YØ]HİXØÙ\ÜÙ[ˆ˜]ÈØÚÙ\‹Ù\œ›Üˆ^\È™]™\ˆ[Z]Y‚ˆ\ÜÂ‚ˆYˆÜYY
Ù[ŠN‚ˆÙ[‹™\šYWØØ[™Y]J
BˆYˆ˜\[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆÛÜ™XWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆXYWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆÜ™Y[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆ]\›ÜWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆÈİÛ™\‹X]]Üš^™Y˜\[ˆÛXŞNˆYX\İ\™HXİX[X[Ú]İ]ˆÈ™\^Z[™È[œ™[]YÛYKĞÚ[˜H][˜ŞH™[˜ÚX\šÜËˆ™XY[™\ÜÈ[™ˆÈH[[]]X›H™]Z[™YY]HÜ˜XÛH™[XZ[ˆ[˜İ[Û˜[Ø]\Ë‚ˆ™YY
Ù[‹™[˜İ[Û˜[Ü\ÜÙY	İ[Z[™×Ø™Y›Ü™WÙ[˜İ[Û˜[	ÊBˆİ\YH[YK›[Û›İÛšXÊ
BˆX[
Ù[‹œÜÙ[‹œ[–ÉÜ[[YTÚI×JBˆ™\ÜHÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	Ù]\›ÜK\Ù\™\‹][Z[™Ë[ØœÙ\˜][Û‹]ŒIÈYˆ]\›ÜWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙH	ÙÙ[Ü™ÚXK\Ù\™\‹][Z[™Ë[ØœÙ\˜][Û‹]ŒIÈYˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙH	ÙÜ™Y[‹\Ù\™\‹][Z[™Ë[ØœÙ\˜][Û‹]ŒIÈYˆÜ™Y[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙH	İXYK\Ù\™\‹][Z[™Ë[ØœÙ\˜][Û‹]ŒIÈYˆXYWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙH	ÚÛÜ™XK\Ù\™\‹][Z[™Ë[ØœÙ\˜][Û‹]ŒIÈYˆÛÜ™XWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙH	Ú˜\[‹\Ù\™\‹][Z[™Ë[ØœÙ\˜][Û‹]ŒIËˆ	Ü™[X\ÙIÎˆÙ[‹œ[–ÉÜ[[YTÚI×K	Û›Û˜ÙIÎˆÙ[‹œ[–ÉÛ›Û˜ÙI×Kˆ	İ[Z[™ÔÛXŞIÎˆUT“ÔWÓĞĞSÕSRS‘×ÔÓPÖHYˆ]\›ÜWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙHÑSÔ‘ÒPWÓĞĞSÕSRS‘×ÔÓPÖHYˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙHÔ‘QS—ÓĞĞSÕSRS‘×ÔÓPÖHYˆÜ™Y[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙHPQWÓĞĞSÕSRS‘×ÔÓPÖHYˆXYWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙHÓÔ‘PWÓĞĞSÕSRS‘×ÔÓPÖHYˆÛÜ™XWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙHTS—ÓĞ”ÑT•‘QÕSRS‘×ÔÓPÖK	ÜÜYYØ]T™\]Z\™Y	Îˆ˜[ÙKˆ	ÜÜYY\ÜÙY	Îˆ›Û™K	İ[Z[™ÓØœÙ\™Y	ÎˆYK	Øœ›ØYÙ\™\™[˜ÚX\šÑ^Xİ]Y	Îˆ˜[ÙKˆ	ÚX[ÙXÛÛ™ÉÎˆ›İ[™
[YK›[Û›İÛšXÊ
HHİ\Y
Kˆ	Ø˜\Ù[[™TÚLM‰Îˆ	ÌÌ™˜˜MXÍÙMNÎÍÙXMØ˜ØXÙLXY˜NNMØÌ˜YLMÍÍYLÍNIßBˆ™]×Ùš[JÙ[‹™\™XİÜHÈ	ÔÑT•‘T—ÕSRS‘ËšœÛÛ‰ËœÛÛ—Ø]\Ê™\Ü
JBˆÙ[‹[Z[™×ÛØœÙ\™YHYBˆ™]\›ˆ™\ÜˆÈ™]\ÙHH[˜Ú[™ÙYXØÙ\Y˜\Ù[[™H[™]ÈÛÛ\]HØ\›KÙ^\™YˆÈ™\ÜÛœÙHÚXÚÜËØÛÜYÈÚ[˜H[™Ú\™Y[YÜš]H›İ]\Ë‚ˆ[ˆHÉÔU	Îˆ	Ëİ\Ü‹Øš[‹Øš[‰Ë	ĞU•ĞÑSWÔ‘SPTÑWÓPT’ÑUÉÎˆ	ØÚ[˜IË	ĞU•ĞÑSWÔÔQQĞTÑSS‘WÓSÑIÎˆ	Ù[™›Ü˜ÙIËˆ	ĞU•ĞÑSWÔÔQQĞTÑSS‘IÎˆİŠÙ[‹™\™XİÜHÈ	ØXØÙ\Y\ÜYYX˜\Ù[[™KšœÛÛ‰Ê_BˆÚ[˜ÙHH[
[YK[YJ
JBˆN‚ˆ›ØÙ\ÜÈHİXœ›ØÙ\ÜËœ[ŠÉËİ\Ü‹Øš[‹Ü]ÛŒÉË	ËRIË	ËP‰ËİŠÙ[‹™\™XİÜHÈ	Ü™YØÛİY\\™›Ü›X[˜ÙKYØ]KœIÊKˆ	Ú‹ËÌLËŒŒŒN‰È
ÈİŠÙ[‹œÜ
KÙ[‹œ[–ÉÜ[[YTÚI×WKˆİİ]\İXœ›ØÙ\ÜË”TKİ\œ\İXœ›ØÙ\ÜË”TK[Y[‹[Y[İ]LML
Bˆš[˜[N‚ˆÙ[‹œØ]™WÚÛYWİ[Z[™ÊÚ[˜ÙJBˆ›İÜÈH×Bˆ›Üˆ[™H[ˆ›ØÙ\ÜËœİİ]œÜ][™\Ê
N‚ˆN‚ˆ˜[YHHœÛÛ‹›ØYÊ[™JBˆYˆ\Ú[œİ[˜ÙJ˜[YKXİ
N‚ˆ›İÜË˜\[™
˜[YJBˆ^Ù\˜[YQ\œ›Ü‚ˆ\ÜÂˆ™]×Ùš[JÙ[‹™\™XİÜHÈ	ÜÙ\™\‹\ÜYY\™\İ[šœÛÛ‰ËœÛÛ—Ø]\ÊÉÙ^]ÛÙIÎˆ›ØÙ\ÜËœ™]\›˜ÛÙK	ÜØ[\\ÉÎˆ›İÜßJJBˆ™YY
›ØÙ\ÜËœ™]\›˜ÛÙHOH	ÜÙ\™\—ÜÜYYÙ˜Z[Y	ÊBˆÙ[‹™\šYWØØ[™Y]J
BˆÙ[‹œÜYYÜ\ÜÙYHYBˆ™]\›ˆÉÜÜYY\ÜÙY	ÎˆYK	ÜØ[\\ÉÎˆ›İÜËˆ
ŠŠÉÚÛYT\ÙU[Z[™ÉÎˆÙ[‹šÛYWÜ\ÙWİ[Z[™ßHYˆÙ[‹šÛYWÜ\ÙWİ[Z[™È\È›İ›Û™H[ÙHßJ_B‚ˆYˆ™\XÙWØÛÛ™šYÊÙ[‹^XİYØ[Y
N‚ˆ™Yİ[\ŠÓÓ‘’QËL
ˆL
Bˆ™YY
ÓÓ‘’QËœ™XYØ]\Ê
HOH^XİY	Ú[™Ü™\Ü×ØÛÛ\\™WÙ˜Z[Y	ÊBˆÛÜİ]HÓÓ‘’QËœİ]

Bˆ[\Ü˜\HHÓÓ‘’QËÚ]Û˜[YJÓÓ‘’QË›˜[YH
È	Ë˜Ú[˜KIÈ
ÈÙ[‹œ[–ÉÛ›Û˜ÙI×JBˆ™]×Ùš[J[\Ü˜\KØ[Yİ]”×ÒSSÑJÛÜİ]œİÛ[ÙJJBˆ™YY
ÓÓ‘’QËœ™XYØ]\Ê
HOH^XİY	Ú[™Ü™\Ü×ØÛÛ\\™WÙ˜Z[Y	ÊBˆÜËœ™\XÙJ[\Ü˜\KÓÓ‘’QÊBˆÛÛ[X[™
ÉËİ\Ü‹ÜØš[‹Û™Ú[	Ë	Ë]	×JBˆÛÛ[X[™
ÉËİ\Ü‹Øš[‹ÜŞ\İ[Xİ	Ë	Ü™[ØY	Ë	Û™Ú[	×JB‚ˆYˆİÚ]Ú
Ù[‹\˜[\ÏS›Û™JN‚ˆYˆ˜\[—ØÛÛXš[™YÚY[]JÙ[‹œ[ŠN‚ˆ™YY
˜\[—ØØ[™Y]WÜÛXŞJÙ[‹œ[ŠH[™\Ú[œİ[˜ÙJ\˜[\ËXİ
Bˆ[™Ù]
\˜[\ÊHOHÉÚ˜\[Ø[™Y]UØ\›]\ÚLM‰ßK	Ú˜\[—ØØ[™Y]WÜİÚ]ÚØš[™[™ÉÊBˆØ[™Y]WÜÚHHØ[›ÛšXØ[ÜÚJ›İXİYÚY[]JÙ[‹™\šYWØØ[™Y]J
JJBˆ™YY
˜\[—ØØ[™Y]WÜ›ÛÙ—Ùœ™\Ú
Ù[‹š˜\[—ØØ[™Y]WÜ›ÛÙ‹Ù[‹œ[‹Ø[™Y]WÜÚK˜\[—ØØ[™Y]Wİ[YJ
JBˆ[™\˜[\ÖÉÚ˜\[Ø[™Y]UØ\›]\ÚLM‰×HOHØ[›ÛšXØ[ÜÚJÙ[‹š˜\[—ØØ[™Y]WÜ›ÛÙŠK	Ú˜\[—ØØ[™Y]WÜİÚ]ÚÜ›ÛÙ‰ÊBˆ™Yİ[\ŠÙ[‹™\™XİÜHÈ	ÒTS—ĞĞS‘QUWÕĞT“UTšœÛÛ‰ËÌŠŒL
Bˆ™YY

Ù[‹™\™XİÜHÈ	ÒTS—ĞĞS‘QUWÕĞT“UTšœÛÛ‰ÊKœ™XYØ]\Ê
HOHœÛÛ—Ø]\ÊÙ[‹š˜\[—ØØ[™Y]WÜ›ÛÙŠKˆ	Ú˜\[—ØØ[™Y]WÜİÚ]ÚÙš[IÊBˆN‚ˆ˜\[—ØØ[™Y]WØİ\œ™[ØÛİ[ÊÙ[‹Ù[‹š˜\[—ØØ[™Y]WÜ›ÛÙŠBˆ^Ù\˜\ÙQ^Ù\[Ûˆ\È\œ›Ü‚ˆN‚ˆ˜\[—ØØ[™Y]WÜØ[\JÙ[‹š˜\[—ØØ[™Y]WÜİ]K	Ù˜Z[Y	Ë›Ü˜ÙOUYJBˆÙ[‹š˜\[—ØØ[™Y]WÙ˜Z[\™HH˜\[—ØØ[™Y]WÙ˜Z[\™JÙ[‹š˜\[—ØØ[™Y]WÜİ]KÙ[‹œ[‹	ÜİÚ]Ú	Ë\œ›ÜŠBˆ^Ù\^Ù\[Û‚ˆÙ[‹š˜\[—ØØ[™Y]WÙ˜Z[\™HH›Û™Bˆ˜Z\ÙBˆÙ[‹š˜\[—ØØ[™Y]WÜİÚ]ÚÜÚHH\˜[\ÖÉÚ˜\[Ø[™Y]UØ\›]\ÚLM‰×Bˆ[ÙN‚ˆ™YY
\˜[\È[ˆ
›Û™KßJK	ÜİÚ]ÚÜ\˜[\ÉÊBˆYˆ˜\[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆÛÜ™XWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆXYWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆÜ™Y[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆ]\›ÜWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ™YY
Ù[‹™[˜İ[Û˜[Ü\ÜÙY[™Ù[‹[Z[™×ÛØœÙ\™Y[™›İÙ[‹œİÚ]ÚY[™›İÙ[‹˜XØÙ\Y	ÜİÚ]ÚØ™Y›Ü™WØÚXÚÜÉÊBˆ[ÙN‚ˆ™YY
Ù[‹™[˜İ[Û˜[Ü\ÜÙY[™Ù[‹œÜYYÜ\ÜÙY[™›İÙ[‹œİÚ]ÚY[™›İÙ[‹˜XØÙ\Y	ÜİÚ]ÚØ™Y›Ü™WØÚXÚÜÉÊBˆÙ[‹™\šYWØØ[™Y]J
Bˆ™YYHH‰Ü›ŞWÜ\ÜÈ‹ËÌLËŒŒŒN‰È
ÈİŠÙ[‹›ÛÜÜ
K™[˜ÛÙJ
H
È‰ÎÉÂˆ™YY
Ù[‹›ÜšYÚ[˜[˜Ûİ[
™YYJHOHK	Ú[™Ü™\Ü×Ü™\XÙWÜØÛÜIÊBˆÙ[‹œ›ÜÜÙYHÙ[‹›ÜšYÚ[˜[œ™\XÙJ™YYK‰Ü›ŞWÜ\ÜÈ‹ËÌLËŒŒŒN‰È
ÈİŠÙ[‹œÜ
K™[˜ÛÙJ
H
È‰ÎÉÊBˆÈX\šÈ™Y›Ü™HH]]][ÛˆÛÈH˜Z[Y˜[Y][Û‹Ü™[ØYİ[™\İÜ™\Ë‚ˆÙ[‹œİÚ]ÚYHYBˆÙ[‹™\™XİÙXY[™HH[YK›[Û›İÛšXÊ
H
ÈLˆÙ[‹œ™\XÙWØÛÛ™šYÊÙ[‹›ÜšYÚ[˜[Ù[‹œ›ÜÜÙY
BˆÙ[‹™\šYWØØ[™Y]J
Bˆ™]\›ˆÉÜİÚ]ÚY	ÎˆYK	Û›Û˜ÙIÎˆÙ[‹œ[–ÉÛ›Û˜ÙI×K	Ü™[X\ÙIÎˆÙ[‹œ[–ÉÜ[[YTÚI×_B‚ˆYˆXØÙ\
Ù[‹™\™Xİ
N‚ˆYˆ˜\[—ØØ[™Y]WÜÛXŞJÙ[‹œ[ŠN‚ˆ™YY
Ù[‹š˜\[—ØØ[™Y]WÜİÚ]ÚÜÚH\È›İ›Û™H[™Ù[‹š˜\[—ØØ[™Y]WÜ›ÛÙˆ\È›İ›Û™Bˆ[™Ù[‹š˜\[—ØØ[™Y]WÜİÚ]ÚÜÚHOHØ[›ÛšXØ[ÜÚJÙ[‹š˜\[—ØØ[™Y]WÜ›ÛÙŠK	Ú˜\[—ØØ[™Y]WØXØÙ\Øš[™[™ÉÊBˆYˆ˜\[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆÛÜ™XWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆXYWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆÜ™Y[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠHÜˆ]\›ÜWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ™YY
Ù[‹œİÚ]ÚY[™Ù[‹™[˜İ[Û˜[Ü\ÜÙY[™Ù[‹[Z[™×ÛØœÙ\™Y[™›İÙ[‹˜XØÙ\Y	ØXØÙ\Ø™Y›Ü™WÜİÚ]Ú	ÊBˆ[ÙN‚ˆ™YY
Ù[‹œİÚ]ÚY[™Ù[‹™[˜İ[Û˜[Ü\ÜÙY[™Ù[‹œÜYYÜ\ÜÙY[™›İÙ[‹˜XØÙ\Y	ØXØÙ\Ø™Y›Ü™WÜİÚ]Ú	ÊBˆ™YY
Ù[‹™\™XİÙXY[™H\È›İ›Û™H[™[YK›[Û›İÛšXÊ
HHÙ[‹™\™XİÙXY[™K	Øœ›İÜÙ\—ÙXY[™IÊBˆÙ[‹™\šYWØØ[™Y]J
Bˆ™YY
™\™Xİ™Ù]
	Ü™[X\ÙIÊHOHÙ[‹œ[–ÉÜ[[YTÚI×H[™™\™Xİ™Ù]
	Û›Û˜ÙIÊHOHÙ[‹œ[–ÉÛ›Û˜ÙI×H[™ˆ™\™Xİ™Ù]
	ØÛİ[XØÙ\[˜ÙIÊHOHÙ[‹œ[‹™Ù]
	ØÛİ[XØÙ\[˜ÙIÊH[™ˆ
	ØÛİ[XØÙ\[˜ÙIÈ[ˆ™\™Xİ
HOH
	ØÛİ[XØÙ\[˜ÙIÈ[ˆÙ[‹œ[ŠH[™ˆ™\™Xİ™Ù]
	Ü\ÜÙY	ÊH\ÈYH[™™\™Xİ™Ù]
	Ù[˜İ[Û˜[\ÜÙY	ÊH\ÈYH[™ˆ
]\›ÜWİ[Z[™×ÙšY[Ê™\™Xİ
HYˆ]\›ÜWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙHÙ[Ü™ÚXWİ[Z[™×ÙšY[Ê™\™Xİ
HYˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙHÜ™Y[—İ[Z[™×ÙšY[Ê™\™Xİ
HYˆÜ™Y[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙHXYWİ[Z[™×ÙšY[Ê™\™Xİ
HYˆXYWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙHÛÜ™XWİ[Z[™×ÙšY[Ê™\™Xİ
HYˆÛÜ™XWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙHØœÙ\™Yİ[Z[™×ÙšY[Ê™\™Xİ
HYˆ˜\[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠH[ÙH™\™Xİ™Ù]
	ÜÜYY\ÜÙY	ÊH\ÈYJH[™ˆ[
™K™[X]Ú
‰ÖØKYŒNW^ÍIË™\™Xİ™Ù]
Ù^K	ÉÊJH›ÜˆÙ^H[‚ˆ
	Ü™\ÜÚLM‰Ë	ÜÜYY™\ÜÚLM‰Ë	Ù]Z[Ô™\ÜÚLM‰ÊJK	Øœ›İÜÙ\—İ™\™Xİ	ÊBˆ™\ÜÈH×Bˆ›Üˆ˜[YKšY[[ˆÊ	Ğ”“ÕÔÑT—ÔÔQQšœÛÛ‰Ë	ÜÜYY™\ÜÚLM‰ÊK
	Ğ”“ÕÔÑT—ÑURSËšœÛÛ‰Ë	Ù]Z[Ô™\ÜÚLM‰ÊWN‚ˆ™Yİ[\ŠÙ[‹™\™XİÜHÈ˜[YKœ›İÜÙ\—Ü™\ÜÛ[Z]
Ù[‹œ[‹˜[YJJBˆ˜]ÈH
Ù[‹™\™XİÜHÈ˜[YJKœ™XYØ]\Ê
Bˆ™YY
ÚJ˜]ÊHOH™\™XİÙšY[K	Øœ›İÜÙ\—Ù]šY[˜ÙWÚ\Ú	ÊBˆ™\ÜË˜\[™
˜]ÊBˆ™YY
ÚJ‰ÉËš›Ú[Š™\ÜÊJHOH™\™XİÉÜ™\ÜÚLM‰×K	Øœ›İÜÙ\—Ù]šY[˜ÙWÚ\Ú	ÊBˆØÚÙ\Š	ÔÔÕ	Ë	ËØÛÛZ[™\œËÉÈ
ÈÙ[‹˜Ø[™Y]H
È	Ëİ\]IËÉÔ™\İ\ÛXŞIÎˆÉÓ˜[YIÎˆ	İ[›\ÜË\İÜY	Ë	ÓX^[][T™]PÛİ[	Îˆ_JBˆÙ[‹œ™\İ\H	İ[›\ÜË\İÜY	ÂˆÙ[‹™\šYWØØ[™Y]J
BˆÙ[™\˜][Û—Ø]\ÈH
Ù[‹™Ù[™\˜][ÛˆÈ	ÑÑS‘TUSÓ‹šœÛÛ‰ÊKœ™XYØ]\Ê
Bˆ™YY
ÚJÙ[™\˜][Û—Ø]\ÊHOHÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×K	ØXØÙ\YÙÙ[™\˜][Û—ØÚ[™ÙY	ÊBˆÙ[™\˜][ÛˆHœÛÛ‹›ØYÊÙ[™\˜][Û—Ø]\ÊBˆXØÙ\YØ]H]][YK™]][YK››İÊ]][YK[Y^›Û™K]ÊKš\ÛÙ›Ü›X]

Kœ™\XÙJ	ÊÌŒ	Ë	Ö‰ÊBˆ›ÛÙˆHÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	ØÚ[˜KZÜİXXØÙ\[˜ÙK]ŒIË	Ü™[X\ÙIÎˆÙ[‹œ[–ÉÜ[[YTÚI×Kˆ	ÙÙ[™\˜][Û’Y	ÎˆÙ[‹œ[–ÉÙÙ[™\˜][Û’Y	×K	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÎˆÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×Kˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰ÎˆÙ[‹œ[–ÉÜš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰×Kˆ	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰ÎˆÙ[‹œ[–ÉÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰×K	Ú[XYÙRY	ÎˆÙ[‹œ[–ÉÚ[XYÙRY	×Kˆ	ÜšXÚ[™Ô[[YTÚIÎˆÙ[™\˜][Û–ÉÜ[[YTÚI×K	ÜÛİ\˜ÙPİ\œÛÜ‰ÎˆÙ[™\˜][Û–ÉÜÛİ\˜ÙI×VÉØİ\œÛÜ‰×K	ÜÛİ\˜ÙSØœÙ\™Y]	ÎˆÙ[™\˜][Û–ÉÜÛİ\˜ÙI×VÉÜÛİ\˜ÙSØœÙ\™Y]	×Kˆ	Û›Û˜ÙIÎˆÙ[‹œ[–ÉÛ›Û˜ÙI×K	Øœ›İÜÙ\‰Îˆ™\™Xİ	ØXØÙ\Y]	ÎˆXØÙ\YØ]	Ü™]Z[™YÛÛZ[™\’Y	ÎˆÙ[‹œ™]Z[™YÉÒY	×_BˆYˆÛÙWİ\]JÙ[‹œ[ŠN‚ˆ›ÛÙ‹\]J˜[œÚ][ÛIØÛÙK]\]IË™]š[İ\ĞXØÙ\YUYÏ\Ù[‹œ[–ÉÜ™]š[İ\ĞXØÙ\YUYÉ×Kˆ™]š[İ\ĞXØÙ\Yİ]TÚLM\Ù[‹œ[–ÉÜ™]š[İ\ĞXØÙ\Yİ]TÚLM‰×Kˆ™]Z[™Y[[YTÚO\™]Z[™YÜ[[YJÙ[‹œ[ŠK™]Z[™Y[XYÙRY\Ù[‹œ™]Z[™YÉÒ[XYÙI×JBˆYˆÛÜ™XWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ›ÛÙ‹\]JXØÙ\[˜ÙTÛXŞORÓÔ‘PWÓĞĞSÕSRS‘×ÔÓPÖKÛÙTØÛÜORÓÔ‘PWÓĞĞSĞÓÑWÔĞÓÔKÛÜ™XU\™Ù]\Ù[‹œ[–ÉÚÛÜ™XU\™Ù]	×JBˆYˆ]\›ÜWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ›ÛÙ‹\]JXØÙ\[˜ÙTÛXŞOQUT“ÔWÓĞĞSÕSRS‘×ÔÓPÖKÛÙTØÛÜOQUT“ÔWÓĞĞSĞÓÑWÔĞÓÔKˆ]\›ÜU\™Ù]\Ù[‹œ[–ÉÙ]\›ÜU\™Ù]	×K
Š˜ÚXÚÙYÙ]\›ÜWÜ™\Ù\™Yİ\™Ù]ÊÙ[‹œ[ŠJBˆYˆXYWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ›ÛÙ‹\]JXØÙ\[˜ÙTÛXŞOUPQWÓĞĞSÕSRS‘×ÔÓPÖKÛÙTØÛÜOUPQWÓĞĞSĞÓÑWÔĞÓÔKˆXYU\™Ù]\Ù[‹œ[–ÉİXYU\™Ù]	×K™\Ù\™YÛÜ™XU\™Ù]\Ù[‹œ[–ÉÜ™\Ù\™YÛÜ™XU\™Ù]	×JBˆYˆÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆÛ›İÛYÙO]™\šYWÙÙ[Ü™ÚXWØ[™YÚÛ›İÛYÙJÙ[‹œ™]Z[™Y
Bˆ™YY
Û›İÛYÙHOHÙ[‹œ[–ÉÙÙ[Ü™ÚXP[™YÛ›İÛYÙI×HOHÙ[‹™Ù[Ü™ÚXWØ[™YÚÛ›İÛYÙKˆ	ÙÙ[Ü™ÚXWÚÛ›İÛYÙWÜ™Y›YÚØÚ[™ÙY	ÊBˆÙ[Ü™ÚXWÛX[šY™\İXÚXÚÙYÙÙ[Ü™ÚXWÚÛ›İÛYÙWØš[™[™ÊÙ[‹œ[–ÉÙÙ[Ü™ÚXU\™Ù]	×KÛ›İÛYÙJBˆ›ÛÙ‹\]JXØÙ\[˜ÙTÛXŞOQÑSÔ‘ÒPWÓĞĞSÕSRS‘×ÔÓPÖKÛÙTØÛÜOQÑSÔ‘ÒPWÓĞĞSĞÓÑWÔĞÓÔKˆÙ[Ü™ÚXU\™Ù]\Ù[‹œ[–ÉÙÙ[Ü™ÚXU\™Ù]	×K™\Ù\™YÛÜ™XU\™Ù]\Ù[‹œ[–ÉÜ™\Ù\™YÛÜ™XU\™Ù]	×Kˆ™\Ù\™YXYU\™Ù]\Ù[‹œ[–ÉÜ™\Ù\™YXYU\™Ù]	×K™\Ù\™YÜ™Y[•\™Ù]\Ù[‹œ[–ÉÜ™\Ù\™YÜ™Y[•\™Ù]	×KˆÙ[Ü™ÚXT›İÜÏYÙ[Ü™ÚXWÛX[šY™\İÉÜ›İÜÉ×KˆÙ[Ü™ÚXP[™YÛ›İÛYÙOZÛ›İÛYÙJBˆYˆÜ™Y[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆÛ›İÛYÙO]™\šYWÙÜ™Y[—Ø[™YÚÛ›İÛYÙJÙ[‹œ™]Z[™Y
Bˆ™YY
Û›İÛYÙHOHÙ[‹œ[–ÉÙÜ™Y[[™YÛ›İÛYÙI×HOHÙ[‹™Ü™Y[—Ø[™YÚÛ›İÛYÙKˆ	ÙÜ™Y[—ÚÛ›İÛYÙWÜ™Y›YÚØÚ[™ÙY	ÊBˆÜ™Y[—ÛX[šY™\İXÚXÚÙYÙÜ™Y[—ÚÛ›İÛYÙWØš[™[™ÊÙ[‹œ[–ÉÙÜ™Y[•\™Ù]	×KÛ›İÛYÙJBˆ›ÛÙ‹\]JXØÙ\[˜ÙTÛXŞOQÔ‘QS—ÓĞĞSÕSRS‘×ÔÓPÖKÛÙTØÛÜOQÔ‘QS—ÓĞĞSĞÓÑWÔĞÓÔKˆÜ™Y[•\™Ù]\Ù[‹œ[–ÉÙÜ™Y[•\™Ù]	×K™\Ù\™YÛÜ™XU\™Ù]\Ù[‹œ[–ÉÜ™\Ù\™YÛÜ™XU\™Ù]	×Kˆ™\Ù\™YXYU\™Ù]\Ù[‹œ[–ÉÜ™\Ù\™YXYU\™Ù]	×KˆÜ™Y[”›İÜÏYÜ™Y[—ÛX[šY™\İÉÜ›İÜÉ×KˆÜ™Y[[™YÛ›İÛYÙOZÛ›İÛYÙJBˆYˆ˜\[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠN‚ˆ›ÛÙ‹\]JXØÙ\[˜ÙTÛXŞORTS—ÓĞ”ÑT•‘QÕSRS‘×ÔÓPÖKÛÙTØÛÜORTS—ÔÕP’SUWĞÓÑWÔĞÓÔJBˆYˆ˜\[—ØÛÛXš[™YÚY[]JÙ[‹œ[ŠN‚ˆ›ÛÙ‹\]J]\›ÜU\™Ù]\Ù[‹œ[–ÉÙ]\›ÜU\™Ù]	×K
Š˜ÚXÚÙYÙ]\›ÜWÜ™\Ù\™Yİ\™Ù]ÊÙ[‹œ[ŠJBˆYˆ˜\[—ØØ[™Y]WÜÛXŞJÙ[‹œ[ŠN‚ˆ›ÛÙ‹\]J˜\[Ø[™Y]UØ\›]\ÛXŞORTS—ĞĞS‘QUWÕĞT“UTÔÓPÖKˆ˜\[Ø[™Y]UØ\›]\ÚLM\Ù[‹š˜\[—ØØ[™Y]WÜİÚ]ÚÜÚJBˆYˆÙ[‹œ[‹™Ù]
	ØÛİ[XØÙ\[˜ÙIÊH[ˆ
TS—ÔÓÕTÑWĞ“ÕS‘QÒSÔ‘SQS•SÔÓPÖKTS—ÔÓÕTÑWĞÓÕS•ÔÓPÖJN‚ˆ›ÛÙ‹\]JÛİ[XØÙ\[˜ÙO\Ù[‹œ[–ÉØÛİ[XØÙ\[˜ÙI×JBˆ[˜ÛÙYHœÛÛ—Ø]\Ê›ÛÙŠBˆÈH\˜X›H™XÙZ\\ÈHÛÛ[Z]Ú[[˜ÛY[™ÈÚ[ˆÔÒÛÜÙ\ÂˆÈ[[YYX][HY\ˆH]ÛZXÈ™[˜[YKˆ›È\X[\›Z[˜[™XÙZ\\ÂˆÈš\ÚX›K[™Y™\œ™YØ[˜Ù[][Ûˆ[œÈÛ›HY\ˆXØÙ\Y\ÈÙ]‚ˆÙ[‹˜XØÙ\[˜ÙWÜ™XÙZ\ÜÚHHÚJ[˜ÛÙY
Bˆ[™[™ÈHÙ[‹™\™XİÜHÈ	ĞPĞÑTQœ[™[™ÉÂˆ\›Z[˜[HÙ[‹™\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰Âˆ™]š[İ\×ÛX\ÚÈHÚYÛ˜[œ™XYÜÚYÛX\ÚÊÚYÛ˜[”ÒQ×Ğ“ĞÒËÜÚYÛ˜[”ÒQÕT“KÚYÛ˜[”ÒQÒTÚYÛ˜[”ÒQĞS“_JBˆN‚ˆ™YY
›İ\›Z[˜[™^\İÊ
H[™›İ
Ù[‹™\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊK™^\İÊ
K	ØXØÙ\[˜ÙWİ\›Z[˜[Ù^\İÉÊBˆ™]×Ùš[J[™[™Ë[˜ÛÙY
BˆÜËœ™\XÙJ[™[™Ë\›Z[˜[
BˆÙ[‹˜XØÙ\YHYBˆ\™XİÜWÙ™HÜË›Ü[ŠÙ[‹™\™XİÜKÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–JBˆN‚ˆÜË™œŞ[˜Ê\™XİÜWÙ™
Bˆš[˜[N‚ˆÜË˜ÛÜÙJ\™XİÜWÙ™
Bˆš[˜[N‚ˆÚYÛ˜[œ™XYÜÚYÛX\ÚÊÚYÛ˜[”ÒQ×ÔÑUPTÒË™]š[İ\×ÛX\ÚÊBˆ™]\›ˆÉØXØÙ\Y	ÎˆYK	Ü™[X\ÙIÎˆÙ[‹œ[–ÉÜ[[YTÚI×K	ÜšXÚ[™Ô[[YTÚIÎˆÙ[‹œ[–ÉÜšXÚ[™Ô[[YTÚI×K	ÙÙ[™\˜][Û’Y	ÎˆÙ[‹œ[–ÉÙÙ[™\˜][Û’Y	×Kˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÎˆÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×K	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰ÎˆÙ[‹œ[–ÉÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰×Kˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰ÎˆÙ[‹œ[–ÉÜš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰×K	Ú[XYÙRY	ÎˆÙ[‹œ[–ÉÚ[XYÙRY	×Kˆ	ÚÜİ™XÙZ\ÚLM‰ÎˆÚJ[˜ÛÙY
K	ÚÜİ™XÙZ\˜\ÙM	Îˆ˜\ÙM˜[˜ÛÙJ[˜ÛÙY
K™XÛÙJ
Kˆ	ØXØÙ\Y]	ÎˆXØÙ\YØ]	Û›Û˜ÙIÎˆÙ[‹œ[–ÉÛ›Û˜ÙI×Kˆ	Øœ›İÜÙ\”™\ÜÚLM‰Îˆ™\™XİÉÜ™\ÜÚLM‰×Kˆ	Ù[˜ŞXÛÜYXUÜš]\ÉÎˆ	Ûİ\“X\šÙ]Üš]\ÉÎˆ	Ü™]Z[™Y[[YIÎˆ™]Z[™YÜ[[YJÙ[‹œ[Š_B‚ˆYˆœ›İÜÙ\—Ù]šY[˜ÙJÙ[‹\˜[\ÊN‚ˆ™YY
Ù[‹œİÚ]ÚY[™›İÙ[‹˜XØÙ\Y[™Ù[‹™\™XİÙXY[™H\È›İ›Û™H[™ˆ[YK›[Û›İÛšXÊ
HHÙ[‹™\™XİÙXY[™K	Øœ›İÜÙ\—Ù]šY[˜ÙWÜ\ÙIÊBˆÙ[‹™\šYWØØ[™Y]J
BˆÜYYÜ˜]ËÜYYHXÛÙWÜ™\Ü
\˜[\Ë™Ù]
	ÜÜYY˜\ÙM	ÊJBˆ]Z[×Ü˜]Ë]Z[ÈHXÛÙWÜ™\Ü
\˜[\Ë™Ù]
	Ù]Z[Ğ˜\ÙM	ÊKœ›İÜÙ\—Ü™\ÜÛ[Z]
Ù[‹œ[‹	Ğ”“ÕÔÑT—ÑURSËšœÛÛ‰ÊJBˆÛÜ™XHHÛÜ™XWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠBˆXYHHXYWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠBˆ]\›ÜHH]\›ÜWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠBˆÙ[Ü™ÚXHHÙ[Ü™ÚXWÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠBˆÜ™Y[ˆHÜ™Y[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠBˆØœÙ\™YH˜\[—ÛØœÙ\™Yİ[Z[™ÊÙ[‹œ[ŠBˆİXØÙ\ÜÛÜˆH˜\[—ØÛÛXš[™YÚY[]JÙ[‹œ[ŠBˆZ[šWÜ™[]YØÛİ[H˜\[—ÛZ[šWÜ™[]YØÛİ[Ü[ŠÙ[‹œ[ŠBˆÛØÚX[Ü™]šY]ÈHÙ[Xİ[Û—ÜÛØÚX[Ü™]šY]×Ù˜[Z[WÚÜİÜ[ŠÙ[‹œ[ŠBˆ[Z[™×Ø›İ[™H˜\[—Ùš]™WÛ]™WÜ\ÜÙY
ÜYYÙ[‹œ[‹š[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊJHYˆİXØÙ\ÜÛÜˆ[ÙH]\›ÜWÛ]™WÜ\ÜÙY
ÜYYÙ[‹œ[‹š[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊJHYˆ]\›ÜH[ÙHÙ[Ü™ÚXWÛ]™WÜ\ÜÙY
ÜYYÙ[‹œ[‹š[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊK™XYÙÙ[Ü™ÚXWÙÙ[™\˜][Û—ÛX[šY™\İ
Ù[‹œ[–ÉÙÙ[Ü™ÚXU\™Ù]	×JVÉÜ›İÜÉ×JHYˆÙ[Ü™ÚXH[ÙHÜ™Y[—Û]™WÜ\ÜÙY
ÜYYÙ[‹œ[‹š[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊK™XYÙÜ™Y[—ÙÙ[™\˜][Û—ÛX[šY™\İ
Ù[‹œ[–ÉÙÜ™Y[•\™Ù]	×JVÉÜ›İÜÉ×JHYˆÜ™Y[ˆ[ÙHXYWÛ]™WÜ\ÜÙY
ÜYYÙ[‹œ[‹š[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊJHYˆXYH[ÙHÛÜ™XWÛ]™WÜ\ÜÙY
ÜYYÙ[‹œ[‹š[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊJHYˆÛÜ™XH[ÙH
ØœÙ\™Yİ[Z[™×ÙšY[ÊÜYY
H[™ÜYY™Ù]
	ÚÚ[™	ÊHOBˆ
	Ú˜\[‹[Z[šK\™[]YXÛİ[[]™K]ŒIÈYˆZ[šWÜ™[]YØÛİ[ÜˆÛØÚX[Ü™]šY]È[ÙH	ØØ][ÙËZ˜\[‹Xœ›İÜÙ\‹]ŒIÊBˆ[™ÜYY™Ù]
	Û›Û˜ÙIÊHOHÙ[‹œ[–ÉÛ›Û˜ÙI×JHYˆØœÙ\™Y[ÙHˆ
ÜYY™Ù]
	Øœ›İÜÙ\”\ÜÙY	ÊH\ÈYH[™ÜYY™Ù]
	ÜÜYYİX\™	ËßJK™Ù]
	Ü\ÜÙY	ÊH\ÈYJBˆ™YY
ÜYY™Ù]
	Ü™[X\ÙIÊHOHÙ[‹œ[–ÉÜ[[YTÚI×H[™ÜYY™Ù]
	Ü\ÜÙY	ÊH\ÈYH[™[Z[™×Ø›İ[™[™ˆ[
˜[YK™Ù]
	ØÛİ[XØÙ\[˜ÙIÊHOHÙ[‹œ[‹™Ù]
	ØÛİ[XØÙ\[˜ÙIÊH[™ˆ
	ØÛİ[XØÙ\[˜ÙIÈ[ˆ˜[YJHOH
	ØÛİ[XØÙ\[˜ÙIÈ[ˆÙ[‹œ[ŠH›Üˆ˜[YH[ˆ
ÜYY]Z[ÊJH[™ˆ]Z[Ë™Ù]
	ÚÚ[™	ÊHOH
	Ù]\›ÜKXÛÙKXœ›İÜÙ\‹Y]Z[Ë]ŒIÈYˆ]\›ÜH[ÙH	ÙÙ[Ü™ÚXKXÛÙKXœ›İÜÙ\‹Y]Z[Ë]ŒIÈYˆÙ[Ü™ÚXH[ÙH	ÙÜ™Y[‹XÛÙKXœ›İÜÙ\‹Y]Z[Ë]ŒIÈYˆÜ™Y[ˆ[ÙH	İXYKXÛÙKXœ›İÜÙ\‹Y]Z[Ë]ŒIÈYˆXYH[ÙH	ÚÛÜ™XKXÛÙKXœ›İÜÙ\‹Y]Z[Ë]ŒIÈYˆÛÜ™XH[ÙH	Ú˜\[‹XÛÙKXœ›İÜÙ\‹Y]Z[Ë]ŒIÈYˆØœÙ\™Y[ÙH	ØÚ[˜KXœ›İÜÙ\‹Y]Z[Ë]ŒIÊH[™ˆ]Z[Ë™Ù]
	Ü\ÜÙY	ÊH\ÈYH[™ˆ]Z[Ë™Ù]
	Ü™[X\ÙIÊHOHÙ[‹œ[–ÉÜ[[YTÚI×H[™]Z[Ë™Ù]
	Û›Û˜ÙIÊHOHÙ[‹œ[–ÉÛ›Û˜ÙI×H[™ˆ]Z[Ë™Ù]
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÊHOHÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×H[™ˆ]Z[Ë™Ù]
	Ü™XÙY[™ÔÜYY™\ÜÚLM‰ÊHOHÚJÜYYÜ˜]ÊK	Øœ›İÜÙ\—Ù]šY[˜ÙWØš[™[™ÉÊBˆYˆÙ[Ü™ÚXN‚ˆ™YY
Ù[Ü™ÚXWİ[Z[™×ÙšY[Ê]Z[ÊH[™]Z[Ë™Ù]
	Ü™]Z[™YÚ[˜SÜ˜XÛT\ÜÙY	ÊH\ÈYBˆ[™]Z[Ë™Ù]
	İ[œ™[]Yœ›İÜÙ\™[˜ÚX\šÜÑ^Xİ]Y	ÊH\È˜[ÙBˆ[™]Z[Ë™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHš[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊBˆ[™]Z[Ë™Ù]
	ÙÙ[Ü™ÚXT™\Ü	ÊHOH\˜[\ÖÉÜÜYY˜\ÙM	×Bˆ[™]Z[Ë™Ù]
	ÙÙ[Ü™ÚXT™\ÜÚLM‰ÊHOHÚJÜYYÜ˜]ÊBˆ[™ÚXÚÙYÙÙ[Ü™ÚXWİ\™Ù]
]Z[Ë™Ù]
	ÙÙ[Ü™ÚXU\™Ù]	ÊJHOHÙ[‹œ[–ÉÙÙ[Ü™ÚXU\™Ù]	×Bˆ[™]Z[Ë™Ù]
	Ü™]Z[™YÛÜ™XTÚ[\”\ÜÙY	ÊH\ÈYH[™]Z[Ë™Ù]
	Ü™]Z[™YXYTÚ[\”\ÜÙY	ÊH\ÈYH[™]Z[Ë™Ù]
	Ü™]Z[™YÜ™Y[”Ú[\”\ÜÙY	ÊH\ÈYBˆ[™ÚXÚÙYÚÛÜ™XWİ\™Ù]
]Z[Ë™Ù]
	Ü™\Ù\™YÛÜ™XU\™Ù]	ÊJHOHÙ[‹œ[–ÉÜ™\Ù\™YÛÜ™XU\™Ù]	×Bˆ[™ÚXÚÙYİXYWİ\™Ù]
]Z[Ë™Ù]
	Ü™\Ù\™YXYU\™Ù]	ÊJHOHÙ[‹œ[–ÉÜ™\Ù\™YXYU\™Ù]	×Bˆ[™ÚXÚÙYÙÜ™Y[—İ\™Ù]
]Z[Ë™Ù]
	Ü™\Ù\™YÜ™Y[•\™Ù]	ÊJHOHÙ[‹œ[–ÉÜ™\Ù\™YÜ™Y[•\™Ù]	×K	ÙÙ[Ü™ÚXWØœ›İÜÙ\—Øš[™[™ÉÊBˆYˆÙ[Ü™ÚXWÜ™XÛÛ[Y[™][Ûœ×Ù˜[Z[WÚY[]JÙ[‹œ[ŠN‚ˆ™XÛÛ[Y[™][Ûœ×Ü˜]Ë™XÛÛ[Y[™][Ûœ×Ü™\ÜYXÛÙWÜ™\Ü
]Z[Ë™Ù]
	ÙÙ[Ü™ÚXT™XÛÛ[Y[™][ÛœÔ™\Ü	ÊKL
ŒL
Bˆ™YY
]Z[Ë™Ù]
	ÙÙ[Ü™ÚXT™XÛÛ[Y[™][ÛœÔ™\]Z\™Y	ÊH\ÈYH[™]Z[Ë™Ù]
	ÙÙ[Ü™ÚXT™XÛÛ[Y[™][ÛœÔ™\ÜÚLM‰ÊHOHÚJ™XÛÛ[Y[™][Ûœ×Ü˜]ÊBˆ[™Ù[Ü™ÚXWÜ™XÛÛ[Y[™][Ûœ×Û]™WÜ\ÜÙY
™XÛÛ[Y[™][Ûœ×Ü™\ÜÙ[‹œ[‹š[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊJK	ÙÙ[Ü™ÚXWÜ™XÛÛ[Y[™][Ûœ×Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆ˜\[—ÜÚ\™YÛ[šÜ×Ù˜[Z[WÚY[]JÙ[‹œ[ŠN‚ˆ˜\[—Ü˜]Ë˜\[—Ü™\ÜYXÛÙWÜ™\Ü
]Z[Ë™Ù]
	Ú˜\[”Ú\™Y[šÜÔ™\Ü	ÊKL
ŒL
Bˆ™YY
]Z[Ë™Ù]
	Ú˜\[”Ú\™Y[šÜÔ™\]Z\™Y	ÊH\ÈYH[™]Z[Ë™Ù]
	Ú˜\[”Ú\™Y[šÜÔ™\ÜÚLM‰ÊHOHÚJ˜\[—Ü˜]ÊBˆ[™˜\[—ÜÚ\™YÛ[šÜ×Û]™WÜ\ÜÙY
˜\[—Ü™\ÜÙ[‹œ[‹š[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊJK	Ú˜\[—ÜÚ\™YÛ[šÜ×Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆ˜\[—Ùš]™WÙ˜[Z[WÚY[]JÙ[‹œ[ŠN‚ˆš]™WÜ˜]Ëš]™WÜ™\ÜYXÛÙWÜ™\Ü
]Z[Ë™Ù]
	Ú˜\[‘š]™T™\Ü	ÊKL
ŒL
Bˆ™YY
]Z[Ë™Ù]
	Ú˜\[‘š]™T™\]Z\™Y	ÊH\ÈYH[™]Z[Ë™Ù]
	Ú˜\[‘š]™T™\ÜÚLM‰ÊHOHÚJš]™WÜ˜]ÊBˆ[™˜\[—Ùš]™WÛ]™WÜ\ÜÙY
š]™WÜ™\ÜÙ[‹œ[‹š[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊJK	Ú˜\[—Ùš]™WØœ›İÜÙ\—Øš[™[™ÉÊBˆ™Yİ[\ŠÙ[‹™\™XİÜHÈ	ÔÑT•‘T—ÕSRS‘ËšœÛÛ‰ËMŠŒL
Bˆ™YY
]Z[Ë™Ù]
	ÜÙ\™\•[Z[™ÉÊHOHœÛÛ‹›ØYÊ
Ù[‹™\™XİÜHÈ	ÔÑT•‘T—ÕSRS‘ËšœÛÛ‰ÊKœ™XYØ]\Ê
JK	ÙÙ[Ü™ÚXWÜÙ\™\—İ[Z[™×Øš[™[™ÉÊBˆYˆÜ™Y[‚ˆ™YY
Ü™Y[—İ[Z[™×ÙšY[Ê]Z[ÊH[™]Z[Ë™Ù]
	Ü™]Z[™YÚ[˜SÜ˜XÛT\ÜÙY	ÊH\ÈYBˆ[™]Z[Ë™Ù]
	İ[œ™[]Yœ›İÜÙ\™[˜ÚX\šÜÑ^Xİ]Y	ÊH\È˜[ÙBˆ[™]Z[Ë™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHš[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊBˆ[™]Z[Ë™Ù]
	ÙÜ™Y[”™\Ü	ÊHOH\˜[\ÖÉÜÜYY˜\ÙM	×Bˆ[™]Z[Ë™Ù]
	ÙÜ™Y[”™\ÜÚLM‰ÊHOHÚJÜYYÜ˜]ÊBˆ[™ÚXÚÙYÙÜ™Y[—İ\™Ù]
]Z[Ë™Ù]
	ÙÜ™Y[•\™Ù]	ÊJHOHÙ[‹œ[–ÉÙÜ™Y[•\™Ù]	×Bˆ[™]Z[Ë™Ù]
	Ü™]Z[™YÛÜ™XTÚ[\”\ÜÙY	ÊH\ÈYH[™]Z[Ë™Ù]
	Ü™]Z[™YXYTÚ[\”\ÜÙY	ÊH\ÈYBˆ[™ÚXÚÙYÚÛÜ™XWİ\™Ù]
]Z[Ë™Ù]
	Ü™\Ù\™YÛÜ™XU\™Ù]	ÊJHOHÙ[‹œ[–ÉÜ™\Ù\™YÛÜ™XU\™Ù]	×Bˆ[™ÚXÚÙYİXYWİ\™Ù]
]Z[Ë™Ù]
	Ü™\Ù\™YXYU\™Ù]	ÊJHOHÙ[‹œ[–ÉÜ™\Ù\™YXYU\™Ù]	×K	ÙÜ™Y[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆ™Yİ[\ŠÙ[‹™\™XİÜHÈ	ÔÑT•‘T—ÕSRS‘ËšœÛÛ‰ËMŠŒL
Bˆ™YY
]Z[Ë™Ù]
	ÜÙ\™\•[Z[™ÉÊHOHœÛÛ‹›ØYÊ
Ù[‹™\™XİÜHÈ	ÔÑT•‘T—ÕSRS‘ËšœÛÛ‰ÊKœ™XYØ]\Ê
JK	ÙÜ™Y[—ÜÙ\™\—İ[Z[™×Øš[™[™ÉÊBˆYˆ]\›ÜN‚ˆ™YY
]\›ÜWİ[Z[™×ÙšY[Ê]Z[ÊH[™]Z[Ë™Ù]
	Ü™]Z[™YÚ[˜SÜ˜XÛT\ÜÙY	ÊH\ÈYBˆ[™]Z[Ë™Ù]
	İ[œ™[]Yœ›İÜÙ\™[˜ÚX\šÜÑ^Xİ]Y	ÊH\È˜[ÙBˆ[™]Z[Ë™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHš[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊBˆ[™]Z[Ë™Ù]
	Ù]\›ÜT™\Ü˜\ÙM	ÊHOH\˜[\ÖÉÜÜYY˜\ÙM	×Bˆ[™]Z[Ë™Ù]
	Ù]\›ÜT™\ÜÚLM‰ÊHOHÚJÜYYÜ˜]ÊBˆ[™ÚXÚÙYÙ]\›ÜWİ\™Ù]
]Z[Ë™Ù]
	Ù]\›ÜU\™Ù]	ÊJHOHÙ[‹œ[–ÉÙ]\›ÜU\™Ù]	×Bˆ[™[
]Z[Ë™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[ˆ
	Ü™]Z[™YÛÜ™XTÚ[\”\ÜÙY	Ë	Ü™]Z[™YXYTÚ[\”\ÜÙY	Ëˆ	Ü™]Z[™YÜ™Y[”Ú[\”\ÜÙY	Ë	Ü™]Z[™YÙ[Ü™ÚXTÚ[\”\ÜÙY	ÊJBˆ[™ÚXÚÙYÙ]\›ÜWÜ™\Ù\™Yİ\™Ù]Ê]Z[ÊHOHÚXÚÙYÙ]\›ÜWÜ™\Ù\™Yİ\™Ù]ÊÙ[‹œ[ŠK	Ù]\›ÜWØœ›İÜÙ\—Øš[™[™ÉÊBˆ™Yİ[\ŠÙ[‹™\™XİÜHÈ	ÔÑT•‘T—ÕSRS‘ËšœÛÛ‰ËMŠŒL
Bˆ™YY
]Z[Ë™Ù]
	ÜÙ\™\•[Z[™ÉÊHOHœÛÛ‹›ØYÊ
Ù[‹™\™XİÜHÈ	ÔÑT•‘T—ÕSRS‘ËšœÛÛ‰ÊKœ™XYØ]\Ê
JK	Ù]\›ÜWÜÙ\™\—İ[Z[™×Øš[™[™ÉÊBˆYˆ˜\[—Ùš]™WÜYÙWÙš[Ù]\›ÜWÚY[]JÙ[‹œ[ŠHÜˆ]\›ÜWÛ[Ù[ÜÙX\˜ÚÚY[]JÙ[‹œ[ŠHÜˆ]\›ÜWÛ[Ù[ÜÙX\˜ÚÜÜYYÚY[]JÙ[‹œ[ŠHÜˆ˜\[—ØÛÛXš[™YÚY[]JÙ[‹œ[ŠHÜˆ˜\[—Û˜][Û˜[ÚY[]JÙ[‹œ[ŠHÜˆ˜\[—Û˜][Û˜[Ú[š]X[ÚY[]JÙ[‹œ[ŠHÜˆØ][Ù×ÚY[]WÚY[]JÙ[‹œ[ŠHÜˆ˜\[—Ùš]™WØÛÛ\]WÚY[]JÙ[‹œ[ŠHÜˆ˜\[—Ùš]™WÜÜYYÚY[]JÙ[‹œ[ŠHÜˆØ][Ù×Ø]ÙÚY[]JÙ[‹œ[ŠHÜˆØ][Ù×Øœ˜[™Û[Ù[ÚY[]JÙ[‹œ[ŠHÜˆØ][Ù×Ü™XÛİ™\WÚY[]JÙ[‹œ[ŠN‚ˆ™YY
˜\[—Ùš]™WÜYÙWÙš[Ù]\›ÜWÛ]™WÙ]šY[˜ÙWÜ\ÜÙY
]Z[ËÙ[‹œ[‹š[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊJK	Ú˜\[—ÜYÙWÙš[Ù]\›ÜWØœ›İÜÙ\—Øš[™[™ÉÊBˆYˆXYN‚ˆ™YY
XYWİ[Z[™×ÙšY[Ê]Z[ÊH[™]Z[Ë™Ù]
	Ü™]Z[™YÚ[˜SÜ˜XÛT\ÜÙY	ÊH\ÈYBˆ[™]Z[Ë™Ù]
	İ[œ™[]Yœ›İÜÙ\™[˜ÚX\šÜÑ^Xİ]Y	ÊH\È˜[ÙBˆ[™]Z[Ë™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHš[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊBˆ[™]Z[Ë™Ù]
	İXYT™\Ü˜\ÙM	ÊHOH\˜[\ÖÉÜÜYY˜\ÙM	×Bˆ[™]Z[Ë™Ù]
	İXYT™\ÜÚLM‰ÊHOHÚJÜYYÜ˜]ÊBˆ[™ÚXÚÙYİXYWİ\™Ù]
]Z[Ë™Ù]
	İXYU\™Ù]	ÊJHOHÙ[‹œ[–ÉİXYU\™Ù]	×Bˆ[™]Z[Ë™Ù]
	Ü™]Z[™YÛÜ™XTÚ[\”\ÜÙY	ÊH\ÈYBˆ[™ÚXÚÙYÚÛÜ™XWİ\™Ù]
]Z[Ë™Ù]
	Ü™\Ù\™YÛÜ™XU\™Ù]	ÊJHOHÙ[‹œ[–ÉÜ™\Ù\™YÛÜ™XU\™Ù]	×K	İXYWØœ›İÜÙ\—Øš[™[™ÉÊBˆ™Yİ[\ŠÙ[‹™\™XİÜHÈ	ÔÑT•‘T—ÕSRS‘ËšœÛÛ‰ËMŠŒL
Bˆ™YY
]Z[Ë™Ù]
	ÜÙ\™\•[Z[™ÉÊHOHœÛÛ‹›ØYÊ
Ù[‹™\™XİÜHÈ	ÔÑT•‘T—ÕSRS‘ËšœÛÛ‰ÊKœ™XYØ]\Ê
JK	İXYWÜÙ\™\—İ[Z[™×Øš[™[™ÉÊBˆYˆÛÜ™XN‚ˆ™YY
ÛÜ™XWİ[Z[™×ÙšY[Ê]Z[ÊH[™]Z[Ë™Ù]
	Ü™]Z[™YÚ[˜SÜ˜XÛT\ÜÙY	ÊH\ÈYBˆ[™]Z[Ë™Ù]
	İ[œ™[]Yœ›İÜÙ\™[˜ÚX\šÜÑ^Xİ]Y	ÊH\È˜[ÙBˆ[™]Z[Ë™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHš[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊBˆ[™]Z[Ë™Ù]
	ÚÛÜ™XT™\Ü˜\ÙM	ÊHOH\˜[\ÖÉÜÜYY˜\ÙM	×Bˆ[™]Z[Ë™Ù]
	ÚÛÜ™XT™\ÜÚLM‰ÊHOHÚJÜYYÜ˜]ÊBˆ[™ÚXÚÙYÚÛÜ™XWİ\™Ù]
]Z[Ë™Ù]
	ÚÛÜ™XU\™Ù]	ÊJHOHÙ[‹œ[–ÉÚÛÜ™XU\™Ù]	×K	ÚÛÜ™XWØœ›İÜÙ\—Øš[™[™ÉÊBˆ™Yİ[\ŠÙ[‹™\™XİÜHÈ	ÔÑT•‘T—ÕSRS‘ËšœÛÛ‰ËMŠŒL
Bˆ™YY
]Z[Ë™Ù]
	ÜÙ\™\•[Z[™ÉÊHOHœÛÛ‹›ØYÊ
Ù[‹™\™XİÜHÈ	ÔÑT•‘T—ÕSRS‘ËšœÛÛ‰ÊKœ™XYØ]\Ê
JK	ÚÛÜ™XWÜÙ\™\—İ[Z[™×Øš[™[™ÉÊBˆYˆØœÙ\™Y‚ˆ™YY
ØœÙ\™Yİ[Z[™×ÙšY[Ê]Z[ÊH[™]Z[Ë™Ù]
	Ü™]Z[™YÚ[˜SÜ˜XÛT\ÜÙY	ÊH\ÈYBˆ[™]Z[Ë™Ù]
	İ[œ™[]Yœ›İÜÙ\™[˜ÚX\šÜÑ^Xİ]Y	ÊH\È˜[ÙKˆ	Ú˜\[—ÛØœÙ\™Yİ[Z[™×Øš[™[™ÉÊBˆYˆİXØÙ\ÜÛÜ‚ˆ™YY
]Z[Ë™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHš[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊBˆ[™]Z[Ë™Ù]
	Ú˜\[‘š]™T™\]Z\™Y	ÊH\ÈYBˆ[™]Z[Ë™Ù]
	Ú˜\[‘š]™T™\Ü	ÊHOH\˜[\ÖÉÜÜYY˜\ÙM	×Bˆ[™]Z[Ë™Ù]
	Ú˜\[‘š]™T™\ÜÚLM‰ÊHOHÚJÜYYÜ˜]ÊBˆ[™˜\[—Ùš]™WÛ]™WÜ\ÜÙY
ÜYYÙ[‹œ[‹š[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊJBˆ[™ÚXÚÙYÙ]\›ÜWİ\™Ù]
]Z[Ë™Ù]
	Ù]\›ÜU\™Ù]	ÊJHOHÙ[‹œ[–ÉÙ]\›ÜU\™Ù]	×Bˆ[™ÚXÚÙYÙ]\›ÜWÜ™\Ù\™Yİ\™Ù]Ê]Z[ÊHOHÚXÚÙYÙ]\›ÜWÜ™\Ù\™Yİ\™Ù]ÊÙ[‹œ[ŠBˆ[™[
]Z[Ë™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[ˆ
	Ü™]Z[™Y]\›ÜTÚ[\”\ÜÙY	Ë	Ü™]Z[™YÛÜ™XTÚ[\”\ÜÙY	Ëˆ	Ü™]Z[™YXYTÚ[\”\ÜÙY	Ë	Ü™]Z[™YÜ™Y[”Ú[\”\ÜÙY	Ë	Ü™]Z[™YÙ[Ü™ÚXTÚ[\”\ÜÙY	ÊJKˆ	Ú˜\[—ÜİXØÙ\ÜÛÜ—Øœ›İÜÙ\—Øš[™[™ÉÊBˆÚ\™YÜ˜]ËÚ\™YYXÛÙWÜ™\Ü
]Z[Ë™Ù]
	Ú˜\[”Ú\™Y[šÜÔ™\Ü	ÊKL
ŒL
Bˆ™YY
]Z[Ë™Ù]
	Ú˜\[”Ú\™Y[šÜÔ™\]Z\™Y	ÊH\ÈYBˆ[™]Z[Ë™Ù]
	Ú˜\[”Ú\™Y[šÜÔ™\ÜÚLM‰ÊHOHÚJÚ\™YÜ˜]ÊBˆ[™˜\[—ÜÚ\™YÛ[šÜ×Û]™WÜ\ÜÙY
Ú\™YÙ[‹œ[‹š[WÜÚJÙ[‹™\™XİÜHÈ	ØXØÙ\[˜ÙKšœÛÛ‰ÊJKˆ	Ú˜\[—ÜİXØÙ\ÜÛÜ—ÜÚ\™YÛ[šÜ×Øš[™[™ÉÊBˆ\ÜÙ\Ù]\›ÜWÜ™\Ù\™Yİ\™Ù]ÊÙ[‹œ[ŠBˆ™Yİ[\ŠÙ[‹™\™XİÜHÈ	ÔÑT•‘T—ÕSRS‘ËšœÛÛ‰ËMˆ
ˆL
Bˆ™YY
]Z[Ë™Ù]
	ÜÙ\™\•[Z[™ÉÊHOHœÛÛ‹›ØYÊ
Ù[‹™\™XİÜHÈ	ÔÑT•‘T—ÕSRS‘ËšœÛÛ‰ÊKœ™XYØ]\Ê
JKˆ	Ú˜\[—ÜÙ\™\—İ[Z[™×Øš[™[™ÉÊBˆYˆ›İØœÙ\™Y[™ÛÙWİ\]JÙ[‹œ[ŠH[™ÛÙWÜØÛÜJÙ[‹œ[ŠH[ˆ
Ô“WĞÒSWĞÓÑWÔĞÓÔKÔ“WÒTS—ÔÕ×ĞÓÑWÔĞÓÔKTS—ÔQÒSUSÓ—ĞÓÑWÔĞÓÔKTS—ÔÕP’SUWĞÓÑWÔĞÓÔJN‚ˆ™YY
\Ú[œİ[˜ÙJ]Z[Ë™Ù]
	ØÜ›PÚ[˜T™\Ü˜\ÙM	ÊKİŠH[™ˆ\Ú[œİ[˜ÙJ]Z[Ë™Ù]
	ØÜ›PÚ[˜T™\ÜÚLM‰ÊKİŠH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÍIË]Z[ÖÉØÜ›PÚ[˜T™\ÜÚLM‰×JK	ØÜ›WØœ›İÜÙ\—Øš[™[™ÉÊBˆÜ›WÜ˜]ËÜ›HHXÛÙWÜ™\Ü
]Z[ÖÉØÜ›PÚ[˜T™\Ü˜\ÙM	×JBˆÜ˜XÛWÜÚHH™^
›İÖÉÜÚLM‰×H›Üˆ›İÈ[ˆÙ[‹œ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×HOH	ØXØÙ\[˜ÙKšœÛÛ‰ÊBˆX[šY™\İÙš[HHÙ[‹™Ù[™\˜][ÛˆÈ	ÑÑS‘TUSÓ‹šœÛÛ‰Âˆ™Yİ[\ŠX[šY™\İÙš[KMˆ
ˆL
BˆX[šY™\İÜ˜]ÈHX[šY™\İÙš[Kœ™XYØ]\Ê
Bˆ™YY
ÚJX[šY™\İÜ˜]ÊHOHÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×K	ØÜ›WÛX[šY™\İØš[™[™ÉÊBˆX[šY™\İHœÛÛ‹›ØYÊX[šY™\İÜ˜]ÊBˆ™YY
Ù]
Ü›JHOHÉİ™\œÚ[Û‰Ë	ÚÚ[™	Ë	ØÛÙTØÛÜIË	Ü™[X\ÙIË	Û›Û˜ÙIË	ØÚXÚÙY]	Ë	ÜšXÚ[™Ô[[YTÚIËˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ë	ÙÙ[™\˜][Û’Y	Ë	ÜÛİ\˜ÙSØœÙ\™Y]	Ë	Ü›İÜÉË	ÛÜ˜XÛTÚLM‰Ë	Ü\ÜÙY	Ëˆ	ÛX[šY™\İ[\”\ÜÙY	Ë	ÛZY]Ø\™P›İ[™\T\ÜÙY	Ë	İ[˜]]Üš^™Yİ]\ÉË	İ[˜]]Üš^™YÛÛ[\RœÛÛ‰Ëˆ	İ[˜]]Üš^™Y›ÙR\Ğ]]™\]Z\™Y	Ë	İ[˜]]Üš^™YÙ]ÛÛÚÚYPXœÙ[	Ëˆ	İ[œÚYÛ™YXØÙ\ÜÑ[šYY	Ë	Ü›ÙXİ[Û“]]][ÛœÉË	Ù\™Xİİ\Y\”™\]Y\İÉË	ÜÚYÛ™Y[”™\]Y\İÉßH[™ˆ[ŠÜ›WÜ˜]ÊHHMˆ
ˆL[™ÚJÜ›WÜ˜]ÊHOH]Z[ÖÉØÜ›PÚ[˜T™\ÜÚLM‰×H[™ˆ\JÜ›K™Ù]
	İ™\œÚ[Û‰ÊJH\È[[™Ü›VÉİ™\œÚ[Û‰×HOHH[™Ü›K™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜KXÜ›K[Ü\˜][ÛœË\›ÛÙ‹]ŒIÈ[™ˆÜ›K™Ù]
	ØÛÙTØÛÜIÊHOHÛÙWÜØÛÜJÙ[‹œ[ŠH[™Ü›K™Ù]
	Ü™[X\ÙIÊHOHÙ[‹œ[–ÉÜ[[YTÚI×H[™ˆÜ›K™Ù]
	Û›Û˜ÙIÊHOHÙ[‹œ[–ÉÛ›Û˜ÙI×H[™Ü›K™Ù]
	ÜšXÚ[™Ô[[YTÚIÊHOHÙ[‹œ[–ÉÜšXÚ[™Ô[[YTÚI×H[™ˆÜ›K™Ù]
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÊHOHÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×H[™ˆÜ›K™Ù]
	ÙÙ[™\˜][Û’Y	ÊHOHÙ[‹œ[–ÉÙÙ[™\˜][Û’Y	×HOHX[šY™\İ™Ù]
	ÙÙ[™\˜][Û’Y	ÊH[™ˆÜ›K™Ù]
	ÜÛİ\˜ÙSØœÙ\™Y]	ÊHOHX[šY™\İ™Ù]
	ÜÛİ\˜ÙIËßJK™Ù]
	ÜÛİ\˜ÙSØœÙ\™Y]	ÊHOBˆÙ[‹œ[–ÉÜ™]š[İ\ĞXØÙ\Yİ]I×VÉØİ\œ™[	×VÉÜÛİ\˜ÙSØœÙ\™Y]	×H[™ˆ\JÜ›K™Ù]
	Ü›İÜÉÊJH\È[[™Ü›VÉÜ›İÜÉ×Hˆ[™Ü›VÉÜ›İÜÉ×HOHX[šY™\İ™Ù]
	Ü›İÜÉÊH[™ˆÜ›K™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHÜ˜XÛWÜÚH[™ˆ\Ú[œİ[˜ÙJÜ›K™Ù]
	ØÚXÚÙY]	ÊKİŠH[™ˆ™K™[X]Ú
‰×ÍKWW——
Î——ÌKŸJOÖ‰ËÜ›VÉØÚXÚÙY]	×JH[™ˆ[
Ü›K™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[ˆ
	Ü\ÜÙY	Ë	ÛX[šY™\İ[\”\ÜÙY	Ë	ÛZY]Ø\™P›İ[™\T\ÜÙY	Ëˆ	İ[˜]]Üš^™YÛÛ[\RœÛÛ‰Ë	İ[˜]]Üš^™Y›ÙR\Ğ]]™\]Z\™Y	Ë	İ[˜]]Üš^™YÙ]ÛÛÚÚYPXœÙ[	Ë	İ[œÚYÛ™YXØÙ\ÜÑ[šYY	ÊJH[™ˆ\JÜ›K™Ù]
	İ[˜]]Üš^™Yİ]\ÉÊJH\È[[™Ü›VÉİ[˜]]Üš^™Yİ]\É×HOHH[™ˆ[
\JÜ›K™Ù]
Ù^JJH\È[[™Ü›VÚÙ^WHOH›ÜˆÙ^H[‚ˆ
	Ü›ÙXİ[Û“]]][ÛœÉË	Ù\™Xİİ\Y\”™\]Y\İÉË	ÜÚYÛ™Y[”™\]Y\İÉÊJK	ØÜ›WØœ›İÜÙ\—Øš[™[™ÉÊBˆYˆ›İİXØÙ\ÜÛÜˆ[™ÛÙWİ\]JÙ[‹œ[ŠH[™ÛÙWÜØÛÜJÙ[‹œ[ŠH[ˆ
Ô“WÒTS—ÔÕ×ĞÓÑWÔĞÓÔKTS—ÔQÒSUSÓ—ĞÓÑWÔĞÓÔKTS—ÔÕP’SUWĞÓÑWÔĞÓÔJN‚ˆÜ˜XÛWÜÚHH™^
›İÖÉÜÚLM‰×H›Üˆ›İÈ[ˆÙ[‹œ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×HOH	ØXØÙ\[˜ÙKšœÛÛ‰ÊBˆ™YY
\Ú[œİ[˜ÙJ]Z[Ë™Ù]
	Ú˜\[”İÔ™]T™\Ü˜\ÙM	ÊKİŠH[™ˆ\Ú[œİ[˜ÙJ]Z[Ë™Ù]
	Ú˜\[”İÔ™]T™\ÜÚLM‰ÊKİŠH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÍIË]Z[ÖÉÚ˜\[”İÔ™]T™\ÜÚLM‰×JK	Ú˜\[—Üİ×Ü™]WØš[™[™ÉÊBˆ™]WÜ˜]Ë™]HHXÛÙWÜ™\Ü
]Z[ÖÉÚ˜\[”İÔ™]T™\Ü˜\ÙM	×JBˆ™YY
[Š™]WÜ˜]ÊHHÌˆ
ˆL[™ÚJ™]WÜ˜]ÊHOH]Z[ÖÉÚ˜\[”İÔ™]T™\ÜÚLM‰×H[™ˆÙ]
™]JHOHÉİ™\œÚ[Û‰Ë	ÚÚ[™	Ë	ØÛÙTØÛÜIË	Ü™[X\ÙIË	Û›Û˜ÙIË	ØÚXÚÙY]	Ë	ÛÜ˜XÛTÚLM‰Ëˆ	Ùš^\™P˜\ÙM	Ë	Ùš^\™TÚLM‰Ë	Ü\ÜÙY	Ë	Ù\™Xİİ\Y\”™\]Y\İÉË	Ü›ÙXİ[Û“]]][ÛœÉßH[™ˆ\J™]K™Ù]
	İ™\œÚ[Û‰ÊJH\È[[™™]VÉİ™\œÚ[Û‰×HOHH[™ˆ™]K™Ù]
	ÚÚ[™	ÊHOH	Ú˜\[‹\İË\™]K\›ÛÙ‹]ŒIÈ[™ˆ™]K™Ù]
	ØÛÙTØÛÜIÊHOHÛÙWÜØÛÜJÙ[‹œ[ŠH[™ˆ™]K™Ù]
	Ü™[X\ÙIÊHOHÙ[‹œ[–ÉÜ[[YTÚI×H[™™]K™Ù]
	Û›Û˜ÙIÊHOHÙ[‹œ[–ÉÛ›Û˜ÙI×H[™ˆ™]K™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHÜ˜XÛWÜÚH[™™]K™Ù]
	Ü\ÜÙY	ÊH\ÈYH[™ˆ[
\J™]K™Ù]
Ù^JJH\È[[™™]VÚÙ^WHOH›ÜˆÙ^H[‚ˆ
	Ù\™Xİİ\Y\”™\]Y\İÉË	Ü›ÙXİ[Û“]]][ÛœÉÊJH[™ˆ\Ú[œİ[˜ÙJ™]K™Ù]
	ØÚXÚÙY]	ÊKİŠH[™ˆ™K™[X]Ú
‰×ÍKWW———ÌßV‰Ë™]VÉØÚXÚÙY]	×JH[™ˆ\Ú[œİ[˜ÙJ™]K™Ù]
	Ùš^\™TÚLM‰ÊKİŠH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÍIË™]VÉÙš^\™TÚLM‰×JK	Ú˜\[—Üİ×Ü™]WØš[™[™ÉÊBˆN‚ˆ[Y\İ[\H]][YK™]][YK™œ›ÛZ\ÛÙ›Ü›X]
™]VÉØÚXÚÙY]	×Kœ™\XÙJ	Ö‰Ë	ÊÌŒ	ÊJBˆ™YY
[Y\İ[\š\ÛÙ›Ü›X]
[Y\ÜXÏIÛZ[\ÙXÛÛ™ÉÊKœ™\XÙJ	ÊÌŒ	Ë	Ö‰ÊHOH™]VÉØÚXÚÙY]	×Kˆ	Ú˜\[—Üİ×Ü™]WÙ]IÊBˆ^Ù\
˜[YQ\œ›Ü‹\Q\œ›ÜŠN‚ˆ™YY
˜[ÙK	Ú˜\[—Üİ×Ü™]WÙ]IÊBˆš^\™WÜ˜]Ëš^\™HHXÛÙWÜ™\Ü
™]K™Ù]
	Ùš^\™P˜\ÙM	ÊJBˆ™YY
[Šš^\™WÜ˜]ÊHHMˆ
ˆL[™ÚJš^\™WÜ˜]ÊHOH™]VÉÙš^\™TÚLM‰×H[™ˆ˜\[—Üİ×Ü™]WÙš^\™WÜ\ÜÙY
š^\™Kˆ™XÛİ™\WÜ™\]Z\™Y\Ù[‹œ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHTS—ÕRWÔÕ×Ô‘URS‘QÜ‚ˆÛÛÚÚYWÛ›İXÙWØš[™[™×Ü™XYJ
H[™Ù[‹œ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÓÓÒÒQWÓ“ÕPÑWÔ‘URS‘QÜ‚ˆ[Y\šX×ØÛİ[İZWØš[™[™×Ü™XYJ
H[™Ù[‹œ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOH•SQT’P×ĞÓÕS•ÕRWÔ‘URS‘QÜ‚ˆİšXİÛ[Y\šX×ØÛİ[İZWØš[™[™×Ü™XYJ
H[™Ù[‹œ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÕ’PÕÓ•SQT’P×ĞÓÕS•ÕRWÔ‘URS‘QÜ‚ˆ˜\[—ÜØ[˜İ[Ûœ×İZWØš[™[™×Ü™XYJ
H[™Ù[‹œ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHTS—ÔĞSÕSÓ”×ÕRWÔ‘URS‘QÜ‚ˆÙ[Xİ[Û—ØÚ]WÜÚ\š[™×Øš[™[™×Ü™XYJ
H[™Ù[‹œ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÑSPÕSÓ—ĞÒUWÔÒT’S‘×Ô‘URS‘QÜ‚ˆ˜\[—ÛZ[šWÜ™[]YØÛİ[Øš[™[™×Ü™XYJ
H[™Ù[‹œ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHTS—ÓRS’WÔ‘SUQĞÓÕS•Ô‘URS‘QÜ‚ˆÙ[Xİ[Û—ÜÛØÚX[Ü™]šY]×Øš[™[™×Ü™XYJ
H[™Ù[‹œ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÑSPÕSÓ—ÔÓĞÒPSÔ‘U’QU×Ô‘URS‘QÜ‚ˆÙ[Xİ[Û—ÜÚ\š[™×ØÛÛ\]Xš[]WØš[™[™×Ü™XYJ
H[™Ù[‹œ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÑSPÕSÓ—ÔÒT’S‘×ĞÓÓTUP’SUWÔ‘URS‘QÜ‚ˆÙ[Xİ[Û—İ\ØXš[]WØš[™[™×Ü™XYJ
H[™Ù[‹œ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÑSPÕSÓ—ÕTĞP’SUWÔ‘URS‘QÜ‚ˆÙ[Xİ[Û—Ù[WÚY[]JÙ[‹œ[ŠHÜˆ˜\[—ØÚ\ÜÚ\×Ü™[XXš[]WÙ˜[Z[WÚY[]JÙ[‹œ[ŠHÜ‚ˆÚ\š[™×Ü™\İÜ˜][Û—Øš[™[™×Ü™XYJ
H[™Ù[‹œ[‹™Ù]
	Ü™]Z[™Y[[YIÊHOHÒT’S‘×Ô‘TÕÔUSÓ—Ô‘URS‘Q
K	Ú˜\[—Üİ×Ü™]WÙš^\™IÊBˆYˆÛÙWİ\]JÙ[‹œ[ŠH[™ÛÙWÜØÛÜJÙ[‹œ[ŠHOHÕ×ĞÓÑWÔĞÓÔN‚ˆ™YY
\Ú[œİ[˜ÙJ]Z[Ë™Ù]
	ÜİÔ™\Ü˜\ÙM	ÊKİŠH[™ˆ\Ú[œİ[˜ÙJ]Z[Ë™Ù]
	ÜİÔ™\ÜÚLM‰ÊKİŠH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÍIË]Z[ÖÉÜİÔ™\ÜÚLM‰×JK	Üİ×Øœ›İÜÙ\—Øš[™[™ÉÊBˆİ×Ü˜]ËİÈHXÛÙWÜ™\Ü
]Z[ÖÉÜİÔ™\Ü˜\ÙM	×JBˆÜ˜XÛWÜÚHH™^
›İÖÉÜÚLM‰×H›Üˆ›İÈ[ˆÙ[‹œ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×HOH	ØXØÙ\[˜ÙKšœÛÛ‰ÊBˆ™YY
[Šİ×Ü˜]ÊHHL
ˆL[™ÚJİ×Ü˜]ÊHOH]Z[ÖÉÜİÔ™\ÜÚLM‰×H[™ˆİË™Ù]
	İ™\œÚ[Û‰ÊHOHH[™İË™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜K\İËXœ›İÜÙ\‹]ŒIÈ[™ˆİË™Ù]
	ØÛÙTØÛÜIÊHOHÕ×ĞÓÑWÔĞÓÔH[™ˆİË™Ù]
	Ü™[X\ÙIÊHOHÙ[‹œ[–ÉÜ[[YTÚI×H[™İË™Ù]
	Û›Û˜ÙIÊHOHÙ[‹œ[–ÉÛ›Û˜ÙI×H[™ˆİË™Ù]
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÊHOHÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×H[™ˆİË™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHÜ˜XÛWÜÚH[™İË™Ù]
	Ü\ÜÙY	ÊH\ÈYH[™ˆİË™Ù]
	ØÚ[˜TİÔ\ÜÙY	ÊH\ÈYH[™İË™Ù]
	Ü™XYÛ›Pœ›İÜÙ\‘™[˜ÙIÊH\ÈYH[™ˆ[
\JİË™Ù]
Ù^JJH\È[[™İÖÚÙ^WHOH›ÜˆÙ^H[‚ˆ
	Ü›ÙXİ[Û“]]][ÛœÉË	Ù\™Xİİ\Y\”™\]Y\İÉË	Ù^XÚ]˜\[\T™\]Y\İÉË	Ú˜\[•ZS˜]šYØ][ÛœÉÊJKˆ	Üİ×Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆÛÙWİ\]JÙ[‹œ[ŠH[™ÛÙWÜØÛÜJÙ[‹œ[ŠHOHÕ×ÒTS—ĞÓÑWÔĞÓÔN‚ˆ™YY
\Ú[œİ[˜ÙJ]Z[Ë™Ù]
	ÜİÒ˜\[”™\Ü˜\ÙM	ÊKİŠH[™ˆ\Ú[œİ[˜ÙJ]Z[Ë™Ù]
	ÜİÒ˜\[”™\ÜÚLM‰ÊKİŠH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÍIË]Z[ÖÉÜİÒ˜\[”™\ÜÚLM‰×JK	Üİ×Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆİ×Ü˜]ËİÈHXÛÙWÜ™\Ü
]Z[ÖÉÜİÒ˜\[”™\Ü˜\ÙM	×JBˆÜ˜XÛWÜÚHH™^
›İÖÉÜÚLM‰×H›Üˆ›İÈ[ˆÙ[‹œ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×HOH	ØXØÙ\[˜ÙKšœÛÛ‰ÊBˆ™YY
ÚJİ×Ü˜]ÊHOH]Z[ÖÉÜİÒ˜\[”™\ÜÚLM‰×H[™ˆİË™Ù]
	İ™\œÚ[Û‰ÊHOHH[™İË™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜K\İËZ˜\[‹Xœ›İÜÙ\‹]ŒIÈ[™ˆİË™Ù]
	Ü™[X\ÙIÊHOHÙ[‹œ[–ÉÜ[[YTÚI×H[™İË™Ù]
	Û›Û˜ÙIÊHOHÙ[‹œ[–ÉÛ›Û˜ÙI×H[™ˆİË™Ù]
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÊHOHÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×H[™ˆİË™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHÜ˜XÛWÜÚH[™ˆ[
İË™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[ˆ
	Ü\ÜÙY	Ë	ØÚ[˜TİÔ\ÜÙY	Ë	Ú˜\[‘œ™\Ú™\ÜÔ\ÜÙY	Ëˆ	Ú˜\[”İÙ\\T\ÜÙY	Ë	Ú˜\[•ZT\ÜÙY	ÊJKˆ	Üİ×Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆZ[šWÜ™[]YØÛİ[‚ˆÈÛ›HH™]È™\]Y\İY›İ]H\È]™Kˆ^XİÛİ\˜ÙH[™[™]Z[™YˆÈÙ™›[™H™Z]š[Üˆ›ÛÙœÈ™[XZ[ˆX[™]ÜH[ˆH™\šYšYY[XYÙK‚ˆÜ˜XÛWÜÚHH™^
›İÖÉÜÚLM‰×H›Üˆ›İÈ[ˆÙ[‹œ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×HOH	ØXØÙ\[˜ÙKšœÛÛ‰ÊBˆ™YY
ÛÙWİ\]JÙ[‹œ[ŠH[™ØœÙ\™Y[™ˆÜYY™Ù]
	ØÛÙTØÛÜIÊHOHÛÙWÜØÛÜJÙ[‹œ[ŠH[™ˆÜYY™Ù]
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÊHOHÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×H[™ˆÜYY™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHÜ˜XÛWÜÚH[™]Z[Ë™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHÜ˜XÛWÜÚH[™ˆ]Z[Ë™Ù]
	Ú˜\[”™\Ü˜\ÙM	ÊHOH˜\ÙM˜[˜ÛÙJÜYYÜ˜]ÊK™XÛÙJ
H[™ˆ]Z[Ë™Ù]
	Ú˜\[”™\ÜÚLM‰ÊHOHÚJÜYYÜ˜]ÊH[™ˆ˜\[—ÛZ[šWÜ™[]YØÛİ[Û]™WØXØÙ\[˜ÙWÜ\ÜÙY
ÜYY
K	Ú˜\[—ÛZ[šWÜ™[]YØÛİ[Û]™WØš[™[™ÉÊBˆ[XYÙWÙ\ØÜš\ÜˆH™^
›İÈ›Üˆ›İÈ[ˆÙ[‹œ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×HOH	Ú[XYÙK\™XÙZ\šœÛÛ‰ÊBˆ™Yİ[\ŠÙ[‹™\™XİÜHÈ	Ú[XYÙK\™XÙZ\šœÛÛ‰ËMˆ
ˆL
Bˆ[XYÙWÜ˜]ÈH
Ù[‹™\™XİÜHÈ	Ú[XYÙK\™XÙZ\šœÛÛ‰ÊKœ™XYØ]\Ê
Bˆ™YY
[Š[XYÙWÜ˜]ÊHOH[XYÙWÙ\ØÜš\Ü–ÉØ]\É×H[™ÚJ[XYÙWÜ˜]ÊHOH[XYÙWÙ\ØÜš\Ü–ÉÜÚLM‰×Kˆ	ØÛÙWÚ[XYÙWÜ™XÙZ\Ú\Ú	ÊBˆ[XYÙHHœÛÛ‹›ØYÊ[XYÙWÜ˜]ÊBˆ™YY
˜\[—ÛZ[šWÜ™[]YØÛİ[ÜÛİ\˜ÙWÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	Ú˜\[“Z[šT™[]YÛİ[™]šY]ÙYÛİ\˜ÙIÊK[XYÙJH[™ˆ˜\[—ÛZ[šWÜ™[]YØÛİ[Ùš^\™WÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	Ú˜\[“Z[šT™[]YÛİ[š^\™\ÉÊK[XYÙJH[™ˆ[
[XYÙK™Ù]
Ù^JHOHÙ[‹œ[‹™Ù]
Ù^JH›ÜˆÙ^H[‚ˆ
	Ü[[YTÚIË	Ü[[YU™YIË	Ü[[YQY™”ÚLM‰Ë	Ü™]Z[™Y[[YIË	ØÛİ[XØÙ\[˜ÙIË	ØXØÙ\[˜ÙTÛXŞIÊJKˆ	Ú˜\[—ÛZ[šWÜ™[]YØÛİ[Ùš^\™WØš[™[™ÉÊBˆYˆÛØÚX[Ü™]šY]Î‚ˆÈH[˜Ú[™ÙYRS’H]™H›ÛÙˆ\È[[YKÛ›Û˜ÙKÛÜ˜XÛH›İ[™‚ˆÈœ™\ÚÛØÚX[ØÛ\›Ø\™[™™]Z[™Yš^\™\È\™HÙX[Y[ˆ\È[XYÙK‚ˆÜ˜XÛWÜÚHH™^
›İÖÉÜÚLM‰×H›Üˆ›İÈ[ˆÙ[‹œ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×HOH	ØXØÙ\[˜ÙKšœÛÛ‰ÊBˆ™YY
ÛÙWİ\]JÙ[‹œ[ŠH[™ØœÙ\™Y[™ˆÜYY™Ù]
	ØÛÙTØÛÜIÊHOHÛÙWÜØÛÜJÙ[‹œ[ŠH[™ˆÜYY™Ù]
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÊHOHÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×H[™ˆÜYY™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHÜ˜XÛWÜÚH[™]Z[Ë™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHÜ˜XÛWÜÚH[™ˆ]Z[Ë™Ù]
	Ú˜\[”™\Ü˜\ÙM	ÊHOH˜\ÙM˜[˜ÛÙJÜYYÜ˜]ÊK™XÛÙJ
H[™ˆ]Z[Ë™Ù]
	Ú˜\[”™\ÜÚLM‰ÊHOHÚJÜYYÜ˜]ÊH[™ˆ˜\[—ÛZ[šWÜ™[]YØÛİ[Û]™WØXØÙ\[˜ÙWÜ\ÜÙY
ÜYY
K	ÜÙ[Xİ[Û—ÜÛØÚX[Ü™]šY]×Û]™WØš[™[™ÉÊBˆ[XYÙWÙ\ØÜš\ÜˆH™^
›İÈ›Üˆ›İÈ[ˆÙ[‹œ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×HOH	Ú[XYÙK\™XÙZ\šœÛÛ‰ÊBˆ™Yİ[\ŠÙ[‹™\™XİÜHÈ	Ú[XYÙK\™XÙZ\šœÛÛ‰ËMˆ
ˆL
Bˆ[XYÙWÜ˜]ÈH
Ù[‹™\™XİÜHÈ	Ú[XYÙK\™XÙZ\šœÛÛ‰ÊKœ™XYØ]\Ê
Bˆ™YY
[Š[XYÙWÜ˜]ÊHOH[XYÙWÙ\ØÜš\Ü–ÉØ]\É×H[™ÚJ[XYÙWÜ˜]ÊHOH[XYÙWÙ\ØÜš\Ü–ÉÜÚLM‰×Kˆ	ØÛÙWÚ[XYÙWÜ™XÙZ\Ú\Ú	ÊBˆ[XYÙHHœÛÛ‹›ØYÊ[XYÙWÜ˜]ÊBˆ™YY
Ù[Xİ[Û—ÜÛØÚX[Ü™]šY]×Ù˜[Z[WÜÛİ\˜ÙWÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	ÜÙ[Xİ[Û”ÛØÚX[™]šY]Ô™]šY]ÙYÛİ\˜ÙIÊK[XYÙJH[™ˆÙ[Xİ[Û—ÜÛØÚX[Ü™]šY]×Ùš^\™WÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	ÜÙ[Xİ[Û”ÛØÚX[™]šY]Ñš^\™\ÉÊK[XYÙJH[™ˆ[
[XYÙK™Ù]
Ù^JHOHÙ[‹œ[‹™Ù]
Ù^JH›ÜˆÙ^H[‚ˆ
	Ü[[YTÚIË	Ü[[YU™YIË	Ü[[YQY™”ÚLM‰Ë	Ü™]Z[™Y[[YIË	ØÛİ[XØÙ\[˜ÙIË	ØXØÙ\[˜ÙTÛXŞIÊJKˆ	ÜÙ[Xİ[Û—ÜÛØÚX[Ü™]šY]×Ùš^\™WØš[™[™ÉÊBˆYˆÙ[Xİ[Û—İ\ØXš[]WÚY[]JÙ[‹œ[ŠHÜˆÙ[Xİ[Û—Ù[WÚY[]JÙ[‹œ[ŠHÜˆ˜\[—ØÚ\ÜÚ\×Ü™[XXš[]WÙ˜[Z[WÚY[]JÙ[‹œ[ŠN‚ˆ\ØXš[]WÜ˜]Ë\ØXš[]HHXÛÙWÜ™\Ü
]Z[Ë™Ù]
	ÜÙ[Xİ[Û•\ØXš[]T™\Ü˜\ÙM	ÊK
ˆL
Bˆ™YY
ÚJ\ØXš[]WÜ˜]ÊHOH]Z[Ë™Ù]
	ÜÙ[Xİ[Û•\ØXš[]T™\ÜÚLM‰ÊH[™ˆÙ[Xİ[Û—İ\ØXš[]WÛ]™WØXØÙ\[˜ÙWÜ\ÜÙY
\ØXš[]KÂˆ	Ü[[YTÚIÎˆÙ[‹œ[–ÉÜ[[YTÚI×K	Û›Û˜ÙTÚLM‰ÎˆÚJÙ[‹œ[–ÉÛ›Û˜ÙI×K™[˜ÛÙJ
JKˆ	ÛÜ˜XÛTÚLM‰ÎˆÜ˜XÛWÜÚK	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÎˆÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×_JKˆ	ÜÙ[Xİ[Û—İ\ØXš[]WÛ]™WØš[™[™ÉÊBˆYˆ˜\[—ØÚ\ÜÚ\×Ü™[XXš[]WÙ˜[Z[WÚY[]JÙ[‹œ[ŠN‚ˆÚ\ÜÚ\×Ü˜]ËÚ\ÜÚ\ÈHXÛÙWÜ™\Ü
]Z[Ë™Ù]
	Ú˜\[Ú\ÜÚ\Ô™[XXš[]T™\Ü˜\ÙM	ÊK
ˆL
Bˆ™YY
ÚJÚ\ÜÚ\×Ü˜]ÊHOH]Z[Ë™Ù]
	Ú˜\[Ú\ÜÚ\Ô™[XXš[]T™\ÜÚLM‰ÊH[™ˆ˜\[—ØÚ\ÜÚ\×Ü™[XXš[]WÛ]™WØXØÙ\[˜ÙWÜ\ÜÙY
Ú\ÜÚ\ËÂˆ	Ü[[YTÚIÎˆÙ[‹œ[–ÉÜ[[YTÚI×K	Û›Û˜ÙTÚLM‰ÎˆÚJÙ[‹œ[–ÉÛ›Û˜ÙI×K™[˜ÛÙJ
JKˆ	ÛÜ˜XÛTÚLM‰ÎˆÜ˜XÛWÜÚK	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÎˆÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×_JKˆ	Ú˜\[—ØÚ\ÜÚ\×Ü™[XXš[]WÛ]™WØš[™[™ÉÊBˆYˆ›İİXØÙ\ÜÛÜˆ[™›İZ[šWÜ™[]YØÛİ[[™›İÛØÚX[Ü™]šY]È[™ÛÙWİ\]JÙ[‹œ[ŠH[™ÛÙWÜØÛÜJÙ[‹œ[ŠH[ˆ
TS—ĞÓÑWÔĞÓÔKTS—ĞÓÓTUSÓ—ĞÓÑWÔĞÓÔKTS—ĞÓÓTUSÓ—ÕŒ—ĞÓÑWÔĞÓÔKTS—ÕTĞP’SUWĞÓÑWÔĞÓÔKTS—ÔQÒSUSÓ—ĞÓÑWÔĞÓÔKTS—ÔÕP’SUWĞÓÑWÔĞÓÔJN‚ˆÈ\ÈÙ\ÜÚ[Û‰ÜÈ›Û˜ÙH[™H]™Hœ›İÜÙ\ˆXY[™HX›İ™Hš[™ˆÈœ™\Ú™\ÜÈÚ]İ]\Üİ[Z[™ÈH[›™\ˆ[™ÜİÛØÚÜÈ\™H\]X[‚ˆ™YY
\Ú[œİ[˜ÙJ]Z[Ë™Ù]
	Ú˜\[”™\Ü˜\ÙM	ÊKİŠH[™ˆ\Ú[œİ[˜ÙJ]Z[Ë™Ù]
	Ú˜\[”™\ÜÚLM‰ÊKİŠH[™ˆ™K™[X]Ú
‰ÖØKYŒNW^ÍIË]Z[ÖÉÚ˜\[”™\ÜÚLM‰×JK	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆ˜\[—Ü˜]Ë˜\[ˆHXÛÙWÜ™\Ü
]Z[ÖÉÚ˜\[”™\Ü˜\ÙM	×JBˆÜ˜XÛWÜÚHH™^
›İÖÉÜÚLM‰×H›Üˆ›İÈ[ˆÙ[‹œ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×HOH	ØXØÙ\[˜ÙKšœÛÛ‰ÊBˆ™YY
[Š˜\[—Ü˜]ÊHH
TS—Ğ”“ÕÔÑT—Ô‘TÔ•Ğ–UTÈYˆØœÙ\™Y[ÙHL
ˆL
H[™ˆÚJ˜\[—Ü˜]ÊHOH]Z[ÖÉÚ˜\[”™\ÜÚLM‰×H[™ˆ\J˜\[‹™Ù]
	İ™\œÚ[Û‰ÊJH\È[[™˜\[–Éİ™\œÚ[Û‰×HOHH[™˜\[‹™Ù]
	ÚÚ[™	ÊHOH	ØØ][ÙËZ˜\[‹Xœ›İÜÙ\‹]ŒIÈ[™ˆ˜\[‹™Ù]
	ØÛÙTØÛÜIÊHOHÛÙWÜØÛÜJÙ[‹œ[ŠH[™ˆ˜\[‹™Ù]
	Ü™[X\ÙIÊHOHÙ[‹œ[–ÉÜ[[YTÚI×H[™˜\[‹™Ù]
	Û›Û˜ÙIÊHOHÙ[‹œ[–ÉÛ›Û˜ÙI×H[™ˆ˜\[‹™Ù]
	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÊHOHÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×H[™ˆ˜\[‹™Ù]
	ÛÜ˜XÛTÚLM‰ÊHOHÜ˜XÛWÜÚH[™ˆ[
˜\[‹™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[ˆ
	Ü\ÜÙY	Ë	Ú˜\[‘œ™\Ú™\ÜÔ\ÜÙY	Ë	Ú˜\[”İÙ\\T\ÜÙY	Ëˆ	Ú˜\[•ZT\ÜÙY	Ë	Ú˜\[•š\ÚXš[]T\ÜÙY	Ë	Ü™XYÛ›Pœ›İÜÙ\‘™[˜ÙIÊJH[™ˆ[
\J˜\[‹™Ù]
Ù^JJH\È[[™˜\[–ÚÙ^WHOH›ÜˆÙ^H[‚ˆ
	Ü›ÙXİ[Û“]]][ÛœÉË	Ù\™Xİİ\Y\\T™\]Y\İÉÊJK	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆØœÙ\™Y‚ˆ™YY
˜\[—Ü˜]ÈOHÜYYÜ˜]È[™ØœÙ\™Yİ[Z[™×ÙšY[Ê˜\[ŠK	Ú˜\[—ÛØœÙ\™Yİ[Z[™×Øš[™[™ÉÊBˆYˆÛÙWÜØÛÜJÙ[‹œ[ŠH[ˆ
TS—ĞÓÓTUSÓ—ĞÓÑWÔĞÓÔKTS—ĞÓÓTUSÓ—ÕŒ—ĞÓÑWÔĞÓÔKTS—ÕTĞP’SUWĞÓÑWÔĞÓÔKTS—ÔQÒSUSÓ—ĞÓÑWÔĞÓÔKTS—ÔÕP’SUWĞÓÑWÔĞÓÔJN‚ˆ™YY
[
˜\[‹™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[ˆ
	Ú˜\[”]›ÛİÙ\•ZT\ÜÙY	Ë	Ú˜\[‘]Z[İÙ\’[œ]\ÜÙY	Ëˆ	Ú˜\[‘[]™\™YØ[İ[][Û”\ÜÙY	ÊJH[™ˆ\J˜\[‹™Ù]
	Ú˜\[”™]šY]ĞØ[İ[][Û”™\]Y\İÉÊJH\È[[™ˆHH˜\[–ÉÚ˜\[”™]šY]ĞØ[İ[][Û”™\]Y\İÉ×HH‹	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆÛÙWÜØÛÜJÙ[‹œ[ŠHOHTS—ÕTĞP’SUWĞÓÑWÔĞÓÔN‚ˆ™YY
[
˜\[‹™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[ˆ
	Ú˜\[œ˜[™\™XİÜT\ÜÙY	Ë	Ú˜\[‘[YÙ\Ô\ÜÙY	Ëˆ	Ú˜\[’Û›İÛ”İÙ\“Ü™\”\ÜÙY	Ë	Ú˜\[•™ZXÛTÛXŞT\ÜÙY	Ë	Ú˜\[”]ZY]Ø][ÙÔ\ÜÙY	ÊJK	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆÛÙWÜØÛÜJÙ[‹œ[ŠH[ˆ
TS—ÔQÒSUSÓ—ĞÓÑWÔĞÓÔKTS—ÔÕP’SUWĞÓÑWÔĞÓÔJN‚ˆ™YY
[
˜\[‹™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[ˆ
	Ú˜\[‘[YÙ\Ô\ÜÙY	Ë	Ú˜\[”YÚ[˜][ÛŒ\ÜÙY	Ë	Ú˜\[Ø][ÙÕØ\›š[™Ô™[[İ™Y\ÜÙY	ÊJKˆ	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆÛÙWÜØÛÜJÙ[‹œ[ŠHOHTS—ÔÕP’SUWĞÓÑWÔĞÓÔN‚ˆ™YY
	Ú˜\[“[Y\šXÓX™[Û›T™\]Z\™Y	È›İ[ˆ˜\[ˆÜˆ˜\[–ÉÚ˜\[“[Y\šXÓX™[Û›T™\]Z\™Y	×H\È˜[ÙKˆ	Ú˜\[—Û[Y\šX×ÛX™[ÛÛ›WØš[™[™ÉÊBˆ™YY
˜\[—ÜØ[˜İ[Ûœ×İZWÜ™\ÜØš[™[™×Ü\ÜÙY
˜\[‹˜[ÙJK	Ú˜\[—ÜØ[˜İ[Ûœ×İZWØš[™[™ÉÊBˆYˆÛÙWÜØÛÜJÙ[‹œ[ŠHOHTS—ÔÕP’SUWĞÓÑWÔĞÓÔN‚ˆ™YY
[
˜\[‹™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[ˆ
	Ú˜\[“[Ù[Ù[Xİ[Û”\ÜÙY	Ë	Ú˜\[ÛÛXš[™Yš[\œÔ\ÜÙY	Ëˆ	Ú˜\[”™[]YØ\™Ô\ÜÙY	Ë	Ú˜\[•™ZXÛTÛXŞT\ÜÙY	ÊJK	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆÈš[™Hİ›Û™Ù\ˆ]™Hİ\œÛÜ‹ÛÜ™\ˆ›ÛÙˆÈ\È^XİˆÈ[™XYK]™\šYšYY[XYÙHX[šY™\İ™]™\ˆÈH™\Ü	ÜÈÛZ[K‚ˆ[XYÙWÙ\ØÜš\ÜˆH™^
›İÈ›Üˆ›İÈ[ˆÙ[‹œ[–ÉÙš[\É×HYˆ›İÖÉÛ˜[YI×HOH	Ú[XYÙK\™XÙZ\šœÛÛ‰ÊBˆ™Yİ[\ŠÙ[‹™\™XİÜHÈ	Ú[XYÙK\™XÙZ\šœÛÛ‰ËMˆ
ˆL
Bˆ[XYÙWÜ˜]ÈH
Ù[‹™\™XİÜHÈ	Ú[XYÙK\™XÙZ\šœÛÛ‰ÊKœ™XYØ]\Ê
Bˆ™YY
[Š[XYÙWÜ˜]ÊHOH[XYÙWÙ\ØÜš\Ü–ÉØ]\É×H[™ÚJ[XYÙWÜ˜]ÊHOH[XYÙWÙ\ØÜš\Ü–ÉÜÚLM‰×Kˆ	ØÛÙWÚ[XYÙWÜ™XÙZ\Ú\Ú	ÊBˆ[XYÙHHœÛÛ‹›ØYÊ[XYÙWÜ˜]ÊBˆ™YY
[XYÙK™Ù]
	ØÛİ[XØÙ\[˜ÙIÊHOHÙ[‹œ[‹™Ù]
	ØÛİ[XØÙ\[˜ÙIÊBˆ[™
	ØÛİ[XØÙ\[˜ÙIÈ[ˆ[XYÙJHOH
	ØÛİ[XØÙ\[˜ÙIÈ[ˆÙ[‹œ[ŠK	ØÛİ[ØXØÙ\[˜ÙWÚ[XYÙWØš[™[™ÉÊBˆ[[YWÜ›Ùš[HHÚXÚÙYÚ˜\[—ÜİXš[]WÚ[XYÙWÙš[\Ê[XYÙK™Ù]
	Ü[[YQš[\ÉÊKØœÙ\™YˆÙ[‹œ[‹™Ù]
	Ü™]Z[™Y[[YIÊKÙ[‹œ[‹™Ù]
	ØÛİ[XØÙ\[˜ÙIÊJBˆ™YY
[[YWÜ›Ùš[HOHÑSPÕSÓ—ĞÒUWÔÒT’S‘×ĞÓÑWÑ’STÈÜ‚ˆÙ[Xİ[Û—ØÚ]WÜÚ\š[™×Ùš^\™WÜ›ÛÙ—Ü\ÜÙY
[XYÙK™Ù]
	ÜÙ[Xİ[ÛÚ]TÚ\š[™Ñš^\™\ÉÊK[XYÙJKˆ	ÜÙ[Xİ[Û—ØÚ]WÜÚ\š[™×Ùš^\™WØš[™[™ÉÊBˆ[Y\šX×ØÛİ[H[[YWÜ›Ùš[H[ˆ
TS—ÔÕP’SUWĞĞUSÑ×ÕRWĞÓÑWÑ’STËTS—ÔÕP’SUWĞQRUQÔ’PÒS‘×ĞÓÑWÑ’STË’UPÖWÕRWĞÓÑWÑ’STËTS—ÕRWÔÕ×ĞÓÑWÑ’STËÓÓÒÒQWÓ“ÕPÑWĞÓÑWÑ’STË•SQT’P×ĞÓÕS•ÕRWĞÓÑWÑ’STËÕ’PÕÓ•SQT’P×ĞÓÕS•ÕRWĞÓÑWÑ’STËTS—ÔĞSÕSÓ”×ÕRWĞÓÑWÑ’STËÑSPÕSÓ—ĞÒUWÔÒT’S‘×ĞÓÑWÑ’STÊBˆ™YY
˜\[—ÜX—ÜšXÙWÙ\Ü^WØXØÙ\[˜ÙWÜ\ÜÙY
˜\[ŠHYˆ[[YWÜ›Ùš[H[ˆ
TS—ÕRWÔÕ×ĞÓÑWÑ’STËÓÓÒÒQWÓ“ÕPÑWĞÓÑWÑ’STË•SQT’P×ĞÓÕS•ÕRWĞÓÑWÑ’STËÕ’PÕÓ•SQT’P×ĞÓÕS•ÕRWĞÓÑWÑ’STËTS—ÔĞSÕSÓ”×ÕRWĞÓÑWÑ’STËÑSPÕSÓ—ĞÒUWÔÒT’S‘×ĞÓÑWÑ’STÊH[ÙBˆ	Ú˜\[”X”šXÙQ\Ü^T™\]Z\™Y	È›İ[ˆ˜\[ˆ[™	Ú˜\[”X”šXÙQ\Ü^T\ÜÙY	È›İ[ˆ˜\[‚ˆ[™	ÜšXÙQ\Ü^IÈ›İ[ˆ˜\[‹™Ù]
	ØÚXÚÜÉËßJK™Ù]
	ÜšXÙTÛÜ	ËßJK	Ú˜\[—ÜX—ÜšXÙWØš[™[™ÉÊBˆ™YY
˜\[‹™Ù]
	Ú˜\[“[Y\šXĞÛİ[™\]Z\™Y	ÊH\ÈYHYˆ[Y\šX×ØÛİ[[ÙBˆ	Ú˜\[“[Y\šXĞÛİ[™\]Z\™Y	È›İ[ˆ˜\[ˆÜˆ˜\[–ÉÚ˜\[“[Y\šXĞÛİ[™\]Z\™Y	×H\È˜[ÙKˆ	Ú˜\[—Û[Y\šX×ØÛİ[Øš[™[™ÉÊBˆ™YY
˜\[‹™Ù]
	Ú˜\[“[Y\šXÓX™[Û›T™\]Z\™Y	ÊH\ÈYHYˆ[[YWÜ›Ùš[H[ˆ
Õ’PÕÓ•SQT’P×ĞÓÕS•ÕRWĞÓÑWÑ’STËTS—ÔĞSÕSÓ”×ÕRWĞÓÑWÑ’STËÑSPÕSÓ—ĞÒUWÔÒT’S‘×ĞÓÑWÑ’STÊH[ÙBˆ	Ú˜\[“[Y\šXÓX™[Û›T™\]Z\™Y	È›İ[ˆ˜\[ˆÜˆ˜\[–ÉÚ˜\[“[Y\šXÓX™[Û›T™\]Z\™Y	×H\È˜[ÙKˆ	Ú˜\[—Û[Y\šX×ÛX™[ÛÛ›WØš[™[™ÉÊBˆ™YY
˜\[—ÜØ[˜İ[Ûœ×İZWÜ™\ÜØš[™[™×Ü\ÜÙY
˜\[‹[[YWÜ›Ùš[H[ˆ
TS—ÔĞSÕSÓ”×ÕRWĞÓÑWÑ’STËÑSPÕSÓ—ĞÒUWÔÒT’S‘×ĞÓÑWÑ’STÊJKˆ	Ú˜\[—ÜØ[˜İ[Ûœ×İZWØš[™[™ÉÊBˆYˆ[[YWÜ›Ùš[H[ˆ
TS—ÔÕP’SUWÔÕÑT—ĞÓÑWÑ’STËTS—ÔÕP’SUWÔRS×ĞÓÑWÑ’STËˆTS—ÔÕP’SUWÒÓQWĞÓÑWÑ’STËTS—ÔÕP’SUWÓQUQUWĞÓÑWÑ’STËˆTS—ÔÕP’SUWÔ’PÑWÔÓÔ•ĞÓÑWÑ’STËTS—ÔÕP’SUWÑVPÕĞÓÕS•ĞÓÑWÑ’STËˆTS—ÔÕP’SUWÔÓÕTÑWĞÓÕS•ĞÓÑWÑ’STËTS—ÔÕP’SUWÓSÑSĞÕT”ÓÔ—ĞÓÑWÑ’STËˆ
’TS—ÔÕP’SUWÔÓÕTÑWÔ’PÑWĞÓÑWÔ“Ñ’STÊN‚ˆ™YY
˜\[‹™Ù]
	Ú˜\[”İÙ\“Ü™\”\ÜÙY	ÊH\ÈYK	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆ[[YWÜ›Ùš[H[ˆ
TS—ÔÕP’SUWÔRS×ĞÓÑWÑ’STËTS—ÔÕP’SUWÒÓQWĞÓÑWÑ’STËˆTS—ÔÕP’SUWÓQUQUWĞÓÑWÑ’STËTS—ÔÕP’SUWÔ’PÑWÔÓÔ•ĞÓÑWÑ’STËTS—ÔÕP’SUWÑVPÕĞÓÕS•ĞÓÑWÑ’STËˆTS—ÔÕP’SUWÔÓÕTÑWĞÓÕS•ĞÓÑWÑ’STËTS—ÔÕP’SUWÓSÑSĞÕT”ÓÔ—ĞÓÑWÑ’STËˆ
’TS—ÔÕP’SUWÔÓÕTÑWÔ’PÑWĞÓÑWÔ“Ñ’STÊN‚ˆ™YY
˜\[‹™Ù]
	Ú˜\[œ˜[™\™XİÜT\ÜÙY	ÊH\ÈYK	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆ[[YWÜ›Ùš[H[ˆ
TS—ÔÕP’SUWÔ’PÑWÔÓÔ•ĞÓÑWÑ’STËTS—ÔÕP’SUWÑVPÕĞÓÕS•ĞÓÑWÑ’STËˆTS—ÔÕP’SUWÔÓÕTÑWĞÓÕS•ĞÓÑWÑ’STËTS—ÔÕP’SUWÓSÑSĞÕT”ÓÔ—ĞÓÑWÑ’STËˆ
’TS—ÔÕP’SUWÔÓÕTÑWÔ’PÑWĞÓÑWÔ“Ñ’STÊN‚ˆ™YY
[
˜\[‹™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[ˆ
	Ú˜\[”šXÙTÛÜ™\]Z\™Y	Ë	Ú˜\[”šXÙTÛÜ\ÜÙY	Ë	Ú˜\[Ûİ[\Ü^T\ÜÙY	ÊJKˆ	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆ[[YWÜ›Ùš[HOHTS—ÔÕP’SUWÑVPÕĞÓÕS•ĞÓÑWÑ’STÎ‚ˆYˆÙ[‹œ[‹™Ù]
	ØÛİ[XØÙ\[˜ÙIÊHOHTS—ÔÓÕTÑWĞ“ÕS‘QÒSÔ‘SQS•SÔÓPÖN‚ˆ™YY
˜\[—ÜÛİ\˜ÙWØ›İ[™YØXØÙ\[˜ÙWÜ\ÜÙY
˜\[ŠK	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆ[ÙN‚ˆ™YY
[
˜\[‹™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[ˆ
	Ú˜\[‘^XİÛİ[™\]Z\™Y	Ë	Ú˜\[‘^XİÛİ[\ÜÙY	Ë	Ú˜\[“[Ù[Ûİ™\˜YÙT\ÜÙY	ÊJKˆ	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆ[[YWÜ›Ùš[H[ˆ
TS—ÔÕP’SUWÔÓÕTÑWĞÓÕS•ĞÓÑWÑ’STËTS—ÔÕP’SUWÓSÑSĞÕT”ÓÔ—ĞÓÑWÑ’STËˆ
’TS—ÔÕP’SUWÔÓÕTÑWÔ’PÑWĞÓÑWÔ“Ñ’STÊN‚ˆ™YY
˜\[—ÜÛİ\˜ÙWØÛİ[ØXØÙ\[˜ÙWÜ\ÜÙY
˜\[‹ˆ]Xİ[Û—Ù]X˜\ÙWÛX™[\[[YWÜ›Ùš[H[ˆTS—ÔÕP’SUWÔÓÕTÑWÔ’PÑWĞÓÑWÔ“Ñ’STËˆ[Y\šX×ØÛİ[ÛX™[[[Y\šX×ØÛİ[
K	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆ[[YWÜ›Ùš[H[ˆ
TS—ÔÕP’SUWÓSÑSĞÕT”ÓÔ—ĞÓÑWÑ’STË
’TS—ÔÕP’SUWÔÓÕTÑWÔ’PÑWĞÓÑWÔ“Ñ’STÊN‚ˆ™YY
˜\[—ØMÜİÙ\ŒMŒØÛÛ[X][Û—ØXØÙ\[˜ÙWÜ\ÜÙY
˜\[‹ˆ]Xİ[Û—Ù]X˜\ÙWÛX™[\[[YWÜ›Ùš[H[ˆTS—ÔÕP’SUWÔÓÕTÑWÔ’PÑWĞÓÑWÔ“Ñ’STËˆ[Y\šX×ØÛİ[ÛX™[[[Y\šX×ØÛİ[
K	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆ[[YWÜ›Ùš[H[ˆTS—ÔÕP’SUWÔÓÕTÑWÔ’PÑWĞÓÑWÔ“Ñ’STÎ‚ˆ™YY
˜\[—ÜÛİ\˜ÙWÜšXÙWÛÜ™\—ØXØÙ\[˜ÙWÜ\ÜÙY
˜\[ŠK	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆ[[YWÜ›Ùš[H[ˆ
TS—ÔÕP’SUWÔÓÕTÑWÔÑSPÕSÓ—ĞÓÑWÑ’STËTS—ÔÕP’SUWÔÓÕTÑWÔÑSPÕSÓ—Ô‘PÓÕ‘T–WĞÓÑWÑ’STËTS—ÔÕP’SUWĞĞUSÑ×ÑRST‘WĞÓÑWÑ’STËTS—ÔÕP’SUWÔTSS‘WÑRST‘WĞÓÑWÑ’STËTS—ÔÕP’SUWÒÑRST‘WĞÓÑWÑ’STËTS—ÔÕP’SUWÔÕÔQÑWÔ‘PQÔ‘U–WĞÓÑWÑ’STËTS—ÔÕP’SUWĞÔ’UPĞSÔ‘PQÔ‘PÓÕ‘T–WĞÓÑWÑ’STËTS—ÔÕP’SUWÓUTSÔÓÕTÑWÔÑSPÕSÓ—ĞÓÑWÑ’STËTS—ÔÕP’SUWĞ“ÑWÑU’QSÑWĞÓÑWÑ’STËTS—ÔÕP’SUWĞĞUSÑ×ÕRWĞÓÑWÑ’STËTS—ÔÕP’SUWĞQRUQÔ’PÒS‘×ĞÓÑWÑ’STË’UPÖWÕRWĞÓÑWÑ’STËTS—ÕRWÔÕ×ĞÓÑWÑ’STËÓÓÒÒQWÓ“ÕPÑWĞÓÑWÑ’STË•SQT’P×ĞÓÕS•ÕRWĞÓÑWÑ’STËÕ’PÕÓ•SQT’P×ĞÓÕS•ÕRWĞÓÑWÑ’STËTS—ÔĞSÕSÓ”×ÕRWĞÓÑWÑ’STËÑSPÕSÓ—ĞÒUWÔÒT’S‘×ĞÓÑWÑ’STÊN‚ˆ™YY
˜\[—ØÜ›ÜÜÛİ™\—ØXØÙ\[˜ÙWÜ\ÜÙY
˜\[ŠK	Ú˜\[—Øœ›İÜÙ\—Øš[™[™ÉÊBˆYˆ[Y\šX×ØÛİ[‚ˆ™YY
˜\[—ØØ][Ù×İZWØXØÙ\[˜ÙWÜ\ÜÙY
˜\[ŠK	Ú˜\[—ØØ][Ù×İZWØš[™[™ÉÊBˆ›Üˆ˜[YK˜]È[ˆÊ	Ğ”“ÕÔÑT—ÔÔQQšœÛÛ‰ËÜYYÜ˜]ÊK
	Ğ”“ÕÔÑT—ÑURSËšœÛÛ‰Ë]Z[×Ü˜]ÊWN‚ˆ™]×Ùš[JÙ[‹™\™XİÜHÈ˜[YK˜]ÊBˆ™YY
š[WÜÚJÙ[‹™\™XİÜHÈ˜[YJHOHÚJ˜]ÊK	Øœ›İÜÙ\—Ù]šY[˜ÙWÜ™XY˜XÚÉÊBˆ™]\›ˆÉÜØ]™Y	ÎˆYK	ÜÜYY™\ÜÚLM‰ÎˆÚJÜYYÜ˜]ÊK	Ù]Z[Ô™\ÜÚLM‰ÎˆÚJ]Z[×Ü˜]Ê_B‚ˆYˆ™]\™JÙ[‹\˜[\ÊN‚ˆˆˆY\ˆHš]˜]HXØÙ\Y\İ]HĞTË™]\™HÛ›HH›Ü›Y\ˆ›Û˜XÚÂˆ›ØÙ\ÜÈ[™]È™\šYšYY[Èš[\Ëˆ™\Ù\™H\İÜšXØ[›ÛÙœËÚ[XYÙ\Ëˆˆˆ‚ˆ™YY
XØÙ\Yİ\]JÙ[‹œ[ŠH[™Ù[‹˜XØÙ\Y	Ü™]\™WØ™Y›Ü™WØXØÙ\[˜ÙIÊBˆÙ[‹™\šYWØØ[™Y]J
Bˆİ]HH\˜[\Ë™Ù]
	ØXØÙ\Yİ]IÊBˆ™YY
\Ú[œİ[˜ÙJİ]KXİ
H[™İ]K™Ù]
	İ™\œÚ[Û‰ÊHOHH[™İ]K™Ù]
	ÛX\šÙ]	ÊHOH	ØÚ[˜IÈ[™ˆİ]K™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜KXXØÙ\Y\İ]K]ŒIÈ[™İ]K™Ù]
	Ü[™[™ÉÊH\È›Û™H[™ˆ\Jİ]K™Ù]
	Ü™]š\Ú[Û‰ÊJH\È[[™İ]VÉÜ™]š\Ú[Û‰×HOHÙ[‹œ[–ÉÜ™]š[İ\ĞXØÙ\Yİ]I×VÉÜ™]š\Ú[Û‰×H
È‹ˆ	Ü™]\™WÜİ]IÊBˆ™YY
Ø[›ÛšXØ[ÜÚJİ]JHOH\˜[\Ë™Ù]
	ØXØÙ\Yİ]TÚLM‰ÊH[™ˆ\Ú[œİ[˜ÙJ\˜[\Ë™Ù]
	ØXØÙ\YUYÉÊKİŠH[™ˆ™K™[X]Ú
‰È–×ˆ—WŒÙ—^ÌKLH‰Ë\˜[\ÖÉØXØÙ\YUYÉ×JH[™ˆ\˜[\ÖÉØXØÙ\YUYÉ×HOHÙ[‹œ[–ÉÜ™]š[İ\ĞXØÙ\YUYÉ×K	Ü™]\™WÜİ]WÚ\Ú	ÊBˆİ\œ™[Hİ]K™Ù]
	Øİ\œ™[	ÊBˆ™XÙZ\˜]ÈHXØÙ\YÜ™Y™\™[˜ÙWÜ™XÙZ\
İ\œ™[
Bˆ\›Z[˜[HÙ[‹™\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰Âˆ™Yİ[\Š\›Z[˜[Mˆ
ˆL
BˆÛÛ[Z]Hİ]K™Ù]
	ØÛÛ[Z]	ÊBˆ™YY
˜]ÈOH\›Z[˜[œ™XYØ]\Ê
H[™™XÙZ\ÉÛ›Û˜ÙI×HOHÙ[‹œ[–ÉÛ›Û˜ÙI×H[™ˆİ\œ™[ÉÙÙ[™\˜][Û’Y	×HOHÙ[‹œ[–ÉÙÙ[™\˜][Û’Y	×H[™\Ú[œİ[˜ÙJÛÛ[Z]Xİ
H[™ˆÛÛ[Z]™Ù]
	Û›Û˜ÙIÊHOHÙ[‹œ[–ÉÛ›Û˜ÙI×H[™ÛÛ[Z]™Ù]
	ØXØÙ\Y]	ÊHOH™XÙZ\™Ù]
	ØXØÙ\Y]	ÊH[™ˆÛÛ[Z]™Ù]
	Ü™]š[İ\ÑUYÉÊHOHÙ[‹œ[–ÉÜ™]š[İ\ĞXØÙ\YUYÉ×H[™ˆÛÛ[Z]™Ù]
	Ü™]š[İ\Ôİ]TÚLM‰ÊHOHÙ[‹œ[–ÉÜ™]š[İ\ĞXØÙ\Yİ]TÚLM‰×H[™ˆİ]K™Ù]
	Ü›Û˜XÚÉÊHOHÙ[‹œ[–ÉÜ™]š[İ\ĞXØÙ\Yİ]I×VÉØİ\œ™[	×K	Ü™]\™WØÛÛ[Z]	ÊBˆ™\šYWÛ]™WÜ™Y™\™[˜ÙJİ\œ™[Ù[‹œ[–ÉÛ›Û˜ÙI×JBˆ™]\›ˆ™]\™WÜ™Y™\™[˜ÙJÙ[‹œ[–ÉÜ™]š[İ\ĞXØÙ\Yİ]I×K™Ù]
	Ü›Û˜XÚÉÊKÜİ]VÉØİ\œ™[	×Kİ]VÉÜ›Û˜XÚÉ×WKˆÜÙ[‹˜Ø[™Y]KÙ[‹œ™]Z[™YÉÒY	×_KÙ[‹™\šYWØØ[™Y]JB‚ˆYˆÛX[\Ù˜Z[YØÛÙWÙš[\ÊÙ[ŠN‚ˆˆˆ”™[[İ™HÛ›H\È™]™\‹XXØÙ\Y][\	ÜÈ™\šYšYYØØ[ÛÜY\Ë‚‚ˆHØ[\ˆİ[İÛœÈH[[YHØÚÈ[™\È™\İÜ™YH™]Z[™Yˆ\XØ][Û‹ˆ\İÜšXØ[›ÛÙœËX[šY™\İË[XYÙ\È[ˆØÚÙ\ˆ[™]™\Bˆİ\œ™[Ü›Û˜XÚÈ\Ş[Y[\™H™\Ù\™Yˆ\È\È›İHÙ[™\˜[ĞË‚ˆˆˆ‚ˆ]WØ][\HÙ[™\˜][Û—İ\]JÙ[‹œ[ŠBˆYˆ]WØ][\‚ˆ™YY
Ù[‹\ØYYOH^XİYÙš[\ÊÙ[‹œ[ŠK	ÙÙ[™\˜][Û—ØÛX[\Ú[˜ÛÛ\]IÊBˆ™YY
XØÙ\Yİ\]JÙ[‹œ[ŠH[™›İÙ[‹˜XØÙ\Y[™›İÙ[‹œİÚ]ÚY[™Ù[‹˜Ø[™Y]H\È›Û™Bˆ[™Ù[‹›ØÚÈ\È›İ›Û™H[™Ù[‹œ™]Z[™Y\È›İ›Û™K	ØÛÙWØÛX[\Ü\ÙIÊBˆ[‹[—Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠÙ[‹™\™XİÜHÈ	ÔS‹šœÛÛ‰ÊBˆ™YY
[ˆOHÙ[‹œ[‹	ØÛÙWØÛX[\Ü[‰ÊBˆ˜[Y]WÜ[Š[ŠBˆ™]š[İ\Ë™]š[İ\×Ü™XÙZ\ÈHXØÙ\YÜ™YXÙ\ÜÛÜŠ[ŠBˆ›İXİYHİ˜[YH›Üˆ˜[YH[ˆ
[–ÉÜ™]š[İ\ĞXØÙ\Yİ]I×K™Ù]
	Øİ\œ™[	ÊKˆ[–ÉÜ™]š[İ\ĞXØÙ\Yİ]I×K™Ù]
	Ü›Û˜XÚÉÊJHYˆ˜[YH\È›İ›Û™WBˆ™YY

[–ÉÜ[[YTÚI×K[–ÉÛ›Û˜ÙI×JH›İ[ˆÙ\Ş[Y[ÚY[]J˜[YJH›Üˆ˜[YH[ˆ›İXİYKˆ	ØÛÙWØÛX[\Ü›İXİY	ÊBˆ›Üˆ˜[YH[ˆ›İXİY‚ˆ™\šYšYYÚ\İÜJ˜[YJBˆ›Û˜XÚË›Û˜XÚ×Ü˜]ÈHXYÛ›ÜÚ\×ÚœÛÛŠÙ[‹™\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊBˆš[™[™ÜÈHÉÛ›Û˜ÙIÎˆ	Û›Û˜ÙIË	Ü™[X\ÙIÎˆ	Ü[[YTÚIË	ÜšXÚ[™Ô[[YTÚIÎˆ	ÜšXÚ[™Ô[[YTÚIËˆ	ÙÙ[™\˜][Û’Y	Îˆ	ÙÙ[™\˜][Û’Y	Ë	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Îˆ	ÙÙ[™\˜][Û“X[šY™\İÚLM‰Ëˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Îˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰Ëˆ	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰Îˆ	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰Ë	Ú[XYÙRY	Îˆ	Ú[XYÙRY	Ëˆ	Ü™]š[İ\ĞXØÙ\YUYÉÎˆ	Ü™]š[İ\ĞXØÙ\YUYÉËˆ	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰Îˆ	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ßBˆ™YY
›Û˜XÚË™Ù]
	İ™\œÚ[Û‰ÊHOHH[™›Û˜XÚË™Ù]
	ÚÚ[™	ÊHOH	ØÚ[˜KZÜİ\›Û˜XÚË]ŒIÂˆ[™[
›Û˜XÚË™Ù]
Y
HOH[–ÜšYÚH›ÜˆYšYÚ[ˆš[™[™ÜËš][\Ê
JBˆ[™›Û˜XÚË™Ù]
	Ü™]Z[™YÛÛZ[™\’Y	ÊHOHÙ[‹œ™]Z[™YÉÒY	×Bˆ[™›Û˜XÚË™Ù]
	Ü™]Z[™Y[XYÙRY	ÊHOH™]š[İ\ÖÉÚ[XYÙRY	×Bˆ[™›Û˜XÚË™Ù]
	Ü™]Z[™Y[[YTÚIÊHOH™]š[İ\ÖÉÜ[[YTÚI×Bˆ[™[
›Û˜XÚË™Ù]
Ù^JH\ÈYH›ÜˆÙ^H[ˆ
	Ü™]Z[™Y[›š[™ÉË	Ú[™Ü™\ÜÔ™\İÜ™Y	Ë	ØØ[™Y]T™[[İ™Y	ÊJKˆ	ØÛÙWØÛX[\Ü›Û˜XÚÉÊB‚ˆYˆ™[˜ÙJ
N‚ˆÙ[‹™İX\™

Bˆ›Üˆ\™[[ˆ
TÑKÙ[‹™\™XİÜKœ\™[œ\™[Ù[‹™\™XİÜKœ\™[Ù[‹™\™XİÜKÙ[‹™Ù[™\˜][ÛŠN‚ˆš]˜]WÙ\™XİÜJ\™[
Bˆ™YY
›İ
Ù[‹™\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰ÊK™^\İÊ
H[™›İ
Ù[‹™\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰ÊKš\×ÜŞ[[[šÊ
Bˆ[™XYÛ›ÜÚ\×ÚœÛÛŠÙ[‹™\™XİÜHÈ	ÔS‹šœÛÛ‰ÊVÌWHOH[—Ü˜]Âˆ[™XYÛ›ÜÚ\×ÚœÛÛŠÙ[‹™\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊVÌWHOH›Û˜XÚ×Ü˜]Ë	ØÛÙWØÛX[\Ü›ÛÙ—ØÚ[™ÙY	ÊBˆÚXÚ×Û[İ[YÜ™Y™\™[˜ÙJØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
ÈÙ[‹œ™]Z[™YÉÒY	×H
È	ËÚœÛÛ‰ÊK™]š[İ\Ëˆ™]š[İ\×Ü™XÙZ\ÉÛ›Û˜ÙI×JBˆÈİÜYÛÛZ[™\œÈ[ÛÈ™]Z[ˆš[™™Y™\™[˜Ù\È[™]\İ›ØÚÂˆÈ[][Û‹ˆH\™[Y\™XİÜHš[™›İXİÈHÚÛHİX™YK‚ˆ›Üˆ›İÈ[ˆØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÚœÛÛØ[LIÊN‚ˆ[œÜXİYHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
È›İÖÉÒY	×H
È	ËÚœÛÛ‰ÊBˆ›Üˆ[İ[[ˆ[œÜXİY™Ù]
	Ó[İ[ÉË×JN‚ˆÛİ\˜ÙHH[İ[™Ù]
	ÔÛİ\˜ÙIÊBˆYˆ›İÛİ\˜ÙN‚ˆÛÛ[YBˆ™YY
\Ú[œİ[˜ÙJÛİ\˜ÙKİŠH[™]
Ûİ\˜ÙJKš\×ØXœÛÛ]J
K	ØÛÙWØÛX[\Û[İ[Ü]	ÊBˆ[İ[YH]
Ûİ\˜ÙJKœ™\ÛÛ™J
Bˆ™YY
[İ[YOHÙ[‹™\™XİÜH[™[İ[Y›İ[ˆÙ[‹™\™XİÜKœ\™[Âˆ[™Ù[‹™\™XİÜH›İ[ˆ[İ[Yœ\™[Ë	ØÛÙWØÛX[\Û[İ[Y	ÊB‚ˆ™[˜ÙJ
BˆÈH›Û˜XÚÈ\™XİÜH[H]\İ™H\˜X›H™Y›Ü™H[][™È[BˆÈ[ÈÛÜNÈ™]Z[š[™ÈÛ›H[ˆœŞ[˜ÙYš[H\È[œİY™šXÚY[ÛˆHÜ˜\Ú‚ˆ›Û˜XÚ×Ù\™XİÜHHÜË›Ü[ŠÙ[‹™\™XİÜKÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–JBˆN‚ˆÜË™œŞ[˜Ê›Û˜XÚ×Ù\™XİÜJBˆš[˜[N‚ˆÜË˜ÛÜÙJ›Û˜XÚ×Ù\™XİÜJBˆÈ˜[Y]H]™\H^\İ[™È\™Ù]™Y›Ü™HHš\œİ[›[šËˆH\X[ˆÈÙ[™\˜][ÛˆÛÜH\È[™XYH™[[İ™YH™]\ÙWØÛÜWÙš[HÛˆ˜Z[\™K‚ˆ\™Ù]ÈH×Bˆ›Üˆ\ØÜš\Üˆ[ˆ[–ÉÙš[\É×N‚ˆYˆ\ØÜš\Ü–ÉÛ˜[YI×H›İ[ˆÔÕĞ•S×Ñ’STÎ‚ˆÛÛ[YBˆš[[˜[YHHÙ[‹™š[WÜ]
\ØÜš\Ü–ÉÛ˜[YI×JBˆN‚ˆ™Y›Ü™HH™Yİ[\Šš[[˜[YJBˆ^Ù\š[S›İ›İ[™\œ›Ü‚ˆÛÛ[YBˆ™YY
™Y›Ü™KœİÜÚ^™HOH\ØÜš\Ü–ÉØ]\É×H[™š[WÜÚJš[[˜[YJHOH\ØÜš\Ü–ÉÜÚLM‰×Kˆ	ØÛÙWØÛX[\Ùš[WÚ\Ú	ÊBˆY[]HH
™Y›Ü™KœİÙ]‹™Y›Ü™KœİÚ[›Ë™Y›Ü™KœİÜÚ^™K™Y›Ü™KœİÛ][YWÛœË™Y›Ü™KœİØİ[YWÛœÊBˆ™YY
™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	ØÛÙWØÛX[\Ùš[WØÚ[™ÙY	ÊBˆ\™Ù]Ë˜\[™

š[[˜[YKY[]JJBˆ[]YHœ™YYHˆ›Üˆš[[˜[YKY[]H[ˆ\™Ù]Î‚ˆ™[˜ÙJ
Bˆ™YY
™]\ÙWÙš[WÚY[]Jš[[˜[YJHOHY[]K	ØÛÙWØÛX[\Ùš[WØÚ[™ÙY	ÊBˆš[[˜[YK[›[šÊ
Bˆ[]Y
ÏHBˆœ™YY
ÏHY[]VÌ—Bˆ›Üˆ\™[[ˆ
Ù[‹™\™XİÜKÙ[‹™Ù[™\˜][ÛŠN‚ˆ\ØÜš\ÜˆHÜË›Ü[Š\™[ÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–JBˆN‚ˆÜË™œŞ[˜Ê\ØÜš\ÜŠBˆš[˜[N‚ˆÜË˜ÛÜÙJ\ØÜš\ÜŠBˆ™[˜ÙJ
BˆÚ[™H	ØÚ[˜KY˜Z[YYÙ[™\˜][Û‹X[ËXÛX[\]ŒIÈYˆ]WØ][\[ÙH	ØÚ[˜KY˜Z[YXÛÙKX[ËXÛX[\]ŒIÂˆ™\İ[HÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	ÎˆÚ[™	Ü[[YTÚIÎˆ[–ÉÜ[[YTÚI×Kˆ	Û›Û˜ÙIÎˆ[–ÉÛ›Û˜ÙI×K	Ü[”ÚLM‰ÎˆÚJ[—Ü˜]ÊK	Ü›Û˜XÚÔÚLM‰ÎˆÚJ›Û˜XÚ×Ü˜]ÊKˆ	Ùš[\Ñ[]Y	Îˆ[]Y	ÛÙÚXØ[]\Ñ[]Y	Îˆœ™YY	ØÛÛ\]Y	ÎˆYKˆ	Ú[XYÙ\Ñ[]Y	Îˆ	Ù\™XİÜšY\Ñ[]Y	Îˆ	Ü›İXİY\Ş[Y[Ô™\Ù\™Y	ÎˆY_Bˆ™XÙZ\HÙ[‹™\™XİÜHÈ
	ÑRSQÑÑS‘TUSÓ—ĞÓPS•TšœÛÛ‰ÈYˆ]WØ][\[ÙH	ÑRSQĞÓÑWĞÓPS•TšœÛÛ‰ÊBˆYˆ›İ™XÙZ\™^\İÊ
N‚ˆ™]×Ùš[J™XÙZ\œÛÛ—Ø]\Ê™\İ[
JBˆ™XÙZ\Ù\™XİÜHHÜË›Ü[ŠÙ[‹™\™XİÜKÜË“×Ô‘Ó“HÜË“×ÑT‘PÕÔ–JBˆN‚ˆÜË™œŞ[˜Ê™XÙZ\Ù\™XİÜJBˆš[˜[N‚ˆÜË˜ÛÜÙJ™XÙZ\Ù\™XİÜJBˆ[ÙN‚ˆØ]™YÈHXYÛ›ÜÚ\×ÚœÛÛŠ™XÙZ\
Bˆ™YY
[]YOH[™[
Ø]™Y™Ù]
Ù^JHOH™\İ[ÚÙ^WH›ÜˆÙ^H[‚ˆ
	İ™\œÚ[Û‰Ë	ÚÚ[™	Ë	Ü[[YTÚIË	Û›Û˜ÙIË	Ü[”ÚLM‰Ë	Ü›Û˜XÚÔÚLM‰Ë	ØÛÛ\]Y	Ëˆ	Ú[XYÙ\Ñ[]Y	Ë	Ù\™XİÜšY\Ñ[]Y	Ë	Ü›İXİY\Ş[Y[Ô™\Ù\™Y	ÊJK	ØÛÙWØÛX[\Ü™XÙZ\ØÚ[™ÙY	ÊBˆ™\İ[HØ]™YˆYˆ]WØ][\‚ˆÙ[‹™Ù[™\˜][Û—Ù˜Z[YØÛX[\H™\İ[ˆ[ÙN‚ˆÙ[‹˜ÛÙWÙ˜Z[YØÛX[\H™\İ[ˆ™]\›ˆ™\İ[‚ˆYˆÛX[\
Ù[ŠN‚ˆ\›Z[˜[HÙ[‹™\™XİÜHÈ	ĞPĞÑTQšœÛÛ‰ÂˆYˆ›İÙ[‹˜XØÙ\Y[™\›Z[˜[™^\İÊ
N‚ˆÈ[ÛÈÛİ™\œÈH›Û‹\ÚYÛ˜[^Ù\[ÛˆY\ˆ™[˜[YH[™™Y›Ü™HBˆÈ[‹[Y[[ÜH›YËˆH˜[Y\›Z[˜[XØÙ\[˜ÙH\È™]™\ˆ›ÛY˜XÚË‚ˆ™Yİ[\Š\›Z[˜[Mˆ
ˆL
Bˆ™YY
Ù]]ŠÙ[‹	ØXØÙ\[˜ÙWÜ™XÙZ\ÜÚIË›Û™JHOHš[WÜÚJ\›Z[˜[
K	ØXØÙ\[˜ÙWİ\›Z[˜[ØÚ[™ÙY	ÊBˆÙ[‹˜XØÙ\YHYBˆYˆÙ[‹˜XØÙ\Y‚ˆ™]\›‚ˆYˆÙ[‹œİÚ]ÚY‚ˆÈ™\İÜ™HÛ›Hİ\ˆ^Xİ[™Ü™\ÜÈY]È™]™\ˆİ™\Üš]HHİ˜[™Ù\‰ÜË‚ˆİ\œ™[HÓÓ‘’QËœ™XYØ]\Ê
BˆYˆİ\œ™[OHÙ[‹œ›ÜÜÙY‚ˆÙ[‹œ™\XÙWØÛÛ™šYÊÙ[‹œ›ÜÜÙYÙ[‹›ÜšYÚ[˜[
Bˆ[ÙN‚ˆ™YY
İ\œ™[OHÙ[‹›ÜšYÚ[˜[	Ü›Û˜XÚ×Ú[™Ü™\Ü×ØÚ[™ÙY	ÊBˆX[
Ù[‹›ÛÜÜ™]Z[™YÜ[[YJÙ[‹œ[ŠJBˆÙ[‹œİÚ]ÚYH˜[ÙBˆYˆÙ[‹˜Ø[™Y]N‚ˆ›İÈHØÚÙ\Š	ÑÑU	Ë	ËØÛÛZ[™\œËÉÈ
ÈÙ[‹˜Ø[™Y]H
È	ËÚœÛÛ‰ÊBˆ™YY
›İÖÉĞÛÛ™šYÉ×VÉÓX™[É×K™Ù]
	Ø]ØÙ[˜K˜Ú[˜K››Û˜ÙIÊHOHÙ[‹œ[–ÉÛ›Û˜ÙI×K	ØÛX[\Ù›Ü™ZYÛ—ØÛÛZ[™\‰ÊBˆYˆ›İÖÉÔİ]I×VÉÔ[›š[™É×N‚ˆØÚÙ\Š	ÔÔÕ	Ë	ËØÛÛZ[™\œËÉÈ
ÈÙ[‹˜Ø[™Y]H
È	ËÜİÜİLL	ÊBˆØÚÙ\Š	ÑSUIË	ËØÛÛZ[™\œËÉÈ
ÈÙ[‹˜Ø[™Y]H
È	ÏİY˜[ÙI™›Ü˜ÙOY˜[ÙIÊBˆÙ[‹˜Ø[™Y]HH›Û™BˆYˆÙ[‹œ™]Z[™Y\È›İ›Û™H[™Ù[‹›ÜšYÚ[˜[\È›İ›Û™H[™Ù[‹›ØÚÈ\È›İ›Û™H[™\Ø]ŠÙ[‹	Ü™]Z[™YÚY[]IÊN‚ˆÙ[‹™İX\™

Bˆ›ÛÙˆHÉİ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	ØÚ[˜KZÜİ\›Û˜XÚË]ŒIË	Û›Û˜ÙIÎˆÙ[‹œ[–ÉÛ›Û˜ÙI×Kˆ	Ü™[X\ÙIÎˆÙ[‹œ[–ÉÜ[[YTÚI×K	ÜšXÚ[™Ô[[YTÚIÎˆÙ[‹œ[–ÉÜšXÚ[™Ô[[YTÚI×Kˆ	ÙÙ[™\˜][Û’Y	ÎˆÙ[‹œ[–ÉÙÙ[™\˜][Û’Y	×K	ÙÙ[™\˜][Û“X[šY™\İÚLM‰ÎˆÙ[‹œ[–ÉÙÙ[™\˜][Û“X[šY™\İÚLM‰×Kˆ	Üš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰ÎˆÙ[‹œ[–ÉÜš]˜]QÙ[™\˜][Û”™XÙZ\ÚLM‰×Kˆ	ÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰ÎˆÙ[‹œ[–ÉÜÛİ\˜ÙQ\ØÜš\Ü”ÚLM‰×K	Ú[XYÙRY	ÎˆÙ[‹œ[–ÉÚ[XYÙRY	×Kˆ	Ü™]š[İ\ĞXØÙ\YUYÉÎˆÙ[‹œ[‹™Ù]
	Ü™]š[İ\ĞXØÙ\YUYÉÊKˆ	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ÎˆÙ[‹œ[‹™Ù]
	Ü™]š[İ\ĞXØÙ\Yİ]TÚLM‰ÊKˆ	Ü›ÛY˜XÚĞ]	Îˆ]][YK™]][YK››İÊ]][YK[Y^›Û™K]ÊKš\ÛÙ›Ü›X]

Kœ™\XÙJ	ÊÌŒ	Ë	Ö‰ÊKˆ	Ü™]Z[™YÛÛZ[™\’Y	ÎˆÙ[‹œ™]Z[™YÉÒY	×K	Ü™]Z[™Y[[YTÚIÎˆ™]Z[™YÜ[[YJÙ[‹œ[ŠKˆ	Ü™]Z[™Y[XYÙRY	ÎˆÙ[‹œ™]Z[™YÉÒ[XYÙI×K	Ü™]Z[™Y[›š[™ÉÎˆYKˆ	Ú[™Ü™\ÜÔ™\İÜ™Y	ÎˆYK	ØØ[™Y]T™[[İ™Y	ÎˆY_BˆYˆ›İ
Ù[‹™\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ÊK™^\İÊ
N‚ˆ™]×Ùš[JÙ[‹™\™XİÜHÈ	Ô“ÓQĞPÒËšœÛÛ‰ËœÛÛ—Ø]\Ê›ÛÙŠJBˆYˆÛÙWİ\]JÙ[‹œ[ŠHÜˆ
Ù[™\˜][Û—İ\]JÙ[‹œ[ŠH[™Ù[‹\ØYYOH^XİYÙš[\ÊÙ[‹œ[ŠJN‚ˆÙ[‹˜ÛX[\Ù˜Z[YØÛÙWÙš[\Ê
B‚‚™YˆXZ[Š
N‚ˆÚYÛ˜[œÚYÛ˜[
ÚYÛ˜[”ÒQÕT“K[X™H
—Îˆ
È›ÜˆÈ[ˆ

JK›İÊ™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİİ\›Z[˜]Y	ÊJJBˆÚYÛ˜[œÚYÛ˜[
ÚYÛ˜[”ÒQÒT[X™H
—Îˆ
È›ÜˆÈ[ˆ

JK›İÊ™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİÙ\ØÛÛ›™XİY	ÊJJBˆÚYÛ˜[œÚYÛ˜[
ÚYÛ˜[”ÒQĞS“K[X™H
—Îˆ
È›ÜˆÈ[ˆ

JK›İÊ™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİØœ›İÜÙ\—ÙXY[™IÊJJBˆÜİH›Û™BˆÜİØÛX[\ØÛÛ\]YH˜[ÙBˆ™\ÛÛ™YØÛX[\H›Û™Bˆ[XYÙWØÛX[\H›Û™Bˆ™XÛİ™\™YHXZ[[˜[˜ÙHHXYÛ›ÜÙYH[™YHÚ]™\Ü×Ü[™YH˜[ÙBˆ[Z]
ÉÚÚ[™	Îˆ	Ü™XYIË	Ü›İØÛÛ	Îˆ_JBˆN‚ˆÚ[HYN‚ˆYˆÜİ[™ÜİœİÚ]ÚY[™›İÜİ˜XØÙ\Y‚ˆ™[XZ[š[™ÈHÜİ™\™XİÙXY[™HH[YK›[Û›İÛšXÊ
Bˆ™YY
™[XZ[š[™Èˆ	Øœ›İÜÙ\—ÙXY[™IÊBˆÚYÛ˜[œÙ]][Y\ŠÚYÛ˜[’USQT—Ô‘PS™[XZ[š[™ÊBˆN‚ˆ˜]ÈHŞ\Ëœİ[‹˜Y™™\‹œ™XY[™J”“ÕÔÑT—ÑU’QSÑWÒS”UĞ–UTÈ
ÈJBˆš[˜[N‚ˆÚYÛ˜[œÙ]][Y\ŠÚYÛ˜[’USQT—Ô‘PS
Bˆ™YY
˜]È[™[Š˜]ÊHH”“ÕÔÑT—ÑU’QSÑWÒS”UĞ–UTË	Ü›İØÛÛÚ[œ]	ÊBˆØ[HœÛÛ‹›ØYÊ˜]ÊBˆY[]KY]ÙHØ[ÉÚY	×KØ[ÉÛY]Ù	×Bˆ™YY
Y]ÙOH	Øœ›İÜÙ\—Ù]šY[˜ÙIÈÜˆ[Š˜]ÊHH“ÕĞÓÓÒS”UĞ–UTË	Ü›İØÛÛÚ[œ]	ÊBˆ™YY
\JY[]JH\È[[™Y[]Hˆ	Ü›İØÛÛÚY	ÊBˆ™YY
›İXYÛ›ÜÙYÜˆY]Ù[ˆÉÙXYÛ›ÜÙIË	ØÛÜÙIßK	ÙXYÛ›ÜÚ\×Ü™XYÛÛ›IÊBˆ™YY
[XYÙWØÛX[\\È›Û™HÜˆY]Ù[ˆÉÜ™]\™Wİ\›Z[˜[Ø\Ú[XYÙIË	ØÛÜÙIßK	Ø\Ú[XYÙWÜ›İØÛÛÜØÛÜIÊBˆ™YY
›İ[™YÜˆY]Ù[ˆÉÜ[™WÙ˜Z[Yİ\ØYÉË	ØÛÜÙIßK	Ü[™WÜ›İØÛÛÜØÛÜIÊBˆ™YY
›İÚ]™\Ü×Ü[™YÜˆY]Ù[ˆÉÜ[™WÙ˜Z[YİÚ]™\ÜÉË	ØÛÜÙIßK	İÚ]™\Ü×Ü›İØÛÛÜØÛÜIÊBˆ™YY
™\ÛÛ™YØÛX[\\È›Û™HÜˆY]Ù[ˆÉÜ[™WÜ™\ÛÛ™YÙ˜Z[Yİ\ØYÉË	ØÛÜÙIßK	Ü™\ÛÛ™YÜ›İØÛÛÜØÛÜIÊBˆ\˜[\ÈHØ[™Ù]
	Ü\˜[\ÉËßJBˆYˆY]ÙOH	ÙXYÛ›ÜÙIÎ‚ˆ™YY
Üİ\È›Û™K	ÙXYÛ›ÜÚ\×ØY\—Ú[š]	ÊBˆ˜[YHHXYÛ›ÜÙWÜİ\\
\˜[\ÊBˆ™XÛİ™\™YHXYÛ›ÜÙYHYBˆ[YˆY]ÙOH	Ü™XÛİ™\‰Î‚ˆ™YY
Üİ\È›Û™K	Ü™XÛİ™\WØY\—Ú[š]	ÊBˆ˜[YHH™XYÛİ]ÛÛYJ\˜[\ÊBˆ™XÛİ™\™YHYBˆ[YˆY]ÙOH	ØÛÙWÜ™Y›YÚ	Î‚ˆ™YY
Üİ\È›Û™K	ØÛÙWÜ™Y›YÚØY\—Ú[š]	ÊBˆ˜[YHHÛÙWÜ™Y›YÚ
\˜[\ÊBˆ™XÛİ™\™YHYBˆ[YˆY]ÙOH	Ü™]\™WÜ™XÛİ™\IÎ‚ˆ™YY
Üİ\È›Û™K	Ü™XÛİ™\WØY\—Ú[š]	ÊBˆ˜[YHH™]\™WÜ™XÛİ™\J\˜[\ÊBˆ™XÛİ™\™YHXZ[[˜[˜ÙHHYBˆ[YˆY]ÙOH	Ü™]\™Wİ\›Z[˜[Ø\Ú[XYÙIÎ‚ˆ™YY
Üİ\È›Û™H[™™\ÛÛ™YØÛX[\\È›Û™H[™›İ
XYÛ›ÜÙYÜˆ[™YÜˆÚ]™\Ü×Ü[™Y
K	Ø\Ú[XYÙWÜ›İØÛÛÜØÛÜIÊBˆYˆ[XYÙWØÛX[\\È›Û™N‚ˆ™YY
›İ™XÛİ™\™Y	Ø\Ú[XYÙWÜ›İØÛÛÜØÛÜIÊBˆ[XYÙWØÛX[\H\›Z[˜[\[XYÙPÛX[\
\˜[\ÊBˆ˜[YHH[XYÙWØÛX[\œ™\\™Y

Bˆ[ÙN‚ˆ˜[YHH[XYÙWØÛX[\œ™[[İ™J\˜[\ÊBˆ™XÛİ™\™YHXZ[[˜[˜ÙHHYBˆ[YˆY]ÙOH	Ü[™WÙ˜Z[Yİ\ØYÉÎ‚ˆ™YY
Üİ\È›Û™K	Ü[™WØY\—Ú[š]	ÊBˆ˜[YHH[™WÙ˜Z[Yİ\ØYÊ\˜[\ÊBˆ™XÛİ™\™YHXZ[[˜[˜ÙHH[™YHYBˆ[YˆY]ÙOH	Ü[™WÙ˜Z[YİÚ]™\ÜÉÎ‚ˆ™YY
Üİ\È›Û™K	İÚ]™\Ü×ØY\—Ú[š]	ÊBˆ˜[YHH[™WÙ˜Z[YİÚ]™\ÜÊ\˜[\ÊBˆ™XÛİ™\™YHXZ[[˜[˜ÙHHÚ]™\Ü×Ü[™YHYBˆ[YˆY]ÙOH	Ü[™WÜ™\ÛÛ™YÙ˜Z[Yİ\ØYÉÎ‚ˆ™YY
Üİ\È›Û™H[™›İ
XYÛ›ÜÙYÜˆ[™YÜˆÚ]™\Ü×Ü[™Y
K	Ü™\ÛÛ™YÜ›İØÛÛÜØÛÜIÊBˆYˆ™\ÛÛ™YØÛX[\\È›Û™N‚ˆ™YY
›İ™XÛİ™\™Y[™\Ú[œİ[˜ÙJ\˜[\ËXİ
H[™Ù]
\˜[\ÊHOHÉØXİ[Û‰Ë	Ø]]Üš]IßBˆ[™\˜[\ÖÉØXİ[Û‰×HOH	Ü™\\™IË	Ü™\ÛÛ™YÜ™\\™IÊBˆ™\ÛÛ™YØÛX[\H™\ÛÛ™Y˜Z[Y\ØYÛX[\
\˜[\ÖÉØ]]Üš]I×JBˆ˜[YHH™\ÛÛ™YØÛX[\œ™\\™Y

Bˆ[Yˆ\˜[\Ë™Ù]
	ØXİ[Û‰ÊHOH	İ[›[šÉÎ‚ˆ˜[YHH™\ÛÛ™YØÛX[\œİ\
\˜[\ÊBˆ[ÙN‚ˆ˜[YHH™\ÛÛ™YØÛX[\™š[š\Ú
\˜[\ÊBˆ™XÛİ™\™YHXZ[[˜[˜ÙHHYBˆ[YˆY]ÙOH	ØÛÜÙIÈ[™Üİ\È›Û™N‚ˆ™YY
™XÛİ™\™Y	ØÛÜÙWİ[š[š]X[^™Y	ÊBˆ™YY
™\ÛÛ™YØÛX[\\È›Û™HÜˆ™\ÛÛ™YØÛX[\™š[š\ÚY	Ü™\ÛÛ™YØÛÜÙWÚ[˜ÛÛ\]IÊBˆ™YY
[XYÙWØÛX[\\È›Û™HÜˆ[XYÙWØÛX[\™š[š\ÚY	Ø\Ú[XYÙWØÛÜÙWÚ[˜ÛÛ\]IÊBˆ[Z]
ÉÚÚ[™	Îˆ	Ü™\İ[	Ë	ÚY	ÎˆY[]K	İ˜[YIÎˆÉØÛÜÙY	ÎˆYK	Ü™XYÛ›IÎˆ›İXZ[[˜[˜Ù__JBˆ™]\›‚ˆ[YˆY]ÙOH	Ü™\İ[YWÚ[š]	Î‚ˆ™YY
Üİ\È›Û™K	Ø[™XYWÚ[š]X[^™Y	ÊBˆÜİ˜[YHH™\İ[YWÙ˜Z[Yİ\ØY
\˜[\ÊBˆ[YˆY]ÙOH	Ú[š]	Î‚ˆ™YY
Üİ\È›Û™K	Ø[™XYWÚ[š]X[^™Y	ÊBˆÜİHÜİ
\˜[\ÖÉÜ[‰×JBˆ˜[YHHÉÚ[š]X[^™Y	ÎˆY_BˆYˆÙ[™\˜][Û—İ\]JÜİœ[ŠN‚ˆ˜[YVÉÙÙ[™\˜][Û‘\ÚĞYZ\ÜÚ[Û‰×HHÜİ™Ù[™\˜][Û—Ù\Ú×ØYZ\ÜÚ[Û‚ˆ[ÙN‚ˆ™YY
Üİ\È›İ›Û™K	Û›İÚ[š]X[^™Y	ÊBˆYˆY]ÙOH	İ\ØY	Î‚ˆ™YY
\Ú[œİ[˜ÙJ\˜[\ËXİ
H[™ˆ
Ù]
\˜[\ÊHOHÉÛ˜[YIßHÜˆÙ]
\˜[\ÊHOHÉÛ˜[YIË	Ü™YÔÛİ\˜ÙIßJK	İ\ØYÜ\˜[\ÉÊBˆ[Z]
ÉÚÚ[™	Îˆ	İ\ØY\™XYIË	ÚY	ÎˆY[]_JBˆØœÙ\™HH[X™HØœÙ\˜][Ûˆ[Z]
ÉÚÚ[™	Îˆ	İ\ØY\›ÙÜ™\ÜÉË	ÚY	ÎˆY[]Kˆ	İ˜[YIÎˆØœÙ\˜][ÛŸJBˆ˜[YHHÜİ\ØYÙœ›ÛWÜ™YÊ\˜[\ÖÉÛ˜[YI×K\˜[\ÖÉÜ™YÔÛİ\˜ÙI×KØœÙ\™JHYˆ	Ü™YÔÛİ\˜ÙIÈ[ˆ\˜[\Èˆ[ÙHÜİ\ØY
\˜[\ÖÉÛ˜[YI×KŞ\Ëœİ[‹˜Y™™\‹ØœÙ\™JBˆ[YˆY]ÙOH	Üİ\	Î‚ˆ˜[YHHÜİœİ\

Bˆ[YˆY]ÙOH	Ù[˜İ[Û˜[	Î‚ˆ˜[YHHÜİ™[˜İ[Û˜[

Bˆ[YˆY]ÙOH	Ú˜\[—ØØ[™Y]IÎ‚ˆ˜[YHHÜİš˜\[—ØØ[™Y]J\˜[\ÊBˆ[YˆY]ÙOH	ÜÜYY	Î‚ˆ˜[YHHÜİœÜYY

Bˆ[YˆY]ÙOH	ÜİÚ]Ú	Î‚ˆ˜[YHHÜİœİÚ]Ú
\˜[\ÊBˆ[YˆY]ÙOH	ØXØÙ\	Î‚ˆ˜[YHHÜİ˜XØÙ\
\˜[\ÖÉİ™\™Xİ	×JBˆ[YˆY]ÙOH	Øœ›İÜÙ\—Ù]šY[˜ÙIÎ‚ˆ˜[YHHÜİ˜œ›İÜÙ\—Ù]šY[˜ÙJ\˜[\ÊBˆ[YˆY]ÙOH	Ü™]\™IÎ‚ˆ˜[YHHÜİœ™]\™J\˜[\ÊBˆ[YˆY]ÙOH	ØÛÜÙIÎ‚ˆÈHÛÛ›Û\ˆ™XÛÛ˜Ú[\È[[YYX][HY\ˆ\È™\K‚ˆÈš[š\Ú›Û˜XÚÈ[™\œÚ\İ]ÈÚ]™\ÜÈ™Y›Ü™H[İÚ[™ÂˆÈ]ÈÛÜÙHÔÒÜˆ™XYH\˜X›Hİ]ÛÛYKˆ\È™\BˆÈ\È›İXØÙ\[˜ÙH]šY[˜ÙNÈ™XÛİ™\ˆİ[™\šYšY\ÈBˆÈ^Xİ›Û˜ÙK™]Z[™Y\Ş[Y[[™›Û˜XÚÈ™XÙZ\‚ˆÜİ˜ÛX[\

BˆÜİØÛX[\ØÛÛ\]YHYBˆ[Z]
ÉÚÚ[™	Îˆ	Ü™\İ[	Ë	ÚY	ÎˆY[]K	İ˜[YIÎˆÉØÛÜÙY	ÎˆYK	ØXØÙ\Y	ÎˆÜİ˜XØÙ\Y_JBˆ™]\›‚ˆ[ÙN‚ˆ˜Z\ÙH™[X\ÙQ\œ›ÜŠ	ØÚ[˜WÚÜİİ[šÛ›İÛ—ÛY]Ù	ÊBˆ™\HHÉÚÚ[™	Îˆ	Ü™\İ[	Ë	ÚY	ÎˆY[]K	İ˜[YIÎˆ˜[Y_BˆYˆY]ÙOH	Ú˜\[—ØØ[™Y]IÈ[™Üİ\È›İ›Û™H[™\Ú[œİ[˜ÙJÜİš˜\[—ØØ[™Y]WÜİ]KXİ
N‚ˆ™\VÉÚ˜\[Ø[™Y]SØœÙ\˜][Û‰×HH˜\[—ØØ[™Y]WÛØœÙ\˜][ÛŠÜİš˜\[—ØØ[™Y]WÜİ]KÜİœ[‹\˜[\ÖÉÜİ\	×JBˆ[Z]
™\JBˆ^Ù\˜\ÙQ^Ù\[Ûˆ\È\œ›Ü‚ˆÈH˜[œÜÜ˜Z[\™HX^HÙ[™T“KÒT[[YYX][HY\ˆ\È\œ›Ü‹‚ˆÈ›Û˜XÚÈ]\İš[š\Ú]™[ˆÚ[ˆHÛÛ›Û\ˆ\È[™XYHÛÛ™H]Ø^K‚ˆÚYÛ˜[œÙ]][Y\ŠÚYÛ˜[’USQT—Ô‘PS
Bˆ›ÜˆØ[˜Ù[][Ûˆ[ˆ
ÚYÛ˜[”ÒQÕT“KÚYÛ˜[”ÒQÒTÚYÛ˜[”ÒQĞS“JN‚ˆÚYÛ˜[œÚYÛ˜[
Ø[˜Ù[][Û‹ÚYÛ˜[”ÒQ×ÒQÓŠBˆÛÙHHİŠ\œ›ÜŠHYˆ\Ú[œİ[˜ÙJ\œ›Ü‹™[X\ÙQ\œ›ÜŠH[ÙH	ØÚ[˜WÚÜİÛÜ\˜][Û—Ù˜Z[Y	ÂˆYˆØØ[Ê
K™Ù]
	ÛY]Ù	ÊHOH	Ü™]\™Wİ\›Z[˜[Ø\Ú[XYÙIÈ[™›İ\Ú[œİ[˜ÙJ\œ›Ü‹™[X\ÙQ\œ›ÜŠN‚ˆÛÙHH\›Z[˜[Ø\Ú[XYÙWÙ^Ù\[Û—ØÛÙJ\œ›ÜŠBˆN‚ˆ™\HHÉÚÚ[™	Îˆ	Ù\œ›Ü‰Ë	ÚY	ÎˆØØ[Ê
K™Ù]
	ÚY[]IÊK	ØÛÙIÎˆÛÙ_BˆYˆØØ[Ê
K™Ù]
	ÛY]Ù	ÊHOH	Ü™]\™Wİ\›Z[˜[Ø\Ú[XYÙIÎ‚ˆ™\VÉØ\[XYÙPÛX[\	×HH[XYÙWØÛX[\œ[™[™Ê
HYˆ[XYÙWØÛX[\\È›İ›Û™H[ÙHÂˆ	İ™\œÚ[Û‰ÎˆK	ÚÚ[™	Îˆ	ØÚ[˜K]\›Z[˜[X\Z[XYÙKXÛX[\]ŒIË	ØÛÛ\]Y	Îˆ˜[ÙKˆ	Üİ]\ÉÎˆ	Ü[™[™ÉË	İ[˜Ù\Z[‰Îˆ˜[ÙK	Ù\œ›ÜÛÙIÎˆ	Ü›ÛÙ—Ú[˜[Y	ßBˆYˆÜİ\È›İ›Û™H[™\Ø]ŠÜİ	Üİ\\Ü™\Ü	ÊN‚ˆ™\VÉÜİ\\	×HHÜİœİ\\Ü™\ÜˆYˆÜİ\È›İ›Û™H[™ØØ[Ê
K™Ù]
	ÛY]Ù	ÊH[ˆ
	Ú˜\[—ØØ[™Y]IË	ÜİÚ]Ú	ÊHˆ[™\Ú[œİ[˜ÙJÙ]]ŠÜİ	Ú˜\[—ØØ[™Y]WÙ˜Z[\™IË›Û™JKXİ
N‚ˆ™\VÉÚ˜\[Ø[™Y]Q˜Z[\™I×HHÜİš˜\[—ØØ[™Y]WÙ˜Z[\™BˆYˆ\Ú[œİ[˜ÙJ\œ›Ü‹™[X\ÙQ\œ›ÜŠH[™\Ø]Š\œ›Ü‹	Ü™]Z[™YÙ™[˜ÙIÊN‚ˆ™\VÉÜ™]Z[™Y™[˜ÙI×HH\œ›Ü‹œ™]Z[™YÙ™[˜ÙBˆYˆÜİ\È›İ›Û™H[™ØØ[Ê
K™Ù]
	ÛY]Ù	ÊHOH	ÜÜYY	Î‚ˆYˆÙ]]ŠÜİ	ÚÛYWÜ\ÙWİ[Z[™ÉË›Û™JH\È›İ›Û™N‚ˆ™\VÉÚÛYT\ÙU[Z[™É×HHÜİšÛYWÜ\ÙWİ[Z[™ÂˆN‚ˆÈØ[YH›İ[™YØ[š]^™\ˆ\ÈH™XY[Û›HXYÛ›ÜÚ\ËˆBˆÈœ›ÚÙ[‹ÛZ\ÜÚ[™ÈXYÛ›ÜİXÈ]\İ›İ™\XÙHHØ]IÜÂˆÈÜšYÚ[˜[˜Z[\™HÜˆ™]™[H^\İ[™È›Û˜XÚË‚ˆ™\VÉÜÙ\™\”ÜYY	×HHØ]™YÜÜYYÙXYÛ›ÜÚ\ÊÜİ™\™XİÜKÜİœ[ŠBˆ^Ù\^Ù\[Û‚ˆ\ÜÂˆ[Z]
™\JBˆ^Ù\
œ›ÚÙ[”\Q\œ›Ü‹ÔÑ\œ›ÜŠN‚ˆ\ÜÂˆ˜Z\ÙBˆš[˜[N‚ˆYˆ[XYÙWØÛX[\\È›İ›Û™N‚ˆ[XYÙWØÛX[\˜ÛÜÙJ
BˆYˆ™\ÛÛ™YØÛX[\\È›İ›Û™N‚ˆ™\ÛÛ™YØÛX[\˜ÛÜÙJ
BˆYˆÜİ‚ˆN‚ˆYˆ›İÜİØÛX[\ØÛÛ\]Y‚ˆÜİ˜ÛX[\

Bˆš[˜[N‚ˆYˆÜİ›ØÚÈ\È›İ›Û™N‚ˆÜË˜ÛÜÙJÜİ›ØÚÊB‚‚šYˆ×Û˜[YW×ÈOH	××ÛXZ[—×ÉÎ‚ˆXZ[Š
B‚
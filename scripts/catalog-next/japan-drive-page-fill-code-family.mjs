import * as grouped from './japan-grouped-count-code-scope.mjs';
import * as recovery from './catalog-recovery-code-scope.mjs';
import * as speed from './europe-model-search-speed-code-scope.mjs';
export * from './japan-drive-page-fill-code-scope.mjs';
import * as original from './japan-drive-page-fill-code-scope.mjs';
import * as combined from './japan-drive-page-fill-europe-code-scope.mjs';
import * as search from './europe-model-search-code-scope.mjs';
export const isJapanDrivePageFillProfile=plan=>grouped.isJapanGroupedCountProfile(plan)||recovery.isCatalogRecoveryProfile(plan)||speed.isEuropeModelSearchSpeedProfile(plan)||original.isJapanDrivePageFillProfile(plan)||combined.isJapanDrivePageFillEuropeProfile(plan)||search.isEuropeModelSearchProfile(plan);
export const japanDrivePageFillFamilyExactSourceProof=plan=>grouped.japanGroupedCountIdentity(plan)?grouped.JAPAN_GROUPED_COUNT_EXACT_SOURCE_PROOF:recovery.catalogRecoveryIdentity(plan)?recovery.CATALOG_RECOVERY_EXACT_SOURCE_PROOF:speed.europeModelSearchSpeedIdentity(plan)?speed.EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF:search.europeModelSearchIdentity(plan)?search.EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF:combined.japanDrivePageFillEuropeIdentity(plan)
  ?combined.JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF:original.JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF;

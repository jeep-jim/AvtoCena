export * from './japan-drive-page-fill-code-scope.mjs';
import * as original from './japan-drive-page-fill-code-scope.mjs';
import * as combined from './japan-drive-page-fill-europe-code-scope.mjs';
import * as search from './europe-model-search-code-scope.mjs';
export const isJapanDrivePageFillProfile=plan=>original.isJapanDrivePageFillProfile(plan)||combined.isJapanDrivePageFillEuropeProfile(plan)||search.isEuropeModelSearchProfile(plan);
export const japanDrivePageFillFamilyExactSourceProof=plan=>search.europeModelSearchIdentity(plan)?search.EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF:combined.japanDrivePageFillEuropeIdentity(plan)
  ?combined.JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF:original.JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF;

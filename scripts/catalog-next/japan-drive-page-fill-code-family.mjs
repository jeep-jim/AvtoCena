import {japanLifecycleFor} from './japan-first-results-select.mjs';
import * as successorDrive from './japan-national-successor-scope.mjs';
import * as initialDrive from './japan-national-initial-scope.mjs';
import * as nationalDrive from './japan-national-code-scope.mjs';
import * as identityTitle from './catalog-identity-code-scope.mjs';
import * as driveComplete from './japan-drive-complete-code-scope.mjs';
import * as driveSpeed from './japan-drive-speed-code-scope.mjs';
import * as awd from './catalog-brand-model-awd-code-scope.mjs';
import * as rail from './catalog-rail-code-scope.mjs';
import * as brandModel from './catalog-brand-model-code-scope.mjs';
import * as recovery from './catalog-recovery-code-scope.mjs';
import * as speed from './europe-model-search-speed-code-scope.mjs';
export * from './japan-drive-page-fill-code-scope.mjs';
import * as original from './japan-drive-page-fill-code-scope.mjs';
import * as combined from './japan-drive-page-fill-europe-code-scope.mjs';
import * as search from './europe-model-search-code-scope.mjs';
export const isJapanDrivePageFillProfile=plan=>brandModel.isCatalogBrandModelProfile(plan)||rail.isCatalogRailProfile(plan)||recovery.isCatalogRecoveryProfile(plan)||speed.isEuropeModelSearchSpeedProfile(plan)||original.isJapanDrivePageFillProfile(plan)||combined.isJapanDrivePageFillEuropeProfile(plan)||search.isEuropeModelSearchProfile(plan);
export const japanDrivePageFillFamilyExactSourceProof=plan=>japanLifecycleFor(plan?.runtimeSha).japanNationalIdentity(plan)?japanLifecycleFor(plan?.runtimeSha).JAPAN_NATIONAL_EXACT_SOURCE_PROOF:successorDrive.japanNationalIdentity(plan)?successorDrive.JAPAN_NATIONAL_EXACT_SOURCE_PROOF:nationalDrive.japanNationalIdentity(plan)?nationalDrive.JAPAN_NATIONAL_EXACT_SOURCE_PROOF:initialDrive.japanNationalIdentity(plan)?initialDrive.JAPAN_NATIONAL_EXACT_SOURCE_PROOF:identityTitle.catalogIdentityIdentity(plan)?identityTitle.CATALOG_IDENTITY_EXACT_SOURCE_PROOF:driveComplete.japanDriveCompleteIdentity(plan)?driveComplete.JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF:driveSpeed.japanDriveSpeedIdentity(plan)?driveSpeed.JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF:awd.catalogAwdIdentity(plan)?awd.CATALOG_AWD_EXACT_SOURCE_PROOF:brandModel.catalogBrandModelIdentity(plan)?brandModel.CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF:rail.catalogRailIdentity(plan)?rail.CATALOG_RAIL_EXACT_SOURCE_PROOF:recovery.catalogRecoveryIdentity(plan)?recovery.CATALOG_RECOVERY_EXACT_SOURCE_PROOF:speed.europeModelSearchSpeedIdentity(plan)?speed.EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF:search.europeModelSearchIdentity(plan)?search.EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF:combined.japanDrivePageFillEuropeIdentity(plan)
  ?combined.JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF:original.JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF;

import * as lifecycleDrive from './japan-lifecycle-scope.mjs';
import * as successorDrive from './japan-national-successor-scope.mjs';
import * as initialDrive from './japan-national-initial-scope.mjs';
import * as nationalDrive from './japan-national-code-scope.mjs';
import * as identityTitle from './catalog-identity-code-scope.mjs';
import * as driveComplete from './japan-drive-complete-code-scope.mjs';
import * as driveSpeed from './japan-drive-speed-code-scope.mjs';
import * as freight from './catalog-brand-model-freight-scope.mjs';
import * as preview from './catalog-brand-model-awd-code-scope.mjs';
export * from './catalog-brand-model-freight-scope.mjs';

// All three releases require the full 20-case rail suite. Source & pricing
// validators remain specific to their respective exact commits.
export const isCatalogBrandModelProfile=plan=>lifecycleDrive.isJapanNationalProfile(plan)||freight.isCatalogBrandModelProfile(plan)||preview.isCatalogAwdProfile(plan)||driveSpeed.isJapanDriveSpeedProfile(plan)||driveComplete.isJapanDriveCompleteProfile(plan)||identityTitle.isCatalogIdentityProfile(plan)||successorDrive.isJapanNationalProfile(plan)||nationalDrive.isJapanNationalProfile(plan)||initialDrive.isJapanNationalProfile(plan);
export const catalogBrandModelReceipt=value=>lifecycleDrive.japanNationalReceipt(value)||freight.catalogBrandModelReceipt(value)||preview.catalogAwdReceipt(value)||driveSpeed.japanDriveSpeedReceipt(value)||driveComplete.japanDriveCompleteReceipt(value)||identityTitle.catalogIdentityReceipt(value)||successorDrive.japanNationalReceipt(value)||nationalDrive.japanNationalReceipt(value)||initialDrive.japanNationalReceipt(value);
export const brandModelFixtureSourceHashes=plan=>lifecycleDrive.isJapanNationalProfile(plan)?lifecycleDrive.JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES:successorDrive.isJapanNationalProfile(plan)?successorDrive.JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES:nationalDrive.isJapanNationalProfile(plan)?nationalDrive.JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES:initialDrive.isJapanNationalProfile(plan)?initialDrive.JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES:identityTitle.isCatalogIdentityProfile(plan)?identityTitle.CATALOG_IDENTITY_FIXTURE_SOURCE_HASHES:driveComplete.isJapanDriveCompleteProfile(plan)?driveComplete.JAPAN_DRIVE_COMPLETE_FIXTURE_SOURCE_HASHES:driveSpeed.isJapanDriveSpeedProfile(plan)
  ?driveSpeed.JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES:freight.CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES;
export const brandModelSourceProof=plan=>lifecycleDrive.isJapanNationalProfile(plan)?lifecycleDrive.JAPAN_NATIONAL_EXACT_SOURCE_PROOF:successorDrive.isJapanNationalProfile(plan)?successorDrive.JAPAN_NATIONAL_EXACT_SOURCE_PROOF:nationalDrive.isJapanNationalProfile(plan)?nationalDrive.JAPAN_NATIONAL_EXACT_SOURCE_PROOF:initialDrive.isJapanNationalProfile(plan)?initialDrive.JAPAN_NATIONAL_EXACT_SOURCE_PROOF:identityTitle.isCatalogIdentityProfile(plan)?identityTitle.CATALOG_IDENTITY_EXACT_SOURCE_PROOF:driveComplete.isJapanDriveCompleteProfile(plan)?driveComplete.JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF:driveSpeed.isJapanDriveSpeedProfile(plan)?driveSpeed.JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF:
  preview.isCatalogAwdProfile(plan)?preview.CATALOG_AWD_EXACT_SOURCE_PROOF:freight.CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF;
export const checkedCatalogBrandModelAcceptedPredecessor=current=>
  lifecycleDrive.japanNationalReleaseBindingReady()&&current?.runtimeSha===lifecycleDrive.JAPAN_NATIONAL_RETAINED_RUNTIME
    ?lifecycleDrive.checkedJapanNationalAcceptedPredecessor(current):
  current?.runtimeSha===successorDrive.JAPAN_NATIONAL_RETAINED_RUNTIME
    ?successorDrive.checkedJapanNationalAcceptedPredecessor(current)
    :current?.runtimeSha===nationalDrive.JAPAN_NATIONAL_RETAINED_RUNTIME
    ?nationalDrive.checkedJapanNationalAcceptedPredecessor(current)
    :current?.runtimeSha===initialDrive.JAPAN_NATIONAL_RETAINED_RUNTIME
    ?initialDrive.checkedJapanNationalAcceptedPredecessor(current)
    :current?.runtimeSha===identityTitle.CATALOG_IDENTITY_RETAINED_RUNTIME
    ?identityTitle.checkedCatalogIdentityAcceptedPredecessor(current)
    :current?.runtimeSha===driveComplete.JAPAN_DRIVE_COMPLETE_RETAINED_RUNTIME
    ?driveComplete.checkedJapanDriveCompleteAcceptedPredecessor(current)
    :current?.runtimeSha===driveSpeed.JAPAN_DRIVE_SPEED_RETAINED_RUNTIME
    ?driveSpeed.checkedJapanDriveSpeedAcceptedPredecessor(current)
    :current?.runtimeSha===preview.CATALOG_AWD_RETAINED_RUNTIME
    ?preview.checkedCatalogAwdAcceptedPredecessor(current)
    :freight.checkedCatalogBrandModelAcceptedPredecessor(current);

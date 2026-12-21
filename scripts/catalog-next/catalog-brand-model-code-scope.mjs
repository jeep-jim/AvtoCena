import {japanLifecycleFor} from './japan-first-results-select.mjs';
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
export const isCatalogBrandModelProfile=plan=>japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)||freight.isCatalogBrandModelProfile(plan)||preview.isCatalogAwdProfile(plan)||driveSpeed.isJapanDriveSpeedProfile(plan)||driveComplete.isJapanDriveCompleteProfile(plan)||identityTitle.isCatalogIdentityProfile(plan)||successorDrive.isJapanNationalProfile(plan)||nationalDrive.isJapanNationalProfile(plan)||initialDrive.isJapanNationalProfile(plan);
export const catalogBrandModelReceipt=value=>japanLifecycleFor(value?.release).japanNationalReceipt(value)||freight.catalogBrandModelReceipt(value)||preview.catalogAwdReceipt(value)||driveSpeed.japanDriveSpeedReceipt(value)||driveComplete.japanDriveCompleteReceipt(value)||identityTitle.catalogIdentityReceipt(value)||successorDrive.japanNationalReceipt(value)||nationalDrive.japanNationalReceipt(value)||initialDrive.japanNationalReceipt(value);
export const brandModelFixtureSourceHashes=plan=>japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)?japanLifecycleFor(plan?.runtimeSha).JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES:successorDrive.isJapanNationalProfile(plan)?successorDrive.JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES:nationalDrive.isJapanNationalProfile(plan)?nationalDrive.JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES:initialDrive.isJapanNationalProfile(plan)?initialDrive.JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES:identityTitle.isCatalogIdentityProfile(plan)?identityTitle.CATALOG_IDENTITY_FIXTURE_SOURCE_HASHES:driveComplete.isJapanDriveCompleteProfile(plan)?driveComplete.JAPAN_DRIVE_COMPLETE_FIXTURE_SOURCE_HASHES:driveSpeed.isJapanDriveSpeedProfile(plan)
  ?driveSpeed.JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES:freight.CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES;
export const brandModelSourceProof=plan=>japanLifecycleFor(plan?.runtimeSha).isJapanNationalProfile(plan)?japanLifecycleFor(plan?.runtimeSha).JAPAN_NATIONAL_EXACT_SOURCE_PROOF:successorDrive.isJapanNationalProfile(plan)?successorDrive.JAPAN_NATIONAL_EXACT_SOURCE_PROOF:nationalDrive.isJapanNationalProfile(plan)?nationalDrive.JAPAN_NATIONAL_EXACT_SOURCE_PROOF:initialDrive.isJapanNationalProfile(plan)?initialDrive.JAPAN_NATIONAL_EXACT_SOURCE_PROOF:identityTitle.isCatalogIdentityProfile(plan)?identityTitle.CATALOG_IDENTITY_EXACT_SOURCE_PROOF:driveComplete.isJapanDriveCompleteProfile(plan)?driveComplete.JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF:driveSpeed.isJapanDriveSpeedProfile(plan)?driveSpeed.JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF:
  preview.isCatalogAwdProfile(plan)?preview.CATALOG_AWD_EXACT_SOURCE_PROOF:freight.CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF;
export const checkedCatalogBrandModelAcceptedPredecessor=current=>
  japanLifecycleFor(current?.runtimeSha === '6721b3804bb3d0d5d5668678f90fc0f8b518bab3' ? 'f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296' : current?.runtimeSha === '9c045ef7a64c26c87da07f2534c66087c259b57d' ? '6721b3804bb3d0d5d5668678f90fc0f8b518bab3' : current?.runtimeSha === 'd473c3d1037ed4607bff533a5102596ba202f5ab' ? '9c045ef7a64c26c87da07f2534c66087c259b57d' : null).japanNationalReleaseBindingReady()&&current?.runtimeSha===japanLifecycleFor(current?.runtimeSha === '6721b3804bb3d0d5d5668678f90fc0f8b518bab3' ? 'f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296' : current?.runtimeSha === '9c045ef7a64c26c87da07f2534c66087c259b57d' ? '6721b3804bb3d0d5d5668678f90fc0f8b518bab3' : current?.runtimeSha === 'd473c3d1037ed4607bff533a5102596ba202f5ab' ? '9c045ef7a64c26c87da07f2534c66087c259b57d' : null).JAPAN_NATIONAL_RETAINED_RUNTIME
    ?japanLifecycleFor(current?.runtimeSha === '6721b3804bb3d0d5d5668678f90fc0f8b518bab3' ? 'f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296' : current?.runtimeSha === '9c045ef7a64c26c87da07f2534c66087c259b57d' ? '6721b3804bb3d0d5d5668678f90fc0f8b518bab3' : current?.runtimeSha === 'd473c3d1037ed4607bff533a5102596ba202f5ab' ? '9c045ef7a64c26c87da07f2534c66087c259b57d' : null).checkedJapanNationalAcceptedPredecessor(current):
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

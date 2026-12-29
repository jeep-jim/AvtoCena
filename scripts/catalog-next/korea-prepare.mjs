import {stageM1} from './m1-2027-pricing.mjs';
import {acceptsInvoiceWebReader,catalogReaders,CATALOG_SEARCH_RUNTIME} from './catalog-search-readers.mjs';
import * as recoveryNational from './catalog-recovery-scope.mjs';
import * as acceptedRecoveryNational from './catalog-budget-recovery-accepted-scope.mjs';
import * as firstResults from './japan-first-results-scope.mjs';
import {readDataServingPlan} from './data-serving-plan.mjs';
import * as lifecycleNational from './japan-lifecycle-scope.mjs';
import * as successorNational from './japan-national-successor-scope.mjs';
import * as initialNational from './japan-national-initial-scope.mjs';
import {runtimeCheckoutExecutor} from './runtime-checkout-fetch.mjs';
import {KOREA_PRICING_REPAIR, selectKoreaPricingRepair, verifyKoreaPricingRepairCheckout} from './korea-pricing-runtime-repair.mjs';
import {isJapanNationalProfile,japanNationalBindingReady,JAPAN_NATIONAL_EXACT_SOURCE_PROOF} from './japan-national-code-scope.mjs';
import {isCatalogIdentityProfile,catalogIdentityBindingReady,CATALOG_IDENTITY_EXACT_SOURCE_PROOF} from './catalog-identity-code-scope.mjs';
import {checkoutManagementPreparation,verifyManagementPreparationCheckout} from './management-preparation-runtime.mjs';
import {isJapanDriveCompleteProfile,japanDriveCompleteBindingReady,JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF} from './japan-drive-complete-code-scope.mjs';
import {isJapanDriveSpeedProfile,japanDriveSpeedBindingReady,JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF} from './japan-drive-speed-code-scope.mjs';
import {isCatalogAwdProfile,catalogAwdBindingReady,CATALOG_AWD_EXACT_SOURCE_PROOF} from './catalog-brand-model-awd-code-scope.mjs';
import {isCatalogBrandModelProfile,catalogBrandModelBindingReady,CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF} from './catalog-brand-model-code-scope.mjs';
import {isCatalogRailProfile,catalogRailBindingReady,CATALOG_RAIL_EXACT_SOURCE_PROOF} from './catalog-rail-code-scope.mjs';
import {isCatalogRecoveryProfile,catalogRecoveryBindingReady,CATALOG_RECOVERY_EXACT_SOURCE_PROOF} from './catalog-recovery-code-scope.mjs';
import {isEuropeModelSearchSpeedProfile,europeModelSearchSpeedBindingReady,EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF} from './europe-model-search-speed-code-scope.mjs';
import {isJapanDrivePageFillEuropeProfile,japanDrivePageFillEuropeBindingReady,JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF} from './japan-drive-page-fill-europe-code-scope.mjs';
import {isEuropeModelSearchProfile,europeModelSearchBindingReady,EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF} from './europe-model-search-code-scope.mjs';
import {unwrapEuropeServingPlan} from './europe-serving-continuity.mjs';
import {isEuropeLocalProfile,EUROPE_LOCAL_EXACT_SOURCE_PROOF,europeLocalBindingReady,verifyEuropeLocalPricingProjection} from './europe-code-family.mjs';
import {isJapanDrivePageFillProfile,JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF,japanDrivePageFillBindingReady} from './japan-drive-page-fill-code-scope.mjs';
import {isJapanDriveCountProfile,JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF,japanDriveCountBindingReady} from './japan-drive-count-code-scope.mjs';
import {isGeorgiaGalleryProfile,GEORGIA_GALLERY_EXACT_SOURCE_PROOF,georgiaGalleryBindingReady} from './georgia-gallery-code-scope.mjs';
import {isGeorgiaRecommendationsProfile,GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,georgiaRecommendationsBindingReady} from './georgia-recommendations-code-scope.mjs';
import {isGeorgiaFilterProfile,GEORGIA_FILTER_EXACT_SOURCE_PROOF,georgiaFilterBindingReady} from './georgia-filter-code-scope.mjs';
import {isJapanSharedLinksProfile,JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF,japanSharedLinksBindingReady} from './japan-shared-links-code-scope.mjs';
import {isJapanDriveProfile,JAPAN_DRIVE_EXACT_SOURCE_PROOF,japanDriveBindingReady} from './japan-drive-code-scope.mjs';
import {isGeorgiaUiProfile,GEORGIA_UI_EXACT_SOURCE_PROOF,georgiaUiBindingReady} from './georgia-ui-code-scope.mjs';
import {isGeorgiaPresentationProfile,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF,georgiaPresentationBindingReady} from './georgia-presentation-code-scope.mjs';
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {createKoreaSourceIdentity,KOREA_SOURCE_SCOPE,koreaSourceRoot} from './korea-contract.mjs';
import {collectKoreaSource} from './korea-intake.mjs';
import {createKoreaPrefetchedPaidSourceAdapter} from './korea-source-adapter.mjs';
import {createKoreaCollectionGuard,koreaStorageDiagnostic} from './korea-collection-guard.mjs';
import {createKoreaSourceDiskCapture} from './korea-source-disk.mjs';
import {saveKoreaSourceArchive} from './korea-source-archive.mjs';
import {validateKoreaCompleteSourceReference,restoreKoreaCompleteSource} from './korea-source-reuse.mjs';
import {safeKoreaImmutableDiagnostic} from './korea-immutable-write.mjs';
import {isKoreaSourceReadFailureCode} from './korea-cycle-recovery.mjs';
import {materializeKoreaRuntimeContext,createKoreaRuntimeReader} from './korea-runtime-context.mjs';
import {managementArchiveInputs} from './runtime-management-context.mjs';
import {createPrivateKoreaGenerationStorage} from './korea-private-storage.mjs';
import {savePrivateKoreaGeneration} from './korea-private-generation.mjs';
import {isKoreaLocalProfile,verifyKoreaLocalReviewedSource,verifyKoreaLocalPricingProjection} from './korea-local-code-scope.mjs';
import {isUaeLocalProfile,UAE_LOCAL_RETAINED_SERVING_PLAN,UAE_LOCAL_EXACT_SOURCE_PROOF,
  uaeLocalBindingReady} from './uae-local-code-scope.mjs';
import {isGreenLocalProfile,GREEN_LOCAL_RETAINED_SERVING_PLAN,GREEN_LOCAL_EXACT_SOURCE_PROOF,
  greenLocalBindingReady,verifyGreenLocalPricingProjection} from './green-local-code-scope.mjs';
import {isGeorgiaLocalProfile,GEORGIA_LOCAL_RETAINED_SERVING_PLAN,GEORGIA_LOCAL_EXACT_SOURCE_PROOF,
  georgiaLocalBindingReady,verifyGeorgiaLocalPricingProjection} from './georgia-local-code-scope.mjs';

const execute = runtimeCheckoutExecutor('korea', promisify(execFile)), hash = bytes => createHash('sha256').update(bytes).digest('hex');
const need = (v,c) => { if (!v) throw Error('korea_prepare_' + c); };
const safe = error => /^[a-z][a-z0-9_:-]{2,160}$/.test(error?.message ?? '') ? error.message : 'korea_prepare_failed';
const systemPath = path.dirname(process.execPath) + ':/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';

export async function readKoreaPlans(root) {
  const [plan,publishedServingCodePlan] = await Promise.all([
    fs.readFile(path.join(root,'.github/operations/catalog-next/korea-serving-plan.json'),'utf8').then(JSON.parse),
    readDataServingPlan(root,'korea')
  ]);
  const {servingCodePlan,europeServingCodePlan,europeServingPlans}=unwrapEuropeServingPlan(publishedServingCodePlan);
  const gallerySuccessor=isGeorgiaGalleryProfile(servingCodePlan);
  const drivePageFillSuccessor=isJapanDrivePageFillProfile(servingCodePlan);
  const driveCountSuccessor=drivePageFillSuccessor||isJapanDriveCountProfile(servingCodePlan);
  const driveSuccessor=driveCountSuccessor||isJapanDriveProfile(servingCodePlan);
  const recommendationsSuccessor=gallerySuccessor||driveSuccessor||isGeorgiaRecommendationsProfile(servingCodePlan);
  const filterSuccessor=isGeorgiaFilterProfile(servingCodePlan),japanSuccessor=recommendationsSuccessor||isJapanSharedLinksProfile(servingCodePlan);
  const georgiaSuccessor = japanSuccessor||filterSuccessor||isGeorgiaLocalProfile(servingCodePlan);
  const greenServingPlan = georgiaSuccessor ? GEORGIA_LOCAL_RETAINED_SERVING_PLAN : servingCodePlan;
  if (georgiaSuccessor) need(servingCodePlan.version === 1 && servingCodePlan.market === 'china'
    && servingCodePlan.minimumYear === 2014
    && servingCodePlan.pricingRuntimeSha === greenServingPlan.pricingRuntimeSha
    && servingCodePlan.pricingRuntimeTree === greenServingPlan.pricingRuntimeTree
    && JSON.stringify(servingCodePlan.encyclopedia) === JSON.stringify(greenServingPlan.encyclopedia),'serving_plan_binding');
  const greenSuccessor = isGreenLocalProfile(greenServingPlan);
  const predecessorPlan = greenSuccessor ? GREEN_LOCAL_RETAINED_SERVING_PLAN : greenServingPlan;
  if (greenSuccessor) need(greenServingPlan.version === 1 && greenServingPlan.market === 'china'
    && greenServingPlan.minimumYear === 2014
    && greenServingPlan.pricingRuntimeSha === predecessorPlan.pricingRuntimeSha
    && greenServingPlan.pricingRuntimeTree === predecessorPlan.pricingRuntimeTree
    && JSON.stringify(greenServingPlan.encyclopedia) === JSON.stringify(predecessorPlan.encyclopedia),'serving_plan_binding');
  const successor = isUaeLocalProfile(predecessorPlan);
  const codePlan = successor ? UAE_LOCAL_RETAINED_SERVING_PLAN : predecessorPlan;
  if (successor) need(predecessorPlan.version === 1 && predecessorPlan.market === 'china'
    && predecessorPlan.minimumYear === 2014
    && predecessorPlan.pricingRuntimeSha === codePlan.pricingRuntimeSha
    && predecessorPlan.pricingRuntimeTree === codePlan.pricingRuntimeTree
    && JSON.stringify(predecessorPlan.encyclopedia) === JSON.stringify(codePlan.encyclopedia),'serving_plan_binding');
  need(plan?.version === 1 && plan.market === 'korea' && plan.minimumYear === 2015 && plan.intervalHours === 48
    && isKoreaLocalProfile(codePlan) && plan.runtimeSha === codePlan.runtimeSha && plan.runtimeTree === codePlan.runtimeTree
    && plan.retainedRuntime === codePlan.retainedRuntime
    && JSON.stringify(plan.encyclopedia) === JSON.stringify(codePlan.encyclopedia),'plan_binding');
  if (Object.hasOwn(plan,'bootstrapSourceArchive')) validateKoreaCompleteSourceReference(plan.bootstrapSourceArchive);
  // Pricing remains on exact accepted a230. Reviewed serving successors admit
  // the same frozen Korea data through byte-identical reader/query modules.
  const uiSuccessor=japanSuccessor||filterSuccessor||isGeorgiaUiProfile(servingCodePlan);
  const presentationSuccessor=uiSuccessor||isGeorgiaPresentationProfile(servingCodePlan);
  const servingRuntimeShas = georgiaSuccessor ? [plan.runtimeSha,predecessorPlan.runtimeSha,greenServingPlan.runtimeSha,...(presentationSuccessor?[GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(uiSuccessor?[GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanSuccessor||filterSuccessor?[GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(japanSuccessor?[GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(recommendationsSuccessor?[JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha]:[]),...((driveSuccessor||gallerySuccessor)?[GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(driveCountSuccessor?[JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(drivePageFillSuccessor?[JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeSha]:[]),servingCodePlan.runtimeSha]
    : greenSuccessor ? [plan.runtimeSha,predecessorPlan.runtimeSha,servingCodePlan.runtimeSha]
    : successor ? [plan.runtimeSha,servingCodePlan.runtimeSha] : [plan.runtimeSha];
  if(europeServingCodePlan){servingRuntimeShas.push(...(europeServingPlans??[europeServingCodePlan]).map(plan=>plan.runtimeSha));koreaServingObservationParameters(servingRuntimeShas);}
  return {plan,codePlan,servingCodePlan:publishedServingCodePlan,inheritedServingCodePlan:servingCodePlan,greenServingPlan,servingRuntimeShas:catalogReaders(servingRuntimeShas)};
}

export function koreaServingObservationParameters(runtimeShas) {
  if(Array.isArray(runtimeShas)&&runtimeShas.length===28&&runtimeShas.at(-1)===CATALOG_SEARCH_RUNTIME){
    need(runtimeShas.at(-2)===recoveryNational.JAPAN_NATIONAL_RUNTIME,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));
    return {runtimeShas:[...runtimeShas]};
  }
  need(Array.isArray(runtimeShas) && runtimeShas.length >= 1 && runtimeShas.length <= 27
    && runtimeShas.every(value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)),'serving_runtime_choices');
  if (runtimeShas.length === 1) return {runtimeSha:runtimeShas[0]};
  if(runtimeShas.at(-1)===recoveryNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF?.runtimeSha){
    need(recoveryNational.japanNationalBindingReady()&&runtimeShas.length===27
      &&runtimeShas.at(-2)===recoveryNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===acceptedRecoveryNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF?.runtimeSha){
    need(acceptedRecoveryNational.japanNationalBindingReady()&&runtimeShas.length===26
      &&runtimeShas.at(-2)===acceptedRecoveryNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===firstResults.JAPAN_NATIONAL_EXACT_SOURCE_PROOF?.runtimeSha){
    need(firstResults.japanNationalBindingReady()&&runtimeShas.length===25
      &&runtimeShas.at(-2)===firstResults.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===lifecycleNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF?.runtimeSha){
    need(lifecycleNational.japanNationalBindingReady()&&runtimeShas.length===24
      &&runtimeShas.at(-2)===lifecycleNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===successorNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha){
    need(successorNational.japanNationalBindingReady()&&runtimeShas.length===23
      &&runtimeShas.at(-2)===successorNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha){
    need(japanNationalBindingReady()&&runtimeShas.length===22
      &&runtimeShas.at(-2)===JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===initialNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeSha){
    need(initialNational.japanNationalBindingReady()&&runtimeShas.length===21
      &&runtimeShas.at(-2)===initialNational.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===CATALOG_IDENTITY_EXACT_SOURCE_PROOF.runtimeSha){
    need(catalogIdentityBindingReady()&&runtimeShas.length===20
      &&runtimeShas.at(-2)===CATALOG_IDENTITY_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.runtimeSha){
    need(japanDriveCompleteBindingReady()&&runtimeShas.length===19
      &&runtimeShas.at(-2)===JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF.runtimeSha){
    need(japanDriveSpeedBindingReady()&&runtimeShas.length===18
      &&runtimeShas.at(-2)===JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===CATALOG_AWD_EXACT_SOURCE_PROOF.runtimeSha){
    need(catalogAwdBindingReady()&&runtimeShas.length===17
      &&runtimeShas.at(-2)===CATALOG_AWD_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.runtimeSha){
    need(catalogBrandModelBindingReady()&&runtimeShas.length===16
      &&runtimeShas.at(-2)===CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===CATALOG_RAIL_EXACT_SOURCE_PROOF.runtimeSha){
    need(catalogRailBindingReady()&&runtimeShas.length===15
      &&runtimeShas.at(-2)===CATALOG_RAIL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===CATALOG_RECOVERY_EXACT_SOURCE_PROOF.runtimeSha){
    need(catalogRecoveryBindingReady()&&runtimeShas.length===14
      &&runtimeShas.at(-2)===CATALOG_RECOVERY_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF.runtimeSha){
    need(europeModelSearchSpeedBindingReady()&&runtimeShas.length===14
      &&runtimeShas.at(-2)===EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF.runtimeSha){
    need(europeModelSearchBindingReady()&&runtimeShas.length===14
      &&runtimeShas.at(-2)===EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.at(-1)===JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.runtimeSha){
    need(japanDrivePageFillEuropeBindingReady()&&runtimeShas.length===13
      &&runtimeShas.at(-2)===JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  need(runtimeShas.length <= 12,'serving_runtime_choices');
  if(runtimeShas.at(-1)===EUROPE_LOCAL_EXACT_SOURCE_PROOF.runtimeSha){
    need(europeLocalBindingReady()&&runtimeShas.length===12
      &&runtimeShas.at(-2)===EUROPE_LOCAL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.length === 12){
    need(japanDrivePageFillBindingReady()&&runtimeShas.at(-1)===JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF.runtimeSha
      &&runtimeShas.at(-2)===JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.length === 11){
    need(japanDriveCountBindingReady()&&runtimeShas.at(-1)===JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.runtimeSha
      &&runtimeShas.at(-2)===JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,-1));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.length === 10&&runtimeShas.at(-1)===GEORGIA_GALLERY_EXACT_SOURCE_PROOF.runtimeSha){
    need(georgiaGalleryBindingReady()&&runtimeShas[8]===GEORGIA_GALLERY_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,9));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.length === 10){
    need(japanDriveBindingReady()&&runtimeShas[9]===JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha
      &&runtimeShas[8]===JAPAN_DRIVE_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,9));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.length === 9){
    need(georgiaRecommendationsBindingReady()&&runtimeShas[8]===GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha
      &&runtimeShas[7]===GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,8));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.length === 8){
    need(japanSharedLinksBindingReady()&&runtimeShas[7]===JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha
      &&runtimeShas[6]===JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,7));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.length === 7){
    need(georgiaFilterBindingReady()&&runtimeShas[6]===GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha
      &&runtimeShas[5]===GEORGIA_FILTER_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,6));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.length === 6){
    need(georgiaUiBindingReady()&&runtimeShas[5]===GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha
      &&runtimeShas[4]===GEORGIA_UI_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,5));return {runtimeShas:[...runtimeShas]};
  }
  if(runtimeShas.length === 5){
    need(georgiaPresentationBindingReady()&&runtimeShas[4]===GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha
      &&runtimeShas[3]===GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.retainedRuntime,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,4));return {runtimeShas:[...runtimeShas]};
  }
  if (runtimeShas.length === 4) {
    need(georgiaLocalBindingReady() && isGreenLocalProfile(GEORGIA_LOCAL_RETAINED_SERVING_PLAN)
      && runtimeShas[3] === GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha
      && runtimeShas[2] === GEORGIA_LOCAL_RETAINED_SERVING_PLAN.runtimeSha
      && new Set(runtimeShas).size === 4,'serving_runtime_choices');
    koreaServingObservationParameters(runtimeShas.slice(0,3));
    return {runtimeShas:[...runtimeShas]};
  }
  if (runtimeShas.length === 3) {
    need(greenLocalBindingReady() && uaeLocalBindingReady() && isUaeLocalProfile(GREEN_LOCAL_RETAINED_SERVING_PLAN)
      && runtimeShas[0] === UAE_LOCAL_RETAINED_SERVING_PLAN.runtimeSha
      && runtimeShas[1] === GREEN_LOCAL_RETAINED_SERVING_PLAN.runtimeSha
      && runtimeShas[2] === GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeSha
      && new Set(runtimeShas).size === 3,'serving_runtime_choices');
    return {runtimeShas:[...runtimeShas]};
  }
  need(uaeLocalBindingReady() && runtimeShas[0] === UAE_LOCAL_RETAINED_SERVING_PLAN.runtimeSha
    && runtimeShas[1] === UAE_LOCAL_EXACT_SOURCE_PROOF.runtimeSha
    && runtimeShas[0] !== runtimeShas[1],'serving_runtime_choices');
  return {runtimeShas:[...runtimeShas]};
}

export function checkedKoreaServingRuntimeObservation(observed,runtimeShas) {
  koreaServingObservationParameters(runtimeShas);
  need(observed?.version === 1 && observed.kind === 'korea-host-observation-v1'
    && acceptsInvoiceWebReader(runtimeShas,observed.runtimeSha),'serving_runtime_observation');
  return observed.runtimeSha;
}

/** Prepare the data-only successor after the historical checkout proved its
 * original runtime and all inherited reader bindings. */
export async function checkoutKoreaPricingRepair({directory,plan,runnerTemp}) {
  const repair = selectKoreaPricingRepair(plan);
  if (repair === plan) return;
  const repairedRoot = path.join(runnerTemp,'korea-runtime-' + repair.runtimeSha);
  const git = async args => (await execute('/usr/bin/git',args,{cwd:directory,env:{PATH:systemPath,GIT_TERMINAL_PROMPT:'0'},
    maxBuffer:32*1024**2,timeout:180000})).stdout;
  await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
    '--depth=2','https://github.com/jeep-jim/AvtoCena.git',repair.runtimeSha]);
  await git(['worktree','add','--quiet','--detach',repairedRoot,repair.runtimeSha]);
  await verifyKoreaPricingRepairCheckout(args => git(['-C',repairedRoot,...args]));
  await execute('npm',['ci','--no-audit','--no-fund'],{cwd:repairedRoot,env:{PATH:systemPath},
    maxBuffer:2*1024**2,timeout:300000});
}

export async function checkoutKoreaRuntime({root,runnerTemp,install = true}) {
  const {plan,codePlan,servingCodePlan:publishedServingCodePlan,inheritedServingCodePlan,greenServingPlan} = await readKoreaPlans(root);
  const servingCodePlan=inheritedServingCodePlan??publishedServingCodePlan;
  const directory = path.join(runnerTemp,'korea-runtime-' + plan.runtimeSha);
  await fs.mkdir(directory,{mode:0o700});
  const git = async args => (await execute('/usr/bin/git',args,{cwd:directory,env:{PATH:systemPath,GIT_TERMINAL_PROMPT:'0'},
    maxBuffer:32*1024**2,timeout:180000})).stdout;
  await git(['init','--quiet']);
  await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
    '--depth=2','https://github.com/jeep-jim/AvtoCena.git',plan.runtimeSha]);
  await git(['checkout','--quiet','--detach',plan.runtimeSha]);
  need(String(await git(['rev-parse','HEAD^{tree}'])).trim() === plan.runtimeTree,'runtime_tree');
  await verifyKoreaLocalReviewedSource({git,plan:codePlan});
  await verifyKoreaLocalPricingProjection({git,plan:codePlan});
  if (isGreenLocalProfile(greenServingPlan)) {
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      '--depth=2','https://github.com/jeep-jim/AvtoCena.git',greenServingPlan.runtimeSha]);
    await verifyGreenLocalPricingProjection({git,plan:greenServingPlan});
    need(String(await git(['rev-parse','HEAD'])).trim() === plan.runtimeSha,'pricing_runtime_changed');
    await git(['diff','--quiet','--no-ext-diff','HEAD','--']);
  }
  if (isGeorgiaLocalProfile(servingCodePlan)) {
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      isJapanDriveCountProfile(servingCodePlan)?'--depth=4':isJapanDrivePageFillProfile(servingCodePlan)?'--depth=5':isGeorgiaGalleryProfile(servingCodePlan)?'--depth=4':isJapanDriveProfile(servingCodePlan)?'--depth=3':'--depth=2','https://github.com/jeep-jim/AvtoCena.git',servingCodePlan.runtimeSha]);
    await verifyGeorgiaLocalPricingProjection({git,plan:servingCodePlan});
    need(String(await git(['rev-parse','HEAD'])).trim() === plan.runtimeSha,'pricing_runtime_changed');
    await git(['diff','--quiet','--no-ext-diff','HEAD','--']);
  }
  if(inheritedServingCodePlan&&inheritedServingCodePlan!==publishedServingCodePlan){
    need(isEuropeLocalProfile(publishedServingCodePlan),'serving_plan_binding');
    await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules',
      recoveryNational.isJapanNationalProfile(publishedServingCodePlan)?'--depth=20':acceptedRecoveryNational.isJapanNationalProfile(publishedServingCodePlan)?'--depth=19':firstResults.isJapanNationalProfile(publishedServingCodePlan)?'--depth=18':lifecycleNational.isJapanNationalProfile(publishedServingCodePlan)?'--depth=17':successorNational.isJapanNationalProfile(publishedServingCodePlan)?'--depth=16':isJapanNationalProfile(publishedServingCodePlan)?'--depth=15':initialNational.isJapanNationalProfile(publishedServingCodePlan)?'--depth=14':isCatalogIdentityProfile(publishedServingCodePlan)?'--depth=13':isJapanDriveCompleteProfile(publishedServingCodePlan)?'--depth=12':isJapanDriveSpeedProfile(publishedServingCodePlan)?'--depth=11':isCatalogAwdProfile(publishedServingCodePlan)?'--depth=10':isCatalogBrandModelProfile(publishedServingCodePlan)?'--depth=9':isCatalogRailProfile(publishedServingCodePlan)?'--depth=8':isCatalogRecoveryProfile(publishedServingCodePlan)?'--depth=7':isEuropeModelSearchSpeedProfile(publishedServingCodePlan)?'--depth=7':isEuropeModelSearchProfile(publishedServingCodePlan)?'--depth=7':isJapanDrivePageFillEuropeProfile(publishedServingCodePlan)?'--depth=6':'--depth=2','https://github.com/jeep-jim/AvtoCena.git',publishedServingCodePlan.runtimeSha]);
    await verifyEuropeLocalPricingProjection({git,plan:publishedServingCodePlan});
    need(String(await git(['rev-parse','HEAD'])).trim()===plan.runtimeSha,'pricing_runtime_changed');
    await git(['diff','--quiet','--no-ext-diff','HEAD','--']);
  }
  const preparation = await checkoutManagementPreparation({git,runnerTemp,plan,servingPlan:publishedServingCodePlan});
  for (const cwd of [directory,...(preparation?.directories ?? [])])
    if (install) await execute('npm',['ci','--no-audit','--no-fund'],{cwd,env:{PATH:systemPath},maxBuffer:2*1024**2,timeout:300000});
  return {directory,plan,codePlan,preparation};
}

export async function sealKoreaFile(filename) {
  const before = await fs.lstat(filename); need(before.isFile() && !before.isSymbolicLink() && before.nlink === 1,'file_type');
  const sum = createHash('sha256'); let bytes = 0;
  for await (const part of createReadStream(filename)) { bytes += part.length; sum.update(part); }
  const after = await fs.lstat(filename);
  need(before.dev === after.dev && before.ino === after.ino && before.size === bytes && after.size === bytes
    && before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs,'file_changed');
  return {name:path.basename(filename),bytes,sha256:sum.digest('hex')};
}

/** One complete, offline-priced source generation. No live pointer changes or
 * deletion are available until every source page, report and city is ready. */
export async function prepareKoreaGeneration({root,runtimeRoot,runnerTemp,plan,owner,storage,environment = process.env,
  assertAuthority,onProgress = () => {},deadlineAt,sourceReference}) {
  let recoveryScope = 'source';
  try {
    need(typeof assertAuthority === 'function' && plan.market === 'korea' && plan.minimumYear === 2015,'arguments');
    if (Object.hasOwn(plan,'preparationBinding')) await verifyManagementPreparationCheckout(runtimeRoot,plan);
    if (plan.runtimeSha === KOREA_PRICING_REPAIR.runtimeSha)
      await verifyKoreaPricingRepairCheckout(async args => (await execute('/usr/bin/git',args,
        {cwd:runtimeRoot,env:{PATH:systemPath,GIT_TERMINAL_PROMPT:'0'},maxBuffer:32*1024**2,timeout:30000})).stdout);
    let identity = createKoreaSourceIdentity({runId:owner.runId,attempt:owner.attempt,producerSha:owner.revision,scope:KOREA_SOURCE_SCOPE});
    const directory = path.join(runnerTemp,'korea-work-' + owner.runId + '-' + owner.attempt);
    try { await fs.mkdir(directory,{mode:0o700}); } catch (error) { if (error?.code !== 'EEXIST') throw error; }
    const directoryStat = await fs.lstat(directory);
    need(directoryStat.isDirectory() && !directoryStat.isSymbolicLink() && (directoryStat.mode & 0o077) === 0
      && directoryStat.uid === process.getuid() && await fs.realpath(directory) === directory,'work_directory');
    const policy = JSON.parse(await fs.readFile(path.join(root,'data/catalog/refresh-policy-v1.json')));
    let controlFailure;
    const {checkOwner,assertEnabled} = createKoreaCollectionGuard({assertAuthority,
      readControls:() => storage.readControls(),policy,onFailure:detail => {controlFailure=detail;onProgress(detail);}});
    await assertEnabled(true);
    let summary,local;
    if (sourceReference !== undefined) {
      onProgress({phase:'korea_source_reuse_started',minimumYear:2015});
      const restored = await restoreKoreaCompleteSource({reference:sourceReference,storage:storage.source,
        outputDirectory:path.join(directory,'source'),assertAuthority:assertEnabled,onProgress,deadlineAt});
      ({identity,summary,local} = restored);
    } else {
      const capture = await createKoreaSourceDiskCapture({identity,directory:path.join(directory,'source')});
      const prefetched = createKoreaPrefetchedPaidSourceAdapter({apiKey:environment.AUTO_API_ENCAR_KEY,fetchImpl:fetch,
        assertEnabled,deadlineAt,requestDelayMs:200,startPage:capture.progress.nextPage ?? capture.progress.pages + 1});
      let pages = capture.progress.pages,providerRows = capture.progress.count,providerErrorCode;
      onProgress(pages > 0 ? {phase:'korea_source_resumed',minimumYear:2015,pages,rows:providerRows,
        nextPage:capture.progress.nextPage,sourceComplete:capture.progress.sourceComplete}
        : {phase:'korea_source_started',minimumYear:2015});
      let captureError;
      try { summary = await collectKoreaSource({identity,storage:capture.storage,assertEnabled:checkOwner,deadlineAt,
        now:() => new Date().toISOString(),request:async descriptor => {
          let value;
          try { value = await prefetched.request(descriptor); }
          catch (error) { providerErrorCode = /^auto_api_[a-z0-9_]{1,120}$/.test(error?.message ?? '') ? error.message : undefined; throw error; }
          pages++;
          if (Array.isArray(value?.result)) providerRows += value.result.length;
          if (pages === 1 || pages % 10 === 0) onProgress({phase:'korea_source_pages',pages,providerRows});
          return value;
        }}); } catch (error) { captureError = error; }
      finally { try { await prefetched.close(); } catch (error) { captureError ??= error; } }
      if (captureError) {
        const primaryControlFailure = isKoreaSourceReadFailureCode(captureError.message)
          && (providerErrorCode === undefined || providerErrorCode === 'auto_api_transport_failed') ? controlFailure : null;
        captureError.koreaPreparation = {...(primaryControlFailure ?? {phase:'source_capture'}),providerPages:pages,providerRows,
          ...(providerErrorCode ? {providerErrorCode} : {})}; throw captureError;
      }
      need(summary.sourceComplete === true,'source_incomplete');
      local = await capture.seal(summary);
      onProgress({phase:'korea_source_complete',pages:summary.pages,rows:summary.count});
      await assertEnabled(true);
      try {
        const archived = await saveKoreaSourceArchive({identity,local,storage:storage.source,
          assertAuthority:assertEnabled,onProgress,deadlineAt});
        need(archived.sourceReceiptSha256 === summary.completeSha256,'source_archive_binding');
        onProgress({phase:'korea_source_archived',pages:summary.pages,rows:summary.count,
          receiptSha256:archived.receiptSha256,physicalObjects:archived.physicalObjects.length});
      } catch (error) {
        const primaryControlFailure = isKoreaSourceReadFailureCode(error.message) ? controlFailure : null;
        error.koreaPreparation = {...(primaryControlFailure ?? {phase:'source_archive'}),providerPages:pages,providerRows};
        const diagnostic=koreaStorageDiagnostic(error);if(diagnostic)error.koreaPreparation.storageDiagnostic=diagnostic;
        const immutable=safeKoreaImmutableDiagnostic(error?.immutableDiagnostic);if(immutable)error.koreaPreparation.immutableDiagnostic=immutable;
        throw error;
      }
    }
    await assertEnabled(true);
    recoveryScope = 'post_source';
    const calculator = stageM1(runtimeRoot,plan.runtimeSha,directory);
    const context = await materializeKoreaRuntimeContext({runtimeRoot,runtimeSha:plan.runtimeSha,m1:calculator.proof,
      encyclopedia:plan.encyclopedia,outputDirectory:path.join(directory,'context'),
      readObject:createKoreaRuntimeReader({credentials:{accessKeyId:environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,
        secretAccessKey:environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY}})});
    const generationId = `gen_korea_${owner.runId}_${owner.attempt}`,outputDirectory = path.join(directory,'generation');
    const config = {version:1,runtimeRoot:calculator.target,runtimeSha:plan.runtimeSha,contextDirectory:context.paths.directory,
      contextReceiptSha256:context.receiptSha256,sourceInput:local.filename,sourceInputSha256:local.sha256,
      generationId,outputDirectory};
    const input = Buffer.from(JSON.stringify(config)),filename = path.join(directory,'PRICING_INPUT.json');
    await fs.writeFile(filename,input,{flag:'wx',mode:0o600});
    const status = await new Promise((resolve,reject) => {
      const child = spawn(process.execPath,[path.join(root,'scripts/run-node-with-resources.mjs'),'--import',
        pathToFileURL(path.join(root,'node_modules/tsx/dist/loader.mjs')).href,path.join(root,'scripts/catalog-next/korea-pricing-entry.mjs'),filename],
      {cwd:context.paths.directory,env:{PATH:systemPath,NODE_ENV:'production',JSON_STORAGE_DRIVER:'local',TZ:'Asia/Krasnoyarsk',
        KOREA_PRICING_INPUT_SHA256:hash(input),AVTOCENA_CALCULATION_VERSION:context.receipt.calculationVersion},stdio:['ignore','inherit','pipe']});
      child.stderr.on('data',() => {});
      child.once('error',() => reject(Error('korea_prepare_worker_start')));
      child.once('close',resolve);
    });
    const result = JSON.parse(await fs.readFile(path.join(outputDirectory,'PRICING_RESULT.json')));
    need(status === 0 && result.completed === true && result.runtimeSha === plan.runtimeSha && result.generationId === generationId,
      /^[a-z][a-z0-9_:-]{2,160}$/.test(result.errorCode ?? '') ? result.errorCode : 'pricing_failed');
    await assertEnabled(true);
    const manifestRaw = await fs.readFile(path.join(outputDirectory,'GENERATION.json')),manifest = JSON.parse(manifestRaw);
    need(hash(manifestRaw) === result.manifestSha256 && manifest.minimumYear === 2015
      && manifest.rows > 0 && manifest.prepared === true,'manifest');
    const files = Object.fromEntries([...Object.values(manifest.files).map(row => row.name),'query.sqlite','GENERATION.json']
      .map(name => [name,path.join(outputDirectory,name)]));
    for (const [name,contextPath] of [['korea-market.json','markets/markets.json'],['exchange-rates.json','fees/exchange-rates.json'],
      ['editorial.json','catalog-editorial/current.json'],['encyclopedia.json','knowledge/encyclopedia/calculation-v1.json']])
      files[name] = path.join(context.paths.data,contextPath);
    const managementArchive = await managementArchiveInputs(context);
    Object.assign(files,managementArchive.files);
    const sourceDescriptor = await sealKoreaFile(files['SOURCE.json']);
    const saved = await savePrivateKoreaGeneration({storage:createPrivateKoreaGenerationStorage({owner,storage}),owner,files,
      binding:{market:'korea',generationId,runtimeSha:plan.runtimeSha,sourceDescriptorSha256:sourceDescriptor.sha256,
        generationManifestSha256:result.manifestSha256},assertAuthority:assertEnabled,onProgress,deadlineAt});
    managementArchive.verify(saved.receipt);
    const reference = {generationId,manifestSha256:result.manifestSha256,sourceObservedAt:manifest.sourceObservedAt,
      pricingAsOf:manifest.pricingAsOf,sourceRoot:koreaSourceRoot(identity),sourceReceiptSha256:summary.completeSha256,
      receiptSha256:saved.receiptSha256,runtimeSha:plan.runtimeSha,owner};
    return {reference,manifest,paths:files,receipt:saved.receipt,receiptSha256:saved.receiptSha256,
      sourceRows:summary.count,rows:manifest.rows,directory};
  } catch (error) {
    if (error?.koreaPreparation) error.koreaPreparation = {...error.koreaPreparation,recoveryScope};
    throw error;
  }
}

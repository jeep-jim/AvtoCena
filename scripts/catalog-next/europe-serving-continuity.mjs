import * as recoveryNational from './catalog-recovery-scope.mjs';
import * as acceptedRecoveryNational from './catalog-budget-recovery-accepted-scope.mjs';
import * as firstResults from './japan-first-results-scope.mjs';
import * as lifecycleNational from './japan-lifecycle-scope.mjs';
import * as successorNational from './japan-national-successor-scope.mjs';
import * as initialNational from './japan-national-initial-scope.mjs';
import {isJapanNationalProfile} from './japan-national-code-scope.mjs';
import {isCatalogIdentityProfile} from './catalog-identity-code-scope.mjs';
import {isJapanDriveCompleteProfile} from './japan-drive-complete-code-scope.mjs';
import {isJapanDriveSpeedProfile} from './japan-drive-speed-code-scope.mjs';
import {isCatalogAwdProfile} from './catalog-brand-model-awd-code-scope.mjs';
import {isCatalogBrandModelProfile} from './catalog-brand-model-code-scope.mjs';
import {isCatalogRailProfile} from './catalog-rail-code-scope.mjs';
import {isEuropeLocalProfile,EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_RETAINED_SERVING_PLAN,europeLocalRetainedServingPlan,europeLocalServingHistory} from './europe-code-family.mjs';

/** Existing markets keep their exact pricing plan. Only the reviewed Europe
 * reader successor may extend their known serving-process history. */
export function unwrapEuropeServingPlan(publishedPlan){
  if(publishedPlan?.codeScope!==EUROPE_LOCAL_CODE_SCOPE&&!recoveryNational.isJapanNationalProfile(publishedPlan)&&!acceptedRecoveryNational.isJapanNationalProfile(publishedPlan)&&!firstResults.isJapanNationalProfile(publishedPlan)&&!lifecycleNational.isJapanNationalProfile(publishedPlan)&&!successorNational.isJapanNationalProfile(publishedPlan))return {servingCodePlan:publishedPlan,europeServingCodePlan:null};
  const predecessor=europeLocalRetainedServingPlan(publishedPlan);
  if(!isEuropeLocalProfile(publishedPlan)||publishedPlan.version!==1||publishedPlan.market!=='china'
    ||publishedPlan.minimumYear!==2014||publishedPlan.retainedRuntime!==predecessor.runtimeSha
    ||publishedPlan.pricingRuntimeSha!==predecessor.pricingRuntimeSha||publishedPlan.pricingRuntimeTree!==predecessor.pricingRuntimeTree
    ||JSON.stringify(publishedPlan.encyclopedia)!==JSON.stringify(predecessor.encyclopedia))
    throw Error('europe_continuity_serving_plan_binding');
  const history=europeLocalServingHistory(publishedPlan);
  if(recoveryNational.isJapanNationalProfile(publishedPlan)&&history.length===16
    ||acceptedRecoveryNational.isJapanNationalProfile(publishedPlan)&&history.length===15
    ||firstResults.isJapanNationalProfile(publishedPlan)&&history.length===14
    ||lifecycleNational.isJapanNationalProfile(publishedPlan)&&history.length===13
    ||successorNational.isJapanNationalProfile(publishedPlan)&&history.length===12
    ||isJapanNationalProfile(publishedPlan)&&history.length===11
    ||initialNational.isJapanNationalProfile(publishedPlan)&&history.length===10
    ||isCatalogIdentityProfile(publishedPlan)&&history.length===9
    ||isJapanDriveCompleteProfile(publishedPlan)&&history.length===8
    ||isJapanDriveSpeedProfile(publishedPlan)&&history.length===7
    ||isCatalogAwdProfile(publishedPlan)&&history.length===6
    ||history.length===2||history.length===3||isCatalogRailProfile(publishedPlan)&&history.length===4
    ||!recoveryNational.isJapanNationalProfile(publishedPlan)&&!acceptedRecoveryNational.isJapanNationalProfile(publishedPlan)&&!firstResults.isJapanNationalProfile(publishedPlan)&&!lifecycleNational.isJapanNationalProfile(publishedPlan)&&!successorNational.isJapanNationalProfile(publishedPlan)&&!isJapanNationalProfile(publishedPlan)&&!initialNational.isJapanNationalProfile(publishedPlan)&&!isCatalogIdentityProfile(publishedPlan)&&!isJapanDriveCompleteProfile(publishedPlan)&&!isJapanDriveSpeedProfile(publishedPlan)&&!isCatalogAwdProfile(publishedPlan)&&isCatalogBrandModelProfile(publishedPlan)&&history.length===5){
    const inherited=unwrapEuropeServingPlan(predecessor);
    return {servingCodePlan:inherited.servingCodePlan,europeServingCodePlan:publishedPlan,europeServingPlans:history};
  }
  return {servingCodePlan:predecessor,europeServingCodePlan:publishedPlan};
}

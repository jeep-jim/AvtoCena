import {isEuropeLocalProfile,EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_RETAINED_SERVING_PLAN} from './europe-local-code-scope.mjs';

/** Existing markets keep their exact pricing plan. Only the reviewed Europe
 * reader successor may extend their known serving-process history. */
export function unwrapEuropeServingPlan(publishedPlan){
  if(publishedPlan?.codeScope!==EUROPE_LOCAL_CODE_SCOPE)return {servingCodePlan:publishedPlan,europeServingCodePlan:null};
  const predecessor=EUROPE_LOCAL_RETAINED_SERVING_PLAN;
  if(!isEuropeLocalProfile(publishedPlan)||publishedPlan.version!==1||publishedPlan.market!=='china'
    ||publishedPlan.minimumYear!==2014||publishedPlan.retainedRuntime!==predecessor.runtimeSha
    ||publishedPlan.pricingRuntimeSha!==predecessor.pricingRuntimeSha||publishedPlan.pricingRuntimeTree!==predecessor.pricingRuntimeTree
    ||JSON.stringify(publishedPlan.encyclopedia)!==JSON.stringify(predecessor.encyclopedia))
    throw Error('europe_continuity_serving_plan_binding');
  return {servingCodePlan:predecessor,europeServingCodePlan:publishedPlan};
}

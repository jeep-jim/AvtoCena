// Additive dispatch only. Historical d507 constants and validators stay exact.
export * from './europe-local-code-scope.mjs';
import * as original from './europe-local-code-scope.mjs';
import * as combined from './japan-drive-page-fill-europe-code-scope.mjs';
import * as search from './europe-model-search-code-scope.mjs';
export const isEuropeLocalProfile=plan=>original.isEuropeLocalProfile(plan)||combined.isJapanDrivePageFillEuropeProfile(plan)||search.isEuropeModelSearchProfile(plan);
export const europeLocalIdentity=plan=>original.europeLocalIdentity(plan)||combined.japanDrivePageFillEuropeIdentity(plan)||search.europeModelSearchIdentity(plan);
export const europeLocalReceipt=receipt=>original.europeLocalReceipt(receipt)||combined.japanDrivePageFillEuropeReceipt(receipt)||search.europeModelSearchReceipt(receipt);
export const europeLocalExactSourceProof=plan=>search.europeModelSearchIdentity(plan)?search.EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF:combined.japanDrivePageFillEuropeIdentity(plan)
  ?combined.JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF:original.EUROPE_LOCAL_EXACT_SOURCE_PROOF;
export const europeLocalCodePaths=plan=>search.europeModelSearchIdentity(plan)?search.EUROPE_MODEL_SEARCH_CODE_PATHS:combined.japanDrivePageFillEuropeIdentity(plan)
  ?combined.JAPAN_DRIVE_PAGE_FILL_EUROPE_CODE_PATHS:original.EUROPE_LOCAL_CODE_PATHS;
export const europeLocalRetainedServingPlan=plan=>search.europeModelSearchIdentity(plan)?search.EUROPE_MODEL_SEARCH_RETAINED_SERVING_PLAN:combined.japanDrivePageFillEuropeIdentity(plan)
  ?combined.JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN:original.EUROPE_LOCAL_RETAINED_SERVING_PLAN;
export const europeLocalPricingExceptions=plan=>search.europeModelSearchIdentity(plan)?search.EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS:
  combined.japanDrivePageFillEuropeIdentity(plan)?[]:original.EUROPE_LOCAL_PRICING_PATHS;
export const europeLocalSourceProofPassed=(proof,plan)=>search.europeModelSearchIdentity(plan)?search.europeModelSearchSourceProofPassed(proof,plan):combined.japanDrivePageFillEuropeIdentity(plan)
  ?combined.japanDrivePageFillEuropeSourceProofPassed(proof,plan):original.europeLocalSourceProofPassed(proof,plan);
export const verifyEuropeLocalReviewedSource=args=>search.europeModelSearchIdentity(args.plan)?search.verifyEuropeModelSearchReviewedSource(args):combined.japanDrivePageFillEuropeIdentity(args.plan)
  ?combined.verifyJapanDrivePageFillEuropeReviewedSource(args):original.verifyEuropeLocalReviewedSource(args);
export const europeLocalPricingProofPassed=(proof,plan)=>search.europeModelSearchIdentity(plan)?search.europeModelSearchPricingProofPassed(proof,plan):combined.japanDrivePageFillEuropeIdentity(plan)
  ?combined.japanDrivePageFillEuropePricingProofPassed(proof,plan):original.europeLocalPricingProofPassed(proof,plan);
export const verifyEuropeLocalPricingProjection=args=>search.europeModelSearchIdentity(args.plan)?search.verifyEuropeModelSearchPricingProjection(args):combined.japanDrivePageFillEuropeIdentity(args.plan)
  ?combined.verifyJapanDrivePageFillEuropePricingProjection(args):original.verifyEuropeLocalPricingProjection(args);
export const europeLocalRetainedImage=plan=>search.europeModelSearchIdentity(plan)?search.EUROPE_MODEL_SEARCH_RETAINED_IMAGE:combined.japanDrivePageFillEuropeIdentity(plan)
  ?combined.JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_IMAGE:original.EUROPE_LOCAL_RETAINED_IMAGE;
export function europeLocalServingHistory(plan){
  if(search.isEuropeModelSearchProfile(plan))return [search.EUROPE_MODEL_SEARCH_EUROPE_SERVING_PLAN,search.EUROPE_MODEL_SEARCH_RETAINED_SERVING_PLAN,plan];
  if(combined.isJapanDrivePageFillEuropeProfile(plan))return [combined.JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN,plan];
  return original.isEuropeLocalProfile(plan)?[plan]:[];
}

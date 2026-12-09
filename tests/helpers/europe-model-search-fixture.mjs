// Synthetic validator inputs only. No field here is live acceptance evidence.
import {EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF as exact,EUROPE_MODEL_SEARCH_RETAINED_SERVING_PLAN as retained,EUROPE_MODEL_SEARCH_EUROPE_SERVING_PLAN as europe,
  EUROPE_MODEL_SEARCH_CODE_PATHS as paths,EUROPE_MODEL_SEARCH_PRICING_FILES as pricingFiles,
  EUROPE_MODEL_SEARCH_PRICING_DIFF as pricingDiff,EUROPE_MODEL_SEARCH_PRICING_ORIGINALS as originals,
  EUROPE_MODEL_SEARCH_REVIEWED_FILES as rows,europeModelSearchPricingProjectionRecords}
  from '../../scripts/catalog-next/europe-model-search-code-scope.mjs';
import {EUROPE_LOCAL_EXACT_SOURCE_PROOF as prior,EUROPE_LOCAL_REVIEWED_FILES as priorRows}
  from '../../scripts/catalog-next/europe-local-code-scope.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF as japan}
  from '../../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';

export const plan={...retained,...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,exact[key]])),
  runtimeFiles:[...paths],pricingToServingFiles:[...pricingFiles],pricingToServingDiffSha256:pricingDiff};
export function pricingProof(){
  const flags=Object.fromEntries(['formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged',
    'greenPricingUnchanged','georgiaPricingUnchanged','encyclopediaBytesPreserved'].map(key=>[key,true]));
  const previous={version:1,kind:'europe-local-pricing-projection-v1',retainedRuntime:europe.retainedRuntime,runtimeSha:europe.runtimeSha,
    reviewedManifestSha256:prior.manifestSha256,sharedPricingOriginalSha256:priorRows.find(row=>row.path==='apps/web/lib/catalog/live-business-pricing.ts').beforeSha256,...flags};
  const inherited={version:1,kind:'japan-drive-page-fill-europe-pricing-projection-v1',retainedRuntime:europe.runtimeSha,runtimeSha:retained.runtimeSha,
    reviewedManifestSha256:japan.manifestSha256,originalPricingFiles:structuredClone(originals),europeProjection:previous,
    preservedEuropeManifestSha256:prior.manifestSha256,acceptedPricingPathsUnchanged:true,europePricingUnchanged:true,...flags};
  return {version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
    pricingRuntimeSha:plan.pricingRuntimeSha,pricingRuntimeTree:plan.pricingRuntimeTree,pricingToServingDiffSha256:pricingDiff,
    pricingToServingFiles:[...pricingFiles],retainedPricingToServingDiffSha256:retained.pricingToServingDiffSha256,
    protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,
    europeLocalPricingProjection:{version:1,kind:'europe-model-search-pricing-projection-v1',runtimeSha:plan.runtimeSha,
      retainedRuntime:retained.runtimeSha,reviewedManifestSha256:exact.manifestSha256,originalPricingFiles:structuredClone(originals),
      retainedPricingProjection:inherited,retainedSourceManifestSha256:japan.manifestSha256,acceptedPricingProjectionPreserved:true,
      projectedPricingFiles:europeModelSearchPricingProjectionRecords(rows),europePricingUnchanged:true,...flags}};
}

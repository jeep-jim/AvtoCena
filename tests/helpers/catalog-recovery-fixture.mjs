// Controlled validator examples only. These values are not browser, supplier or
// host observations and must never be used as release acceptance evidence.
import * as recovery from '../../scripts/catalog-next/catalog-recovery-code-scope.mjs';
import {pricingProof as historicalPricing} from './europe-model-search-fixture.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF as parentExact} from '../../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';

export const exact=recovery.CATALOG_RECOVERY_EXACT_SOURCE_PROOF;
export const retained=recovery.CATALOG_RECOVERY_RETAINED_SERVING_PLAN;
export const plan={...retained,...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,exact[key]])),
 runtimeFiles:[...recovery.CATALOG_RECOVERY_CODE_PATHS],pricingToServingFiles:[...recovery.CATALOG_RECOVERY_PRICING_FILES],
 pricingToServingDiffSha256:recovery.CATALOG_RECOVERY_PRICING_DIFF};
export const promote=value=>JSON.parse(JSON.stringify(value).replaceAll(parentExact.runtimeSha,exact.runtimeSha)
 .replaceAll(parentExact.runtimeTree,exact.runtimeTree).replaceAll(parentExact.manifestSha256,exact.manifestSha256));
export function pricingProof(){
 const proof={...historicalPricing(),runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  pricingToServingDiffSha256:plan.pricingToServingDiffSha256,pricingToServingFiles:plan.pricingToServingFiles};
 Object.assign(proof.europeLocalPricingProjection,{kind:'catalog-recovery-pricing-projection-v1',runtimeSha:plan.runtimeSha,
  reviewedManifestSha256:exact.manifestSha256,
  projectedPricingFiles:recovery.catalogRecoveryPricingProjectionRecords(recovery.CATALOG_RECOVERY_REVIEWED_FILES)});
 return proof;
}

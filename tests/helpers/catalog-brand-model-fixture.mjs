// Controlled validator examples only. These are never browser, provider, host
// or accepted-release observations.
import * as child from '../../scripts/catalog-next/catalog-brand-model-code-scope.mjs';
import {CATALOG_RECOVERY_EXACT_SOURCE_PROOF as parentExact} from '../../scripts/catalog-next/catalog-recovery-code-scope.mjs';
import {pricingProof as parentPricing,promote as parentPromote} from './catalog-recovery-fixture.mjs';

export const exact=child.CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF;
export const retained=child.CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN;
export const plan={...retained,...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,exact[key]])),
 runtimeFiles:[...child.CATALOG_BRAND_MODEL_CODE_PATHS],pricingToServingFiles:[...child.CATALOG_BRAND_MODEL_PRICING_FILES],
 pricingToServingDiffSha256:child.CATALOG_BRAND_MODEL_PRICING_DIFF};
const replacements=new Map([[parentExact.runtimeSha,exact.runtimeSha],[parentExact.runtimeTree,exact.runtimeTree],
 [parentExact.manifestSha256,exact.manifestSha256]]);
function promoteParent(value){
 if(typeof value==='string')return replacements.get(value)??value;
 if(Array.isArray(value))return value.map(promoteParent);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,row])=>[key,promoteParent(row)]));
 return value;
}
export const promote=value=>promoteParent(parentPromote(value));
export function pricingProof(){
 const previous=parentPricing();
 return {...previous,runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  pricingToServingDiffSha256:plan.pricingToServingDiffSha256,pricingToServingFiles:plan.pricingToServingFiles,
  retainedPricingToServingDiffSha256:retained.pricingToServingDiffSha256,
  europeLocalPricingProjection:{version:1,kind:'catalog-brand-model-pricing-projection-v1',retainedRuntime:retained.runtimeSha,
   runtimeSha:plan.runtimeSha,reviewedManifestSha256:exact.manifestSha256,
   originalPricingFiles:child.CATALOG_BRAND_MODEL_PRICING_ORIGINALS,retainedPricingProjection:previous.europeLocalPricingProjection,
   retainedSourceManifestSha256:parentExact.manifestSha256,acceptedPricingProjectionPreserved:true,
   projectedPricingFiles:child.catalogBrandModelPricingProjectionRecords(child.CATALOG_BRAND_MODEL_REVIEWED_FILES),
   ...Object.fromEntries(['formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged',
    'greenPricingUnchanged','georgiaPricingUnchanged','europePricingUnchanged','encyclopediaBytesPreserved'].map(key=>[key,true]))}};
}
export function railReport(){
 const files=['apps/web/components/catalog/BrandLogoRail.tsx','apps/web/components/catalog/CatalogFilters.tsx',
  'apps/web/components/catalog/CatalogBrandSelectionContext.tsx','apps/web/components/catalog/CatalogSelectionContext.tsx',
  'apps/web/lib/catalog/brand-navigation.ts','apps/web/lib/catalog/brand-rail-scroll.ts',
  'tests/browser/catalog-brand-rail-fixture.tsx','tests/browser/catalog-brand-rail.mjs'];
 return {version:1,kind:'catalog-brand-rail-browser-v1',mode:'offline-fixture',passed:true,buildOnly:false,
  sourceSha:plan.runtimeSha,sourceHashes:Object.fromEntries(files.map(file=>[file,child.CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES[file]])),
  pageErrors:[],externalRequests:[],cases:[390,1440].flatMap(width=>[
   {width,kind:'input',horizontalWheel:true,trackpadBurst:true,shiftWheel:true,verticalPageWheel:true,
    nativeTouchBothAxes:true,mouseDragNoClick:true,edgeRelease:true},
   ...['all','china','japan','korea','uae','europe','georgia','green'].map(market=>({width,market,sharedDraft:true,
    rapidChoicesOneNavigation:true,modelReset:true,contextPreserved:true,back:true,keyboard:true,scroll:true,noPrefetch:true})),
   {width,kind:'sidebar-parity',sameQuery:true,singleOwner:true,mobileAndDesktopViews:width<1024,oneNavigationEach:true},
  ])};
}
export function fixtureProof(){return {version:1,kind:'catalog-brand-model-fixtures-v1',runtimeSha:plan.runtimeSha,
 runtimeTree:plan.runtimeTree,reviewedManifestSha256:exact.manifestSha256,passed:true,railCases:20,modelViewports:[390,1440],
 railReportSha256:'1'.repeat(64),modelSuggestionsStdoutSha256:'2'.repeat(64),sourceHashes:child.CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES,
 modelScreenshots:[390,1440].map(width=>({name:width+'-korea-rio.png',sha256:String(width===390?3:4).repeat(64),bytes:100}))};}

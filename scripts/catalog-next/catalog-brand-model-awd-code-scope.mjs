import {createHash} from 'node:crypto';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_TIMING_POLICY} from './europe-local-code-scope.mjs';
import {isCatalogBrandModelProfile,CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF,CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN,
  CATALOG_BRAND_MODEL_REVIEWED_FILES,CATALOG_BRAND_MODEL_PRICING_ORIGINALS,
  verifyCatalogBrandModelReviewedSource,verifyCatalogBrandModelPricingProjection,catalogBrandModelPricingProofPassed}
  from './catalog-brand-model-freight-scope.mjs';
import {CATALOG_AWD_EXACT_SOURCE_PROOF,CATALOG_AWD_RUNTIME,CATALOG_AWD_RETAINED_RUNTIME,
  CATALOG_AWD_RELEASE_READY,CATALOG_AWD_RETAINED_IMAGE,CATALOG_AWD_RETAINED_SERVING_PLAN,
  CATALOG_AWD_ALLOWED_PATHS,CATALOG_AWD_REVIEWED_FILES,
  CATALOG_AWD_PRICING_FILES,CATALOG_AWD_PRICING_DIFF} from './catalog-brand-model-awd-binding.mjs';
export * from './catalog-brand-model-awd-binding.mjs';
export {CATALOG_BRAND_MODEL_PRICING_ORIGINALS as CATALOG_AWD_PRICING_ORIGINALS} from './catalog-brand-model-freight-scope.mjs';
export const CATALOG_AWD_PROJECTED_PRICING_PATHS=Object.freeze([]);

export const CATALOG_AWD_CODE_PATHS=Object.freeze(CATALOG_AWD_REVIEWED_FILES.map(row=>row.path));
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const sameRecord=(a,b)=>object(a)&&object(b)&&same(Object.keys(a).sort(),Object.keys(b).sort())
  &&Object.keys(b).every(key=>a[key]===b[key]);
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value)&&value!=='0'.repeat(40);
const need=(value,code)=>{if(!value)throw Error('catalog_awd_'+code);};
const flags=['formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged',
  'greenPricingUnchanged','georgiaPricingUnchanged','europePricingUnchanged','encyclopediaBytesPreserved'];

export function catalogAwdBindingReady(){
  const p=CATALOG_AWD_EXACT_SOURCE_PROOF,rows=CATALOG_AWD_REVIEWED_FILES;
  const retained=CATALOG_AWD_RETAINED_SERVING_PLAN;
  return object(p)&&Object.keys(p).sort().join(',')==='files,kind,manifestSha256,retainedRuntime,runtimeDiffSha256,runtimeSha,runtimeTree,version'
    &&p.version===1&&p.kind==='catalog-saved-previews-awd-source-v1'
    &&p.retainedRuntime===CATALOG_AWD_RETAINED_RUNTIME
    &&p.runtimeSha===CATALOG_AWD_RUNTIME&&revision(p.runtimeSha)&&revision(p.runtimeTree)
    &&p.runtimeSha!==p.retainedRuntime&&digest(p.runtimeDiffSha256)&&digest(p.manifestSha256)
    &&Number.isSafeInteger(p.files)&&p.files>0&&p.files===CATALOG_AWD_ALLOWED_PATHS.length
    &&rows.length===p.files&&new Set(CATALOG_AWD_CODE_PATHS).size===p.files
    &&same(CATALOG_AWD_CODE_PATHS,CATALOG_AWD_ALLOWED_PATHS)
    &&same([...CATALOG_AWD_CODE_PATHS].sort(),CATALOG_AWD_CODE_PATHS)
    &&rows.every(row=>object(row)&&Object.keys(row).sort().join(',')==='afterMode,afterSha256,beforeMode,beforeSha256,path'
      &&typeof row.path==='string'&&row.path.length>0&&!row.path.startsWith('/')&&!/[\x00-\x1f\x7f\\]/.test(row.path)
      &&row.path.split('/').every(part=>part!==''&&part!=='.'&&part!=='..')
      &&row.afterMode==='100644'&&digest(row.afterSha256)
      &&(row.beforeMode===null&&row.beforeSha256===null||row.beforeMode==='100644'&&digest(row.beforeSha256))
      &&row.beforeSha256!==row.afterSha256)
    &&hash(JSON.stringify(rows))===p.manifestSha256
    &&isCatalogBrandModelProfile(retained)&&retained.runtimeSha===p.retainedRuntime
    &&retained.runtimeSha===CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.runtimeSha
    &&!rows.some(row=>Object.hasOwn(CATALOG_BRAND_MODEL_PRICING_ORIGINALS,row.path)||row.path.startsWith('apps/web/lib/encyclopedia/'))
    &&same(CATALOG_AWD_PRICING_FILES,[...new Set([...retained.pricingToServingFiles,...CATALOG_AWD_CODE_PATHS])].sort())
    &&same(CATALOG_AWD_CODE_PATHS,["apps/web/app/(public)/api/catalog/search/route.ts","apps/web/app/(public)/cars/brand/[slug]/model/[model]/page.tsx","apps/web/app/(public)/cars/brand/[slug]/page.tsx","apps/web/app/(public)/page.tsx","apps/web/app/(public)/results/results-impl.tsx","apps/web/app/api/catalog/georgia/route.ts","apps/web/app/api/catalog/green/route.ts","apps/web/app/api/catalog/home/route.ts","apps/web/app/api/catalog/saved-previews/route.ts","apps/web/components/catalog/AjesCatalog.tsx","apps/web/components/catalog/CatalogCard.tsx","apps/web/components/catalog/CatalogContent.tsx","apps/web/components/catalog/CatalogPrice.tsx","apps/web/components/catalog/DealerGreenCatalog.tsx","apps/web/components/catalog/DeferredOfferRecommendations.tsx","apps/web/components/catalog/GeorgiaCatalog.tsx","apps/web/components/catalog/GreenCornerCatalog.tsx","apps/web/components/catalog/InlineOfferParameters.tsx","apps/web/components/catalog/useSavedCalculationPreview.ts","apps/web/components/dealers/DealerOfferMarkets.tsx","apps/web/lib/catalog/ajes-catalog.ts","apps/web/lib/catalog/card-city-delivery.ts","apps/web/lib/catalog/catalog-saved-previews.ts","apps/web/lib/catalog/prepared-editorial-detail.ts","apps/web/lib/catalog/prepared-saved-calculation.ts","apps/web/lib/catalog/saved-calculation-preview.ts","apps/web/lib/catalog/types.ts","tests/ajes-catalog-count-continuation.test.ts","tests/ajes-catalog-progressive.test.ts","tests/catalog-market-page-boundary.test.ts","tests/catalog-next-home-isolation.test.ts","tests/catalog-next-home-parallel.test.ts","tests/catalog-saved-preview-ui.test.ts","tests/catalog-saved-previews.test.ts","tests/dealer-offer-markets.test.ts","tests/management-preview-route.test.ts","tests/prepared-saved-calculation.test.ts"])
    &&digest(CATALOG_AWD_PRICING_DIFF);
}
export function catalogAwdIdentity(plan){
  const p=CATALOG_AWD_EXACT_SOURCE_PROOF;
  return catalogAwdBindingReady()&&plan?.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].every(key=>plan[key]===p[key])
    &&plan.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&plan.countAcceptance===undefined;
}
export function isCatalogAwdProfile(plan){
  return catalogAwdIdentity(plan)&&Array.isArray(plan.runtimeFiles)
    &&same([...plan.runtimeFiles].sort(),CATALOG_AWD_CODE_PATHS);
}
export function catalogAwdReleaseBindingReady(){
  return catalogAwdBindingReady()&&CATALOG_AWD_RELEASE_READY===true
    &&typeof CATALOG_AWD_RETAINED_IMAGE==='string'
    &&/^sha256:[a-f0-9]{64}$/.test(CATALOG_AWD_RETAINED_IMAGE)
    &&CATALOG_AWD_RETAINED_IMAGE!=='sha256:'+'0'.repeat(64);
}
export function catalogAwdReceipt(receipt){
  return catalogAwdReleaseBindingReady()&&receipt?.release===CATALOG_AWD_RUNTIME
    &&receipt.transition==='code-update'&&receipt.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&receipt.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&receipt.countAcceptance===undefined
    &&receipt.retainedRuntimeSha===CATALOG_AWD_RETAINED_RUNTIME
    &&receipt.retainedImageId===CATALOG_AWD_RETAINED_IMAGE;
}
export function checkedCatalogAwdAcceptedPredecessor(current){
  need(catalogAwdReleaseBindingReady(),'accepted_parent_unbound');
  need(current?.runtimeSha===CATALOG_AWD_RETAINED_RUNTIME
    &&current.imageId===CATALOG_AWD_RETAINED_IMAGE
    &&current.pricingRuntimeSha===CATALOG_AWD_RETAINED_SERVING_PLAN.pricingRuntimeSha
    &&current.proof?.kind==='china-accepted-proof-v1','accepted_parent');
  return current;
}
export function catalogAwdSourceProofPassed(proof,plan){
  return isCatalogAwdProfile(plan)&&sameRecord(proof,CATALOG_AWD_EXACT_SOURCE_PROOF);
}
export async function verifyCatalogAwdReviewedSource({git,plan}){
  need(isCatalogAwdProfile(plan),'reviewed_release');
  need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
  need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
  const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
  need(same(changed,CATALOG_AWD_CODE_PATHS),'reviewed_files');
  need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
  await verifyCatalogBrandModelReviewedSource({git,plan:CATALOG_AWD_RETAINED_SERVING_PLAN});
  for(const row of CATALOG_AWD_REVIEWED_FILES)for(const [prefix,ref] of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
    const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
    if(row[prefix+'Sha256']===null)need(entry===''&&row[prefix+'Mode']===null,'absent_file');
    else need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
  }
  for(const row of CATALOG_BRAND_MODEL_REVIEWED_FILES.filter(row=>!CATALOG_AWD_CODE_PATHS.includes(row.path))){
    const entry=String(await git(['ls-tree','-z',plan.runtimeSha,'--',':(literal)'+row.path]));
    if(row.afterSha256===null)need(entry==='','retained_absent_file');
    else need(entry.startsWith(row.afterMode+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',plan.runtimeSha+':'+row.path]))===row.afterSha256,'retained_preserved_bytes');
  }
  return CATALOG_AWD_EXACT_SOURCE_PROOF;
}
export async function verifyCatalogAwdProtectedPricingBytes({git,plan}){
  need(isCatalogAwdProfile(plan),'reviewed_release');
  for(const file of Object.keys(CATALOG_BRAND_MODEL_PRICING_ORIGINALS))
    need(hash(await git(['show',plan.runtimeSha+':'+file]))===hash(await git(['show',plan.retainedRuntime+':'+file])),'pricing_bytes');
  return true;
}
export async function verifyCatalogAwdPricingProjection({git,plan}){
  await verifyCatalogAwdReviewedSource({git,plan});
  const retainedPricingProjection=await verifyCatalogBrandModelPricingProjection({git,plan:CATALOG_AWD_RETAINED_SERVING_PLAN});
  await verifyCatalogAwdProtectedPricingBytes({git,plan});
  return Object.freeze({version:1,kind:'catalog-saved-previews-awd-pricing-v1',retainedRuntime:plan.retainedRuntime,
    runtimeSha:plan.runtimeSha,reviewedManifestSha256:CATALOG_AWD_EXACT_SOURCE_PROOF.manifestSha256,
    originalPricingFiles:CATALOG_BRAND_MODEL_PRICING_ORIGINALS,retainedPricingProjection,
    retainedSourceManifestSha256:CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.manifestSha256,
    acceptedPricingProjectionPreserved:true,acceptedPricingPathsUnchanged:true,...Object.fromEntries(flags.map(key=>[key,true]))});
}
export function catalogAwdPricingProofPassed(proof,plan){
  const p=proof?.europeLocalPricingProjection,retained=CATALOG_AWD_RETAINED_SERVING_PLAN;
  const previous=p?.retainedPricingProjection;
  const retainedProof={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:retained.runtimeSha,runtimeTree:retained.runtimeTree,
    pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
    pricingToServingDiffSha256:retained.pricingToServingDiffSha256,pricingToServingFiles:retained.pricingToServingFiles,
    retainedPricingToServingDiffSha256:CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN.pricingToServingDiffSha256,
    protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,europeLocalPricingProjection:previous};
  return catalogAwdIdentity(plan)&&proof?.version===1&&proof.kind==='china-serving-pricing-compatibility-v1'
    &&proof.pricingToServingDiffSha256===CATALOG_AWD_PRICING_DIFF
    &&same(proof.pricingToServingFiles,CATALOG_AWD_PRICING_FILES)
    &&p?.version===1&&p.kind==='catalog-saved-previews-awd-pricing-v1'
    &&p.runtimeSha===plan.runtimeSha&&p.retainedRuntime===retained.runtimeSha
    &&p.reviewedManifestSha256===CATALOG_AWD_EXACT_SOURCE_PROOF.manifestSha256
    &&p.retainedSourceManifestSha256===CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.manifestSha256
    &&sameRecord(p.originalPricingFiles,CATALOG_BRAND_MODEL_PRICING_ORIGINALS)
    &&catalogBrandModelPricingProofPassed(retainedProof,retained)
    &&flags.every(key=>p[key]===true&&previous[key]===(key!=='uaePricingUnchanged'))
    &&p.acceptedPricingProjectionPreserved===true&&p.acceptedPricingPathsUnchanged===true
    &&p.projectedPricingFiles===undefined
    &&proof.protectedPricingPathsUnchanged===false&&proof.otherProtectedPricingPathsUnchanged===true
    &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
    &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
    &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256&&proof.sharedPricingExportOnly===undefined;
}

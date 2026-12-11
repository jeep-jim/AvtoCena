import {createHash} from 'node:crypto';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_TIMING_POLICY} from './europe-local-code-scope.mjs';
import {isCatalogRailProfile,CATALOG_RAIL_EXACT_SOURCE_PROOF,CATALOG_RAIL_RETAINED_SERVING_PLAN,
  CATALOG_RAIL_REVIEWED_FILES,CATALOG_RAIL_PRICING_ORIGINALS,
  verifyCatalogRailReviewedSource,verifyCatalogRailPricingProjection,catalogRailPricingProofPassed}
  from './catalog-rail-code-scope.mjs';
import {UAE_FREIGHT_CHANGE,CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF,CATALOG_BRAND_MODEL_RUNTIME,CATALOG_BRAND_MODEL_RETAINED_RUNTIME,
  CATALOG_BRAND_MODEL_RELEASE_READY,CATALOG_BRAND_MODEL_RETAINED_IMAGE,CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN,
  CATALOG_BRAND_MODEL_ALLOWED_PATHS,CATALOG_BRAND_MODEL_REVIEWED_FILES,
  CATALOG_BRAND_MODEL_PRICING_FILES,CATALOG_BRAND_MODEL_PRICING_DIFF} from './catalog-brand-model-binding.mjs';
export * from './catalog-brand-model-binding.mjs';
export {CATALOG_RAIL_PRICING_ORIGINALS as CATALOG_BRAND_MODEL_PRICING_ORIGINALS} from './catalog-rail-code-scope.mjs';
export const CATALOG_BRAND_MODEL_PROJECTED_PRICING_PATHS=Object.freeze([UAE_FREIGHT_CHANGE.file]);

export const CATALOG_BRAND_MODEL_CODE_PATHS=Object.freeze(CATALOG_BRAND_MODEL_REVIEWED_FILES.map(row=>row.path));
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const sameRecord=(a,b)=>object(a)&&object(b)&&same(Object.keys(a).sort(),Object.keys(b).sort())
  &&Object.keys(b).every(key=>a[key]===b[key]);
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value)&&value!=='0'.repeat(40);
const need=(value,code)=>{if(!value)throw Error('catalog_brand_model_'+code);};
const flags=['formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
  'greenPricingUnchanged','georgiaPricingUnchanged','europePricingUnchanged','encyclopediaBytesPreserved'];

export function catalogBrandModelBindingReady(){
  const p=CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF,rows=CATALOG_BRAND_MODEL_REVIEWED_FILES;
  const retained=CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN;
  return object(p)&&Object.keys(p).sort().join(',')==='files,kind,manifestSha256,retainedRuntime,runtimeDiffSha256,runtimeSha,runtimeTree,version'
    &&p.version===1&&p.kind==='catalog-uae-freight-source-v1'
    &&p.retainedRuntime===CATALOG_BRAND_MODEL_RETAINED_RUNTIME
    &&p.runtimeSha===CATALOG_BRAND_MODEL_RUNTIME&&revision(p.runtimeSha)&&revision(p.runtimeTree)
    &&p.runtimeSha!==p.retainedRuntime&&digest(p.runtimeDiffSha256)&&digest(p.manifestSha256)
    &&Number.isSafeInteger(p.files)&&p.files>0&&p.files===CATALOG_BRAND_MODEL_ALLOWED_PATHS.length
    &&rows.length===p.files&&new Set(CATALOG_BRAND_MODEL_CODE_PATHS).size===p.files
    &&same(CATALOG_BRAND_MODEL_CODE_PATHS,CATALOG_BRAND_MODEL_ALLOWED_PATHS)
    &&same([...CATALOG_BRAND_MODEL_CODE_PATHS].sort(),CATALOG_BRAND_MODEL_CODE_PATHS)
    &&rows.every(row=>object(row)&&Object.keys(row).sort().join(',')==='afterMode,afterSha256,beforeMode,beforeSha256,path'
      &&typeof row.path==='string'&&row.path.length>0&&!row.path.startsWith('/')&&!/[\x00-\x1f\x7f\\]/.test(row.path)
      &&row.path.split('/').every(part=>part!==''&&part!=='.'&&part!=='..')
      &&row.afterMode==='100644'&&digest(row.afterSha256)
      &&(row.beforeMode===null&&row.beforeSha256===null||row.beforeMode==='100644'&&digest(row.beforeSha256))
      &&row.beforeSha256!==row.afterSha256)
    &&hash(JSON.stringify(rows))===p.manifestSha256
    &&isCatalogRailProfile(retained)&&retained.runtimeSha===p.retainedRuntime
    &&retained.runtimeSha===CATALOG_RAIL_EXACT_SOURCE_PROOF.runtimeSha
    &&!rows.some(row=>Object.hasOwn(CATALOG_RAIL_PRICING_ORIGINALS,row.path)||row.path.startsWith('apps/web/lib/encyclopedia/'))
    &&same(CATALOG_BRAND_MODEL_PRICING_FILES,[...new Set([...retained.pricingToServingFiles,...CATALOG_BRAND_MODEL_CODE_PATHS])].sort())
    &&p.files===6&&same(CATALOG_BRAND_MODEL_ALLOWED_PATHS,['apps/web/components/catalog/InlineOfferParameters.tsx','apps/web/components/catalog/vehicle-age-display.ts','apps/web/components/crm/settings/CalculationEnginePreview.tsx','apps/web/lib/catalog/market-logistics.ts','tests/market-logistics-usd.test.ts','tests/vehicle-age-display.test.ts'])
    &&UAE_FREIGHT_CHANGE.file===rows[3].path&&UAE_FREIGHT_CHANGE.market==='uae'&&UAE_FREIGHT_CHANGE.currency==='USD'
    &&UAE_FREIGHT_CHANGE.beforeUsd===3000&&UAE_FREIGHT_CHANGE.afterUsd===4000
    &&UAE_FREIGHT_CHANGE.beforeSha256===rows[3].beforeSha256&&UAE_FREIGHT_CHANGE.afterSha256===rows[3].afterSha256
    &&digest(CATALOG_BRAND_MODEL_PRICING_DIFF);
}
export function catalogBrandModelIdentity(plan){
  const p=CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF;
  return catalogBrandModelBindingReady()&&plan?.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].every(key=>plan[key]===p[key])
    &&plan.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&plan.countAcceptance===undefined;
}
export function isCatalogBrandModelProfile(plan){
  return catalogBrandModelIdentity(plan)&&Array.isArray(plan.runtimeFiles)
    &&same([...plan.runtimeFiles].sort(),CATALOG_BRAND_MODEL_CODE_PATHS);
}
export function catalogBrandModelReleaseBindingReady(){
  return catalogBrandModelBindingReady()&&CATALOG_BRAND_MODEL_RELEASE_READY===true
    &&typeof CATALOG_BRAND_MODEL_RETAINED_IMAGE==='string'
    &&/^sha256:[a-f0-9]{64}$/.test(CATALOG_BRAND_MODEL_RETAINED_IMAGE)
    &&CATALOG_BRAND_MODEL_RETAINED_IMAGE!=='sha256:'+'0'.repeat(64);
}
export function catalogBrandModelReceipt(receipt){
  return catalogBrandModelReleaseBindingReady()&&receipt?.release===CATALOG_BRAND_MODEL_RUNTIME
    &&receipt.transition==='code-update'&&receipt.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&receipt.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&receipt.countAcceptance===undefined
    &&receipt.retainedRuntimeSha===CATALOG_BRAND_MODEL_RETAINED_RUNTIME
    &&receipt.retainedImageId===CATALOG_BRAND_MODEL_RETAINED_IMAGE;
}
export function checkedCatalogBrandModelAcceptedPredecessor(current){
  need(catalogBrandModelReleaseBindingReady(),'accepted_parent_unbound');
  need(current?.runtimeSha===CATALOG_BRAND_MODEL_RETAINED_RUNTIME
    &&current.imageId===CATALOG_BRAND_MODEL_RETAINED_IMAGE
    &&current.pricingRuntimeSha===CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN.pricingRuntimeSha
    &&current.proof?.kind==='china-accepted-proof-v1','accepted_parent');
  return current;
}
export function catalogBrandModelSourceProofPassed(proof,plan){
  return isCatalogBrandModelProfile(plan)&&sameRecord(proof,CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF);
}
export async function verifyCatalogBrandModelReviewedSource({git,plan}){
  need(isCatalogBrandModelProfile(plan),'reviewed_release');
  need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
  need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
  const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
  need(same(changed,CATALOG_BRAND_MODEL_CODE_PATHS),'reviewed_files');
  need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
  await verifyCatalogRailReviewedSource({git,plan:CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN});
  for(const row of CATALOG_BRAND_MODEL_REVIEWED_FILES)for(const [prefix,ref] of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
    const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
    if(row[prefix+'Sha256']===null)need(entry===''&&row[prefix+'Mode']===null,'absent_file');
    else need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
  }
  for(const row of CATALOG_RAIL_REVIEWED_FILES.filter(row=>!CATALOG_BRAND_MODEL_CODE_PATHS.includes(row.path))){
    const entry=String(await git(['ls-tree','-z',plan.runtimeSha,'--',':(literal)'+row.path]));
    if(row.afterSha256===null)need(entry==='','retained_absent_file');
    else need(entry.startsWith(row.afterMode+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',plan.runtimeSha+':'+row.path]))===row.afterSha256,'retained_preserved_bytes');
  }
  return CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF;
}
export async function verifyCatalogBrandModelProtectedPricingBytes({git,plan}){
  need(isCatalogBrandModelProfile(plan),'reviewed_release');
  const change=UAE_FREIGHT_CHANGE;
  const before=await git(['show',plan.retainedRuntime+':'+change.file]);
  const after=await git(['show',plan.runtimeSha+':'+change.file]);
  const literal='  uae: 3_000,';
  need(hash(before)===change.beforeSha256&&hash(after)===change.afterSha256
    &&String(before).split(literal).length===2
    &&String(before).replace(literal,'  uae: 4_000,')===String(after),'uae_freight_bytes');
  for(const file of Object.keys(CATALOG_RAIL_PRICING_ORIGINALS))
    need(hash(await git(['show',plan.runtimeSha+':'+file]))===hash(await git(['show',plan.retainedRuntime+':'+file])),'pricing_bytes');
  return true;
}
export async function verifyCatalogBrandModelPricingProjection({git,plan}){
  await verifyCatalogBrandModelReviewedSource({git,plan});
  const retainedPricingProjection=await verifyCatalogRailPricingProjection({git,plan:CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN});
  await verifyCatalogBrandModelProtectedPricingBytes({git,plan});
  return Object.freeze({version:1,kind:'catalog-uae-freight-pricing-v1',retainedRuntime:plan.retainedRuntime,
    runtimeSha:plan.runtimeSha,reviewedManifestSha256:CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.manifestSha256,
    originalPricingFiles:CATALOG_RAIL_PRICING_ORIGINALS,retainedPricingProjection,
    retainedSourceManifestSha256:CATALOG_RAIL_EXACT_SOURCE_PROOF.manifestSha256,
    acceptedPricingProjectionPreserved:true,acceptedPricingPathsUnchanged:false,
    uaePricingUnchanged:false,uaeFreight:UAE_FREIGHT_CHANGE,...Object.fromEntries(flags.map(key=>[key,true]))});
}
export function catalogBrandModelPricingProofPassed(proof,plan){
  const p=proof?.europeLocalPricingProjection,retained=CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN;
  const previous=p?.retainedPricingProjection;
  const retainedProof={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:retained.runtimeSha,runtimeTree:retained.runtimeTree,
    pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
    pricingToServingDiffSha256:retained.pricingToServingDiffSha256,pricingToServingFiles:retained.pricingToServingFiles,
    retainedPricingToServingDiffSha256:CATALOG_RAIL_RETAINED_SERVING_PLAN.pricingToServingDiffSha256,
    protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,europeLocalPricingProjection:previous};
  return catalogBrandModelIdentity(plan)&&proof?.version===1&&proof.kind==='china-serving-pricing-compatibility-v1'
    &&proof.pricingToServingDiffSha256===CATALOG_BRAND_MODEL_PRICING_DIFF
    &&same(proof.pricingToServingFiles,CATALOG_BRAND_MODEL_PRICING_FILES)
    &&p?.version===1&&p.kind==='catalog-uae-freight-pricing-v1'
    &&p.runtimeSha===plan.runtimeSha&&p.retainedRuntime===retained.runtimeSha
    &&p.reviewedManifestSha256===CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF.manifestSha256
    &&p.retainedSourceManifestSha256===CATALOG_RAIL_EXACT_SOURCE_PROOF.manifestSha256
    &&sameRecord(p.originalPricingFiles,CATALOG_RAIL_PRICING_ORIGINALS)
    &&catalogRailPricingProofPassed(retainedProof,retained)
    &&flags.every(key=>p[key]===true&&previous[key]===true)
    &&p.acceptedPricingProjectionPreserved===true&&p.acceptedPricingPathsUnchanged===false
    &&p.uaePricingUnchanged===false&&previous.uaePricingUnchanged===true&&sameRecord(p.uaeFreight,UAE_FREIGHT_CHANGE)
    &&p.projectedPricingFiles===undefined
    &&proof.protectedPricingPathsUnchanged===false&&proof.otherProtectedPricingPathsUnchanged===true
    &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
    &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
    &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256&&proof.sharedPricingExportOnly===undefined;
}

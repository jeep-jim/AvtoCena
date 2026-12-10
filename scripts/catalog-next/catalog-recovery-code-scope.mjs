import {createHash} from 'node:crypto';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_TIMING_POLICY,EUROPE_LOCAL_REVIEWED_FILES,
  EUROPE_LOCAL_EXACT_SOURCE_PROOF} from './europe-local-code-scope.mjs';
import {isJapanDrivePageFillEuropeProfile,JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF,
  JAPAN_DRIVE_PAGE_FILL_EUROPE_REVIEWED_FILES,JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN,
  verifyJapanDrivePageFillEuropeReviewedSource,verifyJapanDrivePageFillEuropePricingProjection,
  japanDrivePageFillEuropePricingProofPassed} from './japan-drive-page-fill-europe-code-scope.mjs';
import {CATALOG_RECOVERY_EXACT_SOURCE_PROOF,CATALOG_RECOVERY_RUNTIME,
  CATALOG_RECOVERY_RETAINED_RUNTIME,CATALOG_RECOVERY_RETAINED_IMAGE,
  CATALOG_RECOVERY_ALLOWED_PATHS,CATALOG_RECOVERY_REVIEWED_FILES,
  CATALOG_RECOVERY_RETAINED_SERVING_PLAN,CATALOG_RECOVERY_PRICING_ORIGINALS,
  CATALOG_RECOVERY_PRICING_FILES,CATALOG_RECOVERY_PRICING_DIFF} from './catalog-recovery-binding.mjs';
import {EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS,EUROPE_MODEL_SEARCH_PRICING_BASELINES,
  europeModelSearchPricingProjectionRecords,restoreEuropeModelSearchPricingFile} from './europe-model-search-pricing-projection.mjs';
export * from './catalog-recovery-binding.mjs';
export {JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN as CATALOG_RECOVERY_EUROPE_SERVING_PLAN}
  from './japan-drive-page-fill-europe-code-scope.mjs';
export {EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS as CATALOG_RECOVERY_PROJECTED_PRICING_PATHS,europeModelSearchPricingProjectionRecords as catalogRecoveryPricingProjectionRecords} from './europe-model-search-pricing-projection.mjs';

export const CATALOG_RECOVERY_CODE_PATHS=Object.freeze(CATALOG_RECOVERY_REVIEWED_FILES.map(row=>row.path));
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const sameRecord=(a,b)=>object(a)&&object(b)&&same(Object.keys(a).sort(),Object.keys(b).sort())
  &&Object.keys(b).every(key=>a[key]===b[key]);
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value)&&value!=='0'.repeat(40);
const need=(value,code)=>{if(!value)throw Error('catalog_recovery_'+code);};
const flags=['formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged',
  'greenPricingUnchanged','georgiaPricingUnchanged','encyclopediaBytesPreserved'];

export function catalogRecoveryBindingReady(){
  const p=CATALOG_RECOVERY_EXACT_SOURCE_PROOF,rows=CATALOG_RECOVERY_REVIEWED_FILES;
  const retained=CATALOG_RECOVERY_RETAINED_SERVING_PLAN;
  return object(p)&&Object.keys(p).sort().join(',')==='files,kind,manifestSha256,retainedRuntime,runtimeDiffSha256,runtimeSha,runtimeTree,version'
    &&p.version===1&&p.kind==='catalog-recovery-source-v1'
    &&p.retainedRuntime===CATALOG_RECOVERY_RETAINED_RUNTIME
    &&p.runtimeSha===CATALOG_RECOVERY_RUNTIME&&revision(p.runtimeSha)&&revision(p.runtimeTree)
    &&p.runtimeSha!==p.retainedRuntime&&digest(p.runtimeDiffSha256)&&digest(p.manifestSha256)
    &&Number.isSafeInteger(p.files)&&p.files>0&&p.files===CATALOG_RECOVERY_ALLOWED_PATHS.length
    &&rows.length===p.files&&new Set(CATALOG_RECOVERY_CODE_PATHS).size===p.files
    &&same(CATALOG_RECOVERY_CODE_PATHS,CATALOG_RECOVERY_ALLOWED_PATHS)
    &&same([...CATALOG_RECOVERY_CODE_PATHS].sort(),CATALOG_RECOVERY_CODE_PATHS)
    &&rows.every(row=>object(row)&&Object.keys(row).sort().join(',')==='afterMode,afterSha256,beforeMode,beforeSha256,path'
      &&typeof row.path==='string'&&row.path.length>0&&!row.path.startsWith('/')&&!/[\x00-\x1f\x7f\\]/.test(row.path)
      &&row.path.split('/').every(part=>part!==''&&part!=='.'&&part!=='..')
      &&row.afterMode==='100644'&&digest(row.afterSha256)
      &&(row.beforeMode===null&&row.beforeSha256===null||row.beforeMode==='100644'&&digest(row.beforeSha256))
      &&row.beforeSha256!==row.afterSha256)
    &&hash(JSON.stringify(rows))===p.manifestSha256
    &&isJapanDrivePageFillEuropeProfile(retained)&&retained.runtimeSha===p.retainedRuntime
    &&retained.runtimeSha===JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.runtimeSha
    &&EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS.every(file=>rows.some(row=>row.path===file
      &&row.beforeSha256===EUROPE_MODEL_SEARCH_PRICING_BASELINES[file]&&row.beforeMode==='100644'))
    &&!rows.some(row=>Object.hasOwn(CATALOG_RECOVERY_PRICING_ORIGINALS,row.path)&&!EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS.includes(row.path)
      ||row.path.startsWith('apps/web/lib/encyclopedia/'))
    &&same(CATALOG_RECOVERY_PRICING_FILES,[...new Set([...retained.pricingToServingFiles,...CATALOG_RECOVERY_CODE_PATHS])].sort())
    &&digest(CATALOG_RECOVERY_PRICING_DIFF);
}
export function catalogRecoveryIdentity(plan){
  const p=CATALOG_RECOVERY_EXACT_SOURCE_PROOF;
  return catalogRecoveryBindingReady()&&plan?.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].every(key=>plan[key]===p[key])
    &&plan.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&plan.countAcceptance===undefined;
}
export function isCatalogRecoveryProfile(plan){
  return catalogRecoveryIdentity(plan)&&Array.isArray(plan.runtimeFiles)
    &&same([...plan.runtimeFiles].sort(),CATALOG_RECOVERY_CODE_PATHS);
}
export function catalogRecoveryReleaseBindingReady(){
  return catalogRecoveryBindingReady()&&typeof CATALOG_RECOVERY_RETAINED_IMAGE==='string'
    &&/^sha256:[a-f0-9]{64}$/.test(CATALOG_RECOVERY_RETAINED_IMAGE)
    &&CATALOG_RECOVERY_RETAINED_IMAGE!=='sha256:'+'0'.repeat(64);
}
export function catalogRecoveryReceipt(receipt){
  return catalogRecoveryReleaseBindingReady()&&receipt?.release===CATALOG_RECOVERY_RUNTIME
    &&receipt.transition==='code-update'&&receipt.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&receipt.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&receipt.countAcceptance===undefined
    &&receipt.retainedRuntimeSha===CATALOG_RECOVERY_RETAINED_RUNTIME
    &&receipt.retainedImageId===CATALOG_RECOVERY_RETAINED_IMAGE;
}
export function checkedCatalogRecoveryAcceptedPredecessor(current){
  need(catalogRecoveryReleaseBindingReady(),'accepted_parent_unbound');
  need(current?.runtimeSha===CATALOG_RECOVERY_RETAINED_RUNTIME
    &&current.imageId===CATALOG_RECOVERY_RETAINED_IMAGE
    &&current.pricingRuntimeSha===CATALOG_RECOVERY_RETAINED_SERVING_PLAN.pricingRuntimeSha
    &&current.proof?.kind==='china-accepted-proof-v1','accepted_parent');
  return current;
}
export function catalogRecoverySourceProofPassed(proof,plan){
  return isCatalogRecoveryProfile(plan)&&sameRecord(proof,CATALOG_RECOVERY_EXACT_SOURCE_PROOF);
}
export async function verifyCatalogRecoveryReviewedSource({git,plan}){
  need(isCatalogRecoveryProfile(plan),'reviewed_release');
  need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
  need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
  const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
  need(same(changed,CATALOG_RECOVERY_CODE_PATHS),'reviewed_files');
  need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
  await verifyJapanDrivePageFillEuropeReviewedSource({git,plan:CATALOG_RECOVERY_RETAINED_SERVING_PLAN});
  for(const row of CATALOG_RECOVERY_REVIEWED_FILES)for(const [prefix,ref] of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
    const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
    if(row[prefix+'Sha256']===null)need(entry===''&&row[prefix+'Mode']===null,'absent_file');
    else need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
  }
  for(const row of [...EUROPE_LOCAL_REVIEWED_FILES,...JAPAN_DRIVE_PAGE_FILL_EUROPE_REVIEWED_FILES].filter(row=>!CATALOG_RECOVERY_CODE_PATHS.includes(row.path))){
    const entry=String(await git(['ls-tree','-z',plan.runtimeSha,'--',':(literal)'+row.path]));
    if(row.afterSha256===null)need(entry==='','retained_absent_file');
    else need(entry.startsWith(row.afterMode+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',plan.runtimeSha+':'+row.path]))===row.afterSha256,'retained_preserved_bytes');
  }
  return CATALOG_RECOVERY_EXACT_SOURCE_PROOF;
}
export async function verifyCatalogRecoveryPricingProjection({git,plan}){
  await verifyCatalogRecoveryReviewedSource({git,plan});
  const retainedPricingProjection=await verifyJapanDrivePageFillEuropePricingProjection({git,plan:CATALOG_RECOVERY_RETAINED_SERVING_PLAN});
  for(const [file,digest] of Object.entries(CATALOG_RECOVERY_PRICING_ORIGINALS))
    for(const ref of EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS.includes(file)?[plan.retainedRuntime]:[plan.retainedRuntime,plan.runtimeSha])
      need(hash(await git(['show',ref+':'+file]))===digest,'pricing_bytes');
  const projectedPricingFiles=europeModelSearchPricingProjectionRecords(CATALOG_RECOVERY_REVIEWED_FILES);
  for(const record of projectedPricingFiles){
    const before=Buffer.from(await git(['show',plan.retainedRuntime+':'+record.path]));
    const after=Buffer.from(await git(['show',plan.runtimeSha+':'+record.path]));
    need(hash(before)===record.beforeSha256&&hash(after)===record.afterSha256,'projected_pricing_bytes');
    need(restoreEuropeModelSearchPricingFile(record.path,after).equals(before),'pricing_restoration');
  }
  return Object.freeze({version:1,kind:'catalog-recovery-pricing-projection-v1',retainedRuntime:plan.retainedRuntime,
    runtimeSha:plan.runtimeSha,reviewedManifestSha256:CATALOG_RECOVERY_EXACT_SOURCE_PROOF.manifestSha256,
    originalPricingFiles:CATALOG_RECOVERY_PRICING_ORIGINALS,retainedPricingProjection,
    retainedSourceManifestSha256:JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.manifestSha256,
    acceptedPricingProjectionPreserved:true,projectedPricingFiles,formulasUnchanged:true,chinaPricingUnchanged:true,koreaPricingUnchanged:true,
    uaePricingUnchanged:true,greenPricingUnchanged:true,georgiaPricingUnchanged:true,europePricingUnchanged:true,encyclopediaBytesPreserved:true});
}
export function catalogRecoveryPricingProofPassed(proof,plan){
  const p=proof?.europeLocalPricingProjection,retained=CATALOG_RECOVERY_RETAINED_SERVING_PLAN;
  const previous=p?.retainedPricingProjection;
  const retainedProof={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:retained.runtimeSha,runtimeTree:retained.runtimeTree,
    pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
    pricingToServingDiffSha256:retained.pricingToServingDiffSha256,pricingToServingFiles:retained.pricingToServingFiles,
    retainedPricingToServingDiffSha256:JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN.pricingToServingDiffSha256,
    protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,europeLocalPricingProjection:previous};
  return catalogRecoveryIdentity(plan)&&proof?.version===1&&proof.kind==='china-serving-pricing-compatibility-v1'
    &&proof.pricingToServingDiffSha256===CATALOG_RECOVERY_PRICING_DIFF
    &&same(proof.pricingToServingFiles,CATALOG_RECOVERY_PRICING_FILES)
    &&p?.version===1&&p.kind==='catalog-recovery-pricing-projection-v1'
    &&p.runtimeSha===plan.runtimeSha&&p.retainedRuntime===retained.runtimeSha
    &&p.reviewedManifestSha256===CATALOG_RECOVERY_EXACT_SOURCE_PROOF.manifestSha256
    &&p.retainedSourceManifestSha256===JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.manifestSha256
    &&sameRecord(p.originalPricingFiles,CATALOG_RECOVERY_PRICING_ORIGINALS)
    &&japanDrivePageFillEuropePricingProofPassed(retainedProof,retained)
    &&flags.every(key=>p[key]===true&&previous[key]===true)
    &&p.acceptedPricingProjectionPreserved===true&&p.acceptedPricingPathsUnchanged===undefined&&p.europePricingUnchanged===true
    &&same(p.projectedPricingFiles,europeModelSearchPricingProjectionRecords(CATALOG_RECOVERY_REVIEWED_FILES))
    &&proof.protectedPricingPathsUnchanged===false&&proof.otherProtectedPricingPathsUnchanged===true
    &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
    &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
    &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256&&proof.sharedPricingExportOnly===undefined;
}

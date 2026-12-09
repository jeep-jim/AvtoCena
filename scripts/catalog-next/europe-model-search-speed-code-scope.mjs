import {createHash} from 'node:crypto';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_TIMING_POLICY,EUROPE_LOCAL_REVIEWED_FILES,
  EUROPE_LOCAL_EXACT_SOURCE_PROOF} from './europe-local-code-scope.mjs';
import {isJapanDrivePageFillEuropeProfile,JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF,
  JAPAN_DRIVE_PAGE_FILL_EUROPE_REVIEWED_FILES,JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN,
  verifyJapanDrivePageFillEuropeReviewedSource,verifyJapanDrivePageFillEuropePricingProjection,
  japanDrivePageFillEuropePricingProofPassed} from './japan-drive-page-fill-europe-code-scope.mjs';
import {EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF,EUROPE_MODEL_SEARCH_SPEED_RUNTIME,
  EUROPE_MODEL_SEARCH_SPEED_RETAINED_RUNTIME,EUROPE_MODEL_SEARCH_SPEED_RETAINED_IMAGE,
  EUROPE_MODEL_SEARCH_SPEED_ALLOWED_PATHS,EUROPE_MODEL_SEARCH_SPEED_REVIEWED_FILES,
  EUROPE_MODEL_SEARCH_SPEED_RETAINED_SERVING_PLAN,EUROPE_MODEL_SEARCH_SPEED_PRICING_ORIGINALS,
  EUROPE_MODEL_SEARCH_SPEED_PRICING_FILES,EUROPE_MODEL_SEARCH_SPEED_PRICING_DIFF} from './europe-model-search-speed-binding.mjs';
import {EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS,EUROPE_MODEL_SEARCH_PRICING_BASELINES,
  europeModelSearchPricingProjectionRecords,restoreEuropeModelSearchPricingFile} from './europe-model-search-pricing-projection.mjs';
export * from './europe-model-search-speed-binding.mjs';
export {JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN as EUROPE_MODEL_SEARCH_SPEED_EUROPE_SERVING_PLAN}
  from './japan-drive-page-fill-europe-code-scope.mjs';
export {EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS as EUROPE_MODEL_SEARCH_SPEED_PROJECTED_PRICING_PATHS,europeModelSearchPricingProjectionRecords as europeModelSearchSpeedPricingProjectionRecords} from './europe-model-search-pricing-projection.mjs';

export const EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS=Object.freeze(EUROPE_MODEL_SEARCH_SPEED_REVIEWED_FILES.map(row=>row.path));
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const sameRecord=(a,b)=>object(a)&&object(b)&&same(Object.keys(a).sort(),Object.keys(b).sort())
  &&Object.keys(b).every(key=>a[key]===b[key]);
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value)&&value!=='0'.repeat(40);
const need=(value,code)=>{if(!value)throw Error('europe_model_search_speed_'+code);};
const flags=['formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged',
  'greenPricingUnchanged','georgiaPricingUnchanged','encyclopediaBytesPreserved'];

export function europeModelSearchSpeedBindingReady(){
  const p=EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF,rows=EUROPE_MODEL_SEARCH_SPEED_REVIEWED_FILES;
  const retained=EUROPE_MODEL_SEARCH_SPEED_RETAINED_SERVING_PLAN;
  return object(p)&&Object.keys(p).sort().join(',')==='files,kind,manifestSha256,retainedRuntime,runtimeDiffSha256,runtimeSha,runtimeTree,version'
    &&p.version===1&&p.kind==='europe-model-search-speed-source-v1'
    &&p.retainedRuntime===EUROPE_MODEL_SEARCH_SPEED_RETAINED_RUNTIME
    &&p.runtimeSha===EUROPE_MODEL_SEARCH_SPEED_RUNTIME&&revision(p.runtimeSha)&&revision(p.runtimeTree)
    &&p.runtimeSha!==p.retainedRuntime&&digest(p.runtimeDiffSha256)&&digest(p.manifestSha256)
    &&Number.isSafeInteger(p.files)&&p.files>0&&p.files===EUROPE_MODEL_SEARCH_SPEED_ALLOWED_PATHS.length
    &&rows.length===p.files&&new Set(EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS).size===p.files
    &&same(EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS,EUROPE_MODEL_SEARCH_SPEED_ALLOWED_PATHS)
    &&same([...EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS].sort(),EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS)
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
    &&!rows.some(row=>Object.hasOwn(EUROPE_MODEL_SEARCH_SPEED_PRICING_ORIGINALS,row.path)&&!EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS.includes(row.path)
      ||row.path.startsWith('apps/web/lib/encyclopedia/'))
    &&same(EUROPE_MODEL_SEARCH_SPEED_PRICING_FILES,[...new Set([...retained.pricingToServingFiles,...EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS])].sort())
    &&digest(EUROPE_MODEL_SEARCH_SPEED_PRICING_DIFF);
}
export function europeModelSearchSpeedIdentity(plan){
  const p=EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF;
  return europeModelSearchSpeedBindingReady()&&plan?.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].every(key=>plan[key]===p[key])
    &&plan.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&plan.countAcceptance===undefined;
}
export function isEuropeModelSearchSpeedProfile(plan){
  return europeModelSearchSpeedIdentity(plan)&&Array.isArray(plan.runtimeFiles)
    &&same([...plan.runtimeFiles].sort(),EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS);
}
export function europeModelSearchSpeedReleaseBindingReady(){
  return europeModelSearchSpeedBindingReady()&&typeof EUROPE_MODEL_SEARCH_SPEED_RETAINED_IMAGE==='string'
    &&/^sha256:[a-f0-9]{64}$/.test(EUROPE_MODEL_SEARCH_SPEED_RETAINED_IMAGE)
    &&EUROPE_MODEL_SEARCH_SPEED_RETAINED_IMAGE!=='sha256:'+'0'.repeat(64);
}
export function europeModelSearchSpeedReceipt(receipt){
  return europeModelSearchSpeedReleaseBindingReady()&&receipt?.release===EUROPE_MODEL_SEARCH_SPEED_RUNTIME
    &&receipt.transition==='code-update'&&receipt.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&receipt.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&receipt.countAcceptance===undefined
    &&receipt.retainedRuntimeSha===EUROPE_MODEL_SEARCH_SPEED_RETAINED_RUNTIME
    &&receipt.retainedImageId===EUROPE_MODEL_SEARCH_SPEED_RETAINED_IMAGE;
}
export function checkedEuropeModelSearchSpeedAcceptedPredecessor(current){
  need(europeModelSearchSpeedReleaseBindingReady(),'accepted_parent_unbound');
  need(current?.runtimeSha===EUROPE_MODEL_SEARCH_SPEED_RETAINED_RUNTIME
    &&current.imageId===EUROPE_MODEL_SEARCH_SPEED_RETAINED_IMAGE
    &&current.pricingRuntimeSha===EUROPE_MODEL_SEARCH_SPEED_RETAINED_SERVING_PLAN.pricingRuntimeSha
    &&current.proof?.kind==='china-accepted-proof-v1','accepted_parent');
  return current;
}
export function europeModelSearchSpeedSourceProofPassed(proof,plan){
  return isEuropeModelSearchSpeedProfile(plan)&&sameRecord(proof,EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF);
}
export async function verifyEuropeModelSearchSpeedReviewedSource({git,plan}){
  need(isEuropeModelSearchSpeedProfile(plan),'reviewed_release');
  need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
  need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
  const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
  need(same(changed,EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS),'reviewed_files');
  need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
  await verifyJapanDrivePageFillEuropeReviewedSource({git,plan:EUROPE_MODEL_SEARCH_SPEED_RETAINED_SERVING_PLAN});
  for(const row of EUROPE_MODEL_SEARCH_SPEED_REVIEWED_FILES)for(const [prefix,ref] of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
    const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
    if(row[prefix+'Sha256']===null)need(entry===''&&row[prefix+'Mode']===null,'absent_file');
    else need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
  }
  for(const row of [...EUROPE_LOCAL_REVIEWED_FILES,...JAPAN_DRIVE_PAGE_FILL_EUROPE_REVIEWED_FILES].filter(row=>!EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS.includes(row.path))){
    const entry=String(await git(['ls-tree','-z',plan.runtimeSha,'--',':(literal)'+row.path]));
    if(row.afterSha256===null)need(entry==='','retained_absent_file');
    else need(entry.startsWith(row.afterMode+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',plan.runtimeSha+':'+row.path]))===row.afterSha256,'retained_preserved_bytes');
  }
  return EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF;
}
export async function verifyEuropeModelSearchSpeedPricingProjection({git,plan}){
  await verifyEuropeModelSearchSpeedReviewedSource({git,plan});
  const retainedPricingProjection=await verifyJapanDrivePageFillEuropePricingProjection({git,plan:EUROPE_MODEL_SEARCH_SPEED_RETAINED_SERVING_PLAN});
  for(const [file,digest] of Object.entries(EUROPE_MODEL_SEARCH_SPEED_PRICING_ORIGINALS))
    for(const ref of EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS.includes(file)?[plan.retainedRuntime]:[plan.retainedRuntime,plan.runtimeSha])
      need(hash(await git(['show',ref+':'+file]))===digest,'pricing_bytes');
  const projectedPricingFiles=europeModelSearchPricingProjectionRecords(EUROPE_MODEL_SEARCH_SPEED_REVIEWED_FILES);
  for(const record of projectedPricingFiles){
    const before=Buffer.from(await git(['show',plan.retainedRuntime+':'+record.path]));
    const after=Buffer.from(await git(['show',plan.runtimeSha+':'+record.path]));
    need(hash(before)===record.beforeSha256&&hash(after)===record.afterSha256,'projected_pricing_bytes');
    need(restoreEuropeModelSearchPricingFile(record.path,after).equals(before),'pricing_restoration');
  }
  return Object.freeze({version:1,kind:'europe-model-search-speed-pricing-projection-v1',retainedRuntime:plan.retainedRuntime,
    runtimeSha:plan.runtimeSha,reviewedManifestSha256:EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF.manifestSha256,
    originalPricingFiles:EUROPE_MODEL_SEARCH_SPEED_PRICING_ORIGINALS,retainedPricingProjection,
    retainedSourceManifestSha256:JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.manifestSha256,
    acceptedPricingProjectionPreserved:true,projectedPricingFiles,formulasUnchanged:true,chinaPricingUnchanged:true,koreaPricingUnchanged:true,
    uaePricingUnchanged:true,greenPricingUnchanged:true,georgiaPricingUnchanged:true,europePricingUnchanged:true,encyclopediaBytesPreserved:true});
}
export function europeModelSearchSpeedPricingProofPassed(proof,plan){
  const p=proof?.europeLocalPricingProjection,retained=EUROPE_MODEL_SEARCH_SPEED_RETAINED_SERVING_PLAN;
  const previous=p?.retainedPricingProjection;
  const retainedProof={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:retained.runtimeSha,runtimeTree:retained.runtimeTree,
    pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
    pricingToServingDiffSha256:retained.pricingToServingDiffSha256,pricingToServingFiles:retained.pricingToServingFiles,
    retainedPricingToServingDiffSha256:JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN.pricingToServingDiffSha256,
    protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,europeLocalPricingProjection:previous};
  return europeModelSearchSpeedIdentity(plan)&&proof?.version===1&&proof.kind==='china-serving-pricing-compatibility-v1'
    &&proof.pricingToServingDiffSha256===EUROPE_MODEL_SEARCH_SPEED_PRICING_DIFF
    &&same(proof.pricingToServingFiles,EUROPE_MODEL_SEARCH_SPEED_PRICING_FILES)
    &&p?.version===1&&p.kind==='europe-model-search-speed-pricing-projection-v1'
    &&p.runtimeSha===plan.runtimeSha&&p.retainedRuntime===retained.runtimeSha
    &&p.reviewedManifestSha256===EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF.manifestSha256
    &&p.retainedSourceManifestSha256===JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.manifestSha256
    &&sameRecord(p.originalPricingFiles,EUROPE_MODEL_SEARCH_SPEED_PRICING_ORIGINALS)
    &&japanDrivePageFillEuropePricingProofPassed(retainedProof,retained)
    &&flags.every(key=>p[key]===true&&previous[key]===true)
    &&p.acceptedPricingProjectionPreserved===true&&p.acceptedPricingPathsUnchanged===undefined&&p.europePricingUnchanged===true
    &&same(p.projectedPricingFiles,europeModelSearchPricingProjectionRecords(EUROPE_MODEL_SEARCH_SPEED_REVIEWED_FILES))
    &&proof.protectedPricingPathsUnchanged===false&&proof.otherProtectedPricingPathsUnchanged===true
    &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
    &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
    &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256&&proof.sharedPricingExportOnly===undefined;
}

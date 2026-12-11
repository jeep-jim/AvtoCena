import {CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES} from './catalog-brand-model-binding.mjs';
import {createHash} from 'node:crypto';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_TIMING_POLICY} from './europe-local-code-scope.mjs';
import {isCatalogAwdProfile,CATALOG_AWD_EXACT_SOURCE_PROOF,CATALOG_AWD_RETAINED_SERVING_PLAN,
  CATALOG_AWD_REVIEWED_FILES,CATALOG_AWD_PRICING_ORIGINALS,
  verifyCatalogAwdReviewedSource,verifyCatalogAwdPricingProjection,catalogAwdPricingProofPassed}
  from './catalog-brand-model-awd-code-scope.mjs';
import {JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF,JAPAN_DRIVE_SPEED_RUNTIME,JAPAN_DRIVE_SPEED_RETAINED_RUNTIME,
  JAPAN_DRIVE_SPEED_RELEASE_READY,JAPAN_DRIVE_SPEED_RETAINED_IMAGE,JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN,
  JAPAN_DRIVE_SPEED_ALLOWED_PATHS,JAPAN_DRIVE_SPEED_REVIEWED_FILES,JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES,
  JAPAN_DRIVE_SPEED_PRICING_FILES,JAPAN_DRIVE_SPEED_PRICING_DIFF} from './japan-drive-speed-binding.mjs';
export * from './japan-drive-speed-binding.mjs';
export {CATALOG_AWD_PRICING_ORIGINALS as JAPAN_DRIVE_SPEED_PRICING_ORIGINALS} from './catalog-brand-model-awd-code-scope.mjs';
export const JAPAN_DRIVE_SPEED_PROJECTED_PRICING_PATHS=Object.freeze([]);

export const JAPAN_DRIVE_SPEED_CODE_PATHS=Object.freeze(JAPAN_DRIVE_SPEED_REVIEWED_FILES.map(row=>row.path));
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const sameRecord=(a,b)=>object(a)&&object(b)&&same(Object.keys(a).sort(),Object.keys(b).sort())
  &&Object.keys(b).every(key=>a[key]===b[key]);
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value)&&value!=='0'.repeat(40);
const need=(value,code)=>{if(!value)throw Error('japan_drive_speed_'+code);};
const flags=['formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged',
  'greenPricingUnchanged','georgiaPricingUnchanged','europePricingUnchanged','encyclopediaBytesPreserved'];

export function japanDriveSpeedBindingReady(){
  const p=JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF,rows=JAPAN_DRIVE_SPEED_REVIEWED_FILES;
  const retained=JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN;
  return object(p)&&Object.keys(p).sort().join(',')==='files,kind,manifestSha256,retainedRuntime,runtimeDiffSha256,runtimeSha,runtimeTree,version'
    &&p.version===1&&p.kind==='japan-drive-speed-source-v1'
    &&p.retainedRuntime===JAPAN_DRIVE_SPEED_RETAINED_RUNTIME
    &&p.runtimeSha===JAPAN_DRIVE_SPEED_RUNTIME&&revision(p.runtimeSha)&&revision(p.runtimeTree)
    &&p.runtimeSha!==p.retainedRuntime&&digest(p.runtimeDiffSha256)&&digest(p.manifestSha256)
    &&Number.isSafeInteger(p.files)&&p.files>0&&p.files===JAPAN_DRIVE_SPEED_ALLOWED_PATHS.length
    &&rows.length===p.files&&new Set(JAPAN_DRIVE_SPEED_CODE_PATHS).size===p.files
    &&same(JAPAN_DRIVE_SPEED_CODE_PATHS,JAPAN_DRIVE_SPEED_ALLOWED_PATHS)
    &&same([...JAPAN_DRIVE_SPEED_CODE_PATHS].sort(),JAPAN_DRIVE_SPEED_CODE_PATHS)
    &&rows.every(row=>object(row)&&Object.keys(row).sort().join(',')==='afterMode,afterSha256,beforeMode,beforeSha256,path'
      &&typeof row.path==='string'&&row.path.length>0&&!row.path.startsWith('/')&&!/[\x00-\x1f\x7f\\]/.test(row.path)
      &&row.path.split('/').every(part=>part!==''&&part!=='.'&&part!=='..')
      &&row.afterMode==='100644'&&digest(row.afterSha256)
      &&(row.beforeMode===null&&row.beforeSha256===null||row.beforeMode==='100644'&&digest(row.beforeSha256))
      &&row.beforeSha256!==row.afterSha256)
    &&hash(JSON.stringify(rows))===p.manifestSha256
    &&isCatalogAwdProfile(retained)&&retained.runtimeSha===p.retainedRuntime
    &&retained.runtimeSha===CATALOG_AWD_EXACT_SOURCE_PROOF.runtimeSha
    &&!rows.some(row=>Object.hasOwn(CATALOG_AWD_PRICING_ORIGINALS,row.path)||row.path.startsWith('apps/web/lib/encyclopedia/'))
    &&same(JAPAN_DRIVE_SPEED_PRICING_FILES,[...new Set([...retained.pricingToServingFiles,...JAPAN_DRIVE_SPEED_CODE_PATHS])].sort())
    &&same(JAPAN_DRIVE_SPEED_CODE_PATHS,["apps/web/components/catalog/AjesCatalog.tsx","apps/web/components/catalog/CatalogFilters.tsx","apps/web/components/catalog/catalog-sidebar.css","apps/web/lib/catalog/ajes-catalog.ts","tests/browser/ajes-pagination.mjs","tests/japan-drive-instant-preview.test.ts","tests/japan-drive-visible-pricing.test.ts"])
    &&sameRecord(JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES,Object.fromEntries(Object.entries(CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES)
      .map(([file,before])=>[file,rows.find(row=>row.path===file)?.afterSha256??before])))
    &&digest(JAPAN_DRIVE_SPEED_PRICING_DIFF);
}
export function japanDriveSpeedIdentity(plan){
  const p=JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF;
  return japanDriveSpeedBindingReady()&&plan?.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].every(key=>plan[key]===p[key])
    &&plan.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&plan.countAcceptance===undefined;
}
export function isJapanDriveSpeedProfile(plan){
  return japanDriveSpeedIdentity(plan)&&Array.isArray(plan.runtimeFiles)
    &&same([...plan.runtimeFiles].sort(),JAPAN_DRIVE_SPEED_CODE_PATHS);
}
export function japanDriveSpeedReleaseBindingReady(){
  return japanDriveSpeedBindingReady()&&JAPAN_DRIVE_SPEED_RELEASE_READY===true
    &&typeof JAPAN_DRIVE_SPEED_RETAINED_IMAGE==='string'
    &&/^sha256:[a-f0-9]{64}$/.test(JAPAN_DRIVE_SPEED_RETAINED_IMAGE)
    &&JAPAN_DRIVE_SPEED_RETAINED_IMAGE!=='sha256:'+'0'.repeat(64);
}
export function japanDriveSpeedReceipt(receipt){
  return japanDriveSpeedReleaseBindingReady()&&receipt?.release===JAPAN_DRIVE_SPEED_RUNTIME
    &&receipt.transition==='code-update'&&receipt.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&receipt.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&receipt.countAcceptance===undefined
    &&receipt.retainedRuntimeSha===JAPAN_DRIVE_SPEED_RETAINED_RUNTIME
    &&receipt.retainedImageId===JAPAN_DRIVE_SPEED_RETAINED_IMAGE;
}
export function checkedJapanDriveSpeedAcceptedPredecessor(current){
  need(japanDriveSpeedReleaseBindingReady(),'accepted_parent_unbound');
  need(current?.runtimeSha===JAPAN_DRIVE_SPEED_RETAINED_RUNTIME
    &&current.imageId===JAPAN_DRIVE_SPEED_RETAINED_IMAGE
    &&current.pricingRuntimeSha===JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN.pricingRuntimeSha
    &&current.proof?.kind==='china-accepted-proof-v1','accepted_parent');
  return current;
}
export function japanDriveSpeedSourceProofPassed(proof,plan){
  return isJapanDriveSpeedProfile(plan)&&sameRecord(proof,JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF);
}
export async function verifyJapanDriveSpeedReviewedSource({git,plan}){
  need(isJapanDriveSpeedProfile(plan),'reviewed_release');
  need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
  need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
  const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
  need(same(changed,JAPAN_DRIVE_SPEED_CODE_PATHS),'reviewed_files');
  need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
  await verifyCatalogAwdReviewedSource({git,plan:JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN});
  for(const row of JAPAN_DRIVE_SPEED_REVIEWED_FILES)for(const [prefix,ref] of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
    const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
    if(row[prefix+'Sha256']===null)need(entry===''&&row[prefix+'Mode']===null,'absent_file');
    else need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
  }
  for(const row of CATALOG_AWD_REVIEWED_FILES.filter(row=>!JAPAN_DRIVE_SPEED_CODE_PATHS.includes(row.path))){
    const entry=String(await git(['ls-tree','-z',plan.runtimeSha,'--',':(literal)'+row.path]));
    if(row.afterSha256===null)need(entry==='','retained_absent_file');
    else need(entry.startsWith(row.afterMode+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',plan.runtimeSha+':'+row.path]))===row.afterSha256,'retained_preserved_bytes');
  }
  return JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF;
}
export async function verifyJapanDriveSpeedProtectedPricingBytes({git,plan}){
  need(isJapanDriveSpeedProfile(plan),'reviewed_release');
  for(const file of Object.keys(CATALOG_AWD_PRICING_ORIGINALS))
    need(hash(await git(['show',plan.runtimeSha+':'+file]))===hash(await git(['show',plan.retainedRuntime+':'+file])),'pricing_bytes');
  return true;
}
export async function verifyJapanDriveSpeedPricingProjection({git,plan}){
  await verifyJapanDriveSpeedReviewedSource({git,plan});
  const retainedPricingProjection=await verifyCatalogAwdPricingProjection({git,plan:JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN});
  await verifyJapanDriveSpeedProtectedPricingBytes({git,plan});
  return Object.freeze({version:1,kind:'japan-drive-speed-pricing-v1',retainedRuntime:plan.retainedRuntime,
    runtimeSha:plan.runtimeSha,reviewedManifestSha256:JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF.manifestSha256,
    originalPricingFiles:CATALOG_AWD_PRICING_ORIGINALS,retainedPricingProjection,
    retainedSourceManifestSha256:CATALOG_AWD_EXACT_SOURCE_PROOF.manifestSha256,
    acceptedPricingProjectionPreserved:true,acceptedPricingPathsUnchanged:true,...Object.fromEntries(flags.map(key=>[key,true]))});
}
export function japanDriveSpeedPricingProofPassed(proof,plan){
  const p=proof?.europeLocalPricingProjection,retained=JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN;
  const previous=p?.retainedPricingProjection;
  const retainedProof={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:retained.runtimeSha,runtimeTree:retained.runtimeTree,
    pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
    pricingToServingDiffSha256:retained.pricingToServingDiffSha256,pricingToServingFiles:retained.pricingToServingFiles,
    retainedPricingToServingDiffSha256:CATALOG_AWD_RETAINED_SERVING_PLAN.pricingToServingDiffSha256,
    protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,europeLocalPricingProjection:previous};
  return japanDriveSpeedIdentity(plan)&&proof?.version===1&&proof.kind==='china-serving-pricing-compatibility-v1'
    &&proof.pricingToServingDiffSha256===JAPAN_DRIVE_SPEED_PRICING_DIFF
    &&same(proof.pricingToServingFiles,JAPAN_DRIVE_SPEED_PRICING_FILES)
    &&p?.version===1&&p.kind==='japan-drive-speed-pricing-v1'
    &&p.runtimeSha===plan.runtimeSha&&p.retainedRuntime===retained.runtimeSha
    &&p.reviewedManifestSha256===JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF.manifestSha256
    &&p.retainedSourceManifestSha256===CATALOG_AWD_EXACT_SOURCE_PROOF.manifestSha256
    &&sameRecord(p.originalPricingFiles,CATALOG_AWD_PRICING_ORIGINALS)
    &&catalogAwdPricingProofPassed(retainedProof,retained)
    &&flags.every(key=>p[key]===true&&previous[key]===true)
    &&p.acceptedPricingProjectionPreserved===true&&p.acceptedPricingPathsUnchanged===true
    &&p.projectedPricingFiles===undefined
    &&proof.protectedPricingPathsUnchanged===false&&proof.otherProtectedPricingPathsUnchanged===true
    &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
    &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
    &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256&&proof.sharedPricingExportOnly===undefined;
}

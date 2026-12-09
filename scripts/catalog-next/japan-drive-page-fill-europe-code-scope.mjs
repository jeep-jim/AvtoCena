import {createHash} from 'node:crypto';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_TIMING_POLICY,EUROPE_LOCAL_REVIEWED_FILES,
  EUROPE_LOCAL_EXACT_SOURCE_PROOF,EUROPE_LOCAL_RETAINED_SERVING_PLAN,isEuropeLocalProfile,
  verifyEuropeLocalReviewedSource,verifyEuropeLocalPricingProjection} from './europe-local-code-scope.mjs';
import {JAPAN_DRIVE_PAGE_FILL_REVIEWED_FILES,JAPAN_DRIVE_PAGE_FILL_CODE_PATHS} from './japan-drive-page-fill-code-scope.mjs';
import {verifyJapanDriveCountReviewedSource} from './japan-drive-count-code-scope.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF,JAPAN_DRIVE_PAGE_FILL_EUROPE_REVIEWED_FILES,
  JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN,JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_ORIGINALS,
  JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_FILES,JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_DIFF} from './japan-drive-page-fill-europe-binding.mjs';
export * from './japan-drive-page-fill-europe-binding.mjs';

export const JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_RUNTIME='d507e2cf1b5821d47497023e79150a45ea57a8af';
// The branch and a successful CI run do not establish production acceptance.
// This pin remains absent until the actual accepted Europe receipt is reviewed.
export const JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_IMAGE=null;
export const JAPAN_DRIVE_PAGE_FILL_EUROPE_CODE_PATHS=Object.freeze(JAPAN_DRIVE_PAGE_FILL_EUROPE_REVIEWED_FILES.map(row=>row.path));
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const need=(value,code)=>{if(!value)throw Error('japan_drive_page_fill_europe_'+code);};

export function japanDrivePageFillEuropeBindingReady(){
  const p=JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF,rows=JAPAN_DRIVE_PAGE_FILL_EUROPE_REVIEWED_FILES;
  const legacy=new Map(JAPAN_DRIVE_PAGE_FILL_REVIEWED_FILES.map(row=>[row.path,row]));
  return p.version===1&&p.kind==='japan-drive-page-fill-europe-source-v1'
    &&p.retainedRuntime===JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_RUNTIME
    &&revision(p.runtimeSha)&&revision(p.runtimeTree)&&p.runtimeSha!==p.retainedRuntime
    &&digest(p.runtimeDiffSha256)&&digest(p.manifestSha256)&&p.files===24&&rows.length===p.files
    &&same([...JAPAN_DRIVE_PAGE_FILL_EUROPE_CODE_PATHS].sort(),JAPAN_DRIVE_PAGE_FILL_EUROPE_CODE_PATHS)
    &&same(JAPAN_DRIVE_PAGE_FILL_EUROPE_CODE_PATHS,JAPAN_DRIVE_PAGE_FILL_CODE_PATHS)
    &&new Set(JAPAN_DRIVE_PAGE_FILL_EUROPE_CODE_PATHS).size===p.files
    &&rows.every(row=>object(row)&&Object.keys(row).sort().join(',')==='afterMode,afterSha256,beforeMode,beforeSha256,path'
      &&row.afterMode==='100644'&&digest(row.afterSha256)
      &&(row.beforeMode===null&&row.beforeSha256===null||row.beforeMode==='100644'&&digest(row.beforeSha256))
      &&row.beforeSha256!==row.afterSha256
      &&row.beforeMode===legacy.get(row.path)?.beforeMode&&row.beforeSha256===legacy.get(row.path)?.beforeSha256
      &&(row.path==='.github/workflows/verify-japan-drive-native.yml'||row.afterSha256===legacy.get(row.path)?.afterSha256))
    &&hash(JSON.stringify(rows))===p.manifestSha256
    &&isEuropeLocalProfile(JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN)
    &&JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN.runtimeSha===p.retainedRuntime
    &&JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN.pricingToServingDiffSha256==='614b7dd3a190e8bf1298fab5e4198819388d9bbbef469ffc61972e9c1995ef85'
    &&EUROPE_LOCAL_REVIEWED_FILES.every(row=>!JAPAN_DRIVE_PAGE_FILL_EUROPE_CODE_PATHS.includes(row.path))
    &&!rows.some(row=>Object.hasOwn(JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_ORIGINALS,row.path)||row.path.startsWith('apps/web/lib/encyclopedia/'))
    &&JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_FILES.length===614&&digest(JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_DIFF);
}

export function japanDrivePageFillEuropeIdentity(plan){
  const p=JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF;
  return japanDrivePageFillEuropeBindingReady()&&plan?.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].every(key=>plan[key]===p[key])
    &&plan.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&plan.countAcceptance===undefined;
}
export function isJapanDrivePageFillEuropeProfile(plan){
  return japanDrivePageFillEuropeIdentity(plan)&&Array.isArray(plan.runtimeFiles)
    &&same([...plan.runtimeFiles].sort(),JAPAN_DRIVE_PAGE_FILL_EUROPE_CODE_PATHS);
}
export function japanDrivePageFillEuropeReleaseBindingReady(){
  return japanDrivePageFillEuropeBindingReady()&&typeof JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_IMAGE==='string'
    &&/^sha256:[a-f0-9]{64}$/.test(JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_IMAGE)
    &&JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_IMAGE!=='sha256:'+'0'.repeat(64);
}
export function japanDrivePageFillEuropeReceipt(receipt){
  return japanDrivePageFillEuropeReleaseBindingReady()&&receipt?.release===JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.runtimeSha
    &&receipt.transition==='code-update'&&receipt.codeScope===EUROPE_LOCAL_CODE_SCOPE
    &&receipt.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&receipt.countAcceptance===undefined
    &&receipt.retainedRuntimeSha===JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_RUNTIME
    &&receipt.retainedImageId===JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_IMAGE;
}
/** The caller supplies its freshly authenticated accepted generation reference. */
export function checkedJapanDrivePageFillEuropeAcceptedPredecessor(current){
  need(japanDrivePageFillEuropeReleaseBindingReady(),'accepted_parent_unbound');
  need(current?.runtimeSha===JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_RUNTIME
    &&current.imageId===JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_IMAGE
    &&current.pricingRuntimeSha===JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN.pricingRuntimeSha
    &&current.proof?.kind==='china-accepted-proof-v1','accepted_parent');
  return current;
}
export function japanDrivePageFillEuropeSourceProofPassed(proof,plan){
  return isJapanDrivePageFillEuropeProfile(plan)&&same(proof,JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF);
}
export async function verifyJapanDrivePageFillEuropeReviewedSource({git,plan}){
  need(isJapanDrivePageFillEuropeProfile(plan),'reviewed_release');
  need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
  need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
  const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
  need(same(changed,JAPAN_DRIVE_PAGE_FILL_EUROPE_CODE_PATHS),'reviewed_files');
  need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
  await verifyEuropeLocalReviewedSource({git,plan:JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN});
  await verifyJapanDriveCountReviewedSource({git,plan:EUROPE_LOCAL_RETAINED_SERVING_PLAN});
  for(const row of JAPAN_DRIVE_PAGE_FILL_EUROPE_REVIEWED_FILES)for(const [prefix,ref] of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
    const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
    if(row[prefix+'Sha256']===null)need(entry===''&&row[prefix+'Mode']===null,'absent_file');
    else need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
  }
  for(const row of EUROPE_LOCAL_REVIEWED_FILES){
    const entry=String(await git(['ls-tree','-z',plan.runtimeSha,'--',':(literal)'+row.path]));
    if(row.afterSha256===null)need(entry==='','europe_absent_file');
    else need(entry.startsWith(row.afterMode+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
      &&hash(await git(['show',plan.runtimeSha+':'+row.path]))===row.afterSha256,'europe_preserved_bytes');
  }
  return JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF;
}
export async function verifyJapanDrivePageFillEuropePricingProjection({git,plan}){
  await verifyJapanDrivePageFillEuropeReviewedSource({git,plan});
  const europeProjection=await verifyEuropeLocalPricingProjection({git,plan:JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN});
  for(const [file,digest] of Object.entries(JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_ORIGINALS))
    for(const ref of [plan.retainedRuntime,plan.runtimeSha])need(hash(await git(['show',ref+':'+file]))===digest,'pricing_bytes');
  return Object.freeze({version:1,kind:'japan-drive-page-fill-europe-pricing-projection-v1',retainedRuntime:plan.retainedRuntime,
    runtimeSha:plan.runtimeSha,reviewedManifestSha256:JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.manifestSha256,
    originalPricingFiles:JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_ORIGINALS,europeProjection,
    preservedEuropeManifestSha256:EUROPE_LOCAL_EXACT_SOURCE_PROOF.manifestSha256,
    acceptedPricingPathsUnchanged:true,formulasUnchanged:true,chinaPricingUnchanged:true,koreaPricingUnchanged:true,
    uaePricingUnchanged:true,greenPricingUnchanged:true,georgiaPricingUnchanged:true,europePricingUnchanged:true,encyclopediaBytesPreserved:true});
}
export function japanDrivePageFillEuropePricingProofPassed(proof,plan){
  const p=proof?.europeLocalPricingProjection,retained=JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN;
  const predecessor=p?.europeProjection;
  return japanDrivePageFillEuropeIdentity(plan)&&proof?.version===1&&proof.kind==='china-serving-pricing-compatibility-v1'
    &&proof.pricingToServingDiffSha256===JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_DIFF
    &&same(proof.pricingToServingFiles,JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_FILES)
    &&p?.version===1&&p.kind==='japan-drive-page-fill-europe-pricing-projection-v1'
    &&p.runtimeSha===plan.runtimeSha&&p.retainedRuntime===retained.runtimeSha
    &&p.reviewedManifestSha256===JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF.manifestSha256
    &&p.preservedEuropeManifestSha256===EUROPE_LOCAL_EXACT_SOURCE_PROOF.manifestSha256
    &&same(p.originalPricingFiles,JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_ORIGINALS)
    &&predecessor?.version===1&&predecessor.kind==='europe-local-pricing-projection-v1'
    &&predecessor.runtimeSha===retained.runtimeSha&&predecessor.retainedRuntime===retained.retainedRuntime
    &&predecessor.reviewedManifestSha256===EUROPE_LOCAL_EXACT_SOURCE_PROOF.manifestSha256
    &&predecessor.sharedPricingOriginalSha256===EUROPE_LOCAL_REVIEWED_FILES.find(row=>row.path==='apps/web/lib/catalog/live-business-pricing.ts')?.beforeSha256
    &&['formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','georgiaPricingUnchanged','encyclopediaBytesPreserved'].every(key=>p[key]===true&&predecessor[key]===true)
    &&p.acceptedPricingPathsUnchanged===true&&p.europePricingUnchanged===true
    &&proof.protectedPricingPathsUnchanged===false&&proof.otherProtectedPricingPathsUnchanged===true
    &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
    &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
    &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256&&proof.sharedPricingExportOnly===undefined;
}

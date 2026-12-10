import {createHash} from 'node:crypto';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_TIMING_POLICY} from './europe-local-code-scope.mjs';
import {CATALOG_RECOVERY_EXACT_SOURCE_PROOF,CATALOG_RECOVERY_REVIEWED_FILES,CATALOG_RECOVERY_PRICING_FILES,CATALOG_RECOVERY_RETAINED_SERVING_PLAN,
 CATALOG_RECOVERY_PRICING_DIFF,isCatalogRecoveryProfile,verifyCatalogRecoveryReviewedSource,
 verifyCatalogRecoveryPricingProjection,catalogRecoveryPricingProofPassed} from './catalog-recovery-code-scope.mjs';
import {JAPAN_GROUPED_COUNT_BINDING,JAPAN_GROUPED_COUNT_RETAINED_RUNTIME,
 JAPAN_GROUPED_COUNT_RETAINED_SERVING_PLAN} from './japan-grouped-count-binding.mjs';
export * from './japan-grouped-count-binding.mjs';

const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const keys=(value,names)=>object(value)&&same(Object.keys(value).sort(),[...names].sort());
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value)&&value!=='0'.repeat(40);
const need=(value,code)=>{if(!value)throw Error('japan_grouped_count_'+code);};
const flags=Object.freeze(['acceptedPricingProjectionPreserved','formulasUnchanged','chinaPricingUnchanged',
 'koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','georgiaPricingUnchanged',
 'europePricingUnchanged','encyclopediaBytesPreserved']);
export const JAPAN_GROUPED_COUNT_ALLOWED_PATHS=Object.freeze([
 'apps/web/lib/catalog/ajes-catalog.ts','apps/web/lib/catalog/ajes-client.ts',
 'apps/web/lib/catalog/ajes-count-display.ts','apps/web/lib/catalog/ajes-grouped-count-acceptance.ts',
 'apps/web/lib/catalog/ajes-grouped-count-evaluator.ts','apps/web/lib/catalog/ajes-grouped-count-proof.ts',
 'apps/web/lib/catalog/ajes-grouped-count-query.ts','apps/web/lib/catalog/ajes-grouped-count-runtime.ts',
 'apps/web/lib/catalog/ajes-grouped-count.ts','apps/web/lib/catalog/brands.ts','apps/web/lib/catalog/japan-drive.ts',
 'docs/operations/2026-12-10-japan-grouped-count-status.md','tests/ajes-count-progressive.test.ts','tests/ajes-count-unavailable.test.ts',
 'tests/ajes-grouped-count-query.test.ts','tests/ajes-grouped-count-reader.test.ts',
 'tests/ajes-grouped-count-route.test.ts','tests/ajes-grouped-count-sql-parity.test.ts',
 'tests/ajes-japan-only.test.ts','tests/ajes-source-count.test.ts',
 'tests/helpers/ajes-grouped-count-v2-reference.ts',
]);
const required=JAPAN_GROUPED_COUNT_ALLOWED_PATHS.filter(name=>name.startsWith('apps/')||name.includes('/ajes-grouped-count-'));
const sourceKeys=['version','kind','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','manifestSha256','files'];

/** Pure structural check, also used by offline fixtures. Production entry points
 * below always bind to the one committed constant, never a caller argument. */
export function checkedJapanGroupedCountBinding(value){
 const p=value?.sourceProof,rows=value?.reviewedFiles,retained=JAPAN_GROUPED_COUNT_RETAINED_SERVING_PLAN;
 if(!keys(value,['version','enabled','sourceProof','reviewedFiles','retainedImage',
  'retainedAcceptanceReceiptSha256','countObservationReceiptSha256','pricingFiles','pricingDiffSha256'])
  ||value.version!==1||value.enabled!==true||!keys(p,sourceKeys)||p.version!==1||p.kind!=='japan-grouped-count-source-v1'
  ||p.retainedRuntime!==JAPAN_GROUPED_COUNT_RETAINED_RUNTIME||!revision(p.runtimeSha)||p.runtimeSha===p.retainedRuntime
  ||!revision(p.runtimeTree)||!digest(p.runtimeDiffSha256)||!digest(p.manifestSha256)
  ||!Array.isArray(rows)||!Number.isSafeInteger(p.files)||p.files<=0||p.files!==rows.length
  ||!digest(value.retainedAcceptanceReceiptSha256)||!digest(value.countObservationReceiptSha256)
  ||typeof value.retainedImage!=='string'||!/^sha256:[a-f0-9]{64}$/.test(value.retainedImage)
  ||value.retainedImage==='sha256:'+'0'.repeat(64)||!digest(value.pricingDiffSha256)
  ||!isCatalogRecoveryProfile(retained)||retained.runtimeSha!==JAPAN_GROUPED_COUNT_RETAINED_RUNTIME
  ||retained.runtimeSha!==CATALOG_RECOVERY_EXACT_SOURCE_PROOF.runtimeSha)return false;
 const paths=rows.map(row=>row?.path);
 return new Set(paths).size===paths.length&&same(paths,[...paths].sort())
  &&required.every(name=>paths.includes(name))&&paths.every(name=>JAPAN_GROUPED_COUNT_ALLOWED_PATHS.includes(name))
  &&rows.every(row=>keys(row,['path','beforeMode','beforeSha256','afterMode','afterSha256'])
   &&row.afterMode==='100644'&&digest(row.afterSha256)&&row.beforeSha256!==row.afterSha256
   &&(row.beforeMode===null&&row.beforeSha256===null||row.beforeMode==='100644'&&digest(row.beforeSha256)))
  &&hash(JSON.stringify(rows))===p.manifestSha256
  &&same(value.pricingFiles,[...new Set([...retained.pricingToServingFiles,...paths])].sort());
}

export const JAPAN_GROUPED_COUNT_EXACT_SOURCE_PROOF=JAPAN_GROUPED_COUNT_BINDING.sourceProof;
export const JAPAN_GROUPED_COUNT_RUNTIME=JAPAN_GROUPED_COUNT_EXACT_SOURCE_PROOF?.runtimeSha??null;
export const JAPAN_GROUPED_COUNT_RETAINED_IMAGE=JAPAN_GROUPED_COUNT_BINDING.retainedImage;
export const JAPAN_GROUPED_COUNT_CODE_PATHS=Object.freeze(JAPAN_GROUPED_COUNT_BINDING.reviewedFiles.map(row=>row.path));
export const JAPAN_GROUPED_COUNT_PRICING_FILES=JAPAN_GROUPED_COUNT_BINDING.pricingFiles;
export const JAPAN_GROUPED_COUNT_PRICING_DIFF=JAPAN_GROUPED_COUNT_BINDING.pricingDiffSha256;
export const japanGroupedCountBindingReady=()=>checkedJapanGroupedCountBinding(JAPAN_GROUPED_COUNT_BINDING);
export const japanGroupedCountReleaseBindingReady=japanGroupedCountBindingReady;
export function japanGroupedCountIdentity(plan){
 return japanGroupedCountBindingReady()&&plan?.codeScope===EUROPE_LOCAL_CODE_SCOPE
  &&plan.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&plan.countAcceptance===undefined
  &&['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].every(key=>plan[key]===JAPAN_GROUPED_COUNT_EXACT_SOURCE_PROOF[key]);
}
export const isJapanGroupedCountProfile=plan=>japanGroupedCountIdentity(plan)&&Array.isArray(plan.runtimeFiles)
 &&same([...plan.runtimeFiles].sort(),JAPAN_GROUPED_COUNT_CODE_PATHS);
export const japanGroupedCountSourceProofPassed=(proof,plan)=>isJapanGroupedCountProfile(plan)
 &&keys(proof,sourceKeys)&&sourceKeys.every(key=>proof[key]===JAPAN_GROUPED_COUNT_EXACT_SOURCE_PROOF[key]);
export function japanGroupedCountReceipt(receipt){
 return japanGroupedCountBindingReady()&&receipt?.release===JAPAN_GROUPED_COUNT_RUNTIME
  &&receipt.transition==='code-update'&&receipt.codeScope===EUROPE_LOCAL_CODE_SCOPE
  &&receipt.acceptancePolicy===EUROPE_LOCAL_TIMING_POLICY&&receipt.countAcceptance===undefined
  &&receipt.retainedRuntimeSha===JAPAN_GROUPED_COUNT_RETAINED_RUNTIME
  &&receipt.retainedImageId===JAPAN_GROUPED_COUNT_RETAINED_IMAGE;
}
export function checkedJapanGroupedCountAcceptedPredecessor(current){
 need(japanGroupedCountBindingReady(),'accepted_parent_unbound');
 need(current?.runtimeSha===JAPAN_GROUPED_COUNT_RETAINED_RUNTIME&&current.imageId===JAPAN_GROUPED_COUNT_RETAINED_IMAGE
  &&current.pricingRuntimeSha===JAPAN_GROUPED_COUNT_RETAINED_SERVING_PLAN.pricingRuntimeSha
  &&current.proof?.kind==='china-accepted-proof-v1','accepted_parent');return current;
}
export async function verifyJapanGroupedCountReviewedSource({git,plan}){
 need(isJapanGroupedCountProfile(plan),'reviewed_release');
 need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
 need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
 const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
 need(same(changed,JAPAN_GROUPED_COUNT_CODE_PATHS),'reviewed_files');
 need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
 await verifyCatalogRecoveryReviewedSource({git,plan:JAPAN_GROUPED_COUNT_RETAINED_SERVING_PLAN});
 for(const row of JAPAN_GROUPED_COUNT_BINDING.reviewedFiles)for(const [prefix,ref]of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
  const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
  if(row[prefix+'Sha256']===null)need(entry===''&&row[prefix+'Mode']===null,'absent_file');
  else need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')&&entry.split('\0').length===2
   &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
 }
 for(const row of CATALOG_RECOVERY_REVIEWED_FILES.filter(row=>!JAPAN_GROUPED_COUNT_CODE_PATHS.includes(row.path)))
  need(hash(await git(['show',plan.runtimeSha+':'+row.path]))===row.afterSha256,'retained_preserved_bytes');
 const activation=String(await git(['show',plan.runtimeSha+':apps/web/lib/catalog/ajes-grouped-count-acceptance.ts']));
 need(/\benabled\s*:\s*true\s*,/.test(activation)
  &&new RegExp("observationReceiptSha256\\s*:\\s*(['\"])"+JAPAN_GROUPED_COUNT_BINDING.countObservationReceiptSha256+"\\1").test(activation),'native_acceptance_receipt');
 return JAPAN_GROUPED_COUNT_EXACT_SOURCE_PROOF;
}
export async function verifyJapanGroupedCountPricingProjection({git,plan}){
 await verifyJapanGroupedCountReviewedSource({git,plan});
 const retainedPricingProjection=await verifyCatalogRecoveryPricingProjection({git,plan:JAPAN_GROUPED_COUNT_RETAINED_SERVING_PLAN});
 return Object.freeze({version:1,kind:'japan-grouped-count-pricing-projection-v1',retainedRuntime:plan.retainedRuntime,
  runtimeSha:plan.runtimeSha,reviewedManifestSha256:JAPAN_GROUPED_COUNT_EXACT_SOURCE_PROOF.manifestSha256,
  retainedSourceManifestSha256:CATALOG_RECOVERY_EXACT_SOURCE_PROOF.manifestSha256,
  retainedPricingProjection,...Object.fromEntries(flags.map(name=>[name,true]))});
}
export function japanGroupedCountPricingProofPassed(proof,plan){
 const p=proof?.europeLocalPricingProjection,retained=JAPAN_GROUPED_COUNT_RETAINED_SERVING_PLAN;
 const previous={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:retained.runtimeSha,runtimeTree:retained.runtimeTree,
  pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
  pricingToServingFiles:CATALOG_RECOVERY_PRICING_FILES,pricingToServingDiffSha256:CATALOG_RECOVERY_PRICING_DIFF,
  protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,
  retainedPricingToServingDiffSha256:CATALOG_RECOVERY_RETAINED_SERVING_PLAN.pricingToServingDiffSha256,
  europeLocalPricingProjection:p?.retainedPricingProjection};
 return japanGroupedCountIdentity(plan)&&proof?.version===1&&proof.kind==='china-serving-pricing-compatibility-v1'
  &&proof.pricingToServingDiffSha256===JAPAN_GROUPED_COUNT_PRICING_DIFF&&same(proof.pricingToServingFiles,JAPAN_GROUPED_COUNT_PRICING_FILES)
  &&p?.version===1&&p.kind==='japan-grouped-count-pricing-projection-v1'&&p.runtimeSha===plan.runtimeSha
  &&p.retainedRuntime===retained.runtimeSha&&p.reviewedManifestSha256===JAPAN_GROUPED_COUNT_EXACT_SOURCE_PROOF.manifestSha256
  &&p.retainedSourceManifestSha256===CATALOG_RECOVERY_EXACT_SOURCE_PROOF.manifestSha256
  &&flags.every(name=>p[name]===true)&&catalogRecoveryPricingProofPassed(previous,retained)
  &&proof.protectedPricingPathsUnchanged===false&&proof.otherProtectedPricingPathsUnchanged===true
  &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
  &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
  &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256&&proof.sharedPricingExportOnly===undefined;
}

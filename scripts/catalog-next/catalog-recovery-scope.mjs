// Additive successor to the accepted 6721b380 recovery profile. The runtime
// stays outside main; this controller binds its exact three-file transition to
// the already accepted image and replays every retained source/data guard.
import {createHash} from 'node:crypto';
import * as accepted from './catalog-budget-recovery-accepted-scope.mjs';
import {
  JAPAN_NATIONAL_ALLOWED_PATHS,JAPAN_NATIONAL_EXACT_SOURCE_PROOF,JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES,
  JAPAN_NATIONAL_KNOWLEDGE_WITNESS,JAPAN_NATIONAL_MODE,JAPAN_NATIONAL_PARENT_ACCEPTANCE,
  JAPAN_NATIONAL_PRICING_DIFF,JAPAN_NATIONAL_PRICING_FILES,JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES,
  JAPAN_NATIONAL_RELEASE_READY,JAPAN_NATIONAL_RETAINED_IMAGE,JAPAN_NATIONAL_RETAINED_RUNTIME,
  JAPAN_NATIONAL_RETAINED_SERVING_PLAN,JAPAN_NATIONAL_REVIEWED_FILES,JAPAN_NATIONAL_RUNTIME,
} from './catalog-budget-recovery-binding.mjs';

export * from './catalog-budget-recovery-binding.mjs';
export {JAPAN_NATIONAL_PRICING_ORIGINALS} from './catalog-budget-recovery-accepted-scope.mjs';
export const JAPAN_SUCCESSOR_CODE_SCOPE='catalog-japan-stability-v1';
export const JAPAN_SUCCESSOR_TIMING_POLICY='japan-functional-observed-timing-v1';
export const JAPAN_NATIONAL_PROJECTED_PRICING_PATHS=Object.freeze([]);
export const JAPAN_NATIONAL_CODE_PATHS=Object.freeze(JAPAN_NATIONAL_REVIEWED_FILES.map(row=>row.path));

const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const sameRecord=(a,b)=>object(a)&&object(b)&&same(Object.keys(a).sort(),Object.keys(b).sort())
  &&Object.keys(b).every(key=>a[key]===b[key]);
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value)&&value!=='0'.repeat(40);
const need=(value,code)=>{if(!value)throw Error('japan_national_'+code);};

export function japanNationalBindingReady(){
 const p=JAPAN_NATIONAL_EXACT_SOURCE_PROOF,rows=JAPAN_NATIONAL_REVIEWED_FILES,retained=JAPAN_NATIONAL_RETAINED_SERVING_PLAN;
 return object(p)&&Object.keys(p).sort().join(',')==='files,kind,manifestSha256,retainedRuntime,runtimeDiffSha256,runtimeSha,runtimeTree,version'
  &&p.version===1&&p.kind==='japan-national-drive-source-v1'&&JAPAN_NATIONAL_MODE==='japan-national-drive'
  &&p.retainedRuntime===JAPAN_NATIONAL_RETAINED_RUNTIME&&p.runtimeSha===JAPAN_NATIONAL_RUNTIME
  &&revision(p.retainedRuntime)&&revision(p.runtimeSha)&&revision(p.runtimeTree)&&p.runtimeSha!==p.retainedRuntime
  &&digest(p.runtimeDiffSha256)&&digest(p.manifestSha256)&&p.files===3&&p.files===rows.length
  &&same(JAPAN_NATIONAL_CODE_PATHS,JAPAN_NATIONAL_ALLOWED_PATHS)
  &&same(JAPAN_NATIONAL_CODE_PATHS,[
   'apps/web/app/(public)/cars/page.tsx','apps/web/components/catalog/JapanCatalogLoading.tsx',
   'tests/japan-catalog-streaming-shell.test.ts'])
  &&rows.every(row=>object(row)&&Object.keys(row).sort().join(',')==='afterMode,afterSha256,beforeMode,beforeSha256,path'
   &&row.afterMode==='100644'&&digest(row.afterSha256)
   &&(row.beforeMode===null&&row.beforeSha256===null||row.beforeMode==='100644'&&digest(row.beforeSha256))
   &&row.beforeSha256!==row.afterSha256)
  &&hash(JSON.stringify(rows))===p.manifestSha256
  &&accepted.isJapanNationalProfile(retained)&&retained.runtimeSha===p.retainedRuntime
  &&retained.runtimeSha===accepted.JAPAN_NATIONAL_RUNTIME
  &&same(JAPAN_NATIONAL_PRICING_FILES,[...new Set([...retained.pricingToServingFiles,...JAPAN_NATIONAL_CODE_PATHS])].sort())
  &&sameRecord(JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES,accepted.JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES)
  &&rows.every(row=>!row.path.startsWith('apps/web/lib/encyclopedia/'))
  &&rows.every(row=>!Object.hasOwn(accepted.JAPAN_NATIONAL_PRICING_ORIGINALS,row.path))
  &&digest(JAPAN_NATIONAL_PRICING_DIFF);
}

export function japanNationalIdentity(plan){
 const p=JAPAN_NATIONAL_EXACT_SOURCE_PROOF;
 return japanNationalBindingReady()&&plan?.codeScope===JAPAN_SUCCESSOR_CODE_SCOPE
  &&['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].every(key=>plan[key]===p[key])
  &&plan.acceptancePolicy===JAPAN_SUCCESSOR_TIMING_POLICY&&plan.countAcceptance===undefined;
}
export function isJapanNationalProfile(plan){
 return japanNationalIdentity(plan)&&Array.isArray(plan.runtimeFiles)&&same([...plan.runtimeFiles].sort(),JAPAN_NATIONAL_CODE_PATHS);
}
export function japanNationalReleaseBindingReady(){
 return japanNationalBindingReady()&&JAPAN_NATIONAL_RELEASE_READY===true&&accepted.japanNationalReleaseBindingReady()
  &&JAPAN_NATIONAL_PARENT_ACCEPTANCE?.runtimeSha===JAPAN_NATIONAL_RETAINED_RUNTIME
  &&JAPAN_NATIONAL_PARENT_ACCEPTANCE.imageId===JAPAN_NATIONAL_RETAINED_IMAGE
  &&JAPAN_NATIONAL_PARENT_ACCEPTANCE.reportSha256==='7a9934d67311191afb972640d29fcc1af5fb8c6d613700843328c8ecbe2e836c'
  &&japanNationalKnowledgeWitnessPassed(JAPAN_NATIONAL_KNOWLEDGE_WITNESS,{...JAPAN_NATIONAL_EXACT_SOURCE_PROOF,
   runtimeFiles:JAPAN_NATIONAL_ALLOWED_PATHS,codeScope:JAPAN_SUCCESSOR_CODE_SCOPE,acceptancePolicy:JAPAN_SUCCESSOR_TIMING_POLICY})
  &&/^sha256:[a-f0-9]{64}$/.test(JAPAN_NATIONAL_RETAINED_IMAGE);
}
export function japanNationalReceipt(receipt){
 return japanNationalReleaseBindingReady()&&receipt?.release===JAPAN_NATIONAL_RUNTIME&&receipt.transition==='code-update'
  &&receipt.codeScope===JAPAN_SUCCESSOR_CODE_SCOPE&&receipt.acceptancePolicy===JAPAN_SUCCESSOR_TIMING_POLICY
  &&receipt.countAcceptance===undefined&&receipt.retainedRuntimeSha===JAPAN_NATIONAL_RETAINED_RUNTIME
  &&receipt.retainedImageId===JAPAN_NATIONAL_RETAINED_IMAGE;
}
function acceptedParent(current){
 return current?.runtimeSha===JAPAN_NATIONAL_RETAINED_RUNTIME&&current.imageId===JAPAN_NATIONAL_RETAINED_IMAGE
  &&current.proof?.kind==='china-accepted-proof-v1';
}
export function japanNationalCodeProducerPassed(plan,current){
 if(plan?.market!=='china'||!isJapanNationalProfile(plan)||!japanNationalReleaseBindingReady()
  ||plan.pricingRuntimeSha!==JAPAN_NATIONAL_RETAINED_SERVING_PLAN.pricingRuntimeSha
  ||plan.pricingRuntimeTree!==JAPAN_NATIONAL_RETAINED_SERVING_PLAN.pricingRuntimeTree
  ||plan.pricingToServingDiffSha256!==JAPAN_NATIONAL_PRICING_DIFF
  ||!same(plan.pricingToServingFiles,JAPAN_NATIONAL_PRICING_FILES)||current?.market!=='china'
  ||current.proof?.kind!=='china-accepted-proof-v1')return false;
 if(current.runtimeSha===JAPAN_NATIONAL_RUNTIME)return current.pricingRuntimeSha===plan.pricingRuntimeSha;
 return acceptedParent(current);
}
export function checkedJapanNationalAcceptedPredecessor(current){
 need(japanNationalReleaseBindingReady(),'accepted_parent_unbound');need(acceptedParent(current),'accepted_parent');return current;
}
export function japanNationalSourceProofPassed(proof,plan){return isJapanNationalProfile(plan)&&sameRecord(proof,JAPAN_NATIONAL_EXACT_SOURCE_PROOF);}

export async function verifyJapanNationalReviewedSource({git,plan}){
 need(isJapanNationalProfile(plan),'reviewed_release');
 need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
 need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
 const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
 need(same(changed,JAPAN_NATIONAL_CODE_PATHS),'reviewed_files');
 need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
 await accepted.verifyJapanNationalReviewedSource({git,plan:JAPAN_NATIONAL_RETAINED_SERVING_PLAN});
 for(const row of JAPAN_NATIONAL_REVIEWED_FILES)for(const [prefix,ref] of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
  const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
  if(row[prefix+'Sha256']===null)need(entry===''&&row[prefix+'Mode']===null,'absent_file');
  else need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')
   &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
 }
 return JAPAN_NATIONAL_EXACT_SOURCE_PROOF;
}
export async function verifyJapanNationalProtectedPricingBytes({git,plan}){
 need(isJapanNationalProfile(plan),'reviewed_release');
 for(const file of Object.keys(accepted.JAPAN_NATIONAL_PRICING_ORIGINALS))
  need(hash(await git(['show',plan.retainedRuntime+':'+file]))===hash(await git(['show',plan.runtimeSha+':'+file])),'pricing_bytes');
 return true;
}
export function japanNationalKnowledgeWitnessPassed(value,plan){
 const expected=JAPAN_NATIONAL_KNOWLEDGE_WITNESS;
 return isJapanNationalProfile(plan)&&object(value)&&same(value,expected)
  &&Object.keys(value).sort().join(',')==='cases,kind,passed,producerHashes,reportSha256,reviewedManifestSha256,runtimeSha,runtimeTree,sourceHashes,testFiles,testInputHashes,version'
  &&value.version===1&&value.kind==='japan-national-drive-fixtures-v1'&&value.runtimeSha===plan.runtimeSha
  &&value.runtimeTree===plan.runtimeTree&&value.reviewedManifestSha256===JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256
  &&value.passed===true&&value.cases===403&&digest(value.reportSha256)
  &&sameRecord(value.sourceHashes,Object.fromEntries(JAPAN_NATIONAL_REVIEWED_FILES.map(row=>[row.path,row.afterSha256])))
  &&Array.isArray(value.testFiles)&&value.testFiles.length===38&&new Set(value.testFiles).size===38
  &&object(value.testInputHashes)&&Object.keys(value.testInputHashes).length===43
  &&Object.values(value.testInputHashes).every(digest)&&value.testFiles.every(file=>Object.hasOwn(value.testInputHashes,file))
  &&object(value.producerHashes)&&Object.keys(value.producerHashes).sort().join(',')==='scripts/catalog-next/japan-lifecycle-runtime-evidence.mjs,scripts/catalog-next/knowledge-test-reporter.mjs'
  &&Object.values(value.producerHashes).every(digest);
}
export async function verifyJapanNationalPreservedData({git,plan}){
 need(isJapanNationalProfile(plan),'reviewed_release');
 for(const [file,entry] of Object.entries(JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES))for(const ref of [plan.retainedRuntime,plan.runtimeSha])
  need(String(await git(['ls-tree','-z',ref,'--',':(literal)'+file]))===entry,'protected_data_bytes');
 return true;
}
export async function verifyJapanNationalPricingProjection({git,plan}){
 await verifyJapanNationalReviewedSource({git,plan});
 const retainedPricingProjection=await accepted.verifyJapanNationalPricingProjection({git,plan:JAPAN_NATIONAL_RETAINED_SERVING_PLAN});
 await verifyJapanNationalProtectedPricingBytes({git,plan});await verifyJapanNationalPreservedData({git,plan});
 need(japanNationalKnowledgeWitnessPassed(JAPAN_NATIONAL_KNOWLEDGE_WITNESS,plan),'knowledge_evidence_unbound');
 return Object.freeze({version:1,kind:'japan-streaming-count-pricing-v1',retainedRuntime:plan.retainedRuntime,
  runtimeSha:plan.runtimeSha,reviewedManifestSha256:JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256,
  originalPricingFiles:accepted.JAPAN_NATIONAL_PRICING_ORIGINALS,retainedPricingProjection,
  retainedSourceManifestSha256:accepted.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256,
  retainedPricingProofPreserved:true,pricingEngineBytesPreserved:true,formulasUnchanged:true,
  calculationIndexPolicyChanged:false,sourceEvidencePriorityGuard:true,encyclopediaBytesPreserved:true,
  engineConfigBytesPreserved:true,sourceGenerationBytesPreserved:true,retainedChassisCorpusBytesPreserved:true,
  chassisReaderProjection:[],sourceEvidenceProjection:[],protectedSourceEntries:JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES,
  knowledgeProjection:JAPAN_NATIONAL_KNOWLEDGE_WITNESS});
}
export function japanNationalPricingProofPassed(proof,plan){
 const p=proof?.europeLocalPricingProjection,retained=JAPAN_NATIONAL_RETAINED_SERVING_PLAN;
 const retainedProof={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:retained.runtimeSha,runtimeTree:retained.runtimeTree,
  pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
  pricingToServingDiffSha256:retained.pricingToServingDiffSha256,pricingToServingFiles:retained.pricingToServingFiles,
  retainedPricingToServingDiffSha256:accepted.JAPAN_NATIONAL_RETAINED_SERVING_PLAN.pricingToServingDiffSha256,
  protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,europeLocalPricingProjection:p?.retainedPricingProjection};
 return japanNationalIdentity(plan)&&proof?.version===1&&proof.kind==='china-serving-pricing-compatibility-v1'
  &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
  &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
  &&proof.pricingToServingDiffSha256===JAPAN_NATIONAL_PRICING_DIFF&&same(proof.pricingToServingFiles,JAPAN_NATIONAL_PRICING_FILES)
  &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256
  &&proof.protectedPricingPathsUnchanged===true&&proof.otherProtectedPricingPathsUnchanged===true
  &&p?.version===1&&p.kind==='japan-streaming-count-pricing-v1'&&p.runtimeSha===plan.runtimeSha
  &&p.retainedRuntime===retained.runtimeSha&&p.reviewedManifestSha256===JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256
  &&p.retainedSourceManifestSha256===accepted.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256
  &&sameRecord(p.originalPricingFiles,accepted.JAPAN_NATIONAL_PRICING_ORIGINALS)
  &&accepted.japanNationalPricingProofPassed(retainedProof,retained)
  &&['retainedPricingProofPreserved','pricingEngineBytesPreserved','formulasUnchanged','sourceEvidencePriorityGuard',
   'encyclopediaBytesPreserved','engineConfigBytesPreserved','sourceGenerationBytesPreserved','retainedChassisCorpusBytesPreserved'].every(key=>p[key]===true)
  &&p.calculationIndexPolicyChanged===false&&same(p.chassisReaderProjection,[])&&same(p.sourceEvidenceProjection,[])
  &&sameRecord(p.protectedSourceEntries,JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES)
  &&japanNationalKnowledgeWitnessPassed(p.knowledgeProjection,plan)&&proof.sharedPricingExportOnly===undefined;
}

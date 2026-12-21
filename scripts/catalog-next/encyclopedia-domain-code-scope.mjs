// Exact application-only successor of the accepted 6721b380 runtime.  The
// transition changes one encyclopedia selection policy and its regression
// test; every catalogue generation and every other application byte remains
// owned by the accepted predecessor.
import {createHash} from 'node:crypto';
import * as accepted from './catalog-budget-recovery-accepted-scope.mjs';

export const JAPAN_SUCCESSOR_CODE_SCOPE='catalog-encyclopedia-domain-v1';
// Reuse the established app-only producer family while keeping a distinct
// codeScope; this is required for future data-only preparation selection.
export const JAPAN_NATIONAL_MODE='japan-national-drive';
export const JAPAN_NATIONAL_RETAINED_RUNTIME=accepted.JAPAN_NATIONAL_RUNTIME;
export const JAPAN_NATIONAL_RUNTIME='f9bedec112b10fd87a875fe6e72dd498e84f753d';
export const JAPAN_NATIONAL_RETAINED_IMAGE='sha256:802a750915e5f14c9449ec208645012d278394c8ff4d10f8788412c2fb6efbd7';
export const JAPAN_NATIONAL_RELEASE_READY=true;
export const JAPAN_NATIONAL_REVIEWED_FILES=Object.freeze([
 {path:'apps/web/lib/encyclopedia/calculation-index.ts',beforeMode:'100644',beforeSha256:'25f2da8d125f4b9f4dfdc404770214b58449146691338a2132a689003cb5eb9a',afterMode:'100644',afterSha256:'f27ef91bda4316d92501dce69e58e376d93ffa58a301a4d9dcf2a476d0e4c836'},
 {path:'tests/encyclopedia-power-volume-consistency.test.ts',beforeMode:'100644',beforeSha256:'c68aecf6eb0c10d3338988076d428659d15a80251d2968b6d61c1cffc3acfbe9',afterMode:'100644',afterSha256:'a1d420d46f47f334aebc44daa8f1c99331ec7bb2a48feaaff25cd6ac44ebee65'},
]);
export const JAPAN_NATIONAL_ALLOWED_PATHS=Object.freeze(JAPAN_NATIONAL_REVIEWED_FILES.map(row=>row.path));
export const JAPAN_NATIONAL_CODE_PATHS=JAPAN_NATIONAL_ALLOWED_PATHS;
export const JAPAN_NATIONAL_EXACT_SOURCE_PROOF=Object.freeze({version:1,kind:'encyclopedia-domain-source-v1',
 retainedRuntime:JAPAN_NATIONAL_RETAINED_RUNTIME,runtimeSha:JAPAN_NATIONAL_RUNTIME,
 runtimeTree:'a22b5a62775b7537feb8b2a5d381273eeb225799',
 runtimeDiffSha256:'bf6fd3da5f3435746add88a958366d83ac9b99902f1e6314bff28707d84697ab',
 manifestSha256:'05f3d71ee2f116484eda87c65b33e6aa9022315f50e24240abbebd718fa22200',files:2});
export const JAPAN_NATIONAL_RETAINED_SERVING_PLAN=accepted.ENCYCLOPEDIA_DOMAIN_SERVING_PLAN??Object.freeze({
 ...accepted.JAPAN_NATIONAL_RETAINED_SERVING_PLAN,
 ...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,accepted.JAPAN_NATIONAL_EXACT_SOURCE_PROOF[key]])),
 runtimeFiles:[...accepted.JAPAN_NATIONAL_CODE_PATHS],codeScope:accepted.JAPAN_SUCCESSOR_CODE_SCOPE,
 acceptancePolicy:accepted.JAPAN_SUCCESSOR_TIMING_POLICY,
 pricingToServingDiffSha256:accepted.JAPAN_NATIONAL_PRICING_DIFF,
 pricingToServingFiles:[...accepted.JAPAN_NATIONAL_PRICING_FILES],
});
export const JAPAN_NATIONAL_PRICING_DIFF='38a0eac732b4c33eb99196da07666042188a745c87bd835126b775ef0caa4c75';
export const JAPAN_NATIONAL_PRICING_FILES=Object.freeze([...accepted.JAPAN_NATIONAL_PRICING_FILES]);
export const JAPAN_NATIONAL_PROJECTED_PRICING_PATHS=Object.freeze([]);
export const JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES=accepted.JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES;
export const JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES=Object.freeze({...accepted.JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES,
 'apps/web/lib/encyclopedia/calculation-index.ts':JAPAN_NATIONAL_REVIEWED_FILES[0].afterSha256,
 'tests/encyclopedia-power-volume-consistency.test.ts':JAPAN_NATIONAL_REVIEWED_FILES[1].afterSha256});
export const JAPAN_NATIONAL_KNOWLEDGE_WITNESS=Object.freeze({version:1,kind:'encyclopedia-domain-image-evidence-v1',
 runtimeSha:JAPAN_NATIONAL_RUNTIME,runtimeTree:JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeTree,
 reviewedManifestSha256:JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256,passed:true,cases:94,
 actionRunId:'50845001626',artifactId:'17457248286',
 artifactSha256:'ad04307a7302a41a1254403d653834cd2d48580f342f343888fb713d33b36e4c',
 imageId:'sha256:c333b0ab8812a8510d5bfbda358ae5e6a18dba5ff21e1e62a12a82bf64e9b9e4',
 imageArchiveSha256:'c9fd939e0d679b58d705c1e973b702db8a7a7a086f781471b48a3330bbfe1f4f'});
export const ENCYCLOPEDIA_DOMAIN_SERVING_PLAN=Object.freeze({...JAPAN_NATIONAL_RETAINED_SERVING_PLAN,
 ...JAPAN_NATIONAL_EXACT_SOURCE_PROOF,
 retainedRuntime:JAPAN_NATIONAL_RETAINED_RUNTIME,runtimeSha:JAPAN_NATIONAL_RUNTIME,
 runtimeTree:JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeTree,runtimeDiffSha256:JAPAN_NATIONAL_EXACT_SOURCE_PROOF.runtimeDiffSha256,
 runtimeFiles:[...JAPAN_NATIONAL_CODE_PATHS],codeScope:JAPAN_SUCCESSOR_CODE_SCOPE,acceptancePolicy:undefined,
 pricingToServingDiffSha256:JAPAN_NATIONAL_PRICING_DIFF,pricingToServingFiles:[...JAPAN_NATIONAL_PRICING_FILES]});
export {JAPAN_NATIONAL_PRICING_ORIGINALS} from './catalog-budget-recovery-accepted-scope.mjs';

const hash=raw=>createHash('sha256').update(raw).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const need=(value,code)=>{if(!value)throw Error('encyclopedia_domain_'+code);};

export function japanNationalBindingReady(){
 const p=JAPAN_NATIONAL_EXACT_SOURCE_PROOF,rows=JAPAN_NATIONAL_REVIEWED_FILES;
 return p.kind==='encyclopedia-domain-source-v1'&&p.retainedRuntime===accepted.JAPAN_NATIONAL_RUNTIME
  &&p.runtimeSha===JAPAN_NATIONAL_RUNTIME&&p.files===2&&rows.length===2
  &&same(rows.map(row=>row.path),JAPAN_NATIONAL_CODE_PATHS)&&hash(JSON.stringify(rows))===p.manifestSha256
  &&digest(p.runtimeDiffSha256)&&accepted.isJapanNationalProfile(JAPAN_NATIONAL_RETAINED_SERVING_PLAN)
  &&JAPAN_NATIONAL_RETAINED_SERVING_PLAN.runtimeSha===p.retainedRuntime
  &&same(JAPAN_NATIONAL_PRICING_FILES,accepted.JAPAN_NATIONAL_PRICING_FILES)
  &&rows[0].path==='apps/web/lib/encyclopedia/calculation-index.ts'
  &&rows[1].path==='tests/encyclopedia-power-volume-consistency.test.ts';
}
export function japanNationalIdentity(plan){
 const p=JAPAN_NATIONAL_EXACT_SOURCE_PROOF;
 return japanNationalBindingReady()&&plan?.codeScope===JAPAN_SUCCESSOR_CODE_SCOPE
  &&['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].every(key=>plan[key]===p[key])
  &&plan.acceptancePolicy===undefined&&plan.countAcceptance===undefined;
}
export function isJapanNationalProfile(plan){
 return japanNationalIdentity(plan)&&same([...plan.runtimeFiles].sort(),[...JAPAN_NATIONAL_CODE_PATHS].sort())
  &&plan.pricingToServingDiffSha256===JAPAN_NATIONAL_PRICING_DIFF
  &&same(plan.pricingToServingFiles,JAPAN_NATIONAL_PRICING_FILES);
}
export function japanNationalReleaseBindingReady(){
 return japanNationalBindingReady()&&JAPAN_NATIONAL_RELEASE_READY&&accepted.japanNationalReleaseBindingReady()
  &&JAPAN_NATIONAL_RETAINED_IMAGE===accepted.JAPAN_NATIONAL_RETAINED_IMAGE
  &&japanNationalKnowledgeWitnessPassed(JAPAN_NATIONAL_KNOWLEDGE_WITNESS,ENCYCLOPEDIA_DOMAIN_SERVING_PLAN);
}
export function japanNationalReceipt(receipt){
 return japanNationalReleaseBindingReady()&&receipt?.release===JAPAN_NATIONAL_RUNTIME&&receipt.transition==='code-update'
  &&receipt.codeScope===JAPAN_SUCCESSOR_CODE_SCOPE&&receipt.acceptancePolicy===undefined
  &&receipt.countAcceptance===undefined&&receipt.retainedRuntimeSha===JAPAN_NATIONAL_RETAINED_RUNTIME
  &&receipt.retainedImageId===JAPAN_NATIONAL_RETAINED_IMAGE;
}
const acceptedParent=current=>current?.runtimeSha===JAPAN_NATIONAL_RETAINED_RUNTIME
 &&current.imageId===JAPAN_NATIONAL_RETAINED_IMAGE&&current.proof?.kind==='china-accepted-proof-v1';
export function japanNationalCodeProducerPassed(plan,current){
 return isJapanNationalProfile(plan)&&japanNationalReleaseBindingReady()&&current?.market==='china'
  &&current.proof?.kind==='china-accepted-proof-v1'
  &&(acceptedParent(current)||current.runtimeSha===JAPAN_NATIONAL_RUNTIME&&current.pricingRuntimeSha===plan.pricingRuntimeSha);
}
export function checkedJapanNationalAcceptedPredecessor(current){
 need(japanNationalReleaseBindingReady(),'accepted_parent_unbound');need(acceptedParent(current),'accepted_parent');return current;
}
export function japanNationalSourceProofPassed(proof,plan){return isJapanNationalProfile(plan)&&same(proof,JAPAN_NATIONAL_EXACT_SOURCE_PROOF);}
export async function verifyJapanNationalReviewedSource({git,plan}){
 need(isJapanNationalProfile(plan),'reviewed_release');
 need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()===plan.runtimeSha+' '+plan.retainedRuntime,'direct_parent');
 need(String(await git(['rev-parse',plan.runtimeSha+'^{tree}'])).trim()===plan.runtimeTree,'reviewed_tree');
 const changed=String(await git(['diff','--name-only','-z','--no-renames',plan.retainedRuntime,plan.runtimeSha])).split('\0').filter(Boolean).sort();
 need(same(changed,[...JAPAN_NATIONAL_CODE_PATHS].sort()),'reviewed_files');
 need(hash(await git(['diff','--binary','--full-index','--no-ext-diff','--no-renames',plan.retainedRuntime,plan.runtimeSha]))===plan.runtimeDiffSha256,'reviewed_diff');
 await accepted.verifyJapanNationalReviewedSource({git,plan:JAPAN_NATIONAL_RETAINED_SERVING_PLAN});
 for(const row of JAPAN_NATIONAL_REVIEWED_FILES)for(const [prefix,ref] of [['before',plan.retainedRuntime],['after',plan.runtimeSha]]){
  const entry=String(await git(['ls-tree','-z',ref,'--',':(literal)'+row.path]));
  need(entry.startsWith(row[prefix+'Mode']+' blob ')&&entry.endsWith('\t'+row.path+'\0')
   &&hash(await git(['show',ref+':'+row.path]))===row[prefix+'Sha256'],'reviewed_bytes');
 }
 return JAPAN_NATIONAL_EXACT_SOURCE_PROOF;
}
export async function verifyJapanNationalProtectedPricingBytes({git,plan}){
 for(const file of Object.keys(accepted.JAPAN_NATIONAL_PRICING_ORIGINALS)){
  if(file==='apps/web/lib/encyclopedia/calculation-index.ts')continue;
  need(hash(await git(['show',plan.retainedRuntime+':'+file]))===hash(await git(['show',plan.runtimeSha+':'+file])),'pricing_bytes');
 }
 return true;
}
export async function verifyJapanNationalPreservedData({git,plan}){
 for(const [file,entry] of Object.entries(JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES))for(const ref of [plan.retainedRuntime,plan.runtimeSha])
  need(String(await git(['ls-tree','-z',ref,'--',':(literal)'+file]))===entry,'protected_data_bytes');
 return true;
}
export function japanNationalKnowledgeWitnessPassed(value,plan){
 return isJapanNationalProfile(plan)&&object(value)&&same(value,JAPAN_NATIONAL_KNOWLEDGE_WITNESS)
  &&value.runtimeSha===plan.runtimeSha&&value.runtimeTree===plan.runtimeTree&&value.passed===true&&value.cases===94
  &&value.reviewedManifestSha256===JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256
  &&digest(value.artifactSha256)&&digest(value.imageArchiveSha256)&&/^sha256:[a-f0-9]{64}$/.test(value.imageId);
}
export async function verifyJapanNationalPricingProjection({git,plan}){
 await verifyJapanNationalReviewedSource({git,plan});
 const retainedPricingProjection=await accepted.verifyJapanNationalPricingProjection({git,plan:JAPAN_NATIONAL_RETAINED_SERVING_PLAN});
 await verifyJapanNationalProtectedPricingBytes({git,plan});await verifyJapanNationalPreservedData({git,plan});
 need(japanNationalKnowledgeWitnessPassed(JAPAN_NATIONAL_KNOWLEDGE_WITNESS,plan),'evidence_unbound');
 return Object.freeze({version:1,kind:'encyclopedia-domain-pricing-v1',retainedRuntime:plan.retainedRuntime,
  runtimeSha:plan.runtimeSha,reviewedManifestSha256:JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256,
  originalPricingFiles:accepted.JAPAN_NATIONAL_PRICING_ORIGINALS,retainedPricingProjection,
  retainedSourceManifestSha256:accepted.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256,
  retainedPricingProofPreserved:true,pricingEngineBytesPreserved:false,formulasUnchanged:true,
  calculationIndexPolicyChanged:true,sourceFieldsPreserved:true,ambiguousMatchesRemainUnassigned:true,
  engineConfigBytesPreserved:true,sourceGenerationBytesPreserved:true,retainedChassisCorpusBytesPreserved:true,
  protectedSourceEntries:JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES,knowledgeProjection:JAPAN_NATIONAL_KNOWLEDGE_WITNESS});
}
export function japanNationalPricingProofPassed(proof,plan){
 const p=proof?.europeLocalPricingProjection,retained=JAPAN_NATIONAL_RETAINED_SERVING_PLAN;
 const previous=p?.retainedPricingProjection;
 const retainedProof={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:retained.runtimeSha,runtimeTree:retained.runtimeTree,
  pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
  pricingToServingDiffSha256:retained.pricingToServingDiffSha256,pricingToServingFiles:retained.pricingToServingFiles,
  retainedPricingToServingDiffSha256:accepted.JAPAN_NATIONAL_RETAINED_SERVING_PLAN.pricingToServingDiffSha256,
  protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,europeLocalPricingProjection:previous};
 return isJapanNationalProfile(plan)&&proof?.version===1&&proof.kind==='china-serving-pricing-compatibility-v1'
  &&proof.runtimeSha===plan.runtimeSha&&proof.runtimeTree===plan.runtimeTree
  &&proof.pricingRuntimeSha===retained.pricingRuntimeSha&&proof.pricingRuntimeTree===retained.pricingRuntimeTree
  &&proof.pricingToServingDiffSha256===JAPAN_NATIONAL_PRICING_DIFF&&same(proof.pricingToServingFiles,JAPAN_NATIONAL_PRICING_FILES)
  &&proof.retainedPricingToServingDiffSha256===retained.pricingToServingDiffSha256
  &&proof.protectedPricingPathsUnchanged===false&&proof.otherProtectedPricingPathsUnchanged===true
  &&p?.kind==='encyclopedia-domain-pricing-v1'&&p.runtimeSha===plan.runtimeSha&&p.retainedRuntime===retained.runtimeSha
  &&p.reviewedManifestSha256===JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256
  &&p.retainedSourceManifestSha256===accepted.JAPAN_NATIONAL_EXACT_SOURCE_PROOF.manifestSha256
  &&same(p.originalPricingFiles,accepted.JAPAN_NATIONAL_PRICING_ORIGINALS)
  &&accepted.japanNationalPricingProofPassed(retainedProof,retained)
  &&['retainedPricingProofPreserved','formulasUnchanged','calculationIndexPolicyChanged','sourceFieldsPreserved',
   'ambiguousMatchesRemainUnassigned','engineConfigBytesPreserved','sourceGenerationBytesPreserved','retainedChassisCorpusBytesPreserved']
   .every(key=>p[key]===true)&&p.pricingEngineBytesPreserved===false
  &&same(p.protectedSourceEntries,JAPAN_NATIONAL_PROTECTED_SOURCE_ENTRIES)
  &&japanNationalKnowledgeWitnessPassed(p.knowledgeProjection,plan)&&proof.sharedPricingExportOnly===undefined;
}

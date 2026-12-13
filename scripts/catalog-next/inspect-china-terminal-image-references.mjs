import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {inspectChinaPublicationState,validateChinaLease,checkedChinaStateStorageFailure} from './china-state.mjs';
import {createDailyStateReader} from './inspect-china-daily-46291804670-state.mjs';

export const MARKER='.github/market-runs/china-terminal-image-references-readonly.json';
export const OPERATION='inspect-china-terminal-image-references-v1';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-china-terminal-image-references.yml@refs/heads/main';
const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const KIND='china-terminal-image-references-readonly-v1';
const REFERENCE_RULE='pre-green-knowledge-provenance-v1';
const failureDiagnostics=new WeakMap();
const need=(ok,code)=>{if(!ok)throw Error('china_image_reference_probe_'+code);};
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const ordered=v=>Array.isArray(v)?v.map(ordered):v&&typeof v==='object'
 ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])])):v;
const digest=v=>hash(JSON.stringify(ordered(v)));
const equal=(a,b)=>digest(a)===digest(b);
const instant=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const image=v=>typeof v==='string'&&/^sha256:[a-f0-9]{64}$/.test(v);
const safeKeys=new Set(['accepted','intent','value','current','rollback','candidate','previous','proof',
 'hostReceipt','hostRollback','resolution','rollbackProof','imageId','retainedImageId','previousAcceptedState',
 'greenBundledKnowledge','georgiaBundledKnowledge','codeImageStorageProof']);

export function verifyImageReferenceInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'
  &&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect','invocation');
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}

/** Preserve the pre-provenance structural classification for diagnosis. Typed
 * knowledge receipt eligibility belongs solely to the host validator. This module
 * has no host, lease or write API and
 * never grants cleanup authority. Unknown private property names are hashed. */
export function inspectImageReferenceTrails(publication,{mode,targetImageId}){
 need(['retired_predecessor','confirmed_rollback'].includes(mode)&&image(targetImageId),'target');
 const matches=[];let nodes=0,decodedBytes=0;
 const allowed=trail=>mode==='retired_predecessor'
  ?equal(trail.slice(0,5),['intent','value','previous','value','rollback'])||[
   ['accepted','value','rollback','proof','hostReceipt','retainedImageId'],
   ['intent','value','previous','value','current','proof','hostReceipt','retainedImageId']].some(row=>equal(row,trail))
  :[['intent','value','candidate','imageId'],
   ['intent','value','resolution','rollbackProof','hostRollback','imageId']].some(row=>equal(row,trail));
 function walk(value,trail=[],depth=0,publicTrail=true){
  need(depth<=24&&++nodes<=50000,'reference_budget');
  if(Array.isArray(value)){value.forEach((child,index)=>walk(child,[...trail,String(index)],depth+1,publicTrail));return;}
  if(!value||typeof value!=='object')return;
  for(const [encoded,hashed,name] of [['hostReceiptBase64','hostReceiptSha256','hostReceipt'],
   ['hostRollbackBase64','hostRollbackSha256','hostRollback']])if(Object.hasOwn(value,encoded)){
   need(typeof value[encoded]==='string'&&value[encoded].length<=350000,'receipt_size');
   const raw=Buffer.from(value[encoded],'base64');decodedBytes+=raw.length;
   need(raw.length>0&&raw.length<=256*1024&&decodedBytes<=2*1024*1024
    &&raw.toString('base64')===value[encoded]&&hash(raw)===value[hashed],'receipt_hash');
   let decoded;try{decoded=JSON.parse(raw.toString('utf8'));}catch{need(false,'receipt_json');}
   walk(decoded,[...trail,name],depth+1,publicTrail&&safeKeys.has(name));
  }
  for(const [key,child] of Object.entries(value)){
   if(key==='imageId'||key==='retainedImageId'){
    need(image(child),'image');
    if(child===targetImageId){const path=[...trail,key];need(matches.length<512,'reference_budget');
     matches.push({trail:publicTrail?path.join('.'):null,
      trailSha256:digest(path),allowedByPreProvenanceCleanupRule:allowed(path)});}
   }else if(child&&typeof child==='object')walk(child,[...trail,key],depth+1,publicTrail&&safeKeys.has(key));
  }
 }
 walk(publication);
 return {referenceRule:REFERENCE_RULE,matchingReferences:matches.length,rejectedReferences:matches.filter(row=>!row.allowedByPreProvenanceCleanupRule).length,
  opaqueTrails:matches.filter(row=>row.trail===null).length,references:matches};
}

function terminalTarget(accepted,intent){
 const state=accepted.value,saved=intent.value;
 if(!saved)return {mode:'not_applicable',target:null};
 const previous=saved.previous.value;
 if(saved.status==='committed'){
  if(!previous)return {mode:'not_applicable',target:null};
  const {proof,...candidate}=state.current;
  need(previous&&state.revision===previous.revision+2&&equal(state.rollback,previous.current)
   &&equal(candidate,saved.candidate)&&state.commit.nonce===saved.nonce
   &&state.commit.intentSha256===digest({...saved,status:'pending',resolution:null})
   &&state.commit.previousETag===saved.previous.etag&&state.commit.previousStateSha256===saved.previous.sha256
   &&saved.resolution.hostReceiptSha256===proof.hostReceiptSha256,'committed_binding');
  return {mode:previous.rollback?'retired_predecessor':'not_applicable',target:previous.rollback??null};
 }
 if(saved.status==='aborted'&&saved.transition==='code-update'&&saved.resolution.kind==='rolled_back'){
  need(previous&&equal(state,{...previous,revision:previous.revision+2,pending:null}),'rollback_binding');
  return {mode:'confirmed_rollback',target:saved.candidate};
 }
 return {mode:'not_applicable',target:null};
}

export function projectTerminalImageReferences({accepted,intent,lease,startedAt,observedAt}){
 need(instant(startedAt)&&instant(observedAt)&&observedAt>=startedAt,'clock');
 const publicationStage=inspectChinaPublicationState({accepted,intent}).status;
 need(lease&&typeof lease.found==='boolean','lease');
 if(lease.found)validateChinaLease(lease.value);
 else need(lease.value===null&&lease.etag===null&&lease.sha256===null,'lease');
 const {mode,target}=publicationStage==='resolved'?terminalTarget(accepted,intent):{mode:'unresolved',target:null};
 const references=target?inspectImageReferenceTrails({accepted,intent},{mode,targetImageId:target.imageId})
  :{referenceRule:REFERENCE_RULE,matchingReferences:0,rejectedReferences:0,opaqueTrails:0,references:[]};
 return {version:1,kind:KIND,completed:true,startedAt,observedAt,atomicSnapshot:false,publicationStage,mode,
  acceptedRuntime:accepted.value?.current?.runtimeSha??null,intentStatus:intent.value?.status??null,
  target:target?{runtimeSha:target.runtimeSha,imageId:target.imageId}:null,
  // Compare only public release identities. Never export a private receipt
  // or an unrecognised producer string to diagnose a retired code update.
  ...(mode==='confirmed_rollback'?{rollbackLineage:{
   producerPreserved:target.pricingRuntimeSha===accepted.value.current.pricingRuntimeSha,
   producedByRetainedRuntime:target.pricingRuntimeSha===accepted.value.current.runtimeSha,
   producedByComparisonRuntime:target.pricingRuntimeSha==='64c6338e0db23c8999096bceefbf113c0136fe15',
   code149Owner:equal(intent.value.owner,{runId:'49063844692',attempt:'1',revision:'7ca3fe47f41d41dd034a30d8036e4c4d218f5c73'}),
  }}:{}),
  protectedCurrentOrRollback:target?Boolean([accepted.value?.current,accepted.value?.rollback].some(ref=>ref?.imageId===target.imageId)):false,
  lease:{found:lease.found,status:lease.value?.status??null,ownerRunId:lease.value?.owner.runId??null,
   expired:lease.value?.status==='held'?Date.parse(lease.value.expiresAt)<=Date.parse(observedAt):null},
  ...references,scope:{stateDocumentGets:3,metadataGets:5,totalGets:8,writes:0,hostRequests:0,sourceRequests:0,
   dockerReferencesObserved:false,hostPlanRead:false,hostPhaseProven:false,permitsCleanup:false,permitsLeaseMutation:false}};
}

export async function inspectTerminalImageReferences({reader,environment,fetcher,now=()=>new Date().toISOString()}={}){
 const startedAt=now();need(instant(startedAt),'clock');
 const source=reader??createDailyStateReader({environment,fetcher});
 need(source&&['assertPrivateBucket','read','counts'].every(key=>typeof source[key]==='function'),'reader');
 let phase='privacy';
 try{
  need((await source.assertPrivateBucket())?.verified===true,'privacy');
  phase='accepted';const accepted=await source.read('accepted');
  phase='intent';const intent=await source.read('intent');
  phase='lease';const lease=await source.read('lease');
  phase='projection';const count=source.counts();need(count.documentGets===3&&count.metadataGets===5&&count.totalGets===8,'read_count');
  return projectTerminalImageReferences({accepted,intent,lease,startedAt,observedAt:now()});
 }catch(error){
  const diagnostic={phase,writes:0,hostRequests:0,sourceRequests:0};
  try{const counts=source.counts();
   if(['documentGets','metadataGets','totalGets'].every(key=>Number.isSafeInteger(counts[key])&&counts[key]>=0&&counts[key]<=8)
    &&counts.totalGets===counts.documentGets+counts.metadataGets)diagnostic.counts=Object.fromEntries(
     ['documentGets','metadataGets','totalGets'].map(key=>[key,counts[key]]));
  }catch{}
  try{const descriptor=Object.getOwnPropertyDescriptor(error,'stateStorageFailure');
   if(descriptor&&Object.hasOwn(descriptor,'value')){
    const proof=checkedChinaStateStorageFailure(descriptor.value);
    if(proof.method==='GET'&&proof.attempts===1)diagnostic.stateStorageFailure=proof;
   }
  }catch{}
  const failure=Error('china_image_reference_probe_unavailable');failureDiagnostics.set(failure,Object.freeze(diagnostic));throw failure;
 }
}

export const imageReferenceFailureDiagnostic=error=>failureDiagnostics.get(error)??null;

export async function imageReferenceProbeMain({argv=process.argv.slice(2),root=ROOT,environment=process.env,
 fetcher=fetch,output=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
 try{
  need(argv.length===1&&['--verify','--inspect'].includes(argv[0]),'arguments');
  verifyImageReferenceInvocation({root,environment});
  output(argv[0]==='--verify'?{version:1,kind:KIND,verified:true}:await inspectTerminalImageReferences({environment,fetcher}));
  return 0;
 }catch(error){const diagnostic=imageReferenceFailureDiagnostic(error);
  output({version:1,kind:KIND,completed:false,errorCode:'china_image_reference_probe_unavailable',...(diagnostic?{diagnostic}:{})});return 1;}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await imageReferenceProbeMain();

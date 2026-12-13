import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import path from 'node:path';import os from 'node:os';
import {createHash} from 'node:crypto';import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {CHINA_STATE_KEYS} from '../scripts/catalog-next/china-state.mjs';
import {createDailyStateReader} from '../scripts/catalog-next/inspect-china-daily-46291804670-state.mjs';
import {MARKER,OPERATION,WORKFLOW,inspectImageReferenceTrails,projectTerminalImageReferences,
 inspectTerminalImageReferences,verifyImageReferenceInvocation,imageReferenceProbeMain}
 from '../scripts/catalog-next/inspect-china-terminal-image-references.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])])):v;
const digest=v=>hash(JSON.stringify(sorted(v)));
const observed=value=>({found:true,etag:'"private-etag"',sha256:digest(value),value});
const absent=()=>({found:false,etag:null,sha256:null,value:null});
const now='2026-12-07T04:00:00.000Z',privateText='SECRET-PRIVATE-CANARY';
const at='2026-12-07T03:00:00.000Z',owner=id=>({runId:String(id),attempt:'1',revision:'d'.repeat(40)});
const token=id=>String(id).repeat(32),image=id=>'sha256:'+String(id).repeat(64);
function reference(id,extra={}){
 const ref={market:'china',generationId:'gen_china_'+id+'_1',owner:owner(id),receiptSha256:hash('receipt'+id),
  sourceDescriptorSha256:hash('source'+id),generationManifestSha256:hash('generation'+id),sourceCursor:id,
  sourceObservedAt:'2026-12-07T02:00:00.000Z',runtimeSha:String(id).repeat(40),pricingRuntimeSha:'a'.repeat(40),imageId:image(id)};
 const receipt={version:1,kind:'china-host-acceptance-v1',release:ref.runtimeSha,pricingRuntimeSha:ref.pricingRuntimeSha,
  generationId:ref.generationId,generationManifestSha256:ref.generationManifestSha256,privateGenerationReceiptSha256:ref.receiptSha256,
  sourceDescriptorSha256:ref.sourceDescriptorSha256,imageId:ref.imageId,sourceCursor:ref.sourceCursor,sourceObservedAt:ref.sourceObservedAt,
  nonce:token(id),acceptedAt:at,retainedContainerId:'f'.repeat(64),privateText,
  browser:{release:ref.runtimeSha,nonce:token(id),passed:true,functionalPassed:true,speedPassed:true,
   reportSha256:hash('report'),speedReportSha256:hash('speed'),detailsReportSha256:hash('detail')},...extra};
 const raw=Buffer.from(JSON.stringify(receipt));return {...ref,proof:{kind:'china-accepted-proof-v1',hostReceiptBase64:raw.toString('base64'),hostReceiptSha256:hash(raw)}};
}
function fixture(extra={}){
 const a=reference(1),b=reference(2,{retainedImageId:image(1),...extra}),c=reference(3,{retainedImageId:image(2)});
 const previous=observed({version:1,kind:'china-accepted-state-v1',market:'china',revision:3,current:b,rollback:a,pending:null,
  commit:{nonce:token(2),intentSha256:hash('previousintent'),previousETag:'"old"',previousStateSha256:hash('old'),acceptedAt:at}});
 const {proof,...candidate}=c;
 const pending={version:1,kind:'china-publication-intent-v1',market:'china',revision:4,nonce:token(3),owner:owner(3),
  createdAt:at,candidate,previous,status:'pending',resolution:null};
 const accepted=observed({version:1,kind:'china-accepted-state-v1',market:'china',revision:5,current:c,rollback:b,pending:null,
  commit:{nonce:token(3),intentSha256:digest(pending),previousETag:previous.etag,previousStateSha256:previous.sha256,acceptedAt:at}});
 const intent=observed({...pending,status:'committed',resolution:{kind:'accepted',at,acceptedETag:accepted.etag,
  acceptedSha256:accepted.sha256,hostReceiptSha256:proof.hostReceiptSha256}});
 return {accepted,intent,lease:absent(),startedAt:now,observedAt:now};
}
function hostProjection(publication,target){
 const python=String.raw`import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
x=json.load(sys.stdin);o=object.__new__(m.TerminalAppImageCleanup);o.publication=x['publication'];o.mode='retired_predecessor';o.target={'imageId':x['target']}
rows=m.app_image_references(o.publication);rejected=False
try:o.check_references()
except m.ReleaseError as e:
 assert str(e)=='china_host_app_image_other_reference';rejected=True
print(json.dumps({'trails':['.'.join(p) for p,i in rows if i==x['target']],'rejected':rejected}))`;
 const child=spawnSync('python3',['-I','-B','-c',python,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
  {input:JSON.stringify({publication,target}),encoding:'utf8'});
 assert.equal(child.status,0,child.stderr);return JSON.parse(child.stdout);
}

test('pre-provenance diagnostic retains exact trails while the host still refuses untyped receipts',()=>{
 for(const extra of [{},{greenBundledKnowledge:{imageId:image(1)}}]){
  const input=fixture(extra),publication={accepted:input.accepted,intent:input.intent};
  const actual=hostProjection(publication,image(1)),report=projectTerminalImageReferences(input);
  assert.equal(report.mode,'retired_predecessor');assert.equal(report.target.imageId,image(1));
  assert.equal(report.referenceRule,'pre-green-knowledge-provenance-v1');
  assert.ok(report.references.every(row=>!Object.hasOwn(row,'allowedByCurrentCleanupRule')));
  assert.deepEqual(report.references.map(row=>row.trail),actual.trails);
  assert.equal(report.rejectedReferences>0,actual.rejected);
  assert.equal(report.scope.permitsCleanup,false);assert.equal(report.scope.hostRequests,0);
  assert.equal(report.protectedCurrentOrRollback,false);assert.equal(report.atomicSnapshot,false);
 }
 const report=projectTerminalImageReferences(fixture({greenBundledKnowledge:{imageId:image(1)}}));
 assert.equal(report.rejectedReferences,2);
 assert.ok(report.references.some(row=>row.trail==='accepted.value.rollback.proof.hostReceipt.greenBundledKnowledge.imageId'
  &&row.allowedByPreProvenanceCleanupRule===false));
 for(const secret of [privateText,'private-etag',token(2),'hostReceiptBase64','sourceCursor'])assert.ok(!JSON.stringify(report).includes(secret),secret);
});

test('unknown private property names are opaque hashes and malformed encoded proof is never treated as absence',()=>{
 const report=projectTerminalImageReferences(fixture({[privateText]:{imageId:image(1)}}));
 assert.equal(report.opaqueTrails,2);assert.equal(report.rejectedReferences,2);assert.ok(!JSON.stringify(report).includes(privateText));
 const publication={accepted:{proof:{hostReceiptBase64:Buffer.from('{"imageId":"'+image(1)+'"}').toString('base64'),hostReceiptSha256:'0'.repeat(64)}}};
 assert.throws(()=>inspectImageReferenceTrails(publication,{mode:'retired_predecessor',targetImageId:image(1)}),/receipt_hash/);
 let deep={imageId:image(1)};for(let i=0;i<26;i++)deep={value:deep};
 assert.throws(()=>inspectImageReferenceTrails(deep,{mode:'retired_predecessor',targetImageId:image(1)}),/reference_budget/);
});

test('numeric private object keys stay opaque while real array positions remain structural',()=>{
 const report=inspectImageReferenceTrails({accepted:{value:{12345:{imageId:image(1)}}},
  intent:{value:[{imageId:image(1)}]}},{mode:'retired_predecessor',targetImageId:image(1)});
 assert.equal(report.opaqueTrails,1);assert.equal(report.references[0].trail,null);
 assert.equal(report.references[1].trail,'intent.value.0.imageId');assert.ok(!JSON.stringify(report).includes('12345'));
});

test('conflicting snapshot cannot identify a terminal target or authorize cleanup',()=>{
 const input=fixture();input.accepted=observed({...input.accepted.value,revision:6});
 const report=projectTerminalImageReferences(input);assert.equal(report.publicationStage,'conflict');
 assert.equal(report.target,null);assert.equal(report.references.length,0);assert.equal(report.scope.permitsCleanup,false);
});

test('rollback enumeration accepts only its two existing trails and refuses any additional candidate reference',()=>{
 const target=image(4),receipt=Buffer.from(JSON.stringify({imageId:target,retainedImageId:image(2)}));
 const publication={intent:{value:{candidate:{imageId:target},resolution:{rollbackProof:{hostRollbackBase64:receipt.toString('base64'),hostRollbackSha256:hash(receipt)}}}}};
 const good=inspectImageReferenceTrails(publication,{mode:'confirmed_rollback',targetImageId:target});
 assert.equal(good.matchingReferences,2);assert.equal(good.rejectedReferences,0);
 publication.accepted={value:{current:{imageId:target}}};
 assert.equal(inspectImageReferenceTrails(publication,{mode:'confirmed_rollback',targetImageId:target}).rejectedReferences,1);
});

test('a confirmed rollback derives only its failed code candidate while preserving accepted current and rollback',()=>{
 const previous=fixture().intent.value.previous,{proof,...retained}=previous.value.current;
 const candidate={...retained,runtimeSha:'4'.repeat(40),imageId:image(4)};
 const accepted=observed({...previous.value,revision:previous.value.revision+2,pending:null});
 const receipt={version:1,kind:'china-host-rollback-v1',nonce:token(4),release:candidate.runtimeSha,
  pricingRuntimeSha:candidate.pricingRuntimeSha,generationId:candidate.generationId,generationManifestSha256:candidate.generationManifestSha256,
  privateGenerationReceiptSha256:candidate.receiptSha256,sourceDescriptorSha256:candidate.sourceDescriptorSha256,imageId:candidate.imageId,
  previousAcceptedETag:previous.etag,previousAcceptedStateSha256:previous.sha256,rolledBackAt:at,
  retainedContainerId:'f'.repeat(64),retainedRuntimeSha:retained.runtimeSha,retainedImageId:retained.imageId,
  retainedRunning:true,ingressRestored:true,candidateRemoved:true};
 const raw=Buffer.from(JSON.stringify(receipt));
 const intent=observed({version:1,kind:'china-publication-intent-v1',market:'china',revision:4,nonce:token(4),owner:owner(4),
  createdAt:at,candidate,previous,status:'aborted',transition:'code-update',resolution:{kind:'rolled_back',at,
   acceptedETag:accepted.etag,acceptedSha256:accepted.sha256,hostReceiptSha256:null,
   rollbackProof:{kind:'china-rollback-proof-v1',hostRollbackBase64:raw.toString('base64'),hostRollbackSha256:hash(raw)}}});
 const report=projectTerminalImageReferences({accepted,intent,lease:absent(),startedAt:now,observedAt:now});
 assert.equal(report.mode,'confirmed_rollback');assert.equal(report.target.imageId,image(4));
 assert.deepEqual(report.rollbackLineage,{producerPreserved:true,producedByRetainedRuntime:false,
  producedByComparisonRuntime:false,code149Owner:false});
 assert.ok(!JSON.stringify(report.rollbackLineage).includes(candidate.pricingRuntimeSha));
 assert.equal(report.matchingReferences,2);assert.equal(report.rejectedReferences,0);assert.equal(report.scope.permitsCleanup,false);
});

const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
 YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
 YC_OBJECT_STORAGE_ACCESS_KEY_ID:'test-access',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:privateText};
const acl='<AccessControlPolicy><Owner><ID>owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
test('the existing private ACL reader supplies exactly eight GETs with no retry or write capability',async()=>{
 const input=fixture({greenBundledKnowledge:{imageId:image(1)}}),calls=[];
 const reader=createDailyStateReader({environment,fetcher:async(url,options)=>{
  const target=new URL(url);calls.push({method:options.method,url});
  const name=Object.keys(CHINA_STATE_KEYS).find(name=>target.pathname.endsWith('/'+CHINA_STATE_KEYS[name]));
  if(target.searchParams.has('acl'))return new Response(acl,{status:name&&!input[name].found?404:200});
  if(target.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
  assert.ok(name);return input[name].found?new Response(JSON.stringify(sorted(input[name].value)),{headers:{etag:input[name].etag}}):new Response('',{status:404});
 }});
 const report=await inspectTerminalImageReferences({reader,now:()=>now});assert.equal(report.rejectedReferences,2);
 assert.equal(calls.length,8);assert.ok(calls.every(row=>row.method==='GET'));
 assert.deepEqual(Object.keys(reader).sort(),['assertPrivateBucket','counts','read']);
 await assert.rejects(reader.read('accepted'));assert.equal(calls.length,8);
});

test('native marker is push-only, one attempt, verification offline, and all failures remain sanitized',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'image-reference-probe-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const git=args=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=fixture@example.invalid',...args],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});git(['init','-q','--initial-branch=main']);
 await fs.writeFile(path.join(root,'source'),'reviewed');git(['add','source']);git(['commit','-qm','source']);const parent=git(['rev-parse','HEAD']);
 await fs.writeFile(path.join(root,MARKER),JSON.stringify({version:1,operation:OPERATION,approvedSourceSha:parent}));
 git(['add','.github']);git(['commit','-qm','marker']);const head=git(['rev-parse','HEAD']),eventPath=path.join(root,'event.json');
 await fs.writeFile(eventPath,JSON.stringify({before:parent,after:head,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
 const env={...environment,GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'inspect',
  GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:head,GITHUB_EVENT_PATH:eventPath};
 assert.equal(verifyImageReferenceInvocation({root,environment:env}).sourceSha,head);
 for(const change of [{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_WORKFLOW_REF:'other'}])
  assert.throws(()=>verifyImageReferenceInvocation({root,environment:{...env,...change}}));
 let calls=0;const output=[],fetcher=async()=>{calls++;throw Error(privateText);};
 assert.equal(await imageReferenceProbeMain({root,environment:env,argv:['--verify'],fetcher,output:r=>output.push(r)}),0);assert.equal(calls,0);
 assert.equal(await imageReferenceProbeMain({root,environment:env,argv:['--inspect'],fetcher,output:r=>output.push(r)}),1);assert.equal(calls,1);
 assert.equal(output[1].errorCode,'china_image_reference_probe_unavailable');assert.ok(!JSON.stringify(output).includes(privateText));
 assert.deepEqual(output[1].diagnostic,{phase:'privacy',writes:0,hostRequests:0,sourceRequests:0,
  counts:{documentGets:0,metadataGets:1,totalGets:1},stateStorageFailure:{version:1,kind:'china-state-storage-failure-v1',
   method:'GET',target:'bucket',part:'acl',phase:'headers',attempts:1,cause:'UNKNOWN'}});
 let bodyReads=0;const failedBodyOutput=[];
 const failedBody=async url=>{bodyReads++;const target=new URL(url);
  if(target.searchParams.has('acl'))return new Response(acl);
  if(target.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
  return new Response(new ReadableStream({start(controller){controller.error(Object.assign(Error(privateText),{code:'ECONNRESET'}));}}),
   {status:200,headers:{etag:'"private-etag"'}});
 };
 assert.equal(await imageReferenceProbeMain({root,environment:env,argv:['--inspect'],fetcher:failedBody,output:r=>failedBodyOutput.push(r)}),1);
 assert.equal(bodyReads,4);assert.deepEqual(failedBodyOutput[0].diagnostic,{phase:'accepted',writes:0,hostRequests:0,sourceRequests:0,
  counts:{documentGets:1,metadataGets:3,totalGets:4},stateStorageFailure:{version:1,kind:'china-state-storage-failure-v1',
   method:'GET',target:'accepted',part:'document',phase:'body',attempts:1,cause:'ECONNRESET'}});
 assert.ok(!JSON.stringify(failedBodyOutput).includes(privateText));assert.ok(!JSON.stringify(failedBodyOutput).includes('private-etag'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {runGeorgiaHostCapture,createGeorgiaHostRegFetch,GeorgiaHostWorkerAuthority} from '../scripts/catalog-next/georgia-complete-source-host-worker.mjs';
import {validateGeorgiaHostBinding,GEORGIA_HOST_CYCLE_PROFILE as CYCLE,georgiaHostProgress,georgiaHostHash as hash}
 from '../scripts/catalog-next/georgia-complete-source-host-contract.mjs';
import {checkedGeorgiaHostTiming,collectGeorgiaCompleteSourceOnHost,runGeorgiaCompleteSourceOnHost} from '../scripts/catalog-next/georgia-complete-source-host-controller.mjs';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema.ts';
import {hostCaptureFixture,syntheticHostBinding} from './helpers/georgia-host-source-fixture.mjs';

test('host capture uses real private S3 ACL/body readbacks, each serial parser and the complete immutable inventory',async()=>{
 const f=hostCaptureFixture(),r=await runGeorgiaHostCapture(f.args);
 assert.equal(r.passed,true,JSON.stringify(r));assert.equal(r.sourceCount,4);assert.equal(r.pageCount,4);assert.equal(r.sourceRequests,4);
 assert.equal(r.providerSessions,2);assert.equal(r.capture.inventory.objectCount,14);assert.equal(r.capture.inventory.deletionAuthority,false);
 for(const sourceId of ['autopapa_georgia_open','myauto_georgia_list'])
  assert.deepEqual(f.events.filter(row=>row.kind==='source'&&row.sourceId===sourceId).map(row=>row.page),[1,2]);
 for(const [key,body]of f.objects)if(key.includes('/raw/')){
  const put=f.events.findIndex(row=>row.kind==='put'&&row.key===key),read=f.events.findIndex((row,index)=>index>put&&row.kind==='read'&&row.key===key);
  assert.ok(read>put);assert.ok(body.length>0);assert.ok(f.events.slice(put+1,read).some(row=>row.kind==='acl'&&row.key===key));
 }
 assert.equal(f.progress.filter(row=>row.phase==='georgia_source_progress').length,4);
 for(const row of f.progress.filter(row=>row.phase==='georgia_source_progress')){
  assert.equal(row.sequence,row.pageNumber);assert.equal(row.attemptNumber,1);assert.equal(row.failure,null);
  assert.ok(row.stages.rawVerifiedAt<=row.stages.parsedAt);assert.ok(row.stages.parsedAt<=row.stages.receiptVerifiedAt);
 }
 assert.deepEqual(checkedGeorgiaHostTiming(r.timing),r.timing);assert.ok(r.timing.reg.byOperation.controlsRead.count>4);
 assert.doesNotMatch(JSON.stringify({r,progress:f.progress}),/OFFLINE_PRIVATE_KEY|offline-access|Authorization|<html/);
});

test('owner revocation after a source response or actual raw readback stops before the next mutation',async t=>{
 for(const phase of ['source','raw'])await t.test(phase,async()=>{
  const f=hostCaptureFixture({pages:1});
  if(phase==='source')f.hooks.afterSource=()=>{f.controls.sources.myauto_georgia_list.enabled=false;};
  else f.hooks.before=row=>{if(row.method==='GET'&&row.part==='body'&&row.key?.includes('/raw/'))f.controls.sources.myauto_georgia_list.enabled=false;};
  const r=await runGeorgiaHostCapture(f.args);assert.equal(r.passed,false);assert.ok(r.sourceRequests>=1&&r.sourceRequests<=2);
  assert.equal([...f.objects].filter(([key])=>key.includes('/response-receipts/')).length,0);
  assert.equal([...f.objects].filter(([key])=>key.endsWith('/collection.json')).length,0);
  assert.equal(f.events.filter(row=>row.kind==='close').length,r.providerSessions);
 });
});

test('private ACL or retained body corruption prevents parsing and never seals a collection',async t=>{
 for(const kind of ['acl','body'])await t.test(kind,async()=>{
  const f=hostCaptureFixture({pages:1});
  f.hooks.before=row=>{
   if(row.method==='GET'&&row.key?.includes('/raw/')&&row.part===kind)return new Response('synthetic-corrupt-private-data',{headers:{etag:'"corrupt"'}});
  };
  const r=await runGeorgiaHostCapture(f.args);assert.equal(r.passed,false);assert.ok(r.sourceRequests>=1&&r.sourceRequests<=2);
  assert.equal([...f.objects.keys()].some(key=>key.includes('/response-receipts/')),false);
  assert.equal([...f.objects.keys()].some(key=>key.endsWith('/collection.json')),false);
  assert.doesNotMatch(JSON.stringify(r),/synthetic-corrupt-private-data/);
 });
});

test('fresh native authority failure is latched and cannot be replaced by host owner controls',async()=>{
 const f=hostCaptureFixture({pages:1});let checks=0,revoked=false;
 f.hooks.afterSource=()=>{revoked=true;};
 const r=await runGeorgiaHostCapture({...f.args,nativeAuthority:async()=>{checks++;if(revoked)throw Error('readonly_invocation_head_mismatch');return true;}});
 assert.equal(r.passed,false);assert.ok(r.sourceRequests>=1&&r.sourceRequests<=2);assert.ok(checks>1);
 assert.equal([...f.objects.keys()].some(key=>key.includes('/raw/')),false);
});

test('REG fence has no listing, delete, state, lease, controls-write or alternate-host capability',async()=>{
 let calls=0;const binding=syntheticHostBinding();const fetcher=createGeorgiaHostRegFetch({identity:binding.identity,fetcher:async()=>{calls++;return new Response('ok');}});
 const prefix='https://s3.regru.cloud/avtocena-staging-8120751/migration-staging/full-20261011/';
 for(const [url,method,extra]of [
  [prefix+'catalog/market-rebuild/v1/georgia/lease.json','GET',{}],
  [prefix+'catalog/market-rebuild/v1/georgia/accepted.json','GET',{}],
  [prefix+'catalog/operations/collection-controls-v1.json','PUT',{}],
  [prefix+'catalog/market-rebuild/v1/georgia/runs/910/1/source/invocation.json','GET',{}],
  [prefix+'catalog/market-rebuild/v1/georgia/runs/909/1/source/invocation.json','DELETE',{}],
  ['https://s3.regru.cloud/avtocena-staging-8120751?list-type=2','GET',{}],
  ['https://private.invalid/','GET',{}],
 ])await assert.rejects(fetcher(url,{method,headers:{},redirect:'error',...extra}),/georgia_host_source_/);
 assert.equal(calls,0);
 const key=prefix+'catalog/market-rebuild/v1/georgia/runs/909/1/source/invocation.json',body=Buffer.from('x');
 await assert.rejects(fetcher(key,{method:'PUT',body,redirect:'error',headers:{'x-amz-acl':'public-read','if-none-match':'*',
  'content-type':'application/octet-stream','x-amz-content-sha256':hash(body)}}),/reg_immutable/);
 assert.equal(calls,0);
});

test('the only second compiled invocation profile is actual cycle, and finalize cannot capture',()=>{
 for(const event of ['schedule','workflow_dispatch','push']){
  const b=syntheticHostBinding();Object.assign(b,{workflow:CYCLE.workflow,job:CYCLE.job,operation:CYCLE.operation});
  b.invocation={version:1,event,sourceSha:b.identity.revision,approvedSourceSha:event==='push'?'a'.repeat(40):b.identity.revision,
   ...(event==='schedule'?{}:{markerPath:event==='push'?CYCLE.marker:null}),action:'cycle'};
  assert.equal(validateGeorgiaHostBinding(b),b);assert.throws(()=>validateGeorgiaHostBinding({...b,invocation:{...b.invocation,action:'finalize'}}),/cycle_binding/);
 }
 const b=syntheticHostBinding();assert.throws(()=>validateGeorgiaHostBinding({...b,workflow:'unreviewed/workflow'}),/cycle_binding/);
});

test('authority replies bind exact identity, package, sequence and fresh one-use nonce',async t=>{
 for(const change of [r=>r.nonce='f'.repeat(64),r=>r.sequence++,r=>r.identity={...r.identity,runId:'910'},r=>r.packageSha256='e'.repeat(64),r=>r.allowed=false])
  await t.test('changed ACK fails closed',async()=>{
   let request;const a=new GeorgiaHostWorkerAuthority({send:async row=>{request=row;},identity:syntheticHostBinding().identity,packageSha256:'d'.repeat(64)});
   const promise=a.verify(null);await Promise.resolve();const response={kind:'authority',sequence:request.sequence,nonce:request.nonce,
    identity:request.identity,packageSha256:request.packageSha256,allowed:true,checkedAt:'2026-12-06T03:00:00.000Z'};change(response);
   assert.throws(()=>a.receive(response));await assert.rejects(promise);
   await assert.rejects(a.verify(null));
  });
});

test('EOF and missing authority replies fail the waiting operation without granting a later one',async()=>{
 const a=new GeorgiaHostWorkerAuthority({send:async()=>{},identity:syntheticHostBinding().identity,packageSha256:'d'.repeat(64),timeoutMs:5});
 await assert.rejects(a.verify(null),/native_timeout/);await assert.rejects(a.verify(null));
 const b=new GeorgiaHostWorkerAuthority({send:async()=>{},identity:syntheticHostBinding().identity,packageSha256:'d'.repeat(64)});
 const waiting=b.verify(null);b.fail();await assert.rejects(waiting,/channel_closed/);
});

test('public progress retains real response sequence and retry number without copying private fields',()=>{
 const row=georgiaHostProgress({sourceId:'autopapa_georgia_open',sequence:9,pageNumber:6,attemptNumber:2,httpStatus:503,
  failure:'georgia_provider_capture_http_status',nextPage:null,retry:{allowed:true,delayMs:90000,reason:'bounded_transient_retry'},
  raw:'PRIVATE',url:'https://private.invalid',nonce:'PRIVATE'});
 assert.equal(row.sequence,9);assert.equal(row.attemptNumber,2);assert.equal(row.retry.delayMs,90000);assert.doesNotMatch(JSON.stringify(row),/PRIVATE|private.invalid/);
});

test('native source entry checks private bucket and both owner switches before packaging or SSH',async t=>{
 for(const mode of ['disabled','privacy'])await t.test(mode,async()=>{
  const binding=syntheticHostBinding(),controls=defaultCollectionControls();controls.sources.myauto_georgia_list.enabled=mode!=='disabled';
  const calls=[];const report=await runGeorgiaCompleteSourceOnHost({root:process.cwd(),environment:{GITHUB_RUN_ID:binding.identity.runId,GITHUB_RUN_ATTEMPT:'1'},
   verifyInvocation:()=>binding.invocation,createControls:()=>({assertPrivateBucket:async()=>{calls.push('private');if(mode==='privacy')throw Error('parser_storage_bucket_acl');},
    readControls:async()=>{calls.push('owner');return controls;}}),collect:()=>assert.fail('owner-off/unknown cannot package or start SSH')});
  assert.equal(report.passed,false);assert.equal(report.sourceRequests,0);assert.equal(report.sshSessions,0);
  assert.deepEqual(calls,mode==='privacy'?['private']:['private','owner']);
 });
});

test('sealed controller binds actual remote inventory and reports one SSH, two provider processes and observed cleanup',async()=>{
 const f=hostCaptureFixture({pages:1}),value=await runGeorgiaHostCapture(f.args);
 const sealed={binding:f.binding,packageSha256:f.packageSha256,supervisorSha256:'9'.repeat(64)};
 const args={root:process.cwd(),directory:'/explicit-offline-unused',identity:f.binding.identity,invocation:f.binding.invocation,
  profile:'complete-source',storageCredentials:f.args.credentials,privateKey:'EXPLICIT_OFFLINE_KEY',assertNativeAuthority:async()=>f.binding.invocation,
  sealPackage:async()=>sealed,runHost:async()=>({value,cleanup:{workerExited:true,descendantsReaped:true,temporaryDirectoryRemoved:true},nativeChecks:value.timing.nativeChecks.count})};
 const result=await collectGeorgiaCompleteSourceOnHost(args);assert.equal(result.sshSessions,1);assert.equal(result.providerSessions,2);
 assert.equal(result.hostSessions,undefined);assert.equal(result.hostCleanupConfirmed,true);assert.equal(result.providerRequests,2);
 assert.deepEqual(result.source.providerReferences,value.capture.source.providerReferences);
 const bad=structuredClone(value);bad.capture.inventory.collectionSha256='f'.repeat(64);
 await assert.rejects(collectGeorgiaCompleteSourceOnHost({...args,runHost:async()=>({value:bad,cleanup:{workerExited:true,descendantsReaped:true,temporaryDirectoryRemoved:true},nativeChecks:bad.timing.nativeChecks.count})}),/verified_inventory/);
});

test('native final owner check occurs after observed host cleanup and can still withhold success',async t=>{
 const fs=await import('node:fs/promises'),os=await import('node:os'),path=await import('node:path');
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-host-final-owner-'));t.after(()=>fs.rm(temp,{recursive:true,force:true}));
 const f=hostCaptureFixture({pages:1}),value=await runGeorgiaHostCapture(f.args),controls=defaultCollectionControls();let reads=0,hostFinished=false;
 const result={...value,...value.capture,executionMode:'reg-host-worker-v1',sshSessions:1,providerSessions:2,hostCleanupConfirmed:true};
 const report=await runGeorgiaCompleteSourceOnHost({root:process.cwd(),environment:{GITHUB_RUN_ID:f.binding.identity.runId,GITHUB_RUN_ATTEMPT:'1',RUNNER_TEMP:temp},
  verifyInvocation:()=>f.binding.invocation,createControls:()=>({assertPrivateBucket:async()=>true,readControls:async()=>{
   reads++;if(reads===2){assert.equal(hostFinished,true);controls.sources.autopapa_georgia_open.enabled=false;}return controls;}}),
  collect:async()=>{hostFinished=true;return result;}});
 assert.equal(reads,2);assert.equal(report.passed,false);assert.equal(report.captureComplete,false);
 assert.equal(report.errorCode,'georgia_host_source_owner_disabled');assert.equal(report.sourceRequests,2);assert.equal(report.sshSessions,1);
 assert.equal(report.hostCleanupConfirmed,true);assert.equal(report.sourceReference,undefined);
});

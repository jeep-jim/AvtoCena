import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {runGeorgiaHostCapture,GeorgiaHostWorkerAuthority} from '../scripts/catalog-next/georgia-complete-source-host-worker.mjs';
import {collectGeorgiaCompleteSourceOnHost,runGeorgiaCompleteSourceOnHost} from '../scripts/catalog-next/georgia-complete-source-host-controller.mjs';
import {GEORGIA_HOST_SOURCE_IDS as IDS,GEORGIA_HOST_CYCLE_PROFILE as CYCLE} from '../scripts/catalog-next/georgia-complete-source-host-contract.mjs';
import {GEORGIA_HOST_LEASE_KEY as LEASE} from '../scripts/catalog-next/georgia-complete-source-host-lease.mjs';
import {createParserMarketRegStorage} from '../scripts/catalog-next/parser-market-reg-storage.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {createAndVerifyGeorgiaSourceImmutable} from '../scripts/catalog-next/georgia-source-immutable-write.mjs';
import {hostCaptureFixture,syntheticHostBinding,bindingDigest} from './helpers/georgia-host-source-fixture.mjs';

const ack=request=>({kind:'authority',sequence:request.sequence,nonce:request.nonce,identity:request.identity,
 packageSha256:request.packageSha256,allowed:true,checkedAt:'2026-12-06T03:00:00.000Z'});
const cleanup={workerExited:true,descendantsReaped:true,temporaryDirectoryRemoved:true};

test('two provider requests overlap while every provider retains its own serial page and verified receipt chain',async()=>{
 const f=hostCaptureFixture({pages:3}),active=new Map(),maximum=new Map(),first=new Set();
 let overlap=false,release;const barrier=new Promise(resolve=>{release=resolve;}),timer=setTimeout(release,500);
 f.hooks.afterSource=async(sourceId,page)=>{
  const count=(active.get(sourceId)??0)+1;active.set(sourceId,count);maximum.set(sourceId,Math.max(maximum.get(sourceId)??0,count));
  if(page===1){first.add(sourceId);if(first.size===2){overlap=true;release();}await barrier;}
  await sleep(2);active.set(sourceId,count-1);
 };
 const r=await runGeorgiaHostCapture(f.args);clearTimeout(timer);
 assert.equal(r.passed,true,JSON.stringify(r));assert.equal(overlap,true);assert.equal(r.sourceRequests,6);
 assert.deepEqual(IDS.map(id=>maximum.get(id)),[1,1]);
 for(const id of IDS){const requests=f.events.filter(row=>row.kind==='source'&&row.sourceId===id);
  assert.deepEqual(requests.map(row=>row.page),[1,2,3]);
  for(const row of requests.slice(1)){
   const at=f.events.indexOf(row),route=id===IDS[0]?'autopapa-list':'myauto-list';
   assert.ok(f.events.slice(0,at).some(event=>event.kind==='read'&&event.key?.endsWith('/response-receipts/'+route+'/'+(row.page-1)+'.json')));
  }
 }
 assert.deepEqual(r.capture.source.providerReferences.map(row=>row.sourceId),IDS);
 assert.equal(r.cycleLeaseChecks,0);assert.equal(r.timing.reg.byOperation.leaseAcl,undefined);
});

test('the complete native, private lease and controls observation is serialized through the actual operation start',async()=>{
 const f=hostCaptureFixture({pages:2}),model=parserMarketStateModel('georgia');
 Object.assign(f.binding,{workflow:CYCLE.workflow,job:CYCLE.job,operation:CYCLE.operation,
  invocation:{version:1,event:'schedule',sourceSha:f.binding.identity.revision,approvedSourceSha:f.binding.identity.revision,action:'cycle'}});
 f.args.packageSha256=bindingDigest(f.binding);f.args.cycleLease={owner:f.binding.identity,epoch:3,nonce:'ef'.repeat(16)};
 f.objects.set(LEASE,model.bytes({version:1,kind:'georgia-lease-v1',market:'georgia',status:'held',...f.args.cycleLease,
  expiresAt:new Date(f.time()+600000).toISOString()}));
 let running=false,checks=0,finished=0;
 f.args.nativeAuthority=async()=>{assert.equal(running,false,'next native request cannot enter an unfinished lease/controls guard');
  running=true;checks++;await sleep(1);return {checkedAt:f.args.now()};};
 f.args.createControls=options=>{const original=createParserMarketRegStorage(options);return {...original,async readControls(){
  assert.equal(running,true);await sleep(1);const value=await original.readControls();running=false;finished++;return value;
 }};};
 const before=f.hooks.before;
 f.hooks.before=async(row,options)=>{
  if(row.key===LEASE){assert.equal(running,true);await sleep(1);}
  if(row.method==='PUT'){assert.equal(running,false,'PUT starts inside the fully checked guard, before another guard begins');assert.equal(finished,checks);}
  return before?.(row,options);
 };
 const original=f.openProvider;f.args.openProvider=async options=>{const provider=await original(options);return {...provider,request(url,settings){
  assert.equal(running,false,'GET starts inside the fully checked guard, before another guard begins');assert.equal(finished,checks);
  return provider.request(url,settings);
 }};};
 const r=await runGeorgiaHostCapture(f.args);assert.equal(r.passed,true,JSON.stringify(r));
 assert.equal(checks,finished);assert.equal(r.cycleLeaseChecks,checks);assert.equal(r.timing.nativeChecks.count,checks);
 assert.equal(r.timing.reg.byOperation.leaseAcl.count,checks);assert.equal(r.timing.reg.byOperation.leaseBody.count,checks);
 assert.equal(f.events.some(row=>row.kind==='put'&&row.key===LEASE),false);
});

test('each added ordinary page requires exactly three fresh native checks for GET, raw PUT and receipt PUT',async()=>{
 const a=await runGeorgiaHostCapture(hostCaptureFixture({pages:1}).args),b=await runGeorgiaHostCapture(hostCaptureFixture({pages:3}).args);
 assert.equal(a.passed,true);assert.equal(b.passed,true);const extraPages=b.sourceRequests-a.sourceRequests;
 assert.equal(extraPages,4);assert.equal(b.storageCreateAttempts-a.storageCreateAttempts,extraPages*2);
 assert.equal(b.timing.nativeChecks.count-a.timing.nativeChecks.count,extraPages*3);
 assert.equal(b.timing.reg.byOperation.controlsRead.count-a.timing.reg.byOperation.controlsRead.count,extraPages*3);
});

test('the native nonce queue sends one fresh request at a time and drains all waiting callers on failure',async()=>{
 const sent=[],binding=syntheticHostBinding();
 const authority=new GeorgiaHostWorkerAuthority({send:async row=>{sent.push(row);},identity:binding.identity,packageSha256:'d'.repeat(64)});
 const first=authority.verify(IDS[0]),second=authority.verify(IDS[1]);assert.equal(sent.length,1);
 authority.receive(ack(sent[0]));assert.equal(sent.length,2);assert.notEqual(sent[0].nonce,sent[1].nonce);
 assert.deepEqual(sent.map(row=>row.sequence),[1,2]);authority.receive(ack(sent[1]));await Promise.all([first,second]);
 const third=authority.verify(IDS[0]),fourth=authority.verify(IDS[1]),error=Error('georgia_host_source_native_channel_closed');
 authority.fail(error);const results=await Promise.allSettled([third,fourth]);
 assert.deepEqual(results.map(row=>row.status),['rejected','rejected']);assert.ok(results.every(row=>row.reason===error));
 assert.equal(sent.length,3);assert.equal(authority.pending,null);assert.equal(authority.queue.length,0);
 await assert.rejects(authority.verify(null),error);
});

test('a shared fatal error during an in-flight ACK drains it and refuses every queued PUT',async()=>{
 const f=hostCaptureFixture({pages:1}),entered=Promise.withResolvers(),release=Promise.withResolvers();let hold=false,heldChecks=0;
 f.args.nativeAuthority=async()=>{if(hold){heldChecks++;entered.resolve();await release.promise;}return true;};
 const original=Error('georgia_provider_capture_http_status');
 const r=await runGeorgiaHostCapture({...f.args,collect:async({storage,onFatal})=>{
  hold=true;const a=storage.createAuthorized(storage.root+'invocation.json',Buffer.from('a'),{ifNoneMatch:'*'}),
   b=storage.createAuthorized(storage.root+'collection.json',Buffer.from('b'),{ifNoneMatch:'*'});
  await entered.promise;onFatal(original);release.resolve();
  const settled=await Promise.allSettled([a,b]);assert.ok(settled.every(row=>row.status==='rejected'&&row.reason===original));throw original;
 }});
 assert.equal(r.passed,false);assert.equal(r.errorCode,original.message);assert.equal(heldChecks,1);
 assert.equal(r.storageCreateAttempts,0);assert.equal(f.events.some(row=>row.kind==='put'),false);
});

test('a retained terminal parser failure aborts and drains the sibling, preserves the first error, and blocks aggregate sealing',async()=>{
 const f=hostCaptureFixture({pages:2}),started=Promise.withResolvers();let siblingSettled=false;
 f.args.openProvider=async options=>{const original=await f.openProvider(options);return {
  async request(url,settings){
   if(options.sourceId===IDS[0]){await original.request(url,settings);await started.promise;return new Response('<html>not a vehicle list</html>',{headers:{'content-type':'text/html'}});}
   // Use the real request fixture for source accounting, then hold transport
   // until the other provider's fully retained failure aborts this lane.
   await original.request(url,settings);started.resolve();
   await new Promise((resolve,reject)=>{const stop=()=>{setTimeout(()=>{siblingSettled=true;reject(Error('georgia_myauto_source_ssh_cancelled'));},5);};
    settings.signal.addEventListener('abort',stop,{once:true});if(settings.signal.aborted)stop();});
  },async close(){assert.equal(siblingSettled,true,'all started provider work drains before closing children');await original.close();
   if(options.sourceId===IDS[0])throw Error('georgia_host_source_provider_cleanup_failed');}
 };};
 const r=await runGeorgiaHostCapture(f.args);assert.equal(r.passed,false);assert.equal(r.sourceRequests,2);
 assert.match(r.errorCode,/^georgia_autopapa_html_/);assert.equal(r.providerCleanupErrorCode,'georgia_host_source_provider_cleanup_failed');
 assert.equal(siblingSettled,true);assert.equal(f.events.filter(row=>row.kind==='close').length,2);
 assert.equal([...f.objects.keys()].some(key=>key.endsWith('/collection.json')),false);
 assert.equal([...f.objects.keys()].some(key=>key.includes('/response-receipts/autopapa-list/1.json')),true);
 assert.equal([...f.objects.keys()].some(key=>key.includes('/raw/myauto-list/')),false);
 assert.equal(r.capture,undefined);
});

test('the real host storage wrappers forward one immutable deadline into actual private ACL, PUT and readback transport',async t=>{
 for(const phase of ['privacy','put','read'])await t.test(phase,async()=>{
  const f=hostCaptureFixture({pages:1});let armed=false,observed=false,aborted=false,key;
  f.hooks.before=async(row,options)=>{
   if(!armed||observed)return;
   const selected=phase==='privacy'?row.key===null&&row.part==='acl':phase==='put'?row.method==='PUT'&&row.key===key:
    row.method==='GET'&&row.key===key&&row.part==='body';
   if(!selected)return;observed=true;
   return new Promise((resolve,reject)=>{const stop=()=>{aborted=true;reject(options.signal.reason);};
    options.signal.addEventListener('abort',stop,{once:true});if(options.signal.aborted)stop();});
  };
  const keepAlive=setTimeout(()=>{},2500),started=Date.now();
  try{
   const r=await runGeorgiaHostCapture({...f.args,collect:async({identity,storage,assertAuthority,signal})=>{
    key=storage.root+'invocation.json';armed=true;return createAndVerifyGeorgiaSourceImmutable({identity,storage,key,
     bytes:Buffer.from('exact-private-object'),assertAuthority,signal,deadlineAt:Date.now()+300});
   }});
   assert.equal(r.passed,false);assert.equal(observed,true);assert.equal(aborted,true);assert.ok(Date.now()-started<2000);
   assert.equal(r.immutableDiagnostic.writeAttempts,phase==='privacy'?0:1);
   assert.ok(r.storageCreateAttempts<2);assert.equal(r.sourceRequests,0);assert.equal(r.immutableDiagnostic.phase,phase==='read'?'readback':phase==='put'?'deadline':'privacy');
   assert.equal(r.storageDiagnostic.transportCode,'TIMEOUT');
  }finally{clearTimeout(keepAlive);}
 });
});

test('finite ambiguous-write and readback diagnostics survive actual worker, controller and native source report boundaries',async t=>{
 const f=hostCaptureFixture({pages:1});let key;
 f.hooks.before=(row)=>{
  if(row.key!==key)return;
  if(row.method==='PUT')throw Object.assign(Error('PRIVATE_RAW_ERROR https://private.invalid/secret'),{code:'ETIMEDOUT'});
  if(row.method==='GET'&&row.part==='acl')return new Response('PRIVATE_READBACK_BODY',{status:403});
 };
 const value=await runGeorgiaHostCapture({...f.args,collect:async({identity,storage,assertAuthority,signal})=>{
  key=storage.root+'invocation.json';return createAndVerifyGeorgiaSourceImmutable({identity,storage,key,bytes:Buffer.from('private'),assertAuthority,signal});
 }});
 assert.equal(value.errorCode,'georgia_source_immutable_readback_failed');
 assert.deepEqual(value.immutableDiagnostic.writeDiagnostic,{method:'PUT',area:'source',part:'body',attempts:1,transportCode:'ETIMEDOUT'});
 assert.deepEqual(value.immutableDiagnostic.readDiagnostic,{method:'GET',area:'source',part:'acl',attempts:1,httpStatus:403});
 const sealed={binding:f.binding,packageSha256:f.packageSha256,supervisorSha256:'9'.repeat(64)},
  collectArgs={root:process.cwd(),directory:'/unused-offline',identity:f.binding.identity,invocation:f.binding.invocation,profile:'complete-source',
   privateKey:'OFFLINE_KEY',storageCredentials:f.args.credentials,assertNativeAuthority:async()=>f.binding.invocation,
   sealPackage:async()=>sealed,runHost:async()=>({value,cleanup,nativeChecks:value.timing.nativeChecks.count})};
 let caught;await assert.rejects(collectGeorgiaCompleteSourceOnHost(collectArgs),error=>{caught=error;return true;});
 assert.deepEqual(caught.immutableDiagnostic,value.immutableDiagnostic);assert.deepEqual(caught.report.storageDiagnostic,value.storageDiagnostic);
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-host-report-'));t.after(()=>fs.rm(temp,{recursive:true,force:true}));
 const report=await runGeorgiaCompleteSourceOnHost({root:process.cwd(),environment:{GITHUB_RUN_ID:f.binding.identity.runId,GITHUB_RUN_ATTEMPT:'1',RUNNER_TEMP:temp},
  verifyInvocation:()=>f.binding.invocation,createControls:()=>({assertPrivateBucket:async()=>true,readControls:async()=>f.controls}),
  collect:async()=>{throw caught;}});
 assert.equal(report.errorCode,value.errorCode);assert.equal(report.sshSessions,1);assert.equal(report.hostCleanupConfirmed,true);
 assert.deepEqual(report.immutableDiagnostic,value.immutableDiagnostic);
 assert.doesNotMatch(JSON.stringify({value,report,caught:caught.report}),/PRIVATE_|private\.invalid|OFFLINE_KEY|offline-access/);
 const bad=structuredClone(value);bad.storageDiagnostic={...bad.storageDiagnostic,url:'PRIVATE_URL'};
 bad.immutableDiagnostic={...bad.immutableDiagnostic,body:'PRIVATE_BODY'};
 await assert.rejects(collectGeorgiaCompleteSourceOnHost({...collectArgs,runHost:async()=>({value:bad,cleanup,nativeChecks:bad.timing.nativeChecks.count})}),error=>{
  assert.equal(error.report.storageDiagnostic,undefined);assert.equal(error.report.immutableDiagnostic,undefined);
  assert.doesNotMatch(JSON.stringify(error.report),/PRIVATE_/);return true;
 });
});

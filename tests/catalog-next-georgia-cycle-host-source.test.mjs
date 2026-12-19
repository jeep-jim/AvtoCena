import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {georgiaEntryFixture} from './helpers/georgia-entry-fixture.mjs';
import {createParserMarketLeaseManager} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {collectGeorgiaCycleSourceOnHost} from '../scripts/catalog-next/georgia-cycle-entry.mjs';

const run=(f,overrides={})=>f.cycle.runGeorgiaNativeCycle({root:f.root,environment:{...f.environment,
 YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-access-never-print'},...f.deps,...overrides});
const output=(report,progress)=>JSON.stringify({report,progress});
const hostResult=saved=>{const {hostSessions,...rest}=saved;assert.equal(hostSessions,2);
 return {...rest,executionMode:'reg-host-worker-v1',sshSessions:1,providerSessions:2,cycleLeaseChecks:2,hostCleanupConfirmed:true};};

function hostCapture(f,hook=async()=>{}){
 return args=>f.cycle.collectGeorgiaCycleSourceOnHost({...args,collect:async native=>{
  assert.deepEqual(Object.keys(native).sort(),['root','directory','privateKey','identity','invocation','profile','storageCredentials',
   'cycleLease','assertNativeAuthority','onProgress'].sort());
  assert.equal(native.profile,'cycle');assert.equal(native.storage,undefined);assert.equal(native.createProviderStorage,undefined);
  assert.equal(native.invocation.action,'cycle');assert.equal(native.identity.revision,f.environment.GITHUB_SHA);
  assert.equal(native.storageCredentials.accessKeyId,'synthetic-access-never-print');
  const record=await f.state.read('lease');assert(record.found);assert.equal(record.value.status,'held');
  assert.deepEqual(native.cycleLease,{owner:record.value.owner,epoch:record.value.epoch,nonce:record.value.nonce});
  assert(Object.isFrozen(native.cycleLease)&&Object.isFrozen(native.cycleLease.owner));
  await hook(native,'before');
  const saved=await f.deps.capture(args);
  await hook(native,'after');return hostResult(saved);
 }});
}

test('due cycle binds the private lease, allows its renewal and adds zero REG reads per native ACK',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const progress=[];let nonce,reads=0,acks=0,manager;
 const read=f.storage.read;f.storage.read=async(...args)=>{reads++;return read(...args);};
 const createManager=async args=>(manager=await createParserMarketLeaseManager(args));
 const capture=hostCapture(f,async(native,phase)=>{
  if(phase!=='before')return;nonce=native.cycleLease.nonce;
  // A slow runner can cross the real 60s timer. Measure each group in the
  // manager's serial lane so a heartbeat cannot count as an ACK storage read.
  const checkAcks=count=>manager.run(async()=>{
   const before=reads,ownerChecks=f.events.filter(value=>value.kind==='owner').length;
   for(let index=0;index<count;index++){assert.deepEqual(await native.assertNativeAuthority(),native.invocation);acks++;}
   assert.equal(reads,before);assert.equal(f.events.filter(value=>value.kind==='owner').length,ownerChecks);
  });
  await checkAcks(5);
  // Exercise a real lease check between groups, even on fast runners.
  const prior=reads;
  await manager.assertAuthority();
  assert.ok(reads>prior,'lease verification must read the private state');
  await checkAcks(5);
  await manager.run(async()=>{
   const renewed=await manager.state.renewLease({lease:manager.lease,expiresAt:new Date(Date.now()+f.model.leaseMs).toISOString()});
   Object.assign(manager.lease,renewed);assert.equal(manager.lease.value.nonce,native.cycleLease.nonce);
  });
  await checkAcks(1);
  await native.onProgress({phase:'georgia_source_progress',sourceId:'myauto_georgia_list',sourceRequests:2,
   providerSessions:2,pageNumber:1,canonicalRows:30,nonce,private:'synthetic-secret-never-print'});
 });
 const report=await run(f,{capture,createManager,onProgress:async value=>progress.push(value)});
 assert.equal(report.completed,true,report.errorCode);assert.equal(report.status,'accepted');assert.equal(report.leaseReleased,true);
 assert.equal(report.sourceExecutionMode,'reg-host-worker-v1');assert.equal(report.sourceSshSessions,1);
 assert.equal(report.sourceProviderSessions,2);assert.equal(report.sourceRequests,2);assert.equal(report.sourceLeaseChecks,2);
 assert.equal(report.hostSessions,1+f.events.filter(value=>value.kind==='host_open').length);
 assert.equal(report.officialFxRequests,1);assert.equal(report.preparedGenerations,1);assert.equal(acks,11);
 assert(progress.some(value=>value.sourceId==='myauto_georgia_list'&&value.canonicalRows===30&&value.pageNumber===1));
 assert(!output(report,progress).includes(nonce));assert.doesNotMatch(output(report,progress),/synthetic-(?:secret|access|key)-never-print/);
});

test('a latched runner heartbeat error refuses the next ACK before any host source or mutation',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const prior=(await f.state.read('accepted')).sha256;
 let failure=null,nonce,acks=0;
 const createManager=async args=>{const manager=await createParserMarketLeaseManager(args);
  return {...manager,get failure(){return failure??manager.failure;}};};
 const capture=hostCapture(f,async(native,phase)=>{
  if(phase!=='before')return;nonce=native.cycleLease.nonce;
  await native.assertNativeAuthority();acks++;
  failure=Error('synthetic-secret-never-print '+nonce);await native.assertNativeAuthority();
 });
 const report=await run(f,{createManager,capture});
 assert.equal(report.completed,false);assert.equal(report.errorCode,'georgia_cycle_native_source_lease_failed');
 assert.equal(report.sourceRequests+report.officialFxRequests+report.preparedGenerations,0);assert.equal(acks,1);
 assert.equal(report.leaseReleased,true);assert.equal((await f.state.read('accepted')).sha256,prior);
 assert(!output(report).includes(nonce));assert.doesNotMatch(output(report),/synthetic-secret-never-print/);
});

test('native plan changes invalidate the next host ACK without reading REG or acquiring source',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const prior=(await f.state.read('accepted')).sha256;
 const filename=path.join(f.root,f.cycle.GEORGIA_CYCLE_PLAN),original=await fs.readFile(filename);let checked=false;
 const capture=hostCapture(f,async(native,phase)=>{
  if(phase!=='before')return;await native.assertNativeAuthority();
  await fs.writeFile(filename,JSON.stringify({...f.plan,intervalHours:1}));
  try{await assert.rejects(native.assertNativeAuthority(),/georgia_cycle_native_git_unverified/);checked=true;
   throw Error('georgia_cycle_native_invocation_changed');}
  finally{await fs.writeFile(filename,original);}
 });
 const report=await run(f,{capture});assert.equal(checked,true);assert.equal(report.completed,false);
 assert.equal(report.errorCode,'georgia_cycle_native_invocation_changed');assert.equal(report.sourceRequests+report.officialFxRequests,0);
 assert.equal((await f.state.read('accepted')).sha256,prior);assert.equal(report.leaseReleased,true);
});

test('fresh runner lease verification after host completion blocks pricing if ownership changed',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const prior=(await f.state.read('accepted')).sha256;
 const capture=hostCapture(f,async(native,phase)=>{
  if(phase!=='after')return;
  const row=f.objects.get(f.model.keys.lease),lease=JSON.parse(row.data);
  f.objects.set(f.model.keys.lease,{etag:'"new-lease"',data:f.model.bytes({...lease,epoch:lease.epoch+1,nonce:'f'.repeat(32)})});
 });
 const report=await run(f,{capture});assert.equal(report.completed,false);assert.equal(report.sourceRequests,2);
 assert.equal(report.officialFxRequests+report.preparedGenerations,0);assert.equal(report.leaseReleased,false);
 assert.equal((await f.state.read('accepted')).sha256,prior);assert.match(report.errorCode,/parser_state_lease_lost/);
});

test('host bridge refuses finalization and an unsealed legacy result',async()=>{
 let calls=0;const args={identity:{revision:'a'.repeat(40)},invocation:{action:'finalize',sourceSha:'a'.repeat(40)},
  collect:async()=>{calls++;return {hostSessions:2};}};
 await assert.rejects(collectGeorgiaCycleSourceOnHost(args),/source_host_action/);assert.equal(calls,0);
 await assert.rejects(collectGeorgiaCycleSourceOnHost({...args,invocation:{...args.invocation,action:'cycle'}}),/source_host_result/);
 assert.equal(calls,1);
 await assert.rejects(collectGeorgiaCycleSourceOnHost({...args,invocation:{...args.invocation,action:'cycle'},
  collect:async()=>({executionMode:'reg-host-worker-v1',sshSessions:1,providerSessions:2,hostCleanupConfirmed:true})}),/source_host_result/);
});

test('lease manager exposes the actual latched heartbeat failure without a fresh read or changed renewal policy',async t=>{
 const f=await georgiaEntryFixture(t,{bootstrap:false,generations:0});let heartbeat,manager;
 const originalInterval=globalThis.setInterval;
 try{
  globalThis.setInterval=(callback,delay)=>{assert.equal(delay,60000);heartbeat=callback;return {unref(){}};};
  manager=await createParserMarketLeaseManager({market:'georgia',storage:f.storage,
   owner:{runId:'77',attempt:'1',revision:f.environment.GITHUB_SHA}});
 }finally{globalThis.setInterval=originalInterval;}
 const originalRead=f.storage.read;let reads=0;
 try{
  assert.equal(manager.failure,null);f.storage.read=async()=>{reads++;throw Error('synthetic-secret-never-print');};
  heartbeat();await manager.run(async()=>{});
  const failure=manager.failure;assert.equal(failure?.message,'parser_state_read_failed');const observed=reads;
  assert.equal(manager.failure,failure);assert.equal(reads,observed);
  await assert.rejects(manager.assertAuthority(),error=>error===failure);assert.equal(reads,observed);
 }finally{f.storage.read=originalRead;await manager.close();}
});

test('a sealed source failure keeps the cycle lease result and a bounded diagnostic without publishing',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();
 const before=(await f.state.read('accepted')).sha256,progress=[];
 const original=Error('georgia_autopapa_html_empty_listing_unproven');
 const sealed=Object.freeze({sourceRequests:1450,sshSessions:1,providerSessions:1,cycleLeaseChecks:4355,
  hostCleanupConfirmed:true,secret:'synthetic-private-do-not-print'});
 Object.defineProperty(original,'report',{value:sealed,enumerable:true});
 const capture=async({onProgress})=>{
  await onProgress({phase:'georgia_source_progress',sourceId:'autopapa_georgia_open',pageNumber:1450,
   sequence:1450,httpStatus:200,attemptNumber:1,retry:{allowed:false,delayMs:null,reason:'unrecognized_success_body'},
   request:'synthetic-private-do-not-print',failure:original.message});
  throw original;
 };
 const report=await run(f,{capture,onProgress:async row=>progress.push(row)});
 assert.equal(report.completed,false);assert.equal(report.published,false);
 assert.equal(report.errorCode,original.message);assert.equal(original.report,sealed);
 assert.equal(report.leaseReleased,true);assert.equal((await f.state.read('lease')).value.status,'released');
 assert.equal((await f.state.read('accepted')).sha256,before);
 assert.equal(report.sourceRequests,1450);assert.equal(report.sourceLeaseChecks,4355);
 assert.equal(report.officialFxRequests+report.preparedGenerations,0);
 assert.deepEqual(progress.find(row=>row.sequence===1450),{phase:'georgia_source_progress',sourceId:'autopapa_georgia_open',
  pageNumber:1450,sequence:1450,httpStatus:200,attemptNumber:1,retryReason:'unrecognized_success_body'});
 assert.doesNotMatch(output(report,progress),/synthetic-private-do-not-print/);
});

test('an unrecognized source response cannot print provider text, non-HTTP integers or invented attempt counts',async()=>{
 const {georgiaCycleProgress}=await import('../scripts/catalog-next/georgia-cycle-entry.mjs');
 assert.deepEqual(georgiaCycleProgress({phase:'georgia_source_progress',sequence:3,attemptNumber:555,httpStatus:999,
  failure:'georgia_private_untrusted',retry:{allowed:false,delayMs:null,reason:'leak_private_text'}}),
  {phase:'georgia_source_progress',sequence:3});
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {runGeorgiaHostCapture,createGeorgiaHostRegFetch,GeorgiaHostWorkerAuthority} from '../scripts/catalog-next/georgia-complete-source-host-worker.mjs';
import {GEORGIA_HOST_CYCLE_PROFILE as CYCLE,georgiaHostHash as hash} from '../scripts/catalog-next/georgia-complete-source-host-contract.mjs';
import {GEORGIA_HOST_CYCLE_LEASE_PROTOCOL,GEORGIA_HOST_LEASE_KEY as KEY,validateGeorgiaHostCycleLease,createGeorgiaHostCycleLeaseGuard}
 from '../scripts/catalog-next/georgia-complete-source-host-lease.mjs';
import {collectGeorgiaCompleteSourceOnHost} from '../scripts/catalog-next/georgia-complete-source-host-controller.mjs';
import {hostCaptureFixture,bindingDigest,syntheticHostBinding} from './helpers/georgia-host-source-fixture.mjs';

function fixture({pages=1}={}){
 const f=hostCaptureFixture({pages}),model=parserMarketStateModel('georgia');
 Object.assign(f.binding,{workflow:CYCLE.workflow,job:CYCLE.job,operation:CYCLE.operation,
  invocation:{version:1,event:'schedule',sourceSha:f.binding.identity.revision,approvedSourceSha:f.binding.identity.revision,action:'cycle'}});
 f.packageSha256=bindingDigest(f.binding);f.args.packageSha256=f.packageSha256;
 f.held={version:1,kind:'georgia-lease-v1',market:'georgia',epoch:7,status:'held',owner:structuredClone(f.binding.identity),
  nonce:'fa'.repeat(16),expiresAt:new Date(f.time()+600000).toISOString()};
 f.pin={owner:structuredClone(f.held.owner),epoch:f.held.epoch,nonce:f.held.nonce};f.args.cycleLease=f.pin;
 f.setLease=value=>f.objects.set(KEY,model.bytes(value));f.setLease(f.held);
 f.args.nativeAuthority=async()=>{f.events.push({kind:'native'});return {checkedAt:f.args.now()};};
 return {...f,model};
}

test('cycle performs a fresh actual private lease ACL/body plus fresh controls for every native operation',async()=>{
 const f=fixture({pages:2}),r=await runGeorgiaHostCapture(f.args);
 assert.equal(r.passed,true,JSON.stringify(r));assert.equal(r.sourceRequests,4);
 assert.ok(r.cycleLeaseChecks>r.sourceRequests+r.storageCreateAttempts);
 assert.equal(r.cycleLeaseChecks,r.timing.nativeChecks.count);
 assert.equal(r.timing.reg.byOperation.leaseAcl.count,r.cycleLeaseChecks);assert.equal(r.timing.reg.byOperation.leaseBody.count,r.cycleLeaseChecks);
 for(const [index,row]of f.events.entries())if(row.kind==='source'||row.kind==='put'){
  const owner=f.events.findIndex(event=>event.kind==='owner'&&event.observation===row.authorityObservation);
  assert.ok(owner>=0&&owner<index);const preceding=f.events.slice(0,owner).filter(event=>['native','lease','owner'].includes(event.kind));
  assert.deepEqual(preceding.slice(-2).map(event=>event.kind),['native','lease']);
  const lease=f.events.lastIndexOf(preceding.at(-1));assert.ok(f.events.slice(0,lease).some(event=>event.kind==='acl'&&event.key===KEY));
 }
 assert.equal(f.events.some(row=>row.kind==='put'&&row.key===KEY),false);
 assert.doesNotMatch(JSON.stringify({report:r,progress:f.progress}),new RegExp(f.pin.nonce));
 assert.equal(JSON.stringify(f.binding).includes(f.pin.nonce),false);
});

test('same actual owner heartbeat renewal can change expiry and ETag without changing the stable private lease pin',async()=>{
 const f=fixture();f.hooks.afterSource=()=>{f.held={...f.held,expiresAt:new Date(Date.parse(f.held.expiresAt)+1000).toISOString()};f.setLease(f.held);};
 const r=await runGeorgiaHostCapture(f.args);assert.equal(r.passed,true,JSON.stringify(r));assert.equal(r.sourceRequests,2);
 assert.equal(r.cycleLeaseChecks,r.timing.nativeChecks.count);
});
test('renewal observed after the native ACK remains valid when runner time is ahead of the host clock',async()=>{
 const f=fixture(),checkedAt=new Date(f.time()+5000).toISOString();
 f.held={...f.held,expiresAt:new Date(Date.parse(checkedAt)+901000).toISOString()};f.setLease(f.held);
 const guard=createGeorgiaHostCycleLeaseGuard({binding:f.binding,cycleLease:f.pin,now:f.args.now,
  storage:{read:async()=>({found:true,data:f.objects.get(KEY),etag:'"renewed-after-ack"'})}});
 const finish=await guard.assertCurrent(checkedAt);assert.equal(finish(),true);assert.equal(guard.checks,1);
});

test('takeover, release, expiry, malformed or noncanonical lease stop before retaining the next source body',async t=>{
 const cases={epoch:f=>({...f.held,epoch:8}),nonce:f=>({...f.held,nonce:'a'.repeat(32)}),
  owner:f=>({...f.held,owner:{...f.held.owner,runId:'910'}}),released:f=>({...f.held,status:'released'}),
  expired:f=>({...f.held,expiresAt:new Date(f.time()-1).toISOString()}),extra:f=>({...f.held,unexpected:true}),corrupt:()=>null,noncanonical:f=>f.held};
 for(const [name,change]of Object.entries(cases))await t.test(name,async()=>{
  const f=fixture();f.hooks.afterSource=()=>{
   if(name==='corrupt')f.objects.set(KEY,Buffer.from('PRIVATE_BAD_LEASE'));
   else if(name==='noncanonical')f.objects.set(KEY,Buffer.from(JSON.stringify(change(f),null,2)));
   else f.setLease(change(f));
  };
  const r=await runGeorgiaHostCapture(f.args);assert.equal(r.passed,false);assert.equal(r.sourceRequests,1);
  assert.equal([...f.objects.keys()].some(key=>key.includes('/raw/')||key.includes('/response-receipts/')||key.endsWith('/collection.json')),false);
  assert.doesNotMatch(JSON.stringify(r),new RegExp(f.pin.nonce+'|PRIVATE_BAD_LEASE'));
 });
});

test('lease ACL/body uncertainty and owner change after raw readback cannot permit the next receipt mutation',async t=>{
 for(const mode of ['acl','body','after_raw'])await t.test(mode,async()=>{
  const f=fixture();let requested=false;
  f.hooks.afterSource=()=>{requested=true;};
  f.hooks.before=row=>{
   if(mode==='after_raw'&&row.key?.includes('/raw/')&&row.part==='body')f.setLease({...f.held,nonce:'e'.repeat(32)});
   if(requested&&row.key===KEY&&(mode==='acl'&&row.part==='acl'||mode==='body'&&row.part==='body'))
    return new Response('PRIVATE_UNVERIFIED_LEASE',{status:403});
  };
  const r=await runGeorgiaHostCapture(f.args);assert.equal(r.passed,false);assert.equal(r.sourceRequests,mode==='after_raw'?2:1);
  assert.equal([...f.objects.keys()].some(key=>key.includes('/response-receipts/')),false);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_UNVERIFIED_LEASE/);
 });
});

test('expiry is checked again after a delayed controls GET using max(host clock, fresh runner ACK)',async t=>{
 for(const mode of ['controls_delay','runner_ahead','host_ahead'])await t.test(mode,async()=>{
  const f=fixture();
  if(mode==='controls_delay')f.hooks.before=row=>{if(row.key==='catalog/operations/collection-controls-v1.json')f.advance(660000);};
  if(mode==='runner_ahead')f.args.nativeAuthority=async()=>({checkedAt:new Date(f.time()+660000).toISOString()});
  if(mode==='host_ahead')f.advance(660000);
  const r=await runGeorgiaHostCapture(f.args);assert.equal(r.passed,false);assert.equal(r.errorCode,'georgia_host_source_cycle_lease_expired');
  assert.equal(r.sourceRequests,0);assert.equal(r.storageCreateAttempts,0);assert.equal(r.cycleLeaseChecks,0);
 });
});

test('source-only profile rejects any private lease capability and executes zero lease reads',async()=>{
 const f=hostCaptureFixture({pages:1}),pin=fixture().pin;
 await assert.rejects(runGeorgiaHostCapture({...f.args,cycleLease:pin}),/cycle_lease_forbidden/);assert.equal(f.events.length,0);
 assert.throws(()=>createGeorgiaHostRegFetch({identity:f.binding.identity,binding:f.binding,cycleLease:pin}),/cycle_lease_forbidden/);
 const r=await runGeorgiaHostCapture(f.args);assert.equal(r.passed,true);assert.equal(r.cycleLeaseChecks,0);
 assert.equal(f.events.some(row=>row.key===KEY),false);assert.equal(r.timing.reg.byOperation.leaseAcl,undefined);
 assert.equal(r.timing.reg.byOperation.leaseBody,undefined);
});

test('cycle REG capability reads exactly one lease object and cannot write it or read another state document',async()=>{
 const f=fixture();let calls=0;
 assert.throws(()=>createGeorgiaHostRegFetch({identity:{...f.binding.identity,runId:'910'},binding:f.binding,cycleLease:f.pin}),/reg_identity/);
 const request=createGeorgiaHostRegFetch({identity:f.binding.identity,binding:f.binding,cycleLease:f.pin,fetcher:async()=>{calls++;return new Response('x');}});
 const prefix='https://s3.regru.cloud/avtocena-staging-8120751/migration-staging/full-20261011/';
 await request(prefix+KEY,{method:'GET',redirect:'error',headers:{}});await request(prefix+KEY+'?acl=',{method:'GET',redirect:'error',headers:{}});
 assert.equal(calls,2);const body=Buffer.from('x');
 await assert.rejects(request(prefix+KEY,{method:'PUT',redirect:'error',body,headers:{'if-none-match':'*','x-amz-acl':'private',
  'content-type':'application/octet-stream','x-amz-content-sha256':hash(body)}}),/reg_lease/);
 for(const key of [KEY.replace('/georgia/','/green/'),KEY.replace('lease.json','accepted.json'),KEY.replace('lease.json','intent.json')])
  await assert.rejects(request(prefix+key,{method:'GET',redirect:'error',headers:{}}),/reg_source/);
 assert.equal(calls,2);
});

test('fresh lease observation is consumed exactly once and an invalid lease latches without another read',async()=>{
 const f=fixture();let reads=0;
 const guard=createGeorgiaHostCycleLeaseGuard({binding:f.binding,cycleLease:f.pin,now:f.args.now,
  storage:{read:async()=>{reads++;return {found:true,data:f.objects.get(KEY),etag:'"lease"'};}}});
 const finish=await guard.assertCurrent(f.args.now());assert.equal(guard.checks,0);assert.equal(finish(),true);assert.equal(guard.checks,1);
 assert.throws(finish,/cycle_lease_consumed/);await assert.rejects(guard.assertCurrent(f.args.now()),/cycle_lease_consumed/);assert.equal(reads,1);
});

test('successful controller proof requires one lease check per actual nonce ACK and never returns the private descriptor',async()=>{
 const f=fixture(),value=await runGeorgiaHostCapture(f.args),sealed={binding:f.binding,packageSha256:f.packageSha256,supervisorSha256:'9'.repeat(64)};
 const args={root:process.cwd(),directory:'/explicit-offline-unused',identity:f.binding.identity,invocation:f.binding.invocation,profile:'cycle',
  privateKey:'OFFLINE_KEY',storageCredentials:f.args.credentials,cycleLease:f.pin,assertNativeAuthority:async()=>f.binding.invocation,
  sealPackage:async()=>sealed,runHost:async input=>{assert.deepEqual(input.cycleLease,f.pin);return {value,
   nativeChecks:value.timing.nativeChecks.count,cleanup:{workerExited:true,descendantsReaped:true,temporaryDirectoryRemoved:true}};}};
 const result=await collectGeorgiaCompleteSourceOnHost(args);assert.equal(result.cycleLeaseProtocol,GEORGIA_HOST_CYCLE_LEASE_PROTOCOL);
 assert.equal(result.cycleLeaseChecks,value.timing.nativeChecks.count);assert.equal(JSON.stringify(result).includes(f.pin.nonce),false);
 const bad={...value,cycleLeaseChecks:value.cycleLeaseChecks-1};
 await assert.rejects(collectGeorgiaCompleteSourceOnHost({...args,runHost:async()=>({value:bad,nativeChecks:bad.timing.nativeChecks.count,
  cleanup:{workerExited:true,descendantsReaped:true,temporaryDirectoryRemoved:true}})}),/complete_lease_checks/);
});

test('runner timestamp must arrive on the exact nonce ACK, never on a liveness grant',async()=>{
 let request;const binding=syntheticHostBinding();
 const authority=new GeorgiaHostWorkerAuthority({send:async row=>{request=row;},identity:binding.identity,packageSha256:'d'.repeat(64)});
 const waiting=authority.verify(null);await Promise.resolve();
 authority.receive({kind:'authority',sequence:request.sequence,nonce:request.nonce,identity:request.identity,packageSha256:request.packageSha256,
  allowed:true,checkedAt:'2026-12-06T03:00:00.000Z'});
 assert.deepEqual(await waiting,{checkedAt:'2026-12-06T03:00:00.000Z'});
});

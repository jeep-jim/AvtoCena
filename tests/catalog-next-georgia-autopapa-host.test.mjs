import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {runGeorgiaHostCapture,createGeorgiaHostRegFetch,openGeorgiaLocalProvider,GeorgiaHostWorkerAuthority}
 from '../scripts/catalog-next/georgia-complete-source-host-worker.mjs';
import {collectGeorgiaCompleteSourceOnHost,runGeorgiaAutoPapaSourceOnHost,georgiaAutoPapaReuseObservation}
 from '../scripts/catalog-next/georgia-complete-source-host-controller.mjs';
import {sealGeorgiaHostPackage} from '../scripts/catalog-next/georgia-complete-source-host-package.mjs';
import {GEORGIA_HOST_AUTOPAPA_PROFILE as PROFILE,GEORGIA_HOST_CYCLE_PROFILE as CYCLE,GEORGIA_HOST_SOURCE_IDS as IDS,validateGeorgiaHostBinding,validateGeorgiaHostComplete,
 georgiaHostHash as hash} from '../scripts/catalog-next/georgia-complete-source-host-contract.mjs';
import {GEORGIA_HOST_LEASE_KEY,validateGeorgiaHostCycleLease} from '../scripts/catalog-next/georgia-complete-source-host-lease.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {verifyAutoPapaSourceInvocation} from '../scripts/catalog-next/georgia-autopapa-source-entry.mjs';
import {parserSourceRoot,parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256,AUTOPAPA_PROVIDER_SCOPE_SHA256} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {AUTOPAPA_QUEUE_FULL_RETRY_POLICY} from '../scripts/catalog-next/georgia-provider-capture.mjs';
import {hostCaptureFixture,hostNativeFixture,syntheticAutoPapaHostBinding,syntheticAutoPapaCycleBinding,syntheticHostBinding,bindingDigest,runGeorgiaRealAutoPapaHostFixture} from './helpers/georgia-host-source-fixture.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';

function fixture(options){const f=hostCaptureFixture(options),binding=syntheticAutoPapaHostBinding();
 Object.assign(f.binding,binding);f.packageSha256=bindingDigest(f.binding);f.args.packageSha256=f.packageSha256;
 f.controls.sources[IDS[1]].enabled=false;return f;
}
function cycleFixture(){const f=fixture({pages:1});Object.assign(f.binding,syntheticAutoPapaCycleBinding());
 f.packageSha256=bindingDigest(f.binding);f.args.packageSha256=f.packageSha256;
 f.held={version:1,kind:'georgia-lease-v1',market:'georgia',epoch:7,status:'held',owner:structuredClone(f.binding.identity),
  nonce:'fa'.repeat(16),expiresAt:new Date(f.time()+900000).toISOString()};
 f.args.cycleLease={owner:structuredClone(f.held.owner),epoch:f.held.epoch,nonce:f.held.nonce};
 f.objects.set(GEORGIA_HOST_LEASE_KEY,parserMarketStateModel('georgia').bytes(f.held));
 f.args.nativeAuthority=async()=>{f.events.push({kind:'native'});return {checkedAt:f.args.now()};};return f;
}
const cleanup={workerExited:true,descendantsReaped:true,temporaryDirectoryRemoved:true};
function remoteArgs(f,value){return {root:process.cwd(),directory:'/explicit-offline-unused',identity:f.binding.identity,invocation:f.binding.invocation,
 profile:'autopapa-source',storageCredentials:f.args.credentials,privateKey:'EXPLICIT_OFFLINE_KEY',assertNativeAuthority:async()=>f.binding.invocation,
 sealPackage:async()=>({binding:f.binding,packageSha256:f.packageSha256,supervisorSha256:'9'.repeat(64)}),
 runHost:async()=>({value,cleanup,nativeChecks:value.timing.nativeChecks.count})};}

test('AutoPapa alone completes the real v2 raw/retry proof and full replay while MyAuto is disabled',async()=>{
 const f=fixture(),r=await runGeorgiaHostCapture(f.args),root=parserProviderSourceRoot('georgia',f.binding.identity,IDS[0]);
 assert.equal(r.passed,true,JSON.stringify(r));assert.equal(r.kind,'georgia-host-autopapa-source-result-v1');
 assert.equal(r.captureComplete,true);assert.equal(r.marketCoverageComplete,false);assert.equal(r.sourceCompleteness,false);
 assert.equal(r.publicationAuthority,false);assert.equal(r.withdrawalAuthority,false);assert.equal(r.deletionAuthority,false);
 assert.equal(r.sourceRequests,2);assert.equal(r.providerSessions,1);assert.equal(r.myautoRequests,0);assert.equal(r.cycleLeaseChecks,0);
 assert.equal(r.sourceCount,2);assert.equal(r.verifiedSourceObjects,6);assert.equal(r.capture.inventory.objectCount,6);
 assert.equal(r.capture.source.providers[1].status,'not_collected');assert.equal(r.capture.source.providers[1].sourceCount,null);
 assert.equal(r.capture.source.providers[0].paginationProof.scopeSha256,AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256);
 assert.deepEqual(r.capture.source.providers[0].paginationProof.retryPolicy,AUTOPAPA_QUEUE_FULL_RETRY_POLICY);
 assert.equal(r.timing.source[IDS[1]].count,0);assert.equal(r.timing.reg.byOperation.leaseAcl,undefined);
 assert.deepEqual(f.events.filter(row=>row.kind==='provider'||row.kind==='close').map(row=>[row.kind,row.sourceId]),[['provider',IDS[0]],['close',IDS[0]]]);
 assert.ok([...f.objects.keys()].every(key=>key.startsWith(root)));assert.equal(f.objects.has(parserSourceRoot('georgia',f.binding.identity)+'collection.json'),false);
 const collectionWrite=f.events.findIndex(row=>row.kind==='put'&&row.key===root+'collection.json');
 for(const key of [...f.objects.keys()].filter(key=>key.includes('/raw/'))){
  const firstPut=f.events.findIndex(row=>row.kind==='put'&&row.key===key),firstRead=f.events.findIndex((row,index)=>index>firstPut&&row.kind==='read'&&row.key===key);
  const receiptWrite=f.events.findIndex(row=>row.kind==='put'&&row.key===key.replace('/raw/','/response-receipts/').replace('.bin','.json'));
  assert.ok(firstPut<firstRead&&firstRead<receiptWrite);assert.ok(f.events.slice(firstPut+1,firstRead).some(row=>row.kind==='acl'&&row.key===key));
  assert.ok(f.events.slice(collectionWrite+1).some(row=>row.kind==='read'&&row.key===key),'terminal success replays every retained raw object');
 }
 assert.throws(()=>validateGeorgiaHostComplete(r.capture.source,r.capture.inventory,f.binding.identity),/complete_result/);
 assert.doesNotMatch(JSON.stringify(r),/OFFLINE_PRIVATE_KEY|offline-access|<article|sourceOfferId/);
});

test('AutoPapa transient503 retains its failed body and receipt, waits30s, then retries the same page under fresh guards',async()=>{
 const f=fixture(),open=f.args.openProvider,waits=[];let requests=0;
 f.args.openProvider=async args=>{const provider=await open(args);return {...provider,request:async(...args)=>{
  const normal=await provider.request(...args);return ++requests===1?new Response('Service unavailable',{status:503,headers:{'content-type':'text/plain'}}):normal;}};};
 const r=await runGeorgiaHostCapture({...f.args,pause:async ms=>{waits.push(ms);f.advance(ms);}});
 assert.equal(r.passed,true,JSON.stringify(r));assert.equal(r.pageCount,2);assert.equal(r.requestCount,3);assert.equal(r.verifiedSourceObjects,8);
 assert.deepEqual(f.events.filter(row=>row.kind==='source').map(row=>row.page),[1,1,2]);assert.deepEqual(waits,[30000,250]);
 const retry=f.progress.find(row=>row.httpStatus===503);assert.equal(retry.attemptNumber,1);assert.equal(retry.retry.allowed,true);
 assert.equal(retry.retry.delayMs,30000);assert.equal(f.progress.filter(row=>row.httpStatus===200)[0].attemptNumber,2);
 const root=r.sourceReference.sourceRoot,receipt=JSON.parse(f.objects.get(root+'response-receipts/autopapa-list/1.json'));
 assert.equal(receipt.response.httpStatus,503);assert.equal(receipt.raw.sha256,hash(f.objects.get(root+'raw/autopapa-list/1.bin')));
});

test('provider-only REG capability denies aggregate, MyAuto, other owner, state, generation, listing, deletion and control mutations',async()=>{
 const binding=syntheticAutoPapaHostBinding(),root=parserSourceRoot('georgia',binding.identity),own=parserProviderSourceRoot('georgia',binding.identity,IDS[0]);
 const prefix='https://s3.regru.cloud/avtocena-staging-8120751/migration-staging/full-20261011/';let calls=0;
 const get=createGeorgiaHostRegFetch({binding,identity:binding.identity,fetcher:async()=>{calls++;return new Response('private synthetic');}});
 const body=Buffer.from('x'),headers={'if-none-match':'*','x-amz-acl':'private','content-type':'application/octet-stream','x-amz-content-sha256':hash(body)};
 const denied=[root+'invocation.json',root+'collection.json',parserProviderSourceRoot('georgia',binding.identity,IDS[1])+'invocation.json',
  parserProviderSourceRoot('georgia',binding.identity,IDS[1])+'raw/myauto-list/1.bin',own+'raw/myauto-list/1.bin',
  root.replace('/909/','/910/')+'providers/'+IDS[0]+'/collection.json',root.replace('/source/','/generation/')+'manifest.json',
  'catalog/market-rebuild/v1/georgia/lease.json','catalog/market-rebuild/v1/georgia/accepted.json','catalog/market-rebuild/v1/georgia/intent.json'];
 for(const key of denied)for(const method of ['GET','PUT'])await assert.rejects(get(prefix+key,{method,redirect:'error',
  ...(method==='PUT'?{body,headers}:{headers:{}})}),/georgia_host_source_/);
 for(const [url,method]of [[prefix+own+'collection.json','DELETE'],['https://s3.regru.cloud/avtocena-staging-8120751?list-type=2','GET'],
  [prefix+'catalog/operations/collection-controls-v1.json','PUT']])await assert.rejects(get(url,{method,redirect:'error',headers,body}),/georgia_host_source_/);
 assert.equal(calls,0);await get(prefix+own+'raw/autopapa-list/1.bin',{method:'GET',headers:{},redirect:'error'});assert.equal(calls,1);
 assert.throws(()=>createGeorgiaHostRegFetch({binding,identity:binding.identity,cycleLease:{owner:binding.identity,epoch:1,nonce:'a'.repeat(32)}}),/cycle_lease_forbidden/);
});

test('MyAuto cannot obtain a native nonce or spawn even when its program bytes are otherwise known',async()=>{
 const binding=syntheticAutoPapaHostBinding();let sent=0,spawned=0;
 const authority=new GeorgiaHostWorkerAuthority({binding,identity:binding.identity,packageSha256:bindingDigest(binding),send:()=>sent++});
 await assert.rejects(authority.verify(IDS[1]),/native_sequence/);assert.equal(sent,0);
 await assert.rejects(openGeorgiaLocalProvider({binding,sourceId:IDS[1],spawnImpl:()=>spawned++}),/provider_scope/);assert.equal(spawned,0);
});

test('Georgia or AutoPapa switch off stops before the first source GET; MyAuto off remains permitted',async t=>{
 for(const mode of ['market','source'])await t.test(mode,async()=>{const f=fixture();
  if(mode==='market')f.controls.markets.georgia.enabled=false;else f.controls.sources[IDS[0]].enabled=false;
  const r=await runGeorgiaHostCapture(f.args);assert.equal(r.passed,false);assert.equal(r.errorCode,'georgia_host_source_owner_disabled');
  assert.equal(r.sourceRequests,0);assert.equal(r.providerSessions,0);assert.equal(f.objects.size,0);
 });
});

test('each actual AutoPapa request and mutation is freshly guarded; revocation after GET or raw readback stops the next write',async t=>{
 for(const phase of ['response','raw','receipt','native'])await t.test(phase,async()=>{
  const f=fixture();let revoked=false,cut=-1;
  const revoke=()=>{if(!revoked){revoked=true;cut=f.events.length;if(phase!=='native')f.controls.sources[IDS[0]].enabled=false;}};
  if(phase==='response'||phase==='native')f.hooks.afterSource=revoke;
  else f.hooks.before=row=>{if(row.method==='GET'&&row.part==='body'&&row.key?.includes(phase==='raw'?'/raw/':'/response-receipts/'))revoke();};
  const native=f.args.nativeAuthority;if(phase==='native')f.args.nativeAuthority=async()=>{if(revoked)throw Error('readonly_invocation_head_mismatch');return native();};
  const r=await runGeorgiaHostCapture(f.args);assert.equal(r.passed,false);assert.equal(r.sourceRequests,1);assert.equal(r.marketCoverageComplete,false);
  assert.equal(f.events.slice(cut).some(row=>['source','put'].includes(row.kind)),false);assert.equal(r.capture,undefined);
  assert.equal([...f.objects.keys()].some(key=>key.endsWith('/collection.json')),false);assert.equal(f.events.filter(row=>row.kind==='close').length,1);
 });
});

test('privacy and a changed body during final full replay withhold a successful provider proof',async t=>{
 for(const mode of ['private_acl','final_raw','final_receipt'])await t.test(mode,async()=>{const f=fixture({pages:1});let reads=0;
  f.hooks.before=row=>{if(row.method==='GET'&&row.key?.includes(mode==='final_receipt'?'/response-receipts/':'/raw/')){
   if(mode==='private_acl'&&row.part==='acl')return new Response('not a private ACL');
   if(mode!=='private_acl'&&row.part==='body'&&++reads===2)return new Response('changed after collection',{headers:{etag:'"changed"'}});
  }};
  const r=await runGeorgiaHostCapture(f.args);assert.equal(r.passed,false);assert.equal(r.capture,undefined);assert.equal(r.marketCoverageComplete,false);
  assert.doesNotMatch(JSON.stringify(r),/changed after collection|not a private ACL/);
 });
});

test('an existing owner archive is never resumed or relabeled and refusal403 retains evidence without retry or collection',async()=>{
 const f=fixture({pages:1}),first=await runGeorgiaHostCapture(f.args);assert.equal(first.passed,true);
 const before=f.events.length,again=await runGeorgiaHostCapture(f.args);assert.equal(again.passed,false);
 assert.equal(again.errorCode,'georgia_provider_capture_capture_exists');assert.equal(again.sourceRequests,0);
 assert.equal(f.events.slice(before).some(row=>['source','put'].includes(row.kind)),false);
 const rejected=fixture({pages:1}),open=rejected.args.openProvider;
 rejected.args.openProvider=async args=>{const provider=await open(args);return {...provider,request:async(...args)=>{
  await provider.request(...args);return new Response('Access denied',{status:403,headers:{'content-type':'text/plain'}});}};};
 const denial=await runGeorgiaHostCapture(rejected.args);assert.equal(denial.passed,false);assert.equal(denial.sourceRequests,1);
 assert.equal(rejected.progress[0].retry.allowed,false);assert.equal(rejected.progress[0].retry.reason,'http_not_retryable');
 assert.equal([...rejected.objects.keys()].some(key=>key.includes('/raw/')),true);
 assert.equal([...rejected.objects.keys()].some(key=>key.includes('/response-receipts/')),true);
 assert.equal([...rejected.objects.keys()].some(key=>key.endsWith('/collection.json')),false);
});

test('controller validates exact provider proof and truthful one-SSH/one-provider accounting without market authority',async()=>{
 const f=fixture({pages:1}),value=await runGeorgiaHostCapture(f.args),args=remoteArgs(f,value),result=await collectGeorgiaCompleteSourceOnHost(args);
 assert.equal(result.sshSessions,1);assert.equal(result.providerSessions,1);assert.equal(result.providerRequests,1);assert.equal(result.hostCleanupConfirmed,true);
 assert.deepEqual(result.sourceRoots,[result.source.sourceRoot]);assert.deepEqual(Object.keys(result.providerProgramSha256),[IDS[0]]);
 for(const change of [r=>r.marketCoverageComplete=true,r=>r.myautoRequests=1,r=>r.providerSessions=2,r=>r.publicationAuthority=true,
  r=>r.capture.inventory.objectCount++,r=>r.capture.source.providers[1].status='captured_complete',
  r=>r.capture.source.providers[0].paginationProof.scopeSha256=AUTOPAPA_PROVIDER_SCOPE_SHA256,
  r=>r.capture.source.providers[0].paginationProof.retryPolicy.generic.delaysMs[0]=1]){
  const bad=structuredClone(value);change(bad);await assert.rejects(collectGeorgiaCompleteSourceOnHost({...args,
   runHost:async()=>({value:bad,cleanup,nativeChecks:value.timing.nativeChecks.count})}),/georgia_host_source_/);
 }
 await assert.rejects(collectGeorgiaCompleteSourceOnHost({...args,profile:'complete-source'}),/sealed_caller/);
});

test('actual marker/profile/code identity is separate from the approved controller and the package omits MyAuto program',async t=>{
 const f=await hostNativeFixture(t,{profile:'autopapa-source'}),sealed=await sealGeorgiaHostPackage({...f,profile:'autopapa-source'});
 assert.equal(sealed.binding.workflow,PROFILE.workflow);assert.equal(sealed.binding.job,'collect');assert.equal(sealed.binding.operation,PROFILE.operation);
 assert.notEqual(f.identity.revision,f.invocation.approvedSourceSha);assert.equal(f.identity.revision,f.invocation.sourceSha);
 assert.deepEqual(sealed.binding.files.map(row=>row.name),['node','worker.mjs','autopapa.py']);assert.equal(sealed.paths.length,3);
 assert.ok(sealed.sourceFiles.some(row=>row.path==='scripts/catalog-next/georgia-autopapa-source-entry.mjs'));
 assert.ok(sealed.sourceFiles.some(row=>row.path==='.github/workflows/catalog-next-georgia-autopapa-source.yml'));
 assert.equal(sealed.sourceFiles.some(row=>row.path==='scripts/catalog-next/georgia-myauto-source-host.py'),false);
 for(const patch of [{GITHUB_JOB:'cycle'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},
  {GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-complete-source.yml@refs/heads/main'}])
  assert.throws(()=>verifyAutoPapaSourceInvocation({root:f.root,environment:{...f.environment,...patch}}),/native|invocation/);
 const runtime=await import(pathToFileURL(sealed.paths[1]).href),capture=fixture({pages:1});
 const report=await runtime.runGeorgiaHostCapture({...capture.args,binding:sealed.binding,packageSha256:sealed.packageSha256});
 assert.equal(report.passed,true,JSON.stringify(report));assert.equal(report.marketCoverageComplete,false);assert.deepEqual(report.identity,f.identity);
 assert.equal(report.capture.source.providers[0].paginationProof.scopeSha256,AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256);
 assert.deepEqual(report.capture.source.providers[0].paginationProof.retryPolicy,AUTOPAPA_QUEUE_FULL_RETRY_POLICY);
 assert.ok(sealed.sourceFiles.some(row=>row.path==='scripts/catalog-next/georgia-provider-capture.mjs'));
 assert.ok(sealed.sourceFiles.some(row=>row.path==='scripts/catalog-next/georgia-autopapa-provider-source.mjs'));
});

test('AutoPapa package rejects mixed workflow/marker/operation bindings and additional executable files',()=>{
 const binding=syntheticAutoPapaHostBinding();assert.equal(validateGeorgiaHostBinding(binding),binding);
 for(const change of [b=>b.operation='collect-complete-georgia-saved-source-v1',b=>b.job='cycle',b=>b.invocation.markerPath='.github/market-runs/catalog-next-georgia-complete-source.json',
  b=>b.files.push({name:'myauto.py',bytes:1,sha256:'4'.repeat(64)}),b=>b.invocation.approvedSourceSha=b.identity.revision]){
  const bad=structuredClone(binding);change(bad);assert.throws(()=>validateGeorgiaHostBinding(bad),/georgia_host_source_/);
 }
});

test('AutoPapa cycle v2 binds only the existing cycle invocation, three files, exact mode and a mandatory owned lease',()=>{
 const binding=syntheticAutoPapaCycleBinding(),pin={owner:binding.identity,epoch:7,nonce:'fa'.repeat(16)};
 assert.equal(validateGeorgiaHostBinding(binding),binding);assert.deepEqual(validateGeorgiaHostCycleLease(binding,pin),pin);
 for(const event of ['schedule','workflow_dispatch','push']){
  const b=structuredClone(binding);b.invocation={version:1,event,sourceSha:b.identity.revision,approvedSourceSha:event==='push'?'a'.repeat(40):b.identity.revision,
   ...(event==='schedule'?{}:{markerPath:event==='push'?CYCLE.marker:null}),action:'cycle'};
  assert.equal(validateGeorgiaHostBinding(b),b);
 }
 for(const change of [b=>b.version=1,b=>b.version=3,b=>b.captureMode='full',b=>delete b.captureMode,
  b=>b.workflow=PROFILE.workflow,b=>b.job='collect',b=>b.operation=PROFILE.operation,b=>b.invocation.action='finalize',
  b=>b.invocation.approvedSourceSha='a'.repeat(40),b=>b.files=syntheticHostBinding().files]){
  const bad=structuredClone(binding);change(bad);assert.throws(()=>validateGeorgiaHostBinding(bad),/georgia_host_source_/);
 }
 for(const bad of [undefined,{...pin,owner:{...pin.owner,runId:'910'}},{...pin,epoch:0}])
  assert.throws(()=>validateGeorgiaHostCycleLease(binding,bad),/cycle_lease/);
});

test('AutoPapa cycle capability grants only the exact lease read and AutoPapa archive, with no MyAuto nonce or program',async()=>{
 const f=cycleFixture(),binding=f.binding,root=parserSourceRoot('georgia',binding.identity),own=parserProviderSourceRoot('georgia',binding.identity,IDS[0]);
 const prefix='https://s3.regru.cloud/avtocena-staging-8120751/migration-staging/full-20261011/';let calls=0,sent=0,spawned=0;
 const request=createGeorgiaHostRegFetch({binding,identity:binding.identity,cycleLease:f.args.cycleLease,fetcher:async()=>{calls++;return new Response('x');}});
 for(const key of [GEORGIA_HOST_LEASE_KEY,own+'raw/autopapa-list/1.bin'])await request(prefix+key,{method:'GET',headers:{},redirect:'error'});
 const body=Buffer.from('x'),headers={'if-none-match':'*','x-amz-acl':'private','content-type':'application/octet-stream','x-amz-content-sha256':hash(body)};
 for(const key of [root+'collection.json',root+'invocation.json',parserProviderSourceRoot('georgia',binding.identity,IDS[1])+'raw/myauto-list/1.bin',
  GEORGIA_HOST_LEASE_KEY.replace('lease.json','accepted.json'),GEORGIA_HOST_LEASE_KEY.replace('lease.json','intent.json')])
  for(const method of ['GET','PUT'])await assert.rejects(request(prefix+key,{method,headers,body:method==='PUT'?body:undefined,redirect:'error'}),/georgia_host_source_/);
 await assert.rejects(request(prefix+GEORGIA_HOST_LEASE_KEY,{method:'PUT',headers,body,redirect:'error'}),/reg_lease/);assert.equal(calls,2);
 const authority=new GeorgiaHostWorkerAuthority({binding,identity:binding.identity,packageSha256:f.packageSha256,send:()=>sent++});
 await assert.rejects(authority.verify(IDS[1]),/native_sequence/);assert.equal(sent,0);
 await assert.rejects(openGeorgiaLocalProvider({binding,sourceId:IDS[1],spawnImpl:()=>spawned++}),/provider_scope/);assert.equal(spawned,0);
});

test('AutoPapa cycle controller requires its sealed v2 mode and preserves provider-only proof plus one lease check per ACK',async()=>{
 const f=cycleFixture(),value=await runGeorgiaHostCapture(f.args),args={...remoteArgs(f,value),profile:'autopapa-cycle',cycleLease:f.args.cycleLease};
 assert.equal(value.passed,true,JSON.stringify(value));const result=await collectGeorgiaCompleteSourceOnHost(args);
 assert.equal(result.providerSessions,1);assert.deepEqual(Object.keys(result.providerProgramSha256),[IDS[0]]);
 assert.equal(result.source.marketCoverageComplete,false);assert.equal(result.source.sourceCompleteness,false);
 assert.equal(result.source.captureComplete,true);assert.deepEqual(result.sourceRoots,[result.source.sourceRoot]);
 assert.equal(result.cycleLeaseChecks,value.timing.nativeChecks.count);assert.ok(result.cycleLeaseChecks>0);
 assert.equal(JSON.stringify(result).includes(f.held.nonce),false);
 assert.throws(()=>validateGeorgiaHostComplete(result.source,result.inventory,f.binding.identity),/complete_result/);
 for(const patch of [{profile:'cycle'},{cycleLease:undefined}])await assert.rejects(collectGeorgiaCompleteSourceOnHost({...args,...patch}),/sealed_caller|cycle_lease_profile/);
 const full=syntheticHostBinding();Object.assign(full,{workflow:CYCLE.workflow,job:CYCLE.job,operation:CYCLE.operation,invocation:f.binding.invocation});
 await assert.rejects(collectGeorgiaCompleteSourceOnHost({...args,sealPackage:async()=>({binding:full}),runHost:()=>assert.fail('mixed full binding cannot start')}),/sealed_caller/);
 const bad={...value,cycleLeaseChecks:value.cycleLeaseChecks-1};
 await assert.rejects(collectGeorgiaCompleteSourceOnHost({...args,runHost:async()=>({value:bad,cleanup,nativeChecks:value.timing.nativeChecks.count})}),/complete_lease_checks/);
});

test('actual scheduled AutoPapa-only package seals v2 mode, cycle code and three executables without MyAuto program',async t=>{
 const f=await hostNativeFixture(t,{profile:'autopapa-cycle'}),sealed=await sealGeorgiaHostPackage({...f,profile:'autopapa-cycle'});
 assert.equal(sealed.binding.version,2);assert.equal(sealed.binding.captureMode,'autopapa-only-v1');assert.equal(sealed.binding.workflow,CYCLE.workflow);
 assert.equal(sealed.binding.job,'cycle');assert.equal(sealed.binding.invocation.event,'schedule');
 assert.deepEqual(sealed.binding.files.map(row=>row.name),['node','worker.mjs','autopapa.py']);assert.equal(sealed.paths.length,3);
 assert.ok(sealed.sourceFiles.some(row=>row.path==='scripts/catalog-next/georgia-cycle-entry.mjs'));
 assert.ok(sealed.sourceFiles.some(row=>row.path==='.github/workflows/catalog-next-georgia-cycle.yml'));
 assert.equal(sealed.sourceFiles.some(row=>row.path==='scripts/catalog-next/georgia-myauto-source-host.py'),false);
 const runtime=await import(pathToFileURL(sealed.paths[1]).href),capture=cycleFixture();
 capture.held.owner=structuredClone(f.identity);capture.args.cycleLease.owner=structuredClone(f.identity);
 capture.objects.set(GEORGIA_HOST_LEASE_KEY,parserMarketStateModel('georgia').bytes(capture.held));
 const report=await runtime.runGeorgiaHostCapture({...capture.args,binding:sealed.binding,packageSha256:sealed.packageSha256});
 assert.equal(report.passed,true,JSON.stringify(report));assert.equal(report.marketCoverageComplete,false);assert.equal(report.myautoRequests,0);
 assert.equal(report.providerSessions,1);assert.equal(report.cycleLeaseChecks,report.timing.nativeChecks.count);assert.ok(report.cycleLeaseChecks>0);
});

test('native provider entry checks only Georgia/AutoPapa at both boundaries and exposes age without granting adoption',async t=>{
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-autopapa-native-host-'));t.after(()=>fs.rm(temp,{recursive:true,force:true}));
 const f=fixture({pages:1}),value=await runGeorgiaHostCapture(f.args),result=await collectGeorgiaCompleteSourceOnHost(remoteArgs(f,value));let reads=0;
 const args={root:process.cwd(),environment:{GITHUB_RUN_ID:f.binding.identity.runId,GITHUB_RUN_ATTEMPT:'1',RUNNER_TEMP:temp},verifyInvocation:()=>f.binding.invocation,
  clock:()=>new Date(f.time()+1000).toISOString(),createControls:()=>({assertPrivateBucket:async()=>true,readControls:async()=>{reads++;return f.controls;}}),
  collect:async received=>{assert.equal(received.profile,'autopapa-source');return result;}};
 const report=await runGeorgiaAutoPapaSourceOnHost(args);assert.equal(report.passed,true,JSON.stringify(report));assert.equal(reads,2);
 assert.equal(report.captureComplete,true);assert.equal(report.marketCoverageComplete,false);assert.equal(report.sourceCompleteness,false);
 assert.equal(report.automaticAdoption,false);assert.equal(report.reuse.fullMarketPreparationAllowed,false);assert.equal(report.reuse.requiresCompleteMyAuto,true);
 assert.equal(report.reuse.reuseAgeLimitAt,new Date(Date.parse(report.sourceObservedAt)+48*3600000).toISOString());assert.equal(report.reuse.withinAgeWindow,true);
 reads=0;const disabled=await runGeorgiaAutoPapaSourceOnHost({...args,createControls:()=>({assertPrivateBucket:async()=>true,readControls:async()=>{
  if(++reads===2)f.controls.sources[IDS[0]].enabled=false;return f.controls;}})});
 assert.equal(disabled.passed,false);assert.equal(disabled.sshSessions,1);assert.equal(disabled.hostCleanupConfirmed,true);assert.equal(disabled.sourceReference,undefined);
});

test('native provider entry prevents packaging when its market/source or privacy is disabled and preserves actual failure counters',async t=>{
 for(const mode of ['owner','privacy'])await t.test(mode,async()=>{const f=fixture();if(mode==='owner')f.controls.sources[IDS[0]].enabled=false;
  const r=await runGeorgiaAutoPapaSourceOnHost({root:process.cwd(),environment:{GITHUB_RUN_ID:'909',GITHUB_RUN_ATTEMPT:'1'},verifyInvocation:()=>f.binding.invocation,
   createControls:()=>({assertPrivateBucket:async()=>{if(mode==='privacy')throw Error('parser_storage_bucket_acl');},readControls:async()=>f.controls}),
   collect:()=>assert.fail('startup denied before package or SSH')});assert.equal(r.passed,false);assert.equal(r.sshSessions,0);assert.equal(r.sourceRequests,0);
 });
 const f=fixture({pages:1});f.hooks.afterSource=()=>{f.controls.sources[IDS[0]].enabled=false;};const value=await runGeorgiaHostCapture(f.args);
 await assert.rejects(collectGeorgiaCompleteSourceOnHost(remoteArgs(f,value)),error=>{assert.equal(error.report.sshSessions,1);
  assert.equal(error.report.providerSessions,1);assert.equal(error.report.sourceRequests,1);assert.equal(error.report.hostCleanupConfirmed,true);return true;});
});

test('provider age is measured from the original observation, and48h never grants preparation or automatic adoption',()=>{
 const old='2026-12-01T01:00:00.000Z',at='2026-12-03T01:00:00.000Z',row=georgiaAutoPapaReuseObservation(old,at);
 assert.equal(row.ageMs,48*3600000);assert.equal(row.reuseAgeLimitAt,at);assert.equal(row.withinAgeWindow,false);
 assert.equal(row.automaticAdoption,false);assert.equal(row.fullMarketPreparationAllowed,false);assert.equal(row.requiresSeparateNativeReview,true);
 assert.throws(()=>georgiaAutoPapaReuseObservation(at,old),/reuse_clock/);
});

test('isolated exact-body hash fixture exercises patient host retries, full private replay and both long-wait stop boundaries',async t=>{
 // No private source body is committed or read by this test. The isolated
 // bundle changes exactly one hash literal, leaving production nonconfigurable.
 const body=Buffer.from('EXPLICIT OFFLINE HOST QUEUE FIXTURE'.padEnd(189,'.')),
  actualSha='f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4';
 const filename=path.resolve('scripts/catalog-next/georgia-provider-capture.mjs'),original=await fs.readFile(filename,'utf8');
 assert.equal(original.split(actualSha).length,2);assert.notEqual(hash(body),actualSha);
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-queue-host-offline-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 let substitutions=0;
 const built=await build({entryPoints:[path.resolve('scripts/catalog-next/georgia-complete-source-host-worker.mjs')],bundle:true,
  platform:'node',format:'esm',target:'node24',write:false,logLevel:'silent',plugins:[{name:'explicit-offline-queue-hash-only',setup(builder){
   builder.onLoad({filter:/georgia-provider-capture\.mjs$/},args=>{assert.equal(args.path,filename);substitutions++;
    return {contents:original.replace(actualSha,hash(body)),loader:'js',resolveDir:path.dirname(filename)};});
  }}]});
 assert.equal(substitutions,1);assert.equal(await fs.readFile(filename,'utf8'),original);
 const target=path.join(directory,'synthetic-host-hash-only.mjs');await fs.writeFile(target,built.outputFiles[0].contents,{mode:0o600});
 const runtime=await import(pathToFileURL(target).href);
 const queueFixture=()=>{const f=fixture({pages:1}),open=f.args.openProvider;
  f.args.openProvider=async args=>{const provider=await open(args);return {...provider,request:async(...requestArgs)=>{
   const normal=await provider.request(...requestArgs);return f.sourceCounts[IDS[0]]<=4?
    new Response(body,{status:503,headers:{'content-type':'text/html'}}):normal;}};};return f;};
 await t.test('fifth attempt succeeds and every retained response is fully replayed',async()=>{
  const f=queueFixture(),waits=[],r=await runtime.runGeorgiaHostCapture({...f.args,pause:async ms=>{waits.push(ms);f.advance(ms);}});
  assert.equal(r.passed,true,JSON.stringify(r));assert.equal(r.pageCount,1);assert.equal(r.requestCount,5);assert.equal(r.verifiedSourceObjects,12);
  assert.equal(r.sourceRequests,5);assert.equal(r.providerSessions,1);assert.equal(r.myautoRequests,0);assert.equal(r.marketCoverageComplete,false);
  assert.equal(r.publicationAuthority,false);assert.equal(r.cycleLeaseChecks,0);assert.deepEqual(waits,Array(34).fill(30000));
  assert.deepEqual(f.progress.filter(row=>row.httpStatus===503).map(row=>row.retry.delayMs),[30000,90000,300000,600000]);
  assert.ok(f.progress.filter(row=>row.httpStatus===503).every(row=>row.retry.reason==='bounded_exact_queue_full_retry'));
  assert.deepEqual(f.events.filter(row=>row.kind==='source').map(row=>row.page),[1,1,1,1,1]);
  assert.notEqual(r.capture.source.providers[0].paginationProof.scopeSha256,AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256);
  const root=r.sourceReference.sourceRoot,collectionAt=f.events.findIndex(row=>row.kind==='put'&&row.key===root+'collection.json');
  for(let sequence=1;sequence<=5;sequence++)for(const name of ['raw/autopapa-list/'+sequence+'.bin','response-receipts/autopapa-list/'+sequence+'.json']){
   const key=root+name;assert.ok(f.events.slice(collectionAt+1).some(row=>row.kind==='acl'&&row.key===key));
   assert.ok(f.events.slice(collectionAt+1).some(row=>row.kind==='read'&&row.key===key));
  }
  assert.doesNotMatch(JSON.stringify({report:r,progress:f.progress}),/EXPLICIT OFFLINE HOST|OFFLINE_PRIVATE_KEY|offline-access/);
 });
 for(const attempt of [3,4])for(const mode of ['owner','cancel'])await t.test(mode+'_during_wait_after_attempt'+attempt,async()=>{
  const f=queueFixture(),stop=new AbortController();let stoppedAt=null;
  const r=await runtime.runGeorgiaHostCapture({...f.args,signal:stop.signal,pause:async ms=>{f.advance(ms);
   if(f.sourceCounts[IDS[0]]===attempt){stoppedAt=f.events.length;if(mode==='owner')f.controls.sources[IDS[0]].enabled=false;else stop.abort();}}});
  assert.equal(r.passed,false);assert.equal(r.sourceRequests,attempt);assert.equal(r.marketCoverageComplete,false);assert.equal(r.capture,undefined);
  assert.ok(stoppedAt!==null);assert.equal(f.events.slice(stoppedAt).some(row=>['source','put'].includes(row.kind)),false);
  assert.equal([...f.objects.keys()].some(key=>key.endsWith('/collection.json')),false);
  assert.equal(f.events.filter(row=>row.kind==='close').length,1);
  assert.equal(r.errorCode,mode==='owner'?'georgia_host_source_owner_disabled':'georgia_host_source_cancelled');
 });
});

const REAL_QUEUE_FIXTURE=Buffer.from('EXPLICIT OFFLINE REAL TRANSPORT QUEUE FIXTURE'.padEnd(189,'.'));
const realQueue=options=>runGeorgiaRealAutoPapaHostFixture({queueBody:REAL_QUEUE_FIXTURE,substituteQueueHash:true,
 responses:[...Array.from({length:4},()=>({status:503})),{status:200,body:autoPapaHtml({last:1})}],...options});

test('default host provider executes five real framed Python request_page calls and fully replays their private raw/receipts',async()=>{
 const f=await realQueue(),r=f.report;assert.equal(r.passed,true,JSON.stringify(r));
 assert.equal(r.sourceRequests,5);assert.equal(r.requestCount,5);assert.equal(r.pageCount,1);assert.equal(r.verifiedSourceObjects,12);
 assert.deepEqual(f.httpEvents.map(row=>[row.pageNumber,row.httpStatus,row.monotonicSeconds]),[[1,503,0],[1,503,30],[1,503,120],[1,503,420],[1,200,1020]]);
 assert.deepEqual(f.pauses.map(row=>row.ms),Array(34).fill(30000));assert.equal(r.marketCoverageComplete,false);assert.equal(r.myautoRequests,0);
 assert.equal(f.spawned.length,1);assert.equal(f.spawned[0].closed,true);assert.equal(f.spawned[0].exitCode,0);
 assert.deepEqual(f.spawned[0].originalProfileArgs,['--retry-profile=autopapa-exact-queue-full-v1']);
 assert.deepEqual(f.spawned[0].executedProfileArgs,f.spawned[0].originalProfileArgs);assert.deepEqual(f.cleanupFallbacks,[]);
 assert.equal(f.fixture.policySubstitutions,1);assert.equal(f.fixture.pythonSubstitutions,1);
 const root=r.sourceReference.sourceRoot,collectionAt=f.events.findIndex(row=>row.kind==='put'&&row.key===root+'collection.json');
 for(let sequence=1;sequence<=5;sequence++)for(const tail of ['raw/autopapa-list/'+sequence+'.bin','response-receipts/autopapa-list/'+sequence+'.json']){
  assert.ok(f.events.slice(collectionAt+1).some(row=>row.kind==='acl'&&row.key===root+tail));
  assert.ok(f.events.slice(collectionAt+1).some(row=>row.kind==='read'&&row.key===root+tail));
 }
 assert.doesNotMatch(JSON.stringify(f),/EXPLICIT OFFLINE REAL TRANSPORT|OFFLINE_PRIVATE_KEY|bodyBase64/);
});

test('real transport queue exhaustion stops after five HTTP callbacks without a sixth GET or collection',async()=>{
 const f=await realQueue({responses:Array.from({length:5},()=>({status:503}))});
 assert.equal(f.report.passed,false);assert.equal(f.report.errorCode,'georgia_provider_capture_http_status');
 assert.equal(f.httpEvents.length,5);assert.equal(f.report.sourceRequests,5);assert.equal(f.objects.length,11);
 assert.equal(f.progress.at(-1).attemptNumber,5);assert.equal(f.progress.at(-1).retry.reason,'attempts_exhausted');
 assert.equal(f.objects.some(row=>row.key.endsWith('/collection.json')),false);assert.equal(f.spawned[0].exitCode,0);
});

test('real request_page preserves mixed generic/refusal frames on attempts4/5 and never permits another HTTP callback',async t=>{
 for(const attempt of [4,5])for(const [name,last]of [
  ['other503',{status:503,body:Buffer.from('different transient body')}],['wrong_mime',{status:503,contentType:'text/plain'}],
  ['502',{status:502}],['401',{status:401}],['403',{status:403}]])await t.test(name+'_attempt'+attempt,async()=>{
  const f=await realQueue({responses:[...Array.from({length:attempt-1},()=>({status:503})),last]});
  assert.equal(f.report.passed,false);assert.equal(f.report.errorCode,'georgia_provider_capture_http_status');
  assert.equal(f.httpEvents.length,attempt);assert.equal(f.report.sourceRequests,attempt);assert.equal(f.objects.length,1+2*attempt);
  assert.equal(f.progress.at(-1).attemptNumber,attempt);assert.equal(f.progress.at(-1).httpStatus,last.status);
  assert.equal(f.progress.at(-1).retry.allowed,false);assert.equal(f.objects.some(row=>row.key.endsWith('/collection.json')),false);
  assert.equal(f.spawned[0].exitCode,0);
 });
});

test('real Python monotonic gate rejects an early300/600-second retry before the next HTTP callback',async t=>{
 for(const attempt of [3,4])await t.test('after_attempt'+attempt,async()=>{
  const f=await realQueue({earlyPythonWaitAfterAttempt:attempt});
  assert.equal(f.report.passed,false);assert.equal(f.report.errorCode,'georgia_provider_capture_request_failed');
  assert.equal(f.httpEvents.length,attempt);assert.equal(f.report.sourceRequests,attempt+1);
  assert.equal(f.progress.at(-1).retry.reason,'transport_unverified');assert.equal(f.progress.at(-1).httpStatus,undefined);
  assert.equal(f.objects.some(row=>row.key.endsWith('/collection.json')),false);assert.ok(f.spawned[0].closed);assert.deepEqual(f.cleanupFallbacks,[]);
 });
});

test('real provider child is reaped on owner revocation or cancellation during both patient waits',async t=>{
 for(const attempt of [3,4])for(const kind of ['owner','cancel'])await t.test(kind+'_after_attempt'+attempt,async()=>{
  const f=await realQueue({stopDuringWait:{attempt,kind}});assert.equal(f.report.passed,false);assert.equal(f.httpEvents.length,attempt);
  assert.equal(f.report.sourceRequests,attempt);assert.equal(f.report.errorCode,kind==='owner'?'georgia_host_source_owner_disabled':'georgia_host_source_cancelled');
  assert.ok(f.stoppedAt!==null);assert.equal(f.events.slice(f.stoppedAt).some(row=>['source','put'].includes(row.kind)),false);
  assert.equal(f.objects.some(row=>row.key.endsWith('/collection.json')),false);assert.ok(f.spawned[0].closed);assert.deepEqual(f.cleanupFallbacks,[]);
 });
});

test('real child READY profile mismatch and unknown fixed flag stop before GET and require no fixture cleanup',async t=>{
 for(const handshakeOverride of ['legacy','unknown'])await t.test(handshakeOverride,async()=>{
  const f=await realQueue({handshakeOverride,responses:[{status:503}]});
  assert.equal(f.report.passed,false);assert.equal(f.report.sourceRequests,0);assert.equal(f.httpEvents.length,0);
  assert.equal(f.objects.length,2);assert.ok(f.objects.some(row=>row.key.endsWith('/invocation.json')));
  assert.ok(f.objects.some(row=>row.key.endsWith('/response-receipts/autopapa-list/1.json')));
  assert.equal(f.objects.some(row=>row.key.includes('/raw/')||row.key.endsWith('/collection.json')),false);
  assert.equal(f.progress.at(-1).retry.reason,'transport_unverified');assert.equal(f.progress.at(-1).httpStatus,undefined);
  assert.ok(f.spawned[0].closed);assert.deepEqual(f.cleanupFallbacks,[]);
  assert.equal(f.report.errorCode,'georgia_provider_capture_request_failed');
 });
});

test('actual complete/cycle callers use the aligned queue profile through five real Python GETs and full aggregate replay',async t=>{
 for(const callerProfile of ['complete-source','cycle'])await t.test(callerProfile,async()=>{
  const f=await realQueue({callerProfile}),r=f.report;assert.equal(r.passed,true,JSON.stringify(r));
  assert.equal(r.marketCoverageComplete,true);assert.equal(r.sourceCount,2);assert.equal(r.pageCount,2);
  assert.equal(r.sourceRequests,6);assert.equal(r.verifiedSourceObjects,18);
  const http=f.httpEvents.filter(row=>row.sourceId===IDS[0]);assert.equal(http.length,5);
  assert.deepEqual(http.map(row=>row.monotonicSeconds),[0,30,120,420,1020]);
  const auto=f.spawned.find(row=>row.sourceId===IDS[0]),myauto=f.spawned.find(row=>row.sourceId===IDS[1]);
  assert.deepEqual(auto.originalProfileArgs,['--retry-profile=autopapa-exact-queue-full-v1']);
  assert.deepEqual(auto.executedProfileArgs,auto.originalProfileArgs);assert.deepEqual(myauto.originalProfileArgs,[]);
  assert.equal(f.httpEvents.filter(row=>row.sourceId===IDS[1]).length,1);
  const invocation=f.providerInvocations.find(row=>row.sourceId===IDS[0]);
  assert.notEqual(invocation.scopeSha256,AUTOPAPA_PROVIDER_SCOPE_SHA256);
  assert.equal(invocation.retryPolicy.kind,AUTOPAPA_QUEUE_FULL_RETRY_POLICY.kind);
  assert.deepEqual(invocation.retryPolicy.generic,AUTOPAPA_QUEUE_FULL_RETRY_POLICY.generic);
  assert.equal(invocation.retryPolicy.exactBody.maximumAttemptsPerPage,5);
  const root=parserProviderSourceRoot('georgia',r.identity,IDS[0]),aggregate=parserSourceRoot('georgia',r.identity);
  const sealedAt=f.events.findIndex(row=>row.kind==='put'&&row.key===aggregate+'collection.json');assert.ok(sealedAt>0);
  for(let sequence=1;sequence<=5;sequence++)for(const tail of ['raw/autopapa-list/'+sequence+'.bin','response-receipts/autopapa-list/'+sequence+'.json']){
   assert.ok(f.events.slice(sealedAt+1).some(row=>row.kind==='acl'&&row.key===root+tail));
   assert.ok(f.events.slice(sealedAt+1).some(row=>row.kind==='read'&&row.key===root+tail));
  }
  assert.equal(f.leaseRenewals,callerProfile==='cycle'?1:0);
  assert.ok(f.spawned.every(row=>row.closed));assert.deepEqual(f.cleanupFallbacks,[]);
 });
});

test('actual AutoPapa-only cycle retries five times under its renewed lease and returns a replayed incomplete market proof',async()=>{
 const f=await realQueue({callerProfile:'autopapa-cycle'}),r=f.report;assert.equal(r.passed,true,JSON.stringify(r));
 assert.equal(r.captureComplete,true);assert.equal(r.marketCoverageComplete,false);assert.equal(r.sourceCompleteness,false);
 assert.equal(r.publicationAuthority,false);assert.equal(r.withdrawalAuthority,false);assert.equal(r.deletionAuthority,false);
 assert.equal(r.myautoRequests,0);assert.equal(r.providerSessions,1);assert.equal(r.sourceRequests,5);assert.equal(r.pageCount,1);assert.equal(r.sourceCount,1);
 assert.equal(r.verifiedSourceObjects,12);assert.equal(r.timing.source[IDS[1]].count,0);
 assert.deepEqual(f.httpEvents.map(row=>[row.sourceId,row.monotonicSeconds]),[0,30,120,420,1020].map(seconds=>[IDS[0],seconds]));
 assert.equal(f.spawned.length,1);assert.deepEqual(f.spawned[0].originalProfileArgs,['--retry-profile=autopapa-exact-queue-full-v1']);
 assert.equal(f.spawned[0].closed,true);assert.equal(f.spawned[0].exitCode,0);assert.deepEqual(f.cleanupFallbacks,[]);
 assert.equal(f.leaseRenewals,1);assert.ok(r.cycleLeaseChecks>0);assert.equal(r.cycleLeaseChecks,r.timing.nativeChecks.count);
 assert.equal(r.timing.reg.byOperation.leaseBody.count,r.cycleLeaseChecks);
 assert.equal(r.timing.reg.byOperation.leaseAcl.count,r.cycleLeaseChecks);
 const root=parserProviderSourceRoot('georgia',r.identity,IDS[0]),aggregate=parserSourceRoot('georgia',r.identity);
 assert.equal(f.objects.some(row=>row.key===aggregate+'collection.json'||row.key===aggregate+'invocation.json'),false);
 assert.ok(f.objects.every(row=>row.key===GEORGIA_HOST_LEASE_KEY||row.key.startsWith(root)));
 const sealedAt=f.events.findIndex(row=>row.kind==='put'&&row.key===root+'collection.json');assert.ok(sealedAt>0);
 for(let sequence=1;sequence<=5;sequence++)for(const tail of ['raw/autopapa-list/'+sequence+'.bin','response-receipts/autopapa-list/'+sequence+'.json']){
  assert.ok(f.events.slice(sealedAt+1).some(row=>row.kind==='acl'&&row.key===root+tail));
  assert.ok(f.events.slice(sealedAt+1).some(row=>row.kind==='read'&&row.key===root+tail));
 }
 assert.equal(f.events.some(row=>row.kind==='put'&&row.key===GEORGIA_HOST_LEASE_KEY),false);
 assert.throws(()=>validateGeorgiaHostComplete(r.capture.source,r.capture.inventory,r.identity),/complete_result/);
});

test('full/cycle queue handling keeps generic three attempts and stops refusal/challenge without publishing an aggregate',async t=>{
 const cases=[
  ['queue_exhausted',Array.from({length:5},()=>({status:503}))],
  ['generic503',Array.from({length:3},()=>({status:503,body:Buffer.from('temporary unavailable')}))],
  ['generic502',Array.from({length:3},()=>({status:502}))],
  ['401',[{status:401}]],['403',[{status:403}]],['challenge',[{status:503,body:Buffer.from('captcha')}]],
  ['mixed_fourth',[...Array.from({length:3},()=>({status:503})),{status:502}]],
 ];
 for(const callerProfile of ['complete-source','cycle','autopapa-cycle'])for(const [name,responses]of cases)await t.test(callerProfile+'_'+name,async()=>{
  const f=await realQueue({callerProfile,responses}),r=f.report;
  assert.equal(r.passed,false);assert.equal(r.errorCode,'georgia_provider_capture_http_status');
  assert.equal(f.httpEvents.filter(row=>row.sourceId===IDS[0]).length,responses.length);
  const root=parserProviderSourceRoot('georgia',r.identity,IDS[0]),aggregate=parserSourceRoot('georgia',r.identity);
  assert.equal(f.objects.some(row=>row.key===root+'collection.json'||row.key===aggregate+'collection.json'),false);
  const last=f.progress.filter(row=>row.sourceId===IDS[0]&&row.phase==='georgia_source_progress').at(-1);
  assert.equal(last.retry.allowed,false);assert.equal(last.attemptNumber,responses.length);
  assert.ok(f.spawned.every(row=>row.closed));assert.deepEqual(f.cleanupFallbacks,[]);
 });
});

test('full/cycle long waits preserve owner and cancellation boundaries before the next provider or immutable write',async t=>{
 for(const callerProfile of ['complete-source','cycle','autopapa-cycle'])for(const [attempt,kind]of [[3,'owner'],[4,'cancel']])await t.test(callerProfile+'_'+kind,async()=>{
  const f=await realQueue({callerProfile,stopDuringWait:{attempt,kind}}),r=f.report;
  assert.equal(r.passed,false);assert.equal(r.errorCode,kind==='owner'?'georgia_host_source_owner_disabled':'georgia_host_source_cancelled');
  assert.equal(f.httpEvents.filter(row=>row.sourceId===IDS[0]).length,attempt);assert.ok(f.stoppedAt!==null);
  assert.equal(f.events.slice(f.stoppedAt).some(row=>['source','put'].includes(row.kind)),false);
  const aggregate=parserSourceRoot('georgia',r.identity);assert.equal(f.objects.some(row=>row.key===aggregate+'collection.json'),false);
  assert.ok(f.spawned.every(row=>row.closed));assert.deepEqual(f.cleanupFallbacks,[]);
 });
});

test('scheduled retry does not outlive an expired lease when the separate runner stops renewing it',async t=>{
 for(const callerProfile of ['cycle','autopapa-cycle'])await t.test(callerProfile,async()=>{
 const f=await realQueue({callerProfile,cycleLeaseRenewal:false}),r=f.report;
 assert.equal(r.passed,false);assert.equal(r.errorCode,'georgia_host_source_cycle_lease_expired');
 assert.equal(f.httpEvents.filter(row=>row.sourceId===IDS[0]).length,4);assert.equal(f.leaseRenewals,0);
 assert.equal(f.objects.some(row=>row.key===parserSourceRoot('georgia',r.identity)+'collection.json'),false);
 assert.ok(f.spawned.every(row=>row.closed));assert.deepEqual(f.cleanupFallbacks,[]);
 });
});

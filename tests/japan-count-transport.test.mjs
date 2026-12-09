import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {gzipSync} from 'node:zlib';
import {fixture,prepared,encrypted,PASSWORD,CONFIG,QUOTA} from './helpers/count-transport-fixture.mjs';
import {PROFILE} from '../scripts/catalog-next/japan-count-transport-package.mjs';
import {fixedCountRuntimeProgram,boundFixedRuntimeReport} from '../scripts/catalog-next/japan-count-transport-runtime.mjs';

test('exact native graph isolates two reviewed files and includes no atomic compiler or query-cache reader',()=>{
 assert.equal(prepared.audit.nativeSha,PROFILE.acceptedServingRuntime);
 assert.equal(prepared.manifest.filter(row=>row.origin==='reviewed-isolated-extension').length,2);
 assert(!prepared.manifest.some(row=>/ajes-atomic-|ajes-query-cache|ajes-runtime|ajes-source-details/.test(row.file)));
 for(const name of ['data.ts','catalog/ajes-settings.ts','catalog/collection-controls.ts','catalog/ajes-quota.ts','catalog/ajes-routing.ts','catalog/ajes-query.ts'])
  assert(prepared.manifest.some(row=>row.file==='apps/web/lib/'+name&&row.origin==='exact-native-git'));
 assert.equal(prepared.audit.providerRequests,0);assert.equal(prepared.audit.credentialReads,0);
});
test('one ordinary GET then one POST have native fresh receipts and two quota CAS reservations',async()=>{
 const f=fixture();try{
  const r=f.validate(await f.run());assert.equal(r.completed,true);assert.equal(r.postTransportObserved,true);
  assert.equal(r.awdCountEstablished,false);assert.equal(r.productionCapabilityActivated,false);assert.equal(r.ordinaryTotalsEqual,true);
  assert.equal(r.query.querySha256,PROFILE.ordinaryQuerySha256);assert.equal(r.endpointId,'aj_endpoint_2');
  assert.deepEqual(r.steps.map(s=>[s.method,s.started,s.attempted,s.valid,s.ordinaryTotal]),[['GET',true,true,true,101],['POST',true,true,true,101]]);
  assert.equal(r.counters.providerRequests,2);assert.equal(r.counters.providerGetRequests,1);assert.equal(r.counters.providerPostRequests,1);
  assert.equal(r.counters.usageReservationCalls,2);assert.equal(r.counters.usageCasAttempts,2);assert.equal(r.counters.usageCasConfirmed,2);
  const calls=f.calls.filter(row=>row.url.protocol==='http:');assert.deepEqual(calls.map(row=>row.method),['GET','POST']);
  assert.equal(calls[0].url.origin+calls[0].url.pathname,calls[1].url.origin+calls[1].url.pathname);
  for(const key of ['ip','json','code'])assert.equal(calls[0].url.searchParams.get(key),calls[1].url.searchParams.get(key));
  assert.equal(calls[0].url.searchParams.get('sql'),new URLSearchParams(calls[1].body).get('sql'));
  assert.equal(r.steps[0].requestBodyBytes,0);assert.equal(r.steps[1].requestBodyBytes,r.query.encodedSqlParameterBytes);
  assert(f.calls.filter(row=>row.method==='PUT').every(row=>row.url.pathname.endsWith(QUOTA)));
  assert.doesNotMatch(JSON.stringify(r),/SYNTHETIC|8\.8\.8\.8|https?:|encryptedPassword|select |count\(\*\)/);
  const before=f.calls.length,again=f.validate(await f.run());assert.equal(again.reason,'already_attempted');assert.equal(f.calls.length,before);
 }finally{f.clean();}
});
test('different ordinary totals do not turn valid POST transport into an AWD or snapshot claim',async()=>{
 const f=fixture({postTotal:102});try{const r=f.validate(await f.run());
  assert.equal(r.completed,true);assert.equal(r.postTransportObserved,true);assert.equal(r.ordinaryTotalsEqual,false);
  assert.equal(r.steps[0].ordinaryTotal,101);assert.equal(r.steps[1].ordinaryTotal,102);
  assert.equal(r.awdCountEstablished,false);assert.equal(Object.hasOwn(r,'exactTotal'),false);
 }finally{f.clean();}
});
test('every failed GET stops before a POST client, reservation or request exists',async()=>{
 const providers=[()=>new Response('bot2 SYNTHETIC'),()=>new Response('SYNTHETIC',{status:403}),
  ()=>new Response('SYNTHETIC',{status:301}),()=>Response.json({error:'Missing SQL query',PRIVATE:'SYNTHETIC'}),
  ()=>Response.json([]),()=>Response.json([{'count(*)':-1}]),()=>Response.json([{'count(*)':1},{'count(*)':2}]),
  ()=>new Response('SYNTHETIC'),()=>{throw new DOMException('SYNTHETIC','AbortError');}];
 for(const provider of providers){const f=fixture({provider});try{const r=f.validate(await f.run());
  assert.equal(r.completed,false);assert.equal(r.postTransportObserved,false);assert.equal(r.counters.providerRequests,1);
  assert.equal(r.counters.usageReservationCalls,1);assert.equal(r.steps[1].started,false);assert.equal(r.steps[1].attempted,false);
  assert.equal(f.calls.filter(row=>row.url.protocol==='http:').length,1);assert.doesNotMatch(JSON.stringify(r),/SYNTHETIC|PRIVATE/);
 }finally{f.clean();}}
});
test('failed POST exports a finite category from its own bounded decoded object without retry',async()=>{
 for(const [error,category]of [['query is empty','query_missing'],['HTTP method not allowed','method_unsupported'],
  ['Invalid API key','auth'],['Unknown SYNTHETIC','unclassified']]){
  const wire=gzipSync(JSON.stringify({error,PRIVATE:'SYNTHETIC 8.8.8.8'}));
  const f=fixture({provider:({method})=>method==='GET'?Response.json([{'count(*)':101}]):new Response(wire)});try{
   const r=f.validate(await f.run());assert.equal(r.steps[0].valid,true);assert.equal(r.steps[1].valid,false);
   assert.equal(r.steps[1].objectError.category,category);assert.deepEqual(r.steps[1].objectError.knownKeys,{error:true,message:false,code:false});
   assert.equal(r.steps[1].responseShape.rootKind,'object');assert.equal(r.steps[1].bodyBytesRead,wire.length);
   assert.equal(r.counters.providerRequests,2);assert.equal(r.counters.usageCasConfirmed,2);assert.equal(r.postTransportObserved,false);
   assert.equal(f.calls.filter(row=>row.url.protocol==='http:').length,2);assert.doesNotMatch(JSON.stringify(r),/SYNTHETIC|PRIVATE|8\.8\.8\.8/);
  }finally{f.clean();}
 }
});
test('native quota conflicts retry only CAS; no provider request follows exhausted reservation',async()=>{
 for(const conflicts of [1,8]){const f=fixture({quotaConflicts:conflicts});try{const r=f.validate(await f.run());
  assert.equal(r.counters.providerRequests,conflicts===1?2:0);assert.equal(r.counters.usageCasAttempts,conflicts===1?3:8);
  assert.equal(r.counters.usageReservationCalls,conflicts===1?2:1);assert.equal(r.reason,conflicts===1?null:'quota_busy');
  assert.equal(r.steps[1].started,conflicts===1);
 }finally{f.clean();}}
});
test('changed native credentials between methods stop before the second reservation',async()=>{
 const f=fixture({rotatePassword:true});try{const r=f.validate(await f.run());
  assert.equal(r.reason,'configuration_changed');assert.equal(r.steps[0].valid,true);assert.equal(r.steps[1].started,true);
  assert.equal(r.steps[1].attempted,false);assert.equal(r.counters.usageReservationCalls,1);assert.equal(r.counters.providerRequests,1);
 }finally{f.clean();}
});
test('failed second quota reservation preserves the valid GET but cannot send POST',async()=>{
 const f=fixture({quotaConflictFrom:2});try{const r=f.validate(await f.run());
  assert.equal(r.steps[0].valid,true);assert.equal(r.steps[1].started,true);assert.equal(r.steps[1].attempted,false);
  assert.equal(r.counters.usageReservationCalls,2);assert.equal(r.counters.usageCasAttempts,9);assert.equal(r.counters.usageCasConfirmed,1);
  assert.equal(r.counters.providerRequests,1);assert.equal(r.reason,'quota_busy');assert.equal(r.postTransportObserved,false);
 }finally{f.clean();}
});
test('POST HTTP refusal or network abort stops after the second native attempt without fallback',async()=>{
 for(const [failure,reason]of [[()=>new Response('SYNTHETIC',{status:405}),'provider_http'],[()=>new Response('SYNTHETIC',{status:429}),'provider_http'],
  [()=>{throw new DOMException('SYNTHETIC','AbortError');},'request_failed']]){
  const f=fixture({provider:({method})=>method==='GET'?Response.json([{'count(*)':101}]):failure()});try{const r=f.validate(await f.run());
   assert.equal(r.steps[0].valid,true);assert.equal(r.steps[1].valid,false);assert.equal(r.counters.providerRequests,2);
   assert.equal(r.counters.usageReservationCalls,2);assert.equal(r.postTransportObserved,false);
   assert.equal(r.reason,reason);assert.doesNotMatch(JSON.stringify(r),/SYNTHETIC/);
  }finally{f.clean();}
 }
});
test('disabled source, bad native settings or wrong runtime stop before any supplier request',async()=>{
 for(const options of [{enabled:false},{config:{encryptedPassword:'bad'}},{environment:{AVTOCENA_RELEASE_SHA:'0'.repeat(40)}}]){
  const f=fixture(options);try{const r=f.validate(await f.run());assert.equal(r.completed,false);
   assert.equal(r.counters.providerRequests,0);assert.equal(r.counters.usageReservationCalls,0);assert.equal(r.steps[1].started,false);
  }finally{f.clean();}
 }
});
test('native response bounds remain active for both GET and POST',async()=>{
 for(const method of ['GET','POST']){const f=fixture({provider:request=>request.method===method?new Response('x'.repeat(2*1024*1024+1)):Response.json([{'count(*)':101}])});
  try{const r=f.validate(await f.run()),step=r.steps[method==='GET'?0:1];
   assert.equal(step.bodyBytesRead,2*1024*1024+1);assert.equal(step.bodyBytesExact,false);assert.equal(r.reason,'response_too_large');
   assert.equal(r.counters.providerRequests,method==='GET'?1:2);assert.equal(r.postTransportObserved,false);
  }finally{f.clean();}
 }
});
test('native seed fallback remains bounded and symlinked settings cannot trigger a supplier call',async()=>{
 const f=fixture({missingConfig:true,seed:encrypted(),expectedPassword:PASSWORD});try{const r=f.validate(await f.run());
  assert.equal(r.completed,true);assert.equal(r.counters.seedConfigReads,2);
 }finally{f.clean();}
 const g=fixture({missingConfig:true});try{
  const other=path.join(g.directory,'other.json');fs.writeFileSync(other,JSON.stringify(encrypted()));fs.symlinkSync(other,path.join(g.directory,'data',CONFIG));
  const r=g.validate(await g.run());assert.equal(r.reason,'scope_refused');assert.equal(r.counters.providerRequests,0);assert(r.counters.blockedFilesystemAttempts>0);
 }finally{g.clean();}
});
test('closed result rejects wrong method order, extra requests, hidden values, skipped GET and AWD claims',async()=>{
 const f=fixture();try{const r=f.validate(await f.run());
  for(const mutate of [v=>{v.sql='PRIVATE';},v=>{v.steps[0].method='POST';},v=>{v.steps[1].method='GET';},
   v=>{v.steps[0].valid=false;},v=>{v.counters.providerRequests=3;},v=>{v.counters.usageCasConfirmed=1;},
   v=>{v.steps[1].requestBodyBytes--;},v=>{v.endpointId='http://PRIVATE';},v=>{v.awdCountEstablished=true;},
   v=>{v.productionCapabilityActivated=true;},v=>{v.steps[1].ordinaryTotal='PRIVATE';},v=>{v.query.querySha256='0'.repeat(64);}]){
   const bad=structuredClone(r);mutate(bad);assert.throws(()=>f.validate(bad));
  }
 }finally{f.clean();}
});
test('process watchdog preserves unknown supplier and quota outcome without fabricated zeroes',()=>{
 const source='globalThis.fetch=()=>{throw Error("NO_NETWORK");};module.exports.runFixedCount=()=>new Promise(()=>{});';
 const program="const __transportCountSshPeer='8.8.8.8';const __transportCountProcessBudgetMs=1000;\n"+fixedCountRuntimeProgram(source);
 const child=spawnSync(process.execPath,['--no-addons','-'],{input:program,encoding:'utf8',timeout:4000,maxBuffer:16384,env:{PATH:process.env.PATH,NODE_NO_WARNINGS:'1'}});
 assert.equal(child.error,undefined);assert.equal(child.status,1);assert.equal(child.stderr,'');
 const r=boundFixedRuntimeReport(JSON.parse(child.stdout));assert.equal(r.reason,'process_deadline');assert.equal(r.providerRequests,null);assert.equal(r.usageWritesMayHaveOccurred,true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {fixture,prepared,encrypted,PASSWORD,CONFIG,QUOTA,REQUIRED,OPTIONAL,hash} from './helpers/atomic-count-fixture.mjs';
import {PROFILE} from '../scripts/catalog-next/japan-drive-atomic-count-package.mjs';
import {fixedCountRuntimeProgram,boundFixedRuntimeReport} from '../scripts/catalog-next/japan-drive-atomic-count-runtime.mjs';

test('compiler uses exact accepted native controls, settings, storage, index and cache reader without broad source runtime',()=>{
 assert.equal(prepared.audit.nativeSha,PROFILE.acceptedServingRuntime);
 for(const file of ['data.ts','catalog/ajes-settings.ts','catalog/collection-controls.ts','catalog/ajes-quota.ts','catalog/ajes-routing.ts',
  'encyclopedia/calculation-index.ts','catalog/ajes-query-cache.ts'])assert(prepared.manifest.some(row=>row.file==='apps/web/lib/'+file&&row.origin==='exact-native-git'));
 assert(!prepared.manifest.some(row=>/ajes-runtime|ajes-source-details/.test(row.file)));
 assert.equal(prepared.audit.providerRequests,0);assert.equal(prepared.audit.credentialReads,0);
 assert.equal(prepared.manifest.filter(row=>row.origin==='reviewed-isolated-extension').length,12);
});
test('one combined native read uses encrypted settings, real routing, quota CAS and stable before/after rules',async()=>{
 const f=fixture();try{
  const report=f.validate(await f.run());assert.equal(report.passed,true);assert.equal(report.exactTotal,37);
  assert.equal(report.counters.providerRequests,1);assert.equal(report.counters.providerPostRequests,1);
  assert.deepEqual(report.providerObservation,{endpointId:'aj_endpoint_2',objectError:null,errorEnvelope:null});
  assert.equal(report.counters.providerRequestBodyBytes,report.query.encodedSqlParameterBytes);
  assert.equal(report.counters.usageReservationCalls,1);
  assert.equal(report.counters.usageCasConfirmed,1);assert.equal(report.counters.editorialReads,2);
  assert.equal(report.counters.sourceCacheReads,1);assert.equal(report.counters.indexReads,3);
  assert.equal(report.capabilityEstablished,true);assert.equal(report.productionCapabilityActivated,false);
  assert.equal(report.physicalTableReferences,2);assert.equal(report.databaseRowsScanned,null);
  const provider=f.calls.filter(row=>row.url.protocol==='http:');assert.equal(provider.length,1);
  assert.equal(provider[0].url.origin,'http://78.46.90.228');assert.equal(provider[0].method,'POST');
  assert.equal(provider[0].url.searchParams.has('sql'),false);
  assert.equal(report.counters.requestLineBytes,Buffer.byteLength('POST '+provider[0].url.pathname+provider[0].url.search+' HTTP/1.1\r\n'));
  assert.equal(report.schemaObservations[0].pageSize,48);
  assert(f.calls.filter(row=>row.method==='PUT').every(row=>row.url.pathname.endsWith(QUOTA)));
  assert.doesNotMatch(JSON.stringify(report),/SYNTHETIC|8\.8\.8\.8|https?:|encryptedPassword|buckets|select |SYNTHETIC_LOT/);
  const before=f.calls.length,second=f.validate(await f.run());assert.equal(second.reason,'already_attempted');assert.equal(f.calls.length,before);
 }finally{f.clean();}
});
test('legacy 24 metadata uses the existing exact key after a missing 48 key and preserves provenance',async()=>{
 const f=fixture({only24:true,legacy:true});try{
  const r=f.validate(await f.run());assert.equal(r.passed,true);assert.equal(r.counters.sourceCacheReads,2);
  assert.deepEqual(r.schemaObservations.map(row=>row.pageSize),[48,24]);assert.equal(r.query.schemaCaseEvidence,'legacy-folded-contract-v1');
  assert.equal(r.query.sourceBodyTypeMode,'ambiguity-default');assert.equal(r.query.sourceVehicleCategoryMode,'ambiguity-default');
  assert.equal(r.schemaObservations[1].requiredPresence.BODY_TYPE,false);assert.equal(r.schemaObservations[1].nativeAdmissionObserved,true);
 }finally{f.clean();}
});
test('native575 settings use the actual standalone React18 fallback without a fabricated cache export',async()=>{
 const require=createRequire(import.meta.url),react=require('react');
 assert.equal(require('react/package.json').version,'18.3.1');assert.equal(typeof react.cache,'undefined');
 const production=spawnSync(process.execPath,['-e',"const r=require('react');process.stdout.write(JSON.stringify({version:require('react/package.json').version,cache:typeof r.cache}));"],
  {encoding:'utf8',timeout:5000,env:{PATH:process.env.PATH,NODE_ENV:'production'}});
 assert.equal(production.status,0);assert.equal(production.stderr,'');
 assert.deepEqual(JSON.parse(production.stdout),{version:'18.3.1',cache:'undefined'});
 const settings=prepared.manifest.find(row=>row.file==='apps/web/lib/catalog/ajes-settings.ts');
 assert.equal(settings.origin,'exact-native-git');
 const f=fixture();try{
  const report=f.validate(await f.run());assert.equal(report.passed,true);
  const configurationReads=()=>f.calls.filter(row=>row.url.pathname.endsWith('/'+CONFIG)&&row.method==='GET').length;
  const before=configurationReads();
  assert.equal(await f.api.ajesPassword(),PASSWORD);assert.equal(await f.api.ajesPassword(),PASSWORD);
  assert.equal(configurationReads()-before,2);
  assert.equal(f.calls.filter(row=>row.url.protocol==='http:').length,1);
 }finally{f.clean();}
});
test('missing, expired, collision, wrong-case and unsupported legacy metadata refuse before quota without a LIST fallback',async()=>{
 for(const options of [{missingSchema:true},{expiredSchema:true},{collidingCache:true},{fields:REQUIRED.map(v=>v.toLowerCase())},
  {legacy:true,noAdmittedItem:true},{legacy:true,fields:[...REQUIRED,...OPTIONAL]}]){
  const f=fixture(options);try{const r=f.validate(await f.run());assert.equal(r.completed,false);assert.equal(r.exactTotal,null);
   assert.equal(r.counters.providerRequests,0);assert.equal(r.counters.usageReservationCalls,0);assert(r.counters.sourceCacheReads<=2);
   assert.deepEqual(r.providerObservation,{endpointId:null,objectError:null,errorEnvelope:null});
   assert(['schema_unknown','scope_unavailable'].includes(r.reason),r.reason);assert(r.schemaObservations.length>0);
  }finally{f.clean();}
 }
});
test('actual oversized private rule compilation preserves size/hash metadata and refuses before quota without dropping rules',async()=>{
 const models=Object.fromEntries(Array.from({length:1500},(_,i)=>['synthetic:'+hash(String(i)).slice(0,24),
  [{year:2018,constraints:{},values:{grossVehicleWeightKg:4001}}]]));
 const f=fixture({models});try{const r=f.validate(await f.run());
  assert.equal(r.reason,'query_limit');assert.equal(r.exactTotal,null);assert.equal(r.counters.providerRequests,0);
  assert.equal(r.counters.usageReservationCalls,0);assert.equal(r.query.annualMassKeys,1500);
  assert(r.query.encodedSqlParameterBytes>32768);assert.equal(r.query.physicalTableReferences,2);
  assert.doesNotMatch(JSON.stringify(r),/synthetic:|grossVehicleWeightKg|select /);
 }finally{f.clean();}
});
test('disabled execution/source, missing private editorial and invalid settings stop without supplier request',async()=>{
 for(const options of [{permission:false},{enabled:false},{missingEditorial:true},{config:{encryptedPassword:'bad'}}]){
  const f=fixture(options);try{const r=f.validate(await f.run());assert.equal(r.completed,false);assert.equal(r.counters.providerRequests,0);
   if(options.permission===false){assert.equal(r.reason,'permission_pending');assert.equal(f.calls.length,0);}
   if(options.enabled===false)assert.equal(r.reason,'source_disabled');
   if(options.missingEditorial)assert.equal(r.reason,'editorial_missing');
  }finally{f.clean();}
 }
});
test('native quota conflicts retry only CAS, then make at most one provider call',async()=>{
 for(const conflicts of [1,8]){const f=fixture({quotaConflicts:conflicts});try{
  const r=f.validate(await f.run());assert.equal(r.counters.usageCasAttempts,conflicts===1?2:8);
  assert.equal(r.counters.providerRequests,conflicts===1?1:0);assert.equal(r.reason,conflicts===1?null:'quota_busy');
 }finally{f.clean();}}
});
test('native bounded seed selection remains compatible; a symlink cannot trigger a silent password fallback',async()=>{
 const f=fixture({missingConfig:true,seed:encrypted('SYNTHETIC_SEED_PASSWORD'),expectedPassword:'SYNTHETIC_SEED_PASSWORD'});try{
  const r=f.validate(await f.run());assert.equal(r.passed,true);assert.equal(r.counters.seedConfigReads,1);
 }finally{f.clean();}
 const g=fixture({missingConfig:true,environment:{AJES_API_PASSWORD:PASSWORD}});try{
  const other=path.join(g.directory,'other.json');fs.writeFileSync(other,JSON.stringify(encrypted()));
  fs.symlinkSync(other,path.join(g.directory,'data',CONFIG));const r=g.validate(await g.run());
  assert.equal(r.reason,'scope_refused');assert.equal(r.counters.providerRequests,0);assert(r.counters.blockedFilesystemAttempts>0);
 }finally{g.clean();}
});
test('unknown decisions, duplicate identities and false witnesses stay numeric evidence without an exact total',async()=>{
 for(const [change,reason]of [[{u:1,ud:1},'coverage_unknown'],[{di:99},'duplicate_identity'],[{wq:8},'witness_failed']]){
  const f=fixture({provider:({answer})=>Response.json(answer(change))});try{
   const r=f.validate(await f.run());assert.equal(r.completed,true);assert.equal(r.passed,false);assert.equal(r.exactTotal,null);
   assert.equal(r.reason,reason);assert.equal(r.counters.providerRequests,1);
  }finally{f.clean();}
 }
});
test('one strict TAG response traverses the native decoder, while mixed or extra columns do not establish a total',async()=>{
 for(const mode of ['tag','mixed','extra']){
  const f=fixture({provider:({answer})=>{
   const row=Object.fromEntries(Object.values(answer()[0]).map((v,i)=>['TAG'+i,typeof v==='number'?String(v):v]));
   if(mode==='mixed'){row.s=row.TAG0;delete row.TAG0;}if(mode==='extra')row.PRIVATE_COLUMN='SYNTHETIC';return Response.json([row]);
  }});try{const r=f.validate(await f.run());assert.equal(r.passed,mode==='tag');assert.equal(r.exactTotal,mode==='tag'?37:null);
   assert.equal(r.counters.providerRequests,1);assert.doesNotMatch(JSON.stringify(r),/PRIVATE_COLUMN|SYNTHETIC/);
  }finally{f.clean();}
 }
});
test('failed single response exports only finite shape metadata, including empty array/object/scalar/nonJSON',async()=>{
 for(const [body,classification]of [['[]','empty_array'],['{"PRIVATE_COLUMN":"SYNTHETIC"}','object'],['7','scalar'],['not-json SYNTHETIC','non_json']]){
  const f=fixture({provider:()=>new Response(body)});try{const r=f.validate(await f.run());assert.equal(r.exactTotal,null);
   assert.equal(r.counters.providerRequests,1);assert.equal(r.reason,'invalid_response');assert.equal(r.responseShape.classification,classification);
   if(classification==='empty_array')assert.equal(r.responseShape.rowCount,0);assert.doesNotMatch(JSON.stringify(r),/PRIVATE_COLUMN|SYNTHETIC/);
  }finally{f.clean();}
 }
});
test('actual empty aggregate can establish zero only with all 22 fields and witnesses',async()=>{
 const f=fixture({provider:({answer})=>Response.json(answer({s:0,m:0,u:0,vi:0,di:0,h:null}))});try{
  const r=f.validate(await f.run());assert.equal(r.passed,true);assert.equal(r.exactTotal,0);assert.equal(r.capabilityEstablished,true);
 }finally{f.clean();}
});
test('decoded provider objects export only finite wording categories, preserve failure, and make no second read',async()=>{
 const cases=[
  [{error:'Missing SQL query',code:400},'query_missing'],
  [{message:'query is empty'},'query_missing'],
  [{Error:'You have an error in your SQL syntax'},'sql_invalid'],
  [{error:true,message:'Invalid API key'},'auth'],
  [{CODE:'QUOTA_EXCEEDED'},'quota'],
  [{error:'IP address is blocked'},'visitor'],
  [{error:'HTTP method not allowed'},'method_unsupported'],
  [{error:'Internal server error'},'internal'],
  [{error:'Unknown SYNTHETIC_PRIVATE object',code:1234},'unclassified'],
  [{PRIVATE_COLUMN:'SYNTHETIC_PRIVATE'},'unclassified'],
  [{error:'Invalid API key',message:'query is empty'},'unclassified'],
  [{error:{message:'query is empty'}},'unclassified'],
  [{error:'query is empty',Error:'query is empty'},'unclassified'],
  [{error:'query is empty'+' SYNTHETIC_PRIVATE'.repeat(80)},'unclassified'],
  [{error:'query is not empty'},'unclassified'],
 ];
 for(const [value,category]of cases){
  const wire=gzipSync(JSON.stringify({...value,PRIVATE_COLUMN:'SYNTHETIC_PRIVATE 8.8.8.8'}));
  const f=fixture({provider:()=>new Response(wire)});try{
   const r=f.validate(await f.run());
   assert.equal(r.providerObservation.endpointId,'aj_endpoint_2');assert.equal(r.providerObservation.objectError.category,category);
   assert.deepEqual(Object.keys(r.providerObservation.objectError).sort(),['category','knownKeys']);
   const aliases=['error','Error','ERROR'].filter(key=>Object.hasOwn(value,key));
   const canSeal=aliases.length===1&&typeof value[aliases[0]]==='string'&&Buffer.byteLength(value[aliases[0]])<=256;
   if(canSeal){const envelope=r.providerObservation.errorEnvelope;
    assert.equal(envelope.algorithm,'RSA-OAEP-SHA256');
    assert.equal(envelope.keySha256,'7a8daa2a4f99976d60b9e0db31164f0852aa54e8edd1ca3922dbe3fb19544b9d');
    assert.match(envelope.ciphertext,/^[A-Za-z0-9+/]{512}$/);
   }else assert.equal(r.providerObservation.errorEnvelope,null);
   for(const key of ['error','message','code'])assert.equal(r.providerObservation.objectError.knownKeys[key],
    [key,key[0].toUpperCase()+key.slice(1),key.toUpperCase()].some(alias=>Object.hasOwn(value,alias)));
   assert.equal(r.responseShape.classification,'object');assert.equal(r.responseShape.code,'root_not_array');
   assert.equal(r.responseShape.wireBytes,wire.length);assert.equal(r.counters.providerBodyBytesRead,wire.length);
   assert.equal(r.reason,'invalid_response');assert.equal(r.completed,false);assert.equal(r.exactTotal,null);
   assert.equal(r.capabilityEstablished,false);assert.equal(r.productionCapabilityActivated,false);
   assert.equal(r.counters.providerRequests,1);assert.equal(r.counters.providerPostRequests,1);assert.equal(r.counters.usageReservationCalls,1);
   assert.equal(f.calls.filter(row=>row.url.protocol==='http:').length,1);
   assert.doesNotMatch(JSON.stringify(r),/SYNTHETIC_PRIVATE|PRIVATE_COLUMN|8\.8\.8\.8|Missing SQL query|Invalid API key/);
  }finally{f.clean();}
 }
});
test('index or editorial mutation after the single request removes exact evidence and never retries',async()=>{
 for(const options of [{mutateIndexAtProvider:true},{changedEditorial:true}]){const f=fixture(options);try{
  const r=f.validate(await f.run());assert.equal(r.completed,false);assert.equal(r.exactTotal,null);assert.equal(r.counters.providerRequests,1);
  assert(['index_changed','evidence_changed'].includes(r.reason),r.reason);
 }finally{f.clean();}}
});
test('provider refusal/HTTP failure/oversize stop once; no endpoint change, cache fallback or error-body export',async()=>{
 for(const provider of [()=>new Response('bot2 SYNTHETIC'),()=>new Response('SYNTHETIC',{status:403}),
  ()=>new Response('SYNTHETIC',{status:301}),()=>new Response('x'.repeat(2*1024*1024+1))]){
  const f=fixture({provider});try{const r=f.validate(await f.run());assert.equal(r.passed,false);assert.equal(r.exactTotal,null);
   assert.equal(r.counters.providerRequests,1);assert.equal(f.calls.filter(c=>c.url.protocol==='http:').length,1);
   assert.doesNotMatch(JSON.stringify(r),/SYNTHETIC/);
  }finally{f.clean();}
 }
});
test('oversized storage body is counted as bounded incomplete bytes and never reaches provider',async()=>{
 const f=fixture({controlBody:'x'.repeat(512*1024+1)});try{
  const r=f.validate(await f.run());assert.equal(r.reason,'scope_refused');assert.equal(r.counters.storageResponseBytes,512*1024+1);
  assert.equal(r.counters.storageResponseBytesExact,false);assert.equal(r.counters.providerRequests,0);
 }finally{f.clean();}
});
test('closed metadata validator rejects private fields and false success/provenance claims',async()=>{
 const f=fixture({legacy:true});try{const r=f.validate(await f.run());
  for(const change of [v=>{v.sql='SYNTHETIC';},v=>{v.query.private='SYNTHETIC';},v=>{v.schemaObservations[0].rawFields=[];},
   v=>{v.query.sourceBodyTypeMode='observed-column';},v=>{v.counters.usageCasConfirmed=0;},v=>{v.scopeStable=false;},
   v=>{v.aggregate.uncoveredTotal=1;},v=>{v.physicalTableReferences=0;},v=>{v.capabilityChecks.q=false;},v=>{v.counters.providerPostRequests=0;},
   v=>{v.counters.providerRequestBodyBytes--;}]){
   const bad=structuredClone(r);change(bad);assert.throws(()=>f.validate(bad));
  }
 }finally{f.clean();}
});
test('real Node watchdog exits an unresolved program with truthful unknown request/write outcome',()=>{
 const source='globalThis.fetch=()=>{throw Error("NO_NETWORK");};module.exports.runFixedCount=()=>new Promise(()=>{});';
 const program="const __atomicCountSshPeer='8.8.8.8';const __atomicCountProcessBudgetMs=1000;\n"+fixedCountRuntimeProgram(source);
 const child=spawnSync(process.execPath,['--no-addons','-'],{input:program,encoding:'utf8',timeout:4000,maxBuffer:16384,
  env:{PATH:process.env.PATH,NODE_NO_WARNINGS:'1'}});
 assert.equal(child.error,undefined);assert.equal(child.status,1);assert.equal(child.stderr,'');assert(child.stdout.endsWith('\n'));
 const value=boundFixedRuntimeReport(JSON.parse(child.stdout));assert.equal(value.reason,'process_deadline');
 assert.equal(value.providerRequests,null);assert.equal(value.usageWritesMayHaveOccurred,true);
});

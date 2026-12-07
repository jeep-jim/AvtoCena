import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createParserMarketRegStorage} from '../scripts/catalog-next/parser-market-reg-storage.mjs';
import {createGeorgiaFieldSourceRecovery,GEORGIA_FIELD_SOURCE_READ_MS,GEORGIA_FIELD_SOURCE_READ_ATTEMPTS}
 from '../scripts/catalog-next/georgia-field-source-read.mjs';

const aggregate='catalog/market-rebuild/v1/georgia/runs/11/1/source/';
const provider='catalog/market-rebuild/v1/georgia/runs/12/1/source/providers/autopapa_georgia_open/';
const key=provider+'raw/autopapa-list/1.bin',payload=Buffer.from('exact immutable source fixture');
const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
 YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
 YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret'};
const physical='/avtocena-staging-8120751/migration-staging/full-20261011/';
const acl=owner=>`<AccessControlPolicy><Owner><ID>${owner}</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>${owner}</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>`;
const timeout=()=>Object.assign(Error('parser_storage_transport'),{
 storageDiagnostic:Object.freeze({method:'GET',area:'source',attempts:3,transportCode:'TIMEOUT'})});

// Real REG request/read code, including the original three-attempt producer,
// ACL checks and signed GETs. Only the underlying HTTP responses and clock are
// local capabilities. No manufactured positive storage diagnostic is used.
async function actualReader(t,{phase='body',failures=3,permanentAfter,missing=false,authority}={}){
 let now=Date.parse('2026-12-07T09:00:00.000Z'),attempts=0,guards=0,lastSignal;
 const started=now,requests=[],innerPauses=[],outerPauses=[],reads=[],errors=[],events=[],progress=[];
 t.mock.method(AbortSignal,'timeout',ms=>{
  const controller=new AbortController();lastSignal={controller,ms};return controller.signal;
 });
 const storage=createParserMarketRegStorage({market:'georgia',environment,clock:()=>now,
  pause:async ms=>{innerPauses.push(ms);now+=ms;},fetcher:async(input,options)=>{
   const url=new URL(input),name=url.pathname.startsWith(physical)?url.pathname.slice(physical.length):null;
   requests.push({key:name,method:options.method,acl:url.searchParams.has('acl'),policy:url.searchParams.has('policy')});
   assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 /);
   if(name===null)return url.searchParams.has('acl')?new Response(acl('owner'))
    :new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
   assert.equal(name,key);events.push(url.searchParams.has('acl')?'acl':'body');
   if((phase==='acl')===url.searchParams.has('acl')){
    attempts++;
    if(attempts<=failures){now+=lastSignal.ms;lastSignal.controller.abort();throw Error('PRIVATE_TIMEOUT_DETAILS');}
    if(permanentAfter) return new Response('PRIVATE_ACCESS_ERROR',{status:403});
   }
   if(missing)return new Response('',{status:404});
   return url.searchParams.has('acl')?new Response(acl('owner')):new Response(payload,{headers:{etag:'"immutable"'}});
  }});
 await storage.assertPrivateBucket();
 const recovery=createGeorgiaFieldSourceRecovery({sourceRoots:[aggregate,provider],clock:()=>now,
  pause:async ms=>{events.push('pause:'+ms);outerPauses.push(ms);now+=ms;},
  assertAuthority:async()=>{events.push('guard');guards++;return authority?.({guards,advance:ms=>{now+=ms;}});},
  onProgress:async value=>progress.push(value),read:async(name,options)=>{
   events.push('read');reads.push({key:name,...options});
   try{return await storage.read(name,options);}catch(error){errors.push(error);throw error;}
  }});
 return {recovery,requests,innerPauses,outerPauses,reads,errors,events,progress,
  started,now:()=>now,attempts:()=>attempts,guards:()=>guards};
}

for(const phase of ['acl','body'])test('actual '+phase+' GET exhaustion recovers once after fresh authority and repeats private ACL',async t=>{
 const f=await actualReader(t,{phase}),result=await f.recovery.read(key);
 assert.equal(result.found,true);assert.deepEqual(result.data,payload);assert.equal(result.etag,'"immutable"');
 assert.equal(f.reads.length,2);assert.equal(f.attempts(),4);assert.equal(f.guards(),1);
 assert.deepEqual(f.innerPauses,[250,250]);assert.deepEqual(f.outerPauses,[1000]);
 assert.deepEqual(f.errors[0].storageDiagnostic,{method:'GET',area:'source',attempts:3,transportCode:'TIMEOUT'});
 assert.equal(f.errors[0].message,'parser_storage_transport');
 const retry=f.events.indexOf('pause:1000');assert.deepEqual(f.events.slice(retry,retry+4),['pause:1000','guard','read','acl']);
 assert(f.reads.every(row=>row.deadlineAt===f.started+240000));assert.equal(f.now()-f.started,61000);
 assert.deepEqual(f.recovery.getCounters(),{sourceReadRetries:1,sourceReadsRecovered:1});
 assert(f.requests.every(row=>row.method==='GET'));
 assert.deepEqual(f.progress.map(row=>row.phase),['georgia_field_source_read_retry','georgia_field_source_read_recovered']);
 assert.doesNotMatch(JSON.stringify(f.progress),/PRIVATE|https:|catalog\/|sourceRoot|secret/);
});

test('a second exhausted source batch has only one final continuation, a four-second pause and the same absolute deadline',async t=>{
 const f=await actualReader(t,{failures:6}),result=await f.recovery.read(key);
 assert.deepEqual(result.data,payload);assert.equal(f.reads.length,3);assert.equal(f.attempts(),7);
 assert.equal(f.guards(),2);assert.deepEqual(f.outerPauses,[1000,4000]);
 assert.equal(f.now()-f.started,125000);assert(f.reads.every(row=>row.deadlineAt===f.started+240000));
 assert.deepEqual(f.recovery.getCounters(),{sourceReadRetries:2,sourceReadsRecovered:1});
});

test('permanent timeout exhaustion rethrows the last actual producer error after exactly three reads and no mutation',async t=>{
 const f=await actualReader(t,{failures:9});
 await assert.rejects(f.recovery.read(key),error=>{
  assert.equal(error,f.errors.at(-1));assert.equal(error.message,'parser_storage_transport');
  assert.deepEqual(error.storageDiagnostic,{method:'GET',area:'source',attempts:3,transportCode:'TIMEOUT'});return true;
 });
 assert.equal(GEORGIA_FIELD_SOURCE_READ_ATTEMPTS,3);assert.equal(GEORGIA_FIELD_SOURCE_READ_MS,240000);
 assert.equal(f.reads.length,3);assert.equal(f.attempts(),9);assert.equal(f.guards(),2);
 assert.deepEqual(f.outerPauses,[1000,4000]);assert.equal(f.now()-f.started,185000);
 assert(f.reads.every(row=>row.deadlineAt===f.started+240000));assert(f.requests.every(row=>row.method==='GET'));
 assert.deepEqual(f.recovery.getCounters(),{sourceReadRetries:2,sourceReadsRecovered:0});
});

test('a later permanent ACL failure remains the actual error and never authorizes another batch',async t=>{
 const f=await actualReader(t,{phase:'acl',permanentAfter:true});
 await assert.rejects(f.recovery.read(key),error=>{
  assert.equal(error,f.errors.at(-1));assert.equal(error.message,'parser_storage_object_acl');
  assert.deepEqual(error.storageDiagnostic,{method:'GET',area:'source',attempts:1,httpStatus:403});return true;
 });
 assert.equal(f.reads.length,2);assert.equal(f.guards(),1);assert.deepEqual(f.outerPauses,[1000]);
 assert.deepEqual(f.recovery.getCounters(),{sourceReadRetries:1,sourceReadsRecovered:0});
});

test('missing objects are not retried or certified and repeated successful reads do not use a cache',async t=>{
 const missing=await actualReader(t,{failures:0,missing:true});
 assert.deepEqual(await missing.recovery.read(key),{found:false,etag:null,data:null});
 assert.equal(missing.reads.length,1);assert.deepEqual(missing.outerPauses,[]);
 assert.deepEqual(missing.recovery.getCounters(),{sourceReadRetries:0,sourceReadsRecovered:0});
 const found=await actualReader(t,{failures:0});
 await found.recovery.read(key);await found.recovery.read(key);
 assert.equal(found.reads.length,2);assert.equal(found.requests.filter(row=>row.key===key).length,4);
 assert.equal(found.guards(),0);assert.deepEqual(found.recovery.getCounters(),{sourceReadRetries:0,sourceReadsRecovered:0});
});

test('a caller deadline is forwarded unchanged and a shorter one-attempt timeout does not match the continuation policy',async t=>{
 const f=await actualReader(t);
 await assert.rejects(f.recovery.read(key,{deadlineAt:f.started+750}),error=>{
  assert.equal(error,f.errors[0]);assert.deepEqual(error.storageDiagnostic,{method:'GET',area:'source',attempts:1,transportCode:'TIMEOUT'});return true;
 });
 assert.equal(f.reads.length,1);assert.equal(f.reads[0].deadlineAt,f.started+750);assert.equal(f.now()-f.started,750);
 assert.deepEqual(f.outerPauses,[]);assert.equal(f.guards(),0);
});

function unit(overrides={}){
 let now=100000,reads=0,guards=0;const pauses=[],errors=[],events=[];
 const recovery=createGeorgiaFieldSourceRecovery({sourceRoots:[aggregate,provider],clock:()=>now,
  read:async()=>{reads++;const error=timeout();errors.push(error);throw error;},
  assertAuthority:async()=>{guards++;events.push('guard');},pause:async ms=>{events.push('pause');pauses.push(ms);now+=ms;},...overrides});
 return {recovery,errors,pauses,events,reads:()=>reads,guards:()=>guards,advance:ms=>{now+=ms;}};
}

test('changed authority after a pause prevents redispatch and preserves the authority failure',async()=>{
 const stopped=Error('georgia_field_native_owner_disabled');let active=true,reads=0;
 const f=unit({read:async()=>{reads++;throw timeout();},pause:async()=>{active=false;},
  assertAuthority:async()=>{assert.equal(active,false);throw stopped;}});
 await assert.rejects(f.recovery.read(key),error=>error===stopped);
 assert.equal(reads,1);assert.deepEqual(f.recovery.getCounters(),{sourceReadRetries:0,sourceReadsRecovered:0});
 const rejected=unit({assertAuthority:async()=>false});
 await assert.rejects(rejected.recovery.read(key),/georgia_field_source_read_authority/);assert.equal(rejected.reads(),1);
});

test('expired budgets around the pause, guard or returned bytes preserve the last storage failure',async t=>{
 for(const phase of ['pause','authority','returned-bytes'])await t.test(phase,async()=>{
  let now=1000,reads=0;const first=timeout();
  const recovery=createGeorgiaFieldSourceRecovery({sourceRoots:[aggregate,provider],clock:()=>now,
   pause:async ms=>{now+=phase==='pause'?240000:ms;},
   assertAuthority:async()=>{if(phase==='authority')now+=240000;},
   read:async(_,options)=>{assert.equal(options.deadlineAt,241000);reads++;
    if(reads===1)throw first;now=options.deadlineAt;return {found:true,data:payload,etag:'"late"'};}});
  await assert.rejects(recovery.read(key),error=>error===first);
  assert.equal(reads,phase==='returned-bytes'?2:1);
  assert.equal(recovery.getCounters().sourceReadsRecovered,0);
 });
 const short=unit();await assert.rejects(short.recovery.read(key,{deadlineAt:100500}),error=>error===short.errors[0]);
 assert.equal(short.reads(),1);assert.deepEqual(short.pauses,[]);
});

test('state, generation, controls, neighbours and unselected nested providers never reach the source read capability',async()=>{
 const f=unit({read:async()=>assert.fail('forbidden read')});
 for(const name of ['catalog/market-rebuild/v1/georgia/accepted.json','catalog/market-rebuild/v1/georgia/lease.json',
  'catalog/operations/collection-controls-v1.json','catalog/market-rebuild/v1/georgia/runs/11/1/generation/complete.json',
  key.replace('/georgia/','/green/'),aggregate+'providers/myauto_georgia_list/collection.json',
  aggregate+'providers/autopapa_georgia_open/collection.json',key.replace('/12/','/13/'),provider+'../collection.json'])
  await assert.rejects(f.recovery.read(name),/scope/);
 assert.deepEqual(f.recovery.getCounters(),{sourceReadRetries:0,sourceReadsRecovered:0});
 const roots=[aggregate,provider],seen=[];
 const bounded=createGeorgiaFieldSourceRecovery({sourceRoots:roots,read:async name=>{seen.push(name);return {found:false,data:null,etag:null};},assertAuthority:async()=>{}});
 roots[1]=aggregate+'providers/myauto_georgia_list/';
 for(const name of [aggregate+'collection.json',aggregate+'invocation.json',aggregate+'raw/retained-myauto/1.bin',key])await bounded.read(name);
 assert.equal(seen.length,4);await assert.rejects(bounded.read(roots[1]+'collection.json'),/scope/);
});

test('only the exact own typed three-attempt source timeout is retryable; other diagnostics retain their original failure',async t=>{
 for(const [name,code,change]of [
  ['unclassified','parser_storage_transport',{transportCode:'UNCLASSIFIED'}],
  ['other-transport','parser_storage_transport',{transportCode:'ECONNRESET'}],
  ['one-attempt','parser_storage_transport',{attempts:1}],['state','parser_storage_transport',{area:'storage'}],
  ['controls','parser_storage_transport',{area:'controls'}],['write','parser_storage_transport',{method:'PUT',attempts:1}],
  ['head','parser_storage_transport',{method:'HEAD'}],['deadline','parser_storage_deadline',{transportCode:'DEADLINE'}],
  ['ACL','parser_storage_object_acl',{}],['receipt-hash','georgia_provider_collection_hash',{}],
  ['raw-hash','georgia_provider_raw_hash',{}],['extra-field','parser_storage_transport',{url:'PRIVATE_CANARY'}],
 ])await t.test(name,async()=>{
  const error=timeout();error.message=code;error.storageDiagnostic={...error.storageDiagnostic,...change};
  let calls=0;const f=unit({read:async()=>{calls++;throw error;}});
  await assert.rejects(f.recovery.read(key),value=>value===error);
  assert.equal(calls,1);assert.equal(f.guards(),0);assert.deepEqual(f.pauses,[]);
 });
});

test('error or diagnostic accessors and proxy traps cannot grant a continuation',async t=>{
 for(const mode of ['message-getter','diagnostic-getter','diagnostic-proxy','error-proxy'])await t.test(mode,async()=>{
  let observations=0,calls=0;const observed=()=>{observations++;throw Error('PRIVATE_CANARY');};let error=timeout();
  if(mode==='message-getter')Object.defineProperty(error,'message',{get:observed});
  else if(mode==='diagnostic-getter')Object.defineProperty(error,'storageDiagnostic',{get:observed});
  else if(mode==='diagnostic-proxy')error.storageDiagnostic=new Proxy(error.storageDiagnostic,{get:observed,getPrototypeOf:observed,ownKeys:observed});
  else error=new Proxy(error,{get:observed,getPrototypeOf:observed,ownKeys:observed,getOwnPropertyDescriptor:observed});
  const f=unit({read:async()=>{calls++;throw error;}});
  let caught;try{await f.recovery.read(key);}catch(value){caught=value;}
  assert.equal(caught,error);assert.equal(calls,1);assert.equal(observations,0);assert.deepEqual(f.pauses,[]);
 });
});

test('the native field workflow verifies source recovery offline before credentials and remains marker-only',async()=>{
 const workflow=await fs.readFile(new URL('../.github/workflows/catalog-next-georgia-fields.yml',import.meta.url),'utf8');
 const testPosition=workflow.indexOf('tests/catalog-next-georgia-field-source-read.test.mjs');
 assert(testPosition>workflow.indexOf('Verify source replay, field derivation and private storage contracts offline'));
 assert(testPosition<workflow.indexOf('YC_OBJECT_STORAGE_ACCESS_KEY_ID:'));
 assert.match(workflow,/paths: \[\.github\/market-runs\/catalog-next-georgia-fields\.json\]/);
 const ci=await fs.readFile(new URL('../.github/workflows/ci.yml',import.meta.url),'utf8');
 assert(ci.includes('node --import tsx --test tests/catalog-next-*.test.mjs'));
});

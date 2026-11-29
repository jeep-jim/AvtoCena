import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {PROFILE,LIMIT,OBJECTS,createSuv62Reader,collectSuv62Reconstruction,validateSuv62Inputs,takeSuv62Credentials,checkedSuv62Bindings,inspectSuv62SavedPage,prepareSuv62Runtime} from '../scripts/catalog-next/reconstruct-japan-suv62.mjs';
const env={REGCLOUD_S3_ACCESS_KEY_ID:'synthetic_access_key',REGCLOUD_S3_SECRET_ACCESS_KEY:'synthetic_secret_0123456789'};
const now=Date.parse('2026-11-29T16:00:00Z');
const counters=()=>({objectGets:0,acceptedResponseBytes:0,decodedBytes:0});
const bindings = () => [{role:'powerList',querySha256:PROFILE.powerQuerySha256,cacheSha256:'1'.repeat(64),slot:17},
 {role:'plainList',querySha256:PROFILE.plainQuerySha256,cacheSha256:PROFILE.plainCacheSha256,slot:82}];
test('six reads have fixed runtime, index, directory and exact failed raw-query bindings',()=>{
 assert.equal(PROFILE.runtimeSha,'e4a435f81adbc80c685850be587fd684e1082372');
 assert.equal(PROFILE.runtimeTree,'785121def629bbde740971e047afd83495f1340e');
 assert.equal(PROFILE.failedRunId,'46284942532');
 assert.equal(PROFILE.powerQuerySha256,'5ecccf08f4189b1455e01a305e0a4d49e52bee058b8fdb2845ceef66a54f42a8');
 assert.equal(PROFILE.plainQuerySha256,'7f7b34136741cb10d915f31a7c897911d2cc043923aa38faa40a2af6c8bf7398');
 assert.equal(OBJECTS.length,6);assert.equal(LIMIT.objects,6);
 assert.deepEqual(OBJECTS.map(row=>row.role),['binding','index','editorial','directory','powerList','plainList']);
 assert.equal(OBJECTS[3].key,'catalog/partner-cache/ajes/queries/directories/completed-models-5.json');
 assert(OBJECTS.slice(3).every(row=>row.maxBytes===256*1024));
});
test('four fixed GETs precede exactly two hash-bound LIST slots, without retries or alternate reads',async()=>{
 const calls=[],count=counters();
 const read=createSuv62Reader({environment:env,now:()=>now,deadline:now+LIMIT.totalMs,counters:count,
  fetcher:async(url,init)=>{calls.push({url,init});return Response.json({fixture:calls.length});}});
 assert.throws(()=>read.bindSavedPages(bindings()),{code:'object_limit'});
 for(const row of OBJECTS.slice(0,4))await read(row.role);
 await assert.rejects(read('powerList'),{code:'object_limit'});
 assert.equal(calls.length,4);
 assert.throws(()=>read.bindSavedPages(bindings().map((row,i)=>i?row:{...row,querySha256:'0'.repeat(64)})),{code:'query_binding_mismatch'});
 read.bindSavedPages(bindings());
 assert.throws(()=>read.bindSavedPages(bindings()),{code:'object_limit'});
 await read('powerList');await read('plainList');
 await assert.rejects(read('powerList'),{code:'object_limit'});
 assert.equal(calls.length,6);assert.equal(count.objectGets,6);
 const keys=[...OBJECTS.slice(0,4).map(row=>row.key),'catalog/partner-cache/ajes/queries/17.json','catalog/partner-cache/ajes/queries/82.json'];
 for(const [i,{url,init}] of calls.entries()){
  assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(url.search,'');
  assert.equal(decodeURIComponent(url.pathname),'/avtocena-staging-8120751/migration-staging/full-20261011/'+keys[i]);
  assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.headers['accept-encoding'],'identity');
  assert.match(init.headers.authorization,/^AWS4-HMAC-SHA256 Credential=/);
 }
});

test('wrong role, missing credentials and non-success transport fail before any alternate read', async () => {
  let calls = 0;
  assert.throws(() => createSuv62Reader({environment: {}, deadline: now + LIMIT.totalMs, counters: counters()}), {code: 'configuration_unavailable'});
  const make = status => createSuv62Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: counters(),
    fetcher: async () => {calls++; return new Response('PRIVATE_BODY', {status});}});
  const ordered = make(200); await assert.rejects(ordered('editorial'), {code: 'object_limit'}); assert.equal(calls, 0);
  for (const status of [301, 403, 404, 500]) {
    const read = make(status); await assert.rejects(read('binding'), {code: status === 404 ? 'input_missing' : 'transport_unavailable'});
    await assert.rejects(read('binding'), {code: 'object_limit'});
  }
  assert.equal(calls, 4);
});

test('identity, still-compressed gzip and fetch-decoded gzip yield the same bounded JSON', async () => {
  const body = Buffer.from(JSON.stringify({value: 'fixture'})), zipped = gzipSync(body);
  for (const mode of ['identity', 'compressed', 'decoded']) {
    const raw = mode === 'compressed' ? zipped : body, count = counters();
    const headers = {'content-length': String(mode === 'decoded' ? zipped.length : raw.length),
      'content-encoding': mode === 'identity' ? 'identity' : 'gzip'};
    const read = createSuv62Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: count,
      fetcher: async () => new Response(raw, {headers})});
    assert.deepEqual(await read('binding'), {value: 'fixture'});
    assert.equal(count.decodedBytes, body.length); assert.equal(count.acceptedResponseBytes, raw.length);
  }
});

test('declared, streamed and gzip decoded caps reject oversized or malformed data', async () => {
  const cases = [
    {raw: '{}', headers: {'content-length': String(LIMIT.bindingBytes + 1)}, code: 'object_limit'},
    {raw: Buffer.alloc(LIMIT.bindingBytes + 1), headers: {}, code: 'object_limit'},
    {raw: gzipSync(Buffer.alloc(LIMIT.bindingBytes + 1, 32)), headers: {'content-encoding': 'gzip'}, code: 'body_invalid'},
    {raw: '{}', headers: {'content-length': '3'}, code: 'body_invalid'},
    {raw: '{}', headers: {'content-encoding': 'br'}, code: 'encoding_invalid'},
    {raw: Buffer.from([0xff, 0xfe]), headers: {}, code: 'body_invalid'},
    {raw: 'PRIVATE_NOT_JSON', headers: {}, code: 'body_invalid'},
  ];
  for (const item of cases) {
    const read = createSuv62Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: counters(),
      fetcher: async () => new Response(item.raw, {headers: item.headers})});
    await assert.rejects(read('binding'), {code: item.code});
  }
});

test('header and body stalls stop once at the unchanged thirty-second per-GET deadline', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  for (const stalledBody of [false, true]) {
    let calls = 0, signal;
    const read = createSuv62Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: counters(),
      fetcher: async (_url, init) => {calls++; signal = init.signal;
        return stalledBody ? new Response(new ReadableStream({pull: () => new Promise(() => {})})) : new Promise(() => {});
      }});
    const pending = read('binding'), rejected = assert.rejects(pending, {code: 'deadline'});
    await Promise.resolve(); await Promise.resolve(); t.mock.timers.tick(LIMIT.requestMs); await rejected;
    assert.equal(calls, 1); assert.equal(signal.aborted, true);
  }
});

const digest = value => createHash('sha256').update(value).digest('hex');
const savedAt = Date.parse('2026-11-29T18:00:00Z');
const savedValue = (observedAt = OBJECTS[4].expectedObservedAt) => ({schemaVersion:2,page:1,pageSize:24,
 observedAt,received:1,rejected:0,sourceFields:['ID','BODY_TYPE','PW','PRIVATE_DYNAMIC_COLUMN'],
 items:[{id:'PRIVATE_ID',make:'Toyota',model:'Fixture',year:2021,sourceBody:'crossover',images:['PRIVATE_IMAGE']}]});
const safe = value => assert.doesNotMatch(JSON.stringify(value), /PRIVATE|synthetic_secret|authorization|https?:\/\/|"sql"/);

test('saved source schema binds full cache hash and exact observed page, with at most three retained predecessors',()=>{
 const binding=checkedSuv62Bindings(bindings())[0], value=savedValue();
 const saved={hash:'9'.repeat(64),value:savedValue(),previous:[{hash:binding.cacheSha256,value}]};
 const result=inspectSuv62SavedPage(saved,binding,{expectedObservedAt:OBJECTS[4].expectedObservedAt,now:savedAt});
 assert.equal(result.report.status,'exact_observation');assert.equal(result.report.position,1);
 assert.equal(result.report.bodyTypePresent,true);assert.equal(result.report.itemCount,1);
 assert.deepEqual(result.fields,['BODY_TYPE','ID','PW']);assert.equal(result.report.unknownSourceFieldCount,1);
 assert.equal(result.candidateFacts[0].sourceBody,'crossover');safe(result.report);
 assert.equal(inspectSuv62SavedPage({...saved,previous:[]},binding,{now:savedAt}).report.status,'missing');
 assert.throws(()=>inspectSuv62SavedPage({...saved,previous:Array(4).fill(saved.previous[0])},binding,{now:savedAt}),{code:'saved_page_invalid'});
 assert.throws(()=>inspectSuv62SavedPage({hash:binding.cacheSha256,value,previous:saved.previous},binding,{now:savedAt}),{code:'saved_page_invalid'});
});

test('changed observations, expired pages and malformed schema never supply evidence to the original body plan',()=>{
 const binding=checkedSuv62Bindings(bindings())[0];
 for(const [patch,status] of [[{observedAt:'2026-11-29T17:00:00.000Z'},'observation_changed'],
  [{observedAt:'2026-11-01T17:00:00.000Z'},'expired'],[{page:2},'invalid'],[{pageSize:48},'invalid'],
  [{sourceFields:['INVALID FIELD PRIVATE']},'invalid'],[{received:2},'invalid']]){
  const result=inspectSuv62SavedPage({hash:binding.cacheSha256,value:{...savedValue(),...patch}},binding,
   {expectedObservedAt:OBJECTS[4].expectedObservedAt,now:savedAt});
  assert.equal(result.report.status,status);assert.equal(result.fields,undefined);assert.equal(result.candidateFacts,undefined);
  assert.equal(result.report.schemaUsable,false);safe(result.report);
 }
});

test('missing saved LIST objects remain missing and never trigger another slot or provider request',async()=>{
 const calls=[],count=counters();
 const read=createSuv62Reader({environment:env,now:()=>now,deadline:now+LIMIT.totalMs,counters:count,
  fetcher:async(url)=>{calls.push(String(url));return calls.length<=4?Response.json({fixture:true}):new Response('',{status:404});}});
 for(const row of OBJECTS.slice(0,4))await read(row.role);read.bindSavedPages(bindings());
 assert.equal(await read('powerList'),null);assert.equal(await read('plainList'),null);
 assert.equal(calls.length,6);await assert.rejects(read('plainList'),{code:'object_limit'});
});

test('plain cache slot is pinned and a raw hash cannot be substituted for the canonical cache hash',()=>{
 assert.equal(checkedSuv62Bindings(bindings())[1].key,'catalog/partner-cache/ajes/queries/82.json');
 assert.equal(parseInt(PROFILE.powerQuerySha256.slice(0,8),16)%128,8,'raw receipt slot alone is not storage authority');
 for(const mutation of [rows=>{rows[1].cacheSha256=PROFILE.plainQuerySha256;rows[1].slot=parseInt(PROFILE.plainQuerySha256.slice(0,8),16)%128;},
  rows=>{rows[0].slot=7;},rows=>{rows[0].key='catalog/manifest.json';},rows=>{rows.reverse();}]){
  const rows=bindings();mutation(rows);assert.throws(()=>checkedSuv62Bindings(rows),{code:'query_binding_mismatch'});
 }
});

test('the exact e4a pure compiler distinguishes actual body-schema coverage and emits only sampled counts',async t=>{
 const runtime=process.env.JAPAN_SUV62_TEST_RUNTIME??fileURLToPath(new URL('../.japan-suv62-runtime',import.meta.url));
 if(!await fs.stat(runtime).then(value=>value.isDirectory(),()=>false))return t.skip('fixed runtime checkout is installed by the dedicated diagnostic workflow');
 const compiler=await prepareSuv62Runtime(runtime,{now:()=>savedAt,deadline:savedAt+30000});
 const models={'toyota:fixture':[{year:2021,make:'Toyota',model:'Fixture',values:{powerHp:150,bodyType:'suv'},sources:{bodyType:{kind:'manual'}}}],
  'test:entity':[{year:2021,make:'T&EST',model:'Entity',values:{powerHp:150,bodyType:'suv'},sources:{bodyType:{kind:'manual'}}}]};
 const rows=[{make:'TOYOTA',model:'FIXTURE',total:24},{make:'T&EST',model:'ENTITY',total:24}],observedAt='2026-11-29T16:30:44.891Z',indexDigest=digest(JSON.stringify(models));
 const input={now:savedAt,index:{version:1,digest:indexDigest,models},editorial:{revision:'fixture',entries:{
  'ajes-stats-PRIVATE_ID':{market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:'PRIVATE_ID',status:'visible'}}},
  directory:{version:1,kind:'ajes-completed-model-directory-v1',policy:'japan-completed-model-directory-v1',
   queryHash:PROFILE.directoryCacheHash,observedAt,models:rows,pages:[{page:1,received:2,observedAt,
    modelsSha256:digest(JSON.stringify(rows)),queryHash:PROFILE.directorySqlSha256}]}};
 const first=compiler.compile(input);assert.equal(first.status,'compiled');
 assert.equal(first.savedPageBindings[1].querySha256,PROFILE.plainQuerySha256);
 assert.equal(first.savedPageBindings[1].cacheSha256,PROFILE.plainCacheSha256);assert.equal(first.savedPageBindings[1].slot,82);
 assert.notEqual(first.savedPageBindings[0].querySha256,first.savedPageBindings[0].cacheSha256);
 const profile={...PROFILE,indexDigest,powerQuerySha256:first.savedPageBindings[0].querySha256};
 const inputs={...input,binding:{version:1,release:PROFILE.bindingReleaseSha,digest:indexDigest,
  key:`knowledge/encyclopedia/calculation-indexes/${indexDigest}.json`}};
 const calls=[];let bound;
 const read=async role=>{calls.push(role);if(inputs[role])return inputs[role];
  const binding=bound.find(row=>row.role===role),definition=OBJECTS.find(row=>row.role===role);
  const saved=savedValue(definition.expectedObservedAt);
  return {hash:binding.cacheSha256,value:{...saved,received:2,
   items:[...saved.items,{make:'T&amp;EST',model:'Entity',year:2021,sourceBody:''}],
   sourceFields:role==='plainList'?['ID','BODY_TYPE','PW']:['ID','PW']}};};
 read.bindSavedPages=values=>{bound=checkedSuv62Bindings(values,profile);};
 const result=await collectSuv62Reconstruction({readObject:read,compiler,deadline:savedAt+30000,now:()=>savedAt},profile);
 assert.deepEqual(calls,OBJECTS.map(row=>row.role));assert.equal(result.completed,true);safe(result);
 const [unobserved,plain,power]=result.bodyPlans;
 assert.equal(unobserved.bodyCohorts,2);assert.equal(unobserved.directoryMatchedBodyModelKeys,2);
 assert.equal(unobserved.productionDropsBody,true);assert.equal(power.productionDropsBody,true);
 assert.equal(plain.bodySourceFieldObserved,true);assert.equal(plain.productionDropsBody,false);
 assert.equal(plain.activeCompiler.bodyFieldPredicate,true);
 assert.equal(plain.bodyPowerCohortIntersection,2);assert.equal(plain.resolvedBodyModels,2);
 assert(result.savedPageCandidateCounts.every(row=>row.sourceBodyNonEmpty===1&&row.bodyEvidenceCohortMatches===2),
  'saved AJ lots get the same second ajesText decoding as ajesOffer before model/year membership');
 assert(result.savedPages.every(row=>row.originalObservationMatched));
 const changed={...profile,powerQuerySha256:'0'.repeat(64)};calls.length=0;
 await assert.rejects(collectSuv62Reconstruction({readObject:read,compiler,deadline:savedAt+30000,now:()=>savedAt},changed),{code:'query_binding_mismatch'});
 assert.deepEqual(calls,OBJECTS.slice(0,4).map(row=>row.role),'changed compiler query never grants saved-page reads');
});

test('dedicated workflow grants only fixed read-only marker, two REG secrets and sanitized report artifact',async()=>{
 const workflow=await fs.readFile(new URL('../.github/workflows/japan-suv62-reconstruction-readonly.yml',import.meta.url),'utf8');
 assert.match(workflow,/contents: read/);assert.match(workflow,/\.github\/market-runs\/japan-suv62-reconstruction-readonly\.json/);
 assert.match(workflow,new RegExp('ref: '+PROFILE.runtimeSha));
 assert.doesNotMatch(workflow,/workflow_dispatch|schedule:|SSH_PRIVATE|AUTO_API|AJES_PASSWORD|docker|curl|wget/);
 assert.match(workflow,/env -u REGCLOUD_S3_ACCESS_KEY_ID -u REGCLOUD_S3_SECRET_ACCESS_KEY/);
 assert.match(workflow,/path: japan-suv62-reconstruction-readonly-report\.json/);
 const entry=await import('../scripts/catalog-next/reconstruct-japan-suv62-entry.mjs');
 assert.throws(()=>entry.verifyJapanSuv62Reconstruction({environment:{GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'workflow_dispatch'}}),/reconstruction_invocation/);
});


import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createHash,generateKeyPairSync,privateDecrypt,createDecipheriv,constants} from 'node:crypto';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {PROFILE,LIMIT,OBJECTS,createSuv62Reader,collectSuv62Reconstruction,validateSuv62Inputs,takeSuv62Credentials,checkedSuv62Bindings,inspectSuv62SavedPage,prepareSuv62Runtime,sealSuv62BodyIdentities,boundSuv62Report,BODY_IDENTITY_PUBLIC_KEY,BODY_IDENTITY_KEY_SHA256} from '../scripts/catalog-next/reconstruct-japan-suv62.mjs';
const env={REGCLOUD_S3_ACCESS_KEY_ID:'synthetic_access_key',REGCLOUD_S3_SECRET_ACCESS_KEY:'synthetic_secret_0123456789'};
const now=Date.parse('2026-11-29T16:00:00Z');
const counters=()=>({objectGets:0,acceptedResponseBytes:0,decodedBytes:0});
const bindings = () => [{role:'powerList',querySha256:PROFILE.powerQuerySha256,cacheSha256:PROFILE.powerCacheSha256,slot:29},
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
 const keys=[...OBJECTS.slice(0,4).map(row=>row.key),'catalog/partner-cache/ajes/queries/29.json','catalog/partner-cache/ajes/queries/82.json'];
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
  assert.equal(result.admissionItems,undefined);
  assert.equal(result.report.schemaUsable,false);safe(result.report);
 }
});

test('private admission input requires the exact 24-item power observation and preserves cached source values',()=>{
 const [power,plain]=checkedSuv62Bindings(bindings());
 const items=Array.from({length:24},(_,i)=>({...savedValue().items[0],id:'PRIVATE_'+i,
  sourceBody:'PRIVATE_SOURCE_BODY',chassisCode:'PRIVATE_DBA-IDENTITY',sourcePower:'PRIVATE_PW'}));
 const value={...savedValue(),items,received:24};
 const inspect=(binding,patch={})=>inspectSuv62SavedPage({hash:binding.cacheSha256,value:{...value,...patch}},binding,
  {expectedObservedAt:OBJECTS[4].expectedObservedAt,now:savedAt});
 const actual=inspect(power);assert.deepEqual(actual.admissionItems,items);safe(actual.report);
 assert.equal(inspect(plain).admissionItems,undefined,'plain LIST never becomes the power admission input');
 assert.equal(inspect(power,{observedAt:'2026-11-29T17:00:00.000Z'}).admissionItems,undefined);
 assert.equal(inspect(power,{items:items.slice(0,23),received:23}).admissionItems,undefined);
 assert.equal(inspect(power,{items:[...items.slice(0,23),null]}).admissionItems,undefined);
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
 const profile={...PROFILE,indexDigest,powerQuerySha256:first.savedPageBindings[0].querySha256,powerCacheSha256:first.savedPageBindings[0].cacheSha256};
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
 assert.equal(result.bodyIdentityEnvelope,undefined);
 assert.equal(result.admissionReplay.completed,false);
 assert.equal(result.admissionReplay.status,'exact_24_item_power_page_unavailable');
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

// Synthetic records only; these are not observations of any real vehicle.
const admissionAt='2026-11-29T16:53:29.144Z';
const admissionBaseLot={table:'stats',id:'fixture',make:'TOYOTA',model:'TEST',trim:'X',year:2020,
 mileageKm:20000,engineCc:1500,sourceFuel:'P',sourceTransmission:'CVT',sourceDrive:'FF',sourcePower:'150',sourceBody:'',
 finalPriceJpy:1000000,sourcePrice:1000000,currency:'JPY',status:'Sold',chassisCode:'DBA-ABC123',images:[]};
const admissionFact=(constraints,values)=>({modelId:'fixture-model',variantId:'fixture-variant',revision:'fixture',year:2020,
 trims:['other'],constraints,values,sources:Object.fromEntries(Object.keys(values).map(key=>[key,{kind:'manual',url:'https://example.invalid/fixture'}]))});
function admissionFixture(lot,facts,key='toyota:test'){
 const models={[key]:facts},rows=[{make:lot.make,model:lot.model,total:24}],observedAt=admissionAt;
 return {now:Date.parse(admissionAt),admissionNow:Date.parse(admissionAt),admissionObservedAt:admissionAt,
  index:{version:1,digest:digest(JSON.stringify(models)),manifestDigest:'a'.repeat(64),createdAt:admissionAt,models},
  editorial:{revision:'fixture',entries:{}},
  sourceSchemas:{powerList:['ID','PW'],plainList:undefined},
  directory:{version:1,kind:'ajes-completed-model-directory-v1',policy:'japan-completed-model-directory-v1',
   queryHash:PROFILE.directoryCacheHash,observedAt,models:rows,pages:[{page:1,received:1,observedAt,
    modelsSha256:digest(JSON.stringify(rows)),queryHash:PROFILE.directorySqlSha256}]},
  admissionItems:Array.from({length:24},(_,i)=>({...lot,id:'fixture'+i,images:[]}))};
}
const prefixValues={fuel:'petrol',engineCc:1498,powerHp:150,drive:'fwd',transmission:'cvt',bodyType:'suv'};
const prefixInput=admissionFixture(admissionBaseLot,[admissionFact({...prefixValues,chassisCode:'ABC123'},prefixValues)]);

const admissionPwValues={fuel:'petrol',engineCc:1500,powerHp:150,bodyType:'suv'};
const admissionPwInput=admissionFixture({...admissionBaseLot,chassisCode:'',sourceDrive:''},[admissionFact(admissionPwValues,admissionPwValues)]);
const admissionFuelValues={fuel:'petrol',powertrainKind:'combustion',engineCc:1500,powerHp:109,drive:'fwd',transmission:'automatic',bodyType:'hatchback'};
const admissionFuelInput=admissionFixture({...admissionBaseLot,make:'NISSAN',model:'TIIDA',chassisCode:'C11',sourceFuel:'',sourceTransmission:'AT',sourcePower:'109'},
 [admissionFact(admissionFuelValues,admissionFuelValues)],'nissan:tiida');

test('exact e4a admission isolates prefix, source-power and fuel-order counterfactuals without changing saved inputs',async t=>{
 const runtime=process.env.JAPAN_SUV62_TEST_RUNTIME??fileURLToPath(new URL('../.japan-suv62-runtime',import.meta.url));
 if(!await fs.stat(runtime).then(value=>value.isDirectory(),()=>false))return t.skip('fixed runtime checkout is installed by the dedicated diagnostic workflow');
 const compiler=await prepareSuv62Runtime(runtime,{now:()=>savedAt,deadline:savedAt+30000});
 const results=[];
 for(const fixture of [prefixInput,admissionPwInput,admissionFuelInput]){
  fixture.now=savedAt;
  for(const lot of fixture.admissionItems){lot.equipment='PRIVATE_EQUIPMENT';lot.images=[{url:'https://example.invalid/PRIVATE_IMAGE',role:'vehicle'}];}
  const before=JSON.stringify(fixture),result=compiler.compile(fixture),replay=result.admissionReplay;
  assert.equal(result.status,'compiled');assert.equal(replay.completed,true);assert.equal(replay.status,'replayed');
  assert.equal(replay.rows,24);assert.equal(replay.stages.admitted.rows,24);
  assert.equal(replay.sourcePhase,'k');assert.equal(replay.replayClock,admissionAt);
  assert.equal(replay.sourceObservedAt,admissionAt);
  assert.equal(replay.pricingNotPerformed,true);assert.equal(replay.publicSafetyNotReplayed,true);
  assert.equal(replay.actualCurrencyRateReplayed,false);
  assert.equal(replay.ratePurpose,'synthetic_unit_rate_for_classification_only');
  assert.equal(replay.admissionBoundary,'before_public_safety_and_pricing');
  assert.equal(replay.counterfactualComparisonStage,'annual');
  assert.equal(JSON.stringify(fixture),before,'diagnostic variants must never alter original cached source records or index facts');
  assert.equal(Object.keys(replay.counterfactuals).length,4);
  for(const value of Object.values(replay.counterfactuals)){
   assert.equal(value.diagnosticOnly,true);assert.equal(value.rows,24);
   assert.deepEqual(Object.keys(value).sort(),['bodyTypes','diagnosticOnly','eligibleRows','newSuvRows','rows']);
  }
  safe(result);assert(Buffer.byteLength(JSON.stringify(result))<LIMIT.outputBytes);
  results.push(replay);
 }
 const [prefix,pw,fuel]=results;
 assert.equal(prefix.stages.admitted.bodyTypes.suv,0);
 assert.equal(prefix.counterfactuals.canonicalChassis.newSuvRows,24);
 assert.equal(prefix.annualMatchDiagnostics.failedConstraintFields.chassisCode,24);
 assert.equal(prefix.annualMatchDiagnostics.failedConstraintFields.engineCc,24);
 assert.equal(prefix.counterfactuals.combinedAnchors.newSuvRows,24);
 assert.equal(prefix.counterfactuals.sourcePwIdentityAnchor.newSuvRows,0,'power cannot erase a conflicting exact chassis constraint');
 assert.equal(pw.stages.admitted.bodyTypes.suv,0);
 assert.equal(pw.counterfactuals.sourcePwIdentityAnchor.newSuvRows,24);
 assert.equal(pw.counterfactuals.canonicalChassis.newSuvRows,0);
 assert.equal(fuel.stages.annual.bodyTypes.hatchback,0);
 assert.equal(fuel.counterfactuals.factoryFuelBeforeAnnual.bodyTypes.hatchback,24);
 // Exercise the real two-pass collector, not only its pure replay entry point.
 // The exact 24-lot page is the fifth of the same six granted object reads.
 const first=compiler.compile(prefixInput),indexDigest=prefixInput.index.digest;
 const profile={...PROFILE,indexDigest,powerQuerySha256:first.savedPageBindings[0].querySha256,powerCacheSha256:first.savedPageBindings[0].cacheSha256};
 const inputs={...prefixInput,binding:{version:1,release:PROFILE.bindingReleaseSha,digest:indexDigest,
  key:`knowledge/encyclopedia/calculation-indexes/${indexDigest}.json`}};
 const calls=[];let bound;
 const read=async role=>{calls.push(role);if(inputs[role])return inputs[role];
  const binding=bound.find(row=>row.role===role),definition=OBJECTS.find(row=>row.role===role);
  return {hash:binding.cacheSha256,value:{...savedValue(definition.expectedObservedAt),
   ...(role==='powerList'?{items:prefixInput.admissionItems,received:24,sourceFields:['ID','PW']}: {})}};};
 read.bindSavedPages=values=>{bound=checkedSuv62Bindings(values,profile);};
 const collected=await collectSuv62Reconstruction({readObject:read,compiler,deadline:savedAt+30000,now:()=>savedAt},profile);
 assert.deepEqual(calls,OBJECTS.map(row=>row.role));assert.equal(collected.completed,true);
 assert.equal(collected.bodyIdentityEnvelope.keyFingerprintSha256,BODY_IDENTITY_KEY_SHA256);
 assert.equal(JSON.parse(collected.bodyIdentityEnvelope.aad).cacheSha256,profile.powerCacheSha256);
 assert.deepEqual(JSON.parse(JSON.stringify(collected.admissionReplay)),JSON.parse(JSON.stringify(prefix)));
 safe(collected);assert(Buffer.byteLength(JSON.stringify(collected))<LIMIT.outputBytes);
});

test('anonymous annual-body diagnostics retain every variant and distinguish absent, divergent and undocumented facts',async t=>{
 const runtime=process.env.JAPAN_SUV62_TEST_RUNTIME??fileURLToPath(new URL('../.japan-suv62-runtime',import.meta.url));
 if(!await fs.stat(runtime).then(value=>value.isDirectory(),()=>false))return t.skip('fixed runtime checkout is installed by the dedicated diagnostic workflow');
 const compiler=await prepareSuv62Runtime(runtime,{now:()=>savedAt,deadline:savedAt+30000});
 const values={fuel:'petrol',powerHp:150,drive:'fwd',bodyType:'suv'};
 const fact=(engineCc,bodyType='suv')=>{const value={...values,...(engineCc===undefined?{}:{engineCc}),...(bodyType===undefined?{}:{bodyType})};
  if(bodyType===undefined)delete value.bodyType;return admissionFact({...value},value);};
 const execute=input=>{const before=JSON.stringify(input),result=compiler.compile(input);
  assert.equal(result.status,'compiled');assert.equal(result.admissionReplay.completed,true);
  assert.equal(JSON.stringify(input),before);safe(result);assert(Buffer.byteLength(JSON.stringify(result))<LIMIT.outputBytes);
  return result.admissionReplay.annualBodyCohorts;};
 const complete=execute(admissionFixture(admissionBaseLot,[fact(1500)]));
 assert.equal(complete.sourceRows,24);assert.equal(complete.cohortCount,1);
 assert.equal(complete.rowsWithAllAnnualBodyDocumentedAndUnanimous,24);assert.equal(complete.rowsWithAllAnnualBodySuv,24);
 const missing=fact(undefined);delete missing.values.bodyType;delete missing.constraints.bodyType;delete missing.sources.bodyType;
 const facts=[fact(1500),fact(1475),fact(1474),fact(1450),fact(1449),missing];
 facts[0].constraints.chassisCode=admissionBaseLot.chassisCode;facts[1].constraints.chassisCode='PRIVATE_OTHER_CHASSIS';
 const incomplete=execute(admissionFixture(admissionBaseLot,facts)),group=incomplete.cohorts[0];
 assert.equal(group.annualFacts,6);assert.equal(group.suvFacts,5);
 assert.equal(group.bodyTypes.suv,5);assert.equal(group.missingBodyFacts,1);
 assert.equal(incomplete.rowsWithAllAnnualBodyDocumentedAndUnanimous,0);
 assert.equal(incomplete.rowsWithAnyAnnualBodyMissing,24);assert.equal(incomplete.rowsWithAnyAnnualBodySourceMissing,24);
 assert.equal(incomplete.rowsWithAllAnnualBodyMissing,0);assert.equal(incomplete.rowsWithAllAnnualBodyDivergent,0);
 assert.deepEqual(JSON.parse(JSON.stringify(group.engineCcDeltas.allAnnualFacts)),
  {zero:24,upTo25:24,above25UpTo50:48,above50:24,bothMissing:0,sourceMissing:0,donorMissing:24,invalid:0});
 assert.equal(Object.values(group.engineCcDeltas.allAnnualFacts).reduce((sum,n)=>sum+n,0),24*6);
 assert.equal(Object.values(group.engineCcDeltas.suvFacts).reduce((sum,n)=>sum+n,0),24*5);
 assert.deepEqual(JSON.parse(JSON.stringify(incomplete.constraints.allAnnualFacts.chassisCode)),
  {bothMissing:0,sourceMissing:0,donorMissing:96,equal:24,conflict:24});
 const noProof=fact(1500);delete noProof.sources.bodyType;
 const undocumented=execute(admissionFixture(admissionBaseLot,[fact(1500),noProof]));
 assert.equal(undocumented.rowsWithAllAnnualBodyDocumentedAndUnanimous,0);
 assert.equal(undocumented.rowsWithAnyAnnualBodySourceMissing,24);assert.equal(undocumented.rowsWithAnyAnnualBodyMissing,0);
 const unknown=execute(admissionFixture(admissionBaseLot,[fact(1500),fact(1500,'PRIVATE_UNKNOWN_BODY')]));
 assert.equal(unknown.rowsWithAllAnnualBodyDocumentedAndUnanimous,0);assert.equal(unknown.rowsWithAnyAnnualBodyUnrecognized,24);
 const two=admissionFixture(admissionBaseLot,[fact(1500)]);
 two.index.models['toyota:other']=[fact(1500),fact(1400,'sedan')];
 two.index.digest=digest(JSON.stringify(two.index.models));
 for(const item of two.admissionItems.slice(12))item.model='OTHER';
 two.directory.models.push({make:'TOYOTA',model:'OTHER',total:12});two.directory.pages[0].received=2;
 two.directory.pages[0].modelsSha256=digest(JSON.stringify(two.directory.models));
 const mixed=execute(two);
 assert.equal(mixed.cohortCount,2);assert.equal(mixed.sourceRows,24);
 assert.equal(mixed.rowsWithAllAnnualBodyDocumentedAndUnanimous,12);
 assert.equal(mixed.rowsWithAllAnnualBodySuv,12);assert.equal(mixed.rowsWithAllAnnualBodyDivergent,12);
 assert(mixed.cohorts.every(row=>row.sourceRows===12));
 assert(mixed.cohorts.every(row=>!['model','make','year','modelKey','id'].some(key=>Object.hasOwn(row,key))));
});

test('body identity envelope binds exact24 and encrypts only four fields to a fresh authenticated key',()=>{
 const keys=generateKeyPairSync('rsa',{modulusLength:3072,publicKeyEncoding:{type:'spki',format:'pem'},privateKeyEncoding:{type:'pkcs8',format:'pem'}});
 const items=Array.from({length:24},(_,i)=>({make:'PRIVATE_MAKE',model:'PRIVATE_MODEL_'+i,year:2021,chassisCode:'PRIVATE_CHASSIS_'+i,
  id:'PRIVATE_LOT',sourcePrice:987654321,images:['https://example.invalid/PRIVATE_IMAGE'],sourcePower:'PRIVATE_POWER',raw:{PRIVATE_FEED:true}}));
 const payload={items,binding:checkedSuv62Bindings(bindings())[0],observedAt:OBJECTS[4].expectedObservedAt};
 const before=JSON.stringify(payload),first=sealSuv62BodyIdentities(payload,{publicKeyPem:keys.publicKey}),second=sealSuv62BodyIdentities(payload,{publicKeyPem:keys.publicKey});
 assert.equal(JSON.stringify(payload),before);safe(first);safe(second);
 assert.deepEqual(Object.keys(first).sort(),['aad','ciphertext','encryptedKey','iv','keyFingerprintFormat','keyFingerprintSha256','scheme','tag','version']);
 assert.equal(first.version,1);assert.equal(first.scheme,'RSA-OAEP-SHA256+A256GCM');
 assert.equal(first.keyFingerprintFormat,'spki-pem-sha256');assert.equal(first.keyFingerprintSha256,digest(keys.publicKey));
 assert.equal(Buffer.from(first.encryptedKey,'base64').length,384);assert.equal(Buffer.from(first.iv,'base64').length,12);
 assert.equal(Buffer.from(first.tag,'base64').length,16);
 assert.deepEqual(JSON.parse(first.aad),{kind:'japan-suv62-body-identity-v1',runtimeSha:PROFILE.runtimeSha,
  querySha256:PROFILE.powerQuerySha256,cacheSha256:PROFILE.powerCacheSha256,observedAt:OBJECTS[4].expectedObservedAt,rows:24});
 const decode=envelope=>{
  const key=privateDecrypt({key:keys.privateKey,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},Buffer.from(envelope.encryptedKey,'base64'));
  const cipher=createDecipheriv('aes-256-gcm',key,Buffer.from(envelope.iv,'base64'),{authTagLength:16});
  cipher.setAAD(Buffer.from(envelope.aad,'utf8'));cipher.setAuthTag(Buffer.from(envelope.tag,'base64'));
  const bytes=Buffer.concat([cipher.update(Buffer.from(envelope.ciphertext,'base64')),cipher.final()]);
  try{return {key,rows:JSON.parse(bytes.toString('utf8'))};}finally{bytes.fill(0);}
 };
 const decoded=decode(first),other=decode(second);
 assert.equal(decoded.key.length,32);assert.notDeepEqual(decoded.key,other.key);assert.notEqual(first.iv,second.iv);
 assert.deepEqual(decoded.rows,items.map(({make,model,year,chassisCode})=>({make,model,year,chassisCode})));
 assert(decoded.rows.every(row=>Object.keys(row).sort().join(',')==='chassisCode,make,model,year'));
 decoded.key.fill(0);other.key.fill(0);
 for(const field of ['ciphertext','tag','iv','encryptedKey']){
  const value=Buffer.from(first[field],'base64');value[0]^=1;
  assert.throws(()=>decode({...first,[field]:value.toString('base64')}));
 }
 assert.throws(()=>decode({...first,aad:first.aad.replace(PROFILE.runtimeSha,'0'.repeat(40))}));
 assert.equal(digest(BODY_IDENTITY_PUBLIC_KEY),BODY_IDENTITY_KEY_SHA256);
 assert.equal(BODY_IDENTITY_KEY_SHA256,'d6e08cfc6c8fca777e2f78511979f7f002891fbcc5a4021956c7b23e054ba620');
 const recipient=sealSuv62BodyIdentities(payload);assert.equal(recipient.keyFingerprintSha256,BODY_IDENTITY_KEY_SHA256);safe(recipient);
});

test('body identity encryption refuses changed observation, hashes, scope, cardinality and invalid identity fields',()=>{
 const items=Array.from({length:24},()=>({make:'Fixture',model:'Model',year:2021,chassisCode:'CODE'}));
 const input={items,binding:checkedSuv62Bindings(bindings())[0],observedAt:OBJECTS[4].expectedObservedAt};
 for(const patch of [{observedAt:'2026-11-29T17:00:00.000Z'},
  {binding:{...input.binding,role:'plainList'}},{binding:{...input.binding,querySha256:'0'.repeat(64)}},
  {binding:{...input.binding,cacheSha256:'0'.repeat(64)}},{binding:{...input.binding,slot:30}},
  {items:items.slice(0,23)},{items:[...items,items[0]]}])assert.throws(()=>sealSuv62BodyIdentities({...input,...patch}),{code:'body_identity_invalid'});
 for(const patch of [{make:''},{make:'X'.repeat(161)},{model:'Ж'.repeat(81)},{model:'https://example.invalid/PRIVATE'},
  {chassisCode:undefined},{chassisCode:'X'.repeat(97)},{chassisCode:'bad\nPRIVATE'},{year:2007},{year:'2021'}]){
  assert.throws(()=>sealSuv62BodyIdentities({...input,items:[{...items[0],...patch},...items.slice(1)]}),{code:'body_identity_invalid'});
 }
 assert.throws(()=>sealSuv62BodyIdentities(input,{publicKeyPem:'-----BEGIN PRIVATE KEY-----\nPRIVATE\n-----END PRIVATE KEY-----\n'}),{code:'body_identity_invalid'});
 const wrongSize=generateKeyPairSync('rsa',{modulusLength:2048,publicKeyEncoding:{type:'spki',format:'pem'}}).publicKey;
 assert.throws(()=>sealSuv62BodyIdentities(input,{publicKeyPem:wrongSize}),{code:'body_identity_invalid'});
 const changed=bindings();changed[0].cacheSha256='1'.repeat(64);changed[0].slot=17;
 assert.throws(()=>checkedSuv62Bindings(changed),{code:'query_binding_mismatch'});
});

test('maximum encrypted identity report fails within the unchanged output budget without echoing payloads',()=>{
 const input={items:Array.from({length:24},()=>({make:'A'.repeat(160),model:'B'.repeat(160),year:2021,chassisCode:'C'.repeat(96)})),
  binding:checkedSuv62Bindings(bindings())[0],observedAt:OBJECTS[4].expectedObservedAt};
 const bodyIdentityEnvelope=sealSuv62BodyIdentities(input);
 const report={version:1,completed:true,sourceVerified:true,objectGets:6,acceptedResponseBytes:1234,decodedBytes:1234,
  diagnosticPadding:'X'.repeat(17814),bodyIdentityEnvelope};
 assert(Buffer.byteLength(JSON.stringify(report))>LIMIT.outputBytes);
 const bounded=boundSuv62Report(report);
 assert.equal(bounded.completed,false);assert.equal(bounded.status,'output_limit');assert.equal(bounded.objectGets,6);
 assert.equal(bounded.bodyIdentityEnvelope,undefined);assert.equal(bounded.diagnosticPadding,undefined);
 assert(Buffer.byteLength(JSON.stringify(bounded))<1024);safe(bounded);
 assert.doesNotMatch(JSON.stringify(bounded),/ciphertext|encryptedKey|PRIVATE|AAA|BBB|CCC/);
 const ordinary={completed:true,objectGets:6,bodyIdentityEnvelope:sealSuv62BodyIdentities({...input,
  items:input.items.map(()=>({make:'Fixture',model:'Model',year:2021,chassisCode:'CODE'}))})};
 assert.equal(boundSuv62Report(ordinary),ordinary);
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


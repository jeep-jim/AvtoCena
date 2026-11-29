import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {PROFILE,LIMIT,OBJECTS,bundlePower61Compiler,createPower61Reader,collectPower61Reconstruction,validatePower61Inputs,takePower61Credentials} from '../scripts/catalog-next/reconstruct-japan-power61.mjs';
const env={REGCLOUD_S3_ACCESS_KEY_ID:'synthetic_access_key',REGCLOUD_S3_SECRET_ACCESS_KEY:'synthetic_secret_0123456789'};
const now=Date.parse('2026-11-29T16:00:00Z');
const counters=()=>({objectGets:0,acceptedResponseBytes:0,decodedBytes:0});
test('four exact objects bind failed61 runtime and the completed directory slot',()=>{
 assert.equal(PROFILE.runtimeSha,'695385b1612ec5c0d37769b96e9874c4b324d3e8');
 assert.equal(PROFILE.runtimeTree,'00151825c92ec1c706b55c8989ec926bcf3b650c');
 assert.equal(PROFILE.directorySqlSha256,'b8ca04002358cc6bc7b5b07e9c660bbefc8b5cf93354f386b5c281ae0c8ec174');
 assert.equal(PROFILE.directoryCacheHash,'3ca7d59547abc601810781b28d23f2e8cd205aeafdae5890737e6c8b19440bcd');
 assert.equal(OBJECTS.length,4);assert.equal(LIMIT.objects,4);
 assert.deepEqual(OBJECTS.map(row=>row.role),['binding','index','editorial','directory']);
 assert.equal(OBJECTS[3].key,'catalog/partner-cache/ajes/queries/directories/completed-models-5.json');
 assert.equal(OBJECTS[3].maxBytes,256*1024);
});
test('four signed GETs use only fixed owned paths and cannot retry or read a fifth object', async () => {
  const calls = [], count = counters();
  const read = createPower61Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: count,
    fetcher: async (url, init) => {
      calls.push({url, init}); return Response.json({fixture: calls.length});
    }});
  for (const row of OBJECTS) assert.deepEqual(await read(row.role), {fixture: calls.length});
  assert.equal(count.objectGets, 4); assert.equal(calls.length, 4);
  for (let index = 0; index < calls.length; index++) {
    const {url, init} = calls[index];
    assert.equal(url.origin, 'https://s3.regru.cloud'); assert.equal(url.search, '');
    assert.equal(decodeURIComponent(url.pathname), '/avtocena-staging-8120751/migration-staging/full-20261011/' + OBJECTS[index].key);
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'error'); assert.equal(init.headers['accept-encoding'], 'identity');
    assert.match(init.headers.authorization, /^AWS4-HMAC-SHA256 Credential=/); assert(init.signal instanceof AbortSignal);
  }
  await assert.rejects(read('editorial'), {code: 'object_limit'});
  assert.equal(calls.length, 4);
});

test('wrong role, missing credentials and non-success transport fail before any alternate read', async () => {
  let calls = 0;
  assert.throws(() => createPower61Reader({environment: {}, deadline: now + LIMIT.totalMs, counters: counters()}), {code: 'configuration_unavailable'});
  const make = status => createPower61Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: counters(),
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
    const read = createPower61Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: count,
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
    const read = createPower61Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: counters(),
      fetcher: async () => new Response(item.raw, {headers: item.headers})});
    await assert.rejects(read('binding'), {code: item.code});
  }
});

test('header and body stalls stop once at the unchanged thirty-second per-GET deadline', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  for (const stalledBody of [false, true]) {
    let calls = 0, signal;
    const read = createPower61Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: counters(),
      fetcher: async (_url, init) => {calls++; signal = init.signal;
        return stalledBody ? new Response(new ReadableStream({pull: () => new Promise(() => {})})) : new Promise(() => {});
      }});
    const pending = read('binding'), rejected = assert.rejects(pending, {code: 'deadline'});
    await Promise.resolve(); await Promise.resolve(); t.mock.timers.tick(LIMIT.requestMs); await rejected;
    assert.equal(calls, 1); assert.equal(signal.aborted, true);
  }
});


// Synthetic compiler seams exercise the diagnostic projection and cases, not
// provider SQL compatibility or the candidate runtime's production correctness.
const fixtureDirectorySql='select marka_name, model_name, count(*) from stats where fixture=1 limit 0,500';
const fixtureHash=value=>createHash('sha256').update(value).digest('hex');
async function fixtureCompiler(oversized=false,registryInvalid=false){
 const files=new Map([
  ['apps/web/lib/encyclopedia/calculation-index.ts',`export const modelKey=(make,model)=>(make+'/'+model).toLowerCase();`],
  ['apps/web/lib/catalog/ajes-query.ts',`
   export class AjesInputError extends Error {}
   export const ajesText=value=>String(value);
   export const ajesCatalogQuery=()=>({table:'stats',page:1,pageSize:24,powerTo:160,yearFrom:2008,yearTo:2027});
   export function ajesQuery(q){
    if(q.aggregate==='models')return {sql:${JSON.stringify(fixtureDirectorySql)},kind:'models'};
    if(q.sourceSelection.body)throw new AjesInputError('private body membership must be removed');
    if(q.sort&&q.sourceBodyPriority)throw new AjesInputError('explicit sort cannot receive priority');
    const priority=q.sourceBodyPriority;
    if(priority&&(priority.version!==1||priority.models.length!==1||priority.ids.length!==1))throw new AjesInputError('invalid priority');
    const where="model_name='PRIVATE_MODEL_01' and id<>'PRIVATE_ID_01'"+(q.sourcePhase==='u'?' and (1=1)':'');
    const oversized=${JSON.stringify(oversized)}&&priority&&q.sourcePhase==='u'?' '.repeat(6100):'';
    const order=priority?"case when model_name='PRIVATE_MODEL_01' then 0 else 1 end, auction_date desc":q.sort==='totalRub'?'finish asc':q.sort==='totalRubDesc'?'finish desc':'auction_date desc';
    const sql=q.aggregate==='count'?'select count(*) from stats where '+where+oversized:
     'select * from stats where '+where+oversized+' order by '+order+', id asc limit '+((q.page-1)*q.pageSize)+','+q.pageSize;
    return {sql,kind:q.aggregate==='count'?'count':'list'};
   }`],
  ['apps/web/lib/catalog/japan-source-selection.ts',`
   const selection={version:1,power:{models:[{make:'TOYOTA',model:'PRIVATE_MODEL_01',years:[2020]}],ids:['PRIVATE_ID_01'],ownerModels:[]}};
   export const buildJapanPowerCandidatePlan=()=>({models:[{modelKey:'toyota/private_model_01'}],ids:['PRIVATE_ID_01'],complete:true});
   export const resolveJapanLocalSourceSelection=()=>({selection,complete:true,unresolved:[]});
   export const resolveJapanSourceSelection=({body})=>({selection:body?.unresolved?.includes('body_reference_registry_invalid')?null:{...selection,...(body?{body:{models:[{make:'TOYOTA',model:'PRIVATE_MODEL_01',years:[2020]}],ids:['PRIVATE_ID_01']}}:{})},complete:!body,unresolved:body?(body.unresolved??['body_source_schema_unobserved']):[]});`],
  ['apps/web/lib/catalog/japan-body-selection.ts',`
   export const buildJapanBodyCandidatePlan=({observedSourceFields,yearFrom,yearTo})=>{
    if(observedSourceFields!==undefined)throw Error('schema must not be fabricated');
    const url=new URL('https://manufacturer.invalid/reference');
    if(url.protocol!=='https:'||url.hostname!=='manufacturer.invalid'||url.username||url.password)throw Error('URL must preserve native parsing');
    if(typeof fetch!=='undefined'||typeof process!=='undefined'||typeof setTimeout!=='undefined')throw Error('pure VM gained IO authority');
    if(yearFrom!==2008||yearTo!==2027)throw Error('body candidate range must equal the actual query range');
    return {models:[{year:2020}],ids:['PRIVATE_ID_01'],complete:false,unresolved:${JSON.stringify(registryInvalid)}?['body_reference_registry_invalid']:['body_source_schema_unobserved']};};`],
  ['apps/web/lib/catalog/japan-source-selection-sql.ts',`
   export class JapanSourceSelectionTooLarge extends Error {}
   export const japanLiteralSourceSelectionSql=()=>"model_name='PRIVATE_MODEL_01'";
   export const japanBodyPrioritySql=()=>"model_name like 'PRIVATE_MODEL_01' or id='PRIVATE_ID_01'";`],
 ]);
 return bundlePower61Compiler({files:new Set(files.keys()),readSource:async name=>files.get(name),now:()=>now,deadline:now+LIMIT.totalMs});
}
function fixtureInput(){
 const models=[{make:'TOYOTA',model:'PRIVATE_MODEL_01',total:1}],observedAt=new Date(now-1000).toISOString();
 return {now,index:{models:{}},editorial:{revision:'PRIVATE_REVISION',entries:{}},directory:{
  version:1,kind:'ajes-completed-model-directory-v1',policy:'japan-completed-model-directory-v1',
  queryHash:fixtureHash(JSON.stringify(['japan-completed-model-directory-v1',fixtureDirectorySql])),observedAt,models,
  pages:[{page:1,received:1,observedAt,modelsSha256:fixtureHash(JSON.stringify(models)),queryHash:fixtureHash(fixtureDirectorySql)}]}};
}
test('fixed body-priority projection covers K/U, counts, continuation and explicit price controls without leaking inputs',async()=>{
 const compiler=await fixtureCompiler(),result=compiler.compile(fixtureInput()),body=result.bodyPriority;
 assert.equal(result.status,'compiled');assert.equal(body.status,'compiled');assert.equal(body.sourceSchemaAssumption,'undefined');assert.equal(body.observedSourceFieldsRead,false);
 assert.equal(body.bodyPlanComplete,false);assert.equal(body.priorityOnly,true);assert.equal(body.membershipBodyNarrowing,false);
 assert.equal(body.historicalInputSnapshotVerified,false);assert.equal(body.cases.length,10);
 assert.equal(body.allCasesCompiledWithinBudget,true);assert.equal(body.membershipWhereUnchanged,true);
 assert.equal(body.priorityModelNames,1);assert.equal(body.priorityEditorialIds,1);
 for(const phase of ['k','u']){
  const cases=body.cases.filter(row=>row.phase===phase);assert.equal(cases.length,5);
  for(const row of cases){assert.equal(row.status,'compiled');assert.equal(row.priorityExpectationMatched,true);assert.equal(row.containsConstantTruePredicate,phase==='u');assert.equal(row.encodedComponentBytes-row.encodedValueBytes,4);assert.equal(row.remainingEncodedBytes,6000-row.encodedComponentBytes);}
  assert(cases.filter(row=>row.case.startsWith('price_')).every(row=>row.priorityRequested===false));
  assert(cases.filter(row=>row.case.startsWith('default_')).every(row=>row.priorityRequested===true));
 }
 const raw=JSON.stringify(result);assert(Buffer.byteLength(raw)<LIMIT.outputBytes);
 assert.doesNotMatch(raw,/PRIVATE_MODEL_01|PRIVATE_ID_01|PRIVATE_REVISION|select \*|model_name like/);
});
test('oversized combined SQL remains failed evidence and an invalid directory never reaches body compilation',async()=>{
 const compiler=await fixtureCompiler(true),input=fixtureInput(),result=compiler.compile(input);
 assert.equal(result.status,'body_priority_unresolved');assert.equal(result.bodyPriority.status,'case_not_compiled_within_budget');assert.equal(result.bodyPriority.allCasesCompiledWithinBudget,false);
 assert(result.bodyPriority.cases.some(row=>row.phase==='u'&&row.encodedComponentBytes>6000&&row.fitsWholeQueryLimit===false));
 input.directory.pages[0].modelsSha256='0'.repeat(64);
 const invalid=compiler.compile(input);assert.equal(invalid.status,'directory_invalid');assert.equal(invalid.bodyPriority,undefined);
 assert.doesNotMatch(JSON.stringify(invalid),/PRIVATE_MODEL_01|PRIVATE_ID_01|PRIVATE_REVISION/);
 const registryCompiler=await fixtureCompiler(false,true),registry=registryCompiler.compile(fixtureInput());
 assert.equal(registry.status,'body_priority_unresolved');
 assert.equal(registry.bodyPriority.status,'body_priority_branch_unavailable');
 assert.deepEqual(Array.from(registry.bodyPriority.unresolved),['body_reference_registry_invalid']);
 assert.doesNotMatch(JSON.stringify(registry),/PRIVATE_MODEL_01|PRIVATE_ID_01|PRIVATE_REVISION|https:\/\/manufacturer/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {PROFILE,LIMIT,OBJECTS,EXTRA_SOURCE_PATHS,QUARANTINE,createSuv64Reader,checkedSuv64Bindings,
 inspectSuv64SavedPage,prepareSuv64Runtime,bundleSuv64Compiler,collectSuv64Replay,boundSuv64Report}
 from '../scripts/catalog-next/replay-japan-suv64-admission.mjs';
import {verifyJapanSuv64Replay,MARKER,OPERATION,WORKFLOW} from '../scripts/catalog-next/replay-japan-suv64-admission-entry.mjs';
const exec=promisify(execFile),digest=value=>createHash('sha256').update(value).digest('hex');
const now=Date.parse('2026-11-29T20:20:00.000Z');
const env={REGCLOUD_S3_ACCESS_KEY_ID:'synthetic_access_key',REGCLOUD_S3_SECRET_ACCESS_KEY:'synthetic_secret_0123456789'};
const bindings=()=>[{role:'powerList',querySha256:PROFILE.powerQuerySha256,cacheSha256:PROFILE.powerCacheSha256,slot:29},
 {role:'plainList',querySha256:PROFILE.plainQuerySha256,cacheSha256:PROFILE.plainCacheSha256,slot:82}];
const safe=value=>assert.doesNotMatch(JSON.stringify(value),/PRIVATE|synthetic_secret|authorization|https?:\/\/|"sql"|"sourceOfferId"|"sourcePrice"|"chassisCode"\s*:\s*"/);
const runtime=process.env.JAPAN_SUV64_TEST_RUNTIME??fileURLToPath(new URL('../.japan-suv64-runtime',import.meta.url));
let prepared;
async function compiler(t){
 if(!await fs.stat(runtime).then(value=>value.isDirectory(),()=>false)){t.skip('exact runtime checkout is installed by the dedicated workflow');return;}
 prepared??=prepareSuv64Runtime(runtime,{now:()=>now,deadline:now+30000});
 return prepared;
}
const fact={modelId:'PRIVATE_MODEL',variantId:'PRIVATE_VARIANT',revision:'fixture',year:2020,trims:['OTHER'],
 constraints:{fuel:'petrol',engineCc:1500,powerHp:150},values:{fuel:'petrol',engineCc:1500,powerHp:150},
 sources:{fuel:{kind:'manual',url:'https://example.invalid/PRIVATE'},engineCc:{kind:'manual',url:'https://example.invalid/PRIVATE'},
  powerHp:{kind:'manual',url:'https://example.invalid/PRIVATE'}}};
function fixture(){
 const models={'toyota:test':[structuredClone(fact)]},rows=[{make:'TOYOTA',model:'TEST',total:24}],observedAt=PROFILE.powerObservedAt;
 return {now,admissionNow:Date.parse(PROFILE.replayAt),admissionObservedAt:observedAt,
  index:{version:1,digest:digest(JSON.stringify(models)),models,manifestDigest:'a'.repeat(64),createdAt:observedAt},
  editorial:{revision:'PRIVATE_REVISION',entries:{}},
  directory:{version:1,kind:'ajes-completed-model-directory-v1',policy:'japan-completed-model-directory-v1',
   queryHash:PROFILE.directoryCacheHash,observedAt,models:rows,
   pages:[{page:1,received:1,observedAt,modelsSha256:digest(JSON.stringify(rows)),queryHash:PROFILE.directorySqlSha256}]},
  sourceSchemas:{powerList:['ID','PW'],plainList:['ID','PW']},plainSchemaReplayed:true,
  admissionItems:Array.from({length:24},(_,i)=>({table:'stats',id:'PRIVATE_'+i,make:'AUDI',model:'Q2',trim:'PRIVATE_TRIM',year:2020,
   mileageKm:20000,engineCc:1000,sourceFuel:'P',sourceTransmission:'AT',sourceDrive:'FF',sourcePower:'150',sourceBody:'',
   finalPriceJpy:1000000,sourcePrice:1000000,currency:'JPY',status:'Sold',chassisCode:'ABA-GACHZ',
   equipment:'PRIVATE_EQUIPMENT',images:[{url:'https://example.invalid/PRIVATE_IMAGE',role:'vehicle'}]}))};
}
function savedValue(items=fixture().admissionItems,observedAt=PROFILE.powerObservedAt){
 return {schemaVersion:2,stale:false,page:1,pageSize:24,observedAt,received:items.length,rejected:0,
  sourceFields:['ID','PW','PRIVATE_DYNAMIC_COLUMN'],items};
}
const readFixture=(value,profile,compiled,patchByRole={})=>{
 const map={binding:{version:1,release:profile.bindingReleaseSha,digest:profile.indexDigest,
  key:'knowledge/encyclopedia/calculation-indexes/'+profile.indexDigest+'.json'},
 index:value.index,editorial:value.editorial,directory:value.directory};
 const calls=[];let bound;
 const read=async role=>{
  calls.push(role);if(Object.hasOwn(map,role))return map[role];
  const binding=bound.find(row=>row.role===role);
  if(patchByRole[role]===null)return null;
  return {hash:binding.cacheSha256,value:{...savedValue(value.admissionItems,role==='powerList'?PROFILE.powerObservedAt:PROFILE.plainObservedAt),
   ...patchByRole[role]}};
 };
 read.bindSavedPages=values=>{bound=checkedSuv64Bindings(values,profile);};
 return {read,calls,compiled};
};

test('fixed695 profile retains exactly six capabilities and exact64 observations',()=>{
 assert.equal(PROFILE.runtimeSha,'695385b1612ec5c0d37769b96e9874c4b324d3e8');
 assert.equal(PROFILE.runtimeTree,'00151825c92ec1c706b55c8989ec926bcf3b650c');
 assert.equal(PROFILE.failedRunId,'46300102539');
 assert.equal(PROFILE.powerObservedAt,'2026-11-29T19:51:43.663Z');
 assert.equal(PROFILE.plainObservedAt,'2026-11-29T19:51:32.308Z');
 assert.equal(PROFILE.replayAt,'2026-11-29T19:55:35.161Z');
 assert.equal(OBJECTS.length,6);assert.equal(LIMIT.objects,6);
 assert.deepEqual(OBJECTS.map(row=>row.role),['binding','index','editorial','directory','powerList','plainList']);
 assert.equal(EXTRA_SOURCE_PATHS.length,4);assert(EXTRA_SOURCE_PATHS.includes(QUARANTINE));
});
test('shared bounded transport grants only four facts and the two exact slots, never an AJ read',async()=>{
 const calls=[],counters={objectGets:0,acceptedResponseBytes:0,decodedBytes:0};
 const read=createSuv64Reader({environment:env,now:()=>now,deadline:now+LIMIT.totalMs,counters,
  fetcher:async(url,init)=>{calls.push({url,init});return Response.json({fixture:true});}});
 for(const row of OBJECTS.slice(0,4))await read(row.role);
 read.bindSavedPages(bindings());await read('powerList');await read('plainList');
 await assert.rejects(read('powerList'),{code:'object_limit'});
 assert.equal(calls.length,6);assert.equal(counters.objectGets,6);
 const keys=[...OBJECTS.slice(0,4).map(row=>row.key),'catalog/partner-cache/ajes/queries/29.json','catalog/partner-cache/ajes/queries/82.json'];
 for(const [index,{url,init}]of calls.entries()){
  assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(url.search,'');assert.equal(init.method,'GET');
  assert.equal(init.redirect,'error');assert.equal(init.headers['accept-encoding'],'identity');
  assert.equal(decodeURIComponent(url.pathname),'/avtocena-staging-8120751/migration-staging/full-20261011/'+keys[index]);
 }
});
test('page evidence preserves exact source clock and separates fresh-at-replay from fresh-at-read',()=>{
 const binding=checkedSuv64Bindings(bindings())[0],value=savedValue();
 const inspected=inspectSuv64SavedPage({hash:binding.cacheSha256,value},binding,
  {expectedObservedAt:PROFILE.powerObservedAt,now:Date.parse('2026-11-29T20:30:00Z')});
 assert.equal(inspected.report.status,'exact_observation');
 assert.equal(inspected.report.freshAtReplay,true);assert.equal(inspected.report.freshAtRead,false);
 assert.equal(inspected.report.observedAt,PROFILE.powerObservedAt);assert.equal(inspected.admissionItems,value.items);safe(inspected.report);
});
test('wrong observations, stale/partial payloads, schema, hashes and predecessor overflow never enter admission',()=>{
 const binding=checkedSuv64Bindings(bindings())[0],value=savedValue();
 for(const patch of [{observedAt:'2026-11-29T16:53:29.144Z'},{stale:true},{partial:true},{stale:undefined},{page:2},{pageSize:48},{schemaVersion:1},{items:value.items.slice(1),received:23}]){
  const r=inspectSuv64SavedPage({hash:binding.cacheSha256,value:{...value,...patch}},binding,{expectedObservedAt:PROFILE.powerObservedAt,now});
  assert.equal(r.admissionItems,undefined);safe(r.report);
 }
 const changed=inspectSuv64SavedPage({hash:'0'.repeat(64),value},binding,{expectedObservedAt:PROFILE.powerObservedAt,now});
 assert.equal(changed.report.found,false);assert.equal(changed.admissionItems,undefined);
 assert.throws(()=>inspectSuv64SavedPage({hash:binding.cacheSha256,value,previous:Array(4).fill({hash:'0'.repeat(64),value})},
  binding,{expectedObservedAt:PROFILE.powerObservedAt,now}),{code:'saved_page_invalid'});
});
test('exact695 full admission adds private factory body, retains it through safety and reports pricing gap without prices',async t=>{
 const c=await compiler(t);if(!c)return;
 const input=fixture(),before=JSON.stringify(input),result=c.compile(input),r=result.admissionReplay;
 assert.equal(result.status,'compiled');assert.equal(result.noCaseBaselineMatches,true);
 assert.equal(r.completed,true);assert.equal(r.authorityMismatches,0);
 for(const stage of ['source','drive','annual','factoryFuel','editorial','owner'])assert.equal(r.stages[stage].bodyTypes.suv,0);
 for(const stage of ['bodyEvidence','admitted','publicSafety','powerEligible','knownPhase','bodyFiltered'])assert.equal(r.stages[stage].bodyTypes.suv,24);
 assert.equal(r.uniqueEligibleKnownSuv,24);assert.equal(r.bodyEvidenceChangedPower,0);
 assert.equal(r.bodyLostAtSafety,0);assert.equal(r.savedItemsUnchanged,true);
 assert.equal(r.pricingEligible,24);assert.equal(r.bodyPricingEligible,24);
 assert.equal(r.publicSafetyReplayed,true);assert.equal(r.pricingNotPerformed,true);
 assert.equal(r.publicProjectionReplayed,false);assert.equal(r.displayIdentityReplayed,false);
 assert.equal(r.actualCurrencyRateReplayed,false);assert.equal(r.completeVisiblePageProved,false);
 assert.equal(r.ratePurpose,'synthetic_unit_rate_for_classification_only');
 assert.equal(JSON.stringify(input),before);safe(result);
 assert.equal(c.sourceAudit.quarantineSha256,PROFILE.quarantineSha256);
 assert.deepEqual(c.sourceAudit.extraSourcePaths,EXTRA_SOURCE_PATHS);
});
test('actual filter applies power before K/body and never promotes unknown power into known phase',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture();
 for(let i=8;i<16;i++)input.admissionItems[i].sourcePower='200';
 for(let i=16;i<24;i++)input.admissionItems[i].sourcePower='';
 const r=c.compile(input).admissionReplay;
 assert.equal(r.stages.publicSafety.bodyTypes.suv,24);
 assert.equal(r.stages.publicSafety.powerUnknown,8);
 assert.equal(r.stages.powerEligible.rows,16);assert.equal(r.stages.knownPhase.rows,8);
 assert.equal(r.stages.bodyFiltered.rows,8);assert.equal(r.uniqueEligibleKnownSuv,8);
 assert.equal(r.missingInputs.sourcePower,8);safe(r);
});
test('factory evidence cannot override conflicting source body or chassis and editorial exclusions remain authoritative',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture();
 for(let i=0;i<4;i++)input.admissionItems[i].chassisCode='PRIVATE_UNMATCHED';
 for(let i=4;i<8;i++)input.admissionItems[i].sourceBody='sedan';
 for(const [i,status,specifications]of [[8,'hidden',undefined],[9,'visible',{bodyType:'sedan'}]]){
  const lot=input.admissionItems[i],id='ajes-stats-'+lot.id;
  input.editorial.entries[id]={id,market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:lot.id,
   status,title:'',photos:null,...(specifications?{specifications}:{})};
 }
 const before=JSON.stringify(input),r=c.compile(input).admissionReplay;
 assert.equal(r.exclusions.editorialHidden,1);assert.equal(r.stages.admitted.rows,23);
 assert.equal(r.stages.bodyFiltered.rows,14);assert.equal(r.authorityMismatches,0);
 assert.equal(JSON.stringify(input),before);safe(r);
});
test('duplicate source IDs are counted rather than represented as additional distinct SUV',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture();input.admissionItems[1].id=input.admissionItems[0].id;
 const r=c.compile(input).admissionReplay;
 assert.equal(r.validInputIdentities,24);assert.equal(r.uniqueInputIdentities,23);
 assert.equal(r.duplicateInputIdentities,1);assert.equal(r.stages.bodyFiltered.rows,24);
 assert.equal(r.uniqueEligibleKnownSuv,23);assert.equal(r.duplicateEligibleKnownSuv,1);safe(r);
});
test('missing constructor input is counted without leaking the source record or claiming a complete page',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture();delete input.admissionItems[0].finalPriceJpy;
 const r=c.compile(input).admissionReplay;
 assert.equal(r.exclusions.constructionFailures,1);assert.equal(r.missingInputs.finalPriceJpy,1);
 assert.equal(r.stages.source.rows,23);assert.equal(r.uniqueEligibleKnownSuv,23);
 assert.equal(r.completeVisiblePageProved,false);safe(r);
});
test('real two-pass collector preserves same six reads, actual runtime admission and exact fixed observations',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture();
 const compiled=c.compile({...input,sourceSchemas:undefined,admissionItems:undefined});
 const [power,plain]=compiled.savedPageBindings;
 const profile={...PROFILE,indexDigest:input.index.digest,powerQuerySha256:power.querySha256,powerCacheSha256:power.cacheSha256,
  plainQuerySha256:plain.querySha256,plainCacheSha256:plain.cacheSha256};
 const {read,calls}=readFixture(input,profile,compiled);
 const before=JSON.stringify(input),result=await collectSuv64Replay({readObject:read,compiler:c,now:()=>now,deadline:now+30000},profile);
 assert.equal(result.completed,true);assert.equal(result.status,'replayed');
 assert.deepEqual(calls,OBJECTS.map(row=>row.role));assert.equal(result.savedPages.length,2);
 assert(result.savedPages.every(row=>row.status==='exact_observation'&&row.freshAtReplay));
 assert.equal(result.admissionReplay.uniqueEligibleKnownSuv,24);assert.equal(result.admissionReplay.bodyPricingEligible,24);
 assert.equal(result.sourceAudit.quarantineSha256,PROFILE.quarantineSha256);
 assert.equal(JSON.stringify(input),before);assert(!Object.hasOwn(result,'bodyIdentityEnvelope'));safe(result);
 assert(Buffer.byteLength(JSON.stringify(result))<LIMIT.outputBytes);
});
test('changed compiled query is rejected after four facts and grants no LIST capabilities',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture(),compiled=c.compile({...input,sourceSchemas:undefined,admissionItems:undefined});
 const [power,plain]=compiled.savedPageBindings;
 const profile={...PROFILE,indexDigest:input.index.digest,powerQuerySha256:'0'.repeat(64),powerCacheSha256:power.cacheSha256,
  plainQuerySha256:plain.querySha256,plainCacheSha256:plain.cacheSha256};
 const {read,calls}=readFixture(input,profile,compiled);
 await assert.rejects(collectSuv64Replay({readObject:read,compiler:c,now:()=>now,deadline:now+30000},profile),{code:'query_binding_mismatch'});
 assert.deepEqual(calls,OBJECTS.slice(0,4).map(row=>row.role));
});
test('changed or missing plain witness does not block exact power admission or create historical schema assertions',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture();
 const compiled=c.compile({...input,sourceSchemas:undefined,admissionItems:undefined});
 const [power,plain]=compiled.savedPageBindings;
 const profile={...PROFILE,indexDigest:input.index.digest,powerQuerySha256:power.querySha256,powerCacheSha256:power.cacheSha256,
  plainQuerySha256:plain.querySha256,plainCacheSha256:plain.cacheSha256};
 for(const [patch,status]of [[{observedAt:'2026-11-29T20:32:35.440Z',sourceFields:['BODY_TYPE']},'observation_changed'],[null,'missing']]){
  const {read,calls}=readFixture(input,profile,compiled,{plainList:patch});
  const observedNow=Date.parse('2026-11-29T20:40:00Z');
  const result=await collectSuv64Replay({readObject:read,compiler:c,now:()=>observedNow,deadline:observedNow+30000},profile);
  assert.equal(result.completed,true);assert.equal(result.completionScope,'exact_power_page_admission_only');
  assert.equal(result.admissionReplay.uniqueEligibleKnownSuv,24);assert.equal(result.admissionReplay.bodyPricingEligible,24);
  assert.equal(result.plainSchemaReplayed,false);assert.equal(result.noCaseReconstructionStatus,'plain_schema_unavailable');
  for(const key of ['noCaseBaselineMatches','noCaseSqlSha256','bodyPlanComplete','observedBodySourceField'])assert.equal(result[key],null);
  assert.equal(result.savedPages[0].status,'exact_observation');assert.equal(result.savedPages[1].status,status);
  assert.equal(result.savedPages[1].sourceSchemaReplayed,false);
  assert(!Object.hasOwn(result.savedPages[1],'sourceFields'));assert(!Object.hasOwn(result.savedPages[1],'bodyTypePresent'));
  if(patch)assert.equal(result.savedPages[1].observedAt,patch.observedAt);
  assert.deepEqual(calls,OBJECTS.map(row=>row.role));safe(result);
 }
});
test('changed or missing power page still fails closed even with exact plain schema',async t=>{
 const c=await compiler(t);if(!c)return;const input=fixture();
 const compiled=c.compile({...input,sourceSchemas:undefined,admissionItems:undefined});
 const [power,plain]=compiled.savedPageBindings;
 const profile={...PROFILE,indexDigest:input.index.digest,powerQuerySha256:power.querySha256,powerCacheSha256:power.cacheSha256,
  plainQuerySha256:plain.querySha256,plainCacheSha256:plain.cacheSha256};
 for(const patch of [{observedAt:'2026-11-29T19:51:43.664Z'},null]){
  const {read,calls}=readFixture(input,profile,compiled,{powerList:patch});
  const result=await collectSuv64Replay({readObject:read,compiler:c,now:()=>now,deadline:now+30000},profile);
  assert.equal(result.completed,false);assert.equal(result.status,'exact_power_page_unavailable');
  assert.equal(result.plainSchemaReplayed,true);assert(!Object.hasOwn(result,'admissionReplay'));
  assert.deepEqual(calls,OBJECTS.map(row=>row.role));safe(result);
 }
});
test('pinned quarantine cannot be replaced by an empty safety policy',async t=>{
 if(!await compiler(t))return;
 const files=new Set((await exec('git',['-C',runtime,'ls-tree','-r','--name-only',PROFILE.runtimeSha,'--','apps/web/lib',...EXTRA_SOURCE_PATHS])).stdout.trim().split('\n'));
 await assert.rejects(bundleSuv64Compiler({files,deadline:now+30000,now:()=>now,readSource:async file=>
  file===QUARANTINE?'{"checkedAt":"2026-09-16T15:20:34Z","records":{}}':
  (await exec('git',['-C',runtime,'show',PROFILE.runtimeSha+':'+file],{maxBuffer:2*1024*1024})).stdout}),{code:'bundle_unavailable'});
});
test('another runtime is rejected before any transport is constructed',async()=>{
 await assert.rejects(prepareSuv64Runtime(fileURLToPath(new URL('..',import.meta.url))),{code:'runtime_pin_mismatch'});
});
test('oversized output fails with metadata only and no plaintext diagnostics',()=>{
 const report={completed:true,sourceVerified:true,objectGets:6,private:'PRIVATE'+ 'x'.repeat(LIMIT.outputBytes)};
 const result=boundSuv64Report(report);assert.equal(result.status,'output_limit');assert.equal(result.objectGets,6);
 assert(!Object.hasOwn(result,'private'));safe(result);
});
test('dedicated workflow is push-only, pins runtime and actions, tests before two storage secrets, and uploads only aggregate',async()=>{
 const text=await fs.readFile(new URL('../.github/workflows/japan-suv64-admission-readonly.yml',import.meta.url),'utf8');
 assert(text.includes(MARKER));assert(text.includes('ref: '+PROFILE.runtimeSha));
 assert(text.includes('contents: read'));assert(!text.includes('workflow_dispatch:'));assert(!text.includes('schedule:'));
 assert.equal((text.match(/\$\{\{ secrets\./g)||[]).length,2);
 assert(text.indexOf('--test ')<text.indexOf('secrets.REGCLOUD'));
 assert(text.includes('path: japan-suv64-admission-readonly-report.json'));
 assert(text.includes('actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02'));
 assert.equal(OPERATION,'replay-japan-suv64-admission');
 for(const environment of [{},{GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'replay'},
  {GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'other'}]){
  assert.throws(()=>verifyJapanSuv64Replay({environment}),/replay_invocation/);
 }
});

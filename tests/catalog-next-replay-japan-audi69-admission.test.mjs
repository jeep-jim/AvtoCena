import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {PROFILE,LIMIT,OBJECTS,EXTRA_SOURCE_PATHS,QUARANTINE,prepareAudi69Runtime,bundleAudi69Compiler,
 createAudi69Reader,checkedAudi69Binding,validateAudi69Facts,inspectAudi69SavedPage,collectAudi69Replay,boundAudi69Report}
 from '../scripts/catalog-next/replay-japan-audi69-admission.mjs';
import {verifyJapanAudi69Replay,MARKER,OPERATION,WORKFLOW} from '../scripts/catalog-next/replay-japan-audi69-admission-entry.mjs';
const exec=promisify(execFile),hash=v=>createHash('sha256').update(v).digest('hex');
const now=Date.parse('2026-11-30T02:00:00.000Z'),observedAt='2026-11-30T01:35:00.000Z',modifiedAt='2026-11-30T01:35:01.000Z';
const env={REGCLOUD_S3_ACCESS_KEY_ID:'synthetic_access_key',REGCLOUD_S3_SECRET_ACCESS_KEY:'synthetic_secret_0123456789'};
const runtime=process.env.JAPAN_AUDI69_TEST_RUNTIME??fileURLToPath(new URL('../.japan-audi69-runtime',import.meta.url));
const safe=v=>assert.doesNotMatch(JSON.stringify(v),/PRIVATE|synthetic_secret|authorization|https?:\/\/|"sql"\s*:|"sourceOfferId"\s*:|"sourcePrice"\s*:|"key"\s*:/);
let prepared;
async function compiler(t){
 if(!await fs.stat(runtime).then(s=>s.isDirectory(),()=>false)){t.skip('exact runtime checkout is provided by the isolated workflow');return;}
 prepared??=prepareAudi69Runtime(runtime,{now:()=>now,deadline:now+30000});return prepared;
}
const envelope=(value,lastModified=modifiedAt)=>({value,metadata:{contentSha256:hash(JSON.stringify(value)),lastModified}});
function fixture(){
 const values={fuel:'petrol',powertrainKind:'combustion',engineCc:999,powerHp:95,powerKw:70,icePowerKw:70,drive:'fwd',transmission:'automatic'};
 const fact={make:'Audi',model:'A1',modelId:'PRIVATE_MODEL',variantId:'PRIVATE_VARIANT',revision:'PRIVATE_FACT_REVISION',year:2025,
  trims:['25tfsi'],constraints:{...values},values:{...values},sources:Object.fromEntries(Object.keys(values).map(k=>[k,{kind:'manufacturer',url:'https://example.invalid/PRIVATE_FACTORY'}]))};
 const models={'audi:a1':[fact]},index={version:1,digest:hash(JSON.stringify(models)),models,manifestDigest:'a'.repeat(64),createdAt:'2026-11-29T00:00:00.000Z'};
 return {now,index,editorial:{revision:'PRIVATE_REVISION',entries:{}},
  makes:{page:1,pageSize:500,stale:false,received:1,observedAt,makes:[{make:'AUDI',total:24}]},
  modelRows:[{make:'AUDI',model:'A1',total:24}],
  items:Array.from({length:24},(_,i)=>({table:'stats',id:'PRIVATE_'+i,make:'AUDI',model:'A1',trim:'25 TFSI',year:2025,
   mileageKm:10000,engineCc:999,sourceFuel:'P',sourceTransmission:'AT',sourceDrive:'FF',sourcePower:'95',sourceBody:'',
   finalPriceJpy:1000000,sourcePrice:1000000,currency:'JPY',status:'Sold',chassisCode:'',equipment:'PRIVATE_EQUIPMENT',images:[]}))};
}
function prepareInput(c,input=fixture()){
 const first=c.compile(input);assert.equal(first.status,'needs_models');
 const modelBinding=first.bindings[1];
 input.models={version:1,kind:'ajes-completed-model-directory-v1',policy:'japan-completed-model-directory-v1',
  queryHash:modelBinding.cacheSha256,observedAt,models:input.modelRows,
  pages:[{page:1,received:input.modelRows.length,observedAt,modelsSha256:hash(JSON.stringify(input.modelRows)),queryHash:modelBinding.querySha256}]};
 return input;
}
const savedValue=(items,page=1)=>({schemaVersion:2,stale:false,page,pageSize:24,observedAt,received:items.length,rejected:0,sourceFields:['ID','PW','TIME','ENG_V'],items});
function refillInput(c){
 const input=prepareInput(c);
 input.items=input.items.map((row,i)=>({...row,engineCc:0,trim:'SOURCE GRADE',sourcePower:i<16?'95':'200'}));
 input.secondItems=input.items.map((row,i)=>({...row,id:'PRIVATE_PAGE2_'+i,sourcePower:'95'}));
 return input;
}
function fixtureReader(c,input,changes={}){
 const profile={...PROFILE,indexDigest:input.index.digest,indexContentSha256:hash(JSON.stringify(input.index))};
 const binding={version:1,release:profile.bindingReleaseSha,digest:profile.indexDigest,key:'knowledge/encyclopedia/calculation-indexes/'+profile.indexDigest+'.json'};
 const objects={binding:envelope(binding),index:envelope(input.index),editorial:envelope(input.editorial)};
 const calls=[],bound=new Map();
 const read=async role=>{
  calls.push(role);if(Object.hasOwn(changes,role))return changes[role];if(objects[role])return objects[role];
  const b=bound.get(role);if(role==='makes')return envelope({hash:b.cacheSha256,value:input.makes});
  if(role==='models')return envelope(input.models);
  return envelope({hash:b.cacheSha256,value:savedValue(role==='powerList2'?input.secondItems:input.items,role==='powerList2'?2:1)});
 };
 read.bind=(role,value)=>bound.set(role,checkedAudi69Binding(value,role));return {read,profile,calls};
}
test('fixed fac profile binds the existing readonly index bytes and at most seven capabilities',()=>{
 assert.equal(PROFILE.runtimeSha,'fac85e9fd4ffc9b8cff7aa82484061596a8abb0a');
 assert.equal(PROFILE.runtimeTree,'64e8dc23ac6d41b0b2c57390fe19dd91c1bb1f31');
 assert.equal(PROFILE.indexContentSha256,'66cc4ce64e0469daad2991251f88887dcd3a07cc26510ca1b58696bcea348a3c');
 assert.equal(PROFILE.incidentAt,'2026-11-30T01:36:08.808Z');
 assert.deepEqual(OBJECTS.map(x=>x.role),['binding','index','editorial','makes','models','powerList','powerList2']);assert.equal(LIMIT.objects,7);
});
test('actual compiler preserves fixed make query and derives Audi model/list slots without exposing source names',async t=>{
 const c=await compiler(t);if(!c)return;const input=prepareInput(c),r=c.compile(input);
 assert.equal(r.status,'compiled');assert.equal(r.bindings[0].querySha256,PROFILE.makeQuerySha256);assert.equal(r.bindings[0].cacheSha256,PROFILE.makeCacheSha256);
 for(const b of r.bindings)assert.deepEqual(checkedAudi69Binding(b,b.role),JSON.parse(JSON.stringify(b)));
 assert.equal(r.makeAliasCount,1);assert.equal(r.modelDirectoryRows,1);assert.equal(r.originalRequestInputsAttested,false);assert.equal(r.liveEpochMatched,null);
 assert.equal(r.purpose,'saved_current_mechanism_replay');assert.equal(r.replayClock,new Date(now).toISOString());assert.equal(r.historicalInputSnapshotVerified,false);
 assert.equal(c.sourceAudit.evaluationClock,r.replayClock);
 assert.throws(()=>c.compile({...input,now:now+1}),{code:'compile_unavailable'});
 assert(!JSON.stringify(r).includes('PRIVATE'));assert.equal(c.sourceAudit.quarantineSha256,PROFILE.quarantineSha256);
});
test('actual full admission and repeated annual prefix keep a consistent public factory fixture stable',async t=>{
 const c=await compiler(t);if(!c)return;const input=prepareInput(c),before=JSON.stringify(input);
 const r=c.compile({...input,observedAt}).admissionReplay;
 assert.equal(r.completed,true);assert.equal(r.stages.admitted.rows,24);assert.equal(r.stages.firstSafe.knownPowerFilterMatches,24);
 assert.equal(r.transitions.repeatAnnual.changed,0);assert.equal(r.prefixGuardSimulation.powerMismatchRows,0);
 assert.equal(r.sourceInputsUnchanged,true);assert.equal(JSON.stringify(input),before);
 assert.equal(r.actualCurrencyRateReplayed,false);assert.equal(r.pricingPerformed,false);assert.equal(r.displayIdentityReplayed,false);
 assert.equal(r.finalPostPricingGuardReplayed,false);safe(r);
 assert.equal(r.replayAt,new Date(now).toISOString());assert.equal(r.sourceObservedAt,observedAt);
});
test('post-admission editorial drive creates a real repeat-annual power transition, with no raw values',async t=>{
 const c=await compiler(t);if(!c)return;const input=prepareInput(c);input.items=input.items.slice(0,1);
 input.items[0].sourceDrive='AWD';input.items[0].sourcePower='150';
 const id='ajes-stats-'+input.items[0].id;
 input.editorial.entries[id]={id,market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:input.items[0].id,status:'visible',title:'',photos:null,specifications:{drive:'fwd'}};
 const r=c.compile({...input,observedAt}).admissionReplay;
 assert.equal(r.completed,true);assert.equal(r.transitions.repeatAnnual.changed,1);assert.equal(r.transitions.repeatAnnual.effectiveChanged,1);
 assert.equal(r.prefixGuardSimulation.powerMismatchRows,1);assert.equal(r.transitions.repeatAnnual.pairs.supplier__local,1);safe(r);
});
test('same-ID heterogeneous source power is diagnosed before and after the exact pricing-subset Map merge',async t=>{
 const c=await compiler(t);if(!c)return;const input=prepareInput(c);input.index.models={};input.index.digest=hash('{}');
 input.items=input.items.slice(0,2);for(const lot of input.items){lot.id='PRIVATE_DUPLICATE';lot.engineCc=0;lot.trim='SOURCE GRADE';}
 input.items[0].sourcePower='110';input.items[1].sourcePower='150';
 const r=c.compile({...input,observedAt}).admissionReplay;
 assert.equal(r.completed,true);assert.equal(r.duplicateSummary.groups,1);assert.equal(r.duplicateSummary.heterogeneousPowerGroups,1);
 assert.equal(r.stages.pricingEligible.rows,0);assert.equal(r.prefixGuardSimulation.powerMismatchRows,1);
 assert.equal(r.duplicateSummary.baselineGuardMismatchRows,1);safe(r);
});
test('construction exceptions report only a finite stage and class, never payload or error text',async t=>{
 const c=await compiler(t);if(!c)return;const input=prepareInput(c);input.items=input.items.slice(0,1);delete input.items[0].finalPriceJpy;
 const r=c.compile({...input,observedAt}).admissionReplay;assert.equal(r.completed,false);assert.equal(r.status,'stage_failed');
 assert.equal(r.failure.stage,'admission');assert.equal(r.failure.failedRows,1);assert.equal(r.failure.rowsProcessed,0);safe(r);
});
test('real collector reads exactly six bound objects and reports a mechanism replay rather than historical attestation',async t=>{
 const c=await compiler(t);if(!c)return;const input=prepareInput(c),before=JSON.stringify(input),f=fixtureReader(c,input);
 const r=await collectAudi69Replay({readObject:f.read,compiler:c,now:()=>now,deadline:now+30000},f.profile);
 assert.equal(r.completed,true);assert.equal(r.status,'saved_mechanism_match');assert.equal(r.savedPage.status,'saved_mechanism_match');
 assert.equal(r.completionScope,'saved_current_two_K_source_pages_prefix_mechanism_only');assert.equal(r.directoriesAfterIncident,false);
 assert.equal(r.purpose,'saved_current_mechanism_replay');assert.equal(r.historicalInputSnapshotVerified,false);
 assert.equal(r.savedPage.observationBeforeIncident,true);assert.equal(r.savedPage.observationAfterIncident,false);
 assert.equal(r.facts.configuredIndexBindingVerified,true);assert.equal(r.facts.originalRequestInputsAttested,false);
 assert.equal(r.compiled.admissionReplay.stages.admitted.rows,24);assert.equal(JSON.stringify(input),before);safe(r);
 assert.equal(r.compiled.refill.sourcePage2Required,false);assert.equal(r.compiled.refill.refillRowsBeforePublicProjection,24);
 assert.deepEqual(f.calls,OBJECTS.slice(0,6).map(x=>x.role));assert(Buffer.byteLength(JSON.stringify(r))<LIMIT.outputBytes);
});
test('current and at most three previous entries require the complete cache hash, real observation and seven-day retention',async t=>{
 const c=await compiler(t);if(!c)return;const input=prepareInput(c),b=c.compile(input).bindings[2],v=savedValue(input.items);
 const r=inspectAudi69SavedPage(envelope({hash:'0'.repeat(64),value:v,previous:[{hash:b.cacheSha256,value:v}]}),b,{now});
 assert.equal(r.report.position,1);assert.equal(r.report.fullQueryHashMatched,true);assert.equal(r.report.freshAtIncident,true);assert.equal(r.items,v.items);safe(r.report);
 for(const value of ['2026-11-30T01:36:08.809Z','2026-11-30T01:06:08.808Z']){
  const x=inspectAudi69SavedPage(envelope({hash:b.cacheSha256,value:{...v,observedAt:value}}),b,{now});
  assert.equal(x.report.status,'saved_mechanism_match');assert.equal(x.report.freshAtIncident,false);assert.equal(x.report.retainedAtRead,true);
  assert.equal(x.report.observationAfterIncident,Date.parse(value)>Date.parse(PROFILE.incidentAt));
  assert.equal(x.report.ageAtIncidentMs,Date.parse(PROFILE.incidentAt)-Date.parse(value));assert.equal(x.report.ageAtReadMs,now-Date.parse(value));
  assert.equal(x.observedAt,value);assert.equal(x.items,v.items);assert.equal(x.report.historicalInputSnapshotVerified,false);safe(x.report);
 }
 for(const [patch,status]of [[{observedAt:new Date(now+1).toISOString()},'observation_after_read'],[{observedAt:new Date(now-7*86400000).toISOString()},'expired_at_read'],[{stale:true},'invalid'],[{partial:true},'invalid'],[{page:2},'invalid'],[{pageSize:48},'invalid']]){
  const x=inspectAudi69SavedPage(envelope({hash:b.cacheSha256,value:{...v,...patch}}),b,{now});assert.equal(x.report.status,status);assert.equal(x.items,undefined);safe(x.report);
 }
 assert.equal(inspectAudi69SavedPage(envelope({hash:'0'.repeat(64),value:v}),b,{now}).report.status,'hash_not_retained');
 assert.throws(()=>inspectAudi69SavedPage(envelope({hash:b.cacheSha256,value:v,previous:Array(4).fill({hash:'0'.repeat(64),value:v})}),b,{now}),{code:'saved_page_invalid'});
 assert.throws(()=>inspectAudi69SavedPage(envelope({hash:b.cacheSha256,value:v,previous:[{hash:b.cacheSha256,value:v}]}),b,{now}),{code:'saved_page_invalid'});
});
test('post-incident directories and exact saved LIST replay at one captured current clock with honest comparison flags',async t=>{
 const c=await compiler(t);if(!c)return;const input=prepareInput(c),after='2026-11-30T01:53:36.000Z';
 input.makes.observedAt=after;input.models.observedAt=after;input.models.pages[0].observedAt=after;
 const bindings=c.compile(input).bindings,before=JSON.stringify(input),saved={...savedValue(input.items),observedAt:after};
 const f=fixtureReader(c,input,{makes:envelope({hash:bindings[0].cacheSha256,value:input.makes},after),
  models:envelope(input.models,after),powerList:envelope({hash:bindings[2].cacheSha256,value:saved},after)});
 let clock=now;const read=async role=>{clock+=1000;return f.read(role);};read.bind=f.read.bind;
 const r=await collectAudi69Replay({readObject:read,compiler:c,now:()=>clock,deadline:now+30000},f.profile);
 assert.equal(r.completed,true);assert.equal(r.status,'saved_mechanism_match');assert.equal(r.directoriesAfterIncident,true);
 assert.equal(r.capturedAt,new Date(now).toISOString());assert.equal(r.replayClock,r.capturedAt);assert.equal(r.compiled.replayClock,r.capturedAt);
 assert.equal(r.compiled.admissionReplay.replayAt,r.capturedAt);assert.equal(r.compiled.admissionReplay.sourceObservedAt,after);
 assert.equal(r.compiled.admissionReplay.stages.admitted.rows,24);assert.equal(r.savedPage.ageAtReadMs,now-Date.parse(after));
 assert.equal(r.savedPage.observationAfterIncident,true);assert.equal(r.savedPage.freshAtIncident,false);assert.equal(r.savedPage.cacheEnvelopeModifiedAfterIncident,true);
 assert.equal(r.originalRequestInputsAttested,false);assert.equal(r.historicalInputSnapshotVerified,false);
 assert.deepEqual(r.directorySnapshots.map(x=>[x.role,x.modifiedAfterIncident,x.observationAfterIncident,x.retainedAtRead]),
  [['makes',true,true,true],['models',true,true,true]]);
 assert.equal(r.directorySnapshots[1].pageObservationsAfterIncident,1);
 assert.equal(JSON.stringify(input),before);assert.deepEqual(f.calls,OBJECTS.slice(0,6).map(x=>x.role));safe(r);
 assert(Buffer.byteLength(JSON.stringify(r))<LIMIT.outputBytes);
});
test('current directory purpose still rejects future observations, expired directories and metadata newer than the captured clock',async t=>{
 const c=await compiler(t);if(!c)return;
 for(const role of ['makes','models'])for(const value of [new Date(now+1).toISOString(),new Date(now-7*86400000).toISOString()]){
  const input=prepareInput(c);input[role].observedAt=value;if(role==='models')input.models.pages[0].observedAt=value;
  const f=fixtureReader(c,input),r=await collectAudi69Replay({readObject:f.read,compiler:c,now:()=>now,deadline:now+30000},f.profile);
  assert.equal(r.completed,false);assert.equal(r.status,role+'_unavailable');assert.equal(f.calls.length,role==='makes'?4:5);
  assert.equal(r.historicalInputSnapshotVerified,false);safe(r);
 }
 const input=prepareInput(c),binding=c.compile(input).bindings[0];
 const f=fixtureReader(c,input,{makes:envelope({hash:binding.cacheSha256,value:input.makes},new Date(now+1).toISOString())});
 await assert.rejects(collectAudi69Replay({readObject:f.read,compiler:c,now:()=>now+1000,diagnosticNow:now,deadline:now+30000},f.profile),{code:'metadata_unavailable'});
 assert.equal(f.calls.length,4);
});
test('overwritten or absent target is unavailable without another source, slot or page request',async t=>{
 const c=await compiler(t);if(!c)return;const input=prepareInput(c);
 for(const change of [null,envelope({hash:'0'.repeat(64),value:savedValue(input.items)})]){
  const f=fixtureReader(c,input,{powerList:change});const r=await collectAudi69Replay({readObject:f.read,compiler:c,now:()=>now,deadline:now+30000},f.profile);
  assert.equal(r.completed,false);assert.equal(r.status,'saved_power_page_unavailable');assert(!r.compiled.admissionReplay);assert.equal(f.calls.length,6);safe(r);
 }
});
test('self digest plus exact index raw bytes are mandatory; snapshots written after the incident fail closed',async t=>{
 const c=await compiler(t);if(!c)return;const input=prepareInput(c),f=fixtureReader(c,input),raw={};
 for(const role of ['binding','index','editorial'])raw[role]=await f.read(role);
 assert.equal(validateAudi69Facts(raw,f.profile).index,input.index);
 const modified=structuredClone(raw);modified.index.metadata.contentSha256='0'.repeat(64);
 assert.throws(()=>validateAudi69Facts(modified,f.profile),{code:'index_binding'});
 const changed=structuredClone(raw);changed.index.value.models['audi:a1'][0].values.powerHp=111;
 assert.throws(()=>validateAudi69Facts(changed,f.profile),{code:'index_binding'});
 for(const role of ['binding','index','editorial']){
  const newer=structuredClone(raw);newer[role].metadata.lastModified='2026-11-30T01:36:09.000Z';
  assert.throws(()=>validateAudi69Facts(newer,f.profile),{code:'snapshot_after_incident'});
 }
 const absent=structuredClone(raw);delete absent.index.metadata.lastModified;assert.throws(()=>validateAudi69Facts(absent,f.profile),{code:'metadata_unavailable'});
 const overlong=structuredClone(raw);overlong.editorial.value.revision='x'.repeat(129);
 assert.throws(()=>validateAudi69Facts(overlong,f.profile),{code:'editorial_invalid'});
});
test('conditional page2 replays its entire source batch and fills exactly eight remaining positions without a third GET',async t=>{
 const c=await compiler(t);if(!c)return;const input=refillInput(c),before=JSON.stringify(input),f=fixtureReader(c,input);
 const r=await collectAudi69Replay({readObject:f.read,compiler:c,now:()=>now,deadline:now+30000},f.profile);
 assert.equal(r.completed,true);assert.equal(r.status,'saved_mechanism_match');assert.deepEqual(f.calls,OBJECTS.map(x=>x.role));
 assert.equal(r.compiled.sourcePageReplays.length,2);assert.equal(r.compiled.sourcePageReplays[0].replay.stages.selectedKnown.rows,16);
 assert.equal(r.compiled.sourcePageReplays[1].replay.stages.selectedKnown.rows,24);
 assert.equal(r.compiled.refill.sourcePage2Required,true);assert.equal(r.compiled.refill.sourcePage2Replayed,true);
 assert.equal(r.compiled.refill.refillRowsBeforePublicProjection,24);assert.equal(r.compiled.refill.page1RowsTaken,16);
 assert.equal(r.compiled.refill.page2RowsTaken,8);assert.equal(r.compiled.refill.unusedPrefixRows,16);
 assert.equal(r.compiled.refill.nextUnreplayedPosition,null);assert.equal(r.compiled.refill.guardsCheckedSeparatelyPerSourcePage,true);
 assert.equal(r.compiled.refill.entireSelectedSourceBatchCheckedBeforeTake,true);assert.equal(r.compiled.refill.publicProjectionReplayed,false);
 assert.equal(r.savedPages.length,2);assert.equal(r.savedPages[1].sourcePage,2);assert.equal(r.savedPages[1].sourcePhase,'k');
 assert.notEqual(r.savedPages[0].querySha256,r.savedPages[1].querySha256);assert.notEqual(r.savedPages[0].cacheSha256,r.savedPages[1].cacheSha256);
 assert.equal(JSON.stringify(input),before);safe(r);assert(Buffer.byteLength(JSON.stringify(r))<LIMIT.outputBytes);
 const full={version:1,kind:'japan-audi69-saved-admission-v1',runtimeSha:PROFILE.runtimeSha,runtimeTree:PROFILE.runtimeTree,
  failedRunId:PROFILE.failedRunId,incidentAt:PROFILE.incidentAt,sourceVerified:true,observedAt:new Date(now).toISOString(),
  attribution:'saved_current_inputs_with_fixed_baseline_facts_not_incident_request_reconstruction',liveEpochMatched:null,
  sourceScope:'saved_directories_and_Audi_K_source_page1_plus_page2_if_prefix_refill_needs_it_each_slot_max4_retained_under_7d',
  objectGets:7,acceptedResponseBytes:LIMIT.indexBytes+LIMIT.editorialBytes+4*LIMIT.cacheBytes,decodedBytes:LIMIT.indexBytes,
  objectEvidence:OBJECTS.map(x=>({role:x.role,contentSha256:'f'.repeat(64),lastModified:modifiedAt,receivedBytes:x.maxBytes,decodedBytes:x.maxBytes})),
  supplierRequests:0,hostRequests:0,storageWrites:0,bucketListings:0,historyReads:0,...r};
 const bytes=Buffer.byteLength(JSON.stringify(full)+'\n');assert(bytes<=LIMIT.outputBytes);
 assert.equal(boundAudi69Report(full),full);safe(full);t.diagnostic('bounded two-page report bytes '+bytes);
});
test('cross-page duplicate power stays separate from the actual per-source-page ID guards',async t=>{
 const c=await compiler(t);if(!c)return;const input=refillInput(c);
 input.secondItems[0].id=input.items[0].id;input.secondItems[0].sourcePower='110';
 const f=fixtureReader(c,input),r=await collectAudi69Replay({readObject:f.read,compiler:c,now:()=>now,deadline:now+30000},f.profile);
 assert.equal(r.compiled.refill.prefixGuardPassed,true);assert.equal(r.compiled.refill.crossPageDuplicateGroups,1);
 assert.equal(r.compiled.refill.crossPageHeterogeneousPowerGroups,1);assert.equal(r.compiled.refill.duplicateIdsInRefill,1);
 for(const page of r.compiled.sourcePageReplays){assert.equal(page.replay.prefixGuardSimulation.powerMismatchRows,0);assert.equal(page.replay.duplicateSummary.groups,0);}
 assert.equal(r.compiled.refill.deduplicationApplied,false);assert.equal(f.calls.length,7);safe(r);
});
test('a repeat-annual mismatch beyond the eight taken positions still blocks the second source batch',async t=>{
 const c=await compiler(t);if(!c)return;const input=refillInput(c),last=input.secondItems[23];
 Object.assign(last,{engineCc:999,trim:'25 TFSI',sourceDrive:'AWD',sourcePower:'150'});
 const id='ajes-stats-'+last.id;
 input.editorial.entries[id]={id,market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:last.id,status:'visible',title:'',photos:null,specifications:{drive:'fwd'}};
 const f=fixtureReader(c,input),r=await collectAudi69Replay({readObject:f.read,compiler:c,now:()=>now,deadline:now+30000},f.profile);
 assert.equal(r.completed,true);assert.equal(r.compiled.sourcePageReplays[1].replay.transitions.repeatAnnual.changed,1);
 assert.equal(r.compiled.sourcePageReplays[1].replay.prefixGuardSimulation.powerMismatchRows,1);
 assert.equal(r.compiled.refill.prefixGuardPassed,false);assert.equal(r.compiled.refill.refillRowsBeforePublicProjection,null);
 assert.equal(r.compiled.refill.status,'source_batch_guard_or_stage_failed');assert.equal(f.calls.length,7);safe(r);
});
test('missing, wrong-hash and wrong-page second slots stop at seven GET with no alternate slot or third page',async t=>{
 const c=await compiler(t);if(!c)return;
 for(const mode of ['missing','wrong_hash','wrong_page']){
  const input=refillInput(c),binding=c.compile({...input,observedAt}).bindings[3];
  const change=mode==='missing'?null:envelope({hash:mode==='wrong_hash'?'0'.repeat(64):binding.cacheSha256,
   value:savedValue(input.secondItems,mode==='wrong_page'?3:2)});
  const f=fixtureReader(c,input,{powerList2:change}),r=await collectAudi69Replay({readObject:f.read,compiler:c,now:()=>now,deadline:now+30000},f.profile);
  assert.equal(r.completed,false);assert.equal(r.status,'saved_power_page2_unavailable');assert.equal(f.calls.length,7);
  assert.equal(r.compiled.sourcePageReplays.length,1);assert.equal(r.historicalInputSnapshotVerified,false);safe(r);
 }
});
test('short first pages and first-page guard failures cannot authorize a second GET; insufficient page2 cannot authorize a third',async t=>{
 const c=await compiler(t);if(!c)return;
 const short=refillInput(c);short.items=short.items.slice(0,8);
 const firstFailure=refillInput(c);firstFailure.items[1].id=firstFailure.items[0].id;firstFailure.items[1].sourcePower='110';
 for(const input of [short,firstFailure]){
  const f=fixtureReader(c,input),r=await collectAudi69Replay({readObject:f.read,compiler:c,now:()=>now,deadline:now+30000},f.profile);
  assert.equal(r.completed,true);assert.equal(r.compiled.refill.sourcePage2Required,false);assert.equal(f.calls.length,6);safe(r);
 }
 const input=refillInput(c);input.secondItems=input.secondItems.map((row,i)=>({...row,sourcePower:i<2?'95':'200'}));
 const f=fixtureReader(c,input),r=await collectAudi69Replay({readObject:f.read,compiler:c,now:()=>now,deadline:now+30000},f.profile);
 assert.equal(r.completed,true);assert.equal(r.compiled.refill.refillRowsBeforePublicProjection,18);
 assert.equal(r.compiled.refill.status,'bounded_prefix_page_incomplete');assert.equal(r.compiled.refill.nextUnreplayedPosition.sourcePage,3);
 assert.equal(r.compiled.refill.nextUnreplayedPosition.sourcePhase,'k');assert.equal(f.calls.length,7);safe(r);
});
test('transport allows only the fixed sequence and derived keys, GET, no redirects and no eighth request',async t=>{
 const c=await compiler(t);if(!c)return;const input=refillInput(c),bindings=c.compile({...input,observedAt}).bindings;
 const calls=[],counters={objectGets:0,acceptedResponseBytes:0,decodedBytes:0};
 const read=createAudi69Reader({environment:env,now:()=>now,deadline:now+30000,counters,fetcher:async(url,init)=>{
  calls.push({url,init});return new Response('{}',{headers:{'last-modified':new Date(modifiedAt).toUTCString(),'content-length':'2'}});
 }});
 await assert.rejects(read('powerList'),{code:'object_limit'});assert.equal(calls.length,0);
 for(const role of ['binding','index','editorial'])await read(role);
 for(const b of bindings){read.bind(b.role,b);await read(b.role);}
 await assert.rejects(read('powerList2'),{code:'object_limit'});assert.equal(calls.length,7);assert.equal(counters.objectGets,7);
 for(const {url,init}of calls){assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(url.search,'');assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.headers['accept-encoding'],'identity');}
 assert.equal(counters.objectEvidence.length,7);assert(counters.objectEvidence.every(x=>x.contentSha256===hash('{}')));
 for(const b of bindings){assert.throws(()=>checkedAudi69Binding({...b,key:b.key+'/../other'},b.role),{code:'query_binding_mismatch'});assert.throws(()=>checkedAudi69Binding({...b,slot:b.slot+1},b.role),{code:'query_binding_mismatch'});}
});
test('transport bounds missing metadata, wrong status, oversized declared body and a stalled body',async()=>{
 for(const response of [new Response('{}'),new Response('{}',{status:302}),new Response('{}',{headers:{'last-modified':new Date(modifiedAt).toUTCString(),'content-length':String(LIMIT.bindingBytes+1)}})]){
  const read=createAudi69Reader({environment:env,now:()=>now,deadline:now+30000,counters:{objectGets:0,acceptedResponseBytes:0,decodedBytes:0},fetcher:async()=>response});
  await assert.rejects(read('binding'),e=>['metadata_unavailable','transport_unavailable','object_limit'].includes(e.code));
 }
 const read=createAudi69Reader({environment:env,deadline:Date.now()+30,counters:{objectGets:0,acceptedResponseBytes:0,decodedBytes:0},
  fetcher:async()=>new Response(new ReadableStream({start(){}}),{headers:{'last-modified':new Date(modifiedAt).toUTCString()}})});
 await assert.rejects(read('binding'),{code:'deadline'});
});
test('exact quarantine and runtime are required; no generic module or I/O capability can enter the VM',async t=>{
 const c=await compiler(t);if(!c)return;
 assert.equal(c.sourceAudit.extraSourcePaths.length,4);assert(c.sourceAudit.extraSourcePaths.includes(QUARANTINE));
 const files=new Set((await exec('git',['-C',runtime,'ls-tree','-r','--name-only',PROFILE.runtimeSha,'--','apps/web/lib',...EXTRA_SOURCE_PATHS])).stdout.trim().split('\n'));
 await assert.rejects(bundleAudi69Compiler({files,now:()=>now,deadline:now+30000,readSource:async file=>file===QUARANTINE?'{}':(await exec('git',['-C',runtime,'show',PROFILE.runtimeSha+':'+file],{maxBuffer:2*1024*1024})).stdout}),{code:'bundle_unavailable'});
 await assert.rejects(prepareAudi69Runtime(fileURLToPath(new URL('..',import.meta.url))),{code:'runtime_pin_mismatch'});
});
test('oversized output becomes fixed metadata without the private input',()=>{
 const r=boundAudi69Report({completed:true,objectGets:6,private:'PRIVATE'+'x'.repeat(LIMIT.outputBytes)});
 assert.equal(r.status,'output_limit');assert.equal(r.completed,false);safe(r);
});
test('new marker schema and workflow are isolated, push-only, pinned and upload only a sanitized report',async()=>{
 const w=await fs.readFile(new URL('../.github/workflows/japan-audi69-admission-readonly.yml',import.meta.url),'utf8');
 assert(w.includes(MARKER));assert(w.includes('ref: '+PROFILE.runtimeSha));assert(w.includes('contents: read'));
 assert(!w.includes('workflow_dispatch:'));assert(!w.includes('schedule:'));assert.equal((w.match(/\$\{\{ secrets\./g)||[]).length,2);
 assert(w.indexOf('--test ')<w.indexOf('secrets.REGCLOUD'));assert(w.includes('path: japan-audi69-admission-readonly-report.json'));
 assert(w.includes('JAPAN_AUDI69_TEST_RUNTIME:'));assert(w.includes('actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02'));
 assert.equal(OPERATION,'replay-japan-audi69-admission');
 for(const environment of [{},{GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'replay'}])assert.throws(()=>verifyJapanAudi69Replay({environment}),/replay_invocation/);
});

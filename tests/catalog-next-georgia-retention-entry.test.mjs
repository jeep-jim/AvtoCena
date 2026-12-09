import {GEORGIA_GALLERY_EXACT_SOURCE_PROOF as gallery,georgiaGalleryBindingReady} from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import {isJapanDriveCountProfile,JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF as driveCount} from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import {isJapanDrivePageFillProfile,JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF as drivePageFill} from '../scripts/catalog-next/japan-drive-page-fill-code-scope.mjs';
import {isEuropeLocalProfile,EUROPE_LOCAL_EXACT_SOURCE_PROOF as europe} from '../scripts/catalog-next/europe-local-code-scope.mjs';
import {isJapanDrivePageFillEuropeProfile,JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF as combined,
 JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN as historicalEurope}
 from '../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
import {EUROPE_MODEL_SEARCH_RETAINED_SERVING_PLAN as historicalCombined,isEuropeModelSearchProfile}
 from '../scripts/catalog-next/europe-model-search-code-scope.mjs';
import {plan as modelSearchPlan} from './helpers/europe-model-search-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {georgiaEntryFixture,pair} from './helpers/georgia-entry-fixture.mjs';
import {createParserMarketLeaseManager} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {createGeorgiaRetentionPinReader} from '../scripts/catalog-next/georgia-retention-entry.mjs';
import {GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-presentation-code-scope.mjs';
import {GEORGIA_UI_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,georgiaRecommendationsBindingReady} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF,JAPAN_DRIVE_RETAINED_SERVING_PLAN,JAPAN_DRIVE_CODE_PATHS,japanDriveBindingReady} from '../scripts/catalog-next/japan-drive-code-scope.mjs';

const galleryPlan=JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/georgia-gallery-code-serving-plan.json',import.meta.url),'utf8'));
const drivePlan={...JAPAN_DRIVE_RETAINED_SERVING_PLAN,...Object.fromEntries(['runtimeSha','runtimeTree','retainedRuntime','runtimeDiffSha256'].map(key=>[key,JAPAN_DRIVE_EXACT_SOURCE_PROOF[key]])),runtimeFiles:[...JAPAN_DRIVE_CODE_PATHS]};
const servingPlanFor=runtime=>runtime===gallery.runtimeSha?galleryPlan:runtime===JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha?drivePlan
 :runtime===combined.runtimeSha?historicalCombined:runtime===modelSearchPlan.runtimeSha?modelSearchPlan:historicalEurope;
const selectedChild=plan=>isEuropeModelSearchProfile(plan)?[JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha,driveCount.runtimeSha,europe.runtimeSha,combined.runtimeSha,modelSearchPlan.runtimeSha]
 :isJapanDrivePageFillEuropeProfile(plan)?[JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha,driveCount.runtimeSha,europe.runtimeSha,combined.runtimeSha]
 :isEuropeLocalProfile(plan)?[JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha,driveCount.runtimeSha,europe.runtimeSha]
 :isJapanDrivePageFillProfile(plan)?[JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha,driveCount.runtimeSha,drivePageFill.runtimeSha]
 :isJapanDriveCountProfile(plan)?[JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha,driveCount.runtimeSha]
 :[gallery.runtimeSha,JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha].includes(plan.runtimeSha)?[plan.runtimeSha]:[];

const fixture=(t,options={})=>georgiaEntryFixture(t,{retention:true,generations:3,...options});
const run=(f,overrides={})=>f.retention.runGeorgiaNativeRetention({root:f.root,environment:f.environment,...f.deps,...overrides});
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const recommendations=georgiaRecommendationsBindingReady()?GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha:null;

test('retention removes only the retired generation and its complete two-provider archive; accepted and rollback stay exact',async t=>{
 const f=await fixture(t),beforeAccepted=await f.state.read('accepted'),beforeIntent=await f.state.read('intent'),progress=[];
 const protectedRoots=f.references.slice(1).flatMap(ref=>[f.model.generationRoot(ref.generationId)+'/',ref.sourceRoot]);
 const protectedObjects=new Map([...f.objects].filter(([key])=>protectedRoots.some(root=>key.startsWith(root))));
 const report=await run(f,{onProgress:async value=>progress.push(value)});
 assert.equal(report.completed,true,report.errorCode);assert.equal(report.status,'complete');assert.equal(report.collected,1);
 assert.equal(report.completionReceiptsWritten,1);assert(report.deletedObjects>0);assert.equal(report.deletedObjects,f.deleted.length);
 assert.equal(report.providerRequests+report.applicationBuilds+report.acceptedStateWrites+report.intentStateWrites,0);
 assert.equal(report.leaseReleased,true);assert.deepEqual([...f.retired],[f.references[0].generationId]);
 assert.equal((await f.state.read('accepted')).sha256,beforeAccepted.sha256);assert.equal((await f.state.read('intent')).sha256,beforeIntent.sha256);
 for(const [key,value]of protectedObjects)assert.deepEqual(f.objects.get(key),value,key);
 const retiredRoot=f.references[0].sourceRoot;
 assert(f.deleted.some(key=>key.startsWith(retiredRoot+'providers/autopapa_georgia_open/')));
 assert(f.deleted.some(key=>key.startsWith(retiredRoot+'providers/myauto_georgia_list/')));
 assert(![...f.objects.keys()].some(key=>key.startsWith(retiredRoot)));
 assert(![...f.objects.keys()].some(key=>key.startsWith(f.model.generationRoot(f.references[0].generationId)+'/')));
 assert(f.objects.has(f.prior.reference.sourceRoot+'collection.json'),'unreferenced but never accepted archives are not swept by this follower');
 assert.doesNotMatch(JSON.stringify({report,progress}),/synthetic-key|synthetic-secret|raw\/|catalog\/market-rebuild|private-payload/);
 const again=await run(f);assert.equal(again.completed,true,again.errorCode);assert.equal(again.status,'nothing_to_retire');
 assert.equal(again.hostSessions,0);assert.equal(again.deletedObjects,0);assert.equal(again.enqueue.completedReceiptsSkipped,1);
});

for(const [name,successor]of [['C4',null],['C5',GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha],['C6',GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha],['C7',GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha],['Japan',JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha],
 ...(recommendations?[['Georgia recommendations',recommendations]]:[]),
 ...(japanDriveBindingReady()?[['Japan drive',JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha]]:[]),
 ...(georgiaGalleryBindingReady()?[['Georgia gallery',gallery.runtimeSha]]:[]),['575',combined.runtimeSha],['model-search',modelSearchPlan.runtimeSha]])
test('retention continues on accepted '+name+' and binds every later cleanup observation to that runtime',async t=>{
 const servingCodePlan=servingPlanFor(successor),f=await fixture(t,{servingCodePlan}),runtime=successor??f.plan.runtimeSha,observations=[];
 if(name==='575')assert.equal(isJapanDrivePageFillEuropeProfile(servingCodePlan),true);
 if(name==='model-search')assert.equal(isEuropeModelSearchProfile(servingCodePlan),true);
 const beforeAccepted=await f.state.read('accepted'),beforeIntent=await f.state.read('intent');
 f.setRuntime(runtime);f.hooks.host=(method,params)=>{if(method==='observe')observations.push(structuredClone(params));};
 const report=await run(f);
 assert.equal(report.completed,true,report.errorCode);assert.equal(report.status,'complete');assert.equal(report.collected,1);
 assert.equal(report.servingRuntimeSha,runtime);assert.equal(report.leaseReleased,true);
 assert.deepEqual(observations[0],{runtimeShas:[f.plan.runtimeSha,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha,
  ...(recommendations?[recommendations]:[]),...selectedChild(servingCodePlan)]});
 assert(observations.length>=2);for(const parameters of observations.slice(1))assert.deepEqual(parameters,{runtimeSha:runtime});
 assert.deepEqual([...f.retired],[f.references[0].generationId]);assert(report.deletedObjects>0);
 assert.equal((await f.state.read('accepted')).sha256,beforeAccepted.sha256);
 assert.equal((await f.state.read('intent')).sha256,beforeIntent.sha256);
 assert.equal(report.providerRequests+report.applicationBuilds+report.acceptedStateWrites+report.intentStateWrites,0);
});

for(const [name,servingCodePlan,unselected]of [['Japan',drivePlan,gallery.runtimeSha],['gallery',galleryPlan,JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha]])
test(name+' selection refuses the other sibling before pins or deletions',
 {skip:!georgiaGalleryBindingReady()||!japanDriveBindingReady()},async t=>{
 const f=await fixture(t,{servingCodePlan}),beforeAccepted=await f.state.read('accepted'),beforeIntent=await f.state.read('intent');
 f.setRuntime(unselected);const report=await run(f);
 assert.equal(report.completed,false);assert.equal(report.status,'needs_reconciliation');
 assert.equal(report.leaseReleased,true);assert.equal(f.deleted.length,0);assert.equal(f.retired.size,0);
 assert(!f.events.some(event=>event.kind==='host'&&['pins','retire'].includes(event.method)));
 assert.equal((await f.state.read('accepted')).sha256,beforeAccepted.sha256);
 assert.equal((await f.state.read('intent')).sha256,beforeIntent.sha256);
});

test('foreign or malformed serving observations cannot reach reader pins or retirement',async t=>{
 for(const patch of [{version:2},{kind:'green-host-observation-v1'},{runtimeSha:'f'.repeat(40)},{runtimeSha:null},
  {runtimeSha:'763093f8051af92d5cfb98b400006ca1548c386a'},
  {runtimeSha:'8f3d234952bc832bbf9327f154d4c9bd2791814b'},
  {runtimeSha:'fe1c5d65c3d13c36877768dab91140cc3f211c40'}])await t.test(JSON.stringify(patch),async t=>{
  const f=await fixture(t);
  f.hooks.observe=()=>({version:1,kind:'georgia-host-observation-v1',runtimeSha:GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha,
   pointer:f.pointer(),pointerSha256:'e'.repeat(64),...patch});
  const report=await run(f);
  assert.equal(report.completed,false);assert.equal(report.status,'needs_reconciliation');
  assert.equal(report.errorCode,'georgia_retention_native_serving_runtime_observation');
  assert.equal(report.leaseReleased,true);assert.equal(f.deleted.length,0);assert.equal(f.retired.size,0);
  assert(!f.events.some(event=>event.kind==='host'&&['pins','retire'].includes(event.method)));
 });
});

for(const [name,runtime,previous]of [['C6',GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha],
 ['C7',GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha],
 ['Japan',JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha],
 ...(recommendations?[['Georgia recommendations',recommendations,JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha]]:[]),
 ...(japanDriveBindingReady()?[['Japan drive',JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha]]:[]),
 ...(georgiaGalleryBindingReady()?[['Georgia gallery',gallery.runtimeSha,GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha]]:[]),
 ['575',combined.runtimeSha,europe.runtimeSha],['model-search',modelSearchPlan.runtimeSha,combined.runtimeSha]])
test('a serving '+name+' runtime change after selection stops the collector before host or REG deletion',async t=>{
 const f=await fixture(t,{servingCodePlan:servingPlanFor(runtime)});f.setRuntime(runtime);let observations=0;
 f.hooks.host=method=>{if(method==='observe'&&++observations===2)f.setRuntime(previous);};
 const beforeAccepted=await f.state.read('accepted'),report=await run(f);
 assert.equal(observations,2);assert.equal(report.completed,false);assert.equal(report.status,'needs_reconciliation');
 assert.equal(report.leaseReleased,true);assert.equal(f.deleted.length,0);assert.equal(f.retired.size,0);
 assert.equal((await f.state.read('accepted')).sha256,beforeAccepted.sha256);
 assert.equal(report.completionReceiptsWritten??0,0);
});

test('absence, a pending publication and no retired rollback do not open the host',async t=>{
 for(const mode of ['absent','pending','nothing'])await t.test(mode,async t=>{
  const f=await fixture(t,{generations:mode==='absent'?0:1});
  if(mode==='pending'){
   const owner={runId:'102',attempt:'1',revision:'a'.repeat(40)},manager=await createParserMarketLeaseManager({market:'georgia',storage:f.storage,owner});
   await manager.state.reserve({lease:manager.lease,previousAccepted:await f.state.read('accepted'),
    candidate:{...f.references[0],owner,generationId:'gen_georgia_102_1'},nonce:'b'.repeat(32)});await manager.close();
  }
  const report=await run(f);assert.equal(report.completed,true,report.errorCode);assert.equal(report.hostSessions,0);assert.equal(f.deleted.length,0);
  assert.equal(report.status,mode==='absent'?'no_accepted_georgia':mode==='pending'?'publication_pending':'nothing_to_retire');
 });
});

test('pinned readers, failed pin observations, foreign IDs and pointer disagreement prevent any retirement',async t=>{
 for(const mode of ['pinned','failed','foreign','mismatch'])await t.test(mode,async t=>{
  const f=await fixture(t);
  if(mode==='pinned')f.hooks.pins=()=>({version:1,kind:'georgia-reader-pins-v1',generations:[f.references[0].generationId]});
  if(mode==='failed')f.hooks.pins=()=>{throw Error('parser_host_reader_pins_unavailable');};
  if(mode==='foreign')f.hooks.pins=()=>({version:1,kind:'georgia-reader-pins-v1',generations:['gen_green_1_1']});
  if(mode==='mismatch')f.hooks.observe=()=>({version:1,kind:'georgia-host-observation-v1',runtimeSha:f.plan.runtimeSha,
   pointer:{current:pair(f.references[0]),rollback:null}});
  const report=await run(f);assert.equal(report.completed,false);assert.equal(report.status,'needs_reconciliation');
  assert.equal(f.deleted.length,0);assert.equal(f.retired.size,0);assert.equal(report.leaseReleased,true);
  if(mode==='mismatch')assert.equal(report.errorCode,'georgia_retention_native_host_accepted');
 });
});

test('an interrupted exact deletion plan resumes after raw parts disappear, without another source replay',async t=>{
 const f=await fixture(t);let removes=0;
 f.hooks.remove=()=>{if(++removes===3)throw Error('parser_storage_transport');};
 const first=await run(f);assert.equal(first.completed,false);assert(f.deleted.length>0);assert.equal(first.completionReceiptsWritten??0,0);
 const accepted=(await f.state.read('accepted')).sha256;f.hooks.remove=null;
 const second=await run(f,{readSourceInventory:()=>assert.fail('durable plan must resume without rereading deleted source objects')});
 assert.equal(second.completed,true,second.errorCode);assert.equal(second.completionReceiptsWritten,1);
 assert.equal(new Set(f.deleted).size,f.deleted.length);assert.equal((await f.state.read('accepted')).sha256,accepted);
});

test('a reader appearing at the completion fence stops the durable completion checkpoint',async t=>{
 const f=await fixture(t);let calls=0,collected=false;
 f.hooks.pins=()=>{calls++;return {version:1,kind:'georgia-reader-pins-v1',generations:collected?[f.references[0].generationId]:[]};};
 const report=await run(f,{onProgress:async value=>{if(value.completed===true)collected=true;}});
 assert.equal(collected,true);assert(f.deleted.length>0);assert.equal(report.completed,false);assert.equal(report.status,'needs_reconciliation');
 assert.equal(report.completionReceiptsWritten??0,0);assert.equal(report.pending,1);assert(calls>=2);
 // The host retire operation independently rejects actual reader pins. Here
 // this deliberately injected late reader checks the REG completion fence.
 assert(![...f.objects.keys()].some(key=>key.startsWith(f.model.root+'gc/completions/')));
});

test('pin observations serialize and preserve a failure for all queued callers',async()=>{
 const requests=[];let calls=0;
 const read=createGeorgiaRetentionPinReader({call:async method=>{
  assert.equal(method,'pins');calls++;return new Promise((resolve,reject)=>requests.push({resolve,reject}));
 }});
 const all=Promise.allSettled([read(),read(),read()]);await turn();assert.equal(calls,1);
 requests[0].reject(Error('parser_ssh_timeout'));const results=await all;
 assert(results.every(value=>value.status==='rejected'));assert(results.every(value=>value.reason===results[0].reason));
 await assert.rejects(read(),/parser_ssh_timeout/);assert.equal(calls,1);
});

test('retention validates the successful native follower and rejects reruns, foreign workflows and unpinned manual starts before storage',async t=>{
 const f=await fixture(t,{generations:0});assert.equal((await f.retention.verifyGeorgiaRetentionInvocation(f)).event,'schedule');
 const eventPath=path.join(f.temporary,'retention-event.json'),good={workflow_run:{name:'Refresh independent Georgia catalog',
  path:'.github/workflows/catalog-next-georgia-cycle.yml',conclusion:'success',head_branch:'main',run_attempt:1,
  head_repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'}}};
 await fs.writeFile(eventPath,JSON.stringify(good));const follower={...f.environment,GITHUB_EVENT_NAME:'workflow_run',GITHUB_EVENT_PATH:eventPath};
 assert.equal((await f.retention.verifyGeorgiaRetentionInvocation({...f,environment:follower})).event,'workflow_run');
 for(const patch of [{name:'Other workflow'},{path:'.github/workflows/catalog-next-uae-cycle.yml'},{conclusion:'failure'},
  {head_branch:'other'},{run_attempt:2},{head_repository:{id:1,full_name:'another/repo'}}]){
  await fs.writeFile(eventPath,JSON.stringify({workflow_run:{...good.workflow_run,...patch}}));
  await assert.rejects(run(f,{environment:follower}),/georgia_retention_native_follower/);
 }
 for(const patch of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'cycle'},{GITHUB_EVENT_NAME:'push'},
  {GITHUB_EVENT_NAME:'workflow_dispatch',EXPECTED_CONTROLLER_SHA:'a'.repeat(40)}]){
  await assert.rejects(run(f,{environment:{...f.environment,...patch}}),/(?:georgia_retention_native|georgia_cycle_native)_/);
 }
 assert.equal(f.events.length,0);
});

test('retention failure reports expose aggregate codes without credential-bearing transport messages',async t=>{
 const f=await fixture(t);f.hooks.pins=()=>{throw Error('synthetic-secret private transport URL https://private.invalid/raw');};
 const report=await run(f);assert.equal(report.completed,false);assert.equal(report.status,'needs_reconciliation');
 assert.doesNotMatch(JSON.stringify(report),/synthetic-secret|private\.invalid|transport URL/);assert.equal(f.deleted.length,0);
});

import {GEORGIA_GALLERY_EXACT_SOURCE_PROOF as gallery,georgiaGalleryBindingReady} from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {georgiaEntryFixture,seedSyntheticGeorgiaSource} from './helpers/georgia-entry-fixture.mjs';
import {createParserMarketLeaseManager} from '../scripts/catalog-next/parser-market-cycle.mjs';
import * as production from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {collectCompleteGeorgiaSource} from '../scripts/catalog-next/georgia-complete-source-native.mjs';
import {parserSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF,JAPAN_DRIVE_RETAINED_SERVING_PLAN,JAPAN_DRIVE_CODE_PATHS,japanDriveBindingReady} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';

const selectedPlan=JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/data-serving/georgia.json',import.meta.url),'utf8'));
const galleryPlan=JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/georgia-gallery-code-serving-plan.json',import.meta.url),'utf8'));
const drivePlan={...JAPAN_DRIVE_RETAINED_SERVING_PLAN,...Object.fromEntries(['runtimeSha','runtimeTree','retainedRuntime','runtimeDiffSha256'].map(key=>[key,JAPAN_DRIVE_EXACT_SOURCE_PROOF[key]])),runtimeFiles:[...JAPAN_DRIVE_CODE_PATHS]};
const servingPlanFor=runtime=>runtime===gallery.runtimeSha?galleryPlan:runtime===JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha?drivePlan:selectedPlan;
const selectedChild=plan=>[gallery.runtimeSha,JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha].includes(plan.runtimeSha)?[plan.runtimeSha]:[];

const input=f=>({root:f.root,environment:f.environment,...f.deps});
const run=(f,overrides={})=>f.cycle.runGeorgiaNativeCycle({...input(f),...overrides});

test('saved replacement receipt preserves only the exact accepted serving runtime and candidate',()=>{
 const replacement={market:'georgia',servingRuntimeSha:'f'.repeat(40),
  candidate:{generationId:'gen_georgia_123_1',manifestSha256:'a'.repeat(64)}};
 const accepted={completed:true,published:true,status:'accepted',leaseReleased:true,
  generationId:replacement.candidate.generationId,manifestSha256:replacement.candidate.manifestSha256,
  servingRuntimeSha:replacement.servingRuntimeSha};
 for(const value of [accepted,{...accepted,status:'already_accepted',published:false}]){
  const result=production.pickGeorgiaCycleResult(value,replacement);
  assert.equal(result.servingRuntimeSha,replacement.servingRuntimeSha);
  assert.equal(result.generationId,replacement.candidate.generationId);
  assert.equal(result.manifestSha256,replacement.candidate.manifestSha256);
 }
 for(const change of [
  value=>{delete value.servingRuntimeSha;},
  value=>{value.servingRuntimeSha='e'.repeat(40);},
  value=>{value.generationId='gen_georgia_124_1';},
  value=>{value.manifestSha256='b'.repeat(64);},
 ]){
  const value=structuredClone(accepted);change(value);
  assert.throws(()=>production.pickGeorgiaCycleResult(value,replacement),/georgia_cycle_native_saved_replacement_result/);
 }
});


for(const [name,runtime]of [['Japan',JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha],
 ['Georgia recommendations',GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha],
 ...(japanDriveBindingReady()?[['Japan drive',JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha]]:[]),
 ...(georgiaGalleryBindingReady()?[['Georgia gallery',gallery.runtimeSha]]:[])])
test('Georgia data refresh on the exact '+name+' successor keeps its accepted pricing runtime and selects only the reviewed serving process',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49,servingCodePlan:servingPlanFor(runtime)});await f.seed();
 f.setRuntime(runtime);f.hooks.host=(method,params)=>{
  if(method==='init'||method==='verify_reference')assert.equal(params.runtimeSha,runtime);
 };
 const report=await run(f);
 assert.equal(report.status,'accepted',report.errorCode);assert.equal(report.completed,true);assert.equal(report.published,true);
 assert.equal(report.servingRuntimeSha,runtime);assert.equal(report.runtimeSha,f.plan.runtimeSha);
 assert.equal(report.pricingRuntimeSha,f.preparationPlan.runtimeSha);assert.equal(report.preparedGenerations,1);
 assert.equal(report.leaseReleased,true);assert.equal((await f.state.read('accepted')).value.current.runtimeSha,f.preparationPlan.runtimeSha);
});

for(const [name,servingCodePlan,unselected]of [['Japan',drivePlan,gallery.runtimeSha],['gallery',galleryPlan,JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha]])
test(name+' selection refuses the other sibling before source or data writes',
 {skip:!georgiaGalleryBindingReady()||!japanDriveBindingReady()},async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49,servingCodePlan});await f.seed();
 const before=await f.state.read('accepted');f.setRuntime(unselected);
 const report=await run(f);
 assert.equal(report.completed,false);assert.equal(report.published,false);assert.equal(report.status,'failed');
 assert.equal(report.sourceRequests+report.officialFxRequests+report.preparedGenerations+report.restoredGenerations,0);
 assert.equal(report.leaseReleased,true);assert.equal((await f.state.read('accepted')).sha256,before.sha256);
 assert(!f.events.some(event=>event.kind==='host'&&['prepare','publish','stage'].includes(event.method)));
});

test('the active Japan data refresh accepts its exact retained C7 serving predecessor',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const runtime=GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha;
 f.setRuntime(runtime);const report=await run(f);
 assert.equal(report.completed,true,report.errorCode);assert.equal(report.published,true);assert.equal(report.servingRuntimeSha,runtime);
 assert.equal(report.runtimeSha,f.plan.runtimeSha);assert.equal(report.pricingRuntimeSha,f.preparationPlan.runtimeSha);
 assert.equal(report.leaseReleased,true);
});

const galleryUrl='https://autopapa.ge/en/usd/chevrolet/equinox/900410';
const historicalUrl='https://www.cbr.ru/scripts/XML_daily.asp?date_req=05%2F12%2F2026';
const presentationOptions={method:'GET',redirect:'error',credentials:'omit',headers:{accept:'text/html'}};
function presentationWire({sourceCount=1,authority=async()=>{},unchanged=async()=>{},request=async()=>new Response('saved')}={}){
 const report={sourceRequests:9,officialFxRequests:1,galleryRequests:0,historicalFxRequests:0},calls=[];
 const fetcher=production.createGeorgiaCyclePresentationRequest({sourceCount,report,unchanged,assertAuthority:authority,
  request:async(...args)=>{calls.push(args);return request(...args);}});
 return {report,calls,fetcher};
}

test('presentation transport counts the dated official read and gallery attempts separately from listing and current FX',async()=>{
 const f=presentationWire();await f.fetcher(historicalUrl,presentationOptions);await f.fetcher(galleryUrl,presentationOptions);
 assert.deepEqual(f.report,{sourceRequests:9,officialFxRequests:1,galleryRequests:1,historicalFxRequests:1,
  galleryHttp:{ok:1,unauthorized:0,forbidden:0,rateLimited:0,gone:0,other:0,transport:0}});
 assert.equal(f.calls.length,2);assert.deepEqual(f.calls.map(row=>row[0]),[historicalUrl,galleryUrl]);
 await assert.rejects(f.fetcher(historicalUrl,presentationOptions),/historical_budget/);assert.equal(f.calls.length,2);
});

test('presentation callback cannot fetch current FX, change origins, send credentials, bodies or follow redirects',async()=>{
 const f=presentationWire();
 for(const [url,options] of [
  ['https://www.cbr.ru/scripts/XML_daily.asp',presentationOptions],
  ['https://www.cbr.ru/scripts/XML_daily.asp?date_req=31%2F02%2F2026',presentationOptions],
  [historicalUrl+'&date_req=05%2F12%2F2026',presentationOptions],
  [galleryUrl+'?token=private',presentationOptions],[galleryUrl.replace('autopapa.ge','example.invalid'),presentationOptions],
  [galleryUrl,{...presentationOptions,method:'POST'}],[galleryUrl,{...presentationOptions,body:'secret'}],
  [galleryUrl,{...presentationOptions,redirect:'follow'}],[galleryUrl,{...presentationOptions,credentials:'include'}],
  [galleryUrl,{...presentationOptions,headers:{authorization:'secret'}}],
  [galleryUrl,{...presentationOptions,headers:{cookie:'secret'}}],
  [galleryUrl,{...presentationOptions,headers:{'proxy-authorization':'secret'}}]]){
  await assert.rejects(f.fetcher(url,options),/presentation_request_/);
 }
 assert.equal(f.calls.length,0);assert.equal(f.report.galleryRequests+f.report.historicalFxRequests,0);
});

test('concurrent gallery attempts retain the five-attempt and census bounds without hiding failed HTTP transport',async()=>{
 const f=presentationWire({request:async()=>{throw Error('transport failed');}});
 const results=await Promise.allSettled(Array.from({length:6},()=>f.fetcher(galleryUrl,presentationOptions)));
 assert.equal(f.calls.length,5);assert.equal(f.report.galleryRequests,5);
 assert.equal(results.filter(row=>row.status==='rejected'&&/gallery_budget/.test(row.reason.message)).length,1);
 await assert.rejects(f.fetcher(galleryUrl.replace('900410','900411'),presentationOptions),/gallery_budget/);
 const empty=presentationWire({sourceCount:0});await assert.rejects(empty.fetcher(galleryUrl,presentationOptions),/gallery_budget/);
 assert.equal(empty.calls.length,0);
});

test('every presentation attempt rechecks exact controller and owner authority before counting or transport',async()=>{
 for(const field of ['unchanged','authority']){
  const f=presentationWire({[field]:async()=>{throw Error('revoked');}});
  await assert.rejects(f.fetcher(galleryUrl,presentationOptions),/revoked/);
  assert.equal(f.calls.length,0);assert.equal(f.report.galleryRequests,0);
 }
 const controller=new AbortController();controller.abort();const f=presentationWire();
 await assert.rejects(f.fetcher(galleryUrl,{...presentationOptions,signal:controller.signal}));assert.equal(f.calls.length,0);
});

test('a preparer cannot invent presentation requests or mark an empty source as enriched before reservation',async t=>{
 for(const fields of [{galleryRequests:1},{historicalFxRequests:1},{presentationPrepared:true},{presentationStatus:'prepared'}])
  await t.test(JSON.stringify(fields),async t=>{
   const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const before=await f.state.read('accepted');
   const result=await run(f,{prepare:async args=>({...await f.deps.prepare(args),...fields})});
   assert.equal(result.completed,false);assert.equal(result.errorCode,'georgia_cycle_native_prepared_presentation_result');
   assert.equal(result.published,false);assert.equal(result.leaseReleased,true);assert.equal(result.preparedGenerations,0);
   assert.deepEqual(await f.state.read('accepted'),before);
   assert.equal(f.events.some(row=>row.kind==='host'&&['init','publish'].includes(row.method)),false);
  });
});

test('accepted gallery reads are bound to one prior archive and recheck the native invocation and owner before transport',async t=>{
 for(const change of ['none','invocation','owner'])await t.test(change,async t=>{
  const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const before=await f.state.read('accepted');
  const previousRoot=f.scope.generationRoot(f.prior.reference.owner),key=previousRoot+'/complete.json';let archiveReads=0,assertionFailure;
  const read=f.storage.read;f.storage.read=async(...args)=>{if(args[0]===key)archiveReads++;return read(...args);};
  const result=await run(f,{prepare:async args=>{try{
   const previous=args.previousGeneration;assert.deepEqual(previous.reference,before.value.current);
   assert.deepEqual(Object.keys(previous.storage).sort(),['assertPrivateBucket','market','read','readGalleryRepair']);
   assert.equal((await previous.storage.read(key)).found,true);assert.equal(archiveReads,1);
   for(const bad of [f.scope.root+'accepted.json',f.prior.reference.sourceRoot+'collection.json',
    previousRoot+'/files/SOURCE.json/0-'+'a'.repeat(64),f.scope.generationRoot(args.owner)+'/complete.json',
    previousRoot.replace('/71/','/999/')+'/complete.json'])
    await assert.rejects(previous.storage.read(bad),/presentation_previous_read_scope/);
   for(const bad of [f.scope.root+'accepted.json',f.prior.reference.sourceRoot+'collection.json',
    f.scope.generationRoot(args.owner)+'/files/SOURCE.json/0-'+'a'.repeat(64),
    previousRoot+'/files/RETAINED_GALLERY_SOURCE.ndjson/0-'+'a'.repeat(64)])
    await assert.rejects(previous.storage.readGalleryRepair(bad),/presentation_previous_read_scope/);
   assert.equal(archiveReads,1);
   if(change==='none')return await f.deps.prepare(args);
   if(change==='invocation')await fs.appendFile(path.join(f.root,'reviewed.txt'),'changed before previous-gallery read\n');
   if(change==='owner')f.setEnabled(false);
   await assert.rejects(previous.storage.read(key),change==='owner'?/collection_disabled/:/git_unverified/);
   await assert.rejects(previous.storage.readGalleryRepair(key),change==='owner'?/collection_disabled/:/git_unverified/);
   assert.equal(archiveReads,1);throw Error('georgia_cycle_native_expected_previous_guard');
  }catch(error){if(error.code==='ERR_ASSERTION')assertionFailure=error;throw error;}
  }});
  if(assertionFailure)throw assertionFailure;
  if(change==='none')assert.equal(result.status,'accepted',result.errorCode);
  else{assert.equal(result.completed,false);assert.equal(result.preparedGenerations,0);assert.equal(result.officialFxRequests,0);
   assert.deepEqual(await f.state.read('accepted'),before);assert.equal(result.leaseReleased,true);}
 });
});

test('the cycle carries a real accepted repair-v2 archive through its finite predecessor read capability',async t=>{
 const {galleryRepairFixture,archiveRepairFixture}=await import('./helpers/georgia-gallery-repair-fixture.mjs');
 const {buildGeorgiaGalleryRepairGeneration,GEORGIA_GALLERY_REPAIR_PRIVATE_FILES}=await import('../scripts/catalog-next/georgia-gallery-repair.mjs');
 const {captureGeorgiaPresentationSources,georgiaSavedGalleryAccessRefusal}=await import('../scripts/catalog-next/georgia-presentation-capture.mjs');
 const {retainAcceptedGeorgiaGalleries}=await import('../scripts/catalog-next/georgia-retained-gallery.mjs');
 const {createPrivateParserGenerationStorage}=await import('../scripts/catalog-next/parser-market-private-storage.mjs');
 const graph=await galleryRepairFixture(t),built=await buildGeorgiaGalleryRepairGeneration({...graph.args,generationId:'gen_georgia_78_1'});
 const accepted=await archiveRepairFixture(built,graph.store,78),f=await georgiaEntryFixture(t,{ageHours:49});
 for(const [key,data]of graph.store.objects)f.objects.set(key,{data:Buffer.from(data),etag:'"offline-repair"'});
 await f.seedReference(accepted.reference);
 const directory=path.join(f.temporary,'refused-gallery');await fs.mkdir(directory);
 const snapshot=graph.f.input.normalizedSnapshot,owner={runId:'77',attempt:'1',revision:f.environment.GITHUB_SHA};
 const storage=createPrivateParserGenerationStorage({market:'georgia',owner,storage:graph.store.raw});
 const request=async url=>{const fx=url.startsWith('https://www.cbr.ru/');
  const response=new Response(fx?'<ValCurs Date="04.12.2026"><Valute ID="R01235"><CharCode>USD</CharCode><Nominal>1</Nominal><Value>82,3782</Value></Valute></ValCurs>':'<html><title>Access denied</title></html>',
   {status:fx?200:403,headers:{'content-type':fx?'application/xml':'text/html'}});
  Object.defineProperty(response,'url',{value:url});return response;};
 let refusal;
 try{await captureGeorgiaPresentationSources({offers:snapshot.items.filter(row=>row.sourceId==='autopapa_georgia_open').slice(0,1),
  currentFxBatch:graph.f.input.context.receipt.fxBatch,directory,storage,request,assertAuthority:async()=>true,
  now:()=>new Date().toISOString(),sleep:async()=>{}});}catch(error){refusal=georgiaSavedGalleryAccessRefusal(error);}
 assert.ok(refusal,'a genuine privately read-back refusal is required');
 const previousRoot=f.model.generationRoot(accepted.reference),reads=new Set(),read=f.storage.read;
 f.storage.read=async(key,...args)=>{if(key.startsWith(previousRoot+'files/'))reads.add(key.slice((previousRoot+'files/').length).split('/')[0]);
  return read(key,...args);};
 let failure;
 const report=await run(f,{prepare:async args=>{
  try{await retainAcceptedGeorgiaGalleries({previous:args.previousGeneration,refusal,owner,snapshot,
   directory:path.join(f.temporary,'retained-repair'),assertAuthority:args.assertAuthority});}catch(error){failure=error;}
  return f.deps.prepare(args);
 }});
 assert.equal(report.completed,true,report.errorCode);
 // This eight-offer fixture deliberately cannot impersonate the fixed real
 // 79-row repair selection. It must reach that unchanged semantic gate only
 // after the actual receipt and all sixteen immutable files were restored.
 assert.equal(failure?.message,'georgia_gallery_v2_replay_selection_plan');
 assert.deepEqual([...reads].sort(),[...GEORGIA_GALLERY_REPAIR_PRIVATE_FILES].sort());
});

test('the cycle default root reaches the native source guard while noncanonical paths still fail',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-cycle-root-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const identity={runId:'77',attempt:'1',revision:'a'.repeat(40)};let reached=false;
 const args={root:production.GEORGIA_CYCLE_ROOT,directory,identity,privateKey:'synthetic-key',
  storage:{root:parserSourceRoot('georgia',identity),assertPrivateBucket:async()=>true},createProviderStorage:async()=>assert.fail('guard stops first'),
  assertAuthority:async()=>{reached=true;throw Error('georgia_complete_native_test_guard');}};
 assert.equal(args.root,await fs.realpath(args.root));
 await assert.rejects(collectCompleteGeorgiaSource(args),/georgia_complete_native_test_guard/);assert.equal(reached,true);
 reached=false;await assert.rejects(collectCompleteGeorgiaSource({...args,root:args.root+'/'}),/georgia_complete_native_directories/);
 assert.equal(reached,false);
});

test('bootstrap restores the pinned complete archive, then accepts on the serving runtime without recollecting',async t=>{
 const f=await georgiaEntryFixture(t),progress=[],never=()=>assert.fail('bootstrap must not acquire new source or FX');
 const args={capture:never,prepare:never,request:never,onProgress:async value=>progress.push(value)};
 const first=await run(f,args);assert.equal(first.completed,true,first.errorCode);assert.equal(first.status,'prepared_for_code_release');
 assert.equal(first.restoredGenerations,1);assert.equal(first.preparedGenerations,0);assert.equal(first.sourceRequests+first.officialFxRequests,0);
 assert.equal(first.generationId,f.prior.reference.generationId);assert.equal((await f.state.read('accepted')).found,false);
 assert.equal(first.acceptedReference,undefined);
 const repeat=await run(f,args);assert.equal(repeat.completed,true);assert.equal(repeat.restoredGenerations,0);
 assert.equal(repeat.sourceFileVerified,true);assert.equal(repeat.sourceFileAdded,false);
 assert.equal(repeat.sourceFileAlreadyPresent,true);assert.equal(repeat.sourceFileBytes,100);
 assert.equal(repeat.sourceFileSha256,'d'.repeat(64));
 const preparedIntent=await f.state.read('intent');
 f.setRuntime(f.plan.runtimeSha);
 for(const event of ['push','schedule']){
  const start=f.events.length,deferred=await run(f,{...args,environment:{...f.environment,GITHUB_EVENT_NAME:event}});
  assert.equal(deferred.status,'awaiting_initial_finalization',deferred.errorCode);assert.equal(deferred.completed,true);
  assert.equal(deferred.published,false);assert.equal(deferred.leaseReleased,true);assert.equal(deferred.retention,undefined);
  assert.equal(deferred.generationId,f.prior.reference.generationId);assert.equal(deferred.manifestSha256,f.prior.reference.manifestSha256);
  assert.equal(deferred.sourceRequests+deferred.officialFxRequests+deferred.pricingInputReads+deferred.preparedGenerations+deferred.restoredGenerations,0);
  assert.equal((await f.state.read('accepted')).found,false);assert.deepEqual(await f.state.read('intent'),preparedIntent);
  const events=f.events.slice(start);
  assert.deepEqual(events.filter(row=>row.kind==='host').map(row=>row.method),['observe']);
  assert.equal(events.some(row=>row.kind==='write'&&row.key!==f.model.keys.lease),false);
  assert.doesNotMatch(JSON.stringify(deferred),/synthetic-key|synthetic-secret|never-report-private/);
 }
 f.setRuntime(f.plan.retainedRuntime);
 const rolledBack=await run(f,{...args,environment:{...f.environment,GITHUB_EVENT_NAME:'schedule'}});
 assert.equal(rolledBack.status,'prepared_for_code_release');assert.equal(rolledBack.published,false);
 assert.equal((await f.state.read('accepted')).found,false);assert.deepEqual(await f.state.read('intent'),preparedIntent);
 f.setRuntime(f.plan.runtimeSha);
 const finalized=await run(f,{...args,environment:{...f.environment,GITHUB_EVENT_NAME:'workflow_dispatch',
  EXPECTED_CONTROLLER_SHA:f.environment.GITHUB_SHA,GEORGIA_CYCLE_ACTION:'finalize'}});
 assert.equal(finalized.status,'accepted',finalized.errorCode);assert.equal(finalized.published,true);assert.equal(finalized.leaseReleased,true);
 assert.deepEqual((await f.state.read('accepted')).value.current,f.prior.reference);
 assert.deepEqual(finalized.acceptedReference,f.prior.reference);
 assert.equal(finalized.sourceRequests+finalized.officialFxRequests+finalized.preparedGenerations,0);
 assert.doesNotMatch(JSON.stringify({first,repeat,finalized,progress}),/synthetic-key|synthetic-secret|never-report-private/);
});

test('dormant SOURCE completion rechecks exact native invocation after observe before its write RPC',async t=>{
 const f=await georgiaEntryFixture(t),never=()=>assert.fail('saved bootstrap must not collect, reprice or fetch FX');
 const initial=await run(f,{capture:never,prepare:never,request:never});assert.equal(initial.status,'prepared_for_code_release');
 const intent=await f.state.read('intent'),start=f.events.length;
 f.hooks.host=async method=>{if(method==='observe')await fs.appendFile(path.join(f.root,f.cycle.GEORGIA_CYCLE_PLAN),'\n');};
 const result=await run(f,{capture:never,prepare:never,request:never});
 assert.equal(result.completed,false);assert.equal(result.published,false);assert.equal(result.leaseReleased,true);
 assert.equal(result.errorCode,'georgia_cycle_native_git_unverified');
 assert.equal(f.events.slice(start).some(row=>row.kind==='host'&&row.method==='complete_bootstrap_source'),false);
 assert.equal(result.sourceRequests+result.officialFxRequests+result.pricingInputReads+result.restoredGenerations+result.preparedGenerations,0);
 assert.deepEqual(await f.state.read('intent'),intent);assert.equal((await f.state.read('accepted')).found,false);
});

test('missing bootstrap proof blocks manual publication; the schedule waits before host or source access',async t=>{
 const f=await georgiaEntryFixture(t,{bootstrap:false});
 const blocked=await run(f);assert.equal(blocked.completed,false);assert.equal(blocked.errorCode,'georgia_cycle_native_bootstrap_reference_missing');
 assert.equal(blocked.hostSessions+blocked.sourceRequests+blocked.officialFxRequests,0);assert.equal(blocked.leaseReleased,true);
 const scheduled=await run(f,{environment:{...f.environment,GITHUB_EVENT_NAME:'schedule'}});
 assert.equal(scheduled.status,'awaiting_initial_publication');assert.equal(scheduled.completed,true);assert.equal(scheduled.hostSessions,0);
 assert.equal(await f.cycle.legacyGeorgiaWriterAllowed({createStorage:()=>assert.fail('legacy retirement has no storage IO')}),false);
});

test('48 elapsed hours uses the accepted source observation; due refresh owns both child roots and one FX request',async t=>{
 for(const [hours,due]of [[47,false],[49,true]])await t.test(String(hours),async t=>{
  const f=await georgiaEntryFixture(t,{ageHours:hours});await f.seed();f.events.length=0;
  const previous=(await f.state.read('accepted')).value.current,progress=[];
  const report=await run(f,{environment:{...f.environment,GITHUB_EVENT_NAME:'schedule'},onProgress:async v=>progress.push(v)});
  assert.equal(report.completed,true,report.errorCode);assert.equal(report.status,due?'accepted':'not_due');
  assert.equal(report.sourceRequests,due?2:0);assert.equal(report.officialFxRequests,due?1:0);
  assert.equal(report.galleryRequests+report.historicalFxRequests,0);assert.equal(report.presentationPrepared,false);
  assert.equal(report.presentationStatus,due?'not_applicable_empty_source':'not_requested');
  assert.equal(report.preparedGenerations,due?1:0);assert.equal(report.restoredGenerations,0);assert.equal(f.deleted.length,0);
  const accepted=(await f.state.read('accepted')).value;
  assert.equal(report.leaseReleased,true);
  assert.deepEqual(report.acceptedReference,accepted.current);
  if(due){
   assert.equal(accepted.current.generationId,'gen_georgia_77_1');assert.deepEqual(accepted.rollback,previous);
   assert(accepted.current.sourceObservedAt>previous.sourceObservedAt);assert.equal(accepted.current.runtimeSha,f.preparationPlan.runtimeSha);
   const sourceRoot='catalog/market-rebuild/v1/georgia/runs/77/1/source/';
   assert(f.objects.has(sourceRoot+'collection.json'));
   for(const sourceId of ['autopapa_georgia_open','myauto_georgia_list'])assert(f.objects.has(sourceRoot+'providers/'+sourceId+'/collection.json'));
   assert.equal(f.events.filter(v=>v.kind==='network').length,1);
  }else{assert.deepEqual(accepted.current,previous);assert.equal(report.hostSessions,0);}
  assert.equal(await f.cycle.legacyGeorgiaWriterAllowed({createStorage:()=>f.storage}),false);
  assert.doesNotMatch(JSON.stringify({report,progress}),/synthetic-key|synthetic-secret|never-report-private/);
 });
});

test('staging interruption resumes the exact reserved archive without another provider capture or FX request',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();let fail=true;
 f.hooks.host=method=>{if(method==='init'&&fail)throw Error('parser_host_fixture_stage_failed');};
 const first=await run(f);assert.equal(first.completed,false);assert.equal(first.sourceRequests,2);assert.equal(first.officialFxRequests,1);
 assert.equal((await f.state.read('intent')).value.status,'prepared');fail=false;
 const resumed=await run(f,{capture:()=>assert.fail('saved source is not recollected'),prepare:()=>assert.fail('saved pricing is not recalculated'),
  request:()=>assert.fail('saved FX is not fetched again')});
 assert.equal(resumed.status,'accepted',resumed.errorCode);assert.equal(resumed.restoredGenerations,1);
 assert.equal(resumed.sourceRequests+resumed.officialFxRequests,0);assert.equal(f.deleted.length,0);
});

test('a partial provider capture reports attempts and cannot reserve, price or replace accepted data',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const before=(await f.state.read('accepted')).sha256;
 f.hooks.capture=async()=>{throw Object.assign(Error('georgia_complete_native_provider_refused'),{report:{sourceRequests:3,hostSessions:1}});};
 const report=await run(f);assert.equal(report.completed,false);assert.equal(report.sourceRequests,3);assert.equal(report.officialFxRequests,0);
 assert.equal(report.acceptedReference,undefined);
 assert.equal(report.preparedGenerations,0);assert.equal((await f.state.read('accepted')).sha256,before);
 assert.equal((await f.state.read('intent')).value.status,'committed');
 assert.equal(f.events.some(v=>v.kind==='host'&&['init','publish'].includes(v.method)),false);
});

test('partial coverage and an out-of-owner child capability fail before pricing',async t=>{
 for(const mode of ['coverage','foreign-owner'])await t.test(mode,async t=>{
  const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const before=(await f.state.read('accepted')).sha256;
  f.hooks.capture=async args=>{
   if(mode==='foreign-owner')return args.createProviderStorage({sourceId:'autopapa_georgia_open',identity:{...args.identity,runId:'999'},
    sourceRoot:'catalog/market-rebuild/v1/georgia/runs/999/1/source/providers/autopapa_georgia_open/'});
   const saved=await seedSyntheticGeorgiaSource({identity:args.identity,storage:args.storage,createProviderStorage:args.createProviderStorage,
    assertAuthority:args.assertAuthority,at:new Date().toISOString()});
   return {...saved,source:{...saved.source,marketCoverageComplete:false}};
  };
  const report=await run(f);assert.equal(report.completed,false);assert.equal(report.officialFxRequests,0);assert.equal(report.preparedGenerations,0);
  assert.equal((await f.state.read('accepted')).sha256,before);assert.equal(f.deleted.length,0);
  assert.equal(f.events.some(v=>v.kind==='host'&&v.method==='publish'),false);
 });
});

test('scheduled source reads and progress do not repeat owner authority, but a disabled owner stops the next mutation',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const before=(await f.state.read('accepted')).sha256;
 f.hooks.capture=async args=>{
  const ownerReads=()=>f.events.filter(value=>value.kind==='owner').length;
  const initial=ownerReads(),privacy=f.events.filter(value=>value.kind==='privacy').length;
  for(let i=0;i<100;i++){
   await args.storage.assertPrivateBucket();await args.storage.read(args.storage.root+'invocation.json');
   await args.onProgress({phase:'georgia_source_page_saved'});
  }
  assert.equal(ownerReads(),initial);assert.equal(f.events.filter(value=>value.kind==='privacy').length,privacy+100);
  const sourceId='autopapa_georgia_open',root=args.storage.root+'providers/'+sourceId+'/';
  const child=await args.createProviderStorage({sourceId,identity:args.identity,sourceRoot:root});
  const checked=ownerReads();assert.equal(checked,initial+1);
  for(let i=0;i<100;i++)await child.read(root+'collection.json');assert.equal(ownerReads(),checked);
  const writes=f.events.filter(value=>value.kind==='write').length;f.setEnabled(false);
  await assert.rejects(child.create(root+'invocation.json',Buffer.from('{}'),{ifNoneMatch:'*'}),/collection_disabled/);
  assert.equal(ownerReads(),checked+1);assert.equal(f.events.filter(value=>value.kind==='write').length,writes);
  throw Error('georgia_cycle_native_collection_disabled');
 };
 const report=await run(f);assert.equal(report.completed,false);assert.equal(report.officialFxRequests,0);
 assert.equal((await f.state.read('accepted')).sha256,before);assert.equal(report.leaseReleased,true);
});
test('the retained cycle source wrapper forwards deadlines and rejects a sibling abort after its awaited owner check',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const before=(await f.state.read('accepted')).sha256;
 const stop=new AbortController(),reason=Error('georgia_complete_source_cancelled'),forwarded=[];
 const options=Object.freeze({deadlineAt:Date.now()+30000,signal:stop.signal});
 let armed=false,enter,release;const entered=new Promise(resolve=>{enter=resolve;}),released=new Promise(resolve=>{release=resolve;});
 for(const name of ['assertPrivateBucket','read','write']){
  const original=f.storage[name];f.storage[name]=async(...args)=>{forwarded.push([name,args.at(-1)]);return original(...args);};
 }
 f.hooks.capture=async args=>{
  const sourceId='autopapa_georgia_open',root=args.storage.root+'providers/'+sourceId+'/',child=await args.createProviderStorage({sourceId,identity:args.identity,sourceRoot:root});
  await child.assertPrivateBucket(options);await child.read(root+'invocation.json',options);
  await child.createAuthorized(root+'invocation.json',Buffer.from('{}'),{ifNoneMatch:'*'},options);
  const writes=f.events.filter(value=>value.kind==='write').length;
  armed=true;const pending=child.createAuthorized(root+'raw/autopapa-list/1.bin',Buffer.from('must not be written'),{ifNoneMatch:'*'},options);
  await entered;stop.abort(reason);release();await assert.rejects(pending,error=>error===reason);
  assert.equal(f.events.filter(value=>value.kind==='write').length,writes);throw reason;
 };
 const report=await run(f,{assertEnabled:async(...args)=>{await f.deps.assertEnabled(...args);if(armed){armed=false;enter();await released;}}});
 assert.equal(report.completed,false);assert.equal(report.officialFxRequests,0);assert.equal(report.leaseReleased,true);
 assert.equal((await f.state.read('accepted')).sha256,before);
 for(const kind of ['assertPrivateBucket','read','write'])assert.equal(forwarded.some(([operation,value])=>operation===kind&&value===options),true);
});

test('scheduled capture failures retain only finite source write/readback diagnostics through the actual cycle catch',async t=>{
 for(const mode of ['direct','nested','invalid'])await t.test(mode,async t=>{
  const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const before=(await f.state.read('accepted')).sha256;
  const storageDiagnostic={method:'PUT',area:'source',part:'body',attempts:1,transportCode:'TIMEOUT'};
  const immutableDiagnostic={version:1,objectKind:'raw',phase:'readback',writeAttempts:1,readbacks:1,confirmedAbsences:0,
   writeAcknowledged:false,readback:'failed',writeDiagnostic:storageDiagnostic,
   readDiagnostic:{method:'GET',area:'source',part:'body',attempts:1,httpStatus:503}};
  f.hooks.capture=async()=>{
   const error=Error('georgia_source_immutable_readback_failed');
   const target=mode==='nested'?(error.report={}):error;
   target.storageDiagnostic=mode==='invalid'?{...storageDiagnostic,key:'never-report-private'}:storageDiagnostic;
   target.immutableDiagnostic=mode==='invalid'?{...immutableDiagnostic,cause:'never-report-private'}:immutableDiagnostic;
   throw error;
  };
  const report=await run(f);assert.equal(report.completed,false);assert.equal(report.officialFxRequests,0);assert.equal(report.preparedGenerations,0);
  assert.equal((await f.state.read('accepted')).sha256,before);assert.equal(report.leaseReleased,true);
  if(mode==='invalid'){assert.equal(report.storageDiagnostic,undefined);assert.equal(report.immutableDiagnostic,undefined);}
  else{assert.deepEqual(report.storageDiagnostic,storageDiagnostic);assert.deepEqual(report.immutableDiagnostic,immutableDiagnostic);}
  assert.doesNotMatch(JSON.stringify(report),/never-report-private/);
 });
});

test('scheduled preparation immutable reads retain the next-write owner gate and cannot publish after revocation',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const before=(await f.state.read('accepted')).sha256;
 f.hooks.prepare=async args=>{
  const ownerReads=()=>f.events.filter(value=>value.kind==='owner').length,initial=ownerReads();
  for(let i=0;i<100;i++)await args.storage.read(parserSourceRoot('georgia',args.sourceReference.identity)+'collection.json');
  assert.equal(ownerReads(),initial);const writes=f.events.filter(value=>value.kind==='write').length;f.setEnabled(false);
  await assert.rejects(args.storage.write(f.scope.generationRoot(args.owner)+'/complete.json',Buffer.from('{}'),{ifNoneMatch:'*'}),/collection_disabled/);
  assert.equal(ownerReads(),initial+1);assert.equal(f.events.filter(value=>value.kind==='write').length,writes);
  throw Error('georgia_cycle_native_collection_disabled');
 };
 const report=await run(f);assert.equal(report.completed,false);assert.equal(report.published,false);assert.equal(report.leaseReleased,true);
 assert.equal((await f.state.read('accepted')).sha256,before);assert.equal((await f.state.read('intent')).value.status,'committed');
});

test('disabled collection and failed privacy stop before lease acquisition and external capabilities',async t=>{
 for(const mode of ['owner','privacy'])await t.test(mode,async t=>{
  const f=await georgiaEntryFixture(t);if(mode==='owner')f.setEnabled(false);else f.setPrivacy(false);
  const report=await run(f);assert.equal(report.completed,false);assert.equal(report.hostSessions+report.sourceRequests+report.officialFxRequests,0);
  assert.equal(f.events.some(v=>v.kind==='write'),false);
 });
});

test('owner disable between staging and publication preserves accepted data and later resumes the same archive',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const before=(await f.state.read('accepted')).sha256;
 f.hooks.host=method=>{if(method==='init')f.setEnabled(false);};
 const blocked=await run(f);assert.equal(blocked.completed,false);assert.equal(blocked.published,false);assert.equal(blocked.leaseReleased,true);
 assert.equal((await f.state.read('accepted')).sha256,before);assert.equal((await f.state.read('intent')).value.status,'prepared');
 assert.equal(f.events.some(v=>v.kind==='host'&&v.method==='publish'),false);
 f.setEnabled(true);f.hooks.host=null;
 const resumed=await run(f,{capture:()=>assert.fail('restore only'),request:()=>assert.fail('restore only'),prepare:()=>assert.fail('restore only')});
 assert.equal(resumed.status,'accepted',resumed.errorCode);assert.equal(resumed.restoredGenerations,1);assert.equal(resumed.sourceRequests+resumed.officialFxRequests,0);
});

test('tracked controller mutation during preparation blocks reservation and publication',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();const before=(await f.state.read('accepted')).sha256;
 f.hooks.prepare=()=>fs.appendFile(path.join(f.root,'reviewed.txt'),'changed after capture\n');
 const report=await run(f);assert.equal(report.completed,false);assert.equal(report.published,false);assert.equal(report.preparedGenerations,0);
 assert.equal((await f.state.read('accepted')).sha256,before);assert.equal((await f.state.read('intent')).value.status,'committed');
 assert.equal(f.events.some(v=>v.kind==='host'&&['init','publish'].includes(v.method)),false);
});

test('a live competing lease prevents source, host and FX activity',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();f.events.length=0;
 const manager=await createParserMarketLeaseManager({market:'georgia',storage:f.storage,owner:{runId:'88',attempt:'1',revision:'f'.repeat(40)}});
 try{
  const report=await run(f);assert.equal(report.completed,false);assert.equal(report.sourceRequests+report.officialFxRequests+report.hostSessions,0);
  assert.deepEqual((await f.state.read('accepted')).value.current,f.prior.reference);
 }finally{await manager.close();}
});

test('invocation rejects reruns, foreign workflows, invalid manual actions and non-marker changes before capabilities',async t=>{
 const f=await georgiaEntryFixture(t);assert.equal(f.cycle.verifyGeorgiaCycleInvocation(f).action,'cycle');
 const finalize=await georgiaEntryFixture(t,{operation:f.cycle.GEORGIA_FINALIZE_OPERATION});assert.equal(finalize.cycle.verifyGeorgiaCycleInvocation(finalize).action,'finalize');
 for(const patch of [{GITHUB_JOB:'other'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REPOSITORY_ID:'1'},{GITHUB_EVENT_NAME:'pull_request'},
  {GITHUB_WORKFLOW_REF:f.cycle.GEORGIA_CYCLE_WORKFLOW.replace('@refs/heads/main','@refs/heads/branch')},
  {GITHUB_EVENT_NAME:'workflow_dispatch',EXPECTED_CONTROLLER_SHA:f.environment.GITHUB_SHA,GEORGIA_CYCLE_ACTION:'download'},
  {GITHUB_EVENT_NAME:'workflow_dispatch',EXPECTED_CONTROLLER_SHA:'a'.repeat(40),GEORGIA_CYCLE_ACTION:'finalize'}]){
  await assert.rejects(run(f,{environment:{...f.environment,...patch}}),/(?:georgia_cycle_native|readonly_invocation)_/);
 }
 const changed=await georgiaEntryFixture(t,{extra:true});assert.throws(()=>changed.cycle.verifyGeorgiaCycleInvocation(changed),/marker_only_diff/);
 assert.equal(f.events.length,0);
 assert.throws(()=>f.cycle.validateGeorgiaCyclePlan({...f.plan,runtimeSha:f.preparationPlan.runtimeSha},f.preparationPlan),/plan/);
 assert.throws(()=>f.cycle.validateGeorgiaCyclePlan({...f.plan,bootstrapReference:{...f.prior.reference,sourceObservedAt:'2020-01-01T00:00:00.000Z'}},f.preparationPlan),/bootstrap_reference/);
});

test('production serving pins cannot be supplied through the plan; a still-unbound runtime fails closed',async t=>{
 const f=await georgiaEntryFixture(t);
 if(production.GEORGIA_SERVING_RUNTIME_SHA===null){
  assert.throws(()=>production.validateGeorgiaCyclePlan(f.plan,f.preparationPlan),/georgia_cycle_native_plan/);
 }else{
  assert.equal(f.syntheticPins,false);assert.equal(production.validateGeorgiaCyclePlan(f.plan,f.preparationPlan),f.plan);
 }
 assert.throws(()=>production.validateGeorgiaCyclePlan({...f.plan,runtimeSha:'f'.repeat(40)},f.preparationPlan),/georgia_cycle_native_plan/);
 assert.equal(f.events.length,0);
});

test('legacy writer retirement is unconditional before bootstrap and does not read accepted state',async()=>{
 assert.equal(await production.legacyGeorgiaWriterAllowed({createStorage:()=>assert.fail('legacy retirement has no storage IO')}),false);
 assert.equal(await production.legacyGeorgiaWriterAllowed(),false);
});

test('restore rejects cross-owner provider roots even when the diagnostic archive itself is immutable and complete',async t=>{
 const f=await georgiaEntryFixture(t),source=structuredClone(f.initialSource.source);
 for(const ref of source.providerReferences){ref.identity={...ref.identity,runId:'999'};ref.sourceRoot=ref.sourceRoot.replace('/runs/31/','/runs/999/');}
 source.providers=source.providers.map((provider,index)=>({...provider,providerReference:source.providerReferences[index]}));
 source.paginationProof.providers=source.providers;
 const saved=await f.archive({owner:{runId:'91',attempt:'1',revision:'e'.repeat(40)},source});
 await assert.rejects(f.cycle.restoreGeorgiaCycleGeneration({reference:saved.reference,storage:f.storage,
  runnerTemp:f.temporary,preparationPlan:f.preparationPlan}),/georgia_cycle_native_restored_provider_roots/);
 assert.equal(f.events.some(v=>v.kind==='host'),false);assert.equal(f.deleted.length,0);
});

test('Georgia presentation failures keep fixed stage codes and discard untrusted details',()=>{
 const safe=production.safeGeorgiaPresentationFailure;
 for(const status of ['unattempted','401','403','404','410']){
  const code='georgia_retained_gallery_unverified_gallery_regression_changed_cover_'+status;
  assert.equal(safe(code),code);
  assert.equal(safe(code+' private'),'georgia_retained_gallery_failed');
 }
 for(const code of ['georgia_retained_gallery_field_binding','georgia_retained_gallery_field_price_binding','georgia_presentation_capture_challenge','georgia_presentation_capture_http_status','georgia_presentation_capture_transport',
  'georgia_presentation_capture_source_deadline','georgia_retained_gallery_gallery_missing','georgia_prepared_presentation_capture_result','georgia_presentation_generation_details_integrity']){
  assert.equal(safe(code),code);
 }
 for(const code of ['georgia_gallery_capture_ssh_source_expired','georgia_gallery_capture_ssh_worker_shutdown_unverified',
  'georgia_prepared_presentation_gallery_pool_close'])assert.equal(safe(code),code);
 assert.equal(safe('georgia_gallery_capture_ssh_ready_private'),'georgia_gallery_capture_ssh_failed');
 assert.equal(safe('georgia_presentation_capture_untrusted_token'),'georgia_presentation_capture_failed');
 assert.equal(safe('georgia_retained_gallery_gallery_missing\nprivate'),'georgia_retained_gallery_failed');
 assert.equal(safe('untrusted'),null);
 assert.equal(safe({toString(){throw Error('unsafe');}}),null);
});

test('only the failed December 13 snapshot returns to ordinary provider capture',async()=>{
 const {eligibleGeorgiaReplay}=await import('../scripts/catalog-next/georgia-cycle-entry.mjs');
 const failed={sourceReference:{collectionSha256:'8d481fe8756e244f68c1876506f86f907d68e38a01a49087caab9a4c6f214a45'}};
 const other={sourceReference:{collectionSha256:'a'.repeat(64)}};
 assert.equal(eligibleGeorgiaReplay(null),null);
 assert.equal(eligibleGeorgiaReplay(failed),null);
 assert.equal(eligibleGeorgiaReplay(other),other);
});

test('transport loss retains observed counters without counting a partial report twice',async t=>{
 const f=await georgiaEntryFixture(t,{ageHours:49});await f.seed();
 const before=(await f.state.read('accepted')).sha256;
 f.hooks.capture=async({onProgress})=>{
  await onProgress({phase:'georgia_source_verification',executionMode:'reg-host-worker-v1',
   sourceRequests:1190,cycleLeaseChecks:3575,providerSessions:1});
  throw Object.assign(Error('georgia_host_source_ssh_input'),{report:{sourceRequests:1190,sshSessions:1}});
 };
 const report=await run(f);
 assert.equal(report.completed,false);assert.equal(report.sourceRequests,1190);
 assert.equal(report.sourceLeaseChecks,3575);assert.equal(report.sourceSshSessions,1);
 assert.equal(report.sourceProviderSessions,1);assert.equal(report.published,false);
 assert.equal((await f.state.read('accepted')).sha256,before);
});

test('gallery stop progress exposes only the bounded counters for this phase',()=>{
 const phase='georgia_gallery_stopped';
 const row={phase,attemptedRows:4,refusedRows:1,challengeRows:1,http401:0,http403:1,http429:2,unattemptedRows:5};
 const privateData={httpStatuses:{403:1},gallerySourceFile:{path:'private'},attemptedUrls:['private'],message:'private'};
 assert.deepEqual(production.georgiaCycleProgress({...row,...privateData}),row);
 assert.deepEqual(production.georgiaCycleProgress({...row,phase:'georgia_gallery_capture'}),{phase:'georgia_gallery_capture'});
 assert.deepEqual(production.georgiaCycleProgress({phase,http401:-1,http403:'1',http429:1.5,refusedRows:Infinity}),{phase});
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {beginGeorgiaRuntimeContext} from '../scripts/catalog-next/georgia-runtime-context.mjs';
import {georgiaInputFixture} from './helpers/georgia-pricing-input-fixture.mjs';
import {georgiaEntryFixture,git,hash} from './helpers/georgia-entry-fixture.mjs';
import {preservingFixture,retainedFixtureDate} from './helpers/georgia-preserving-source-fixture.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {parserSourceRoot,parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {collectAutoPapaQueueProviderSource} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {assembleGeorgiaProviderPreservingSource,openGeorgiaProviderPreservingSource,openGeorgiaProviderPreservingBaseline}
 from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {georgiaSavedSourceInventory} from '../scripts/catalog-next/georgia-source-inventory.mjs';
import {parserMarketGenerationCollector} from '../scripts/catalog-next/parser-market-generation-gc.mjs';
import {collectGeorgiaCycleSourceOnHost} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {GEORGIA_CYCLE_SAVED_SOURCE_PLAN,validateGeorgiaCycleSavedSourcePlan,selectGeorgiaCycleSavedSource,
 replayGeorgiaCycleSavedSource} from '../scripts/catalog-next/georgia-cycle-saved-source.mjs';
const AUTO='autopapa_georgia_open',MY='myauto_georgia_list';
const readonly=(storage,root)=>({root,assertPrivateBucket:()=>storage.assertPrivateBucket(),read:async key=>{
 assert.ok(key.startsWith(root));return (await storage.read(key)).data;}});
async function fixture(t,{ageHours=49,seed=true}={}){
 const f=await georgiaEntryFixture(t),old=await preservingFixture({observedAt:new Date(Date.now()-ageHours*3600000).toISOString(),
  owner:{runId:'83',attempt:'1',revision:'c'.repeat(40)},autoOwner:{runId:'82',attempt:'1',revision:'d'.repeat(40)}});
 const source=await assembleGeorgiaProviderPreservingSource(old.args);
 for(const [key,bytes]of [...old.storage.objects,...old.provider.objects])await f.storage.write(key,bytes,{ifNoneMatch:'*'});
 const prior=await f.archive({owner:{runId:'84',attempt:'1',revision:'e'.repeat(40)},source});
 Object.assign(f.preparationPlan,{sourceMode:'provider-preserving',bootstrapSource:{version:2,kind:'georgia-provider-preserving-reference-v2',
  identity:old.owner,collectionSha256:source.collection.sha256,sourceObservedAt:source.sourceObservedAt,
  sourceCount:source.sourceCount,providerReferences:source.providerReferences}});f.plan.bootstrapReference=prior.reference;
 await fs.writeFile(path.join(f.root,f.cycle.GEORGIA_CYCLE_PLAN),JSON.stringify(f.plan));
 await fs.writeFile(path.join(f.root,'.github/operations/catalog-next/georgia-preparation-plan.json'),JSON.stringify(f.preparationPlan));
 await git(f.root,'add','--all');await git(f.root,'commit','-qm','synthetic reviewed preserving plan');
 Object.assign(f.environment,{GITHUB_SHA:await git(f.root,'rev-parse','HEAD'),GITHUB_EVENT_NAME:'schedule'});
 if(seed)await f.seedReference(prior.reference);f.events.length=0;
 let sourceRequests=0;
 // These tests supply synthetic business-generation bytes. Exercise the real
 // native presentation request boundary as well, without claiming gallery or
 // historical-rate parser coverage (the prepared-presentation suite owns it).
 const presentationUrls=['https://www.cbr.ru/scripts/XML_daily.asp?date_req=04%2F12%2F2026',
  'https://autopapa.ge/en/usd/toyota/camry/70001'],presentationRequests=[];
 const request=async(url,options)=>{
  if(!presentationUrls.includes(url))return f.deps.request(url,options);
  assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');
  presentationRequests.push(url);return new Response('explicit offline presentation transport');
 };
 const capture=async args=>{
  assert.equal(args.sourceMode,'provider-preserving');assert.ok(args.cycleLease?.nonce);await args.assertNativeAuthority();
  await assert.rejects(args.createProviderStorage({identity:args.identity,sourceId:MY,
   sourceRoot:parserProviderSourceRoot('georgia',args.identity,MY)}),/provider_storage_scope/);
  const root=parserProviderSourceRoot('georgia',args.identity,AUTO),storage=await args.createProviderStorage({identity:args.identity,sourceId:AUTO,sourceRoot:root});
  const saved=await collectAutoPapaQueueProviderSource({identity:args.identity,storage,assertAuthority:args.assertAuthority,now:args.now,
   request:async()=>{sourceRequests++;return new Response(autoPapaHtml({last:1}),{headers:{'content-type':'text/html'}});},pause:async()=>{}});
  const provider=saved.providers[0],proof=provider.paginationProof;
  return {source:saved,providerRequests:sourceRequests,executionMode:'reg-host-worker-v1',sshSessions:1,providerSessions:1,
   hostCleanupConfirmed:true,cycleLeaseChecks:2,inventory:{version:1,kind:'georgia-autopapa-verified-provider-inventory-v1',identity:args.identity,
    sourceId:AUTO,sourceRoot:root,collectionSha256:saved.collection.sha256,sourceCount:saved.sourceCount,sourceObservedAt:saved.sourceObservedAt,
    pageCount:provider.pageCount,requestCount:proof.requestCount,objectCount:2+2*proof.requestCount,
    captureComplete:true,marketCoverageComplete:false,deletionAuthority:false}};
 };
 const prepare=async args=>{
  assert.equal(args.sourceReference.kind,'georgia-provider-preserving-reference-v2');assert.equal(args.sourceReference.providerReferences.length,1);
  await args.assertAuthority();await args.readObject({method:'HEAD',key:'markets/markets.json',maxBytes:1024});
  await args.requestFx('https://www.cbr.ru/scripts/XML_daily.asp',{method:'GET'});
  for(const url of presentationUrls)await args.requestPresentation(url,{method:'GET',redirect:'error',credentials:'omit'});
  const saved=await openGeorgiaProviderPreservingSource({identity:args.sourceReference.identity,
   storage:readonly(args.storage,parserSourceRoot('georgia',args.sourceReference.identity)),
   expectedCollectionSha256:args.sourceReference.collectionSha256,openProviderStorage:async ref=>readonly(args.storage,ref.sourceRoot)});
  assert.deepEqual(saved.retainedBaseline,source.retainedBaseline);
  const generation=await f.archive({owner:args.owner,source:saved,selectedStorage:args.storage});
  return {...generation,prepared:true,published:false,sourceRequests:0,officialFxRequests:1,
   galleryRequests:1,historicalFxRequests:1,presentationPrepared:true};
 };
 const run=overrides=>f.cycle.runGeorgiaNativeCycle({root:f.root,environment:f.environment,...f.deps,capture,prepare,request,
  assertEnabled:async(storage,ids)=>{assert.deepEqual(ids,[AUTO]);return f.deps.assertEnabled(storage);},...overrides});
 return {...f,old,source,prior,run,prepare,sourceRequests:()=>sourceRequests,presentationRequests,presentationUrls};
}

async function savedSourceFixture(t){
 const f=await fixture(t),identity={runId:'90',attempt:'1',revision:'9'.repeat(40)};
 const fresh=await preservingFixture({owner:identity,autoOwner:identity,observedAt:new Date(Date.now()-3600000).toISOString()});
 const source=await assembleGeorgiaProviderPreservingSource({...fresh.args,retainedCapture:f.old.baseline});
 for(const [key,bytes]of [...fresh.storage.objects,...fresh.provider.objects])await f.storage.write(key,bytes,{ifNoneMatch:'*'});
 const plan={version:1,kind:'georgia-cycle-saved-source-plan-v1',market:'georgia',previous:f.prior.reference,
  sourceReference:{version:2,kind:'georgia-provider-preserving-reference-v2',identity,
   collectionSha256:source.collection.sha256,sourceObservedAt:source.sourceObservedAt,
   sourceCount:source.sourceCount,providerReferences:source.providerReferences},sourceDescriptorSha256:hash(JSON.stringify(source))};
 await fs.writeFile(path.join(f.root,GEORGIA_CYCLE_SAVED_SOURCE_PLAN),JSON.stringify(plan));
 await git(f.root,'add','--all');await git(f.root,'commit','-qm','synthetic reviewed saved-source recovery');
 f.environment.GITHUB_SHA=await git(f.root,'rev-parse','HEAD');f.events.length=0;
 return {...f,recoveryPlan:plan,recoverySource:source};
}

test('reviewed saved-source selection binds the old accepted reference and stops after an equal or newer source',async t=>{
 const f=await savedSourceFixture(t),plan=f.recoveryPlan;
 assert.equal(validateGeorgiaCycleSavedSourcePlan(plan),plan);
 assert.equal(selectGeorgiaCycleSavedSource(plan,f.prior.reference),plan);
 assert.equal(selectGeorgiaCycleSavedSource(null,f.prior.reference),null);
 for(const sourceObservedAt of [plan.sourceReference.sourceObservedAt,new Date().toISOString()])
  assert.equal(selectGeorgiaCycleSavedSource(plan,{...f.prior.reference,sourceObservedAt}),null);
 assert.throws(()=>selectGeorgiaCycleSavedSource(plan,{...f.prior.reference,manifestSha256:'f'.repeat(64)}),/saved_source_predecessor/);
 const external=structuredClone(plan);external.sourceReference.providerReferences[0].identity.runId='91';
 external.sourceReference.providerReferences[0].sourceRoot=parserProviderSourceRoot('georgia',external.sourceReference.providerReferences[0].identity,AUTO);
 assert.throws(()=>validateGeorgiaCycleSavedSourcePlan(external),/saved_source_provider/);
 assert.throws(()=>validateGeorgiaCycleSavedSourcePlan({...plan,sourceDescriptorSha256:'unknown'}),/saved_source_plan/);
});

test('saved-source recovery replays genuine immutable provider and retained bytes using their original owners and dates',async t=>{
 const f=await savedSourceFixture(t),plan=f.recoveryPlan,reads=[],writes=f.events.filter(row=>row.kind==='write').length;
 const result=await replayGeorgiaCycleSavedSource({plan,storage:{market:'georgia',assertPrivateBucket:()=>f.storage.assertPrivateBucket(),
  read:async(key,...args)=>{reads.push(key);return f.storage.read(key,...args);}},assertAuthority:async()=>true});
 assert.deepEqual(result.sourceReference,plan.sourceReference);assert.equal(result.report.rawReplayVerified,true);
 assert.equal(result.report.sourceObservedAt,f.recoverySource.sourceObservedAt);assert.equal(result.report.identity.runId,'90');
 assert.equal(result.report.sourceDescriptorSha256,plan.sourceDescriptorSha256);
 assert.equal(result.report.storageReads,reads.length);assert.ok(reads.some(key=>key.includes('/raw/autopapa-list/')));
 assert.ok(reads.some(key=>key.includes('/raw/retained-myauto/')));
 assert.equal(result.report.providerRequests+result.report.sshSessions+result.report.sourceWrites,0);
 assert.equal(result.report.marketCoverageComplete,false);assert.equal(f.sourceRequests(),0);
 assert.equal(f.events.filter(row=>row.kind==='write').length,writes);
});

test('saved-source replay refuses missing or changed bytes, mismatched descriptor and revoked authority before preparation',async t=>{
 const f=await savedSourceFixture(t),plan=f.recoveryPlan,key=plan.sourceReference.providerReferences[0].sourceRoot+'raw/autopapa-list/1.bin';
 const original=f.objects.get(key),args={plan,storage:f.storage,assertAuthority:async()=>true};
 f.objects.delete(key);await assert.rejects(replayGeorgiaCycleSavedSource(args),/saved_source_replay_failed/);
 f.objects.set(key,{...original,data:Buffer.from('changed raw provider bytes')});
 await assert.rejects(replayGeorgiaCycleSavedSource(args),/saved_source_replay_failed/);f.objects.set(key,original);
 await assert.rejects(replayGeorgiaCycleSavedSource({...args,plan:{...plan,sourceDescriptorSha256:'a'.repeat(64)}}),/saved_source_replay_binding/);
 let reads=0;
 await assert.rejects(replayGeorgiaCycleSavedSource({...args,storage:{...f.storage,read:async(...values)=>{reads++;return f.storage.read(...values);}},
  assertAuthority:async()=>{if(reads>=3)throw Error('authority revoked');}}),/saved_source_replay_failed/);
 assert.equal(reads,3);assert.equal(f.sourceRequests(),0);assert.equal(f.events.some(row=>row.kind==='network'),false);
});

test('an ordinary due cycle reuses the reviewed source and atomically accepts a new generation without recollecting',async t=>{
 const f=await savedSourceFixture(t),previous=(await f.state.read('accepted')).value.current,plan=f.recoveryPlan;
 const report=await f.run({capture:()=>assert.fail('a verified saved source must not be recollected'),prepare:async args=>{
  assert.deepEqual(args.sourceReference,plan.sourceReference);assert.equal(args.owner.runId,'77');
  assert.equal(args.sourceReference.identity.runId,'90');assert.deepEqual(args.previousGeneration.reference,previous);
  assert.equal(typeof args.previousGeneration.storage.readGalleryRepair,'function');
  await assert.rejects(args.storage.write(f.recoverySource.sourceRoot+'collection.json',Buffer.from('forbidden'),{ifNoneMatch:'*'}),/preparation_write_scope/);
  await assert.rejects(args.storage.read(f.scope.generationRoot(previous.owner)+'/complete.json'),/preparation_read_scope/);
  return f.prepare(args);
 }});
 assert.equal(report.completed,true,report.errorCode);assert.equal(report.published,true);assert.equal(report.status,'accepted');
 assert.equal(report.sourceExecutionMode,'saved-source-replay-v1');assert.equal(report.sourceReplay.rawReplayVerified,true);
 assert.equal(report.sourceReplay.providerRequests+report.sourceReplay.sshSessions+report.sourceReplay.sourceWrites,0);
 assert.equal(report.sourceRequests+report.sourceSshSessions+report.sourceProviderSessions,0);
 assert.equal(report.officialFxRequests,1);assert.equal(report.galleryRequests,1);assert.equal(report.preparedGenerations,1);
 assert.equal(report.leaseReleased,true);assert.equal(report.runtimeChanged,false);assert.equal(f.sourceRequests(),0);
 const accepted=(await f.state.read('accepted')).value;
 assert.deepEqual(accepted.rollback,previous);assert.equal(accepted.current.owner.runId,'77');
 assert.equal(accepted.current.sourceRoot,f.recoverySource.sourceRoot);assert.equal(accepted.current.sourceReceiptSha256,plan.sourceReference.collectionSha256);
 assert.equal(accepted.current.sourceObservedAt,plan.sourceReference.sourceObservedAt);
 assert.equal(selectGeorgiaCycleSavedSource(plan,accepted.current),null);
 assert.equal(f.events.some(row=>row.kind==='write'&&row.key.includes('/runs/77/1/source/')),false);
 assert.equal(f.events.filter(row=>row.kind==='host'&&row.method==='publish').length,1);
 const current=(await f.state.read('accepted')).sha256,never=()=>assert.fail('accepted saved source is not due');
 const second=await f.run({capture:never,prepare:never,request:never});
 assert.equal(second.status,'not_due',second.errorCode);assert.equal((await f.state.read('accepted')).sha256,current);
});

test('a corrupt reviewed source blocks the ordinary cycle without collecting a replacement or changing accepted data',async t=>{
 const f=await savedSourceFixture(t),before=await f.state.read('accepted');
 const key=f.recoveryPlan.sourceReference.providerReferences[0].sourceRoot+'raw/autopapa-list/1.bin';
 f.objects.set(key,{...f.objects.get(key),data:Buffer.from('changed raw provider bytes')});
 const never=()=>assert.fail('failed replay must stop before source acquisition, preparation or FX');
 const report=await f.run({capture:never,prepare:never,request:never});
 assert.equal(report.completed,false);assert.equal(report.errorCode,'georgia_cycle_native_saved_source_replay_failed');
 assert.equal(report.sourceRequests+report.sourceSshSessions+report.officialFxRequests+report.preparedGenerations,0);
 assert.equal(report.published,false);assert.equal(report.leaseReleased,true);
 assert.deepEqual(await f.state.read('accepted'),before);
 assert.equal(f.events.some(row=>row.kind==='host'&&['init','publish'].includes(row.method)),false);
});
test('a due preserving cycle refreshes only AutoPapa and carries the archived published MyAuto through acceptance',async t=>{
 const f=await fixture(t),previous=(await f.state.read('accepted')).value.current,report=await f.run();
 assert.equal(report.completed,true,report.errorCode);assert.equal(report.status,'accepted');assert.equal(report.sourceProviderSessions,1);
 assert.equal(report.sourceRequests,1);assert.equal(report.officialFxRequests,1);assert.equal(report.preparedGenerations,1);
 assert.equal(report.galleryRequests,1);assert.equal(report.historicalFxRequests,1);assert.equal(report.presentationPrepared,true);
 assert.deepEqual(f.presentationRequests,f.presentationUrls);
 const accepted=(await f.state.read('accepted')).value;assert.deepEqual(accepted.rollback,previous);
 const identity={runId:'77',attempt:'1',revision:f.environment.GITHUB_SHA},root=parserSourceRoot('georgia',identity);
 const source=await openGeorgiaProviderPreservingSource({identity,storage:readonly(f.storage,root),
  expectedCollectionSha256:accepted.current.sourceReceiptSha256,openProviderStorage:async ref=>readonly(f.storage,ref.sourceRoot)});
 assert.deepEqual(source.retainedBaseline,f.source.retainedBaseline);assert.equal(source.providers[1].sourceObservedAt,retainedFixtureDate);
 assert.ok(source.sourceObservedAt>previous.sourceObservedAt);assert.equal(source.providerReferences[0].identity.runId,'77');
 assert.equal(source.marketCoverageComplete,false);assert.equal(source.captureComplete,false);assert.equal(source.assemblyComplete,true);
 const baseline=await openGeorgiaProviderPreservingBaseline({identity,storage:readonly(f.storage,root),expectedCollectionSha256:source.collection.sha256});
 assert.deepEqual(baseline.retainedRows,[f.old.original]);assert.equal(f.deleted.length,0);
 assert.equal([...f.objects.keys()].some(key=>key.startsWith(root+'providers/'+MY+'/')),false);
 assert.equal(f.events.some(row=>row.key?.startsWith('catalog/internal/')||row.key?.startsWith('catalog/generations/')),false);
});
test('not-due and bootstrap preserving paths restore the exact archive without source requests or repricing',async t=>{
 const f=await fixture(t,{ageHours:1}),never=()=>assert.fail('not due must not acquire source or FX');
 const current=(await f.state.read('accepted')).sha256,report=await f.run({capture:never,prepare:never,request:never});
 assert.equal(report.status,'not_due',report.errorCode);assert.equal(report.sourceRequests+report.officialFxRequests,0);
 assert.equal((await f.state.read('accepted')).sha256,current);
 const b=await fixture(t,{seed:false});
 const restored=await b.cycle.restoreGeorgiaCycleGeneration({reference:b.prior.reference,storage:b.storage,
  runnerTemp:b.temporary,preparationPlan:b.preparationPlan});
 assert.equal(restored.manifest.source.assemblyComplete,true);assert.equal(restored.manifest.source.captureComplete,false);
 assert.deepEqual(restored.manifest.source.retainedBaseline,b.source.retainedBaseline);
});
test('a corrupted retained archive blocks the cycle before a fresh provider or FX request and preserves accepted state',async t=>{
 const f=await fixture(t),before=(await f.state.read('accepted')).sha256,key=f.source.sourceRoot+'raw/retained-myauto/1.bin';
 f.objects.set(key,{...f.objects.get(key),data:Buffer.from('tampered')});
 const report=await f.run();assert.equal(report.completed,false);assert.equal(report.sourceRequests+report.officialFxRequests,0);
 assert.equal(f.sourceRequests(),0);assert.equal((await f.state.read('accepted')).sha256,before);assert.equal(f.deleted.length,0);
});
test('provider-preserving wrapper selects the AutoPapa cycle host profile with the existing lease protocol',async()=>{
 const identity={runId:'77',attempt:'1',revision:'a'.repeat(40)},invocation={action:'cycle',sourceSha:identity.revision},lease={marker:'fixture'};
 let called;const result=await collectGeorgiaCycleSourceOnHost({identity,invocation,sourceMode:'provider-preserving',cycleLease:lease,
  collect:async input=>{called=input;return {executionMode:'reg-host-worker-v1',sshSessions:1,providerSessions:1,hostCleanupConfirmed:true,cycleLeaseChecks:1};}});
 assert.equal(called.profile,'autopapa-cycle');assert.equal(called.cycleLease,lease);assert.equal(result.providerSessions,1);
 await assert.rejects(collectGeorgiaCycleSourceOnHost({identity,invocation,sourceMode:'arbitrary',collect:()=>assert.fail('invalid mode')}),/source_host_mode/);
});
test('v2 retirement proves copied baseline but never deletes the external fresh provider or original legacy keys',async t=>{
 const f=await fixture(t),reference=f.prior.reference,source=f.source,inventory=await georgiaSavedSourceInventory({storage:f.storage,source,reference});
 assert.equal(inventory.assemblyComplete,true);assert.equal(inventory.captureComplete,false);
 assert.deepEqual(inventory.retainedExternalProviderRoots,[f.old.provider.root]);
 assert.ok(inventory.objects.every(row=>row.key.startsWith(source.sourceRoot)));
 const external=new Map([...f.objects].filter(([key])=>key.startsWith(f.old.provider.root)));
 const host={runtimeSha:f.plan.runtimeSha,call:async(method,input)=>method==='observe'
  ?{pointer:{current:{generationId:'gen_georgia_999_1'},rollback:null},pointerSha256:'f'.repeat(64)}
  :{generation:input.generation,removed:true,alreadyAbsent:false}};
 const report=await parserMarketGenerationCollector('georgia').collect({storage:f.storage,reference,
  witness:{syntheticAcceptedWitness:true,reference},assertUnreferenced:async()=>({sourceRoots:[],generationIds:[],references:[]}),readSourceInventory:georgiaSavedSourceInventory,host});
 assert.equal(report.completed,true);assert.ok(report.deletedObjects>0);assert.ok(![...f.objects.keys()].some(key=>key.startsWith(source.sourceRoot)));
 for(const [key,value]of external)assert.deepEqual(f.objects.get(key),value);
 assert.equal(f.deleted.some(key=>key.startsWith(f.old.provider.root)||key.startsWith('catalog/generations/')||key.startsWith('catalog/internal/')),false);
});

test('a current or rollback reference protects all copied retained objects during v2 generation retirement',async t=>{
 const f=await fixture(t),reference=f.prior.reference,before=new Map([...f.objects].filter(([key])=>key.startsWith(f.source.sourceRoot)));
 const shared=await f.archive({owner:{runId:'999',attempt:'1',revision:'f'.repeat(40)},source:f.source});
 const host={runtimeSha:f.plan.runtimeSha,call:async(method,input)=>method==='observe'
  ?{pointer:{current:{generationId:'gen_georgia_999_1'},rollback:null},pointerSha256:'f'.repeat(64)}
  :{generation:input.generation,removed:true,alreadyAbsent:false}};
 const report=await parserMarketGenerationCollector('georgia').collect({storage:f.storage,reference,
  witness:{syntheticAcceptedWitness:true,reference},assertUnreferenced:async()=>({sourceRoots:[f.source.sourceRoot],
   generationIds:[shared.reference.generationId],references:[shared.reference]}),
  readSourceInventory:georgiaSavedSourceInventory,host});
 assert.equal(report.completed,true);assert.equal(report.protectedSourceObjectsSkipped,before.size);
 for(const [key,value]of before)assert.deepEqual(f.objects.get(key),value);
 assert.equal(f.deleted.some(key=>key.startsWith(f.source.sourceRoot)),false);
});

test('renewal waits for private bucket verification before pricing inputs without losing the lease',async t=>{
 const f=await fixture(t),inputs=await georgiaInputFixture(t);t.mock.timers.enable({apis:['setInterval']});
 let armed=false,checking=false,pulses=0,readsDuringCheck=0;
 const storage={...f.storage,async assertPrivateBucket(){
  if(armed){
   armed=false;checking=true;
   // REG closes access until both bucket ACL and policy have been verified.
   t.mock.timers.tick(60000);pulses++;
   await new Promise(resolve=>setImmediate(resolve));checking=false;
  }
  return f.storage.assertPrivateBucket();
 },async read(key,...rest){
  if(checking){readsDuringCheck++;throw Error('parser_storage_privacy_not_checked');}
  return f.storage.read(key,...rest);
 }};
 const report=await f.run({createStorage:()=>storage,createInputReader:()=>inputs.readObject,prepare:async args=>{
  await args.assertAuthority();armed=true;
  await args.storage.assertPrivateBucket();
  await args.onProgress({phase:'georgia_inputs_capture',sourceRows:args.sourceReference.sourceCount});
  await beginGeorgiaRuntimeContext({...inputs.start,readObject:async input=>{
   await args.assertAuthority();return args.readObject(input);
  }});
  throw Error('georgia_prepare_test_boundary');
 }});
 assert.equal(pulses,1);
 assert.equal(readsDuringCheck,0);
 assert.ok(report.pricingInputReads>0);assert.equal(report.pricingInputReads,inputs.calls.length);
 assert.equal(report.errorCode,'georgia_prepare_test_boundary');
 assert.equal(report.leaseReleased,true);assert.equal(report.published,false);
});

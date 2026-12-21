import {JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF as combined,
 JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN as historicalEurope,isJapanDrivePageFillEuropeProfile}
 from '../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
import {EUROPE_MODEL_SEARCH_RETAINED_SERVING_PLAN as historicalCombined,isEuropeModelSearchProfile}
 from '../scripts/catalog-next/europe-model-search-code-scope.mjs';
import {plan as modelSearchPlan} from './helpers/europe-model-search-fixture.mjs';
import {JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF as driveCount} from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import {EUROPE_LOCAL_EXACT_SOURCE_PROOF as europe} from '../scripts/catalog-next/europe-local-code-scope.mjs';
import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,georgiaRecommendationsBindingReady} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {setup} from './helpers/georgia-field-runtime-fixture.mjs';
import {georgiaEntryFixture,git} from './helpers/georgia-entry-fixture.mjs';
import {buildGeorgiaFieldGeneration} from '../scripts/catalog-next/georgia-field-generation.mjs';
import {GEORGIA_FIELD_INSTALL_OPERATION,assertGeorgiaFieldCandidate} from '../scripts/catalog-next/georgia-field-install.mjs';
import {readGeorgiaCyclePlans,restoreGeorgiaCycleGeneration,verifyGeorgiaCycleInvocation,
  GEORGIA_CYCLE_MARKER} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {runParserMarketCycle,createParserMarketLeaseManager,parserMarketInstallFiles} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {parserMarketRefreshDecision} from '../scripts/catalog-next/parser-market-cadence.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {savePrivateParserGeneration,restorePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-presentation-code-scope.mjs';
import {GEORGIA_UI_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/japan-drive-code-scope.mjs';

const execute=promisify(execFile),repo=fileURLToPath(new URL('../',import.meta.url));
const historicalChildren=[JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha,driveCount.runtimeSha,europe.runtimeSha];
const hash=value=>createHash('sha256').update(value).digest('hex'),pair=value=>value?{generationId:value.generationId,manifestSha256:value.manifestSha256}:null;
const runtime=GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha,never=()=>assert.fail('field replacement cannot collect source, request FX or prepare prices');

/** The host below is an explicit protocol double. Source/generation/private
 * transport, state/CAS/lease, conditional restore and field validator are real.
 * The native entry's exact actual predecessor gate is not weakened for tests. */
async function fixture(t,{servingRuntimeSha=runtime,servingCodePlan}={}){
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-07T09:00:00.000Z')});
  const f=await setup(t,{presentation:true});let planRoot=repo;
  if(servingCodePlan){
    planRoot=path.join(f.root,'cycle-plans');const directory='.github/operations/catalog-next';
    await fs.mkdir(path.join(planRoot,directory),{recursive:true});
    for(const name of ['georgia-cycle-plan.json','georgia-preparation-plan.json'])
      await fs.copyFile(path.join(repo,directory,name),path.join(planRoot,directory,name));
    await fs.writeFile(path.join(planRoot,directory,'china-code-serving-plan.json'),JSON.stringify(servingCodePlan));
  }
  const {plan,preparationPlan,servingRuntimeShas}=await readGeorgiaCyclePlans(planRoot),
    scope=parserMarketScope('georgia'),model=parserMarketStateModel('georgia'),objects=new Map(),events=[],hooks={write:null,host:null,afterPublish:null};
  let version=0,selectedRuntime=servingRuntimeSha,pointer=null,restores=0,authority=null;
  const neighbours=['china','green','korea'].map(market=>'catalog/market-rebuild/v1/'+market+'/accepted.json');
  for(const key of neighbours)objects.set(key,{etag:'"neighbour"',data:Buffer.from('unchanged accepted '+key)});
  const storage={market:'georgia',assertPrivateBucket:async()=>({verified:true}),
    async read(key){scope.key(key);const row=objects.get(key);return row?{found:true,etag:row.etag,data:Buffer.from(row.data)}:{found:false,etag:null,data:null};},
    async write(key,bytes,condition){scope.key(key);await hooks.write?.(key,bytes,condition);const old=objects.get(key);
      assert.ok(condition.ifNoneMatch==='*'&&!old||condition.ifMatch===old?.etag,'every own-market write remains conditional');
      objects.set(key,{etag:'"v'+(++version)+'"',data:Buffer.from(bytes)});events.push({kind:'write',key});}};
  const archive=async(directory,manifest,owner)=>{
    const files=Object.fromEntries((await fs.readdir(directory)).map(name=>[name,path.join(directory,name)])),
      manifestSha256=hash(await fs.readFile(files['GENERATION.json'])),source=manifest.source;
    const saved=await savePrivateParserGeneration({market:'georgia',owner,files,
      storage:createPrivateParserGenerationStorage({market:'georgia',owner,storage}),binding:{market:'georgia',generationId:manifest.generationId,
        runtimeSha:manifest.pricingRuntimeSha,sourceDescriptorSha256:manifest.files.source.sha256,generationManifestSha256:manifestSha256}});
    const reference={generationId:manifest.generationId,manifestSha256,sourceObservedAt:manifest.sourceObservedAt,pricingAsOf:manifest.pricingAsOf,
      sourceRoot:source.sourceRoot,sourceReceiptSha256:source.sourceCollectionSha,runtimeSha:manifest.pricingRuntimeSha,
      owner,receiptSha256:saved.receiptSha256};return {...saved,reference,paths:files};
  };
  const older=await archive(f.base.directory,f.base.manifest,{runId:'71',attempt:'1',revision:'e'.repeat(40)}),
    previous=await archive(f.parent.directory,f.parent.manifest,{runId:'72',attempt:'1',revision:'e'.repeat(40)});
  const generation=await buildGeorgiaFieldGeneration({...f.args,parentReceipt:previous.receipt,expectedParentReference:previous.reference}),
    candidate=await archive(f.args.outputDirectory,generation.manifest,{runId:'73',attempt:'1',revision:'f'.repeat(40)});
  const replacement={version:1,kind:'georgia-saved-field-install-v1',market:'georgia',servingRuntimeSha,
    previous:previous.reference,candidate:candidate.reference},state=model.createState({storage});
  async function accept(reference){
    const manager=await createParserMarketLeaseManager({market:'georgia',storage,owner:reference.owner});
    try{const intent=await manager.state.reserve({lease:manager.lease,previousAccepted:await state.read('accepted'),candidate:reference,nonce:'9'.repeat(32)});
      await manager.state.commit({lease:manager.lease,intent,verification:{verified:true,...pair(reference)}});
    }finally{await manager.close();}
    const accepted=(await state.read('accepted')).value;pointer={current:pair(accepted.current),rollback:pair(accepted.rollback)};
  }
  await accept(older.reference);await accept(previous.reference);
  const restore=async args=>{events.push({kind:'restore',names:[...args.names]});return restorePrivateParserGeneration(args);};
  const restoreCandidate=async({reference,assertAuthority=authority})=>{
    restores++;assert.deepEqual(reference,candidate.reference);
    const saved=await restoreGeorgiaCycleGeneration({reference,storage,runnerTemp:f.root,preparationPlan,assertAuthority,restore});
    await assertGeorgiaFieldCandidate(saved,replacement,{assertAuthority});return saved;
  };
  const openHost=async()=>{
    events.push({kind:'host_open'});let staged=null,before=null,finished=false;const uploaded=new Map();
    return {failure:null,async close(){events.push({kind:'host_close'});},
      async upload(name,filename,descriptor,{assertAuthority}){
        await assertAuthority();const bytes=await fs.readFile(filename);assert.equal(bytes.length,descriptor.bytes);assert.equal(hash(bytes),descriptor.sha256);
        assert.ok(parserMarketInstallFiles('georgia').includes(name));uploaded.set(name,bytes);events.push({kind:'upload',name});
      },
      async call(method,params){events.push({kind:'host',method,params});await hooks.host?.(method,params);
        if(method==='observe'){
          assert.ok((params.runtimeShas??[params.runtimeSha]).includes(selectedRuntime));
          return {version:1,kind:'georgia-host-observation-v1',runtimeSha:selectedRuntime,pointer:structuredClone(pointer),pointerSha256:hash(JSON.stringify(pointer))};
        }
        if(method==='init'){
          assert.equal(params.market,'georgia');assert.equal(params.runtimeSha,selectedRuntime);assert.equal(params.bootstrap,false);
          assert.equal(params.previousPointerSha256,hash(JSON.stringify(pointer)));
          assert.deepEqual(params.files.map(row=>row.name),parserMarketInstallFiles('georgia'));
          before=structuredClone(pointer);staged=params;return {kind:'georgia-data-stage-ready-v1',generation:params.generation,ready:false,received:{}};
        }
        if(method==='finish'){
          assert.equal(uploaded.size,8);for(const file of staged.files)assert.equal(hash(uploaded.get(file.name)),file.sha256);
          finished=true;return {verified:true,generation:staged.generation};
        }
        if(method==='publish'){
          assert.equal(finished,true);pointer={current:staged.generation,rollback:before.current};await hooks.afterPublish?.();return {generation:pointer.current};
        }
        if(method==='verify'||method==='verify_reference'){
          const generation=method==='verify'?staged.generation:params.generation;assert.deepEqual(pointer.current,generation);return {verified:true,...generation};
        }
        if(method==='rollback'){pointer=before;return {rolledBack:true};}
        assert.fail('unexpected host protocol method '+method);
      }};
  };
  const input={market:'georgia',storage,owner:{runId:'74',attempt:'1',revision:'a'.repeat(40)},plan,servingRuntimeShas,
    savedReplacement:replacement,prepareGeneration:never,restoreGeneration:restoreCandidate,openHost,
    createManager:async args=>{const manager=await createParserMarketLeaseManager(args);authority=manager.assertAuthority;return manager;}};
  const preserved=new Map([...objects].filter(([key])=>key.includes('/generation/')||neighbours.includes(key)).map(([key,row])=>[key,hash(row.data)]));
  t.after(()=>{for(const [key,digest] of preserved)assert.equal(hash(objects.get(key).data),digest,'private generation and neighbours remain immutable');});
  events.length=0;
  return {...f,plan,preparationPlan,scope,model,objects,storage,state,events,hooks,older,previous,candidate,generation,replacement,input,restore,
    count:()=>restores,setRuntime:value=>{selectedRuntime=value;},pointer:()=>structuredClone(pointer)};
}

test('conditional cycle restoration downloads only field evidence and its inherited raw gallery for the typed derivative',async t=>{
  const f=await fixture(t);let guards=0;const assertAuthority=async()=>{guards++;return true;};
  const parent=await restoreGeorgiaCycleGeneration({reference:f.previous.reference,storage:f.storage,runnerTemp:f.root,
    preparationPlan:f.preparationPlan,assertAuthority,restore:f.restore});
  assert.equal(parent.fieldEvidence,undefined);assert.equal(parent.cleanupDirectories.length,1);
  assert.deepEqual(f.events.filter(row=>row.kind==='restore').map(row=>row.names),[parserMarketInstallFiles('georgia')]);
  f.events.length=0;
  const saved=await restoreGeorgiaCycleGeneration({reference:f.candidate.reference,storage:f.storage,runnerTemp:f.root,
    preparationPlan:f.preparationPlan,assertAuthority,restore:f.restore});
  assert.equal(saved.cleanupDirectories.length,2);assert.equal(saved.fieldEvidence.coverage.verifiedRows,7);
  assert.deepEqual(f.events.filter(row=>row.kind==='restore').map(row=>row.names),[parserMarketInstallFiles('georgia'),['FIELD_ENRICHMENT.json','GALLERY_SOURCE.ndjson']]);
  assert.equal(hash(await fs.readFile(saved.paths['FIELD_ENRICHMENT.json'])),f.generation.manifest.files.fieldEnrichment.sha256);
  assert.equal(hash(await fs.readFile(saved.paths['GALLERY_SOURCE.ndjson'])),f.generation.manifest.files.gallerySource.sha256);
  assert.equal(await assertGeorgiaFieldCandidate(saved,f.replacement,{assertAuthority}),saved);assert.ok(guards<20);
});

test('a missing private field or inherited gallery part fails closed and removes both restore directories',async t=>{
  const f=await fixture(t);
  for(const name of ['FIELD_ENRICHMENT.json','GALLERY_SOURCE.ndjson'])await t.test(name,async()=>{
    const part=f.candidate.receipt.files.find(row=>row.name===name).parts[0],saved=f.objects.get(part.key);f.objects.delete(part.key);
    try{await assert.rejects(restoreGeorgiaCycleGeneration({reference:f.candidate.reference,storage:f.storage,runnerTemp:f.root,
      preparationPlan:f.preparationPlan,restore:f.restore}),/parser_private_read_missing/);
      assert.equal((await fs.readdir(f.root)).some(entry=>entry.startsWith('georgia-recover-')||entry.startsWith('georgia-fields-recover-')),false);
    }finally{f.objects.set(part.key,saved);}
  });
  assert.deepEqual((await f.state.read('accepted')).value.current,f.previous.reference);
});

test('shared field replacement publishes only Georgia with the same cadence, preserved rollback and fresh released lease',async t=>{
  const f=await fixture(t),oldAccepted=await f.state.read('accepted'),oldLease=await f.state.read('lease'),
    oldDue=parserMarketRefreshDecision({market:'georgia',accepted:oldAccepted.value,intent:(await f.state.read('intent')).value});
  assert.equal(oldDue.due,false);
  const report=await runParserMarketCycle(f.input);assert.equal(report.status,'accepted');assert.equal(report.completed,true);
  assert.equal(report.published,true);assert.equal(report.leaseReleased,true);assert.equal(report.servingRuntimeSha,runtime);assert.equal(f.count(),1);
  const accepted=await f.state.read('accepted'),lease=await f.state.read('lease');
  assert.deepEqual(accepted.value.current,f.candidate.reference);assert.deepEqual(accepted.value.rollback,f.previous.reference);
  assert.deepEqual(f.pointer(),{current:pair(f.candidate.reference),rollback:pair(f.previous.reference)});
  assert.equal(lease.value.status,'released');assert.ok(lease.value.epoch>oldLease.value.epoch);
  const due=parserMarketRefreshDecision({market:'georgia',accepted:accepted.value,intent:(await f.state.read('intent')).value});
  assert.deepEqual(due,oldDue);assert.equal(report.sourceObservedAt,oldAccepted.value.current.sourceObservedAt);
  assert.equal(report.pricingAsOf,oldAccepted.value.current.pricingAsOf);assert.equal(report.retention.completed,true);assert.equal(report.retention.enqueued,1);
  const queue=JSON.parse((await f.storage.read(f.scope.root+'gc/queue.json')).data);
  assert.deepEqual(queue.items.map(row=>row.reference),[f.older.reference]);
  const verify=f.events.findIndex(row=>row.kind==='host'&&row.method==='verify');
  assert.ok(f.events.slice(verify+1).some(row=>row.kind==='write'&&row.key===f.model.keys.accepted));
  assert.ok(f.events.filter(row=>row.kind==='write').every(row=>row.key.startsWith(f.scope.root)));
  assert.equal(f.events.some(row=>row.kind==='write'&&row.key.includes('/source/')),false);
  assert.equal(f.events.some(row=>row.kind==='upload'&&row.name==='FIELD_ENRICHMENT.json'),false);
  const start=f.events.length,repeat=await runParserMarketCycle(f.input);assert.equal(repeat.status,'already_accepted');assert.equal(f.count(),1);
  assert.equal(repeat.leaseReleased,true);assert.deepEqual(await f.state.read('accepted'),accepted);
  assert.deepEqual(f.events.slice(start).filter(row=>row.kind==='host').map(row=>row.method),['observe','verify_reference']);
  const beforeSchedule=f.events.length,scheduled=await runParserMarketCycle({...f.input,savedReplacement:null,scheduled:true});
  assert.equal(scheduled.status,'not_due');assert.equal(scheduled.nextDueAt,oldDue.dueAt);assert.equal(f.count(),1);
  assert.equal(f.events.slice(beforeSchedule).some(row=>row.kind==='host_open'||row.kind==='restore'),false);
});

for(const [name,servingRuntimeSha,servingCodePlan,selectedChildren] of [
  ['J1',JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha,historicalEurope,historicalChildren],
  ['J1 with selected 575 history',JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha,historicalCombined,[...historicalChildren,combined.runtimeSha]],
  ['J1 with selected model-search history',JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha,modelSearchPlan,[...historicalChildren,combined.runtimeSha,modelSearchPlan.runtimeSha]],
])test(name+' field replacement publishes the exact candidate and repeats idempotently without another restore',async t=>{
  if(servingCodePlan===historicalCombined)assert.equal(isJapanDrivePageFillEuropeProfile(servingCodePlan),true);
  if(servingCodePlan===modelSearchPlan)assert.equal(isEuropeModelSearchProfile(servingCodePlan),true);
  const f=await fixture(t,{servingRuntimeSha,servingCodePlan}),
    oldAccepted=await f.state.read('accepted'),oldDue=parserMarketRefreshDecision({market:'georgia',accepted:oldAccepted.value,
      intent:(await f.state.read('intent')).value});
  const result=await runParserMarketCycle(f.input);
  assert.equal(result.status,'accepted');assert.equal(result.completed,true);assert.equal(result.published,true);
  assert.equal(result.leaseReleased,true);assert.equal(result.servingRuntimeSha,servingRuntimeSha);assert.equal(f.count(),1);
  assert.equal(f.events.find(row=>row.kind==='host'&&row.method==='init').params.runtimeSha,servingRuntimeSha);
  const observedChoices=f.events.find(row=>row.kind==='host'&&row.method==='observe').params.runtimeShas;
  assert.deepEqual(observedChoices,f.input.servingRuntimeShas);
  assert.deepEqual(observedChoices,[f.plan.runtimeSha,GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF.runtimeSha,
    GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha,
    ...(georgiaRecommendationsBindingReady()?[GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha]:[]),
    ...selectedChildren]);
  assert.equal(observedChoices.at(-1-Number(georgiaRecommendationsBindingReady())-selectedChildren.length),JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha);
  if(georgiaRecommendationsBindingReady())assert.equal(observedChoices.at(-1-selectedChildren.length),GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF.runtimeSha);
  const accepted=await f.state.read('accepted');
  assert.deepEqual(accepted.value.current,f.candidate.reference);assert.deepEqual(accepted.value.rollback,f.previous.reference);
  assert.deepEqual(f.pointer(),{current:pair(f.candidate.reference),rollback:pair(f.previous.reference)});
  assert.deepEqual(parserMarketRefreshDecision({market:'georgia',accepted:accepted.value,intent:(await f.state.read('intent')).value}),oldDue);
  const start=f.events.length,repeat=await runParserMarketCycle(f.input);
  assert.equal(repeat.status,'already_accepted');assert.equal(repeat.completed,true);assert.equal(repeat.leaseReleased,true);
  assert.equal(repeat.servingRuntimeSha,servingRuntimeSha);assert.equal(f.count(),1);assert.deepEqual(await f.state.read('accepted'),accepted);
  assert.equal(f.events.slice(start).some(row=>row.kind==='restore'||row.kind==='upload'),false);
  assert.deepEqual(f.events.slice(start).filter(row=>row.kind==='host').map(row=>row.method),['observe','verify_reference']);
});

for(const [name,servingCodePlan]of [['575',historicalCombined],['model-search',modelSearchPlan]])
test(name+' serving history does not authorize the historical saved-field install on an unreviewed replacement runtime',async t=>{
  const f=await fixture(t,{servingRuntimeSha:servingCodePlan.runtimeSha,servingCodePlan}),accepted=await f.state.read('accepted');
  await assert.rejects(runParserMarketCycle(f.input),/georgia_field_install_replacement/);
  assert.deepEqual(await f.state.read('accepted'),accepted);
  assert.equal(f.events.some(row=>row.kind==='upload'||row.kind==='host'&&['init','publish'].includes(row.method)),false);
  assert.equal((await f.state.read('lease')).value.status,'released');
});

test('C7 and J1 plans cannot be interchanged with the other observed runtime before restoration',async t=>{
  for(const [planned,observed]of [[runtime,JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha],
    [JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha,runtime]])await t.test(planned===runtime?'C7 plan on J1':'J1 plan on C7',async t=>{
    const f=await fixture(t,{servingRuntimeSha:planned}),accepted=await f.state.read('accepted');f.setRuntime(observed);
    await assert.rejects(runParserMarketCycle(f.input),/parser_cycle_saved_replacement_runtime/);
    assert.equal(f.count(),0);assert.deepEqual(await f.state.read('accepted'),accepted);
    assert.equal(f.events.some(row=>row.kind==='host'&&['init','publish'].includes(row.method)),false);
    assert.equal((await f.state.read('lease')).value.status,'released');
  });
});

test('wrong predecessor, observed runtime and scheduled replacement fail before any installation',async t=>{
  for(const mode of ['predecessor','runtime','schedule'])await t.test(mode,async t=>{
    const f=await fixture(t),accepted=await f.state.read('accepted'),input={...f.input};
    if(mode==='predecessor')input.savedReplacement={...f.replacement,previous:{...f.replacement.previous,manifestSha256:'d'.repeat(64)}};
    if(mode==='runtime')f.setRuntime(GEORGIA_FILTER_EXACT_SOURCE_PROOF.retainedRuntime);
    if(mode==='schedule')input.scheduled=true;
    await assert.rejects(runParserMarketCycle(input),new RegExp('parser_cycle_saved_replacement'+(mode==='schedule'?'$':'_'+mode)));
    assert.equal(f.count(),0);assert.deepEqual(await f.state.read('accepted'),accepted);
    assert.equal(f.events.some(row=>row.kind==='host'&&['init','publish'].includes(row.method)),false);
    assert.equal((await f.state.read('lease')).value.status,'released');
  });
});

test('host verification or accepted CAS failure restores the predecessor; the same immutable candidate can resume',async t=>{
  for(const mode of ['verification','accepted CAS'])await t.test(mode,async t=>{
    const f=await fixture(t),accepted=await f.state.read('accepted'),pointer=f.pointer();
    if(mode==='verification')f.hooks.host=method=>{if(method==='verify')throw Error('parser_host_synthetic_verification');};
    else f.hooks.write=key=>{if(key===f.model.keys.accepted)throw Error('synthetic accepted CAS failure');};
    await assert.rejects(runParserMarketCycle(f.input),error=>{
      assert.equal(error.report.rolledBack,true);assert.equal(error.report.published,false);assert.equal(error.report.leaseReleased,true);return true;
    });
    assert.deepEqual(await f.state.read('accepted'),accepted);assert.deepEqual(f.pointer(),pointer);
    assert.equal((await f.state.read('intent')).value.status,'prepared');
    f.hooks.host=null;f.hooks.write=null;const result=await runParserMarketCycle(f.input);
    assert.equal(result.status,'accepted');assert.equal(result.leaseReleased,true);assert.equal(f.count(),2);
    assert.deepEqual((await f.state.read('accepted')).value.current,f.candidate.reference);
  });
});

test('an unknown publish acknowledgement reconciles the already visible exact candidate without another restore or upload',async t=>{
  const f=await fixture(t),accepted=await f.state.read('accepted');let first=true;
  f.hooks.afterPublish=()=>{if(first){first=false;throw Error('parser_host_synthetic_reply_lost');}};
  await assert.rejects(runParserMarketCycle(f.input),error=>{assert.equal(error.report.published,false);assert.equal(error.report.leaseReleased,true);return true;});
  assert.deepEqual(await f.state.read('accepted'),accepted);assert.deepEqual(f.pointer().current,pair(f.candidate.reference));
  const start=f.events.length,resumed=await runParserMarketCycle(f.input);assert.equal(resumed.status,'accepted');assert.equal(resumed.leaseReleased,true);
  assert.equal(f.count(),1);assert.equal(f.events.slice(start).some(row=>row.kind==='restore'||row.kind==='upload'),false);
  assert.deepEqual((await f.state.read('accepted')).value.current,f.candidate.reference);
});

test('another live Georgia lease prevents archive restoration and all host mutations',async t=>{
  const f=await fixture(t),other=await createParserMarketLeaseManager({market:'georgia',storage:f.storage,
    owner:{runId:'888',attempt:'1',revision:'b'.repeat(40)}}),accepted=await f.state.read('accepted');
  try{const before=await f.state.read('lease');await assert.rejects(runParserMarketCycle(f.input),/lease_busy/);
    assert.deepEqual(await f.state.read('lease'),before);assert.deepEqual(await f.state.read('accepted'),accepted);assert.equal(f.count(),0);
    assert.equal(f.events.some(row=>row.kind==='host_open'),false);
  }finally{await other.close();}
});

test('the field action is marker-only and push-only; normal schedules cannot invoke it',async t=>{
  const f=await georgiaEntryFixture(t,{operation:GEORGIA_FIELD_INSTALL_OPERATION});
  assert.equal(verifyGeorgiaCycleInvocation(f).action,'install-fields');
  assert.equal(verifyGeorgiaCycleInvocation({...f,environment:{...f.environment,GITHUB_EVENT_NAME:'schedule'}}).action,'cycle');
  assert.throws(()=>verifyGeorgiaCycleInvocation({...f,environment:{...f.environment,GITHUB_EVENT_NAME:'workflow_dispatch',
    GEORGIA_CYCLE_ACTION:'install-fields'}}),/action/);
  const changed=await georgiaEntryFixture(t,{operation:GEORGIA_FIELD_INSTALL_OPERATION,extra:true});
  assert.throws(()=>verifyGeorgiaCycleInvocation(changed),/marker_only_diff/);
  for(const patch of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'prepare'},{GITHUB_EVENT_NAME:'pull_request'}])
    assert.throws(()=>verifyGeorgiaCycleInvocation({...f,environment:{...f.environment,...patch}}),/(readonly_invocation|georgia_cycle_native)_/);
});

test('the verified field-install CLI checkout branch performs no pricing-runtime checkout',async t=>{
  const f=await georgiaEntryFixture(t,{operation:GEORGIA_FIELD_INSTALL_OPERATION}),original=path.join(repo,'scripts/catalog-next/georgia-cycle-entry.mjs'),
    filename=path.join(f.root,'scripts/catalog-next/georgia-cycle-entry.mjs');
  const code=(await fs.readFile(original,'utf8')).replace(/(\bfrom\s*|\bimport\s*\()(['"])(\.{1,2}\/[^'"\n]+)\2/g,
    (_,prefix,quote,specifier)=>prefix+quote+pathToFileURL(path.resolve(path.dirname(original),specifier)).href+quote);
  await fs.mkdir(path.dirname(filename),{recursive:true});await fs.writeFile(filename,code);
  await git(f.root,'add','scripts/catalog-next/georgia-cycle-entry.mjs');await git(f.root,'commit','-qm','isolated actual CLI source');
  const approved=await git(f.root,'rev-parse','HEAD');
  await fs.writeFile(path.join(f.root,GEORGIA_CYCLE_MARKER),JSON.stringify({version:1,operation:GEORGIA_FIELD_INSTALL_OPERATION,approvedSourceSha:approved}));
  await git(f.root,'add',GEORGIA_CYCLE_MARKER);await git(f.root,'commit','-qm','field-only CLI marker');
  const revision=await git(f.root,'rev-parse','HEAD');f.environment.GITHUB_SHA=revision;
  await fs.writeFile(f.environment.GITHUB_EVENT_PATH,JSON.stringify({before:approved,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const result=await execute(process.execPath,['--import',path.join(repo,'node_modules/tsx/dist/loader.mjs'),
    '--import',path.join(repo,'tests/helpers/offline-fetch.mjs'),filename,'--checkout'],{cwd:f.root,env:{...process.env,...f.environment}});
  assert.deepEqual(JSON.parse(result.stdout.trim()),{phase:'georgia_pricing_checkout_not_needed'});
  assert.equal((await fs.readdir(f.temporary)).some(name=>name.startsWith('georgia-pricing-runtime')),false);
});

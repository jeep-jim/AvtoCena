import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {galleryInstallFixture} from './helpers/georgia-gallery-install-fixture.mjs';
import {georgiaEntryFixture,git} from './helpers/georgia-entry-fixture.mjs';
import {GEORGIA_GALLERY_INSTALL_OPERATION,GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME,GEORGIA_GALLERY_INSTALL_PLAN,GEORGIA_GALLERY_INSTALL_PREVIOUS} from '../scripts/catalog-next/georgia-gallery-install.mjs';
import {readGeorgiaCyclePlans,restoreGeorgiaCycleGeneration,verifyGeorgiaCycleInvocation,
  GEORGIA_CYCLE_MARKER} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {runParserMarketCycle,createParserMarketLeaseManager,parserMarketInstallFiles} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {parserMarketRefreshDecision} from '../scripts/catalog-next/parser-market-cadence.mjs';
import {restorePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';

const execute=promisify(execFile),repo=fileURLToPath(new URL('../',import.meta.url));
const hash=value=>createHash('sha256').update(value).digest('hex'),pair=value=>value?{generationId:value.generationId,manifestSha256:value.manifestSha256}:null;
const runtime=GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME,never=()=>assert.fail('gallery replacement cannot collect source, request FX or prepare prices');

/** The host below is an explicit protocol double. Source/generation/private
 * transport, state/CAS/lease, conditional restore and gallery and inherited FIELD validators are real.
 * The native entry's exact actual predecessor gate is not weakened for tests. */
async function fixture(t,{servingRuntimeSha=runtime}={}){
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-07T09:00:00.000Z')});
  const built=await galleryInstallFixture(t),f=built.f,{plan,preparationPlan,servingRuntimeShas}=await readGeorgiaCyclePlans(repo),
    scope=parserMarketScope('georgia'),model=parserMarketStateModel('georgia'),objects=new Map(),events=[],hooks={write:null,host:null,afterPublish:null};
  let version=0,selectedRuntime=servingRuntimeSha,pointer=null,restores=0,authority=null;
  const neighbours=['china','green','korea'].map(market=>'catalog/market-rebuild/v1/'+market+'/accepted.json');
  for(const key of neighbours)objects.set(key,{etag:'"neighbour"',data:Buffer.from('unchanged accepted '+key)});
  const storage={market:'georgia',assertPrivateBucket:async()=>({verified:true}),
    async read(key){scope.key(key);const row=objects.get(key);return row?{found:true,etag:row.etag,data:Buffer.from(row.data)}:{found:false,etag:null,data:null};},
    async write(key,bytes,condition){scope.key(key);await hooks.write?.(key,bytes,condition);const old=objects.get(key);
      assert.ok(condition.ifNoneMatch==='*'&&!old||condition.ifMatch===old?.etag,'every own-market write remains conditional');
      objects.set(key,{etag:'"v'+(++version)+'"',data:Buffer.from(bytes)});events.push({kind:'write',key});}};
  for(const [key,bytes]of built.store.objects)objects.set(key,{etag:'"private"',data:Buffer.from(bytes)});
  const older=built.older,previous=built.parent,candidate=built.candidate,generation=built.generation;
  const replacement={version:1,kind:'georgia-saved-gallery-install-v1',market:'georgia',servingRuntimeSha,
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
    const saved=await restoreGeorgiaCycleGeneration({reference,storage,runnerTemp:f.root,preparationPlan,assertAuthority,restore,galleryReplacement:replacement});
    return saved;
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

test('shared gallery replacement publishes only Georgia with the same cadence, preserved rollback and fresh released lease',async t=>{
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
  assert.deepEqual(f.events.filter(row=>row.kind==='upload').map(row=>row.name),parserMarketInstallFiles('georgia'));
  assert.equal(f.events.some(row=>row.kind==='upload'&&['FIELD_ENRICHMENT.json','GALLERY_ENRICHMENT.json','PHOTO_GALLERY_SOURCE.ndjson','GALLERY_SOURCE.ndjson'].includes(row.name)),false);
  assert.equal(f.generation.manifest.galleryEnrichment.allNonImageFieldsPreserved,true);
  assert.deepEqual(f.events.filter(row=>row.kind==='restore').flatMap(row=>row.names).sort(),Object.keys(f.candidate.paths).sort());
  const start=f.events.length,repeat=await runParserMarketCycle(f.input);assert.equal(repeat.status,'already_accepted');assert.equal(f.count(),1);
  assert.equal(repeat.leaseReleased,true);assert.deepEqual(await f.state.read('accepted'),accepted);
  assert.deepEqual(f.events.slice(start).filter(row=>row.kind==='host').map(row=>row.method),['observe','verify_reference']);
  const beforeSchedule=f.events.length,scheduled=await runParserMarketCycle({...f.input,savedReplacement:null,scheduled:true});
  assert.equal(scheduled.status,'not_due');assert.equal(scheduled.nextDueAt,oldDue.dueAt);assert.equal(f.count(),1);
  assert.equal(f.events.slice(beforeSchedule).some(row=>row.kind==='host_open'||row.kind==='restore'),false);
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


test('the gallery action is marker-only and push-only; normal schedules cannot invoke it',async t=>{
  const f=await georgiaEntryFixture(t,{operation:GEORGIA_GALLERY_INSTALL_OPERATION});
  assert.equal(verifyGeorgiaCycleInvocation(f).action,'install-galleries');
  assert.equal(verifyGeorgiaCycleInvocation({...f,environment:{...f.environment,GITHUB_EVENT_NAME:'schedule'}}).action,'cycle');
  assert.throws(()=>verifyGeorgiaCycleInvocation({...f,environment:{...f.environment,GITHUB_EVENT_NAME:'workflow_dispatch',
    GEORGIA_CYCLE_ACTION:'install-galleries'}}),/action/);
  const changed=await georgiaEntryFixture(t,{operation:GEORGIA_GALLERY_INSTALL_OPERATION,extra:true});
  assert.throws(()=>verifyGeorgiaCycleInvocation(changed),/marker_only_diff/);
  for(const patch of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'prepare'},{GITHUB_EVENT_NAME:'pull_request'}])
    assert.throws(()=>verifyGeorgiaCycleInvocation({...f,environment:{...f.environment,...patch}}),/(readonly_invocation|georgia_cycle_native)_/);
});

test('the native gallery route rejects an unarmed plan before credentials and a foreign accepted predecessor before restore',async t=>{
  for(const armed of [false,true])await t.test(armed?'foreign predecessor':'unarmed',async t=>{
    const f=await georgiaEntryFixture(t,{operation:GEORGIA_GALLERY_INSTALL_OPERATION});await f.seed();
    const previous=structuredClone(GEORGIA_GALLERY_INSTALL_PREVIOUS),candidate=armed?{...structuredClone(previous),
      generationId:'gen_georgia_987654321_1',manifestSha256:'b'.repeat(64),receiptSha256:'c'.repeat(64),
      owner:{runId:'987654321',attempt:'1',revision:'a'.repeat(40)}}:null;
    const replacement={version:1,kind:'georgia-saved-gallery-install-v1',market:'georgia',previous,candidate,
      servingRuntimeSha:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME};
    await fs.writeFile(path.join(f.root,GEORGIA_GALLERY_INSTALL_PLAN),JSON.stringify(replacement));
    await git(f.root,'add','--all');await git(f.root,'commit','-qm','reviewed gallery test plan');
    const approved=await git(f.root,'rev-parse','HEAD');
    await fs.writeFile(path.join(f.root,GEORGIA_CYCLE_MARKER),JSON.stringify({version:1,
      operation:GEORGIA_GALLERY_INSTALL_OPERATION,approvedSourceSha:approved}));
    await git(f.root,'add','--all');await git(f.root,'commit','-qm','gallery plan test marker');
    f.environment.GITHUB_SHA=await git(f.root,'rev-parse','HEAD');
    await fs.writeFile(f.environment.GITHUB_EVENT_PATH,JSON.stringify({before:approved,after:f.environment.GITHUB_SHA,
      ref:'refs/heads/main',created:false,deleted:false,forced:false}));
    const before=await f.state.read('accepted');let storageCalls=0;
    const input={root:f.root,environment:f.environment,...f.deps,capture:never,prepare:never,request:never,
      createInputReader:never,restore:never,openHost:never,
      createStorage:args=>{storageCalls++;return f.deps.createStorage(args);}};
    if(!armed){await assert.rejects(f.cycle.runGeorgiaNativeCycle(input),/gallery_install_unarmed/);assert.equal(storageCalls,0);}
    else{
      const report=await f.cycle.runGeorgiaNativeCycle(input);assert.equal(report.completed,false);assert.equal(report.published,false);
      assert.equal(report.errorCode,'parser_cycle_saved_replacement_predecessor');assert.equal(report.leaseReleased,true);
      assert.equal(report.sourceRequests+report.officialFxRequests+report.galleryRequests+report.historicalFxRequests
        +report.pricingInputReads+report.preparedGenerations+report.restoredGenerations+report.hostSessions,0);
    }
    assert.deepEqual(await f.state.read('accepted'),before);
  });
});


test('the verified gallery-install CLI checkout branch performs no pricing-runtime checkout',async t=>{
  const f=await georgiaEntryFixture(t,{operation:GEORGIA_GALLERY_INSTALL_OPERATION}),original=path.join(repo,'scripts/catalog-next/georgia-cycle-entry.mjs'),
    filename=path.join(f.root,'scripts/catalog-next/georgia-cycle-entry.mjs');
  const code=(await fs.readFile(original,'utf8')).replace(/(\bfrom\s*|\bimport\s*\()(['"])(\.{1,2}\/[^'"\n]+)\2/g,
    (_,prefix,quote,specifier)=>prefix+quote+pathToFileURL(path.resolve(path.dirname(original),specifier)).href+quote);
  await fs.mkdir(path.dirname(filename),{recursive:true});await fs.writeFile(filename,code);
  await git(f.root,'add','scripts/catalog-next/georgia-cycle-entry.mjs');await git(f.root,'commit','-qm','isolated actual CLI source');
  const approved=await git(f.root,'rev-parse','HEAD');
  await fs.writeFile(path.join(f.root,GEORGIA_CYCLE_MARKER),JSON.stringify({version:1,operation:GEORGIA_GALLERY_INSTALL_OPERATION,approvedSourceSha:approved}));
  await git(f.root,'add',GEORGIA_CYCLE_MARKER);await git(f.root,'commit','-qm','gallery-only CLI marker');
  const revision=await git(f.root,'rev-parse','HEAD');f.environment.GITHUB_SHA=revision;
  await fs.writeFile(f.environment.GITHUB_EVENT_PATH,JSON.stringify({before:approved,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const result=await execute(process.execPath,['--import',path.join(repo,'node_modules/tsx/dist/loader.mjs'),
    '--import',path.join(repo,'tests/helpers/offline-fetch.mjs'),filename,'--checkout'],{cwd:f.root,env:{...process.env,...f.environment}});
  assert.deepEqual(JSON.parse(result.stdout.trim()),{phase:'georgia_pricing_checkout_not_needed'});
  assert.equal((await fs.readdir(f.temporary)).some(name=>name.startsWith('georgia-pricing-runtime')),false);
});

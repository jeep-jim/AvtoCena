import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {runGreenNativeRetention,verifyGreenRetentionInvocation,createGreenRetentionPinReader,GREEN_RETENTION_WORKFLOW} from '../scripts/catalog-next/green-retention-entry.mjs';
import {GREEN_CYCLE_PLAN} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {GREEN_PREPARATION_PLAN} from '../scripts/catalog-next/green-native-prepare.mjs';
import {GEORGIA_LOCAL_RETAINED_SERVING_PLAN,GEORGIA_LOCAL_RETAINED_IMAGE,georgiaLocalBindingReady} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';
import {createParserMarketLeaseManager} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {savePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {collectGreenSavedSource,greenSavedSourceRoot} from '../scripts/catalog-next/green-saved-source.mjs';
import {runGeorgiaBoundFixtureTests} from './helpers/georgia-bound-unit-harness.mjs';
import {GEORGIA_FILTER_RETAINED_SERVING_PLAN,GEORGIA_FILTER_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {GEORGIA_UI_RETAINED_SERVING_PLAN,GEORGIA_UI_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';

const execute=promisify(execFile),hash=value=>createHash('sha256').update(value).digest('hex');
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
const pair=value=>value?{generationId:value.generationId,manifestSha256:value.manifestSha256}:null;
const turn=()=>new Promise(resolve=>setImmediate(resolve));

async function fixture(t,{generations=3,servingPlan=GEORGIA_LOCAL_RETAINED_SERVING_PLAN,runtimeSha}={}){
 const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'green-native-retention-'));t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
 const root=path.join(temporary,'repo'),scope=parserMarketScope('green'),model=parserMarketStateModel('green'),objects=new Map(),events=[],deleted=[];
 let etag=0;const hooks={remove:null,pins:null,observe:null},retired=new Set();
 const storage={market:'green',root:scope.root,assertPrivateBucket:async()=>({verified:true}),
  async read(key){scope.key(key);const row=objects.get(key);return row?{found:true,etag:row.etag,data:Buffer.from(row.data)}:{found:false,etag:null,data:null};},
  async write(key,bytes,condition){scope.key(key);const prior=objects.get(key);assert.ok(condition.ifNoneMatch==='*'&&!prior||condition.ifMatch===prior?.etag);
   objects.set(key,{data:Buffer.from(bytes),etag:'"e'+(++etag)+'"'});events.push({kind:'write',key});},
  async list(prefix){scope.prefix(prefix);return [...objects].filter(([key])=>key.startsWith(prefix)).map(([key,row])=>({key,etag:row.etag,size:row.data.length}));},
  async remove(key,condition){scope.immutable(key);await hooks.remove?.(key);const row=objects.get(key);assert.equal(row?.etag,condition.ifMatch);
   objects.delete(key);deleted.push(key);events.push({kind:'delete',key});return {removed:true,absent:true};}};
 const plan=JSON.parse(await fs.readFile(new URL('../'+GREEN_CYCLE_PLAN,import.meta.url),'utf8'));plan.bootstrapReference=null;
 let runtime=runtimeSha??plan.runtimeSha;
 const preparationPlan=JSON.parse(await fs.readFile(new URL('../'+GREEN_PREPARATION_PLAN,import.meta.url),'utf8'));
 await fs.mkdir(path.dirname(path.join(root,GREEN_CYCLE_PLAN)),{recursive:true});
 await fs.writeFile(path.join(root,GREEN_CYCLE_PLAN),JSON.stringify(plan));await fs.writeFile(path.join(root,GREEN_PREPARATION_PLAN),JSON.stringify(preparationPlan));
 await fs.writeFile(path.join(root,'.github/operations/catalog-next/china-code-serving-plan.json'),JSON.stringify(servingPlan));
 await git(root,'init','-q','--initial-branch=main');await git(root,'add','--all');await git(root,'commit','-qm','synthetic reviewed retention');
 const revision=await git(root,'rev-parse','HEAD'),environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
  GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'77',GITHUB_SHA:revision,GITHUB_JOB:'cleanup',GITHUB_EVENT_NAME:'schedule',
  GITHUB_WORKFLOW_REF:GREEN_RETENTION_WORKFLOW,RUNNER_TEMP:temporary,SSH_PRIVATE_KEY:'synthetic-private-key-never-print'};
 const state=model.createState({storage}),references=[];
 for(let index=1;index<=generations;index++){
  const owner={runId:String(100+index),attempt:'1',revision:'a'.repeat(40)},identity={...owner,runId:String(200+index)},sourceRoot=greenSavedSourceRoot(identity);
  let tick=Date.now()-(generations-index+1)*49*3600000;
  const source=await collectGreenSavedSource({identity,storage:{root:sourceRoot,assertPrivateBucket:()=>storage.assertPrivateBucket(),
   read:async key=>(await storage.read(key)).data,create:(...args)=>storage.write(...args)},assertAuthority:async()=>true,now:()=>new Date(tick++).toISOString(),
   pause:async()=>{},request:async url=>new Response(JSON.stringify(url.includes('/auto/calculator')
    ?{data:{params:{nodes:[{parameter:'automobile_freight',constant:'74000',paramGroupConditions:[]}]}}}
    :url.includes('/exchange-rate/')?{data:{exchangeRate:{sell:'56.7',nominal:'100'}}}
    :{data:{lotsPaginatedList:{totalCount:0,items:[]}}}),{headers:{'content-type':'application/json'}})});
  const descriptor={version:1,kind:'green-generation-source-v1',market:'green',sourceRoot,sourceIdentity:identity,
   sourceCollectionSha:source.collection.sha256,sourceObservedAt:source.sourceObservedAt,captureComplete:true,paginationProof:source.paginationProof};
  const directory=await fs.mkdtemp(path.join(temporary,'generation-')),files={};
  for(const name of ['GENERATION.json','details.sqlite','query.sqlite','FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json',
   'DISPOSITIONS.ndjson','RUNTIME_CONTEXT.json','SOURCE.json','PRICING_CONTEXT.tar.gz']){
   files[name]=path.join(directory,name);await fs.writeFile(files[name],name==='SOURCE.json'?JSON.stringify(descriptor):name==='DISPOSITIONS.ndjson'?'':'synthetic '+index+' '+name);
  }
  const binding={market:'green',generationId:'gen_green_'+owner.runId+'_1',runtimeSha:preparationPlan.runtimeSha,
   sourceDescriptorSha256:hash(await fs.readFile(files['SOURCE.json'])),generationManifestSha256:hash(await fs.readFile(files['GENERATION.json']))};
  const saved=await savePrivateParserGeneration({market:'green',owner,files,binding,
   storage:createPrivateParserGenerationStorage({market:'green',owner,storage}),assertAuthority:async()=>true});
  const reference={generationId:binding.generationId,manifestSha256:binding.generationManifestSha256,owner,runtimeSha:binding.runtimeSha,
   sourceRoot,sourceObservedAt:source.sourceObservedAt,sourceReceiptSha256:source.collection.sha256,receiptSha256:saved.receiptSha256};
  const manager=await createParserMarketLeaseManager({market:'green',storage,owner});
  const intent=await manager.state.reserve({lease:manager.lease,previousAccepted:await state.read('accepted'),candidate:reference,nonce:String(index).repeat(32)});
  await manager.state.commit({lease:manager.lease,intent,verification:{verified:true,...pair(reference)}});await manager.close();references.push(reference);
 }
 const protectedForeign='catalog/market-rebuild/v1/georgia/runs/101/1/source/collection.json';
 objects.set(protectedForeign,{data:Buffer.from('protected neighbour'),etag:'"foreign"'});
 t.after(()=>assert.equal(objects.get(protectedForeign).data.toString(),'protected neighbour'));
 const deps={createStorage:()=>storage,openHost:async input=>{
  assert.equal(input.market,'green');events.push({kind:'openHost'});
  return {async close(){events.push({kind:'closeHost'});},async call(method,params){
   events.push({kind:'host',method,params});
   if(method==='observe'){
    if(!(params.runtimeShas??[params.runtimeSha]).includes(runtime))throw Error('parser_host_runtime_changed');
    const accepted=(await state.read('accepted')).value;
    return hooks.observe?hooks.observe():{version:1,kind:'green-host-observation-v1',runtimeSha:runtime,
     pointer:{current:pair(accepted.current),rollback:pair(accepted.rollback)},pointerSha256:'d'.repeat(64)};
   }
   if(method==='pins')return hooks.pins?hooks.pins():{version:1,kind:'green-reader-pins-v1',generations:[]};
   if(method==='retire'){
    const absent=retired.has(params.generation.generationId);retired.add(params.generation.generationId);
    return {generation:params.generation,removed:!absent,alreadyAbsent:absent};
   }
   assert.fail('cleanup host method '+method);
  }};
 }};
 events.length=0;return {root,environment,storage,state,model,objects,events,deleted,hooks,references,deps,retired,
  setRuntime:value=>{runtime=value;}};
}

test('native retention composes the real immutable collector and never changes accepted state or retained neighbours',async t=>{
 const f=await fixture(t),before=await f.state.read('accepted'),intent=await f.state.read('intent');let network=0;
 t.mock.method(globalThis,'fetch',()=>{network++;throw Error('network forbidden');});
 const report=await runGreenNativeRetention({root:f.root,environment:f.environment,...f.deps});
 assert.equal(report.completed,true,report.errorCode);assert.equal(report.collected,1);assert(report.deletedObjects>0);assert.equal(report.completionReceiptsWritten,1);
 assert.equal(report.leaseReleased,true);assert.equal(report.providerRequests+report.applicationBuilds+network,0);
 assert.equal((await f.state.read('accepted')).sha256,before.sha256);assert.equal((await f.state.read('intent')).sha256,intent.sha256);
 assert(f.events.findIndex(row=>row.kind==='host'&&row.method==='retire')<f.events.findIndex(row=>row.kind==='delete'));
 for(const reference of f.references.slice(1)){
  assert(f.objects.has(f.model.generationRoot(reference)+'complete.json'));assert(f.objects.has(reference.sourceRoot+'collection.json'));
 }
 const after=f.deleted.length,again=await runGreenNativeRetention({root:f.root,environment:f.environment,...f.deps});
 assert.equal(again.status,'nothing_to_retire');assert.equal(again.hostSessions,0);assert.equal(f.deleted.length,after);
 assert.doesNotMatch(JSON.stringify({report,again}),/synthetic-private-key|exchangeRate|74000/);
});

test('no acceptance, no queue and a pending publication stop before any host or delete capability',async t=>{
 for(const mode of ['absent','nothing','pending'])await t.test(mode,async t=>{
  const f=await fixture(t,{generations:mode==='absent'?0:1});
  if(mode==='pending'){
   const owner={runId:'102',attempt:'1',revision:'a'.repeat(40)},manager=await createParserMarketLeaseManager({market:'green',storage:f.storage,owner});
   await manager.state.reserve({lease:manager.lease,previousAccepted:await f.state.read('accepted'),
    candidate:{...f.references[0],owner,generationId:'gen_green_102_1'},nonce:'b'.repeat(32)});await manager.close();
  }
  const report=await runGreenNativeRetention({root:f.root,environment:f.environment,...f.deps});
  assert.equal(report.completed,true,report.errorCode);assert.equal(report.hostSessions,0);assert.equal(f.deleted.length,0);
  assert.equal(report.status,mode==='absent'?'no_accepted_green':mode==='pending'?'publication_pending':'nothing_to_retire');
 });
});

test('reader pins, unavailable pins and a host/state mismatch prevent retirement',async t=>{
 for(const mode of ['pinned','failed','foreign','mismatch'])await t.test(mode,async t=>{
  const f=await fixture(t);
  if(mode==='pinned')f.hooks.pins=()=>({version:1,kind:'green-reader-pins-v1',generations:[f.references[0].generationId]});
  if(mode==='failed')f.hooks.pins=()=>{throw Error('parser_host_reader_pins_unavailable');};
  if(mode==='foreign')f.hooks.pins=()=>({version:1,kind:'green-reader-pins-v1',generations:['gen_georgia_1_1']});
  if(mode==='mismatch')f.hooks.observe=()=>({pointer:{current:pair(f.references[0]),rollback:null}});
  const report=await runGreenNativeRetention({root:f.root,environment:f.environment,...f.deps});
  assert.equal(report.completed,false);assert.equal(report.status,'needs_reconciliation');assert.equal(f.deleted.length,0);assert.equal(f.retired.size,0);
 });
});

test('native retention resumes a partial exact plan without requiring already deleted source parts',async t=>{
 const f=await fixture(t);let removes=0;
 f.hooks.remove=()=>{if(++removes===3)throw Error('parser_storage_transport');};
 const first=await runGreenNativeRetention({root:f.root,environment:f.environment,...f.deps});
 assert.equal(first.completed,false);assert(f.deleted.length>0);assert.equal(first.completionReceiptsWritten??0,0);
 f.hooks.remove=null;
 const second=await runGreenNativeRetention({root:f.root,environment:f.environment,...f.deps,
  readSourceInventory:()=>assert.fail('durable exact plan does not reopen retired source')});
 assert.equal(second.completed,true,second.errorCode);assert.equal(second.completionReceiptsWritten,1);assert.equal(new Set(f.deleted).size,f.deleted.length);
});

test('pin reads serialize and latch a failed observation instead of returning an empty set',async()=>{
 const requests=[];let calls=0;
 const read=createGreenRetentionPinReader({call:async method=>{assert.equal(method,'pins');calls++;return new Promise((resolve,reject)=>requests.push({resolve,reject}));}});
 const all=Promise.allSettled([read(),read(),read()]);await turn();assert.equal(calls,1);
 requests[0].reject(Error('parser_ssh_timeout'));
 const results=await all;assert(results.every(value=>value.status==='rejected'));assert(results.every(value=>value.reason===results[0].reason));
 await assert.rejects(read(),/parser_ssh_timeout/);assert.equal(calls,1);
});

test('retention invocation rejects foreign follower, rerun and unpinned manual controller before capabilities',async t=>{
 const f=await fixture(t,{generations:0});assert.equal((await verifyGreenRetentionInvocation(f)).event,'schedule');
 const eventPath=path.join(f.environment.RUNNER_TEMP,'event.json'),good={workflow_run:{name:'Refresh independent Green catalog',
  path:'.github/workflows/catalog-next-green-cycle.yml',conclusion:'success',head_branch:'main',run_attempt:1,
  head_repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'}}};await fs.writeFile(eventPath,JSON.stringify(good));
 const follower={...f.environment,GITHUB_EVENT_NAME:'workflow_run',GITHUB_EVENT_PATH:eventPath};
 assert.equal((await verifyGreenRetentionInvocation({...f,environment:follower})).event,'workflow_run');
 for(const patch of [{name:'Other workflow'},{path:'.github/workflows/catalog-next-uae-cycle.yml'},{conclusion:'failure'},
  {head_branch:'other'},{run_attempt:2},{head_repository:{id:1,full_name:'another/repo'}}]){
  await fs.writeFile(eventPath,JSON.stringify({workflow_run:{...good.workflow_run,...patch}}));
  await assert.rejects(runGreenNativeRetention({...f,environment:follower,...f.deps}),/follower/);
 }
 for(const patch of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'cycle'},{GITHUB_EVENT_NAME:'push'},
  {GITHUB_EVENT_NAME:'workflow_dispatch',EXPECTED_CONTROLLER_SHA:'a'.repeat(40)}])
  await assert.rejects(runGreenNativeRetention({...f,...f.deps,environment:{...f.environment,...patch}}),/(?:green_retention_native|green_cycle_native)_/);
 assert.equal(f.events.length,0);
});

if(!georgiaLocalBindingReady()){
 test('unbound Georgia cannot enable Green retirement capabilities',async t=>{
  assert.equal(GEORGIA_LOCAL_RETAINED_IMAGE,null);
  const servingPlan=JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/georgia-code-serving-plan.json',import.meta.url)));
  const f=await fixture(t,{servingPlan,runtimeSha:servingPlan.runtimeSha}),accepted=(await f.state.read('accepted')).sha256;
  await assert.rejects(()=>runGreenNativeRetention({root:f.root,environment:f.environment,...f.deps}),/serving_plan_binding/);
  assert.equal(f.events.length,0);assert.equal(f.deleted.length,0);assert.equal((await f.state.read('accepted')).sha256,accepted);
 });
 test('positive Green retirement successor checks run only in an isolated offline unit process',async()=>{
  assert.deepEqual(await runGeorgiaBoundFixtureTests(import.meta.url),
   {passed:true,mode:'synthetic-unbound-profile-unit-fixture',productionBindingUnchanged:true});
  assert.equal(GEORGIA_LOCAL_RETAINED_IMAGE,null);assert.equal(georgiaLocalBindingReady(),false);
 });
}else for(const servingPlan of [GEORGIA_FILTER_RETAINED_SERVING_PLAN,
 JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/georgia-code-serving-plan.json',import.meta.url)))])
test('Green retention uses the exact Georgia '+servingPlan.runtimeSha+' successor and refuses a later runtime change before retirement',async t=>{
 for(const changed of [false,true])await t.test(changed?'changed before retirement':'exact successor',async t=>{
  const f=await fixture(t,{servingPlan,runtimeSha:servingPlan.runtimeSha}),accepted=(await f.state.read('accepted')).sha256;
  if(changed)f.hooks.pins=()=>{f.setRuntime(servingPlan.retainedRuntime);return {version:1,kind:'green-reader-pins-v1',generations:[]};};
  const result=await runGreenNativeRetention({root:f.root,environment:f.environment,...f.deps});
  assert.equal(result.servingRuntimeSha,servingPlan.runtimeSha);assert.equal(result.leaseReleased,true);
  const observations=f.events.filter(row=>row.kind==='host'&&row.method==='observe');
  assert.deepEqual(observations[0].params,{runtimeShas:[
   'b638952e1c32255b2aa44999894c4712532cdafb','21abbc5081cfda6175d237fd3a3b11c0d6b7194b',GEORGIA_UI_RETAINED_SERVING_PLAN.runtimeSha,
   ...(servingPlan.runtimeSha===GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha?[GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha]:[]),servingPlan.runtimeSha]});
  assert.ok(observations.length>=2);assert.deepEqual(observations[1].params,{runtimeSha:servingPlan.runtimeSha});
  assert.equal((await f.state.read('accepted')).sha256,accepted);
  if(changed){assert.equal(result.completed,false);assert.equal(f.retired.size,0);assert.equal(f.deleted.length,0);}
  else{assert.equal(result.completed,true,result.errorCode);assert.equal(result.collected,1);assert.ok(result.deletedObjects>0);}
 });
});

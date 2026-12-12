import {GEORGIA_FILTER_RETAINED_SERVING_PLAN,GEORGIA_FILTER_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {GEORGIA_UI_RETAINED_SERVING_PLAN,GEORGIA_UI_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {runGreenNativeCycle,verifyGreenCycleInvocation,validateGreenCyclePlan,legacyGreenWriterAllowed,
 GREEN_CYCLE_PLAN,GREEN_CYCLE_MARKER,GREEN_CYCLE_OPERATION,GREEN_FINALIZE_OPERATION,GREEN_CYCLE_WORKFLOW} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {GREEN_PREPARATION_PLAN} from '../scripts/catalog-next/green-native-prepare.mjs';
import {GEORGIA_LOCAL_RETAINED_SERVING_PLAN,GEORGIA_LOCAL_EXACT_SOURCE_PROOF,GEORGIA_LOCAL_RETAINED_IMAGE,georgiaLocalBindingReady} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {GEORGIA_PRESENTATION_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/georgia-presentation-code-scope.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {createParserMarketLeaseManager} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {savePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {collectGreenSavedSource,greenSavedSourceRoot} from '../scripts/catalog-next/green-saved-source.mjs';
import {runGeorgiaBoundFixtureTests} from './helpers/georgia-bound-unit-harness.mjs';

const execute=promisify(execFile),hash=value=>createHash('sha256').update(value).digest('hex');
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
const pair=value=>value?{generationId:value.generationId,manifestSha256:value.manifestSha256}:null;
const publicResponse=url=>new Response(JSON.stringify(url.includes('/auto/calculator')
 ?{data:{params:{nodes:[{parameter:'automobile_freight',constant:'74000',paramGroupConditions:[]}]}}}
 :url.includes('/exchange-rate/')?{data:{exchangeRate:{sell:'56.7',nominal:'100'}}}
 :{data:{lotsPaginatedList:{totalCount:0,items:[]}}}),{headers:{'content-type':'application/json'}});

async function fixture(t,{bootstrap=true,operation=GREEN_CYCLE_OPERATION,extra=false,ageHours=0,servingPlan=GEORGIA_LOCAL_RETAINED_SERVING_PLAN}={}){
 const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'green-native-cycle-'));t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
 const root=path.join(temporary,'repo'),eventPath=path.join(temporary,'event.json'),scope=parserMarketScope('green'),model=parserMarketStateModel('green');
 const objects=new Map(),events=[];let version=0,enabled=true,privacy=true,sourceClock=Date.now()-ageHours*3600000-1000;
 const storage={market:'green',root:scope.root,async assertPrivateBucket(){events.push({kind:'privacy'});return {verified:privacy};},
  async read(key){scope.key(key);const row=objects.get(key);return row?{found:true,etag:row.etag,data:Buffer.from(row.data)}:{found:false,etag:null,data:null};},
  async write(key,bytes,condition){scope.key(key);const old=objects.get(key);assert.ok(condition.ifNoneMatch==='*'&&!old||condition.ifMatch===old?.etag);
   events.push({kind:'write',key});objects.set(key,{etag:'"e'+(++version)+'"',data:Buffer.from(bytes)});},
  list:()=>assert.fail('cycle has no list use'),remove:()=>assert.fail('cycle has no delete use')};
 const preparationPlan=JSON.parse(await fs.readFile(new URL('../'+GREEN_PREPARATION_PLAN,import.meta.url),'utf8'));
 const plan=JSON.parse(await fs.readFile(new URL('../'+GREEN_CYCLE_PLAN,import.meta.url),'utf8'));
 const priorOwner={runId:'71',attempt:'1',revision:'a'.repeat(40)},sourceIdentity={runId:'31',attempt:'1',revision:'b'.repeat(40)};
 const sourceRoot=greenSavedSourceRoot(sourceIdentity);
 const source=await collectGreenSavedSource({identity:sourceIdentity,storage:{root:sourceRoot,assertPrivateBucket:()=>storage.assertPrivateBucket(),
  read:async key=>(await storage.read(key)).data,create:(...args)=>storage.write(...args)},assertAuthority:async()=>true,
  now:()=>new Date(sourceClock++).toISOString(),pause:async()=>{},request:async url=>publicResponse(url)});
 preparationPlan.bootstrapSource={identity:sourceIdentity,collectionSha256:source.collection.sha256,
  sourceObservedAt:source.sourceObservedAt,sourceCount:source.sourceCount,pageCount:source.pageCount};
 async function archive({owner,sourceReference,selectedStorage=storage}){
  const directory=await fs.mkdtemp(path.join(temporary,'archive-')),sourceBytes=Buffer.from(JSON.stringify({version:1,
   kind:'green-generation-source-v1',market:'green',sourceRoot:greenSavedSourceRoot(sourceReference.identity),
   sourceIdentity:sourceReference.identity,sourceCollectionSha:sourceReference.collectionSha256,sourceObservedAt:sourceReference.sourceObservedAt,captureComplete:true}));
  const sourceDescriptor=JSON.parse(sourceBytes),generationId='gen_green_'+owner.runId+'_'+owner.attempt;
  const manifest={version:1,kind:'green-local-generation-v1',market:'green',vehicleMarket:'japan',minimumYear:null,generationId,
   source:sourceDescriptor,sourceRows:sourceReference.sourceCount,rows:0,sourceObservedAt:sourceReference.sourceObservedAt,
   pricingAsOf:new Date().toISOString(),pricingRuntimeSha:preparationPlan.runtimeSha,
   files:{source:{name:'SOURCE.json',sha256:hash(sourceBytes),bytes:sourceBytes.length}}};
  const files={};
  for(const name of ['GENERATION.json','details.sqlite','query.sqlite','FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json',
   'DISPOSITIONS.ndjson','RUNTIME_CONTEXT.json','SOURCE.json','PRICING_CONTEXT.tar.gz']){
   files[name]=path.join(directory,name);await fs.writeFile(files[name],name==='GENERATION.json'?JSON.stringify(manifest):name==='SOURCE.json'?sourceBytes
    :name==='DISPOSITIONS.ndjson'?'':'synthetic archived '+name);
  }
  const binding={market:'green',generationId,runtimeSha:preparationPlan.runtimeSha,sourceDescriptorSha256:hash(sourceBytes),
   generationManifestSha256:hash(await fs.readFile(files['GENERATION.json']))};
  const saved=await savePrivateParserGeneration({market:'green',owner,files,binding,
   storage:createPrivateParserGenerationStorage({market:'green',owner,storage:selectedStorage}),assertAuthority:async()=>true});
  const reference={generationId,manifestSha256:binding.generationManifestSha256,runtimeSha:preparationPlan.runtimeSha,owner,
   sourceRoot:sourceDescriptor.sourceRoot,sourceReceiptSha256:sourceReference.collectionSha256,sourceObservedAt:sourceReference.sourceObservedAt,
   pricingAsOf:manifest.pricingAsOf,receiptSha256:saved.receiptSha256};
  return {reference,paths:files,sourceRows:sourceReference.sourceCount,rows:0,manifest,receipt:saved.receipt,receiptSha256:saved.receiptSha256};
 }
 const prior=await archive({owner:priorOwner,sourceReference:preparationPlan.bootstrapSource});plan.bootstrapReference=bootstrap?prior.reference:null;
 await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});await fs.mkdir(path.dirname(path.join(root,GREEN_CYCLE_PLAN)),{recursive:true});
 await fs.writeFile(path.join(root,GREEN_CYCLE_PLAN),JSON.stringify(plan));await fs.writeFile(path.join(root,GREEN_PREPARATION_PLAN),JSON.stringify(preparationPlan));
 await fs.writeFile(path.join(root,'.github/operations/catalog-next/china-code-serving-plan.json'),JSON.stringify(servingPlan));
 await git(root,'init','-q','--initial-branch=main');await fs.writeFile(path.join(root,'reviewed.txt'),'synthetic controller\n');
 await git(root,'add','--all');await git(root,'commit','-qm','synthetic reviewed controller');const approved=await git(root,'rev-parse','HEAD');
 await fs.writeFile(path.join(root,GREEN_CYCLE_MARKER),JSON.stringify({version:1,operation,approvedSourceSha:approved}));
 if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'unexpected change\n');
 await git(root,'add','--all');await git(root,'commit','-qm','synthetic marker');const revision=await git(root,'rev-parse','HEAD');
 await fs.writeFile(eventPath,JSON.stringify({before:approved,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
 const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
  GITHUB_RUN_ID:'77',GITHUB_SHA:revision,GITHUB_EVENT_NAME:'push',GITHUB_EVENT_PATH:eventPath,GITHUB_JOB:'cycle',GITHUB_WORKFLOW_REF:GREEN_CYCLE_WORKFLOW,
  RUNNER_TEMP:temporary,SSH_PRIVATE_KEY:'synthetic-key-never-print',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret-never-print'};
 let pointer=null,runtime=plan.retainedRuntime,pendingPlan=null;const hooks={request:null,host:null};
 const deps={createStorage:()=>storage,assertEnabled:async()=>{events.push({kind:'owner'});if(!enabled)throw Error('green_cycle_native_collection_disabled');},
  openHost:async input=>{assert.equal(input.market,'green');events.push({kind:'host_open'});
   return {failure:null,async close(){events.push({kind:'host_close'});},async upload(){assert.fail('fixture already has staged files');},
    async call(method,params){events.push({kind:'host',method});await hooks.host?.(method,params);
     if(method==='observe'){assert.ok((params.runtimeShas??[params.runtimeSha]).includes(runtime));return {version:1,kind:'green-host-observation-v1',runtimeSha:runtime,pointer:structuredClone(pointer),pointerSha256:pointer?hash(JSON.stringify(pointer)):null};}
     if(method==='init'){pendingPlan=params;return {kind:'green-data-stage-ready-v1',generation:params.generation,ready:true};}
     if(method==='publish'){pointer={current:pendingPlan.generation,rollback:pointer?.current??null};return {generation:pointer.current};}
     if(method==='verify'||method==='verify_reference'){const generation=method==='verify'?pendingPlan.generation:params.generation;assert.deepEqual(pointer.current,generation);return {verified:true,...generation};}
     if(method==='rollback'){pointer={current:pointer.rollback,rollback:null};return {rolledBack:true};}
     assert.fail('unexpected host method '+method);
    }};
  },
  request:async(url,options)=>{events.push({kind:'network',url});assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');
   if(hooks.request)return hooks.request(url,options);return url.includes('cbr.ru')?new Response('<ValCurs/>'):publicResponse(url);},
  createInputReader:()=>async()=>({bytes:Buffer.from('synthetic input'),etag:'"input"'}),
  prepare:async args=>{
   assert.equal(args.plan.runtimeSha,preparationPlan.runtimeSha);assert.notEqual(args.plan.runtimeSha,plan.runtimeSha);
   assert.equal(args.storage.list,undefined);assert.equal(args.storage.remove,undefined);assert.equal(args.storage.readControls,undefined);
   await args.assertAuthority();await args.readObject({method:'HEAD',key:'markets/markets.json',maxBytes:1024});
   await args.requestFx('https://www.cbr.ru/scripts/XML_daily.asp',{method:'GET'});
   const result=await archive({owner:args.owner,sourceReference:args.sourceReference,selectedStorage:args.storage});
   await args.onProgress({phase:'green_fixture_prepared',sourceRows:0,private:'never-report-private-payload'});
   return {...result,prepared:true,published:false,sourceRequests:0,officialFxRequests:1,private:'never-report-private-payload'};
  }};
 const state=model.createState({storage});
 const seed=async()=>{
  const manager=await createParserMarketLeaseManager({market:'green',storage,owner:priorOwner});
  const intent=await manager.state.reserve({lease:manager.lease,previousAccepted:await state.read('accepted'),candidate:prior.reference,nonce:'a'.repeat(32)});
  await manager.state.commit({lease:manager.lease,intent,verification:{verified:true,...pair(prior.reference)}});await manager.close();
  pointer={current:pair(prior.reference),rollback:null};runtime=plan.runtimeSha;
 };
 events.length=0;
 return {root,environment,plan,preparationPlan,prior,objects,storage,state,model,events,hooks,deps,seed,archive,
  setEnabled:value=>{enabled=value;},setPrivacy:value=>{privacy=value;},setRuntime:value=>{runtime=value;},pointer:()=>structuredClone(pointer)};
}

test('bootstrap restores the exact completed private archive with no source, FX or preparation, then finalizes on B',async t=>{
 const f=await fixture(t),progress=[],input={root:f.root,environment:f.environment,...f.deps,onProgress:async value=>progress.push(value)};
 input.prepare=()=>assert.fail('bootstrap never prepares');input.request=()=>assert.fail('bootstrap has no source or official FX request');
 const first=await runGreenNativeCycle(input);assert.equal(first.completed,true,first.errorCode);assert.equal(first.status,'prepared_for_code_release');
 assert.equal(first.restoredGenerations,1);assert.equal(first.preparedGenerations,0);assert.equal(first.sourceRequests,0);assert.equal(first.officialFxRequests,0);
 assert.equal(first.generationId,f.prior.reference.generationId);assert.equal((await f.state.read('accepted')).found,false);
 const second=await runGreenNativeCycle(input);assert.equal(second.completed,true);assert.equal(second.restoredGenerations,0);
 const preparedIntent=await f.state.read('intent');
 f.setRuntime(f.plan.runtimeSha);
 for(const event of ['push','schedule']){
  const start=f.events.length,deferred=await runGreenNativeCycle({...input,environment:{...f.environment,GITHUB_EVENT_NAME:event}});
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
 const rolledBack=await runGreenNativeCycle({...input,environment:{...f.environment,GITHUB_EVENT_NAME:'schedule'}});
 assert.equal(rolledBack.status,'prepared_for_code_release');assert.equal(rolledBack.published,false);
 assert.equal((await f.state.read('accepted')).found,false);assert.deepEqual(await f.state.read('intent'),preparedIntent);
 f.setRuntime(f.plan.runtimeSha);
 const finalized=await runGreenNativeCycle({...input,environment:{...f.environment,GITHUB_EVENT_NAME:'workflow_dispatch',EXPECTED_CONTROLLER_SHA:f.environment.GITHUB_SHA,GREEN_CYCLE_ACTION:'finalize'}});
 assert.equal(finalized.status,'accepted',finalized.errorCode);assert.equal(finalized.published,true);assert.equal(finalized.leaseReleased,true);
 assert.deepEqual((await f.state.read('accepted')).value.current,f.prior.reference);
 assert.equal(finalized.sourceRequests+finalized.officialFxRequests+finalized.preparedGenerations,0);
 assert.doesNotMatch(JSON.stringify({first,second,finalized,progress}),/synthetic-key|synthetic-secret|never-report-private/);
});

test('missing bootstrap proof fails closed before host contact, while scheduled bootstrap is an inert wait',async t=>{
 const f=await fixture(t,{bootstrap:false}),input={root:f.root,environment:f.environment,...f.deps};
 const blocked=await runGreenNativeCycle(input);assert.equal(blocked.completed,false);assert.equal(blocked.errorCode,'green_cycle_native_bootstrap_reference_missing');
 assert.equal(blocked.hostSessions,0);assert.equal(blocked.sourceRequests,0);assert.equal(blocked.officialFxRequests,0);assert.equal(blocked.leaseReleased,true);
 const scheduled=await runGreenNativeCycle({...input,environment:{...f.environment,GITHUB_EVENT_NAME:'schedule'}});
 assert.equal(scheduled.status,'awaiting_initial_publication');assert.equal(scheduled.completed,true);assert.equal(scheduled.hostSessions,0);
 assert.equal(await legacyGreenWriterAllowed({createStorage:()=>f.storage}),true);
});

test('the accepted source observation controls the 72h cadence and a due cycle composes the real saved collector',async t=>{
 // Keep the real cadence and report clocks aligned without matching the 56.7
 // privacy canary inside a wall-clock timestamp such as 10:01:56.778Z.
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-07T10:01:00.000Z')});
 for(const [hours,due]of [[48,false],[71,false],[72,true],[73,true]])await t.test(String(hours),async t=>{
  const f=await fixture(t,{ageHours:hours});await f.seed();f.events.length=0;
  const previous=(await f.state.read('accepted')).value.current,progress=[];
  const result=await runGreenNativeCycle({root:f.root,environment:{...f.environment,GITHUB_EVENT_NAME:'schedule'},...f.deps,onProgress:async value=>progress.push(value)});
  assert.equal(result.finishedAt,'2026-12-07T10:01:00.000Z');
  assert.equal(result.completed,true,result.errorCode);assert.equal(result.status,due?'accepted':'not_due');
  assert.equal(result.sourceRequests,due?3:0);assert.equal(result.officialFxRequests,due?1:0);assert.equal(result.preparedGenerations,due?1:0);
  assert.equal(result.restoredGenerations,0);assert.equal(await legacyGreenWriterAllowed({createStorage:()=>f.storage}),false);
  const accepted=(await f.state.read('accepted')).value;
  if(due){assert.equal(accepted.current.generationId,'gen_green_77_1');assert.deepEqual(accepted.rollback,previous);
   assert(accepted.current.sourceObservedAt>previous.sourceObservedAt);assert.equal(accepted.current.runtimeSha,f.preparationPlan.runtimeSha);
   assert(f.objects.has('catalog/market-rebuild/v1/green/runs/77/1/source/collection.json'));
  }else{assert.deepEqual(accepted.current,previous);assert.equal(result.hostSessions,0);}
  assert.doesNotMatch(JSON.stringify({result,progress}),/synthetic-key|synthetic-secret|never-report-private|74000|56\.7/);
 });
});

test('interrupted staging restores the reserved exact generation and cannot repeat source or FX',async t=>{
 const f=await fixture(t,{ageHours:73});await f.seed();let fail=true;
 f.hooks.host=method=>{if(method==='init'&&fail)throw Error('parser_host_fixture_stage_failed');};
 const input={root:f.root,environment:f.environment,...f.deps};const first=await runGreenNativeCycle(input);
 assert.equal(first.completed,false);assert.equal(first.sourceRequests,3);assert.equal(first.officialFxRequests,1);
 assert.equal((await f.state.read('intent')).value.status,'prepared');fail=false;
 const resumed=await runGreenNativeCycle({...input,prepare:()=>assert.fail('no second preparation'),request:()=>assert.fail('no repeated request')});
 assert.equal(resumed.status,'accepted',resumed.errorCode);assert.equal(resumed.restoredGenerations,1);assert.equal(resumed.sourceRequests,0);assert.equal(resumed.officialFxRequests,0);
});

test('a source HTTP refusal is saved and leaves the accepted generation unchanged',async t=>{
 const f=await fixture(t,{ageHours:73});await f.seed();const before=(await f.state.read('accepted')).sha256;
 f.hooks.request=()=>new Response('synthetic-refusal-private-body',{status:403,headers:{'content-type':'text/html'}});
 const result=await runGreenNativeCycle({root:f.root,environment:f.environment,...f.deps});
 assert.equal(result.completed,false);assert.equal(result.sourceRequests,1);assert.equal(result.officialFxRequests,0);assert.equal(result.preparedGenerations,0);
 assert.equal((await f.state.read('accepted')).sha256,before);assert(!f.objects.has('catalog/market-rebuild/v1/green/runs/77/1/source/collection.json'));
 assert.equal(f.objects.get('catalog/market-rebuild/v1/green/runs/77/1/source/raw/green-calculator/1.bin').data.toString(),'synthetic-refusal-private-body');
 assert.doesNotMatch(JSON.stringify(result),/synthetic-refusal-private-body/);
});

test('owner disable and failed privacy stop before lease, host and external requests',async t=>{
 for(const mode of ['owner','privacy'])await t.test(mode,async t=>{
  const f=await fixture(t);if(mode==='owner')f.setEnabled(false);else f.setPrivacy(false);
  const result=await runGreenNativeCycle({root:f.root,environment:f.environment,...f.deps});
  assert.equal(result.completed,false);assert.equal(result.hostSessions,0);assert.equal(result.sourceRequests,0);assert.equal(result.officialFxRequests,0);
  assert.equal(f.events.some(value=>value.kind==='write'),false);
 });
});

test('owner disable between staging and publication preserves accepted data and resumes the same archive after re-enable',async t=>{
 const f=await fixture(t,{ageHours:73});await f.seed();const before=(await f.state.read('accepted')).sha256;
 f.hooks.host=method=>{if(method==='init')f.setEnabled(false);};
 const input={root:f.root,environment:f.environment,...f.deps},blocked=await runGreenNativeCycle(input);
 assert.equal(blocked.completed,false);assert.equal(blocked.published,false);assert.equal(blocked.leaseReleased,true);
 assert.equal((await f.state.read('accepted')).sha256,before);assert.equal((await f.state.read('intent')).value.status,'prepared');
 assert.equal(f.events.some(value=>value.kind==='host'&&value.method==='publish'),false);
 f.setEnabled(true);f.hooks.host=null;
 const resumed=await runGreenNativeCycle({...input,request:()=>assert.fail('no repeated source or FX'),prepare:()=>assert.fail('restore only')});
 assert.equal(resumed.status,'accepted',resumed.errorCode);assert.equal(resumed.restoredGenerations,1);assert.equal(resumed.sourceRequests+resumed.officialFxRequests,0);
});

test('a tracked controller change during preparation blocks reservation and publication',async t=>{
 const f=await fixture(t,{ageHours:73});await f.seed();const before=(await f.state.read('accepted')).sha256;
 const result=await runGreenNativeCycle({root:f.root,environment:f.environment,...f.deps,prepare:async args=>{
  const saved=await f.deps.prepare(args);await fs.appendFile(path.join(f.root,'reviewed.txt'),'late change\n');return saved;
 }});
 assert.equal(result.completed,false);assert.equal(result.errorCode,'green_cycle_native_git_unverified');assert.equal(result.leaseReleased,true);
 assert.equal((await f.state.read('accepted')).sha256,before);assert.equal((await f.state.read('intent')).value.status,'committed');
 assert.equal(f.events.some(value=>value.kind==='host'&&value.method==='publish'),false);
});

test('new source and preparation capabilities reject foreign URL, credentials and state writes',async t=>{
 for(const mode of ['url','cookie','state','second_fx'])await t.test(mode,async t=>{
  const f=await fixture(t,{ageHours:73});await f.seed();const input={root:f.root,environment:f.environment,...f.deps};
  if(['url','cookie'].includes(mode))input.capture=async({request})=>request(mode==='url'?'https://invalid.example/':'https://akebono.world/graphql/catalog/open',
   {method:'POST',headers:mode==='cookie'?{cookie:'private'}:{}});
  if(mode==='state')input.prepare=async({storage})=>storage.write('catalog/market-rebuild/v1/green/accepted.json',Buffer.from('{}'),{ifNoneMatch:'*'});
  if(mode==='second_fx')input.prepare=async({requestFx})=>{for(let i=0;i<2;i++)await requestFx('https://www.cbr.ru/scripts/XML_daily.asp',{method:'GET'});};
  const before=(await f.state.read('accepted')).sha256,result=await runGreenNativeCycle(input);
  assert.equal(result.completed,false);assert.equal((await f.state.read('accepted')).sha256,before);assert.equal(result.preparedGenerations,0);
  if(['url','cookie'].includes(mode))assert.equal(result.sourceRequests,0);
  assert.equal(result.officialFxRequests,mode==='second_fx'?1:0);
 });
});

test('native invocation only accepts exact reviewed marker, schedule, or exact manual action',async t=>{
 const f=await fixture(t);assert.equal(verifyGreenCycleInvocation(f).action,'cycle');
 const finalize=await fixture(t,{operation:GREEN_FINALIZE_OPERATION});assert.equal(verifyGreenCycleInvocation(finalize).action,'finalize');
 for(const patch of [{GITHUB_JOB:'other'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REPOSITORY_ID:'1'},{GITHUB_EVENT_NAME:'pull_request'},
  {GITHUB_WORKFLOW_REF:GREEN_CYCLE_WORKFLOW.replace('@refs/heads/main','@refs/heads/branch')},
  {GITHUB_EVENT_NAME:'workflow_dispatch',EXPECTED_CONTROLLER_SHA:f.environment.GITHUB_SHA,GREEN_CYCLE_ACTION:'download'},
  {GITHUB_EVENT_NAME:'workflow_dispatch',EXPECTED_CONTROLLER_SHA:'a'.repeat(40),GREEN_CYCLE_ACTION:'finalize'}])
  assert.throws(()=>verifyGreenCycleInvocation({...f,environment:{...f.environment,...patch}}),/(?:green_cycle_native|readonly_invocation)_/);
 const changed=await fixture(t,{extra:true});assert.throws(()=>verifyGreenCycleInvocation(changed),/marker_only_diff/);
 assert.throws(()=>validateGreenCyclePlan({...f.plan,runtimeSha:f.preparationPlan.runtimeSha},f.preparationPlan),/plan/);
 assert.throws(()=>validateGreenCyclePlan({...f.plan,bootstrapReference:{...f.prior.reference,sourceObservedAt:'2020-01-01T00:00:00.000Z'}},f.preparationPlan),/bootstrap_reference/);
});

test('legacy writer guard distinguishes durable accepted state from absence and fails on corrupt state',async t=>{
 const f=await fixture(t);assert.equal(await legacyGreenWriterAllowed({createStorage:()=>f.storage}),true);
 await f.seed();assert.equal(await legacyGreenWriterAllowed({createStorage:()=>f.storage}),false);
 const key=f.model.root+'accepted.json';f.objects.set(key,{etag:'"broken"',data:Buffer.from('{not accepted state}')});
 await assert.rejects(legacyGreenWriterAllowed({createStorage:()=>f.storage}),/parser_state_/);
});

if(!georgiaLocalBindingReady()){
 test('unbound Georgia plan cannot start Green source work or alter its existing accepted generation',async t=>{
  assert.equal(GEORGIA_LOCAL_RETAINED_IMAGE,null);
  const servingPlan=JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/georgia-code-serving-plan.json',import.meta.url)));
  const f=await fixture(t,{ageHours:73,servingPlan});await f.seed();const accepted=(await f.state.read('accepted')).sha256,before=f.events.length;
  await assert.rejects(()=>runGreenNativeCycle({root:f.root,environment:f.environment,...f.deps}),/serving_plan_binding/);
  assert.equal((await f.state.read('accepted')).sha256,accepted);
  assert.equal(f.events.slice(before).some(row=>['write','host_open','network'].includes(row.kind)),false);
 });
 test('positive Green cycle compatibility runs in an isolated synthetic unit process without binding production',async()=>{
  assert.deepEqual(await runGeorgiaBoundFixtureTests(import.meta.url),
   {passed:true,mode:'synthetic-unbound-profile-unit-fixture',productionBindingUnchanged:true});
  assert.equal(GEORGIA_LOCAL_RETAINED_IMAGE,null);assert.equal(georgiaLocalBindingReady(),false);
 });
}else{
for(const servingPlan of [GEORGIA_PRESENTATION_RETAINED_SERVING_PLAN,GEORGIA_UI_RETAINED_SERVING_PLAN,GEORGIA_FILTER_RETAINED_SERVING_PLAN,
 JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/georgia-code-serving-plan.json',import.meta.url)))])
test('Green refresh on exact Georgia '+servingPlan.runtimeSha+' preserves its 1d pricing archive and existing market state',async t=>{
 assert.equal(georgiaLocalBindingReady(),true,'actual accepted Green image must be bound before enabling Georgia');
 const f=await fixture(t,{ageHours:73,servingPlan});await f.seed();f.setRuntime(servingPlan.runtimeSha);
 f.hooks.host=(method,params)=>{
  if(method==='observe')assert.deepEqual(params.runtimeShas??[params.runtimeSha],params.runtimeShas
   ?servingPlan.runtimeSha===GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha
    ?[f.plan.runtimeSha,servingPlan.runtimeSha]
     :[f.plan.runtimeSha,GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha,
      ...([GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha,GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha].includes(servingPlan.runtimeSha)?[GEORGIA_UI_RETAINED_SERVING_PLAN.runtimeSha]:[]),
      ...(servingPlan.runtimeSha===GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha?[GEORGIA_UI_EXACT_SOURCE_PROOF.runtimeSha]:[]),servingPlan.runtimeSha]
   :[servingPlan.runtimeSha]);
  if(method==='init'||method==='verify_reference')assert.equal(params.runtimeSha,servingPlan.runtimeSha);
 };
 const result=await runGreenNativeCycle({root:f.root,environment:f.environment,...f.deps});
 assert.equal(result.status,'accepted',result.errorCode);assert.equal(result.published,true);assert.equal(result.leaseReleased,true);
 assert.equal(result.runtimeSha,f.plan.runtimeSha);assert.equal(result.servingRuntimeSha,servingPlan.runtimeSha);
 assert.equal(result.pricingRuntimeSha,f.preparationPlan.runtimeSha);assert.equal(result.preparedGenerations,1);assert.equal(result.officialFxRequests,1);
 assert.ok(result.sourceRequests>0);assert.equal((await f.state.read('accepted')).value.current.runtimeSha,f.preparationPlan.runtimeSha);
});

test('Green recovery reuses its saved 1d archive when the serving process returns from Georgia to accepted Green',async t=>{
 assert.equal(georgiaLocalBindingReady(),true);
 const servingPlan=JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/georgia-code-serving-plan.json',import.meta.url)));
 const f=await fixture(t,{ageHours:73,servingPlan});await f.seed();f.setRuntime(servingPlan.runtimeSha);
 const before=(await f.state.read('accepted')).sha256;
 f.hooks.host=method=>{if(method==='init')f.setEnabled(false);};
 const input={root:f.root,environment:f.environment,...f.deps},staged=await runGreenNativeCycle(input);
 assert.equal(staged.completed,false);assert.equal(staged.published,false);assert.equal(staged.preparedGenerations,1);
 assert.equal((await f.state.read('accepted')).sha256,before);assert.equal((await f.state.read('intent')).value.status,'prepared');
 f.setEnabled(true);f.setRuntime(f.plan.runtimeSha);f.hooks.host=(method,params)=>{
  if(method==='init'||method==='verify_reference')assert.equal(params.runtimeSha,f.plan.runtimeSha);
 };
 const restored=await runGreenNativeCycle({...input,request:()=>assert.fail('saved recovery never recollects source or FX'),
  prepare:()=>assert.fail('saved recovery never recalculates')});
 assert.equal(restored.status,'accepted',restored.errorCode);assert.equal(restored.published,true);assert.equal(restored.leaseReleased,true);
 assert.equal(restored.servingRuntimeSha,f.plan.runtimeSha);assert.equal(restored.pricingRuntimeSha,f.preparationPlan.runtimeSha);
 assert.equal(restored.restoredGenerations,1);assert.equal(restored.preparedGenerations+restored.sourceRequests+restored.officialFxRequests,0);
 assert.equal((await f.state.read('accepted')).value.current.runtimeSha,f.preparationPlan.runtimeSha);
});
}

test('green heartbeat waits for the private bucket ACL check and the due cycle completes',async t=>{
 const f=await fixture(t,{ageHours:73});await f.seed();t.mock.timers.enable({apis:['setInterval']});
 let checking=false,armed=false,pulses=0,readsDuringCheck=0;
 const storage={...f.storage,async assertPrivateBucket(){
  if(armed){
   armed=false;checking=true;
   t.mock.timers.tick(60000);pulses++;
   await new Promise(resolve=>setImmediate(resolve));checking=false;
  }
  return f.storage.assertPrivateBucket();
 },async read(key,...rest){
  if(checking){readsDuringCheck++;throw Error('parser_storage_privacy_not_checked');}
  return f.storage.read(key,...rest);
 }};
 const report=await runGreenNativeCycle({root:f.root,environment:{...f.environment,GITHUB_EVENT_NAME:'schedule'},
  ...f.deps,createStorage:()=>storage,prepare:async args=>{
   armed=true;await args.storage.assertPrivateBucket();return f.deps.prepare(args);
  }});
 assert.equal(pulses,1);assert.equal(readsDuringCheck,0);
 assert.equal(report.status,'accepted',report.errorCode);
 assert.equal(report.leaseReleased,true);assert.equal(report.published,true);
 assert.equal(report.sourceRequests,3);assert.equal(report.officialFxRequests,1);
});

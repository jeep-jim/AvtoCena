import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {runParserMarketCycle,createParserMarketLeaseManager,PARSER_INSTALL_FILES,parserMarketInstallFiles} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const pair=value=>value?{generationId:value.generationId,manifestSha256:value.manifestSha256}:null;
test('Georgia installs its required SOURCE while the accepted Green seven-file contract stays exact',()=>{
 assert.deepEqual(parserMarketInstallFiles('green'),['GENERATION.json','details.sqlite','query.sqlite',
  'FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json','DISPOSITIONS.ndjson']);
 assert.deepEqual(parserMarketInstallFiles('georgia'),[...PARSER_INSTALL_FILES,'SOURCE.json']);
 assert.throws(()=>parserMarketInstallFiles('china'),/parser_cycle_install_market/);
});
async function fixture(market,work){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'parser-cycle-'));
 try{
  const model=parserMarketStateModel(market),objects=new Map(),events=[],hooks={write:null,host:null};let version=0;
  const foreignKey='catalog/market-rebuild/v1/'+(market==='green'?'georgia':'green')+'/accepted.json';
  objects.set(foreignKey,{etag:'"protected"',data:Buffer.from('synthetic accepted neighbour')});
  const storage={market,assertPrivateBucket:async()=>({verified:true}),
   async read(key){assert.ok(key.startsWith(model.root));const row=objects.get(key);
    return row?{found:true,etag:row.etag,data:Buffer.from(row.data)}:{found:false,etag:null,data:null};},
   async write(key,data,condition){assert.ok(key.startsWith(model.root));events.push({operation:'write',key});
    await hooks.write?.(key);const prior=objects.get(key);
    assert.ok(condition.ifNoneMatch==='*'&&!prior||condition.ifMatch===prior?.etag);
    objects.set(key,{etag:'"v'+(++version)+'"',data:Buffer.from(data)});}};
  const owner={runId:'101',attempt:'1',revision:'c'.repeat(40)};
  const plan={market,minimumYear:market==='green'?null:2015,intervalHours:market==='green'?72:48,runtimeSha:'b'.repeat(40),retainedRuntime:'a'.repeat(40)};
  const state=model.createState({storage}),paths={};
  for(const name of parserMarketInstallFiles(market)){paths[name]=path.join(directory,name);await fs.writeFile(paths[name],name==='DISPOSITIONS.ndjson'?'':'synthetic '+name);}
  const candidate={generationId:`gen_${market}_101_1`,manifestSha256:hash(await fs.readFile(paths['GENERATION.json'])),
   sourceObservedAt:new Date().toISOString(),pricingAsOf:new Date().toISOString(),sourceRoot:model.root+'runs/101/1/source/'};
  let prepares=0,restores=0,pointer=null,runtime=plan.retainedRuntime;
  const pointerSha=()=>pointer?hash(JSON.stringify(pointer)):null;
  const openHost=async()=>{
   events.push({operation:'openHost'});let install,previous;
   return {failure:null,async close(){events.push({operation:'closeHost'});},
    async upload(){throw Error('fully staged fixture must not upload');},
    async call(method,params){events.push({operation:'host',method,params});await hooks.host?.(method,params);
     if(method==='observe'){
      assert.ok((params.runtimeShas??[params.runtimeSha]).includes(runtime));
      return {version:1,kind:market+'-host-observation-v1',runtimeSha:runtime,pointer:structuredClone(pointer),pointerSha256:pointerSha()};
     }
     if(method==='init'){
      assert.equal(params.market,market);assert.equal(params.runtimeSha,runtime);assert.equal(params.previousPointerSha256,pointerSha());
      previous=structuredClone(pointer);install=params;
      assert.deepEqual(new Set(params.files.map(row=>row.name)),new Set(parserMarketInstallFiles(market)));
      assert.equal(params.files.find(row=>row.name==='DISPOSITIONS.ndjson').bytes,0);
      return {kind:market+'-data-stage-ready-v1',generation:params.generation,ready:true};
     }
     if(method==='publish'){
      pointer={current:install.generation,rollback:install.bootstrap?null:previous?.current??null};
      return {generation:pointer.current,bootstrap:install.bootstrap};
     }
     if(method==='complete_bootstrap_source'){
      assert.equal(market,'georgia');assert.equal(params.runtimeSha,plan.retainedRuntime);
      assert.deepEqual(params.generation,pointer.current);assert.equal(params.pointerSha256,pointerSha());
      return {version:1,kind:'georgia-bootstrap-source-completion-v1',generation:pointer.current,
       pointerSha256:pointerSha(),verified:true,added:false,alreadyPresent:true,bytes:100,sha256:'d'.repeat(64)};
     }
     if(method==='verify'||method==='verify_reference'){
      const generation=method==='verify'?install.generation:params.generation;
      assert.deepEqual(pair(pointer?.current),generation);return {verified:true,...generation};
     }
     if(method==='rollback'){pointer=previous;return {rolledBack:true};}
     throw Error('unexpected_host_method');
    }};
  };
  const prepareGeneration=async({assertAuthority})=>{prepares++;await assertAuthority();return {reference:candidate,paths,sourceRows:0,rows:0};};
  const restoreGeneration=async({reference})=>{restores++;assert.deepEqual(reference,candidate);return {paths};};
  const input={market,storage,owner,plan,prepareGeneration,restoreGeneration,openHost};
  const seed=async({old=true}={})=>{
   const manager=await createParserMarketLeaseManager({market,storage,owner:{...owner,runId:'99'}});
   const reference={...candidate,generationId:`gen_${market}_99_1`,manifestSha256:'9'.repeat(64),
    sourceRoot:model.root+'runs/99/1/source/',sourceObservedAt:new Date(Date.now()-(old?(market==='green'?73:49)*3600000:1000)).toISOString()};
   const intent=await manager.state.reserve({lease:manager.lease,previousAccepted:await state.read('accepted'),candidate:reference,nonce:'9'.repeat(32)});
   await manager.state.commit({lease:manager.lease,intent,verification:{verified:true,...reference}});await manager.close();
   pointer={current:pair(reference),rollback:null};runtime=plan.runtimeSha;return reference;
  };
  await work({input,state,model,hooks,events,objects,candidate,seed,counts:()=>({prepares,restores}),
   setRuntime:value=>{runtime=value;},pointer:()=>structuredClone(pointer)});
  assert.equal(objects.get(foreignKey).data.toString(),'synthetic accepted neighbour');
 }finally{await fs.rm(directory,{recursive:true,force:true});}
}

test('Georgia dormant completion failure preserves its saved intent and cannot publish, restore or prepare',async()=>fixture('georgia',async f=>{
 const first=await runParserMarketCycle(f.input);assert.equal(first.status,'prepared_for_code_release');
 const intent=await f.state.read('intent'),pointer=f.pointer(),before=f.events.length;
 f.hooks.host=method=>{if(method==='complete_bootstrap_source')throw Error('parser_host_source_completion_existing_source');};
 await assert.rejects(runParserMarketCycle({...f.input,prepareGeneration:()=>assert.fail('no provider/pricing'),
  restoreGeneration:()=>assert.fail('no second restore')}),error=>{
   assert.equal(error.message,'parser_host_source_completion_existing_source');assert.equal(error.report.published,false);
   assert.equal(error.report.leaseReleased,true);return true;
  });
 assert.deepEqual(await f.state.read('intent'),intent);assert.deepEqual(f.pointer(),pointer);
 assert.equal((await f.state.read('accepted')).found,false);assert.deepEqual(f.counts(),{prepares:1,restores:0});
 assert.deepEqual(f.events.slice(before).filter(row=>row.operation==='host').map(row=>row.method),['observe','complete_bootstrap_source']);
}));

for(const market of ['green','georgia']){
 test(`${market}: visible initial runtime defers ordinary and scheduled acceptance through rollback until explicit finalize`,async()=>fixture(market,async f=>{
  const stage=await runParserMarketCycle(f.input);
  assert.equal(stage.status,'prepared_for_code_release');assert.equal(stage.published,false);assert.equal(stage.leaseReleased,true);
  assert.equal((await f.state.read('accepted')).found,false);assert.equal((await f.state.read('intent')).value.status,'prepared');
  const again=await runParserMarketCycle(f.input);assert.equal(again.status,'prepared_for_code_release');
  const preparedIntent=await f.state.read('intent'),preparedPointer=f.pointer();
  async function unchangedBootstrap(start,sourceCompletion=false){
   assert.equal((await f.state.read('accepted')).found,false);
   assert.deepEqual(await f.state.read('intent'),preparedIntent);assert.deepEqual(f.pointer(),preparedPointer);
   assert.deepEqual(f.counts(),{prepares:1,restores:0});
   const events=f.events.slice(start);
   assert.deepEqual(events.filter(row=>row.operation==='host').map(row=>row.method),sourceCompletion?['observe','complete_bootstrap_source']:['observe']);
   assert.equal(events.some(row=>row.operation==='write'&&row.key!==f.model.keys.lease),false);
  }
  f.setRuntime(f.input.plan.runtimeSha);
  for(const scheduled of [false,true]){
   const start=f.events.length,deferred=await runParserMarketCycle({...f.input,scheduled});
   assert.equal(deferred.status,'awaiting_initial_finalization');assert.equal(deferred.completed,true);
   assert.equal(deferred.published,false);assert.equal(deferred.leaseReleased,true);assert.equal(deferred.retention,undefined);
   assert.equal(deferred.generationId,f.candidate.generationId);assert.equal(deferred.manifestSha256,f.candidate.manifestSha256);
   await unchangedBootstrap(start);
  }
  f.setRuntime(f.input.plan.retainedRuntime);
  const rollbackStart=f.events.length,rolledBack=await runParserMarketCycle({...f.input,scheduled:true});
  assert.equal(rolledBack.status,'prepared_for_code_release');assert.equal(rolledBack.published,false);
  await unchangedBootstrap(rollbackStart,market==='georgia');
  f.setRuntime(f.input.plan.runtimeSha);
  const accepted=await runParserMarketCycle({...f.input,finalize:true});
  assert.equal(accepted.status,'accepted');assert.equal(accepted.published,true);assert.equal(accepted.leaseReleased,true);
  assert.equal((await f.state.read('accepted')).value.current.generationId,f.candidate.generationId);
  assert.equal((await f.state.read('intent')).value.status,'committed');
  assert.deepEqual(f.counts(),{prepares:1,restores:0});
  const afterAcceptance=f.events.length,current=await runParserMarketCycle({...f.input,scheduled:true});
  assert.equal(current.status,'not_due');assert.equal(current.completed,true);
  assert.equal(current.nextDueAt,new Date(Date.parse(f.candidate.sourceObservedAt)+f.input.plan.intervalHours*3600000).toISOString());
  assert.equal(f.events.slice(afterAcceptance).some(row=>row.operation==='openHost'),false);
  assert.deepEqual(f.counts(),{prepares:1,restores:0});
 }));
 test(`${market}: a reviewed serving replacement reuses a prepared bootstrap without changing its source or pricing reference`,async()=>fixture(market,async f=>{
  f.candidate.runtimeSha=f.input.plan.retainedRuntime;
  const staged=await runParserMarketCycle(f.input);
  assert.equal(staged.status,'prepared_for_code_release');
  const preparedIntent=await f.state.read('intent'),preparedPointer=f.pointer();
  const replacement={...f.input,plan:{...f.input.plan,runtimeSha:'e'.repeat(40)},
   prepareGeneration:()=>assert.fail('replacement must not collect or reprice'),
   restoreGeneration:()=>assert.fail('already installed bootstrap must not be restored')};
  assert.notEqual(replacement.plan.runtimeSha,f.input.plan.runtimeSha);
  const resumed=await runParserMarketCycle(replacement);
  assert.equal(resumed.status,'prepared_for_code_release');assert.equal(resumed.runtimeSha,replacement.plan.runtimeSha);
  assert.equal(resumed.published,false);assert.equal(resumed.leaseReleased,true);
  assert.deepEqual(await f.state.read('intent'),preparedIntent);assert.deepEqual(f.pointer(),preparedPointer);
  await assert.rejects(runParserMarketCycle({...replacement,finalize:true}),error=>{
   assert.equal(error.message,'parser_cycle_finalize_runtime_pending');
   assert.equal(error.report.published,false);assert.equal(error.report.leaseReleased,true);return true;
  });
  assert.equal((await f.state.read('accepted')).found,false);
  f.setRuntime(replacement.plan.runtimeSha);
  const deferred=await runParserMarketCycle({...replacement,scheduled:true});
  assert.equal(deferred.status,'awaiting_initial_finalization');assert.equal(deferred.published,false);
  assert.deepEqual(await f.state.read('intent'),preparedIntent);
  const beforeFinalize=f.events.length,accepted=await runParserMarketCycle({...replacement,finalize:true});
  assert.equal(accepted.status,'accepted');assert.equal(accepted.published,true);assert.equal(accepted.leaseReleased,true);
  assert.equal(accepted.runtimeSha,replacement.plan.runtimeSha);
  assert.deepEqual((await f.state.read('accepted')).value.current,preparedIntent.value.candidate);
  assert.equal((await f.state.read('accepted')).value.current.runtimeSha,f.input.plan.retainedRuntime);
  assert.deepEqual(f.pointer(),preparedPointer);assert.deepEqual(f.counts(),{prepares:1,restores:0});
  const hostCalls=f.events.slice(beforeFinalize).filter(row=>row.operation==='host');
  assert.deepEqual(hostCalls.map(row=>row.method),['observe','verify_reference']);
  assert.equal(hostCalls[1].params.runtimeSha,replacement.plan.runtimeSha);
  assert.deepEqual(hostCalls[1].params.generation,pair(preparedIntent.value.candidate));
 }));
 test(`${market}: a failed initial host stage restores the exact saved candidate without preparing or collecting again`,async()=>fixture(market,async f=>{
  f.hooks.host=method=>{if(method==='init')throw Error('parser_host_fixture_stage_failure');};
  await assert.rejects(runParserMarketCycle(f.input),/stage_failure/);
  assert.equal((await f.state.read('intent')).value.status,'prepared');assert.equal((await f.state.read('accepted')).found,false);
  f.hooks.host=null;const resumed=await runParserMarketCycle(f.input);
  assert.equal(resumed.status,'prepared_for_code_release');assert.deepEqual(f.counts(),{prepares:1,restores:1});
 }));
 test(`${market}: scheduled bootstrap and fresh accepted source do not collect or contact the host`,async()=>fixture(market,async f=>{
  const waiting=await runParserMarketCycle({...f.input,scheduled:true});assert.equal(waiting.status,'awaiting_initial_publication');
  await f.seed({old:false});const before=f.events.length;
  const current=await runParserMarketCycle({...f.input,scheduled:true});assert.equal(current.status,'not_due');assert.ok(current.nextDueAt);
  assert.equal(f.events.slice(before).some(row=>row.operation==='openHost'),false);assert.deepEqual(f.counts(),{prepares:0,restores:0});
 }));
 test(`${market}: successful due refresh accepts after host verification and preserves the prior generation as rollback`,async()=>fixture(market,async f=>{
  const prior=await f.seed();const result=await runParserMarketCycle(f.input);
  assert.equal(result.status,'accepted');assert.equal(result.published,true);assert.equal(result.leaseReleased,true);
  const accepted=(await f.state.read('accepted')).value;
  assert.deepEqual(accepted.rollback,prior);assert.deepEqual(f.pointer().rollback,pair(prior));
  const verify=f.events.findIndex(row=>row.operation==='host'&&row.method==='verify');
  assert.ok(f.events.slice(verify+1).some(row=>row.operation==='write'&&row.key===f.model.keys.accepted));
 }));
 test(`${market}: verification failure restores the live pointer and cannot replace remote accepted state`,async()=>fixture(market,async f=>{
  const prior=await f.seed();f.hooks.host=method=>{if(method==='verify')throw Error('parser_host_fixture_verification');};
  await assert.rejects(runParserMarketCycle(f.input),error=>{assert.equal(error.report.rolledBack,true);assert.equal(error.report.published,false);return true;});
  assert.deepEqual((await f.state.read('accepted')).value.current,prior);assert.deepEqual(f.pointer().current,pair(prior));
  assert.equal((await f.state.read('intent')).value.status,'prepared');
 }));
 test(`${market}: failed accepted CAS rolls back host publication and a later run resumes the same archived candidate`,async()=>fixture(market,async f=>{
  const prior=await f.seed();f.hooks.write=key=>{if(key===f.model.keys.accepted)throw Error('synthetic CAS failure');};
  await assert.rejects(runParserMarketCycle(f.input),error=>{assert.equal(error.report.rolledBack,true);return true;});
  assert.deepEqual(f.pointer().current,pair(prior));f.hooks.write=null;
  const resumed=await runParserMarketCycle(f.input);assert.equal(resumed.status,'accepted');assert.deepEqual(f.counts(),{prepares:1,restores:1});
 }));
}

for(const [initial,successor] of [
 ['42ba7db03c0c2be3e508faecc1fd1ede17d2d44e','e0f2adac391f7ef09c0fb468a051154cfaf75671'],
 ['9c045ef7a64c26c87da07f2534c66087c259b57d','6721b3804bb3d0d5d5668678f90fc0f8b518bab3'],
 ['6721b3804bb3d0d5d5668678f90fc0f8b518bab3','f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296'],
])for(const target of ['observe','init','publish'])test('Georgia resumes the same saved generation after the application changes at '+target+' to '+successor.slice(0,8),async()=>fixture('georgia',async f=>{
 const {plan,servingRuntimeShas}=await readGeorgiaCyclePlans(fileURLToPath(new URL('../',import.meta.url)));
 const index=servingRuntimeShas.indexOf(successor);
 assert.ok(index>0);assert.equal(servingRuntimeShas[index-1],initial);
 const old=await f.seed();f.setRuntime(initial);
 let prepared=false;
 f.hooks.host=method=>{if(prepared && method===target) {f.setRuntime(successor);throw Error(target==='publish'?'parser_host_publication_changed':'parser_host_runtime_changed')}};
 const previous={...f.input,plan,servingRuntimeShas:servingRuntimeShas.slice(0,index),
   prepareGeneration:async input=>{const result=await f.input.prepareGeneration(input);prepared=true;return result;}};
 await assert.rejects(runParserMarketCycle(previous),error=>{
   assert.equal(error.message,target==='publish'?'parser_host_publication_changed':'parser_host_runtime_changed');
   assert.equal(error.report.leaseReleased,true);assert.equal(error.report.published,false);return true;
 });
 const pending=await f.state.read('intent');
 assert.equal(pending.value.status,'prepared');
 assert.deepEqual(pending.value.candidate,f.candidate);
 assert.deepEqual(f.pointer().current,pair(old));
 f.hooks.host=null;
 const next={...f.input,plan,servingRuntimeShas,scheduled:true,owner:{...f.input.owner,runId:'102'}};
 const result=await runParserMarketCycle(next);
 assert.equal(result.status,'accepted');assert.equal(result.servingRuntimeSha,successor);assert.equal(result.published,true);
 assert.equal(result.leaseReleased,true);
 assert.equal((await f.state.read('accepted')).value.publicationNonce,pending.value.nonce);
 assert.deepEqual(f.pointer().rollback,pair(old));
 assert.deepEqual(f.counts(),{prepares:1,restores:1});
}));

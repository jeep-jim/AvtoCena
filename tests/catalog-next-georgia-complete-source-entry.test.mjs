import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {runGeorgiaCompleteSource,GEORGIA_COMPLETE_SOURCE_MARKER as MARKER,GEORGIA_COMPLETE_SOURCE_OPERATION as OPERATION,
 GEORGIA_COMPLETE_SOURCE_WORKFLOW as WORKFLOW} from '../scripts/catalog-next/georgia-complete-source-entry.mjs';
import {parserSourceRoot,parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';
import {GEORGIA_REQUIRED_SOURCE_IDS as IDS} from '../scripts/catalog-next/georgia-saved-source.mjs';
import {collectCompleteGeorgiaSource} from '../scripts/catalog-next/georgia-complete-source-native.mjs';
import {collectCompleteGeorgiaSavedSource} from '../scripts/catalog-next/georgia-complete-source.mjs';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema.ts';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {myAutoJson} from './helpers/georgia-myauto-source-fixture.mjs';

const execute=promisify(execFile);
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
async function fixture(t,{extra=false}={}){
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-complete-native-'));t.after(()=>fs.rm(temp,{recursive:true,force:true}));
 const root=path.join(temp,'repo');await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});
 await fs.writeFile(path.join(root,'controller.txt'),'explicit synthetic native fixture\n');await git(root,'init','-q','--initial-branch=main');
 await git(root,'add','--all');await git(root,'commit','-qm','reviewed fixture');const approved=await git(root,'rev-parse','HEAD');
 await fs.writeFile(path.join(root,MARKER),JSON.stringify({version:1,operation:OPERATION,approvedSourceSha:approved}));
 if(extra)await fs.appendFile(path.join(root,'controller.txt'),'unexpected change\n');
 await git(root,'add','--all');await git(root,'commit','-qm','exact fixture marker');const revision=await git(root,'rev-parse','HEAD');
 const event=path.join(temp,'event.json');await fs.writeFile(event,JSON.stringify({before:approved,after:revision,
  ref:'refs/heads/main',created:false,deleted:false,forced:false}));
 const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
  GITHUB_RUN_ID:'77',GITHUB_SHA:revision,GITHUB_EVENT_NAME:'push',GITHUB_EVENT_PATH:event,GITHUB_JOB:'collect',GITHUB_WORKFLOW_REF:WORKFLOW,
  RUNNER_TEMP:temp,SSH_PRIVATE_KEY:'synthetic-private-key-never-report'};
 const identity={runId:'77',attempt:'1',revision},base=parserSourceRoot('georgia',identity),objects=new Map(),calls=[];
 let enabled=true,privacy=true;const scope=parserMarketScope('georgia');
 const createStorage=args=>{
  assert.equal(args.market,'georgia');assert.deepEqual(args.identity,identity);calls.push({kind:'storage',provider:args.providerSourceId??null});
  const root=args.providerSourceId?parserProviderSourceRoot('georgia',identity,args.providerSourceId):base;
  const valid=key=>{scope.key(key);assert.ok(key.startsWith(root));};
  return {root,async assertPrivateBucket(){calls.push({kind:'privacy'});if(!privacy)throw Error('parser_source_storage_private_bucket');return {verified:true};},
   async read(key){valid(key);return objects.get(key)??null;},async create(key,bytes,condition){valid(key);assert.deepEqual(condition,{ifNoneMatch:'*'});
    assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));calls.push({kind:'create',key});},
   list:()=>assert.fail('no list capability'),remove:()=>assert.fail('no delete capability')};
 };
 const references=IDS.map((sourceId,index)=>({sourceId,identity,sourceRoot:parserProviderSourceRoot('georgia',identity,sourceId),collectionSha256:String(index+1).repeat(64)}));
 const source={version:1,market:'georgia',identity,sourceRoot:base,sourceCount:5,totalPageCount:2,
  captureComplete:true,marketCoverageComplete:true,requiredSourceIds:[...IDS],
  sourceStartedAt:'2026-12-05T10:00:00.000Z',sourceObservedAt:'2026-12-05T10:01:00.000Z',sourceFinishedAt:'2026-12-05T10:02:00.000Z',
  collection:{key:base+'collection.json',sha256:'c'.repeat(64),bytes:123},providerReferences:references,
  providers:references.map((ref,index)=>({sourceId:ref.sourceId,status:'captured_complete',sourceCount:index+2,pageCount:1,rawRows:index+2,
   providerReference:ref,sourceStartedAt:'2026-12-05T10:00:00.000Z',sourceObservedAt:'2026-12-05T10:01:00.000Z',sourceFinishedAt:'2026-12-05T10:02:00.000Z'}))};
 const result={source,providerRequests:2,hostSessions:2,sourceRoots:[base,...references.map(row=>row.sourceRoot)],
  inventory:{sourceRoot:base,collectionSha256:source.collection.sha256,providerReferences:references,objectCount:10,
   captureComplete:true,marketCoverageComplete:true,sourceCount:source.sourceCount,sourceObservedAt:source.sourceObservedAt}};
 const collect=async args=>{
  calls.push({kind:'collect'});assert.deepEqual(args.identity,identity);assert.equal(args.privateKey,environment.SSH_PRIVATE_KEY);
  assert.equal(args.storage.remove,undefined);assert.equal(args.storage.list,undefined);assert.equal(args.storage.write,undefined);
  await args.assertAuthority();await args.storage.create(base+'invocation.json',Buffer.from('synthetic aggregate'),{ifNoneMatch:'*'});
  for(const ref of references){const child=await args.createProviderStorage({sourceId:ref.sourceId,identity,sourceRoot:ref.sourceRoot});
   assert.equal(child.list,undefined);assert.equal(child.remove,undefined);
   await child.create(ref.sourceRoot+'invocation.json',Buffer.from('synthetic provider'),{ifNoneMatch:'*'});
  }
  await args.onProgress({sourceId:IDS[0],pageNumber:1,sourceRequests:2,hostSessions:2,private:'never publish this'});
  return structuredClone(result);
 };
 const deps={createStorage,collect,assertEnabled:async id=>{assert.ok(IDS.includes(id));calls.push({kind:'owner',id});return enabled;}};
 return {root,environment,identity,base,source,result,calls,objects,deps,disable(){enabled=false;},unprivate(){privacy=false;},
  run(overrides={}){return runGeorgiaCompleteSource({root,environment,...deps,...overrides});}};
}

test('native full capture binds both actual provider namespaces and reports no publication authority',async t=>{
 const f=await fixture(t),progress=[];const report=await f.run({onProgress:row=>progress.push(row)});
 assert.equal(report.passed,true);assert.equal(report.marketCoverageComplete,true);assert.equal(report.sourceCount,5);
 assert.equal(report.sourceRequests,2);assert.equal(report.storageCreateAttempts,3);assert.equal(report.hostSessions,2);
 assert.deepEqual(report.sourceReference.providerReferences,f.source.providerReferences);
 for(const key of ['marketStateWrites','hostCatalogWrites','priceCalculations','officialFxRequests'])assert.equal(report[key],0);
 assert.equal(report.activated,false);assert.equal(JSON.stringify({report,progress}).includes('synthetic-private'),false);
 assert.equal(JSON.stringify({report,progress}).includes('never publish'),false);
});
test('owner disabled or private-bucket failure prevents source capture',async t=>{
 for(const condition of ['owner','privacy'])await t.test(condition,async t=>{const f=await fixture(t);condition==='owner'?f.disable():f.unprivate();
  const r=await f.run();assert.equal(r.passed,false);assert.equal(r.sourceRequests,0);assert.equal(f.calls.some(row=>row.kind==='collect'),false);});
});
test('partial source, forged counts and foreign provider roots cannot become complete',async t=>{
 for(const mutate of [s=>s.marketCoverageComplete=false,s=>s.sourceCount=6,s=>s.providers.pop(),s=>s.providerReferences[1].sourceRoot=fakeRoot(),
  s=>s.providerReferences[0].identity={...s.identity,runId:'88'}])await t.test('reject changed complete binding',async t=>{
  const f=await fixture(t);mutate(f.result.source);const r=await f.run();assert.equal(r.passed,false);assert.equal(r.captureComplete,false);
 });
 function fakeRoot(){return 'catalog/market-rebuild/v1/georgia/runs/88/1/source/providers/myauto_georgia_list/';}
});
test('aggregate writer cannot write raw data or state and provider factory cannot grant sibling or foreign roots',async t=>{
 for(const escape of ['aggregate_raw','state','foreign_provider','duplicate_provider'])await t.test(escape,async t=>{
  const f=await fixture(t);const r=await f.run({collect:async args=>{
   if(escape==='aggregate_raw')await args.storage.create(f.base+'raw/autopapa-list/1.bin',Buffer.from('forbidden'),{ifNoneMatch:'*'});
   if(escape==='state')await args.storage.create('catalog/market-rebuild/v1/georgia/accepted.json',Buffer.from('forbidden'),{ifNoneMatch:'*'});
   const ref=f.source.providerReferences[0],input={sourceId:ref.sourceId,identity:f.identity,sourceRoot:ref.sourceRoot};
   if(escape==='foreign_provider')await args.createProviderStorage({...input,sourceRoot:f.source.providerReferences[1].sourceRoot});
   if(escape==='duplicate_provider'){await args.createProviderStorage(input);await args.createProviderStorage(input);}
   assert.fail('escape must reject');
  }});assert.equal(r.passed,false);assert.equal(f.objects.size,0);
 });
});
test('revoked authority remains latched and transport failure preserves actual aggregate counts without secret messages',async t=>{
 const f=await fixture(t);const r=await f.run({collect:async args=>{
  f.disable();await assert.rejects(args.assertAuthority());await assert.rejects(args.assertAuthority());
  const e=Error('private source body must not reach report');e.report={sourceRequests:3,hostSessions:1};throw e;
 }});assert.equal(r.passed,false);assert.equal(r.sourceRequests,3);assert.equal(r.hostSessions,1);
 assert.equal(r.errorCode,'georgia_complete_native_failed');assert.equal(JSON.stringify(r).includes('private source body'),false);
});
test('the real native entry forwards storage deadlines and cancels a write whose owner check was in flight',async t=>{
 const f=await fixture(t),stop=new AbortController(),reason=Error('georgia_complete_source_cancelled'),forwarded=[];
 let armed=false,enter,release;const entered=new Promise(resolve=>{enter=resolve;}),released=new Promise(resolve=>{release=resolve;});
 const createStorage=args=>{const original=f.deps.createStorage(args);return {...original,
  assertPrivateBucket:options=>{forwarded.push(['privacy',options]);return original.assertPrivateBucket(options);},
  read:(key,options)=>{forwarded.push(['read',options]);return original.read(key,options);},
  create:(key,bytes,condition,options)=>{forwarded.push(['create',options]);return original.create(key,bytes,condition,options);}};};
 const options=Object.freeze({deadlineAt:Date.now()+30000,signal:stop.signal});
 const report=await f.run({createStorage,assertEnabled:async id=>{
  const enabled=await f.deps.assertEnabled(id);if(armed){armed=false;enter();await released;}return enabled;
 },collect:async args=>{
  const ref=f.source.providerReferences[0],child=await args.createProviderStorage({sourceId:ref.sourceId,identity:f.identity,sourceRoot:ref.sourceRoot});
  await child.assertPrivateBucket(options);await child.read(ref.sourceRoot+'invocation.json',options);
  await child.createAuthorized(ref.sourceRoot+'invocation.json',Buffer.from('retained invocation'),{ifNoneMatch:'*'},options);
  armed=true;const pending=child.createAuthorized(ref.sourceRoot+'raw/autopapa-list/1.bin',Buffer.from('must not be written'),{ifNoneMatch:'*'},options);
  await entered;stop.abort(reason);release();await assert.rejects(pending,error=>error===reason);
  assert.equal(f.objects.size,1);throw reason;
 }});
 assert.equal(report.passed,false);assert.equal(report.storageCreateAttempts,1);assert.equal(report.errorCode,reason.message);
 for(const kind of ['privacy','read','create'])assert.equal(forwarded.some(([operation,value])=>operation===kind&&value===options),true);
 assert.equal(f.calls.filter(row=>row.kind==='create').length,1);
});
test('wrong workflow, rerun and mixed marker/code commits fail before opening any capability',async t=>{
 for(const kind of ['workflow','rerun','mixed'])await t.test(kind,async t=>{
  const f=await fixture(t,{extra:kind==='mixed'});if(kind==='workflow')f.environment.GITHUB_JOB='other';if(kind==='rerun')f.environment.GITHUB_RUN_ATTEMPT='2';
  await assert.rejects(f.run());assert.equal(f.calls.length,0);
 });
});

async function actualCapture(t,{pages=3,revokeAt=null,siblingSchedule=null}={}){
 const f=await fixture(t),controls=defaultCollectionControls(),events=[],snapshots=[];
 const counts={ownerReads:0,bucketChecks:0,objectReads:0,creates:0,sourceGets:0};
 const myAutoHostEntered=Promise.withResolvers(),myAutoGetStarted=Promise.withResolvers(),revocation=Promise.withResolvers();
 let revoked=false,fatal=false,siblingDrained=false;
 const event=(kind,details={})=>events.push({kind,...details});
 const operation=(kind,details)=>event(kind,{...details,afterRevocation:revoked,afterFatal:fatal,ownerReads:counts.ownerReads});
 const disable=()=>{if(revoked)return;controls.sources.myauto_georgia_list.enabled=false;revoked=true;
  event('revoked',{phase:revokeAt});revocation.resolve();};
 if(revokeAt)assert.ok(['before_authority','get_in_flight'].includes(siblingSchedule));
 const createStorage=args=>{const original=f.deps.createStorage(args);return {...original,
  async assertPrivateBucket(options){counts.bucketChecks++;event('private');return original.assertPrivateBucket(options);},
  async read(key,options){counts.objectReads++;event('read',{key});const bytes=await original.read(key,options);
   if(revokeAt==='raw_readback'&&key.endsWith('/raw/autopapa-list/1.bin'))disable();
   if(revokeAt==='receipt_readback'&&key.endsWith('/response-receipts/autopapa-list/'+pages+'.json'))disable();
   return bytes;},
  async create(...values){counts.creates++;operation('put_start',{key:values[0],sourceId:args.providerSourceId??null});
   return original.create(...values);}};};
 const host=async({sourceId})=>{
  if(revokeAt&&sourceId===IDS[1]){
   event('myauto_host_entered');myAutoHostEntered.resolve();
   // The queued schedule cannot reach its final fresh owner check until the
   // owner is disabled. Its invocation object already exists at this point.
   if(siblingSchedule==='before_authority')await revocation.promise;
  }
  return {async request(url,options){
   const page=Number(new URL(url).searchParams.get(sourceId===IDS[0]?'page':'Page'));
   counts.sourceGets++;operation('get_start',{sourceId,page});
   if(revokeAt&&sourceId===IDS[0]){
    // Either establish the sibling's waiting boundary, or prove that its GET
    // actually started before completing this AutoPapa response.
    await (siblingSchedule==='before_authority'?myAutoHostEntered.promise:myAutoGetStarted.promise);
    event('autopapa_response');if(revokeAt==='source_response')disable();
   }
   if(revokeAt&&sourceId===IDS[1]){
    assert.equal(siblingSchedule,'get_in_flight');myAutoGetStarted.resolve();
    // Keep the already-authorized sibling response pending until the real
    // collector's fatal latch aborts it; it must not retain a later body.
    await new Promise(resolve=>{if(options.signal.aborted)resolve();else options.signal.addEventListener('abort',resolve,{once:true});});
    siblingDrained=true;event('myauto_get_drained');throw options.signal.reason;
   }
   return new Response(sourceId===IDS[0]?autoPapaHtml({page,last:pages}):myAutoJson({page,total:pages}),
    {headers:{'content-type':sourceId===IDS[0]?'text/html':'application/json'}});
  },async close(){event('host_close',{sourceId});}};
 };
 const report=await f.run({assertEnabled:undefined,createStorage,
  createControls:()=>({assertPrivateBucket:async()=>true,readControls:async()=>{counts.ownerReads++;event('owner',{enabled:!revoked});return structuredClone(controls);}}),
  collect:args=>collectCompleteGeorgiaSource({...args,openAutoPapaHost:host,openMyAutoHost:host,pause:async()=>{},
   collect:options=>collectCompleteGeorgiaSavedSource({...options,onFatal:error=>{
    assert.equal(fatal,false);fatal=true;event('fatal');return options.onFatal(error);
   }})}),
  onProgress:async row=>snapshots.push({sourceId:row.sourceId,pageNumber:row.pageNumber,...counts})});
 return {report,counts,snapshots,objects:f.objects,base:f.base,events,siblingDrained};
}

test('complete native collection keeps three operation guards per extra page and all private ACL/body replay reads',async t=>{
 const two=await actualCapture(t,{pages:2}),three=await actualCapture(t,{pages:3});
 assert.equal(two.report.passed,true);assert.equal(three.report.passed,true);
 const delta=Object.fromEntries(Object.keys(three.counts).map(key=>[key,three.counts[key]-two.counts[key]]));
 // Two extra source pages, including both independent full retained replays.
 assert.deepEqual(delta,{ownerReads:6,bucketChecks:8,objectReads:12,creates:4,sourceGets:2});
 assert.equal(delta.ownerReads+delta.bucketChecks*2+delta.objectReads*2+delta.creates,50);
 assert.deepEqual(three.snapshots.map(row=>row.sourceId).sort(),[...IDS].flatMap(id=>[id,id,id]).sort());
 assert.equal(three.report.sourceRequests,6);assert.equal(three.report.verifiedSourceObjects,18);
});

test('revocation after source response, retained raw readback or terminal receipt prevents the next mutation and final seal',async t=>{
 for(const revokeAt of ['source_response','raw_readback','receipt_readback'])
  for(const siblingSchedule of ['before_authority','get_in_flight'])await t.test(revokeAt+' / '+siblingSchedule,{timeout:20_000},async t=>{
   const f=await actualCapture(t,{pages:1,revokeAt,siblingSchedule});assert.equal(f.report.passed,false);
   assert.equal(f.report.errorCode,'georgia_complete_native_owner_disabled');
   const starts=f.events.filter(row=>['get_start','put_start'].includes(row.kind)),revokedAt=f.events.findIndex(row=>row.kind==='revoked'),
    fatalAt=f.events.findIndex(row=>row.kind==='fatal');
   assert.ok(revokedAt>=0&&fatalAt>revokedAt);assert.ok(starts.every(row=>row.ownerReads>0));
   assert.deepEqual(starts.filter(row=>row.afterRevocation||row.afterFatal),[],'revocation or the shared fatal latch prohibits every new GET/PUT');
   assert.deepEqual(f.events.slice(revokedAt+1).filter(row=>['get_start','put_start'].includes(row.kind)),[]);
   assert.deepEqual(f.events.slice(fatalAt+1).filter(row=>['get_start','put_start'].includes(row.kind)),[]);
   const myAutoStart=f.events.findIndex(row=>row.kind==='get_start'&&row.sourceId===IDS[1]);
   assert.equal(f.counts.sourceGets,siblingSchedule==='before_authority'?1:2);
   assert.equal(f.report.sourceRequests,f.counts.sourceGets);
   if(siblingSchedule==='before_authority'){
    assert.equal(myAutoStart,-1);assert.ok(f.events.findIndex(row=>row.kind==='myauto_host_entered')<revokedAt);
   }else{
    assert.ok(myAutoStart>=0&&myAutoStart<f.events.findIndex(row=>row.kind==='autopapa_response'));
    assert.equal(f.siblingDrained,true);const drained=f.events.findIndex(row=>row.kind==='myauto_get_drained');
    assert.ok(drained>revokedAt);assert.ok(f.events.findIndex(row=>row.kind==='host_close')>drained);
   }
   // Only the two invocation objects and the AutoPapa records preceding this
   // explicit revocation boundary may be retained; the sibling response and
   // every aggregate/collection write remain unavailable.
   assert.equal(f.counts.creates,revokeAt==='source_response'?2:revokeAt==='raw_readback'?3:4);
   assert.equal([...f.objects.keys()].filter(key=>key.endsWith('/invocation.json')).length,2);
   assert.equal([...f.objects.keys()].some(key=>key.includes('/providers/myauto_georgia_list/raw/')||key.includes('/providers/myauto_georgia_list/response-receipts/')),false);
   assert.equal([...f.objects.keys()].some(key=>key.endsWith('/collection.json')),false);
   assert.equal(f.objects.has(f.base+'invocation.json'),false);assert.equal(f.report.sourceReference,undefined);
  });
});

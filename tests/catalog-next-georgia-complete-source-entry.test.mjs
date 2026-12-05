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
test('wrong workflow, rerun and mixed marker/code commits fail before opening any capability',async t=>{
 for(const kind of ['workflow','rerun','mixed'])await t.test(kind,async t=>{
  const f=await fixture(t,{extra:kind==='mixed'});if(kind==='workflow')f.environment.GITHUB_JOB='other';if(kind==='rerun')f.environment.GITHUB_RUN_ATTEMPT='2';
  await assert.rejects(f.run());assert.equal(f.calls.length,0);
 });
});

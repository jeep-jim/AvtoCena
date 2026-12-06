import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {runGeorgiaNativePreparation,GEORGIA_PREPARATION_MARKER,GEORGIA_PREPARATION_OPERATION,GEORGIA_PREPARATION_WORKFLOW} from '../scripts/catalog-next/georgia-preparation-entry.mjs';
import {GEORGIA_PREPARATION_PLAN} from '../scripts/catalog-next/georgia-native-prepare.mjs';
import {georgiaSavedSourceRoot} from '../scripts/catalog-next/georgia-saved-source.mjs';
import {georgiaRuntimeObjectLimit} from '../scripts/catalog-next/georgia-runtime-context.mjs';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema.ts';

const execute=promisify(execFile),sha=value=>createHash('sha256').update(value).digest('hex');
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
async function fixture(t,{extra=false}={}) {
 const parent=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-preparation-native-'));t.after(()=>fs.rm(parent,{recursive:true,force:true}));
 const root=path.join(parent,'repo'),eventPath=path.join(parent,'event.json');await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});
 const plan=JSON.parse(await fs.readFile(new URL('../'+GEORGIA_PREPARATION_PLAN,import.meta.url),'utf8'));
 // This fixture supplies a complete v1 source even when the active plan uses preserving v2.
 delete plan.sourceMode;
 plan.bootstrapSource={identity:{runId:'31',attempt:'1',revision:'a'.repeat(40)},collectionSha256:'b'.repeat(64),sourceObservedAt:'2026-12-05T14:00:00.000Z',sourceCount:51,providerReferences:[{sourceId:'autopapa_georgia_open',identity:{runId:'32',attempt:'1',revision:'c'.repeat(40)},sourceRoot:'catalog/market-rebuild/v1/georgia/runs/32/1/source/',collectionSha256:'d'.repeat(64)},{sourceId:'myauto_georgia_list',identity:{runId:'33',attempt:'1',revision:'e'.repeat(40)},sourceRoot:'catalog/market-rebuild/v1/georgia/runs/33/1/source/',collectionSha256:'f'.repeat(64)}]};
 await fs.mkdir(path.dirname(path.join(root,GEORGIA_PREPARATION_PLAN)),{recursive:true});await fs.writeFile(path.join(root,GEORGIA_PREPARATION_PLAN),JSON.stringify(plan));
 await git(root,'init','-q','--initial-branch=main');await fs.writeFile(path.join(root,'reviewed.txt'),'synthetic-reviewed\n');
 await git(root,'add','--all');await git(root,'commit','-qm','synthetic reviewed controller');const accepted=await git(root,'rev-parse','HEAD');
 await fs.writeFile(path.join(root,GEORGIA_PREPARATION_MARKER),JSON.stringify({version:1,operation:GEORGIA_PREPARATION_OPERATION,approvedSourceSha:accepted}));
 if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'unreviewed\n');await git(root,'add','--all');await git(root,'commit','-qm','synthetic marker');
 const source=await git(root,'rev-parse','HEAD');await fs.writeFile(eventPath,JSON.stringify({before:accepted,after:source,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
 const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
  GITHUB_EVENT_NAME:'push',GITHUB_SHA:source,GITHUB_EVENT_PATH:eventPath,GITHUB_RUN_ID:'77',GITHUB_JOB:'prepare',GITHUB_WORKFLOW_REF:GEORGIA_PREPARATION_WORKFLOW,
  RUNNER_TEMP:parent,YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret-never-report'};
 return {root,environment,plan,source,accepted};
}
function dependencies() {
 const calls=[];return {calls,clock:()=> '2026-12-05T15:00:01.000Z',
  assertEnabled:async id=>{assert.ok(['autopapa_georgia_open','myauto_georgia_list'].includes(id));calls.push('owner');},
  createStorage:({market})=>{assert.equal(market,'georgia');calls.push('storage');return {
   assertPrivateBucket:async()=>{calls.push('privacy');return {verified:true};},read:async()=>{calls.push('read');return {found:false,data:null};},
   write:async()=>{calls.push('write');},list:()=>assert.fail('no list'),remove:()=>assert.fail('no delete')};},
  createInputReader:()=>async()=>{calls.push('input');return {etag:'"fixture"',bytes:2,encoding:'identity'};},
  request:async(url,options)=>{calls.push('official');assert.equal(url,'https://www.cbr.ru/scripts/XML_daily.asp');assert.equal(options.redirect,'error');
   assert.equal(options.credentials,'omit');return new Response('<ValCurs/>');},
  prepare:async args=>{
   calls.push('prepare');assert.equal(args.storage.list,undefined);assert.equal(args.storage.remove,undefined);assert.equal(args.storage.readControls,undefined);
   assert.equal(args.plan.bootstrapSource.sourceCount,51);await args.assertAuthority();await args.storage.assertPrivateBucket();
   const sourceRoot=georgiaSavedSourceRoot(args.sourceReference.identity),generationId='gen_georgia_'+args.owner.runId+'_'+args.owner.attempt;
   const root='catalog/market-rebuild/v1/georgia/runs/'+args.owner.runId+'/'+args.owner.attempt+'/generation';
   await args.storage.read(sourceRoot+'collection.json');await args.readObject({method:'HEAD',key:'markets/markets.json',maxBytes:georgiaRuntimeObjectLimit('markets/markets.json')});
   await args.requestFx('https://www.cbr.ru/scripts/XML_daily.asp',{method:'GET',headers:{accept:'application/xml'}});
   const part=Buffer.from('synthetic-private-generation');await args.storage.write(root+'/files/PRICING_CONTEXT.tar.gz/0-'+sha(part),part,{ifNoneMatch:'*'});
   const receipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',owner:args.owner,root,
    published:false,liveCatalogWrites:0,deletions:0,files:[{name:'PRICING_CONTEXT.tar.gz',bytes:part.length,parts:[{bytes:part.length}]}],
    totalBytes:part.length,storedBytes:part.length,privateInput:'must-never-reach-report'};
   await args.storage.write(root+'/complete.json',Buffer.from(JSON.stringify(receipt)),{ifNoneMatch:'*'});
   await args.onProgress({phase:'georgia_generation_prepared',private:'must-never-reach-progress'});
   return {prepared:true,published:false,sourceRows:51,rows:50,sourceRequests:0,officialFxRequests:1,sourceObservedAt:args.sourceReference.sourceObservedAt,
    pricingAsOf:'2026-12-05T15:00:00.000Z',receipt,manifest:{minimumYear:2015,source:{marketCoverageComplete:true},reconciliation:{sourceRows:51,processedRows:51,admittedRows:50,private:'must-never-reach-report'}},
    reference:{generationId,manifestSha256:'c'.repeat(64),sourceObservedAt:args.sourceReference.sourceObservedAt,pricingAsOf:'2026-12-05T15:00:00.000Z',
     sourceRoot,sourceReceiptSha256:args.sourceReference.collectionSha256,receiptSha256:sha(JSON.stringify(receipt)),runtimeSha:args.plan.runtimeSha,
     owner:args.owner,private:'must-never-reach-report'}};
  }};
}
test('native reviewed preparation records actual capability-call counts and publishes only aggregate facts',async t=>{
 const args=await fixture(t),deps=dependencies(),progress=[];
 const report=await runGeorgiaNativePreparation({...args,...deps,onProgress:async row=>progress.push(row)});
 assert.equal(report.passed,true,report.errorCode);assert.equal(report.minimumYear,2015);assert.equal(report.completed,true);assert.equal(report.sourceRows,51);assert.equal(report.rows,50);
 assert.equal(report.owner.revision,args.source);assert.equal(report.invocation.approvedSourceSha,args.accepted);
 assert.equal(report.sourceRequests,0);assert.equal(report.officialFxRequests,1);assert.equal(report.storageReadCalls,1);assert.equal(report.storageWriteCalls,2);
 assert.equal(report.pricingInputReadCalls,1);assert.equal(report.privacyChecks,2);assert.equal(report.privateFiles,1);assert.equal(report.privateParts,1);
 for(const key of ['hostRequests','marketStateWrites','deletions'])assert.equal(report[key],0);
 for(const key of ['published','activated','runtimeChanged'])assert.equal(report[key],false);
 assert.doesNotMatch(JSON.stringify({report,progress}),/synthetic-secret-never-report|must-never-reach/);
});
test('default owner checks read one fresh controls object per boundary for both sources without cached authority',async t=>{
 const args=await fixture(t),deps=dependencies(),controls=defaultCollectionControls(),create=deps.createStorage;
 let ownerReads=0;delete deps.assertEnabled;
 deps.createStorage=input=>({...create(input),readControls:async()=>{ownerReads++;return structuredClone(controls);}});
 const report=await runGeorgiaNativePreparation({...args,...deps});assert.equal(report.passed,true,report.errorCode);
 assert.equal(ownerReads,7);assert.equal(report.privacyChecks,3);assert.equal(report.storageWriteCalls,2);
});
test('immutable source and private-ACL reads do not multiply owner reads; the next mutation still reads fresh controls',async t=>{
 const args=await fixture(t),deps=dependencies(),controls=defaultCollectionControls(),create=deps.createStorage;
 let ownerReads=0;delete deps.assertEnabled;
 deps.createStorage=input=>({...create(input),readControls:async()=>{ownerReads++;return structuredClone(controls);}});
 deps.prepare=async({storage,sourceReference,assertAuthority,owner})=>{
  await assertAuthority();assert.equal(ownerReads,2);
  for(let i=0;i<100;i++){await storage.assertPrivateBucket();await storage.read(georgiaSavedSourceRoot(sourceReference.identity)+'collection.json');}
  assert.equal(ownerReads,2);controls.sources.myauto_georgia_list.enabled=false;
  const key='catalog/market-rebuild/v1/georgia/runs/'+owner.runId+'/'+owner.attempt+'/generation/complete.json';
  await assert.rejects(storage.write(key,Buffer.from('{}'),{ifNoneMatch:'*'}),/owner_disabled/);
  assert.equal(ownerReads,3);controls.sources.myauto_georgia_list.enabled=true;
  await assert.rejects(storage.write(key,Buffer.from('{}'),{ifNoneMatch:'*'}),/owner_disabled/);
  assert.equal(ownerReads,3);throw Error('georgia_preparation_native_owner_disabled');
 };
 const report=await runGeorgiaNativePreparation({...args,...deps});assert.equal(report.passed,false);
 assert.equal(report.storageReadCalls,100);assert.equal(report.privacyChecks,102);assert.equal(report.storageWriteCalls,0);
});
test('fresh default controls stop a newly disabled owner before FX and before final success',async t=>{
 for(const boundary of ['fx','final'])await t.test(boundary,async t=>{
  const args=await fixture(t),deps=dependencies(),controls=defaultCollectionControls(),create=deps.createStorage,prepare=deps.prepare;
  delete deps.assertEnabled;deps.createStorage=input=>({...create(input),readControls:async()=>structuredClone(controls)});
  deps.prepare=async input=>{
   if(boundary==='fx'){controls.sources.autopapa_georgia_open.enabled=false;
    return input.requestFx('https://www.cbr.ru/scripts/XML_daily.asp',{method:'GET'});}
   const result=await prepare(input);controls.markets.georgia.enabled=false;return result;
  };
  const report=await runGeorgiaNativePreparation({...args,...deps});assert.equal(report.passed,false);
  assert.equal(report.errorCode,'georgia_preparation_native_owner_disabled');assert.equal(report.completed,false);
  if(boundary==='fx'){assert.equal(report.officialFxRequests,0);assert.equal(report.storageWriteCalls,0);}
 });
});
test('owner off or unverified private bucket stops before any preparation or official FX request',async t=>{
 for(const reason of ['owner','privacy'])await t.test(reason,async t=>{
  const args=await fixture(t),deps=dependencies();
  if(reason==='owner')deps.assertEnabled=async()=>{throw Error('collection_disabled_by_owner:myauto_georgia_list');};
  else deps.createStorage=()=>({assertPrivateBucket:async()=>({verified:false})});
  const report=await runGeorgiaNativePreparation({...args,...deps});assert.equal(report.passed,false);assert.equal(report.officialFxRequests,0);
  assert.equal(report.storageWriteCalls,0);assert.ok(!deps.calls.includes('prepare'));
 });
});
test('an absent initial input reports only its fixed key and observed HEAD/GET availability',async t=>{
 const args=await fixture(t),deps=dependencies();deps.createInputReader=()=>async()=>null;
 deps.prepare=async({readObject})=>{
  for(const method of ['HEAD','GET'])await readObject({method,key:'catalog/knowledge-core/manifest.json',maxBytes:8*1024**2});
  await readObject({method:'GET',key:'offer-calculations/'+ 'a'.repeat(64)+'.json',maxBytes:16*1024**2});
  throw Error('georgia_runtime_context_required_object_missing');
 };
 const report=await runGeorgiaNativePreparation({...args,...deps});
 assert.equal(report.passed,false);assert.equal(report.errorCode,'georgia_runtime_context_required_object_missing');
 assert.deepEqual(report.initialInputAvailability,[{key:'catalog/knowledge-core/manifest.json',head:'absent',get:'absent'}]);
 assert.equal(report.officialFxRequests,0);assert.equal(report.storageWriteCalls,0);
 assert.doesNotMatch(JSON.stringify(report),/offer-calculations|synthetic-secret-never-report/);
});
test('preparation cannot write a source, state pointer or another native generation',async t=>{
 for(const key of ['catalog/market-rebuild/v1/georgia/accepted.json','catalog/market-rebuild/v1/georgia/runs/31/1/source/invocation.json',
  'catalog/market-rebuild/v1/georgia/runs/99/1/generation/complete.json'])await t.test(key,async t=>{
  const args=await fixture(t),deps=dependencies();deps.prepare=async({storage})=>storage.write(key,Buffer.from('{}'),{ifNoneMatch:'*'});
  const report=await runGeorgiaNativePreparation({...args,...deps});assert.equal(report.passed,false);assert.equal(report.storageWriteCalls,0);
  assert.ok(!deps.calls.includes('write'));assert.equal(report.marketStateWrites,0);assert.equal(report.sourceRequests,0);
 });
});
test('official capability rejects stock URLs, credentials and a second rate request before network',async t=>{
 for(const [name,url,headers,twice] of [['stock','https://myauto.ge/en/s?year_from=2015',{},false],
  ['credentials','https://www.cbr.ru/scripts/XML_daily.asp',{cookie:'private'},false],['retry','https://www.cbr.ru/scripts/XML_daily.asp',{},true]])await t.test(name,async t=>{
   const args=await fixture(t),deps=dependencies();deps.prepare=async({requestFx})=>{await requestFx(url,{method:'GET',headers});if(twice)await requestFx(url,{method:'GET',headers});};
   const report=await runGeorgiaNativePreparation({...args,...deps});assert.equal(report.passed,false);assert.equal(report.sourceRequests,0);
   assert.equal(report.officialFxRequests,twice?1:0);assert.equal(deps.calls.filter(call=>call==='official').length,twice?1:0);
  });
});
test('a forged prepared source count or unarchived private context cannot become success',async t=>{
 for(const mutation of [result=>({...result,sourceRows:50}),result=>({...result,receipt:{...result.receipt,files:[]}})]) {
  const args=await fixture(t),deps=dependencies(),prepare=deps.prepare;deps.prepare=async input=>mutation(await prepare(input));
  const report=await runGeorgiaNativePreparation({...args,...deps});assert.equal(report.passed,false);assert.equal(report.completed,false);assert.equal(report.published,false);
 }
});
test('foreign job/workflow/repository, rerun and marker-plus-code changes fail before capabilities',async t=>{
 const args=await fixture(t),deps=dependencies();
 for(const patch of [{GITHUB_JOB:'publish'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_RUN_ATTEMPT:'2'},
  {GITHUB_REPOSITORY_ID:'1'},{GITHUB_WORKFLOW_REF:GEORGIA_PREPARATION_WORKFLOW.replace('@refs/heads/main','@refs/heads/other')}])
  await assert.rejects(runGeorgiaNativePreparation({...args,...deps,environment:{...args.environment,...patch}}),/(?:readonly_invocation|georgia_preparation_native)_/);
 assert.deepEqual(deps.calls,[]);
 const changed=await fixture(t,{extra:true});await assert.rejects(runGeorgiaNativePreparation({...changed,...deps}),/marker_only_diff/);assert.deepEqual(deps.calls,[]);
});

test('native preparation reads exactly the aggregate and both pinned provider roots, never unrelated source runs',async t=>{
 const args=await fixture(t),deps=dependencies();
 deps.prepare=async({storage,sourceReference})=>{
  for(const ref of sourceReference.providerReferences)await storage.read(ref.sourceRoot+'collection.json');
  await assert.rejects(storage.read('catalog/market-rebuild/v1/georgia/runs/999/1/source/collection.json'),/storage_read_scope/);
  throw Error('georgia_preparation_native_scope_observed');
 };
 const report=await runGeorgiaNativePreparation({...args,...deps});assert.equal(report.passed,false);
 assert.equal(report.storageReadCalls,2);assert.equal(report.storageWriteCalls,0);assert.equal(report.sourceRequests,0);
});
test('a partial provider manifest or a non2015 generation cannot be reported prepared',async t=>{
 for(const patch of [{source:{marketCoverageComplete:false}},{minimumYear:2020}]){
  const args=await fixture(t),deps=dependencies(),prepare=deps.prepare;
  deps.prepare=async input=>{const result=await prepare(input);result.manifest={...result.manifest,...patch};return result;};
  const report=await runGeorgiaNativePreparation({...args,...deps});assert.equal(report.passed,false);assert.equal(report.errorCode,'georgia_preparation_native_prepared_result');
 }
});

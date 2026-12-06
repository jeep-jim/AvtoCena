import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {runGeorgiaProviderPreservingAssembly,verifyGeorgiaAssemblyInvocation,readGeorgiaAssemblyPlan,
 GEORGIA_ASSEMBLY_MARKER as MARKER,GEORGIA_ASSEMBLY_PLAN as PLAN,GEORGIA_ASSEMBLY_OPERATION as OPERATION,
 GEORGIA_ASSEMBLY_WORKFLOW as WORKFLOW} from '../scripts/catalog-next/georgia-provider-preserving-entry.mjs';
import {parserSourceRoot,parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {collectAutoPapaQueueProviderSource} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {openGeorgiaProviderPreservingBaseline,enumerateGeorgiaProviderPreservingObjects} from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema.ts';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';

const AUTO='autopapa_georgia_open',MY='myauto_georgia_list',at='2026-12-06T09:00:00.000Z',old='2026-10-15T00:00:00.000Z';
const hash=value=>createHash('sha256').update(value).digest('hex'),json=value=>Buffer.from(JSON.stringify(value)+'\n');
const execute=promisify(execFile),git=async(root,...args)=>(await execute('git',['-c','user.name=Offline fixture',
 '-c','user.email=fixture@example.invalid',...args],{cwd:root})).stdout.trim();
function memory(root){const objects=new Map();return {root,objects,assertPrivateBucket:async()=>({verified:true}),
 read:async key=>{assert.ok(key.startsWith(root));return objects.get(key)??null;},
 create:async(key,bytes,condition)=>{assert.ok(key.startsWith(root));assert.deepEqual(condition,{ifNoneMatch:'*'});
  assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));}};}
async function fixture(t,{mixed=false,mutatePlan,missingPublished=false}={}){
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-native-assembly-'));t.after(()=>fs.rm(temp,{recursive:true,force:true}));
 const root=path.join(temp,'repo');await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});await fs.mkdir(path.join(root,'.github/market-plans'));
 const providerOwner={runId:'101',attempt:'1',revision:'a'.repeat(40)},provider=memory(parserProviderSourceRoot('georgia',providerOwner,AUTO));let sourceRequests=0;
 const saved=await collectAutoPapaQueueProviderSource({identity:providerOwner,storage:provider,assertAuthority:async()=>true,now:()=>at,
  request:async()=>{sourceRequests++;return new Response(autoPapaHtml({last:1}),{headers:{'content-type':'text/html'}});},pause:async()=>{}});
 const reference={sourceId:AUTO,identity:providerOwner,sourceRoot:provider.root,collectionSha256:saved.collection.sha256};
 const plan={version:1,kind:'georgia-provider-preserving-assembly-plan-v1',autoPapaReference:reference};mutatePlan?.(plan);
 await fs.writeFile(path.join(root,PLAN),json(plan));await fs.writeFile(path.join(root,'controller.txt'),'explicit offline reviewed controller\n');
 await git(root,'init','-q','--initial-branch=main');await git(root,'add','--all');await git(root,'commit','-qm','reviewed assembly and provider pin');
 const approved=await git(root,'rev-parse','HEAD');await fs.writeFile(path.join(root,MARKER),json({version:1,operation:OPERATION,approvedSourceSha:approved}));
 if(mixed)await fs.appendFile(path.join(root,'controller.txt'),'unexpected code change\n');
 await git(root,'add','--all');await git(root,'commit','-qm','exact native marker');const revision=await git(root,'rev-parse','HEAD');
 const event=path.join(temp,'event.json');await fs.writeFile(event,json({before:approved,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
 const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
  GITHUB_RUN_ID:'77',GITHUB_SHA:revision,GITHUB_EVENT_NAME:'push',GITHUB_EVENT_PATH:event,GITHUB_JOB:'assemble',GITHUB_WORKFLOW_REF:WORKFLOW};
 const identity={runId:'77',attempt:'1',revision},own=memory(parserSourceRoot('georgia',identity)),controls=defaultCollectionControls();controls.sources[MY].enabled=false;
 const row={id:hash(MY+':123456').slice(0,24),sourceId:MY,sourceOfferId:'123456',market:'georgia',offerType:'fixed',make:'Toyota',model:'RAV4',
  year:2018,sourcePrice:19000,sourceCurrency:'USD',totalRub:2198000,firstSeenAt:old,updatedAt:old,operational:{savedSourceObservedAt:old},
  images:[{url:'https://myauto.ge/PRIVATE_RETAINED_PHOTO'}],title:'PRIVATE_RETAINED_TITLE'};
 const legacy=new Map([['catalog/internal/manifest.json',{updatedAt:old,sources:{[MY]:{count:1,updatedAt:old,chunks:['catalog/internal/offers/'+MY+'/old.json']}}}],
  ['catalog/internal/offers/'+MY+'/old.json',[row]],['catalog/generations/gen_old/offers/georgia/chunk-0001.json',[row]]]);
 if(!missingPublished)legacy.set('catalog/manifest.json',{version:2,generationId:'gen_old',updatedAt:old,
  markets:{georgia:{count:1,chunks:['chunk-0001'],updatedAt:old}}});
 const events=[],hooks={afterCreate:null};let unprivate=false;
 const deps={clock:()=>at,createControls:()=>({assertPrivateBucket:async()=>{events.push('controls_privacy');
   if(unprivate)throw Error('parser_market_reg_bucket_acl');return {verified:true};},readControls:async()=>{events.push('controls');return structuredClone(controls);}}),
  createRetainedReader:()=>({assertPrivateBucket:async()=>({verified:true}),read:async key=>{events.push('baseline_read');
   const value=legacy.get(key);if(value===undefined)return null;const bytes=json(value);return {bytes,etag:'"'+hash(bytes)+'"'};}}),
  createStorage:args=>{events.push('storage_open');if(args.providerSourceId){assert.equal(args.providerSourceId,AUTO);assert.deepEqual(args.identity,providerOwner);return provider;}
   assert.deepEqual(args.identity,identity);return {...own,create:async(...values)=>{events.push('create');await own.create(...values);await hooks.afterCreate?.(...values);}};}};
 return {root,environment,identity,own,provider,reference,plan,legacy,row,controls,hooks,events,deps,sourceRequests:()=>sourceRequests,
  unprivate:()=>{unprivate=true;},run:overrides=>runGeorgiaProviderPreservingAssembly({root,environment,...deps,...overrides})};
}

test('actual native assembly replays the pinned AutoPapa archive and preserves published MyAuto with no new provider request',async t=>{
 const f=await fixture(t),before=f.sourceRequests(),providerBytes=[...f.provider.objects].map(([key,bytes])=>[key,hash(bytes)]),report=await f.run();
 assert.equal(report.passed,true,JSON.stringify(report));assert.equal(report.assemblyComplete,true);assert.equal(report.captureComplete,false);
 assert.equal(report.marketCoverageComplete,false);assert.equal(report.sourceCount,2);assert.equal(report.freshAutoPapaRows,1);assert.equal(report.retainedMyAutoRows,1);
 assert.equal(report.sourceObservedAt,at);assert.equal(report.retainedBaseline.sourceObservedAt,old);assert.equal(report.retainedBaseline.snapshotUpdatedAt,old);
 assert.deepEqual(report.sourceReference.providerReferences,[f.reference]);assert.deepEqual(report.sourceReference.identity,f.identity);
 for(const key of ['sourceRequests','myautoRequests','officialFxRequests','hostRequests','marketStateWrites','hostCatalogWrites','priceCalculations','deletions'])assert.equal(report[key],0);
 for(const key of ['publicationAuthority','withdrawalAuthority','published','activated','runtimeChanged'])assert.equal(report[key],false);
 assert.equal(report.storageCreateAttempts,f.own.objects.size);assert.ok(report.ownerControlReads>=report.storageCreateAttempts);
 assert.equal(f.sourceRequests(),before);assert.deepEqual([...f.provider.objects].map(([key,bytes])=>[key,hash(bytes)]),providerBytes);
 assert.ok([...f.own.objects.keys()].every(key=>key.startsWith(f.own.root)));
 const restored=await openGeorgiaProviderPreservingBaseline({identity:f.identity,storage:f.own,expectedCollectionSha256:report.sourceReference.collectionSha256,
  openProviderStorage:async()=>f.provider});assert.deepEqual(restored.retainedRows,[f.row]);
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE_RETAINED|originalEtag|originalKey|sourceOfferId/);
});
test('exact main marker and immutable plan reject mixed changes, reruns, wrong caller and invalid references before capabilities',async t=>{
 for(const mode of ['mixed','rerun','workflow','plan_provider','unbound'])await t.test(mode,async t=>{
  const f=await fixture(t,{mixed:mode==='mixed',mutatePlan:mode==='plan_provider'?plan=>plan.autoPapaReference.sourceId=MY:
   mode==='unbound'?plan=>plan.autoPapaReference=null:undefined});
  if(mode==='rerun')f.environment.GITHUB_RUN_ATTEMPT='2';if(mode==='workflow')f.environment.GITHUB_JOB='collect';
  await assert.rejects(f.run());assert.equal(f.events.length,0);assert.equal(f.own.objects.size,0);
 });
 const f=await fixture(t),invocation=verifyGeorgiaAssemblyInvocation(f);
 assert.deepEqual(readGeorgiaAssemblyPlan({root:f.root,invocation}),f.plan);
 await fs.writeFile(path.join(f.root,PLAN),json({...f.plan,autoPapaReference:null}));
 await assert.rejects(f.run(),/readonly_invocation_git_unverified/);assert.equal(f.events.length,0);
});
test('Georgia or AutoPapa owner-off and unknown privacy stop assembly; MyAuto-off does not erase its baseline',async t=>{
 for(const mode of ['market','source','privacy'])await t.test(mode,async t=>{
  const f=await fixture(t);if(mode==='market')f.controls.markets.georgia.enabled=false;
  if(mode==='source')f.controls.sources[AUTO].enabled=false;if(mode==='privacy')f.unprivate();
  const report=await f.run();assert.equal(report.passed,false);assert.equal(f.own.objects.size,0);assert.equal(report.sourceRequests,0);
  assert.equal(f.events.includes('baseline_read'),false);assert.equal(f.events.includes('storage_open'),false);
 });
});
test('missing published manifest remains a failed baseline and cannot produce an empty successful aggregate',async t=>{
 const f=await fixture(t,{missingPublished:true}),report=await f.run();assert.equal(report.passed,false);
 assert.equal(report.errorCode,'georgia_preserving_published_baseline_unavailable');assert.equal(f.own.objects.size,0);
 assert.equal(report.sourceReference,undefined);assert.equal(report.sourceRequests,0);
});
test('assembly capabilities reject source collection, sibling roots, market state and overwrite conditions',async t=>{
 for(const mode of ['live_raw','provider_write','foreign_read','state','overwrite'])await t.test(mode,async t=>{
  const f=await fixture(t),report=await f.run({assemble:async args=>{
   assert.equal(args.request,undefined);assert.equal(args.privateKey,undefined);assert.equal(args.storage.remove,undefined);assert.equal(args.storage.list,undefined);
   const provider=await args.openProviderStorage(f.reference);assert.equal(provider.create,undefined);assert.equal(provider.write,undefined);
   if(mode==='live_raw')await args.storage.create(f.own.root+'raw/autopapa-list/1.bin',Buffer.from('x'),{ifNoneMatch:'*'});
   if(mode==='provider_write')await args.storage.create(f.provider.root+'collection.json',Buffer.from('x'),{ifNoneMatch:'*'});
   if(mode==='foreign_read')await provider.read(parserProviderSourceRoot('georgia',f.identity,MY)+'collection.json');
   if(mode==='state')await args.storage.create('catalog/market-rebuild/v1/georgia/accepted.json',Buffer.from('x'),{ifNoneMatch:'*'});
   if(mode==='overwrite')await args.storage.create(f.own.root+'invocation.json',Buffer.from('x'),{ifMatch:'"private"'});
   assert.fail('scope must reject');
  }});assert.equal(report.passed,false);assert.equal(report.storageCreateAttempts,0);assert.equal(f.own.objects.size,0);
 });
});
test('fresh native/owner checks stop each later immutable mutation and remain failed after revocation',async t=>{
 for(const mode of ['owner','native'])await t.test(mode,async t=>{
  const f=await fixture(t);f.hooks.afterCreate=async()=>{
   if(mode==='owner')f.controls.sources[AUTO].enabled=false;else await fs.appendFile(path.join(f.root,'controller.txt'),'unreviewed\n');};
  const report=await f.run();assert.equal(report.passed,false);assert.equal(report.storageCreateAttempts,1);assert.equal(f.own.objects.size,1);
  assert.equal([...f.own.objects.keys()].some(key=>key.endsWith('/collection.json')),false);assert.equal(report.sourceReference,undefined);
 });
});
test('successful replay cannot grant complete-market flags and final owner revocation still withholds its reference',async t=>{
 for(const mode of ['inventory','descriptor','owner'])await t.test(mode,async t=>{
  const f=await fixture(t),report=await f.run({enumerate:async args=>{const value=await enumerateGeorgiaProviderPreservingObjects(args);
   if(mode==='inventory')value.marketCoverageComplete=true;
   else if(mode==='descriptor')value.sourceDescriptorSha256='f'.repeat(64);else f.controls.sources[AUTO].enabled=false;return value;}});
  assert.equal(report.passed,false);assert.equal(report.sourceReference,undefined);assert.equal(report.marketCoverageComplete,false);assert.equal(report.assemblyComplete,false);
 });
});
test('an AutoPapa archive older than the existing 48h reuse window does not produce an accepted assembly reference',async t=>{
 const f=await fixture(t),report=await f.run({clock:()=>new Date(Date.parse(at)+48*3600000+1).toISOString()});
 assert.equal(report.passed,false);assert.equal(report.errorCode,'georgia_assembly_native_source_age');assert.equal(report.sourceReference,undefined);
 assert.equal(report.sourceRequests,0);assert.equal(report.published,false);
});
test('source freshness is rechecked after the final full inventory replay',async t=>{
 const f=await fixture(t);let now=at;
 const report=await f.run({clock:()=>now,enumerate:async args=>{const value=await enumerateGeorgiaProviderPreservingObjects(args);
  now=new Date(Date.parse(at)+48*3600000+1).toISOString();return value;}});
 assert.equal(report.passed,false);assert.equal(report.errorCode,'georgia_assembly_native_source_age');assert.equal(report.sourceReference,undefined);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {georgiaEntryFixture} from './helpers/georgia-entry-fixture.mjs';
import {preservingFixture,preservingFixtureDate} from './helpers/georgia-preserving-source-fixture.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {myAutoJson} from './helpers/georgia-myauto-source-fixture.mjs';
import {parserSourceRoot,parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {collectCompleteGeorgiaQueueSavedSource} from '../scripts/catalog-next/georgia-complete-source.mjs';
import {assembleGeorgiaProviderPreservingSource,openGeorgiaProviderPreservingSource} from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {georgiaSavedSourceInventory} from '../scripts/catalog-next/georgia-source-inventory.mjs';
import {parserMarketGenerationCollector} from '../scripts/catalog-next/parser-market-generation-gc.mjs';
import {PARSER_GC_WORKERS} from '../scripts/catalog-next/parser-market-gc-pool.mjs';

const AUTO='autopapa_georgia_open',at=preservingFixtureDate;
const owner=runId=>({runId:String(runId),attempt:'1',revision:'a'.repeat(40)});
function sourceStorage(storage,root){return {root,assertPrivateBucket:()=>storage.assertPrivateBucket(),
 read:async key=>{assert.ok(key.startsWith(root));return (await storage.read(key)).data;},
 create:async(key,...args)=>{assert.ok(key.startsWith(root));return storage.write(key,...args);}};}

/** A really saved v1/full or v2/co-owned producer, then an independently saved
 * v2 consumer. The actual retention follower retires A after B becomes current.
 * All supplier responses are explicit local fixtures behind the offline guard. */
async function dependencyFixture(t,{producer='v1',adopt=true}={}){
 const f=await georgiaEntryFixture(t,{retention:true}),a=owner(301),b=owner(302);
 const retained=await preservingFixture({autoOwner:a,owner:a});let sourceA;
 if(producer==='v2'){
  sourceA=await assembleGeorgiaProviderPreservingSource(retained.args);
  for(const [key,bytes]of [...retained.storage.objects,...retained.provider.objects])await f.storage.write(key,bytes,{ifNoneMatch:'*'});
 }else{
  sourceA=await collectCompleteGeorgiaQueueSavedSource({identity:a,storage:sourceStorage(f.storage,parserSourceRoot('georgia',a)),
   createProviderStorage:async({sourceRoot})=>sourceStorage(f.storage,sourceRoot),assertAuthority:async()=>true,now:()=>at,pause:async()=>{},
   request:async sourceId=>new Response(sourceId===AUTO?autoPapaHtml({last:1}):myAutoJson({total:1}),
    {headers:{'content-type':sourceId===AUTO?'text/html':'application/json'}})});
 }
 const sourceB=adopt?await assembleGeorgiaProviderPreservingSource({identity:b,storage:sourceStorage(f.storage,parserSourceRoot('georgia',b)),
  autoPapaReference:sourceA.providerReferences[0],openProviderStorage:async reference=>sourceStorage(f.storage,reference.sourceRoot),
  retainedCapture:retained.baseline,assertAuthority:async()=>true,now:()=>at}):f.initialSource.source;
 const generationA=await f.archive({owner:a,source:sourceA}),generationB=await f.archive({owner:b,source:sourceB});
 await f.seedReference(generationA.reference);await f.seedReference(f.prior.reference);await f.seedReference(generationB.reference);
 const providerRoot=parserProviderSourceRoot('georgia',a,AUTO);
 const protectedBytes=new Map([...f.objects].filter(([key])=>key.startsWith(providerRoot)||key.startsWith(sourceB.sourceRoot)
  ||key.startsWith(f.model.generationRoot(generationB.reference))).map(([key,row])=>[key,Buffer.from(row.data)]));
 const acceptedBefore=await f.state.read('accepted'),run=()=>f.retention.runGeorgiaNativeRetention({root:f.root,environment:f.environment,
  ...f.deps,readSourceInventory:georgiaSavedSourceInventory});
 f.events.length=0;
 return {...f,sourceA,sourceB,generationA,generationB,providerRoot,protectedBytes,acceptedBefore,run};
}

for(const producer of ['v1','v2'])for(const cached of [false,true])test(`${producer} producer retirement preserves the complete nested provider of current v2 B${cached?' through a cached retirement plan':''}`,async t=>{
 const f=await dependencyFixture(t,{producer});
 const read=f.storage.read;let protectedReceiptReads=0;
 f.storage.read=async key=>{if(key===f.model.generationRoot(f.generationB.reference)+'complete.json')protectedReceiptReads++;return read(key);};
 if(cached){
  f.hooks.host=async method=>{if(method==='retire')throw Error('synthetic interruption after durable plan');};
  const interrupted=await f.run();assert.equal(interrupted.completed,false);assert.equal(f.deleted.length,0);
  assert.ok([...f.objects.keys()].some(key=>key.startsWith(f.scope.root+'gc/plans/')));
  f.hooks.host=null;
 }
 const result=await f.run();assert.equal(result.completed,true,result.errorCode);assert.equal(result.collected,1);
 assert.equal(protectedReceiptReads,cached?2:1,'each pass authenticates a protected immutable receipt only once');
 assert.equal(result.pending,0);assert.ok(result.deletedObjects>0);
 assert.equal((await f.state.read('accepted')).sha256,f.acceptedBefore.sha256);
 assert.ok(![...f.objects.keys()].some(key=>key.startsWith(f.model.generationRoot(f.generationA.reference))));
 assert.equal(f.deleted.some(key=>key.startsWith(f.providerRoot)),false);
 for(const [key,bytes]of f.protectedBytes)assert.deepEqual(f.objects.get(key)?.data,bytes,key);
 const remainingProducer=[...f.objects.keys()].filter(key=>key.startsWith(f.sourceA.sourceRoot));
 assert.ok(remainingProducer.length>0);assert.ok(remainingProducer.every(key=>key.startsWith(f.providerRoot)));
 const reopened=await openGeorgiaProviderPreservingSource({identity:f.sourceB.sourceIdentity,
  storage:sourceStorage(f.storage,f.sourceB.sourceRoot),expectedCollectionSha256:f.sourceB.collection.sha256,
  openProviderStorage:async reference=>sourceStorage(f.storage,reference.sourceRoot)});
 assert.deepEqual(reopened,f.sourceB);assert.equal(reopened.providers[0].status,'captured_complete');
 assert.equal(result.providerRequests,0);assert.equal(result.applicationBuilds,0);
});

test('missing or changed protected source proof and an unresolved reader pin stop producer cleanup before any deletion',async t=>{
 for(const mode of ['receipt_missing','receipt_changed','source_changed','reader_pin'])await t.test(mode,async t=>{
  const f=await dependencyFixture(t),root=f.model.generationRoot(f.generationB.reference);
  if(mode==='reader_pin')f.hooks.pins=()=>({version:1,kind:'georgia-reader-pins-v1',generations:['gen_georgia_999_1']});
  else{
   const key=mode==='source_changed'?f.generationB.receipt.files.find(row=>row.name==='SOURCE.json').parts[0].key:root+'complete.json';
   if(mode==='receipt_missing')f.objects.delete(key);
   else f.objects.set(key,{...f.objects.get(key),data:Buffer.from('changed protected proof')});
  }
  const result=await f.run();assert.equal(result.completed,false);assert.equal(f.deleted.length,0);
  assert.equal(f.events.some(row=>row.kind==='host'&&row.method==='retire'),false);
  assert.equal((await f.state.read('accepted')).sha256,f.acceptedBefore.sha256);
 });
});

test('a changed live reference after dependency reads cannot authorize a deletion from a previously cached plan',async t=>{
 const f=await dependencyFixture(t);
 f.hooks.host=async method=>{if(method==='retire')throw Error('synthetic durable plan interruption');};
 await f.run();f.hooks.host=null;assert.equal(f.deleted.length,0);
 const reference=f.generationA.reference,witness=JSON.parse([...f.objects].find(([key])=>key.startsWith(f.scope.root+'gc/tasks/'))[1].data);
 let observations=0;
 const protection=references=>({generationIds:references.map(row=>row.generationId),references,sourceRoots:references.map(row=>row.sourceRoot)});
 await assert.rejects(parserMarketGenerationCollector('georgia').collect({storage:f.storage,reference,witness,
  assertUnreferenced:async()=>protection(++observations===1?[f.generationB.reference]:[f.prior.reference]),
  readSourceInventory:georgiaSavedSourceInventory,host:{call:()=>assert.fail('changed source protection must stop before host retirement')}}),
  /parser_gc_protected_references_changed/);
 assert.equal(f.deleted.length,0);
});

test('an unreferenced co-owned v2 producer still retires its aggregate and provider bytes',async t=>{
 const f=await dependencyFixture(t,{producer:'v2',adopt:false}),result=await f.run();
 assert.equal(result.completed,true);assert.ok(result.deletedObjects>0);
 assert.equal([...f.objects.keys()].some(key=>key.startsWith(f.sourceA.sourceRoot)),false);
 assert.ok(f.deleted.some(key=>key.startsWith(f.providerRoot)));
});

test('every concurrent waiter on a new protected SOURCE regains authority before deletion', {timeout:5000},async t=>{
 const f=await dependencyFixture(t);
 f.hooks.host=async method=>{if(method==='retire')throw Error('synthetic durable plan interruption');};
 await f.run();f.hooks.host=null;
 const plan=JSON.parse([...f.objects].find(([key])=>key.startsWith(f.scope.root+'gc/plans/'))[1].data);
 const witness=JSON.parse([...f.objects].find(([key])=>key.startsWith(f.scope.root+'gc/tasks/'))[1].data);
 const keys=new Set(plan.objects.map(row=>row.key)),read=f.storage.read;
 const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
 const objectReads=deferred(),objectsReady=deferred(),proof=deferred(),proofReady=deferred(),guardsReady=deferred(),denials=deferred();
 let collecting=false,blockedObjects=0,newReference=false,allowed=true,waitingGuards=0,deniedGuards=0,proofReads=0;
 f.storage.read=async key=>{
  if(collecting&&!newReference&&keys.has(key)){
   if(++blockedObjects===PARSER_GC_WORKERS)objectsReady.resolve();
   await objectReads.promise;
  }
  if(key===f.model.generationRoot(f.generationB.reference)+'complete.json'){
   proofReads++;proofReady.resolve();await proof.promise;
  }
  return read(key);
 };
 const protection=reference=>({generationIds:[reference.generationId],references:[reference],sourceRoots:[reference.sourceRoot]});
 const guard=async()=>{
  if(!allowed){deniedGuards++;await denials.promise;throw Error('synthetic_gc_authority_lost');}
  if(newReference&&++waitingGuards===PARSER_GC_WORKERS)guardsReady.resolve();
  return protection(newReference?f.generationB.reference:f.prior.reference);
 };
 const host={runtimeSha:f.plan.runtimeSha,call:async(method,input)=>{
  if(method==='observe')return {pointer:{current:{generationId:f.prior.reference.generationId},rollback:null},pointerSha256:'f'.repeat(64)};
  collecting=true;return {generation:input.generation,removed:true,alreadyAbsent:false};
 }};
 const pending=parserMarketGenerationCollector('georgia').collect({storage:f.storage,reference:f.generationA.reference,witness,
  assertUnreferenced:guard,readSourceInventory:georgiaSavedSourceInventory,host});
 const settled=pending.then(value=>({value}),error=>({error}));
 try{
  await objectsReady.promise;newReference=true;objectReads.resolve();
  await Promise.all([proofReady.promise,guardsReady.promise]);allowed=false;proof.resolve();
  // Every remaining operation is in-memory. Drain the promise continuations
  // while the fresh denial observations stay deliberately pending.
  await new Promise(setImmediate);
  assert.equal(proofReads,1);assert.equal(deniedGuards,PARSER_GC_WORKERS);
  assert.equal(f.deleted.length,0,'no waiter may delete on authority observed before its shared storage wait');
 }finally{objectReads.resolve();proof.resolve();denials.resolve();}
 const outcome=await settled;assert.match(outcome.error?.message??'',/synthetic_gc_authority_lost/);
 assert.equal(f.deleted.length,0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parserSourceRoot,parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {collectGeorgiaSavedSource,openGeorgiaSavedSource} from '../scripts/catalog-next/georgia-saved-source.mjs';
import {collectAutoPapaProviderSource,openAutoPapaProviderSource} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {parseAutoPapaSavedPage,autoPapaSourceUrl} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {myAutoJson,myAutoRow} from './helpers/georgia-myauto-source-fixture.mjs';
import {assembleCompleteGeorgiaSavedSource,openCompleteGeorgiaSavedSource,openCompleteGeorgiaNormalizedSource,
 openCompleteGeorgiaPreparationSource,enumerateCompleteGeorgiaSourceObjects,collectCompleteGeorgiaSavedSource,validateGeorgiaProviderReference} from '../scripts/catalog-next/georgia-complete-source.mjs';

const ids=['autopapa_georgia_open','myauto_georgia_list'],hash=v=>createHash('sha256').update(v).digest('hex'),json=v=>Buffer.from(JSON.stringify(v)+'\n');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function memory(identity,sourceId){const root=sourceId?parserProviderSourceRoot('georgia',identity,sourceId):parserSourceRoot('georgia',identity),objects=new Map(),events=[];
 return {identity,root,objects,events,storage:{root,assertPrivateBucket:async()=>events.push('private'),
  read:async key=>{assert.ok(key.startsWith(root));events.push('read:'+key);return objects.get(key)??null;},
  create:async(key,bytes,condition)=>{assert.ok(key.startsWith(root));assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));events.push('create:'+key);}}};}
const owner=runId=>({runId:String(runId),attempt:'1',revision:'a'.repeat(40)});
const timing=()=>{let tick=Date.parse('2026-12-05T18:00:00.000Z');return()=>new Date(tick++).toISOString();};
const assemblyNow=()=> '2026-12-05T20:00:00.000Z';
function rawRow(sourceId,id,year,price){
 const row=parseAutoPapaSavedPage(Buffer.from(autoPapaHtml({last:1,rows:[{id,year,price}]})),autoPapaSourceUrl(1)).items[0];
 if(sourceId===ids[1]){row.sourceId=sourceId;row.detailUrl='https://myauto.ge/en/pr/'+id+'/for-sale-toyota-camry';
  row.rawCard.html=row.rawCard.html.replaceAll('/en/usd/toyota/camry/'+id,'/en/pr/'+id+'/for-sale-toyota-camry');row.rawCard.sha256=hash(row.rawCard.html);}
 return row;
}
/** Synthetic complete-provider leaf for testing the aggregator independently
 * of an unobserved upstream API. Its immutable pins are genuinely read and
 * rechecked; it is never exported from production or called by native code. */
function seedSyntheticProvider(f,sourceId,items,{status='captured_complete',observedAt='2026-12-05T19:00:00.000Z'}={}){
 const route=sourceId===ids[0]?'autopapa-list':'myauto-list',put=(tail,value)=>{const bytes=value instanceof Uint8Array?value:json(value);f.objects.set(f.root+tail,Buffer.from(bytes));return {key:f.root+tail,bytes:bytes.length,sha256:hash(bytes)};};
 const invocation=put('invocation.json',{fixture:true,sourceId}),raw=put('raw/'+route+'/1.bin',{fixture:true,items});
 const receipt=put('response-receipts/'+route+'/1.json',{fixture:true,raw,observedAt}),pin=put('collection.json',{fixture:true,sourceId,status,invocation,raw,receipt,sourceCount:items.length,observedAt});
 return {sourceId,identity:f.identity,sourceRoot:f.root,collectionSha256:pin.sha256};
}
async function openSyntheticProvider({sourceId,identity,storage,expectedCollectionSha256}){
 const get=async(pin,key)=>{const bytes=await storage.read(key);assert(bytes);if(pin){assert.equal(hash(bytes),pin.sha256);assert.equal(bytes.length,pin.bytes);}return {bytes,value:JSON.parse(bytes)};};
 const c=await get(null,storage.root+'collection.json');assert.equal(hash(c.bytes),expectedCollectionSha256);const v=c.value;
 assert.equal(v.sourceId,sourceId);await get(v.invocation,storage.root+'invocation.json');await get(v.receipt,v.receipt.key);const initial=await get(v.raw,v.raw.key);
 const proof={version:1,kind:'synthetic-complete-provider-proof-for-offline-aggregation',scopeSha256:'b'.repeat(64),pageCount:1,rawRows:v.sourceCount,
  uniqueSourceIds:v.sourceCount,duplicateRows:0,allCanonicalRowsAccountedFor:true,upstreamAtomicSnapshot:false};
 const providers=ids.map(id=>id===sourceId?{sourceId:id,status:v.status,sourceCount:v.sourceCount,pageCount:1,rawRows:v.sourceCount,paginationProof:proof}:
  {sourceId:id,status:'not_collected',sourceCount:null,pageCount:null,rawRows:null,paginationProof:null});
 const pages=async function*(){const {value}=await get(v.raw,v.raw.key);yield {sourceId,pageNumber:1,receivedAt:v.observedAt,receiptSha256:v.receipt.sha256,rawPin:v.raw,
  rawItemsCount:initial.value.items.length,duplicateAppearances:0,items:value.items};};
 return Object.defineProperty({version:1,kind:'georgia-saved-source-v1',market:'georgia',identity,sourceRoot:storage.root,sourceStartedAt:'2026-12-05T17:59:59.000Z',
  sourceFinishedAt:v.observedAt,sourceObservedAt:v.observedAt,sourceCount:v.sourceCount,captureComplete:true,marketCoverageComplete:false,requiredSourceIds:ids,
  providers,paginationProof:{version:1,kind:'georgia-provider-pagination-proof-v1',scopeSha256:'b'.repeat(64),rawRows:v.sourceCount,uniqueSourceIds:v.sourceCount,providers},
  collection:{key:storage.root+'collection.json',bytes:c.bytes.length,sha256:expectedCollectionSha256},sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false,pages:pages()},
  'canonicalSourceIds',{value:Object.freeze(initial.value.items.map(row=>row.sourceOfferId)),enumerable:false});
}
async function fixture(){
 const a=memory(owner(961)),b=memory(owner(962)),aggregate=memory(owner(963));let page=0;
 const first=await collectGeorgiaSavedSource({identity:a.identity,storage:a.storage,assertAuthority:async()=>true,now:timing(),pause:async()=>{},
  request:async()=>new Response(autoPapaHtml({page:++page,rows:[{id:String(720000+page),year:page===1?2015:null,price:page===1?'10000.25':null}]}),{headers:{'content-type':'text/html'}})});
 const references=[{sourceId:ids[0],identity:a.identity,sourceRoot:a.root,collectionSha256:first.collection.sha256},
  seedSyntheticProvider(b,ids[1],[rawRow(ids[1],'720001',2014,100),rawRow(ids[1],'720003',2015,null)])];
 const openProviderSource=input=>input.sourceId===ids[0]?openGeorgiaSavedSource(input):openSyntheticProvider(input),stores=new Map([[ids[0],a],[ids[1],b]]);
 const openProviderStorage=async ref=>{assert.ok(same(ref,references.find(row=>row.sourceId===ref.sourceId)));return stores.get(ref.sourceId).storage;};
 return {a,b,aggregate,references,openProviderSource,openProviderStorage,identity:aggregate.identity,storage:aggregate.storage,assertAuthority:async id=>{assert.ok(ids.includes(id));return true;},now:assemblyNow};
}
test('two independent verified captures seal one new aggregate without source requests or raw copies; full replay preserves both provider times and counts',async()=>{
 const f=await fixture(),saved=await assembleCompleteGeorgiaSavedSource(f);assert.equal(f.aggregate.objects.size,2);assert.equal(saved.sourceCount,4);assert.equal(saved.totalPageCount,3);
 assert.equal(saved.captureComplete,true);assert.equal(saved.marketCoverageComplete,true);assert.equal(saved.withdrawalAuthority,false);assert.equal(saved.sourceStartedAt,'2026-12-05T17:59:59.000Z');
 assert.equal(saved.sourceObservedAt,'2026-12-05T19:00:00.000Z');assert.deepEqual(saved.providerReferences,f.references);
 const opened=await openCompleteGeorgiaSavedSource({...f,expectedCollectionSha256:saved.collection.sha256}),pages=[];for await(const page of opened.pages)pages.push(page);
 assert.equal(pages.length,3);assert.equal(pages.flatMap(page=>page.items).length,4);assert.ok(pages.every(page=>page.rawPin.key.startsWith(page.providerReference.sourceRoot)));
 assert.equal(saved.providers[0].sourceCount,2);assert.equal(saved.providers[1].sourceCount,2);assert.equal(saved.providers[0].sourceObservedAt<saved.providers[1].sourceObservedAt,true);
});
test('complete normalization keeps pre2015/unknown/unpriced cars in the ledger and binds aggregate plus actual provider raw pins',async()=>{
 const f=await fixture(),saved=await assembleCompleteGeorgiaSavedSource(f),normalized=await openCompleteGeorgiaNormalizedSource({...f,expectedCollectionSha256:saved.collection.sha256,baseline:null});
 assert.throws(()=>normalized.getCompletion(),/not_exhausted/);const rows=[];for await(const row of normalized.rows)rows.push(row);
 assert.equal(rows.length,4);assert.equal(new Set(rows.map(row=>row.id)).size,4);assert.equal(rows.filter(row=>row.sourceOfferId==='720001').length,2);
 for(const row of rows){const ref=f.references.find(value=>value.sourceId===row.sourceId);assert.equal(row.rawRef.collectionSha256,saved.collection.sha256);
  assert.equal(row.rawRef.providerCollectionSha256,ref.collectionSha256);assert.equal(row.rawRef.providerSourceRoot,ref.sourceRoot);assert.deepEqual(row.rawRef.providerIdentity,ref.identity);}
 const done=normalized.getCompletion();assert.equal(done.rows,4);assert.equal(done.before2015,1);assert.equal(done.unknownYear,1);assert.equal(done.unpriced,2);
 assert.deepEqual(done.providers,{autopapa_georgia_open:2,myauto_georgia_list:2});assert.equal(rows.find(row=>row.sourceId===ids[0]&&row.sourceOfferId==='720001').offer.sourcePrice,10000.25);
});
test('preparation canonical IDs and normalization reuse exactly two verified raw passes without changing source receipts',async()=>{
 const f=await fixture(),saved=await assembleCompleteGeorgiaSavedSource(f);f.a.events.length=0;f.b.events.length=0;
 const opened=await openCompleteGeorgiaPreparationSource({...f,expectedCollectionSha256:saved.collection.sha256});
 assert.deepEqual(opened.source,saved);assert.equal(Object.isFrozen(opened.sourceOfferIds),true);
 assert.equal(opened.sourceOfferIds.length,4);assert.equal(new Set(opened.sourceOfferIds).size,4);
 const raw=[...f.a.objects.keys(),...f.b.objects.keys()].filter(key=>key.includes('/raw/'));
 const reads=()=>[...f.a.events,...f.b.events].filter(event=>event.startsWith('read:'));
 for(const key of raw)assert.equal(reads().filter(event=>event==='read:'+key).length,1);
 const normalized=await opened.normalize(null),rows=[];for await(const row of normalized.rows)rows.push(row);
 assert.deepEqual(rows.map(row=>row.id).sort(),[...opened.sourceOfferIds].sort());
 assert.equal(normalized.getCompletion().rows,4);
 for(const key of raw)assert.equal(reads().filter(event=>event==='read:'+key).length,2);
 await assert.rejects(opened.normalize(null),/normalization_consumed/);
});
test('a retained raw change after the canonical ID replay prevents normalization through the reused continuation',async()=>{
 const f=await fixture(),saved=await assembleCompleteGeorgiaSavedSource(f);
 const opened=await openCompleteGeorgiaPreparationSource({...f,expectedCollectionSha256:saved.collection.sha256});
 f.a.objects.set(f.a.root+'raw/autopapa-list/1.bin',Buffer.from('changed after canonical replay'));
 const normalized=await opened.normalize(null);
 await assert.rejects(normalized.rows.next(),/object_changed/);
 assert.throws(()=>normalized.getCompletion(),/not_exhausted/);
});
test('both production provider adapters retain latest duplicates and reconcile every receipt in exactly two preparation passes',async()=>{
 const aggregate=memory(owner(966)),stores=new Map(),requested=new Map(ids.map(id=>[id,0]));
 let tick=Date.parse('2026-12-05T18:00:00.000Z');
 const saved=await collectCompleteGeorgiaSavedSource({identity:aggregate.identity,storage:aggregate.storage,
  createProviderStorage:async({sourceId,identity})=>{const f=memory(identity,sourceId);stores.set(sourceId,f);return f.storage;},
  request:async sourceId=>{const page=requested.get(sourceId)+1;requested.set(sourceId,page);
   return new Response(sourceId===ids[0]?autoPapaHtml({page,last:2}):myAutoJson({page,
    rows:[myAutoRow({car_id:71352619,price_usd:page===1?10000:12000})]}),
    {headers:{'content-type':sourceId===ids[0]?'text/html':'application/json'}});},
  assertAuthority:async()=>true,now:()=>new Date(tick++).toISOString(),pause:async ms=>{tick+=ms;}});
 for(const f of stores.values())f.events.length=0;
 const opened=await openCompleteGeorgiaPreparationSource({identity:aggregate.identity,storage:aggregate.storage,
  expectedCollectionSha256:saved.collection.sha256,openProviderStorage:async ref=>stores.get(ref.sourceId).storage});
 assert.equal(opened.sourceOfferIds.length,3);assert.equal(saved.providers[1].rawRows,2);
 const objects=[...stores.values()].flatMap(f=>[...f.objects.keys()]).filter(key=>/\/(?:raw|response-receipts)\//.test(key));
 const reads=()=>[...stores.values()].flatMap(f=>f.events).filter(event=>event.startsWith('read:'));
 for(const key of objects)assert.equal(reads().filter(event=>event==='read:'+key).length,1);
 const normalized=await opened.normalize(null),rows=[];for await(const row of normalized.rows)rows.push(row);
 assert.equal(rows.length,3);assert.deepEqual(rows.map(row=>row.id).sort(),[...opened.sourceOfferIds].sort());
 assert.equal(rows.find(row=>row.sourceId===ids[1]).offer.sourcePrice,12000);
 assert.equal(normalized.getCompletion().rows,3);
 for(const key of objects)assert.equal(reads().filter(event=>event==='read:'+key).length,2);
 assert.deepEqual([...requested.values()],[2,2]);
});
test('GC inventory is an exact immutable read inventory of aggregate and both provider objects and grants no deletion authority',async()=>{
 const f=await fixture(),saved=await assembleCompleteGeorgiaSavedSource(f),inventory=await enumerateCompleteGeorgiaSourceObjects({...f,expectedCollectionSha256:saved.collection.sha256});
 assert.equal(inventory.objectCount,12);assert.equal(inventory.deletionAuthority,false);assert.equal(inventory.providers[0].objectCount,6);assert.equal(inventory.providers[1].objectCount,4);
 const actual=new Map([...f.a.objects,...f.b.objects,...f.aggregate.objects]),pins=[...inventory.aggregateObjects,...inventory.providers.flatMap(row=>row.objects)];
 assert.deepEqual(pins.map(pin=>pin.key).sort(),[...actual.keys()].sort());for(const pin of pins){assert.equal(pin.bytes,actual.get(pin.key).length);assert.equal(pin.sha256,hash(actual.get(pin.key)));}
});
test('missing/not-collected provider and wrong source count cannot seal a complete aggregate',async()=>{
 for(const mode of ['missing','status','count']){const f=await fixture(),open=f.openProviderSource;
  if(mode==='missing')f.references=f.references.slice(0,1);
  else f.openProviderSource=async input=>{const saved=await open(input);if(input.sourceId===ids[1]){if(mode==='status')saved.providers[1].status='not_collected';else saved.sourceCount++;}return saved;};
  await assert.rejects(assembleCompleteGeorgiaSavedSource(f),/provider/);assert.equal(f.aggregate.objects.has(f.aggregate.root+'collection.json'),false);
 }
});
test('foreign roots, duplicated provider roots, malformed identities and changing immutable raw fail before trusted rows',async()=>{
 const f=await fixture();for(const ref of [{...f.references[0],sourceRoot:f.references[1].sourceRoot},{...f.references[0],identity:{...f.references[0].identity,runId:'0'}},
  {...f.references[0],sourceId:'green'},{...f.references[0],extra:true}])assert.throws(()=>validateGeorgiaProviderReference(ref),/provider|identity/);
 const saved=await assembleCompleteGeorgiaSavedSource(f),opened=await openCompleteGeorgiaSavedSource({...f,expectedCollectionSha256:saved.collection.sha256});
 f.a.objects.set(f.a.root+'raw/autopapa-list/1.bin',Buffer.from('changed'));
 await assert.rejects(opened.pages.next(),/object_changed/);await assert.rejects(openCompleteGeorgiaSavedSource({...f,expectedCollectionSha256:saved.collection.sha256}),/raw_changed/);
});
test('a provider cannot use aggregate open to read a sibling or a private state key',async()=>{
 for(const tail of ['../../accepted.json','raw/myauto-list/1.bin']){const f=await fixture();f.openProviderSource=async input=>input.storage.read(input.storage.root+tail);
  await assert.rejects(assembleCompleteGeorgiaSavedSource(f),/provider_key/);assert.equal(f.aggregate.objects.has(f.aggregate.root+'collection.json'),false);
 }
});
test('a resealed aggregate cannot change provider counts or observed dates independently of its actual source archives',async()=>{
 const f=await fixture(),saved=await assembleCompleteGeorgiaSavedSource(f),key=f.aggregate.root+'collection.json',value=JSON.parse(f.aggregate.objects.get(key));value.sourceCount++;
 const bytes=json(value);f.aggregate.objects.set(key,bytes);await assert.rejects(openCompleteGeorgiaSavedSource({...f,expectedCollectionSha256:hash(bytes)}),/provider_reconciliation/);
});
test('unified captures bind two real child roots to one native owner with no forged runs or physical object collisions',async()=>{
 const aggregate=memory(owner(964)),stores=new Map();let requests=0;
 const createProviderStorage=async({sourceId,identity,sourceRoot})=>{assert.deepEqual(identity,aggregate.identity);const f=memory(identity,sourceId);assert.equal(f.root,sourceRoot);stores.set(sourceId,f);return f.storage;};
 const collectProviderSource=async({sourceId,identity,storage,request})=>{await request('synthetic-fixed-source-request',{});const f=stores.get(sourceId),ref=seedSyntheticProvider(f,sourceId,[rawRow(sourceId,'730001',2015,100)]);
  return openSyntheticProvider({sourceId,identity,storage,expectedCollectionSha256:ref.collectionSha256});};
 const saved=await collectCompleteGeorgiaSavedSource({identity:aggregate.identity,storage:aggregate.storage,createProviderStorage,collectProviderSource,
  openProviderSource:openSyntheticProvider,request:async(sourceId,url)=>{assert.ok(ids.includes(sourceId));assert.equal(url,'synthetic-fixed-source-request');requests++;},assertAuthority:async()=>true,now:assemblyNow});
 assert.equal(requests,2);assert.equal(saved.sourceCount,2);assert.equal(saved.marketCoverageComplete,true);assert.ok(saved.providerReferences.every(ref=>same(ref.identity,aggregate.identity)));
 for(const [index,ref]of saved.providerReferences.entries())assert.equal(ref.sourceRoot,aggregate.root+'providers/'+ids[index]+'/');assert.equal(aggregate.objects.size,2);
});
test('real v2 AutoPapa retry archive composes with a separate verified provider in one owner and inventories every failed attempt',async()=>{
 const aggregate=memory(owner(965)),stores=new Map();let requests=0,tick=Date.parse('2026-12-05T18:00:00.000Z');
 const createProviderStorage=async({sourceId,identity,sourceRoot})=>{const f=memory(identity,sourceId);assert.equal(f.root,sourceRoot);stores.set(sourceId,f);return f.storage;};
 const collectProviderSource=async input=>{
  if(input.sourceId===ids[0])return collectAutoPapaProviderSource(input);
  const f=stores.get(input.sourceId),ref=seedSyntheticProvider(f,input.sourceId,[rawRow(input.sourceId,'730001',2015,100)],{observedAt:'2026-12-05T18:00:00.000Z'});
  return openSyntheticProvider({...input,expectedCollectionSha256:ref.collectionSha256});
 };
 const openProviderSource=input=>input.sourceId===ids[0]?openAutoPapaProviderSource(input):openSyntheticProvider(input);
 const saved=await collectCompleteGeorgiaSavedSource({identity:aggregate.identity,storage:aggregate.storage,createProviderStorage,collectProviderSource,openProviderSource,
  request:async(sourceId,url)=>{assert.equal(sourceId,ids[0]);assert.equal(url,autoPapaSourceUrl(1));requests++;
   return new Response(requests===1?'temporary source problem':autoPapaHtml({last:1}),{status:requests===1?503:200,headers:{'content-type':'text/html'}});},
  assertAuthority:async()=>true,now:()=>new Date(tick++).toISOString(),pause:async ms=>{tick+=ms;}});
 const args={identity:aggregate.identity,storage:aggregate.storage,expectedCollectionSha256:saved.collection.sha256,openProviderSource,
  openProviderStorage:async ref=>stores.get(ref.sourceId).storage};
 const normalized=await openCompleteGeorgiaNormalizedSource({...args,baseline:null}),rows=[];for await(const row of normalized.rows)rows.push(row);
 assert.equal(rows.length,2);const auto=rows.find(row=>row.sourceId===ids[0]);assert.equal(auto.rawRef.pageNumber,2);
 assert.equal(auto.rawRef.providerSourceRoot,aggregate.root+'providers/'+ids[0]+'/');assert.equal(auto.rawRef.collectionSha256,saved.collection.sha256);
 const inventory=await enumerateCompleteGeorgiaSourceObjects(args);assert.equal(inventory.objectCount,12);assert.equal(inventory.providers[0].objectCount,6);
 assert.ok(inventory.providers[0].objects.some(pin=>pin.key.endsWith('/raw/autopapa-list/1.bin')));
 assert.equal(saved.providers[0].paginationProof.pageCount,1);assert.equal(saved.providers[0].paginationProof.requestCount,2);assert.equal(requests,2);
});

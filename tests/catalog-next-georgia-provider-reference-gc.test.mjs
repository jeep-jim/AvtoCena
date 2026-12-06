import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {georgiaEntryFixture} from './helpers/georgia-entry-fixture.mjs';
import {preservingFixture} from './helpers/georgia-preserving-source-fixture.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {myAutoJson} from './helpers/georgia-myauto-source-fixture.mjs';
import {parserSourceRoot,parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {collectCompleteGeorgiaSavedSource} from '../scripts/catalog-next/georgia-complete-source.mjs';
import {collectAutoPapaProviderSource} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {assembleGeorgiaProviderPreservingSource,openGeorgiaProviderPreservingSource,
 openGeorgiaProviderPreservingPreparationSource,enumerateGeorgiaProviderPreservingOwnedRetirementObjects}
 from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {georgiaSavedSourceInventory} from '../scripts/catalog-next/georgia-source-inventory.mjs';
import {createGeorgiaProviderReferenceGuard} from '../scripts/catalog-next/georgia-protected-source-references.mjs';
import {parserMarketRetentionModel} from '../scripts/catalog-next/parser-market-retention.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const owner=runId=>({runId:String(runId),attempt:'1',revision:'a'.repeat(40)});
const AUTO='autopapa_georgia_open';
function scoped(storage,root){return {root,assertPrivateBucket:()=>storage.assertPrivateBucket(),
 read:async key=>{assert.ok(key.startsWith(root));return (await storage.read(key)).data;},
 create:async(key,...args)=>{assert.ok(key.startsWith(root));return storage.write(key,...args);}};}
const snapshot=f=>new Map([...f.objects].map(([key,row])=>[key,{data:Buffer.from(row.data),etag:row.etag}]));
const preserved=(f,before,prefixes)=>{
 for(const [key,row]of before)if(prefixes.some(root=>key.startsWith(root)))assert.deepEqual(f.objects.get(key),row,key);
};
const protection=(...refs)=>({generationIds:refs.map(ref=>ref.generationId),references:refs,
 sourceRoots:[...new Set(refs.map(ref=>ref.sourceRoot))]});

/** Real provider collectors, aggregate seals, private generation writer,
 * accepted-state CAS, native retention entry and physical GC. Only external
 * HTTP bytes/REG storage/host effects are explicit offline fixtures. */
async function fixture(t,{position='current',mutate,ownProvider=false}={}){
 const f=await georgiaEntryFixture(t,{retention:true,generations:0,bootstrap:false});
 let requests=0,tick=Date.parse('2026-12-06T06:00:00.000Z');
 const full=async(run,sourceRun=run)=>{
  const identity=owner(sourceRun),root=parserSourceRoot('georgia',identity);
  const source=await collectCompleteGeorgiaSavedSource({identity,storage:scoped(f.storage,root),
   createProviderStorage:async({sourceRoot})=>scoped(f.storage,sourceRoot),assertAuthority:async()=>true,
   now:()=>new Date(tick++).toISOString(),pause:async ms=>{tick+=ms;},request:async sourceId=>{
    requests++;return new Response(sourceId===AUTO?autoPapaHtml({last:1}):myAutoJson({total:1}),
     {headers:{'content-type':sourceId===AUTO?'text/html':'application/json'}});
   }});
  return {...await f.archive({owner:owner(run),source}),source};
 };
 const A=await full(401,301),C=await full(403,303),baseline=await preservingFixture({retained:true});
 const identity=owner(302);let autoPapaReference=A.source.providerReferences[0];
 if(ownProvider){
  const sourceRoot=parserProviderSourceRoot('georgia',identity,AUTO);
  const saved=await collectAutoPapaProviderSource({identity,storage:scoped(f.storage,sourceRoot),assertAuthority:async()=>true,
   now:()=>new Date(tick++).toISOString(),pause:async ms=>{tick+=ms;},request:async()=>{
    requests++;return new Response(autoPapaHtml({last:1}),{headers:{'content-type':'text/html'}});
   }});
  autoPapaReference={sourceId:AUTO,identity,sourceRoot,collectionSha256:saved.collection.sha256};
 }
 const source=await assembleGeorgiaProviderPreservingSource({identity,
  storage:scoped(f.storage,parserSourceRoot('georgia',identity)),autoPapaReference,
  openProviderStorage:async ref=>scoped(f.storage,ref.sourceRoot),retainedCapture:baseline.baseline,
  assertAuthority:async()=>true,now:()=> '2026-12-06T06:01:00.000Z'});
 const B={...await f.archive({owner:owner(402),source}),source};
 if(mutate)await mutate(f,{A,B,C});
 await f.seedReference(A.reference);
 if(position==='current'){await f.seedReference(C.reference);await f.seedReference(B.reference);}
 else{await f.seedReference(B.reference);await f.seedReference(C.reference);}
 f.events.length=0;
 const run=overrides=>f.retention.runGeorgiaNativeRetention({root:f.root,environment:f.environment,...f.deps,
  readSourceInventory:georgiaSavedSourceInventory,...overrides});
 return {...f,A,B,C,full,run,requests:()=>requests};
}

function replaceReceipt(f,archive,change){
 const receipt=structuredClone(archive.receipt);change(receipt);
 const bytes=Buffer.from(JSON.stringify(receipt));f.objects.set(f.model.generationRoot(archive.reference)+'complete.json',
  {data:bytes,etag:'"changed-receipt"'});archive.receipt=receipt;archive.reference={...archive.reference,receiptSha256:hash(bytes)};
}
function replaceSource(f,archive,change){
 const source=structuredClone(archive.manifest.source);change(source);const bytes=Buffer.from(JSON.stringify(source));
 replaceReceipt(f,archive,receipt=>{
  const file=receipt.files.find(file=>file.name==='SOURCE.json'),sha256=hash(bytes);
  const part={key:receipt.root+'/files/SOURCE.json/0-'+sha256,bytes:bytes.length,sha256,encoding:'identity',rawBytes:bytes.length,rawSha256:sha256};
  f.objects.set(part.key,{data:bytes,etag:'"changed-source"'});Object.assign(file,{bytes:bytes.length,sha256,parts:[part]});
  receipt.binding.sourceDescriptorSha256=sha256;receipt.totalBytes=receipt.files.reduce((sum,file)=>sum+file.bytes,0);
  receipt.storedBytes=receipt.files.reduce((sum,file)=>sum+file.parts.reduce((n,part)=>n+part.bytes,0),0);
 });
}

for(const position of ['current','rollback'])test(`full A → preserving B (${position}) → native GC(A) retains the entire producing task`,async t=>{
 const f=await fixture(t,{position}),before=snapshot(f),accepted=(await f.state.read('accepted')).sha256,intent=(await f.state.read('intent')).sha256;
 assert.equal(f.B.source.providerReferences[0].sourceRoot,parserProviderSourceRoot('georgia',f.A.source.identity,AUTO));
 assert.equal(f.B.source.captureComplete,false);assert.equal(f.B.source.marketCoverageComplete,false);
 const requests=f.requests(),result=await f.run();
 assert.equal(result.completed,false);assert.equal(result.status,'needs_reconciliation');
 assert.equal(result.errorCode,'parser_gc_provider_source_referenced');assert.equal(result.pending,1);
 assert.equal(result.completionReceiptsWritten??0,0);assert.equal(f.deleted.length,0);assert.equal(f.retired.size,0);
 assert.equal(f.requests(),requests);assert.equal(result.providerRequests+result.applicationBuilds,0);
 assert.equal((await f.state.read('accepted')).sha256,accepted);assert.equal((await f.state.read('intent')).sha256,intent);
 preserved(f,before,[f.model.generationRoot(f.A.reference),f.A.reference.sourceRoot,f.model.generationRoot(f.B.reference),f.B.reference.sourceRoot]);
 assert.equal(f.events.some(row=>row.kind==='write'&&/\/gc\/(?:plans|source-inventories|completions)\//.test(row.key)),false);
 const queue=JSON.parse(f.objects.get(f.model.root+'gc/queue.json').data);assert.deepEqual(queue.items.map(row=>row.reference.generationId),[f.A.reference.generationId]);
 assert.equal(result.leaseReleased,true);
});

test('prepared and known reader references protect cross-owner providers; unresolved reader IDs fail closed',async t=>{
 const f=await fixture(t),calls=[],retention=parserMarketRetentionModel('georgia');
 for(const kind of ['prepared','known_reader','unknown_reader']){
  const accepted={value:{current:f.C.reference,rollback:null}};
  const state=retention.protectedReferences({accepted,
   intent:kind==='prepared'?{value:{status:'prepared',candidate:f.B.reference,previous:accepted}}:undefined,
   pinned:kind==='known_reader'?[f.B.reference]:kind==='unknown_reader'?['gen_georgia_999_1']:[]});
  const guard=createGeorgiaProviderReferenceGuard({storage:{...f.storage,read:async key=>{calls.push(key);return f.storage.read(key);}},
   reference:f.A.reference,assertUnreferenced:async()=>state});
  await assert.rejects(guard(),kind==='unknown_reader'?/protected_reference_unresolved/:/provider_source_referenced/);
 }
 assert.ok(calls.every(key=>/\/generation\/(?:complete\.json|files\/SOURCE\.json\/)/.test(key)));
 assert.equal(f.deleted.length,0);assert.equal(f.retired.size,0);
});

test('missing or hash-changed protected metadata never means no provider dependency',async t=>{
 for(const kind of ['receipt_missing','receipt_hash','source_missing','source_hash'])await t.test(kind,async t=>{
  const f=await fixture(t),root=f.model.generationRoot(f.B.reference),part=f.B.receipt.files.find(file=>file.name==='SOURCE.json').parts[0];
  const key=kind.startsWith('receipt')?root+'complete.json':part.key;
  if(kind.endsWith('missing'))f.objects.delete(key);else f.objects.get(key).data=Buffer.from('changed private metadata');
  const result=await f.run();assert.equal(result.completed,false);assert.match(result.errorCode,/^parser_gc_protected_(receipt|source_part)$/);
  assert.equal(f.deleted.length,0);assert.equal(f.retired.size,0);assert.equal(result.completionReceiptsWritten??0,0);
  assert.doesNotMatch(JSON.stringify(result),/changed private|catalog\/market-rebuild|generation\/files/);
 });
});

test('otherwise hash-bound metadata still rejects wrong ownership, foreign part keys, unknown schema and noncanonical provider roots',async t=>{
 const cases={
  owner:(f,B)=>replaceReceipt(f,B,r=>{r.owner={...r.owner,runId:'999'};}),
  part:(f,B)=>replaceReceipt(f,B,r=>{r.files.find(file=>file.name==='SOURCE.json').parts[0].key='catalog/market-rebuild/v1/green/runs/1/1/generation/files/SOURCE.json/0-'+'f'.repeat(64);}),
  kind:(f,B)=>replaceSource(f,B,s=>{s.kind='unknown-source-kind';}),
  provider:(f,B)=>replaceSource(f,B,s=>{s.providerReferences[0].sourceRoot=s.providerReferences[0].sourceRoot.replace('/301/','/0301/');}),
  too_large:(f,B)=>replaceReceipt(f,B,r=>{const file=r.files.find(file=>file.name==='SOURCE.json');file.bytes=2*1024**2+1;file.parts[0].rawBytes=file.bytes;
   r.totalBytes=r.files.reduce((sum,item)=>sum+item.bytes,0);}),
 };
 for(const [kind,mutate]of Object.entries(cases))await t.test(kind,async t=>{
  const f=await fixture(t,{mutate:(f,{B})=>mutate(f,B)}),result=await f.run();
  assert.equal(result.completed,false);assert.equal(f.deleted.length,0);assert.equal(f.retired.size,0);
  assert.equal(result.completionReceiptsWritten??0,0);assert.equal(result.pending,1);
 });
});

test('immutable descriptors cache by every reference binding, while authority and pins stay fresh',async t=>{
 const f=await fixture(t);let current=f.C.reference,authority=0;const reads=[];
 const guard=createGeorgiaProviderReferenceGuard({storage:{...f.storage,read:async key=>{reads.push(key);return f.storage.read(key);}},
  reference:f.A.reference,assertUnreferenced:async()=>{authority++;return protection(current);}});
 await guard();const first=reads.length;assert.equal(first,2);assert.equal(authority,2,'authority is renewed after immutable reads');
 await guard();assert.equal(reads.length,first);assert.equal(authority,3);
 current={...current,receiptSha256:'f'.repeat(64)};
 await assert.rejects(guard(),/protected_receipt/);assert.equal(reads.length,first+1,'changed binding cannot use generation-ID cache');
 const before=authority;current=f.C.reference;await assert.rejects(guard(),/protected_receipt/);assert.equal(authority,before,'failure remains latched');
});

test('fresh pins after host observation stop retirement, and fresh pins after retirement stop REG deletes',async t=>{
 for(const boundary of ['observe','retire'])await t.test(boundary,async t=>{
  const f=await georgiaEntryFixture(t,{retention:true,generations:3});let late=false,pinCalls=0;
  f.hooks.host=method=>{if(method===boundary)late=true;};
  // Initial observe happens before the first pin read; introduce the pin only
  // at the collector's second observation, after its plan has been checked.
  if(boundary==='observe'){let observations=0;f.hooks.host=method=>{if(method==='observe'&&++observations===2)late=true;};}
  f.hooks.pins=()=>{pinCalls++;return {version:1,kind:'georgia-reader-pins-v1',generations:late?['gen_georgia_999_1']:[]};};
  const result=await f.retention.runGeorgiaNativeRetention({root:f.root,environment:f.environment,...f.deps});
  assert.equal(result.completed,false);assert.equal(result.errorCode,'parser_gc_protected_reference_unresolved');
  assert.equal(f.deleted.length,0);assert.equal(f.retired.size,boundary==='retire'?1:0);assert.ok(pinCalls>2);
  assert.equal(result.completionReceiptsWritten??0,0);assert.equal(result.pending,1);
 });
});

test('queued [A,B] can retire A then only B-owned bytes; source and preparation still refuse missing A',async t=>{
 const f=await fixture(t,{position:'rollback'}),first=await f.run();assert.equal(first.errorCode,'parser_gc_provider_source_referenced');
 const D=await f.full(404,304);await f.seedReference(D.reference);
 const protectedBefore=snapshot(f),sourceRequests=f.requests();let between=false,ownedEnumeration=false;
 const result=await f.run({onProgress:async progress=>{
  if(progress.collected!==1||between)return;between=true;
  assert.equal([...f.objects.keys()].some(key=>key.startsWith(f.A.reference.sourceRoot)),false);
  const args={identity:f.B.source.sourceIdentity,storage:scoped(f.storage,f.B.reference.sourceRoot),
   expectedCollectionSha256:f.B.reference.sourceReceiptSha256,openProviderStorage:async ref=>scoped(f.storage,ref.sourceRoot)};
  await assert.rejects(openGeorgiaProviderPreservingSource(args));
  await assert.rejects(openGeorgiaProviderPreservingPreparationSource(args));
  const own=await enumerateGeorgiaProviderPreservingOwnedRetirementObjects({...args,
   expectedSourceDescriptorSha256:f.B.receipt.binding.sourceDescriptorSha256});
  assert.equal(own.ownedObjectsOnly,true);assert.equal(own.externalProviderReplay,false);assert.equal(own.captureComplete,false);
  assert.equal(own.marketCoverageComplete,false);assert.equal(own.deletionAuthority,false);
  assert.ok(own.objects.every(row=>row.key.startsWith(f.B.reference.sourceRoot)));ownedEnumeration=true;
 },readSourceInventory:async input=>{
  if(input.reference.generationId===f.B.reference.generationId)return georgiaSavedSourceInventory({...input,
   storage:{...input.storage,read:async key=>{assert.ok(key.startsWith(f.B.reference.sourceRoot),'B inventory must never read A or legacy keys');return input.storage.read(key);}}});
  return georgiaSavedSourceInventory(input);
 }});
 assert.equal(result.completed,true,result.errorCode);assert.equal(result.pending,0);assert.equal(result.collected,2);
 assert.equal(result.completionReceiptsWritten,2);assert.equal(between,true);assert.equal(ownedEnumeration,true);
 assert.equal(f.requests(),sourceRequests);assert.equal(result.providerRequests+result.applicationBuilds,0);
 for(const item of [f.A,f.B])assert.equal([...f.objects.keys()].some(key=>key.startsWith(item.reference.sourceRoot)
  ||key.startsWith(f.model.generationRoot(item.reference))),false);
 assert.ok(f.deleted.every(key=>[f.A,f.B].some(item=>key.startsWith(item.reference.sourceRoot)||key.startsWith(f.model.generationRoot(item.reference)))));
 preserved(f,protectedBefore,[f.C.reference.sourceRoot,f.model.generationRoot(f.C.reference),D.reference.sourceRoot,f.model.generationRoot(D.reference)]);
 assert.equal(result.leaseReleased,true);
});

test('owned retirement enumeration after A removal still requires exact descriptor, collection, own receipts, raw and dates',async t=>{
 for(const kind of ['descriptor_missing','descriptor_changed','collection_changed','own_raw','own_receipt','receipt_date','foreign_key'])await t.test(kind,async t=>{
  const f=await fixture(t);
  for(const key of f.objects.keys())if(key.startsWith(f.A.reference.sourceRoot))f.objects.delete(key);
  const root=f.B.reference.sourceRoot,collectionKey=root+'collection.json',collection=JSON.parse(f.objects.get(collectionKey).data);
  const spec=collection.retainedObjects[0],args={identity:f.B.source.sourceIdentity,storage:scoped(f.storage,root),
   expectedCollectionSha256:f.B.reference.sourceReceiptSha256,expectedSourceDescriptorSha256:f.B.receipt.binding.sourceDescriptorSha256};
  const errors={descriptor_missing:/retirement_descriptor_pin/,descriptor_changed:/retirement_descriptor/,
   collection_changed:/collection_hash/,own_raw:/object_changed/,own_receipt:/object_changed/,
   receipt_date:/retained_receipt/,foreign_key:/retained_pin/};
  if(kind==='descriptor_missing')delete args.expectedSourceDescriptorSha256;
  if(kind==='descriptor_changed')args.expectedSourceDescriptorSha256='f'.repeat(64);
  if(kind==='collection_changed')f.objects.get(collectionKey).data=Buffer.from('changed collection');
  if(kind==='own_raw')f.objects.get(spec.raw.key).data=Buffer.from('changed own raw');
  if(kind==='own_receipt')f.objects.get(spec.receipt.key).data=Buffer.from('changed own receipt');
  if(kind==='receipt_date'||kind==='foreign_key'){
   if(kind==='receipt_date'){
    const receipt=JSON.parse(f.objects.get(spec.receipt.key).data);receipt.originalObservedAt='2026-12-06T06:00:01.000Z';
    const bytes=Buffer.from(JSON.stringify(receipt)+'\n');f.objects.set(spec.receipt.key,{data:bytes,etag:'"changed-date"'});
    spec.receipt.bytes=bytes.length;spec.receipt.sha256=hash(bytes);
   }else spec.raw.key=f.A.reference.sourceRoot+'raw/retained-myauto/1.bin';
   const bytes=Buffer.from(JSON.stringify(collection)+'\n');f.objects.set(collectionKey,{data:bytes,etag:'"changed-collection"'});
   args.expectedCollectionSha256=hash(bytes);
  }
  await assert.rejects(enumerateGeorgiaProviderPreservingOwnedRetirementObjects(args),errors[kind]);
  assert.equal(f.deleted.length,0);assert.equal(f.retired.size,0);
 });
});

test('a regular same-owner preserving cycle retires its fully verified provider subtree and rejects an incomplete own inventory',async t=>{
 for(const kind of ['complete','missing_raw','changed_receipt','unrecorded_object'])await t.test(kind,async t=>{
  const f=await fixture(t,{position:'rollback',ownProvider:true});
  const first=await f.run();assert.equal(first.completed,true,first.errorCode);
  const D=await f.full(404,304);await f.seedReference(D.reference);
  const root=f.B.reference.sourceRoot,provider=f.B.source.providerReferences[0].sourceRoot;
  assert.equal(provider,parserProviderSourceRoot('georgia',f.B.source.sourceIdentity,AUTO));
  const inventory=await georgiaSavedSourceInventory({storage:f.storage,source:f.B.source,reference:f.B.reference});
  assert.deepEqual(inventory.retainedExternalProviderRoots,[]);
  assert.deepEqual(inventory.objects.map(row=>row.key).sort(),[...f.objects.keys()].filter(key=>key.startsWith(root)).sort());
  if(kind==='missing_raw')f.objects.delete(provider+'raw/autopapa-list/1.bin');
  if(kind==='changed_receipt')f.objects.get(provider+'response-receipts/autopapa-list/1.json').data=Buffer.from('changed own provider receipt');
  if(kind==='unrecorded_object')f.objects.set(provider+'raw/autopapa-list/2.bin',{data:Buffer.from('unrecorded'),etag:'"extra"'});
  const before=f.deleted.length,requests=f.requests(),result=await f.run();assert.equal(f.requests(),requests);
  if(kind==='complete'){
   assert.equal(result.completed,true,result.errorCode);assert.equal(result.pending,0);assert.equal(result.completionReceiptsWritten,1);
   assert.equal([...f.objects.keys()].some(key=>key.startsWith(root)),false);
   assert.ok(f.deleted.slice(before).includes(provider+'raw/autopapa-list/1.bin'));
   assert.ok(f.deleted.slice(before).includes(provider+'response-receipts/autopapa-list/1.json'));
   assert.ok(f.deleted.slice(before).every(key=>key.startsWith(root)||key.startsWith(f.model.generationRoot(f.B.reference))));
  }else{
   assert.equal(result.completed,false);assert.equal(result.pending,1);assert.equal(result.completionReceiptsWritten??0,0);
   assert.equal(f.deleted.length,before);assert.equal(f.retired.has(f.B.reference.generationId),false);
   if(kind==='unrecorded_object')assert.equal(result.errorCode,'parser_gc_source_inventory_listing');
  }
 });
});

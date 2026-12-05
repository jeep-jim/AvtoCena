import test from 'node:test';
import assert from 'node:assert/strict';
import {georgiaEntryFixture,hash} from './helpers/georgia-entry-fixture.mjs';

const input=f=>({storage:f.storage,source:f.prior.manifest.source,reference:f.prior.reference});
const inventory=(f,overrides={})=>f.inventory.georgiaSavedSourceInventory({...input(f),...overrides});

test('source inventory consists only of actual verified reads across aggregate and both native child roots',async t=>{
 const f=await georgiaEntryFixture(t),read=[];
 const result=await inventory(f,{storage:{...f.storage,list:()=>assert.fail('inventory must not infer authority by listing'),
  remove:()=>assert.fail('inventory cannot delete'),write:()=>assert.fail('inventory cannot mutate'),
  read:async key=>{read.push(key);return f.storage.read(key);}}});
 assert.equal(result.captureComplete,true);assert.equal(result.marketCoverageComplete,true);assert.equal(result.sourceCount,0);
 assert.equal(result.objects.length,10);assert.equal(new Set(result.objects.map(row=>row.key)).size,10);
 assert.deepEqual(new Set(result.objects.map(row=>row.key)),new Set(read));
 assert(read.length>result.objects.length,'collection verification rereads saved objects instead of inferring keys');
 const root=f.prior.reference.sourceRoot;
 for(const provider of ['autopapa_georgia_open','myauto_georgia_list'])assert.equal(result.objects.filter(row=>row.key.startsWith(root+'providers/'+provider+'/')).length,4);
 for(const row of result.objects){const actual=f.objects.get(row.key);assert.equal(row.etag,actual.etag);assert.equal(row.bytes,actual.data.length);assert.equal(row.sha256,hash(actual.data));}
 assert.equal(f.deleted.length,0);
});

test('missing raw, altered bytes and noncanonical ETags cannot create a deletion inventory',async t=>{
 for(const mode of ['missing','bytes','etag'])await t.test(mode,async t=>{
  const f=await georgiaEntryFixture(t),key=[...f.objects.keys()].find(value=>value.startsWith(f.prior.reference.sourceRoot)&&value.endsWith('/raw/myauto-list/1.bin'));
  assert(key);const old=f.objects.get(key);
  if(mode==='missing')f.objects.delete(key);
  else if(mode==='bytes')f.objects.set(key,{...old,data:Buffer.from('{"synthetic":true,"items":["not-observed"]}\n')});
  else f.objects.set(key,{...old,etag:'unquoted'});
  await assert.rejects(inventory(f));assert.equal(f.deleted.length,0);
 });
});

test('an object whose ETag changes between verified reads stops the inventory even when bytes are identical',async t=>{
 const f=await georgiaEntryFixture(t),key=f.prior.reference.sourceRoot+'collection.json';
 let observations=0;
 const storage={...f.storage,read:async requested=>{const row=await f.storage.read(requested);
  if(requested===key&&++observations>1)return {...row,etag:'"changed-etag"'};return row;}};
 await assert.rejects(inventory(f,{storage}),/georgia_source_inventory_changed/);assert(observations>=2);assert.equal(f.deleted.length,0);
});

test('incomplete coverage, foreign roots and mismatched collection or source clocks are rejected',async t=>{
 for(const mode of ['coverage','foreign','collection','clock','count'])await t.test(mode,async t=>{
  const f=await georgiaEntryFixture(t),source=structuredClone(f.prior.manifest.source),reference={...f.prior.reference};let reads=0;
  if(mode==='coverage')source.marketCoverageComplete=false;
  if(mode==='foreign')source.providerReferences[1].sourceRoot=source.providerReferences[1].sourceRoot.replace('/georgia/','/green/');
  if(mode==='collection')reference.sourceReceiptSha256='f'.repeat(64);
  if(mode==='clock')reference.sourceObservedAt='2025-01-01T00:00:00.000Z';
  if(mode==='count')source.sourceCount=1;
  await assert.rejects(inventory(f,{source,reference,storage:{...f.storage,read:async key=>{reads++;return f.storage.read(key);}}}),/georgia_source_inventory_/);
  if(['coverage','foreign','collection'].includes(mode))assert.equal(reads,0);
  assert.equal(f.deleted.length,0);
 });
});

test('a provider transport exception propagates rather than being treated as an absent or empty archive',async t=>{
 const f=await georgiaEntryFixture(t),key=f.initialSource.source.providerReferences[1].sourceRoot+'collection.json';
 const storage={...f.storage,read:async requested=>{if(requested===key)throw Error('bounded storage transport failure');return f.storage.read(requested);}};
 await assert.rejects(inventory(f,{storage}),/bounded storage transport failure/);assert.equal(f.deleted.length,0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readGeorgiaSourceResponses,GEORGIA_SOURCE_REPLAY_WINDOW} from '../scripts/catalog-next/georgia-source-replay.mjs';
import {collectAutoPapaProviderSource,openAutoPapaProviderSource} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';

const root='catalog/market-rebuild/v1/georgia/runs/81/1/source/providers/autopapa_georgia_open/',route='autopapa-list';
const receipt=sequence=>root+'response-receipts/'+route+'/'+sequence+'.json';
const raw=sequence=>root+'raw/'+route+'/'+sequence+'.bin';
const references=count=>Array.from({length:count},(_,index)=>({sequence:index+1,receipt:{key:receipt(index+1)}}));
const turn=()=>new Promise(resolve=>setImmediate(resolve));
async function consume(row){return [await row.read(receipt(row.reference.sequence)),await row.read(raw(row.reference.sequence))];}

test('immutable replay overlaps a bounded read window while visiting every response in original order',async()=>{
  const calls=[],order=[];let active=0,peak=0;
  const read=async name=>{calls.push(name);active++;peak=Math.max(peak,active);await turn();active--;return Buffer.from(name);};
  for await(const row of readGeorgiaSourceResponses({root,route,references:references(37),read})){
    const values=await consume(row);assert.equal(values[0].toString(),receipt(row.reference.sequence));
    assert.equal(values[1].toString(),raw(row.reference.sequence));order.push(row.reference.sequence);
  }
  assert.deepEqual(order,Array.from({length:37},(_,index)=>index+1));
  assert.equal(calls.length,74);assert.equal(new Set(calls).size,74);
  assert.equal(peak,GEORGIA_SOURCE_REPLAY_WINDOW*2);assert.equal(active,0);
});

test('completion order cannot reorder a source chain and each reader is confined to its own pair',async()=>{
  const releases=new Map();let yielded=false;
  const iterator=readGeorgiaSourceResponses({root,route,references:references(4),
    read:name=>new Promise(resolve=>releases.set(name,()=>resolve(Buffer.from(name))))});
  const first=iterator.next().then(value=>{yielded=true;return value;});await turn();
  for(let sequence=4;sequence>=2;sequence--)for(const key of [receipt(sequence),raw(sequence)])releases.get(key)();
  await turn();assert.equal(yielded,false);
  releases.get(raw(1))();releases.get(receipt(1))();const {value}=await first;
  assert.equal(value.reference.sequence,1);
  await assert.rejects(value.read(root+'collection.json'),/read_scope/);
  await consume(value);await assert.rejects(value.read(raw(1)),/read_scope/);
  const seen=[1];for await(const row of iterator){await consume(row);seen.push(row.reference.sequence);}
  assert.deepEqual(seen,[1,2,3,4]);await assert.rejects(value.read(raw(1)),/read_scope/);
});

test('foreign roots, routes or noncontinuous physical references fail before any private read',async()=>{
  for(const edit of [args=>{args.root='catalog/market-rebuild/v1/china/runs/81/1/source/';},
    args=>{args.route='myauto-list';},args=>{args.references[3].sequence=9;},
    args=>{args.references[3].receipt.key='catalog/private/state.json';}]){
    let calls=0;const args={root,route,references:references(5),read:async()=>{calls++;return null;}};edit(args);
    await assert.rejects(async()=>{for await(const row of readGeorgiaSourceResponses(args))await consume(row);},/georgia_source_replay_/);
    assert.equal(calls,0);
  }
});

test('a failed private read latches the window and settles all started work without issuing more reads',async()=>{
  let calls=0,active=0;const error=Error('private ACL rejected');
  const read=async name=>{calls++;active++;try{await turn();if(name===receipt(2))throw error;return Buffer.from(name);}finally{active--;}};
  await assert.rejects(async()=>{for await(const row of readGeorgiaSourceResponses({root,route,references:references(37),read}))await consume(row);},error);
  assert.ok(calls<=GEORGIA_SOURCE_REPLAY_WINDOW*2+2);assert.equal(active,0);
});

test('early consumer closure drains only the existing window and cannot keep fetching pages',async()=>{
  let calls=0,active=0;
  const read=async name=>{calls++;active++;await turn();active--;return Buffer.from(name);};
  const iterator=readGeorgiaSourceResponses({root,route,references:references(37),read});
  const first=await iterator.next();await consume(first.value);await iterator.return();
  assert.equal(calls,GEORGIA_SOURCE_REPLAY_WINDOW*2);assert.equal(active,0);
});

test('real provider replay preserves all hashes and two independent passes with a bounded read window',async()=>{
  const identity={runId:'81',attempt:'1',revision:'a'.repeat(40)},objects=new Map(),counts=new Map();
  let sequence=0,tick=Date.parse('2026-12-05T18:00:00.000Z'),replaying=false,active=0,peak=0;
  const storage={root,assertPrivateBucket:async()=>({verified:true}),
    read:async name=>{assert.ok(name.startsWith(root));counts.set(name,(counts.get(name)??0)+1);
      if(replaying){active++;peak=Math.max(peak,active);await turn();active--;}
      return objects.get(name)??null;},
    create:async(name,bytes,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(name),false);objects.set(name,Buffer.from(bytes));}};
  const saved=await collectAutoPapaProviderSource({identity,storage,assertAuthority:async()=>true,
    request:async()=>new Response(autoPapaHtml({page:++sequence,last:9,rows:[{id:String(100000+sequence),year:2020,price:12000}]}),
      {headers:{'content-type':'text/html'}}),now:()=>new Date(tick++).toISOString(),pause:async ms=>{tick+=ms;}});
  counts.clear();replaying=true;
  const opened=await openAutoPapaProviderSource({identity,storage,expectedCollectionSha256:saved.collection.sha256});
  assert.equal(opened.sourceCount,9);const pages=[];for await(const page of opened.pages)pages.push(page);
  assert.deepEqual(pages.map(page=>page.sourcePageNumber),[1,2,3,4,5,6,7,8,9]);
  for(let page=1;page<=9;page++){assert.equal(counts.get(receipt(page)),2);assert.equal(counts.get(raw(page)),2);}
  assert.equal(peak,8);assert.equal(active,0);assert.equal(sequence,9);
  const fresh=await openAutoPapaProviderSource({identity,storage,expectedCollectionSha256:saved.collection.sha256});
  objects.set(raw(7),Buffer.from('changed after first verified pass'));
  await assert.rejects(async()=>{for await(const _page of fresh.pages){}},/raw_changed/);
  assert.equal(active,0);
});

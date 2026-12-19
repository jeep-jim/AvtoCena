import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createFilteredDriveObservation} from '../apps/web/lib/catalog/japan-awd-filtered';
import {createJapanAwdRenewal} from '../apps/web/lib/catalog/japan-awd-renewal';
import {ajesCatalogQuery} from '../apps/web/lib/catalog/ajes-query';

const epoch='a'.repeat(64),ip='192.0.2.41';
const input={market:'japan',drive:'awd',powerTo:'160',hideSanctioned:'1'};
const query=ajesCatalogQuery(input);
function proof(at:number,weight:number){
 const instant=new Date(at).toISOString();
 return {total:weight,sourceTotal:192,pages:1,groupCount:1,
  coverageHash:'c'.repeat(64),queryHash:'d'.repeat(64),sourceObservedAt:instant,sourceCompletedAt:instant,
  bins:[{hp:150,visible:true,visiblePowered:true,clear:true,clearPowered:true,weight}]};
}
function gate(){
 let open!:()=>void;
 const promise=new Promise<void>(resolve=>{open=resolve;});
 return {promise,open};
}
test('filtered count is readable while optional persistence stalls, with the same in-flight slot',async()=>{
 const at=Date.now(),started=gate(),done=gate();
 let calls=0,scalar=192;
 const cache=createFilteredDriveObservation({now:()=>at,source:()=>scalar,
  observe:async()=>{calls++;return proof(at,60);},
  persistence:{read:async()=>null,save:async()=>{started.open();await done.promise;throw Error('storage');}}});
 const pending=cache.scheduleForList(input,epoch,{},ip,query);
 assert.ok(pending);
 const finished=cache.schedule(input,epoch,{},ip,query,true);
 assert.ok(finished);
 let settled=false;
 void finished.then(()=>{settled=true;});
 await Promise.race([started.promise,pending]);
 try{
  assert.equal(cache.get(input,epoch,query)?.total,60);
  assert.equal(cache.get({...input,powerTo:'100'},epoch,query)?.total,0);
  assert.equal(cache.get(input,'b'.repeat(64),query),null);
  assert.equal(cache.scheduleForList(input,epoch,{},ip,query),pending);
  assert.equal(cache.schedule(input,epoch,{},ip,query),finished);
  assert.equal(settled,false);
  assert.equal(calls,1);
 }finally{done.open();await finished;}
 assert.equal(cache.get(input,epoch,query)?.total,60);
 scalar=193;
 assert.equal(cache.get(input,epoch,query),null);
 assert.equal(cache.schedule(input,epoch,{},ip,query),undefined);
 assert.equal(calls,1);
});

test('a later verified restore wins over an older in-flight filtered count and retains its own renewal date',async()=>{
 let now=Date.now(),writes=0;
 const at=now,done=gate();
 const renewal=createJapanAwdRenewal({now:()=>now,timer:()=>()=>{}});
 renewal.useEpoch(epoch);
 const cache=createFilteredDriveObservation({renewal,now:()=>now,source:()=>192,
  observe:async()=>{await done.promise;return proof(at,60);},
  persistence:{read:async()=>proof(now,61),save:async()=>{writes++;}}});
 const pending=cache.schedule(input,epoch,{},ip,query);
 assert.ok(pending);
 now+=100;
 await cache.restore(input,epoch,{},query);
 assert.equal(cache.get(input,epoch,query)?.total,61);
 done.open();await pending;
 assert.equal(cache.get(input,epoch,query)?.total,61);
 assert.equal(cache.needsRenewal(input,epoch,query),false);
 assert.equal(writes,0);
});

test('two slow writes keep both slots until a write finishes, without another source call on a hit',async()=>{
 const at=Date.now(),done=gate();
 let calls=0,writes=0;
 const cache=createFilteredDriveObservation({now:()=>at,source:()=>192,
  observe:async()=>{calls++;return proof(at,60);},
  persistence:{read:async()=>null,save:async()=>{writes++;await done.promise;}}});
 const start=(yearFrom:string)=>{
  const p={...input,yearFrom};
  return cache.scheduleForList(p,epoch,{},ip,ajesCatalogQuery(p));
 };
 const first=start('2018'),second=start('2019'),queued=start('2020');
 assert.ok(first&&second&&queued);
 try{
  const read=await Promise.race([Promise.all([first,second]).then(()=>true),
   new Promise<boolean>(resolve=>setImmediate(()=>resolve(false)))]);
  assert.ok(read,'slow writes must not block foreground readers');
  assert.equal(start('2018'),first);
  assert.deepEqual([calls,writes],[2,2]);
 }finally{done.open();await queued;}
 assert.deepEqual([calls,writes],[3,3]);
});

test('a queued producer still waits for persistence when a LIST joined the same selection first',async()=>{
 const now=Date.now(),slots=gate(),last=gate();
 let writes=0,complete=false;
 const cache=createFilteredDriveObservation({now:()=>now,source:()=>192,observe:async()=>proof(now,60),
  persistence:{read:async()=>null,save:async()=>{await (++writes===3?last:slots).promise;}}});
 const params=(yearFrom:string)=>({...input,yearFrom});
 const read=(p:ReturnType<typeof params>)=>cache.scheduleForList(p,epoch,{},ip,ajesCatalogQuery(p));
 const a=read(params('2018')),b=read(params('2019')),third=params('2020');
 const list=read(third),producer=cache.schedule(third,epoch,{},ip,ajesCatalogQuery(third));
 assert.ok(a&&b&&list&&producer);
 void producer.then(()=>{complete=true;});
 try{
  await Promise.all([a,b]);
  assert.equal(writes,2);
  slots.open();
  await list;
  await new Promise<void>(resolve=>setImmediate(resolve));
  assert.equal(writes,3);
  assert.equal(complete,false);
  assert.equal(cache.get(third,epoch)?.total,60);
 }finally{slots.open();last.open();await producer;}
 assert.equal(complete,true);
});

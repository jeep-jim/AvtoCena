import {AjesUnavailable} from '../apps/web/lib/catalog/ajes-access-policy';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createNationalDriveObservation} from '../apps/web/lib/catalog/japan-awd-observation';
const epoch='b'.repeat(64),ip='192.0.2.1';
const p={market:'japan',drive:'awd',city:'Новокузнецк'};
function sample(changes:Record<string,unknown>={},fail=false){
 let calls=0,t=1789100000000,source:number|undefined;
 const runner=createNationalDriveObservation<{revision:number}>({
  normalize:fields=>({...fields}) as Record<string,string>,requestedHash:p=>String(p.city),
  source:()=>source,now:()=>t,
  async observe(e,snapshot,visitor){
   calls++;
   if(fail)throw Error('network');
   if(visitor!==ip||e!==epoch||snapshot.revision!==1)throw Error('wrong visitor/epoch');
   return {sourceObservedAt:new Date(t).toISOString(),sourceCompletedAt:new Date(t).toISOString(),
    pages:7,groupCount:14,total:217,sourceTotal:413,coverageHash:epoch,queryHash:epoch,...changes};
  }
 });
 return {runner,calls:()=>calls,advance:(dt:number)=>{t+=dt;},setSource:(n:number)=>{source=n;}};
}
test('coalesces a burst, never labels the first 24 as the countrywide total, expires from first receipt',async()=>{
 const {runner,calls,advance}=sample();
 for(let i=0;i<90;i++)runner.schedule(p,epoch,{revision:1},ip);
 assert.equal(runner.get(p,epoch),null);
 await runner.settled();
 assert.equal(calls(),1);
 assert.equal(runner.get(p,epoch)?.total,217);
 assert.equal(runner.get({...p,city:'Иркутск'},epoch)?.driveProof.requestedQueryHash,'Иркутск');
 assert.equal(runner.get(p,'c'.repeat(64)),null);
 advance(1800000);
 assert.equal(runner.get(p,epoch),null);
});
test('refresh on demand is single-flight, keeps active cursors and never extends an old proof',async()=>{
 const {runner,calls,advance}=sample();
 const visit=()=>runner.schedule(p,epoch,{revision:1},ip);
 visit();await runner.settled();
 const original=runner.get(p,epoch)!;
 advance(15*60000-1);visit();await runner.settled();
 assert.equal(calls(),1);
 advance(1);for(let i=0;i<8;i++)visit();
 assert.deepEqual(runner.get(p,epoch),original);
 await runner.settled();
 advance(899999);visit();await runner.settled();
 assert.equal(calls(),2);assert.deepEqual(runner.get(p,epoch),original);
 advance(1);const next=runner.get(p,epoch)!;
 assert.equal(next.total,217);assert.equal(Date.parse(next.observedAt)-Date.parse(original.observedAt),15*60000);
 assert.equal(runner.get(p,'a'.repeat(64)),null);
 advance(15*60000);assert.equal(runner.get(p,epoch),null);
});
test('other scopes cannot launch or consume the national observation',async()=>{
 const {runner,calls,setSource}=sample();
 const others=[{stock:'green'},{market:'korea'},{make:'Honda'},{model:'Fit'},{drive:'fwd'},{yearFrom:2024},{powerTo:160},{hideSanctioned:1}];
 for(const f of others)runner.schedule({...p,...f},epoch,{revision:1},ip);
 runner.schedule(p,epoch,{revision:1},'');
 await runner.settled();
 assert.equal(calls(),0);
 runner.schedule(p,epoch,{revision:1},ip);
 await runner.settled();
 for(const f of others)assert.equal(runner.get({...p,...f},epoch),null);
 setSource(414);assert.equal(runner.get(p,epoch),null);
 setSource(413);assert.equal(runner.get(p,epoch),null);
});
test('an independent population mismatch cannot trigger a new scan on every LIST',async()=>{
 const {runner,calls,advance,setSource}=sample();
 runner.schedule(p,epoch,{revision:1},ip);await runner.settled();
 setSource(414);
 for(let i=0;i<12;i++){runner.schedule(p,epoch,{revision:1},ip);await runner.settled();}
 assert.equal(runner.get(p,epoch),null);assert.equal(calls(),1);
 advance(300000);setSource(413);
 runner.schedule(p,epoch,{revision:1},ip);await runner.settled();
 assert.equal(runner.get(p,epoch)?.total,217);assert.equal(calls(),2);
});
test('failed and malformed observations cannot publish or create an immediate retry loop',async()=>{
 for(const patch of [{pages:97},{sourceTotal:216},{coverageHash:undefined},{sourceObservedAt:new Date(0).toISOString()},
  {groupCount:0},{sourceCompletedAt:'bad'},null]){
  const {runner,calls,advance}=sample(patch||{},!patch);
  runner.schedule(p,epoch,{revision:1},ip);await runner.settled();
  assert.equal(runner.get(p,epoch),null);
  runner.schedule(p,epoch,{revision:1},ip);await runner.settled();
  assert.equal(calls(),1);advance(300000);
  runner.schedule(p,epoch,{revision:1},ip);await runner.settled();assert.equal(calls(),2);
 }
});

import {handoffAwdUpdate,readAwdUpdate} from '../apps/web/lib/catalog/japan-awd-delivery';
test('late updates have unguessable separate tickets, never leak internal evidence or adopt expired data',async()=>{
 const summary={total:217,upperBound:false,stale:false,observedAt:new Date().toISOString()};
 const navigation={total:217,pageCount:10,cursors:{'10':'opaque'}};
 const expected={summary,navigation};
 let finish!:(v:typeof expected)=>void;
 const future=new Promise<typeof expected>(done=>{finish=done;});
 const {stream,ticket}=handoffAwdUpdate(future,1);
 assert.match(ticket,/^[0-9a-f]{32}$/);
 assert.equal(readAwdUpdate(ticket),undefined);
 assert.equal(await stream,null);
 assert.equal(readAwdUpdate(ticket),undefined);
 const privateUpdate={summary:{...summary,driveProof:'secret'},navigation:{...navigation,privateHash:'secret'},rows:['secret']};
 finish(privateUpdate);
 await future;
 assert.deepEqual(readAwdUpdate(ticket),expected);
 assert.equal(readAwdUpdate(ticket+'1'),null);
 const other=handoffAwdUpdate(Promise.resolve(expected));
 assert.notEqual(other.ticket,ticket);
 assert.deepEqual(await other.stream,expected);
 for(const patch of [{upperBound:true},{total:-1},{stale:true},{observedAt:new Date(Date.now()-1800000).toISOString()}]){
  const invalid=handoffAwdUpdate(Promise.resolve({summary:{...summary,...patch}}));
  assert.equal(await invalid.stream,null);
  assert.equal(readAwdUpdate(invalid.ticket),null);
 }
 const rejected=handoffAwdUpdate(Promise.reject(new Error('unavailable')));
 assert.equal(await rejected.stream,null);
 assert.equal(readAwdUpdate(rejected.ticket),null);
});
test('one visitor refusal does not start a national cooldown or retry automatically',async()=>{
 const seen:string[]=[];
 const cache=createNationalDriveObservation<null>({
  normalize:fields=>({...fields}) as Record<string,string>,requestedHash:()=>epoch,source:()=>undefined,
  async observe(e,s,visitor){
   seen.push(visitor);
   if(visitor===ip)throw new AjesUnavailable('visitor_restricted');
   const time=new Date().toISOString();
   return {sourceObservedAt:time,sourceCompletedAt:time,pages:7,groupCount:14,total:217,sourceTotal:413,coverageHash:epoch,queryHash:epoch};
  }
 });
 cache.schedule(p,epoch,null,ip);await cache.settled();
 assert.deepEqual(seen,[ip]);assert.equal(cache.get(p,epoch),null);
 cache.schedule(p,epoch,null,'192.0.2.77');await cache.settled();
 assert.deepEqual(seen,[ip,'192.0.2.77']);assert.equal(cache.get(p,epoch)?.total,217);
});

test('a ready count survives background polling delays only until its original evidence expires',async t=>{
 const started=Date.parse('2026-12-14T02:00:00Z');
 let clock=started;
 t.mock.method(Date,'now',()=>clock);
 const observedAt=new Date(started-10*60_000).toISOString();
 const expected={summary:{total:217,upperBound:false,stale:false,observedAt}};
 const update=handoffAwdUpdate(Promise.resolve(expected));
 assert.deepEqual(await update.stream,expected);
 clock+=2*60_000+1;
 assert.deepEqual(readAwdUpdate(update.ticket),expected);
 clock=started+20*60_000-1;
 assert.deepEqual(readAwdUpdate(update.ticket),expected);
 clock++;
 assert.equal(readAwdUpdate(update.ticket),null);
});

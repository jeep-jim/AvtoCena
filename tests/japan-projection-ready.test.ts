import test from 'node:test';
import assert from 'node:assert/strict';
import {trackJapanProjection,waitForJapanProjection} from '../apps/web/lib/catalog/japan-projection-ready';

const epoch='a'.repeat(64),other='b'.repeat(64),query='c'.repeat(64);
function task(){
 let resolve!:(value:unknown)=>void,reject!:(reason:unknown)=>void;
 const promise=new Promise<unknown>((yes,no)=>{resolve=yes;reject=no;});
 return {promise,resolve,reject};
}

test('a derived miss can observe LIST completion without accepting any payload',async t=>{
 t.mock.timers.enable({apis:['Date','setTimeout'],now:10_000});
 const start=Date.now(),work=task();
 assert.equal(waitForJapanProjection(epoch,query,start),undefined);
 trackJapanProjection(epoch,query,work.promise);
 t.mock.timers.tick(350);
 const wait=waitForJapanProjection(epoch,query,Date.now());
 const second=waitForJapanProjection(epoch,query,Date.now());
 assert.ok(wait);assert.ok(second);
 assert.equal(waitForJapanProjection(other,query,start),undefined);
 assert.equal(waitForJapanProjection(epoch,other,start),undefined);
 t.mock.timers.tick(350);
 work.resolve({total:123,upperBound:true});
 assert.deepEqual(await Promise.all([wait,second]),[undefined,undefined]);
 assert.equal(Date.now()-start,700);
 assert.equal(waitForJapanProjection(epoch,query,start),undefined);
});

test('a superseded observation cannot wake the current reader, refusal forwards no data',async t=>{
 t.mock.timers.enable({apis:['Date','setTimeout'],now:20_000});
 const first=task(),next=task();
 trackJapanProjection(epoch,query,first.promise);
 let done=false;
 const wait=waitForJapanProjection(epoch,query,Date.now());
 assert.ok(wait);void wait.then(()=>{done=true;});
 trackJapanProjection(epoch,query,next.promise);
 first.resolve(null);
 await Promise.resolve();await Promise.resolve();
 assert.equal(done,false);
 next.reject(Error('denied'));
 assert.equal(await wait,undefined);assert.equal(done,true);
 assert.equal(waitForJapanProjection(epoch,query,Date.now()),undefined);
});

test('bounded by both COUNT start and LIST age, without expiring or aborting LIST',async t=>{
 t.mock.timers.enable({apis:['Date','setTimeout'],now:30_000});
 const start=Date.now(),work=task();
 t.mock.timers.tick(400);
 trackJapanProjection(epoch,query,work.promise);
 t.mock.timers.tick(500);
 const wait=waitForJapanProjection(epoch,query,start);
 assert.ok(wait);
 let done=false;void wait.then(()=>{done=true;});
 t.mock.timers.tick(299);await Promise.resolve();assert.equal(done,false);
 t.mock.timers.tick(1);await wait;assert.equal(done,true);
 assert.equal(waitForJapanProjection(epoch,query,start),undefined);
 t.mock.timers.tick(400);
 assert.equal(waitForJapanProjection(epoch,query,Date.now()),undefined);
 work.resolve(null);
});

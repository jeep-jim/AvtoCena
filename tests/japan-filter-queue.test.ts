import './helpers/server-only-hook.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFilteredDriveObservation} from '../apps/web/lib/catalog/japan-awd-filtered';
import {ajesCatalogQuery} from '../apps/web/lib/catalog/ajes-query';

test('Japan foreground filters wait for a free slot and stay within two concurrent groups',async()=>{
 let now=Date.now(),active=0,peak=0;
 const starts:string[]=[],finish:Array<()=>void>=[];
 const engine=createFilteredDriveObservation({
  now:()=>now,source:()=>undefined,
  async observe(_epoch,_snapshot,_ip,_query,selection){
   starts.push(String(selection.make));peak=Math.max(peak,++active);
   await new Promise<void>(resolve=>finish.push(resolve));active--;return null;
  }
 });
 const run=(make:string,automatic=false)=>{
  const params={market:'japan',drive:'awd',make};
  return engine.schedule(params,'1'.repeat(64),{},'127.0.0.1',ajesCatalogQuery(params),automatic);
 };
 const a=run('Toyota'),b=run('Honda'),c=run('Subaru');
 assert.ok(a&&b&&c);assert.equal(run('Subaru'),c);
 assert.equal(run('Mazda',true),undefined);
 await new Promise(resolve=>setImmediate(resolve));assert.equal(starts.length,2);
 finish.shift()!();await a;
 await new Promise(resolve=>setImmediate(resolve));assert.equal(starts.length,3);
 const abandoned=run('Nissan');assert.ok(abandoned);
 now+=11000;
 finish.splice(0).forEach(done=>done());
 await Promise.all([b,c,abandoned]);
 assert.equal(active,0);assert.equal(peak,2);assert.equal(starts.length,3);
});
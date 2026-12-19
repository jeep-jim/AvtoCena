import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {japanCountQueryKey,subscribeLateJapanCount} from '../apps/web/components/catalog/japan-count-request';
import {ajesVisibleCount} from '../apps/web/lib/catalog/ajes-count-display';

test('Japan: late exact selection count after incomplete local read',async()=>{
 const original=globalThis.fetch;
 try{
  for(const [idx,params] of [{make:'Toyota'},{model:'Prius',yearFrom:'2020'},{make:'Honda',drive:'awd',powerTo:'160',hideSanctioned:'1'},{fuel:'diesel',transmission:'at'}].entries()){
   let calls=0;
   const hash=createHash('sha256').update(japanCountQueryKey(params)).digest('hex');
   globalThis.fetch=async url=>{
    const query=new URL(String(url),'https://example.com').searchParams;
    assert.equal(query.get('derivedOnly'),'1');assert.equal(query.get('countOnly'),'1');
    assert.equal(japanCountQueryKey(Object.fromEntries(query)),japanCountQueryKey(params));
    const summary=++calls===1?null:{total:idx,upperBound:false,stale:false,observedAt:new Date().toISOString()};
    return Response.json({ok:true,requestedQueryHash:hash,countSummary:summary,total:summary?.total??null,countIncomplete:!summary,items:[]});
   };
   await new Promise<void>((resolve,reject)=>{
    const timeout=setTimeout(()=>{stop?.();reject(Error('missing count'));},3000);
    const stop=subscribeLateJapanCount(params,value=>{
     clearTimeout(timeout);stop?.();
     try{assert.equal(value.total,idx);assert.equal(calls,2);resolve();}catch(e){reject(e);}
    });
   });
  }
 }finally{globalThis.fetch=original;}
});
test('Japan: no invented zeros, cross-market or price-only projection reads',()=>{
 for(const params of [{market:'china',make:'Toyota'},{stock:'green',make:'Toyota'},{make:'Toyota',budgetTo:'1000000'}])
  assert.equal(subscribeLateJapanCount(params,()=>assert.fail()),undefined);
 assert.equal(ajesVisibleCount(null,24).total,undefined);
 assert.equal(ajesVisibleCount({total:0,stale:false,upperBound:false,observedAt:new Date().toISOString()},1).total,undefined);
 assert.equal(ajesVisibleCount({total:42,stale:true,upperBound:false,observedAt:new Date().toISOString()},0).total,undefined);
});

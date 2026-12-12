import test from 'node:test';
import assert from 'node:assert/strict';
import {createAjesClient} from '../apps/web/lib/catalog/ajes-client';
import {collectAwdGroups} from '../apps/web/lib/catalog/japan-awd-engine';

test('national count is closed over the native client, with no listing or persistent source write',async()=>{
 const visitor='192.0.2.10';
 let key='',queries=0,reservations=0,writes=0;
 const track=async()=>{writes++;};
 const c=createAjesClient({
  assertEnabled:async()=>{},password:()=> 'fixture-secret',
  reserve:async(table,kind)=>{assert.equal(table,'stats');assert.equal(kind,'count');reservations++;},
  readQuery:async()=>{await track();return null;},saveQuery:track,
  fetcher:async(url,options)=>{
   queries++;
   assert.equal(options?.method,'POST');
   assert.equal(new URL(String(url)).searchParams.get('ip'),visitor);
   assert.equal(new URL(String(url)).searchParams.has('sql'),false);
   const sql=new URLSearchParams(String(options?.body)).get('sql');
   assert.ok(sql?.startsWith('select count(*)'));
   assert.doesNotMatch(sql!,/select \*/i);
   const value=(n:number,...items:(string|null)[])=>{
    const row:Record<string,unknown>={TAG0:String(n)};
    items.forEach((v,i)=>{row['TAG'+(i*2+1)]=v===null?null:Buffer.from(v).toString('hex').toUpperCase();row['TAG'+(i*2+2)]=v;});
    return row;
   };
   const rows=key==='total'?[value(289)]:key==='codes'?[value(120,'4WD'),value(22,null),value(147,'FF')]:
     key==='chassisWeight'?[value(22)]:key==='chassis'?[value(17,'HONDA','RE4'),value(5,'HONDA','RE3')]:[value(0)];
   return new Response(JSON.stringify(rows));
  }
 });
 await assert.rejects(c.readGroupedCount({table:'stats',sql:'select count(*) from stats'} as any,visitor));
 assert.equal(queries,0);
 const result=await collectAwdGroups({query:{table:'stats',drive:'awd'},
  snapshot:{calculationIndex:null,editorial:{revision:'test',entries:{}}},assertCurrent:async()=>{},
  onPart:p=>{key=p.key;},read:p=>c.readGroupedCount(p,visitor)});
 assert.equal(result?.total,137);
 assert.equal(result?.sourceTotal,289);
 assert.equal(result?.pages,queries);
 assert.equal(reservations,queries);
 assert.equal(writes,0);
});

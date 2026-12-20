import test from 'node:test';
import assert from 'node:assert/strict';
import {createAjesClient} from '../apps/web/lib/catalog/ajes-client';
import {ajesQuery} from '../apps/web/lib/catalog/ajes-query';

const ip='203.0.113.44';
const base={password:()=> 'offline-fixture',assertEnabled:async()=>{},reserve:async()=>{}};
const row={ID:'fixture-long-1',MARKA_NAME:'TOYOTA',MODEL_NAME:'MODEL 000',YEAR:'2022',
 AUCTION_TYPE:'2',STATUS:'Sold',FINISH:'500000',ENG_V:'1986',PW:'150',TIME:'P'};

test('long resolved-model AJ COUNT/LIST use bounded POST while ordinary and compact requests stay GET',async()=>{
 const exact=Array.from({length:72},(_,index)=>`MODEL ${String(index).padStart(3,'0')} ${'A'.repeat(42)}`);
 const longQuery={table:'stats' as const,resolvedModels:{exact,families:[]},page:1,pageSize:24};
 const compiled=ajesQuery(longQuery);
 const encoded=new URLSearchParams({sql:compiled.sql}).toString();
 assert.ok(Buffer.byteLength(encoded)>3072,'fixture must cross the ordinary GET boundary');

 for(const query of [longQuery,{...longQuery,aggregate:'count' as const}]){
  const expected=ajesQuery(query).sql;
  const count='aggregate' in query&&query.aggregate==='count';
  let longCalls=0;
  const longClient=createAjesClient({...base,fetcher:async(input,init)=>{
   longCalls++;
   const url=new URL(String(input));
   assert.equal(init?.method,'POST');
   assert.equal(url.searchParams.has('sql'),false,'long SQL is absent from the request target');
   assert.equal(init?.headers&&new Headers(init.headers).get('content-type'),'application/x-www-form-urlencoded;charset=UTF-8');
   const body=new URLSearchParams(String(init?.body));
   assert.equal(body.get('sql'),expected,'POST carries the identical compiled SQL');
   assert.deepEqual([...body.keys()],['sql']);
   return Response.json(count?[{total:1}]:[row]);
  }});
  const result=await longClient.read(query,ip);
  assert.equal(longCalls,1);
  assert.equal(count?result.total:result.items[0].id,count?1:row.ID);
 }

 let ordinaryCalls=0;
 const ordinaryQuery={table:'stats' as const,page:1,pageSize:24};
 const ordinarySql=ajesQuery(ordinaryQuery).sql;
 assert.ok(Buffer.byteLength(new URLSearchParams({sql:ordinarySql}).toString())>3072,'ordinary fixture remains long');
 const ordinaryClient=createAjesClient({...base,fetcher:async(input,init)=>{
  ordinaryCalls++;
  assert.equal(init?.method,undefined);
  assert.equal(init?.body,undefined);
  assert.equal(new URL(String(input)).searchParams.get('sql'),ordinarySql);
  return Response.json([row]);
 }});
 assert.equal((await ordinaryClient.read(ordinaryQuery,ip)).items[0].id,row.ID);
 assert.equal(ordinaryCalls,1);

 let shortCalls=0;
 const shortQuery={table:'stats' as const,id:row.ID};
 const shortSql=ajesQuery(shortQuery).sql;
 const shortClient=createAjesClient({...base,fetcher:async(input,init)=>{
  shortCalls++;
  const url=new URL(String(input));
  assert.equal(init?.method,undefined);
  assert.equal(init?.body,undefined);
  assert.equal(url.searchParams.get('sql'),shortSql,'compact SQL retains the established GET transport');
  return Response.json([row]);
 }});
 const shortResult=await shortClient.read(shortQuery,ip);
 assert.equal(shortCalls,1);
 assert.equal(shortResult.items[0].id,row.ID);
});

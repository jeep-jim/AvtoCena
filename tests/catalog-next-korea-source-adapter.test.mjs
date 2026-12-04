import test from 'node:test';
import assert from 'node:assert/strict';
import {createKoreaPaidSourceAdapter,assertKoreaCollectionEnabled} from '../scripts/catalog-next/korea-source-adapter.mjs';
import {KOREA_SOURCE_SCOPE_SHA256} from '../scripts/catalog-next/korea-contract.mjs';

const deadlineAt='2099-01-01T00:00:00.000Z';
const descriptor=extra=>({platform:'encar',endpoint:'offers',params:{page:1,year_from:2015,for_sale:1},scopeSha256:KOREA_SOURCE_SCOPE_SHA256,deadlineAt,...extra});
const options=extra=>({apiKey:'synthetic-test-key',sleep:async()=>{},requestDelayMs:0,assertEnabled:async()=>true,deadlineAt,...extra});

test('paid adapter requests only fixed Encar v3 offers 2015+ and returns all history/inspection/diagnosis data',async()=>{
  const payload={result:[{inner_id:'001',data:{history:{claims:[{amount:0}]},inspection:{mileage:0},diagnosis:null,unknownFutureField:'preserved'}}],meta:{page:1,next_page:null}};
  let calls=0,checks=0;
  const request=createKoreaPaidSourceAdapter(options({assertEnabled:async()=>{checks++;return true;},fetchImpl:async(input,init)=>{
    calls++;const url=new URL(input);assert.equal(url.origin,'https://api1.auto-api.com');assert.equal(url.pathname,'/api/v3/encar/offers');
    assert.equal(url.searchParams.get('year_from'),'2015');assert.equal(url.searchParams.get('for_sale'),'1');assert.equal(url.searchParams.get('page'),'1');
    assert.equal(init.redirect,'error');return new Response(JSON.stringify(payload));}}));
  assert.deepEqual(await request(descriptor()),payload);assert.equal(calls,1);assert.equal(checks,1);
});

test('provider refusal is final and never switches source identity',async()=>{
  let calls=0;const request=createKoreaPaidSourceAdapter(options({fetchImpl:async()=>{calls++;return new Response('{}',{status:403});}}));
  await assert.rejects(()=>request(descriptor()),/auto_api_http_403/);assert.equal(calls,1);
});

test('existing bounded retry rechecks the owner switch before each actual GET and keeps exact page/scope',async()=>{
  let calls=0,checks=0;const urls=[];
  const request=createKoreaPaidSourceAdapter(options({assertEnabled:async()=>{checks++;return true;},fetchImpl:async(input)=>{
    calls++;urls.push(String(input));return new Response('{}',{status:calls<3?503:200});}}));
  await request(descriptor());assert.equal(calls,3);assert.equal(checks,3);assert.equal(new Set(urls).size,1);
  let transport=0,enabled=true;
  const paused=createKoreaPaidSourceAdapter(options({assertEnabled:async()=>enabled,fetchImpl:async()=>{transport++;enabled=false;throw Error('synthetic_network');}}));
  await assert.rejects(()=>paused(descriptor()),/auto_api_transport_failed/);assert.equal(transport,1);
});

test('foreign/legacy scope and disabled controls fail before supplier I/O',async()=>{
  let calls=0;const request=createKoreaPaidSourceAdapter(options({fetchImpl:async()=>{calls++;return new Response('{}');}}));
  for(const value of [descriptor({platform:'che168'}),descriptor({endpoint:'offer'}),descriptor({params:{page:1,year_from:2014,for_sale:1}}),descriptor({params:{page:1,year_from:2015,for_sale:1,limit:1}})])await assert.rejects(()=>request(value),/request_scope/);
  assert.equal(calls,0);assert.equal(assertKoreaCollectionEnabled({markets:{korea:{enabled:true}},sources:{encar_feed:{enabled:true}}}),true);
  assert.throws(()=>assertKoreaCollectionEnabled({markets:{korea:{enabled:true}},sources:{encar_feed:{enabled:true}}},{pausedMarkets:{korea:true}}),/disabled/);
});

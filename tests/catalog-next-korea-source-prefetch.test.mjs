import test from 'node:test';
import assert from 'node:assert/strict';
import {createKoreaPrefetchedPaidSourceAdapter} from '../scripts/catalog-next/korea-source-adapter.mjs';
import {KOREA_SOURCE_SCOPE_SHA256,koreaSourceBytes,koreaSourceDigest} from '../scripts/catalog-next/korea-contract.mjs';
import {collectKoreaSource} from '../scripts/catalog-next/korea-intake.mjs';
import {START,DEADLINE,SYNTHETIC_PAGES,koreaFixture} from './fixtures/catalog-next-korea-source-fixture.mjs';

const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const rawPage=(page,next=page+1)=>({result:[{inner_id:String(page),data:{year:2015,
  history:{claims:[{amount:0}]},inspection:null,diagnosis:{value:null},futureField:'preserved'}}],
  meta:{page,next_page:next,providerExtra:'preserved'}});
function fixture(t,extra={}){
  let instant=Date.parse(START),checks=0,lastRequestCheck=0;
  const calls=[],pauses=[];
  t.mock.method(Date,'now',()=>instant);
  const assertEnabled=extra.assertEnabled??(async()=>true);
  const source=createKoreaPrefetchedPaidSourceAdapter({apiKey:'synthetic-test-key',deadlineAt:DEADLINE,
    sleep:async ms=>{pauses.push({ms,at:instant});instant+=ms;},...extra,
    assertEnabled:async()=>{checks++;return assertEnabled();},
    fetchImpl:(input,options)=>{
      const url=new URL(input),page=Number(url.searchParams.get('page'));
      assert.equal(url.origin,'https://api1.auto-api.com');assert.equal(url.pathname,'/api/v3/encar/offers');
      assert.deepEqual([...url.searchParams.keys()].sort(),['api_key','for_sale','page','year_from']);
      assert.equal(url.searchParams.get('year_from'),'2015');assert.equal(url.searchParams.get('for_sale'),'1');
      assert.equal(options.redirect,'error');assert.equal(options.headers.accept,'application/json');
      assert.equal(options.signal.aborted,false);
      assert.ok(checks>lastRequestCheck,'every actual request needs a new authority observation');lastRequestCheck=checks;
      calls.push({page,at:instant,url:String(url),signal:options.signal});
      return extra.fetchImpl(page,options);
    }});
  t.after(()=>source.close());
  return {source,calls,pauses,checks:()=>checks,advance:ms=>{instant+=ms;},
    descriptor:(page=1)=>({platform:'encar',endpoint:'offers',params:{page,year_from:2015,for_sale:1},
      scopeSha256:KOREA_SOURCE_SCOPE_SHA256,deadlineAt:extra.deadlineAt??DEADLINE})};
}
const response=value=>({ok:true,status:200,headers:new Headers(),body:null,json:async()=>value});
function delayedResponse(gate,signal,onAbort=()=>{}){
  return {ok:true,status:200,headers:new Headers(),body:null,json:()=>new Promise((resolve,reject)=>{
    const abort=()=>{onAbort();reject(signal.reason);};
    signal.addEventListener('abort',abort,{once:true});
    gate.promise.then(value=>{signal.removeEventListener('abort',abort);resolve(value);},error=>{
      signal.removeEventListener('abort',abort);reject(error);
    });
    if(signal.aborted)abort();
  })};
}
function paced(calls){
  for(let i=1;i<calls.length;i++)assert.ok(calls[i].at-calls[i-1].at>=200,'all actual starts, including retries, share >=200ms pacing');
}

test('four page slots overlap response bodies, hold out-of-order results and return unchanged raw pages sequentially',async t=>{
  const gates=new Map(),payloads=new Map();
  const f=fixture(t,{fetchImpl:(page,{signal})=>{
    if(page>4)return new Response('{}',{status:404});
    const gate=deferred();gates.set(page,gate);payloads.set(page,rawPage(page,page===4?null:page+1));
    return delayedResponse(gate,signal);
  }});
  let received=false;const first=f.source.request(f.descriptor()).then(value=>{received=true;return value;});
  await flush();assert.deepEqual(f.calls.map(row=>row.page),[1,2,3,4]);
  assert.equal(f.source.stats().activePages,4);assert.equal(f.source.stats().bufferedPages,4);
  for(const page of [4,3,2])gates.get(page).resolve(payloads.get(page));
  await flush();assert.equal(received,false);assert.equal(f.source.stats().bufferedPages,4);
  assert.equal(f.calls.length,4,'settling a future response does not refill the window');
  gates.get(1).resolve(payloads.get(1));assert.equal(await first,payloads.get(1));
  for(const page of [2,3,4])assert.equal(await f.source.request(f.descriptor(page)),payloads.get(page));
  assert.equal(f.checks(),f.calls.length);paced(f.calls);
  assert.equal(f.source.stats().peakActivePages,4);assert.equal(f.source.stats().peakBufferedPages,4);
  assert.equal(f.source.stats().activePages,0);assert.equal(f.source.stats().bufferedPages,0);
  assert.equal(f.source.stats().stopped,true);
});

test('K1 keeps exact raw bytes, sequential receipt hashes and complete-last while irrelevant future 404s are discarded',async t=>{
  const first=deferred(),f=fixture(t,{fetchImpl:(page,{signal})=>page===1?delayedResponse(first,signal):
    SYNTHETIC_PAGES[page]?response(SYNTHETIC_PAGES[page]):new Response('{}',{status:404})});
  const captured=koreaFixture(),done=collectKoreaSource(captured.options({request:f.source.request}));
  await flush();assert.deepEqual(f.calls.map(row=>row.page),[1,2,3,4]);
  first.resolve(SYNTHETIC_PAGES[1]);const result=await done;
  assert.equal(result.status,'verified_complete');assert.equal(result.pages,2);assert.equal(result.count,6);
  assert.deepEqual(captured.writes().map(row=>row.key),[captured.key('start'),captured.key('page',1),
    captured.key('receipt',1),captured.key('page',2),captured.key('receipt',2),captured.key('complete')]);
  for(const page of [1,2])assert.deepEqual(captured.objects.get(captured.key('page',page)),koreaSourceBytes(SYNTHETIC_PAGES[page]));
  assert.equal(captured.saved('receipt',2).previousReceiptSha256,koreaSourceDigest(captured.objects.get(captured.key('receipt',1))));
  assert.equal(captured.saved('complete').lastReceiptSha256,koreaSourceDigest(captured.objects.get(captured.key('receipt',2))));
  captured.assertProtected();assert.equal(f.source.stats().activePages,0);paced(f.calls);
});

test('a future malformed page is rejected only when consumed and never receives a K1 receipt or complete marker',async t=>{
  for(const [name,invalid,code] of [
    ['skipped next',rawPage(2,4),'page_sequence'],
    ['wrong page',rawPage(8,null),'page_protocol'],
  ])await t.test(name,async t=>{
    const first=deferred(),f=fixture(t,{fetchImpl:(page,{signal})=>page===1?delayedResponse(first,signal):
      page===2?response(invalid):new Response('{}',{status:404})});
    const captured=koreaFixture(),done=collectKoreaSource(captured.options({request:f.source.request}));
    const rejected=assert.rejects(done,new RegExp('korea_source_'+code));
    await flush();assert.equal(captured.objects.has(captured.key('page',1)),false);
    first.resolve(rawPage(1));await rejected;
    assert.equal(captured.objects.has(captured.key('receipt',1)),true);
    assert.equal(captured.objects.has(captured.key('page',2)),false);
    assert.equal(captured.objects.has(captured.key('complete')),false);
    assert.equal(f.source.stats().activePages,0);captured.assertProtected();
  });
});

test('transport, server and invalid-JSON retries retain exact scope, fresh authority, four attempts and shared pacing',async t=>{
  let attempts=0;
  const f=fixture(t,{fetchImpl:page=>{
    if(page!==1)return new Response('{}',{status:404});
    attempts++;
    if(attempts===1)return new Response('{}',{status:503});
    if(attempts===2)return responseWithBadJson();
    if(attempts===3)throw Error('synthetic_transport');
    return response(rawPage(1,null));
  }});
  const result=await f.source.request(f.descriptor());assert.equal(result.meta.next_page,null);
  const retried=f.calls.filter(row=>row.page===1);
  assert.equal(attempts,4);assert.equal(new Set(retried.map(row=>row.url)).size,1);
  assert.equal(f.checks(),f.calls.length);paced(f.calls);
  assert.ok(retried[1].at-retried[0].at>=1000);
  assert.ok(retried[2].at-retried[1].at>=2000);
  assert.ok(retried[3].at-retried[2].at>=4000);
  assert.equal(f.source.stats().activePages,0);
});
function responseWithBadJson(){return {...response(null),json:async()=>{throw SyntaxError('synthetic_invalid_json');}};}

test('a provider Retry-After stalls every later page start without changing the existing bounded retry policy',async t=>{
  let attempts=0;
  const f=fixture(t,{fetchImpl:page=>{
    if(page===1&&++attempts===1)return new Response('{}',{status:429,headers:{'retry-after':'45'}});
    return page===1?response(rawPage(1,null)):new Response('{}',{status:404});
  }});
  await f.source.request(f.descriptor());
  const retry=f.calls.filter(row=>row.page===1);assert.equal(retry.length,2);
  assert.ok(retry[1].at-retry[0].at>=45000);assert.equal(f.checks(),f.calls.length);paced(f.calls);
  const cooldown=f.pauses.find(row=>row.ms===45000);assert.ok(cooldown);
  for(const row of f.calls.filter(row=>row.at>cooldown.at))assert.ok(row.at>=cooldown.at+45000);
});

test('a cooldown learned during a fresh lease read requires another fresh admission after the wait',async t=>{
  const headers=deferred(),authority=deferred(),body=deferred(),sleeps=[];let checks=0;
  const f=fixture(t,{sleep:ms=>{const gate=deferred();sleeps.push({ms,gate});return gate.promise;},
    assertEnabled:async()=>{checks++;return checks===2?authority.promise:true;},
    fetchImpl:(page,{signal})=>page===1?headers.promise:delayedResponse(body,signal)});
  const rejected=assert.rejects(f.source.request(f.descriptor()),/prefetch_closed/);
  await flush();assert.equal(f.calls.length,1);assert.equal(sleeps[0].ms,200);
  f.advance(200);sleeps[0].gate.resolve();await flush();assert.equal(checks,2);
  headers.resolve(new Response('{}',{status:503}));await flush();
  assert.equal(sleeps[1].ms,1000);authority.resolve(true);await flush();
  assert.equal(f.calls.length,1);assert.equal(sleeps[2].ms,1000);
  f.advance(1000);sleeps[1].gate.resolve();sleeps[2].gate.resolve();await flush();
  assert.ok(checks>=3,'authority is checked again after the new cooldown');
  assert.equal(f.calls[1].page,2);assert.equal(f.calls[1].at,Date.parse(START)+1200);
  await f.source.close();await rejected;assert.equal(f.source.stats().activePages,0);
});

test('Retry-After beyond the remaining budget still blocks other speculative starts without cancelling an earlier terminal page',async t=>{
  const first=deferred(),f=fixture(t,{deadlineAt:new Date(Date.parse(START)+20000).toISOString(),
    fetchImpl:(page,{signal})=>page===1?delayedResponse(first,signal):
      new Response('{}',{status:429,headers:{'retry-after':'45'}})});
  const done=f.source.request(f.descriptor());await flush();
  assert.deepEqual(f.calls.map(row=>row.page),[1,2],'the refusal cannot be bypassed by other page slots');
  first.resolve(rawPage(1,null));assert.equal((await done).meta.next_page,null);
  assert.equal(f.source.stats().activePages,0);assert.equal(f.calls.length,2);
});

test('observed disable or lost lease aborts existing responses and prevents every queued attempt and retry',async t=>{
  for(const mode of ['disabled','lease'])await t.test(mode,async t=>{
    const gate=deferred(),lost=Error('korea_state_lease_lost');let checks=0,aborted=0;
    const f=fixture(t,{assertEnabled:async()=>{
      if(++checks===1)return true;if(mode==='lease')throw lost;return false;
    },fetchImpl:(_,{signal})=>delayedResponse(gate,signal,()=>aborted++)});
    await assert.rejects(f.source.request(f.descriptor()),mode==='lease'?error=>error===lost:/korea_source_disabled/);
    assert.equal(f.calls.length,1);assert.equal(checks,2);assert.equal(aborted,1);
    assert.equal(f.source.stats().activePages,0);await flush();assert.equal(f.calls.length,1);
  });
});

test('terminal page and caller close abort and drain all speculative response bodies without later provider calls',async t=>{
  const first=deferred(),other=deferred();let aborted=0;
  const f=fixture(t,{fetchImpl:(page,{signal})=>delayedResponse(page===1?first:other,signal,()=>aborted++)});
  const done=f.source.request(f.descriptor());await flush();assert.equal(f.calls.length,4);
  first.resolve(rawPage(1,null));assert.deepEqual(await done,rawPage(1,null));
  assert.equal(aborted,3);assert.equal(f.source.stats().activePages,0);assert.equal(f.source.stats().bufferedPages,0);
  await f.source.close();await f.source.close();other.resolve(rawPage(2));await flush();assert.equal(f.calls.length,4);
  await assert.rejects(f.source.request(f.descriptor(2)),/prefetch_closed/);
});

test('closing during a pending authority read never starts a late HTTP request after that read resolves',async t=>{
  const authority=deferred();let providerCalls=0;
  const f=fixture(t,{assertEnabled:()=>authority.promise,fetchImpl:()=>{providerCalls++;return response(rawPage(1));}});
  const rejected=assert.rejects(f.source.request(f.descriptor()),/prefetch_closed/);
  await flush();const closed=f.source.close();authority.resolve(true);await Promise.all([rejected,closed]);
  assert.equal(providerCalls,0);assert.equal(f.source.stats().activePages,0);
});

test('caller close cancels the real pacing timer and active body before another actual request can start',async()=>{
  const body=deferred();let calls=0;
  const deadlineAt=new Date(Date.now()+60000).toISOString();
  const source=createKoreaPrefetchedPaidSourceAdapter({apiKey:'synthetic-test-key',deadlineAt,
    assertEnabled:async()=>true,fetchImpl:(_,{signal})=>{calls++;return delayedResponse(body,signal);}});
  const rejected=assert.rejects(source.request({platform:'encar',endpoint:'offers',
    params:{page:1,year_from:2015,for_sale:1},scopeSha256:KOREA_SOURCE_SCOPE_SHA256,deadlineAt}),/prefetch_closed/);
  await flush();assert.equal(calls,1);await source.close();await rejected;
  assert.equal(calls,1);assert.equal(source.stats().activePages,0);assert.equal(source.stats().bufferedPages,0);
});

test('simultaneous consumers fail closed and drain rather than opening two independent source chains',async t=>{
  const body=deferred(),f=fixture(t,{fetchImpl:(_,{signal})=>delayedResponse(body,signal)});
  const first=assert.rejects(f.source.request(f.descriptor()),/prefetch_concurrent_consumer/);
  const second=assert.rejects(f.source.request(f.descriptor(2)),/prefetch_concurrent_consumer/);
  await Promise.all([first,second]);assert.equal(f.calls.length,0);assert.equal(f.source.stats().activePages,0);
});

test('an exhausted consumed page stops after four attempts and drains other pending pages',async t=>{
  const other=deferred();let attempts=0,aborted=0;
  const f=fixture(t,{fetchImpl:(page,{signal})=>{
    if(page===1){attempts++;return new Response('{}',{status:503});}
    return delayedResponse(other,signal,()=>aborted++);
  }});
  await assert.rejects(f.source.request(f.descriptor()),/auto_api_http_503/);
  assert.equal(attempts,4);assert.equal(aborted,3);assert.equal(f.checks(),f.calls.length);
  assert.equal(f.source.stats().activePages,0);paced(f.calls);
});

test('a speculative pacing deadline cannot cancel an earlier terminal response that still fits the budget',async t=>{
  const first=deferred();
  const f=fixture(t,{deadlineAt:new Date(Date.parse(START)+150).toISOString(),
    fetchImpl:(_,{signal})=>delayedResponse(first,signal)});
  const done=f.source.request(f.descriptor());await flush();assert.equal(f.calls.length,1);
  first.resolve(rawPage(1,null));assert.equal((await done).meta.next_page,null);
  assert.equal(f.source.stats().activePages,0);assert.equal(f.calls.length,1);
});

test('authority completing at the global deadline cannot authorize a supplier request',async t=>{
  const authority=deferred();
  const f=fixture(t,{assertEnabled:()=>authority.promise,fetchImpl:()=>{throw Error('unexpected_provider');}});
  const rejected=assert.rejects(f.source.request(f.descriptor()),/auto_api_time_budget/);
  await flush();f.advance(Date.parse(DEADLINE)-Date.parse(START));authority.resolve(true);await rejected;
  assert.equal(f.calls.length,0);assert.equal(f.source.stats().activePages,0);
});

test('resumed collection anchors its first requested page and the ready-plus-pending window stays bounded across a long source',async t=>{
  const end=4585,f=fixture(t,{fetchImpl:page=>response(rawPage(page,page===end?null:page+1))});
  for(let page=4536;page<=end;page++)assert.equal((await f.source.request(f.descriptor(page))).meta.page,page);
  assert.equal(f.calls[0].page,4536);assert.equal(f.source.stats().peakBufferedPages,4);
  assert.ok(f.source.stats().peakActivePages<=4);assert.equal(f.source.stats().bufferedPages,0);
  assert.ok(f.checks()>=f.calls.length&&f.checks()<=f.calls.length+1,'terminal cancellation may stop one admitted but not yet started page');paced(f.calls);
});

test('foreign scope, faster pacing and nonsequential consumption fail closed before an unauthorized request',async t=>{
  for(const change of [{platform:'che168'},{endpoint:'offer'},{params:{page:1,year_from:2014,for_sale:1}},
    {params:{page:1,year_from:2015,for_sale:1,limit:100}}])await t.test(JSON.stringify(change),async t=>{
    const f=fixture(t,{fetchImpl:()=>{throw Error('unexpected_provider');}});
    await assert.rejects(f.source.request({...f.descriptor(),...change}),/request_scope/);assert.equal(f.calls.length,0);
  });
  assert.throws(()=>createKoreaPrefetchedPaidSourceAdapter({apiKey:'synthetic',deadlineAt:DEADLINE,
    assertEnabled:async()=>true,fetchImpl:async()=>{},requestDelayMs:199}),/request_delay/);
  const f=fixture(t,{startPage:12,fetchImpl:()=>{throw Error('unexpected_provider');}});
  await assert.rejects(f.source.request(f.descriptor(13)),/prefetch_sequence/);assert.equal(f.calls.length,0);
});

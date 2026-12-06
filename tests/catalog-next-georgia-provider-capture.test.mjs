import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parserProviderSourceRoot,parserSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {collectAutoPapaProviderSource,openAutoPapaProviderSource} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {GEORGIA_TRANSIENT_SOURCE_POLICY} from '../scripts/catalog-next/georgia-provider-capture.mjs';
import {autoPapaSourceUrl,AUTOPAPA_HEADERS} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {openGeorgiaNormalizedSource} from '../scripts/catalog-next/georgia-normalized-source.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex'),json=value=>Buffer.from(JSON.stringify(value)+'\n');
const sourceId='autopapa_georgia_open';
function fixture(responses=[autoPapaHtml({page:1}),autoPapaHtml({page:2})]){
  const identity={runId:'981',attempt:'1',revision:'a'.repeat(40)},root=parserProviderSourceRoot('georgia',identity,sourceId);
  const objects=new Map(),events=[],requests=[],delays=[];let tick=Date.parse('2026-12-05T20:00:00.000Z'),enabled=true;
  const storage={root,assertPrivateBucket:async()=>events.push('private'),read:async key=>{events.push('read:'+key);return objects.get(key)??null;},
    create:async(key,bytes,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));events.push('create:'+key);}};
  return {identity,storage,objects,events,requests,delays,disable:()=>{enabled=false;},
    now:()=>new Date(tick++).toISOString(),pause:async ms=>{assert.ok(ms>0&&ms<=30000);delays.push(ms);tick+=ms;events.push('pause:'+ms);},
    assertAuthority:async id=>{assert.equal(id,sourceId);events.push('owner');return enabled;},
    request:async(url,options)=>{const sequence=requests.length+1,page=Number(new URL(url).searchParams.get('page'));
      assert.equal(url,autoPapaSourceUrl(page));assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');
      assert.deepEqual(options.headers,AUTOPAPA_HEADERS);if(sequence>1)assert.ok(events.includes('read:'+root+'response-receipts/autopapa-list/'+(sequence-1)+'.json'));
      requests.push({url,page,sequence,at:tick});events.push('get:'+sequence);
      const spec=typeof responses==='function'?responses({page,sequence}):responses[sequence-1];assert.notEqual(spec,undefined,'no unplanned request');
      if(spec?.throws)throw Error('private-transport-details');
      return new Response(typeof spec==='string'?spec:spec.body,{status:typeof spec==='string'?200:spec.status,headers:{'content-type':spec.contentType??'text/html'}});
    }};
}
const receipt=(f,sequence)=>JSON.parse(f.objects.get(f.storage.root+'response-receipts/autopapa-list/'+sequence+'.json'));
const reopen=(f,saved)=>openAutoPapaProviderSource({...f,expectedCollectionSha256:saved.collection.sha256});

test('real v2 child capture and saved normalization use physical provider roots with no legacy root substitution',async()=>{
  const f=fixture(),saved=await collectAutoPapaProviderSource(f);assert.equal(saved.version,2);assert.equal(saved.sourceCount,2);
  assert.equal(saved.sourceRoot,f.storage.root);assert.equal(saved.providers[1].status,'not_collected');assert.equal(saved.marketCoverageComplete,false);
  assert.equal(f.objects.size,6);assert.ok([...f.objects.keys()].every(key=>key.startsWith(f.storage.root)));
  const normalized=await openGeorgiaNormalizedSource({...f,expectedCollectionSha256:saved.collection.sha256,baseline:null,openSource:openAutoPapaProviderSource}),rows=[];
  for await(const row of normalized.rows)rows.push(row);assert.equal(rows.length,2);assert.equal(rows[0].rawRef.pageNumber,1);
  assert.equal(normalized.getCompletion().rows,2);assert.equal(f.requests.length,2);
  await assert.rejects(collectAutoPapaProviderSource({...f,storage:{...f.storage,root:parserSourceRoot('georgia',f.identity)}}),/context/);
  await assert.rejects(collectAutoPapaProviderSource(f),/capture_exists/);assert.equal(f.requests.length,2);
});
test('503 then 504 then success retains distinct bodies/receipts, waits 30/90 seconds and separates three attempts from one page',async()=>{
  const f=fixture([{status:503,body:'Service temporarily unavailable'},{status:504,body:'Gateway timeout'},autoPapaHtml({last:1})]);
  const saved=await collectAutoPapaProviderSource(f),proof=saved.providers[0].paginationProof;
  assert.deepEqual(f.requests.map(value=>value.page),[1,1,1]);assert.equal(proof.pageCount,1);assert.equal(proof.requestCount,3);assert.equal(proof.uniqueSourceIds,1);
  assert.deepEqual(f.delays,[30000,30000,30000,30000]);assert.ok(f.requests[1].at-f.requests[0].at>=30000);assert.ok(f.requests[2].at-f.requests[1].at>=90000);
  assert.deepEqual([1,2,3].map(seq=>receipt(f,seq).attemptNumber),[1,2,3]);assert.deepEqual([1,2,3].map(seq=>receipt(f,seq).sourcePageNumber),[1,1,1]);
  assert.equal(f.objects.size,8);assert.ok(f.events.indexOf('read:'+f.storage.root+'response-receipts/autopapa-list/1.json')<f.events.indexOf('pause:30000'));
  const opened=await reopen(f,saved),pages=[];for await(const page of opened.pages)pages.push(page);
  assert.equal(pages.length,1);assert.equal(pages[0].pageNumber,3);assert.equal(pages[0].sourcePageNumber,1);assert.equal(pages[0].attemptNumber,3);
  assert.equal(pages[0].rawPin.key,f.storage.root+'raw/autopapa-list/3.bin');assert.equal(f.requests.length,3);
  const normalized=await openGeorgiaNormalizedSource({...f,expectedCollectionSha256:saved.collection.sha256,baseline:null,openSource:openAutoPapaProviderSource}),rows=[];
  for await(const row of normalized.rows)rows.push(row);assert.equal(rows[0].rawRef.pageNumber,3);assert.equal(rows[0].offer.year,2015);
});
test('all bytes are read back before transient-body classification or successful HTML decoding',async()=>{
  const f=fixture([{status:502,body:'temporary source problem'},autoPapaHtml({last:1})]),native=TextDecoder.prototype.decode;let checked=0;
  TextDecoder.prototype.decode=function(bytes,...args){const value=Buffer.from(bytes);if(value.equals(Buffer.from('temporary source problem'))||value.includes(Buffer.from('<html>'))){
    checked++;assert.ok(f.events.includes('read:'+f.storage.root+'raw/autopapa-list/'+f.requests.length+'.bin'));}
    return native.call(this,bytes,...args);};
  try{await collectAutoPapaProviderSource(f);assert.equal(checked,2);}finally{TextDecoder.prototype.decode=native;}
});
test('standalone writes and GETs keep fresh guards, a boolean cannot claim guarded authority, and parsing reuses one verified remote raw readback',async()=>{
  for(const assertedCapability of [undefined,true]){
    const f=fixture(),create=f.storage.create,request=f.request;f.storage.createAuthorized=assertedCapability;f.requestAuthorized=assertedCapability;
    f.storage.create=async(...args)=>{assert.equal(f.events.at(-1),'owner');return create(...args);};
    f.request=async(...args)=>{assert.equal(f.events.at(-1),'owner');return request(...args);};
    await collectAutoPapaProviderSource(f);
    for(const page of [1,2])assert.equal(f.events.filter(event=>event==='read:'+f.storage.root+'raw/autopapa-list/'+page+'.bin').length,1);
  }
});
test('closed native request/write capabilities give exactly three fresh operation guards per ordinary page and no short-pause guards',async()=>{
  const f=fixture(),create=f.storage.create,request=f.request;
  f.storage.createAuthorized=async(...args)=>{assert.equal(await f.assertAuthority(sourceId),true);return create(...args);};
  f.requestAuthorized=async(...args)=>{assert.equal(await f.assertAuthority(sourceId),true);return request(...args);};
  f.request=async()=>assert.fail('the unguarded request fallback must not be used');
  await collectAutoPapaProviderSource(f);
  let start=f.events.indexOf('read:'+f.storage.root+'invocation.json',f.events.indexOf('create:'+f.storage.root+'invocation.json'))+1;
  for(const page of [1,2]){
    const end=f.events.indexOf('read:'+f.storage.root+'response-receipts/autopapa-list/'+page+'.json');
    assert.equal(f.events.slice(start,end+1).filter(value=>value==='owner').length,3);
    for(const operation of ['get:'+page,'create:'+f.storage.root+'raw/autopapa-list/'+page+'.bin',
      'create:'+f.storage.root+'response-receipts/autopapa-list/'+page+'.json'])assert.equal(f.events[f.events.indexOf(operation)-1],'owner');
    start=end+1;
  }
  assert.deepEqual(f.delays,[250]);assert.equal(f.events.filter(value=>value==='owner').length,9);
});
test('ordinary pause observes cancellation locally and the next real GET still detects owner revocation',async()=>{
  for(const mode of ['cancelled','disabled']){
    const f=fixture(),pause=f.pause,stop=new AbortController(),failure=Error('georgia_complete_source_cancelled');f.signal=stop.signal;
    f.pause=async(...args)=>{await pause(...args);if(mode==='cancelled')stop.abort(failure);else f.disable();};
    await assert.rejects(collectAutoPapaProviderSource(f),error=>mode==='cancelled'?error===failure:/authority/.test(error.message));
    assert.equal(f.requests.length,1);assert.deepEqual(f.delays,[250]);assert.equal(f.objects.has(f.storage.root+'collection.json'),false);
  }
});
test('long source-retry pauses retain fresh checks on both sides even with genuine native operation capabilities',async()=>{
  const f=fixture([{status:503,body:'temporarily unavailable'},autoPapaHtml({last:1})]),create=f.storage.create,request=f.request;
  f.storage.createAuthorized=async(...args)=>{assert.equal(await f.assertAuthority(sourceId),true);return create(...args);};
  f.requestAuthorized=async(...args)=>{assert.equal(await f.assertAuthority(sourceId),true);return request(...args);};
  await collectAutoPapaProviderSource(f);const index=f.events.indexOf('pause:30000');
  assert.ok(index>0);assert.equal(f.events[index-1],'owner');assert.equal(f.events[index+1],'owner');
  assert.equal(f.events.filter(value=>value==='owner').length,11);assert.equal(f.requests.length,2);
});
test('same-byte REG timeout recovery retains a supplier 403/429 and never authorizes a second supplier request',async()=>{
  for(const status of [403,429]){
    const f=fixture([{status,body:'provider refusal'}]),create=f.storage.create;let rawWrites=0;
    f.storage.create=async(key,bytes,condition,options)=>{
      assert.equal(Number.isSafeInteger(options?.deadlineAt),true);
      if(key.includes('/raw/')&&++rawWrites===1){const error=Error('parser_source_storage_transport');
        Object.defineProperty(error,'storageDiagnostic',{value:{method:'PUT',area:'source',part:'body',attempts:1,transportCode:'ETIMEDOUT'}});throw error;}
      return create(key,bytes,condition,options);
    };
    await assert.rejects(collectAutoPapaProviderSource(f),/http_status/);
    assert.equal(rawWrites,2);assert.equal(f.requests.length,1);assert.deepEqual(f.delays,[]);
    assert.equal(receipt(f,1).response.httpStatus,status);assert.equal(receipt(f,1).retry.allowed,false);
    assert.equal(f.objects.get(f.storage.root+'raw/autopapa-list/1.bin').toString(),'provider refusal');
    assert.equal(f.objects.has(f.storage.root+'collection.json'),false);
  }
});
test('a corrupt first remote raw readback prevents decoding and receipt creation',async()=>{
  const f=fixture([autoPapaHtml({last:1})]),read=f.storage.read;
  f.storage.read=async key=>{const bytes=await read(key);return key.endsWith('/raw/autopapa-list/1.bin')?Buffer.from('corrupt readback'):bytes;};
  await assert.rejects(collectAutoPapaProviderSource(f),/immutable_readback/);
  assert.equal(f.requests.length,1);assert.equal(f.objects.size,2);
  assert.equal(f.objects.has(f.storage.root+'response-receipts/autopapa-list/1.json'),false);
  assert.equal(f.objects.has(f.storage.root+'collection.json'),false);
});
test('forbidden, throttled, redirect, challenge and unknown success stop after the retained first response without retries',async()=>{
  for(const spec of [{status:403,body:'denied'},{status:429,body:'limit'},{status:301,body:'redirect'},{status:500,body:'server error'},
    {status:503,body:'<html>captcha</html>'},{status:502,body:'Access Denied'},{status:504,body:Buffer.from([0xff,0xfe])},{status:200,body:'unrecognized body'}]){
    const f=fixture([spec]);await assert.rejects(collectAutoPapaProviderSource(f),/georgia_/);assert.equal(f.requests.length,1);assert.equal(f.delays.length,0);
    assert.equal(f.objects.size,3);assert.equal(f.objects.has(f.storage.root+'collection.json'),false);assert.equal(receipt(f,1).retry.allowed,false);
    assert.deepEqual(f.objects.get(f.storage.root+'raw/autopapa-list/1.bin'),Buffer.from(spec.body));
  }
});
test('three transient failures exhaust the bound and never seal, advance page or add a fourth request',async()=>{
  const f=fixture(Array.from({length:3},()=>({status:503,body:'Service temporarily unavailable'})));
  await assert.rejects(collectAutoPapaProviderSource(f),/http_status/);assert.equal(f.requests.length,3);assert.equal(f.objects.size,7);
  assert.deepEqual(f.requests.map(value=>value.page),[1,1,1]);assert.equal(receipt(f,3).retry.reason,'attempts_exhausted');
  assert.equal(receipt(f,3).retry.delayMs,null);assert.equal(f.objects.has(f.storage.root+'collection.json'),false);
});
test('transport uncertainty is recorded once and never retried',async()=>{
  const f=fixture([{throws:true}]);await assert.rejects(collectAutoPapaProviderSource(f),/request_failed/);
  assert.equal(f.requests.length,1);assert.equal(f.objects.size,2);assert.equal(receipt(f,1).raw,null);assert.equal(receipt(f,1).retry.reason,'transport_unverified');
  assert.ok(!f.objects.get(f.storage.root+'response-receipts/autopapa-list/1.json').includes(Buffer.from('private-transport-details')));
});
test('late transient recovery preserves the real next chain and latest duplicate row without turning HTTP attempts into pages',async()=>{
  const f=fixture([autoPapaHtml({page:1,rows:[{id:'740001',year:2014,price:100},{id:'740002',year:null,price:null}]}),
    {status:503,body:'Service temporarily unavailable'},autoPapaHtml({page:2,rows:[{id:'740001',year:2015,price:'10000.25'}]})]);
  const saved=await collectAutoPapaProviderSource(f),proof=saved.providers[0].paginationProof;
  assert.deepEqual(f.requests.map(value=>value.page),[1,2,2]);assert.equal(proof.pageCount,2);assert.equal(proof.requestCount,3);
  assert.equal(proof.rawRows,3);assert.equal(proof.uniqueSourceIds,2);assert.equal(proof.duplicateRows,1);
  const normalized=await openGeorgiaNormalizedSource({...f,expectedCollectionSha256:saved.collection.sha256,baseline:null,openSource:openAutoPapaProviderSource}),rows=[];
  for await(const row of normalized.rows)rows.push(row);assert.equal(rows.length,2);assert.equal(rows.find(row=>row.sourceOfferId==='740001').rawRef.pageNumber,3);
  assert.equal(rows.find(row=>row.sourceOfferId==='740001').offer.sourcePrice,10000.25);assert.equal(normalized.getCompletion().unknownYear,1);
});
test('owner revocation during retry wait stops before another GET; failed readback stops before waiting',async()=>{
  for(const mode of ['owner','readback']){
    const f=fixture([{status:503,body:'temporarily unavailable'}]);if(mode==='owner'){const pause=f.pause;f.pause=async ms=>{await pause(ms);f.disable();};}
    else{const create=f.storage.create;f.storage.create=async(key,bytes,condition)=>{await create(key,bytes,condition);if(key.endsWith('response-receipts/autopapa-list/1.json'))f.objects.set(key,Buffer.from('corrupt'));};}
    await assert.rejects(collectAutoPapaProviderSource(f),/authority|immutable_readback/);assert.equal(f.requests.length,1);assert.equal(f.objects.has(f.storage.root+'collection.json'),false);
    if(mode==='readback')assert.equal(f.delays.length,0);
  }
});
test('a pause implementation that skips elapsed time cannot issue the retry request',async()=>{
  const f=fixture([{status:503,body:'temporarily unavailable'}]);f.pause=async()=>{};
  await assert.rejects(collectAutoPapaProviderSource(f),/retry_delay/);assert.equal(f.requests.length,1);
});
test('saved replay rejects a resealed shortened retry delay or changed intermediate failed body',async()=>{
  for(const mode of ['time','body']){
    const f=fixture([{status:503,body:'temporarily unavailable'},autoPapaHtml({last:1})]),saved=await collectAutoPapaProviderSource(f);
    let expected=saved.collection.sha256;
    if(mode==='body')f.objects.set(f.storage.root+'raw/autopapa-list/1.bin',Buffer.from('changed'));
    else{const c=JSON.parse(f.objects.get(f.storage.root+'collection.json')),r=receipt(f,2),first=receipt(f,1);r.requestedAt=first.parsedAt;
      const bytes=json(r),pin={key:f.storage.root+'response-receipts/autopapa-list/2.json',bytes:bytes.length,sha256:hash(bytes)};f.objects.set(pin.key,bytes);c.responses[1].receipt=pin;
      c.providers[0].paginationProof.terminalReceiptSha256=pin.sha256;c.paginationProof.providers[0].paginationProof.terminalReceiptSha256=pin.sha256;
      const collection=json(c);f.objects.set(f.storage.root+'collection.json',collection);expected=hash(collection);}
    await assert.rejects(openAutoPapaProviderSource({...f,expectedCollectionSha256:expected}),/chronology|raw_changed/);
  }
});
test('later changes to intermediate retry bytes are detected even after initial verification',async()=>{
  const f=fixture([{status:503,body:'temporarily unavailable'},autoPapaHtml({last:1})]),saved=await collectAutoPapaProviderSource(f),opened=await reopen(f,saved);
  f.objects.set(f.storage.root+'raw/autopapa-list/1.bin',Buffer.from('changed'));await assert.rejects(opened.pages.next(),/raw_changed/);
});
test('observed page count has no quota and a 1501-page traversal retains every successful page',async()=>{
  const f=fixture(({page})=>autoPapaHtml({page,last:1501})),saved=await collectAutoPapaProviderSource(f);
  assert.equal(f.requests.length,1501);assert.equal(saved.sourceCount,1501);assert.equal(saved.providers[0].pageCount,1501);
  assert.equal(saved.providers[0].paginationProof.requestCount,1501);assert.equal(f.objects.size,3004);
  assert.deepEqual(GEORGIA_TRANSIENT_SOURCE_POLICY.statuses,[502,503,504]);assert.equal(GEORGIA_TRANSIENT_SOURCE_POLICY.maximumAttemptsPerPage,3);
});

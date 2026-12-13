import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {parserProviderSourceRoot,parserSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {collectAutoPapaProviderSource,collectAutoPapaQueueProviderSource,collectAutoPapaCycleProviderSource,openAutoPapaProviderSource,
  AUTOPAPA_PROVIDER_SCOPE_SHA256,AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {createGeorgiaProviderCapture,GEORGIA_TRANSIENT_SOURCE_POLICY,AUTOPAPA_QUEUE_FULL_RETRY_PROFILE,
  AUTOPAPA_QUEUE_FULL_RETRY_POLICY} from '../scripts/catalog-next/georgia-provider-capture.mjs';
import {autoPapaSourceUrl,AUTOPAPA_HEADERS,parseAutoPapaSavedPage} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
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
test('only the host profile extends the GET deadline, a transport timeout still cannot seal or retry',async t=>{
  const timers=[];
  t.mock.method(AbortSignal,'timeout',ms=>{const timer=new AbortController();timers.push({ms,timer});return timer.signal;});
  for(const [collect,deadline] of [[collectAutoPapaProviderSource,30_000],[collectAutoPapaQueueProviderSource,95_000],[collectAutoPapaCycleProviderSource,95_000]]){
    const f=fixture();let attempts=0,observed;
    f.request=async(url,options)=>{
      attempts++;observed=timers.at(-1);
      observed.timer.abort(new DOMException('deadline','TimeoutError'));
      options.signal.throwIfAborted();
    };
    await assert.rejects(collect(f),/request_failed/);
    assert.equal(observed.ms,deadline);assert.equal(attempts,1);assert.equal(f.delays.length,0);
    assert.deepEqual(receipt(f,1).retry,{allowed:false,delayMs:null,reason:'transport_unverified'});
    assert.equal(receipt(f,1).raw,null);assert.equal(f.objects.has(f.storage.root+'collection.json'),false);
  }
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

const OLD_SCOPE='2ea27716a66062adf019c74a4e3d158c70fe59c77be033801d433c49a26195b9';
const QUEUE_SCOPE='d8ec653a19d6df9eaadf76736d1de0c2a588dee8c2ca49653c14772e74526c1e';
const KNOWN_QUEUE_SHA='f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4';
// This deliberately artificial body is not the private retained supplier body.
// Only an isolated offline module gets its hash substituted; production has no
// hash/policy override and the committed bytes are verified unchanged below.
const SYNTHETIC_QUEUE_BODY=Buffer.from('EXPLICIT OFFLINE QUEUE RETRY FIXTURE'.padEnd(189,'.'));
const queueResponse=()=>({status:503,contentType:'text/html',body:SYNTHETIC_QUEUE_BODY});
async function isolatedQueueReader(t){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-queue-policy-offline-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const filename=path.resolve('scripts/catalog-next/georgia-provider-capture.mjs'),original=await fs.readFile(filename,'utf8');
  assert.equal(original.split(KNOWN_QUEUE_SHA).length,2);assert.notEqual(hash(SYNTHETIC_QUEUE_BODY),KNOWN_QUEUE_SHA);
  let substitutions=0;
  const result=await build({entryPoints:[path.resolve('scripts/catalog-next/georgia-autopapa-provider-source.mjs')],bundle:true,
    platform:'node',format:'esm',target:'node24',write:false,logLevel:'silent',plugins:[{name:'explicit-offline-queue-hash-only',setup(builder){
      builder.onLoad({filter:/georgia-provider-capture\.mjs$/},args=>{assert.equal(args.path,filename);substitutions++;
        return {contents:original.replace(KNOWN_QUEUE_SHA,hash(SYNTHETIC_QUEUE_BODY)),loader:'js',resolveDir:path.dirname(filename)};});
    }}]});
  assert.equal(substitutions,1);assert.equal(await fs.readFile(filename,'utf8'),original);
  const target=path.join(directory,'synthetic-hash-only.mjs');await fs.writeFile(target,result.outputFiles[0].contents,{mode:0o600});
  const runtime=await import(pathToFileURL(target).href);assert.equal(runtime.AUTOPAPA_PROVIDER_SCOPE_SHA256,OLD_SCOPE);
  assert.notEqual(runtime.AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256,QUEUE_SCOPE);return runtime;
}
function resealResponses(f,saved,change){
  const collection=JSON.parse(f.objects.get(f.storage.root+'collection.json'));let previous=null;
  for(const reference of collection.responses){
    const value=receipt(f,reference.sequence);change(value);value.previousReceiptSha256=previous;
    const bytes=json(value),pin={key:reference.receipt.key,bytes:bytes.length,sha256:hash(bytes)};
    f.objects.set(pin.key,bytes);reference.receipt=pin;previous=pin.sha256;
  }
  collection.providers[0].paginationProof.terminalReceiptSha256=previous;
  collection.paginationProof.providers[0].paginationProof.terminalReceiptSha256=previous;
  const bytes=json(collection);f.objects.set(saved.collection.key,bytes);return hash(bytes);
}

test('original AutoPapa scope/retry bytes remain pinned and the only opt-in policy is the fixed AutoPapa exception',async()=>{
  assert.equal(AUTOPAPA_PROVIDER_SCOPE_SHA256,OLD_SCOPE);assert.equal(AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256,QUEUE_SCOPE);
  assert.deepEqual(GEORGIA_TRANSIENT_SOURCE_POLICY,{statuses:[502,503,504],maximumAttemptsPerPage:3,delaysMs:[30000,90000],
    retryTransportErrors:false,retryRefusalStatuses:false,retryChallenges:false});
  assert.equal(AUTOPAPA_QUEUE_FULL_RETRY_POLICY.kind,AUTOPAPA_QUEUE_FULL_RETRY_PROFILE);
  assert.equal(AUTOPAPA_QUEUE_FULL_RETRY_POLICY.generic,GEORGIA_TRANSIENT_SOURCE_POLICY);
  assert.deepEqual(AUTOPAPA_QUEUE_FULL_RETRY_POLICY.exactBody,{httpStatus:503,contentType:'text/html',redirected:false,bytes:189,
    sha256:KNOWN_QUEUE_SHA,maximumAttemptsPerPage:5,delaysMs:[30000,90000,300000,600000]});
  const descriptor={sourceId,route:'autopapa-list',parserKind:'offline',proofKind:'offline',headers:AUTOPAPA_HEADERS,
    urlForPage:autoPapaSourceUrl,parsePage:parseAutoPapaSavedPage,acceptedContentTypes:['text/html']};
  for(const retryProfile of [null,{},'custom',GEORGIA_TRANSIENT_SOURCE_POLICY])
    assert.throws(()=>createGeorgiaProviderCapture({...descriptor,retryProfile}),/retry_profile/);
  assert.throws(()=>createGeorgiaProviderCapture({...descriptor,sourceId:'myauto_georgia_list',route:'myauto-list',
    retryProfile:AUTOPAPA_QUEUE_FULL_RETRY_PROFILE}),/retry_profile/);
  const f=fixture([{status:503,body:'temporary'},autoPapaHtml({last:1})]),saved=await collectAutoPapaProviderSource(f);
  const invocation=JSON.parse(f.objects.get(f.storage.root+'invocation.json'));
  assert.equal(invocation.scopeSha256,OLD_SCOPE);assert.deepEqual(invocation.scope.retryPolicy,GEORGIA_TRANSIENT_SOURCE_POLICY);
  assert.deepEqual(saved.providers[0].paginationProof.retryPolicy,GEORGIA_TRANSIENT_SOURCE_POLICY);
  assert.equal((await reopen(f,saved)).providers[0].paginationProof.scopeSha256,OLD_SCOPE);
});

test('production queue profile cannot be widened through caller hash/policy arguments or a merely similar body',async()=>{
  const f=fixture(Array.from({length:3},queueResponse));
  await assert.rejects(collectAutoPapaQueueProviderSource({...f,queueBodySha256:hash(SYNTHETIC_QUEUE_BODY),
    retryPolicy:{maximumAttemptsPerPage:99},retryProfile:'custom'}),/http_status/);
  assert.equal(f.requests.length,3);assert.deepEqual(f.delays,[30000,30000,30000,30000]);
  assert.equal(receipt(f,3).retry.reason,'attempts_exhausted');assert.equal(f.objects.has(f.storage.root+'collection.json'),false);
});

test('known queue profile retains all five attempts, waits30/90/300/600s in guarded slices and replays with original owner/times',async t=>{
  const runtime=await isolatedQueueReader(t),f=fixture([...Array.from({length:4},queueResponse),autoPapaHtml({last:1})]);
  const saved=await runtime.collectAutoPapaQueueProviderSource(f),proof=saved.providers[0].paginationProof;
  assert.equal(proof.pageCount,1);assert.equal(proof.requestCount,5);assert.equal(f.objects.size,12);
  assert.deepEqual(f.requests.map(row=>row.page),[1,1,1,1,1]);assert.deepEqual([1,2,3,4,5].map(seq=>receipt(f,seq).attemptNumber),[1,2,3,4,5]);
  assert.deepEqual([1,2,3,4].map(seq=>receipt(f,seq).retry.delayMs),[30000,90000,300000,600000]);
  assert.ok([1,2,3,4].every(seq=>receipt(f,seq).retry.reason==='bounded_exact_queue_full_retry'));
  assert.deepEqual(f.delays,Array(34).fill(30000));assert.equal(f.delays.reduce((sum,value)=>sum+value,0),1020000);
  for(let i=0;i<f.events.length;i++)if(f.events[i]==='pause:30000'){
    assert.equal(f.events[i-1],'owner');assert.equal(f.events[i+1],'owner');
  }
  for(let seq=1;seq<=5;seq++){
    const raw=f.storage.root+'raw/autopapa-list/'+seq+'.bin',retained=f.storage.root+'response-receipts/autopapa-list/'+seq+'.json';
    assert.ok(f.events.indexOf('create:'+raw)<f.events.indexOf('read:'+raw));
    assert.ok(f.events.indexOf('read:'+raw)<f.events.indexOf('create:'+retained));
  }
  const opened=await runtime.openAutoPapaProviderSource({...f,expectedCollectionSha256:saved.collection.sha256}),pages=[];
  for await(const page of opened.pages)pages.push(page);assert.equal(pages.length,1);assert.equal(pages[0].pageNumber,5);
  assert.equal(pages[0].sourcePageNumber,1);assert.equal(pages[0].attemptNumber,5);
  for(const field of ['identity','sourceRoot','sourceStartedAt','sourceObservedAt','sourceFinishedAt','collection'])assert.deepEqual(opened[field],saved[field]);
  assert.equal(saved.marketCoverageComplete,false);assert.equal(saved.providers[1].status,'not_collected');
  const normalized=await openGeorgiaNormalizedSource({...f,expectedCollectionSha256:saved.collection.sha256,baseline:null,
    openSource:runtime.openAutoPapaProviderSource}),rows=[];
  for await(const row of normalized.rows)rows.push(row);assert.equal(rows.length,1);assert.equal(rows[0].rawRef.pageNumber,5);
  assert.equal(normalized.getCompletion().rows,1);assert.equal(f.requests.length,5);
  const old=fixture([{status:503,body:'temporary'},autoPapaHtml({last:1})]),oldSaved=await collectAutoPapaProviderSource(old);
  const oldOpened=await runtime.openAutoPapaProviderSource({...old,expectedCollectionSha256:oldSaved.collection.sha256});
  assert.equal(oldOpened.providers[0].paginationProof.scopeSha256,OLD_SCOPE);assert.equal(oldOpened.providers[0].paginationProof.requestCount,2);
});

test('five exact queue failures exhaust without a sixth GET or collection and mixed bodies never restart attempts',async t=>{
  const runtime=await isolatedQueueReader(t);
  for(const [name,responses,attempts,waits]of [
    ['exhausted',Array.from({length:5},queueResponse),5,1020000],
    ['different_body_at4',[queueResponse(),{status:503,body:'different transient'},queueResponse(),{status:503,body:'different transient'}],4,420000],
    ['different_status_at4',[queueResponse(),queueResponse(),queueResponse(),{status:502,body:SYNTHETIC_QUEUE_BODY}],4,420000],
    ['refusal_at4',[queueResponse(),queueResponse(),queueResponse(),{status:403,body:SYNTHETIC_QUEUE_BODY}],4,420000]])await t.test(name,async()=>{
      const f=fixture(responses);await assert.rejects(runtime.collectAutoPapaQueueProviderSource(f),/http_status/);
      assert.equal(f.requests.length,attempts);assert.equal(f.objects.size,1+2*attempts);
      assert.deepEqual(f.requests.map(row=>row.page),Array(attempts).fill(1));assert.equal(receipt(f,attempts).attemptNumber,attempts);
      assert.equal(receipt(f,attempts).retry.allowed,false);assert.equal(f.delays.reduce((sum,value)=>sum+value,0),waits);
      assert.equal(f.objects.has(f.storage.root+'collection.json'),false);
    });
});

test('queue opt-in keeps generic three-attempt bounds and immediate refusal/challenge/redirect/transport stops',async t=>{
  const runtime=await isolatedQueueReader(t);
  for(const [name,spec,attempts]of [
    ['other503',{status:503,body:'temporary'},3],['wrong_mime',{status:503,contentType:'text/plain',body:SYNTHETIC_QUEUE_BODY},3],
    ['other502',{status:502,body:SYNTHETIC_QUEUE_BODY},3],['other504',{status:504,body:SYNTHETIC_QUEUE_BODY},3],
    ['wrong_length',{status:503,body:Buffer.concat([SYNTHETIC_QUEUE_BODY,Buffer.from('.')])},3],
    ['401',{status:401,body:SYNTHETIC_QUEUE_BODY},1],['403',{status:403,body:SYNTHETIC_QUEUE_BODY},1],
    ['429',{status:429,body:SYNTHETIC_QUEUE_BODY},1],['challenge',{status:503,body:'captcha'},1],['transport',{throws:true},1]])await t.test(name,async()=>{
      const f=fixture(Array.from({length:attempts},()=>spec));await assert.rejects(runtime.collectAutoPapaQueueProviderSource(f),/http_status|request_failed/);
      assert.equal(f.requests.length,attempts);assert.deepEqual(f.delays,attempts===3?Array(4).fill(30000):[]);
      assert.equal(receipt(f,attempts).retry.allowed,false);assert.equal(f.objects.has(f.storage.root+'collection.json'),false);
    });
  const redirect=fixture([queueResponse()]),request=redirect.request;
  redirect.request=async(...args)=>{const response=await request(...args);return {status:response.status,headers:response.headers,
    redirected:true,arrayBuffer:()=>response.arrayBuffer()};};
  await assert.rejects(runtime.collectAutoPapaQueueProviderSource(redirect),/redirected/);
  assert.equal(redirect.requests.length,1);assert.deepEqual(redirect.delays,[]);
});

test('long queue waits stop on fresh owner revocation/cancellation and cannot issue a GET when elapsed time is skipped',async t=>{
  const runtime=await isolatedQueueReader(t);
  for(const attempt of [3,4])for(const mode of ['owner','cancel','skipped_time'])await t.test(mode+'_after_attempt'+attempt,async()=>{
    const f=fixture(Array.from({length:attempt},queueResponse)),pause=f.pause,stop=new AbortController(),cancelled=Error('georgia_provider_capture_cancelled');f.signal=stop.signal;
    f.pause=async(...args)=>{if(mode==='skipped_time'&&f.requests.length===attempt)return;
      await pause(...args);if(f.requests.length===attempt){if(mode==='owner')f.disable();if(mode==='cancel')stop.abort(cancelled);}};
    await assert.rejects(runtime.collectAutoPapaQueueProviderSource(f),error=>mode==='cancel'?error===cancelled:/authority|retry_delay/.test(error.message));
    assert.equal(f.requests.length,attempt);assert.equal(f.objects.size,1+2*attempt);assert.equal(f.objects.has(f.storage.root+'collection.json'),false);
    assert.equal(f.delays.length,(attempt===3?4:14)+(mode==='skipped_time'?0:1));
  });
});

test('known-scope dispatcher checks owner/root/privacy/hash/canonical bytes before selecting a reader and never guesses unknown scopes',async()=>{
  const f=fixture([autoPapaHtml({last:1})]),saved=await collectAutoPapaProviderSource(f),key=saved.collection.key;
  for(const mode of ['wrong_hash','noncanonical','unknown_scope','zero_revision','wrong_root','private']){
    const objects=new Map(f.objects),reads=[];let privacy=0,expected=saved.collection.sha256;
    const storage={...f.storage,read:async name=>{reads.push(name);return objects.get(name)??null;},assertPrivateBucket:async()=>{privacy++;if(mode==='private')throw Error('private_denied');}};
    if(mode==='noncanonical'){const bytes=Buffer.from(JSON.stringify(JSON.parse(objects.get(key)),null,2));objects.set(key,bytes);expected=hash(bytes);}
    if(mode==='unknown_scope'){const c=JSON.parse(objects.get(key));c.scopeSha256='f'.repeat(64);const bytes=json(c);objects.set(key,bytes);expected=hash(bytes);}
    if(mode==='wrong_hash')expected='0'.repeat(64);if(mode==='wrong_root')storage.root=parserSourceRoot('georgia',f.identity);
    const identity=mode==='zero_revision'?{...f.identity,revision:'0'.repeat(40)}:f.identity;
    await assert.rejects(openAutoPapaProviderSource({identity,storage,expectedCollectionSha256:expected}),/collection_pin|record_encoding|scope|context|private_denied/);
    assert.deepEqual(reads,['wrong_hash','noncanonical','unknown_scope'].includes(mode)?[key]:[]);
    assert.equal(privacy,['zero_revision','wrong_root'].includes(mode)?0:1);
  }
  let collectionReads=0;const reads=[];
  await assert.rejects(openAutoPapaProviderSource({...f,expectedCollectionSha256:saved.collection.sha256,storage:{...f.storage,read:async name=>{
    reads.push(name);return name===key&&++collectionReads>1?Buffer.from('changed after dispatch'):f.objects.get(name)??null;}}}),/collection_pin/);
  assert.deepEqual(reads,[key,key]);
});

test('queue replay rejects resealed delay/body changes and scope substitution; later raw corruption still fails lazy replay',async t=>{
  const runtime=await isolatedQueueReader(t);
  for(const mode of ['delay','body','scope'])await t.test(mode,async()=>{
    const f=fixture([...Array.from({length:4},queueResponse),autoPapaHtml({last:1})]),saved=await runtime.collectAutoPapaQueueProviderSource(f);
    let expected=resealResponses(f,saved,value=>{if(value.sequence!==3)return;
      if(mode==='delay')value.retry.delayMs=90000;
      if(mode==='body'){const bytes=Buffer.from('DIFFERENT OFFLINE RESPONSE'.padEnd(189,'.'));f.objects.set(value.raw.key,bytes);
        value.raw.sha256=hash(bytes);value.raw.bytes=bytes.length;}
    });
    if(mode==='scope'){const c=JSON.parse(f.objects.get(saved.collection.key));c.scopeSha256=OLD_SCOPE;
      const bytes=json(c);f.objects.set(saved.collection.key,bytes);expected=hash(bytes);}
    await assert.rejects(runtime.openAutoPapaProviderSource({...f,expectedCollectionSha256:expected}),/analysis_changed|record_binding/);
  });
  const f=fixture([...Array.from({length:4},queueResponse),autoPapaHtml({last:1})]),saved=await runtime.collectAutoPapaQueueProviderSource(f),
    opened=await runtime.openAutoPapaProviderSource({...f,expectedCollectionSha256:saved.collection.sha256});
  f.objects.set(f.storage.root+'raw/autopapa-list/3.bin',Buffer.from('changed'));
  await assert.rejects(opened.pages.next(),/raw_changed/);
});

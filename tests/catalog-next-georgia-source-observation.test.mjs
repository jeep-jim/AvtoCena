import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {GEORGIA_OBSERVATION_SOURCES,georgiaObservationRoot,
  collectGeorgiaSourceObservations,openGeorgiaSourceObservations} from '../scripts/catalog-next/georgia-source-observation.mjs';

const identity = {runId:'914',attempt:'1',revision:'a'.repeat(40)};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const encoded = value => Buffer.from(JSON.stringify(value)+'\n');
const myauto = `<html><body><a href="/en/pr/123456789/toyota-camry">PRIVATE Toyota price 12000</a>
  <a href="/en/pr/123456789/toyota-camry"><img src="private-photo.jpg"></a>
  <a href="/en/pr/123456790/for-rent-sedan-toyota">PRIVATE rental</a>
  <a href="https://foreign.invalid/en/pr/777777777/foreign-car">PRIVATE foreign</a>
  <a aria-current="page" href="/en/main?page=1">1</a>
  <a rel="next" href="/en/main?page=2">Next</a><a rel="last" href="/en/main?page=27">Last</a></body></html>`;
const autopapa = `<html><a href="/en/usd/toyota/camry/987654">PRIVATE Camry 2015 $20000</a>
  <div class="boxPages"><div><span class="current">1</span></div>
  <a rel="next" href="?order=date_desc&amp;s%5Byear_from%5D=2015&amp;show_comments=1&amp;page=2">2</a>
  <a rel="last" href="?page=14">14</a></div></html>`;
function fixture(overrides = {}) {
  const values = new Map(),calls = [],creates = [],reads = [],decodedBodies = new Set();
  let tick = Date.parse('2026-12-05T16:00:00.000Z');
  const storage = {root:georgiaObservationRoot(identity),assertPrivateBucket:async()=>{},
    read:async key => {reads.push(key);return values.has(key) ? Buffer.from(values.get(key)) : null;},
    create:async(key,bytes,condition)=>{
      assert.deepEqual(condition,{ifNoneMatch:'*'});creates.push(key);
      if (values.has(key)) throw Error('existing');values.set(key,Buffer.from(bytes));
    }};
  const request = async(url,options) => {
    calls.push({url,options});const source = GEORGIA_OBSERVATION_SOURCES.find(item => item.url === url);
    assert.ok(source);assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit');
    assert.deepEqual(options.headers,source.headers);assert.equal(options.cache,source.cache);assert.equal(options.body,undefined);
    if (overrides.request) return overrides.request(source,options);
    const config = overrides[source.route] ?? {},body = config.body ?? (source.route === 'myauto-list' ? myauto : autopapa);
    const bytes = Buffer.from(body);decodedBodies.add(bytes.toString('hex'));
    return new Response(bytes,{status:config.status ?? 200,headers:config.headers ?? {'content-type':'text/html; charset=utf-8'}});
  };
  return {values,calls,creates,reads,decodedBodies,storage,input:{identity,storage,request,assertAuthority:async()=>true,
    now:()=>new Date(tick++).toISOString()}};
}
const rawKey = (f,route) => f.storage.root+'raw/'+route+'/1.bin';
const receiptKey = (f,route) => f.storage.root+'response-receipts/'+route+'/1.json';
const reopen = (f,saved) => openGeorgiaSourceObservations({identity,storage:f.storage,expectedCollection:saved.collection});

test('one exact existing GET per source is retained, analysed and independently reopened',async()=>{
  const f = fixture(),saved = await collectGeorgiaSourceObservations(f.input);
  assert.equal(f.calls.length,2);assert.equal(f.creates.length,6);assert.equal(f.values.size,6);
  assert.equal(f.calls[0].url,'https://www.myauto.ge/en/main');
  const second = new URL(f.calls[1].url);
  assert.equal(second.origin,'https://autopapa.ge');assert.equal(second.pathname,'/en/usd/search');
  assert.deepEqual(Object.fromEntries(second.searchParams),{order:'date_desc','s[year_from]':'2015',show_comments:'1',page:'1'});
  assert.equal(saved.observationComplete,true);assert.equal(saved.sourceCompleteness,false);
  assert.equal(saved.publicationAuthority,false);assert.equal(saved.withdrawalAuthority,false);
  const [my,ap] = saved.observations;
  assert.equal(my.requestedMinimumYear,null);assert.equal(ap.requestedMinimumYear,2015);
  assert.equal(my.status,'listing_links_observed');assert.equal(my.canonicalIdCount,2);
  assert.equal(my.evidence.canonicalAnchorCount,3);assert.equal(my.evidence.saleCanonicalIdCount,1);
  assert.equal(my.evidence.rentalCanonicalIdCount,1);assert.equal(my.evidence.pagination.currentPage,1);
  assert.equal(my.evidence.pagination.nextLinkedPage,2);assert.equal(my.evidence.pagination.lastLinkedPage,27);
  assert.equal(ap.canonicalIdCount,1);assert.equal(ap.evidence.pagination.autoPapaBoxPagesCount,1);
  assert.equal(ap.evidence.pagination.currentPage,1);assert.equal(ap.evidence.pagination.nextLinkedPage,2);
  assert.equal(ap.evidence.pagination.queryScopeUnknownLinks,1);
  for (const item of saved.observations) {
    assert.equal(item.evidence.pagination.pageCount,null);assert.equal(item.evidence.pagination.totalCount,null);
    assert.equal(item.evidence.pagination.terminalPageProven,false);
    const bytes = f.values.get(rawKey(f,item.route));assert.equal(item.bytes,bytes.length);assert.equal(item.rawSha256,digest(bytes));
  }
  const counts = {calls:f.calls.length,creates:f.creates.length};
  assert.deepEqual(await reopen(f,saved),saved);assert.deepEqual({calls:f.calls.length,creates:f.creates.length},counts);
  assert.doesNotMatch(JSON.stringify(saved.observations),/PRIVATE|Toyota|Camry|123456789|987654|private-photo|foreign\.invalid/);
});

test('every source body is durably read back before UTF-8 decoding or parsing',async()=>{
  const f = fixture(),retained = new Set(),read = f.storage.read,Decoder = globalThis.TextDecoder;
  f.storage.read = async key => {const bytes = await read(key);if (key.includes('/raw/') && bytes) retained.add(bytes.toString('hex'));return bytes;};
  globalThis.TextDecoder = class extends Decoder {decode(bytes,options) {
    const key = Buffer.from(bytes).toString('hex');
    if (f.decodedBodies.has(key)) assert.ok(retained.has(key),'source body parsed before exact readback');
    return super.decode(bytes,options);
  }};
  try {await collectGeorgiaSourceObservations(f.input);} finally {globalThis.TextDecoder = Decoder;}
  assert.equal(retained.size,2);
});

for (const status of [401,403,429]) test(`MyAuto ${status} remains a refusal with raw evidence while AutoPapa receives its own single request`,async()=>{
  const f = fixture({'myauto-list':{status,body:'PRIVATE access refusal',headers:{'content-type':'text/html'}}});
  const saved = await collectGeorgiaSourceObservations(f.input),[first,second] = saved.observations;
  assert.equal(f.calls.length,2);assert.equal(first.status,'access_refused');assert.equal(first.httpStatus,status);
  assert.equal(first.canonicalIdCount,null);assert.equal(first.evidence,null);assert.ok(first.bytes > 0);
  assert.equal(second.status,'listing_links_observed');assert.equal(f.values.get(rawKey(f,'myauto-list')).toString(),'PRIVATE access refusal');
  assert.deepEqual(await reopen(f,saved),saved);assert.doesNotMatch(JSON.stringify(saved.observations),/PRIVATE/);
});

for (const status of [301,302]) test(`HTTP ${status} retains exact raw bytes without following Location or parsing a redirected listing`,async()=>{
  const body = '<a href="/en/pr/555555555/PRIVATE_REDIRECT_CARD">Moved</a>',f = fixture({'myauto-list':{
    status,body,headers:{'content-type':'text/html',location:'https://myauto.ge/en/main?PRIVATE_LOCATION=1'},
  }}),read = f.storage.read,create = f.storage.create,Decoder = globalThis.TextDecoder;
  let rawReadBack = false;
  f.storage.read = async key => {const bytes = await read(key);if(key===rawKey(f,'myauto-list')&&bytes)rawReadBack=true;return bytes;};
  f.storage.create = async(key,...args)=>{
    if(key===receiptKey(f,'myauto-list'))assert.equal(rawReadBack,true,'redirect receipt precedes exact raw readback');
    return create(key,...args);
  };
  globalThis.TextDecoder = class extends Decoder {decode(bytes,options) {
    assert.notEqual(Buffer.from(bytes).toString(),body,'redirect body must not be interpreted as a listing');
    return super.decode(bytes,options);
  }};
  try {
    const saved = await collectGeorgiaSourceObservations(f.input),item = saved.observations[0];
    assert.deepEqual(f.calls.map(call=>call.url),GEORGIA_OBSERVATION_SOURCES.map(source=>source.url));
    assert.equal(item.httpStatus,status);assert.equal(item.status,'redirect_not_followed');assert.equal(item.canonicalIdCount,null);
    assert.equal(item.bytes,Buffer.byteLength(body));assert.equal(item.rawSha256,digest(body));
    assert.equal(f.values.get(rawKey(f,'myauto-list')).toString(),body);assert.deepEqual(await reopen(f,saved),saved);
    assert.equal(saved.observations[1].status,'listing_links_observed');
    assert.doesNotMatch(JSON.stringify(saved.observations),/PRIVATE_REDIRECT_CARD|PRIVATE_LOCATION/);
  } finally {globalThis.TextDecoder = Decoder;}
});

test('HTTP-200 challenge, empty HTML and unknown content types never establish an empty market',async t=>{
  for (const [name,config,status] of [
    ['challenge',{body:'<title>Just a moment</title>PRIVATE cf-chl'},'access_challenge'],
    ['empty',{body:'<html><body></body></html>'},'unrecognized_response'],
    ['missing MIME',{body:'PRIVATE',headers:{}},'content_type_unrecognized'],
    ['unknown MIME',{body:'PRIVATE',headers:{'content-type':'private/SECRET'}},'content_type_unrecognized'],
  ]) await t.test(name,async()=>{
    const f = fixture({'myauto-list':config}),saved = await collectGeorgiaSourceObservations(f.input),item = saved.observations[0];
    assert.equal(item.status,status);assert.equal(saved.sourceCompleteness,false);
    assert.notEqual(item.evidence?.pagination.terminalPageProven,true);
    assert.deepEqual(await reopen(f,saved),saved);assert.doesNotMatch(JSON.stringify(item),/PRIVATE|SECRET/);
  });
});

test('embedded JSON provides labelled unbound pagination candidates, never invented source totals',async()=>{
  const body = `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({props:{pageProps:{
    privateToken:'PRIVATE',products:{current_page:1,last_page:3,per_page:20,total:51,data:[{id:987654321,price:'PRIVATE'}]}}}})}</script>
    <script>self.__next_f.push([1,"PRIVATE"]); throw new Error("must not execute")</script>
    <script type="application/json">{broken</script>
    <script>const fake='<a href="/en/pr/888888888/fake-car">PRIVATE</a>';</script></html>`;
  const f = fixture({'myauto-list':{body}}),saved = await collectGeorgiaSourceObservations(f.input),item = saved.observations[0];
  assert.equal(item.status,'unrecognized_response');assert.equal(item.canonicalIdCount,0);
  assert.equal(item.evidence.structured.nextDataScripts,1);assert.equal(item.evidence.structured.nextFlightScripts,1);
  assert.equal(item.evidence.structured.invalidJsonDocuments,1);
  assert.deepEqual(item.evidence.structured.paginationCandidates,[{format:'current_page_last_page',candidates:1,boundToListing:false,
    currentPage:1,lastPage:3,perPage:20,totalCount:51,conflictingValues:false}]);
  assert.equal(item.evidence.pagination.totalCount,null);assert.equal(item.evidence.pagination.pageCount,null);
  assert.doesNotMatch(JSON.stringify(item),/PRIVATE|privateToken|987654321|888888888|fake-car/);
  assert.deepEqual(await reopen(f,saved),saved);
});

test('foreign and conflicting navigation is evidence of uncertainty and cannot trigger another request',async()=>{
  const body = myauto+'<a rel="next" href="/en/main?page=3">3</a><link rel="last" href="https://foreign.invalid/en/main?page=999">';
  const f = fixture({'myauto-list':{body}}),saved = await collectGeorgiaSourceObservations(f.input),item = saved.observations[0];
  assert.equal(f.calls.length,2);assert.equal(item.evidence.pagination.nextLinkedPage,null);
  assert.equal(item.evidence.pagination.foreignNavigationLinks,1);assert.ok(item.reasons.includes('conflicting_navigation_markers'));
  assert.equal(item.evidence.pagination.pageCount,null);
});

test('transport and body-read failures are independent, sanitized, and never written as empty raw bodies',async t=>{
  for (const failure of ['request','body']) await t.test(failure,async()=>{
    const f = fixture({request:async source => {
      if (source.route === 'autopapa-list') return new Response(autopapa,{headers:{'content-type':'text/html'}});
      if (failure === 'request') throw Error('PRIVATE transport credentials');
      return {status:200,headers:new Headers({'content-type':'text/html'}),arrayBuffer:async()=>{throw Error('PRIVATE partial response');}};
    }});
    const saved = await collectGeorgiaSourceObservations(f.input),first = saved.observations[0];
    assert.equal(f.calls.length,2);assert.equal(first.status,failure === 'request' ? 'request_failed' : 'response_read_failed');
    assert.equal(first.bytes,null);assert.equal(first.rawSha256,null);assert.equal(first.canonicalIdCount,null);
    assert.equal(f.values.has(rawKey(f,'myauto-list')),false);assert.equal(f.values.has(receiptKey(f,'myauto-list')),true);
    assert.equal(saved.observations[1].status,'listing_links_observed');assert.deepEqual(await reopen(f,saved),saved);
    assert.doesNotMatch(JSON.stringify(saved.observations),/PRIVATE|credentials/);
  });
});

test('disabled sources receive no GET or raw write, while another enabled source remains independent',async()=>{
  const f = fixture();f.input.assertAuthority = async id => id === 'autopapa_georgia_open';
  const saved = await collectGeorgiaSourceObservations(f.input);
  assert.equal(f.calls.length,1);assert.equal(saved.observations[0].status,'owner_disabled');
  assert.equal(saved.observations[0].requestAttempted,false);assert.equal(f.values.has(receiptKey(f,'myauto-list')),false);
  assert.equal(f.values.has(rawKey(f,'myauto-list')),false);assert.deepEqual(await reopen(f,saved),saved);
  const allOff = fixture();allOff.input.assertAuthority = async()=>false;
  await assert.rejects(collectGeorgiaSourceObservations(allOff.input),/all_sources_disabled/);
  assert.equal(allOff.calls.length,0);assert.equal(allOff.creates.length,0);
});

test('storage privacy and exact raw retention failures prevent later source access',async t=>{
  await t.test('privacy',async()=>{
    const f = fixture();f.storage.assertPrivateBucket = async()=>false;
    await assert.rejects(collectGeorgiaSourceObservations(f.input),/private_bucket/);assert.equal(f.calls.length,0);
  });
  await t.test('raw mismatch',async()=>{
    const f = fixture(),read = f.storage.read;
    f.storage.read = async key => key.includes('/raw/') ? Buffer.from('changed') : read(key);
    await assert.rejects(collectGeorgiaSourceObservations(f.input),/immutable_readback/);
    assert.equal(f.calls.length,1);assert.equal(f.values.has(receiptKey(f,'myauto-list')),false);
    assert.equal(f.values.has(f.storage.root+'collection.json'),false);
  });
});

test('one conditional PUT per object settles lost acknowledgement but never restarts a native observation',async()=>{
  const f = fixture(),create = f.storage.create;
  f.storage.create = async(...args)=>{await create(...args);throw Error('lost acknowledgement');};
  const saved = await collectGeorgiaSourceObservations(f.input);
  assert.equal(new Set(f.creates).size,f.creates.length);
  await assert.rejects(collectGeorgiaSourceObservations({...f.input,now:()=> '2026-12-06T00:00:00.000Z'}),/invocation_exists/);
  assert.equal(f.calls.length,2);assert.deepEqual(await reopen(f,saved),saved);
});

test('reopening rejects changed raw bodies, foreign native revisions, extra fields and resealed analysis',async t=>{
  await t.test('raw digest',async()=>{
    const f = fixture(),saved = await collectGeorgiaSourceObservations(f.input);
    f.values.set(rawKey(f,'myauto-list'),Buffer.from('changed'));
    await assert.rejects(reopen(f,saved),/raw_changed/);
  });
  await t.test('revision',async()=>{
    const f = fixture(),saved = await collectGeorgiaSourceObservations(f.input);
    await assert.rejects(openGeorgiaSourceObservations({identity:{...identity,revision:'b'.repeat(40)},storage:f.storage,
      expectedCollection:saved.collection}),/record_identity/);
  });
  for (const name of ['extra field','analysis']) await t.test(name,async()=>{
    const f = fixture(),saved = await collectGeorgiaSourceObservations(f.input),key = receiptKey(f,'myauto-list');
    const receipt = JSON.parse(f.values.get(key));
    if (name === 'extra field') receipt.privatePayload = 'PRIVATE';else receipt.analysis.canonicalIdCount = 999;
    const bytes = encoded(receipt);f.values.set(key,bytes);
    const collection = JSON.parse(f.values.get(saved.collection.key));collection.sources[0].receipt = {key,bytes:bytes.length,sha256:digest(bytes)};
    const collectionBytes = encoded(collection);f.values.set(saved.collection.key,collectionBytes);
    await assert.rejects(reopen(f,{collection:{...saved.collection,bytes:collectionBytes.length,sha256:digest(collectionBytes)}}),
      name === 'extra field' ? /record_identity/ : /analysis_changed/);
  });
});

test('a regressing observation clock fails without sealing a successful result',async()=>{
  const f = fixture();let tick = Date.parse('2026-12-05T16:00:00.000Z');f.input.now = ()=>new Date(tick--).toISOString();
  await assert.rejects(collectGeorgiaSourceObservations(f.input),/clock_regressed/);
  assert.equal(f.calls.length,0);assert.equal(f.values.has(f.storage.root+'collection.json'),false);
});

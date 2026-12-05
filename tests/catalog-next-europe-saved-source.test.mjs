import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {retainEuropeSourceResponse,iterateEuropeSavedSourceRows,openEuropeSavedSourceResponse}
  from '../scripts/catalog-next/europe-saved-source.mjs';
import {europeRawSourcePageKey} from '../scripts/catalog-next/europe-source-contract.mjs';
import {buildEuropeSearchRequest,buildEuropeDetailRequest} from '../scripts/catalog-next/europe-source-request.mjs';

const policy = JSON.parse(fs.readFileSync(new URL('../.github/operations/catalog-next/europe-source-policy.json',import.meta.url)));
const owner = {runId:'501',attempt:'1'};
const routeId = 'first-registration-2015-plus';
const receivedAt = '2026-12-05T01:00:00.000Z',retainedAt = '2026-12-05T01:00:01.000Z',parsedAt = '2026-12-05T01:00:02.000Z';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => Buffer.from(JSON.stringify(value) + '\n');
const sourceRow = (id,extra = {}) => ({id,make:'Volkswagen',model:'Taigo',
  attr:{fr:'05/2025',cc:'999 ccm',pw:'110 kW (150 PS)'},price:{grossAmount:23990,grossCurrency:'EUR'},...extra});
function request(kind = 'srp',extra = {}) {
  return {...(kind === 'srp' ? buildEuropeSearchRequest({policy,pageNumber:extra.pageNumber ?? 1})
    : buildEuropeDetailRequest({sourceOfferId:extra.sourceOfferId ?? '462337527'})),...extra};
}
function fixture({rows = [sourceRow('462337527')],payload,httpStatus = 200,contentType = 'application/json'} = {}) {
  const objects = new Map(),events = [];
  let nowCount = 0,authorityCount = 0;
  const storage = {
    async read(key) {events.push(['read',key]);return objects.has(key) ? Buffer.from(objects.get(key)) : null;},
    async create(key,bytes,condition) {
      events.push(['create',key]);assert.deepEqual(condition,{ifNoneMatch:'*'});
      if (objects.has(key)) throw Error('existing immutable object');
      objects.set(key,Buffer.from(bytes));
    },
  };
  const response = {status:httpStatus,contentType,receivedAt,
    bytes:encode(payload ?? {searchResults:{numPages:1,numResultsTotal:rows.length,items:rows}})};
  const input = {identity:owner,policy,request:request(),response,storage,
    assertAuthority:async () => {authorityCount++;},now:() => nowCount++ === 0 ? retainedAt : parsedAt};
  return {input,storage,objects,events,authorityCount:() => authorityCount};
}
async function savedRows(f,summary) {
  const rows = [];
  for await (const row of iterateEuropeSavedSourceRows({...f.input,expectedReceiptSha256:summary.receiptSha256})) rows.push(row);
  return rows;
}

test('verified open distinguishes empty success, refusal and invalid JSON without a second raw read',async () => {
  for (const [status,bytes,expected] of [
    [200,encode({searchResults:{items:[],numResultsTotal:0,numPages:0}}),'ready'],
    [403,Buffer.from('<html>Unavailable</html>'),'http_refused'],
    [200,Buffer.from('{unfinished'),'invalid_json'],
  ]) {
    const f=fixture(); f.input.response.status=status; f.input.response.bytes=bytes;
    const pin=await retainEuropeSourceResponse(f.input); f.events.length=0;
    const opened=await openEuropeSavedSourceResponse({...f.input,expectedReceiptSha256:pin.receiptSha256});
    assert.equal(opened.summary.status,expected); assert.equal(opened.summary.receiptSha256,pin.receiptSha256);
    assert.deepEqual([...opened.rows],[]); assert.deepEqual(f.events.map(([kind])=>kind),['read','read']);
    const rawKey=europeRawSourcePageKey(owner,routeId,1); f.objects.set(rawKey,Buffer.from('changed'));
    await assert.rejects(openEuropeSavedSourceResponse({...f.input,expectedReceiptSha256:pin.receiptSha256}),/raw_missing_or_changed/);
  }
});

test('raw bytes are conditionally retained and exactly read back before JSON decoding; no complete-market claim',async () => {
  const f = fixture(),originalParse = JSON.parse,rawKey = europeRawSourcePageKey(owner,routeId,1);
  let bodyParseCount = 0;
  JSON.parse = function(text,...args) {
    if (String(text).includes('"searchResults"')) {
      bodyParseCount++;
      assert.deepEqual(f.events.slice(0,3),[
        ['read','catalog/market-rebuild/v1/europe/runs/501/1/source/response-receipts/srp/' + routeId + '/1.json'],
        ['create',rawKey],['read',rawKey],
      ]);
    }
    return originalParse(text,...args);
  };
  let summary;
  try {summary = await retainEuropeSourceResponse(f.input);} finally {JSON.parse = originalParse;}
  assert.equal(bodyParseCount,1);
  assert.deepEqual(f.objects.get(rawKey),f.input.response.bytes);
  assert.equal(summary.rowCount,1);assert.equal(summary.rawRetained,true);
  assert.equal(summary.sourceCompleteness,false);assert.equal(summary.publicationAuthority,false);
  assert.equal(summary.withdrawalAuthority,false);
  assert.equal(summary.receivedAt,receivedAt);assert.equal(summary.retainedAt,retainedAt);
  assert.equal(summary.parsedAt,parsedAt);assert.equal(f.events.filter(([kind])=>kind==='create').length,2);
  const [row] = await savedRows(f,summary);
  assert.equal(row.offerId,hash('mobile_de_open:462337527').slice(0,24));
  assert.equal(row.disposition,'retained_for_preparation');
  assert.equal(row.receivedAt,receivedAt);
});

test('missing price/year, malformed rows, duplicates and pre-2015 rows are retained with explicit reasons',async () => {
  const originals = [
    sourceRow('462337527'),
    sourceRow('462337528',{price:{grossAmount:0},attr:{cc:'6000 ccm',pw:'800 kW (1088 PS)'}}),
    sourceRow('462337529',{attr:{fr:'04/2014'},price:{}}),
    sourceRow('462337530',{attr:{fr:'2015'},price:{grossAmount:null}}),
    sourceRow('462337531',{id:'../unsafe',attr:{fr:'2016'}}),
    null,
    sourceRow('462337527',{price:{grossAmount:123}}),
    sourceRow(462337532,{firstRegistration:'2023',attr:{fr:'2024'}}),
  ];
  const f = fixture({rows:originals}),summary = await retainEuropeSourceResponse(f.input),rows = await savedRows(f,summary);
  assert.equal(summary.rowCount,8);assert.equal(summary.uniqueSourceIds,5);
  assert.deepEqual(rows.map(row=>row.raw),originals);
  assert.deepEqual(rows.map(row=>row.disposition),[
    'retained_for_preparation','retained_unknown_year','retained_outside_year','retained_for_preparation',
    'retained_invalid_row','retained_invalid_row','retained_duplicate','retained_unknown_year',
  ]);
  assert.deepEqual(rows[1].issues,['year_missing','positive_price_missing']);
  assert.deepEqual(rows[4].issues,['source_id_invalid']);assert.equal(rows[4].offerId,null);
  assert.deepEqual(rows[7].issues,['year_conflict']);assert.equal(rows[7].registrationYear,null);
  assert.equal(rows[3].registrationYear,2015);
});

test('high power, all displacements and future explicit years are not silently capped',async () => {
  const rows = [sourceRow('462337527',{attr:{fr:'2099',cc:'7000 ccm',pw:'2000 kW (2719 PS)'}}),
    sourceRow('462337528',{attr:{fr:'2015'},price:{grossAmount:0}})];
  const f = fixture({rows}),summary = await retainEuropeSourceResponse(f.input);
  assert.deepEqual((await savedRows(f,summary)).map(row=>row.disposition),[
    'retained_for_preparation','retained_for_preparation',
  ]);
});

test('invalid JSON, invalid UTF-8 and empty bodies remain stored without manufactured rows',async t => {
  for (const [name,bytes,status] of [['json',Buffer.from('{"searchResults":'),'invalid_json'],
    ['utf8',Buffer.from([0xc3,0x28]),'invalid_utf8'],['empty',Buffer.alloc(0),'invalid_json']]) {
    await t.test(name,async () => {
      const f = fixture();f.input.response.bytes = bytes;
      const summary = await retainEuropeSourceResponse(f.input);
      assert.deepEqual(f.objects.get(europeRawSourcePageKey(owner,routeId,1)),bytes);
      assert.equal(summary.status,status);assert.equal(summary.rowCount,0);
      assert.deepEqual(await savedRows(f,summary),[]);
    });
  }
});

test('missing or impossible pagination keeps raw rows but never infers totals or completeness',async () => {
  const f = fixture({payload:{searchResults:{items:[sourceRow('462337527')]}}});
  const summary = await retainEuropeSourceResponse(f.input),rows = await savedRows(f,summary);
  assert.equal(summary.status,'pagination_metadata');assert.equal(summary.providerCount,null);
  assert.equal(summary.pageCount,null);assert.equal(rows.length,1);
  assert.equal(rows[0].responseStatus,'pagination_metadata');assert.equal(summary.sourceCompleteness,false);
});

test('HTTP refusal and declared provider errors are retained, never interpreted as an empty source',async () => {
  for (const [status,payload,expected] of [[403,{privateMarker:'do not print'},'http_refused'],
    [500,{error:'temporary'},'http_error'],[200,{error:{message:'blocked'}},'provider_error']]) {
    const f = fixture({httpStatus:status,payload}),summary = await retainEuropeSourceResponse(f.input);
    assert.equal(summary.status,expected);assert.equal(summary.sourceCompleteness,false);
    assert.equal(summary.withdrawalAuthority,false);assert.deepEqual(await savedRows(f,summary),[]);
    assert.equal(JSON.stringify(summary).includes('privateMarker'),false);
  }
});

test('lost create acknowledgements settle only by exact readback and never repeat the create',async () => {
  const f = fixture(),create = f.storage.create;
  f.storage.create = async (...args) => {await create(...args);throw Error('private transport failure');};
  const summary = await retainEuropeSourceResponse(f.input);
  assert.equal(summary.status,'ready');assert.equal(f.events.filter(([kind])=>kind==='create').length,2);
  assert.equal((await savedRows(f,summary)).length,1);
});

test('missing and conflicting raw writes stop before any parser or receipt; original errors stay private',async t => {
  for (const mode of ['missing','conflicting']) await t.test(mode,async () => {
    const f = fixture();
    f.storage.create = async (key,bytes) => {
      f.events.push(['create',key]);
      if (mode === 'conflicting') f.objects.set(key,Buffer.from('different retained bytes'));
      throw Error('SECRET_TRANSPORT_URL');
    };
    await assert.rejects(retainEuropeSourceResponse(f.input),
      {message:'europe_saved_source_readback_' + (mode === 'missing' ? 'missing' : 'conflict')});
    assert.equal(f.events.filter(([kind])=>kind==='create').length,1);
    assert.equal([...f.objects.keys()].some(key=>key.includes('response-receipts')),false);
  });
});

test('an unknown receipt write is not success when the raw object alone exists',async () => {
  const f = fixture(),create = f.storage.create;
  f.storage.create = async (...args) => {
    if (args[0].includes('response-receipts')) {f.events.push(['create',args[0]]);throw Error('lost receipt');}
    return create(...args);
  };
  await assert.rejects(retainEuropeSourceResponse(f.input),/readback_missing/);
  assert.equal(f.objects.has(europeRawSourcePageKey(owner,routeId,1)),true);
  assert.equal(f.events.filter(([kind])=>kind==='create').length,2);
});

test('reopening an identical captured response performs zero PUTs and preserves original observation dates',async () => {
  const f = fixture(),summary = await retainEuropeSourceResponse(f.input);
  f.events.length = 0;f.input.now = () => {throw Error('must not manufacture a newer observation');};
  assert.deepEqual(await retainEuropeSourceResponse(f.input),summary);
  assert.equal(f.events.some(([kind])=>kind==='create'),false);
  f.input.response.bytes = Buffer.from('a different response');
  await assert.rejects(retainEuropeSourceResponse(f.input),/existing_response_conflict/);
  assert.equal(f.events.some(([kind])=>kind==='create'),false);
});

test('input bytes cannot change while a storage await is pending',async () => {
  const f = fixture(),before = Buffer.from(f.input.response.bytes),read = f.storage.read;
  f.storage.read = async key => {f.input.response.bytes.fill(0);return read(key);};
  const summary = await retainEuropeSourceResponse(f.input);
  assert.equal(summary.status,'ready');
  assert.deepEqual(f.objects.get(europeRawSourcePageKey(owner,routeId,1)),before);
});

test('a pinned read rejects tampered raw bytes, receipts and a different scope/request without writes',async () => {
  const f = fixture(),summary = await retainEuropeSourceResponse(f.input);
  const rawKey = europeRawSourcePageKey(owner,routeId,1),raw = Buffer.from(f.objects.get(rawKey));
  f.events.length = 0;f.objects.set(rawKey,Buffer.from('changed'));
  await assert.rejects(savedRows(f,summary),/raw_missing_or_changed/);
  f.objects.set(rawKey,raw);
  const receipt = f.objects.get(summary.receiptKey);
  f.objects.set(summary.receiptKey,Buffer.from(receipt.toString().replace('"rowCount":1','"rowCount":2')));
  await assert.rejects(savedRows(f,summary),/receipt_missing_or_changed/);
  f.objects.set(summary.receiptKey,receipt);
  const changed = JSON.parse(receipt);changed.identity.runId = '999';
  f.objects.set(summary.receiptKey,encode(changed));
  await assert.rejects(savedRows(f,{...summary,receiptSha256:hash(encode(changed))}),/receipt_binding/);
  assert.equal(f.events.some(([kind])=>kind==='create'),false);
});

test('VIP details have a separate immutable key and must match their declared listing identity',async () => {
  for (const id of ['462337527','462337528']) {
    const f = fixture({payload:{ad:sourceRow(id)}});f.input.request = request('vip');
    const summary = await retainEuropeSourceResponse(f.input),[row] = await savedRows(f,summary);
    assert.equal(summary.status,id === '462337527' ? 'ready' : 'vip_identity_mismatch');
    assert.equal(row.disposition,id === '462337527' ? 'retained_detail' : 'retained_invalid_detail');
    assert.equal(f.objects.has('catalog/market-rebuild/v1/europe/runs/501/1/source/details/462337527.bin'),true);
    assert.equal(f.objects.has(europeRawSourcePageKey(owner,routeId,1)),false);
    assert.equal(summary.sourceCompleteness,false);
  }
});

test('unsafe storage paths, foreign URL origins and request identities fail before any storage access',async t => {
  const mutations = {
    route: f=>{f.input.request.routeId='../uae';},
    owner: f=>{f.input.identity={runId:'501/../../korea',attempt:'1'};},
    foreign: f=>{f.input.request.url=f.input.request.url.replace('www.mobile.de','127.0.0.1');},
    hostSuffix: f=>{f.input.request.url=f.input.request.url.replace('www.mobile.de','www.mobile.de.evil.test');},
    credentials: f=>{f.input.request.url=f.input.request.url.replace('https://','https://user:pass@');},
    innerOrigin: f=>{
      const url=new URL(f.input.request.url);url.searchParams.set('url','https://127.0.0.1/fahrzeuge/search.html');
      f.input.request.url=url.href;
    },
    wrongPage: f=>{f.input.request.pageNumber=2;},
    duplicateParameter: f=>{
      const url=new URL(f.input.request.url);url.searchParams.append('url',url.searchParams.get('url'));f.input.request.url=url.href;
    },
    vipPath: f=>{f.input.request=request('vip');f.input.request.sourceOfferId='../../korea';},
    vipMismatch: f=>{f.input.request=request('vip');f.input.request.sourceOfferId='462337528';},
  };
  for (const [name,mutate] of Object.entries(mutations)) await t.test(name,async () => {
    const f=fixture();mutate(f);await assert.rejects(retainEuropeSourceResponse(f.input),/europe_(?:saved_)?source_/);
    assert.equal(f.events.length,0);
  });
});

test('a revoked write authority blocks the first create or the following receipt without retries',async () => {
  const denied = fixture();denied.input.assertAuthority=async()=>false;
  await assert.rejects(retainEuropeSourceResponse(denied.input),/authority/);
  assert.equal(denied.events.length,0);
  const f=fixture();let calls=0;
  f.input.assertAuthority=async()=>++calls < 3;
  await assert.rejects(retainEuropeSourceResponse(f.input),/authority/);
  assert.equal(f.events.filter(([kind])=>kind==='create').length,1);
  assert.equal(f.objects.has(europeRawSourcePageKey(owner,routeId,1)),true);
  assert.equal([...f.objects.keys()].some(key=>key.includes('response-receipts')),false);
});

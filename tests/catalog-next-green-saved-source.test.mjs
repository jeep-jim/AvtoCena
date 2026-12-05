import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {collectGreenSavedSource,openGreenSavedSource,greenSavedSourceRoot,
  GREEN_SOURCE_PAGE_SIZE} from '../scripts/catalog-next/green-saved-source.mjs';
import {GREEN_ENDPOINT,GREEN_QUERY} from '../scripts/lib/akebono-green-source.mjs';

const owner = {runId:'123456',attempt:'1',revision:'a'.repeat(40)};
const digest = value => createHash('sha256').update(value).digest('hex');
const encoded = value => Buffer.from(JSON.stringify(value)+'\n');
const lot = id => ({id,isSold:false,location:'japan',subgroup:'auto'});
const calculator = {data:{params:{nodes:[{parameter:'automobile_freight',constant:'74000',paramGroupConditions:[]}]}}};
const payment = {data:{exchangeRate:{sell:'56.7',nominal:'100'}}};
const isoClock = () => {
  let tick = Date.parse('2026-12-05T14:00:00.000Z');
  return () => new Date(tick++).toISOString();
};
function memory(identity = owner) {
  const values = new Map(),creates = [],reads = [];
  const storage = {
    root:greenSavedSourceRoot(identity),
    async assertPrivateBucket() {},
    async read(key) { reads.push(key); return values.has(key) ? Buffer.from(values.get(key)) : null; },
    async create(key,bytes,condition) {
      assert.deepEqual(condition,{ifNoneMatch:'*'}); creates.push(key);
      if (values.has(key)) throw Error('existing');
      values.set(key,Buffer.from(bytes));
    },
  };
  return {storage,values,creates,reads};
}
function fixture(total = 51,overrides = {}) {
  const captured = memory(),calls = [],sourceBodies = new Set();
  const request = async (url,options) => {
    const body = JSON.parse(options.body); calls.push({url,options,body});
    let payload,type = 'application/json',status = 200;
    if (url === GREEN_ENDPOINT) {
      const offset = body.variables.offset;
      payload = {data:{lotsPaginatedList:{totalCount:total,
        items:Array.from({length:Math.max(0,Math.min(GREEN_SOURCE_PAGE_SIZE,total-offset))},(_,i)=>lot(offset+i+1))}}};
      if (overrides.stock) ({payload = payload,status = status,type = type} = overrides.stock({payload,offset,calls}) ?? {});
    } else if (url.includes('/auto/calculator')) payload = overrides.calculator ?? calculator;
    else if (url.includes('/exchange-rate/')) payload = overrides.payment ?? payment;
    else throw Error('unexpected request');
    const bytes = Buffer.from(typeof payload === 'string' ? payload : JSON.stringify(payload));
    sourceBodies.add(bytes.toString('hex'));
    return {status,headers:new Headers({'Content-Type':type}),
      arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),
      json:()=>{throw Error('response.json must never be used');}};
  };
  const input = {identity:owner,storage:captured.storage,assertAuthority:async()=>true,request,now:isoClock(),pause:async()=>{}};
  return {...captured,calls,sourceBodies,input};
}
const collectionKey = f => f.storage.root+'collection.json';
const receiptKey = (f,route,sequence = 1) => f.storage.root+'response-receipts/'+route+'/'+sequence+'.json';
const rawKey = (f,route,sequence = 1) => f.storage.root+'raw/'+route+'/'+sequence+'.bin';
function replaceRecord(f,key,change) {
  const value = JSON.parse(f.values.get(key));change(value);
  const bytes = encoded(value);f.values.set(key,bytes);return digest(bytes);
}
async function open(f,summary) {
  return openGreenSavedSource({identity:owner,storage:f.storage,expectedCollectionSha256:summary.collection.sha256});
}

test('captures every declared page and raw row, then reopens without requests or writes',async()=>{
  const f = fixture(61,{stock:({payload,offset})=>{
    if(offset === 0) payload.data.lotsPaginatedList.items[0] = {...lot('9007199254740993123'),priceInJapan:'unknown',year:null,media:[]};
    return {payload};
  }});
  const result = await collectGreenSavedSource(f.input);
  assert.equal(result.captureComplete,true);assert.equal(result.sourceCount,61);assert.equal(result.pageCount,2);
  assert.equal(result.paginationProof.uniqueSourceIds,61);assert.equal(result.paginationProof.upstreamAtomicSnapshot,false);
  assert.equal(result.sourceCompleteness,false);assert.equal(result.publicationAuthority,false);assert.equal(result.withdrawalAuthority,false);
  assert.equal(result.invoiceTerms.cifFreightJpy,74000);
  assert.deepEqual(result.invoiceTerms.paymentQuote,{sell:56.7,nominal:100,
    fetchedAt:JSON.parse(f.values.get(receiptKey(f,'green-payment-rate'))).receivedAt});
  const stockCalls = f.calls.filter(c=>c.url === GREEN_ENDPOINT);
  assert.deepEqual(stockCalls.map(c=>c.body.variables.offset),[0,50]);
  assert.ok(stockCalls.every(c=>c.body.query === GREEN_QUERY && c.body.variables.first === 50));
  assert.deepEqual(stockCalls[0].body.variables.filter,{objectPartner:{objectTypes:['auto'],isSold:false,awaiting:false}});
  const counts = {calls:f.calls.length,creates:f.creates.length};
  const reopened = await open(f,result),rows = [];
  for await (const page of reopened.pages) rows.push(...page.items);
  assert.equal(rows.length,61);assert.equal(rows[0].year,null);assert.equal(rows[0].priceInJapan,'unknown');
  assert.equal(rows[0].id,'9007199254740993123');
  assert.deepEqual(rows[0].media,[]);assert.equal(rows.at(-1).id,61);
  assert.deepEqual({calls:f.calls.length,creates:f.creates.length},counts);
  assert.equal(reopened.sourceObservedAt,result.sourceObservedAt);
});

test('raw bytes and exact readback precede every source TextDecoder call',async()=>{
  const f = fixture(1),readbackBodies = new Set(),originalRead = f.storage.read;
  f.storage.read = async key => {
    const bytes = await originalRead(key);
    if(key.includes('/raw/') && bytes) readbackBodies.add(bytes.toString('hex'));
    return bytes;
  };
  const Original = globalThis.TextDecoder;
  globalThis.TextDecoder = class extends Original {
    decode(bytes,options) {
      const key = Buffer.from(bytes).toString('hex');
      if(f.sourceBodies.has(key)) assert.ok(readbackBodies.has(key),'source decoded before verified raw retention');
      return super.decode(bytes,options);
    }
  };
  try { await collectGreenSavedSource(f.input); }
  finally { globalThis.TextDecoder = Original; }
  assert.equal(readbackBodies.size,3);
});

test('a valid empty complete inventory is not an HTTP/refusal failure',async()=>{
  const f = fixture(0),result = await collectGreenSavedSource(f.input);
  assert.equal(result.sourceCount,0);assert.equal(result.pageCount,1);assert.equal(result.captureComplete,true);
  assert.equal(result.paginationProof.terminalRows,0);
  const saved = await open(f,result),pages = [];
  for await(const page of saved.pages) pages.push(page);
  assert.equal(pages.length,1);assert.deepEqual(pages[0].items,[]);
});

for(const status of [401,403,429]) test(`HTTP ${status} is retained once and stops before completion`,async()=>{
  const f = fixture(1,{stock:()=>({payload:'Access denied',status,type:'text/html'})});
  await assert.rejects(collectGreenSavedSource(f.input),/green_saved_source_access_refused/);
  assert.equal(f.calls.filter(c=>c.url === GREEN_ENDPOINT).length,1);
  assert.equal(f.values.get(rawKey(f,'green-stock')).toString(),'Access denied');
  assert.equal(JSON.parse(f.values.get(receiptKey(f,'green-stock'))).httpStatus,status);
  assert.equal(JSON.parse(f.values.get(receiptKey(f,'green-stock'))).parseStatus,'http_refused');
  assert.equal(f.values.has(collectionKey(f)),false);
});

test('changed count and a short page leave raw evidence but cannot finish',async t=>{
  await t.test('count changes on later page',async()=>{
    const f = fixture(51,{stock:({payload,offset})=>{
      if(offset)payload.data.lotsPaginatedList.totalCount = 52;
      return {payload};
    }});
    await assert.rejects(collectGreenSavedSource(f.input),/inventory_changed_during_scan/);
    assert.ok(f.values.has(rawKey(f,'green-stock',2)));assert.equal(f.values.has(collectionKey(f)),false);
  });
  await t.test('first page is short',async()=>{
    const f = fixture(51,{stock:({payload})=>{payload.data.lotsPaginatedList.items.pop();return {payload};}});
    await assert.rejects(collectGreenSavedSource(f.input),/incomplete_page/);
    assert.ok(f.values.has(rawKey(f,'green-stock')));assert.equal(f.values.has(collectionKey(f)),false);
  });
});

test('duplicate, unsafe and noncanonical IDs, and non-stock rows cannot seal a scan',async t=>{
  for(const [name,value,reason] of [
    ['duplicate',1,'duplicate_source_id'],['unsafe number',Number.MAX_SAFE_INTEGER+1,'invalid_source_id'],
    ['noncanonical','00051','invalid_source_id'],['sold',{...lot(51),isSold:true},'unexpected_inventory'],
  ]) await t.test(name,async()=>{
    const f = fixture(51,{stock:({payload,offset})=>{
      if(offset)payload.data.lotsPaginatedList.items[0] = typeof value === 'object' ? value : lot(value);
      return {payload};
    }});
    await assert.rejects(collectGreenSavedSource(f.input),new RegExp(reason));
    assert.ok(f.values.has(rawKey(f,'green-stock',2)));assert.equal(f.values.has(collectionKey(f)),false);
  });
});

test('invalid JSON is retained before parsing fails',async()=>{
  const f = fixture(1,{stock:()=>({payload:'{"data":',status:200,type:'application/json'})});
  await assert.rejects(collectGreenSavedSource(f.input),/invalid_json/);
  assert.equal(f.values.get(rawKey(f,'green-stock')).toString(),'{"data":');
  assert.equal(JSON.parse(f.values.get(receiptKey(f,'green-stock'))).parseStatus,'invalid_json');
  assert.equal(f.values.has(collectionKey(f)),false);
});

test('GraphQL errors on HTTP 200 are retained and cannot look like empty success',async()=>{
  const f = fixture(0,{stock:()=>({payload:{data:{lotsPaginatedList:{totalCount:0,items:[]}},
    errors:[{message:'source could not complete the query'}]}})});
  await assert.rejects(collectGreenSavedSource(f.input),/graphql_errors/);
  assert.ok(f.values.has(rawKey(f,'green-stock')));assert.equal(f.values.has(collectionKey(f)),false);
});

test('conditional freight and absent payment values remain raw and do not invent invoice terms',async t=>{
  await t.test('conditional freight',async()=>{
    const f = fixture(1,{calculator:{data:{params:{nodes:[{parameter:'automobile_freight',constant:0,paramGroupConditions:[{value:10}]}]}}}});
    await assert.rejects(collectGreenSavedSource(f.input),/conditional_freight/);
    assert.ok(f.values.has(rawKey(f,'green-calculator')));assert.equal(f.calls.length,1);
  });
  await t.test('absent rate',async()=>{
    const f = fixture(1,{payment:{data:{exchangeRate:{sell:null,nominal:100}}}});
    await assert.rejects(collectGreenSavedSource(f.input),/payment_quote/);
    assert.ok(f.values.has(rawKey(f,'green-payment-rate')));assert.equal(f.calls.length,2);
  });
});

test('an existing invocation cannot be restarted with a new observation date',async()=>{
  const f = fixture(1),result = await collectGreenSavedSource(f.input),before = f.calls.length;
  await assert.rejects(collectGreenSavedSource({...f.input,now:()=> '2026-12-06T00:00:00.000Z'}),/invocation_exists/);
  assert.equal(f.calls.length,before);assert.equal((await open(f,result)).sourceObservedAt,result.sourceObservedAt);
});

test('each immutable write is attempted once even when its acknowledgement is lost',async()=>{
  const f = fixture(1),create = f.storage.create;
  f.storage.create = async (...args) => { await create(...args);throw Error('lost acknowledgement'); };
  const result = await collectGreenSavedSource(f.input);
  assert.equal(result.captureComplete,true);assert.equal(new Set(f.creates).size,f.creates.length);
});

test('raw readback mismatch stops before parsing or a later request',async()=>{
  const f = fixture(1),read = f.storage.read;
  f.storage.read = async key => key.includes('/raw/') ? Buffer.from('altered bytes') : read(key);
  await assert.rejects(collectGreenSavedSource(f.input),/immutable_readback/);
  assert.equal(f.calls.length,1);assert.equal(f.values.has(collectionKey(f)),false);
  assert.equal(f.values.has(receiptKey(f,'green-calculator')),false);
});

test('private bucket and authority checks precede all source requests',async t=>{
  await t.test('public or unknown bucket',async()=>{
    const f = fixture(1);f.storage.assertPrivateBucket = async()=>false;
    await assert.rejects(collectGreenSavedSource(f.input),/private_bucket/);
    assert.equal(f.calls.length,0);assert.equal(f.creates.length,0);
  });
  await t.test('lost authority',async()=>{
    const f = fixture(1);f.input.assertAuthority = async()=>false;
    await assert.rejects(collectGreenSavedSource(f.input),/authority/);
    assert.equal(f.calls.length,0);assert.equal(f.creates.length,0);
  });
});

test('reopening checks raw corruption and current expected native identity',async t=>{
  await t.test('corrupt raw',async()=>{
    const f = fixture(1),result = await collectGreenSavedSource(f.input);
    f.values.set(rawKey(f,'green-stock'),Buffer.from('{}'));
    await assert.rejects(open(f,result),/raw_missing_or_changed/);
  });
  await t.test('other revision with same namespace',async()=>{
    const f = fixture(1),result = await collectGreenSavedSource(f.input);
    await assert.rejects(openGreenSavedSource({identity:{...owner,revision:'b'.repeat(40)},storage:f.storage,
      expectedCollectionSha256:result.collection.sha256}),/saved_identity/);
  });
});

test('resealed old response dates, missing pages and extra record fields are rejected',async t=>{
  await t.test('old observation cannot be made fresh by finish date',async()=>{
    const f = fixture(1),result = await collectGreenSavedSource(f.input);
    const receiptSha = replaceRecord(f,receiptKey(f,'green-stock'),r=>{r.receivedAt='2026-11-01T00:00:00.000Z';});
    const collectionSha = replaceRecord(f,collectionKey(f),r=>{r.responses[2].receiptSha256=receiptSha;});
    await assert.rejects(open(f,{collection:{sha256:collectionSha}}),/response_chronology/);
    assert.ok(result.sourceObservedAt.startsWith('2026-12-05'));
  });
  await t.test('omitted last page',async()=>{
    const f = fixture(51);await collectGreenSavedSource(f.input);
    const sha = replaceRecord(f,collectionKey(f),r=>{r.responses.pop();});
    await assert.rejects(open(f,{collection:{sha256:sha}}),/pagination_reconciliation/);
  });
  await t.test('unknown own-record field',async()=>{
    const f = fixture(1);await collectGreenSavedSource(f.input);
    const sha = replaceRecord(f,collectionKey(f),r=>{r.allowPublish=true;});
    await assert.rejects(open(f,{collection:{sha256:sha}}),/saved_record_fields/);
  });
});

test('streamed reread detects changes after complete verification',async()=>{
  const f = fixture(1),result = await collectGreenSavedSource(f.input),saved = await open(f,result);
  f.values.set(rawKey(f,'green-stock'),Buffer.from('changed after open'));
  await assert.rejects(saved.pages.next(),/raw_missing_or_changed/);
});

test('a regressing capture clock cannot produce a completed collection',async()=>{
  const f = fixture(1);let calls=0;
  f.input.now = () => ++calls < 3 ? '2026-12-05T14:00:01.000Z' : '2026-12-05T14:00:00.000Z';
  await assert.rejects(collectGreenSavedSource(f.input),/clock_regressed/);
  assert.equal(f.values.has(collectionKey(f)),false);
});

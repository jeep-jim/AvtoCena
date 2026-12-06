import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {collectEuropeSourcePages} from '../scripts/catalog-next/europe-source-collector.mjs';
import {openEuropeSavedSourceResponse} from '../scripts/catalog-next/europe-saved-source.mjs';
import {buildEuropeSearchRequest} from '../scripts/catalog-next/europe-source-request.mjs';
import {europeRawSourcePageKey} from '../scripts/catalog-next/europe-source-contract.mjs';

const template = JSON.parse(fs.readFileSync(new URL('../.github/operations/catalog-next/europe-source-policy.json',import.meta.url)));
const owner = {runId:'912',attempt:'1'},routeId = 'first-registration-2015-plus';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => Buffer.from(JSON.stringify(value) + '\n');
const row = (id,extra={}) => ({id,attr:{fr:'2015'},price:{grossAmount:12345},...extra});
function fixture(pages = [[row('101'),row('102')],[row('103')]],{total=3,numPages=pages.length}={}) {
  const objects=new Map(),events=[],requests=[],policy=structuredClone(template),identity={...owner};
  let ticks=Date.parse('2026-12-06T01:00:00.000Z'),active=true,authorityCalls=0;
  const now=()=>new Date(ticks++).toISOString();
  const storage={
    async read(key){events.push(['read',key]);return objects.has(key)?Buffer.from(objects.get(key)):null;},
    async create(key,bytes,condition){
      assert.equal(active,true,'a create must still have the lease');assert.deepEqual(condition,{ifNoneMatch:'*'});
      assert.equal(events.at(-1)?.[0],'authority','every write has its own fresh fence');
      events.push(['create',key]);assert(!objects.has(key));objects.set(key,Buffer.from(bytes));
    },
  };
  const input={identity,policy,storage,now,
    async assertAuthority(){authorityCalls++;events.push(['authority']);return active;},
    async receive(request){
      assert.equal(events.at(-1)?.[0],'authority','each source operation has its own fresh fence');
      assert(Object.isFrozen(request));requests.push(request);events.push(['receive',request.pageNumber]);
      return {status:200,contentType:'application/json',receivedAt:now(),
        bytes:encode({searchResults:{items:pages[request.pageNumber-1],numPages,numResultsTotal:total}})};
    },
  };
  return {input,objects,events,requests,now,lose:()=>{active=false;},authorityCalls:()=>authorityCalls};
}
const rawKey=page=>europeRawSourcePageKey(owner,routeId,page);
const receiptKey=page=>'catalog/market-rebuild/v1/europe/runs/912/1/source/response-receipts/srp/'+routeId+'/'+page+'.json';

test('sequential declared pages retain exact bytes before decode, then replay every original pin',async()=>{
  const f=fixture(),parse=JSON.parse;let parses=0;
  JSON.parse=function(text,...args){
    if(String(text).includes('"searchResults"')){
      parses++;assert.equal(f.events.at(-2)?.[0],'read');
      // Retention calls authority immediately after raw readback. Replay does
      // not: in that phase the last event itself is the verified raw read.
      const read=f.events.at(-1)?.[0]==='read'?f.events.at(-1):f.events.at(-2);
      assert(read[1].endsWith('.bin'));assert(f.objects.has(read[1]));
    }
    return parse(text,...args);
  };
  let result;
  try{result=await collectEuropeSourcePages(f.input);}finally{JSON.parse=parse;}
  assert.equal(parses,4);assert.deepEqual(f.requests.map(r=>r.pageNumber),[1,2]);
  assert(f.events.findIndex(e=>e[0]==='create'&&e[1]===receiptKey(1))<f.events.findIndex(e=>e[0]==='receive'&&e[1]===2));
  assert.equal(f.events.filter(e=>e[0]==='create').length,4);
  assert.equal(result.capturedPages,2);assert.equal(result.replayedPages,2);assert.equal(result.rawRows,3);
  assert.equal(result.uniqueSourceRows,3);assert.equal(result.duplicateSourceOccurrences,0);
  assert.equal(result.declaredPaginationReplayComplete,true);assert.equal(result.status,'declared_pagination_replayed');
  for(const key of ['complete','sourceCompleteness','freshSourceAuthority','publicationAuthority','withdrawalAuthority'])assert.equal(result[key],false);
  assert.deepEqual(result.missingWitnesses,['partition_coverage','upstream_snapshot_consistency']);
  assert.equal(result.partitionCoverage,'unproven');assert.equal(result.upstreamSnapshotConsistency,'unproven');
  const {inventorySha256,...inventory}=result;assert.equal(inventorySha256,hash(JSON.stringify(inventory)));
  assert(Object.isFrozen(result)&&Object.isFrozen(result.pages)&&Object.isFrozen(result.pages[0])&&Object.isFrozen(result.responses[0].identity));
  for(const [index,pin] of result.pages.entries()){
    const saved=await openEuropeSavedSourceResponse({...f.input,request:f.requests[index],expectedReceiptSha256:pin.expectedReceiptSha256});
    assert.equal(saved.summary.receivedAt,result.responses[index].receivedAt);
    assert.equal(hash(f.objects.get(receiptKey(index+1))),pin.expectedReceiptSha256);
  }
});

test('unknown year/price, outside-year and high-power rows survive capture and original IDs/dates remain exact',async()=>{
  const original=[row('10000000000000000000001'),row('102',{attr:{fr:'2014'},price:{}}),
    row('103',{attr:{},price:{grossAmount:0}}),row('104',{attr:{fr:'2099',cc:'7000 ccm',pw:'2719 PS'},price:null})];
  const f=fixture([original],{total:4}),result=await collectEuropeSourcePages(f.input);
  const opened=await openEuropeSavedSourceResponse({...f.input,request:f.requests[0],expectedReceiptSha256:result.pages[0].expectedReceiptSha256});
  const saved=[...opened.rows];assert.deepEqual(saved.map(r=>r.raw),original);assert.equal(result.uniqueSourceRows,4);
  assert(saved.every(r=>r.receivedAt===result.responses[0].receivedAt));assert.equal(result.latestResponseObservedAt,saved[0].receivedAt);
  assert.equal(saved[0].sourceOfferId,original[0].id);assert.equal(saved[2].disposition,'retained_unknown_year');
  assert.equal(saved[1].disposition,'retained_outside_year');
});

test('a verified empty page is replayed once but has no withdrawal or full-source authority',async()=>{
  for(const numPages of [0,1]){
    const f=fixture([[]],{total:0,numPages}),result=await collectEuropeSourcePages(f.input);
    assert.equal(f.requests.length,1);assert.equal(result.rawRows,0);assert.equal(result.capturedPages,1);
    assert.equal(result.declaredPageCount,numPages);assert.equal(result.sourceCompleteness,false);assert.equal(result.withdrawalAuthority,false);
    assert.equal(f.objects.size,2);
  }
});

test('no source/page quota: more than 50000 source IDs are reconciled without changing the query',async()=>{
  const rows=Array.from({length:50001},(_,i)=>row(String(i+1))),f=fixture([rows],{total:rows.length});
  const result=await collectEuropeSourcePages(f.input);assert.equal(result.rawRows,50001);assert.equal(result.uniqueSourceRows,50001);
  assert.equal(f.requests[0].url,buildEuropeSearchRequest({policy:template,pageNumber:1}).url);
  for(const extra of [{maxPages:1},{limit:10},{sourceCompleteness:true}]){
    const invalid=fixture();await assert.rejects(collectEuropeSourcePages({...invalid.input,...extra}),/collector_arguments/);
    assert.equal(invalid.requests.length,0);assert.equal(invalid.objects.size,0);
  }
});

test('every raw occurrence of an overlapping ID is retained; reconciliation does not select a winner',async()=>{
  const pages=[[row('101'),row('102')],[row('102',{price:{grossAmount:99999}}),row('103')]];
  const f=fixture(pages),result=await collectEuropeSourcePages(f.input);
  assert.equal(result.rawRows,4);assert.equal(result.uniqueSourceRows,3);assert.equal(result.duplicateSourceOccurrences,1);
  for(let i=0;i<2;i++)assert.deepEqual(JSON.parse(f.objects.get(rawKey(i+1))).searchResults.items,pages[i]);
  assert.equal(result.sourceCompleteness,false);
});

test('every provider-advertised page is collected beyond a thousand pages without a caller limit',async()=>{
  const pages=Array.from({length:1001},(_,index)=>[row(String(index+1))]),f=fixture(pages,{total:pages.length});
  const result=await collectEuropeSourcePages(f.input);
  assert.equal(result.capturedPages,1001);assert.equal(result.replayedPages,1001);assert.equal(result.uniqueSourceRows,1001);
  assert.deepEqual(f.requests.map(value=>value.pageNumber),pages.map((_,index)=>index+1));
});

test('refusal, challenge, invalid bytes and provider errors stop after retaining that response with zero retries',async t=>{
  for(const [name,status,contentType,bytes,error] of [
    ['401',401,'application/json',encode({error:'denied'}),'http_refused'],
    ['403',403,'text/html',Buffer.from('<html>Access denied</html>'),'http_refused'],
    ['429',429,'application/json',encode({error:'wait'}),'http_refused'],
    ['500',500,'application/json',encode({error:'server'}),'http_error'],
    ['challenge',200,'text/html',Buffer.from('<html>Verify you are human. Enable JavaScript.</html>'),'content_type'],
    ['json challenge',200,'application/json',encode({url:'https://captcha.invalid/'}),'srp_schema'],
    ['invalid json',200,'application/json',Buffer.from('{unfinished'),'invalid_json'],
    ['invalid utf8',200,'application/json',Buffer.from([0xc3,0x28]),'invalid_utf8'],
    ['provider error',200,'application/json',encode({error:{message:'SECRET_ERROR'}}),'provider_error'],
  ])await t.test(name,async()=>{
    const f=fixture();f.input.receive=async request=>{f.requests.push(request);return {status,contentType,bytes,receivedAt:f.now()};};
    await assert.rejects(collectEuropeSourcePages(f.input),{message:'europe_source_collector_response_'+error});
    assert.equal(f.requests.length,1);assert.equal(f.objects.size,2);assert.deepEqual(f.objects.get(rawKey(1)),bytes);
  });
});

test('transport failure is redacted and cannot become empty success or trigger a retry',async()=>{
  const f=fixture();f.input.receive=async request=>{f.requests.push(request);throw Error('SECRET_TRANSPORT_URL');};
  await assert.rejects(collectEuropeSourcePages(f.input),{message:'europe_source_collector_receive_failed'});
  assert.equal(f.requests.length,1);assert.equal(f.objects.size,0);
});

test('changed totals, missing pagination, a truncated final page and repeated pages never return completion',async t=>{
  await t.test('changed count',async()=>{
    const f=fixture(),receive=f.input.receive;f.input.receive=async request=>{
      const response=await receive(request);if(request.pageNumber===2){const j=JSON.parse(response.bytes);j.searchResults.numResultsTotal=4;response.bytes=encode(j);}return response;
    };
    await assert.rejects(collectEuropeSourcePages(f.input),/pagination_changed/);assert.equal(f.objects.size,4);assert.equal(f.requests.length,2);
  });
  await t.test('missing count',async()=>{
    const f=fixture(),receive=f.input.receive;f.input.receive=async request=>{
      const response=await receive(request),j=JSON.parse(response.bytes);delete j.searchResults.numPages;response.bytes=encode(j);return response;
    };
    await assert.rejects(collectEuropeSourcePages(f.input),/response_pagination_metadata/);assert.equal(f.objects.size,2);
  });
  await t.test('missing final IDs',async()=>{
    const f=fixture([[row('101')],[row('102')]]);await assert.rejects(collectEuropeSourcePages(f.input),/source_count_mismatch/);assert.equal(f.objects.size,4);
  });
  await t.test('identical page',async()=>{
    const f=fixture([[row('101'),row('102')],[row('101'),row('102')]]);await assert.rejects(collectEuropeSourcePages(f.input),/repeated_page/);assert.equal(f.objects.size,4);
  });
  await t.test('reordered replay',async()=>{
    const f=fixture([[row('101'),row('102')],[row('102'),row('101')]]);await assert.rejects(collectEuropeSourcePages(f.input),/repeated_listing_page/);assert.equal(f.objects.size,4);
  });
  await t.test('unidentifiable raw row',async()=>{
    const f=fixture([[row('101'),null]],{total:2});await assert.rejects(collectEuropeSourcePages(f.input),/source_identity_missing/);
    assert.equal(JSON.parse(f.objects.get(rawKey(1))).searchResults.items[1],null);
  });
});

test('authority loss before receive, between raw and receipt, and after final replay never completes',async()=>{
  const before=fixture();before.lose();await assert.rejects(collectEuropeSourcePages(before.input),/collector_authority/);
  assert.equal(before.requests.length,0);assert.equal(before.objects.size,0);
  const between=fixture(),create=between.input.storage.create;
  between.input.storage.create=async(...args)=>{await create(...args);between.lose();};
  await assert.rejects(collectEuropeSourcePages(between.input),/authority/);assert.equal(between.objects.size,1);assert.equal(between.requests.length,1);
  const after=fixture(),read=after.input.storage.read;let lastReads=0;
  after.input.storage.read=async key=>{const bytes=await read(key);if(key===rawKey(2)&&++lastReads===2)after.lose();return bytes;};
  await assert.rejects(collectEuropeSourcePages(after.input),/collector_authority/);assert.equal(after.objects.size,4);
});

test('pinned raw or receipt changes during final replay fail without producing an inventory',async()=>{
  for(const target of [rawKey(1),receiptKey(1)]){
    const f=fixture(),receive=f.input.receive;f.input.receive=async request=>{
      const response=await receive(request);if(request.pageNumber===2)f.objects.set(target,Buffer.from('changed immutable object'));return response;
    };
    await assert.rejects(collectEuropeSourcePages(f.input),/missing_or_changed/);assert.equal(f.requests.length,2);
  }
});

test('lost create acknowledgement uses existing exact readback, with one write attempt per object',async()=>{
  const f=fixture(),create=f.input.storage.create;
  f.input.storage.create=async(...args)=>{await create(...args);throw Error('SECRET_LOST_ACK');};
  const result=await collectEuropeSourcePages(f.input);assert.equal(result.replayedPages,2);
  assert.equal(f.events.filter(e=>e[0]==='create').length,4);assert.equal(f.requests.length,2);
});

test('policy/identity/capabilities and returned response bytes are captured before async callbacks mutate their originals',async()=>{
  const f=fixture(),receive=f.input.receive,authority=f.input.assertAuthority;let pendingResponse;
  f.input.receive=async request=>{
    const response=await receive(request);pendingResponse=response;f.input.identity.runId='999';f.input.policy.scope.years.min=2020;
    f.input.receive=()=>{throw Error('must use captured receiver');};return response;
  };
  f.input.assertAuthority=async()=>{if(pendingResponse){pendingResponse.bytes.fill(0);pendingResponse.receivedAt='invalid';pendingResponse=null;}return authority();};
  const result=await collectEuropeSourcePages(f.input);assert.deepEqual(result.identity,owner);assert.equal(result.replayedPages,2);
  assert(f.requests.every(request=>request.url===buildEuropeSearchRequest({policy:template,pageNumber:request.pageNumber}).url));
  assert([...f.objects.keys()].every(key=>key.includes('/runs/912/1/')));
});

test('historical dates, reversed clocks and malformed transport shape cannot produce a fresh-source reference',async()=>{
  const f=fixture(),receive=f.input.receive;f.input.receive=async request=>({...await receive(request),receivedAt:'2026-11-17T00:00:00.000Z'});
  await assert.rejects(collectEuropeSourcePages(f.input),/observation_order/);assert.equal(f.objects.size,2);
  const reverse=fixture();let calls=0;reverse.input.now=()=>calls++===0?'2026-12-06T01:00:00.000Z':'2026-12-05T01:00:00.000Z';
  await assert.rejects(collectEuropeSourcePages(reverse.input),/clock_reversed/);assert.equal(reverse.objects.size,1);
  const malformed=fixture();malformed.input.receive=async()=>({status:200,bytes:Buffer.from('{}')});
  await assert.rejects(collectEuropeSourcePages(malformed.input),/collector_response/);assert.equal(malformed.objects.size,0);
});

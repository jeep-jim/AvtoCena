import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {EUROPE_SOURCE_ID,EUROPE_SOURCE_NAMESPACE,EUROPE_REFRESH_INTERVAL_MS,
  checkedEuropeSourceScope,europeSourceScopeSha256,europeSourceRefreshDue,
  europeRawSourcePageKey,validateEuropeSourceCompleteness} from '../scripts/catalog-next/europe-source-contract.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const clone = value => structuredClone(value);
const all = () => ({mode:'all'});
const scope = () => ({version:1,market:'europe',sourceId:'mobile_de_open',years:all(),powerHp:all(),engineCc:all()});
const owner = {runId:'501',attempt:'1'};
const start = '2026-12-05T00:00:00.000Z', received = '2026-12-05T00:00:01.000Z';
const retained = '2026-12-05T00:00:02.000Z', parsed = '2026-12-05T00:00:03.000Z', finish = '2026-12-05T00:01:00.000Z';
function page(number, ids, extra = {}) {
  const rawHash = hash('original SRP response ' + number);
  return {routeId:'cars',pageNumber:number,scopeSha256:europeSourceScopeSha256(scope()),providerCount:3,pageCount:2,
    hasNext:number < 2,truncated:false,receivedAt:received,parsedAt:parsed,
    raw:{storage:'reg',key:europeRawSourcePageKey(owner,'cars',number),bytes:200 + number,sha256:rawHash,
      readbackBytes:200 + number,readbackSha256:rawHash,retainedAt:retained},
    rawRowCount:ids.length,sourceIds:ids,...extra};
}
function capture() {
  return {version:1,kind:'europe-source-capture-v1',identity:owner,scope:scope(),startedAt:start,providerCount:3,
    routes:[{routeId:'cars',providerCount:3,pageCount:2}],pages:[page(1,['101','102']),page(2,['103'])],
    completion:{completed:true,providerCount:3,finishedAt:finish}};
}

test('selection is explicit for every dimension and preserves fractional hp and open bounds', () => {
  const input = scope(); input.years = {mode:'range',min:2010,max:null};
  input.powerHp = {mode:'range',min:null,max:160.5}; input.engineCc = {mode:'range',min:0,max:2000};
  const checked = checkedEuropeSourceScope(input);
  assert.deepEqual(checked,input); assert.ok(Object.isFrozen(checked.powerHp));
  const fingerprint = europeSourceScopeSha256(input); input.years.min = 2022;
  assert.notEqual(europeSourceScopeSha256(input),fingerprint); assert.equal(checked.years.min,2010);
  const reordered = {engineCc:checked.engineCc,powerHp:checked.powerHp,years:checked.years,
    sourceId:checked.sourceId,market:checked.market,version:1};
  assert.equal(europeSourceScopeSha256(reordered),fingerprint);
  for (const field of ['years','powerHp','engineCc']) {
    const absent = scope(); delete absent[field]; assert.throws(() => checkedEuropeSourceScope(absent), /europe_source_scope/);
    for (const value of [null,{}, {mode:'range',min:null,max:null},{mode:'range',min:10,max:2},
      {mode:'range',min:undefined,max:100},{mode:'all',min:2022}]) {
      const invalid = scope(); invalid[field] = value;
      assert.throws(() => checkedEuropeSourceScope(invalid), /europe_source_scope/);
    }
  }
  assert.throws(() => checkedEuropeSourceScope({...scope(),sourceId:'autoscout_europe_open'}), /europe_source_scope/);
  assert.throws(() => checkedEuropeSourceScope({...scope(),limit:50000}), /europe_source_scope/);
});

test('own namespace and rolling 48-hour due check do not share another market or calendar window', () => {
  assert.equal(EUROPE_SOURCE_ID,'mobile_de_open'); assert.equal(EUROPE_REFRESH_INTERVAL_MS,172800000);
  assert.equal(EUROPE_SOURCE_NAMESPACE,'catalog/market-rebuild/v1/europe/');
  const at = '2026-12-31T23:59:59.500Z';
  assert.equal(europeSourceRefreshDue({acceptedSourceObservedAt:at,now:'2027-01-02T23:59:59.499Z'}),false);
  assert.equal(europeSourceRefreshDue({acceptedSourceObservedAt:at,now:'2027-01-02T23:59:59.500Z'}),true);
  assert.equal(europeSourceRefreshDue({acceptedSourceObservedAt:null,now:start}),true);
  assert.throws(() => europeSourceRefreshDue({now:start}), /europe_source_timestamp/);
  assert.throws(() => europeSourceRefreshDue({acceptedSourceObservedAt:finish,now:start}), /source_from_future/);
  assert.throws(() => europeRawSourcePageKey(owner,'../korea',1), /raw_page_identity/);
  assert.throws(() => europeRawSourcePageKey({runId:'501',attempt:'0'},'cars',1), /identity/);
});

test('streamed raw listings reconcile before admission; unpriced and invalid technical rows remain source rows', () => {
  const rows = [{id:'101',price:10000,year:2024},{id:'102',price:null,year:null},{id:'103',price:-1,powerHp:'unknown'}];
  const input = capture(); input.pages = (function* () { yield page(1,rows.slice(0,2).map(x=>x.id)); yield page(2,[rows[2].id]); })();
  const result = validateEuropeSourceCompleteness(input);
  assert.equal(result.uniqueSourceRows,3); assert.equal(result.rawRows,3); assert.equal(result.capturedPages,2);
  assert.equal(result.declaredRoutesComplete,true); assert.equal(result.rawRetentionReceiptsReconciled,true);
  // Accounted declared pages are not proof of query universe or upstream isolation.
  assert.equal(result.sourceCompleteness,false); assert.equal(result.complete,false);
  assert.equal(result.publicationAuthority,false); assert.equal(result.withdrawalAuthority,false);
  const filtered = capture(); filtered.pages[0].sourceIds = ['101'];
  assert.throws(() => validateEuropeSourceCompleteness(filtered), /raw_row_accounting/);
});

test('missing, duplicate, reordered replay, truncated and changed-count pages cannot reconcile', async t => {
  const cases = [
    ['missing page', v=>v.pages.pop(), /missing_page/],
    ['duplicate page number', v=>v.pages.push(clone(v.pages[0])), /duplicate_page/],
    ['reordered replay with fresh HTML', v=>{v.pages[1].sourceIds=['102','101'];v.pages[1].rawRowCount=2;}, /repeated_page/],
    ['same raw response twice', v=>{v.pages[1].raw.sha256=v.pages[0].raw.sha256;v.pages[1].raw.readbackSha256=v.pages[0].raw.sha256;}, /repeated_page/],
    ['truncated provider page', v=>{v.pages[1].truncated=true;}, /page_truncated/],
    ['premature end flag', v=>{v.pages[0].hasNext=false;}, /page_truncated/],
    ['route count changes mid-crawl', v=>{v.pages[1].providerCount=4;}, /page_metadata_changed/],
    ['global count changes at finish', v=>{v.completion.providerCount=4;}, /provider_count_changed/],
    ['missing route', v=>{v.routes.push({routeId:'second',providerCount:1,pageCount:1});}, /missing_page/],
    ['same route twice', v=>{v.routes.push(clone(v.routes[0]));}, /route_identity/],
    ['foreign scope', v=>{v.pages[1].scopeSha256=hash('different owner selection');}, /page_identity/],
    ['missing source id', v=>{v.pages[1].sourceIds=[null];}, /source_identity_missing/],
  ];
  for (const [name, change, expected] of cases) await t.test(name,()=>{
    const input=capture();change(input);assert.throws(()=>validateEuropeSourceCompleteness(input),expected);
  });
});

test('missing provider counts, failed collection and caller completeness booleans fail closed', () => {
  for (const edit of [v=>{v.providerCount=null;},v=>{v.routes[0].providerCount=null;},
    v=>{v.pages[0].providerCount=null;},v=>{v.completion.providerCount=null;}]) {
    const input=capture();edit(input);assert.throws(()=>validateEuropeSourceCompleteness(input),/provider_count_missing/);
  }
  const failed=capture();failed.completion.completed=false;
  assert.throws(()=>validateEuropeSourceCompleteness(failed),/collection_incomplete/);
  for (const flag of ['coverageVerified','complete','fullSnapshot','withdrawalAuthority']) {
    assert.throws(()=>validateEuropeSourceCompleteness({...capture(),[flag]:true}),/europe_source_capture/);
  }
});

test('raw storage/readback and chronology are mandatory before parser or admission progress', async t => {
  const cases = [
    ['wrong namespace', r=>{r.key=r.key.replace('/europe/','/korea/');}],
    ['runner-only copy', r=>{r.storage='runner';}],
    ['changed content', r=>{r.readbackSha256=hash('different');}],
    ['short readback', r=>{r.readbackBytes--;}],
    ['empty raw receipt', r=>{r.bytes=0;r.readbackBytes=0;}],
  ];
  for (const [name,change] of cases) await t.test(name,()=>{
    const input=capture();change(input.pages[0].raw);assert.throws(()=>validateEuropeSourceCompleteness(input),/raw_not_retained/);
  });
  const late=capture();late.pages[0].raw.retainedAt='2026-12-05T00:00:04.000Z';
  assert.throws(()=>validateEuropeSourceCompleteness(late),/raw_retention_order/);
});

test('overlapping route identities are deduplicated globally, not mistaken for additional source cars', () => {
  const input=capture();input.routes.push({routeId:'overlap',providerCount:1,pageCount:1});
  const overlap=page(1,['101'],{routeId:'overlap',providerCount:1,pageCount:1,hasNext:false});
  overlap.raw.key=europeRawSourcePageKey(owner,'overlap',1);input.pages.push(overlap);
  const report=validateEuropeSourceCompleteness(input);
  assert.equal(report.rawRows,4);assert.equal(report.uniqueSourceRows,3);assert.equal(report.duplicateSourceRows,1);
  assert.equal(report.partitionCoverage,'unproven');assert.equal(report.withdrawalAuthority,false);
});

test('a fully observed empty declared route is distinct from a failed run and grants no removal authority', () => {
  const input=capture();input.providerCount=0;input.routes=[{routeId:'cars',providerCount:0,pageCount:0}];
  input.pages=[page(1,[],{providerCount:0,pageCount:0,hasNext:false})];input.completion.providerCount=0;
  const report=validateEuropeSourceCompleteness(input);
  assert.equal(report.uniqueSourceRows,0);assert.equal(report.declaredRoutesComplete,true);
  assert.equal(report.sourceCompleteness,false);assert.equal(report.withdrawalAuthority,false);
  input.completion.completed=false;
  assert.throws(()=>validateEuropeSourceCompleteness(input),/collection_incomplete/);
});

test('50000 is neither a collection quota nor a substitute for actual provider reconciliation', () => {
  const input=capture(), ids=Array.from({length:50001},(_,i)=>String(i+1));
  input.providerCount=50001;input.routes=[{routeId:'cars',providerCount:50001,pageCount:1}];
  input.pages=[page(1,ids,{providerCount:50001,pageCount:1,hasNext:false})];input.completion.providerCount=50001;
  assert.equal(validateEuropeSourceCompleteness(input).uniqueSourceRows,50001);
  input.pages[0].sourceIds.pop();input.pages[0].rawRowCount--;
  assert.throws(()=>validateEuropeSourceCompleteness(input),/route_count_mismatch/);
});

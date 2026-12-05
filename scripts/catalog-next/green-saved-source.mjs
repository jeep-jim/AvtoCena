import {createHash} from 'node:crypto';
import {GREEN_ENDPOINT, GREEN_QUERY} from '../lib/akebono-green-source.mjs';

/** @typedef {{runId:string,attempt:string,revision:string}} GreenSourceIdentity */
/** @typedef {{root:string,assertPrivateBucket:()=>unknown|Promise<unknown>,
 * read:(key:string)=>Promise<Uint8Array|null>,
 * create?:(key:string,bytes:Uint8Array,condition:{ifNoneMatch:'*'})=>Promise<unknown>}} GreenSourceStorage */
/** @typedef {{key:string,sha256:string,bytes:number}} GreenSourcePin */
/** @typedef {{pageNumber:number,offset:number,totalCount:number,receivedAt:string,
 * receiptSha256:string,items:Array<unknown>}} GreenSavedPage */

// This module owns the request/observation clock. A caller cannot attach a new
// receivedAt to supplied historical bytes. Native invocation verification and
// the REG capability remain the controller's responsibility; injected transport
// and clock capabilities in tests are not proof of a real upstream observation.
export const GREEN_SAVED_SOURCE_ID = 'akebono_green_japan_open';
export const GREEN_SOURCE_PAGE_SIZE = 50;
const NAMESPACE = 'catalog/market-rebuild/v1/green/runs/';
const CALCULATOR_ENDPOINT = 'https://akebono.world/auto/calculator';
const PAYMENT_ENDPOINT = 'https://akebono.world/graphql/directory/exchange-rate/open';
const CALCULATOR_QUERY = 'query { params { nodes { parameter constant paramGroupConditions { value } } } }';
const PAYMENT_QUERY = 'query { exchangeRate(bank: ATB, currency: JPY) { sell nominal } }';
const FILTER = Object.freeze({objectPartner:Object.freeze({objectTypes:Object.freeze(['auto']),isSold:false,awaiting:false})});
const ROUTES = Object.freeze(['green-calculator','green-payment-rate','green-stock']);
const SHA = /^[a-f0-9]{64}$/;
const REV = /^[a-f0-9]{40}$/;
const need = (value,code) => { if (!value) throw Error('green_saved_source_' + code); };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => Buffer.from(JSON.stringify(value) + '\n','utf8');
const same = (left,right) => JSON.stringify(left) === JSON.stringify(right);
const natural = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => Number.isSafeInteger(value) && value > 0;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const exact = (value,names) => record(value) && Object.keys(value).length === names.length
  && Object.keys(value).every(name => names.includes(name));
const stamp = value => {
  need(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value,'timestamp');
  return Date.parse(value);
};
const scope = Object.freeze({version:1,endpoint:GREEN_ENDPOINT,querySha256:hash(GREEN_QUERY),
  filter:FILTER,pageSize:GREEN_SOURCE_PAGE_SIZE,minimumYear:null});
const scopeSha256 = hash(JSON.stringify(scope));

function checkedIdentity(value) {
  need(exact(value,['runId','attempt','revision']) && ['runId','attempt'].every(key =>
    typeof value[key] === 'string' && /^[1-9]\d*$/.test(value[key]))
    && typeof value.revision === 'string' && REV.test(value.revision) && value.revision !== '0'.repeat(40),'identity');
  return Object.freeze({runId:value.runId,attempt:value.attempt,revision:value.revision});
}
export function greenSavedSourceRoot(identity) {
  const owner = checkedIdentity(identity);
  return NAMESPACE + owner.runId + '/' + owner.attempt + '/source/';
}
function context(identity,storage,assertAuthority) {
  const owner = checkedIdentity(identity),root = greenSavedSourceRoot(owner);
  need(storage && storage.root === root && typeof storage.assertPrivateBucket === 'function'
    && typeof storage.read === 'function','storage');
  if (assertAuthority !== undefined) need(typeof assertAuthority === 'function' && typeof storage.create === 'function','write_capability');
  return {identity:owner,root,storage,assertAuthority};
}
async function privateBucket(ctx) {
  try { need(await ctx.storage.assertPrivateBucket() !== false,'private_bucket'); }
  catch { throw Error('green_saved_source_private_bucket'); }
}
async function authority(ctx) {
  try { need(typeof ctx.assertAuthority === 'function' && await ctx.assertAuthority() !== false,'authority'); }
  catch { throw Error('green_saved_source_authority'); }
}
async function read(ctx,key) {
  need(key.startsWith(ctx.root),'read_scope');
  let bytes;
  try { bytes = await ctx.storage.read(key); } catch { throw Error('green_saved_source_read_failed'); }
  need(bytes === null || bytes instanceof Uint8Array,'read_shape');
  return bytes === null ? null : Buffer.from(bytes);
}
async function immutable(ctx,key,bytes) {
  need(key.startsWith(ctx.root) && bytes instanceof Uint8Array,'write_scope');
  const expected = Buffer.from(bytes);
  await authority(ctx);
  // One conditional create only. Exact readback settles a lost acknowledgement;
  // absence/conflict never causes another PUT or an unverified successful write.
  try { await ctx.storage.create(key,Buffer.from(expected),{ifNoneMatch:'*'}); } catch { /* readback below */ }
  const actual = await read(ctx,key);
  need(actual !== null && actual.equals(expected),'immutable_readback');
  await authority(ctx);
  return {key,sha256:hash(expected),bytes:expected.length};
}
function metadata(ctx,kind) {
  return {version:1,kind,market:'green',sourceId:GREEN_SAVED_SOURCE_ID,identity:ctx.identity,scopeSha256};
}
function location(ctx,route,sequence) {
  need(ROUTES.includes(route) && positive(sequence)
    && (route === 'green-stock' || sequence === 1),'route');
  return {raw:ctx.root+'raw/'+route+'/'+sequence+'.bin',
    receipt:ctx.root+'response-receipts/'+route+'/'+sequence+'.json'};
}
function requestFor(route,sequence) {
  let url,body;
  if (route === 'green-stock') {
    const offset = (sequence - 1) * GREEN_SOURCE_PAGE_SIZE;
    need(positive(sequence) && natural(offset),'page_sequence');
    url = GREEN_ENDPOINT;
    body = JSON.stringify({operationName:'greenCornerLots',query:GREEN_QUERY,
      variables:{first:GREEN_SOURCE_PAGE_SIZE,offset,filter:FILTER}});
  } else {
    need(sequence === 1 && ['green-calculator','green-payment-rate'].includes(route),'route');
    url = route === 'green-calculator' ? CALCULATOR_ENDPOINT : PAYMENT_ENDPOINT;
    body = JSON.stringify({query:route === 'green-calculator' ? CALCULATOR_QUERY : PAYMENT_QUERY});
  }
  return {url,body,descriptor:{method:'POST',url,bodySha256:hash(body)}};
}
function contentType(value) {
  if (value === null || value === undefined || value === '') return 'missing';
  need(typeof value === 'string','content_type');
  const type = value.split(';')[0].trim().toLowerCase();
  return type === 'application/json' || /^application\/[a-z0-9.+-]+\+json$/.test(type)
    ? 'json' : ['text/html','application/xhtml+xml'].includes(type) ? 'html' : 'other';
}
function decode(bytes,httpStatus,type) {
  if ([401,403,429].includes(httpStatus)) return {status:'http_refused',value:null};
  if (httpStatus !== 200) return {status:'http_error',value:null};
  if (type !== 'json') return {status:'content_type',value:null};
  let text;
  try { text = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { return {status:'invalid_utf8',value:null}; }
  try { return {status:'ready',value:JSON.parse(text)}; }
  catch { return {status:'invalid_json',value:null}; }
}
function usable(parsed) {
  need(parsed.status === 'ready',parsed.status === 'http_refused' ? 'access_refused' : parsed.status);
  need(record(parsed.value),'response_shape');
  if (parsed.value.errors !== undefined && parsed.value.errors !== null)
    need(Array.isArray(parsed.value.errors) && parsed.value.errors.length === 0,'graphql_errors');
  need(record(parsed.value.data),'graphql_data');
  return parsed.value.data;
}
function sourceId(value) {
  if (typeof value === 'number') return positive(value) ? String(value) : null;
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) ? value : null;
}
function stockPage(parsed,sequence,expectedTotal,seen) {
  const page = usable(parsed).lotsPaginatedList,offset = (sequence - 1) * GREEN_SOURCE_PAGE_SIZE;
  need(record(page) && natural(page.totalCount) && Array.isArray(page.items),'stock_page');
  need(expectedTotal === undefined || expectedTotal === page.totalCount,'inventory_changed_during_scan');
  need(offset <= page.totalCount && page.items.length === Math.min(GREEN_SOURCE_PAGE_SIZE,page.totalCount-offset)
    && (page.totalCount > 0 || sequence === 1),'incomplete_page');
  for (const row of page.items) {
    const id = record(row) ? sourceId(row.id) : null;
    need(id !== null,'invalid_source_id');
    need(!seen.has(id),'duplicate_source_id');
    need(row.isSold === false && row.location === 'japan' && ['auto','oneprice'].includes(row.subgroup),'unexpected_inventory');
    seen.add(id);
  }
  // Missing years/prices/photos remain untouched in the saved raw response and
  // in the streamed rows. This stage does no business admission/normalization.
  return {items:page.items,totalCount:page.totalCount,offset};
}
function numeric(value,allowZero = false) {
  if (!(typeof value === 'number' || typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value))) return null;
  const number = Number(value);
  return Number.isFinite(number) && (allowZero ? number >= 0 : number > 0) ? number : null;
}
function calculatorTerms(parsed) {
  const nodes = usable(parsed).params?.nodes;
  need(Array.isArray(nodes),'calculator_shape');
  const freight = nodes.filter(row => record(row) && row.parameter === 'automobile_freight');
  need(freight.length === 1,'calculator_freight');
  const conditions = freight[0].paramGroupConditions;
  need(conditions === null || conditions === undefined || Array.isArray(conditions) && conditions.length === 0,'conditional_freight');
  const amount = numeric(freight[0].constant,true);
  need(amount !== null,'calculator_freight');
  return amount;
}
function paymentTerms(parsed,receivedAt) {
  const quote = usable(parsed).exchangeRate;
  const sell = numeric(quote?.sell),nominal = numeric(quote?.nominal);
  need(sell !== null && nominal !== null,'payment_quote');
  return {sell,nominal,fetchedAt:receivedAt};
}
function paginationProof(total,pageCount,uniqueIds) {
  need(natural(total) && positive(pageCount) && pageCount === Math.max(1,Math.ceil(total/GREEN_SOURCE_PAGE_SIZE))
    && uniqueIds === total,'pagination_reconciliation');
  return {version:1,kind:'green-declared-stock-pagination-proof-v1',scopeSha256,
    pageSize:GREEN_SOURCE_PAGE_SIZE,pageCount,providerReportedCount:total,rawRows:total,uniqueSourceIds:uniqueIds,
    fixedRequestScope:true,stableTotalCount:true,exactPageCardinality:true,uniqueIds:true,
    terminalOffset:(pageCount-1)*GREEN_SOURCE_PAGE_SIZE,terminalRows:total-(pageCount-1)*GREEN_SOURCE_PAGE_SIZE,
    upstreamAtomicSnapshot:false};
}
function result(ctx,collection,pin,invoiceTerms) {
  return {version:1,kind:'green-saved-source-v1',market:'green',sourceId:GREEN_SAVED_SOURCE_ID,
    identity:ctx.identity,sourceStartedAt:collection.sourceStartedAt,sourceFinishedAt:collection.sourceFinishedAt,
    sourceObservedAt:collection.sourceObservedAt,sourceCount:collection.paginationProof.rawRows,
    pageCount:collection.paginationProof.pageCount,invoiceTerms,collection:pin,
    captureComplete:true,paginationProof:collection.paginationProof,
    sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false};
}

/** Capture the existing public Green stock query and invoice inputs. The caller
 * supplies only its verified native identity and private REG capability:
 * {root,assertPrivateBucket(),read(key),create(key,bytes,{ifNoneMatch:'*'})}.
 * Bytes are retained and read back before decoding. A failed response remains
 * recorded, but no collection.json is written and no publication is permitted.
 * There is no source-row/page quota, no provider retry, no normalized inventory
 * retained in memory, and no environment/credential or publication capability.
 * @param {{identity:GreenSourceIdentity, storage:GreenSourceStorage,
 * assertAuthority:()=>unknown|Promise<unknown>, request?:typeof fetch,
 * now?:()=>string, pause?:(ms:number)=>unknown|Promise<unknown>}} input
 */
export async function collectGreenSavedSource({identity,storage,assertAuthority,request = globalThis.fetch,
  now = () => new Date().toISOString(),pause = ms => new Promise(resolve => setTimeout(resolve,ms))} = {}) {
  const ctx = context(identity,storage,assertAuthority);
  need(typeof request === 'function' && typeof now === 'function' && typeof pause === 'function','capabilities');
  await privateBucket(ctx); await authority(ctx);
  need(await read(ctx,ctx.root+'invocation.json') === null,'invocation_exists');
  let previousTime = -Infinity;
  const clock = () => { const value = now(),time = stamp(value); need(time >= previousTime,'clock_regressed'); previousTime = time; return value; };
  const sourceStartedAt = clock();
  const invocation = {...metadata(ctx,'green-source-invocation-v1'),scope,sourceStartedAt};
  const invocationPin = await immutable(ctx,ctx.root+'invocation.json',json(invocation));
  const pins = [];
  let sourceObservedAt = sourceStartedAt;
  const capture = async (route,sequence) => {
    const place = location(ctx,route,sequence),spec = requestFor(route,sequence);
    await authority(ctx);
    const requestedAt = clock();
    let response,bytes;
    try {
      response = await request(spec.url,{method:'POST',headers:{'Content-Type':'application/json'},
        signal:AbortSignal.timeout(30000),body:spec.body,redirect:'error'});
    } catch { throw Error('green_saved_source_request_failed'); }
    need(response && Number.isInteger(response.status) && response.status >= 100 && response.status <= 599
      && typeof response.arrayBuffer === 'function','response');
    try { bytes = Buffer.from(await response.arrayBuffer()); }
    catch { throw Error('green_saved_source_response_read_failed'); }
    const receivedAt = clock();
    const raw = await immutable(ctx,place.raw,bytes),retainedAt = clock();
    const type = contentType(response.headers?.get?.('content-type') ?? null);
    const parsed = decode(bytes,response.status,type),parsedAt = clock();
    const receipt = {...metadata(ctx,'green-source-response-v1'),invocationSha256:invocationPin.sha256,
      ordinal:pins.length+1,previousReceiptSha256:pins.at(-1)?.receiptSha256 ?? null,
      route,sequence,request:spec.descriptor,requestedAt,receivedAt,retainedAt,parsedAt,
      httpStatus:response.status,contentType:type,raw,parseStatus:parsed.status};
    const pin = await immutable(ctx,place.receipt,json(receipt));
    pins.push({route,sequence,ordinal:receipt.ordinal,receiptKey:pin.key,receiptSha256:pin.sha256});
    sourceObservedAt = receivedAt;
    usable(parsed); // Refusal/schema failure occurs only after raw+receipt retention.
    return {parsed,receivedAt};
  };
  const calculator = await capture('green-calculator',1);
  const cifFreightJpy = calculatorTerms(calculator.parsed);
  const payment = await capture('green-payment-rate',1);
  const paymentQuote = paymentTerms(payment.parsed,payment.receivedAt);
  let total,pageCount = 0;
  const seen = new Set();
  for (let sequence = 1; ; sequence++) {
    const saved = await capture('green-stock',sequence);
    const page = stockPage(saved.parsed,sequence,total,seen);
    total = page.totalCount; pageCount++;
    if (seen.size === total) break;
    await pause(3000);
  }
  const proof = paginationProof(total,pageCount,seen.size);
  const sourceFinishedAt = clock();
  const collection = {...metadata(ctx,'green-source-collection-v1'),invocation:invocationPin,
    sourceStartedAt,sourceFinishedAt,sourceObservedAt,responses:pins,captureComplete:true,paginationProof:proof};
  const pin = await immutable(ctx,ctx.root+'collection.json',json(collection));
  return result(ctx,collection,pin,{cifFreightJpy,paymentQuote});
}

async function readRecord(ctx,key,digest) {
  need(typeof digest === 'string' && SHA.test(digest),'receipt_digest');
  const bytes = await read(ctx,key);
  need(bytes !== null && hash(bytes) === digest,'saved_record_missing_or_changed');
  let value;
  try { value = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)); }
  catch { throw Error('green_saved_source_saved_record_json'); }
  need(record(value) && json(value).equals(bytes),'saved_record_encoding');
  return {value,bytes};
}
function boundRecord(ctx,value,kind,names) {
  need(exact(value,[...Object.keys(metadata(ctx,kind)),...names]),'saved_record_fields');
  const expected = metadata(ctx,kind);
  need(Object.keys(expected).every(key => same(value[key],expected[key])),'saved_identity');
}
function checkedPin(ctx,pin,index) {
  need(exact(pin,['route','sequence','ordinal','receiptKey','receiptSha256']) && pin.ordinal === index+1
    && SHA.test(pin.receiptSha256 ?? ''),'response_pin');
  const route = index === 0 ? 'green-calculator' : index === 1 ? 'green-payment-rate' : 'green-stock';
  const sequence = index < 2 ? 1 : index-1;
  need(pin.route === route && pin.sequence === sequence
    && pin.receiptKey === location(ctx,route,sequence).receipt,'response_order');
}
async function openResponse(ctx,pin,collection,previousPin,previousParsedAt) {
  const {value:receipt} = await readRecord(ctx,pin.receiptKey,pin.receiptSha256);
  boundRecord(ctx,receipt,'green-source-response-v1',['invocationSha256','ordinal','previousReceiptSha256',
    'route','sequence','request','requestedAt','receivedAt','retainedAt','parsedAt','httpStatus','contentType','raw','parseStatus']);
  const place = location(ctx,pin.route,pin.sequence),spec = requestFor(pin.route,pin.sequence);
  need(receipt.invocationSha256 === collection.invocation.sha256 && receipt.ordinal === pin.ordinal
    && receipt.previousReceiptSha256 === (previousPin?.receiptSha256 ?? null)
    && receipt.route === pin.route && receipt.sequence === pin.sequence && same(receipt.request,spec.descriptor),'response_binding');
  const dates = [collection.sourceStartedAt,previousParsedAt ?? collection.sourceStartedAt,
    receipt.requestedAt,receipt.receivedAt,receipt.retainedAt,receipt.parsedAt,collection.sourceFinishedAt].map(stamp);
  need(dates.every((value,index) => index === 0 || value >= dates[index-1]),'response_chronology');
  need(Number.isInteger(receipt.httpStatus) && receipt.httpStatus >= 100 && receipt.httpStatus <= 599
    && ['missing','json','html','other'].includes(receipt.contentType),'response_metadata');
  need(exact(receipt.raw,['key','sha256','bytes']) && receipt.raw.key === place.raw
    && natural(receipt.raw.bytes) && SHA.test(receipt.raw.sha256 ?? ''),'raw_pin');
  const bytes = await read(ctx,place.raw);
  need(bytes !== null && bytes.length === receipt.raw.bytes && hash(bytes) === receipt.raw.sha256,'raw_missing_or_changed');
  const parsed = decode(bytes,receipt.httpStatus,receipt.contentType);
  need(parsed.status === receipt.parseStatus,'parse_binding');
  usable(parsed);
  return {receipt,parsed};
}

/** Verify the complete invocation, response chain, timestamps, exact raw bytes,
 * declared pagination and invoice terms before returning a source for preparation.
 * The pages iterator rereads/checks the same immutable pins one page at a time.
 * No source request, write, current-time replacement, admission or publication.
 * A full declared stock scan does not assert an atomic upstream snapshot.
 * @param {{identity:GreenSourceIdentity,storage:GreenSourceStorage,
 * expectedCollectionSha256:string}} input
 */
export async function openGreenSavedSource({identity,storage,expectedCollectionSha256} = {}) {
  const ctx = context(identity,storage);
  await privateBucket(ctx);
  const {value:collection,bytes} = await readRecord(ctx,ctx.root+'collection.json',expectedCollectionSha256);
  boundRecord(ctx,collection,'green-source-collection-v1',['invocation','sourceStartedAt','sourceFinishedAt',
    'sourceObservedAt','responses','captureComplete','paginationProof']);
  need(exact(collection.invocation,['key','sha256','bytes']) && collection.invocation.key === ctx.root+'invocation.json'
    && positive(collection.invocation.bytes) && SHA.test(collection.invocation.sha256 ?? ''),'invocation_pin');
  const start = await readRecord(ctx,collection.invocation.key,collection.invocation.sha256);
  need(start.bytes.length === collection.invocation.bytes,'invocation_bytes');
  boundRecord(ctx,start.value,'green-source-invocation-v1',['scope','sourceStartedAt']);
  need(same(start.value.scope,scope) && start.value.sourceStartedAt === collection.sourceStartedAt,'invocation_scope');
  need(stamp(collection.sourceStartedAt) <= stamp(collection.sourceObservedAt)
    && stamp(collection.sourceObservedAt) <= stamp(collection.sourceFinishedAt),'collection_chronology');
  need(collection.captureComplete === true && Array.isArray(collection.responses) && collection.responses.length >= 3,'collection_incomplete');
  const pins = collection.responses;
  let total,previousParsedAt = collection.sourceStartedAt,latestReceivedAt,cifFreightJpy,paymentQuote;
  const seen = new Set();
  for (const [index,pin] of pins.entries()) {
    checkedPin(ctx,pin,index);
    const saved = await openResponse(ctx,pin,collection,pins[index-1],previousParsedAt);
    previousParsedAt = saved.receipt.parsedAt; latestReceivedAt = saved.receipt.receivedAt;
    if (pin.route === 'green-calculator') cifFreightJpy = calculatorTerms(saved.parsed);
    else if (pin.route === 'green-payment-rate') paymentQuote = paymentTerms(saved.parsed,saved.receipt.receivedAt);
    else total = stockPage(saved.parsed,pin.sequence,total,seen).totalCount;
  }
  const proof = paginationProof(total,pins.length-2,seen.size);
  need(same(collection.paginationProof,proof) && collection.sourceObservedAt === latestReceivedAt,'collection_reconciliation');
  const summary = result(ctx,collection,{key:ctx.root+'collection.json',sha256:expectedCollectionSha256,bytes:bytes.length},
    {cifFreightJpy,paymentQuote});
  const pages = async function* () {
    for (let index = 2; index < pins.length; index++) {
      const pin = pins[index];
      // Each body is digest-bound; a changed saved page fails even after the
      // initial full verification, without buffering the market's full rows.
      const saved = await openResponse(ctx,pin,collection,pins[index-1],collection.sourceStartedAt);
      const page = stockPage(saved.parsed,pin.sequence,total,new Set());
      yield {pageNumber:pin.sequence,offset:page.offset,totalCount:page.totalCount,
        receivedAt:saved.receipt.receivedAt,receiptSha256:pin.receiptSha256,items:page.items};
    }
  };
  return {...summary,pages:pages()};
}

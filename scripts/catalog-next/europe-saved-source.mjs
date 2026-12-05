import {createHash} from 'node:crypto';
import {EUROPE_MARKET,EUROPE_SOURCE_ID,EUROPE_SOURCE_NAMESPACE,europeRawSourcePageKey,
  europeSourceScopeSha256} from './europe-source-contract.mjs';
import {checkedEuropeSourcePolicy,europeSourcePolicySha256} from './europe-source-policy.mjs';
import {buildEuropeSearchRequest,buildEuropeDetailRequest} from './europe-source-request.mjs';

// No transport, credentials or CLI: the caller supplies bytes already received
// from mobile.de and a private REG capability. read(key) returns Uint8Array|null;
// create(key, bytes, {ifNoneMatch:'*'}) performs one conditional create or throws.
// The storage adapter owns private ACL checks and bounded I/O. No PUT is retried.
const need = (value,code) => {if (!value) throw Error('europe_saved_source_' + code);};
const hash = value => createHash('sha256').update(value).digest('hex');
const jsonBytes = value => Buffer.from(JSON.stringify(value) + '\n');
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const exact = (value,names) => record(value) && Object.keys(value).length === names.length
  && Object.keys(value).every(name => names.includes(name));
const count = value => Number.isSafeInteger(value) && value >= 0;
const SHA = /^[a-f0-9]{64}$/;
const stamp = value => {
  need(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value,'timestamp');
  return Date.parse(value);
};
const sourceId = value => {
  if (Number.isSafeInteger(value) && value > 0) return String(value);
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) ? value : null;
};

function identity(value) {
  // Reuse the existing Europe run/attempt validator and namespace definition.
  europeRawSourcePageKey(value,'validation',1);
  return Object.freeze({runId:value.runId,attempt:value.attempt});
}
function requestDescriptor(value,policy) {
  need(record(value) && ['srp','vip'].includes(value.kind),'request');
  const srp = value.kind === 'srp';
  const expected = srp ? buildEuropeSearchRequest({policy,pageNumber:value.pageNumber})
    : buildEuropeDetailRequest({sourceOfferId:value.sourceOfferId});
  need(exact(value,Object.keys(expected)) && Object.keys(expected).every(key => value[key] === expected[key]),'request_binding');
  return expected;
}
function keys(owner,request) {
  const root = EUROPE_SOURCE_NAMESPACE + 'runs/' + owner.runId + '/' + owner.attempt + '/source/';
  return request.kind === 'srp'
    ? {raw:europeRawSourcePageKey(owner,request.routeId,request.pageNumber),
      receipt:root + 'response-receipts/srp/' + request.routeId + '/' + request.pageNumber + '.json'}
    : {raw:root + 'details/' + request.sourceOfferId + '.bin',
      receipt:root + 'response-receipts/vip/' + request.sourceOfferId + '.json'};
}
function mime(value) {
  if (value === null || value === undefined || value === '') return 'missing';
  need(typeof value === 'string','content_type');
  const type = value.split(';')[0].trim().toLowerCase();
  return type === 'application/json' || /^application\/[a-z0-9.+-]+\+json$/.test(type)
    ? 'json' : ['text/html','application/xhtml+xml'].includes(type) ? 'html' : 'other';
}
function dependencies(storage,writable = false) {
  need(storage && typeof storage.read === 'function' && (!writable || typeof storage.create === 'function'),'storage');
}
async function read(storage,key) {
  let value; try {value = await storage.read(key);} catch {throw Error('europe_saved_source_read_failed');}
  need(value === null || value instanceof Uint8Array,'read_shape');
  return value === null ? null : Buffer.from(value);
}
async function authority(assertAuthority) {
  need(typeof assertAuthority === 'function','authority');
  try {need(await assertAuthority() !== false,'authority');}
  catch {throw Error('europe_saved_source_authority');}
}
async function createAndReadBack(storage,key,bytes,assertAuthority) {
  await authority(assertAuthority);
  // Only exact private readback settles a lost acknowledgement or an existing
  // immutable object. An absent/conflicting value never authorizes another PUT.
  try {await storage.create(key,Buffer.from(bytes),{ifNoneMatch:'*'});} catch { /* exact readback below */ }
  const actual = await read(storage,key);
  need(actual !== null,'readback_missing');
  need(actual.equals(bytes),'readback_conflict');
  await authority(assertAuthority);
  return actual;
}
function registrationYear(value) {
  if (typeof value !== 'string') return null;
  const match = /^(?:(?:0?[1-9]|1[0-2])[/.])?((?:19|20)\d{2})$/.exec(value.trim());
  return match ? Number(match[1]) : null;
}
function rowDisposition(raw,index,request,seen) {
  const issues = [];
  if (!record(raw)) return {index,sourceOfferId:null,offerId:null,registrationYear:null,
    disposition:'retained_invalid_row',issues:['row_not_object']};
  const id = sourceId(raw.id);
  if (id === null) issues.push(raw.id === undefined || raw.id === null || raw.id === ''
    ? 'source_id_missing' : 'source_id_invalid');
  const duplicate = id !== null && seen.has(id);
  if (duplicate) issues.push('duplicate_source_id');
  if (id !== null) seen.add(id);
  if (request.kind === 'vip') {
    if (id !== request.sourceOfferId) issues.push('detail_identity_mismatch');
    return {index,sourceOfferId:id,offerId:id === null ? null : hash(EUROPE_SOURCE_ID + ':' + id).slice(0,24),
      registrationYear:null,disposition:issues.length ? 'retained_invalid_detail' : 'retained_detail',
      issues};
  }
  const attr = record(raw.attr) ? raw.attr : {};
  const registrations = [attr.fr,raw.firstRegistration].filter(value => value !== undefined && value !== null && value !== '');
  const years = registrations.map(registrationYear);
  const knownYears = new Set(years.filter(year => year !== null));
  const year = registrations.length && years.every(year => year !== null) && knownYears.size === 1 ? years[0] : null;
  if (!registrations.length) issues.push('year_missing');
  else if (knownYears.size > 1) issues.push('year_conflict');
  else if (year === null) issues.push('year_unrecognized');
  const amount = record(raw.price) ? raw.price.grossAmount : undefined;
  if (!(typeof amount === 'number' || typeof amount === 'string' && /^[0-9]+(?:\.[0-9]+)?$/.test(amount))
    || !Number.isFinite(Number(amount)) || Number(amount) <= 0) issues.push('positive_price_missing');
  const disposition = id === null ? 'retained_invalid_row' : duplicate ? 'retained_duplicate'
    : year === null ? 'retained_unknown_year' : year < 2015 ? 'retained_outside_year'
      : 'retained_for_preparation';
  return {index,sourceOfferId:id,offerId:id === null ? null : hash(EUROPE_SOURCE_ID + ':' + id).slice(0,24),
    registrationYear:year,disposition,issues};
}
function decode(bytes,status,contentType,request) {
  let payload = null,parseStatus = 'ready';
  if ([401,403,429].includes(status)) parseStatus = 'http_refused';
  else if (status !== 200) parseStatus = 'http_error';
  else if (contentType !== 'json') parseStatus = 'content_type';
  else {
    let text;
    try {text = new TextDecoder('utf-8',{fatal:true}).decode(bytes);} catch {parseStatus = 'invalid_utf8';}
    if (parseStatus === 'ready') try {payload = JSON.parse(text);} catch {parseStatus = 'invalid_json';}
  }
  let rows = [],providerCount = null,pageCount = null;
  if (parseStatus === 'ready') {
    if (!record(payload)) parseStatus = 'response_schema';
    else if (payload.error || Array.isArray(payload.errors) && payload.errors.length) parseStatus = 'provider_error';
    else if (request.kind === 'srp') {
      const search = payload.searchResults;
      if (!record(search) || !Array.isArray(search.items)) parseStatus = 'srp_schema';
      else {
        rows = search.items;
        providerCount = count(search.numResultsTotal) ? search.numResultsTotal : null;
        pageCount = count(search.numPages) ? search.numPages : null;
        if (providerCount === null || pageCount === null || rows.length > providerCount
          || request.pageNumber > Math.max(1,pageCount)
          || providerCount === 0 && (rows.length !== 0 || pageCount > 1)
          || providerCount > 0 && (rows.length === 0 || pageCount === 0)) parseStatus = 'pagination_metadata';
      }
    } else if (!record(payload.ad)) parseStatus = 'vip_schema';
    else {
      rows = [payload.ad];
      if (sourceId(payload.ad.id) !== request.sourceOfferId) parseStatus = 'vip_identity_mismatch';
    }
  }
  const counts = {},sourceIds = [],seen = new Set();
  for (const [index,row] of rows.entries()) {
    const disposition = rowDisposition(row,index,request,seen);
    sourceIds.push(disposition.sourceOfferId);
    counts[disposition.disposition] = (counts[disposition.disposition] ?? 0) + 1;
  }
  return {rows,summary:{status:parseStatus,rowCount:rows.length,providerCount,pageCount,sourceIds,
    uniqueSourceIds:seen.size,counts}};
}
function binding(owner,policy,request,response) {
  return {version:1,kind:'europe-retained-source-response-v1',market:EUROPE_MARKET,sourceId:EUROPE_SOURCE_ID,
    identity:owner,policySha256:europeSourcePolicySha256(policy),scopeSha256:europeSourceScopeSha256(policy.scope),
    request,httpStatus:response.status,contentType:response.contentType,receivedAt:response.receivedAt};
}
function receiptValue(bound,retainedAt,parsedAt,key,bytes,parsed) {
  need(stamp(bound.receivedAt) <= stamp(retainedAt) && stamp(retainedAt) <= stamp(parsedAt),'time_order');
  return {...bound,retainedAt,parsedAt,raw:{storage:'reg',key,bytes:bytes.length,sha256:hash(bytes),
    readbackBytes:bytes.length,readbackSha256:hash(bytes)},parse:parsed.summary};
}
function summary(receipt,receiptKey,receiptSha256) {
  return Object.freeze({version:1,kind:'europe-saved-response-summary-v1',market:EUROPE_MARKET,sourceId:EUROPE_SOURCE_ID,
    identity:receipt.identity,requestKind:receipt.request.kind,receiptKey,receiptSha256,
    rawBytes:receipt.raw.bytes,rawSha256:receipt.raw.sha256,receivedAt:receipt.receivedAt,
    retainedAt:receipt.retainedAt,parsedAt:receipt.parsedAt,status:receipt.parse.status,
    rowCount:receipt.parse.rowCount,uniqueSourceIds:receipt.parse.uniqueSourceIds,
    providerCount:receipt.parse.providerCount,pageCount:receipt.parse.pageCount,counts:receipt.parse.counts,
    rawRetained:true,sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false});
}
async function open({owner,policy,request,storage,expectedReceiptSha256,expectedBinding,receiptBytes}) {
  const location = keys(owner,request);
  need(typeof expectedReceiptSha256 === 'string' && SHA.test(expectedReceiptSha256),'receipt_digest');
  const encoded = receiptBytes ?? await read(storage,location.receipt);
  need(encoded !== null && hash(encoded) === expectedReceiptSha256,'receipt_missing_or_changed');
  let receipt; try {receipt = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(encoded));}
  catch {throw Error('europe_saved_source_receipt_json');}
  need(record(receipt) && jsonBytes(receipt).equals(encoded),'receipt_encoding');
  const response = {status:receipt.httpStatus,contentType:receipt.contentType,receivedAt:receipt.receivedAt};
  need(Number.isInteger(response.status) && response.status >= 100 && response.status <= 599
    && ['json','html','other','missing'].includes(response.contentType),'receipt_response');
  const bound = binding(owner,policy,request,response);
  if (expectedBinding) need(same(bound,expectedBinding),'receipt_binding');
  need(exact(receipt.raw,['storage','key','bytes','sha256','readbackBytes','readbackSha256'])
    && receipt.raw.key === location.raw,'raw_receipt');
  const raw = await read(storage,location.raw);
  need(raw !== null && raw.length === receipt.raw.bytes && hash(raw) === receipt.raw.sha256,'raw_missing_or_changed');
  const parsed = decode(raw,response.status,response.contentType,request);
  const expected = receiptValue(bound,receipt.retainedAt,receipt.parsedAt,location.raw,raw,parsed);
  need(same(expected,receipt),'receipt_binding');
  return {receipt,parsed,summary:summary(receipt,location.receipt,expectedReceiptSha256)};
}

/** Retain one already received SRP/VIP response before decoding any body bytes.
 * Invalid JSON, missing years/prices and malformed rows stay in the raw object.
 * This proves only that these response bytes were retained; neither selection
 * coverage, snapshot consistency, admission nor withdrawal follows from it.
 * @param {{
 *   identity: {runId: string, attempt: string},
 *   policy: unknown,
 *   request: ReturnType<typeof buildEuropeSearchRequest> | ReturnType<typeof buildEuropeDetailRequest>,
 *   response: {status: number, contentType: string|null, bytes: Uint8Array, receivedAt: string},
 *   storage: {
 *     read(key: string): Promise<Uint8Array|null>,
 *     create(key: string, bytes: Uint8Array, condition: {ifNoneMatch: '*'}): Promise<unknown>
 *   },
 *   assertAuthority: () => unknown | Promise<unknown>,
 *   now?: () => string
 * }} input
 */
export async function retainEuropeSourceResponse({identity:owner,policy,request,response,storage,assertAuthority,
  now = () => new Date().toISOString()} = {}) {
  owner = identity(owner); policy = checkedEuropeSourcePolicy(policy); request = requestDescriptor(request,policy);
  dependencies(storage,true); need(typeof now === 'function','clock');
  need(exact(response,['status','contentType','bytes','receivedAt'])
    && Number.isInteger(response.status) && response.status >= 100 && response.status <= 599
    && response.bytes instanceof Uint8Array,'response');
  const original = Buffer.from(response.bytes),location = keys(owner,request);
  const bound = binding(owner,policy,request,{status:response.status,contentType:mime(response.contentType),
    receivedAt:response.receivedAt});
  stamp(bound.receivedAt);
  await authority(assertAuthority);
  const prior = await read(storage,location.receipt);
  if (prior !== null) {
    const saved = await open({owner,policy,request,storage,expectedReceiptSha256:hash(prior),
      expectedBinding:bound,receiptBytes:prior});
    need(saved.receipt.raw.bytes === original.length && saved.receipt.raw.sha256 === hash(original),'existing_response_conflict');
    await authority(assertAuthority);
    return saved.summary;
  }
  const raw = await createAndReadBack(storage,location.raw,original,assertAuthority);
  const retainedAt = now(); stamp(retainedAt);
  const parsed = decode(raw,bound.httpStatus,bound.contentType,request),parsedAt = now();
  const receipt = receiptValue(bound,retainedAt,parsedAt,location.raw,raw,parsed),encoded = jsonBytes(receipt);
  await createAndReadBack(storage,location.receipt,encoded,assertAuthority);
  return summary(receipt,location.receipt,hash(encoded));
}

/** Open a pinned response without provider requests or writes. The iterator
 * reads one saved response at a time; callers can stream pages without holding
 * the complete market. raw is always supplied, including invalid rows. These
 * dispositions are preparation inputs, never permission to publish a vehicle. */
export async function openEuropeSavedSourceResponse({identity:owner,policy,request,storage,expectedReceiptSha256} = {}) {
  owner = identity(owner); policy = checkedEuropeSourcePolicy(policy); request = requestDescriptor(request,policy);
  dependencies(storage);
  const saved = await open({owner,policy,request,storage,expectedReceiptSha256});
  // The verified summary remains available when refusal/invalid JSON has no
  // iterable rows. Opening does not read raw bytes twice or weaken the pin.
  const rows = function* () {
    const seen = new Set();
    for (const [index,raw] of saved.parsed.rows.entries()) yield {
      ...rowDisposition(raw,index,request,seen),raw,receivedAt:saved.receipt.receivedAt,
      responseStatus:saved.receipt.parse.status,rawSha256:saved.receipt.raw.sha256,
    };
  };
  return Object.freeze({summary:saved.summary,rows:rows()});
}

export async function* iterateEuropeSavedSourceRows(input = {}) {
  yield* (await openEuropeSavedSourceResponse(input)).rows;
}

// Europe complete-snapshot source-only contract. No publication, transport or storage factory.
import {createHash} from 'node:crypto';
import {marketPolicy} from './market-policy.mjs';

export const EUROPE_SOURCE_VERSION = 2;
export const EUROPE_SOURCE_SCOPE = Object.freeze({platform:'mobilede', endpoint:'offers'});
export const EUROPE_SOURCE_SCOPE_SHA256 = '2a138a1b8919ca5651d7d95f6e765dea158acf5319a2fd6ee4c3508980daa2b8';
export const EUROPE_SOURCE_NAMESPACE = 'catalog/market-rebuild/v1/europe/runs';
const IDENTITY_KEYS = ['version','market','provider','runId','attempt','producerSha','scope','scopeSha256'];
const FIELDS = {
  start:['kind','startedAt','observedAt'],
  page:['kind','startedAt','observedAt','startSha256','page','next','count','totalCount','pageBytes','pageSha256','previousReceiptSha256','recordedAt'],
  complete:['kind','startedAt','observedAt','startSha256','pages','count','lastReceiptSha256','terminalPage','terminalNext','completedAt'],
};
const KINDS = {start:'europe-source-start-v2',page:'europe-source-page-v2',complete:'europe-source-complete-v2'};
const SHA256 = /^[a-f0-9]{64}$/;
const SHA1 = /^[a-f0-9]{40}$/;

export function requireEuropeSource(value, code) {
  if (!value) throw Error('europe_source_'+code);
}
export function europeSourceDigest(bytes) {
  requireEuropeSource(typeof bytes==='string'||bytes instanceof Uint8Array,'digest_bytes');
  return createHash('sha256').update(bytes).digest('hex');
}
const natural = value => Number.isSafeInteger(value) && value>=0;
export const europeSourcePositiveInteger = value => Number.isSafeInteger(value) && value>0;
const integerText = value => typeof value==='string' && /^[1-9]\d*$/.test(value)
  && europeSourcePositiveInteger(Number(value)) && String(Number(value))===value;
const plain = value => value!==null && typeof value==='object' && !Array.isArray(value)
  && [Object.prototype,null].includes(Object.getPrototypeOf(value));
function fields(value, expected) {
  requireEuropeSource(plain(value),'record_shape');
  const own=Object.getOwnPropertyDescriptors(value),keys=Reflect.ownKeys(own);
  requireEuropeSource(keys.length===expected.length&&keys.every(key=>typeof key==='string'&&expected.includes(key)
    &&Object.hasOwn(own[key],'value')&&own[key].enumerable),'record_fields');
}

export function europeSourceTimestamp(value) {
  requireEuropeSource(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
    &&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value,'timestamp');
  return Date.parse(value);
}

/** Capture JSON data without coercion, getters, toJSON, sparse arrays or loss of
 * unsafe integer IDs. The resulting bytes are saved JSON, not HTTP wire bytes. */
function jsonData(value, seen=new Set()) {
  if (value===null||typeof value==='string'||typeof value==='boolean') return value;
  if (typeof value==='number') {
    requireEuropeSource(Number.isFinite(value)&&!Object.is(value,-0)
      &&(!Number.isInteger(value)||Number.isSafeInteger(value)),'json_number');
    return value;
  }
  requireEuropeSource(value&&typeof value==='object'&&!seen.has(value),'json_value');
  seen.add(value);
  try {
    const own=Object.getOwnPropertyDescriptors(value),names=Reflect.ownKeys(own);
    if (Array.isArray(value)) {
      requireEuropeSource(names.length===value.length+1&&names.includes('length')
        &&Array.from({length:value.length},(_,index)=>String(index)).every(key=>Object.hasOwn(own,key)
          &&Object.hasOwn(own[key],'value')&&own[key].enumerable),'json_array');
      return Array.from({length:value.length},(_,index)=>jsonData(own[String(index)].value,seen));
    }
    requireEuropeSource(plain(value)&&names.every(key=>typeof key==='string'
      &&Object.hasOwn(own[key],'value')&&own[key].enumerable),'json_object');
    return Object.fromEntries(names.map(key=>[key,jsonData(own[key].value,seen)]));
  } finally { seen.delete(value); }
}
export function europeSourceBytes(value) {
  return Buffer.from(JSON.stringify(jsonData(value))+'\n','utf8');
}
export function readEuropeSourceJson(bytes) {
  requireEuropeSource(bytes instanceof Uint8Array&&bytes.byteLength>0,'saved_bytes');
  let value;
  try { value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)); }
  catch { throw Error('europe_source_saved_json'); }
  // Canonical producer serialization also rejects duplicate JSON keys and
  // serialization-dependent ambiguity in a purported v2 saved record.
  requireEuropeSource(europeSourceBytes(value).equals(Buffer.from(bytes)),'saved_serialization');
  return value;
}

export function validateEuropeSourceScope(value) {
  fields(value,['platform','endpoint']);
  for (const name of Object.keys(EUROPE_SOURCE_SCOPE)) requireEuropeSource(value[name]===EUROPE_SOURCE_SCOPE[name],'scope');
  const scope={...EUROPE_SOURCE_SCOPE};
  requireEuropeSource(europeSourceDigest(JSON.stringify(scope))===EUROPE_SOURCE_SCOPE_SHA256,'scope_digest_definition');
  const policy=marketPolicy('europe');
  requireEuropeSource(policy.version===1&&policy.market==='europe'&&policy.provider==='auto_api'&&policy.source==='mobilede'
    &&policy.minimumYear===null&&policy.intervalDays===2&&policy.timezone==='Asia/Krasnoyarsk','policy');
  return Object.freeze(scope);
}

export function createEuropeSourceIdentity(value) {
  fields(value,['runId','attempt','producerSha','scope']);
  return validateEuropeSourceIdentity({version:2,market:'europe',provider:'auto_api_mobilede',
    runId:value.runId,attempt:value.attempt,producerSha:value.producerSha,
    scope:validateEuropeSourceScope(value.scope),scopeSha256:EUROPE_SOURCE_SCOPE_SHA256});
}
export function validateEuropeSourceIdentity(value) {
  fields(value,IDENTITY_KEYS);
  requireEuropeSource(value.version===2&&value.market==='europe'&&value.provider==='auto_api_mobilede','identity');
  requireEuropeSource(integerText(value.runId)&&integerText(value.attempt),'owner');
  requireEuropeSource(typeof value.producerSha==='string'&&SHA1.test(value.producerSha)&&value.producerSha!=='0'.repeat(40),'producer');
  const scope=validateEuropeSourceScope(value.scope);
  requireEuropeSource(value.scopeSha256===EUROPE_SOURCE_SCOPE_SHA256,'scope_digest');
  return Object.freeze({version:2,market:'europe',provider:'auto_api_mobilede',runId:value.runId,
    attempt:value.attempt,producerSha:value.producerSha,scope,scopeSha256:EUROPE_SOURCE_SCOPE_SHA256});
}

export function europeSourceRoot(identity) {
  const checked=validateEuropeSourceIdentity(identity);
  return `${EUROPE_SOURCE_NAMESPACE}/${checked.runId}/${checked.attempt}/source/`;
}
export function europeSourceKey(identity,kind,page) {
  const root=europeSourceRoot(identity);
  if (kind==='start'||kind==='complete') {
    requireEuropeSource(page===undefined,'key_page');return root+kind+'.json';
  }
  requireEuropeSource(['page','receipt'].includes(kind)&&europeSourcePositiveInteger(page),'key_kind');
  return root+(kind==='page'?'pages/':'page-receipts/')+page+'.json';
}

/** Strict v2 only. Legacy envelopes, missing scopes and unknown extra fields
 * cannot be converted to a all-years complete source by this validator. */
export function validateEuropeSourceRecord(value,identity,kind) {
  const expected=validateEuropeSourceIdentity(identity);
  requireEuropeSource(Object.hasOwn(FIELDS,kind),'record_kind');
  fields(value,[...IDENTITY_KEYS,...FIELDS[kind]]);
  const actual=validateEuropeSourceIdentity(Object.fromEntries(IDENTITY_KEYS.map(key=>[key,value[key]])));
  for (const key of IDENTITY_KEYS.filter(key=>key!=='scope')) requireEuropeSource(actual[key]===expected[key],'saved_identity');
  requireEuropeSource(value.kind===KINDS[kind],'record_kind');
  europeSourceTimestamp(value.startedAt);europeSourceTimestamp(value.observedAt);
  requireEuropeSource(value.observedAt===value.startedAt,'observation');
  if (kind==='start') return value;
  requireEuropeSource(SHA256.test(value.startSha256||''),'start_digest');
  if (kind==='page') {
    requireEuropeSource(europeSourcePositiveInteger(value.page)&&natural(value.count)&&natural(value.totalCount)
      &&value.totalCount>=value.count&&europeSourcePositiveInteger(value.pageBytes),'page_count');
    requireEuropeSource(value.next===null||value.next===value.page+1&&europeSourcePositiveInteger(value.next)&&value.count>0,'next_page');
    requireEuropeSource(SHA256.test(value.pageSha256||'')
      &&(value.previousReceiptSha256===null||SHA256.test(value.previousReceiptSha256||'')),'page_digest');
    europeSourceTimestamp(value.recordedAt);
  } else {
    requireEuropeSource(europeSourcePositiveInteger(value.pages)&&europeSourcePositiveInteger(value.count)
      &&value.terminalPage===value.pages&&value.terminalNext===null,'terminal');
    requireEuropeSource(SHA256.test(value.lastReceiptSha256||''),'terminal_digest');
    europeSourceTimestamp(value.completedAt);
  }
  return value;
}

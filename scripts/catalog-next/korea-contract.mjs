// Korea K1a source-only contract. No publication, transport or storage factory.
import {createHash} from 'node:crypto';
import {marketPolicy} from './market-policy.mjs';

export const KOREA_SOURCE_VERSION = 2;
export const KOREA_SOURCE_SCOPE = Object.freeze({platform:'encar', endpoint:'offers', year_from:2015, for_sale:1});
export const KOREA_SOURCE_SCOPE_SHA256 = '9a83106c02264663628b0a5c0a121d7322316fc8ef67335777d2b1e680884101';
export const KOREA_SOURCE_NAMESPACE = 'catalog/market-rebuild/v1/korea/runs';
const IDENTITY_KEYS = ['version','market','provider','runId','attempt','producerSha','scope','scopeSha256'];
const FIELDS = {
  start:['kind','startedAt','observedAt'],
  page:['kind','startedAt','observedAt','startSha256','page','next','count','totalCount','pageBytes','pageSha256','previousReceiptSha256','recordedAt'],
  complete:['kind','startedAt','observedAt','startSha256','pages','count','lastReceiptSha256','terminalPage','terminalNext','completedAt'],
};
const KINDS = {start:'korea-source-start-v2',page:'korea-source-page-v2',complete:'korea-source-complete-v2'};
const SHA256 = /^[a-f0-9]{64}$/;
const SHA1 = /^[a-f0-9]{40}$/;

export function requireKoreaSource(value, code) {
  if (!value) throw Error('korea_source_'+code);
}
export function koreaSourceDigest(bytes) {
  requireKoreaSource(typeof bytes==='string'||bytes instanceof Uint8Array,'digest_bytes');
  return createHash('sha256').update(bytes).digest('hex');
}
const natural = value => Number.isSafeInteger(value) && value>=0;
export const koreaSourcePositiveInteger = value => Number.isSafeInteger(value) && value>0;
const integerText = value => typeof value==='string' && /^[1-9]\d*$/.test(value)
  && koreaSourcePositiveInteger(Number(value)) && String(Number(value))===value;
const plain = value => value!==null && typeof value==='object' && !Array.isArray(value)
  && [Object.prototype,null].includes(Object.getPrototypeOf(value));
function fields(value, expected) {
  requireKoreaSource(plain(value),'record_shape');
  const own=Object.getOwnPropertyDescriptors(value),keys=Reflect.ownKeys(own);
  requireKoreaSource(keys.length===expected.length&&keys.every(key=>typeof key==='string'&&expected.includes(key)
    &&Object.hasOwn(own[key],'value')&&own[key].enumerable),'record_fields');
}

export function koreaSourceTimestamp(value) {
  requireKoreaSource(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
    &&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value,'timestamp');
  return Date.parse(value);
}

/** Capture JSON data without coercion, getters, toJSON, sparse arrays or loss of
 * unsafe integer IDs. The resulting bytes are saved JSON, not HTTP wire bytes. */
function jsonData(value, seen=new Set()) {
  if (value===null||typeof value==='string'||typeof value==='boolean') return value;
  if (typeof value==='number') {
    requireKoreaSource(Number.isFinite(value)&&!Object.is(value,-0)
      &&(!Number.isInteger(value)||Number.isSafeInteger(value)),'json_number');
    return value;
  }
  requireKoreaSource(value&&typeof value==='object'&&!seen.has(value),'json_value');
  seen.add(value);
  try {
    const own=Object.getOwnPropertyDescriptors(value),names=Reflect.ownKeys(own);
    if (Array.isArray(value)) {
      requireKoreaSource(names.length===value.length+1&&names.includes('length')
        &&Array.from({length:value.length},(_,index)=>String(index)).every(key=>Object.hasOwn(own,key)
          &&Object.hasOwn(own[key],'value')&&own[key].enumerable),'json_array');
      return Array.from({length:value.length},(_,index)=>jsonData(own[String(index)].value,seen));
    }
    requireKoreaSource(plain(value)&&names.every(key=>typeof key==='string'
      &&Object.hasOwn(own[key],'value')&&own[key].enumerable),'json_object');
    return Object.fromEntries(names.map(key=>[key,jsonData(own[key].value,seen)]));
  } finally { seen.delete(value); }
}
export function koreaSourceBytes(value) {
  return Buffer.from(JSON.stringify(jsonData(value))+'\n','utf8');
}
export function readKoreaSourceJson(bytes) {
  requireKoreaSource(bytes instanceof Uint8Array&&bytes.byteLength>0,'saved_bytes');
  let value;
  try { value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)); }
  catch { throw Error('korea_source_saved_json'); }
  // Canonical producer serialization also rejects duplicate JSON keys and
  // serialization-dependent ambiguity in a purported v2 saved record.
  requireKoreaSource(koreaSourceBytes(value).equals(Buffer.from(bytes)),'saved_serialization');
  return value;
}

export function validateKoreaSourceScope(value) {
  fields(value,['platform','endpoint','year_from','for_sale']);
  for (const name of Object.keys(KOREA_SOURCE_SCOPE)) requireKoreaSource(value[name]===KOREA_SOURCE_SCOPE[name],'scope');
  const scope={...KOREA_SOURCE_SCOPE};
  requireKoreaSource(koreaSourceDigest(JSON.stringify(scope))===KOREA_SOURCE_SCOPE_SHA256,'scope_digest_definition');
  const policy=marketPolicy('korea');
  requireKoreaSource(policy.version===1&&policy.market==='korea'&&policy.provider==='auto_api'&&policy.source==='encar'
    &&policy.minimumYear===scope.year_from&&policy.intervalDays===2&&policy.timezone==='Asia/Krasnoyarsk','policy');
  return Object.freeze(scope);
}

export function createKoreaSourceIdentity(value) {
  fields(value,['runId','attempt','producerSha','scope']);
  return validateKoreaSourceIdentity({version:2,market:'korea',provider:'auto_api_encar',
    runId:value.runId,attempt:value.attempt,producerSha:value.producerSha,
    scope:validateKoreaSourceScope(value.scope),scopeSha256:KOREA_SOURCE_SCOPE_SHA256});
}
export function validateKoreaSourceIdentity(value) {
  fields(value,IDENTITY_KEYS);
  requireKoreaSource(value.version===2&&value.market==='korea'&&value.provider==='auto_api_encar','identity');
  requireKoreaSource(integerText(value.runId)&&integerText(value.attempt),'owner');
  requireKoreaSource(typeof value.producerSha==='string'&&SHA1.test(value.producerSha)&&value.producerSha!=='0'.repeat(40),'producer');
  const scope=validateKoreaSourceScope(value.scope);
  requireKoreaSource(value.scopeSha256===KOREA_SOURCE_SCOPE_SHA256,'scope_digest');
  return Object.freeze({version:2,market:'korea',provider:'auto_api_encar',runId:value.runId,
    attempt:value.attempt,producerSha:value.producerSha,scope,scopeSha256:KOREA_SOURCE_SCOPE_SHA256});
}

export function koreaSourceRoot(identity) {
  const checked=validateKoreaSourceIdentity(identity);
  return `${KOREA_SOURCE_NAMESPACE}/${checked.runId}/${checked.attempt}/source/`;
}
export function koreaSourceKey(identity,kind,page) {
  const root=koreaSourceRoot(identity);
  if (kind==='start'||kind==='complete') {
    requireKoreaSource(page===undefined,'key_page');return root+kind+'.json';
  }
  requireKoreaSource(['page','receipt'].includes(kind)&&koreaSourcePositiveInteger(page),'key_kind');
  return root+(kind==='page'?'pages/':'page-receipts/')+page+'.json';
}

/** Strict v2 only. Legacy envelopes, missing scopes and unknown extra fields
 * cannot be converted to a complete2015 source by this validator. */
export function validateKoreaSourceRecord(value,identity,kind) {
  const expected=validateKoreaSourceIdentity(identity);
  requireKoreaSource(Object.hasOwn(FIELDS,kind),'record_kind');
  fields(value,[...IDENTITY_KEYS,...FIELDS[kind]]);
  const actual=validateKoreaSourceIdentity(Object.fromEntries(IDENTITY_KEYS.map(key=>[key,value[key]])));
  for (const key of IDENTITY_KEYS.filter(key=>key!=='scope')) requireKoreaSource(actual[key]===expected[key],'saved_identity');
  requireKoreaSource(value.kind===KINDS[kind],'record_kind');
  koreaSourceTimestamp(value.startedAt);koreaSourceTimestamp(value.observedAt);
  requireKoreaSource(value.observedAt===value.startedAt,'observation');
  if (kind==='start') return value;
  requireKoreaSource(SHA256.test(value.startSha256||''),'start_digest');
  if (kind==='page') {
    requireKoreaSource(koreaSourcePositiveInteger(value.page)&&natural(value.count)&&natural(value.totalCount)
      &&value.totalCount>=value.count&&koreaSourcePositiveInteger(value.pageBytes),'page_count');
    requireKoreaSource(value.next===null||value.next===value.page+1&&koreaSourcePositiveInteger(value.next)&&value.count>0,'next_page');
    requireKoreaSource(SHA256.test(value.pageSha256||'')
      &&(value.previousReceiptSha256===null||SHA256.test(value.previousReceiptSha256||'')),'page_digest');
    koreaSourceTimestamp(value.recordedAt);
  } else {
    requireKoreaSource(koreaSourcePositiveInteger(value.pages)&&koreaSourcePositiveInteger(value.count)
      &&value.terminalPage===value.pages&&value.terminalNext===null,'terminal');
    requireKoreaSource(SHA256.test(value.lastReceiptSha256||''),'terminal_digest');
    koreaSourceTimestamp(value.completedAt);
  }
  return value;
}

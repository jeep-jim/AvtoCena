// Uae complete-snapshot source-only contract. No publication, transport or storage factory.
import {createHash} from 'node:crypto';
import {marketPolicy} from './market-policy.mjs';

export const UAE_SOURCE_VERSION = 2;
export const UAE_SOURCE_SCOPE = Object.freeze({platform:'dubicars', endpoint:'offers'});
export const UAE_SOURCE_SCOPE_SHA256 = 'cfdbcfa88dbccd164163281601e4f63668f005043af8614a20c8789401ce63b9';
export const UAE_SOURCE_NAMESPACE = 'catalog/market-rebuild/v1/uae/runs';
const IDENTITY_KEYS = ['version','market','provider','runId','attempt','producerSha','scope','scopeSha256'];
const FIELDS = {
  start:['kind','startedAt','observedAt'],
  page:['kind','startedAt','observedAt','startSha256','page','next','count','totalCount','pageBytes','pageSha256','previousReceiptSha256','recordedAt'],
  complete:['kind','startedAt','observedAt','startSha256','pages','count','lastReceiptSha256','terminalPage','terminalNext','completedAt'],
};
const KINDS = {start:'uae-source-start-v2',page:'uae-source-page-v2',complete:'uae-source-complete-v2'};
const SHA256 = /^[a-f0-9]{64}$/;
const SHA1 = /^[a-f0-9]{40}$/;

export function requireUaeSource(value, code) {
  if (!value) throw Error('uae_source_'+code);
}
export function uaeSourceDigest(bytes) {
  requireUaeSource(typeof bytes==='string'||bytes instanceof Uint8Array,'digest_bytes');
  return createHash('sha256').update(bytes).digest('hex');
}
const natural = value => Number.isSafeInteger(value) && value>=0;
export const uaeSourcePositiveInteger = value => Number.isSafeInteger(value) && value>0;
const integerText = value => typeof value==='string' && /^[1-9]\d*$/.test(value)
  && uaeSourcePositiveInteger(Number(value)) && String(Number(value))===value;
const plain = value => value!==null && typeof value==='object' && !Array.isArray(value)
  && [Object.prototype,null].includes(Object.getPrototypeOf(value));
function fields(value, expected) {
  requireUaeSource(plain(value),'record_shape');
  const own=Object.getOwnPropertyDescriptors(value),keys=Reflect.ownKeys(own);
  requireUaeSource(keys.length===expected.length&&keys.every(key=>typeof key==='string'&&expected.includes(key)
    &&Object.hasOwn(own[key],'value')&&own[key].enumerable),'record_fields');
}

export function uaeSourceTimestamp(value) {
  requireUaeSource(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
    &&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value,'timestamp');
  return Date.parse(value);
}

/** Capture JSON data without coercion, getters, toJSON, sparse arrays or loss of
 * unsafe integer IDs. The resulting bytes are saved JSON, not HTTP wire bytes. */
function jsonData(value, seen=new Set()) {
  if (value===null||typeof value==='string'||typeof value==='boolean') return value;
  if (typeof value==='number') {
    requireUaeSource(Number.isFinite(value)&&!Object.is(value,-0)
      &&(!Number.isInteger(value)||Number.isSafeInteger(value)),'json_number');
    return value;
  }
  requireUaeSource(value&&typeof value==='object'&&!seen.has(value),'json_value');
  seen.add(value);
  try {
    const own=Object.getOwnPropertyDescriptors(value),names=Reflect.ownKeys(own);
    if (Array.isArray(value)) {
      requireUaeSource(names.length===value.length+1&&names.includes('length')
        &&Array.from({length:value.length},(_,index)=>String(index)).every(key=>Object.hasOwn(own,key)
          &&Object.hasOwn(own[key],'value')&&own[key].enumerable),'json_array');
      return Array.from({length:value.length},(_,index)=>jsonData(own[String(index)].value,seen));
    }
    requireUaeSource(plain(value)&&names.every(key=>typeof key==='string'
      &&Object.hasOwn(own[key],'value')&&own[key].enumerable),'json_object');
    return Object.fromEntries(names.map(key=>[key,jsonData(own[key].value,seen)]));
  } finally { seen.delete(value); }
}
export function uaeSourceBytes(value) {
  return Buffer.from(JSON.stringify(jsonData(value))+'\n','utf8');
}
export function readUaeSourceJson(bytes) {
  requireUaeSource(bytes instanceof Uint8Array&&bytes.byteLength>0,'saved_bytes');
  let value;
  try { value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)); }
  catch { throw Error('uae_source_saved_json'); }
  // Canonical producer serialization also rejects duplicate JSON keys and
  // serialization-dependent ambiguity in a purported v2 saved record.
  requireUaeSource(uaeSourceBytes(value).equals(Buffer.from(bytes)),'saved_serialization');
  return value;
}

export function validateUaeSourceScope(value) {
  fields(value,['platform','endpoint']);
  for (const name of Object.keys(UAE_SOURCE_SCOPE)) requireUaeSource(value[name]===UAE_SOURCE_SCOPE[name],'scope');
  const scope={...UAE_SOURCE_SCOPE};
  requireUaeSource(uaeSourceDigest(JSON.stringify(scope))===UAE_SOURCE_SCOPE_SHA256,'scope_digest_definition');
  const policy=marketPolicy('uae');
  requireUaeSource(policy.version===1&&policy.market==='uae'&&policy.provider==='auto_api'&&policy.source==='dubicars'
    &&policy.minimumYear===null&&policy.intervalDays===2&&policy.timezone==='Asia/Krasnoyarsk','policy');
  return Object.freeze(scope);
}

export function createUaeSourceIdentity(value) {
  fields(value,['runId','attempt','producerSha','scope']);
  return validateUaeSourceIdentity({version:2,market:'uae',provider:'auto_api_dubicars',
    runId:value.runId,attempt:value.attempt,producerSha:value.producerSha,
    scope:validateUaeSourceScope(value.scope),scopeSha256:UAE_SOURCE_SCOPE_SHA256});
}
export function validateUaeSourceIdentity(value) {
  fields(value,IDENTITY_KEYS);
  requireUaeSource(value.version===2&&value.market==='uae'&&value.provider==='auto_api_dubicars','identity');
  requireUaeSource(integerText(value.runId)&&integerText(value.attempt),'owner');
  requireUaeSource(typeof value.producerSha==='string'&&SHA1.test(value.producerSha)&&value.producerSha!=='0'.repeat(40),'producer');
  const scope=validateUaeSourceScope(value.scope);
  requireUaeSource(value.scopeSha256===UAE_SOURCE_SCOPE_SHA256,'scope_digest');
  return Object.freeze({version:2,market:'uae',provider:'auto_api_dubicars',runId:value.runId,
    attempt:value.attempt,producerSha:value.producerSha,scope,scopeSha256:UAE_SOURCE_SCOPE_SHA256});
}

export function uaeSourceRoot(identity) {
  const checked=validateUaeSourceIdentity(identity);
  return `${UAE_SOURCE_NAMESPACE}/${checked.runId}/${checked.attempt}/source/`;
}
export function uaeSourceKey(identity,kind,page) {
  const root=uaeSourceRoot(identity);
  if (kind==='start'||kind==='complete') {
    requireUaeSource(page===undefined,'key_page');return root+kind+'.json';
  }
  requireUaeSource(['page','receipt'].includes(kind)&&uaeSourcePositiveInteger(page),'key_kind');
  return root+(kind==='page'?'pages/':'page-receipts/')+page+'.json';
}

/** Strict v2 only. Legacy envelopes, missing scopes and unknown extra fields
 * cannot be converted to a all-years complete source by this validator. */
export function validateUaeSourceRecord(value,identity,kind) {
  const expected=validateUaeSourceIdentity(identity);
  requireUaeSource(Object.hasOwn(FIELDS,kind),'record_kind');
  fields(value,[...IDENTITY_KEYS,...FIELDS[kind]]);
  const actual=validateUaeSourceIdentity(Object.fromEntries(IDENTITY_KEYS.map(key=>[key,value[key]])));
  for (const key of IDENTITY_KEYS.filter(key=>key!=='scope')) requireUaeSource(actual[key]===expected[key],'saved_identity');
  requireUaeSource(value.kind===KINDS[kind],'record_kind');
  uaeSourceTimestamp(value.startedAt);uaeSourceTimestamp(value.observedAt);
  requireUaeSource(value.observedAt===value.startedAt,'observation');
  if (kind==='start') return value;
  requireUaeSource(SHA256.test(value.startSha256||''),'start_digest');
  if (kind==='page') {
    requireUaeSource(uaeSourcePositiveInteger(value.page)&&natural(value.count)&&natural(value.totalCount)
      &&value.totalCount>=value.count&&uaeSourcePositiveInteger(value.pageBytes),'page_count');
    requireUaeSource(value.next===null||value.next===value.page+1&&uaeSourcePositiveInteger(value.next)&&value.count>0,'next_page');
    requireUaeSource(SHA256.test(value.pageSha256||'')
      &&(value.previousReceiptSha256===null||SHA256.test(value.previousReceiptSha256||'')),'page_digest');
    uaeSourceTimestamp(value.recordedAt);
  } else {
    requireUaeSource(uaeSourcePositiveInteger(value.pages)&&uaeSourcePositiveInteger(value.count)
      &&value.terminalPage===value.pages&&value.terminalNext===null,'terminal');
    requireUaeSource(SHA256.test(value.lastReceiptSha256||''),'terminal_digest');
    uaeSourceTimestamp(value.completedAt);
  }
  return value;
}

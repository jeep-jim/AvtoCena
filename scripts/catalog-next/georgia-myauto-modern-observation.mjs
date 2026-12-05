import {createHash,randomUUID} from 'node:crypto';
import {parserSourceRoot} from './parser-source-storage.mjs';
import {analyzeMyAutoModernResource} from './georgia-myauto-modern-analysis.mjs';
import {MYAUTO_MODERN_RESOURCES,MYAUTO_MODERN_SOURCE_ID,MYAUTO_MODERN_SCOPE,MYAUTO_MODERN_SCOPE_SHA256,MYAUTO_MODERN_MAX_BODY,MYAUTO_MODERN_NO_AUTHORITY} from './georgia-myauto-modern-scope.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => Buffer.from(JSON.stringify(value) + '\n');
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const exact = (value,keys) => record(value) && Object.keys(value).length === keys.length
  && Object.keys(value).every(key => keys.includes(key));
const positive = value => Number.isSafeInteger(value) && value > 0;
const natural = value => Number.isSafeInteger(value) && value >= 0;
const SHA = /^[a-f0-9]{64}$/;
const need = (condition,code) => {if (!condition) throw Error('georgia_myauto_modern_observation_' + code);};
const scope=MYAUTO_MODERN_SCOPE,scopeSha256=MYAUTO_MODERN_SCOPE_SHA256,NO_AUTHORITY=MYAUTO_MODERN_NO_AUTHORITY;
const sourceFor=id=>id===MYAUTO_MODERN_SOURCE_ID;
const stamp = value => {
  need(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value,'timestamp');
  return Date.parse(value);
};

export function myAutoModernObservationRoot(identity) {
  need(identity?.revision !== '0'.repeat(40),'identity');
  return parserSourceRoot('georgia',identity);
}
function context(identity,storage,assertAuthority) {
  const root = myAutoModernObservationRoot(identity);
  need(storage?.root === root && typeof storage.assertPrivateBucket === 'function'
    && typeof storage.read === 'function','storage');
  if (assertAuthority !== undefined) need(typeof assertAuthority === 'function' && typeof storage.create === 'function','write_capability');
  return {identity:Object.freeze({...identity}),root,storage,assertAuthority};
}
async function privacy(ctx) {
  try {need(await ctx.storage.assertPrivateBucket() !== false,'private_bucket');}
  catch {throw Error('georgia_myauto_modern_observation_private_bucket');}
}
async function permitted(ctx,sourceId) {
  need(sourceFor(sourceId) && typeof ctx.assertAuthority === 'function','authority');
  try {return await ctx.assertAuthority(sourceId) !== false;}
  catch {throw Error('georgia_myauto_modern_observation_authority_unverified');}
}
async function authority(ctx,sourceId) {
  if (sourceId) {need(await permitted(ctx,sourceId),'authority');return;}
  for (const source of MYAUTO_MODERN_RESOURCES) if (await permitted(ctx,source.sourceId)) return;
  throw Error('georgia_myauto_modern_observation_all_sources_disabled');
}
async function read(ctx,key) {
  if(ctx.assertAuthority)await authority(ctx,MYAUTO_MODERN_SOURCE_ID);await privacy(ctx);
  let bytes;
  try {bytes = await ctx.storage.read(key);} catch {throw Error('georgia_myauto_modern_observation_read_failed');}
  need(bytes === null || bytes instanceof Uint8Array,'read_shape');
  if(ctx.assertAuthority)await authority(ctx,MYAUTO_MODERN_SOURCE_ID);
  return bytes === null ? null : Buffer.from(bytes);
}
async function immutable(ctx,key,bytes,sourceId) {
  await authority(ctx,sourceId);await privacy(ctx);await authority(ctx,sourceId);
  const expected = Buffer.from(bytes);
  try {await ctx.storage.create(key,Buffer.from(expected),{ifNoneMatch:'*'});} catch { /* exact readback resolves acknowledgement loss */ }
  const actual = await read(ctx,key);
  need(actual !== null && actual.equals(expected),'immutable_readback');
  await authority(ctx,sourceId);
  return {key,bytes:expected.length,sha256:hash(expected)};
}
function metadata(ctx,kind) {return {version:1,kind,market:'georgia',identity:ctx.identity,scopeSha256};}
function locations(ctx,source) {return {raw:ctx.root+'raw/'+source.route+'/'+source.sequence+'.bin',receipt:ctx.root+'response-receipts/'+source.route+'/'+source.sequence+'.json'};}
function descriptor(source) {return {method:'GET',url:source.url,headersSha256:hash(JSON.stringify(source.headers))};}
function contentType(value) {
  const type = typeof value === 'string' ? value.split(';')[0].trim().toLowerCase() : '';
  return ['text/html','application/xhtml+xml','application/json','application/ld+json','text/plain','application/octet-stream','application/javascript','text/javascript','application/x-javascript'].includes(type)
    ? type : type ? 'other' : 'missing';
}
function unavailable(reason) {return {status:reason,analysis:null,reasons:[reason]};}
function analyze(source,bytes,response) {return analyzeMyAutoModernResource({resourceId:source.resourceId,bytes,response});}
function publicObservation(source,receipt) {
  return {sourceId:source.sourceId,resourceId:source.resourceId,resourceSequence:source.sequence,
    resourceKind:source.kind,requestUrl:source.url,requestAttempted:true,
    httpStatus:receipt.response.httpStatus,contentType:receipt.response.contentType,
    contentEncoding:receipt.response.contentEncoding,locationCount:receipt.response.locations.length,
    bytes:receipt.raw?.bytes??null,rawSha256:receipt.raw?.sha256??null,observedAt:receipt.receivedAt,
    failure:receipt.failure,discovery:receipt.analysis};
}
function summary(ctx,collection,pin,observations) {
  return {version:1,kind:'georgia-myauto-modern-observation-v1',identity:ctx.identity,observationComplete:true,
    startedAt:collection.startedAt,finishedAt:collection.finishedAt,observations,collection:pin,...NO_AUTHORITY};
}

/** Saves the four browser-observed resources in fixed order, each before its static analysis.
 * HTTP refusal, transport failure and unknown markup remain independent source
 * observations. A storage/privacy/authority failure stops the invocation.
 * Unknown years, prices, images and full pagination are never normalized here. */
export async function collectMyAutoModernObservation({identity,storage,assertAuthority,request,
  now = () => new Date().toISOString()} = {}) {
  const ctx = context(identity,storage,assertAuthority);
  need(typeof request === 'function' && typeof now === 'function','capabilities');
  await privacy(ctx);await authority(ctx);
  need(await read(ctx,ctx.root+'invocation.json') === null,'invocation_exists');
  let prior = -Infinity;
  const clock = () => {const value = now(),time = stamp(value);need(time >= prior,'clock_regressed');prior = time;return value;};
  const startedAt = clock(),invocation = {...metadata(ctx,'georgia-myauto-modern-observation-invocation-v1'),scope,startedAt,nonce:randomUUID()};
  const invocationPin = await immutable(ctx,ctx.root+'invocation.json',json(invocation));
  const pins = [],observations = [];
  for (const source of MYAUTO_MODERN_RESOURCES) {
    need(await permitted(ctx,source.sourceId),'authority');
    await privacy(ctx);await authority(ctx,source.sourceId);
    const place = locations(ctx,source),requestedAt = clock();
    let response,bytes,receivedAt = null,retainedAt = null,raw = null,failure = null;
    const responseMeta = {httpStatus:null,contentType:null,contentEncoding:null,redirected:false,locations:[]};
    try {response = await request(source.url,{method:'GET',headers:{...source.headers},...(source.cache ? {cache:source.cache} : {}),
      redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(30000)});}
    catch {failure = 'request_failed';}
    if (!failure) {
      if (!response || !Number.isInteger(response.status) || response.status < 100 || response.status > 599
        || typeof response.arrayBuffer !== 'function' || typeof response.headers?.get !== 'function') failure = 'invalid_response';
      else {
        responseMeta.httpStatus = response.status;responseMeta.contentType = contentType(response.headers.get('content-type'));
        const encoding=response.headers.get('content-encoding')?.trim().toLowerCase()??'';responseMeta.contentEncoding=['identity','gzip','br','deflate'].includes(encoding)?encoding:encoding?'other':'missing';
        const locations=response.locationValues??[];need(Array.isArray(locations)&&locations.length<=4&&locations.every(value=>typeof value==='string'&&value.length<=8192&&!/[\x00-\x1f\x7f]/.test(value)),'location_headers');responseMeta.locations=[...locations];
        responseMeta.redirected = Boolean(response.redirected || response.url && response.url !== source.url);
        try {bytes = Buffer.from(await response.arrayBuffer());} catch {failure = 'response_read_failed';}
        if (!failure) receivedAt = clock();
      }
    }
    if (bytes) {need(bytes.length<=MYAUTO_MODERN_MAX_BODY,'body_size');raw = await immutable(ctx,place.raw,bytes,source.sourceId);retainedAt = clock();}
    const analysis = failure ? unavailable(failure) : analyze(source,bytes,responseMeta),analysedAt = clock();
    const receipt = {...metadata(ctx,'georgia-myauto-modern-observation-response-v1'),sourceId:source.sourceId,resourceId:source.resourceId,route:source.route,sequence:source.sequence,
      invocationSha256:invocationPin.sha256,request:descriptor(source),requestedAt,receivedAt,retainedAt,analysedAt,
      response:responseMeta,raw,failure,analysis};
    const pin = await immutable(ctx,place.receipt,json(receipt),source.sourceId);
    pins.push({sourceId:source.sourceId,resourceId:source.resourceId,sequence:source.sequence,route:source.route,receipt:pin});observations.push(publicObservation(source,receipt));
  }
  const collection = {...metadata(ctx,'georgia-myauto-modern-observation-collection-v1'),invocation:invocationPin,
    startedAt,finishedAt:clock(),sources:pins,...NO_AUTHORITY};
  const pin = await immutable(ctx,ctx.root+'collection.json',json(collection));
  return summary(ctx,collection,pin,observations);
}
async function readRecord(ctx,pin,key) {
  need(exact(pin,['key','bytes','sha256']) && pin.key === key && positive(pin.bytes) && SHA.test(pin.sha256 ?? ''),'record_pin');
  const bytes = await read(ctx,key);
  need(bytes !== null && bytes.length === pin.bytes && hash(bytes) === pin.sha256,'record_changed');
  let value;try {value = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));} catch {throw Error('georgia_myauto_modern_observation_record_json');}
  need(record(value) && json(value).equals(bytes),'record_encoding');return value;
}
function bound(ctx,value,kind,keys) {
  const expected = metadata(ctx,kind);
  need(exact(value,[...Object.keys(expected),...keys]) && Object.keys(expected).every(key => same(value[key],expected[key])),'record_identity');
}

/** Recomputes every public structural observation from its digest-bound private
 * raw response. This is diagnostic readback, never full-market verification. */
export async function openMyAutoModernObservation({identity,storage,expectedCollection,assertAuthority} = {}) {
  const ctx = context(identity,storage);ctx.assertAuthority=assertAuthority;await privacy(ctx);
  const collection = await readRecord(ctx,expectedCollection,ctx.root+'collection.json');
  bound(ctx,collection,'georgia-myauto-modern-observation-collection-v1',['invocation','startedAt','finishedAt','sources',...Object.keys(NO_AUTHORITY)]);
  need(Object.keys(NO_AUTHORITY).every(key => collection[key] === NO_AUTHORITY[key]),'authority_claim');
  const invocation = await readRecord(ctx,collection.invocation,ctx.root+'invocation.json');
  bound(ctx,invocation,'georgia-myauto-modern-observation-invocation-v1',['scope','startedAt','nonce']);
  need(same(invocation.scope,scope) && invocation.startedAt === collection.startedAt&&/^[a-f0-9-]{36}$/.test(invocation.nonce??''),'invocation_scope');
  const start = stamp(collection.startedAt),end = stamp(collection.finishedAt);
  need(start <= end && Array.isArray(collection.sources) && collection.sources.length === 4,'collection_shape');
  const observations = [];let previous = start;
  for (const [index,pin] of collection.sources.entries()) {
    const source = MYAUTO_MODERN_RESOURCES[index];
    need(exact(pin,['sourceId','resourceId','sequence','route','receipt']) && pin.sourceId === source.sourceId && pin.resourceId===source.resourceId && pin.sequence===source.sequence && pin.route === source.route,'source_order');
    const place = locations(ctx,source),receipt = await readRecord(ctx,pin.receipt,place.receipt);
    bound(ctx,receipt,'georgia-myauto-modern-observation-response-v1',['sourceId','resourceId','route','sequence','invocationSha256','request',
      'requestedAt','receivedAt','retainedAt','analysedAt','response','raw','failure','analysis']);
    need(receipt.sourceId === source.sourceId && receipt.route === source.route && receipt.sequence === source.sequence && receipt.resourceId===source.resourceId
      && receipt.invocationSha256 === collection.invocation.sha256 && same(receipt.request,descriptor(source)),'response_binding');
    need(exact(receipt.response,['httpStatus','contentType','contentEncoding','redirected','locations'])
      &&[null,'identity','gzip','br','deflate','other','missing'].includes(receipt.response.contentEncoding) && typeof receipt.response.redirected === 'boolean'
      && Array.isArray(receipt.response.locations)&&receipt.response.locations.length<=4&&receipt.response.locations.every(value=>typeof value==='string'&&value.length<=8192&&!/[\x00-\x1f\x7f]/.test(value))
      && (receipt.response.httpStatus === null || Number.isInteger(receipt.response.httpStatus) && receipt.response.httpStatus >= 100 && receipt.response.httpStatus <= 599)
      && [null,'missing','other','text/html','application/xhtml+xml','application/json','application/ld+json','text/plain','application/octet-stream','application/javascript','text/javascript','application/x-javascript'].includes(receipt.response.contentType),'response_metadata');
    const times = [previous,stamp(receipt.requestedAt),
      ...(receipt.receivedAt === null ? [] : [stamp(receipt.receivedAt)]),
      ...(receipt.retainedAt === null ? [] : [stamp(receipt.retainedAt)]),stamp(receipt.analysedAt),end];
    need(times.every((value,i) => i === 0 || value >= times[i-1]),'chronology');previous = stamp(receipt.analysedAt);
    let analysis;
    if (receipt.raw === null) {
      need(['request_failed','invalid_response','response_read_failed'].includes(receipt.failure)
        && receipt.receivedAt === null && receipt.retainedAt === null,'missing_response');
      analysis = unavailable(receipt.failure);
    } else {
      need(receipt.failure === null && receipt.receivedAt !== null && receipt.retainedAt !== null
        && exact(receipt.raw,['key','bytes','sha256']) && receipt.raw.key === place.raw
        && natural(receipt.raw.bytes) && receipt.raw.bytes<=MYAUTO_MODERN_MAX_BODY && SHA.test(receipt.raw.sha256 ?? ''),'raw_pin');
      const bytes = await read(ctx,place.raw);
      need(bytes !== null && bytes.length === receipt.raw.bytes && hash(bytes) === receipt.raw.sha256,'raw_changed');
      analysis = analyze(source,bytes,receipt.response);
    }
    need(same(receipt.analysis,analysis),'analysis_changed');observations.push(publicObservation(source,receipt));
  }
  return summary(ctx,collection,expectedCollection,observations);
}

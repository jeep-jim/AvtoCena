import {createHash,randomUUID} from 'node:crypto';
import {parserSourceRoot} from './parser-source-storage.mjs';
import {analyzeGeorgiaHtml} from './georgia-saved-source-analysis.mjs';
import {analyzeMyAutoSearchPageStructure} from './georgia-myauto-search-structure.mjs';

const HEADERS = Object.freeze({
  accept:'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
  'accept-language':'en-US,en;q=0.9,ka;q=0.8',
  'user-agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150 Safari/537.36',
});
/** The GET action and year_from control are confirmed in the privately saved
 * MyAuto document (run47542732011/1, seq2), not inferred from an API. */
export const MYAUTO_SEARCH_OBSERVATION_SOURCE = Object.freeze({sourceId:'myauto_georgia_list',route:'myauto-list',
  url:'https://myauto.ge/en/s?year_from=2015',requestedMinimumYear:2015,headers:HEADERS,cache:'no-store'});
const GEORGIA_OBSERVATION_SOURCES = Object.freeze([MYAUTO_SEARCH_OBSERVATION_SOURCE]);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => Buffer.from(JSON.stringify(value) + '\n');
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const exact = (value,keys) => record(value) && Object.keys(value).length === keys.length
  && Object.keys(value).every(key => keys.includes(key));
const positive = value => Number.isSafeInteger(value) && value > 0;
const natural = value => Number.isSafeInteger(value) && value >= 0;
const SHA = /^[a-f0-9]{64}$/;
const need = (condition,code) => {if (!condition) throw Error('georgia_myauto_search_observation_' + code);};
const scope = Object.freeze({version:1,kind:'one-observed-myauto-search-form-submission',requestsPerSource:1,
  redirect:'manual',credentials:'omit',targetMinimumModelYear:2015,sources:GEORGIA_OBSERVATION_SOURCES});
const scopeSha256 = hash(JSON.stringify(scope));
const NO_AUTHORITY = Object.freeze({diagnosticOnly:true,sourceCompleteness:false,
  publicationAuthority:false,withdrawalAuthority:false});
const sourceFor = id => GEORGIA_OBSERVATION_SOURCES.find(source => source.sourceId === id);
const stamp = value => {
  need(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value,'timestamp');
  return Date.parse(value);
};

export function myAutoSearchObservationRoot(identity) {
  need(identity?.revision !== '0'.repeat(40),'identity');
  return parserSourceRoot('georgia',identity);
}
function context(identity,storage,assertAuthority) {
  const root = myAutoSearchObservationRoot(identity);
  need(storage?.root === root && typeof storage.assertPrivateBucket === 'function'
    && typeof storage.read === 'function','storage');
  if (assertAuthority !== undefined) need(typeof assertAuthority === 'function' && typeof storage.create === 'function','write_capability');
  return {identity:Object.freeze({...identity}),root,storage,assertAuthority};
}
async function privacy(ctx) {
  try {need(await ctx.storage.assertPrivateBucket() !== false,'private_bucket');}
  catch {throw Error('georgia_myauto_search_observation_private_bucket');}
}
async function permitted(ctx,sourceId) {
  need(sourceFor(sourceId) && typeof ctx.assertAuthority === 'function','authority');
  try {return await ctx.assertAuthority(sourceId) !== false;}
  catch {throw Error('georgia_myauto_search_observation_authority_unverified');}
}
async function authority(ctx,sourceId) {
  if (sourceId) {need(await permitted(ctx,sourceId),'authority');return;}
  for (const source of GEORGIA_OBSERVATION_SOURCES) if (await permitted(ctx,source.sourceId)) return;
  throw Error('georgia_myauto_search_observation_all_sources_disabled');
}
async function read(ctx,key) {
  let bytes;
  try {bytes = await ctx.storage.read(key);} catch {throw Error('georgia_myauto_search_observation_read_failed');}
  need(bytes === null || bytes instanceof Uint8Array,'read_shape');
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
function locations(ctx,source) {return {raw:ctx.root+'raw/'+source.route+'/1.bin',receipt:ctx.root+'response-receipts/'+source.route+'/1.json'};}
function descriptor(source) {return {method:'GET',url:source.url,headersSha256:hash(JSON.stringify(source.headers))};}
function contentType(value) {
  const type = typeof value === 'string' ? value.split(';')[0].trim().toLowerCase() : '';
  return ['text/html','application/xhtml+xml','application/json','application/ld+json','text/plain','application/octet-stream'].includes(type)
    ? type : type ? 'other' : 'missing';
}
function unavailable(reason) {return {status:reason,canonicalIdCount:null,evidence:null,reasons:[reason]};}
function redirectEvidence(response){
  const values=response.locations;let canonicalTarget=null;
  if(response.httpStatus>=300&&response.httpStatus<400&&values.length===1){try{
    const target=new URL(values[0],MYAUTO_SEARCH_OBSERVATION_SOURCE.url);
    if(target.protocol==='https:'&&target.hostname==='myauto.ge'&&!target.username&&!target.password&&!target.port&&!target.hash
      &&['/en/s','/en/s/'].includes(target.pathname)&&[...target.searchParams].length===1&&target.searchParams.get('year_from')==='2015')canonicalTarget=target.href;
  }catch{}}
  return {locationCount:values.length,canonicalTarget,followed:false};
}
function analyze(source,bytes,response) {
  if(response.redirected)return unavailable('unexpected_redirect');
  const structure=analyzeGeorgiaHtml({sourceId:source.sourceId,url:source.url,httpStatus:response.httpStatus,
    contentType:response.contentType,bytes});
  let search=null;
  if(structure.status==='listing_structure_observed'||structure.status==='listing_structure_unknown') {
    try{search=analyzeMyAutoSearchPageStructure({bytes,url:source.url});}
    catch(error){return {status:'search_structure_unrecognized',canonicalIdCount:structure.evidence?.canonicalIds??null,
      evidence:structure.evidence,search:null,reasons:[/^myauto_search_structure_[a-z_]+$/.test(error?.message??'')?error.message:'structure_failed']};}
  }
  return {status:structure.status,canonicalIdCount:structure.evidence?.canonicalIds??null,evidence:structure.evidence,
    search,redirect:redirectEvidence(response),reasons:structure.evidence?[]:[structure.status]};
}
function publicObservation(source,receipt) {
  if (!receipt) return {sourceId:source.sourceId,route:source.route,requestedMinimumYear:source.requestedMinimumYear,requestAttempted:false,status:'owner_disabled',
    httpStatus:null,contentType:null,bytes:null,rawSha256:null,observedAt:null,canonicalIdCount:null,evidence:null,reasons:['owner_disabled']};
  return {sourceId:source.sourceId,route:source.route,requestedMinimumYear:source.requestedMinimumYear,requestAttempted:true,httpStatus:receipt.response.httpStatus,
    contentType:receipt.response.contentType,bytes:receipt.raw?.bytes ?? null,rawSha256:receipt.raw?.sha256 ?? null,
    observedAt:receipt.receivedAt,...receipt.analysis};
}
function summary(ctx,collection,pin,observations) {
  return {version:1,kind:'georgia-myauto-search-observation-v1',identity:ctx.identity,observationComplete:true,
    startedAt:collection.startedAt,finishedAt:collection.finishedAt,observations,collection:pin,...NO_AUTHORITY};
}

/** Saves one current response per enabled source before parsing any body.
 * HTTP refusal, transport failure and unknown markup remain independent source
 * observations. A storage/privacy/authority failure stops the invocation.
 * Unknown years, prices, images and full pagination are never normalized here. */
export async function collectMyAutoSearchObservation({identity,storage,assertAuthority,request,
  now = () => new Date().toISOString()} = {}) {
  const ctx = context(identity,storage,assertAuthority);
  need(typeof request === 'function' && typeof now === 'function','capabilities');
  await privacy(ctx);await authority(ctx);
  need(await read(ctx,ctx.root+'invocation.json') === null,'invocation_exists');
  let prior = -Infinity;
  const clock = () => {const value = now(),time = stamp(value);need(time >= prior,'clock_regressed');prior = time;return value;};
  const startedAt = clock(),invocation = {...metadata(ctx,'georgia-myauto-search-observation-invocation-v1'),scope,startedAt,nonce:randomUUID()};
  const invocationPin = await immutable(ctx,ctx.root+'invocation.json',json(invocation));
  const pins = [],observations = [];
  for (const source of GEORGIA_OBSERVATION_SOURCES) {
    if (!await permitted(ctx,source.sourceId)) {pins.push({sourceId:source.sourceId,route:source.route,receipt:null});observations.push(publicObservation(source,null));continue;}
    await privacy(ctx);await authority(ctx,source.sourceId);
    const place = locations(ctx,source),requestedAt = clock();
    let response,bytes,receivedAt = null,retainedAt = null,raw = null,failure = null;
    const responseMeta = {httpStatus:null,contentType:null,redirected:false,locations:[]};
    try {response = await request(source.url,{method:'GET',headers:{...source.headers},...(source.cache ? {cache:source.cache} : {}),
      redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(30000)});}
    catch {failure = 'request_failed';}
    if (!failure) {
      if (!response || !Number.isInteger(response.status) || response.status < 100 || response.status > 599
        || typeof response.arrayBuffer !== 'function' || typeof response.headers?.get !== 'function') failure = 'invalid_response';
      else {
        responseMeta.httpStatus = response.status;responseMeta.contentType = contentType(response.headers.get('content-type'));
        const locations=response.locationValues??[];need(Array.isArray(locations)&&locations.length<=4&&locations.every(value=>typeof value==='string'&&value.length<=8192&&!/[\x00-\x1f\x7f]/.test(value)),'location_headers');responseMeta.locations=[...locations];
        responseMeta.redirected = Boolean(response.redirected || response.url && response.url !== source.url);
        try {bytes = Buffer.from(await response.arrayBuffer());} catch {failure = 'response_read_failed';}
        if (!failure) receivedAt = clock();
      }
    }
    if (bytes) {need(bytes.length<=32*1024*1024,'body_size');raw = await immutable(ctx,place.raw,bytes,source.sourceId);retainedAt = clock();}
    const analysis = failure ? unavailable(failure) : analyze(source,bytes,responseMeta),analysedAt = clock();
    const receipt = {...metadata(ctx,'georgia-myauto-search-observation-response-v1'),sourceId:source.sourceId,route:source.route,sequence:1,
      invocationSha256:invocationPin.sha256,request:descriptor(source),requestedAt,receivedAt,retainedAt,analysedAt,
      response:responseMeta,raw,failure,analysis};
    const pin = await immutable(ctx,place.receipt,json(receipt),source.sourceId);
    pins.push({sourceId:source.sourceId,route:source.route,receipt:pin});observations.push(publicObservation(source,receipt));
  }
  const collection = {...metadata(ctx,'georgia-myauto-search-observation-collection-v1'),invocation:invocationPin,
    startedAt,finishedAt:clock(),sources:pins,...NO_AUTHORITY};
  const pin = await immutable(ctx,ctx.root+'collection.json',json(collection));
  return summary(ctx,collection,pin,observations);
}
async function readRecord(ctx,pin,key) {
  need(exact(pin,['key','bytes','sha256']) && pin.key === key && positive(pin.bytes) && SHA.test(pin.sha256 ?? ''),'record_pin');
  const bytes = await read(ctx,key);
  need(bytes !== null && bytes.length === pin.bytes && hash(bytes) === pin.sha256,'record_changed');
  let value;try {value = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));} catch {throw Error('georgia_myauto_search_observation_record_json');}
  need(record(value) && json(value).equals(bytes),'record_encoding');return value;
}
function bound(ctx,value,kind,keys) {
  const expected = metadata(ctx,kind);
  need(exact(value,[...Object.keys(expected),...keys]) && Object.keys(expected).every(key => same(value[key],expected[key])),'record_identity');
}

/** Recomputes every public structural observation from its digest-bound private
 * raw response. This is diagnostic readback, never full-market verification. */
export async function openMyAutoSearchObservation({identity,storage,expectedCollection} = {}) {
  const ctx = context(identity,storage);await privacy(ctx);
  const collection = await readRecord(ctx,expectedCollection,ctx.root+'collection.json');
  bound(ctx,collection,'georgia-myauto-search-observation-collection-v1',['invocation','startedAt','finishedAt','sources',...Object.keys(NO_AUTHORITY)]);
  need(Object.keys(NO_AUTHORITY).every(key => collection[key] === NO_AUTHORITY[key]),'authority_claim');
  const invocation = await readRecord(ctx,collection.invocation,ctx.root+'invocation.json');
  bound(ctx,invocation,'georgia-myauto-search-observation-invocation-v1',['scope','startedAt','nonce']);
  need(same(invocation.scope,scope) && invocation.startedAt === collection.startedAt&&/^[a-f0-9-]{36}$/.test(invocation.nonce??''),'invocation_scope');
  const start = stamp(collection.startedAt),end = stamp(collection.finishedAt);
  need(start <= end && Array.isArray(collection.sources) && collection.sources.length === 1,'collection_shape');
  const observations = [];let previous = start;
  for (const [index,pin] of collection.sources.entries()) {
    const source = GEORGIA_OBSERVATION_SOURCES[index];
    need(exact(pin,['sourceId','route','receipt']) && pin.sourceId === source.sourceId && pin.route === source.route,'source_order');
    if (pin.receipt === null) {observations.push(publicObservation(source,null));continue;}
    const place = locations(ctx,source),receipt = await readRecord(ctx,pin.receipt,place.receipt);
    bound(ctx,receipt,'georgia-myauto-search-observation-response-v1',['sourceId','route','sequence','invocationSha256','request',
      'requestedAt','receivedAt','retainedAt','analysedAt','response','raw','failure','analysis']);
    need(receipt.sourceId === source.sourceId && receipt.route === source.route && receipt.sequence === 1
      && receipt.invocationSha256 === collection.invocation.sha256 && same(receipt.request,descriptor(source)),'response_binding');
    need(exact(receipt.response,['httpStatus','contentType','redirected','locations']) && typeof receipt.response.redirected === 'boolean'
      && Array.isArray(receipt.response.locations)&&receipt.response.locations.length<=4&&receipt.response.locations.every(value=>typeof value==='string'&&value.length<=8192&&!/[\x00-\x1f\x7f]/.test(value))
      && (receipt.response.httpStatus === null || Number.isInteger(receipt.response.httpStatus) && receipt.response.httpStatus >= 100 && receipt.response.httpStatus <= 599)
      && [null,'missing','other','text/html','application/xhtml+xml','application/json','application/ld+json','text/plain','application/octet-stream'].includes(receipt.response.contentType),'response_metadata');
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
        && natural(receipt.raw.bytes) && SHA.test(receipt.raw.sha256 ?? ''),'raw_pin');
      const bytes = await read(ctx,place.raw);
      need(bytes !== null && bytes.length === receipt.raw.bytes && hash(bytes) === receipt.raw.sha256,'raw_changed');
      analysis = analyze(source,bytes,receipt.response);
    }
    need(same(receipt.analysis,analysis),'analysis_changed');observations.push(publicObservation(source,receipt));
  }
  return summary(ctx,collection,expectedCollection,observations);
}

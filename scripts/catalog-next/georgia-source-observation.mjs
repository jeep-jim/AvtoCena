import {createHash} from 'node:crypto';
import {parserSourceRoot} from './parser-source-storage.mjs';

const HEADERS = Object.freeze({
  accept:'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
  'accept-language':'en-US,en;q=0.9,ka;q=0.8',
  'user-agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150 Safari/537.36',
});
const autoPapaUrl = new URL('https://autopapa.ge/en/usd/search');
for (const [name,value] of [['order','date_desc'],['s[year_from]','2015'],['show_comments','1'],['page','1']])
  autoPapaUrl.searchParams.set(name,value);

/** Exactly one existing public listing request per source. No fallback hosts,
 * detail requests, pagination following, cookies, credentials or browser work. */
export const GEORGIA_OBSERVATION_SOURCES = Object.freeze([
  Object.freeze({sourceId:'myauto_georgia_list',route:'myauto-list',url:'https://www.myauto.ge/en/main',requestedMinimumYear:null,headers:HEADERS}),
  Object.freeze({sourceId:'autopapa_georgia_open',route:'autopapa-list',url:autoPapaUrl.toString(),requestedMinimumYear:2015,headers:HEADERS,cache:'no-store'}),
]);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => Buffer.from(JSON.stringify(value) + '\n');
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const exact = (value,keys) => record(value) && Object.keys(value).length === keys.length
  && Object.keys(value).every(key => keys.includes(key));
const positive = value => Number.isSafeInteger(value) && value > 0;
const natural = value => Number.isSafeInteger(value) && value >= 0;
const SHA = /^[a-f0-9]{64}$/;
const need = (condition,code) => {if (!condition) throw Error('georgia_source_observation_' + code);};
const scope = Object.freeze({version:1,kind:'two-independent-listing-observations',requestsPerSource:1,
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

export function georgiaObservationRoot(identity) {
  need(identity?.revision !== '0'.repeat(40),'identity');
  return parserSourceRoot('georgia',identity);
}
function context(identity,storage,assertAuthority) {
  const root = georgiaObservationRoot(identity);
  need(storage?.root === root && typeof storage.assertPrivateBucket === 'function'
    && typeof storage.read === 'function','storage');
  if (assertAuthority !== undefined) need(typeof assertAuthority === 'function' && typeof storage.create === 'function','write_capability');
  return {identity:Object.freeze({...identity}),root,storage,assertAuthority};
}
async function privacy(ctx) {
  try {need(await ctx.storage.assertPrivateBucket() !== false,'private_bucket');}
  catch {throw Error('georgia_source_observation_private_bucket');}
}
async function permitted(ctx,sourceId) {
  need(sourceFor(sourceId) && typeof ctx.assertAuthority === 'function','authority');
  try {return await ctx.assertAuthority(sourceId) !== false;}
  catch {throw Error('georgia_source_observation_authority_unverified');}
}
async function authority(ctx,sourceId) {
  if (sourceId) {need(await permitted(ctx,sourceId),'authority');return;}
  for (const source of GEORGIA_OBSERVATION_SOURCES) if (await permitted(ctx,source.sourceId)) return;
  throw Error('georgia_source_observation_all_sources_disabled');
}
async function read(ctx,key) {
  let bytes;
  try {bytes = await ctx.storage.read(key);} catch {throw Error('georgia_source_observation_read_failed');}
  need(bytes === null || bytes instanceof Uint8Array,'read_shape');
  return bytes === null ? null : Buffer.from(bytes);
}
async function immutable(ctx,key,bytes,sourceId) {
  await authority(ctx,sourceId);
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
function entities(value) {
  return String(value).replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi,token => {
    const name = token.slice(1,-1).toLowerCase();
    const known = {amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
    if (Object.hasOwn(known,name)) return known[name];
    const number = name.startsWith('#x') ? parseInt(name.slice(2),16) : Number(name.slice(1));
    return Number.isInteger(number) && number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : '';
  });
}
function attributes(text) {
  const values = Object.create(null),duplicates = new Set();
  for (const match of text.matchAll(/([^\s=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>]+))/g)) {
    const name = match[1].toLowerCase();
    if (Object.hasOwn(values,name)) duplicates.add(name);
    else values[name] = entities(match[2] ?? match[3] ?? match[4]);
  }
  for (const key of duplicates) delete values[key];
  return values;
}
function sourceUrl(source,value) {
  try {
    const url = new URL(value,source.url),hosts = source.route === 'myauto-list' ? ['www.myauto.ge','myauto.ge'] : ['autopapa.ge'];
    return url.protocol === 'https:' && hosts.includes(url.hostname) && !url.port && !url.username && !url.password ? url : null;
  } catch {return null;}
}
function pageLink(source,value) {
  const url = sourceUrl(source,value),base = new URL(source.url);
  if (!url || url.pathname !== base.pathname || url.hash || url.searchParams.getAll('page').length > 1) return null;
  const token = url.searchParams.get('page'),page = token === null ? 1 : /^[1-9]\d*$/.test(token) ? Number(token) : NaN;
  if (!positive(page)) return null;
  const query = candidate => [...candidate.searchParams].filter(([name]) => name !== 'page')
    .sort(([a,av],[b,bv]) => a.localeCompare(b) || av.localeCompare(bv));
  return {page,explicit:token !== null,queryScopePreserved:same(query(url),query(base))};
}
function boxPages(markup) {
  const sections = [];
  for (const opening of markup.matchAll(/<div\b([^>]*)>/gi)) {
    if (!String(attributes(opening[1]).class || '').split(/\s+/).includes('boxPages')) continue;
    const start = opening.index + opening[0].length;let depth = 1;
    for (const tag of markup.slice(start).matchAll(/<\/?div\b[^>]*>/gi)) {
      depth += /^<\//.test(tag[0]) ? -1 : 1;
      if (depth === 0) {sections.push({start,end:start+tag.index});break;}
    }
  }
  return sections;
}
function uniqueValue(values) {return values.size === 1 ? [...values][0] : null;}
function structuredEvidence(documents) {
  const shapes = [
    {format:'current_page_last_page',keys:['current_page','last_page','per_page','total']},
    {format:'page_total_pages',keys:['page','totalPages','pageSize','total']},
    {format:'current_page_total_count',keys:['currentPage','totalPages','perPage','totalCount']},
  ];
  const counts = shapes.map(() => ({count:0,current:new Set(),last:new Set(),perPage:new Set(),total:new Set()}));
  const stack = [...documents];
  while (stack.length) {
    const value = stack.pop();
    if (!value || typeof value !== 'object') continue;
    if (!Array.isArray(value)) for (const [index,shape] of shapes.entries()) {
      const fields = shape.keys.map(key => value[key]);
      if (!fields.slice(0,3).every(positive) || !natural(fields[3])) continue;
      const item = counts[index];item.count++;item.current.add(fields[0]);item.last.add(fields[1]);item.perPage.add(fields[2]);item.total.add(fields[3]);
    }
    for (const child of Object.values(value)) if (child && typeof child === 'object') stack.push(child);
  }
  return shapes.flatMap((shape,index) => {
    const item = counts[index];
    return item.count ? [{format:shape.format,candidates:item.count,boundToListing:false,
      currentPage:uniqueValue(item.current),lastPage:uniqueValue(item.last),perPage:uniqueValue(item.perPage),
      totalCount:uniqueValue(item.total),conflictingValues:[item.current,item.last,item.perPage,item.total].some(values => values.size > 1)}] : [];
  });
}
function structuralEvidence(source,text,isJson) {
  const documents = [];let jsonScripts = 0,invalidJsonDocuments = 0,nextDataScripts = 0,nextFlightScripts = 0,nuxtDataScripts = 0;
  const markup = isJson ? '' : text.replace(/<!--[\s\S]*?-->/g,'');
  if (isJson) {try {documents.push(JSON.parse(text));} catch {invalidJsonDocuments++;}}
  else for (const match of markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = attributes(match[1]);
    if (attrs.id === '__NEXT_DATA__') nextDataScripts++;
    if (attrs.id === '__NUXT_DATA__') nuxtDataScripts++;
    if (/\bself\.__next_f\.push\s*\(/.test(match[2])) nextFlightScripts++;
    if (!['application/json','application/ld+json'].includes(attrs.type) && !['__NEXT_DATA__','__NUXT_DATA__'].includes(attrs.id)) continue;
    jsonScripts++;
    try {documents.push(JSON.parse(match[2]));} catch {invalidJsonDocuments++;}
  }
  const html = markup.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi,'');
  const ids = new Set(),saleIds = new Set(),rentalIds = new Set(),current = new Set(),next = new Set(),last = new Set(),pages = new Set();
  const boxes = boxPages(html);let canonicalAnchors = 0,pageLinks = 0,queryScopeUnknownLinks = 0,foreignNavigationLinks = 0;
  for (const match of html.matchAll(/<(a|link|span|li)\b([^>]*)>/gi)) {
    const tag = match[1].toLowerCase(),attrs = attributes(match[2]),rel = String(attrs.rel || '').toLowerCase().split(/\s+/);
    const target = attrs.href ? sourceUrl(source,attrs.href) : null;
    if (tag === 'a' && target) {
      const detail = source.route === 'myauto-list' ? /^\/en\/pr\/([1-9]\d*)\/[^/?#]+\/?$/i.exec(target.pathname)
        : /^\/en\/usd\/[^/?#]+\/[^/?#]+\/([1-9]\d{4,})\/?$/i.exec(target.pathname);
      if (detail) {
        canonicalAnchors++;ids.add(detail[1]);
        if (source.route === 'myauto-list' && /\/for-rent(?:-|\/)/i.test(target.pathname)) rentalIds.add(detail[1]);
        else saleIds.add(detail[1]);
      }
    }
    const page = attrs.href ? pageLink(source,attrs.href) : null;
    if ((tag === 'a' || tag === 'link') && page) {
      if (page.explicit) {pageLinks++;pages.add(page.page);if (!page.queryScopePreserved) queryScopeUnknownLinks++;}
      if (rel.includes('next')) next.add(page.page);
      if (rel.includes('last')) last.add(page.page);
      if (attrs['aria-current'] === 'page') current.add(page.page);
    } else if (rel.includes('next') || rel.includes('last')) foreignNavigationLinks++;
    if (source.route === 'autopapa-list' && String(attrs.class || '').split(/\s+/).includes('current')
      && boxes.some(box => match.index >= box.start && match.index < box.end)) {
      const number = /^\s*([1-9]\d*)\s*</.exec(html.slice(match.index+match[0].length));
      if (number && positive(Number(number[1]))) current.add(Number(number[1]));
    }
  }
  const reasons = [];
  if (!ids.size) reasons.push('no_canonical_listing_links_observed');
  if (!boxes.length && !pageLinks && !next.size && !last.size && !current.size) reasons.push('pagination_not_recognized');
  if (current.size > 1 || next.size > 1 || last.size > 1) reasons.push('conflicting_navigation_markers');
  if (current.size && (!current.has(1) || current.size !== 1)) reasons.push('current_page_does_not_match_request');
  if (queryScopeUnknownLinks) reasons.push('pagination_query_scope_not_preserved');
  if (foreignNavigationLinks) reasons.push('foreign_or_unrecognized_navigation_links');
  const candidates = structuredEvidence(documents);
  if (candidates.length) reasons.push('structured_pagination_not_bound_to_listing');
  reasons.push('complete_page_count_unknown','complete_inventory_total_unknown');
  let highestLinkedPage = null;for (const value of pages) highestLinkedPage = Math.max(highestLinkedPage ?? 0,value);
  return {canonicalIdCount:isJson ? null : ids.size,canonicalAnchorCount:canonicalAnchors,
    saleCanonicalIdCount:isJson ? null : saleIds.size,rentalCanonicalIdCount:isJson ? null : rentalIds.size,
    pagination:{requestedPage:1,currentPage:current.size === 1 && current.has(1) ? 1 : null,
      nextLinkedPage:uniqueValue(next),lastLinkedPage:uniqueValue(last),linkedPageCount:pageLinks,
      highestLinkedPage,autoPapaBoxPagesCount:boxes.length,
      queryScopeUnknownLinks,foreignNavigationLinks,pageCount:null,totalCount:null,
      nextLinkObserved:next.size > 0,terminalPageProven:false},
    structured:{jsonScripts,nextDataScripts,nextFlightScripts,nuxtDataScripts,decodedJsonDocuments:documents.length,
      invalidJsonDocuments,paginationCandidates:candidates},reasons};
}
function unavailable(reason) {return {status:reason,canonicalIdCount:null,evidence:null,reasons:[reason]};}
function analyze(source,bytes,response) {
  if (response.redirected) return unavailable('redirect_rejected');
  if ([401,403,429].includes(response.httpStatus)) return unavailable('access_refused');
  if ([301,302,303,307,308].includes(response.httpStatus)) return unavailable('redirect_not_followed');
  if (response.httpStatus !== 200) return unavailable('http_error');
  const html = ['text/html','application/xhtml+xml'].includes(response.contentType),isJson = ['application/json','application/ld+json'].includes(response.contentType);
  if (!html && !isJson) return unavailable('content_type_unrecognized');
  let text;
  try {text = new TextDecoder('utf-8',{fatal:true}).decode(bytes);} catch {return unavailable('invalid_utf8');}
  if (/has_been_cr_blocked|cf-chl|<title>\s*(?:just a moment|access denied)|verify you are human/i.test(text.slice(0,10000))
    || source.route === 'autopapa-list' && /just a moment|cf-chl|captcha|access denied/i.test(text.slice(0,2000))) return unavailable('access_challenge');
  const evidence = structuralEvidence(source,text,isJson);
  const recognized = evidence.canonicalIdCount > 0;
  return {status:recognized ? 'listing_links_observed' : isJson && evidence.structured.invalidJsonDocuments ? 'invalid_json' : 'unrecognized_response',
    canonicalIdCount:evidence.canonicalIdCount,evidence,reasons:evidence.reasons};
}
function publicObservation(source,receipt) {
  if (!receipt) return {sourceId:source.sourceId,route:source.route,requestedMinimumYear:source.requestedMinimumYear,requestAttempted:false,status:'owner_disabled',
    httpStatus:null,contentType:null,bytes:null,rawSha256:null,observedAt:null,canonicalIdCount:null,evidence:null,reasons:['owner_disabled']};
  return {sourceId:source.sourceId,route:source.route,requestedMinimumYear:source.requestedMinimumYear,requestAttempted:true,httpStatus:receipt.response.httpStatus,
    contentType:receipt.response.contentType,bytes:receipt.raw?.bytes ?? null,rawSha256:receipt.raw?.sha256 ?? null,
    observedAt:receipt.receivedAt,...receipt.analysis};
}
function summary(ctx,collection,pin,observations) {
  return {version:1,kind:'georgia-source-observation-v1',identity:ctx.identity,observationComplete:true,
    startedAt:collection.startedAt,finishedAt:collection.finishedAt,observations,collection:pin,...NO_AUTHORITY};
}

/** Saves one current response per enabled source before parsing any body.
 * HTTP refusal, transport failure and unknown markup remain independent source
 * observations. A storage/privacy/authority failure stops the invocation.
 * Unknown years, prices, images and full pagination are never normalized here. */
export async function collectGeorgiaSourceObservations({identity,storage,assertAuthority,request = globalThis.fetch,
  now = () => new Date().toISOString()} = {}) {
  const ctx = context(identity,storage,assertAuthority);
  need(typeof request === 'function' && typeof now === 'function','capabilities');
  await privacy(ctx);await authority(ctx);
  need(await read(ctx,ctx.root+'invocation.json') === null,'invocation_exists');
  let prior = -Infinity;
  const clock = () => {const value = now(),time = stamp(value);need(time >= prior,'clock_regressed');prior = time;return value;};
  const startedAt = clock(),invocation = {...metadata(ctx,'georgia-observation-invocation-v1'),scope,startedAt};
  const invocationPin = await immutable(ctx,ctx.root+'invocation.json',json(invocation));
  const pins = [],observations = [];
  for (const source of GEORGIA_OBSERVATION_SOURCES) {
    if (!await permitted(ctx,source.sourceId)) {pins.push({sourceId:source.sourceId,route:source.route,receipt:null});observations.push(publicObservation(source,null));continue;}
    const place = locations(ctx,source),requestedAt = clock();
    let response,bytes,receivedAt = null,retainedAt = null,raw = null,failure = null;
    const responseMeta = {httpStatus:null,contentType:null,redirected:false};
    try {response = await request(source.url,{method:'GET',headers:{...source.headers},...(source.cache ? {cache:source.cache} : {}),
      redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(30000)});}
    catch {failure = 'request_failed';}
    if (!failure) {
      if (!response || !Number.isInteger(response.status) || response.status < 100 || response.status > 599
        || typeof response.arrayBuffer !== 'function' || typeof response.headers?.get !== 'function') failure = 'invalid_response';
      else {
        responseMeta.httpStatus = response.status;responseMeta.contentType = contentType(response.headers.get('content-type'));
        responseMeta.redirected = Boolean(response.redirected || response.url && response.url !== source.url);
        try {bytes = Buffer.from(await response.arrayBuffer());} catch {failure = 'response_read_failed';}
        if (!failure) receivedAt = clock();
      }
    }
    if (bytes) {raw = await immutable(ctx,place.raw,bytes,source.sourceId);retainedAt = clock();}
    const analysis = failure ? unavailable(failure) : analyze(source,bytes,responseMeta),analysedAt = clock();
    const receipt = {...metadata(ctx,'georgia-observation-response-v1'),sourceId:source.sourceId,route:source.route,sequence:1,
      invocationSha256:invocationPin.sha256,request:descriptor(source),requestedAt,receivedAt,retainedAt,analysedAt,
      response:responseMeta,raw,failure,analysis};
    const pin = await immutable(ctx,place.receipt,json(receipt),source.sourceId);
    pins.push({sourceId:source.sourceId,route:source.route,receipt:pin});observations.push(publicObservation(source,receipt));
  }
  const collection = {...metadata(ctx,'georgia-observation-collection-v1'),invocation:invocationPin,
    startedAt,finishedAt:clock(),sources:pins,...NO_AUTHORITY};
  const pin = await immutable(ctx,ctx.root+'collection.json',json(collection));
  return summary(ctx,collection,pin,observations);
}
async function readRecord(ctx,pin,key) {
  need(exact(pin,['key','bytes','sha256']) && pin.key === key && positive(pin.bytes) && SHA.test(pin.sha256 ?? ''),'record_pin');
  const bytes = await read(ctx,key);
  need(bytes !== null && bytes.length === pin.bytes && hash(bytes) === pin.sha256,'record_changed');
  let value;try {value = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));} catch {throw Error('georgia_source_observation_record_json');}
  need(record(value) && json(value).equals(bytes),'record_encoding');return value;
}
function bound(ctx,value,kind,keys) {
  const expected = metadata(ctx,kind);
  need(exact(value,[...Object.keys(expected),...keys]) && Object.keys(expected).every(key => same(value[key],expected[key])),'record_identity');
}

/** Recomputes every public structural observation from its digest-bound private
 * raw response. This is diagnostic readback, never full-market verification. */
export async function openGeorgiaSourceObservations({identity,storage,expectedCollection} = {}) {
  const ctx = context(identity,storage);await privacy(ctx);
  const collection = await readRecord(ctx,expectedCollection,ctx.root+'collection.json');
  bound(ctx,collection,'georgia-observation-collection-v1',['invocation','startedAt','finishedAt','sources',...Object.keys(NO_AUTHORITY)]);
  need(Object.keys(NO_AUTHORITY).every(key => collection[key] === NO_AUTHORITY[key]),'authority_claim');
  const invocation = await readRecord(ctx,collection.invocation,ctx.root+'invocation.json');
  bound(ctx,invocation,'georgia-observation-invocation-v1',['scope','startedAt']);
  need(same(invocation.scope,scope) && invocation.startedAt === collection.startedAt,'invocation_scope');
  const start = stamp(collection.startedAt),end = stamp(collection.finishedAt);
  need(start <= end && Array.isArray(collection.sources) && collection.sources.length === 2,'collection_shape');
  const observations = [];let previous = start;
  for (const [index,pin] of collection.sources.entries()) {
    const source = GEORGIA_OBSERVATION_SOURCES[index];
    need(exact(pin,['sourceId','route','receipt']) && pin.sourceId === source.sourceId && pin.route === source.route,'source_order');
    if (pin.receipt === null) {observations.push(publicObservation(source,null));continue;}
    const place = locations(ctx,source),receipt = await readRecord(ctx,pin.receipt,place.receipt);
    bound(ctx,receipt,'georgia-observation-response-v1',['sourceId','route','sequence','invocationSha256','request',
      'requestedAt','receivedAt','retainedAt','analysedAt','response','raw','failure','analysis']);
    need(receipt.sourceId === source.sourceId && receipt.route === source.route && receipt.sequence === 1
      && receipt.invocationSha256 === collection.invocation.sha256 && same(receipt.request,descriptor(source)),'response_binding');
    need(exact(receipt.response,['httpStatus','contentType','redirected']) && typeof receipt.response.redirected === 'boolean'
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

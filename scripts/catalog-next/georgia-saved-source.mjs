import {createHash,randomUUID} from 'node:crypto';
import {parserSourceRoot} from './parser-source-storage.mjs';
import {AUTOPAPA_SOURCE_ID,AUTOPAPA_FIRST_URL,AUTOPAPA_HEADERS,parseAutoPapaSavedPage} from './georgia-autopapa-html.mjs';

export const GEORGIA_REQUIRED_SOURCE_IDS=Object.freeze(['autopapa_georgia_open','myauto_georgia_list']);
const hash=value=>createHash('sha256').update(value).digest('hex');
const json=value=>Buffer.from(JSON.stringify(value)+'\n');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const need=(value,code)=>{if(!value)throw Error('georgia_saved_source_'+code);};
const positive=value=>Number.isSafeInteger(value)&&value>0,natural=value=>Number.isSafeInteger(value)&&value>=0;
const SHA=/^[a-f0-9]{64}$/;
const scope=Object.freeze({version:1,kind:'georgia-autopapa-observed-next-chain-v1',market:'georgia',sourceIds:[AUTOPAPA_SOURCE_ID],
  targetMinimumModelYear:2015,firstUrl:AUTOPAPA_FIRST_URL,headers:AUTOPAPA_HEADERS,method:'GET',redirect:'manual',credentials:'omit',
  pagination:'saved_observed_rel_next_only',rowSelection:'latest_source_observation',sourcePageQuota:null,sourceRowQuota:null});
export const GEORGIA_AUTOPAPA_SCOPE_SHA256=hash(JSON.stringify(scope));
const NO_AUTHORITY={sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false};
function stamp(value) {need(typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value,'timestamp');return Date.parse(value);}
export function georgiaSavedSourceRoot(identity) {return parserSourceRoot('georgia',identity);}
function context(identity,storage,assertAuthority) {
  const root=georgiaSavedSourceRoot(identity);need(identity.revision!=='0'.repeat(40)&&storage?.root===root
    &&typeof storage.assertPrivateBucket==='function'&&typeof storage.read==='function','context');
  if(assertAuthority!==undefined)need(typeof assertAuthority==='function'&&typeof storage.create==='function','write_capability');
  return {identity:structuredClone(identity),storage,root,assertAuthority};
}
const metadata=(ctx,kind)=>({version:1,kind,market:'georgia',identity:ctx.identity,scopeSha256:GEORGIA_AUTOPAPA_SCOPE_SHA256});
function key(ctx,route,sequence) {return ctx.root+route+'/autopapa-list/'+sequence+(route==='raw'?'.bin':'.json');}
async function authority(ctx) {need(await ctx.assertAuthority(AUTOPAPA_SOURCE_ID)!==false,'authority');}
async function read(ctx,name) {const bytes=await ctx.storage.read(name);need(bytes===null||bytes instanceof Uint8Array,'read_shape');return bytes===null?null:Buffer.from(bytes);}
async function immutable(ctx,name,bytes) {
  await authority(ctx);await ctx.storage.assertPrivateBucket();await authority(ctx);
  try{await ctx.storage.create(name,Buffer.from(bytes),{ifNoneMatch:'*'});}catch{/* settle only exact private readback, never replay a source request */}
  const actual=await read(ctx,name);need(actual!==null&&actual.equals(bytes),'immutable_readback');await authority(ctx);
  return {key:name,bytes:bytes.length,sha256:hash(bytes)};
}
const mime=value=>{const type=String(value??'').split(';')[0].trim().toLowerCase();return ['text/html','application/xhtml+xml','application/json','text/plain','application/octet-stream'].includes(type)?type:type?'other':'missing';};
const safe=error=>/^(?:georgia_autopapa_html|georgia_saved_source)_[a-z0-9_]{1,90}$/.test(error?.message??'')?error.message:'georgia_saved_source_parse_failed';
function pageAnalysis(page) {return {pageNumber:page.pageNumber,pagination:page.pagination,diagnostics:page.diagnostics,
  rows:page.items.map(row=>({sourceOfferId:row.sourceOfferId,rawRowSha256:hash(JSON.stringify(row))}))};}
function proof(pages,rows,seen,terminalReceipt,highestAdvertisedPage) {
  need(positive(pages)&&natural(rows)&&seen.size<=rows&&SHA.test(terminalReceipt),'proof');
  return {version:1,kind:'autopapa-observed-next-chain-proof-v1',scopeSha256:GEORGIA_AUTOPAPA_SCOPE_SHA256,pageCount:pages,rawRows:rows,
    uniqueSourceIds:seen.size,duplicateRows:rows-seen.size,firstPage:1,terminalPage:pages,terminalReceiptSha256:terminalReceipt,
    highestAdvertisedPage,terminalReachedAllAdvertisedPages:true,
    fixedRequestScope:true,continuousObservedNext:true,terminalPagerProven:true,allCanonicalRowsAccountedFor:true,
    canonicalSelection:'latest_source_observation',upstreamAtomicSnapshot:false};
}
function coverage(providerProof) {
  const providers=[{sourceId:AUTOPAPA_SOURCE_ID,status:'captured_complete',sourceCount:providerProof.uniqueSourceIds,
    pageCount:providerProof.pageCount,rawRows:providerProof.rawRows,paginationProof:providerProof},
    {sourceId:'myauto_georgia_list',status:'not_collected',sourceCount:null,pageCount:null,rawRows:null,paginationProof:null}];
  return {providers,paginationProof:{version:1,kind:'georgia-provider-pagination-proof-v1',scopeSha256:GEORGIA_AUTOPAPA_SCOPE_SHA256,
    rawRows:providerProof.rawRows,uniqueSourceIds:providerProof.uniqueSourceIds,providers}};
}
function summary(ctx,collection,pin) {return {version:1,kind:'georgia-saved-source-v1',market:'georgia',identity:ctx.identity,sourceRoot:ctx.root,
  sourceStartedAt:collection.sourceStartedAt,sourceFinishedAt:collection.sourceFinishedAt,sourceObservedAt:collection.sourceObservedAt,
  sourceCount:collection.paginationProof.uniqueSourceIds,captureComplete:true,marketCoverageComplete:false,
  requiredSourceIds:[...GEORGIA_REQUIRED_SOURCE_IDS],providers:collection.providers,paginationProof:collection.paginationProof,
  collection:pin,...NO_AUTHORITY};}

/** Unbounded sequential traversal of the actual source next links. Every HTTP
 * body, including a failure, is retained/read back before decoding. Failed or
 * unrecognized pagination cannot seal collection.json. No source retry or
 * count inferred from the highest linked page. Raw duplicate appearances are
 * retained; later verified responses win canonical ID selection explicitly. */
export async function collectGeorgiaSavedSource({identity,storage,assertAuthority,request,now=()=>new Date().toISOString(),
  pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),onProgress=async()=>{}}={}) {
  const ctx=context(identity,storage,assertAuthority);need(typeof request==='function'&&typeof now==='function'&&typeof pause==='function'&&typeof onProgress==='function','capabilities');
  let previous=-Infinity;const clock=()=>{const value=now(),time=stamp(value);need(time>=previous,'clock_regression');previous=time;return value;};
  await authority(ctx);await storage.assertPrivateBucket();need(await read(ctx,ctx.root+'invocation.json')===null,'capture_exists');
  const sourceStartedAt=clock();const invocation={...metadata(ctx,'georgia-autopapa-source-invocation-v1'),scope,
    sourceStartedAt,captureNonce:randomUUID()};
  const invocationPin=await immutable(ctx,ctx.root+'invocation.json',json(invocation));
  const responses=[],seen=new Map();let currentUrl=AUTOPAPA_FIRST_URL,rawRows=0,sourceObservedAt=sourceStartedAt,highestAdvertisedPage=1;
  while(currentUrl!==null) {
    const sequence=responses.length+1;need(positive(sequence),'sequence');await authority(ctx);await storage.assertPrivateBucket();await authority(ctx);
    const requestedAt=clock();let response,bytes,receivedAt=null,raw=null,failure=null,httpStatus=null,contentType=null;
    try {
      response=await request(currentUrl,{method:'GET',headers:AUTOPAPA_HEADERS,redirect:'manual',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(30000)});
      need(response&&Number.isInteger(response.status)&&response.status>=100&&response.status<=599
        &&typeof response.headers?.get==='function'&&typeof response.arrayBuffer==='function','response');
      httpStatus=response.status;contentType=mime(response.headers.get('content-type'));
      bytes=Buffer.from(await response.arrayBuffer());need(bytes.length<=32*1024*1024,'response_size');receivedAt=clock();
    } catch(error) {failure=/^georgia_saved_source_/.test(error?.message??'')?safe(error):'georgia_saved_source_request_failed';}
    if(bytes&&receivedAt)raw=await immutable(ctx,key(ctx,'raw',sequence),bytes);
    let page=null,analysis=null;
    if(raw) {
      // Read from verified retained bytes, not the transport's in-memory body.
      const saved=await read(ctx,raw.key);need(saved!==null&&saved.length===raw.bytes&&hash(saved)===raw.sha256,'raw_changed');
      try {
        need(!response.redirected&&(!response.url||response.url===currentUrl),'redirected');
        need(httpStatus===200,'http_status');need(['text/html','application/xhtml+xml'].includes(contentType),'content_type');
        page=parseAutoPapaSavedPage(saved,currentUrl);need(page.pageNumber===sequence,'page_sequence');analysis=pageAnalysis(page);
      } catch(error){failure=safe(error);}
    }
    const parsedAt=clock(),receipt={...metadata(ctx,'georgia-autopapa-source-response-v1'),sourceId:AUTOPAPA_SOURCE_ID,
      sequence,invocationSha256:invocationPin.sha256,previousReceiptSha256:responses.at(-1)?.receipt.sha256??null,
      request:{method:'GET',url:currentUrl,headersSha256:hash(JSON.stringify(AUTOPAPA_HEADERS))},requestedAt,receivedAt,parsedAt,
      response:{httpStatus,contentType},raw,failure,analysis};
    const pin=await immutable(ctx,key(ctx,'response-receipts',sequence),json(receipt));
    await onProgress({phase:'source_page_retained',sourceId:AUTOPAPA_SOURCE_ID,pageNumber:sequence,httpStatus,contentType,
      bytes:raw?.bytes??null,rawSha256:raw?.sha256??null,receiptSha256:pin.sha256,
      canonicalRows:page?.items.length??null,nextPage:page?.pagination.nextPage??null,failure});
    if(failure!==null)throw Error(failure);need(page&&raw,'page_not_complete');responses.push({sourceId:AUTOPAPA_SOURCE_ID,sequence,receipt:pin});
    for(const advertised of page.pagination.linkedPages)highestAdvertisedPage=Math.max(highestAdvertisedPage,advertised);
    if(page.pagination.terminal)need(sequence>=highestAdvertisedPage,'terminal_before_advertised_page');
    for(const row of page.items){rawRows++;seen.set(row.sourceOfferId,sequence);}
    sourceObservedAt=receivedAt;currentUrl=page.pagination.nextUrl;
    if(currentUrl!==null){await authority(ctx);await pause(250);await authority(ctx);}
  }
  const providerProof=proof(responses.length,rawRows,seen,responses.at(-1).receipt.sha256,highestAdvertisedPage),complete=coverage(providerProof);
  const collection={...metadata(ctx,'georgia-autopapa-source-collection-v1'),invocation:invocationPin,sourceStartedAt,
    sourceFinishedAt:clock(),sourceObservedAt,responses,captureComplete:true,marketCoverageComplete:false,...complete};
  const pin=await immutable(ctx,ctx.root+'collection.json',json(collection));return summary(ctx,collection,pin);
}
async function record(ctx,pin,expectedKey) {
  need(exact(pin,['key','bytes','sha256'])&&pin.key===expectedKey&&positive(pin.bytes)&&SHA.test(pin.sha256??''),'record_pin');
  const bytes=await read(ctx,expectedKey);need(bytes!==null&&bytes.length===pin.bytes&&hash(bytes)===pin.sha256,'record_changed');
  let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_saved_source_record_json');}
  need(object(value)&&json(value).equals(bytes),'record_encoding');return value;
}
function bound(ctx,value,kind,keys) {const meta=metadata(ctx,kind);need(exact(value,[...Object.keys(meta),...keys])
  &&Object.keys(meta).every(key=>same(value[key],meta[key])),'record_binding');}
async function openResponse(ctx,pin,collection,previousPin,previousParsedAt,requestedUrl) {
  const seq=pin.sequence;need(exact(pin,['sourceId','sequence','receipt'])&&pin.sourceId===AUTOPAPA_SOURCE_ID&&positive(seq),'response_pin');
  const receipt=await record(ctx,pin.receipt,key(ctx,'response-receipts',seq));
  bound(ctx,receipt,'georgia-autopapa-source-response-v1',['sourceId','sequence','invocationSha256','previousReceiptSha256','request',
    'requestedAt','receivedAt','parsedAt','response','raw','failure','analysis']);
  need(receipt.sourceId===AUTOPAPA_SOURCE_ID&&receipt.sequence===seq&&receipt.invocationSha256===collection.invocation.sha256
    &&receipt.previousReceiptSha256===(previousPin?.receipt.sha256??null)
    &&same(receipt.request,{method:'GET',url:requestedUrl,headersSha256:hash(JSON.stringify(AUTOPAPA_HEADERS))})
    &&receipt.failure===null&&exact(receipt.response,['httpStatus','contentType'])&&receipt.response.httpStatus===200
    &&['text/html','application/xhtml+xml'].includes(receipt.response.contentType),'response_binding');
  const times=[previousParsedAt,receipt.requestedAt,receipt.receivedAt,receipt.parsedAt,collection.sourceFinishedAt].map(stamp);
  need(times.every((value,index)=>index===0||value>=times[index-1]),'chronology');
  need(exact(receipt.raw,['key','bytes','sha256'])&&receipt.raw.key===key(ctx,'raw',seq)&&natural(receipt.raw.bytes)&&SHA.test(receipt.raw.sha256??''),'raw_pin');
  const bytes=await read(ctx,receipt.raw.key);need(bytes!==null&&bytes.length===receipt.raw.bytes&&hash(bytes)===receipt.raw.sha256,'raw_changed');
  const page=parseAutoPapaSavedPage(bytes,requestedUrl);need(page.pageNumber===seq&&same(receipt.analysis,pageAnalysis(page)),'analysis_changed');
  return {receipt,page};
}

/** Complete private replay verifies request continuity, every raw/receipt pin,
 * final pager and canonical duplicate selection before exposing a page stream.
 * Source pages are rechecked as they are yielded. No network/write capability. */
export async function openGeorgiaSavedSource({identity,storage,expectedCollectionSha256}={}) {
  const ctx=context(identity,storage);await storage.assertPrivateBucket();need(SHA.test(expectedCollectionSha256??''),'collection_sha');
  const bytes=await read(ctx,ctx.root+'collection.json');need(bytes!==null&&hash(bytes)===expectedCollectionSha256,'collection_pin');
  const collectionPin={key:ctx.root+'collection.json',bytes:bytes.length,sha256:expectedCollectionSha256};
  const collection=await record(ctx,collectionPin,collectionPin.key);
  bound(ctx,collection,'georgia-autopapa-source-collection-v1',['invocation','sourceStartedAt','sourceFinishedAt','sourceObservedAt','responses',
    'captureComplete','marketCoverageComplete','providers','paginationProof']);
  need(collection.captureComplete===true&&collection.marketCoverageComplete===false&&Array.isArray(collection.responses)&&collection.responses.length>0,'collection_shape');
  const invocation=await record(ctx,collection.invocation,ctx.root+'invocation.json');
  bound(ctx,invocation,'georgia-autopapa-source-invocation-v1',['scope','sourceStartedAt','captureNonce']);
  need(same(invocation.scope,scope)&&invocation.sourceStartedAt===collection.sourceStartedAt
    &&typeof invocation.captureNonce==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(invocation.captureNonce),'invocation');
  need(stamp(collection.sourceStartedAt)<=stamp(collection.sourceObservedAt)&&stamp(collection.sourceObservedAt)<=stamp(collection.sourceFinishedAt),'collection_chronology');
  const seen=new Map();let currentUrl=AUTOPAPA_FIRST_URL,previousTime=collection.sourceStartedAt,rawRows=0,lastReceivedAt=null,highestAdvertisedPage=1;
  for(const [index,pin]of collection.responses.entries()) {
    need(currentUrl!==null&&pin.sequence===index+1,'page_sequence');
    const saved=await openResponse(ctx,pin,collection,collection.responses[index-1],previousTime,currentUrl);
    previousTime=saved.receipt.parsedAt;lastReceivedAt=saved.receipt.receivedAt;currentUrl=saved.page.pagination.nextUrl;
    for(const advertised of saved.page.pagination.linkedPages)highestAdvertisedPage=Math.max(highestAdvertisedPage,advertised);
    for(const row of saved.page.items){rawRows++;seen.set(row.sourceOfferId,index+1);}
  }
  need(currentUrl===null&&lastReceivedAt===collection.sourceObservedAt&&collection.responses.length>=highestAdvertisedPage,'terminal_missing');
  const providerProof=proof(collection.responses.length,rawRows,seen,collection.responses.at(-1).receipt.sha256,highestAdvertisedPage),complete=coverage(providerProof);
  need(same(collection.providers,complete.providers)&&same(collection.paginationProof,complete.paginationProof),'proof_changed');
  const pages=async function*(){let currentUrl=AUTOPAPA_FIRST_URL,previousTime=collection.sourceStartedAt;
    for(const [index,pin]of collection.responses.entries()) {
      const saved=await openResponse(ctx,pin,collection,collection.responses[index-1],previousTime,currentUrl);
      previousTime=saved.receipt.parsedAt;currentUrl=saved.page.pagination.nextUrl;
      const items=saved.page.items.filter(row=>seen.get(row.sourceOfferId)===pin.sequence);
      yield {sourceId:AUTOPAPA_SOURCE_ID,pageNumber:pin.sequence,receivedAt:saved.receipt.receivedAt,
        receiptSha256:pin.receipt.sha256,rawPin:saved.receipt.raw,rawItemsCount:saved.page.items.length,
        duplicateAppearances:saved.page.items.length-items.length,items};
    }
  };
  return Object.defineProperty({...summary(ctx,collection,collectionPin),pages:pages()},'canonicalSourceIds',{
    value:Object.freeze([...seen.keys()]),enumerable:false});
}

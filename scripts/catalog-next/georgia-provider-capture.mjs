import {createHash,randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {parserProviderSourceRoot} from './parser-source-storage.mjs';
import {readGeorgiaSourceResponses} from './georgia-source-replay.mjs';
import {createAndVerifyGeorgiaSourceImmutable} from './georgia-source-immutable-write.mjs';

const IDS=['autopapa_georgia_open','myauto_georgia_list'],hash=value=>createHash('sha256').update(value).digest('hex');
const json=value=>Buffer.from(JSON.stringify(value)+'\n'),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value,code)=>{if(!value)throw Error('georgia_provider_capture_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const SHA=/^[a-f0-9]{64}$/,positive=value=>Number.isSafeInteger(value)&&value>0,natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const NO_AUTHORITY=Object.freeze({sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false});
export const GEORGIA_TRANSIENT_SOURCE_POLICY=Object.freeze({statuses:Object.freeze([502,503,504]),maximumAttemptsPerPage:3,
  delaysMs:Object.freeze([30000,90000]),retryTransportErrors:false,retryRefusalStatuses:false,retryChallenges:false});
// Only fixed codes from the host transport may enter a capture receipt.
const HOST_TRANSPORT_SUFFIXES=['request_dns','request_tls','request_timeout','request_closed','request_reset','response_incomplete'];
export const AUTOPAPA_HOST_TRANSPORT_ERRORS=Object.freeze(HOST_TRANSPORT_SUFFIXES.map(code=>'georgia_autopapa_provider_host_'+code));
export const AUTOPAPA_CAPTURE_TRANSPORT_ERRORS=Object.freeze(HOST_TRANSPORT_SUFFIXES.map(code=>'georgia_provider_capture_'+code));
const autopapaCaptureError=new Map(AUTOPAPA_HOST_TRANSPORT_ERRORS.map((code,index)=>[code,AUTOPAPA_CAPTURE_TRANSPORT_ERRORS[index]]));

export const AUTOPAPA_QUEUE_FULL_RETRY_PROFILE='autopapa-exact-queue-full-v1';
// One public host GET. Leave room around Python's 75 s alarm for the
// pre-request authority check and framed response. The enclosing capture
// can still cancel sooner. This changes no receipt or retry decision.
export const AUTOPAPA_HOST_GET_TIMEOUT_MS=95_000;
export const AUTOPAPA_QUEUE_FULL_RETRY_POLICY=Object.freeze({version:1,kind:AUTOPAPA_QUEUE_FULL_RETRY_PROFILE,
  generic:GEORGIA_TRANSIENT_SOURCE_POLICY,exactBody:Object.freeze({httpStatus:503,contentType:'text/html',redirected:false,bytes:189,
    sha256:'f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4',
    maximumAttemptsPerPage:5,delaysMs:Object.freeze([30000,90000,300000,600000])})});
const contentType=value=>{const mime=String(value??'').split(';')[0].trim().toLowerCase();return ['text/html','application/xhtml+xml','application/json','text/plain','application/octet-stream'].includes(mime)?mime:mime?'other':'missing';};
function transientBodyKnownSafe(bytes){
  let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{return false;}
  return !/cf-chl|captcha|challenge-platform|just a moment|access\s+denied|request\s+blocked|forbidden|too many requests|rate[ -]?limit/i.test(text);
}
const safe=error=>/^(?:georgia_autopapa_html|georgia_myauto_html|georgia_provider_capture)_[a-z0-9_]{1,90}$/.test(error?.message??'')?error.message:'georgia_provider_capture_parse_failed';

/** The descriptor is committed controller code, never read from a source or
 * supplied through a workflow parameter. Both public transports enforce the
 * same source-specific URL/header contract independently. */
export function createGeorgiaProviderCapture({sourceId,route,parserKind,proofKind,headers,urlForPage,parsePage,acceptedContentTypes,retryProfile}={}){
  need(IDS.includes(sourceId)&&route===(sourceId===IDS[0]?'autopapa-list':'myauto-list')
    &&typeof parserKind==='string'&&typeof proofKind==='string'&&typeof urlForPage==='function'&&typeof parsePage==='function'
    &&object(headers)&&Array.isArray(acceptedContentTypes)&&acceptedContentTypes.length>0,'descriptor');
  need(retryProfile===undefined||retryProfile===AUTOPAPA_QUEUE_FULL_RETRY_PROFILE&&sourceId===IDS[0],'retry_profile');
  const retryPolicy=retryProfile===undefined?GEORGIA_TRANSIENT_SOURCE_POLICY:AUTOPAPA_QUEUE_FULL_RETRY_POLICY;
  const requestTimeoutMs=retryProfile===AUTOPAPA_QUEUE_FULL_RETRY_PROFILE?AUTOPAPA_HOST_GET_TIMEOUT_MS:30_000;
  const fixedHeaders=Object.freeze({...headers}),fixedContentTypes=Object.freeze([...acceptedContentTypes]),firstUrl=urlForPage(1);
  const scope=Object.freeze({version:2,kind:'georgia-physical-provider-source-v2',sourceId,route,parserKind,proofKind,
    sourceRootLayout:'real-native-owner/provider-child',firstUrl,headers:fixedHeaders,method:'GET',redirect:'manual',credentials:'omit',
    acceptedContentTypes:fixedContentTypes,targetMinimumModelYear:2015,sourcePageQuota:null,sourceRowQuota:null,
    pagination:'saved_observed_next_only',canonicalSelection:'latest_source_observation',retryPolicy});
  const scopeSha256=hash(json(scope));
  const usesContinuation=['observed-autopapa-sparse-pager-v3','observed-autopapa-short-listing-pager-v4'].includes(parserKind);
  function context(identity,storage,assertAuthority,signal){
    const root=parserProviderSourceRoot('georgia',identity,sourceId);need(identity.revision!=='0'.repeat(40)&&storage?.root===root
      &&typeof storage.read==='function'&&typeof storage.assertPrivateBucket==='function','context');
    if(assertAuthority!==undefined)need(typeof assertAuthority==='function'&&typeof storage.create==='function','write_capability');
    return {identity:structuredClone(identity),root,storage,assertAuthority,signal};
  }
  const meta=(ctx,kind)=>({version:2,kind,market:'georgia',sourceId,identity:ctx.identity,scopeSha256});
  const key=(ctx,kind,sequence)=>ctx.root+kind+'/'+route+'/'+sequence+(kind==='raw'?'.bin':'.json');
  const active=ctx=>{if(ctx.signal?.aborted){if(ctx.signal.reason instanceof Error)throw ctx.signal.reason;need(false,'cancelled');}};
  const authority=async ctx=>{active(ctx);need(await ctx.assertAuthority(sourceId)!==false,'authority');active(ctx);};
  async function read(ctx,name){const bytes=await ctx.storage.read(name);need(bytes===null||bytes instanceof Uint8Array,'read_shape');return bytes===null?null:Buffer.from(bytes);}
  async function immutable(ctx,name,bytes){
    active(ctx);
    const verified=await createAndVerifyGeorgiaSourceImmutable({identity:ctx.identity,sourceId,storage:ctx.storage,
      key:name,bytes:Buffer.from(bytes),assertAuthority:()=>authority(ctx),signal:ctx.signal});
    active(ctx);need(verified?.data instanceof Uint8Array&&Buffer.from(verified.data).equals(bytes),'immutable_readback');
    return {pin:{key:name,bytes:bytes.length,sha256:hash(bytes)},retained:Buffer.from(verified.data)};
  }
  function validatePage(page,number,url){
    need(object(page)&&page.pageNumber===number&&Array.isArray(page.items)&&page.items.length>=0&&object(page.pagination)
      &&page.pagination.currentPage===number&&typeof page.pagination.terminal==='boolean'
      &&Array.isArray(page.pagination.linkedPages)&&page.pagination.linkedPages.every(positive),'page');
    const p=page.pagination;need(p.terminal?p.nextPage===null&&p.nextUrl===null:
      p.nextPage===number+1&&p.nextUrl===urlForPage(number+1),'page_next');
    need(url===urlForPage(number)&&new Set(page.items.map(row=>row.sourceOfferId)).size===page.items.length
      &&page.items.every(row=>row?.sourceId===sourceId&&typeof row.sourceOfferId==='string'&&/^[1-9]\d*$/.test(row.sourceOfferId)),'page_rows');
    return page;
  }
  const analysisOf=page=>({sourcePageNumber:page.pageNumber,pagination:page.pagination,diagnostics:page.diagnostics,
    rows:page.items.map(row=>({sourceOfferId:row.sourceOfferId,rawRowSha256:hash(JSON.stringify(row))}))});
  function analyze(bytes,response,number,attempt,url,transportFailure=null,continuation=null){
    if(transportFailure)return {page:null,analysis:null,failure:transportFailure,retry:{allowed:false,delayMs:null,reason:'transport_unverified'}};
    if(response.redirected)return {page:null,analysis:null,failure:'georgia_provider_capture_redirected',retry:{allowed:false,delayMs:null,reason:'redirect_not_followed'}};
    if(response.httpStatus!==200){
      const transient=GEORGIA_TRANSIENT_SOURCE_POLICY.statuses.includes(response.httpStatus),safeBody=transient&&transientBodyKnownSafe(bytes);
      const match=retryPolicy===AUTOPAPA_QUEUE_FULL_RETRY_POLICY?retryPolicy.exactBody:null;
      // Only already retained and verified bytes may select this exception.
      // A different body uses the original policy and the same page attempt;
      // switching responses never resets or extends the attempt counter.
      const queue=safeBody&&match&&response.httpStatus===match.httpStatus&&response.contentType===match.contentType
        &&response.redirected===match.redirected&&bytes?.length===match.bytes&&hash(bytes)===match.sha256;
      const policy=queue?match:GEORGIA_TRANSIENT_SOURCE_POLICY,allowed=safeBody&&attempt<policy.maximumAttemptsPerPage;
      return {page:null,analysis:null,failure:'georgia_provider_capture_http_status',retry:{allowed,delayMs:allowed?policy.delaysMs[attempt-1]:null,
        reason:!transient?'http_not_retryable':!safeBody?'challenge_or_unrecognized_encoding':allowed?(queue?'bounded_exact_queue_full_retry':'bounded_transient_retry'):'attempts_exhausted'}};
    }
    try{need(fixedContentTypes.includes(response.contentType),'content_type');const page=validatePage(
      usesContinuation?parsePage(bytes,url,continuation):parsePage(bytes,url),number,url);
      return {page,analysis:analysisOf(page),failure:null,retry:{allowed:false,delayMs:null,reason:'page_complete'}};
    }catch(error){return {page:null,analysis:null,failure:safe(error),retry:{allowed:false,delayMs:null,reason:'unrecognized_success_body'}};}
  }
  function proof(state,terminalReceipt){return {version:1,kind:proofKind,scopeSha256,pageCount:state.completedPages,requestCount:state.responses.length,
    rawRows:state.rawRows,uniqueSourceIds:state.seen.size,duplicateRows:state.rawRows-state.seen.size,firstPage:1,terminalPage:state.completedPages,
    terminalReceiptSha256:terminalReceipt,highestAdvertisedPage:state.highestAdvertisedPage,terminalReachedAllAdvertisedPages:true,
    fixedRequestScope:true,continuousObservedNext:true,terminalPagerProven:true,allCanonicalRowsAccountedFor:true,
    canonicalSelection:'latest_source_observation',upstreamAtomicSnapshot:false,retryPolicy};}
  function coverage(providerProof){const providers=IDS.map(id=>id===sourceId?{sourceId,status:'captured_complete',sourceCount:providerProof.uniqueSourceIds,
    pageCount:providerProof.pageCount,rawRows:providerProof.rawRows,paginationProof:providerProof}:{sourceId:id,status:'not_collected',sourceCount:null,pageCount:null,rawRows:null,paginationProof:null});
    return {providers,paginationProof:{version:1,kind:'georgia-provider-pagination-proof-v1',scopeSha256,rawRows:providerProof.rawRows,uniqueSourceIds:providerProof.uniqueSourceIds,providers}};}
  function summary(ctx,collection,pin){return {version:2,kind:'georgia-saved-provider-source-v2',market:'georgia',identity:ctx.identity,sourceRoot:ctx.root,
    sourceStartedAt:collection.sourceStartedAt,sourceObservedAt:collection.sourceObservedAt,sourceFinishedAt:collection.sourceFinishedAt,
    sourceCount:collection.paginationProof.uniqueSourceIds,captureComplete:true,marketCoverageComplete:false,requiredSourceIds:[...IDS],
    providers:collection.providers,paginationProof:collection.paginationProof,collection:pin,...NO_AUTHORITY};}
  const newState=()=>({responses:[],seen:new Map(),rawRows:0,completedPages:0,highestAdvertisedPage:1,sourcePageNumber:1,attemptNumber:1,currentUrl:firstUrl,nextAllowedAt:null,sourceObservedAt:null});
  function advance(state,result,pin,receipt){
    state.responses.push({sequence:receipt.sequence,receipt:pin});
    if(result.retry.allowed){state.attemptNumber++;state.nextAllowedAt=Date.parse(receipt.parsedAt)+result.retry.delayMs;return;}
    need(result.failure===null&&result.page,'response_incomplete');const page=result.page;
    // Derived from decoded page bytes only. Never initialize from a receipt.
    if(usesContinuation)state.continuation=page.continuation;
    state.completedPages++;for(const number of page.pagination.linkedPages)state.highestAdvertisedPage=Math.max(state.highestAdvertisedPage,number);
    for(const row of page.items){state.rawRows++;state.seen.set(row.sourceOfferId,receipt.sequence);}
    if(page.pagination.terminal)need(state.completedPages>=state.highestAdvertisedPage,'terminal_before_advertised_page');
    state.sourceObservedAt=receipt.receivedAt;state.currentUrl=page.pagination.nextUrl;state.sourcePageNumber++;state.attemptNumber=1;state.nextAllowedAt=null;
  }
  async function waitBounded(ctx,ms,pause){
    const guarded=ms>250;let left=ms;
    while(left>0){active(ctx);if(guarded)await authority(ctx);
      const part=Math.min(left,30000);await pause(part,{signal:ctx.signal});left-=part;
      active(ctx);if(guarded)await authority(ctx);
    }
  }
  async function collect({identity,storage,assertAuthority,request,requestAuthorized,signal,now=()=>new Date().toISOString(),
    pause=(ms,options={})=>sleep(ms,undefined,options),onProgress=async()=>{}}={}){
    const ctx=context(identity,storage,assertAuthority,signal);need(typeof request==='function'&&typeof now==='function'&&typeof pause==='function'&&typeof onProgress==='function','capabilities');
    // A real native closure performs its own immediately-before-GET guard.
    // Standalone callers retain the guard here; a truthy flag grants nothing.
    const authorized=typeof requestAuthorized==='function',get=authorized?requestAuthorized:request;
    let previous=-Infinity;const clock=()=>{const value=now();need(iso(value)&&Date.parse(value)>=previous,'clock');previous=Date.parse(value);return value;};
    await authority(ctx);await storage.assertPrivateBucket();need(await read(ctx,ctx.root+'invocation.json')===null,'capture_exists');
    const sourceStartedAt=clock(),invocation={...meta(ctx,'georgia-provider-source-invocation-v2'),scope,sourceStartedAt,captureNonce:randomUUID()};
    const {pin:invocationPin}=await immutable(ctx,ctx.root+'invocation.json',json(invocation)),state=newState();
    while(state.currentUrl!==null){
      active(ctx);await storage.assertPrivateBucket();active(ctx);const requestedAt=clock();
      need(state.nextAllowedAt===null||Date.parse(requestedAt)>=state.nextAllowedAt,'retry_delay');
      const sequence=state.responses.length+1,response={httpStatus:null,contentType:null,redirected:false};let body,receivedAt=null,raw=null,transportFailure=null;
      if(!authorized)await authority(ctx);
      try{const timeout=AbortSignal.timeout(requestTimeoutMs),result=await get(state.currentUrl,{method:'GET',headers:fixedHeaders,redirect:'manual',credentials:'omit',cache:'no-store',
        signal:signal?AbortSignal.any([signal,timeout]):timeout});
        need(result&&Number.isInteger(result.status)&&result.status>=100&&result.status<=599&&typeof result.headers?.get==='function'&&typeof result.arrayBuffer==='function','response');
        response.httpStatus=result.status;response.contentType=contentType(result.headers.get('content-type'));response.redirected=Boolean(result.redirected||result.url&&result.url!==state.currentUrl);
        body=Buffer.from(await result.arrayBuffer());need(body.length<=32*1024*1024,'response_size');receivedAt=clock();
      }catch(error){
        transportFailure=(sourceId==='autopapa_georgia_open'&&autopapaCaptureError.get(error?.message))
          ||'georgia_provider_capture_request_failed';
      }
      active(ctx);let saved=null;if(body&&receivedAt){const retained=await immutable(ctx,key(ctx,'raw',sequence),body);raw=retained.pin;saved=retained.retained;}
      const result=analyze(saved,response,state.sourcePageNumber,state.attemptNumber,state.currentUrl,transportFailure,state.continuation),parsedAt=clock();
      const receipt={...meta(ctx,'georgia-provider-source-response-v2'),sequence,sourcePageNumber:state.sourcePageNumber,attemptNumber:state.attemptNumber,
        invocationSha256:invocationPin.sha256,previousReceiptSha256:state.responses.at(-1)?.receipt.sha256??null,
        request:{method:'GET',url:state.currentUrl,headersSha256:hash(json(fixedHeaders))},requestedAt,receivedAt,parsedAt,response,raw,
        failure:result.failure,analysis:result.analysis,retry:result.retry};
      const {pin}=await immutable(ctx,key(ctx,'response-receipts',sequence),json(receipt));
      await onProgress({phase:'source_response_retained',sourceId,sequence,pageNumber:state.sourcePageNumber,attemptNumber:state.attemptNumber,
        httpStatus:response.httpStatus,contentType:response.contentType,bytes:raw?.bytes??null,rawSha256:raw?.sha256??null,receiptSha256:pin.sha256,
        canonicalRows:result.page?.items.length??null,nextPage:result.page?.pagination.nextPage??null,failure:result.failure,retry:result.retry});
      if(result.failure!==null&&!result.retry.allowed)throw Error(result.failure);advance(state,result,pin,receipt);
      if(result.retry.allowed)await waitBounded(ctx,result.retry.delayMs,pause);else if(state.currentUrl!==null)await waitBounded(ctx,250,pause);
    }
    const providerProof=proof(state,state.responses.at(-1).receipt.sha256),covered=coverage(providerProof);
    const collection={...meta(ctx,'georgia-provider-source-collection-v2'),invocation:invocationPin,sourceStartedAt,sourceObservedAt:state.sourceObservedAt,
      sourceFinishedAt:clock(),responses:state.responses,captureComplete:true,marketCoverageComplete:false,...covered};
    const {pin}=await immutable(ctx,ctx.root+'collection.json',json(collection));return summary(ctx,collection,pin);
  }
  async function record(ctx,pin,name){need(exact(pin,['key','bytes','sha256'])&&pin.key===name&&positive(pin.bytes)&&SHA.test(pin.sha256??''),'record_pin');
    const bytes=await read(ctx,name);need(bytes!==null&&bytes.length===pin.bytes&&hash(bytes)===pin.sha256,'record_changed');
    let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_provider_capture_record_json');}
    need(object(value)&&json(value).equals(bytes),'record_encoding');return value;}
  function bound(ctx,value,kind,keys){const expected=meta(ctx,kind);need(exact(value,[...Object.keys(expected),...keys])&&Object.keys(expected).every(key=>same(value[key],expected[key])),'record_binding');}
  async function responseAt(ctx,pin,collection,state,previousAt){
    need(exact(pin,['sequence','receipt'])&&pin.sequence===state.responses.length+1,'response_pin');
    const r=await record(ctx,pin.receipt,key(ctx,'response-receipts',pin.sequence));
    bound(ctx,r,'georgia-provider-source-response-v2',['sequence','sourcePageNumber','attemptNumber','invocationSha256','previousReceiptSha256','request',
      'requestedAt','receivedAt','parsedAt','response','raw','failure','analysis','retry']);
    need(r.sequence===pin.sequence&&r.sourcePageNumber===state.sourcePageNumber&&r.attemptNumber===state.attemptNumber
      &&r.invocationSha256===collection.invocation.sha256&&r.previousReceiptSha256===(state.responses.at(-1)?.receipt.sha256??null)
      &&same(r.request,{method:'GET',url:state.currentUrl,headersSha256:hash(json(fixedHeaders))}),'response_binding');
    need([previousAt,r.requestedAt,r.receivedAt,r.parsedAt,collection.sourceFinishedAt].every(iso)
      &&previousAt<=r.requestedAt&&r.requestedAt<=r.receivedAt&&r.receivedAt<=r.parsedAt&&r.parsedAt<=collection.sourceFinishedAt
      &&(state.nextAllowedAt===null||Date.parse(r.requestedAt)>=state.nextAllowedAt),'chronology');
    need(exact(r.response,['httpStatus','contentType','redirected'])&&typeof r.response.redirected==='boolean'
      &&Number.isInteger(r.response.httpStatus)&&r.response.httpStatus>=100&&r.response.httpStatus<=599
      &&['text/html','application/xhtml+xml','application/json','text/plain','application/octet-stream','other','missing'].includes(r.response.contentType),'response_metadata');
    need(exact(r.raw,['key','bytes','sha256'])&&r.raw.key===key(ctx,'raw',pin.sequence)&&natural(r.raw.bytes)&&r.raw.bytes<=32*1024*1024&&SHA.test(r.raw.sha256??''),'raw_pin');
    const bytes=await read(ctx,r.raw.key);need(bytes!==null&&bytes.length===r.raw.bytes&&hash(bytes)===r.raw.sha256,'raw_changed');
    const result=analyze(bytes,r.response,state.sourcePageNumber,state.attemptNumber,state.currentUrl,null,state.continuation);
    need(same(result.analysis,r.analysis)&&result.failure===r.failure&&same(result.retry,r.retry),'analysis_changed');
    need(result.failure===null||result.retry.allowed,'incomplete_receipt');return {receipt:r,result};
  }
  async function open({identity,storage,expectedCollectionSha256}={}){
    const ctx=context(identity,storage);await storage.assertPrivateBucket();need(SHA.test(expectedCollectionSha256??''),'collection_sha');
    const bytes=await read(ctx,ctx.root+'collection.json');need(bytes!==null&&hash(bytes)===expectedCollectionSha256,'collection_pin');
    const pin={key:ctx.root+'collection.json',bytes:bytes.length,sha256:expectedCollectionSha256},c=await record(ctx,pin,pin.key);
    bound(ctx,c,'georgia-provider-source-collection-v2',['invocation','sourceStartedAt','sourceObservedAt','sourceFinishedAt','responses','captureComplete','marketCoverageComplete','providers','paginationProof']);
    need(c.captureComplete===true&&c.marketCoverageComplete===false&&Array.isArray(c.responses)&&c.responses.length>0
      &&[c.sourceStartedAt,c.sourceObservedAt,c.sourceFinishedAt].every(iso)&&c.sourceStartedAt<=c.sourceObservedAt&&c.sourceObservedAt<=c.sourceFinishedAt,'collection');
    const inv=await record(ctx,c.invocation,ctx.root+'invocation.json');bound(ctx,inv,'georgia-provider-source-invocation-v2',['scope','sourceStartedAt','captureNonce']);
    need(same(inv.scope,scope)&&inv.sourceStartedAt===c.sourceStartedAt&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(inv.captureNonce??''),'invocation');
    const state=newState();let previousAt=c.sourceStartedAt;
    const responses=()=>readGeorgiaSourceResponses({root:ctx.root,route,references:c.responses,read:name=>read(ctx,name)});
    for await(const {reference,read:readResponse}of responses()){need(state.currentUrl!==null,'extra_response');
      const {receipt,result}=await responseAt({...ctx,storage:{read:readResponse}},reference,c,state,previousAt);
      previousAt=receipt.parsedAt;advance(state,result,reference.receipt,receipt);}
    need(state.currentUrl===null&&state.sourceObservedAt===c.sourceObservedAt&&state.completedPages>=state.highestAdvertisedPage,'terminal_missing');
    const expected=coverage(proof(state,state.responses.at(-1).receipt.sha256));need(same(c.providers,expected.providers)&&same(c.paginationProof,expected.paginationProof),'proof_changed');
    const pages=async function*(){const replay=newState();let previousAt=c.sourceStartedAt;for await(const {reference,read:readResponse}of responses()){
      const {receipt,result}=await responseAt({...ctx,storage:{read:readResponse}},reference,c,replay,previousAt);
      previousAt=receipt.parsedAt;advance(replay,result,reference.receipt,receipt);
      if(!result.page)continue;const items=result.page.items.filter(row=>state.seen.get(row.sourceOfferId)===receipt.sequence);
      yield {sourceId,pageNumber:receipt.sequence,sourcePageNumber:receipt.sourcePageNumber,attemptNumber:receipt.attemptNumber,receivedAt:receipt.receivedAt,
        receiptSha256:reference.receipt.sha256,rawPin:receipt.raw,rawItemsCount:result.page.items.length,duplicateAppearances:result.page.items.length-items.length,items};
    }};
    // Only the completed, hash-verified replay can supply these canonical IDs.
    // Keep this in-memory continuation out of persisted summaries/receipts.
    return Object.defineProperty({...summary(ctx,c,pin),pages:pages()},'canonicalSourceIds',{
      value:Object.freeze([...state.seen.keys()]),enumerable:false});
  }
  return Object.freeze({collect,open,scopeSha256,scope});
}

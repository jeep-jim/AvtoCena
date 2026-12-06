import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';

// This is the actual source-only launch owner, not its approved controller
// parent. No caller, environment value or marker can select another archive.
export const TARGET_IDENTITY=Object.freeze({runId:'47616667691',attempt:'1',revision:'42fe569da49a0bee45ace9f80d66a1d5aeb47c30'});
export const TARGET_CONTROLLER='800996c4ebecd2c5a9676292a18a66ecdd580e48';
export const SOURCE_ROOT='catalog/market-rebuild/v1/georgia/runs/47616667691/1/source/providers/autopapa_georgia_open/';
export const MARKER='.github/market-runs/georgia-source-47616667691-readonly.json';
export const OPERATION='inspect-georgia-source-47616667691';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-source-47616667691.yml@refs/heads/main';
export const PROVIDER=Object.freeze({sourceId:'autopapa_georgia_open',route:'autopapa-list',
 scopeSha256:'d8ec653a19d6df9eaadf76736d1de0c2a588dee8c2ca49653c14772e74526c1e'});
export const MAX_LIST_GETS=24,MAX_TOTAL_GETS=28,MAX_ELAPSED_MS=180000;
const ROOT=fileURLToPath(new URL('../../',import.meta.url)),KIND='georgia-source-progress-readonly-v1';
const BUCKET='/avtocena-staging-8120751',PREFIX='migration-staging/full-20261011/',ORIGIN='https://s3.regru.cloud';
const PHYSICAL=BUCKET+'/'+PREFIX,MAX_RECEIPT_BYTES=512*1024;
const FIRST_URL='https://autopapa.ge/en/usd/search?order=date_desc&s%5Byear_from%5D=2015&show_comments=1&page=1';
const HEADERS_SHA256='b31076851b837076aed2096353e413c50f22311db0b43694fed0ddc61f6b14fe';
const QUEUE_BODY_SHA256='f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4';
const RETRY_DELAYS=Object.freeze([30000,90000,300000,600000]),TRANSIENT=Object.freeze([502,503,504]);
const need=(value,code)=>{if(!value)throw Error('georgia_source_probe_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const natural=value=>Number.isSafeInteger(value)&&value>=0,positive=value=>natural(value)&&value>0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const SHA=/^[a-f0-9]{64}$/,hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const sameIdentity=value=>exact(value,['runId','attempt','revision'])&&Object.entries(TARGET_IDENTITY).every(([key,wanted])=>value[key]===wanted);
const transportCodes=new Set(['ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNREFUSED','ENETUNREACH','EHOSTUNREACH',
 'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET']);
const retryReasons=new Set(['transport_unverified','redirect_not_followed','http_not_retryable','challenge_or_unrecognized_encoding',
 'bounded_transient_retry','bounded_exact_queue_full_retry','attempts_exhausted','page_complete','unrecognized_success_body']);
const probeErrors=new Set(['configuration','credentials','privacy_not_checked','privacy_changed','bucket_acl','object_acl','read',
 'transport','incomplete','http','deadline','response_size','missing_changed','list'].map(code=>'parser_storage_'+code)
 .concat(['receipt_size','receipt_json','receipt_encoding','receipt_schema','receipt_identity','receipt_scope','receipt_sequence',
  'receipt_time','receipt_response','receipt_retry','receipt_page','receipt_failure','receipt_request','receipt_raw','receipt_chain',
  'receipt_absent','receipt_etag_changed','receipt_size_changed','inventory','listed_object','listed_scope','privacy']
  .map(code=>'georgia_source_probe_'+code)));
const receiptKey=sequence=>SOURCE_ROOT+'response-receipts/'+PROVIDER.route+'/'+sequence+'.json';
const rawKey=sequence=>SOURCE_ROOT+'raw/'+PROVIDER.route+'/'+sequence+'.bin';
function sourceUrl(page){const url=new URL(FIRST_URL);url.searchParams.set('page',String(page));return url.href;}

export function verifyGeorgiaSourceProbeInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'
  &&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect','invocation');
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}

/** Only bucket privacy, this exact provider prefix, and the selected latest
 * receipt can reach REG. Raw bodies, aggregate siblings and all mutations are
 * outside the transport fence. Even an adapter retry cannot repeat a GET. */
export function createGeorgiaSourceProbeGetFence(fetcher,{clock=Date.now}={}){
 need(typeof fetcher==='function'&&typeof clock==='function','fetcher');
 const deadline=clock()+MAX_ELAPSED_MS,seen=new Set(),allowed=new Set(),statuses={};
 let sealed=false,bucketMetadataGets=0,listGets=0,receiptAclGets=0,receiptGets=0,responseBytes=0,lastFailure=null;
 function allowLatest(rows){
  need(!sealed&&Array.isArray(rows)&&rows.length<=1,'receipt_selection');
  for(const row of rows){
   need(row.sourceId===PROVIDER.sourceId&&positive(row.sequence)&&row.key===receiptKey(row.sequence),'receipt_selection');
   allowed.add(PHYSICAL+row.key);
  }
  sealed=true;
 }
 async function readBounded(response,limit){
  const chunks=[];let bytes=0;
  for await(const chunk of response.body??[]){
   bytes+=chunk.byteLength;responseBytes+=chunk.byteLength;
   need(bytes<=limit&&clock()<deadline,'response_bound');chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks,bytes);
 }
 return Object.freeze({allowLatest,
  async fetch(url,init){
   const target=new URL(url),query=[...target.searchParams],keys=query.map(([key])=>key);
   need(init?.method==='GET'&&init.body===undefined&&init.redirect==='error'&&target.origin===ORIGIN
    &&!target.username&&!target.password&&!target.hash&&new Set(keys).size===keys.length,'readonly_request');
   let area,limit;
   if(target.pathname===BUCKET&&query.length===1&&['acl','policy'].includes(query[0][0])&&query[0][1]===''){
    area='bucket';limit=64*1024;
   }else if(target.pathname===BUCKET&&target.searchParams.get('list-type')==='2'){
    need(!sealed&&keys.every(key=>['list-type','max-keys','prefix','encoding-type','continuation-token'].includes(key))
     &&query.length===(target.searchParams.has('continuation-token')?5:4)
     &&target.searchParams.get('max-keys')==='1000'&&target.searchParams.get('encoding-type')==='url'
     &&target.searchParams.get('prefix')===PREFIX+SOURCE_ROOT
     &&(!target.searchParams.has('continuation-token')||target.searchParams.get('continuation-token').length>0
      &&target.searchParams.get('continuation-token').length<=4096),'readonly_request');
    need(listGets<MAX_LIST_GETS,'list_budget');area='list';limit=2*1024**2;
   }else{
    need(sealed&&allowed.has(target.pathname)&&(query.length===0
     ||query.length===1&&query[0][0]==='acl'&&query[0][1]===''),'readonly_request');
    area=query.length?'receipt_acl':'receipt';limit=query.length?64*1024:MAX_RECEIPT_BYTES;
   }
   target.searchParams.sort();const identity=target.pathname+target.search;
   need(clock()<deadline&&seen.size<MAX_TOTAL_GETS&&!seen.has(identity),'read_budget');seen.add(identity);
   if(area==='bucket')bucketMetadataGets++;else if(area==='list')listGets++;else if(area==='receipt_acl')receiptAclGets++;else receiptGets++;
   const signal=AbortSignal.any([...(init.signal?[init.signal]:[]),AbortSignal.timeout(Math.max(1,deadline-clock()))]);
   let response;
   try{
    response=await fetcher(url,{...init,credentials:'omit',signal});
    need(Number.isInteger(response?.status)&&response.status>=100&&response.status<=599,'response');
    statuses[String(response.status)]=(statuses[String(response.status)]??0)+1;
    need(!response.redirected&&(!response.url||response.url===String(url))&&!(response.status>=300&&response.status<400),'redirect');
    const body=await readBounded(response,limit);need(!signal.aborted&&clock()<deadline,'deadline');
    return new Response(body,{status:response.status,headers:response.headers});
   }catch(error){
    const code=error?.cause?.code??error?.code;
    lastFailure={area,transportCode:signal.aborted?'TIMEOUT':transportCodes.has(code)?code:'UNCLASSIFIED',
     ...(Number.isInteger(response?.status)?{httpStatus:response.status}:{})};
    throw Error('georgia_source_probe_transport');
   }
  },
  counts:()=>({bucketMetadataGets,listGets,receiptAclGets,receiptGets,totalGets:seen.size,responseBytes,
   httpStatuses:{...statuses},lastFailure:lastFailure?{...lastFailure}:null}),
 });
}

function inventory(rows){
 need(Array.isArray(rows)&&rows.length<=MAX_LIST_GETS*1000,'inventory');
 const result={raw:[],receipts:[],invocation:null,collection:null},seen=new Set();
 for(const row of rows){
  need(object(row)&&typeof row.key==='string'&&row.key.startsWith(SOURCE_ROOT)&&!seen.has(row.key)
   &&natural(row.size)&&iso(row.lastModified),'listed_object');seen.add(row.key);
  const tail=row.key.slice(SOURCE_ROOT.length);
  if(['invocation.json','collection.json'].includes(tail)){result[tail==='invocation.json'?'invocation':'collection']=row;continue;}
  const part=/^(raw|response-receipts)\/autopapa-list\/([1-9][0-9]*)\.(bin|json)$/.exec(tail);
  need(part&&positive(Number(part[2]))&&String(Number(part[2]))===part[2]
   &&part[3]===(part[1]==='raw'?'bin':'json'),'listed_scope');
  result[part[1]==='raw'?'raw':'receipts'].push({...row,sequence:Number(part[2])});
 }
 result.raw.sort((a,b)=>a.sequence-b.sequence);result.receipts.sort((a,b)=>a.sequence-b.sequence);
 return result;
}

function metadata(row){
 const first=row.receipts[0],last=row.receipts.at(-1),span=first&&last?Date.parse(last.lastModified)-Date.parse(first.lastModified):null;
 const intervals=row.receipts.length-1,storedAt=[row.invocation,row.collection,...row.raw,...row.receipts].filter(Boolean).map(value=>value.lastModified).sort();
 return {sourceId:PROVIDER.sourceId,invocationPresent:Boolean(row.invocation),collectionPresent:Boolean(row.collection),
  invocationStoredAt:row.invocation?.lastModified??null,collectionStoredAt:row.collection?.lastModified??null,
  rawObjects:row.raw.length,receiptObjects:row.receipts.length,latestRawSequence:row.raw.at(-1)?.sequence??null,
  latestReceiptSequence:last?.sequence??null,receiptSequencesContiguous:row.receipts.every((value,index)=>value.sequence===index+1),
  firstReceiptStoredAt:first?.lastModified??null,latestReceiptStoredAt:last?.lastModified??null,latestObjectStoredAt:storedAt.at(-1)??null,
  retainedResponseRate:intervals>0&&span>0?{intervals,elapsedMs:span,responsesPerMinute:intervals*60000/span}:null,latest:null};
}

function failureCode(value){
 if(value===null)return null;
 const known=new Set(['georgia_provider_capture_request_failed','georgia_provider_capture_redirected','georgia_provider_capture_http_status',
  'georgia_provider_capture_content_type','georgia_provider_capture_page','georgia_provider_capture_page_next','georgia_provider_capture_page_rows',
  'georgia_provider_capture_parse_failed']);
 return known.has(value)?value:'source_parse_or_validation_failed';
}

export function projectGeorgiaLatestReceipt(bytes,row){
 need(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=MAX_RECEIPT_BYTES,'receipt_size');
 let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_source_probe_receipt_json');}
 need(object(value)&&Buffer.from(JSON.stringify(value)+'\n').equals(Buffer.from(bytes)),'receipt_encoding');
 need(exact(value,['version','kind','market','sourceId','identity','scopeSha256','sequence','sourcePageNumber','attemptNumber',
  'invocationSha256','previousReceiptSha256','request','requestedAt','receivedAt','parsedAt','response','raw','failure','analysis','retry'])
  &&value.version===2&&value.kind==='georgia-provider-source-response-v2'&&value.market==='georgia'
  &&value.sourceId===PROVIDER.sourceId,'receipt_schema');
 need(sameIdentity(value.identity),'receipt_identity');need(value.scopeSha256===PROVIDER.scopeSha256,'receipt_scope');
 need(positive(row.sequence)&&value.sequence===row.sequence&&positive(value.sourcePageNumber)&&positive(value.attemptNumber)
  &&value.attemptNumber<=5&&value.sequence>=value.sourcePageNumber+value.attemptNumber-1,'receipt_sequence');
 need(SHA.test(value.invocationSha256)&&(value.sequence===1?value.previousReceiptSha256===null:SHA.test(value.previousReceiptSha256)),'receipt_chain');
 need(exact(value.request,['method','url','headersSha256'])&&value.request.method==='GET'
  &&value.request.url===sourceUrl(value.sourcePageNumber)&&value.request.headersSha256===HEADERS_SHA256,'receipt_request');
 need(iso(value.requestedAt)&&iso(value.parsedAt)&&value.requestedAt<=value.parsedAt
  &&(value.receivedAt===null||iso(value.receivedAt)&&value.requestedAt<=value.receivedAt&&value.receivedAt<=value.parsedAt),'receipt_time');
 need(exact(value.response,['httpStatus','contentType','redirected'])&&(value.response.httpStatus===null||Number.isInteger(value.response.httpStatus)
  &&value.response.httpStatus>=100&&value.response.httpStatus<=599)&&typeof value.response.redirected==='boolean'
  &&[null,'text/html','application/xhtml+xml','application/json','text/plain','application/octet-stream','other','missing'].includes(value.response.contentType)
  &&(value.failure===null||typeof value.failure==='string'),'receipt_response');
 need(value.raw===null||exact(value.raw,['key','bytes','sha256'])&&value.raw.key===rawKey(value.sequence)
  &&natural(value.raw.bytes)&&value.raw.bytes<=32*1024**2&&SHA.test(value.raw.sha256),'receipt_raw');
 need((value.receivedAt===null)===(value.raw===null),'receipt_raw');
 const r=value.retry,status=value.response.httpStatus,attempt=value.attemptNumber;
 need(exact(r,['allowed','delayMs','reason'])&&typeof r.allowed==='boolean'&&retryReasons.has(r.reason),'receipt_retry');
 const queue=value.raw?.bytes===189&&value.raw?.sha256===QUEUE_BODY_SHA256&&status===503
  &&value.response.contentType==='text/html'&&!value.response.redirected;
 if(r.allowed){
  need(value.failure==='georgia_provider_capture_http_status'&&value.receivedAt!==null&&!value.response.redirected
   &&(r.reason==='bounded_exact_queue_full_retry'?queue&&attempt<5&&r.delayMs===RETRY_DELAYS[attempt-1]:
    r.reason==='bounded_transient_retry'&&!queue&&TRANSIENT.includes(status)&&attempt<3&&r.delayMs===RETRY_DELAYS[attempt-1]),'receipt_retry');
 }else{
  need(r.delayMs===null&&!['bounded_exact_queue_full_retry','bounded_transient_retry'].includes(r.reason),'receipt_retry');
  if(r.reason==='attempts_exhausted')need(value.failure==='georgia_provider_capture_http_status'&&TRANSIENT.includes(status)
   &&!value.response.redirected&&value.raw!==null&&(queue?attempt===5:attempt>=3),'receipt_retry');
  else if(r.reason==='transport_unverified')need(value.failure==='georgia_provider_capture_request_failed'&&value.receivedAt===null,'receipt_retry');
  else if(r.reason==='redirect_not_followed')need(value.failure==='georgia_provider_capture_redirected'&&value.response.redirected&&value.raw!==null,'receipt_retry');
  else if(r.reason==='http_not_retryable')need(value.failure==='georgia_provider_capture_http_status'&&status!==200
   &&status!==null&&!TRANSIENT.includes(status)&&!value.response.redirected&&value.raw!==null,'receipt_retry');
  else if(r.reason==='challenge_or_unrecognized_encoding')need(value.failure==='georgia_provider_capture_http_status'
   &&TRANSIENT.includes(status)&&!value.response.redirected&&value.raw!==null,'receipt_retry');
  else if(r.reason==='unrecognized_success_body')need(value.failure!==null&&status===200&&!value.response.redirected&&value.raw!==null,'receipt_retry');
  else need(r.reason==='page_complete'&&value.failure===null,'receipt_retry');
 }
 let page=null;
 if(value.failure===null){
  const analysis=value.analysis,p=analysis?.pagination;
  need(status===200&&['text/html','application/xhtml+xml'].includes(value.response.contentType)
   &&!value.response.redirected&&value.receivedAt!==null&&object(analysis)&&analysis.sourcePageNumber===value.sourcePageNumber
   &&Array.isArray(analysis.rows)&&analysis.rows.length<=10000&&object(p)&&p.currentPage===value.sourcePageNumber
   &&typeof p.terminal==='boolean'&&Array.isArray(p.linkedPages)&&p.linkedPages.length<=10000&&p.linkedPages.every(positive)
   &&(p.terminal?p.nextPage===null&&p.nextUrl===null:p.nextPage===value.sourcePageNumber+1&&p.nextUrl===sourceUrl(p.nextPage)),'receipt_page');
  page={rows:analysis.rows.length,terminal:p.terminal,nextPage:p.nextPage,
   highestLinkedPage:Math.max(value.sourcePageNumber,...p.linkedPages),
   ...(positive(p.lastPage)?{declaredLastPage:p.lastPage}:{}),...(natural(p.declaredTotal)?{declaredTotalRows:p.declaredTotal}:{})};
 }else need(value.analysis===null,'receipt_failure');
 return {identityVerified:true,receiptSha256:hash(bytes),sequence:value.sequence,sourcePageNumber:value.sourcePageNumber,attemptNumber:attempt,
  requestedAt:value.requestedAt,receivedAt:value.receivedAt,parsedAt:value.parsedAt,httpStatus:status,
  redirected:value.response.redirected,failureCode:failureCode(value.failure),retryAllowed:r.allowed,retryDelayMs:r.delayMs,retryReason:r.reason,
  reportedCompletedPages:value.sourcePageNumber-(value.failure===null?0:1),page};
}

/** collection.json is written before the host's full private replay. Its
 * listing metadata is useful phase evidence, but neither its presence nor a
 * terminal receipt proves complete replay, live activity or publication. */
export async function inspectGeorgiaSourceProgress({environment=process.env,fetcher=fetch,clock=Date.now}={}){
 const started=clock(),report={version:1,kind:KIND,targetIdentity:{...TARGET_IDENTITY},approvedSourceController:TARGET_CONTROLLER,
  targetSourceId:PROVIDER.sourceId,targetScopeSha256:PROVIDER.scopeSha256,completed:false,
  startedAt:new Date(started).toISOString(),observedAt:null,elapsedMs:0,atomicSnapshot:false,
  privateBucketVerified:false,listingComplete:false,provider:null,phaseEvidence:null,
  scope:{maximumListGets:MAX_LIST_GETS,maximumTotalGets:MAX_TOTAL_GETS,maximumElapsedMs:MAX_ELAPSED_MS,
   writes:0,sourceRequests:0,hostRequests:0,controlReads:0,stateReads:0,rawSourceBodiesRead:0,collectionBodiesRead:0,
   collectionHashVerified:false,receiptChainVerified:false,fullProviderReplayPerformed:false,
   captureCompletenessProven:false,marketCoverageComplete:false,publicationAuthority:false,
   replayProgressEstablished:false,processLivenessEstablished:false}};
 let fence,phase='configuration';
 try{
  fence=createGeorgiaSourceProbeGetFence(fetcher,{clock});
  const storage=createParserMarketRegStorage({market:'georgia',environment,fetcher:fence.fetch,clock});
  phase='bucket_privacy';need((await storage.assertPrivateBucket())?.verified===true,'privacy');report.privateBucketVerified=true;
  phase='source_listing';const listed=inventory(await storage.list(SOURCE_ROOT));report.listingComplete=true;
  report.provider=metadata(listed);
  fence.allowLatest(listed.receipts.length?[{sourceId:PROVIDER.sourceId,...listed.receipts.at(-1)}]:[]);
  if(listed.receipts.length){
   phase='latest_autopapa_receipt';const last=listed.receipts.at(-1),saved=await storage.read(last.key);
   need(saved.found===true,'receipt_absent');need(saved.etag===last.etag,'receipt_etag_changed');
   need(saved.data.length===last.size,'receipt_size_changed');
   report.provider.latest=projectGeorgiaLatestReceipt(saved.data,last);
  }
  report.phaseEvidence=listed.collection?'collection_marker_observed':report.provider.latest?.page?.terminal?
   'terminal_receipt_observed_without_collection_marker':listed.receipts.length?'response_receipts_observed':
    listed.invocation||listed.raw.length?'provider_objects_observed_without_receipts':'no_provider_objects_observed';
  report.completed=true;
 }catch(error){
  const message=Object.getOwnPropertyDescriptor(error??{},'message')?.value;
  report.failure={phase,errorCode:probeErrors.has(message)?message:'georgia_source_progress_unavailable'};
 }
 finally{report.observedAt=new Date(clock()).toISOString();report.elapsedMs=clock()-started;report.requests=fence?.counts()??null;}
 return report;
}

export async function georgiaSourceProbeMain({argv=process.argv.slice(2),root=ROOT,environment=process.env,fetcher=fetch,
 output=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
 try{
  need(argv.length===1&&['--verify','--inspect'].includes(argv[0]),'arguments');verifyGeorgiaSourceProbeInvocation({root,environment});
  if(argv[0]==='--verify'){output({version:1,kind:KIND,targetIdentity:{...TARGET_IDENTITY},verified:true});return 0;}
  const report=await inspectGeorgiaSourceProgress({environment,fetcher});output(report);return report.completed?0:1;
 }catch{output({version:1,kind:KIND,targetIdentity:{...TARGET_IDENTITY},completed:false,errorCode:'georgia_source_progress_unavailable'});return 1;}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await georgiaSourceProbeMain();

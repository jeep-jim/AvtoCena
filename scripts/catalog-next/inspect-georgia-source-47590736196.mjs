import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';

// The source owner uses its launch marker HEAD (GITHUB_SHA), not that marker's
// approved controller parent. The physical run/attempt prefix stays unchanged.
export const TARGET_IDENTITY=Object.freeze({runId:'47590736196',attempt:'1',revision:'0afd4a4153e6cf2870db19d909e15f5848da2435'});
export const SOURCE_ROOT='catalog/market-rebuild/v1/georgia/runs/47590736196/1/source/';
export const MARKER='.github/market-runs/georgia-source-47590736196-readonly.json';
export const OPERATION='inspect-georgia-source-47590736196';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-source-47590736196.yml@refs/heads/main';
export const PROVIDERS=Object.freeze([
 Object.freeze({sourceId:'autopapa_georgia_open',route:'autopapa-list',scopeSha256:'2ea27716a66062adf019c74a4e3d158c70fe59c77be033801d433c49a26195b9'}),
 Object.freeze({sourceId:'myauto_georgia_list',route:'myauto-list',scopeSha256:'c9f99a727f68670caf9ff8edfbb50bae008f721ccf6e3631cffd11cc91eb84a0'}),
]);
export const MAX_LIST_GETS=24,MAX_TOTAL_GETS=30,MAX_ELAPSED_MS=180000;
const ROOT=fileURLToPath(new URL('../../',import.meta.url)),KIND='georgia-source-progress-readonly-v1';
const BUCKET='/avtocena-staging-8120751',PREFIX='migration-staging/full-20261011/',ORIGIN='https://s3.regru.cloud';
const PHYSICAL=BUCKET+'/'+PREFIX,MAX_RECEIPT_BYTES=512*1024;
const need=(value,code)=>{if(!value)throw Error('georgia_source_probe_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0,positive=value=>natural(value)&&value>0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const sameIdentity=value=>object(value)&&Object.keys(value).sort().join(',')==='attempt,revision,runId'
 &&Object.entries(TARGET_IDENTITY).every(([key,wanted])=>value[key]===wanted);
const transportCodes=new Set(['ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNREFUSED','ENETUNREACH','EHOSTUNREACH',
 'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET']);
const retryReasons=new Set(['transport_unverified','redirect_not_followed','http_not_retryable','challenge_or_unrecognized_encoding',
 'bounded_transient_retry','attempts_exhausted','page_complete','unrecognized_success_body']);
const probeErrors=new Set(['configuration','credentials','privacy_not_checked','privacy_changed','bucket_acl','object_acl','read',
 'transport','incomplete','http','deadline','response_size','missing_changed','list'].map(code=>'parser_storage_'+code)
 .concat(['receipt_size','receipt_json','receipt_encoding','receipt_schema','receipt_identity','receipt_scope','receipt_sequence',
  'receipt_time','receipt_response','receipt_retry','receipt_page','receipt_failure','receipt_absent','receipt_etag_changed',
  'receipt_size_changed','inventory','listed_object','listed_scope','privacy'].map(code=>'georgia_source_probe_'+code)));
const providerRoot=provider=>SOURCE_ROOT+'providers/'+provider.sourceId+'/';
const receiptKey=(provider,sequence)=>providerRoot(provider)+'response-receipts/'+provider.route+'/'+sequence+'.json';

export function verifyGeorgiaSourceProbeInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'
  &&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect','invocation');
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}

/** The generic adapter has write capabilities; this enclosing transport does
 * not. Only two bucket-privacy GETs, at most 24 exact-prefix list GETs, and
 * ACL/body GETs for one selected latest receipt per provider can reach REG.
 * Repeated requests are refused, including the adapter's transient retries. */
export function createGeorgiaSourceProbeGetFence(fetcher,{clock=Date.now}={}){
 need(typeof fetcher==='function'&&typeof clock==='function','fetcher');
 const deadline=clock()+MAX_ELAPSED_MS,seen=new Set(),allowed=new Set(),statuses={};
 let sealed=false,bucketMetadataGets=0,listGets=0,receiptAclGets=0,receiptGets=0,responseBytes=0,lastFailure=null;
 function allowLatest(rows){
  need(!sealed&&Array.isArray(rows)&&rows.length<=2,'receipt_selection');
  const providers=new Set();
  for(const row of rows){
   const provider=PROVIDERS.find(value=>value.sourceId===row.sourceId);
   need(provider&&positive(row.sequence)&&row.key===receiptKey(provider,row.sequence)
    &&!providers.has(provider.sourceId),'receipt_selection');providers.add(provider.sourceId);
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
 const result=PROVIDERS.map(provider=>({provider,raw:[],receipts:[],invocation:null,collection:null})),aggregate={invocation:null,collection:null},seen=new Set();
 for(const row of rows){
  need(object(row)&&typeof row.key==='string'&&row.key.startsWith(SOURCE_ROOT)&&!seen.has(row.key)
   &&natural(row.size)&&iso(row.lastModified),'listed_object');seen.add(row.key);
  if(row.key===SOURCE_ROOT+'invocation.json'||row.key===SOURCE_ROOT+'collection.json'){
   aggregate[row.key.endsWith('/invocation.json')?'invocation':'collection']=row;continue;
  }
  const selected=result.find(value=>row.key.startsWith(providerRoot(value.provider)));need(selected,'listed_scope');
  const tail=row.key.slice(providerRoot(selected.provider).length);
  if(['invocation.json','collection.json'].includes(tail)){selected[tail==='invocation.json'?'invocation':'collection']=row;continue;}
  const part=/^(raw|response-receipts)\/([a-z-]+)\/([1-9][0-9]*)\.(bin|json)$/.exec(tail);
  need(part&&part[2]===selected.provider.route&&positive(Number(part[3]))&&String(Number(part[3]))===part[3]
   &&part[4]===(part[1]==='raw'?'bin':'json'),'listed_scope');
  selected[part[1]==='raw'?'raw':'receipts'].push({...row,sequence:Number(part[3])});
 }
 for(const row of result){row.raw.sort((a,b)=>a.sequence-b.sequence);row.receipts.sort((a,b)=>a.sequence-b.sequence);}
 return {aggregate,providers:result};
}

function metadata(row){
 const first=row.receipts[0],last=row.receipts.at(-1),span=first&&last?Date.parse(last.lastModified)-Date.parse(first.lastModified):null;
 const intervals=row.receipts.length-1;
 return {sourceId:row.provider.sourceId,invocationPresent:Boolean(row.invocation),collectionPresent:Boolean(row.collection),
  invocationStoredAt:row.invocation?.lastModified??null,collectionStoredAt:row.collection?.lastModified??null,
  rawObjects:row.raw.length,receiptObjects:row.receipts.length,latestRawSequence:row.raw.at(-1)?.sequence??null,
  latestReceiptSequence:last?.sequence??null,receiptSequencesContiguous:row.receipts.every((value,index)=>value.sequence===index+1),
  firstReceiptStoredAt:first?.lastModified??null,latestReceiptStoredAt:last?.lastModified??null,
  retainedResponseRate:intervals>0&&span>0?{intervals,elapsedMs:span,responsesPerMinute:intervals*60000/span}:null,latest:null};
}

function failureCode(value){
 if(value===null)return null;
 const known=new Set(['georgia_provider_capture_request_failed','georgia_provider_capture_redirected','georgia_provider_capture_http_status',
  'georgia_provider_capture_content_type','georgia_provider_capture_page','georgia_provider_capture_page_next','georgia_provider_capture_page_rows',
  'georgia_provider_capture_parse_failed']);
 return known.has(value)?value:'source_parse_or_validation_failed';
}

export function projectGeorgiaLatestReceipt(bytes,row,provider){
 need(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=MAX_RECEIPT_BYTES,'receipt_size');
 let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_source_probe_receipt_json');}
 need(object(value)&&Buffer.from(JSON.stringify(value)+'\n').equals(Buffer.from(bytes)),'receipt_encoding');
 need(value.version===2&&value.kind==='georgia-provider-source-response-v2'&&value.market==='georgia'
  &&value.sourceId===provider.sourceId,'receipt_schema');
 need(sameIdentity(value.identity),'receipt_identity');need(value.scopeSha256===provider.scopeSha256,'receipt_scope');
 need(value.sequence===row.sequence&&positive(value.sourcePageNumber)&&positive(value.attemptNumber)&&value.attemptNumber<=3,'receipt_sequence');
 need(iso(value.requestedAt)&&iso(value.parsedAt)&&value.requestedAt<=value.parsedAt
  &&(value.receivedAt===null||iso(value.receivedAt)&&value.requestedAt<=value.receivedAt&&value.receivedAt<=value.parsedAt),'receipt_time');
 need(object(value.response)&&(value.response.httpStatus===null||Number.isInteger(value.response.httpStatus)
  &&value.response.httpStatus>=100&&value.response.httpStatus<=599)&&typeof value.response.redirected==='boolean'
  &&(value.failure===null||typeof value.failure==='string'),'receipt_response');
 need(object(value.retry)&&typeof value.retry.allowed==='boolean'&&retryReasons.has(value.retry.reason)
  &&(value.retry.delayMs===null||[30000,90000].includes(value.retry.delayMs)),'receipt_retry');
 let page=null;
 if(value.failure===null){
  const analysis=value.analysis,p=analysis?.pagination;
  need(value.response.httpStatus===200&&value.receivedAt!==null&&object(analysis)&&analysis.sourcePageNumber===value.sourcePageNumber
   &&Array.isArray(analysis.rows)&&analysis.rows.length<=10000&&object(p)&&p.currentPage===value.sourcePageNumber
   &&typeof p.terminal==='boolean'&&Array.isArray(p.linkedPages)&&p.linkedPages.length<=10000&&p.linkedPages.every(positive)
   &&(p.terminal?p.nextPage===null:p.nextPage===value.sourcePageNumber+1),'receipt_page');
  page={rows:analysis.rows.length,terminal:p.terminal,nextPage:p.nextPage,
   highestLinkedPage:Math.max(value.sourcePageNumber,...p.linkedPages),
   ...(positive(p.lastPage)?{declaredLastPage:p.lastPage}:{}),...(natural(p.declaredTotal)?{declaredTotalRows:p.declaredTotal}:{})};
 }else need(value.analysis===null,'receipt_failure');
 return {identityVerified:true,sequence:value.sequence,sourcePageNumber:value.sourcePageNumber,attemptNumber:value.attemptNumber,
  requestedAt:value.requestedAt,receivedAt:value.receivedAt,parsedAt:value.parsedAt,httpStatus:value.response.httpStatus,
  redirected:value.response.redirected,failureCode:failureCode(value.failure),retryAllowed:value.retry.allowed,
  retryDelayMs:value.retry.delayMs,retryReason:value.retry.reason,
  reportedCompletedPages:value.sourcePageNumber-(value.failure===null?0:1),page};
}

/** A non-atomic progress observation, not a full receipt-chain replay or a
 * completeness/acceptance proof. Collection presence alone grants nothing. */
export async function inspectGeorgiaSourceProgress({environment=process.env,fetcher=fetch,clock=Date.now}={}){
 const started=clock(),report={version:1,kind:KIND,targetIdentity:{...TARGET_IDENTITY},completed:false,
  startedAt:new Date(started).toISOString(),observedAt:null,elapsedMs:0,atomicSnapshot:false,
  privateBucketVerified:false,listingComplete:false,aggregate:null,providers:[],
  scope:{maximumListGets:MAX_LIST_GETS,maximumTotalGets:MAX_TOTAL_GETS,maximumElapsedMs:MAX_ELAPSED_MS,
   writes:0,sourceRequests:0,hostRequests:0,controlReads:0,rawSourceBodiesRead:0,
   fullProviderReplayPerformed:false,captureCompletenessProven:false,publicationAuthority:false}};
 let fence,phase='configuration';
 try{
  fence=createGeorgiaSourceProbeGetFence(fetcher,{clock});
  const storage=createParserMarketRegStorage({market:'georgia',environment,fetcher:fence.fetch,clock});
  phase='bucket_privacy';need((await storage.assertPrivateBucket())?.verified===true,'privacy');report.privateBucketVerified=true;
  phase='source_listing';const listed=inventory(await storage.list(SOURCE_ROOT));report.listingComplete=true;
  report.aggregate={invocationPresent:Boolean(listed.aggregate.invocation),collectionPresent:Boolean(listed.aggregate.collection),
   invocationStoredAt:listed.aggregate.invocation?.lastModified??null,collectionStoredAt:listed.aggregate.collection?.lastModified??null};
  report.providers=listed.providers.map(metadata);
  fence.allowLatest(listed.providers.filter(row=>row.receipts.length).map(row=>({sourceId:row.provider.sourceId,...row.receipts.at(-1)})));
  for(const [index,row]of listed.providers.entries()){
   if(!row.receipts.length)continue;
   phase=row.provider.sourceId==='autopapa_georgia_open'?'latest_autopapa_receipt':'latest_myauto_receipt';
   const last=row.receipts.at(-1),saved=await storage.read(last.key);
   need(saved.found===true,'receipt_absent');need(saved.etag===last.etag,'receipt_etag_changed');
   need(saved.data.length===last.size,'receipt_size_changed');
   report.providers[index].latest=projectGeorgiaLatestReceipt(saved.data,last,row.provider);
  }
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

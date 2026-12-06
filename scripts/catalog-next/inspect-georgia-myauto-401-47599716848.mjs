import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';

// Fixed historical source identity: the launch marker HEAD owns these objects,
// not its approved controller parent. This inspector cannot select another run.
export const TARGET_IDENTITY=Object.freeze({runId:'47599716848',attempt:'1',revision:'8169e234e1639c3895b1dbaf8c436a3ebdf0a3b4'});
export const SOURCE_ID='myauto_georgia_list';
export const PROVIDER_ROOT='catalog/market-rebuild/v1/georgia/runs/47599716848/1/source/providers/myauto_georgia_list/';
export const RECEIPT_KEY=PROVIDER_ROOT+'response-receipts/myauto-list/6.json';
export const RAW_KEY=PROVIDER_ROOT+'raw/myauto-list/6.bin';
export const SCOPE_SHA256='c9f99a727f68670caf9ff8edfbb50bae008f721ccf6e3631cffd11cc91eb84a0';
export const REQUEST_URL='https://api2.myauto.ge/en/products?TypeID=0&ForRent=0&Mans=&ProdYearFrom=2015&CurrencyID=3&MileageType=1&Page=6';
export const REQUEST_HEADERS_SHA256='b31076851b837076aed2096353e413c50f22311db0b43694fed0ddc61f6b14fe';
export const MARKER='.github/market-runs/georgia-myauto-401-47599716848-readonly.json';
export const OPERATION='inspect-georgia-myauto-401-47599716848';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-myauto-401-47599716848.yml@refs/heads/main';
export const MAX_TOTAL_GETS=6,MAX_ELAPSED_MS=180000,MAX_RECEIPT_BYTES=512*1024,MAX_RAW_BYTES=64*1024;
const ROOT=fileURLToPath(new URL('../../',import.meta.url)),KIND='georgia-myauto-saved-401-readonly-v1';
const ORIGIN='https://s3.regru.cloud',BUCKET='/avtocena-staging-8120751',PHYSICAL=BUCKET+'/migration-staging/full-20261011/';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),json=value=>Buffer.from(JSON.stringify(value)+'\n');
const need=(value,code)=>{if(!value)throw Error('georgia_myauto_401_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const SHA=/^[a-f0-9]{64}$/,natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
 &&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const contentTypes=new Set(['text/html','application/xhtml+xml','application/json','text/plain','application/octet-stream','other','missing']);
const configuredHeaderNames=Object.freeze(['accept','accept-language','user-agent']);
const transportCodes=new Set(['ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNREFUSED','ENETUNREACH','EHOSTUNREACH',
 'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET']);
const safeErrors=new Set([
 ...['receipt_size','receipt_json','receipt_encoding','receipt_schema','receipt_identity','receipt_scope','receipt_sequence',
  'receipt_chain_pins','receipt_request','receipt_time','receipt_response','receipt_failure','receipt_retry','receipt_raw',
  'raw_length','raw_sha256','privacy','receipt_absent','raw_absent','native_changed'].map(code=>'georgia_myauto_401_'+code),
 ...['configuration','credentials','privacy_not_checked','privacy_changed','bucket_acl','object_acl','read','transport',
  'incomplete','http','deadline','response_size','missing_changed'].map(code=>'parser_storage_'+code),
 ...['owner_only_acl_required','bucket_policy_unverified','bucket_policy_grant_not_supported','duplicate_policy_keys'].map(code=>'china_private_'+code),
]);

export function verifyMyAuto401InspectionInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'
  &&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect'
  &&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??'')&&Number.isSafeInteger(Number(environment.GITHUB_RUN_ID)),'invocation');
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}

export function checkedMyAuto401Receipt(bytes){
 need(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=MAX_RECEIPT_BYTES,'receipt_size');
 let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
 catch{throw Error('georgia_myauto_401_receipt_json');}
 need(object(value)&&json(value).equals(Buffer.from(bytes)),'receipt_encoding');
 need(exact(value,['version','kind','market','sourceId','identity','scopeSha256','sequence','sourcePageNumber','attemptNumber',
  'invocationSha256','previousReceiptSha256','request','requestedAt','receivedAt','parsedAt','response','raw','failure','analysis','retry'])
  &&value.version===2&&value.kind==='georgia-provider-source-response-v2'&&value.market==='georgia'&&value.sourceId===SOURCE_ID,'receipt_schema');
 need(exact(value.identity,['runId','attempt','revision'])&&Object.entries(TARGET_IDENTITY).every(([key,wanted])=>value.identity[key]===wanted),'receipt_identity');
 need(value.scopeSha256===SCOPE_SHA256,'receipt_scope');
 need(value.sequence===6&&value.sourcePageNumber===6&&value.attemptNumber===1,'receipt_sequence');
 need(typeof value.invocationSha256==='string'&&SHA.test(value.invocationSha256)
  &&typeof value.previousReceiptSha256==='string'&&SHA.test(value.previousReceiptSha256),'receipt_chain_pins');
 need(exact(value.request,['method','url','headersSha256'])&&value.request.method==='GET'
  &&value.request.url===REQUEST_URL&&value.request.headersSha256===REQUEST_HEADERS_SHA256,'receipt_request');
 need(iso(value.requestedAt)&&iso(value.receivedAt)&&iso(value.parsedAt)
  &&value.requestedAt<=value.receivedAt&&value.receivedAt<=value.parsedAt,'receipt_time');
 need(exact(value.response,['httpStatus','contentType','redirected'])&&value.response.httpStatus===401
  &&contentTypes.has(value.response.contentType)&&value.response.redirected===false,'receipt_response');
 need(value.failure==='georgia_provider_capture_http_status'&&value.analysis===null,'receipt_failure');
 need(exact(value.retry,['allowed','delayMs','reason'])&&value.retry.allowed===false&&value.retry.delayMs===null
  &&value.retry.reason==='http_not_retryable','receipt_retry');
 need(exact(value.raw,['key','bytes','sha256'])&&value.raw.key===RAW_KEY&&natural(value.raw.bytes)
  &&value.raw.bytes<=MAX_RAW_BYTES&&typeof value.raw.sha256==='string'&&SHA.test(value.raw.sha256),'receipt_raw');
 return value;
}

/** Fixed six-request order. No list, source URL, other object, method, retry,
 * redirect or raw read before the downloaded receipt is validated can escape. */
export function createMyAuto401GetFence(fetcher,{clock=Date.now}={}){
 need(typeof fetcher==='function'&&typeof clock==='function','fetcher');
 const started=clock();need(Number.isFinite(started),'clock');const deadlineAt=started+MAX_ELAPSED_MS;
 const steps=[
  {url:ORIGIN+BUCKET+'?acl=',area:'bucketAcl',limit:64*1024},
  {url:ORIGIN+BUCKET+'?policy=',area:'bucketPolicy',limit:64*1024},
  {url:ORIGIN+PHYSICAL+RECEIPT_KEY+'?acl=',area:'receiptAcl',limit:64*1024},
  {url:ORIGIN+PHYSICAL+RECEIPT_KEY,area:'receiptBody',limit:MAX_RECEIPT_BYTES},
  {url:ORIGIN+PHYSICAL+RAW_KEY+'?acl=',area:'rawAcl',limit:64*1024},
  {url:ORIGIN+PHYSICAL+RAW_KEY,area:'rawBody',limit:MAX_RAW_BYTES},
 ];
 let position=0,active=false,fatal=false,rawAuthorized=false,receiptDigest=null,rawLimit=MAX_RAW_BYTES,responseBytes=0,lastFailure=null;
 const counts={bucketAcl:0,bucketPolicy:0,receiptAcl:0,receiptBody:0,rawAcl:0,rawBody:0},statuses={};
 function stop(code,area='scope',response){
  fatal=true;lastFailure??={area,reason:code,...(Number.isInteger(response?.status)?{httpStatus:response.status}:{})};
  throw Error('georgia_myauto_401_read_unavailable');
 }
 const abortable=(promise,signal)=>new Promise((resolve,reject)=>{
  const abort=()=>reject(Error('georgia_myauto_401_deadline'));
  if(signal.aborted){Promise.resolve(promise).catch(()=>{});abort();return;}
  signal.addEventListener('abort',abort,{once:true});
  Promise.resolve(promise).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
 });
 async function readBounded(response,limit,signal){
  const length=response.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit))stop('response_size','response',response);
  if(!response.body)return Buffer.alloc(0);
  const reader=response.body.getReader(),chunks=[];let size=0,done=false;
  try{
   for(;;){
    const part=await abortable(reader.read(),signal);if(part.done){done=true;break;}
    need(part.value instanceof Uint8Array,'response_chunk');size+=part.value.byteLength;responseBytes+=part.value.byteLength;
    if(size>limit)stop('response_size','response',response);
    if(signal.aborted||clock()>=deadlineAt)stop('deadline','response',response);
    chunks.push(Buffer.from(part.value));
   }
   return Buffer.concat(chunks,size);
  }finally{if(!done)try{void reader.cancel().catch(()=>{});}catch{}reader.releaseLock();}
 }
 return Object.freeze({deadlineAt,
  authorizeRaw(bytes){
   if(fatal||active||position!==4||rawAuthorized||receiptDigest===null)stop('receipt_boundary');
   try{
    need(hash(bytes)===receiptDigest,'receipt_download_binding');const receipt=checkedMyAuto401Receipt(bytes);
    rawLimit=receipt.raw.bytes;rawAuthorized=true;return receipt;
   }catch(error){fatal=true;throw error;}
  },
  async fetch(url,init){
   const step=steps[position];
   if(fatal||active||!step||typeof url!=='string'||url!==step.url||init?.method!=='GET'
    ||init.body!==undefined||init.redirect!=='error'||position>=4&&!rawAuthorized)stop('request_scope');
   if(clock()>=deadlineAt||init.signal?.aborted)stop('deadline',step.area);
   active=true;position++;counts[step.area]++;
   const signal=AbortSignal.any([...(init.signal?[init.signal]:[]),AbortSignal.timeout(Math.max(1,deadlineAt-clock()))]);
   let response;
   try{
    response=await abortable(fetcher(url,{...init,credentials:'omit',cache:'no-store',signal}),signal);
    if(!Number.isInteger(response?.status)||response.status<100||response.status>599)stop('response',step.area);
    statuses[String(response.status)]=(statuses[String(response.status)]??0)+1;
    if(response.redirected||response.url&&response.url!==url||response.status>=300&&response.status<400)stop('redirect',step.area,response);
    if(response.status!==200&&!(step.area==='bucketPolicy'&&response.status===404))stop('http',step.area,response);
    const body=await readBounded(response,step.area==='rawBody'?rawLimit:step.limit,signal);
    if(signal.aborted||clock()>=deadlineAt)stop('deadline',step.area,response);
    if(step.area==='receiptBody')receiptDigest=hash(body);
    const etag=response.headers.get('etag');return new Response(body,{status:response.status,headers:etag===null?{}:{etag}});
   }catch(error){
    fatal=true;const code=error?.cause?.code??error?.code;
    lastFailure??={area:step.area,reason:signal.aborted?'deadline':'transport',
     transportCode:signal.aborted?'TIMEOUT':transportCodes.has(code)?code:'UNCLASSIFIED',
     ...(Number.isInteger(response?.status)?{httpStatus:response.status}:{})};
    try{if(!response?.bodyUsed)void response?.body?.cancel().catch(()=>{});}catch{}
    throw Error('georgia_myauto_401_read_unavailable');
   }finally{active=false;}
  },
  counts:()=>({totalGets:Object.values(counts).reduce((sum,value)=>sum+value,0),byObject:{...counts},responseBytes,
   httpStatuses:{...statuses},lastFailure:lastFailure?{...lastFailure}:null}),
 });
}

// Only these complete, exact phrases may be represented. Never echo an
// arbitrary value, unknown key, HTML excerpt, token, identifier or URL.
const knownMessages=new Map([
 ...['Unauthorized','Unauthorized.','unauthorized','UNAUTHORIZED','Not authorized','Not authorized.','not_authorized']
  .map(value=>[value,{code:'unauthorized',message:'Unauthorized'}]),
 ...['Unauthenticated','Unauthenticated.','unauthenticated'].map(value=>[value,{code:'unauthenticated',message:'Unauthenticated'}]),
 ...['Authentication required','Authentication required.','Authentication Required','authentication_required','auth_required',
  'Authentication credentials were not provided.'].map(value=>[value,{code:'authentication_required',message:'Authentication required'}]),
 ...['Authorization required','Authorization required.','Authorization Required'].map(value=>[value,{code:'authorization_required',message:'Authorization required'}]),
]);
const knownPaths=Object.freeze(['message','error','detail','title','code','status','statusCode','success','errors','data',
 'error.message','error.code','errors.message','data.message','data.error','data.error.message','data.code','data.status']);
const knownRootNames=new Set(knownPaths.filter(path=>!path.includes('.')));
const typeOf=value=>value===undefined?'missing':value===null?'null':Array.isArray(value)?'array':typeof value;
const fieldAt=(value,path)=>path.split('.').reduce((current,key)=>object(current)&&Object.hasOwn(current,key)?current[key]:undefined,value);
function classifyBody(bytes){
 const result={format:null,jsonRoot:null,unknownKeyCount:null,knownFields:[],recognizedMessages:[],unrecognizedStringValuesRedacted:true,rawTextIncluded:false};
 if(bytes.length===0){result.format='empty';return result;}
 let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{result.format='non_utf8';return result;}
 let value;try{value=JSON.parse(text);}catch{
  result.format=/^\s*</.test(text)?'html_or_xml':'text';
  const recognized=knownMessages.get(text.trim());if(recognized)result.recognizedMessages.push({field:'body',...recognized});
  return result;
 }
 result.format='json';result.jsonRoot=typeOf(value);
 if(typeof value==='string'){
  const recognized=knownMessages.get(value);if(recognized)result.recognizedMessages.push({field:'body',...recognized});
 }else if(object(value)){
  result.unknownKeyCount=Object.keys(value).filter(key=>!knownRootNames.has(key)).length;
  for(const path of knownPaths){
  const field=fieldAt(value,path);if(field===undefined)continue;
  result.knownFields.push({field:path,type:typeOf(field),...(path==='status'||path==='statusCode'||path==='data.status'?{equals401:field===401||field==='401'}:{})});
  const recognized=typeof field==='string'?knownMessages.get(field):null;
  if(recognized)result.recognizedMessages.push({field:path,...recognized});
  }
 }
 return result;
}

export function projectSavedMyAuto401(receiptBytes,rawBytes){
 const receipt=checkedMyAuto401Receipt(receiptBytes);
 need(rawBytes instanceof Uint8Array&&rawBytes.length===receipt.raw.bytes&&rawBytes.length<=MAX_RAW_BYTES,'raw_length');
 need(hash(rawBytes)===receipt.raw.sha256,'raw_sha256');
 return {receipt:{canonical:true,identityVerified:true,scopeVerified:true,sequence:6,sourcePageNumber:6,attemptNumber:1,
   sha256:hash(receiptBytes),requestedAt:receipt.requestedAt,receivedAt:receipt.receivedAt,parsedAt:receipt.parsedAt,
   httpStatus:401,contentType:receipt.response.contentType,redirected:false,failureCode:receipt.failure,
   retryAllowed:false,retryReason:'http_not_retryable',fixedRequestVerified:true,
   configuredRequestHeaderNames:[...configuredHeaderNames],configuredRequestHeadersSha256:REQUEST_HEADERS_SHA256},
  raw:{bytes:rawBytes.length,sha256:receipt.raw.sha256,receiptBound:true},
  responseAuthHeaders:{names:null,evidence:'not_retained_by_source_transport'},body:classifyBody(rawBytes)};
}

export async function inspectSavedMyAuto401({environment=process.env,fetcher=fetch,clock=Date.now}={}){
 const started=clock(),report={version:1,kind:KIND,targetIdentity:{...TARGET_IDENTITY},sourceId:SOURCE_ID,sequence:6,
  completed:false,startedAt:new Date(started).toISOString(),finishedAt:null,elapsedMs:0,
  privateBucketVerified:false,privateReceiptVerified:false,privateRawVerified:false,result:null,
  scope:{retainedOnly:true,diagnosticOnly:true,maximumTotalGets:MAX_TOTAL_GETS,maximumElapsedMs:MAX_ELAPSED_MS,
   maximumReceiptBytes:MAX_RECEIPT_BYTES,maximumRawBytes:MAX_RAW_BYTES,listGets:0,storageWrites:0,sourceRequests:0,
   hostRequests:0,controlReads:0,officialFxRequests:0,marketStateReads:0,marketStateWrites:0,hostCatalogWrites:0,deleteRequests:0,
   fullReceiptChainVerified:false,captureCompletenessProven:false,publicationAuthority:false,withdrawalAuthority:false}};
 let fence,phase='configuration';
 try{
  fence=createMyAuto401GetFence(fetcher,{clock});
  const storage=createParserMarketRegStorage({market:'georgia',environment,fetcher:fence.fetch,clock});
  phase='bucket_privacy';need((await storage.assertPrivateBucket())?.verified===true,'privacy');report.privateBucketVerified=true;
  phase='saved_receipt';const receipt=await storage.read(RECEIPT_KEY,{deadlineAt:fence.deadlineAt});
  need(receipt.found===true,'receipt_absent');report.privateReceiptVerified=true;
  phase='receipt_binding';fence.authorizeRaw(receipt.data);
  phase='saved_raw';const raw=await storage.read(RAW_KEY,{deadlineAt:fence.deadlineAt});
  need(raw.found===true,'raw_absent');report.privateRawVerified=true;
  phase='raw_binding_and_classification';report.result=projectSavedMyAuto401(receipt.data,raw.data);report.completed=true;
 }catch(error){
  const message=Object.getOwnPropertyDescriptor(error??{},'message')?.value;
  report.failure={phase,errorCode:safeErrors.has(message)?message:'georgia_myauto_401_inspection_unavailable'};
 }finally{report.finishedAt=new Date(clock()).toISOString();report.elapsedMs=clock()-started;report.requests=fence?.counts()??null;}
 return report;
}

export async function myAuto401InspectionMain({argv=process.argv.slice(2),root=ROOT,environment=process.env,fetcher=fetch,
 output=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
 try{
  need(argv.length===1&&['--verify','--inspect'].includes(argv[0]),'arguments');
  const invocation=verifyMyAuto401InspectionInvocation({root,environment});
  if(argv[0]==='--verify'){output({version:1,kind:KIND,targetIdentity:{...TARGET_IDENTITY},verified:true,invocation});return 0;}
  const report=await inspectSavedMyAuto401({environment,fetcher});
  need(JSON.stringify(invocation)===JSON.stringify(verifyMyAuto401InspectionInvocation({root,environment})),'native_changed');
  output({...report,invocation});return report.completed?0:1;
 }catch{output({version:1,kind:KIND,targetIdentity:{...TARGET_IDENTITY},completed:false,errorCode:'georgia_myauto_401_inspection_unavailable'});return 1;}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await myAuto401InspectionMain();

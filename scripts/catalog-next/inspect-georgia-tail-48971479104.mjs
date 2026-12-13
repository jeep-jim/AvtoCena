import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';

// Fixed, already retained receipts only. No raw HTML, provider, lease, state,
// generation, retry, list or write access. The two pages do not certify a run.
export const TARGET=Object.freeze({runId:'48971479104',attempt:'1',revision:'58a081c87a554d530931aa83e93bbc462c9d4493'});
export const PROVIDER='autopapa_georgia_open';
export const ROOT_KEY='catalog/market-rebuild/v1/georgia/runs/48971479104/1/source/providers/autopapa_georgia_open/';
export const PAGES=Object.freeze([1449,1450]);
export const KEYS=Object.freeze(PAGES.map(n=>ROOT_KEY+'response-receipts/autopapa-list/'+n+'.json'));
export const SCOPE='d8ec653a19d6df9eaadf76736d1de0c2a588dee8c2ca49653c14772e74526c1e';
export const HEADERS='b31076851b837076aed2096353e413c50f22311db0b43694fed0ddc61f6b14fe';
export const MARKER='.github/market-runs/georgia-tail-48971479104-readonly.json';
export const OPERATION='inspect-georgia-tail-48971479104';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-tail-48971479104.yml@refs/heads/main';
const ROOT=fileURLToPath(new URL('../../',import.meta.url)),KIND='georgia-tail-saved-receipts-readonly-v1';
const ORIGIN='https://s3.regru.cloud',BUCKET='/avtocena-staging-8120751',PHYSICAL=BUCKET+'/migration-staging/full-20261011/';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),json=value=>Buffer.from(JSON.stringify(value)+'\n');
const need=(value,code)=>{if(!value)throw Error('georgia_tail_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const SHA=/^[a-f0-9]{64}$/,iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const url=n=>'https://autopapa.ge/en/usd/search?order=date_desc&s%5Byear_from%5D=2015&show_comments=1&page='+n;
const failures=new Set([
 ...['encoding','challenge','canonical_identity_conflict','duplicate_article','empty_listing_unproven','pager_unknown',
  'pager_link_scope','current_page_binding','next_conflict','next_sequence','terminal_unproven'].map(s=>'georgia_autopapa_html_'+s),
 ...['request_failed','redirected','http_status','content_type','parse_failed','page','page_rows','page_next'].map(s=>'georgia_provider_capture_'+s),
]);
const reasons=new Set(['transport_unverified','redirect_not_followed','http_not_retryable','challenge_or_unrecognized_encoding',
 'attempts_exhausted','unrecognized_success_body']);
const transportCodes=new Set(['ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNREFUSED','ENETUNREACH','EHOSTUNREACH',
 'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET']);
const LIMIT=512*1024;
export function verifyTailInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'
  &&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect'
  &&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??'')&&Number.isSafeInteger(Number(environment.GITHUB_RUN_ID)),'invocation');
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}

// A separate immutable target. No marker supplies storage keys, page numbers
// or owner identities. The prior target continues to use the queue profile.
export const CYCLE_TARGET=Object.freeze({runId:'49068806498',attempt:'1',revision:'7ca3fe47f41d41dd034a30d8036e4c4d218f5c73'});
const CYCLE_ROOT='catalog/market-rebuild/v1/georgia/runs/49068806498/1/source/providers/autopapa_georgia_open/';
export const CYCLE_KEYS=Object.freeze([1450,1451].map(n=>CYCLE_ROOT+'response-receipts/autopapa-list/'+n+'.json'));
export const CYCLE_RAW=Object.freeze([1450,1451].map(n=>CYCLE_ROOT+'raw/autopapa-list/'+n+'.bin'));
export const CYCLE_SCOPE='92c79cbd2cc7ea7bdf4f499ff4f4cb38fed4585098a6f6d2d481735321efd1f3';
function checkReceipt(bytes,n,cycle=false){
 const target=cycle?CYCLE_TARGET:TARGET,root=cycle?CYCLE_ROOT:ROOT_KEY,scope=cycle?CYCLE_SCOPE:SCOPE;
 need(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=LIMIT,'size');
 const row=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 need(json(row).equals(Buffer.from(bytes))&&exact(row,['version','kind','market','sourceId','identity','scopeSha256',
  'sequence','sourcePageNumber','attemptNumber','invocationSha256','previousReceiptSha256','request','requestedAt','receivedAt',
  'parsedAt','response','raw','failure','analysis','retry']),'shape');
 need(row.version===2&&row.kind==='georgia-provider-source-response-v2'&&row.market==='georgia'&&row.sourceId===PROVIDER
  &&exact(row.identity,Object.keys(target))&&Object.entries(target).every(([key,value])=>row.identity[key]===value)
  &&row.scopeSha256===scope&&row.sequence===n&&row.sourcePageNumber===n&&row.attemptNumber===1
  &&SHA.test(row.invocationSha256)&&SHA.test(row.previousReceiptSha256),'binding');
 need(exact(row.request,['method','url','headersSha256'])&&row.request.method==='GET'
  &&row.request.url===url(n)&&row.request.headersSha256===HEADERS,'request');
 need(iso(row.requestedAt)&&iso(row.parsedAt)&&row.requestedAt<=row.parsedAt
  &&(row.receivedAt===null||iso(row.receivedAt)&&row.requestedAt<=row.receivedAt&&row.receivedAt<=row.parsedAt),'time');
 const response=row.response,status=response?.httpStatus;
 need(exact(response,['httpStatus','contentType','redirected'])&&typeof response.redirected==='boolean'
  &&(status===null||Number.isSafeInteger(status)&&status>=100&&status<=599)
  &&[null,'text/html','application/xhtml+xml','application/json','text/plain','application/octet-stream','other','missing'].includes(response.contentType),'response');
 need(row.raw===null?row.receivedAt===null:exact(row.raw,['key','bytes','sha256'])
  &&row.raw.key===root+'raw/autopapa-list/'+n+'.bin'&&Number.isSafeInteger(row.raw.bytes)
  &&row.raw.bytes>=0&&row.raw.bytes<=32*1024**2&&SHA.test(row.raw.sha256),'raw_pin');
 need(exact(row.retry,['allowed','delayMs','reason'])&&row.retry.allowed===false&&row.retry.delayMs===null,'retry');
 return row;
}

export function cycleBodyPins(first,last){
 const a=checkReceipt(first,1450,true),b=checkReceipt(last,1451,true),pager=a.analysis?.pagination;
 need(a.invocationSha256===b.invocationSha256&&hash(first)===b.previousReceiptSha256&&a.parsedAt<=b.requestedAt,'adjacent');
 need([a,b].every(row=>row.response.httpStatus===200&&row.response.redirected===false
  &&['text/html','application/xhtml+xml'].includes(row.response.contentType)&&row.raw?.bytes>0
  &&row.raw.bytes<=2*1024*1024&&row.receivedAt!==null),'cycle_responses');
 need(a.failure===null&&a.retry.reason==='page_complete'&&a.analysis?.sourcePageNumber===1450
  &&Array.isArray(a.analysis?.rows)&&a.analysis.rows.length===10
  &&pager?.currentPage===1450&&pager.nextPage===1451&&pager.nextUrl===url(1451)&&pager.terminal===false
  &&Array.isArray(pager.linkedPages)&&pager.linkedPages.includes(1451),'cycle_prior');
 need(b.analysis===null&&b.failure==='georgia_autopapa_html_challenge'&&b.retry.reason==='unrecognized_success_body','cycle_failure');
 return [a.raw,b.raw];
}

export function projectTail(first,last){
 const a=checkReceipt(first,1449),b=checkReceipt(last,1450),pager=a.analysis?.pagination;
 need(a.invocationSha256===b.invocationSha256&&hash(first)===b.previousReceiptSha256&&a.parsedAt<=b.requestedAt,'adjacent');
 need(a.failure===null&&a.response.httpStatus===200&&a.response.redirected===false&&a.retry.reason==='page_complete'
  &&a.raw!==null&&a.analysis?.sourcePageNumber===1449&&a.analysis?.rows?.length===8
  &&pager?.currentPage===1449&&pager.nextPage===1450&&pager.nextUrl===url(1450)&&pager.terminal===false
  &&Array.isArray(pager.linkedPages)&&pager.linkedPages.length>0&&pager.linkedPages.every(n=>Number.isSafeInteger(n)&&n>0),'predecessor');
 need(b.analysis===null&&typeof b.failure==='string'&&reasons.has(b.retry.reason),'failed_page');
 return {precedingPage:1449,precedingRows:8,precedingNextPage:1450,
  highestLinkedPage:pager.linkedPages.reduce((n,value)=>Math.max(n,value),0),adjacentHashVerified:true,
  receiptHashes:[hash(first),hash(last)],failedPage:1450,attempt:1,httpStatus:b.response.httpStatus,
  contentType:b.response.contentType,redirected:b.response.redirected,failure:failures.has(b.failure)?b.failure:'other',
  retryReason:b.retry.reason,retainedBodyBytes:b.raw?.bytes??null};
}

export function createTailFence(fetcher,{clock=Date.now}={}){
 const deadlineAt=clock()+180000;
 const steps=[
  {url:ORIGIN+BUCKET+'?acl=',area:'bucketAcl',limit:64*1024},
  {url:ORIGIN+BUCKET+'?policy=',area:'bucketPolicy',limit:64*1024},
  ...KEYS.flatMap(key=>[{url:ORIGIN+PHYSICAL+key+'?acl=',area:'receiptAcl',limit:64*1024},
   {url:ORIGIN+PHYSICAL+key,area:'receiptBody',limit:LIMIT}]),
 ];
 let position=0,active=false,fatal=false,responseBytes=0,lastFailure=null;
 const counts={bucketAcl:0,bucketPolicy:0,receiptAcl:0,receiptBody:0},statuses={};
 function stop(code,area='scope',response){
  fatal=true;lastFailure??={area,reason:code,...(Number.isInteger(response?.status)?{httpStatus:response.status}:{})};
  throw Error('georgia_tail_read_unavailable');
 }
 const abortable=(promise,signal)=>new Promise((resolve,reject)=>{
  const abort=()=>reject(Error('georgia_tail_deadline'));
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
  async fetch(url,init){
   const step=steps[position];
   if(fatal||active||!step||typeof url!=='string'||url!==step.url||init?.method!=='GET'
    ||init.body!==undefined||init.redirect!=='error')stop('request_scope');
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
    const body=await readBounded(response,step.limit,signal);
    if(signal.aborted||clock()>=deadlineAt)stop('deadline',step.area,response);
    const etag=response.headers.get('etag');return new Response(body,{status:response.status,headers:etag===null?{}:{etag}});
   }catch(error){
    fatal=true;const code=error?.cause?.code??error?.code;
    lastFailure??={area:step.area,reason:signal.aborted?'deadline':'transport',
     transportCode:signal.aborted?'TIMEOUT':transportCodes.has(code)?code:'UNCLASSIFIED',
     ...(Number.isInteger(response?.status)?{httpStatus:response.status}:{})};
    try{if(!response?.bodyUsed)void response?.body?.cancel().catch(()=>{});}catch{}
    throw Error('georgia_tail_read_unavailable');
   }finally{active=false;}
  },
  counts:()=>({totalGets:Object.values(counts).reduce((sum,value)=>sum+value,0),byObject:{...counts},responseBytes,
   httpStatuses:{...statuses},lastFailure:lastFailure?{...lastFailure}:null}),
 });
}


export async function inspectTail({environment=process.env,fetcher=fetch,clock=Date.now}={}){
 const fence=createTailFence(fetcher,{clock});
 const report={version:1,kind:KIND,target:{...TARGET},completed:false,phase:'privacy',result:null,
  scope:{maxGets:6,readOnly:true,providerRequests:0,rawBodyReads:0,fullChainVerified:false,publicationAuthority:false}};
 try{
  const storage=createParserMarketRegStorage({market:'georgia',environment,fetcher:fence.fetch,clock});
  need((await storage.assertPrivateBucket())?.verified===true,'privacy');const rows=[];
  for(const [i,key] of KEYS.entries()){
   report.phase='receipt_'+PAGES[i];
   const row=await storage.read(key,{deadlineAt:fence.deadlineAt});
   need(row.found===true,'missing');checkReceipt(row.data,PAGES[i]);rows.push(row.data);
  }
  report.phase='adjacent_binding';report.result=projectTail(...rows);report.completed=true;report.phase='complete';
 }catch{report.errorCode='georgia_tail_unavailable';}
 report.requests=fence.counts();return report;
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  need(process.argv.length===3&&['--verify','--inspect'].includes(process.argv[2]),'arguments');
  const invocation=verifyTailInvocation();
  const report=process.argv[2]==='--verify'?{verified:true}:await inspectTail();
  need(JSON.stringify(invocation)===JSON.stringify(verifyTailInvocation()),'native_changed');
  process.stdout.write(JSON.stringify({...report,invocation})+'\n');
  if(!report.verified&&!report.completed)process.exitCode=1;
 }catch{process.stdout.write(JSON.stringify({kind:KIND,completed:false,errorCode:'georgia_tail_unavailable'})+'\n');process.exitCode=1;}
}

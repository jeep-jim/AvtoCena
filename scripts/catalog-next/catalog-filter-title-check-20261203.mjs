// Separate one-shot China UI observation. Optional mounted auxiliary GETs stay
// blocked without stopping the unchanged filter journey or admitting new traffic.
import fs from 'node:fs/promises';
import {constants as fileConstants} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

export const RUNTIME = '7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622';
export const RUNTIME_PARENT = '69b4e127f79fd0428259a26bf9f84c42ebe91ce3';
export const RUNTIME_TREE = 'f655925c5fca276b87e57b41b431a0586bf68d0a';
export const BRANCH = 'work/catalog-filter-title-check-20261203';
export const WORKFLOW = '.github/workflows/catalog-filter-title-check-20261203.yml';
export const DRIVER = 'scripts/catalog-next/catalog-filter-title-check-20261203.mjs';
export const TEST = 'tests/catalog-filter-title-check-20261203.test.mjs';
export const ORIGIN = 'https://avtocena.com';
export const CITY = 'Новокузнецк';
export const MAKE = 'BMW';
export const MODEL = 'X3';
export const LIMITS = Object.freeze({healthBytes:65536,healthMs:30000,totalMs:300000,
  caseMs:120000,actionMs:30000,requests:200,observedRequests:512,catalogRequests:12,
  apiRequests:12,staticRequests:160,decodedBytes:32*1024*1024,reportBytes:65536});
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const need = (condition, code) => { if (!condition) throw new Error('filter_live_'+code); };
const iso = () => new Date().toISOString();
const object = value => value && typeof value==='object' && !Array.isArray(value);
const UNSAFE_ENV=['NODE_OPTIONS','NODE_USE_ENV_PROXY','NODE_EXTRA_CA_CERTS','NODE_TLS_REJECT_UNAUTHORIZED',
  'HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','http_proxy','https_proxy','all_proxy',
  'LIVE_ORIGIN','BASE_URL','AUTHORIZATION','GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY','GIT_ALTERNATE_OBJECT_DIRECTORIES','GIT_CONFIG_COUNT','GIT_CONFIG_PARAMETERS'];
const BUILTIN_ERROR_NAMES=new Set(['Error','TypeError','ReferenceError','RangeError','SyntaxError','SecurityError','AbortError','TimeoutError']);
const cancel=body=>{try{Promise.resolve(body?.cancel()).catch(()=>{});}catch{}};
function bounded(promise,signal,code){
  if(signal.aborted){Promise.resolve(promise).then(value=>cancel(value?.body),()=>{});return Promise.reject(Error('filter_live_'+code));}
  return new Promise((resolve,reject)=>{
    const aborted=()=>reject(Error('filter_live_'+code));signal.addEventListener('abort',aborted,{once:true});
    Promise.resolve(promise).then(value=>{signal.removeEventListener('abort',aborted);resolve(value);},()=>{
      signal.removeEventListener('abort',aborted);reject(Error('filter_live_'+code));
    });
  });
}
const keys = (value, allowed) => [...value.keys()].every(key=>allowed.includes(key))
  && [...value.keys()].every(key=>value.getAll(key).length===1);

export function canonicalPath(stage) {
  need([0,1,2].includes(stage),'stage');
  return '/cars/china'+(stage>=1?'/BMW':'')+(stage===2?'/X3':'');
}
export function catalogTarget(stage) { return ORIGIN+canonicalPath(stage)+'?'+new URLSearchParams({city:CITY}); }

function safeUrl(value) {
  let url; try { url=new URL(value); } catch { return null; }
  if(url.origin!==ORIGIN||url.username||url.password||url.hash||url.port
    ||/[\\\x00-\x1f\x7f]/.test(url.pathname)||/%(?!5[bBdD]|28|29|40)/.test(url.pathname)
    ||url.pathname.split('/').some(part=>part==='.'||part==='..'))return null;
  return url;
}
function selection(params, maxStage, cityRequired=false) {
  if(params.has('city')&&params.get('city')!==CITY||cityRequired&&params.get('city')!==CITY)return null;
  const make=params.get('make')||'',model=params.get('model')||'';
  if(make&&make!==MAKE||model&&model!==MODEL||model&&!make)return null;
  const stage=model?2:make?1:0;
  return stage<=maxStage?stage:null;
}

export const BLOCKED_DIAGNOSTIC_LIMIT = 8;
const DIAGNOSTIC_METHODS = new Set(['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS','TRACE','CONNECT']);
const DIAGNOSTIC_RESOURCE_TYPES = new Set(['Document','Stylesheet','Image','Media','Font','Script','TextTrack',
  'XHR','Fetch','Prefetch','EventSource','WebSocket','Manifest','SignedExchange','Ping','CSPViolationReport','Preflight','Other']);
const DIAGNOSTIC_QUERY_KEYS = new Set(['market','make','model','city','_rsc','scope','countOnly','page','pageSize','v']);
// Naming a known public candidate grants no request permission. Optional
// auxiliary GETs below are also denied before any request is continued.
const DIAGNOSTIC_PUBLIC_PATHS = new Set(['/api/autobot','/manifest.json','/model-directory.ee5c872e91274308.json',
  '/favicon.ico','/favicon-dark.ico','/favicon-light.ico','/favicon-round-v3.ico','/apple-touch-icon.png',
  '/apple-touch-icon-dark.png','/apple-touch-icon-light.png']);

/** Never emit a raw URL, origin, query value, header, request ID or private path.
 * Query-key digest is an ordered sequence of UTF-8 byte-length:key-name plus LF;
 * query values are not read into this diagnostic. Only fixed public key names
 * may be emitted, and only if every parameter name belongs to that fixed set. */
export function blockedRequestDescriptor({url,method,resourceType}={}) {
  const result={method:DIAGNOSTIC_METHODS.has(method)?method:'OTHER',
    resourceType:DIAGNOSTIC_RESOURCE_TYPES.has(resourceType)?resourceType:'Unknown',
    sameOrigin:null,urlParseable:false,pathnameSha256:null,pathnameUtf8Bytes:null,knownPublicPathname:null,
    queryParameterCount:null,queryKeyNames:null,queryKeyNamesSha256:null};
  let parsed;try{if(typeof url!=='string')return result;parsed=new URL(url);}catch{return result;}
  result.urlParseable=true;result.sameOrigin=parsed.origin===ORIGIN;
  result.pathnameSha256=sha(parsed.pathname);result.pathnameUtf8Bytes=Buffer.byteLength(parsed.pathname);
  if(result.sameOrigin&&!parsed.username&&!parsed.password&&DIAGNOSTIC_PUBLIC_PATHS.has(parsed.pathname))
    result.knownPublicPathname=parsed.pathname;
  const keyDigest=createHash('sha256'),known=new Set();let count=0,allKnown=true;
  for(const key of parsed.searchParams.keys()){
    count++;keyDigest.update(String(Buffer.byteLength(key))+':').update(key).update('\n');
    if(DIAGNOSTIC_QUERY_KEYS.has(key))known.add(key);else allKnown=false;
  }
  result.queryParameterCount=count;result.queryKeyNames=allKnown?[...known].sort():null;
  result.queryKeyNamesSha256=keyDigest.digest('hex');return result;
}

function recordBlockedRequest(event,state,verdict,blockedScope,budgetBlocked) {
  const firstFailure=!state.failure&&(budgetBlocked||verdict.fatal===true)&&state.firstFailureRequest===null;
  const keep=state.blockedRequestSamples.length<BLOCKED_DIAGNOSTIC_LIMIT;
  if(!keep)state.blockedRequestSamplesTruncated=true;
  if(!keep&&!firstFailure)return;
  const detail={requestOrdinal:state.observed,selectionStage:state.maxStage,blockedScope,
    classifierScope:verdict.scope,classifierAllows:verdict.allow===true,classifierFatal:verdict.fatal===true,
    budgetBlocked,alreadyFailed:Boolean(state.failure),
    ...blockedRequestDescriptor({url:event.request?.url,method:event.request?.method,resourceType:event.resourceType})};
  if(keep)state.blockedRequestSamples.push(detail);
  if(firstFailure)state.firstFailureRequest=detail;
}

/** Exact three predeclared selections only; no arbitrary URL or market input. */
export function catalogStage(value,maxStage=2) {
  const url=safeUrl(value);if(!url)return null;
  const q=new URLSearchParams(url.search);
  if(!keys(q,['market','make','model','city','_rsc'])
    ||q.has('_rsc')&&!/^[A-Za-z0-9_-]{1,80}$/.test(q.get('_rsc')))return null;
  const paths=['/cars',canonicalPath(0),canonicalPath(1),canonicalPath(2)];
  const index=paths.indexOf(url.pathname);if(index<0)return null;
  if(index===0&&q.get('market')!=='china'||q.has('market')&&q.get('market')!=='china')return null;
  if(index>=2){if(q.has('make')&&q.get('make')!==MAKE)return null;q.set('make',MAKE);}
  if(index===3){if(q.has('model')&&q.get('model')!==MODEL)return null;q.set('model',MODEL);}
  return selection(q,maxStage,true);
}

/** Request-stage CDP interception covers each redirect hop without buffering
 * or replacing Next/RSC responses. Only the request id is continued. */
export function classifyRequest({url:raw,method,resourceType,headers={}},maxStage=2) {
  if(!['GET','HEAD'].includes(method))return {scope:'write',allow:false,fatal:true};
  if(Object.keys(headers).some(key=>/^(?:proxy-)?authorization$/i.test(key)))return {scope:'auth',allow:false,fatal:true};
  let parsed;try{parsed=new URL(raw);}catch{return {scope:'invalid',allow:false,fatal:true};}
  if(parsed.origin!==ORIGIN)return {scope:'external',allow:false,fatal:resourceType!=='Image'};
  const url=safeUrl(raw);if(!url)return {scope:'invalid',allow:false,fatal:true};
  if(/^\/api\/(?:auth|account)(?:\/|$)/.test(url.pathname))return {scope:'auth',allow:false,fatal:false};
  if(/^(?:\/(?:crm|admin|login|request)|\/api\/(?:crm|admin|internal|dealers|leads|orders))(?:\/|$)/.test(url.pathname))return {scope:'private',allow:false,fatal:true};
  if(/^\/api\/catalog\/source-/.test(url.pathname))return {scope:'source',allow:false,fatal:true};
  const prefetch=Object.entries(headers).some(([name,value])=>name.toLowerCase()==='next-router-prefetch'&&value==='1'
    ||['purpose','sec-purpose'].includes(name.toLowerCase())&&/\bprefetch\b/i.test(value));
  // Browser/Next speculation is not a chosen third catalog or a detail read.
  // Deny it before sending, without modifying application navigation behavior.
  if(prefetch)return {scope:'prefetch',allow:false,fatal:false};
  const stage=catalogStage(raw,maxStage);
  if(stage!==null){
    const rsc=Object.entries(headers).some(([name,value])=>name.toLowerCase()==='rsc'&&value==='1');
    if(method==='GET'&&(resourceType==='Document'||['Fetch','XHR'].includes(resourceType)&&rsc))return {scope:'catalog',allow:true,stage,rsc};
    return {scope:'catalog_type',allow:false,fatal:true};
  }
  const q=url.searchParams;
  if(['Fetch','XHR'].includes(resourceType)&&method==='GET'){
    // Source-confirmed optional mount reads: deny, do not substitute or send.
    // The saved-preview route bounds its decoded ids value at 6000 characters.
    if((url.pathname==='/api/catalog/rates'||url.pathname==='/api/autobot')&&!url.search
      ||url.pathname==='/api/catalog/saved-previews'&&keys(q,['ids'])&&q.has('ids')
        &&q.get('ids').length>0&&q.get('ids').length<=6000)
      return {scope:'auxiliary',allow:false,fatal:false};
    if(url.pathname==='/api/catalog/brand-counts'&&keys(q,['market','city'])&&q.get('market')==='china'
      &&(!q.has('city')||q.get('city')===CITY))return {scope:'api',allow:true,kind:'brand-counts'};
    if(url.pathname==='/api/catalog/models'&&maxStage>=1&&keys(q,['market','scope','make'])
      &&q.get('market')==='china'&&q.get('scope')==='inventory'&&q.get('make')===MAKE)return {scope:'api',allow:true,kind:'models'};
    if(url.pathname==='/api/catalog/search'&&keys(q,['market','make','model','city','countOnly','page','pageSize'])
      &&q.get('market')==='china'&&q.get('countOnly')==='1'&&(!q.has('page')||q.get('page')==='1')
      &&(!q.has('pageSize')||q.get('pageSize')==='24')&&selection(q,maxStage)!==null)return {scope:'api',allow:true,kind:'count'};
    if(url.pathname==='/model-directory.ee5c872e91274308.json'&&!url.search)return {scope:'static',allow:true,kind:'model-directory'};
  }
  if(url.pathname==='/manifest.json'&&!url.search&&['Manifest','Other'].includes(resourceType))return {scope:'static',allow:true,kind:'manifest'};
  if(url.pathname==='/apple-touch-icon-light.png'&&url.search==='?v=transparent-2'&&['Image','Other'].includes(resourceType))return {scope:'static',allow:true,kind:'asset'};
  if(!url.search&&(
    /^\/_next\/static\/[A-Za-z0-9_./@()+%\[\]-]+\.(?:js|css|woff2?|ttf|svg|png|webp)$/.test(url.pathname)&&['Script','Stylesheet','Font','Image'].includes(resourceType)
    ||/^\/(?:brand-logos|brands|buyers|fonts|home|icons|logo|pdf-flags)\/[A-Za-z0-9_./@()+-]+\.(?:avif|webp|png|jpe?g|gif|svg|ico|woff2?|ttf)$/.test(url.pathname)&&['Image','Font'].includes(resourceType)
    ||/^\/(?:favicon(?:-dark|-light|-round-v3)?|apple-touch-icon(?:-dark|-light)?|key-logo|map-preview)\.(?:png|svg|ico|webp)$/.test(url.pathname)&&['Image','Other'].includes(resourceType)
    ||/^\/api\/catalog\/brand-logo\/[A-Za-z0-9_-]{1,100}$/.test(url.pathname)&&resourceType==='Image'
  ))return {scope:'static',allow:true,kind:'asset'};
  // Source/proxy/photo URLs are not collected or followed by this UI probe.
  // Cards retain their real DOM and image placeholders; no response is invented.
  return {scope:resourceType==='Image'?'image_out_of_scope':'unrelated',allow:false,fatal:resourceType!=='Image'};
}

export function createFenceState() {
  const state={maxStage:0,observed:0,sent:0,sentByScope:{catalog:0,api:0,static:0},blocked:{},
    sentMethods:{GET:0,HEAD:0},decodedBytes:0,completedDataResponses:0,completedRscResponses:0,pendingDataRequests:0,pendingRscRequests:0,failure:null,
    blockedRequestSamples:[],blockedRequestSamplesTruncated:false,firstFailureRequest:null};
  Object.defineProperty(state,'activeData',{value:new Map(),enumerable:false});return state;
}
export async function handlePausedRequest(event,state,send) {
  const verdict=classifyRequest({...event.request,resourceType:event.resourceType},state.maxStage);
  state.observed++;
  const ceiling=state.observed>LIMITS.observedRequests||state.sent>=LIMITS.requests
    ||verdict.allow&&state.sentByScope[verdict.scope]>={catalog:LIMITS.catalogRequests,api:LIMITS.apiRequests,static:LIMITS.staticRequests}[verdict.scope];
  if(state.failure||ceiling||!verdict.allow){
    const scope=ceiling?'budget':verdict.scope;state.blocked[scope]=(state.blocked[scope]||0)+1;
    recordBlockedRequest(event,state,verdict,scope,ceiling);
    if(ceiling||verdict.fatal)state.failure??='filter_live_'+(ceiling?'request_budget':'blocked_'+scope);
    await send('Fetch.failRequest',{requestId:event.requestId,errorReason:'BlockedByClient'});return false;
  }
  state.sent++;state.sentByScope[verdict.scope]++;state.sentMethods[event.request.method]++;
  if(['catalog','api'].includes(verdict.scope)&&event.networkId){
    state.activeData.set(event.networkId,{rsc:verdict.rsc===true});state.pendingDataRequests=state.activeData.size;
    state.pendingRscRequests=[...state.activeData.values()].filter(value=>value.rsc).length;
  }
  await send('Fetch.continueRequest',{requestId:event.requestId});return true;
}

export function finishObservedRequest(state,requestId,completed=true){
  const request=state.activeData.get(requestId);if(!request)return;
  state.activeData.delete(requestId);state.pendingDataRequests=state.activeData.size;
  state.pendingRscRequests=[...state.activeData.values()].filter(value=>value.rsc).length;
  if(completed){state.completedDataResponses++;if(request.rsc)state.completedRscResponses++;}
}

export function checkedCatalogResponse({url,status,contentType,location,rsc,document,maxStage}){
  const stage=catalogStage(url,maxStage);need(stage!==null,'response_scope');
  if(status>=300&&status<400){
    need([301,302,303,307,308].includes(status)&&typeof location==='string'
      &&catalogStage(new URL(location,url).href,maxStage)===stage,'redirect_scope');
    return {stage,status,kind:'canonical_redirect'};
  }
  need(status===200,'catalog_http');
  const type=String(contentType||'').split(';')[0].trim().toLowerCase();
  need(document?type==='text/html':rsc&&type==='text/x-component','catalog_content_type');
  return {stage,status:200,kind:document?'document':'rsc',contentType:type};
}

export function checkedHealth(payload,status) {
  need(status===200&&object(payload)&&payload.ok===true&&payload.releaseSha===RUNTIME,'health_runtime');
  return {status:200,releaseSha:RUNTIME};
}
export async function readHealth(phase,{fetcher=globalThis.fetch,signal:outerSignal}={}) {
  need(['before-390','after-390','before-1440','after-1440'].includes(phase),'health_phase');
  const signal=outerSignal?AbortSignal.any([outerSignal,AbortSignal.timeout(LIMITS.healthMs)]):AbortSignal.timeout(LIMITS.healthMs);
  need(!signal.aborted,'total_deadline');
  const response=await bounded(fetcher(ORIGIN+'/api/health',{method:'GET',redirect:'error',credentials:'omit',cache:'no-store',
    headers:{Accept:'application/json','Accept-Encoding':'identity'},signal}),signal,'health_deadline');
  const chunks=[];let bytes=0;
  try{
    need(response.status===200&&!response.redirected,'health_status');
    need(!response.url||response.url===ORIGIN+'/api/health','health_url');
    need(/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||''),'health_type');
    const declared=response.headers.get('content-length');
    need(declared===null||/^(?:0|[1-9]\d{0,7})$/.test(declared)&&Number(declared)<=LIMITS.healthBytes,'health_length');
    const reader=response.body?.getReader();need(reader,'health_body');
    try{for(;;){need(!signal.aborted,'health_deadline');const {done,value}=await bounded(reader.read(),signal,'health_deadline');if(done)break;need(value instanceof Uint8Array&&bytes+value.byteLength<=LIMITS.healthBytes,'health_bytes');bytes+=value.byteLength;chunks.push(value);}}
    finally{cancel(reader);reader.releaseLock();}
    if(!response.headers.get('content-encoding'))need(declared===null||Number(declared)===bytes,'health_length');
    const raw=Buffer.concat(chunks);const identity=checkedHealth(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)),response.status);
    return {phase,...identity,capturedAtUtc:iso(),bytes,bodySha256:sha(raw)};
  }finally{cancel(response.body);}
}

export function verifyInvocationEnvironment(env,args){
  need(Array.isArray(args)&&args.length===1&&['--verify','--run'].includes(args[0]),'arguments');
  need(UNSAFE_ENV.every(key=>env[key]===undefined||env[key]===''),'unsafe_environment');
  need(env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY==='jeep-jim/AvtoCena'&&env.GITHUB_REPOSITORY_ID==='1289722938'
    &&env.GITHUB_SERVER_URL==='https://github.com'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_REF==='refs/heads/'+BRANCH
    &&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_RUN_NUMBER==='1'&&/^[1-9]\d{0,19}$/.test(env.GITHUB_RUN_ID||''),'invocation');
  need(env.GITHUB_WORKFLOW_REF==='jeep-jim/AvtoCena/'+WORKFLOW+'@'+env.GITHUB_REF,'workflow_ref');
  need(/^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')&&env.GITHUB_SHA===env.GITHUB_WORKFLOW_SHA,'workflow_sha');
}

export function verifyInvocation(env,git,event,args) {
  verifyInvocationEnvironment(env,args);
  const head=git('rev-parse','HEAD');
  need(/^[a-f0-9]{40}$/.test(head)&&head===env.GITHUB_SHA&&head===env.GITHUB_WORKFLOW_SHA,'workflow_sha');
  const parents=ref=>git('cat-file','commit',ref).split('\n\n',1)[0].split('\n').filter(line=>line.startsWith('parent '));
  need(JSON.stringify(parents(head))===JSON.stringify(['parent '+RUNTIME]),'sole_parent');
  need(JSON.stringify(parents(RUNTIME))===JSON.stringify(['parent '+RUNTIME_PARENT]),'runtime_parent');
  need(git('rev-parse',RUNTIME+'^{tree}')===RUNTIME_TREE,'runtime_tree');
  const changes=git('diff','--no-ext-diff','--no-textconv','--no-renames','--name-status',RUNTIME,'HEAD','--').split('\n').sort();
  need(JSON.stringify(changes)===JSON.stringify([WORKFLOW,DRIVER,TEST].map(file=>'A\t'+file).sort()),'scope');
  for(const name of [WORKFLOW,DRIVER,TEST]){
    const entry=git('ls-tree','HEAD','--',name);
    need(/^100644 blob [a-f0-9]{40}\t/.test(entry)&&entry.split('\t').length===2&&entry.split('\t')[1]===name,'regular_source');
  }
  need(git('diff','--no-ext-diff','--no-textconv','--name-only','HEAD','--')==='','dirty_source');
  need(event?.ref===env.GITHUB_REF&&event.before==='0'.repeat(40)&&event.after===head&&event.created===true
    &&event.deleted===false&&event.forced===false&&event.repository?.id===1289722938
    &&event.repository?.full_name==='jeep-jim/AvtoCena'&&event.head_commit?.id===head,'new_branch_push');
  return {controllerSha:head,runtimeSha:RUNTIME,runtimeParent:RUNTIME_PARENT,runtimeTree:RUNTIME_TREE,
    runId:String(env.GITHUB_RUN_ID),attempt:1,runNumber:1,branch:BRANCH,scopeVerified:true};
}

export async function verifiedLocalInvocation({root=ROOT,env=process.env,args=process.argv.slice(2)}={}){
  // Reject arguments/environment before event-file or source reads, and before
  // creating a receipt, importing Playwright, launching Chrome or any HTTP call.
  verifyInvocationEnvironment(env,args);
  need(await fs.realpath(root)===await fs.realpath(env.GITHUB_WORKSPACE||''),'workspace');
  const git=(...args)=>{
    try{return execFileSync('git',['--no-optional-locks','--no-replace-objects','-c','core.fsmonitor=false',...args],
      {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:128*1024}).trim();}
    catch{throw Error('filter_live_git_unverified');}
  };
  need(git('rev-parse','--show-toplevel')===await fs.realpath(root),'workspace');
  let event;const file=await fs.open(env.GITHUB_EVENT_PATH,fileConstants.O_RDONLY|fileConstants.O_NOFOLLOW);
  try{
    const stat=await file.stat();need(stat.isFile()&&stat.size>0&&stat.size<=128*1024,'event_size');
    const bytes=Buffer.alloc(128*1024+1);const {bytesRead}=await file.read(bytes,0,bytes.length,0);
    need(bytesRead===stat.size,'event_size');event=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,bytesRead)));
  }finally{await file.close();}
  return verifyInvocation(env,git,event,args);
}

// Passive telemetry only. No writes to application DOM, history, focus, storage
// or network. Gaps are facts, never a new latency acceptance threshold.
export function installPanelObservation() {
  const selector='.ac-mobile-filter-sheet',ids=new WeakMap();let nextId=0,active=null,raf=0,closed=null,closedRaf=0;
  const visible=node=>{
    if(!node?.isConnected)return false;const rect=node.getBoundingClientRect(),style=getComputedStyle(node);
    return rect.width>0&&rect.height>0&&rect.bottom>0&&rect.top<innerHeight&&rect.right>0&&rect.left<innerWidth
      &&style.visibility!=='hidden'&&style.display!=='none'&&Number(style.opacity)!==0;
  };
  const sample=()=>{
    if(!active||active.truncated)return;
    if(active.samples>=2400){active.truncated=true;return;}active.samples++;
    const node=document.querySelector(selector);if(node&&!ids.has(node))ids.set(node,++nextId);
    const shown=visible(node),now=performance.now()-active.start;
    if(!shown&&active.gapStart===null)active.gapStart=now;
    if(shown&&active.gapStart!==null){if(active.gaps.length<64)active.gaps.push({fromMs:active.gapStart,toMs:now});else active.truncated=true;active.gapStart=null;}
    const id=node?ids.get(node):null;if(id!==null&&!active.nodeIds.includes(id)){if(active.nodeIds.length<64)active.nodeIds.push(id);else active.truncated=true;}
    active.lastVisible=shown;active.visibleSamples+=Number(shown);
  };
  const frame=()=>{if(!active)return;sample();if(!active.truncated)raf=requestAnimationFrame(frame);};
  const sampleClosed=()=>{
    if(!closed||closed.truncated)return;
    if(closed.samples>=2400){closed.truncated=true;return;}closed.samples++;
    const shown=visible(document.querySelector(selector));
    if(!shown&&closed.firstAbsentAtMs===null)closed.firstAbsentAtMs=performance.now()-closed.start;
    if(shown&&closed.firstAbsentAtMs!==null)closed.reopenedAfterAbsent=true;
    closed.lastVisible=shown;
  };
  const closedFrame=()=>{if(!closed)return;sampleClosed();if(!closed.truncated)closedRaf=requestAnimationFrame(closedFrame);};
  const observer=new MutationObserver(()=>{sample();sampleClosed();});observer.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['style','class','aria-busy']});
  window.__acFilterLiveObservation={documentToken:crypto.randomUUID(),start(label){
    if(active||!['brand','model'].includes(label))throw Error('filter_live_observer_stage');
    active={label,start:performance.now(),samples:0,visibleSamples:0,gaps:[],gapStart:null,nodeIds:[],lastVisible:false,truncated:false};sample();raf=requestAnimationFrame(frame);
  },finish(){
    if(!active)return null;sample();cancelAnimationFrame(raf);const elapsedMs=performance.now()-active.start;
    if(active.gapStart!==null){if(active.gaps.length<64)active.gaps.push({fromMs:active.gapStart,toMs:elapsedMs});else active.truncated=true;}
    const {start,gapStart,...value}=active;active=null;
    return {...value,elapsedMs,noGapObserved:value.gaps.length===0&&!value.truncated,
      metric:'outer_panel_viewport_geometry_and_visible_style',occlusionMeasured:false,
      observation:'MutationObserver plus animation-frame samples; not a proof about unsampled painted frames or visibility behind an intentional nested picker'};
  },beginClosed(label){
    if(closed||!['button','back'].includes(label))throw Error('filter_live_observer_stage');
    closed={label,start:performance.now(),samples:0,firstAbsentAtMs:null,reopenedAfterAbsent:false,lastVisible:true,truncated:false};
    sampleClosed();closedRaf=requestAnimationFrame(closedFrame);
  },finishClosed(){
    if(!closed)return null;sampleClosed();cancelAnimationFrame(closedRaf);
    const {start,...value}=closed;closed=null;return {...value,elapsedMs:performance.now()-start,
      observation:'Bounded passive observation through already in-flight data completion and two animation frames; no induced delay or extra navigation'};
  }};
}

export async function domSnapshot({mobile,stage,diagnostic=false}) {
  const form=document.querySelector(mobile?'.ac-mobile-filter-sheet':'.ac-catalog-filter-panel');
  const visible=node=>Boolean(node&&node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden');
  const input=name=>{
    const value=form?.querySelector('input[name="'+name+'"]')?.value??null;
    return value===''||value===({make:'BMW',model:'X3',market:'china'})[name]?value:null;
  };
  const cards=Array.from(document.querySelectorAll('.ac-catalog-results article.ac-catalog-card,.ac-catalog-results article.ac-catalog-list-row'));
  const required=stage===2?/\bBMW\s+X3\b/i:stage===1?/\bBMW\b/i:null;
  const titles=cards.map(card=>{
    const nodes=card.querySelectorAll(card.matches('.ac-catalog-list-row')?'.ac-list-identity > a > strong':'.ac-on-image > .line-clamp-2.font-black');
    const text=nodes.length===1?nodes[0].textContent||'':'';
    return {nodes:nodes.length,nonempty:text.trim().length>0,matches:nodes.length===1&&text.trim().length>0&&(!required||required.test(text))};
  });
  const countNode=document.querySelector('[data-catalog-loaded-count]');
  const count=Number(countNode?.getAttribute('data-catalog-loaded-count'));
  const h1=document.querySelector('.ac-catalog-heading h1');
  const expectedHeading=stage===2?'BMW X3 из Китая':stage===1?'BMW из Китая':'Авто из Китая под заказ';
  const city=form?.querySelector('button[aria-label^="Выбрать город."]')?.getAttribute('aria-label');
  const fixed=document.body.style.position==='fixed';
  const cardPaths=cards.map(card=>{
    const link=card.querySelector('a[href*="/cars/offer/"]');
    try{return link?new URL(link.getAttribute('href'),location.origin).pathname:null;}catch{return null;}
  });
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(cardPaths)));
  const cardOrderSha256=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
  return {documentToken:window.__acFilterLiveObservation?.documentToken||null,stage,
    formVisible:visible(form),sidebarVisible:visible(document.querySelector('.ac-catalog-sidebar')),
    mobilePanelCount:document.querySelectorAll('.ac-mobile-filter-sheet').length,
    busy:form?.getAttribute('aria-busy')==='true',make:input('make'),model:input('model'),market:input('market'),
    cityMatches:city==='Выбрать город. Сейчас: Новокузнецк',headingMatches:h1?.textContent?.trim()===expectedHeading,
    cards:cards.length,loadedCount:Number.isSafeInteger(count)?count:null,cardOrderSha256,
    cardLinksPresent:cardPaths.length>0&&cardPaths.every(value=>typeof value==='string'),
    cardTitlesMatch:cards.length>0&&titles.every(title=>title.matches),
    ...(diagnostic?{titleCounts:{unique:titles.filter(title=>title.nodes===1).length,missing:titles.filter(title=>title.nodes===0).length,
      duplicate:titles.filter(title=>title.nodes>1).length,empty:titles.filter(title=>title.nodes===1&&!title.nonempty).length,
      matching:titles.filter(title=>title.matches).length}}:{}),
    retained:Boolean(document.querySelector('[data-catalog-retained="true"]')),
    unavailable:Boolean(document.querySelector('[data-supplier-unavailable],.ac-unavailable-page')),
    bodyFixed:fixed,effectiveScrollY:fixed?Math.max(0,-parseFloat(document.body.style.top)||0):window.scrollY,
    windowScrollY:window.scrollY,headerBottom:document.querySelector('.ac-public-header')?.getBoundingClientRect().bottom??null,
    sidebarScrollTop:document.querySelector('.ac-catalog-sidebar')?.scrollTop??null,
    viewportWidth:innerWidth,viewportHeight:innerHeight};
}

export function checkedSettledSnapshot(row,{mobile,stage,documentToken}) {
  need(object(row)&&row.documentToken===documentToken&&row.stage===stage&&row.formVisible&&!row.busy
    &&row.market==='china'&&row.make===(stage>=1?MAKE:'')&&row.model===(stage===2?MODEL:'')&&row.cityMatches
    &&row.headingMatches&&row.cards>0&&row.cards===row.loadedCount&&row.cardTitlesMatch&&!row.retained&&!row.unavailable,'settled_result');
  need(row.cardLinksPresent&&/^[a-f0-9]{64}$/.test(row.cardOrderSha256),'result_links');
  need(mobile?row.mobilePanelCount===1&&row.bodyFixed:row.sidebarVisible&&!row.bodyFixed,'panel_state');
  const {documentToken:_privateObservationToken,...safe}=row;
  return {...safe,sameDocument:true};
}

export function closedWindowEvidence(observation,atClose,after){
  const lateCompletionObserved=after.completedDataResponses>atClose.completedDataResponses;
  const lateRscCompletionObserved=after.completedRscResponses>atClose.completedRscResponses;
  const observationComplete=object(observation)&&observation.truncated===false
    &&Number.isSafeInteger(observation.samples)&&observation.samples>0
    &&Number.isFinite(observation.elapsedMs)&&observation.elapsedMs>=0
    &&Number.isFinite(observation.firstAbsentAtMs)&&observation.firstAbsentAtMs>=0
    &&observation.firstAbsentAtMs<=observation.elapsedMs
    &&typeof observation.lastVisible==='boolean'&&typeof observation.reopenedAfterAbsent==='boolean';
  return {atClose,lateCompletionObserved,lateRscCompletionObserved,observationComplete:Boolean(observationComplete),
    closeDuringPendingRscCovered:Boolean(observationComplete&&!observation.lastVisible&&!observation.reopenedAfterAbsent
      &&atClose.pendingRscRequests>0&&lateRscCompletionObserved),
    coverage:'Only an untruncated completed passive window can support pending-RSC close coverage. No delayed response or additional selection is induced.'};
}

async function observeCase(browser,width,output,report) {
  const mobile=width===390,entry={width,height:900,startedAtUtc:iso(),passed:false,steps:[],visibility:[],closedObservations:[],
    selectionPreconditionFailed:false,pageErrors:[],rsc:[],redirects:[],apiResponses:[],screenshots:[],network:createFenceState()};report.cases.push(entry);
  const state=entry.network;const context=await browser.newContext({viewport:{width,height:900},isMobile:mobile,hasTouch:mobile,
    locale:'ru-RU',timezoneId:'Asia/Krasnoyarsk',serviceWorkers:'block',acceptDownloads:false});
  need((await context.cookies()).length===0,'anonymous_context');entry.initialCookies=0;
  const page=await context.newPage();page.setDefaultTimeout(LIMITS.actionMs);page.setDefaultNavigationTimeout(LIMITS.actionMs);
  let cdp,stage='setup',caseTimer,token=null;const responseTasks=new Set();
  const good=()=>{need(!state.failure,'network_scope');need(entry.pageErrors.length===0,'page_error');};
  const capture=async name=>{const filename=`${width}-${name}.png`;await page.screenshot({path:path.join(output,filename),fullPage:false,timeout:5000});entry.screenshots.push(filename);};
  try{
    caseTimer=setTimeout(()=>{state.failure??='filter_live_case_deadline';void context.close();},LIMITS.caseMs);
    await page.addInitScript(installPanelObservation);
    cdp=await context.newCDPSession(page);await cdp.send('Network.enable');
    cdp.on('Network.loadingFinished',event=>finishObservedRequest(state,event.requestId,true));
    cdp.on('Network.loadingFailed',event=>finishObservedRequest(state,event.requestId,false));
    cdp.on('Network.dataReceived',event=>{state.decodedBytes+=event.dataLength||0;if(state.decodedBytes>LIMITS.decodedBytes){state.failure??='filter_live_byte_budget';void context.close();}});
    cdp.on('Fetch.requestPaused',event=>{void handlePausedRequest(event,state,(method,args)=>cdp.send(method,args)).catch(()=>{state.failure??='filter_live_interception';void context.close();});});
    await cdp.send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
    page.on('pageerror',error=>{if(entry.pageErrors.length<8)entry.pageErrors.push({name:BUILTIN_ERROR_NAMES.has(error.name)?error.name:null,messageSha256:sha(error.message)});});
    context.on('page',extra=>{if(extra!==page){state.failure??='filter_live_unexpected_page';void extra.close();}});
    page.on('worker',()=>{state.failure??='filter_live_unexpected_worker';void context.close();});
    page.on('response',response=>{
      const request=response.request(),typeMap={document:'Document',fetch:'Fetch',xhr:'XHR',script:'Script',stylesheet:'Stylesheet',font:'Font',image:'Image',manifest:'Manifest',other:'Other'};
      const verdict=classifyRequest({url:response.url(),method:request.method(),resourceType:typeMap[request.resourceType()],headers:request.headers()},state.maxStage);
      if(!verdict.allow)return;
      const task=(async()=>{
        const type=await response.headerValue('content-type');
        if(verdict.scope==='catalog'){
          const observed=checkedCatalogResponse({url:response.url(),status:response.status(),contentType:type,
            location:await response.headerValue('location'),rsc:verdict.rsc,document:request.resourceType()==='document',maxStage:state.maxStage});
          if(observed.kind==='canonical_redirect'){if(entry.redirects.length<12)entry.redirects.push(observed);return;}
          const error=await response.finished();need(!error,'catalog_response');
          if(observed.kind==='rsc'&&entry.rsc.length<12)entry.rsc.push({...observed,finishedAtUtc:iso()});
        }else if(verdict.scope==='api'||verdict.kind==='model-directory'){
          need(response.status()===200&&/^application\/json(?:\s*;|$)/i.test(type||''),'api_response');
          need(!await response.finished(),'api_response');
          if(entry.apiResponses.length<16)entry.apiResponses.push({kind:verdict.kind,status:200,contentType:'application/json'});
        }else if(['script','stylesheet','font'].includes(request.resourceType()))need([200,304].includes(response.status()),'static_response');
      })().catch(error=>{state.failure??=/^filter_live_[a-z_]+$/.test(error?.message||'')?error.message:'filter_live_response_failed';});
      responseTasks.add(task);task.finally(()=>responseTasks.delete(task));
    });
    stage='initial_navigation';const response=await page.goto(catalogTarget(0),{waitUntil:'domcontentloaded'});need(response?.status()===200,'document_status');
    entry.documentStatus=response.status();
    token=await page.evaluate(()=>window.__acFilterLiveObservation?.documentToken);need(typeof token==='string','document_token');
    const form=()=>page.locator(mobile?'.ac-mobile-filter-sheet':'.ac-catalog-filter-panel');
    const drainData=async()=>{
      while(state.pendingDataRequests||responseTasks.size){
        good();await Promise.all([...responseTasks]);
        if(state.pendingDataRequests)await page.waitForTimeout(25);
      }
    };
    const settle=async selectionStage=>{
      await page.waitForURL(url=>url.origin===ORIGIN&&url.pathname===canonicalPath(selectionStage)&&catalogStage(url.href)===selectionStage);
      await page.waitForFunction(({mobile,make,model,heading})=>{
        const f=document.querySelector(mobile?'.ac-mobile-filter-sheet':'.ac-catalog-filter-panel');
        const cards=Array.from(document.querySelectorAll('.ac-catalog-results article.ac-catalog-card,.ac-catalog-results article.ac-catalog-list-row'));
        const count=Number(document.querySelector('[data-catalog-loaded-count]')?.getAttribute('data-catalog-loaded-count'));
        return f&&f.getClientRects().length&&f.getAttribute('aria-busy')!=='true'
          &&f.querySelector('input[name="make"]')?.value===make&&f.querySelector('input[name="model"]')?.value===model
          &&document.querySelector('.ac-catalog-heading h1')?.textContent?.trim()===heading
          &&count>0&&cards.length===count&&!document.querySelector('[data-catalog-retained="true"]')
          &&cards.every(card=>{
            const titles=card.querySelectorAll(card.matches('.ac-catalog-list-row')?'.ac-list-identity > a > strong':'.ac-on-image > .line-clamp-2.font-black');
            const text=titles.length===1?titles[0].textContent||'':'';
            return titles.length===1&&text.trim().length>0&&(!make||new RegExp('\\b'+make+(model?'\\s+'+model:'')+'\\b','i').test(text));
          });
      },{mobile,make:selectionStage>=1?MAKE:'',model:selectionStage===2?MODEL:'',heading:selectionStage===2?'BMW X3 из Китая':selectionStage===1?'BMW из Китая':'Авто из Китая под заказ'});
      await Promise.all([...responseTasks]);good();
      const snapshot=checkedSettledSnapshot(await page.evaluate(domSnapshot,{mobile,stage:selectionStage}),{mobile,stage:selectionStage,documentToken:token});
      if(selectionStage>0)need(entry.rsc.some(value=>value.stage===selectionStage),'real_rsc_missing');
      entry.steps.push({name:'settled-'+selectionStage,snapshot});return snapshot;
    };
    stage='open_panel';
    await page.waitForFunction(()=>{
      const button=document.querySelector('button[aria-label="Открыть фильтры"]');return Boolean(button)&&!button.disabled;
    });
    if(mobile){
      await page.getByRole('button',{name:'Открыть фильтры',exact:true}).waitFor({state:'visible'});
      await page.mouse.move(2,890);await page.mouse.wheel(0,900);
      await page.waitForFunction(()=>window.scrollY>100&&Boolean(document.querySelector('.ac-catalog-sticky button[aria-label="Открыть фильтры каталога"]')?.getClientRects().length));
      entry.openingScroll={requestedWheelDeltaY:900,actualScrollY:await page.evaluate(()=>scrollY)};
      await page.getByRole('button',{name:'Открыть фильтры каталога',exact:true}).click();
    }
    await settle(0);
    stage='brand_precondition';await form().getByRole('button',{name:'Выбрать марки автомобилей',exact:true}).click();
    await form().getByPlaceholder('Найти марку',{exact:true}).fill(MAKE);
    const brand=form().locator('button[data-facet-value="BMW"]');await brand.waitFor({state:'visible'});need(await brand.count()===1,'brand_precondition');
    stage='brand_change';state.maxStage=1;if(mobile)await page.evaluate(()=>window.__acFilterLiveObservation.start('brand'));
    await brand.click();await settle(1);if(mobile)entry.visibility.push(await page.evaluate(()=>window.__acFilterLiveObservation.finish()));
    stage='model_precondition';const modelInput=form().getByRole('searchbox',{name:'Модель автомобиля',exact:true});await modelInput.click();
    if(mobile)await page.getByRole('searchbox',{name:'Поиск модели',exact:true}).fill(MODEL);else await modelInput.fill(MODEL);
    const option=page.locator('button[data-model-make="BMW"][data-model-value="X3"]');await option.waitFor({state:'visible'});need(await option.count()===1,'model_precondition');
    stage='model_change';state.maxStage=2;if(mobile)await page.evaluate(()=>window.__acFilterLiveObservation.start('model'));
    await option.click();await settle(2);if(mobile)entry.visibility.push(await page.evaluate(()=>window.__acFilterLiveObservation.finish()));
    const closeModel=page.getByRole('button',{name:'Закрыть список моделей',exact:true});if(await closeModel.isVisible())await closeModel.click();
    await settle(2);await capture('selected');
    if(mobile){
      const closeAndCheck=async kind=>{
        const before=await page.evaluate(domSnapshot,{mobile,stage:2});need(before.bodyFixed,'close_precondition');
        const url=page.url();
        const atClose={pendingDataRequests:state.pendingDataRequests,pendingRscRequests:state.pendingRscRequests,
          completedDataResponses:state.completedDataResponses,completedRscResponses:state.completedRscResponses};
        await page.evaluate(kind=>window.__acFilterLiveObservation.beginClosed(kind),kind);
        if(kind==='button')await form().getByRole('button',{name:'Свернуть фильтры',exact:true}).click();else await page.goBack({waitUntil:'domcontentloaded'});
        await page.locator('.ac-mobile-filter-sheet').waitFor({state:'detached'});
        await page.waitForFunction(y=>document.body.style.position!=='fixed'&&Math.abs(scrollY-y)<3,before.effectiveScrollY);
        await drainData();
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        const closed=await page.evaluate(()=>window.__acFilterLiveObservation.finishClosed());
        const evidence=closedWindowEvidence(closed,atClose,state);
        const {lateCompletionObserved,lateRscCompletionObserved}=evidence;
        entry.closedObservations.push({...closed,...evidence});
        need(closed&&closed.firstAbsentAtMs!==null&&!closed.lastVisible&&!closed.reopenedAfterAbsent,'explicit_close_reopened');
        need(await page.locator('.ac-mobile-filter-sheet').count()===0,'explicit_close_reopened');
        need(page.url()===url,'close_changed_query');
        const after=await page.evaluate(domSnapshot,{mobile:false,stage:2});
        need(after.documentToken===token&&after.make===MAKE&&after.model===MODEL&&after.cityMatches&&after.headingMatches
          &&after.cards>0&&after.cards===after.loadedCount&&after.cardTitlesMatch&&!after.retained&&!after.unavailable
          &&after.cardOrderSha256===before.cardOrderSha256,'closed_values');
        const delta=Math.abs(after.windowScrollY-before.effectiveScrollY);need(delta<3,'close_scroll');
        entry.steps.push({name:'explicit-close-'+kind,expectedScrollY:before.effectiveScrollY,actualScrollY:after.windowScrollY,
          absoluteDelta:delta,valuesPreserved:true,resultsOrderPreserved:true,lateCompletionObserved,lateRscCompletionObserved});
      };
      stage='manual_close';await closeAndCheck('button');
      stage='reopen';await page.getByRole('button',{name:'Открыть фильтры каталога',exact:true}).click();await settle(2);
      stage='browser_back';await closeAndCheck('back');
    }else{
      stage='desktop_disclosure';const fuel=form().getByRole('button',{name:'Топливо',exact:true});
      await fuel.click();await form().getByRole('group',{name:'Тип топлива',exact:true}).waitFor({state:'visible'});
      await fuel.click();await form().getByRole('group',{name:'Тип топлива',exact:true}).waitFor({state:'detached'});
      await settle(2);entry.steps.push({name:'desktop-manual-dropdown-close',sidebarVisible:true,filterValuesPreserved:true});
    }
    await capture('finished');await Promise.all([...responseTasks]);good();
    need(state.sentMethods.GET+state.sentMethods.HEAD===state.sent,'read_only_methods');
    entry.passed=true;
  }catch(error){
    entry.error={stage,code:/^filter_live_[a-z_]+$/.test(error?.message||'')?error.message:'filter_live_ui_or_availability',timeout:error?.name==='TimeoutError'};
    entry.selectionPreconditionFailed=['brand_precondition','model_precondition'].includes(stage);
    try{const active=await page.evaluate(()=>window.__acFilterLiveObservation?.finish());if(active)entry.visibility.push(active);}catch{}
    try{const closed=await page.evaluate(()=>window.__acFilterLiveObservation?.finishClosed());if(closed)entry.closedObservations.push(closed);}catch{}
    entry.failureSnapshot=await collectFailureSnapshot(page,{mobile,stage:state.maxStage,documentToken:token,state,entry});
    try{await capture('failure');}catch{}
  }finally{clearTimeout(caseTimer);entry.finishedAtUtc=iso();await context.close().catch(()=>{});}
  return entry;
}

export const RUNTIME_SOURCE_PATHS=Object.freeze(['apps/web/app/(public)/layout.tsx',
  'apps/web/app/(public)/cars/layout.tsx','apps/web/app/(public)/cars/loading.tsx',
  'apps/web/components/catalog/CatalogFilterDisclosure.tsx','apps/web/components/catalog/CatalogFilters.tsx',
  'apps/web/components/catalog/CatalogCard.tsx',
  'apps/web/components/layout/OverlayBackHistory.tsx','tests/browser/catalog-filter-persistence-fixture.tsx',
  'tests/browser/catalog-filter-persistence.mjs','tests/browser/dealer-selection.mjs']);

export async function observeSequence({report,output,signal,fetcher=globalThis.fetch,launchBrowser,observer=observeCase}){
  let browser;
  const aborted=()=>{if(browser)void browser.close().catch(()=>{});};
  signal.addEventListener('abort',aborted,{once:true});
  try{
    for(const width of [390,1440]){
      need(!signal.aborted,'total_deadline');
      report.phase='health_before_'+width;
      report.health.push(await readHealth('before-'+width,{fetcher,signal}));
      // A different/not-yet-installed runtime stops here, before any catalog
      // navigation. There is no fallback runtime, second health poll or retry.
      if(!browser)browser=await bounded(Promise.resolve(launchBrowser()).then(value=>{
        if(signal.aborted)void value.close().catch(()=>{});return value;
      }),signal,'total_deadline');
      report.phase='case_'+width;
      const result=await bounded(observer(browser,width,output,report),signal,'total_deadline');
      report.phase='health_after_'+width;
      report.health.push(await readHealth('after-'+width,{fetcher,signal}));
      need(result.passed,'case_failed');
    }
  }finally{signal.removeEventListener('abort',aborted);if(browser)await browser.close().catch(()=>{});}
}

export function summarizeVisibility(cases){
  const findings=[];
  for(const entry of cases)for(const observation of entry.visibility||[]){
    if(observation.gaps?.length) findings.push({width:entry.width,selection:observation.label,kind:'observed_outer_panel_dom_gap',
      gaps:observation.gaps,nodeCount:observation.nodeIds?.length??0,
      implication:'The panel was absent/hidden in observed samples before settling. Preserve this remaining UX issue even if open state recovered.'});
    if(observation.truncated)findings.push({width:entry.width,selection:observation.label,kind:'visibility_observation_truncated'});
  }
  const mobile=cases.find(row=>row.width===390);
  for(const observation of mobile?.closedObservations||[]){
    if(observation.observationComplete!==true)findings.push({width:390,close:observation.label,
      kind:'closed_window_coverage_incomplete',truncated:observation.truncated===true});
  }
  if(mobile?.passed===true)for(const label of ['button','back']){
    if(!mobile.closedObservations?.some(row=>row.label===label))findings.push({width:390,close:label,kind:'closed_window_coverage_incomplete',missing:true});
  }
  const covered=mobile?.passed===true&&mobile.visibility?.length===2
    &&['brand','model'].every(label=>mobile.visibility.some(row=>row.label===label&&row.samples>0&&!row.truncated));
  return {continuousVisibilityProven:false,findings,
    requirementStatus:findings.some(row=>row.kind==='observed_outer_panel_dom_gap')?'followup_needed_observed_panel_gap'
      :!covered||findings.length?'coverage_incomplete':'no_gap_observed_with_sampling_limits'};
}

async function checkedTooling(env){
  need(path.isAbsolute(env.RUNNER_TEMP||'')&&path.isAbsolute(env.PLAYWRIGHT_MODULE||'')&&path.isAbsolute(env.CHROME_BIN||''),'browser_tooling');
  const module=path.join(env.RUNNER_TEMP,'filter-live-browser/node_modules/playwright/index.mjs');
  need(env.PLAYWRIGHT_MODULE===module&&await fs.realpath(module)===module,'browser_tooling');
  need(await fs.realpath('/usr/bin/google-chrome')===env.CHROME_BIN&&(await fs.stat(env.CHROME_BIN)).isFile(),'browser_tooling');
  const version=JSON.parse(await fs.readFile(path.join(path.dirname(module),'package.json'),'utf8')).version;
  need(version==='1.55.0','playwright_version');
  const chrome=execFileSync(env.CHROME_BIN,['--version'],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:10000,maxBuffer:1024}).trim();
  need(/^Google Chrome [0-9.]{1,40}$/.test(chrome),'chrome_version');
  return {node:process.version,playwright:version,chrome};
}

export async function main({root=ROOT,env=process.env,args=process.argv.slice(2),fetcher=globalThis.fetch}={}) {
  const binding=await verifiedLocalInvocation({root,env,args});
  if(args[0]==='--verify')return {version:1,verified:true,...binding};
  const output=path.join(root,'artifacts/catalog-filter-title-check');await fs.mkdir(output,{recursive:true});
  const receipt=await fs.open(path.join(output,'results.json'),'wx',0o600);
  const report={version:1,kind:'catalog-filter-title-check-v1',startedAtUtc:iso(),finishedAtUtc:null,passed:false,
    binding,scenario:{market:'china',make:MAKE,model:MODEL,city:CITY,widths:[390,1440],height:900,
      fixedSelections:2,preconditions:'BMW and X3 must be available in the ordinary controls and return nonempty matching results. No alternative selection or retry.'},
    limits:{...LIMITS,requestAndDecodedByteBudgetsApplyPerCase:true,maxAllowedSiteRequestsIncludingHealth:2*LIMITS.requests+4,
      decodedByteBudgetThresholdIncludingHealth:2*LIMITS.decodedBytes+4*LIMITS.healthBytes,
      decodedBytesPolicy:'Abort on first observed threshold excess; a Network.dataReceived chunk can overshoot. Actual decodedBytes are retained.'},health:[],cases:[],sourceHashes:{},responseSubstitution:false,driverRetries:0,
    directSupplierApiRequests:0,productionMutationRequestsSent:0,authenticatedSessions:0,
    diagnostic:{kind:'blocked_request_scope_only',maxFirstBlockedSamplesPerCase:BLOCKED_DIAGNOSTIC_LIMIT,
      firstFailureRetainedSeparately:true,rawUrlsOrQueryValuesRecorded:false,
      allowedNetworkSetUnchangedExceptBuiltModelDirectory:true,expectedAuxiliaryGetRequestsRemainBlocked:true},
    limitations:['This is a one-time public China UI observation, not a release gate or a Japan/provider check.',
      'Photo/proxy and external image requests are blocked. Card DOM remains unchanged; this does not verify photo delivery.',
      'Anonymous auth bootstrap GETs are blocked; no account or authentication flow is exercised.',
       'Optional rates, Autobot and saved-preview GETs are blocked; this does not verify live FX, chat or saved-preview behavior.',
      'Unchosen Next/browser prefetches are blocked; no third catalog or card is visited.',
      '390px Chromium is mobile viewport emulation, not proof about a real iOS browser or virtual keyboard.',
      'Visibility sampling reports observed gaps. A missing sample or a truncated observation never proves continuous visibility.',
      'Any observed outer-panel gap is a remaining UX finding, independent of successful settled checkpoints.',
      'Close during pending completion is only covered if an actual in-flight RSC completes in that observed close window. No delay or third selection is induced.',
      'The separate exact offline fixture covers close during a replacement gap; it does not substitute for a live Next/RSC observation.']};
  let timer;const deadline=new AbortController();report.phase='source_binding';
  try{
    for(const name of [WORKFLOW,DRIVER,TEST,...RUNTIME_SOURCE_PATHS]){
      const bytes=await fs.readFile(path.join(root,name));report.sourceHashes[name]=sha(bytes);
      if(![WORKFLOW,DRIVER,TEST].includes(name))need(bytes.equals(execFileSync('git',['--no-replace-objects','show',RUNTIME+':'+name],
        {cwd:root,stdio:['ignore','pipe','pipe'],maxBuffer:2*1024*1024})),'runtime_source');
    }
    report.tooling=await checkedTooling(env);
    timer=setTimeout(()=>{report.error={stage:report.phase,code:'filter_live_total_deadline'};deadline.abort();},LIMITS.totalMs);
    await observeSequence({report,output,signal:deadline.signal,fetcher,launchBrowser:async()=>{
      const {chromium}=await import(env.PLAYWRIGHT_MODULE);
      return chromium.launch({headless:true,executablePath:env.CHROME_BIN,args:['--no-sandbox']});
    }});
    need(!report.error&&report.cases.length===2&&report.cases.every(row=>row.passed)&&report.health.length===4,'complete');
    report.passed=true;
  }catch(error){report.error??={stage:report.phase,code:/^filter_live_[a-z_]+$/.test(error?.message||'')?error.message:'filter_live_operation_failed'};}
  finally{
    clearTimeout(timer);deadline.abort();report.finishedAtUtc=iso();
    report.functionalPassed=report.passed;report.visibilityAssessment=summarizeVisibility(report.cases);
    report.passedMeaning='All two-case functional checkpoints completed; observed DOM gaps remain separate UX findings and are not continuous-visibility acceptance.';
    const raw=JSON.stringify(report,null,2)+'\n';need(Buffer.byteLength(raw)<=LIMITS.reportBytes,'report_bytes');
    try{await receipt.writeFile(raw);}finally{await receipt.close();}
  }
  return report;
}

export function failurePredicateSnapshot(row,{mobile,stage,documentToken,queryMatches,realRscSeen,networkFailureClear,pageErrorsClear}) {
  need(object(row)&&[0,1,2].includes(stage),'failure_snapshot_shape');
  const count=value=>Number.isSafeInteger(value)&&value>=0&&value<=1_000_000?value:null;
  const counts={cards:count(row.cards),loadedCount:count(row.loadedCount),mobilePanelCount:count(row.mobilePanelCount),
    titlesUnique:count(row.titleCounts?.unique),titlesMissing:count(row.titleCounts?.missing),titlesDuplicate:count(row.titleCounts?.duplicate),
    titlesEmpty:count(row.titleCounts?.empty),titlesMatching:count(row.titleCounts?.matching)};
  const predicates={queryMatches:queryMatches===true,sameDocument:typeof documentToken==='string'?row.documentToken===documentToken:null,
    formVisible:row.formVisible===true,notBusy:row.busy===false,marketMatches:row.market==='china',
    makeMatches:row.make===(stage>=1?MAKE:''),modelMatches:row.model===(stage===2?MODEL:''),
    cityMatches:row.cityMatches===true,headingMatches:row.headingMatches===true,cardsPresent:row.cards>0,
    loadedCountMatches:row.cards>0&&row.cards===row.loadedCount,cardLinksPresent:row.cardLinksPresent===true,
    cardTitlesMatch:row.cardTitlesMatch===true,notRetained:row.retained===false,notUnavailable:row.unavailable===false,
    panelStateMatches:mobile?row.mobilePanelCount===1&&row.bodyFixed===true:row.sidebarVisible===true&&row.bodyFixed===false,
    realRscSeen:realRscSeen===true,networkFailureClear:networkFailureClear===true,pageErrorsClear:pageErrorsClear===true,
    countsWithinBounds:Object.values(counts).every(value=>value!==null)};
  return {version:1,available:true,selectionStage:stage,predicates,counts,
    failedPredicates:Object.entries(predicates).filter(([,value])=>value===false).map(([name])=>name)};
}

export async function collectFailureSnapshot(page,{mobile,stage,documentToken,state,entry}) {
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),1000);
  try{
    const row=await bounded(page.evaluate(domSnapshot,{mobile,stage,diagnostic:true}),controller.signal,'failure_snapshot_timeout');
    const url=new URL(page.url());
    return failurePredicateSnapshot(row,{mobile,stage,documentToken,
      queryMatches:url.origin===ORIGIN&&url.pathname===canonicalPath(stage)&&catalogStage(url.href)===stage,
      realRscSeen:stage===0||entry.rsc.some(value=>value.stage===stage),networkFailureClear:state.failure===null,
      pageErrorsClear:entry.pageErrors.length===0});
  }catch{return {version:1,available:false,selectionStage:stage,reason:controller.signal.aborted?'timeout':'unavailable'};}
  finally{clearTimeout(timer);}
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{const report=await main();console.log(JSON.stringify(report.verified?report:{kind:report.kind,functionalPassed:report.functionalPassed,
    cases:report.cases.length,runtimeSha:RUNTIME,visibility:report.visibilityAssessment.requirementStatus}));if(!report.verified&&!report.passed)process.exitCode=1;}
  catch{console.error('filter_live_preflight_failed');process.exitCode=1;}
}

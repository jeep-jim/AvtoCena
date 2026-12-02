// A distinct read-only capture after release93. Four fixed saved objects; never a supplier request.
import {createHash,createHmac} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {sanitizeFailure,sanitizeAggregate} from './japan-chassis-saved-audit-20261202.mjs';

export const BASE_SHA='f108686ed5884e7d5687c5531d4c80d383e43761';
export const HELPER_SHA='a90d1322911e47f2621dc20e717bc2515a616e4547cef0ab612beb9c2129dbeb';
export const EXPECTED_SQL_SHA='8bee111dc492490aed2b0b41236341d28e8eefc5a9c6230b41cac365ebea0996';
export const EXPECTED_CACHE_SHA='032f6a7022a8bde712823c20435f5df3e2fb5077f27161119b1e3eece9f25b0a';
export const WINDOW=Object.freeze({from:'2026-12-02T13:18:34.710Z',to:'2026-12-02T13:18:36.679Z'});
export const PATHS=Object.freeze(['.github/workflows/japan-chassis-release93-saved-failure-20261202.yml',
 'scripts/catalog-next/japan-chassis-release93-saved-failure-20261202.mjs',
 'tests/catalog-next-japan-chassis-release93-saved-failure.test.mjs']);
export const LIMIT=Object.freeze({requests:4,concurrency:2,objectBytes:262144,totalBytes:1048576,totalMs:20000,requestMs:5000,outputBytes:16384});
const ENDPOINT='https://s3.regru.cloud',BUCKET='avtocena-staging-8120751',PREFIX='migration-staging/full-20261011/',REGION='us-east-1';
export const OBJECTS=Object.freeze([
 {slot:'last-chassis-failure',type:'failure',key:PREFIX+'integrations/ajes/catalog-failure-pages/stats-chassis.json'},
 {slot:'last-stats-failure',type:'failure',key:PREFIX+'integrations/ajes/catalog-failure-stats.json'},
 {slot:'last-chassis-aggregate',type:'aggregate',key:PREFIX+'catalog/partner-cache/ajes/evidence/chassis-last.json'},
 {slot:'fit-cache-slot-0',type:'cache',key:PREFIX+'catalog/partner-cache/ajes/queries/directories/chassis-0.json'},
].map(Object.freeze));
const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const hash=value=>createHash('sha256').update(value).digest('hex');
const hmac=(key,value)=>createHmac('sha256',key).update(value).digest();
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const int=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
class CaptureError extends Error{constructor(code,status=null){super(code);this.code=code;this.status=status;}}
const need=(value,code)=>{if(!value)throw new CaptureError(code);};
function iso(value){
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value))return null;
 const at=Date.parse(value);return Number.isFinite(at)&&new Date(at).toISOString()===value.replace(/(?<!\.\d{3})Z$/,'.000Z')?new Date(at).toISOString():null;
}
const inWindow=value=>iso(value)!==null&&Date.parse(value)>=Date.parse(WINDOW.from)&&Date.parse(value)<=Date.parse(WINDOW.to);
export function verifyInvocation({env=process.env,root=ROOT,git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:65536,timeout:5000}).trim(),
 readHelper=()=>readFileSync(new URL('./japan-chassis-saved-audit-20261202.mjs',import.meta.url))}={}){
 need(env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY==='jeep-jim/AvtoCena'&&env.GITHUB_REPOSITORY_ID==='1289722938'
  &&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB==='inspect'
  &&env.GITHUB_WORKFLOW_REF==='jeep-jim/AvtoCena/'+PATHS[0]+'@refs/heads/main'
  &&/^[1-9]\d{0,19}$/.test(env.GITHUB_RUN_ID??'')&&/^[a-f0-9]{40}$/.test(env.GITHUB_SHA??''),'invocation_rejected');
 need(git(['rev-parse','HEAD'])===env.GITHUB_SHA,'source_head_mismatch');
 need(git(['show','-s','--format=%P',env.GITHUB_SHA])===BASE_SHA,'source_parent_mismatch');
 need(git(['diff','--name-only','HEAD','--'])==='','source_worktree_mismatch');
 const delta=git(['diff-tree','--no-commit-id','--name-status','--no-renames','-r',BASE_SHA,env.GITHUB_SHA]);
 need(delta.split('\n').sort().join('\n')===PATHS.map(name=>'A\t'+name).sort().join('\n'),'source_delta_mismatch');
 need(hash(readHelper())===HELPER_SHA,'frozen_sanitizer_mismatch');
 return {sourceSha:env.GITHUB_SHA,sourceParent:BASE_SHA,runId:env.GITHUB_RUN_ID,attempt:1};
}
export function sanitize(object,value){
 if(object.type==='failure'){
  need(plain(value)&&value.table==='stats'&&['list','detail','count','makes','models','colors','census','chassis'].includes(value.kind),'failure_scope_invalid');
  if(object.slot==='last-chassis-failure')need(value.kind==='chassis','failure_scope_invalid');
  // Reuse the frozen positive projection; retain the actual kind for the general stats slot.
  const safe=sanitizeFailure({...value,kind:'chassis'});
  return {...safe,kind:value.kind,inIncidentWindow:inWindow(value.startedAt)&&inWindow(value.finishedAt),
   matchesExpectedFitQuery:safe.sqlSha256===EXPECTED_SQL_SHA,
   responseValidationPhase:safe.responseValidation?.phase??null};
 }
 if(object.type==='aggregate')return {...sanitizeAggregate(value),inIncidentWindow:inWindow(value?.observedAt)};
 need(plain(value)&&typeof value.hash==='string'&&/^[a-f0-9]{64}$/.test(value.hash)&&plain(value.value),'cache_shape_invalid');
 const row=value.value;
 return {querySha256:value.hash,matchesExpectedFitCache:value.hash===EXPECTED_CACHE_SHA,observedAt:iso(row.observedAt),
  inIncidentWindow:inWindow(row.observedAt),page:int(row.page,1,1000000)?row.page:null,pageSize:int(row.pageSize,1,500)?row.pageSize:null,
  received:int(row.received,0,500)?row.received:null,storedCodeGroups:Array.isArray(row.chassis)&&row.chassis.length<=500?row.chassis.length:null,
  rejected:int(row.rejected,0,500)?row.rejected:null,stale:typeof row.stale==='boolean'?row.stale:null,partial:typeof row.partial==='boolean'?row.partial:null,
  selectionAttribution:'hash_comparison_only',rawCodesExported:false};
}
export function requestUrl(object){
 need(plain(object)&&Object.keys(object).length===3&&OBJECTS.some(row=>row.slot===object.slot&&row.type===object.type&&row.key===object.key),'request_scope');
 const url=new URL(ENDPOINT+'/'+BUCKET+'/'+object.key);
 need(url.origin===ENDPOINT&&url.pathname==='/'+BUCKET+'/'+object.key&&!url.search&&!url.hash&&!url.username&&!url.password,'request_scope');return url;
}
function abortable(promise,signal){return new Promise((resolve,reject)=>{
 const stop=()=>reject(new CaptureError('deadline'));if(signal.aborted)return stop();signal.addEventListener('abort',stop,{once:true});
 Promise.resolve(promise).then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop));
});}
export async function diagnose({env=process.env,fetcher=globalThis.fetch,now=Date.now}={}){
 const report={version:1,kind:'japan-chassis-release93-saved-failure-v1',status:'diagnostic_failed',startedAt:new Date(now()).toISOString(),finishedAt:null,
  observerWindow:WINDOW,expectedFitSqlSha256:EXPECTED_SQL_SHA,expectedFitCacheSha256:EXPECTED_CACHE_SHA,
  expectedQueryDerivation:'offline_c07_ajesQuery_stats_HONDA_FIT_with_FIT_family_then_ajesSourceCacheSql',
  failedCandidateRuntimeSha:'c07ba29700736c43514b655d79581a0603f85c0a',limits:LIMIT,
  attribution:'saved_time_and_query_hash_only_not_visitor_identity',requests:0,acceptedResponseBytes:0,peakConcurrency:0,
  supplierRequests:0,publicRequests:0,writes:0,objectListings:0,versionReads:0,detailReads:0,records:[],readErrors:[]};
 const deadline=now()+LIMIT.totalMs,globalController=new AbortController(),globalTimer=setTimeout(()=>globalController.abort(),LIMIT.totalMs);let active=0;
 async function read(object){
  let response,reader,controller,timer,signal,phase='transport';
  try{
   need(now()<deadline&&!globalController.signal.aborted,'deadline');need(report.requests<LIMIT.requests&&active<LIMIT.concurrency,'request_limit');
   const url=requestUrl(object),date=new Date(now()).toISOString().replace(/[:-]|\.\d{3}/g,''),day=date.slice(0,8),payload=hash('');
   const scope=day+'/'+REGION+'/s3/aws4_request',headers={host:url.host,'x-amz-content-sha256':payload,'x-amz-date':date};
   const names=Object.keys(headers).sort(),canonical=names.map(name=>name+':'+headers[name]+'\n').join('');
   const signing=hmac(hmac(hmac(hmac('AWS4'+env.REGCLOUD_S3_SECRET_ACCESS_KEY,day),REGION),'s3'),'aws4_request');
   const signature=createHmac('sha256',signing).update(['AWS4-HMAC-SHA256',date,scope,hash(['GET',url.pathname,'',canonical,names.join(';'),payload].join('\n'))].join('\n')).digest('hex');
   headers.authorization='AWS4-HMAC-SHA256 Credential='+env.REGCLOUD_S3_ACCESS_KEY_ID+'/'+scope+', SignedHeaders='+names.join(';')+', Signature='+signature;headers['accept-encoding']='identity';
   controller=new AbortController();timer=setTimeout(()=>controller.abort(),Math.min(LIMIT.requestMs,deadline-now()));signal=AbortSignal.any([controller.signal,globalController.signal]);
   report.requests++;active++;report.peakConcurrency=Math.max(report.peakConcurrency,active);
   response=await abortable(fetcher(url,{method:'GET',headers,redirect:'error',signal}),signal);
   need(response.status===200,response.status===404?'missing':'storage_http_failed');
   need(!response.redirected&&(!response.url||response.url===url.href),'response_destination');
   need(!response.headers.get('content-encoding')||response.headers.get('content-encoding')==='identity','response_encoding');
   const declared=response.headers.get('content-length');
   need(declared===null||/^\d{1,10}$/.test(declared)&&Number(declared)<=LIMIT.objectBytes&&Number(declared)+report.acceptedResponseBytes<=LIMIT.totalBytes,'byte_limit');
   reader=response.body?.getReader();need(reader,'response_empty');const chunks=[];let bytes=0;
   while(true){const item=await abortable(reader.read(),signal);if(item.done)break;
    need(item.value instanceof Uint8Array&&bytes+item.value.byteLength<=LIMIT.objectBytes&&report.acceptedResponseBytes+item.value.byteLength<=LIMIT.totalBytes,'byte_limit');
    bytes+=item.value.byteLength;report.acceptedResponseBytes+=item.value.byteLength;chunks.push(item.value);}
   need(declared===null||bytes===Number(declared),'response_size');need(now()<deadline&&!signal.aborted,'deadline');
   phase='record';
   const body=Buffer.concat(chunks,bytes),value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body)),safe=sanitize(object,value);
   need(now()<deadline&&!signal.aborted,'deadline');return {slot:object.slot,readStatus:'ok',bodySha256:hash(body),...safe};
  }catch(error){
   return {slot:object.slot,readStatus:signal?.aborted||now()>=deadline?'deadline':error instanceof CaptureError?error.code:phase==='transport'?'storage_read_failed':'record_invalid',
    httpStatus:error instanceof CaptureError&&error.code==='storage_http_failed'&&int(response?.status,100,599)?response.status:null};
  }finally{
   if(controller){clearTimeout(timer);controller.abort();active--;}
   if(reader)void Promise.resolve(reader.cancel()).catch(()=>{});else if(response?.body)void Promise.resolve(response.body.cancel()).catch(()=>{});
  }
 }
 try{
  need(typeof env.REGCLOUD_S3_ACCESS_KEY_ID==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(env.REGCLOUD_S3_ACCESS_KEY_ID)
   &&typeof env.REGCLOUD_S3_SECRET_ACCESS_KEY==='string'&&env.REGCLOUD_S3_SECRET_ACCESS_KEY.length>=16&&env.REGCLOUD_S3_SECRET_ACCESS_KEY.length<=256,'credentials_missing');
  for(let index=0;index<OBJECTS.length;index+=2)report.records.push(...await Promise.all(OBJECTS.slice(index,index+2).map(read)));
  report.readErrors=report.records.filter(row=>!['ok','missing'].includes(row.readStatus)).map(({slot,readStatus,httpStatus})=>({slot,readStatus,httpStatus}));
  need(now()<deadline&&!globalController.signal.aborted,'deadline');report.status=report.readErrors.length?'completed_with_read_errors':'complete';
 }catch(error){report.errorCode=error instanceof CaptureError?error.code:'diagnostic_failed';}
 finally{clearTimeout(globalTimer);globalController.abort();report.finishedAt=new Date(now()).toISOString();}
 return report;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 let report;
 try{need(process.argv.length===3&&['--verify','--run'].includes(process.argv[2]),'invocation_rejected');const invocation=verifyInvocation();
  report=process.argv[2]==='--verify'?{version:1,kind:'japan-chassis-release93-saved-invocation-v1',verified:true,...invocation,supplierRequests:0,writes:0}:{...await diagnose(),invocation};
 }catch(error){report={version:1,status:'diagnostic_failed',errorCode:error instanceof CaptureError?error.code:'invocation_rejected',supplierRequests:0,writes:0};}
 let output=JSON.stringify(report);if(Buffer.byteLength(output)>LIMIT.outputBytes){output='{"version":1,"status":"diagnostic_failed","errorCode":"output_limit"}';process.exitCode=1;}
 else if(report.status&&report.status!=='complete')process.exitCode=1;process.stdout.write(output+'\n');
}

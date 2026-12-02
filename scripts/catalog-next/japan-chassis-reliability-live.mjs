import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {JAPAN_MINI_RELATED_COUNT_CALCULATION} from './japan-mini-related-count-live.mjs';

export const JAPAN_CHASSIS_RELIABILITY_LIVE_KIND='japan-chassis-reliability-live-v1';
export const JAPAN_CHASSIS_RELIABILITY_LIVE_SCOPE='japan-honda-fit-chassis';
const CODE_SCOPE='catalog-japan-stability-v1';
const ORIGIN='https://avtocena.com';
const CHASSIS_PATH='/api/catalog/source-chassis?market=japan&make=Honda&model=FIT';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const MAX_RESPONSE_BYTES=256*1024,MAX_HEALTH_BYTES=64*1024,MAX_ORACLE_BYTES=2*1024*1024;
const REQUEST_DEADLINE_MS=30_000,TOTAL_DEADLINE_MS=125_000,FRESH_MS=30*60_000;
const ERROR_BODY_BYTES=8192,ERROR_BODY_READS=32,ERROR_BODY_MS=1000;
const hash=value=>createHash('sha256').update(value).digest('hex');
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const revision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const safeObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
 &&[null,Object.prototype].includes(Object.getPrototypeOf(value))
 &&Reflect.ownKeys(value).every(key=>typeof key==='string'&&Object.hasOwn(Object.getOwnPropertyDescriptor(value,key),'value'));
const keys=(value,names)=>safeObject(value)&&JSON.stringify(Object.keys(value).sort())===JSON.stringify([...names].sort())
 &&Reflect.ownKeys(value).length===names.length;
const array=(value,max)=>Array.isArray(value)&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1
 &&Array.from({length:value.length},(_,index)=>Object.getOwnPropertyDescriptor(value,String(index)))
  .every(descriptor=>descriptor&&Object.hasOwn(descriptor,'value'));
const timestamp=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)
 &&Number(value.slice(0,4))>=1&&Number.isFinite(Date.parse(value))
 &&new Date(Date.parse(value)).toISOString()===value.replace(/(?<=:\d\d)Z$/,'.000Z');
const code=value=>typeof value==='string'&&value===value.trim()&&/^[\p{L}\p{N} .+()&/-]{1,80}$/u.test(value);
class ObserverError extends Error{constructor(code,response){super('japan_chassis_reliability_live_'+code);this.code=code;if(response)this.response=response;}}
const need=(condition,code)=>{if(!condition)throw new ObserverError(code);};
const rootKeys=['version','kind','codeScope','runtimeSha','nonceSha256','oracleSha256','generationManifestSha256','startedAt','finishedAt','passed','readOnly','responseSubstitution','productionMutations','directSupplierApiRequests','publicRequests','redirectResponses','checks'];
const healthKeys=['phase','status','releaseSha','calculationVersion','capturedAt','bodySha256'];
const directoryKeys=['phase','status','bodySha256','responseBytes','codesCount','codesSha256','observedAt','capturedAt','stale','complete','requiredCodePresent'];

const failureReasons=new Set(['client_ip_missing','visitor_restricted','not_configured','request_failed','request_timeout','connect_timeout',
 'quota_exhausted','quota_busy','quota_invalid','invalid_response','empty_response','response_too_large','identity_mismatch','query_too_large',
 'directory_unavailable','directory_too_large','directory_page_repeated','local_busy','market_not_supported','operation_failed','invalid_query']);
const failureReason=value=>typeof value==='string'&&(failureReasons.has(value)||/^http_[45]\d\d$/.test(value))?value:null;
const chassisFailureCodes=new Set(['row_shape','code_missing','code_type','code_nonfinite','count_missing','count_type','count_invalid','group_repeated']);
function chassisFailure(value){
 if(!keys(value,['version','code','rawRows','processedRows'])||value.version!==1||!chassisFailureCodes.has(value.code)
  ||!Number.isSafeInteger(value.rawRows)||value.rawRows<1||value.rawRows>500
  ||!Number.isSafeInteger(value.processedRows)||value.processedRows<0||value.processedRows>=value.rawRows
  ||value.code==='group_repeated'&&value.processedRows<1)return;
 return {version:1,code:value.code,rawRows:value.rawRows,processedRows:value.processedRows};
}

/** Failed observations retain finite API facts only. A receipt may describe an
 * earlier make/model/count dependency; it is never relabelled as chassis. */
function failureReceipt(value,reason){
 if(!safeObject(value)||value.version!==1||typeof value.requestId!=='string'||!/^[a-f0-9-]{36}$/.test(value.requestId)
  ||!digest(value.queryHash)||value.table!=='stats'
  ||!['list','detail','count','models','makes','colors','census','chassis'].includes(value.kind)
  ||!Number.isSafeInteger(value.page)||value.page<1||value.page>1000000
  ||!Number.isSafeInteger(value.pageSize)||value.pageSize<1||value.pageSize>500
  ||value.kind==='chassis'&&value.pageSize!==500
  ||!timestamp(value.startedAt)||!timestamp(value.finishedAt)||Date.parse(value.finishedAt)<Date.parse(value.startedAt)
  ||!['query','access','storage','supplier','empty_verification','cooldown','queue'].includes(value.stage)
  ||typeof value.supplierAttempted!=='boolean'||value.outcome!=='unavailable'||!reason||value.reason!==reason)return;
 const parsed=value.supplierAttempted===true&&value.stage==='supplier'&&value.kind==='chassis'&&reason==='invalid_response'
  ?chassisFailure(value.chassisFailure):undefined;
 return {version:1,queryHash:value.queryHash,table:value.table,kind:value.kind,page:value.page,pageSize:value.pageSize,
  startedAt:value.startedAt,finishedAt:value.finishedAt,stage:value.stage,supplierAttempted:value.supplierAttempted,
  outcome:'unavailable',reason,...(parsed?{chassisFailure:parsed}:{})};
}

/** Inspect only the failed response already received. Stream, byte and time
 * bounds are independent of body/reader cooperation; cancellation never holds
 * the original HTTP failure open. No raw body, header or request id escapes. */
async function failedResponseEvidence(response,{signal,deadline,allowSource}){
 const evidence={siteStatus:response.status,capturedAt:new Date().toISOString(),bodyState:'not_json',inspectedBytes:0,bodyComplete:false};
 let reader,timer,onAbort,stop;
 try{
  if(!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||''))return evidence;
  const length=response.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>ERROR_BODY_BYTES)){evidence.bodyState='declared_size_rejected';return evidence;}
  if(!response.body||typeof response.body.getReader!=='function'){evidence.bodyState='no_body';return evidence;}
  const now=Date.now(),remaining=deadline-now;
  if(signal.aborted||remaining<=0){evidence.bodyState='deadline';return evidence;}
  const budget=Math.min(ERROR_BODY_MS,remaining),bodyDeadline=now+budget,limit=remaining<=ERROR_BODY_MS?'deadline':'time_limit';
  const interrupted=new Promise(resolve=>{stop=resolve;});
  onAbort=()=>stop({stop:'deadline'});signal.addEventListener('abort',onAbort,{once:true});
  timer=setTimeout(()=>stop({stop:Date.now()>=deadline?'deadline':limit}),budget);
  reader=response.body.getReader();const chunks=[];evidence.bodyState='read_limit';
  for(let reads=0;reads<ERROR_BODY_READS;reads++){
   if(signal.aborted||Date.now()>=deadline){evidence.bodyState='deadline';break;}
   if(Date.now()>=bodyDeadline){evidence.bodyState=limit;break;}
   const item=await Promise.race([reader.read().then(value=>({value}),()=>({stop:'read_error'})),interrupted]);
   if(signal.aborted||Date.now()>=deadline){evidence.bodyState='deadline';break;}
   if(Date.now()>=bodyDeadline){evidence.bodyState=limit;break;}
   if(item.stop){evidence.bodyState=item.stop;break;}
   if(item.value.done){evidence.bodyComplete=true;evidence.bodyState='complete';break;}
   if(!(item.value.value instanceof Uint8Array)){evidence.bodyState='read_error';break;}
   const take=Math.min(ERROR_BODY_BYTES-evidence.inspectedBytes,item.value.value.byteLength);
   chunks.push(Buffer.from(item.value.value.subarray(0,take)));evidence.inspectedBytes+=take;
   if(take<item.value.value.byteLength){evidence.bodyState='byte_limit';break;}
  }
  if(!evidence.bodyComplete)return evidence;
  const raw=Buffer.concat(chunks,evidence.inspectedBytes);
  if(length!==null&&raw.length!==Number(length)){evidence.bodyComplete=false;evidence.bodyState='length_mismatch';return evidence;}
  evidence.bodySha256=hash(raw);
  let payload;try{payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{evidence.bodyState='invalid_json';return evidence;}
  if(allowSource&&safeObject(payload)&&payload.error==='directory_unavailable'){
   const reason=failureReason(payload.reason);
   if(reason){evidence.reason=reason;const receipt=failureReceipt(payload.sourceReceipt,reason);if(receipt)evidence.sourceReceipt=receipt;}
  }
  return evidence;
 }catch{evidence.bodyState='read_error';return evidence;}
 finally{
  if(timer!==undefined)clearTimeout(timer);if(onAbort)signal.removeEventListener('abort',onAbort);
  try{void reader?.cancel().catch(()=>{});}catch{}
  evidence.capturedAt=new Date().toISOString();
 }
}

/** Same immutable release/generation binding as the existing live observer.
 * The raw verification nonce is never retained in this report. */
export function japanChassisReliabilityLiveReleaseBinding(oracle,releaseSha,nonce){
 need(revision(releaseSha)&&typeof nonce==='string'&&/^[a-f0-9]{32}$/.test(nonce),'arguments');
 need(safeObject(oracle)&&oracle.version===1&&oracle.runtimeSha===releaseSha
  &&/^gen_china_[0-9]+_[0-9]+$/.test(oracle.expectedGeneration||'')&&digest(oracle.generationManifestSha256),'oracle_binding');
 return {runtimeSha:releaseSha,nonceSha256:hash(nonce),generationManifestSha256:oracle.generationManifestSha256};
}

/** Project actual public names into bounded, non-identifying evidence. */
export function checkedJapanChassisReliabilityDirectory(payload,{phase,status,bodySha256,responseBytes,capturedAt}={}){
 need(['first','warm'].includes(phase)&&status===200&&digest(bodySha256)
  &&Number.isSafeInteger(responseBytes)&&responseBytes>0&&responseBytes<=MAX_RESPONSE_BYTES&&timestamp(capturedAt),'response_evidence');
 need(keys(payload,['version','codes','observedAt','stale','complete'])&&payload.version===1
  &&array(payload.codes,5000)&&payload.codes.length>0&&payload.codes.every(code)
  &&new Set(payload.codes).size===payload.codes.length&&payload.codes.includes('GS6')&&payload.stale===false&&payload.complete===true
  &&timestamp(payload.observedAt),'directory_payload');
 const age=Date.parse(capturedAt)-Date.parse(payload.observedAt);
 need(age>=0&&age<FRESH_MS,'directory_freshness');
 return {phase,status,bodySha256,responseBytes,codesCount:payload.codes.length,
  codesSha256:hash(JSON.stringify(payload.codes)),observedAt:payload.observedAt,capturedAt,stale:false,complete:true,requiredCodePresent:true};
}

/** Pure admission: exact schema, first/warm equality, four reads and independent
 * health binding. Optional external binding has four hashes and an ISO window. */
export function japanChassisReliabilityLiveAcceptancePassed(report,binding){
 try{
  need(keys(report,rootKeys)&&report.version===1&&report.kind===JAPAN_CHASSIS_RELIABILITY_LIVE_KIND&&report.codeScope===CODE_SCOPE
   &&revision(report.runtimeSha)&&digest(report.nonceSha256)&&digest(report.oracleSha256)&&digest(report.generationManifestSha256)
   &&timestamp(report.startedAt)&&timestamp(report.finishedAt)&&report.passed===true&&report.readOnly===true
   &&report.responseSubstitution===false&&report.productionMutations===0&&report.directSupplierApiRequests===0
   &&report.publicRequests===4&&report.redirectResponses===0,'report');
  const started=Date.parse(report.startedAt),finished=Date.parse(report.finishedAt);
  need(finished>=started&&finished-started<=TOTAL_DEADLINE_MS,'report_time');
  if(binding!==undefined){
   const required=['runtimeSha','nonceSha256','oracleSha256','generationManifestSha256'];
   need(safeObject(binding)&&Reflect.ownKeys(binding).every(key=>[...required,'startedAt','finishedAt'].includes(key))
    &&required.every(key=>Object.hasOwn(binding,key)&&binding[key]===report[key]),'external_binding');
   if(Object.hasOwn(binding,'startedAt'))need(timestamp(binding.startedAt)&&started>=Date.parse(binding.startedAt),'external_time');
   if(Object.hasOwn(binding,'finishedAt'))need(timestamp(binding.finishedAt)&&finished<=Date.parse(binding.finishedAt),'external_time');
  }
  const checks=report.checks;
  need(keys(checks,['scope','health','directory','warmMatches'])&&checks.scope===JAPAN_CHASSIS_RELIABILITY_LIVE_SCOPE&&checks.warmMatches===true
   &&array(checks.health,2)&&checks.health.length===2&&array(checks.directory,2)&&checks.directory.length===2,'checks');
  for(const [index,row]of checks.health.entries())need(keys(row,healthKeys)&&row.phase===['before','after'][index]&&row.status===200
   &&row.releaseSha===report.runtimeSha&&row.calculationVersion===JAPAN_MINI_RELATED_COUNT_CALCULATION
   &&timestamp(row.capturedAt)&&digest(row.bodySha256),'health');
  for(const [index,row]of checks.directory.entries()){
   need(keys(row,directoryKeys)&&row.phase===['first','warm'][index]&&row.status===200&&digest(row.bodySha256)
    &&Number.isSafeInteger(row.responseBytes)&&row.responseBytes>0&&row.responseBytes<=MAX_RESPONSE_BYTES
    &&Number.isSafeInteger(row.codesCount)&&row.codesCount>0&&row.codesCount<=5000&&digest(row.codesSha256)
    &&timestamp(row.observedAt)&&timestamp(row.capturedAt)&&row.stale===false&&row.complete===true&&row.requiredCodePresent===true,'directory');
   const source=Date.parse(row.observedAt),captured=Date.parse(row.capturedAt);
   need(captured>=source&&captured-source<FRESH_MS&&finished-source<FRESH_MS,'freshness');
  }
  const [first,warm]=checks.directory;
  need(first.codesCount===warm.codesCount&&first.codesSha256===warm.codesSha256&&first.observedAt===warm.observedAt,'warm_equality');
  const order=[started,...[checks.health[0],first,warm,checks.health[1]].map(row=>Date.parse(row.capturedAt)),finished];
  need(order.every((value,index)=>index===0||value>=order[index-1]),'ordering');
  return true;
 }catch{return false;}
}

async function boundedBody(response,maxBytes){
 const length=response.headers.get('content-length');
 need(length===null||/^\d+$/.test(length)&&Number(length)<=maxBytes,'response_size');
 need(response.body&&typeof response.body.getReader==='function','response_body');
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;need(size<=maxBytes,'response_size');chunks.push(value);}
  need(size>0,'response_size');return Buffer.concat(chunks.map(value=>Buffer.from(value)),size);
 }catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
}

/** Exactly health → first names → warm names → health. No browser, account,
 * supplier origin, arbitrary target, retry, POST, redirect or authentication. */
export async function runJapanChassisReliabilityLive({oraclePath,releaseSha,nonce,outputFile,fetcher=globalThis.fetch}={}){
 need(typeof outputFile==='string'&&path.isAbsolute(outputFile),'arguments');
 // Claim the evidence path before any read. An accidental repeat cannot fetch
 // again and then discover that its previous report would be overwritten.
 const output=await fs.open(outputFile,'wx',0o600);
 const report={version:1,kind:JAPAN_CHASSIS_RELIABILITY_LIVE_KIND,codeScope:CODE_SCOPE,runtimeSha:revision(releaseSha)?releaseSha:null,nonceSha256:null,
  oracleSha256:null,generationManifestSha256:null,startedAt:new Date().toISOString(),finishedAt:null,passed:false,readOnly:true,
  responseSubstitution:false,productionMutations:0,directSupplierApiRequests:0,publicRequests:0,redirectResponses:0,
  checks:{scope:JAPAN_CHASSIS_RELIABILITY_LIVE_SCOPE,health:[],directory:[],warmMatches:false}};
 let stage='preconditions';
 const deadline=Date.parse(report.startedAt)+TOTAL_DEADLINE_MS;
 async function get(target,maxBytes){
  need(report.publicRequests<4&&Date.now()<deadline,'request_budget');
  const requestDeadline=Math.min(Date.now()+REQUEST_DEADLINE_MS,deadline);
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),requestDeadline-Date.now());
  report.publicRequests++;let response;
  try{
   response=await fetcher(ORIGIN+target,{method:'GET',redirect:'manual',credentials:'omit',cache:'no-store',headers:{Accept:'application/json'},signal:controller.signal});
   if(response.redirected||response.status>=300&&response.status<400){report.redirectResponses++;throw new ObserverError('redirect');}
   need(!response.url||response.url===ORIGIN+target,'response_origin');
   if(response.status!==200){
    const evidence=Number.isInteger(response.status)&&response.status>=100&&response.status<=599
     ?await failedResponseEvidence(response,{signal:controller.signal,deadline:requestDeadline,allowSource:target===CHASSIS_PATH}):undefined;
    throw new ObserverError('response_status',evidence);
   }
   need(/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||''),'response_type');
   const raw=await boundedBody(response,maxBytes);let payload;
   try{payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{throw new ObserverError('response_json');}
   return {payload,status:200,bodySha256:hash(raw),responseBytes:raw.length,capturedAt:new Date().toISOString()};
  }catch(error){try{void response?.body?.cancel().catch(()=>{});}catch{}throw error;}finally{clearTimeout(timeout);}
 }
 async function health(phase){
  stage='health_'+phase;const response=await get('/api/health',MAX_HEALTH_BYTES),data=response.payload;
  need(safeObject(data)&&data.ok===true&&data.releaseSha===report.runtimeSha&&data.calculationVersion===JAPAN_MINI_RELATED_COUNT_CALCULATION,'health_binding');
  report.checks.health.push({phase,status:response.status,releaseSha:data.releaseSha,calculationVersion:data.calculationVersion,capturedAt:response.capturedAt,bodySha256:response.bodySha256});
 }
 try{
  need(revision(releaseSha)&&typeof nonce==='string'&&/^[a-f0-9]{32}$/.test(nonce)&&typeof fetcher==='function'
   &&typeof oraclePath==='string'&&path.isAbsolute(oraclePath),'arguments');
  const stat=await fs.lstat(oraclePath);need(stat.isFile()&&!stat.isSymbolicLink()&&stat.size>0&&stat.size<=MAX_ORACLE_BYTES,'oracle_file');
  const raw=await fs.readFile(oraclePath);need(raw.length===stat.size&&raw.length<=MAX_ORACLE_BYTES,'oracle_file');
  let oracle;try{oracle=JSON.parse(raw.toString('utf8'));}catch{throw new ObserverError('oracle_json');}
  Object.assign(report,japanChassisReliabilityLiveReleaseBinding(oracle,releaseSha,nonce),{oracleSha256:hash(raw)});
  await health('before');
  for(const phase of ['first','warm']){stage='directory_'+phase;const response=await get(CHASSIS_PATH,MAX_RESPONSE_BYTES);report.checks.directory.push(checkedJapanChassisReliabilityDirectory(response.payload,{...response,phase}));}
  const [first,warm]=report.checks.directory;
  need(first.codesCount===warm.codesCount&&first.codesSha256===warm.codesSha256&&first.observedAt===warm.observedAt,'warm_equality');
  report.checks.warmMatches=true;await health('after');
  stage='final_proof';report.finishedAt=new Date().toISOString();report.passed=true;
  need(japanChassisReliabilityLiveAcceptancePassed(report),'final_proof');
 }catch(error){
  report.passed=false;report.finishedAt=new Date().toISOString();
  report.error={stage,code:error instanceof ObserverError?error.code:'operation_failed',timeout:['AbortError','TimeoutError'].includes(error?.name),
   ...(error instanceof ObserverError&&error.response?{response:error.response}:{})};
 }finally{
  const raw=JSON.stringify(report);need(Buffer.byteLength(raw)<=64*1024,'report_size');
  try{await output.writeFile(raw);}finally{await output.close();}
 }
 return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  need(process.argv.length===2,'arguments');
  const report=await runJapanChassisReliabilityLive({oraclePath:process.env.ORACLE_PATH,releaseSha:process.env.EXPECTED_RELEASE_SHA,
   nonce:process.env.VERIFICATION_NONCE,outputFile:path.resolve(process.env.OUTPUT||path.join(ROOT,'catalog-next-japan-chassis-reliability-live.json'))});
  console.log('JAPAN_CHASSIS_RELIABILITY '+JSON.stringify(report));if(!report.passed)process.exitCode=1;
 }catch{console.error('japan_chassis_reliability_live_report_failed');process.exitCode=1;}
}

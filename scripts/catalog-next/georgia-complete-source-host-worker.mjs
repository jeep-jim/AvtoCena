import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import readline from 'node:readline';
import {performance} from 'node:perf_hooks';
import {setTimeout as sleep} from 'node:timers/promises';
import {createParserSourceStorage,parserSourceRoot,parserProviderSourceRoot} from './parser-source-storage.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {collectCompleteGeorgiaQueueSavedSource,enumerateCompleteGeorgiaSourceObjects} from './georgia-complete-source.mjs';
import {collectAutoPapaQueueProviderSource,collectAutoPapaCycleProviderSource,openAutoPapaProviderSource} from './georgia-autopapa-provider-source.mjs';
import {AUTOPAPA_QUEUE_FULL_RETRY_PROFILE} from './georgia-provider-capture.mjs';
import {marketSwitches} from './market-switches.mjs';
import {collectionEnabled} from '../../apps/web/lib/catalog/collection-controls-schema.ts';
import {GeorgiaAutoPapaProviderSshSession,createAutoPapaProviderRequest} from './georgia-autopapa-provider-ssh.mjs';
import {GeorgiaMyAutoSourceSshSession,createMyAutoSourceRequest} from './georgia-myauto-source-ssh.mjs';
import {GEORGIA_HOST_SOURCE_IDS as IDS,GEORGIA_HOST_CAPTURE_MS,validateGeorgiaHostBinding,validateGeorgiaHostComplete,validateGeorgiaHostAutoPapa,
 georgiaHostIsAutoPapa,georgiaHostIsAutoPapaCycle,georgiaHostSourceIds,
 georgiaHostNeed as need,georgiaHostExact as exact,georgiaHostSame as same,georgiaHostHash as hash,georgiaHostDigest as digest,
 georgiaHostProgress,georgiaHostSafeError} from './georgia-complete-source-host-contract.mjs';
import {GEORGIA_HOST_LEASE_KEY,validateGeorgiaHostCycleLease,createGeorgiaHostCycleLeaseGuard,georgiaHostIso}
 from './georgia-complete-source-host-lease.mjs';
import {safeGeorgiaSourceStorageDiagnostic,safeGeorgiaSourceImmutableDiagnostic} from './georgia-source-immutable-write.mjs';

const SETTINGS=Object.freeze({YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
 YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/'});
const BUCKET='/avtocena-staging-8120751',PREFIX=BUCKET+'/migration-staging/full-20261011/';
const CONTROL='catalog/operations/collection-controls-v1.json';
const pauseDefault=(ms,options={})=>sleep(ms,undefined,options);
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const metric=()=>({count:0,totalMs:0,maxMs:0});
const measure=(target,value)=>{const ms=Math.max(0,Math.round(value));target.count++;target.totalMs+=ms;target.maxMs=Math.max(target.maxMs,ms);};
const clone=value=>structuredClone(value);
const diagnostics=error=>{
 const result={};for(const [key,check]of [['storageDiagnostic',safeGeorgiaSourceStorageDiagnostic],['immutableDiagnostic',safeGeorgiaSourceImmutableDiagnostic]]){
  let value;try{value=check(Object.getOwnPropertyDescriptor(error,key)?.value);}catch{}
  if(value)result[key]=value;
 }return result;
};

/** Last-mile fence also constrains the broader controls adapter. Neither the
 * worker nor its source children receive a catalog/pointer/delete capability. */
export function createGeorgiaHostRegFetch({identity,binding,cycleLease,fetcher=globalThis.fetch,signal,monotonic=()=>performance.now(),onTiming=()=>{}}){
 const leasePin=binding?validateGeorgiaHostCycleLease(binding,cycleLease):null;
 need(binding||cycleLease===undefined,'cycle_lease_forbidden');
 if(binding)need(['runId','attempt','revision'].every(key=>identity?.[key]===binding.identity[key]),'reg_identity');
 const root=parserSourceRoot('georgia',identity),selectedIds=georgiaHostSourceIds(binding),children=selectedIds.map(id=>parserProviderSourceRoot('georgia',identity,id));
 const sourceKey=key=>{
  if(!georgiaHostIsAutoPapa(binding)&&[root+'invocation.json',root+'collection.json'].includes(key))return true;
  for(const [index,child]of children.entries())if(key.startsWith(child)){
   const tail=key.slice(child.length);if(['invocation.json','collection.json'].includes(tail))return true;
   const match=/^(raw|response-receipts)\/(autopapa|myauto)-list\/([1-9]\d*)\.(bin|json)$/.exec(tail);
   return !!match&&match[2]===(index===0?'autopapa':'myauto')&&Number.isSafeInteger(Number(match[3]))
    &&String(Number(match[3]))===match[3]&&(match[1]==='raw'?match[4]==='bin':match[4]==='json');
  }return false;
 };
 return async(value,options)=>{
  need(!signal?.aborted,'cancelled');need(typeof value==='string'&&options&&['GET','PUT'].includes(options.method),'reg_method');
  const url=new URL(value);need(url.protocol==='https:'&&url.hostname==='s3.regru.cloud'&&!url.port&&!url.username&&!url.password
   &&!url.hash&&url.href===value&&options.redirect==='error','reg_endpoint');
  const query=[...url.searchParams];need(query.length<=1&&query.every(([key,v])=>['acl','policy'].includes(key)&&v===''),'reg_query');
  const part=query[0]?.[0]??'body',isBucket=url.pathname===BUCKET,key=url.pathname.startsWith(PREFIX)?url.pathname.slice(PREFIX.length):null;
  let area;
  if(isBucket){need(options.method==='GET'&&['acl','policy'].includes(part),'reg_bucket');area=part==='acl'?'bucketAcl':'bucketPolicy';}
  else if(key===CONTROL){need(options.method==='GET'&&part==='body','reg_controls');area='controlsRead';}
  else if(leasePin&&key===GEORGIA_HOST_LEASE_KEY){need(options.method==='GET'&&['acl','body'].includes(part),'reg_lease');
   area=part==='acl'?'leaseAcl':'leaseBody';}
  else{need(key!==null&&sourceKey(key)&&['acl','body'].includes(part),'reg_source');
   area=options.method==='PUT'?'sourcePut':part==='acl'?'objectAcl':'objectBody';}
  const headers=new Headers(options.headers);
  need([...headers.keys()].every(key=>['authorization','host','x-amz-date','x-amz-content-sha256','content-type','x-amz-acl','if-none-match'].includes(key)),'reg_headers');
  if(options.method==='PUT')need(!isBucket&&key!==CONTROL&&part==='body'&&options.body instanceof Uint8Array
   &&options.body.byteLength<=64*1024*1024&&headers.get('if-none-match')==='*'&&headers.get('x-amz-acl')==='private'
   &&headers.get('content-type')==='application/octet-stream'&&headers.get('x-amz-content-sha256')===hash(options.body),'reg_immutable');
  else need(options.body===undefined&&!headers.has('if-none-match')&&!headers.has('x-amz-acl'),'reg_read');
  const started=monotonic();let ended=false;
  const finish=()=>{if(!ended){ended=true;onTiming(area,monotonic()-started);}};
  const requestSignal=signal?AbortSignal.any([signal,...(options.signal?[options.signal]:[])]):options.signal;
  let response;
  try{
   for(let attempt=0;;attempt++){
    requestSignal?.throwIfAborted();
    try{response=await fetcher(value,{...options,signal:requestSignal});break;}
    catch(error){
     const code=error?.cause?.code??error?.code;
     if(!['ECONNRESET','EAI_AGAIN','ETIMEDOUT','UND_ERR_SOCKET','UND_ERR_CONNECT_TIMEOUT'].includes(code))throw error;
     if(options.method!=='GET'||requestSignal?.aborted||!['bucketAcl','bucketPolicy','controlsRead','leaseAcl','leaseBody'].includes(area))throw error;
     if(attempt>=1)
      throw Error('georgia_host_source_reg_'+area.toLowerCase()+'_'+code.toLowerCase());
     await sleep(350,undefined,{signal:requestSignal});
    }
   }
  }catch(error){finish();throw error;}
  if(!response.body){finish();return response;}
  const body={async *[Symbol.asyncIterator](){try{for await(const bytes of response.body)yield bytes;}finally{finish();}},
   async cancel(){try{await response.body.cancel?.();}finally{finish();}}};
  return {status:response.status,headers:response.headers,url:response.url,redirected:response.redirected,body};
 };
}

/** Every validated host caller selects the same fixed AutoPapa retry profile;
 * full/cycle collectors and their JS/Python transport must agree. MyAuto and
 * the legacy SSH path are unchanged; no request URL/header changes. */
export async function openGeorgiaLocalProvider({sourceId,binding,directory=process.cwd(),spawnImpl=spawn}){
 validateGeorgiaHostBinding(binding);need(georgiaHostSourceIds(binding).includes(sourceId),'provider_scope');
 const index=IDS.indexOf(sourceId),file=binding.files[index+2];
 const program=await fs.readFile(path.join(directory,file.name));need(program.length===file.bytes&&hash(program)===file.sha256,'provider_program');
 const bootstrap='import hashlib,sys;raw=sys.stdin.buffer.read('+program.length+');assert len(raw)=='+program.length
  +';assert hashlib.sha256(raw).hexdigest()=='+JSON.stringify(file.sha256)+';exec(compile(raw,"<exact-georgia-provider>","exec"))';
 const retryProfile=index===0?AUTOPAPA_QUEUE_FULL_RETRY_PROFILE:undefined;
 const args=['-I','-B','-c',bootstrap,...(retryProfile===undefined?[]:['--retry-profile='+retryProfile])];
 const child=spawnImpl('/usr/bin/python3',args,{env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});
 const session=index===0?new GeorgiaAutoPapaProviderSshSession(child,{retryProfile}):new GeorgiaMyAutoSourceSshSession(child);
 const reap=async()=>{
  if(session.exitCode===null){session.abort();let kill;try{await Promise.race([session.exited,new Promise(resolve=>{
   kill=setTimeout(()=>{child.kill('SIGKILL');resolve();},2000);})]);}finally{clearTimeout(kill);}
   await session.exited;}
 };
 const timer=setTimeout(()=>session.abort(Error('georgia_host_source_provider_start_timeout')),30000);
 try{await session.write(program);await session.ready;}catch(error){await reap();throw error;}finally{clearTimeout(timer);}
 return {request:index===0?createAutoPapaProviderRequest(session):createMyAutoSourceRequest(session),async close(){
  try{await session.close();}finally{await reap();}
 }};
}

async function replayAutoPapa({identity,source,storage,open}){
 const root=parserProviderSourceRoot('georgia',identity,IDS[0]),objects=new Map();
 const verified=await open({identity,expectedCollectionSha256:source.collection.sha256,storage:{root,
  assertPrivateBucket:(...args)=>storage.assertPrivateBucket(...args),read:async(key,...args)=>{
   need(typeof key==='string'&&key.startsWith(root),'autopapa_replay_scope');
   const bytes=await storage.read(key,...args);if(bytes!==null){need(bytes instanceof Uint8Array,'autopapa_replay_body');
    const pin={bytes:bytes.length,sha256:hash(bytes)},previous=objects.get(key);need(!previous||same(previous,pin),'autopapa_replay_changed');objects.set(key,pin);}
   return bytes;}}});
 const {pages,...header}=verified;await pages.return?.();need(same(header,source),'autopapa_replay_result');
 const provider=header.providers[0],requestCount=provider.paginationProof.requestCount;
 need(objects.has(root+'invocation.json')&&objects.has(root+'collection.json')&&objects.size===2+2*requestCount,'autopapa_replay_inventory');
 for(let sequence=1;sequence<=requestCount;sequence++)need(objects.has(root+'raw/autopapa-list/'+sequence+'.bin')
  &&objects.has(root+'response-receipts/autopapa-list/'+sequence+'.json'),'autopapa_replay_inventory');
 return {version:1,kind:'georgia-autopapa-verified-provider-inventory-v1',identity:clone(identity),sourceId:IDS[0],sourceRoot:root,
  collectionSha256:header.collection.sha256,sourceCount:header.sourceCount,sourceObservedAt:header.sourceObservedAt,
  pageCount:provider.pageCount,requestCount,objectCount:objects.size,captureComplete:true,marketCoverageComplete:false,deletionAuthority:false};
}

export async function runGeorgiaHostCapture({binding,packageSha256,credentials,cycleLease,nativeAuthority,signal,
 fetcher=globalThis.fetch,openProvider=openGeorgiaLocalProvider,createStorage=createParserSourceStorage,createControls=createParserMarketRegStorage,
 collect=collectCompleteGeorgiaQueueSavedSource,enumerate=enumerateCompleteGeorgiaSourceObjects,
 collectAutoPapa=georgiaHostIsAutoPapaCycle(binding)?collectAutoPapaCycleProviderSource:collectAutoPapaQueueProviderSource,openAutoPapa=openAutoPapaProviderSource,now=()=>new Date().toISOString(),
 monotonic=()=>performance.now(),pause=pauseDefault,onProgress=async()=>{}}){
 validateGeorgiaHostBinding(binding);need(digest(packageSha256)&&typeof nativeAuthority==='function','capability');
 const privateLease=validateGeorgiaHostCycleLease(binding,cycleLease);
 need(exact(credentials,['accessKeyId','secretAccessKey'])&&typeof credentials.accessKeyId==='string'&&typeof credentials.secretAccessKey==='string','credentials');
 const identity=binding.identity,root=parserSourceRoot('georgia',identity),started=monotonic(),autopapa=georgiaHostIsAutoPapa(binding),selectedIds=georgiaHostSourceIds(binding);
 const metrics={reg:{count:0,totalMs:0,byOperation:{}},nativeChecks:metric(),source:Object.fromEntries(IDS.map(id=>[id,metric()]))};
 const report={version:1,kind:autopapa?'georgia-host-autopapa-source-result-v1':'georgia-host-complete-source-result-v1',identity:clone(identity),packageSha256,
  passed:false,completed:false,captureComplete:false,marketCoverageComplete:false,phase:'owner_controls',
  sourceRequests:0,providerResponses:0,providerSessions:0,storageCreateAttempts:0,cycleLeaseChecks:0,marketStateWrites:0,hostCatalogWrites:0,
  priceCalculations:0,officialFxRequests:0,runtimeChanged:false,activated:false,startedAt:now()};
 if(autopapa)Object.assign(report,{sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false,deletionAuthority:false,myautoRequests:0});
 // Two provider lanes share one failure boundary. A sibling's terminal error
 // stops queued guards, pending requests and storage recovery; no later grant
 // can revive this capture. Keep the first error object for finite diagnostics.
 const life=new AbortController(),captureSignal=signal?AbortSignal.any([signal,life.signal]):life.signal;let failure;
 const fail=error=>{failure??=error instanceof Error?error:Error('georgia_host_source_capture_failed');
  if(!life.signal.aborted)life.abort(failure);return failure;};
 const active=()=>{if(failure)throw failure;if(captureSignal.aborted)throw fail(Error('georgia_host_source_cancelled'));};
 const abort=()=>fail(Error('georgia_host_source_cancelled'));signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 const timings=()=>({...clone(metrics),elapsedMs:Math.max(0,Math.round(monotonic()-started))});
 const restricted=createGeorgiaHostRegFetch({identity,binding,cycleLease,fetcher,signal:captureSignal,monotonic,onTiming:(area,ms)=>{
  metrics.reg.count++;metrics.reg.totalMs+=Math.max(0,Math.round(ms));measure(metrics.reg.byOperation[area]??=metric(),ms);}});
 const environment={...SETTINGS,YC_OBJECT_STORAGE_ACCESS_KEY_ID:credentials.accessKeyId,YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:credentials.secretAccessKey};
 const hosts=new Map(),children=new Map(),stages=new Map();let guardTail=Promise.resolve();
 const controls=createControls({market:'georgia',environment,fetcher:restricted});
 const leaseGuard=privateLease?createGeorgiaHostCycleLeaseGuard({binding,cycleLease,storage:{read:key=>controls.read(key)},now}):null;
 // Serialize the complete observation, not just its nonce exchange. The one
 // controls/lease adapter is never read concurrently by two guard chains.
 // Starting I/O inside this lane binds the final fresh check to the actual
 // operation. Wrapping its promise releases the lane before the network wait.
 const guarded=async(sourceId,start)=>{
  need(sourceId===undefined||selectedIds.includes(sourceId),'owner_scope');
  const checked=guardTail.then(async()=>{
   try{active();const at=monotonic(),ack=await nativeAuthority(sourceId??null);
    need(ack!==false,'native_authority');measure(metrics.nativeChecks,monotonic()-at);active();
    let finishLease;
    if(leaseGuard){need(ack&&exact(ack,['checkedAt']),'native_clock');finishLease=await leaseGuard.assertCurrent(ack.checkedAt);active();}
    const saved=await controls.readControls();active();
    let current;try{current=marketSwitches(saved,'georgia');}catch{throw Error('georgia_host_source_invalid_controls');}
    need((sourceId?[sourceId]:selectedIds).every(id=>collectionEnabled(current,id)),'owner_disabled');
    if(finishLease){finishLease();report.cycleLeaseChecks=leaseGuard.checks;}active();
    return {operation:start?start():true};
   }catch(error){throw fail(error);}
  });
  guardTail=checked.then(()=>undefined,()=>undefined);
  return (await checked).operation;
 };
 const guard=sourceId=>guarded(sourceId);
 const wrap=(original,expected,sourceId)=>{
  need(original?.root===expected,'storage_root');const key=value=>{need(typeof value==='string'&&value.startsWith(expected),'storage_scope');
   if(!sourceId)need(['invocation.json','collection.json'].includes(value.slice(expected.length)),'aggregate_scope');return value;};
  const pending=new Map();
  const createAuthorized=async(value,bytes,condition,options)=>{active();key(value);need(exact(condition,['ifNoneMatch'])&&condition.ifNoneMatch==='*','immutable_condition');
   if(sourceId&&value.includes('/raw/'))pending.set(value,Buffer.from(bytes));
   if(sourceId&&value.includes('/response-receipts/')){
    pending.set(value,Buffer.from(bytes));const receipt=JSON.parse(Buffer.from(bytes).toString('utf8'));
    const current=stages.get(sourceId)??{};
    for(const field of ['requestedAt','receivedAt','parsedAt'])if(typeof receipt[field]==='string')current[field]=receipt[field];
    stages.set(sourceId,current);
   }
   return guarded(undefined,()=>{active();report.storageCreateAttempts++;return original.create(value,bytes,condition,options);});};
  return Object.freeze({root:expected,assertPrivateBucket:options=>{active();return original.assertPrivateBucket(options);},read:async(value,options)=>{
   active();const saved=await original.read(key(value),options),wanted=pending.get(value);active();
   if(wanted&&saved instanceof Uint8Array){need(Buffer.from(saved).equals(wanted)&&hash(saved)===hash(wanted),'telemetry_readback');
    pending.delete(value);const current=stages.get(sourceId)??{};current[value.includes('/raw/')?'rawVerifiedAt':'receiptVerifiedAt']=now();stages.set(sourceId,current);}
   return saved;},
   create:createAuthorized,createAuthorized});
 };
 let setup='bucket';
 try{
  await controls.assertPrivateBucket();setup='authority';await guard();setup='storage';
  const storage=autopapa?null:wrap(createStorage({market:'georgia',identity,environment,fetcher:restricted}),root,null);
  if(storage)await storage.assertPrivateBucket();setup='capture';
  const createProviderStorage=async reference=>{
   need(reference&&selectedIds.includes(reference.sourceId)&&same(reference.identity,identity)
    &&reference.sourceRoot===parserProviderSourceRoot('georgia',identity,reference.sourceId)&&!children.has(reference.sourceId),'provider_scope');
   await guard(reference.sourceId);const child=wrap(createStorage({market:'georgia',identity,providerSourceId:reference.sourceId,environment,fetcher:restricted}),reference.sourceRoot,reference.sourceId);
   await child.assertPrivateBucket();await guard(reference.sourceId);children.set(reference.sourceId,child);return child;
  };
  const request=async(sourceId,url,options)=>{
   active();const child=children.get(sourceId);need(child&&selectedIds.includes(sourceId),'request_source');await child.assertPrivateBucket();active();
   let host=hosts.get(sourceId);if(!host){report.providerSessions++;host=await openProvider({sourceId,binding});
    need(host&&typeof host.request==='function'&&typeof host.close==='function','provider_capability');hosts.set(sourceId,host);active();await child.assertPrivateBucket();}
   return guarded(sourceId,()=>{
    active();report.sourceRequests++;const at=monotonic();stages.set(sourceId,{sourceRequestedAt:now()});
    const requestOptions={...options,signal:options?.signal?AbortSignal.any([captureSignal,options.signal]):captureSignal};
    let response;try{response=host.request(url,requestOptions);}catch(error){response=Promise.reject(error);}
    return Promise.resolve(response).then(value=>{report.providerResponses++;return value;}).finally(()=>{
     measure(metrics.source[sourceId],monotonic()-at);stages.get(sourceId).sourceReceivedAt=now();});
   });
  };
  report.phase='source_collection';
  const options={identity,storage,createProviderStorage,request,requestAuthorized:request,signal:captureSignal,onFatal:fail,
   assertAuthority:guard,now,pause:(ms,options={})=>{active();return pause(ms,{...options,signal:options.signal?AbortSignal.any([captureSignal,options.signal]):captureSignal});},
   onProgress:async value=>onProgress({...georgiaHostProgress({...value,stages:stages.get(value.sourceId)}),identity:clone(identity),packageSha256,
    sourceRequests:report.sourceRequests,providerSessions:report.providerSessions,cycleLeaseChecks:report.cycleLeaseChecks,timing:timings()})};
  const providerStorage=autopapa?await createProviderStorage({sourceId:IDS[0],identity,sourceRoot:parserProviderSourceRoot('georgia',identity,IDS[0])}):null;
  const source=autopapa?await collectAutoPapa({...options,storage:providerStorage,
   request:(url,opts)=>request(IDS[0],url,opts),requestAuthorized:(url,opts)=>request(IDS[0],url,opts)}):await collect(options);
  report.phase='source_verification';
  await onProgress({phase:'georgia_source_verification',identity:clone(identity),packageSha256,sourceRequests:report.sourceRequests,
   providerSessions:report.providerSessions,cycleLeaseChecks:report.cycleLeaseChecks,timing:timings()});
  const inventory=autopapa?await replayAutoPapa({identity,source,storage:providerStorage,open:openAutoPapa})
   :await enumerate({identity,storage,expectedCollectionSha256:source.collection.sha256,openProviderStorage:async reference=>{
   need(same(reference,source.providerReferences.find(row=>row.sourceId===reference.sourceId)),'inventory_reference');const child=children.get(reference.sourceId);
   need(child?.root===reference.sourceRoot,'inventory_storage');return {root:child.root,read:(...args)=>child.read(...args),assertPrivateBucket:(...args)=>child.assertPrivateBucket(...args)};}});
  const complete=autopapa?validateGeorgiaHostAutoPapa(source,inventory,identity,binding):validateGeorgiaHostComplete(source,inventory,identity);
  need(report.providerSessions===selectedIds.length&&report.providerResponses===report.sourceRequests&&report.sourceRequests>=complete.pageCount
   &&(!autopapa||report.sourceRequests===complete.requestCount&&metrics.source[IDS[1]].count===0),'transport_result');
  await guard();
  // These are projections of the two actually verified immutable chains. They
  // contain no raw bytes, listing identifiers, arbitrary paths or iterators.
  const selectedSource=autopapa?clone(source):Object.fromEntries(['version','kind','market','identity','sourceRoot','sourceCount','totalPageCount',
   'sourceStartedAt','sourceObservedAt','sourceFinishedAt','captureComplete','marketCoverageComplete','requiredSourceIds',
   'collection','providerReferences','providers','paginationProof'].map(key=>[key,clone(source[key])]));
  const selectedInventory=autopapa?clone(inventory):Object.fromEntries(['version','kind','identity','sourceRoot','collectionSha256','providerReferences',
   'sourceCount','sourceObservedAt','captureComplete','marketCoverageComplete','totalPageCount','objectCount','deletionAuthority']
   .map(key=>[key,clone(inventory[key])]));
  Object.assign(report,complete,{passed:true,completed:true,captureComplete:true,marketCoverageComplete:!autopapa,phase:'complete',
   capture:{source:selectedSource,inventory:selectedInventory}});
 }catch(error){const first=fail(error);report.errorCode=georgiaHostSafeError(first);
  if(setup!=='capture'&&report.errorCode==='georgia_host_source_failed')report.errorCode='georgia_host_source_failed_'+setup;
  Object.assign(report,diagnostics(first));}
 finally{
  // An already issued nonce request must settle before the result is emitted;
  // queued guards observe the fatal latch and send no further native request.
  await guardTail;
  for(const host of hosts.values())try{await host.close();}catch(error){
   report.providerCleanupErrorCode??=georgiaHostSafeError(error);
   if(!report.errorCode){const first=fail(error);report.errorCode=georgiaHostSafeError(first);Object.assign(report,diagnostics(first));}
   Object.assign(report,{passed:false,completed:false,captureComplete:false,marketCoverageComplete:false});delete report.capture;
  }
  if(failure){report.errorCode??=georgiaHostSafeError(failure);Object.assign(report,diagnostics(failure),
   {passed:false,completed:false,captureComplete:false,marketCoverageComplete:false});delete report.capture;}
  signal?.removeEventListener('abort',abort);
  report.finishedAt=now();report.timing=timings();
 }
 return report;
}

export class GeorgiaHostWorkerAuthority {
 constructor({send,identity,packageSha256,binding,timeoutMs=30000}){this.send=send;this.identity=identity;this.packageSha256=packageSha256;
  if(binding){validateGeorgiaHostBinding(binding);need(same(identity,binding.identity),'native_binding');}this.sourceIds=georgiaHostSourceIds(binding);
  this.timeoutMs=timeoutMs;this.sequence=0;this.pending=null;this.queue=[];this.failure=null;}
 fail(error=Error('georgia_host_source_native_channel_closed')){this.failure??=error;
  if(this.pending){clearTimeout(this.pending.timer);this.pending.reject(this.failure);this.pending=null;}
  for(const waiting of this.queue.splice(0))waiting.reject(this.failure);}
 async verify(sourceId){if(this.failure)throw this.failure;need(sourceId===null||this.sourceIds.includes(sourceId),'native_sequence');
  const result=new Promise((resolve,reject)=>this.queue.push({sourceId,resolve,reject}));result.catch(()=>{});this.next();return result;
 }
 next(){if(this.failure||this.pending||!this.queue.length)return;
  const waiting=this.queue.shift(),{sourceId}=waiting;
  const sequence=++this.sequence,nonce=randomBytes(32).toString('hex');
  this.pending={...waiting,sequence,nonce,timer:setTimeout(()=>this.fail(Error('georgia_host_source_native_timeout')),this.timeoutMs)};
  try{Promise.resolve(this.send({kind:'authorize',sequence,nonce,sourceId,identity:this.identity,packageSha256:this.packageSha256})).catch(()=>this.fail());}
  catch{this.fail();}
 }
  receive(row){try{const pending=this.pending;need(pending&&exact(row,['kind','sequence','nonce','identity','packageSha256','allowed','checkedAt'])
   &&row.kind==='authority'&&row.sequence===pending.sequence&&row.nonce===pending.nonce&&same(row.identity,this.identity)
   &&row.packageSha256===this.packageSha256&&row.allowed===true&&georgiaHostIso(row.checkedAt),'native_response');
   clearTimeout(pending.timer);this.pending=null;pending.resolve({checkedAt:row.checkedAt});this.next();
  }catch(error){this.fail(error);throw error;}}
}

async function main(){
 const send=row=>new Promise((resolve,reject)=>process.stdout.write(JSON.stringify(row)+'\n',error=>error?reject(error):resolve()));
 const input=readline.createInterface({input:process.stdin,crlfDelay:Infinity}),life=new AbortController();let initial,authority;
 const initialPromise=new Promise((resolve,reject)=>{
  input.on('line',line=>{try{need(Buffer.byteLength(line)<=65536,'input_size');const row=JSON.parse(line);
   if(!initial){need(row?.binding,'start');validateGeorgiaHostBinding(row.binding);
    const cycle=row.binding.job==='cycle';need(exact(row,['kind','binding','packageSha256','credentials','budgetMs',...(cycle?['cycleLease']:[])])&&row.kind==='start'
    &&Number.isSafeInteger(row.budgetMs)&&row.budgetMs>0&&row.budgetMs<=GEORGIA_HOST_CAPTURE_MS,'start');
    validateGeorgiaHostCycleLease(row.binding,row.cycleLease);need(digest(row.packageSha256),'package_digest');initial=row;resolve(row);
   }else{need(authority,'early_authority');authority.receive(row);}}
   catch(error){authority?.fail(error);life.abort();reject(error);}});
  input.on('close',()=>{authority?.fail();life.abort();reject(Error('georgia_host_source_eof'));});
 });
 const start=await initialPromise;
 authority=new GeorgiaHostWorkerAuthority({send,identity:start.binding.identity,packageSha256:start.packageSha256,binding:start.binding});
 const timer=setTimeout(()=>{authority.fail(Error('georgia_host_source_deadline'));life.abort();},start.budgetMs);
 const stop=()=>{authority.fail(Error('georgia_host_source_signal'));life.abort();};process.once('SIGTERM',stop);process.once('SIGINT',stop);
 try{const report=await runGeorgiaHostCapture({binding:start.binding,packageSha256:start.packageSha256,credentials:start.credentials,cycleLease:start.cycleLease,
  nativeAuthority:id=>authority.verify(id),signal:life.signal,onProgress:value=>send({kind:'progress',value})});
  await send({kind:'worker_result',value:report});process.exitCode=report.passed?0:1;
 }finally{clearTimeout(timer);input.removeAllListeners();input.close();process.stdin.destroy();}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==3||process.argv[2]!=='--host-worker')throw Error('georgia_host_source_mode');
 main().catch(async error=>{process.stderr.write(georgiaHostSafeError(error)+'\n');process.exitCode=1;process.stdin.destroy();});
}

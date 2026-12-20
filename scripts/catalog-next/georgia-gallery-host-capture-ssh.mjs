import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {AUTOPAPA_HEADERS} from './georgia-autopapa-html.mjs';
import {checkedGeorgiaGalleryTarget} from './georgia-presentation-capture.mjs';

const MAX_BODY=4*1024*1024,MAX_HEADER=8192;
const HOST_PIN='fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c';
export const GEORGIA_GALLERY_HOST_CAPTURE_WORKERS=4;
const PARENT=Object.freeze({generationId:'gen_georgia_47780624586_1',
 manifestSha256:'017f9130f93045f906c19f486704bf27b7d8332f34c31102a817c93873a07910'});
const QUEUE_SHA='f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4';
export const galleryHostCaptureQueueResponse=value=>value?.httpStatus===503&&value.contentType==='text/html'
 &&value.bodyBytes===189&&value.bodySha256===QUEUE_SHA;
const TYPES=new Set(['text/html','application/xhtml+xml','application/json','application/ld+json','text/plain','application/octet-stream','other','missing']);
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_capture_ssh_'+code);};
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)
 &&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const quote=value=>"'"+value.replaceAll("'","'\\''")+"'";

// Native capture is a separate capability. A JSON copy of a valid parent is
// insufficient, and the historical recovery profile cannot use it.
const nativeParents=new WeakSet();
// A long queue or gallery pass must not extend the lifetime of a source.
// Bind the original timestamp once, then check immediately before each call.
export function georgiaGallerySourceGuard(observedAt,clock){
 const start=Date.parse(observedAt);
 need(typeof observedAt==='string'&&Number.isFinite(start)&&typeof clock==='function','source_clock');
 return ()=>{
  const now=clock(),age=Date.parse(now)-start;
  need(typeof now==='string'&&age>=0&&age<48*3600000,'source_expired');
 };
}
export function bindFreshGeorgiaGallery({owner,previous,source,ids,targets,now,mode}){
 need(mode==='reg-host-worker-v1','fresh_source');
 return bindNativeGallery({owner,previous,source,ids,targets,now});
}
export async function bindReplayedGeorgiaGallery({owner,previous,source,targets,now,mode,plan}){
 need(mode==='saved-source-replay-v1'&&owner?.runId!==source?.identity?.runId,'replay_source');
 const {consumeGeorgiaReplayCensus}=await import('./georgia-cycle-saved-source.mjs');
 const ids=consumeGeorgiaReplayCensus({plan,previous,source,now});
 return bindNativeGallery({owner,previous,source,ids,targets,now,replay:plan.sourceDescriptorSha256});
}
function bindNativeGallery({owner,previous,source,ids,targets,now,replay}){
 const origin=replay?source.identity:owner;
 const sha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
 const provider=source?.providerReferences?.[0];
 const age=Date.parse(now)-Date.parse(source?.sourceObservedAt);
 need(source?.kind==='georgia-provider-preserving-reference-v2'
  &&owner?.attempt==='1'&&/^[1-9]\d+$/.test(owner.runId)&&/^[a-f0-9]{40}$/.test(owner.revision)
  &&same(source.identity,origin)&&source.providerReferences?.length===1&&same(provider?.identity,origin)
  &&provider.sourceId==='autopapa_georgia_open'&&sha(provider.collectionSha256)&&sha(source.collectionSha256)
  &&age>=0&&age<48*3600000&&Date.parse(source.sourceObservedAt)>Date.parse(previous?.sourceObservedAt)
  &&sha(previous.manifestSha256)&&sha(previous.receiptSha256)
  &&/^gen_georgia_[1-9]\d*_[1-9]\d*$/.test(previous.generationId)
  &&previous.generationId!=='gen_georgia_'+owner.runId+'_'+owner.attempt,'fresh_source');
 const census=new Set(ids);
 need(Array.isArray(ids)&&ids.length>0&&ids.length===census.size&&ids.length<=source.sourceCount
  &&targets.length===ids.length&&targets.every(t=>census.delete(t.sourceOfferId))&&census.size===0,'fresh_census');
 const parent=Object.freeze({kind:replay?'georgia-replay-gallery-v1':'georgia-live-gallery-v1',
  ...(replay?{sourceDescriptorSha256:replay,sourceRunId:origin.runId,sourceRevision:origin.revision}:{}),
  generationId:previous.generationId,
  manifestSha256:previous.manifestSha256,receiptSha256:previous.receiptSha256,
  runId:owner.runId,revision:owner.revision,collectionSha256:source.collectionSha256,
  providerSha256:provider.collectionSha256,census:targets.length,targetsSha256:hash(JSON.stringify(targets))});
 nativeParents.add(parent);return parent;
}
export function galleryHostCaptureBinding(targets,workerIndex=0,parent=PARENT){
 const fresh=nativeParents.has(parent)&&targets?.length===parent.census&&hash(JSON.stringify(targets))===parent.targetsSha256;
 need(fresh||same(parent,PARENT),'parent');
 need(Array.isArray(targets)&&targets.length>0&&Number.isSafeInteger(workerIndex)
  &&workerIndex>=0&&workerIndex<GEORGIA_GALLERY_HOST_CAPTURE_WORKERS,'targets');
 const rows=targets.map(row=>{
  need(exact(row,['sourceOfferId','offerId','sourceUrl']),'target');
  const target=checkedGeorgiaGalleryTarget({sourceId:'autopapa_georgia_open',id:row.offerId,...row});
  need(target.sourceOfferId===row.sourceOfferId&&target.offerId===row.offerId&&target.sourceUrl===row.sourceUrl,'target');
  return Object.freeze({...row});
 });
 need(new Set(rows.map(row=>row.offerId)).size===rows.length&&new Set(rows.map(row=>row.sourceUrl)).size===rows.length,'targets');
 return Object.freeze({version:1,kind:'georgia-gallery-host-capture-targets-v1',
  parent:fresh?parent:PARENT,census:rows.length,targetBindingsSha256:hash(JSON.stringify(rows)),workerIndex,workers:GEORGIA_GALLERY_HOST_CAPTURE_WORKERS,targets:Object.freeze(rows)});
}
function checkedMetadata(value,targets){
 const target=targets.get(value?.offerId);
 need(exact(value,['offerId','sourceOfferId','requestUrl','httpStatus','contentType','bodyBytes','bodySha256'])
  &&target&&value.sourceOfferId===target.sourceOfferId&&value.requestUrl===target.sourceUrl
  &&Number.isInteger(value.httpStatus)&&value.httpStatus>=100&&value.httpStatus<=599&&TYPES.has(value.contentType)
  &&Number.isSafeInteger(value.bodyBytes)&&value.bodyBytes>=0&&value.bodyBytes<=MAX_BODY
  &&/^[a-f0-9]{64}$/.test(value.bodySha256??''),'response_metadata');
 return value;
}

export class GeorgiaGalleryHostCaptureSession{
 constructor(child,binding){
  this.binding=galleryHostCaptureBinding(binding.targets,binding.workerIndex,binding.parent);need(same(this.binding,binding),'binding');
  this.bindingSha256=hash(JSON.stringify(this.binding));this.targets=new Map(binding.targets.filter((_row,index)=>index%binding.workers===binding.workerIndex).map(row=>[row.offerId,row]));
  this.child=child;this.buffer=Buffer.alloc(0);this.sequence=0;this.pending=null;this.frame=null;this.failure=null;
  this.attempted=[];this.counts=new Map();this.prior=new Map();this.isReady=false;this.closing=false;
  this.ready=new Promise((resolve,reject)=>{this.readyResolve=resolve;this.readyReject=reject;});this.ready.catch(()=>{});
  this.exited=new Promise(resolve=>child.once('close',code=>{
   if(!this.closing||this.pending||this.buffer.length)this.fail(Error('georgia_gallery_capture_ssh_closed'));
   resolve(code);
  }));
  child.once('error',()=>this.fail(Error('georgia_gallery_capture_ssh_start')));
  child.stdin.on('error',()=>this.fail(Error('georgia_gallery_capture_ssh_input')));
  child.stderr.on('data',()=>{});
  child.stdout.on('data',bytes=>this.receive(bytes));
 }
 fail(error){
  this.failure??=error;this.readyReject(this.failure);
  if(this.pending){clearTimeout(this.pending.timer);this.pending.reject(this.failure);this.pending=null;}
 }
 abort(error=Error('georgia_gallery_capture_ssh_aborted')){
  this.fail(error);this.child.stdin.destroy();this.child.kill('SIGTERM');
 }
 receive(bytes){
  if(this.failure)return;
  try{
   need(bytes instanceof Uint8Array,'protocol');this.buffer=Buffer.concat([this.buffer,bytes]);
   need(this.buffer.length<=MAX_BODY+MAX_HEADER,'output_size');
   while(this.buffer.length||this.frame?.bodyBytes===0){
    need(!this.isReady||this.pending,'unsolicited_output');
    if(this.frame){
     if(this.buffer.length<this.frame.bodyBytes)return;
     const body=Buffer.from(this.buffer.subarray(0,this.frame.bodyBytes));this.buffer=this.buffer.subarray(this.frame.bodyBytes);
     need(hash(body)===this.frame.bodySha256,'body_digest');
     const pending=this.pending,metadata=this.frame;this.pending=null;this.frame=null;clearTimeout(pending.timer);
     this.prior.set(metadata.offerId,metadata);pending.resolve({...metadata,body});continue;
    }
    const newline=this.buffer.indexOf(10);
    if(newline<0){need(this.buffer.length<=MAX_HEADER,'header_size');return;}need(newline<=MAX_HEADER,'header_size');
    let row;try{row=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(this.buffer.subarray(0,newline)));}
    catch{throw Error('georgia_gallery_capture_ssh_protocol');}this.buffer=this.buffer.subarray(newline+1);
    if(!this.isReady){
     need(exact(row,['version','kind','bindingSha256'])&&row.version===1
      &&row.kind==='georgia-gallery-host-capture-ready-v1'&&row.bindingSha256===this.bindingSha256,'ready');
     this.isReady=true;this.readyResolve();continue;
    }
    const pending=this.pending;need(pending&&row?.id===pending.id&&typeof row.ok==='boolean','protocol');
    if(!row.ok){
     need(exact(row,['id','ok','error'])&&/^georgia_gallery_capture_host_(?:request_failed|response_size|response_incomplete|status|target|already_attempted|method|params|sequence|command|command_size|protocol)$/.test(row.error??''),'remote_error');
     this.pending=null;clearTimeout(pending.timer);pending.reject(Error(row.error));continue;
    }
    need(exact(row,['id','ok','result']),'protocol');
    if(pending.method==='close'){
     need(exact(row.result,['closed','attemptedRequests','attemptedOfferIdsSha256'])&&row.result.closed===true
      &&row.result.attemptedRequests===this.attempted.length
      &&row.result.attemptedOfferIdsSha256===hash(JSON.stringify(this.attempted)),'close_receipt');
     this.pending=null;this.closing=true;clearTimeout(pending.timer);pending.resolve(row.result);continue;
    }
    checkedMetadata(row.result,this.targets);need(row.result.offerId===pending.offerId,'response_binding');this.frame=row.result;
   }
  }catch(error){this.abort(error?.message?.startsWith('georgia_gallery_capture_ssh_')?error:Error('georgia_gallery_capture_ssh_protocol'));}
 }
 async write(bytes){
  need(!this.failure,'closed');
  await new Promise((resolve,reject)=>this.child.stdin.write(bytes,error=>error?reject(Error('georgia_gallery_capture_ssh_write')):resolve()));
 }
 async call(method,params={},signal){
  need(this.isReady&&!this.pending&&!this.failure&&!this.closing,'sequence');
  need(['observe','close'].includes(method),'method');need(!signal?.aborted,'cancelled');
  if(method==='observe'){
   need(exact(params,['offerId'])&&this.targets.has(params.offerId),'target');
   const count=this.counts.get(params.offerId)??0;
   need(count===0||count<5&&galleryHostCaptureQueueResponse(this.prior.get(params.offerId)),'already_attempted');
   this.counts.set(params.offerId,count+1);this.prior.delete(params.offerId);this.attempted.push(params.offerId);
  }else need(exact(params,[]),'close_scope');
  const id=++this.sequence,result=new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>this.abort(Error('georgia_gallery_capture_ssh_timeout')),40000);
   this.pending={id,method,offerId:params.offerId,resolve,reject,timer};
  });result.catch(()=>{});
  const abort=()=>this.abort(Error('georgia_gallery_capture_ssh_cancelled'));signal?.addEventListener('abort',abort,{once:true});
  try{await this.write(Buffer.from(JSON.stringify({id,method,params})+'\n'));const value=await result;if(this.failure)throw this.failure;return value;}
  catch(error){if(!/^georgia_gallery_capture_host_/.test(error?.message??''))this.abort(error);throw error;}
  finally{signal?.removeEventListener('abort',abort);}
 }
 async close(){
  if(this.failure){this.abort();throw this.failure;}
  await this.call('close');this.child.stdin.end();let timer;
  try{
   const code=await Promise.race([this.exited,new Promise((_,reject)=>{timer=setTimeout(()=>{
    const error=Error('georgia_gallery_capture_ssh_exit_timeout');this.abort(error);reject(error);
   },10000);})]);need(!this.failure&&code===0,'exit');
  }finally{clearTimeout(timer);}
 }
}

/** Every accepted target is bound, with one disjoint worker per batch slot.
 * Only the existing hash-exact queue-full response permits another attempt. */
export function createGalleryHostCaptureRequest(sessions,targets,{parent=PARENT,onSourceRequest=()=>{},checkSource=()=>{}}={}){
 const binding=galleryHostCaptureBinding(targets,0,parent),byUrl=new Map(binding.targets.map((row,index)=>[row.sourceUrl,{row,index}]));
 const byId=new Map(binding.targets.map(row=>[row.offerId,row])),counts=new Map(),prior=new Map();
 need(Array.isArray(sessions)&&sessions.length===GEORGIA_GALLERY_HOST_CAPTURE_WORKERS,'workers');
 const headers=JSON.stringify([...new Headers(AUTOPAPA_HEADERS)].sort());
 return async(url,options)=>{
  const selected=byUrl.get(url),target=selected?.row;
  need(target&&options&&typeof options==='object'&&!Array.isArray(options)
   &&Object.keys(options).every(key=>['method','headers','redirect','credentials','signal'].includes(key))
   &&options.method==='GET'&&options.redirect==='error'&&options.credentials==='omit'
   &&JSON.stringify([...new Headers(options.headers)].sort())===headers,'request_scope');
  const count=counts.get(target.offerId)??0;
  need(count===0||count<5&&galleryHostCaptureQueueResponse(prior.get(target.offerId)),'already_attempted');
  counts.set(target.offerId,count+1);prior.delete(target.offerId);
  const session=sessions[selected.index%GEORGIA_GALLERY_HOST_CAPTURE_WORKERS];
  checkSource();onSourceRequest();
  const result=await session.call('observe',{offerId:target.offerId},options.signal),{body,...metadata}=result;
  checkSource();
  checkedMetadata(metadata,byId);need(metadata.offerId===target.offerId&&body instanceof Uint8Array
   &&body.length===metadata.bodyBytes&&hash(body)===metadata.bodySha256,'response_binding');
  prior.set(target.offerId,metadata);const bytes=Buffer.from(body);
  return {status:metadata.httpStatus,url,redirected:false,headers:new Headers({'content-type':metadata.contentType}),
   body:(async function*(){yield Buffer.from(bytes);})(),arrayBuffer:async()=>Buffer.from(bytes)};
 };
}

async function joinCaptureWorkers(sessions){
  if(!sessions.length)return;
  const exited=Promise.all(sessions.map(session=>session.exited));
  const settled=async()=>{let timer;try{return await Promise.race([exited.then(()=>true),new Promise(resolve=>{
   timer=setTimeout(()=>resolve(false),10000);
  })]);}finally{clearTimeout(timer);}};
  if(!await settled()){
   for(const session of sessions)session.child.kill('SIGKILL');
   need(await settled(),'worker_shutdown_unverified');
  }
}

/** Existing pinned REG host; exact reviewed Python and target table arrive
 * over stdin. The environment contains no proxy, S3 or application secrets. */
export async function openGalleryHostCaptureWorker({root,directory,targets,workerIndex,parent=PARENT,privateKey=process.env.SSH_PRIVATE_KEY,
 spawnImpl=spawn,onSessionStarted=()=>{}}={}){
 const binding=galleryHostCaptureBinding(targets,workerIndex,parent),bound=Buffer.from(JSON.stringify(binding));
 const known=path.join(root,'docs/operations/regcloud-staging-known-hosts');
 need(hash(await fs.readFile(known))===HOST_PIN,'host_pin');
 need(typeof privateKey==='string'&&privateKey.length>0,'key_missing');
 const key=path.join(directory,'georgia-gallery-host-capture-key-'+workerIndex);await fs.writeFile(key,privateKey+'\n',{mode:0o600,flag:'wx'});
 let session;
 try{
  const program=await fs.readFile(path.join(root,'scripts/catalog-next/georgia-gallery-host-capture-host.py'));
  need(program.length>0&&program.length<=128*1024,'program_size');
  const bootstrap='import hashlib,json,sys;raw=sys.stdin.buffer.read('+program.length+');assert len(raw)=='+program.length
   +';assert hashlib.sha256(raw).hexdigest()=='+quote(hash(program))
   +';bound=sys.stdin.buffer.read('+bound.length+');assert len(bound)=='+bound.length
   +';assert hashlib.sha256(bound).hexdigest()=='+quote(hash(bound))
   +';scope={"__name__":"__main__","BOUND_CAPTURE":json.loads(bound),"BOUND_CAPTURE_SHA256":'+quote(hash(bound))
   +(nativeParents.has(binding.parent)?',"LIVE_PARENT_SHA256":'+quote(hash(JSON.stringify(binding.parent))):'')
   +'};exec(compile(raw,"<exact-georgia-gallery-capture>","exec"),scope)';
  const command='/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -c '+quote(bootstrap);
  const args=['-F','/dev/null','-T','-i',key,'-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','ForwardAgent=no',
   '-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+known,'-o','GlobalKnownHostsFile=/dev/null','-o','UpdateHostKeys=no',
   '-o','ConnectTimeout=10','-o','ClearAllForwardings=yes','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=3',
   'root@151.248.113.177',command];
  onSessionStarted();const child=spawnImpl('/usr/bin/ssh',args,{env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});
  session=new GeorgiaGalleryHostCaptureSession(child,binding);
  const timer=setTimeout(()=>session.abort(Error('georgia_gallery_capture_ssh_start_timeout')),30000);
  try{await session.write(Buffer.concat([program,bound]));await session.ready;return session;}finally{clearTimeout(timer);}
 }catch(error){
  if(session){session.abort(error);await joinCaptureWorkers([session]);}
  throw error;
 }
 finally{await fs.rm(key,{force:true});}
}

/** Four isolated source-only workers. No S3, catalog, publication or arbitrary
 * SSH command capability is included in the returned pool. */
export async function openGeorgiaGalleryHostCaptureSsh({root,directory,targets,parent=PARENT,privateKey,onSessionStarted=()=>{},
 onSourceRequest=()=>{},checkSource=()=>{},spawnImpl=spawn}={}){
 const binding=galleryHostCaptureBinding(targets,0,parent),sessions=[];let closing;
 const close=()=>closing??=(async()=>{
  const results=await Promise.allSettled(sessions.map(session=>session.close()));
  const failure=results.find(row=>row.status==='rejected');
  if(!failure)return Object.freeze({workersSettled:true,transportCloseVerified:true});
  // A failed protocol close must never discard already durable source bodies.
  // First terminate all remaining workers and observe every child exit. Only
  // then may the controller retain a strictly incomplete private receipt.
  for(const session of sessions)if(session.failure||!session.closing)session.abort();
  await joinCaptureWorkers(sessions);
  const message=failure.reason?.message??'';
  const transportCloseErrorCode=/^georgia_gallery_capture_(?:ssh|host)_[a-z_]+$/.test(message)
   ?message:'georgia_gallery_capture_ssh_close_failed';
  return Object.freeze({workersSettled:true,transportCloseVerified:false,transportCloseErrorCode});
 })();
 try{
  for(let workerIndex=0;workerIndex<GEORGIA_GALLERY_HOST_CAPTURE_WORKERS;workerIndex++)
   sessions.push(await openGalleryHostCaptureWorker({root,directory,targets:binding.targets,workerIndex,parent,privateKey,spawnImpl,onSessionStarted}));
  return Object.freeze({request:createGalleryHostCaptureRequest(sessions,binding.targets,{parent,onSourceRequest,checkSource}),close,
   get operational(){return !closing&&sessions.length===GEORGIA_GALLERY_HOST_CAPTURE_WORKERS
    &&sessions.every(session=>session.isReady&&!session.failure&&!session.closing&&!session.child.killed);}});
 }catch(error){
  for(const session of sessions)session.abort();
  await joinCaptureWorkers(sessions);
  throw error;
 }
}

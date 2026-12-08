import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {AUTOPAPA_HEADERS} from './georgia-autopapa-html.mjs';
import {checkedGeorgiaGalleryTarget} from './georgia-presentation-capture.mjs';

const MAX_BODY=4*1024*1024,MAX_HEADER=8192;
const HOST_PIN='fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c';
export const GEORGIA_GALLERY_HOST_CAPTURE_SHA='9b6e1df4d8cfb57c98cde382aa6d18ccd348d5888b58c8adc00b7e5a1d775c98';
const TYPES=new Set(['text/html','application/xhtml+xml','application/json','application/ld+json','text/plain','application/octet-stream','other','missing']);
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_observation_ssh_'+code);};
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)
 &&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const quote=value=>"'"+value.replaceAll("'","'\\''")+"'";

export function galleryHostObservationBinding(targets){
 need(Array.isArray(targets)&&targets.length===4,'targets');
 const rows=targets.map(row=>{
  need(exact(row,['sourceOfferId','offerId','sourceUrl']),'target');
  const target=checkedGeorgiaGalleryTarget({sourceId:'autopapa_georgia_open',id:row.offerId,...row});
  need(target.sourceOfferId===row.sourceOfferId&&target.offerId===row.offerId&&target.sourceUrl===row.sourceUrl,'target');
  return Object.freeze({...row});
 });
 need(new Set(rows.map(row=>row.offerId)).size===4&&new Set(rows.map(row=>row.sourceUrl)).size===4,'targets');
 return Object.freeze({version:1,kind:'georgia-gallery-host-observation-targets-v1',
  captureManifestSha256:GEORGIA_GALLERY_HOST_CAPTURE_SHA,targets:Object.freeze(rows)});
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

export class GeorgiaGalleryHostObservationSession{
 constructor(child,binding){
  this.binding=galleryHostObservationBinding(binding.targets);need(same(this.binding,binding),'binding');
  this.bindingSha256=hash(JSON.stringify(this.binding));this.targets=new Map(binding.targets.map(row=>[row.offerId,row]));
  this.child=child;this.buffer=Buffer.alloc(0);this.sequence=0;this.pending=null;this.frame=null;this.failure=null;
  this.attempted=[];this.isReady=false;this.closing=false;
  this.ready=new Promise((resolve,reject)=>{this.readyResolve=resolve;this.readyReject=reject;});this.ready.catch(()=>{});
  this.exited=new Promise(resolve=>child.once('close',code=>{
   if(!this.closing||this.pending||this.buffer.length)this.fail(Error('georgia_gallery_observation_ssh_closed'));
   resolve(code);
  }));
  child.once('error',()=>this.fail(Error('georgia_gallery_observation_ssh_start')));
  child.stdin.on('error',()=>this.fail(Error('georgia_gallery_observation_ssh_input')));
  child.stderr.on('data',()=>{});
  child.stdout.on('data',bytes=>this.receive(bytes));
 }
 fail(error){
  this.failure??=error;this.readyReject(this.failure);
  if(this.pending){clearTimeout(this.pending.timer);this.pending.reject(this.failure);this.pending=null;}
 }
 abort(error=Error('georgia_gallery_observation_ssh_aborted')){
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
     pending.resolve({...metadata,body});continue;
    }
    const newline=this.buffer.indexOf(10);
    if(newline<0){need(this.buffer.length<=MAX_HEADER,'header_size');return;}need(newline<=MAX_HEADER,'header_size');
    let row;try{row=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(this.buffer.subarray(0,newline)));}
    catch{throw Error('georgia_gallery_observation_ssh_protocol');}this.buffer=this.buffer.subarray(newline+1);
    if(!this.isReady){
     need(exact(row,['version','kind','bindingSha256'])&&row.version===1
      &&row.kind==='georgia-gallery-host-observation-ready-v1'&&row.bindingSha256===this.bindingSha256,'ready');
     this.isReady=true;this.readyResolve();continue;
    }
    const pending=this.pending;need(pending&&row?.id===pending.id&&typeof row.ok==='boolean','protocol');
    if(!row.ok){
     need(exact(row,['id','ok','error'])&&/^georgia_gallery_observation_host_(?:request_failed|response_size|response_incomplete|status|target|already_attempted|method|params|sequence|command|command_size|protocol)$/.test(row.error??''),'remote_error');
     this.pending=null;clearTimeout(pending.timer);pending.reject(Error(row.error));continue;
    }
    need(exact(row,['id','ok','result']),'protocol');
    if(pending.method==='close'){
     need(exact(row.result,['closed','attemptedOfferIds'])&&row.result.closed===true
      &&same(row.result.attemptedOfferIds,this.attempted),'close_receipt');
     this.pending=null;this.closing=true;clearTimeout(pending.timer);pending.resolve(row.result);continue;
    }
    checkedMetadata(row.result,this.targets);need(row.result.offerId===pending.offerId,'response_binding');this.frame=row.result;
   }
  }catch(error){this.abort(error?.message?.startsWith('georgia_gallery_observation_ssh_')?error:Error('georgia_gallery_observation_ssh_protocol'));}
 }
 async write(bytes){
  need(!this.failure,'closed');
  await new Promise((resolve,reject)=>this.child.stdin.write(bytes,error=>error?reject(Error('georgia_gallery_observation_ssh_write')):resolve()));
 }
 async call(method,params={},signal){
  need(this.isReady&&!this.pending&&!this.failure&&!this.closing,'sequence');
  need(['observe','close'].includes(method),'method');need(!signal?.aborted,'cancelled');
  if(method==='observe'){
   need(exact(params,['offerId'])&&this.targets.has(params.offerId),'target');
   need(!this.attempted.includes(params.offerId),'already_attempted');this.attempted.push(params.offerId);
  }else need(exact(params,[]),'close_scope');
  const id=++this.sequence,result=new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>this.abort(Error('georgia_gallery_observation_ssh_timeout')),40000);
   this.pending={id,method,offerId:params.offerId,resolve,reject,timer};
  });result.catch(()=>{});
  const abort=()=>this.abort(Error('georgia_gallery_observation_ssh_cancelled'));signal?.addEventListener('abort',abort,{once:true});
  try{await this.write(Buffer.from(JSON.stringify({id,method,params})+'\n'));const value=await result;if(this.failure)throw this.failure;return value;}
  catch(error){if(!/^georgia_gallery_observation_host_/.test(error?.message??''))this.abort(error);throw error;}
  finally{signal?.removeEventListener('abort',abort);}
 }
 async close(){
  if(this.failure){this.abort();throw this.failure;}
  await this.call('close');this.child.stdin.end();let timer;
  try{
   const code=await Promise.race([this.exited,new Promise((_,reject)=>{timer=setTimeout(()=>{
    const error=Error('georgia_gallery_observation_ssh_exit_timeout');this.abort(error);reject(error);
   },10000);})]);need(!this.failure&&code===0,'exit');
  }finally{clearTimeout(timer);}
 }
}

/** Only the four prebound saved URLs. Each successful or failed attempt is
 * consumed once; caller headers, redirects, cookies and retries cannot expand it. */
export function createGalleryHostObservationRequest(session,targets){
 const binding=galleryHostObservationBinding(targets),byUrl=new Map(binding.targets.map(row=>[row.sourceUrl,row]));
 const byId=new Map(binding.targets.map(row=>[row.offerId,row])),attempted=new Set();
 const headers=JSON.stringify([...new Headers(AUTOPAPA_HEADERS)].sort());
 return async(url,options)=>{
  const target=byUrl.get(url);
  need(target&&options&&typeof options==='object'&&!Array.isArray(options)
   &&Object.keys(options).every(key=>['method','headers','redirect','credentials','signal'].includes(key))
   &&options.method==='GET'&&options.redirect==='error'&&options.credentials==='omit'
   &&options.body===undefined&&JSON.stringify([...new Headers(options.headers)].sort())===headers,'request_scope');
  need(!attempted.has(target.offerId),'already_attempted');attempted.add(target.offerId);
  const result=await session.call('observe',{offerId:target.offerId},options.signal),{body,...metadata}=result;
  checkedMetadata(metadata,byId);need(metadata.offerId===target.offerId&&body instanceof Uint8Array
   &&body.length===metadata.bodyBytes&&hash(body)===metadata.bodySha256,'response_binding');
  const bytes=Buffer.from(body);
  return {status:metadata.httpStatus,url,redirected:false,headers:new Headers({'content-type':metadata.contentType}),
   arrayBuffer:async()=>Buffer.from(bytes)};
 };
}

/** Existing pinned REG host; exact reviewed Python and target table arrive
 * over stdin. The environment contains no proxy, S3 or application secrets. */
export async function openGalleryHostObservationSsh({root,directory,targets,privateKey=process.env.SSH_PRIVATE_KEY,spawnImpl=spawn}={}){
 const binding=galleryHostObservationBinding(targets),bound=Buffer.from(JSON.stringify(binding));
 const known=path.join(root,'docs/operations/regcloud-staging-known-hosts');
 need(hash(await fs.readFile(known))===HOST_PIN,'host_pin');
 need(typeof privateKey==='string'&&privateKey.length>0,'key_missing');
 const key=path.join(directory,'georgia-gallery-host-observation-key');await fs.writeFile(key,privateKey+'\n',{mode:0o600,flag:'wx'});
 let session;
 try{
  const program=await fs.readFile(path.join(root,'scripts/catalog-next/georgia-gallery-host-observation-host.py'));
  need(program.length>0&&program.length<=128*1024,'program_size');
  const bootstrap='import hashlib,json,sys;raw=sys.stdin.buffer.read('+program.length+');assert len(raw)=='+program.length
   +';assert hashlib.sha256(raw).hexdigest()=='+quote(hash(program))
   +';bound=sys.stdin.buffer.read('+bound.length+');assert len(bound)=='+bound.length
   +';assert hashlib.sha256(bound).hexdigest()=='+quote(hash(bound))
   +';scope={"__name__":"__main__","BOUND_OBSERVATION":json.loads(bound),"BOUND_OBSERVATION_SHA256":'+quote(hash(bound))
   +'};exec(compile(raw,"<exact-georgia-gallery-observation>","exec"),scope)';
  const command='/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -c '+quote(bootstrap);
  const args=['-F','/dev/null','-T','-i',key,'-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','ForwardAgent=no',
   '-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+known,'-o','GlobalKnownHostsFile=/dev/null','-o','UpdateHostKeys=no',
   '-o','ConnectTimeout=10','-o','ClearAllForwardings=yes','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=3',
   'root@151.248.113.177',command];
  const child=spawnImpl('/usr/bin/ssh',args,{env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});
  session=new GeorgiaGalleryHostObservationSession(child,binding);
  const timer=setTimeout(()=>session.abort(Error('georgia_gallery_observation_ssh_start_timeout')),30000);
  try{await session.write(Buffer.concat([program,bound]));await session.ready;return session;}finally{clearTimeout(timer);}
 }catch(error){session?.abort(error);throw error;}
 finally{await fs.rm(key,{force:true});}
}

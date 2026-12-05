import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {MYAUTO_MODERN_RESOURCES,MYAUTO_MODERN_SOURCE_ID} from './georgia-myauto-modern-scope.mjs';

const MAX_BODY=32*1024*1024,MAX_HEADER=8192;
const HOST_PIN='fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c';
const CONTENT_TYPES=new Set(['text/html','application/xhtml+xml','application/json','application/ld+json',
  'text/plain','application/octet-stream','application/javascript','text/javascript','application/x-javascript','other','missing']);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_myauto_modern_ssh_'+code);};
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)
  &&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const quote=value=>"'"+value.replaceAll("'","'\\''")+"'";
const knownResource=id=>MYAUTO_MODERN_RESOURCES.find(source=>source.resourceId===id);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

/** The SSH process has only observe(resourceId) and close capabilities. Response
 * framing validates metadata and raw bytes; it never decodes source bodies. */
export class MyAutoModernSshSession {
  constructor(child) {
    this.child=child;this.buffer=Buffer.alloc(0);this.sequence=0;this.pending=null;this.frame=null;
    this.failure=null;this.attempted=[];this.isReady=false;this.closing=false;this.exitCode=null;
    this.ready=new Promise((resolve,reject)=>{this.readyResolve=resolve;this.readyReject=reject;});this.ready.catch(()=>{});
    this.exited=new Promise(resolve=>child.once('close',code=>{
      this.exitCode=code;if(!this.closing||this.pending||this.buffer.length)this.fail(Error('georgia_myauto_modern_ssh_closed'));
      resolve(code);
    }));
    child.once('error',()=>this.fail(Error('georgia_myauto_modern_ssh_start')));
    child.stdin.on('error',()=>this.fail(Error('georgia_myauto_modern_ssh_input')));
    child.stderr.on('data',()=>{});
    child.stdout.on('data',bytes=>this.receive(bytes));
  }
  fail(error) {
    this.failure??=error;this.readyReject(this.failure);
    if(this.pending){clearTimeout(this.pending.timer);this.pending.reject(this.failure);this.pending=null;}
  }
  abort(error=Error('georgia_myauto_modern_ssh_aborted')) {
    this.fail(error);this.child.stdin.destroy();this.child.kill('SIGTERM');
  }
  receive(bytes) {
    if(this.failure)return;
    try {
      need(bytes instanceof Uint8Array,'protocol');this.buffer=Buffer.concat([this.buffer,bytes]);
      need(this.buffer.length<=MAX_BODY+MAX_HEADER,'output_size');
      while(this.buffer.length||this.frame?.bodyBytes===0) {
        need(!this.isReady||this.pending,'unsolicited_output');
        if(this.frame) {
          if(this.buffer.length<this.frame.bodyBytes)return;
          const body=Buffer.from(this.buffer.subarray(0,this.frame.bodyBytes));
          this.buffer=this.buffer.subarray(this.frame.bodyBytes);
          need(hash(body)===this.frame.bodySha256,'body_digest');
          const pending=this.pending,metadata=this.frame;this.pending=null;this.frame=null;clearTimeout(pending.timer);
          pending.resolve({...metadata,body});continue;
        }
        const newline=this.buffer.indexOf(10);
        if(newline<0){need(this.buffer.length<=MAX_HEADER,'header_size');return;}
        need(newline<=MAX_HEADER,'header_size');
        let row;try{row=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(this.buffer.subarray(0,newline)));}
        catch{throw Error('georgia_myauto_modern_ssh_protocol');}
        this.buffer=this.buffer.subarray(newline+1);
        if(!this.isReady) {
          need(exact(row,['version','kind'])&&row.version===1&&row.kind==='georgia-myauto-modern-host-ready-v1','ready');
          this.isReady=true;this.readyResolve();continue;
        }
        const pending=this.pending;need(pending&&row?.id===pending.id&&typeof row.ok==='boolean','protocol');
        if(!row.ok) {
          need(exact(row,['id','ok','error'])&&typeof row.error==='string'
            &&/^georgia_myauto_modern_host_(?:request_failed|response_size|response_incomplete|status|source|already_attempted|method|params|sequence|command|command_size|locations|resource_order|protocol)$/.test(row.error),'remote_error');
          this.pending=null;clearTimeout(pending.timer);pending.reject(Error(row.error));continue;
        }
        need(exact(row,['id','ok','result']),'protocol');
        if(pending.method==='close') {
          need(exact(row.result,['closed','attemptedResources'])&&row.result.closed===true
            &&same(row.result.attemptedResources,this.attempted),'close_receipt');
          this.pending=null;this.closing=true;clearTimeout(pending.timer);pending.resolve(row.result);continue;
        }
        const value=row.result;
        need(exact(value,['sourceId','resourceId','resourceSequence','requestUrl','httpStatus','contentType','contentEncoding','locations','bodyBytes','bodySha256'])
          &&value.sourceId===MYAUTO_MODERN_SOURCE_ID&&value.resourceId===pending.resourceId
          &&value.resourceSequence===knownResource(pending.resourceId).sequence&&value.requestUrl===knownResource(pending.resourceId).url
          &&['identity','gzip','br','deflate','other','missing'].includes(value.contentEncoding)&&Number.isInteger(value.httpStatus)&&value.httpStatus>=100&&value.httpStatus<=599
          &&CONTENT_TYPES.has(value.contentType)&&Array.isArray(value.locations)&&value.locations.length<=4
          &&value.locations.every(v=>typeof v==='string'&&v.length<=8192&&!/[\x00-\x1f\x7f]/.test(v))&&Number.isSafeInteger(value.bodyBytes)&&value.bodyBytes>=0&&value.bodyBytes<=MAX_BODY
          &&typeof value.bodySha256==='string'&&/^[a-f0-9]{64}$/.test(value.bodySha256),'response_metadata');
        this.frame=value;
      }
    } catch(error) {this.abort(error?.message?.startsWith('georgia_myauto_modern_ssh_')?error:Error('georgia_myauto_modern_ssh_protocol'));}
  }
  async write(bytes) {
    need(!this.failure,'closed');
    await new Promise((resolve,reject)=>this.child.stdin.write(bytes,error=>error?reject(Error('georgia_myauto_modern_ssh_write')):resolve()));
  }
  async call(method,resourceId,signal) {
    need(this.isReady&&!this.pending&&!this.failure&&!this.closing,'sequence');
    need(method==='observe'&&knownResource(resourceId)||method==='close'&&resourceId===undefined,'method');
    need(!signal?.aborted,'cancelled');
    if(method==='observe') {need(!this.attempted.includes(resourceId),'already_attempted');
      need(MYAUTO_MODERN_RESOURCES[this.attempted.length]?.resourceId===resourceId,'resource_order');this.attempted.push(resourceId);}
    const id=++this.sequence;
    const result=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>this.abort(Error('georgia_myauto_modern_ssh_timeout')),40000);
      this.pending={id,method,resourceId,resolve,reject,timer};
    });result.catch(()=>{});
    const abort=()=>this.abort(Error('georgia_myauto_modern_ssh_cancelled'));
    signal?.addEventListener('abort',abort,{once:true});
    try {
      await this.write(Buffer.from(JSON.stringify({id,method,params:method==='observe'?{resourceId}:{}})+'\n'));
      const value=await result;if(this.failure)throw this.failure;return value;
    } catch(error) {
      // Ordinary, bounded remote request failures consume the only permitted
      // resource attempt; uncertain transport/protocol failures end the session.
      if(!/^georgia_myauto_modern_host_/.test(error?.message??''))this.abort(error);
      throw error;
    } finally {signal?.removeEventListener('abort',abort);}
  }
  async close() {
    if(this.failure){this.abort();throw this.failure;}
    await this.call('close');this.child.stdin.end();
    let timer;
    try {
      const code=await Promise.race([this.exited,new Promise((_,reject)=>{timer=setTimeout(()=>{
        const error=Error('georgia_myauto_modern_ssh_exit_timeout');this.abort(error);reject(error);
      },10000);})]);
      need(!this.failure&&code===0,'exit');
    } finally {clearTimeout(timer);}
  }
}

/** Exact same public URL/header contract as the retained-response observer.
 * No caller-selected host, alternate URL, cookie or body crosses SSH. */
export function createMyAutoModernRequest(session) {
  need(session&&typeof session.call==='function','session');
  const requested=new Set();
  return async(url,options)=>{
    const source=MYAUTO_MODERN_RESOURCES.find(value=>value.url===url);
    need(source&&options?.method==='GET'&&options.body===undefined&&options.redirect==='manual'
      &&options.credentials==='omit'&&options.cache===source.cache,'request_scope');
    need(same([...new Headers(options.headers)],[...new Headers(source.headers)]),'request_headers');
    need(!requested.has(source.resourceId),'already_attempted');
    need(MYAUTO_MODERN_RESOURCES[requested.size]?.resourceId===source.resourceId,'resource_order');requested.add(source.resourceId);
    const response=await session.call('observe',source.resourceId,options.signal);
    need(response?.sourceId===MYAUTO_MODERN_SOURCE_ID&&response.resourceId===source.resourceId
      &&response.resourceSequence===source.sequence&&response.requestUrl===source.url
      &&['identity','gzip','br','deflate','other','missing'].includes(response.contentEncoding)&&response.body instanceof Uint8Array
      &&response.body.length===response.bodyBytes&&response.bodyBytes<=MAX_BODY&&hash(response.body)===response.bodySha256
      &&Number.isInteger(response.httpStatus)&&response.httpStatus>=100&&response.httpStatus<=599
      &&CONTENT_TYPES.has(response.contentType)&&Array.isArray(response.locations)&&response.locations.length<=4
      &&response.locations.every(v=>typeof v==='string'&&v.length<=8192&&!/[\x00-\x1f\x7f]/.test(v)),'response_binding');
    const bytes=Buffer.from(response.body),headers=new Headers();
    if(response.contentType!=='missing')headers.set('content-type',response.contentType);
    if(response.contentEncoding!=='missing')headers.set('content-encoding',response.contentEncoding);
    return {status:response.httpStatus,headers,locationValues:[...response.locations],redirected:false,url:source.url,arrayBuffer:async()=>Buffer.from(bytes)};
  };
}

/** Fixed accepted host pin, isolated environment, exact committed Python bytes.
 * This executable exposes no runtime, containers, nginx or catalog operation. */
export async function openMyAutoModernSsh({root,directory,privateKey=process.env.SSH_PRIVATE_KEY,spawnImpl=spawn}={}) {
  const known=path.join(root,'docs/operations/regcloud-staging-known-hosts');
  need(hash(await fs.readFile(known))===HOST_PIN,'host_pin');
  need(typeof privateKey==='string'&&privateKey.length>0,'key_missing');
  const key=path.join(directory,'georgia-myauto-modern-ssh-key');
  await fs.writeFile(key,privateKey+'\n',{mode:0o600,flag:'wx'});
  let session;
  try {
    const program=await fs.readFile(path.join(root,'scripts/catalog-next/georgia-myauto-modern-host.py'));
    need(program.length>0&&program.length<=128*1024,'program_size');
    const bootstrap=`import hashlib,sys;raw=sys.stdin.buffer.read(${program.length});assert len(raw)==${program.length};assert hashlib.sha256(raw).hexdigest()=='${hash(program)}';exec(compile(raw,'<exact-georgia-myauto-modern>','exec'))`;
    const command='/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -c '+quote(bootstrap);
    const args=['-F','/dev/null','-T','-i',key,'-o','BatchMode=yes','-o','IdentitiesOnly=yes',
      '-o','ForwardAgent=no','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+known,
      '-o','GlobalKnownHostsFile=/dev/null','-o','UpdateHostKeys=no','-o','ConnectTimeout=10',
      '-o','ClearAllForwardings=yes','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=3',
      'root@151.248.113.177',command];
    const child=spawnImpl('/usr/bin/ssh',args,{env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});
    session=new MyAutoModernSshSession(child);
    const timer=setTimeout(()=>session.abort(Error('georgia_myauto_modern_ssh_start_timeout')),30000);
    try{await session.write(program);await session.ready;return session;}finally{clearTimeout(timer);}
  } catch(error) {session?.abort(error);throw error;}
  finally {await fs.rm(key,{force:true});}
}

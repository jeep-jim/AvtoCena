import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {autoPapaSourceUrl,AUTOPAPA_HEADERS} from './georgia-autopapa-html.mjs';
import {AUTOPAPA_QUEUE_FULL_RETRY_PROFILE,AUTOPAPA_QUEUE_FULL_RETRY_POLICY,AUTOPAPA_HOST_GET_TIMEOUT_MS,
  AUTOPAPA_HOST_TRANSPORT_ERRORS} from './georgia-provider-capture.mjs';

const MAX_BODY=32*1024*1024,MAX_HEADER=8192;
const HOST_PIN='fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c';
const CONTENT_TYPES=new Set(['text/html','application/xhtml+xml','application/json','application/ld+json',
  'text/plain','application/octet-stream','other','missing']);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_autopapa_provider_ssh_'+code);};
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)
  &&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const quote=value=>"'"+value.replaceAll("'","'\\''")+"'";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const transientStatuses=new Set([502,503,504]);
const checkedRetryProfile=value=>{need(value===undefined||value===AUTOPAPA_QUEUE_FULL_RETRY_PROFILE,'retry_profile');return value;};
const retryPolicy=(value,profile)=>{
  const exact=AUTOPAPA_QUEUE_FULL_RETRY_POLICY.exactBody;
  return profile===AUTOPAPA_QUEUE_FULL_RETRY_PROFILE&&value.httpStatus===exact.httpStatus&&value.contentType===exact.contentType
    &&value.bodyBytes===exact.bytes&&value.bodySha256===exact.sha256?exact:AUTOPAPA_QUEUE_FULL_RETRY_POLICY.generic;
};
const mayRetry=(value,profile)=>transientStatuses.has(value.httpStatus)&&value.attemptNumber<retryPolicy(value,profile).maximumAttemptsPerPage;

function validateResponse(value,retryProfile) {
  checkedRetryProfile(retryProfile);const maximum=retryProfile===AUTOPAPA_QUEUE_FULL_RETRY_PROFILE?5:3;
  need(exact(value,['sourceId','pageNumber','attemptNumber','requestSequence','requestUrl','httpStatus','contentType','bodyBytes','bodySha256'])
    &&value.sourceId==='autopapa_georgia_open'&&Number.isSafeInteger(value.pageNumber)&&value.pageNumber>0
    &&Number.isSafeInteger(value.requestSequence)&&value.requestSequence>0&&Number.isInteger(value.attemptNumber)&&value.attemptNumber>=1&&value.attemptNumber<=maximum
    &&value.requestUrl===autoPapaSourceUrl(value.pageNumber)
    &&Number.isInteger(value.httpStatus)&&value.httpStatus>=100&&value.httpStatus<=599&&CONTENT_TYPES.has(value.contentType)
    &&Number.isSafeInteger(value.bodyBytes)&&value.bodyBytes>=0&&value.bodyBytes<=MAX_BODY
    &&typeof value.bodySha256==='string'&&/^[a-f0-9]{64}$/.test(value.bodySha256),'response_metadata');return value;
}
const metadataHash=(value,profile)=>hash(Buffer.from(JSON.stringify(validateResponse(value,profile))+'\n'));

/** Fixed public2015 pages only, with digest-bound attempts. The host separately
 * enforces the transient-status bounds and elapsed retry delay. Neither side
 * follows an alternate URL or interprets an HTTP failure as an empty page. */
export class GeorgiaAutoPapaProviderSshSession {
  constructor(child,{retryProfile}={}) {
    Object.defineProperty(this,'retryProfile',{value:checkedRetryProfile(retryProfile),enumerable:true});
    this.child=child;this.buffer=Buffer.alloc(0);this.sequence=0;this.pending=null;this.frame=null;
    this.failure=null;this.attempted=0;this.isReady=false;this.closing=false;this.exitCode=null;
    this.ready=new Promise((resolve,reject)=>{this.readyResolve=resolve;this.readyReject=reject;});this.ready.catch(()=>{});
    this.exited=new Promise(resolve=>child.once('close',code=>{
      this.exitCode=code;if(!this.closing||this.pending||this.buffer.length)this.fail(Error('georgia_autopapa_provider_ssh_closed'));
      resolve(code);
    }));
    child.once('error',()=>this.fail(Error('georgia_autopapa_provider_ssh_start')));
    child.stdin.on('error',()=>this.fail(Error('georgia_autopapa_provider_ssh_input')));
    child.stderr.on('data',()=>{});
    child.stdout.on('data',bytes=>this.receive(bytes));
  }
  fail(error) {
    this.failure??=error;this.readyReject(this.failure);
    if(this.pending){clearTimeout(this.pending.timer);this.pending.reject(this.failure);this.pending=null;}
  }
  abort(error=Error('georgia_autopapa_provider_ssh_aborted')) {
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
        catch{throw Error('georgia_autopapa_provider_ssh_protocol');}
        this.buffer=this.buffer.subarray(newline+1);
        if(!this.isReady) {
          const keys=['version','kind',...(this.retryProfile===undefined?[]:['retryProfile'])];
          need(exact(row,keys)&&row.version===2&&row.kind==='georgia-autopapa-provider-host-ready-v2'
            &&(this.retryProfile===undefined||row.retryProfile===this.retryProfile),'ready');
          this.isReady=true;this.readyResolve();continue;
        }
        const pending=this.pending;need(pending&&row?.id===pending.id&&typeof row.ok==='boolean','protocol');
        if(!row.ok) {
          need(exact(row,['id','ok','error'])&&typeof row.error==='string'
            &&(AUTOPAPA_HOST_TRANSPORT_ERRORS.includes(row.error)
              ||/^georgia_autopapa_provider_host_(?:request_failed|response_size|status|page|already_failed|page_sequence|request_sequence|retry_sequence|retry_delay|binding|previous_response|method|params|sequence|command|command_size|protocol)$/.test(row.error)),'remote_error');
          this.pending=null;clearTimeout(pending.timer);pending.reject(Error(row.error));continue;
        }
        need(exact(row,['id','ok','result']),'protocol');
        if(pending.method==='close') {
          need(exact(row.result,['closed','attemptedRequests'])&&row.result.closed===true
            &&row.result.attemptedRequests===this.attempted,'close_receipt');
          this.pending=null;this.closing=true;clearTimeout(pending.timer);pending.resolve(row.result);continue;
        }
        const value=row.result;
        validateResponse(value,this.retryProfile);need(value.pageNumber===pending.pageNumber&&value.attemptNumber===pending.attemptNumber
          &&value.requestSequence===pending.requestSequence,'response_binding');
        this.frame=value;
      }
    } catch(error) {this.abort(error?.message?.startsWith('georgia_autopapa_provider_ssh_')?error:Error('georgia_autopapa_provider_ssh_protocol'));}
  }
  async write(bytes) {
    need(!this.failure,'closed');
    await new Promise((resolve,reject)=>this.child.stdin.write(bytes,error=>error?reject(Error('georgia_autopapa_provider_ssh_write')):resolve()));
  }
  async call(method,params={},signal) {
    need(this.isReady&&!this.pending&&!this.failure&&!this.closing,'sequence');
    need(['getPage','close'].includes(method),'method');need(!signal?.aborted,'cancelled');
    if(method==='getPage') {
      need(!this.pageFailed,'source_failed');
      need(exact(params,['pageNumber','attemptNumber','requestSequence','previousBodySha256','previousMetadataSha256'])
        &&Number.isSafeInteger(params.pageNumber)&&params.pageNumber>0&&params.requestSequence===this.attempted+1,'page_scope');
      if(this.attempted===0)need(params.pageNumber===1&&params.attemptNumber===1&&params.previousBodySha256===null&&params.previousMetadataSha256===null,'binding');
      else {
        const previous=this.lastResponse;need(previous&&params.previousBodySha256===previous.bodySha256
          &&params.previousMetadataSha256===metadataHash(previous,this.retryProfile),'binding');
        if(previous.httpStatus===200)need(params.pageNumber===previous.pageNumber+1&&params.attemptNumber===1,'page_scope');
        else need(mayRetry(previous,this.retryProfile)&&params.pageNumber===previous.pageNumber
          &&params.attemptNumber===previous.attemptNumber+1,'retry_scope');
      }
      this.attempted++;
    } else need(exact(params,[]),'close_scope');
    const id=++this.sequence;
    const result=new Promise((resolve,reject)=>{
      const timeoutMs=method==='getPage'&&this.retryProfile===AUTOPAPA_QUEUE_FULL_RETRY_PROFILE
        ?AUTOPAPA_HOST_GET_TIMEOUT_MS+15_000:40_000;
      const timer=setTimeout(()=>this.abort(Error('georgia_autopapa_provider_ssh_timeout')),timeoutMs);
      this.pending={id,method,pageNumber:params.pageNumber,attemptNumber:params.attemptNumber,requestSequence:params.requestSequence,resolve,reject,timer};
    });result.catch(()=>{});
    const abort=()=>this.abort(Error('georgia_autopapa_provider_ssh_cancelled'));
    signal?.addEventListener('abort',abort,{once:true});
    try {
      await this.write(Buffer.from(JSON.stringify({id,method,params})+'\n'));
      const value=await result;if(this.failure)throw this.failure;
      if(method==='getPage'){const {body,...metadata}=value;this.lastResponse=metadata;}return value;
    } catch(error) {
      // Unknown transport/protocol failure is terminal. An ordinary retained
      // 502/503/504 is a successful binary response; only the controller may
      // request its next bounded attempt after saving and inspecting it.
      if(method==='getPage')this.pageFailed=true;
      if(!/^georgia_autopapa_provider_host_/.test(error?.message??''))this.abort(error);
      throw error;
    } finally {signal?.removeEventListener('abort',abort);}
  }
  async close() {
    if(this.failure){this.abort();throw this.failure;}
    await this.call('close');this.child.stdin.end();
    let timer;
    try {
      const code=await Promise.race([this.exited,new Promise((_,reject)=>{timer=setTimeout(()=>{
        const error=Error('georgia_autopapa_provider_ssh_exit_timeout');this.abort(error);reject(error);
      },10000);})]);
      need(!this.failure&&code===0,'exit');
    } finally {clearTimeout(timer);}
  }
}

export function createAutoPapaProviderRequest(session) {
  need(session&&typeof session.call==='function','session');
  const descriptor=Object.getOwnPropertyDescriptor(session,'retryProfile');
  need(!descriptor||Object.hasOwn(descriptor,'value')&&!descriptor.writable&&!descriptor.configurable,'retry_profile');
  const retryProfile=checkedRetryProfile(descriptor?.value);let last=null,requested=0;
  return async(url,options)=>{
    const page=last?(last.httpStatus===200?last.pageNumber+1:last.pageNumber):1,attempt=last&&last.httpStatus!==200?last.attemptNumber+1:1;
    need(last===null||last.httpStatus===200||mayRetry(last,retryProfile),'retry_scope');
    need(url===autoPapaSourceUrl(page)&&options?.method==='GET'&&options.redirect==='manual'
      &&options.credentials==='omit'&&options.cache==='no-store'&&options.body===undefined,'request_scope');
    need(same([...new Headers(options.headers)],[...new Headers(AUTOPAPA_HEADERS)]),'request_headers');
    const params={pageNumber:page,attemptNumber:attempt,requestSequence:requested+1,previousBodySha256:last?.bodySha256??null,previousMetadataSha256:last?metadataHash(last,retryProfile):null};
    requested++;const result=await session.call('getPage',params,options.signal),{body,...metadata}=result;
    validateResponse(metadata,retryProfile);need(metadata.pageNumber===page&&metadata.attemptNumber===attempt&&metadata.requestSequence===requested
      &&body instanceof Uint8Array&&body.length===metadata.bodyBytes
      &&hash(body)===metadata.bodySha256,'response_binding');last=metadata;
    const bytes=Buffer.from(body),headers=new Headers({'content-type':metadata.contentType});
    return {status:metadata.httpStatus,headers,redirected:false,url, arrayBuffer:async()=>Buffer.from(bytes)};
  };
}

/** Fixed accepted host pin, isolated environment, exact committed Python bytes.
 * This executable exposes no runtime, containers, nginx or catalog operation. */
export async function openAutoPapaProviderSsh({root,directory,privateKey=process.env.SSH_PRIVATE_KEY,spawnImpl=spawn}={}) {
  const known=path.join(root,'docs/operations/regcloud-staging-known-hosts');
  need(hash(await fs.readFile(known))===HOST_PIN,'host_pin');
  need(typeof privateKey==='string'&&privateKey.length>0,'key_missing');
  const key=path.join(directory,'georgia-autopapa-provider-ssh-key');
  await fs.writeFile(key,privateKey+'\n',{mode:0o600,flag:'wx'});
  let session;
  try {
    const program=await fs.readFile(path.join(root,'scripts/catalog-next/georgia-autopapa-provider-host.py'));
    need(program.length>0&&program.length<=128*1024,'program_size');
    const bootstrap=`import hashlib,sys;raw=sys.stdin.buffer.read(${program.length});assert len(raw)==${program.length};assert hashlib.sha256(raw).hexdigest()=='${hash(program)}';exec(compile(raw,'<exact-georgia-autopapa-provider>','exec'))`;
    const command='/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -c '+quote(bootstrap);
    const args=['-F','/dev/null','-T','-i',key,'-o','BatchMode=yes','-o','IdentitiesOnly=yes',
      '-o','ForwardAgent=no','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+known,
      '-o','GlobalKnownHostsFile=/dev/null','-o','UpdateHostKeys=no','-o','ConnectTimeout=10',
      '-o','ClearAllForwardings=yes','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=3',
      'root@151.248.113.177',command];
    const child=spawnImpl('/usr/bin/ssh',args,{env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});
    session=new GeorgiaAutoPapaProviderSshSession(child);
    const timer=setTimeout(()=>session.abort(Error('georgia_autopapa_provider_ssh_start_timeout')),30000);
    try{await session.write(program);await session.ready;return session;}finally{clearTimeout(timer);}
  } catch(error) {session?.abort(error);throw error;}
  finally {await fs.rm(key,{force:true});}
}

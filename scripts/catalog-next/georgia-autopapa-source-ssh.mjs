import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {autoPapaSourceUrl,AUTOPAPA_HEADERS} from './georgia-autopapa-html.mjs';

const MAX_BODY=32*1024*1024,MAX_HEADER=8192;
const HOST_PIN='fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c';
const CONTENT_TYPES=new Set(['text/html','application/xhtml+xml','application/json','application/ld+json',
  'text/plain','application/octet-stream','other','missing']);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_autopapa_ssh_'+code);};
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)
  &&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const quote=value=>"'"+value.replaceAll("'","'\\''")+"'";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

function validateResponse(value) {
  need(exact(value,['sourceId','pageNumber','requestUrl','httpStatus','contentType','bodyBytes','bodySha256'])
    &&value.sourceId==='autopapa_georgia_open'&&Number.isSafeInteger(value.pageNumber)&&value.pageNumber>0
    &&value.requestUrl===autoPapaSourceUrl(value.pageNumber)
    &&Number.isInteger(value.httpStatus)&&value.httpStatus>=100&&value.httpStatus<=599&&CONTENT_TYPES.has(value.contentType)
    &&Number.isSafeInteger(value.bodyBytes)&&value.bodyBytes>=0&&value.bodyBytes<=MAX_BODY
    &&typeof value.bodySha256==='string'&&/^[a-f0-9]{64}$/.test(value.bodySha256),'response_metadata');return value;
}
const metadataHash=value=>hash(Buffer.from(JSON.stringify(validateResponse(value))+'\n'));

/** Exact private body framing. getPage permits only page1 followed by a
 * digest-bound next integer on the fixed public2015 query. No caller URL. */
export class GeorgiaAutoPapaSourceSshSession {
  constructor(child) {
    this.child=child;this.buffer=Buffer.alloc(0);this.sequence=0;this.pending=null;this.frame=null;
    this.failure=null;this.attempted=0;this.isReady=false;this.closing=false;this.exitCode=null;
    this.ready=new Promise((resolve,reject)=>{this.readyResolve=resolve;this.readyReject=reject;});this.ready.catch(()=>{});
    this.exited=new Promise(resolve=>child.once('close',code=>{
      this.exitCode=code;if(!this.closing||this.pending||this.buffer.length)this.fail(Error('georgia_autopapa_ssh_closed'));
      resolve(code);
    }));
    child.once('error',()=>this.fail(Error('georgia_autopapa_ssh_start')));
    child.stdin.on('error',()=>this.fail(Error('georgia_autopapa_ssh_input')));
    child.stderr.on('data',()=>{});
    child.stdout.on('data',bytes=>this.receive(bytes));
  }
  fail(error) {
    this.failure??=error;this.readyReject(this.failure);
    if(this.pending){clearTimeout(this.pending.timer);this.pending.reject(this.failure);this.pending=null;}
  }
  abort(error=Error('georgia_autopapa_ssh_aborted')) {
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
        catch{throw Error('georgia_autopapa_ssh_protocol');}
        this.buffer=this.buffer.subarray(newline+1);
        if(!this.isReady) {
          need(exact(row,['version','kind'])&&row.version===1&&row.kind==='georgia-autopapa-source-host-ready-v1','ready');
          this.isReady=true;this.readyResolve();continue;
        }
        const pending=this.pending;need(pending&&row?.id===pending.id&&typeof row.ok==='boolean','protocol');
        if(!row.ok) {
          need(exact(row,['id','ok','error'])&&typeof row.error==='string'
            &&/^georgia_autopapa_host_(?:request_failed|response_size|response_incomplete|status|page|already_failed|page_sequence|binding|previous_response|method|params|sequence|command|command_size|protocol)$/.test(row.error),'remote_error');
          this.pending=null;clearTimeout(pending.timer);pending.reject(Error(row.error));continue;
        }
        need(exact(row,['id','ok','result']),'protocol');
        if(pending.method==='close') {
          need(exact(row.result,['closed','attemptedPages'])&&row.result.closed===true
            &&row.result.attemptedPages===this.attempted,'close_receipt');
          this.pending=null;this.closing=true;clearTimeout(pending.timer);pending.resolve(row.result);continue;
        }
        const value=row.result;
        validateResponse(value);need(value.pageNumber===pending.pageNumber,'response_binding');
        this.frame=value;
      }
    } catch(error) {this.abort(error?.message?.startsWith('georgia_autopapa_ssh_')?error:Error('georgia_autopapa_ssh_protocol'));}
  }
  async write(bytes) {
    need(!this.failure,'closed');
    await new Promise((resolve,reject)=>this.child.stdin.write(bytes,error=>error?reject(Error('georgia_autopapa_ssh_write')):resolve()));
  }
  async call(method,params={},signal) {
    need(this.isReady&&!this.pending&&!this.failure&&!this.closing,'sequence');
    need(['getPage','close'].includes(method),'method');need(!signal?.aborted,'cancelled');
    if(method==='getPage') {
      need(!this.pageFailed,'source_failed');
      need(exact(params,['pageNumber','previousBodySha256','previousMetadataSha256'])
        &&params.pageNumber===this.attempted+1,'page_scope');
      if(this.attempted===0)need(params.previousBodySha256===null&&params.previousMetadataSha256===null,'binding');
      else need(this.lastResponse?.httpStatus===200&&params.previousBodySha256===this.lastResponse.bodySha256
        &&params.previousMetadataSha256===metadataHash(this.lastResponse),'binding');
      this.attempted++;
    } else need(exact(params,[]),'close_scope');
    const id=++this.sequence;
    const result=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>this.abort(Error('georgia_autopapa_ssh_timeout')),40000);
      this.pending={id,method,pageNumber:params.pageNumber,resolve,reject,timer};
    });result.catch(()=>{});
    const abort=()=>this.abort(Error('georgia_autopapa_ssh_cancelled'));
    signal?.addEventListener('abort',abort,{once:true});
    try {
      await this.write(Buffer.from(JSON.stringify({id,method,params})+'\n'));
      const value=await result;if(this.failure)throw this.failure;
      if(method==='getPage'){const {body,...metadata}=value;this.lastResponse=metadata;}return value;
    } catch(error) {
      // A bounded failure consumes its page. The controller ends collection;
      // source requests are never retried by this transport.
      if(method==='getPage')this.pageFailed=true;
      if(!/^georgia_autopapa_host_/.test(error?.message??''))this.abort(error);
      throw error;
    } finally {signal?.removeEventListener('abort',abort);}
  }
  async close() {
    if(this.failure){this.abort();throw this.failure;}
    await this.call('close');this.child.stdin.end();
    let timer;
    try {
      const code=await Promise.race([this.exited,new Promise((_,reject)=>{timer=setTimeout(()=>{
        const error=Error('georgia_autopapa_ssh_exit_timeout');this.abort(error);reject(error);
      },10000);})]);
      need(!this.failure&&code===0,'exit');
    } finally {clearTimeout(timer);}
  }
}

export function createAutoPapaSshRequest(session) {
  need(session&&typeof session.call==='function','session');let last=null,requested=0;
  return async(url,options)=>{
    const page=requested+1;need(url===autoPapaSourceUrl(page)&&options?.method==='GET'&&options.redirect==='manual'
      &&options.credentials==='omit'&&options.cache==='no-store'&&options.body===undefined,'request_scope');
    need(same([...new Headers(options.headers)],[...new Headers(AUTOPAPA_HEADERS)]),'request_headers');
    const params={pageNumber:page,previousBodySha256:last?.bodySha256??null,previousMetadataSha256:last?metadataHash(last):null};
    requested++;const result=await session.call('getPage',params,options.signal),{body,...metadata}=result;
    validateResponse(metadata);need(metadata.pageNumber===page&&body instanceof Uint8Array&&body.length===metadata.bodyBytes
      &&hash(body)===metadata.bodySha256,'response_binding');last=metadata;
    const bytes=Buffer.from(body),headers=new Headers({'content-type':metadata.contentType});
    return {status:metadata.httpStatus,headers,redirected:false,url, arrayBuffer:async()=>Buffer.from(bytes)};
  };
}

/** Fixed accepted host pin, isolated environment, exact committed Python bytes.
 * This executable exposes no runtime, containers, nginx or catalog operation. */
export async function openGeorgiaAutoPapaSourceSsh({root,directory,privateKey=process.env.SSH_PRIVATE_KEY,spawnImpl=spawn}={}) {
  const known=path.join(root,'docs/operations/regcloud-staging-known-hosts');
  need(hash(await fs.readFile(known))===HOST_PIN,'host_pin');
  need(typeof privateKey==='string'&&privateKey.length>0,'key_missing');
  const key=path.join(directory,'georgia-autopapa-source-ssh-key');
  await fs.writeFile(key,privateKey+'\n',{mode:0o600,flag:'wx'});
  let session;
  try {
    const program=await fs.readFile(path.join(root,'scripts/catalog-next/georgia-autopapa-source-host.py'));
    need(program.length>0&&program.length<=128*1024,'program_size');
    const bootstrap=`import hashlib,sys;raw=sys.stdin.buffer.read(${program.length});assert len(raw)==${program.length};assert hashlib.sha256(raw).hexdigest()=='${hash(program)}';exec(compile(raw,'<exact-georgia-autopapa-source>','exec'))`;
    const command='/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -c '+quote(bootstrap);
    const args=['-F','/dev/null','-T','-i',key,'-o','BatchMode=yes','-o','IdentitiesOnly=yes',
      '-o','ForwardAgent=no','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+known,
      '-o','GlobalKnownHostsFile=/dev/null','-o','UpdateHostKeys=no','-o','ConnectTimeout=10',
      '-o','ClearAllForwardings=yes','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=3',
      'root@151.248.113.177',command];
    const child=spawnImpl('/usr/bin/ssh',args,{env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});
    session=new GeorgiaAutoPapaSourceSshSession(child);
    const timer=setTimeout(()=>session.abort(Error('georgia_autopapa_ssh_start_timeout')),30000);
    try{await session.write(program);await session.ready;return session;}finally{clearTimeout(timer);}
  } catch(error) {session?.abort(error);throw error;}
  finally {await fs.rm(key,{force:true});}
}

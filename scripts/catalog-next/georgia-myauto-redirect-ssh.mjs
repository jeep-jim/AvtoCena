import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';

const MAX_BODY=32*1024*1024,MAX_HEADER=512*1024;
const HOST_PIN='fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c';
const CONTENT_TYPES=new Set(['text/html','application/xhtml+xml','application/json','application/ld+json',
  'text/plain','application/octet-stream','other','missing']);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_myauto_ssh_'+code);};
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)
  &&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const quote=value=>"'"+value.replaceAll("'","'\\''")+"'";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

export const MYAUTO_ORIGINAL_URL='https://www.myauto.ge/en/main';
export function validateMyAutoResponse(value) {
  need(exact(value,['sourceId','sequence','requestUrl','httpStatus','contentType','locations','bodyBytes','bodySha256'])
    &&value.sourceId==='myauto_georgia_list'&&[1,2].includes(value.sequence)
    &&typeof value.requestUrl==='string'&&value.requestUrl.length<=4096
    &&Number.isInteger(value.httpStatus)&&value.httpStatus>=100&&value.httpStatus<=599
    &&CONTENT_TYPES.has(value.contentType)&&Number.isSafeInteger(value.bodyBytes)&&value.bodyBytes>=0&&value.bodyBytes<=MAX_BODY
    &&Array.isArray(value.locations)&&value.locations.length<=16&&value.locations.every(row=>typeof row==='string'&&row.length<=4096)
    &&typeof value.bodySha256==='string'&&/^[a-f0-9]{64}$/.test(value.bodySha256),'response_metadata');
  return value;
}
export const myAutoMetadataSha256=value=>hash(Buffer.from(JSON.stringify(validateMyAutoResponse(value))+'\n'));
export function classifyMyAutoRedirect(value) {
  validateMyAutoResponse(value);const deny=reason=>({allowed:false,reason,url:null});
  if(![301,302,303,307,308].includes(value.httpStatus))return deny('not_redirect');
  if(value.locations.length!==1||!value.locations[0])return deny('location_missing_or_ambiguous');
  const location=value.locations[0];
  if(!/^[\x21-\x7e]+$/.test(location)||location.includes('\\'))return deny('location_characters');
  if(/[?#%]/.test(location))return deny('location_components');
  if(/(?:^|\/)\.{1,2}(?:\/|$)/.test(location))return deny('location_path');
  let target;try{target=new URL(location,MYAUTO_ORIGINAL_URL);}catch{return deny('location_url');}
  if(target.protocol!=='https:'||!['www.myauto.ge','myauto.ge'].includes(target.hostname)||target.username||target.password||target.port
    ||target.hash||target.search)return deny('location_origin');
  // URL normalizes an explicit default port and host case. Reject both forms
  // here so the JS validator and fixed Python host have the exact same set.
  if(/^[a-z][a-z0-9+.-]*:/i.test(location)&&!/^https:\/\/(?:www\.)?myauto\.ge(?:\/|$)/.test(location))return deny('location_origin');
  if(location.startsWith('//')&&!/^\/\/(?:www\.)?myauto\.ge(?:\/|$)/.test(location))return deny('location_origin');
  if(!/^\/[A-Za-z0-9/_-]*$/.test(target.pathname)||target.pathname.includes('//'))return deny('location_path');
  // Positive canonical navigation scope of the existing English landing URL.
  // An unrecognized path is retained privately for review, never guessed or
  // accepted using an incomplete blacklist of authentication/challenge names.
  if(!['/','/en','/en/','/en/main','/en/main/'].includes(target.pathname))return deny('location_not_canonical_landing');
  const url=target.origin+target.pathname;if(url===MYAUTO_ORIGINAL_URL)return deny('location_loop');
  return {allowed:true,reason:'observed_same_domain_canonical_redirect',url};
}

/** Private binary framing. Only initial(), digest-bound follow() and close().
 * No URL argument or cookie/auth capability crosses this interface. */
export class GeorgiaMyAutoRedirectSshSession {
  constructor(child) {
    this.child=child;this.buffer=Buffer.alloc(0);this.sequence=0;this.pending=null;this.frame=null;
    this.failure=null;this.attempted=[];this.isReady=false;this.closing=false;this.exitCode=null;
    this.ready=new Promise((resolve,reject)=>{this.readyResolve=resolve;this.readyReject=reject;});this.ready.catch(()=>{});
    this.exited=new Promise(resolve=>child.once('close',code=>{
      this.exitCode=code;if(!this.closing||this.pending||this.buffer.length)this.fail(Error('georgia_myauto_ssh_closed'));
      resolve(code);
    }));
    child.once('error',()=>this.fail(Error('georgia_myauto_ssh_start')));
    child.stdin.on('error',()=>this.fail(Error('georgia_myauto_ssh_input')));
    child.stderr.on('data',()=>{});
    child.stdout.on('data',bytes=>this.receive(bytes));
  }
  fail(error) {
    this.failure??=error;this.readyReject(this.failure);
    if(this.pending){clearTimeout(this.pending.timer);this.pending.reject(this.failure);this.pending=null;}
  }
  abort(error=Error('georgia_myauto_ssh_aborted')) {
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
        catch{throw Error('georgia_myauto_ssh_protocol');}
        this.buffer=this.buffer.subarray(newline+1);
        if(!this.isReady) {
          need(exact(row,['version','kind'])&&row.version===1&&row.kind==='georgia-myauto-redirect-host-ready-v1','ready');
          this.isReady=true;this.readyResolve();continue;
        }
        const pending=this.pending;need(pending&&row?.id===pending.id&&typeof row.ok==='boolean','protocol');
        if(!row.ok) {
          need(exact(row,['id','ok','error'])&&typeof row.error==='string'
            &&/^georgia_myauto_host_(?:request_failed|response_size|response_incomplete|status|request_scope|location_size|initial_scope|follow_scope|follow_state|follow_binding|redirect_status|redirect_location|redirect_characters|redirect_components|redirect_path|redirect_origin|redirect_access_path|redirect_loop|method|params|sequence|command|command_size|protocol)$/.test(row.error),'remote_error');
          this.pending=null;clearTimeout(pending.timer);pending.reject(Error(row.error));continue;
        }
        need(exact(row,['id','ok','result']),'protocol');
        if(pending.method==='close') {
          need(exact(row.result,['closed','attemptedSteps'])&&row.result.closed===true
            &&same(row.result.attemptedSteps,this.attempted),'close_receipt');
          this.pending=null;this.closing=true;clearTimeout(pending.timer);pending.resolve(row.result);continue;
        }
        const value=row.result;
        validateMyAutoResponse(value);
        need(value.sequence===(pending.method==='initial'?1:2),'response_binding');
        if(pending.method==='initial')need(value.requestUrl===MYAUTO_ORIGINAL_URL,'response_binding');
        else need(value.requestUrl===this.followUrl,'response_binding');
        this.frame=value;
      }
    } catch(error) {this.abort(error?.message?.startsWith('georgia_myauto_ssh_')?error:Error('georgia_myauto_ssh_protocol'));}
  }
  async write(bytes) {
    need(!this.failure,'closed');
    await new Promise((resolve,reject)=>this.child.stdin.write(bytes,error=>error?reject(Error('georgia_myauto_ssh_write')):resolve()));
  }
  async call(method,params={},signal) {
    need(this.isReady&&!this.pending&&!this.failure&&!this.closing,'sequence');
    need(['initial','follow','close'].includes(method),'method');need(!signal?.aborted,'cancelled');
    if(method==='initial') {
      need(exact(params,[])&&!this.attempted.length,'initial_scope');this.attempted.push('initial');
    } else if(method==='follow') {
      need(exact(params,['initialBodySha256','initialMetadataSha256'])&&this.attempted.length===1&&this.attempted[0]==='initial'
        &&this.initial,'follow_state');
      need(params.initialBodySha256===this.initial.bodySha256&&params.initialMetadataSha256===myAutoMetadataSha256(this.initial),'follow_binding');
      const target=classifyMyAutoRedirect(this.initial);need(target.allowed,'redirect_rejected');
      this.followUrl=target.url;this.attempted.push('follow');
    } else need(exact(params,[]),'close_scope');
    const id=++this.sequence;
    const result=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>this.abort(Error('georgia_myauto_ssh_timeout')),40000);
      this.pending={id,method,resolve,reject,timer};
    });result.catch(()=>{});
    const abort=()=>this.abort(Error('georgia_myauto_ssh_cancelled'));
    signal?.addEventListener('abort',abort,{once:true});
    try {
      await this.write(Buffer.from(JSON.stringify({id,method,params})+'\n'));
      const value=await result;if(this.failure)throw this.failure;
      if(method==='initial'){const {body,...metadata}=value;this.initial=metadata;}return value;
    } catch(error) {
      // A bounded remote failure consumes its step. Protocol/transport errors
      // invalidate the entire session; the caller never retries either GET.
      if(!/^georgia_myauto_host_/.test(error?.message??''))this.abort(error);
      throw error;
    } finally {signal?.removeEventListener('abort',abort);}
  }
  async close() {
    if(this.failure){this.abort();throw this.failure;}
    await this.call('close');this.child.stdin.end();
    let timer;
    try {
      const code=await Promise.race([this.exited,new Promise((_,reject)=>{timer=setTimeout(()=>{
        const error=Error('georgia_myauto_ssh_exit_timeout');this.abort(error);reject(error);
      },10000);})]);
      need(!this.failure&&code===0,'exit');
    } finally {clearTimeout(timer);}
  }
}

/** Fixed accepted host pin, isolated environment, exact committed Python bytes.
 * This executable exposes no runtime, containers, nginx or catalog operation. */
export async function openGeorgiaMyAutoRedirectSsh({root,directory,privateKey=process.env.SSH_PRIVATE_KEY,spawnImpl=spawn}={}) {
  const known=path.join(root,'docs/operations/regcloud-staging-known-hosts');
  need(hash(await fs.readFile(known))===HOST_PIN,'host_pin');
  need(typeof privateKey==='string'&&privateKey.length>0,'key_missing');
  const key=path.join(directory,'georgia-myauto-redirect-ssh-key');
  await fs.writeFile(key,privateKey+'\n',{mode:0o600,flag:'wx'});
  let session;
  try {
    const program=await fs.readFile(path.join(root,'scripts/catalog-next/georgia-myauto-redirect-host.py'));
    need(program.length>0&&program.length<=128*1024,'program_size');
    const bootstrap=`import hashlib,sys;raw=sys.stdin.buffer.read(${program.length});assert len(raw)==${program.length};assert hashlib.sha256(raw).hexdigest()=='${hash(program)}';exec(compile(raw,'<exact-georgia-myauto-redirect>','exec'))`;
    const command='/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -c '+quote(bootstrap);
    const args=['-F','/dev/null','-T','-i',key,'-o','BatchMode=yes','-o','IdentitiesOnly=yes',
      '-o','ForwardAgent=no','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+known,
      '-o','GlobalKnownHostsFile=/dev/null','-o','UpdateHostKeys=no','-o','ConnectTimeout=10',
      '-o','ClearAllForwardings=yes','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=3',
      'root@151.248.113.177',command];
    const child=spawnImpl('/usr/bin/ssh',args,{env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});
    session=new GeorgiaMyAutoRedirectSshSession(child);
    const timer=setTimeout(()=>session.abort(Error('georgia_myauto_ssh_start_timeout')),30000);
    try{await session.write(program);await session.ready;return session;}finally{clearTimeout(timer);}
  } catch(error) {session?.abort(error);throw error;}
  finally {await fs.rm(key,{force:true});}
}

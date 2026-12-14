import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {GEORGIA_HOST_CAPTURE_MS,GEORGIA_HOST_NODE_VERSION,georgiaHostSourceIds,
 validateGeorgiaHostBinding,georgiaHostNeed as need,georgiaHostExact as exact,georgiaHostSame as same,
 georgiaHostHash as hash,georgiaHostDigest as digest,georgiaHostSafeError}
 from './georgia-complete-source-host-contract.mjs';
import {validateGeorgiaHostCycleLease} from './georgia-complete-source-host-lease.mjs';

const HOST_PIN='fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c';
const quote=value=>"'"+value.replaceAll("'","'\\''")+"'";
const json=value=>Buffer.from(JSON.stringify(value)+'\n');
const cleanup=value=>exact(value,['workerExited','descendantsReaped','temporaryDirectoryRemoved'])
 &&value.workerExited===true&&value.descendantsReaped===true&&value.temporaryDirectoryRemoved===true;
export function georgiaHostBootstrap(program){
 need(program instanceof Uint8Array&&program.length>0&&program.length<=128*1024,'supervisor_bytes');
 // The supervisor also reads this fd with os.read. Buffered stdin here could
 // prefetch and swallow the immediately following package frame.
 return 'import hashlib,os\nraw=bytearray()\nwhile len(raw)<'+program.length+':\n part=os.read(0,'+program.length+'-len(raw))\n assert part\n raw.extend(part)\n'
  +'assert hashlib.sha256(raw).hexdigest()=='+JSON.stringify(hash(program))+'\nexec(compile(bytes(raw),"<exact-georgia-source-supervisor>","exec"))';
}

/** A single foreground, pinned SSH command. The only post-bootstrap inputs are
 * one-use native authority replies and non-authorizing liveness frames. No
 * remote command, provider URL, storage key, or install path is caller data. */
export class GeorgiaCompleteHostSession {
 constructor({child,sealed,assertNativeAuthority,onProgress=async()=>{}}){
  this.child=child;this.sealed=sealed;this.assertNativeAuthority=assertNativeAuthority;this.onProgress=onProgress;
  this.buffer=Buffer.alloc(0);this.queue=Promise.resolve();this.queued=0;this.sequence=0;this.nonces=new Set();this.nativeChecks=0;
  this.started=false;this.readySeen=false;this.final=null;this.failure=null;this.liveness=0;this.exitedCode=undefined;
  this.failed=new Promise((_,reject)=>{this.failureReject=reject;});this.failed.catch(()=>{});this.nativeWaiting=false;
  this.ready=new Promise((resolve,reject)=>{this.readyResolve=resolve;this.readyReject=reject;});this.ready.catch(()=>{});
  this.finished=new Promise((resolve,reject)=>{this.finishResolve=resolve;this.finishReject=reject;});this.finished.catch(()=>{});
  this.exited=new Promise(resolve=>child.once('close',code=>{this.exitedCode=code;clearInterval(this.heartbeat);clearTimeout(this.killTimer);
   if(this.nativeWaiting)this.fail(Error('georgia_host_source_ssh_closed'),false);
   void this.queue.then(()=>{if(!this.final||this.buffer.length||code!==(this.final.kind==='result'&&this.final.value.passed?0:1))
    this.fail(Error('georgia_host_source_ssh_closed'),false);
    if(this.failure)this.finishReject(this.failure);else this.finishResolve({value:this.final.value,cleanup:this.final.cleanup,nativeChecks:this.nativeChecks});
    resolve(code);});}));
  child.once('error',()=>this.fail(Error('georgia_host_source_ssh_start')));
  child.stdin.on('error',()=>this.fail(Error('georgia_host_source_ssh_input')));
  child.stderr.on('data',()=>{});
  child.stdout.on('data',bytes=>this.receive(bytes));
 }
 fail(error,terminate=true){
  this.failure??=Error(georgiaHostSafeError(error));this.failureReject(this.failure);this.readyReject(this.failure);clearInterval(this.heartbeat);
  if(terminate&&this.exitedCode===undefined){try{this.child.stdin.end();}catch{}
   this.killTimer??=setTimeout(()=>{this.child.kill('SIGTERM');this.killTimer=setTimeout(()=>this.child.kill('SIGKILL'),5000);},10000);}
 }
 receive(bytes){
  try{need(bytes instanceof Uint8Array&&!this.final,'ssh_unsolicited');this.buffer=Buffer.concat([this.buffer,bytes]);
   while(this.buffer.includes(10)){const at=this.buffer.indexOf(10);need(at<=65536,'ssh_output_size');
    let row;try{row=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(this.buffer.subarray(0,at)));}catch{throw Error('georgia_host_source_ssh_protocol');}
    this.buffer=this.buffer.subarray(at+1);need(++this.queued<=16,'ssh_output_queue');
    this.queue=this.queue.then(()=>this.handle(row)).catch(error=>this.fail(error)).finally(()=>this.queued--);
   }need(this.buffer.length<=65536,'ssh_output_size');
  }catch(error){this.fail(error);}
 }
 async write(bytes){need(this.exitedCode===undefined&&!this.failure,'ssh_closed');await new Promise((resolve,reject)=>this.child.stdin.write(bytes,
  error=>error?reject(Error('georgia_host_source_ssh_write')):resolve()));}
 async verifyNative(){
  need(!this.failure&&!this.nativeWaiting,'native_pending');this.nativeWaiting=true;let timer;
  try{return await Promise.race([Promise.resolve().then(()=>this.assertNativeAuthority()),this.failed,
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('georgia_host_source_native_timeout')),25000);})]);}
  finally{clearTimeout(timer);this.nativeWaiting=false;}
 }
 async handle(row){
  const {binding,packageSha256}=this.sealed;
  if(row?.kind==='failure'){
   need(exact(row,['kind','error','packageSha256','cleanup'])&&(row.packageSha256===null||row.packageSha256===packageSha256)
    &&typeof row.error==='string'&&/^georgia_host_source_[a-z0-9_]{1,100}$/.test(row.error),'ssh_remote_error');
   this.final=row;this.fail(Error(cleanup(row.cleanup)?row.error:'georgia_host_source_remote_cleanup_unconfirmed'),false);this.child.stdin.end();return;
  }
  need(!this.failure,'ssh_failed');
  if(!this.readySeen){need(exact(row,['kind','packageSha256','nodeVersion','nodeSha256','bundleSha256'])&&row.kind==='ready'
    &&row.packageSha256===packageSha256&&row.nodeVersion===GEORGIA_HOST_NODE_VERSION
    &&row.nodeSha256===binding.files[0].sha256&&row.bundleSha256===binding.files[1].sha256,'ssh_ready');
   this.readySeen=true;this.readyResolve();return;}
  need(this.started,'ssh_early_output');
  if(row.kind==='authorize'){
   need(exact(row,['kind','sequence','nonce','sourceId','identity','packageSha256'])&&row.sequence===this.sequence+1
    &&digest(row.nonce)&&!this.nonces.has(row.nonce)&&(row.sourceId===null||georgiaHostSourceIds(binding).includes(row.sourceId))
    &&same(row.identity,binding.identity)&&row.packageSha256===packageSha256,'ssh_authority_request');
   this.sequence=row.sequence;this.nonces.add(row.nonce);
   need(same(await this.verifyNative(),binding.invocation),'native_invocation');need(!this.failure,'ssh_failed');this.nativeChecks++;
   await this.write(json({kind:'authority',sequence:row.sequence,nonce:row.nonce,identity:binding.identity,packageSha256,allowed:true,
    checkedAt:new Date().toISOString()}));return;
  }
  if(row.kind==='progress'){
   need(exact(row,['kind','value'])&&same(row.value?.identity,binding.identity)&&row.value?.packageSha256===packageSha256,'ssh_progress');
   await this.onProgress(row.value);return;
  }
  need(exact(row,['kind','value','packageSha256','cleanup'])&&row.kind==='result'&&row.packageSha256===packageSha256
   &&cleanup(row.cleanup)&&same(row.value?.identity,binding.identity)&&row.value?.packageSha256===packageSha256
   &&typeof row.value?.passed==='boolean','ssh_result');
  this.final=row;clearInterval(this.heartbeat);this.child.stdin.end();
 }
 async start(credentials,budgetMs,cycleLease){
  need(this.readySeen&&!this.started&&!this.failure&&Number.isSafeInteger(budgetMs)&&budgetMs>0&&budgetMs<=GEORGIA_HOST_CAPTURE_MS,'ssh_start');
  need(same(await this.verifyNative(),this.sealed.binding.invocation),'native_invocation');
  need(!this.failure,'ssh_failed');
  const privateLease=validateGeorgiaHostCycleLease(this.sealed.binding,cycleLease);
  this.started=true;await this.write(json({kind:'start',packageSha256:this.sealed.packageSha256,credentials,budgetMs,
   ...(privateLease?{cycleLease:privateLease}:{})}));
  const ping=()=>{if(this.failure||this.final)return;
   void this.write(json({kind:'liveness',sequence:++this.liveness,identity:this.sealed.binding.identity,packageSha256:this.sealed.packageSha256}))
    .catch(error=>this.fail(error));};
  ping();this.heartbeat=setInterval(ping,5000);
 }
 async stop(){
  if(this.exitedCode!==undefined)return;
  if(!this.final)this.fail(Error('georgia_host_source_ssh_cancelled'));
  await this.exited;
 }
}

export async function runGeorgiaHostSsh({root,directory,privateKey,sealed,credentials,cycleLease,assertNativeAuthority,onProgress,
 signal,budgetMs=GEORGIA_HOST_CAPTURE_MS,spawnImpl=spawn}={}){
 validateGeorgiaHostBinding(sealed?.binding);need(digest(sealed.packageSha256)&&sealed.packageSha256===hash(json(sealed.binding))
  &&sealed.supervisor instanceof Uint8Array&&sealed.supervisor.length>0&&sealed.supervisor.length<=128*1024
  &&hash(sealed.supervisor)===sealed.supervisorSha256&&Array.isArray(sealed.paths)&&sealed.paths.length===sealed.binding.files.length,'ssh_package');
 validateGeorgiaHostCycleLease(sealed.binding,cycleLease);
 const known=path.join(root,'docs/operations/regcloud-staging-known-hosts');need(hash(await fs.readFile(known))===HOST_PIN,'host_pin');
 need(typeof privateKey==='string'&&privateKey.length>0&&typeof assertNativeAuthority==='function','ssh_capability');
 const info=await fs.lstat(directory);need(info.isDirectory()&&!info.isSymbolicLink()&&(info.mode&0o777)===0o700,'ssh_directory');
 const key=path.join(directory,'source-host-ssh-key');await fs.writeFile(key,privateKey+'\n',{flag:'wx',mode:0o600});
 let session,bootstrapTimer,deadlineTimer;
 const abort=()=>session?.fail(Error('georgia_host_source_cancelled'));
 try{
  need(!signal?.aborted,'cancelled');need(same(await assertNativeAuthority(),sealed.binding.invocation),'native_invocation');
  need(!signal?.aborted,'cancelled');
  const bootstrap=georgiaHostBootstrap(sealed.supervisor);
  const command='/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -c '+quote(bootstrap);
  const args=['-F','/dev/null','-T','-i',key,'-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','ForwardAgent=no',
   '-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+known,'-o','GlobalKnownHostsFile=/dev/null','-o','UpdateHostKeys=no',
   '-o','ConnectTimeout=10','-o','ClearAllForwardings=yes','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=3','root@151.248.113.177',command];
  const child=spawnImpl('/usr/bin/ssh',args,{env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});
  session=new GeorgiaCompleteHostSession({child,sealed,assertNativeAuthority,onProgress});
  signal?.addEventListener('abort',abort,{once:true});
  if(signal?.aborted)abort();need(!session.failure,'cancelled');
  bootstrapTimer=setTimeout(()=>session.fail(Error('georgia_host_source_bootstrap_timeout')),240000);
  await session.write(sealed.supervisor);await session.write(json({kind:'package',binding:sealed.binding,packageSha256:sealed.packageSha256}));
  for(const [index,filename]of sealed.paths.entries()){
   const digest=createHash('sha256');let count=0;
   for await(const bytes of createReadStream(filename)){need(!session.failure,'ssh_failed');count+=bytes.length;
    need(count<=sealed.binding.files[index].bytes,'stream_size');digest.update(bytes);await session.write(bytes);}
   need(count===sealed.binding.files[index].bytes&&digest.digest('hex')===sealed.binding.files[index].sha256,'stream_digest');
  }
  await session.ready;clearTimeout(bootstrapTimer);
  deadlineTimer=setTimeout(()=>session.fail(Error('georgia_host_source_deadline')),budgetMs+15000);
  await session.start(credentials,budgetMs,cycleLease);return await session.finished;
 }catch(error){session?.fail(error);throw session?.failure??error;}
 finally{
  clearTimeout(bootstrapTimer);clearTimeout(deadlineTimer);signal?.removeEventListener('abort',abort);
  if(session)await session.stop();await fs.rm(key,{force:true});
 }
}

import path from 'node:path';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {StringDecoder} from 'node:string_decoder';
import {openGeorgiaPricingContext,checkedGeorgiaPricingBatchResult} from './georgia-pricing-context.mjs';

const need=(value,code)=>{if(!value)throw Error('georgia_context_'+code);};
const systemPath=path.dirname(process.execPath)+':/usr/local/bin:/usr/bin:/bin';
const safe=message=>typeof message==='string'&&/^georgia_context_[a-z_]{1,64}$/.test(message)?message:'georgia_context_worker_failed';

/** At most one command/result is in flight. Finished batch output is released
 * before another command; neither credentials nor inherited runtime caches
 * cross the child boundary. A failed/revoked session always reaps its child. */
export class GeorgiaPricingTransport{
 constructor(child,timeoutMs){
  this.child=child;this.timeoutMs=timeoutMs;this.sequence=0;this.pending=null;this.failure=null;this.closed=false;
  this.exit=new Promise(resolve=>{this.resolveExit=resolve;});
  const decoder=new StringDecoder('utf8');let buffer='';
  child.stdout.on('data',bytes=>{
   if(this.failure)return;buffer+=decoder.write(bytes);
   for(;;){const end=buffer.indexOf('\n');if(end<0)break;const line=buffer.slice(0,end);buffer=buffer.slice(end+1);
    let response;try{response=JSON.parse(line);}catch{this.fail(Error('georgia_context_session_protocol'));return;}
    const pending=this.pending;
    if(!pending||response?.id!==pending.id||typeof response.ok!=='boolean'){this.fail(Error('georgia_context_session_protocol'));return;}
    this.pending=null;clearTimeout(pending.timer);
    if(response.ok)pending.resolve(response.result);else{const error=Error(safe(response.error));this.failure=error;pending.reject(error);}
   }
  });
  child.stderr.resume();child.stdin.on('error',()=>this.fail(Error('georgia_context_worker_pipe')));
  child.on('error',()=>this.fail(Error('georgia_context_worker_start')));
  child.on('close',(code,signal)=>{this.closed=true;this.exitResult={code,signal};buffer+=decoder.end();
   if(buffer.length)this.fail(Error('georgia_context_session_protocol'));
   if(this.pending)this.fail(Error('georgia_context_worker_closed'));this.resolveExit(this.exitResult);});
 }
 fail(error){this.failure??=error;const pending=this.pending;if(pending){this.pending=null;clearTimeout(pending.timer);pending.reject(this.failure);}}
 request(method,body={}){
  need(!this.closed&&!this.failure&&!this.pending,'session_unavailable');const id=++this.sequence;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{this.fail(Error('georgia_context_worker_timeout'));this.child.kill('SIGTERM');},this.timeoutMs);
   this.pending={id,resolve,reject,timer};
   try{this.child.stdin.write(JSON.stringify({version:1,id,method,...body})+'\n',error=>{if(error)this.fail(Error('georgia_context_worker_pipe'));});}
   catch{this.fail(Error('georgia_context_session_protocol'));}
  });
 }
 async finish(){
  this.child.stdin.end();let timer;
  const expired=new Promise((resolve,reject)=>{timer=setTimeout(()=>{const error=Error('georgia_context_worker_timeout');this.fail(error);reject(error);},this.timeoutMs);});
  try{const result=await Promise.race([this.exit,expired]);if(this.failure)throw this.failure;need(result.code===0,'worker_exit');}finally{clearTimeout(timer);}
 }
 async close(){
  if(this.closed)return;
  this.fail(Error('georgia_context_session_closed'));this.child.kill('SIGTERM');
  const timer=setTimeout(()=>this.child.kill('SIGKILL'),1000);timer.unref();
  try{await this.exit;}finally{clearTimeout(timer);}
 }
}

export async function openGeorgiaPricingSession({directory,runtimeRoot,expectedReceiptSha256,timeoutMs=300000,
 assertAuthority=async()=>{}}={}){
 need(Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&typeof assertAuthority==='function','session_arguments');
 await assertAuthority();const {receipt}=await openGeorgiaPricingContext({directory,runtimeRoot,expectedReceiptSha256});
 const loader=createRequire(path.join(runtimeRoot,'package.json')).resolve('tsx');
 const worker=fileURLToPath(new URL('./georgia-pricing-worker.mjs',import.meta.url));
 const child=spawn(process.execPath,['--import',pathToFileURL(loader).href,worker,'--session'],{cwd:directory,
  env:{PATH:systemPath,JSON_STORAGE_DRIVER:'local',CATALOG_LIVE_RATE_DISABLED:'1',NODE_ENV:'production',TZ:'UTC'},stdio:['pipe','pipe','pipe']});
 const transport=new GeorgiaPricingTransport(child,timeoutMs);let finished=false,batches=0,parentContextOpens=1,workerContextOpens=0;
 const cleanup=async action=>{try{return await action();}catch(error){await transport.close();throw error;}};
 await cleanup(async()=>{await assertAuthority();const ready=await transport.request('init',{input:{version:1,directory,runtimeRoot,expectedReceiptSha256}});
  need(ready?.ready===true&&ready.contextReceiptSha256===expectedReceiptSha256&&ready.contextOpens===1,'session_ready');
  workerContextOpens=ready.contextOpens;await assertAuthority();});
 return Object.freeze({workerPid:child.pid,get closed(){return transport.closed;},
  diagnostics:()=>Object.freeze({workerProcesses:1,batches,parentContextOpens,workerContextOpens,finished}),
  batch:offers=>cleanup(async()=>{
   need(!finished&&Array.isArray(offers)&&(offers.length>0||receipt.counts.sourceOffers===0),'empty_batch_scope');
   await assertAuthority();const result=await transport.request('batch',{offers});await assertAuthority();
   const checked=checkedGeorgiaPricingBatchResult(result,{receipt,expectedReceiptSha256,offers});batches++;return checked;
  }),
  finish:()=>cleanup(async()=>{
   need(!finished,'session_finished');await assertAuthority();const result=await transport.request('finish');
   need(result?.closed===true&&result.contextReceiptSha256===expectedReceiptSha256&&result.contextOpens===2
    &&result.networkAttempts===0&&result.storageWrites===0&&result.unsealedReads===0,'session_finish');
   workerContextOpens=result.contextOpens;await transport.finish();
   await openGeorgiaPricingContext({directory,runtimeRoot,expectedReceiptSha256});parentContextOpens++;await assertAuthority();finished=true;
   return {completed:true,contextReceiptSha256:expectedReceiptSha256,workerProcesses:1,batches,parentContextOpens,workerContextOpens};
  }),
  close:()=>transport.close()});
}

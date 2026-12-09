import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {PROFILE,prepareFixedCountRuntime,countExecutionBindingReady} from './japan-drive-atomic-count-package.mjs';
import {boundFixedRuntimeReport} from './japan-drive-atomic-count-runtime.mjs';
import {verifyFixedCountInvocation,MARKER} from './japan-drive-atomic-count-entry.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const HASH=value=>createHash('sha256').update(value).digest('hex');
const NEED=(value,code)=>{if(!value)throw Error('atomic_count_'+code);};
const EXACT=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const HEX=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const QUOTE=value=>"'"+value.replaceAll("'","'\"'\"'")+"'";
const HOST_KEYS=['version','kind','completed','passed','errorCode','runtimeSha','imageId','acceptedReceiptSha256','scopeSha256',
 'programSha256','peerSource','peerExported','knownRefusalScope','knownRefusedUntilMs','lockAcquired','lockFailure','bindingVerifiedBefore',
 'bindingVerifiedAfter','guardStage','bindingChanges','containerIdentitySha256','ingressSha256','nodeStarted','nodeExited','providerRequests',
 'usageWritesMayHaveOccurred','runtime','hostReads','hostFileWrites','leaseOperations','publicationOperations'];
const HOST_ERRORS=new Set(['execution_disabled','runtime_lock','ingress_scope','runtime_binding','runtime_health','host_command','host_deadline',
 'node_failed','node_output','known_refusal','program_binding','host_failed']);
const GUARD_STAGES=new Set(['execution_gate','lock','before_ingress','before_container_read','before_container_check',
 'before_health','node_execute','node_report','after_ingress','after_container_read','after_container_check',
 'after_container_compare','after_health','complete']);
const BINDING_FIELDS=['id','image','running','privileged','ports','revision','source','application','mountDestinations'];
const LOCK_FAILURE_REASONS={open:['missing','permission_denied','symlink','other_os_error'],stat:['other_os_error'],
 metadata:['not_regular','not_root_owned','not_single_link','writable_by_others'],
 acquire:['busy','permission_denied','unsupported','other_os_error'],held:['other_os_error']};
export function boundFixedHostReport(value,programSha256){
 NEED(EXACT(value,HOST_KEYS)&&value.version===1&&value.kind==='japan-drive-atomic-count-host-v1','host_schema');
 NEED(value.runtimeSha===PROFILE.acceptedServingRuntime&&value.imageId===PROFILE.acceptedServingImage
  &&value.acceptedReceiptSha256===PROFILE.acceptedReceiptSha256&&value.scopeSha256===PROFILE.scopeSha256
  &&value.programSha256===programSha256&&value.peerSource==='sshd-SSH_CONNECTION'&&value.peerExported===false
  &&value.knownRefusalScope===PROFILE.knownRefusalScope&&value.knownRefusedUntilMs===PROFILE.knownRefusedUntilMs,'host_binding');
 for(const key of ['completed','passed','lockAcquired','bindingVerifiedBefore','bindingVerifiedAfter','nodeStarted','nodeExited','usageWritesMayHaveOccurred'])NEED(typeof value[key]==='boolean','host_schema');
 NEED([null,0,1].includes(value.providerRequests)&&[value.containerIdentitySha256,value.ingressSha256].every(v=>v===null||HEX(v))
  &&[null,...HOST_ERRORS].includes(value.errorCode)&&value.hostFileWrites===0&&value.leaseOperations===0&&value.publicationOperations===0,'host_schema');
 const lock=value.lockFailure;
 NEED(lock===null||EXACT(lock,['stage','reason','errno'])&&value.errorCode==='runtime_lock'
  &&typeof lock.stage==='string'&&typeof lock.reason==='string'
  &&Object.hasOwn(LOCK_FAILURE_REASONS,lock.stage)&&LOCK_FAILURE_REASONS[lock.stage].includes(lock.reason)
  &&(lock.errno===null||Number.isInteger(lock.errno)&&lock.errno>0&&lock.errno<4096)
  &&(lock.stage!=='metadata'||lock.errno===null),'host_schema');
 NEED(EXACT(value.hostReads,['ingress','containerProjection','health'])
  &&Object.values(value.hostReads).every(v=>Number.isInteger(v)&&v>=0&&v<=2),'host_schema');
 NEED(GUARD_STAGES.has(value.guardStage)&&(value.bindingChanges===null||EXACT(value.bindingChanges,BINDING_FIELDS)
  &&Object.values(value.bindingChanges).every(v=>typeof v==='boolean')),'host_schema');
 if(value.bindingChanges!==null)NEED(value.nodeExited&&value.bindingVerifiedBefore&&value.hostReads.containerProjection===2
  &&['after_container_check','after_container_compare','after_health','complete'].includes(value.guardStage),'host_schema');
 if(['after_container_compare','after_health','complete'].includes(value.guardStage))NEED(value.bindingChanges!==null,'host_schema');
 if(value.guardStage==='complete')NEED(value.bindingVerifiedAfter,'host_schema');
 if(value.bindingChanges&&Object.values(value.bindingChanges).some(Boolean))NEED(!value.bindingVerifiedAfter&&!value.completed
  &&HOST_ERRORS.has(value.errorCode)&&['after_container_check','after_container_compare'].includes(value.guardStage),'host_schema');
 NEED(!value.bindingVerifiedBefore||value.lockAcquired&&HEX(value.containerIdentitySha256)&&HEX(value.ingressSha256),'host_schema');
 NEED(!value.nodeStarted||value.bindingVerifiedBefore,'host_schema');
 NEED(!value.nodeExited||value.nodeStarted,'host_schema');
 NEED(!value.bindingVerifiedAfter||value.nodeExited&&value.bindingVerifiedBefore&&Object.values(value.hostReads).every(v=>v===2)
  &&value.guardStage==='complete'&&value.bindingChanges!==null&&Object.values(value.bindingChanges).every(v=>v===false),'host_schema');
 if(!value.nodeStarted)NEED(value.providerRequests===0&&!value.usageWritesMayHaveOccurred&&value.runtime===null,'host_schema');
 if(value.nodeStarted&&value.runtime===null)NEED(value.providerRequests===null&&value.usageWritesMayHaveOccurred,'host_schema');
 if(value.runtime!==null){
  const runtime=boundFixedRuntimeReport(value.runtime);NEED(value.nodeExited,'host_schema');
  if(runtime.kind==='japan-drive-atomic-count-runtime-v1'){
   NEED(value.providerRequests===runtime.counters.providerRequests&&value.usageWritesMayHaveOccurred===(runtime.counters.usageCasAttempts>0),'host_schema');
  }else NEED(value.providerRequests===null&&value.usageWritesMayHaveOccurred,'host_schema');
 }
 if(value.completed)NEED(value.bindingVerifiedAfter&&value.runtime?.completed===true&&value.errorCode===null&&value.passed===value.runtime.passed,'host_schema');
 else NEED(!value.passed&&HOST_ERRORS.has(value.errorCode),'host_schema');
 NEED(Buffer.byteLength(JSON.stringify(value))<=PROFILE.maxReportBytes,'host_size');return value;
}

const REMOTE_ERRORS=new Set(['execution_disabled','known_refusal','already_attempted','closed','sequence','frame_size',
 'frame_shape','method','host_adapter_unbound','protocol_refused']);
class FixedCountSshSession{
 constructor(child,programSha256){
  this.child=child;this.programSha256=programSha256;this.buffer=Buffer.alloc(0);this.stderrBytes=0;
  this.readyState=false;this.sequence=0;this.failure=null;this.pending=null;this.attemptSent=false;this.lastProviderRequests=0;
  this.ready=new Promise((resolve,reject)=>{this.readyResolve=resolve;this.readyReject=reject;});this.ready.catch(()=>{});
  this.exited=new Promise(resolve=>{this.exitResolve=resolve;});
  child.stdout.on('data',data=>this.receive(data));
  child.stderr.on('data',data=>{this.stderrBytes+=data.length;if(this.stderrBytes>16384)this.abort(Error('atomic_count_ssh_output'));});
  child.on('error',()=>this.abort(Error('atomic_count_ssh_failed')));
  child.on('close',code=>{this.exitResolve(code);if(!this.closing)this.abort(Error('atomic_count_ssh_closed'));});
  child.stdin.on('error',()=>this.abort(Error('atomic_count_ssh_write')));
 }
 abort(error=Error('atomic_count_ssh_failed')){
  if(this.failure)return;this.failure=error;this.readyReject(error);
  if(this.pending){clearTimeout(this.pending.timer);this.pending.reject(error);this.pending=null;}
  this.child.stdin.destroy();this.child.kill('SIGKILL');
 }
 receive(data){
  try{
   this.buffer=Buffer.concat([this.buffer,data]);NEED(this.buffer.length<=32768,'ssh_output');
   while(this.buffer.includes(10)){
    const index=this.buffer.indexOf(10);NEED(index<=PROFILE.maxReportBytes,'ssh_output');
    let row;try{row=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(this.buffer.subarray(0,index)));}
    catch{throw Error('atomic_count_ssh_protocol');}this.buffer=this.buffer.subarray(index+1);
    if(!this.readyState){
     NEED(EXACT(row,['version','kind','programSha256','executionEnabled'])&&row.version===1
      &&row.kind==='japan-drive-atomic-count-ready-v1'&&row.programSha256===this.programSha256
      &&row.executionEnabled===PROFILE.executionEnabled,'ssh_ready');
     this.readyState=true;this.readyResolve();continue;
    }
    const pending=this.pending;NEED(pending&&row?.id===pending.id&&typeof row.ok==='boolean','ssh_protocol');
    if(!row.ok){
     NEED(EXACT(row,['id','ok','error'])&&REMOTE_ERRORS.has(row.error),'ssh_protocol');
     this.pending=null;clearTimeout(pending.timer);
     if(['execution_disabled','known_refusal'].includes(row.error))this.lastProviderRequests=0;
     pending.reject(Error('atomic_count_remote_refused'));continue;
    }
    NEED(EXACT(row,['id','ok','result']),'ssh_protocol');
    if(pending.id===1){
     boundFixedHostReport(row.result,this.programSha256);this.lastProviderRequests=row.result.providerRequests;
    }else{
     NEED(EXACT(row.result,['closed','providerRequests'])&&row.result.closed===true
      &&row.result.providerRequests===this.lastProviderRequests,'ssh_close');this.closing=true;
    }
    this.pending=null;clearTimeout(pending.timer);pending.resolve(row.result);
   }
  }catch{this.abort(Error('atomic_count_ssh_protocol'));}
 }
 async write(bytes){
  NEED(!this.failure,'ssh_closed');
  await new Promise((resolve,reject)=>this.child.stdin.write(bytes,error=>error?reject(Error('atomic_count_ssh_write')):resolve()));
 }
 async call(method){
  NEED(this.readyState&&!this.pending&&!this.failure&&!this.closing,'ssh_sequence');
  const id=++this.sequence;NEED(id===1&&method==='japan_drive_atomic_count_v1'||id===2&&method==='close','ssh_sequence');
  if(id===1){this.attemptSent=true;this.lastProviderRequests=null;}
  const result=new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>this.abort(Error('atomic_count_ssh_timeout')),id===1?65000:10000);
   this.pending={id,resolve,reject,timer};
  });result.catch(()=>{});
  await this.write(Buffer.from(JSON.stringify({version:1,id,method,params:{}})+'\n'));
  return result;
 }
 async close(){
  await this.call('close');this.child.stdin.end();let timer;
  try{
   const code=await Promise.race([this.exited,new Promise((_,reject)=>{timer=setTimeout(()=>{
    this.abort(Error('atomic_count_ssh_timeout'));reject(this.failure);
   },10000);})]);NEED(code===0&&!this.failure&&this.buffer.length===0,'ssh_exit');
  }finally{clearTimeout(timer);}
 }
}

export function fixedCountRemoteCommand(hostProgram,nodeProgram){
 NEED(Buffer.isBuffer(hostProgram)&&hostProgram.length>0&&hostProgram.length<=128*1024
  &&Buffer.isBuffer(nodeProgram)&&nodeProgram.length>0&&nodeProgram.length<=2*1024*1024,'program_size');
 NEED(HASH(hostProgram)===PROFILE.reviewedHostProgramSha256&&HASH(nodeProgram)===PROFILE.reviewedProgramSha256,'program_binding');
 const bootstrap='import hashlib,os,sys;host=sys.stdin.buffer.read('+hostProgram.length+');assert len(host)=='+hostProgram.length
  +';assert hashlib.sha256(host).hexdigest()=='+QUOTE(HASH(hostProgram))
  +';program=sys.stdin.buffer.read('+nodeProgram.length+');assert len(program)=='+nodeProgram.length
  +';assert hashlib.sha256(program).hexdigest()=='+QUOTE(HASH(nodeProgram))
  +';scope={"__name__":"__fixed_probe_host__"};exec(compile(host,"<reviewed-fixed-japan-capability>","exec"),scope)'
  +';scope["host_main"](program,'+QUOTE(HASH(nodeProgram))+',{"SSH_CONNECTION":os.environ.pop("SSH_CONNECTION","")})';
 // Expansion happens in the remote sshd shell, before env clears its values.
 // No SetEnv, SendEnv, runner variable or protocol field can choose this peer.
 return '/usr/bin/env -i PATH=/usr/bin:/bin SSH_CONNECTION="$SSH_CONNECTION" /usr/bin/python3 -I -B -c '+QUOTE(bootstrap);
}

export async function openFixedCountSsh({controllerRoot=ROOT,program,privateKey,spawnImpl=spawn}={}){
 const known=path.join(controllerRoot,'docs/operations/regcloud-staging-known-hosts');
 NEED(HASH(await fs.readFile(known))===PROFILE.knownHostsSha256,'host_pin');
 NEED(typeof privateKey==='string'&&privateKey.length>0&&privateKey.length<=32768,'key_missing');
 const host=await fs.readFile(path.join(ROOT,'scripts/catalog-next/japan-drive-atomic-count-host-contract.py'));
 const command=fixedCountRemoteCommand(host,program),directory=await fs.mkdtemp(path.join(os.tmpdir(),'japan-fixed-capability-'));
 const key=path.join(directory,'key');
 let session;
 try{
  await fs.writeFile(key,privateKey+'\n',{mode:0o600,flag:'wx'});
  const args=['-F','/dev/null','-T','-i',key,'-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','ForwardAgent=no',
   '-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+known,'-o','GlobalKnownHostsFile=/dev/null','-o','UpdateHostKeys=no',
   '-o','ConnectTimeout=10','-o','ClearAllForwardings=yes','-o','ControlMaster=no','-o','ControlPath=none',
   '-o','ProxyCommand=none','-o','ProxyJump=none','-o','PermitLocalCommand=no','-o','ServerAliveInterval=20',
   '-o','ServerAliveCountMax=2','root@151.248.113.177',command];
  const child=spawnImpl('/usr/bin/ssh',args,{env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});
  session=new FixedCountSshSession(child,HASH(program));
  const timer=setTimeout(()=>session.abort(Error('atomic_count_ssh_timeout')),30000);
  try{await session.write(Buffer.concat([host,program]));await session.ready;return session;}
  finally{clearTimeout(timer);}
 }catch(error){session?.abort();throw error;}
 finally{await fs.rm(directory,{recursive:true,force:true});}
}

const WORKER_KEYS=['version','kind','status','completed','passed','errorCode','startedAt','finishedAt','sourceVerified',
 'invocation','sourceAudit','executionEnabled','acceptedBindingHistorical','installedRuntimeClaimed','scopeSha256','priorConstantReceiptSha256',
 'host','providerRequests','usageWritesMayHaveOccurred','sourceCacheReads','physicalTableReferences','databaseRowsScanned',
 'sourceRowsExported','sourceCacheWrites','countEstablished','exactTotal'];
const SAFE_ERRORS=new Set(['invocation_invalid','arguments','execution_disabled','permission_pending','known_refusal','source_unverified','host_refused','ssh_failed']);
const AUDIT_KEYS=['nativeSha','nativeTree','installedRuntimeClaimed','moduleCount','sourceBytes','sourceManifestSha256','reviewedSourcesSha256',
 'bundleSha256','bundleBytes','providerRequests','hostRequests','credentialReads','deniedIo','externals','programBytes','programSha256'];
const EXTERNALS=['geoip-country','node:assert/strict','node:async_hooks','node:crypto','node:fs','node:net','node:path','node:timers/promises','node:util','node:zlib','react','server-only'];
export function boundFixedCountReport(report){
 NEED(EXACT(report,WORKER_KEYS)&&report.version===1&&report.kind==='japan-drive-atomic-count-diagnostic-v1'
  &&['completed','refused'].includes(report.status)&&typeof report.completed==='boolean'&&typeof report.passed==='boolean'
  &&typeof report.sourceVerified==='boolean'&&report.executionEnabled===PROFILE.executionEnabled
  &&report.acceptedBindingHistorical===true&&typeof report.installedRuntimeClaimed==='boolean'
  &&[null,0,1].includes(report.providerRequests)&&typeof report.usageWritesMayHaveOccurred==='boolean'
  &&[null,0,1,2].includes(report.sourceCacheReads)&&[null,2].includes(report.physicalTableReferences)
  &&report.databaseRowsScanned===null&&report.sourceRowsExported===0&&report.sourceCacheWrites===0
  &&typeof report.countEstablished==='boolean'&&(report.exactTotal===null||Number.isSafeInteger(report.exactTotal)&&report.exactTotal>=0)
  &&report.scopeSha256===PROFILE.scopeSha256&&report.priorConstantReceiptSha256===PROFILE.priorConstantReceiptSha256,'report_schema');
 NEED(report.errorCode===null||SAFE_ERRORS.has(report.errorCode),'report_schema');
 NEED([report.startedAt,report.finishedAt].every(value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value)))
  &&Date.parse(report.finishedAt)>=Date.parse(report.startedAt)&&Date.parse(report.finishedAt)-Date.parse(report.startedAt)<=180000,'report_schema');
 if(report.invocation!==null){
  const v=report.invocation;NEED(EXACT(v,['version','event','sourceSha','approvedSourceSha','markerPath'])&&v.version===1&&v.event==='push'
   &&[v.sourceSha,v.approvedSourceSha].every(value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value))
   &&v.sourceSha!==v.approvedSourceSha&&v.markerPath===MARKER,'report_schema');
 }
 if(report.sourceAudit!==null){const a=report.sourceAudit;NEED(EXACT(a,AUDIT_KEYS)&&a.nativeSha===PROFILE.nativeSha&&a.nativeTree===PROFILE.nativeTree
   &&a.installedRuntimeClaimed===false&&a.moduleCount===PROFILE.reviewedModuleCount
   &&a.providerRequests===0&&a.hostRequests===0&&a.credentialReads===0&&a.deniedIo===0
   &&JSON.stringify(a.externals)===JSON.stringify(EXTERNALS)&&a.programSha256===PROFILE.reviewedProgramSha256
   &&a.sourceManifestSha256===PROFILE.reviewedRuntimeManifestSha256&&a.reviewedSourcesSha256===PROFILE.reviewedSourcesSha256
   &&['sourceManifestSha256','reviewedSourcesSha256','bundleSha256','programSha256'].every(key=>HEX(a[key]))
   &&['sourceBytes','bundleBytes','programBytes'].every(key=>Number.isSafeInteger(a[key])&&a[key]>0&&a[key]<=2*1024*1024),'report_schema');}
 NEED(!report.sourceVerified||report.sourceAudit!==null&&report.invocation!==null,'report_schema');
 if(report.host){NEED(report.sourceVerified&&report.sourceAudit!==null,'report_schema');boundFixedHostReport(report.host,report.sourceAudit.programSha256);
  NEED(report.providerRequests===report.host.providerRequests&&report.usageWritesMayHaveOccurred===report.host.usageWritesMayHaveOccurred
   &&report.installedRuntimeClaimed===report.host.bindingVerifiedBefore,'report_schema');
  const runtime=report.host.runtime;
  if(runtime?.kind==='japan-drive-atomic-count-runtime-v1')NEED(report.sourceCacheReads===runtime.counters.sourceCacheReads
   &&report.physicalTableReferences===runtime.physicalTableReferences,'report_schema');
 }else NEED(!report.installedRuntimeClaimed,'report_schema');
 if(report.completed)NEED(report.status==='completed'&&report.errorCode===null&&report.host?.completed===true&&report.passed===report.host.passed,'report_schema');
 else NEED(report.status==='refused'&&!report.passed&&SAFE_ERRORS.has(report.errorCode),'report_schema');
 const established=report.completed&&report.passed&&report.host?.bindingVerifiedAfter===true&&report.host?.runtime?.passed===true;
 NEED(report.countEstablished===Boolean(established)&&report.exactTotal===(established?report.host.runtime.exactTotal:null),'report_schema');
 NEED(Buffer.byteLength(JSON.stringify(report))<=PROFILE.maxReportBytes,'report_size');return report;
}
export async function executeFixedCount({runtimeRoot,controllerRoot=ROOT,environment=process.env,openSsh=openFixedCountSsh}={}){
 const privateKey=environment.SSH_PRIVATE_KEY;delete environment.SSH_PRIVATE_KEY;delete process.env.SSH_PRIVATE_KEY;
 const report={version:1,kind:'japan-drive-atomic-count-diagnostic-v1',status:'refused',completed:false,passed:false,
  errorCode:'invocation_invalid',startedAt:new Date().toISOString(),finishedAt:new Date().toISOString(),sourceVerified:false,
  invocation:null,sourceAudit:null,executionEnabled:PROFILE.executionEnabled,acceptedBindingHistorical:true,installedRuntimeClaimed:false,
  scopeSha256:PROFILE.scopeSha256,priorConstantReceiptSha256:PROFILE.priorConstantReceiptSha256,host:null,providerRequests:0,
  usageWritesMayHaveOccurred:false,sourceCacheReads:0,physicalTableReferences:null,databaseRowsScanned:null,sourceRowsExported:0,
  sourceCacheWrites:0,countEstablished:false,exactTotal:null};let session;
 try{
  report.invocation=verifyFixedCountInvocation({root:controllerRoot,environment});report.errorCode='source_unverified';
  const prepared=await prepareFixedCountRuntime(runtimeRoot);report.sourceVerified=true;report.sourceAudit=prepared.audit;
  report.errorCode='execution_disabled';NEED(PROFILE.executionEnabled,'execution_disabled');
  report.errorCode='permission_pending';NEED(countExecutionBindingReady(),'permission_pending');
  report.errorCode='known_refusal';NEED(PROFILE.knownRefusedUntilMs===null||Date.now()>=PROFILE.knownRefusedUntilMs,'known_refusal');
  report.errorCode='ssh_failed';session=await openSsh({controllerRoot,program:prepared.program,privateKey});
  report.providerRequests=null;report.usageWritesMayHaveOccurred=true;report.sourceCacheReads=null;
  report.host=await session.call('japan_drive_atomic_count_v1');
  report.providerRequests=report.host.providerRequests;report.usageWritesMayHaveOccurred=report.host.usageWritesMayHaveOccurred;
  report.installedRuntimeClaimed=report.host.bindingVerifiedBefore;
  if(report.host.runtime?.kind==='japan-drive-atomic-count-runtime-v1'){
   report.sourceCacheReads=report.host.runtime.counters.sourceCacheReads;report.physicalTableReferences=report.host.runtime.physicalTableReferences;
  }
  await session.close();report.completed=report.host.completed;report.passed=report.host.passed;report.status=report.completed?'completed':'refused';
  report.errorCode=report.completed?null:'host_refused';
  report.countEstablished=report.completed&&report.passed;report.exactTotal=report.countEstablished?report.host.runtime.exactTotal:null;
 }catch{
  if(session&&!report.host){report.providerRequests=session.attemptSent?session.lastProviderRequests:0;
   report.usageWritesMayHaveOccurred=session.attemptSent;report.sourceCacheReads=session.attemptSent?null:0;}
  session?.abort();
 }finally{report.finishedAt=new Date().toISOString();}
 return boundFixedCountReport(report);
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  NEED(process.argv.length===4&&['--verify-native','--run'].includes(process.argv[2]),'arguments');
  if(process.argv[2]==='--verify-native'){
   const invocation=verifyFixedCountInvocation(),prepared=await prepareFixedCountRuntime(path.resolve(process.argv[3]));
   NEED(countExecutionBindingReady(),'permission_pending');
   process.stdout.write(JSON.stringify({verified:true,executionEnabled:PROFILE.executionEnabled,invocation,sourceAudit:prepared.audit})+'\n');
  }else{const report=await executeFixedCount({runtimeRoot:path.resolve(process.argv[3])});
   process.stdout.write(JSON.stringify(report)+'\n');if(!report.completed)process.exitCode=1;}
 }catch{process.stdout.write(JSON.stringify({verified:false,errorCode:'atomic_count_entry_refused'})+'\n');process.exitCode=1;}
}

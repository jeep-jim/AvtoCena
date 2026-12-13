import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawn,execFileSync} from 'node:child_process';
import {reviewGroupedObservation} from './package.mjs';
import {verifyGroupedInvocation,CONTROLLER_ROOT} from './entry.mjs';
const HERE=fileURLToPath(new URL('./',import.meta.url));
const PROFILE=Object.freeze(JSON.parse(await fs.readFile(path.join(HERE,'profile.template.json'),'utf8')));
const BINDING=Object.freeze(JSON.parse(await fs.readFile(path.join(HERE,'review-binding.template.json'),'utf8')));
const HASH=value=>createHash('sha256').update(value).digest('hex');
const NEED=(value,code)=>{if(!value)throw Error('group_runner_'+code);};
const EXACT=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const HEX=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const QUOTE=value=>"'"+value.replaceAll("'","'\"'\"'")+"'";
export function assertReviewedGroupedBinding(prepared){
 const a=prepared?.audit;
 NEED(PROFILE.executionEnabled===true&&a?.executionEnabled===true&&/^sha256:[a-f0-9]{64}$/.test(PROFILE.acceptedImageId)
  &&HEX(PROFILE.acceptedReceiptSha256)&&PROFILE.nativeSha===BINDING.nativeSha&&a.nativeSha===BINDING.nativeSha
  &&a.nativeTree===BINDING.nativeTree&&a.moduleCount===BINDING.moduleCount,'permission_pending');
 for(const key of ['sourceManifestSha256','reviewedSourcesSha256','profileSha256','programSha256','hostProgramSha256'])
  NEED(HEX(BINDING[key])&&a[key]===BINDING[key],'program_binding');
 NEED(HASH(prepared.program)===BINDING.programSha256&&HASH(prepared.host)===BINDING.hostProgramSha256
  &&a.providerRequests===0&&a.hostRequests===0&&a.credentialReads===0&&a.installedRuntimeClaimed===false,'program_binding');
}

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

// Reuse the identical closed Python runtime schema on both sides. Only the
// reviewed local host source is evaluated; the remote report is JSON data.
export function boundGroupedRuntimeReport(value,prepared){
 NEED(HASH(prepared.host)===prepared.audit.hostProgramSha256,'program_binding');
 const o=value?.observation,w=o?.diagnosticAggregateWeight;
 if(w!==null&&w!==undefined)NEED(prepared.profile.compilerRevision==='japan-awd-dictionaries-v1'
  &&Number.isSafeInteger(w)&&w>=0&&!Object.is(w,-0)&&o.completed===false&&o.passed===false&&o.status==='refused'
  &&o.reason==='ordinary_dictionary_observed'&&o.phase==='cohort_validation'
  &&Number.isSafeInteger(o.groupRows)&&o.groupRows>0&&o.groupRows<=500&&w>=o.groupRows
  &&o.exactTotal===null&&o.sourceTotal===null&&[o.knownWeight,o.unknownWeight,o.unknownGroups].every(v=>Number.isSafeInteger(v)&&v>=0)
  &&o.knownWeight+o.unknownWeight===w&&o.unknownGroups<=o.groupRows&&o.unknownWeight>=o.unknownGroups
  &&o.sourceReceipt?.outcome==='fresh'&&o.sourceReceipt?.supplierAttempted===true
  &&o.sourceReceipt?.observedAt===o.observedAt&&typeof o.observedAt==='string'
  &&value.counters?.providerRequests===1&&value.counters?.usageReservationCalls===1&&value.counters?.usageCasConfirmed===1,'runtime_schema');
 const source="import base64,json,sys;v=json.load(sys.stdin);s={'__name__':'__group_report_validator__'};exec(compile(base64.b64decode(v['host']),'<reviewed-group-validator>','exec'),s);r=s['runtime_report'](json.dumps(v['value'],allow_nan=False).encode());sys.stdout.write(json.dumps(r,separators=(',',':'),allow_nan=False))";
 let raw;try{raw=execFileSync('/usr/bin/python3',['-I','-B','-c',source],{
  input:JSON.stringify({host:Buffer.from(prepared.host).toString('base64'),value}),encoding:'utf8',
  env:{PATH:'/usr/bin:/bin'},stdio:['pipe','pipe','ignore'],timeout:5000,maxBuffer:8192});}catch{throw Error('group_runner_runtime_schema');}
 const checked=JSON.parse(raw);NEED(JSON.stringify(checked)===JSON.stringify(value),'runtime_schema');return checked;
}
export function boundGroupedHostReport(value,prepared){
 NEED(EXACT(value,HOST_KEYS)&&value.version===1&&value.kind==='japan-drive-group-count-host-v1','host_schema');
 NEED(value.runtimeSha===PROFILE.nativeSha&&value.imageId===PROFILE.acceptedImageId
  &&value.acceptedReceiptSha256===PROFILE.acceptedReceiptSha256&&value.scopeSha256===prepared.audit.profileSha256
  &&value.programSha256===prepared.audit.programSha256&&value.peerSource==='sshd-SSH_CONNECTION'&&value.peerExported===false
  &&value.knownRefusalScope==='current-bounded-failure-metadata-before-request'&&value.knownRefusedUntilMs===null,'host_binding');
 for(const key of ['completed','passed','lockAcquired','bindingVerifiedBefore','bindingVerifiedAfter','nodeStarted','nodeExited','usageWritesMayHaveOccurred'])NEED(typeof value[key]==='boolean','host_schema');
 NEED((value.providerRequests===null||Number.isSafeInteger(value.providerRequests)&&value.providerRequests>=0&&value.providerRequests<=96)&&[value.containerIdentitySha256,value.ingressSha256].every(v=>v===null||HEX(v))
  &&[null,...HOST_ERRORS].includes(value.errorCode)&&value.hostFileWrites===0&&value.leaseOperations===0&&value.publicationOperations===0,'host_schema');
 const lock=value.lockFailure;
 NEED(lock===null||EXACT(lock,['stage','reason','errno'])&&value.errorCode==='runtime_lock'
  &&typeof lock.stage==='string'&&typeof lock.reason==='string'&&Object.hasOwn(LOCK_FAILURE_REASONS,lock.stage)
  &&LOCK_FAILURE_REASONS[lock.stage].includes(lock.reason)&&(lock.errno===null||Number.isInteger(lock.errno)&&lock.errno>0&&lock.errno<4096)
  &&(lock.stage!=='metadata'||lock.errno===null),'host_schema');
 NEED(EXACT(value.hostReads,['ingress','containerProjection','health'])&&Object.values(value.hostReads).every(v=>Number.isInteger(v)&&v>=0&&v<=2),'host_schema');
 NEED(GUARD_STAGES.has(value.guardStage)&&(value.bindingChanges===null||EXACT(value.bindingChanges,BINDING_FIELDS)
  &&Object.values(value.bindingChanges).every(v=>typeof v==='boolean')),'host_schema');
 if(value.bindingChanges!==null)NEED(value.nodeExited&&value.bindingVerifiedBefore&&value.hostReads.containerProjection===2
  &&['after_container_check','after_container_compare','after_health','complete'].includes(value.guardStage),'host_schema');
 if(['after_container_compare','after_health','complete'].includes(value.guardStage))NEED(value.bindingChanges!==null,'host_schema');
 if(value.guardStage==='complete')NEED(value.bindingVerifiedAfter,'host_schema');
 if(value.bindingChanges&&Object.values(value.bindingChanges).some(Boolean))NEED(!value.bindingVerifiedAfter&&!value.completed
  &&HOST_ERRORS.has(value.errorCode)&&['after_container_check','after_container_compare'].includes(value.guardStage),'host_schema');
 NEED(!value.bindingVerifiedBefore||value.lockAcquired&&HEX(value.containerIdentitySha256)&&HEX(value.ingressSha256),'host_schema');
 NEED(!value.nodeStarted||value.bindingVerifiedBefore,'host_schema');NEED(!value.nodeExited||value.nodeStarted,'host_schema');
 NEED(!value.bindingVerifiedAfter||value.nodeExited&&value.bindingVerifiedBefore&&Object.values(value.hostReads).every(v=>v===2)
  &&value.guardStage==='complete'&&value.bindingChanges!==null&&Object.values(value.bindingChanges).every(v=>v===false),'host_schema');
 if(!value.nodeStarted)NEED(value.providerRequests===0&&!value.usageWritesMayHaveOccurred&&value.runtime===null,'host_schema');
 if(value.nodeStarted&&value.runtime===null)NEED(value.providerRequests===null&&value.usageWritesMayHaveOccurred,'host_schema');
 if(value.runtime!==null){
  const runtime=boundGroupedRuntimeReport(value.runtime,prepared);NEED(value.nodeExited,'host_schema');
  if(runtime.kind==='japan-drive-group-count-runtime-v1')NEED(value.providerRequests===runtime.counters.providerRequests
   &&value.usageWritesMayHaveOccurred===(runtime.counters.usageCasAttempts>0),'host_schema');
  else NEED(value.providerRequests===null&&value.usageWritesMayHaveOccurred,'host_schema');
 }
 if(value.completed)NEED(value.bindingVerifiedAfter&&value.runtime?.completed===true&&value.errorCode===null&&value.passed===value.runtime.passed,'host_schema');
 else NEED(!value.passed&&HOST_ERRORS.has(value.errorCode),'host_schema');
 NEED(Buffer.byteLength(JSON.stringify(value))<=PROFILE.maxReportBytes,'host_size');return value;
}


const REMOTE_ERRORS=new Set(['execution_disabled','known_refusal','already_attempted','closed','sequence','frame_size',
 'frame_shape','method','host_adapter_unbound','protocol_refused']);
class GroupedCountSshSession{
 constructor(child,prepared){
  this.prepared=prepared;const programSha256=prepared.audit.programSha256;
  this.child=child;this.programSha256=programSha256;this.buffer=Buffer.alloc(0);this.stderrBytes=0;
  this.readyState=false;this.sequence=0;this.failure=null;this.pending=null;this.attemptSent=false;this.lastProviderRequests=0;
  this.ready=new Promise((resolve,reject)=>{this.readyResolve=resolve;this.readyReject=reject;});this.ready.catch(()=>{});
  this.exited=new Promise(resolve=>{this.exitResolve=resolve;});
  child.stdout.on('data',data=>this.receive(data));
  child.stderr.on('data',data=>{this.stderrBytes+=data.length;if(this.stderrBytes>16384)this.abort(Error('group_runner_ssh_output'));});
  child.on('error',()=>this.abort(Error('group_runner_ssh_failed')));
  child.on('close',code=>{this.exitResolve(code);if(!this.closing)this.abort(Error('group_runner_ssh_closed'));});
  child.stdin.on('error',()=>this.abort(Error('group_runner_ssh_write')));
 }
 abort(error=Error('group_runner_ssh_failed')){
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
    catch{throw Error('group_runner_ssh_protocol');}this.buffer=this.buffer.subarray(index+1);
    if(!this.readyState){
     NEED(EXACT(row,['version','kind','programSha256','executionEnabled'])&&row.version===1
      &&row.kind==='japan-drive-group-count-ready-v1'&&row.programSha256===this.programSha256
      &&row.executionEnabled===PROFILE.executionEnabled,'ssh_ready');
     this.readyState=true;this.readyResolve();continue;
    }
    const pending=this.pending;NEED(pending&&row?.id===pending.id&&typeof row.ok==='boolean','ssh_protocol');
    if(!row.ok){
     NEED(EXACT(row,['id','ok','error'])&&REMOTE_ERRORS.has(row.error),'ssh_protocol');
     this.pending=null;clearTimeout(pending.timer);
     if(['execution_disabled','known_refusal'].includes(row.error))this.lastProviderRequests=0;
     pending.reject(Error('group_runner_remote_refused'));continue;
    }
    NEED(EXACT(row,['id','ok','result']),'ssh_protocol');
    if(pending.id===1){
     boundGroupedHostReport(row.result,this.prepared);this.lastProviderRequests=row.result.providerRequests;
    }else{
     NEED(EXACT(row.result,['closed','providerRequests'])&&row.result.closed===true
      &&row.result.providerRequests===this.lastProviderRequests,'ssh_close');this.closing=true;
    }
    this.pending=null;clearTimeout(pending.timer);pending.resolve(row.result);
   }
  }catch{this.abort(Error('group_runner_ssh_protocol'));}
 }
 async write(bytes){
  NEED(!this.failure,'ssh_closed');
  await new Promise((resolve,reject)=>this.child.stdin.write(bytes,error=>error?reject(Error('group_runner_ssh_write')):resolve()));
 }
 async call(method){
  NEED(this.readyState&&!this.pending&&!this.failure&&!this.closing,'ssh_sequence');
  const id=++this.sequence;NEED(id===1&&method==='japan_drive_group_count_v1'||id===2&&method==='close','ssh_sequence');
  if(id===1){this.attemptSent=true;this.lastProviderRequests=null;}
  const result=new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>this.abort(Error('group_runner_ssh_timeout')),id===1?1205000:10000);
   this.pending={id,resolve,reject,timer};
  });result.catch(()=>{});
  await this.write(Buffer.from(JSON.stringify({version:1,id,method,params:{}})+'\n'));
  return result;
 }
 async close(){
  await this.call('close');this.child.stdin.end();let timer;
  try{
   const code=await Promise.race([this.exited,new Promise((_,reject)=>{timer=setTimeout(()=>{
    this.abort(Error('group_runner_ssh_timeout'));reject(this.failure);
   },10000);})]);NEED(code===0&&!this.failure&&this.buffer.length===0,'ssh_exit');
  }finally{clearTimeout(timer);}
 }
}

export function fixedGroupedRemoteCommand(hostProgram,nodeProgram){
 NEED(Buffer.isBuffer(hostProgram)&&hostProgram.length>0&&hostProgram.length<=128*1024
  &&Buffer.isBuffer(nodeProgram)&&nodeProgram.length>0&&nodeProgram.length<=2*1024*1024,'program_size');
 NEED(HASH(hostProgram)===BINDING.hostProgramSha256&&HASH(nodeProgram)===BINDING.programSha256,'program_binding');
 const bootstrap='import hashlib,os,sys;host=sys.stdin.buffer.read('+hostProgram.length+');assert len(host)=='+hostProgram.length
  +';assert hashlib.sha256(host).hexdigest()=='+QUOTE(HASH(hostProgram))
  +';program=sys.stdin.buffer.read('+nodeProgram.length+');assert len(program)=='+nodeProgram.length
  +';assert hashlib.sha256(program).hexdigest()=='+QUOTE(HASH(nodeProgram))
  +';scope={"__name__":"__fixed_probe_host__"};exec(compile(host,"<reviewed-fixed-japan-group-count>","exec"),scope)'
  +';scope["host_main"](program,'+QUOTE(HASH(nodeProgram))+',{"SSH_CONNECTION":os.environ.pop("SSH_CONNECTION","")})';
 // Expansion happens in the remote sshd shell, before env clears its values.
 // No SetEnv, SendEnv, runner variable or protocol field can choose this peer.
 return '/usr/bin/env -i PATH=/usr/bin:/bin SSH_CONNECTION="$SSH_CONNECTION" /usr/bin/python3 -I -B -c '+QUOTE(bootstrap);
}

export async function openGroupedCountSsh({controllerRoot=CONTROLLER_ROOT,prepared,privateKey,spawnImpl=spawn}={}){
 const program=prepared.program;assertReviewedGroupedBinding(prepared);
 const known=path.join(controllerRoot,'docs/operations/regcloud-staging-known-hosts');
 NEED(HASH(await fs.readFile(known))===BINDING.knownHostsSha256,'host_pin');
 NEED(typeof privateKey==='string'&&privateKey.length>0&&privateKey.length<=32768,'key_missing');
 const host=Buffer.from(prepared.host);
 const command=fixedGroupedRemoteCommand(host,program),directory=await fs.mkdtemp(path.join(os.tmpdir(),'japan-fixed-capability-'));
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
  session=new GroupedCountSshSession(child,prepared);
  const timer=setTimeout(()=>session.abort(Error('group_runner_ssh_timeout')),30000);
  try{await session.write(Buffer.concat([host,program]));await session.ready;return session;}
  finally{clearTimeout(timer);}
 }catch(error){session?.abort();throw error;}
 finally{await fs.rm(directory,{recursive:true,force:true});}
}



export async function executeGroupedObservation({runtimeRoot,controllerRoot=CONTROLLER_ROOT,environment=process.env,openSsh=openGroupedCountSsh}={}){
 const privateKey=environment.SSH_PRIVATE_KEY;delete environment.SSH_PRIVATE_KEY;delete process.env.SSH_PRIVATE_KEY;
 const report={version:1,kind:'japan-drive-group-count-run-v1',startedAt:new Date().toISOString(),finishedAt:new Date().toISOString(),
  completed:false,passed:false,errorCode:'invocation_invalid',invocation:null,sourceAudit:null,host:null,
  providerRequests:0,usageWritesMayHaveOccurred:false,countEstablished:false,exactTotal:null,
  sourceRowsExported:0,sourceCacheWrites:0,applicationWrites:0,hostFileWrites:0,productionCapabilityActivated:false};
 let session;
 try{
  report.invocation=await verifyGroupedInvocation({root:controllerRoot,environment});
  report.errorCode='source_unverified';const prepared=await reviewGroupedObservation(runtimeRoot);report.sourceAudit=prepared.audit;
  report.errorCode='permission_pending';assertReviewedGroupedBinding(prepared);
  report.errorCode='ssh_failed';session=await openSsh({controllerRoot,prepared,privateKey});
  report.providerRequests=null;report.usageWritesMayHaveOccurred=true;
  report.host=await session.call('japan_drive_group_count_v1');
  report.providerRequests=report.host.providerRequests;report.usageWritesMayHaveOccurred=report.host.usageWritesMayHaveOccurred;
  await session.close();report.completed=report.host.completed;report.passed=report.host.passed;
  report.errorCode=report.completed?null:'host_refused';
  report.countEstablished=report.completed&&report.passed&&report.host.bindingVerifiedAfter===true;
  report.exactTotal=report.countEstablished?(report.host.runtime.dictionary??report.host.runtime.observation).exactTotal:null;
 }catch{
  if(session&&!report.host){report.providerRequests=session.attemptSent?session.lastProviderRequests:0;report.usageWritesMayHaveOccurred=session.attemptSent;}
  session?.abort();
 }finally{report.finishedAt=new Date().toISOString();}
 NEED((report.providerRequests===null||Number.isSafeInteger(report.providerRequests)&&report.providerRequests>=0&&report.providerRequests<=96)&&Buffer.byteLength(JSON.stringify(report))<=PROFILE.maxReportBytes,'report_size');
 return report;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  NEED(process.argv.length===4&&['--verify-native','--run'].includes(process.argv[2]),'arguments');
  if(process.argv[2]==='--verify-native'){
   const invocation=await verifyGroupedInvocation(),prepared=await reviewGroupedObservation(path.resolve(process.argv[3]));
   assertReviewedGroupedBinding(prepared);
   process.stdout.write(JSON.stringify({verified:true,executionEnabled:PROFILE.executionEnabled,invocation,sourceAudit:prepared.audit})+'\n');
  }else{const report=await executeGroupedObservation({runtimeRoot:path.resolve(process.argv[3])});
   process.stdout.write(JSON.stringify(report)+'\n');if(!report.completed)process.exitCode=1;}
 }catch{process.stdout.write(JSON.stringify({verified:false,errorCode:'group_entry_refused'})+'\n');process.exitCode=1;}
}

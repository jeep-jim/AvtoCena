import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createReadonlyStateReader} from './inspect-code-outcome-45841493341.mjs';
import {inspectChinaPublicationState,validateChinaAcceptedState,validateChinaPublicationIntent,validateChinaLease,
  checkedChinaStateStorageFailure} from './china-state.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const MARKER='.github/market-runs/japan-cleanup51-readonly.json';
export const REPORT='catalog-next-japan-cleanup51-report.json';
export const OPERATION='inspect-japan-cleanup51';
const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/japan-cleanup51-readonly.yml@refs/heads/main';
export const EXACT=Object.freeze({runId:'46196707385',attempt:'1',revision:'a4aa19b04055534ddbeda443be127f11f60a941b',
  nonce:'053be953501ada18bf92a2aacc26b192',runtimeSha:'ba3517da5d0597548d130fb8c399dc735b5c2aae',
  imageId:'sha256:891f08f13caf387e1adfac429fc13238f5aab5cdf39659c7dcd189f68053dff6',
  retainedRuntimeSha:'5b1e513dc9af3735e3b757c6fe7da763aa92837e',
  witnessSha256:'bb3db083698ede4e298334bec5111f4d94d3ae993e5aca6de894a4ae52b0c4a9'});
export const SOURCE_HASHES=Object.freeze({host:'f3a5371efe2bd6b99105f0fa67b8aa9496ff533752bed4428b5c3c970eeb61b7',
  policy:'e04ffcae01be1216df266866e4492d723c9f7c0289c597d2639b198d87f32366',probe:'315484951002807b0c9dc833614b609aed106f077c47dea00e102973b4221f3d'});
export const LIMITS=Object.freeze({input:2*1024*1024,stdout:16*1024,stderr:16*1024,hostMs:90_000,killMs:2_000,report:32*1024});
const HOST_PIN='fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c';
const NAMES=['accepted','intent','lease'];
const hash=value=>createHash('sha256').update(value).digest('hex');
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const ordered=value=>Array.isArray(value)?value.map(ordered):object(value)
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
const canonical=value=>Buffer.from(JSON.stringify(ordered(value)));
const need=(value,code)=>{if(!value)throw Error('cleanup51_'+code);};
const instant=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(value)&&Number.isFinite(Date.parse(value));
const own=(value,key)=>{try{const d=Object.getOwnPropertyDescriptor(value??{},key);return d&&Object.hasOwn(d,'value')?d.value:undefined;}catch{return undefined;}};
const LOCAL_CODES=new Set(['workflow','capabilities','arguments','clock','sources','source_file','source_changed','source_hash','ssh_key',
  'host_pin','host_input','host_output','host_output_bound','host_stderr_bound','host_timeout','host_transport','host_exit','host_protocol',
  'privacy','state_observation','state_binding','state_read_incomplete','target_mismatch','active_lease','state_changed','host_binding','host_lock_release',
  'local_cleanup','report_size','cli_arguments','failed'].map(value=>'cleanup51_'+value));
const safeError=error=>{
  const code=own(error,'message');
  return LOCAL_CODES.has(code)||typeof code==='string'&&/^(?:readonly_invocation_(?:repository|ref_or_attempt|event|head_format|fixed_profile|git_unverified|head_mismatch|manual_source|marker_regular_file|marker_json|marker_contract|approved_parent|marker_only_diff|push_event_unverified|push_transition)|china_state_(?:storage_configuration|storage_credentials|storage_transport|storage_response_incomplete|storage_response_size|bucket_acl|privacy_changed|privacy_not_checked|object_acl|missing_changed|read|document|canonical_document|key)|china_private_(?:owner_only_acl_required|bucket_policy_unverified|duplicate_policy_keys|bucket_policy_grant_not_supported))$/.test(code)?code:'cleanup51_failed';
};
function storageFailure(error){try{return checkedChinaStateStorageFailure(own(error,'stateStorageFailure'));}catch{return null;}}

export function verifyInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_EVENT_NAME==='push'&&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect','workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}
async function pinnedFile(filename,maximum,expected){
  const before=await fs.lstat(filename);
  need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size>0&&before.size<=maximum,'source_file');
  const raw=await fs.readFile(filename),after=await fs.lstat(filename);
  need(raw.length===before.size&&['dev','ino','size','mtimeMs','ctimeMs'].every(key=>before[key]===after[key]),'source_changed');
  need(hash(raw)===expected,'source_hash');return raw;
}
export async function readPinnedSources(root=ROOT){
  const [host,policy,probe]=await Promise.all([
    // Replay the original release51 definition, independently of later live
    // transport changes. The historical checksum and selector stay unchanged.
    pinnedFile(path.join(root,'scripts/catalog-next/pinned/cleanup51-release-host.py'),512*1024,SOURCE_HASHES.host),
    pinnedFile(path.join(root,'scripts/regcloud-release-retention.py'),64*1024,SOURCE_HASHES.policy),
    pinnedFile(path.join(root,'scripts/catalog-next/inspect-japan-cleanup51-host.py'),96*1024,SOURCE_HASHES.probe),
  ]);
  let definition;
  const bootstrap=`import hashlib,json,sys;raw=sys.stdin.buffer.read(${probe.length});assert hashlib.sha256(raw).hexdigest()=='${SOURCE_HASHES.probe}';source=sys.stdin.buffer.read(${host.length}).decode();assert hashlib.sha256(source.encode()).hexdigest()=='${SOURCE_HASHES.host}';scope={'__name__':'cleanup51_definition'};exec(compile(raw,'<pinned-cleanup51-definition>','exec'),scope);print(json.dumps(scope['definition'](source),separators=(',',':')))`;
  try{definition=JSON.parse(execFileSync('/usr/bin/python3',['-I','-B','-c',bootstrap],
    {input:Buffer.concat([probe,host]),cwd:root,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},encoding:'utf8',maxBuffer:128*1024,timeout:5_000,stdio:['pipe','pipe','ignore']}));}
  catch{need(false,'sources');}
  need(definition?.version===1&&definition.kind==='japan-cleanup51-host-definition-v1'
    &&definition.hostSourceSha256===SOURCE_HASHES.host&&definition.policySourceSha256===SOURCE_HASHES.policy
    &&definition.targetRuntimeSha===EXACT.runtimeSha&&definition.targetImageId===EXACT.imageId&&definition.nonce===EXACT.nonce
    &&definition.expectedWitnessSha256===EXACT.witnessSha256&&definition.inputMaxBytes===LIMITS.input
    &&definition.reportMaxBytes>0&&definition.reportMaxBytes<=LIMITS.stdout
    &&['runId','attempt','revision'].every(key=>definition.owner?.[key]===EXACT[key]),'sources');
  for(const field of ['errorCodes','errorClasses','errorSites','resultStatuses'])need(Array.isArray(definition[field])&&definition[field].length<=2048
    &&new Set(definition[field]).size===definition[field].length&&definition[field].every(value=>value===null||typeof value==='string'&&/^[a-zA-Z0-9_]{1,160}$/.test(value)),'sources');
  return {host,policy,probe,definition};
}
function checkedObservation(name,value){
  need(exact(value,['found','etag','sha256','value'])&&typeof value.found==='boolean','state_observation');
  if(!value.found){need(value.etag===null&&value.sha256===null&&value.value===null,'state_observation');return value;}
  need(typeof value.etag==='string'&&/^"[^"\x00-\x20\x7f]{1,250}"$/.test(value.etag)
    &&typeof value.sha256==='string'&&/^[a-f0-9]{64}$/.test(value.sha256),'state_binding');
  const raw=canonical(value.value);need(raw.length<=256*1024&&hash(raw)===value.sha256,'state_binding');
  try{({accepted:validateChinaAcceptedState,intent:validateChinaPublicationIntent,lease:validateChinaLease})[name](value.value);}
  catch{need(false,'state_binding');}return value;
}
function targetMatches(view,binding=EXACT){
  const intent=view.intent.value,accepted=view.accepted.value;
  return inspectChinaPublicationState(view).status==='resolved'&&intent?.status==='aborted'&&intent.transition==='code-update'
    &&intent.resolution?.kind==='rolled_back'&&intent.nonce===binding.nonce
    &&['runId','attempt','revision'].every(key=>intent.owner?.[key]===binding[key])
    &&intent.candidate.runtimeSha===binding.runtimeSha&&intent.candidate.imageId===binding.imageId
    &&intent.previous.value?.current?.runtimeSha===binding.retainedRuntimeSha&&accepted?.current?.runtimeSha===binding.retainedRuntimeSha
    &&hash(canonical({accepted:view.accepted,intent:view.intent}))===binding.witnessSha256;
}
async function snapshot(reader,at,binding){
  const requestedAt=at(),raw={},observations={};
  const values=await Promise.allSettled(NAMES.map(name=>Promise.resolve().then(()=>reader.read(name))));
  for(let index=0;index<NAMES.length;index++){
    const name=NAMES[index],value=values[index];
    try{if(value.status==='rejected')throw value.reason;raw[name]=checkedObservation(name,value.value);
      observations[name]={valid:true,found:raw[name].found,sha256:raw[name].sha256,etagSha256:raw[name].etag===null?null:hash(raw[name].etag)};
    }catch(error){observations[name]={valid:false,errorCode:safeError(error),...(storageFailure(error)?{stateStorageFailure:storageFailure(error)}:{})};}
  }
  const receivedAt=at(),complete=NAMES.every(name=>observations[name].valid);
  const inactive=complete&&(!raw.lease.value||raw.lease.value.status==='released'||Date.parse(raw.lease.value.expiresAt)<=Date.parse(receivedAt));
  return {raw:complete?raw:null,summary:{requestedAt,receivedAt,complete,observations,
    resolved:complete&&inspectChinaPublicationState(raw).status==='resolved',targetMatches:complete&&targetMatches(raw,binding),noActiveLease:Boolean(inactive)}};
}

/** A separate, one-shot read-only program. Never instantiates the RPC adapter. */
export async function runPinnedHostProbe({root,directory,privateKey,input,probeBytes,spawnImpl=spawn}){
  need(typeof privateKey==='string'&&privateKey.length>0&&privateKey.length<=64*1024,'ssh_key');
  need(Buffer.isBuffer(probeBytes)&&probeBytes.length>0&&probeBytes.length<=96*1024&&hash(probeBytes)===SOURCE_HASHES.probe,'source_hash');
  const encoded=Buffer.from(JSON.stringify(input));need(encoded.length<=LIMITS.input,'host_input');
  const known=path.join(root,'docs/operations/regcloud-staging-known-hosts');
  try{await pinnedFile(known,64*1024,HOST_PIN);}catch{need(false,'host_pin');}
  const key=path.join(directory,'ssh-key');await fs.writeFile(key,privateKey+'\n',{mode:0o600,flag:'wx'});await fs.chmod(key,0o600);
  const quote=value=>"'"+value.replaceAll("'","'\\''")+"'";
  const bootstrap=`import hashlib,sys;raw=sys.stdin.buffer.read(${probeBytes.length});assert len(raw)==${probeBytes.length};assert hashlib.sha256(raw).hexdigest()=='${SOURCE_HASHES.probe}';exec(compile(raw,'<exact-cleanup51-readonly>','exec'))`;
  const command='/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -c '+quote(bootstrap);
  const args=['-F','/dev/null','-T','-i',key,'-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','ForwardAgent=no',
    '-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+known,'-o','GlobalKnownHostsFile=/dev/null','-o','UpdateHostKeys=no',
    '-o','ConnectTimeout=10','-o','ClearAllForwardings=yes','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=3',
    'root@151.248.113.177',command];
  try{return await new Promise((resolve,reject)=>{
    let child,stdout=[],stdoutBytes=0,stderrBytes=0,failed,finished=false,killTimer;
    const done=(error,value)=>{if(finished)return;finished=true;clearTimeout(timer);clearTimeout(killTimer);error?reject(error):resolve(value);};
    const fail=code=>{if(failed)return;failed=Error('cleanup51_'+code);
      killTimer=setTimeout(()=>{try{child?.kill('SIGKILL');}catch{}done(failed);},LIMITS.killMs);
      try{child?.stdin.destroy();child?.kill('SIGTERM');}catch{}};
    const timer=setTimeout(()=>fail('host_timeout'),LIMITS.hostMs);
    try{child=spawnImpl('/usr/bin/ssh',args,{env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});}
    catch{return done(Error('cleanup51_host_transport'));}
    child.once('error',()=>fail('host_transport'));child.stdin.on('error',()=>fail('host_transport'));
    child.stdout.on('data',chunk=>{stdoutBytes+=chunk.length;if(stdoutBytes>LIMITS.stdout)return fail('host_output_bound');if(!failed)stdout.push(chunk);});
    child.stderr.on('data',chunk=>{stderrBytes+=chunk.length;if(stderrBytes>LIMITS.stderr)fail('host_stderr_bound');});
    child.once('close',code=>{
      if(failed)return done(failed);if(code!==0)return done(Error('cleanup51_host_exit'));
      try{const value=JSON.parse(Buffer.concat(stdout).toString('utf8'));done(null,{value,stdoutBytes,stderrBytes});}
      catch{done(Error('cleanup51_host_protocol'));}
    });
    try{child.stdin.end(Buffer.concat([probeBytes,encoded]));}catch{fail('host_transport');}
  });}finally{await fs.rm(key,{force:true});}
}

// Closed host schema is finalized with the companion probe; private sources,
// exception strings, paths and document bodies never enter the public report.
export function checkedHostResult(value,witnessSha256,definition,binding=EXACT){
  need(exact(value,['version','kind','readOnly','prepared','resultStatus','status','errorCode','errorClass','errorSite',
    'targetRuntimeSha','targetImageId','witnessSha256','locksReleased','hostMutations','sourceRequests']),'host_output');
  need(value.version===1&&value.kind==='japan-cleanup51-host-inspection-v1'&&value.readOnly===true
    &&typeof value.prepared==='boolean'&&['prepared','terminal','failed'].includes(value.status)
    &&value.targetRuntimeSha===binding.runtimeSha&&value.targetImageId===binding.imageId&&value.witnessSha256===witnessSha256
    &&typeof value.locksReleased==='boolean'&&value.hostMutations===0&&value.sourceRequests===0,'host_binding');
  need(definition.errorCodes.includes(value.errorCode)&&definition.errorClasses.includes(value.errorClass)&&definition.errorSites.includes(value.errorSite)
    &&definition.resultStatuses.includes(value.resultStatus)&&value.prepared===(value.status!=='failed')
    &&(value.status==='failed'?value.errorCode!==null&&value.errorClass!==null&&value.errorSite!==null&&value.resultStatus===null
      :value.errorCode===null&&value.errorClass===null&&value.errorSite===null&&(value.status==='prepared'?value.resultStatus===null:value.resultStatus!==null)),'host_output');
  return JSON.parse(JSON.stringify(value));
}

/** Pure orchestration seam for synthetic offline fixtures. It has no default
 * storage/SSH capabilities. The executable runner always supplies EXACT. */
export async function collectCleanupInspection({reader,runHost,sources,binding=EXACT,now=()=>new Date().toISOString()}){
  const at=()=>{const value=now();need(instant(value),'clock');return value;};
  const report={version:1,kind:'japan-cleanup51-readonly-v1',selector:binding,readOnly:true,completed:false,status:'starting',startedAt:at(),
    hostMutations:0,storageWrites:0,sourceRequests:0,acceptanceVerified:false,cleanupAuthorized:false};
  let before,failure,stage='private_state';
  try{
    need((await reader.assertPrivateBucket())?.verified===true,'privacy');
    before=await snapshot(reader,at,binding);report.before=before.summary;need(before.raw,'state_read_incomplete');
    need(before.summary.targetMatches,'target_mismatch');need(before.summary.noActiveLease,'active_lease');
    const publication={accepted:before.raw.accepted,intent:before.raw.intent};
    const input={version:1,kind:'japan-cleanup51-host-input-v1',publication,currentState:publication,
      hostSource:sources.host.toString('utf8'),policySource:sources.policy.toString('utf8')};
    need(Buffer.byteLength(JSON.stringify(input))<=LIMITS.input,'host_input');
    stage='host_inspection';report.hostRequestedAt=at();const host=await runHost(input);report.hostReceivedAt=at();
    report.host=checkedHostResult(host.value,binding.witnessSha256,sources.definition,binding);
    need(report.host.locksReleased,'host_lock_release');
    need(Number.isSafeInteger(host.stdoutBytes)&&host.stdoutBytes>=0&&host.stdoutBytes<=LIMITS.stdout
      &&Number.isSafeInteger(host.stderrBytes)&&host.stderrBytes>=0&&host.stderrBytes<=LIMITS.stderr,'host_output');
    report.transport={stdoutBytes:host.stdoutBytes,stderrBytes:host.stderrBytes};
  }catch(error){failure=safeError(error);report.errorCode=failure;report.failureStage=stage;
    const detail=storageFailure(error);if(detail)report.stateStorageFailure=detail;
  }finally{
    if(before){
      const after=await snapshot(reader,at,binding);report.after=after.summary;
      report.stateStable=Boolean(before.raw&&after.raw&&NAMES.every(name=>['found','etag','sha256'].every(key=>before.raw[name][key]===after.raw[name][key])));
      if(!failure&&(!after.raw||!report.stateStable||!after.summary.targetMatches||!after.summary.noActiveLease)){
        failure='cleanup51_'+(!after.raw?'state_read_incomplete':!report.stateStable?'state_changed':!after.summary.noActiveLease?'active_lease':'target_mismatch');
        report.errorCode=failure;report.failureStage='state_recheck';
      }
    }
  }
  report.completed=!failure;report.status=failure?'failed':'complete';report.finishedAt=at();return report;
}

export async function runCleanupInspection({root=ROOT,environment=process.env,capabilities={},now=()=>new Date().toISOString(),log=()=>{}}={}){
  const defaults={verifyInvocation,readPinnedSources,createReader:createReadonlyStateReader,runHost:runPinnedHostProbe};
  need(object(capabilities)&&Object.keys(capabilities).every(key=>Object.hasOwn(defaults,key)&&typeof capabilities[key]==='function'),'capabilities');
  need(path.isAbsolute(root)&&typeof now==='function'&&typeof log==='function','arguments');
  const use={...defaults,...capabilities},at=()=>{const value=now();need(instant(value),'clock');return value;};
  const report={version:1,kind:'japan-cleanup51-readonly-v1',selector:EXACT,readOnly:true,completed:false,status:'starting',startedAt:at(),
    hostMutations:0,storageWrites:0,sourceRequests:0,acceptanceVerified:false,cleanupAuthorized:false};
  let directory,failure,stage='invocation';
  try{
    const invocation=use.verifyInvocation({root,environment});report.controllerSha=invocation.sourceSha;report.approvedControllerSha=invocation.approvedSourceSha;
    stage='source_binding';const sources=await use.readPinnedSources(root);report.sourceHashes={...SOURCE_HASHES};
    const privateKey=environment.SSH_PRIVATE_KEY;
    need(typeof privateKey==='string'&&privateKey.length>0&&privateKey.length<=64*1024,'ssh_key');
    delete environment.SSH_PRIVATE_KEY;
    stage='private_state';
    const observed=await collectCleanupInspection({reader:use.createReader({environment}),sources,binding:EXACT,now,runHost:async input=>{
      directory=await fs.mkdtemp(path.join(await fs.realpath(environment.RUNNER_TEMP),'japan-cleanup51-readonly-'));await fs.chmod(directory,0o700);
      return use.runHost({root,directory,privateKey,input,probeBytes:sources.probe});
    }});
    Object.assign(report,observed);if(!observed.completed)failure=Error(observed.errorCode);
  }catch(error){failure=Error(safeError(error));report.errorCode=failure.message;report.failureStage=stage;
    const detail=storageFailure(error);if(detail)report.stateStorageFailure=detail;
  }finally{
    if(directory)try{await fs.rm(directory,{recursive:true,force:true});}catch{if(!failure){failure=Error('cleanup51_local_cleanup');report.errorCode=failure.message;report.failureStage='local_cleanup';}}
  }
  report.completed=!failure;report.status=failure?'failed':'complete';report.finishedAt=at();
  const raw=JSON.stringify(report,null,2)+'\n';need(Buffer.byteLength(raw)<=LIMITS.report,'report_size');
  await fs.writeFile(path.join(root,REPORT),raw,{flag:'wx',mode:0o600});log(report);
  if(failure){failure.report=report;throw failure;}return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    need(process.argv.length===3&&['--verify','--run'].includes(process.argv[2]),'cli_arguments');
    if(process.argv[2]==='--verify'){
      const invocation=verifyInvocation();await readPinnedSources();
      process.stdout.write(JSON.stringify({version:1,kind:'japan-cleanup51-verified-v1',controllerSha:invocation.sourceSha,readOnly:true})+'\n');
    }else await runCleanupInspection({log:value=>process.stdout.write(JSON.stringify(value)+'\n')});
  }catch(error){process.stderr.write(JSON.stringify({errorCode:safeError(error)})+'\n');process.exitCode=1;}
}

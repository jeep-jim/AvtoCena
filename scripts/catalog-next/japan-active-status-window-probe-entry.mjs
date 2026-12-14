import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync, spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const PROFILE=Object.freeze({
 repository:'jeep-jim/AvtoCena',repositoryId:'1289722938',
 workflow:'.github/workflows/japan-m5-active-status-window-readonly.yml',
 marker:'.github/market-runs/japan-m5-active-status-window-readonly.json',
 operation:'observe-japan-m5-active-status-window-v1',
 probe:'scripts/diagnostics/japan-active-status-window-readonly.py',probeSha256:'63df0f918190edc869ce5c29527ebba8f3ba205461b09daa2f710cb710fab468',
 knownHosts:'docs/operations/regcloud-staging-known-hosts',
 knownHostsSha256:'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c',
 verifier:'scripts/lib/readonly-marker-invocation.mjs',
 verifierSha256:'734306ad77a3f17e7dd626e6d4677c74154d4d8292e71cb4957ad832532d2307',
 runtimeSha:'c8781a790678f8fe0483fb57acf5b34833fcc793',
 report:'japan-m5-active-status-window.jsonl',summary:'japan-m5-active-status-window-summary.json',
});
const P=PROFILE;
const KIND='japan-active-status-window-v1';
const FRAME_LIMIT=4096,STREAM_LIMIT=128*1024;
const CPU=['usage_usec','user_usec','system_usec','nr_periods','nr_throttled','throttled_usec','nr_bursts','burst_usec'];
const MEMORY=['anon','file','kernel','kernel_stack','pagetables','sock','shmem','file_mapped','file_dirty','file_writeback','slab'];
const EVENTS=['low','high','max','oom','oom_kill','oom_group_kill'];
const STATES=['R','S','D','Z','T','t','X','I','P'];
const REASONS=['slots_complete','deadline','identity_changed','target_lost','observation_unavailable','not_serving','invalid_sample'];
const HEALTH_SLOTS=new Set([0,10,20]);
const need=(value,code='invalid')=>{if(!value)throw Error('japan_active_window_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>need(object(value)&&Object.keys(value).sort().join(',')===[...keys].sort().join(','));
const number=(value,maximum=Number.MAX_SAFE_INTEGER)=>need(Number.isSafeInteger(value)&&value>=0&&value<=maximum);
function numericMap(value,keys,required=false){
 need(object(value)&&Object.keys(value).length>0&&Object.keys(value).every(key=>keys.includes(key)));
 if(required)exact(value,keys);
 for(const item of Object.values(value))number(item);
}
function optional(value,check){
 need(object(value));
 if(value.state==='unavailable')exact(value,['state']);
 else{exact(value,['state','values']);need(value.state==='read');check(value.values);}
}
function pressure(value){
 need(object(value)&&Object.hasOwn(value,'some')&&Object.keys(value).every(key=>['some','full'].includes(key)));
 for(const item of Object.values(value)){
  exact(item,['avg10','avg60','avg300','total']);number(item.total);
  for(const key of ['avg10','avg60','avg300'])need(typeof item[key]==='number'&&Number.isFinite(item[key])&&item[key]>=0&&item[key]<=100);
 }
}
function resources(value){
 exact(value,['cpu','memory','pressure','processes']);
 optional(value.cpu,item=>numericMap(item,CPU));
 optional(value.memory,item=>{exact(item,['currentBytes','stat','events']);number(item.currentBytes);numericMap(item.stat,MEMORY);numericMap(item.events,EVENTS);});
 exact(value.pressure,['cpu','memory','io']);
 for(const item of Object.values(value.pressure))optional(item,pressure);
 optional(value.processes,item=>{
  const keys=['observed','vanished','threads','userTicks','systemTicks','clockTicksPerSecond'];
  exact(item,[...keys,'states']);for(const key of keys)number(item[key]);numericMap(item.states,STATES,true);
  need(item.observed+item.vanished>0&&item.observed+item.vanished<=128&&item.clockTicksPerSecond>0
   &&Object.values(item.states).reduce((a,b)=>a+b,0)===item.observed);
 });
}
function health(value,slot){
 need(object(value));
 if(!HEALTH_SLOTS.has(slot)){exact(value,['state']);need(value.state==='not_scheduled');return;}
 if(value.state==='healthy'){
  exact(value,['state','elapsedMs','httpStatus','releaseSha']);need(value.httpStatus===200&&value.releaseSha===P.runtimeSha);
 }else if(value.state==='http_error'){
  exact(value,['state','elapsedMs','httpStatus']);number(value.httpStatus,599);need(value.httpStatus>=100&&value.httpStatus!==200);
 }else{exact(value,['state','elapsedMs']);need(['timeout','unavailable'].includes(value.state));}
 number(value.elapsedMs);
}
export function validateFrame(value){
 const common=['kind','version','frame','runtimeSha','timestamp','elapsedMs'];
 need(object(value)&&value.kind===KIND&&value.version===1&&value.runtimeSha===P.runtimeSha);
 need(typeof value.timestamp==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.timestamp)
  &&Number.isFinite(Date.parse(value.timestamp))&&new Date(value.timestamp).toISOString()===value.timestamp);
 number(value.elapsedMs);
 if(value.frame==='start'){
  exact(value,[...common,'targetState','windowMs','sampleIntervalMs','maxSamples','maxHealthRequests',
   'loadedNginxConfig','hostMutations','providerRequests','catalogRequests']);
  need(['bound','not_serving','unavailable'].includes(value.targetState)&&value.windowMs===300000
   &&value.sampleIntervalMs===10000&&value.maxSamples===30&&value.maxHealthRequests===3
   &&value.loadedNginxConfig==='not_observed'&&value.hostMutations===0&&value.providerRequests===0&&value.catalogRequests===0);
 }else if(value.frame==='sample'){
  exact(value,[...common,'ordinal','slot','resources','health']);number(value.ordinal,30);number(value.slot,29);
  need(value.ordinal>0&&value.elapsedMs<300000);resources(value.resources);health(value.health,value.slot);
 }else{
  exact(value,[...common,'reason','samples','healthAttempts','skippedSlots','discardedAttempts']);
  need(value.frame==='end'&&REASONS.includes(value.reason));number(value.samples,30);number(value.healthAttempts,3);
  number(value.skippedSlots,30);number(value.discardedAttempts,1);
 }
 return value;
}

export function createFrameCollector(writeFrame){
 let pending=Buffer.alloc(0),received=0,accepted=0,frames=0,start=null,end=null,samples=0,healthSeen=0;
 let lastSlot=-1,lastElapsed=-1,lastSampleElapsed=-10000,lastTimestamp=-1;
 const digest=createHash('sha256');
 function line(raw){
  need(raw.length>0&&raw.length+1<=FRAME_LIMIT);
  const value=validateFrame(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)));
  need(end===null&&frames<32&&value.elapsedMs>=lastElapsed&&Date.parse(value.timestamp)>=lastTimestamp);
  if(start===null){need(value.frame==='start');}
  else if(value.frame==='sample'){
   need(start.targetState==='bound'&&value.ordinal===samples+1&&value.slot>lastSlot
    // One millisecond is the maximum independent rounding difference of two
    // serialized monotonic timestamps; the probe enforces ten seconds before I/O.
    &&value.elapsedMs+1>=start.elapsedMs+value.slot*10000&&value.elapsedMs-lastSampleElapsed>=9999);
  }else{
   need(value.frame==='end'&&value.samples===samples&&value.healthAttempts>=healthSeen
    &&value.healthAttempts<=healthSeen+value.discardedAttempts&&samples+value.skippedSlots+value.discardedAttempts<=30);
   if(start.targetState==='not_serving')need(value.reason==='not_serving'&&samples===0&&value.healthAttempts===0);
   if(start.targetState==='unavailable')need(['observation_unavailable','deadline'].includes(value.reason)&&samples===0&&value.healthAttempts===0);
   if(value.reason==='slots_complete')need(start.targetState==='bound'&&samples+value.skippedSlots===30&&value.discardedAttempts===0);
  }
  const clean=Buffer.from(JSON.stringify(value)+'\n');
  need(clean.length<=FRAME_LIMIT&&accepted+clean.length<=STREAM_LIMIT);
  writeFrame(clean); // caller flushes before the next frame is admitted
  digest.update(clean);accepted+=clean.length;frames++;
  lastElapsed=value.elapsedMs;lastTimestamp=Date.parse(value.timestamp);
  if(value.frame==='start')start=value;
  else if(value.frame==='sample'){
   samples++;lastSlot=value.slot;lastSampleElapsed=value.elapsedMs;if(HEALTH_SLOTS.has(value.slot))healthSeen++;
  }else end=value;
 }
 return {
  push(chunk){
   need(Buffer.isBuffer(chunk)||chunk instanceof Uint8Array);
   const input=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk.buffer,chunk.byteOffset,chunk.byteLength);
   let cursor=0;
   while(cursor<input.length){
    const newline=input.indexOf(10,cursor),stop=newline<0?input.length:newline+1;
    const size=stop-cursor;
    need(received+size<=STREAM_LIMIT&&pending.length+size<=FRAME_LIMIT);
    received+=size;
    const piece=input.subarray(cursor,stop);
    pending=pending.length?Buffer.concat([pending,piece]):Buffer.from(piece);
    cursor=stop;
    if(newline>=0){line(pending.subarray(0,pending.length-1));pending=Buffer.alloc(0);}
   }
  },
  finish(){need(pending.length===0&&start!==null&&end!==null);},
  snapshot(){return {frames,samples,healthFrames:healthSeen,acceptedBytes:accepted,
   streamSha256:digest.copy().digest('hex'),targetState:start?.targetState??'unavailable',
   endReason:end?.reason??'missing',healthAttempts:end?.healthAttempts??healthSeen};},
 };
}

export async function consumeFrameStream({stream,exitPromise,writeFrame}){
 const collector=createFrameCollector(writeFrame);
 let streamState='complete';
 try{
  for await(const chunk of stream)collector.push(chunk);
  collector.finish();
 }catch{streamState='incomplete';}
 let exitCode=null;
 try{exitCode=await exitPromise;}catch{}
 if(exitCode!==0)streamState='incomplete';
 return {version:1,kind:'japan-m5-active-status-window-summary-v1',runtimeSha:P.runtimeSha,
  streamState,transportState:exitCode===0?'closed':'failed',...collector.snapshot()};
}

const git=args=>execFileSync('/usr/bin/git',['--no-optional-locks','--no-replace-objects','-c','core.fsmonitor=false',...args],
 {cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:256*1024,stdio:['ignore','pipe','pipe'],env:{PATH:'/usr/bin:/bin'}});
function pinned(file,expected){
 const entry=git(['ls-tree','-z','HEAD','--',file]);
 need(entry.startsWith('100644 blob ')&&entry.endsWith('\t'+file+'\0')&&entry.split('\0').length===2,'source');
 const fd=fs.openSync(path.join(ROOT,file),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
  const before=fs.fstatSync(fd);need(before.isFile()&&before.size>0&&before.size<=65536,'source');
  const bytes=fs.readFileSync(fd),after=fs.fstatSync(fd);
  need(bytes.length===before.size&&before.dev===after.dev&&before.ino===after.ino&&before.size===after.size
   &&before.mtimeMs===after.mtimeMs&&hash(bytes)===expected&&Buffer.from(git(['show','HEAD:'+file])).equals(bytes),'source');
  return bytes;
 }finally{fs.closeSync(fd);}
}
function verify(){
 const e=process.env;
 need(e.GITHUB_ACTIONS==='true'&&e.GITHUB_REPOSITORY===P.repository&&e.GITHUB_REPOSITORY_ID===P.repositoryId
  &&e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_EVENT_NAME==='push'&&e.GITHUB_RUN_ATTEMPT==='1'
  &&e.GITHUB_JOB==='observe'&&e.GITHUB_WORKFLOW_REF===P.repository+'/'+P.workflow+'@refs/heads/main'
  &&/^[1-9]\d{0,19}$/.test(e.GITHUB_RUN_ID??'')&&/^[a-f0-9]{40}$/.test(e.GITHUB_SHA??''),'invocation');
 need(git(['rev-parse','--verify','HEAD']).trim()===e.GITHUB_SHA&&git(['status','--porcelain','--untracked-files=no']).trim()==='','source');
 pinned(P.verifier,P.verifierSha256);
 const invocation=verifyReadonlyInvocation({root:ROOT,env:e,markerPath:P.marker,operation:P.operation});
 need(invocation.event==='push'&&invocation.sourceSha===e.GITHUB_SHA&&invocation.markerPath===P.marker,'invocation');
 return {invocation,probe:pinned(P.probe,P.probeSha256),hosts:pinned(P.knownHosts,P.knownHostsSha256)};
}
async function observe(checked){
 const secret=process.env.SSH_PRIVATE_KEY;
 need(typeof secret==='string'&&secret.length>0&&secret.length<=16384&&!secret.includes('\0'),'credentials');
 const directory=fs.mkdtempSync(path.join(process.env.RUNNER_TEMP||os.tmpdir(),'japan-m5-window-readonly-'));
 let output;
 try{
  const key=path.join(directory,'key'),hosts=path.join(directory,'known-hosts');
  fs.writeFileSync(key,secret+'\n',{flag:'wx',mode:0o600});fs.writeFileSync(hosts,checked.hosts,{flag:'wx',mode:0o600});
  output=fs.openSync(path.join(ROOT,P.report),'wx',0o600);
  const args=['-F','/dev/null','-T','-i',key,'-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','ForwardAgent=no',
   '-o','ClearAllForwardings=yes','-o','StrictHostKeyChecking=yes','-o','GlobalKnownHostsFile=/dev/null',
   '-o','UserKnownHostsFile='+hosts,'-o','UpdateHostKeys=no','-o','ConnectTimeout=10','-o','ServerAliveInterval=10',
   '-o','ServerAliveCountMax=2','root@151.248.113.177','/usr/bin/env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin /usr/bin/python3 -I -B -'];
  // This timeout owns only the runner's SSH transport. No host process signal,
  // profiler, inspector, retry, application command or release gate is added.
  const child=spawn('/usr/bin/ssh',args,{timeout:330000,stdio:['pipe','pipe','ignore'],
   env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}});
  const exitPromise=new Promise(resolve=>{child.once('error',()=>resolve(null));child.once('close',resolve);});
  child.stdin.on('error',()=>{});child.stdin.end(checked.probe);
  let flushedBytes=0;
  const summary=await consumeFrameStream({stream:child.stdout,exitPromise,writeFrame:line=>{
   let written=0;
   try{
    while(written<line.length){const size=fs.writeSync(output,line,written,line.length-written);need(size>0,'output');written+=size;}
    fs.fsyncSync(output);flushedBytes+=line.length;
   }catch(error){fs.ftruncateSync(output,flushedBytes);throw error;}
  }});
  Object.assign(summary,{sourceSha:checked.invocation.sourceSha,approvedSourceSha:checked.invocation.approvedSourceSha,
   probeSha256:P.probeSha256});
  fs.writeFileSync(path.join(ROOT,P.summary),JSON.stringify(summary)+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify(summary)+'\n');
  if(summary.streamState!=='complete'||['unavailable','not_serving'].includes(summary.targetState)
   ||['observation_unavailable','invalid_sample'].includes(summary.endReason))process.exitCode=1;
 }finally{
  if(output!==undefined)fs.closeSync(output);
  // Preserve the artifact even on timeout, interruption or a failed later frame.
  fs.rmSync(directory,{recursive:true,force:true});
 }
}
async function main(){
 try{
  need(process.argv.length===3&&['--verify','--observe'].includes(process.argv[2]),'arguments');
  const checked=verify();
  if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({state:'verified',sourceSha:checked.invocation.sourceSha,
   approvedSourceSha:checked.invocation.approvedSourceSha,probeSha256:P.probeSha256})+'\n');
  else await observe(checked);
 }catch{process.stderr.write('japan_active_window_observation_failed\n');process.exitCode=1;}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();

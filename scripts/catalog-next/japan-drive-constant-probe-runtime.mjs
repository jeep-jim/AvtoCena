// Pure packaging/validation plus a narrowly bounded native seed-file adapter.
// No configuration is read merely by importing this file.
export const FIXED_RUNTIME='cddbf8b56612f71b4a18f55417adde16704109ad';
export const FIXED_QUERY='31fd34a2565a445610a6e950d9e0a8bf1c0dd357aea1c07a7d42f88e3cb44cd2';

export function createGuardedSeedFs(fs,path,cwd){
 const counters={seedConfigReads:0,blockedFilesystemAttempts:0};
 const denied=()=>{counters.blockedFilesystemAttempts++;throw Error('constant_probe_filesystem_scope');};
 const directories=[path.join(cwd,'data'),path.join(cwd,'..','..','data'),path.join(cwd,'..','data'),
  path.join(cwd,'apps','web','..','..','data')].map(value=>path.resolve(value));
 const roots=new Set(directories),files=new Set(directories.map(root=>path.join(root,'integrations','ajes','config.json')));
 const scope=value=>{if(typeof value!=='string'||!path.isAbsolute(value))denied();
  const target=path.resolve(value);if(!roots.has(target)&&!files.has(target))denied();return target;};
 const existsSync=value=>{
  const target=scope(value);let info;
  try{info=fs.lstatSync(target);}catch(error){if(error?.code==='ENOENT'||error?.code==='ENOTDIR')return false;throw error;}
  if(info.isSymbolicLink()||roots.has(target)&&!info.isDirectory()||files.has(target)&&!info.isFile()
   ||fs.realpathSync(target)!==target)denied();
  return true;
 };
 const readFile=async(value,options)=>{
  const target=scope(value);if(!files.has(target)||options!=='utf-8'&&options!=='utf8')denied();
  if(!existsSync(target)){const error=Error('missing_seed');error.code='ENOENT';throw error;}
  let fd;
  try{
   fd=fs.openSync(target,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
   const before=fs.fstatSync(fd);if(!before.isFile()||before.size>65536)denied();
   const body=Buffer.alloc(65537);let bytes=0;
   while(bytes<body.length){const count=fs.readSync(fd,body,bytes,body.length-bytes,null);if(count===0)break;bytes+=count;}
   const after=fs.fstatSync(fd);
   if(bytes>65536||before.ino!==after.ino||before.size!==after.size||before.mtimeMs!==after.mtimeMs)denied();
   counters.seedConfigReads++;return body.subarray(0,bytes).toString('utf8');
  }finally{if(fd!==undefined)fs.closeSync(fd);}
 };
 const guarded=Object.fromEntries(Object.keys(fs).map(key=>[key,denied]));
 guarded.existsSync=existsSync;guarded.constants=Object.freeze({...fs.constants});
 guarded.promises=Object.freeze({...Object.fromEntries(Object.keys(fs.promises).map(key=>[key,denied])),readFile});
 return {fs:Object.freeze(guarded),assertClean:()=>{if(counters.blockedFilesystemAttempts)throw Error('constant_probe_filesystem_scope');},
  counters:()=>({...counters})};
}

/** Public program bytes only. The host prepends its own validated sshd peer in
 * memory; neither a CLI argument nor the wire frames can supply that value. */
export function fixedProbeRuntimeProgram(bundle){
 if(typeof bundle!=='string'||Buffer.byteLength(bundle)>2*1024*1024)throw Error('constant_probe_bundle');
 return `'use strict';
const __realRequire=require,__out=process.stdout.write.bind(process.stdout);let __finished=false;
const __fatal=reason=>{if(__finished)return;__finished=true;__out(JSON.stringify({version:1,kind:'japan-drive-constant-capability-fatal-v1',reason,providerRequests:null,usageWritesMayHaveOccurred:true})+'\\n');process.exit(1);};
process.on('uncaughtException',()=>__fatal('process_failed'));process.on('unhandledRejection',()=>__fatal('process_failed'));
for(const name of ['log','info','warn','error','debug'])console[name]=()=>{};
if(!Number.isInteger(__constantProbeProcessBudgetMs)||__constantProbeProcessBudgetMs<1000||__constantProbeProcessBudgetMs>50000)__fatal('process_failed');
const __watchdog=setTimeout(()=>__fatal('process_deadline'),__constantProbeProcessBudgetMs);
const __guard=(${createGuardedSeedFs.toString()})(__realRequire('node:fs'),__realRequire('node:path'),process.cwd());
const __allowed=new Set(['node:crypto','node:net','node:zlib','node:util','node:path','node:timers/promises']);
const __require=name=>{if(name==='node:fs')return __guard.fs;if(name==='server-only')return Object.freeze({});
 if(name==='geoip-country'){const pkg=__realRequire('geoip-country/package.json');if(pkg.version!=='5.0.202610170130')throw Error('constant_probe_dependency');return __realRequire(name);}
 if(__allowed.has(name))return __realRequire(name);throw Error('constant_probe_module');};
const __module={exports:{}};
(function(require,module,exports){${bundle}\n})(__require,__module,__module.exports);
Promise.resolve().then(()=>__module.exports.runFixedProbe(__constantProbeSshPeer,{assertFilesystemSafe:__guard.assertClean,filesystemCounters:__guard.counters}))
 .then(value=>{if(__finished)return;const raw=JSON.stringify(value);if(Buffer.byteLength(raw)>8192)__fatal('process_output');else{__finished=true;clearTimeout(__watchdog);__out(raw+'\\n');process.exit(value.completed?0:1);}})
 .catch(()=>__fatal('process_failed'));
`;
}

const EXACT=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const RESULT_KEYS=['version','kind','runtimeSha','querySha256','startedAt','finishedAt','completed','passed','status','reason','checks',
 'syntheticRows','physicalTableReferences','sourceRowsRead','sourceCacheReads','otherStorageWrites','localFileWrites',
 'sharedPersistentUsage','sharedInstalledProcessCooldown','sharedInstalledProcessQueue','counters'];
const COUNTER_KEYS=['providerRequests','storageGetRequests','storagePutRequests','storageResponseBytes','storageResponseBytesExact','usageReservationCalls',
 'usageCasAttempts','usageCasConfirmed','providerBodyBytesRead','providerBodyBytesExact','providerHttpStatus',
 'blockedIoAttempts','seedConfigReads','blockedFilesystemAttempts'];
const REASONS=new Set(['client_ip_missing','not_configured','configuration_unavailable','quota_busy','quota_invalid','quota_exhausted',
 'visitor_restricted','invalid_response','connect_timeout','request_timeout','query_too_large','response_too_large','empty_response',
 'request_failed','constant_probe_already_attempted','source_disabled','provider_http','runtime_binding','already_attempted','peer','scope_refused']);
const CHECKS=['s','m','u','h','b','q','l','c','lm','lz','ps','pk','di'];
export function boundFixedRuntimeReport(value){
 const need=ok=>{if(!ok)throw Error('constant_probe_output_schema');};
 if(value?.kind==='japan-drive-constant-capability-fatal-v1'){
  need(EXACT(value,['version','kind','reason','providerRequests','usageWritesMayHaveOccurred'])&&value.version===1
   &&['process_failed','process_deadline','process_output'].includes(value.reason)&&value.providerRequests===null&&value.usageWritesMayHaveOccurred===true);
  return value;
 }
 need(EXACT(value,RESULT_KEYS)&&value.version===1&&value.kind==='japan-drive-constant-capability-runtime-v1'
  &&value.runtimeSha===FIXED_RUNTIME&&value.querySha256===FIXED_QUERY
  &&typeof value.completed==='boolean'&&typeof value.passed==='boolean'&&['verified','unsupported','refused'].includes(value.status)
  &&value.syntheticRows===3&&value.physicalTableReferences===0&&value.sourceRowsRead===0&&value.sourceCacheReads===0
  &&value.otherStorageWrites===0&&value.localFileWrites===0&&value.sharedPersistentUsage===true
  &&value.sharedInstalledProcessCooldown===false&&value.sharedInstalledProcessQueue===false);
 need([value.startedAt,value.finishedAt].every(v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v)))
  &&Date.parse(value.finishedAt)>=Date.parse(value.startedAt)&&Date.parse(value.finishedAt)-Date.parse(value.startedAt)<=60000);
 const c=value.counters;need(EXACT(c,COUNTER_KEYS));
 for(const key of COUNTER_KEYS.filter(v=>!['providerBodyBytesExact','storageResponseBytesExact','providerHttpStatus'].includes(v)))need(Number.isSafeInteger(c[key])&&c[key]>=0);
 need(c.providerRequests<=1&&c.usageReservationCalls<=1&&c.usageCasAttempts<=8&&c.usageCasConfirmed<=1&&c.usageCasConfirmed<=c.usageCasAttempts
  &&c.storageGetRequests+c.storagePutRequests<=128&&c.storageResponseBytes<=128*(512*1024+1)&&typeof c.storageResponseBytesExact==='boolean'
  &&c.providerBodyBytesRead<=2*1024*1024+1&&typeof c.providerBodyBytesExact==='boolean'
  &&(c.providerHttpStatus===null||Number.isInteger(c.providerHttpStatus)&&c.providerHttpStatus>=100&&c.providerHttpStatus<=599)
  &&c.seedConfigReads<=4&&c.blockedIoAttempts<=128&&c.blockedFilesystemAttempts<=32);
 if(value.completed){
  need(EXACT(value.checks,CHECKS)&&CHECKS.every(k=>typeof value.checks[k]==='boolean')&&value.reason===null
   &&value.passed===Object.values(value.checks).every(Boolean)&&value.status===(value.passed?'verified':'unsupported')
   &&c.providerRequests===1&&c.usageReservationCalls===1&&c.usageCasConfirmed===1&&c.blockedIoAttempts===0
   &&c.blockedFilesystemAttempts===0&&c.providerBodyBytesExact&&c.storageResponseBytesExact&&c.providerHttpStatus>=200&&c.providerHttpStatus<300);
 }else need(value.checks===null&&!value.passed&&value.status==='refused'&&REASONS.has(value.reason));
 need(Buffer.byteLength(JSON.stringify(value))<=8192);return value;
}

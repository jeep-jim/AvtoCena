import {createGuardedSeedFs} from './japan-drive-constant-probe-runtime.mjs';
export {createGuardedSeedFs};
export const FIXED_RUNTIME='d507e2cf1b5821d47497023e79150a45ea57a8af';
export const FIXED_QUERY="c67f816e676d6615764642df8051e222d615555cc8524f2322d7025a11fd88e0",FIXED_QUERY_BYTES=3517,FIXED_ENCODED_SQL_BYTES=4481;
export function fixedCountRuntimeProgram(bundle){
 if(typeof bundle!=='string'||Buffer.byteLength(bundle)>2*1024*1024)throw Error('count_transport_bundle');
 return `'use strict';
const __realRequire=require,__out=process.stdout.write.bind(process.stdout);let __finished=false;
const __fatal=reason=>{if(__finished)return;__finished=true;__out(JSON.stringify({version:1,kind:'japan-count-transport-fatal-v1',reason,providerRequests:null,usageWritesMayHaveOccurred:true})+'\\n');process.exit(1);};
process.on('uncaughtException',()=>__fatal('process_failed'));process.on('unhandledRejection',()=>__fatal('process_failed'));
for(const name of ['log','info','warn','error','debug'])console[name]=()=>{};
if(!Number.isInteger(__transportCountProcessBudgetMs)||__transportCountProcessBudgetMs<1000||__transportCountProcessBudgetMs>50000)__fatal('process_failed');
const __watchdog=setTimeout(()=>__fatal('process_deadline'),__transportCountProcessBudgetMs);
const __guard=(${createGuardedSeedFs.toString()})(__realRequire('node:fs'),__realRequire('node:path'),process.cwd());
const __allowed=new Set(['node:crypto','node:net','node:zlib','node:util','node:path','node:timers/promises','node:async_hooks','node:assert/strict']);
const __require=name=>{if(name==='node:fs')return __guard.fs;if(name==='server-only')return Object.freeze({});
 if(name==='geoip-country'){const pkg=__realRequire('geoip-country/package.json');if(pkg.version!=='5.0.202610170130')throw Error('count_transport_dependency');return __realRequire(name);}
 if(__allowed.has(name))return __realRequire(name);throw Error('count_transport_module');};
const __module={exports:{}};
(function(require,module,exports){${bundle}\n})(__require,__module,__module.exports);
Promise.resolve().then(()=>__module.exports.runFixedCount(__transportCountSshPeer,{assertFilesystemSafe:__guard.assertClean,filesystemCounters:__guard.counters}))
 .then(value=>{if(__finished)return;const raw=JSON.stringify(value);if(Buffer.byteLength(raw)>8192)__fatal('process_output');else{__finished=true;clearTimeout(__watchdog);__out(raw+'\\n');process.exit(value.completed?0:1);}})
 .catch(()=>__fatal('process_failed'));
`;
}

const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const integer=(v,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const iso=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v));
const REASONS=new Set(['client_ip_missing','not_configured','configuration_unavailable','quota_busy','quota_invalid','quota_exhausted',
 'visitor_restricted','invalid_response','connect_timeout','request_timeout','query_too_large','response_too_large','empty_response','request_failed',
 'source_disabled','provider_http','already_attempted','peer','runtime_binding','scope_refused','query_binding','configuration_changed',
 'get_unverified','post_unverified','operation_failed']);
const RESULT_KEYS=['version','kind','runtimeSha','startedAt','finishedAt','completed','passed','status','reason','query','endpointId','steps',
 'postTransportObserved','ordinaryTotalsEqual','awdCountEstablished','productionCapabilityActivated','sourceRowsExported','sourceCacheReads',
 'sourceCacheWrites','otherStorageWrites','localFileWrites','sharedPersistentUsage','sharedInstalledProcessCooldown','sharedInstalledProcessQueue','counters'];
const COUNTER_KEYS=['providerRequests','providerGetRequests','providerPostRequests','storageGetRequests','storagePutRequests','storageResponseBytes',
 'storageResponseBytesExact','usageReservationCalls','usageCasAttempts','usageCasConfirmed','blockedIoAttempts','seedConfigReads','blockedFilesystemAttempts'];
const STEP_KEYS=['method','started','attempted','valid','reason','httpStatus','bodyBytesRead','bodyBytesExact','requestLineBytes','requestBodyBytes',
 'ordinaryTotal','observedAt','responseShape','objectError'];
const SHAPE_PHASES={decode:['gzip_invalid','json_invalid'],page_shape:['root_not_array','row_limit_exceeded','row_not_object'],
 aggregate_shape:['total_invalid','count_row_count','make_name_missing'],empty_confirmation:['count_unavailable','count_unverified'],http_status:['non_success_status']};
export function boundFixedRuntimeReport(value){
 const need=ok=>{if(!ok)throw Error('count_transport_output_schema');};
 if(value?.kind==='japan-count-transport-fatal-v1'){
  need(exact(value,['version','kind','reason','providerRequests','usageWritesMayHaveOccurred'])&&value.version===1
   &&['process_failed','process_deadline','process_output'].includes(value.reason)&&value.providerRequests===null&&value.usageWritesMayHaveOccurred===true);return value;
 }
 need(exact(value,RESULT_KEYS)&&value.version===1&&value.kind==='japan-count-transport-runtime-v1'&&value.runtimeSha===FIXED_RUNTIME
  &&['completed','passed','postTransportObserved'].every(key=>typeof value[key]==='boolean')
  &&['observed','refused'].includes(value.status)&&(value.reason===null||REASONS.has(value.reason))
  &&iso(value.startedAt)&&iso(value.finishedAt)&&Date.parse(value.finishedAt)>=Date.parse(value.startedAt)
  &&Date.parse(value.finishedAt)-Date.parse(value.startedAt)<=60000
  &&value.awdCountEstablished===false&&value.productionCapabilityActivated===false&&value.sourceRowsExported===0
  &&value.sourceCacheReads===0&&value.sourceCacheWrites===0&&value.otherStorageWrites===0&&value.localFileWrites===0
  &&value.sharedPersistentUsage===true&&value.sharedInstalledProcessCooldown===false&&value.sharedInstalledProcessQueue===false);
 const q=value.query;need(exact(q,['querySha256','queryBytes','encodedSqlParameterBytes'])&&q.querySha256===FIXED_QUERY
  &&q.queryBytes===FIXED_QUERY_BYTES&&q.encodedSqlParameterBytes===FIXED_ENCODED_SQL_BYTES
  &&integer(q.queryBytes,6000)&&q.queryBytes>0&&integer(q.encodedSqlParameterBytes,6000)&&q.encodedSqlParameterBytes>=q.queryBytes);
 const c=value.counters;need(exact(c,COUNTER_KEYS));
 for(const key of COUNTER_KEYS.filter(key=>key!=='storageResponseBytesExact'))need(integer(c[key]));
 need(c.providerRequests<=2&&c.providerGetRequests<=1&&c.providerPostRequests<=1
  &&c.providerRequests===c.providerGetRequests+c.providerPostRequests
  &&c.usageReservationCalls<=2&&c.usageReservationCalls>=c.providerRequests
  &&c.usageCasAttempts<=8*c.usageReservationCalls&&c.usageCasConfirmed<=c.usageReservationCalls
  &&c.usageCasConfirmed>=c.providerRequests&&c.usageCasConfirmed<=c.usageCasAttempts
  &&c.storageGetRequests+c.storagePutRequests<=128&&c.storagePutRequests<=c.usageCasAttempts&&c.usageCasConfirmed<=c.storagePutRequests
  &&c.storageResponseBytes<=128*(512*1024+1)&&typeof c.storageResponseBytesExact==='boolean'
  &&c.blockedIoAttempts<=128&&c.seedConfigReads<=8&&c.blockedFilesystemAttempts<=32);
 need(Array.isArray(value.steps)&&value.steps.length===2);
 for(const [index,s]of value.steps.entries()){
  need(exact(s,STEP_KEYS)&&s.method===(index===0?'GET':'POST')&&['started','attempted','valid','bodyBytesExact'].every(k=>typeof s[k]==='boolean')
   &&(s.reason===null||REASONS.has(s.reason))&&(s.httpStatus===null||integer(s.httpStatus,599)&&s.httpStatus>=100)
   &&integer(s.bodyBytesRead,2*1024*1024+1)&&s.bodyBytesExact===(s.bodyBytesRead<=2*1024*1024)
   &&(s.requestLineBytes===null||integer(s.requestLineBytes,2*1024*1024)&&s.requestLineBytes>0)
   &&integer(s.requestBodyBytes,6000)&&(s.ordinaryTotal===null||integer(s.ordinaryTotal))&&(s.observedAt===null||iso(s.observedAt))
   &&s.requestBodyBytes===(s.attempted&&index===1?q.encodedSqlParameterBytes:0)
   &&(!s.attempted||s.started)&&(s.attempted?s.requestLineBytes!==null:s.requestLineBytes===null)
   &&(!s.valid||s.attempted)&&(!s.started?s.reason===null:!s.valid?REASONS.has(s.reason):s.reason===null));
  const shape=s.responseShape;need(exact(shape,['classification','phase','code','rootKind','rowCount','wireBytes','decodedBytes'])
   &&['unobserved','empty_array','array','object','scalar','non_json','compressed_invalid','http_failure'].includes(shape.classification)
   &&(shape.phase===null&&shape.code===null||Object.hasOwn(SHAPE_PHASES,shape.phase)&&SHAPE_PHASES[shape.phase].includes(shape.code))
   &&[null,'array','object','string','number','boolean','null'].includes(shape.rootKind)
   &&['rowCount','wireBytes','decodedBytes'].every(k=>shape[k]===null||integer(shape[k],2*1024*1024))
   &&(shape.rowCount===null||shape.rootKind==='array'));
  if(shape.classification==='empty_array')need(shape.rootKind==='array'&&shape.rowCount===0);
  if(shape.classification==='object')need(shape.rootKind==='object');
  if(shape.classification==='scalar')need(['string','number','boolean','null'].includes(shape.rootKind));
  if(shape.classification==='non_json')need(shape.phase==='decode'&&shape.code==='json_invalid');
  if(s.objectError!==null){const error=s.objectError;
   need(exact(error,['knownKeys','category'])&&exact(error.knownKeys,['error','message','code'])
    &&Object.values(error.knownKeys).every(v=>typeof v==='boolean')
    &&['query_missing','sql_invalid','auth','quota','visitor','method_unsupported','internal','unclassified'].includes(error.category)
    &&(error.category==='unclassified'||Object.values(error.knownKeys).some(Boolean))
    &&s.attempted&&!s.valid&&s.httpStatus>=200&&s.httpStatus<300&&shape.classification==='object'
    &&shape.phase==='page_shape'&&shape.code==='root_not_array');
  }else need(shape.classification!=='object');
  if(s.valid)need(s.httpStatus>=200&&s.httpStatus<300&&s.bodyBytesExact&&s.ordinaryTotal!==null&&s.observedAt!==null
   &&shape.classification==='array'&&shape.rootKind==='array'&&shape.rowCount===1&&s.objectError===null
   &&Date.parse(s.observedAt)>=Date.parse(value.startedAt)&&Date.parse(s.observedAt)<=Date.parse(value.finishedAt));
  else need(s.ordinaryTotal===null&&s.observedAt===null);
  if(!s.attempted)need(s.httpStatus===null&&s.bodyBytesRead===0&&s.bodyBytesExact&&shape.classification==='unobserved'
   &&shape.phase===null&&shape.code===null&&shape.rootKind===null&&shape.rowCount===null&&shape.wireBytes===null&&shape.decodedBytes===null&&s.objectError===null);
 }
 need(c.providerRequests===value.steps.filter(s=>s.attempted).length&&c.providerGetRequests===Number(value.steps[0].attempted)
  &&c.providerPostRequests===Number(value.steps[1].attempted)&&(!value.steps[1].started||value.steps[0].valid)
  &&c.usageReservationCalls<=value.steps.filter(s=>s.started).length
  &&(c.providerRequests===0?value.endpointId===null:['aj_endpoint_1','aj_endpoint_2'].includes(value.endpointId))
  &&value.completed===(value.reason===null&&value.steps.every(s=>s.valid))&&value.passed===value.completed
  &&value.postTransportObserved===value.completed
  &&value.ordinaryTotalsEqual===(value.completed?value.steps[0].ordinaryTotal===value.steps[1].ordinaryTotal:null));
 if(value.completed)need(value.status==='observed'&&c.providerRequests===2&&c.usageReservationCalls===2&&c.usageCasConfirmed===2
  &&c.blockedIoAttempts===0&&c.blockedFilesystemAttempts===0&&c.storageResponseBytesExact);
 else need(value.status==='refused'&&REASONS.has(value.reason));
 need(Buffer.byteLength(JSON.stringify(value))<=8192);return value;
}

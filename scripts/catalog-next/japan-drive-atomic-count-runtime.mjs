// Bounded filesystem bridge and metadata-only runtime report contract.
export const FIXED_RUNTIME='5750359b0f5b04584f96d239fce4158cd2a4a863';
export const INDEX_BINDING=Object.freeze({digest:'bf2c72cb7a260ef093c0a43c2b0dad9c4c9094a4d6dc3811dd0d7f7626b0d72b',
 rawSha256:'66cc4ce64e0469daad2991251f88887dcd3a07cc26510ca1b58696bcea348a3c',bytes:122298260});
export function createGuardedCountFs(fs,path,crypto,cwd,indexBinding){
 const counters={seedConfigReads:0,indexReads:0,indexBytesRead:0,blockedFilesystemAttempts:0};
 const denied=()=>{counters.blockedFilesystemAttempts++;throw Error('atomic_count_filesystem_scope');};
 if(!indexBinding||!Number.isSafeInteger(indexBinding.bytes)||indexBinding.bytes<=0||indexBinding.bytes>128*1024*1024
  ||!(/^[a-f0-9]{64}$/).test(indexBinding.rawSha256))denied();
 const directories=[path.join(cwd,'data'),path.join(cwd,'..','..','data'),path.join(cwd,'..','data'),
  path.join(cwd,'apps','web','..','..','data')].map(value=>path.resolve(value));
 const roots=new Set(directories),seeds=new Set(directories.map(root=>path.join(root,'integrations','ajes','config.json')));
 const indexes=new Set(directories.map(root=>path.join(root,'knowledge','encyclopedia','calculation-v1.json')));
 const scope=value=>{if(typeof value!=='string'||!path.isAbsolute(value))denied();const target=path.resolve(value);
  if(!roots.has(target)&&!seeds.has(target)&&!indexes.has(target))denied();return target;};
 const existsSync=value=>{
  const target=scope(value);let info;
  try{info=fs.lstatSync(target);}catch(error){if(error?.code==='ENOENT'||error?.code==='ENOTDIR')return false;throw error;}
  if(info.isSymbolicLink()||roots.has(target)&&!info.isDirectory()||!roots.has(target)&&!info.isFile()
   ||fs.realpathSync(target)!==target)denied();return true;
 };
 const readBounded=(target,max,isIndex)=>{
  if(!existsSync(target)){const error=Error('missing_bound_file');error.code='ENOENT';throw error;}
  let fd;try{
   fd=fs.openSync(target,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
   const before=fs.fstatSync(fd);if(!before.isFile()||before.size>max)denied();
   const body=Buffer.alloc(max+1);let bytes=0;
   while(bytes<body.length){const count=fs.readSync(fd,body,bytes,body.length-bytes,null);if(count===0)break;
    bytes+=count;if(isIndex)counters.indexBytesRead+=count;}
   const after=fs.fstatSync(fd);
   if(bytes>max||before.ino!==after.ino||before.size!==after.size||before.mtimeMs!==after.mtimeMs||before.ctimeMs!==after.ctimeMs)denied();
   return body.subarray(0,bytes);
  }finally{if(fd!==undefined)fs.closeSync(fd);}
 };
 const readFile=async(value,options)=>{
  const target=scope(value);if(!seeds.has(target)||options!=='utf-8'&&options!=='utf8')denied();
  const body=readBounded(target,65536,false);counters.seedConfigReads++;return body.toString('utf8');
 };
 let indexPath=null;
 const checkedIndex=(target)=>{
  if(counters.indexReads>=3)denied();counters.indexReads++;
  const body=readBounded(target,indexBinding.bytes,true);
  if(body.length!==indexBinding.bytes||crypto.createHash('sha256').update(body).digest('hex')!==indexBinding.rawSha256)
   throw Error('atomic_count_index_changed');
  return body;
 };
 const readFileSync=(value,options)=>{
  const target=scope(value);if(!indexes.has(target)||options!=='utf8'&&options!=='utf-8'||indexPath!==null)denied();
  const body=checkedIndex(target);indexPath=target;return body.toString('utf8');
 };
 const guarded=Object.fromEntries(Object.keys(fs).map(key=>[key,denied]));
 guarded.existsSync=existsSync;guarded.readFileSync=readFileSync;guarded.constants=Object.freeze({...fs.constants});
 guarded.promises=Object.freeze({...Object.fromEntries(Object.keys(fs.promises).map(key=>[key,denied])),readFile});
 return {fs:Object.freeze(guarded),assertClean:()=>{if(counters.blockedFilesystemAttempts)throw Error('atomic_count_filesystem_scope');},
  assertIndexCurrent:()=>{if(indexPath===null)throw Error('atomic_count_index_changed');checkedIndex(indexPath);},
  counters:()=>({...counters})};
}

export function fixedCountRuntimeProgram(bundle){
 if(typeof bundle!=='string'||Buffer.byteLength(bundle)>2*1024*1024)throw Error('atomic_count_bundle');
 return `'use strict';
const __realRequire=require,__out=process.stdout.write.bind(process.stdout);let __finished=false;
const __fatal=reason=>{if(__finished)return;__finished=true;__out(JSON.stringify({version:1,kind:'japan-drive-atomic-count-fatal-v1',reason,providerRequests:null,usageWritesMayHaveOccurred:true})+'\\n');process.exit(1);};
process.on('uncaughtException',()=>__fatal('process_failed'));process.on('unhandledRejection',()=>__fatal('process_failed'));
for(const name of ['log','info','warn','error','debug'])console[name]=()=>{};
if(!Number.isInteger(__atomicCountProcessBudgetMs)||__atomicCountProcessBudgetMs<1000||__atomicCountProcessBudgetMs>50000)__fatal('process_failed');
const __watchdog=setTimeout(()=>__fatal('process_deadline'),__atomicCountProcessBudgetMs);
const __guard=(${createGuardedCountFs.toString()})(__realRequire('node:fs'),__realRequire('node:path'),__realRequire('node:crypto'),process.cwd(),${JSON.stringify(INDEX_BINDING)});
const __allowed=new Set(['node:crypto','node:net','node:zlib','node:util','node:path','node:timers/promises','node:async_hooks','node:assert/strict']);
const __require=name=>{if(name==='node:fs')return __guard.fs;if(name==='server-only')return Object.freeze({});
 if(name==='geoip-country'){const pkg=__realRequire('geoip-country/package.json');if(pkg.version!=='5.0.202610170130')throw Error('atomic_count_dependency');return __realRequire(name);}
 if(name==='react'){const pkg=__realRequire('react/package.json');if(pkg.version!=='18.3.1')throw Error('atomic_count_dependency');return __realRequire(name);}
 if(__allowed.has(name))return __realRequire(name);throw Error('atomic_count_module');};
const __module={exports:{}};
(function(require,module,exports){${bundle}\n})(__require,__module,__module.exports);
Promise.resolve().then(()=>__module.exports.runFixedCount(__atomicCountSshPeer,{assertFilesystemSafe:__guard.assertClean,assertIndexCurrent:__guard.assertIndexCurrent,filesystemCounters:__guard.counters}))
 .then(value=>{if(__finished)return;const raw=JSON.stringify(value);if(Buffer.byteLength(raw)>8192)__fatal('process_output');else{__finished=true;clearTimeout(__watchdog);__out(raw+'\\n');process.exit(value.completed?0:1);}})
 .catch(()=>__fatal('process_failed'));
`;
}
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const integer=(value,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(value)&&value>=0&&value<=max;
const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const iso=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value));
export const WITNESS_SHA256='42b63909886247386bb6abd7ac1ac9911c269f546651da814af45e1046d5a6ef';
export const SCHEMA_CONTRACT_SHA256='33e7df9c1158b7de84fdf6cabfe3fabbbc554a983239089245297bff384d1bb0';
export const ERROR_KEY_SHA256='7a8daa2a4f99976d60b9e0db31164f0852aa54e8edd1ca3922dbe3fb19544b9d';
const RESULT_KEYS=['version','kind','runtimeSha','startedAt','finishedAt','completed','passed','status','reason','exactTotal','observedAt',
 'scopeStable','query','evidence','aggregate','capabilityChecks','capabilityEstablished','diagnosticOnly','productionCapabilityActivated',
 'responseShape','providerObservation','schemaObservations','physicalTableReferences','databaseRowsScanned','sourceRowsExported','sourceCacheWrites','otherStorageWrites','localFileWrites',
 'sharedPersistentUsage','sharedInstalledProcessCooldown','sharedInstalledProcessQueue','counters'];
const COUNTER_KEYS=['providerRequests','providerPostRequests','providerRequestBodyBytes','storageGetRequests','storagePutRequests','storageResponseBytes','storageResponseBytesExact',
 'usageReservationCalls','usageCasAttempts','usageCasConfirmed','providerBodyBytesRead','providerBodyBytesExact','providerHttpStatus','blockedIoAttempts',
 'seedConfigReads','indexReads','indexBytesRead','blockedFilesystemAttempts','sourceCacheReads','editorialReads','requestLineBytes'];
const HASH_KEYS=['requestedQueryHash','sourceQueryHash','queryHash','countQueryHash','predicateHash','constantsSha256','evidenceEpoch','schemaHash',
 'indexDigest','editorialRevisionSha256','sourceReviewSha256','witnessQueryHash'];
const SIZE_KEYS=['queryBytes','encodedSqlParameterBytes','countQueryBytes','countEncodedSqlParameterBytes','requestLineForApiPathConstant',
 'physicalTableReferences','statementCount','listingRowsReturned','schemaFieldCount','annualBodyKeys','annualMassKeys','annualPickupKeys','registryMakes'];
const QUERY_KEYS=[...HASH_KEYS,...SIZE_KEYS,'runtimeSha','sourceSchemaGuardMode','sourceBodyTypeMode','sourceVehicleCategoryMode',
 'schemaCaseEvidence','schemaContractSha256','schemaNativeAdmissionObserved'];
const ROW_KEYS=['sourceTotal','matchedTotal','uncoveredTotal','validIdTotal','distinctIdTotal','constantsSha256','uncoveredDomain','uncoveredBody','uncoveredMass'];
const CHECKS=['s','m','u','h','b','q','l','c','lm','lz','ps','pk','di'];
const REQUIRED_FIELDS=['ID','YEAR','FINISH','STATUS','AUCTION_TYPE','MARKA_NAME','MODEL_NAME','GRADE','PRIV','KUZOV','BODY_TYPE','VEHICLE_CATEGORY'];
const REASONS=new Set(['client_ip_missing','not_configured','configuration_unavailable','quota_busy','quota_invalid','quota_exhausted',
 'visitor_restricted','invalid_response','connect_timeout','request_timeout','query_too_large','response_too_large','empty_response','request_failed',
 'source_disabled','provider_http','runtime_binding','already_attempted','peer','scope_refused','permission_pending','index_binding','index_changed',
 'editorial_missing','editorial_schema','schema_unknown','compiler_unavailable','compiler_failed','scope_unavailable','query_limit','evidence_changed',
 'coverage_unknown','duplicate_identity','count_unproven','witness_failed']);
const SHAPE_PHASES={decode:['gzip_invalid','json_invalid'],page_shape:['root_not_array','row_limit_exceeded','row_not_object'],
 aggregate_shape:['total_invalid','count_row_count','make_name_missing'],empty_confirmation:['count_unavailable','count_unverified'],http_status:['non_success_status']};
export function boundFixedRuntimeReport(value,{indexBinding=INDEX_BINDING}={}){
 const need=ok=>{if(!ok)throw Error('atomic_count_output_schema');};
 if(value?.kind==='japan-drive-atomic-count-fatal-v1'){
  need(exact(value,['version','kind','reason','providerRequests','usageWritesMayHaveOccurred'])&&value.version===1
   &&['process_failed','process_deadline','process_output'].includes(value.reason)&&value.providerRequests===null&&value.usageWritesMayHaveOccurred===true);return value;
 }
 need(exact(value,RESULT_KEYS)&&value.version===1&&value.kind==='japan-drive-atomic-count-runtime-v1'&&value.runtimeSha===FIXED_RUNTIME
  &&['completed','passed','scopeStable','capabilityEstablished'].every(key=>typeof value[key]==='boolean')
  &&['exact','unproven','refused'].includes(value.status)&&(value.physicalTableReferences===null||integer(value.physicalTableReferences,16))
  &&value.databaseRowsScanned===null&&value.sourceRowsExported===0&&value.sourceCacheWrites===0&&value.otherStorageWrites===0&&value.localFileWrites===0
  &&value.diagnosticOnly===true&&value.productionCapabilityActivated===false&&value.sharedPersistentUsage===true
  &&value.sharedInstalledProcessCooldown===false&&value.sharedInstalledProcessQueue===false
  &&iso(value.startedAt)&&iso(value.finishedAt)&&Date.parse(value.finishedAt)>=Date.parse(value.startedAt)
  &&Date.parse(value.finishedAt)-Date.parse(value.startedAt)<=60000
  &&(value.observedAt===null||iso(value.observedAt))&&(value.exactTotal===null||integer(value.exactTotal))
  &&(value.reason===null||REASONS.has(value.reason)));
 const c=value.counters;need(exact(c,COUNTER_KEYS));
 for(const key of COUNTER_KEYS.filter(key=>!['providerBodyBytesExact','storageResponseBytesExact','providerHttpStatus','requestLineBytes'].includes(key)))need(integer(c[key]));
 need(c.providerRequests<=1&&c.providerPostRequests===c.providerRequests
  &&c.providerRequestBodyBytes<=32768&&(c.providerRequests===0?c.providerRequestBodyBytes===0:c.providerRequestBodyBytes>0)
  &&c.usageReservationCalls<=1&&c.usageCasAttempts<=8&&c.usageCasConfirmed<=1&&c.usageCasConfirmed<=c.usageCasAttempts
  &&c.storageGetRequests+c.storagePutRequests<=128&&c.storageResponseBytes<=128*(8*1024*1024+1)&&typeof c.storageResponseBytesExact==='boolean'
  &&c.providerBodyBytesRead<=2*1024*1024+1&&typeof c.providerBodyBytesExact==='boolean'
  &&(c.providerHttpStatus===null||integer(c.providerHttpStatus,599)&&c.providerHttpStatus>=100)
  &&(c.requestLineBytes===null||integer(c.requestLineBytes,2*1024*1024)&&c.requestLineBytes>0)
  &&c.seedConfigReads<=4&&c.indexReads<=3&&c.indexBytesRead<=3*(indexBinding.bytes+1)
  &&c.sourceCacheReads<=2&&c.editorialReads<=2&&c.blockedIoAttempts<=128&&c.blockedFilesystemAttempts<=32);
 if(value.query!==null){const q=value.query;need(exact(q,QUERY_KEYS)&&q.runtimeSha===FIXED_RUNTIME&&HASH_KEYS.every(key=>hash(q[key]))
   &&SIZE_KEYS.every(key=>integer(q[key],4*1024*1024))&&q.indexDigest===indexBinding.digest&&q.witnessQueryHash===WITNESS_SHA256
   &&q.queryBytes>0&&q.encodedSqlParameterBytes>=q.queryBytes&&q.countQueryBytes>0&&q.countEncodedSqlParameterBytes>=q.countQueryBytes
   &&q.schemaFieldCount>=10&&q.schemaFieldCount<=128&&q.physicalTableReferences===2&&q.statementCount===1&&q.listingRowsReturned===0
   &&q.sourceSchemaGuardMode==='observed-or-ambiguous-default-v1'
   &&['sourceBodyTypeMode','sourceVehicleCategoryMode'].every(key=>['observed-column','ambiguity-default'].includes(q[key]))
   &&typeof q.schemaNativeAdmissionObserved==='boolean'
   &&(q.schemaCaseEvidence==='exact-wire-v2'&&q.schemaContractSha256===null
    ||q.schemaCaseEvidence==='legacy-folded-contract-v1'&&q.schemaContractSha256===SCHEMA_CONTRACT_SHA256&&q.schemaNativeAdmissionObserved===true
     &&q.sourceBodyTypeMode==='ambiguity-default'&&q.sourceVehicleCategoryMode==='ambiguity-default')
   &&value.physicalTableReferences===q.physicalTableReferences
   &&(c.providerRequests===0||c.providerRequestBodyBytes===q.encodedSqlParameterBytes));
 }else need(value.physicalTableReferences===null);
 if(value.evidence!==null){const e=value.evidence;need(exact(e,['indexDigest','indexRawSha256','indexBytes','editorialRevisionSha256',
    'editorialRawSha256','priorConstantReceiptSha256','sourceReviewSha256'])&&e.indexDigest===indexBinding.digest
   &&e.indexRawSha256===indexBinding.rawSha256&&e.indexBytes===indexBinding.bytes
   &&['editorialRevisionSha256','editorialRawSha256','sourceReviewSha256'].every(key=>hash(e[key]))
   &&e.priorConstantReceiptSha256==='999aaa005e4a1b8c3b8330932de30f8ff8ed87c29e490564aff9e778072f3c8d'
   &&value.query?.indexDigest===e.indexDigest&&value.query?.editorialRevisionSha256===e.editorialRevisionSha256
   &&value.query?.sourceReviewSha256===e.sourceReviewSha256);}
 if(value.aggregate!==null){const r=value.aggregate;need(exact(r,ROW_KEYS)&&ROW_KEYS.filter(key=>key!=='constantsSha256').every(key=>integer(r[key]))
   &&r.uncoveredDomain+r.uncoveredBody+r.uncoveredMass===r.uncoveredTotal&&r.matchedTotal+r.uncoveredTotal<=r.sourceTotal
   &&r.matchedTotal<=r.validIdTotal&&r.distinctIdTotal<=r.validIdTotal&&r.validIdTotal<=r.sourceTotal
   &&(r.sourceTotal===0?r.constantsSha256===null:r.constantsSha256===value.query?.constantsSha256)
   &&value.query!==null&&value.evidence!==null&&value.observedAt!==null&&c.providerRequests===1);}
 if(value.capabilityChecks!==null)need(exact(value.capabilityChecks,CHECKS)&&CHECKS.every(key=>typeof value.capabilityChecks[key]==='boolean')&&value.aggregate!==null);
 need(value.capabilityEstablished===(value.completed&&value.capabilityChecks!==null&&Object.values(value.capabilityChecks).every(Boolean)));
 const shape=value.responseShape;need(exact(shape,['classification','phase','code','rootKind','rowCount','wireBytes','decodedBytes'])
  &&['unobserved','empty_array','array','object','scalar','non_json','compressed_invalid','http_failure'].includes(shape.classification)
  &&(shape.phase===null&&shape.code===null||Object.hasOwn(SHAPE_PHASES,shape.phase)&&SHAPE_PHASES[shape.phase].includes(shape.code))
  &&[null,'array','object','string','number','boolean','null'].includes(shape.rootKind)
  &&['rowCount','wireBytes','decodedBytes'].every(key=>shape[key]===null||integer(shape[key],2*1024*1024))
  &&(shape.rowCount===null||shape.rootKind==='array'));
 if(shape.classification==='empty_array')need(shape.rootKind==='array'&&shape.rowCount===0);
 if(shape.classification==='object')need(shape.rootKind==='object');
 if(shape.classification==='scalar')need(['string','number','boolean','null'].includes(shape.rootKind));
 if(shape.classification==='non_json')need(shape.phase==='decode'&&shape.code==='json_invalid');
 const provider=value.providerObservation;need(exact(provider,['endpointId','objectError','errorEnvelope'])
  &&(c.providerRequests===0?provider.endpointId===null:['aj_endpoint_1','aj_endpoint_2'].includes(provider.endpointId)));
 if(provider.objectError!==null){const error=provider.objectError;
  need(exact(error,['knownKeys','category'])&&exact(error.knownKeys,['error','message','code'])
   &&Object.values(error.knownKeys).every(item=>typeof item==='boolean')
   &&['query_missing','sql_invalid','auth','quota','visitor','method_unsupported','internal','unclassified'].includes(error.category)
   &&(error.category==='unclassified'||Object.values(error.knownKeys).some(Boolean))
   &&c.providerRequests===1&&c.providerHttpStatus>=200&&c.providerHttpStatus<300
   &&shape.classification==='object'&&shape.phase==='page_shape'&&shape.code==='root_not_array');
 }else need(shape.classification!=='object');
 if(provider.errorEnvelope!==null){const envelope=provider.errorEnvelope;
  need(exact(envelope,['algorithm','keySha256','ciphertext'])&&envelope.algorithm==='RSA-OAEP-SHA256'
   &&envelope.keySha256===ERROR_KEY_SHA256&&typeof envelope.ciphertext==='string'&&/^[A-Za-z0-9+/]{512}$/.test(envelope.ciphertext)
   &&provider.objectError?.knownKeys.error===true&&shape.classification==='object'
   &&c.providerRequests===1&&!value.completed&&!value.capabilityEstablished&&value.exactTotal===null);
 }
 need(Array.isArray(value.schemaObservations)&&value.schemaObservations.length<=2
  &&new Set(value.schemaObservations.map(row=>row.pageSize)).size===value.schemaObservations.length);
 for(const o of value.schemaObservations){need(exact(o,['pageSize','sourceQueryHash','objectKeySha256','cachedQueryMatched','nativeMetadataEligible',
   'fieldCount','knownFieldCount','caseEvidence','nativeAdmissionObserved','fieldsSha256','requiredPresence'])
   &&[24,48].includes(o.pageSize)&&hash(o.sourceQueryHash)&&hash(o.objectKeySha256)&&typeof o.cachedQueryMatched==='boolean'
   &&typeof o.nativeMetadataEligible==='boolean'&&[o.fieldCount,o.knownFieldCount].every(v=>v===null||integer(v,2*1024*1024))
   &&(o.fieldsSha256===null||hash(o.fieldsSha256))&&[null,'exact-wire-v2','legacy-folded-v1'].includes(o.caseEvidence)
   &&(o.nativeAdmissionObserved===null||typeof o.nativeAdmissionObserved==='boolean')
   &&exact(o.requiredPresence,REQUIRED_FIELDS)&&Object.values(o.requiredPresence).every(v=>v===null||typeof v==='boolean'));
  if(o.nativeMetadataEligible)need(o.cachedQueryMatched&&o.knownFieldCount!==null&&o.caseEvidence!==null&&o.nativeAdmissionObserved!==null);
 }
 if(value.completed){need(value.scopeStable&&value.aggregate!==null&&value.capabilityChecks!==null
   &&c.providerRequests===1&&c.usageReservationCalls===1&&c.usageCasConfirmed===1&&c.blockedIoAttempts===0&&c.blockedFilesystemAttempts===0
   &&c.providerBodyBytesExact&&c.storageResponseBytesExact&&c.providerHttpStatus>=200&&c.providerHttpStatus<300
   &&c.editorialReads===2&&c.sourceCacheReads>=1&&c.indexReads===3&&value.query.encodedSqlParameterBytes<=32768
   &&value.passed===(value.exactTotal!==null)&&shape.rootKind==='array'&&shape.rowCount===1
   &&Date.parse(value.finishedAt)-Date.parse(value.observedAt)>=0&&Date.parse(value.finishedAt)-Date.parse(value.observedAt)<30*60000);
  if(value.passed)need(value.status==='exact'&&value.reason===null&&value.capabilityEstablished&&value.exactTotal===value.aggregate.matchedTotal
    &&value.aggregate.uncoveredTotal===0&&value.aggregate.validIdTotal===value.aggregate.distinctIdTotal);
  else{need(value.status==='unproven'&&['coverage_unknown','duplicate_identity','witness_failed'].includes(value.reason)&&value.exactTotal===null);
   if(value.reason==='witness_failed')need(!value.capabilityEstablished);
   else need(value.capabilityEstablished&&(value.reason==='coverage_unknown'?value.aggregate.uncoveredTotal>0:
    value.aggregate.uncoveredTotal===0&&value.aggregate.validIdTotal!==value.aggregate.distinctIdTotal));}
 }else need(!value.passed&&value.status==='refused'&&value.exactTotal===null&&REASONS.has(value.reason));
 need(Buffer.byteLength(JSON.stringify(value))<=8192);return value;
}

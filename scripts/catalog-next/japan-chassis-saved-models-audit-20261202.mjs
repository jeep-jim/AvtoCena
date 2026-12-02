// Inspect only already saved fixed cache slots. No supplier, detail or inventory walk.
import {createHash,createHmac} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {stripTypeScriptTypes} from 'node:module';

export const BASE_SHA='f71e337a4483cecb6f95d50bc7fa3a2fd72b3858';
export const REFERENCE_RUNTIME_SHA='cf1a2c03a1b36a46e7784aed801223fd161279fb';
export const ADDED_PATHS=Object.freeze([
 '.github/workflows/japan-chassis-saved-models-audit-20261202.yml',
 'scripts/catalog-next/japan-chassis-saved-models-audit-20261202.mjs',
 'tests/catalog-next-japan-chassis-saved-models-audit.test.mjs',
]);
export const LIMIT=Object.freeze({requests:256,concurrency:4,totalMs:180000,requestMs:5000,
 objectBytes:262144,totalBytes:67108864,entriesPerListSlot:4,itemsPerEntry:48,modelsPerEntry:500,
 modelIdentities:100000,outputBytes:16777216});
const ENDPOINT='https://s3.regru.cloud',BUCKET='avtocena-staging-8120751',REGION='us-east-1';
const PREFIX='migration-staging/full-20261011/catalog/partner-cache/ajes/queries/';
const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const OBJECTS=Object.freeze(['list','models'].flatMap(pool=>Array.from({length:128},(_,slot)=>Object.freeze({
 pool,slot,key:PREFIX+(pool==='list'?'':'directories/models-')+slot+'.json',
}))));
export const FROZEN_CONTRACTS=Object.freeze([{"path":"apps/web/lib/catalog/ajes-chassis-protocol.ts","source":"/** A names-only projection of the supplier's KUZOV column, never vehicle rows. */\nexport type AjesChassisCode = {code:string;total:number};\n\nexport function validAjesChassisCode(value:unknown):value is string {\n return typeof value==='string'&&value===value.trim()&&(value===''||/^[\\p{L}\\p{N} .+()&/-]{1,80}$/u.test(value));\n}\n\nexport function checkedAjesChassisCodes(value:unknown,received:unknown):value is AjesChassisCode[] {\n if(!Array.isArray(value)||!Number.isSafeInteger(received)||Number(received)<0||Number(received)>500||value.length!==received)return false;\n const seen=new Set<string>();\n for(const row of value){\n  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(key=>key!=='code'&&key!=='total')\n   ||!validAjesChassisCode(row.code)||!Number.isSafeInteger(row.total)||row.total<0||seen.has(row.code))return false;\n  seen.add(row.code);\n }\n return true;\n}\n\nexport function parseAjesChassisCodes(rows:unknown[]):AjesChassisCode[] {\n const parsed=rows.map((row:any)=>{\n  if(!row||typeof row!=='object'||Array.isArray(row))throw Error('invalid_chassis_directory');\n  const codeField=Object.entries(row).find(([key])=>['kuzov','tag0'].includes(key.toLowerCase()));\n  const totalField=Object.entries(row).find(([key])=>['total','count(*)','count','tag1'].includes(key.toLowerCase().replace(/\\s/g,'')));\n  // Null/blank codes are an observed unknown group. Keep it in the page proof,\n  // but never turn it into an offered code or a made-up chassis value.\n  if(!codeField||codeField[1]!==null&&typeof codeField[1]!=='string'||!/^\\d+$/.test(String(totalField?.[1])))throw Error('invalid_chassis_directory');\n  return {code:String(codeField[1]??'').trim(),total:Number(totalField![1])};\n });\n if(!checkedAjesChassisCodes(parsed,rows.length))throw Error('invalid_chassis_directory');\n return parsed;\n}\n","sha256":"42c59cdf4454620ade2a96381ab97915c058039bf3a8af24634346cd9f7afae0"},{"path":"apps/web/lib/catalog/japan-chassis-options.ts","source":"import {validAjesChassisCode} from './ajes-chassis-protocol';\n\nexport type JapanChassisOptions={version:1;codes:string[];observedAt:string;stale:boolean;complete:boolean};\nexport function checkedJapanChassisOptions(value:unknown):JapanChassisOptions|null {\n if(!value||typeof value!=='object'||Array.isArray(value))return null;\n const row=value as JapanChassisOptions;\n if(row.version!==1||!Array.isArray(row.codes)||row.codes.length>5000\n  ||row.codes.some(code=>!code||!validAjesChassisCode(code))||new Set(row.codes).size!==row.codes.length\n  ||typeof row.observedAt!=='string'||!Number.isFinite(Date.parse(row.observedAt))\n  ||typeof row.stale!=='boolean'||typeof row.complete!=='boolean'||row.stale&&row.complete)return null;\n return {version:1,codes:row.codes,observedAt:row.observedAt,stale:row.stale,complete:row.complete};\n}\n\nexport function japanChassisOptionsQuery(make:string,model:string):string|null {\n if(!make.trim()||!model.trim())return null;\n return new URLSearchParams({market:'japan',make,model}).toString();\n}\n\n/** Invalidate only the dependent code when its make/model/source changes.\n * A URL restoring an explicit chassis does not pass through this edit helper. */\nexport function changedJapanChassisScope<T extends {make:string;model:string;market:string;stock:string;chassis:string}>(current:T,next:T):T {\n return current.make!==next.make||current.model!==next.model||current.market!==next.market||current.stock!==next.stock\n  ?{...next,chassis:''}:next;\n}\n","sha256":"1dd49d67e11bd695dcd10f4247d43eb94963dda8b3771d117ef29155a30b0f73"}].map(Object.freeze));
const hash=value=>createHash('sha256').update(value).digest('hex');
const hmac=(key,value)=>createHmac('sha256',key).update(value).digest();
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const int=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
class AuditError extends Error{constructor(code,status=null){super(code);this.code=code;this.status=status;}}
const need=(value,code)=>{if(!value)throw new AuditError(code);};
function stamp(value){
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value))return null;
 const ms=Date.parse(value);return Number.isFinite(ms)&&new Date(ms).toISOString()===value.replace(/(?<!\.\d{3})Z$/,'.000Z')?new Date(ms).toISOString():null;
}
const canonicalName=value=>typeof value==='string'&&/^[\p{L}\p{N} .+()&/-]{1,80}$/u.test(value.trim())?value.trim().toUpperCase():null;
const keyOf=(make,model)=>JSON.stringify([make,model]);
function classifyCode(value){
 if(value===undefined||value===null||value==='')return 'unknown';
 if(typeof value!=='string')return 'not_string';
 if(value!==value.trim())return 'needs_trim';
 if([...value].length>80)return 'too_long';
 if(!/^[\p{L}\p{N} .+()&/-]{1,80}$/u.test(value))return 'forbidden_characters';
 return 'valid';
}

let compiledContracts;
export function loadFrozenContracts(){
 return compiledContracts??=(async()=>{
  need(FROZEN_CONTRACTS.length===2&&FROZEN_CONTRACTS.every(row=>hash(row.source)===row.sha256),'contract_hash_mismatch');
  const importLine="import {validAjesChassisCode} from './ajes-chassis-protocol';\n";
  need(FROZEN_CONTRACTS[1].source.startsWith(importLine),'contract_import_mismatch');
  const combined=FROZEN_CONTRACTS[0].source+'\n'+FROZEN_CONTRACTS[1].source.slice(importLine.length);
  need(!/^\s*import\b/m.test(combined),'contract_import_mismatch');
  const javascript=stripTypeScriptTypes(combined,{mode:'strip'});
  const result=await import('data:text/javascript;base64,'+Buffer.from(javascript).toString('base64'));
  need(['validAjesChassisCode','parseAjesChassisCodes','checkedAjesChassisCodes','checkedJapanChassisOptions','japanChassisOptionsQuery']
   .every(name=>typeof result[name]==='function'),'contract_exports_missing');
  return result;
 })();
}
export function verifyInvocation({env=process.env,root=ROOT,git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:65536,timeout:5000}).trim()}={}){
 need(env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY==='jeep-jim/AvtoCena'&&env.GITHUB_REPOSITORY_ID==='1289722938'
  &&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB==='inspect'
  &&env.GITHUB_WORKFLOW_REF==='jeep-jim/AvtoCena/'+ADDED_PATHS[0]+'@refs/heads/main'
  &&/^[1-9]\d{0,19}$/.test(env.GITHUB_RUN_ID??'')&&/^[a-f0-9]{40}$/.test(env.GITHUB_SHA??''),'invocation_rejected');
 need(git(['rev-parse','HEAD'])===env.GITHUB_SHA,'source_head_mismatch');
 need(git(['show','-s','--format=%P',env.GITHUB_SHA])===BASE_SHA,'source_parent_mismatch');
 need(git(['diff','--name-only','HEAD','--'])==='','source_worktree_mismatch');
 const changed=git(['diff-tree','--no-commit-id','--name-status','--no-renames','-r',BASE_SHA,env.GITHUB_SHA]);
 need(changed.split('\n').sort().join('\n')===ADDED_PATHS.map(name=>'A\t'+name).sort().join('\n'),'source_delta_mismatch');
 return {sourceSha:env.GITHUB_SHA,sourceParent:BASE_SHA,runId:env.GITHUB_RUN_ID,attempt:1};
}
export function requestUrl(object){
 need(plain(object)&&Object.keys(object).length===3&&OBJECTS.some(row=>row.pool===object.pool&&row.slot===object.slot&&row.key===object.key),'request_scope');
 const url=new URL(ENDPOINT+'/'+BUCKET+'/'+object.key);
 need(url.origin===ENDPOINT&&url.pathname==='/'+BUCKET+'/'+object.key&&!url.search&&!url.hash&&!url.username&&!url.password,'request_scope');
 return url;
}

// Only compact counters, validated public names/codes and an internal duplicate index survive a slot.
// No complete cache object, vehicle record, ID, title, price or source URL enters the report.
export function createCoverage(contracts,{observedAt,now,clock=()=>now}){
 need(stamp(observedAt)!==null&&Number.isFinite(now),'capture_invalid');
 const models=new Map(),latest=new Map(),seenQueries=new Set(),categories={unknown:0,not_string:0,needs_trim:0,too_long:0,forbidden_characters:0};
 const stats={listEntries:0,modelEntries:0,nonVehicleEntries:0,nonModelEntries:0,legacyListEntries:0,
  repeatedQueryEntries:0,rawStoredRowOccurrences:0,storedRowObservations:0,statsRows:0,excludedMainRows:0,invalidRows:0,
  invalidModelIdentities:0,invalidDirectoryIdentities:0,missingRecordIdentities:0,duplicateRecordObservations:0,
  conflictingRecordObservations:0,validCodeRows:0,unknownCodeRows:0,invalidCodeRows:0,
  directoryRows:0,directoryTotalInvalidRows:0,observationsWithin30Minutes:0,observationsWithin7Days:0,olderObservations:0,
  earliestObservation:null,latestObservation:null};
 function touch(make,model){
  const identity=keyOf(make,model);let row=models.get(identity);
  if(!row){
   need(models.size<LIMIT.modelIdentities,'model_limit');
   row={make,model,knownFromDirectory:false,directoryObservations:0,storedRows:0,validCodeRows:0,unknownCodeRows:0,invalidCodeRows:0,
    latestUniqueRecords:0,codes:new Map(),invalidCategories:{},earliestObservation:null,latestObservation:null};models.set(identity,row);
  }
  return row;
 }
 function times(row,at){
  if(row.earliestObservation===null||at<row.earliestObservation)row.earliestObservation=at;
  if(row.latestObservation===null||at>row.latestObservation)row.latestObservation=at;
 }
 function readModels(value,at){
  need(Array.isArray(value.models)&&value.models.length<=LIMIT.modelsPerEntry&&value.pageSize===500
   &&int(value.page,1,1000000)&&value.received===value.models.length,'model_page_invalid');
  stats.modelEntries++;
  for(const item of value.models){
   stats.directoryRows++;
   const make=canonicalName(item?.make),model=canonicalName(item?.model);
   if(!make||!model){stats.invalidDirectoryIdentities++;continue;}
   if(!int(item.total,0,Number.MAX_SAFE_INTEGER)){stats.directoryTotalInvalidRows++;continue;}
   const row=touch(make,model);row.knownFromDirectory=true;row.directoryObservations++;times(row,at);
  }
 }
 function readItems(value,at,readAt){
  need(Array.isArray(value.items)&&value.items.length<=LIMIT.itemsPerEntry
   &&int(value.page,1,1000000)&&int(value.pageSize,1,48),'list_page_invalid');
  stats.listEntries++;if(value.schemaVersion!==2)stats.legacyListEntries++;
  for(const item of value.items){
   stats.storedRowObservations++;
   if(!plain(item)){stats.invalidRows++;continue;}
   if(item.table==='main'){stats.excludedMainRows++;continue;}
   if(item.table!=='stats'){stats.invalidRows++;continue;}
   stats.statsRows++;
   const make=canonicalName(item.make),model=canonicalName(item.model);
   if(!make||!model){stats.invalidModelIdentities++;continue;}
   const row=touch(make,model);row.storedRows++;times(row,at);times(stats,at);
   const age=readAt-Date.parse(at);
   if(age>=0&&age<1800000)stats.observationsWithin30Minutes++;
   if(age>=0&&age<7*86400000)stats.observationsWithin7Days++;else stats.olderObservations++;
   const category=classifyCode(item.chassisCode);
   if(category==='valid'){
    need(contracts.validAjesChassisCode(item.chassisCode),'contract_alphabet_mismatch');
    row.validCodeRows++;stats.validCodeRows++;row.codes.set(item.chassisCode,(row.codes.get(item.chassisCode)||0)+1);
   }else if(category==='unknown'){row.unknownCodeRows++;stats.unknownCodeRows++;categories.unknown++;}
   else {row.invalidCodeRows++;stats.invalidCodeRows++;categories[category]++;row.invalidCategories[category]=(row.invalidCategories[category]||0)+1;}
   // The identity is used only for duplicate/conflict counters, and is never returned or hashed into output.
   if(typeof item.id!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(item.id)){stats.missingRecordIdentities++;continue;}
   const identity=item.table+':'+item.id,prior=latest.get(identity),modelKey=keyOf(make,model);
   const codeKey=category==='valid'?item.chassisCode:category==='unknown'?'':null;
   const pair=JSON.stringify([modelKey,codeKey]);
   if(prior){
    stats.duplicateRecordObservations++;
    if(!prior.variants.has(pair)){stats.conflictingRecordObservations++;prior.variants.add(pair);}
    if(at>prior.at){prior.at=at;prior.latestPairs=new Map([[pair,modelKey]]);}
    else if(at===prior.at)prior.latestPairs.set(pair,modelKey);
   }else{
    latest.set(identity,{at,variants:new Set([pair]),latestPairs:new Map([[pair,modelKey]])});
   }
  }
 }
 function accept(object,saved){
  need(plain(saved)&&digest(saved.hash)&&plain(saved.value),'cache_envelope_invalid');
  need(!Object.hasOwn(saved,'previous')||Array.isArray(saved.previous)&&saved.previous.length<=3,'cache_history_invalid');
  const entries=[saved,...(saved.previous??[])];
  need(entries.length<=(object.pool==='list'?LIMIT.entriesPerListSlot:1),'cache_history_invalid');
  let acceptedEntries=0,duplicateQueries=0;
  for(const entry of entries){
   need(plain(entry)&&digest(entry.hash)&&plain(entry.value)&&parseInt(entry.hash.slice(0,8),16)%128===object.slot,'cache_slot_binding');
   const value=entry.value,at=stamp(value.observedAt),readAt=clock();need(at!==null&&Number.isFinite(readAt)&&Date.parse(at)<=readAt,'cache_timestamp_invalid');
   if(Array.isArray(value.items))stats.rawStoredRowOccurrences+=value.items.length;
   // The same SQL hash can have differently dated saved results in a legacy
   // and dedicated pool. Check both; a repeated query is not duplicate data.
   if(seenQueries.has(entry.hash)){stats.repeatedQueryEntries++;duplicateQueries++;}
   seenQueries.add(entry.hash);acceptedEntries++;
   if(Array.isArray(value.models)){readModels(value,at);continue;}
   if(object.pool==='models'){stats.nonModelEntries++;continue;}
   if(Array.isArray(value.items)&&!Array.isArray(value.makes)&&!Array.isArray(value.colors)&&!Array.isArray(value.chassis)
    &&!Array.isArray(value.groups)&&!Number.isSafeInteger(value.total)){readItems(value,at,readAt);continue;}
   stats.nonVehicleEntries++;
  }
  return {entries:entries.length,acceptedEntries,duplicateQueries};
 }
 function finish({allSlotsRead=false}={}){
  const latestCounts=new Map();let ambiguousLatestRecords=0,recordsWithConflictingObservations=0;
  for(const item of latest.values()){
   if(item.variants.size>1)recordsWithConflictingObservations++;
   if(item.latestPairs.size!==1){ambiguousLatestRecords++;continue;}
   const modelKey=item.latestPairs.values().next().value;latestCounts.set(modelKey,(latestCounts.get(modelKey)||0)+1);
  }
  const rows=[];let parserFailures=0,selectionFailures=0,pass=0,fail=0,unknown=0,modelsWithKnownCodes=0;
  for(const row of [...models.values()].sort((a,b)=>a.make.localeCompare(b.make,'en')||a.model.localeCompare(b.model,'en'))){
   const codes=[...row.codes.keys()].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
   let parserPass=true,selectionPass=true;
   const synthetic=[...row.codes].map(([code,total])=>({KUZOV:code,TAG1:total}));
   if(row.unknownCodeRows)synthetic.push({KUZOV:'',TAG1:row.unknownCodeRows});
   try{
    for(let offset=0;offset<synthetic.length;offset+=500){
     const input=synthetic.slice(offset,offset+500),parsed=contracts.parseAjesChassisCodes(input);
     if(!contracts.checkedAjesChassisCodes(parsed,input.length)||parsed.some((entry,index)=>entry.code!==input[index].KUZOV||entry.total!==input[index].TAG1))parserPass=false;
    }
   }catch{parserPass=false;}
   try{
    const query=contracts.japanChassisOptionsQuery(row.make,row.model),options=contracts.checkedJapanChassisOptions({version:1,codes,observedAt,stale:true,complete:false});
    selectionPass=typeof query==='string'&&new URLSearchParams(query).get('make')===row.make&&new URLSearchParams(query).get('model')===row.model&&options!==null;
   }catch{selectionPass=false;}
   if(!parserPass)parserFailures++;if(!selectionPass)selectionFailures++;
   if(codes.length)modelsWithKnownCodes++;
   const status=row.invalidCodeRows||!parserPass||!selectionPass?'fail':!codes.length||row.unknownCodeRows?'unknown':'pass';
   if(status==='pass')pass++;else if(status==='fail')fail++;else unknown++;
   rows.push({make:row.make,model:row.model,knownFromDirectory:row.knownFromDirectory,directoryObservations:row.directoryObservations,
    storedRows:row.storedRows,latestUniqueRecords:latestCounts.get(keyOf(row.make,row.model))||0,validCodeRows:row.validCodeRows,unknownCodeRows:row.unknownCodeRows,
    invalidCodeRows:row.invalidCodeRows,invalidCategories:row.invalidCategories,distinctKnownCodes:codes.length,codes,
    baselineParserCheck:synthetic.length?(parserPass?'pass':'fail'):'unknown',
    baselineSelectionCheck:codes.length?(selectionPass?'pass':'fail'):'unknown',savedCodeCoverage:status,
    earliestObservation:row.earliestObservation,latestObservation:row.latestObservation});
  }
  const identityIssues=stats.invalidRows+stats.invalidModelIdentities+stats.invalidDirectoryIdentities+stats.directoryTotalInvalidRows;
  return {contract:{referenceRuntimeSha:REFERENCE_RUNTIME_SHA,files:FROZEN_CONTRACTS.map(({path,sha256})=>({path,sha256})),
    currentStoredCodeAlphabetOnly:true,syntheticGroupsFromSavedCards:true,originalSupplierGroupsRecovered:false,
    candidateRuntimeSha:null,candidateTested:false,liveSiteAcceptanceEstablished:false},
   scope:{fixedListSlots:128,fixedModelSlots:128,allRequestedSlotsRead:allSlotsRead,currentSourceInventoryComplete:false,
    denominator:'union_of_successfully_read_saved_model_names_and_saved_card_model_names',
    modelNamesUseSqlCaseIdentity:true,sourceFreshnessNotEstablished:true},
   observations:{...stats,latestUniqueRecords:latest.size,ambiguousLatestRecords,recordsWithConflictingObservations,
    freshnessBasis:'age_at_each_object_read',invalidCodeCategories:categories},
   summary:{knownModels:rows.length,directoryKnownModels:rows.filter(row=>row.knownFromDirectory).length,
    cardObservedModels:rows.filter(row=>row.storedRows>0).length,directoryModelsWithoutSavedCards:rows.filter(row=>row.knownFromDirectory&&row.storedRows===0).length,
    cardModelsAbsentFromSavedDirectories:rows.filter(row=>!row.knownFromDirectory&&row.storedRows>0).length,modelsWithKnownCodes,
    modelChecks:{pass,fail,unknown},parserFailures,selectionFailures,
    allSavedKnownCodesPassBaseline:allSlotsRead&&identityIssues===0&&stats.validCodeRows>0&&stats.invalidCodeRows===0&&parserFailures===0&&selectionFailures===0,
    unknownCodesRemain:stats.unknownCodeRows>0,denominatorCompleteForCurrentSource:false},
   models:rows};
 }
 return {accept,finish};
}
function abortable(promise,signal){
 return new Promise((resolve,reject)=>{
  const stop=()=>reject(new AuditError('deadline'));if(signal.aborted)return stop();signal.addEventListener('abort',stop,{once:true});
  Promise.resolve(promise).then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop));
 });
}
export async function diagnose({env=process.env,fetcher=globalThis.fetch,now=Date.now}={}){
 const startedAt=new Date(now()).toISOString(),deadline=now()+LIMIT.totalMs;
 const report={version:1,kind:'japan-chassis-saved-models-audit-20261202-v1',status:'diagnostic_failed',startedAt,finishedAt:null,
  limits:LIMIT,requests:0,acceptedResponseBytes:0,peakConcurrency:0,supplierRequests:0,writes:0,detailReads:0,
  objectListings:0,historyReads:0,records:[],readErrors:[],coverage:null};
 const globalController=new AbortController(),globalTimer=setTimeout(()=>globalController.abort(),LIMIT.totalMs);let active=0;
 async function get(object){
  need(now()<deadline&&!globalController.signal.aborted,'deadline');need(report.requests<LIMIT.requests,'request_limit');need(active<LIMIT.concurrency,'concurrency_limit');
  const url=requestUrl(object),date=new Date(now()).toISOString().replace(/[:-]|\.\d{3}/g,''),day=date.slice(0,8),payload=hash('');
  const scope=day+'/'+REGION+'/s3/aws4_request',headers={host:url.host,'x-amz-content-sha256':payload,'x-amz-date':date};
  const names=Object.keys(headers).sort(),canonical=names.map(name=>name+':'+headers[name]+'\n').join('');
  const signing=hmac(hmac(hmac(hmac('AWS4'+env.REGCLOUD_S3_SECRET_ACCESS_KEY,day),REGION),'s3'),'aws4_request');
  const signature=createHmac('sha256',signing).update(['AWS4-HMAC-SHA256',date,scope,hash(['GET',url.pathname,'',canonical,names.join(';'),payload].join('\n'))].join('\n')).digest('hex');
  headers.authorization='AWS4-HMAC-SHA256 Credential='+env.REGCLOUD_S3_ACCESS_KEY_ID+'/'+scope+', SignedHeaders='+names.join(';')+', Signature='+signature;
  headers['accept-encoding']='identity';
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),Math.min(LIMIT.requestMs,deadline-now()));
  const signal=AbortSignal.any([controller.signal,globalController.signal]);let response,reader;report.requests++;active++;report.peakConcurrency=Math.max(report.peakConcurrency,active);
  try{
   response=await abortable(fetcher(url,{method:'GET',headers,redirect:'error',signal}),signal);
   need(response.status===200,response.status===404?'missing':'storage_http_failed');
   need(!response.redirected&&(!response.url||response.url===url.href),'response_destination');
   need(!response.headers.get('content-encoding')||response.headers.get('content-encoding')==='identity','response_encoding');
   const declared=response.headers.get('content-length');
   need(declared===null||/^\d{1,10}$/.test(declared)&&Number(declared)<=LIMIT.objectBytes&&Number(declared)+report.acceptedResponseBytes<=LIMIT.totalBytes,'byte_limit');
   reader=response.body?.getReader();need(reader,'response_empty');const chunks=[];let bytes=0;
   while(true){
    const item=await abortable(reader.read(),signal);if(item.done)break;
    need(item.value instanceof Uint8Array&&bytes+item.value.byteLength<=LIMIT.objectBytes&&report.acceptedResponseBytes+item.value.byteLength<=LIMIT.totalBytes,'byte_limit');
    bytes+=item.value.byteLength;report.acceptedResponseBytes+=item.value.byteLength;chunks.push(item.value);
   }
   need(declared===null||bytes===Number(declared),'response_size');
   need(now()<deadline&&!signal.aborted,'deadline');
   return Buffer.concat(chunks,bytes);
  }catch(error){
   if(signal.aborted||now()>=deadline)throw new AuditError('deadline');
   if(error instanceof AuditError){if(error.code==='storage_http_failed')error.status=int(response?.status,100,599)?response.status:null;throw error;}
   throw new AuditError('storage_read_failed');
  }finally{
   clearTimeout(timer);controller.abort();active--;
   if(reader)void Promise.resolve(reader.cancel()).catch(()=>{});else if(response?.body)void Promise.resolve(response.body.cancel()).catch(()=>{});
  }
 }
 try{
  const contracts=await loadFrozenContracts();
  need(typeof env.REGCLOUD_S3_ACCESS_KEY_ID==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(env.REGCLOUD_S3_ACCESS_KEY_ID)
   &&typeof env.REGCLOUD_S3_SECRET_ACCESS_KEY==='string'&&env.REGCLOUD_S3_SECRET_ACCESS_KEY.length>=16&&env.REGCLOUD_S3_SECRET_ACCESS_KEY.length<=256,'credentials_missing');
  const coverage=createCoverage(contracts,{observedAt:startedAt,now:Date.parse(startedAt),clock:now});
  // Four objects at a time; each is immediately reduced. Complete vehicle bodies are not accumulated.
  for(let index=0;index<OBJECTS.length;index+=LIMIT.concurrency){
   const results=await Promise.all(OBJECTS.slice(index,index+LIMIT.concurrency).map(async object=>{
    try{
     const body=await get(object),saved=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body));
     return {pool:object.pool,slot:object.slot,readStatus:'ok',bytes:body.length,bodySha256:hash(body),...coverage.accept(object,saved)};
    }catch(error){return {pool:object.pool,slot:object.slot,readStatus:error instanceof AuditError?error.code:'record_invalid',httpStatus:error instanceof AuditError?error.status:null};}
   }));
   report.records.push(...results);
  }
  report.readErrors=report.records.filter(row=>!['ok','missing'].includes(row.readStatus));
  const allSlotsRead=report.records.length===256&&report.readErrors.length===0;
  const finalized=coverage.finish({allSlotsRead});
  need(now()<deadline&&!globalController.signal.aborted,'deadline');
  report.coverage=finalized;
  report.status=allSlotsRead?'complete':'completed_with_read_errors';
 }catch(error){report.errorCode=error instanceof AuditError?error.code:'diagnostic_failed';}
 finally{clearTimeout(globalTimer);globalController.abort();report.finishedAt=new Date(now()).toISOString();}
 return report;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 let report;
 try{
  need(process.argv.length===3&&['--verify','--run'].includes(process.argv[2]),'invocation_rejected');
  const invocation=verifyInvocation();await loadFrozenContracts();
  report=process.argv[2]==='--verify'?{version:1,kind:'japan-chassis-saved-models-invocation-v1',verified:true,...invocation,
   referenceRuntimeSha:REFERENCE_RUNTIME_SHA,contractHashes:FROZEN_CONTRACTS.map(({path,sha256})=>({path,sha256})),supplierRequests:0,writes:0}
   :{...await diagnose(),invocation};
 }catch(error){report={version:1,kind:'japan-chassis-saved-models-audit-20261202-v1',status:'diagnostic_failed',errorCode:error instanceof AuditError?error.code:'invocation_rejected',supplierRequests:0,writes:0};}
 let output=JSON.stringify(report);
 if(Buffer.byteLength(output)>LIMIT.outputBytes){output='{"version":1,"status":"diagnostic_failed","errorCode":"output_limit","supplierRequests":0,"writes":0}';process.exitCode=1;}
 else if(report.status&&report.status!=='complete')process.exitCode=1;
 process.stdout.write(output+'\n');
}

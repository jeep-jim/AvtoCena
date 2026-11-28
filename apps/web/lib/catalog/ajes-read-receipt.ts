import {randomUUID} from 'node:crypto';

const reasons=new Set(['client_ip_missing','visitor_restricted','not_configured','request_failed','request_timeout','connect_timeout','quota_exhausted','quota_busy','quota_invalid','invalid_response','empty_response','response_too_large','identity_mismatch','query_too_large','directory_unavailable','directory_too_large','directory_page_repeated','local_busy','market_not_supported']);
/** Only a fixed application code or an HTTP status may cross the public boundary. */
export function ajesPublicFailureReason(value:unknown):string {
 return typeof value==='string'&&(reasons.has(value)||/^http_[45]\d\d$/.test(value))?value:'operation_failed';
}
type Stage='query'|'access'|'storage'|'supplier'|'empty_verification'|'cooldown'|'queue';
type Kind='list'|'detail'|'count'|'models'|'makes'|'colors'|'census';
type Query={queryHash:string;table:'stats'|'main';kind:Kind;page:number;pageSize:number};
export type AjesReadTrace={requestId:string;startedAt:string;stage:Stage;supplierAttempted:boolean;reason?:string;query?:Query};
export type AjesReadReceipt=Query&{
 version:1;requestId:string;startedAt:string;finishedAt:string;stage:Stage;supplierAttempted:boolean;
 outcome:'fresh'|'stale'|'partial'|'unavailable';reason?:string;observedAt?:string;
};
export function startAjesReadTrace():AjesReadTrace {
 return {requestId:randomUUID(),startedAt:new Date().toISOString(),stage:'query',supplierAttempted:false};
}
/** Receipts describe this read, outside the source caches and their original
 * observation dates. No supplier text, query, address or body is copied. */
export function finishAjesReadReceipt(trace:AjesReadTrace,value?:any):AjesReadReceipt|undefined {
 if(!trace.query)return undefined;
 return {version:1,...trace.query,requestId:trace.requestId,startedAt:trace.startedAt,finishedAt:new Date().toISOString(),
  stage:trace.stage,supplierAttempted:trace.supplierAttempted,
  outcome:value===undefined?'unavailable':value.stale?'stale':value.partial?'partial':'fresh',
  ...(trace.reason?{reason:ajesPublicFailureReason(trace.reason)}:{}),
  ...(typeof value?.observedAt==='string'&&isoDate(value.observedAt)?{observedAt:value.observedAt}:{})};
}
const isoDate=(value:unknown)=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)&&Number.isFinite(Date.parse(value));
/** Error objects can come from other layers; project a validated finite shape. */
export function publicAjesReadReceipt(value:unknown):AjesReadReceipt|undefined {
 try{
 if(!value||typeof value!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(value)))return undefined;
 const r:Record<string,any>={};
 const required=['version','requestId','queryHash','table','kind','page','pageSize','startedAt','finishedAt','stage','supplierAttempted','outcome'];
 for(const key of [...required,'reason','observedAt']){
  const descriptor=Object.getOwnPropertyDescriptor(value,key);
  if(!descriptor){if(required.includes(key))return undefined;continue;}
  if(!Object.hasOwn(descriptor,'value'))return undefined;
  r[key]=descriptor.value;
 }
 if(r.version!==1||typeof r.requestId!=='string'||!/^[a-f0-9-]{36}$/.test(r.requestId)
  ||typeof r.queryHash!=='string'||!/^[a-f0-9]{64}$/.test(r.queryHash)
  ||!['stats','main'].includes(r.table)||!['list','detail','count','models','makes','colors','census'].includes(r.kind)
  ||!Number.isSafeInteger(r.page)||r.page<1||r.page>1000000||!Number.isSafeInteger(r.pageSize)||r.pageSize<1||r.pageSize>500
  ||!isoDate(r.startedAt)||!isoDate(r.finishedAt)||!['query','access','storage','supplier','empty_verification','cooldown','queue'].includes(r.stage)
  ||typeof r.supplierAttempted!=='boolean'||!['fresh','stale','partial','unavailable'].includes(r.outcome)
  ||r.reason!==undefined&&typeof r.reason!=='string')return undefined;
 return {version:1,requestId:r.requestId,queryHash:r.queryHash,table:r.table,kind:r.kind,page:r.page,pageSize:r.pageSize,
  startedAt:r.startedAt,finishedAt:r.finishedAt,stage:r.stage,supplierAttempted:r.supplierAttempted,outcome:r.outcome,
  ...(r.reason?{reason:ajesPublicFailureReason(r.reason)}:{}),...(isoDate(r.observedAt)?{observedAt:r.observedAt}:{})};
 }catch{return undefined;}
}

const catalogFailureStages=['query','editorial','calculation_index','query_resolution','source_selection','source_read',
 'rate_conversion','admission','pricing','evidence_recheck','pagination','projection','owner_controls','settings'] as const;
export type AjesCatalogFailureStage=typeof catalogFailureStages[number];
type CatalogFailureCode='unclassified'|'invalid_json'|'storage_unavailable'|'storage_timeout'|'storage_configuration'
 |'calculation_index_invalid'|'local_read_failed'|'controls_invalid'|'settings_unavailable'|'rate_unavailable'
 |'type_error'|'range_error'|'abort'|'timeout';
type CatalogFailureDiagnostic={version:1;kind:'japan-catalog-failure-v1';stage:AjesCatalogFailureStage;code:CatalogFailureCode};
type CatalogFailureEvidence={diagnostic:CatalogFailureDiagnostic;sourceReceipts:AjesReadReceipt[];sourceReceiptsLimited:boolean};
const catalogFailures=new WeakMap<object,CatalogFailureEvidence>();
const objectKey=(value:unknown):value is object=>value!==null&&(typeof value==='object'||typeof value==='function');
const ownData=(value:unknown,key:string):unknown=>{
 try{if(!objectKey(value))return undefined;const descriptor=Object.getOwnPropertyDescriptor(value,key);
  return descriptor&&Object.hasOwn(descriptor,'value')?descriptor.value:undefined;}catch{return undefined;}
};

/** Classify only a fixed application envelope, own data codes or built-in
 * error types. Paths, provider text and nested causes never enter evidence. */
function catalogFailureCode(error:object):CatalogFailureCode {
 const rawMessage=ownData(error,'message'),message=typeof rawMessage==='string'&&rawMessage.length<=2048?rawMessage:'';
 if(message==='encyclopedia_calculation_index_invalid')return 'calculation_index_invalid';
 if(message==='invalid_collection_controls'||message==='collection_controls_missing_etag')return 'controls_invalid';
 if(message==='ajes_configuration_unavailable'||message==='encryption_unavailable')return 'settings_unavailable';
 if(['object_storage_not_configured','production_object_storage_required','invalid_storage_key'].includes(message))return 'storage_configuration';
 if(/^(?:object_storage_(?:GET|HEAD)_unreachable:)?object_storage_(?:read_deadline|response_timeout)(?::|$)/.test(message))return 'storage_timeout';
 if(/^object_storage_(?:(?:GET|HEAD)_(?:unreachable|[45][0-9]{2})|(?:read|metadata|control_read|binary_read)_[45][0-9]{2}|response_limit)(?::|$)/.test(message))return 'storage_unavailable';
 if(message==='ajes_currency_unavailable'||message==='cbr_rates_empty'||/^cbr_rates_http_[45][0-9]{2}$/.test(message)
  ||/^catalog_fx_(?:authority_unavailable|unsealed_currency):(?:JPY|KRW|CNY|EUR|USD|RUB)$/.test(message))return 'rate_unavailable';
 const code=ownData(error,'code'),name=ownData(error,'name');
 if(typeof code==='string'&&['ENOENT','EIO','EACCES','EPERM','EMFILE','ENFILE','ENOTDIR','EISDIR'].includes(code))return 'local_read_failed';
 if(name==='AbortError'||code==='ABORT_ERR')return 'abort';
 if(name==='TimeoutError'||typeof code==='string'&&['ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT'].includes(code))return 'timeout';
 try{
  const prototype=Object.getPrototypeOf(error);
  if(prototype===SyntaxError.prototype)return 'invalid_json';
  if(prototype===TypeError.prototype)return 'type_error';
  if(prototype===RangeError.prototype)return 'range_error';
 }catch{}
 return 'unclassified';
}

/** At most eight actual receipts, keeping the start and latest failure when
 * bounded evidence is truncated. No synthetic failed read is manufactured. */
function mergeCatalogReceipts(previous:CatalogFailureEvidence|undefined,receipts:readonly unknown[],error:object){
 const values=[...(previous?.sourceReceipts??[])];let limited=previous?.sourceReceiptsLimited??false;
 const add=(value:unknown)=>{
  const receipt=publicAjesReadReceipt(value);if(!receipt){limited=true;return;}
  const duplicate=values.find(row=>row.requestId===receipt.requestId);
  if(duplicate){if(JSON.stringify(duplicate)!==JSON.stringify(receipt))limited=true;return;}
  values.push(receipt);
 };
 try{
  const length=ownData(receipts,'length');
  if(!Array.isArray(receipts)||!Number.isSafeInteger(length)||Number(length)<0)limited=true;
  else{
   const count=Number(length);
   for(let index=0;index<Math.min(count,16);index++)add(ownData(receipts,String(index)));
   if(count>16){limited=true;add(ownData(receipts,String(count-1)));}
  }
 }catch{limited=true;}
 const sourceReceipt=ownData(error,'sourceReceipt'),original=publicAjesReadReceipt(sourceReceipt);
 if(sourceReceipt!==undefined)add(sourceReceipt);
 if(original){const index=values.findIndex(row=>row.requestId===original.requestId);if(index>=0)values[index]=original;}
 values.sort((a,b)=>a.startedAt.localeCompare(b.startedAt)||a.finishedAt.localeCompare(b.finishedAt));
 if(values.length>8){limited=true;values.splice(7,values.length-8);}
 if(original&&!values.some(row=>row.requestId===original.requestId))values[values.length-1]=original;
 return {sourceReceipts:values,sourceReceiptsLimited:limited};
}

/** Mark a boundary without changing the thrown object's identity or class.
 * The first (deepest) boundary wins; outer layers may add earlier page reads.
 * WeakMap metadata also works for frozen errors and never serializes causes. */
export function noteAjesCatalogFailure(error:unknown,stage:AjesCatalogFailureStage,receipts:readonly unknown[]=[]):unknown {
 const key=objectKey(error)?error:new Error('ajes_catalog_operation_failed');
 if(!catalogFailureStages.includes(stage))return key;
 const previous=catalogFailures.get(key);
 const diagnostic=previous?.diagnostic??{version:1 as const,kind:'japan-catalog-failure-v1' as const,stage,code:catalogFailureCode(key)};
 const merged=mergeCatalogReceipts(previous,receipts,key);
 catalogFailures.set(key,{diagnostic,sourceReceipts:merged.sourceReceipts,sourceReceiptsLimited:merged.sourceReceiptsLimited});
 return key;
}

/** Only notes emitted by this module can supply the public stage/class.
 * Return fresh plain copies so consumers cannot mutate retained notes. */
export function ajesCatalogFailureEvidence(error:unknown):CatalogFailureEvidence|undefined {
 if(!objectKey(error))return undefined;
 const previous=catalogFailures.get(error);if(!previous)return undefined;
 const merged=mergeCatalogReceipts(previous,[],error);
 return {diagnostic:{...previous.diagnostic},sourceReceipts:merged.sourceReceipts.map(row=>({...row})),sourceReceiptsLimited:merged.sourceReceiptsLimited};
}

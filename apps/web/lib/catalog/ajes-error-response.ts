import {types} from 'node:util';
import {AjesUnavailable} from './ajes-client';
import {AjesFilterUnavailable,AjesInputError,AjesCursorRefreshRequired} from './ajes-query';
import {CollectionDisabledError} from './collection-controls';
import {ajesPublicFailureReason,publicAjesReadReceipt} from './ajes-read-receipt';
const pipelineStages=['query_resolution','evidence_snapshot','source_selection','source_read','admission_conversion','pricing','evidence_check','projection'] as const;
const pipelineCategories=['object_storage_read_timeout','object_storage_unavailable','configuration_unavailable','currency_unavailable','cache_queue','unexpected'] as const;
export type AjesPipelineStage=typeof pipelineStages[number];
export type AjesPipelineFailureDiagnostic=Readonly<{version:1;kind:'japan-pipeline-failure-v1';stage:AjesPipelineStage;category:typeof pipelineCategories[number]}>;

/** Observers never participate in acceptance or replace the original failure. */
export function observeAjesPipeline<T>(observer:((value:T)=>unknown)|undefined,value:T):void{
 if(!observer)return;
 try{void Promise.resolve(observer(value)).catch(()=>{});}catch{}
}
function pipelineFailureCategory(error:unknown):AjesPipelineFailureDiagnostic['category']{
 try{
  if(!error||typeof error!=='object'||types.isProxy(error))return 'unexpected';
  const descriptor=Object.getOwnPropertyDescriptor(error,'message');
  const message=descriptor&&'value' in descriptor?descriptor.value:undefined;
  if(typeof message!=='string'||message.length>2048)return 'unexpected';
  // Match only local code prefixes. Private suffixes are never returned.
  if(/^(?:object_storage_(?:GET|HEAD)_unreachable:)?object_storage_(?:response_timeout|read_deadline)(?::path=|$)/.test(message))return 'object_storage_read_timeout';
  if(/^object_storage_(?:(?:GET|HEAD)_(?:unreachable|[45]\d\d)|(?:read|binary_read|metadata|head)_[45]\d\d)(?::|$)/.test(message))return 'object_storage_unavailable';
  if(['object_storage_not_configured','ajes_configuration_unavailable','encryption_unavailable'].includes(message))return 'configuration_unavailable';
  if(message==='ajes_currency_unavailable')return 'currency_unavailable';
  if(message==='detail_cache_queue_timeout'||message==='detail_cache_queue_full')return 'cache_queue';
 }catch{}
 return 'unexpected';
}
export function createAjesPipelineFailureDiagnostic(stage:AjesPipelineStage,error:unknown):AjesPipelineFailureDiagnostic{
 return Object.freeze({version:1,kind:'japan-pipeline-failure-v1',stage,category:pipelineFailureCategory(error)});
}
/** Validate own scalar data before projecting any optional public evidence. */
export function publicAjesPipelineFailureDiagnostic(value:unknown):AjesPipelineFailureDiagnostic|undefined{
 try{
  if(!value||typeof value!=='object'||types.isProxy(value))return;
  const prototype=Object.getPrototypeOf(value);
  if(prototype!==Object.prototype&&prototype!==null)return;
  const fields=['version','kind','stage','category'],keys=Reflect.ownKeys(value);
  if(keys.length!==fields.length||keys.some(key=>typeof key!=='string'||!fields.includes(key)))return;
  const data=Object.getOwnPropertyDescriptors(value);
  if(fields.some(key=>!data[key]?.enumerable||!('value' in data[key])))return;
  const {version,kind,stage,category}=Object.fromEntries(fields.map(key=>[key,data[key].value]));
  if(version!==1||kind!=='japan-pipeline-failure-v1'||!pipelineStages.includes(stage)||!pipelineCategories.includes(category))return;
  const diagnostic=Object.freeze({version:1 as const,kind:'japan-pipeline-failure-v1' as const,stage,category});
  return Buffer.byteLength(JSON.stringify(diagnostic),'utf8')<=256?diagnostic:undefined;
 }catch{return;}
}
/** Fixed public codes only; never echo provider messages, credentials, SQL or IPs. */
export function ajesErrorResponse(error:unknown,pipelineFailure?:unknown){
 if(error instanceof AjesCursorRefreshRequired){
  const pipelineFailureDiagnostic=publicAjesPipelineFailureDiagnostic(pipelineFailure);
  return {status:409,body:{ok:false,error:'japan_cursor_refresh_required',...(pipelineFailureDiagnostic?{pipelineFailureDiagnostic}:{})}};
 }
 const invalid=error instanceof AjesInputError||error instanceof AjesFilterUnavailable;
 const reason=error instanceof CollectionDisabledError?'source_disabled':error instanceof AjesUnavailable?ajesPublicFailureReason(error.reason):'operation_failed';
 const sourceReceipt=error instanceof AjesUnavailable?publicAjesReadReceipt((error as any).sourceReceipt):undefined;
 const pipelineFailureDiagnostic=invalid?undefined:publicAjesPipelineFailureDiagnostic(pipelineFailure);
 return {status:invalid?400:503,body:{ok:false,error:error instanceof AjesFilterUnavailable?'japan_filters_unavailable':invalid?'invalid_japan_query':'japan_search_unavailable',...(!invalid?{reason}:{}),...(sourceReceipt?{sourceReceipt}:{}),...(pipelineFailureDiagnostic?{pipelineFailureDiagnostic}:{})}};
}

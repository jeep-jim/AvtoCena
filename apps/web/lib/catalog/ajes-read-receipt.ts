import {randomUUID} from 'node:crypto';
import {types} from 'node:util';
import {ajesChassisFailureCodes,type AjesChassisFailure} from './ajes-chassis-protocol';

const reasons=new Set(['client_ip_missing','visitor_restricted','not_configured','request_failed','request_timeout','connect_timeout','quota_exhausted','quota_busy','quota_invalid','invalid_response','empty_response','response_too_large','identity_mismatch','query_too_large','directory_unavailable','directory_too_large','directory_page_repeated','local_busy','market_not_supported']);
/** Only a fixed application code or an HTTP status may cross the public boundary. */
export function ajesPublicFailureReason(value:unknown):string {
 return typeof value==='string'&&(reasons.has(value)||/^http_[45]\d\d$/.test(value))?value:'operation_failed';
}
type Stage='query'|'access'|'storage'|'supplier'|'empty_verification'|'cooldown'|'queue';
type Kind='list'|'detail'|'count'|'models'|'makes'|'colors'|'census'|'chassis';
type Query={queryHash:string;table:'stats'|'main';kind:Kind;page:number;pageSize:number};
const httpBodyStops=['complete','byte_limit','read_limit','time_limit','deadline','read_error','no_body'] as const;
const httpBodyFlags=['gzip','sqlSyntax','unknownColumn','unsupportedQuery','accessRefusal','credentialError','shortBotOrBan'] as const;
export type AjesHttpFailure=Readonly<{httpStatus:number;responseValidation:Readonly<{
 version:1;phase:'http_status';code:'non_success_status';httpBody:Readonly<{
  inspectedBytes:number;truncated:boolean;stop:typeof httpBodyStops[number];
  gzip:boolean;sqlSyntax:boolean;unknownColumn:boolean;unsupportedQuery:boolean;accessRefusal:boolean;credentialError:boolean;shortBotOrBan:boolean;
 }>;
}>}>;
function ownData(value:unknown,keys:readonly string[],exact=true):Record<string,unknown>|undefined {
 if(!value||typeof value!=='object'||types.isProxy(value))return;
 try{
  const prototype=Object.getPrototypeOf(value);
  if(prototype!==Object.prototype&&prototype!==null)return;
  const fields=Object.getOwnPropertyDescriptors(value);
  if(exact&&(Reflect.ownKeys(fields).length!==keys.length||Reflect.ownKeys(fields).some(key=>typeof key!=='string'||!keys.includes(key))))return;
  const result:Record<string,unknown>={};
  for(const key of keys){
   const field=fields[key];
   if(!field){if(exact)return;continue;}
   if(!field.enumerable||!Object.hasOwn(field,'value'))return;
   result[key]=field.value;
  }
  return result;
 }catch{return;}
}
/** Only finite facts from the HTTP response already inspected by this read.
 * Literal markers do not prove a supplier cause. No raw text crosses here. */
export function publicAjesHttpFailure(value:unknown):AjesHttpFailure|undefined {
 const failure=ownData(value,['httpStatus','responseValidation']);
 if(!failure||!Number.isSafeInteger(failure.httpStatus)||Number(failure.httpStatus)<400||Number(failure.httpStatus)>599)return;
 const validation=ownData(failure.responseValidation,['version','phase','code','httpBody']);
 if(!validation||validation.version!==1||validation.phase!=='http_status'||validation.code!=='non_success_status')return;
 const body=ownData(validation.httpBody,['inspectedBytes','truncated','stop',...httpBodyFlags]);
 if(!body||!Number.isSafeInteger(body.inspectedBytes)||Number(body.inspectedBytes)<0||Number(body.inspectedBytes)>4096
  ||typeof body.stop!=='string'||!(httpBodyStops as readonly string[]).includes(body.stop)
  ||typeof body.truncated!=='boolean'||body.truncated!==!['complete','no_body'].includes(body.stop)
  ||httpBodyFlags.some(key=>typeof body[key]!=='boolean'))return;
 if(body.stop==='byte_limit'&&body.inspectedBytes!==4096||body.stop==='no_body'&&body.inspectedBytes!==0)return;
 if(body.inspectedBytes===0&&httpBodyFlags.some(key=>body[key]))return;
 if(body.gzip&&(Number(body.inspectedBytes)<2||httpBodyFlags.some(key=>key!=='gzip'&&body[key])))return;
 if(body.shortBotOrBan&&(body.stop!=='complete'||Number(body.inspectedBytes)>256||!body.accessRefusal))return;
 const result:AjesHttpFailure=Object.freeze({httpStatus:failure.httpStatus as number,responseValidation:Object.freeze({
  version:1,phase:'http_status',code:'non_success_status',httpBody:Object.freeze({
   inspectedBytes:body.inspectedBytes as number,truncated:body.truncated as boolean,stop:body.stop as typeof httpBodyStops[number],
   gzip:body.gzip as boolean,sqlSyntax:body.sqlSyntax as boolean,unknownColumn:body.unknownColumn as boolean,unsupportedQuery:body.unsupportedQuery as boolean,
   accessRefusal:body.accessRefusal as boolean,credentialError:body.credentialError as boolean,shortBotOrBan:body.shortBotOrBan as boolean,
  }),
 })});
 return Buffer.byteLength(JSON.stringify(result),'utf8')<=512?result:undefined;
}
function boundHttpFailure(value:unknown,supplierAttempted:unknown,reason:unknown):AjesHttpFailure|undefined {
 if(supplierAttempted!==true)return;
 const failure=publicAjesHttpFailure(value);
 return failure&&reason===(failure.httpStatus===414?'query_too_large':`http_${failure.httpStatus}`)?failure:undefined;
}
/** A finite parser category and prefix length, never a supplier value or hash. */
export function publicAjesChassisFailure(value:unknown):AjesChassisFailure|undefined {
 const r=ownData(value,['version','code','rawRows','processedRows']);
 if(!r||r.version!==1||typeof r.code!=='string'||!(ajesChassisFailureCodes as readonly string[]).includes(r.code)
  ||!Number.isSafeInteger(r.rawRows)||Number(r.rawRows)<1||Number(r.rawRows)>500
  ||!Number.isSafeInteger(r.processedRows)||Number(r.processedRows)<0||Number(r.processedRows)>=Number(r.rawRows)
  ||r.code==='group_repeated'&&r.processedRows===0)return;
 return Object.freeze({version:1,code:r.code as AjesChassisFailure['code'],rawRows:r.rawRows as number,processedRows:r.processedRows as number});
}
function boundChassisFailure(value:unknown,scope:{table:unknown;kind:unknown;pageSize:unknown;stage:unknown;supplierAttempted:unknown;reason?:unknown;outcome:unknown}):AjesChassisFailure|undefined {
 if(scope.table!=='stats'||scope.kind!=='chassis'||scope.pageSize!==500||scope.supplierAttempted!==true
  ||scope.stage!=='supplier'||scope.reason!=='invalid_response'||scope.outcome!=='unavailable')return;
 return publicAjesChassisFailure(value);
}
export type AjesReadTrace={requestId:string;startedAt:string;stage:Stage;supplierAttempted:boolean;reason?:string;query?:Query;httpFailure?:AjesHttpFailure;chassisFailure?:AjesChassisFailure};
export type AjesReadReceipt=Query&{
 version:1;requestId:string;startedAt:string;finishedAt:string;stage:Stage;supplierAttempted:boolean;
 outcome:'fresh'|'stale'|'partial'|'unavailable';reason?:string;observedAt?:string;httpFailure?:AjesHttpFailure;chassisFailure?:AjesChassisFailure;
};
export function startAjesReadTrace():AjesReadTrace {
 return {requestId:randomUUID(),startedAt:new Date().toISOString(),stage:'query',supplierAttempted:false};
}
/** Receipts describe this read, outside the source caches and their original
 * observation dates. No supplier text, query, address or body is copied. */
export function finishAjesReadReceipt(trace:AjesReadTrace,value?:any):AjesReadReceipt|undefined {
 if(!trace.query)return undefined;
 const httpFailure=boundHttpFailure(trace.httpFailure,trace.supplierAttempted,trace.reason);
 const outcome=value===undefined?'unavailable':value.stale?'stale':value.partial?'partial':'fresh';
 const chassisFailure=boundChassisFailure(trace.chassisFailure,{...trace.query,stage:trace.stage,supplierAttempted:trace.supplierAttempted,reason:trace.reason,outcome});
 return {version:1,...trace.query,requestId:trace.requestId,startedAt:trace.startedAt,finishedAt:new Date().toISOString(),
  stage:trace.stage,supplierAttempted:trace.supplierAttempted,
  outcome,
  ...(trace.reason?{reason:ajesPublicFailureReason(trace.reason)}:{}),
  ...(typeof value?.observedAt==='string'&&isoDate(value.observedAt)?{observedAt:value.observedAt}:{}),...(httpFailure?{httpFailure}:{}),...(chassisFailure?{chassisFailure}:{})};
}
const isoDate=(value:unknown)=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)&&Number.isFinite(Date.parse(value));
/** Error objects can come from other layers; project a validated finite shape. */
export function publicAjesReadReceipt(value:unknown):AjesReadReceipt|undefined {
 const r=ownData(value,['version','requestId','queryHash','table','kind','page','pageSize','startedAt','finishedAt','stage','supplierAttempted','outcome','reason','observedAt'],false) as AjesReadReceipt|undefined;
 if(!r||r.version!==1||typeof r.requestId!=='string'||!/^[a-f0-9-]{36}$/.test(r.requestId)||typeof r.queryHash!=='string'||!/^[a-f0-9]{64}$/.test(r.queryHash)
  ||!['stats','main'].includes(r.table)||!['list','detail','count','models','makes','colors','census','chassis'].includes(r.kind)
  ||r.kind==='chassis'&&(r.table!=='stats'||r.pageSize!==500)
  ||!Number.isSafeInteger(r.page)||r.page<1||r.page>1000000||!Number.isSafeInteger(r.pageSize)||r.pageSize<1||r.pageSize>500
  ||!isoDate(r.startedAt)||!isoDate(r.finishedAt)||!['query','access','storage','supplier','empty_verification','cooldown','queue'].includes(r.stage)
  ||typeof r.supplierAttempted!=='boolean'||!['fresh','stale','partial','unavailable'].includes(r.outcome))return undefined;
 // Invalid optional evidence cannot erase the existing valid read receipt.
 const field=Object.getOwnPropertyDescriptor(value,'httpFailure');
 const httpFailure=field?.enumerable&&Object.hasOwn(field,'value')?boundHttpFailure(field.value,r.supplierAttempted,r.reason):undefined;
 const chassisField=Object.getOwnPropertyDescriptor(value,'chassisFailure');
 const chassisFailure=chassisField?.enumerable&&Object.hasOwn(chassisField,'value')?boundChassisFailure(chassisField.value,r):undefined;
 return {version:1,requestId:r.requestId,queryHash:r.queryHash,table:r.table,kind:r.kind,page:r.page,pageSize:r.pageSize,
  startedAt:r.startedAt,finishedAt:r.finishedAt,stage:r.stage,supplierAttempted:r.supplierAttempted,outcome:r.outcome,
  ...(r.reason?{reason:ajesPublicFailureReason(r.reason)}:{}),...(isoDate(r.observedAt)?{observedAt:r.observedAt}:{}),...(httpFailure?{httpFailure}:{}),...(chassisFailure?{chassisFailure}:{})};
}

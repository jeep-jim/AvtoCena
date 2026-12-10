import {createHash} from 'node:crypto';
export const FAILURE_SLOTS=Object.freeze(['latest_stats','stats_count'] as const);
export type FailureSlot=typeof FAILURE_SLOTS[number];
const kinds=new Set(['list','detail','count','models','makes','colors','census','chassis']);
const outcomes=new Set(['visitor_restricted','client_ip_missing','not_configured','request_failed','request_timeout',
 'connect_timeout','invalid_response','empty_response','response_too_large','identity_mismatch','query_too_large',
 'quota_exhausted','quota_busy','local_busy','source_disabled','market_not_supported','operation_failed']);
export const hash=(value:string|Uint8Array)=>createHash('sha256').update(value).digest('hex');
const integer=(value:unknown,min:number,max:number)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=min&&value<=max;
const plain=(value:any)=>value&&typeof value==='object'&&!Array.isArray(value)
 &&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const stamp=(value:unknown)=>{
 if(typeof value!=='string'||value.length>40||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value))return null;
 const n=Date.parse(value),canonical=value.includes('.')?value.replace(/\.(\d{1,3})Z$/,(_,digits:string)=>'.'+digits.padEnd(3,'0')+'Z'):value.replace(/Z$/,'.000Z');
 return Number.isFinite(n)&&new Date(n).toISOString()===canonical?canonical:null;
};
export function emptyFailureProjection(slot:FailureSlot,checkedAt:string,details:{readError:string|null;readStatus:number|null;readBytes:number;recordSha256:string|null;present:boolean|null}) {
 return {slot,checkedAt,...details,schemaValid:false,kind:null as string|null,page:null as number|null,pageSize:null as number|null,
  outcome:null as string|null,startedAt:null as string|null,finishedAt:null as string|null,httpStatus:null as number|null,
  providerCode:null as string|null,sqlBytes:null as number|null,sqlSha256:null as string|null,
  ageMs:null as number|null,ttlMs:null as number|null,expiresAt:null as string|null,active:null as boolean|null};
}
/** Public projection of two private saved objects. No IP, endpoint, SQL or
 * provider body escapes. TTL is observed, never changed or used to send work. */
export function projectSavedFailure(slot:FailureSlot,value:unknown,body:Uint8Array,checkedAt:string){
 if(!FAILURE_SLOTS.includes(slot)||body.byteLength>65536||stamp(checkedAt)!==checkedAt)throw Error('saved_failure_projection_input');
 const result=emptyFailureProjection(slot,checkedAt,{readError:null,readStatus:200,readBytes:body.byteLength,recordSha256:hash(body),present:true});
 if(!plain(value)||Object.values(Object.getOwnPropertyDescriptors(value)).some(field=>!Object.hasOwn(field,'value')))return result;
 const row=value as Record<string,unknown>;
 result.kind=typeof row.kind==='string'&&kinds.has(row.kind)?row.kind:null;
 result.page=integer(row.page,1,1000000)?row.page as number:null;
 result.pageSize=integer(row.pageSize,1,500)?row.pageSize as number:null;
 result.startedAt=stamp(row.startedAt);result.finishedAt=stamp(row.finishedAt);
 result.httpStatus=integer(row.httpStatus,100,599)?row.httpStatus as number:null;
 result.providerCode=typeof row.providerCode==='string'&&/^(?:bot|ban)\d{0,12}$/.test(row.providerCode)?row.providerCode:null;
 result.outcome=typeof row.outcome==='string'&&(outcomes.has(row.outcome)||/^http_[1-5]\d\d$/.test(row.outcome))?row.outcome:'other';
 if(typeof row.sql==='string'&&Buffer.byteLength(row.sql)<=65536){result.sqlBytes=Buffer.byteLength(row.sql);result.sqlSha256=hash(row.sql);}
 result.schemaValid=row.table==='stats'&&result.kind!==null&&(slot!=='stats_count'||row.kind==='count')
  &&result.page!==null&&result.pageSize!==null&&result.startedAt!==null&&result.finishedAt!==null
  &&Date.parse(result.finishedAt)>=Date.parse(result.startedAt)&&typeof row.outcome==='string'&&row.outcome.length<=128
  &&(row.httpStatus===null||result.httpStatus!==null)&&result.sqlSha256!==null;
 // Match the retained guard's 5-minute visitor refusal / 30-second other
 // policy only when its timestamp/table inputs are representable and valid.
 if(row.table==='stats'&&result.finishedAt){
  const at=Date.parse(checkedAt),finished=Date.parse(result.finishedAt),age=at-finished;
  const ttl=row.outcome==='visitor_restricted'?300000:30000,expires=finished+ttl;
  if(Number.isSafeInteger(age)&&Number.isFinite(new Date(expires).getTime())){
   result.ageMs=age;result.ttlMs=ttl;result.expiresAt=new Date(expires).toISOString();
   result.active=age>=0?age<ttl:null;
  }
 }
 return result;
}

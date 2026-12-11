import {createHash} from 'node:crypto';
import {inspectAjesHttpFailureResponse} from '../../native/apps/web/lib/catalog/ajes-request-diagnostic';

// Same finite object categories as the previous reviewed atomic observer.
// Literal wording is a clue, not proof of a supplier cause; no text is returned.
function classifyProviderObject(value:object){
 const knownKeys={error:false,message:false,code:false},categories=new Set<string>();let ambiguous=false;
 const patterns:[string,RegExp][]=[
  ['sql_invalid',/^unknown field$/],
  ['query_missing',/\b(?:(?:no|missing|empty) (?:sql(?: query)?|query)(?: parameter)?|(?:sql(?: query)?|query)(?: parameter)? (?:is )?(?:missing|empty|required|not (?:set|specified|provided|found)))\b/],
  ['sql_invalid',/\b(?:invalid (?:sql(?: query)?|query)|(?:sql(?: query)?|query) (?:is )?(?:invalid|malformed|not allowed)|(?:sql|mysql) syntax|syntax error|unknown column|unknown table)\b/],
  ['sql_or_access',/\bsql(?: query)? (?:is )?not\s*correct\b[^\r\n]{0,100}\bno\s*access\b/],
  ['auth',/\b(?:authentication (?:failed|required)|unauthori[sz]ed|(?:invalid|incorrect|missing) (?:api (?:key|code)|password)|(?:api (?:key|code)|password) (?:is )?(?:invalid|incorrect|missing)|access denied)\b/],
  ['quota',/\b(?:quota (?:exceeded|exhausted)|(?:request|rate|daily|hourly) limit (?:exceeded|reached)|too many requests)\b/],
  ['visitor',/\b(?:(?:visitor|client|ip)(?: address)? (?:is )?(?:blocked|banned|restricted|denied)|(?:blocked|banned|restricted) (?:visitor|client|ip)|bot\d*|ban\d*)\b/],
  ['method_unsupported',/\b(?:(?:http )?method (?:is )?(?:not allowed|unsupported|not supported)|(?:post|get) (?:is )?(?:not allowed|unsupported|not supported)|(?:only get|get only))\b/],
  ['internal',/\b(?:internal (?:server )?error|service unavailable|database (?:connection )?(?:failed|unavailable)|server error)\b/],
 ];
 for(const key of ['error','message','code'] as const){
  const aliases=[key,key[0].toUpperCase()+key.slice(1),key.toUpperCase()].filter(alias=>Object.hasOwn(value,alias));
  knownKeys[key]=aliases.length>0;if(aliases.length>1){ambiguous=true;continue;}
  if(!aliases.length)continue;const item=(value as Record<string,unknown>)[aliases[0]];
  if(typeof item==='string'){
   if(Buffer.byteLength(item)>512){ambiguous=true;continue;}
   const text=item.trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ');
   for(const [category,pattern]of patterns)if(pattern.test(text))categories.add(category);
  }else if(item!==null&&typeof item!=='boolean'&&!(typeof item==='number'&&Number.isSafeInteger(item)))ambiguous=true;
 }
 return {knownKeys,category:!ambiguous&&categories.size===1?[...categories][0]:'unclassified'};
}

/** Inspect only the bounded response already received. The native prefix
 * inspector supplies its existing 4 KiB/200 ms literal-marker flags. We expose
 * those flags without its HTTP-failure phase: this also describes HTTP 200
 * error objects, without pretending that their actual HTTP status was a failure. */
export async function diagnoseGroupedProviderBody(decoded:Buffer,httpStatus:number,signal:AbortSignal){
 if(decoded.length>512*1024||!Number.isSafeInteger(httpStatus)||httpStatus<100||httpStatus>599)throw Error('group_observation_scope_refused');
 let value:unknown,rootKind:string|null=null,classification='non_json',rowCount:number|null=null,objectError:ReturnType<typeof classifyProviderObject>|null=null;
 try{
  value=JSON.parse(decoded.toString('utf8'));rootKind=Array.isArray(value)?'array':value===null?'null':typeof value;
  if(Array.isArray(value)){rowCount=value.length;classification=value.length?'array':'empty_array';}
  else if(value!==null&&typeof value==='object'){classification='object';objectError=classifyProviderObject(value);}
  else classification='scalar';
 }catch{}
 const markerResult=await inspectAjesHttpFailureResponse(new Response(decoded),signal,Date.now()+200);
 return {httpStatus,classification,rootKind,rowCount,decodedBytes:decoded.length,
  decodedSha256:createHash('sha256').update(decoded).digest('hex'),
  html:/^\s*(?:<!doctype\s+html\b|<html\b)/i.test(decoded.subarray(0,512).toString('utf8')),
  markers:markerResult.httpBody??null,objectError};
}

/** Fixed ordinary COUNT GET then POST. This is transport evidence, never an AWD total. */
import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {getJsonStorage} from '../data';
import {ajesPassword} from './ajes-settings';
import {assertCollectionEnabled,COLLECTION_CONTROLS_KEY} from './collection-controls';
import {reserveAjesRequest} from './ajes-quota';
import {ajesEndpoint} from './ajes-routing';
import {createAjesClient} from './ajes-client';
import {ajesQuery} from './ajes-query';
import {publicAjesReadReceipt} from './ajes-read-receipt';
import {sanitizeAjesResponseValidation} from './ajes-request-diagnostic';

export const TRANSPORT_RUNTIME='d507e2cf1b5821d47497023e79150a45ea57a8af';
const CONFIG='integrations/ajes/config.json',QUOTA='catalog/operations/ajes-quota-stats.json';
const INPUT=Object.freeze({table:'stats' as const,aggregate:'count' as const});
const ENDPOINT_IDS=new Map([['http://87.242.72.57/api/','aj_endpoint_1'],['http://78.46.90.228/api/','aj_endpoint_2']]);
const STORAGE_BODY_LIMIT=512*1024,PROVIDER_BODY_LIMIT=2*1024*1024,STORAGE_REQUEST_LIMIT=128;
const hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const need=(ok:unknown,reason='scope_refused')=>{if(!ok)throw Error('count_transport_'+reason);};
const nativeReasons=new Set(['client_ip_missing','not_configured','configuration_unavailable','quota_busy','quota_invalid','quota_exhausted',
 'visitor_restricted','invalid_response','connect_timeout','request_timeout','query_too_large','response_too_large','empty_response','request_failed']);
const localReasons=new Set(['already_attempted','peer','runtime_binding','scope_refused','query_binding','configuration_changed','get_unverified','post_unverified']);
const reasonOf=(error:any)=>{
 const local=typeof error?.message==='string'&&error.message.startsWith('count_transport_')?error.message.slice('count_transport_'.length):'';
 return error?.name==='CollectionDisabledError'?'source_disabled':nativeReasons.has(error?.reason)?error.reason:
  /^http_[1-5][0-9]{2}$/.test(error?.reason||'')?'provider_http':localReasons.has(local)?local:'operation_failed';
};
const emptyShape=()=>({classification:'unobserved',phase:null,code:null,rootKind:null,rowCount:null,wireBytes:null,decodedBytes:null});
const makeStep=(method:'GET'|'POST')=>({method,started:false,attempted:false,valid:false,reason:null as string|null,
 httpStatus:null as number|null,bodyBytesRead:0,bodyBytesExact:true,requestLineBytes:null as number|null,requestBodyBytes:0,
 ordinaryTotal:null as number|null,observedAt:null as string|null,responseShape:emptyShape() as any,objectError:null as any});
type PrivateIo={assertFilesystemSafe:()=>void;filesystemCounters:()=>{seedConfigReads:number;blockedFilesystemAttempts:number}};
let attempted=false;
export const transportQueryMetadata=()=>{const query=ajesQuery(INPUT);return {querySha256:hash(query.sql),queryBytes:Buffer.byteLength(query.sql),
 encodedSqlParameterBytes:Buffer.byteLength(new URLSearchParams({sql:query.sql}).toString())};};

/** Finite summaries of provider wording, never a claim that POST/SQL works.
 * Only three known fields are inspected; no raw string, code or unknown key
 * leaves this function. Nested/overlong/conflicting values stay unclassified. */
const classifyProviderObject=(value:object)=>{
 const knownKeys={error:false,message:false,code:false},categories=new Set<string>();let ambiguous=false;
 const patterns:[string,RegExp][]=[
  ['query_missing',/\b(?:(?:no|missing|empty) (?:sql(?: query)?|query)(?: parameter)?|(?:sql(?: query)?|query)(?: parameter)? (?:is )?(?:missing|empty|required|not (?:set|specified|provided|found)))\b/],
  ['sql_invalid',/\b(?:invalid (?:sql(?: query)?|query)|(?:sql(?: query)?|query) (?:is )?(?:invalid|malformed|not allowed)|(?:sql|mysql) syntax|syntax error|unknown column|unknown table)\b/],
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
};


export async function runFixedCount(peer:string,io:PrivateIo){
 const startedAt=new Date().toISOString(),steps=[makeStep('GET'),makeStep('POST')];
 const counters={providerRequests:0,providerGetRequests:0,providerPostRequests:0,storageGetRequests:0,storagePutRequests:0,
  storageResponseBytes:0,storageResponseBytesExact:true,usageReservationCalls:0,usageCasAttempts:0,usageCasConfirmed:0,
  blockedIoAttempts:0,seedConfigReads:0,blockedFilesystemAttempts:0};
 let endpointId:string|null=null,reason:string|null=null,boundEndpoint:string|null=null,passwordHash:string|null=null;
 let current:ReturnType<typeof makeStep>|null=null,releaseStorage:()=>void=()=>{};
 const originalFetch=globalThis.fetch;
 const query=ajesQuery(INPUT),metadata=transportQueryMetadata();
 const checkClean=()=>{io.assertFilesystemSafe();need(counters.blockedIoAttempts===0);};
 const refuseIo=()=>{counters.blockedIoAttempts++;throw Error('count_transport_scope_refused');};
 const boundedStorage=async(response:Response)=>{
  if(!response.body)return response;const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;
   if(size+value.byteLength>STORAGE_BODY_LIMIT){counters.storageResponseBytes+=STORAGE_BODY_LIMIT+1-size;
    counters.storageResponseBytesExact=false;await reader.cancel().catch(()=>{});refuseIo();}
   size+=value.byteLength;counters.storageResponseBytes+=value.byteLength;chunks.push(value);
  }}finally{reader.releaseLock();}
  return new Response(Buffer.concat(chunks,size),{status:response.status,statusText:response.statusText,headers:response.headers});
 };
 try{
  need(!attempted,'already_attempted');attempted=true;need(isIP(peer)>0,'peer');
  need(process.env.NODE_ENV==='production'&&process.env.AVTOCENA_RELEASE_SHA===TRANSPORT_RUNTIME
   &&process.env.JSON_STORAGE_DRIVER==='object','runtime_binding');checkClean();
  need(query.table==='stats'&&query.kind==='count'&&query.page===1&&query.pageSize===1&&!query.empty
   &&metadata.queryBytes>0&&metadata.encodedSqlParameterBytes<=6000,'query_binding');
  const storage=getJsonStorage();need(storage.driver==='object','runtime_binding');
  const endpoint=(process.env.YC_OBJECT_STORAGE_ENDPOINT||'https://storage.yandexcloud.net').replace(/\/+$/,'');
  const bucket=process.env.YC_OBJECT_STORAGE_BUCKET||'',prefix=(process.env.YC_OBJECT_STORAGE_PREFIX||'').replace(/^\/+|\/+$/g,'');
  need(endpoint==='https://s3.regru.cloud'&&/^[A-Za-z0-9][A-Za-z0-9.-]{1,127}$/.test(bucket));
  const keyUrl=(key:string)=>endpoint+'/'+bucket+'/'+[prefix,key].filter(Boolean).join('/').split('/').map(encodeURIComponent).join('/');
  const allowedKeys=new Set([COLLECTION_CONTROLS_KEY,CONFIG,QUOTA]),allowedUrls=new Map([...allowedKeys].map(key=>[keyUrl(key),key]));
  globalThis.fetch=async(value,options)=>{
   checkClean();const url=value instanceof URL?value.href:typeof value==='string'?value:'';
   const key=allowedUrls.get(url),method=options?.method||'GET';
   if(!key||!['GET','PUT'].includes(method)||method==='PUT'&&key!==QUOTA
    ||counters.storageGetRequests+counters.storagePutRequests>=STORAGE_REQUEST_LIMIT)refuseIo();
   if(method==='PUT'){const headers=new Headers(options?.headers);
    if(!headers.has('if-match')&&headers.get('if-none-match')!=='*')refuseIo();counters.storagePutRequests++;
   }else counters.storageGetRequests++;
   return boundedStorage(await originalFetch(value,{...options,redirect:'error'}));
  };
  const originalRead=storage.readJsonWithMeta.bind(storage),originalWrite=storage.writeJson.bind(storage),saved=new Map<string,unknown>();
  const replace=(name:string,value:unknown)=>{saved.set(name,(storage as any)[name]);(storage as any)[name]=value;};
  replace('readJsonWithMeta',async(key:string,...args:any[])=>{checkClean();if(!allowedKeys.has(key))refuseIo();return (originalRead as any)(key,...args);});
  replace('writeJson',async(key:string,value:unknown,condition:any)=>{
   checkClean();if(key!==QUOTA||!condition||!(typeof condition.ifMatch==='string'||condition.ifNoneMatch==='*'))refuseIo();
   counters.usageCasAttempts++;need(counters.usageCasAttempts<=8*counters.usageReservationCalls);
   await originalWrite(key,value,condition);counters.usageCasConfirmed++;
  });
  for(const name of ['deleteJson','exists','putBinary','getBinary','getBinaryBounded','createBinaryDownloadUrl','binaryExists','deleteBinary',
   'listObjects','listBucketObjects','listObjectVersions','listMultipartUploads','deleteObjects','deletePrefix','readObjectMetadata','head'])replace(name,refuseIo);
  releaseStorage=()=>{for(const [name,value]of saved)(storage as any)[name]=value;};
  await assertCollectionEnabled('ajes_japan_feed');checkClean();
  for(const [index,step]of steps.entries()){
   // A second fresh client is constructed only after a valid fresh GET. A GET
   // refusal never reaches this point, so its failure state is not bypassed.
   need(index===0||steps[0].valid&&steps[0].attempted&&counters.providerRequests===1,'get_unverified');
   current=step;step.started=true;
   const client=createAjesClient({
    observeCountTransportObject:value=>{step.objectError=classifyProviderObject(value);},
    saveRequestFailure:async(value:any)=>{
     const v=sanitizeAjesResponseValidation(value?.responseValidation);if(!v)return;
     const classification=v.phase==='decode'?(v.code==='json_invalid'?'non_json':'compressed_invalid'):
      v.phase==='http_status'?'http_failure':v.rootKind==='array'?(v.rowCount===0?'empty_array':'array'):
      v.rootKind==='object'?'object':v.rootKind?'scalar':'unobserved';
     step.responseShape={classification,phase:v.phase,code:v.code,rootKind:v.rootKind??null,rowCount:v.rowCount??null,
      wireBytes:v.wireBytes??null,decodedBytes:v.decodedBytes??null};
    },
    assertEnabled:async()=>{checkClean();await assertCollectionEnabled('ajes_japan_feed');checkClean();},
    password:async()=>{checkClean();const value=await ajesPassword();checkClean();
     if(value){const next=hash(value);need(passwordHash===null||passwordHash===next,'configuration_changed');passwordHash=next;}return value;},
    reserve:async(table,kind)=>{checkClean();need(table==='stats'&&kind==='count'&&counters.usageReservationCalls===index);
     counters.usageReservationCalls++;await reserveAjesRequest(getJsonStorage(),table);},
    endpoint:(ip:string)=>{checkClean();need(ip===peer);const routed=ajesEndpoint(ip);
     need(ENDPOINT_IDS.has(routed)&&(boundEndpoint===null||boundEndpoint===routed));boundEndpoint=routed;return routed;},
    fetcher:(async(value:any,options:any)=>{
     checkClean();const url=new URL(value instanceof URL?value.href:String(value));
     need(counters.providerRequests===index&&!step.attempted&&boundEndpoint===url.origin+url.pathname
      &&JSON.stringify([...url.searchParams.keys()])===JSON.stringify(['ip','json','code','sql'])
      &&url.searchParams.get('ip')===peer&&url.searchParams.get('json')===''&&Boolean(url.searchParams.get('code'))
      &&url.username===''&&url.password===''&&url.hash===''&&url.searchParams.get('sql')===query.sql
      &&hash(url.searchParams.get('code')||'')===passwordHash
      &&options?.redirect==='error'&&options?.cache==='no-store'&&options?.signal
      &&(options.method===undefined||options.method==='GET')&&options.body===undefined&&[...new Headers(options.headers).keys()].length===0);
     let target=url,request=options;
     if(step.method==='POST'){
      need(index===1&&steps[0].valid&&steps[0].attempted,'get_unverified');
      const body=new URLSearchParams({sql:query.sql}).toString();target=new URL(url);target.searchParams.delete('sql');
      need(JSON.stringify([...target.searchParams.keys()])===JSON.stringify(['ip','json','code'])
       &&JSON.stringify([...new URLSearchParams(body).keys()])===JSON.stringify(['sql'])
       &&new URLSearchParams(body).get('sql')===query.sql&&Buffer.byteLength(body)<=6000);
      request={...options,method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body};
      step.requestBodyBytes=Buffer.byteLength(body);
     }
     endpointId=ENDPOINT_IDS.get(boundEndpoint||'')||null;need(endpointId!==null);
     step.requestLineBytes=Buffer.byteLength(step.method+' '+target.pathname+target.search+' HTTP/1.1\r\n');
     step.attempted=true;counters.providerRequests++;
     if(step.method==='GET')counters.providerGetRequests++;else counters.providerPostRequests++;
     const response=await originalFetch(target,request);step.httpStatus=response.status;if(!response.body)return response;
     const reader=response.body.getReader();const body=new ReadableStream({async pull(controller){
      try{const {done,value:chunk}=await reader.read();if(done){reader.releaseLock();controller.close();return;}
       const total=step.bodyBytesRead+chunk.byteLength;
       if(total>PROVIDER_BODY_LIMIT){step.bodyBytesRead=PROVIDER_BODY_LIMIT+1;step.bodyBytesExact=false;}else step.bodyBytesRead=total;
       controller.enqueue(chunk);
      }catch(error){controller.error(error);}
     },async cancel(){await reader.cancel().catch(()=>{});reader.releaseLock();}},{highWaterMark:0});
     return new Response(body,{status:response.status,statusText:response.statusText,headers:response.headers});
    }) as typeof fetch,
   });
   const result=await client.read(INPUT,peer);checkClean();const receipt=publicAjesReadReceipt(result?.sourceReceipt);
   const age=Date.now()-Date.parse(result?.observedAt||'');
   need(step.attempted&&result?.stale===false&&!result?.partial&&Array.isArray(result?.items)&&result.items.length===0
    &&result.received===1&&result.rejected===0&&result.page===1&&result.pageSize===1
    &&Number.isSafeInteger(result.total)&&result.total>=0&&Number.isFinite(age)&&age>=0&&age<60000
    &&receipt?.queryHash===metadata.querySha256&&receipt.table==='stats'&&receipt.kind==='count'
    &&receipt.page===1&&receipt.pageSize===1&&receipt.stage==='supplier'&&receipt.supplierAttempted===true
    &&receipt.outcome==='fresh'&&receipt.observedAt===result.observedAt,index===0?'get_unverified':'post_unverified');
   step.valid=true;step.ordinaryTotal=result.total;step.observedAt=result.observedAt;
   step.responseShape={classification:'array',phase:null,code:null,rootKind:'array',rowCount:1,wireBytes:step.bodyBytesRead,decodedBytes:null};
   current=null;
  }
 }catch(error){reason=counters.blockedIoAttempts>0?'scope_refused':reasonOf(error);if(current)current.reason=reason;
 }finally{
  globalThis.fetch=originalFetch;releaseStorage();
  try{Object.assign(counters,io.filesystemCounters());}catch{reason='scope_refused';}
  if(counters.blockedFilesystemAttempts>0)reason='scope_refused';
 }
 const completed=reason===null&&steps.every(step=>step.valid);
 return {version:1,kind:'japan-count-transport-runtime-v1',runtimeSha:TRANSPORT_RUNTIME,startedAt,finishedAt:new Date().toISOString(),
  completed,passed:completed,status:completed?'observed':'refused',reason,query:metadata,endpointId,steps,
  postTransportObserved:completed,ordinaryTotalsEqual:completed?steps[0].ordinaryTotal===steps[1].ordinaryTotal:null,
  awdCountEstablished:false,productionCapabilityActivated:false,sourceRowsExported:0,sourceCacheReads:0,sourceCacheWrites:0,
  otherStorageWrites:0,localFileWrites:0,sharedPersistentUsage:true,sharedInstalledProcessCooldown:false,sharedInstalledProcessQueue:false,counters};
}

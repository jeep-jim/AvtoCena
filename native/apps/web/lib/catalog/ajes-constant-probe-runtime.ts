/** Isolated diagnostic bundle only; never installed into the application. */
import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {getJsonStorage} from '../data';
import {ajesPassword} from './ajes-settings';
import {assertCollectionEnabled,COLLECTION_CONTROLS_KEY} from './collection-controls';
import {reserveAjesRequest} from './ajes-quota';
import {ajesEndpoint} from './ajes-routing';
import {createAjesClient} from './ajes-client';
import {AJES_CONSTANT_PROBE_SHA256,type AjesConstantProbeResult} from './ajes-constant-probe';

const RUNTIME='cddbf8b56612f71b4a18f55417adde16704109ad';
const CONFIG='integrations/ajes/config.json',QUOTA='catalog/operations/ajes-quota-stats.json';
const STORAGE_BODY_LIMIT=512*1024,PROVIDER_BODY_LIMIT=2*1024*1024,STORAGE_REQUEST_LIMIT=128;
const ENDPOINTS=new Set(['http://87.242.72.57/api/','http://78.46.90.228/api/']);
const REASONS=new Set(['client_ip_missing','not_configured','configuration_unavailable','quota_busy','quota_invalid',
 'quota_exhausted','visitor_restricted','invalid_response','connect_timeout','request_timeout','query_too_large',
 'response_too_large','empty_response','request_failed','constant_probe_already_attempted']);
const need=(ok:unknown,code='scope_refused')=>{if(!ok)throw Error('constant_probe_'+code);};
type PrivateIo={assertFilesystemSafe:()=>void;filesystemCounters:()=>{seedConfigReads:number;blockedFilesystemAttempts:number}};
let attempted=false;

export async function runFixedProbe(peer:string,io:PrivateIo){
 const startedAt=new Date().toISOString();
 const counters={providerRequests:0,storageGetRequests:0,storagePutRequests:0,storageResponseBytes:0,storageResponseBytesExact:true,
  usageReservationCalls:0,usageCasAttempts:0,usageCasConfirmed:0,providerBodyBytesRead:0,
  providerBodyBytesExact:true,providerHttpStatus:null as number|null,blockedIoAttempts:0,
  seedConfigReads:0,blockedFilesystemAttempts:0};
 let result:AjesConstantProbeResult|null=null,reason:string|null=null;
 const originalFetch=globalThis.fetch;
 let releaseStorage:()=>void=()=>{};
 const checkClean=()=>{io.assertFilesystemSafe();need(counters.blockedIoAttempts===0);};
 const scopeRefused=()=>{counters.blockedIoAttempts++;throw Error('constant_probe_scope_refused');};
 const boundedStorageResponse=async(response:Response)=>{
  if(!response.body)return response;
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
  try{
   while(true){const {done,value}=await reader.read();if(done)break;
    if(size+value.byteLength>STORAGE_BODY_LIMIT){
     counters.storageResponseBytes+=STORAGE_BODY_LIMIT+1-size;counters.storageResponseBytesExact=false;
     await reader.cancel().catch(()=>{});scopeRefused();
    }
    counters.storageResponseBytes+=value.byteLength;
    size+=value.byteLength;chunks.push(value);
   }
  }finally{reader.releaseLock();}
  return new Response(Buffer.concat(chunks,size),{status:response.status,statusText:response.statusText,headers:response.headers});
 };
 try{
  need(!attempted,'already_attempted');attempted=true;
  need(isIP(peer)>0,'peer');
  need(process.env.NODE_ENV==='production'&&process.env.AVTOCENA_RELEASE_SHA===RUNTIME
   &&process.env.JSON_STORAGE_DRIVER==='object','runtime_binding');
  checkClean();
  const storage=getJsonStorage();need(storage.driver==='object','runtime_binding');
  const endpoint=(process.env.YC_OBJECT_STORAGE_ENDPOINT||'https://storage.yandexcloud.net').replace(/\/+$/,'');
  const bucket=process.env.YC_OBJECT_STORAGE_BUCKET||'',prefix=(process.env.YC_OBJECT_STORAGE_PREFIX||'').replace(/^\/+|\/+$/g,'');
  need(endpoint==='https://s3.regru.cloud'&&/^[A-Za-z0-9][A-Za-z0-9.-]{1,127}$/.test(bucket),'configuration_unavailable');
  const allowed=new Map([COLLECTION_CONTROLS_KEY,CONFIG,QUOTA].map(key=>[
   endpoint+'/'+bucket+'/'+[prefix,key].filter(Boolean).join('/').split('/').map(encodeURIComponent).join('/'),key]));
  globalThis.fetch=async(input,options)=>{
   checkClean();const url=input instanceof URL?input.href:typeof input==='string'?input:'';
   const key=allowed.get(url),method=options?.method||'GET';
   if(!key||!['GET','PUT'].includes(method)||method==='PUT'&&key!==QUOTA
    ||counters.storageGetRequests+counters.storagePutRequests>=STORAGE_REQUEST_LIMIT)scopeRefused();
   if(method==='PUT'){
    const headers=new Headers(options?.headers);
    if(!headers.has('if-match')&&headers.get('if-none-match')!=='*')scopeRefused();
    counters.storagePutRequests++;
   }else counters.storageGetRequests++;
   // Preserve native signing/configuration and retries, while refusing redirects.
   return boundedStorageResponse(await originalFetch(input,{...options,redirect:'error'}));
  };
  const originalRead=storage.readJsonWithMeta.bind(storage),originalWrite=storage.writeJson.bind(storage);
  const saved=new Map<string,unknown>();
  const replace=(name:string,value:unknown)=>{saved.set(name,(storage as any)[name]);(storage as any)[name]=value;};
  replace('readJsonWithMeta',async(key:string,...args:any[])=>{
   checkClean();if(![COLLECTION_CONTROLS_KEY,CONFIG,QUOTA].includes(key))scopeRefused();
   return (originalRead as any)(key,...args);
  });
  replace('writeJson',async(key:string,value:unknown,condition:any)=>{
   checkClean();if(key!==QUOTA||!condition||!(typeof condition.ifMatch==='string'||condition.ifNoneMatch==='*'))scopeRefused();
   counters.usageCasAttempts++;need(counters.usageCasAttempts<=8);
   await originalWrite(key,value,condition);counters.usageCasConfirmed++;
  });
  for(const name of ['deleteJson','exists','putBinary','getBinary','getBinaryBounded','createBinaryDownloadUrl',
   'binaryExists','deleteBinary','listObjects','listBucketObjects','listObjectVersions','listMultipartUploads',
   'deleteObjects','deletePrefix','readObjectMetadata','head'])replace(name,scopeRefused);
  releaseStorage=()=>{for(const [name,value]of saved)(storage as any)[name]=value;};
  let routed:string|undefined;
  const client=createAjesClient({
   assertEnabled:async()=>{checkClean();await assertCollectionEnabled('ajes_japan_feed');checkClean();},
   password:async()=>{checkClean();const value=await ajesPassword();checkClean();return value;},
   // reserveAjesRequest's third parameter is a clock, never the client kind.
   reserve:async(table)=>{checkClean();need(table==='stats'&&counters.usageReservationCalls===0);
    counters.usageReservationCalls++;await reserveAjesRequest(getJsonStorage(),table);},
   endpoint:(ip)=>{checkClean();need(ip===peer);routed=ajesEndpoint(ip);need(ENDPOINTS.has(routed));return routed;},
   fetcher:async(input,options)=>{
    checkClean();const url=new URL(input instanceof URL?input.href:String(input));
    need(counters.providerRequests===0&&routed===url.origin+url.pathname
     &&JSON.stringify([...url.searchParams.keys()])===JSON.stringify(['ip','json','code','sql'])
     &&url.searchParams.get('ip')===peer&&url.searchParams.get('json')===''
     &&Boolean(url.searchParams.get('code'))&&url.username===''&&url.password===''&&url.hash===''
     &&createHash('sha256').update(url.searchParams.get('sql')||'').digest('hex')===AJES_CONSTANT_PROBE_SHA256
     &&options?.redirect==='error'&&options?.cache==='no-store'&&options?.signal);
    counters.providerRequests++;
    const response=await originalFetch(input,options);counters.providerHttpStatus=response.status;
    if(!response.body)return response;
    const reader=response.body.getReader();
    const body=new ReadableStream({async pull(controller){
     try{const {done,value}=await reader.read();if(done){reader.releaseLock();controller.close();return;}
      const total=counters.providerBodyBytesRead+value.byteLength;
      if(total>PROVIDER_BODY_LIMIT){counters.providerBodyBytesRead=PROVIDER_BODY_LIMIT+1;counters.providerBodyBytesExact=false;}
      else counters.providerBodyBytesRead=total;
      controller.enqueue(value);
     }catch(error){controller.error(error);}
    },async cancel(){await reader.cancel().catch(()=>{});reader.releaseLock();}},{highWaterMark:0});
    return new Response(body,{status:response.status,statusText:response.statusText,headers:response.headers});
   },
  });
  result=await client.readConstantCapabilityProbe(peer);checkClean();
 }catch(error:any){
  const value=typeof error?.reason==='string'?error.reason:'';
  reason=counters.blockedIoAttempts>0?'scope_refused':error?.name==='CollectionDisabledError'?'source_disabled':
   REASONS.has(value)?value:/^http_[1-5][0-9]{2}$/.test(value)?'provider_http':
   ['constant_probe_runtime_binding','constant_probe_configuration_unavailable','constant_probe_already_attempted',
    'constant_probe_peer','constant_probe_scope_refused'].includes(error?.message)?error.message.slice('constant_probe_'.length):'configuration_unavailable';
 }finally{
  globalThis.fetch=originalFetch;releaseStorage();
  try{Object.assign(counters,io.filesystemCounters());}catch{reason='scope_refused';result=null;}
  if(counters.blockedFilesystemAttempts>0){reason='scope_refused';result=null;}
 }
 return {version:1,kind:'japan-drive-constant-capability-runtime-v1',runtimeSha:RUNTIME,
  querySha256:AJES_CONSTANT_PROBE_SHA256,startedAt,finishedAt:new Date().toISOString(),
  completed:result!==null,passed:result?.passed===true,
  status:result?(result.passed?'verified':'unsupported'):'refused',reason:result?null:reason,
  checks:result?.checks??null,syntheticRows:3,physicalTableReferences:0,sourceRowsRead:0,
  sourceCacheReads:0,otherStorageWrites:0,localFileWrites:0,
  sharedPersistentUsage:true,sharedInstalledProcessCooldown:false,sharedInstalledProcessQueue:false,counters};
}

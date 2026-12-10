import {getJsonStorage} from '../native/apps/web/lib/data';
import {isIP} from 'node:net';
import {emptyFailureProjection,projectSavedFailure,hash} from './failure-projection';
import profile from './host-profile/profile.template.json';
type Bridge={assertClean:()=>void;counters:()=>Record<string,number>};
const reasonCodes=new Set(['already_attempted','profile_pending','peer','runtime_binding','configuration_unavailable','scope_refused','object_read_failed','filesystem_scope']);
const need=(condition:unknown,reason:string)=>{if(!condition)throw Error('saved_failure_'+reason);};
let started=false;
/** Runtime entry has two fixed reads. It imports no supplier, quota, catalog
 * calculation or source-cache client. Storage authentication stays native. */
export async function runSavedFailureObservation(peer:string,io:Bridge,originalFetch:typeof fetch){
 const startedAt=new Date().toISOString(),records:any[]=[];
 const counters={storageReads:0,wireBytes:0,acceptedBytes:0,blockedIoAttempts:0,providerRequests:0,quotaReservations:0,
  storageWrites:0,objectListings:0,...io.counters()};
 let reason:string|null=null,completed=false,restore=()=>{};
 try{
  need(!started,'already_attempted');started=true;
  need(profile.executionEnabled&&/^sha256:[a-f0-9]{64}$/.test(profile.acceptedImageId??'')&&/^[a-f0-9]{64}$/.test(profile.acceptedReceiptSha256??''),'profile_pending');
  need(isIP(peer)>0,'peer');
  need(process.env.NODE_ENV==='production'&&process.env.AVTOCENA_RELEASE_SHA===profile.nativeSha&&process.env.JSON_STORAGE_DRIVER==='object','runtime_binding');
  io.assertClean();
  const storage=getJsonStorage();need(storage.driver==='object','runtime_binding');
  const endpoint=(process.env.YC_OBJECT_STORAGE_ENDPOINT||'').replace(/\/+$/,''),bucket=process.env.YC_OBJECT_STORAGE_BUCKET||'',prefix=(process.env.YC_OBJECT_STORAGE_PREFIX||'').replace(/^\/+|\/+$/g,'');
  need(endpoint==='https://s3.regru.cloud'&&/^[A-Za-z0-9][A-Za-z0-9.-]{1,127}$/.test(bucket)&&prefix==='migration-staging/full-20261011','configuration_unavailable');
  const urls=new Map(profile.objects.map(item=>[endpoint+'/'+bucket+'/'+[prefix,item.key].filter(Boolean).join('/').split('/').map(encodeURIComponent).join('/'),item.key]));
  const keys=new Set(profile.objects.map(item=>item.key)),seen=new Set<string>(),readCounts=new Set<string>();
  const captures=new Map<string,{body:Buffer|null;status:number|null;bytes:number;error:string|null}>();
  const deny=()=>{counters.blockedIoAttempts++;throw Error('object_storage_response_limit');};
  const savedFetch=globalThis.fetch,saved=new Map<string,any>(),read=storage.readJsonWithMeta.bind(storage);
  const replace=(key:string,value:any)=>{saved.set(key,(storage as any)[key]);(storage as any)[key]=value;};
  restore=()=>{globalThis.fetch=savedFetch;for(const [key,value]of saved)(storage as any)[key]=value;};
  globalThis.fetch=async(input,options)=>{
   io.assertClean();const url=input instanceof URL?input.href:typeof input==='string'?input:'',key=urls.get(url);
   if(!key||(options?.method||'GET')!=='GET'||options?.body!=null||seen.has(key)||counters.storageReads>=2)deny();
   seen.add(key!);counters.storageReads++;
   const capture={body:null as Buffer|null,status:null as number|null,bytes:0,error:null as string|null};captures.set(key!,capture);
   const controller=new AbortController(),signal=options?.signal?AbortSignal.any([options.signal,controller.signal]):controller.signal;
   let reader:ReadableStreamDefaultReader<Uint8Array>|undefined,response:Response|undefined;
   const timer=setTimeout(()=>{controller.abort();void reader?.cancel().catch(()=>{});},5000);
   const aborted=new Promise<never>((_,reject)=>{const stop=()=>reject(Error('saved_failure_deadline'));if(signal.aborted)stop();else signal.addEventListener('abort',stop,{once:true});});
   try{
    response=await Promise.race([originalFetch(input,{...options,method:'GET',redirect:'error',cache:'no-store',signal}),aborted]);
    capture.status=response.status;
    if(response.redirected||response.url&&response.url!==url){capture.error='scope_refused';throw Error();}
    if(![200,404].includes(response.status)){capture.error='storage_status';throw Error();}
    const declared=response.headers.get('content-length');
    if(declared!==null&&(!/^\d{1,10}$/.test(declared)||Number(declared)>65536)){capture.error='response_too_large';void response.body?.cancel().catch(()=>{});throw Error();}
    const encoding=response.headers.get('content-encoding');if(encoding&&encoding!=='identity'){capture.error='response_encoding';void response.body?.cancel().catch(()=>{});throw Error();}
    reader=response.body?.getReader();const chunks:Uint8Array[]=[];
    if(reader)while(true){const value=await Promise.race([reader.read(),aborted]);if(value.done)break;
     capture.bytes+=value.value.byteLength;counters.wireBytes+=value.value.byteLength;
     if(capture.bytes>65536||counters.acceptedBytes+value.value.byteLength>131072){capture.error='response_too_large';await reader.cancel().catch(()=>{});throw Error();}
     counters.acceptedBytes+=value.value.byteLength;chunks.push(value.value);
    }
    if(declared!==null&&capture.bytes!==Number(declared)){capture.error='response_size';throw Error();}
    capture.body=Buffer.concat(chunks);return new Response(capture.body,{status:response.status,headers:response.headers});
   }catch{
    capture.error??=signal.aborted?'storage_timeout':'storage_transport';
    controller.abort();
    if(reader)void reader.cancel().catch(()=>{});else void response?.body?.cancel().catch(()=>{});
    // Native storage treats this exact exception as non-retryable. No second
    // object request is admitted, including on timeout or malformed responses.
    throw Error('object_storage_response_limit');
   }finally{clearTimeout(timer);reader?.releaseLock();}
  };
  replace('readJsonWithMeta',async(key:string,...args:any[])=>{
   io.assertClean();if(!keys.has(key)||readCounts.has(key)||args.length!==1||args[0]!==null)deny();readCounts.add(key);return (read as any)(key,...args);
  });
  for(const method of ['writeJson','deleteJson','exists','putBinary','getBinary','getBinaryBounded','createBinaryDownloadUrl','binaryExists','deleteBinary',
   'listObjects','listBucketObjects','listObjectVersions','listMultipartUploads','deleteObjects','deletePrefix','readObjectMetadata','head'])replace(method,deny);
  for(const object of profile.objects){
   try{
    const metadata=await storage.readJsonWithMeta<any>(object.key,null),capture=captures.get(object.key);
    need(capture&&capture.body!==null&&[200,404].includes(capture.status!),'scope_refused');
    const checkedAt=new Date().toISOString();
    if(metadata.found){
     need(capture.status===200,'scope_refused');
     records.push(projectSavedFailure(object.slot as any,metadata.value,capture.body!,checkedAt));
    }else{need(capture.status===404,'scope_refused');records.push(emptyFailureProjection(object.slot as any,checkedAt,{readError:null,readStatus:404,readBytes:capture.bytes,recordSha256:null,present:false}));}
   }catch{
    const capture=captures.get(object.key),error=counters.blockedIoAttempts?'scope_refused':capture?.error||'record_invalid';
    records.push(emptyFailureProjection(object.slot as any,new Date().toISOString(),{readError:error,readStatus:capture?.status??null,readBytes:capture?.bytes??0,recordSha256:capture?.body?hash(capture.body):null,present:null}));
   }
  }
  io.assertClean();need(counters.blockedIoAttempts===0,'scope_refused');
  need(records.length===2&&counters.storageReads===2&&records.every(record=>record.readError===null),'object_read_failed');completed=true;
 }catch(error){const code=error instanceof Error&&error.message.startsWith('saved_failure_')?error.message.slice(14):'';reason=reasonCodes.has(code)?code:'scope_refused';}
 finally{restore();Object.assign(counters,io.counters());}
 return {version:1,kind:'japan-saved-failure-runtime-v1',runtimeSha:profile.nativeSha,startedAt,finishedAt:new Date().toISOString(),
  completed,passed:completed,reason:completed?null:reason,records,counters,sourceRowsExported:0,rawSqlExported:false,
  peerExported:false,credentialValuesExported:0,failureMetadataMutation:false,ttlPolicyMutation:false,productionCapabilityActivated:false};
}

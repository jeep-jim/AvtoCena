/** Isolated owner COUNT; fixed selection, one aggregate, no source writes. */
import {constants,createHash,publicEncrypt} from 'node:crypto';
import {isIP} from 'node:net';
import {getJsonStorage} from '../data';
import {readCalculationIndex} from '../encyclopedia/calculation-index';
import {readCatalogEditorialFresh} from './editorial';
import {ajesPassword} from './ajes-settings';
import {assertCollectionEnabled,COLLECTION_CONTROLS_KEY} from './collection-controls';
import {reserveAjesRequest} from './ajes-quota';
import {ajesEndpoint} from './ajes-routing';
import {createAjesClient} from './ajes-client';
import {sanitizeAjesResponseValidation} from './ajes-request-diagnostic';
import {ajesQuery,ajesSourceCacheSql} from './ajes-query';
import {ajesQueryCacheLocation,readAjesQueryCache} from './ajes-query-cache';
import {ajesPowerEvidenceEpoch} from './ajes-filtered-page';
import {readAjesAtomicSourceFields} from './ajes-atomic-query';
import {prepareAjesAtomicDiagnosticPlan,completeAjesAtomicDiagnosticObservation} from './ajes-atomic-diagnostic-builder';
import type {AjesAtomicCountRow} from './ajes-atomic-count-proof';
import {ATOMIC_DIAGNOSTIC_RUNTIME as RUNTIME,ATOMIC_DIAGNOSTIC_INDEX as INDEX,
 ATOMIC_DIAGNOSTIC_POLICY,atomicDiagnosticPermission,type AtomicDiagnosticPolicy} from './ajes-atomic-diagnostic-policy';

const CONFIG='integrations/ajes/config.json',QUOTA='catalog/operations/ajes-quota-stats.json',EDITORIAL='catalog-editorial/current.json';
const STORAGE_BODY_LIMIT=512*1024,EDITORIAL_BODY_LIMIT=8*1024*1024,PROVIDER_BODY_LIMIT=2*1024*1024,STORAGE_REQUEST_LIMIT=128;
const ENDPOINTS=new Set(['http://87.242.72.57/api/','http://78.46.90.228/api/']);
const ENDPOINT_IDS=new Map([['http://87.242.72.57/api/','aj_endpoint_1'],['http://78.46.90.228/api/','aj_endpoint_2']]);
const params=Object.freeze({market:'japan',drive:'awd',city:'Новокузнецк'});
const input=Object.freeze({table:'stats' as const,drive:'awd'});
const requiredFields=['ID','YEAR','FINISH','STATUS','AUCTION_TYPE','MARKA_NAME','MODEL_NAME','GRADE','PRIV','KUZOV','BODY_TYPE','VEHICLE_CATEGORY'];
const reasonCodes=new Set(['client_ip_missing','not_configured','configuration_unavailable','quota_busy','quota_invalid','quota_exhausted',
 'visitor_restricted','invalid_response','connect_timeout','request_timeout','query_too_large','response_too_large','empty_response','request_failed']);
const need=(ok:unknown,code='scope_refused')=>{if(!ok)throw Error('atomic_count_'+code);};
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
// Fixed recipient, reviewed with this source. No caller or environment chooses
// a key, and no private key is present in the diagnostic or its artifact.
const ERROR_PUBLIC_KEY=`-----BEGIN PUBLIC KEY-----
MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAxsWWJA2I4ijHd9OdgUCl
x3MLt2TbFD5XrwfNh82SD55Txx8EaABaeQKv8wh74/JsLojEhAaAz8EDlvpt6JWb
mYLyStU5Hs1SxQ3it3ooLEZeK1rNyBg8q1gOFFvgu9TDu4h/YSfdOOtjCTf8auXV
NACEWSSpineXccUli2qdy6tpZufDhqyPn+F9HkJt0K6mfSGTS1koD2KYnIq9Mqeq
WKhJmrgaa6MdsqByZ68I4Q7efUc33IGby53pKkf7Gx2dN5TJFVsUk6oSMygMHP1o
Vg4M7XsSYDSspBi6GHWf2C0wlXuGpjd51Kau4gO9IRE3KKQmh8Zk+qTqdDAppCLf
MHubPez0GoEt9ytXPTMFMF1uc5qZnh2g6Gv7q/sMv8lnp8srAmbgZp2rYhfLw/OM
VsxNZWFaC/p6D/HuwH9nOQFTsLqwjevhGXmdNUBKzbteX+BGxVnoL5j1T5iSqHCL
/heO1nu0yWF5Gzkvd1eNcUeboWj999skJDHgh2A9o4MFAgMBAAE=
-----END PUBLIC KEY-----
`;
const ERROR_KEY_SHA256='7a8daa2a4f99976d60b9e0db31164f0852aa54e8edd1ca3922dbe3fb19544b9d';
type ErrorEnvelope={algorithm:'RSA-OAEP-SHA256';keySha256:string;ciphertext:string};
/** Read only a single known own string from the already decoded bounded object.
 * Encryption failure is diagnostic absence, never a different source outcome. */
const sealProviderError=(value:object,password:string|null,peer:string):ErrorEnvelope|null=>{
 let bytes:Buffer|undefined;
 try{
  if(!password||!peer||hash(ERROR_PUBLIC_KEY)!==ERROR_KEY_SHA256)return null;
  const aliases=['error','Error','ERROR'].filter(key=>Object.hasOwn(value,key));
  if(aliases.length!==1)return null;
  const descriptor=Object.getOwnPropertyDescriptor(value,aliases[0]);
  if(!descriptor||!Object.hasOwn(descriptor,'value')||typeof descriptor.value!=='string'
   ||Buffer.byteLength(descriptor.value)>256)return null;
  const tokens=new Set<string>();
  for(const secret of [password,peer]){
   const json=JSON.stringify(secret).slice(1,-1);
   const unicode=Array.from({length:secret.length},(_,index)=>'\\u'+secret.charCodeAt(index).toString(16).padStart(4,'0')).join('');
   for(const token of [secret,encodeURIComponent(secret),encodeURI(secret),new URLSearchParams({v:secret}).toString().slice(2),
    json,json.replace(/\//g,'\\/'),unicode,Buffer.from(secret).toString('base64'),Buffer.from(secret).toString('base64url')])
    if(token)tokens.add(token);
  }
  const escaped=(text:string)=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const patterns=[...tokens].sort((a,b)=>b.length-a.length).map(token=>
   [...token.matchAll(/%[0-9a-f]{2}|\\u[0-9a-f]{4}|[\s\S]/gi)].map(([part])=>
    /^(?:%[0-9a-f]{2}|\\u[0-9a-f]{4})$/i.test(part)
     ?escaped(part).replace(/[a-f]/gi,letter=>'['+letter.toLowerCase()+letter.toUpperCase()+']'):escaped(part)).join(''));
  const redacted=descriptor.value.replace(new RegExp(patterns.join('|'),'g'),'[redacted]');
  bytes=Buffer.from(redacted,'utf8');
  if(bytes.length>256)return null;
  const ciphertext=publicEncrypt({key:ERROR_PUBLIC_KEY,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},bytes);
  if(ciphertext.length!==384)return null;
  return {algorithm:'RSA-OAEP-SHA256',keySha256:ERROR_KEY_SHA256,ciphertext:ciphertext.toString('base64')};
 }catch{return null;}finally{bytes?.fill(0);}
};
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
const metadataFields=['requestedQueryHash','sourceQueryHash','queryHash','countQueryHash','predicateHash','constantsSha256',
 'evidenceEpoch','schemaHash','runtimeSha','indexDigest','editorialRevisionSha256','sourceReviewSha256','witnessQueryHash',
 'queryBytes','encodedSqlParameterBytes','countQueryBytes','countEncodedSqlParameterBytes','requestLineForApiPathConstant',
 'physicalTableReferences','statementCount','listingRowsReturned','schemaFieldCount','sourceSchemaGuardMode',
 'sourceBodyTypeMode','sourceVehicleCategoryMode','schemaCaseEvidence','schemaContractSha256','schemaNativeAdmissionObserved',
 'annualBodyKeys','annualMassKeys','annualPickupKeys','registryMakes'];
const projectMetadata=(value:any)=>{
 if(value===null)return null;
 need(value&&typeof value==='object'&&!Array.isArray(value),'compiler_failed');
 const projected:any={};
 for(const key of metadataFields){const item=value[key];
  if(key==='runtimeSha')need(item===RUNTIME,'compiler_failed');
  else if(key==='sourceSchemaGuardMode')need(item==='observed-or-ambiguous-default-v1','compiler_failed');
  else if(key==='sourceBodyTypeMode'||key==='sourceVehicleCategoryMode')need(['observed-column','ambiguity-default'].includes(item),'compiler_failed');
  else if(key==='schemaCaseEvidence')need(['exact-wire-v2','legacy-folded-contract-v1'].includes(item),'compiler_failed');
  else if(key==='schemaContractSha256')need(item===null||typeof item==='string'&&/^[a-f0-9]{64}$/.test(item),'compiler_failed');
  else if(key==='schemaNativeAdmissionObserved')need(typeof item==='boolean','compiler_failed');
  else if(typeof item==='string')need(/^[a-f0-9]{64}$/.test(item),'compiler_failed');
  else need(typeof item==='number'&&Number.isSafeInteger(item)&&item>=0,'compiler_failed');
  projected[key]=item;
 }
 return projected;
};
type PrivateIo={assertFilesystemSafe:()=>void;assertIndexCurrent:()=>void;
 filesystemCounters:()=>{seedConfigReads:number;indexReads:number;indexBytesRead:number;blockedFilesystemAttempts:number}};
let attempted=false;
export const runFixedCount=(peer:string,io:PrivateIo)=>executeFixedAtomicCount(peer,io,ATOMIC_DIAGNOSTIC_POLICY);

/** The production wrapper above supplies only its compiled policy. This entry
 * exists for offline fixtures; no host frame or request JSON carries a policy. */
export async function executeFixedAtomicCount(peer:string,io:PrivateIo,policy:AtomicDiagnosticPolicy,
 expectedIndex:{digest:string;rawSha256:string;bytes:number}=INDEX){
 const startedAt=new Date().toISOString();
 const counters={providerRequests:0,providerPostRequests:0,providerRequestBodyBytes:0,storageGetRequests:0,storagePutRequests:0,storageResponseBytes:0,storageResponseBytesExact:true,
  usageReservationCalls:0,usageCasAttempts:0,usageCasConfirmed:0,providerBodyBytesRead:0,providerBodyBytesExact:true,
  providerHttpStatus:null as number|null,blockedIoAttempts:0,seedConfigReads:0,indexReads:0,indexBytesRead:0,
  blockedFilesystemAttempts:0,sourceCacheReads:0,editorialReads:0,requestLineBytes:null as number|null};
 let row:AjesAtomicCountRow|null=null,observation:any=null,queryMetadata:any=null,evidence:any=null;
 let exactTotal:number|null=null,scopeStable=false,completionValidated=false,reason:string|null=null;
 let capabilityChecks:Record<string,boolean>|null=null;
 let responseShape:any={classification:'unobserved',phase:null,code:null,rootKind:null,rowCount:null,wireBytes:null,decodedBytes:null};
 const providerObservation:{endpointId:string|null;objectError:ReturnType<typeof classifyProviderObject>|null;errorEnvelope:ErrorEnvelope|null}=
  {endpointId:null,objectError:null,errorEnvelope:null};
 let observationPassword:string|null=null,errorSealed=false;
 const schemaObservations:any[]=[];
 const originalFetch=globalThis.fetch;let releaseStorage:()=>void=()=>{};
 const checkClean=()=>{io.assertFilesystemSafe();need(counters.blockedIoAttempts===0);};
 const scopeRefused=()=>{counters.blockedIoAttempts++;throw Error('atomic_count_scope_refused');};
 const editorialEvidence:{sha256:string;bytes:number}[]=[];
 const boundedStorageResponse=async(response:Response,key:string)=>{
  if(!response.body)return response;
  const max=key===EDITORIAL?EDITORIAL_BODY_LIMIT:STORAGE_BODY_LIMIT;
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;
   if(size+value.byteLength>max){counters.storageResponseBytes+=max+1-size;counters.storageResponseBytesExact=false;
    await reader.cancel().catch(()=>{});scopeRefused();}
   counters.storageResponseBytes+=value.byteLength;size+=value.byteLength;chunks.push(value);
  }}finally{reader.releaseLock();}
  const body=Buffer.concat(chunks,size);
  if(key===EDITORIAL&&response.status===200)editorialEvidence.push({sha256:hash(body),bytes:size});
  return new Response(body,{status:response.status,statusText:response.statusText,headers:response.headers});
 };
 try{
  need(!attempted,'already_attempted');attempted=true;
  need(atomicDiagnosticPermission(policy),'permission_pending');
  need(isIP(peer)>0,'peer');
  need(process.env.NODE_ENV==='production'&&process.env.AVTOCENA_RELEASE_SHA===RUNTIME
   &&process.env.JSON_STORAGE_DRIVER==='object','runtime_binding');checkClean();
  const storage=getJsonStorage();need(storage.driver==='object','runtime_binding');
  const endpoint=(process.env.YC_OBJECT_STORAGE_ENDPOINT||'https://storage.yandexcloud.net').replace(/\/+$/,'');
  const bucket=process.env.YC_OBJECT_STORAGE_BUCKET||'',prefix=(process.env.YC_OBJECT_STORAGE_PREFIX||'').replace(/^\/+|\/+$/g,'');
  need(endpoint==='https://s3.regru.cloud'&&/^[A-Za-z0-9][A-Za-z0-9.-]{1,127}$/.test(bucket),'configuration_unavailable');
  const keyUrl=(key:string)=>endpoint+'/'+bucket+'/'+[prefix,key].filter(Boolean).join('/').split('/').map(encodeURIComponent).join('/');
  const allowedKeys=new Set([COLLECTION_CONTROLS_KEY,CONFIG,QUOTA,EDITORIAL]);
  const allowedUrls=new Map([...allowedKeys].map(key=>[keyUrl(key),key]));
  globalThis.fetch=async(value,options)=>{
   checkClean();const url=value instanceof URL?value.href:typeof value==='string'?value:'';
   const key=allowedUrls.get(url),method=options?.method||'GET';
   if(!key||!['GET','PUT'].includes(method)||method==='PUT'&&key!==QUOTA
    ||counters.storageGetRequests+counters.storagePutRequests>=STORAGE_REQUEST_LIMIT)scopeRefused();
   if(method==='PUT'){
    const headers=new Headers(options?.headers);if(!headers.has('if-match')&&headers.get('if-none-match')!=='*')scopeRefused();
    counters.storagePutRequests++;
   }else counters.storageGetRequests++;
   return boundedStorageResponse(await originalFetch(value,{...options,redirect:'error'}),key!);
  };
  const originalRead=storage.readJsonWithMeta.bind(storage),originalWrite=storage.writeJson.bind(storage),saved=new Map<string,unknown>();
  const replace=(name:string,value:unknown)=>{saved.set(name,(storage as any)[name]);(storage as any)[name]=value;};
  replace('readJsonWithMeta',async(key:string,...args:any[])=>{
   checkClean();if(!allowedKeys.has(key))scopeRefused();
   if(key===EDITORIAL){counters.editorialReads++;need(counters.editorialReads<=2);}
   if(key.startsWith('catalog/partner-cache/ajes/queries/')){counters.sourceCacheReads++;need(counters.sourceCacheReads<=2);}
   const meta=await (originalRead as any)(key,...args);
   // Native seed/empty defaults must not turn absent private admission data
   // into an apparently complete snapshot.
   if(key===EDITORIAL)need(meta?.found===true,'editorial_missing');
   return meta;
  });
  replace('writeJson',async(key:string,value:unknown,condition:any)=>{
   checkClean();if(key!==QUOTA||!condition||!(typeof condition.ifMatch==='string'||condition.ifNoneMatch==='*'))scopeRefused();
   counters.usageCasAttempts++;need(counters.usageCasAttempts<=8);await originalWrite(key,value,condition);counters.usageCasConfirmed++;
  });
  for(const name of ['deleteJson','exists','putBinary','getBinary','getBinaryBounded','createBinaryDownloadUrl','binaryExists','deleteBinary',
   'listObjects','listBucketObjects','listObjectVersions','listMultipartUploads','deleteObjects','deletePrefix','readObjectMetadata','head'])replace(name,scopeRefused);
  releaseStorage=()=>{for(const [name,value]of saved)(storage as any)[name]=value;};
  await assertCollectionEnabled('ajes_japan_feed');checkClean();
  const index=readCalculationIndex();need(index&&index.digest===expectedIndex.digest,'index_binding');checkClean();
  const editorial=await readCatalogEditorialFresh();checkClean();
  need(editorial&&typeof editorial.revision==='string'&&editorial.entries&&typeof editorial.entries==='object'&&!Array.isArray(editorial.entries),'editorial_schema');
  const snapshot={calculationIndex:index!,editorial};
  const epoch=()=>ajesPowerEvidenceEpoch({runtimeSha:RUNTIME,editorialRevision:editorial.revision,calculationDigest:index!.digest});
  const evidenceEpoch=epoch();
  const schemaSqlByWidth=new Map([48,24].map(pageSize=>[pageSize,ajesSourceCacheSql(ajesQuery({...input,page:1,pageSize},index!).sql)]));
  const expectedSchemaSql=new Set(schemaSqlByWidth.values());
  for(const sql of expectedSchemaSql){const location=ajesQueryCacheLocation(sql);need(location.key===location.legacy);
   allowedKeys.add(location.key);allowedUrls.set(keyUrl(location.key),location.key);}
  let routed:string|undefined,expectedQueryHash:string|null=null;
  const deps={
   observeAtomicDiagnosticObject:(value:object)=>{
    providerObservation.objectError=classifyProviderObject(value);
    if(!errorSealed){errorSealed=true;
     providerObservation.errorEnvelope=sealProviderError(value,observationPassword,peer);observationPassword=null;}
   },
   // Capture only existing sanitized shape facts in this process. This callback
   // is not a persistence adapter and never retains raw errors or column names.
   saveRequestFailure:async(value:any)=>{
    const validation=sanitizeAjesResponseValidation(value?.responseValidation);if(!validation)return;
    const classification=validation.phase==='decode'?(validation.code==='json_invalid'?'non_json':'compressed_invalid'):
     validation.phase==='http_status'?'http_failure':validation.rootKind==='array'?(validation.rowCount===0?'empty_array':'array'):
     validation.rootKind==='object'?'object':validation.rootKind?'scalar':'unobserved';
    responseShape={classification,phase:validation.phase,code:validation.code,rootKind:validation.rootKind??null,
     rowCount:validation.rowCount??null,wireBytes:validation.wireBytes??null,decodedBytes:validation.decodedBytes??null};
   },
   assertEnabled:async()=>{checkClean();await assertCollectionEnabled('ajes_japan_feed');checkClean();},
   password:async()=>{checkClean();const value=await ajesPassword();checkClean();
    observationPassword=typeof value==='string'&&value.length>0?value:null;return value;},
   reserve:async(table:any,kind?:string)=>{checkClean();need(table==='stats'&&kind==='count'&&counters.usageReservationCalls===0);
    counters.usageReservationCalls++;await reserveAjesRequest(getJsonStorage(),table);},
   endpoint:(ip:string)=>{checkClean();need(ip===peer);routed=ajesEndpoint(ip);need(ENDPOINTS.has(routed));return routed!;},
   fetcher:(async(value:any,options:any)=>{
    checkClean();const url=new URL(value instanceof URL?value.href:String(value));
    need(expectedQueryHash!==null&&counters.providerRequests===0&&routed===url.origin+url.pathname
     &&JSON.stringify([...url.searchParams.keys()])===JSON.stringify(['ip','json','code','sql'])
     &&url.searchParams.get('ip')===peer&&url.searchParams.get('json')===''&&Boolean(url.searchParams.get('code'))
     &&url.username===''&&url.password===''&&url.hash===''&&hash(url.searchParams.get('sql')||'')===expectedQueryHash
     &&new URLSearchParams({sql:url.searchParams.get('sql')||''}).toString().length<=32768
     &&options?.redirect==='error'&&options?.cache==='no-store'&&options?.signal
     &&(options.method===undefined||options.method==='GET')&&options.body===undefined
     &&[...new Headers(options.headers).keys()].length===0);
    // Diagnostic-only transport capability observation. The native client has
    // already reserved its one COUNT. Keep the same endpoint, visitor IP and
    // authentication query; move only the exact bound SQL into a form body.
    // The oversized GET is never sent, and a failed POST is never retried.
    const formBody=new URLSearchParams({sql:url.searchParams.get('sql')!}).toString();
    const postUrl=new URL(url);postUrl.searchParams.delete('sql');
    need(JSON.stringify([...postUrl.searchParams.keys()])===JSON.stringify(['ip','json','code'])
     &&JSON.stringify([...new URLSearchParams(formBody).keys()])===JSON.stringify(['sql'])
     &&hash(new URLSearchParams(formBody).get('sql')||'')===expectedQueryHash
     &&Buffer.byteLength(formBody)<=32768);
    providerObservation.endpointId=ENDPOINT_IDS.get(routed||'')||null;need(providerObservation.endpointId!==null);
    counters.requestLineBytes=Buffer.byteLength('POST '+postUrl.pathname+postUrl.search+' HTTP/1.1\r\n');
    counters.providerRequestBodyBytes=Buffer.byteLength(formBody);
    counters.providerRequests++;counters.providerPostRequests++;
    const response=await originalFetch(postUrl,{...options,method:'POST',
     headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body:formBody});
    counters.providerHttpStatus=response.status;
    if(!response.body)return response;
    const reader=response.body.getReader();const body=new ReadableStream({async pull(controller){
     try{const {done,value:chunk}=await reader.read();if(done){reader.releaseLock();controller.close();return;}
      const total=counters.providerBodyBytesRead+chunk.byteLength;
      if(total>PROVIDER_BODY_LIMIT){counters.providerBodyBytesRead=PROVIDER_BODY_LIMIT+1;counters.providerBodyBytesExact=false;}
      else counters.providerBodyBytesRead=total;controller.enqueue(chunk);
     }catch(error){controller.error(error);}
    },async cancel(){await reader.cancel().catch(()=>{});reader.releaseLock();}},{highWaterMark:0});
    return new Response(body,{status:response.status,statusText:response.statusText,headers:response.headers});
   }) as typeof fetch,
  };
  const cachedMetadata=new Map<string,any>();
  const schemaClient=createAjesClient({...deps,calculationIndex:()=>index!,readQuery:async(sql)=>{
   checkClean();if(!expectedSchemaSql.has(sql))scopeRefused();
   const value=await readAjesQueryCache(storage,sql);cachedMetadata.set(sql,value);return value;
  }});
  const schemaObserver={readSavedSourceFields:(query:any):Promise<string[]|undefined>=>
   schemaObserver.readSavedAtomicSourceFields(query).then(value=>value?.fields),readSavedAtomicSourceFields:async(query:any)=>{
   const sql=schemaSqlByWidth.get(query.pageSize);need(sql&&query.page===1&&schemaObservations.length<2);
   const metadata=await schemaClient.readSavedAtomicSourceFields(query),fields=metadata?.fields,cached=cachedMetadata.get(sql!);
   const rawFields=Array.isArray(cached?.sourceFields)&&cached.sourceFields.every((field:any)=>
    typeof field==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(field))?[...new Set<string>(cached.sourceFields.map((field:string)=>field.toUpperCase()))].sort():null;
   const location=ajesQueryCacheLocation(sql!);
   schemaObservations.push({pageSize:query.pageSize,sourceQueryHash:location.hash,objectKeySha256:hash(location.key),
    cachedQueryMatched:cached!==null&&cached!==undefined,nativeMetadataEligible:fields!==undefined,
    fieldCount:rawFields?.length??null,knownFieldCount:fields?.length??null,
    caseEvidence:metadata?.caseEvidence??null,nativeAdmissionObserved:metadata?.nativeAdmissionObserved??null,
    fieldsSha256:rawFields?digest(rawFields):null,
    requiredPresence:Object.fromEntries(requiredFields.map(field=>[field,rawFields?rawFields.includes(field):null]))});
   return metadata;
  }};
  const sourceFields=await readAjesAtomicSourceFields(schemaObserver,input);checkClean();need(sourceFields,'schema_unknown');
  const prepared=prepareAjesAtomicDiagnosticPlan({snapshot,sourceFields,runtimeSha:RUNTIME,evidenceEpoch,
   sourceReviewSha256:policy.sourceReviewSha256!});
  queryMetadata=projectMetadata(prepared.metadata);
  need(prepared.plan,prepared.reason||'compiler_unavailable');const plan=prepared.plan!;
  need(queryMetadata&&queryMetadata.physicalTableReferences===2&&queryMetadata.statementCount===1
   &&queryMetadata.listingRowsReturned===0,'compiler_failed');
  expectedQueryHash=queryMetadata.queryHash;
  evidence={indexDigest:index!.digest,indexRawSha256:expectedIndex.rawSha256,indexBytes:expectedIndex.bytes,
   editorialRevisionSha256:hash(editorial.revision),editorialRawSha256:editorialEvidence[0]?.sha256??null,
   priorConstantReceiptSha256:policy.priorConstantReceiptSha256,sourceReviewSha256:policy.sourceReviewSha256};
  io.assertIndexCurrent();checkClean();
  // Separate client: its COUNT cannot read either schema caches or saved source
  // rows, and has no evidence/query/detail write callbacks.
  const client=createAjesClient(deps);observation=await client.readAtomicDiagnostic(plan,peer);row=observation.atomicCount;checkClean();
  capabilityChecks=observation.atomicWitnesses.checks;
  responseShape={classification:'array',phase:null,code:null,rootKind:'array',rowCount:1,wireBytes:counters.providerBodyBytesRead,decodedBytes:null};
  io.assertIndexCurrent();
  const after=await readCatalogEditorialFresh();checkClean();
  const epochAfter=ajesPowerEvidenceEpoch({runtimeSha:RUNTIME,editorialRevision:after.revision,calculationDigest:index!.digest});
  scopeStable=after.revision===editorial.revision&&digest(after)===digest(editorial)
   &&editorialEvidence.length===2&&editorialEvidence[0].sha256===editorialEvidence[1].sha256
   &&evidenceEpoch===epochAfter;
  need(scopeStable,'evidence_changed');
  try{const verified=completeAjesAtomicDiagnosticObservation(plan,observation,epochAfter);
   completionValidated=true;exactTotal=verified.admittedTotal;
   reason=verified.status==='exact'?null:verified.status==='witness_failed'?'witness_failed':
    verified.status==='uncovered'?'coverage_unknown':'duplicate_identity';
  }catch{reason='count_unproven';}
 }catch(error:any){
  const value=typeof error?.reason==='string'?error.reason:'';
  const local=typeof error?.message==='string'&&error.message.startsWith('atomic_count_')?error.message.slice(13):'';
  const localReasons=new Set(['permission_pending','already_attempted','peer','runtime_binding','scope_refused','configuration_unavailable',
   'index_binding','editorial_missing','editorial_schema','schema_unknown','compiler_unavailable','scope_unavailable','query_limit','evidence_changed','index_changed']);
  reason=counters.blockedIoAttempts>0?'scope_refused':error?.name==='CollectionDisabledError'?'source_disabled':reasonCodes.has(value)?value:
   /^http_[1-5][0-9]{2}$/.test(value)?'provider_http':localReasons.has(local)?local:'compiler_failed';exactTotal=null;
 }finally{
  observationPassword=null;globalThis.fetch=originalFetch;releaseStorage();
  try{Object.assign(counters,io.filesystemCounters());}catch{reason='scope_refused';exactTotal=null;scopeStable=false;}
  if(counters.blockedFilesystemAttempts>0){reason='scope_refused';exactTotal=null;scopeStable=false;}
 }
 const completed=row!==null&&scopeStable&&completionValidated;
 return {version:1,kind:'japan-drive-atomic-count-runtime-v1',runtimeSha:RUNTIME,startedAt,finishedAt:new Date().toISOString(),
  completed,passed:completed&&exactTotal!==null,status:completed?(exactTotal!==null?'exact':'unproven'):'refused',reason,
  exactTotal,observedAt:observation?.observedAt??null,scopeStable,query:queryMetadata,evidence,
  aggregate:row,capabilityChecks,capabilityEstablished:completed&&capabilityChecks!==null&&Object.values(capabilityChecks).every(Boolean),
  diagnosticOnly:true,productionCapabilityActivated:false,responseShape,providerObservation,schemaObservations,
  physicalTableReferences:queryMetadata?.physicalTableReferences??null,databaseRowsScanned:null,
  sourceRowsExported:0,sourceCacheWrites:0,otherStorageWrites:0,localFileWrites:0,
  sharedPersistentUsage:true,sharedInstalledProcessCooldown:false,sharedInstalledProcessQueue:false,counters};
}

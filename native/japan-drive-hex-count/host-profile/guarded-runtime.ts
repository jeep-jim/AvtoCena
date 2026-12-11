/** Fixed broad AWD observation. This file has no CLI, SSH or activation path;
 * it is bundled only after native Git bytes and the final profile are sealed. */
import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {gunzipSync} from 'node:zlib';
import {getJsonStorage} from '../../native/apps/web/lib/data';
import {readCalculationIndex} from '../../native/apps/web/lib/encyclopedia/calculation-index';
import {readCatalogEditorialFresh} from '../../native/apps/web/lib/catalog/editorial';
import {assertCollectionEnabled,COLLECTION_CONTROLS_KEY} from '../../native/apps/web/lib/catalog/collection-controls';
import {reserveAjesRequest} from '../../native/apps/web/lib/catalog/ajes-quota';
import {ajesPassword} from '../../native/apps/web/lib/catalog/ajes-settings';
import {ajesEndpoint} from '../../native/apps/web/lib/catalog/ajes-routing';
import {ajesPowerEvidenceEpoch} from '../../native/apps/web/lib/catalog/ajes-filtered-page';
import {sanitizeAjesResponseValidation} from '../../native/apps/web/lib/catalog/ajes-request-diagnostic';
import {AjesUnavailable} from '../../native/apps/web/lib/catalog/ajes-access-policy';
import {ajesPublicFailureReason} from '../../native/apps/web/lib/catalog/ajes-read-receipt';
import {ajesQuery,ajesSourceCacheSql,AJES_CENSUS_REQUIRED_FIELDS} from '../../native/apps/web/lib/catalog/ajes-query';
import {ajesQueryCacheLocation,readAjesQueryCache} from '../../native/apps/web/lib/catalog/ajes-query-cache';
import type {CurrencyRateSnapshot} from '../../native/apps/web/lib/catalog/rates';
import {createAjesClient} from '../native-client-overlay';
import {createSingleGroupedObservation} from '../single-request-observation';
import {diagnoseGroupedProviderBody} from './provider-response-diagnostic';
import profile from './profile.template.json';

const CONFIG='integrations/ajes/config.json',QUOTA='catalog/operations/ajes-quota-stats.json',EDITORIAL='catalog-editorial/current.json',FX='fees/exchange-rates.json';
const FAILURES=['integrations/ajes/catalog-failure-stats.json','integrations/ajes/catalog-failure-pages/stats-count.json'];
const ENDPOINTS=new Set(['http://87.242.72.57/api/','http://78.46.90.228/api/']);
const hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const digest=(value:unknown)=>hash(JSON.stringify(value));
const need=(value:unknown,reason='scope_refused')=>{if(!value)throw Error('group_observation_'+reason);};
type Io={assertClean:()=>void;assertIndexCurrent:()=>void;binding:()=>{bytes:number;rawSha256:string}|null;counters:()=>Record<string,number>};

/** Inspect one retained native diagnostic. The raw IP and SQL stay private.
 * Quota failure is shared. Visitor restrictions are scoped to this exact peer.
 * Other errors conservatively retain the native 30-second wait for this peer,
 * including a different SQL query. Reading metadata never renews a deadline. */
export function knownFailureCooldown(value:any,peer:string,now=Date.now()){
 const finished=Date.parse(value?.finishedAt),age=now-finished;
 need(value&&value.table==='stats'&&typeof value.clientIp==='string'&&isIP(value.clientIp)>0
  &&isIP(peer)>0&&typeof value.finishedAt==='string'&&Number.isSafeInteger(now)
  &&Number.isFinite(age)&&age>=0&&new Date(finished).toISOString()===value.finishedAt,'failure_metadata');
 const outcome=ajesPublicFailureReason(value.outcome),samePeer=value.clientIp===peer;
 const duration=outcome==='visitor_restricted'?300000:30000,expires=finished+duration;
 return {outcome,finishedAt:value.finishedAt,checkedAt:new Date(now).toISOString(),expiresAt:new Date(expires).toISOString(),
  samePeer,applies:samePeer||outcome==='quota_exhausted',remainingMs:Math.max(0,expires-now)};
}
let started=false;
export async function runFixedGroupedObservation(peer:string,io:Io){
 const startedAt=new Date().toISOString(),originalFetch=globalThis.fetch;
 const counters={providerRequests:0,providerPostRequests:0,providerRequestBodyBytes:0,providerBytes:0 as number|null,decodedBytes:0 as number|null,
  storageReads:0,storageWrites:0,usageReservationCalls:0,usageCasAttempts:0,usageCasConfirmed:0,blockedIoAttempts:0,
  editorialReads:0,knownFailureReads:0,fxReads:0,sourceCacheReads:0};
 let observation:any=null,localSnapshot:any=null,schema:any=null,reason:string|null=null,responseShape:any=null,providerDiagnostic:any=null,scopeStable=false;
 const knownFailures:Array<ReturnType<typeof knownFailureCooldown>&{slot:'table'|'count'}>=[];
 let restore=()=>{},providerPassword:string|undefined,expectedQueryHash:string|undefined,routed:string|undefined;
 const clean=()=>{io.assertClean();need(counters.blockedIoAttempts===0);};
 const deny=():never=>{counters.blockedIoAttempts++;throw Error('group_observation_scope_refused');};
 const boundedBody=async(response:Response,limit:number)=>{
  if(Number(response.headers.get('content-length'))>limit){void response.body?.cancel().catch(()=>{});throw new AjesUnavailable('response_too_large');}
  const reader=response.body?.getReader();if(!reader)return Buffer.alloc(0);
  const chunks:Uint8Array[]=[];let size=0;
  try{while(true){const row=await reader.read();if(row.done)break;
   if(size+row.value.byteLength>limit){await reader.cancel().catch(()=>{});throw new AjesUnavailable('response_too_large');}
   chunks.push(row.value);size+=row.value.byteLength;
  }}finally{reader.releaseLock();}
  return Buffer.concat(chunks,size);
 };
 try{
  need(!started,'already_attempted');started=true;
  need(profile.executionEnabled&&/^sha256:[a-f0-9]{64}$/.test(profile.acceptedImageId??'')&&/^[a-f0-9]{64}$/.test(profile.acceptedReceiptSha256??''),'profile_pending');
  need(isIP(peer)>0,'peer');
  need(process.env.NODE_ENV==='production'&&process.env.AVTOCENA_RELEASE_SHA===profile.nativeSha&&process.env.JSON_STORAGE_DRIVER==='object','runtime_binding');clean();
  const storage=getJsonStorage();need(storage.driver==='object','runtime_binding');
  const endpoint=(process.env.YC_OBJECT_STORAGE_ENDPOINT||'').replace(/\/+$/,''),bucket=process.env.YC_OBJECT_STORAGE_BUCKET||'',prefix=(process.env.YC_OBJECT_STORAGE_PREFIX||'').replace(/^\/+|\/+$/g,'');
  need(endpoint==='https://s3.regru.cloud'&&/^[A-Za-z0-9][A-Za-z0-9.-]{1,127}$/.test(bucket),'configuration_unavailable');
  const keys=new Set([COLLECTION_CONTROLS_KEY,CONFIG,QUOTA,EDITORIAL,FX,...FAILURES]),sourceKeys=new Set<string>();
  const storageUrl=(key:string)=>endpoint+'/'+bucket+'/'+[prefix,key].filter(Boolean).join('/').split('/').map(encodeURIComponent).join('/');
  const urls=new Map([...keys].map(key=>[storageUrl(key),key]));
  const editorialBodies:string[]=[];
  globalThis.fetch=async(value,options)=>{
   clean();const url=value instanceof URL?value.href:typeof value==='string'?value:'',key=urls.get(url),method=options?.method||'GET';
   if(!key||!['GET','PUT'].includes(method)||method==='PUT'&&key!==QUOTA||counters.storageReads+counters.storageWrites>=40)deny();
   if(method==='PUT'){
    const headers=new Headers(options?.headers);if(!headers.has('if-match')&&headers.get('if-none-match')!=='*')deny();counters.storageWrites++;
   }else counters.storageReads++;
   const response=await originalFetch(value,{...options,redirect:'error'}),body=await boundedBody(response,key===EDITORIAL?profile.maxEditorialBytes:512*1024);
   if(key===EDITORIAL&&response.status===200)editorialBodies.push(hash(body));
   return new Response([204,205,304].includes(response.status)?null:body,{status:response.status,statusText:response.statusText,headers:response.headers});
  };
  const saved=new Map<string,unknown>(),read=storage.readJsonWithMeta.bind(storage),write=storage.writeJson.bind(storage);
  const replace=(key:string,value:unknown)=>{saved.set(key,(storage as any)[key]);(storage as any)[key]=value;};
  replace('readJsonWithMeta',async(key:string,...args:any[])=>{
   clean();if(!keys.has(key))deny();if(key===EDITORIAL){counters.editorialReads++;need(counters.editorialReads<=2);}
   if(FAILURES.includes(key)){counters.knownFailureReads++;need(counters.knownFailureReads<=2);}
   if(key===FX){counters.fxReads++;need(counters.fxReads<=1);}
   if(sourceKeys.has(key)){counters.sourceCacheReads++;need(counters.sourceCacheReads<=2);}
   const value=await (read as any)(key,...args);if(key===EDITORIAL)need(value?.found===true,'editorial_missing');return value;
  });
  replace('writeJson',async(key:string,value:unknown,condition:any)=>{
   clean();if(key!==QUOTA||!condition||!(typeof condition.ifMatch==='string'||condition.ifNoneMatch==='*'))deny();
   counters.usageCasAttempts++;need(counters.usageCasAttempts<=8);await write(key,value,condition);counters.usageCasConfirmed++;
  });
  for(const method of ['deleteJson','exists','putBinary','getBinary','getBinaryBounded','createBinaryDownloadUrl','binaryExists','deleteBinary',
   'listObjects','listBucketObjects','listObjectVersions','listMultipartUploads','deleteObjects','deletePrefix','readObjectMetadata','head'])replace(method,deny);
  restore=()=>{for(const [key,value] of saved)(storage as any)[key]=value;};
  await assertCollectionEnabled('ajes_japan_feed');
  for(const key of FAILURES){
   const previous=await storage.readJsonWithMeta<any>(key,null);if(!previous.found)continue;
   const failure=knownFailureCooldown(previous.value,peer);
   knownFailures.push({slot:key===FAILURES[0]?'table':'count',...failure});
   need(!failure.applies||failure.remainingMs===0,'known_refusal');
  }
  const index=readCalculationIndex();need(index&&/^[a-f0-9]{64}$/.test(index.digest),'index_unavailable');
  const schemaQueries=[48,24].map(pageSize=>({table:'stats' as const,drive:'awd',page:1,pageSize}));
  const schemaSql=new Set(schemaQueries.map(query=>ajesSourceCacheSql(ajesQuery(query,index!).sql)));
  for(const sql of schemaSql){const location=ajesQueryCacheLocation(sql);need(location.key===location.legacy);
   keys.add(location.key);sourceKeys.add(location.key);urls.set(storageUrl(location.key),location.key);}
  const editorial=await readCatalogEditorialFresh(),editorialHash=digest(editorial);
  const epoch=ajesPowerEvidenceEpoch({runtimeSha:profile.nativeSha,editorialRevision:editorial.revision,calculationDigest:index!.digest});
  localSnapshot={indexDigest:index!.digest,...io.binding(),editorialRevisionSha256:hash(editorial.revision),editorialSha256:editorialHash,epoch};
  let rateValue:CurrencyRateSnapshot|null=null;
  const storedFx=await storage.readJsonWithMeta<any>(FX,null),rates=storedFx.value;
  const jpy=Array.isArray(rates?.rates)?rates.rates.find((row:any)=>String(row.currency).toUpperCase()==='JPY'):rates?.JPY;
  const publishedDate=jpy?.rateDate||jpy?.date,parsedDate=new Date(publishedDate||'');
  if(jpy&&['cbr','cbr_live'].includes(jpy.rateSource)&&typeof publishedDate==='string'&&/^\d{4}-\d\d-\d\d$/.test(publishedDate)
   &&Number.isFinite(parsedDate.getTime())&&parsedDate.toISOString().slice(0,10)===publishedDate
   &&Number.isFinite(Number(jpy.cbrRate??jpy.value))&&Number(jpy.cbrRate??jpy.value)>0&&Number.isFinite(Number(jpy.nominal))&&Number(jpy.nominal)>0){
   const cbrRate=Number(jpy.cbrRate??jpy.value),nominal=Number(jpy.nominal),effectiveRate=cbrRate/nominal;
   rateValue={currency:'JPY',sourcePrice:1,sourcePriceRub:Math.round(effectiveRate),cbrRate,nominal,effectiveRate,rateDate:jpy.rateDate||jpy.date,rateSource:jpy.rateSource};
  }
  need(rateValue,'stored_currency_unavailable');
  const clientDeps:Parameters<typeof createAjesClient>[0]={
   calculationIndex:()=>index!,
   assertEnabled:async()=>{clean();await assertCollectionEnabled('ajes_japan_feed');clean();},
   password:async()=>{clean();providerPassword=await ajesPassword();clean();return providerPassword;},
   reserve:async(table,kind)=>{clean();need(table==='stats'&&kind==='count'&&counters.usageReservationCalls===0);counters.usageReservationCalls++;await reserveAjesRequest(storage,table);},
   endpoint:ip=>{clean();need(ip===peer);routed=ajesEndpoint(ip);need(ENDPOINTS.has(routed));return routed!;},
   saveRequestFailure:async value=>{const checked=sanitizeAjesResponseValidation(value.responseValidation);if(checked)responseShape={
    phase:checked.phase,code:checked.code,rootKind:checked.rootKind??null,rowCount:checked.rowCount??null,
    wireBytes:checked.wireBytes??null,decodedBytes:checked.decodedBytes??null};},
   fetcher:async(value,options)=>{
    clean();const url=new URL(String(value)),form=new URLSearchParams(String(options?.body||''));
    need(counters.providerRequests===0&&routed===url.origin+url.pathname&&JSON.stringify([...url.searchParams.keys()])==='["ip","json","code"]'
     &&url.searchParams.get('ip')===peer&&url.searchParams.get('code')===providerPassword&&url.searchParams.get('json')===''
     &&!url.username&&!url.password&&!url.hash&&options?.method==='POST'&&options.redirect==='error'&&options.cache==='no-store'&&options.signal
     &&JSON.stringify([...form.keys()])==='["sql"]'&&hash(form.get('sql')||'')===expectedQueryHash
     &&Buffer.byteLength(String(options.body))<=profile.maxEncodedSqlBytes);
    counters.providerRequests++;counters.providerPostRequests++;counters.providerRequestBodyBytes=Buffer.byteLength(String(options!.body));
    // A bounded reader may stop after receiving part of a body. Until a full
    // bounded body is available the byte total is unknown, never a false zero.
    counters.providerBytes=null;counters.decodedBytes=null;
    const response=await originalFetch(value,options),body=await boundedBody(response,profile.maxWireBytes);counters.providerBytes=body.length;
    let decoded=body;
    if(body[0]===0x1f&&body[1]===0x8b){try{decoded=gunzipSync(body,{maxOutputLength:profile.maxDecodedBytes});}catch{
     responseShape={phase:'decode',code:'gzip_invalid',rootKind:null,rowCount:null,wireBytes:body.length,decodedBytes:null};
     throw new AjesUnavailable('invalid_response');}}
    need(decoded.length<=profile.maxDecodedBytes);counters.decodedBytes=decoded.length;
    providerDiagnostic={wireSha256:hash(body),...await diagnoseGroupedProviderBody(decoded,response.status,options.signal!)};
    return new Response(body,{status:response.status,statusText:response.statusText,headers:response.headers});
   },
  };
  // Schema reads use their own native cache reader. The one aggregate client
  // has no persistence callbacks, including no generic count-cache lookup.
  const client=createAjesClient(clientDeps);
  const schemaClient=createAjesClient({...clientDeps,readQuery:async sql=>{clean();need(schemaSql.has(sql));return readAjesQueryCache(storage,sql);}});
  const sourceFields=new Set<string>();let observations=0;
  for(const query of schemaQueries){const fields=await schemaClient.readSavedSourceFields(query);
   if(fields&&['ID','FINISH','AUCTION_TYPE',...AJES_CENSUS_REQUIRED_FIELDS].every(field=>fields.includes(field))){observations++;for(const field of fields)sourceFields.add(field);}}
  need(observations>0,'schema_unavailable');
  const fieldNames=[...sourceFields].sort();schema={observations,fieldCount:fieldNames.length,fieldsSha256:digest(fieldNames),
   bodyTypePresent:sourceFields.has('BODY_TYPE'),vehicleCategoryPresent:sourceFields.has('VEHICLE_CATEGORY'),fuelPresent:sourceFields.has('FUEL')};
  io.assertIndexCurrent();
  observation=await createSingleGroupedObservation()({runtimeSha:profile.nativeSha,localEpoch:epoch,sourceFields:fieldNames,snapshot:{calculationIndex:index!,editorial},visitorIp:peer,
   client:{readGroupedCount:(plan,ip)=>{expectedQueryHash=plan.proof.queryHash;return client.readGroupedCount(plan,ip);}},
   rate:async amount=>{need(amount===1);return rateValue;},assertCurrent:async()=>{clean();},
  });
  io.assertIndexCurrent();const after=await readCatalogEditorialFresh();
  scopeStable=digest(after)===editorialHash&&after.revision===editorial.revision&&editorialBodies.length===2&&editorialBodies[0]===editorialBodies[1];
  need(scopeStable,'evidence_changed');reason=observation.reason;
 }catch(error:any){
  const value=String(error?.message||'').startsWith('group_observation_')?String(error.message).slice(18):'';
  reason=['already_attempted','profile_pending','peer','runtime_binding','configuration_unavailable','editorial_missing','failure_metadata','known_refusal',
   'index_unavailable','stored_currency_unavailable','schema_unavailable','evidence_changed','scope_refused','filesystem_scope','index_changed'].includes(value)?value:'operation_failed';
 }finally{providerPassword=undefined;globalThis.fetch=originalFetch;restore();}
 const completed=Boolean(observation?.completed&&scopeStable&&counters.providerRequests===1&&counters.blockedIoAttempts===0);
 const publicObservation=observation?{...observation,sourceReceipt:observation.sourceReceipt?{
  sha256:digest(observation.sourceReceipt),queryHash:observation.sourceReceipt.queryHash,table:observation.sourceReceipt.table,
  kind:observation.sourceReceipt.kind,page:observation.sourceReceipt.page,pageSize:observation.sourceReceipt.pageSize,
  stage:observation.sourceReceipt.stage,outcome:observation.sourceReceipt.outcome,supplierAttempted:observation.sourceReceipt.supplierAttempted,
  reason:observation.sourceReceipt.reason??null,observedAt:observation.sourceReceipt.observedAt??null}:null}:null;
 return {version:1,kind:'japan-drive-group-count-runtime-v1',runtimeSha:profile.nativeSha,startedAt,finishedAt:new Date().toISOString(),completed,
  passed:completed&&observation?.passed===true,reason,scopeStable,observation:scopeStable?publicObservation:null,snapshot:localSnapshot,
  schema,responseShape,providerDiagnostic,knownFailures,counters:{...counters,...io.counters()},sourceRowsExported:0,sourceCacheWrites:0,applicationWrites:0,
  hostFileWrites:0,sharedPersistentUsage:true,sharedInstalledProcessCooldown:false,sharedInstalledProcessQueue:false,productionCapabilityActivated:false};
}

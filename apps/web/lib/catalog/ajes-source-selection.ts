import 'server-only';
import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {headers} from 'next/headers';
import {getJsonStorage,type JsonReadResult,type JsonStorage} from '../data';
import {DetailReadCache} from './detail-read-cache';
import {assertCollectionEnabled} from './collection-controls';
import {ajesClient} from './ajes-runtime';
import {AjesUnavailable,readAjesModelDirectory} from './ajes-client';
import {publicAjesReadReceipt} from './ajes-read-receipt';
import {ajesQuery,AjesInputError,type AjesQuery} from './ajes-query';
import type {AjesPublicEvidenceSnapshot} from './ajes-public';
import {buildJapanBodyCandidatePlan} from './japan-body-selection';
import {JAPAN_BODY_REFERENCE_REGISTRY,japanBodyReferences} from './japan-body-evidence';
import {parseCatalogSort} from './catalog-sort';
import {buildJapanPowerCandidatePlan,resolveJapanSourceSelection,resolveJapanLocalSourceSelection} from './japan-source-selection';
import {JapanSourceSelectionTooLarge} from './japan-source-selection-sql';

export const AJES_COMPLETED_MODEL_DIRECTORY_POLICY='japan-completed-model-directory-v1';
const completedDirectoryBytes=256*1024,completedDirectorySlots=16;
const sourceFreshMs=30*60000,retainedMs=7*86400000;
type ModelDirectory=Awaited<ReturnType<typeof readAjesModelDirectory>>;
type CompletedPage={page:number;received:number;observedAt:string;modelsSha256:string;queryHash:string};
type ObservedPage=CompletedPage&{pageSize:number;stale:boolean;partial?:boolean};
export type AjesCompletedModelDirectory={
 version:1;kind:'ajes-completed-model-directory-v1';policy:typeof AJES_COMPLETED_MODEL_DIRECTORY_POLICY;
 queryHash:string;observedAt:string;models:ModelDirectory['models'];pages:CompletedPage[];
};
export type AjesSourceSelectionDiagnostic={
 version:1;kind:'japan-source-selection-diagnostic-v1';directoryQueryHash:string;
 reason:'directory_ready'|'completed_cache_fresh'|'retained_directory_stale'|'directory_unavailable'|'stale_no_completed'|'plan_unresolved';
};
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
const record=(value:unknown):value is Record<string,any>=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value);
const exact=(value:Record<string,unknown>,keys:string[])=>Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const timestamp=(value:unknown)=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)?Date.parse(value):NaN;

/** Sixteen fixed 256 KiB objects: at most 4 MiB, independent of visitor count.
 * Full query/policy hashes distinguish collisions; no raw SQL is persisted. */
export function ajesCompletedModelDirectoryLocation(sql:string){
 const hash=digest(JSON.stringify([AJES_COMPLETED_MODEL_DIRECTORY_POLICY,sql]));
 return {hash,key:`catalog/partner-cache/ajes/queries/directories/completed-models-${parseInt(hash.slice(0,8),16)%completedDirectorySlots}.json`};
}

/** A completed names observation is not a current inventory census. Validate
 * every original page, including the terminal short page, before reusing it. */
export function readCheckedAjesCompletedModelDirectory(sql:string,value:unknown,now=Date.now()):AjesCompletedModelDirectory|null {
 try{
  if(!Number.isFinite(now)||!record(value)||!exact(value,['version','kind','policy','queryHash','observedAt','models','pages'])
   ||value.version!==1||value.kind!=='ajes-completed-model-directory-v1'||value.policy!==AJES_COMPLETED_MODEL_DIRECTORY_POLICY
   ||value.queryHash!==ajesCompletedModelDirectoryLocation(sql).hash||Buffer.byteLength(JSON.stringify(value))>completedDirectoryBytes
   ||!sql.startsWith('select marka_name, model_name, count(*) from stats where ')||!sql.endsWith(' limit 0,500')
   ||!Array.isArray(value.models)||!value.models.length||!Array.isArray(value.pages)||value.pages.length!==Math.floor(value.models.length/500)+1)return null;
  const identities=new Set<string>();
  for(const row of value.models){
   if(!record(row)||!exact(row,['make','model','total'])||typeof row.make!=='string'||!row.make.trim()
    ||typeof row.model!=='string'||!row.model.trim()||!Number.isSafeInteger(row.total)||row.total<0)return null;
   const identity=JSON.stringify([row.make,row.model]);if(identities.has(identity))return null;identities.add(identity);
  }
  let oldest=Infinity,observedAt='';
  for(let index=0;index<value.pages.length;index++){
   const page=value.pages[index],rows=value.models.slice(index*500,(index+1)*500),at=timestamp(page?.observedAt);
   if(!record(page)||!exact(page,['page','received','observedAt','modelsSha256','queryHash'])||page.page!==index+1
    ||page.received!==rows.length||page.received!==(index===value.pages.length-1?value.models.length%500:500)
    ||page.queryHash!==digest(sql.replace(/ limit 0,500$/,` limit ${index*500},500`))
    ||page.modelsSha256!==digest(JSON.stringify(rows))||!Number.isFinite(at)||at>now||now-at>=retainedMs)return null;
   if(at<oldest){oldest=at;observedAt=page.observedAt;}
  }
  if(value.observedAt!==observedAt)return null;
  return value as AjesCompletedModelDirectory;
 }catch{return null;}
}

/** Build a cache record only from the actual successful reader's page results.
 * A stale/partial first 500 names cannot acquire a completion certificate. */
export function createAjesCompletedModelDirectory(sql:string,directory:ModelDirectory,pages:ObservedPage[],now=Date.now()):AjesCompletedModelDirectory|null {
 try{
  if(!directory||directory.stale!==false||(directory as any).partial===true||!Array.isArray(pages)||!pages.length
   ||pages.some(page=>page.pageSize!==500||page.stale!==false||page.partial!==undefined&&page.partial!==false))return null;
  const value={version:1 as const,kind:'ajes-completed-model-directory-v1' as const,policy:AJES_COMPLETED_MODEL_DIRECTORY_POLICY,
   queryHash:ajesCompletedModelDirectoryLocation(sql).hash,observedAt:directory.observedAt,
   models:directory.models.map(row=>({make:row.make,model:row.model,total:row.total})),
   pages:pages.map(({page,received,observedAt,modelsSha256,queryHash})=>({page,received,observedAt,modelsSha256,queryHash}))};
  return readCheckedAjesCompletedModelDirectory(sql,value,now);
 }catch{return null;}
}

const asDirectory=(value:AjesCompletedModelDirectory):ModelDirectory=>({models:value.models,observedAt:value.observedAt,stale:false});
const completedWrites=new Set<string>();
// Best-effort atomic writes never delay catalogue results or add a retry loop.
// Each write uses the exact prior object version; a racing writer wins safely.
function persistCompletedDirectory(storage:JsonStorage,key:string,value:AjesCompletedModelDirectory,previous:JsonReadResult<unknown>|null){
 if(completedWrites.has(key))return;
 completedWrites.add(key);
 const condition=previous?.found&&previous.etag?{ifMatch:previous.etag}:{ifNoneMatch:'*' as const};
 try{void storage.writeJson(key,value,condition).catch(()=>{}).finally(()=>completedWrites.delete(key));}
 catch{completedWrites.delete(key);}
}

// This is the permitted names directory for the visitor's selection, never a
// collection of vehicle LIST pages. Reuse only its remaining source freshness.
const directories=new DetailReadCache<ModelDirectory>({
 maxEntries:16,maxBytes:4*1024*1024,ttlMs:30*60000,concurrency:2,
 expiresAt:value=>Date.parse(value.observedAt)+30*60000,shouldCache:value=>!value.stale&&value.models.length>0,
});
// Retain only a completed names observation for refusal recovery. This does
// not refresh its date or certify current inventory; it keeps an already issued
// source selection stable when metadata temporarily becomes unavailable.
const retainedDirectories=new DetailReadCache<ModelDirectory>({
 maxEntries:16,maxBytes:4*1024*1024,ttlMs:7*86400000,concurrency:2,
 expiresAt:value=>Date.parse(value.observedAt)+7*86400000,shouldCache:value=>!value.stale&&value.models.length>0,
});
const recoverable=(error:unknown)=>error instanceof AjesUnavailable
 &&/^(?:http_(?:429|5\d\d)|local_busy|visitor_restricted|request_timeout|connect_timeout|request_failed|quota_exhausted|quota_busy|invalid_response|empty_response|response_too_large|query_too_large|directory_too_large|directory_page_repeated)$/.test(error.reason)
 ||error instanceof Error&&/^detail_cache_queue_(?:timeout|full)$/.test(error.message);

/** Put the actual candidate selection before the supplier LIMIT. Local
 * admission still decides each car's membership. A directory refusal keeps the
 * previous broad query available, with explicit incompleteness; it never proves
 * that the known phase is empty or authorizes a source-wide vehicle walk. */
type SourceSelectionResult={
 query:AjesQuery;selectionIncomplete:boolean;sourceScopeComplete:boolean;diagnostic?:AjesSourceSelectionDiagnostic;
};
export async function readAjesDirectorySourceSelection(query:AjesQuery,params:Record<string,unknown>,snapshot:AjesPublicEvidenceSnapshot):Promise<SourceSelectionResult>{
 ajesQuery(query,snapshot.calculationIndex);
 const body=String(params.bodyType||params.body||'');
 const power=query.powerFrom!==undefined||query.powerTo!==undefined;
 if(!body&&!power)return {query,selectionIncomplete:false,sourceScopeComplete:true};
 const powerPlan=power?buildJapanPowerCandidatePlan({powerFrom:query.powerFrom,powerTo:query.powerTo,
  index:snapshot.calculationIndex,editorial:snapshot.editorial}):undefined;
 const bodyPreflight=body?buildJapanBodyCandidatePlan({selection:body,index:snapshot.calculationIndex,
  editorial:snapshot.editorial,yearFrom:query.yearFrom,yearTo:query.yearTo}):undefined;
 // Validate local evidence before any metadata read. Canonical lookup keys
 // still need validation even though SQL no longer normalizes supplier names.
 if(!resolveJapanLocalSourceSelection({power:powerPlan,body:bodyPreflight}).selection)
  return {query,selectionIncomplete:true,sourceScopeComplete:false};
 const namesQuery={...query};
 delete namesQuery.page;delete namesQuery.pageSize;delete namesQuery.sort;
 delete namesQuery.powerFrom;delete namesQuery.powerTo;
 namesQuery.sourceModelCandidates=true;
 const key=ajesQuery({...namesQuery,aggregate:'models'},snapshot.calculationIndex).sql;
 const ip=(await headers()).get('x-real-ip')||'';
 if(!isIP(ip))throw new AjesUnavailable('client_ip_missing');
 await assertCollectionEnabled('ajes_japan_feed');
 const finish=async<T>(value:T)=>{await assertCollectionEnabled('ajes_japan_feed');return value;};
 const diagnostic:AjesSourceSelectionDiagnostic={version:1,kind:'japan-source-selection-diagnostic-v1',
  directoryQueryHash:digest(key),reason:'directory_ready'};
 const rememberCompleted=async(value:ModelDirectory)=>{
  const retained=retainedDirectories.peekFresh(key);
  if(!retained||Date.parse(value.observedAt)>Date.parse(retained.observedAt)){
   retainedDirectories.invalidate(key);await retainedDirectories.get(key,async()=>value);
  }
 };
 let directory:ModelDirectory;
 try{
  directory=await directories.get(key,async()=>{
   const location=ajesCompletedModelDirectoryLocation(key);
   let storage:JsonStorage|undefined;
   let previous:JsonReadResult<unknown>|null=null;
   try{storage=getJsonStorage();previous=await storage.readJsonWithMeta(location.key,null);}catch{}
   const saved=readCheckedAjesCompletedModelDirectory(key,previous?.value);
   if(saved){
    await rememberCompleted(asDirectory(saved));
    if(Date.now()-Date.parse(saved.observedAt)<sourceFreshMs){diagnostic.reason='completed_cache_fresh';return asDirectory(saved);}
   }
   const pages:ObservedPage[]=[];
   const observedClient={...ajesClient,read:async(input:unknown,clientIp:string)=>{
    const expected=ajesQuery(input,snapshot.calculationIndex);
    const result=await ajesClient.read(input,clientIp);
    const receipt=publicAjesReadReceipt(result.sourceReceipt);
    const outcome=result.stale?'stale':result.partial?'partial':'fresh';
    // A client whose current evidence changed must not bind different source
    // membership to the frozen query, in either memory or durable caches.
    if(!receipt||expected.kind!=='models'||receipt.queryHash!==digest(expected.sql)
     ||receipt.table!==expected.table||receipt.kind!=='models'||receipt.page!==expected.page
     ||receipt.pageSize!==500||result.page!==expected.page||result.pageSize!==500
     ||receipt.outcome!==outcome||receipt.observedAt!==result.observedAt)
     throw new AjesUnavailable('invalid_response');
    pages.push({page:result.page,pageSize:result.pageSize,received:result.received,observedAt:result.observedAt,
     stale:result.stale,partial:result.partial,modelsSha256:Array.isArray(result.models)?digest(JSON.stringify(result.models)):'',
     queryHash:receipt.queryHash});
    return result;
   }};
   const result=await readAjesModelDirectory(observedClient,namesQuery,ip);
   await assertCollectionEnabled('ajes_japan_feed');
   const completed=createAjesCompletedModelDirectory(key,result,pages);
   if(storage&&completed&&(!saved||Date.parse(completed.observedAt)>Date.parse(saved.observedAt)))
    persistCompletedDirectory(storage,location.key,completed,previous);
   return result;
  },ip+'\0'+key);
 }catch(error){
  if(!recoverable(error))throw error;
  const retained=retainedDirectories.peekFresh(key);
  if(!retained)return finish({query,selectionIncomplete:true,sourceScopeComplete:false,
   diagnostic:{...diagnostic,reason:'directory_unavailable' as const}});
  diagnostic.reason='retained_directory_stale';
  directory={...retained,stale:true};
 }
 await assertCollectionEnabled('ajes_japan_feed');
 if(directory.stale){
  // A stale first directory page is not the previously completed directory.
  // Use the latter as a whole, or keep the existing broad reader explicitly
  // incomplete. Never narrow to the first 500 names after a refused refresh.
  const retained=retainedDirectories.peekFresh(key);
  if(!retained)return finish({query,selectionIncomplete:true,sourceScopeComplete:false,
   diagnostic:{...diagnostic,reason:'stale_no_completed' as const}});
  diagnostic.reason='retained_directory_stale';
  directory={...retained,stale:true};
 }else{
  await rememberCompleted(directory);
 }
 const observedSourceFields=body?await ajesClient.readSavedSourceFields(query):undefined;
 const bodyPlan=body?buildJapanBodyCandidatePlan({selection:body,index:snapshot.calculationIndex,
  editorial:snapshot.editorial,observedSourceFields,yearFrom:query.yearFrom,yearTo:query.yearTo}):undefined;
 const plan=resolveJapanSourceSelection({power:powerPlan,body:bodyPlan,sourceModels:directory.models,directoryComplete:true});
 if(!plan.selection)return finish({query,selectionIncomplete:true,sourceScopeComplete:false,
  diagnostic:{...diagnostic,reason:'plan_unresolved' as const}});
 // Without observed body coverage, local evidence is only a known subset.
 // Keep the ordinary supplier order and the complete broad body stream;
 // filled supplier bodies outside the local references still reach admission.
 const selection={...plan.selection};
 if(bodyPlan&&!bodyPlan.complete)delete selection.body;
 if(!selection.power&&!selection.body)return finish({query,selectionIncomplete:directory.stale,
  sourceScopeComplete:false,diagnostic});
 const selected:AjesQuery={...query,sourceSelection:selection,sourceSelectionMode:'literal'};
 try{
  // The literal compiler keeps complete observed names, annual exceptions and
  // editorial IDs. If that cannot fit the existing URI budget, preserve the
  // bounded ordinary reader instead of truncating any branch.
  const compiled=ajesQuery({...selected,...(power?{sourcePhase:'k' as const}:{})},snapshot.calculationIndex);
  if(compiled.sql.includes('(1=1)'))return finish({query,selectionIncomplete:true,sourceScopeComplete:false,
   diagnostic:{...diagnostic,reason:'plan_unresolved' as const}});
 }catch(error){
  if(!(error instanceof AjesInputError)&&!(error instanceof JapanSourceSelectionTooLarge))throw error;
  return finish({query,selectionIncomplete:true,sourceScopeComplete:false,
   diagnostic:{...diagnostic,reason:'plan_unresolved' as const}});
 }
 let active=selected;
 if(power&&bodyPreflight&&parseCatalogSort(query.sort)?.length===0){
  const references=japanBodyReferences()?.filter(reference=>bodyPreflight.bodyTypes.includes(reference.bodyType));
  if(references?.length){
   // These reviewed raw type spellings only order candidate groups. They do
   // not assert body, make, model, power or complete registry coverage. The
   // null-safe tail keeps every candidate outside this finite preferred set.
   const sourceBodyPartition={version:1 as const,
    registryDigest:digest(JSON.stringify([JAPAN_BODY_REFERENCE_REGISTRY.revision,references])),
    chassisCodes:[...new Set(references.flatMap(reference=>reference.chassisCodes))].sort()};
   const candidate={...selected,sourceBodyPartition};
   try{
    // Select the protocol once, before any LIST. A URI overflow in any lane
    // preserves the entire ordinary stream, never a partly partitioned walk.
    for(const sourcePhase of ['k','u'] as const)for(const sourceBodyPartitionLane of ['p','t'] as const)
     ajesQuery({...candidate,sourcePhase,sourceBodyPartitionLane},snapshot.calculationIndex);
    active=candidate;
   }catch(error){
    if(!(error instanceof AjesInputError)&&!(error instanceof JapanSourceSelectionTooLarge))throw error;
   }
  }
 }
 return finish({query:active,selectionIncomplete:directory.stale,sourceScopeComplete:plan.complete&&!directory.stale,diagnostic});
}

/** Restore the source-directory path: resolve actual supplier spellings in JS
 * and keep SQL to simple literal predicates. Existing admission, characteristics,
 * calculations and page cursors continue to decide the visible result. */
export async function readAjesSourceSelection(query:AjesQuery,params:Record<string,unknown>,snapshot:AjesPublicEvidenceSnapshot):Promise<SourceSelectionResult>{
 return readAjesDirectorySourceSelection(query,params,snapshot);
}

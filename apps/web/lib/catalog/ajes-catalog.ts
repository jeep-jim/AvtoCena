import {readAjesChassisDirectory} from './ajes-chassis-directory';
import {createJapanAwdTail} from './japan-awd-tail';
import {trackJapanProjection,waitForJapanProjection} from './japan-projection-ready';
import {getJapanAwdSummary,restoreJapanAwdSummary,scheduleJapanAwdSummary,type AjesDriveSummary} from './japan-awd-summary';
import {readAjesScalarCount} from './ajes-count-unavailable';
import {normalizeJapanCatalogParams} from './catalog-filter-query';
import {assertAjesJapanMarket,assertAjesJapanTable} from './ajes-access-policy';
import {createHash} from 'node:crypto';
import {readAjesCensusCount,ajesRequestedCountQuery,ajesRequestedCountQueryHash,ajesSourceScopeSupportsExactCount,AJES_CENSUS_PREDICATE_VERSION,type AjesExactCountSummary} from './ajes-census';
import {createAjesSourceCountSummary,isAjesSourceCountSummary,AJES_SOURCE_COUNT_PREDICATE_VERSION,type AjesSourceCountSummary} from './ajes-source-count';
import {captureAjesCountPricingContext} from './ajes-count-pricing-context';
import {parseCatalogSort} from './catalog-sort';
import {japanPreviewParameters} from './japan-preview-parameters';
import {readFilteredAjesPage,readPowerOrderedAjesPage,ajesPowerEvidenceEpoch,assertAjesPowerCursorEpoch} from './ajes-filtered-page';
import {resolveAjesMakeSelection} from './ajes-make-resolution';
import 'server-only';
import {resolveAjesQueryModels} from './ajes-model-resolution';
import {ajesResultFilter} from './ajes-result-filter';
import {japanPowerFilterSummary,japanUnknownPower,japanLocalPowerHp,japanSupplierPower} from './japan-source-power';
import {safePublicPricing} from './safe-public-pricing';
import {withCatalogEditorialSnapshot} from './editorial';
import {applyAjesAdmittedPricingBatch} from './ajes-admitted-pricing';
import {hasEncyclopediaCalculationEvidence} from '../encyclopedia/calculation-evidence';
import {assertCollectionEnabled} from './collection-controls';
import {headers} from 'next/headers';
import {cache} from 'react';
import {DetailReadCache} from './detail-read-cache';
import {ajesClient} from './ajes-runtime';
import {AjesUnavailable,readAjesModelDirectory,readAjesMakeDirectory} from './ajes-client';
import {readAjesPublic,cappedAjesQuery,readAjesPublicEvidenceSnapshot} from './ajes-public';
import {readAjesSourceSelection} from './ajes-source-selection';
import type {AjesSourceBodyPartitionLane} from './japan-source-selection-sql';
import {ajesCatalogQuery,ajesQuery,AjesCursorRefreshRequired} from './ajes-query';
export {ajesCatalogQuery,AjesFilterUnavailable} from './ajes-query';
import {publicOffer} from './storage';
import type {AjesCountSummary} from './ajes-count-display';
import {createAjesPipelineFailureDiagnostic,observeAjesPipeline,type AjesPipelineStage,type AjesPipelineFailureDiagnostic} from './ajes-error-response';

const sourceMakes=cache(async(table:any)=>{
 assertAjesJapanTable(table);
 await assertCollectionEnabled('ajes_japan_feed');
 return readAjesMakeDirectory(ajesClient,await cappedAjesQuery({table}),(await headers()).get('x-real-ip')||'');
});
async function resolveMake(query:ReturnType<typeof ajesCatalogQuery>){
 if(!query.make)return {query,makeDirectoryUnavailable:false};
 try{
  const directory=await sourceMakes(query.table);
  return {query:{...query,...resolveAjesMakeSelection(query.make,directory.makes)},makeDirectoryUnavailable:Boolean(directory.stale)};
 }catch{
  // An exact source selection can still return useful saved/live rows. A legacy
  // display alias cannot establish zero inventory when its directory is missing.
  return {query,makeDirectoryUnavailable:true};
 }
}
const resolvedCatalogQuery=cache(async(key:string,scope:'search'|'chassis'='search')=>{
 const params=normalizeJapanCatalogParams(JSON.parse(key));
 assertAjesJapanMarket(params.market);
 const {query,makeDirectoryUnavailable}=await resolveMake(ajesCatalogQuery(params));
 return {...await resolveAjesQueryModels(query,()=>readAjesDirectory({market:params.market,make:query.make}),undefined,scope),makeDirectoryUnavailable};
});
type AjesAvailableCountSummary=AjesExactCountSummary|AjesSourceCountSummary
 |Pick<AjesDriveSummary,'total'|'observedAt'|'stale'|'upperBound'>;
const selectionCounts=new DetailReadCache<AjesAvailableCountSummary>({maxEntries:128,maxBytes:512*1024,ttlMs:30*60000,expiresAt:value=>Date.parse(value.observedAt)+30*60000,concurrency:2,
 shouldCache:value=>!value.stale&&(value.upperBound?isAjesSourceCountSummary(value)
  :'countProof' in value&&value.total===0&&value.countProof.sourceTotal===0&&value.countProof.complete&&value.countProof.predicateVersion===AJES_CENSUS_PREDICATE_VERSION)});
const countDigest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const readAjesCountSummary=cache(async(key='{}',derivedOnly=false):Promise<AjesAvailableCountSummary|null>=>{
 const started=Date.now();
 const params=normalizeJapanCatalogParams(JSON.parse(key));
 assertAjesJapanMarket(params.market);
 await assertCollectionEnabled('ajes_japan_feed');
 const resultFilter=ajesResultFilter(params);
 // A source scalar has no delivered RUB predicate. Only the priced LIST
 // may report an exact total for this selection.
 if(resultFilter.priceFilter)return null;
 // Prefer complete local LIST coverage. A broad AWD summary may refresh
 // independently, without holding the visitor's response open for it.
 const requested=ajesRequestedCountQuery(params);
 if(requested.drive==='awd'||Object.keys(requested).some(k=>!['market','city'].includes(k))){
  const snapshot=await readAjesPublicEvidenceSnapshot();
  const epoch=ajesPowerEvidenceEpoch({runtimeSha:process.env.AVTOCENA_RELEASE_SHA,
   editorialRevision:snapshot.editorial.revision,calculationDigest:snapshot.calculationIndex?.digest??null});
  const selectionKey=ajesRequestedCountQueryHash({...requested,city:undefined});
  const requestHash=ajesRequestedCountQueryHash(params);
  const saved=requested.drive==='awd'&&!resultFilter.powerFilter?ajesClient.localAwd.get(selectionKey,epoch,requestHash):null;
  if(saved)return saved;
  // A count-only read can use the result of a real page visit. Additional
  // selectors must have their own proof, even when 4WD is still selected.
  const broad=requested.drive==='awd'&&Object.keys(requested).every(key=>['market','city','drive'].includes(key));
  // Reuse an already verified in-memory projection before disk restoration.
  const canRestore=requested.drive==='awd'||Boolean(snapshot.calculationIndex?.digest);
  let drive=canRestore?getJapanAwdSummary(params,epoch):null;
  if(canRestore&&!drive){
   await restoreJapanAwdSummary(params,epoch,snapshot);
   if(derivedOnly&&!getJapanAwdSummary(params,epoch)){
    const ready=waitForJapanProjection(epoch,requestHash,started);
    if(ready){
     await ready;
     const current=await readAjesPublicEvidenceSnapshot();
     if(ajesPowerEvidenceEpoch({runtimeSha:process.env.AVTOCENA_RELEASE_SHA,
      editorialRevision:current.editorial.revision,calculationDigest:current.calculationIndex?.digest??null})!==epoch)return null;
    }
   }
   await assertCollectionEnabled('ajes_japan_feed');
   drive=getJapanAwdSummary(params,epoch);
  }
  if(drive&&(broad||drive.driveProof?.complete===true&&drive.driveProof.evidenceEpoch===epoch
    &&drive.driveProof.requestedQueryHash===requestHash)){
   return {total:drive.total,observedAt:drive.observedAt,stale:false,upperBound:false};
  }
  if(requested.drive==='awd'){
   if(requested.make||requested.model||resultFilter.powerFilter)return null;
   // A fresh, already observed empty superset still proves an empty selection.
   const query=ajesCatalogQuery({...params,drive:undefined});
   if(!ajesSourceScopeSupportsExactCount(query))return null;
   const cached=ajesClient.peekScalar(ajesQuery({...query,aggregate:'count'},snapshot.calculationIndex).sql);
   if(cached?.total!==0||cached.stale||cached.partial||cached.upperBound||ajesClient.localAwd.hasRows(selectionKey,epoch))return null;
   const empty=await readAjesCensusCount({params,query,fields:[],snapshot,evidenceEpoch:epoch,sourceCount:cached,
    read:async()=>{throw new AjesUnavailable('census_source_snapshot_unavailable');},rate:async()=>null,
    assertCurrent:async()=>{
     const current=await readAjesPublicEvidenceSnapshot();
     if(ajesPowerEvidenceEpoch({runtimeSha:process.env.AVTOCENA_RELEASE_SHA,editorialRevision:current.editorial.revision,
      calculationDigest:current.calculationIndex?.digest??null})!==epoch)throw new AjesCursorRefreshRequired();
    }});
   // The independent LIST may have finished while the evidence was checked.
   return ajesClient.localAwd.hasRows(selectionKey,epoch)?null:empty;
  }
 }
 // Mounted renewal may read only a previously verified local projection.
 // Its polling must not fall through to the ordinary supplier scalar reader.
 if(derivedOnly)return null;
 const resolved=await resolvedCatalogQuery(JSON.stringify(params));
 const directoryComplete=!resolved.modelDirectoryUnavailable&&!resolved.makeDirectoryUnavailable;
 const q={...resolved.query};delete q.page;delete q.pageSize;delete q.sort;
 // Drive is entirely local and does not narrow the ordinary source SQL.
 // Its source superset can prove zero, but a positive scalar cannot count it.
 const sourceScopeQuery=q.drive?{...q,drive:undefined}:q;
 const sourceScopeComplete=directoryComplete&&ajesSourceScopeSupportsExactCount(sourceScopeQuery);
 const snapshot=await readAjesPublicEvidenceSnapshot();
 const sourceDefinition=ajesQuery({...q,aggregate:'count'},snapshot.calculationIndex).sql;
 const local=ajesPowerEvidenceEpoch({runtimeSha:process.env.AVTOCENA_RELEASE_SHA,
  editorialRevision:snapshot.editorial.revision,calculationDigest:snapshot.calculationIndex?.digest??null});
 const evidenceEpoch=countDigest([AJES_SOURCE_COUNT_PREDICATE_VERSION,AJES_CENSUS_PREDICATE_VERSION,local]);
 const assertCurrent=async()=>{
  const current=await readAjesPublicEvidenceSnapshot();
  if(ajesPowerEvidenceEpoch({runtimeSha:process.env.AVTOCENA_RELEASE_SHA,editorialRevision:current.editorial.revision,
   calculationDigest:current.calculationIndex?.digest??null})!==local)throw new AjesCursorRefreshRequired();
  if(ajesQuery({...q,aggregate:'count'},current.calculationIndex).sql!==sourceDefinition)throw new AjesCursorRefreshRequired();
 };
 const binding={requestedQueryHash:ajesRequestedCountQueryHash(params),
  sourceQueryHash:createHash('sha256').update(sourceDefinition).digest('hex'),evidenceEpoch,sourceScopeComplete,directoryComplete};
 const cacheKey=countDigest([ajesRequestedCountQuery(params),sourceDefinition,evidenceEpoch,sourceScopeComplete,directoryComplete]);
 const ip=(await headers()).get('x-real-ip')||'';
 const result=await selectionCounts.get(cacheKey,async()=>{
  // The ordinary reader already preserves exact requested COUNT responses with
  // their source date. It owns fresh reuse and permitted retained recovery; no
  // schema LIST, GROUP walk or per-ID correction is needed for this scalar.
  const sourceQuery=await cappedAjesQuery({...q,aggregate:'count'});
  const sourceCount=await readAjesScalarCount(()=>ajesClient.read(sourceQuery,ip),{queryHash:binding.sourceQueryHash,table:q.table??'stats'});
  let candidate:AjesSourceCountSummary;
  try{candidate=createAjesSourceCountSummary(sourceCount,binding);}
  catch{throw new AjesUnavailable('census_source_count_unavailable');}
  await assertCurrent();
  if(candidate.total!==0||candidate.stale||!sourceScopeComplete)return candidate;
  // Only a fresh zero over a complete candidate superset proves admitted zero.
  // Positive source totals remain separately labelled candidate evidence.
  return readAjesCensusCount({params:{...params,market:'japan'},query:sourceScopeQuery,fields:[],snapshot,evidenceEpoch,sourceCount,
   read:async()=>{throw new AjesUnavailable('census_source_snapshot_unavailable');},rate:async()=>null,assertCurrent});
 },ip+'\0'+cacheKey);
 await assertCurrent();
 return (q.drive||resultFilter.hideSanctioned)&&result.upperBound?null:result;
});
export const readAjesCount=cache(async(key='{}'):Promise<number|null> => (await readAjesCountSummary(key))?.total??null);
const directories=new DetailReadCache<any>({maxEntries:16,maxBytes:4*1024*1024,ttlMs:30*60000,concurrency:2,shouldCache:value=>!value.stale});
export const readAjesMakes=cache(async(key='{}')=>{
 const params=normalizeJapanCatalogParams(JSON.parse(key));assertAjesJapanMarket(params.market);
 const {query:q,makeDirectoryUnavailable}=await resolveMake(ajesCatalogQuery(params));delete q.page;delete q.pageSize;delete q.sort;
 const result=await readAjesMakeDirectory(ajesClient,await cappedAjesQuery(q),(await headers()).get('x-real-ip')||'');
 return makeDirectoryUnavailable?{...result,stale:true}:result;
});
export async function readAjesDirectory(params:Record<string,unknown>={}){
 assertAjesJapanMarket(params.market);
 params=normalizeJapanCatalogParams(params);
 const {query:q,makeDirectoryUnavailable}=await resolveMake(ajesCatalogQuery(params));delete q.page;delete q.pageSize;delete q.sort;
 await assertCollectionEnabled('ajes_japan_feed');
 const ip=(await headers()).get('x-real-ip')||'',key=JSON.stringify(q);
 const result=await directories.get(key,async()=>{
  const result=await readAjesModelDirectory(ajesClient,await cappedAjesQuery(q),ip);
  return makeDirectoryUnavailable?{...result,stale:true}:result;
 },ip+'\0'+key) as Awaited<ReturnType<typeof readAjesModelDirectory>>;
 return makeDirectoryUnavailable?{...result,stale:true}:result;
}
/** Names only for a selected Japanese model; unrelated filters do not hide
 * available chassis alternatives, and opening other markets never reads AJ. */
export async function readAjesChassis(params:Record<string,unknown>){
 assertAjesJapanMarket(params.market);
 params=normalizeJapanCatalogParams(params);
 const selection={market:'japan',make:params.make,model:params.model};
 ajesQuery({...ajesCatalogQuery(selection),aggregate:'chassis'});
 await assertCollectionEnabled('ajes_japan_feed');
 const resolved=await resolvedCatalogQuery(JSON.stringify(selection),'chassis');
 const q={...resolved.query};delete q.page;delete q.pageSize;delete q.sort;
 const result=await readAjesChassisDirectory(ajesClient,await cappedAjesQuery(q),(await headers()).get('x-real-ip')||'');
 await assertCollectionEnabled('ajes_japan_feed');
 return resolved.modelDirectoryUnavailable||resolved.makeDirectoryUnavailable?{...result,stale:true,complete:false}:result;
}
/** Related Japanese offers use the same source names as the catalogue. Keep
 * the full records here so admission/pricing can run before public projection.
 */
export async function readAjesResolvedPublic(params:Record<string,unknown>,options:Parameters<typeof readAjesPublic>[1]={}){
 assertAjesJapanMarket(params.market);
 params=normalizeJapanCatalogParams(params);
 const {query,modelDirectoryUnavailable,makeDirectoryUnavailable}=await resolvedCatalogQuery(JSON.stringify(params));
 const directoryUnavailable=modelDirectoryUnavailable||makeDirectoryUnavailable;
 const result=await readAjesPublic(query,options);
 if(directoryUnavailable&&!result.items.length)throw Object.assign(new AjesUnavailable('directory_unavailable'),result.sourceReceipt?{sourceReceipt:result.sourceReceipt}:{});
 return {...result,...(directoryUnavailable?{partial:true}:{})};
}
export async function readAjesCatalogPage(params:Record<string,unknown>,measure?:(stage:string,ms:number)=>void,options:{includeCount?:boolean;shareDriveWindow?:boolean;streamDriveSummary?:boolean;scheduleDriveSummary?:boolean;onFailure?:(diagnostic:AjesPipelineFailureDiagnostic)=>unknown}={}){
 let pipelineStage:AjesPipelineStage='query_resolution';
 try{
 assertAjesJapanMarket(params.market);
 params=normalizeJapanCatalogParams(params);
 const resolveStarted=performance.now();
 const filter=ajesResultFilter(params);
 // Japan can order the complete source selection by auction FINISH. The
 // delivered estimate is still calculated for each card and is a different
 // amount; never reorder individual pages by that estimate afterwards.
 const sourcePriceOrder=Boolean(parseCatalogSort(String(params.sort||''))?.some(term=>term.startsWith('totalRub')));
 // The source order applies within each power group across every page. Keep
 // known matches before unknown power even when auction-price sorting is set;
 // the existing cursor binds this query and its local evidence epoch.
 const powerOrdered=filter.powerFilter;
 pipelineStage='evidence_snapshot';
 const evidenceSnapshot=await readAjesPublicEvidenceSnapshot();
 pipelineStage='pricing';
 const pricingContext=filter.priceFilter?await captureAjesCountPricingContext(evidenceSnapshot):undefined;
 pipelineStage='evidence_check';
 const evidenceEpoch=ajesPowerEvidenceEpoch({runtimeSha:process.env.AVTOCENA_RELEASE_SHA,
  editorialRevision:evidenceSnapshot.editorial.revision,calculationDigest:evidenceSnapshot.calculationIndex?.digest??null});
 if(powerOrdered){
  const requested=ajesCatalogQuery(params);
  const partitionCandidate=Boolean(params.bodyType||params.body)&&parseCatalogSort(requested.sort)?.length===0;
  assertAjesPowerCursorEpoch({page:requested.page||1,pageSize:requested.pageSize||24,sourcePageSize:requested.drive?48:requested.pageSize||24,after:params.after,evidenceEpoch,
   partitioned:partitionCandidate?undefined:false});
 }
 const checkEvidence=async()=>{
  pipelineStage='evidence_check';
  const current=await readAjesPublicEvidenceSnapshot();
  const changed=ajesPowerEvidenceEpoch({runtimeSha:process.env.AVTOCENA_RELEASE_SHA,editorialRevision:current.editorial.revision,
   calculationDigest:current.calculationIndex?.digest??null})!==evidenceEpoch;
  if(changed)throw new AjesCursorRefreshRequired();
 };
 const powerIdentity=(offer:any)=>JSON.stringify([japanLocalPowerHp(offer)??null,japanSupplierPower(offer)?.hp??null,japanUnknownPower(offer)]);
 pipelineStage='query_resolution';
 const {query:resolvedQuery,modelDirectoryUnavailable,makeDirectoryUnavailable}=await resolvedCatalogQuery(JSON.stringify(params));
 pipelineStage='source_selection';
 const selectedSource=await readAjesSourceSelection(resolvedQuery,params,evidenceSnapshot);
 const query=selectedSource.query;
 const selectionIncomplete=modelDirectoryUnavailable||makeDirectoryUnavailable||selectedSource.selectionIncomplete;
 const sourceScopeUnproven=!ajesSourceScopeSupportsExactCount(query.drive?{...query,drive:undefined}:query)||!selectedSource.sourceScopeComplete;
 // The ordinary Japan landing page and the local drive filter use identical
 // raw SQL except for LIMIT. Align that first window so the next drive click
 // reuses the same fresh AJ response, without prefetching a second page.
 // j4 marks this layout for both SSR and API continuation. Keep j1, legacy
 // offsets and direct numbered links at their original raw width.
 const sharedCursor=typeof params.after==='string'&&params.after.startsWith('j4.');
 const shareDriveWindow=(sharedCursor||options.shareDriveWindow===true&&!params.after&&(query.page||1)===1)
  &&params.market==='japan'&&!filter.active&&!query.drive&&query.pageSize===24
  &&Object.entries(query).every(([key,value])=>value==null||value===''||['table','page','pageSize'].includes(key));
 if(sharedCursor&&!shareDriveWindow)throw new AjesCursorRefreshRequired();
 const sourcePageSize=query.drive||shareDriveWindow?48:query.pageSize||24;
 if(sourcePageSize!==(query.pageSize||24)&&(query.page||1)!==1&&!params.after)throw new AjesCursorRefreshRequired();
 // Keep the landing window and unfiltered drive reads on one raw order.
 // Other source readers retain the legacy wire format. The public parser
 // never accepts this internal ordering option from a URL.
 const broadSource=Object.entries(query).every(([key,value])=>value==null||value===''
   ||['table','page','pageSize','drive','sort'].includes(key));
 const sourceQuery={...query,...(query.drive||shareDriveWindow?{pageSize:sourcePageSize}:{}),
   ...(broadSource&&!parseCatalogSort(query.sort)?.length?{sourceTruckTail:true as const}:{})};
 const selectedDrives=query.drive?new Set(query.drive.split('|')):null;
 // The sanctions badge and power phase use admitted specifications. When
 // prices cannot affect membership, price only the requested visible rows,
 // after the cursor has skipped the consumed prefix and retained its tail.
 const deferBroadDrivePricing=!filter.priceFilter&&(shareDriveWindow||filter.hideSanctioned
  ||query.drive==='awd'&&!filter.powerFilter
   &&Object.entries(params).every(([key,value])=>value==null||value===''||['market','drive','city','page','pageSize','after','marketPage','view','hideSanctioned'].includes(key)));
 const priceMatched=async(items:Awaited<ReturnType<typeof readAjesPublic>>['items'])=>{
  // Only newly attested auction cards need the existing delivered-preview path.
  // Leave unmatched supplier rows on their current inexpensive path.
  const matched=items.filter(v=>{if(v.powerHp!=null&&hasEncyclopediaCalculationEvidence(v))return true;try{const parameters=japanPreviewParameters(v);return parameters.powerHp!=null||parameters.vehicleCategory==='N1';}catch{return false;}});
  if(!matched.length)return items;
  const results=await applyAjesAdmittedPricingBatch(matched);
  const updated=new Map(results.map(v=>[v.id,v]));
  if(deferBroadDrivePricing&&(results.length!==matched.length||updated.size!==matched.length||matched.some(v=>!updated.has(v.id))))
   throw new AjesCursorRefreshRequired();
  return items.map(v=>updated.get(v.id)||v);
 };
 measure?.('query-resolution',performance.now()-resolveStarted);
 const startedAt=Date.now();
 const countStarted=performance.now();
 const sourceReceipts:unknown[]=[];
 // An ordinary scalar cannot authorize a LIST offset or an inferred ending.
 const readyCount=selectionIncomplete||options.includeCount===false?null:await readAjesCountSummary(JSON.stringify(params)).catch(()=>null);
 measure?.('count',performance.now()-countStarted);
 // Only the normal 48-row LIST participates, never power partitions,
 // incomplete aliases, a different local filter or unpriced budgets.
 const trackAwd=(query.drive==='awd'||shareDriveWindow)&&!filter.powerFilter&&!filter.priceFilter
  &&!selectionIncomplete&&!sourceScopeUnproven&&sourcePageSize===48&&!query.frameNumber&&!query.lotNumber;
 const broadAwd=trackAwd&&query.drive==='awd'&&!filter.hideSanctioned
  &&Object.entries(params).every(([key,value])=>value==null||value===''||['market','drive','city','page','pageSize','after','marketPage','sort','view'].includes(key));
 // The ordered power reader uses distinct known/unknown source phases.
 // Its count can be proven independently but cannot authorize a reverse
 // offset in the ordinary, unpartitioned 4WD stream.
 const filtered=!broadAwd&&!selectionIncomplete&&!filter.priceFilter&&selectedSource.sourceScopeComplete
  &&Object.entries(params).some(([key,value])=>value!=null&&value!==''&&
    !['market','city','page','pageSize','after','marketPage','sort','view','source'].includes(key));
 const scopedCount=filtered&&(options.streamDriveSummary===true||query.drive==='awd'||filter.hideSanctioned
  ||options.scheduleDriveSummary===true);
 const selectionSummary=()=>{
  if(broadAwd)return getJapanAwdSummary(params,evidenceEpoch);
  if(!scopedCount)return null;
  const result=getJapanAwdSummary(params,evidenceEpoch,resolvedQuery);
  const proof=result?.driveProof;
  return proof?.complete===true&&proof.evidenceEpoch===evidenceEpoch
    &&proof.requestedQueryHash===ajesRequestedCountQueryHash(params)?result:null;
 };
 const restoredNeedsRenewal=(broadAwd||scopedCount)
  ?await restoreJapanAwdSummary(params,evidenceEpoch,evidenceSnapshot,resolvedQuery):false;
 const driveSummary=selectionSummary();
 const streamDrive=(broadAwd||scopedCount)&&options.streamDriveSummary===true&&options.includeCount===false;
 // A normal first-page API LIST can rearm the same verified observation after
 // a restart. It does not opt into the SSR promise or change continuation IO.
 const scheduleDrive=(broadAwd||scopedCount)&&options.scheduleDriveSummary===true&&options.includeCount===false
  &&params.market==='japan'&&!params.stock
  &&(query.page||1)===1&&!params.after;
 const rawIds=new Set<string>(),acceptedIds=new Set<string>(),versions:Array<()=>boolean>=[],windows:Array<[number,number]>=[];
 let sourceMatches=true;
 let localAwd:AjesExactCountSummary|null=null;
 let localNavigation:((nextCursor:string|null,visible:number)=>ReturnType<typeof ajesClient.localAwd.navigation>)|undefined;
 const read=async(sourcePage:number,phase?:'k'|'u',lane?:AjesSourceBodyPartitionLane)=>{
  await checkEvidence();
  pipelineStage='source_read';
  let listIds:string[]|undefined,stillCurrent:()=>boolean=()=>false;
  const received=await readAjesPublic({...sourceQuery,...(sourceQuery.sourceSelection&&phase?{sourcePhase:phase}:{}),
   ...(sourceQuery.sourceBodyPartition&&lane?{sourceBodyPartitionLane:lane}:{}),page:sourcePage},{measure,evidenceSnapshot,
    onListIds:trackAwd||scopedCount?(ids,current)=>{listIds=ids;stillCurrent=current;}:undefined,onStage:stage=>{pipelineStage=stage;}}).catch(error=>{
   if(error?.sourceReceipt)sourceReceipts.push(error.sourceReceipt);
   throw error;
  });
  pipelineStage='admission_conversion';
  if(received.sourceReceipt)sourceReceipts.push(received.sourceReceipt);
  // Apply local/manual and supplier discovery filters before delivered-price previews.
  // Non-matching cars never enter the expensive customs/management pipeline.
  // Classify the same safe power that the public projection can display. A
  // rejected legacy/local value must not enter K and turn unknown afterwards.
  // The ordinary source query retains every potential local drive candidate.
  // Resolve/filter them before any delivered-price preview, while preserving
  // the raw received count for the existing bounded continuation.
  // With neither power normalization nor early pricing, filter.matches
  // below sees the same object and already checks the badge.
  const driveCandidates=received.items.filter(offer=>(!selectedDrives||selectedDrives.has(offer.drive||''))
   &&(deferBroadDrivePricing&&!filter.powerFilter||filter.matchesSanctions(offer)));
  const normalized=filter.powerFilter?driveCandidates.map(offer=>safePublicPricing(offer)):driveCandidates;
  const candidates=filter.powerFilter?normalized.filter(offer=>filter.matchesPower(offer)
   &&(!phase||japanUnknownPower(offer)===(phase==='u'))):driveCandidates;
  // Missing aliases make the selection incomplete, not a fresh LIST offset.
  // Only source partial/stale recovery stops its continuation. Keep the old
  // stale stop for an unresolved selection; retained rows cannot advance it.
  const page={...received,items:candidates,...(selectionIncomplete&&received.stale?{partial:true}:{})};
  // Deferred windows have no intervening price mutation. Validate the
  // visible batch around the actual price operation below, once per page.
  const powerBefore=!deferBroadDrivePricing&&filter.powerFilter?new Map(page.items.map(offer=>[offer.id,powerIdentity(offer)])):null;
  const membershipBefore=!deferBroadDrivePricing&&!filter.priceFilter?new Map(page.items.map(offer=>[offer.id,filter.matches(offer)])):null;
  const pricingStarted=performance.now();
  pipelineStage='pricing';
  let priced=page.items;
  if(filter.priceFilter)priced=await pricingContext!.run(()=>pricingContext!.price(page.items));
  else if(!deferBroadDrivePricing)priced=await priceMatched(page.items);
  await checkEvidence();
  pipelineStage='admission_conversion';
  if(powerBefore)priced=priced.map(offer=>safePublicPricing(offer));
  if(powerBefore&&(priced.length!==page.items.length||priced.some(offer=>!offer||powerBefore.get(offer.id)!==powerIdentity(offer))))
   throw new AjesCursorRefreshRequired();
  if(membershipBefore&&(priced.length!==page.items.length||priced.some(offer=>!offer||membershipBefore.get(offer.id)!==filter.matches(offer))))
   throw new AjesCursorRefreshRequired();
  measure?.('pricing',performance.now()-pricingStarted);
  const admitted=priced.filter(v=>v&&filter.matches(v));
  localAwd=null;localNavigation=undefined;
  if(driveSummary||streamDrive||scheduleDrive){
   // Check the raw width against this exact population, including the
   // short final window. One changed window invalidates the summary here.
   const receipt=received.sourceReceipt;
   const expected=received.received;
   if(!listIds||received.page!==sourcePage||received.pageSize!==sourcePageSize||!Number.isSafeInteger(expected)||expected<0||expected>sourcePageSize
    ||receipt?.outcome!=='fresh'||receipt.kind!=='list'||receipt.page!==sourcePage||receipt.pageSize!==sourcePageSize
    ||listIds.length!==expected||admitted.some(v=>!listIds!.includes(v.sourceOfferId)))sourceMatches=false;
   else {
    // A candidate can occur in both power phases, but only one phase
    // can admit its row. Duplicate admission invalidates the count.
    for(const id of listIds){
     const key=(phase??'')+':'+id;
     if(!id||rawIds.has(key))sourceMatches=false;rawIds.add(key);
    }
    for(const row of admitted){
     if(acceptedIds.has(row.sourceOfferId))sourceMatches=false;
     acceptedIds.add(row.sourceOfferId);
    }
    versions.push(stillCurrent);windows.push([sourcePage,expected]);
   }
  }
  if(trackAwd&&listIds&&received.page===sourcePage&&received.pageSize===48&&received.sourceReceipt?.outcome==='fresh'){
   // Re-reading a partially consumed batch must not double-count its tail.
   // Use the complete filtered batch before cursor slicing and card limits.
   const key=ajesRequestedCountQueryHash({...params,drive:'awd',city:undefined});
   const source=ajesQuery({...sourceQuery,aggregate:'count'},evidenceSnapshot.calculationIndex).sql;
   const order=ajesQuery({...sourceQuery,page:1},evidenceSnapshot.calculationIndex).sql;
   const window={page:sourcePage,ids:listIds,current:stillCurrent,received:received.received,
    observedAt:received.observedAt,partial:received.partial,stale:received.stale};
   const identity=(offer:typeof admitted[number])=>({
    id:offer.sourceOfferId,offerId:offer.id,unknownPower:japanUnknownPower(offer),
   });
   const matches=admitted.filter(offer=>offer.drive==='awd').map(identity);
   ajesClient.localAwd.observe(key,evidenceEpoch,source,order,{...window,matches});
   const selectionKey=shareDriveWindow?ajesRequestedCountQueryHash({...params,city:undefined}):key;
   if(shareDriveWindow)ajesClient.localAwd.observe(selectionKey,evidenceEpoch,source,order,{...window,matches:admitted.map(identity)});
   const requestHash=ajesRequestedCountQueryHash(params);
   localAwd=ajesClient.localAwd.get(selectionKey,evidenceEpoch,requestHash);
   if(localAwd)localNavigation=(nextCursor,visible)=>ajesClient.localAwd.navigation(selectionKey,evidenceEpoch,requestHash,{
    cursorKey:cursorQuery,pageSize:query.pageSize||24,page:query.page||1,tag:shareDriveWindow?'j4':'j1',
    after:params.after,nextCursor,visible,
   });
  }
  return {...page,items:admitted};
 };
 // Fill only the requested visible page after local admission/filtering.
 // Its cursor binds the real source batch width and any unused matched rows;
 // a 48-row supplier batch must not lose its second half on continuation.
 pipelineStage='projection';
 const cursorQuery=JSON.stringify({
  source:Object.fromEntries(Object.entries(sourceQuery).filter(([key])=>key!=='page').sort(([a],[b])=>a.localeCompare(b))),
  local:{...Object.fromEntries(['body','bodyType','budget','budgetFrom','budgetTo','hasPrice','powerFrom','powerTo','city'].map(key=>[key,String(params[key]??'')])),
   ...(filter.hideSanctioned?{hideSanctioned:'1'}:{})},
  evidenceEpoch,
  ...(query.drive?{drivePolicy:'japan-drive-local-v3'}:{}),
  pricingContext:pricingContext?.digest??null,
 });
 const initial=powerOrdered||params.after?undefined:await read(query.page||1);
 const reverseRequest=typeof params.after==='string'&&params.after.startsWith('j5.');
 if(reverseRequest&&(!broadAwd||!driveSummary))throw new AjesCursorRefreshRequired();
 const makeTail=(summary:AjesDriveSummary)=>createJapanAwdTail({cursorKey:cursorQuery,page:query.page||1,pageSize:query.pageSize||24,
  sourcePageSize,after:params.after,refresh:()=>new AjesCursorRefreshRequired(),proof:{
   total:summary.total,observedAt:summary.observedAt,sourceTotal:summary.driveProof.sourceTotal,
   coverageHash:summary.driveProof.coverageHash,
  }});
 const tail=broadAwd&&driveSummary?makeTail(driveSummary):undefined;
 let first:Awaited<ReturnType<typeof read>>|undefined=initial;
 let firstSourcePage=initial?query.page||1:undefined;
 const readPage=async(sourcePage:number,phase?:'k'|'u',lane?:AjesSourceBodyPartitionLane)=>{
  if(initial&&sourcePage===(query.page||1))return initial;
  const value=await read(sourcePage,phase,lane);
  first??=value;firstSourcePage??=sourcePage;
  pipelineStage='projection';
  return value;
 };
 pipelineStage='projection';
 const reversePage=tail?.reverse?await tail.read<Awaited<ReturnType<typeof read>>['items'][number]>({
  read:readPage,itemKey:offer=>offer.id,
 }):undefined;
 const page=reversePage??(powerOrdered?await readPowerOrderedAjesPage<Awaited<ReturnType<typeof read>>['items'][number]>({
  startedAt,page:query.page||1,pageSize:query.pageSize||24,sourcePageSize,after:params.after,evidenceEpoch,
  minimumReads:2,fillRequestedPage:true,sourceSelection:query.sourceSelection,sourceSelectionMode:query.sourceSelectionMode,sourceBodyPartition:query.sourceBodyPartition,cursorKey:cursorQuery,itemKey:offer=>offer.id,known:offer=>!japanUnknownPower(offer),read:readPage,
 }):await readFilteredAjesPage<Awaited<ReturnType<typeof read>>['items'][number]>({startedAt,page:query.page||1,pageSize:query.pageSize||24,sourcePageSize,
  after:sharedCursor?String(params.after).replace(/^j4\./,'j1.'):params.after,
  minimumReads:2,fillRequestedPage:true,sourceSelection:query.sourceSelection,sourceSelectionMode:query.sourceSelectionMode,cursorKey:cursorQuery,itemKey:offer=>offer.id,
  read:readPage}));
 // All query, width, evidence and consumed-membership checks remain in
 // readFilteredAjesPage. Only the transport tag distinguishes the layout.
 if(shareDriveWindow&&page.nextCursor)page.nextCursor=page.nextCursor.replace(/^j1\./,'j4.');
 if(deferBroadDrivePricing&&page.items.length){
  const before=page.items.map(offer=>({id:offer.id,power:filter.powerFilter?powerIdentity(offer):undefined}));
  await checkEvidence();
  const pricingStarted=performance.now();
  pipelineStage='pricing';
  const batch=await priceMatched(page.items);
  await checkEvidence();
  pipelineStage='admission_conversion';
  if(batch.length!==before.length||batch.some((offer,index)=>!offer||offer.id!==before[index].id))
   throw new AjesCursorRefreshRequired();
  const priced=filter.powerFilter?batch.map(offer=>safePublicPricing(offer)):batch;
  // Every visible row was already admitted by filter.matches, including
  // the sanctions badge. Recheck it and preserve the precise K/U power.
  if(priced.some((offer,index)=>!filter.matches(offer)||filter.powerFilter&&before[index].power!==powerIdentity(offer)))
   throw new AjesCursorRefreshRequired();
  measure?.('pricing',performance.now()-pricingStarted);
  page.items=priced;
 }
 pipelineStage='projection';
 const observedAt=page.observedAt??first!.observedAt;
 const completePage=!page.partial&&!page.stale&&!page.interrupted&&!page.scanLimited;
 // A scan budget limits the number of cards delivered on this visit,
 // not the completeness of the independent aggregate.
 const observedPage=completePage||Boolean(scopedCount&&page.scanLimited&&page.hasMore&&!page.partial&&!page.stale&&!page.interrupted);
 const observationAge=Date.now()-Date.parse(observedAt);
 // A bound drive cursor can reopen the unused tail of source batch 1.
 // Its validated full membership still proves the count on a direct page-2
 // visit. A short batch from any later source offset cannot prove a total.
 const startsAtOrigin=firstSourcePage===1&&((query.page||1)===1&&!params.after||Boolean(query.drive&&params.after));
 // A tracked LIST receipt is governed by the local proof, including its
 // veto on inconsistent source counts, superseded batches and missing IDs.
 // Never resurrect a rejected proof from the admitted cards alone.
 const singleObservation=!(trackAwd&&first?.sourceReceipt)&&!selectionIncomplete&&!sourceScopeUnproven&&!filter.powerFilter&&Boolean(evidenceSnapshot)&&startsAtOrigin
  &&page.reads===1&&completePage&&Number.isSafeInteger(first?.received)&&first!.received>=first!.items.length
  &&first!.received<sourcePageSize&&observationAge>=0&&observationAge<30*60000
  &&first!.items.every(offer=>typeof offer.id==='string'&&offer.id.length>0)&&new Set(first!.items.map(offer=>offer.id)).size===first!.items.length;
 // A later short batch alone proves nothing. A separate local proof requires
 // contiguous pages, distinct raw IDs and independently cached coverage.
 const verified=(value:AjesExactCountSummary|null)=>completePage&&value&&value.total>=page.items.length?value:null;
 const local=verified(localAwd);
 const navigation=reversePage?.japanNavigation??tail?.navigation(page);
 const matchesList=(summary:AjesDriveSummary,links:typeof navigation)=>{
  const age=Date.now()-Date.parse(observedAt);
  if(!observedPage||!sourceMatches||!(age>=0&&age<30*60000)||windows.length!==page.reads
   ||!versions.every(valid=>valid())||summary.total<acceptedIds.size||summary.total<page.items.length)return false;
  if(!powerOrdered&&!query.sourceSelection&&!query.sourceBodyPartition&&!query.sourceModelCandidates
    &&!windows.every(([pos,n])=>n===Math.max(0,Math.min(sourcePageSize,summary.driveProof.sourceTotal-(pos-1)*sourcePageSize))))return false;
  if(scopedCount){
   if((query.page||1)===1&&!params.after&&!page.hasMore&&summary.total!==page.items.length)return false;
   return summary.total<=summary.driveProof.sourceTotal;
  }
  return Boolean(links||(query.page||1)===1&&summary.total===page.items.length&&!page.hasMore);
 };
 const current=driveSummary?selectionSummary():null;
 const confirmed=current&&driveSummary&&current.total===driveSummary.total&&current.observedAt===driveSummary.observedAt
  &&current.driveProof.sourceTotal===driveSummary.driveProof.sourceTotal&&current.driveProof.coverageHash===driveSummary.driveProof.coverageHash
  &&matchesList(current,navigation)?current:null;
 if(reverseRequest&&(!confirmed||local&&local.total!==confirmed.total))throw new AjesCursorRefreshRequired();
 // Only the public count travels with cards or the late RSC update.
 // Never copy the private proof, including fields added in future versions.
 const publicDrive=(value:AjesDriveSummary)=>({
  total:value.total,observedAt:value.observedAt,stale:false,upperBound:false,
 } as const);
 const summary=local??(confirmed?publicDrive(confirmed):null)??(trackAwd&&query.drive==='awd'?null:readyCount);
 // A complete short source batch can contain more matches than one visible
 // page. Count all its admitted matches, including the cursor's unused tail.
 const exact=singleObservation?first!.items.length:summary&&!summary.upperBound&&!summary.stale
  &&summary.total>=page.items.length?summary.total:null;
 const japanNavigation=completePage&&exact!==null?(localNavigation?.(page.nextCursor,page.items.length)
  ??(confirmed?.total===exact?navigation:undefined)):undefined;
 if(japanNavigation&&japanNavigation.pageCount===(query.page||1)){
  // A completely covered tail can contain only rejected rows.
  page.hasMore=false;page.nextCursor=null;
 }
 const countSummary=singleObservation?{total:first!.items.length,upperBound:false,stale:false,observedAt}:summary;
 // A chosen source order belongs to the complete query, including subsequent
 // pages. Appending never moves earlier cars or starts a new price range.
 // With a power filter, that same source order is retained within K then U.
 // Bind the visitor's city only to this final projection, never the shared
 // supplier page or the saved city-neutral calculation.
 const city=Array.isArray(params.city)?params.city[0]:params.city;
 const deliveryCity=typeof city==='string'?city.trim().slice(0,100):'';
 const items=await withCatalogEditorialSnapshot(evidenceSnapshot.editorial,async()=>page.items.map((offer:any)=>{
  const dto=publicOffer(offer);
  const projected=deliveryCity?{...dto,deliveryCity}:dto;
  if(filter.powerFilter&&powerIdentity(projected)!==powerIdentity(offer))throw new AjesCursorRefreshRequired();
  const auctionPrice=Number(offer.operational?.raw?.finalPriceJpy);
  return sourcePriceOrder&&Number.isFinite(auctionPrice)&&auctionPrice>0
   ?{...projected,japanAuctionPriceJpy:auctionPrice,japanCatalogPriceOrder:'auction' as const}:projected;
 }));
 // The catalogue sends the cards immediately. Only the SSR caller opts
 // into a second, streamed value. API JSON never carries a pending promise.
 const onReady=async()=>{
  await checkEvidence();
  const summary=selectionSummary();
  if(!summary)return null;
  const links=broadAwd?makeTail(summary)?.navigation(page):undefined;
  return matchesList(summary,links)?{summary:publicDrive(summary),navigation:links}:null;
 };
 let pendingDrive:ReturnType<typeof onReady>|undefined;
 // A verified ordinary LIST may rearm a restored observation using this
 // visitor and the original source date. Young hits do not call the source.
 const renew=confirmed&&(query.page||1)===1&&!params.after
  &&(restoredNeedsRenewal||Date.now()-Date.parse(confirmed.observedAt)>=15*60_000);
 const scheduleVerified=scheduleDrive&&sourceMatches&&versions.length===page.reads&&versions.length>0
  &&versions.every(valid=>valid())&&observationAge>=0&&observationAge<30*60_000;
 if((broadAwd||scopedCount&&(streamDrive||scheduleVerified)&&sourceMatches&&versions.length>0)
   &&options.includeCount===false&&(!driveSummary||renew)&&!local&&!singleObservation&&observedPage){
  const scheduled=scheduleJapanAwdSummary(params,evidenceEpoch,evidenceSnapshot,(await headers()).get('x-real-ip')||'',resolvedQuery);
  if(!driveSummary)trackJapanProjection(evidenceEpoch,ajesRequestedCountQueryHash(params),Promise.resolve(scheduled));
  if(!driveSummary&&streamDrive&&sourceMatches&&versions.length){
   pendingDrive=Promise.resolve(scheduled).then(onReady).catch(()=>null);
  }else void Promise.resolve(scheduled).catch(()=>{});
 }
 // Count scope and transport completeness are separate facts. A completed
 // filtered source request is not an outage merely because enrichment can
 // change some local values; do not turn its ordinary empty state into an error.
 return {...first,...page,...(pendingDrive?{pendingDrive}:{}),partial:page.partial||selectionIncomplete,selectionIncomplete,sourceScopeComplete:!sourceScopeUnproven,
  ...(selectedSource.diagnostic?{sourceSelectionDiagnostic:selectedSource.diagnostic}:{}),
  page:query.page||1,pageSize:query.pageSize||24,observedAt,filteredByPage:filter.active,total:exact,countSummary,...(japanNavigation?{japanNavigation}:{}),...(filter.powerFilter?{powerFilterSummary:japanPowerFilterSummary(items)}:{}),items,generationId:observedAt,sourceReceipts};
 }catch(error){
  try{if(options.onFailure)observeAjesPipeline(options.onFailure,createAjesPipelineFailureDiagnostic(pipelineStage,error));}catch{}
  throw error;
 }
}
/** Add once to totals built from the separate local inventory. A failure is not zero inventory. */
export async function withAjesCount<T extends {total:number;marketCounts?:Record<string,number>;independentChina?:boolean}>(value:T,params:Record<string,unknown>={}):Promise<T & {countIncomplete?:boolean;marketCountInfo:Record<string,AjesCountSummary|null>}>{
 let result:T & {countIncomplete?:boolean;marketCountInfo:Record<string,AjesCountSummary|null>}={...value,marketCountInfo:{}};
 if(params.market&&params.market!=='japan')return result;
 try{await assertCollectionEnabled('ajes_japan_feed');}catch{return result;}
 const count=await readAjesCountSummary(JSON.stringify({...params,market:'japan'})).catch(()=>null);
 result.marketCountInfo.japan=count;
 if(count)result={...result,total:result.total+count.total,marketCounts:{...result.marketCounts,japan:(result.marketCounts?.japan||0)+count.total}};
 if(!count||count.stale||count.upperBound)result.countIncomplete=true;
 return result;
}

import {createHash} from 'node:crypto';
import {parserSourceRoot,parserProviderSourceRoot} from './parser-source-storage.mjs';
import {AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256,AUTOPAPA_CYCLE_PROVIDER_SCOPE_SHA256} from './georgia-autopapa-provider-source.mjs';
import {AUTOPAPA_QUEUE_FULL_RETRY_POLICY} from './georgia-provider-capture.mjs';

export const GEORGIA_HOST_SOURCE_IDS=Object.freeze(['autopapa_georgia_open','myauto_georgia_list']);
export const GEORGIA_HOST_NODE_VERSION='v24.22.3';
export const GEORGIA_HOST_CAPTURE_MS=330*60*1000;
export const GEORGIA_HOST_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-complete-source.yml@refs/heads/main';
export const GEORGIA_HOST_MARKER='.github/market-runs/catalog-next-georgia-complete-source.json';
export const GEORGIA_HOST_OPERATION='collect-complete-georgia-saved-source-v1';
export const GEORGIA_HOST_CYCLE_PROFILE=Object.freeze({workflow:'jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-cycle.yml@refs/heads/main',
 job:'cycle',marker:'.github/market-runs/catalog-next-georgia-cycle.json',operation:'cycle-georgia-saved-catalog-v1'});
export const GEORGIA_HOST_AUTOPAPA_PROFILE=Object.freeze({workflow:'jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-autopapa-source.yml@refs/heads/main',
 job:'collect',marker:'.github/market-runs/catalog-next-georgia-autopapa-source.json',operation:'collect-georgia-autopapa-saved-source-v1'});
// Version2 adds exactly one capture mode under the existing cycle lease. The
// host captures AutoPapa only; retained MyAuto/adoption remain runner concerns.
export const GEORGIA_HOST_AUTOPAPA_CYCLE_MODE='autopapa-only-v1';
export const GEORGIA_HOST_FILE_NAMES=Object.freeze(['node','worker.mjs','autopapa.py','myauto.py']);
export const GEORGIA_HOST_FILE_LIMITS=Object.freeze([192*1024*1024,2*1024*1024,128*1024,128*1024]);
export const georgiaHostHash=bytes=>createHash('sha256').update(bytes).digest('hex');
export const georgiaHostExact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)
 &&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
export const georgiaHostSame=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const georgiaHostNeed=(value,code)=>{if(!value)throw Error('georgia_host_source_'+code);};
export const georgiaHostNatural=value=>Number.isSafeInteger(value)&&value>=0;
export const georgiaHostDigest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const sha=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const need=georgiaHostNeed,same=georgiaHostSame,exact=georgiaHostExact,natural=georgiaHostNatural;
export const georgiaHostIsAutoPapaCycle=binding=>binding?.version===2
 &&binding.captureMode===GEORGIA_HOST_AUTOPAPA_CYCLE_MODE&&binding.workflow===GEORGIA_HOST_CYCLE_PROFILE.workflow;
export const georgiaHostIsAutoPapa=binding=>binding?.workflow===GEORGIA_HOST_AUTOPAPA_PROFILE.workflow||georgiaHostIsAutoPapaCycle(binding);
export const georgiaHostSourceIds=binding=>georgiaHostIsAutoPapa(binding)?GEORGIA_HOST_SOURCE_IDS.slice(0,1):GEORGIA_HOST_SOURCE_IDS;
export const georgiaHostFileNames=binding=>georgiaHostIsAutoPapa(binding)?GEORGIA_HOST_FILE_NAMES.slice(0,3):GEORGIA_HOST_FILE_NAMES;

export function validateGeorgiaHostBinding(value){
 const providerCycle=value?.version===2;
 need(exact(value,['version',...(providerCycle?['captureMode']:[]),'identity','invocation','workflow','job','operation','nodeVersion','sourceManifestSha256','files'])
  &&(value.version===1||providerCycle&&georgiaHostIsAutoPapaCycle(value))
  &&value.nodeVersion===GEORGIA_HOST_NODE_VERSION&&georgiaHostDigest(value.sourceManifestSha256),'binding');
 const {identity,invocation}=value;parserSourceRoot('georgia',identity);
 need(identity.attempt==='1'&&sha(identity.revision)&&invocation?.version===1&&invocation.sourceSha===identity.revision
  &&sha(invocation.approvedSourceSha),'native_binding');
 if(value.workflow===GEORGIA_HOST_WORKFLOW||value.workflow===GEORGIA_HOST_AUTOPAPA_PROFILE.workflow){
  const operation=value.workflow===GEORGIA_HOST_AUTOPAPA_PROFILE.workflow?GEORGIA_HOST_AUTOPAPA_PROFILE.operation:GEORGIA_HOST_OPERATION;
  const marker=value.workflow===GEORGIA_HOST_AUTOPAPA_PROFILE.workflow?GEORGIA_HOST_AUTOPAPA_PROFILE.marker:GEORGIA_HOST_MARKER;
  need(value.job==='collect'&&value.operation===operation
   &&exact(invocation,['version','event','sourceSha','approvedSourceSha','markerPath'])&&invocation.event==='push'
   &&invocation.approvedSourceSha!==invocation.sourceSha&&invocation.markerPath===marker,'native_binding');
 }else{
  need(value.workflow===GEORGIA_HOST_CYCLE_PROFILE.workflow&&value.job===GEORGIA_HOST_CYCLE_PROFILE.job
   &&value.operation===GEORGIA_HOST_CYCLE_PROFILE.operation&&invocation.action==='cycle','cycle_binding');
  if(invocation.event==='schedule')need(exact(invocation,['version','event','sourceSha','approvedSourceSha','action'])
   &&invocation.approvedSourceSha===invocation.sourceSha,'cycle_binding');
  else if(invocation.event==='workflow_dispatch')need(exact(invocation,['version','event','sourceSha','approvedSourceSha','markerPath','action'])
   &&invocation.markerPath===null&&invocation.approvedSourceSha===invocation.sourceSha,'cycle_binding');
  else need(invocation.event==='push'&&exact(invocation,['version','event','sourceSha','approvedSourceSha','markerPath','action'])
   &&invocation.markerPath===GEORGIA_HOST_CYCLE_PROFILE.marker&&invocation.approvedSourceSha!==invocation.sourceSha,'cycle_binding');
 }
 const names=georgiaHostFileNames(value);
 need(Array.isArray(value.files)&&value.files.length===names.length&&value.files.every((file,index)=>exact(file,['name','bytes','sha256'])
  &&file.name===names[index]&&Number.isSafeInteger(file.bytes)&&file.bytes>0
  &&file.bytes<=GEORGIA_HOST_FILE_LIMITS[index]&&georgiaHostDigest(file.sha256)),'package_files');
 return value;
}

/** A provider-only proof is deliberately incompatible with the complete-market
 * result. Its real owner/root/hash may be reviewed later; this grants no
 * automatic adoption, publication, withdrawal, state or deletion authority. */
export function validateGeorgiaHostAutoPapa(source,inventory,identity,binding){
 const scopes=binding===undefined?[AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256,AUTOPAPA_CYCLE_PROVIDER_SCOPE_SHA256]
  :[georgiaHostIsAutoPapaCycle(binding)?AUTOPAPA_CYCLE_PROVIDER_SCOPE_SHA256:AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256];
 const id=GEORGIA_HOST_SOURCE_IDS[0],root=parserProviderSourceRoot('georgia',identity,id);
 need(source?.version===2&&source.kind==='georgia-saved-provider-source-v2'&&source.market==='georgia'
  &&same(source.identity,identity)&&source.sourceRoot===root&&source.captureComplete===true
  &&source.marketCoverageComplete===false&&source.sourceCompleteness===false
  &&source.publicationAuthority===false&&source.withdrawalAuthority===false&&same(source.requiredSourceIds,GEORGIA_HOST_SOURCE_IDS)
  &&natural(source.sourceCount)&&[source.sourceStartedAt,source.sourceObservedAt,source.sourceFinishedAt].every(iso)
  &&source.sourceStartedAt<=source.sourceObservedAt&&source.sourceObservedAt<=source.sourceFinishedAt
  &&exact(source.collection,['key','bytes','sha256'])&&source.collection.key===root+'collection.json'
  &&Number.isSafeInteger(source.collection.bytes)&&source.collection.bytes>0&&georgiaHostDigest(source.collection.sha256)
  &&Array.isArray(source.providers)&&source.providers.length===2,'autopapa_result');
 const [provider,missing]=source.providers,proof=provider?.paginationProof;
 need(provider?.sourceId===id&&provider.status==='captured_complete'&&provider.sourceCount===source.sourceCount
  &&Number.isSafeInteger(provider.pageCount)&&provider.pageCount>0&&natural(provider.rawRows)&&provider.rawRows>=provider.sourceCount
  &&same(missing,{sourceId:GEORGIA_HOST_SOURCE_IDS[1],status:'not_collected',sourceCount:null,pageCount:null,rawRows:null,paginationProof:null})
  &&proof?.version===1&&proof.kind==='autopapa-observed-next-chain-proof-v2'&&scopes.includes(proof.scopeSha256)
  &&same(proof.retryPolicy,AUTOPAPA_QUEUE_FULL_RETRY_POLICY)&&source.paginationProof?.scopeSha256===proof.scopeSha256
  &&proof.pageCount===provider.pageCount&&Number.isSafeInteger(proof.requestCount)&&proof.requestCount>=proof.pageCount
  &&proof.rawRows===provider.rawRows&&proof.uniqueSourceIds===provider.sourceCount&&proof.firstPage===1&&proof.terminalPage===provider.pageCount
  &&proof.terminalReachedAllAdvertisedPages===true&&proof.fixedRequestScope===true&&proof.continuousObservedNext===true
  &&proof.terminalPagerProven===true&&proof.allCanonicalRowsAccountedFor===true&&proof.upstreamAtomicSnapshot===false
  &&same(source.paginationProof?.providers,source.providers),'autopapa_proof');
 need(exact(inventory,['version','kind','identity','sourceId','sourceRoot','collectionSha256','sourceCount','sourceObservedAt','pageCount',
  'requestCount','objectCount','captureComplete','marketCoverageComplete','deletionAuthority'])
  &&inventory.version===1&&inventory.kind==='georgia-autopapa-verified-provider-inventory-v1'&&same(inventory.identity,identity)
  &&inventory.sourceId===id&&inventory.sourceRoot===root&&inventory.collectionSha256===source.collection.sha256
  &&inventory.sourceCount===source.sourceCount&&inventory.sourceObservedAt===source.sourceObservedAt
  &&inventory.pageCount===provider.pageCount&&inventory.requestCount===proof.requestCount
  &&inventory.objectCount===2+2*proof.requestCount&&inventory.captureComplete===true&&inventory.marketCoverageComplete===false
  &&inventory.deletionAuthority===false,'autopapa_inventory');
 return {sourceId:id,sourceCount:source.sourceCount,pageCount:provider.pageCount,requestCount:proof.requestCount,rawRows:provider.rawRows,
  sourceStartedAt:source.sourceStartedAt,sourceObservedAt:source.sourceObservedAt,sourceFinishedAt:source.sourceFinishedAt,
  verifiedSourceObjects:inventory.objectCount,providers:structuredClone(source.providers),
  sourceReference:{sourceId:id,identity:structuredClone(identity),sourceRoot:root,collectionSha256:source.collection.sha256}};
}

export function validateGeorgiaHostComplete(source,inventory,identity){
 const root=parserSourceRoot('georgia',identity),ids=GEORGIA_HOST_SOURCE_IDS;
 need(source?.market==='georgia'&&same(source.identity,identity)&&source.sourceRoot===root
  &&source.captureComplete===true&&source.marketCoverageComplete===true&&same(source.requiredSourceIds,ids)
  &&natural(source.sourceCount)&&Number.isSafeInteger(source.totalPageCount)&&source.totalPageCount>=2
  &&[source.sourceStartedAt,source.sourceObservedAt,source.sourceFinishedAt].every(iso)
  &&source.sourceStartedAt<=source.sourceObservedAt&&source.sourceObservedAt<=source.sourceFinishedAt
  &&source.collection?.key===root+'collection.json'&&georgiaHostDigest(source.collection.sha256)
  &&Number.isSafeInteger(source.collection.bytes)&&source.collection.bytes>0
  &&Array.isArray(source.providerReferences)&&source.providerReferences.length===2
  &&Array.isArray(source.providers)&&source.providers.length===2,'complete_result');
 let count=0,pages=0;
 for(const [index,id]of ids.entries()){
  const ref=source.providerReferences[index],provider=source.providers[index];
  need(exact(ref,['sourceId','identity','sourceRoot','collectionSha256'])&&ref.sourceId===id&&same(ref.identity,identity)
   &&ref.sourceRoot===parserProviderSourceRoot('georgia',identity,id)&&georgiaHostDigest(ref.collectionSha256)
   &&provider?.sourceId===id&&provider.status==='captured_complete'&&same(provider.providerReference,ref)
   &&natural(provider.sourceCount)&&Number.isSafeInteger(provider.pageCount)&&provider.pageCount>0&&natural(provider.rawRows),'provider_complete');
  count+=provider.sourceCount;pages+=provider.pageCount;
 }
 need(count===source.sourceCount&&pages===source.totalPageCount&&inventory?.deletionAuthority===false
  &&inventory.sourceRoot===root&&same(inventory.identity,identity)&&inventory.collectionSha256===source.collection.sha256
  &&inventory.captureComplete===true&&inventory.marketCoverageComplete===true&&inventory.sourceCount===count
  &&inventory.sourceObservedAt===source.sourceObservedAt&&same(inventory.providerReferences,source.providerReferences)
  &&natural(inventory.objectCount)&&inventory.objectCount>=6+2*pages,'verified_inventory');
 return {sourceCount:count,pageCount:pages,sourceStartedAt:source.sourceStartedAt,sourceObservedAt:source.sourceObservedAt,
  sourceFinishedAt:source.sourceFinishedAt,verifiedSourceObjects:inventory.objectCount,
  providers:source.providers.map(row=>({sourceId:row.sourceId,status:row.status,sourceCount:row.sourceCount,pageCount:row.pageCount,
   rawRows:row.rawRows,sourceStartedAt:row.sourceStartedAt,sourceObservedAt:row.sourceObservedAt,sourceFinishedAt:row.sourceFinishedAt})),
  sourceReference:{identity:structuredClone(identity),collectionSha256:source.collection.sha256,sourceObservedAt:source.sourceObservedAt,
   sourceCount:count,providerReferences:structuredClone(source.providerReferences)}};
}

export function georgiaHostProgress(value){
 const row={phase:'georgia_source_progress'};
 if(GEORGIA_HOST_SOURCE_IDS.includes(value?.sourceId))row.sourceId=value.sourceId;
 for(const key of ['sequence','pageNumber','pageCount','sourceCount','rawRows','sourceRequests','providerSessions','httpStatus','attemptNumber','canonicalRows'])
  if(natural(value?.[key]))row[key]=value[key];
 if(value?.nextPage===null||Number.isSafeInteger(value?.nextPage)&&value.nextPage>0)row.nextPage=value.nextPage;
 if(value?.failure===null||typeof value?.failure==='string'&&/^georgia_[a-z0-9_]{1,120}$/.test(value.failure))row.failure=value.failure;
 if(exact(value?.retry,['allowed','delayMs','reason'])&&typeof value.retry.allowed==='boolean'
  &&(value.retry.delayMs===null||natural(value.retry.delayMs))&&['transport_unverified','redirect_not_followed','http_not_retryable',
   'challenge_or_unrecognized_encoding','bounded_transient_retry','bounded_exact_queue_full_retry','attempts_exhausted','page_complete','unrecognized_success_body'].includes(value.retry.reason))
  row.retry=structuredClone(value.retry);
 if(value?.stages&&typeof value.stages==='object'){
  const stages={};for(const key of ['sourceRequestedAt','sourceReceivedAt','requestedAt','receivedAt','rawVerifiedAt','parsedAt','receiptVerifiedAt'])
   if(iso(value.stages[key]))stages[key]=value.stages[key];
  if(Object.keys(stages).length)row.stages=stages;
 }
 return row;
}
export function georgiaHostSafeError(error){
 return /^(?:georgia_[a-z0-9_]+|parser_(?:source_storage|storage|market_reg|state)_[a-z0-9_]+|readonly_invocation_[a-z0-9_]+)$/.test(error?.message??'')
  &&error.message.length<=180?error.message:'georgia_host_source_failed';
}

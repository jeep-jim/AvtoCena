import {createHash} from 'node:crypto';
import {parserSourceRoot,parserProviderSourceRoot} from './parser-source-storage.mjs';

export const GEORGIA_PRESERVING_KIND='georgia-provider-preserving-source-v2';
export const GEORGIA_RETAINED_BASELINE_KIND='georgia-retained-published-provider-v1';
export const GEORGIA_PRESERVING_IDS=Object.freeze(['autopapa_georgia_open','myauto_georgia_list']);
const [AUTO,MY]=GEORGIA_PRESERVING_IDS,SHA=/^[a-f0-9]{64}$/;
const hash=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_preserving_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0,positive=value=>natural(value)&&value>0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const exact=(v,keys)=>object(v)&&Object.keys(v).length===keys.length&&keys.every(key=>Object.hasOwn(v,key));
export function checkedGeorgiaRetainedBaseline(value){
 need(exact(value,['version','kind','sourceId','rowCount','snapshotUpdatedAt','sourceObservedAt','availability',
  'publishedManifestSha256','publishedMarketEntrySha256','retainedRowsSha256','objectInventorySha256','objectCount',
  'verifiedAt','upstreamComplete','storageReadbackVerified'])&&value.version===1&&value.kind===GEORGIA_RETAINED_BASELINE_KIND
  &&value.sourceId===MY&&natural(value.rowCount)&&positive(value.objectCount)&&iso(value.verifiedAt)
  &&value.upstreamComplete===false&&value.storageReadbackVerified===true
  &&['publishedManifestSha256','retainedRowsSha256','objectInventorySha256'].every(key=>SHA.test(value[key]??'')),'retained_baseline');
 need(value.sourceObservedAt===null||iso(value.sourceObservedAt)&&value.sourceObservedAt<=value.verifiedAt,'retained_observation');
 if(value.availability==='published_provider_available')need(value.rowCount>0&&iso(value.snapshotUpdatedAt)
  &&SHA.test(value.publishedMarketEntrySha256??''),'retained_available');
 else{need(value.rowCount===0&&value.sourceObservedAt===null&&value.retainedRowsSha256===hash('[]'),'retained_empty');
  if(value.availability==='published_provider_empty')need(iso(value.snapshotUpdatedAt)&&SHA.test(value.publishedMarketEntrySha256??''),'retained_empty');
  else need(value.availability==='published_georgia_absent'&&value.snapshotUpdatedAt===null&&value.publishedMarketEntrySha256===null,'retained_absent');}
 need(value.snapshotUpdatedAt===null||value.snapshotUpdatedAt<=value.verifiedAt,'retained_chronology');return value;
}
export function preservingBaselineFromSummary(summary){
 need(summary?.completed===true&&summary.privateBucketVerified===true&&summary.baselineStable===true
  &&summary.publishedManifestPresent===true,'published_baseline_unavailable');
 return checkedGeorgiaRetainedBaseline({version:1,kind:GEORGIA_RETAINED_BASELINE_KIND,sourceId:MY,rowCount:summary.publishedProviderRows,
  snapshotUpdatedAt:summary.publishedMarketUpdatedAt,sourceObservedAt:summary.providerObservedAt,availability:summary.availability,
  publishedManifestSha256:summary.publishedManifestSha256,publishedMarketEntrySha256:summary.publishedMarketEntrySha256,
  retainedRowsSha256:summary.retainedRowsSha256,objectInventorySha256:summary.objectInventorySha256,objectCount:summary.objectCount,
  verifiedAt:summary.checkedAt,upstreamComplete:false,storageReadbackVerified:true});
}
export function isGeorgiaProviderPreservingSource(value){return value?.version===2&&value.kind===GEORGIA_PRESERVING_KIND;}
export function georgiaProviderPreservingDescriptor(input){
 need(isGeorgiaProviderPreservingSource(input)&&input.market==='georgia','source_kind');
 const owner=input.sourceIdentity??input.identity,root=parserSourceRoot('georgia',owner),ref=input.providerReferences?.[0];
 need(input.sourceRoot===root&&input.collection?.key===root+'collection.json'&&positive(input.collection.bytes)
  &&SHA.test(input.collection.sha256??'')&&input.sourceCollectionSha===input.collection.sha256,'source_collection');
 need(input.assemblyComplete===true&&input.captureComplete===false&&input.marketCoverageComplete===false
  &&same(input.requiredSourceIds,GEORGIA_PRESERVING_IDS)&&same(input.freshSourceIds,[AUTO])
  &&input.publicationAuthority===false&&input.withdrawalAuthority===false,'source_scope');
 need(Array.isArray(input.providerReferences)&&input.providerReferences.length===1
  &&exact(ref,['sourceId','identity','sourceRoot','collectionSha256'])&&ref.sourceId===AUTO&&SHA.test(ref.collectionSha256??'')
  &&ref.sourceRoot===parserProviderSourceRoot('georgia',ref.identity,AUTO)&&ref.sourceRoot!==root,'provider_reference');
 need(Array.isArray(input.providers)&&input.providers.length===2,'providers');
 const [fresh,retained]=input.providers,proof=fresh?.paginationProof;
 need(fresh?.sourceId===AUTO&&fresh.status==='captured_complete'&&natural(fresh.sourceCount)&&natural(fresh.rawRows)
  &&positive(fresh.pageCount)&&same(fresh.providerReference,ref)&&proof?.version===1&&SHA.test(proof.scopeSha256??'')
  &&['autopapa-observed-next-chain-proof-v1','autopapa-observed-next-chain-proof-v2'].includes(proof.kind)
  &&proof.pageCount===fresh.pageCount&&proof.rawRows===fresh.rawRows&&proof.uniqueSourceIds===fresh.sourceCount
  &&natural(proof.duplicateRows)&&proof.rawRows===proof.uniqueSourceIds+proof.duplicateRows
  &&proof.firstPage===1&&proof.terminalPage===fresh.pageCount&&SHA.test(proof.terminalReceiptSha256??'')
  &&proof.fixedRequestScope===true&&proof.continuousObservedNext===true&&proof.terminalPagerProven===true
  &&proof.allCanonicalRowsAccountedFor===true&&proof.canonicalSelection==='latest_source_observation'
  &&proof.upstreamAtomicSnapshot===false,'fresh_provider');
 need([fresh.sourceStartedAt,fresh.sourceObservedAt,fresh.sourceFinishedAt].every(iso)
  &&fresh.sourceStartedAt<=fresh.sourceObservedAt&&fresh.sourceObservedAt<=fresh.sourceFinishedAt,'fresh_chronology');
 if(proof.kind.endsWith('-v2'))need(proof.fixedRequestScope===true&&proof.continuousObservedNext===true
  &&proof.terminalPagerProven===true&&proof.terminalReachedAllAdvertisedPages===true&&proof.firstPage===1
  &&proof.terminalPage===proof.pageCount&&positive(proof.requestCount)&&proof.requestCount>=proof.pageCount
  &&positive(proof.highestAdvertisedPage)&&proof.highestAdvertisedPage<=proof.pageCount,'fresh_terminal');
 const baseline=checkedGeorgiaRetainedBaseline(input.retainedBaseline),baselineSha=hash(baseline);
 need(exact(retained,['sourceId','status','sourceCount','rawRows','pageCount','paginationProof','sourceObservedAt','snapshotUpdatedAt','baselineSha256'])
  &&retained.sourceId===MY&&retained.status==='retained_previous'&&retained.sourceCount===baseline.rowCount
  &&retained.rawRows===null&&retained.pageCount===null&&retained.paginationProof===null
  &&retained.sourceObservedAt===baseline.sourceObservedAt&&retained.snapshotUpdatedAt===baseline.snapshotUpdatedAt
  &&retained.baselineSha256===baselineSha,'retained_binding');
 need(input.sourceCount===fresh.sourceCount+baseline.rowCount&&input.totalPageCount===fresh.pageCount
  &&input.sourceStartedAt===fresh.sourceStartedAt&&input.sourceObservedAt===fresh.sourceObservedAt
  &&input.sourceFinishedAt===fresh.sourceFinishedAt,'source_reconciliation');
 need(exact(input.paginationProof,['version','kind','freshProviderProofSha256','retainedBaselineSha256','sourceCount'])
  &&input.paginationProof.version===2&&input.paginationProof.kind==='georgia-provider-preserving-proof-v2'
  &&input.paginationProof.freshProviderProofSha256===hash(proof)&&input.paginationProof.retainedBaselineSha256===baselineSha
  &&input.paginationProof.sourceCount===input.sourceCount,'assembly_proof');
 const fields=['version','kind','market','sourceRoot','collection','sourceCollectionSha','sourceStartedAt','sourceObservedAt','sourceFinishedAt',
  'sourceCount','totalPageCount','assemblyComplete','captureComplete','marketCoverageComplete','requiredSourceIds','freshSourceIds',
  'providerReferences','providers','retainedBaseline','paginationProof','publicationAuthority','withdrawalAuthority'];
 return {...Object.fromEntries(fields.map(key=>[key,structuredClone(input[key])])),sourceIdentity:structuredClone(owner)};
}

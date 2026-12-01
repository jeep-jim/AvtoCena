import {createHash} from 'node:crypto';
import {JAPAN_MINI_RELATED_COUNT_LIVE_KIND,JAPAN_MINI_RELATED_COUNT_OFFER_ID,JAPAN_MINI_RELATED_COUNT_PATH,
 JAPAN_MINI_RELATED_COUNT_QUERY_HASH,JAPAN_MINI_RELATED_COUNT_CALCULATION,
 checkedJapanMiniRelatedCountPayload,checkedJapanMiniRelatedCountDom} from '../../scripts/catalog-next/japan-mini-related-count-live.mjs';

// Synthetic protocol fixture only. None of these values claim a live source
// observation or a deployed application's browser result.
const hash=value=>createHash('sha256').update(value).digest('hex');
export function miniRelatedCountPayload(checkedAt='2026-11-28T12:00:00.000Z'){
 const observedAt=new Date(Date.parse(checkedAt)-5*60_000).toISOString();
 const summary={total:639014,stale:false,observedAt,upperBound:true,precision:'source-upper-bound',
  selectionScope:'source-candidates',sourceScopeComplete:true,sourceCountProof:{version:1,kind:'japan-source-count',
   predicateVersion:'japan-source-candidates-v1',requestedQueryHash:JAPAN_MINI_RELATED_COUNT_QUERY_HASH,
   sourceQueryHash:hash('synthetic-source-query'),evidenceEpoch:hash('synthetic-evidence-epoch'),sourceTotal:639014,
   sourceObservedAt:observedAt,sourceScopeComplete:true,directoryComplete:true}};
 const row=id=>({id:'ajes-stats-synthetic_'+id,market:'japan',sourceId:'ajes_japan_feed'});
 return {kind:'related',current:{id:JAPAN_MINI_RELATED_COUNT_OFFER_ID,market:'japan'},make:'BMW',familyModel:'Mini',
  greenCurrent:false,modelTitle:'MINI',marketLabel:'Япония',marketTotal:null,japanMarketCount:summary,greenMarketTotal:3,
  stockModels:[],sameModel:[row(1),row(2),row(3),row(4)],marketRows:[row(5),row(6),row(7),row(8)],crossMarketGroups:[],partial:false};
}
export function miniRelatedCountDomObservation(payload=miniRelatedCountPayload()){
 const summary=payload.japanMarketCount;
 const countLabel=(summary.total+payload.greenMarketTotal).toLocaleString('ru-RU');
 return {path:JAPAN_MINI_RELATED_COUNT_PATH,offerId:JAPAN_MINI_RELATED_COUNT_OFFER_ID,title:'MINI',titleCount:1,
  breadcrumb:{label:'MINI',href:'/cars?market=japan&make=BMW&model=MINI',text:'Япония/MINI'},
  heading:'Япония'+countLabel,marketLabel:'Япония',countLabel,countLabelCount:1,status:summary.stale?'stale':summary.sourceScopeComplete?'bounded':'source',
  exactCount:null,exactCountMarkers:0,sourceTotal:String(summary.total),stockTotal:String(payload.greenMarketTotal),
  proofKind:'japan-source-count',requestedQueryHash:summary.sourceCountProof.requestedQueryHash,observedAt:summary.observedAt,
  loadedAuctionCount:String([...payload.sameModel,...payload.marketRows].filter(row=>row.sourceId!=='akebono_green_japan_open').length),
  stockAllHref:'/cars?market=japan&stock=all',marketIds:payload.marketRows.map(row=>row.id)};
}
export function miniRelatedCountLiveReport(checkedAt='2026-11-28T12:00:00.000Z'){
 const payload=miniRelatedCountPayload(checkedAt),parsed=checkedJapanMiniRelatedCountPayload(payload,
  {status:200,bodySha256:hash(JSON.stringify(payload)),now:Date.parse(checkedAt)});
 const observed=miniRelatedCountDomObservation(payload),dom=checkedJapanMiniRelatedCountDom(observed,parsed,{now:Date.parse(checkedAt)});
 const release='a'.repeat(40),cases=[390,1440].map((width,index)=>({viewport:{width,height:850},passed:true,documentStatus:200,
  pathPreserved:true,title:'MINI',breadcrumb:{label:observed.breadcrumb.label,href:observed.breadcrumb.href},
  api:structuredClone(parsed.api),dom:structuredClone(dom),observedAt:checkedAt,durationMs:1200+index}));
 return {version:1,kind:JAPAN_MINI_RELATED_COUNT_LIVE_KIND,codeScope:'catalog-japan-stability-v1',countAcceptance:'japan-source-count-v1',
  release,nonce:'b'.repeat(32),generationManifestSha256:hash('synthetic-manifest'),oracleSha256:hash('synthetic-oracle'),checkedAt,passed:true,
  timingPolicy:'japan-functional-observed-timing-v1',speedGateRequired:false,speedPassed:null,timingObserved:true,
  timings:{version:1,unit:'ms',scope:'japan-mini-related-count',latencyThresholdApplied:false,
   samples:cases.map(row=>({name:'mini_related_'+row.viewport.width,durationMs:row.durationMs}))},
  readOnlyBrowserFence:true,productionMutations:0,directSupplierApiRequests:0,japanPreviewCalculationRequests:0,
  unrelatedBrowserBenchmarksExecuted:false,blockedRequests:{mutation:0,external:0,private:0,unrelated:0,redirect:0},
  relatedRequests:2,supplierImageRequests:14,pageErrors:0,
  checks:{targetPath:JAPAN_MINI_RELATED_COUNT_PATH,recommendationScope:'same-market-japan-only',responseSubstitution:false,
   health:['before','after'].map(phase=>({phase,status:200,releaseSha:release,calculationVersion:JAPAN_MINI_RELATED_COUNT_CALCULATION})),cases}};
}

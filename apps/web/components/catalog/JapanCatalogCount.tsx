'use client';
import {useEffect,useState} from 'react';
import {AJES_COUNT_FRESH_MS,ajesVisibleCount,ajesCountForSelection,latestAjesCountSummary,type AjesCountSummary} from '@/lib/catalog/ajes-count-display';
import {CatalogResultCountUpdate,useCatalogLoadedCount,useCatalogResultCount} from './CatalogSelectionContext';
import {MarketResultCount} from './MarketResultCount';
import {cachedJapanCountSummary,japanCountQueryKey,rememberJapanCountSummary,subscribeJapanCount,subscribeLateJapanCount,subscribeJapanCountRenewal,type JapanCountParams} from './japan-count-request';

/** Count only the displayed membership of this query; a previous filter's
 * streamed count must never become the new selection's inventory total. */
export function JapanCatalogCount({queryKey,summary,initialCount,request,serverPending=false,skipInitialRead=false,retryKey=0}:{queryKey:string;summary?:AjesCountSummary|null;initialCount?:number;request?:JapanCountParams;serverPending?:boolean;skipInitialRead?:boolean;retryKey?:number}) {
 const loaded=useCatalogLoadedCount();
 const streamed=useCatalogResultCount(queryKey);
 const [,refreshClock]=useState(0);
 const requestKey=request?japanCountQueryKey(request):undefined;
 const [received,setReceived]=useState<{key:string;summary:AjesCountSummary}|null>(null);
 const selection=request??queryKey;
 const initial=latestAjesCountSummary(ajesCountForSelection(summary,selection),ajesCountForSelection(streamed?.summary,selection));
 const cached=requestKey?cachedJapanCountSummary(requestKey):null;
 const candidate=latestAjesCountSummary(initial,latestAjesCountSummary(ajesCountForSelection(cached,selection),ajesCountForSelection(received?.key===requestKey?received?.summary:null,selection)));
 // A retained result may still have a numeric label on ordinary pages.
 // A drive or sanctions filter requires fresh admitted evidence even when
 // the tab stays open past the observation's lifetime.
 let current=candidate;
 if(candidate?.stale){
  try{
   const q=typeof selection==='string'?JSON.parse(selection):selection;
   if(q?.drive||q?.hideSanctioned==='1')current=null;
  }catch{/* Opaque keys outside the catalogue keep the existing display. */}
 }
 const shown=loaded?.queryKey===queryKey?loaded.count:initialCount;
 const count=ajesVisibleCount(current,shown);
 // The unfiltered heading already exposes the supplier's complete market
 // size. Never propagate that figure as a filtered or paginatable total.
 const marketOnly=!!requestKey&&Object.keys(JSON.parse(requestKey)).every(key=>key==='market'||key==='city');
 const showMarketSize=marketOnly&&count.status==='bounded'&&!current?.stale;
 const label=count.total!==undefined||showMarketSize?count.text:'';
 const confirmed=count.total!==undefined||showMarketSize;
 // An expired admitted observation already has its own renewal timer.
 const needsProjection=!candidate||candidate.upperBound&&!showMarketSize;
 const currentKey=JSON.stringify(current);
 useEffect(()=>{if(requestKey&&current)rememberJapanCountSummary(requestKey,current);},[requestKey,currentKey]);
 useEffect(()=>{
  // Keep a same-filter cached count during SSR, without duplicating its pending
  // scalar. A completed null result gets one client recovery, never a LIST.
  if(skipInitialRead||serverPending||!requestKey||confirmed)return;
  return subscribeJapanCount(JSON.parse(requestKey),value=>setReceived({key:requestKey,summary:value}));
 },[requestKey,serverPending,skipInitialRead,retryKey]);
 useEffect(()=>{
  if(!requestKey||!needsProjection)return;
  return subscribeLateJapanCount(JSON.parse(requestKey),value=>setReceived({key:requestKey,summary:value}));
 },[requestKey,needsProjection,retryKey]);
 useEffect(()=>{
  if(!requestKey||!candidate)return;
  // serverPending describes the original SSR stream. Once it delivered an
  // exact count, that unchanged prop must not block later renewal.
  return subscribeJapanCountRenewal(JSON.parse(requestKey),candidate,value=>setReceived({key:requestKey,summary:value}));
  // Expiry repaints the label but does not cancel the remaining bounded reads.
 },[requestKey,candidate?.observedAt,candidate?.upperBound]);
 useEffect(()=>{
  if(!current||current.stale)return;
  const expiresAt=Date.parse(current.observedAt)+AJES_COUNT_FRESH_MS;
  if(!Number.isFinite(expiresAt))return;
  const timer=window.setTimeout(()=>refreshClock(value=>value+1),Math.max(1,expiresAt-Date.now()+1));
  return()=>window.clearTimeout(timer);
 },[queryKey,current?.observedAt,current?.stale]);
 return <span className="contents" data-japan-count-status={count.status} data-japan-loaded-count={count.loadedCount} data-japan-source-total={count.status==='bounded'||count.status==='source'?current?.total:undefined} data-japan-count-proof={count.total!==undefined?current?.countProof?.kind:current?.sourceCountProof?.kind} data-japan-count-query-hash={count.total!==undefined?current?.countProof?.requestedQueryHash:current?.sourceCountProof?.requestedQueryHash} data-japan-count-observed-at={current?.observedAt}>
  {/* Notify pagination of expiry as well, so a stale last-page link disappears. */}
  {candidate&&<CatalogResultCountUpdate queryKey={queryKey} summary={candidate} text={label} total={count.total}/>}
  <MarketResultCount total={count.total}><span aria-live="polite"><span data-japan-count-label>{label}</span></span></MarketResultCount>
 </span>;
}

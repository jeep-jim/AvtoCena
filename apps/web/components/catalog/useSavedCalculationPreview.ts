"use client";
import {useEffect,useState} from "react";
import {subscribePublicRates} from "../../lib/catalog/public-rates-client";
import {isAjesJapanOffer} from "../../lib/catalog/japan-source-power";
import {isCatalogSavedPreview,type SavedCalculationPreview} from "../../lib/catalog/saved-calculation-preview";
import {preparedChinaCardContext,preparedEuropeCardContext,preparedGeorgiaCardContext,preparedGreenCardContext,preparedKoreaCardContext,preparedUaeCardContext} from "../../lib/catalog/offer-url";
import {ENCYCLOPEDIA_UPDATED_KEY} from "../encyclopedia/updates";

type Value={market:string;sourceGroup:string;preparedCut?:string;preview:SavedCalculationPreview}|null;
type RequestGroup={id:string;scope:string;listeners:Set<(value:Value)=>void>;revision:number};
const groups=new Map<string,RequestGroup>();
const queued=new Set<RequestGroup>();
const savedEvent="avtocena:calculation-saved";
// CatalogLoadMore can restore this tab's old React nodes for 30 minutes.
// Keep only public IDs, never a price that could survive a generation change.
const recentSaves=new Map<string,number>();
let lastKnowledgeSaveAt=0;
let stopRates:(()=>void)|undefined;
let rateKey="";
let timer:ReturnType<typeof setTimeout>|undefined;
function queue(group:RequestGroup){
 group.revision++;
 queued.add(group);
 if(!timer)timer=setTimeout(flush,0);
}
async function flush(){
 timer=undefined;
 const batches=new Map<string,RequestGroup[]>();
 for(const group of queued){
  if(!group.listeners.size)continue;
  const batch=batches.get(group.scope)||[];
  batch.push(group);
  batches.set(group.scope,batch);
 }
 queued.clear();
 for(const [scope,groups] of batches){
  for(let start=0;start<groups.length;start+=50){
   const batch=groups.slice(start,start+50).map(group=>({group,revision:group.revision}));
   const ids=batch.map(({group})=>group.id);
   try{
    const response=await fetch(`/api/catalog/saved-previews?${scope}ids=${encodeURIComponent(ids.join(","))}`,{cache:"no-store",signal:AbortSignal.timeout(15000)});
    if(!response.ok)continue;
    const data=await response.json();
    for(const {group,revision} of batch){
     if(group.revision!==revision || !Object.hasOwn(data.previews||{},group.id))continue;
     for(const listener of group.listeners)listener(data.previews[group.id]);
    }
   }catch{/* Keep the server-rendered calculation on a temporary network error. */}
  }
 }
}

function refreshLegacy(){for(const group of groups.values())if(!group.scope)queue(group);}
function refresh(){for(const group of groups.values())queue(group);}
function refreshKnowledge(){lastKnowledgeSaveAt=Date.now();refresh();}
export function invalidateSavedCalculationPreviews(offerId?:string){
 if(!offerId){refreshKnowledge();return;}
 recentSaves.delete(offerId);
 recentSaves.set(offerId,Date.now());
 lastKnowledgeSaveAt=Date.now();
 while(recentSaves.size>300)recentSaves.delete(recentSaves.keys().next().value!);
 // A save also updates model knowledge. Every visible recipient must ask for
 // its own quote, even when the edited vehicle is in another market.
 refresh();
 // A separate tab may show the same item, including a partial save which
 // removed its previous quote. Do not put edit data or the ID into storage.
 try{localStorage.setItem(savedEvent,String(Date.now()));}catch{}
}
function savedInAnotherTab(event:StorageEvent){
 if(event.key===ENCYCLOPEDIA_UPDATED_KEY||event.key===savedEvent)refreshKnowledge();
}
function refreshOnReturn(event:PageTransitionEvent){
 if(event.persisted)refreshKnowledge();
}

export function useSavedCalculationPreview(offer:any,catalogCard=false):SavedCalculationPreview|undefined {
 const {id,market}=offer;
 const green=preparedGreenCardContext(offer);
 const selection=green || preparedGeorgiaCardContext(offer) || preparedChinaCardContext(offer)
  || preparedEuropeCardContext(offer) || preparedKoreaCardContext(offer) || preparedUaeCardContext(offer);
 const cut=selection?.generationId;
 // A prepared public projection omits the private supplier ID. Its public
 // group is the selected market except for the separate Japanese stock lane.
 const source=cut?(green?"green":market):offer.sourceId||offer.sourceGroup||(isAjesJapanOffer(offer)?"ajes_japan_feed":"");
 const scope=cut?`mode=catalog&market=${encodeURIComponent(market)}&preparedCut=${encodeURIComponent(cut)}&`:"";
 const key=scope+id;
 // Immutable related-offer feeds intentionally omit the editable overlay.
 // Only such rows and a failed server read need a first client-side batch.
 const pending=offer.catalogSavedPreviewPending===true;
 const fallback=cut&&catalogCard&&offer.savedCalculationPreview?.managementLearned?undefined:offer.savedCalculationPreview;
 const initial=cut && isCatalogSavedPreview(offer.catalogSavedPreview)?offer.catalogSavedPreview:fallback;
 const [update,setUpdate]=useState<{owner:object;preview?:SavedCalculationPreview}>();
 useEffect(()=>{
  // Legacy prepared snapshots, including pinned favourites, cannot be
  // refreshed through an unscoped ID-only lookup.
  if(!id||!market||(cut&&!catalogCard))return;
  const receive=(entry:Value)=>{
   if(entry!==null){
    if(entry?.market!==market||(source&&entry.sourceGroup!==source)||entry.preparedCut!==cut)return;
    if(cut&&!isCatalogSavedPreview(entry.preview))return;
   }
   setUpdate({owner:offer,preview:entry===null?(cut?fallback:undefined):entry.preview});
  };
  if(!groups.size){
   window.addEventListener("focus",refresh);
   window.addEventListener("pageshow",refreshOnReturn);
   window.addEventListener("storage",savedInAnotherTab);
   window.addEventListener(savedEvent,refreshKnowledge);
  }
  const group:RequestGroup=groups.get(key)||{id,scope,listeners:new Set(),revision:0};
  group.listeners.add(receive);
  groups.set(key,group);
  // Prepared rows already include the current quote or its explicit absence.
  // Never re-read them on hydration, scroll, or a live currency update.
  if(!cut){
   stopRates??=subscribePublicRates(rates=>{
    const key=JSON.stringify(rates.map(r=>[r.currency,r.effectiveRate,r.rateDate]));
    if(rateKey&&key!==rateKey)refreshLegacy();
    rateKey=key;
   });
  }
  if(!cut||pending||Date.now()-Math.max(recentSaves.get(id)||0,lastKnowledgeSaveAt)<30*60_000)queue(group);
  return()=>{
   group.listeners.delete(receive);
   if(!group.listeners.size){groups.delete(key);queued.delete(group);}
   if(stopRates&&![...groups.values()].some(group=>!group.scope)){stopRates();stopRates=undefined;}
   if(!groups.size){
    window.removeEventListener("focus",refresh);
    window.removeEventListener("pageshow",refreshOnReturn);
    window.removeEventListener("storage",savedInAnotherTab);
    window.removeEventListener(savedEvent,refreshKnowledge);
   }
  };
 },[key,id,market,source,scope,cut,catalogCard,pending,offer]);
 return update?.owner===offer?update.preview:initial;
}

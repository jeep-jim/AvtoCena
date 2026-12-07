import React from 'react';
import {hydrateRoot} from 'react-dom/client';
import {CatalogFilters} from '@/components/catalog/CatalogFilters';
import {CatalogSidebar} from '@/components/catalog/CatalogSidebar';
import {CatalogCard} from '@/components/catalog/CatalogCard';
import {CatalogLoadMore} from '@/components/catalog/CatalogLoadMore';
import {JapanCatalogCount} from '@/components/catalog/JapanCatalogCount';
import {catalogRouteParams,canonicalCatalogHref} from '@/lib/catalog/catalog-routes';
import {normalizeJapanCatalogParams} from '@/lib/catalog/catalog-filter-query';

// Synthetic inventory supplies data only. All controls, cards, count state,
// pagination, city adoption, mobile sheet and text paints are native components.
const grades=['3.5','4','4.5','5'];
const inventory=Array.from({length:96},(_,index)=>({
 id:'ajes-stats-pressure-'+String(index+1).padStart(3,'0'),sourceId:'ajes_japan_feed',sourceOfferId:'pressure-'+(index+1),
 market:'japan',offerType:'auction',status:'sold',catalogKind:'auction_result',auctionResult:'sold',auctionPriceKind:'hammer',
 make:'Honda',model:'STEP WAGON',title:'Honda STEP WAGON',year:2023,
 chassisCode:index%2?'RP7':'RP6',auctionGrade:grades[index%grades.length],lotNumber:String(10000+index),
 mileageKm:20000+index*100,engineCc:1496,powerHp:150,powerKw:110,fuel:'petrol',powertrainKind:'ice',
 bodyType:'minivan',transmission:'automatic',drive:'awd',sourcePrice:500000+index*1000,sourceCurrency:'JPY',
 priceMode:'auction_start',catalogPricingMode:'seller',sellerPriceRub:300000+index*600,
 calculationSnapshot:{currencyRate:{currency:'JPY',sourcePrice:500000+index*1000,effectiveRate:0.6,
  rateSource:'cbr',rateDate:'2026-12-01',sourcePriceRub:300000+index*600}},
 totalRub:null,calculationStatus:'needs_data',images:[],firstSeenAt:'2026-12-01T00:00:00.000Z',updatedAt:'2026-12-01T00:00:00.000Z',
}));

export function parameters(href:string):Record<string,string>{
 const url=new URL(href,'https://avtocena.com');
 return normalizeJapanCatalogParams({...Object.fromEntries(url.searchParams),...catalogRouteParams(url.pathname),market:'japan'});
}
export function canonical(href:string){return canonicalCatalogHref(href);}
export function resultFor(href:string){
 const initial=parameters(href),page=Number(initial.page)||1,codes=(initial.chassis||'RP7').split('|');
 const matches=inventory.filter(offer=>codes.includes(offer.chassisCode)),items=matches.slice((page-1)*24,page*24);
 return {ok:true,page,pageSize:24,items,total:null,hasMore:page*24<matches.length,
  nextCursor:page*24<matches.length?'pressure-page-'+(page+1):null,sourceScopeComplete:false,
  selectionIncomplete:true,countIncomplete:true,countSummary:null,generationId:'synthetic-japan-pressure-v1'};
}
export function payloadFor(href:string){return {initial:parameters(href),result:resultFor(href)};}

export function JapanLiveRuntimeFixture({initial,result}:{initial:Record<string,string>;result:ReturnType<typeof resultFor>}){
 const queryKey=JSON.stringify(initial);
 return <main className="ac-catalog-page ac-page-copy ac-ajes-catalog min-h-screen text-[var(--ac-text)]">
  <section className="ac-catalog-shell mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8 md:py-10">
   <CatalogSidebar resultScope={queryKey} header={<h1>Honda STEP WAGON</h1>}
    filters={<CatalogFilters initial={initial} auctionResults facets={{makes:['Honda'],models:[{make:'Honda',model:'STEP WAGON'}],
     bodyTypes:['minivan'],transmissions:['automatic'],fuels:['petrol'],drives:['awd']}}/>}>
    <h2><JapanCatalogCount queryKey={queryKey} initialCount={result.items.length} request={initial} serverPending/></h2>
    <CatalogLoadMore resultQueryKey={queryKey} query={initial as any} initialPage={result.page} initialTotal={null}
     initialCount={result.items.length} initialHasMore={result.hasMore} initialNextCursor={result.nextCursor}
     sourceScopeComplete={false} initialPageKey={JSON.stringify(result.items.map(offer=>offer.id))}
     initialCards={result.items.map(offer=><CatalogCard key={offer.id} offer={offer} compact dense/>)}/>
   </CatalogSidebar>
  </section>
 </main>;
}

if(typeof window!=='undefined'){
 (window as any).__japanPressureHydrationErrors=[];
 hydrateRoot(document.getElementById('root')!,<JapanLiveRuntimeFixture {...(window as any).__japanPressurePayload}/>,
  {onRecoverableError(error){(window as any).__japanPressureHydrationErrors.push(String(error));throw error;}});
}

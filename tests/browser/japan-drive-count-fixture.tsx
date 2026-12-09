import React,{useEffect,useState} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {CatalogCard} from '../../apps/web/components/catalog/CatalogCard';
import {CatalogFilters} from '../../apps/web/components/catalog/CatalogFilters';
import {CatalogSidebar} from '../../apps/web/components/catalog/CatalogSidebar';
import {CatalogLoadedCountUpdate} from '../../apps/web/components/catalog/CatalogSelectionContext';
import {JapanCatalogCount} from '../../apps/web/components/catalog/JapanCatalogCount';
import {normalizeJapanCatalogParams} from '../../apps/web/lib/catalog/catalog-filter-query';
import {catalogRouteParams} from '../../apps/web/lib/catalog/catalog-routes';
import {createAjesSourceCountSummary} from '../../apps/web/lib/catalog/ajes-source-count';
import type {AjesCountSummary} from '../../apps/web/lib/catalog/ajes-count-display';

// Synthetic complete/partial results exercise the actual UI components. The
// deliberately broad source count must not be presented as an AWD total.
declare const JAPAN_DRIVE_COUNT_OBSERVED_AT:string;
const observedAt=JAPAN_DRIVE_COUNT_OBSERVED_AT;
const sourceSummary=createAjesSourceCountSummary({total:600_000,stale:false,observedAt},{
 requestedQueryHash:'a'.repeat(64),sourceQueryHash:'b'.repeat(64),evidenceEpoch:'c'.repeat(64),
 sourceScopeComplete:true,directoryComplete:true,
});
const rate={currency:'JPY',sourcePrice:1_000_000,effectiveRate:0.6,rateSource:'cbr',rateDate:'2026-12-08'};
const offer=(id:number,drive:string)=>({
 id:`ajes-stats-drive-count-${id}`,sourceId:'ajes_japan_feed',market:'japan',offerType:'auction',
 catalogKind:'auction_result',status:'active',make:'Honda',model:'STEP WAGON',year:2023,
 chassisCode:drive==='awd'?'RP7':'RP6',mileageKm:42_000,engineCc:1496,powerHp:150,fuel:'petrol',
 transmission:'automatic',drive,bodyType:'minivan',sourcePrice:1_000_000,sourceCurrency:'JPY',
 catalogPricingMode:'seller',calculationStatus:'needs_data',sellerPriceRub:600_000,totalRub:null,
 calculationSnapshot:{currencyRate:rate},images:[],
});
export const parameters=(url:string)=>{
 const parsed=new URL(url,'http://fixture');
 return normalizeJapanCatalogParams({...Object.fromEntries(parsed.searchParams),...catalogRouteParams(parsed.pathname)});
};
export function JapanDriveCountFixture({initial:serverInitial}:{initial:Record<string,string>}){
 const [initial,setInitial]=useState(serverInitial);
 useEffect(()=>{
  const fixture=(window as any).__japanDriveCount;
  fixture.acknowledge=()=>setInitial(parameters(location.href));fixture.ready=true;
  window.addEventListener('popstate',fixture.acknowledge);
  return()=>window.removeEventListener('popstate',fixture.acknowledge);
 },[]);
 const complete=initial.lotNumber==='424242';
 const loaded=complete?3:24;
 const summary:AjesCountSummary=complete?{total:3,stale:false,observedAt,upperBound:false}:sourceSummary;
 const queryKey=JSON.stringify(initial);
 const rows=Array.from({length:loaded},(_,index)=>offer(index,initial.drive?.split('|')[0]||(index%2?'fwd':'awd')));
 return <main className="ac-page-copy ac-catalog-page ac-catalog-shell">
  <CatalogSidebar header={<h1 className="flex items-center gap-3 text-2xl font-black">Япония
   <JapanCatalogCount queryKey={queryKey} summary={summary} initialCount={loaded} request={initial} serverPending/>
  </h1>} filters={<CatalogFilters initial={initial} auctionResults facets={{
   makes:['Honda'],models:[{make:'Honda',model:'STEP WAGON'}],bodyTypes:['minivan'],
   transmissions:['automatic'],fuels:['petrol','diesel'],drives:['fwd','rwd','awd'],
  }}/> }>
   <CatalogLoadedCountUpdate queryKey={queryKey} count={loaded}/>
   <section data-fixture-drive={initial.drive||''} data-fixture-loaded={loaded} className="ac-catalog-market-rail grid grid-cols-2 gap-3 xl:grid-cols-3">
    {rows.map(row=><CatalogCard key={row.id} offer={row} compact dense deliveryCity={initial.city}/>)}
   </section>
  </CatalogSidebar>
 </main>;
}
if(typeof window!=='undefined'){
 const fixture={ready:false,errors:[] as string[],calls:[] as string[],acknowledge:()=>{},
  navigate(href:string){fixture.calls.push(href);history.pushState(null,'',href);queueMicrotask(()=>fixture.acknowledge());},
 };
 (window as any).__japanDriveCount=fixture;
 hydrateRoot(document.getElementById('root')!,<JapanDriveCountFixture initial={(window as any).__japanDriveCountInitial}/>,{
  onRecoverableError:error=>fixture.errors.push(String(error)),
 });
}

import React,{useEffect,useState} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {CatalogCard} from '../../apps/web/components/catalog/CatalogCard';
import {CatalogFilters} from '../../apps/web/components/catalog/CatalogFilters';
import {CatalogSidebar} from '../../apps/web/components/catalog/CatalogSidebar';
import {CatalogLoadedCountUpdate} from '../../apps/web/components/catalog/CatalogSelectionContext';
import {JapanCatalogCount} from '../../apps/web/components/catalog/JapanCatalogCount';
import {normalizeJapanCatalogParams} from '../../apps/web/lib/catalog/catalog-filter-query';
import {catalogRouteParams} from '../../apps/web/lib/catalog/catalog-routes';
import type {AjesCountSummary} from '../../apps/web/lib/catalog/ajes-count-display';

// Controlled rows and navigation surround the actual hydrated count, context,
// filters, request cache and card components. This is never supplier evidence.
export const parameters=(url:string)=>{
 const parsed=new URL(url,'http://fixture');
 return normalizeJapanCatalogParams({...Object.fromEntries(parsed.searchParams),...catalogRouteParams(parsed.pathname)});
};
const rate={currency:'JPY',sourcePrice:1_000_000,effectiveRate:0.6,rateSource:'cbr',rateDate:'2026-12-08'};
const offer=(id:number,drive:string)=>({
 id:`ajes-stats-scalar-fixture-${drive}-${id}`,sourceId:'ajes_japan_feed',market:'japan',offerType:'auction',
 catalogKind:'auction_result',status:'active',make:'Honda',model:'STEP WAGON',year:2023,
 chassisCode:drive==='awd'?'RP7':'RP6',mileageKm:42_000,engineCc:1496,powerHp:150,fuel:'petrol',
 transmission:'automatic',drive,bodyType:'minivan',sourcePrice:1_000_000,sourceCurrency:'JPY',
 catalogPricingMode:'seller',calculationStatus:'needs_data',sellerPriceRub:600_000,totalRub:null,
 calculationSnapshot:{currencyRate:rate},images:[],
});
type Initial={params:Record<string,string>;summary:AjesCountSummary|null;loaded?:number};
export function JapanScalarCountFixture({initial}:{initial:Initial}){
 const [params,setParams]=useState(initial.params),[summary,setSummary]=useState(initial.summary);
 const [loaded,setLoaded]=useState(initial.loaded??24),[retryKey,setRetryKey]=useState(0);
 useEffect(()=>{
  const fixture=(window as any).__japanScalarCount;
  fixture.acknowledge=()=>{setParams(parameters(location.href));setSummary(null);setLoaded(24);setRetryKey(0);};
  fixture.append=()=>setLoaded(48);fixture.retry=()=>setRetryKey(value=>value+1);fixture.ready=true;
  window.addEventListener('popstate',fixture.acknowledge);
  return()=>window.removeEventListener('popstate',fixture.acknowledge);
 },[]);
 const queryKey=JSON.stringify(params),drive=params.drive||'awd';
 const rows=Array.from({length:loaded},(_,index)=>offer(index,drive));
 return <main className="ac-page-copy ac-catalog-page ac-catalog-shell">
  <CatalogSidebar header={<h1 className="flex items-center gap-3 text-2xl font-black">Япония
   <span data-fixture-primary><JapanCatalogCount queryKey={queryKey} summary={summary} initialCount={loaded}
    request={params} retryKey={retryKey}/></span>
   <span hidden data-fixture-secondary><JapanCatalogCount queryKey={queryKey} summary={summary} initialCount={loaded}
    request={{...params,view:'list',page:'2',after:'controlled-next',sort:'dateDesc'}} retryKey={retryKey}/></span>
  </h1>} filters={<CatalogFilters initial={params} auctionResults facets={{
   makes:['Honda'],models:[{make:'Honda',model:'STEP WAGON'}],bodyTypes:['minivan'],
   transmissions:['automatic'],fuels:['petrol','diesel'],drives:['fwd','rwd','awd'],
  }}/> }>
   <CatalogLoadedCountUpdate queryKey={queryKey} count={loaded}/>
   <section data-fixture-drive={drive} data-fixture-city={params.city} data-fixture-loaded={loaded}
    className="ac-catalog-market-rail grid grid-cols-2 gap-3 xl:grid-cols-3">
    {rows.map(row=><div key={row.id} data-fixture-card-id={row.id}><CatalogCard offer={row} compact dense deliveryCity={params.city}/></div>)}
   </section>
   <button type="button" data-fixture-append onClick={()=>setLoaded(48)}>Показать ещё</button>
   <button type="button" data-fixture-retry onClick={()=>setRetryKey(value=>value+1)}>Повторить счётчик</button>
  </CatalogSidebar>
 </main>;
}
if(typeof window!=='undefined'){
 const fixture={ready:false,errors:[] as string[],calls:[] as string[],acknowledge:()=>{},append:()=>{},retry:()=>{},
  navigate(href:string){fixture.calls.push(href);history.pushState(null,'',href);queueMicrotask(()=>fixture.acknowledge());},
 };
 (window as any).__japanScalarCount=fixture;
 hydrateRoot(document.getElementById('root')!,<JapanScalarCountFixture initial={(window as any).__japanScalarCountInitial}/>,{
  onRecoverableError:error=>fixture.errors.push(String(error)),
 });
}

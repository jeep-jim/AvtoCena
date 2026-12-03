import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CatalogFilterDisclosureProvider} from '../../apps/web/components/catalog/CatalogFilterDisclosure';
import {CatalogFilters} from '../../apps/web/components/catalog/CatalogFilters';
import {CatalogSidebar} from '../../apps/web/components/catalog/CatalogSidebar';
import {DealerBrowsingProvider} from '../../apps/web/components/dealers/DealerBrowsingContext';
import {OverlayBackHistory} from '../../apps/web/components/layout/OverlayBackHistory';
import {catalogRouteParams,isCatalogSearchPath} from '../../apps/web/lib/catalog/catalog-routes';

const facets={makes:['Toyota','Honda'],models:[{make:'Toyota',model:'Corolla'},{make:'Honda',model:'Fit'}],bodyTypes:['sedan','suv'],transmissions:['automatic','cvt'],fuels:['petrol','diesel','hybrid','electric'],drives:['fwd','rwd','awd']};
function initial(){
 const params=Object.fromEntries(new URLSearchParams(location.search));
 delete params.fixtureDealer;
 const route=catalogRouteParams(location.pathname);
 if(route)Object.assign(params,route);
 if(location.pathname==='/cars/green')Object.assign(params,{market:'japan',stock:'green'});
 return params;
}
let mounts=0;
function Catalog({params,revision}:{params:Record<string,string>;revision:number}){
 const [mount]=useState(()=>++mounts);
 return <CatalogSidebar header={<h1>Каталог автомобилей</h1>} filters={<CatalogFilters initial={params} facets={facets} resultCount={20+revision}/>}>
  <div data-fixture-mount={mount} data-fixture-revision={revision} data-result-query={new URLSearchParams(params).toString()}>
   <article data-test-card><h2>Toyota Corolla</h2><p>Тестовая сохранённая цена: 2 000 000 ₽</p></article>
   <article data-test-card><h2>Honda Fit</h2><p>Тестовая сохранённая цена: 1 500 000 ₽</p></article>
   <div style={{height:2200}}/>
  </div>
 </CatalogSidebar>;
}
function Fixture(){
 const [state,setState]=useState(()=>({initial:initial(),revision:0,pathname:location.pathname,gap:false}));
 useEffect(()=>{
  let gapTimer:ReturnType<typeof setTimeout>;
  const commit=()=>setState(previous=>({initial:initial(),revision:previous.revision+1,pathname:location.pathname,gap:false}));
  const gap=(event:Event)=>{clearTimeout(gapTimer);setState(previous=>({...previous,gap:true}));if(!(event as CustomEvent).detail?.hold)gapTimer=setTimeout(commit,500);};
  window.addEventListener('fixture:commit',commit);
  window.addEventListener('fixture:gap',gap);
  return()=>{window.removeEventListener('fixture:commit',commit);window.removeEventListener('fixture:gap',gap);clearTimeout(gapTimer);};
 },[]);
 const dealerPath=state.pathname.startsWith('/dealers/');
 const catalog=dealerPath||isCatalogSearchPath(state.pathname);
 const dealer=dealerPath?{id:state.pathname.split('/').at(-1)!,name:'Тестовый дилер',href:state.pathname,preview:false,logoLight:'',logoDark:'',markets:['china','japan','korea','europe'] as const}:null;
 return <CatalogFilterDisclosureProvider><OverlayBackHistory/>
  {catalog?<DealerBrowsingProvider dealer={dealer?{...dealer,markets:[...dealer.markets]}:null} profile={dealerPath}>
   <div style={{height:1000}}>Шапка тестового каталога</div>
   <section id="catalog" className="ac-page-copy ac-catalog-page" style={{padding:16}}>
    {/* New route/server branches replace the filter instance in production.
        A key makes that replacement explicit even for a same-path refresh. */}
    {state.gap?<div data-fixture-gap style={{height:2400}}>Обновляем результаты…</div>:<Catalog key={state.revision} params={state.initial} revision={state.revision}/>}
   </section>
  </DealerBrowsingProvider>:<main data-fixture-outside>Другая страница</main>}
 </CatalogFilterDisclosureProvider>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);

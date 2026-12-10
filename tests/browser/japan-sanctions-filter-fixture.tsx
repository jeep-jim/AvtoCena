import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CatalogFilterDisclosureProvider} from '../../apps/web/components/catalog/CatalogFilterDisclosure';
import {CatalogFilters} from '../../apps/web/components/catalog/CatalogFilters';
import {CatalogSidebar} from '../../apps/web/components/catalog/CatalogSidebar';
import {JapanSanctionsGuide} from '../../apps/web/components/catalog/JapanSanctionsGuide';
import {OverlayBackHistory} from '../../apps/web/components/layout/OverlayBackHistory';
import {RoutePreloader} from '../../apps/web/components/layout/RoutePreloader';
import {catalogRouteParams} from '../../apps/web/lib/catalog/catalog-routes';

const facets={makes:['Toyota'],models:[{make:'Toyota',model:'Corolla'}],bodyTypes:['sedan'],transmissions:['automatic'],fuels:['petrol','hybrid'],drives:['fwd','awd']};
function initial(){
  const params=Object.fromEntries(new URLSearchParams(location.search));
  Object.assign(params,catalogRouteParams(location.pathname)||{});
  return params;
}
function Fixture(){
  const [params,setParams]=useState(initial);
  useEffect(()=>{
    const commit=()=>setParams(initial());
    window.addEventListener('fixture:commit',commit);window.addEventListener('popstate',commit);
    return()=>{window.removeEventListener('fixture:commit',commit);window.removeEventListener('popstate',commit);};
  },[]);
  return <CatalogFilterDisclosureProvider><OverlayBackHistory/><RoutePreloader/>
    <main className="ac-page-copy ac-catalog-page mx-auto max-w-[1500px] px-4 py-6">
      <CatalogSidebar header={<h1>Авто из Японии под заказ</h1>} filters={<CatalogFilters initial={params} facets={facets} resultCount={24} auctionResults/>}>
        <div data-result-query={new URLSearchParams(params).toString()}>
          <article className="rounded-xl bg-[var(--ac-surface-2)] p-5"><h2>Toyota Corolla</h2><p>Тестовая карточка: 1 500 000 ₽</p></article>
          <section className="mt-6" data-fixture-badge><JapanSanctionsGuide description="Тестовая карточка с ранее отмеченным ограничением."/></section>
          <div style={{height:1300}}/>
        </div>
      </CatalogSidebar>
    </main>
  </CatalogFilterDisclosureProvider>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);

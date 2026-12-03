import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CatalogFilterDisclosureProvider} from '../../apps/web/components/catalog/CatalogFilterDisclosure';
import {CatalogFilters} from '../../apps/web/components/catalog/CatalogFilters';
import {CatalogSidebar} from '../../apps/web/components/catalog/CatalogSidebar';
import {DealerBrowsingProvider} from '../../apps/web/components/dealers/DealerBrowsingContext';
import {OverlayBackHistory} from '../../apps/web/components/layout/OverlayBackHistory';
import {catalogRouteParams} from '../../apps/web/lib/catalog/catalog-routes';
import type {DealerBrowsingContext} from '../../apps/web/lib/dealers/browsing-context';

// Synthetic rows and navigation only. The controls, providers and CSS are the
// application components; this fixture does not stand in for Next/RSC or data admission.
const facets={makes:['BMW','Toyota','Honda'],models:[],bodyTypes:['sedan','suv'],transmissions:['automatic','cvt'],fuels:['petrol','diesel','hybrid','electric'],drives:['fwd','rwd','awd']};
const readParams=()=>({...Object.fromEntries(new URLSearchParams(location.search)),...(catalogRouteParams(location.pathname)||{})});
function Fixture(){
 const [params,setParams]=useState(readParams);
 const [revision,setRevision]=useState(0);
 const dealer=location.pathname.startsWith('/dealers/');
 useEffect(()=>{
  const commit=()=>{setParams(readParams());setRevision(value=>value+1);};
  window.addEventListener('fixture:commit',commit);
  return()=>window.removeEventListener('fixture:commit',commit);
 },[]);
 const context:DealerBrowsingContext|null=dealer?{id:'fixture',name:'Тестовый дилер',href:'/dealers/fixture',preview:false,logoLight:'',logoDark:'',markets:['china','japan','korea','europe']}:null;
 return <CatalogFilterDisclosureProvider><OverlayBackHistory/>
  <DealerBrowsingProvider dealer={context} profile={dealer}>
   <header data-fixture-header style={{position:'fixed',top:0,left:0,right:0,height:64,zIndex:100,background:'var(--ac-page-bg)',borderBottom:'1px solid var(--ac-border)',padding:16}}>{dealer?'Тестовый дилер':'АвтоЦена · тест фильтра'}</header>
   <div style={{height:960}} aria-hidden="true"/>
   <main className={dealer?'dealer-profile--with-catalog':''}>
    <section id="catalog" className="ac-page-copy ac-catalog-page" style={{padding:16}}>
     <CatalogSidebar dealerLayout={dealer} header={<h1>Каталог автомобилей</h1>} filters={<CatalogFilters initial={params} facets={facets} resultCount={2}/>}>
      <div data-fixture-results data-result-query={new URLSearchParams(params).toString()} data-fixture-revision={revision}>
       {(params.model||'X3').split('|').map(model=><article key={model} data-test-card style={{padding:20,border:'1px solid var(--ac-border)',borderRadius:16,marginBottom:12}}><h2 data-test-title>BMW {model}</h2><p>Синтетическая строка для проверки выбранных параметров</p></article>)}
       <div style={{height:2200}} aria-hidden="true"/>
      </div>
     </CatalogSidebar>
    </section>
   </main>
  </DealerBrowsingProvider>
 </CatalogFilterDisclosureProvider>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);

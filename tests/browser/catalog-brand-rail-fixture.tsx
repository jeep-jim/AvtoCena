import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CatalogSidebar} from '../../apps/web/components/catalog/CatalogSidebar';
import {CatalogFilters} from '../../apps/web/components/catalog/CatalogFilters';
import {BrandLogoRail} from '../../apps/web/components/catalog/BrandLogoRail';
import {CatalogFilterDisclosureProvider} from '../../apps/web/components/catalog/CatalogFilterDisclosure';
import {DealerBrowsingProvider} from '../../apps/web/components/dealers/DealerBrowsingContext';
import {RoutePreloader} from '../../apps/web/components/layout/RoutePreloader';
import {OverlayBackHistory} from '../../apps/web/components/layout/OverlayBackHistory';
import {catalogRouteParams} from '../../apps/web/lib/catalog/catalog-routes';
import type {DealerBrowsingContext} from '../../apps/web/lib/dealers/browsing-context';

// The actual controls/providers and route-loader run together. Only navigation,
// directory rows and HTTP responses are fixture data, never supplier evidence.
const brands=['Toyota','BMW','Mercedes-Benz','Audi','Volkswagen','Lexus','Honda','Nissan','Mazda','Mitsubishi',
 'Subaru','Suzuki','Hyundai','Kia','BYD','Geely','Chery','Haval','Changan','GAC','AION','AITO','Dongfeng','JAC','Renault','Ford','Porsche','Volvo','Land Rover','KGM'];
const facets={makes:brands,models:[],fuels:['petrol','diesel','hybrid','electric'],drives:['fwd','rwd','awd'],transmissions:['automatic'],bodyTypes:['sedan','suv']};
const read=()=>({...Object.fromEntries(new URLSearchParams(location.search)),...(catalogRouteParams(location.pathname)||{}),
 ...(location.pathname==='/cars/green'?{market:'japan',stock:'green'}:{})});
function Fixture(){
 const [initial,setInitial]=useState(read);
 const dealer=location.pathname.startsWith('/dealers/');
 useEffect(()=>{
  const commit=()=>setInitial(read());window.addEventListener('fixture:commit',commit);window.addEventListener('popstate',commit);
  return()=>{window.removeEventListener('fixture:commit',commit);window.removeEventListener('popstate',commit);};
 },[]);
 const rail=<BrandLogoRail brands={brands} initial={initial} sourceDirectoryState="ready"/>;
 const context:DealerBrowsingContext|null=dealer?{id:'fixture',name:'Тестовый дилер',href:'/dealers/fixture',preview:false,logoLight:'',logoDark:'',markets:['china','japan','korea','uae','europe','georgia']}:null;
 return <CatalogFilterDisclosureProvider><OverlayBackHistory/><DealerBrowsingProvider dealer={context} profile={dealer}>
  <RoutePreloader/>
  <header style={{height:180,padding:20}}>Проверка полосы марок</header>
  <main className={dealer?'dealer-profile--with-catalog':''}><section id="catalog" className="ac-page-copy ac-catalog-page" style={{padding:16}}>
   <CatalogSidebar dealerLayout={dealer} brandRail={dealer?undefined:rail} header={<h1>Каталог автомобилей</h1>}
    filters={<CatalogFilters initial={initial} facets={facets} resultCount={48} auctionResults={initial.market==='japan'&&initial.stock!=='green'}/>}>
    {dealer&&rail}
    <div data-fixture-results data-result-query={new URLSearchParams(initial).toString()}>
     <article style={{padding:24,height:160}}>Сохранённые карточки · {initial.make||'Все марки'}</article>
     <div style={{height:2600}} aria-hidden="true"/>
    </div>
   </CatalogSidebar>
  </section></main>
 </DealerBrowsingProvider></CatalogFilterDisclosureProvider>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);

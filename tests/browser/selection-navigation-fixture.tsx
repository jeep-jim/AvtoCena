import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CatalogSidebar} from '../../apps/web/components/catalog/CatalogSidebar';
import {CatalogFilters} from '../../apps/web/components/catalog/CatalogFilters';
import {CatalogFilterUiEnhancer} from '../../apps/web/components/catalog/CatalogFilterUiEnhancer';
import {DealerProfileContent} from '../../apps/web/components/dealers/DealerProfileContent';
import {DealerBrowsingProvider,DealerLink} from '../../apps/web/components/dealers/DealerBrowsingContext';
import {StartDealerSelection} from '../../apps/web/components/dealers/StartDealerSelection';
import {ShareLinkButton} from '../../apps/web/components/catalog/ShareLinkButton';
import {OverlayBackHistory} from '../../apps/web/components/layout/OverlayBackHistory';
import {PublicRouteScroll} from '../../apps/web/components/layout/PublicRouteScroll';

const dealer:any={id:'external',name:'Тестовая компания',href:'/dealers/external',markets:['china','japan'],logoLight:'',logoDark:'',preview:false};
const profile:any={dealerId:'external',name:dealer.name,description:'Синтетическая проверка навигации. '.repeat(18),banner:'',bannerMobile:'',extraBanners:[],logoLight:'',logoDark:'',headerIcon:'',profileEnabled:true,buyersEnabled:false,buyerPhotos:[],catalogMarkets:dealer.markets,specialHeading:'Предложения',offices:[],requisites:{legalName:'',inn:'',ogrn:'',kpp:'',legalAddress:''}};

function Fixture(){
 const [route,setRoute]=useState(location.pathname+location.search);
 useEffect(()=>{const update=()=>setRoute(location.pathname+location.search);window.addEventListener('fixture:navigate',update);window.addEventListener('popstate',update);return()=>{window.removeEventListener('fixture:navigate',update);window.removeEventListener('popstate',update);};},[]);
 const initial=Object.fromEntries(new URLSearchParams(location.search));
 const selecting=location.pathname==='/dealers/external';
 const entry=location.pathname==='/entry';
 const offer=location.pathname.startsWith('/cars/offer/');
 return <><style>{`body{margin:0}.fixture-header{position:sticky;top:0;z-index:20;height:72px;background:var(--ac-surface);padding:20px}.fixture-page{min-height:2600px;padding:24px}.fixture-nav{margin-top:950px;display:flex;flex-wrap:wrap;gap:20px}.fixture-nav a{padding:18px;background:var(--ac-surface-2)}`}</style>
  <header className="ac-public-header fixture-header">АвтоЦена · тест навигации</header>
  {entry?<main className="fixture-page"><StartDealerSelection dealerId={dealer.id} href={dealer.href+'?city='+encodeURIComponent('Новокузнецк')+'&make=Audi'}/></main>:selecting?
   <main className="ac-dealer-public-page"><DealerBrowsingProvider dealer={dealer} profile><DealerProfileContent s={profile} canShareSelection initialSelectionQuery={new URLSearchParams(initial).toString()} catalog={<div className="dealer-shared-catalog ac-catalog-page"><CatalogSidebar filters={<CatalogFilters initial={initial} resultCount={18} facets={{makes:['Audi','Honda'],models:[{make:'Audi',model:'Q5'},{make:'Honda',model:'Fit'}],markets:['china','japan'],bodyTypes:['sedan','hatchback'],transmissions:['automatic','cvt'],fuels:['petrol','diesel','electric','hybrid'],drives:['fwd','awd']}}/>}><h2 className="ac-catalog-heading">Авто под заказ</h2><div className="ac-catalog-results" style={{minHeight:2200}}><p>Проверка положения каталога</p><div className="fixture-nav"><DealerLink href="/cars?market=china">Открыть Китай в подборке</DealerLink><DealerLink href="/cars/offer/fixture-car/vehicle">Открыть автомобиль</DealerLink></div></div></CatalogSidebar><CatalogFilterUiEnhancer/></div>}/></DealerBrowsingProvider></main>:
   <DealerBrowsingProvider dealer={null}><main className="fixture-page" data-route={route} data-offer-id={offer?'fixture-car':undefined} data-offer-share-name={offer?'Тестовый автомобиль':undefined}>
    <h1>{offer?'Тестовый автомобиль':'Каталог автомобилей'}</h1>
    {offer&&<><div className="ac-inline-parameters" data-share-error="Укажите мощность" data-share-city="Новокузнецк"/><ShareLinkButton/></>}
    <div className="fixture-nav"><DealerLink href="/cars/offer/fixture-car/vehicle">Открыть автомобиль</DealerLink><DealerLink href="/cars/china">Открыть каталог Китая</DealerLink><DealerLink href="/cars/japan">Открыть каталог Японии</DealerLink><DealerLink href="/dealers/external?selection=1#catalog">Вернуться к подборке</DealerLink><a href="#details">Открыть раздел</a></div>
    <section id="details" style={{marginTop:800,scrollMarginTop:90}}>Нижний раздел</section>
   </main></DealerBrowsingProvider>}
  <OverlayBackHistory/><PublicRouteScroll/>
 </>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);

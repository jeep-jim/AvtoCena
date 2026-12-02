import React,{useMemo} from 'react';
import {createRoot} from 'react-dom/client';
import {usePathname,useSearchParams} from 'next/navigation';
import {PublicStaffAlerts} from '../../apps/web/components/crm/PublicStaffAlerts';
import {CatalogSidebar} from '../../apps/web/components/catalog/CatalogSidebar';
import {CatalogFilters} from '../../apps/web/components/catalog/CatalogFilters';
import {DealerProfileContent} from '../../apps/web/components/dealers/DealerProfileContent';
import {DealerBrowsingProvider,DealerLink} from '../../apps/web/components/dealers/DealerBrowsingContext';
import {OverlayBackHistory} from '../../apps/web/components/layout/OverlayBackHistory';
import {PublicRouteScroll} from '../../apps/web/components/layout/PublicRouteScroll';

const dealer:any={id:'dealer_topavto',name:'Синтетическая компания',href:'/dealers/dealer_topavto',markets:['china','japan'],logoLight:'',logoDark:'',preview:false};
const profile:any={dealerId:dealer.id,name:dealer.name,description:'Проверка входа сотрудника в подборку с сохранением выбранного каталога.',banner:'',bannerMobile:'',extraBanners:[],logoLight:'',logoDark:'',headerIcon:'',profileEnabled:true,buyersEnabled:false,buyerPhotos:[],catalogMarkets:dealer.markets,specialHeading:'Предложения',offices:[],requisites:{legalName:'',inn:'',ogrn:'',kpp:'',legalAddress:''}};
const facets={makes:['Audi','Honda'],models:[{make:'Audi',model:'Q5'},{make:'Honda',model:'N BOX'}],markets:['china','japan'],bodyTypes:['sedan','hatchback'],transmissions:['automatic','cvt'],fuels:['petrol','diesel','electric','hybrid'],drives:['fwd','awd']};

function Fixture(){
 const pathname=usePathname(),search=useSearchParams();
 const initial=useMemo(()=>Object.fromEntries(search),[search]);
 const onDealer=pathname.startsWith('/dealers/');
 return <><style>{`
  body{margin:0}.fixture-header{position:fixed;inset:0 0 auto;z-index:70;height:72px;display:flex;align-items:center;justify-content:space-between;padding:12px 20px;background:var(--ac-surface);border-bottom:1px solid var(--ac-border)}
  .fixture-intro{height:500px;padding:110px 24px 24px;background:var(--ac-surface-2)}.fixture-page{min-height:5000px;padding:110px 24px}.fixture-row{min-height:160px;margin:20px 0;padding:24px;background:var(--ac-surface-2);border-radius:20px}
 `}</style><header className="ac-public-header fixture-header"><span>АвтоЦена · Вход сотрудника</span><PublicStaffAlerts/></header>
 {onDealer?<DealerBrowsingProvider dealer={dealer} profile><main className="ac-dealer-public-page"><div className="fixture-intro">Область страницы перед каталогом</div><DealerProfileContent s={profile} canShareSelection initialSelectionQuery={search.toString()} catalog={<div className="dealer-shared-catalog ac-catalog-page"><CatalogSidebar filters={<CatalogFilters initial={initial} resultCount={18} facets={facets}/>}><h2 className="ac-catalog-heading">Авто под заказ</h2><div className="ac-catalog-results" style={{minHeight:4200}}><p>Достаточное продолжение каталога для проверки якоря без ограничения нижним краем страницы.</p>{Array.from({length:20},(_,i)=><article className="fixture-row" key={i}>Тестовый автомобиль {i+1}</article>)}<DealerLink href="/cars?market=china">Китай в подборке</DealerLink></div></CatalogSidebar></div>}/></main></DealerBrowsingProvider>:<main className="fixture-page"><h1>Обычная страница перед входом в подборку</h1><p>Проверка настоящего меню владельца и сотрудников.</p></main>}
 <OverlayBackHistory/><PublicRouteScroll/>
 </>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);

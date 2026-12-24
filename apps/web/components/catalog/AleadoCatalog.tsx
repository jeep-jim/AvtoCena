import {CatalogFilters} from './CatalogFilters';
import {aleadoSelection} from '@/lib/catalog/aleado-local';
import {MarketResultCount} from './MarketResultCount';
import {normalizeJapanCatalogParams} from '@/lib/catalog/catalog-filter-query';
import {catalogSearchHeading} from '@/lib/catalog/catalog-routes';
import {canonicalCatalogBrand,catalogBrandSelections} from '@/lib/catalog/brands';
import {CatalogCountLabel} from './CatalogCountLabel';
import type {DealerBrowsingContext} from '@/lib/dealers/browsing-context';
import {CatalogSidebar} from './CatalogSidebar';
import {DealerLink as Link} from '@/components/dealers/DealerBrowsingContext';
import {PublicHeader} from '@/components/layout/PublicHeader';
import {CatalogCard} from './CatalogCard';
import {BrandLogoRail} from './BrandLogoRail';
import {JapanSectionTabs} from './JapanSectionTabs';
import {CatalogMarketFlag} from './CatalogMarketFlag';
type Params=Record<string,string|string[]|undefined>;
export async function AleadoCatalog({params,embedded=false,dealer}:{params:Params;embedded?:boolean;dealer?:DealerBrowsingContext|null}){
 params=normalizeJapanCatalogParams(params);
 const initial=Object.fromEntries(Object.entries(params).map(([k,v])=>[k,Array.isArray(v)?v[0]||'':v||'']));const market='japan';const trades=initial.stock==='trades';const label=trades?'Текущие аукционы Японии':'Завершённые аукционы Японии';initial.market=market;if(!initial.make&&initial.brand)initial.make=initial.brand;
 if(initial.make)initial.make=catalogBrandSelections(initial.make).join(',');

 const result=await aleadoSelection(initial);
 const displayTotal=result.total;
 const resultScope=JSON.stringify(['aleado',initial]);
 const Container=embedded?'div':'main';
 function href(page:number){return '/cars?'+new URLSearchParams({...initial,page:String(page)})}
 const models=[...new Map<string,{make:string;model:string;total:number}>((result?.items||[]).map((item:any)=>[`${item.make}|${item.model}`,{make:String(item.make),model:String(item.model),total:0}])).values()];
 const makes=catalogBrandSelections([...models.map(m=>m.make),...(initial.make||'').split(',').filter(Boolean)]);
 const facets={makes,models,markets:[market],bodyTypes:[],fuels:['petrol','diesel','hybrid','electric','lpg'],transmissions:['automatic','manual','cvt','dct'],drives:['fwd','rwd','awd']};
 return <Container className={`ac-catalog-page ac-page-copy ac-ajes-catalog ${embedded?'dealer-shared-catalog':'min-h-screen text-[var(--ac-text)]'}`}>
 {!embedded&&<PublicHeader backHref="/" backLabel="На главную"/>}
 <section className={embedded?'ac-catalog-shell w-full py-5':'ac-catalog-shell mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8 md:py-10'}>
 <CatalogSidebar dealerLayout={embedded} resultScope={resultScope} filters={<CatalogFilters aleadoReady={true} initial={initial} facets={facets} resultCount={displayTotal} auctionResults/>} header={<div className={embedded?"ac-dealer-catalog-title":"contents"}>
 {!embedded&&<nav aria-label="Хлебные крошки" className="ac-catalog-breadcrumbs mb-4 flex items-center gap-2 text-xs font-black text-[var(--ac-muted)]"><Link href="/">Главная</Link><span>/</span><Link href="/cars">Каталог</Link><span>/</span><span aria-current="page">{label}</span></nav>}
 <div className={embedded?"ac-dealer-catalog-title-line":"contents"}>
 <h1 className="text-[30px] font-black leading-none tracking-[-0.04em] sm:text-4xl md:text-6xl">{embedded?"Авто под заказ":catalogSearchHeading(initial)}</h1>
 {embedded&&displayTotal!==undefined&&<p className="ac-catalog-result-count hidden md:flex items-center gap-2 text-[var(--ac-muted)]" role="status">
  <span className="ac-pulse-dot ac-pulse-dot--status shrink-0" aria-hidden="true"><span/></span>
  <CatalogCountLabel total={displayTotal??0} countIncomplete={displayTotal===undefined}/>
 </p>}
 </div>
 </div>}>

 {trades&&<p className="mb-4 text-sm text-[var(--ac-muted)]">Здесь можно посмотреть лоты и даты аукционов. АвтоЦена не принимает ставки.</p>}
 <BrandLogoRail initial={initial} brands={makes} resultCount={displayTotal}/>
 <div className="mb-4 mt-8 flex flex-wrap items-center justify-between gap-3">
  <h2 className="flex flex-wrap items-center gap-2 text-2xl font-black md:text-4xl"><CatalogMarketFlag market={market} className="h-5 w-7"/>{label}<MarketResultCount total={displayTotal}>{displayTotal.toLocaleString('ru-RU')}</MarketResultCount></h2>
  <JapanSectionTabs tradesReady active={trades?'trades':'auction'} params={initial}/>
 </div>
 <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">{result.items.map(offer=><CatalogCard key={offer.id} offer={offer} compact dense/>)}</div>
 {!result.items.length&&<p role="status">По выбранным параметрам автомобилей нет</p>}
 <nav className="my-6 flex justify-center gap-4" aria-label="Страницы">
 {result.page>1&&<Link href={href(result.page-1)}>← Назад</Link>}
 {result.hasMore&&<Link href={href(result.page+1)}>Далее →</Link>}
 </nav>
 </CatalogSidebar></section></Container>;
}

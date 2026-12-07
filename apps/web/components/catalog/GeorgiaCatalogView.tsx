import type {ReactNode} from 'react';
import {canonicalCatalogHref,catalogSearchHeading} from '@/lib/catalog/catalog-routes';
import {catalogBrandSelections} from '@/lib/catalog/brands';
import {DealerLink} from '@/components/dealers/DealerBrowsingContext';
import {BrandLogoRail} from './BrandLogoRail';
import {CatalogBreadcrumbs} from './CatalogBreadcrumbs';
import {CatalogCountLabel} from './CatalogCountLabel';
import {CatalogFilters} from './CatalogFilters';
import {CatalogLoadMore} from './CatalogLoadMore';
import {CatalogMarketFlag} from './CatalogMarketFlag';
import {CatalogSidebar} from './CatalogSidebar';
import {MarketResultCount} from './MarketResultCount';

type Props={initial:Record<string,string>;facets:NonNullable<Parameters<typeof CatalogFilters>[0]['facets']>;
 total:number;page:number;cards:ReactNode[];resultScope:string;embedded?:boolean};

/** The prepared reader supplies data; public and dealer catalogs share the existing catalog UI. */
export function GeorgiaCatalogView({initial,facets,total,page,cards,resultScope,embedded=false}:Props){
 const make=catalogBrandSelections(initial.make||initial.brand||'').join(', '),model=initial.model||'';
 const breadcrumbHref=(values:Record<string,string>)=>canonicalCatalogHref('/cars?'+new URLSearchParams({
  market:'georgia',...(initial.city?{city:initial.city}:{}),preparedCut:initial.preparedCut,...values}));
 const breadcrumbs=[{label:'Главная',href:'/'},{label:'Каталог',href:'/cars'},
  {label:'Грузия',href:breadcrumbHref({})},...(make?[{label:make,href:breadcrumbHref({make})}]:[]),
  ...(model?[{label:model,href:breadcrumbHref({make,model})}]:[])];
 const withoutBody=new URLSearchParams(initial);
 withoutBody.delete('bodyType');withoutBody.delete('page');withoutBody.delete('after');
 const clearBodyHref=canonicalCatalogHref('/cars?'+withoutBody);
 const rail=<BrandLogoRail initial={initial} brands={facets.makes} resultCount={total}/>;
 return <CatalogSidebar dealerLayout={embedded} resultScope={resultScope} brandRail={embedded?undefined:rail}
  filters={<CatalogFilters initial={initial} facets={facets} resultCount={total}/>}
  header={<div className={embedded?'ac-dealer-catalog-title':'max-w-4xl'}>
   {!embedded&&<CatalogBreadcrumbs items={breadcrumbs}/>}
   <div className={embedded?'ac-dealer-catalog-title-line':'contents'}>
    <h1 className="whitespace-nowrap text-[30px] font-black leading-none tracking-[-0.04em] sm:text-4xl md:text-6xl">{embedded?'Авто под заказ':catalogSearchHeading(initial)}</h1>
    {embedded&&<div className="md:hidden">{rail}</div>}
   </div>
  </div>}>
  {embedded&&<div className="hidden md:block">{rail}</div>}
  <div className="mt-8 grid gap-10 md:mt-9 md:gap-12"><div className="min-w-0"><section>
   <div className="mb-4 flex items-end justify-between gap-4">
    <h2 data-catalog-result-count={total} className="flex min-w-0 flex-wrap items-center gap-2 text-[26px] font-black tracking-[-0.04em] md:text-4xl">
     <CatalogMarketFlag market="georgia" className="h-5 w-7 md:h-6 md:w-9"/><span>Грузия</span>
     <MarketResultCount total={total}><CatalogCountLabel total={total}/></MarketResultCount>
    </h2>
   </div>
   <CatalogLoadMore key={JSON.stringify(initial)} query={{...initial,market:'georgia'}} initialPage={page}
    initialPageKey={initial.preparedCut} initialTotal={total} initialCount={cards.length} initialCards={cards}/>
   {!cards.length&&<div role="status" data-georgia-empty={initial.bodyType?'body':'filters'} className="rounded-[1.5rem] bg-white/[0.04] px-6 py-7 text-sm text-[var(--ac-muted)]">
    <p>{initial.bodyType?'По выбранному кузову автомобилей не найдено. Попробуйте убрать этот фильтр и найти автомобиль по марке или модели.':'По выбранным параметрам автомобили не найдены. Попробуйте изменить условия поиска.'}</p>
    {initial.bodyType&&<DealerLink href={clearBodyHref} scroll={false} className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-white/[0.08] px-4 font-bold text-[var(--ac-text)] hover:bg-white/[0.12]">Снять фильтр кузова</DealerLink>}
   </div>}
  </section></div></div>
 </CatalogSidebar>;
}

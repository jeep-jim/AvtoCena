import {normalizeJapanCatalogParams} from '@/lib/catalog/catalog-filter-query';
import {catalogSearchHeading} from '@/lib/catalog/catalog-routes';
import {PublicHeader} from '@/components/layout/PublicHeader';
import {CatalogMarketFlag} from './CatalogMarketFlag';
import {CatalogSectionLoading} from './CatalogLoading';
import {JapanCatalogCount} from './JapanCatalogCount';
import {JapanSectionTabs} from './JapanSectionTabs';

type Params=Record<string,string|string[]|undefined>;

/**
 * The Japan LIST can legitimately need several bounded source reads. Keep the
 * exact independent COUNT visible while that list is still streaming instead
 * of withholding the whole page behind the list promise.
 */
export function JapanCatalogLoading({params}:{params:Params}){
 const normalized=normalizeJapanCatalogParams(params);
 const initial=Object.fromEntries(Object.entries(normalized).map(([key,value])=>
  [key,Array.isArray(value)?value[0]||'':value||''])) as Record<string,string>;
 initial.market='japan';
 if(!initial.make&&initial.brand)initial.make=initial.brand;
 const queryKey=JSON.stringify(initial);
 return <main aria-busy="true" data-japan-catalog-shell="pending" className="ac-catalog-page ac-page-copy ac-ajes-catalog min-h-screen text-[var(--ac-text)]">
  <PublicHeader backHref="/" backLabel="На главную"/>
  <section className="ac-catalog-shell mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8 md:py-10">
   <h1 className="text-[30px] font-black leading-none tracking-[-0.04em] sm:text-4xl md:text-6xl">{catalogSearchHeading(initial)}</h1>
   <div className="mb-4 mt-8 flex flex-wrap items-center justify-between gap-3 md:mt-9">
    <h2 className="flex flex-wrap items-center gap-2 text-[26px] font-black tracking-[-0.04em] md:text-4xl">
     <CatalogMarketFlag market="japan" className="h-5 w-7 md:h-6 md:w-9"/>
     <span>Япония</span>
     <JapanCatalogCount queryKey={queryKey} request={initial}/>
    </h2>
    <JapanSectionTabs active="auction" params={initial}/>
   </div>
   <CatalogSectionLoading active/>
  </section>
  <style>{'html body .ac-catalog-page.ac-ajes-catalog{background:var(--ac-page-bg)!important;background-image:none!important}'}</style>
 </main>;
}

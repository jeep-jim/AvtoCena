import {assertAjesJapanMarket} from '@/lib/catalog/ajes-access-policy';
import {normalizeJapanCatalogParams} from '@/lib/catalog/catalog-filter-query';
import {catalogSearchHeading} from '@/lib/catalog/catalog-routes';
import {canonicalCatalogBrand,catalogBrandSelections} from '@/lib/catalog/brands';
import {Suspense} from 'react';
import {handoffAwdUpdate} from '@/lib/catalog/japan-awd-delivery';
import {CatalogResultCountUpdate} from './CatalogSelectionContext';
import {JapanCatalogCount} from './JapanCatalogCount';
import {CatalogCountLabel} from './CatalogCountLabel';
import type {DealerBrowsingContext} from '@/lib/dealers/browsing-context';
import {CatalogSidebar} from './CatalogSidebar';
import {DealerLink as Link} from '@/components/dealers/DealerBrowsingContext';
import {PublicHeader} from '@/components/layout/PublicHeader';
import {CatalogCard} from './CatalogCard';
import {CatalogFilters} from './CatalogFilters';
import {CatalogLoadMore} from './CatalogLoadMore';
import {BrandLogoRail} from './BrandLogoRail';
import {JapanSectionTabs} from './JapanSectionTabs';
import {CatalogMarketFlag} from './CatalogMarketFlag';
import {readAjesCatalogPage,readAjesCountSummary,readAjesMakes,AjesFilterUnavailable} from '@/lib/catalog/ajes-catalog';
import {AjesInputError,AjesCursorRefreshRequired} from '@/lib/catalog/ajes-query';
import {AjesUnavailable} from '@/lib/catalog/ajes-client';
import {ajesSsrReadEvidence} from '@/lib/catalog/ajes-ssr-read-evidence';
import {ajesCountText,ajesVisibleCount,ajesPaginationCountText,latestAjesCountSummary,type AjesCountSummary} from '@/lib/catalog/ajes-count-display';
type Params=Record<string,string|string[]|undefined>;
export async function AjesCatalog({params,embedded=false,dealer}:{params:Params;embedded?:boolean;dealer?:DealerBrowsingContext|null}){
 params=normalizeJapanCatalogParams(params);
 const initial=Object.fromEntries(Object.entries(params).map(([k,v])=>[k,Array.isArray(v)?v[0]||'':v||'']));assertAjesJapanMarket(initial.market);const market='japan';const label='Япония';initial.market=market;if(!initial.make&&initial.brand)initial.make=initial.brand;
 if(initial.make)initial.make=catalogBrandSelections(initial.make).join(',');
 let result:Awaited<ReturnType<typeof readAjesCatalogPage>>|undefined,error='',failedReceipt:unknown,refreshRequired=false;
 let failureKind:'refresh'|'filter'|'input'|'unavailable'|'unexpected'|'incomplete'|undefined;
 // AWD membership is resolved locally. Let the page provide its exact count
 // or a bound update first, including when power and other filters are set.
 const awd=initial.drive==='awd';
 const filtered=Object.entries(initial).some(([key,value])=>value&&
  !['market','city','page','pageSize','after','marketPage','sort','view','countOnly','source',
    'budget','budgetFrom','budgetTo','hasPrice'].includes(key));
 const broadAwd=awd&&Object.entries(initial).every(([key,value])=>
  !value||['market','city','drive','page','pageSize','after','marketPage','sort','view'].includes(key));
 const queryKey=JSON.stringify(initial);
 const readCount=()=>readAjesCountSummary(queryKey).catch(()=>null);
 const count=awd?undefined:readCount();
 try{result=await readAjesCatalogPage(initial,undefined,{includeCount:false,...(filtered?{streamDriveSummary:true}:{}),...(!embedded&&!initial.make&&!initial.drive?{shareDriveWindow:true}:{})});}catch(e){
  if(e instanceof AjesUnavailable)failedReceipt=Object.getOwnPropertyDescriptor(e,'sourceReceipt')?.value;
  refreshRequired=e instanceof AjesCursorRefreshRequired;
  failureKind=refreshRequired?'refresh':e instanceof AjesFilterUnavailable?'filter':e instanceof AjesInputError?'input':e instanceof AjesUnavailable?'unavailable':'unexpected';
  error=refreshRequired?'Обновить подборку':'Повторить поиск';
 }
 // A failed/partial empty read is not a successful replacement of the previous
 // visible query. Keep its cards through the existing labelled recovery path.
 // A fresh scan-limited page alone still has a valid explicit continuation.
 if(result&&!result.items.length&&(result.partial||result.stale||result.interrupted)){failureKind='incomplete';error='Повторить поиск';}
 // Complete brand/model directories are optional navigation metadata. The
 // controls already fetch them on opening; never hold visible cards behind them.
 const sourceTotal=result?.countSummary;
 // A cache miss can outlive the reverse proxy. Keep only a short streaming
 // window. The same tab can then collect this exact page's bound update.
 const failedPage=Boolean(result?.partial||result?.stale||result?.interrupted||result?.selectionIncomplete);
 // Only broad AWD has a reverse cursor. A filtered total proves membership,
 // never the source offset of a power phase or the last rendered page.
 const handoff=result?.pendingDrive&&!failedPage?handoffAwdUpdate(
  broadAwd&&result.sourceScopeComplete!==false?result.pendingDrive:result.pendingDrive.then(update=>update?.navigation?null:update)
 ):undefined;
 const lateDrive=handoff?.stream;
 const loadedCount=result?.items.length;
 const displayTotal=ajesVisibleCount(sourceTotal,loadedCount).total;
 // Narrow searches without a ticket may still have exact local coverage.
 // A ticket owns its recovery, even after the short SSR stream times out.
 const skipScalar=Boolean(lateDrive)||awd&&(broadAwd||displayTotal!==undefined||!result);
 const headingCount=lateDrive?lateDrive.then(value=>value?.summary??count??null):count??(skipScalar?Promise.resolve(null):readCount());
 const models=[...new Map<string,{make:string;model:string;total:number}>((result?.items||[]).map((item:any)=>[`${item.make}|${item.model}`,{make:String(item.make),model:String(item.model),total:0}])).values()];
 const makes=catalogBrandSelections([...models.map(m=>m.make),...(initial.make||'').split(',').filter(Boolean)]);
 const facets={makes,models,markets:[market],bodyTypes:[],fuels:['petrol','diesel','hybrid','electric','lpg'],transmissions:['automatic','manual','cvt','dct'],drives:['fwd','rwd','awd']};
 const restartParams=new URLSearchParams(Object.entries(initial).filter(([key,value])=>key!=='after'&&key!=='page'&&value!==''));
 const restartHref='/cars?'+restartParams;
 // A failed selection may retain only its own prior render. A different make,
 // filter, city or continuation cannot display the previous query's cars.
 const resultScope=JSON.stringify(['ajes',market,embedded,Object.entries(initial).filter(([,value])=>value!=='').sort(([a],[b])=>a.localeCompare(b))]);
 const Container=embedded?'div':'main';
 const readEvidence=embedded?undefined:ajesSsrReadEvidence(result?.page??(initial.page||1),initial.after,
  result?.sourceReceipts??(failedReceipt?[failedReceipt]:[]));
 return <Container data-japan-source-receipts={readEvidence} data-japan-result-error={failureKind} data-japan-refresh-required={refreshRequired?'true':undefined} data-japan-result-partial={result?.partial?'true':undefined} data-japan-result-stale={result?.stale?'true':undefined} className={`ac-catalog-page ac-page-copy ac-ajes-catalog ${embedded?'dealer-shared-catalog':'min-h-screen text-[var(--ac-text)]'}`}>
 {!embedded&&<PublicHeader backHref="/" backLabel="На главную"/>}
 <section className={embedded?'ac-catalog-shell w-full py-5':'ac-catalog-shell mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8 md:py-10'}>
 <CatalogSidebar dealerLayout={embedded} resultScope={resultScope} resultError={error||undefined} recoveryPresentation="japan" recoveryHref={error&&(refreshRequired||initial.after||Number(initial.page)>1)?restartHref:undefined} filters={<CatalogFilters initial={initial} facets={facets} resultCount={displayTotal??undefined} auctionResults/>} header={<div className={embedded?"ac-dealer-catalog-title":"contents"}>


 {!embedded&&<nav aria-label="Хлебные крошки" className="ac-catalog-breadcrumbs mb-4 flex items-center gap-2 text-xs font-black text-[var(--ac-muted)]"><Link href="/">Главная</Link><span>/</span><Link href="/cars">Каталог</Link><span>/</span><span aria-current="page">{label}</span></nav>}
 <div className={embedded?"ac-dealer-catalog-title-line":"contents"}>
 <h1 className="text-[30px] font-black leading-none tracking-[-0.04em] sm:text-4xl md:text-6xl">{embedded?"Авто под заказ":catalogSearchHeading(initial)}</h1>
 {embedded&&displayTotal!==undefined&&<p className="ac-catalog-result-count hidden md:flex items-center gap-2 text-[var(--ac-muted)]" role="status">
  <span className="ac-pulse-dot ac-pulse-dot--status shrink-0" aria-hidden="true"><span/></span>
  <CatalogCountLabel total={displayTotal??0} countIncomplete={displayTotal===undefined}/>
 </p>}
 </div>
 </div>}>
 <Suspense fallback={<BrandLogoRail initial={initial} brands={makes.filter(make=>!initial.make||initial.make.split(',').some(value=>canonicalCatalogBrand(value).toLowerCase()===canonicalCatalogBrand(make).toLowerCase()))} resultCount={displayTotal??undefined} sourceDirectoryState="loading"/>}>
  <AjesBrandRail initial={initial} fallbackBrands={makes} resultCount={displayTotal??undefined}/>
 </Suspense>
 <div className="mb-4 mt-8 flex flex-wrap items-center justify-between gap-3 md:mt-9">
 <h2 className="flex flex-wrap items-center gap-2 text-[26px] font-black tracking-[-0.04em] md:text-4xl"><CatalogMarketFlag market={market} className="h-5 w-7 md:h-6 md:w-9"/><span>{label}</span><Suspense key={queryKey} fallback={<JapanCatalogCount queryKey={queryKey} summary={sourceTotal} initialCount={loadedCount} request={initial} skipInitialRead={skipScalar} serverPending/>}>{displayTotal!==undefined||skipScalar&&!lateDrive?<><CatalogResultCountUpdate queryKey={queryKey} text={displayTotal===undefined?'':ajesCountText(sourceTotal)} total={displayTotal} summary={sourceTotal}/><JapanCatalogCount queryKey={queryKey} summary={sourceTotal} initialCount={loadedCount} request={initial} skipInitialRead={skipScalar}/></>:<AjesIndependentCount initial={initial} initialCount={loadedCount} previous={sourceTotal} count={headingCount} skipScalar={skipScalar}/>}</Suspense></h2>
 {market==='japan'&&<JapanSectionTabs active="auction" params={initial}/>}
 </div>
 {result&&<div>
 {(displayTotal===0||result.total===0)&&result.sourceScopeComplete!==false&&!failedPage&&!result.items.length&&!result.hasMore&&!result.partial&&!result.stale&&!result.interrupted&&!result.scanLimited&&<p role="status" className="rounded-2xl bg-[var(--ac-surface)] p-6 text-sm text-[var(--ac-muted)]">По выбранным параметрам автомобилей нет. Попробуйте изменить параметры.</p>}
 <CatalogLoadMore driveTicket={handoff?.ticket} pendingDrive={lateDrive} resultQueryKey={queryKey} key={queryKey} query={{...initial,market} as any} initialPage={result.page} initialTotal={result.total} initialCount={result.items.length} initialCards={result.items.map((offer:any)=><CatalogCard key={offer.id} offer={offer} compact dense/>)} initialPageKey={JSON.stringify([result.generationId,result.items.map(offer=>offer.id),result.nextCursor])} initialIncomplete={failedPage} initialScanLimited={Boolean(result.scanLimited)} sourceScopeComplete={result.sourceScopeComplete} initialHasMore={result.hasMore} initialNextCursor={result.nextCursor} initialJapanNavigation={result.japanNavigation} resultCountLabel={displayTotal!==undefined?ajesPaginationCountText(sourceTotal):undefined}/>
 </div>}
</CatalogSidebar>
 </section>
 <style>{`
  html body .ac-catalog-page.ac-ajes-catalog{background:var(--ac-page-bg)!important;background-image:none!important}
  .ac-ajes-catalog:has([data-catalog-filter-pending=true]) :is([data-japan-count-label],.ac-catalog-result-count),
  body:has(.ac-ajes-catalog :is([data-catalog-filter-pending=true],[data-japan-count-status=partial],[data-japan-count-status=pending])) [data-catalog-filter-count-label]{visibility:hidden}
 `}</style>
 </Container>;
}

async function AjesBrandRail({initial,fallbackBrands,resultCount}:{initial:Record<string,string>;fallbackBrands:string[];resultCount?:number}){
 // The brand rail describes the complete Japan auction inventory, not the
 // currently selected power/model/grade slice. Otherwise valid 24-card power
 // pages can receive an empty makes directory and erase all navigation.
 const directoryQuery=JSON.stringify({market:'japan',...(initial.city?{city:initial.city}:{})});
 const directory=await readAjesMakes(directoryQuery).catch(()=>null);
 const available=directory?.makes.filter(row=>row.total>0).map(row=>row.make)||[];
 // A zero-make directory contradicts visible Japan cards. Keep their verified
 // source identities even when the directory is temporarily empty/unavailable.
 const brands=catalogBrandSelections([...available,...fallbackBrands]);
 const complete=Boolean(directory&&!directory.stale&&available.length>0);
 return <BrandLogoRail initial={initial} brands={brands.filter(make=>!initial.make||initial.make.split(',').some(value=>canonicalCatalogBrand(value).toLowerCase()===canonicalCatalogBrand(make).toLowerCase()))} resultCount={resultCount} sourceDirectoryState={complete?'ready':'unavailable'}/>;
}

async function AjesIndependentCount({initial,initialCount,previous,count,skipScalar}:{skipScalar?:boolean;initial:Record<string,string>;initialCount?:number;previous?:AjesCountSummary|null;count:Promise<AjesCountSummary|null>}){
 const summary=latestAjesCountSummary(previous,await count);
 const total=ajesVisibleCount(summary,initialCount).total;
 return <><CatalogResultCountUpdate queryKey={JSON.stringify(initial)} text={total===undefined?'':ajesCountText(summary)} total={total} summary={summary}/><JapanCatalogCount queryKey={JSON.stringify(initial)} summary={summary} initialCount={initialCount} request={initial} skipInitialRead={skipScalar}/></>;
}

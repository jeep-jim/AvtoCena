import {filterSelection} from '../../lib/catalog/filter-display';
import {aleadoPublished} from '@/lib/catalog/aleado-local';
import {AleadoRails,readJapanRails} from '@/components/catalog/AleadoRails';
import {cityName} from '../../lib/location/city-url';
import {AleadoCatalog} from './AleadoCatalog';
import {attachCatalogPreviewGroups} from '@/lib/catalog/catalog-saved-previews';
import {georgiaLocalRuntimeConfigured,searchLocalGeorgia} from '@/lib/catalog/georgia-local-reader';
import {GeorgiaCatalog} from './GeorgiaCatalog';
import {omitLegacyChinaAggregate,withChinaAggregateAuthority} from '@/lib/catalog/china-public-aggregate';
import {chinaLocalRuntimeConfigured} from '@/lib/catalog/china-local-reader';
import {hasIndependentChinaHttpFixture,readPreparedChinaCompatibility,readPreparedChinaHomeCards,PreparedChinaFixtureUnavailable} from '@/lib/catalog/prepared-china-http-fixture';
import {catalogFilterFacetsForClient} from '@/lib/catalog/filter-facets-wire';
import {readMarketSection} from '@/lib/catalog/market-section-result';
import {catalogSearchHeading,canonicalCatalogHref} from '@/lib/catalog/catalog-routes';
import {catalogBrandFilter} from '@/lib/catalog/brands';
import {catalogFailureDiagnostic} from './catalog-failure-diagnostic';
import {MARKET_RAIL_CLASS} from './market-rail-layout';
import {filterSelections} from "@/lib/catalog/filter-selections";
import {CatalogBreadcrumbs} from "./CatalogBreadcrumbs";
import {CatalogCountLabel,type CatalogCountSummary} from "./CatalogCountLabel";
import {MarketResultCount} from './MarketResultCount';
import {normalizedCatalogSort} from '@/lib/catalog/catalog-sort';
import {CatalogSidebar} from './CatalogSidebar';
import {GreenCornerCatalog} from "./GreenCornerCatalog";
import {usesAjesMarket} from '@/lib/catalog/ajes-market-selection';
import {exactAjesCount,ajesVisibleCount,latestAjesCountSummary} from '@/lib/catalog/ajes-count-display';
import {AjesCatalog} from './AjesCatalog';
import {AjesRail,readAjesRailData,readAjesRailCount,CatalogEmptyResults} from './AjesRail';
import {JapanRailLoading} from './JapanRailFrame';
import {Suspense} from 'react';
import { JapanSectionTabs } from "@/components/catalog/JapanSectionTabs";
import { GreenCornerRail } from "@/components/catalog/GreenCornerRail";
import { greenCornerFacets } from "@/lib/catalog/green-corner-search";
import { readGreenCornerSelection, publicGreenOffer } from "@/lib/catalog/green-corner";
import { parseEngineCc } from "@/lib/catalog/engine-input";
import { formatCatalogCount } from "@/lib/catalog/count-format";
import {DealerLink as Link} from "@/components/dealers/DealerBrowsingContext";
import type {DealerBrowsingContext} from "@/lib/dealers/browsing-context";
import { redirect } from "next/navigation";
import { publicOffer, readCatalogFacets, readCatalogNavigationFacets, searchOffers } from "@/lib/catalog/storage";
import {CatalogSectionLoading} from "./CatalogLoading";
import { readPublicCatalogOverview } from "@/lib/catalog/editorial-overview";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { BrandLogoRail } from "@/components/catalog/BrandLogoRail";
import { readCatalogMarketPage, balanceBusinessRows, businessOrder, sortCatalogRows } from "@/lib/catalog/market-page";
import { CatalogLoadMore } from "@/components/catalog/CatalogLoadMore";
import { CatalogCard } from "@/components/catalog/CatalogCard";
import { CatalogMarketFlag } from "@/components/catalog/CatalogMarketFlag";
import { CatalogFilters } from "@/components/catalog/CatalogFilters";
import { CurrencyRatesStrip } from "@/components/catalog/CurrencyRatesStrip";
import { applyActiveBusinessPricingBatch } from "@/lib/catalog/live-business-pricing";
import { isRenderablePublicCatalogOffer } from "@/lib/catalog/offer-quality";
import { CATALOG_MARKET_LABELS, PUBLIC_CATALOG_MARKETS, PUBLIC_CATALOG_MARKET_SET } from "@/lib/catalog/runtime-config";
import type { CatalogMarket } from "@/lib/catalog/types";


function first(value?: string | string[]) { return Array.isArray(value) ? value[0] : value || ""; }
function numeric(value?: string | string[]) { const result = Number(first(value)); return Number.isFinite(result) && result > 0 ? result : undefined; }

function catalogBreadcrumbHref(filters: { market?: string; make?: string; model?: string }) {
  const query = new URLSearchParams();
  if (filters.market) query.set("market", filters.market);
  if (filters.make) query.set("make", filters.make);
  if (filters.model) query.set("model", filters.model);
  const suffix = query.toString();
  return canonicalCatalogHref(suffix ? `/cars?${suffix}` : "/cars");
}

const marketOrder = PUBLIC_CATALOG_MARKETS.map((id) => ({ id, label: CATALOG_MARKET_LABELS[id] }));
const OVERVIEW_CARDS = 6;
const MARKET_PAGE_SIZE = 24;
type MarketGroup = { id: string; label: string; items: any[]; total: number; page: number; pageSize: number; unavailable?: boolean };

function requestedSort(value?: string | string[]) {
  const sort = first(value);
  return normalizedCatalogSort(sort) || "updatedAt";
}

function pageHref(params: Record<string, string | string[] | undefined>, page: number) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) { const resolved = first(value); if (resolved && key !== "page") query.set(key, resolved); }
  if (page > 1) query.set("page", String(page));
  const suffix = query.toString();
  return canonicalCatalogHref(suffix ? `/cars?${suffix}` : "/cars");
}

type CatalogContentProps={params?:Record<string,string|string[]|undefined>;dealer?:DealerBrowsingContext|null;embedded?:boolean};
export async function CatalogContent(props:CatalogContentProps){
 try{const selected=filterSelections(first(props.params?.market));return await withChinaAggregateAuthority(selected.length===1?selected[0]:undefined,()=>ReadCatalogContent(props));}catch(error){
  // Redirects and framework navigation signals must retain their semantics.
  if(error&&typeof error==='object'&&'digest' in error&&String(error.digest).startsWith('NEXT_'))throw error;
  console.error('catalog_page_unavailable', catalogFailureDiagnostic(error));
  const {params={},dealer=null,embedded=false}=props;
  const initial=Object.fromEntries(Object.entries(params).map(([key,value])=>[key,first(value)]));
  const Container=embedded?'div':'main';
  return <Container className={`ac-catalog-page ac-page-copy ${embedded?'dealer-shared-catalog':'min-h-screen text-[var(--ac-text)]'}`}>
   {!embedded&&<PublicHeader backHref="/" backLabel="На главную"/>}
   <script type="application/ld+json" dangerouslySetInnerHTML={{__html:'{}'}}/>
   <section className={embedded?'ac-catalog-shell w-full py-5':'ac-catalog-shell mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8 md:py-10'}>
    <CatalogSidebar dealerLayout={embedded} resultScope={catalogResultScope(params,dealer)} resultError="Выбранные условия сохранены. Попробуйте обновить подборку."
     header={<h1 className="text-3xl font-black">{embedded?"Авто под заказ":catalogSearchHeading(params)}</h1>} filters={<CatalogFilters aleadoReady={aleadoPublished()} initial={initial}/>}>{null}</CatalogSidebar>
   </section>
  </Container>;
 }
}
function catalogResultScope(params:Record<string,string|string[]|undefined>,dealer:DealerBrowsingContext|null){return JSON.stringify([dealer?.id||'public',Boolean(dealer?.preview),first(params.market),first(params.stock)]);}

async function ReadCatalogContent({params={},dealer=null,embedded=false}:{params?:Record<string,string|string[]|undefined>;dealer?:DealerBrowsingContext|null;embedded?:boolean}) {
  if(params.city)params={...params,city:cityName(first(params.city))};
  if(params.model)params={...params,model:filterSelection(first(params.make)||first(params.brand),first(params.model))};
  // Japanese controls carry the supplier's names. A display alias must not
  // replace that exact selection before the optional source directory resolves it.
  if(first(params.market)==='georgia'&&georgiaLocalRuntimeConfigured())return <GeorgiaCatalog params={Object.fromEntries(Object.entries(params).map(([key,value])=>[key,first(value)]))} dealer={dealer} embedded={embedded}/>;
  const japaneseAuctions=first(params.market)==='japan'&&first(params.stock)!=='green';
  params=japaneseAuctions?{...params}:{...params,...(params.make?{make:catalogBrandFilter(first(params.make))}:{}),...(params.brand?{brand:catalogBrandFilter(first(params.brand))}:{})};
  if(['ajes','existing'].includes(first(params.source))&&(first(params.market)==='china'||first(params.market)==='korea'))delete params.source;
  if(first(params.stock)==="green"&&(!dealer||dealer.markets.includes("japan")))return <GreenCornerCatalog params={{...Object.fromEntries(Object.entries(params).map(([k,v])=>[k,first(v)])),dealer:dealer?.id}} embedded={embedded}/>;
  const allowedMarkets=dealer?marketOrder.filter(m=>dealer.markets.includes(m.id)):marketOrder;
  if(dealer&&!allowedMarkets.length)return <p className="py-10 text-[var(--ac-muted)]">Компания пока не указала направления доставки.</p>;
  const requestedMarkets = filterSelections(first(params.market).toLowerCase());
  const requestedMarket = requestedMarkets.length===1 && requestedMarkets[0]!=="green" ? requestedMarkets[0] : "";
  const selectedMarkets=requestedMarkets.filter(m=>m==="green"?(!dealer||dealer.markets.includes("japan")):allowedMarkets.some(a=>a.id===m));
  const showGreen=(!requestedMarkets.length || selectedMarkets.includes("green") || (requestedMarket==="japan"&&first(params.stock)==="all")) && (!dealer||dealer.markets.includes("japan"));
  if (requestedMarkets.some(m=>m!=="green"&&!PUBLIC_CATALOG_MARKET_SET.has(m as CatalogMarket))) redirect(dealer?.href || "/cars");
  const selectedMarket = dealer&&!dealer.markets.includes(requestedMarket as any)?"":requestedMarket;
  const selectedSort = requestedSort(params.sort);
  const customSort = selectedSort !== "updatedAt";
  const requestedPage = Math.max(1, Math.floor(Number(first(params.page)) || 1));
  const common = {
    color:first(params.color), city: first(params.city),
    make: first(params.make) || first(params.brand), model: first(params.model), budgetFrom: numeric(params.budgetFrom), budgetTo: numeric(params.budget) || numeric(params.budgetTo), hasPrice: first(params.hasPrice),
    yearFrom: numeric(params.yearFrom), yearTo: numeric(params.yearTo), mileageFrom: numeric(params.mileageFrom), mileageTo: numeric(params.mileageTo), engineFrom: parseEngineCc(first(params.engineFrom)), engineTo: parseEngineCc(first(params.engineTo)), powerFrom: numeric(params.powerFrom), powerTo: numeric(params.powerTo),
    auctionGrade: selectedMarket === "japan" ? first(params.auctionGrade) : undefined,
    fuel: first(params.fuel), transmission: first(params.transmission), drive: first(params.drive), bodyType: first(params.bodyType), sort: selectedSort,
  };
  const hasFilters = Boolean(common.color || common.make || common.model || common.budgetFrom || common.budgetTo || common.hasPrice
    || common.yearFrom || common.yearTo || common.mileageFrom || common.mileageTo || common.engineFrom || common.engineTo
    || common.auctionGrade || common.powerFrom || common.powerTo || common.fuel || common.transmission || common.drive || common.bodyType);
  const markets = requestedMarkets.length ? allowedMarkets.filter(item=>selectedMarkets.includes(item.id)) : allowedMarkets;
  const overviewEligible = !requestedMarkets.length && !hasFilters && !customSort && requestedPage === 1;
  const japanAll = selectedMarket === "japan" && first(params.stock) === "all";
  // Scoped preview only. Resolve own immutable rows and navigation facets
  // before touching any live supplier setting or cross-market serving alias.
  const chinaCut=selectedMarket==='china'&&hasIndependentChinaHttpFixture()
   ?await readPreparedChinaCompatibility({...common,market:'china',page:requestedPage},{countOnly:false,includeFacets:false,
     marketPage:true,navigationFacets:true,unsupported:Boolean(first(params.source)||first(params.stock)),expectedGeneration:first(params.preparedCut)}):null;
  const omitChina=omitLegacyChinaAggregate()&&!selectedMarket;
  const [liveChina,liveKorea]=chinaCut?[false,false]:await Promise.all([omitChina?false:usesAjesMarket('china'),usesAjesMarket('korea')]);
  const aggregateChinaSection=async(market:{id:string;label:string})=>{
    if(chinaLocalRuntimeConfigured()){
      const fresh=await readPreparedChinaCompatibility({...common,market:'china',page:1,pageSize:OVERVIEW_CARDS},
        {countOnly:false,includeFacets:false,marketPage:false,unsupported:false});
      if(!fresh)throw new PreparedChinaFixtureUnavailable();
      return {...market,items:fresh.items,total:fresh.total,page:1,pageSize:OVERVIEW_CARDS};
    }
    const fresh=(!hasFilters&&!customSort&&requestedPage===1)?await readPreparedChinaHomeCards(OVERVIEW_CARDS).catch(()=>null):null;
    return {...market,items:fresh?.items??[],total:fresh?.total??0,page:1,pageSize:OVERVIEW_CARDS,...(!fresh?{unavailable:true}:{})};
  };
  const aggregateGeorgiaSection=async(market:{id:string;label:string})=>{
    const current=(await searchLocalGeorgia({...common,market:'georgia',page:1,pageSize:OVERVIEW_CARDS}))!;
    return {...market,items:current.items.map(publicOffer),total:current.total,page:1,pageSize:OVERVIEW_CARDS};
  };
  const liveMarket=(id:string)=>id==='china'&&liveChina||id==='korea'&&liveKorea;
  const localJapan=aleadoPublished()&&!chinaCut&&(!dealer||dealer.markets.includes('japan'));
  if(localJapan&&first(params.market)==='japan'&&first(params.stock)!=='all')
    return <AleadoCatalog params={params} embedded={embedded} dealer={dealer}/>;
  if(!localJapan&&!chinaCut&&(!dealer||dealer.markets.includes(first(params.market) as any))&&await usesAjesMarket(first(params.market),first(params.source)))
   return <AjesCatalog params={params} embedded={embedded} dealer={dealer}/>;
  // Start supplier previews alongside local indexes instead of after all local work.
  const japanRails=localJapan&&markets.some(m=>m.id==='japan')?await readJapanRails(params):null;
  const railReads=new Map<string,ReturnType<typeof readAjesRailData>>(markets.filter(m=>liveMarket(m.id)||(!localJapan&&m.id==='japan')).map(m=>[m.id,readAjesRailData(m.id as 'japan'|'china'|'korea',params)]));
  // Stock and market snapshots are independent; start both storage reads together.
  const greenRead = showGreen ? readGreenCornerSelection({...Object.fromEntries(Object.entries(params).map(([key,value])=>[key,first(value)])),page:"1"},true,OVERVIEW_CARDS).catch(()=>null) : Promise.resolve(null);
  const overview = overviewEligible ? await readPublicCatalogOverview().catch((error) => {
    console.error("catalog_overview_read_failed", error);
    return null;
  }) : null;

  let facets: Awaited<ReturnType<typeof readCatalogNavigationFacets>>;
  let groupedMarkets: MarketGroup[];
  if(chinaCut){
    const market=markets.find(m=>m.id==='china');
    if(!market||!('facets' in chinaCut)||!chinaCut.facets||!('page' in chinaCut))throw new PreparedChinaFixtureUnavailable();
    facets=chinaCut.facets;
    groupedMarkets=[{...market,items:chinaCut.items,total:chinaCut.total,page:chinaCut.page,pageSize:chinaCut.pageSize}];
  } else if (overview) {
    facets = omitChina?await readCatalogFacets():overview.facets;
    groupedMarkets = await Promise.all(allowedMarkets.map((market) => readMarketSection(async () => {
      if(market.id==='georgia'&&georgiaLocalRuntimeConfigured())return aggregateGeorgiaSection(market);
      if(omitChina&&market.id==='china')return aggregateChinaSection(market);
      if(liveMarket(market.id)||market.id==='japan')return {...market,items:[],total:0,page:1,pageSize:OVERVIEW_CARDS};
      const snapshot = overview.markets[market.id] || { total: 0, items: [] };
      const snapshotCandidates = balanceBusinessRows((snapshot.items as any[]).filter(isRenderablePublicCatalogOffer));
      // The overview is a replaceable speed cache. If its compact showcase was
      // produced before the active card-projection contract, keep its trustworthy
      // count/facets but recover visible cards from the current market projection.
      const fallback = snapshot.total > 0 && snapshotCandidates.length === 0
        ? await searchOffers({ market: market.id, page: 1, pageSize: 24, sort: "updatedAt" })
        : null;
      const candidates = snapshotCandidates.length
        ? snapshotCandidates
        : balanceBusinessRows(((fallback?.items || []) as any[]).filter(isRenderablePublicCatalogOffer));
      const visible = await applyActiveBusinessPricingBatch(candidates.slice(0, OVERVIEW_CARDS));
      return { ...market, items: balanceBusinessRows(visible), total: snapshot.total, page: 1, pageSize: OVERVIEW_CARDS };
    }, {...market,items:[],total:0,page:1,pageSize:OVERVIEW_CARDS}, error=>console.error("catalog_market_unavailable",{market:market.id,...catalogFailureDiagnostic(error)}))));
  } else {
    [facets, groupedMarkets] = await Promise.all([
      // Navigation options come from prepared directories, independently of the selected filter.
      omitChina?readCatalogFacets():readCatalogNavigationFacets(selectedMarket),
      Promise.all(markets.map((market) => readMarketSection(async () => {
        if(market.id==='georgia'&&georgiaLocalRuntimeConfigured())return aggregateGeorgiaSection(market);
      if(omitChina&&market.id==='china')return aggregateChinaSection(market);
        if(liveMarket(market.id)||market.id==='japan')return {...market,items:[],total:0,page:1,pageSize:OVERVIEW_CARDS};
        const pageSize = selectedMarket ? MARKET_PAGE_SIZE : OVERVIEW_CARDS;
        const page = selectedMarket ? requestedPage : 1;

        if (selectedMarket) {
          const result = await readCatalogMarketPage({...common, market: market.id, page});
          return {...market, ...result};
        }
        if (!hasFilters && !customSort) {
          const indexedPageSize = Math.min(48, Math.max(pageSize * 4, 24));
          const indexed = await searchOffers({ market: market.id, page, pageSize: indexedPageSize, sort: "updatedAt" });
          const candidates = balanceBusinessRows((indexed.items as any[]).filter(isRenderablePublicCatalogOffer));
          const visible = await applyActiveBusinessPricingBatch(candidates.slice(0, pageSize));
          return { ...market, items: balanceBusinessRows(visible), total: indexed.total, page: indexed.page, pageSize };
        }

        const result = await searchOffers({ ...common, market: market.id, page, pageSize });
        const pageRows = common.model || customSort ? (result.items as any[]) : balanceBusinessRows(result.items as any[]);
        const repriced = await applyActiveBusinessPricingBatch(pageRows);
        const items = customSort ? sortCatalogRows(repriced, selectedSort,common.city) : common.model ? repriced.sort(businessOrder) : balanceBusinessRows(repriced);
        return { ...market, items, total: result.total, page: result.page, pageSize: result.pageSize };
      }, {...market,items:[],total:0,page:selectedMarket?requestedPage:1,pageSize:selectedMarket?MARKET_PAGE_SIZE:OVERVIEW_CARDS}, error=>console.error("catalog_market_unavailable",{market:market.id,...catalogFailureDiagnostic(error)})))),
    ]);
  }
  const green = (!dealer||dealer.markets.includes("japan")) ? await greenRead : null;
  const greenSelection = showGreen ? green : null;
  const [greenItems,...groupItems]=await attachCatalogPreviewGroups([
    (greenSelection?.items || []).map(publicGreenOffer),...groupedMarkets.map(group=>group.items),
  ]);
  groupedMarkets=groupedMarkets.map((group,index)=>({...group,items:groupItems[index]}));
  const greenTotal = greenSelection?.total || 0;
  if (showGreen && green) {
    facets={...facets};
    const stockFacets=green.facets;
    for(const key of ['makes','bodyTypes','fuels','transmissions','drives'] as const) facets[key]=[...new Set([...(facets[key]||[]),...stockFacets[key]])];
    const models=new Map([...(facets.models||[]),...stockFacets.models].map(row=>[`${row.make}:${row.model}`,row]));
    facets.models=[...models.values()];
  }
  const visibleMarkets = selectedMarket ? groupedMarkets : groupedMarkets.filter((market) => market.unavailable || market.total > 0 || liveMarket(market.id) || market.id === "japan");
  const localIncomplete=groupedMarkets.some(m=>m.unavailable);
  const localTotal=(japanRails?.total||0)+groupedMarkets.reduce((sum, market) => sum + market.total, 0) + ((japanAll || !selectedMarket) ? greenTotal : 0);
  const countSummary:Promise<CatalogCountSummary>=Promise.all([...railReads].map(async([market,read])=>{
    const rail=await read;if(rail.disabled)return {total:0,incomplete:false,precision:'exact' as const};
    // Match the section's already requested, memoized counter. A source scalar
    // can be displayed and summed without becoming an admitted exact total.
    const count=exactAjesCount(rail.count)!==undefined?rail.count
      :latestAjesCountSummary(rail.count,await readAjesRailCount(market as 'japan'|'china'|'korea',params));
    const visible=ajesVisibleCount(count,rail.items.length);
    const source=visible.status==='bounded'||visible.status==='source';
    const total=visible.total??(source?count!.total:undefined);
    return {total:total??0,incomplete:total===undefined,
      precision:visible.status==='source'?'source-candidates' as const:source?'source-upper-bound' as const:'exact' as const};
  })).then(counts=>{
    const incomplete=localIncomplete || (showGreen && !green) || counts.some(c=>c.incomplete);
    return {
      total:localTotal-groupedMarkets.filter(m=>railReads.has(m.id)).reduce((sum,m)=>sum+m.total,0)+counts.reduce((sum,c)=>sum+c.total,0),
      countIncomplete:incomplete,
      countPrecision:incomplete?'unknown':counts.some(c=>c.precision==='source-candidates')?'source-candidates'
        :counts.some(c=>c.precision==='source-upper-bound')?'source-upper-bound':'exact',
    };
  });
  const total=localTotal,countIncomplete=localIncomplete || railReads.size>0 || (showGreen && !green);

  const initialKeys = ["salePeriod","color","source", "stock", "auctionGrade", "advanced", "budget", "budgetTo", "budgetFrom", "market", "make", "model", "yearFrom", "yearTo", "hasPrice", "bodyType", "mileageFrom", "mileageTo", "engineFrom", "engineTo", "powerFrom", "powerTo", "fuel", "transmission", "drive", "sort"];
  const initial = Object.fromEntries(initialKeys.map((key) => [key, first(params[key])])) as Record<string, string>;
  initial.market=selectedMarkets.join("|");
  const brandNames = facets.makes || [];
  const japanStatisticsSelected = selectedMarket === "japan" && !japanAll;
  const selectedMake = common.make;
  const selectedModel = common.model;
  const selectedMarketLabel = marketOrder.find((item) => item.id === selectedMarket)?.label || selectedMarket;
  const hasCatalogContext = Boolean(selectedMarket || selectedMake || selectedModel);
  const breadcrumbItems: Array<{ label: string; href: string }> = [
    { label: "Главная", href: "/" },
    { label: hasCatalogContext ? "Каталог" : embedded ? "Авто под заказ" : "Каталог автомобилей", href: "/cars" },
  ];
  if (selectedMarket) breadcrumbItems.push({ label: selectedMarketLabel, href: catalogBreadcrumbHref({ market: selectedMarket }) });
  if (selectedMake) breadcrumbItems.push({ label: selectedMake, href: catalogBreadcrumbHref({ market: selectedMarket, make: selectedMake }) });
  if (selectedModel) breadcrumbItems.push({ label: selectedModel, href: catalogBreadcrumbHref({ market: selectedMarket, make: selectedMake, model: selectedModel }) });
  const breadcrumbJsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbItems.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.label,
      item: `https://avtocena.com${item.href}`,
    })),
  }).replace(/</g, "\\u003c");

  const countLabel=<p className={`ac-catalog-result-count mt-3 items-center gap-2 text-sm text-[var(--ac-muted)] ${embedded&&selectedMarket?"hidden md:flex":"flex"}`} role="status" aria-live="polite" aria-atomic="true" data-catalog-result-count={countIncomplete?undefined:total}>
        <span className="ac-pulse-dot ac-pulse-dot--status shrink-0" aria-hidden="true"><span /></span>
        <Suspense fallback={<CatalogCountLabel total={total} countIncomplete={countIncomplete}/>}><ResolvedCatalogCount summary={countSummary}/></Suspense>
      </p>;

  const Container=embedded?"div":"main";
  return <Container className={`ac-catalog-page ac-page-copy ${embedded?"dealer-shared-catalog":"min-h-screen bg-[#0f172a] text-white"}`}>
    {!embedded&&<PublicHeader backHref="/" backLabel="На главную" />}
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd }} />
    <section className={embedded?"ac-catalog-shell w-full py-5":"ac-catalog-shell mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8 md:py-10"}>
      <CatalogSidebar dealerLayout={embedded} resultScope={catalogResultScope(params,dealer)} brandRail={embedded?undefined:<BrandLogoRail initial={initial} brands={brandNames} resultCount={countIncomplete?undefined:total}/>} headerAfterBrands={!embedded&&!selectedMarket?countLabel:undefined} filters={<CatalogFilters aleadoReady={localJapan} initial={initial} facets={catalogFilterFacetsForClient(facets,initial.stock==='green')} resultCount={countIncomplete?undefined:total} />} header={<>
      <div className={embedded?"ac-dealer-catalog-title":"max-w-4xl"}>
        {selectedMarket === "japan" ? <JapanSectionTabs tradesReady={localJapan} active={japanAll ? "all" : "auction"} params={Object.fromEntries(Object.entries(params).map(([k,v])=>[k,first(v)]))} /> : null}
        {!embedded&&<CatalogBreadcrumbs items={breadcrumbItems}/>}
        <div className={embedded?"ac-dealer-catalog-title-line":"contents"}>
        <h1 className="whitespace-nowrap text-[30px] font-black leading-none tracking-[-0.04em] sm:text-4xl md:text-6xl">{embedded ? "Авто под заказ" : catalogSearchHeading(params)}</h1>
        {japanStatisticsSelected&&!embedded?<p className="mt-2 text-sm text-[var(--ac-muted)]">Аукционная статистика</p>:null}
        {embedded&&<div className="md:hidden"><BrandLogoRail initial={initial} brands={brandNames} resultCount={countIncomplete?undefined:total} /></div>}
          {embedded&&!japanStatisticsSelected&&countLabel}
        </div>
      </div>
      </>}>
      {embedded&&<div className="hidden md:block"><BrandLogoRail initial={initial} brands={brandNames} resultCount={countIncomplete?undefined:total} /></div>}
      <div className="mt-8 grid gap-10 md:mt-9 md:gap-12">{visibleMarkets.map((market, marketIndex) => liveMarket(market.id) ? <Suspense key={market.id} fallback={<CatalogSectionLoading active/>}><AjesRail market={market.id as "china"|"korea"} params={params} prepared={railReads.get(market.id)}/></Suspense> : market.id === "japan" ? <div key="japan" className="min-w-0">{japanRails?<AleadoRails data={japanRails} params={params}/>:<Suspense fallback={<JapanRailLoading params={params}/>}><AjesRail params={params} prepared={railReads.get("japan")}/></Suspense>}{showGreen&&<GreenCornerRail items={greenItems} total={greenTotal} href={pageHref({...params,stock:"green",market:"japan"},1)} />}</div> : <div key={market.id} className="min-w-0"><section><CatalogSectionLoading/><div className="mb-4 flex items-end justify-between gap-4"><h2 className="flex min-w-0 flex-wrap items-center gap-2 text-[26px] font-black tracking-[-0.04em] md:text-4xl"><CatalogMarketFlag market={market.id} className="h-5 w-7 md:h-6 md:w-9" /><span>{market.label}</span><MarketResultCount total={market.unavailable?undefined:market.total}>{market.unavailable?"":formatCatalogCount(market.total)}</MarketResultCount></h2>{!selectedMarket ? <Link href={pageHref({...params, market: market.id}, 1)} className="ac-market-all-link shrink-0 text-sm font-black">Все →</Link> : null}</div>{market.unavailable ? <p role="status" className="rounded-xl border border-[var(--ac-border)] p-4 text-sm">Не удалось загрузить автомобили этого направления. <Link href={pageHref({...params,market:market.id},requestedPage)} className="underline">Повторить</Link></p> : market.items.length ? selectedMarket ? <CatalogLoadMore key={pageHref(params, requestedPage)+(chinaCut?':'+chinaCut.generationId:'')} query={{...common, market: market.id,...(chinaCut?{preparedCut:chinaCut.generationId}:{})}} initialPage={requestedPage} initialTotal={market.total} initialCount={market.items.length} initialCards={market.items.map((offer: any, index: number) => <CatalogCard key={offer.id} offer={offer} compact dense eagerPrefetch={index < 4} />)} /> : <div className={MARKET_RAIL_CLASS}>{market.items.map((offer: any, index: number) => <div key={offer.id} className="min-w-0"><CatalogCard offer={offer} compact dense eagerPrefetch={marketIndex === 0 && index < 4} /></div>)}</div> : <div className="rounded-[1.5rem] bg-white/[0.04] px-6 py-7 text-sm font-bold text-white/55">По выбранным параметрам автомобили не найдены. Попробуйте изменить условия поиска.</div>}</section></div>)}</div>
{showGreen&&!markets.some(m=>m.id==="japan")&&<GreenCornerRail items={greenItems} total={greenTotal} href={pageHref({...params,stock:"green",market:"japan"},1)}/>}
{!selectedMarket&&!localIncomplete&&<Suspense fallback={null}><CatalogEmptyResults localTotal={localTotal} reads={[...railReads.values()]}/></Suspense>}
</CatalogSidebar>
      {!chinaCut&&<CurrencyRatesStrip variant="mobile" className="mt-8 lg:hidden" />}
    </section>
    <style dangerouslySetInnerHTML={{ __html: `
      @media(max-width:767px){
        .ac-catalog-page .ac-catalog-card,.ac-catalog-page .ac-catalog-card *,.ac-catalog-page .ac-catalog-market-rail,.ac-catalog-page .ac-catalog-market-rail>*{box-shadow:none!important}
        .ac-catalog-page .ac-catalog-card,.ac-catalog-page .ac-catalog-market-rail{filter:none!important}
        .ac-catalog-page .ac-catalog-pagination{justify-content:center!important}
        .ac-catalog-page .ac-pagination-current{color:#fff!important;-webkit-text-fill-color:#fff!important}
      }
    ` }} />
  </Container>;
}

async function ResolvedCatalogCount({summary}:{summary:CatalogCountSummary|Promise<CatalogCountSummary>}){
 return <CatalogCountLabel {...await summary}/>;
}

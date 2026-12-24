"use client";
import {CatalogCard} from './CatalogCard';
import {CatalogMarketFlag} from './CatalogMarketFlag';
import {DealerLink as Link} from '@/components/dealers/DealerBrowsingContext';
import {CATALOG_MARKET_LABELS} from '@/lib/catalog/runtime-config';
import {japanRecommendationCardVisible} from '@/lib/catalog/related-card-visibility';
import {isGreenCornerOffer} from '@/lib/catalog/green-corner-contract';
import {ajesVisibleCount} from '@/lib/catalog/ajes-count-display';
import {formatCatalogCount} from '@/lib/catalog/count-format';
import {MarketResultCount} from './MarketResultCount';
import type {RelatedRecommendations} from './recommendation-types';

function RelatedMarketCount({data,loadedAuctionCount}:{data:RelatedRecommendations;loadedAuctionCount:number}) {
  if(data.current.market!=='japan')return <span className="text-sm text-[var(--ac-muted)] md:text-base">· {data.marketTotal===null?'—':data.marketTotal.toLocaleString('ru-RU')}</span>;
  const summary=data.japanMarketCount;
  const count=ajesVisibleCount(summary,loadedAuctionCount);
  const stock=data.greenMarketTotal;
  const combined=count.text&&typeof stock==='number'&&Number.isSafeInteger(stock)&&stock>=0
    ?summary!.total+stock:null;
  const displayTotal=typeof combined==='number'&&Number.isSafeInteger(combined)&&combined>=0?combined:undefined;
  // As on the catalogue, a verified source count is useful numeric copy, not
  // proof of exact local admission. Preserve its original date and provenance.
  return <span className="contents" data-japan-count-status={count.status}
    data-japan-loaded-count={count.loadedCount} data-japan-source-total={summary?.sourceCountProof?.sourceTotal}
    data-japan-count-proof={summary?.sourceCountProof?.kind??summary?.countProof?.kind}
    data-japan-count-query-hash={summary?.sourceCountProof?.requestedQueryHash??summary?.countProof?.requestedQueryHash}
    data-japan-count-observed-at={summary?.observedAt} data-related-stock-total={stock??undefined}>
    <MarketResultCount total={count.total!==undefined?displayTotal:undefined}><span aria-live="polite"><span data-japan-count-label>{displayTotal===undefined?'':formatCatalogCount(displayTotal)}</span></span></MarketResultCount>
  </span>;
}

export function RelatedOffersView({data,markets,city,preparedCut}:{data:RelatedRecommendations;markets?:string[];city?:string;preparedCut?:string}) {
  const {current,make,familyModel,greenCurrent,modelTitle,marketLabel,partial}=data;
  const stockModels=data.stockModels.filter(japanRecommendationCardVisible);
  const sameModel=data.sameModel.filter(japanRecommendationCardVisible);
  const marketRows=data.marketRows.filter(japanRecommendationCardVisible);
  const crossMarketGroups=data.crossMarketGroups.filter(group=>!markets||markets.includes(group.market))
    .map(group=>({...group,items:group.items.filter(japanRecommendationCardVisible)})).filter(group=>group.items.length);
  const loadedAuctionCount=new Set([...sameModel,...marketRows].filter(row=>!isGreenCornerOffer(row)).map(row=>row.id)).size;
  const crossTitle=data.crossMarketScope==='market'?'Предложения на других рынках':`${data.crossMarketScope==='make'?make:modelTitle} на других рынках`;
  const crossIdentity:Record<string,string>=data.crossMarketScope==='market'?{}:data.crossMarketScope==='make'?{make}:{make,model:familyModel};
  const modelParams = new URLSearchParams({market:String(current.market||""),make,...(data.sameModelScope==='make'?{}:{model:familyModel})});
  const marketParams = new URLSearchParams({market:String(current.market||"")});
  // These rails were read from one saved market cut and delivery city. Keep
  // that context on display and navigation even if an older city cookie exists.
  const preparedContext=(current.market==='georgia'&&/^gen_georgia_[1-9]\d*_[1-9]\d*$/.test(preparedCut||''))
    ||(current.market==='europe'&&/^gen_europe_[1-9]\d*_[1-9]\d*$/.test(preparedCut||''));
  const deliveryCity=preparedContext||data.aleado?city:undefined;
  if(preparedContext){
    for(const query of [modelParams,marketParams]){
      query.set('preparedCut',preparedCut!);
      if(deliveryCity!==undefined)query.set('city',deliveryCity);
    }
  }
  if(current.market==='japan')marketParams.set('stock','all');
  const rail = (rows:any[]) => <div className="ac-result-rail ac-hide-scrollbar mt-5 md:!grid md:!grid-flow-row md:!grid-cols-2 md:!auto-cols-auto md:!overflow-visible xl:!grid-cols-4">{rows.map(item=><CatalogCard key={item.id} offer={item} compact deliveryCity={deliveryCity}/>)}</div>;
  if(data.aleado){
    const section=(rows:typeof data.sameModel,title:string,stock:string,includeModel=true)=>rows.length?<section data-japan-stock={stock}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-black tracking-tight md:text-4xl">{title}</h2>
        <Link className="ac-market-all-link shrink-0 text-sm font-black" href={'/cars?'+new URLSearchParams({market:'japan',make,stock,...(includeModel?{model:familyModel}:{}),...(city?{city}:{})})}>Все →</Link>
      </div>{rail(rows)}</section>:null;
    return <div className="mt-10 space-y-10 md:mt-14 md:space-y-14" data-related-offers>
      {section(data.sameModel,(data.matchedSales?'Похожие продажи · ':'Завершённые аукционы · ')+modelTitle,'auction')}
      {section(data.stockModels,'Текущие аукционы · '+modelTitle,'trades')}
      {section(data.marketRows,'Другие автомобили '+make,'auction',false)}
    {crossMarketGroups.length ? <section data-related-section="other-markets"><h2 className="text-[26px] font-black md:text-4xl">{crossTitle}</h2><div className="space-y-8">{crossMarketGroups.map(group=><section key={group.market} data-related-market={group.market}><div className="mt-5 flex items-center justify-between gap-3"><h3 className="flex items-center gap-2 text-xl font-black"><CatalogMarketFlag market={group.market} className="h-5 w-7" />{CATALOG_MARKET_LABELS[group.market as keyof typeof CATALOG_MARKET_LABELS]}</h3><Link href={`/cars?${new URLSearchParams({...crossIdentity,market:group.market,...(group.market==='japan'?{stock:'all'}:{}),...(deliveryCity!==undefined?{city:deliveryCity}:{})})}`} className="ac-market-all-link shrink-0 text-sm font-black">Все →</Link></div>{rail(group.items)}</section>)}</div></section> : null}
    </div>;
  }
  return <div className="mt-10 space-y-10 md:mt-14 md:space-y-14" data-related-offers>
    {stockModels.length && (!markets||markets.includes("japan")) ? <section data-related-section="stock-model"><div className="flex items-end justify-between gap-3"><h2 className="ac-green-heading text-[26px] font-black md:text-4xl">{modelTitle} · В наличии</h2><Link href={`/cars/green?${modelParams}`} className="ac-market-all-link ac-green-button shrink-0 text-sm font-black">Все →</Link></div>{rail(stockModels)}</section> : null}
    {sameModel.length ? <section data-related-section="market-model"><div className="flex items-end justify-between gap-3"><h2 className="min-w-0 text-[26px] font-black leading-none tracking-[-0.035em] md:text-4xl">Ещё {data.sameModelTitle||modelTitle} · {marketLabel}</h2><Link href={`/cars?${modelParams}${current.market==='japan'?'&stock='+ (greenCurrent?'auction':'all'):''}`} className="ac-market-all-link shrink-0 text-sm font-black">Все →</Link></div>{rail(sameModel)}</section> : null}
    {crossMarketGroups.length ? <section data-related-section="other-markets"><h2 className="text-[26px] font-black md:text-4xl">{crossTitle}</h2><div className="space-y-8">{crossMarketGroups.map(group=><section key={group.market} data-related-market={group.market}><div className="mt-5 flex items-center justify-between gap-3"><h3 className="flex items-center gap-2 text-xl font-black"><CatalogMarketFlag market={group.market} className="h-5 w-7" />{CATALOG_MARKET_LABELS[group.market as keyof typeof CATALOG_MARKET_LABELS]}</h3><Link href={`/cars?${new URLSearchParams({...crossIdentity,market:group.market,...(group.market==='japan'?{stock:'all'}:{}),...(deliveryCity!==undefined?{city:deliveryCity}:{})})}`} className="ac-market-all-link shrink-0 text-sm font-black">Все →</Link></div>{rail(group.items)}</section>)}</div></section> : null}
    <section data-related-section="market"><div className="mb-4 flex items-end justify-between gap-4"><h2 className="flex min-w-0 items-center gap-2 text-[26px] font-black tracking-[-0.04em] md:text-4xl"><CatalogMarketFlag market={String(current.market || "")} className="h-5 w-7 md:h-6 md:w-9" /><span>{marketLabel}</span><RelatedMarketCount data={data} loadedAuctionCount={loadedAuctionCount}/></h2><Link href={`/cars?${marketParams}`} className="ac-market-all-link shrink-0 text-sm font-black">Все →</Link></div>{marketRows.length?rail(marketRows):<p className="text-[var(--ac-muted)]">{partial?'Не удалось загрузить предложения этого рынка.':'Другие предложения появятся после обновления каталога.'}</p>}</section>
  </div>;
}

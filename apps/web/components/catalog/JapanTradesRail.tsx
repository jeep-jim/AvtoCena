import {DealerLink as Link} from '@/components/dealers/DealerBrowsingContext';
import {japanSectionLinks} from '@/lib/catalog/aleado-tabs';
import type {PublicVehicleOffer} from '@/lib/catalog/types';
import {CatalogMarketFlag} from './CatalogMarketFlag';
import {MarketResultCount} from './MarketResultCount';
import {MARKET_RAIL_CLASS} from './market-rail-layout';
import {CatalogCard} from './CatalogCard';

export function JapanTradesRail({items,total,params}:{items:PublicVehicleOffer[];total:number;params:Record<string,string|undefined>}){
 if(!total||!items.length)return null;
 return <section className="mt-8 min-w-0" aria-label="Текущие аукционы Японии">
  <div className="mb-4 flex items-end justify-between gap-3">
   <h3 className="min-w-0 flex flex-wrap items-center gap-2 text-xl font-black tracking-tight md:text-4xl">
    <CatalogMarketFlag market="japan" className="h-5 w-7 md:h-6 md:w-9"/>Текущие аукционы Японии
    <MarketResultCount total={total}>{total.toLocaleString('ru-RU')}</MarketResultCount>
   </h3>
   <Link href={japanSectionLinks(params).trades} className="ac-market-all-link shrink-0 text-sm font-black">Все →</Link>
  </div>
  <p className="mb-4 text-sm leading-5 text-[var(--ac-muted)]">Здесь можно посмотреть лоты и даты аукционов. АвтоЦена не принимает ставки.</p>
  <div className={MARKET_RAIL_CLASS}>{items.slice(0,6).map(offer=><div key={offer.id} className="min-w-0"><CatalogCard offer={offer} compact dense/></div>)}</div>
 </section>;
}

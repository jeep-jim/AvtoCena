import {aleadoSelection} from '@/lib/catalog/aleado-local';
import {JapanRailFrame,type JapanRailParams} from './JapanRailFrame';
import {JapanTradesRail} from './JapanTradesRail';
import {MarketResultCount} from './MarketResultCount';
import {CatalogCard} from './CatalogCard';
import {MARKET_RAIL_CLASS} from './market-rail-layout';
export async function readJapanRails(params:JapanRailParams){
 const [sold,trades]=await Promise.all(['auction','trades'].map(stock=>aleadoSelection({...params,stock},true)));
 return {sold,trades,total:sold.total+trades.total};
}
export function AleadoRails({params,data}:{params:JapanRailParams;data:Awaited<ReturnType<typeof readJapanRails>>}){
 const {sold,trades}=data;
 const initial=Object.fromEntries(Object.entries(params).map(([k,v])=>[k,Array.isArray(v)?v[0]:v]));
 return <>
  <JapanRailFrame params={params} count={<MarketResultCount total={sold.total}>{sold.total.toLocaleString('ru-RU')}</MarketResultCount>}>
   <div className={MARKET_RAIL_CLASS}>{sold.items.map(offer=><div className="min-w-0" key={offer.id}><CatalogCard offer={offer} compact dense/></div>)}</div>
  </JapanRailFrame>
  <JapanTradesRail {...trades} params={initial}/>
 </>;
}

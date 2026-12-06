import React,{useEffect} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {CatalogCard} from '../../apps/web/components/catalog/CatalogCard';
import {CatalogLoadMore} from '../../apps/web/components/catalog/CatalogLoadMore';
import {CatalogFilters} from '../../apps/web/components/catalog/CatalogFilters';
import {InlineOfferParameters} from '../../apps/web/components/catalog/InlineOfferParameters';
import {PriceTrend} from '../../apps/web/components/catalog/PriceTrend';
import {georgiaPreparedInitialScenario,preparedGeorgiaDetailPresentation} from '../../apps/web/lib/catalog/georgia-detail-presentation';
import {priceCardForCity} from '../../apps/web/lib/catalog/card-city-delivery';
import {calculatedCatalogPrice} from '../../apps/web/lib/catalog/calculated-price';
export function SavedGeorgiaCard({offer}:{offer:any}){
 const city=offer.preparedGeorgiaSelection?.city||'',rub=calculatedCatalogPrice(priceCardForCity(offer,city).offer)||null;
 return <div data-saved-offer={offer.id} data-year={offer.year??''} data-total-rub={rub??''}><CatalogCard offer={offer}/></div>;
}
export function GeorgiaLocalReaderFixture({payload}:{payload:any}){
 useEffect(()=>{(window as any).__georgiaReady=true;},[]);
 const offer=payload.offer,scenario=offer?georgiaPreparedInitialScenario(offer):null;
 const presentation=offer?preparedGeorgiaDetailPresentation({prepared:true,market:'georgia',requestedCity:payload.query.city,
  draft:scenario?.draft||{},deliveryQuoteStatus:scenario?.calculation.deliveryQuote?.status}):null;
 return <main data-fixture-mode="controlled-runtime-fixture" data-generation={payload.query.preparedCut}>
  <header><span>Контрольный каталог · сохранённое поколение</span><h1>{offer?'Автомобиль из Грузии':'Грузия — автомобили от 2015 года'}</h1><p>Город: {payload.query.city} · {offer?'Сохранённая цена и структура расчёта':`${payload.result.total} автомобилей`}</p></header>
  {offer&&presentation?<section data-detail-offer={offer.id} data-saved-detail-price data-total-rub={scenario?.calculation.totalRub??''}>
   <h2>{offer.make} {offer.model} · {offer.year||'Год уточняется'}</h2>
   <InlineOfferParameters offerId={offer.id} deliveryMarket="georgia" initial={presentation.initialDraft} initialScenario={scenario}
    preparedGeorgiaCityContext initialCurrencyRate={offer.calculationSnapshot?.currencyRate}
    priceIdentity={{preparedGeorgiaSelection:(offer as any).preparedGeorgiaSelection,id:offer.id,sourceId:offer.sourceId,offerType:offer.offerType,market:offer.market}}
    price={<PriceTrend hideAuctionGrade panel offer={offer} label={presentation.priceLabel}/>}>
    <section><h2>Характеристики</h2><p>{offer.engineCc} см³ · {offer.powerHp} л.с. · {offer.mileageKm} км</p></section>
   </InlineOfferParameters><a href={'/cars?'+new URLSearchParams(payload.query)}>Вернуться в каталог</a>
  </section>:<><CatalogFilters initial={payload.query} facets={payload.result.facets} resultCount={payload.result.total}/>
   <CatalogLoadMore query={payload.query} initialPage={Number(payload.query.page)||1}
    initialTotal={payload.result.total} initialCount={payload.result.items.length} initialPageKey={payload.query.preparedCut}
    initialCards={payload.result.items.map((item:any)=><SavedGeorgiaCard key={item.id} offer={item}/>)}/></>}
 </main>;
}
if(typeof window!=='undefined'){
 (window as any).__georgiaHydrationErrors=[];
 hydrateRoot(document.getElementById('root')!,<GeorgiaLocalReaderFixture payload={(window as any).__georgiaPayload}/>,{onRecoverableError:error=>(window as any).__georgiaHydrationErrors.push(String(error))});
}

import React,{useEffect} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {CatalogCard} from '../../apps/web/components/catalog/CatalogCard';
import {GeorgiaCatalogView} from '../../apps/web/components/catalog/GeorgiaCatalogView';
import {InlineOfferParameters} from '../../apps/web/components/catalog/InlineOfferParameters';
import {PriceTrend} from '../../apps/web/components/catalog/PriceTrend';
import {georgiaPreparedInitialScenario,preparedGeorgiaDetailPresentation} from '../../apps/web/lib/catalog/georgia-detail-presentation';
import {priceCardForCity} from '../../apps/web/lib/catalog/card-city-delivery';
import {calculatedCatalogPrice} from '../../apps/web/lib/catalog/calculated-price';
export function SavedGeorgiaCard({offer}:{offer:any}){
 const city=offer.preparedGeorgiaSelection?.city||'',rub=calculatedCatalogPrice(priceCardForCity(offer,city).offer)||null;
 return <div data-saved-offer={offer.id} data-year={offer.year??''} data-total-rub={rub??''}><CatalogCard offer={offer} compact dense/></div>;
}
export function GeorgiaLocalReaderFixture({payload}:{payload:any}){
 useEffect(()=>{(window as any).__georgiaReady=true;},[]);
 const offer=payload.offer,scenario=offer?georgiaPreparedInitialScenario(offer):null;
 const presentation=offer?preparedGeorgiaDetailPresentation({prepared:true,market:'georgia',requestedCity:payload.query.city,
  draft:scenario?.draft||{},deliveryQuoteStatus:scenario?.calculation.deliveryQuote?.status}):null;
 return <main data-fixture-mode="controlled-runtime-fixture" data-generation={payload.query.preparedCut} className="ac-catalog-page ac-page-copy min-h-screen text-white">
  <div className="ac-catalog-shell mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8 md:py-10">
  {offer&&<header><span>Контрольный каталог · сохранённое поколение</span><h1>Автомобиль из Грузии</h1><p>Город: {payload.query.city} · Сохранённая цена и структура расчёта</p></header>}
  {offer&&presentation?<section data-detail-offer={offer.id} data-saved-detail-price data-total-rub={scenario?.calculation.totalRub??''}>
   <h2>{offer.make} {offer.model} · {offer.year||'Год уточняется'}</h2>
   <InlineOfferParameters offerId={offer.id} deliveryMarket="georgia" initial={presentation.initialDraft} initialScenario={scenario}
    preparedGeorgiaCityContext initialCurrencyRate={offer.calculationSnapshot?.currencyRate}
    priceIdentity={{preparedGeorgiaSelection:(offer as any).preparedGeorgiaSelection,id:offer.id,sourceId:offer.sourceId,offerType:offer.offerType,market:offer.market}}
    price={<PriceTrend hideAuctionGrade panel offer={offer} label={presentation.priceLabel}/>}>
    <section><h2>Характеристики</h2><p>{offer.engineCc} см³ · {offer.powerHp} л.с. · {offer.mileageKm} км</p></section>
   </InlineOfferParameters><a href={'/cars?'+new URLSearchParams(payload.query)}>Вернуться в каталог</a>
  </section>:<GeorgiaCatalogView initial={payload.query} facets={payload.result.facets} total={payload.result.total}
   page={payload.result.page} resultScope={JSON.stringify(['public','georgia'])}
   cards={payload.result.items.map((item:any)=><SavedGeorgiaCard key={item.id} offer={item}/>)}/>}
  </div>
 </main>;
}
if(typeof window!=='undefined'){
 (window as any).__georgiaHydrationErrors=[];
 hydrateRoot(document.getElementById('root')!,<GeorgiaLocalReaderFixture payload={(window as any).__georgiaPayload}/>,{onRecoverableError:error=>(window as any).__georgiaHydrationErrors.push(String(error))});
}

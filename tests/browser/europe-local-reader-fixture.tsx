import React, {useEffect} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {CatalogCard} from '../../apps/web/components/catalog/CatalogCard';
import {CatalogLoadMore} from '../../apps/web/components/catalog/CatalogLoadMore';
import {CatalogFilters} from '../../apps/web/components/catalog/CatalogFilters';
import {InlineOfferParameters} from '../../apps/web/components/catalog/InlineOfferParameters';
import {VehicleGallery} from '../../apps/web/components/catalog/VehicleGallery';
import {rankedCatalogImageUrls} from '../../apps/web/lib/catalog/image-quality';
import {PriceTrend} from '../../apps/web/components/catalog/PriceTrend';
import {preparedEuropeDetailPresentation} from '../../apps/web/lib/catalog/prepared-europe-detail-city';

export type EuropeBrowserPayload = {kind:'catalog'|'detail';query:Record<string,string>;result?:any;offer?:any;retained:any[]};

/** Only the Next transport is replaced. Every offer is read from the sealed
 * SQLite fixture by the real runtime reader; these are the production widgets. */
export function SavedEuropeCard({offer}:{offer:any}) {
  return <div data-saved-offer={offer.id} data-year={offer.year} data-total-rub={offer.totalRub ?? ''}>
    <CatalogCard offer={offer}/>
  </div>;
}

export function EuropeLocalReaderFixture({payload}:{payload:EuropeBrowserPayload}) {
  useEffect(()=>{(window as any).__europeReady=true;},[]);
  const offer=payload.offer;
  const presentation=offer?preparedEuropeDetailPresentation({prepared:true,market:'europe',requestedCity:payload.query.city,
    draft:{year:String(offer.year||''),vehicleCategory:'M1',fuel:offer.fuel,engineCc:String(offer.engineCc||''),
      powerHp:String(offer.powerHp||''),powerKw:String(offer.powerKw||'')},
    deliveryQuoteStatus:offer.calculationSnapshot?.deliveryQuote?.status}):null;
  return <main data-fixture-mode="controlled-runtime-fixture" data-generation={payload.query.preparedCut}>
    <header><span>Контрольный каталог · сохранённое поколение</span><h1>{offer?'Автомобиль из Европы':'Европа — каталог поставщика'}</h1>
      <p>Город: {payload.query.city} · {offer?'Сохранённая цена и структура расчёта':`${payload.result.total} автомобилей`}</p></header>
    {offer&&presentation?<section data-detail-offer={offer.id}>
      <h2>{offer.make} {offer.model} · {offer.year} г.</h2>
      <div data-supplier-gallery><VehicleGallery images={rankedCatalogImageUrls(offer)} preserveAllImages title={offer.make+' '+offer.model}/></div>
      <InlineOfferParameters offerId={offer.id} deliveryMarket="europe" initial={presentation.initialDraft}
        initialCurrencyRate={offer.calculationSnapshot?.currencyRate} preparedEuropeCityContext={presentation.pinnedCity}
        priceIdentity={{id:offer.id,sourceId:offer.sourceId,offerType:offer.offerType,market:offer.market}}
        price={<div data-saved-detail-price data-total-rub={offer.totalRub}><PriceTrend hideAuctionGrade panel
          className="ac-offer-price-panel" label={presentation.priceLabel} offer={offer}/></div>}
        originalBreakdown={<section data-saved-breakdown aria-label="Сохранённая структура цены"><h2>Структура цены</h2>
          {(offer.calculationSnapshot?.breakdown||[]).map((row:any)=><p key={row.id} data-price-line={row.id}
            data-price-amount-rub={row.amountRub}>{row.title||row.label} <strong>{Number(row.amountRub).toLocaleString('ru-RU')} ₽</strong></p>)}
        </section>}>
        <section><h2>Характеристики</h2><p>{offer.engineCc} см³ · {offer.powerHp} л.с. · {offer.mileageKm} км</p></section>
      </InlineOfferParameters>
      <a href={'/cars?'+new URLSearchParams(payload.query)}>Вернуться в каталог</a>
    </section>:<>
      <CatalogFilters initial={payload.query} facets={payload.result.facets} resultCount={payload.result.total}/>
      <CatalogLoadMore query={payload.query as any} initialPage={Number(payload.query.page)||1}
        initialTotal={payload.result.total} initialCount={payload.result.items.length}
        initialPageKey={payload.query.preparedCut} initialCards={payload.result.items.map((item:any)=><SavedEuropeCard key={item.id} offer={item}/>)}/>
    </>}
    <aside data-retained-markets><h2>Соседние сохранённые рынки</h2><div className="retained-grid">
      {payload.retained.map(item=><div key={item.id} data-retained-market={item.market} data-retained-id={item.id}
        data-retained-rub={item.totalRub}><CatalogCard offer={item} dense/></div>)}
    </div></aside>
  </main>;
}

if(typeof window!=='undefined') {
  (window as any).__europeHydrationErrors=[];
  hydrateRoot(document.getElementById('root')!,<EuropeLocalReaderFixture payload={(window as any).__europePayload}/>,{
    onRecoverableError:error=>(window as any).__europeHydrationErrors.push(String(error)),
  });
}

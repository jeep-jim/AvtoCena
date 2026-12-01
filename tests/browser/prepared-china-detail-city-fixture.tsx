import React, {useEffect} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {InlineOfferParameters} from '../../apps/web/components/catalog/InlineOfferParameters';
import {PriceTrend} from '../../apps/web/components/catalog/PriceTrend';
import {PreliminaryPrice} from '../../apps/web/components/catalog/PreliminaryPrice';
import {preparedChinaDetailPresentation} from '../../apps/web/lib/catalog/prepared-china-detail-city';

export type PreparedCityFixtureOptions = {
  audience:'guest'|'staff'; scenario:'pinned'|'preliminary'|'no-city';
};
const preparedTotal = 2500000;
const initial = {year:'2022', vehicleCategory:'M1', fuel:'petrol', engineCc:'1498', powerHp:'150', powerKw:'110.3248125'};
const rate = {currency:'CNY', effectiveRate:15, rateSource:'fixture-prepared', rateDate:'2026-11-01', sourcePrice:100000};

/** Synthetic values and identity. The editor, price components and city picker are real. */
export function PreparedChinaDetailCityFixture({options}:{options:PreparedCityFixtureOptions}) {
  const requestedCity = options.scenario === 'no-city' ? undefined : 'Новокузнецк';
  const preliminaryPricing = options.scenario === 'preliminary';
  const view = preparedChinaDetailPresentation({
    prepared:true, market:'china', requestedCity, draft:initial, preliminaryPricing,
    deliveryQuoteStatus:requestedCity ? 'estimated' : 'not_selected',
  });
  const totalRub = requestedCity ? preparedTotal : preparedTotal - 120000;
  const offer = {id:'qa-prepared-city', sourceId:'fixture', offerType:'classified', market:'china', fuel:'petrol', sourceCurrency:'CNY', sourcePrice:100000, totalRub, calculationSnapshot:{currencyRate:rate}};
  useEffect(() => { (window as any).__preparedCityReady = true; }, []);
  return <main data-offer-id="qa-prepared-city" data-fixture-scenario={options.scenario}>
    <InlineOfferParameters
      offerId="qa-prepared-city" deliveryMarket="china" initialCurrencyRate={rate}
      initial={view.initialDraft} preparedChinaCityContext={view.pinnedCity}
      localCitySelection={options.audience === 'staff'} canSave={options.audience === 'staff'}
      priceIdentity={{id:offer.id, sourceId:offer.sourceId, offerType:offer.offerType, market:offer.market}}
      price={<div data-prepared-price data-prepared-total={totalRub}>
        {preliminaryPricing
          ? <PreliminaryPrice offer={offer} label={view.priceLabel} className="ac-offer-price-panel" panel />
          : <PriceTrend hideAuctionGrade offer={offer} label={view.priceLabel} className="ac-offer-price-panel" panel />}
      </div>}
      originalBreakdown={<section data-prepared-breakdown aria-label="Сохранённая структура цены">
        <h2>Структура цены</h2>
        <p data-price-line="car" data-price-amount-rub="1500000">Цена автомобиля: 1 500 000 ₽</p>
        <p data-price-line="other" data-price-amount-rub="880000">Остальные платежи: 880 000 ₽</p>
        <p data-price-line="delivery-russia" data-price-amount-rub={requestedCity ? 120000 : 0}>Доставка по России{requestedCity ? ` · ${requestedCity}` : ''}: {requestedCity ? '120 000' : '0'} ₽</p>
      </section>}
    >
      <section aria-label="Характеристики автомобиля">Бензин · 1 498 см³ · 150 л.с.</section>
    </InlineOfferParameters>
  </main>;
}

if (typeof window !== 'undefined') {
  (window as any).__preparedCityHydrationErrors = [];
  hydrateRoot(document.getElementById('root')!, <PreparedChinaDetailCityFixture options={(window as any).__preparedCityOptions} />, {
    onRecoverableError:error => (window as any).__preparedCityHydrationErrors.push(String(error)),
  });
}

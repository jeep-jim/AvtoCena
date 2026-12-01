import React from 'react';
import {createRoot} from 'react-dom/client';
import {CatalogCard} from '../../apps/web/components/catalog/CatalogCard';
import {JapanSanctionsGuide} from '../../apps/web/components/catalog/JapanSanctionsGuide';
import {RoutePreloader} from '../../apps/web/components/layout/RoutePreloader';
import {japanSanctionsDescription} from '../../apps/web/lib/catalog/japan-sanctions-display';

// Synthetic, local-only auction examples. The actual card renders CatalogPrice,
// its seller/calculated variants and the real IntentPrefetchLink anchor.
const rate = {
  currency: 'JPY', sourcePrice: 1_000_000, effectiveRate: 0.6,
  previousEffectiveRate: 0.6, rateSource: 'cbr',
  rateDate: '2026-11-30', previousRateDate: '2026-11-27',
};
const common = {
  sourceId: 'ajes_japan_feed', market: 'japan', offerType: 'auction',
  catalogKind: 'auction_result', status: 'active', year: 2021,
  mileageKm: 42_000, transmission: 'automatic', drive: 'fwd', bodyType: 'sedan',
  sourcePrice: 1_000_000, sourceCurrency: 'JPY', auctionGrade: '4.5',
  auctionDate: '2026-11-27', cardImageUrl: '/fixture-car.svg', images: [],
  calculationSnapshot: {currencyRate: rate},
};
const seller = {
  catalogPricingMode: 'seller', calculationStatus: 'needs_data',
  totalRub: null, sellerPriceRub: 600_000,
};
const calculated = {
  catalogPricingMode: 'calculated', calculationStatus: 'ready',
  totalRub: 2_186_000, publicVisibleRub: 2_186_000,
  publicSpecificationVerified: true, cardProjectionVersion: 3,
};
const restrictedSeller = {
  ...common, ...seller, id: 'ajes-stats-sanctions-seller',
  make: 'Honda', model: 'Freed', engineCc: 1496, fuel: 'hybrid',
  powertrainKind: 'other_hybrid', powerHp: null,
  operational: {raw: {sourcePower: '88'}},
  japanExportRestriction: {
    status: 'needs_review', reason: 'hybrid', ruleVersion: 'jp-2023-08-09',
    ruleUrl: 'https://www.meti.go.jp/press/2023/07/20230728001/20230728001.html',
  },
};
const cases = [
  {key: 'seller-sanctions', offer: restrictedSeller},
  {key: 'calculated-sanctions', offer: {
    ...common, ...calculated, id: 'ajes-stats-sanctions-calculated',
    make: 'Audi', model: 'A4', engineCc: 1984, fuel: 'petrol',
    powertrainKind: 'combustion', powerHp: 150,
    japanExportRestriction: {
      status: 'restricted', reason: 'engine_over_1900cc', ruleVersion: 'jp-2023-08-09',
      ruleUrl: 'https://www.meti.go.jp/press/2023/07/20230728001/20230728001.html',
    },
  }},
  {key: 'seller-sold', offer: {
    ...common, ...seller, id: 'ajes-stats-unrestricted-seller',
    make: 'Toyota', model: 'Corolla', engineCc: 1496, fuel: 'petrol',
    powertrainKind: 'combustion', powerHp: null,
    operational: {raw: {sourcePower: '109'}},
  }},
  {key: 'calculated-sold', offer: {
    ...common, ...calculated, id: 'ajes-stats-unrestricted-calculated',
    make: 'Toyota', model: 'Corolla', engineCc: 1496, fuel: 'petrol',
    powertrainKind: 'combustion', powerHp: 109,
  }},
];

function Fixture() {
  return <><RoutePreloader /><main className="ac-page-copy mx-auto max-w-[1260px] px-3 pb-12 pt-6 md:px-6">
    <h1 className="mb-5 text-2xl font-bold">Санкции — проверка интерфейса</h1>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-fixture-cards>
      {cases.map(({key, offer}) => <section key={key} data-fixture-card={key} className="min-w-0">
        <CatalogCard offer={offer} dense />
      </section>)}
    </div>
    <section data-fixture-detail className="mt-8 max-w-xl rounded-2xl border border-[var(--ac-border)] p-4">
      <h2 className="text-lg font-bold">Honda Freed · открытая карточка</h2>
      <JapanSanctionsGuide variant="detail" description={japanSanctionsDescription(restrictedSeller as any)} />
    </section>
  </main></>;
}

createRoot(document.getElementById('root')!).render(<Fixture />);

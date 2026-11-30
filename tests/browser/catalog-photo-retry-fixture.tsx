import React, {useEffect, useState} from 'react';
import {createRoot, hydrateRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {CatalogCover} from '../../apps/web/components/catalog/CatalogCover';
import {CatalogCard} from '../../apps/web/components/catalog/CatalogCard';
import {CatalogSelectionOutlet, CatalogSelectionProvider} from '../../apps/web/components/catalog/CatalogSelectionContext';
import '../../apps/web/components/catalog/catalog-sidebar.css';
import {VehicleGallery} from '../../apps/web/components/catalog/VehicleGallery';
import {PhotoBrowser} from '../../apps/web/components/catalog/PhotoBrowser';

type PhotoState = {src: string; secondSrc: string; mode: 'cover'|'card'|'list'|'gallery'|'browser'; shown: boolean; eager: boolean; belowFold: boolean; revision: number};
export function PhotoRetryFixture({initial = {}}: {initial?: Partial<PhotoState>}) {
  const [photo, setPhoto] = useState<PhotoState>({src: '', secondSrc: '', mode: 'cover', shown: false, eager: true, belowFold: false, revision: 0, ...initial});
  useEffect(() => {
    (window as any).__photoRetryFixture.configure = (next: Partial<PhotoState>) => {
      flushSync(() => setPhoto(current => ({...current, ...next, revision: current.revision + 1})));
    };
    (window as any).__photoRetryFixture.ready = true;
  }, []);
  const card = <CatalogCard dense eagerPrefetch offer={{id: 'ajes-stats-fixture-card', sourceId: 'ajes_japan_feed', market: 'japan',
    make: 'Audi', model: 'A4', trim: 'Avant 1.4 TFSI Sport', year: 2017, cardImageUrl: photo.src,
    catalogPricingMode: 'seller', calculationStatus: 'needs_data', sourcePrice: 169000, sourceCurrency: 'JPY', sellerPriceRub: 84500,
    calculationSnapshot: {currencyRate: {currency: 'JPY', sourcePrice: 169000, effectiveRate: 0.5, rateSource: 'cbr'}}}} />;
  return <main className="ac-offer-page">
    <h1>Фото автомобиля</h1>
    <div style={{height: photo.belowFold ? 5000 : 0}} aria-hidden="true" />
    <div id="photo-cover" data-revision={photo.revision} data-mode={photo.mode}>
      {photo.mode === 'list' ? <CatalogSelectionProvider dealerLayout>
        <CatalogSelectionOutlet dealerLayout/>{photo.shown ? card : null}
      </CatalogSelectionProvider> : photo.shown ? photo.mode === 'gallery'
        ? <VehicleGallery images={photo.secondSrc ? [photo.src, photo.secondSrc] : [photo.src]} title="Тестовый автомобиль"/>
        : photo.mode === 'browser'
          ? <PhotoBrowser images={[photo.src]} title="Тестовый автомобиль" onClose={() => setPhoto(current => ({...current, shown: false}))}/>
          : photo.mode === 'card'
            ? card
          : <a data-cover-link href="/unexpected-navigation" style={{display: 'block', width: '100%', height: '100%'}}><CatalogCover src={photo.src} alt="Тестовый автомобиль" eager={photo.eager} /></a>
        : null}
    </div>
  </main>;
}

if (typeof window !== 'undefined') {
  (window as any).__photoRetryFixture = {ready: false, errors: 0, loads: 0};
  for (const event of ['error', 'load']) document.addEventListener(event, target => {
    if (target.target instanceof HTMLImageElement) {
      (window as any).__photoRetryFixture[event === 'error' ? 'errors' : 'loads']++;
    }
  }, true);
  const initial = (window as any).__photoRetryInitial || {};
  if ((window as any).__photoRetryHydrate) hydrateRoot(document.getElementById('root')!, <PhotoRetryFixture initial={initial}/>);
  else createRoot(document.getElementById('root')!).render(<PhotoRetryFixture initial={initial}/>);
}

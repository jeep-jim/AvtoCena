import React,{useEffect} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {DeferredOfferRecommendations} from '../../apps/web/components/catalog/DeferredOfferRecommendations';
import {CatalogCard} from '../../apps/web/components/catalog/CatalogCard';
import {DealerBrowsingProvider} from '../../apps/web/components/dealers/DealerBrowsingContext';

export function GeorgiaRelatedOffersFixture({initial}:{initial:any}) {
  useEffect(()=>{(window as any).__georgiaRelatedReady=true;},[]);
  return <DealerBrowsingProvider dealer={null}>
    <main className="ac-page-copy mx-auto max-w-[1400px] px-4 py-6 md:px-8" data-fixture-mode="controlled-runtime-fixture">
      <h1 className="text-3xl font-black">{initial.target?'Переход по карточке':'Похожие автомобили из Грузии'}</h1>
      <p className="mt-3">Контрольные сохранённые предложения · {initial.city}</p>
      {initial.target?<section data-opened-offer={initial.target.id} className="mt-6 max-w-sm"><CatalogCard offer={initial.target} deliveryCity={initial.city} compact/></section>:<>
        <section aria-label="Основная карточка" style={{minHeight:1700}}>Цена и характеристики доступны до запроса рекомендаций.</section>
        <DeferredOfferRecommendations offerId={initial.id} city={initial.city} preparedCut={initial.preparedCut} markets={initial.markets}/>
      </>}
    </main>
  </DealerBrowsingProvider>;
}

if(typeof window!=='undefined') {
  (window as any).__georgiaRelatedHydrationErrors=[];
  hydrateRoot(document.getElementById('root')!,<GeorgiaRelatedOffersFixture initial={(window as any).__georgiaRelatedInitial}/>,{
    onRecoverableError:error=>(window as any).__georgiaRelatedHydrationErrors.push(String(error)),
  });
}

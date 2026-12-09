import React,{useEffect} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {InlineOfferParameters} from '../../apps/web/components/catalog/InlineOfferParameters';
import {PriceTrend} from '../../apps/web/components/catalog/PriceTrend';

/** Real editor and saved-price presentation, with synthetic source/auth and an
 * isolated instance of the actual server save/read implementation. */
export function PreparedSavedCalculationFixture({options}:{options:any}){
 useEffect(()=>{(window as any).__preparedSavedReady=true;},[]);
 return <main data-offer-id={options.offerId} data-offer-share-name="Toyota Yaris Cross" data-fixture-saved-version={options.savedCalculation?.version||''}>
  <h1>Toyota Yaris Cross</h1>
  <InlineOfferParameters {...options} price={<PriceTrend hideAuctionGrade panel label="Стоимость под ключ" offer={options.sourceOffer} className="ac-offer-price-panel"/>}>
   <p>Фикстура сохранения параметров</p>
  </InlineOfferParameters>
 </main>;
}
if(typeof window!=='undefined'){
 (window as any).__preparedSavedHydrationErrors=[];
 hydrateRoot(document.getElementById('root')!,<PreparedSavedCalculationFixture options={(window as any).__preparedSavedOptions}/>,{
  onRecoverableError:error=>(window as any).__preparedSavedHydrationErrors.push(String(error)),
 });
}

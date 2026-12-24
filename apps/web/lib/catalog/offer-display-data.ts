import {enrichOfferWithKnowledgeCore} from './knowledge-core';
import {aleadoIdentity,upcomingAleado} from './aleado-identity';
import {preparedEditorialDisplay} from './prepared-editorial-detail';
import {preparedManagementVisibleRub} from './prepared-management-calculation';
import {europeLocalOfferGuard,PreparedEuropeUnavailable} from './europe-local-reader';
import {georgiaLocalOfferGuard,PreparedGeorgiaUnavailable} from './georgia-local-reader';
import {greenLocalOfferGuard,PreparedGreenUnavailable} from './green-local-reader';
import {publicGreenOffer} from './green-corner';
import {uaeLocalOfferGuard,PreparedUaeUnavailable} from './uae-local-reader';
import {invalidateManagementPrice} from './management-knowledge';
import {applyCatalogEditorial,readCatalogEditorial} from './editorial';
import {cache} from 'react';
import {applyUaeManualSpecifications} from './uae-manual-specifications';
import {safePublicPricing} from './safe-public-pricing';
import {enrichOfferWithSourceTableParameters} from './source-table-displacement';
import {restoreProAuctionsPower} from './proauctions-source-parameters';
import {applyActiveBusinessPricing} from './live-business-pricing';
import {isSellerPricedOffer} from './seller-price-contract';
import {hasModificationSelection,withoutDeliveredPrice} from './modification-contract';
import {calculateSelectedModification,conditionalModificationRub} from './modification-recovery';
import {enrichOfferForDisplay} from './display-enrichment';
import {normalizeVehicleOfferSpecs} from './spec-normalization';
import {publicOffer} from './storage';
import {catalogOfferVisibleRub} from './public-priority';
import {calculateOfferWithRussiaCustoms,calculateOfferWithUserPowerScenario} from './customs-pricing';
import {readCatalogPowerScenario} from './power-scenario';
import type {VehicleOffer} from './types';

import {preparedChinaOfferGuard,PreparedChinaFixtureUnavailable} from './prepared-china-http-fixture';
import {chinaLocalOfferGuard} from './china-local-reader';
import {koreaLocalOfferGuard,PreparedKoreaUnavailable} from './korea-local-reader';

// One request-local calculation feeds the visible page and link metadata.
export const resolveOfferDisplay = cache(async (storedOffer:VehicleOffer,safeRequestedPowerHp=0,modificationId='')=>{
  // Active auction lots are informational. The page and metadata already applied editorial visibility.
  if(aleadoIdentity(storedOffer)&&upcomingAleado(storedOffer)){
    const enriched=await enrichOfferWithKnowledgeCore(storedOffer).catch(()=>storedOffer);
    const raw=publicOffer(enriched) as any;
    return {offer:enriched,sellerPricing:false,selectionRequired:false,selectedModification:null,enrichedOffer:enriched,
      normalizedEnrichedOffer:enriched,initialPublic:raw,pricedOffer:enriched,raw,visibleRub:0,preparedEditorial:null};
  }
  const georgia=georgiaLocalOfferGuard(storedOffer);
  if(georgia&&!(safeRequestedPowerHp||modificationId)){
    georgia();const raw=publicOffer(storedOffer) as any;
    const calculation=raw.preparedGeorgiaCalculation?.calculation,visibleRub=Number(calculation?.totalRub)||0;
    if(visibleRub&&(!Number.isFinite(visibleRub)||visibleRub<=0||visibleRub>Number.MAX_SAFE_INTEGER||calculation.breakdown.reduce((sum:number,line:any)=>sum+line.amountRub,0)!==visibleRub))throw new PreparedGeorgiaUnavailable('saved_calculation');
    return preparedEditorialDisplay(storedOffer,{offer:storedOffer,sellerPricing:!visibleRub&&isSellerPricedOffer(storedOffer),selectionRequired:!visibleRub&&hasModificationSelection(storedOffer),selectedModification:null,
      enrichedOffer:storedOffer,normalizedEnrichedOffer:storedOffer,initialPublic:raw,pricedOffer:storedOffer,raw,visibleRub});
  }
  if(georgia){georgia();storedOffer={...storedOffer,preparedGeorgiaSelection:undefined,preparedGeorgiaCityPrices:undefined,preparedGeorgiaCalculation:undefined} as VehicleOffer;}

  const green=greenLocalOfferGuard(storedOffer);
  if(green&&!(safeRequestedPowerHp||modificationId)){
    green();const raw=publicGreenOffer(storedOffer) as any;
    const calculation=raw.preparedGreenCalculation?.calculation,visibleRub=Number(calculation?.totalRub)||0;
    if(visibleRub&&(!Number.isFinite(visibleRub)||visibleRub<=0||visibleRub>Number.MAX_SAFE_INTEGER||calculation.breakdown.reduce((sum:number,line:any)=>sum+line.amountRub,0)!==visibleRub))throw new PreparedGreenUnavailable('saved_calculation');
    return preparedEditorialDisplay(storedOffer,{offer:storedOffer,sellerPricing:!visibleRub&&isSellerPricedOffer(storedOffer),selectionRequired:!visibleRub&&hasModificationSelection(storedOffer),selectedModification:null,
      enrichedOffer:storedOffer,normalizedEnrichedOffer:storedOffer,initialPublic:raw,pricedOffer:storedOffer,raw,visibleRub});
  }
  if(green){green();storedOffer={...storedOffer,preparedGreenSelection:undefined,preparedGreenCityPrices:undefined,preparedGreenCalculation:undefined} as VehicleOffer;}

  const europePrepared=europeLocalOfferGuard(storedOffer);
  if(europePrepared&&!(safeRequestedPowerHp||modificationId)){
    europePrepared();
    const raw=publicOffer(storedOffer),visibleRub=preparedManagementVisibleRub(storedOffer)||catalogOfferVisibleRub(raw),pending=!(Number(storedOffer.totalRub)>0);
    if(!pending&&(!visibleRub||visibleRub!==storedOffer.totalRub))throw new PreparedEuropeUnavailable('saved_price');
    return preparedEditorialDisplay(storedOffer,{offer:storedOffer,sellerPricing:pending,selectionRequired:pending&&hasModificationSelection(storedOffer),selectedModification:null,enrichedOffer:storedOffer,
      normalizedEnrichedOffer:storedOffer,initialPublic:raw,pricedOffer:storedOffer,raw,visibleRub});
  }
  if(europePrepared){
    europePrepared();
    // An explicit individual scenario is a new calculation. Its detached row
    // cannot be mistaken for the immutable catalog quote or mutate that quote.
    storedOffer={...storedOffer,preparedEuropeSelection:undefined,preparedEuropeCityPrices:undefined} as VehicleOffer;
  }
  const uaePrepared=uaeLocalOfferGuard(storedOffer);
  if(uaePrepared&&!(safeRequestedPowerHp||modificationId)){
    uaePrepared();
    const raw=publicOffer(storedOffer),visibleRub=preparedManagementVisibleRub(storedOffer)||catalogOfferVisibleRub(raw),pending=!(Number(storedOffer.totalRub)>0);
    if(!pending&&(!visibleRub||visibleRub!==storedOffer.totalRub))throw new PreparedUaeUnavailable('saved_price');
    return preparedEditorialDisplay(storedOffer,{offer:storedOffer,sellerPricing:pending,selectionRequired:pending&&hasModificationSelection(storedOffer),selectedModification:null,enrichedOffer:storedOffer,
      normalizedEnrichedOffer:storedOffer,initialPublic:raw,pricedOffer:storedOffer,raw,visibleRub});
  }
  if(uaePrepared){
    uaePrepared();
    // An explicit individual scenario is a new calculation. Its detached row
    // cannot be mistaken for the immutable catalog quote or mutate that quote.
    storedOffer={...storedOffer,preparedUaeSelection:undefined,preparedUaeCityPrices:undefined} as VehicleOffer;
  }
  const korean=koreaLocalOfferGuard(storedOffer);
  if(korean&&!(safeRequestedPowerHp||modificationId)){
    korean();
    const raw=publicOffer(storedOffer),visibleRub=preparedManagementVisibleRub(storedOffer)||catalogOfferVisibleRub(raw),pending=!(Number(storedOffer.totalRub)>0);
    if(!pending&&(!visibleRub||visibleRub!==storedOffer.totalRub))throw new PreparedKoreaUnavailable('saved_price');
    return preparedEditorialDisplay(storedOffer,{offer:storedOffer,sellerPricing:pending,selectionRequired:pending&&hasModificationSelection(storedOffer),selectedModification:null,enrichedOffer:storedOffer,
      normalizedEnrichedOffer:storedOffer,initialPublic:raw,pricedOffer:storedOffer,raw,visibleRub});
  }
  if(korean){
    korean();
    // An explicit individual scenario is a new calculation. Its detached row
    // cannot be mistaken for the immutable catalog quote or mutate that quote.
    storedOffer={...storedOffer,preparedKoreaSelection:undefined,preparedKoreaCityPrices:undefined} as VehicleOffer;
  }
  const prepared=preparedChinaOfferGuard(storedOffer);
  if(prepared){
    if(safeRequestedPowerHp||modificationId)throw new PreparedChinaFixtureUnavailable();
    const raw=publicOffer(storedOffer), visibleRub=preparedManagementVisibleRub(storedOffer)||catalogOfferVisibleRub(raw);
    const pending=!!chinaLocalOfferGuard(storedOffer)&&!(Number(storedOffer.totalRub)>0);
    if(!pending&&(!visibleRub||visibleRub!==storedOffer.totalRub))throw new PreparedChinaFixtureUnavailable();
    await prepared();
    return preparedEditorialDisplay(storedOffer,{offer:storedOffer,sellerPricing:pending,selectionRequired:pending&&hasModificationSelection(storedOffer),selectedModification:null,enrichedOffer:storedOffer,
      normalizedEnrichedOffer:storedOffer,initialPublic:raw,pricedOffer:storedOffer,raw,visibleRub});
  }
  const editorial=await readCatalogEditorial();
  const sourceOffer = enrichOfferWithSourceTableParameters(restoreProAuctionsPower(applyCatalogEditorial(storedOffer,editorial)));
  const restoredOffer = applyUaeManualSpecifications(sourceOffer);
  const safeOffer = safePublicPricing(invalidateManagementPrice(restoredOffer));
  const offer = safeOffer.editorialPriceKey || safeOffer.catalogPricingMode === 'seller' || safeOffer.market === 'china' ? await applyActiveBusinessPricing(safeOffer) : safeOffer;

  const sellerPricing = isSellerPricedOffer(offer);
  const selectionRequired = hasModificationSelection(offer);
  const selectedModification = selectionRequired && modificationId
    ? await calculateSelectedModification(offer, modificationId) : null;
  const enrichedOffer = selectionRequired || sellerPricing ? offer : await enrichOfferForDisplay(offer);
  // Normalize while the trusted immutable identity evidence is still present.
  // publicOffer deliberately removes operational fields; running it first used
  // to erase resolver-backed variants such as UX250h before powertrain safety
  // could correct the stale combustion classification.
  const normalizedEnrichedOffer: any = applyCatalogEditorial(selectionRequired || sellerPricing ? enrichedOffer : normalizeVehicleOfferSpecs(enrichedOffer),editorial);
  const initialPublic: any = publicOffer(normalizedEnrichedOffer);
  const initialVisibleRub = catalogOfferVisibleRub(initialPublic);
  const pricedOffer = sellerPricing ? normalizedEnrichedOffer : selectionRequired ? selectedModification || withoutDeliveredPrice(offer) : safeRequestedPowerHp
    ? await calculateOfferWithUserPowerScenario(normalizedEnrichedOffer as any, safeRequestedPowerHp)
    : initialVisibleRub > 0
      ? normalizedEnrichedOffer
      : await calculateOfferWithRussiaCustoms(normalizedEnrichedOffer as any);
  const raw: any = applyCatalogEditorial(selectionRequired || sellerPricing ? publicOffer(pricedOffer) : normalizeVehicleOfferSpecs(publicOffer(pricedOffer)),editorial);
  const powerScenario = readCatalogPowerScenario(raw);
  const customerScenarioRub = safeRequestedPowerHp
    && !selectionRequired
    && raw.calculationSnapshot?.customs?.status === "ready"
    && raw.calculationSnapshot?.priceIncludesAllCustoms === true
    && powerScenario?.source === "customer_input"
    && Number(raw.totalRub || 0) > 0
      ? Math.round(Number(raw.totalRub))
      : 0;
  const modificationRub = selectedModification ? conditionalModificationRub(selectedModification) : 0;
  const visibleRub = modificationRub || customerScenarioRub || catalogOfferVisibleRub(raw);
  const learned=(offer.operational as any)?.managementKnowledge?.parameters||{};
  const displayFields=Object.fromEntries(Object.entries(learned).filter(([key])=>['drive','bodyType','transmission'].includes(key)&&!(offer as any)[key]));
  return {offer:{...offer,...displayFields},sellerPricing,selectionRequired,selectedModification,enrichedOffer,normalizedEnrichedOffer,initialPublic,pricedOffer,raw,visibleRub,preparedEditorial:null};
});

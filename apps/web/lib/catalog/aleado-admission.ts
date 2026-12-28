import {withFactoryFuel} from './aleado-fuel';
import {aleadoOffer,type AleadoLot} from './aleado-lot';
import {applyJapanFactoryFuel} from '../encyclopedia/japan-fuel-reference';
import {applyEncyclopediaCalculation} from '../encyclopedia/calculation-index';
import {applyCatalogEditorial,editorialHidden} from './editorial';
import {applyJapanOwnerSpecifications} from './japan-owner-specifications';
import {applyJapanBodyEvidence} from './japan-body-evidence';
import {catalogInventoryAgeDecision,catalogVehicleExcluded} from './inventory-admission';
import type {CurrencyRateSnapshot} from './rates';
import type {AjesAdmissionSnapshot} from './ajes-admission';
import type {VehicleOffer} from './types';

// A single immutable rates/knowledge snapshot is supplied for a whole generation.
export function admitAleadoLot(row:AleadoLot,observedAt:string,context:AjesAdmissionSnapshot & {reference?:ReturnType<typeof import('../encyclopedia/aleado-reference').loadAleadoReference>},
 rate:Omit<CurrencyRateSnapshot,'sourcePrice'|'sourcePriceRub'>):VehicleOffer|null{
 // Defense in depth for unclassified freight vehicles in either feed.
 const vehicle=[row.make,row.model,row.trim].join(' ').normalize('NFKC').replaceAll('_',' ');
 if(/\b(?:TRUCKS?|BOTTLE|CANTER|ELF|DUTRO|TITAN|DYNA|TOYO ?ACE|CONDOR|FORWARD|RANGER|GIGA|PROFIA|FIGHTER|SUPER GREAT|QUON|ATLAS|DUMP|CRANE|TANKER|FLAT ?BED|MIXER|REFRIGERATOR|CAR CARRIER|TRAILER|FORKLIFT)\b|トラック|ダンプ|クレーン/i.test(vehicle))return null;
 if(!row.photoNumbers.length && !(row.section==='sold' && row.confirmedSold && row.endJpy>0 && /^USS /i.test(row.auction)))return null;
 let offer=withFactoryFuel(aleadoOffer(row,observedAt,context.calculationIndex));
 if(rate.currency!=='JPY'||!['cbr','cbr_live'].includes(rate.rateSource)||
    !Number.isFinite(rate.effectiveRate)||rate.effectiveRate<=0)throw Error('aleado_invalid_rate');
 if(offer.sourcePrice!==null&&offer.sourcePrice>0){
  const sourcePrice=offer.sourcePrice,sourcePriceRub=Math.round(sourcePrice*rate.effectiveRate);
  offer={...offer,catalogPricingMode:'seller',sellerPriceRub:sourcePriceRub,
   calculationSnapshot:{currencyRate:{...rate,sourcePrice,sourcePriceRub},sourcePriceRub,pricingConfidence:'unavailable'}};
 }
 offer=applyJapanFactoryFuel(applyEncyclopediaCalculation(applyJapanFactoryFuel(offer),context.calculationIndex));
 if(editorialHidden(offer,context.editorial))return null;
 offer=applyCatalogEditorial(offer,context.editorial);
 const supplied=(offer.operational?.raw as any)?.aleadoVolume;
 const cc=offer.engineCc||((supplied as any)?.id===offer.id?row.engineCc:undefined);
 const reference=context.reference?.({...offer,engineCc:cc,fuel:offer.operational?.fuelDefault?undefined:offer.fuel});
 if(reference&&!('manualEditedAt' in offer)&&!offer.editorialSpecifications){
  const engineCc=cc;
  offer={...offer,engineCc,fuel:reference.fuel,
   japanSupplierPower:{source:'aleado_catalog',offerId:offer.id,hp:reference.powerHp,unit:'hp',
    combustionPreviewEligible:true,year:offer.year,make:offer.make,model:offer.model,trim:offer.trim,fuel:reference.fuel,cc:engineCc},
   operational:{...offer.operational,fuelDefault:undefined,aleadoReference:{factoryCc:reference.displacement,ids:reference.ids,engineCode:reference.engineCode}}};
 }
 offer=applyJapanBodyEvidence(applyJapanOwnerSpecifications(offer));
 if(!catalogInventoryAgeDecision(offer).eligible||catalogVehicleExcluded(offer))return null;
 if(row.section==='trades')return {...offer,status:'active',priceMode:'auction_start',calculationStatus:'auction_start',totalRub:null};
 return offer;
}

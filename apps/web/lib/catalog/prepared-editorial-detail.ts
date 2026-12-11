import {cache} from 'react';
import {matchingEditorial,readCatalogEditorialFresh,type CatalogEditorialEntry,type CatalogEditorialIndex} from './editorial';
import {chinaLocalOfferGuard} from './china-local-reader';
import {koreaLocalOfferGuard} from './korea-local-reader';
import {uaeLocalOfferGuard} from './uae-local-reader';
import {europeLocalOfferGuard} from './europe-local-reader';
import {greenLocalOfferGuard} from './green-local-reader';
import {georgiaLocalOfferGuard} from './georgia-local-reader';
import type {VehicleOffer} from './types';
import {withoutManagementCalculation} from './management-calculation-view';
import {isSellerPricedOffer} from './seller-price-contract';
import {hasModificationSelection} from './modification-contract';

// A fresh, bounded editorial snapshot is shared only inside this render. A
// different worker's successful save must not wait for the process's 5s cache.
const readIndex=async()=>{
 const index=await readCatalogEditorialFresh();
 if(!index||typeof index!=='object'||!index.entries||typeof index.entries!=='object'||Array.isArray(index.entries)||Buffer.byteLength(JSON.stringify(index))>8*1024*1024)throw Error('prepared_editorial_index');
 return index;
};
export const readPreparedEditorialIndex=typeof cache==='function'?cache(readIndex):readIndex;
const guardFor=(offer:VehicleOffer)=>chinaLocalOfferGuard(offer)||koreaLocalOfferGuard(offer)||uaeLocalOfferGuard(offer)||europeLocalOfferGuard(offer)||greenLocalOfferGuard(offer)||georgiaLocalOfferGuard(offer);
const specificationKeys=['bodyType','drive','transmission','color'] as const;
const quoteFields={totalRub:null,previousTotalRub:null,priceDeltaRub:null,sellerPriceRub:undefined,publicVisibleRub:undefined,publicSpecificationVerified:false,
 calculationStatus:'needs_data',calculationSnapshot:undefined,chinaPriceConversion:undefined,savedCalculationPreview:undefined,deliveredCalculationPreview:undefined,japanDeliveredPreview:undefined,
 preparedGreenCalculation:undefined,preparedGeorgiaCalculation:undefined,preparedChinaCityPrices:undefined,preparedKoreaCityPrices:undefined,
 preparedUaeCityPrices:undefined,preparedEuropeCityPrices:undefined,preparedGreenCityPrices:undefined,preparedGeorgiaCityPrices:undefined};
export type PreparedEditorialDetail={offer:VehicleOffer;entry?:CatalogEditorialEntry;hidden:boolean;changed:boolean;quoteInvalidated:boolean;sourceResetPending:boolean;patch:Record<string,unknown>};

export function matchingDetailEditorial(offer:VehicleOffer,index:CatalogEditorialIndex){
 const candidate=matchingEditorial(offer,index);
 return candidate&&candidate.id===offer.id&&candidate.market===offer.market&&candidate.sourceId===offer.sourceId&&candidate.sourceOfferId===offer.sourceOfferId?candidate:undefined;
}
function project(offer:VehicleOffer,index:CatalogEditorialIndex):PreparedEditorialDetail{
 const entry=matchingDetailEditorial(offer,index);
 if(!entry)return {offer,hidden:false,changed:false,quoteInvalidated:false,sourceResetPending:false,patch:{}};
 const patch:Record<string,unknown>={editorialTitle:entry.title||undefined};
 if(entry.photos){patch.cardImageUrl=entry.photos[0];patch.images=entry.photos.map((url,i)=>({id:`editorial-${i}`,url,mimeType:'image/webp',size:0}));}
 let sourceResetPending=false;
 if(entry.specifications!==undefined){
  patch.editorialSpecifications=entry.specifications;
  for(const key of specificationKeys){
   if(entry.specifications[key])patch[key]=entry.specifications[key];
   // A generation may already contain a previous manual override. Its
   // original supplier field is not recoverable from that override alone.
   else if(offer.editorialSpecifications?.[key]){patch[key]=undefined;if(key==='bodyType')sourceResetPending=true;}
  }
 }
 if(entry.sellerPrice){patch.sourcePrice=entry.sellerPrice.amount;patch.sourceCurrency=entry.sellerPrice.currency;patch.editorialPriceKey=JSON.stringify([entry.sellerPrice.amount,entry.sellerPrice.currency]);}
 else if(entry.sellerPrice===null&&offer.editorialPriceKey){patch.sourcePrice=0;patch.editorialPriceKey=undefined;sourceResetPending=true;}
 const view={...offer,...patch} as VehicleOffer;
 const quoteInvalidated=sourceResetPending||view.sourcePrice!==offer.sourcePrice||view.sourceCurrency!==offer.sourceCurrency||view.bodyType!==offer.bodyType;
 if(quoteInvalidated)Object.assign(patch,quoteFields);
 return {offer:{...offer,...patch} as VehicleOffer,entry,hidden:entry.status!=='visible',changed:true,quoteInvalidated,sourceResetPending,patch};
}

/** No cloned object receives the reader's proof. The immutable source is
 * checked before and after the bounded read, then kept separate from its view. */
async function readPreparedState(offer:VehicleOffer,snapshot?:CatalogEditorialIndex){
 const guard=guardFor(offer);if(!guard)return null;
 guard();const index=snapshot??await readPreparedEditorialIndex();guard();
 return {detail:project(offer,index),index};
}
export async function readPreparedEditorialDetail(offer:VehicleOffer,snapshot?:CatalogEditorialIndex):Promise<PreparedEditorialDetail|null>{
 return (await readPreparedState(offer,snapshot))?.detail||null;
}

/** Called only after the existing resolver has verified its frozen quote and
 * produced the public DTO. No view copy goes back through legacy pricing. */
export async function preparedEditorialDisplay<T extends {offer:VehicleOffer;enrichedOffer:VehicleOffer;normalizedEnrichedOffer:any;initialPublic:any;pricedOffer:VehicleOffer;raw:any;visibleRub:number}>(source:VehicleOffer,display:T){
 const editorial=await readPreparedEditorialDetail(source);
 const learned=(source as any).savedCalculationPreview?.managementLearned===true;
 if(!learned&&(!editorial||!editorial.changed))return {...display,preparedEditorial:editorial};
 const view=(row:any)=>({...withoutManagementCalculation(row,source),...editorial?.patch});
 const offer=view(source);
 return {...display,offer,enrichedOffer:view(display.enrichedOffer),normalizedEnrichedOffer:view(display.normalizedEnrichedOffer),
  initialPublic:view(display.initialPublic),pricedOffer:view(display.pricedOffer),raw:view(display.raw),visibleRub:learned||editorial?.quoteInvalidated?0:display.visibleRub,
  ...(learned&&!editorial?.quoteInvalidated?{sellerPricing:isSellerPricedOffer(offer),selectionRequired:hasModificationSelection(offer)}:{}),
  preparedEditorial:editorial?{...editorial,offer}:null};
}

/** Explicit calculation/save accepts fresh editorial inputs on a detached
 * current record. Reset without supplier provenance cannot issue a new quote. */
export async function editorialCalculationOffer(source:VehicleOffer){
 const prepared=await readPreparedState(source);
 if(prepared)return {offer:prepared.detail.hidden?null:prepared.detail.offer,sourceResetPending:prepared.detail.sourceResetPending,snapshot:prepared.index};
 const index=await readPreparedEditorialIndex();
 const view=project(source,index);
 return {offer:view.hidden?null:view.offer,sourceResetPending:view.sourceResetPending,snapshot:index};
}

import type { VehicleOffer } from "./types";
export type SavedCalculationPreview = {
 catalogSaved?:true;
 managementLearned?:boolean;
 managementSource?:import('./management-calculation-view').ManagementCalculationBaseline;
 power30Precedent?:{kw:number;method:string;certified:false;requiresConfirmation:true};
 depositCostIncluded?:boolean;
 version:string; totalRub:number; deliveryCity:string;
 deliveryPricingBasis?:import("./card-city-delivery").DeliveryPricingBasis; parameters:Partial<VehicleOffer>; currencyRate?:any; utilizationPowerKw?:number;
};
export function savedCalculationPreviewRub(preview:SavedCalculationPreview|undefined):number {
 return preview && Number.isFinite(preview.totalRub) && preview.totalRub>0 ? preview.totalRub : 0;
}
/** Only a verified, city-neutral manual quote may take priority over a prepared price. */
export function isCatalogSavedPreview(preview?:SavedCalculationPreview|null):preview is SavedCalculationPreview & {catalogSaved:true} {
 const basis=preview?.deliveryPricingBasis;
 return preview?.catalogSaved===true && !!savedCalculationPreviewRub(preview) && preview.deliveryCity==="" &&
  !!preview.version && !!preview.parameters && typeof preview.parameters==="object" && !Array.isArray(preview.parameters) &&
  basis?.deliveryRub===0 && Number.isFinite(basis.subtotalRub) && basis.subtotalRub>=0 &&
  Array.isArray(basis.percents) && basis.percents.every(value=>Number.isFinite(value)&&value>=0);
}
/** A manager's saved scenario is a display overlay, never imported source evidence. */
export function offerWithSavedPreview(offer:any) {
 const preview:SavedCalculationPreview|undefined=offer.savedCalculationPreview;
 if(!preview || !savedCalculationPreviewRub(preview))return offer;
 return {...offer,...preview.parameters,...(preview.currencyRate?.currency && preview.currencyRate?.sourcePrice ? {sourcePrice:preview.currencyRate.sourcePrice,sourceCurrency:preview.currencyRate.currency} : {}),power30MinKwByMotor:undefined,utilizationPowerKw:preview.utilizationPowerKw,totalRub:preview.totalRub,
  previousTotalRub:null,priceDeltaRub:null,japanDeliveredPreview:undefined,
  modificationSelection:undefined,powerDataConfidence:preview.power30Precedent||preview.managementLearned?"estimated":"verified",powerDataSource:preview.managementLearned?"management_model_memory":preview.power30Precedent?"model_precedent_saved":"manager_saved",
  calculationSnapshot:{currencyRate:preview.currencyRate,deliveryPricingBasis:preview.deliveryPricingBasis},savedCalculationPreview:preview};
}

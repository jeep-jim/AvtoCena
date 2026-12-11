import {managementKnowledgeOffer,managementDraft,readManagementKnowledge,type ManagementKnowledge} from './management-knowledge';
import {offerParameterDraft} from './offer-parameter-draft';
import {validateCustomerParameters} from './customer-parameters';
import {calculateCustomerParameterScenario} from './customs-pricing';
import {deliveryPricingBasis} from './card-city-delivery';
import {customerPriceBreakdown} from './customer-price-breakdown';
import {expandCustomsBreakdown} from './customs-breakdown';
import type {VehicleOffer} from './types';
import type {SavedCalculationPreview} from './saved-calculation-preview';

/** A prepared staff scenario contains effective values for filtering, and a
 * private scalar baseline for the next knowledge revision. Derived values must
 * never become new source evidence that blocks the next compatible edit. */
export function managementCalculationSource(source:VehicleOffer):VehicleOffer{
 const previous=(source.operational as any)?.managementKnowledge;
 if(!(source as any).savedCalculationPreview?.managementLearned||!previous?.sourceValues||!previous.parameters)return source;
 const restored={...source,...Object.fromEntries(Object.keys(previous.parameters).map(key=>[key,undefined])),...previous.sourceValues};
 for(const key of Object.keys(source.editorialSpecifications||{}))restored[key]=(source as any)[key];
 return restored;
}
export function managementCalculationInput(source:VehicleOffer,index:ManagementKnowledge,city=''){
 source=managementCalculationSource(source);
 const offer=managementKnowledgeOffer(source,index),learned=(offer.operational as any)?.managementKnowledge;
 if(!learned)return null;
 try{
  const draft={...managementDraft(offer,offerParameterDraft(offer)),deliveryCity:city};
  const parameters={...validateCustomerParameters(draft),...Object.fromEntries(Object.entries(learned.parameters)
   .filter(([key])=>['drive','bodyType','transmission'].includes(key)))};
  return {offer,draft,parameters,revision:String(learned.revision)};
 }catch{return null;}
}

/** Uses the recipient's price and caller's pricing context. A staff calculation
 * is kept as a scenario; it does not certify the recipient's source facts. */
export async function calculateManagementScenario(input:NonNullable<ReturnType<typeof managementCalculationInput>>){
 const full=await calculateCustomerParameterScenario(input.offer,input.parameters);
 return managementScenarioFromFull(full,input);
}
export function managementScenarioFromFull(full:VehicleOffer,input:NonNullable<ReturnType<typeof managementCalculationInput>>){
 const snapshot=full.calculationSnapshot;
 if(!(Number(full.totalRub)>0)||snapshot?.customs?.status!=='ready'||snapshot.priceIncludesAllCustoms!==true)return null;
 const calculation={totalRub:full.totalRub,paymentPlan:snapshot.paymentPlan,currencyRate:snapshot.currencyRate,
  rateDate:snapshot.currencyRate?.rateDate,customs:snapshot.customs,customsValue:snapshot.customsValue,
  deliveryPricingBasis:deliveryPricingBasis(snapshot),deliveryQuote:snapshot.deliveryQuote,
  breakdown:customerPriceBreakdown(expandCustomsBreakdown(snapshot.breakdown||[],snapshot.customs)),
  warnings:[...(snapshot.warnings||[]),'Характеристики дополнены из совместимой версии, сохранённой нашей командой.']};
 const preview:SavedCalculationPreview={version:'management:'+input.revision,managementLearned:true,totalRub:full.totalRub!,
  parameters:input.parameters,deliveryCity:input.draft.deliveryCity,currencyRate:calculation.currencyRate,
  deliveryPricingBasis:calculation.deliveryPricingBasis,utilizationPowerKw:calculation.customs?.utilizationPowerKw,
  depositCostIncluded:calculation.breakdown.some(line=>line.id==='contract-services')};
 return {draft:input.draft,calculation,preview,full:{...full,powerDataConfidence:'estimated',powerDataSource:'management_model_memory',
  publicSpecificationVerified:false,savedCalculationPreview:preview} as VehicleOffer};
}

/** Offline generation preparation: its storage and FX are already sealed by
 * the worker. The same calculation is used by the bounded native repair view. */
export async function prepareManagementCalculation(source:VehicleOffer,index?:ManagementKnowledge){
 const learned=managementCalculationInput(source,index||await readManagementKnowledge());
 return learned?calculateManagementScenario(learned):null;
}

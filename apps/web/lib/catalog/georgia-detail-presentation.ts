import {offerParameterDraft} from './offer-parameter-draft';
/** Presentation of the saved calculation uses the saved parameters and ledger.
 * Trust is established by the server reader before reaching this adapter. */
export function georgiaPreparedInitialScenario(offer:any){
 const record=offer?.preparedGeorgiaCalculation;
 if(record?.version!==1||record.generationId!==offer.preparedGeorgiaSelection?.generationId||!(record.calculation?.totalRub>0))return null;
 const fields=Object.fromEntries(Object.entries(record.parameters||{}).filter(([,value])=>value!==null&&value!==undefined&&typeof value!=='object').map(([key,value])=>[key,String(value)]));
 return {draft:{...offerParameterDraft(offer),...fields},calculation:record.calculation};
}
export function preparedGeorgiaDetailPresentation({prepared,requestedCity,draft,preliminaryPricing=false,deliveryQuoteStatus}:{prepared:boolean;market?:string|null;requestedCity?:string|null;draft:Record<string,string>;preliminaryPricing?:boolean;deliveryQuoteStatus?:string}){
 const pinnedCity=prepared;
 const includesDelivery=prepared&&deliveryQuoteStatus==='estimated';
 return {pinnedCity,initialDraft:prepared?{...draft,deliveryCity:String(requestedCity||draft.deliveryCity||'').trim()}:draft,
  priceLabel:preliminaryPricing?(includesDelivery?'Предварительно под ключ':'Предварительно от'):(includesDelivery?'Стоимость под ключ':'Ориентир без доставки')};
}

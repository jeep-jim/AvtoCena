import {hasPreparedGeorgiaPresentation} from './georgia-prepared-guard';
import { normalizeDeliveryCity, quoteCityDelivery } from "./city-delivery";
import { isCatalogSavedPreview } from "./saved-calculation-preview";

export type DeliveryPricingBasis = { subtotalRub: number; deliveryRub: number; percents: number[] };
/** Enough to replay delivery and each rounded percentage without exposing a full ledger. */
export function deliveryPricingBasis(snapshot: any): DeliveryPricingBasis | undefined {
 const lines = snapshot?.breakdown;
 if (!Array.isArray(lines)) return snapshot?.deliveryPricingBasis;
 const subtotalRub = lines.filter((line:any)=>line.amountType !== "percent" && line.id !== "exchange-reserve" && line.id !== "contract-services")
  .reduce((sum:number,line:any)=>sum + Number(line.amountRub || 0),0) - Number(snapshot.sourcePriceAdjustment?.adjustmentRub || 0);
 const deliveryRub = lines.filter((line:any)=>line.id === "rf-delivery").reduce((sum:number,line:any)=>sum + Number(line.amountRub || 0),0);
 const percents = (snapshot.marketConfig?.percentExpenses || []).map((expense:any)=>Math.max(0,Number(expense.percent) || 0));
 return {subtotalRub,deliveryRub,percents};
}

export function priceCardForCity(offer: any, city: string) {
 const saved=offer?.savedCalculationPreview;
 if(isCatalogSavedPreview(saved)){
  // Reprice from the original no-city amount even after another city was
  // displayed. The generation's frozen tables and seller price stay intact.
  return priceRegularCardForCity({...offer,totalRub:saved.totalRub,previousTotalRub:null,priceDeltaRub:null,
   japanDeliveredPreview:undefined,deliveredCalculationPreview:undefined,
   calculationSnapshot:{currencyRate:saved.currencyRate,deliveryPricingBasis:saved.deliveryPricingBasis}},city);
 }
 const georgiaFrozen=offer?.preparedGeorgiaCityPrices;
 if(hasPreparedGeorgiaPresentation(offer)&&georgiaFrozen?.version===1&&georgiaFrozen.generationId===offer.preparedGeorgiaSelection.generationId){
  const name=normalizeDeliveryCity(city).toLocaleLowerCase('ru-RU').replace(/ё/g,'е');
  const key=name?Object.keys(georgiaFrozen.values||{}).find(key=>key.toLocaleLowerCase('ru-RU').replace(/ё/g,'е')===name)||'__unquoted__':undefined;
  const rub=key?georgiaFrozen.values?.[key]:georgiaFrozen.baseRub;
  const quote={city:normalizeDeliveryCity(city),status:!name?'not_selected':georgiaFrozen.quoteStatuses?.[key||'__unquoted__']==='estimated'?'estimated':'needs_quote'};
  const totalRub=typeof rub==='number'&&Number.isFinite(rub)&&rub>0&&rub<=Number.MAX_SAFE_INTEGER?rub:null;
  return {offer:{...offer,totalRub,publicVisibleRub:totalRub||undefined,
    ...(offer.deliveredCalculationPreview?{deliveredCalculationPreview:{...offer.deliveredCalculationPreview,totalRub}}:{}),
    ...(offer.savedCalculationPreview?{savedCalculationPreview:{...offer.savedCalculationPreview,totalRub,deliveryCity:normalizeDeliveryCity(city)}}:{})},quote,included:totalRub!==null&&quote.status==='estimated'};
 }

 const greenFrozen=offer?.preparedGreenCityPrices;
 if(offer?.market==='japan'&&offer?.sourceId==='akebono_green_japan_open'&&/^green-\d+$/.test(String(offer.id))&&greenFrozen?.version===1&&greenFrozen.generationId===offer.preparedGreenSelection?.generationId){
  const name=normalizeDeliveryCity(city).toLocaleLowerCase('ru-RU').replace(/ё/g,'е');
  const key=name?Object.keys(greenFrozen.values||{}).find(key=>key.toLocaleLowerCase('ru-RU').replace(/ё/g,'е')===name)||'__unquoted__':undefined;
  const rub=key?greenFrozen.values?.[key]:greenFrozen.baseRub;
  const quote={city:normalizeDeliveryCity(city),status:!name?'not_selected':greenFrozen.quoteStatuses?.[key||'__unquoted__']==='estimated'?'estimated':'needs_quote'};
  const totalRub=typeof rub==='number'&&Number.isFinite(rub)&&rub>0&&rub<=Number.MAX_SAFE_INTEGER?rub:null;
  return {offer:{...offer,totalRub,publicVisibleRub:totalRub||undefined,
    ...(offer.japanDeliveredPreview?{japanDeliveredPreview:{...offer.japanDeliveredPreview,totalRub}}:{}),
    ...(offer.savedCalculationPreview?{savedCalculationPreview:{...offer.savedCalculationPreview,totalRub,deliveryCity:normalizeDeliveryCity(city)}}:{})},quote,included:totalRub!==null&&quote.status==='estimated'};
 }

 const frozen=offer?.preparedChinaCityPrices;
 if(offer?.market==='china'&&frozen?.version===1&&frozen.generationId===offer.preparedChinaSelection?.generationId){
  const name=normalizeDeliveryCity(city).toLocaleLowerCase('ru-RU').replace(/ё/g,'е');
  const key=name?Object.keys(frozen.values||{}).find(key=>key.toLocaleLowerCase('ru-RU').replace(/ё/g,'е')===name)||'__unquoted__':undefined;
  const rub=key?frozen.values?.[key]:frozen.baseRub;
  const quote={...(offer.calculationSnapshot?.deliveryQuote||{}),city:normalizeDeliveryCity(city),status:!name?'not_selected':key==='__unquoted__'?'needs_quote':'estimated'};
  if(rub===null)return {offer:{...offer,totalRub:null,publicVisibleRub:undefined},quote,included:false};
  if(Number.isSafeInteger(rub)&&rub>0)return {offer:{...offer,totalRub:rub,publicVisibleRub:rub},quote,included:quote.status==='estimated'};
  return {offer:{...offer,totalRub:null,publicVisibleRub:undefined},quote,included:false};
 }
 const koreaFrozen=offer?.preparedKoreaCityPrices;
 if(offer?.market==='korea'&&koreaFrozen?.version===1&&koreaFrozen.generationId===offer.preparedKoreaSelection?.generationId){
  const name=normalizeDeliveryCity(city).toLocaleLowerCase('ru-RU').replace(/ё/g,'е');
  const key=name?Object.keys(koreaFrozen.values||{}).find(key=>key.toLocaleLowerCase('ru-RU').replace(/ё/g,'е')===name)||'__unquoted__':undefined;
  const rub=key?koreaFrozen.values?.[key]:koreaFrozen.baseRub;
  const quote={...(offer.calculationSnapshot?.deliveryQuote||{}),city:normalizeDeliveryCity(city),status:!name?'not_selected':key==='__unquoted__'?'needs_quote':'estimated'};
  if(rub===null)return {offer:{...offer,totalRub:null,publicVisibleRub:undefined},quote,included:false};
  if(Number.isSafeInteger(rub)&&rub>0)return {offer:{...offer,totalRub:rub,publicVisibleRub:rub},quote,included:quote.status==='estimated'};
  return {offer:{...offer,totalRub:null,publicVisibleRub:undefined},quote,included:false};
 }
 const europeFrozen=offer?.preparedEuropeCityPrices;
 if(offer?.market==='europe'&&europeFrozen?.version===1&&europeFrozen.generationId===offer.preparedEuropeSelection?.generationId){
  const name=normalizeDeliveryCity(city).toLocaleLowerCase('ru-RU').replace(/ё/g,'е');
  const key=name?Object.keys(europeFrozen.values||{}).find(key=>key.toLocaleLowerCase('ru-RU').replace(/ё/g,'е')===name)||'__unquoted__':undefined;
  const rub=key?europeFrozen.values?.[key]:europeFrozen.baseRub;
  const quote={...(offer.calculationSnapshot?.deliveryQuote||{}),city:normalizeDeliveryCity(city),status:!name?'not_selected':europeFrozen.quoteStatuses?.[key||'__unquoted__']==='estimated'?'estimated':'needs_quote'};
  if(rub===null)return {offer:{...offer,totalRub:null,publicVisibleRub:undefined},quote,included:false};
  if(Number.isSafeInteger(rub)&&rub>0)return {offer:{...offer,totalRub:rub,publicVisibleRub:rub},quote,included:quote.status==='estimated'};
  return {offer:{...offer,totalRub:null,publicVisibleRub:undefined},quote,included:false};
 }
 const uaeFrozen=offer?.preparedUaeCityPrices;
 if(offer?.market==='uae'&&uaeFrozen?.version===1&&uaeFrozen.generationId===offer.preparedUaeSelection?.generationId){
  const name=normalizeDeliveryCity(city).toLocaleLowerCase('ru-RU').replace(/ё/g,'е');
  const key=name?Object.keys(uaeFrozen.values||{}).find(key=>key.toLocaleLowerCase('ru-RU').replace(/ё/g,'е')===name)||'__unquoted__':undefined;
  const rub=key?uaeFrozen.values?.[key]:uaeFrozen.baseRub;
  const quote={...(offer.calculationSnapshot?.deliveryQuote||{}),city:normalizeDeliveryCity(city),status:!name?'not_selected':uaeFrozen.quoteStatuses?.[key||'__unquoted__']==='estimated'?'estimated':'needs_quote'};
  if(rub===null)return {offer:{...offer,totalRub:null,publicVisibleRub:undefined},quote,included:false};
  if(Number.isSafeInteger(rub)&&rub>0)return {offer:{...offer,totalRub:rub,publicVisibleRub:rub},quote,included:quote.status==='estimated'};
  return {offer:{...offer,totalRub:null,publicVisibleRub:undefined},quote,included:false};
 }
 return priceRegularCardForCity(offer,city);
}

function priceRegularCardForCity(offer:any,city:string){
 const delivered=!offer.savedCalculationPreview && offer.deliveredCalculationPreview;
 if(delivered && Number(delivered.totalRub)>0)offer={...offer,totalRub:delivered.totalRub,catalogPricingMode:undefined,previousTotalRub:null,priceDeltaRub:null,calculationSnapshot:{currencyRate:delivered.currencyRate,deliveryPricingBasis:delivered.deliveryPricingBasis}};
 const quote = quoteCityDelivery(city, offer.market);
 const preview = Number(offer.japanDeliveredPreview?.totalRub) > 0 ? offer.japanDeliveredPreview : null;
 const totalRub = Number(preview?.totalRub ?? offer.totalRub);
 const basis = preview?.deliveryPricingBasis || deliveryPricingBasis(offer.calculationSnapshot);
 if (!(totalRub > 0) || (!preview && !offer.savedCalculationPreview && offer.catalogPricingMode === "seller")) return {offer,quote,included:false};
 if (!basis) return {offer,quote,included:false};
 const nextDelivery = quote.status === "estimated" ? quote.amountRub : 0;
 const delta = deliveryAdjustment(basis,nextDelivery);
 const priced = {...offer,totalRub:totalRub+delta,
  previousTotalRub:Number(offer.previousTotalRub)>0 ? Number(offer.previousTotalRub)+delta : offer.previousTotalRub};
 if (preview) priced.japanDeliveredPreview = {...preview,totalRub:totalRub+delta};
 return {offer:priced,quote,included:quote.status === "estimated"};
}

export function deliveryAdjustment(basis:DeliveryPricingBasis,nextDelivery:number){
 const difference = nextDelivery - basis.deliveryRub;
 return difference + basis.percents.reduce((sum:number,percent:number)=>sum
  + Math.round((basis.subtotalRub + difference)*percent/100) - Math.round(basis.subtotalRub*percent/100),0);
}

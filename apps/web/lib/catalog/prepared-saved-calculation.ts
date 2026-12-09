import {createHash} from 'node:crypto';
import {cache} from 'react';
import {readDataJson} from '../data';
import {cleanSavedDraft,savedCalculationDraft,matchingSavedEdit,savedCalculationContext,type SavedOfferCalculation,type SavedOfferEdit,type SavedCalculationResult} from './saved-offer-calculation';
import {priceCardForCity} from './card-city-delivery';
import {deliveryDescription,quoteCityDelivery} from './city-delivery';
import type {VehicleOffer} from './types';

/** A valid edit/version remains useful even when its old quote is no longer
 * compatible with the current source or has no safely replayable city ledger. */
export type PreparedSavedCalculation = Omit<SavedOfferCalculation,'calculation'> & {calculation:SavedCalculationResult|null};
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const readRecord=(id:string)=>readDataJson<SavedOfferEdit|null>(`offer-calculations/${createHash('sha256').update(id).digest('hex')}.json`,null);
const readSavedRecord=typeof cache==='function'?cache(readRecord):readRecord;
const finite=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<=Number.MAX_SAFE_INTEGER;
const quoteKeys=['version','origin','city','amountRub','distanceKm','status'] as const;

/** City-only presentation uses the established saved-price delivery basis.
 * No source, generation quote, FX, customs or mutable knowledge is recalculated. */
export function preparedSavedCalculation(offer:VehicleOffer,record:SavedOfferEdit|null,city='',quoteAllowed=true):PreparedSavedCalculation|null {
  if(!matchingSavedEdit(record,offer)||!record||!/^[a-f0-9-]{36}$/i.test(record.version))return null;
  if(!record.draft||typeof record.draft!=='object'||Array.isArray(record.draft))return null;
  let savedDraft=savedCalculationDraft(record.draft),parametersValid=true;
  try{savedDraft=cleanSavedDraft(record.draft);}catch{parametersValid=false;}
  const target=quoteCityDelivery(city,offer.market);
  const restored:PreparedSavedCalculation={...record,draft:{...savedDraft,deliveryCity:target.city},calculation:null};
  const context=savedCalculationContext(offer);
  if(!quoteAllowed||!parametersValid||!context||!same(record.quoteContext,context))return restored;
  const original=record.calculation,rate=original?.currencyRate;
  if(!finite(original?.totalRub)||original.totalRub<=0||rate?.currency!==context.sourceCurrency||rate.sourcePrice!==context.sourcePrice||
    !finite(rate.effectiveRate)||rate.effectiveRate<=0)return restored;
  const lines=original.breakdown,basis=original.deliveryPricingBasis;
  if(!Array.isArray(lines)||!lines.length||lines.length>128||lines.some(line=>typeof line?.id!=='string'||!line.id||!finite(line.amountRub))||
    new Set(lines.map(line=>line.id)).size!==lines.length||Math.abs(lines.reduce((sum,line)=>sum+line.amountRub,0)-original.totalRub)>1e-6||
    !basis||!finite(basis.subtotalRub)||basis.subtotalRub<0||!finite(basis.deliveryRub)||basis.deliveryRub<0||
    !Array.isArray(basis.percents)||basis.percents.some(percent=>!finite(percent)||percent<0))return restored;
  const previous=quoteCityDelivery(savedDraft.deliveryCity,offer.market);
  if(!original.deliveryQuote||quoteKeys.some(key=>original.deliveryQuote![key]!==previous[key])||basis.deliveryRub!==previous.amountRub)return restored;
  const delivery=lines.filter(line=>line.id==='rf-delivery');
  if(delivery.length>1||(delivery[0]?.amountRub||0)!==basis.deliveryRub)return restored;
  // Business percentages on the whole subtotal are distinct from bank/FX
  // percentages on the vehicle price; only the former change with delivery.
  const percentages=lines.filter(line=>(line as any).amountType==='percent'&&!['bank-transfer','exchange-reserve'].includes(line.id));
  const percents=basis.percents.filter(percent=>percent>0);
  if(percentages.length!==percents.length||percentages.some((line,index)=>
    String(line.note)!==`${percents[index]}%`||line.amountRub!==Math.round(basis.subtotalRub*percents[index]/100)))return restored;
  const {offer:priced}=priceCardForCity({market:offer.market,totalRub:original.totalRub,
    savedCalculationPreview:{version:record.version},calculationSnapshot:{deliveryPricingBasis:basis}},target.city);
  const totalRub=Number(priced.totalRub),difference=target.amountRub-basis.deliveryRub;
  if(!finite(totalRub)||totalRub<=0)return restored;
  const breakdown=lines.filter(line=>line.id!=='rf-delivery').map(line=>{
    const index=percentages.indexOf(line);
    return index<0?{...line}:{...line,amountRub:Math.round((basis.subtotalRub+difference)*percents[index]/100)};
  });
  if(target.amountRub>0)breakdown.push({...(delivery[0]||{id:'rf-delivery',kind:'logistics',amountType:'fixed',source:'manager'}),title:`Доставка по РФ: ${target.city}`,amountRub:target.amountRub});
  if(Math.abs(breakdown.reduce((sum,line)=>sum+line.amountRub,0)-totalRub)>1e-6)return restored;
  const paymentPlan=original.paymentPlan?{...original.paymentPlan,
    remainingAfterInitialRub:Math.max(0,totalRub-original.paymentPlan.contractInitialPaymentRub),
    initialPaymentExceedsTotal:original.paymentPlan.contractInitialPaymentRub>totalRub}:undefined;
  const warnings=(original.warnings||[]).filter(value=>value!==deliveryDescription(previous));
  warnings.push(deliveryDescription(target));
  return {...restored,calculation:{...original,totalRub,breakdown,paymentPlan,warnings,deliveryQuote:target,
    deliveryPricingBasis:{...basis,subtotalRub:basis.subtotalRub+difference,deliveryRub:target.amountRub}}};
}

export async function getPreparedSavedCalculation(offer:VehicleOffer,city='',quoteAllowed=true) {
  return preparedSavedCalculation(offer,await readSavedRecord(offer.id),city,quoteAllowed);
}

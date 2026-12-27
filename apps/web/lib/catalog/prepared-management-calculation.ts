import {offerPrecedentParameterDraft} from './power30-precedent';
import {validateCustomerParameters} from './customer-parameters';
import {calculateOfferWithCustomerParametersDetailed} from './customs-pricing';
import type {SavedCalculationPreview} from './saved-calculation-preview';
import {cache} from 'react';
import {createHash} from 'node:crypto';
import {readManagementKnowledge,type ManagementKnowledge} from './management-knowledge';
import {managementCalculationInput,calculateManagementScenario} from './management-calculation';
import {preparedPricingContext,withPreparedPricingContext} from './prepared-pricing-context';
import {getEffectiveMarketVersion,withEffectiveMarketVersion} from '../effective-market-settings';
import {DetailReadCache} from './detail-read-cache';
import type {VehicleOffer} from './types';

const readFresh=()=>readManagementKnowledge(true);
export const readPreparedManagementKnowledge=typeof cache==='function'?cache(readFresh):readFresh;
const quotes=new DetailReadCache<Awaited<ReturnType<typeof calculateManagementScenario>>>({maxEntries:512,maxBytes:8*1024*1024,ttlMs:300_000,concurrency:4});

// Derive a temporary estimate from the same fields as the public editor.
// A completed estimate never becomes a saved edit or a certified vehicle fact.
export function automaticSellerInput(view:VehicleOffer,city='',raw:VehicleOffer=view){
 if(Number(view.totalRub)>0||!(Number(view.sourcePrice)>0)||!view.sourceCurrency||
    view.modificationSelection||(view as any).savedCalculationPreview?.managementLearned)return null;
 if(view.catalogPricingMode!=='seller'&&view.calculationStatus!=='needs_data')return null;
 try{
  const draft={...offerPrecedentParameterDraft(view,raw),deliveryCity:city};
  const parameters=validateCustomerParameters(draft);
  return {draft,parameters};
 }catch{return null;}
}
async function automaticSellerScenario(view:VehicleOffer,input:NonNullable<ReturnType<typeof automaticSellerInput>>){
 const result=await calculateOfferWithCustomerParametersDetailed(view,input.parameters);
 if(!result.ok)return null;
 const c=result.calculation;
 if(!c.currencyRate||!(Number(c.totalRub)>0)||!c.breakdown.length)return null;
 const preview:SavedCalculationPreview={version:'automatic:'+view.id,totalRub:Number(c.totalRub),parameters:input.parameters,
  deliveryCity:input.draft.deliveryCity,currencyRate:c.currencyRate,deliveryPricingBasis:c.deliveryPricingBasis,
  power30Precedent:c.power30Precedent,utilizationPowerKw:c.customs?.utilizationPowerKw,
  depositCostIncluded:c.breakdown.some(line=>line.id==='contract-services')};
 return {draft:input.draft,calculation:c,preview};
}
const automaticQuotes=new DetailReadCache<Awaited<ReturnType<typeof automaticSellerScenario>>>({maxEntries:512,maxBytes:8*1024*1024,ttlMs:60000,concurrency:4});

/** Reconcile only a selected, independently verified recipient. Existing saved
 * edits are checked by the caller first. There is no source, FX or inventory
 * refresh here; missing generation currency authority fails closed. */
export async function getPreparedManagementCalculation(source:VehicleOffer,view:VehicleOffer=source,city='',index?:ManagementKnowledge,raw:VehicleOffer=view){
 const context=preparedPricingContext(source);if(!context)return null;
 const knowledge=index||await readPreparedManagementKnowledge(),input=managementCalculationInput(view,knowledge,city);
 // Absence or retraction of current knowledge must not revive the historical
 // scenario embedded in this generation, even when its ledger is intact.
 const automatic=!input&&!(source as any).savedCalculationPreview?.managementLearned?automaticSellerInput(view,city,raw):null;
 if(!input&&!automatic)return null;
 return withPreparedPricingContext(source,async()=>{
  // Older seller-only generations do not retain market costs in each row.
  // Capture the current explicit-calculation profile once for this repair,
  // converting logistics only with this accepted generation's frozen rates.
  const configured=source.calculationSnapshot?.marketConfig||await getEffectiveMarketVersion(source.market);
  if(!configured)return null;
  const key=createHash('sha256').update(JSON.stringify([context.manifest.generationId,context.manifest.pricingReceiptSha256,
   source.id,source.sourceId,source.sourceOfferId,view.sourcePrice,view.sourceCurrency,view.editorialPriceKey,
   input?.revision,input?.parameters,automatic,configured,view.greenCornerInvoice,new Date().toISOString().slice(0,10)])).digest('hex');
  if(!input)return automaticQuotes.get(key,()=>withEffectiveMarketVersion(source.market,configured,()=>automaticSellerScenario(view,automatic!)));
  return quotes.get(key,()=>withEffectiveMarketVersion(source.market,configured,()=>calculateManagementScenario(input)));
 });
}

/** A staff scenario frozen by the offline worker has its own complete ledger,
 * separately from the manufacturer/source verification flag. */
export function preparedManagementVisibleRub(source:VehicleOffer){
 if(!preparedPricingContext(source)||(source as any).savedCalculationPreview?.managementLearned!==true)return 0;
 const snapshot=source.calculationSnapshot,amount=Number(source.totalRub),lines=snapshot?.breakdown;
 return Number.isSafeInteger(amount)&&amount>0&&snapshot?.customs?.status==='ready'&&snapshot.priceIncludesAllCustoms===true
  &&Array.isArray(lines)&&lines.reduce((sum,line)=>sum+Number(line.amountRub),0)===amount?amount:0;
}

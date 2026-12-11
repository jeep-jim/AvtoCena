import {cache} from 'react';
import {createHash} from 'node:crypto';
import {readManagementKnowledge,type ManagementKnowledge} from './management-knowledge';
import {managementCalculationInput,calculateManagementScenario,managementScenarioFromFull} from './management-calculation';
import {offerParameterDraft} from './offer-parameter-draft';
import {preparedPricingContext,withPreparedPricingContext} from './prepared-pricing-context';
import {getEffectiveMarketVersion,withEffectiveMarketVersion} from '../effective-market-settings';
import {DetailReadCache} from './detail-read-cache';
import type {VehicleOffer} from './types';

const readFresh=()=>readManagementKnowledge(true);
export const readPreparedManagementKnowledge=typeof cache==='function'?cache(readFresh):readFresh;
const quotes=new DetailReadCache<Awaited<ReturnType<typeof calculateManagementScenario>>>({maxEntries:512,maxBytes:8*1024*1024,ttlMs:300_000,concurrency:4});

/** Reconcile only a selected, independently verified recipient. Existing saved
 * edits are checked by the caller first. There is no source, FX or inventory
 * refresh here; missing generation currency authority fails closed. */
export async function getPreparedManagementCalculation(source:VehicleOffer,view:VehicleOffer=source,city='',index?:ManagementKnowledge){
 const context=preparedPricingContext(source);if(!context)return null;
 const knowledge=index||await readPreparedManagementKnowledge(),input=managementCalculationInput(view,knowledge,city);
 if(!input){
  const preview=(source as any).savedCalculationPreview;
  if(!preparedManagementVisibleRub(source)||view.editorialPriceKey!==source.editorialPriceKey||view.sourcePrice!==source.sourcePrice||view.sourceCurrency!==source.sourceCurrency)return null;
  return managementScenarioFromFull(source,{offer:source,draft:{...offerParameterDraft(source),...Object.fromEntries(Object.entries(preview.parameters).filter(([key])=>['year','fuel','engineCc','powerHp','powerKw','powertrainKind','icePowerKw','power30MinKw','vehicleCategory','grossVehicleWeightKg','n1IceFuel','transportToBorderRub'].includes(key)).map(([key,value])=>[key==='powertrainKind'?'hybridKind':key,String(value??'')])),deliveryCity:city},
   parameters:{...preview.parameters,deliveryCity:city},revision:String(preview.version).replace(/^management:/,'')});
 }
 return withPreparedPricingContext(source,async()=>{
  // Older seller-only generations do not retain market costs in each row.
  // Capture the current explicit-calculation profile once for this repair,
  // converting logistics only with this accepted generation's frozen rates.
  const configured=source.calculationSnapshot?.marketConfig||await getEffectiveMarketVersion(source.market);
  if(!configured)return null;
  const key=createHash('sha256').update(JSON.stringify([context.manifest.generationId,context.manifest.pricingReceiptSha256,
   source.id,source.sourceId,source.sourceOfferId,view.sourcePrice,view.sourceCurrency,view.editorialPriceKey,
   input.revision,input.parameters,configured,view.greenCornerInvoice])).digest('hex');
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

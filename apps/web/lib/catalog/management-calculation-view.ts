/** Only public scalar vehicle facts may cross into a prepared card's baseline.
 * It contains no donor identity, price, author or knowledge-index content. */
const fields=['vehicleCategory','grossVehicleWeightKg','n1IceFuel','fuel','engineCc','powerHp','powerKw','powertrainKind','icePowerKw','power30MinKw','drive','transmission','bodyType','engineCode','chassisCode','generation','batteryKwh','motorPeakKw'] as const;
export type ManagementCalculationBaseline={fields:string[];values:Record<string,string|number|null>};
export function managementCalculationBaseline(offer:any):ManagementCalculationBaseline|undefined {
 const learned=offer?.operational?.managementKnowledge;
 if(!learned?.parameters||!learned.sourceValues)return undefined;
 const affected=fields.filter(field=>Object.hasOwn(learned.parameters,field));
 const values=Object.fromEntries(fields.flatMap(field=>{
  const value=learned.sourceValues[field];
  return typeof value==='string'||typeof value==='number'&&Number.isFinite(value)||value===null?[[field,value]]:[];
 }));
 return {fields:affected,values};
}

/** A worker-frozen learned quote is historical knowledge, never a source fact
 * or an unconditional price fallback. Current views add a freshly validated
 * scenario afterwards; explicit saved/archived scenarios remain separate. */
export function withoutManagementCalculation<T>(offer:T,source:any=offer):T {
 if(source?.savedCalculationPreview?.managementLearned!==true)return offer;
 const row=offer as any,preview=source.savedCalculationPreview;
 const baseline=managementCalculationBaseline(source)||preview.managementSource;
 // Older learned rows may lack the scalar baseline. Fail closed on their
 // derived fields instead of treating the former scenario as source evidence.
 const affected=fields.filter(field=>baseline?.fields?.includes(field)||!baseline&&Object.hasOwn(preview.parameters||{},field));
 const original=Object.fromEntries(fields.flatMap(field=>{
  const value=baseline?.values?.[field];
  return typeof value==='string'||typeof value==='number'&&Number.isFinite(value)||value===null?[[field,value]]:[];
 }));
 const restored:any={...row,...Object.fromEntries(affected.map(field=>[field,undefined])),...original};
 for(const field of fields)if(Object.hasOwn(row.editorialSpecifications||{},field))restored[field]=row[field];
 const rate=row.calculationSnapshot?.currencyRate||preview.currencyRate;
 const seller=rate?.currency===row.sourceCurrency&&Number(rate.sourcePrice)===Number(row.sourcePrice)
  &&Number.isFinite(rate.effectiveRate)&&rate.effectiveRate>0?Math.round(Number(row.sourcePrice)*rate.effectiveRate):0;
 return {...restored,totalRub:null,previousTotalRub:null,priceDeltaRub:null,publicVisibleRub:undefined,publicSpecificationVerified:false,
  calculationStatus:'needs_data',catalogPricingMode:'seller',sellerPriceRub:Number.isSafeInteger(seller)&&seller>0?seller:undefined,
  calculationSnapshot:rate?{currencyRate:rate}:undefined,utilizationPowerKw:undefined,
  power30MinKwByMotor:affected.includes('power30MinKw')?undefined:row.power30MinKwByMotor,
  ...(row.operational?{operational:{...row.operational,managementKnowledge:undefined}}:{}),
  savedCalculationPreview:undefined,deliveredCalculationPreview:undefined,japanDeliveredPreview:undefined,chinaPriceConversion:undefined,
  preparedGreenCalculation:undefined,preparedGeorgiaCalculation:undefined,preparedChinaCityPrices:undefined,preparedKoreaCityPrices:undefined,
  preparedUaeCityPrices:undefined,preparedEuropeCityPrices:undefined,preparedGreenCityPrices:undefined,preparedGeorgiaCityPrices:undefined};
}

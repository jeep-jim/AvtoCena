const scenarioFields=['year','engineCc','powerHp','fuel','mileageKm','bodyType','transmission','drive'];
const present=value=>value!==undefined&&value!==null&&value!=='';
const sameValue=(left,right)=>typeof left==='string'&&typeof right==='string'
 ?left.trim().toLowerCase()===right.trim().toLowerCase():left===right;

export function clearDerivedPrices(input){return {...input,totalRub:null,previousTotalRub:null,priceDeltaRub:null,priceChangedAt:undefined,
 publicVisibleRub:undefined,publicSpecificationVerified:false,calculationSnapshot:undefined,sellerPriceRub:undefined,catalogPricingMode:'seller',
 calculationStatus:'needs_data',deliveryCity:undefined,savedCalculationPreview:undefined,deliveredCalculationPreview:undefined,japanDeliveredPreview:undefined};}

/** A saved scenario is reusable only while every overlapping verified vehicle
 * value still agrees with its sealed calculation parameters. Missing optional
 * display parameters do not manufacture a conflict; a present stale value does.
 * The caller must recalculate instead of copying a foreign or stale price. */
export function georgiaSavedScenarioCompatible(offer,parameters){
 if(!offer||!parameters||typeof offer!=='object'||typeof parameters!=='object'||Array.isArray(offer)||Array.isArray(parameters))return false;
 return scenarioFields.every(field=>!present(offer[field])||!present(parameters[field])||sameValue(offer[field],parameters[field]));
}

/** Keep the same verified vehicle and knowledge revision when changing the delivery city. */
export function georgiaManagementInput(original,enriched){
 if(!enriched?.operational?.managementKnowledge||original?.market!=='georgia'||
    ['market','id','sourceId','sourceOfferId','updatedAt'].some(key=>original[key]!==enriched[key]))
  throw Error('georgia_context_calculation_identity');
 return clearDerivedPrices(enriched);
}

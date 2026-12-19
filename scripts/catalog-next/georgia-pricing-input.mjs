export function clearDerivedPrices(input){return {...input,totalRub:null,previousTotalRub:null,priceDeltaRub:null,priceChangedAt:undefined,
 publicVisibleRub:undefined,publicSpecificationVerified:false,calculationSnapshot:undefined,sellerPriceRub:undefined,catalogPricingMode:'seller',
 calculationStatus:'needs_data',deliveryCity:undefined,savedCalculationPreview:undefined,deliveredCalculationPreview:undefined,japanDeliveredPreview:undefined};}

/** Keep the same verified vehicle and knowledge revision when changing the delivery city. */
export function georgiaManagementInput(original,enriched){
 if(!enriched?.operational?.managementKnowledge||original?.market!=='georgia'||
    ['market','id','sourceId','sourceOfferId','updatedAt'].some(key=>original[key]!==enriched[key]))
  throw Error('georgia_context_calculation_identity');
 return clearDerivedPrices(enriched);
}

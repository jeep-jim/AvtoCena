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

const known=value=>value!=null&&value!==''&&value!=='unknown';
const vehicleFields=['year','productionDate','sourcePrice','sourceCurrency','mileageKm','drive','bodyType','transmission',
 'fuel','powertrainKind','engineCc','powerHp','powerKw','power30MinKw','icePowerKw','vehicleCategory','grossVehicleWeightKg','n1IceFuel'];

/** The effective input includes explicit editorial edits and the annual index,
 * before safety checks. A customer draft (including model memory) is not a
 * second source of technical facts. Check the actual overlay, including own
 * undefined properties that would erase a value. Never repair a computed
 * price by changing only the fields displayed next to it. */
export function georgiaScenarioAllowed(evidence,safe,parameters,rate){
 if(!parameters||evidence.market!=='georgia'||safe.market!==evidence.market||
    ['id','sourceId','sourceOfferId','updatedAt'].some(key=>evidence[key]!==safe[key]))return false;
 if(rate?.sourcePrice!=null&&(rate.sourcePrice!==safe.sourcePrice||rate.currency!==safe.sourceCurrency))return false;
 for(const key of vehicleFields){
  const fact=evidence[key],current=safe[key];
  if(known(fact)&&fact!==current)return false; // a safety rejection must not be undone
  if(!Object.hasOwn(parameters,key))continue;
  const value=parameters[key];
  if(known(current)&&value!==current)return false;
  if(!known(value)||known(current))continue;
  // Same conversion as validateCustomerParameters. Never reconstruct a
  // rounded kW value when the source supplies kW independently.
  if(key==='powerKw'&&current==null&&evidence.powerHp>0&&parameters.powerHp===evidence.powerHp
    &&value===evidence.powerHp*0.73549875&&safe.powertrainKind==='combustion')continue;
  if(key==='powertrainKind'&&value==='combustion'&&['petrol','diesel','lpg','cng'].includes(evidence.fuel))continue;
  return false;
 }
 return true;
}

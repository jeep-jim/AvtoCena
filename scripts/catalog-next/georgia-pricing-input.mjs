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

export function changedGeorgiaFacts(base,next){
 return vehicleFields.filter(key=>known(base[key])&&next[key]!==base[key]);
}

// Check the actual calculation inputs AND the effective card. A saved draft
// and its compact preview need not have the same fields. Never fix up the
// card after quoting: reject an incompatible scenario as a whole.
export function georgiaQuoteConflicts(original,prepared,card,parameters={},rate){
 const conflicts=new Set();
 const proof=original.operational?.semanticEvidence??{};
 const checked={...prepared,...parameters};
 if(!(Number.isFinite(original.sourcePrice)&&original.sourcePrice>0))conflicts.add('sourcePrice');
 if(!known(original.sourceCurrency))conflicts.add('sourceCurrency');
 for(const key of ['powerHp','powerKw','engineCc','fuel','year','drive','transmission']){
  if(known(card[key])&&known(checked[key])&&card[key]!==checked[key])conflicts.add(key);
 }
 for(const candidate of [checked,card]){
  for(const base of [original,prepared]){
   for(const key of changedGeorgiaFacts(base,candidate))conflicts.add(key);
  }
  for(const key of vehicleFields){
   if(!known(candidate[key]))continue;
   const fact=proof[key];
   if(fact?.status==='exact'&&known(fact.value)&&fact.value!==candidate[key])conflicts.add(key);
   if(fact?.status==='conflict')conflicts.add(key);
   if(fact?.status==='ambiguous'){
    // An advertised displacement is not the exact customs measurement.
    // Require independently matched annual evidence, not a rounded draft.
    const annual=prepared.operational?.encyclopediaCalculation;
    const labels=fact.rawValues;
    const matches=key==='engineCc'&&fact.source==='autopapa_listing_card_engine'
     &&annual?.filledFields?.includes('engineCc')&&annual.values?.engineCc===candidate.engineCc
     &&Array.isArray(labels)&&labels.length>0&&labels.every(label=>{
      const match=/^(\d{1,2})(?:[.,](\d{1,2}))?\s*l$/i.exec(String(label).trim());
      if(!match)return false;
      const digits=match[2]??'';
      return Math.round(candidate.engineCc*10**digits.length/1000)===Number(match[1]+digits);
     });
    if(!matches)conflicts.add(key);
   }
  }
  if((candidate.powertrainKind==='combustion'||['petrol','diesel','lpg','cng'].includes(candidate.fuel))&&known(candidate.powerHp)&&known(candidate.powerKw)
   &&Math.abs(candidate.powerHp*0.73549875-candidate.powerKw)>0.5)conflicts.add('powerUnits');
  if(prepared.operational?.powerSanity?.rejected&&(known(candidate.powerHp)||known(candidate.powerKw)))conflicts.add('powerSafety');
  if(prepared.operational?.fuelDefaultBlocked&&known(candidate.fuel))conflicts.add('fuelSafety');
 }
 if(rate&&rate.sourcePrice!==original.sourcePrice)conflicts.add('sourcePrice');
 if(rate&&rate.currency!==original.sourceCurrency)conflicts.add('sourceCurrency');
 return [...conflicts];
}

// publicProjection removes operational. Preserve only the decimal label for
// display after all calculations, never a cc estimate or raw source text.
export function georgiaDisplayVolume(original,card){
 if(original.market!=='georgia'||original.sourceId!=='autopapa_georgia_open'||
   ['market','id','sourceId','sourceOfferId','year','updatedAt'].some(k=>!known(original[k])||original[k]!==card[k])||
   original.engineCc!=null||card.engineCc!=null||card.powertrainKind==='electric'||card.fuel==='electric')return;
 const fact=original.operational?.semanticEvidence?.engineCc;
 if(fact?.status!=='ambiguous'||fact.source!=='autopapa_listing_card_engine'||fact.value!=null||
   !Array.isArray(fact.rawValues)||!fact.rawValues.length||fact.rawValues.length>4)return;
 let label;
 for(const raw of fact.rawValues){
  if(typeof raw!=='string'||raw.length>20)return;
  const match=/^((?:[0-9]|1[0-9])(?:[.,]\d{1,2})?)\s*l$/i.exec(raw.trim());
  if(!match)return;
  const token=match[1].replace(',','.');
  if(!(Number(token)>0)||label!==undefined&&token!==label)return;
  label=token;
 }
 return label;
}

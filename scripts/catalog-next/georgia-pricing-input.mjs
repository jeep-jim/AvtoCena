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

const facts=['year','mileageKm','sourcePrice','sourceCurrency','engineCc','powerHp','powerKw','drive','transmission','fuel','bodyType','powertrainKind'];
const known=value=>value!=null&&value!==''&&value!=='unknown';
export function changedGeorgiaFacts(base,next){
 return facts.filter(key=>known(base[key])&&next[key]!==base[key]);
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
  for(const key of facts){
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

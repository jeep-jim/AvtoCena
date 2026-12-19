// Shared with card normalization. Keep this identity/value check browser-safe;
// the private index and its cryptographic digest remain server-only.
export const calculationSourceIdentity=(offer:any)=>JSON.stringify([offer.id,offer.year]);
// A lost normalized field is not a blank if the source still asserts it.
// Do not reconstruct the value from an unchecked label or another variant.
export function conflictingVehicleEvidence(offer:any,independentCertificate=false){
 const facts=offer.operational?.semanticEvidence;
 if(!facts)return false;
 return ['engineCc','powerHp','powerKw','drive'].some(field=>{
  const fact=facts[field];
  if(independentCertificate&&(field==='powerHp'||field==='powerKw')&&fact?.status==='conflict')return false;
  if(fact?.status==='conflict')return true;
  return (fact?.status==='exact'||fact?.status==='verified')&&fact.value!=null&&fact.value!==''
   &&fact.value!==offer[field];
 });
}
export function hasEncyclopediaCalculationEvidence(offer:any){
 const e=offer.operational?.encyclopediaCalculation||offer.encyclopediaCalculation;
 // A separately certified 30-minute value can survive removal of peak
 // observations. This exception never admits a new match or a peak value.
 const independent=Number.isFinite(offer.power30MinKw)&&offer.power30MinKw>0
  &&e?.values?.power30MinKw===offer.power30MinKw&&e.filledFields?.length===1&&e.filledFields[0]==='power30MinKw'
  &&['powerHp','powerKw','icePowerKw'].every(k=>offer[k]==null&&!Object.hasOwn(e.values,k))
  &&!['ambiguous','conflict'].includes(offer.operational?.semanticEvidence?.power30MinKw?.status);
 return typeof offer.id==='string'&&offer.id.length>0&&e?.version===1&&typeof e.indexDigest==='string'&&e.sourceIdentity===calculationSourceIdentity(offer)
  &&(e.sourceDrive===undefined||e.sourceDrive===offer.drive)&&!conflictingVehicleEvidence(offer,independent)
  &&Object.keys(e.values||{}).length>0&&Object.entries(e.values).every(([f,v])=>JSON.stringify(offer[f])===JSON.stringify(v));
}

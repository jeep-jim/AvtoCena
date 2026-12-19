// Shared with card normalization. Keep this identity/value check browser-safe;
// the private index and its cryptographic digest remain server-only.
export const calculationSourceIdentity=(offer:any)=>JSON.stringify([offer.id,offer.year]);
// A lost normalized field is not a blank if the source still asserts it.
// Do not reconstruct the value from an unchecked label or another variant.
export function conflictingVehicleEvidence(offer:any){
 const facts=offer.operational?.semanticEvidence;
 if(!facts)return false;
 return ['engineCc','powerHp','powerKw','drive'].some(field=>{
  const fact=facts[field];
  if(fact?.status==='conflict')return true;
  return (fact?.status==='exact'||fact?.status==='verified')&&fact.value!=null&&fact.value!==''
   &&fact.value!==offer[field];
 });
}
export function hasEncyclopediaCalculationEvidence(offer:any){
 const e=offer.operational?.encyclopediaCalculation||offer.encyclopediaCalculation;
 return typeof offer.id==='string'&&offer.id.length>0&&e?.version===1&&typeof e.indexDigest==='string'&&e.sourceIdentity===calculationSourceIdentity(offer)
  &&(e.sourceDrive===undefined||e.sourceDrive===offer.drive)&&!conflictingVehicleEvidence(offer)
  &&Object.keys(e.values||{}).length>0&&Object.entries(e.values).every(([f,v])=>JSON.stringify(offer[f])===JSON.stringify(v));
}

// Shared with card normalization. Keep this identity/value check browser-safe;
// the private index and its cryptographic digest remain server-only.
export const calculationSourceIdentity=(offer:any)=>JSON.stringify([offer.id,offer.year]);
// Rounded listing volumes can exclude a modification, never establish one.
export function compatibleAutoPapaVolume(row:any,cc:unknown){
 const fact=row.operational?.semanticEvidence?.engineCc;
 if(row.sourceId!=='autopapa_georgia_open'||fact?.source!=='autopapa_listing_card_engine'||
    fact.status!=='ambiguous'||cc==null||cc==='')return true;
 const labels=fact.rawValues;
 if(!Number.isSafeInteger(cc)||Number(cc)<=0||!Array.isArray(labels)||!labels.length||labels.length>4)return false;
 return labels.every((label:unknown)=>{
  if(typeof label!=='string'||label.length>20)return false;
  const m=/^(\d{1,2})(?:[.,](\d{1,2}))?\s*l$/i.exec(label.trim());
  if(!m)return false;
  const digits=m[2]??'';
  return Number(m[1]+digits)>0&&Math.round(Number(cc)*10**digits.length/1000)===Number(m[1]+digits);
 });
}
// A lost normalized field is not a blank if the source still asserts it.
// Do not reconstruct the value from an unchecked label or another variant.
export function conflictingVehicleEvidence(offer:any,independentCertificate=false){
 // A previously absent unit is not part of the old proof's field list.
 // Recheck it before accepting a cached match, including compact cards.
 const conventional=offer.powertrainKind?offer.powertrainKind==='combustion':
  ['petrol','diesel','lpg','cng'].includes(offer.fuel);
 if(conventional&&Number(offer.powerHp)>0&&Number(offer.powerKw)>0&&
    Math.abs(Number(offer.powerHp)*0.73549875-Number(offer.powerKw))>0.5)return true;
 if(!compatibleAutoPapaVolume(offer,offer.engineCc))return true;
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

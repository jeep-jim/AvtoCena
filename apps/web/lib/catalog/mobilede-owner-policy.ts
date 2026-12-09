/** Owner 09.12.2026: ingest the supplier-selected European inventory unchanged. */
export function isAllMobiledeOffer(offer:any):boolean {
 const prepared=offer?.paidMobilede===true&&offer.preparedEuropeSelection?.version===1
  &&/^gen_europe_[1-9]\d*_[1-9]\d*$/.test(String(offer.preparedEuropeSelection?.generationId||''));
 const source=(offer?.sourceId||offer?.sourceGroup)==='mobile_de_open'
  &&(offer?.operational?.provider==='auto_api_mobilede'||offer?.paidMobilede===true);
 return offer?.market==='europe'&&(source||prepared);
}
export function isUnpricedMobiledeOffer(offer:any):boolean {
 return isAllMobiledeOffer(offer)&&offer.calculationStatus==='needs_data'
  &&(offer.sourcePrice===undefined||offer.sourcePrice===null)&&!(Number(offer.totalRub)>0);
}
export function isPriceOnRequestMobiledeOffer(offer:any):boolean {
 return isUnpricedMobiledeOffer(offer)
  &&[offer.totalRub,offer.sellerPriceRub,offer.publicVisibleRub].every(value=>value==null||value===0)
  &&!offer.deliveredCalculationPreview&&!offer.japanDeliveredPreview&&!offer.savedCalculationPreview;
}

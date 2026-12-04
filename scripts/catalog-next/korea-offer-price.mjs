/** Paid Encar v3 stores whole KRW, unlike the generic adapter's legacy small
 * price units. Match the paid restorer's explicit sourcePrice assignment after
 * normalization. Missing prices remain unknown; admitted zero remains zero. */
export function attachKoreaPaidPrice(offer,data) {
  const id=String(data?.inner_id??'');
  if(!/^\d{1,20}$/.test(id)||offer?.market!=='korea'||offer.sourceId!=='encar_direct'
    ||offer.sourceOfferId!==id||offer.operational?.provider!=='auto_api_encar')throw Error('korea_generation_price_identity');
  if(data.currency!==undefined&&data.currency!==null&&data.currency!=='KRW')throw Error('korea_generation_price_currency');
  const missing=data.price===undefined||data.price===null||data.price==='';
  const price=missing?null:Number(data.price);
  if(price!==null&&(!Number.isSafeInteger(price)||price<0))throw Error('korea_generation_price_value');
  offer.sourcePrice=price;
  return offer;
}

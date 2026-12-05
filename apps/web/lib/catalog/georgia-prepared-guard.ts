/** Only the local reader can issue a Georgia preparation proof. Public JSON
 * markers describe a selection; they are never authority to skip preparation.
 * This lookup has no Node, storage or pricing dependency, so shared pure
 * presentation helpers may preserve a verified server object unchanged. */
export function georgiaPreparedOfferGuard(offer: object): (() => void) | undefined {
  const guards = (globalThis as any)[Symbol.for('avtocena.georgia.offer-guards.v1')] as WeakMap<object, () => void> | undefined;
  return guards?.get(offer);
}

export function partitionGeorgiaPreparedRows<T extends object>(rows:T[]){
  const flags=rows.map(row=>{const guard=georgiaPreparedOfferGuard(row);guard?.();return Boolean(guard);});
  if(!flags.some(Boolean))return null;
  return {ordinary:rows.filter((_,index)=>!flags[index]),merge:(ordinary:T[])=>{
    if(ordinary.length!==flags.filter(value=>!value).length)throw Error('georgia_prepared_batch_cardinality');
    let index=0;return rows.map((row,i)=>flags[i]?row:ordinary[index++]);
  }};
}

/** Client presentation metadata is not a server preparation proof. It only
 * prevents UI defaults/rate subscriptions from changing already-saved fields. */
export function hasPreparedGeorgiaPresentation(offer:any):boolean{
 const marker=offer?.preparedGeorgiaSelection;
 return offer?.market==='georgia'&&/^[a-f0-9]{24}$/.test(String(offer.id))
  &&marker?.version===1&&/^gen_georgia_[1-9]\d*_[1-9]\d*$/.test(String(marker.generationId));
}

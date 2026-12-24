export function aleadoId(id:unknown){
 return typeof id==='string'&&/^aleado-(?:sold|trades)-\d{4}-\d{2}-\d{2}-\d{1,12}-\d{1,12}$/.test(id);
}
export function aleadoIdentity(offer:{sourceId?:unknown;id?:unknown;market?:unknown}){
 return offer.market==='japan'&&offer.sourceId==='aleado_japan'&&aleadoId(offer.id);
}

// Active auction lots can lack an opening bid. Never extend this exception to sold vehicles.
export function upcomingAleado(offer:{id?:unknown;market?:unknown;sourceId?:unknown;offerType?:unknown;status?:unknown;priceMode?:unknown;auctionDate?:unknown}){
 return offer.market==='japan'&&offer.offerType==='auction'&&offer.status==='active'&&offer.priceMode==='auction_start'
  &&(offer.sourceId===undefined||offer.sourceId==='aleado_japan')&&typeof offer.id==='string'&&aleadoId(offer.id)
  &&offer.id.startsWith('aleado-trades-')&&offer.auctionDate===offer.id.slice(14,24);
}

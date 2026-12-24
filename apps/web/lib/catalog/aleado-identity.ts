export function aleadoId(id:unknown){
 return typeof id==='string'&&/^aleado-(?:sold|trades)-\d{4}-\d{2}-\d{2}-\d{1,12}-\d{1,12}$/.test(id);
}
export function aleadoIdentity(offer:{sourceId?:unknown;id?:unknown;market?:unknown}){
 return offer.market==='japan'&&offer.sourceId==='aleado_japan'&&aleadoId(offer.id);
}

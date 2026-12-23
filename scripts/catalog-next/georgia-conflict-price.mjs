import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
export const conflictPolicy='georgia_conflicts_seller_only_v2';
const priceKeys=['savedCalculationPreview','deliveredCalculationPreview','publicVisibleRub','calculationSnapshot',
 'modificationSelection','recoveryQualification','previousTotalRub','priceDeltaRub','totalRub'];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export function conflictFields(decisions){
 return Object.keys(decisions).filter(key=>['retained_preview_conflict','retained_existing_conflict','retained_index_conflict','source_conflict'].includes(decisions[key].outcome)).sort();
}
export function sellerOnly(row){
 for(const key of priceKeys)delete row[key];
 Object.assign(row,{totalRub:null,catalogPricingMode:'seller',calculationStatus:'needs_data'});
 return row;
}
export function isSellerOnly(row){
 return row?.totalRub===null&&row.catalogPricingMode==='seller'&&row.calculationStatus==='needs_data'
  &&priceKeys.every(key=>key==='totalRub'||!Object.hasOwn(row,key));
}
function readCities(row,keys){
 const raw=gunzipSync(row.prices_gzip);
 if(digest(raw)!==row.sha256)throw Error('georgia_field_generation_city_hash');
 const value=JSON.parse(raw);
 if(JSON.stringify(Object.keys(value.values))!==JSON.stringify(keys))throw Error('georgia_field_generation_city_keys');
 return value;
}
export function clearQuote(db,id,keys){
 const row=db.prepare('SELECT * FROM city_ledgers WHERE id=?').get(id),previous=readCities(row,keys);
 const next={baseRub:null,values:Object.fromEntries(keys.map(key=>[key,null])),quoteStatuses:previous.quoteStatuses,patches:{}};
 const json=JSON.stringify(next);
 db.prepare('DELETE FROM calculations WHERE id=?').run(id);
 db.prepare('UPDATE city_ledgers SET prices_gzip=?,sha256=? WHERE id=?').run(gzipSync(json),digest(json),id);
}
export function verifyNoQuote(db,query,id,keys,admitted){
 const cities=readCities(db.prepare('SELECT * FROM city_ledgers WHERE id=?').get(id),keys);
 if(cities.baseRub!==null||Object.values(cities.values).some(v=>v!==null)||Object.keys(cities.patches).length||
  db.prepare('SELECT 1 FROM calculations WHERE id=?').get(id))throw Error('georgia_field_generation_quote_leak');
 if(!admitted)return;
 const row=query.prepare('SELECT filter_rub,display_calculated,price_ledger_sha256 FROM cards JOIN card_payloads USING(id) WHERE id=?').get(id);
 const prices=query.prepare('SELECT filter_rub,ledger_sha256 FROM city_prices WHERE id=?').all(id);
 if(row?.filter_rub!==null||row.display_calculated!==0||row.price_ledger_sha256!==null||
   prices.length!==keys.length||prices.some(p=>p.filter_rub!==null||p.ledger_sha256!==null))throw Error('georgia_field_generation_index_quote_leak');
}

// The caller needs the original row again when deciding whether to reuse
// serialized bytes. Never turn its baseline into the already-cleared row.
export function verifyProtectedOffer(current,previous,manual){
 const expected=manual?sellerOnly(structuredClone(previous)):previous;
 if(JSON.stringify(current)!==JSON.stringify(expected))throw Error('georgia_field_generation_protected_offer_changed');
}

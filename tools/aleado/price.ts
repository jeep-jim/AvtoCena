import type {DatabaseSync} from 'node:sqlite';
import type {VehicleOffer} from '../../apps/web/lib/catalog/types';
import {aleadoIdentity} from '../../apps/web/lib/catalog/aleado-identity';
import {ajesResultFilter} from '../../apps/web/lib/catalog/ajes-result-filter';

type Price = (offers:VehicleOffer[])=>Promise<VehicleOffer[]>;
// Only invoked on a private, disposable database. A failed batch rolls back the whole operation.
export async function prepareSoldPrices(db:DatabaseSync,price:Price,receipt:string){
 const hasPrice=ajesResultFilter({market:'japan',hasPrice:'yes'});
 const page=db.prepare("SELECT rowid AS seq,id,offer FROM lots NOT INDEXED WHERE rowid>? AND section='sold' ORDER BY rowid LIMIT 128");
 const save=db.prepare("UPDATE lots SET offer=?,price=? WHERE section='sold' AND id=?");
 let after=0,seen=0,priced=0;
 db.exec('BEGIN IMMEDIATE');
 try{
  db.exec('CREATE TABLE aleado_pricing(receipt TEXT NOT NULL,seen INTEGER,priced INTEGER)');
  while(true){
   const rows=page.all(after);
   if(!rows.length)break;
   const items=rows.map(r=>JSON.parse(String(r.offer)) as VehicleOffer);
   if(items.some((o,i)=>!aleadoIdentity(o)||o.id!==rows[i].id||!o.id.startsWith('aleado-sold-')))throw Error('aleado_sale_identity');
   const values=await price(items);
   if(values.length!==rows.length)throw Error('aleado_price_incomplete');
   for(const [i,o] of values.entries()){
    if(!aleadoIdentity(o)||o.id!==rows[i].id||o.auctionResult!=='sold')throw Error('aleado_price_identity');
    const card=o as VehicleOffer&{savedCalculationPreview?:unknown,japanDeliveredPreview?:{totalRub?:number},deliveredCalculationPreview?:{totalRub?:number}};
    const rub=hasPrice.matches(o)?Number(card.savedCalculationPreview?o.totalRub:card.japanDeliveredPreview?.totalRub||card.deliveredCalculationPreview?.totalRub||o.totalRub):null;
    if(rub!==null){
     if(!Number.isSafeInteger(rub)||rub<=0)throw Error('aleado_price_invalid');
     priced++;
    }
    save.run(JSON.stringify(o),rub,o.id);
    after=Number(rows[i].seq);seen++;
   }
  }
  if(!priced||seen!==db.prepare("SELECT count(*) n FROM lots WHERE section='sold'").get()?.n)throw Error('aleado_prices_missing');
  db.prepare('INSERT INTO aleado_pricing VALUES(?,?,?)').run(receipt,seen,priced);
  db.exec('CREATE INDEX aleado_sold_budget ON lots(section,price,day,id); COMMIT');
  return {seen,priced};
 }catch(e){db.exec('ROLLBACK');throw e}
}

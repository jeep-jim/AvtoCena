import type {DatabaseSync} from 'node:sqlite';
import type {VehicleOffer} from '../../apps/web/lib/catalog/types';
import {aleadoIdentity} from '../../apps/web/lib/catalog/aleado-identity';
import {ajesResultFilter} from '../../apps/web/lib/catalog/ajes-result-filter';

type Price = (offers:VehicleOffer[])=>Promise<VehicleOffer[]>;
// Only invoked on a private, disposable database. A failed batch rolls back the whole operation.
export async function prepareSoldPrices(db:DatabaseSync,price:Price,receipt:string){
 const power=ajesResultFilter({market:'japan',powerTo:'160'});
 const indexed=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='aleado_power160'").get();
 const include=indexed?db.prepare('INSERT OR IGNORE INTO aleado_power160 VALUES(?)'):null;
 const exclude=indexed?db.prepare('DELETE FROM aleado_power160 WHERE id=?'):null;
 const hasPrice=ajesResultFilter({market:'japan',hasPrice:'yes'});
 const page=db.prepare("SELECT rowid AS seq,id,offer FROM lots NOT INDEXED WHERE rowid>? AND section='sold' ORDER BY rowid LIMIT 128");
 const save=db.prepare("UPDATE lots SET offer=?,price=? WHERE section='sold' AND id=?");
 let after=0,seen=0,priced=0;
 db.exec('BEGIN IMMEDIATE');
 try{
  db.exec('CREATE TABLE aleado_pricing(receipt TEXT NOT NULL,seen INTEGER,priced INTEGER)');
  db.exec('CREATE TABLE aleado_delivery(id TEXT PRIMARY KEY, basis TEXT) WITHOUT ROWID');
  const delivery=db.prepare('INSERT INTO aleado_delivery VALUES(?,?)');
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
     // Only the ordinary Japan preview has this exact representation.
     // Saved quotes and other variants keep their full card pricing path.
     const preview=(o as any).japanDeliveredPreview;
     const basis=preview?.deliveryPricingBasis;
     const compact=!card.savedCalculationPreview&&!card.deliveredCalculationPreview&&preview?.totalRub===rub&&
      Number.isSafeInteger(basis?.subtotalRub)&&Number.isSafeInteger(basis?.deliveryRub)&&
      Array.isArray(basis?.percents)&&basis.percents.every(Number.isFinite);
     delivery.run(o.id,compact?JSON.stringify(basis):null);
     priced++;
    }
    if(indexed)(power.matchesPower(o)?include:exclude)?.run(o.id);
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

import {DatabaseSync,type SQLInputValue} from 'node:sqlite';
import {statSync} from 'node:fs';
import {aleadoIdentity,upcomingAleado} from './aleado-identity';
import type {VehicleOffer} from './types';

export function matchedSales(db:DatabaseSync,id:string){
 const row=db.prepare('SELECT * FROM sales WHERE id=?').get(id) as Record<string,SQLInputValue>|undefined;
 if(!row?.chassis||!row.year||!row.drive||row.drive==='unknown'||row.mileage==null||!row.grade||!row.cc||!row.fuel||row.fuel==='unknown')return null;
 const matches=db.prepare(`SELECT id,day,yen FROM sales INDEXED BY siblings
 WHERE section='sold' AND make=? AND model=? AND chassis=? AND year=? AND grade=? AND drive=?
 AND mileage BETWEEN ? AND ? AND abs(cc-?)<=50 AND fuel=? AND id<>? AND yen>0
 AND day BETWEEN date(?,'-90 days') AND ? ORDER BY yen,id`).all(row.make,row.model,row.chassis,row.year,row.grade,row.drive,
 Number(row.mileage)-30000,Number(row.mileage)+30000,row.cc,row.fuel,id,row.day,row.day);
 if(matches.length<5)return null;
 const q=(f:number)=>{const i=(matches.length-1)*f;const lo=Number(matches[Math.floor(i)].yen),hi=Number(matches[Math.ceil(i)].yen);
 return Math.round(lo+(hi-lo)*(i-Math.floor(i)))};
 return {median:q(.5),low:q(.25),high:q(.75),count:matches.length,chassis:String(row.chassis),grade:String(row.grade),year:Number(row.year),
 ids:matches.sort((a,b)=>String(b.day).localeCompare(String(a.day))).slice(0,8).map(x=>String(x.id))};
}
export function localComparables<T>(offer:VehicleOffer,fn:(db:DatabaseSync)=>T):T|null{
 if(!aleadoIdentity(offer)||process.env.JAPAN_CATALOG_PROVIDER!=='aleado')return null;
 let db:DatabaseSync|undefined;
 try{
  const root='/run/avtocena-japan/';
  const stat=statSync(root+'current.sqlite');
  db=new DatabaseSync(root+'sales.sqlite',{readOnly:true});
  const meta=db.prepare('SELECT bytes,mtime FROM meta').get();
  if(meta?.bytes!==stat.size||Math.abs(Number(meta.mtime)-stat.mtimeMs)>2)return null;
  return fn(db);
 }catch{return null}finally{db?.close()}
}
export function auctionEstimate(offer:VehicleOffer){
 return upcomingAleado(offer)?localComparables(offer,db=>matchedSales(db,offer.id)):null;
}
export function auctionCalculationBasis(offer:VehicleOffer){
 if(!upcomingAleado(offer))return offer;
 const estimate=auctionEstimate(offer);
 if(!estimate||offer.sourceCurrency!=='JPY')return null;
 return {...offer,sourcePrice:estimate.median,priceMode:'estimated' as const,catalogPricingMode:undefined,sellerPriceRub:undefined,calculationSnapshot:{}};
}

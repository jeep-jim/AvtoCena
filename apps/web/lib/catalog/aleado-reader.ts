import type {DatabaseSync} from 'node:sqlite';
import type {AleadoLot} from './aleado-lot';
type SourceRow={
 section:'sold'|'trades'; day:string; auctionId:string; lot:string; auction:string;
 make:string; model:string; year:number; trim:string; chassisCode:string;
 sourceDrive:'4WD'|null; grade:string; mileageRaw:number|null; engineCc:number|null;
 color:string; gearRaw:string; pictures:string; priceJpy:number|null; timeRaw:string;
};
export function mapAleadoSource(row:SourceRow):AleadoLot{
 if(row.section!=='sold'&&row.section!=='trades')throw Error('aleado_section');
 const numbers=row.pictures?row.pictures.split(',').map(n=>{
  if(!/^\d{1,3}$/.test(n))throw Error('aleado_image');
  return Number(n);
 }):[];
 const gear=row.gearRaw?.trim().toUpperCase();
 const common={
   day:row.day,auctionId:row.auctionId,lot:row.lot,auction:row.auction,
   make:row.make,model:row.model,year:row.year,trim:row.trim,
   chassisCode:row.chassisCode||undefined,sourceDrive:row.sourceDrive||undefined,
   grade:row.grade||undefined,engineCc:row.engineCc&&row.engineCc>0?row.engineCc:undefined,
   color:row.color||undefined,transmission:({AT:'automatic',MT:'manual',CVT:'cvt',DCT:'dct'} as Record<string,string>)[gear],
   photoNumbers:numbers.filter(n=>n>0),sheet:numbers.includes(0)
 };
 if(row.section==='sold'){
   if(!row.priceJpy||row.priceJpy<0)throw Error('aleado_missing_hammer_price');
   return {...common,section:'sold',confirmedSold:true,endJpy:row.priceJpy};
 }
 return {...common,section:'trades',startJpy:row.priceJpy};
}
export function* readAleadoSnapshot(db:DatabaseSync,now:Date){
 const jstDay=new Date(now.getTime()+9*3600000).toISOString().slice(0,10);
 for(const row of db.prepare("SELECT * FROM lots WHERE section='sold' OR (section='trades' AND day>=?)").iterate(jstDay)){
   yield mapAleadoSource(row as unknown as SourceRow);
 }
}

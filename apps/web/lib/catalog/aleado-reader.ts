import type {DatabaseSync} from 'node:sqlite';
import type {AleadoLot} from './aleado-lot';
type SourceRow={
 section:'sold'|'trades'; day:string; auctionId:string; lot:string; auction:string;
 make:string; model:string; year:number; trim:string; chassisCode:string;
 sourceDrive:'4WD'|null; grade:string; mileageRaw:number|null; mileageKm?:number|null; engineCc:number|null;
 color:string; gearRaw:string; pictures:string; priceJpy:number|null; timeRaw:string;
};
// A midnight placeholder represents a day without a confirmed time.
// Keep date-only lots until the start of the next Japanese calendar day.
export function tradingCutoff(day:string,raw:string){
 const clock=raw.startsWith(day+' ')&&/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(raw.slice(11))?raw.slice(11):'00:00:00';
 return new Date(Date.parse(day+'T'+clock+'+09:00')+(clock==='00:00:00'?86_400_000:0)).toISOString();
}
export function mapAleadoSource(row:SourceRow):AleadoLot{
 if(row.section!=='sold'&&row.section!=='trades')throw Error('aleado_section');
 const numbers=row.pictures?row.pictures.split(',').map(n=>{
  if(!/^\d{1,3}$/.test(n))throw Error('aleado_image');
  return Number(n);
 }):[];
 const gear=row.gearRaw?.trim().toUpperCase();
 const transmission=/^(?:[FICD]?AT|[FICD]A)$/.test(gear)?'automatic':
   /^(?:MT|[FC][3-7])$/.test(gear)?'manual':gear==='CVT'?'cvt':gear==='DCT'?'dct':undefined;
 const common={
   day:row.day,auctionId:row.auctionId,lot:row.lot,auction:row.auction,
   make:row.make,model:row.model,year:row.year,trim:row.trim,
   chassisCode:row.chassisCode||undefined,sourceDrive:row.sourceDrive||undefined,
   grade:row.grade||undefined,engineCc:row.engineCc&&row.engineCc>0&&row.engineCc<=10000?row.engineCc:undefined,
   color:row.color||undefined,transmission,
   mileageKm:row.mileageKm&&Number.isSafeInteger(row.mileageKm)&&row.mileageKm>0?row.mileageKm:undefined,
   photoNumbers:numbers.filter(n=>n>0),sheet:numbers.includes(0)
 };
 if(row.section==='sold'){
   if(!row.priceJpy||row.priceJpy<0)throw Error('aleado_missing_hammer_price');
   return {...common,section:'sold',confirmedSold:true,endJpy:row.priceJpy};
 }
 return {...common,section:'trades',startJpy:row.priceJpy,closesAt:tradingCutoff(row.day,row.timeRaw||'')};
}
export function* readAleadoSnapshot(db:DatabaseSync,now:Date){
 const jstDay=new Date(now.getTime()+9*3600000).toISOString().slice(0,10);
 for(const row of db.prepare("SELECT * FROM lots WHERE section='sold' OR (section='trades' AND day>=?)").iterate(jstDay)){
   const lot=mapAleadoSource(row as unknown as SourceRow);
   if(lot.section==='trades'&&Date.parse(lot.closesAt||tradingCutoff(lot.day,''))<=now.getTime())continue;
   yield lot;
 }
}

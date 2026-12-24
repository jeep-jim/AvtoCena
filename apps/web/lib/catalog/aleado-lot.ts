import {enrichJapanDrive} from './japan-drive';
import {JAPAN_MIN_MODEL_YEAR} from './japan-year-policy';
import type {CalculationIndex} from '../encyclopedia/calculation-index';
import type {VehicleOffer} from './types';

// Boundary after supplier dictionary joins. Never infer a sale from a date or a bid.
export type AleadoLot = {
  day:string; auctionId:string; auction:string; lot:string;
  make:string; model:string; year:number; trim?:string; chassisCode?:string;
  sourceDrive?:string; grade?:string; mileageKm?:number; engineCc?:number;
  color?:string; fuel?:string; transmission?:string; photoNumbers:number[]; sheet:boolean;
} & ({section:'sold'; confirmedSold:true; endJpy:number} |
     {section:'trades'; startJpy:number|null; closesAt?:string});

function validDay(day:string){
  return /^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day))
    &&new Date(day).toISOString().slice(0,10)===day;
}
export function aleadoOffer(row:AleadoLot, observedAt:string, index:CalculationIndex|null=null):VehicleOffer{
  const sold=row.section==='sold';
  if(!validDay(row.day)||!Number.isFinite(Date.parse(observedAt))||
      ![row.auctionId,row.lot].every(v=>/^\d{1,12}$/.test(v))||
      !row.make.trim()||!row.model.trim()||!Number.isInteger(row.year)||row.year<JAPAN_MIN_MODEL_YEAR)
    throw Error('aleado_identity');
  const price=sold?row.endJpy:row.startJpy;
  if((sold&&(!row.confirmedSold||!price))||(!sold&&row.section!=='trades')||
     (price!==null&&(!Number.isSafeInteger(price)||price<0)))throw Error('aleado_price');
  if(!sold&&(row.day<new Date(Date.parse(observedAt)+9*3600000).toISOString().slice(0,10)||
     (row.closesAt!==undefined&&!(Date.parse(row.closesAt)>Date.parse(observedAt)))))
    throw Error('aleado_expired');
  const key=[row.day,row.auctionId,row.lot].join('-');
  const id='aleado-'+row.section+'-'+key;
  const numbers=[...new Set(row.photoNumbers)];
  if(numbers.some(n=>!Number.isSafeInteger(n)||n<1))throw Error('aleado_photo');
  if(row.sheet)numbers.push(0);
  const chassisCode=row.chassisCode?.normalize('NFKC').trim().toUpperCase()||undefined;
  const offer:VehicleOffer={
    id,sourceId:'aleado_japan',sourceOfferId:key,market:'japan',offerType:'auction',
    status:sold?'sold':'active',catalogKind:sold?'auction_result':'listing',
    ...(sold?{auctionResult:'sold' as const,auctionPriceKind:'published_result' as const}:{expiresAt:row.closesAt}),
    sourcePrice:price,sourceCurrency:'JPY',priceMode:sold?'fixed':'auction_start',
    calculationStatus:sold?'needs_data':'auction_start',totalRub:null,
    make:row.make,model:row.model,trim:row.trim,year:row.year,mileageKm:row.mileageKm,
    engineCc:row.engineCc,color:row.color,transmission:row.transmission,fuel:row.fuel,
    auctionName:row.auction,auctionDate:row.day,lotNumber:row.lot,auctionGrade:row.grade,
    firstSeenAt:observedAt,updatedAt:observedAt,
    images:numbers.map(n=>({
      id:id+'-'+n,role:n===0?'auction_sheet':'vehicle',
      url:'https://i.aleado.ru/pic/?'+new URLSearchParams({system:'auto',date:row.day,
        auct:row.auctionId,bid:row.lot,number:String(n)}),
      objectKey:'',size:0,checksum:'',mimeType:''
    })),
    operational:{chassisCode,raw:{chassisCode,sourceDrive:row.sourceDrive,aleadoVolume:{id,cc:row.engineCc}}}
  };
  return enrichJapanDrive(offer,index);
}

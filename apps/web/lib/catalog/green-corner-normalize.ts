import { withGreenCornerFuel } from "./green-corner-fuel";
import type { VehicleOffer } from "./types";
import type { CurrencyRateSnapshot } from "./rates";
import { GREEN_CORNER_SOURCE } from "./green-corner-contract";
export function greenCornerFobPrice(row:any,now:string):number {
 const base=Number(row.priceInJapan), expiry=row.discountExpiresAt;
 if(expiry && (!Number.isFinite(Date.parse(expiry)) || Date.parse(expiry)<=Date.parse(now)))return base;
 const explicit=Number(row.discountPrice), percent=Number(row.discount);
 if(Number.isFinite(explicit)&&explicit>0&&explicit<base)return explicit;
 return Number.isFinite(percent)&&percent>0&&percent<100 ? Math.ceil(base*(1-percent/100)) : base;
}
export function normalizeGreenCorner(row: any, unitRate: CurrencyRateSnapshot, now = new Date().toISOString()): VehicleOffer {
 const sourcePrice=greenCornerFobPrice(row,now)+Number(row.cifFreightJpy), year=Number(row.year), powerHp=Number(row.horsepower);
 if(!/^\d+$/.test(String(row.id)) || row.isSold!==false || row.location!=="japan" || !["auto","oneprice"].includes(row.subgroup)
  || !Number.isFinite(row.cifFreightJpy) || row.cifFreightJpy<0
  || row.priceInJapanCurrency!=="JPY" || !(sourcePrice>0) || !Number.isFinite(sourcePrice)
  || !Number.isInteger(year) || year<1950 || year>new Date(now).getUTCFullYear()+1
  || !String(row.company||"").trim() || !String(row.model||"").trim()) throw Error("green_invalid_listing");
 if(unitRate.currency!=="JPY" || !["cbr","cbr_live"].includes(unitRate.rateSource) || !(unitRate.effectiveRate>0)
  || !Number.isFinite(Date.parse(unitRate.rateDate)) || Math.abs(Date.parse(now)-Date.parse(unitRate.rateDate))>4*86400000) throw Error("green_invalid_currency_rate");
 const urls=[...new Set<string>((Array.isArray(row.media)?row.media:[]).filter((url:unknown)=>{
  try{const u=new URL(String(url));return u.protocol==="https:"&&u.hostname==="img.akebono.world"&&!u.port&&!u.username&&!u.password&&/\.(jpe?g|png|webp)$/i.test(u.pathname);}catch{return false;}
 }))];
 if(!urls.length)throw Error("green_missing_photos");
 const quote=row.paymentQuote;
 if(!(quote?.sell>0) || !(quote?.nominal>0) || !Number.isFinite(Date.parse(quote.fetchedAt)))throw Error("green_invalid_payment_quote");
 const paymentRate={...unitRate,effectiveRate:quote.sell/quote.nominal,cbrRate:quote.sell,nominal:quote.nominal,rateSource:"atb_akebono" as const,rateDate:quote.fetchedAt,fetchedAt:quote.fetchedAt};
 const baseRub=Math.round(sourcePrice*paymentRate.effectiveRate);
 const text=(value:unknown)=>typeof value==="string"&&value.trim()?value.trim():undefined;
 const productionDate=text(row.dateOfManufacture);
 const validDate=productionDate && /^\d{4}-\d{2}-\d{2}$/.test(productionDate) && Number.isFinite(Date.parse(productionDate))
  && new Date(productionDate).toISOString().slice(0,10)===productionDate && productionDate.slice(0,4)===String(year) ? productionDate : undefined;
 const sourceUrl=`https://akebono.world/green/lots/${row.id}`;
 const details=[
  ["Дата выпуска",text(row.dateOfManufacture)], ["Коробка передач (код источника)",text(row.transmission)],
  ["Привод",text(row.driveType)], ["Цвет",text(row.color)], ["Код кузова",text(row.frame)],
  ["Код модели",text(row.modelType)], ["Оценка",text(row.scores)], ["Оснащение (коды источника)",text(row.equipment)],
  ["Экспортный сертификат",typeof row.hasExportCertificate==="boolean"?(row.hasExportCertificate?"Есть":"Нет"):undefined]
 ].flatMap(([name,value])=>value?[{name:name!,value}]:[]);

 return withGreenCornerFuel({
  id:`green-${row.id}`,sourceId:GREEN_CORNER_SOURCE,sourceOfferId:String(row.id),market:"japan",
  offerType:"fixed",priceMode:"fixed",status:"active",catalogKind:"listing",
  make:String(row.company).trim().replace(/MERCEDES\s*-\s*BENZ/i,"Mercedes-Benz"),model:String(row.model).trim(),trim:String(row.modelGrade||"").trim(),year,
  ...(Number(row.mileageNum)>=0&&row.mileageNum!=null?{mileageKm:Math.round(Number(row.mileageNum)*1000)}:{}),
  ...(Number(row.engineVolumeNum)>0?{engineCc:Number(row.engineVolumeNum)}:{}),
  ...(Number.isFinite(powerHp)&&powerHp>0?{powerHp,powerDataConfidence:"source_exact",powerDataSource:"Akebono"}:{}),
  fuel:text(row.fuel),
  color:text(row.color), productionDate:validDate,
  transmission:text(row.transmission), drive:({FF:"fwd",FR:"rwd",FULLTIME4WD:"awd",PARTTIME4WD:"awd"} as Record<string,string>)[row.driveType], auctionGrade:text(row.scores),
  greenCornerInvoice:{basis:"CIF",freightJpy:row.cifFreightJpy,capturedAt:now,paymentQuote:row.paymentQuote},
  sourcePrice,sourceCurrency:"JPY",catalogPricingMode:"seller",sellerPriceRub:baseRub,totalRub:null,calculationStatus:"needs_data",
  calculationSnapshot:{currencyRate:{...paymentRate,sourcePrice,sourcePriceRub:sourcePrice*paymentRate.effectiveRate},sourcePriceRub:baseRub,pricingConfidence:"unavailable"},
  images:urls.map((url,index)=>({id:`green-${row.id}-${index}`,url,objectKey:"",size:0,checksum:"",mimeType:/\.png$/i.test(url)?"image/png":/\.webp$/i.test(url)?"image/webp":"image/jpeg"})),
  firstSeenAt:now,updatedAt:now,
  operational:{sourceUrl,sourcePublishedAt:row.createdAt,sourceVenueName:"Akebono · Зелёный угол",
   modelCode:text(row.modelType)||text(row.frame),
   sourceSpecifications:{version:1,sourceId:GREEN_CORNER_SOURCE,sourceOfferId:String(row.id),specificationId:`green-${row.id}`,sourceUrl,capturedAt:now,groups:[{name:"Характеристики Akebono",items:details}]}}

 });
}

// Saved-source normalization deliberately leaves the accepted legacy entry
// above unchanged. Unknown source fields remain unknown; publication and the
// all-in calculation are separate stages. The discount/CIF/ATB arithmetic is
// the same as the strict entry for every complete valid source row.
export type GreenCornerSavedOffer = Omit<VehicleOffer,"year"> & {year:number|null};

function savedNumber(value:unknown,allowZero=false):number|null {
 if(!(typeof value==="number" || typeof value==="string" && /^\d+(?:\.\d+)?$/.test(value.trim())))return null;
 const number=Number(value);
 return Number.isFinite(number) && (allowZero?number>=0:number>0) ? number : null;
}
function savedText(value:unknown):string|undefined {
 return typeof value==="string" && value.trim() ? value.trim() : undefined;
}
// The accepted 2026-10-25 owner calculation policy handles an absent/unknown
// Japan fuel later and records owner_policy provenance. Keep source fuel empty;
// only an actually unsupported source representation blocks that calculation
// default here. No fuel is invented by saved-source normalization.
function savedFuelDefaultAllowed(value:unknown):boolean {
 return value==null||typeof value==="string"&&["","unknown"].includes(value.trim().toLowerCase());
}
function savedPhoto(value:unknown):value is string {
 if(typeof value!=="string")return false;
 try {const url=new URL(value);return url.protocol==="https:"&&url.hostname==="img.akebono.world"
  && !url.port&&!url.username&&!url.password&&/\.(jpe?g|png|webp)$/i.test(url.pathname);}catch{return false;}
}

/** Normalize one already retained stock row without inventing identity, price,
 * year, fuel or technical values. `now` is the saved stock-response observation,
 * not the later preparation time. An absent source price must never become the
 * freight amount through Number(null), Number("") or a previous offer's price.
 * Known source price is CIF JPY; it does not mean a complete delivered price. */
export function normalizeGreenCornerSaved(row:any,unitRate:CurrencyRateSnapshot,now:string):GreenCornerSavedOffer {
 const observed=Date.parse(now),id=String(row?.id);
 if(!Number.isFinite(observed) || !/^[1-9]\d*$/.test(id)
  || !(typeof row.id==="string" || typeof row.id==="number"&&Number.isSafeInteger(row.id))
  || row.isSold!==false || row.location!=="japan" || !["auto","oneprice"].includes(row.subgroup)
  || typeof row.cifFreightJpy!=="number" || !Number.isFinite(row.cifFreightJpy) || row.cifFreightJpy<0)
  throw Error("green_invalid_saved_listing");
 if(unitRate?.currency!=="JPY" || !["cbr","cbr_live"].includes(unitRate.rateSource)
  || !(unitRate.effectiveRate>0) || !Number.isFinite(unitRate.effectiveRate)
  || !Number.isFinite(Date.parse(unitRate.rateDate)) || Math.abs(observed-Date.parse(unitRate.rateDate))>4*86400000)
  throw Error("green_invalid_currency_rate");
 const quote=row.paymentQuote;
 if(typeof quote?.sell!=="number" || !Number.isFinite(quote.sell) || !(quote.sell>0)
  || typeof quote?.nominal!=="number" || !Number.isFinite(quote.nominal) || !(quote.nominal>0)
  || typeof quote.fetchedAt!=="string" || !Number.isFinite(Date.parse(quote.fetchedAt)) || Date.parse(quote.fetchedAt)>observed)
  throw Error("green_invalid_payment_quote");
 const paymentQuote={sell:quote.sell,nominal:quote.nominal,fetchedAt:quote.fetchedAt};
 const parsedYear=savedNumber(row.year),year=parsedYear!==null&&Number.isSafeInteger(parsedYear)
  && parsedYear<=new Date(now).getUTCFullYear()+1?parsedYear:null;
 const sourceFuel=savedText(row.fuel),fuel=sourceFuel&&!/^(?:unknown|n\/?a|null|undefined|неизвестн[оыа]?|[-—])$/i.test(sourceFuel)?sourceFuel:undefined;
 const base=savedNumber(row.priceInJapan),currency=savedText(row.priceInJapanCurrency)??null;
 const expiry=row.discountExpiresAt;
 const discountRow={...row,priceInJapan:base,discountPrice:savedNumber(row.discountPrice),discount:savedNumber(row.discount),
  discountExpiresAt:expiry==null||expiry===""?undefined:typeof expiry==="string"?expiry:"invalid"};
 const calculated=base!==null&&row.priceInJapanCurrency==="JPY"
  ?greenCornerFobPrice(discountRow,now)+row.cifFreightJpy:null;
 const sourcePrice=calculated!==null&&Number.isFinite(calculated)&&calculated>0?calculated:null;
 const paymentRate={...unitRate,effectiveRate:paymentQuote.sell/paymentQuote.nominal,cbrRate:paymentQuote.sell,
  nominal:paymentQuote.nominal,rateSource:"atb_akebono" as const,rateDate:paymentQuote.fetchedAt,fetchedAt:paymentQuote.fetchedAt};
 const exactRub=sourcePrice===null?null:sourcePrice*paymentRate.effectiveRate;
 if(exactRub!==null&&!Number.isFinite(exactRub))throw Error("green_invalid_saved_price");
 const baseRub=exactRub===null?null:Math.round(exactRub);
 const mileage=savedNumber(row.mileageNum,true),engine=savedNumber(row.engineVolumeNum),power=savedNumber(row.horsepower);
 const productionDate=savedText(row.dateOfManufacture);
 const validDate=productionDate&&/^\d{4}-\d{2}-\d{2}$/.test(productionDate)&&Number.isFinite(Date.parse(productionDate))
  && new Date(productionDate).toISOString().slice(0,10)===productionDate&&productionDate.slice(0,4)===String(year)?productionDate:undefined;
 const details=[
  ["Дата выпуска",savedText(row.dateOfManufacture)],["Коробка передач (код источника)",savedText(row.transmission)],
  ["Привод",savedText(row.driveType)],["Цвет",savedText(row.color)],["Код кузова",savedText(row.frame)],
  ["Код модели",savedText(row.modelType)],["Оценка",savedText(row.scores)],["Оснащение (коды источника)",savedText(row.equipment)],
  ["Экспортный сертификат",typeof row.hasExportCertificate==="boolean"?(row.hasExportCertificate?"Есть":"Нет"):undefined]
 ].flatMap(([name,value])=>value?[{name:name!,value}]:[]);
 const urls=[...new Set<string>((Array.isArray(row.media)?row.media:[]).filter(savedPhoto))];
 const sourceUrl=`https://akebono.world/green/lots/${id}`;
 return {
  id:`green-${id}`,sourceId:GREEN_CORNER_SOURCE,sourceOfferId:id,market:"japan",
  offerType:"fixed",priceMode:"fixed",status:"active",catalogKind:"listing",
  make:(savedText(row.company)??"").replace(/MERCEDES\s*-\s*BENZ/i,"Mercedes-Benz"),model:savedText(row.model)??"",trim:savedText(row.modelGrade)??"",year,
  ...(mileage!==null&&Number.isFinite(mileage*1000)?{mileageKm:Math.round(mileage*1000)}:{}),
  ...(engine!==null?{engineCc:engine}:{}),
  ...(power!==null?{powerHp:power,powerDataConfidence:"source_exact",powerDataSource:"Akebono"}:{}),
  fuel,color:savedText(row.color),productionDate:validDate,
  transmission:savedText(row.transmission),drive:({FF:"fwd",FR:"rwd",FULLTIME4WD:"awd",PARTTIME4WD:"awd"} as Record<string,string>)[row.driveType],auctionGrade:savedText(row.scores),
  greenCornerInvoice:{basis:"CIF",freightJpy:row.cifFreightJpy,capturedAt:now,paymentQuote},
  sourcePrice,sourceCurrency:currency,catalogPricingMode:"seller",...(baseRub!==null?{sellerPriceRub:baseRub}:{}),
  totalRub:null,calculationStatus:"needs_data",
  ...(sourcePrice!==null&&baseRub!==null?{calculationSnapshot:{currencyRate:{...paymentRate,sourcePrice,sourcePriceRub:exactRub},
   sourcePriceRub:baseRub,pricingConfidence:"unavailable"}}:{}),
  images:urls.map((url,index)=>({id:`green-${id}-${index}`,url,objectKey:"",size:0,checksum:"",mimeType:/\.png$/i.test(url)?"image/png":/\.webp$/i.test(url)?"image/webp":"image/jpeg"})),
  firstSeenAt:now,updatedAt:now,
  operational:{sourceUrl,...(!fuel&&!savedFuelDefaultAllowed(row.fuel)?{fuelDefaultBlocked:true}:{}),sourcePublishedAt:typeof row.createdAt==="string"&&Number.isFinite(Date.parse(row.createdAt))?row.createdAt:undefined,
   sourceVenueName:"Akebono · Зелёный угол",modelCode:savedText(row.modelType)||savedText(row.frame),
   sourceSpecifications:{version:1,sourceId:GREEN_CORNER_SOURCE,sourceOfferId:id,specificationId:`green-${id}`,sourceUrl,capturedAt:now,
    groups:[{name:"Характеристики Akebono",items:details}]}}
 };
}

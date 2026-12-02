import assert from 'node:assert/strict';
import {publicOffer} from '../../apps/web/lib/catalog/storage';

/** Exercise the server boundary before any fixture car reaches CatalogCard.
 * The runner blocks fetch and sends only this JSON projection to the browser. */
export function japanChassisPublicFixtureOffers(){
 const now=Date.now(),date=(age:number)=>new Date(now-age).toISOString();
 const offer=(id:string,make:string,model:string,code:string,extra:any={})=>({id:'ajes-stats-'+id,sourceId:'ajes_japan_feed',market:'japan',make,model,
  year:2025,status:'sold',offerType:'auction',catalogKind:'auction_result',auctionResult:'sold',auctionPriceKind:'published_result',
  fuel:'petrol',engineCc:1500,powerHp:118,mileageKm:27000,transmission:'automatic',drive:'awd',
  sellerPriceRub:700000,totalRub:null,priceMode:'fixed',catalogPricingMode:'seller',calculationStatus:'needs_data',
  sourcePrice:1000000,sourceCurrency:'JPY',calculationSnapshot:{currencyRate:{currency:'JPY',rateSource:'cbr',rateDate:date(60000),sourcePrice:1000000,effectiveRate:0.7}},
  vin:'private-vin',frameNumber:'private-frame',images:[],firstSeenAt:date(60000),updatedAt:date(60000),
  operational:{chassisCode:code,publicJapanSoldIdentityVerified:true,publicJapanSoldPriceVerified:true,sourceUrl:'https://private.invalid/fixture'},...extra});
 const project=(input:any)=>JSON.parse(JSON.stringify(publicOffer(input)));
 const fit=project(offer('fit','Honda','Fit','GS6'));
 const rows=[fit,project(offer('nbox','Honda','N BOX','JF1')),project(offer('aqua','Toyota','AQUA','NHP10')),
  project(offer('foreign','Toyota','Fit','FOREIGN')),project(offer('expired','Honda','FIT','EXPIRED',{firstSeenAt:date(7*86400000)})),
  project(offer('future','Honda','FIT','FUTURE',{firstSeenAt:date(-3600000)})),project(offer('china','Honda','Fit','CHINA',{market:'china',sourceId:'china-source'})),
  project(offer('green','Honda','Fit','GREEN',{sourceId:'akebono_green',japanChassisEvidence:{...fit.japanChassisEvidence,offerId:'ajes-stats-green',code:'GREEN'}})),
  project(offer('unattested','Honda','Fit','UNATTESTED',{sourceId:undefined})),
  project(offer('unadmitted','Honda','Fit','UNADMITTED',{sellerPriceRub:undefined,catalogPricingMode:undefined,sourcePrice:null,calculationSnapshot:undefined})),
  project(offer('withdrawn','Honda','Fit','WITHDRAWN',{id:'jptrade-fixture'})),
  {...project(offer('tampered','Honda','Fit','ORIGINAL')),chassisCode:'TAMPERED'}];
 for(const row of rows)for(const field of ['sourceId','operational','vin','frameNumber'])assert.equal(Object.hasOwn(row,field),false,field);
 assert.equal(fit.japanChassisEvidence?.code,'GS6');
 assert.equal(rows.find(row=>row.id==='ajes-stats-green')?.japanChassisEvidence,undefined);
 assert.equal(rows.find(row=>row.id==='ajes-stats-unattested')?.japanChassisEvidence,undefined);
 // A proof of the source never bypasses CatalogCard's visibility decision.
 assert.equal(rows.find(row=>row.id==='ajes-stats-unadmitted')?.japanChassisEvidence?.code,'UNADMITTED');
 return rows;
}

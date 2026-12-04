import {createHash} from 'node:crypto';
import {koreaFixture,START,IDENTITY} from './catalog-next-korea-source-fixture.mjs';
import {collectKoreaSource,openKoreaSavedSource} from '../../scripts/catalog-next/korea-intake.mjs';
import {buildKoreaGeneration} from '../../scripts/catalog-next/korea-generation.mjs';

export const koreaFixtureDigest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const koreaSyntheticRow=(id,extra={})=>({inner_id:String(id),data:{inner_id:String(id),mark:'Hyundai',model:'Avante',
  year:2015,year_month:'2015-01',price:12000000,currency:'KRW',km_age:45000,engine_type:'Бензин',transmission_type:'Автомат',
  drive_type:'Передний',body_type:'Седан',displacement_cc:1591,power:132,power_ice_hp:132,color:'Белый',photos:[],
  advertisement_type:'Продажа',sales_status:'Доступно',history:null,inspection:null,diagnosis:null,...extra}});

/** These synthetic injected pricing/semantic functions isolate generation I/O.
 * Runtime integration separately injects exact runtime codecs and formulas.
 * All source chains, details/reports/query SQLite files and checksums here are
 * produced by the real generation code; no manifest or database is mocked. */
export function koreaSyntheticSemantics({models,modelPairs,pricingAsOf}){
  const cities=[{key:'__unquoted__',city:''},{key:'synthetic_city',city:'Synthetic city'}],cityKeys=cities.map(city=>city.key);
  const receipt={version:1,kind:'synthetic-korea-semantics-test-v1',models,modelPairs,pricingAsOf,cities,cityKeys};
  return {cities,cityKeys,receipt,receiptSha256:koreaFixtureDigest(receipt),buildRowKeys:row=>({make:row.make.toLowerCase(),
    color:String(row.color??'').toLowerCase(),fuel:String(row.fuel??''),bodyType:String(row.bodyType??'').toLowerCase(),
    transmission:String(row.transmission??'').toLowerCase(),drive:String(row.drive??'').toLowerCase(),auctionGrade:'',filterPowerHp:row.powerHp??null,
    modelTerms:[JSON.stringify([row.make.toLowerCase(),row.model.toLowerCase()])]})};
}
export const koreaSyntheticDelivery={version:'synthetic-korea-delivery-test-v1',quote:city=>({city,amount:city?10000:0})};
export function koreaSyntheticPrepared(offer,{cities}){
  const priced=offer.sourcePrice>0,totalRub=priced?1000000:null;
  const projection={id:offer.id,sourceId:offer.sourceId,sourceOfferId:offer.sourceOfferId,market:'korea',make:offer.make,model:offer.model,
    year:offer.year,mileageKm:offer.mileageKm,engineCc:offer.engineCc,powerHp:offer.powerHp,fuel:offer.fuel,bodyType:offer.bodyType,
    transmission:offer.transmission,drive:offer.drive,color:offer.color,updatedAt:offer.updatedAt,totalRub,hasPrice:priced,
    cardImageUrl:offer.images?.[0]?.url??null};
  const full={...offer,totalRub,hasPrice:priced,...(priced?{calculationSnapshot:{version:1,syntheticTest:true,totalRub}}:{})};
  const cityPatches=Object.fromEntries(cities.map(city=>[city.key,{offer:{totalRub:priced?totalRub+(city.city?10000:0):null},
    lines:priced?[{name:'Synthetic fixed price',amount:totalRub}]:[]} ]));
  return {full,projection,cityPatches};
}
export async function koreaGenerationFixture({outputDirectory,rows,prepareOffer=koreaSyntheticPrepared,prepareOffers,...overrides}){
  const selected=rows??[koreaSyntheticRow('1001',{year:2014}),
    koreaSyntheticRow('1002',{history:{accidents:0,claims:[]},inspection:{engine_code:'SYNTHETIC-ENGINE'},diagnosis:{panels:{hood:'original'}}}),
    koreaSyntheticRow('1003',{year:2020,price:null,photos:[],history:{claims:[{amount:1234567,type:'own_damage'}],totalLoss:false},
      inspection:{mileage:0},diagnosis:null})];
  const f=koreaFixture({pages:{1:{result:selected,meta:{page:1,next_page:null}}}});
  await collectKoreaSource(f.options());const source=await openKoreaSavedSource(f.verifyOptions());
  const receipt={market:'korea',capturedAt:START,runtimeSha:'b'.repeat(40),calculationVersion:'c'.repeat(64),
    encyclopedia:{indexSha256:'d'.repeat(64)},files:[{file:'data/catalog-editorial/current.json',sha256:'e'.repeat(64)}]};
  const fxReceipt={market:'korea',pricingAsOf:START,rates:{KRW:0.06}};
  const context={receipt,receiptSha256:koreaFixtureDigest(receipt)},fxBatch={receipt:fxReceipt,receiptSha256:koreaFixtureDigest(fxReceipt)};
  const args={source,context,fxBatch,semanticModels:[],generationId:`gen_korea_${IDENTITY.runId}_${IDENTITY.attempt}`,outputDirectory,
    prepareOffer,prepareOffers,createSemantics:koreaSyntheticSemantics,deliveryTariff:koreaSyntheticDelivery,...overrides};
  return {fixture:f,source,args,build:extra=>buildKoreaGeneration({...args,...extra})};
}

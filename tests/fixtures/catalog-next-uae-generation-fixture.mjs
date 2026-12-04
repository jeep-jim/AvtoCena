import {createHash} from 'node:crypto';
import {uaeFixture,START,IDENTITY} from './catalog-next-uae-source-fixture.mjs';
import {collectUaeSource,openUaeSavedSource} from '../../scripts/catalog-next/uae-intake.mjs';
import {buildUaeGeneration} from '../../scripts/catalog-next/uae-generation.mjs';

export const uaeFixtureDigest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const uaeSyntheticRow=(id,extra={})=>({inner_id:String(id),data:{inner_id:String(id),mark:'Hyundai',model:'Avante',url:'https://www.dubicars.com/synthetic-'+id+'.html',
  year:2015,year_month:'2015-01',price:12000000,currency:'AED',km_age:45000,engine_type:'Бензин',transmission_type:'Автомат',
  drive_type:'Передний',body_type:'Седан',displacement_cc:1591,power:132,power_ice_hp:132,color:'Белый',photos:[],
  advertisement_type:'Продажа',sales_status:'Доступно',history:null,inspection:null,diagnosis:null,...extra}});

/** These synthetic injected pricing/semantic functions isolate generation I/O.
 * Runtime integration separately injects exact runtime codecs and formulas.
 * All source chains, details/query SQLite files and checksums here are
 * produced by the real generation code; no manifest or database is mocked. */
export function uaeSyntheticSemantics({models,modelPairs,pricingAsOf}){
  const cities=[{key:'__unquoted__',city:''},{key:'synthetic_city',city:'Synthetic city'}],cityKeys=cities.map(city=>city.key);
  const receipt={version:1,kind:'synthetic-uae-semantics-test-v1',models,modelPairs,pricingAsOf,cities,cityKeys};
  return {cities,cityKeys,receipt,receiptSha256:uaeFixtureDigest(receipt),buildRowKeys:row=>({make:row.make.toLowerCase(),
    color:String(row.color??'').toLowerCase(),fuel:String(row.fuel??''),bodyType:String(row.bodyType??'').toLowerCase(),
    transmission:String(row.transmission??'').toLowerCase(),drive:String(row.drive??'').toLowerCase(),auctionGrade:'',filterPowerHp:row.powerHp??null,
    modelTerms:[JSON.stringify([row.make.toLowerCase(),row.model.toLowerCase()])]})};
}
export const uaeSyntheticDelivery={version:'synthetic-uae-delivery-test-v1',quote:city=>({city,amount:city?10000:0})};
export function uaeSyntheticPrepared(offer,{cities}){
  const priced=offer.sourcePrice>0,totalRub=priced?1000000:null;
  const projection={id:offer.id,sourceId:offer.sourceId,sourceOfferId:offer.sourceOfferId,market:'uae',make:offer.make,model:offer.model,
    year:offer.year,mileageKm:offer.mileageKm,engineCc:offer.engineCc,powerHp:offer.powerHp,fuel:offer.fuel,bodyType:offer.bodyType,
    transmission:offer.transmission,drive:offer.drive,color:offer.color,updatedAt:offer.updatedAt,totalRub,hasPrice:priced,
    cardImageUrl:offer.images?.[0]?.url??null};
  const full={...offer,totalRub,hasPrice:priced,...(priced?{calculationSnapshot:{version:1,syntheticTest:true,totalRub}}:{})};
  const cityPatches=Object.fromEntries(cities.map(city=>[city.key,{offer:{totalRub:priced?totalRub+(city.city?10000:0):null},
    lines:priced?[{name:'Synthetic fixed price',amount:totalRub}]:[]} ]));
  return {full,projection,cityPatches};
}
export async function uaeGenerationFixture({outputDirectory,rows,prepareOffer=uaeSyntheticPrepared,prepareOffers,...overrides}){
  const selected=rows??[uaeSyntheticRow('1001',{year:2014}),
    uaeSyntheticRow('1002',{history:{accidents:0,claims:[]},inspection:{engine_code:'SYNTHETIC-ENGINE'},diagnosis:{panels:{hood:'original'}}}),
    uaeSyntheticRow('1003',{year:2020,price:null,photos:[],history:{claims:[{amount:1234567,type:'own_damage'}],totalLoss:false},
      inspection:{mileage:0},diagnosis:null})];
  const f=uaeFixture({pages:{1:{result:selected,meta:{page:1,next_page:null}}}});
  await collectUaeSource(f.options());const source=await openUaeSavedSource(f.verifyOptions());
  const receipt={market:'uae',capturedAt:START,runtimeSha:'b'.repeat(40),calculationVersion:'c'.repeat(64),
    encyclopedia:{indexSha256:'d'.repeat(64)},files:[{file:'data/catalog-editorial/current.json',sha256:'e'.repeat(64)}]};
  const fxReceipt={market:'uae',pricingAsOf:START,rates:{AED:25}};
  const context={receipt,receiptSha256:uaeFixtureDigest(receipt)},fxBatch={receipt:fxReceipt,receiptSha256:uaeFixtureDigest(fxReceipt)};
  const args={source,context,fxBatch,semanticModels:[],generationId:`gen_uae_${IDENTITY.runId}_${IDENTITY.attempt}`,outputDirectory,
    prepareOffer,prepareOffers,createSemantics:uaeSyntheticSemantics,deliveryTariff:uaeSyntheticDelivery,...overrides};
  return {fixture:f,source,args,build:extra=>buildUaeGeneration({...args,...extra})};
}

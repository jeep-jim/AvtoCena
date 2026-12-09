import {createHash} from 'node:crypto';
import {europeFixture,START,IDENTITY} from './catalog-next-europe-source-fixture.mjs';
import {collectEuropeSource,openEuropeSavedSource} from '../../scripts/catalog-next/europe-intake.mjs';
import {buildEuropeGeneration} from '../../scripts/catalog-next/europe-generation.mjs';

export const europeFixtureDigest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const europeSyntheticRow=(id,extra={})=>({inner_id:String(id),data:{inner_id:String(id),mark:'Hyundai',model:'Avante',url:'https://suchen.mobile.de/auto-inserat/synthetic/'+id+'.html',
  year:2015,first_registration:'01/2015',price_eur:12000,currency:'EUR',km_age:45000,engine_type:'Бензин',transmission:'automatic',
  drive_type:'Передний',body_type:'Седан',displacement_orig:'1591',displacement:'1.6',horse_power:'132',color:'white',image_urls:'[]',
  advertisement_type:'Продажа',sales_status:'Доступно',history:null,inspection:null,diagnosis:null,...extra}});

/** These synthetic injected pricing/semantic functions isolate generation I/O.
 * Runtime integration separately injects exact runtime codecs and formulas.
 * All source chains, details/query SQLite files and checksums here are
 * produced by the real generation code; no manifest or database is mocked. */
export function europeSyntheticSemantics({models,modelPairs,pricingAsOf}){
  const cities=[{key:'__unquoted__',city:''},{key:'synthetic_city',city:'Synthetic city'}],cityKeys=cities.map(city=>city.key);
  const receipt={version:1,kind:'synthetic-europe-semantics-test-v1',models,modelPairs,pricingAsOf,cities,cityKeys};
  return {cities,cityKeys,receipt,receiptSha256:europeFixtureDigest(receipt),buildRowKeys:row=>({make:row.make.toLowerCase(),
    color:String(row.color??'').toLowerCase(),fuel:String(row.fuel??''),bodyType:String(row.bodyType??'').toLowerCase(),
    transmission:String(row.transmission??'').toLowerCase(),drive:String(row.drive??'').toLowerCase(),auctionGrade:'',filterPowerHp:row.powerHp??null,
    modelTerms:[JSON.stringify([row.make.toLowerCase(),row.model.toLowerCase()])]})};
}
export const europeSyntheticDelivery={version:'synthetic-europe-delivery-test-v1',quote:city=>({city,amount:city?10000:0})};
export function europeSyntheticPrepared(offer,{cities}){
  const priced=offer.sourcePrice>0,totalRub=priced?1000000:null;
  const projection={id:offer.id,sourceId:offer.sourceId,sourceOfferId:offer.sourceOfferId,market:'europe',make:offer.make,model:offer.model,
    year:offer.year,mileageKm:offer.mileageKm,engineCc:offer.engineCc,powerHp:offer.powerHp,fuel:offer.fuel,bodyType:offer.bodyType,
    transmission:offer.transmission,drive:offer.drive,color:offer.color,updatedAt:offer.updatedAt,totalRub,hasPrice:priced,
    cardImageUrl:offer.images?.[0]?.url??null};
  const full={...offer,totalRub,hasPrice:priced,...(priced?{calculationSnapshot:{version:1,syntheticTest:true,totalRub}}:{})};
  const cityPatches=Object.fromEntries(cities.map(city=>[city.key,{offer:{totalRub:priced?totalRub+(city.city?10000:0):null},
    lines:priced?[{name:'Synthetic fixed price',amount:totalRub}]:[]} ]));
  return {full,projection,cityPatches};
}
export async function europeGenerationFixture({outputDirectory,rows,prepareOffer=europeSyntheticPrepared,prepareOffers,...overrides}){
  const selected=rows??[europeSyntheticRow('1001',{year:2014}),
    europeSyntheticRow('1002',{history:{accidents:0,claims:[]},inspection:{engine_code:'SYNTHETIC-ENGINE'},diagnosis:{panels:{hood:'original'}}}),
    europeSyntheticRow('1003',{year:2020,price_eur:null,image_urls:'[]',history:{claims:[{amount:1234567,type:'own_damage'}],totalLoss:false},
      inspection:{mileage:0},diagnosis:null})];
  const f=europeFixture({pages:{1:{result:selected,meta:{page:1,next_page:null}}}});
  await collectEuropeSource(f.options());const source=await openEuropeSavedSource(f.verifyOptions());
  const receipt={market:'europe',capturedAt:START,runtimeSha:'b'.repeat(40),calculationVersion:'c'.repeat(64),
    encyclopedia:{indexSha256:'d'.repeat(64)},files:[{file:'data/catalog-editorial/current.json',sha256:'e'.repeat(64)}]};
  const fxReceipt={market:'europe',pricingAsOf:START,rates:{EUR:100,USD:90}};
  const context={receipt,receiptSha256:europeFixtureDigest(receipt)},fxBatch={receipt:fxReceipt,receiptSha256:europeFixtureDigest(fxReceipt)};
  const args={source,context,fxBatch,semanticModels:[],generationId:`gen_europe_${IDENTITY.runId}_${IDENTITY.attempt}`,outputDirectory,
    prepareOffer,prepareOffers,createSemantics:europeSyntheticSemantics,deliveryTariff:europeSyntheticDelivery,...overrides};
  return {fixture:f,source,args,build:extra=>buildEuropeGeneration({...args,...extra})};
}

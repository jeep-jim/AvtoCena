import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {LocalJsonStorage} from '../apps/web/lib/data';
import {invalidateEffectiveMarketsCache} from '../apps/web/lib/effective-market-settings';
import {resetCatalogRateCache} from '../apps/web/lib/catalog/rates';
import {ajesLot} from '../apps/web/lib/catalog/ajes-query';
import {applyAjesLotAdmission} from '../apps/web/lib/catalog/ajes-admission';
import {japanPreviewParameters} from '../apps/web/lib/catalog/japan-preview-parameters';
import {calculateOfferWithCustomerParametersDetailed} from '../apps/web/lib/catalog/customs-pricing';
import {applyEncyclopediaCalculation,compileModelFacts,checksum,modelKey,type CalculationIndex} from '../apps/web/lib/encyclopedia/calculation-index';

// Synthetic invoices and mechanical inputs, with the real checked-in market
// configuration and price engine. They assert price invariance, not the factory
// specifications or sale price of a particular Honda or supplier listing.
const at='2026-12-08T00:00:00.000Z',day=at.slice(0,10);
const rates={JPY:1,CNY:12,KRW:.07,USD:90,EUR:100,AED:25};
const markets=JSON.parse(fs.readFileSync('data/markets/markets.json','utf8'));
const editorial={revision:'drive-economics-fixture',entries:{}};
const rate={currency:'JPY',cbrRate:100,nominal:100,effectiveRate:1,rateDate:day,rateSource:'cbr',sourcePrice:2_000_000,sourcePriceRub:2_000_000} as const;
const raw={ID:'drive-economics-fixture',MARKA_NAME:'HONDA',MODEL_NAME:'CR-V',YEAR:2022,KUZOV:'RE4',GRADE:'X',
 TIME:'P',ENG_V:2000,PW:'150',FINISH:2_000_000,STATUS:'Sold',AUCTION_TYPE:2};
const previousRatePolicy=process.env.CATALOG_LIVE_RATE_DISABLED;
const reads:string[]=[];

test.before(()=>{
 mock.timers.enable({apis:['Date'],now:new Date(at)});
 process.env.CATALOG_LIVE_RATE_DISABLED='true';resetCatalogRateCache();invalidateEffectiveMarketsCache();
 mock.method(LocalJsonStorage.prototype,'readJsonWithMeta',async(key:string,fallback:unknown)=>{
  reads.push(key);
  if(key==='fees/exchange-rates.json')return {found:true,value:{updatedAt:at,...Object.fromEntries(Object.entries(rates).map(([currency,cbrRate])=>[currency,{currency,cbrRate,nominal:1,rateDate:day,rateSource:'cbr'}]))}};
  if(key==='markets/markets.json')return {found:true,value:markets};
  if(key==='catalog-editorial/current.json')return {found:true,value:editorial};
  return {found:false,value:fallback};
 });
});
test.after(()=>{
 mock.restoreAll();mock.timers.reset();resetCatalogRateCache();invalidateEffectiveMarketsCache();
 if(previousRatePolicy===undefined)delete process.env.CATALOG_LIVE_RATE_DISABLED;else process.env.CATALOG_LIVE_RATE_DISABLED=previousRatePolicy;
 assert.ok(!reads.some(key=>key.includes('detail')||key.includes('offers/')),'price comparison cannot fetch catalogue details');
});

function annual(scope?:string[]):CalculationIndex{
 const make='Fixture',model='Drive Economy',trim='1.5 Standard';
 const values={drive:'awd',engineCc:2000,powerHp:150,fuel:'petrol',powertrainKind:'combustion'};
 const record={id:'drive-economics-model',make,model,revision:'fixture',variants:[{
  id:'drive-economics-variant',year:2022,trim,chassisCode:'FIXTURE7',status:'review',...values,
  researchEvidence:{checkedIdentity:{make,model,year:2022,trim},fields:Object.keys(values),values,
   source:{type:'manufacturer',url:'https://example.invalid/drive-economics',...(scope?{markets:scope}:{})}},
 }]};
 const models={[modelKey(make,model)]:compileModelFacts(record)};
 return {version:1,digest:checksum(models),manifestDigest:'fixture',createdAt:at,models};
}
function admitted(patch:Record<string,unknown>={},index:CalculationIndex|null=null){
 return applyAjesLotAdmission(ajesLot({...raw,...patch},'stats',true)!,rate,at,{editorial,calculationIndex:index})!;
}
async function price(offer:any){
 const parameters=japanPreviewParameters(offer);
 const result=await calculateOfferWithCustomerParametersDetailed({...offer,customsCalculationDate:day},parameters);
 assert.equal(result.ok,true,JSON.stringify(result));
 if(!result.ok)throw Error('fixture_price_unavailable');
 assert.equal(result.calculation.customs?.status,'ready');
 assert.equal(result.calculation.breakdown.reduce((sum,line)=>sum+line.amountRub,0),result.calculation.totalRub);
 return {parameters,calculation:result.calculation};
}

test('registry, exact PRIV and negative prose alter drive membership without altering real delivered economics',async()=>{
 const variants=[
  {patch:{PRIV:''},drive:'awd'},
  {patch:{PRIV:'2WD'},drive:undefined},
  {patch:{PRIV:'FF'},drive:'fwd'},
  {patch:{PRIV:'4WD'},drive:'awd'},
  {patch:{PRIV:'',INFO:'AWD is not available'},drive:undefined},
 ];
 let expected:Awaited<ReturnType<typeof price>>|undefined;
 for(const {patch,drive} of variants){
  const offer=admitted(patch),before=JSON.stringify(offer);
  assert.equal(offer.drive,drive);
  const result=await price(offer);
  if(expected)assert.deepEqual(result,expected);else expected=result;
  assert.equal(JSON.stringify(offer),before,'calculation does not edit the admitted source');
 }
 assert.equal(expected!.parameters.engineCc,2000);assert.equal(expected!.parameters.powerHp,150);
 assert.equal(expected!.calculation.currencyRate?.sourcePriceRub,2_000_000);
 assert.equal(expected!.calculation.customs?.importDutyRub,540_000);
 assert.equal(expected!.calculation.customs?.customsClearanceFeeRub,13_541);
 assert.equal(expected!.calculation.customs?.utilizationFeeRub,5_200);
 assert.equal(expected!.calculation.customs?.totalCustomsRub,558_741);
});

test('drive field provenance changes Japan classification while other annual facts and price remain identical',async()=>{
 let expected:Awaited<ReturnType<typeof price>>|undefined;
 const digests=new Set<string>();
 for(const scope of [undefined,['china'],['japan']]){
  const index=annual(scope);digests.add(index.digest);
  const offer=admitted({MARKA_NAME:'Fixture',MODEL_NAME:'Drive Economy',KUZOV:'FIXTURE7',GRADE:'1.5 Standard',PRIV:''},index);
  assert.equal(offer.drive,scope?.includes('japan')?'awd':undefined);
  assert.equal(offer.engineCc,2000);assert.equal(offer.powerHp,150);
  const replay=applyEncyclopediaCalculation(offer,index);
  assert.equal(replay.drive,offer.drive,'later generic enrichment preserves the specialized decision');
  const result=await price(replay);
  if(expected)assert.deepEqual(result,expected);else expected=result;
 }
 assert.equal(digests.size,3,'the fixture exercises distinct provenance, not the same cached index');
});

test('Japan drive provenance metadata leaves other markets and their actual prices unchanged',async()=>{
 const currencyByMarket={china:'CNY',korea:'KRW',uae:'AED',europe:'EUR',georgia:'USD'} as const;
 for(const [market,currency] of Object.entries(currencyByMarket)){
  let expected:Awaited<ReturnType<typeof price>>|undefined;
  for(const scope of [undefined,['china'],['japan']]){
   const source={id:'drive-economics-'+market,market,sourceId:'drive-economics-fixture',sourceOfferId:'fixture',
    make:'Fixture',model:'Drive Economy',year:2022,trim:'1.5 Standard',chassisCode:'FIXTURE7',
    sourcePrice:100_000,sourceCurrency:currency,catalogPricingMode:'seller',images:[]};
   const offer=applyEncyclopediaCalculation(source,annual(scope));
   assert.equal(offer.drive,'awd',market);assert.equal(offer.engineCc,2000);assert.equal(offer.powerHp,150);
   const result=await price(offer);
   if(expected)assert.deepEqual(result,expected,market);else expected=result;
  }
 }
});

test('an actual power change still changes utilization and total rather than being hidden by drive enrichment',async()=>{
 const baseline=await price(admitted({PRIV:''}));
 const changed=await price(admitted({PRIV:'',PW:'161'}));
 assert.equal(changed.parameters.powerHp,161);
 assert.equal(changed.calculation.customs?.importDutyRub,baseline.calculation.customs?.importDutyRub);
 assert.equal(changed.calculation.customs?.utilizationFeeRub,1_492_800);
 assert.ok(changed.calculation.totalRub!>baseline.calculation.totalRub!);
});

import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {getPreparedManagementCalculation} from '../apps/web/lib/catalog/prepared-management-calculation';
import {registerPreparedPricingContext} from '../apps/web/lib/catalog/prepared-pricing-context';
import {managementModelKey,managementParameters} from '../apps/web/lib/catalog/management-knowledge';
import {managementCalculationInput} from '../apps/web/lib/catalog/management-calculation';
import {withCatalogEditorialSnapshot} from '../apps/web/lib/catalog/editorial';
import {importCatalogFxBatch,withCatalogFxBatch} from '../apps/web/lib/catalog/rates';
import * as china from '../scripts/catalog-next/pricing-worker-prices.mjs';
import * as korea from '../scripts/catalog-next/korea-pricing-worker-prices.mjs';
import * as uae from '../scripts/catalog-next/uae-pricing-worker-prices.mjs';
import * as europe from '../scripts/catalog-next/europe-pricing-worker-prices.mjs';

const at='2026-12-03T07:00:00.000Z',hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const values={vehicleCategory:'M1',fuel:'hybrid',powertrainKind:'other_hybrid',engineCc:1490,powerHp:131,powerKw:96.35,
 icePowerKw:96.35,power30MinKw:10,drive:'fwd',transmission:'automatic',bodyType:'suv'};
const model=managementModelKey('Toyota','Yaris Cross');
const knowledge:any={version:1,revision:'save-131',models:{[model]:{donor:{offerId:'donor',version:'save-131',year:2026,key:model,
 savedAt:at,savedBy:'private-staff',calculationFieldsVersion:2,values}}}};
const rates={CNY:12.5,KRW:.06,AED:23,EUR:95,USD:85,RUB:1,JPY:.66};
const sources={china:['autohome_used_china_open','CNY',180000],korea:['encar_direct','KRW',30000000],uae:['dubicars_uae_exact','AED',120000],
 europe:['mobile_de_open','EUR',28000],georgia:['myauto_georgia_list','USD',30000],japan:['akebono_green_japan_open','JPY',3000000]} as const;
function fx(market:string){
 const receipt={version:1 as const,market,runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf:at,observedAt:at,
  rates:Object.fromEntries(Object.entries(rates).map(([currency,effectiveRate])=>[currency,{currency,cbrRate:effectiveRate,nominal:1,effectiveRate,rateDate:'2026-12-03',rateSource:'cbr' as const}]))};
 return {receipt,receiptSha256:hash(receipt)};
}
function row(market:keyof typeof sources,lot='900100'){
 const [sourceId,sourceCurrency,sourcePrice]=sources[market];
 return {id:market==='japan'?'green-'+lot:createHash('sha256').update(sourceId+':'+lot).digest('hex').slice(0,24),sourceOfferId:lot,sourceId,market,
  make:'Toyota',model:'Yaris Cross',year:2026,...values,icePowerKw:undefined,power30MinKw:undefined,sourcePrice,sourceCurrency,
  offerType:'fixed',status:'active',images:[],totalRub:null,calculationStatus:'needs_data',updatedAt:at,firstSeenAt:at,
  calculationSnapshot:{marketConfig:{rfDeliveryRub:0,percentExpenses:[]}},
  ...(market==='japan'?{greenCornerInvoice:{basis:'CIF',paymentQuote:{sell:56.7,nominal:100,fetchedAt:at}}}:{})} as any;
}

test('all six accepted market contexts calculate compatible recipients without external reads and preserve 116 hp conflicts',async t=>{
 let network=0;t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('unexpected_fetch');});
 for(const market of Object.keys(sources) as (keyof typeof sources)[]){
  const source=row(market),before=JSON.stringify(source),batch=fx(market);let proofs=0;
  const context={fx:batch,manifest:{generationId:'gen_'+market+'_1_1',pricingReceiptSha256:batch.receiptSha256},assertCurrent:()=>{proofs++;}};
  assert.equal(await getPreparedManagementCalculation({...source}),null,'serialized source marker is not authority');
  registerPreparedPricingContext(source,context);
  const result=await withCatalogEditorialSnapshot({entries:{}} as any,()=>getPreparedManagementCalculation(source,source,'',knowledge));
  assert.ok(result,market);assert.equal(result.preview.managementLearned,true);assert.equal(result.preview.parameters.power30MinKw,10);
  assert.equal(result.preview.currencyRate.sourcePrice,source.sourcePrice);assert.equal(result.preview.currencyRate.currency,source.sourceCurrency);
  assert.equal(result.calculation.breakdown.reduce((sum:any,line:any)=>sum+line.amountRub,0),result.calculation.totalRub);
  assert.equal(result.full.publicSpecificationVerified,false);assert.equal(JSON.stringify(source),before);assert.ok(proofs>=3);
  assert.equal(managementCalculationInput({...result.full,drive:'awd',editorialSpecifications:{drive:'awd'}} as any,knowledge),null,
   market+' a later explicit recipient edit wins over the private baseline');
  const conflict={...source,powerHp:116,powerKw:116*.73549875};
  registerPreparedPricingContext(conflict,context);
  assert.deepEqual(managementParameters(conflict,knowledge),{},market+' known 116 hp remains a different version');
  assert.equal(await getPreparedManagementCalculation(conflict,conflict,'',knowledge),null);
  const newer={...source,id:source.id+'-new',sourcePrice:source.sourcePrice*1.2};registerPreparedPricingContext(newer,context);
  const next=await withCatalogEditorialSnapshot({entries:{}} as any,()=>getPreparedManagementCalculation(newer,newer,'',knowledge));
  assert.ok(next.calculation.totalRub>result.calculation.totalRub,market+' uses recipient price');
 }
 assert.equal(network,0);
 const bad=row('europe');registerPreparedPricingContext(bad,{fx:fx('europe'),manifest:{generationId:'gen_europe_2_1',pricingReceiptSha256:'0'.repeat(64)},assertCurrent(){}});
 await assert.rejects(()=>getPreparedManagementCalculation(bad,bad,'',knowledge),/catalog_fx_receipt_mismatch/);
});

test('four verified import paths apply staff knowledge before freezing and keep conflicting modifications seller-only',async t=>{
 let network=0;t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('unexpected_fetch');});
 const workers={china,korea,uae,europe};
 for(const market of Object.keys(workers) as (keyof typeof workers)[]){
  const worker=workers[market] as any,label=market[0].toUpperCase()+market.slice(1),wire=fx(market),batch=importCatalogFxBatch(wire,wire.receiptSha256);
  const source=row(market),conflict={...row(market,'900101'),powerHp:116,powerKw:116*.73549875};
  await withCatalogFxBatch(batch,()=>withCatalogEditorialSnapshot({entries:{}} as any,async()=>{
   const admitted=worker['enrichAndAdmit'+label+'Offer'](source,{editorial:{entries:{}},encyclopedia:{version:1,models:{},digest:'fixture'},pricingAsOf:at});
   assert.equal(admitted.reason,null);
   const calculated=await worker['prepare'+label+'Calculation'](admitted.offer,knowledge);
   const [frozen]=await worker['freeze'+label+'PriceBatch']([calculated],batch);
   assert.equal(frozen.full.savedCalculationPreview?.managementLearned,true,market);
   assert.equal(frozen.projection.power30MinKw,10,market);assert.ok(Math.abs(frozen.projection.powerHp-131)<.001,market+' preserves equivalent hp/kW units');
   assert.equal(frozen.full.publicSpecificationVerified,false);assert.equal(frozen.projection.publicSpecificationVerified,false);
   assert.equal(frozen.full.totalRub,frozen.projection.totalRub);assert.equal(frozen.full.calculationSnapshot.currencyRate.sourcePrice,source.sourcePrice);
   const rejected=worker['enrichAndAdmit'+label+'Offer'](conflict,{editorial:{entries:{}},encyclopedia:{version:1,models:{},digest:'fixture'},pricingAsOf:at});
   assert.equal((await worker['prepare'+label+'Calculation'](rejected.offer,knowledge)).savedCalculationPreview,undefined,market+' 116 hp cannot inherit 131 hp');
  }));
 }
 assert.equal(network,0);
});

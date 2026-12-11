import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {hasEncyclopediaCalculationEvidence} from '../apps/web/lib/encyclopedia/calculation-evidence';
import {LocalJsonStorage} from '../apps/web/lib/data';
import {ajesLot} from '../apps/web/lib/catalog/ajes-query';
import {ajesOffer} from '../apps/web/lib/catalog/ajes-offer';
import {japanPreviewParameters} from '../apps/web/lib/catalog/japan-preview-parameters';
import {applyAjesAdmittedPricingBatch} from '../apps/web/lib/catalog/ajes-admitted-pricing';
import {MANAGEMENT_KNOWLEDGE_PATH,managementModelKey} from '../apps/web/lib/catalog/management-knowledge';
import {SAVED_PREVIEW_PATH} from '../apps/web/lib/catalog/saved-calculation-previews';
import {resetCatalogRateCache} from '../apps/web/lib/catalog/rates';

test('incomplete AJ lots learn hybrid power at their own prices without a supplier read or a change in drive membership',async t=>{
 const today=new Date().toISOString().slice(0,10);
 const make=(id:string,price:number)=>{
  const lot=ajesLot({ID:id,MARKA_NAME:'TOYOTA',MODEL_NAME:'YARIS CROSS',YEAR:2026,GRADE:'Hybrid',STATUS:'Sold',
   FINISH:price,AUCTION_TYPE:2,PW:'131',TIME:'H',ENG_V:1490,KPP:'AT',PRIV:'AWD'},'stats',false)!;
  return {...ajesOffer(lot,{currency:'JPY',cbrRate:60,nominal:100,effectiveRate:0.6,rateDate:today,rateSource:'cbr',
    sourcePrice:price,sourcePriceRub:0.6*price} as any,today+'T00:00:00Z'),powerHp:131,fuel:'hybrid',powertrainKind:'other_hybrid'} as any;
 };
 const lot=make('first',2000000),later=make('later',3000000),draft=make('draft',2500000);
 const key=managementModelKey(lot.make,lot.model);
 const knowledge={version:1,revision:'staff',models:{[key]:{europe:{key,offerId:'europe',year:2026,savedAt:today,
  savedBy:'staff',version:'staff',values:{fuel:'hybrid',engineCc:1490,powerHp:131,powertrainKind:'other_hybrid',icePowerKw:96.35,power30MinKw:10}}}}};
 let network=0,reads=0,writes=0;
 const original=LocalJsonStorage.prototype.readJsonWithMeta;
 const oldRateMode=process.env.CATALOG_LIVE_RATE_DISABLED;
 process.env.CATALOG_LIVE_RATE_DISABLED='1';
 t.after(()=>{if(oldRateMode===undefined)delete process.env.CATALOG_LIVE_RATE_DISABLED;else process.env.CATALOG_LIVE_RATE_DISABLED=oldRateMode;});
 t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('unexpected_network');});
 t.mock.method(LocalJsonStorage.prototype,'writeJson',async()=>{writes++;throw Error('unexpected_write');});
 t.mock.method(LocalJsonStorage.prototype,'readJsonWithMeta',async function(this:LocalJsonStorage,path:string,fallback:any){
  if(path===MANAGEMENT_KNOWLEDGE_PATH){reads++;return {found:true,value:structuredClone(knowledge)};}
  if(path===SAVED_PREVIEW_PATH)return {found:true,value:{version:1,entries:{},editRevisions:{[draft.id]:{revision:2,version:'draft'}}}};
  if(path==='fees/exchange-rates.json')return {found:true,value:{updatedAt:today,...Object.fromEntries(Object.entries({JPY:60,USD:90,EUR:100})
   .map(([currency,cbrRate])=>[currency,{currency,cbrRate,nominal:currency==='JPY'?100:1,rateDate:today,rateSource:'cbr'}]))}};
  return original.call(this,path,fallback);
 });
 resetCatalogRateCache();t.after(()=>resetCatalogRateCache());
 assert.throws(()=>japanPreviewParameters(lot),/powerHp|power30MinKw/);
 const rows=[lot,later,draft,{...make('conflict',2000000),powerHp:116},{...make('other',2000000),model:'Other'}];
 const before=structuredClone(rows);
 const catalog=await readFile('apps/web/lib/catalog/ajes-catalog.ts','utf8');
 const start=catalog.indexOf('const priceMatched=async'),end=catalog.indexOf("measure?.('query-resolution'",start);
 assert(start>=0&&end>start);
 const scope={hasEncyclopediaCalculationEvidence,japanPreviewParameters,applyAjesAdmittedPricingBatch};
 const priceMatched=new Function(...Object.keys(scope),stripTypeScriptTypes(catalog.slice(start,end),{mode:'transform'})+';return priceMatched;')(...Object.values(scope));
 const output=await priceMatched(rows);
 assert.deepEqual(output.map((row:any)=>row.id),rows.map(row=>row.id));
 const restored=output.filter((row:any)=>row.savedCalculationPreview);
 assert.deepEqual(restored.map(row=>row.id),[lot.id,later.id]);
 for(const row of restored){
  assert.equal(row.savedCalculationPreview.parameters.power30MinKw,10);
  assert.equal(row.savedCalculationPreview.managementLearned,true);
  assert.equal(row.drive,'awd');assert.equal(row.power30MinKw,undefined);
  assert.equal(row.operational.managementKnowledge,undefined);
 }
 assert(restored[1].savedCalculationPreview.totalRub>restored[0].savedCalculationPreview.totalRub);
 assert.deepEqual(rows,before);assert.equal(network,0);assert.equal(writes,0);assert(reads>0);
});

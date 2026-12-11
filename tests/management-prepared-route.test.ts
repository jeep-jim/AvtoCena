import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createPreparedSavedFixture,savedFixtureKey} from './helpers/prepared-saved-calculation-fixture';
import {europeFixture,europeRow,writeEuropeFixtureGeneration,acceptEuropeFixture,pricingAsOf,jsonHash} from './helpers/europe-local-reader-fixture.mjs';
import {enrichAndAdmitEuropeOffer,prepareEuropeCalculation,freezeEuropePriceBatch,preparedEuropeCityPatch} from '../scripts/catalog-next/europe-pricing-worker-prices.mjs';
import {importCatalogFxBatch,withCatalogFxBatch} from '../apps/web/lib/catalog/rates';
import {withCatalogEditorialSnapshot} from '../apps/web/lib/catalog/editorial';
import {MANAGEMENT_KNOWLEDGE_PATH,managementParameters} from '../apps/web/lib/catalog/management-knowledge';
import {managementCalculationInput,managementCalculationSource} from '../apps/web/lib/catalog/management-calculation';

const draft={vehicleCategory:'M1',year:'2026',productionMonth:'',productionDay:'',fuel:'hybrid',engineCc:'1490',
 powerHp:'131',powerKw:'96.35',hybridKind:'other_hybrid',icePowerKw:'96.35',power30MinKw:'10',deliveryCity:''};
function yaris(lot:string,price:number,changes:any={}){
 return europeRow(lot,{make:'Toyota',model:'Yaris Cross',year:2026,sourcePrice:price,engineCc:1490,powerHp:131,powerKw:96.35,
  icePowerKw:undefined,power30MinKw:undefined,utilizationPowerKw:undefined,powertrainKind:'other_hybrid',fuel:'hybrid',
  vehicleCategory:'M1',bodyType:'suv',totalRub:null,publicVisibleRub:undefined,publicSpecificationVerified:false,
  calculationStatus:'needs_data',catalogPricingMode:'seller',sellerPriceRub:Math.round(price*95),
  calculationSnapshot:{currencyRate:{currency:'EUR',sourcePrice:price,sourcePriceRub:price*95,effectiveRate:95,rateDate:'2026-12-03',rateSource:'cbr'}},...changes});
}
function env(t:any,key:string,value:string){const old=process.env[key];process.env[key]=value;t.after(()=>{if(old===undefined)delete process.env[key];else process.env[key]=old;});}

test('actual Apply route teaches an untouched sibling, detail and later generation without donor prices or source/FX fetches',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse(pricingAsOf)});
 env(t,'CATALOG_LIVE_RATE_DISABLED','1');
 const rows=[yaris('900001',24000),yaris('900002',28000),yaris('900003',32000),
  yaris('900004',27000,{powerHp:116,powerKw:85.317855}),yaris('900005',29000,{year:2025}),
  yaris('900006',26000,{engineCc:undefined,powerHp:undefined,powerKw:undefined,transmission:undefined,drive:undefined,bodyType:undefined})];
 const prepared=await europeFixture(t,{offers:rows});env(t,'CATALOG_EUROPE_LOCAL_ROOT',prepared.root);
 const f=await createPreparedSavedFixture({realKnowledge:true,realPricing:true});
 t.after(async()=>{f.api.resetLocalEuropeReaderForTests();await f.cleanup();});
 const rates=Object.fromEntries(Object.entries({EUR:95,USD:85,RUB:1}).map(([currency,cbrRate])=>[currency,{currency,cbrRate,nominal:1,rateDate:'2026-12-03',rateSource:'cbr'}]));
 await f.storage.writeJson('fees/exchange-rates.json',rates);
 await f.storage.writeJson('markets/markets.json',[]);
 let network=0;t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('unexpected_network');});
 f.state.offer=(await f.api.readLocalEuropeOffer(rows[0].id)).offer;
 const response=await f.post(draft,null),saved=await response.json();
 assert.equal(response.status,200,JSON.stringify(saved));assert.equal(saved.knowledgeSaved,true);
 const knowledge=await f.api.readManagementKnowledge(true);
 const fact=Object.values(knowledge.models).flatMap((value:any)=>Object.values(value))[0] as any;
 assert.equal(fact.values.power30MinKw,10);assert.equal(fact.values.powerHp,131);
 assert.equal(fact.values.sourcePrice,undefined);assert.equal(fact.values.deliveryCity,undefined);
 const writes=f.state.writes.length,reads=f.state.reads.length;
 const refresh=async(ids:string[],cut=prepared.manifest.generationId)=>{
  const reply=await f.api.CATALOG_PREVIEWS(new Request('https://avtocena.com/api/catalog/saved-previews?'+new URLSearchParams({mode:'catalog',market:'europe',preparedCut:cut,ids:ids.join(',')})));
  assert.equal(reply.status,200);return (await reply.json()).previews;
 };
 const previews=await refresh(rows.map(row=>row.id));
 for(const row of rows.slice(1,3)){
  const preview=previews[row.id]?.preview;assert.equal(preview?.managementLearned,true);
  assert.equal(preview.parameters.power30MinKw,10);assert.equal(preview.parameters.powerHp,131);
  assert.equal(preview.currencyRate.sourcePrice,row.sourcePrice);assert.equal(preview.currencyRate.effectiveRate,95);
  assert.equal(preview.deliveryCity,'');assert.equal(preview.deliveryPricingBasis.deliveryRub,0);
 }
 assert.ok(previews[rows[2].id].preview.totalRub>previews[rows[1].id].preview.totalRub);
 for(const row of rows.slice(3))assert.equal(previews[row.id],null,'conflicting version/year/weak identity '+row.sourceOfferId);
 assert.equal(network,0);assert.equal(f.state.writes.length,writes);
 assert.ok(!f.state.reads.slice(reads).includes('fees/exchange-rates.json'),'catalog GET uses accepted generation FX authority');
 const sibling=(await f.api.readLocalEuropeOffer(rows[1].id)).offer,original=JSON.stringify(sibling);
 f.state.offer=sibling;
 const page=await f.render('');
 assert.equal(page.editor.initialScenario.draft.power30MinKw,'10');
 assert.equal(page.editor.initialScenario.calculation.totalRub,previews[rows[1].id].preview.totalRub);
 assert.match(page.metadata.title,/₽/);assert.equal(JSON.stringify(sibling),original);
 // A later own partial save intentionally suppresses all automatic defaults.
 await f.storage.writeJson(savedFixtureKey(sibling.id),{offerId:sibling.id,identity:f.api.savedOfferIdentity(sibling),version:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  editRevision:1,draft:{...draft,power30MinKw:''},calculation:null,savedAt:pricingAsOf,savedBy:'staff'});
 assert.equal((await refresh([sibling.id]))[sibling.id],null);
 assert.equal((await f.render('')).editor.initialScenario,null);

 // New feed IDs consume the same durable facts before calculation and indexing.
 const fxFile=JSON.parse(await fs.readFile(path.join(prepared.directory,'FX_RECEIPT.json'),'utf8'));
 const fx=importCatalogFxBatch(fxFile,fxFile.receiptSha256),fresh=yaris('900007',35000);
 const decision=enrichAndAdmitEuropeOffer(fresh,{editorial:{entries:{}},encyclopedia:{version:1,models:{},digest:'fixture'},pricingAsOf});
 assert.equal(decision.reason,null);
 const next=await withCatalogFxBatch(fx,()=>withCatalogEditorialSnapshot({entries:{}} as any,async()=>{
  const calculated=await prepareEuropeCalculation(decision.offer,knowledge);
  const [frozen]=await freezeEuropePriceBatch([calculated],fx);
  assert.equal(frozen.full.savedCalculationPreview?.managementLearned,true);
  assert.equal(frozen.full.power30MinKw,10);assert.equal(frozen.full.publicSpecificationVerified,false);
  assert.equal(frozen.full.calculationSnapshot.currencyRate.sourcePrice,35000);
  assert.ok(frozen.full.totalRub>previews[rows[2].id].preview.totalRub);
  const [donor]=await freezeEuropePriceBatch([await prepareEuropeCalculation(rows[0],knowledge)],fx);
  return writeEuropeFixtureGeneration(prepared.root,{run:'47000000002',offers:[fresh,rows[0]],prepareOffer:(input:any)=>{
   const row=input.id===fresh.id?frozen:donor;
   return {full:row.full,projection:row.projection,cityPatches:Object.fromEntries(prepared.semantics.cities.map((city:any)=>[city.key,preparedEuropeCityPatch(row.full,row.projection,city.city)]))};
  }});
 }));
 await acceptEuropeFixture(prepared.root,next,prepared);
 const newOffer=(await f.api.readLocalEuropeOffer(fresh.id)).offer;
 const newPreview=(await refresh([fresh.id],next.manifest.generationId))[fresh.id].preview;
 assert.equal(newPreview.totalRub,newOffer.totalRub);assert.equal(newPreview.parameters.power30MinKw,10);
 const selected=await f.api.searchLocalEurope({market:'europe',budgetFrom:newOffer.totalRub-1,budgetTo:newOffer.totalRub+1});
 assert.equal(selected.items[0]?.id,fresh.id,'next prepared index uses the inherited recipient calculation');
 assert.equal(network,0);assert.equal(f.state.writes.length,writes+1,'only the explicit partial edit wrote after Apply');
 assert.ok(await fs.stat(path.join(f.directory,'data',MANAGEMENT_KNOWLEDGE_PATH)));
 assert.equal(newOffer.operational.managementKnowledge.sourceValues.power30MinKw,undefined,'derived values retain their original missing source field');
 // A second Apply also reaches a row already prepared from the first memory
 // revision. Its previous learned 10 kW must not become a source conflict.
 f.state.offer=(await f.api.readLocalEuropeOffer(rows[0].id)).offer;
 const again=await f.post({...draft,power30MinKw:'20'},saved.version);
 assert.equal(again.status,200,JSON.stringify(await again.clone().json()));
 const revised=(await refresh([fresh.id],next.manifest.generationId))[fresh.id].preview;
 assert.equal(revised.parameters.power30MinKw,20);assert.equal(revised.currencyRate.sourcePrice,35000);
 assert.equal(newOffer.power30MinKw,10,'the accepted generation itself remains unchanged');
 f.state.offer=newOffer;
 assert.equal((await f.render('')).editor.initialScenario.draft.power30MinKw,'20');
 await t.test('prepared learned recipient loses its old quote after global deletion or canonical null retraction',async()=>{
  const original=JSON.stringify(newOffer);
  const clear={version:1,revision:'global-clear',models:{}};
  const canonical={...fact,offerId:'encyclopedia:toyota-yaris-cross:131',version:'canonical-clear',
   savedAt:new Date(Date.parse(pricingAsOf)+1000).toISOString(),values:{...fact.values,power30MinKw:null},previousValues:[fact.values]};
  const nullFact={version:1,revision:'canonical-clear',models:{[fact.key]:{[canonical.offerId]:canonical}}};
  for(const index of [clear,nullFact]){
   await f.storage.writeJson(MANAGEMENT_KNOWLEDGE_PATH,index);
   const input=managementCalculationInput(newOffer,index as any);
   if(index===clear)assert.equal(input,null,'deleted model has no current learned input');
   else assert.equal(managementParameters(managementCalculationSource(newOffer),index as any).power30MinKw,null,'the canonical fact explicitly retracts 30-minute power');
   assert.equal(await f.api.getPreparedManagementCalculation(newOffer,newOffer,''),null,'no frozen learned ledger may survive retraction');
   const clearedPage=await f.render('');
   assert.equal(clearedPage.editor.initialScenario,null);
   assert.equal(clearedPage.editor.initial.power30MinKw,'');
   assert.equal(clearedPage.editor.originalBreakdown,null);
   assert.equal(clearedPage.editor.sourcePriceOnly,true);
   assert.equal(clearedPage.editor.autoCalculate,false,'a normal read does not start live repricing');
   assert.equal(clearedPage.content.props['data-offer-price-rub'],Math.round(newOffer.sourcePrice*newOffer.calculationSnapshot.currencyRate.effectiveRate));
   assert.doesNotMatch(clearedPage.metadata.title.replace(/\s/g,''),new RegExp(String(newOffer.totalRub)));
   assert.equal((await refresh([fresh.id],next.manifest.generationId))[fresh.id],null);
   assert.equal(JSON.stringify(newOffer),original,'the accepted generation and its historical quote stay immutable');
  }
  assert.equal(network,0);
 });
});

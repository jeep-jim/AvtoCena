import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {preparedSavedCalculation} from '../apps/web/lib/catalog/prepared-saved-calculation';
import {cleanSavedDraft,savedOfferIdentity,savedCalculationContext} from '../apps/web/lib/catalog/saved-offer-calculation';
import {validateCustomerParameters} from '../apps/web/lib/catalog/customer-parameters';
import {calculationCacheVersion} from '../apps/web/lib/catalog/shared-budget-prices';
import {createPreparedSavedFixture,savedFixtureOffer,savedFixtureCalculation,savedFixtureDraft,savedFixtureKey} from './helpers/prepared-saved-calculation-fixture';

const recordFor=(offer:any)=>({version:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',offerId:offer.id,identity:savedOfferIdentity(offer),savedAt:'2026-12-09T12:00:00.000Z',savedBy:'fixture',
 draft:cleanSavedDraft({...savedFixtureDraft,deliveryCity:''}),calculation:savedFixtureCalculation(offer,validateCustomerParameters({...savedFixtureDraft,deliveryCity:''})),quoteContext:savedCalculationContext(offer)});
test('snapshot context uses the established calculation-version selection without importing mutable pricing readers',()=>{
 const oldVersion=process.env.AVTOCENA_CALCULATION_VERSION,oldRelease=process.env.AVTOCENA_RELEASE_SHA;
 try{
  for(const [version,release]of [['a'.repeat(64),'b'.repeat(40)],['invalid','b'.repeat(40)],['','']]){
   if(version)process.env.AVTOCENA_CALCULATION_VERSION=version;else delete process.env.AVTOCENA_CALCULATION_VERSION;
   if(release)process.env.AVTOCENA_RELEASE_SHA=release;else delete process.env.AVTOCENA_RELEASE_SHA;
   assert.equal(savedCalculationContext(savedFixtureOffer())?.calculationVersion,calculationCacheVersion());
  }
 }finally{if(oldVersion===undefined)delete process.env.AVTOCENA_CALCULATION_VERSION;else process.env.AVTOCENA_CALCULATION_VERSION=oldVersion;if(oldRelease===undefined)delete process.env.AVTOCENA_RELEASE_SHA;else process.env.AVTOCENA_RELEASE_SHA=oldRelease;}
});
for(const market of ['china','korea','uae','europe','green','georgia'])test(`${market} saved edit replays only its selected-city delivery and exact business percentages`,()=>{
 const offer=savedFixtureOffer(market),record=recordFor(offer),original=structuredClone(record);
 for(const city of ['','Новокузнецк','Москва','Неизвестный город']){
  const view=preparedSavedCalculation(offer,record as any,city)!;
  const expected=savedFixtureCalculation(offer,validateCustomerParameters({...record.draft,deliveryCity:city}));
  assert.equal(view.version,record.version);assert.equal(view.draft.deliveryCity,expected.deliveryQuote.city);assert.ok(view.calculation);
  assert.equal(view.calculation.totalRub,expected.totalRub);assert.equal(view.calculation.breakdown.reduce((sum:any,line:any)=>sum+line.amountRub,0),view.calculation.totalRub);
  assert.deepEqual(view.calculation.currencyRate,record.calculation.currencyRate);assert.deepEqual(view.calculation.customs,record.calculation.customs);
  assert.deepEqual(view.calculation.paymentPlan,expected.paymentPlan);assert.deepEqual(view.calculation.deliveryPricingBasis,expected.deliveryPricingBasis);
  assert.deepEqual(Object.fromEntries(view.calculation.breakdown.map((line:any)=>[line.id,line.amountRub])),Object.fromEntries(expected.breakdown.map(line=>[line.id,line.amountRub])));
 }
 assert.deepEqual(record,original,'presentation never modifies the issued quote or immutable source');
});
test('changed source, pricing context and malformed old ledgers preserve every input and CAS version without a quote',()=>{
 const offer=savedFixtureOffer(),record=recordFor(offer);
 const mutations=[(r:any)=>delete r.quoteContext,(r:any)=>r.quoteContext.generationId='gen_europe_99_1',(r:any)=>r.quoteContext.calculationVersion='different',
  (r:any)=>r.calculation.currencyRate.sourcePrice++,(r:any)=>r.calculation.currencyRate.currency='USD',(r:any)=>r.calculation.breakdown[0].amountRub++,
  (r:any)=>r.calculation.deliveryPricingBasis.percents=[4],(r:any)=>r.calculation.deliveryQuote.amountRub=1,(r:any)=>r.calculation.deliveryQuote.version='old',
  (r:any)=>r.calculation.breakdown[0].amountRub=Infinity];
 for(const mutate of mutations){const candidate=structuredClone(record);mutate(candidate);const restored=preparedSavedCalculation(offer,candidate as any,'Москва')!;assert.equal(restored.calculation,null);assert.equal(restored.version,record.version);assert.deepEqual(restored.draft,{...record.draft,deliveryCity:'Москва'});}
 assert.equal(preparedSavedCalculation({...offer,sourcePrice:22600},record as any,'Москва')?.calculation,null);
 assert.equal(preparedSavedCalculation({...offer,sourceCurrency:'USD'},record as any,'Москва')?.calculation,null);
 assert.equal(preparedSavedCalculation({...offer,sourceOfferId:'other'},record as any),null);
 assert.equal(preparedSavedCalculation(offer,{...record,version:'invalid'} as any),null);
});
test('restoring hybrid edits never manufactures certified power or a missing 30-minute measurement',()=>{
 const offer=savedFixtureOffer(),record=recordFor(offer);
 record.draft={...record.draft,fuel:'hybrid',hybridKind:'other_hybrid',icePowerKw:'67',powerHp:'120',power30MinKw:'',deliveryCity:''};
 delete (record as any).quoteContext;
 const restored=preparedSavedCalculation(offer,record as any,'Москва')!;
 assert.equal(restored.calculation,null);assert.equal(restored.draft.power30MinKw,'');assert.equal(restored.draft.icePowerKw,'67');assert.equal(restored.draft.hybridKind,'other_hybrid');
 assert.equal((restored as any).powerDataConfidence,undefined);assert.equal((restored as any).certified,undefined);
});
test('actual save route → storage → prepared leaf reload → second save keeps edits/version/city and makes no ordinary pricing call',async t=>{
 const f=await createPreparedSavedFixture();t.after(()=>f.cleanup());
 t.mock.method(globalThis,'fetch',async()=>{f.state.network++;throw Error('fixture_external_network');});
 const firstResponse=await f.post({...savedFixtureDraft,powerHp:'150'},null);assert.equal(firstResponse.status,200);
 const first=await firstResponse.json();assert.equal(first.knowledgeSaved,true);
 const raw=await f.storage.readJson(savedFixtureKey(f.state.offer.id),null);assert.equal(raw.version,first.version);assert.equal(raw.draft.deliveryCity,'');assert.ok(raw.quoteContext);
 for(const city of ['Новокузнецк','Москва']){
  const before={pricing:f.state.pricingCalls,writes:f.state.writes.length,reads:f.state.reads.length};
  const page=await f.render(city);
  assert.equal(page.editor.savedCalculation.version,first.version);assert.equal(page.editor.savedCalculation.draft.powerHp,'150');assert.equal(page.editor.savedCalculation.draft.deliveryCity,city);
  assert.equal(page.editor.savedCalculation.calculation.totalRub,savedFixtureCalculation(f.state.offer,validateCustomerParameters({...savedFixtureDraft,powerHp:'150',deliveryCity:city})).totalRub);
  assert.equal(page.content.props['data-offer-price-rub'],page.editor.savedCalculation.calculation.totalRub);
  assert.equal(page.editor.preparedEuropeCityContext,true);assert.equal(page.editor.autoCalculate,false);assert.equal(page.editor.initialScenario,null);
  assert.equal(f.state.pricingCalls,before.pricing);assert.equal(f.state.writes.length,before.writes);assert.deepEqual(f.state.reads.slice(before.reads).filter((key:string)=>key!==savedFixtureKey(f.state.offer.id)),[]);
  assert.equal(new URL(page.metadata.openGraph.url).searchParams.get('city'),city);
 }
 const reloaded=(await f.render()).editor.savedCalculation;
 const secondResponse=await f.post({...reloaded.draft,powerHp:'155'},reloaded.version);assert.equal(secondResponse.status,200);
 const second=await secondResponse.json();assert.notEqual(second.version,first.version);assert.equal((await f.render()).editor.savedCalculation.draft.powerHp,'155');
 assert.equal((await f.post({...reloaded.draft,powerHp:'160'},first.version)).status,409,'concurrent stale versions still fail CAS');
 assert.equal(f.state.knowledgeSaves,2);assert.equal(f.state.activities,2);assert.equal(f.state.network,0);
 // A new source price restores the edit and version, but not the old quote.
 f.state.offer={...f.state.offer,sourcePrice:23000};const before=f.state.pricingCalls;
 const changed=await f.render();assert.equal(changed.editor.savedCalculation.version,second.version);assert.equal(changed.editor.savedCalculation.draft.powerHp,'155');assert.equal(changed.editor.savedCalculation.calculation,null);
 assert.equal(changed.content.props['data-offer-price-rub'],undefined);assert.equal(f.state.pricingCalls,before);
 const thirdResponse=await f.post({...changed.editor.savedCalculation.draft,powerHp:'156'},second.version);assert.equal(thirdResponse.status,200);assert.ok((await f.render()).editor.savedCalculation.calculation);
});

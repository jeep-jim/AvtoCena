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
  assert.equal(f.state.pricingCalls,before.pricing);assert.equal(f.state.writes.length,before.writes);assert(f.state.reads.slice(before.reads).every((key:string)=>[savedFixtureKey(f.state.offer.id),'catalog-editorial/current.json'].includes(key)),'ordinary view reads only this saved record and bounded editorial index');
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

test('unknown hybrid measurements allow facts-only save → reload → second CAS save → explicit complete quote without invented power',async t=>{
 const f=await createPreparedSavedFixture();t.after(()=>f.cleanup());
 f.state.offer={...f.state.offer,fuel:'hybrid',powertrainKind:'other_hybrid',powerHp:92,powerKw:67.67,icePowerKw:undefined,power30MinKw:undefined};
 const partial={year:'2023',engineCc:'1490',powerHp:'92',powerKw:'67.67',fuel:'hybrid',hybridKind:'',icePowerKw:'',power30MinKw:'',deliveryCity:'Новокузнецк'};
 const firstResponse=await f.post(partial,null);assert.equal(firstResponse.status,200);const first=await firstResponse.json();
 assert.equal(first.calculation,null);assert.equal(first.knowledgeSaved,false);assert(first.calculationWarning);assert.equal(f.state.pricingCalls,0);assert.equal(f.state.knowledgeSaves,0);
 const record=await f.storage.readJson(savedFixtureKey(f.state.offer.id),null);assert.equal(record.quoteContext,undefined);assert.equal(record.draft.powerHp,'92');assert.equal(record.draft.powerKw,'67.67');assert.equal(record.draft.power30MinKw,'');assert.equal(record.draft.icePowerKw,'');assert.equal(record.draft.hybridKind,'');
 assert.equal(await f.api.getSavedOfferCalculation(f.state.offer),null,'priced PDF/preview/contract readers do not treat a draft as a quote');
 const reloaded=await f.render();assert.equal(reloaded.editor.savedCalculation.version,first.version);assert.equal(reloaded.editor.savedCalculation.draft.year,'2023');assert.equal(reloaded.editor.savedCalculation.calculation,null);assert.equal(reloaded.content.props['data-offer-price-rub'],undefined);assert.equal(f.state.pricingCalls,0);
 const secondResponse=await f.post({...partial,year:'2024',engineCc:'1498'},first.version);assert.equal(secondResponse.status,200);const second=await secondResponse.json();assert.notEqual(second.version,first.version);assert.equal(second.calculation,null);
 assert.equal((await f.post({...partial,year:'2025'},first.version)).status,409);assert.equal(f.state.pricingCalls,0);assert.equal(f.state.knowledgeSaves,0);
 const next=await f.render();assert.equal(next.editor.savedCalculation.version,second.version);assert.equal(next.editor.savedCalculation.draft.engineCc,'1498');assert.equal(next.editor.savedCalculation.draft.power30MinKw,'');
 const complete={...next.editor.savedCalculation.draft,hybridKind:'other_hybrid',icePowerKw:'67',power30MinKw:'25'};
 const calculated=await f.calculatePost(complete);assert.equal(calculated.status,200);
 const fullResponse=await f.post(complete,second.version);assert.equal(fullResponse.status,200);const full=await fullResponse.json();assert(full.calculation);assert.equal(full.knowledgeSaved,true);
 const final=await f.render();assert.equal(final.editor.savedCalculation.version,full.version);assert(final.editor.savedCalculation.calculation);assert.equal(final.editor.savedCalculation.draft.power30MinKw,'25');assert.equal(f.state.knowledgeSaves,1);
 assert.equal(await f.api.getSavedOfferCalculation(f.state.offer,first.version),null,'the archived partial edit never becomes a priced shared scenario');
 assert.equal((await f.storage.readJson(savedFixtureKey(f.state.offer.id),null)).quoteContext.sourcePrice,f.state.offer.sourcePrice);
});

test('draft supersedes only its own old preview and preserves auth, strict malformed-input and latest CAS fences',async t=>{
 const f=await createPreparedSavedFixture();t.after(()=>f.cleanup());
 const pricedResponse=await f.post(savedFixtureDraft,null);assert.equal(pricedResponse.status,200);const priced=await pricedResponse.json();
 const previewPath='offer-calculation-previews/current.json';assert.equal((await f.storage.readJson(previewPath,null)).entries[f.state.offer.id].preview.version,priced.version);
 const before=f.state.pricingCalls,knowledge=f.state.knowledgeSaves;
 const response=await f.post({year:'2023',fuel:'hybrid',hybridKind:'other_hybrid',icePowerKw:'67',engineCc:'1490',powerHp:'92',powerKw:'67.67',power30MinKw:''},priced.version);assert.equal(response.status,200);const partial=await response.json();assert.equal(partial.calculation,null);
 assert.match(partial.calculationWarning,/30-минутную мощность/);assert.doesNotMatch(partial.calculationWarning,/power30MinKw/);
 assert.equal((await f.storage.readJson(previewPath,null)).entries[f.state.offer.id],undefined);assert.equal(f.state.pricingCalls,before);assert.equal(f.state.knowledgeSaves,knowledge);
 assert.equal((await f.post({year:'nonsense'},partial.version)).status,400);
 f.state.user=null;assert.equal((await f.post({year:'2024'},partial.version)).status,403);
 assert.equal((await f.storage.readJson(savedFixtureKey(f.state.offer.id),null)).version,partial.version);
});

test('two real route workers: delayed price A cannot revive after partial B or replace complete C; every archive/latest/response shares its revision',async t=>{
 const f=await createPreparedSavedFixture();t.after(()=>f.cleanup());const other=await f.newWorker();
 const key=savedFixtureKey(f.state.offer.id),previewPath='offer-calculation-previews/current.json';
 const originalWrite=f.storage.writeJson.bind(f.storage);let held=false,release!:()=>void,ready!:()=>void;
 const paused=new Promise<void>(resolve=>{ready=resolve;}),resume=new Promise<void>(resolve=>{release=resolve;});
 f.storage.writeJson=async(path:string,value:any,condition:any)=>{
  if(path===previewPath&&value.entries[f.state.offer.id]&&!held){held=true;ready();await resume;}
  return originalWrite(path,value,condition);
 };
 const pendingA=f.post(savedFixtureDraft,null);await paused;
 const recordA=await f.storage.readJson(key,null);assert.equal(recordA.editRevision,1);
 const responseB=await f.post({year:'2023',fuel:'hybrid',engineCc:'1490',powerHp:'92',powerKw:'67.67'},recordA.version,other);assert.equal(responseB.status,200);const b=await responseB.json();assert.equal(b.editRevision,2);
 const recordB=await f.storage.readJson(key,null);assert.equal(recordB.version,b.version);assert.equal(recordB.calculation,null);
 release();const responseA=await pendingA;assert.equal(responseA.status,200);const a=await responseA.json();assert.equal(a.editRevision,1);
 let index=await f.storage.readJson(previewPath,null);assert.equal(index.entries[f.state.offer.id],undefined);assert.deepEqual(index.editRevisions[f.state.offer.id],{identity:recordB.identity,version:b.version,revision:2});
 const responseC=await f.post(savedFixtureDraft,b.version,other);assert.equal(responseC.status,200);const c=await responseC.json();assert.equal(c.editRevision,3);
 const recordC=await f.storage.readJson(key,null);assert.equal(recordC.version,c.version);assert.equal(recordC.editRevision,3);
 await f.api.publishSavedCalculationPreview(recordA,f.state.offer);await f.api.invalidateSavedCalculationPreview(recordB,f.state.offer);
 index=await f.storage.readJson(previewPath,null);assert.equal(index.entries[f.state.offer.id].preview.version,c.version);assert.equal(index.editRevisions[f.state.offer.id].revision,3);
 // Reverse race: D already read the old index and is about to write its
 // invalidation; another worker publishes E before that conditional write.
 let releaseD!:()=>void,readyD!:()=>void,heldD=false;
 const pausedD=new Promise<void>(resolve=>{readyD=resolve;}),resumeD=new Promise<void>(resolve=>{releaseD=resolve;});
 f.storage.writeJson=async(path:string,value:any,condition:any)=>{
  if(path===previewPath&&!value.entries[f.state.offer.id]&&!heldD){heldD=true;readyD();await resumeD;}
  return originalWrite(path,value,condition);
 };
 const pendingD=f.post({year:'2023',fuel:'hybrid',engineCc:'1490'},c.version);await pausedD;
 const recordD=await f.storage.readJson(key,null);assert.equal(recordD.editRevision,4);
 const responseE=await f.post(savedFixtureDraft,recordD.version,other);assert.equal(responseE.status,200);const e=await responseE.json();assert.equal(e.editRevision,5);
 releaseD();const responseD=await pendingD;assert.equal(responseD.status,200);const d=await responseD.json();assert.equal(d.editRevision,4);
 index=await f.storage.readJson(previewPath,null);assert.equal(index.entries[f.state.offer.id].preview.version,e.version);assert.equal(index.editRevisions[f.state.offer.id].revision,5);
 const latest=await f.storage.readJson(key,null);assert.equal(latest.version,e.version);
 const {scenarioPath}=await import('../apps/web/lib/catalog/saved-calculation-input');
 for(const record of [a,b,c,d,e])assert.equal((await f.storage.readJson(scenarioPath(f.state.offer.id,record.version),null)).editRevision,record.editRevision);
 const legacy={...recordA};delete legacy.editRevision;assert.equal(f.api.savedEditRevision(legacy),0);
 for(const revision of [undefined,null,0,-1,1.5,'1',Infinity,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>f.api.savedEditRevision({...recordA,editRevision:revision}),/saved_edit_revision/);
 for(const invalid of [null,0,{identity:recordC.identity,version:recordC.version,revision:-1},{identity:recordC.identity,version:recordC.version,revision:'3'}]){
  await f.storage.writeJson(previewPath,{...index,editRevisions:{[f.state.offer.id]:invalid}});
  await assert.rejects(f.api.publishSavedCalculationPreview(latest,f.state.offer),/saved_preview_revision/);
 }
 const foreign={...index,editRevisions:{[f.state.offer.id]:{identity:'f'.repeat(64),version:recordC.version,revision:1}}};
 await f.storage.writeJson(previewPath,foreign);await f.api.publishSavedCalculationPreview(latest,f.state.offer);
 assert.deepEqual(await f.storage.readJson(previewPath,null),foreign,'another source identity is refused, never ordered by its counter');
});

test('the same quote context survives key reordering but preserves strict value types',()=>{
 const offer=savedFixtureOffer(),r=recordFor(offer);
 const context=Object.fromEntries(Object.entries(r.quoteContext!).reverse());
 assert.equal(preparedSavedCalculation(offer,{...r,quoteContext:context} as any)?.calculation?.totalRub,r.calculation.totalRub);
 context.sourcePrice=String(offer.sourcePrice);
 assert.equal(preparedSavedCalculation(offer,{...r,quoteContext:context} as any)?.calculation,null);
});

test('a previously priced hybrid without generation context restores its validated saved ledger in detail and preview without fetching rates or writing',async t=>{
 const f=await createPreparedSavedFixture();t.after(()=>f.cleanup());
 const draft={year:'2026',fuel:'hybrid',engineCc:'1490',powerHp:'131',powerKw:'96.35033625',
  hybridKind:'other_hybrid',icePowerKw:'96.35033625',power30MinKw:'10',deliveryCity:'Владивосток'};
 const first=await f.post(draft,null);assert.equal(first.status,200);
 const key=savedFixtureKey(f.state.offer.id),legacy=await f.storage.readJson(key,null);
 delete legacy.quoteContext;
 assert.equal((await f.api.getPreparedSavedCalculation(f.state.offer,'',true,legacy)).calculation,null);
 delete legacy.editRevision;
 await f.storage.writeJson(key,legacy);
 const calls=f.state.pricingCalls,writes=f.state.writes.length;
 const neutral=await f.api.getPreparedSavedCalculation(f.state.offer,'',true,legacy);
 assert.equal(neutral.calculation.totalRub,savedFixtureCalculation(f.state.offer,validateCustomerParameters({...draft,deliveryCity:''})).totalRub);
 for(const city of ['Владивосток','Новокузнецк']){
  const expected=savedFixtureCalculation(f.state.offer,validateCustomerParameters({...draft,deliveryCity:city}));
  const page=await f.render(city);
  assert.equal(page.content.props['data-offer-price-rub'],expected.totalRub);
  assert.equal(page.editor.savedCalculation.version,legacy.version);
  assert.equal(page.editor.savedCalculation.calculation.deliveryPricingBasis.deliveryRub,expected.deliveryPricingBasis.deliveryRub);
 }
 assert.equal(f.state.writes.length,writes);assert.equal(f.state.pricingCalls,calls);
 const recover=(delta:any,row:any=legacy,allow=true)=>f.api.getPreparedSavedCalculation({...f.state.offer,...delta},'',allow,row);
 assert.equal((await recover({},legacy,false)).calculation,null);
 assert.equal((await recover({sourcePrice:1})).calculation,null);
 assert.equal((await recover({sourceOfferId:'other'})),null);
 assert.equal((await recover({},{...legacy,calculation:null})).calculation,null);
 assert.equal((await recover({},{...legacy,draft:{...draft,power30MinKw:''}})).calculation,null);
 assert.equal(f.state.pricingCalls,calls);
 const prior={...legacy,quoteContext:{...savedCalculationContext(f.state.offer),generationId:'gen_europe_5_1'}};
 assert.equal((await recover({},prior)).calculation.totalRub,neutral.calculation.totalRub);
 assert.equal((await recover({},{...prior,quoteContext:{...prior.quoteContext,calculationVersion:'other'}})).calculation,null);
 assert.equal((await recover({},{...prior,quoteContext:{...prior.quoteContext,generationId:'gen_korea_5_1'}})).calculation,null);
 assert.equal((await recover({},{...legacy,calculation:{...legacy.calculation,totalRub:1}})).calculation,null);
 assert.equal((await f.storage.readJson(key,null)).calculation.totalRub,neutral.calculation.totalRub);
 assert.equal(f.state.pricingCalls,calls);assert.equal(f.state.network,0);
});

test('a refreshed UAE batch cannot restore a historical quote from before the freight update',async()=>{
 const {getPreparedSavedCalculation}=await import('../apps/web/lib/catalog/prepared-saved-calculation');
 const offer=savedFixtureOffer('uae'),row=recordFor(offer);
 const saved={...row,quoteContext:{...row.quoteContext!,generationId:'gen_uae_1_1'}};
 assert.equal((await getPreparedSavedCalculation(offer,'',true,saved as any))?.calculation,null);
 assert.equal((await getPreparedSavedCalculation(offer,'',true,{...saved,savedAt:'2026-12-11T00:00:00.000Z'} as any))?.calculation?.totalRub,row.calculation.totalRub);
});

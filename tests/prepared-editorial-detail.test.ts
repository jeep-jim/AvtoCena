import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {getJsonStorage,StorageConflictError} from '../apps/web/lib/data';
import {saveCatalogEditorial,cleanEditorialInput,readCatalogEditorial,resetCatalogEditorialCache} from '../apps/web/lib/catalog/editorial';
import {readPreparedEditorialDetail,editorialCalculationOffer} from '../apps/web/lib/catalog/prepared-editorial-detail';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
async function resolveOfferDisplay(offer:any){require('react').cache=(fn:any)=>fn;require('next/cache').unstable_cache=(fn:any)=>fn;return (await import('../apps/web/lib/catalog/offer-display-data')).resolveOfferDisplay(offer);}
import {readLocalEuropeOffer,europeLocalOfferGuard,resetLocalEuropeReaderForTests} from '../apps/web/lib/catalog/europe-local-reader';
import {readLocalGreenOffer,greenLocalOfferGuard,resetLocalGreenReaderForTests} from '../apps/web/lib/catalog/green-local-reader';
import {readLocalGeorgiaOffer,georgiaLocalOfferGuard,resetLocalGeorgiaReaderForTests} from '../apps/web/lib/catalog/georgia-local-reader';
import {writeEuropeFixtureGeneration,acceptEuropeFixture,europeRow} from './helpers/europe-local-reader-fixture.mjs';
import {writeGreenFixtureGeneration,acceptGreenFixture} from './helpers/green-local-reader-fixture.mjs';
import {writeGeorgiaFixtureGeneration,acceptGeorgiaFixture,georgiaFixtureId} from './helpers/georgia-local-reader-fixture.mjs';
import {preparedSavedCalculation} from '../apps/web/lib/catalog/prepared-saved-calculation';
import {savedCalculationContext,savedOfferIdentity,cleanSavedDraft} from '../apps/web/lib/catalog/saved-offer-calculation';
import {validateCustomerParameters} from '../apps/web/lib/catalog/customer-parameters';
import {createPreparedSavedFixture,savedFixtureOffer,savedFixtureDraft,savedFixtureCalculation,savedFixtureKey} from './helpers/prepared-saved-calculation-fixture';

const editorialKey='catalog-editorial/current.json';
const input=(version:string|null=null,overrides:any={})=>cleanEditorialInput({title:'Updated title',photos:null,status:'visible',reason:'Fixture',version,
 specifications:{bodyType:'pickup',drive:'awd',transmission:'manual',color:'Синий'},sellerPrice:{amount:60000,currency:'EUR'},...overrides});
const recordFor=(offer:any)=>({version:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',offerId:offer.id,identity:savedOfferIdentity(offer),savedAt:'2026-12-09T12:00:00.000Z',savedBy:'fixture',
 draft:cleanSavedDraft({...savedFixtureDraft,deliveryCity:''}),calculation:savedFixtureCalculation(offer,validateCustomerParameters({...savedFixtureDraft,deliveryCity:''})),quoteContext:savedCalculationContext(offer)});

async function fixture(t:any,market:string,baked=false){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'prepared-editorial-'));
 const env='CATALOG_'+market.toUpperCase()+'_LOCAL_ROOT',old=process.env[env];
 const storage=getJsonStorage(),records=new Map<string,any>(),reads:string[]=[];let writes=0,network=0;
 t.mock.method(storage,'readJsonWithMeta',async(key:string,fallback:any)=>{reads.push(key);assert.equal(key,editorialKey,'ordinary view reads only bounded editorial state');const row=records.get(key);return row?{found:true,value:structuredClone(row.value),etag:row.etag}:{found:false,value:fallback};});
 t.mock.method(storage,'writeJson',async(key:string,value:any,condition:any)=>{assert.equal(key,editorialKey);const prior=records.get(key);if(condition?.ifMatch&&condition.ifMatch!==prior?.etag||condition?.ifNoneMatch==='*'&&prior)throw new StorageConflictError();records.set(key,{value:structuredClone(value),etag:String(++writes)});});
 t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('fixture_network_forbidden');});
 resetCatalogEditorialCache();
 let id,reader,guard,reset;
 if(market==='europe'){
  const row=europeRow('91001',baked?{sourcePrice:60000,editorialPriceKey:JSON.stringify([60000,'EUR']),bodyType:'pickup',editorialSpecifications:{bodyType:'pickup'}}:{});
  const generation=await writeEuropeFixtureGeneration(root,{offers:[row]});await acceptEuropeFixture(root,generation);
  id=row.id;reader=readLocalEuropeOffer;guard=europeLocalOfferGuard;reset=resetLocalEuropeReaderForTests;
 }else if(market==='green'){
  const generation=await writeGreenFixtureGeneration(t,{root,count:1});await acceptGreenFixture(root,generation);
  id='green-1';reader=readLocalGreenOffer;guard=greenLocalOfferGuard;reset=resetLocalGreenReaderForTests;
 }else{
  const generation=await writeGeorgiaFixtureGeneration(t,{root,count:4});await acceptGeorgiaFixture(root,generation);
  id=georgiaFixtureId(3);reader=readLocalGeorgiaOffer;guard=georgiaLocalOfferGuard;reset=resetLocalGeorgiaReaderForTests;
 }
 process.env[env]=root;
 t.after(async()=>{await reset!();resetCatalogEditorialCache();if(old===undefined)delete process.env[env];else process.env[env]=old;await fs.rm(root,{recursive:true,force:true});});
 const offer=(await reader!(id))!.offer;
 return {offer,guard:guard!,reader:reader!,records,reads,network:()=>network};
}

for(const market of ['europe','green','georgia'])test(`${market} actual immutable SQLite detail applies a detached fresh editorial view and explicit inputs without pricing reads`,async t=>{
 const f=await fixture(t,market),original=JSON.stringify(f.offer);
 const saved=await saveCatalogEditorial(f.offer,input(),{id:'fixture',displayName:'Fixture'},'Original');
 const display=await resolveOfferDisplay(f.offer);
 assert.equal(display.offer.editorialTitle,'Updated title');assert.equal(display.offer.bodyType,'pickup');assert.equal(display.offer.drive,'awd');assert.equal(display.offer.transmission,'manual');assert.equal(display.offer.color,'Синий');
 assert.equal(display.offer.sourcePrice,60000);assert.equal(display.offer.sourceCurrency,'EUR');assert.equal(display.visibleRub,0);
 for(const row of [display.offer,display.pricedOffer,display.raw,display.initialPublic]){assert.equal(row.totalRub,null);assert.equal(row.calculationSnapshot,undefined);assert.equal((row as any).preparedGreenCalculation,undefined);assert.equal((row as any).preparedGeorgiaCalculation,undefined);assert.equal(f.guard(row),undefined,'presentation copies never receive source authority');}
 assert.equal(JSON.stringify(f.offer),original);assert(f.guard(f.offer));f.guard(f.offer)!();
 const explicit=await editorialCalculationOffer(f.offer);assert.equal(explicit.offer?.sourcePrice,60000);assert.equal(explicit.offer?.bodyType,'pickup');assert.equal(explicit.sourceResetPending,false);
 assert.equal(savedCalculationContext(explicit.offer!)?.editorialBodyType,'pickup');
 await saveCatalogEditorial(f.offer,input(saved.version,{status:'hidden'}),{id:'fixture',displayName:'Fixture'},'Original');
 assert.equal((await resolveOfferDisplay(f.offer)).preparedEditorial?.hidden,true);assert.equal((await editorialCalculationOffer(f.offer)).offer,null);
 assert.equal(f.network(),0);assert(f.reads.every(key=>key===editorialKey));assert.equal(JSON.stringify(f.offer),original);
});

test('fresh view ignores a warm process cache, requires exact full identity and never grants a serialized row source authority',async t=>{
 const f=await fixture(t,'europe');
 const first=await saveCatalogEditorial(f.offer,input(null,{title:'First'}),{id:'fixture',displayName:'Fixture'},'Original');
 assert.equal((await readCatalogEditorial()).entries[f.offer.id].version,first.version);
 const second={...first,title:'Second',version:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'};
 f.records.set(editorialKey,{value:{revision:second.version,entries:{[f.offer.id]:second}},etag:'other-worker'});
 assert.equal((await readCatalogEditorial()).entries[f.offer.id].title,'First','the other worker did not clear this worker cache');
 assert.equal((await readPreparedEditorialDetail(f.offer))?.entry?.title,'Second');
 for(const field of ['id','market','sourceId','sourceOfferId']){
  f.records.set(editorialKey,{value:{revision:'foreign',entries:{[f.offer.id]:{...second,[field]:'foreign'}}},etag:'foreign'});
  const view=await readPreparedEditorialDetail(f.offer);assert.equal(view?.changed,false);assert.strictEqual(view?.offer,f.offer);
 }
 assert.equal(await readPreparedEditorialDetail({...f.offer}),null,'markers and copied bytes are not a reader proof');
});

test('reset of an already baked seller/body override stays unknown and cannot issue a quote as supplier-original',async t=>{
 const f=await fixture(t,'europe',true);
 await saveCatalogEditorial(f.offer,input(null,{sellerPrice:null,specifications:{}}),{id:'fixture',displayName:'Fixture'},'Original');
 const view=await readPreparedEditorialDetail(f.offer);assert(view);assert.equal(view.sourceResetPending,true);assert.equal(view.quoteInvalidated,true);
 assert.equal(view.offer.sourcePrice,0);assert.equal(view.offer.bodyType,undefined);assert.equal(view.offer.totalRub,null);
 assert.equal((await editorialCalculationOffer(f.offer)).sourceResetPending,true);assert.equal(f.offer.sourcePrice,60000);assert.equal(f.offer.bodyType,'pickup');
});

for(const market of ['china','korea','uae','europe','green','georgia'])test(`${market} body override invalidates an older saved quote, retaining draft/CAS; a fresh matching quote replays`,()=>{
 const base=savedFixtureOffer(market),record=recordFor(base),changed={...base,bodyType:'pickup',editorialSpecifications:{bodyType:'pickup'}};
 const old=preparedSavedCalculation(changed,record as any,'Москва')!;assert.equal(old.calculation,null);assert.equal(old.version,record.version);assert.equal(old.draft.powerHp,record.draft.powerHp);
 const fresh=preparedSavedCalculation(changed,recordFor(changed) as any,'Москва');assert(fresh?.calculation);
 const removed=preparedSavedCalculation(base,recordFor(changed) as any,'Москва')!;assert.equal(removed.calculation,null);assert.equal(removed.version,record.version);assert.equal(removed.draft.powerHp,record.draft.powerHp);
 assert.deepEqual(savedCalculationContext({...base,color:'Синий'}),record.quoteContext,'a cosmetic edit does not change the quote context');
});

test('real editorial save → leaf/metadata/modal reload → calculate/save uses one fresh snapshot despite warm old cache',async t=>{
 const f=await createPreparedSavedFixture();t.after(()=>f.cleanup());
 const firstResponse=await f.post(savedFixtureDraft,null);assert.equal(firstResponse.status,200);const first=await firstResponse.json();
 const editResponse=await f.editorialPost({title:'Yaris Cross проверен',photos:null,status:'visible',reason:'fixture',specifications:{bodyType:'sedan',drive:'awd',transmission:'cvt',color:'Синий'},sellerPrice:{amount:24000,currency:'EUR'},version:null});
 assert.equal(editResponse.status,200);const edit=(await editResponse.json()).entry;
 await f.api.readCatalogEditorial();
 const second={...edit,sellerPrice:{amount:26000,currency:'USD'},version:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'};
 await f.storage.writeJson(editorialKey,{revision:second.version,entries:{[f.state.offer.id]:second}});
 assert.equal((await f.api.readCatalogEditorial()).entries[f.state.offer.id].version,edit.version);
 const before=f.state.pricingCalls,page=await f.render('Москва');
 assert.equal(page.editorialEditor.initial.version,second.version);assert.equal(page.content.props['data-offer-share-name'],second.title);
 assert.equal(page.editor.savedCalculation.version,first.version);assert.equal(page.editor.savedCalculation.calculation,null);assert.equal(page.editor.calculationUnavailable,true);
 assert.equal(page.content.props['data-offer-price-rub'],undefined);assert(!String(page.metadata.title).includes(' ₽'));assert.equal(f.state.pricingCalls,before);
 assert.equal((await f.editorialPost({...second,version:edit.version})).status,409);
 const calculation=await f.calculatePost(savedFixtureDraft);assert.equal(calculation.status,200);assert.deepEqual(f.state.pricingInputs.at(-1),{sourcePrice:26000,sourceCurrency:'USD',bodyType:'sedan'});
 const savedResponse=await f.post(savedFixtureDraft,first.version);assert.equal(savedResponse.status,200);const saved=await savedResponse.json();
 assert.deepEqual(f.state.pricingInputs.at(-1),{sourcePrice:26000,sourceCurrency:'USD',bodyType:'sedan'});
 const reloaded=await f.render('Москва');assert.equal(reloaded.editor.savedCalculation.version,saved.version);assert(reloaded.editor.savedCalculation.calculation);assert.equal(reloaded.editor.calculationUnavailable,false);
 const raw=await f.storage.readJson(savedFixtureKey(f.state.offer.id),null);assert.equal(raw.quoteContext.editorialBodyType,'sedan');assert.equal(raw.quoteContext.sourcePrice,26000);
});

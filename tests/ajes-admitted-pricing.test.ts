import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {createRequire,stripTypeScriptTypes} from 'node:module';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),catalog=root+'/apps/web/lib/catalog';
const require=createRequire(root+'/package.json');
import {build} from 'esbuild';
import * as annual from '../apps/web/lib/encyclopedia/calculation-index';
import * as editorial from '../apps/web/lib/catalog/editorial';
import {applyAjesLotAdmission} from '../apps/web/lib/catalog/ajes-admission';
import {safePublicPricing} from '../apps/web/lib/catalog/safe-public-pricing';
import * as display from '../apps/web/lib/catalog/display-identity';
import * as query from '../apps/web/lib/catalog/ajes-query';
import {normalizeJapanCatalogParams} from '../apps/web/lib/catalog/catalog-filter-query';
import * as power from '../apps/web/lib/catalog/japan-source-power';
import * as errors from '../apps/web/lib/catalog/ajes-error-response';
import * as paging from '../apps/web/lib/catalog/ajes-filtered-page';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {japanPreviewParameters} from '../apps/web/lib/catalog/japan-preview-parameters';
import {publicOffer} from '../apps/web/lib/catalog/storage';
import {createAjesCountPricingContext} from '../apps/web/lib/catalog/ajes-count-pricing-context';
import {evaluateAjesCensusGroup,readAjesCensusCount} from '../apps/web/lib/catalog/ajes-census';
const sharedPath=catalog+'/live-business-pricing.ts',sharedSource=readFileSync(sharedPath,'utf8');
const observedAt='2026-11-30T01:35:00Z';
// The offers, shared trim and partial pool below are synthetic. Public factory
// values reuse the reviewed 2026-10-22 Audi A1/A3 batches; they are not evidence
// about any particular production source row or the production annual pool.
const a1Source={type:'manufacturer',checkedAt:'2026-10-22',
 url:'https://uploads.audi-mediacenter.com/system/production/car_motorizations/1077/file_en/4b8898b93889763e4c02f654521bf2bc28b62b92/eTD-Audi-A1-Sportback-25-TFSI-S_tronic-70kW_250605.pdf'};
const a3Source={type:'manufacturer',checkedAt:'2026-10-22',
 url:'https://emea-dam.audi.com/adobe/assets/urn%3Aaaid%3Aaem%3A3504617f-72c6-42cf-970c-fb4d2f2b598d/original/as/preisliste_a3-sportback_a3-limousine_s3-sportback_s3-limousine_a3-sportback-g-tron_a3-sportback-tfsi-e.pdf'};
const factory={modelId:'synthetic-a1',make:'Audi',model:'A1',year:2025,trim:'25 TFSI S tronic',variantId:'synthetic-a1-factory',
 fixtureBatchId:'reviewed-audi-a1-2025',source:a1Source,
 patch:{fuel:'petrol',powertrainKind:'ice',engineCc:999,powerHp:95,powerKw:70,icePowerKw:70,drive:'fwd',transmission:'automatic',grossVehicleWeightKg:1675},
 confirmedFields:['fuel','powertrainKind','engineCc','powerHp','powerKw','icePowerKw','drive','transmission','grossVehicleWeightKg']};
const entries=[factory,...[{fuel:'petrol',powerHp:150},{fuel:'diesel',powerHp:116}].map((patch,i)=>({
 modelId:'synthetic-a3',make:'Audi',model:'A3',year:2022,trim:'synthetic-variant-'+i,variantId:'synthetic-a3-'+i,
 fixtureBatchId:'reviewed-audi-a3-2022',source:a3Source,patch,confirmedFields:['fuel','powerHp']}))];
function compiled(entries,overrides={}){
 const record={id:factory.modelId,make:factory.make,model:factory.model,revision:'synthetic-regression',...overrides,
  variants:entries.map(e=>({id:e.variantId,year:e.year,trim:e.trim,status:'review',...e.patch,
   researchEvidence:{batchId:e.fixtureBatchId,checkedIdentity:{make:e.make,model:e.model,year:e.year,trim:e.trim},fields:e.confirmedFields,values:e.patch,source:e.source}}))};
 const models={[annual.modelKey(record.make,record.model)]:annual.compileModelFacts(record)};
 return {version:1,digest:annual.checksum(models),manifestDigest:'synthetic-regression',createdAt:observedAt,models};
}
const index=compiled([factory]);
const partial=[
 entries.find(e=>e.model==='A3'&&e.year===2022&&e.patch.fuel==='petrol'&&e.patch.powerHp===150),
 entries.find(e=>e.model==='A3'&&e.year===2022&&e.patch.fuel==='diesel'&&e.patch.powerHp===116),
].map((entry,i)=>({...entry,variantId:'synthetic-'+i,trim:'REPLAY SHARED 1',confirmedFields:['fuel','powerHp'],patch:{fuel:entry.patch.fuel,powerHp:entry.patch.powerHp}}));
const partialIndex=compiled(partial,{model:'A3'});
const wire=(id,patch={})=>({ID:id,MARKA_NAME:'AUDI',MODEL_NAME:factory.model.toUpperCase(),YEAR:factory.year,GRADE:factory.trim,
 STATUS:'Sold',FINISH:100000,AUCTION_TYPE:2,PW:'150',TIME:'P',ENG_V:999,KPP:'AT',PRIV:'FF',AUCTION_DATE:'2026-11-29',...patch});
const emptyEditorial=()=>({revision:'constant',entries:{}});
const cases={
 stable:{raw:[wire('stable')],index,editorial:emptyEditorial()},
 drive:{raw:[wire('drive',{PRIV:'AWD'})],index,editorial:{revision:'constant',entries:{'ajes-stats-drive':{
  id:'ajes-stats-drive',market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:'drive',status:'visible',specifications:{drive:'fwd'}}}}},
 ownerDefault:{raw:[wire('owner-default',{MODEL_NAME:'A3',YEAR:2022,GRADE:'REPLAY SHARED 1',TIME:'',ENG_V:2000,PRIV:'',KPP:''})],index:partialIndex,editorial:emptyEditorial()},
 duplicates:{raw:[wire('duplicate',{PW:'110',ENG_V:0,GRADE:'SOURCE GRADE'}),wire('duplicate',{PW:'150',ENG_V:0,GRADE:'SOURCE GRADE'})],index:null,editorial:emptyEditorial()},
};
const initialRate=lot=>({currency:'JPY',cbrRate:100,nominal:100,effectiveRate:1,rateDate:'2026-11-30',rateSource:'cbr',sourcePrice:lot.finalPriceJpy,sourcePriceRub:lot.finalPriceJpy});
function admitted(fixture){return fixture.raw.map(row=>query.ajesLot(row,'stats',false)).map(lot=>safePublicPricing(applyAjesLotAdmission(lot,initialRate(lot),observedAt,{calculationIndex:fixture.index,editorial:fixture.editorial})));}
const tuple=offer=>JSON.stringify([power.japanLocalPowerHp(offer)??null,power.japanSupplierPower(offer)?.hp??null,power.japanUnknownPower(offer)]);
const state:any={};
(globalThis as any).__admittedPricingFixture={state,annual,editorial,display};
// Only configuration, FX and preview I/O use controlled adapters. Admission,
// annual matching, safety, display resolution, price functions and the catalogue
// guard are real runtime code. No network or private storage is consulted.
const mocks:Record<string,string>={
 [catalog+'/rates.ts']:`const {state}=globalThis.__admittedPricingFixture;export const activeCatalogFxBatch=()=>state.fx;export const catalogPricingNow=()=>Date.parse('2026-11-30T01:36:00Z');export const convertToRub=async(price,currency)=>{state.calls.push('fx');return {currency,cbrRate:150,nominal:100,effectiveRate:1.5,rateDate:'2026-11-30',rateSource:'cbr',sourcePrice:price,sourcePriceRub:price*1.5};};`,
 [catalog+'/editorial.ts']:`const {state,editorial}=globalThis.__admittedPricingFixture;export const readCatalogEditorial=async()=>{state.calls.push('editorial');return state.editorial;};export const applyCatalogEditorial=editorial.applyCatalogEditorial;`,
 [root+'/apps/web/lib/encyclopedia/calculation-index.ts']:`const {state,annual}=globalThis.__admittedPricingFixture;export const applyEncyclopediaCalculation=offer=>{state.calls.push('annual');return annual.applyEncyclopediaCalculation(offer,state.index);};export const hasEncyclopediaCalculationEvidence=annual.hasEncyclopediaCalculationEvidence;`,
 [root+'/apps/web/lib/effective-market-settings.ts']:`const {state}=globalThis.__admittedPricingFixture;export const getEffectiveMarketsWithDefaults=async()=>{state.calls.push('settings');return state.markets;};export const getEffectiveMarketVersion=async market=>state.markets.find(row=>row.id===market)?.effectiveVersion;`,
 [catalog+'/display-identity.ts']:`const {state,display}=globalThis.__admittedPricingFixture;export const applyEncyclopediaDisplayIdentity=display.applyEncyclopediaDisplayIdentity;export const applyEncyclopediaDisplayIdentityBatch=async rows=>{state.calls.push('display');return display.applyEncyclopediaDisplayIdentityBatch(rows);};`,
 [catalog+'/saved-calculation-previews.ts']:`const {state}=globalThis.__admittedPricingFixture;export const attachSavedCalculationPreviews=async rows=>{state.calls.push('saved');if(state.savedFailure)throw Error('synthetic saved failure');return rows.map(o=>({...o,savedCalculationPreview:{syntheticFixture:true}}));};`,
 [catalog+'/seller-delivered-preview.ts']:`const {state}=globalThis.__admittedPricingFixture;export const attachSellerDeliveredPreviews=async(rows,markets)=>{state.calls.push('seller');state.marketSnapshots.push(markets);return rows;};`,
 [catalog+'/japan-delivered-preview.ts']:`const {state}=globalThis.__admittedPricingFixture;export const attachJapanDeliveredPreviews=async(rows,config)=>{state.calls.push('japan');state.japanConfigs.push(config);return rows.map(o=>({...o,japanDeliveredPreview:{syntheticFixture:true}}));};`,
 [catalog+'/management-previews.ts']:`const {state}=globalThis.__admittedPricingFixture;export const attachManagementPreviews=async(rows,markets)=>{state.calls.push('management');state.marketSnapshots.push(markets);return state.mutatePower?rows.map(o=>({...o,powerHp:111})):rows;};`,
};
let applyAjesAdmittedPriceBatch:any,applyAjesAdmittedPricingBatch:any,sharedPricing:any;
test.before(async()=>{
const built=await build({stdin:{contents:`export * from 'admitted-entry';export {applyActiveBusinessPricingBatch as sharedPricing} from './live-business-pricing';`,resolveDir:catalog,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false,
 plugins:[{name:'admitted-pricing-fixture',setup(b){
  b.onResolve({filter:/.*/},args=>{
   if(args.path==='admitted-entry')return {path:'admitted-entry',namespace:'admitted'};
   if(args.path.startsWith('node:'))return {path:args.path,external:true};
   if(!args.path.startsWith('.'))return {path:args.path,external:true};
   const absolute=path.resolve(args.resolveDir,args.path)+(/\.[cm]?[jt]sx?$/.test(args.path)?'':'.ts');
   if(absolute===sharedPath)return {path:absolute,namespace:'shared'};
   if(mocks[absolute])return {path:absolute,namespace:'fixture-boundary'};
   return {path:absolute,external:true};
  });
  b.onLoad({filter:/.*/,namespace:'admitted'},async()=>({contents:await fs.readFile(catalog+'/ajes-admitted-pricing.ts','utf8'),loader:'ts',resolveDir:catalog}));
  b.onLoad({filter:/.*/,namespace:'shared'},()=>({contents:sharedSource,loader:'ts',resolveDir:catalog}));
  b.onLoad({filter:/.*/,namespace:'fixture-boundary'},args=>({contents:mocks[args.path],loader:'ts',resolveDir:path.dirname(args.path)}));
 }}]});
const module={exports:{} as any};
new Function('require','module','exports',built.outputFiles[0].text)(require,module,module.exports);
({applyAjesAdmittedPriceBatch,applyAjesAdmittedPricingBatch,sharedPricing}=module.exports);
});
function reset(fixture=cases.stable){Object.assign(state,{calls:[],marketSnapshots:[],japanConfigs:[],markets:[{id:'japan',effectiveVersion:{id:'synthetic-market'}}],editorial:fixture.editorial,index:fixture.index,fx:undefined,savedFailure:false,mutatePower:false});}
const pageSource=readFileSync(catalog+'/ajes-catalog.ts','utf8');
const start=pageSource.indexOf('export async function readAjesCatalogPage('),end=pageSource.indexOf('/** Add once to totals',start);
const pageBody=stripTypeScriptTypes(pageSource.slice(start,end).replace(/^export /,''),{mode:'transform'});
async function nativePage(fixture,price,params={}){
 let diagnostic;
 const snapshot={editorial:fixture.editorial,calculationIndex:fixture.index};
 const bindings={normalizeJapanCatalogParams,...errors,...query,...paging,...power,assertAjesJapanMarket:market=>assert.equal(market,'japan'),ajesResultFilter,parseCatalogSort:()=>[],
  readAjesPublicEvidenceSnapshot:async()=>snapshot,captureAjesCountPricingContext:()=>assert.fail('no budget in ordinary fixture'),
  process:{env:{AVTOCENA_RELEASE_SHA:'a'.repeat(40)}},
  resolvedCatalogQuery:async key=>({query:query.ajesCatalogQuery(JSON.parse(key)),modelDirectoryUnavailable:false,makeDirectoryUnavailable:false}),
  readAjesSourceSelection:async query=>({query,selectionIncomplete:false,sourceScopeComplete:true}),ajesSourceScopeSupportsExactCount:q=>!q.drive,
  readAjesCountSummary:()=>assert.fail('count disabled'),
  readAjesPublic:async q=>({page:q.page||1,pageSize:24,received:fixture.raw.length,items:admitted(fixture),observedAt,partial:false,stale:false}),
  safePublicPricing,hasEncyclopediaCalculationEvidence:annual.hasEncyclopediaCalculationEvidence,japanPreviewParameters,
  applyAjesAdmittedPricingBatch:price,withCatalogEditorialSnapshot:editorial.withCatalogEditorialSnapshot,publicOffer};
 const readPage=new Function(...Object.keys(bindings),pageBody+'\nreturn readAjesCatalogPage;')(...Object.values(bindings));
 try{return {status:200,page:await readPage({market:'japan',make:'Audi',city:'Новокузнецк',powerTo:'160',page:'1',pageSize:'24',...params},undefined,{includeCount:false,onFailure:value=>{diagnostic=value;}})};}
 catch(error){return {status:errors.ajesErrorResponse(error,diagnostic).status,diagnostic};}
}
test('stable admitted record retains existing FX, editorial, display and preview order',async()=>{
 const input=admitted(cases.stable),before=JSON.stringify(input);reset();
 const old=await sharedPricing(input),oldCalls=[...state.calls];reset();
 const current=await applyAjesAdmittedPricingBatch(input);
 assert.deepEqual(current,old);assert.equal(JSON.stringify(input),before);
 assert.deepEqual(state.calls,oldCalls.filter(stage=>stage!=='annual'));
 assert.equal(state.calls.filter(stage=>stage==='settings').length,1);
 assert(state.marketSnapshots.every(value=>value===state.markets));
 assert(state.japanConfigs.every(value=>value===state.markets[0].effectiveVersion));
 assert.equal(current[0].sellerPriceRub,150000);
});
test('resolved drive membership excludes other and unknown drives before expensive pricing',async()=>{
 const factoryAwd={...factory,variantId:'synthetic-awd',patch:{...factory.patch,drive:'awd'}};
 const fixture={raw:[wire('wanted',{PRIV:'FF'}),wire('opposite',{PRIV:'AWD'}),wire('unknown',{MODEL_NAME:'UNKNOWN MODEL',PRIV:''})],
  index:compiled([factory,factoryAwd]),editorial:emptyEditorial()};
 const inputs:string[][]=[];
 const result=await nativePage(fixture,async rows=>{inputs.push(rows.map(row=>row.id));return rows;},{drive:'fwd',powerTo:undefined});
 assert.equal(result.status,200);
 assert.deepEqual(result.page.items.map(row=>row.id),['ajes-stats-wanted']);
 assert.deepEqual(inputs,[['ajes-stats-wanted']]);
 assert.equal(result.page.total,null,'a candidate source query cannot certify an exact drive count');
});
for(const name of ['drive','ownerDefault'])test(`native power guard: ${name} rejects shared reentry and preserves admitted power`,async()=>{
 const fixture=cases[name],input=admitted(fixture),before=JSON.stringify(input);reset(fixture);
 const old=await sharedPricing(input);assert.notEqual(tuple(old[0]),tuple(input[0]));reset(fixture);
 const current=await applyAjesAdmittedPricingBatch(input);assert.equal(tuple(current[0]),tuple(input[0]));assert.equal(JSON.stringify(input),before);
 reset(fixture);const original=await nativePage(fixture,sharedPricing);assert.equal(original.status,409);assert.equal(original.diagnostic.stage,'admission_conversion');
 reset(fixture);const accepted=await nativePage(fixture,applyAjesAdmittedPricingBatch);assert.equal(accepted.status,200);
});
test('admitted pricing preserves the existing guard for subsequent power mutation and duplicate ID ambiguity',async()=>{
 reset();state.mutatePower=true;const changed=await nativePage(cases.stable,applyAjesAdmittedPricingBatch);
 assert.equal(changed.status,409);assert.equal(changed.diagnostic.stage,'admission_conversion');
 reset(cases.duplicates);const duplicate=await nativePage(cases.duplicates,applyAjesAdmittedPricingBatch);
 assert.equal(duplicate.status,409);assert.equal(duplicate.diagnostic.stage,'admission_conversion');
});
test('invalid or mixed batches and active FX reject before any settings, rate or preview I/O',async()=>{
 const valid=admitted(cases.stable)[0];
 const invalid=[{...valid,market:'china'},{...valid,sourceId:'public_projection'},{...valid,sourceOfferId:'other'},
  {...valid,cardProjectionVersion:3},{...valid,catalogPricingMode:undefined},{...valid,operational:undefined},
  {...valid,operational:{...valid.operational,raw:undefined}},{...valid,operational:{...valid.operational,publicJapanSoldIdentityVerified:false}},
  {...valid,status:'active'}];
 for(const value of invalid){reset();await assert.rejects(applyAjesAdmittedPricingBatch([valid,value]),/ajes_admitted_pricing_identity/);assert.deepEqual(state.calls,[]);}
 reset();state.fx={receipt:{market:'japan'}};await assert.rejects(applyAjesAdmittedPricingBatch([valid]),/ajes_admitted_pricing_fx_scope/);assert.deepEqual(state.calls,[]);
});
test('manual price and saved-preview failure preserve existing seller behavior',async()=>{
 const fixture=structuredClone(cases.stable),id='ajes-stats-stable';
 fixture.editorial.entries[id]={id,market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:'stable',status:'visible',sellerPrice:{amount:200000,currency:'USD'}};
 const input=admitted(fixture);reset(fixture);state.savedFailure=true;const old=await sharedPricing(input);
 reset(fixture);state.savedFailure=true;const current=await applyAjesAdmittedPricingBatch(input);
 assert.deepEqual(current,old);assert.equal(current[0].sourceCurrency,'USD');assert.equal(current[0].sellerPriceRub,300000);
 assert.equal(current[0].operational.raw.finalPriceJpy,100000);assert.equal(current[0].savedCalculationPreview,undefined);
});
test('admitted price-only stage runs under the unchanged count-input fence with an explicit market snapshot',async()=>{
 const fixture=cases.ownerDefault,rows=admitted(fixture);reset(fixture);
 const inputs={runtimeSha:'a'.repeat(40),day:'2026-11-30',editorial:fixture.editorial,
  calculationDigest:fixture.index.digest,configuration:state.markets[0].effectiveVersion,rates:[['JPY',1.5]],knowledge:{version:1,revision:'constant',models:{}},previews:{version:1,entries:{}}};
 const context=await createAjesCountPricingContext({editorial:fixture.editorial,calculationIndex:fixture.index},{read:async()=>structuredClone(inputs),
  price:offers=>applyAjesAdmittedPriceBatch(offers,[{id:'japan',effectiveVersion:inputs.configuration}])});
 const out=await context.run(()=>context.price(rows));assert.equal(tuple(out[0]),tuple(rows[0]));
 assert(!state.calls.includes('settings'));assert(!state.calls.includes('annual'));assert(!state.calls.includes('display'));
 await assert.rejects(context.price(rows),/ajes_count_price_outside_context/);
 await assert.rejects(context.run(async()=>{inputs.rates=[['JPY',2]];return 1;}),/ajes_count_context_changed/);
});
test('native census representatives remain unavailable for price filters and zero count never calls pricing',async()=>{
 const fixture=cases.stable,params={market:'japan',make:'Audi',powerTo:'160',budgetTo:'2000000',city:'Новокузнецк'};
 const snapshot={editorial:fixture.editorial,calculationIndex:fixture.index};
 const group={values:Object.fromEntries(query.AJES_CENSUS_FIELDS.map(field=>[field,fixture.raw[0][field]??null])),total:1,validIds:1,validFinishes:1};
 const calls={rate:0,price:0,source:0};reset(fixture);
 const price=async offers=>{calls.price++;return applyAjesAdmittedPriceBatch(offers,state.markets);};
 await assert.rejects(evaluateAjesCensusGroup(group,{params,snapshot,observedAt,price,
  rate:async amount=>{calls.rate++;return initialRate({finalPriceJpy:amount});}}),/census_price_count_unavailable/);
 assert.deepEqual(calls,{rate:0,price:0,source:0});
 const inputs={runtimeSha:'a'.repeat(40),day:'2026-11-30',editorial:fixture.editorial,
  calculationDigest:fixture.index.digest,configuration:state.markets[0].effectiveVersion,rates:[['JPY',1.5]],knowledge:{version:1,revision:'constant',models:{}},previews:{version:1,entries:{}}};
 const pricing=await createAjesCountPricingContext(snapshot,{read:async()=>structuredClone(inputs),price});
 const options={params,query:query.ajesCatalogQuery(params),fields:[],snapshot,evidenceEpoch:'e'.repeat(64),pricing,
  sourceCount:{total:1,observedAt},assertCurrent:async()=>{},now:()=>Date.parse(observedAt)+1000,
  read:async()=>{calls.source++;throw Error('no source walk');},rate:async amount=>{calls.rate++;return initialRate({finalPriceJpy:amount});}};
 await assert.rejects(readAjesCensusCount(options),/census_source_snapshot_unavailable/);
 const zero=await readAjesCensusCount({...options,sourceCount:{total:0,observedAt}});
 assert.equal(zero.total,0);assert.equal(zero.countProof.pages,0);
 assert.deepEqual(calls,{rate:0,price:0,source:0});assert.deepEqual(state.calls,[]);
});
test.after(()=>{delete (globalThis as any).__admittedPricingFixture;});

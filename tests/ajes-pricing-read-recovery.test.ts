import './helpers/server-only-hook.mjs';
import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {createRequire, stripTypeScriptTypes} from 'node:module';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import * as data from '../apps/web/lib/data';
import * as business from '../apps/web/lib/business-settings';
import * as logistics from '../apps/web/lib/catalog/market-logistics';
import * as errors from '../apps/web/lib/catalog/ajes-error-response';
import * as query from '../apps/web/lib/catalog/ajes-query';
import {normalizeJapanCatalogParams} from '../apps/web/lib/catalog/catalog-filter-query';
import * as paging from '../apps/web/lib/catalog/ajes-filtered-page';
import * as power from '../apps/web/lib/catalog/japan-source-power';
import {applyAjesLotAdmission} from '../apps/web/lib/catalog/ajes-admission';
import {safePublicPricing} from '../apps/web/lib/catalog/safe-public-pricing';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {japanPreviewParameters} from '../apps/web/lib/catalog/japan-preview-parameters';
import {hasEncyclopediaCalculationEvidence} from '../apps/web/lib/encyclopedia/calculation-evidence';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const catalog=path.join(root,'apps/web/lib/catalog');
const require=createRequire(path.join(root,'package.json'));
const marketsKey='markets/markets.json',editorialKey='catalog-editorial/current.json';
const now='2026-11-30T01:36:00.000Z';
const state:any={};
(globalThis as any).__pricingReadRecovery={state,data,business,logistics};
const timeout=(key:string,method='GET',reason='response_timeout')=>
 new Error('object_storage_'+method+'_unreachable:object_storage_'+reason+':path='+key+':bytes=0');
const emptyEditorial=()=>({revision:'unchanged',entries:{}});
const rates={currency:'JPY',cbrRate:150,nominal:100,effectiveRate:1.5,rateDate:'2026-11-30',rateSource:'cbr'};
const marketSettings=()=>[{id:'japan',name:'Япония',versions:[{id:'reviewed-japan',status:'active',active:true,
 effectiveFrom:'2026-01-01T00:00:00.000Z',version:1,currency:'JPY',
 securityDepositRub:100000,topAvtoCommissionRub:50000,logisticsRub:90000,brokerRub:10000,
 svhRub:10000,laboratoryRub:10000,sbktsRub:10000,eptsRub:10000,rfDeliveryRub:20000,otherFixedExpensesRub:0}]}];
const sourceRow={ID:'read-recovery',MARKA_NAME:'AUDI',MODEL_NAME:'A1',YEAR:2025,GRADE:'25 TFSI',
 STATUS:'Sold',FINISH:100000,AUCTION_TYPE:2,PW:'150',TIME:'P',ENG_V:999,KPP:'AT',PRIV:'FF',AUCTION_DATE:'2026-11-29'};
const offer=()=>safePublicPricing(applyAjesLotAdmission(query.ajesLot(sourceRow,'stats',false),
 {...rates,sourcePrice:100000,sourcePriceRub:150000},now,{calculationIndex:null,editorial:emptyEditorial()}));

// Bundle the real admitted pipeline, cached settings getter, editorial getter,
// cache and price functions. Only storage, currency and optional preview I/O
// are controlled; retry/caching logic is never copied into the fixture.
const real=new Set([
 catalog+'/ajes-admitted-pricing.ts',catalog+'/ajes-critical-read.ts',catalog+'/editorial.ts',
 catalog+'/detail-read-cache.ts',catalog+'/live-business-pricing.ts',
 root+'/apps/web/lib/effective-market-settings.ts',
]);
const mocks:Record<string,string>={
 [root+'/apps/web/lib/data.ts']:"const {data}=globalThis.__pricingReadRecovery;export const readDataJson=data.readDataJson;export const mutateDataJson=data.mutateDataJson;",
 [root+'/apps/web/lib/business-settings.ts']:"const {business}=globalThis.__pricingReadRecovery;export const getMarketsSettings=business.getMarketsSettings;export const selectActiveMarketVersion=business.selectActiveMarketVersion;",
 [catalog+'/market-logistics.ts']:"const {state,logistics}=globalThis.__pricingReadRecovery;export const applyMarketLogisticsUsdRate=logistics.applyMarketLogisticsUsdRate;export const withCurrentMarketLogisticsUsd=logistics.withCurrentMarketLogisticsUsd;export const currentUsdLogisticsRate=async()=>{state.logisticsCalls++;return {currency:'USD',effectiveRate:90,rateDate:'2026-11-30',rateSource:'cbr'};};",
 [catalog+'/rates.ts']:"const {state}=globalThis.__pricingReadRecovery;export const activeCatalogFxBatch=()=>undefined;export const catalogPricingNow=()=>Date.parse('2026-11-30T01:36:00.000Z');export const convertToRub=async(price,currency)=>{state.currencyCalls++;return {currency,cbrRate:150,nominal:100,effectiveRate:1.5,rateDate:'2026-11-30',rateSource:'cbr',sourcePrice:price,sourcePriceRub:price*1.5};};",
 [catalog+'/display-identity.ts']:"const {state}=globalThis.__pricingReadRecovery;export const applyEncyclopediaDisplayIdentity=async row=>row;export const applyEncyclopediaDisplayIdentityBatch=async rows=>{state.stages.push('display');return rows;};",
 [catalog+'/saved-calculation-previews.ts']:"const {state}=globalThis.__pricingReadRecovery;export const attachSavedCalculationPreviews=async rows=>{state.stages.push('saved');return rows;};",
 [catalog+'/seller-delivered-preview.ts']:"const {state}=globalThis.__pricingReadRecovery;export const attachSellerDeliveredPreviews=async(rows,markets)=>{state.stages.push('seller');state.snapshots.push(markets);return rows;};",
 [catalog+'/japan-delivered-preview.ts']:"const {state}=globalThis.__pricingReadRecovery;export const attachJapanDeliveredPreviews=async(rows,configuration)=>{state.stages.push('japan');state.japanConfigs.push(configuration);return rows;};",
 [catalog+'/management-previews.ts']:"const {state}=globalThis.__pricingReadRecovery;export const attachManagementPreviews=async(rows,markets)=>{state.stages.push('management');state.snapshots.push(markets);return rows;};",
};
let pricing:any;
test.before(async()=>{
 const entry="export * from './ajes-admitted-pricing';export {invalidateEffectiveMarketsCache} from '../effective-market-settings';export {resetCatalogEditorialCache} from './editorial';";
 const built=await build({stdin:{contents:entry,resolveDir:catalog,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false,
  plugins:[{name:'pricing-storage-boundaries',setup(builder){
   builder.onResolve({filter:/.*/},args=>{
    if(!args.path.startsWith('.'))return {path:args.path,external:true};
    const absolute=path.resolve(args.resolveDir,args.path)+(/\.[cm]?[jt]sx?$/.test(args.path)?'':'.ts');
    if(real.has(absolute))return {path:absolute,namespace:'real-pricing'};
    if(mocks[absolute])return {path:absolute,namespace:'pricing-adapter'};
    return {path:absolute,external:true};
   });
   builder.onLoad({filter:/.*/,namespace:'real-pricing'},async args=>({contents:await fs.readFile(args.path,'utf8'),loader:'ts',resolveDir:path.dirname(args.path)}));
   builder.onLoad({filter:/.*/,namespace:'pricing-adapter'},args=>({contents:mocks[args.path],loader:'ts',resolveDir:path.dirname(args.path)}));
  }}]});
 const module={exports:{} as any};
 new Function('require','module','exports',built.outputFiles[0].text)(require,module,module.exports);
 pricing=module.exports;
});

function fixture(t:TestContext){
 const storage=data.getJsonStorage();
 const reset=()=>{
  pricing.invalidateEffectiveMarketsCache();pricing.resetCatalogEditorialCache();
  Object.assign(state,{reads:[],stages:[],snapshots:[],japanConfigs:[],currencyCalls:0,logisticsCalls:0,
   markets:marketSettings(),editorial:emptyEditorial(),sourceCalls:0,snapshotCalls:0});
 };
 reset();
 const hooks={read:async(key:string):Promise<any>=>{
  if(key===marketsKey)return {found:true,etag:'markets-v1',value:state.markets};
  if(key===editorialKey)return {found:true,etag:'editorial-v1',value:state.editorial};
  assert.fail('unexpected storage read: '+key);
 }};
 t.mock.method(storage,'readJsonWithMeta',async(key:string)=>{state.reads.push(key);return hooks.read(key);});
 t.mock.method(storage,'writeJson',async()=>assert.fail('pricing recovery must never write'));
 t.after(()=>{pricing.invalidateEffectiveMarketsCache();pricing.resetCatalogEditorialCache();});
 return {hooks,reset,reads:(key:string)=>state.reads.filter((value:string)=>value===key).length};
}
const snapshotSharing=()=>{
 assert.equal(state.snapshots.length,2);
 assert.equal(state.snapshots[0],state.snapshots[1],'seller and management receive the same market snapshot');
 assert.equal(state.japanConfigs[0],state.snapshots[0].find((row:any)=>row.id==='japan').effectiveVersion);
};

for(const key of [marketsKey,editorialKey])for(const method of ['GET','HEAD'])for(const reason of ['response_timeout','read_deadline']){
 test('pricing '+key+' recovers one completed '+method+' '+reason+' with the same output',async t=>{
  const f=fixture(t),input=[offer()],before=JSON.stringify(input);
  const baseline=await pricing.applyAjesAdmittedPricingBatch(input);
  const baselineStages=[...state.stages],baselineCurrency=state.currencyCalls,baselineLogistics=state.logisticsCalls;
  f.reset();const read=f.hooks.read;let attempts=0;
  f.hooks.read=async current=>{if(current===key&&++attempts===1)throw timeout(key,method,reason);return read(current);};
  const recovered=await pricing.applyAjesAdmittedPricingBatch(input);
  assert.equal(attempts,2,'the rejected cached promise is cleared before a fresh storage operation');
  assert.equal(f.reads(key),2);assert.equal(f.reads(key===marketsKey?editorialKey:marketsKey),1);
  assert.deepEqual(recovered,baseline);assert.equal(JSON.stringify(input),before);
  assert.deepEqual(state.stages,baselineStages);assert.equal(state.currencyCalls,baselineCurrency);
  assert.equal(state.logisticsCalls,baselineLogistics);snapshotSharing();
 });
}

for(const key of [marketsKey,editorialKey]){
 test('pricing '+key+' stops after two failed read callbacks and preserves the final error',async t=>{
  const f=fixture(t),read=f.hooks.read,first=timeout(key),last=timeout(key,'HEAD','read_deadline');let attempts=0;
  f.hooks.read=async current=>{if(current===key)throw ++attempts===1?first:last;return read(current);};
  await assert.rejects(pricing.applyAjesAdmittedPricingBatch([offer()]),(error:unknown)=>error===last);
  assert.equal(attempts,2);assert.equal(f.reads(key),2);assert.deepEqual(state.stages,[]);assert.equal(state.currencyCalls,0);
  const diagnostic=errors.createAjesPipelineFailureDiagnostic('pricing',last);
  assert.deepEqual(errors.ajesErrorResponse(last,diagnostic),{status:503,body:{ok:false,error:'japan_search_unavailable',
   reason:'operation_failed',pipelineFailureDiagnostic:{version:1,kind:'japan-pipeline-failure-v1',stage:'pricing',category:'object_storage_read_timeout'}}});
 });
 for(const kind of ['403','malformed'] as const)test('pricing '+key+' does not retry '+kind,async t=>{
  const f=fixture(t),read=f.hooks.read;
  const failure=kind==='403'?new Error('object_storage_GET_403:AccessDenied:fixture'):new SyntaxError('Malformed stored JSON');
  f.hooks.read=async current=>{if(current===key)throw failure;return read(current);};
  await assert.rejects(pricing.applyAjesAdmittedPricingBatch([offer()]),(error:unknown)=>error===failure);
  assert.equal(f.reads(key),1);assert.deepEqual(state.stages,[]);assert.equal(state.currencyCalls,0);
 });
}

test('price-only pricing recovers its own settings read but never retries a supplied rejected snapshot',async t=>{
 const f=fixture(t),read=f.hooks.read;let attempts=0;
 f.hooks.read=async key=>{if(key===marketsKey&&++attempts===1)throw timeout(key);return read(key);};
 const result=await pricing.applyAjesAdmittedPriceBatch([offer()]);
 assert.equal(attempts,2);assert.equal(result[0].sellerPriceRub,150000);
 f.reset();f.hooks.read=read;
 const rejected=timeout(marketsKey);
 await assert.rejects(pricing.applyAjesAdmittedPriceBatch([offer()],Promise.reject(rejected)),(error:unknown)=>error===rejected);
 assert.equal(f.reads(marketsKey),0,'caller snapshot ownership is not replaced by another settings read');
 assert.equal(f.reads(editorialKey),1);
});

const pageSource=readFileSync(path.join(catalog,'ajes-catalog.ts'),'utf8');
const start=pageSource.indexOf('export async function readAjesCatalogPage(');
const end=pageSource.indexOf('/** Add once to totals',start);
const pageBody=stripTypeScriptTypes(pageSource.slice(start,end).replace(/^export /,''),{mode:'transform'});
async function nativePage(changedEpoch=false){
 let diagnostic:any,failure:unknown;
 const original={editorial:emptyEditorial(),calculationIndex:null};
 const bindings={normalizeJapanCatalogParams,...errors,...query,...paging,...power,ajesResultFilter,hasEncyclopediaCalculationEvidence,japanPreviewParameters,
  assertAjesJapanMarket:(market:string)=>assert.equal(market,'japan'),parseCatalogSort:()=>[],
  readAjesPublicEvidenceSnapshot:async()=>{state.snapshotCalls++;return changedEpoch&&state.snapshotCalls>=3
   ?{...original,editorial:{...original.editorial,revision:'changed'}}:original;},
  captureAjesCountPricingContext:()=>assert.fail('no price filter'),
  process:{env:{AVTOCENA_RELEASE_SHA:'a'.repeat(40)}},
  resolvedCatalogQuery:async(key:string)=>({query:query.ajesCatalogQuery(JSON.parse(key)),modelDirectoryUnavailable:false,makeDirectoryUnavailable:false}),
  readAjesSourceSelection:async(value:any)=>({query:value,selectionIncomplete:false,sourceScopeComplete:true}),
  ajesSourceScopeSupportsExactCount:()=>true,readAjesCountSummary:()=>assert.fail('no additional COUNT'),
  readAjesPublic:async(q:any)=>{state.sourceCalls++;return {page:q.page||1,pageSize:24,received:1,items:[offer()],observedAt:now,partial:false,stale:false};},
  safePublicPricing,applyAjesAdmittedPricingBatch:pricing.applyAjesAdmittedPricingBatch,
  withCatalogEditorialSnapshot:async(_snapshot:unknown,work:()=>Promise<unknown>)=>work(),publicOffer:(row:any)=>row};
 const readPage=new Function(...Object.keys(bindings),pageBody+'\nreturn readAjesCatalogPage;')(...Object.values(bindings));
 try{return {status:200,body:await readPage({market:'japan',powerTo:'160',page:'1',pageSize:'24',city:'Новокузнецк'},
  undefined,{includeCount:false,onFailure:(value:unknown)=>{diagnostic=value;}})};}
 catch(error){failure=error;return {...errors.ajesErrorResponse(error,diagnostic),failure};}
}
for(const key of [marketsKey,editorialKey]){
 test('real power page '+key+' recovery keeps source-read count and the evidence guard',async t=>{
  const f=fixture(t),read=f.hooks.read;
  const baseline=await nativePage(),baselineReads=state.sourceCalls;
  assert.equal(baseline.status,200);assert.ok(baselineReads>0);
  f.reset();let attempts=0;
  f.hooks.read=async current=>{if(current===key&&++attempts===1)throw timeout(key);return read(current);};
  const recovered=await nativePage();
  assert.equal(recovered.status,200);assert.deepEqual(recovered.body,baseline.body);
  assert.equal(state.sourceCalls,baselineReads,'storage recovery cannot replay source work');
  assert.equal(f.reads(key),2);
  f.reset();attempts=0;
  const changed=await nativePage(true);
  assert.equal(changed.status,409);assert.equal(changed.body.error,'japan_cursor_refresh_required');
  assert.equal(changed.body.pipelineFailureDiagnostic.stage,'evidence_check');
  assert.equal(state.sourceCalls,1,'changed epoch still stops before another source page');
  assert.equal(f.reads(key),2);
 });
 test('real power page '+key+' persistent timeout returns pricing 503 without replaying source',async t=>{
  const f=fixture(t),read=f.hooks.read,first=timeout(key),last=timeout(key,'HEAD','read_deadline');let attempts=0;
  f.hooks.read=async current=>{if(current===key)throw ++attempts===1?first:last;return read(current);};
  const result=await nativePage();
  assert.equal(result.status,503);assert.equal(result.failure,last);assert.equal(state.sourceCalls,1);
  assert.equal(f.reads(key),2);assert.equal(result.body.pipelineFailureDiagnostic.stage,'pricing');
  assert.equal(result.body.pipelineFailureDiagnostic.category,'object_storage_read_timeout');
 });
}

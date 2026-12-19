import {trackJapanProjection} from '../apps/web/lib/catalog/japan-projection-ready';
import {ajesRequestedCountQueryHash} from '../apps/web/lib/catalog/ajes-census';
import './helpers/server-only-hook.mjs';
import test,{type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {createRequire,stripTypeScriptTypes} from 'node:module';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import * as data from '../apps/web/lib/data';
import * as business from '../apps/web/lib/business-settings';
import * as logistics from '../apps/web/lib/catalog/market-logistics';
import * as errors from '../apps/web/lib/catalog/ajes-error-response';
import * as query from '../apps/web/lib/catalog/ajes-query';
import * as paging from '../apps/web/lib/catalog/ajes-filtered-page';
import * as power from '../apps/web/lib/catalog/japan-source-power';
import {normalizeJapanCatalogParams} from '../apps/web/lib/catalog/catalog-filter-query';
import {applyAjesLotAdmission} from '../apps/web/lib/catalog/ajes-admission';
import {safePublicPricing} from '../apps/web/lib/catalog/safe-public-pricing';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {japanPreviewParameters} from '../apps/web/lib/catalog/japan-preview-parameters';
import {hasEncyclopediaCalculationEvidence} from '../apps/web/lib/encyclopedia/calculation-evidence';
import {AjesUnavailable,createAjesClient} from '../apps/web/lib/catalog/ajes-client';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),catalog=path.join(root,'apps/web/lib/catalog');
const require=createRequire(path.join(root,'package.json'));
const fixedRuntimeSha='5750359b0f5b04584f96d239fce4158cd2a4a863';
const after=readFileSync(path.join(catalog,'ajes-catalog.ts'),'utf8');
const at='2026-12-09T14:00:00.000Z',marketsKey='markets/markets.json',editorialKey='catalog-editorial/current.json';
const editorial={revision:'visible-pricing-fixed-fixture',entries:{}};
const snapshot={editorial,calculationIndex:null};
const rates={currency:'JPY',cbrRate:150,nominal:100,effectiveRate:1.5,rateDate:'2026-12-09',rateSource:'cbr'};
const state:any={};
(globalThis as any).__visiblePricing={state,data,business,logistics};

// Actual admitted pricing/settings/editorial implementation. Only storage,
// currency and optional preview I/O are controlled as in pricing-read-recovery.
// No source/client request, quota mutation or private data can leave this test.
const real=new Set([catalog+'/ajes-admitted-pricing.ts',catalog+'/ajes-critical-read.ts',catalog+'/editorial.ts',
 catalog+'/detail-read-cache.ts',catalog+'/live-business-pricing.ts',root+'/apps/web/lib/effective-market-settings.ts']);
const mocks:Record<string,string>={
 [root+'/apps/web/lib/data.ts']:"const {data}=globalThis.__visiblePricing;export const readDataJson=data.readDataJson;export const mutateDataJson=data.mutateDataJson;",
 [root+'/apps/web/lib/business-settings.ts']:"const {business}=globalThis.__visiblePricing;export const getMarketsSettings=business.getMarketsSettings;export const selectActiveMarketVersion=business.selectActiveMarketVersion;",
 [catalog+'/market-logistics.ts']:"const {logistics}=globalThis.__visiblePricing;export const applyMarketLogisticsUsdRate=logistics.applyMarketLogisticsUsdRate;export const withCurrentMarketLogisticsUsd=logistics.withCurrentMarketLogisticsUsd;export const currentUsdLogisticsRate=async()=>({currency:'USD',effectiveRate:90,rateDate:'2026-12-09',rateSource:'cbr'});",
 [catalog+'/rates.ts']:"export const activeCatalogFxBatch=()=>undefined;export const catalogPricingNow=()=>Date.parse('2026-12-09T14:00:00.000Z');export const convertToRub=async(price,currency)=>({currency,cbrRate:150,nominal:100,effectiveRate:1.5,rateDate:'2026-12-09',rateSource:'cbr',sourcePrice:price,sourcePriceRub:price*1.5});",
 [catalog+'/display-identity.ts']:"export const applyEncyclopediaDisplayIdentity=async row=>row;export const applyEncyclopediaDisplayIdentityBatch=async rows=>rows;",
 [catalog+'/saved-calculation-previews.ts']:"export const attachSavedCalculationPreviews=async rows=>rows;",
 [catalog+'/seller-delivered-preview.ts']:"export const attachSellerDeliveredPreviews=async rows=>rows;",
 [catalog+'/japan-delivered-preview.ts']:"export const attachJapanDeliveredPreviews=async rows=>rows;",
 [catalog+'/management-previews.ts']:"export const attachManagementPreviews=async rows=>rows;",
};
let pricing:any;
test.before(async()=>{
 const built=await build({stdin:{contents:"export * from './ajes-admitted-pricing';export {invalidateEffectiveMarketsCache} from '../effective-market-settings';export {resetCatalogEditorialCache} from './editorial';",resolveDir:catalog,loader:'ts'},
  bundle:true,platform:'node',format:'cjs',write:false,plugins:[{name:'visible-pricing-boundaries',setup(builder){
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
 const module={exports:{} as any};new Function('require','module','exports',built.outputFiles[0].text)(require,module,module.exports);pricing=module.exports;
});

function fixture(t:TestContext){
 t.mock.timers.enable({apis:['Date'],now:new Date(at)});
 const reset=()=>{
  pricing.invalidateEffectiveMarketsCache();pricing.resetCatalogEditorialCache();
  Object.assign(state,{sourcePages:[],pricingBatches:[],storageReads:[],changedEpoch:false,changeEpochAfterPricing:false,failPage:0,failPricing:null,changeDrive:false,customSourceRows:undefined});
 };
 reset();
 const storage=data.getJsonStorage();
 t.mock.method(storage,'readJsonWithMeta',async(key:string)=>{
  state.storageReads.push(key);
  if(key===editorialKey)return {found:true,etag:'editorial-fixed',value:editorial};
  if(key===marketsKey)return {found:true,etag:'markets-fixed',value:[{id:'japan',name:'Япония',versions:[{id:'reviewed-japan',status:'active',active:true,
   effectiveFrom:'2026-01-01T00:00:00.000Z',version:1,currency:'JPY',securityDepositRub:100000,topAvtoCommissionRub:50000,
   logisticsRub:90000,brokerRub:10000,svhRub:10000,laboratoryRub:10000,sbktsRub:10000,eptsRub:10000,rfDeliveryRub:20000,otherFixedExpensesRub:0}]}]};
  assert.fail('unexpected storage read: '+key);
 });
 t.mock.method(storage,'writeJson',async()=>assert.fail('visible pricing cannot write storage'));
 t.after(()=>{pricing.invalidateEffectiveMarketsCache();pricing.resetCatalogEditorialCache();});
 return {reset};
}

const awdByPage=[10,20,17,10];
function sourceRows(page:number){
 return Array.from({length:48},(_,i)=>({ID:'visible-'+page+'-'+i,MARKA_NAME:'HONDA',MODEL_NAME:'CR-V',YEAR:2022,KUZOV:'RE4',GRADE:'X',
  STATUS:'Sold',FINISH:2_000_000+1000*page+10*i,AUCTION_TYPE:2,PW:'150',TIME:'P',ENG_V:2000,KPP:'AT',PRIV:i<(awdByPage[page-1]??0)?'4WD':'FF'}));
}
function nativePage(source:string,readSource?:(q:query.AjesQuery)=>Promise<any>){
 const start=source.indexOf('export async function readAjesCatalogPage('),end=source.indexOf('/** Add once to totals',start);
 assert.ok(start>=0&&end>start);
 const body=stripTypeScriptTypes(source.slice(start,end).replace(/^export /,''),{mode:'transform'});
 const bindings={trackJapanProjection,ajesRequestedCountQueryHash,normalizeJapanCatalogParams,...errors,...query,...paging,...power,ajesResultFilter,hasEncyclopediaCalculationEvidence,japanPreviewParameters,
  restoreJapanAwdSummary:async()=>{},getJapanAwdSummary:()=>null,scheduleJapanAwdSummary:()=>{},headers:async()=>new Map(),
  assertAjesJapanMarket:(market:string)=>assert.equal(market,'japan'),parseCatalogSort:()=>[],
  readAjesPublicEvidenceSnapshot:async()=>state.changedEpoch?{...snapshot,editorial:{...editorial,revision:'changed'}}:snapshot,
  captureAjesCountPricingContext:()=>assert.fail('broad AWD has no price filter'),process:{env:{AVTOCENA_RELEASE_SHA:fixedRuntimeSha}},
  resolvedCatalogQuery:async(key:string)=>({query:query.ajesCatalogQuery(JSON.parse(key)),modelDirectoryUnavailable:false,makeDirectoryUnavailable:false}),
  readAjesSourceSelection:async(value:any)=>({query:value,selectionIncomplete:false,sourceScopeComplete:true}),
  ajesSourceScopeSupportsExactCount:()=>true,readAjesCountSummary:()=>assert.fail('append must not request COUNT'),
  readAjesPublic:async(q:any)=>{
   if(readSource)return readSource(q);
   const page=q.page||1;state.sourcePages.push(page);assert.equal(q.pageSize,48);
   if(page===state.failPage)throw new AjesUnavailable('request_timeout');
   const rawRows=state.customSourceRows?state.customSourceRows(page):sourceRows(page);
   const items=rawRows.map((raw:ReturnType<typeof sourceRows>[number])=>applyAjesLotAdmission(query.ajesLot(raw,'stats',false)!,
    {...rates,sourcePrice:raw.FINISH,sourcePriceRub:raw.FINISH*1.5} as any,at,snapshot)).filter(Boolean);
   return {page,pageSize:48,received:rawRows.length,items,observedAt:at,partial:false,stale:false};
  },
  safePublicPricing,applyAjesAdmittedPricingBatch:async(items:any[])=>{
   state.pricingBatches.push(items.map(row=>row.id));
   if(state.failPricing)throw state.failPricing;
   const result=await pricing.applyAjesAdmittedPricingBatch(items);
   if(state.changeDrive)return result.map((row:any)=>({...row,drive:'fwd'}));
   if(state.changeEpochAfterPricing)state.changedEpoch=true;
   return result;
  },withCatalogEditorialSnapshot:async(_snapshot:unknown,work:()=>Promise<unknown>)=>work(),publicOffer:(row:any)=>row};
 return new Function(...Object.keys(bindings),body+'\nreturn readAjesCatalogPage;')(...Object.values(bindings));
}
const params={market:'japan',drive:'awd',city:'Новокузнецк',page:'1',pageSize:'24'};
const options={includeCount:false};

test('landing and drive share one requested raw window; no prefetch, skipped tail or price work for hidden rows',async t=>{
 fixture(t);
 const requests:string[]=[],receipts:any[]=[];
 let enabled=true,reservations=0;
 const client=createAjesClient({password:()=> 'fixture',assertEnabled:async()=>{if(!enabled)throw Error('disabled');},
  reserve:async()=>{reservations++;},fetcher:async input=>{
   const sql=new URL(String(input)).searchParams.get('sql')!;
   const [,offset,width]=/ limit (\d+),(\d+)$/.exec(sql)!;
   requests.push(offset+','+width);
   return Response.json([...sourceRows(1),...sourceRows(2),...sourceRows(3)].slice(Number(offset),Number(offset)+Number(width)));
  }});
 const candidate=nativePage(after,async q=>{
  const page=await client.read(q,'127.0.0.1');
  receipts.push(page.sourceReceipt);
  return {...page,items:page.items.map((lot:any)=>applyAjesLotAdmission(lot,
   {...rates,sourcePrice:lot.finalPriceJpy,sourcePriceRub:lot.finalPriceJpy*1.5} as any,page.observedAt,snapshot)).filter(Boolean)};
 });
 const landing={market:'japan',city:params.city},shared={...options,shareDriveWindow:true};
 const first=await candidate(landing,undefined,shared);
 assert.equal(first.pageSize,24);assert.equal(first.hasMore,true);assert.match(first.nextCursor,/^j4\.1\.24\.2\./);
 assert.deepEqual(first.items.map((v:any)=>v.id),ids(1,0,24));
 assert.deepEqual(state.pricingBatches,[ids(1,0,24)]);
 assert.deepEqual(requests,['0,48'],'the cold landing page uses a single LIST');
 const selected=await candidate(params,undefined,options);
 assert.deepEqual(selected.items.map((v:any)=>v.id),firstIds);
 assert.equal(selected.nextCursor,firstCursor);
 assert.deepEqual(requests,['0,48','48,48'],'the first source response was reused on the AWD click');
 assert.equal(receipts[1].queryHash,receipts[0].queryHash);assert.equal(receipts[1].supplierAttempted,false);
 assert.equal(receipts[1].observedAt,receipts[0].observedAt);
 const link={...landing,page:'2',after:first.nextCursor};
 const second=await candidate({...link,marketPage:'1'},undefined,options);
 assert.deepEqual(second.items.map((v:any)=>v.id),ids(1,24,24));
 assert.deepEqual(state.pricingBatches,[ids(1,0,24),firstIds,ids(1,24,24)]);
 assert.match(second.nextCursor,/^j4\.2\.0\.3\./);
 const third=await candidate({...landing,page:'3',after:second.nextCursor},undefined,shared);
 assert.deepEqual(third.items.map((v:any)=>v.id),ids(2,0,24));
 assert.deepEqual(requests,['0,48','48,48']);assert.equal(reservations,requests.length);
 const before=receipts.length;
 for(const patch of [{city:'Омск'},{drive:'awd'},{sort:'totalRub'},{yearFrom:'2015'},{page:'3'},{after:first.nextCursor.replace('j4.','j1.')}])
  await assert.rejects(candidate({...link,...patch},undefined,shared),query.AjesCursorRefreshRequired);
 assert.equal(receipts.length,before,'mismatched layout, page, city or filter must fail before LIST');
 enabled=false;
 await assert.rejects(candidate(params,undefined,options),/disabled/);
 enabled=true;
 const previous=await candidate(landing,undefined,options);
 assert.match(previous.nextCursor,/^j1\.2\.0\.2\./);
 for(const cursor of [undefined,'2.0',previous.nextCursor]){
  const direct=await candidate({...landing,page:'2',after:cursor},undefined,shared);
  assert.deepEqual(direct.items.map((v:any)=>v.id),ids(1,24,24));
  assert.equal(receipts.at(-1).pageSize,24);
 }
 assert.deepEqual(requests,['0,48','48,48','0,24','24,24']);
 t.mock.timers.tick(30*60*1000);
 await candidate(params,undefined,options);
 assert.deepEqual(requests.slice(4),['0,48','48,48'],'reusing a response did not extend original TTL');
 assert.equal(reservations,requests.length);
});

// Fixed source rows have ten AWD matches on batch 1, twenty on batch 2,
// seventeen on batch 3 and ten on batch 4. Expected values are fixture data;
// this test needs neither a historical Git object nor a repository/env path.
const ids=(page:number,start:number,count:number)=>Array.from({length:count},(_,i)=>'ajes-stats-visible-'+page+'-'+(start+i));
const firstIds=[...ids(1,0,10),...ids(2,0,14)],appendIds=[...ids(2,14,6),...ids(3,0,17),...ids(4,0,1)];
const firstPrices=[3001500,3001515,3001530,3001545,3001560,3001575,3001590,3001605,3001620,3001635,3003000,3003015,3003030,3003045,3003060,3003075,3003090,3003105,3003120,3003135,3003150,3003165,3003180,3003195];
const appendPrices=[3003210,3003225,3003240,3003255,3003270,3003285,3004500,3004515,3004530,3004545,3004560,3004575,3004590,3004605,3004620,3004635,3004650,3004665,3004680,3004695,3004710,3004725,3004740,3006000];
// The rejected source-wide truck ordering had its own query fingerprint. It
// cannot be replayed after ordinary pages return to the accepted supplier
// order, even though this fixture keeps positions and membership unchanged.
test('the rejected Japan truck-tail cursor cannot silently enter the accepted source ordering',async t=>{
 fixture(t);
 const candidate=nativePage(after);
 await assert.rejects(candidate({...params,page:'2',marketPage:'1',after:'j1.2.14.2.2f668d5312a2c7da2b75c921ef541d6275481e1a7c17e0005cd824165c12e1c4.2325c95cb5e70b5dafb9cab964457cfebf600ccf090ef4944f0a8460db31013e'},undefined,options),query.AjesCursorRefreshRequired);
 assert.deepEqual(state.pricingBatches,[]);
});
const firstCursor="j1.2.14.2.cb1c84f30aebc52ee517fdf09f5f7a1b21bcdb50f91277c81eedbb2af910402d.2325c95cb5e70b5dafb9cab964457cfebf600ccf090ef4944f0a8460db31013e";
const appendCursor="j1.4.1.3.cb1c84f30aebc52ee517fdf09f5f7a1b21bcdb50f91277c81eedbb2af910402d.de5c35ea56a3d3e57dce14561aa015cd88413d09c833d56f6e52f594bfe39800";

test('real pipeline prices only the emitted24 once and preserves fixed prices, IDs, cursor and consumed prefix/tail',async t=>{
 const f=fixture(t),candidate=nativePage(after);
 const first=await candidate(params,undefined,options);
 assert.deepEqual(first.items.map((row:any)=>row.id),firstIds);
 assert.deepEqual(first.items.map((row:any)=>row.sellerPriceRub),firstPrices);
 assert.equal(first.nextCursor,firstCursor);assert.equal(first.reads,2);
 assert.equal(first.total,null);assert.equal(first.countSummary,null);
 assert.equal(first.partial,false);assert.equal(first.interrupted,false);assert.equal(first.hasMore,true);
 assert.deepEqual(state.sourcePages,[1,2]);assert.deepEqual(state.pricingBatches,[firstIds]);
 f.reset();
 const append=await candidate({...params,page:'2',after:first.nextCursor,marketPage:'1'},undefined,options);
 assert.deepEqual(append.items.map((row:any)=>row.id),appendIds);
 assert.deepEqual(append.items.map((row:any)=>row.sellerPriceRub),appendPrices);
 assert.equal(append.nextCursor,appendCursor);assert.equal(append.reads,3);
 assert.equal(append.total,null);assert.equal(append.countSummary,null);
 assert.equal(append.partial,false);assert.equal(append.interrupted,false);assert.equal(append.hasMore,true);
 assert.deepEqual(state.sourcePages,[2,3,4]);assert.deepEqual(state.pricingBatches,[appendIds]);
 assert.equal(append.items.length,24);assert.equal(new Set([...firstIds,...appendIds]).size,48);
 assert.ok(!state.pricingBatches[0].includes('ajes-stats-visible-2-0'),'already consumed prefix is not repriced');
 assert.ok(!state.pricingBatches[0].includes('ajes-stats-visible-4-1'),'unconsumed tail is not priced ahead of its page');
 for(const row of [...first.items,...append.items])assert.equal(row.sellerPriceRub,Math.round(row.sourcePrice*1.5));
 assert.ok(state.storageReads.every((key:string)=>[marketsKey,editorialKey].includes(key)));
});

test('later source refusal keeps usable partial cards and the exact retry cursor',async t=>{
 fixture(t);state.failPage=2;
 const current=await nativePage(after)(params,undefined,options);
 assert.deepEqual(current.items.map((row:any)=>row.id),ids(1,0,10));
 assert.deepEqual(current.items.map((row:any)=>row.sellerPriceRub),firstPrices.slice(0,10));
 assert.equal(current.interrupted,true);assert.equal(current.partial,true);assert.equal(current.hasMore,true);
 assert.equal(current.total,null);assert.equal(current.countSummary,null);assert.equal(current.reads,1);
 assert.equal(current.nextCursor,"j1.2.0.2.cb1c84f30aebc52ee517fdf09f5f7a1b21bcdb50f91277c81eedbb2af910402d.-");assert.deepEqual(state.sourcePages,[1,2]);
 assert.deepEqual(state.pricingBatches,[ids(1,0,10)]);
});

test('deferred pricing keeps membership and post-pricing evidence guards and reports pricing failure',async t=>{
 const f=fixture(t),candidate=nativePage(after);
 state.changeDrive=true;await assert.rejects(candidate(params,undefined,options),query.AjesCursorRefreshRequired);
 f.reset();state.changeEpochAfterPricing=true;
 await assert.rejects(candidate(params,undefined,options),query.AjesCursorRefreshRequired);
 f.reset();state.changeEpochAfterPricing=false;
 const failure=new Error('object_storage_GET_unreachable:object_storage_response_timeout:path=markets/markets.json:bytes=0');
 state.failPricing=failure;let diagnostic:any;
 await assert.rejects(candidate(params,undefined,{...options,onFailure:(value:any)=>{diagnostic=value;}}),(error:unknown)=>error===failure);
 assert.equal(diagnostic.stage,'pricing');assert.equal(errors.ajesErrorResponse(failure,diagnostic).status,503);
});

test('the real sanctions pipeline fills successive pages before pricing and binds the checkbox to its cursor',async t=>{
 fixture(t);
 const base=sourceRows(1),source=Array.from({length:135},(_,i)=>({...base[i%base.length],ID:'sanctions-'+i,PRIV:'4WD',ENG_V:i%3===0?1500:2000}));
 state.customSourceRows=(page:number)=>source.slice((page-1)*48,page*48);
 const expected=source.filter(row=>row.ENG_V===1500).map(row=>'ajes-stats-'+row.ID);
 const candidate=nativePage(after),selected={...params,hideSanctioned:'1'};
 const first=await candidate(selected,undefined,options);
 assert.deepEqual(first.items.map((row:any)=>row.id),expected.slice(0,24));
 assert.equal(first.items.length,24);assert.equal(first.hasMore,true);
 assert.deepEqual(state.sourcePages,[1,2]);assert.deepEqual(state.pricingBatches,[expected.slice(0,24)]);
 const readsBefore=state.sourcePages.length;
 await assert.rejects(candidate({...params,page:'2',after:first.nextCursor},undefined,options),query.AjesInputError);
 assert.equal(state.sourcePages.length,readsBefore,'a cursor from another checkbox state is refused before LIST');
 const second=await candidate({...selected,page:'2',after:first.nextCursor},undefined,options);
 assert.deepEqual(second.items.map((row:any)=>row.id),expected.slice(24));
 assert.equal(second.items.length,21);assert.equal(second.hasMore,false);
 assert.deepEqual(state.sourcePages,[1,2,2,3]);
 assert.deepEqual(state.pricingBatches,[expected.slice(0,24),expected.slice(24)]);
 assert.equal(new Set([...first.items,...second.items].map((row:any)=>row.id)).size,45);
 assert.ok([...first.items,...second.items].every((row:any)=>row.engineCc===1500));
 assert.equal(first.total,null);assert.equal(second.total,null,'page exhaustion cannot impersonate an exact global count');
});

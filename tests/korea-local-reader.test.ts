import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {koreaFixture,koreaRow,writeKoreaFixtureGeneration,acceptKoreaFixture,calculationVersion,observedAt} from './helpers/korea-local-reader-fixture.mjs';
import {initializeLocalKoreaReader,searchLocalKorea,readLocalKoreaOffer,localKoreaCounts,localKoreaFacets,
  localKoreaPublicRates,koreaLocalOfferGuard,resetLocalKoreaReaderForTests,withPinnedKoreaGeneration,
  resolvePreparedKoreaReportContext,withKoreaOfferSnapshot} from '../apps/web/lib/catalog/korea-local-reader';
import {searchOffers,countCatalogOffers,readCatalogModelNames,publicOffer,readCatalogFacets,resetCatalogReadCachesForTests} from '../apps/web/lib/catalog/storage';
import {readCatalogMarketPage} from '../apps/web/lib/catalog/market-page';
import {priceCardForCity} from '../apps/web/lib/catalog/card-city-delivery';
import {offerCardPath} from '../apps/web/lib/catalog/offer-url';
import {applyActiveBusinessPricing,applyActiveBusinessPricingBatch,applyActiveBusinessPriceBatch} from '../apps/web/lib/catalog/live-business-pricing';
import {getJsonStorage} from '../apps/web/lib/data';
import {selectSavedKoreaRecommendations,loadPreparedKoreaRecommendations} from '../apps/web/lib/catalog/korea-saved-recommendations';
import {createPaidKoreaReportReader} from '../apps/web/app/api/catalog/korea-report/paid-report-reader';

async function setup(t:any,options:any={}) {
  const f=await koreaFixture(t,options),keys=['CATALOG_KOREA_LOCAL_ROOT','AVTOCENA_CALCULATION_VERSION'];
  const original=keys.map(key=>process.env[key]);
  await resetLocalKoreaReaderForTests();
  process.env.CATALOG_KOREA_LOCAL_ROOT=f.root;
  // Accepted China/global health remains a different version. Korea quotes bind
  // their own immutable manifest and must not be rejected or repriced by it.
  process.env.AVTOCENA_CALCULATION_VERSION='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90';
  t.after(async()=>{await resetLocalKoreaReaderForTests();keys.forEach((key,i)=>{
    if(original[i]===undefined)delete process.env[key];else process.env[key]=original[i];
  });});
  let mutable=0,network=0;
  t.mock.method(getJsonStorage(),'readJson',async()=>{mutable++;throw Error('mutable_storage_forbidden');});
  t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('provider_and_fx_forbidden');});
  return {...f,reads:()=>({mutable,network})};
}

async function pageApi() {
  const require=createRequire(import.meta.url);
  require('react').cache=(fn:any)=>fn;require('next/cache').unstable_cache=(fn:any)=>fn;
  return {...await import('../apps/web/lib/catalog/offer-display-data'),...await import('../apps/web/lib/catalog/offer-page-data')};
}

test('native Korea pages, year/power filters, facets and search metadata use one saved generation',async t=>{
  const offers=Array.from({length:61},(_,i)=>koreaRow(String(42196900+i),{
    year:2015+i%12,color:i%2?'white':'black',powerHp:i%2?150:180,utilizationPowerKw:(i%2?150:180)/1.35962,
    ...(i%3===0?{make:'Kia',model:'K5'}:{}),
  }));
  const f=await setup(t,{offers});
  const pages=await Promise.all([1,2,3,4].map(page=>readCatalogMarketPage({market:'korea',page})));
  assert.deepEqual(pages.map(page=>page.items.length),[24,24,13,0]);
  assert.equal(new Set(pages.flatMap(page=>page.items.map(row=>row.id))).size,61);
  const power=await searchOffers({market:'korea',powerTo:160,pageSize:48});
  assert.equal(power.total,offers.filter(row=>row.powerHp<=160).length);
  assert.equal((await countCatalogOffers({market:'korea',powerTo:160})).total,power.total);
  assert.equal((await searchLocalKorea({market:'korea',yearFrom:2015,yearTo:2015}))!.total,6);
  assert.equal((await searchLocalKorea({market:'korea',yearTo:2014}))!.total,0);
  assert.equal((await searchLocalKorea({market:'korea',make:'Hyundai',model:'Аванте'}))!.total,40);
  assert.equal((await localKoreaCounts({make:'Kia'}))!.counts.Kia,21);
  assert.deepEqual(await readCatalogModelNames('Hyundai','korea'),[{make:'Hyundai',model:'Avante'}]);
  assert.equal((await localKoreaFacets())!.colors.length,2);
  assert.equal((await localKoreaPublicRates())!.rates.find(rate=>rate.currency==='KRW')!.effectiveRate,0.065);
  const all=(await searchLocalKorea({market:'korea',pageSize:48}))!;
  for(const row of all.items){
    assert.equal(row.sourceId,undefined);assert.equal(row.operational,undefined);
    assert.equal(row.vin,undefined);assert.equal(row.frameNumber,undefined);
    assert.equal(row.paidEncar,true);assert.match(row.sourceOfferId,/^\d+$/);
    assert(koreaLocalOfferGuard(row));assert.equal(row.preparedKoreaSelection.generationId,f.manifest.generationId);
  }
  await fs.mkdir(path.join(process.cwd(),'artifacts'),{recursive:true});
  const bundleDirectory=await fs.mkdtemp(path.join(process.cwd(),'artifacts/korea-api-test-'));
  t.after(()=>fs.rm(bundleDirectory,{recursive:true,force:true}));
  const outfile=path.join(bundleDirectory,'search.cjs');
  await pageApi();
  await build({entryPoints:['apps/web/app/(public)/api/catalog/search/route.ts'],outfile,
    platform:'node',format:'cjs',bundle:true,packages:'external',tsconfig:'apps/web/tsconfig.json',logLevel:'silent'});
  const {GET}=createRequire(import.meta.url)(outfile);
  const response=await GET(new Request('https://avtocena.com/api/catalog/search?market=korea&page=1&pageSize=1') as any);
  assert.equal(response.status,200);const body=await response.json();
  assert.equal(body.total,61);assert.equal(body.items.length,1);
  assert.equal(response.headers.get('x-avtocena-korea-generation'),body.preparedKorea.generationId);
  assert.equal(response.headers.get('x-avtocena-korea-manifest'),f.manifestSha256);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('saved city cards and detail keep their own calculation version and never fetch FX or reprice',async t=>{
  const source=koreaRow('42196907'),f=await setup(t,{offers:[source]});
  const state=(await initializeLocalKoreaReader())!,plain=(await readLocalKoreaOffer(source.id))!.offer!;
  const api=await pageApi();
  for(const city of ['Москва','Новокузнецк','Кемерово','Неизвестный город']){
    const card=(await searchLocalKorea({market:'korea',city}))!.items[0];
    const detail=(await readLocalKoreaOffer(source.id,city))!.offer!;
    assert.equal(card.totalRub,detail.totalRub);
    assert.equal(priceCardForCity(plain,city).offer.totalRub,detail.totalRub);
    assert.equal(priceCardForCity(card,'').offer.totalRub,plain.totalRub);
    assert.equal(detail.calculationSnapshot!.breakdown!.reduce((sum,line)=>sum+line.amountRub,0),detail.totalRub);
    assert.equal((await searchLocalKorea({market:'korea',city,budgetFrom:detail.totalRub!,budgetTo:detail.totalRub!}))!.total,1);
    const display=await api.resolveOfferDisplay(detail);
    assert.equal(display.visibleRub,detail.totalRub);
    assert.equal((display.raw.calculationSnapshot as any).calculationVersion,calculationVersion);
    assert.notEqual(calculationVersion,process.env.AVTOCENA_CALCULATION_VERSION);
    assert.equal(await applyActiveBusinessPricing(detail),detail);
    assert.equal((await applyActiveBusinessPricingBatch([detail]))[0],detail);
    assert.equal((await applyActiveBusinessPriceBatch([detail]))[0],detail);
    const dto=publicOffer(detail);assert(koreaLocalOfferGuard(dto));
    const href=new URL(offerCardPath(card),'https://avtocena.com');
    assert.equal(href.searchParams.get('market'),'korea');assert.equal(href.searchParams.get('city'),city);
    assert.equal(href.searchParams.get('preparedCut'),f.manifest.generationId);
    const page=await api.readOfferDetailForPage(source.id,true,{market:'korea',city,preparedCut:f.manifest.generationId});
    assert.equal(page.offer?.totalRub,detail.totalRub);assert.equal(page.prepared,true);
  }
  assert.equal(state.cityPriceDb.prepare('PRAGMA query_only').get()!.query_only,1);
  assert.throws(()=>state.cityPriceDb.exec('DELETE FROM city_prices'),/readonly/i);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('atomic accepted switch pins an active request and its cards while new requests read the successor',async t=>{
  const source=koreaRow('42196907'),f=await setup(t,{offers:[source]});
  const next=await writeKoreaFixtureGeneration(f.root,{run:'47000000002',offers:[koreaRow(source.sourceOfferId,{totalRub:3_000_000,publicVisibleRub:3_000_000})]});
  const old=(await readLocalKoreaOffer(source.id))!.offer!;
  await withPinnedKoreaGeneration(async()=>{
    const before=(await searchLocalKorea({market:'korea'}))!;
    await acceptKoreaFixture(f.root,next,f);
    const after=(await searchLocalKorea({market:'korea'}))!;
    assert.equal(before.generationId,f.manifest.generationId);assert.equal(after.generationId,before.generationId);
    assert.equal(after.items[0].totalRub,old.totalRub);koreaLocalOfferGuard(old)!();
  });
  const current=(await searchLocalKorea({market:'korea'}))!;
  assert.equal(current.generationId,next.manifest.generationId);assert.equal(current.items[0].totalRub,3_000_000);
  assert.equal((await readLocalKoreaOffer(source.id,undefined,f.manifest.generationId))!.offer!.totalRub,old.totalRub);
  await withKoreaOfferSnapshot(old,async()=>assert.equal((await searchLocalKorea({market:'korea'}))!.generationId,f.manifest.generationId));
  await acceptKoreaFixture(f.root,next,null);
  await assert.rejects(readLocalKoreaOffer(source.id,undefined,f.manifest.generationId),/cut_changed/);
  // A retained live card still owns its already-open immutable files; dropping
  // rollback prevents new readers but does not corrupt an in-flight response.
  koreaLocalOfferGuard(old)!();
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('configured Korea rejects missing publication, invalid years and changed immutable files',async t=>{
  const f=await setup(t);
  const offer=(await readLocalKoreaOffer(f.offers[0].id))!.offer!;
  await fs.rename(path.join(f.root,'accepted.json'),path.join(f.root,'accepted.saved.json'));
  await assert.rejects(searchOffers({market:'korea'}),/accepted_unavailable/);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
  await fs.rename(path.join(f.root,'accepted.saved.json'),path.join(f.root,'accepted.json'));
  await fs.chmod(path.join(f.directory,'details.sqlite'),0o600);
  assert.throws(koreaLocalOfferGuard(offer)!,/generation_changed/);
  await assert.rejects(readLocalKoreaOffer(f.offers[0].id),/generation_changed/);
  const bad=await writeKoreaFixtureGeneration(f.root,{run:'47000000003',offers:[koreaRow('42196908',{year:2014})]});
  await acceptKoreaFixture(f.root,bad);
  await assert.rejects(searchLocalKorea({market:'korea'}),/projection_admission/);
  await assert.rejects(readLocalKoreaOffer(bad.offers[0].id),/detail_identity/);
});

test('saved report SQLite binds exact offer, generation and observation while preserving payouts, zero and unknown',async t=>{
  const f=await setup(t,{depth:24}),offer=f.offers[0];
  let legacy=0;
  const forbidden=async()=>{legacy++;throw Error('legacy_report_forbidden');};
  const read=createPaidKoreaReportReader({readJson:forbidden,readOffer:forbidden,readGeneration:forbidden,
    readControls:async()=>({markets:{korea:{enabled:true}},sources:{encar_feed:{enabled:true}}}),
    resolveContext:resolvePreparedKoreaReportContext});
  const input={offerId:offer.id,lot:offer.sourceOfferId,kind:'history' as const};
  const report:any=await read(input);
  assert.equal(report.observedAt,observedAt);assert.equal(report.history.own_damage_count,0);
  assert.equal(report.history.own_damage_cost_won,0);assert.equal(report.history.other_damage_cost_won,5404724);
  assert.equal(report.history.flood_partial_loss_count,null);
  const inspection:any=await read({...input,kind:'inspection'});
  assert.equal(inspection.inspection.accident,false);assert.equal(inspection.inspection.simple_repair,true);
  assert.equal(inspection.diagnosis,null);
  const context=(await resolvePreparedKoreaReportContext(input))!;
  const next=await writeKoreaFixtureGeneration(f.root,{run:'47000000004',history:null});await acceptKoreaFixture(f.root,next,f);
  assert.equal(context.generationId,f.manifest.generationId);assert.equal(context.manifestSha256,f.manifestSha256);
  await context.assertCurrent();assert.equal((await context.readComplete() as any).sourceRunId,'47000000001');
  assert.equal((await read(input) as any).history,null);
  assert.equal((await read({...input,preparedCut:f.manifest.generationId} as any) as any).history.other_damage_cost_won,5404724);
  await acceptKoreaFixture(f.root,next,null);
  await assert.rejects(read({...input,preparedCut:f.manifest.generationId} as any),/cut_changed/);
  await assert.rejects(read({...input,lot:'42196908'}),/report_identity/);
  const state=(await initializeLocalKoreaReader())!,get=state.report.get.bind(state.report);
  t.mock.method(state.report,'get',(...args:any[])=>({...get(...args),sha256:'0'.repeat(64)}));
  await assert.rejects(read(input),/report_checksum/);
  assert.equal(legacy,0);assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Korea recommendations reuse saved city rows, retain successful neighbors and leave their dates and amounts intact',async t=>{
  const offers=Array.from({length:9},(_,i)=>koreaRow(String(42196900+i),i>=5?{make:'Kia',model:'K5'}:{}));
  const f=await setup(t,{offers}),city='Москва',current=(await readLocalKoreaOffer(offers[0].id,city))!.offer!;
  const neighbors=Array.from({length:4},(_,i)=>({...koreaRow(String(42197000+i)),id:'uae-'+i,market:'uae',sourceId:'dubicars_uae',
    deliveryCity:city,totalRub:4_000_000+i,publicVisibleRub:4_000_000+i,updatedAt:'2026-11-30T12:00:00.000Z'}));
  const before=structuredClone(neighbors),calls:any[]=[];
  const result=await selectSavedKoreaRecommendations(current,['china','uae'],{
    own:async query=>(await searchLocalKorea({market:'korea',...query,pageSize:48}))!,
    neighbor:async query=>{calls.push(query);if(query.market==='china')throw Error('saved_neighbor_unavailable');return {items:neighbors,total:4};},
  });
  assert.equal(result.partial,true);assert.equal(result.sameModel.length,4);
  assert.equal(result.crossMarketGroups.length,1);assert.equal(result.crossMarketGroups[0].market,'uae');
  assert.deepEqual(result.crossMarketGroups[0].items,before);assert.deepEqual(neighbors,before);
  for(const item of result.sameModel)assert.equal(item.totalRub,(await readLocalKoreaOffer(item.id,city))!.offer!.totalRub);
  assert.deepEqual(calls.map(row=>row.city),[city,city]);
  const ownOnly=await loadPreparedKoreaRecommendations(current,[]);
  assert.equal(ownOnly.partial,false);assert.equal(ownOnly.sameModel.length,4);assert.equal(ownOnly.marketTotal,9);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Korea startup rejection stays local and mixed directories preserve confirmed neighbors without obsolete Korea names',async t=>{
  const f=await setup(t),sample=(await searchLocalKorea({market:'korea'}))!.items[0];
  const foreign={...sample,id:'1'.repeat(24),market:'europe',year:2022,make:'Foreign',model:'Saved model',cardImageUrl:'https://example.invalid/photo.jpg'};
  const oldKorea={...sample,id:'2'.repeat(24),make:'Obsolete Korea',model:'Must not return',cardImageUrl:'https://example.invalid/photo.jpg'};
  const generationId='gen_foreign_fixture',storage=getJsonStorage();
  const values:Record<string,any>={
    'catalog/manifest.json':{version:2,generationId,updatedAt:foreign.updatedAt,markets:{europe:{count:1},korea:{count:1}}},
    'catalog-editorial/current.json':{revision:'foreign',entries:{}},
    'catalog/public/facets.json':{generationId,makes:['Foreign','Obsolete Korea'],models:[{make:'Obsolete Korea',model:'Must not return'}],markets:['korea','europe'],bodyTypes:[],fuels:[],transmissions:[],drives:[]},
    'catalog/public/projection/all.json':{generationId,items:[foreign,oldKorea]},
  };
  t.mock.method(storage,'readJson',async(key:string,fallback:any)=>values[key]??fallback);
  t.mock.method(storage,'readJsonWithMeta',async(key:string,fallback:any)=>({value:values[key]??fallback,found:Object.hasOwn(values,key)}));
  resetCatalogReadCachesForTests();t.after(()=>resetCatalogReadCachesForTests());
  await fs.chmod(path.join(f.directory,'details.sqlite'),0o600);
  const previous=process.env.NEXT_RUNTIME;process.env.NEXT_RUNTIME='nodejs';
  t.after(()=>{if(previous===undefined)delete process.env.NEXT_RUNTIME;else process.env.NEXT_RUNTIME=previous;});
  const logs:string[]=[];t.mock.method(console,'error',(line:string)=>logs.push(line));
  await (await import('../apps/web/instrumentation')).register();
  assert.deepEqual(logs.map(line=>JSON.parse(line)),[{event:'korea_local_unavailable',phase:'startup'}]);
  await assert.rejects(readCatalogFacets({market:'korea'}),/generation_changed/);
  const facets=await readCatalogFacets({yearFrom:2015});
  assert.deepEqual(facets.makes,['Foreign']);assert.deepEqual(facets.models,[{make:'Foreign',model:'Saved model'}]);
  assert.deepEqual(await readCatalogModelNames(),[{make:'Foreign',model:'Saved model'}]);
  assert.equal(f.reads().network,0);
});

test('an unavailable Korea generation cannot hide confirmed China, Japan or other saved foreign details',async()=>{
  const values:any={offer:null},key='__koreaNativeForeignDetailFixture';(globalThis as any)[key]=values;
  const mocks:Record<string,string>={
    react:'export const cache=fn=>fn;','next/cache':'export const unstable_cache=fn=>fn;',
    './management-knowledge':'export const attachManagementKnowledge=async rows=>rows;',
    './collection-controls':'export class CollectionDisabledError extends Error{}',
    './ajes-client':'export class AjesUnavailable extends Error{}',
    './editorial':'export const readCatalogEditorial=async()=>({entries:{}});export const matchingEditorial=()=>undefined;export const editorialHidden=()=>false;export const applyCatalogEditorial=offer=>offer;',
    './korea-local-reader':'export const koreaLocalRuntimeConfigured=()=>true;export const koreaLocalOfferGuard=()=>undefined;export const readLocalKoreaOffer=async()=>{throw new PreparedKoreaUnavailable()};export class PreparedKoreaUnavailable extends Error{};',
    './uae-local-reader':'export const uaeLocalRuntimeConfigured=()=>false;export const uaeLocalOfferGuard=()=>undefined;export const readLocalUaeOffer=async()=>null;export class PreparedUaeUnavailable extends Error{};',
    './china-local-reader':'export const chinaLocalRuntimeConfigured=()=>false;export const chinaLocalOfferGuard=()=>undefined;export const readLocalChinaOffer=async()=>null;',
    './prepared-china-http-fixture':'export class PreparedChinaFixtureUnavailable extends Error{};export const hasPreparedChinaHttpFixture=()=>false,hasIndependentChinaHttpFixture=()=>false,preparedChinaNormalRegcloudEnabled=()=>true;export const assertIndependentChinaFallbackAllowed=async()=>{};export const readPreparedChinaFixtureOffer=async()=>null;',
    './storage':`export const getOfferWithoutEditorial=async()=>globalThis.${key}.offer;export const getOfferFromCurrentShard=async()=>globalThis.${key}.offer;export const getOfferFromCurrentProjection=async()=>globalThis.${key}.offer;export const isJapanCatalogOfferId=()=>false;`,
  };
  try{
    const result=await build({entryPoints:[fileURLToPath(new URL('../apps/web/lib/catalog/offer-page-data.ts',import.meta.url))],
      bundle:true,platform:'node',format:'cjs',write:false,plugins:[{name:'foreign-detail-fixture',setup(b){
        b.onResolve({filter:/.*/},args=>mocks[args.path]?{path:args.path,namespace:'fixture'}:undefined);
        b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:mocks[args.path]}));
      }}]});
    const module={exports:{} as any};new Function('require','module','exports',result.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
    for(const market of ['china','japan','uae','europe','georgia']){
      values.offer={id:'1'.repeat(24),sourceId:'fixture',market,totalRub:1234567};
      const actual=await module.exports.readOfferDetailForPage(values.offer.id);
      assert.equal(actual.offer,values.offer);assert.equal(actual.unavailable,false,market);
    }
    values.offer={id:'2'.repeat(24),sourceId:'fixture',market:'korea',totalRub:7654321};
    const unavailable=await module.exports.readOfferDetailForPage(values.offer.id);
    assert.equal(unavailable.offer,null);assert.equal(unavailable.unavailable,true);
  }finally{delete (globalThis as any)[key];}
});

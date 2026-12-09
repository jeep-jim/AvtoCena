import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {europeFixture,europeRow,writeEuropeFixtureGeneration,acceptEuropeFixture,calculationVersion,observedAt} from './helpers/europe-local-reader-fixture.mjs';
import {initializeLocalEuropeReader,searchLocalEurope,readLocalEuropeOffer,localEuropeCounts,localEuropeFacets,
  localEuropePublicRates,europeLocalOfferGuard,resetLocalEuropeReaderForTests,withPinnedEuropeGeneration,
  withEuropeOfferSnapshot} from '../apps/web/lib/catalog/europe-local-reader';
import {searchOffers,countCatalogOffers,readCatalogModelNames,publicOffer,readCatalogFacets,resetCatalogReadCachesForTests} from '../apps/web/lib/catalog/storage';
import {readCatalogMarketPage} from '../apps/web/lib/catalog/market-page';
import {priceCardForCity} from '../apps/web/lib/catalog/card-city-delivery';
import {offerCardPath} from '../apps/web/lib/catalog/offer-url';
import {applyActiveBusinessPricing,applyActiveBusinessPricingBatch,applyActiveBusinessPriceBatch} from '../apps/web/lib/catalog/live-business-pricing';
import {getJsonStorage} from '../apps/web/lib/data';
import {selectSavedEuropeRecommendations,loadPreparedEuropeRecommendations} from '../apps/web/lib/catalog/europe-saved-recommendations';
import {isAllMobiledeOffer,isPriceOnRequestMobiledeOffer} from '../apps/web/lib/catalog/mobilede-owner-policy';

async function setup(t:any,options:any={}) {
  const f=await europeFixture(t,options),keys=['CATALOG_EUROPE_LOCAL_ROOT','AVTOCENA_CALCULATION_VERSION'];
  const original=keys.map(key=>process.env[key]);
  await resetLocalEuropeReaderForTests();
  process.env.CATALOG_EUROPE_LOCAL_ROOT=f.root;
  // Accepted China/global health remains a different version. Europe quotes bind
  // their own immutable manifest and must not be rejected or repriced by it.
  process.env.AVTOCENA_CALCULATION_VERSION='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90';
  t.after(async()=>{await resetLocalEuropeReaderForTests();keys.forEach((key,i)=>{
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

test('native Europe pages, year/power filters, facets and search metadata use one saved generation',async t=>{
  const offers=Array.from({length:61},(_,i)=>europeRow(String(42196900+i),{
    year:1900+i%12,color:i%2?'white':'black',powerHp:i%2?150:180,utilizationPowerKw:(i%2?150:180)/1.35962,
    ...(i%3===0?{make:'Kia',model:'K5'}:{}),
  }));
  const f=await setup(t,{offers});
  const pages=await Promise.all([1,2,3,4].map(page=>readCatalogMarketPage({market:'europe',page})));
  assert.deepEqual(pages.map(page=>page.items.length),[24,24,13,0]);
  assert.equal(new Set(pages.flatMap(page=>page.items.map(row=>row.id))).size,61);
  const power=await searchOffers({market:'europe',powerTo:160,pageSize:48});
  assert.equal(power.total,offers.filter(row=>row.powerHp<=160).length);
  assert.equal((await countCatalogOffers({market:'europe',powerTo:160})).total,power.total);
  assert.equal((await searchLocalEurope({market:'europe',yearFrom:1900,yearTo:1900}))!.total,6);
  assert.equal((await searchLocalEurope({market:'europe',yearTo:2014}))!.total,61);
  assert.equal((await searchLocalEurope({market:'europe',make:'Hyundai',model:'Аванте'}))!.total,40);
  assert.equal((await localEuropeCounts({make:'Kia'}))!.counts.Kia,21);
  assert.deepEqual(await readCatalogModelNames('Hyundai','europe'),[{make:'Hyundai',model:'Avante'}]);
  assert.equal((await localEuropeFacets())!.colors.length,2);
  assert.equal((await localEuropePublicRates())!.rates.find(rate=>rate.currency==='EUR')!.effectiveRate,95);
  const all=(await searchLocalEurope({market:'europe',pageSize:48}))!;
  for(const row of all.items){
    assert.equal(row.sourceId,undefined);assert.equal(row.operational,undefined);
    assert.equal(row.vin,undefined);assert.equal(row.frameNumber,undefined);
    assert.equal(row.paidEncar,undefined);assert.match(row.sourceOfferId,/^\d+$/);
    assert(europeLocalOfferGuard(row));assert.equal(row.preparedEuropeSelection.generationId,f.manifest.generationId);
  }
  await fs.mkdir(path.join(process.cwd(),'artifacts'),{recursive:true});
  const bundleDirectory=await fs.mkdtemp(path.join(process.cwd(),'artifacts/europe-api-test-'));
  t.after(()=>fs.rm(bundleDirectory,{recursive:true,force:true}));
  const outfile=path.join(bundleDirectory,'search.cjs');
  await pageApi();
  await build({entryPoints:['apps/web/app/(public)/api/catalog/search/route.ts'],outfile,
    platform:'node',format:'cjs',bundle:true,packages:'external',tsconfig:'apps/web/tsconfig.json',logLevel:'silent'});
  const {GET}=createRequire(import.meta.url)(outfile);
  const response=await GET(new Request('https://avtocena.com/api/catalog/search?market=europe&page=1&pageSize=1') as any);
  assert.equal(response.status,200);const body=await response.json();
  assert.equal(body.total,61);assert.equal(body.items.length,1);
  assert.equal(response.headers.get('x-avtocena-europe-generation'),body.preparedEurope.generationId);
  assert.equal(response.headers.get('x-avtocena-europe-manifest'),f.manifestSha256);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('saved city cards and detail keep their own calculation version and never fetch FX or reprice',async t=>{
  const source=europeRow('42196907'),f=await setup(t,{offers:[source]});
  const state=(await initializeLocalEuropeReader())!,plain=(await readLocalEuropeOffer(source.id))!.offer!;
  const api=await pageApi();
  for(const city of ['Москва','Новокузнецк','Кемерово','Уссурийск','Неизвестный город']){
    const card=(await searchLocalEurope({market:'europe',city}))!.items[0];
    const detail=(await readLocalEuropeOffer(source.id,city))!.offer!;
    assert.equal(card.totalRub,detail.totalRub);
    assert.equal(priceCardForCity(card,city).quote.status,detail.calculationSnapshot!.deliveryQuote!.status);
    assert.equal(priceCardForCity(plain,city).offer.totalRub,detail.totalRub);
    assert.equal(priceCardForCity(card,'').offer.totalRub,plain.totalRub);
    assert.equal(detail.calculationSnapshot!.breakdown!.reduce((sum,line)=>sum+line.amountRub,0),detail.totalRub);
    assert.equal((await searchLocalEurope({market:'europe',city,budgetFrom:detail.totalRub!,budgetTo:detail.totalRub!}))!.total,1);
    const display=await api.resolveOfferDisplay(detail);
    assert.equal(display.visibleRub,detail.totalRub);
    assert.equal((display.raw.calculationSnapshot as any).calculationVersion,calculationVersion);
    assert.notEqual(calculationVersion,process.env.AVTOCENA_CALCULATION_VERSION);
    assert.equal(await applyActiveBusinessPricing(detail),detail);
    assert.equal((await applyActiveBusinessPricingBatch([detail]))[0],detail);
    assert.equal((await applyActiveBusinessPriceBatch([detail]))[0],detail);
    const dto=publicOffer(detail);assert(europeLocalOfferGuard(dto));
    const href=new URL(offerCardPath(card),'https://avtocena.com');
    assert.equal(href.searchParams.get('market'),'europe');assert.equal(href.searchParams.get('city'),city);
    assert.equal(href.searchParams.get('preparedCut'),f.manifest.generationId);
    const page=await api.readOfferDetailForPage(source.id,true,{market:'europe',city,preparedCut:f.manifest.generationId});
    assert.equal(page.offer?.totalRub,detail.totalRub);assert.equal(page.prepared,true);
  }
  assert.equal(state.cityPriceDb.prepare('PRAGMA query_only').get()!.query_only,1);
  assert.throws(()=>state.cityPriceDb.exec('DELETE FROM city_prices'),/readonly/i);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('unknown years and unpriced unphotographed EUROPE offers survive public serialization without invented money',async t=>{
  const unknown=europeRow('42196901',{year:0,sourcePrice:null,sourceCurrency:'EUR',totalRub:null,
    publicVisibleRub:null,sellerPriceRub:null,calculationStatus:'needs_data',calculationSnapshot:null,
    cardImageUrl:'',images:[],powerHp:null,powerKw:null,engineCc:null}),
    old=europeRow('42196902',{year:1900}),recent=europeRow('42196903',{year:2025});
  const f=await setup(t,{offers:[unknown,old,recent]});
  const all=(await searchLocalEurope({market:'europe',city:'Москва'}))!;
  assert.equal(all.total,3);assert.deepEqual(new Set(all.items.map(row=>row.id)),new Set([unknown.id,old.id,recent.id]));
  for(const params of [{yearFrom:1900},{yearTo:2026},{yearFrom:1900,yearTo:2026}]){
    const filtered=(await searchLocalEurope({market:'europe',...params}))!;
    assert.equal(filtered.total,2);assert(!filtered.items.some(row=>row.id===unknown.id));
  }
  assert.equal((await searchLocalEurope({market:'europe',yearTo:1910}))!.items[0].id,old.id);
  const card=all.items.find(row=>row.id===unknown.id)!;
  for(const row of [card,publicOffer(card),JSON.parse(JSON.stringify(publicOffer(card)))]){
    assert.equal(row.year,0);assert.equal(row.totalRub,null);assert.equal(row.publicVisibleRub,null);
    assert.equal(row.sourceId,undefined);assert.equal(row.operational,undefined);
    assert.equal(row.paidMobilede,true);assert.equal(isAllMobiledeOffer(row),true);
    assert.equal(isPriceOnRequestMobiledeOffer(row),true);
    const changed=priceCardForCity(row,'Новокузнецк').offer;
    assert.equal(changed.totalRub,null);assert(changed.publicVisibleRub==null);
    assert.equal(isPriceOnRequestMobiledeOffer(changed),true);
    assert.equal(new URL(offerCardPath(row),'https://avtocena.com').searchParams.get('preparedCut'),f.manifest.generationId);
  }
  const detail=(await readLocalEuropeOffer(unknown.id,'Москва'))!.offer!;
  assert.equal(detail.totalRub,null);assert.equal(detail.publicVisibleRub,null);
  assert.equal(isPriceOnRequestMobiledeOffer(detail),true);
  assert.equal(isAllMobiledeOffer({...card,market:'china'}),false);
  assert.equal(isAllMobiledeOffer({...card,preparedEuropeSelection:{version:1,generationId:'gen_korea_1_1'}}),false);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('atomic accepted switch pins an active request and its cards while new requests read the successor',async t=>{
  const source=europeRow('42196907'),f=await setup(t,{offers:[source]});
  const next=await writeEuropeFixtureGeneration(f.root,{run:'47000000002',offers:[europeRow(source.sourceOfferId,{totalRub:3_000_000,publicVisibleRub:3_000_000})]});
  const old=(await readLocalEuropeOffer(source.id))!.offer!;
  await withPinnedEuropeGeneration(async()=>{
    const before=(await searchLocalEurope({market:'europe'}))!;
    await acceptEuropeFixture(f.root,next,f);
    const after=(await searchLocalEurope({market:'europe'}))!;
    assert.equal(before.generationId,f.manifest.generationId);assert.equal(after.generationId,before.generationId);
    assert.equal(after.items[0].totalRub,old.totalRub);europeLocalOfferGuard(old)!();
  });
  const current=(await searchLocalEurope({market:'europe'}))!;
  assert.equal(current.generationId,next.manifest.generationId);assert.equal(current.items[0].totalRub,3_000_000);
  assert.equal((await readLocalEuropeOffer(source.id,undefined,f.manifest.generationId))!.offer!.totalRub,old.totalRub);
  await withEuropeOfferSnapshot(old,async()=>assert.equal((await searchLocalEurope({market:'europe'}))!.generationId,f.manifest.generationId));
  await acceptEuropeFixture(f.root,next,null);
  await assert.rejects(readLocalEuropeOffer(source.id,undefined,f.manifest.generationId),/cut_changed/);
  // A retained live card still owns its already-open immutable files; dropping
  // rollback prevents new readers but does not corrupt an in-flight response.
  europeLocalOfferGuard(old)!();
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('configured Europe rejects missing publication, invalid years and changed immutable files',async t=>{
  const f=await setup(t);
  const offer=(await readLocalEuropeOffer(f.offers[0].id))!.offer!;
  await fs.rename(path.join(f.root,'accepted.json'),path.join(f.root,'accepted.saved.json'));
  await assert.rejects(searchOffers({market:'europe'}),/accepted_unavailable/);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
  await fs.rename(path.join(f.root,'accepted.saved.json'),path.join(f.root,'accepted.json'));
  await fs.chmod(path.join(f.directory,'details.sqlite'),0o600);
  assert.throws(europeLocalOfferGuard(offer)!,/generation_changed/);
  await assert.rejects(readLocalEuropeOffer(f.offers[0].id),/generation_changed/);
  const bad=await writeEuropeFixtureGeneration(f.root,{run:'47000000003',offers:[europeRow('42196908',{year:-1})]});
  await acceptEuropeFixture(f.root,bad);
  await assert.rejects(searchLocalEurope({market:'europe'}),/projection_admission/);
  await assert.rejects(readLocalEuropeOffer(bad.offers[0].id),/detail_identity/);
});

test('Europe recommendations reuse saved city rows, retain successful neighbors and leave their dates and amounts intact',async t=>{
  const offers=Array.from({length:9},(_,i)=>europeRow(String(42196900+i),i>=5?{make:'Kia',model:'K5'}:{}));
  const f=await setup(t,{offers}),city='Москва',current=(await readLocalEuropeOffer(offers[0].id,city))!.offer!;
  const neighbors=Array.from({length:4},(_,i)=>({...europeRow(String(42197000+i)),id:'uae-'+i,market:'uae',year:2024,sourceId:'saved_europe_fixture',
    deliveryCity:city,totalRub:4_000_000+i,publicVisibleRub:4_000_000+i,updatedAt:'2026-11-30T12:00:00.000Z'}));
  const before=structuredClone(neighbors),calls:any[]=[];
  const result=await selectSavedEuropeRecommendations(current,['china','uae'],{
    own:async query=>(await searchLocalEurope({market:'europe',...query,pageSize:48}))!,
    neighbor:async query=>{calls.push(query);if(query.market==='china')throw Error('saved_neighbor_unavailable');return {items:neighbors,total:4};},
  });
  assert.equal(result.partial,true);assert.equal(result.sameModel.length,4);
  assert.equal(result.crossMarketGroups.length,1);assert.equal(result.crossMarketGroups[0].market,'uae');
  assert.deepEqual(result.crossMarketGroups[0].items,before);assert.deepEqual(neighbors,before);
  for(const item of result.sameModel)assert.equal(item.totalRub,(await readLocalEuropeOffer(item.id,city))!.offer!.totalRub);
  assert.deepEqual(calls.map(row=>row.city),[city,city]);
  const ownOnly=await loadPreparedEuropeRecommendations(current,[]);
  assert.equal(ownOnly.partial,false);assert.equal(ownOnly.sameModel.length,4);assert.equal(ownOnly.marketTotal,9);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Europe startup rejection stays local and mixed directories preserve confirmed neighbors without obsolete Europe names',async t=>{
  const f=await setup(t),sample=(await searchLocalEurope({market:'europe'}))!.items[0];
  const foreign={...sample,id:'1'.repeat(24),market:'georgia',year:2022,make:'Foreign',model:'Saved model',cardImageUrl:'https://example.invalid/photo.jpg'};
  const oldEurope={...sample,id:'2'.repeat(24),make:'Obsolete Europe',model:'Must not return',cardImageUrl:'https://example.invalid/photo.jpg'};
  const generationId='gen_foreign_fixture',storage=getJsonStorage();
  const values:Record<string,any>={
    'catalog/manifest.json':{version:2,generationId,updatedAt:foreign.updatedAt,markets:{georgia:{count:1},europe:{count:1}}},
    'catalog-editorial/current.json':{revision:'foreign',entries:{}},
    'catalog/public/facets.json':{generationId,makes:['Foreign','Obsolete Europe'],models:[{make:'Obsolete Europe',model:'Must not return'}],markets:['europe','georgia'],bodyTypes:[],fuels:[],transmissions:[],drives:[]},
    'catalog/public/projection/all.json':{generationId,items:[foreign,oldEurope]},
  };
  t.mock.method(storage,'readJson',async(key:string,fallback:any)=>values[key]??fallback);
  t.mock.method(storage,'readJsonWithMeta',async(key:string,fallback:any)=>({value:values[key]??fallback,found:Object.hasOwn(values,key)}));
  resetCatalogReadCachesForTests();t.after(()=>resetCatalogReadCachesForTests());
  await fs.chmod(path.join(f.directory,'details.sqlite'),0o600);
  const previous=process.env.NEXT_RUNTIME;process.env.NEXT_RUNTIME='nodejs';
  t.after(()=>{if(previous===undefined)delete process.env.NEXT_RUNTIME;else process.env.NEXT_RUNTIME=previous;});
  const logs:string[]=[];t.mock.method(console,'error',(line:string)=>logs.push(line));
  await (await import('../apps/web/instrumentation')).register();
  assert.deepEqual(logs.map(line=>JSON.parse(line)),[{event:'europe_local_unavailable',phase:'startup'}]);
  await assert.rejects(readCatalogFacets({market:'europe'}),/generation_changed/);
  const facets=await readCatalogFacets({yearFrom:2015});
  assert.deepEqual(facets.makes,['Foreign']);assert.deepEqual(facets.models,[{make:'Foreign',model:'Saved model'}]);
  assert.deepEqual(await readCatalogModelNames(),[{make:'Foreign',model:'Saved model'}]);
  assert.equal(f.reads().network,0);
});

test('an unavailable Europe generation cannot hide confirmed China, Japan or other saved foreign details',async()=>{
  const values:any={offer:null},key='__europeNativeForeignDetailFixture';(globalThis as any)[key]=values;
  const mocks:Record<string,string>={
    react:'export const cache=fn=>fn;','next/cache':'export const unstable_cache=fn=>fn;',
    './management-knowledge':'export const attachManagementKnowledge=async rows=>rows;',
    './collection-controls':'export class CollectionDisabledError extends Error{}',
    './ajes-client':'export class AjesUnavailable extends Error{}',
    './editorial':'export const readCatalogEditorial=async()=>({entries:{}});export const matchingEditorial=()=>undefined;export const editorialHidden=()=>false;export const applyCatalogEditorial=offer=>offer;',
    './europe-local-reader':'export const europeLocalRuntimeConfigured=()=>true;export const europeLocalOfferGuard=()=>undefined;export const readLocalEuropeOffer=async()=>{throw new PreparedEuropeUnavailable()};export class PreparedEuropeUnavailable extends Error{};',
    './korea-local-reader':'export const koreaLocalRuntimeConfigured=()=>false;export const koreaLocalOfferGuard=()=>undefined;export const readLocalKoreaOffer=async()=>null;export class PreparedKoreaUnavailable extends Error{};',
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
    for(const market of ['china','japan','korea','uae','georgia']){
      values.offer={id:'1'.repeat(24),sourceId:'fixture',market,totalRub:1234567};
      const actual=await module.exports.readOfferDetailForPage(values.offer.id);
      assert.equal(actual.offer,values.offer);assert.equal(actual.unavailable,false,market);
    }
    values.offer={id:'2'.repeat(24),sourceId:'fixture',market:'europe',totalRub:7654321};
    const unavailable=await module.exports.readOfferDetailForPage(values.offer.id);
    assert.equal(unavailable.offer,null);assert.equal(unavailable.unavailable,true);
  }finally{delete (globalThis as any)[key];}
});

test('healthy EUROPE mixed counts preserve the unavailable Korea warning without counting legacy EUROPE or Korea rows',async t=>{
  const f=await setup(t,{offers:[europeRow('48199101'),europeRow('48199102',{year:1900})]});
  const {resetLocalKoreaReaderForTests}=await import('../apps/web/lib/catalog/korea-local-reader');
  const previous=process.env.CATALOG_KOREA_LOCAL_ROOT;
  await resetLocalKoreaReaderForTests();process.env.CATALOG_KOREA_LOCAL_ROOT=path.join(f.root,'missing-korea');
  t.after(async()=>{
    await resetLocalKoreaReaderForTests();resetCatalogReadCachesForTests();
    if(previous===undefined)delete process.env.CATALOG_KOREA_LOCAL_ROOT;else process.env.CATALOG_KOREA_LOCAL_ROOT=previous;
  });
  const sample=(await searchLocalEurope({market:'europe'}))!.items[0],generationId='gen_legacy_mixed_count';
  const values:Record<string,any>={
    'catalog/manifest.json':{version:2,generationId,updatedAt:observedAt,markets:{europe:{count:1},korea:{count:1}}},
    'catalog-editorial/current.json':{revision:'mixed-count-fixture',entries:{}},
    'catalog/public/projection/all.json':{generationId,items:[
      {...sample,id:'1'.repeat(24),market:'europe'},
      {...sample,id:'2'.repeat(24),market:'korea'},
    ]},
  };
  const storage=getJsonStorage();
  t.mock.method(storage,'readJson',async(key:string,fallback:any)=>values[key]??fallback);
  t.mock.method(storage,'readJsonWithMeta',async(key:string,fallback:any)=>({value:values[key]??fallback,found:Object.hasOwn(values,key)}));
  resetCatalogReadCachesForTests();
  const own=await countCatalogOffers({market:'europe'});
  assert.equal(own.total,2);
  const mixed=await countCatalogOffers({market:'europe|korea'});
  assert.equal(mixed.total,own.total,'confirmed EUROPE total survives while obsolete shared rows stay excluded');
  assert.equal(mixed.independentEurope,true);assert.equal(mixed.independentKorea,true);
  assert.equal(mixed.countIncomplete,true,'healthy EUROPE must retain the upstream Korea-unavailable warning');
  assert.equal(f.reads().network,0);
});


test('supplier-selected Europe keeps old/high-power/no-photo rows and every detail image',async t=>{
  const {rankedCatalogImageUrls}=await import('../apps/web/lib/catalog/image-quality');
  const {catalogInventoryAgeDecision,catalogVehicleExcluded}=await import('../apps/web/lib/catalog/inventory-admission');
  const {isRenderablePublicCatalogOffer,minimumPublicationImages}=await import('../apps/web/lib/catalog/offer-quality');
  const images=Array.from({length:44},(_,i)=>({id:'supplier-photo-'+i,url:'https://img.classistatic.de/api/v1/mo-prod/images/supplier-'+i+'.jpg',size:0,mimeType:'image/jpeg'}));
  const source=europeRow('42198001',{year:1900,powerHp:700,powerKw:700/1.35962,icePowerKw:700/1.35962,utilizationPowerKw:700/1.35962,bodyType:'truck',grossVehicleWeightKg:7000,images});
  const missing=europeRow('42198002',{images:[],cardImageUrl:''}),f=await setup(t,{offers:[source,missing]});
  assert.equal((await searchOffers({market:'europe'})).total,2);
  assert.equal((await searchOffers({market:'europe',powerTo:160})).total,1,'the user can still narrow the supplier inventory');
  assert.equal(catalogInventoryAgeDecision(source).eligible,true);assert.equal(catalogVehicleExcluded(source),false);
  assert.equal(minimumPublicationImages(missing as any,5,false),0);assert.equal(isRenderablePublicCatalogOffer(missing),true);
  const detail=(await readLocalEuropeOffer(source.id))!.offer!,serialized=publicOffer(detail);
  assert.equal(serialized.images.length,44);assert.deepEqual(rankedCatalogImageUrls(serialized),images.map(image=>image.url));
  const api=await pageApi(),detached=await api.readOfferDetailForPage(source.id,false,{market:'europe',city:'Москва',preparedCut:f.manifest.generationId});
  assert.equal(detached.unavailable,false);assert.equal(detached.offer?.id,source.id);
  assert.equal(europeLocalOfferGuard(detached.offer!),undefined);assert.equal((detached.offer as any).preparedEuropeSelection,undefined);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('completed replacement removes absent Europe detail without trying legacy storage or a supplier',async t=>{
  const old=europeRow('42198101'),retained=europeRow('42198102'),f=await setup(t,{offers:[old,retained]});
  const next=await writeEuropeFixtureGeneration(f.root,{run:'47000000022',offers:[retained]});
  await acceptEuropeFixture(f.root,next,null);
  assert.equal((await searchLocalEurope({market:'europe'}))!.total,1);
  assert.equal((await readLocalEuropeOffer(old.id))!.offer,null);
  const api=await pageApi(),page=await api.readOfferDetailForPage(old.id,true,{market:'europe'});
  assert.equal(page.offer,null);assert.equal(page.unavailable,false);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('paid mobilede source replaces legacy parser switches and stale clients cannot re-enable them',async()=>{
  const {COLLECTION_SOURCES,COLLECTION_WORKFLOWS,defaultCollectionControls,collectionEnabled}=await import('../apps/web/lib/catalog/collection-controls-schema');
  const {validateCollectionControls,saveCollectionSwitch,CollectionControlsInputError}=await import('../apps/web/lib/catalog/collection-controls');
  const old=defaultCollectionControls();delete old.sources.mobilede_feed;
  for(const id of ['mobile_de_open','autoscout_europe_open'])old.sources[id]={enabled:true,enabledAt:null,disabledAt:null,changedBy:'legacy'};
  old.markets.korea.enabled=false;old.history=[];const normalized=validateCollectionControls(old);
  assert.equal(collectionEnabled(normalized,'mobilede_feed'),true);assert.equal(normalized.markets.korea.enabled,false);
  assert.deepEqual(COLLECTION_SOURCES.filter(row=>row.market==='europe').map(row=>row.id),['mobilede_feed']);
  assert.equal(COLLECTION_WORKFLOWS.europe,'catalog-next-europe-cycle.yml');
  let reads=0;const storage={readJsonWithMeta:async()=>{reads++;throw Error('unexpected read');}} as any;
  for(const id of ['mobile_de_open','autoscout_europe_open']){
    assert.equal(collectionEnabled(old,id),false);assert.equal(normalized.sources[id],undefined);
    await assert.rejects(saveCollectionSwitch({scope:'source',id,enabled:true,revision:0},'owner',storage),CollectionControlsInputError);
  }
  assert.equal(reads,0);
});

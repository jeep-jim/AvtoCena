import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {uaeFixture,uaeRow,writeUaeFixtureGeneration,acceptUaeFixture,calculationVersion,observedAt} from './helpers/uae-local-reader-fixture.mjs';
import {initializeLocalUaeReader,searchLocalUae,readLocalUaeOffer,localUaeCounts,localUaeFacets,
  localUaePublicRates,uaeLocalOfferGuard,resetLocalUaeReaderForTests,withPinnedUaeGeneration,
  withUaeOfferSnapshot} from '../apps/web/lib/catalog/uae-local-reader';
import {searchOffers,countCatalogOffers,readCatalogModelNames,publicOffer,readCatalogFacets,resetCatalogReadCachesForTests} from '../apps/web/lib/catalog/storage';
import {balanceBusinessRows,readCatalogMarketPage} from '../apps/web/lib/catalog/market-page';
import {isRenderablePublicCatalogOffer} from '../apps/web/lib/catalog/offer-quality';
import {isRenderableRelatedOffer,selectRelatedOfferGroups} from '../apps/web/lib/catalog/related-offer-selection';
import {withoutManagementCalculation} from '../apps/web/lib/catalog/management-calculation-view';
import {isSellerPricedOffer} from '../apps/web/lib/catalog/seller-price-contract';
import {catalogOfferVisibleRub} from '../apps/web/lib/catalog/public-priority';
import {priceCardForCity} from '../apps/web/lib/catalog/card-city-delivery';
import {offerCardPath} from '../apps/web/lib/catalog/offer-url';
import {applyActiveBusinessPricing,applyActiveBusinessPricingBatch,applyActiveBusinessPriceBatch} from '../apps/web/lib/catalog/live-business-pricing';
import {getJsonStorage} from '../apps/web/lib/data';
import {selectSavedUaeRecommendations,loadPreparedUaeRecommendations} from '../apps/web/lib/catalog/uae-saved-recommendations';
import {isAllDubicarsOffer,isPriceOnRequestDubicarsOffer} from '../apps/web/lib/catalog/dubicars-owner-policy';

async function setup(t:any,options:any={}) {
  const f=await uaeFixture(t,options),keys=['CATALOG_UAE_LOCAL_ROOT','AVTOCENA_CALCULATION_VERSION'];
  const original=keys.map(key=>process.env[key]);
  await resetLocalUaeReaderForTests();
  process.env.CATALOG_UAE_LOCAL_ROOT=f.root;
  // Accepted China/global health remains a different version. Uae quotes bind
  // their own immutable manifest and must not be rejected or repriced by it.
  process.env.AVTOCENA_CALCULATION_VERSION='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90';
  t.after(async()=>{await resetLocalUaeReaderForTests();keys.forEach((key,i)=>{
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

test('native Uae pages, year/power filters, facets and search metadata use one saved generation',async t=>{
  const offers=Array.from({length:61},(_,i)=>uaeRow(String(42196900+i),{
    year:1900+i%12,color:i%2?'white':'black',powerHp:i%2?150:180,utilizationPowerKw:(i%2?150:180)/1.35962,
    ...(i%3===0?{make:'Kia',model:'K5'}:{}),
  }));
  const f=await setup(t,{offers});
  const pages=await Promise.all([1,2,3,4].map(page=>readCatalogMarketPage({market:'uae',page})));
  assert.deepEqual(pages.map(page=>page.items.length),[24,24,13,0]);
  assert.equal(new Set(pages.flatMap(page=>page.items.map(row=>row.id))).size,61);
  const power=await searchOffers({market:'uae',powerTo:160,pageSize:48});
  assert.equal(power.total,offers.filter(row=>row.powerHp<=160).length);
  assert.equal((await countCatalogOffers({market:'uae',powerTo:160})).total,power.total);
  assert.equal((await searchLocalUae({market:'uae',yearFrom:1900,yearTo:1900}))!.total,6);
  assert.equal((await searchLocalUae({market:'uae',yearTo:2014}))!.total,61);
  assert.equal((await searchLocalUae({market:'uae',make:'Hyundai',model:'Аванте'}))!.total,40);
  assert.equal((await localUaeCounts({make:'Kia'}))!.counts.Kia,21);
  assert.deepEqual(await readCatalogModelNames('Hyundai','uae'),[{make:'Hyundai',model:'Avante'}]);
  assert.equal((await localUaeFacets())!.colors.length,2);
  assert.equal((await localUaePublicRates())!.rates.find(rate=>rate.currency==='AED')!.effectiveRate,23);
  const all=(await searchLocalUae({market:'uae',pageSize:48}))!;
  for(const row of all.items){
    assert.equal(row.sourceId,undefined);assert.equal(row.operational,undefined);
    assert.equal(row.vin,undefined);assert.equal(row.frameNumber,undefined);
    assert.equal(row.paidEncar,undefined);assert.match(row.sourceOfferId,/^\d+$/);
    assert(uaeLocalOfferGuard(row));assert.equal(row.preparedUaeSelection.generationId,f.manifest.generationId);
  }
  await fs.mkdir(path.join(process.cwd(),'artifacts'),{recursive:true});
  const bundleDirectory=await fs.mkdtemp(path.join(process.cwd(),'artifacts/uae-api-test-'));
  t.after(()=>fs.rm(bundleDirectory,{recursive:true,force:true}));
  const outfile=path.join(bundleDirectory,'search.cjs');
  await pageApi();
  await build({entryPoints:['apps/web/app/(public)/api/catalog/search/route.ts'],outfile,
    platform:'node',format:'cjs',bundle:true,packages:'external',tsconfig:'apps/web/tsconfig.json',logLevel:'silent'});
  const {GET}=createRequire(import.meta.url)(outfile);
  const response=await GET(new Request('https://avtocena.com/api/catalog/search?market=uae&page=1&pageSize=1') as any);
  assert.equal(response.status,200);const body=await response.json();
  assert.equal(body.total,61);assert.equal(body.items.length,1);
  assert.equal(response.headers.get('x-avtocena-uae-generation'),body.preparedUae.generationId);
  assert.equal(response.headers.get('x-avtocena-uae-manifest'),f.manifestSha256);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('saved city cards and detail keep their own calculation version and never fetch FX or reprice',async t=>{
  const source=uaeRow('42196907'),f=await setup(t,{offers:[source]});
  const state=(await initializeLocalUaeReader())!,plain=(await readLocalUaeOffer(source.id))!.offer!;
  const api=await pageApi();
  for(const city of ['Москва','Новокузнецк','Кемерово','Уссурийск','Неизвестный город']){
    const card=(await searchLocalUae({market:'uae',city}))!.items[0];
    const detail=(await readLocalUaeOffer(source.id,city))!.offer!;
    assert.equal(card.totalRub,detail.totalRub);
    if(city==='Уссурийск'){const cardCity=priceCardForCity(card,city);assert.equal(cardCity.quote.status,'needs_quote');assert.equal(cardCity.included,false);assert.equal(detail.calculationSnapshot!.deliveryQuote!.status,'needs_quote');}
    assert.equal(priceCardForCity(plain,city).offer.totalRub,detail.totalRub);
    assert.equal(priceCardForCity(card,'').offer.totalRub,plain.totalRub);
    assert.equal(detail.calculationSnapshot!.breakdown!.reduce((sum,line)=>sum+line.amountRub,0),detail.totalRub);
    assert.equal((await searchLocalUae({market:'uae',city,budgetFrom:detail.totalRub!,budgetTo:detail.totalRub!}))!.total,1);
    const display=await api.resolveOfferDisplay(detail);
    assert.equal(display.visibleRub,detail.totalRub);
    assert.equal((display.raw.calculationSnapshot as any).calculationVersion,calculationVersion);
    assert.notEqual(calculationVersion,process.env.AVTOCENA_CALCULATION_VERSION);
    assert.equal(await applyActiveBusinessPricing(detail),detail);
    assert.equal((await applyActiveBusinessPricingBatch([detail]))[0],detail);
    assert.equal((await applyActiveBusinessPriceBatch([detail]))[0],detail);
    const dto=publicOffer(detail);assert(uaeLocalOfferGuard(dto));
    const href=new URL(offerCardPath(card),'https://avtocena.com');
    assert.equal(href.searchParams.get('market'),'uae');assert.equal(href.searchParams.get('city'),city);
    assert.equal(href.searchParams.get('preparedCut'),f.manifest.generationId);
    const page=await api.readOfferDetailForPage(source.id,true,{market:'uae',city,preparedCut:f.manifest.generationId});
    assert.equal(page.offer?.totalRub,detail.totalRub);assert.equal(page.prepared,true);
  }
  assert.equal(state.cityPriceDb.prepare('PRAGMA query_only').get()!.query_only,1);
  assert.throws(()=>state.cityPriceDb.exec('DELETE FROM city_prices'),/readonly/i);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('unknown years and unpriced unphotographed UAE offers survive public serialization without invented money',async t=>{
  const unknown=uaeRow('42196901',{year:0,sourcePrice:null,sourceCurrency:'AED',totalRub:null,
    publicVisibleRub:null,sellerPriceRub:null,calculationStatus:'needs_data',calculationSnapshot:null,
    cardImageUrl:'',images:[],powerHp:null,powerKw:null,engineCc:null}),
    old=uaeRow('42196902',{year:1900}),recent=uaeRow('42196903',{year:2025});
  const f=await setup(t,{offers:[unknown,old,recent]});
  const all=(await searchLocalUae({market:'uae',city:'Москва'}))!;
  assert.equal(all.total,3);assert.deepEqual(new Set(all.items.map(row=>row.id)),new Set([unknown.id,old.id,recent.id]));
  for(const params of [{yearFrom:1900},{yearTo:2026},{yearFrom:1900,yearTo:2026}]){
    const filtered=(await searchLocalUae({market:'uae',...params}))!;
    assert.equal(filtered.total,2);assert(!filtered.items.some(row=>row.id===unknown.id));
  }
  assert.equal((await searchLocalUae({market:'uae',yearTo:1910}))!.items[0].id,old.id);
  const card=all.items.find(row=>row.id===unknown.id)!;
  for(const row of [card,publicOffer(card),JSON.parse(JSON.stringify(publicOffer(card)))]){
    assert.equal(row.year,0);assert.equal(row.totalRub,null);assert.equal(row.publicVisibleRub,null);
    assert.equal(row.sourceId,undefined);assert.equal(row.operational,undefined);
    assert.equal(row.paidDubicars,true);assert.equal(isAllDubicarsOffer(row),true);
    assert.equal(isPriceOnRequestDubicarsOffer(row),true);
    const changed=priceCardForCity(row,'Новокузнецк').offer;
    assert.equal(changed.totalRub,null);assert(changed.publicVisibleRub==null);
    assert.equal(isPriceOnRequestDubicarsOffer(changed),true);
    assert.equal(new URL(offerCardPath(row),'https://avtocena.com').searchParams.get('preparedCut'),f.manifest.generationId);
  }
  const detail=(await readLocalUaeOffer(unknown.id,'Москва'))!.offer!;
  assert.equal(detail.totalRub,null);assert.equal(detail.publicVisibleRub,null);
  assert.equal(isPriceOnRequestDubicarsOffer(detail),true);
  assert.equal(isAllDubicarsOffer({...card,market:'china'}),false);
  assert.equal(isAllDubicarsOffer({...card,preparedUaeSelection:{version:1,generationId:'gen_korea_1_1'}}),false);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('atomic accepted switch pins an active request and its cards while new requests read the successor',async t=>{
  const source=uaeRow('42196907'),f=await setup(t,{offers:[source]});
  const next=await writeUaeFixtureGeneration(f.root,{run:'47000000002',offers:[uaeRow(source.sourceOfferId,{totalRub:3_000_000,publicVisibleRub:3_000_000})]});
  const old=(await readLocalUaeOffer(source.id))!.offer!;
  await withPinnedUaeGeneration(async()=>{
    const before=(await searchLocalUae({market:'uae'}))!;
    await acceptUaeFixture(f.root,next,f);
    const after=(await searchLocalUae({market:'uae'}))!;
    assert.equal(before.generationId,f.manifest.generationId);assert.equal(after.generationId,before.generationId);
    assert.equal(after.items[0].totalRub,old.totalRub);uaeLocalOfferGuard(old)!();
  });
  const current=(await searchLocalUae({market:'uae'}))!;
  assert.equal(current.generationId,next.manifest.generationId);assert.equal(current.items[0].totalRub,3_000_000);
  assert.equal((await readLocalUaeOffer(source.id,undefined,f.manifest.generationId))!.offer!.totalRub,old.totalRub);
  await withUaeOfferSnapshot(old,async()=>assert.equal((await searchLocalUae({market:'uae'}))!.generationId,f.manifest.generationId));
  await acceptUaeFixture(f.root,next,null);
  await assert.rejects(readLocalUaeOffer(source.id,undefined,f.manifest.generationId),/cut_changed/);
  // A retained live card still owns its already-open immutable files; dropping
  // rollback prevents new readers but does not corrupt an in-flight response.
  uaeLocalOfferGuard(old)!();
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('configured Uae rejects missing publication, invalid years and changed immutable files',async t=>{
  const f=await setup(t);
  const offer=(await readLocalUaeOffer(f.offers[0].id))!.offer!;
  await fs.rename(path.join(f.root,'accepted.json'),path.join(f.root,'accepted.saved.json'));
  await assert.rejects(searchOffers({market:'uae'}),/accepted_unavailable/);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
  await fs.rename(path.join(f.root,'accepted.saved.json'),path.join(f.root,'accepted.json'));
  await fs.chmod(path.join(f.directory,'details.sqlite'),0o600);
  assert.throws(uaeLocalOfferGuard(offer)!,/generation_changed/);
  await assert.rejects(readLocalUaeOffer(f.offers[0].id),/generation_changed/);
  const bad=await writeUaeFixtureGeneration(f.root,{run:'47000000003',offers:[uaeRow('42196908',{year:-1})]});
  await acceptUaeFixture(f.root,bad);
  await assert.rejects(searchLocalUae({market:'uae'}),/projection_admission/);
  await assert.rejects(readLocalUaeOffer(bad.offers[0].id),/detail_identity/);
});

test('prepared UAE seller baselines fill the overview and related rails without attesting learned quotes',async t=>{
  const offers=Array.from({length:24},(_,i)=>{
    const row=uaeRow(String(42198000+i),{make:'Audi',model:i<2?'A4':['A3','Q3','Q5','Q7','A6'][i%5],year:2024});
    if(i<2)return row;
    const currencyRate={currency:'AED',sourcePrice:row.sourcePrice,effectiveRate:23,rateSource:'cbr_live'};
    return {...row,publicVisibleRub:undefined,publicSpecificationVerified:false,calculationStatus:'estimated',
      powerDataConfidence:'estimated',powerDataSource:'management_model_memory',
      calculationSnapshot:{...row.calculationSnapshot,currencyRate},
      savedCalculationPreview:{managementLearned:true,parameters:{powerHp:150},totalRub:row.totalRub,currencyRate}};
  });
  const f=await setup(t,{offers}),city='Новокузнецк';
  const {items,total}=(await searchLocalUae({market:'uae',pageSize:24,city}))!;
  const before=structuredClone(items);
  const grid=balanceBusinessRows(items.filter(isRenderablePublicCatalogOffer)).slice(0,6);
  assert.equal(total,24);assert.equal(new Set(grid.map(row=>row.model)).size,6);
  const row=items.find(item=>item.savedCalculationPreview?.managementLearned)!;
  const baseline=withoutManagementCalculation(row);
  assert.equal(isSellerPricedOffer(baseline),true);assert.equal(baseline.sellerPriceRub,1_150_000);
  assert.equal(baseline.totalRub,null);assert.equal(catalogOfferVisibleRub(baseline),0);
  assert.equal(baseline.publicSpecificationVerified,false);assert.equal(baseline.powerHp,undefined);
  const same=items.filter(item=>item.model===row.model);
  const current=(await readLocalUaeOffer(row.id,city))!.offer!;
  const related=await loadPreparedUaeRecommendations(current,[]);
  assert.equal(related.sameModel.length,4);assert.equal(related.marketRows.length,4);
  assert.equal(new Set([row,...related.sameModel,...related.marketRows].map(item=>item.id)).size,9);
  const cross=await selectRelatedOfferGroups({current:{id:'foreign',market:'europe',make:row.make,model:row.model},
    modelRows:[],marketRows:[],greenModels:[],greenRows:[],crossResults:[{market:'uae',items:same}],
    price:async rows=>rows,renderable:isRenderableRelatedOffer});
  assert.deepEqual(cross.crossMarketGroups[0]?.items,same.slice(0,4));
  const badRate={...row.calculationSnapshot.currencyRate,rateSource:'unknown'};
  for(const patch of [{paidDubicars:false},{market:'korea'},{sourceId:'untrusted'},{status:'removed'},
    {preparedUaeSelection:undefined},{preparedUaeSelection:{version:1,generationId:'gen_korea_1_1'}},
    {savedCalculationPreview:undefined},{id:'proauctions_withdrawn'},{bodyType:'truck'},
    {sourcePrice:1},{calculationSnapshot:{currencyRate:badRate}}]){
    assert.equal(isRenderablePublicCatalogOffer({...row,...patch}),false);
    assert.equal(isRenderableRelatedOffer({...row,...patch}),false);
  }
  assert.deepEqual(items,before);assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Uae recommendations reuse saved city rows, retain successful neighbors and leave their dates and amounts intact',async t=>{
  const offers=Array.from({length:9},(_,i)=>uaeRow(String(42196900+i),i>=5?{make:'Kia',model:'K5'}:{}));
  const f=await setup(t,{offers}),city='Москва',current=(await readLocalUaeOffer(offers[0].id,city))!.offer!;
  const neighbors=Array.from({length:4},(_,i)=>({...uaeRow(String(42197000+i)),id:'europe-'+i,market:'europe',year:2024,sourceId:'saved_europe_fixture',
    deliveryCity:city,totalRub:4_000_000+i,publicVisibleRub:4_000_000+i,updatedAt:'2026-11-30T12:00:00.000Z'}));
  const before=structuredClone(neighbors),calls:any[]=[];
  const result=await selectSavedUaeRecommendations(current,['china','europe'],{
    own:async query=>(await searchLocalUae({market:'uae',...query,pageSize:48}))!,
    neighbor:async query=>{calls.push(query);if(query.market==='china')throw Error('saved_neighbor_unavailable');return {items:neighbors,total:4};},
  });
  assert.equal(result.partial,true);assert.equal(result.sameModel.length,4);
  assert.equal(result.crossMarketGroups.length,1);assert.equal(result.crossMarketGroups[0].market,'europe');
  assert.deepEqual(result.crossMarketGroups[0].items,before);assert.deepEqual(neighbors,before);
  for(const item of result.sameModel)assert.equal(item.totalRub,(await readLocalUaeOffer(item.id,city))!.offer!.totalRub);
  assert.deepEqual(calls.map(row=>row.city),[city,city]);
  const ownOnly=await loadPreparedUaeRecommendations(current,[]);
  assert.equal(ownOnly.partial,false);assert.equal(ownOnly.sameModel.length,4);assert.equal(ownOnly.marketTotal,9);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Uae startup rejection stays local and mixed directories preserve confirmed neighbors without obsolete Uae names',async t=>{
  const f=await setup(t),sample=(await searchLocalUae({market:'uae'}))!.items[0];
  const foreign={...sample,id:'1'.repeat(24),market:'europe',year:2022,make:'Foreign',model:'Saved model',cardImageUrl:'https://example.invalid/photo.jpg'};
  const oldUae={...sample,id:'2'.repeat(24),make:'Obsolete Uae',model:'Must not return',cardImageUrl:'https://example.invalid/photo.jpg'};
  const generationId='gen_foreign_fixture',storage=getJsonStorage();
  const values:Record<string,any>={
    'catalog/manifest.json':{version:2,generationId,updatedAt:foreign.updatedAt,markets:{europe:{count:1},uae:{count:1}}},
    'catalog-editorial/current.json':{revision:'foreign',entries:{}},
    'catalog/public/facets.json':{generationId,makes:['Foreign','Obsolete Uae'],models:[{make:'Obsolete Uae',model:'Must not return'}],markets:['uae','europe'],bodyTypes:[],fuels:[],transmissions:[],drives:[]},
    'catalog/public/projection/all.json':{generationId,items:[foreign,oldUae]},
  };
  t.mock.method(storage,'readJson',async(key:string,fallback:any)=>values[key]??fallback);
  t.mock.method(storage,'readJsonWithMeta',async(key:string,fallback:any)=>({value:values[key]??fallback,found:Object.hasOwn(values,key)}));
  resetCatalogReadCachesForTests();t.after(()=>resetCatalogReadCachesForTests());
  await fs.chmod(path.join(f.directory,'details.sqlite'),0o600);
  const previous=process.env.NEXT_RUNTIME;process.env.NEXT_RUNTIME='nodejs';
  t.after(()=>{if(previous===undefined)delete process.env.NEXT_RUNTIME;else process.env.NEXT_RUNTIME=previous;});
  const logs:string[]=[];t.mock.method(console,'error',(line:string)=>logs.push(line));
  await (await import('../apps/web/instrumentation')).register();
  assert.deepEqual(logs.map(line=>JSON.parse(line)),[{event:'uae_local_unavailable',phase:'startup'}]);
  await assert.rejects(readCatalogFacets({market:'uae'}),/generation_changed/);
  const facets=await readCatalogFacets({yearFrom:2015});
  assert.deepEqual(facets.makes,['Foreign']);assert.deepEqual(facets.models,[{make:'Foreign',model:'Saved model'}]);
  assert.deepEqual(await readCatalogModelNames(),[{make:'Foreign',model:'Saved model'}]);
  assert.equal(f.reads().network,0);
});

test('an unavailable Uae generation cannot hide confirmed China, Japan or other saved foreign details',async()=>{
  const values:any={offer:null},key='__uaeNativeForeignDetailFixture';(globalThis as any)[key]=values;
  const mocks:Record<string,string>={
    react:'export const cache=fn=>fn;','next/cache':'export const unstable_cache=fn=>fn;',
    './management-knowledge':'export const attachManagementKnowledge=async rows=>rows;',
    './collection-controls':'export class CollectionDisabledError extends Error{}',
    './ajes-client':'export class AjesUnavailable extends Error{}',
    './editorial':'export const readCatalogEditorial=async()=>({entries:{}});export const matchingEditorial=()=>undefined;export const editorialHidden=()=>false;export const applyCatalogEditorial=offer=>offer;',
    './uae-local-reader':'export const uaeLocalRuntimeConfigured=()=>true;export const uaeLocalOfferGuard=()=>undefined;export const readLocalUaeOffer=async()=>{throw new PreparedUaeUnavailable()};export class PreparedUaeUnavailable extends Error{};',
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
    for(const market of ['china','japan','korea','europe','georgia']){
      values.offer={id:'1'.repeat(24),sourceId:'fixture',market,totalRub:1234567};
      const actual=await module.exports.readOfferDetailForPage(values.offer.id);
      assert.equal(actual.offer,values.offer);assert.equal(actual.unavailable,false,market);
    }
    values.offer={id:'2'.repeat(24),sourceId:'fixture',market:'uae',totalRub:7654321};
    const unavailable=await module.exports.readOfferDetailForPage(values.offer.id);
    assert.equal(unavailable.offer,null);assert.equal(unavailable.unavailable,true);
  }finally{delete (globalThis as any)[key];}
});

test('healthy UAE mixed counts preserve the unavailable Korea warning without counting legacy UAE or Korea rows',async t=>{
  const f=await setup(t,{offers:[uaeRow('48199101'),uaeRow('48199102',{year:1900})]});
  const {resetLocalKoreaReaderForTests}=await import('../apps/web/lib/catalog/korea-local-reader');
  const previous=process.env.CATALOG_KOREA_LOCAL_ROOT;
  await resetLocalKoreaReaderForTests();process.env.CATALOG_KOREA_LOCAL_ROOT=path.join(f.root,'missing-korea');
  t.after(async()=>{
    await resetLocalKoreaReaderForTests();resetCatalogReadCachesForTests();
    if(previous===undefined)delete process.env.CATALOG_KOREA_LOCAL_ROOT;else process.env.CATALOG_KOREA_LOCAL_ROOT=previous;
  });
  const sample=(await searchLocalUae({market:'uae'}))!.items[0],generationId='gen_legacy_mixed_count';
  const values:Record<string,any>={
    'catalog/manifest.json':{version:2,generationId,updatedAt:observedAt,markets:{uae:{count:1},korea:{count:1}}},
    'catalog-editorial/current.json':{revision:'mixed-count-fixture',entries:{}},
    'catalog/public/projection/all.json':{generationId,items:[
      {...sample,id:'1'.repeat(24),market:'uae'},
      {...sample,id:'2'.repeat(24),market:'korea'},
    ]},
  };
  const storage=getJsonStorage();
  t.mock.method(storage,'readJson',async(key:string,fallback:any)=>values[key]??fallback);
  t.mock.method(storage,'readJsonWithMeta',async(key:string,fallback:any)=>({value:values[key]??fallback,found:Object.hasOwn(values,key)}));
  resetCatalogReadCachesForTests();
  const own=await countCatalogOffers({market:'uae'});
  assert.equal(own.total,2);
  const mixed=await countCatalogOffers({market:'uae|korea'});
  assert.equal(mixed.total,own.total,'confirmed UAE total survives while obsolete shared rows stay excluded');
  assert.equal(mixed.independentUae,true);assert.equal(mixed.independentKorea,true);
  assert.equal(mixed.countIncomplete,true,'healthy UAE must retain the upstream Korea-unavailable warning');
  assert.equal(f.reads().network,0);
});

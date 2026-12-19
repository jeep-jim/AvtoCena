import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {europeGenerationFixture,europeSyntheticRow} from './fixtures/catalog-next-europe-generation-fixture.mjs';
import {europeFixture,IDENTITY,START,DEADLINE} from './fixtures/catalog-next-europe-source-fixture.mjs';
import {createEuropeRuntimePricingAdapter} from '../scripts/catalog-next/europe-runtime-pricing-adapter.mjs';
import {collectEuropeSource,openEuropeSavedSource} from '../scripts/catalog-next/europe-intake.mjs';
import {createEuropeSourceDiskCapture,openEuropeSourceDisk} from '../scripts/catalog-next/europe-source-disk.mjs';
import {saveEuropeSourceArchive,restoreEuropeSourceArchive} from '../scripts/catalog-next/europe-source-archive.mjs';
import {europeOfferId} from '../scripts/catalog-next/europe-offer.mjs';

const runtimeRoot=process.env.EUROPE_TEST_RUNTIME_ROOT;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=value=>hash(JSON.stringify(value));

test('complete saved EUROPE source becomes real all-years priced city indexes consumed without supplier, FX or mutable storage reads',
  {skip:!runtimeRoot},async t=>{
  assert(path.isAbsolute(runtimeRoot));
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'europe-runtime-integration-'));
  const contextDirectory=path.join(root,'context'),localRoot=path.join(root,'local');
  await fs.mkdir(contextDirectory);await fs.mkdir(path.join(localRoot,'generations'),{recursive:true});
  const previousCwd=process.cwd(),keys=['JSON_STORAGE_DRIVER','CATALOG_LIVE_RATE_DISABLED','AVTOCENA_CALCULATION_VERSION',
    'CATALOG_EUROPE_LOCAL_ROOT','AUTH_SECRET','CATALOG_PHOTO_PROXY'];
  const previous=keys.map(key=>process.env[key]);let reset=async()=>{};
  t.after(async()=>{await reset();process.chdir(previousCwd);keys.forEach((key,index)=>{
    if(previous[index]===undefined)delete process.env[key];else process.env[key]=previous[index];
  });await fs.rm(root,{recursive:true,force:true});});
  process.env.JSON_STORAGE_DRIVER='local';process.env.CATALOG_LIVE_RATE_DISABLED='1';
  process.env.AUTH_SECRET='synthetic-europe-photo-integration-secret';process.env.CATALOG_PHOTO_PROXY='1';
  process.env.AVTOCENA_CALCULATION_VERSION='c'.repeat(64);delete process.env.CATALOG_EUROPE_LOCAL_ROOT;
  const fromRuntime=relative=>import(pathToFileURL(path.join(runtimeRoot,relative)).href);
  await fromRuntime('tests/helpers/server-only-hook.mjs');
  const [rates,editorialModule,encyclopediaModule,data,markets,reader,semantics,delivery,worker]=await Promise.all([
    fromRuntime('apps/web/lib/catalog/rates.ts'),fromRuntime('apps/web/lib/catalog/editorial.ts'),
    fromRuntime('apps/web/lib/encyclopedia/calculation-index.ts'),fromRuntime('apps/web/lib/data.ts'),
    fromRuntime('apps/web/lib/effective-market-settings.ts'),fromRuntime('apps/web/lib/catalog/europe-local-reader.ts'),
    fromRuntime('scripts/catalog-next/europe-query-semantics.mjs'),fromRuntime('apps/web/lib/catalog/city-delivery.ts'),
    fromRuntime('scripts/catalog-next/europe-pricing-worker-prices.mjs'),
  ]);
  const resetCaches=()=>{rates.resetCatalogRateCache();editorialModule.resetCatalogEditorialCache();
    encyclopediaModule.resetCalculationIndexForTests();markets.invalidateEffectiveMarketsCache();};
  reset=async()=>{await reader.resetLocalEuropeReaderForTests();resetCaches();};
  const pricingAsOf='2026-12-03T06:30:00.000Z';t.mock.timers.enable({apis:['Date'],now:Date.parse(pricingAsOf)});
  const editorial={revision:'europe-integration-fixture',entries:{}};
  // Explicit synthetic reference agrees with the paid source specifications.
  // Europe retains the supplier's precise cubic centimetres and horsepower.
  const variant={id:'fixture-variant',year:2023,trim:'40 TDI S tronic',status:'observed',markets:['europe'],
    fuel:'diesel',powertrainKind:'combustion',engineCc:1968,powerHp:204,powerKw:150,
    transmission:'automatic',drive:'fwd',bodyType:'sedan'};
  const models={[encyclopediaModule.modelKey('Audi','A6')]:encyclopediaModule.compileModelFacts({
    id:'fixture-model',make:'Audi',model:'A6',revision:'fixture',variants:[variant],
  })};
  const encyclopedia={version:1,models,digest:encyclopediaModule.checksum(models),manifestDigest:'fixture',createdAt:pricingAsOf};
  const quotes=Object.entries({USD:85,EUR:95,RUB:1}).map(([currency,cbrRate])=>({currency,cbrRate,nominal:1,
    effectiveRate:cbrRate,rateDate:'2026-12-03',rateSource:'cbr',fetchedAt:pricingAsOf}));
  const values={'data/markets/markets.json':[{id:'europe',versions:[]}],'data/fees/exchange-rates.json':{rates:quotes},
    'data/catalog-editorial/current.json':editorial,'data/knowledge/encyclopedia/calculation-v1.json':encyclopedia};
  const files=[];
  for(const [file,value] of Object.entries(values)){
    const bytes=Buffer.from(JSON.stringify(value)),filename=path.join(contextDirectory,file);
    await fs.mkdir(path.dirname(filename),{recursive:true});await fs.writeFile(filename,bytes);files.push({file,bytes:bytes.length,sha256:hash(bytes)});
  }
  const receipt={version:1,kind:'europe-verified-pricing-context-v1',market:'europe',runtimeSha:'b'.repeat(40),
    calculationVersion:process.env.AVTOCENA_CALCULATION_VERSION,effectiveInputsRechecked:true,currencies:['EUR','USD','RUB'],files,
    encyclopedia:{digest:encyclopedia.digest,indexSha256:files.find(file=>file.file.includes('calculation-v1')).sha256}};
  await fs.writeFile(path.join(contextDirectory,'RUNTIME_CONTEXT.json'),JSON.stringify(receipt));
  process.chdir(contextDirectory);resetCaches();
  const fxReceipt={version:1,market:'europe',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf,observedAt:pricingAsOf,
    rates:Object.fromEntries(quotes.map(quote=>[quote.currency,quote]))};
  const fxBatch=rates.importCatalogFxBatch({receipt:fxReceipt,receiptSha256:digest(fxReceipt)},digest(fxReceipt));
  let requests=0,writes=0,visitorReads=0,visitor=false;
  t.mock.method(globalThis,'fetch',async()=>{requests++;assert.fail('No provider or FX request is allowed');});
  const storage=data.getJsonStorage(),readJson=storage.readJson.bind(storage);
  t.mock.method(storage,'readJson',async(...args)=>{if(visitor){visitorReads++;assert.fail('Visitor cannot read mutable storage');}return readJson(...args);});
  for(const name of ['writeJson','putBinary','deleteJson','deleteBinary'])
    t.mock.method(storage,name,async()=>{writes++;assert.fail('No shared storage mutation');});
  const rows=Array.from({length:41},(_,index)=>europeSyntheticRow(String(41000000+index),{
    mark:'Audi',model:'A6',year:index===0?1900:index===1?null:2023,sub_title:'40 TDI S tronic',
    price_eur:index===2?null:30000+index*10,engine_type:'Дизель',body_type:'Седан',transmission:'automatic',drive_type:'front wheel drive',
    displacement_orig:'1968',displacement:'2.0',horse_power:'204',
    image_urls:JSON.stringify(index===40?[]:Array.from({length:3},(_,n)=>({url:`https://img.classistatic.de/api/v1/mo-prod/images/synthetic-${41000000+index}-${n}?rule=mo-1024`}))),
  }));
  t.mock.timers.setTime(Date.parse(START));
  const sourceFixture=europeFixture({pages:{1:{result:rows.slice(0,20),meta:{page:1,next_page:2}},
    2:{result:rows.slice(20),meta:{page:2,next_page:null}}}});
  const capture=await createEuropeSourceDiskCapture({identity:IDENTITY,directory:path.join(root,'captured-source')});
  const captured=await collectEuropeSource(sourceFixture.options({storage:capture.storage})),local=await capture.seal(captured);
  assert.deepEqual(sourceFixture.requestedPages(),[1,2]);sourceFixture.assertProtected();
  const objects=new Map();
  const privateStorage={async read(key){return objects.has(key)?Buffer.from(objects.get(key)):null;},
    async list(prefix){return [...objects.keys()].filter(key=>key.startsWith(prefix)).sort();},
    async create(key,bytes,condition){assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));}};
  const archived=await saveEuropeSourceArchive({identity:IDENTITY,local,storage:privateStorage,assertAuthority:async()=>true,
    clock:()=>START,deadlineAt:DEADLINE});
  const restored=await restoreEuropeSourceArchive({identity:IDENTITY,storage:privateStorage,outputDirectory:path.join(root,'restored-source'),
    expectedSourceReceiptSha256:captured.completeSha256,expectedReceiptSha256:archived.receiptSha256,
    assertAuthority:async()=>true,clock:()=>START,deadlineAt:DEADLINE});
  assert.equal(restored.local.sha256,local.sha256);
  const opened=await openEuropeSourceDisk({filename:restored.local.filename,expectedSha256:restored.local.sha256});
  const source=await openEuropeSavedSource({identity:IDENTITY,storage:opened.storage,now:()=>START});
  t.mock.timers.setTime(Date.parse(pricingAsOf));
  const prepareOffers=await createEuropeRuntimePricingAdapter({runtimeRoot,fxBatch,editorial,encyclopedia});
  const f=await europeGenerationFixture({outputDirectory:path.join(localRoot,'generations','gen_europe_47000000001_1'),rows,
    source,requireGallery:true,context:{receipt,receiptSha256:digest(receipt)},fxBatch,prepareOffers,
    semanticModels:[{make:'Audi',model:'A6',aliases:['А6'],makeAliases:[],popularityDecile:2}],
    createSemantics:semantics.createEuropeQuerySemantics,deliveryTariff:{version:delivery.DELIVERY_TARIFF_VERSION,
      quote:city=>delivery.quoteCityDelivery(city,'europe')}});
  const built=await rates.withCatalogFxBatch(fxBatch,()=>editorialModule.withCatalogEditorialSnapshot(editorial,()=>f.build()));
  assert.equal(built.manifest.rows,40);assert.equal(built.manifest.minimumYear,null);
  assert.equal(built.reconciliation.excludedRows,1);assert.equal(built.reconciliation.unknownYearRows,1);
  assert(built.reconciliation.pricedRows>0,JSON.stringify(built.reconciliation));
  assert(built.reconciliation.sellerOnlyRows>0);assert(built.reconciliation.unpricedRows>0);
  assert.equal(built.reconciliation.missingPhotoRows,0);assert.equal(built.reconciliation.cityPriceRows,40*built.manifest.cityKeys.length);
  await fs.writeFile(path.join(localRoot,'accepted.json'),JSON.stringify({version:1,kind:'europe-local-accepted-v1',market:'europe',
    current:{generationId:built.manifest.generationId,manifestSha256:built.manifestSha256},rollback:null}));
  process.env.CATALOG_EUROPE_LOCAL_ROOT=localRoot;visitor=true;
  const first=await reader.searchLocalEurope({market:'europe',pageSize:24}),second=await reader.searchLocalEurope({market:'europe',page:2,pageSize:24});
  assert.equal(first.total,40);assert.equal(first.items.length,24);assert.equal(second.items.length,16);
  const all=[...first.items,...second.items];assert.equal(new Set(all.map(row=>row.id)).size,40);
  assert.equal((await reader.searchLocalEurope({market:'europe',yearFrom:1886,yearTo:2014})).total,1);
  assert.equal((await reader.searchLocalEurope({market:'europe',yearTo:2014})).total,1,'unknown years never qualify for numeric ranges');
  assert.equal((await reader.searchLocalEurope({market:'europe',powerTo:160})).total,0,'unknown power never qualifies for a numeric range');
  assert.equal((await reader.searchLocalEurope({market:'europe',make:'Audi',model:'A6',powerFrom:200,powerTo:210})).total,40);
  const count=await reader.searchLocalEurope({market:'europe'},{countOnly:true});assert.equal(count.total,40);assert.equal(count.items.length,0);
  const cities=['Москва','Новокузнецк'];
  for(const city of cities){
    const list=await reader.searchLocalEurope({market:'europe',city,pageSize:48});assert.equal(list.total,40);
    for(const card of list.items){
      const full=(await reader.readLocalEuropeOffer(card.id,city)).offer;
      assert.equal(full.totalRub??null,card.totalRub??null);
      if(full.totalRub>0){assert.equal(full.powerHp,204);assert.equal(full.engineCc,1968);
        assert.equal(full.calculationSnapshot.breakdown.reduce((sum,line)=>sum+line.amountRub,0),full.totalRub);}
      assert.notEqual(full.powerHp,999);assert.notEqual(full.engineCc,9999);
    }
    const priced=list.items.find(row=>row.totalRub>0);assert(priced);
    const filtered=await reader.searchLocalEurope({market:'europe',city,budgetFrom:priced.totalRub,budgetTo:priced.totalRub,pageSize:48});
    assert(filtered.items.some(row=>row.id===priced.id));assert(filtered.items.every(row=>row.totalRub===priced.totalRub));
    for(const sort of ['totalRub','totalRubDesc']){
      const sorted=await reader.searchLocalEurope({market:'europe',city,hasPrice:'yes',sort,pageSize:48});
      const numbers=sorted.items.map(row=>row.totalRub);assert(numbers.length>0);
      assert.deepEqual(numbers,[...numbers].sort((a,b)=>sort==='totalRub'?a-b:b-a));
    }
  }
  assert.equal((await reader.readLocalEuropeOffer(europeOfferId('41000000'))).offer.year,1900);
  assert.equal((await reader.readLocalEuropeOffer(europeOfferId('41000001'))).offer.year,0);
  assert.equal((await reader.readLocalEuropeOffer(europeOfferId('41000002'))).offer.totalRub,null);
  const warm=await reader.searchLocalEurope({market:'europe',pageSize:24});assert.deepEqual(warm.items,first.items);
  await reader.resetLocalEuropeReaderForTests();
  t.mock.timers.setTime(Date.parse(pricingAsOf)+60*86400000);
  const expired=await reader.searchLocalEurope({market:'europe',pageSize:24});assert.deepEqual(expired.items,first.items);
  assert.equal(expired.preparedEurope.pricingAsOf,pricingAsOf,'a read never makes the saved price context fresh');
  assert.equal(requests,0);assert.equal(writes,0);assert.equal(visitorReads,0);
  assert.equal(typeof worker.applyPreparedEuropeCityPatch,'function');
  process.stdout.write(JSON.stringify({kind:'europe-runtime-integration-evidence-v1',synthetic:true,rows:built.manifest.rows,
    minimumYear:built.manifest.minimumYear,pricedRows:built.reconciliation.pricedRows,sellerOnlyRows:built.reconciliation.sellerOnlyRows,
    unpricedRows:built.reconciliation.unpricedRows,unknownYearRows:built.reconciliation.unknownYearRows,
    cityCount:built.manifest.cityKeys.length,cityPriceRows:built.reconciliation.cityPriceRows,
    sourcePages:source.complete.pages,providerAndFxRequests:requests,sharedWrites:writes,visitorMutableReads:visitorReads,
    fullLedgerCityAgreement:true,filtersAndSort:true,coldWarmExpiredPreserved:true})+'\n');
});

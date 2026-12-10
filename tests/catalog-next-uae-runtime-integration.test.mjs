import {UAE_FREIGHT_PRICING,verifyUaeFreightLedger} from '../scripts/catalog-next/uae-logistics-reprice.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {uaeGenerationFixture,uaeSyntheticRow} from './fixtures/catalog-next-uae-generation-fixture.mjs';
import {uaeFixture,IDENTITY,START,DEADLINE} from './fixtures/catalog-next-uae-source-fixture.mjs';
import {createUaeRuntimePricingAdapter} from '../scripts/catalog-next/uae-runtime-pricing-adapter.mjs';
import {collectUaeSource,openUaeSavedSource} from '../scripts/catalog-next/uae-intake.mjs';
import {createUaeSourceDiskCapture,openUaeSourceDisk} from '../scripts/catalog-next/uae-source-disk.mjs';
import {saveUaeSourceArchive,restoreUaeSourceArchive} from '../scripts/catalog-next/uae-source-archive.mjs';
import {uaeOfferId} from '../scripts/catalog-next/uae-offer.mjs';

const runtimeRoot=process.env.UAE_TEST_RUNTIME_ROOT;
const expectedLogisticsUsd=Number(process.env.UAE_EXPECTED_LOGISTICS_USD||0);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=value=>hash(JSON.stringify(value));

test('complete saved UAE source becomes real all-years priced city indexes consumed without supplier, FX or mutable storage reads',
  {skip:!runtimeRoot},async t=>{
  assert(path.isAbsolute(runtimeRoot));
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'uae-runtime-integration-'));
  const contextDirectory=path.join(root,'context'),localRoot=path.join(root,'local');
  await fs.mkdir(contextDirectory);await fs.mkdir(path.join(localRoot,'generations'),{recursive:true});
  const previousCwd=process.cwd(),keys=['JSON_STORAGE_DRIVER','CATALOG_LIVE_RATE_DISABLED','AVTOCENA_CALCULATION_VERSION',
    'CATALOG_UAE_LOCAL_ROOT','AUTH_SECRET','CATALOG_PHOTO_PROXY'];
  const previous=keys.map(key=>process.env[key]);let reset=async()=>{};
  t.after(async()=>{await reset();process.chdir(previousCwd);keys.forEach((key,index)=>{
    if(previous[index]===undefined)delete process.env[key];else process.env[key]=previous[index];
  });await fs.rm(root,{recursive:true,force:true});});
  process.env.JSON_STORAGE_DRIVER='local';process.env.CATALOG_LIVE_RATE_DISABLED='1';
  process.env.AUTH_SECRET='synthetic-uae-photo-integration-secret';process.env.CATALOG_PHOTO_PROXY='1';
  process.env.AVTOCENA_CALCULATION_VERSION='c'.repeat(64);delete process.env.CATALOG_UAE_LOCAL_ROOT;
  const fromRuntime=relative=>import(pathToFileURL(path.join(runtimeRoot,relative)).href);
  await fromRuntime('tests/helpers/server-only-hook.mjs');
  const [rates,editorialModule,encyclopediaModule,data,markets,reader,semantics,delivery,worker]=await Promise.all([
    fromRuntime('apps/web/lib/catalog/rates.ts'),fromRuntime('apps/web/lib/catalog/editorial.ts'),
    fromRuntime('apps/web/lib/encyclopedia/calculation-index.ts'),fromRuntime('apps/web/lib/data.ts'),
    fromRuntime('apps/web/lib/effective-market-settings.ts'),fromRuntime('apps/web/lib/catalog/uae-local-reader.ts'),
    fromRuntime('scripts/catalog-next/uae-query-semantics.mjs'),fromRuntime('apps/web/lib/catalog/city-delivery.ts'),
    fromRuntime('scripts/catalog-next/uae-pricing-worker-prices.mjs'),
  ]);
  const resetCaches=()=>{rates.resetCatalogRateCache();editorialModule.resetCatalogEditorialCache();
    encyclopediaModule.resetCalculationIndexForTests();markets.invalidateEffectiveMarketsCache();};
  reset=async()=>{await reader.resetLocalUaeReaderForTests();resetCaches();};
  const pricingAsOf='2026-12-03T06:30:00.000Z';t.mock.timers.enable({apis:['Date'],now:Date.parse(pricingAsOf)});
  const editorial={revision:'uae-integration-fixture',entries:{}};
  // Explicit synthetic owner-approved reference. Supplier engine/power fields
  // below deliberately conflict and must never become technical authority.
  const variant={id:'fixture-variant',year:2023,trim:'40 TDI S tronic',status:'observed',markets:['europe'],
    fuel:'diesel',powertrainKind:'combustion',engineCc:1968,powerHp:204,powerKw:150,
    transmission:'automatic',drive:'fwd',bodyType:'sedan'};
  const models={[encyclopediaModule.modelKey('Audi','A6')]:encyclopediaModule.compileModelFacts({
    id:'fixture-model',make:'Audi',model:'A6',revision:'fixture',variants:[variant],
  })};
  const encyclopedia={version:1,models,digest:encyclopediaModule.checksum(models),manifestDigest:'fixture',createdAt:pricingAsOf};
  const quotes=Object.entries({AED:25,USD:85,EUR:95,RUB:1}).map(([currency,cbrRate])=>({currency,cbrRate,nominal:1,
    effectiveRate:cbrRate,rateDate:'2026-12-03',rateSource:'cbr',fetchedAt:pricingAsOf}));
  const values={'data/markets/markets.json':[{id:'uae',versions:[]}],'data/fees/exchange-rates.json':{rates:quotes},
    'data/catalog-editorial/current.json':editorial,'data/knowledge/encyclopedia/calculation-v1.json':encyclopedia};
  const files=[];
  for(const [file,value] of Object.entries(values)){
    const bytes=Buffer.from(JSON.stringify(value)),filename=path.join(contextDirectory,file);
    await fs.mkdir(path.dirname(filename),{recursive:true});await fs.writeFile(filename,bytes);files.push({file,bytes:bytes.length,sha256:hash(bytes)});
  }
  const receipt={version:1,kind:'uae-verified-pricing-context-v1',market:'uae',runtimeSha:expectedLogisticsUsd===4000?UAE_FREIGHT_PRICING:'b'.repeat(40),
    calculationVersion:process.env.AVTOCENA_CALCULATION_VERSION,effectiveInputsRechecked:true,currencies:['AED','EUR','USD','RUB'],files,
    encyclopedia:{digest:encyclopedia.digest,indexSha256:files.find(file=>file.file.includes('calculation-v1')).sha256}};
  await fs.writeFile(path.join(contextDirectory,'RUNTIME_CONTEXT.json'),JSON.stringify(receipt));
  process.chdir(contextDirectory);resetCaches();
  const fxReceipt={version:1,market:'uae',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf,observedAt:pricingAsOf,
    rates:Object.fromEntries(quotes.map(quote=>[quote.currency,quote]))};
  const fxBatch=rates.importCatalogFxBatch({receipt:fxReceipt,receiptSha256:digest(fxReceipt)},digest(fxReceipt));
  let requests=0,writes=0,visitorReads=0,visitor=false;
  t.mock.method(globalThis,'fetch',async()=>{requests++;assert.fail('No provider or FX request is allowed');});
  const storage=data.getJsonStorage(),readJson=storage.readJson.bind(storage);
  t.mock.method(storage,'readJson',async(...args)=>{if(visitor){visitorReads++;assert.fail('Visitor cannot read mutable storage');}return readJson(...args);});
  for(const name of ['writeJson','putBinary','deleteJson','deleteBinary'])
    t.mock.method(storage,name,async()=>{writes++;assert.fail('No shared storage mutation');});
  const rows=Array.from({length:40},(_,index)=>uaeSyntheticRow(String(41000000+index),{
    mark:'Audi',model:'A6',year:index===0?1900:index===1?null:2023,configuration:'40 TDI S tronic',
    price:index===2?null:60000+index*10,engine_type:'Дизель',body_type:'Седан',transmission_type:'Автомат',drive_type:'Передний',
    displacement_cc:9999,power:999,power_ice_hp:999,
    images:index===3?[]:[`https://www.dubicars.com/images/abcdef/w_1200x675/synthetic/${41000000+index}.jpg`],
  }));
  t.mock.timers.setTime(Date.parse(START));
  const sourceFixture=uaeFixture({pages:{1:{result:rows.slice(0,20),meta:{page:1,next_page:2}},
    2:{result:rows.slice(20),meta:{page:2,next_page:null}}}});
  const capture=await createUaeSourceDiskCapture({identity:IDENTITY,directory:path.join(root,'captured-source')});
  const captured=await collectUaeSource(sourceFixture.options({storage:capture.storage})),local=await capture.seal(captured);
  assert.deepEqual(sourceFixture.requestedPages(),[1,2]);sourceFixture.assertProtected();
  const objects=new Map();
  const privateStorage={async read(key){return objects.has(key)?Buffer.from(objects.get(key)):null;},
    async list(prefix){return [...objects.keys()].filter(key=>key.startsWith(prefix)).sort();},
    async create(key,bytes,condition){assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));}};
  const archived=await saveUaeSourceArchive({identity:IDENTITY,local,storage:privateStorage,assertAuthority:async()=>true,
    clock:()=>START,deadlineAt:DEADLINE});
  const restored=await restoreUaeSourceArchive({identity:IDENTITY,storage:privateStorage,outputDirectory:path.join(root,'restored-source'),
    expectedSourceReceiptSha256:captured.completeSha256,expectedReceiptSha256:archived.receiptSha256,
    assertAuthority:async()=>true,clock:()=>START,deadlineAt:DEADLINE});
  assert.equal(restored.local.sha256,local.sha256);
  const opened=await openUaeSourceDisk({filename:restored.local.filename,expectedSha256:restored.local.sha256});
  const source=await openUaeSavedSource({identity:IDENTITY,storage:opened.storage,now:()=>START});
  t.mock.timers.setTime(Date.parse(pricingAsOf));
  const prepareOffers=await createUaeRuntimePricingAdapter({runtimeRoot,fxBatch,editorial,encyclopedia});
  const f=await uaeGenerationFixture({outputDirectory:path.join(localRoot,'generations','gen_uae_47000000001_1'),rows,
    source,context:{receipt,receiptSha256:digest(receipt)},fxBatch,prepareOffers,
    semanticModels:[{make:'Audi',model:'A6',aliases:['А6'],makeAliases:[],popularityDecile:2}],
    createSemantics:semantics.createUaeQuerySemantics,deliveryTariff:{version:delivery.DELIVERY_TARIFF_VERSION,
      quote:city=>delivery.quoteCityDelivery(city,'uae')}});
  const built=await rates.withCatalogFxBatch(fxBatch,()=>editorialModule.withCatalogEditorialSnapshot(editorial,()=>f.build()));
  if (expectedLogisticsUsd===4000) {
    const audit=await verifyUaeFreightLedger({manifest:built.manifest,files:{
      'FX_RECEIPT.json':built.paths.fx,'details.sqlite':built.paths.details}});
    assert.equal(audit.logisticsRub,340000);
    assert.equal(audit.differenceAtSameRateRub,85000);
    assert.equal(audit.pricedRows,built.reconciliation.pricedRows);
  }
  assert.equal(built.manifest.rows,40);assert.equal(built.manifest.minimumYear,null);
  assert.equal(built.reconciliation.excludedRows,0);assert.equal(built.reconciliation.unknownYearRows,1);
  assert(built.reconciliation.pricedRows>0,JSON.stringify(built.reconciliation));
  assert(built.reconciliation.sellerOnlyRows>0);assert(built.reconciliation.unpricedRows>0);
  assert.equal(built.reconciliation.missingPhotoRows,1);assert.equal(built.reconciliation.cityPriceRows,40*built.manifest.cityKeys.length);
  await fs.writeFile(path.join(localRoot,'accepted.json'),JSON.stringify({version:1,kind:'uae-local-accepted-v1',market:'uae',
    current:{generationId:built.manifest.generationId,manifestSha256:built.manifestSha256},rollback:null}));
  process.env.CATALOG_UAE_LOCAL_ROOT=localRoot;visitor=true;
  const first=await reader.searchLocalUae({market:'uae',pageSize:24}),second=await reader.searchLocalUae({market:'uae',page:2,pageSize:24});
  assert.equal(first.total,40);assert.equal(first.items.length,24);assert.equal(second.items.length,16);
  const all=[...first.items,...second.items];assert.equal(new Set(all.map(row=>row.id)).size,40);
  assert.equal((await reader.searchLocalUae({market:'uae',yearFrom:1886,yearTo:2014})).total,1);
  assert.equal((await reader.searchLocalUae({market:'uae',yearTo:2014})).total,1,'unknown years never qualify for numeric ranges');
  assert.equal((await reader.searchLocalUae({market:'uae',powerTo:160})).total,0,'unknown power never qualifies for a numeric range');
  assert.equal((await reader.searchLocalUae({market:'uae',make:'Audi',model:'A6',powerFrom:200,powerTo:210})).total,38);
  const count=await reader.searchLocalUae({market:'uae'},{countOnly:true});assert.equal(count.total,40);assert.equal(count.items.length,0);
  const cities=['Москва','Новокузнецк'];
  for(const city of cities){
    const list=await reader.searchLocalUae({market:'uae',city,pageSize:48});assert.equal(list.total,40);
    for(const card of list.items){
      const full=(await reader.readLocalUaeOffer(card.id,city)).offer;
      assert.equal(full.totalRub??null,card.totalRub??null);
      if(full.totalRub>0){assert.equal(full.powerHp,204);assert.equal(full.engineCc,1968);
        if (expectedLogisticsUsd) {
          const logistics=full.calculationSnapshot.breakdown.filter(line=>line.id==='logistics');
          assert.equal(logistics.length,1);
          assert.equal(logistics[0].amountRub,Math.round(expectedLogisticsUsd * fxReceipt.rates.USD.effectiveRate));
          assert.equal(full.calculationSnapshot.marketConfig.logisticsUsd,expectedLogisticsUsd);
        }
        assert.equal(full.calculationSnapshot.breakdown.reduce((sum,line)=>sum+line.amountRub,0),full.totalRub);}
      assert.notEqual(full.powerHp,999);assert.notEqual(full.engineCc,9999);
    }
    const priced=list.items.find(row=>row.totalRub>0);assert(priced);
    const filtered=await reader.searchLocalUae({market:'uae',city,budgetFrom:priced.totalRub,budgetTo:priced.totalRub,pageSize:48});
    assert(filtered.items.some(row=>row.id===priced.id));assert(filtered.items.every(row=>row.totalRub===priced.totalRub));
    for(const sort of ['totalRub','totalRubDesc']){
      const sorted=await reader.searchLocalUae({market:'uae',city,hasPrice:'yes',sort,pageSize:48});
      const numbers=sorted.items.map(row=>row.totalRub);assert(numbers.length>0);
      assert.deepEqual(numbers,[...numbers].sort((a,b)=>sort==='totalRub'?a-b:b-a));
    }
  }
  assert.equal((await reader.readLocalUaeOffer(uaeOfferId('41000000'))).offer.year,1900);
  assert.equal((await reader.readLocalUaeOffer(uaeOfferId('41000001'))).offer.year,0);
  assert.equal((await reader.readLocalUaeOffer(uaeOfferId('41000002'))).offer.totalRub,null);
  const warm=await reader.searchLocalUae({market:'uae',pageSize:24});assert.deepEqual(warm.items,first.items);
  await reader.resetLocalUaeReaderForTests();
  t.mock.timers.setTime(Date.parse(pricingAsOf)+60*86400000);
  const expired=await reader.searchLocalUae({market:'uae',pageSize:24});assert.deepEqual(expired.items,first.items);
  assert.equal(expired.preparedUae.pricingAsOf,pricingAsOf,'a read never makes the saved price context fresh');
  assert.equal(requests,0);assert.equal(writes,0);assert.equal(visitorReads,0);
  assert.equal(typeof worker.applyPreparedUaeCityPatch,'function');
  process.stdout.write(JSON.stringify({kind:'uae-runtime-integration-evidence-v1',synthetic:true,rows:built.manifest.rows,
    minimumYear:built.manifest.minimumYear,pricedRows:built.reconciliation.pricedRows,sellerOnlyRows:built.reconciliation.sellerOnlyRows,
    unpricedRows:built.reconciliation.unpricedRows,unknownYearRows:built.reconciliation.unknownYearRows,
    cityCount:built.manifest.cityKeys.length,cityPriceRows:built.reconciliation.cityPriceRows,
    sourcePages:source.complete.pages,providerAndFxRequests:requests,sharedWrites:writes,visitorMutableReads:visitorReads,
    expectedLogisticsUsd,fullLedgerCityAgreement:true,filtersAndSort:true,coldWarmExpiredPreserved:true})+'\n');
});

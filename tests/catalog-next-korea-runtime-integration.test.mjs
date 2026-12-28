import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {koreaGenerationFixture,koreaSyntheticRow} from './fixtures/catalog-next-korea-generation-fixture.mjs';
import {koreaFixture,IDENTITY,START,DEADLINE} from './fixtures/catalog-next-korea-source-fixture.mjs';
import {createKoreaRuntimePricingAdapter} from '../scripts/catalog-next/korea-runtime-pricing-adapter.mjs';
import {collectKoreaSource,openKoreaSavedSource} from '../scripts/catalog-next/korea-intake.mjs';
import {createKoreaSourceDiskCapture,openKoreaSourceDisk} from '../scripts/catalog-next/korea-source-disk.mjs';
import {saveKoreaSourceArchive,restoreKoreaSourceArchive} from '../scripts/catalog-next/korea-source-archive.mjs';
import {checkedKoreaLiveSearch,checkedKoreaLiveReport} from '../scripts/catalog-next/korea-local-live.mjs';

const runtimeRoot=process.env.KOREA_TEST_RUNTIME_ROOT;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=value=>hash(JSON.stringify(value));

test('packed local source restores all reports into a real 40-row Korea generation consumed unchanged by its runtime reader',
  {skip:!runtimeRoot},async t=>{
  assert(path.isAbsolute(runtimeRoot));
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'korea-runtime-integration-'));
  const contextDirectory=path.join(root,'context'),localRoot=path.join(root,'local');
  await fs.mkdir(contextDirectory);await fs.mkdir(path.join(localRoot,'generations'),{recursive:true});
  const previousCwd=process.cwd(),keys=['JSON_STORAGE_DRIVER','CATALOG_LIVE_RATE_DISABLED','AVTOCENA_CALCULATION_VERSION','CATALOG_KOREA_LOCAL_ROOT',
    'AUTH_SECRET','CATALOG_PHOTO_PROXY'];
  const previous=keys.map(key=>process.env[key]);let reset=async()=>{};
  t.after(async()=>{
    await reset();process.chdir(previousCwd);
    keys.forEach((key,index)=>{if(previous[index]===undefined)delete process.env[key];else process.env[key]=previous[index];});
    await fs.rm(root,{recursive:true,force:true});
  });
  process.env.JSON_STORAGE_DRIVER='local';process.env.CATALOG_LIVE_RATE_DISABLED='1';
  process.env.AUTH_SECRET='synthetic-korea-photo-integration-secret';process.env.CATALOG_PHOTO_PROXY='1';
  process.env.AVTOCENA_CALCULATION_VERSION='c'.repeat(64);delete process.env.CATALOG_KOREA_LOCAL_ROOT;
  const fromRuntime=relative=>import(pathToFileURL(path.join(runtimeRoot,relative)).href);
  await fromRuntime('tests/helpers/server-only-hook.mjs');
  const [rates,editorialModule,encyclopediaModule,data,markets,reader,callbacks,cards,reports]=await Promise.all([
    fromRuntime('apps/web/lib/catalog/rates.ts'),fromRuntime('apps/web/lib/catalog/editorial.ts'),
    fromRuntime('apps/web/lib/encyclopedia/calculation-index.ts'),fromRuntime('apps/web/lib/data.ts'),
    fromRuntime('apps/web/lib/effective-market-settings.ts'),fromRuntime('apps/web/lib/catalog/korea-local-reader.ts'),
    fromRuntime('tests/helpers/korea-local-reader-fixture.mjs'),fromRuntime('apps/web/lib/catalog/card-city-delivery.ts'),
    fromRuntime('apps/web/app/api/catalog/korea-report/paid-report-reader.ts'),
  ]);
  const resetCaches=()=>{rates.resetCatalogRateCache();editorialModule.resetCatalogEditorialCache();
    encyclopediaModule.resetCalculationIndexForTests();markets.invalidateEffectiveMarketsCache();};
  reset=async()=>{await reader.resetLocalKoreaReaderForTests();resetCaches();};
  const pricingAsOf='2026-12-03T06:30:00.000Z';
  t.mock.timers.enable({apis:['Date'],now:Date.parse(pricingAsOf)});
  const editorial={revision:'korea-integration-fixture',entries:{}},models={};
  const encyclopedia={version:1,models,digest:encyclopediaModule.checksum(models),manifestDigest:'fixture',createdAt:pricingAsOf};
  const quotes=Object.entries({KRW:0.065,USD:85,EUR:95,RUB:1}).map(([currency,cbrRate])=>({currency,cbrRate,nominal:1,
    effectiveRate:cbrRate,rateDate:'2026-12-03',rateSource:'cbr',fetchedAt:pricingAsOf}));
  const values={
    'data/markets/markets.json':[{id:'korea',versions:[]}],
    'data/fees/exchange-rates.json':{rates:quotes},
    'data/catalog-editorial/current.json':editorial,
    'data/knowledge/encyclopedia/calculation-v1.json':encyclopedia,
  };
  const files=[];
  for(const [file,value] of Object.entries(values)){
    const bytes=Buffer.from(JSON.stringify(value)),filename=path.join(contextDirectory,file);
    await fs.mkdir(path.dirname(filename),{recursive:true});await fs.writeFile(filename,bytes);
    files.push({file,bytes:bytes.length,sha256:hash(bytes)});
  }
  const receipt={version:1,kind:'korea-verified-pricing-context-v1',market:'korea',runtimeSha:'b'.repeat(40),
    calculationVersion:process.env.AVTOCENA_CALCULATION_VERSION,effectiveInputsRechecked:true,currencies:['KRW','EUR','USD','RUB'],files,
    encyclopedia:{digest:encyclopedia.digest,indexSha256:files.find(file=>file.file.includes('calculation-v1')).sha256}};
  await fs.writeFile(path.join(contextDirectory,'RUNTIME_CONTEXT.json'),JSON.stringify(receipt));
  process.chdir(contextDirectory);resetCaches();
  const fxReceipt={version:1,market:'korea',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf,observedAt:pricingAsOf,
    rates:Object.fromEntries(quotes.map(quote=>[quote.currency,quote]))};
  const fxBatch=rates.importCatalogFxBatch({receipt:fxReceipt,receiptSha256:digest(fxReceipt)},digest(fxReceipt));
  if (process.env.KOREA_TEST_PRICING_REPAIR === '1') {
    const {safePublicPricing}=await fromRuntime('apps/web/lib/catalog/safe-public-pricing.ts');
    const {freezeKoreaPriceBatch}=await fromRuntime('scripts/catalog-next/korea-pricing-worker-prices.mjs');
    const offer={id:'0'.repeat(24), market:'korea', sourceId:'encar_direct', sourceOfferId:'41000099',
      status:'active', make:'Hyundai', model:'Avante', sourceTitle:'Hyundai Avante Hybrid',
      year:2023, fuel:'petrol', powertrainKind:'combustion', updatedAt:pricingAsOf,
      sourcePrice:null, sourceCurrency:'KRW', catalogPricingMode:'seller', photoUrls:[]};
    const safe=safePublicPricing(offer);
    assert.equal(safe.catalogPricingMode,'seller');
    assert.equal(safe.powertrainKind,'other_hybrid');
    assert.equal(safe.calculationSnapshot.currencyRate,undefined);
    const [prepared]=await rates.withCatalogFxBatch(fxBatch,()=>editorialModule.withCatalogEditorialSnapshot(
      editorial,()=>freezeKoreaPriceBatch([offer],fxBatch)));
    assert.equal(prepared.priceState,'unpriced');
    assert.equal(prepared.full.totalRub,null);
    assert.equal(prepared.full.calculationSnapshot.currencyRate,undefined);
    const malformed={...offer,calculationSnapshot:{currencyRate:{}}};
    await assert.rejects(rates.withCatalogFxBatch(fxBatch,()=>editorialModule.withCatalogEditorialSnapshot(
      editorial,()=>freezeKoreaPriceBatch([malformed],fxBatch))),/korea_pricing_unsealed_rate/);
  }
  let requests=0,writes=0,visitorReads=0,visitor=false;
  t.mock.method(globalThis,'fetch',async()=>{requests++;assert.fail('No live provider or FX request is allowed');});
  const storage=data.getJsonStorage(),readJson=storage.readJson.bind(storage);
  t.mock.method(storage,'readJson',async(...args)=>{
    if(visitor){visitorReads++;assert.fail('Visitor must not read mutable storage');}return readJson(...args);
  });
  for(const name of ['writeJson','putBinary','deleteJson','deleteBinary'])
    t.mock.method(storage,name,async()=>{writes++;assert.fail('Preparation cannot write shared catalog storage');});
  const photoUrls=id=>Array.from({length:5},(_,index)=>`https://ci.encar.com/carpicture04/pic4100/${id}_${String(index+1).padStart(3,'0')}.jpg`);
  const rows=Array.from({length:40},(_,index)=>koreaSyntheticRow(String(41000000+index),{
    year:2015+index%10,year_month:`${2015+index%10}-01`,
    ...(index===0?{price:500000}:{}),
    ...(index===1?{power:null,power_ice_hp:null}:{}),
    photos:index===38?null:index===39?['https://ci.encar.com/99999999_001.jpg','https://foreign.example/41000039_001.jpg']
      :[...photoUrls(String(41000000+index)),photoUrls(String(41000000+index))[0],
        'https://ci.encar.com/99999999_001.jpg',`https://foreign.example/${41000000+index}_001.jpg`],
    history:{own_damage_count:0,own_damage_cost_won:0,other_damage_count:2,other_damage_cost_won:5404724,flood_partial_loss_count:null},
    inspection:{accident:false,simple_repair:true,engine_code:'SYNTHETIC'},diagnosis:null,
  }));
  // Capture and archive share the source fixture's clock. Pricing below resumes
  // its original pinned time and still uses the actual runtime formulas.
  t.mock.timers.setTime(Date.parse(START));
  const sourceFixture=koreaFixture({pages:{
    1:{result:rows.slice(0,20),meta:{page:1,next_page:2}},
    2:{result:rows.slice(20),meta:{page:2,next_page:null}},
  }});
  const capture=await createKoreaSourceDiskCapture({identity:IDENTITY,directory:path.join(root,'captured-source')});
  const captured=await collectKoreaSource(sourceFixture.options({storage:capture.storage}));
  const local=await capture.seal(captured);
  assert.deepEqual(sourceFixture.requestedPages(),[1,2]);
  assert.equal(sourceFixture.writes().length,0);sourceFixture.assertProtected();
  const privateObjects=new Map(),creates=[];
  const packedKey=key=>assert.match(key,new RegExp('^'+sourceFixture.root+'(?:PACKED_COMPLETE\\.json|packed/[0-9]+\\.(?:gz|bin))$'));
  const privateStorage={
    async read(key){packedKey(key);return privateObjects.has(key)?Buffer.from(privateObjects.get(key)):null;},
    async list(prefix){assert.equal(prefix,sourceFixture.root);return [...privateObjects.keys()].sort();},
    async create(key,bytes,condition){
      packedKey(key);assert.deepEqual(condition,{ifNoneMatch:'*'});assert.ok(bytes instanceof Uint8Array);
      assert.equal(privateObjects.has(key),false,'Packed source must never overwrite an object');
      creates.push(key);privateObjects.set(key,Buffer.from(bytes));
    },
  };
  let sourceAuthorityChecks=0;
  const assertSourceAuthority=async()=>{sourceAuthorityChecks++;return true;};
  const archived=await saveKoreaSourceArchive({identity:IDENTITY,local,storage:privateStorage,
    assertAuthority:assertSourceAuthority,clock:()=>START,deadlineAt:DEADLINE});
  assert.equal(archived.sourceReceiptSha256,captured.completeSha256);
  assert.equal(privateObjects.size,2);assert.equal(archived.physicalObjects.length,2);
  assert.equal(creates.at(-1),sourceFixture.root+'PACKED_COMPLETE.json');
  const restored=await restoreKoreaSourceArchive({identity:IDENTITY,storage:privateStorage,
    outputDirectory:path.join(root,'restored-source'),expectedSourceReceiptSha256:captured.completeSha256,
    expectedReceiptSha256:archived.receiptSha256,assertAuthority:assertSourceAuthority,clock:()=>START,deadlineAt:DEADLINE});
  assert(sourceAuthorityChecks>0);assert.notEqual(restored.local.filename,local.filename);
  assert.equal(restored.local.sha256,local.sha256);
  const opened=await openKoreaSourceDisk({filename:restored.local.filename,expectedSha256:restored.local.sha256});
  const restoredSource=await openKoreaSavedSource({identity:IDENTITY,storage:opened.storage,now:()=>START});
  assert.equal(restoredSource.receiptSha256,captured.completeSha256);
  assert.equal(restoredSource.complete.count,40);assert.equal(restoredSource.complete.pages,2);
  const restoredRows=[];for await(const row of restoredSource.rows())restoredRows.push(row);
  assert.deepEqual(restoredRows,rows,'Packing must preserve every raw photo, history, inspection and diagnosis value');
  t.mock.timers.setTime(Date.parse(pricingAsOf));
  const prepareOffers=await createKoreaRuntimePricingAdapter({runtimeRoot,fxBatch,editorial,encyclopedia});
  const fixture=await koreaGenerationFixture({outputDirectory:path.join(localRoot,'generations','gen_korea_47000000001_1'),rows,
    source:restoredSource,context:{receipt,receiptSha256:digest(receipt)},fxBatch,prepareOffers,
    semanticModels:[{make:'Hyundai',model:'Avante',aliases:['Аванте'],makeAliases:[],popularityDecile:2}],
    ...callbacks.runtimeKoreaGenerationCallbacks()});
  assert.equal(fixture.args.source,restoredSource);
  assert.notEqual(restoredSource.receiptSha256,fixture.source.receiptSha256,'Generation must consume the restored two-page source');
  const built=await rates.withCatalogFxBatch(fxBatch,()=>editorialModule.withCatalogEditorialSnapshot(editorial,()=>fixture.build()));
  assert.equal(built.reconciliation.sourceRows,40);assert.equal(built.reconciliation.admittedRows,40);
  assert(built.reconciliation.sellerOnlyRows>=2);
  assert.equal(built.reconciliation.sellerStatusVerifiedRows,built.reconciliation.sellerOnlyRows);
  assert.equal(built.manifest.reconciliation.sellerStatusVerifiedRows,built.reconciliation.sellerOnlyRows);
  assert.equal(built.reconciliation.missingPhotoRows,2,'only genuine missing/invalid-only photo rows count as missing');
  assert.equal(built.reconciliation.sourceApiCalls,0);assert.equal(built.queryIndex.rows,40);
  assert.equal(built.manifest.calculationVersion,receipt.calculationVersion);
  assert.equal(built.manifest.source.receiptSha256,restoredSource.receiptSha256);
  assert.equal(built.manifest.sourceObservedAt,fixture.source.sourceObservedAt);
  const generatedPath=path.join(localRoot,'generations',built.manifest.generationId);
  if(generatedPath!==fixture.args.outputDirectory)await fs.rename(fixture.args.outputDirectory,generatedPath);
  await callbacks.acceptKoreaFixture(localRoot,{generationId:built.manifest.generationId,manifestSha256:built.manifestSha256});
  process.env.CATALOG_KOREA_LOCAL_ROOT=localRoot;
  process.env.AVTOCENA_CALCULATION_VERSION='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90';
  visitor=true;
  const first=await reader.searchLocalKorea({market:'korea',pageSize:24}),second=await reader.searchLocalKorea({market:'korea',page:2,pageSize:24});
  assert.equal(first.total,40);assert.equal(first.items.length,24);assert.equal(second.items.length,16);
  const checkedList={ok:true,...await reader.searchLocalKorea({market:'korea',city:'Новокузнецк',pageSize:24})};
  assert.equal(checkedList.preparedKorea.sourceObservedAt,fixture.source.sourceObservedAt);
  assert(checkedList.items.every(row=>!Object.hasOwn(row,'sourceOfferId')),
    'The runtime list projection keeps the saved supplier lot in the detail DTO only');
  assert.equal(checkedKoreaLiveSearch(checkedList,{generationId:built.manifest.generationId,
    manifestSha256:built.manifestSha256}),checkedList);
  const allItems=[...first.items,...second.items];assert.equal(new Set(allItems.map(row=>row.id)).size,40);
  assert.equal(allItems.filter(row=>row.cardImageUrl).length,38);
  const [sellerModule,priorityModule,storageModule]=await Promise.all([
    fromRuntime('apps/web/lib/catalog/seller-price-contract.ts'),fromRuntime('apps/web/lib/catalog/public-priority.ts'),
    fromRuntime('apps/web/lib/catalog/storage.ts')]);
  // A completed calculation can still fail the existing public price gate.
  // Its saved seller fallback must remain renderable, just like missing power.
  for(const lot of ['41000000','41000001']){
    const id=hash('encar_direct:'+lot).slice(0,24),list=allItems.find(row=>row.id===id);
    assert(list);const full=(await reader.readLocalKoreaOffer(id)).offer,dto=storageModule.publicOffer(full);
    for(const row of [full,list,dto]){
      assert.equal(row.catalogPricingMode,'seller');assert.equal(row.totalRub,null);
      assert.equal(row.calculationStatus,'needs_data');assert.equal(sellerModule.isSellerPricedOffer(row),true);
    }
    assert.equal(priorityModule.catalogOfferVisibleRub(list),0);
    assert.equal(storageModule.projectionCanRenderCard(list),true);
    if(lot==='41000000'){
      assert.equal(full.sourcePrice,500000);assert.equal(full.sellerPriceRub,32500);
      const calculatedTotal=(full.calculationSnapshot?.breakdown||[]).reduce((sum,line)=>sum+line.amountRub,0);
      assert.equal(calculatedTotal,1040914);
      assert.equal(priorityModule.catalogPublicEconomicRejectionReason({...full,catalogPricingMode:undefined,
        sellerPriceRub:undefined,calculationStatus:'estimated',totalRub:calculatedTotal}),'total_to_car_price_ratio');
    }
  }
  const normal=(await reader.readLocalKoreaOffer(hash('encar_direct:41000002').slice(0,24))).offer;
  assert.equal(normal.calculationStatus,'estimated');assert.equal(normal.totalRub,1814532);
  assert.equal(priorityModule.catalogOfferVisibleRub(normal),1814532);
  assert.equal(storageModule.projectionCanRenderCard(allItems.find(row=>row.id===normal.id)),true);
  for(const item of allItems){
    const full=(await reader.readLocalKoreaOffer(item.id)).offer,hasPhotos=Number(full.sourceOfferId)<41000038;
    assert.equal(full.images.length,hasPhotos?5:0);
    assert.equal(full.operational.photoIdentityVerified,hasPhotos);assert.equal(full.operational.exactPhotos,hasPhotos);
    assert.equal(full.operational.galleryImageCount,hasPhotos?5:0);
    if(hasPhotos){
      assert.deepEqual(full.images.map(image=>image.url),photoUrls(full.sourceOfferId));
      const proxy=new URL(item.cardImageUrl,'https://offline.example');
      assert.match(proxy.pathname,/^\/api\/catalog\/photo\/[A-Za-z0-9_-]{43}$/);
      assert.equal(proxy.searchParams.get('url'),photoUrls(full.sourceOfferId)[0]);
      assert.equal(proxy.searchParams.get('market'),'korea');assert.equal(item.images[0].url,item.cardImageUrl);
    }else{assert.equal(Boolean(item.cardImageUrl),false);assert.deepEqual(item.images,[]);}
  }
  assert.equal((await reader.searchLocalKorea({market:'korea',yearTo:2014})).total,0);
  assert.equal((await reader.searchLocalKorea({market:'korea',yearFrom:2015,yearTo:2015})).total,4);
  assert.equal(first.preparedKorea.manifestSha256,built.manifestSha256);
  assert.equal(first.preparedKorea.sourceObservedAt,fixture.source.sourceObservedAt);
  const sourceId=first.items.find(row=>row.cardImageUrl).id,plain=(await reader.readLocalKoreaOffer(sourceId)).offer;
  assert.equal(plain.operational.provider,'auto_api_encar');assert.equal(plain.sourceId,'encar_direct');
  assert.equal((await reader.initializeLocalKoreaReader()).manifest.calculationVersion,receipt.calculationVersion);
  assert.notEqual(receipt.calculationVersion,process.env.AVTOCENA_CALCULATION_VERSION);
  assert(plain.totalRub>0,'Verified fixture evidence must produce a complete delivered price');
  const runtimeRequire=createRequire(path.join(runtimeRoot,'package.json'));
  runtimeRequire('react').cache=fn=>fn;
  const display=await (await fromRuntime('apps/web/lib/catalog/offer-display-data.ts')).resolveOfferDisplay(plain);
  assert.equal(display.visibleRub,plain.totalRub);assert.equal(display.pricedOffer,plain);
  for(const city of ['Москва','Новокузнецк','Владивосток','Неизвестный город']){
    const detail=(await reader.readLocalKoreaOffer(sourceId,city)).offer;
    assert.equal(cards.priceCardForCity(plain,city).offer.totalRub,detail.totalRub);
    assert.equal(detail.calculationSnapshot.breakdown.reduce((sum,line)=>sum+line.amountRub,0),detail.totalRub);
    const list=await reader.searchLocalKorea({market:'korea',city,budgetFrom:detail.totalRub,budgetTo:detail.totalRub,pageSize:48});
    assert(list.items.some(row=>row.id===sourceId));
    assert.equal(list.items.find(row=>row.id===sourceId).totalRub,detail.totalRub);
  }
  const forbidden=async()=>assert.fail('Legacy report storage cannot run after Korea cutover');
  const reportReader=reports.createPaidKoreaReportReader({readJson:forbidden,readOffer:forbidden,readGeneration:forbidden,
    resolveContext:reader.resolvePreparedKoreaReportContext,
    readControls:async()=>({markets:{korea:{enabled:true}},sources:{encar_feed:{enabled:true}}})});
  const report=await reportReader({offerId:plain.id,lot:plain.sourceOfferId,kind:'history'});
  assert.equal(checkedKoreaLiveReport(report,{offerId:plain.id,kind:'history',target:{generationId:built.manifest.generationId,
    manifestSha256:built.manifestSha256},requestUrl:'https://avtocena.com/api/catalog/korea-report?'+new URLSearchParams({
      id:plain.id,lot:plain.sourceOfferId,kind:'history',preparedCut:built.manifest.generationId}),
    headers:new Headers({'x-avtocena-korea-generation':built.manifest.generationId,
      'x-avtocena-korea-manifest':built.manifestSha256})}),plain.sourceOfferId);
  assert.equal(report.history.own_damage_cost_won,0);assert.equal(report.history.other_damage_cost_won,5404724);
  assert.equal(report.history.flood_partial_loss_count,null);
  assert.deepEqual({requests,writes,visitorReads},{requests:0,writes:0,visitorReads:0});
});

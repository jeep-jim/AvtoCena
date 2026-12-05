// Mandatory accepted-runtime adapter parity. Kept outside the ordinary unit
// glob: callers must provide a clean, materialized 1d runtime, never skip it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
import {sealGreenPricingContext,openGreenPricingContext,runGreenPricingContextBatch,greenPricingStoredRates}
  from '../scripts/catalog-next/green-pricing-context.mjs';
import {buildGreenGeneration} from '../scripts/catalog-next/green-generation.mjs';
import {openGreenQueryIndex} from '../scripts/catalog-next/green-query-index.mjs';
import {normalizeGreenCornerSaved} from '../apps/web/lib/catalog/green-corner-normalize.ts';

const runtimeRoot = process.env.GREEN_TEST_RUNTIME_ROOT;
assert.ok(runtimeRoot && path.isAbsolute(runtimeRoot),'GREEN_TEST_RUNTIME_ROOT is mandatory');
const runtimeSha = '1d5bb7455c162a65bf06e1b20f392122badfad66', runtimeTree = '7cd6380a11f4daf812974b06b44cc3aa0cb81248';
const at = '2026-12-05T00:00:00.000Z', sourceObservedAt = '2026-12-04T23:59:00.000Z';
const sha = value => createHash('sha256').update(value).digest('hex');
const digest = value => sha(JSON.stringify(value));
const run = promisify(execFile);
const frozenClock = `const NativeDate=Date;globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[${JSON.stringify(at)}]));}static now(){return NativeDate.parse(${JSON.stringify(at)});}};`;
async function runtime(code,cwd) {
  const loader = createRequire(path.join(runtimeRoot,'package.json')).resolve('tsx');
  const result = await run(process.execPath,['--import',pathToFileURL(loader).href,'--input-type=module','-e',
    `import {pathToFileURL} from 'node:url';import path from 'node:path';import fs from 'node:fs/promises';
     import {createHash} from 'node:crypto';
     import {createRequire} from 'node:module';
     const react=createRequire(path.join(${JSON.stringify(runtimeRoot)},'package.json'))('react');if(!react.cache)react.cache=fn=>fn;
     import {AsyncLocalStorage} from 'node:async_hooks';globalThis.AsyncLocalStorage=AsyncLocalStorage;
     const load=n=>import(pathToFileURL(path.join(${JSON.stringify(runtimeRoot)},n)).href);
     globalThis.fetch=async()=>{throw Error('test_network_forbidden');};${frozenClock}${code}`],
    {cwd,env:{PATH:path.dirname(process.execPath)+':/usr/local/bin:/usr/bin:/bin',JSON_STORAGE_DRIVER:'local',
      CATALOG_LIVE_RATE_DISABLED:'1',NODE_ENV:'production',TZ:'UTC'},timeout:120000,maxBuffer:24*1024**2});
  return JSON.parse(result.stdout);
}
async function fixture(t,{paymentQuoteAt=sourceObservedAt,paymentQuoteSell=56.7,incomplete=false,fuelPolicyCases=false}={}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(),'green-context-real-'));
  t.after(() => fs.rm(directory,{recursive:true,force:true}));
  const raw = {id:94001,cifFreightJpy:74000,paymentQuote:{sell:paymentQuoteSell,nominal:100,fetchedAt:paymentQuoteAt},
    company:'Fixture',model:'Known',year:2005,horsepower:122,engineVolumeNum:1600,fuel:'petrol',
    mileageNum:89,priceInJapan:920000,priceInJapanCurrency:'JPY',isSold:false,location:'japan',subgroup:'auto',
    media:['https://img.akebono.world/synthetic-fixture.JPG']};
  const sourceRows = [raw,{...raw,id:94002,model:'Unknown',horsepower:undefined},
    {...raw,id:94003,model:'Editorial'},{...raw,id:94004,model:'Saved',horsepower:undefined},
    {...raw,id:94005,model:'Managed',horsepower:undefined}];
  const official = {currency:'JPY',effectiveRate:.66,cbrRate:66,nominal:100,rateDate:'2026-12-05',rateSource:'cbr',sourcePrice:1,sourcePriceRub:.66};
  const offers = await runtime(`const {normalizeGreenCorner}=await load('apps/web/lib/catalog/green-corner-normalize.ts');
    process.stdout.write(JSON.stringify(${JSON.stringify(sourceRows)}.map(row=>normalizeGreenCorner(row,${JSON.stringify(official)},${JSON.stringify(sourceObservedAt)}))));`,directory);
  if(incomplete){
    // The new all-source normalizer retains this explicitly incomplete source
    // shape; the old strict normalizer above cannot emit it. No values filled.
    sourceRows.push({id:94006,isSold:false,location:'japan',subgroup:'auto'});
    offers.push({id:'green-94006',sourceId:'akebono_green_japan_open',sourceOfferId:'94006',market:'japan',offerType:'fixed',
      status:'active',make:'',model:'',year:null,sourcePrice:null,sourceCurrency:null,images:[],
      operational:{fuelDefaultBlocked:true},
      firstSeenAt:sourceObservedAt,updatedAt:sourceObservedAt});
  }
  if(fuelPolicyCases){
    const cases=[{id:94101,fuel:undefined},{id:94102,fuel:'unknown'},{id:94103,fuel:'diesel'},
      {id:94104,fuel:'electric'},{id:94105,fuel:'hybrid'},{id:94106,fuel:undefined},{id:94107,fuel:'N/A'}];
    for(const change of cases){
      const rawCase={...raw,...change,model:'Fuel fixture'},offer=normalizeGreenCornerSaved(rawCase,official,sourceObservedAt);
      if(change.fuel==='electric'||change.fuel==='hybrid'){
        Object.assign(offer,{powertrainKind:change.fuel==='electric'?'electric':'other_hybrid',power30MinKw:50,
          powerDataConfidence:'source_exact',powerDataSource:'synthetic_source',...(change.fuel==='hybrid'?{icePowerKw:89.73}:{engineCc:undefined})});
        offer.fuelPowertrainEvidence={version:1,identity:JSON.stringify(['id','market','make','model','year','trim'].map(key=>String(offer[key]??'').replace(/\s+/g,' ').trim())),
          fuel:offer.fuel,powertrainKind:offer.powertrainKind};
      }
      if(change.id===94106)offer.operational.fuelDefaultBlocked=true;
      sourceRows.push(rawCase);offers.push(offer);
    }
  }
  const savedId = offers[3].id, savedIdentity = digest([savedId,'japan','akebono_green_japan_open',offers[3].sourceOfferId]);
  const source = {version:1,updatedAt:sourceObservedAt,sourceCount:offers.length,items:offers};
  const saved = {offerId:savedId,identity:savedIdentity,version:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    savedAt:'2026-12-01T00:00:00.000Z',savedBy:'synthetic-fixture',draft:{year:'2005',fuel:'petrol',engineCc:'1600',powerHp:'130',deliveryCity:''},
    calculation:{totalRub:1,breakdown:[]}};
  const values = {
    // Explicit synthetic settings, source and evidence. No production facts are
    // inferred from this fixture; unchanged production functions execute them.
    'markets/markets.json':[{id:'japan',versions:[{id:'fixture-japan-settings',version:1,status:'active',active:true,
      effectiveFrom:'2020-01-01T00:00:00.000Z',currency:'JPY',serviceBundleVersion:1,exchangeRateReservePercent:2,
      securityDepositRub:160000,topAvtoCommissionRub:90000,logisticsRub:130000,brokerRub:35000,svhRub:35000,
      laboratoryRub:50000,sbktsRub:0,eptsRub:0,rfDeliveryRub:120000,otherFixedExpensesRub:0,
      percentExpenses:[{id:'fixture-expense',title:'Synthetic percent',percent:1.5}]}]}],
    'catalog-editorial/current.json':{revision:'fixture-editorial-1',entries:{'green-94003':{
      id:'green-94003',sourceId:'akebono_green_japan_open',sourceOfferId:'94003',market:'japan',status:'visible',
      title:'Preserved synthetic editorial title',photos:['/api/site-media/'+'a'.repeat(64)],
      specifications:{drive:'awd',color:'Silver'},sellerPrice:{amount:1200000,currency:'JPY'}}}},
    'catalog/green-corner/current.json':source,
    'offer-calculation-previews/current.json':{version:1,entries:{[savedId]:{market:'japan',sourceId:'akebono_green_japan_open',
      sourceOfferId:offers[3].sourceOfferId,identity:savedIdentity,savedAt:saved.savedAt,preview:{totalRub:1}}}},
    ['offer-calculations/'+sha(savedId)+'.json']:saved,
    'knowledge/management-vehicle-parameters/v1/current.json':{version:1,revision:'fixture-memory-1',models:{
      'fixture:managed':{'encyclopedia:fixture:managed':{offerId:'encyclopedia:fixture:managed',key:'fixture:managed',
        year:2005,version:'fixture-management-version',savedAt:'2026-12-02T00:00:00.000Z',savedBy:'fixture',calculationFieldsVersion:2,
        values:{engineCc:1600,fuel:'petrol',powerHp:125}}}}},
    'knowledge/encyclopedia/calculation-v1.json':{version:1,models:{},digest:digest({}),manifestDigest:'synthetic',createdAt:sourceObservedAt},
    'catalog/vehicle-encyclopedia-v2/manifest.json':{schemaVersion:2,workspace:'vehicle-encyclopedia-v2',
      collections:{brand:{records:0},model:{records:0},variant:{records:0}}},
    'catalog/vehicle-encyclopedia-v2/chunks/brands-0001.json':{schemaVersion:2,entityType:'brand',records:[]},
    'catalog/vehicle-encyclopedia-v2/chunks/models-0001.json':{schemaVersion:2,entityType:'model',records:[]},
    'catalog/vehicle-encyclopedia-v2/chunks/variants-0001.json':{schemaVersion:2,entityType:'variant',records:[]},
    'catalog/knowledge-core/manifest.json':{schemaVersion:1,status:'ready',runtimeContract:{power30Min:'never infer'},
      counts:{compiledCanonicalModels:0,compiledSourceVariants:0}},
    'catalog/knowledge-core/chunks/models-0001.json':{schemaVersion:1,entityType:'compiled_model',records:[]},
    'catalog/knowledge-core/chunks/variants-0001.json':{schemaVersion:1,entityType:'compiled_variant',records:[]},
    'catalog/power-reference/30-minute-power.json':[], 'catalog/power-knowledge/vehicles.json':[],
  };
  for (const [name,value] of Object.entries(values)) {
    const filename=path.join(directory,'data',name);await fs.mkdir(path.dirname(filename),{recursive:true});await fs.writeFile(filename,JSON.stringify(value));
  }
  const receipt={version:1,market:'japan',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf:at,observedAt:at,
    rates:Object.fromEntries(Object.entries({JPY:[66,100],EUR:[95,1],USD:[90,1],RUB:[1,1]}).map(([currency,[cbrRate,nominal]])=>
      [currency,{currency,cbrRate,nominal,effectiveRate:cbrRate/nominal,rateDate:'2026-12-05',rateSource:'cbr',fetchedAt:at}]))};
  const sealArgs={directory,runtimeRoot,runtimeSha,runtimeTree,sourceObservedAt,verifiedNormalizedSnapshot:source,
    sourceCollectionSha:digest(sourceRows),fxBatch:{receipt,receiptSha256:digest(receipt)}};
  await fs.mkdir(path.join(directory,'data/fees'),{recursive:true});
  await fs.writeFile(path.join(directory,'data/fees/exchange-rates.json'),JSON.stringify(greenPricingStoredRates(sealArgs.fxBatch)));
  const context=await sealGreenPricingContext(sealArgs);
  return {directory,context,offers,receipt,sealArgs};
}

test('accepted1d Green card pipeline matches frozen preparation, including saved/manual priority and every delivery city',async t=>{
  const f=await fixture(t),args={directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256,offers:f.offers};
  const prepared=await runGreenPricingContextBatch(args);
  const reference=path.join(f.directory,'reference');await fs.mkdir(reference);
  await fs.cp(path.join(f.directory,'data'),path.join(reference,'data'),{recursive:true});
  await fs.mkdir(path.join(reference,'data/fees'),{recursive:true});
  await fs.writeFile(path.join(reference,'data/fees/exchange-rates.json'),JSON.stringify({updatedAt:at,...f.receipt.rates}));
  const accepted=await runtime(`
    globalThis.__incrementalCache={generateSimpleCacheKey:async v=>createHash('sha256').update(v).digest('hex'),get:async()=>null,set:async()=>{}};
    const source=JSON.parse(await fs.readFile('data/catalog/green-corner/current.json','utf8'));
    const {readGreenCornerPage}=await load('apps/web/lib/catalog/green-corner.ts');
    const {offerWithSavedPreview}=await load('apps/web/lib/catalog/saved-calculation-preview.ts');
    const {priceCardForCity}=await load('apps/web/lib/catalog/card-city-delivery.ts');
    const {DELIVERY_CITIES}=await load('apps/web/lib/catalog/city-delivery.ts');
    const {calculatedCatalogPrice}=await load('apps/web/lib/catalog/calculated-price.ts');
    const {greenCornerBudgetPrice}=await load('apps/web/lib/catalog/green-corner-search.ts');
    const page=await readGreenCornerPage(source.items,{},true,source.items.length);
    process.stdout.write(JSON.stringify({offers:page.items,prices:Object.fromEntries(page.items.map(row=>[row.id,
      Object.fromEntries([...DELIVERY_CITIES,'__unquoted__'].map(city=>[city,{card:calculatedCatalogPrice(priceCardForCity(offerWithSavedPreview(row),city).offer)||null,budget:greenCornerBudgetPrice(row,city)||null}]))]))}));`,reference);
  assert.deepEqual(prepared.offers.map(row=>row.id).sort(),accepted.offers.map(row=>row.id).sort());
  for(const actual of prepared.offers){
    const prior=accepted.offers.find(row=>row.id===actual.id);
    for(const key of ['id','market','sourceId','sourceOfferId','sourcePrice','sourceCurrency','sellerPriceRub','year','updatedAt','editorialTitle','images','drive','color'])
      assert.deepEqual(actual[key],prior[key],actual.id+':'+key);
    assert.equal(actual.japanDeliveredPreview?.totalRub,prior.japanDeliveredPreview?.totalRub,actual.id+':japan preview');
    assert.equal(actual.savedCalculationPreview?.totalRub,prior.savedCalculationPreview?.totalRub,actual.id+':saved preview');
    for(const city of [...prepared.deliveryCities,'__unquoted__']){
      assert.equal(prepared.cityPrices[actual.id].values[city],accepted.prices[actual.id][city].card,actual.id+':'+city);
      assert.equal(prepared.cityPrices[actual.id].legacyBudgetValues[city],accepted.prices[actual.id][city].budget,actual.id+':legacy budget '+city);
    }
  }
  assert.equal(prepared.networkAttempts,0);assert.equal(prepared.storageWrites,0);assert.equal(prepared.unsealedReads,0);
  assert.equal(prepared.sourceObservedAt,sourceObservedAt);assert.equal(prepared.pricingAsOf,at);
  assert.equal(prepared.offers[0].year,2005,'all years, including pre-2008, are retained');
  assert.equal(prepared.dispositions[1].state,'seller_only');assert.equal(prepared.offers[1].powerHp,undefined);
  assert.equal(prepared.calculations['green-94004'].path,'saved_scenario');
  assert.equal(prepared.calculations['green-94004'].parameters.powerHp,130);
  assert.equal(prepared.calculations['green-94005'].path,'management_scenario');
  const calculation=prepared.calculations['green-94001'].calculation;
  assert.equal(calculation.currencyRate.rateSource,'atb_akebono');
  assert.equal(calculation.breakdown.find(row=>row.id==='car').amountRub,Math.round(994000*.567));
  assert.equal(calculation.customsValue.totalRub,994000*.66);
  assert.equal(calculation.breakdown.some(row=>['logistics','bank-transfer','exchange-reserve'].includes(row.id)),false);
  assert.equal(calculation.breakdown.reduce((sum,row)=>sum+row.amountRub,0),calculation.totalRub);
  const again=await runGreenPricingContextBatch(args);
  assert.deepEqual(again,prepared,'a fresh process reproduces all frozen prices, inputs, manual priority and cities');
});

test('accepted1d ATB kopecks survive frozen calculation and every delivery city without whole-ruble rounding',async t=>{
  const f=await fixture(t,{paymentQuoteSell:56.71});
  const accepted=await runtime(`
    const source=JSON.parse(await fs.readFile('data/catalog/green-corner/current.json','utf8'));
    const {calculateOfferWithCustomerParametersDetailed}=await load('apps/web/lib/catalog/customs-pricing.ts');
    const {japanPreviewParameters}=await load('apps/web/lib/catalog/japan-preview-parameters.ts');
    process.stdout.write(JSON.stringify(await calculateOfferWithCustomerParametersDetailed(source.items[0],japanPreviewParameters(source.items[0]))));`,f.directory);
  assert.equal(accepted.ok,true);
  assert.equal(accepted.calculation.currencyRate.sourcePriceRub,563697.4);
  assert.equal(Number.isSafeInteger(accepted.calculation.totalRub),false);
  assert.equal(accepted.calculation.breakdown.reduce((sum,row)=>sum+row.amountRub,0),accepted.calculation.totalRub);
  const prepared=await runGreenPricingContextBatch({directory:f.directory,runtimeRoot,
    expectedReceiptSha256:f.context.receiptSha256,offers:f.offers});
  assert.deepEqual(prepared.calculations[f.offers[0].id].calculation,accepted.calculation);
  assert.equal(prepared.cityPrices[f.offers[0].id].baseRub,accepted.calculation.totalRub);
  assert.ok(Object.values(prepared.cityPrices[f.offers[0].id].values).every(rub=>Number.isFinite(rub)&&rub>0&&!Number.isSafeInteger(rub)));
  assert.equal(prepared.networkAttempts,0);assert.equal(prepared.storageWrites,0);assert.equal(prepared.unsealedReads,0);
  const count=f.offers.length;
  const built=await buildGreenGeneration({context:f.context,normalizedSnapshot:f.sealArgs.verifiedNormalizedSnapshot,
    preparedBatch:prepared,sourceRoot:'catalog/market-rebuild/v1/green/runs/17/1/source/',
    sourceIdentity:{runId:'17',attempt:'1',revision:'b'.repeat(40)},captureComplete:true,
    paginationProof:{version:1,kind:'green-declared-stock-pagination-proof-v1',scopeSha256:'d'.repeat(64),rawRows:count,
      pageSize:50,pageCount:1,providerReportedCount:count,uniqueSourceIds:count,fixedRequestScope:true,stableTotalCount:true,
      exactPageCardinality:true,uniqueIds:true,terminalOffset:0,terminalRows:count,upstreamAtomicSnapshot:false},
    generationId:'gen_green_18_1',outputDirectory:path.join(f.directory,'fractional-generation')});
  const query=await openGreenQueryIndex({filename:built.paths.query,manifest:built.queryIndex});t.after(()=>query.close());
  assert.equal(query.get(f.offers[0].id).queryRub,accepted.calculation.totalRub);
  for(const city of [...prepared.deliveryCities,'__unquoted__'])
    assert.equal(query.get(f.offers[0].id,city).queryRub,prepared.cityPrices[f.offers[0].id].values[city]);
});

test('missing source fuel uses the accepted owner calculation policy while explicit fuels and real blocks survive',async t=>{
  const f=await fixture(t,{fuelPolicyCases:true}),before=JSON.stringify(f.offers);
  const prepared=await runGreenPricingContextBatch({directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256,offers:f.offers});
  assert.equal(JSON.stringify(f.offers),before,'sealed normalized source is not rewritten');
  for(const id of ['green-94101','green-94102']){
    assert.equal(f.offers.find(row=>row.id===id).fuel,undefined);
    const row=prepared.offers.find(row=>row.id===id);
    assert.equal(row.fuel,'petrol');assert.equal(row.fuelPowertrainEvidence,undefined);
    assert.deepEqual(row.operational.fuelDefault,{value:'petrol',source:'owner_policy',policyDate:'2026-10-25'});
    assert.ok(prepared.cityPrices[id].baseRub>0);assert.equal(prepared.calculations[id].path,'japan_preview');
  }
  for(const [id,fuel] of [['green-94103','diesel'],['green-94104','electric'],['green-94105','hybrid']]){
    const row=prepared.offers.find(row=>row.id===id);assert.equal(row.fuel,fuel);assert.equal(row.operational.fuelDefault,undefined);
  }
  for(const id of ['green-94106','green-94107']){
    const row=prepared.offers.find(row=>row.id===id);assert.equal(row.fuel,undefined);
    assert.equal(row.operational.fuelDefaultBlocked,true);assert.equal(row.operational.fuelDefault,undefined);
    assert.equal(prepared.cityPrices[id].baseRub,null);
  }
  // Run the same accepted preview functions separately on the still-unknown
  // source. Equality proves the policy was restored, with unchanged formulas.
  const accepted=await runtime(`
    const source=JSON.parse(await fs.readFile('data/catalog/green-corner/current.json','utf8'));
    const offer=source.items.find(row=>row.id==='green-94101');
    const {japanPreviewParameters}=await load('apps/web/lib/catalog/japan-preview-parameters.ts');
    const {calculateOfferWithCustomerParametersDetailed}=await load('apps/web/lib/catalog/customs-pricing.ts');
    process.stdout.write(JSON.stringify(await calculateOfferWithCustomerParametersDetailed(offer,japanPreviewParameters(offer))));`,f.directory);
  assert.equal(accepted.ok,true);assert.deepEqual(prepared.calculations['green-94101'].calculation,accepted.calculation);
  assert.equal(prepared.networkAttempts,0);assert.equal(prepared.storageWrites,0);assert.equal(prepared.unsealedReads,0);
});

test('source/context binding refuses stale substitution, foreign IDs, changed manual inputs and copied old prices',async t=>{
  const f=await fixture(t),args={directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256};
  await assert.rejects(openGreenPricingContext({...args,expectedReceiptSha256:'f'.repeat(64)}),/green_context_receipt_binding/);
  await assert.rejects(runGreenPricingContextBatch({...args,offers:[{...f.offers[0],market:'green'}]}),/green_context_offer_scope/);
  await assert.rejects(runGreenPricingContextBatch({...args,offers:[]}),/green_context_empty_batch_scope/);
  await assert.rejects(runGreenPricingContextBatch({...args,offers:[{...f.offers[1],totalRub:999999}]}),/green_context_offer_source_binding/);
  await fs.writeFile(path.join(f.directory,'data/knowledge/management-vehicle-parameters/v1/current.json'),JSON.stringify({version:1,revision:'changed',models:{}}));
  await assert.rejects(openGreenPricingContext(args),/green_context_inputs_changed/);
});

test('stale captured ATB quotes retain every source row as unpriced without a rate fetch or invented fallback',async t=>{
  const f=await fixture(t,{paymentQuoteAt:'2026-11-01T00:00:00.000Z'});
  const result=await runGreenPricingContextBatch({directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256,offers:f.offers});
  assert.deepEqual(result.offers.map(row=>row.id),f.offers.map(row=>row.id));
  assert.ok(result.dispositions.every(row=>row.state==='unpriced'&&row.reason==='needs_data'));
  assert.ok(result.offers.every(row=>row.totalRub===null&&!row.sellerPriceRub&&!row.japanDeliveredPreview&&!row.savedCalculationPreview));
  assert.deepEqual(result.calculations,{});
  assert.equal(result.networkAttempts,0);assert.equal(result.storageWrites,0);assert.equal(result.unsealedReads,0);
});

test('incomplete saved-source rows remain present with unknown year, fuel, identity, photos and price',async t=>{
  const f=await fixture(t,{incomplete:true});
  const result=await runGreenPricingContextBatch({directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256,offers:[f.offers.at(-1)]});
  const row=result.offers[0];
  assert.equal(row.id,'green-94006');assert.equal(row.year,null);assert.equal(row.sourcePrice,null);assert.equal(row.sourceCurrency,null);
  assert.equal(row.make,'');assert.equal(row.model,'');assert.equal(row.fuel,undefined);assert.equal(row.powerHp,undefined);
  assert.deepEqual(row.images,[]);assert.equal(row.totalRub,null);assert.equal(result.dispositions[0].state,'unpriced');
  assert.ok(Object.values(result.cityPrices[row.id].values).every(value=>value===null));
  assert.equal(result.networkAttempts,0);assert.equal(result.storageWrites,0);assert.equal(result.unsealedReads,0);
});

test('a sealed complete empty source still returns the unchanged runtime delivery metadata',async t=>{
  const f=await fixture(t),directory=path.join(f.directory,'empty');await fs.mkdir(directory);
  await fs.cp(path.join(f.directory,'data'),path.join(directory,'data'),{recursive:true});
  const snapshot={version:1,updatedAt:sourceObservedAt,sourceCount:0,items:[]};
  await fs.writeFile(path.join(directory,'data/catalog/green-corner/current.json'),JSON.stringify(snapshot));
  await fs.writeFile(path.join(directory,'data/offer-calculation-previews/current.json'),JSON.stringify({version:1,entries:{}}));
  await fs.rm(path.join(directory,'data/offer-calculations'),{recursive:true});
  const context=await sealGreenPricingContext({...f.sealArgs,directory,verifiedNormalizedSnapshot:snapshot,sourceCollectionSha:digest([])});
  const result=await runGreenPricingContextBatch({directory,runtimeRoot,expectedReceiptSha256:context.receiptSha256,offers:[]});
  assert.deepEqual(result.offers,[]);assert.deepEqual(result.dispositions,[]);assert.deepEqual(result.calculations,{});
  assert.ok(result.deliveryCities.includes('Владивосток')&&result.deliveryCities.includes('Москва'));
  assert.equal(result.networkAttempts,0);assert.equal(result.storageWrites,0);assert.equal(result.unsealedReads,0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {buildGreenGeneration} from '../scripts/catalog-next/green-generation.mjs';
import {buildGreenQueryIndex,buildGreenRowKeys,openGreenQueryIndex,openGreenQuerySemantics} from '../scripts/catalog-next/green-query-index.mjs';
import {filterGreenCorner} from '../apps/web/lib/catalog/green-corner-search.ts';
import {DELIVERY_TARIFF_VERSION,quoteCityDelivery} from '../apps/web/lib/catalog/city-delivery.ts';
import {priceCardForCity} from '../apps/web/lib/catalog/card-city-delivery.ts';
import {offerWithSavedPreview} from '../apps/web/lib/catalog/saved-calculation-preview.ts';
import {calculatedCatalogPrice} from '../apps/web/lib/catalog/calculated-price.ts';
import {searchLocalGreen,readLocalGreenOffer,greenLocalOfferGuard,carryGreenOfferGuard,rehydratePreparedGreenOffer,
  initializeLocalGreenReader,withPinnedGreenGeneration,localGreenGenerationId,resetLocalGreenReaderForTests}
  from '../apps/web/lib/catalog/green-local-reader.ts';

const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const at='2026-12-05T00:00:00.000Z',runtimeSha='1d5bb7455c162a65bf06e1b20f392122badfad66';
const sourceRoot='catalog/market-rebuild/v1/green/runs/17/1/source/';
// A small explicit generation fixture. The mandatory accepted-runtime context
// check separately exercises its complete DELIVERY_CITIES export.
const DELIVERY_CITIES=['Владивосток','Уссурийск','Красноярск','Москва'];
function fixture(count=72,fraction=0){
  // Explicitly synthetic frozen adapter output. Calculation parity with the
  // actual accepted runtime is a separate mandatory Green context check.
  const source=Array.from({length:count},(_,index)=>{
    const n=index+1,make=['Toyota','Audi','BMW','Tesla'][index%4],model=['Auris','A4L','X5M','Model 3'][index%4];
    return {id:'green-'+n,sourceOfferId:String(n),sourceId:'akebono_green_japan_open',market:'japan',offerType:'fixed',status:'active',
      make,model,year:n%8===0?null:1998+n%28,mileageKm:n%7===0?0:n*2500,engineCc:[999,1498,3000,null][index%4],
      powerHp:n%9===0?undefined:[90,150,225,203][index%4],fuel:['petrol','diesel','hybrid','electric'][index%4],
      bodyType:['hatchback','sedan','suv','sedan'][index%4],transmission:n%2?'automatic':'manual',drive:n%3?'fwd':'awd',
      auctionGrade:['4.5','4,5','R','3'][index%4],color:['White','Белый','Black','Серебристый'][index%4],
      sourcePrice:n%10===0?null:1000000,sourceCurrency:'JPY',firstSeenAt:at,updatedAt:at,
      images:n%6===0?[]:[{id:'photo-'+n,url:'https://img.akebono.world/fixture-'+n+'.JPG'}],
      operational:{sourceSpecifications:{version:1,groups:[]},fixture:true},totalRub:null,catalogPricingMode:'seller'};
  });
  const normalizedSnapshot={version:1,updatedAt:at,sourceCount:count,items:source};
  const fxReceipt={version:1,market:'japan',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf:at,observedAt:at,
    rates:{JPY:{currency:'JPY',effectiveRate:.66,cbrRate:66,nominal:100,rateDate:'2026-12-05',rateSource:'cbr'}}};
  const receipt={version:1,kind:'green-pricing-context-v1',market:'green',pricingMarket:'japan',runtimeSha,
    sourceObservedAt:at,pricingAsOf:at,sourceBinding:{sourceCollectionSha:'a'.repeat(64)},sourceSnapshotSha256:digest(normalizedSnapshot),
    counts:{sourceOffers:count},fxBatch:{receipt:fxReceipt,receiptSha256:digest(fxReceipt)}};
  const context={receipt,receiptSha256:digest(receipt)},offers=[],dispositions=[],cityPrices={},calculations={};
  for(const raw of source){
    const n=Number(raw.sourceOfferId),priced=n%5!==0,base=1000000+n*1000+fraction;
    const row={...raw,sellerPriceRub:raw.sourcePrice?567000:undefined,calculationStatus:'needs_data'};
    const basis={subtotalRub:base,deliveryRub:0,percents:[]};
    if(priced){
      const parameters={year:raw.year||2020,powerHp:raw.powerHp||120,fuel:raw.fuel,engineCc:raw.engineCc||1600};
      if(n%4===0)row.savedCalculationPreview={version:'fixture-'+n,totalRub:base,parameters,deliveryCity:'',deliveryPricingBasis:basis};
      else row.japanDeliveredPreview={totalRub:base,deliveryPricingBasis:basis,estimated:true};
      calculations[row.id]={path:n%4===0?'saved_scenario':'japan_preview',parameters,calculation:{totalRub:base,
        breakdown:[{id:'car',amountRub:base,amountType:'fixed'},{id:'rf-delivery',amountRub:0,amountType:'fixed'}],
        deliveryPricingBasis:basis,deliveryQuote:quoteCityDelivery('','japan'),customs:{status:'ready'},warnings:[]}};
    }
    const prices={baseRub:priced?base:null,values:{},quoteStatuses:{},legacyBudgetValues:{},patches:{}};
    for(const city of [...DELIVERY_CITIES,'__unquoted__']){
      const quote=quoteCityDelivery(city,'japan');
      const rub=calculatedCatalogPrice(priceCardForCity(offerWithSavedPreview(row),city).offer)||null;
      prices.values[city]=rub;prices.quoteStatuses[city]=quote.status;prices.legacyBudgetValues[city]=rub;
      if(priced)prices.patches[city]={totalRub:rub,deliveryQuote:quote,
        deliveryPricingBasis:{subtotalRub:base+quote.amountRub,deliveryRub:quote.amountRub,percents:[]},
        breakdownPatch:{replace:[{id:'rf-delivery',amountRub:quote.amountRub,amountType:'fixed'}],order:['car','rf-delivery']}};
    }
    cityPrices[row.id]=prices;offers.push(row);dispositions.push({id:row.id,sourceOfferId:row.sourceOfferId,
      state:priced?'priced':row.sellerPriceRub?'seller_only':'unpriced',admitted:n%14!==0,
      reason:n%14===0?'editorial_hidden':priced?'japan_preview':'needs_data',missing:priced?[]:['power_hp']});
  }
  const preparedBatch={version:1,completed:true,kind:'green-pricing-batch-v1',market:'green',pricingMarket:'japan',
    contextReceiptSha256:context.receiptSha256,sourceCollectionSha:receipt.sourceBinding.sourceCollectionSha,
    runtimeSha,sourceObservedAt:at,pricingAsOf:at,networkAttempts:0,storageWrites:0,unsealedReads:0,
    deliveryCities:[...DELIVERY_CITIES],deliveryTariffVersion:DELIVERY_TARIFF_VERSION,offers,dispositions,cityPrices,calculations};
  return {context,normalizedSnapshot,sourceRoot,sourceIdentity:{runId:'17',attempt:'1',revision:'b'.repeat(40)},captureComplete:true,
    paginationProof:{version:1,kind:'green-declared-stock-pagination-proof-v1',scopeSha256:'d'.repeat(64),rawRows:count,
      pageSize:50,pageCount:Math.max(1,Math.ceil(count/50)),providerReportedCount:count,uniqueSourceIds:count,
      fixedRequestScope:true,stableTotalCount:true,exactPageCardinality:true,uniqueIds:true,
      terminalOffset:(Math.max(1,Math.ceil(count/50))-1)*50,terminalRows:count-(Math.max(1,Math.ceil(count/50))-1)*50,
      upstreamAtomicSnapshot:false},preparedBatch};
}
async function generation(t,{count=72,generationId='gen_green_19_1',root,fraction=0}={}){
  root ||= await fs.mkdtemp(path.join(os.tmpdir(),'green-generation-'));
  if(!arguments[1]?.root)t.after(()=>fs.rm(root,{recursive:true,force:true}));
  await fs.mkdir(path.join(root,'generations'),{recursive:true});
  const args=fixture(count,fraction),outputDirectory=path.join(root,'generations',generationId);
  const built=await buildGreenGeneration({...args,generationId,outputDirectory});
  return {...args,...built,root,outputDirectory};
}

test('generation carries only the bundled knowledge digest bound by its sealed pricing context',async t=>{
 const parent=await fs.mkdtemp(path.join(os.tmpdir(),'green-bundled-generation-'));t.after(()=>fs.rm(parent,{recursive:true,force:true}));
 const f=fixture(3),pin='c'.repeat(64);f.context.receipt.greenBundledKnowledgeReceiptSha256=pin;
 f.context.receiptSha256=digest(f.context.receipt);f.preparedBatch.contextReceiptSha256=f.context.receiptSha256;
 const built=await buildGreenGeneration({...f,generationId:'gen_green_20_1',outputDirectory:path.join(parent,'valid')});
 assert.equal(built.manifest.greenBundledKnowledgeReceiptSha256,pin);
 assert.equal(JSON.parse(await fs.readFile(built.paths.context)).receipt.greenBundledKnowledgeReceiptSha256,pin);
 const wrong=structuredClone(f);wrong.context.receipt.greenBundledKnowledgeReceiptSha256='invalid';
 wrong.context.receiptSha256=digest(wrong.context.receipt);wrong.preparedBatch.contextReceiptSha256=wrong.context.receiptSha256;
 await assert.rejects(buildGreenGeneration({...wrong,generationId:'gen_green_21_1',outputDirectory:path.join(parent,'invalid')}),/bundled_knowledge_binding/);
 const stale=structuredClone(f);stale.context.receipt.greenBundledKnowledgeReceiptSha256='d'.repeat(64);stale.context.receiptSha256=digest(stale.context.receipt);
 await assert.rejects(buildGreenGeneration({...stale,generationId:'gen_green_22_1',outputDirectory:path.join(parent,'stale')}),/pricing_batch/);
 await assert.rejects(fs.stat(path.join(parent,'stale','GENERATION.json')),{code:'ENOENT'});
});
function expectedRows(f,params){
  const admitted=new Set(f.preparedBatch.dispositions.filter(row=>row.admitted).map(row=>row.id));
  const rows=f.preparedBatch.offers.filter(row=>admitted.has(row.id)).map(original=>{
    const row=structuredClone(original);if(!params.city)return row;
    const quote=quoteCityDelivery(params.city,'japan'),key=quote.status==='estimated'?quote.city:'__unquoted__';
    const rub=f.preparedBatch.cityPrices[row.id].values[key];
    // Existing Green filters, with the explicitly requested correction that a
    // saved scenario's budget price is the same city price as its visible card.
    if(row.savedCalculationPreview)row.savedCalculationPreview.totalRub=rub;
    if(row.japanDeliveredPreview&&rub)row.japanDeliveredPreview={...row.japanDeliveredPreview,totalRub:rub,
      deliveryPricingBasis:{...row.japanDeliveredPreview.deliveryPricingBasis,deliveryRub:quote.amountRub}};
    return row;
  });
  return filterGreenCorner(rows,params);
}

test('Green SQL applies every supported filter/sort to saved city card prices before pagination',async t=>{
  const f=await generation(t),receipt=JSON.parse(await fs.readFile(f.paths.semantics,'utf8'));
  const semantics=openGreenQuerySemantics(receipt,f.manifest.filterSemanticsSha256);
  const query=await openGreenQueryIndex({filename:f.paths.query,manifest:f.queryIndex});t.after(()=>query.close());
  const cases=[{}, {q:'AUDI A4'}, {make:'Audi,Tesla'}, {model:'A4'}, {model:'A4|X5'}, {model:'A40'},
    {color:'white'}, {color:'Белый|Black'}, {fuel:'electrified'}, {fuel:'petrol|electric'},
    {bodyType:'sedan|suv'}, {transmission:'automatic|manual',drive:'awd'}, {auctionGrade:'4,5'},
    {yearFrom:'2008'}, {yearTo:'2004'}, {yearFrom:'2004',yearTo:'2015'}, {mileageTo:'20000'},
    {mileageFrom:'0',mileageTo:'1000'}, {engineFrom:'1.4',engineTo:'1,6л'}, {powerFrom:'100',powerTo:'203'},
    {budgetFrom:'1040000'}, {budgetTo:'1040000'}, {budget:'1090000',budgetTo:'1000001'},
    {city:'Москва',budgetTo:'1250000'}, {city:'г. москва',budgetFrom:'1210000',budgetTo:'1280000'},
    {city:'Владивосток',budgetTo:'1050000'}, {city:'Unknown destination',budgetTo:'1050000'},
    ...['totalRub','totalRubDesc','year','yearAsc','mileage','mileageDesc','auctionDateDesc','year,totalRub','totalRub,yearAsc','invalid'].map(sort=>({sort})),
    {make:'Audi',model:'A4',color:'white',yearFrom:'2005',powerTo:'160',sort:'totalRub',city:'Москва'}];
  for(const params of cases){
    const expected=expectedRows(f,params),compiled=semantics.compileRequest({...params,pageSize:7});
    for(const requested of [1,2,99]){
      const result=query.query({...compiled,page:requested});
      const page=Math.min(requested,Math.max(1,Math.ceil(expected.length/7)));
      assert.equal(result.total,expected.length,JSON.stringify(params));assert.equal(result.page,page);
      assert.deepEqual(result.items.map(row=>row.id),expected.slice((page-1)*7,page*7).map(row=>row.id),JSON.stringify({params,requested}));
      for(const item of result.items)assert.equal(item.queryRub,compiled.cityKey?f.preparedBatch.cityPrices[item.id].values[compiled.cityKey]:f.preparedBatch.cityPrices[item.id].baseRub);
    }
  }
  const explain=query.explainQuery(semantics.compileRequest({city:'Москва',budgetTo:1300000,sort:'totalRub',pageSize:7}));
  assert.ok(!explain.selection.sql.includes('projection_json')&&!explain.selection.sql.includes('card_payloads'));
  assert.ok(explain.hydration.sql.includes('WHERE id=?'));
  assert.equal(f.reconciliation.sourceRows,72);assert.equal(f.reconciliation.processedRows,72);
  const dispositions=(await fs.readFile(f.paths.dispositions,'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(dispositions.length,72);assert.equal(dispositions.filter(row=>row.reason==='editorial_hidden').length,5);
  const db=new DatabaseSync(f.paths.details,{readOnly:true});assert.equal(db.prepare('SELECT COUNT(*) n FROM offers').get().n,72);db.close();
});

test('fractional accepted totals survive generation, SQLite filters, city prices and detail ledgers exactly',async t=>{
  const f=await generation(t,{count:4,fraction:.4});
  const query=await openGreenQueryIndex({filename:f.paths.query,manifest:f.queryIndex});t.after(()=>query.close());
  const prices=f.preparedBatch.cityPrices,first=f.preparedBatch.offers[0].id,base=prices[first].baseRub;
  assert.equal(base,1001000.4);
  assert.deepEqual(query.query({sort:'totalRub'}).items.map(row=>row.queryRub),
    f.preparedBatch.offers.map(row=>prices[row.id].baseRub));
  assert.equal(query.query({budgetTo:base-.01}).total,0);
  assert.equal(query.query({budgetTo:base}).total,1);
  assert.equal(query.query({budgetFrom:base,budgetTo:base}).items[0].id,first);
  for(const city of [...DELIVERY_CITIES,'__unquoted__']){
    assert.equal(query.get(first,city).queryRub,prices[first].values[city]);
    assert.equal(query.cityPrices(first)[city],prices[first].values[city]);
    assert.equal(query.query({cityKey:city,budgetFrom:prices[first].values[city],budgetTo:prices[first].values[city]}).total,1);
  }
  const db=new DatabaseSync(f.paths.details,{readOnly:true});t.after(()=>db.close());
  const record=JSON.parse(db.prepare('SELECT json FROM calculations WHERE id=?').get(first).json);
  assert.equal(record.calculation.totalRub,base);
  assert.equal(record.calculation.breakdown.reduce((sum,row)=>sum+row.amountRub,0),base);
  assert.equal(record.calculation.customs.status,'ready');
});

test('fractional money support still rejects nonnumeric, nonfinite, nonpositive and unsafe totals',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'green-invalid-money-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const valid=await generation(t,{count:1});
  const values=[NaN,Infinity,-Infinity,-1,0,Number.MAX_SAFE_INTEGER+1,'123'];
  for(const [index,value] of values.entries()){
    const f=fixture(1),row=f.preparedBatch.offers[0];
    f.preparedBatch.cityPrices[row.id].values[DELIVERY_CITIES[0]]=value;
    const outputDirectory=path.join(root,'generation-'+index);
    await assert.rejects(buildGreenGeneration({...f,generationId:'gen_green_30_1',outputDirectory}),/green_generation_city_price/);
    await assert.rejects(fs.stat(path.join(outputDirectory,'GENERATION.json')),{code:'ENOENT'});
    await assert.rejects(buildGreenQueryIndex({filename:path.join(root,'query-'+index+'.sqlite'),
      binding:valid.queryIndex.binding,expectedRows:1,rows:[{projection:row,keys:buildGreenRowKeys(row),canonicalOrdinal:0,
        detailLocator:{id:row.id},frozenPrice:{totalRub:value,ledgerSha256:'a'.repeat(64)},cityPrices:{}}]}),/green_query_frozen_price/);
  }
});

test('prepared Green reader serves list/detail/city ledgers and private guard proofs without source/rate/enrichment calls',async t=>{
  const f=await generation(t,{count:20}),prior=process.env.CATALOG_GREEN_LOCAL_ROOT;
  process.env.CATALOG_GREEN_LOCAL_ROOT=f.root;t.after(async()=>{await resetLocalGreenReaderForTests();if(prior===undefined)delete process.env.CATALOG_GREEN_LOCAL_ROOT;else process.env.CATALOG_GREEN_LOCAL_ROOT=prior;});
  await fs.writeFile(path.join(f.root,'accepted.json'),JSON.stringify({version:1,kind:'green-local-accepted-v1',market:'green',
    current:{generationId:f.manifest.generationId,manifestSha256:f.manifestSha256},rollback:null}));
  let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('unexpected_network');});
  const page=await searchLocalGreen({city:'Москва',sort:'totalRub',pageSize:7},{includeFacets:true,includeRates:true});
  assert.equal(page.items.length,7);assert.deepEqual(page.facets.markets,['japan']);
  for(const card of page.items){
    assert.equal(card.market,'japan');assert.equal(card.sourceId,'akebono_green_japan_open');assert.equal(card.operational,undefined);
    greenLocalOfferGuard(card)();
    const found=await readLocalGreenOffer(card.id,'Москва');
    assert.equal(found.offer.preparedGreenCalculation.calculation.totalRub,card.preparedGreenCityPrices.values['Москва']);
    assert.equal(found.offer.preparedGreenCalculation.calculation.breakdown.reduce((sum,row)=>sum+row.amountRub,0),card.preparedGreenCityPrices.values['Москва']);
    assert.equal(found.offer.preparedGreenCalculation.calculation.deliveryQuote.city,'Москва');
    const clone={...card,editorialTitle:'rendered title'};carryGreenOfferGuard(card,clone);greenLocalOfferGuard(clone)();
    const serialized=JSON.parse(JSON.stringify(card));assert.equal(greenLocalOfferGuard(serialized),undefined);
    serialized.totalRub=1;const rehydrated=await rehydratePreparedGreenOffer(serialized);
    assert.notEqual(rehydrated.totalRub,1);greenLocalOfferGuard(rehydrated)();
  }
  assert.equal((await readLocalGreenOffer('green-14')).offer,null,'hidden ID is retained in audit, never admitted');
  const unknown=await readLocalGreenOffer('green-10','Москва');assert.equal(unknown.offer.preparedGreenCalculation,undefined);
  assert.equal(unknown.offer.preparedGreenCityPrices.values['Москва'],null);
  const changed=page.items[0];changed.sourcePrice=1;assert.throws(()=>greenLocalOfferGuard(changed)(),/green_local_offer_changed/);
  assert.equal(calls,0);
});

test('generation rejects missing, repeated and foreign source IDs before creating any activation manifest',async t=>{
  for(const mode of ['missing','duplicate','foreign']){
    const root=await fs.mkdtemp(path.join(os.tmpdir(),'green-rejected-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
    const f=fixture(3),batch=structuredClone(f.preparedBatch);
    if(mode==='missing'){batch.offers.pop();batch.dispositions.pop();}
    if(mode==='duplicate'){batch.offers.push(batch.offers[0]);batch.dispositions.push(batch.dispositions[0]);}
    if(mode==='foreign')batch.offers[0].market='uae';
    const outputDirectory=path.join(root,'generation');
    await assert.rejects(buildGreenGeneration({...f,preparedBatch:batch,generationId:'gen_green_9_1',outputDirectory}),/green_generation_(reconciliation|prepared_identity)/);
    await assert.rejects(fs.stat(path.join(outputDirectory,'GENERATION.json')),error=>error.code==='ENOENT');
  }
});

test('reader pins a request across pointer switch, admits explicit rollback and refuses tampered files',async t=>{
  const first=await generation(t,{count:4,generationId:'gen_green_19_1'}),second=await generation(t,{count:5,generationId:'gen_green_20_1',root:first.root});
  const prior=process.env.CATALOG_GREEN_LOCAL_ROOT;process.env.CATALOG_GREEN_LOCAL_ROOT=first.root;
  t.after(async()=>{await resetLocalGreenReaderForTests();if(prior===undefined)delete process.env.CATALOG_GREEN_LOCAL_ROOT;else process.env.CATALOG_GREEN_LOCAL_ROOT=prior;});
  const ref=value=>({generationId:value.manifest.generationId,manifestSha256:value.manifestSha256});
  const accept=async(current,rollback)=>fs.writeFile(path.join(first.root,'accepted.json'),JSON.stringify({version:1,kind:'green-local-accepted-v1',market:'green',current:ref(current),rollback:rollback?ref(rollback):null}));
  await accept(first,null);
  await withPinnedGreenGeneration(async()=>{assert.equal(await localGreenGenerationId(),first.manifest.generationId);await accept(second,first);
    assert.equal(await localGreenGenerationId(),first.manifest.generationId);assert.equal((await searchLocalGreen()).total,4);});
  assert.equal(await localGreenGenerationId(),second.manifest.generationId);
  assert.equal((await searchLocalGreen({preparedCut:first.manifest.generationId})).total,4);
  await assert.rejects(initializeLocalGreenReader('gen_green_999_1'),/green_local_cut_changed/);
  const row=(await searchLocalGreen()).items[0];await fs.chmod(second.paths.details,0o600);await fs.appendFile(second.paths.details,'tampered');
  assert.throws(()=>greenLocalOfferGuard(row)(),/green_local_generation_changed/);
});

test('a verified complete empty source creates a readable empty generation without fabricated inventory',async t=>{
  const f=await generation(t,{count:0});assert.equal(f.reconciliation.sourceRows,0);assert.equal(f.reconciliation.admittedRows,0);
  assert.equal((await fs.stat(f.paths.dispositions)).size,0);
  const query=await openGreenQueryIndex({filename:f.paths.query,manifest:f.queryIndex});t.after(()=>query.close());
  assert.deepEqual(query.query().items,[]);assert.equal(query.query().total,0);assert.deepEqual(query.facets().makes,[]);
});

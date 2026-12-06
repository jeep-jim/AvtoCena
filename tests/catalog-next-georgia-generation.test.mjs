import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {gunzipSync} from 'node:zlib';
import {buildGeorgiaGeneration,georgiaSourceDescriptor} from '../scripts/catalog-next/georgia-generation.mjs';
import {openGeorgiaQueryIndex} from '../scripts/catalog-next/georgia-query-index.mjs';
import {quoteCityDelivery,DELIVERY_TARIFF_VERSION} from '../apps/web/lib/catalog/city-delivery.ts';
import {priceCardForCity} from '../apps/web/lib/catalog/card-city-delivery.ts';
import {offerWithSavedPreview} from '../apps/web/lib/catalog/saved-calculation-preview.ts';
import {calculatedCatalogPrice} from '../apps/web/lib/catalog/calculated-price.ts';

const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const at='2026-12-05T00:00:00.000Z',runtimeSha='1d5bb7455c162a65bf06e1b20f392122badfad66';
const sources=['autopapa_georgia_open','myauto_georgia_list'];
const cities=['Минеральные Воды','Владивосток','Москва'];
function fixture(count=12,{complete=true,duplicates=2}={}){
  const items=Array.from({length:count},(_,index)=>{
    const n=index+1,sourceId=complete?sources[index%2]:sources[0],sourceOfferId=String(n);
    return {id:hash(sourceId+':'+sourceOfferId).slice(0,24),market:'georgia',sourceId,sourceOfferId,offerType:'fixed',status:'active',
      make:'Fixture',model:n%2?'Sedan':'Hatch',year:n===1?2014:n===2?null:2015+n%12,
      powerHp:100,engineCc:1600,fuel:'petrol',mileageKm:n*5000,sourcePrice:n%5?10000:null,sourceCurrency:'USD',
      updatedAt:at,firstSeenAt:at,images:n%3?[]:[{id:'image-'+n,url:'https://example.invalid/'+n+'.jpg'}],
      operational:{raw:{fixture:true}},totalRub:null,catalogPricingMode:'seller'};
  });
  const providers=sources.map((sourceId,index)=>{
    if(!complete&&index===1)return {sourceId,status:'not_collected',sourceCount:null,pageCount:null,rawRows:null,paginationProof:null};
    const n=items.filter(row=>row.sourceId===sourceId).length,repeat=n?duplicates:0;
    const paginationProof={version:1,kind:index?'myauto-synthetic-pagination-proof-v1':'autopapa-observed-next-chain-proof-v1',
      scopeSha256:String(index+1).repeat(64),pageCount:1,rawRows:n+repeat,uniqueSourceIds:n,duplicateRows:repeat,
      firstPage:1,terminalPage:1,terminalReceiptSha256:'e'.repeat(64),fixedRequestScope:true,continuousObservedNext:true,
      terminalPagerProven:true,allCanonicalRowsAccountedFor:true,canonicalSelection:'latest_source_observation',upstreamAtomicSnapshot:false};
    return {sourceId,status:'captured_complete',sourceCount:n,pageCount:1,rawRows:n+repeat,paginationProof};
  });
  const providerReferences=complete?sources.map((sourceId,index)=>({sourceId,
    identity:{runId:String(21+index),attempt:'1',revision:'d'.repeat(40)},
    sourceRoot:'catalog/market-rebuild/v1/georgia/runs/'+(21+index)+'/1/source/',collectionSha256:String(index+3).repeat(64)})):undefined;
  if(complete)providers.forEach((provider,index)=>Object.assign(provider,{providerReference:providerReferences[index],
    sourceStartedAt:at,sourceObservedAt:at,sourceFinishedAt:at}));
  const source={identity:{runId:'31',attempt:'1',revision:'b'.repeat(40)},
    sourceRoot:'catalog/market-rebuild/v1/georgia/runs/31/1/source/',collection:{key:'collection.json',bytes:1000,sha256:'a'.repeat(64)},
    sourceStartedAt:at,sourceObservedAt:at,sourceFinishedAt:at,sourceCount:items.length,captureComplete:true,marketCoverageComplete:complete,
    ...(complete?{providerReferences}:{}),
    requiredSourceIds:sources,providers,paginationProof:{version:1,kind:'georgia-provider-pagination-proof-v1',scopeSha256:'c'.repeat(64),
      rawRows:providers.reduce((sum,p)=>sum+(p.rawRows??0),0),uniqueSourceIds:items.length,providers}};
  const snapshot={version:1,updatedAt:at,sourceCount:items.length,items};
  const semanticModels=[{make:'Fixture',model:'Sedan',aliases:[],makeAliases:[]},{make:'Fixture',model:'Hatch',aliases:[],makeAliases:[]}];
  const fxReceipt={version:1,market:'georgia',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf:at,observedAt:at,
    rates:{USD:{currency:'USD',effectiveRate:90.1234,cbrRate:90.1234,nominal:1,rateDate:'2026-12-05',rateSource:'cbr'}}};
  const receipt={version:1,kind:'georgia-pricing-context-v1',market:'georgia',pricingMarket:'georgia',runtimeSha,
    sourceObservedAt:at,pricingAsOf:at,sourceBinding:{sourceCollectionSha:source.collection.sha256,sourceDescriptorSha256:digest(georgiaSourceDescriptor(source))},
    sourceSnapshotSha256:digest(snapshot),semanticModelsSha256:digest(semanticModels),counts:{sourceOffers:count},
    fxBatch:{receipt:fxReceipt,receiptSha256:digest(fxReceipt)}};
  const context={receipt,receiptSha256:digest(receipt)},offers=[],dispositions=[],cityPrices={},calculations={};
  for(const raw of items){
    const n=Number(raw.sourceOfferId),priced=n%5!==0,base=1000000+n*1000+.4;
    const row={...raw,sellerPriceRub:raw.sourcePrice?900000:undefined,calculationStatus:'needs_data'};
    const basis={subtotalRub:base,deliveryRub:0,percents:[]};
    if(priced){
      const parameters={year:raw.year||2020,powerHp:100,fuel:'petrol',engineCc:1600};
      if(n%4===0)row.savedCalculationPreview={version:'fixture-'+n,totalRub:base,parameters,deliveryCity:'',deliveryPricingBasis:basis};
      else row.deliveredCalculationPreview={totalRub:base,deliveryPricingBasis:basis};
      calculations[row.id]={path:n%4===0?'saved_scenario':'seller_preview',parameters,calculation:{totalRub:base,
        breakdown:[{id:'car',amountRub:base,amountType:'fixed'},{id:'rf-delivery',amountRub:0,amountType:'fixed'}],
        deliveryPricingBasis:basis,deliveryQuote:quoteCityDelivery('','georgia'),customs:{status:'ready'},warnings:[]}};
    }
    const prices={baseRub:priced?base:null,values:{},quoteStatuses:{},patches:{}};
    for(const city of [...cities,'__unquoted__']){
      const quote=quoteCityDelivery(city,'georgia');
      const rub=calculatedCatalogPrice(priceCardForCity(offerWithSavedPreview(row),city).offer)||null;
      prices.values[city]=rub;prices.quoteStatuses[city]=quote.status;
      if(priced)prices.patches[city]={totalRub:rub,deliveryQuote:quote,
        deliveryPricingBasis:{subtotalRub:base+quote.amountRub,deliveryRub:quote.amountRub,percents:[]},
        breakdownPatch:{replace:[{id:'rf-delivery',amountRub:quote.amountRub,amountType:'fixed'}],order:['car','rf-delivery']}};
    }
    const admitted=Number.isInteger(raw.year)&&raw.year>=2015;
    offers.push(row);cityPrices[row.id]=prices;dispositions.push({id:row.id,sourceOfferId:row.sourceOfferId,
      state:priced?'priced':row.sellerPriceRub?'seller_only':'unpriced',admitted,
      reason:!Number.isInteger(raw.year)?'unknown_year':raw.year<2015?'before_2015':priced?'seller_preview':'needs_data',missing:priced?[]:['source_price']});
  }
  const preparedBatch={version:1,kind:'georgia-pricing-batch-v1',completed:true,market:'georgia',pricingMarket:'georgia',
    contextReceiptSha256:context.receiptSha256,sourceCollectionSha:source.collection.sha256,runtimeSha,
    sourceObservedAt:at,pricingAsOf:at,networkAttempts:0,storageWrites:0,unsealedReads:0,
    deliveryCities:cities,deliveryTariffVersion:DELIVERY_TARIFF_VERSION,
    deliveryQuoteStatuses:Object.fromEntries(cities.map(city=>[city,quoteCityDelivery(city,'georgia').status])),
    offers,dispositions,cityPrices,calculations};
  return {source,context,normalizedSnapshot:snapshot,semanticModels,preparedBatch};
}
async function build(t,options={}){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-generation-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const f=fixture(options.count??12,options),outputDirectory=path.join(root,'generation');
  return {...f,...await buildGeorgiaGeneration({...f,generationId:'gen_georgia_32_1',outputDirectory}),root,outputDirectory};
}
function batchSlice(batch,from,to){
  const offers=batch.offers.slice(from,to),wanted=new Set(offers.map(row=>row.id));
  return {...batch,offers,dispositions:batch.dispositions.filter(row=>wanted.has(row.id)),
    calculations:Object.fromEntries(Object.entries(batch.calculations).filter(([id])=>wanted.has(id))),
    cityPrices:Object.fromEntries(Object.entries(batch.cityPrices).filter(([id])=>wanted.has(id)))};
}

test('Georgia generation retains all canonical source rows, admits 2015+ without a price/photo quota and preserves fractional city ledgers',async t=>{
  const f=await build(t),query=await openGeorgiaQueryIndex({filename:f.paths.query,manifest:f.queryIndex});t.after(()=>query.close());
  assert.equal(f.manifest.minimumYear,2015);assert.equal(f.manifest.source.marketCoverageComplete,true);
  assert.equal(f.reconciliation.sourceRows,12);assert.equal(f.reconciliation.sourceRawRows,16);
  assert.equal(f.reconciliation.processedRows,12);assert.equal(f.manifest.rows,10);
  assert.equal(f.reconciliation.unknownYearRows,1);assert.equal(f.reconciliation.before2015Rows,1);
  assert.equal(query.query().total,10);assert.equal(query.query({hasPrice:'no'}).total,2);
  const expected=[3,4,7,6,9,8,11,12,5,10].map(n=>f.preparedBatch.offers[n-1]);
  assert.deepEqual(query.query().items.map(row=>row.id),expected.map(row=>row.id));
  assert.equal(f.manifest.canonicalOrder,'runtime-display-source-balance-v1');
  const db=new DatabaseSync(f.paths.details,{readOnly:true});t.after(()=>db.close());
  assert.equal(db.prepare('SELECT COUNT(*) n FROM offers').get().n,12);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM offers WHERE admitted=0').get().n,2);
  const row=f.preparedBatch.offers[2],record=JSON.parse(db.prepare('SELECT json FROM calculations WHERE id=?').get(row.id).json);
  assert.equal(record.calculation.totalRub,f.preparedBatch.cityPrices[row.id].baseRub);
  assert.equal(record.calculation.breakdown.reduce((sum,line)=>sum+line.amountRub,0),record.calculation.totalRub);
  const citySaved=JSON.parse(gunzipSync(db.prepare('SELECT prices_gzip FROM city_ledgers WHERE id=?').get(row.id).prices_gzip));
  for(const city of [...cities,'__unquoted__'])assert.equal(query.get(row.id,city).queryRub,citySaved.values[city]);
  const dispositions=(await fs.readFile(f.paths.dispositions,'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(dispositions.length,12);assert.equal(dispositions.filter(row=>row.decision==='excluded').length,2);
  assert.equal(JSON.parse(await fs.readFile(f.paths.normalized)).snapshot.items.length,12);
});

test('AutoPapa-only preparation explicitly preserves missing MyAuto coverage without calling it empty or complete Georgia',async t=>{
  const f=await build(t,{complete:false});
  assert.equal(f.manifest.source.captureComplete,true);assert.equal(f.manifest.source.marketCoverageComplete,false);
  assert.equal(f.manifest.source.providers[1].status,'not_collected');assert.equal(f.manifest.source.providers[1].sourceCount,null);
  assert.equal(f.manifest.source.withdrawalAuthority,false);assert.equal(f.manifest.activationAuthorized,false);
  assert.equal(f.reconciliation.marketCoverageComplete,false);assert.equal(f.reconciliation.sourceRawRows,14);
});

test('a provider-preserving generation keeps source identity and dates while reconciling fresh raw rows separately from retained input',async t=>{
  const f=fixture(),fresh=f.source.providers[0],old='2026-10-15T00:00:00.000Z';
  for(const offer of [...f.normalizedSnapshot.items,...f.preparedBatch.offers])if(offer.sourceId===sources[1]){
    offer.firstSeenAt=old;offer.updatedAt=old;
  }
  const retainedRows=f.normalizedSnapshot.items.filter(row=>row.sourceId===sources[1]);
  const ref={sourceId:sources[0],identity:{runId:'21',attempt:'1',revision:'d'.repeat(40)},
    sourceRoot:'catalog/market-rebuild/v1/georgia/runs/21/1/source/providers/'+sources[0]+'/',collectionSha256:'3'.repeat(64)};
  fresh.providerReference=ref;
  const retainedBaseline={version:1,kind:'georgia-retained-published-provider-v1',sourceId:sources[1],rowCount:retainedRows.length,
    snapshotUpdatedAt:old,sourceObservedAt:old,availability:'published_provider_available',publishedManifestSha256:'1'.repeat(64),
    publishedMarketEntrySha256:'2'.repeat(64),retainedRowsSha256:digest(retainedRows),objectInventorySha256:'3'.repeat(64),
    objectCount:3,verifiedAt:at,upstreamComplete:false,storageReadbackVerified:true};
  f.source={version:2,kind:'georgia-provider-preserving-source-v2',market:'georgia',sourceIdentity:f.source.identity,
    sourceRoot:f.source.sourceRoot,collection:{...f.source.collection,key:f.source.sourceRoot+'collection.json'},
    sourceCollectionSha:f.source.collection.sha256,sourceStartedAt:at,sourceObservedAt:at,sourceFinishedAt:at,sourceCount:12,totalPageCount:1,
    assemblyComplete:true,captureComplete:false,marketCoverageComplete:false,requiredSourceIds:sources,freshSourceIds:[sources[0]],providerReferences:[ref],
    providers:[fresh,{sourceId:sources[1],status:'retained_previous',sourceCount:retainedRows.length,rawRows:null,pageCount:null,paginationProof:null,
      sourceObservedAt:old,snapshotUpdatedAt:old,baselineSha256:digest(retainedBaseline)}],retainedBaseline,
    paginationProof:{version:2,kind:'georgia-provider-preserving-proof-v2',freshProviderProofSha256:digest(fresh.paginationProof),
      retainedBaselineSha256:digest(retainedBaseline),sourceCount:12},publicationAuthority:false,withdrawalAuthority:false};
  f.context.receipt.sourceBinding.sourceDescriptorSha256=digest(georgiaSourceDescriptor(f.source));
  f.context.receipt.sourceSnapshotSha256=digest(f.normalizedSnapshot);f.context.receiptSha256=digest(f.context.receipt);
  f.preparedBatch.contextReceiptSha256=f.context.receiptSha256;
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-preserving-generation-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const built=await buildGeorgiaGeneration({...f,generationId:'gen_georgia_32_1',outputDirectory:path.join(root,'generation')});
  assert.equal(built.manifest.source.version,2);assert.equal(built.reconciliation.assemblyComplete,true);
  assert.equal(built.reconciliation.captureComplete,false);assert.equal(built.reconciliation.marketCoverageComplete,false);
  assert.equal(built.reconciliation.sourceRawRows,fresh.rawRows);assert.equal(built.reconciliation.retainedInputRows,retainedRows.length);
  assert.equal(built.reconciliation.processedRows,12);assert.equal(built.manifest.rows,10);
  const saved=JSON.parse(await fs.readFile(built.paths.normalized));
  assert.deepEqual(saved.snapshot.items.filter(row=>row.sourceId===sources[1]),retainedRows);
  assert.equal(built.manifest.source.sourceObservedAt,at);assert.equal(built.manifest.source.providers[1].sourceObservedAt,old);
});

test('a complete observed empty Georgia source produces a zero-row generation with both provider proofs',async t=>{
  const f=await build(t,{count:0});
  assert.equal(f.manifest.rows,0);assert.equal(f.manifest.sourceRows,0);assert.equal(f.manifest.source.marketCoverageComplete,true);
  assert.equal((await fs.stat(f.paths.dispositions)).size,0);
  const query=await openGeorgiaQueryIndex({filename:f.paths.query,manifest:f.queryIndex});t.after(()=>query.close());
  assert.deepEqual(query.query().items,[]);assert.deepEqual(query.facets().makes,[]);
});

test('complete source descriptor binds independent provider owners and dates instead of presenting the aggregate clock as every source age',()=>{
  const f=fixture(),older=f.source.providers[0];
  older.sourceStartedAt='2026-12-04T00:00:00.000Z';older.sourceObservedAt='2026-12-04T01:00:00.000Z';older.sourceFinishedAt='2026-12-04T01:01:00.000Z';
  f.source.sourceStartedAt=older.sourceStartedAt;
  const descriptor=georgiaSourceDescriptor(f.source);
  assert.equal(descriptor.sourceObservedAt,at);assert.equal(descriptor.providers[0].sourceObservedAt,older.sourceObservedAt);
  assert.deepEqual(descriptor.providerReferences,f.source.providerReferences);assert.equal(descriptor.totalPageCount,2);
  assert.notEqual(descriptor.providerReferences[0].identity.runId,descriptor.sourceIdentity.runId);
  const missing=structuredClone(f.source);delete missing.providerReferences;
  assert.throws(()=>georgiaSourceDescriptor(missing),/provider_references/);
});

test('source proof, per-provider counts, sealed aliases and minimum year cannot be replaced by caller booleans',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-generation-invalid-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const edits=[
    f=>f.source.marketCoverageComplete=false,
    f=>f.source.paginationProof.rawRows++,
    f=>f.source.providers[0].sourceCount++,
    f=>f.source.collection.sha256='f'.repeat(64),
    f=>{f.source.providerReferences=structuredClone(f.source.providerReferences);f.source.providerReferences[0].collectionSha256='9'.repeat(64);},
    f=>f.source.providers[0].sourceObservedAt='2026-12-06T00:00:00.000Z',
    f=>f.semanticModels.push({make:'Other',model:'Unsealed'}),
    f=>f.preparedBatch.dispositions[0].admitted=true,
    f=>{f.preparedBatch.offers.pop();f.preparedBatch.dispositions.pop();},
  ];
  for(const [index,edit] of edits.entries()){
    const f=fixture();edit(f);const outputDirectory=path.join(root,String(index));
    await assert.rejects(buildGeorgiaGeneration({...f,generationId:'gen_georgia_40_1',outputDirectory}),
      /georgia_generation_(provider_reconciliation|provider_proof|provider_reference_binding|provider_chronology|source_authority|semantic_models|minimum_year|reconciliation)/);
    await assert.rejects(fs.stat(path.join(outputDirectory,'GENERATION.json')),{code:'ENOENT'});
  }
});

test('the complete snapshot is serialized only for initial hash, retained artifact and terminal hash regardless of batch count',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-generation-linear-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const counts=[];
  for(const size of [12,1]){
    const f=fixture(),snapshot=f.normalizedSnapshot,stringify=JSON.stringify;let serializations=0;
    const preparedBatches=async function*(){for(let offset=0;offset<f.preparedBatch.offers.length;offset+=size)
      yield batchSlice(f.preparedBatch,offset,offset+size);};
    JSON.stringify=function(value,...args){if(value===snapshot||value?.snapshot===snapshot)serializations++;return stringify.call(JSON,value,...args);};
    try{
      const built=await buildGeorgiaGeneration({...f,preparedBatch:undefined,preparedBatches:preparedBatches(),
        generationId:'gen_georgia_40_1',outputDirectory:path.join(root,String(size))});
      assert.equal(built.manifest.sourceRows,12);assert.equal(built.manifest.rows,10);
      assert.equal(Object.isFrozen(snapshot),true);assert.equal(Object.isFrozen(snapshot.items),true);
      assert.equal(Object.isFrozen(snapshot.items[0].operational.raw),true);
    }finally{JSON.stringify=stringify;}
    counts.push(serializations);
  }
  assert.deepEqual(counts,[3,3]);
});

test('row and array mutation after an accepted batch cannot change a sealed snapshot or complete its generation',async t=>{
  for(const kind of ['row','array'])await t.test(kind,async t=>{
    const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-generation-tamper-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
    const f=fixture(),outputDirectory=path.join(root,'generation');let attempted=false;
    const preparedBatches=async function*(){yield batchSlice(f.preparedBatch,0,6);yield batchSlice(f.preparedBatch,6,12);};
    await assert.rejects(buildGeorgiaGeneration({...f,preparedBatch:undefined,preparedBatches:preparedBatches(),
      generationId:'gen_georgia_41_1',outputDirectory,onProgress:async value=>{
        if(value.phase==='georgia_preparing'&&!attempted){attempted=true;
          if(kind==='row')f.normalizedSnapshot.items[8].sourcePrice=1;
          else f.normalizedSnapshot.items.push({...f.normalizedSnapshot.items[0]});
        }
      }}),TypeError);
    assert.equal(attempted,true);assert.equal(f.normalizedSnapshot.items.length,12);assert.equal(f.normalizedSnapshot.items[8].sourcePrice,10000);
    await assert.rejects(fs.stat(path.join(outputDirectory,'GENERATION.json')),{code:'ENOENT'});
  });
});

test('snapshot accessors, cycles, proxies and unsupported objects are rejected before hashing or freezing',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-generation-data-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  let getterCalls=0;
  const edits=[
    value=>Object.defineProperty(value.items[0],'dynamic',{enumerable:true,get(){getterCalls++;return 1;}}),
    value=>{value.items[0].cycle=value;},value=>{value.items[0].dynamic=new Date();},
    value=>{value.items[0].dynamic=new Map();},value=>{value.items[0].dynamic=new Proxy({},{get(){throw Error('proxy executed');}});},
    value=>{value.items[0].toJSON=()=>{throw Error('JSON hook executed');};},
  ];
  for(const [index,edit]of edits.entries()){
    const f=fixture();edit(f.normalizedSnapshot);
    await assert.rejects(buildGeorgiaGeneration({...f,generationId:'gen_georgia_42_1',outputDirectory:path.join(root,String(index))}),/georgia_generation_snapshot_data/);
    assert.equal(Object.isFrozen(f.normalizedSnapshot),false);
  }
  assert.equal(getterCalls,0);
});

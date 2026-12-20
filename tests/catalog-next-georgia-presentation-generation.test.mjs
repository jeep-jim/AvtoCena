import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {buildGeorgiaGeneration,georgiaSourceDescriptor} from '../scripts/catalog-next/georgia-generation.mjs';
import {buildGeorgiaPresentationGeneration,buildGeorgiaPreparedPresentationGeneration,
  buildGeorgiaPriceComparisonGeneration,buildGeorgiaPreparedPriceComparisonGeneration,
  buildGeorgiaPartialPresentationGeneration,verifyGeorgiaPreparedPresentationInput} from '../scripts/catalog-next/georgia-presentation-generation.mjs';
import {captureGeorgiaPresentationSources,georgiaSavedGalleryAccessRefusal,
  isVerifiedGeorgiaGalleryAccessRefusal} from '../scripts/catalog-next/georgia-presentation-capture.mjs';
import {parseAutoPapaSavedGallery} from '../scripts/catalog-next/georgia-autopapa-gallery.mjs';
import {createGeorgiaHistoricalFx,historicalGeorgiaFxRequest} from '../scripts/catalog-next/georgia-presentation-fx.mjs';
import {quoteCityDelivery,DELIVERY_TARIFF_VERSION} from '../apps/web/lib/catalog/city-delivery.ts';

const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const auto='autopapa_georgia_open',myauto='myauto_georgia_list',at='2026-12-06T11:22:14.100Z',later='2026-12-07T09:00:00.000Z';
const runtimeSha='1d5bb7455c162a65bf06e1b20f392122badfad66',generationId='gen_georgia_72_1';
const cities=['Новокузнецк','Красноярск'],flag='https://autopapa.ge/system/flags/2.jpg';
const original='https://autopapa.ge/system/car/photos/001/000/001/original.jpg';
const originalImage={id:hash(original),url:original,objectKey:'',checksum:'',size:0,mimeType:''};
function generationInput(){
  const sourceIds=[auto,myauto],sourceOfferIds=['900410','951653','900411','900412','900413','900414'];
  const items=sourceOfferIds.map((sourceOfferId,index)=>{const sourceId=index===5?myauto:auto;return {
    id:hash(sourceId+':'+sourceOfferId).slice(0,24),market:'georgia',sourceId,sourceOfferId,offerType:'fixed',status:'active',
    make:'Fixture',model:'Model',year:index===4?2014:2021,powerHp:100,engineCc:1600,fuel:'petrol',mileageKm:50000,
    sourcePrice:index===3?null:10000,sourceCurrency:'USD',updatedAt:at,firstSeenAt:at,
    images:[originalImage,{...originalImage,id:hash(flag),url:flag}],cardImageUrl:original,
    operational:{sourceUrl:'https://autopapa.ge/en/usd/fixture/model/'+sourceOfferId,raw:{sourcePrice:10000,unchanged:true}},
  };});
  const providers=sourceIds.map((sourceId,index)=>{const count=items.filter(row=>row.sourceId===sourceId).length;
    const reference={sourceId,identity:{runId:String(21+index),attempt:'1',revision:'d'.repeat(40)},
      sourceRoot:'catalog/market-rebuild/v1/georgia/runs/'+(21+index)+'/1/source/',collectionSha256:String(index+3).repeat(64)};
    return {sourceId,status:'captured_complete',sourceCount:count,pageCount:1,rawRows:count,providerReference:reference,
      sourceStartedAt:at,sourceObservedAt:at,sourceFinishedAt:at,
      paginationProof:{version:1,kind:index?'myauto-synthetic-pagination-proof-v1':'autopapa-observed-next-chain-proof-v1',
        scopeSha256:String(index+1).repeat(64),pageCount:1,rawRows:count,uniqueSourceIds:count,duplicateRows:0,
        firstPage:1,terminalPage:1,terminalReceiptSha256:'e'.repeat(64),fixedRequestScope:true,continuousObservedNext:true,
        terminalPagerProven:true,allCanonicalRowsAccountedFor:true,canonicalSelection:'latest_source_observation',upstreamAtomicSnapshot:false}};});
  const source={identity:{runId:'31',attempt:'1',revision:'b'.repeat(40)},sourceRoot:'catalog/market-rebuild/v1/georgia/runs/31/1/source/',
    collection:{key:'collection.json',bytes:1000,sha256:'a'.repeat(64)},sourceStartedAt:at,sourceObservedAt:at,sourceFinishedAt:at,
    sourceCount:items.length,captureComplete:true,marketCoverageComplete:true,requiredSourceIds:sourceIds,providers,
    providerReferences:providers.map(row=>row.providerReference),paginationProof:{version:1,kind:'georgia-provider-pagination-proof-v1',
      scopeSha256:'c'.repeat(64),rawRows:items.length,uniqueSourceIds:items.length,providers}};
  const normalizedSnapshot={version:1,updatedAt:at,sourceCount:items.length,items};
  const semanticModels=[{make:'Fixture',model:'Model',aliases:[],makeAliases:[]}];
  const rate={currency:'USD',cbrRate:83.3782,nominal:1,effectiveRate:83.3782,rateDate:'2026-12-05',rateSource:'cbr_live'};
  const fxReceipt={version:1,market:'georgia',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf:at,observedAt:at,rates:{USD:rate}};
  const receipt={version:1,kind:'georgia-pricing-context-v1',market:'georgia',pricingMarket:'georgia',runtimeSha,
    sourceObservedAt:at,pricingAsOf:at,sourceBinding:{sourceCollectionSha:source.collection.sha256,sourceDescriptorSha256:digest(georgiaSourceDescriptor(source))},
    sourceSnapshotSha256:digest(normalizedSnapshot),semanticModelsSha256:digest(semanticModels),counts:{sourceOffers:items.length},
    fxBatch:{receipt:fxReceipt,receiptSha256:digest(fxReceipt)}};
  const context={receipt,receiptSha256:digest(receipt)},offers=[],dispositions=[],calculations={},cityPrices={};
  for(const [index,raw] of items.entries()){
    const priced=[0,1,4].includes(index),base=1000000+index*1000+.4;
    const currencyRate={...rate,sourcePrice:raw.sourcePrice||0,sourcePriceRub:raw.sourcePrice?833782:0};
    const row={...raw,totalRub:priced?base:null,sellerPriceRub:raw.sourcePrice?833782:null,catalogPricingMode:'seller',
      calculationStatus:'needs_data',calculationSnapshot:{currencyRate}};
    if(priced){row.savedCalculationPreview={version:'fixture-'+index,totalRub:base,currencyRate:{...currencyRate},deliveryCity:''};
      calculations[row.id]={path:'saved_scenario',parameters:{year:row.year,fuel:'petrol',engineCc:1600,powerHp:100},
        calculation:{totalRub:base,currencyRate:{...currencyRate},breakdown:[{id:'car',amountRub:base,amountType:'fixed'},
          {id:'rf-delivery',amountRub:0,amountType:'fixed'}],deliveryQuote:quoteCityDelivery('','georgia'),warnings:[]}};}
    const prices={baseRub:priced?base:null,values:{},quoteStatuses:{},patches:{}};
    for(const city of [...cities,'__unquoted__']){const quote=quoteCityDelivery(city,'georgia');
      const rub=priced?base+quote.amountRub:null;prices.values[city]=rub;prices.quoteStatuses[city]=quote.status;
      if(priced)prices.patches[city]={totalRub:rub,deliveryQuote:quote,
        breakdownPatch:{replace:[{id:'rf-delivery',amountRub:quote.amountRub,amountType:'fixed'}],order:['car','rf-delivery']}};}
    offers.push(row);cityPrices[row.id]=prices;dispositions.push({id:row.id,sourceOfferId:row.sourceOfferId,admitted:row.year>=2015,
      state:priced?'priced':row.sellerPriceRub?'seller_only':'unpriced',reason:row.year<2015?'before_2015':priced?'saved_scenario':'needs_data',missing:[]});
  }
  const preparedBatch={version:1,kind:'georgia-pricing-batch-v1',completed:true,market:'georgia',pricingMarket:'georgia',
    contextReceiptSha256:context.receiptSha256,sourceCollectionSha:source.collection.sha256,runtimeSha,sourceObservedAt:at,pricingAsOf:at,
    networkAttempts:0,storageWrites:0,unsealedReads:0,deliveryCities:cities,deliveryTariffVersion:DELIVERY_TARIFF_VERSION,
    deliveryQuoteStatuses:Object.fromEntries(cities.map(city=>[city,quoteCityDelivery(city,'georgia').status])),
    offers,dispositions,calculations,cityPrices};
  return {source,context,normalizedSnapshot,semanticModels,preparedBatch};
}
function html(url,count=2,drive=null){
  const images=Array.from({length:count},(_,i)=>'https://autopapa.ge/system/car/photos/001/001/'+String(i+1).padStart(3,'0')+'/original.jpg');
  const specs=drive?'<section class="box" aria-labelledby="h-specs"><h2 id="h-specs">Specifications</h2><div class="specs">'
    +'<div><span class="k">Drive </span><span class="v">'+drive+'</span></div></div></section>':'';
  return '<!DOCTYPE html><html><head><link rel="canonical" href="'+url+'"></head><body><div data-gallery>'
    +'<span data-gallery-count>1 / '+count+'</span><img data-gallery-main src="'+images[0]+'"><div data-gallery-thumbs>'
    +images.map((url,i)=>'<button aria-label="'+(i+1)+'" data-full="'+url+'"><img src="'+url+'"></button>').join('')
    +'</div></div>'+specs+'<img src="'+flag+'"></body></html>';
}
function rawRecord(row,{count=2,status=200,invalid=false,drive=null}={}){
  const bytes=Buffer.from(invalid?'<html><title>Changed layout</title></html>':status===200?html(row.operational.sourceUrl,count,drive):'not available');
  return {version:1,sourceOfferId:row.sourceOfferId,offerId:row.id,sourceUrl:row.operational.sourceUrl,observedAt:later,
    responseUrl:row.operational.sourceUrl,httpStatus:status,contentType:'text/html; charset=utf-8',body:{bytes:bytes.length,sha256:hash(bytes),base64:bytes.toString('base64')}};
}
function replay(raw){
  const {base64,...body}=raw.body;let gallery=null,errorCode=null;
  try{gallery=parseAutoPapaSavedGallery({...raw,bytes:Buffer.from(base64,'base64'),expectedBytes:body.bytes,expectedSha256:body.sha256});}
  catch(error){errorCode=error.message;}
  return {...raw,body,gallery,errorCode};
}
async function writeJournal(f,records){
  const bytes=Buffer.from(records.map(row=>JSON.stringify(row)+'\n').join(''));
  await fs.writeFile(f.journal,bytes);return {filename:f.journal,name:'GALLERY_SOURCE.ndjson',bytes:bytes.length,sha256:hash(bytes),parts:[],durableReadbackVerified:true};
}
async function setup(t,{failures=true,drive=null}={}){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-presentation-generation-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const input=generationInput(),parentDirectory=path.join(root,'parent');
  const built=await buildGeorgiaGeneration({...input,generationId:'gen_georgia_71_1',outputDirectory:parentDirectory});
  await fs.writeFile(path.join(parentDirectory,'PRICING_CONTEXT.tar.gz'),Buffer.from('synthetic sealed pricing context bytes'));
  const owner={runId:'71',attempt:'1',revision:'f'.repeat(40)},files=[];
  for(const name of (await fs.readdir(parentDirectory)).sort()){const bytes=await fs.readFile(path.join(parentDirectory,name));
    files.push({name,bytes:bytes.length,sha256:hash(bytes),parts:[]});}
  const parentReceipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',owner,
    root:'catalog/market-rebuild/v1/georgia/runs/71/1/generation',binding:{market:'georgia',generationId:built.manifest.generationId,
      runtimeSha,sourceDescriptorSha256:built.files.source.sha256,generationManifestSha256:built.manifestSha256},
    files,totalBytes:files.reduce((n,file)=>n+file.bytes,0),storedBytes:0,published:false,liveCatalogWrites:0,deletions:0};
  const expectedParentReference={generationId:built.manifest.generationId,manifestSha256:built.manifestSha256,
    sourceObservedAt:at,pricingAsOf:at,sourceRoot:input.source.sourceRoot,receiptSha256:digest(parentReceipt),runtimeSha,
    sourceReceiptSha256:input.source.collection.sha256,owner};
  const fx=input.context.receipt.fxBatch,request=historicalGeorgiaFxRequest(fx);
  const xml=Buffer.from('<ValCurs Date="04.12.2026"><Valute ID="R01235"><CharCode>USD</CharCode><Nominal>1</Nominal><Value>82,3782</Value></Valute></ValCurs>');
  const historicalFx=createGeorgiaHistoricalFx({currentFxBatch:fx,...request,responseUrl:request.requestUrl,
    httpStatus:200,contentType:'application/xml',observedAt:later,bytes:xml});
  const raw=input.preparedBatch.offers.filter(row=>row.sourceId===auto).map((row,index)=>rawRecord(row,
    {count:index===0?18:2,status:failures&&index===2?404:200,invalid:failures&&index===3,drive:index===0?drive:null}));
  const f={root,journal:path.join(root,'gallery.ndjson'),input,built,raw};
  const gallerySourceFile=await writeJournal(f,raw),args={parentDirectory,parentReceipt,expectedParentReference,generationId,
    outputDirectory:path.join(root,'derivative'),galleryRecords:raw.map(replay),gallerySourceFile,historicalFx};
  return {...f,args};
}
async function snapshots(directory){
  return Object.fromEntries(await Promise.all((await fs.readdir(directory)).map(async name=>[name,hash(await fs.readFile(path.join(directory,name)))])));
}
const open=filename=>new DatabaseSync(filename,{readOnly:true,allowExtension:false});

test('derivative restores complete galleries and saved FX comparison while preserving every row, price, city ledger and source byte',async t=>{
  const f=await setup(t),before=await snapshots(f.args.parentDirectory),result=await buildGeorgiaPresentationGeneration(f.args);
  assert.deepEqual(await snapshots(f.args.parentDirectory),before);
  assert.equal(result.manifest.generationId,generationId);assert.equal(result.manifest.pricingAsOf,at);assert.equal(result.manifest.sourceObservedAt,at);
  assert.equal(Object.keys(result.files).length,13);
  assert.equal(result.files['GENERATION.json'],result.manifestPath);
  assert.equal(result.files['PRICING_CONTEXT.tar.gz'],path.join(f.args.outputDirectory,'PRICING_CONTEXT.tar.gz'));
  for(const [name,filename] of Object.entries(result.files))assert.equal(path.basename(filename),name);
  assert.equal(result.queryIndex.frozenPricesSha256,f.built.queryIndex.frozenPricesSha256);
  assert.deepEqual(result.reconciliation,{...f.built.reconciliation,generationId});
  for(const name of ['SOURCE.json','FX_RECEIPT.json','RUNTIME_CONTEXT.json','FILTER_SEMANTICS.json','NORMALIZED.json','PRICING_CONTEXT.tar.gz'])
    assert.deepEqual(await fs.readFile(path.join(f.args.outputDirectory,name)),await fs.readFile(path.join(f.args.parentDirectory,name)));
  assert.deepEqual(await fs.readFile(result.paths.gallerySource),await fs.readFile(f.journal));
  const parent=open(f.built.paths.details),next=open(result.paths.details);t.after(()=>{parent.close();next.close();});
  assert.equal(next.prepare('SELECT COUNT(*) n FROM offers').get().n,6);assert.equal(next.prepare('SELECT COUNT(*) n FROM offers WHERE admitted=0').get().n,1);
  for(const row of parent.prepare('SELECT * FROM offers').iterate()){
    const changed=next.prepare('SELECT * FROM offers WHERE id=?').get(row.id),old=JSON.parse(row.full_json),updated=JSON.parse(changed.full_json);
    assert.equal(changed.canonical_ordinal,row.canonical_ordinal);assert.equal(changed.admitted,row.admitted);
    assert.equal(updated.totalRub,old.totalRub);assert.equal(updated.sellerPriceRub,old.sellerPriceRub);
    assert.equal(updated.updatedAt,old.updatedAt);assert.deepEqual(updated.operational,old.operational);
    assert.equal(updated.calculationSnapshot.currencyRate.effectiveRate,83.3782);
    assert.equal(updated.calculationSnapshot.currencyRate.previousEffectiveRate,82.3782);
    assert.equal(updated.calculationSnapshot.currencyRate.rateDelta,1);
    const oldCity=parent.prepare('SELECT * FROM city_ledgers WHERE id=?').get(row.id),newCity=next.prepare('SELECT * FROM city_ledgers WHERE id=?').get(row.id);
    assert.deepEqual(newCity,oldCity);
    const oldCalculation=parent.prepare('SELECT * FROM calculations WHERE id=?').get(row.id),newCalculation=next.prepare('SELECT * FROM calculations WHERE id=?').get(row.id);
    if(oldCalculation){const a=JSON.parse(oldCalculation.json),b=JSON.parse(newCalculation.json);
      assert.deepEqual(b.calculation.breakdown,a.calculation.breakdown);assert.equal(b.calculation.totalRub,a.calculation.totalRub);
      assert.equal(b.calculation.currencyRate.previousRateDate,'2026-12-04');}
    if(old.sourceOfferId==='900410'){assert.equal(updated.images.length,18);assert.equal(JSON.parse(changed.projection_json).images.length,18);}
    if(old.sourceOfferId==='900411'||old.sourceOfferId==='900412'){assert.deepEqual(updated.images,[originalImage]);assert.equal(updated.cardImageUrl,original);}
    if(old.sourceId===myauto)assert.deepEqual(updated.images,old.images);
  }
  assert.deepEqual(result.presentation.gallery.coverage,{eligibleRows:5,attemptedRows:5,completeRows:3,retainedRows:2,
    httpUnavailableRows:1,parseFailureRows:1,images:22,galleryComplete:false});
  assert.equal(result.manifest.presentationEnrichment.parent.manifestSha256,f.built.manifestSha256);
  const dispositions=(await fs.readFile(result.paths.dispositions,'utf8')).trim().split('\n').map(JSON.parse);
  for(const row of dispositions){const stored=next.prepare('SELECT * FROM offers WHERE id=?').get(row.id);
    assert.equal(row.detailSha256,stored.full_sha256);assert.equal(row.projectionSha256,stored.projection_sha256);}
});

test('exact saved AutoPapa drive reaches details, preview and query filters without changing prices or unrelated rows',async t=>{
  const f=await setup(t,{failures:false,drive:'four-wheel drive'}),target=f.input.preparedBatch.offers.find(row=>row.sourceId===auto);
  const result=await buildGeorgiaPresentationGeneration(f.args);
  assert.equal(result.presentation.changes.driveRows,1);
  assert.deepEqual(result.presentation.gallery.records[0].drive,
    {status:'exact',value:'awd',rawValue:'four-wheel drive',source:'autopapa_detail_spec_v1'});
  assert.equal(result.queryIndex.frozenPricesSha256,f.built.queryIndex.frozenPricesSha256);
  const parent=open(f.built.paths.details),details=open(result.paths.details),query=open(result.paths.query);
  t.after(()=>{parent.close();details.close();query.close();});
  const before=parent.prepare('SELECT full_json,projection_json FROM offers WHERE id=?').get(target.id);
  const after=details.prepare('SELECT full_json,projection_json FROM offers WHERE id=?').get(target.id);
  const oldFull=JSON.parse(before.full_json),full=JSON.parse(after.full_json),projection=JSON.parse(after.projection_json);
  assert.ok(!oldFull.drive);assert.equal(full.drive,'awd');assert.equal(projection.drive,'awd');
  assert.equal(full.totalRub,oldFull.totalRub);assert.equal(full.sellerPriceRub,oldFull.sellerPriceRub);
  assert.deepEqual(full.operational,oldFull.operational);
  assert.equal(query.prepare('SELECT drive_key FROM cards WHERE id=?').get(target.id).drive_key,'awd');
  assert.equal(query.prepare('SELECT drive FROM facet_labels WHERE id=?').get(target.id).drive,'awd');
  assert.equal(query.prepare("SELECT COUNT(*) n FROM cards WHERE drive_key='awd'").get().n,1);
  for(const row of details.prepare('SELECT id,full_json FROM offers WHERE id<>?').all(target.id))assert.ok(!JSON.parse(row.full_json).drive);
  assert.deepEqual(await fs.readFile(result.files['NORMALIZED.json']),await fs.readFile(path.join(f.args.parentDirectory,'NORMALIZED.json')));
});

test('a complete gallery census is independent of full-market source coverage and does not alter publication authority',async t=>{
  const f=await setup(t,{failures:false}),result=await buildGeorgiaPresentationGeneration(f.args);
  assert.equal(result.presentation.gallery.coverage.galleryComplete,true);assert.equal(result.presentation.gallery.coverage.completeRows,5);
  assert.equal(result.manifest.source.marketCoverageComplete,f.built.manifest.source.marketCoverageComplete);
  assert.equal(result.manifest.published,false);assert.equal(result.manifest.activationAuthorized,false);
});

test('raw journal and verified parser identities must bind, with no missing, duplicate or serialized gallery authority',async t=>{
  for(const kind of ['raw','missing','duplicate','serialized','parent_identity'])await t.test(kind,async t=>{
    const f=await setup(t);
    if(kind==='raw'){const raw=structuredClone(f.raw);raw[0].body.base64=Buffer.from('tampered').toString('base64');f.args.gallerySourceFile=await writeJournal(f,raw);}
    if(kind==='missing')f.args.galleryRecords=f.args.galleryRecords.slice(1);
    if(kind==='duplicate')f.args.galleryRecords[1]=f.args.galleryRecords[0];
    if(kind==='serialized')f.args.galleryRecords[0].gallery=structuredClone(f.args.galleryRecords[0].gallery);
    if(kind==='parent_identity'){const raw=structuredClone(f.raw);raw[0].sourceUrl=raw[0].sourceUrl.replace('fixture/model','other/model');raw[0].responseUrl=raw[0].sourceUrl;
      f.args.gallerySourceFile=await writeJournal(f,raw);f.args.galleryRecords=raw.map(replay);}
    await assert.rejects(buildGeorgiaPresentationGeneration(f.args),/gallery_/);
    await assert.rejects(fs.stat(path.join(f.args.outputDirectory,'GENERATION.json')),error=>error.code==='ENOENT');
  });
});

test('parent receipt, restored bytes and historical FX bindings are checked before any derivative exposure',async t=>{
  for(const kind of ['receipt','file','fx_receipt','fx_raw','fx_normalized','authority'])await t.test(kind,async t=>{
    const f=await setup(t);
    if(kind==='receipt')f.args.parentReceipt.binding.runtimeSha='c'.repeat(40);
    if(kind==='file')await fs.appendFile(path.join(f.args.parentDirectory,'PRICING_CONTEXT.tar.gz'),'tampered');
    if(kind==='fx_receipt')f.args.historicalFx.parentFxReceiptSha256='0'.repeat(64);
    if(kind==='fx_raw')f.args.historicalFx.observations[0].bodyBase64=Buffer.from('changed').toString('base64');
    if(kind==='fx_normalized')f.args.historicalFx.previousRates.USD.effectiveRate=82;
    if(kind==='authority')f.args.assertAuthority=async()=>false;
    await assert.rejects(buildGeorgiaPresentationGeneration(f.args),/georgia_presentation_/);
    await assert.rejects(fs.stat(path.join(f.args.outputDirectory,'GENERATION.json')),error=>error.code==='ENOENT');
  });
});

test('late authority loss leaves no completed manifest and never mutates the parent',async t=>{
  const f=await setup(t),before=await snapshots(f.args.parentDirectory);let calls=0;
  f.args.assertAuthority=async()=>++calls<5;
  await assert.rejects(buildGeorgiaPresentationGeneration(f.args),/authority/);
  assert.deepEqual(await snapshots(f.args.parentDirectory),before);
  await assert.rejects(fs.stat(path.join(f.args.outputDirectory,'GENERATION.json')),error=>error.code==='ENOENT');
});

test('a retry keeps the prior response body and binds it independently to the final gallery',async t=>{
  const f=await setup(t),body=Buffer.from('synthetic transient failure');
  f.raw[0].attempts=[{observedAt:'2026-12-07T08:59:00.000Z',responseUrl:f.raw[0].sourceUrl,httpStatus:503,contentType:'text/html',
    body:{bytes:body.length,sha256:hash(body),base64:body.toString('base64')}}];
  f.args.gallerySourceFile=await writeJournal(f,f.raw);f.args.galleryRecords=f.raw.map(replay);
  const result=await buildGeorgiaPresentationGeneration(f.args);
  assert.equal(result.presentation.gallery.records[0].attemptCount,2);
  assert.ok((await fs.readFile(result.paths.gallerySource,'utf8')).includes(body.toString('base64')));
});

test('same-byte parent or raw-journal rewrites during replay still invalidate immutable inputs',async t=>{
  for(const kind of ['parent','raw'])await t.test(kind,async t=>{
    const f=await setup(t),records=f.args.galleryRecords;
    f.args.galleryRecords=(async function*(){
      const file=kind==='parent'?path.join(f.args.parentDirectory,'PRICING_CONTEXT.tar.gz'):f.journal;
      await fs.writeFile(file,await fs.readFile(file));
      yield* records;
    })();
    await assert.rejects(buildGeorgiaPresentationGeneration(f.args),kind==='parent'?/parent_file_changed/:/gallery_source_changed/);
    await assert.rejects(fs.stat(path.join(f.args.outputDirectory,'GENERATION.json')),error=>error.code==='ENOENT');
  });
});

async function freshArgs(f){
  const archiveDirectory=path.join(f.root,'context-archive');await fs.mkdir(archiveDirectory);
  const pricingContextArchive=path.join(archiveDirectory,'PRICING_CONTEXT.tar.gz');
  await fs.rename(path.join(f.args.parentDirectory,'PRICING_CONTEXT.tar.gz'),pricingContextArchive);
  return {preparedGeneration:f.built,pricingContextArchive,context:f.input.context,source:f.input.source,
    generationId:f.built.manifest.generationId,outputDirectory:path.join(f.root,'fresh-completed'),
    galleryRecords:f.args.galleryRecords,gallerySourceFile:f.args.gallerySourceFile,historicalFx:f.args.historicalFx};
}

test('fresh completion verifies actual local preparation before capture and preserves its canonical generation without a private parent',async t=>{
  const f=await setup(t),args=await freshArgs(f),before=await snapshots(f.args.parentDirectory);
  const checked=await verifyGeorgiaPreparedPresentationInput(args);
  assert.equal(checked.generationId,f.built.manifest.generationId);assert.equal(checked.manifestSha256,f.built.manifestSha256);
  assert.equal(checked.contextReceiptSha256,f.input.context.receiptSha256);
  assert.equal(checked.pricingContextArchive.sha256,hash(await fs.readFile(args.pricingContextArchive)));
  await assert.rejects(fs.stat(args.outputDirectory),error=>error.code==='ENOENT');
  const result=await buildGeorgiaPreparedPresentationGeneration(args),enrichment=result.manifest.presentationEnrichment;
  assert.equal(result.manifest.generationId,f.built.manifest.generationId);
  assert.equal(result.queryIndex.frozenPricesSha256,f.built.queryIndex.frozenPricesSha256);
  assert.equal(enrichment.kind,'georgia-prepared-presentation-completion-v1');assert.equal(enrichment.parent,undefined);
  assert.deepEqual(enrichment.preparedInput,{generationId:f.built.manifest.generationId,manifestSha256:f.built.manifestSha256,
    contextReceiptSha256:f.input.context.receiptSha256});
  assert.equal(result.presentation.parent,undefined);assert.deepEqual(result.presentation.preparedInput,enrichment.preparedInput);
  assert.equal(result.manifest.published,false);assert.equal(result.manifest.activationAuthorized,false);
  assert.equal(Object.keys(result.files).length,13);
  assert.deepEqual(await fs.readFile(result.files['PRICING_CONTEXT.tar.gz']),await fs.readFile(args.pricingContextArchive));
  assert.deepEqual(await snapshots(f.args.parentDirectory),before);
  assert.deepEqual(result.reconciliation,f.built.reconciliation);
});

test('fresh completion rejects fabricated or changed local preparation authority before capture',async t=>{
  for(const kind of ['serialized','changed_result','context','source','generation','manifest_bytes','archive_symlink','authority'])await t.test(kind,async t=>{
    const f=await setup(t),args=await freshArgs(f);
    if(kind==='serialized')args.preparedGeneration=structuredClone(args.preparedGeneration);
    if(kind==='changed_result')args.preparedGeneration.manifest.rows++;
    if(kind==='context')args.context={...args.context,receipt:{...args.context.receipt,pricingAsOf:later}};
    if(kind==='source')args.source={...args.source,collection:{...args.source.collection,sha256:'0'.repeat(64)}};
    if(kind==='generation')args.generationId='gen_georgia_99_1';
    if(kind==='manifest_bytes'){await fs.chmod(args.preparedGeneration.manifestPath,0o600);await fs.appendFile(args.preparedGeneration.manifestPath,' ');}
    if(kind==='archive_symlink'){const original=args.pricingContextArchive+'.original';await fs.rename(args.pricingContextArchive,original);await fs.symlink(original,args.pricingContextArchive);}
    if(kind==='authority')args.assertAuthority=async()=>false;
    await assert.rejects(verifyGeorgiaPreparedPresentationInput(args),/georgia_(?:presentation_generation|generation)_/);
    await assert.rejects(fs.stat(args.outputDirectory),error=>error.code==='ENOENT');
  });
});

test('private recovery still forbids a same-generation self-parent after shared fresh transformation is introduced',async t=>{
  const f=await setup(t);f.args.generationId=f.built.manifest.generationId;
  await assert.rejects(buildGeorgiaPresentationGeneration(f.args),/directory_scope/);
  await assert.rejects(fs.stat(f.args.outputDirectory),error=>error.code==='ENOENT');
});

test('fresh context mutation during capture replay cannot publish a completion',async t=>{
  const f=await setup(t),args=await freshArgs(f),records=args.galleryRecords;
  args.galleryRecords=(async function*(){args.context.receipt.pricingAsOf=later;yield* records;})();
  await assert.rejects(buildGeorgiaPreparedPresentationGeneration(args),/prepared_inputs_changed/);
  await assert.rejects(fs.stat(path.join(args.outputDirectory,'GENERATION.json')),error=>error.code==='ENOENT');
});

function priceOnlyArgs(args){
  const {galleryRecords:_,gallerySourceFile:__,...rest}=args;return rest;
}
function withoutComparison(value){
  if(Array.isArray(value))return value.map(withoutComparison);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value)
    .filter(([key])=>!['previousEffectiveRate','previousRateDate','rateDelta'].includes(key))
    .map(([key,child])=>[key,withoutComparison(child)]));
  return value;
}
function assertPriceOnlyRows(parentFilename,nextFilename){
  const parent=open(parentFilename),next=open(nextFilename);
  try{
    for(const old of parent.prepare('SELECT * FROM offers ORDER BY id').iterate()){
      const row=next.prepare('SELECT * FROM offers WHERE id=?').get(old.id);
      assert.equal(row.canonical_ordinal,old.canonical_ordinal);assert.equal(row.admitted,old.admitted);
      for(const name of ['full_json','projection_json']){
        const before=JSON.parse(old[name]),after=JSON.parse(row[name]);
        assert.deepEqual(withoutComparison(after),before);
        assert.deepEqual(after.images,before.images);assert.equal(after.cardImageUrl,before.cardImageUrl);
        assert.equal(after.calculationSnapshot.currencyRate.previousEffectiveRate,82.3782);
        assert.equal(after.calculationSnapshot.currencyRate.previousRateDate,'2026-12-04');
        assert.equal(after.calculationSnapshot.currencyRate.rateDelta,1);
      }
    }
    for(const old of parent.prepare('SELECT * FROM calculations ORDER BY id').iterate()){
      const row=next.prepare('SELECT * FROM calculations WHERE id=?').get(old.id);
      assert.deepEqual(withoutComparison(JSON.parse(row.json)),JSON.parse(old.json));
      assert.equal(JSON.parse(row.json).calculation.currencyRate.rateDelta,1);
    }
    assert.deepEqual(next.prepare('SELECT * FROM city_ledgers ORDER BY id').all(),parent.prepare('SELECT * FROM city_ledgers ORDER BY id').all());
  }finally{parent.close();next.close();}
}

test('saved price comparison needs no gallery and changes only three display fields, retaining all images and monetary bytes',async t=>{
  const f=await setup(t),before=await snapshots(f.args.parentDirectory),args=priceOnlyArgs(f.args);
  // A price-only invocation has no journal capability and cannot consume it.
  await fs.unlink(f.journal);
  const result=await buildGeorgiaPriceComparisonGeneration(args),enrichment=result.manifest.presentationEnrichment;
  assert.deepEqual(await snapshots(f.args.parentDirectory),before);
  assert.equal(Object.keys(result.files).length,12);assert.equal(result.files['GALLERY_SOURCE.ndjson'],undefined);
  assert.equal(result.paths.gallerySource,undefined);assert.equal(enrichment.gallerySource,undefined);
  assert.equal(enrichment.kind,'georgia-saved-presentation-derivative-v1');assert.equal(enrichment.scope,'price_comparison_only');
  assert.deepEqual(enrichment.parent,{generationId:f.built.manifest.generationId,manifestSha256:f.built.manifestSha256});
  assert.deepEqual(enrichment.gallery,{eligibleRows:5,attemptedRows:0,completeRows:0,retainedRows:5,httpUnavailableRows:0,
    parseFailureRows:0,images:0,galleryComplete:false,status:'not_requested',unattemptedRows:5});
  assert.equal(result.presentation.gallery.sourceFile,undefined);assert.equal(result.presentation.gallery.durableReadbackVerified,undefined);
  assert.deepEqual(result.presentation.gallery.records,[]);assert.equal(result.presentation.changes.galleryRows,0);
  assert.equal(result.queryIndex.frozenPricesSha256,f.built.queryIndex.frozenPricesSha256);
  assert.equal(result.manifest.sourceObservedAt,at);assert.equal(result.manifest.pricingAsOf,at);
  assert.deepEqual(result.reconciliation,{...f.built.reconciliation,generationId});
  for(const name of ['SOURCE.json','FX_RECEIPT.json','RUNTIME_CONTEXT.json','FILTER_SEMANTICS.json','NORMALIZED.json','PRICING_CONTEXT.tar.gz'])
    assert.deepEqual(await fs.readFile(result.files[name]),await fs.readFile(path.join(args.parentDirectory,name)));
  assertPriceOnlyRows(f.built.paths.details,result.paths.details);
});

test('fresh price comparison retains genuine unpublished identity and cannot imply gallery coverage',async t=>{
  const f=await setup(t),args=priceOnlyArgs(await freshArgs(f)),before=await snapshots(f.args.parentDirectory);
  const verified=await verifyGeorgiaPreparedPresentationInput(args),result=await buildGeorgiaPreparedPriceComparisonGeneration(args);
  assert.equal(result.manifest.generationId,args.generationId);assert.equal(result.manifest.presentationEnrichment.kind,'georgia-prepared-presentation-completion-v1');
  assert.equal(result.manifest.presentationEnrichment.parent,undefined);assert.equal(result.manifest.presentationEnrichment.scope,'price_comparison_only');
  assert.equal(result.manifest.presentationEnrichment.preparedInput.manifestSha256,verified.manifestSha256);
  assert.equal(result.manifest.presentationEnrichment.gallery.status,'not_requested');assert.equal(result.manifest.presentationEnrichment.gallery.galleryComplete,false);
  assert.equal(Object.keys(result.files).length,12);assert.deepEqual(result.reconciliation,f.built.reconciliation);
  assert.equal(result.manifest.published,false);assert.equal(result.manifest.activationAuthorized,false);
  assert.deepEqual(await snapshots(f.args.parentDirectory),before);assertPriceOnlyRows(f.built.paths.details,result.paths.details);
});

async function captureRefusal(t,f,generationId,{foreign=false,censusDelta=false}={}){
  const directory=path.join(f.root,'refused-capture');await fs.mkdir(directory);const objects=new Map();
  let offers=structuredClone(f.input.preparedBatch.offers.filter(row=>row.sourceId===auto));
  if(foreign){offers[0].sourceOfferId='999999';offers[0].id=hash(auto+':999999').slice(0,24);offers[0].operational.sourceUrl='https://autopapa.ge/en/usd/fixture/model/999999';}
  if(censusDelta)offers.pop();
  const owner=/^gen_georgia_([1-9]\d*)_1$/.exec(generationId)[1],urls=new Map(offers.map((row,index)=>[row.operational.sourceUrl,{row,index}]));
  const storage={root:'catalog/market-rebuild/v1/georgia/runs/'+owner+'/1/generation',
    getBinary:async key=>{if(!objects.has(key))throw Error('parser_private_read_missing');return {data:Buffer.from(objects.get(key))};},
    putBinary:async(key,bytes,type,condition)=>{assert.equal(condition.ifNoneMatch,'*');assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));}};
  const requests=[];
  let failure;
  try{await captureGeorgiaPresentationSources({directory,storage,offers,currentFxBatch:f.input.context.receipt.fxBatch,now:()=>later,
    request:async url=>{requests.push(url);let bytes,status=200,type='text/html';
      if(urls.has(url)){const {row,index}=urls.get(url);status=index===1?403:index===3?404:200;
        bytes=status===200?html(row.operational.sourceUrl,index===0?18:2):'source refused or unavailable';
      }else{assert.equal(url,f.args.historicalFx.observations[0].requestUrl);bytes=Buffer.from(f.args.historicalFx.observations[0].bodyBase64,'base64');type='text/xml';}
      const response=new Response(bytes,{status,headers:{'content-type':type}});Object.defineProperty(response,'url',{value:url});return response;}});
    assert.fail('full gallery capture must stop at the explicit refusal');
  }catch(error){failure=error;}
  assert.match(failure.message,/georgia_presentation_capture_http_status/);
  const proof=georgiaSavedGalleryAccessRefusal(failure);assert.equal(isVerifiedGeorgiaGalleryAccessRefusal(proof),true);
  assert.equal(proof.sourceRequests,4);assert.equal(proof.historicalFxRequests,1);assert.equal(requests.length,5);
  assert.equal(objects.size,1);return {proof,objects};
}

test('verified access refusal preserves every attempted raw response while price-only completion leaves every photo unchanged',async t=>{
  for(const fresh of [false,true])await t.test(fresh?'fresh prepared':'saved parent',async t=>{
    const f=await setup(t),args=priceOnlyArgs(fresh?await freshArgs(f):f.args),{proof,objects}=await captureRefusal(t,f,args.generationId);
    const result=await (fresh?buildGeorgiaPreparedPriceComparisonGeneration:buildGeorgiaPriceComparisonGeneration)(
      {...args,historicalFx:proof.historicalFx,galleryAccessRefusal:proof});
    assert.equal(Object.keys(result.files).length,13);assert.equal(result.presentation.changes.galleryRows,0);
    assert.deepEqual(result.manifest.presentationEnrichment.gallery,{eligibleRows:5,attemptedRows:4,completeRows:0,retainedRows:5,
      httpUnavailableRows:2,parseFailureRows:0,images:0,galleryComplete:false,status:'access_refused',unattemptedRows:1,refusedRows:1});
    assert.equal(result.presentation.gallery.records.length,4);assert.equal(result.presentation.gallery.accessRefusal.sourceRequests,4);
    assert.equal(result.presentation.gallery.accessRefusal.historicalFxRequests,1);
    assert.deepEqual(await fs.readFile(result.files['GALLERY_SOURCE.ndjson']),await fs.readFile(proof.gallerySourceFile.filename));
    assert.deepEqual(result.presentation.gallery.archiveParts,proof.gallerySourceFile.parts);
    assert.equal(result.manifest.files.gallerySource.sha256,proof.gallerySourceFile.sha256);
    assert.equal(hash(objects.get(proof.gallerySourceFile.parts[0].key)),proof.gallerySourceFile.parts[0].sha256);
    assertPriceOnlyRows(f.built.paths.details,result.paths.details);
  });
});

test('price-only paths retain parent, prepared-brand, FX and refusal authority without accepting fabricated partial capture',async t=>{
  for(const kind of ['parent_receipt','self_parent','prepared_clone','historical_fx','serialized_refusal','refusal_fx','foreign_id','wrong_census','wrong_owner','raw_changed'])
    await t.test(kind,async t=>{
      const f=await setup(t);let args=priceOnlyArgs(f.args),build=buildGeorgiaPriceComparisonGeneration;
      if(kind==='parent_receipt')args.parentReceipt={...args.parentReceipt,published:true};
      if(kind==='self_parent')args.generationId=f.built.manifest.generationId;
      if(kind==='prepared_clone'){args=priceOnlyArgs(await freshArgs(f));args.preparedGeneration=structuredClone(args.preparedGeneration);build=buildGeorgiaPreparedPriceComparisonGeneration;}
      if(kind==='historical_fx')args.historicalFx={...args.historicalFx,parentFxReceiptSha256:'0'.repeat(64)};
      if(['serialized_refusal','refusal_fx','foreign_id','wrong_census','wrong_owner','raw_changed'].includes(kind)){
        const {proof}=await captureRefusal(t,f,kind==='wrong_owner'?'gen_georgia_99_1':args.generationId,
          {foreign:kind==='foreign_id',censusDelta:kind==='wrong_census'});
        args.historicalFx=proof.historicalFx;args.galleryAccessRefusal=kind==='serialized_refusal'?structuredClone(proof):proof;
        if(kind==='refusal_fx')args.historicalFx=f.args.historicalFx;
        if(kind==='raw_changed')await fs.appendFile(proof.gallerySourceFile.filename,' ');
      }
      await assert.rejects(build(args),/georgia_(?:presentation|generation)_/);
      await assert.rejects(fs.stat(path.join(args.outputDirectory,'GENERATION.json')),error=>error.code==='ENOENT');
    });
});

async function partialArgs(f){
  const raw=[f.raw[0]],record=replay(raw[0]),gallerySourceFile=await writeJournal(f,raw);
  const bytes=await fs.readFile(f.journal),packed=gzipSync(bytes,{level:6}),encoding=packed.length<bytes.length?'gzip':'identity';
  const encoded=encoding==='gzip'?packed:bytes,sha256=hash(encoded);
  gallerySourceFile.parts=[{key:'catalog/market-rebuild/v1/georgia/runs/72/1/generation/files/GALLERY_SOURCE.ndjson/0-'+sha256,
    bytes:encoded.length,sha256,encoding,rawBytes:bytes.length,rawSha256:hash(bytes)}];
  const expectedGallery={sourceId:auto,sourceOfferId:record.sourceOfferId,offerId:record.offerId,sourceUrl:record.sourceUrl,
    observedAt:record.observedAt,body:record.body,imageCount:18,gallerySha256:record.gallery.gallerySha256};
  return {...f.args,galleryRecords:[record],gallerySourceFile,expectedGallery};
}

test('a single explicitly selected saved gallery remains partial and preserves all real photos, money, rows and dates',async t=>{
  const f=await setup(t),before=await snapshots(f.args.parentDirectory),args=await partialArgs(f);
  const result=await buildGeorgiaPartialPresentationGeneration(args);
  assert.deepEqual(await snapshots(f.args.parentDirectory),before);
  assert.equal(result.manifest.presentationEnrichment.scope,'partial_saved_gallery');
  assert.deepEqual(result.presentation.gallery.coverage,{eligibleRows:5,attemptedRows:1,completeRows:1,retainedRows:4,
    httpUnavailableRows:0,parseFailureRows:0,images:18,galleryComplete:false,status:'partial_saved_import',
    selectedRows:1,unattemptedRows:4,fullCensus:false});
  assert.deepEqual(result.presentation.expectedGallery,args.expectedGallery);
  assert.equal(result.presentation.gallery.records.length,1);
  assert.equal(result.manifest.sourceObservedAt,at);assert.equal(result.manifest.pricingAsOf,at);
  assert.equal(result.manifest.source.marketCoverageComplete,f.built.manifest.source.marketCoverageComplete);
  assert.equal(result.manifest.published,false);assert.equal(result.manifest.activationAuthorized,false);
  assert.equal(result.queryIndex.frozenPricesSha256,f.built.queryIndex.frozenPricesSha256);
  const old=open(f.built.paths.details),next=open(result.paths.details);
  try{for(const saved of old.prepare('SELECT * FROM offers').iterate()){
    const a=JSON.parse(saved.full_json),changed=next.prepare('SELECT * FROM offers WHERE id=?').get(saved.id),b=JSON.parse(changed.full_json);
    assert.equal(changed.canonical_ordinal,saved.canonical_ordinal);assert.equal(changed.admitted,saved.admitted);
    assert.equal(b.totalRub,a.totalRub);assert.equal(b.sellerPriceRub,a.sellerPriceRub);assert.equal(b.updatedAt,a.updatedAt);
    assert.deepEqual(b.operational,a.operational);assert.equal(b.calculationSnapshot.currencyRate.previousEffectiveRate,82.3782);
    assert.deepEqual(next.prepare('SELECT * FROM city_ledgers WHERE id=?').get(saved.id),old.prepare('SELECT * FROM city_ledgers WHERE id=?').get(saved.id));
    if(saved.id===args.expectedGallery.offerId){assert.equal(b.images.length,18);assert.equal(JSON.parse(changed.projection_json).images.length,18);}
    else assert.deepEqual(b.images,a.sourceId===auto?a.images.filter(image=>image.url!==flag):a.images);
  }}finally{old.close();next.close();}
  for(const name of ['SOURCE.json','FX_RECEIPT.json','NORMALIZED.json','PRICING_CONTEXT.tar.gz'])
    assert.deepEqual(await fs.readFile(result.files[name]),await fs.readFile(path.join(f.args.parentDirectory,name)));
});

test('the ordinary full builder still rejects the very same one-row partial import',async t=>{
  const f=await setup(t),args=await partialArgs(f);
  await assert.rejects(buildGeorgiaPresentationGeneration(args),/gallery_census/);
  await assert.rejects(fs.stat(path.join(args.outputDirectory,'GENERATION.json')),error=>error.code==='ENOENT');
});

test('partial correction requires exact selected identity, hash, genuine parsed gallery and own immutable raw parts',async t=>{
  for(const mode of ['missing','duplicate','other_target','body_hash','gallery_hash','image_count','date','serialized','part_owner','part_hash','authority'])await t.test(mode,async t=>{
    const f=await setup(t),args=await partialArgs(f);
    if(mode==='missing')args.galleryRecords=[];
    if(mode==='duplicate')args.galleryRecords.push(args.galleryRecords[0]);
    if(mode==='other_target')args.expectedGallery={...args.expectedGallery,sourceOfferId:'951653',offerId:f.raw[1].offerId,sourceUrl:f.raw[1].sourceUrl};
    if(mode==='body_hash')args.expectedGallery={...args.expectedGallery,body:{...args.expectedGallery.body,sha256:'0'.repeat(64)}};
    if(mode==='gallery_hash')args.expectedGallery={...args.expectedGallery,gallerySha256:'0'.repeat(64)};
    if(mode==='image_count')args.expectedGallery={...args.expectedGallery,imageCount:17};
    if(mode==='date')args.expectedGallery={...args.expectedGallery,observedAt:at};
    if(mode==='serialized')args.galleryRecords[0].gallery=structuredClone(args.galleryRecords[0].gallery);
    if(mode==='part_owner')args.gallerySourceFile.parts[0].key=args.gallerySourceFile.parts[0].key.replace('/72/','/73/');
    if(mode==='part_hash')args.gallerySourceFile.parts[0].rawSha256='0'.repeat(64);
    if(mode==='authority')args.assertAuthority=async()=>false;
    await assert.rejects(buildGeorgiaPartialPresentationGeneration(args),/georgia_presentation_generation_/);
    await assert.rejects(fs.stat(path.join(args.outputDirectory,'GENERATION.json')),error=>error.code==='ENOENT');
  });
});

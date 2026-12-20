import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {buildGeorgiaGeneration,georgiaSourceDescriptor} from '../scripts/catalog-next/georgia-generation.mjs';
import {buildGeorgiaPreparedPresentationGeneration,buildGeorgiaPreparedPriceComparisonGeneration,buildGeorgiaPartialPresentationGeneration} from '../scripts/catalog-next/georgia-presentation-generation.mjs';
import {completeGeorgiaPreparedPresentation} from '../scripts/catalog-next/georgia-prepared-presentation.mjs';
import {captureGeorgiaPresentationSources,verifiedGeorgiaGalleryRecords,georgiaSavedGalleryAccessRefusal,georgiaGalleryCaptureFailure} from '../scripts/catalog-next/georgia-presentation-capture.mjs';
import {historicalGeorgiaFxRequest} from '../scripts/catalog-next/georgia-presentation-fx.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {savePrivateParserGeneration,restorePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {RETAINED_GALLERY_FILE,retainAcceptedGeorgiaGalleries,checkedGeorgiaRetainedGalleries} from '../scripts/catalog-next/georgia-retained-gallery.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';
import {quoteCityDelivery,DELIVERY_TARIFF_VERSION} from '../apps/web/lib/catalog/city-delivery.ts';

const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const sourceAt='2026-12-06T10:42:25.698Z',pricedAt='2026-12-06T11:22:14.100Z',observedAt='2026-12-07T01:24:11.350Z';
const runtimeSha='1d5bb7455c162a65bf06e1b20f392122badfad66',AUTO='autopapa_georgia_open',MY='myauto_georgia_list';
const sourceUrl='https://autopapa.ge/en/usd/chevrolet/trailblazer/900410',sourceOfferId='900410';
const flag='https://autopapa.ge/system/flags/2.jpg',medium='https://autopapa.ge/system/car/photos/008/613/855/medium.jpg?1749760374';
const city='Новокузнецк',owner={runId:'91',attempt:'1',revision:'e'.repeat(40)},generationId='gen_georgia_91_1';
const fxXml=Buffer.from('<ValCurs Date="04.12.2026"><Valute ID="R01235"><CharCode>USD</CharCode><Nominal>1</Nominal><Value>82,3782</Value></Valute></ValCurs>');
const image=url=>({id:hash(url),url,objectKey:'',checksum:'',size:0,mimeType:''});

// Pricing amounts and the pagination proof below are explicit offline inputs.
// Actual builders, SQLite, gallery replay and private part writer are exercised.
function inputs({empty=false,count:inputCount=1,sourceObservedAt:updatedAt=sourceAt,pricingAsOf:calculatedAt=pricedAt,
  rawId=sourceOfferId,rawUrl=sourceUrl,cover=medium,base=1234567.4}={}){
  const row={id:hash(AUTO+':'+rawId).slice(0,24),sourceId:AUTO,sourceOfferId:rawId,market:'georgia',offerType:'fixed',status:'active',
    make:'Chevrolet',model:'Trailblazer',year:2022,fuel:'petrol',engineCc:1300,powerHp:155,mileageKm:60000,
    sourcePrice:16500,sourceCurrency:'USD',updatedAt,firstSeenAt:updatedAt,images:[image(cover),image(flag)],cardImageUrl:cover,
    operational:{sourceUrl:rawUrl,raw:{unchanged:'synthetic pricing input with real gallery identity'}}};
  const count=empty?0:inputCount,rows=Array.from({length:count},(_,index)=>{
    const id=String(Number(rawId)+index);return {...row,id:hash(AUTO+':'+id).slice(0,24),sourceOfferId:id,
      operational:{...row.operational,sourceUrl:rawUrl.replace(/\d+$/,id)}};});
  const paginationProof={version:1,kind:'autopapa-observed-next-chain-proof-v1',scopeSha256:'a'.repeat(64),pageCount:1,
    rawRows:count,uniqueSourceIds:count,duplicateRows:0,firstPage:1,terminalPage:1,terminalReceiptSha256:'b'.repeat(64),
    fixedRequestScope:true,continuousObservedNext:true,terminalPagerProven:true,allCanonicalRowsAccountedFor:true,
    canonicalSelection:'latest_source_observation',upstreamAtomicSnapshot:false};
  const providers=[{sourceId:AUTO,status:'captured_complete',sourceCount:count,pageCount:1,rawRows:count,paginationProof},
    {sourceId:MY,status:'not_collected',sourceCount:null,pageCount:null,rawRows:null,paginationProof:null}];
  const source={identity:{runId:'90',attempt:'1',revision:'d'.repeat(40)},sourceRoot:'catalog/market-rebuild/v1/georgia/runs/90/1/source/',
    collection:{key:'collection.json',bytes:1000,sha256:'c'.repeat(64)},sourceStartedAt:updatedAt,sourceObservedAt:updatedAt,sourceFinishedAt:updatedAt,
    sourceCount:count,captureComplete:true,marketCoverageComplete:false,requiredSourceIds:[AUTO,MY],providers,
    paginationProof:{version:1,kind:'georgia-provider-pagination-proof-v1',scopeSha256:'f'.repeat(64),rawRows:count,uniqueSourceIds:count,providers}};
  const normalizedSnapshot={version:1,updatedAt,sourceCount:count,items:rows},semanticModels=[{make:row.make,model:row.model,aliases:[],makeAliases:[]}];
  const rate={currency:'USD',cbrRate:83.3782,nominal:1,effectiveRate:83.3782,rateDate:'2026-12-05',rateSource:'cbr_live'};
  const fxReceipt={version:1,market:'georgia',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf:calculatedAt,observedAt:calculatedAt,rates:{USD:rate}};
  const fxBatch={receipt:fxReceipt,receiptSha256:digest(fxReceipt)};
  const receipt={version:1,kind:'georgia-pricing-context-v1',market:'georgia',pricingMarket:'georgia',runtimeSha,sourceObservedAt:updatedAt,pricingAsOf:calculatedAt,
    sourceBinding:{sourceCollectionSha:source.collection.sha256,sourceDescriptorSha256:digest(georgiaSourceDescriptor(source))},
    sourceSnapshotSha256:digest(normalizedSnapshot),semanticModelsSha256:digest(semanticModels),counts:{sourceOffers:count},fxBatch};
  const context={receipt,receiptSha256:digest(receipt)},currencyRate={...rate,sourcePrice:row.sourcePrice,sourcePriceRub:1375740};
  const preparedRow={...row,totalRub:base,sellerPriceRub:1375740,catalogPricingMode:'seller',calculationStatus:'needs_data',
    calculationSnapshot:{currencyRate},savedCalculationPreview:{version:'offline',totalRub:base,currencyRate:{...currencyRate},deliveryCity:''}};
  const prices={baseRub:base,values:{},quoteStatuses:{},patches:{}};
  for(const key of [city,'__unquoted__']){const quote=quoteCityDelivery(key,'georgia'),totalRub=base+quote.amountRub;
    prices.values[key]=totalRub;prices.quoteStatuses[key]=quote.status;prices.patches[key]={totalRub,deliveryQuote:quote,
      breakdownPatch:{replace:[{id:'rf-delivery',amountRub:quote.amountRub,amountType:'fixed'}],order:['car','rf-delivery']}};}
  const preparedBatch={version:1,kind:'georgia-pricing-batch-v1',completed:true,market:'georgia',pricingMarket:'georgia',
    contextReceiptSha256:context.receiptSha256,sourceCollectionSha:source.collection.sha256,runtimeSha,sourceObservedAt:updatedAt,pricingAsOf:calculatedAt,
    networkAttempts:0,storageWrites:0,unsealedReads:0,deliveryCities:[city],deliveryTariffVersion:DELIVERY_TARIFF_VERSION,
    deliveryQuoteStatuses:{[city]:quoteCityDelivery(city,'georgia').status},offers:rows.map(value=>({...preparedRow,...value})),
    dispositions:rows.map(value=>({id:value.id,sourceOfferId:value.sourceOfferId,admitted:true,state:'priced',reason:'saved_scenario',missing:[]})),
    cityPrices:Object.fromEntries(rows.map(value=>[value.id,structuredClone(prices)])),
    calculations:Object.fromEntries(rows.map(value=>[value.id,{path:'saved_scenario',parameters:{year:2022,fuel:'petrol',engineCc:1300,powerHp:155},
      calculation:{totalRub:base,currencyRate:{...currencyRate},deliveryQuote:quoteCityDelivery('','georgia'),warnings:[],
        breakdown:[{id:'car',amountRub:base,amountType:'fixed'},{id:'rf-delivery',amountRub:0,amountType:'fixed'}]}}]))};
  return {source,context,normalizedSnapshot,semanticModels,fxBatch,preparedBatch};
}
async function fixture(t,{galleryStatus=200,empty=false,owner:selectedOwner=owner,objects:sharedObjects,inputOptions={},now=observedAt}={}){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-prepared-presentation-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const generationId='gen_georgia_'+selectedOwner.runId+'_'+selectedOwner.attempt;
  const input=inputs({...inputOptions,empty}),generation=await buildGeorgiaGeneration({...input,generationId,outputDirectory:path.join(root,'generation')});
  const pricingContextArchive=path.join(root,'PRICING_CONTEXT.tar.gz');
  await fs.writeFile(pricingContextArchive,'explicit offline archive bytes; the actual native archiver has separate replay tests');
  const prepared={...input,generation,paths:{directory:root,generation:path.join(root,'generation')}};
  const objects=sharedObjects??new Map(),events=[],requests=[];
  const rawStorage={market:'georgia',assertPrivateBucket:async()=>({verified:true}),
    read:async key=>{events.push({kind:'read',key});return objects.has(key)?{found:true,data:Buffer.from(objects.get(key))}:{found:false,data:null};},
    write:async(key,bytes,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);
      events.push({kind:'write',key});objects.set(key,Buffer.from(bytes));}};
  const storage=createPrivateParserGenerationStorage({market:'georgia',owner:selectedOwner,storage:rawStorage});
  const html=await fs.readFile(new URL('./fixtures/catalog-next/autopapa-gallery-900410.html',import.meta.url));
  const historical=historicalGeorgiaFxRequest(input.fxBatch);
  const targets=new Map(input.normalizedSnapshot.items.map(row=>[row.operational.sourceUrl,row]));
  const request=async(url,options)=>{requests.push({url,method:options.method});
    assert.ok(targets.has(url)||url===historical.requestUrl,'no source listing/current FX/other target');
    const status=targets.has(url)?(typeof galleryStatus==='function'?galleryStatus(targets.get(url)):galleryStatus):200;
    const response=new Response(targets.has(url)?(status===200?html.toString().replaceAll('900410',targets.get(url).sourceOfferId):'source unavailable'):fxXml,
      {status,headers:{'content-type':targets.has(url)?'text/html':'application/xml'}});
    Object.defineProperty(response,'url',{value:url});return response;};
  return {root,input,prepared,pricingContextArchive,objects,events,requests,storage,rawStorage,historical,owner:selectedOwner,
    args:{prepared,pricingContextArchive,owner:selectedOwner,storage,assertAuthority:async()=>true,request,now:()=>now}};
}
const connect=filename=>new DatabaseSync(filename,{readOnly:true,allowExtension:false});
async function fileHashes(directory){return Object.fromEntries(await Promise.all((await fs.readdir(directory)).map(async name=>
  [name,hash(await fs.readFile(path.join(directory,name)))])));}
async function saveGeneration(f,generation){
  const files=generation.files?.['GENERATION.json']?generation.files:{
    ...Object.fromEntries(Object.values(generation.manifest.files).map(pin=>[pin.name,path.join(f.prepared.paths.generation,pin.name)])),
    'GENERATION.json':generation.manifestPath,'PRICING_CONTEXT.tar.gz':f.pricingContextArchive};
  const manifest=generation.manifest,saved=await savePrivateParserGeneration({market:'georgia',owner:f.owner,storage:f.storage,files,
    binding:{market:'georgia',generationId:manifest.generationId,runtimeSha,sourceDescriptorSha256:manifest.files.source.sha256,
      generationManifestSha256:generation.manifestSha256}});
  const reference={generationId:manifest.generationId,manifestSha256:generation.manifestSha256,
    sourceObservedAt:manifest.sourceObservedAt,pricingAsOf:manifest.pricingAsOf,runtimeSha,owner:f.owner,
    sourceRoot:manifest.source.sourceRoot,sourceReceiptSha256:manifest.source.sourceCollectionSha,receiptSha256:saved.receiptSha256};
  return {...saved,reference,previousGeneration:{reference,storage:{market:'georgia',read:f.rawStorage.read,
    assertPrivateBucket:f.rawStorage.assertPrivateBucket}}};
}
function detail(generation,id){const db=connect(generation.paths.details);try{return JSON.parse((id
  ?db.prepare('SELECT full_json FROM offers WHERE id=?').get(id):db.prepare('SELECT full_json FROM offers ORDER BY id').get()).full_json);}finally{db.close();}}
async function acceptedGallery(t,{partial=false}={}){
  const f=await fixture(t,{inputOptions:{count:partial?2:1}});
  if(!partial){const result=await completeGeorgiaPreparedPresentation(f.args);return {f,generation:result.generation,...await saveGeneration(f,result.generation)};}
  const base=await fixture(t,{owner:{...owner,runId:'90'},inputOptions:{count:2},objects:f.objects});
  const saved=await saveGeneration(base,base.prepared.generation);
  await fs.copyFile(base.pricingContextArchive,path.join(base.prepared.paths.generation,'PRICING_CONTEXT.tar.gz'));
  const directory=path.join(f.root,'partial-source');await fs.mkdir(directory);
  const captured=await captureGeorgiaPresentationSources({offers:base.input.normalizedSnapshot.items.slice(0,1),currentFxBatch:base.input.fxBatch,
    directory,storage:f.storage,assertAuthority:async()=>true,request:f.args.request,now:()=>observedAt});
  const records=[];for await(const record of verifiedGeorgiaGalleryRecords(captured.gallerySourceFile))records.push(record);
  const row=records[0],expectedGallery={sourceId:AUTO,sourceOfferId:row.sourceOfferId,offerId:row.offerId,sourceUrl:row.sourceUrl,
    observedAt:row.observedAt,body:row.body,imageCount:row.gallery.images.length,gallerySha256:row.gallery.gallerySha256};
  const generation=await buildGeorgiaPartialPresentationGeneration({parentDirectory:base.prepared.paths.generation,parentReceipt:saved.receipt,
    expectedParentReference:saved.reference,generationId,outputDirectory:path.join(f.root,'partial-generation'),galleryRecords:records,
    gallerySourceFile:captured.gallerySourceFile,historicalFx:captured.historicalFx,expectedGallery});
  return {f,generation,...await saveGeneration(f,generation)};
}

test('a genuine later refusal preserves a previously imported gallery, its old date and its own raw proof while keeping new prices',async t=>{
  const prior=await acceptedGallery(t,{partial:true});
  prior.previousGeneration.storage.readGalleryRepair=async()=>assert.fail('a V1 manifest cannot select the repair-only read capability');
  assert.equal(prior.generation.presentation.scope,'partial_saved_gallery');
  assert.equal(prior.generation.presentation.gallery.coverage.completeRows,1);
  const f=await fixture(t,{galleryStatus:403,objects:prior.f.objects,owner:{...owner,runId:'92'},
    now:'2026-12-08T11:30:00.000Z',inputOptions:{count:2,sourceObservedAt:'2026-12-08T10:42:25.698Z',pricingAsOf:'2026-12-08T11:22:14.100Z',base:2345678.25}});
  const before=await fileHashes(f.prepared.paths.generation);
  const result=await completeGeorgiaPreparedPresentation({...f.args,previousGeneration:prior.previousGeneration});
  const next=result.generation,proof=next.presentation.retainedGalleries;
  assert.equal(detail(next,hash(AUTO+':'+sourceOfferId).slice(0,24)).images.length,18,'the previously accepted gallery must survive the later source refusal');
  assert.equal(proof.retainedRows,1);assert.equal(proof.currentCaptureRows,0);assert.equal(proof.records.length,1);
  assert.equal(proof.records[0].observedAt,observedAt);assert.equal(proof.records[0].imageCount,18);
  assert.equal(proof.records[0].origin.reference.generationId,generationId);
  assert.equal(next.manifest.sourceObservedAt,f.input.source.sourceObservedAt);assert.equal(next.manifest.pricingAsOf,f.input.context.receipt.pricingAsOf);
  assert.equal(next.manifest.presentationEnrichment.gallery.galleryComplete,false);assert.equal(next.manifest.presentationEnrichment.gallery.completeRows,0);
  assert.equal(result.presentationStatus,'price_comparison_with_retained_galleries_after_refusal');
  assert.equal(result.galleryRequests,2);assert.equal(result.historicalFxRequests,1);assert.equal(f.requests.length,3);
  const db=connect(next.paths.details),old=connect(f.prepared.generation.paths.details);
  try{
    const rows=db.prepare('SELECT full_json FROM offers ORDER BY id').all().map(row=>JSON.parse(row.full_json));
    assert.equal(rows.find(row=>row.sourceOfferId===sourceOfferId).images.length,18);
    assert.deepEqual(rows.find(row=>row.sourceOfferId==='900411').images,f.input.normalizedSnapshot.items[1].images);
    for(const row of rows)assert.equal(row.totalRub,2345678.25);
    assert.deepEqual(db.prepare('SELECT * FROM city_ledgers ORDER BY id').all(),old.prepare('SELECT * FROM city_ledgers ORDER BY id').all());
  }finally{db.close();old.close();}
  assert.deepEqual(await fileHashes(f.prepared.paths.generation),before);
  for(const name of ['SOURCE.json','FX_RECEIPT.json','RUNTIME_CONTEXT.json','NORMALIZED.json'])
    assert.deepEqual(await fs.readFile(next.files[name]),await fs.readFile(path.join(f.prepared.paths.generation,name)));
  const saved=await saveGeneration(f,next);assert.equal(saved.receipt.files.length,14);
  const ownRaw=saved.receipt.files.find(file=>file.name===RETAINED_GALLERY_FILE);assert.equal(ownRaw.sha256,proof.file.sha256);
  assert.ok(ownRaw.parts.every(part=>part.key.startsWith(f.storage.root+'/files/'+RETAINED_GALLERY_FILE+'/')));
  const restored=await restorePrivateParserGeneration({market:'georgia',owner:f.owner,storage:f.storage,expectedReceiptSha256:saved.receiptSha256,
    outputDirectory:path.join(f.root,'retained-readback'),names:[RETAINED_GALLERY_FILE]});
  assert.equal(hash(await fs.readFile(restored.paths[RETAINED_GALLERY_FILE])),proof.file.sha256);
  // Simulate retirement of every predecessor object. The next cycle may read
  // only its immediate accepted generation, never the old raw owner again.
  for(const key of [...f.objects.keys()])if(!key.startsWith(f.storage.root+'/'))f.objects.delete(key);
  const later=await fixture(t,{galleryStatus:401,objects:f.objects,owner:{...owner,runId:'93'},inputOptions:{count:2,base:3456789.5},now:'2026-12-10T11:30:00.000Z'});
  const replay=await completeGeorgiaPreparedPresentation({...later.args,previousGeneration:saved.previousGeneration});
  const record=replay.generation.presentation.retainedGalleries.records[0];
  assert.equal(record.observedAt,observedAt);assert.equal(record.imageCount,18);
  assert.equal(record.origin.reference.generationId,generationId);assert.equal(replay.galleryRequests,2);assert.equal(replay.historicalFxRequests,1);
  assert.ok(f.events.filter(event=>event.kind==='read').some(event=>event.key.includes(RETAINED_GALLERY_FILE)));
});

test('absence is a no-op only when the accepted receipt and manifest genuinely contain no gallery proof',async t=>{
  const prior=await fixture(t),saved=await saveGeneration(prior,prior.prepared.generation);
  const f=await fixture(t,{galleryStatus:403,objects:prior.objects,owner:{...owner,runId:'92'}});
  const result=await completeGeorgiaPreparedPresentation({...f.args,previousGeneration:saved.previousGeneration});
  assert.equal(result.presentationStatus,'price_comparison_only_gallery_access_refused');
  assert.deepEqual(detail(result.generation).images,f.input.normalizedSnapshot.items[0].images);
  assert.equal(result.files[RETAINED_GALLERY_FILE],undefined);
  assert.ok(prior.events.filter(event=>event.kind==='read').every(event=>!event.key.includes('/PRESENTATION.json/')));
});

test('a different offer cannot inherit old photos and an unverified changed listing cannot silently drop its gallery',async t=>{
  for(const [label,inputOptions] of Object.entries({id:{rawId:'900411',rawUrl:sourceUrl.replace('900410','900411')},
    url:{rawUrl:sourceUrl.replace('trailblazer','tahoe')},cover:{cover:medium.replace('613','614')}}))await t.test(label,async t=>{
    const prior=await acceptedGallery(t),f=await fixture(t,{galleryStatus:403,objects:prior.f.objects,owner:{...owner,runId:'92'},inputOptions});
    const args={...f.args,previousGeneration:prior.previousGeneration};
    if(label==='id'){
      const result=await completeGeorgiaPreparedPresentation(args);
      assert.equal(result.files[RETAINED_GALLERY_FILE],undefined);
      assert.deepEqual(detail(result.generation).images,f.input.normalizedSnapshot.items[0].images);
    }else{
      await assert.rejects(completeGeorgiaPreparedPresentation(args),/georgia_retained_gallery_unverified_gallery_regression/);
      await assert.rejects(fs.stat(path.join(f.root,'presentation-generation','GENERATION.json')),{code:'ENOENT'});
      assert.equal(detail(prior.generation).images.length,18);
    }
  });
});

test('a fresh parsed 200 wins without opening the previous archive; a 200 inside a refused batch also wins',async t=>{
  const prior=await acceptedGallery(t);
  const success=await fixture(t,{owner:{...owner,runId:'92'},objects:prior.f.objects,now:'2026-12-08T11:30:00.000Z'});
  const never=()=>assert.fail('a complete fresh gallery needs no previous archive');
  const fresh=await completeGeorgiaPreparedPresentation({...success.args,previousGeneration:{reference:prior.reference,storage:{read:never,assertPrivateBucket:never}}});
  assert.equal(fresh.generation.presentation.gallery.records[0].observedAt,'2026-12-08T11:30:00.000Z');
  assert.equal(fresh.files[RETAINED_GALLERY_FILE],undefined);
  const mixed=await fixture(t,{owner:{...owner,runId:'93'},objects:prior.f.objects,inputOptions:{count:2},
    galleryStatus:row=>row.sourceOfferId===sourceOfferId?200:403,now:'2026-12-08T11:40:00.000Z'});
  const result=await completeGeorgiaPreparedPresentation({...mixed.args,previousGeneration:prior.previousGeneration});
  const proof=result.generation.presentation.retainedGalleries;
  assert.equal(proof.retainedRows,0);assert.equal(proof.currentCaptureRows,1);
  assert.equal(proof.records[0].observedAt,'2026-12-08T11:40:00.000Z');assert.equal(proof.records[0].mode,'current_capture');
  assert.equal(proof.records[0].origin.kind,'current_capture');assert.equal(proof.records[0].origin.generationId,'gen_georgia_93_1');
  assert.equal(proof.records[0].imageCount,18);assert.equal(result.galleryRequests,2);assert.equal(result.historicalFxRequests,1);
});

test('an HTTP 200 challenge in a refused batch cannot become fresh gallery authority or silently revive old photos',async t=>{
  const prior=await acceptedGallery(t),f=await fixture(t,{owner:{...owner,runId:'92'},objects:prior.f.objects,inputOptions:{count:2},
    galleryStatus:row=>row.sourceOfferId===sourceOfferId?200:403});
  const request=async(url,options)=>{const response=await f.args.request(url,options);if(url!==sourceUrl)return response;
    const challenge=new Response('<html><title>Access check</title></html>',{status:200,headers:{'content-type':'text/html'}});
    Object.defineProperty(challenge,'url',{value:url});return challenge;};
  await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,request,previousGeneration:prior.previousGeneration}),error=>{
    assert.equal(error.message,'georgia_presentation_capture_challenge');
    assert.equal(georgiaSavedGalleryAccessRefusal(error),null);
    return true;
  });
  await assert.rejects(fs.stat(path.join(f.root,'presentation-generation','GENERATION.json')),{code:'ENOENT'});
  assert.equal(f.requests.length,3);assert.equal(f.events.some(event=>event.kind==='write'&&event.key.endsWith('/complete.json')),false);
});

test('declared prior proof that is missing, changed, or rebound fails closed instead of silently dropping photos',async t=>{
  for(const change of ['receipt','presentation_missing','presentation_bytes','normalized_bytes','raw_missing','raw_bytes','reference','authority'])await t.test(change,async t=>{
    const prior=await acceptedGallery(t),f=await fixture(t,{galleryStatus:403,objects:prior.f.objects,owner:{...owner,runId:'92'}});
    const ref=structuredClone(prior.reference),part=name=>prior.receipt.files.find(file=>file.name===name).parts[0].key;
    if(change==='receipt')prior.f.objects.set(prior.f.storage.root+'/complete.json',Buffer.from('{}'));
    if(change==='presentation_missing')prior.f.objects.delete(part('PRESENTATION.json'));
    if(change==='presentation_bytes')prior.f.objects.set(part('PRESENTATION.json'),Buffer.from('{}'));
    if(change==='normalized_bytes')prior.f.objects.set(part('NORMALIZED.json'),Buffer.from('{}'));
    if(change==='raw_missing')prior.f.objects.delete(part('GALLERY_SOURCE.ndjson'));
    if(change==='raw_bytes')prior.f.objects.set(part('GALLERY_SOURCE.ndjson'),Buffer.from('{}'));
    if(change==='reference')ref.manifestSha256='0'.repeat(64);
    let authorized=true;
    const storage={...prior.previousGeneration.storage,read:async(...args)=>{const result=await prior.f.rawStorage.read(...args);
      if(change==='authority')authorized=false;return result;}};
    await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,previousGeneration:{reference:ref,storage},assertAuthority:async()=>authorized}),
      /(?:parser_generation_|parser_private_|georgia_retained_gallery_|georgia_prepared_presentation_authority)/);
    await assert.rejects(fs.stat(path.join(f.root,'presentation-generation','GENERATION.json')),{code:'ENOENT'});
    assert.equal(f.events.some(event=>event.kind==='write'&&event.key.endsWith('/complete.json')),false);
  });
});

test('retained proof is process-authorized and the extra private object remains Georgia-only',async()=>{
  await assert.rejects(retainAcceptedGeorgiaGalleries({refusal:{kind:'georgia-saved-gallery-access-refusal-v1'},assertAuthority:async()=>true}),/refusal_authority/);
  await assert.rejects(checkedGeorgiaRetainedGalleries({records:[]},{refusal:{},generationId}),/proof_authority/);
  const tail='runs/91/1/generation/files/'+RETAINED_GALLERY_FILE+'/0-'+'a'.repeat(64);
  assert.equal(parserMarketScope('georgia').key('catalog/market-rebuild/v1/georgia/'+tail),'catalog/market-rebuild/v1/georgia/'+tail);
  assert.throws(()=>parserMarketScope('green').key('catalog/market-rebuild/v1/green/'+tail),/parser_market_scope_key/);
});

test('a genuine retained proof cannot be rebound to another prepared snapshot of the same generation and offer',async t=>{
  const prior=await acceptedGallery(t),selectedOwner={...owner,runId:'92'};
  const f=await fixture(t,{galleryStatus:403,owner:selectedOwner,objects:prior.f.objects});
  const other=await fixture(t,{owner:selectedOwner,inputOptions:{cover:medium.replace('613','614')}});
  await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,previousGeneration:prior.previousGeneration,
    buildComparison:args=>buildGeorgiaPreparedPriceComparisonGeneration({...args,preparedGeneration:other.prepared.generation,
      context:other.prepared.context,source:other.prepared.source,pricingContextArchive:other.pricingContextArchive,
      outputDirectory:path.join(other.root,'wrong-snapshot')})}),/georgia_retained_gallery_proof_authority/);
  await assert.rejects(fs.stat(path.join(other.root,'wrong-snapshot','GENERATION.json')),{code:'ENOENT'});
  assert.equal(f.requests.length,2);assert.equal(other.requests.length,0);
});

test('changing the supplied snapshot during the awaited post-cover authority check cannot mint a proof for the changed snapshot',async t=>{
  const prior=await acceptedGallery(t),f=await fixture(t,{galleryStatus:403,owner:{...owner,runId:'92'},objects:prior.f.objects});
  const captureDirectory=path.join(f.root,'mutating-capture');await fs.mkdir(captureDirectory);let refusal;
  try{await captureGeorgiaPresentationSources({offers:f.input.normalizedSnapshot.items,currentFxBatch:f.input.fxBatch,
    directory:captureDirectory,storage:f.storage,assertAuthority:async()=>true,request:f.args.request,now:()=>observedAt});}
  catch(error){refusal=georgiaSavedGalleryAccessRefusal(error);}
  assert.ok(refusal);
  const snapshot=structuredClone(f.input.normalizedSnapshot),directory=path.join(f.root,'mutating-retained');let mutated=false;
  await assert.rejects(retainAcceptedGeorgiaGalleries({previous:prior.previousGeneration,refusal,owner:f.owner,snapshot,directory,
    assertAuthority:async()=>{
      // This awaited callback runs after the initial matching cover check and
      // after the output file exists, but before the selected raw is copied.
      if(!mutated&&await fs.stat(path.join(directory,RETAINED_GALLERY_FILE)).then(()=>true,()=>false)){
        const row=structuredClone(snapshot.items[0]),cover=medium.replace('613','614');
        row.cardImageUrl=cover;row.images[0]=image(cover);snapshot.items=[row];mutated=true;
      }
      return true;
    }}),/georgia_retained_gallery_snapshot_changed/);
  assert.equal(mutated,true);assert.equal(f.requests.length,2);
  assert.equal(f.events.some(event=>event.kind==='write'&&event.key.endsWith('/complete.json')),false);
});

test('a normal preparation captures the complete saved gallery and older comparison before its only private save',async t=>{
  const f=await fixture(t),before=await fileHashes(f.prepared.paths.generation),result=await completeGeorgiaPreparedPresentation(f.args);
  assert.deepEqual(await fileHashes(f.prepared.paths.generation),before);
  assert.equal(result.presentationPrepared,true);assert.equal(result.galleryRequests,1);assert.equal(result.historicalFxRequests,1);
  assert.deepEqual(f.requests.map(row=>row.url),[f.historical.requestUrl,sourceUrl]);
  assert.equal([...f.objects.keys()].some(key=>key.endsWith('/complete.json')),false);
  const next=result.generation,manifest=next.manifest;
  assert.equal(manifest.generationId,generationId);assert.equal(manifest.sourceObservedAt,sourceAt);assert.equal(manifest.pricingAsOf,pricedAt);
  assert.equal(manifest.presentationEnrichment.kind,'georgia-prepared-presentation-completion-v1');
  assert.equal(manifest.presentationEnrichment.parent,undefined);assert.equal(next.presentation.parent,undefined);
  assert.equal(manifest.source.marketCoverageComplete,false);assert.equal(manifest.activationAuthorized,false);assert.equal(manifest.published,false);
  const db=connect(next.paths.details),old=connect(f.prepared.generation.paths.details);t.after(()=>{db.close();old.close();});
  const row=JSON.parse(db.prepare('SELECT full_json FROM offers').get().full_json);
  assert.equal(row.images.length,18);assert.equal(row.images.some(image=>image.url===flag),false);
  assert.equal(row.totalRub,f.input.preparedBatch.offers[0].totalRub);
  assert.equal(row.calculationSnapshot.currencyRate.effectiveRate,83.3782);
  assert.equal(row.calculationSnapshot.currencyRate.previousEffectiveRate,82.3782);
  assert.deepEqual(db.prepare('SELECT * FROM city_ledgers').all(),old.prepare('SELECT * FROM city_ledgers').all());
  for(const name of ['SOURCE.json','FX_RECEIPT.json','RUNTIME_CONTEXT.json','NORMALIZED.json'])
    assert.deepEqual(await fs.readFile(next.files[name]),await fs.readFile(path.join(f.prepared.paths.generation,name)));
  assert.deepEqual(await fs.readFile(next.files['PRICING_CONTEXT.tar.gz']),await fs.readFile(f.pricingContextArchive));
  const saved=await savePrivateParserGeneration({market:'georgia',owner,storage:f.storage,files:next.files,
    binding:{market:'georgia',generationId,runtimeSha,sourceDescriptorSha256:manifest.files.source.sha256,
      generationManifestSha256:next.manifestSha256}});
  assert.equal(saved.receipt.files.length,13);assert.equal(saved.receipt.published,false);
  assert.equal(f.events.filter(event=>event.kind==='write'&&event.key.endsWith('/complete.json')).length,1);
  const restored=await restorePrivateParserGeneration({market:'georgia',owner,storage:f.storage,
    expectedReceiptSha256:saved.receiptSha256,outputDirectory:path.join(f.root,'restored'),names:Object.keys(next.files)});
  assert.equal(hash(await fs.readFile(restored.paths['GENERATION.json'])),next.manifestSha256);
  assert.equal(hash(await fs.readFile(restored.paths['GALLERY_SOURCE.ndjson'])),manifest.files.gallerySource.sha256);
  assert.equal([...f.objects.keys()].every(key=>key.startsWith(f.storage.root+'/')),true);
});

test('an actually verified empty source keeps the original prepared generation and performs no presentation requests',async t=>{
  const f=await fixture(t,{empty:true}),before=await fileHashes(f.prepared.paths.generation);
  const never=()=>assert.fail('empty source must not fetch, capture or build a presentation');
  const result=await completeGeorgiaPreparedPresentation({...f.args,request:never,capture:never,build:never});
  assert.equal(result.generation,f.prepared.generation);assert.equal(result.presentationPrepared,false);
  assert.equal(result.presentationStatus,'not_applicable_empty_source');assert.equal(result.galleryRequests,0);assert.equal(result.historicalFxRequests,0);
  assert.deepEqual(await fileHashes(f.prepared.paths.generation),before);assert.equal(f.objects.size,0);
  assert.equal(result.generation.manifest.rows,0);assert.equal(result.generation.manifest.sourceRows,0);
  assert.equal(result.generation.manifest.presentationEnrichment,undefined);assert.equal(Object.keys(result.files).length,11);
  const saved=await savePrivateParserGeneration({market:'georgia',owner,storage:f.storage,files:result.files,
    binding:{market:'georgia',generationId,runtimeSha,sourceDescriptorSha256:result.generation.manifest.files.source.sha256,
      generationManifestSha256:result.generation.manifestSha256}});
  assert.equal(saved.receipt.files.length,11);assert.equal(saved.receipt.published,false);
  assert.equal(f.requests.length,0);assert.equal([...f.objects.keys()].some(key=>key.includes('GALLERY_SOURCE')||key.includes('PRESENTATION.json')),false);
});

test('forged, changed or mismatched prepared inputs fail before any gallery, FX or private write',async t=>{
  for(const change of ['copy','manifest','snapshot','fx','file','owner'])await t.test(change,async t=>{
    const f=await fixture(t);
    if(change==='copy')f.prepared.generation=structuredClone(f.prepared.generation);
    if(change==='manifest')f.prepared.generation.manifest.rows++;
    if(change==='snapshot')f.prepared.normalizedSnapshot={...f.prepared.normalizedSnapshot,items:[]};
    if(change==='fx')f.prepared.fxBatch={...f.prepared.fxBatch,receiptSha256:'f'.repeat(64)};
    if(change==='file'){await fs.chmod(f.prepared.generation.paths.details,0o600);await fs.appendFile(f.prepared.generation.paths.details,'changed');}
    if(change==='owner')f.args.owner={...owner,runId:'92'};
    await assert.rejects(completeGeorgiaPreparedPresentation(f.args),/georgia_(?:generation|presentation_generation|prepared_presentation)_/);
    assert.equal(f.requests.length,0);assert.equal(f.objects.size,0);
  });
});

test('the fresh request boundary denies other IDs, listing URLs, current FX, credentialed or redirected requests',async t=>{
  for(const change of ['other_id','listing','current_fx','post','redirect','cookie','body'])await t.test(change,async t=>{
    const f=await fixture(t);let url=sourceUrl,options={method:'GET',redirect:'error',credentials:'omit'};
    if(change==='other_id')url=sourceUrl.replace('900410','900411');
    if(change==='listing')url='https://autopapa.ge/en/search';
    if(change==='current_fx')url='https://www.cbr.ru/scripts/XML_daily.asp';
    if(change==='post')options.method='POST';if(change==='redirect')options.redirect='follow';
    if(change==='cookie')options.headers={cookie:'synthetic=1'};if(change==='body')options.body='not permitted';
    await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,capture:async({request})=>request(url,options)}),
      /georgia_prepared_presentation_request_(?:scope|target)/);
    assert.equal(f.requests.length,0);assert.equal(f.objects.size,0);
  });
});

test('each source identity has a bounded retry capability and the older official publication is single-use',async t=>{
  for(const kind of ['gallery','historical'])await t.test(kind,async t=>{
    const f=await fixture(t),url=kind==='gallery'?sourceUrl:f.historical.requestUrl,limit=kind==='gallery'?5:1;
    await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,capture:async({request})=>{
      for(let index=0;index<=limit;index++)await request(url,{method:'GET',redirect:'error',credentials:'omit'});
    }}),new RegExp('georgia_prepared_presentation_'+kind+'_request_count'));
    assert.equal(f.requests.length,limit);assert.equal(f.objects.size,0);
  });
});

test('a saved gallery refusal preserves images and raw evidence while the independent price comparison remains usable',async t=>{
  const f=await fixture(t,{galleryStatus:403});
  const result=await completeGeorgiaPreparedPresentation(f.args);
  assert.deepEqual(f.requests.map(row=>row.url),[f.historical.requestUrl,sourceUrl]);
  assert.ok([...f.objects.keys()].some(key=>key.includes('/GALLERY_SOURCE.ndjson/')));
  assert.equal([...f.objects.keys()].some(key=>key.endsWith('/complete.json')),false);
  assert.equal(result.presentationPrepared,true);assert.equal(result.presentationStatus,'price_comparison_only_gallery_access_refused');
  assert.equal(result.galleryRequests,1);assert.equal(result.historicalFxRequests,1);
  const next=result.generation,coverage=next.manifest.presentationEnrichment.gallery;
  assert.equal(next.manifest.presentationEnrichment.scope,'price_comparison_only');assert.equal(coverage.status,'access_refused');
  assert.equal(coverage.attemptedRows,1);assert.equal(coverage.refusedRows,1);assert.equal(coverage.completeRows,0);assert.equal(coverage.galleryComplete,false);
  const db=connect(next.paths.details),before=connect(f.prepared.generation.paths.details);t.after(()=>{db.close();before.close();});
  const row=JSON.parse(db.prepare('SELECT full_json FROM offers').get().full_json),old=JSON.parse(before.prepare('SELECT full_json FROM offers').get().full_json);
  assert.deepEqual(row.images,old.images);assert.equal(row.cardImageUrl,old.cardImageUrl);assert.equal(row.totalRub,old.totalRub);
  assert.equal(row.calculationSnapshot.currencyRate.previousEffectiveRate,82.3782);
  assert.deepEqual(db.prepare('SELECT * FROM city_ledgers').all(),before.prepare('SELECT * FROM city_ledgers').all());
  const saved=await savePrivateParserGeneration({market:'georgia',owner,storage:f.storage,files:next.files,
    binding:{market:'georgia',generationId,runtimeSha,sourceDescriptorSha256:next.manifest.files.source.sha256,
      generationManifestSha256:next.manifestSha256}});
  assert.equal(saved.receipt.files.length,13);
  const namedRaw=saved.receipt.files.find(file=>file.name==='GALLERY_SOURCE.ndjson');assert.ok(namedRaw);
  const receiptParts=new Set(saved.receipt.files.flatMap(file=>file.parts.map(part=>part.key)));
  for(const key of f.objects.keys())if(key.includes('/files/'))assert.equal(receiptParts.has(key),true,'no unreferenced failure raw part');
});

test('a caller-supplied error or a transient server failure cannot authorize price-only fallback',async t=>{
  for(const kind of ['forged','server'])await t.test(kind,async t=>{
    const f=await fixture(t,{galleryStatus:503});
    const options=kind==='forged'?{capture:async()=>{throw Error('georgia_presentation_capture_http_status');}}:{};
    await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,...options}),/georgia_presentation_capture_http_status/);
    await assert.rejects(fs.stat(path.join(f.root,'presentation-generation','GENERATION.json')),{code:'ENOENT'});
    assert.equal([...f.objects.keys()].some(key=>key.endsWith('/complete.json')),false);
  });
});

test('an actually unavailable detail preserves old car imagery, rejects flags and reports partial gallery coverage',async t=>{
  const f=await fixture(t,{galleryStatus:404}),result=await completeGeorgiaPreparedPresentation(f.args);
  const db=connect(result.generation.paths.details);t.after(()=>db.close());
  const row=JSON.parse(db.prepare('SELECT full_json FROM offers').get().full_json);
  assert.deepEqual(row.images.map(image=>image.url),[medium]);assert.equal(row.totalRub,f.input.preparedBatch.offers[0].totalRub);
  assert.equal(result.generation.manifest.presentationEnrichment.gallery.galleryComplete,false);
  assert.equal(result.generation.manifest.presentationEnrichment.gallery.httpUnavailableRows,1);
  assert.equal(result.generation.manifest.source.marketCoverageComplete,false);
});

test('loss of authority after the first official response prevents gallery requests and a private completion',async t=>{
  const f=await fixture(t);let enabled=true;
  await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,assertAuthority:async()=>enabled,
    request:async(...args)=>{const response=await f.args.request(...args);enabled=false;return response;}}),/authority/);
  assert.deepEqual(f.requests.map(row=>row.url),[f.historical.requestUrl]);
  assert.equal([...f.objects.keys()].some(key=>key.endsWith('/complete.json')),false);
});

test('altered capture counts or a changed prepared input cannot reach the fresh SQL completion',async t=>{
  for(const change of ['capture_count','prepared_file','pricing_archive'])await t.test(change,async t=>{
    const f=await fixture(t);let builds=0;
    await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,capture:async args=>{
      const captured=await captureGeorgiaPresentationSources(args);
      if(change==='capture_count')return {...captured,census:2};
      if(change==='pricing_archive')await fs.appendFile(f.pricingContextArchive,'changed');
      else{await fs.chmod(f.prepared.generation.paths.details,0o600);await fs.appendFile(f.prepared.generation.paths.details,'changed');}
      return captured;
    },build:async args=>{builds++;return buildGeorgiaPreparedPresentationGeneration(args);}}),
    /georgia_(?:prepared_presentation_(?:capture_result|prepared_input_changed)|presentation_generation_file_checksum)/);
    assert.equal(builds,0);assert.equal([...f.objects.keys()].some(key=>key.endsWith('/complete.json')),false);
  });
});


test('unavailable details in a refused batch retain verified old galleries and their original observation dates',async t=>{
  for(const status of [404,410])await t.test(String(status),async t=>{
    const prior=await acceptedGallery(t,{partial:true});
    const f=await fixture(t,{owner:{...owner,runId:'92'},objects:prior.f.objects,inputOptions:{count:2},
      galleryStatus:row=>row.sourceOfferId===sourceOfferId?status:403,now:'2026-12-08T11:40:00.000Z'});
    const result=await completeGeorgiaPreparedPresentation({...f.args,previousGeneration:prior.previousGeneration});
    assert.equal(detail(result.generation,hash(AUTO+':'+sourceOfferId).slice(0,24)).images.length,18);
    const proof=result.generation.presentation.retainedGalleries;
    assert.equal(proof.retainedRows,1);assert.equal(proof.currentCaptureRows,0);
    assert.equal(proof.records[0].observedAt,observedAt);assert.equal(proof.records[0].mode,'retained');
    assert.equal(proof.records[0].origin.reference.generationId,prior.reference.generationId);
    assert.equal(result.generation.presentation.gallery.coverage.galleryComplete,false);
  });
});

test('a complete current gallery in a refused batch may verify a changed listing cover',async t=>{
  const prior=await acceptedGallery(t),cover=medium.replace('613','614');
  const f=await fixture(t,{owner:{...owner,runId:'92'},objects:prior.f.objects,inputOptions:{count:2,cover},
    galleryStatus:row=>row.sourceOfferId===sourceOfferId?200:403,now:'2026-12-08T11:40:00.000Z'});
  const result=await completeGeorgiaPreparedPresentation({...f.args,previousGeneration:prior.previousGeneration});
  const proof=result.generation.presentation.retainedGalleries;
  assert.equal(proof.retainedRows,0);assert.equal(proof.currentCaptureRows,1);
  assert.equal(proof.records[0].listingCoverUrl,cover);assert.equal(proof.records[0].observedAt,'2026-12-08T11:40:00.000Z');
  assert.equal(detail(result.generation,hash(AUTO+':'+sourceOfferId).slice(0,24)).images.length,18);
});

test('changed cover beyond the first batch gets fresh proof before unrelated denial, never stale photos',async t=>{
  const prior=await acceptedGallery(t);
  for(const refused of [false,true]){
    const f=await fixture(t,{owner:{...owner,runId:refused?'95':'94'},objects:prior.f.objects,
      inputOptions:{count:5,rawId:'900406',rawUrl:sourceUrl.replace('900410','900406'),cover:medium.replace('1749760374','1749760375')},
      galleryStatus:row=>!refused&&row.sourceOfferId===sourceOfferId?200:403,now:'2026-12-08T11:40:00.000Z'});
    const stops=[];
    const run=completeGeorgiaPreparedPresentation({...f.args,onProgress:row=>{if(row.phase==='georgia_gallery_stopped')stops.push(row);},previousGeneration:{...prior.previousGeneration,prioritizeChangedCovers:true}});
    if(refused)await assert.rejects(run,/changed_cover_403/);
    else{
      const result=await run;
      const proof=result.generation.presentation.retainedGalleries;
      assert.equal(proof.retainedRows,0);
      assert.equal(proof.currentCaptureRows,1);
      assert.equal(proof.records[0].sourceOfferId,sourceOfferId);
      assert.equal(proof.records[0].mode,'current_capture');
    }
    assert.deepEqual(stops,[{phase:'georgia_gallery_stopped',attemptedRows:4,refusedRows:refused?4:3,unattemptedRows:1,
      challengeRows:0,http401:0,http403:refused?4:3,http429:0}]);
    const urls=f.requests.map(r=>r.url).filter(url=>url!==f.historical.requestUrl);
    assert.equal(urls.length,4);
    assert.ok(urls.includes(sourceUrl));
  }
});

test('scheduled cover priority reads only listing metadata on a complete refresh',async t=>{
  const prior=await acceptedGallery(t),keys=[];
  const f=await fixture(t,{owner:{...owner,runId:'96'},objects:prior.f.objects,
    inputOptions:{count:5},now:'2026-12-08T11:40:00.000Z'});
  const previous=prior.previousGeneration;
  const result=await completeGeorgiaPreparedPresentation({...f.args,previousGeneration:{...previous,
    prioritizeChangedCovers:true,storage:{...previous.storage,read:async(key,...args)=>{
      keys.push(key);return previous.storage.read(key,...args);
    }}}});
  assert.equal(result.galleryRequests,5);
  assert.ok(keys.some(key=>key.includes('/files/NORMALIZED.json/')));
  assert.ok(keys.every(key=>key.endsWith('/complete.json')||key.includes('/files/NORMALIZED.json/')));
});

test('regular AutoPapa census stops after the first batch containing an HTTP 200 challenge, even alongside a refusal',async t=>{
  for(const mixed of [false,true])await t.test(mixed?'challenge and 403':'challenge alone',async t=>{
    const f=await fixture(t,{inputOptions:{count:9},galleryStatus:mixed?403:200});
    const request=async(url,options)=>{
      const response=await f.args.request(url,options);
      if(url!==(mixed?sourceUrl.replace('900410','900413'):sourceUrl))return response;
      const challenge=new Response('<html><title>Just a moment...</title></html>',{status:200,headers:{'content-type':'text/html'}});
      Object.defineProperty(challenge,'url',{value:url});return challenge;
    };
    const stops=[];
    await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,request,onProgress:row=>{if(row.phase==='georgia_gallery_stopped')stops.push(row);}}),error=>{
      assert.equal(error.message,'georgia_presentation_capture_challenge');
      assert.equal(georgiaSavedGalleryAccessRefusal(error),null);
      const proof=georgiaGalleryCaptureFailure(error);
      assert.equal(proof.challengeRows,1);
      assert.equal(proof.refusedRows,mixed?3:0);
      assert.equal(proof.attemptedRows,4);
      assert.equal(proof.unattemptedRows,5);
      assert.equal(proof.completed,false);
      assert.equal(proof.progress.http200,mixed?0:3);
      return true;
    });
    assert.deepEqual(stops,[{phase:'georgia_gallery_stopped',attemptedRows:4,refusedRows:mixed?3:0,unattemptedRows:5,
      challengeRows:1,http401:0,http403:mixed?3:0,http429:0}]);
    assert.equal(f.requests.length,5);
    await assert.rejects(fs.stat(path.join(f.root,'presentation-generation','GENERATION.json')),{code:'ENOENT'});
    assert.equal(f.events.some(event=>event.kind==='write'&&event.key.endsWith('/complete.json')),false);
  });
});

test('native REG capture binds the exact census, keeps FX local and verifies worker close before output',async t=>{
 for(const verified of [true,false]){
  const f=await fixture(t,{inputOptions:{count:5}});
  let closed=0,opened=0,fx=0,observed=0;
  const run=completeGeorgiaPreparedPresentation({...f.args,
   request:async(url,options)=>{assert.equal(url,f.historical.requestUrl);fx++;return f.args.request(url,options);},
   openRegGalleries:async targets=>{
    opened++;
    assert.equal(targets.length,5);
    const urls=new Set(targets.map(row=>row.sourceUrl));
    return {request:async(url,options)=>{assert.ok(urls.delete(url));observed++;return f.args.request(url,options);},
     close:async()=>{closed++;return {workersSettled:true,transportCloseVerified:verified};}};
   }});
  if(verified)assert.equal((await run).galleryRequests,5);
  else await assert.rejects(run,/gallery_pool_close/);
  assert.deepEqual([opened,closed,fx,observed],[1,1,1,5]);
 }
});

test('a REG transport failure closes the pool and never falls back to a direct gallery request',async t=>{
 const f=await fixture(t,{inputOptions:{count:5}});
 let closed=0;
 await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,
  request:async(url,options)=>{assert.equal(url,f.historical.requestUrl);return f.args.request(url,options);},
  openRegGalleries:async()=>({request:async()=>{throw Error('offline');},
   close:async()=>{closed++;return {workersSettled:true,transportCloseVerified:true};}})}));
 assert.equal(closed,1);assert.equal(f.requests.length,1);
});

test('gallery stop distinguishes a rate limit from access refusal with no second batch',async t=>{
 const f=await fixture(t,{inputOptions:{count:9},galleryStatus:row=>row.sourceOfferId===sourceOfferId?401:429});
 const stops=[];
 await assert.rejects(completeGeorgiaPreparedPresentation({...f.args,onProgress:row=>{if(row.phase==='georgia_gallery_stopped')stops.push(row);}}),error=>{
   assert.equal(georgiaSavedGalleryAccessRefusal(error),null);
   return error.message==='georgia_presentation_capture_http_status';
 });
 assert.deepEqual(stops,[{phase:'georgia_gallery_stopped',attemptedRows:4,refusedRows:1,unattemptedRows:5,
   challengeRows:0,http401:1,http403:0,http429:3}]);
 assert.equal(f.requests.length,5);
});

test('native admission hides only unverified AutoPapa IDs, then restores them on a fresh verified capture',async t=>{
 const prior=await acceptedGallery(t);
 for(const status of [403,404,410,429,500,503]){
  const f=await fixture(t,{inputOptions:{count:2,cover:medium.replace('613','614')},objects:prior.f.objects,
    owner:{...owner,runId:String(1000+status)},galleryStatus:row=>row.sourceOfferId===sourceOfferId?status:200});
  const {generation:g}=await completeGeorgiaPreparedPresentation({...f.args,
   previousGeneration:{...prior.previousGeneration,excludeUnverifiedGalleries:true}});
  const [hidden,visible]=f.input.normalizedSnapshot.items;
  assert.equal(g.manifest.sourceRows,2);assert.equal(g.manifest.rows,1);
  assert.equal(g.manifest.reconciliation.exclusions.awaiting_verified_gallery,1);
  assert.equal(detail(g,visible.id).images.length,18);
  assert.equal(detail(prior.generation).images.length,18);
  const db=connect(g.paths.query),raw=connect(g.paths.details);
  try{
   assert.deepEqual(db.prepare('SELECT id FROM cards').all().map(x=>x.id),[visible.id]);
   assert.equal(db.prepare('SELECT COUNT(*) n FROM city_prices WHERE id=?').get(hidden.id).n,0);
   assert.equal(raw.prepare('SELECT admitted FROM offers WHERE id=?').get(hidden.id).admitted,0);
   assert.equal(raw.prepare('SELECT count(*) n FROM city_ledgers').get().n,2);
  }finally{db.close();raw.close();}
  const saved=await saveGeneration(f,g);
  const restored=await fixture(t,{inputOptions:{count:2},objects:f.objects,owner:{...owner,runId:String(2000+status)}});
  const next=await completeGeorgiaPreparedPresentation({...restored.args,previousGeneration:{...saved.previousGeneration,excludeUnverifiedGalleries:true}});
  assert.equal(next.generation.manifest.rows,2);assert.equal(detail(next.generation,hidden.id).images.length,18);
 }
});

test('unattempted changed covers cannot veto proven photos or inherit a mismatched archive',async t=>{
 const prior=await acceptedGallery(t);
 const f=await fixture(t,{owner:{...owner,runId:'909'},objects:prior.f.objects,
  inputOptions:{count:5,rawId:'900406',rawUrl:sourceUrl.replace('900410','900406'),cover:medium.replace('613','614')},
  galleryStatus:row=>row.sourceOfferId==='900409'?403:200});
 const {generation:g}=await completeGeorgiaPreparedPresentation({...f.args,
   previousGeneration:{...prior.previousGeneration,excludeUnverifiedGalleries:true}});
 assert.equal(g.manifest.rows,3);assert.equal(g.manifest.sourceRows,5);
 assert.equal(g.manifest.reconciliation.exclusions.awaiting_verified_gallery,2);
 assert.equal(g.presentation.retainedGalleries.retainedRows,0);
 assert.equal(g.presentation.retainedGalleries.currentCaptureRows,3);
 assert.equal(f.requests.length,5);
});

test('a challenge stops the batch, preserves independently verified photos and hides unverifiable new listings',async t=>{
 const prior=await acceptedGallery(t);
 const f=await fixture(t,{owner:{...owner,runId:'906'},objects:prior.f.objects,inputOptions:{count:6}});
 const request=async(url,options)=>{
  const res=await f.args.request(url,options);
  if(!url.endsWith('/900411'))return res;
  const denial=new Response('<title>Access check</title>',{status:200,headers:{'content-type':'text/html'}});
  Object.defineProperty(denial,'url',{value:url});return denial;
 };
 const {generation:g}=await completeGeorgiaPreparedPresentation({...f.args,request,
  previousGeneration:{...prior.previousGeneration,excludeUnverifiedGalleries:true}});
 assert.equal(g.manifest.rows,3);assert.equal(g.manifest.sourceRows,6);
 assert.equal(g.manifest.reconciliation.exclusions.awaiting_verified_gallery,3);
 assert.equal(f.requests.length,5);
});
test('an access refusal keeps only matching galleries and cannot replace a working catalog with zero cars',async t=>{
 const prior=await acceptedGallery(t);
 for(const changed of [false,true]){
  const f=await fixture(t,{owner:{...owner,runId:changed?'906':'907'},objects:prior.f.objects,
    inputOptions:{count:2,cover:changed?medium.replace('613','614'):medium},galleryStatus:403});
  const operation=completeGeorgiaPreparedPresentation({...f.args,
   previousGeneration:{...prior.previousGeneration,excludeUnverifiedGalleries:true}});
  if(changed)await assert.rejects(operation,/gallery_all_hidden/);
  else{
   const {generation:g}=await operation;
   assert.equal(g.manifest.rows,1);assert.equal(g.manifest.sourceRows,2);
   assert.equal(g.presentation.retainedGalleries.retainedRows,1);
   assert.equal(detail(g,f.input.normalizedSnapshot.items[0].id).images.length,18);
  }
 }
});

test('scheduled selective capture fetches only missing galleries and revalidates archived matches on the next cycle',async t=>{
 const prior=await acceptedGallery(t);
 for(const status of [200,403,404,503]){
  const f=await fixture(t,{inputOptions:{count:3},objects:prior.f.objects,
    owner:{...owner,runId:String(5000+status)},galleryStatus:()=>status});
  const options={excludeUnverifiedGalleries:true,reuseVerifiedGalleries:true};
  const result=await completeGeorgiaPreparedPresentation({...f.args,openRegGalleries:async targets=>{
   assert.equal(targets.length,3);assert.equal(targets.at(-1).sourceOfferId,sourceOfferId);
   return {request:f.args.request,close:async()=>({workersSettled:true,transportCloseVerified:true})};
  },previousGeneration:{...prior.previousGeneration,...options}});
  assert.equal(result.galleryRequests,2);
  assert.equal(result.generation.manifest.rows,status===200?3:1);
  assert.equal(detail(result.generation,hash(AUTO+':'+sourceOfferId).slice(0,24)).images.length,18);
  if(status===200){
   assert.equal(result.presentationStatus,'selective_refresh');
   const saved=await saveGeneration(f,result.generation);
   const next=await fixture(t,{inputOptions:{count:3},objects:f.objects,owner:{...owner,runId:'6000'}});
   const again=await completeGeorgiaPreparedPresentation({...next.args,previousGeneration:{...saved.previousGeneration,...options}});
   assert.equal(again.galleryRequests,1);assert.equal(again.generation.manifest.rows,3);
  }
 }
});

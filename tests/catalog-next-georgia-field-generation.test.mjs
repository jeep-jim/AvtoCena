import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {collectAutoPapaQueueProviderSource} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {parserProviderSourceRoot,parserSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {assembleGeorgiaProviderPreservingSource,openGeorgiaProviderPreservingPreparationSource} from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {preservingFixture,preservingMemory} from './helpers/georgia-preserving-source-fixture.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {openVerifiedGeorgiaSavedFields,isVerifiedGeorgiaSavedFieldRecord} from '../scripts/catalog-next/georgia-saved-fields.mjs';
import {buildGeorgiaGeneration,georgiaSourceDescriptor} from '../scripts/catalog-next/georgia-generation.mjs';
import {buildGeorgiaPresentationGeneration} from '../scripts/catalog-next/georgia-presentation-generation.mjs';
import {parseAutoPapaSavedGallery} from '../scripts/catalog-next/georgia-autopapa-gallery.mjs';
import {createGeorgiaHistoricalFx,historicalGeorgiaFxRequest} from '../scripts/catalog-next/georgia-presentation-fx.mjs';
import {buildGeorgiaFieldGeneration,georgiaFieldGenerationProof,georgiaFieldEffectiveFact,isGeorgiaFieldPresentationParent,
  mergeGeorgiaSavedDetailJournals,readGeorgiaFieldJournals,readGeorgiaSavedDriveJournal} from '../scripts/catalog-next/georgia-field-generation.mjs';
import {openGeorgiaQueryIndex,openGeorgiaQuerySemantics} from '../scripts/catalog-next/georgia-query-index.mjs';
import {quoteCityDelivery,DELIVERY_TARIFF_VERSION} from '../apps/web/lib/catalog/city-delivery.ts';
import {offerWithSavedPreview} from '../apps/web/lib/catalog/saved-calculation-preview.ts';

const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const AUTO='autopapa_georgia_open',MY='myauto_georgia_list',at='2026-12-06T11:22:14.100Z',later='2026-12-07T09:00:00.000Z';
const runtimeSha='1d5bb7455c162a65bf06e1b20f392122badfad66',cities=['Новокузнецк','Красноярск'];
const execute=promisify(execFile),repoRoot=path.resolve(new URL('..',import.meta.url).pathname);
const fields=['mileageKm','bodyType','transmission','drive','powerHp'],id=n=>hash(AUTO+':'+n).slice(0,24);
const readonly=storage=>({root:storage.root,read:storage.read,assertPrivateBucket:storage.assertPrivateBucket});
const strip=row=>{const result=structuredClone(row);for(const field of fields)delete result[field];return result;};
const open=filename=>new DatabaseSync(filename,{readOnly:true,allowExtension:false});
async function filePins(directory){return Object.fromEntries(await Promise.all((await fs.readdir(directory)).map(async name=>[
  name,hash(await fs.readFile(path.join(directory,name)))])));}
const specifications=[{id:'970001',mileage:0,body:'sedan'},{id:'970002',mileage:18000,body:'sedan'},
  {id:'970003'},{id:'970004',mileage:60000,body:'sedan'},{id:'970005',mileage:22000,body:'suv'},
  {id:'970006',mileage:15000,body:'sedan',year:2014},{id:'970007',mileage:18000,body:'sedan'}];
function sourceHtml(rows,page,last){
  // This exercises the historical parser's already supported explicit Car
  // facts. Actual newly observed DOM extraction has its own dedicated suite.
  // The test parent deliberately loses metadata in preparation, while the
  // normalized source and saved raw archive remain unmodified.
  return autoPapaHtml({page,last,rows:rows.map(row=>({id:row.id,year:row.year??2021,price:10000,extra:'2.5 l petrol '+(row.id==='970003'?150:180)+' hp'})),
    jsonRows:rows.map(row=>({'@type':'Car',url:'https://autopapa.ge/en/usd/toyota/camry/'+row.id,brand:'Toyota',model:'Camry',
      vehicleModelDate:String(row.year??2021),fuelType:'petrol',offers:{price:10000,priceCurrency:'USD'},
      ...(row.mileage===undefined?{}:{mileageFromOdometer:{value:row.mileage,unitCode:'KMT'}}),
      ...(row.body===undefined?{}:{bodyType:row.body,vehicleTransmission:'automatic'})}))});
}
async function capturedSource({shift=0}={}){
  const seed=await preservingFixture(),identity={runId:'103',attempt:'1',revision:'c'.repeat(40)},
    provider=preservingMemory(parserProviderSourceRoot('georgia',identity,AUTO));
  let tick=Date.parse('2026-12-06T06:01:00.000Z')+shift,requests=0;
  const saved=await collectAutoPapaQueueProviderSource({identity,storage:provider,assertAuthority:async()=>true,
    now:()=>new Date(tick++).toISOString(),pause:async()=>{},request:async()=>{
      const page=++requests,rows=page===1?specifications:[{id:'970002',mileage:32000,body:'hatchback'}];
      assert.ok(page<=2);return new Response(sourceHtml(rows,page,2),{headers:{'content-type':'text/html'}});
    }});
  const owner={runId:'104',attempt:'1',revision:'d'.repeat(40)},storage=preservingMemory(parserSourceRoot('georgia',owner));
  const reference={sourceId:AUTO,identity,sourceRoot:provider.root,collectionSha256:saved.collection.sha256};
  const openProviderStorage=async ref=>{assert.deepEqual(ref,reference);return readonly(provider);};
  const source=await assembleGeorgiaProviderPreservingSource({identity:owner,storage,autoPapaReference:reference,
    openProviderStorage,retainedCapture:seed.baseline,assertAuthority:async()=>true,now:()=>new Date(tick+1000).toISOString()});
  const preparation=await openGeorgiaProviderPreservingPreparationSource({identity:owner,storage:readonly(storage),
    expectedCollectionSha256:source.collection.sha256,openProviderStorage}),normalized=await preparation.normalize(null),items=[];
  for await(const row of normalized.rows)items.push(row.offer);
  assert.equal(normalized.getCompletion().rows,8);assert.equal(requests,2);
  const fieldSource=()=>openVerifiedGeorgiaSavedFields({source:georgiaSourceDescriptor(source),storage:readonly(storage),
    openProviderStorage,assertAuthority:async()=>true,onProgress:async()=>{}});
  const records=async()=>{const opened=await fieldSource(),records=[];for await(const record of opened.records)records.push(record);
    opened.getCompletion();assert.equal(records.length,7);assert.ok(records.every(isVerifiedGeorgiaSavedFieldRecord));return records;};
  return {source,items,provider,storage,records,fieldSource,requests:()=>requests};
}
function preparationInput(source,items){
  const snapshot={version:1,updatedAt:source.sourceObservedAt,sourceCount:items.length,items:structuredClone(items)},
    semanticModels=[{make:'Toyota',model:'Camry',aliases:[],makeAliases:[]},{make:'Toyota',model:'Hilux',aliases:[],makeAliases:[]}];
  const rate={currency:'USD',cbrRate:83.3782,nominal:1,effectiveRate:83.3782,rateDate:'2026-12-05',rateSource:'cbr_live'};
  const fxReceipt={version:1,market:'georgia',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf:at,observedAt:at,rates:{USD:rate}};
  const receipt={version:1,kind:'georgia-pricing-context-v1',market:'georgia',pricingMarket:'georgia',runtimeSha,
    sourceObservedAt:source.sourceObservedAt,pricingAsOf:at,sourceBinding:{sourceCollectionSha:source.collection.sha256,
      sourceDescriptorSha256:digest(georgiaSourceDescriptor(source))},sourceSnapshotSha256:digest(snapshot),
    semanticModelsSha256:digest(semanticModels),counts:{sourceOffers:items.length},fxBatch:{receipt:fxReceipt,receiptSha256:digest(fxReceipt)},
    // A synthetic context pin enters the real producer before any manifest is
    // built. No successful host fixture is manufactured by editing its output.
    georgiaBundledKnowledgeReceiptSha256:digest({version:1,kind:'synthetic-bundled-knowledge-fixture'})};
  const context={receipt,receiptSha256:digest(receipt)},offers=[],dispositions=[],calculations={},cityPrices={};
  for(const [index,raw] of items.entries()){
    const row=structuredClone(raw),priced=row.sourceOfferId!=='970003',base=row.sourceOfferId==='970004'?16000000.4:1000000+index*1000+.4;
    if(row.sourceId===AUTO)for(const field of fields)delete row[field];
    if(row.sourceOfferId==='970004')Object.assign(row,{bodyType:'suv',mileageKm:45000,drive:'fwd',powerHp:180,utilizationPowerKw:100});
    if(row.sourceOfferId==='970005')row.model='Hilux';
    Object.assign(row,{sellerPriceRub:833782,catalogPricingMode:'seller',calculationStatus:'needs_data',totalRub:priced?base:null});
    const currencyRate={...rate,sourcePrice:row.sourcePrice,sourcePriceRub:833782};
    if(priced){const parameters={year:row.year,engineCc:row.engineCc??2500,powerHp:row.powerHp??180,fuel:'petrol'};
      if(row.sourceOfferId==='970007')Object.assign(parameters,{mileageKm:null,bodyType:'offroad'});
      row.savedCalculationPreview={version:'fixture-'+index,totalRub:base,parameters,deliveryCity:'',currencyRate};
      calculations[row.id]={path:'saved_scenario',parameters,calculation:{totalRub:base,currencyRate,
        breakdown:[{id:'car',amountRub:base,amountType:'fixed'},{id:'rf-delivery',amountRub:0,amountType:'fixed'}],
        deliveryQuote:quoteCityDelivery('','georgia'),warnings:[]}};
    }
    const prices={baseRub:priced?base:null,values:{},quoteStatuses:{},patches:{}};
    for(const city of [...cities,'__unquoted__']){const quote=quoteCityDelivery(city,'georgia'),rub=priced?base+quote.amountRub:null;
      prices.values[city]=rub;prices.quoteStatuses[city]=quote.status;
      if(priced)prices.patches[city]={totalRub:rub,deliveryQuote:quote,
        breakdownPatch:{replace:[{id:'rf-delivery',amountRub:quote.amountRub,amountType:'fixed'}],order:['car','rf-delivery']}};
    }
    const preparedOffer=offerWithSavedPreview(row);
    offers.push(row.sourceOfferId==='970004'?{...preparedOffer,powerHp:180,utilizationPowerKw:100}:preparedOffer);
    cityPrices[row.id]=prices;dispositions.push({id:row.id,sourceOfferId:row.sourceOfferId,admitted:row.year>=2015,
      state:priced?'priced':'seller_only',reason:row.year<2015?'before_2015':priced?'saved_scenario':'needs_data',missing:[]});
  }
  return {source,normalizedSnapshot:snapshot,semanticModels,context,preparedBatch:{version:1,kind:'georgia-pricing-batch-v1',
    completed:true,market:'georgia',pricingMarket:'georgia',contextReceiptSha256:context.receiptSha256,
    sourceCollectionSha:source.collection.sha256,runtimeSha,sourceObservedAt:source.sourceObservedAt,pricingAsOf:at,
    networkAttempts:0,storageWrites:0,unsealedReads:0,deliveryCities:cities,deliveryTariffVersion:DELIVERY_TARIFF_VERSION,
    deliveryQuoteStatuses:Object.fromEntries(cities.map(city=>[city,quoteCityDelivery(city,'georgia').status])),
    offers,dispositions,calculations,cityPrices}};
}
async function privateParent(built,directory,source,runId){
  const owner={runId,attempt:'1',revision:'e'.repeat(40)},files=[];
  for(const name of (await fs.readdir(directory)).sort()){const bytes=await fs.readFile(path.join(directory,name));
    files.push({name,bytes:bytes.length,sha256:hash(bytes),parts:[]});}
  const receipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',owner,
    root:'catalog/market-rebuild/v1/georgia/runs/'+runId+'/1/generation',binding:{market:'georgia',generationId:built.manifest.generationId,
      runtimeSha,sourceDescriptorSha256:built.manifest.files.source.sha256,generationManifestSha256:built.manifestSha256},
    files,totalBytes:files.reduce((sum,row)=>sum+row.bytes,0),storedBytes:0,published:false,liveCatalogWrites:0,deletions:0};
  const reference={generationId:built.manifest.generationId,manifestSha256:built.manifestSha256,sourceObservedAt:source.sourceObservedAt,
    pricingAsOf:at,sourceRoot:source.sourceRoot,receiptSha256:digest(receipt),runtimeSha,sourceReceiptSha256:source.collection.sha256,owner};
  return {parentDirectory:directory,parentReceipt:receipt,expectedParentReference:reference};
}
async function presentationParent(root,input,base){
  const args=await privateParent(base,base.directory,input.source,'71'),records=[];
  for(const row of input.preparedBatch.offers.filter(row=>row.sourceId===AUTO)){
    const images=Array.from({length:row.sourceOfferId==='970001'?18:2},(_,index)=>
      'https://autopapa.ge/system/car/photos/001/'+row.sourceOfferId.slice(-3)+'/'+String(index+1).padStart(3,'0')+'/original.jpg');
    const bytes=Buffer.from('<!DOCTYPE html><html><head><link rel="canonical" href="'+row.operational.sourceUrl+'"></head><body><div data-gallery>'
      +'<span data-gallery-count>1 / '+images.length+'</span><img data-gallery-main src="'+images[0]+'"><div data-gallery-thumbs>'
      +images.map((url,index)=>'<button aria-label="'+(index+1)+'" data-full="'+url+'"><img src="'+url+'"></button>').join('')+'</div></div>'
      +(row.sourceOfferId==='970002'?'<section class="box" aria-labelledby="h-specs"><h2 id="h-specs">Specifications</h2>'
        +'<div class="specs"><div><span class="k">Drive</span><span class="v">All-wheel drive</span></div></div></section>':'')
      +'</body></html>');
    const record={version:1,sourceOfferId:row.sourceOfferId,offerId:row.id,sourceUrl:row.operational.sourceUrl,observedAt:later,
      responseUrl:row.operational.sourceUrl,httpStatus:200,contentType:'text/html',body:{bytes:bytes.length,sha256:hash(bytes),base64:bytes.toString('base64')}};
    records.push(record);
  }
  const journal=path.join(root,'gallery.ndjson'),bytes=Buffer.from(records.map(record=>JSON.stringify(record)+'\n').join(''));await fs.writeFile(journal,bytes);
  const gallerySourceFile={filename:journal,name:'GALLERY_SOURCE.ndjson',bytes:bytes.length,sha256:hash(bytes),parts:[],durableReadbackVerified:true};
  const galleryRecords=records.map(record=>{const {base64,...body}=record.body;
    return {...record,body,gallery:parseAutoPapaSavedGallery({...record,bytes:Buffer.from(base64,'base64'),
      expectedBytes:body.bytes,expectedSha256:body.sha256}),errorCode:null};});
  const currentFxBatch=input.context.receipt.fxBatch,request=historicalGeorgiaFxRequest(currentFxBatch);
  const historicalFx=createGeorgiaHistoricalFx({currentFxBatch,...request,responseUrl:request.requestUrl,httpStatus:200,
    contentType:'application/xml',observedAt:later,
    bytes:Buffer.from('<ValCurs Date="04.12.2026"><Valute ID="R01235"><CharCode>USD</CharCode><Nominal>1</Nominal><Value>82,3782</Value></Valute></ValCurs>')});
  const directory=path.join(root,'presentation');
  const result=await buildGeorgiaPresentationGeneration({...args,generationId:'gen_georgia_72_1',outputDirectory:directory,
    galleryRecords,gallerySourceFile,historicalFx});return {...result,directory};
}
async function setup(t,{presentation=false}={}){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-field-generation-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const saved=await capturedSource(),input=preparationInput(saved.source,saved.items),directory=path.join(root,'base');
  const base={...await buildGeorgiaGeneration({...input,generationId:'gen_georgia_71_1',outputDirectory:directory}),directory};
  await fs.writeFile(path.join(directory,'PRICING_CONTEXT.tar.gz'),Buffer.from('synthetic exact saved pricing-context archive'));
  const parent=presentation?await presentationParent(root,input,base):base;
  const args={...await privateParent(parent,parent.directory,saved.source,presentation?'72':'71'),generationId:'gen_georgia_73_1',
    outputDirectory:path.join(root,'derivative'),fieldRecords:await saved.records()};
  return {root,saved,input,base,parent,args};
}
async function preparedPresentationParent(f){
  const manifest=f.parent.manifest,presentation=JSON.parse(await fs.readFile(f.parent.paths.presentation)),preparedInput={
    generationId:manifest.generationId,manifestSha256:'a'.repeat(64),contextReceiptSha256:manifest.contextReceiptSha256};
  delete presentation.parent;presentation.preparedInput=preparedInput;
  const presentationBytes=Buffer.from(JSON.stringify(presentation)),presentationPin={name:'PRESENTATION.json',bytes:presentationBytes.length,
    sha256:hash(presentationBytes)};
  await fs.chmod(f.parent.paths.presentation,0o600);await fs.writeFile(f.parent.paths.presentation,presentationBytes);
  manifest.files.presentation=presentationPin;manifest.presentationEnrichment={...manifest.presentationEnrichment,
    kind:'georgia-prepared-presentation-completion-v1',preparedInput,evidence:presentationPin};delete manifest.presentationEnrichment.parent;
  const manifestBytes=Buffer.from(JSON.stringify(manifest));await fs.chmod(f.parent.manifestPath,0o600);await fs.writeFile(f.parent.manifestPath,manifestBytes);
  const manifestSha256=hash(manifestBytes);f.parent.manifestSha256=manifestSha256;
  const generationPin={name:'GENERATION.json',bytes:manifestBytes.length,sha256:manifestSha256},receipt=f.args.parentReceipt;
  receipt.files=receipt.files.map(pin=>pin.name==='PRESENTATION.json'?presentationPin:pin.name==='GENERATION.json'?generationPin:pin);
  receipt.totalBytes=receipt.files.reduce((sum,pin)=>sum+pin.bytes,0);receipt.binding.generationManifestSha256=manifestSha256;
  f.args.expectedParentReference={...f.args.expectedParentReference,manifestSha256,receiptSha256:digest(receipt)};
  f.args.parentReceipt=receipt;
  return {manifest,presentation,preparedInput,manifestSha256};
}

test('verified canonical saved fields fill list, count, facets, source power and detail while preserving zero semantics',async t=>{
  const f=await setup(t),before=await filePins(f.args.parentDirectory),result=await buildGeorgiaFieldGeneration(f.args);
  assert.deepEqual(await filePins(f.args.parentDirectory),before);assert.equal(f.saved.requests(),2);
  assert.equal(result.manifest.rows,7);assert.equal(result.manifest.sourceRows,8);
  assert.equal(result.manifest.fieldEnrichment.kind,'georgia-saved-field-derivative-v1');
  assert.equal(result.manifest.fieldEnrichment.policy,'fill_missing_preserve_existing_v1');
  assert.deepEqual(result.manifest.fieldEnrichment.parent,{generationId:f.parent.manifest.generationId,
    manifestSha256:f.parent.manifestSha256,receiptSha256:f.args.expectedParentReference.receiptSha256});
  const query=await openGeorgiaQueryIndex({filename:result.paths.query,manifest:result.queryIndex}),
    prior=await openGeorgiaQueryIndex({filename:f.parent.paths.query,manifest:f.parent.queryIndex}),details=open(result.paths.details);
  t.after(()=>{query.close();prior.close();details.close();});
  const semantics=openGeorgiaQuerySemantics(JSON.parse(await fs.readFile(result.paths.semantics)),result.manifest.filterSemanticsSha256),
    search=params=>query.query(semantics.compileRequest(params));
  assert.equal(search({}).total,7);assert.equal(search({mileageTo:100}).total,0,'explicit zero retains the accepted positive-only filter semantics');
  assert.equal(search({sort:'mileage'}).items[0].id,id('970001'),'explicit zero remains sortable and distinct from unknown');
  assert.deepEqual(search({mileageFrom:30000,mileageTo:35000}).items.map(row=>row.id),[id('970002')]);
  assert.deepEqual(search({bodyType:'hatchback'}).items.map(row=>row.id),[id('970002')]);
  assert.equal(query.query({...semantics.compileRequest({bodyType:'hatchback'}),countOnly:true}).total,1);
  assert.deepEqual(query.facets(semantics.compileRequest({bodyType:'hatchback'})).bodyTypes,['hatchback']);
  assert.ok(query.facets().bodyTypes.includes('sedan'));assert.ok(query.facets().transmissions.includes('automatic'));
  for(const request of [{engineTo:2600},{hasPrice:'yes'},{hasPrice:'no'}])
    assert.deepEqual(search(request).items.map(row=>row.id),prior.query(semantics.compileRequest(request)).items.map(row=>row.id),JSON.stringify(request));
  assert.deepEqual(search({powerTo:160}).items.map(row=>row.id).sort(),[id('970003'),id('970004')].sort());
  assert.equal(search({powerFrom:160}).total,5);
  const oldIndex=open(f.parent.paths.query),newIndex=open(result.paths.query);t.after(()=>{oldIndex.close();newIndex.close();});
  assert.equal(oldIndex.prepare('SELECT display_low_power FROM cards WHERE id=?').get(id('970003')).display_low_power,0);
  const lowPowerIndex=newIndex.prepare('SELECT filter_power_hp,display_low_power FROM cards WHERE id=?').get(id('970003'));
  assert.equal(lowPowerIndex.filter_power_hp,150);assert.equal(lowPowerIndex.display_low_power,1);
  const certifiedExpensive=newIndex.prepare('SELECT filter_power_hp,display_low_power FROM cards WHERE id=?').get(id('970004'));
  assert.ok(Math.abs(certifiedExpensive.filter_power_hp-135.962)<1e-9);
  assert.equal(certifiedExpensive.display_low_power,0,'expensive display group keeps the runtime low-power rank disabled');
  const card=query.get(id('970002')),detail=details.prepare('SELECT * FROM offers WHERE id=?').get(card.id),full=JSON.parse(detail.full_json);
  assert.equal(full.mileageKm,32000);assert.equal(card.projection.mileageKm,32000);assert.equal(full.bodyType,'hatchback');
  assert.equal(card.detailLocator.sha256,hash(detail.full_json));assert.equal(card.projection.transmission,full.transmission);
  assert.equal(offerWithSavedPreview(full).mileageKm,32000);assert.equal(offerWithSavedPreview(full).bodyType,'hatchback');
  const witness=result.fieldEvidence.records.find(row=>row.record.id===id('970002')).record;
  assert.equal(witness.provenance.sequence,2);assert.equal(witness.provenance.sourcePageNumber,2);
  assert.equal(witness.observedAt,f.saved.items.find(row=>row.id===witness.id).operational.savedSourceObservedAt);
  assert.equal(result.fieldEvidence.coverage.changedRows,7);assert.equal(result.fieldEvidence.coverage.unchangedRows,0);
  assert.equal(result.fieldEvidence.coverage.fields.mileageKm.filled,4);assert.equal(result.fieldEvidence.coverage.fields.bodyType.filled,3);
  assert.equal(result.fieldEvidence.coverage.fields.transmission.filled,6);assert.equal(result.fieldEvidence.coverage.fields.drive.missing,7);
  assert.equal(result.fieldEvidence.coverage.fields.powerHp.filled,1);assert.equal(result.fieldEvidence.coverage.fields.powerHp.already_equal,5);
  assert.equal(result.fieldEvidence.coverage.fields.powerHp.retained_index_conflict,1);
  assert.equal(query.get(id('970006')),null,'historical pre-2015 exclusion remains');
  assert.equal(georgiaFieldGenerationProof(result).manifestSha256,result.manifestSha256);
  assert.throws(()=>georgiaFieldGenerationProof(structuredClone(result)),/result_authority/);
});

test('inherited real presentation files, full galleries, normalized pricing inputs and every money ledger remain exact bytes',async t=>{
  const f=await setup(t,{presentation:true}),before=await filePins(f.args.parentDirectory),result=await buildGeorgiaFieldGeneration(f.args);
  assert.deepEqual(await filePins(f.args.parentDirectory),before);assert.equal(Object.keys(result.files).length,14);
  assert.deepEqual(result.manifest.presentationEnrichment,f.parent.manifest.presentationEnrichment);
  assert.equal(result.manifest.fieldEnrichment.inheritedPresentation.generationId,f.parent.manifest.generationId);
  assert.equal(result.manifest.fieldEnrichment.inheritedPresentation.enrichmentSha256,digest(f.parent.manifest.presentationEnrichment));
  assert.equal(JSON.parse(await fs.readFile(result.paths.presentation)).generationId,f.parent.manifest.generationId);
  for(const name of ['SOURCE.json','NORMALIZED.json','RUNTIME_CONTEXT.json','PRICING_CONTEXT.tar.gz','FX_RECEIPT.json',
    'FILTER_SEMANTICS.json','PRESENTATION.json','GALLERY_SOURCE.ndjson'])
    assert.deepEqual(await fs.readFile(result.files[name]),await fs.readFile(path.join(f.args.parentDirectory,name)),name);
  assert.equal(result.manifest.sourceObservedAt,f.parent.manifest.sourceObservedAt);assert.equal(result.manifest.pricingAsOf,at);
  assert.equal(result.manifest.pricingRuntimeSha,runtimeSha);assert.equal(result.queryIndex.frozenPricesSha256,f.parent.queryIndex.frozenPricesSha256);
  const old=open(f.parent.paths.details),next=open(result.paths.details),priorQuery=open(f.parent.paths.query),nextQuery=open(result.paths.query);
  t.after(()=>{old.close();next.close();priorQuery.close();nextQuery.close();});
  for(const previous of old.prepare('SELECT * FROM offers ORDER BY id').iterate()){
    const actual=next.prepare('SELECT * FROM offers WHERE id=?').get(previous.id);
    for(const field of ['id','admitted','year','canonical_ordinal'])assert.equal(actual[field],previous[field],field);
    for(const field of ['full_json','projection_json'])assert.deepEqual(strip(JSON.parse(actual[field])),strip(JSON.parse(previous[field])),field);
    assert.deepEqual(next.prepare('SELECT * FROM calculations WHERE id=?').get(previous.id),old.prepare('SELECT * FROM calculations WHERE id=?').get(previous.id));
    assert.deepEqual(next.prepare('SELECT * FROM city_ledgers WHERE id=?').get(previous.id),old.prepare('SELECT * FROM city_ledgers WHERE id=?').get(previous.id));
    if(JSON.parse(previous.full_json).sourceId===MY)assert.deepEqual(actual,previous,'retained provider row is byte-identical');
  }
  for(const sql of ['SELECT * FROM model_terms ORDER BY term,id','SELECT * FROM city_prices ORDER BY city,id'])
    assert.deepEqual(nextQuery.prepare(sql).all(),priorQuery.prepare(sql).all());
  const gallery=JSON.parse(next.prepare('SELECT full_json FROM offers WHERE id=?').get(id('970001')).full_json);
  assert.equal(gallery.images.length,18);assert.equal(gallery.savedCalculationPreview.currencyRate.rateDelta,1);
  const driveOffer=JSON.parse(next.prepare('SELECT full_json FROM offers WHERE id=?').get(id('970002')).full_json),
    driveSummary=result.fieldEvidence.records.find(row=>row.record.id===id('970002'));
  assert.equal(driveOffer.drive,'awd');assert.equal(nextQuery.prepare('SELECT drive_key FROM cards WHERE id=?').get(id('970002')).drive_key,'awd');
  assert.equal(driveSummary.record.fields.drive.status,'missing');assert.equal(driveSummary.detailDrive.value,'awd');
  assert.equal(driveSummary.detailDrive.source,'autopapa_detail_spec_v1');assert.equal(driveSummary.decisions.drive.outcome,'already_equal');
  assert.equal(result.fieldEvidence.coverage.fields.drive.missing,7);assert.equal(result.fieldEvidence.coverage.fields.drive.already_equal,1);
  const oldLedger=(await fs.readFile(f.parent.paths.dispositions,'utf8')).trim().split('\n').map(JSON.parse),
    newLedger=(await fs.readFile(result.paths.dispositions,'utf8')).trim().split('\n').map(JSON.parse);
  assert.deepEqual(newLedger.map(({detailSha256,projectionSha256,...row})=>row),oldLedger.map(({detailSha256,projectionSha256,...row})=>row));
  assert.deepEqual(result.reconciliation,{...f.parent.reconciliation,generationId:result.manifest.generationId});
});

test('an exact prepared-completion parent is inherited, while edited preparation and retained-gallery bindings are rejected',async t=>{
  const f=await setup(t,{presentation:true}),prepared=await preparedPresentationParent(f);
  assert.equal(isGeorgiaFieldPresentationParent({manifest:prepared.manifest,parentManifestSha256:prepared.manifestSha256,
    presentation:prepared.presentation}),true);
  const result=await buildGeorgiaFieldGeneration({...f.args,outputDirectory:path.join(f.root,'prepared-derivative')});
  assert.equal(result.manifest.presentationEnrichment.kind,'georgia-prepared-presentation-completion-v1');
  assert.deepEqual(result.manifest.presentationEnrichment.preparedInput,prepared.preparedInput);
  assert.equal(result.manifest.fieldEnrichment.inheritedPresentation.enrichmentSha256,digest(prepared.manifest.presentationEnrichment));
  assert.equal(isGeorgiaFieldPresentationParent({manifest:result.manifest,parentManifestSha256:prepared.manifestSha256,
    expectedGenerationId:prepared.manifest.generationId}),true,'install and retained-gallery readers accept the inherited binding');
  const retainedManifest=structuredClone(prepared.manifest),retainedPresentation=structuredClone(prepared.presentation),retainedPin={
    name:'RETAINED_GALLERY_SOURCE.ndjson',bytes:123,sha256:'b'.repeat(64)};
  retainedManifest.files.retainedGallerySource=retainedPin;
  Object.assign(retainedManifest.presentationEnrichment,{scope:'price_comparison_with_retained_galleries',
    retainedGalleries:{version:1,file:retainedPin}});
  Object.assign(retainedPresentation,{scope:'price_comparison_with_retained_galleries',
    retainedGalleries:{version:1,file:retainedPin}});
  assert.equal(isGeorgiaFieldPresentationParent({manifest:retainedManifest,parentManifestSha256:prepared.manifestSha256,
    presentation:retainedPresentation}),true);
  for(const mutate of [
    value=>{value.presentationEnrichment.preparedInput.generationId='gen_georgia_71_1';},
    value=>{value.presentationEnrichment.preparedInput.contextReceiptSha256='0'.repeat(64);},
    value=>{value.presentationEnrichment.preparedInput.manifestSha256=prepared.manifestSha256;},
    value=>{value.files.retainedGallerySource=retainedPin;},
  ]){
    const manifest=structuredClone(prepared.manifest);mutate(manifest);
    assert.equal(isGeorgiaFieldPresentationParent({manifest,parentManifestSha256:prepared.manifestSha256,
      presentation:prepared.presentation}),false);
  }
});

test('retained saved detail evidence fills gaps without overriding current facts or hiding conflicts',()=>{
  const currentDrive=Object.freeze({value:'awd',journalLineSha256:'a'.repeat(64)}),
    retainedDrive=Object.freeze({value:'awd',journalLineSha256:'b'.repeat(64)}),
    retainedPower=Object.freeze({value:156,journalLineSha256:'c'.repeat(64)}),offer=id('970001');
  const merged=mergeGeorgiaSavedDetailJournals([
    {rows:2,drives:new Map(),powers:new Map()},
    {rows:1,drives:new Map([[offer,retainedDrive]]),powers:new Map([[offer,retainedPower]])},
  ]);
  assert.equal(merged.rows,3);assert.equal(merged.drives.get(offer),retainedDrive);assert.equal(merged.powers.get(offer),retainedPower);
  const identical=mergeGeorgiaSavedDetailJournals([
    {rows:1,drives:new Map([[offer,currentDrive]]),powers:new Map()},
    {rows:1,drives:new Map([[offer,retainedDrive]]),powers:new Map()},
  ]);
  assert.equal(identical.drives.get(offer),currentDrive,'the current sealed journal wins when exact values agree');
  assert.throws(()=>mergeGeorgiaSavedDetailJournals([
    {rows:1,drives:new Map([[offer,currentDrive]]),powers:new Map()},
    {rows:1,drives:new Map([[offer,{...retainedDrive,value:'fwd'}]]),powers:new Map()},
  ]),/georgia_field_generation_gallery_journal_drive_conflict/);
});

test('an exact saved detail drive fills only a missing source fact and rejects a conflicting exact fact',()=>{
  const detail={value:'awd'};
  assert.deepEqual(georgiaFieldEffectiveFact({fields:{drive:{status:'missing',value:null,witness:null}}},'drive',detail),
    {status:'exact',value:'awd',witness:null});
  assert.deepEqual(georgiaFieldEffectiveFact({fields:{drive:{status:'ambiguous',value:null,witness:null}}},'drive',detail),
    {status:'ambiguous',value:null,witness:null});
  assert.throws(()=>georgiaFieldEffectiveFact({fields:{drive:{status:'exact',value:'fwd',witness:{}}}},'drive',detail),/detail_drive_conflict/);
});

test('failed and access-challenge gallery rows remain verified unknown facts instead of blocking sealed replay',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-field-gallery-failures-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const filename=path.join(root,'GALLERY_SOURCE.ndjson'),expected=new Map(),records=[];
  for(const [sourceOfferId,httpStatus,html,errorCode,responseUrl] of [
    ['970011',503,'',undefined,'https://edge.autopapa.ge/retry/970011'],
    ['970012',200,'<html><title>Access Check</title></html>','gallery_access_challenge',null]]){
    const offerId=id(sourceOfferId),sourceUrl='https://autopapa.ge/en/usd/toyota/camry/'+sourceOfferId,body=Buffer.from(html);
    expected.set(offerId,{sourceOfferId,sourceUrl});records.push({version:1,sourceOfferId,offerId,sourceUrl,observedAt:later,
      responseUrl:sourceUrl,httpStatus,contentType:'text/html',body:{bytes:body.length,sha256:hash(body),base64:body.toString('base64')},
      ...(errorCode?{errorCode}:{}),...(responseUrl?{attempts:[{observedAt:later,responseUrl,httpStatus:503,contentType:'text/html',
        body:{bytes:0,sha256:hash(Buffer.alloc(0)),base64:''}}]}:{})});
  }
  await fs.writeFile(filename,records.map(row=>JSON.stringify(row)).join('\n')+'\n');
  const replay=await readGeorgiaSavedDriveJournal(filename,{expected});
  assert.equal(replay.rows,2);assert.equal(replay.facts.size,0);
});

test('protected retained gallery wrappers expose only their pinned raw observation and reject wrapper drift',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-field-retained-gallery-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const filename=path.join(root,'RETAINED_GALLERY_SOURCE.ndjson'),expected=new Map(),observations=[];
  for(const sourceOfferId of ['970021','970022']){
    const offerId=id(sourceOfferId),sourceUrl='https://autopapa.ge/en/usd/toyota/camry/'+sourceOfferId,body=Buffer.alloc(0);
    expected.set(offerId,{sourceOfferId,sourceUrl});observations.push({version:1,sourceOfferId,offerId,sourceUrl,observedAt:later,
      responseUrl:sourceUrl,httpStatus:503,contentType:'text/html',body:{bytes:0,sha256:hash(body),base64:''}});
  }
  const cover='https://autopapa.ge/system/car/photos/123/456/789/example.jpg',
    reference={generationId:'gen_georgia_702_1',manifestSha256:'a'.repeat(64),sourceObservedAt:later,pricingAsOf:later,
      sourceRoot:'catalog/market-rebuild/v1/georgia/runs/702/1/source/',receiptSha256:'b'.repeat(64),
      runtimeSha:'c'.repeat(40),sourceReceiptSha256:'d'.repeat(64),owner:{runId:'702',attempt:'1',revision:'e'.repeat(40)}},
    wrappers=[
      {version:1,kind:'georgia-retained-gallery-record-v1',mode:'current_capture',listingCoverUrl:cover,
        origin:{kind:'current_capture',generationId:'gen_georgia_701_1',gallerySourceSha256:'f'.repeat(64)},observation:observations[0]},
      {version:2,kind:'georgia-retained-gallery-record-v2',mode:'retained',listingCoverUrl:cover,
        origin:{kind:'accepted_generation',reference},
        parser:{version:2,kind:'autopapa-saved-gallery-v2',format:'photo-video-tail-v1',
          selectionPlanSha256:'1'.repeat(64),repairReference:reference},observation:observations[1]},
    ];
  await fs.writeFile(filename,wrappers.map(row=>JSON.stringify(row)).join('\n')+'\n');
  const replay=await readGeorgiaSavedDriveJournal(filename,{expected});
  assert.equal(replay.rows,2);assert.equal(replay.facts.size,0);
  const current=path.join(root,'GALLERY_SOURCE.ndjson');
  await fs.writeFile(current,observations.map(row=>JSON.stringify(row)).join('\n')+'\n');
  const pins={gallerySource:{name:path.basename(current)},retainedGallerySource:{name:path.basename(filename)}};
  const paths={[path.basename(current)]:current,[path.basename(filename)]:filename};
  const both=await readGeorgiaFieldJournals(pins,paths,expected);
  assert.equal(both.rows,4,'each journal may cover the same two identities');
  await assert.rejects(readGeorgiaFieldJournals(pins,{[path.basename(current)]:current},expected),/gallery_journal_binding/);
  await fs.writeFile(filename,JSON.stringify({...wrappers[0],unexpected:true})+'\n');
  await assert.rejects(readGeorgiaSavedDriveJournal(filename,{expected}),/georgia_field_generation_gallery_journal_wrapper/);
});

test('known values, accepted pickup keys, explicit saved-preview values/null and unresolved source facts remain protected and counted',async t=>{
  const f=await setup(t),result=await buildGeorgiaFieldGeneration(f.args),db=open(result.paths.details),index=open(result.paths.query);
  t.after(()=>{db.close();index.close();});
  const offer=n=>JSON.parse(db.prepare('SELECT full_json FROM offers WHERE id=?').get(id(n)).full_json),
    decision=n=>result.fieldEvidence.records.find(row=>row.record.id===id(n)).decisions;
  assert.equal(offer('970004').mileageKm,45000);assert.equal(offer('970004').bodyType,'suv');assert.equal(offer('970004').drive,'fwd');
  assert.equal(decision('970004').bodyType.outcome,'retained_existing_conflict');
  assert.equal(decision('970004').mileageKm.outcome,'retained_existing_conflict');
  assert.equal(index.prepare('SELECT body_key FROM cards WHERE id=?').get(id('970005')).body_key,'pickup');
  assert.equal(offer('970005').bodyType,undefined);assert.equal(decision('970005').bodyType.outcome,'retained_index_conflict');
  assert.equal(offer('970007').bodyType,'offroad');assert.equal(offer('970007').mileageKm,null);
  assert.equal(decision('970007').bodyType.outcome,'retained_preview_conflict');
  assert.equal(decision('970007').mileageKm.outcome,'retained_preview_conflict');
  assert.equal(offer('970003').mileageKm,undefined);assert.equal(offer('970003').bodyType,undefined);
  assert.equal(decision('970003').mileageKm.outcome,'source_missing');
  assert.equal(result.fieldEvidence.coverage.fields.bodyType.retained_existing_conflict,1);
  assert.equal(result.fieldEvidence.coverage.fields.bodyType.retained_index_conflict,1);
  assert.equal(result.fieldEvidence.coverage.fields.bodyType.retained_preview_conflict,1);
  assert.equal(index.prepare("SELECT COUNT(*) n FROM cards WHERE body_key='offroad'").get().n,1,'no SUV-to-offroad inference');
});

for(const mode of ['serialized','duplicate','omitted'])test('rejects '+mode+' field authority before creating output',async t=>{
  const f=await setup(t),records=f.args.fieldRecords;
  const fieldRecords=mode==='serialized'?structuredClone(records):mode==='duplicate'?[...records,records[0]]:records.slice(1);
  await assert.rejects(buildGeorgiaFieldGeneration({...f.args,fieldRecords}),/record_authority|record_census/);
  await assert.rejects(fs.stat(f.args.outputDirectory),{code:'ENOENT'});
});

test('genuine capabilities from a different saved observation cannot enrich the accepted parent',async t=>{
  const f=await setup(t),other=await capturedSource({shift:60000}),fieldRecords=await other.records();
  await assert.rejects(buildGeorgiaFieldGeneration({...f.args,fieldRecords}),/record_identity|record_provenance/);
  await assert.rejects(fs.stat(f.args.outputDirectory),{code:'ENOENT'});
});

test('changed sealed parent bytes during field replay stop before output and never issue a result proof',async t=>{
  const f=await setup(t),fieldRecords=async function*(){
    yield* f.args.fieldRecords;const filename=path.join(f.args.parentDirectory,'SOURCE.json');await fs.chmod(filename,0o600);await fs.appendFile(filename,' ');
  };
  await assert.rejects(buildGeorgiaFieldGeneration({...f.args,fieldRecords:fieldRecords()}),/parent_file_changed/);
  await assert.rejects(fs.stat(f.args.outputDirectory),{code:'ENOENT'});
});

test('parent receipt cannot be edited and existing output paths cannot be reused',async t=>{
  const f=await setup(t),receipt=structuredClone(f.args.parentReceipt);receipt.binding.runtimeSha='f'.repeat(40);
  await assert.rejects(buildGeorgiaFieldGeneration({...f.args,parentReceipt:receipt}),/parent_receipt/);
  await fs.mkdir(f.args.outputDirectory);await fs.writeFile(path.join(f.args.outputDirectory,'sentinel'),'untouched');
  await assert.rejects(buildGeorgiaFieldGeneration(f.args),{code:'EEXIST'});
  assert.equal(await fs.readFile(path.join(f.args.outputDirectory,'sentinel'),'utf8'),'untouched');
});

test('revoked authority and failed completion callback leave no activatable manifest',async t=>{
  const f=await setup(t);
  await assert.rejects(buildGeorgiaFieldGeneration({...f.args,assertAuthority:async()=>false}),/authority/);
  await assert.rejects(fs.stat(f.args.outputDirectory),{code:'ENOENT'});
  await assert.rejects(buildGeorgiaFieldGeneration({...f.args,onProgress:async()=>{throw Error('synthetic_completion_failure');}}),/synthetic_completion_failure/);
  await assert.rejects(fs.stat(path.join(f.args.outputDirectory,'GENERATION.json')),{code:'ENOENT'});
});

test('a hash-identical parent symlink is rejected instead of following a mutable external file',async t=>{
  const f=await setup(t),filename=path.join(f.args.parentDirectory,'SOURCE.json'),outside=path.join(f.root,'source-copy.json');
  await fs.copyFile(filename,outside);await fs.unlink(filename);await fs.symlink(outside,filename);
  await assert.rejects(buildGeorgiaFieldGeneration(f.args),/file_type/);
  await assert.rejects(fs.stat(f.args.outputDirectory),{code:'ENOENT'});
});

test('derivative cannot reuse the accepted generation ID or advance source/pricing timestamps',async t=>{
  const f=await setup(t);
  await assert.rejects(buildGeorgiaFieldGeneration({...f.args,generationId:f.parent.manifest.generationId}),/directory_scope/);
  for(const field of ['sourceObservedAt','pricingAsOf']){
    const expectedParentReference={...f.args.expectedParentReference,[field]:later};
    await assert.rejects(buildGeorgiaFieldGeneration({...f.args,expectedParentReference}),/parent_manifest/);
  }
  await assert.rejects(fs.stat(f.args.outputDirectory),{code:'ENOENT'});
});

test('actual derivative producer output passes the Python host manifest and inherited presentation hash checks unchanged',async t=>{
  const f=await setup(t,{presentation:true}),result=await buildGeorgiaFieldGeneration(f.args);
  const code=[
    'import importlib.util,json,pathlib,sys',
    'spec=importlib.util.spec_from_file_location("field_test_release_host",sys.argv[2])',
    'host=importlib.util.module_from_spec(spec);sys.modules[spec.name]=host;spec.loader.exec_module(host)',
    'raw=pathlib.Path(sys.argv[1]).read_bytes();manifest=json.loads(raw)',
    'assert host.sha(raw)==sys.argv[3]',
    'target={"generationId":manifest["generationId"],"manifestSha256":host.sha(raw)}',
    'assert host.checked_georgia_manifest(manifest,target)==manifest',
    'presentation_sha=host.sha(host.json_bytes(manifest["presentationEnrichment"]))',
    'assert presentation_sha==manifest["fieldEnrichment"]["inheritedPresentation"]["enrichmentSha256"]',
    'field=manifest["fieldEnrichment"]',
    'field.update(policy="georgia_conflicts_seller_only_v2",monetaryFieldsPreserved=False,cityLedgersPreserved=False)',
    'assert host.checked_georgia_field_enrichment(manifest,target)==field',
    'for key in ("cityLedgersPreserved","monetaryFieldsPreserved","galleriesPreserved","pricingInputsPreserved"):',
    ' field[key]=not field[key]',
    ' try:host.checked_georgia_field_enrichment(manifest,target)',
    ' except Exception:pass',
    ' else:raise AssertionError(key)',
    ' field[key]=not field[key]',
    'print(json.dumps({"checked":True,"presentationSha256":presentation_sha}))',
  ].join('\n');
  const resultPython=await execute('python',['-B','-c',code,result.manifestPath,path.join(repoRoot,'scripts/catalog-next/release-host.py'),result.manifestSha256],
    {maxBuffer:2*1024*1024});
  const checked=JSON.parse(resultPython.stdout);assert.equal(checked.checked,true);
  assert.equal(checked.presentationSha256,digest(f.parent.manifest.presentationEnrichment));
  assert.equal(hash(await fs.readFile(result.manifestPath)),result.manifestSha256);
});

test('conflict isolation keeps listings, gallery, seller amount and unrelated quotes while removing every conflicting city quote',async t=>{
  const f=await setup(t),result=await buildGeorgiaFieldGeneration({...f.args,isolateConflicts:true});
  const old=open(f.parent.paths.details),next=open(result.paths.details),query=open(result.paths.query);
  t.after(()=>{old.close();next.close();query.close();});
  assert.equal(result.manifest.rows,f.parent.manifest.rows);
  const row=(db,n)=>db.prepare('SELECT * FROM offers WHERE id=?').get(id(n));
  const before=row(old,'970007'),after=row(next,'970007');
  assert.ok(JSON.parse(before.full_json).savedCalculationPreview);
  for(const key of ['full_json','projection_json']){
    const a=JSON.parse(before[key]),b=JSON.parse(after[key]);
    assert.equal(b.savedCalculationPreview,undefined);
    assert.equal(b.totalRub,null);
    assert.equal(b.catalogPricingMode,'seller');
    assert.equal(b.sourcePrice,a.sourcePrice);
    assert.deepEqual(b.images,a.images);
  }
  const calc=(db,n)=>db.prepare('SELECT * FROM calculations WHERE id=?').get(id(n));
  assert.equal(calc(next,'970007'),undefined);
  assert.ok(calc(old,'970007'));
  assert.equal(query.prepare('SELECT filter_rub FROM cards WHERE id=?').get(id('970007')).filter_rub,null);
  assert.equal(query.prepare('SELECT COUNT(*) n FROM city_prices WHERE id=? AND filter_rub IS NOT NULL').get(id('970007')).n,0);
  assert.ok(result.fieldEvidence.records.some(row=>row.record.id===id('970007')&&row.conflictParameters));
  const unchanged=result.fieldEvidence.records.filter(row=>!row.conflictParameters&&calc(old,row.record.sourceOfferId));
  assert.ok(unchanged.length>0);
  for(const row of unchanged)assert.deepEqual(calc(next,row.record.sourceOfferId),calc(old,row.record.sourceOfferId));
});

test('a quote-only conflict keeps original comparison bytes separate from seller output',async()=>{
 const {sellerOnly,verifyProtectedOffer}=await import('../scripts/catalog-next/georgia-conflict-price.mjs');
 const original={id:'offer',sourcePrice:34500,images:['cover','detail'],totalRub:2000000,savedCalculationPreview:{totalRub:2000000}};
 const bytes=JSON.stringify(original),next=sellerOnly(structuredClone(original));
 verifyProtectedOffer(next,original,true);
 assert.equal(JSON.stringify(original),bytes);
 assert.notEqual(JSON.stringify(next),bytes);
 assert.throws(()=>verifyProtectedOffer({...next,sourcePrice:1},original,true),/protected_offer_changed/);
 assert.throws(()=>verifyProtectedOffer({...next,images:[]},original,true),/protected_offer_changed/);
});

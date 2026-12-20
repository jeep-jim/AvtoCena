import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {collectAutoPapaQueueProviderSource} from '../../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {parserProviderSourceRoot,parserSourceRoot} from '../../scripts/catalog-next/parser-source-storage.mjs';
import {assembleGeorgiaProviderPreservingSource,openGeorgiaProviderPreservingPreparationSource} from '../../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {preservingFixture,preservingMemory} from './georgia-preserving-source-fixture.mjs';
import {autoPapaHtml} from './georgia-saved-source-fixtures.mjs';
import {openVerifiedGeorgiaSavedFields,isVerifiedGeorgiaSavedFieldRecord} from '../../scripts/catalog-next/georgia-saved-fields.mjs';
import {buildGeorgiaGeneration,georgiaSourceDescriptor} from '../../scripts/catalog-next/georgia-generation.mjs';
import {buildGeorgiaPresentationGeneration} from '../../scripts/catalog-next/georgia-presentation-generation.mjs';
import {parseAutoPapaSavedGallery} from '../../scripts/catalog-next/georgia-autopapa-gallery.mjs';
import {createGeorgiaHistoricalFx,historicalGeorgiaFxRequest} from '../../scripts/catalog-next/georgia-presentation-fx.mjs';
import {quoteCityDelivery,DELIVERY_TARIFF_VERSION} from '../../apps/web/lib/catalog/city-delivery.ts';
import {offerWithSavedPreview} from '../../apps/web/lib/catalog/saved-calculation-preview.ts';

const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const AUTO='autopapa_georgia_open',MY='myauto_georgia_list',at='2026-12-06T11:22:14.100Z',later='2026-12-07T09:00:00.000Z';
const runtimeSha='1d5bb7455c162a65bf06e1b20f392122badfad66',cities=['Новокузнецк','Красноярск'];
const fields=['mileageKm','bodyType','transmission','drive'],id=n=>hash(AUTO+':'+n).slice(0,24);
const readonly=storage=>({root:storage.root,read:storage.read,assertPrivateBucket:storage.assertPrivateBucket});
const strip=row=>{const result=structuredClone(row);for(const field of fields)delete result[field];return result;};
const open=filename=>new DatabaseSync(filename,{readOnly:true,allowExtension:false});
async function filePins(directory){return Object.fromEntries(await Promise.all((await fs.readdir(directory)).map(async name=>[
  name,hash(await fs.readFile(path.join(directory,name)))])));}
const specifications=[{id:'970001',mileage:0,body:'sedan'},{id:'970002',mileage:18000,body:'sedan'},
  {id:'970003'},{id:'970004',mileage:60000,body:'sedan'},{id:'970005',mileage:22000,body:'suv'},
  {id:'970006',mileage:15000,body:'sedan',year:2014},{id:'970007',mileage:18000,body:'sedan'}];
function sourceHtml(rows,page,last,{dom=false}={}){
  // This exercises the historical parser's already supported explicit Car
  // facts. Actual newly observed DOM extraction has its own dedicated suite.
  // The test parent deliberately loses metadata in preparation, while the
  // normalized source and saved raw archive remain unmodified.
  const html=autoPapaHtml({page,last,rows:rows.map(row=>({id:row.id,year:row.year??2021,price:10000,extra:'2.5 l petrol 180 hp'})),
    jsonRows:rows.map(row=>({'@type':'Car',url:'https://autopapa.ge/en/usd/toyota/camry/'+row.id,brand:'Toyota',model:'Camry',
      vehicleModelDate:String(row.year??2021),fuelType:'petrol',offers:{price:10000,priceCurrency:'USD'},
      ...(dom||row.mileage===undefined?{}:{mileageFromOdometer:{value:row.mileage,unitCode:'KMT'}}),
      ...(dom||row.body===undefined?{}:{bodyType:row.body,vehicleTransmission:'automatic'})}))});
  if(!dom)return html;
  // Synthetic values in the exact observed context1/context2 technical
  // skeleton enter HTTP bytes BEFORE capture and unchanged parser receipts.
  // No serialized field record, source receipt or positive evidence is edited.
  const displayMiles={0:'0',18000:'11 250',32000:'20 000',60000:'37 500',22000:'13 750',15000:'9 375'};
  let index=0;
  return html.replace(/<article\b[\s\S]*?<\/article>/g,article=>{
    const row=rows[index++];if(row.mileage===undefined)return article;
    const primary=String(row.mileage).replace(/\B(?=(\d{3})+(?!\d))/g,' '),layout='<div><div><h3>'
      +'<a href="/en/usd/toyota/camry/'+row.id+'">Toyota Camry</a><span>'+row.body+'</span></h3></div>'
      +'<ul><li><svg><g><use></use></g></svg>'+primary+' K. km / <i>'+displayMiles[row.mileage]+' Miles</i></li>'
      +'<li><svg><path></path></svg>automatic</li><li>2.5 l</li><li>petrol</li></ul></div>';
    return article.replace('</article>',layout+'</article>');
  });
}
async function capturedSource({shift=0,dom=false,sourceHtmlTransform=value=>value}={}){
  const seed=await preservingFixture(),identity={runId:'103',attempt:'1',revision:'c'.repeat(40)},
    provider=preservingMemory(parserProviderSourceRoot('georgia',identity,AUTO));
  let tick=Date.parse('2026-12-06T06:01:00.000Z')+shift,requests=0;
  const saved=await collectAutoPapaQueueProviderSource({identity,storage:provider,assertAuthority:async()=>true,
    now:()=>new Date(tick++).toISOString(),pause:async()=>{},request:async()=>{
      const page=++requests,rows=page===1?specifications:[{id:'970002',mileage:32000,body:'hatchback'}];
      assert.ok(page<=2);return new Response(sourceHtmlTransform(sourceHtml(rows,page,2,{dom})),{headers:{'content-type':'text/html'}});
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
    const row=structuredClone(raw),priced=row.sourceOfferId!=='970003',base=1000000+index*1000+.4;
    if(row.sourceId===AUTO)for(const field of fields)delete row[field];
    if(row.sourceOfferId==='970004')Object.assign(row,{bodyType:'suv',mileageKm:45000,drive:'fwd'});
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
    offers.push(offerWithSavedPreview(row));cityPrices[row.id]=prices;dispositions.push({id:row.id,sourceOfferId:row.sourceOfferId,admitted:row.year>=2015,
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
export async function setup(t,{presentation=false,dom=false,sourceHtmlTransform}={}){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-field-generation-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const saved=await capturedSource({dom,sourceHtmlTransform}),input=preparationInput(saved.source,saved.items),directory=path.join(root,'base');
  const base={...await buildGeorgiaGeneration({...input,generationId:'gen_georgia_71_1',outputDirectory:directory}),directory};
  await fs.writeFile(path.join(directory,'PRICING_CONTEXT.tar.gz'),Buffer.from('synthetic exact saved pricing-context archive'));
  const parent=presentation?await presentationParent(root,input,base):base;
  const args={...await privateParent(parent,parent.directory,saved.source,presentation?'72':'71'),generationId:'gen_georgia_73_1',
    outputDirectory:path.join(root,'derivative'),fieldRecords:await saved.records()};
  return {root,saved,input,base,parent,args};
}

export {id,cities,runtimeSha};

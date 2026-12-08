import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {setup,runtimeSha} from './georgia-field-runtime-fixture.mjs';
import {buildGeorgiaFieldGeneration} from '../../scripts/catalog-next/georgia-field-generation.mjs';
import {buildGeorgiaPresentationGeneration,buildGeorgiaPartialPresentationGeneration} from '../../scripts/catalog-next/georgia-presentation-generation.mjs';
import {captureGeorgiaPresentationSources,verifiedGeorgiaGalleryRecords,checkedGeorgiaGalleryTarget} from '../../scripts/catalog-next/georgia-presentation-capture.mjs';
import {createPrivateParserGenerationStorage} from '../../scripts/catalog-next/parser-market-private-storage.mjs';
import {savePrivateParserGeneration} from '../../scripts/catalog-next/parser-market-private-generation.mjs';
import {buildGeorgiaGalleryGeneration} from '../../scripts/catalog-next/georgia-gallery-derivative.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value)),AUTO='autopapa_georgia_open';
const owner=runId=>({runId:String(runId),attempt:'1',revision:'e'.repeat(40)}),observedAt='2026-12-08T10:00:00.000Z';
function memory(){const objects=new Map();return {objects,raw:{market:'georgia',assertPrivateBucket:async()=>({verified:true}),
  read:async key=>objects.has(key)?{found:true,data:Buffer.from(objects.get(key))}:{found:false,data:null},
  write:async(key,bytes,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.ok(!objects.has(key));objects.set(key,Buffer.from(bytes));}}};}
const privateStorage=(store,runId)=>createPrivateParserGenerationStorage({market:'georgia',owner:owner(runId),storage:store.raw});
function galleryHtml(row,count=2){const images=Array.from({length:count},(_,i)=>
  'https://autopapa.ge/system/car/photos/001/'+row.sourceOfferId.slice(-3)+'/'+String(i+1).padStart(3,'0')+'/original.jpg');
  return '<html><head><link rel="canonical" href="'+row.operational.sourceUrl+'"></head><body><div data-gallery>'
    +'<span data-gallery-count>1 / '+images.length+'</span><img data-gallery-main src="'+images[0]+'"><div data-gallery-thumbs>'
    +images.map((url,i)=>'<button aria-label="'+(i+1)+'" data-full="'+url+'"><img src="'+url+'"></button>').join('')+'</div></div></body></html>';}
function response(url,body,status=200){const value=new Response(body,{status,headers:{'content-type':url.startsWith('https://autopapa.ge/')?'text/html':'application/xml'}});
  Object.defineProperty(value,'url',{value:url});return value;}
async function archive(built,store,runId){const manifest=built.manifest,directory=path.dirname(built.manifestPath),
  files={...Object.fromEntries(Object.values(manifest.files).map(pin=>[pin.name,path.join(directory,pin.name)])),
    'GENERATION.json':built.manifestPath,'PRICING_CONTEXT.tar.gz':path.join(directory,'PRICING_CONTEXT.tar.gz')};
  const saved=await savePrivateParserGeneration({market:'georgia',storage:privateStorage(store,runId),owner:owner(runId),files,
    binding:{market:'georgia',generationId:manifest.generationId,runtimeSha,sourceDescriptorSha256:manifest.files.source.sha256,
      generationManifestSha256:built.manifestSha256}});
  const reference={generationId:manifest.generationId,manifestSha256:built.manifestSha256,sourceObservedAt:manifest.sourceObservedAt,
    pricingAsOf:manifest.pricingAsOf,runtimeSha,owner:owner(runId),sourceRoot:manifest.source.sourceRoot,
    sourceReceiptSha256:manifest.source.sourceCollectionSha,receiptSha256:saved.receiptSha256};
  return {...saved,reference,paths:files,manifest,directory,previousGeneration:{reference,storage:store.raw}};
}
export async function galleryInstallFixture(t,{partial=false,historicalPartial=false}={}){
  const f=await setup(t,{sourceHtmlTransform:html=>html.replace(/https:\/\/autopapa\.ge\/photos\/(\d+)\.jpg/g,
    (_,number)=>'https://autopapa.ge/system/car/photos/001/'+number.slice(-3)+'/001/medium.jpg')}),store=memory();
  const base=await archive(f.base,store,71),directory=path.join(f.root,'capture');await fs.mkdir(directory);
  const byUrl=new Map(f.input.normalizedSnapshot.items.filter(row=>row.sourceId===AUTO).map(row=>[row.operational.sourceUrl,row]));
  const capture=await captureGeorgiaPresentationSources({offers:historicalPartial?
    f.input.normalizedSnapshot.items.filter(row=>row.sourceOfferId==='970001'):f.input.normalizedSnapshot.items,currentFxBatch:f.input.context.receipt.fxBatch,
    directory,storage:privateStorage(store,72),assertAuthority:async()=>true,now:()=> '2026-12-07T09:00:00.000Z',
    request:async url=>response(url,byUrl.has(url)?galleryHtml(byUrl.get(url),byUrl.get(url).sourceOfferId==='970001'?18:2):
      '<ValCurs Date="04.12.2026"><Valute ID="R01235"><CharCode>USD</CharCode><Nominal>1</Nominal><Value>82,3782</Value></Valute></ValCurs>')});
  const priorRecords=[];for await(const row of verifiedGeorgiaGalleryRecords(capture.gallerySourceFile))priorRecords.push(row);
  const prior=priorRecords[0],expectedGallery={sourceId:AUTO,sourceOfferId:prior.sourceOfferId,offerId:prior.offerId,
    sourceUrl:prior.sourceUrl,observedAt:prior.observedAt,body:prior.body,imageCount:prior.gallery.images.length,gallerySha256:prior.gallery.gallerySha256};
  const presentation=await (historicalPartial?buildGeorgiaPartialPresentationGeneration:buildGeorgiaPresentationGeneration)({parentDirectory:base.directory,parentReceipt:base.receipt,
    expectedParentReference:base.reference,generationId:'gen_georgia_72_1',outputDirectory:path.join(f.root,'presentation-full'),
    galleryRecords:priorRecords,gallerySourceFile:capture.gallerySourceFile,historicalFx:capture.historicalFx,...(historicalPartial?{expectedGallery}:{})});
  const p=await archive(presentation,store,72),field=await buildGeorgiaFieldGeneration({...f.args,parentDirectory:p.directory,
    parentReceipt:p.receipt,expectedParentReference:p.reference}),parent=await archive(field,store,73);
  const db=new DatabaseSync(parent.paths['details.sqlite'],{readOnly:true}),offers=db.prepare('SELECT full_json FROM offers ORDER BY id').all().map(row=>JSON.parse(row.full_json));db.close();
  const targets=offers.filter(row=>row.sourceId===AUTO).map(checkedGeorgiaGalleryTarget),records=[];
  for(const [i,row]of offers.filter(row=>row.sourceId===AUTO).entries()){
    if(partial&&i>3)continue;
    const status=partial&&i===1?404:200,bytes=Buffer.from(partial&&i===2?'<html>incomplete vehicle page</html>':status===200?galleryHtml(row,row.sourceOfferId==='970001'?37:41):'not found');
    records.push({version:1,sourceOfferId:row.sourceOfferId,offerId:row.id,sourceUrl:row.operational.sourceUrl,observedAt,
      responseUrl:row.operational.sourceUrl,httpStatus:status,contentType:'text/html',body:{bytes:bytes.length,sha256:hash(bytes),base64:bytes.toString('base64')}});
  }
  const filename=path.join(f.root,'PHOTO_INPUT.ndjson'),raw=Buffer.from(records.map(row=>JSON.stringify(row)+'\n').join(''));await fs.writeFile(filename,raw);
  const source={filename,name:'GALLERY_SOURCE.ndjson',bytes:raw.length,sha256:hash(raw),durableReadbackVerified:true,parts:[]};
  const receipt={version:1,kind:'georgia-private-gallery-capture-v1',market:'georgia',scope:'saved_autopapa_full_census_photos_only',
    sourceTransport:'pinned_reg_host',owner:owner(74),parent:parent.reference,targetBindingsSha256:digest(targets),priorityOfferIds:[],
    parentRows:offers.length,census:targets.length,nonTargetRows:offers.length-targets.length,completed:!partial,captureComplete:!partial,
    fullCensus:!partial,galleryCoverageComplete:!partial,transportCloseVerified:true,
    sourceRequests:records.length,hostSourceRequests:records.length,hostSessions:1,
    historicalFxRequests:0,officialFxRequests:0,liveCatalogWrites:0,pricingCalculations:0,generationWrites:0,marketStateWrites:0,
    hostCatalogRequests:0,otherMarketWrites:0,encyclopediaWrites:0,deletions:0,published:false,publicationAuthority:false,
    coverage:{attemptedRows:records.length,unattemptedRows:targets.length-records.length,verifiedGalleryRows:partial?2:targets.length},
    files:[{name:'GALLERY_SOURCE.ndjson',bytes:source.bytes,sha256:source.sha256,parts:[]}]};
  const args={parentDirectory:parent.directory,parentReceipt:parent.receipt,expectedParentReference:parent.reference,
    generationId:'gen_georgia_75_1',outputDirectory:path.join(f.root,'photos'),gallerySourceFile:source,
    captureReceipt:receipt,captureReceiptSha256:digest(receipt),assertAuthority:async()=>true};
  const generation=await buildGeorgiaGalleryGeneration(args),candidate=await archive(generation,store,75);
  return {f,store,parent,older:p,offers,records,args,generation,candidate};
}

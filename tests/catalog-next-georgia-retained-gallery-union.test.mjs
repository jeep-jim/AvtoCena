import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {setup,id,runtimeSha} from './helpers/georgia-field-runtime-fixture.mjs';
import {buildGeorgiaGeneration} from '../scripts/catalog-next/georgia-generation.mjs';
import {buildGeorgiaFieldGeneration} from '../scripts/catalog-next/georgia-field-generation.mjs';
import {buildGeorgiaPartialPresentationGeneration} from '../scripts/catalog-next/georgia-presentation-generation.mjs';
import {captureGeorgiaPresentationSources,verifiedGeorgiaGalleryRecords,georgiaSavedGalleryAccessRefusal} from '../scripts/catalog-next/georgia-presentation-capture.mjs';
import {completeGeorgiaPreparedPresentation} from '../scripts/catalog-next/georgia-prepared-presentation.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {savePrivateParserGeneration,restorePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {RETAINED_GALLERY_FILE,retainAcceptedGeorgiaGalleries} from '../scripts/catalog-next/georgia-retained-gallery.mjs';

const AUTO='autopapa_georgia_open',hash=value=>createHash('sha256').update(value).digest('hex');
const digest=value=>hash(JSON.stringify(value));
const owner=runId=>({runId:String(runId),attempt:'1',revision:'e'.repeat(40)});
const observedAt='2026-12-07T09:00:00.000Z',later='2026-12-08T11:30:00.000Z';
const xml='<ValCurs Date="04.12.2026"><Valute ID="R01235"><CharCode>USD</CharCode><Nominal>1</Nominal><Value>82,3782</Value></Valute></ValCurs>';

function memory(){
  const objects=new Map(),events=[];
  return {objects,events,raw:{market:'georgia',assertPrivateBucket:async()=>({verified:true}),
    read:async key=>{events.push({kind:'read',key});return objects.has(key)?{found:true,data:Buffer.from(objects.get(key))}:{found:false,data:null};},
    write:async(key,bytes,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);
      events.push({kind:'write',key});objects.set(key,Buffer.from(bytes));}}};
}
const privateStorage=(store,selectedOwner)=>createPrivateParserGenerationStorage({market:'georgia',owner:selectedOwner,storage:store.raw});
function response(url,body,status=200){
  const value=new Response(body,{status,headers:{'content-type':url.startsWith('https://autopapa.ge/')?'text/html':'application/xml'}});
  Object.defineProperty(value,'url',{value:url});return value;
}
function galleryHtml(row,count=row.sourceOfferId==='970001'?18:2){
  const images=Array.from({length:count},(_,index)=>
    'https://autopapa.ge/system/car/photos/001/'+row.sourceOfferId.slice(-3)+'/'+String(index+1).padStart(3,'0')+'/original.jpg');
  return '<!DOCTYPE html><html><head><link rel="canonical" href="'+row.operational.sourceUrl+'"></head><body><div data-gallery>'
    +'<span data-gallery-count>1 / '+images.length+'</span><img data-gallery-main src="'+images[0]+'"><div data-gallery-thumbs>'
    +images.map((url,index)=>'<button aria-label="'+(index+1)+'" data-full="'+url+'"><img src="'+url+'"></button>').join('')
    +'</div></div></body></html>';
}
function requestFor(input,status,requests){
  const targets=new Map(input.normalizedSnapshot.items.filter(row=>row.sourceId===AUTO).map(row=>[row.operational.sourceUrl,row]));
  return async(url,options)=>{
    assert.equal(options.method,'GET');requests.push(url);
    if(url.startsWith('https://www.cbr.ru/scripts/XML_daily.asp?'))return response(url,xml);
    const row=targets.get(url);assert.ok(row,'only the saved exact source URL can be requested');
    return response(url,status===200?galleryHtml(row):'<html><title>Access denied</title></html>',status);
  };
}
async function archive(built,store,selectedOwner){
  const directory=path.dirname(built.manifestPath),files=built.files?.['GENERATION.json']?built.files:{
    ...Object.fromEntries(Object.values(built.manifest.files).map(pin=>[pin.name,path.join(directory,pin.name)])),
    'GENERATION.json':built.manifestPath,'PRICING_CONTEXT.tar.gz':path.join(directory,'PRICING_CONTEXT.tar.gz')};
  const storage=privateStorage(store,selectedOwner),manifest=built.manifest;
  const saved=await savePrivateParserGeneration({market:'georgia',owner:selectedOwner,storage,files,
    binding:{market:'georgia',generationId:manifest.generationId,runtimeSha,
      sourceDescriptorSha256:manifest.files.source.sha256,generationManifestSha256:built.manifestSha256}});
  const reference={generationId:manifest.generationId,manifestSha256:built.manifestSha256,
    sourceObservedAt:manifest.sourceObservedAt,pricingAsOf:manifest.pricingAsOf,runtimeSha,owner:selectedOwner,
    sourceRoot:manifest.source.sourceRoot,sourceReceiptSha256:manifest.source.sourceCollectionSha,receiptSha256:saved.receiptSha256};
  return {...saved,reference,storage,previousGeneration:{reference,storage:store.raw}};
}
async function currentField(t){
  // Enter canonical photo paths in the synthetic HTTP bytes before the real
  // source collector records them; no successful source receipt is rewritten.
  const f=await setup(t,{sourceHtmlTransform:html=>html.replace(/https:\/\/autopapa\.ge\/photos\/(\d+)\.jpg/g,
    (_,number)=>'https://autopapa.ge/system/car/photos/001/'+number.slice(-3)+'/001/medium.jpg')});
  const store=memory(),base=await archive(f.base,store,owner(71));
  const directory=path.join(f.root,'captured-gallery');await fs.mkdir(directory);
  const requests=[],capture=await captureGeorgiaPresentationSources({offers:f.input.normalizedSnapshot.items.filter(row=>row.sourceOfferId==='970001'),
    currentFxBatch:f.input.context.receipt.fxBatch,directory,storage:privateStorage(store,owner(72)),
    assertAuthority:async()=>true,request:requestFor(f.input,200,requests),now:()=>observedAt});
  const records=[];for await(const value of verifiedGeorgiaGalleryRecords(capture.gallerySourceFile))records.push(value);
  const record=records[0],expectedGallery={sourceId:AUTO,sourceOfferId:record.sourceOfferId,offerId:record.offerId,
    sourceUrl:record.sourceUrl,observedAt:record.observedAt,body:record.body,imageCount:record.gallery.images.length,
    gallerySha256:record.gallery.gallerySha256};
  const presentation=await buildGeorgiaPartialPresentationGeneration({parentDirectory:f.base.directory,parentReceipt:base.receipt,
    expectedParentReference:base.reference,generationId:'gen_georgia_72_1',outputDirectory:path.join(f.root,'presentation'),
    galleryRecords:records,gallerySourceFile:capture.gallerySourceFile,historicalFx:capture.historicalFx,expectedGallery});
  const savedPresentation=await archive(presentation,store,owner(72));
  const field=await buildGeorgiaFieldGeneration({...f.args,parentDirectory:path.dirname(presentation.manifestPath),
    parentReceipt:savedPresentation.receipt,expectedParentReference:savedPresentation.reference});
  const saved=await archive(field,store,owner(73));
  return {f,store,base,presentation,savedPresentation,field,...saved};
}
async function nextPrepared(prior,runId,{delta=123456}={}){
  const directory=path.join(prior.f.root,'next-'+runId);await fs.mkdir(directory);
  const input={...prior.f.input,fxBatch:prior.f.input.context.receipt.fxBatch,preparedBatch:structuredClone(prior.f.input.preparedBatch)};
  for(const row of input.preparedBatch.offers){
    if(typeof row.totalRub==='number')row.totalRub+=delta;
    if(row.savedCalculationPreview)row.savedCalculationPreview.totalRub+=delta;
    if(row.deliveredCalculationPreview)row.deliveredCalculationPreview.totalRub+=delta;
  }
  for(const value of Object.values(input.preparedBatch.calculations)){
    value.calculation.totalRub+=delta;value.calculation.breakdown[0].amountRub+=delta;
  }
  for(const value of Object.values(input.preparedBatch.cityPrices)){
    if(typeof value.baseRub==='number')value.baseRub+=delta;
    for(const city of Object.keys(value.values))if(typeof value.values[city]==='number')value.values[city]+=delta;
    for(const patch of Object.values(value.patches))patch.totalRub+=delta;
  }
  const generationDirectory=path.join(directory,'generation');
  const generation=await buildGeorgiaGeneration({...input,generationId:'gen_georgia_'+runId+'_1',outputDirectory:generationDirectory});
  const pricingContextArchive=path.join(directory,'PRICING_CONTEXT.tar.gz');
  await fs.copyFile(path.join(prior.f.base.directory,'PRICING_CONTEXT.tar.gz'),pricingContextArchive);
  const selectedOwner=owner(runId),storage=privateStorage(prior.store,selectedOwner),requests=[];
  const prepared={...input,generation,paths:{directory,generation:generationDirectory}};
  return {input,generation,selectedOwner,storage,requests,args:{prepared,pricingContextArchive,owner:selectedOwner,storage,
    previousGeneration:prior.previousGeneration,assertAuthority:async()=>true,request:requestFor(input,403,requests),now:()=>later}};
}
function inspect(filename,callback){
  const db=new DatabaseSync(filename,{readOnly:true,allowExtension:false});
  try{return callback(db);}finally{db.close();}
}
function mixedRequest(next,{wrongIdentity=false,untrustedPrice=false}={}){
 const targets=new Map(next.input.normalizedSnapshot.items.filter(row=>row.sourceId===AUTO).map(row=>[row.operational.sourceUrl,row]));
 return async(url,options)=>{
  assert.equal(options.method,'GET');next.requests.push(url);
  if(url.startsWith('https://www.cbr.ru/scripts/XML_daily.asp?'))return response(url,xml);
  const row=targets.get(url);assert.ok(row,'only saved verified target identities are read');
  if(row.sourceOfferId==='970001')return response(url,'<html><title>Access denied</title></html>',403);
  let body=galleryHtml(row,row.sourceOfferId==='970004'?37:2);
  if(wrongIdentity&&row.sourceOfferId==='970004')body=body.replace(row.operational.sourceUrl,row.operational.sourceUrl.replace('/970004','/970099'));
  if(untrustedPrice)body=body.replace('</body>','<div data-price="1" data-power="9999" data-mileage="0">USD 1</div></body>');
  return response(url,body);
 };
}
const fullRows=generation=>inspect(generation.paths.details,db=>db.prepare('SELECT id,full_json FROM offers ORDER BY id').all().map(row=>JSON.parse(row.full_json)));
const imagesFor=(generation,rawId)=>fullRows(generation).find(row=>row.sourceOfferId===rawId).images;
async function evictPredecessors(store,keep){for(const key of [...store.objects.keys()])if(!key.startsWith(keep.storage.root+'/'))store.objects.delete(key);}

// These are all offline HTTP inputs. Real capture, parser, FIELD and presentation
// builders, SQLite, private immutable storage/readback and later refreshes run.
test('a refused batch retains an old FIELD gallery and every new complete gallery, including all 37 photos',async t=>{
 const prior=await currentField(t),next=await nextPrepared(prior,74);
 assert.equal(imagesFor(prior.field,'970001').length,18);
 assert.ok(imagesFor(prior.field,'970004').length<37);
 const before=fullRows(next.generation),cities=inspect(next.generation.paths.details,db=>db.prepare('SELECT * FROM city_ledgers ORDER BY id').all());
 next.args.request=mixedRequest(next,{untrustedPrice:true});
 const result=await completeGeorgiaPreparedPresentation(next.args),proof=result.generation.presentation.retainedGalleries;
 assert.equal(proof.retainedRows,1);assert.equal(proof.currentCaptureRows,3);assert.equal(proof.records.length,4);
 assert.equal(imagesFor(result.generation,'970001').length,18);assert.equal(imagesFor(result.generation,'970004').length,37);
 assert.equal(proof.records.find(row=>row.offerId===id('970001')).observedAt,observedAt);
 const fresh=proof.records.find(row=>row.offerId===id('970004'));
 assert.equal(fresh.mode,'current_capture');assert.equal(fresh.observedAt,later);assert.equal(fresh.origin.generationId,'gen_georgia_74_1');
 assert.equal(proof.sourceRequests,0);assert.equal(proof.historicalFxRequests,0);assert.equal(result.galleryRequests,4);assert.equal(result.historicalFxRequests,1);
 assert.equal(next.requests.length,5,'union uses saved responses and adds no source or FX request');
 assert.equal(result.generation.presentation.gallery.coverage.galleryComplete,false);
 assert.equal(result.generation.presentation.gallery.coverage.unattemptedRows,3);
 assert.equal(result.generation.manifest.rows,prior.field.manifest.rows);
 assert.equal(result.generation.manifest.sourceRows,prior.field.manifest.sourceRows);
 assert.equal(result.generation.manifest.sourceObservedAt,next.generation.manifest.sourceObservedAt);
 assert.equal(result.generation.manifest.pricingAsOf,next.generation.manifest.pricingAsOf);
 assert.equal(result.generation.queryIndex.frozenPricesSha256,next.generation.queryIndex.frozenPricesSha256);
 const after=fullRows(result.generation);assert.deepEqual(after.map(row=>row.id),before.map(row=>row.id));
 for(let i=0;i<before.length;i++)for(const key of ['totalRub','sourcePrice','sourceCurrency','powerHp','mileageKm','bodyType','transmission','drive'])
  assert.deepEqual(after[i][key],before[i][key],'source gallery cannot replace saved '+key);
 assert.deepEqual(inspect(result.generation.paths.details,db=>db.prepare('SELECT * FROM city_ledgers ORDER BY id').all()),cities);
 let saved=await archive(result.generation,prior.store,next.selectedOwner);
 const raw=saved.receipt.files.find(row=>row.name===RETAINED_GALLERY_FILE);
 assert.equal(raw.sha256,proof.file.sha256);assert.ok(raw.parts.every(row=>row.key.startsWith(saved.storage.root+'/')));
 for(const runId of [75,76]){
  await evictPredecessors(prior.store,saved);
  const following=await nextPrepared({...prior,...saved},runId,{delta:runId*1000});
  const replay=await completeGeorgiaPreparedPresentation(following.args);
  assert.equal(imagesFor(replay.generation,'970001').length,18);assert.equal(imagesFor(replay.generation,'970004').length,37);
  const row=replay.generation.presentation.retainedGalleries.records.find(row=>row.offerId===id('970004'));
  assert.equal(row.observedAt,later);assert.equal(row.origin.generationId,'gen_georgia_74_1');
  assert.equal(replay.generation.presentation.retainedGalleries.retainedRows,4);
  assert.equal(replay.generation.presentation.retainedGalleries.currentCaptureRows,0);
  saved=await archive(replay.generation,prior.store,following.selectedOwner);
 }
});

test('a valid current gallery is retained even when the accepted predecessor has no gallery proof',async t=>{
 const prior=await currentField(t),next=await nextPrepared({...prior,previousGeneration:prior.base.previousGeneration},74);
 next.args.request=mixedRequest(next);
 const result=await completeGeorgiaPreparedPresentation(next.args),proof=result.generation.presentation.retainedGalleries;
 assert.equal(proof.retainedRows,0);assert.equal(proof.currentCaptureRows,3);
 assert.equal(imagesFor(result.generation,'970004').length,37);
 assert.equal(result.generation.presentation.gallery.coverage.galleryComplete,false);
});

test('wrong listing identity in a new HTTP200 gallery fails before candidate completion and preserves the old FIELD gallery',async t=>{
 const prior=await currentField(t),next=await nextPrepared(prior,74),before=await fs.readFile(prior.field.manifestPath);
 next.args.request=mixedRequest(next,{wrongIdentity:true});
 await assert.rejects(completeGeorgiaPreparedPresentation(next.args),/georgia_autopapa_gallery_document_identity/);
 assert.deepEqual(await fs.readFile(prior.field.manifestPath),before);
 assert.equal(imagesFor(prior.field,'970001').length,18);
 assert.equal(prior.store.objects.has(next.storage.root+'/complete.json'),false);
 await assert.rejects(fs.stat(path.join(next.args.prepared.paths.directory,'presentation-generation','GENERATION.json')),{code:'ENOENT'});
});

test('forged refusal authority or edited captured bytes cannot add a new gallery',async t=>{
 for(const corruption of ['clone','raw'])await t.test(corruption,async t=>{
  const prior=await currentField(t),next=await nextPrepared(prior,74),directory=path.join(prior.f.root,'union-refusal-source');await fs.mkdir(directory);
  let refusal;
  try{await captureGeorgiaPresentationSources({offers:next.input.normalizedSnapshot.items,currentFxBatch:next.input.context.receipt.fxBatch,
    directory,storage:next.storage,assertAuthority:async()=>true,request:mixedRequest(next),now:()=>later});assert.fail('must refuse');}
  catch(error){refusal=georgiaSavedGalleryAccessRefusal(error);assert.ok(refusal,'genuine captured refusal');}
  if(corruption==='raw'){
   await fs.chmod(refusal.gallerySourceFile.filename,0o600);
   await fs.appendFile(refusal.gallerySourceFile.filename,'{}\n');
  }
  await assert.rejects(retainAcceptedGeorgiaGalleries({previous:prior.previousGeneration,
   refusal:corruption==='clone'?structuredClone(refusal):refusal,owner:next.selectedOwner,snapshot:next.input.normalizedSnapshot,
   directory:path.join(prior.f.root,'union-rejected'),assertAuthority:async()=>true}),
   corruption==='clone'?/georgia_retained_gallery_refusal_authority/:/georgia_retained_gallery_refusal_file/);
  assert.equal(prior.store.objects.has(next.storage.root+'/complete.json'),false);
  assert.equal(imagesFor(prior.field,'970001').length,18);
 });
});

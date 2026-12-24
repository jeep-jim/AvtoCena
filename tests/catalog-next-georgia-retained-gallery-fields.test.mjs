import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {setup,id,runtimeSha} from './helpers/georgia-field-runtime-fixture.mjs';
import {buildGeorgiaGeneration} from '../scripts/catalog-next/georgia-generation.mjs';
import {buildGeorgiaFieldGeneration} from '../scripts/catalog-next/georgia-field-generation.mjs';
import {buildGeorgiaPresentationGeneration} from '../scripts/catalog-next/georgia-presentation-generation.mjs';
import {captureGeorgiaPresentationSources,verifiedGeorgiaGalleryRecords} from '../scripts/catalog-next/georgia-presentation-capture.mjs';
import {completeGeorgiaPreparedPresentation} from '../scripts/catalog-next/georgia-prepared-presentation.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {savePrivateParserGeneration,restorePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {RETAINED_GALLERY_FILE} from '../scripts/catalog-next/georgia-retained-gallery.mjs';
import {calculatedCatalogPrice} from '../apps/web/lib/catalog/calculated-price.ts';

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
async function currentField(t,{mutate,sellerPreview=false,isolateConflicts=false}={}){
  // Enter canonical photo paths in the synthetic HTTP bytes before the real
  // source collector records them; no successful source receipt is rewritten.
  const f=await setup(t,{sourceHtmlTransform:html=>html.replace(/https:\/\/autopapa\.ge\/photos\/(\d+)\.jpg/g,
    (_,number)=>'https://autopapa.ge/system/car/photos/001/'+number.slice(-3)+'/001/medium.jpg')});
  if(sellerPreview){
    // Supply the actual seller-preview pricing shape to a new real generation
    // builder; do not edit a completed FIELD/gallery proof to manufacture it.
    f.input={...f.input,preparedBatch:structuredClone(f.input.preparedBatch)};
    const row=f.input.preparedBatch.offers.find(row=>row.id===id('970001')),preview=row.savedCalculationPreview;
    row.deliveredCalculationPreview={totalRub:preview.totalRub,currencyRate:preview.currencyRate};
    delete row.savedCalculationPreview;row.totalRub=null;
    f.input.preparedBatch.calculations[row.id].path='seller_preview';
    f.input.preparedBatch.dispositions.find(value=>value.id===row.id).reason='seller_preview';
    const directory=path.join(f.root,'seller-base'),previousArchive=path.join(f.base.directory,'PRICING_CONTEXT.tar.gz');
    f.base={...await buildGeorgiaGeneration({...f.input,generationId:'gen_georgia_71_1',outputDirectory:directory}),directory};
    await fs.copyFile(previousArchive,path.join(directory,'PRICING_CONTEXT.tar.gz'));
  }
  const store=memory(),base=await archive(f.base,store,owner(71));
  const directory=path.join(f.root,'captured-gallery');await fs.mkdir(directory);
  const requests=[],capture=await captureGeorgiaPresentationSources({offers:f.input.normalizedSnapshot.items,
    currentFxBatch:f.input.context.receipt.fxBatch,directory,storage:privateStorage(store,owner(72)),
    assertAuthority:async()=>true,request:requestFor(f.input,200,requests),now:()=>observedAt});
  const presentation=await buildGeorgiaPresentationGeneration({parentDirectory:f.base.directory,parentReceipt:base.receipt,
    expectedParentReference:base.reference,generationId:'gen_georgia_72_1',outputDirectory:path.join(f.root,'presentation'),
    galleryRecords:verifiedGeorgiaGalleryRecords(capture.gallerySourceFile),gallerySourceFile:capture.gallerySourceFile,historicalFx:capture.historicalFx});
  const savedPresentation=await archive(presentation,store,owner(72));
  const field=await buildGeorgiaFieldGeneration({...f.args,isolateConflicts,parentDirectory:path.dirname(presentation.manifestPath),
    parentReceipt:savedPresentation.receipt,expectedParentReference:savedPresentation.reference});
  if(mutate){await mutate(field);await rewriteManifest(field);}
  const saved=await archive(field,store,owner(73));
  return {f,store,presentation,savedPresentation,field,...saved};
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
async function rewriteManifest(built){
  const bytes=Buffer.from(JSON.stringify(built.manifest));await fs.chmod(built.manifestPath,0o600);
  await fs.writeFile(built.manifestPath,bytes);await fs.chmod(built.manifestPath,0o400);built.manifestSha256=hash(bytes);
}
async function editJson(built,name,edit){
  const filename=built.files[name],value=JSON.parse(await fs.readFile(filename));edit(value);
  const bytes=Buffer.from(JSON.stringify(value));await fs.chmod(filename,0o600);await fs.writeFile(filename,bytes);await fs.chmod(filename,0o400);
  const key=Object.keys(built.manifest.files).find(key=>built.manifest.files[key].name===name),pin={name,bytes:bytes.length,sha256:hash(bytes)};
  built.manifest.files[key]=pin;
  if(name==='FIELD_ENRICHMENT.json')built.manifest.fieldEnrichment.evidence=pin;
  if(name==='PRESENTATION.json'){
    built.manifest.presentationEnrichment.evidence=pin;built.manifest.fieldEnrichment.inheritedPresentation.evidence=pin;
    built.manifest.fieldEnrichment.inheritedPresentation.enrichmentSha256=digest(built.manifest.presentationEnrichment);
  }
}
async function editDetail(built,edit){
  const filename=built.files['details.sqlite'];await fs.chmod(filename,0o600);
  const db=new DatabaseSync(filename,{allowExtension:false});let fullSha,projectionSha;
  try{
    const saved=db.prepare('SELECT full_json,projection_json FROM offers WHERE id=?').get(id('970001'));
    const full=JSON.parse(saved.full_json),projection=JSON.parse(saved.projection_json);edit(full,projection);
    const fullJson=JSON.stringify(full),projectionJson=JSON.stringify(projection);fullSha=hash(fullJson);projectionSha=hash(projectionJson);
    db.prepare('UPDATE offers SET full_json=?,full_sha256=?,projection_json=?,projection_sha256=? WHERE id=?')
      .run(fullJson,fullSha,projectionJson,projectionSha,id('970001'));
  }finally{db.close();}
  const bytes=await fs.readFile(filename);built.manifest.files.details={name:'details.sqlite',bytes:bytes.length,sha256:hash(bytes)};
  await fs.chmod(filename,0o400);
  await editJson(built,'FIELD_ENRICHMENT.json',value=>{
    const row=value.records.find(row=>row.record.id===id('970001'));row.hashes.full=fullSha;row.hashes.projection=projectionSha;
  });
}

test('a saved FIELD derivative retains its inherited complete galleries, exact raw and fresh prices through two later refreshes',async t=>{
  const prior=await currentField(t),next=await nextPrepared(prior,74),readStart=prior.store.events.length;
  assert.equal(prior.field.manifest.generationId,'gen_georgia_73_1');
  assert.equal(JSON.parse(await fs.readFile(prior.field.files['PRESENTATION.json'])).generationId,'gen_georgia_72_1');
  const sourcePin=prior.savedPresentation.receipt.files.find(row=>row.name==='GALLERY_SOURCE.ndjson');
  const inheritedPin=prior.receipt.files.find(row=>row.name==='GALLERY_SOURCE.ndjson');
  assert.equal(inheritedPin.sha256,sourcePin.sha256);
  assert.notEqual(inheritedPin.parts[0].key,sourcePin.parts[0].key,'FIELD copies raw under its own owner');
  const before=inspect(next.generation.paths.details,db=>({
    rows:db.prepare('SELECT id,full_json FROM offers ORDER BY id').all(),
    cities:db.prepare('SELECT * FROM city_ledgers ORDER BY id').all()}));
  const result=await completeGeorgiaPreparedPresentation(next.args),proof=result.generation.presentation.retainedGalleries;
  assert.equal(proof.retainedRows,7);assert.equal(proof.currentCaptureRows,0);assert.equal(proof.images,30);
  const selected=proof.records.find(row=>row.offerId===id('970001'));
  assert.equal(selected.imageCount,18);assert.equal(selected.observedAt,observedAt);
  assert.equal(selected.origin.reference.generationId,'gen_georgia_73_1');
  inspect(result.generation.paths.details,db=>{
    for(const old of before.rows){const value=JSON.parse(db.prepare('SELECT full_json FROM offers WHERE id=?').get(old.id).full_json);
      assert.equal(value.totalRub,JSON.parse(old.full_json).totalRub,'the new calculation wins over the old FIELD amount');}
    assert.deepEqual(db.prepare('SELECT * FROM city_ledgers ORDER BY id').all(),before.cities);
    assert.equal(JSON.parse(db.prepare('SELECT full_json FROM offers WHERE id=?').get(id('970001')).full_json).images.length,18);
  });
  assert.ok(prior.store.events.slice(readStart).filter(row=>row.kind==='read'&&row.key.includes('/runs/7'))
    .every(row=>row.key.startsWith(prior.storage.root+'/')||row.key.startsWith(next.storage.root+'/')),'no ancestor object reads');
  assert.equal(result.galleryRequests,4);assert.equal(result.historicalFxRequests,1);
  const saved=await archive(result.generation,prior.store,next.selectedOwner);
  const raw=saved.receipt.files.find(row=>row.name===RETAINED_GALLERY_FILE);
  assert.equal(raw.sha256,proof.file.sha256);assert.ok(raw.parts.every(row=>row.key.startsWith(saved.storage.root+'/')));
  const restored=await restorePrivateParserGeneration({market:'georgia',owner:next.selectedOwner,storage:saved.storage,
    expectedReceiptSha256:saved.receiptSha256,outputDirectory:path.join(prior.f.root,'own-raw'),names:[RETAINED_GALLERY_FILE]});
  assert.equal(hash(await fs.readFile(restored.paths[RETAINED_GALLERY_FILE])),proof.file.sha256);
  for(const key of [...prior.store.objects.keys()])if(!key.startsWith(saved.storage.root+'/'))prior.store.objects.delete(key);
  const laterPrepared=await nextPrepared({...prior,...saved},75,{delta:234567});
  const replay=await completeGeorgiaPreparedPresentation(laterPrepared.args);
  assert.equal(replay.generation.presentation.retainedGalleries.records.find(row=>row.offerId===id('970001')).imageCount,18);
  assert.equal(replay.generation.presentation.retainedGalleries.records.find(row=>row.offerId===id('970001')).observedAt,observedAt);
});

test('FIELD inheritance rejects edited metadata and internally rehashed row corruption before producing a new generation',async t=>{
  const cases={
    inherited_generation:field=>{field.manifest.fieldEnrichment.inheritedPresentation.generationId='gen_georgia_71_1';},
    inherited_manifest:field=>{field.manifest.fieldEnrichment.inheritedPresentation.manifestSha256='0'.repeat(64);},
    inherited_enrichment:field=>{field.manifest.fieldEnrichment.inheritedPresentation.enrichmentSha256='0'.repeat(64);},
    inherited_raw_pin:field=>{field.manifest.fieldEnrichment.inheritedPresentation.gallerySource={
      ...field.manifest.fieldEnrichment.inheritedPresentation.gallerySource,sha256:'0'.repeat(64)};},
    omitted_field_authority:field=>{delete field.manifest.fieldEnrichment;},
    parent_manifest:field=>editJson(field,'FIELD_ENRICHMENT.json',value=>{value.parent.manifestSha256='0'.repeat(64);}),
    field_generation:field=>editJson(field,'FIELD_ENRICHMENT.json',value=>{value.generationId='gen_georgia_72_1';}),
    price_invariant:field=>editJson(field,'FIELD_ENRICHMENT.json',value=>{value.invariants.frozenPricesSha256='0'.repeat(64);}),
    gallery_invariant:field=>editJson(field,'FIELD_ENRICHMENT.json',value=>{value.invariants.galleriesPreserved=false;}),
    duplicate_record:field=>editJson(field,'FIELD_ENRICHMENT.json',value=>{value.records[1]=structuredClone(value.records[0]);}),
    partial_detail_drive_schema:field=>editJson(field,'FIELD_ENRICHMENT.json',value=>{delete value.records[1].detailDrive;}),
    partial_detail_power_schema:field=>editJson(field,'FIELD_ENRICHMENT.json',value=>{delete value.records[1].detailPowerHp;}),
    changed_detail_drive:field=>editJson(field,'FIELD_ENRICHMENT.json',value=>{
      value.records[0].detailDrive={value:'rwd'};}),
    changed_detail_power:field=>editJson(field,'FIELD_ENRICHMENT.json',value=>{
      value.records[0].detailPowerHp={value:155};}),
    row_hash:field=>editJson(field,'FIELD_ENRICHMENT.json',value=>{value.records.find(row=>row.record.id===id('970001')).hashes.full='0'.repeat(64);}),
    changed_gallery:field=>editDetail(field,full=>{full.images.pop();}),
    changed_identity:field=>editDetail(field,full=>{full.operational.sourceUrl=full.operational.sourceUrl.replace('/camry/','/hilux/');}),
    changed_price:field=>editDetail(field,(full,projection)=>{full.totalRub+=1;projection.totalRub+=1;}),
    ancestor_archive_prefix:field=>editJson(field,'PRESENTATION.json',value=>{
      value.gallery.archiveParts[0].key=value.gallery.archiveParts[0].key.replace('/runs/72/','/runs/71/');}),
  };
  for(const [name,mutate]of Object.entries(cases))await t.test(name,async t=>{
    const prior=await currentField(t,{mutate}),next=await nextPrepared(prior,74);
    await assert.rejects(completeGeorgiaPreparedPresentation(next.args),/georgia_retained_gallery_(?:field_|gallery_archive)/);
    await assert.rejects(fs.stat(path.join(path.dirname(next.generation.manifestPath),'..','presentation-generation','GENERATION.json')),{code:'ENOENT'});
    assert.equal(prior.store.events.some(row=>row.kind==='write'&&row.key===next.storage.root+'/complete.json'),false);
  });
});

test('missing or changed current FIELD files fail their immutable private readback',async t=>{
  for(const name of ['FIELD_ENRICHMENT.json','details.sqlite','GALLERY_SOURCE.ndjson'])for(const mode of ['missing','changed'])
    await t.test(name+' '+mode,async t=>{
      const prior=await currentField(t),next=await nextPrepared(prior,74),part=prior.receipt.files.find(row=>row.name===name).parts[0].key;
      if(mode==='missing')prior.store.objects.delete(part);else prior.store.objects.set(part,Buffer.from('corrupt saved bytes'));
      await assert.rejects(completeGeorgiaPreparedPresentation(next.args),/parser_generation_|parser_private_|georgia_retained_gallery_/);
      assert.equal(prior.store.events.some(row=>row.kind==='write'&&row.key===next.storage.root+'/complete.json'),false);
    });
});

test('a legitimate seller preview retains its FIELD gallery when full.totalRub is null and its saved delivered quote is positive',async t=>{
  const prior=await currentField(t,{sellerPreview:true});
  const old=inspect(prior.field.paths.details,db=>JSON.parse(db.prepare('SELECT full_json FROM offers WHERE id=?').get(id('970001')).full_json));
  assert.equal(old.totalRub,null);assert.ok(calculatedCatalogPrice(old)>0);assert.equal(old.images.length,18);
  const next=await nextPrepared(prior,74),result=await completeGeorgiaPreparedPresentation(next.args);
  const current=inspect(result.generation.paths.details,db=>JSON.parse(db.prepare('SELECT full_json FROM offers WHERE id=?').get(id('970001')).full_json));
  assert.equal(current.totalRub,null);assert.equal(current.images.length,18);
  assert.equal(calculatedCatalogPrice(current),calculatedCatalogPrice(old)+123456);
});


test('an incomplete HTTP 200 or unavailable detail cannot replace a FIELD gallery with its listing cover',async t=>{
  for(const status of [200,404,410])await t.test(String(status),async t=>{
    const prior=await currentField(t),next=await nextPrepared(prior,74),oldManifest=await fs.readFile(prior.field.manifestPath);
    const ordinary=requestFor(next.input,200,next.requests);
    next.args.request=async(url,options)=>{
      if(!url.endsWith('/970001'))return ordinary(url,options);
      next.requests.push(url);
      return response(url,'<html><title>Temporarily unavailable</title></html>',status);
    };
    await assert.rejects(completeGeorgiaPreparedPresentation(next.args),/georgia_retained_gallery_unverified_gallery_regression/);
    assert.deepEqual(await fs.readFile(prior.field.manifestPath),oldManifest);
    assert.equal(inspect(prior.field.paths.details,db=>JSON.parse(db.prepare('SELECT full_json FROM offers WHERE id=?').get(id('970001')).full_json)).images.length,18);
    assert.equal(prior.store.events.some(row=>row.kind==='write'&&row.key===next.storage.root+'/complete.json'),false);
    await assert.rejects(fs.stat(path.join(next.args.prepared.paths.directory,'presentation-generation','GENERATION.json')),{code:'ENOENT'});
  });
});

test('a complete authoritative replacement can legitimately contain fewer photos and never reads the old archive',async t=>{
  const prior=await currentField(t),next=await nextPrepared(prior,74),start=prior.store.events.length;
  const targets=new Map(next.input.normalizedSnapshot.items.filter(row=>row.sourceId===AUTO).map(row=>[row.operational.sourceUrl,row]));
  next.args.request=async(url,options)=>{
    next.requests.push(url);
    if(url.startsWith('https://www.cbr.ru/scripts/XML_daily.asp?'))return response(url,xml);
    const row=targets.get(url);assert.ok(row);return response(url,galleryHtml(row,1));
  };
  const result=await completeGeorgiaPreparedPresentation(next.args);
  assert.equal(result.generation.presentation.gallery.coverage.galleryComplete,true);
  assert.equal(inspect(result.generation.paths.details,db=>JSON.parse(db.prepare('SELECT full_json FROM offers WHERE id=?').get(id('970001')).full_json)).images.length,1);
  assert.equal(prior.store.events.slice(start).some(row=>row.kind==='read'&&row.key.startsWith(prior.storage.root+'/')),false);
});

test('an incomplete replacement also protects a gallery already carried through an earlier refusal',async t=>{
  const field=await currentField(t),first=await nextPrepared(field,74),completed=await completeGeorgiaPreparedPresentation(first.args);
  const saved=await archive(completed.generation,field.store,first.selectedOwner);
  const prior={...field,...saved},next=await nextPrepared(prior,75),ordinary=requestFor(next.input,200,next.requests);
  next.args.request=async(url,options)=>url.endsWith('/970001')?response(url,'detail unavailable',404):ordinary(url,options);
  await assert.rejects(completeGeorgiaPreparedPresentation(next.args),/georgia_retained_gallery_unverified_gallery_regression/);
  assert.equal(field.store.events.some(row=>row.kind==='write'&&row.key===next.storage.root+'/complete.json'),false);
});

test('confirmed seller-only conflicts preserve inherited photos without carrying prices into a fresh cycle',async t=>{
 const prior=await currentField(t,{isolateConflicts:true});
 assert.equal(prior.field.manifest.fieldEnrichment.policy,'georgia_conflicts_seller_only_v2');
 const next=await nextPrepared(prior,74);
 const result=await completeGeorgiaPreparedPresentation(next.args);
 assert.equal(result.generation.presentation.retainedGalleries.retainedRows,7);
});

test('isolation never authorizes missing evidence or a changed quote guarantee',async t=>{
 for(const edit of [
  value=>{value.invariants.cityLedgersPreserved=true;},
  value=>{delete value.records.find(row=>row.conflictParameters).conflictParameters;},
 ]){
  const prior=await currentField(t,{isolateConflicts:true,mutate:field=>editJson(field,'FIELD_ENRICHMENT.json',edit)});
  const next=await nextPrepared(prior,74);
  await assert.rejects(completeGeorgiaPreparedPresentation(next.args),/georgia_field_install_(evidence_invariants|record_summary)/);
 }
});

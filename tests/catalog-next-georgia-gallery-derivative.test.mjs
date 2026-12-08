import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
import {setup,id,runtimeSha} from './helpers/georgia-field-runtime-fixture.mjs';
import {buildGeorgiaFieldGeneration} from '../scripts/catalog-next/georgia-field-generation.mjs';
import {buildGeorgiaGeneration} from '../scripts/catalog-next/georgia-generation.mjs';
import {completeGeorgiaPreparedPresentation} from '../scripts/catalog-next/georgia-prepared-presentation.mjs';
import {buildGeorgiaPresentationGeneration,buildGeorgiaPartialPresentationGeneration} from '../scripts/catalog-next/georgia-presentation-generation.mjs';
import {captureGeorgiaPresentationSources,verifiedGeorgiaGalleryRecords,checkedGeorgiaGalleryTarget} from '../scripts/catalog-next/georgia-presentation-capture.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {savePrivateParserGeneration,restorePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {buildGeorgiaGalleryGeneration,georgiaGalleryGenerationProof,verifyGeorgiaGalleryInheritance,assertGeorgiaGalleryCandidate,
  GEORGIA_GALLERY_EVIDENCE_FILE,GEORGIA_PHOTO_SOURCE_FILE} from '../scripts/catalog-next/georgia-gallery-derivative.mjs';
import {galleryFixtureCapture,galleryFixtureOrigin} from './helpers/georgia-gallery-capture-lineage-fixture.mjs';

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
async function fixture(t,{partial=false,historicalPartial=false}={}){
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
  return {f,store,parent,offers,records,args};
}
async function continuedCapture(f,{records=f.records,completed=true,galleryCoverageComplete=true,zeroProgress=false}={}){
  const targets=f.offers.filter(row=>row.sourceId===AUTO).map(checkedGeorgiaGalleryTarget),sourceRows=f.offers.length,
    original=galleryFixtureCapture({parent:f.parent.reference,targets,sourceRows,records:records.slice(0,2),owner:owner(81),objects:f.store.objects}),
    interrupted=galleryFixtureCapture({parent:f.parent.reference,targets,sourceRows,records:records.slice(0,4),owner:owner(82),
      originCapture:galleryFixtureOrigin(original),objects:f.store.objects});
  interrupted.receipt.transportCloseVerified=false;interrupted.receipt.transportCloseErrorCode='georgia_gallery_capture_ssh_timeout';interrupted.commitReceipt();
  const inherited=zeroProgress?galleryFixtureCapture({parent:f.parent.reference,targets,sourceRows,records:records.slice(0,4),owner:owner(84),
    originCapture:galleryFixtureOrigin(interrupted),objects:f.store.objects}):interrupted;
  const final=galleryFixtureCapture({parent:f.parent.reference,targets,sourceRows,records,owner:owner(83),
    originCapture:galleryFixtureOrigin(inherited),completed,galleryCoverageComplete,objects:f.store.objects});
  await fs.writeFile(f.args.gallerySourceFile.filename,final.raw);
  f.args.gallerySourceFile={...final.file,filename:f.args.gallerySourceFile.filename,durableReadbackVerified:true};
  f.args.captureReceipt=final.receipt;f.args.captureReceiptSha256=final.capture.manifestSha256;
  return {original,interrupted,final};
}
const open=file=>new DatabaseSync(file,{readOnly:true,allowExtension:false});
const jsonRows=file=>{const db=open(file);try{return db.prepare('SELECT * FROM offers ORDER BY id').all();}finally{db.close();}};
const strip=row=>{const value=structuredClone(row);delete value.images;delete value.cardImageUrl;return value;};

test('photo derivative keeps FIELD/PRESENTATION bytes and every non-image offer, price ledger and filter row',async t=>{
  const f=await fixture(t),parentPins=structuredClone(f.parent.manifest.files),result=await buildGeorgiaGalleryGeneration(f.args);
  assert.equal(georgiaGalleryGenerationProof(result).parent.generationId,f.parent.reference.generationId);
  assert.throws(()=>georgiaGalleryGenerationProof(structuredClone(result)),/result_authority/);
  assert.equal(result.galleryEvidence.coverage.fullCensus,true);assert.equal(result.galleryEvidence.coverage.galleryCoverageComplete,true);
  assert.equal(result.galleryEvidence.coverage.completeRows,7);assert.equal(result.manifest.rows,7);assert.equal(result.manifest.sourceRows,8);
  assert.deepEqual(result.galleryEvidence.gallerySamples,{maximumImages:41,offerId:f.records.filter(row=>row.sourceOfferId!=='970001').map(row=>row.offerId).sort()[0]});
  assert.deepEqual(result.manifest.fieldEnrichment,f.parent.manifest.fieldEnrichment);
  for(const key of Object.keys(parentPins).filter(key=>!['details','query','dispositions','reconciliation'].includes(key))){
    assert.deepEqual(result.manifest.files[key],parentPins[key]);assert.deepEqual(await fs.readFile(result.files[parentPins[key].name]),await fs.readFile(f.parent.paths[parentPins[key].name]));}
  const before=jsonRows(f.parent.paths['details.sqlite']),after=jsonRows(result.files['details.sqlite']);assert.equal(before.length,after.length);
  for(let i=0;i<before.length;i++)for(const key of ['full_json','projection_json']){
    assert.deepEqual(strip(JSON.parse(after[i][key])),strip(JSON.parse(before[i][key])));
    if(JSON.parse(before[i][key]).sourceId!==AUTO)assert.equal(after[i][key],before[i][key]);}
  for(const [name,tables]of [['details.sqlite',['calculations','city_ledgers']],['query.sqlite',['cards','facet_labels','model_terms','city_prices','sqlite_stat1']]]){
    const a=open(f.parent.paths[name]),b=open(result.files[name]);try{for(const table of tables)assert.deepEqual(b.prepare('SELECT * FROM '+table).all(),a.prepare('SELECT * FROM '+table).all());}finally{a.close();b.close();}}
  const photo=JSON.parse(after.find(row=>row.id===id('970001')).full_json);assert.equal(photo.images.length,37);
  const saved=await archive(result,f.store,75),restored=await restorePrivateParserGeneration({market:'georgia',storage:privateStorage(f.store,75),owner:owner(75),
    expectedReceiptSha256:saved.receiptSha256,outputDirectory:path.join(f.f.root,'restored'),names:Object.keys(result.files)});
  const verified=await verifyGeorgiaGalleryInheritance({manifest:result.manifest,reference:saved.reference,paths:restored.paths});
  assert.equal(verified.observations.size,7);assert.equal(verified.parentReference.generationId,f.parent.reference.generationId);
  const candidate={...saved,paths:restored.paths};
  assert.equal(await assertGeorgiaGalleryCandidate(candidate,{version:1,kind:'georgia-saved-gallery-install-v1',market:'georgia',
    previous:f.parent.reference,candidate:saved.reference}),candidate);
  const canonicalState=value=>Array.isArray(value)?value.map(canonicalState):value&&typeof value==='object'?
    Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonicalState(value[key])])):value;
  const retry={...candidate,reference:canonicalState(candidate.reference)};
  assert.notEqual(JSON.stringify(retry.reference),JSON.stringify(candidate.reference));
  assert.equal(await assertGeorgiaGalleryCandidate(retry,{version:1,kind:'georgia-saved-gallery-install-v1',market:'georgia',
    previous:canonicalState(f.parent.reference),candidate:canonicalState(saved.reference)}),retry);
});

test('404, unknown 200 and unattempted rows preserve prior photos and honest partial coverage',async t=>{
  const f=await fixture(t,{partial:true}),result=await buildGeorgiaGalleryGeneration(f.args),coverage=result.galleryEvidence.coverage;
  assert.deepEqual({attempted:coverage.attemptedRows,complete:coverage.completeRows,unavailable:coverage.unavailableRows,
    parse:coverage.parseFailureRows,unattempted:coverage.unattemptedRows,full:coverage.fullCensus,all:coverage.galleryCoverageComplete},
    {attempted:4,complete:2,unavailable:1,parse:1,unattempted:3,full:false,all:false});
  const before=new Map(jsonRows(f.parent.paths['details.sqlite']).map(row=>[row.id,row])),after=jsonRows(result.files['details.sqlite']),changed=new Set(result.galleryEvidence.bridges.map(row=>row.id));
  for(const row of after)if(!changed.has(row.id))assert.deepEqual(row,before.get(row.id));
  assert.equal(result.galleryEvidence.publicationAuthority,false);
});

test('unsealed changed input, borrowed parent and revoked authority cannot produce a completed manifest',async t=>{
  const f=await fixture(t);
  await assert.rejects(buildGeorgiaGalleryGeneration({...f.args,captureReceiptSha256:'f'.repeat(64)}),/capture_binding/);
  await assert.rejects(fs.access(path.join(f.args.outputDirectory,'GENERATION.json')));
  const output=path.join(f.f.root,'revoked');await assert.rejects(buildGeorgiaGalleryGeneration({...f.args,outputDirectory:output,assertAuthority:async()=>false}),/authority/);
  await assert.rejects(fs.access(path.join(output,'GENERATION.json')));
  await assert.rejects(buildGeorgiaGalleryGeneration({...f.args,outputDirectory:path.join(f.f.root,'wrong'),
    expectedParentReference:{...f.parent.reference,manifestSha256:'f'.repeat(64)}}),/field_parent/);
  const existing=path.join(f.f.root,'existing');await fs.mkdir(existing);
  const previous=Buffer.from('{"ownedBy":"an earlier preparation"}');await fs.writeFile(path.join(existing,'GENERATION.json'),previous);
  await assert.rejects(buildGeorgiaGalleryGeneration({...f.args,outputDirectory:existing}),/EEXIST/);
  assert.deepEqual(await fs.readFile(path.join(existing,'GENERATION.json')),previous);
});

test('the next ordinary refresh authenticates and carries galleries after every predecessor archive is removed',async t=>{
  const f=await fixture(t,{historicalPartial:true});await continuedCapture(f,{zeroProgress:true});
  const result=await buildGeorgiaGalleryGeneration(f.args),saved=await archive(result,f.store,75);
  assert.equal(f.parent.manifest.presentationEnrichment.scope,'partial_saved_gallery');
  assert.equal(f.parent.manifest.presentationEnrichment.gallery.completeRows,1);
  // Only the newly accepted generation remains readable. Its evidence carries
  // the original FIELD proof, old observations and new photo raw bytes itself.
  for(const key of f.store.objects.keys())if(!key.startsWith('catalog/market-rebuild/v1/georgia/runs/75/1/'))f.store.objects.delete(key);
  const directory=path.join(f.f.root,'next-refresh');await fs.mkdir(directory);
  const input={...f.f.input,fxBatch:f.f.input.context.receipt.fxBatch,preparedBatch:structuredClone(f.f.input.preparedBatch)},delta=123456;
  for(const row of input.preparedBatch.offers){if(typeof row.totalRub==='number')row.totalRub+=delta;
    if(row.savedCalculationPreview)row.savedCalculationPreview.totalRub+=delta;}
  for(const value of Object.values(input.preparedBatch.calculations)){value.calculation.totalRub+=delta;value.calculation.breakdown[0].amountRub+=delta;}
  for(const value of Object.values(input.preparedBatch.cityPrices)){
    if(typeof value.baseRub==='number')value.baseRub+=delta;
    for(const city of Object.keys(value.values))if(typeof value.values[city]==='number')value.values[city]+=delta;
    for(const patch of Object.values(value.patches))patch.totalRub+=delta;
  }
  const generationDirectory=path.join(directory,'generation'),generation=await buildGeorgiaGeneration({...input,
    generationId:'gen_georgia_76_1',outputDirectory:generationDirectory});
  const pricingContextArchive=path.join(directory,'PRICING_CONTEXT.tar.gz');
  await fs.copyFile(f.parent.paths['PRICING_CONTEXT.tar.gz'],pricingContextArchive);
  const refreshed=await completeGeorgiaPreparedPresentation({prepared:{...input,generation,paths:{directory,generation:generationDirectory}},
    pricingContextArchive,owner:owner(76),storage:privateStorage(f.store,76),previousGeneration:saved.previousGeneration,
    assertAuthority:async()=>true,now:()=> '2026-12-09T11:30:00.000Z',request:async url=>response(url,
      url.startsWith('https://autopapa.ge/')?'access denied':
      '<ValCurs Date="04.12.2026"><Valute ID="R01235"><CharCode>USD</CharCode><Nominal>1</Nominal><Value>82,3782</Value></Valute></ValCurs>',
      url.startsWith('https://autopapa.ge/')?403:200)});
  assert.equal(refreshed.presentationStatus,'price_comparison_with_retained_galleries_after_refusal');
  assert.equal(refreshed.generation.manifest.presentationEnrichment.retainedGalleries.retainedRows,7);
  const before=jsonRows(result.files['details.sqlite']),after=jsonRows(refreshed.files['details.sqlite']);
  for(const row of after){const previous=before.find(value=>value.id===row.id),old=JSON.parse(previous.full_json),next=JSON.parse(row.full_json);
    if(old.sourceId===AUTO){assert.deepEqual(next.images,old.images);assert.equal(next.cardImageUrl,old.cardImageUrl);}
    if(typeof old.totalRub==='number')assert.equal(next.totalRub,old.totalRub+delta);
  }
  // The derivative's own old FIELD evidence still remains byte-for-byte as
  // originally accepted; the refresh does not need that former storage owner.
  assert.deepEqual(await fs.readFile(result.files['FIELD_ENRICHMENT.json']),await fs.readFile(f.parent.paths['FIELD_ENRICHMENT.json']));
});

test('self-contained continued capture distinguishes full attempted census from unknown HTTP and inherited transport observations',async t=>{
  const f=await fixture(t),records=structuredClone(f.records);
  records[1].httpStatus=302;records[4].httpStatus=500;
  for(const [index,transportErrorCode]of [[2,'unrecoverable_transport'],[5,'georgia_gallery_capture_host_request_failed']]){
    const {version,sourceOfferId,offerId,sourceUrl,observedAt}=records[index];
    records[index]={version,sourceOfferId,offerId,sourceUrl,observedAt,errorCode:'gallery_transport_failed',transportErrorCode};
  }
  await continuedCapture(f,{records,galleryCoverageComplete:false});const result=await buildGeorgiaGalleryGeneration(f.args),coverage=result.galleryEvidence.coverage;
  assert.deepEqual({full:coverage.fullCensus,galleries:coverage.galleryCoverageComplete,complete:coverage.completeRows,
    attempted:coverage.attemptedRows,httpFailure:coverage.httpFailureRows,transport:coverage.transportFailureRows,unavailable:coverage.unavailableRows},
    {full:true,galleries:false,complete:3,attempted:7,httpFailure:2,transport:2,unavailable:0});
  assert.equal(result.galleryEvidence.captureReceipt.sourceRequests,3);assert.equal(result.galleryEvidence.captureReceipt.currentSourceRequests,3);
  assert.equal(result.galleryEvidence.captureReceipt.inheritedSourceRequests,4);assert.equal(result.galleryEvidence.captureReceipt.totalSourceRequests,7);
  const before=new Map(jsonRows(f.parent.paths['details.sqlite']).map(row=>[row.id,row])),failed=new Set([1,2,4,5].map(index=>records[index].offerId));
  for(const row of jsonRows(result.files['details.sqlite']))if(failed.has(row.id))assert.deepEqual(row,before.get(row.id));
  const saved=await archive(result,f.store,75);
  for(const key of f.store.objects.keys())if(!key.startsWith('catalog/market-rebuild/v1/georgia/runs/75/1/'))f.store.objects.delete(key);
  const verified=await verifyGeorgiaGalleryInheritance({manifest:result.manifest,reference:saved.reference,paths:saved.paths});
  assert.equal(verified.observations.size,7);
  assert.equal(result.galleryEvidence.records[2].observedAt,records[2].observedAt);
  assert.deepEqual(await fs.readFile(result.files['FIELD_ENRICHMENT.json']),await fs.readFile(f.parent.paths['FIELD_ENRICHMENT.json']));
});

test('current suffix unrecoverable failures, denials and challenges cannot become completed continued captures',async t=>{
  const f=await fixture(t);
  for(const [index,kind]of ['unrecoverable','401','403','429','challenge'].entries()){
    const records=structuredClone(f.records),position=5;
    if(kind==='unrecoverable'){
      const {version,sourceOfferId,offerId,sourceUrl,observedAt}=records[position];
      records[position]={version,sourceOfferId,offerId,sourceUrl,observedAt,errorCode:'gallery_transport_failed',transportErrorCode:'unrecoverable_transport'};
    }else if(kind==='challenge')records[position].errorCode='gallery_access_challenge';
    else records[position].httpStatus=Number(kind);
    await continuedCapture(f,{records,galleryCoverageComplete:false});
    await assert.rejects(buildGeorgiaGalleryGeneration({...f.args,outputDirectory:path.join(f.f.root,'bad-complete-'+index)}),/capture_coverage/);
  }
  const receipt={...f.args.captureReceipt,completed:false,captureComplete:false,fullCensus:false};
  const salvaged=await buildGeorgiaGalleryGeneration({...f.args,outputDirectory:path.join(f.f.root,'true-partial'),
    captureReceipt:receipt,captureReceiptSha256:digest(receipt)});
  assert.equal(salvaged.galleryEvidence.coverage.fullCensus,false);assert.equal(salvaged.galleryEvidence.coverage.challengeRows,1);
});

test('continued generation rejects wrong top-level accounting and rehashed ancestor prefix evidence',async t=>{
  const f=await fixture(t);await continuedCapture(f);
  const cases={
    current(receipt){receipt.currentSourceRequests++;},
    inherited(receipt){receipt.inheritedSourceRequests++;},
    total(receipt){receipt.totalSourceRequests++;},
    remaining(receipt){receipt.remainingTargetBindingsSha256='f'.repeat(64);},
    prefix_hash(receipt){
      const origin=receipt.originCapture;origin.prefixRawSha256='f'.repeat(64);origin.receipt.files[0].sha256=origin.prefixRawSha256;
      origin.receiptSha256=digest(origin.receipt);
    },
    ancestor_hash(receipt){
      const latest=receipt.originCapture,oldest=latest.receipt.originCapture;
      oldest.prefixRawSha256='f'.repeat(64);oldest.receipt.files[0].sha256=oldest.prefixRawSha256;
      oldest.receiptSha256=digest(oldest.receipt);latest.receiptSha256=digest(latest.receipt);
    },
    ancestor_current(receipt){receipt.originCapture.receipt.currentSourceRequests++;receipt.originCapture.receiptSha256=digest(receipt.originCapture.receipt);},
  };
  for(const [name,change]of Object.entries(cases))await t.test(name,async()=>{
    const receipt=structuredClone(f.args.captureReceipt);change(receipt);
    const outputDirectory=path.join(f.f.root,'bad-lineage-'+name);
    await assert.rejects(buildGeorgiaGalleryGeneration({...f.args,outputDirectory,captureReceipt:receipt,captureReceiptSha256:digest(receipt)}),
      /georgia_gallery_(?:derivative_capture_prefix|capture_prefix_origin_accounting)/);
    await assert.rejects(fs.access(path.join(outputDirectory,'GENERATION.json')));
  });
});

test('the self-contained verifier detects an unflagged HTTP200 ancestor challenge from raw bytes after origin storage is gone',async t=>{
  const f=await fixture(t),records=structuredClone(f.records),bytes=Buffer.from('<html><title>Just a moment...</title></html>');
  records[1].body={bytes:bytes.length,sha256:hash(bytes),base64:bytes.toString('base64')};
  assert.equal(records[1].errorCode,undefined);
  const raw=Buffer.from(records.map(row=>JSON.stringify(row)+'\n').join(''));
  await fs.writeFile(f.args.gallerySourceFile.filename,raw);
  f.args.gallerySourceFile={...f.args.gallerySourceFile,bytes:raw.length,sha256:hash(raw)};
  f.args.captureReceipt={...f.args.captureReceipt,completed:false,captureComplete:false,fullCensus:false,galleryCoverageComplete:false,
    coverage:{...f.args.captureReceipt.coverage,verifiedGalleryRows:null},
    files:[{name:'GALLERY_SOURCE.ndjson',bytes:raw.length,sha256:hash(raw),parts:[]}]};
  f.args.captureReceiptSha256=digest(f.args.captureReceipt);
  // A source-free preparation can salvage verified galleries from the original
  // refused partial capture. It cannot use that capture to resume source GETs.
  const result=await buildGeorgiaGalleryGeneration(f.args),saved=await archive(result,f.store,75);
  assert.equal(result.galleryEvidence.coverage.challengeRows,1);
  assert.equal(result.galleryEvidence.records[1].accessChallenge,true);
  assert.equal(result.galleryEvidence.records[1].errorCode,null);
  assert.equal(result.galleryEvidence.coverage.fullCensus,false);
  await continuedCapture(f,{records,completed:false,galleryCoverageComplete:false});
  for(const key of f.store.objects.keys())if(!key.startsWith('catalog/market-rebuild/v1/georgia/runs/75/1/'))f.store.objects.delete(key);
  const directory=path.join(f.f.root,'forged-continued-challenge');await fs.cp(f.args.outputDirectory,directory,{recursive:true});
  const manifest=structuredClone(result.manifest),evidence=structuredClone(result.galleryEvidence);
  evidence.captureReceipt=structuredClone(f.args.captureReceipt);evidence.captureReceiptSha256=f.args.captureReceiptSha256;
  assert.equal(evidence.captureReceipt.files[0].sha256,manifest.files.photoGallerySource.sha256);
  assert.equal(evidence.captureReceipt.originCapture.receipt.originCapture.receiptSha256,
    digest(evidence.captureReceipt.originCapture.receipt.originCapture.receipt));
  const evidenceRaw=Buffer.from(JSON.stringify(evidence)),evidencePath=path.join(directory,GEORGIA_GALLERY_EVIDENCE_FILE);
  await fs.chmod(evidencePath,0o600);await fs.writeFile(evidencePath,evidenceRaw);
  manifest.files.galleryEnrichment={name:GEORGIA_GALLERY_EVIDENCE_FILE,bytes:evidenceRaw.length,sha256:hash(evidenceRaw)};
  manifest.galleryEnrichment.evidence=manifest.files.galleryEnrichment;
  await fs.chmod(path.join(directory,'GENERATION.json'),0o600);await fs.writeFile(path.join(directory,'GENERATION.json'),JSON.stringify(manifest));
  const reference={...saved.reference,manifestSha256:digest(manifest)},
    paths=Object.fromEntries(Object.keys(result.files).map(name=>[name,path.join(directory,name)]));
  await assert.rejects(verifyGeorgiaGalleryInheritance({manifest,reference,paths}),/georgia_gallery_derivative_capture_prefix/);
  await assert.rejects(buildGeorgiaGalleryGeneration({...f.args,outputDirectory:path.join(f.f.root,'denied-continued-build')}),
    /georgia_gallery_derivative_capture_prefix/);
});

test('a settled transport failure keeps useful images while complete-census and coverage claims stay false',async t=>{
  const f=await fixture(t),receipt={...f.args.captureReceipt,completed:false,captureComplete:false,fullCensus:false,
    galleryCoverageComplete:false,transportCloseVerified:false,transportCloseErrorCode:'georgia_gallery_capture_ssh_close_failed'};
  const result=await buildGeorgiaGalleryGeneration({...f.args,captureReceipt:receipt,captureReceiptSha256:digest(receipt)});
  assert.equal(result.galleryEvidence.coverage.attemptedRows,7);assert.equal(result.galleryEvidence.coverage.completeRows,7);
  assert.equal(result.galleryEvidence.coverage.fullCensus,false);assert.equal(result.galleryEvidence.coverage.galleryCoverageComplete,false);
  const bad={...receipt,completed:true,captureComplete:true,fullCensus:true,galleryCoverageComplete:true};
  await assert.rejects(buildGeorgiaGalleryGeneration({...f.args,outputDirectory:path.join(f.f.root,'invalid-close'),
    captureReceipt:bad,captureReceiptSha256:digest(bad)}),/capture_coverage/);
  await assert.rejects(fs.access(path.join(f.f.root,'invalid-close','GENERATION.json')));
});

test('typed transport, challenge, refusal and unknown-page failures preserve photos without claiming confirmed unavailability',async t=>{
  const f=await fixture(t),records=structuredClone(f.records);
  const {version,sourceOfferId,offerId,sourceUrl,observedAt}=records[1];
  records[1]={version,sourceOfferId,offerId,sourceUrl,observedAt,errorCode:'gallery_transport_failed'};
  const setBody=(index,status,text,errorCode)=>{
    const bytes=Buffer.from(text);records[index]={...records[index],httpStatus:status,
      body:{bytes:bytes.length,sha256:hash(bytes),base64:bytes.toString('base64')},...(errorCode?{errorCode}:{})};
  };
  setBody(2,200,'<title>Just a moment</title>','gallery_access_challenge');
  setBody(3,403,'Access denied');setBody(4,404,'Not found');setBody(5,200,'<html>Unknown vehicle page</html>');
  const raw=Buffer.from(records.map(row=>JSON.stringify(row)+'\n').join(''));await fs.writeFile(f.args.gallerySourceFile.filename,raw);
  const source={...f.args.gallerySourceFile,bytes:raw.length,sha256:hash(raw)},receipt={...f.args.captureReceipt,
    completed:false,captureComplete:false,fullCensus:false,galleryCoverageComplete:false,
    coverage:{...f.args.captureReceipt.coverage,verifiedGalleryRows:2},files:[{name:'GALLERY_SOURCE.ndjson',bytes:source.bytes,sha256:source.sha256,parts:[]}]};
  const result=await buildGeorgiaGalleryGeneration({...f.args,gallerySourceFile:source,captureReceipt:receipt,captureReceiptSha256:digest(receipt)}),coverage=result.galleryEvidence.coverage;
  assert.deepEqual({complete:coverage.completeRows,unavailable:coverage.unavailableRows,transport:coverage.transportFailureRows,
    challenge:coverage.challengeRows,httpFailure:coverage.httpFailureRows,parse:coverage.parseFailureRows},
    {complete:2,unavailable:1,transport:1,challenge:1,httpFailure:1,parse:1});
  assert.equal(coverage.fullCensus,false);assert.equal(coverage.galleryCoverageComplete,false);
  const before=new Map(jsonRows(f.parent.paths['details.sqlite']).map(row=>[row.id,row])),failed=new Set(records.slice(1,6).map(row=>row.offerId));
  for(const row of jsonRows(result.files['details.sqlite']))if(failed.has(row.id))assert.deepEqual(row,before.get(row.id));
});

test('self-contained FIELD inheritance rejects internally rehashed non-image, price, locator, provenance and photo changes',async t=>{
  const f=await fixture(t);await continuedCapture(f);const result=await buildGeorgiaGalleryGeneration(f.args);
  const cases={
    async non_image({db,evidence}){
      const bridge=evidence.bridges[0],row=db.prepare('SELECT full_json FROM offers WHERE id=?').get(bridge.id),full=JSON.parse(row.full_json);
      full.make='changed after FIELD acceptance';const raw=JSON.stringify(full);
      db.prepare('UPDATE offers SET full_json=?,full_sha256=? WHERE id=?').run(raw,hash(raw),bridge.id);
      bridge.full.currentSha256=hash(raw);bridge.full.nonImageSha256=digest(strip(full));
    },
    async missing_bridge({evidence}){evidence.bridges.shift();},
    async field_hash({directory,manifest}){
      const filename=path.join(directory,'FIELD_ENRICHMENT.json'),field=JSON.parse(await fs.readFile(filename,'utf8'));
      field.records[0].hashes.full='d'.repeat(64);await fs.chmod(filename,0o600);await fs.writeFile(filename,JSON.stringify(field));
      const raw=await fs.readFile(filename);manifest.files.fieldEnrichment={name:'FIELD_ENRICHMENT.json',bytes:raw.length,sha256:hash(raw)};
      manifest.fieldEnrichment.evidence=manifest.files.fieldEnrichment;manifest.galleryEnrichment.fieldEvidence=manifest.files.fieldEnrichment;
      manifest.galleryEnrichment.inheritedFieldSha256=digest(manifest.fieldEnrichment);
    },
    async field_parent({evidence}){evidence.parentManifest.sourceObservedAt='2026-12-07T01:01:01.000Z';},
    async disposition_provenance({directory}){
      const filename=path.join(directory,'DISPOSITIONS.ndjson'),lines=(await fs.readFile(filename,'utf8')).trimEnd().split('\n'),row=JSON.parse(lines[0]);
      row.reason='fabricated_photo_cleanup';lines[0]=JSON.stringify(row);await fs.chmod(filename,0o600);await fs.writeFile(filename,lines.join('\n')+'\n');
    },
    async city_price({query}){query.exec('UPDATE city_prices SET filter_rub=COALESCE(filter_rub,0)+1');},
    async excluded_year_column({db}){db.exec('UPDATE offers SET year=2026 WHERE admitted=0');},
    async excluded_admission({db}){db.exec('UPDATE offers SET admitted=1,canonical_ordinal=9999 WHERE admitted=0');},
    async filter_key({query}){query.exec("UPDATE cards SET make_key='changed_filter'");},
    async locator({query}){
      const row=query.prepare('SELECT * FROM card_payloads LIMIT 1').get(),locator=JSON.parse(row.locator_json);locator.sha256='e'.repeat(64);
      query.prepare('UPDATE card_payloads SET locator_json=? WHERE id=?').run(JSON.stringify(locator),row.id);
    },
    async samples({evidence}){evidence.gallerySamples.maximumImages=9999;},
    async raw_observation({directory}){
      const filename=path.join(directory,GEORGIA_PHOTO_SOURCE_FILE),lines=(await fs.readFile(filename,'utf8')).trimEnd().split('\n'),row=JSON.parse(lines[0]);
      row.observedAt='2026-12-08T12:00:00.000Z';lines[0]=JSON.stringify(row);await fs.chmod(filename,0o600);await fs.writeFile(filename,lines.join('\n')+'\n');
    },
    async ancestor_raw_hash({evidence}){
      const latest=evidence.captureReceipt.originCapture,oldest=latest.receipt.originCapture;
      oldest.prefixRawSha256='f'.repeat(64);oldest.receipt.files[0].sha256=oldest.prefixRawSha256;
      oldest.receiptSha256=digest(oldest.receipt);latest.receiptSha256=digest(latest.receipt);
      evidence.captureReceiptSha256=digest(evidence.captureReceipt);
    },
    async current_accounting({evidence}){evidence.captureReceipt.currentSourceRequests++;evidence.captureReceiptSha256=digest(evidence.captureReceipt);},
  };
  for(const [name,mutate]of Object.entries(cases))await t.test(name,async()=>{
    const directory=path.join(f.f.root,'tamper-'+name);await fs.cp(f.args.outputDirectory,directory,{recursive:true});
    const manifest=structuredClone(result.manifest),evidence=structuredClone(result.galleryEvidence);
    for(const file of ['details.sqlite','query.sqlite'])await fs.chmod(path.join(directory,file),0o600);
    const db=new DatabaseSync(path.join(directory,'details.sqlite')),query=new DatabaseSync(path.join(directory,'query.sqlite'));
    try{await mutate({directory,manifest,evidence,db,query});}finally{db.close();query.close();}
    for(const key of ['details','query','dispositions','photoGallerySource']){
      const name=manifest.files[key].name,raw=await fs.readFile(path.join(directory,name));manifest.files[key]={name,bytes:raw.length,sha256:hash(raw)};
    }
    manifest.queryIndex.file=manifest.files.query;manifest.galleryEnrichment.photoSource=manifest.files.photoGallerySource;
    evidence.photoSource=manifest.files.photoGallerySource;
    const evidenceRaw=Buffer.from(JSON.stringify(evidence));await fs.chmod(path.join(directory,GEORGIA_GALLERY_EVIDENCE_FILE),0o600);
    await fs.writeFile(path.join(directory,GEORGIA_GALLERY_EVIDENCE_FILE),evidenceRaw);
    manifest.files.galleryEnrichment={name:GEORGIA_GALLERY_EVIDENCE_FILE,bytes:evidenceRaw.length,sha256:hash(evidenceRaw)};
    manifest.galleryEnrichment.evidence=manifest.files.galleryEnrichment;
    await fs.chmod(path.join(directory,'GENERATION.json'),0o600);await fs.writeFile(path.join(directory,'GENERATION.json'),JSON.stringify(manifest));
    const reference={...f.parent.reference,generationId:manifest.generationId,manifestSha256:digest(manifest)},
      paths=Object.fromEntries(Object.keys(result.files).map(name=>[name,path.join(directory,name)]));
    await assert.rejects(verifyGeorgiaGalleryInheritance({manifest,reference,paths}),/^Error: georgia_gallery_derivative_/);
  });
});

test('the release host admits the real image-only manifest and rejects unbound evidence, scope and coverage claims',async t=>{
  const f=await fixture(t),result=await buildGeorgiaGalleryGeneration(f.args);
  const python=`import copy,importlib.util,json,sys
spec=importlib.util.spec_from_file_location('gallery_host',sys.argv[1])
host=importlib.util.module_from_spec(spec);sys.modules[spec.name]=host;spec.loader.exec_module(host)
original=json.load(sys.stdin);target={'generationId':original['generationId'],'manifestSha256':host.sha(host.json_bytes(original))}
assert host.checked_georgia_manifest(original,target)==original
def check(change):
    value=copy.deepcopy(original);change(value)
    try:host.checked_georgia_manifest(value,target)
    except Exception as error:
        assert 'georgia_' in str(error),str(error)
        return
    raise AssertionError('unbound gallery manifest accepted')
check(lambda value:value.pop('fieldEnrichment'))
check(lambda value:value['files'].pop('galleryEnrichment'))
check(lambda value:value['files'].pop('photoGallerySource'))
check(lambda value:value.pop('galleryEnrichment'))
check(lambda value:value['galleryEnrichment'].__setitem__('kind','arbitrary-photo-v1'))
check(lambda value:value['galleryEnrichment'].__setitem__('allNonImageFieldsPreserved',False))
check(lambda value:value['galleryEnrichment'].__setitem__('inheritedFieldSha256','f'*64))
check(lambda value:value['galleryEnrichment'].__setitem__('inheritedPresentationSha256','f'*64))
check(lambda value:value['galleryEnrichment']['parent'].__setitem__('sourceObservedAt','2026-12-08T00:00:00.000Z'))
check(lambda value:value['galleryEnrichment']['parent'].__setitem__('sourceReceiptSha256','f'*64))
check(lambda value:value['galleryEnrichment']['parent']['owner'].__setitem__('runId','1'))
check(lambda value:value['galleryEnrichment'].__setitem__('fieldGenerationId',value['generationId']))
check(lambda value:value['galleryEnrichment']['coverage'].__setitem__('completeRows',0))
check(lambda value:value['galleryEnrichment']['coverage'].__setitem__('fullCensus',1))
check(lambda value:value['galleryEnrichment']['coverage'].__setitem__('galleryCoverageComplete',False))
check(lambda value:value['galleryEnrichment']['photoSource'].__setitem__('sha256','f'*64))
print(json.dumps({'accepted':True,'rejected':16}))`;
  const run=spawnSync('python3',['-B','-c',python,path.resolve('scripts/catalog-next/release-host.py')],
    {input:JSON.stringify(result.manifest),encoding:'utf8',maxBuffer:1024*1024});
  assert.equal(run.status,0,run.stderr);assert.deepEqual(JSON.parse(run.stdout),{accepted:true,rejected:16});
});

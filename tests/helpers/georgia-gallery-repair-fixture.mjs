import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {galleryInstallFixture} from './georgia-gallery-install-fixture.mjs';
import {runtimeSha} from './georgia-field-runtime-fixture.mjs';
import {buildGeorgiaGalleryGeneration} from '../../scripts/catalog-next/georgia-gallery-derivative.mjs';
import {parseAutoPapaSavedGallery} from '../../scripts/catalog-next/georgia-autopapa-gallery.mjs';
import {parseAutoPapaSavedGalleryV2} from '../../scripts/catalog-next/georgia-autopapa-gallery-v2-controls.mjs';
import {parserMarketStateModel} from '../../scripts/catalog-next/parser-market-state.mjs';
import {createPrivateParserGenerationStorage} from '../../scripts/catalog-next/parser-market-private-storage.mjs';
import {savePrivateParserGeneration} from '../../scripts/catalog-next/parser-market-private-generation.mjs';

export const hash=value=>createHash('sha256').update(value).digest('hex');
export const digest=value=>hash(JSON.stringify(value));
export const selectionDigest=value=>parserMarketStateModel('georgia').digest(value);
export const fixtureOwner=runId=>({runId:String(runId),attempt:'1',revision:'e'.repeat(40)});
// Synthetic singleton includes the exact empty control shape separately
// verified by the controls profile; it is never counted as a photo or video.
const fullscreen='<button class="gallery__round gallery__full" type="button" aria-label="Fullscreen" data-gallery-full>'
  +'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  +'<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"></path></svg></button>';
function html(row,count,singleton){
  const photos=Array.from({length:count},(_,index)=>'https://autopapa.ge/system/car/photos/001/'+row.sourceOfferId.slice(-3)+'/'+String(index+1).padStart(3,'0')+'/original.jpg');
  return '<html><head><link rel="canonical" href="'+row.sourceUrl+'"><script type="application/ld+json">'
    +JSON.stringify({'@type':'Vehicle',url:row.sourceUrl,image:photos})+'</script></head><body><div data-gallery>'
    +(singleton?'':'<span data-gallery-count>1 / '+(count+1)+'</span>')+'<img data-gallery-main src="'+photos[0]+'">'
    +(singleton?fullscreen:'<div data-gallery-thumbs>'+photos.map((url,index)=>'<button aria-label="'+(index+1)+'" data-full="'+url+'"><img src="'+url+'"></button>').join('')
      +'<button type="button" aria-label="Video" data-video></button></div><iframe src="https://www.youtube.com/embed/AbCdEfGhI12"></iframe>')
    +'</div></body></html>';
}
export async function archiveRepairFixture(built,store,runId){
  const manifest=built.manifest,directory=path.dirname(built.manifestPath),owner=fixtureOwner(runId),
    files={...Object.fromEntries(Object.values(manifest.files).map(pin=>[pin.name,path.join(directory,pin.name)])),
      'GENERATION.json':built.manifestPath,'PRICING_CONTEXT.tar.gz':path.join(directory,'PRICING_CONTEXT.tar.gz')};
  const storage=createPrivateParserGenerationStorage({market:'georgia',owner,storage:store.raw}),saved=await savePrivateParserGeneration({market:'georgia',storage,owner,files,
    binding:{market:'georgia',generationId:manifest.generationId,runtimeSha,sourceDescriptorSha256:manifest.files.source.sha256,generationManifestSha256:built.manifestSha256}});
  const reference={generationId:manifest.generationId,manifestSha256:built.manifestSha256,sourceObservedAt:manifest.sourceObservedAt,
    pricingAsOf:manifest.pricingAsOf,runtimeSha,owner,sourceRoot:manifest.source.sourceRoot,sourceReceiptSha256:manifest.source.sourceCollectionSha,receiptSha256:saved.receiptSha256};
  return {...saved,reference,paths:files,manifest,directory,previousGeneration:{reference,storage:store.raw}};
}

/** Small synthetic eight-offer graph; no production census or native replay is
 * claimed. It contains genuine FIELD, V1 gallery and private receipt proofs. */
export async function galleryRepairFixture(t,{videoPhotos=3,invalidSingleton=false}={}){
  const base=await galleryInstallFixture(t),records=structuredClone(base.records),expectedV2=new Map();
  for(const row of records){
    let markup;
    if(row.sourceOfferId==='970002')markup=html(row,1,true);
    if(row.sourceOfferId==='970003')markup=html(row,videoPhotos,false);
    if(row.sourceOfferId==='970004')markup='<html><title>Unrecognized saved page</title></html>';
    if(markup!==undefined){
      if(['970002','970003'].includes(row.sourceOfferId)){
        const bytes=Buffer.from(markup);expectedV2.set(row.offerId,parseAutoPapaSavedGalleryV2({...row,bytes,expectedBytes:bytes.length,expectedSha256:hash(bytes)}));
      }
      // A diagnostic can pin image facts while a strict parser still refuses
      // an unsupported control. This models the real all-selected gate without
      // claiming these synthetic bytes came from a supplier.
      if(invalidSingleton&&row.sourceOfferId==='970002')markup=markup.replace('</div></body>','<button aria-label="unsupported control"></button></div></body>');
      const bytes=Buffer.from(markup);row.body={bytes:bytes.length,sha256:hash(bytes),base64:bytes.toString('base64')};
    }
  }
  const raw=Buffer.from(records.map(row=>JSON.stringify(row)+'\n').join('')),filename=path.join(base.f.root,'repair-parent-input.ndjson');await fs.writeFile(filename,raw);
  const source={...base.args.gallerySourceFile,filename,bytes:raw.length,sha256:hash(raw)},capture=structuredClone(base.args.captureReceipt);
  capture.galleryCoverageComplete=false;capture.coverage.verifiedGalleryRows=records.length-3;
  capture.files=[{name:'GALLERY_SOURCE.ndjson',bytes:raw.length,sha256:hash(raw),parts:[]}];
  const built=await buildGeorgiaGalleryGeneration({...base.args,generationId:'gen_georgia_76_1',outputDirectory:path.join(base.f.root,'repair-parent'),
    gallerySourceFile:source,captureReceipt:capture,captureReceiptSha256:digest(capture)}),parent=await archiveRepairFixture(built,base.store,76);
  const candidates=[],untouchedUnknowns=[];
  for(const row of records){
    if(!['970002','970003','970004'].includes(row.sourceOfferId))continue;
    const input={...row,bytes:Buffer.from(row.body.base64,'base64'),expectedBytes:row.body.bytes,expectedSha256:row.body.sha256},
      pin={offerId:row.offerId,sourceOfferId:row.sourceOfferId,observedAt:row.observedAt,body:{bytes:row.body.bytes,sha256:row.body.sha256},journalLineSha256:digest(row)};
    if(row.sourceOfferId==='970004'){
      let error;try{parseAutoPapaSavedGallery(input);}catch(value){error=value.message;}
      untouchedUnknowns.push({...pin,httpStatus:row.httpStatus,v1ParserErrorCode:error});
    }else{const value=expectedV2.get(row.offerId);candidates.push({...pin,...Object.fromEntries(
      ['format','photoCount','mediaCount','videoCount','declaredMediaCount','gallerySha256'].map(key=>[key,value[key]]))});}
  }
  const plan={version:1,kind:'georgia-gallery-v2-replay-plan-v1',market:'georgia',generation:parent.reference,
    files:{galleryEvidence:parent.manifest.files.galleryEnrichment,photoSource:parent.manifest.files.photoGallerySource},
    basis:{runId:'84',reportSha256:'d'.repeat(64),sourceSha:'e'.repeat(40),approvedSourceSha:'a'.repeat(40)},
    replay:{legacyRows:records.length,legacyCompleteRows:records.length-3,legacyRejectedRows:3,candidateRows:2,untouchedUnknownRows:1},
    candidates:candidates.sort((a,b)=>a.offerId.localeCompare(b.offerId)),untouchedUnknowns,
    constraints:{sourceRequests:0,officialFxRequests:0,pricingCalculations:0,hostRequests:0,stateReads:0,remoteWrites:0,publicationAuthority:false}};
  return {...base,parent,fieldParent:base.parent,parentGeneration:built,records,selectionPlan:plan,
    args:{parentDirectory:parent.directory,parentReceipt:parent.receipt,expectedParentReference:parent.reference,
      selectionPlan:plan,selectionPlanSha256:selectionDigest(plan),generationId:'gen_georgia_77_1',outputDirectory:path.join(base.f.root,'repair'),assertAuthority:async()=>true}};
}

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {galleryRepairFixture,archiveRepairFixture,fixtureOwner,hash,digest,selectionDigest} from './helpers/georgia-gallery-repair-fixture.mjs';
import {buildGeorgiaGalleryRepairGeneration,GEORGIA_GALLERY_REPAIR_PRIVATE_FILES} from '../scripts/catalog-next/georgia-gallery-repair.mjs';
import {buildGeorgiaGeneration} from '../scripts/catalog-next/georgia-generation.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {completeGeorgiaPreparedPresentation as productionCompletion} from '../scripts/catalog-next/georgia-prepared-presentation.mjs';
import {checkedGeorgiaGalleryV2ReplayPlan,GEORGIA_GALLERY_V2_SELECTION_SHA256} from '../scripts/catalog-next/inspect-georgia-gallery-v2-replay.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),AUTO='autopapa_georgia_open';
const xml='<ValCurs Date="04.12.2026"><Valute ID="R01235"><CharCode>USD</CharCode><Nominal>1</Nominal><Value>82,3782</Value></Valute></ValCurs>';
function response(url,body,status=200){const result=new Response(body,{status,headers:{'content-type':url.startsWith('https://autopapa.ge/')?'text/html':'application/xml'}});
  Object.defineProperty(result,'url',{value:url});return result;}
function fullRows(filename){const db=new DatabaseSync(filename,{readOnly:true});try{return db.prepare('SELECT full_json FROM offers ORDER BY id').all().map(row=>JSON.parse(row.full_json));}finally{db.close();}}

/** Only this isolated test copy substitutes a compiled selection SHA and its
 * corresponding small synthetic plan. Production source and its fixed real
 * 79-row allowlist are left untouched; a separate test checks that boundary. */
async function isolatedCompletion(f){
  const directory=path.join(f.f.root,'synthetic-retention-bundle'),modules=path.join(directory,'scripts/catalog-next');await fs.mkdir(modules,{recursive:true});
  const copied=new Set(['georgia-retained-gallery.mjs','georgia-prepared-presentation.mjs','georgia-presentation-generation.mjs','inspect-georgia-gallery-v2-replay.mjs']);
  for(const entry of await fs.readdir(path.join(root,'scripts/catalog-next'),{withFileTypes:true})){
    const source=path.join(root,'scripts/catalog-next',entry.name),destination=path.join(modules,entry.name);
    if(copied.has(entry.name)){
      let text=await fs.readFile(source,'utf8');
      if(entry.name==='inspect-georgia-gallery-v2-replay.mjs'){
        assert.equal(text.split(GEORGIA_GALLERY_V2_SELECTION_SHA256).length,2);
        text=text.replace(GEORGIA_GALLERY_V2_SELECTION_SHA256,f.args.selectionPlanSha256);
      }
      await fs.writeFile(destination,text);
    }else await fs.symlink(source,destination);
  }
  for(const name of ['apps','packages','node_modules'])await fs.symlink(path.join(root,name),path.join(directory,name));
  await fs.symlink(path.join(root,'scripts/lib'),path.join(directory,'scripts/lib'));
  const plan=path.join(directory,'.github/operations/catalog-next/georgia-gallery-v2-replay-plan.json');await fs.mkdir(path.dirname(plan),{recursive:true});
  await fs.writeFile(plan,JSON.stringify(f.selectionPlan));
  return import(pathToFileURL(path.join(modules,'georgia-prepared-presentation.mjs')).href);
}
async function nextRefresh(f,previous,runId,{delta=123456,request}={}){
  const directory=path.join(f.f.root,'refresh-'+runId);await fs.mkdir(directory);
  const input={...f.f.input,fxBatch:f.f.input.context.receipt.fxBatch,preparedBatch:structuredClone(f.f.input.preparedBatch)};
  for(const row of input.preparedBatch.offers){if(typeof row.totalRub==='number')row.totalRub+=delta;
    for(const name of ['savedCalculationPreview','deliveredCalculationPreview'])if(row[name])row[name].totalRub+=delta;}
  for(const row of Object.values(input.preparedBatch.calculations)){row.calculation.totalRub+=delta;row.calculation.breakdown[0].amountRub+=delta;}
  for(const row of Object.values(input.preparedBatch.cityPrices)){
    if(typeof row.baseRub==='number')row.baseRub+=delta;
    for(const city of Object.keys(row.values))if(typeof row.values[city]==='number')row.values[city]+=delta;
    for(const patch of Object.values(row.patches))patch.totalRub+=delta;
  }
  const generationDirectory=path.join(directory,'generation'),generation=await buildGeorgiaGeneration({...input,generationId:'gen_georgia_'+runId+'_1',outputDirectory:generationDirectory}),
    pricingContextArchive=path.join(directory,'PRICING_CONTEXT.tar.gz');await fs.copyFile(f.current.paths['PRICING_CONTEXT.tar.gz'],pricingContextArchive);
  const owner=fixtureOwner(runId),storage=createPrivateParserGenerationStorage({market:'georgia',owner,storage:f.store.raw}),requests=[];
  return {input,delta,requests,args:{prepared:{...input,generation,paths:{directory,generation:generationDirectory}},pricingContextArchive,owner,storage,
    previousGeneration:previous.previousGeneration,assertAuthority:async()=>true,now:()=> '2026-12-10T11:30:00.000Z',request:async(url,options)=>{
      assert.equal(options.method,'GET');requests.push(url);
      if(url.startsWith('https://www.cbr.ru/'))return response(url,xml);
      assert.ok(input.normalizedSnapshot.items.some(row=>row.sourceId===AUTO&&row.operational.sourceUrl===url));
      return request?request(url):response(url,'<html><title>Access denied</title></html>',403);
    }}};
}
async function fixture(t){
  const f=await galleryRepairFixture(t),result=await buildGeorgiaGalleryRepairGeneration(f.args),current=await archiveRepairFixture(result,f.store,77);
  const completion=await isolatedCompletion(f);return {...f,result,current,completion};
}
function evictExcept(f,runId){for(const key of f.store.objects.keys())if(!key.startsWith('catalog/market-rebuild/v1/georgia/runs/'+runId+'/1/'))f.store.objects.delete(key);}
function matchingPhotos(before,after){
  const old=new Map(before.map(row=>[row.id,row]));for(const row of after)if(row.sourceId===AUTO){assert.deepEqual(row.images,old.get(row.id).images);assert.equal(row.cardImageUrl,old.get(row.id).cardImageUrl);}
}

test('two ordinary refreshes carry V2 and V1 galleries from only their own saved archive after prior owners are removed',async t=>{
  const f=await fixture(t),before=fullRows(f.result.paths['details.sqlite']);evictExcept(f,77);
  await fs.rm(f.parent.directory,{recursive:true,force:true});await fs.rm(f.fieldParent.directory,{recursive:true,force:true});
  const reads=[],read=f.store.raw.read;f.store.raw.read=async key=>{reads.push(key);return read(key);};
  const firstInput=await nextRefresh(f,f.current,78),first=await f.completion.completeGeorgiaPreparedPresentation(firstInput.args);
  assert.equal(first.presentationStatus,'price_comparison_with_retained_galleries_after_refusal');
  matchingPhotos(before,fullRows(first.files['details.sqlite']));
  const retained=first.generation.presentation.retainedGalleries;
  assert.equal(retained.version,1);assert.equal(retained.kind,'georgia-accepted-gallery-retention-v1');assert.equal(retained.records.length,7);
  const v2=retained.records.filter(row=>row.parser!==undefined);assert.equal(v2.length,2);
  for(const row of v2){
    assert.equal(row.observedAt,f.selectionPlan.candidates.find(pin=>pin.offerId===row.offerId).observedAt);
    assert.deepEqual(row.parser.repairReference,f.current.reference);assert.equal(row.parser.selectionPlanSha256,f.args.selectionPlanSha256);
  }
  const wrappers=(await fs.readFile(first.files['RETAINED_GALLERY_SOURCE.ndjson'],'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(wrappers.filter(row=>row.version===2).length,2);assert.equal(wrappers.filter(row=>row.version===1).length,5);
  assert.ok(wrappers.filter(row=>row.version===1).every(row=>!Object.hasOwn(row,'parser')));
  assert.ok(reads.every(key=>key.startsWith('catalog/market-rebuild/v1/georgia/runs/77/1/')||key.startsWith('catalog/market-rebuild/v1/georgia/runs/78/1/')));
  assert.deepEqual([...new Set(reads.filter(key=>key.startsWith('catalog/market-rebuild/v1/georgia/runs/77/1/')&&key.includes('/files/'))
    .map(key=>key.split('/files/')[1].split('/')[0]))].sort(),[...GEORGIA_GALLERY_REPAIR_PRIVATE_FILES].sort());
  const saved=await archiveRepairFixture(first.generation,f.store,78);evictExcept(f,78);reads.length=0;
  await fs.rm(f.current.directory,{recursive:true,force:true});
  f.current=saved;const secondInput=await nextRefresh(f,saved,79,{delta:234567}),second=await f.completion.completeGeorgiaPreparedPresentation(secondInput.args);
  assert.equal(second.presentationStatus,'price_comparison_with_retained_galleries_after_refusal');matchingPhotos(before,fullRows(second.files['details.sqlite']));
  const secondV2=second.generation.presentation.retainedGalleries.records.filter(row=>row.parser);
  assert.equal(secondV2.length,2);assert.deepEqual(secondV2.map(row=>row.parser),v2.map(row=>row.parser));
  assert.ok(reads.every(key=>key.startsWith('catalog/market-rebuild/v1/georgia/runs/78/1/')||key.startsWith('catalog/market-rebuild/v1/georgia/runs/79/1/')));
  const original=new Map(before.map(row=>[row.id,row]));
  for(const row of fullRows(second.files['details.sqlite']))if(typeof original.get(row.id).totalRub==='number')assert.equal(row.totalRub,original.get(row.id).totalRub+234567);
});

test('production fixed selection refuses a synthetic repair parent before minting retained V2 authority',async t=>{
  const f=await fixture(t);assert.throws(()=>checkedGeorgiaGalleryV2ReplayPlan(f.selectionPlan),/selection_plan/);
  const next=await nextRefresh(f,f.current,78);
  await assert.rejects(productionCompletion(next.args),/selection_plan/);
});

function v1Html(url,sourceOfferId,count){const photos=Array.from({length:count},(_,index)=>'https://autopapa.ge/system/car/photos/002/'+sourceOfferId.slice(-3)+'/'+String(index+1).padStart(3,'0')+'/original.jpg');
  return '<html><head><link rel="canonical" href="'+url+'"></head><body><div data-gallery><span data-gallery-count>1 / '+count+'</span><img data-gallery-main src="'+photos[0]+'"><div data-gallery-thumbs>'
    +photos.map((photo,index)=>'<button aria-label="'+(index+1)+'" data-full="'+photo+'"><img src="'+photo+'"></button>').join('')+'</div></div></body></html>';}

test('an authoritative fresh V1 response replaces a former V2 gallery without carrying stale V2 tags',async t=>{
  const f=await fixture(t),next=await nextRefresh(f,f.current,78,{request:url=>url.endsWith('/970003')?
    response(url,v1Html(url,'970003',5)):response(url,'<html><title>Access denied</title></html>',403)}),
    refreshed=await f.completion.completeGeorgiaPreparedPresentation(next.args);
  assert.equal(refreshed.presentationStatus,'price_comparison_with_retained_galleries_after_refusal');
  const evidence=refreshed.generation.presentation.retainedGalleries,selected=evidence.records.find(row=>row.sourceOfferId==='970003');
  assert.equal(selected.mode,'current_capture');assert.equal(selected.parser,undefined);assert.equal(selected.imageCount,5);
  assert.equal(evidence.records.filter(row=>row.parser).length,1);
  assert.equal(fullRows(refreshed.files['details.sqlite']).find(row=>row.sourceOfferId==='970003').images.length,5);
});

async function forgedArchive(f,built,index,change){
  const directory=path.join(f.f.root,'forged-retained-'+index);await fs.cp(path.dirname(built.manifestPath),directory,{recursive:true,errorOnExist:true});
  const manifest=structuredClone(built.manifest),presentation=JSON.parse(await fs.readFile(path.join(directory,'PRESENTATION.json'),'utf8')),
    filename=path.join(directory,'RETAINED_GALLERY_SOURCE.ndjson'),wrappers=(await fs.readFile(filename,'utf8')).trim().split('\n').map(JSON.parse),
    wrapper=wrappers.find(row=>row.version===2),summary=presentation.retainedGalleries.records.find(row=>row.offerId===wrapper.observation.offerId);
  change(wrapper,summary);
  const write=async(name,bytes)=>{const filename=path.join(directory,name);await fs.chmod(filename,0o600);await fs.writeFile(filename,bytes);
    return {name,bytes:Buffer.byteLength(bytes),sha256:hash(bytes)};};
  const retainedPin=await write('RETAINED_GALLERY_SOURCE.ndjson',wrappers.map(row=>JSON.stringify(row)+'\n').join(''));
  presentation.retainedGalleries.file=retainedPin;manifest.files.retainedGallerySource=retainedPin;
  manifest.presentationEnrichment.retainedGalleries.file=retainedPin;
  const presentationPin=await write('PRESENTATION.json',JSON.stringify(presentation));
  manifest.files.presentation=presentationPin;manifest.presentationEnrichment.evidence=presentationPin;
  const manifestPin=await write('GENERATION.json',JSON.stringify(manifest));
  // Rebuild a complete private receipt so negative results exercise the V2
  // raw/provenance checks rather than a stale outer file checksum.
  for(const key of f.store.objects.keys())if(key.startsWith('catalog/market-rebuild/v1/georgia/runs/78/1/'))f.store.objects.delete(key);
  return archiveRepairFixture({manifest,manifestPath:path.join(directory,'GENERATION.json'),manifestSha256:manifestPin.sha256},f.store,78);
}

test('resealed retained wrappers cannot gain V2 authority from tags or edited saved facts',async t=>{
  const f=await fixture(t),firstInput=await nextRefresh(f,f.current,78),first=await f.completion.completeGeorgiaPreparedPresentation(firstInput.args);
  const cases=[
    ['unreviewed wrapper authority fields', (wrapper)=>{wrapper.publicationAuthority=true;},/retained_record/],
    ['foreign selection', (wrapper,summary)=>{wrapper.parser.selectionPlanSha256='f'.repeat(64);summary.parser.selectionPlanSha256='f'.repeat(64);},/v2_parser/],
    ['borrowed photo parent as repair origin', (wrapper,summary)=>{
      wrapper.parser.repairReference=structuredClone(f.parent.reference);summary.parser.repairReference=structuredClone(f.parent.reference);
      wrapper.origin.reference=structuredClone(f.parent.reference);summary.origin.reference=structuredClone(f.parent.reference);
    },/v2_origin/],
    ['serialized media count', (wrapper,summary)=>{summary.mediaCount++;},/v2_gallery_pin/],
    ['edited raw with a recomputed body checksum', (wrapper,summary)=>{
      const body=Buffer.concat([Buffer.from(wrapper.observation.body.base64,'base64'),Buffer.from('\n<!-- edited saved page -->')]);
      wrapper.observation.body={bytes:body.length,sha256:hash(body),base64:body.toString('base64')};summary.body={bytes:body.length,sha256:hash(body)};
    },/v2_selection/],
    ['V1 wrapper around V2-only markup', (wrapper,summary)=>{
      wrapper.version=1;wrapper.kind='georgia-retained-gallery-record-v1';delete wrapper.parser;
      for(const key of ['parser','photoCount','mediaCount','videoCount','declaredMediaCount','countKind','videoBinding'])delete summary[key];
    },/georgia_autopapa_gallery_gallery_(?:slides|count)/],
  ];
  for(const [index,[name,change,pattern]]of cases.entries())await t.test(name,async()=>{
    const saved=await forgedArchive(f,first.generation,index,change),next=await nextRefresh(f,saved,79+index);
    await assert.rejects(f.completion.completeGeorgiaPreparedPresentation(next.args),pattern);
  });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {PINS,PLAN,SELECTED_FILES,MAX_LINE_BYTES,MAX_ELAPSED_MS,checkedGalleryUnknownPlan,verifyGalleryUnknownSources,
  createGalleryUnknownReader,inspectGalleryUnknownRecord,projectGalleryUnknownArchive,galleryUnknownMain}
  from '../scripts/catalog-next/inspect-georgia-gallery-unknown.mjs';
import {restorePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {georgiaGalleryUnknownScopedFacts} from '../scripts/catalog-next/georgia-gallery-unknown-scoped-facts.mjs';

const ROOT=path.resolve(new URL('..',import.meta.url).pathname),hash=value=>createHash('sha256').update(value).digest('hex');
const json=value=>Buffer.from(JSON.stringify(value)),CANARY='PRIVATE_GALLERY_UNKNOWN_CANARY';
const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'offline-access',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:CANARY};
const acl='<AccessControlPolicy><Owner><ID>fixture</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>fixture</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const photo=n=>'https://autopapa.ge/system/car/photos/008/111/'+String(n).padStart(3,'0')+'/original.jpg';
const sourceUrl=id=>'https://autopapa.ge/en/usd/fixture/model/'+id;
function html(id,{boundary=true,canonical=true,count='1 / 2',second=true,original=true,main=1}={}){
  return '<html><head><title>Fixture</title>'+(canonical?'<link rel="canonical" href="'+sourceUrl(id)+'">':'')+'</head><body>'+CANARY+
    (boundary?'<div data-gallery><span data-gallery-count>'+count+'</span><img data-gallery-main src="'+photo(main)+'">'+
    '<div data-gallery-thumbs><button aria-label="1" data-full="'+(original?photo(1):photo(1).replace('original.jpg','original.png'))+'"><img src="'+photo(1).replace('original.jpg','medium.jpg')+'"></button>'+
    (second?'<button aria-label="2" data-full="'+photo(2)+'"><img src="'+photo(2)+'"></button>':'')+'</div></div>':'')+'</body></html>';
}
function record(id='900410',options={}){
  const bytes=Buffer.from(options.html??html(id,options)),row={version:1,sourceOfferId:id,offerId:hash('autopapa_georgia_open:'+id).slice(0,24),
    sourceUrl:sourceUrl(id),observedAt:'2026-12-08T07:00:00.000Z',responseUrl:sourceUrl(id),httpStatus:options.status??200,
    contentType:options.contentType??'text/html',body:{bytes:bytes.length,sha256:hash(bytes),base64:bytes.toString('base64')}};
  const line=JSON.stringify(row),summary={offerId:row.offerId,sourceOfferId:id,sourceUrl:row.sourceUrl,observedAt:row.observedAt,
    httpStatus:row.httpStatus,body:{bytes:bytes.length,sha256:hash(bytes)},errorCode:null,transportErrorCode:null,accessChallenge:false,
    journalLineSha256:hash(line),attemptCount:1,galleryComplete:false,gallerySha256:null,imageCount:null};
  return {row,line,summary};
}
async function fixture({largeLine=false,scopedFailures=false}={}){
  const pins=structuredClone(PINS),first=scopedFailures?{count:'unknown'}:
    largeLine?{html:html('900410',{boundary:false})+'<!--'+CANARY.repeat(4000)+'-->'}:{boundary:false},
    items=[record('900410',first),record('900411',scopedFailures?{second:false}:{canonical:false}),record('900412',{status:302}),record('900413')];
  items[3].summary.galleryComplete=true;items[3].summary.imageCount=2;items[3].summary.gallerySha256=hash('fixture-gallery');
  const raw=Buffer.from(items.map(x=>x.line+'\n').join('')),coverage={eligibleRows:4,attemptedRows:4,completeRows:1,unavailableRows:0,
    transportFailureRows:0,challengeRows:0,httpFailureRows:1,parseFailureRows:2,unattemptedRows:0,changedRows:1,retainedRows:3,images:2,
    fullCensus:true,galleryCoverageComplete:false};pins.rows=4;pins.coverage=coverage;
  pins.photoSource={name:'PHOTO_GALLERY_SOURCE.ndjson',bytes:raw.length,sha256:hash(raw)};
  const evidence={version:1,kind:'georgia-saved-gallery-evidence-v1',market:'georgia',generationId:pins.generationId,
    parent:{generationId:pins.parentGenerationId,manifestSha256:pins.parentManifestSha256},policy:'replace_verified_gallery_preserve_all_other_fields_v1',
    photoSource:pins.photoSource,coverage,records:items.map(x=>x.summary),published:false,publicationAuthority:false};
  const e=json(evidence);pins.evidence={name:'GALLERY_ENRICHMENT.json',bytes:e.length,sha256:hash(e)};
  const manifest={kind:'georgia-local-generation-v1',generationId:pins.generationId,rows:4,sourceRows:4,
    sourceObservedAt:pins.sourceObservedAt,pricingAsOf:pins.pricingAsOf,pricingRuntimeSha:pins.pricingRuntimeSha,
    files:{galleryEnrichment:pins.evidence,photoGallerySource:pins.photoSource},galleryEnrichment:{kind:'georgia-saved-gallery-derivative-v1',
      evidence:pins.evidence,photoSource:pins.photoSource,coverage,parent:evidence.parent,
      allNonImageFieldsPreserved:true,pricingInputsPreserved:true,sourceAndPricingDatesPreserved:true}};
  const m=json(manifest);pins.manifestSha256=hash(m);
  const rawFiles=new Map([['GENERATION.json',m],['GALLERY_ENRICHMENT.json',e],['PHOTO_GALLERY_SOURCE.ndjson',raw]]);
  for(const name of ['DISPOSITIONS.ndjson','FIELD_ENRICHMENT.json','FILTER_SEMANTICS.json','FX_RECEIPT.json','GALLERY_SOURCE.ndjson',
    'NORMALIZED.json','PRESENTATION.json','PRICING_CONTEXT.tar.gz','RECONCILIATION.json','RUNTIME_CONTEXT.json','SOURCE.json','details.sqlite','query.sqlite'])rawFiles.set(name,Buffer.from(CANARY+'-unselected-'+name));
  const objects=new Map(),files=[];
  for(const [name,bytes]of rawFiles){const packed=gzipSync(bytes),part={key:pins.root+'/files/'+name+'/0-'+hash(packed),
    bytes:packed.length,sha256:hash(packed),encoding:'gzip',rawBytes:bytes.length,rawSha256:hash(bytes)};
    objects.set(part.key,packed);files.push({name,bytes:bytes.length,sha256:hash(bytes),parts:[part]});}
  const receipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',owner:pins.owner,root:pins.root,
    binding:{market:'georgia',generationId:pins.generationId,runtimeSha:pins.pricingRuntimeSha,
      sourceDescriptorSha256:hash(rawFiles.get('SOURCE.json')),generationManifestSha256:pins.manifestSha256},files,
    totalBytes:files.reduce((n,f)=>n+f.bytes,0),storedBytes:files.flatMap(f=>f.parts).reduce((n,p)=>n+p.bytes,0),published:false,liveCatalogWrites:0,deletions:0};
  pins.totalBytes=receipt.totalBytes;pins.storedBytes=receipt.storedBytes;pins.parts=16;pins.receiptSha256=hash(json(receipt));
  objects.set(pins.root+'/complete.json',json(receipt));
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'unknown-gallery-fixture-')),paths={};
  for(const name of SELECTED_FILES){paths[name]=path.join(directory,name);await fs.writeFile(paths[name],rawFiles.get(name));}
  return {pins,objects,files,items,evidence,manifest,rawFiles,directory,paths,legacyCandidateIds:new Set([items[1].row.offerId])};
}
function fakeFetch(f,{mutate,fail}={}){
  const calls=[];const fetcher=async(url,init)=>{const u=new URL(url),key=u.pathname.startsWith('/avtocena-staging-8120751/migration-staging/full-20261011/')?u.pathname.split('/migration-staging/full-20261011/')[1]:null;
    calls.push({key,query:u.search,method:init.method});if(fail&&key?.includes('/files/'))throw Error(CANARY);
    if(u.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});if(u.searchParams.has('acl'))return new Response(acl,{status:200});
    const bytes=f.objects.get(key);assert.ok(bytes,'unknown object');return new Response(mutate?mutate(key,bytes):bytes,{status:200,headers:{etag:'"fixture-etag"'}});};
  return {fetcher,calls};
}

test('compiled production plan contains exact candidate pins and verified578 ID set; no marker authority',async()=>{
  const plan=JSON.parse(await fs.readFile(path.join(ROOT,PLAN)));assert.equal(checkedGalleryUnknownPlan(plan).legacyCandidateOfferIds.length,578);
  assert.equal(plan.pins.owner.runId,'48010990342');assert.deepEqual(plan.selectedGenerationFiles,SELECTED_FILES);
  for(const change of [p=>p.pins.owner.runId='48010990343',p=>p.legacyCandidateOfferIds.reverse(),p=>p.selectedGenerationFiles.push('details.sqlite'),p=>p.constraints.sourceRequests=1]){
    const p=structuredClone(plan);change(p);assert.throws(()=>checkedGalleryUnknownPlan(p));}
  await verifyGalleryUnknownSources(ROOT);
});
test('saved parser errors are exact and output contains no raw markup, source URLs, body base64 or private canary',()=>{
  for(const [options,reason]of [[{boundary:false},'gallery_boundary'],[{canonical:false},'document_identity'],[{count:'unknown'},'gallery_count'],
    [{second:false},'gallery_slides'],[{contentType:'application/json'},'http']]){
    const r=record('900410',options),value=inspectGalleryUnknownRecord(r.line,r.summary);assert.equal(value.parserErrorCode,'georgia_autopapa_gallery_'+reason);
    assert.equal(value.availabilityEstablished,false);const text=JSON.stringify(value);for(const forbidden of [CANARY,'https://','<html','sourceUrl','base64'])assert.ok(!text.includes(forbidden));}
});
test('HTTP302 stays unfollowed and unknown while a valid saved gallery can be identified without GET',()=>{
  const r=record('900410',{status:302}),out=inspectGalleryUnknownRecord(r.line,r.summary,{legacyCandidateIds:new Set([r.row.offerId])});
  assert.equal(out.classification,'unfollowed_redirect_unknown');assert.equal(out.parserErrorCode,null);assert.equal(out.legacyStrictCandidate,true);
  const valid=record(),value=inspectGalleryUnknownRecord(valid.line,valid.summary);assert.equal(value.parserAccepted,true);assert.equal(value.parsedImages,2);
  assert.equal(value.inventoryRemovalAuthority,false);
});
test('raw line, body and reference mismatches reject before any classification',()=>{
  const r=record('900410',{boundary:false});assert.throws(()=>inspectGalleryUnknownRecord(r.line+' ',r.summary),/journal_line/);
  const summary=structuredClone(r.summary);summary.offerId='1'.repeat(24);assert.throws(()=>inspectGalleryUnknownRecord(r.line,summary),/record_binding/);
  const altered=structuredClone(r.row);altered.body.base64=Buffer.from('changed').toString('base64');const line=JSON.stringify(altered);
  assert.throws(()=>inspectGalleryUnknownRecord(line,{...r.summary,journalLineSha256:hash(line)}),/body_checksum/);
  assert.throws(()=>inspectGalleryUnknownRecord('x'.repeat(MAX_LINE_BYTES+1),r.summary),/journal_line/);
});
test('real existing restorer reads only three immutable files and the projector reconciles exact unknown IDs and legacy intersection',async()=>{
  const f=await fixture();try{
    const {fetcher,calls}=fakeFetch(f),storage=createGalleryUnknownReader({environment,fetcher,pins:f.pins});
    const restored=await restorePrivateParserGeneration({market:'georgia',storage,owner:f.pins.owner,expectedReceiptSha256:f.pins.receiptSha256,
      outputDirectory:path.join(f.directory,'restored'),names:SELECTED_FILES});
    assert.deepEqual(Object.keys(restored.paths).sort(),[...SELECTED_FILES].sort());
    for(const call of calls){assert.equal(call.method,'GET');if(call.key&&call.key!==f.pins.root+'/complete.json')assert.ok(SELECTED_FILES.some(name=>call.key.includes('/files/'+name+'/')));}
    const report=await projectGalleryUnknownArchive({...f,paths:restored.paths});assert.equal(report.unknownRows,3);assert.deepEqual(report.httpStatuses,{'200':2,'302':1});
    assert.equal(report.legacyStrictIntersection.rows,1);assert.deepEqual(report.legacyStrictIntersection.offerIds,[f.items[1].row.offerId]);
    assert.equal(report.reasonCounts.georgia_autopapa_gallery_gallery_boundary,1);assert.equal(report.reasonCounts.georgia_autopapa_gallery_document_identity,1);
    assert.ok(!JSON.stringify(report).includes(CANARY));assert.ok(!JSON.stringify(report).includes('https://'));assert.equal(storage.counts().totalGets,14);
  }finally{await fs.rm(f.directory,{recursive:true,force:true});}
});
test('unselected object and foreign owner fail before transport',async()=>{
  const f=await fixture();try{const {fetcher,calls}=fakeFetch(f),storage=createGalleryUnknownReader({environment,fetcher,pins:f.pins});
    await assert.rejects(()=>storage.getBinary(f.pins.root+'/files/details.sqlite/0-'+hash('unknown')),/unreferenced_key/);assert.equal(calls.length,0);
    const pins=structuredClone(f.pins);pins.owner.runId='999';assert.throws(()=>createGalleryUnknownReader({environment,fetcher,pins}),/owner_scope/);assert.equal(calls.length,0);
  }finally{await fs.rm(f.directory,{recursive:true,force:true});}
});
test('changed sealed receipt or compressed part fails without exposing selected outputs',async()=>{
  for(const area of ['receipt','part']){const f=await fixture();try{
    const {fetcher}=fakeFetch(f,{mutate:(key,bytes)=>(area==='receipt'?key.endsWith('/complete.json'):key.includes('/files/'))?Buffer.from('changed'):bytes});
    const storage=createGalleryUnknownReader({environment,fetcher,pins:f.pins}),out=path.join(f.directory,'failed');
    await assert.rejects(()=>restorePrivateParserGeneration({market:'georgia',storage,owner:f.pins.owner,expectedReceiptSha256:f.pins.receiptSha256,
      outputDirectory:out,names:SELECTED_FILES}),/object_checksum/);
    await assert.rejects(()=>fs.access(path.join(out,'GENERATION.json')));
  }finally{await fs.rm(f.directory,{recursive:true,force:true});}}
});
test('GET transport failure is not retried against private storage',async()=>{
  const f=await fixture();try{const {fetcher,calls}=fakeFetch(f,{fail:true}),storage=createGalleryUnknownReader({environment,fetcher,pins:f.pins});
    await assert.rejects(()=>restorePrivateParserGeneration({market:'georgia',storage,owner:f.pins.owner,expectedReceiptSha256:f.pins.receiptSha256,
      outputDirectory:path.join(f.directory,'failed'),names:SELECTED_FILES}));
    const attempts=calls.filter(c=>c.key?.includes('/files/'));assert.equal(attempts.length,1);
  }finally{await fs.rm(f.directory,{recursive:true,force:true});}
});
test('streamed NDJSON preserves a line larger than the file stream chunk and its exact SHA',async()=>{
  const f=await fixture({largeLine:true});try{
    assert.ok(Buffer.byteLength(f.items[0].line)>65536);
    const result=await projectGalleryUnknownArchive(f);assert.equal(result.unknownRows,3);
    const row=result.records.find(row=>row.offerId===f.items[0].row.offerId);
    assert.equal(row.journalLineSha256,f.items[0].summary.journalLineSha256);
    assert.equal(row.parserErrorCode,'georgia_autopapa_gallery_gallery_boundary');
    assert.ok(!JSON.stringify(result).includes(CANARY));
  }finally{await fs.rm(f.directory,{recursive:true,force:true});}
});
test('storage redirects, response bounds and elapsed budget fail closed without fallback transport',async()=>{
  for(const mode of ['redirect','oversized','elapsed']){
    let now=0,calls=0;const storage=createGalleryUnknownReader({environment,clock:()=>now,fetcher:async()=>{
      calls++;return mode==='redirect'?new Response('',{status:302,headers:{location:'https://unapproved.invalid/'+CANARY}}):
        new Response('x'.repeat(65537),{status:200});}});
    if(mode==='elapsed')now=MAX_ELAPSED_MS;
    await assert.rejects(()=>storage.assertPrivateBucket());assert.equal(calls,mode==='elapsed'?0:1);
  }
});
test('exact sealed receipt permits at most its two intended reads and no object replay',async()=>{
  const f=await fixture();try{const {fetcher,calls}=fakeFetch(f),storage=createGalleryUnknownReader({environment,fetcher,pins:f.pins});
    await storage.assertPrivateBucket();await storage.getBinary(f.pins.root+'/complete.json');
    const key=f.files.find(row=>row.name==='GENERATION.json').parts[0].key;
    await storage.getBinary(key);const before=calls.length;
    await assert.rejects(()=>storage.getBinary(key),/unreferenced_key/);assert.equal(calls.length,before);
    await storage.getBinary(f.pins.root+'/complete.json');const after=calls.length;
    await assert.rejects(()=>storage.getBinary(f.pins.root+'/complete.json'),/unreferenced_key/);assert.equal(calls.length,after);
  }finally{await fs.rm(f.directory,{recursive:true,force:true});}
});
test('projector rejects changed evidence, malformed raw census and wrong generation reference',async()=>{
  for(const change of ['evidence','raw','identity']){const f=await fixture();try{
    if(change==='evidence')await fs.appendFile(f.paths['GALLERY_ENRICHMENT.json'],' ');
    if(change==='raw')await fs.appendFile(f.paths['PHOTO_GALLERY_SOURCE.ndjson'],'\n');
    if(change==='identity'){f.manifest.generationId='gen_georgia_999_1';const bytes=json(f.manifest);await fs.writeFile(f.paths['GENERATION.json'],bytes);f.pins.manifestSha256=hash(bytes);}
    await assert.rejects(()=>projectGalleryUnknownArchive(f));
  }finally{await fs.rm(f.directory,{recursive:true,force:true});}}
});
test('native entry rejects unverified invocation without opening private storage',async()=>{
  let requests=0;const outputs=[];const status=await galleryUnknownMain({argv:['--inspect'],environment:{},fetcher:async()=>{requests++;throw Error('forbidden');},output:v=>outputs.push(v)});
  assert.equal(status,1);assert.equal(requests,0);assert.equal(outputs[0].completed,false);assert.ok(!JSON.stringify(outputs).includes(CANARY));
});

function scoped(markup){const r=record('900410',{html:markup}),result=inspectGalleryUnknownRecord(r.line,r.summary);
  assert.ok(result.scopedFacts);assert.equal(result.scopedFacts.productionFailureCode,result.parserErrorCode);
  assert.equal(result.parserAccepted,false);assert.equal(result.scopedFacts.publicationAuthority,false);
  for(const forbidden of [CANARY,'https://','autopapa.ge','<html','sourceUrl','base64','008/111/'])assert.ok(!JSON.stringify(result).includes(forbidden));
  return result.scopedFacts;}
test('V2 identifies each exact counter subpredicate while the production parser still rejects it',()=>{
  const normal=html('900410'),cases=[
    [normal.replace(/<span data-gallery-count>[^<]*<\/span>/,''),'counter_element_cardinality',0],
    [normal.replace('</span>','</span><span data-gallery-count>1 / 2</span>'),'counter_element_cardinality',2],
    [normal.replace('</span>',''),'counter_element_unclosed',1],
    [html('900410',{count:'unknown'}),'counter_text_format',1],
    [html('900410',{count:'1 / 99999999999999999999999'}),'declared_count_range',1],
    [html('900410',{count:'3 / 2'}),'current_index_exceeds_declared',1],
  ];
  for(const [markup,predicate,elements]of cases){const facts=scoped(markup);
    assert.equal(facts.productionFailureCode,'georgia_autopapa_gallery_gallery_count');
    assert.equal(facts.firstFailingPredicate,predicate);assert.equal(facts.counter.elements,elements);assert.equal(facts.counter.contractPassed,false);}
});
test('V2 identifies button count, closure, ordinal and photo URL predicates separately',()=>{
  const normal=html('900410'),cases=[
    [html('900410',{second:false}),'button_count_mismatch'],
    [normal.replace('</button>',''),'button_unclosed'],
    [normal.replace('aria-label="2"','aria-label="1"'),'button_ordinal_mismatch'],
    [normal.replace('data-full="'+photo(2)+'"','data-full="https://video.invalid/'+CANARY+'"'),'button_photo_binding'],
  ];
  for(const [markup,predicate]of cases){const facts=scoped(markup);
    assert.equal(facts.productionFailureCode,'georgia_autopapa_gallery_gallery_slides');assert.equal(facts.firstFailingPredicate,predicate);
    assert.equal(facts.counter.contractPassed,true);assert.equal(facts.counter.declaredPhotos,2);assert.equal(facts.main.elements,1);}
  const invalid=scoped(cases[3][0]).thumbs.invalidButtons[0];assert.equal(invalid.dataFullPhotoRejection,'foreign_host');assert.equal(invalid.position,2);
});
test('V2 follows production short-circuit order and reports all failed button predicates without fixing them',()=>{
  const markup=html('900410').replace('data-full="'+photo(1)+'"','data-full="https://video.invalid/'+CANARY+'"').replace('aria-label="2"','aria-label="1"');
  const facts=scoped(markup);assert.equal(facts.firstFailingPredicate,'button_photo_binding');
  assert.deepEqual(facts.failedPredicates,['button_ordinal_mismatch','button_photo_binding']);assert.equal(facts.thumbs.invalidButtonsTotal,2);
  assert.equal(facts.thumbs.photoBindingFailures,1);assert.equal(facts.thumbs.ordinalMismatches,1);
});
test('V2 handles bare attributes before /> and scopes away script, style, comment and sibling galleries',()=>{
  const markup=html('900410',{second:false}).replace('<img data-gallery-main src="'+photo(1)+'">','<img src="'+photo(1)+'" data-gallery-main/>')
    .replace('</body>','<!--<div data-gallery><span data-gallery-count>9 / 9</span></div>-->'+ 
      '<script>const fake="<div data-gallery><img data-gallery-main/></div>";</script>'+ 
      '<style>.fake{content:"<div data-gallery></div>"}</style>'+ 
      '<img data-gallery-main src="'+photo(9)+'"><span data-gallery-count>9 / 9</span></body>');
  const r=record('900410',{html:markup}),out=inspectGalleryUnknownRecord(r.line,r.summary),facts=out.scopedFacts;
  assert.equal(facts.firstFailingPredicate,'button_count_mismatch');assert.equal(facts.gallery.containers,1);
  assert.equal(facts.counter.elements,1);assert.equal(facts.main.elements,1);assert.equal(facts.photos.scopedUniqueFamilies,1);
  assert.ok(out.markup.galleryMainAttributes>=2); // lexical aggregate also counts the explicitly outside image
});
test('V2 exposes scoped photo-family ambiguity without exporting family IDs, raw attributes or URLs',()=>{
  const markup=html('900410').replace('aria-label="2"','aria-label="7"').replace('<img src="'+photo(2)+'">','<img src="'+photo(3)+'">');
  const facts=scoped(markup);assert.equal(facts.photos.scopedUniqueFamilies,3);assert.equal(facts.photos.directUniqueFamilies,2);
  assert.equal(facts.thumbs.relatedFamilyMismatches,1);assert.equal(facts.thumbs.invalidButtons[0].relatedPhotoFamilies,2);
  assert.equal(facts.thumbs.invalidButtons[0].directFamilyMatchesRelated,false);assert.match(facts.photos.orderedButtonFamiliesSha256,/^[a-f0-9]{64}$/);
});
test('V2 diagnostic helper cannot silently disagree with the unchanged production failure stage',()=>{
  for(const [markup,expectedFailure]of [[html('900410',{second:false}),'georgia_autopapa_gallery_gallery_count'],
    [html('900410',{count:'unknown'}),'georgia_autopapa_gallery_gallery_slides'],
    [html('900410'),'georgia_autopapa_gallery_gallery_slides']]){
    assert.throws(()=>georgiaGalleryUnknownScopedFacts({bytes:Buffer.from(markup),sourceUrl:sourceUrl('900410'),sourceOfferId:'900410',expectedFailure}),/stage_mismatch/);}
});
test('V2 aggregate counts reconcile exact scoped failures without changing archive or row census',async()=>{
  const f=await fixture({scopedFailures:true});try{const result=await projectGalleryUnknownArchive(f);
    assert.deepEqual(result.scopedFailureCounts,{counter_text_format:1,button_count_mismatch:1});
    assert.equal(result.unknownRows,3);assert.equal(result.verifiedCompleteRows,1);assert.equal(result.records.filter(row=>row.scopedFacts!==null).length,2);
    assert.equal(result.records.find(row=>row.httpStatus===302).scopedFacts,null);
  }finally{await fs.rm(f.directory,{recursive:true,force:true});}
});

const videoA='https://www.youtube.com/embed/abcDEF123_-',videoB='https://www.youtube.com/embed/otherAB12_-';
function mixedControl({attributes='',label='Video',media='',outside='',structured='own',singleton=false}={}){
  const id='900410',medium=photo(1).replace('original.jpg','medium.jpg');
  const first='<button aria-label="1" data-full="'+medium+'"><img src="'+medium+'"></button>',
    second='<button aria-label="2" data-full="'+photo(2)+'"><img src="'+photo(2)+'"></button>',
    control='<button type="button" aria-label="'+label+'" '+attributes+'><svg></svg></button>';
  let ld=structured==='none'?null:{'@type':'Car',url:sourceUrl(structured==='foreign'?'900411':id),
    offers:{url:sourceUrl(structured==='conflict'?'900411':structured==='foreign'?'900411':id)},image:[photo(1)]};
  if(structured==='ambiguous')ld.image.push(photo(1)+'?changed=1');
  if(structured==='extra')ld.image.push(photo(3));
  return '<html><head><title>Fixture</title><link rel="canonical" href="'+sourceUrl(id)+'">'+
    (ld?'<script type="application/ld+json">'+JSON.stringify(ld)+'</script>':'')+'</head><body>'+CANARY+
    '<div data-gallery><img src="'+medium+'" data-gallery-main/>'+
    (singleton?'':'<span data-gallery-count>1 / 3</span><div data-gallery-thumbs>'+first+second+control+'</div>')+
    media+'</div>'+outside+'</body></html>';
}
test('V3 label or play icon alone never proves that the opaque terminal is a video',()=>{
  for(const options of [{},{label:CANARY},{outside:'<iframe src="'+videoA+'"></iframe>'},{attributes:'data-type="video"'}]){
    const f=scoped(mixedControl(options));assert.equal(f.terminalControl.positiveVideoBinding.confirmed,false);
    assert.equal(f.terminalControl.labelAloneIsProof,false);assert.equal(f.terminalControl.serviceControlProven,false);
    assert.equal(f.terminalControl.publicationAuthority,false);}
});
test('V3 records only explicit bound video endpoints and rejects conflicting or ambiguous associations',()=>{
  const direct=scoped(mixedControl({attributes:'data-video="'+videoA+'"'})).terminalControl;
  assert.equal(direct.positiveVideoBinding.confirmed,true);assert.deepEqual(direct.positiveVideoBinding.reasons,['single_direct_known_video_reference']);
  const targeted=scoped(mixedControl({attributes:'data-target="#owned-video"',outside:'<div id="owned-video"><iframe src="'+videoA+'"></iframe></div>'})).terminalControl;
  assert.equal(targeted.target.uniqueClosedTarget,true);assert.equal(targeted.positiveVideoBinding.confirmed,true);
  const marked=scoped(mixedControl({attributes:'data-type="video"',media:'<iframe src="'+videoA+'"></iframe>'})).terminalControl;
  assert.equal(marked.positiveVideoBinding.confirmed,true);assert.equal(marked.explicitVideoMarker,true);
  const lazy=scoped(mixedControl({attributes:'data-video data-src="'+videoA+'"',media:'<iframe data-src="'+videoA+'"></iframe>'})).terminalControl;
  assert.equal(lazy.positiveVideoBinding.confirmed,true);assert.equal(lazy.media.insideGallery.recognizedVideoIframes,1);
  for(const options of [
    {attributes:'data-video="'+videoA+'"',media:'<iframe src="'+videoB+'"></iframe>'},
    {attributes:'data-target="#owned-video"',outside:'<div id="owned-video"><iframe src="'+videoA+'"></iframe></div><div id="owned-video"></div>'},
    {attributes:'data-video="'+videoA+'?token='+CANARY+'"'},
    {attributes:'data-video="https://unrecognized.invalid/'+CANARY+'"'},
  ])assert.equal(scoped(mixedControl(options)).terminalControl.positiveVideoBinding.confirmed,false);
});
test('V3 own identity-bound JSON-LD resolves an observed family without synthesizing an original URL',()=>{
  const f=scoped(mixedControl()),b=f.originalBindings;
  assert.equal(b.candidateKind,'photo_prefix_before_opaque_terminal');assert.equal(b.candidatePhotoPositions,2);
  assert.equal(b.originalBindingsMissingBefore,1);assert.equal(b.originalBindingsMissingAfter,0);assert.equal(b.resolvedByOwnStructured,1);
  assert.equal(b.structured.matchingEntities,1);assert.equal(b.structured.identityConflicts,0);assert.equal(b.allCandidateOriginalBindingsVerified,true);
  assert.equal(b.orderedOriginalUrlsSha256,hash(JSON.stringify([photo(1),photo(2)])));
  assert.equal(b.bindings[0].originalUrlSha256,hash(photo(1)));assert.equal(b.mainMatchesCandidatePosition,true);
  assert.equal(b.galleryComplete,false);assert.equal(b.publicationAuthority,false);
});
test('V3 foreign JSON-LD and contradictory listing identity cannot fill a missing photo original',()=>{
  const foreign=scoped(mixedControl({structured:'foreign'})).originalBindings;
  assert.equal(foreign.structured.foreignEntities,1);assert.equal(foreign.structured.matchingEntities,0);
  assert.equal(foreign.originalBindingsMissingAfter,1);assert.equal(foreign.allCandidateOriginalBindingsVerified,false);assert.equal(foreign.resolvedByOwnStructured,0);
  const conflict=scoped(mixedControl({structured:'conflict'})).originalBindings;
  assert.equal(conflict.structured.identityConflicts,1);assert.equal(conflict.allCandidateOriginalBindingsVerified,false);
  assert.equal(conflict.resolvedByOwnStructured,0);assert.equal(conflict.orderedOriginalUrlsSha256,null);
});
test('V3 missing or conflicting originals remain unverified and never use thumbnail URL substitution',()=>{
  const missing=scoped(mixedControl({structured:'none'})).originalBindings;
  assert.equal(missing.originalBindingsMissingAfter,1);assert.equal(missing.bindings[0].originalUrlSha256,null);
  assert.equal(missing.allCandidateOriginalBindingsVerified,false);assert.equal(missing.resolvedByOwnStructured,0);
  const conflict=scoped(mixedControl({structured:'ambiguous'})).originalBindings;
  assert.equal(conflict.originalBindingsAmbiguousAfter,1);assert.equal(conflict.bindings[0].combinedOriginalChoices,2);
  assert.equal(conflict.allCandidateOriginalBindingsVerified,false);assert.equal(conflict.orderedOriginalUrlsSha256,null);
});
test('V3 counterless singleton requires the same observed main family and no extra own structured families',()=>{
  const simple=scoped(mixedControl({singleton:true})).originalBindings;
  assert.equal(simple.candidateKind,'counterless_single_main');assert.equal(simple.candidatePhotoPositions,1);
  assert.equal(simple.allCandidateOriginalBindingsVerified,true);assert.equal(simple.singletonCandidateNoExtraStructuredPhotos,true);
  const extra=scoped(mixedControl({singleton:true,structured:'extra'})).originalBindings;
  assert.equal(extra.structured.extraFamiliesOutsideCandidate,1);assert.equal(extra.singletonCandidateNoExtraStructuredPhotos,false);
  const absent=scoped(mixedControl({singleton:true,structured:'none'})).originalBindings;
  assert.equal(absent.allCandidateOriginalBindingsVerified,false);assert.equal(absent.singletonCandidateNoExtraStructuredPhotos,false);
});

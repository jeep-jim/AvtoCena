import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {CURRENT_GALLERY_ARCHIVE_PINS,MARKER,PLAN,OPERATION,WORKFLOW,MAX_GETS,ACCEPTED_KEY,SELECTED_FILES,
  createGeorgiaCurrentGalleryArchiveReader,readGeorgiaCurrentGalleryArchive,projectGeorgiaCurrentGalleryArchive,
  projectCurrentSavedHttp200,currentReference,currentGalleryArchivePlan,verifyGeorgiaCurrentGalleryArchiveInvocation,
  georgiaCurrentGalleryArchiveMain} from '../scripts/catalog-next/inspect-georgia-current-gallery-archive.mjs';
import {CURRENT_OWNED_OBSERVATION_PINS,checkedOwnedObservationManifest,projectOwnedObservationJournal,ownedObservationJournalProof}
  from '../scripts/catalog-next/georgia-current-gallery-archive-owned-observation.mjs';
import {captureGeorgiaRetainedMyAuto} from '../scripts/catalog-next/georgia-retained-provider.mjs';
import {assembleGeorgiaProviderPreservingSource} from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {preservingMemory} from './helpers/georgia-preserving-source-fixture.mjs';

const AUTO='autopapa_georgia_open',MY='myauto_georgia_list',CANARY='PRIVATE_CURRENT_ARCHIVE_CANARY';
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const json=value=>Buffer.from(JSON.stringify(value)),canonical=value=>Buffer.from(JSON.stringify(value)+'\n');
const PHYSICAL='/avtocena-staging-8120751/migration-staging/full-20261011/',PART=8*1024**2;
const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'offline-access',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:CANARY};
const acl=owner=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const clock=()=>Date.parse('2026-12-08T03:40:00.000Z');
const photo=n=>'https://autopapa.ge/system/car/photos/008/111/'+String(n).padStart(3,'0')+'/original.jpg';
function offer(id,{old=false}={}){return {id:hash(AUTO+':'+id).slice(0,24),sourceId:AUTO,sourceOfferId:id,market:'georgia',offerType:'fixed',make:'Fixture',model:'Model',year:2021,
  updatedAt:old?CURRENT_GALLERY_ARCHIVE_PINS.baseline.snapshotUpdatedAt:CURRENT_GALLERY_ARCHIVE_PINS.current.sourceObservedAt,
  images:[{url:photo(1)},...(old?[{url:photo(1).replace('original.jpg','medium.jpg')+'?v=1'},{url:photo(2)},{url:photo(3)}]:[]),{url:'https://autopapa.ge/system/flags/2.jpg'}],
  operational:{sourceUrl:'https://autopapa.ge/en/usd/fixture/model/'+id},privateNotes:CANARY};}

// Synthetic saved bytes only. The baseline capture, immutable assembly, closed
// schema, signed REG adapter and selected-file restorer are the real modules.
// Fresh-provider transport is deliberately a fixture: this inspector must
// never open the 3,164-object listing archive or claim a new source capture.
async function fixture(){
  const pins=structuredClone(CURRENT_GALLERY_ARCHIVE_PINS),ids=[...pins.targets,...Array.from({length:14600-pins.targets.length},(_,i)=>String(2000000+i))];
  const currentRows=ids.map(id=>offer(id));
  const fullRows=structuredClone(currentRows);fullRows[0].images=[{url:photo(1)},{url:photo(2)},{url:photo(3)}];
  fullRows[1200].model='Canonical Model';
  const legacyRows=[...ids.slice(0,1000),...Array.from({length:123},(_,i)=>String(3000000+i))].map(id=>offer(id,{old:true}));
  legacyRows[2].operational.sourceUrl=legacyRows[2].operational.sourceUrl.replace('/model/','/different-model/');
  const old=pins.baseline.snapshotUpdatedAt,original=new Map([
    ['catalog/internal/manifest.json',json({updatedAt:old,sources:{}})],
    ['catalog/manifest.json',json({version:2,generationId:'gen_old_saved',updatedAt:old,
      markets:{georgia:{count:1123,chunks:['chunk-0001','chunk-0002','chunk-0003'],updatedAt:old}}})],
    ...[0,1,2].map(i=>['catalog/generations/gen_old_saved/offers/georgia/chunk-000'+(i+1)+'.json',json(legacyRows.slice(i*400,(i+1)*400))]),
  ]);
  const captured=await captureGeorgiaRetainedMyAuto({now:()=>pins.baseline.verifiedAt,storage:{
    assertPrivateBucket:async()=>({verified:true}),read:async key=>original.has(key)?{bytes:original.get(key),etag:'"'+hash(original.get(key))+'"'}:null}});
  pins.baseline.publicManifestSha256=captured.summary.publishedManifestSha256;pins.baseline.inventorySha256=captured.summary.objectInventorySha256;
  const providerOwner={runId:'47616667691',attempt:'1',revision:'42fe569da49a0bee45ace9f80d66a1d5aeb47c30'};
  const providerRoot='catalog/market-rebuild/v1/georgia/runs/47616667691/1/source/providers/'+AUTO+'/';
  const provider=preservingMemory(providerRoot);
  for(const name of ['invocation.json','collection.json','raw/autopapa-list/1.bin','response-receipts/autopapa-list/1.json'])provider.objects.set(providerRoot+name,Buffer.from('synthetic-provider-'+name));
  const reference={sourceId:AUTO,identity:providerOwner,sourceRoot:providerRoot,collectionSha256:hash(provider.objects.get(providerRoot+'collection.json'))};
  const proof={version:1,kind:'autopapa-observed-next-chain-proof-v2',scopeSha256:'1'.repeat(64),pageCount:1,requestCount:1,
    rawRows:14600,uniqueSourceIds:14600,duplicateRows:0,firstPage:1,terminalPage:1,terminalReceiptSha256:'2'.repeat(64),
    highestAdvertisedPage:1,terminalReachedAllAdvertisedPages:true,fixedRequestScope:true,continuousObservedNext:true,
    terminalPagerProven:true,allCanonicalRowsAccountedFor:true,canonicalSelection:'latest_source_observation',upstreamAtomicSnapshot:false};
  const openProvider=async({storage})=>{
    for(const key of provider.objects.keys())await storage.read(key);
    return {market:'georgia',identity:providerOwner,sourceRoot:providerRoot,collection:{sha256:reference.collectionSha256},
      captureComplete:true,marketCoverageComplete:false,sourceCount:14600,canonicalSourceIds:ids,
      sourceStartedAt:pins.current.sourceObservedAt,sourceObservedAt:pins.current.sourceObservedAt,sourceFinishedAt:pins.current.sourceObservedAt,
      providers:[{sourceId:AUTO,status:'captured_complete',sourceCount:14600,pageCount:1,rawRows:14600,paginationProof:proof},
        {sourceId:MY,status:'not_collected'}],pages:(async function*(){})()};
  };
  const memory=preservingMemory(pins.baseline.root);
  const source=await assembleGeorgiaProviderPreservingSource({identity:pins.baseline.identity,storage:memory,
    autoPapaReference:reference,openProviderStorage:async()=>provider,openProvider,retainedCapture:captured,
    assertAuthority:async()=>true,now:()=>pins.baseline.verifiedAt});
  pins.baseline.collectionSha256=source.collection.sha256;
  const snapshot={version:1,sourceCount:14600,updatedAt:pins.current.sourceObservedAt,items:currentRows};
  const normalized=json({version:1,kind:'georgia-normalized-source-v1',market:'georgia',sourceCollectionSha:source.collection.sha256,
    sourceSnapshotSha256:digest(snapshot),snapshot});
  const fileBuffers=new Map([['SOURCE.json',json(source)],['NORMALIZED.json',normalized]]);
  const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'current-archive-fixture-')),filename=path.join(temporary,'details.sqlite');
  const db=new DatabaseSync(filename);
  try{db.exec('CREATE TABLE offers(id TEXT PRIMARY KEY,full_json TEXT,full_sha256 TEXT,projection_json TEXT,projection_sha256 TEXT,admitted INTEGER);BEGIN;');
    const put=db.prepare('INSERT INTO offers VALUES(?,?,?,?,?,?)');
    for(const row of fullRows){const fullJson=JSON.stringify(row),projection=JSON.stringify({...row,operational:undefined,privateNotes:undefined,images:row.images.slice(0,1)});
      put.run(row.id,fullJson,hash(fullJson),projection,hash(projection),1);}
    db.exec('COMMIT;');
  }finally{db.close();}
  try{fileBuffers.set('details.sqlite',await fs.readFile(filename));}finally{await fs.rm(temporary,{recursive:true,force:true});} 
  const filePin=name=>({name,bytes:fileBuffers.get(name).length,sha256:hash(fileBuffers.get(name))});
  const manifest={version:1,kind:'georgia-local-generation-v1',generationId:pins.current.generationId,source,
    sourceObservedAt:pins.current.sourceObservedAt,pricingAsOf:pins.current.pricingAsOf,pricingRuntimeSha:pins.current.runtimeSha,
    sourceSnapshotSha256:digest(snapshot),sourceRows:14600,rows:14600,files:{source:filePin('SOURCE.json'),normalized:filePin('NORMALIZED.json'),details:filePin('details.sqlite')}};
  fileBuffers.set('GENERATION.json',json(manifest));pins.current.manifestSha256=hash(fileBuffers.get('GENERATION.json'));
  for(const name of ['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','PRICING_CONTEXT.tar.gz',
    'RECONCILIATION.json','RUNTIME_CONTEXT.json','query.sqlite','PRESENTATION.json','GALLERY_SOURCE.ndjson','FIELD_ENRICHMENT.json'])fileBuffers.set(name,Buffer.from(CANARY+'-unselected-'+name));
  const objects=new Map(memory.objects),files=[];
  for(const [name,raw]of fileBuffers){const parts=[];
    for(let offset=0;offset<raw.length;offset+=PART){const piece=raw.subarray(offset,offset+PART),bytes=gzipSync(piece);
      const pin={key:pins.current.root+'/files/'+name+'/'+parts.length+'-'+hash(bytes),bytes:bytes.length,sha256:hash(bytes),
        encoding:'gzip',rawBytes:piece.length,rawSha256:hash(piece)};parts.push(pin);objects.set(pin.key,bytes);}
    files.push({name,bytes:raw.length,sha256:hash(raw),parts});
  }
  const receipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',owner:pins.current.owner,root:pins.current.root,
    binding:{market:'georgia',generationId:pins.current.generationId,runtimeSha:pins.current.runtimeSha,
      sourceDescriptorSha256:hash(fileBuffers.get('SOURCE.json')),generationManifestSha256:pins.current.manifestSha256},
    files,totalBytes:files.reduce((n,f)=>n+f.bytes,0),storedBytes:files.flatMap(f=>f.parts).reduce((n,p)=>n+p.bytes,0),
    published:false,liveCatalogWrites:0,deletions:0};
  const receiptBytes=json(receipt);pins.current.receiptSha256=hash(receiptBytes);
  pins.current.totalBytes=receipt.totalBytes;pins.current.storedBytes=receipt.storedBytes;pins.current.parts=files.flatMap(f=>f.parts).length;objects.set(pins.current.root+'/complete.json',receiptBytes);
  const html=await fs.readFile(new URL('./fixtures/catalog-next/autopapa-gallery-900410.html',import.meta.url),'utf8');
  const rows=['951653','951659','951664','900410'].map((id,i)=>{const body=Buffer.from(i===3?html+'<script src="/cdn-cgi/challenge-platform/normal-page.js"></script>':'<title>Just a moment</title>'+CANARY);
    const sourceUrl=i===3?'https://autopapa.ge/en/usd/chevrolet/trailblazer/900410':'https://autopapa.ge/en/usd/fixture/model/'+id;
    return {version:1,sourceOfferId:id,offerId:hash(AUTO+':'+id).slice(0,24),sourceUrl,observedAt:'2026-12-07T02:00:10.000Z',responseUrl:sourceUrl,
      httpStatus:i===3?200:403,contentType:'text/html',body:{bytes:body.length,sha256:hash(body),base64:body.toString('base64')}};});
  const raw=Buffer.from(rows.map(row=>JSON.stringify(row)+'\n').join('')),packed=gzipSync(raw);
  pins.failed={key:'catalog/market-rebuild/v1/georgia/runs/47732495393/1/generation/files/GALLERY_SOURCE.ndjson/0-'+hash(packed),
    bytes:packed.length,sha256:hash(packed),rawBytes:raw.length,rawSha256:hash(raw)};objects.set(pins.failed.key,packed);
  objects.set(ACCEPTED_KEY,parserMarketStateModel('georgia').bytes({version:1,kind:'georgia-accepted-v1',market:'georgia',revision:2,
    publicationNonce:'a'.repeat(32),current:currentReference(pins),rollback:null,acceptedAt:'2026-12-07T10:03:44.543Z'}));
  // Explicit synthetic observation pins only: production native offer IDs
  // are asserted independently. No unknown production native ID is guessed.
  const ownedRecords=['944000','900410','951653','951659'].map((sourceOfferId,index)=>{
    const row=currentRows.find(row=>row.sourceOfferId===sourceOfferId),sourceUrl=row.operational.sourceUrl,count=pins.observation.imageCounts[index];
    const html='<html><head><title>Fixture</title><link rel="canonical" href="'+sourceUrl+'"></head><body>'+CANARY+
      '<div data-gallery><div data-gallery-count>1 / '+count+'</div><img data-gallery-main src="'+photo(1)+'"><div data-gallery-thumbs>'+
      Array.from({length:count},(_,i)=>'<button aria-label="'+(i+1)+'" data-full="'+photo(i+1)+'"><img src="'+photo(i+1).replace('original.jpg','medium.jpg')+'"></button>').join('')+
      '</div></div></body></html>',body=Buffer.from(html);
    return {version:1,sourceOfferId,offerId:row.id,sourceUrl,observedAt:'2026-12-08T03:23:10.000Z',responseUrl:sourceUrl,httpStatus:200,
      contentType:'text/html',body:{bytes:body.length,sha256:hash(body),base64:body.toString('base64')}};
  });
  const ownedRaw=Buffer.from(ownedRecords.map(row=>JSON.stringify(row)+'\n').join('')),ownedPacked=gzipSync(ownedRaw);
  const ownedPart={key:pins.observation.root+'/files/GALLERY_SOURCE.ndjson/0-'+hash(ownedPacked),bytes:ownedPacked.length,sha256:hash(ownedPacked),
    encoding:'gzip',rawBytes:ownedRaw.length,rawSha256:hash(ownedRaw)};
  pins.observation.offerIds=ownedRecords.map(row=>row.offerId);pins.observation.rawSha256=hash(ownedRaw);pins.observation.rawBytes=ownedRaw.length;
  pins.observation.storedBytes=ownedPacked.length;
  const ownedManifest={version:1,kind:'georgia-private-gallery-host-observation-v1',market:'georgia',owner:pins.observation.owner,
    parent:currentReference(pins),inputCapture:pins.observation.inputCapture,selection:'exact_failed_first_batch',
    targetBindingsSha256:digest(ownedRecords.map(({sourceOfferId,offerId,sourceUrl})=>({sourceOfferId,offerId,sourceUrl}))),
    selectedRows:4,census:14600,observedRows:4,completed:true,fullCensus:false,galleryCoverageComplete:false,
    files:[{name:'GALLERY_SOURCE.ndjson',bytes:ownedRaw.length,sha256:hash(ownedRaw),parts:[ownedPart]}],observedAt:'2026-12-08T03:23:22.000Z',
    coverage:{httpStatuses:{'200':4},verifiedGalleryRows:4,verifiedImages:67,transportFailures:0},sourceRequests:4,
    historicalFxRequests:0,officialFxRequests:0,pricingCalculations:0,generationWrites:0,marketStateWrites:0,hostCatalogWrites:0,
    otherMarketWrites:0,encyclopediaWrites:0,deletions:0,published:false,publicationAuthority:false};
  const ownedManifestBytes=json(ownedManifest);pins.observation.manifestSha256=hash(ownedManifestBytes);
  objects.set(pins.observation.root+'/complete.json',ownedManifestBytes);objects.set(ownedPart.key,ownedPacked);
  const verifiedOwnedManifest=checkedOwnedObservationManifest(ownedManifestBytes,{pins:pins.observation,parent:currentReference(pins),rows:14600});
  return {pins,objects,source,receipt,manifest,snapshot,fileBuffers,legacyRows,currentRows,fullRows,rows,ownedRecords,ownedRaw,ownedPart,ownedManifest,verifiedOwnedManifest};
}
let shared;
async function setup(options={}){
  shared??=await fixture();const f={...shared,pins:structuredClone(shared.pins),objects:new Map(shared.objects),calls:[],bodyCounts:new Map()};
  options.change?.(f);
  const fetcher=async(url,init)=>{const u=new URL(url),key=u.pathname.startsWith(PHYSICAL)?u.pathname.slice(PHYSICAL.length):null;
    assert.equal(u.origin,'https://s3.regru.cloud');assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
    assert.match(init.headers.authorization,/^AWS4-HMAC-SHA256 /);f.calls.push({key,query:[...u.searchParams]});
    if(options.transportError)throw Object.assign(Error(CANARY),{cause:{code:'ECONNRESET'}});
    if(u.searchParams.has('acl'))return new Response(acl(options.foreignAcl&&key!==null?'foreign':'owner'));
    if(u.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    assert.ok(key,'no list capability');const count=(f.bodyCounts.get(key)??0)+1;f.bodyCounts.set(key,count);
    let bytes=f.objects.get(key);
    if(options.missing===key)bytes=undefined;
    if(options.changeOnSecond===key&&count===2)bytes=Buffer.concat([bytes.subarray(0,-1),Buffer.from('!')]);
    if(options.response) return options.response({key,count,bytes});
    return new Response(bytes??'missing',{status:bytes?200:404,headers:{etag:'"fixture-etag"'}});
  };
  f.reader=createGeorgiaCurrentGalleryArchiveReader({environment,fetcher,clock,pins:f.pins});return f;
}


test('new fixed FIELD profile preserves original source/failed pins and reviewed local plan',async()=>{
  const old=await import('../scripts/catalog-next/inspect-georgia-saved-galleries.mjs'),p=CURRENT_GALLERY_ARCHIVE_PINS;
  assert.deepEqual(p.baseline,old.SAVED_GALLERY_PINS.baseline);assert.deepEqual(p.failed,old.SAVED_GALLERY_PINS.failed);
  assert.equal(p.current.owner.runId,'47780624586');assert.equal(p.current.manifestSha256,'017f9130f93045f906c19f486704bf27b7d8332f34c31102a817c93873a07910');
  assert.equal(p.current.receiptSha256,'f87b1f973bfd140335a44738f4a3992e86efb6dfdc3aee1b150c4d71e1e2e837');
  assert.equal(p.current.totalBytes,349070339);assert.equal(p.current.storedBytes,85342035);assert.equal(p.current.parts,52);
  assert.equal(Object.isFrozen(p.current.owner),true);
  assert.deepEqual(p.observation.offerIds,['50439415c87c1577babe20ab','e9d3c1484e17b816f8a8be2a','000500e5797fca7d59fbe502','0009fd3c689e17a9fc151a22']);
  assert.equal(p.observation.manifestSha256,'a175d43537a4770f0c0ba7ed1f17620f661a15e1cbfb0c6e631efd6f056336dd');
  assert.equal(p.observation.rawSha256,'5f25ec27cb70c48c8139f659f31cfd0d4490a8e58cfe3c8c53b57785409ae3de');
  assert.deepEqual(p.observation.imageCounts,[15,18,17,17]);
  assert.deepEqual(p.observation,CURRENT_OWNED_OBSERVATION_PINS);
  assert.deepEqual(JSON.parse(await fs.readFile(new URL('../'+PLAN,import.meta.url))),currentGalleryArchivePlan());
  assert.deepEqual(SELECTED_FILES,['GENERATION.json','SOURCE.json','NORMALIZED.json','details.sqlite']);
});

test('signed GET-only replay verifies exact archive, current full SQLite and accepted before/after without raw export',async()=>{
  const f=await setup(),result=await readGeorgiaCurrentGalleryArchive({reader:f.reader,clock});
  assert.equal(result.completed,true,JSON.stringify(result.failure));assert.equal(result.acceptedUnchanged,true);
  assert.equal(result.acceptedBeforeSha256,result.acceptedAfterSha256);assert.equal(result.requests.acceptedReads,2);
  const c=result.census;assert.equal(c.legacy.rows,1123);assert.equal(c.currentFullDetails.rows,14600);
  assert.equal(c.overlap.nativeIdentityRows,1000);assert.equal(c.overlap.sourcePathIdentityRows,999);
  assert.equal(c.overlap.oldOnlyRows,123);assert.equal(c.overlap.currentOnlyRows,13600);
  assert.equal(c.overlap.reviewCandidateRows,998);assert.equal(c.overlap.reviewCandidateAdditionalPhotoFamilies,1996);
  assert.equal(c.legacy.literalCarUrls,1123*4);assert.equal(c.legacy.uniquePhotoFamilies,1123*3);
  assert.equal(c.legacy.duplicateVariants,1123);assert.equal(c.legacy.decorativeImageEntries,1123);
  assert.equal(c.currentNormalized.rowsWithMultiplePhotos,0);assert.equal(c.currentFullDetails.rowsWithMultiplePhotos,1);
  assert.equal(c.reviews.find(row=>row.sourceOfferId==='951653').additionalSavedPhotoFamilies,0);
  assert.equal(c.legacy.photoObservedAt,null);assert.equal(c.legacy.completeSupplierGallery,false);assert.equal(c.legacy.freshnessProven,false);
  assert.equal(c.legacy.snapshotUpdatedAt,'2026-11-13T22:57:29.333Z');assert.equal(c.legacy.offerUpdatedAt.photoObservationDateProven,false);
  assert.equal(result.ownedObservation.selectedRows,4);assert.equal(result.ownedObservation.imageCount,67);
  assert.deepEqual(result.ownedObservation.observations.map(row=>row.imageCount),[15,18,17,17]);
  assert.ok(result.ownedObservation.observations.every(row=>row.sourcePathMatched&&row.currentCoverInSavedGallery&&row.completeSupplierGallery));
  assert.equal(result.ownedObservation.fullCensus,false);assert.equal(result.ownedObservation.sourceRequests,0);
  assert.equal(result.ownedObservation.observations[0].sourceOfferId,'944000');
  assert.equal(result.ownedObservation.observations[0].additionalSavedPhotoFamilies,14);
  assert.equal(result.savedCapture.imageCount,18);assert.equal(result.savedCapture.completeSupplierGallery,true);
  assert.equal(result.savedCapture.observedAt,'2026-12-07T02:00:10.000Z');assert.equal(result.savedCapture.publicationAuthority,false);
  for(const field of ['sourceRequests','hostRequests','controlReads','foreignMarketReads','remoteWrites','listRequests'])assert.equal(result.scope[field],0);
  assert.ok(result.requests.totalGets<MAX_GETS);assert.equal(f.bodyCounts.get(ACCEPTED_KEY),2);
  assert.equal(f.bodyCounts.get(f.pins.observation.root+'/complete.json'),2);
  assert.equal(f.bodyCounts.get(f.pins.current.root+'/complete.json'),2);assert.equal(f.bodyCounts.get(f.pins.baseline.root+'collection.json'),2);
  assert.equal(result.currentInputProof.fullAndProjectionChecksumsVerified,true);
  assert.deepEqual(result.currentInputProof.normalizedToDetailIdentityFacts.model,{exact:14599,different:1});
  for(const key of f.bodyCounts.keys())assert.equal(/\/providers\/|query\.sqlite|PRICING_CONTEXT|FIELD_ENRICHMENT|PRESENTATION|intent\.json|lease\.json/.test(key),false,key);
  const text=JSON.stringify(result);for(const forbidden of [CANARY,'https://','catalog/','base64','privateNotes','sourceUrl','sourcePrice','mileageKm'])assert.equal(text.includes(forbidden),false,forbidden);
  assert.ok(text.includes(f.currentRows[100].id),'safe matched offer IDs are reviewable');
});

test('archived photo-family variants never inflate counts, synthesize originals or invent completeness',async()=>{
  const f=await setup(),old=structuredClone(f.legacyRows);old[0].images=[
    {url:photo(1).replace('original.jpg','medium.jpg')+'?t=1'},
    {url:photo(1).replace('original.jpg','medium.jpg')+'?t=2'},
    {url:photo(2).replace('original.jpg','medium.jpg')},
    {url:photo(2)},{url:photo(2)},
    {url:photo(4).replace('original.jpg','medium.jpg')},
    {url:photo(5)+'?token=secret'},
    {url:'https://elsewhere.invalid/car.jpg'},{url:'https://autopapa.ge/system/flags/2.jpg'}];
  const out=projectGeorgiaCurrentGalleryArchive({legacyRows:old,currentRows:f.fullRows,normalizedRows:f.currentRows,pins:f.pins}),row=out.reviews.find(row=>row.sourceOfferId==='951653');
  assert.equal(row.legacy.literalCarUrls,5);assert.equal(row.legacy.uniquePhotoFamilies,3);assert.equal(row.legacy.originalPhotoFamilies,1);
  assert.equal(row.legacy.duplicateVariants,2);assert.equal(row.legacy.unrecognizedImageEntries,2);assert.equal(row.legacy.decorativeImageEntries,1);
  assert.equal(row.additionalSavedPhotoFamilies,1);assert.equal(row.completeSupplierGallery,false);assert.equal(row.photoObservedAt,null);
  assert.equal(JSON.stringify(out).includes('secret'),false);
});

test('same ID alone is insufficient: path, cover continuity and make/model/year conflicts are classified per offer',async()=>{
  const f=await setup(),legacy=structuredClone(f.legacyRows),current=structuredClone(f.fullRows);
  legacy[1].make='Wrong';legacy[2].model='Other';legacy[3].year=2020;legacy[4].year=null;
  legacy[5].model='M o d e l';legacy[6].images=[{url:photo(900)},{url:photo(901)}];
  current[7].images=[{url:photo(2)}];
  const out=projectGeorgiaCurrentGalleryArchive({legacyRows:legacy,currentRows:current,normalizedRows:f.currentRows,pins:f.pins}),at=i=>out.reviews.find(row=>row.offerId===current[i].id);
  assert.equal(at(1).facts.make,'different');assert.equal(at(1).reviewCandidate,false);
  assert.equal(at(2).sourcePathMatched,false);assert.equal(at(2).facts.model,'different');assert.equal(at(2).reviewCandidate,false);
  assert.equal(at(3).facts.year,'different');assert.equal(at(3).reviewCandidate,false);
  assert.equal(at(4).facts.year,'missing');assert.equal(at(4).reviewCandidate,false);
  assert.equal(at(5).facts.model,'format_only');assert.equal(at(5).reviewCandidate,true);
  assert.equal(at(6).coverContinuity,'different_cover_family');assert.equal(at(6).reviewCandidate,false);
  assert.equal(at(7).coverContinuity,'current_cover_elsewhere_in_saved_gallery');assert.equal(at(7).reviewCandidate,true);
  for(const row of out.reviews)assert.equal(row.legacyDataMayBeRepublished,false);
});

test('full gallery already present is preserved as a count, never replaced by the older saved list',async()=>{
  const f=await setup(),current=structuredClone(f.fullRows);current[1].images=Array.from({length:40},(_,i)=>({url:photo(i+1)}));
  const out=projectGeorgiaCurrentGalleryArchive({legacyRows:f.legacyRows,currentRows:current,normalizedRows:f.currentRows,pins:f.pins}),row=out.reviews.find(row=>row.offerId===current[1].id);
  assert.equal(row.current.uniquePhotoFamilies,40);assert.equal(row.additionalSavedPhotoFamilies,0);assert.equal(row.reviewCandidate,false);
  assert.equal(current[1].images.length,40);assert.equal(out.publicationAuthority,false);
});

test('duplicate, changed and foreign-market stable IDs fail before producing a census',async()=>{
  const f=await setup();
  for(const change of [rows=>rows[1]=rows[0],rows=>rows[0].market='korea',rows=>rows[0].id='a'.repeat(24)]){
    const legacy=structuredClone(f.legacyRows);change(legacy);
    assert.throws(()=>projectGeorgiaCurrentGalleryArchive({legacyRows:legacy,currentRows:f.fullRows,normalizedRows:f.currentRows,pins:f.pins}),/row_identity/);
  }
  const current=structuredClone(f.fullRows);current[1].operational.sourceUrl=current[1].operational.sourceUrl.replace('/model/','/other/');
  assert.throws(()=>projectGeorgiaCurrentGalleryArchive({legacyRows:f.legacyRows,currentRows:current,normalizedRows:f.currentRows,pins:f.pins}),/current_identity_binding/);
});

test('only the exact saved HTTP200 parser confers complete-as-of provenance; matching current source path is separate',async()=>{
  const f=await setup(),data=f.objects.get(f.pins.failed.key),out=projectCurrentSavedHttp200(data,{currentRows:f.fullRows,pins:f.pins});
  assert.equal(out.completeSupplierGallery,true);assert.equal(out.declaredPhotoCount,18);assert.equal(out.imageCount,18);
  assert.equal(out.currentPresent,true);assert.equal(out.sourcePathMatched,false);assert.equal(out.freshnessProven,false);
  const current=structuredClone(f.fullRows),row=current.find(row=>row.sourceOfferId==='900410');row.operational.sourceUrl=f.rows[3].sourceUrl;
  assert.equal(projectCurrentSavedHttp200(data,{currentRows:current,pins:f.pins}).sourcePathMatched,true);
  const pins=structuredClone(f.pins);pins.failed.rawSha256='f'.repeat(64);
  assert.throws(()=>projectCurrentSavedHttp200(data,{currentRows:current,pins}),/failed_part_pin/);
  const records=structuredClone(f.rows),body=Buffer.from('<html><title>Just a moment</title>'+CANARY+'</html>');
  records[3].body={bytes:body.length,sha256:hash(body),base64:body.toString('base64')};
  const raw=Buffer.from(records.map(row=>JSON.stringify(row)+'\n').join('')),encoded=gzipSync(raw);
  pins.failed={key:pins.failed.key.slice(0,-64)+hash(encoded),bytes:encoded.length,sha256:hash(encoded),rawBytes:raw.length,rawSha256:hash(raw)};
  assert.throws(()=>projectCurrentSavedHttp200(encoded,{currentRows:current,pins}),/gallery_challenge/);
});

test('GET capability refuses old parent, unselected generation parts, provider/control/list/foreign paths and writes',async()=>{
  const f=await setup();await f.reader.assertPrivateBucket();const before=f.calls.length;
  for(const key of ['catalog/market-rebuild/v1/georgia/runs/47642613918/1/generation/complete.json',
    f.pins.current.root+'/files/query.sqlite/0-'+'a'.repeat(64),f.pins.baseline.root+'providers/'+AUTO+'/collection.json',
    'catalog/operations/collection-controls-v1.json','catalog/market-rebuild/v1/georgia/intent.json',
    'catalog/market-rebuild/v1/georgia/lease.json','catalog/market-rebuild/v1/korea/accepted.json','https://autopapa.ge/','?list-type=2'])
    await assert.rejects(f.reader.read(key),/unreferenced_key/);
  assert.equal(f.calls.length,before);
  for(const key of ['write','put','delete','list','fetch','createState'])assert.equal(f.reader[key],undefined);
  assert.equal(f.reader.generationStorage.putBinary,undefined);
});

test('unverified collection and generation receipts cannot unlock parts or a wider scope',async()=>{
  const f=await setup();await f.reader.assertPrivateBucket();
  const part=f.receipt.files.find(row=>row.name==='details.sqlite').parts[0].key;
  await assert.rejects(f.reader.read(part),/unreferenced_key/);
  f.objects.set(f.pins.current.root+'/complete.json',Buffer.from(CANARY));
  await assert.rejects(f.reader.read(f.pins.current.root+'/complete.json'),/object_checksum/);
  await assert.rejects(f.reader.read(part),/unreferenced_key/);
  const forged=await setup({change:f=>{const receipt=structuredClone(f.receipt);receipt.files.find(row=>row.name==='details.sqlite').parts[0].key=f.pins.failed.key;
    const bytes=json(receipt);f.objects.set(f.pins.current.root+'/complete.json',bytes);f.pins.current.receiptSha256=hash(bytes);}});
  await forged.reader.assertPrivateBucket();await assert.rejects(forged.reader.read(forged.pins.current.root+'/complete.json'),/part_scope/);
});

test('accepted reference must be exact FIELD before any archive read and byte-identical afterward',async()=>{
  const bad=await setup({change:f=>{const state=JSON.parse(f.objects.get(ACCEPTED_KEY));state.current.manifestSha256='f'.repeat(64);
    f.objects.set(ACCEPTED_KEY,parserMarketStateModel('georgia').bytes(state));}});
  const first=await readGeorgiaCurrentGalleryArchive({reader:bad.reader,clock});
  assert.equal(first.completed,false);assert.equal(first.failure.phase,'accepted_before');assert.match(first.failure.errorCode,/accepted_changed/);
  assert.equal(bad.bodyCounts.has(bad.pins.baseline.root+'collection.json'),false);
  const f=await setup({response:({key,count,bytes})=>{
    if(key===ACCEPTED_KEY&&count===2){const value=JSON.parse(bytes);value.revision++;
      bytes=parserMarketStateModel('georgia').bytes(value);}
    return new Response(bytes,{headers:{etag:'"fixture-etag"'}});
  }});
  const second=await readGeorgiaCurrentGalleryArchive({reader:f.reader,clock});assert.equal(second.completed,false);
  assert.equal(second.failure.phase,'accepted_after');assert.match(second.failure.errorCode,/accepted_changed/);
  await assert.rejects(f.reader.read(ACCEPTED_KEY),/accepted_read_bound/);
});

test('transport failures, private ACL mismatch and changed receipts fail closed with no external retry or private error text',async()=>{
  const bad=await setup({transportError:true}),failure=await readGeorgiaCurrentGalleryArchive({reader:bad.reader,clock});
  assert.equal(failure.completed,false);assert.equal(bad.calls.length,1);assert.equal(JSON.stringify(failure).includes(CANARY),false);
  const aclFailure=await setup({foreignAcl:true});assert.equal((await readGeorgiaCurrentGalleryArchive({reader:aclFailure.reader,clock})).completed,false);
  for(const area of ['current','baseline']){
    const shared=await setup(),key=area==='current'?shared.pins.current.root+'/complete.json':shared.pins.baseline.root+'collection.json';
    const f=await setup({changeOnSecond:key}),result=await readGeorgiaCurrentGalleryArchive({reader:f.reader,clock});
    assert.equal(result.completed,false);assert.equal(f.bodyCounts.get(key),2);assert.equal(JSON.stringify(result).includes(CANARY),false);
  }
});

test('corrupt selected details and transient 503/404 are not retried by the outer GET capability',async()=>{
  const base=await setup(),part=base.receipt.files.find(row=>row.name==='details.sqlite').parts[0].key;
  for(const status of [404,503]){let count=0;
    const f=await setup({response:({key,bytes})=>{if(key===part){count++;return new Response(CANARY,{status});}return new Response(bytes,{headers:{etag:'"fixture-etag"'}});}});
    const result=await readGeorgiaCurrentGalleryArchive({reader:f.reader,clock});assert.equal(result.completed,false);assert.equal(count,1);
  }
  const f=await setup({change:f=>f.objects.set(part,Buffer.from(CANARY))}),result=await readGeorgiaCurrentGalleryArchive({reader:f.reader,clock});
  assert.equal(result.completed,false);assert.equal(result.failure.phase,'current_details');
});

test('native marker allows only exact reviewed main parent; local plan, runtime flags or environment cannot select an archive',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'gallery-archive-marker-')),
    git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  try{git(['init','-b','main']);git(['config','user.email','offline@example.invalid']);git(['config','user.name','Offline']);
    await fs.writeFile(path.join(root,'controller'),'fixed');await fs.mkdir(path.dirname(path.join(root,PLAN)),{recursive:true});
    await fs.writeFile(path.join(root,PLAN),JSON.stringify(currentGalleryArchivePlan()));
    git(['add','.']);git(['commit','-m','base']);const parent=git(['rev-parse','HEAD']);
    await fs.mkdir(path.dirname(path.join(root,MARKER)),{recursive:true});
    await fs.writeFile(path.join(root,MARKER),JSON.stringify({version:1,operation:OPERATION,approvedSourceSha:parent}));
    git(['add',MARKER]);git(['commit','-m','marker']);const head=git(['rev-parse','HEAD']),eventPath=path.join(root,'event.json');
    await fs.writeFile(eventPath,JSON.stringify({before:parent,after:head,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
    const env={GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'inspect',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',
      GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:head,GITHUB_EVENT_PATH:eventPath};
    assert.equal(verifyGeorgiaCurrentGalleryArchiveInvocation({root,environment:env}).approvedSourceSha,parent);
    const output=[];assert.equal(await georgiaCurrentGalleryArchiveMain({root,environment:env,argv:['--verify'],output:row=>output.push(row)}),0);
    for(const change of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_JOB:'publish'},{GITHUB_REF:'refs/heads/other'}])
      assert.throws(()=>verifyGeorgiaCurrentGalleryArchiveInvocation({root,environment:{...env,...change}}));
    let calls=0;assert.equal(await georgiaCurrentGalleryArchiveMain({root,environment:env,argv:['--inspect','--owner=other'],fetcher:async()=>{calls++;},output:row=>output.push(row)}),1);
    assert.equal(calls,0);await fs.writeFile(path.join(root,PLAN),'{}');
    assert.equal(await georgiaCurrentGalleryArchiveMain({root,environment:env,argv:['--inspect'],fetcher:async()=>{calls++;},output:row=>output.push(row)}),1);
    assert.equal(calls,0);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('owned four-response manifest cannot switch owner, parent, file path, kind or full-census authority',async()=>{
  const f=await setup();
  for(const change of [m=>m.kind='georgia-private-generation-v1',m=>m.owner.runId='47978170342',
    m=>m.parent.manifestSha256='f'.repeat(64),m=>m.fullCensus=true,m=>m.publicationAuthority=true,
    m=>m.files[0].parts[0].key=f.pins.failed.key,m=>m.coverage.verifiedImages=68]){
    const m=structuredClone(f.ownedManifest),p=structuredClone(f.pins.observation);change(m);const bytes=json(m);p.manifestSha256=hash(bytes);
    assert.throws(()=>checkedOwnedObservationManifest(bytes,{pins:p,parent:currentReference(f.pins),rows:14600}),/owned_/);
  }
  await f.reader.assertPrivateBucket();await assert.rejects(f.reader.read(f.ownedPart.key),/unreferenced_key/);
  await f.reader.read(f.pins.observation.root+'/complete.json');assert.deepEqual(await f.reader.read(f.ownedPart.key),f.objects.get(f.ownedPart.key));
});

test('owned response complete-gallery proof binds exact four ordered IDs, raw bytes, response body and current source identity',async()=>{
  const f=await setup(),m=f.verifiedOwnedManifest,p=f.pins.observation;
  const parsed=projectOwnedObservationJournal(f.ownedRaw,{pins:p,manifest:m,currentRows:f.fullRows});assert.equal(parsed.length,4);
  const proof=ownedObservationJournalProof(parsed);assert.equal(proof.completeSupplierGalleries,true);assert.equal(proof.selectedRows,4);
  assert.equal(Object.isFrozen(parsed[0].record.body),true);assert.equal(Object.isFrozen(proof.parent.owner),true);
  assert.throws(()=>ownedObservationJournalProof(JSON.parse(JSON.stringify(parsed))),/owned_journal_authority/);
  assert.throws(()=>projectOwnedObservationJournal(f.ownedRaw,{pins:p,manifest:JSON.parse(JSON.stringify(m)),currentRows:f.fullRows}),/owned_manifest_authority/);
  for(const change of [rows=>rows.reverse(),rows=>rows[0].httpStatus=403,rows=>rows[0].body.base64+='!',
    rows=>rows[0].body.sha256='f'.repeat(64),rows=>rows[0].sourceOfferId='999999']){
    const rows=structuredClone(f.ownedRecords);change(rows);const {raw,pins,manifest}=reboundOwned(f,rows);
    assert.throws(()=>projectOwnedObservationJournal(raw,{pins,manifest,currentRows:f.fullRows}),/owned_|georgia_autopapa_gallery_/);
  }
  const current=structuredClone(f.fullRows);current.find(row=>row.sourceOfferId==='944000').sourceOfferId='999998';
  assert.throws(()=>projectOwnedObservationJournal(f.ownedRaw,{pins:p,manifest:m,currentRows:current}),/owned_current_identity/);
  const rebound=reboundOwned(f,f.ownedRecords,m=>m.targetBindingsSha256='f'.repeat(64));
  assert.throws(()=>projectOwnedObservationJournal(rebound.raw,{pins:rebound.pins,manifest:rebound.manifest,currentRows:f.fullRows}),/owned_target_bindings/);
});

test('changed owned observation receipt and encoded-part corruption fail before completion and remove local restored files',async()=>{
  const base=await setup(),key=base.pins.observation.root+'/complete.json';
  for(const options of [{changeOnSecond:key},{change:f=>f.objects.set(f.ownedPart.key,Buffer.from(CANARY))}]){
    const f=await setup(options),temporary=await fs.mkdtemp(path.join(os.tmpdir(),'gallery-archive-cleanup-'));
    try{const result=await readGeorgiaCurrentGalleryArchive({reader:f.reader,temporaryRoot:temporary,clock});
      assert.equal(result.completed,false);assert.equal(result.failure.phase,'owned_four_gallery_observation');
      assert.deepEqual(await fs.readdir(temporary),[]);assert.equal(JSON.stringify(result).includes(CANARY),false);
    }finally{await fs.rm(temporary,{recursive:true,force:true});}
  }
});

function reboundOwned(f,records,changeManifest=()=>{}){
  const raw=Buffer.from(records.map(row=>JSON.stringify(row)+'\n').join('')),encoded=gzipSync(raw),pins=structuredClone(f.pins.observation),m=structuredClone(f.ownedManifest);
  pins.rawBytes=raw.length;pins.rawSha256=hash(raw);pins.storedBytes=encoded.length;
  m.files=[{name:'GALLERY_SOURCE.ndjson',bytes:raw.length,sha256:hash(raw),parts:[{key:pins.root+'/files/GALLERY_SOURCE.ndjson/0-'+hash(encoded),
    bytes:encoded.length,sha256:hash(encoded),encoding:'gzip',rawBytes:raw.length,rawSha256:hash(raw)}]}];changeManifest(m);
  const bytes=json(m);pins.manifestSha256=hash(bytes);
  return {raw,pins,manifest:checkedOwnedObservationManifest(bytes,{pins,parent:currentReference(f.pins),rows:14600})};
}

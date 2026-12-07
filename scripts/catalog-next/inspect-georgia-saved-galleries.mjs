import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {openGeorgiaProviderPreservingBaseline} from './georgia-provider-preserving-source.mjs';
import {georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';
import {parseAutoPapaSavedGallery,isVerifiedAutoPapaGallery,isAutoPapaDecorativeImageUrl} from './georgia-autopapa-gallery.mjs';
import {projectGeorgiaFailedGalleryPart} from './inspect-georgia-gallery-47732495393.mjs';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url)),AUTO='autopapa_georgia_open';
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_census_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),SHA=/^[a-f0-9]{64}$/;
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);for(const child of Object.values(value))freeze(child);}return value;};
const parse=bytes=>{try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_gallery_census_json');}};
const safe=error=>/^(?:georgia_gallery_census|georgia_autopapa_gallery|georgia_preserving|georgia_retained|georgia_gallery_probe|parser_storage|parser_generation|parser_market_scope)_[a-z0-9_]{2,110}$/.test(error?.message??'')
  ?error.message:'georgia_gallery_census_unavailable';
export const MARKER='.github/market-runs/georgia-saved-gallery-census-readonly.json';
export const OPERATION='inspect-georgia-saved-gallery-census';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-saved-galleries.yml@refs/heads/main';
export const MAX_GETS=192,MAX_ELAPSED_MS=300000,MAX_RESPONSE_BYTES=256*1024**2;
const MiB=1024**2,PART=8*MiB,BUCKET='/avtocena-staging-8120751',PREFIX='migration-staging/full-20261011/',PHYSICAL=BUCKET+'/'+PREFIX;
const selectedNames=['GENERATION.json','SOURCE.json','NORMALIZED.json'];
const parentNames=['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','GENERATION.json','NORMALIZED.json',
  'PRICING_CONTEXT.tar.gz','RECONCILIATION.json','RUNTIME_CONTEXT.json','SOURCE.json','details.sqlite','query.sqlite'];

// These existing immutable objects were independently verified before this
// observation. No current pointer, arbitrary archive, or source URL is an input.
export const SAVED_GALLERY_PINS=freeze({
  baseline:{identity:{runId:'47640686836',attempt:'1',revision:'4b8d1f81be392735e444c8f64413c273af6d671d'},
    root:'catalog/market-rebuild/v1/georgia/runs/47640686836/1/source/',
    collectionSha256:'529c79fba5114414338da3631f606d58eeda453a450761ed081592bc35e2250a',
    publicManifestSha256:'17fcd02fab7d01f97f97b62f894f478bf1e35cc2797b0e659c2d33d5463f94f2',
    inventorySha256:'d8f55cad147acb268471445fac897c16d374fc61f4e1ab263abb30f1b907f8c8',
    snapshotUpdatedAt:'2026-11-13T22:57:29.333Z',verifiedAt:'2026-12-06T10:52:53.050Z',rows:1123,objects:5},
  parent:{owner:{runId:'47642613918',attempt:'1',revision:'e6a54de75f4af4f883b795117e976da8e613c5f5'},
    root:'catalog/market-rebuild/v1/georgia/runs/47642613918/1/generation',generationId:'gen_georgia_47642613918_1',
    receiptSha256:'561ee6a488706efca86094eb43beaaa540d90d3829a82d89611a0d49f50dbc0c',
    manifestSha256:'653b5cd7bebd519f1899c1438b8671ee1471fa4c6372f9c69da745256b4ee35f',
    runtimeSha:'1d5bb7455c162a65bf06e1b20f392122badfad66',sourceObservedAt:'2026-12-06T10:42:25.698Z',
    pricingAsOf:'2026-12-06T11:22:14.100Z',rows:14600,totalBytes:313429967,storedBytes:77351704},
  failed:{key:'catalog/market-rebuild/v1/georgia/runs/47732495393/1/generation/files/GALLERY_SOURCE.ndjson/0-ab820dac91765b39db49aee8129a5bcf2abdd99d0960a92941263553cb31264b',
    bytes:28112,sha256:'ab820dac91765b39db49aee8129a5bcf2abdd99d0960a92941263553cb31264b',
    rawBytes:92813,rawSha256:'13c439ed6814e77edf80544a81fd14f98c39a1beef2502154b69d087b3a82427'},
  // The six IDs already observed by the owner-authorized public sample. This
  // list is a diagnostic target set, never a cap on the 14,600-row census.
  targets:['951653','951659','951664','951645','900410','913483'],
});

function checkedPins(input){
  const p=structuredClone(input);need(object(p)&&object(p.baseline)&&object(p.parent)&&object(p.failed),'pins');
  const {baseline:b,parent:g,failed:f}=p;
  need(same(b.identity,SAVED_GALLERY_PINS.baseline.identity)&&b.root===SAVED_GALLERY_PINS.baseline.root
    &&same(g.owner,SAVED_GALLERY_PINS.parent.owner)&&g.root===SAVED_GALLERY_PINS.parent.root
    &&g.generationId===SAVED_GALLERY_PINS.parent.generationId&&g.runtimeSha===SAVED_GALLERY_PINS.parent.runtimeSha
    &&b.rows===1123&&b.objects===5&&g.rows===14600&&same(p.targets,SAVED_GALLERY_PINS.targets),'pins_scope');
  for(const value of [b.collectionSha256,b.publicManifestSha256,b.inventorySha256,g.receiptSha256,g.manifestSha256,f.sha256,f.rawSha256])need(SHA.test(value??''),'pins_digest');
  need([b.snapshotUpdatedAt,b.verifiedAt,g.sourceObservedAt,g.pricingAsOf].every(iso)
    &&natural(g.totalBytes)&&g.totalBytes<=512*MiB&&natural(g.storedBytes)&&g.storedBytes<=128*MiB
    &&natural(f.bytes)&&f.bytes>0&&f.bytes<=PART&&natural(f.rawBytes)&&f.rawBytes>0&&f.rawBytes<=PART
    &&f.key==='catalog/market-rebuild/v1/georgia/runs/47732495393/1/generation/files/GALLERY_SOURCE.ndjson/0-'+f.sha256,'pins_bounds');
  return freeze(p);
}

/** A private GET-only capability over these three exact owners. Receipt and
 * collection hashes authorize only their explicitly selected immutable parts.
 * No listing, state read, provider request, write, redirect or transport retry
 * can escape this boundary. Repeated verifier reads use a checked local cache;
 * the collection and generation receipt are separately re-read from REG. */
export function createGeorgiaSavedGalleryReader({environment=process.env,fetcher=fetch,clock=Date.now,pins=SAVED_GALLERY_PINS}={}){
  const p=checkedPins(pins),allowed=new Map(),active=new Map(),cache=new Map(),started=clock();
  let totalGets=0,responseBytes=0,bucketReads=0,objectReads=0;const httpStatuses={};
  const authorize=pin=>{
    need(object(pin)&&typeof pin.key==='string'&&SHA.test(pin.sha256??'')
      &&(pin.bytes===null||natural(pin.bytes)&&pin.bytes>0&&pin.bytes<=64*MiB),'object_pin');
    const previous=allowed.get(pin.key);need(!previous||same(previous,pin),'object_pin_changed');allowed.set(pin.key,Object.freeze({...pin}));
  };
  authorize({key:p.baseline.root+'collection.json',bytes:null,sha256:p.baseline.collectionSha256});
  authorize({key:p.parent.root+'/complete.json',bytes:null,sha256:p.parent.receiptSha256});authorize(p.failed);
  const checkedFetch=async(url,init)=>{
    const u=new URL(url),q=[...u.searchParams],key=u.pathname===BUCKET?null:u.pathname.startsWith(PHYSICAL)?u.pathname.slice(PHYSICAL.length):undefined;
    need(init?.method==='GET'&&init.body===undefined&&init.redirect==='error'&&u.origin==='https://s3.regru.cloud'
      &&!u.username&&!u.password&&!u.hash&&key!==undefined,'readonly_request');
    const token=active.get(key);need(token,'unrequested_key');
    const operation=key===null?q.length===1&&['acl','policy'].includes(q[0][0])&&q[0][1]===''?q[0][0]:null
      :q.length===0?'body':q.length===1&&q[0][0]==='acl'&&q[0][1]===''?'acl':null;
    need(operation!==null&&!token.has(operation),'readonly_request');token.add(operation);
    need(totalGets<MAX_GETS&&clock()-started<MAX_ELAPSED_MS,'request_budget');totalGets++;
    if(key===null)bucketReads++;else objectReads++;
    const pin=key===null?null:allowed.get(key);need(key===null||pin,'unreferenced_key');
    const limit=key===null||operation==='acl'?64*1024:pin.bytes??PART;
    const signal=AbortSignal.any([...(init.signal?[init.signal]:[]),AbortSignal.timeout(Math.max(1,MAX_ELAPSED_MS-(clock()-started)))]);
    const response=await fetcher(url,{...init,credentials:'omit',signal});
    need(Number.isInteger(response?.status)&&response.status>=100&&response.status<=599&&!response.redirected
      &&(!response.url||response.url===String(url))&&!(response.status>=300&&response.status<400),'response');
    httpStatuses[response.status]=(httpStatuses[response.status]??0)+1;
    const chunks=[];let bytes=0;
    for await(const chunk of response.body??[]){bytes+=chunk.byteLength;responseBytes+=chunk.byteLength;
      need(bytes<=limit&&responseBytes<=MAX_RESPONSE_BYTES&&clock()-started<MAX_ELAPSED_MS&&!signal.aborted,'response_bound');chunks.push(Buffer.from(chunk));}
    need(clock()-started<MAX_ELAPSED_MS&&!signal.aborted,'deadline');
    return new Response(Buffer.concat(chunks,bytes),{status:response.status,headers:response.headers});
  };
  const reg=createParserMarketRegStorage({market:'georgia',environment,fetcher:checkedFetch,clock});
  const privacy=async()=>{need(!active.has(null),'privacy_concurrency');active.set(null,new Set());
    try{return await reg.assertPrivateBucket();}finally{active.delete(null);}};
  function unlockCollection(bytes){
    const c=parse(bytes);need(c.kind==='georgia-provider-preserving-collection-v2'&&same(c.identity,p.baseline.identity)
      &&Array.isArray(c.retainedObjects)&&c.retainedObjects.length===p.baseline.objects
      &&c.invocation?.key===p.baseline.root+'invocation.json','collection_scope');
    authorize(c.invocation);
    for(const [index,row]of c.retainedObjects.entries()){
      need(row.raw?.key===p.baseline.root+'raw/retained-myauto/'+(index+1)+'.bin'
        &&row.receipt?.key===p.baseline.root+'response-receipts/retained-myauto/'+(index+1)+'.json','baseline_object_scope');
      authorize(row.raw);authorize(row.receipt);
    }
  }
  function unlockReceipt(bytes){
    const r=parse(bytes);need(r.kind==='georgia-private-generation-v1'&&same(r.owner,p.parent.owner)&&r.root===p.parent.root
      &&r.binding?.generationId===p.parent.generationId&&r.binding?.generationManifestSha256===p.parent.manifestSha256
      &&r.binding?.runtimeSha===p.parent.runtimeSha&&Array.isArray(r.files)
      &&same(r.files.map(f=>f.name).sort(),[...parentNames].sort())&&r.totalBytes===p.parent.totalBytes&&r.storedBytes===p.parent.storedBytes,'receipt_scope');
    for(const name of selectedNames){const file=r.files.find(row=>row.name===name);
      need(file&&natural(file.bytes)&&file.bytes>0&&file.bytes<=p.parent.totalBytes&&SHA.test(file.sha256??'')
        &&Array.isArray(file.parts)&&file.parts.length===Math.ceil(file.bytes/PART),'file_scope');
      for(const [index,part]of file.parts.entries()){
        need(part.key===p.parent.root+'/files/'+name+'/'+index+'-'+part.sha256&&part.bytes<=PART,'part_scope');
        authorize({key:part.key,bytes:part.bytes,sha256:part.sha256});
      }
    }
  }
  const read=async key=>{
    const pin=allowed.get(key);need(pin&&!active.has(key),'unreferenced_key');active.set(key,new Set());
    try{const value=await reg.read(key);need(value.found===true&&Buffer.isBuffer(value.data)
      &&(pin.bytes===null||value.data.length===pin.bytes)&&hash(value.data)===pin.sha256,'object_checksum');
      if(key===p.baseline.root+'collection.json')unlockCollection(value.data);
      if(key===p.parent.root+'/complete.json')unlockReceipt(value.data);
      return value.data;
    }finally{active.delete(key);}
  };
  const cached=async key=>{if(!cache.has(key))cache.set(key,await read(key));return cache.get(key);};
  return Object.freeze({pins:p,assertPrivateBucket:privacy,read,
    baselineStorage:Object.freeze({root:p.baseline.root,assertPrivateBucket:privacy,read:cached}),
    generationStorage:Object.freeze({root:p.parent.root,assertPrivateBucket:privacy,getBinary:async key=>({data:await read(key)})}),
    counts:()=>({totalGets,bucketMetadataGets:bucketReads,objectGetsIncludingAcl:objectReads,responseBytes,httpStatuses:{...httpStatuses}}),
  });
}

function photoSummary(row){
  const images=Array.isArray(row.images)?row.images:[],all=[],photos=[],originals=[];let decorative=0,invalid=0;
  for(const image of images){const value=typeof image==='string'?image:image?.url;let u;try{u=new URL(value);}catch{invalid++;continue;}
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash){invalid++;continue;}
    all.push(u.href);if(isAutoPapaDecorativeImageUrl(u.href)){decorative++;continue;}
    if(u.hostname==='autopapa.ge'&&/^\/system\/car\/photos\/(?:\d+\/)+[^/]+\.(?:jpg|jpeg|png|webp)$/i.test(u.pathname)){
      photos.push(u.href);if(/\/original\.(?:jpg|jpeg|png|webp)$/i.test(u.pathname))originals.push(u.href);
    }
  }
  const unique=[...new Set(photos)];return {storedImageEntries:images.length,savedHttpsImageUrls:new Set(all).size,
    autoPapaCarImages:unique.length,originalImageUrls:new Set(originals).size,decorativeImageEntries:decorative,invalidImageEntries:invalid,
    photoUrlsSha256:digest(unique),galleryCompletenessProven:false,photoObservedAt:null};
}
function boundSourcePath(row){
  let u;try{u=new URL(row.operational?.sourceUrl??row.sourceUrl);}catch{return null;}
  if(u.protocol!=='https:'||u.hostname!=='autopapa.ge'||u.username||u.password||u.port||u.search||u.hash)return null;
  const m=/^\/en\/(?:usd\/)?([^/]+)\/([^/]+)\/([1-9]\d{4,31})\/?$/.exec(u.pathname);
  return m?.[3]===row.sourceOfferId?m.slice(1).join('/'):null;
}
function rowIdentity(row){return object(row)&&row.market==='georgia'&&row.sourceId===AUTO
  &&/^[1-9]\d{4,31}$/.test(row.sourceOfferId??'')&&row.id===hash(AUTO+':'+row.sourceOfferId).slice(0,24);}
function dates(rows){const values=rows.map(row=>row.updatedAt),valid=values.filter(iso).sort();return {field:'offer.updatedAt',
  oldest:valid[0]??null,newest:valid.at(-1)??null,missingOrInvalid:values.length-valid.length,valuesSha256:digest(valid),photoObservationDateProven:false};}
function summarize(rows){const distribution={},originals={},summaries=rows.map(row=>{const p=photoSummary(row);
  distribution[p.autoPapaCarImages]=(distribution[p.autoPapaCarImages]??0)+1;originals[p.originalImageUrls]=(originals[p.originalImageUrls]??0)+1;
  return {id:row.id,photoUrlsSha256:p.photoUrlsSha256,...p};});
  return {rows:rows.length,rowsWithCarPhotos:summaries.filter(row=>row.autoPapaCarImages>0).length,
    rowsWithMultipleCarPhotos:summaries.filter(row=>row.autoPapaCarImages>1).length,
    carImageCountDistribution:distribution,originalImageCountDistribution:originals,
    decorativeImageEntries:summaries.reduce((n,row)=>n+row.decorativeImageEntries,0),
    rowPhotoInventorySha256:digest(summaries.sort((a,b)=>a.id.localeCompare(b.id))),offerDates:dates(rows)};
}

export function projectGeorgiaSavedGalleryCensus({legacyRows,currentRows,pins=SAVED_GALLERY_PINS}={}){
  const p=checkedPins(pins);need(Array.isArray(legacyRows)&&legacyRows.length===p.baseline.rows
    &&Array.isArray(currentRows)&&currentRows.length===p.parent.rows,'row_counts');
  const index=rows=>{const m=new Map();for(const row of rows){need(rowIdentity(row)&&!m.has(row.id),'row_identity');m.set(row.id,row);}return m;};
  const old=index(legacyRows),current=index(currentRows),overlap=legacyRows.filter(row=>current.has(row.id));
  const bound=overlap.filter(row=>boundSourcePath(row)!==null&&boundSourcePath(row)===boundSourcePath(current.get(row.id)));
  const targets=p.targets.map(sourceOfferId=>{const id=hash(AUTO+':'+sourceOfferId).slice(0,24),a=old.get(id),b=current.get(id);
    return {sourceOfferId,currentPresent:Boolean(b),legacyPresent:Boolean(a),sourceUrlIdentityMatched:Boolean(a&&b&&boundSourcePath(a)&&boundSourcePath(a)===boundSourcePath(b)),
      legacyImages:a?photoSummary(a):null,currentNormalizedImages:b?photoSummary(b):null,
      legacyOfferUpdatedAt:a&&iso(a.updatedAt)?a.updatedAt:null,currentOfferUpdatedAt:b&&iso(b.updatedAt)?b.updatedAt:null};});
  return {legacy:{...summarize(legacyRows),snapshotUpdatedAt:p.baseline.snapshotUpdatedAt,verifiedAt:p.baseline.verifiedAt,
      staleProvenance:true,freshnessProven:false,galleryCompletenessProven:false},
    currentNormalized:{...summarize(currentRows),generationId:p.parent.generationId,sourceObservedAt:p.parent.sourceObservedAt,
      note:'Image counts are from the pinned normalized source, not a new live-detail or gallery observation.'},
    overlap:{nativeIdentityRows:overlap.length,sourceUrlIdentityRows:bound.length,unboundOrDifferentSourceUrlRows:overlap.length-bound.length,
      oldOnlyRows:old.size-overlap.length,currentOnlyRows:current.size-overlap.length,
      identitiesSha256:digest(overlap.map(row=>row.id).sort()),sourceUrlBoundLegacyPhotos:summarize(bound)},targets,
    legacyRestoreAuthorized:false,sourceCompleteness:false,marketCoverageComplete:false,publicationAuthority:false};
}

export function projectSavedGalleryHttp200(encoded,{pins=SAVED_GALLERY_PINS}={}){
  const p=checkedPins(pins),part=projectGeorgiaFailedGalleryPart(encoded,p.failed.sha256);
  need(encoded.length===p.failed.bytes&&part.raw.bytes===p.failed.rawBytes&&part.raw.sha256===p.failed.rawSha256,'failed_part_pin');
  const raw=part.encoded.encoding==='gzip'?gunzipSync(encoded,{maxOutputLength:PART}):encoded;
  const records=raw.toString('utf8').trimEnd().split('\n').map(line=>JSON.parse(line));
  const selected=[];
  for(const [index,record]of records.entries())if(record.httpStatus===200){
    const body=Buffer.from(record.body.base64,'base64');let gallery=null,errorCode=null;
    try{gallery=parseAutoPapaSavedGallery({...record,expectedBytes:record.body.bytes,expectedSha256:record.body.sha256,bytes:body});}
    catch(error){errorCode=safe(error);}
    need(gallery===null||isVerifiedAutoPapaGallery(gallery),'gallery_brand');
    selected.push({sequence:index+1,httpStatus:200,bodyBytes:body.length,bodySha256:hash(body),observedAt:record.observedAt,
      identitySha256:digest({sourceId:AUTO,sourceOfferId:record.sourceOfferId,offerId:record.offerId}),
      matchedDiagnosticTargets:p.targets.filter(id=>id===record.sourceOfferId),galleryParsed:Boolean(gallery),
      imageCount:gallery?.images.length??null,gallerySha256:gallery?.gallerySha256??null,
      declaredPhotoCount:gallery?.declaredPhotoCount??null,errorCode});
  }
  need(selected.length===1&&part.records.filter(row=>row.httpStatus===403).length===3,'failed_status_census');
  return {encoded:part.encoded,raw:part.raw,records:part.records.length,httpStatuses:part.records.map(row=>row.httpStatus),
    successfulResponses:selected,sourceRequests:0,publicationAuthority:false,
    cloudflareScriptAloneProvesRefusal:false};
}

async function verifiedCurrentRows(restored,p){
  const manifestBytes=await fs.readFile(restored.paths['GENERATION.json']),manifest=parse(manifestBytes);
  const sourceBytes=await fs.readFile(restored.paths['SOURCE.json']),source=georgiaProviderPreservingDescriptor(parse(sourceBytes));
  const normalizedBytes=await fs.readFile(restored.paths['NORMALIZED.json']),normalized=parse(normalizedBytes),snapshot=normalized.snapshot;
  need(hash(manifestBytes)===p.parent.manifestSha256&&manifest.kind==='georgia-local-generation-v1'
    &&manifest.generationId===p.parent.generationId&&manifest.rows===p.parent.rows&&manifest.sourceRows===p.parent.rows
    &&manifest.sourceObservedAt===p.parent.sourceObservedAt&&manifest.pricingAsOf===p.parent.pricingAsOf
    &&manifest.pricingRuntimeSha===p.parent.runtimeSha&&same(manifest.source,source)
    &&source.sourceRoot===p.baseline.root&&same(source.sourceIdentity,p.baseline.identity)
    &&source.collection.sha256===p.baseline.collectionSha256,'generation_binding');
  need(manifest.files?.source?.sha256===hash(sourceBytes)&&manifest.files?.source?.bytes===sourceBytes.length
    &&manifest.files?.normalized?.sha256===hash(normalizedBytes)&&manifest.files?.normalized?.bytes===normalizedBytes.length
    &&normalized.kind==='georgia-normalized-source-v1'&&normalized.market==='georgia'
    &&normalized.sourceCollectionSha===p.baseline.collectionSha256&&normalized.sourceSnapshotSha256===manifest.sourceSnapshotSha256
    &&object(snapshot)&&snapshot.version===1&&snapshot.sourceCount===p.parent.rows&&snapshot.updatedAt===p.parent.sourceObservedAt
    &&digest(snapshot)===normalized.sourceSnapshotSha256&&Array.isArray(snapshot.items)&&snapshot.items.length===p.parent.rows,'normalized_binding');
  return {rows:snapshot.items,proof:{manifestSha256:hash(manifestBytes),sourceSha256:hash(sourceBytes),
    normalizedSha256:hash(normalizedBytes),normalizedBytes:normalizedBytes.length,sourceSnapshotSha256:normalized.sourceSnapshotSha256}};
}

/** Testable saved-byte orchestrator. Native entry always supplies the frozen
 * pins above; neither marker, environment nor stored content selects a scope. */
export async function readGeorgiaSavedGalleryCensus({reader,temporaryRoot=os.tmpdir(),clock=Date.now}={}){
  const p=reader.pins,started=clock(),report={version:1,kind:'georgia-saved-gallery-census-readonly-v1',completed:false,
    parentGenerationId:p.parent.generationId,parentReceiptSha256:p.parent.receiptSha256,collectionSha256:p.baseline.collectionSha256,
    scope:{maximumGets:MAX_GETS,maximumElapsedMs:MAX_ELAPSED_MS,maximumResponseBytes:MAX_RESPONSE_BYTES,
      listRequests:0,sourceRequests:0,hostRequests:0,stateReads:0,controlReads:0,remoteWrites:0,
      fullSourceReplay:false,sourceCompleteness:false,marketCoverageComplete:false,publicationAuthority:false}};
  let temporary=null,phase='bucket_privacy';
  try{
    need((await reader.assertPrivateBucket())?.verified===true,'privacy');
    phase='saved_http_200';report.savedCapture=projectSavedGalleryHttp200(await reader.read(p.failed.key),{pins:p});
    phase='legacy_baseline';const baseline=await openGeorgiaProviderPreservingBaseline({identity:p.baseline.identity,
      storage:reader.baselineStorage,expectedCollectionSha256:p.baseline.collectionSha256});
    const s=baseline.summary;need(s.publishedGeorgiaRows===p.baseline.rows&&s.publishedProviderRows===0&&s.objectCount===p.baseline.objects
      &&s.publishedManifestSha256===p.baseline.publicManifestSha256&&s.objectInventorySha256===p.baseline.inventorySha256
      &&s.publishedMarketUpdatedAt===p.baseline.snapshotUpdatedAt&&s.checkedAt===p.baseline.verifiedAt,'baseline_binding');
    const legacyRows=baseline.objects.filter(row=>/^catalog\/generations\/[^/]+\/offers\/georgia\/chunk-\d{4,}\.json$/.test(row.key))
      .flatMap(row=>{const value=parse(row.bytes);need(Array.isArray(value),'legacy_chunk');return value;});
    report.baselineVerified={objects:s.objectCount,publicManifestSha256:s.publishedManifestSha256,
      inventorySha256:s.objectInventorySha256,snapshotUpdatedAt:s.publishedMarketUpdatedAt,verifiedAt:s.checkedAt};
    phase='current_normalized';temporary=await fs.mkdtemp(path.join(temporaryRoot,'georgia-gallery-census-'));
    const restored=await restorePrivateParserGeneration({market:'georgia',storage:reader.generationStorage,owner:p.parent.owner,
      expectedReceiptSha256:p.parent.receiptSha256,outputDirectory:path.join(temporary,'selected'),names:selectedNames});
    const current=await verifiedCurrentRows(restored,p);report.currentInputProof=current.proof;
    phase='census';report.census=projectGeorgiaSavedGalleryCensus({legacyRows,currentRows:current.rows,pins:p});
    phase='final_immutable_check';await reader.read(p.baseline.root+'collection.json');
    need((await reader.assertPrivateBucket())?.verified===true,'privacy');
    need(clock()-started<MAX_ELAPSED_MS,'deadline');report.completed=true;
  }catch(error){report.failure={phase,errorCode:safe(error)};}
  finally{if(temporary)await fs.rm(temporary,{recursive:true,force:true});}
  report.observedAt=new Date(clock()).toISOString();report.elapsedMs=clock()-started;report.requests=reader.counts();return report;
}

export function verifyGeorgiaSavedGalleryInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'&&environment.GITHUB_WORKFLOW_REF===WORKFLOW
    &&environment.GITHUB_JOB==='inspect','invocation');
  return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}
export async function georgiaSavedGalleryMain({argv=process.argv.slice(2),root=ROOT,environment=process.env,fetcher=fetch,
  output=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
  try{need(argv.length===1&&['--verify','--inspect'].includes(argv[0]),'arguments');const invocation=verifyGeorgiaSavedGalleryInvocation({root,environment});
    if(argv[0]==='--verify'){output({version:1,kind:'georgia-saved-gallery-census-readonly-v1',verified:true});return 0;}
    const reader=createGeorgiaSavedGalleryReader({environment,fetcher,pins:SAVED_GALLERY_PINS});
    const report=await readGeorgiaSavedGalleryCensus({reader});report.invocation=invocation;output(report);return report.completed?0:1;
  }catch(error){output({version:1,kind:'georgia-saved-gallery-census-readonly-v1',completed:false,errorCode:safe(error)});return 1;}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await georgiaSavedGalleryMain();

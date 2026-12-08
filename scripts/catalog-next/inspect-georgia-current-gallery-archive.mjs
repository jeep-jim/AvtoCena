import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {openGeorgiaProviderPreservingBaseline} from './georgia-provider-preserving-source.mjs';
import {georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';
import {parseAutoPapaSavedGallery,isVerifiedAutoPapaGallery,isAutoPapaDecorativeImageUrl} from './georgia-autopapa-gallery.mjs';
import {projectGeorgiaFailedGalleryPart} from './inspect-georgia-gallery-47732495393.mjs';
import {CURRENT_OWNED_OBSERVATION_PINS,checkedOwnedObservationPins,checkedOwnedObservationManifest,projectOwnedObservationJournal}
  from './georgia-current-gallery-archive-owned-observation.mjs';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url)),AUTO='autopapa_georgia_open';
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const need=(value,code)=>{if(!value)throw Error('georgia_current_gallery_archive_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),SHA=/^[a-f0-9]{64}$/;
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);for(const child of Object.values(value))freeze(child);}return value;};
const parse=bytes=>{try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_current_gallery_archive_json');}};
const safe=error=>/^(?:georgia_current_gallery_archive|georgia_autopapa_gallery|georgia_preserving|georgia_retained|georgia_gallery_probe|parser_storage|parser_generation|parser_market_scope|parser_state|readonly_invocation)_[a-z0-9_]{2,110}$/.test(error?.message??'')
  ?error.message:'georgia_current_gallery_archive_unavailable';
export const MARKER='.github/market-runs/georgia-current-gallery-archive-readonly.json';
export const OPERATION='inspect-georgia-current-gallery-archive';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-current-gallery-archive.yml@refs/heads/main';
export const MAX_GETS=192,MAX_ELAPSED_MS=300000,MAX_RESPONSE_BYTES=256*1024**2;
const MiB=1024**2,PART=8*MiB,BUCKET='/avtocena-staging-8120751',PREFIX='migration-staging/full-20261011/',PHYSICAL=BUCKET+'/'+PREFIX;
export const SELECTED_FILES=Object.freeze(['GENERATION.json','SOURCE.json','NORMALIZED.json','details.sqlite']);
const selectedNames=SELECTED_FILES;
const parentNames=['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','GENERATION.json','NORMALIZED.json',
  'PRICING_CONTEXT.tar.gz','RECONCILIATION.json','RUNTIME_CONTEXT.json','SOURCE.json','details.sqlite','query.sqlite',
  'PRESENTATION.json','GALLERY_SOURCE.ndjson','FIELD_ENRICHMENT.json'];
const stateModel=parserMarketStateModel('georgia');
export const ACCEPTED_KEY=stateModel.keys.accepted;
export const PLAN='.github/operations/catalog-next/georgia-current-gallery-archive-plan.json';

// A new closed observation profile. The historical census remains frozen.
// The accepted pointer may confirm this current generation, never select one.
// Baseline/raw hashes are the original historical pins, not a new capture.
export const CURRENT_GALLERY_ARCHIVE_PINS=freeze({
  baseline:{identity:{runId:'47640686836',attempt:'1',revision:'4b8d1f81be392735e444c8f64413c273af6d671d'},
    root:'catalog/market-rebuild/v1/georgia/runs/47640686836/1/source/',
    collectionSha256:'529c79fba5114414338da3631f606d58eeda453a450761ed081592bc35e2250a',
    publicManifestSha256:'17fcd02fab7d01f97f97b62f894f478bf1e35cc2797b0e659c2d33d5463f94f2',
    inventorySha256:'d8f55cad147acb268471445fac897c16d374fc61f4e1ab263abb30f1b907f8c8',
    snapshotUpdatedAt:'2026-11-13T22:57:29.333Z',verifiedAt:'2026-12-06T10:52:53.050Z',rows:1123,objects:5},
  current:{owner:{runId:'47780624586',attempt:'1',revision:'b35cc2540896c611a73b2a8648cdbd39cf2761cf'},
    root:'catalog/market-rebuild/v1/georgia/runs/47780624586/1/generation',generationId:'gen_georgia_47780624586_1',
    receiptSha256:'f87b1f973bfd140335a44738f4a3992e86efb6dfdc3aee1b150c4d71e1e2e837',
    manifestSha256:'017f9130f93045f906c19f486704bf27b7d8332f34c31102a817c93873a07910',
    runtimeSha:'1d5bb7455c162a65bf06e1b20f392122badfad66',sourceObservedAt:'2026-12-06T10:42:25.698Z',
    pricingAsOf:'2026-12-06T11:22:14.100Z',rows:14600,totalBytes:349070339,storedBytes:85342035,parts:52},
  failed:{key:'catalog/market-rebuild/v1/georgia/runs/47732495393/1/generation/files/GALLERY_SOURCE.ndjson/0-ab820dac91765b39db49aee8129a5bcf2abdd99d0960a92941263553cb31264b',
    bytes:28112,sha256:'ab820dac91765b39db49aee8129a5bcf2abdd99d0960a92941263553cb31264b',
    rawBytes:92813,rawSha256:'13c439ed6814e77edf80544a81fd14f98c39a1beef2502154b69d087b3a82427'},
  // Existing public diagnostic IDs and the user screenshot offer. This
  // set is diagnostic only, never a cap on the exhaustive census.
  observation:CURRENT_OWNED_OBSERVATION_PINS,
  targets:['951653','951659','951664','951645','900410','913483','944000'],
});

function checkedPins(input){
  const p=structuredClone(input);need(object(p)&&object(p.baseline)&&object(p.current)&&object(p.failed),'pins');
  const {baseline:b,current:g,failed:f}=p;
  need(same(b.identity,CURRENT_GALLERY_ARCHIVE_PINS.baseline.identity)&&b.root===CURRENT_GALLERY_ARCHIVE_PINS.baseline.root
    &&same(g.owner,CURRENT_GALLERY_ARCHIVE_PINS.current.owner)&&g.root===CURRENT_GALLERY_ARCHIVE_PINS.current.root
    &&g.generationId===CURRENT_GALLERY_ARCHIVE_PINS.current.generationId&&g.runtimeSha===CURRENT_GALLERY_ARCHIVE_PINS.current.runtimeSha
    &&b.rows===1123&&b.objects===5&&g.rows===14600&&same(p.targets,CURRENT_GALLERY_ARCHIVE_PINS.targets),'pins_scope');
  for(const value of [b.collectionSha256,b.publicManifestSha256,b.inventorySha256,g.receiptSha256,g.manifestSha256,f.sha256,f.rawSha256])need(SHA.test(value??''),'pins_digest');
  need([b.snapshotUpdatedAt,b.verifiedAt,g.sourceObservedAt,g.pricingAsOf].every(iso)
    &&natural(g.totalBytes)&&g.totalBytes>0&&g.totalBytes<=512*MiB&&natural(g.storedBytes)&&g.storedBytes>0&&g.storedBytes<=128*MiB
    &&natural(g.parts)&&g.parts>0&&g.parts<=128
    &&natural(f.bytes)&&f.bytes>0&&f.bytes<=PART&&natural(f.rawBytes)&&f.rawBytes>0&&f.rawBytes<=PART
    &&f.key==='catalog/market-rebuild/v1/georgia/runs/47732495393/1/generation/files/GALLERY_SOURCE.ndjson/0-'+f.sha256,'pins_bounds');
  p.observation=checkedOwnedObservationPins(p.observation);
  return freeze(p);
}

/** A private GET-only capability over four exact historical/current owners. Receipt and
 * collection hashes authorize only their explicitly selected immutable parts.
 * No listing, provider request, write, redirect or transport retry
 * can escape this boundary. Repeated verifier reads use a checked local cache;
 * the collection and generation receipt are separately re-read from REG. */
export function createGeorgiaCurrentGalleryArchiveReader({environment=process.env,fetcher=fetch,clock=Date.now,pins=CURRENT_GALLERY_ARCHIVE_PINS}={}){
  const p=checkedPins(pins),allowed=new Map(),active=new Map(),cache=new Map(),started=clock();
  let totalGets=0,responseBytes=0,bucketReads=0,objectReads=0,acceptedReads=0;const httpStatuses={};
  const authorize=pin=>{
    need(object(pin)&&typeof pin.key==='string'&&(SHA.test(pin.sha256??'')||pin.key===ACCEPTED_KEY&&pin.sha256===null)
      &&(pin.bytes===null||natural(pin.bytes)&&pin.bytes>0&&pin.bytes<=64*MiB),'object_pin');
    const previous=allowed.get(pin.key);need(!previous||same(previous,pin),'object_pin_changed');allowed.set(pin.key,Object.freeze({...pin}));
  };
  authorize({key:p.baseline.root+'collection.json',bytes:null,sha256:p.baseline.collectionSha256});
  authorize({key:p.current.root+'/complete.json',bytes:null,sha256:p.current.receiptSha256});authorize(p.failed);
  authorize({key:ACCEPTED_KEY,bytes:null,sha256:null});
  authorize({key:p.observation.root+'/complete.json',bytes:null,sha256:p.observation.manifestSha256});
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
    const limit=key===null||operation==='acl'?64*1024:key===ACCEPTED_KEY?512*1024:pin.bytes??PART;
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
    const r=parse(bytes);need(r.kind==='georgia-private-generation-v1'&&same(r.owner,p.current.owner)&&r.root===p.current.root
      &&r.binding?.generationId===p.current.generationId&&r.binding?.generationManifestSha256===p.current.manifestSha256
      &&r.binding?.runtimeSha===p.current.runtimeSha&&Array.isArray(r.files)
      &&same(r.files.map(f=>f.name).sort(),[...parentNames].sort())
      &&r.totalBytes===p.current.totalBytes&&r.storedBytes===p.current.storedBytes
      &&r.files.reduce((n,f)=>n+(Array.isArray(f.parts)?f.parts.length:NaN),0)===p.current.parts,'receipt_scope');
    for(const name of selectedNames){const file=r.files.find(row=>row.name===name);
      need(file&&natural(file.bytes)&&file.bytes>0&&file.bytes<=r.totalBytes&&SHA.test(file.sha256??'')
        &&Array.isArray(file.parts)&&file.parts.length===Math.ceil(file.bytes/PART),'file_scope');
      for(const [index,part]of file.parts.entries()){
        need(part.key===p.current.root+'/files/'+name+'/'+index+'-'+part.sha256&&part.bytes<=PART,'part_scope');
        authorize({key:part.key,bytes:part.bytes,sha256:part.sha256});
      }
    }
  }
  const read=async key=>{
    const pin=allowed.get(key);need(pin&&!active.has(key),'unreferenced_key');
    if(key===ACCEPTED_KEY){need(acceptedReads<2,'accepted_read_bound');acceptedReads++;}
    active.set(key,new Set());
    try{const value=await reg.read(key);need(value.found===true&&Buffer.isBuffer(value.data)
      &&(pin.bytes===null||value.data.length===pin.bytes)&&(key===ACCEPTED_KEY||hash(value.data)===pin.sha256),'object_checksum');
      if(key===p.baseline.root+'collection.json')unlockCollection(value.data);
      if(key===p.current.root+'/complete.json')unlockReceipt(value.data);
      if(key===p.observation.root+'/complete.json'){
        const manifest=checkedOwnedObservationManifest(value.data,{pins:p.observation,parent:currentReference(p),rows:p.current.rows});
        for(const part of manifest.files[0].parts)authorize({key:part.key,bytes:part.bytes,sha256:part.sha256});
      }
      if(key===ACCEPTED_KEY){
        const state=stateModel.createState({storage:{read:async requested=>{need(requested===ACCEPTED_KEY,'accepted_scope');return value;},
          write:async()=>{throw Error('georgia_current_gallery_archive_write_forbidden');}}});
        const checked=await state.read('accepted');
        need(checked.found&&stateModel.digest(checked.value.current)===stateModel.digest(currentReference(p)),'accepted_changed');
      }
      return value.data;
    }finally{active.delete(key);}
  };
  const cached=async key=>{if(!cache.has(key))cache.set(key,await read(key));return cache.get(key);};
  return Object.freeze({pins:p,assertPrivateBucket:privacy,read,
    baselineStorage:Object.freeze({root:p.baseline.root,assertPrivateBucket:privacy,read:cached}),
    generationStorage:Object.freeze({root:p.current.root,assertPrivateBucket:privacy,getBinary:async key=>({data:await read(key)})}),
    counts:()=>({totalGets,bucketMetadataGets:bucketReads,objectGetsIncludingAcl:objectReads,responseBytes,acceptedReads,httpStatuses:{...httpStatuses}}),
  });
}

export function currentReference(p=CURRENT_GALLERY_ARCHIVE_PINS){return {generationId:p.current.generationId,
  manifestSha256:p.current.manifestSha256,sourceObservedAt:p.current.sourceObservedAt,pricingAsOf:p.current.pricingAsOf,
  sourceRoot:p.baseline.root,receiptSha256:p.current.receiptSha256,runtimeSha:p.current.runtimeSha,
  sourceReceiptSha256:p.baseline.collectionSha256,owner:{...p.current.owner}};}

export function currentGalleryArchivePlan(){return {version:1,kind:'georgia-current-gallery-archive-readonly-plan-v1',market:'georgia',
  operation:OPERATION,pins:CURRENT_GALLERY_ARCHIVE_PINS,selectedGenerationFiles:SELECTED_FILES,acceptedReference:currentReference(),
  constraints:{exactOwnPrivateGetsOnly:true,acceptedBeforeAndAfter:true,sourceRequests:0,foreignMarketReads:0,remoteWrites:0,
    providerRetries:0,legacyGalleryCompleteness:false,legacyPhotoObservedAt:null,publicationAuthority:false}};}

function nativeIdentity(row){return object(row)&&row.market==='georgia'&&row.sourceId===AUTO
  &&/^[1-9]\d{4,31}$/.test(row.sourceOfferId??'')&&row.id===hash(AUTO+':'+row.sourceOfferId).slice(0,24);}
function boundPath(row){
  const value=row?.operational?.sourceUrl??row?.sourceUrl;let u;try{u=new URL(value);}catch{return null;}
  if(u.protocol!=='https:'||u.hostname!=='autopapa.ge'||u.username||u.password||u.port||u.search||u.hash||u.href!==value)return null;
  const m=/^\/en\/(?:usd\/)?([^/]+)\/([^/]+)\/([1-9]\d{4,31})\/?$/.exec(u.pathname);
  return m?.[3]===row.sourceOfferId?m.slice(1).join('/'):null;
}
function photo(value){
  if(typeof value!=='string'||/[\x00-\x20\x7f\\]/.test(value))return null;
  let u;try{u=new URL(value);}catch{return null;}
  if(u.protocol!=='https:'||u.hostname!=='autopapa.ge'||u.username||u.password||u.port||u.hash||u.href!==value
    ||[...u.searchParams.keys()].some(key=>/token|signature|credential|key|session|auth/i.test(key)))return null;
  const m=/^\/system\/car\/photos\/(\d{3}\/\d{3}\/\d{3})\/([^/]+\.(?:jpe?g|png|webp|avif))$/i.exec(u.pathname);
  return m?{url:u.href,family:m[1],original:/^original\.(?:jpe?g|png|webp|avif)$/i.test(m[2])}:null;
}
function imageView(row){
  const images=Array.isArray(row?.images)?row.images:[],urls=new Set(),originals=new Set(),families=new Map();
  let decorative=0,unrecognized=0;
  for(const value of images){const url=typeof value==='string'?value:value?.url;
    if(isAutoPapaDecorativeImageUrl(url)){decorative++;continue;}
    const p=photo(url);if(!p){unrecognized++;continue;}urls.add(p.url);if(p.original)originals.add(p.url);
    const prior=families.get(p.family);if(!prior||p.original&&!prior.original)families.set(p.family,p);
  }
  const cover=photo(row?.cardImageUrl)??[...images.map(value=>photo(typeof value==='string'?value:value?.url))].find(Boolean)??null;
  return {families,cover,summary:{storedImageEntries:images.length,literalCarUrls:urls.size,originalCarUrls:originals.size,
    uniquePhotoFamilies:families.size,originalPhotoFamilies:[...families.values()].filter(p=>p.original).length,
    duplicateVariants:urls.size-families.size,decorativeImageEntries:decorative,unrecognizedImageEntries:unrecognized,
    literalUrlsSha256:digest([...urls]),photoFamiliesSha256:digest([...families.keys()]),
    completeSupplierGallery:false,photoObservedAt:null}};
}
const add=(histogram,key)=>{histogram[key]=(histogram[key]??0)+1;};
function population(rows){
  const distribution={},result={rows:rows.length,literalCarUrls:0,originalCarUrls:0,uniquePhotoFamilies:0,
    originalPhotoFamilies:0,duplicateVariants:0,decorativeImageEntries:0,unrecognizedImageEntries:0,rowsWithMultiplePhotos:0};
  const inventory=[],dates=[];
  for(const row of rows){const s=imageView(row).summary;
    for(const key of ['literalCarUrls','originalCarUrls','uniquePhotoFamilies','originalPhotoFamilies','duplicateVariants',
      'decorativeImageEntries','unrecognizedImageEntries'])result[key]+=s[key];
    if(s.uniquePhotoFamilies>1)result.rowsWithMultiplePhotos++;add(distribution,s.uniquePhotoFamilies);
    inventory.push({id:row.id,...s});if(iso(row.updatedAt))dates.push(row.updatedAt);
  }
  dates.sort();return {...result,uniquePhotoCountDistribution:distribution,
    inventorySha256:digest(inventory.sort((a,b)=>a.id.localeCompare(b.id))),
    offerUpdatedAt:{oldest:dates[0]??null,newest:dates.at(-1)??null,missingOrInvalid:rows.length-dates.length,
      photoObservationDateProven:false}};
}
function factStatus(old,current,key){
  const a=old?.[key],b=current?.[key];
  if(key==='year')return Number.isSafeInteger(a)&&a>0&&Number.isSafeInteger(b)&&b>0?(a===b?'exact':'different'):'missing';
  if(typeof a!=='string'||!a.trim()||typeof b!=='string'||!b.trim())return 'missing';
  if(a===b)return 'exact';
  const normalized=value=>value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  return normalized(a)===normalized(b)?'format_only':'different';
}
function comparison(old,current,normalized){
  const a=imageView(old),b=imageView(current),pathMatched=boundPath(old)!==null&&boundPath(old)===boundPath(current),
    facts=Object.fromEntries(['make','model','year'].map(key=>[key,factStatus(old,current,key)])),
    factsAgainstNormalized=Object.fromEntries(['make','model','year'].map(key=>[key,factStatus(old,normalized,key)])),
    currentDetailFactsAgainstNormalized=Object.fromEntries(['make','model','year'].map(key=>[key,factStatus(normalized,current,key)]));
  const common=[...a.families.keys()].filter(key=>b.families.has(key)),additional=[...a.families.keys()].filter(key=>!b.families.has(key));
  const coverState=!a.cover||!b.cover?'missing_cover':a.cover.family===b.cover.family?'same_cover_family'
    :a.families.has(b.cover.family)?'current_cover_elsewhere_in_saved_gallery':'different_cover_family';
  const comparedFacts=[...Object.values(facts),...Object.values(factsAgainstNormalized)],
    conflicts=comparedFacts.includes('different'),missingFacts=comparedFacts.includes('missing');
  const reviewCandidate=pathMatched&&!conflicts&&!missingFacts
    &&['same_cover_family','current_cover_elsewhere_in_saved_gallery'].includes(coverState)&&additional.length>0;
  return {offerId:current.id,sourceOfferId:current.sourceOfferId,nativeIdentityMatched:true,sourcePathMatched:pathMatched,
    facts,factsAgainstNormalized,currentDetailFactsAgainstNormalized,coverContinuity:coverState,overlappingPhotoFamilies:common.length,additionalSavedPhotoFamilies:additional.length,
    legacy:a.summary,current:b.summary,legacyOfferUpdatedAt:iso(old.updatedAt)?old.updatedAt:null,
    photoObservedAt:null,completeSupplierGallery:false,staleLegacyProvenance:true,reviewCandidate,
    legacyDataMayBeRepublished:false};
}

/** Exhaustive ID intersection with current full details. Canonical photo
 * families are the exact observed AutoPapa /ddd/ddd/ddd/ photo directory:
 * medium/original/cache variants count once; URLs are never synthesized. */
export function projectGeorgiaCurrentGalleryArchive({legacyRows,currentRows,normalizedRows,pins=CURRENT_GALLERY_ARCHIVE_PINS}={}){
  const p=checkedPins(pins);need(Array.isArray(legacyRows)&&legacyRows.length===p.baseline.rows
    &&Array.isArray(currentRows)&&currentRows.length===p.current.rows
    &&Array.isArray(normalizedRows)&&normalizedRows.length===p.current.rows,'row_counts');
  const index=rows=>{const result=new Map();for(const row of rows){need(nativeIdentity(row)&&!result.has(row.id),'row_identity');result.set(row.id,row);}return result;};
  const legacy=index(legacyRows),current=index(currentRows),normalized=index(normalizedRows);
  for(const [id,row]of current)need(normalized.has(id)&&boundPath(row)!==null&&boundPath(row)===boundPath(normalized.get(id)),'current_identity_binding');
  const overlap=legacyRows.filter(row=>current.has(row.id)),reviews=overlap.map(row=>comparison(row,current.get(row.id),normalized.get(row.id)))
    .sort((a,b)=>a.offerId.localeCompare(b.offerId));
  const facts={make:{},model:{},year:{}},covers={};for(const review of reviews){
    add(covers,review.coverContinuity);for(const key of Object.keys(facts))add(facts[key],review.facts[key]);}
  const bound=reviews.filter(row=>row.sourcePathMatched),candidates=reviews.filter(row=>row.reviewCandidate);
  return {legacy:{...population(legacyRows),snapshotUpdatedAt:p.baseline.snapshotUpdatedAt,archiveVerifiedAt:p.baseline.verifiedAt,
      photoObservedAt:null,completeSupplierGallery:false,freshnessProven:false,staleProvenance:true},
    currentNormalized:population(normalizedRows),currentFullDetails:population(currentRows),
    overlap:{nativeIdentityRows:overlap.length,sourcePathIdentityRows:bound.length,
      unboundOrDifferentSourcePathRows:overlap.length-bound.length,oldOnlyRows:legacy.size-overlap.length,
      currentOnlyRows:current.size-overlap.length,coverContinuity:covers,identityFacts:facts,
      pathBoundLegacyLiteralUrls:bound.reduce((n,row)=>n+row.legacy.literalCarUrls,0),
      pathBoundLegacyUniquePhotoFamilies:bound.reduce((n,row)=>n+row.legacy.uniquePhotoFamilies,0),
      reviewCandidateRows:candidates.length,reviewCandidateAdditionalPhotoFamilies:candidates.reduce((n,row)=>n+row.additionalSavedPhotoFamilies,0),
      reviewCandidateExistingPhotoFamilies:candidates.reduce((n,row)=>n+row.current.uniquePhotoFamilies,0),
      identitiesSha256:digest(reviews.map(row=>row.offerId))},
    reviews,diagnostics:p.targets.map(sourceOfferId=>{const id=hash(AUTO+':'+sourceOfferId).slice(0,24),a=legacy.get(id),b=current.get(id);
      return {offerId:id,sourceOfferId,legacyPresent:Boolean(a),currentPresent:Boolean(b),
        legacy:a?imageView(a).summary:null,current:b?imageView(b).summary:null,
        comparison:reviews.find(row=>row.offerId===id)??null};}),
    completeSupplierGallery:false,sourceCompleteness:false,marketCoverageComplete:false,publicationAuthority:false};
}

function savedHttp200(encoded,p){
  const part=projectGeorgiaFailedGalleryPart(encoded,p.failed.sha256);
  need(encoded.length===p.failed.bytes&&part.raw.bytes===p.failed.rawBytes&&part.raw.sha256===p.failed.rawSha256,'failed_part_pin');
  const raw=part.encoded.encoding==='gzip'?gunzipSync(encoded,{maxOutputLength:PART}):encoded;
  const records=raw.toString('utf8').trimEnd().split('\n').map(line=>JSON.parse(line));
  const selected=records.map((record,index)=>({record,sequence:index+1})).filter(({record})=>record.httpStatus===200);
  need(selected.length===1&&part.records.filter(row=>row.httpStatus===403).length===3,'failed_status_census');
  const {record,sequence}=selected[0],body=Buffer.from(record.body.base64,'base64');
  const gallery=parseAutoPapaSavedGallery({...record,expectedBytes:record.body.bytes,expectedSha256:record.body.sha256,bytes:body});
  need(isVerifiedAutoPapaGallery(gallery)&&gallery.galleryComplete===true,'gallery_brand');
  return {part,gallery,record,sequence};
}
export function projectCurrentSavedHttp200(encoded,{currentRows,pins=CURRENT_GALLERY_ARCHIVE_PINS}={}){
  const p=checkedPins(pins),{part,gallery,record,sequence}=savedHttp200(encoded,p),current=currentRows.find(row=>row.id===record.offerId);
  const saved={id:record.offerId,sourceId:AUTO,sourceOfferId:record.sourceOfferId,market:'georgia',sourceUrl:record.sourceUrl,images:gallery.images};
  const a=imageView(saved),b=current?imageView(current):null,pathMatched=Boolean(current&&nativeIdentity(current)
    &&boundPath(current)!==null&&boundPath(current)===boundPath(saved));
  return {encoded:part.encoded,raw:part.raw,records:part.records.length,httpStatuses:part.records.map(row=>row.httpStatus),
    sequence,offerId:record.offerId,sourceOfferId:record.sourceOfferId,bodyBytes:record.body.bytes,bodySha256:record.body.sha256,
    observedAt:record.observedAt,parsedFromExactSavedResponse:true,completeSupplierGallery:true,completeAsOf:record.observedAt,
    freshnessProven:false,gallerySha256:gallery.gallerySha256,imageCount:gallery.images.length,declaredPhotoCount:gallery.declaredPhotoCount,
    currentPresent:Boolean(current),sourcePathMatched:pathMatched,
    currentCoverInSavedGallery:!!(b?.cover&&a.families.has(b.cover.family)),currentPhotoFamilies:b?.families.size??null,
    additionalSavedPhotoFamilies:b?[...a.families.keys()].filter(key=>!b.families.has(key)).length:null,
    originalImageUrlsSelected:true,sourceRequests:0,publicationAuthority:false};
}

async function readOwnedObservation(reader,currentRows){
  const p=reader.pins,receipt=await reader.read(p.observation.root+'/complete.json'),
    manifest=checkedOwnedObservationManifest(receipt,{pins:p.observation,parent:currentReference(p),rows:p.current.rows}),chunks=[];
  for(const part of manifest.files[0].parts){const bytes=await reader.read(part.key),raw=part.encoding==='gzip'?gunzipSync(bytes,{maxOutputLength:PART}):bytes;
    need(raw.length===part.rawBytes&&hash(raw)===part.rawSha256,'owned_decoded_part');chunks.push(raw);}
  const raw=Buffer.concat(chunks),checked=projectOwnedObservationJournal(raw,{pins:p.observation,manifest,currentRows});
  const observations=checked.map(({record,gallery,current})=>{
    const archived={id:record.offerId,sourceId:AUTO,sourceOfferId:record.sourceOfferId,market:'georgia',sourceUrl:record.sourceUrl,images:gallery.images},
      a=imageView(archived),b=imageView(current),sourcePathMatched=boundPath(current)!==null&&boundPath(current)===boundPath(archived);
    return {offerId:record.offerId,sourceOfferId:record.sourceOfferId,sourcePathMatched,
      currentCoverInSavedGallery:!!(b.cover&&a.families.has(b.cover.family)),currentPhotoFamilies:b.families.size,
      additionalSavedPhotoFamilies:[...a.families.keys()].filter(key=>!b.families.has(key)).length,
      observedAt:record.observedAt,completeAsOf:record.observedAt,bodyBytes:record.body.bytes,bodySha256:record.body.sha256,
      gallerySha256:gallery.gallerySha256,imageCount:gallery.images.length,declaredPhotoCount:gallery.declaredPhotoCount,
      completeSupplierGallery:true,parsedFromExactSavedResponse:true,freshnessProven:false,publicationAuthority:false};
  });
  need((await reader.read(p.observation.root+'/complete.json')).equals(receipt),'owned_manifest_changed');
  return {manifestSha256:hash(receipt),rawJournalSha256:hash(raw),rawBytes:raw.length,storedBytes:p.observation.storedBytes,
    selectedRows:observations.length,imageCount:observations.reduce((n,row)=>n+row.imageCount,0),
    fullCensus:false,galleryCoverageComplete:false,sourceRequests:0,hostRequests:0,remoteWrites:0,publicationAuthority:false,observations};
}

async function verifiedCurrentRows(restored,p){
  const manifestBytes=await fs.readFile(restored.paths['GENERATION.json']),manifest=parse(manifestBytes),
    sourceBytes=await fs.readFile(restored.paths['SOURCE.json']),source=georgiaProviderPreservingDescriptor(parse(sourceBytes)),
    normalizedBytes=await fs.readFile(restored.paths['NORMALIZED.json']),normalized=parse(normalizedBytes),snapshot=normalized.snapshot;
  need(hash(manifestBytes)===p.current.manifestSha256&&manifest.kind==='georgia-local-generation-v1'
    &&manifest.generationId===p.current.generationId&&manifest.rows===p.current.rows&&manifest.sourceRows===p.current.rows
    &&manifest.sourceObservedAt===p.current.sourceObservedAt&&manifest.pricingAsOf===p.current.pricingAsOf
    &&manifest.pricingRuntimeSha===p.current.runtimeSha&&same(manifest.source,source)
    &&source.sourceRoot===p.baseline.root&&same(source.sourceIdentity,p.baseline.identity)
    &&source.collection.sha256===p.baseline.collectionSha256,'generation_binding');
  for(const [key,name]of [['source','SOURCE.json'],['normalized','NORMALIZED.json'],['details','details.sqlite']]){
    const file=restored.receipt.files.find(row=>row.name===name),pin=manifest.files?.[key];
    need(pin?.name===name&&pin.bytes===file.bytes&&pin.sha256===file.sha256,'manifest_file_binding');
  }
  need(manifest.files.source.sha256===hash(sourceBytes)&&manifest.files.normalized.sha256===hash(normalizedBytes)
    &&normalized.kind==='georgia-normalized-source-v1'&&normalized.market==='georgia'
    &&normalized.sourceCollectionSha===p.baseline.collectionSha256&&normalized.sourceSnapshotSha256===manifest.sourceSnapshotSha256
    &&object(snapshot)&&snapshot.version===1&&snapshot.sourceCount===p.current.rows&&snapshot.updatedAt===p.current.sourceObservedAt
    &&digest(snapshot)===normalized.sourceSnapshotSha256&&Array.isArray(snapshot.items)&&snapshot.items.length===p.current.rows,'normalized_binding');
  const byId=new Map();for(const row of snapshot.items){need(nativeIdentity(row)&&!byId.has(row.id),'normalized_identity');byId.set(row.id,row);}
  const db=new DatabaseSync(restored.paths['details.sqlite'],{readOnly:true,allowExtension:false}),rows=[],
    normalizedToDetailIdentityFacts={make:{},model:{},year:{}};let admitted=0;
  try{db.exec('PRAGMA trusted_schema=OFF;');
    need(db.prepare('PRAGMA quick_check').get().quick_check==='ok'
      &&db.prepare('SELECT COUNT(*) n FROM offers').get().n===p.current.rows,'details_integrity');
    for(const saved of db.prepare('SELECT id,full_json,full_sha256,projection_json,projection_sha256,admitted FROM offers ORDER BY id').iterate()){
      need(hash(saved.full_json)===saved.full_sha256&&hash(saved.projection_json)===saved.projection_sha256,'detail_row_checksum');
      const full=JSON.parse(saved.full_json),projection=JSON.parse(saved.projection_json),original=byId.get(saved.id);
      need(original&&nativeIdentity(full)&&nativeIdentity(projection)&&full.id===saved.id&&projection.id===saved.id
        &&boundPath(full)!==null&&boundPath(full)===boundPath(original)
        &&['make','model','year'].every(key=>projection[key]===full[key])
        &&[0,1].includes(saved.admitted),'detail_identity');
      // The pinned pricing worker legitimately applies editorial and display
      // identity. Preserve that difference as evidence; source/native identity
      // is strict, but textual make/model/year equality is not a source fact.
      for(const key of Object.keys(normalizedToDetailIdentityFacts))add(normalizedToDetailIdentityFacts[key],factStatus(original,full,key));
      admitted+=saved.admitted;
      rows.push({id:full.id,sourceId:full.sourceId,sourceOfferId:full.sourceOfferId,market:full.market,make:full.make,model:full.model,year:full.year,
        images:full.images,cardImageUrl:full.cardImageUrl,updatedAt:full.updatedAt,operational:{sourceUrl:full.operational.sourceUrl}});
    }
    need(rows.length===p.current.rows&&admitted===manifest.rows,'details_row_counts');
  }finally{db.close();}
  return {rows,normalizedRows:snapshot.items,proof:{generationId:manifest.generationId,manifestSha256:hash(manifestBytes),
    sourceSha256:hash(sourceBytes),normalizedSha256:hash(normalizedBytes),normalizedBytes:normalizedBytes.length,
    sourceSnapshotSha256:normalized.sourceSnapshotSha256,detailsSha256:manifest.files.details.sha256,
    detailsBytes:manifest.files.details.bytes,detailRows:rows.length,admittedRows:admitted,fullAndProjectionChecksumsVerified:true,normalizedToDetailIdentityFacts}};
}

/** Only a safe report leaves this read-only process. Saved source arrays and
 * response bytes exist locally during verification and are never emitted. */
export async function readGeorgiaCurrentGalleryArchive({reader,temporaryRoot=os.tmpdir(),clock=Date.now}={}){
  const p=reader.pins,started=clock(),report={version:1,kind:'georgia-current-gallery-archive-readonly-v1',completed:false,
    currentGenerationId:p.current.generationId,currentReceiptSha256:p.current.receiptSha256,collectionSha256:p.baseline.collectionSha256,
    scope:{maximumGets:MAX_GETS,maximumElapsedMs:MAX_ELAPSED_MS,maximumResponseBytes:MAX_RESPONSE_BYTES,selectedGenerationFiles:SELECTED_FILES,maximumAcceptedReads:2,
      listRequests:0,sourceRequests:0,hostRequests:0,controlReads:0,foreignMarketReads:0,remoteWrites:0,
      fullSourceReplay:false,sourceCompleteness:false,marketCoverageComplete:false,publicationAuthority:false}};
  let temporary=null,phase='bucket_privacy';
  try{
    need((await reader.assertPrivateBucket())?.verified===true,'privacy');phase='accepted_before';
    const acceptedBefore=await reader.read(ACCEPTED_KEY);report.acceptedBeforeSha256=hash(acceptedBefore);
    phase='legacy_baseline';const baseline=await openGeorgiaProviderPreservingBaseline({identity:p.baseline.identity,
      storage:reader.baselineStorage,expectedCollectionSha256:p.baseline.collectionSha256});
    const s=baseline.summary;need(s.publishedGeorgiaRows===p.baseline.rows&&s.publishedProviderRows===0&&s.objectCount===p.baseline.objects
      &&s.publishedManifestSha256===p.baseline.publicManifestSha256&&s.objectInventorySha256===p.baseline.inventorySha256
      &&s.publishedMarketUpdatedAt===p.baseline.snapshotUpdatedAt&&s.checkedAt===p.baseline.verifiedAt,'baseline_binding');
    const legacyRows=baseline.objects.filter(row=>/^catalog\/generations\/[^/]+\/offers\/georgia\/chunk-\d{4,}\.json$/.test(row.key))
      .flatMap(row=>{const value=parse(row.bytes);need(Array.isArray(value),'legacy_chunk');return value;});
    report.baselineVerified={objects:s.objectCount,publicManifestSha256:s.publishedManifestSha256,inventorySha256:s.objectInventorySha256,
      snapshotUpdatedAt:s.publishedMarketUpdatedAt,archiveVerifiedAt:s.checkedAt,photoObservedAt:null,completeSupplierGallery:false};
    phase='current_details';temporary=await fs.mkdtemp(path.join(temporaryRoot,'georgia-current-gallery-archive-'));
    const restored=await restorePrivateParserGeneration({market:'georgia',storage:reader.generationStorage,owner:p.current.owner,
      expectedReceiptSha256:p.current.receiptSha256,outputDirectory:path.join(temporary,'selected'),names:SELECTED_FILES});
    const current=await verifiedCurrentRows(restored,p);report.currentInputProof=current.proof;
    phase='archive_comparison';report.census=projectGeorgiaCurrentGalleryArchive({legacyRows,currentRows:current.rows,normalizedRows:current.normalizedRows,pins:p});
    phase='saved_http_200';report.savedCapture=projectCurrentSavedHttp200(await reader.read(p.failed.key),{currentRows:current.rows,pins:p});
    phase='owned_four_gallery_observation';report.ownedObservation=await readOwnedObservation(reader,current.rows);
    phase='final_immutable_check';await reader.read(p.baseline.root+'collection.json');
    need((await reader.assertPrivateBucket())?.verified===true,'privacy');phase='accepted_after';
    const acceptedAfter=await reader.read(ACCEPTED_KEY);need(acceptedAfter.equals(acceptedBefore),'accepted_changed');
    report.acceptedAfterSha256=hash(acceptedAfter);report.acceptedUnchanged=true;
    need(clock()-started<MAX_ELAPSED_MS,'deadline');report.completed=true;
  }catch(error){report.failure={phase,errorCode:safe(error)};}
  finally{if(temporary)await fs.rm(temporary,{recursive:true,force:true});}
  report.observedAt=new Date(clock()).toISOString();report.elapsedMs=clock()-started;report.requests=reader.counts();return report;
}

export function verifyGeorgiaCurrentGalleryArchiveInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'&&environment.GITHUB_WORKFLOW_REF===WORKFLOW
    &&environment.GITHUB_JOB==='inspect','invocation');
  return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}
export async function georgiaCurrentGalleryArchiveMain({argv=process.argv.slice(2),root=ROOT,environment=process.env,fetcher=fetch,
  output=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
  try{need(argv.length===1&&['--verify','--inspect'].includes(argv[0]),'arguments');
    const invocation=verifyGeorgiaCurrentGalleryArchiveInvocation({root,environment});
    need(same(parse(await fs.readFile(path.join(root,PLAN))),currentGalleryArchivePlan()),'plan');
    if(argv[0]==='--verify'){output({version:1,kind:'georgia-current-gallery-archive-readonly-v1',verified:true});return 0;}
    const reader=createGeorgiaCurrentGalleryArchiveReader({environment,fetcher,pins:CURRENT_GALLERY_ARCHIVE_PINS});
    const report=await readGeorgiaCurrentGalleryArchive({reader});report.invocation=invocation;output(report);return report.completed?0:1;
  }catch(error){output({version:1,kind:'georgia-current-gallery-archive-readonly-v1',completed:false,errorCode:safe(error)});return 1;}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await georgiaCurrentGalleryArchiveMain();

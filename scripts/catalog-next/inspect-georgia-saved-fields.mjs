import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';
import {AUTOPAPA_HEADERS,autoPapaSourceUrl,parseAutoPapaSavedPage} from './georgia-autopapa-html.mjs';
import {AUTOPAPA_PROVIDER_SCOPE_SHA256,AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256} from './georgia-autopapa-provider-source.mjs';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url)),AUTO='autopapa_georgia_open',MY='myauto_georgia_list';
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const need=(value,code)=>{if(!value)throw Error('georgia_field_census_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value),natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),SHA=/^[a-f0-9]{64}$/;
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);for(const child of Object.values(value))freeze(child);}return value;};
const parse=bytes=>{try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('georgia_field_census_json');}};
const safe=error=>/^(?:georgia_field_census|georgia_autopapa_html|georgia_preserving|parser_storage|parser_generation|parser_market_scope)_[a-z0-9_]{2,100}$/.test(error?.message??'')
  ?error.message:'georgia_field_census_unavailable';
const MiB=1024**2,PART=8*MiB,BUCKET='/avtocena-staging-8120751',PREFIX='migration-staging/full-20261011/',PHYSICAL=BUCKET+'/'+PREFIX;
const selectedNames=['GENERATION.json','SOURCE.json','NORMALIZED.json','query.sqlite'];
const generationNames=['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','GENERATION.json','NORMALIZED.json',
  'PRICING_CONTEXT.tar.gz','RECONCILIATION.json','RUNTIME_CONTEXT.json','SOURCE.json','details.sqlite','query.sqlite','PRESENTATION.json','GALLERY_SOURCE.ndjson'];
// Native saved-gallery import1 (47739901226) recorded these exact private
// totals. A single selected file cannot exceed the known complete generation;
// no individual query-file size is inferred from that aggregate proof.
const PINNED_RAW_BYTES=313603349,PINNED_STORED_BYTES=79463469,PINNED_PARTS=47;
const fileLimits={'GENERATION.json':MiB,'SOURCE.json':MiB,'NORMALIZED.json':64*MiB,'query.sqlite':PINNED_RAW_BYTES};
const fields=['mileageKm','bodyType','transmission','drive'];
export const MARKER='.github/market-runs/georgia-saved-field-census-readonly.json';
export const OPERATION='inspect-georgia-saved-field-census';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-saved-fields.yml@refs/heads/main';
export const MAX_GETS=160,MAX_ELAPSED_MS=300000,MAX_RESPONSE_BYTES=256*MiB,MAX_SAMPLE_ROWS=24;
export const SAVED_FIELD_PINS=freeze({
  generation:{owner:{runId:'47739901226',attempt:'1',revision:'36c3030930bc5bb9a3032b4751d83d8e112176c8'},
    root:'catalog/market-rebuild/v1/georgia/runs/47739901226/1/generation',generationId:'gen_georgia_47739901226_1',
    receiptSha256:'ba9b5134172d2c28ca538a17a608d556dedaf2a72301f3727b3d54dc95765918',
    manifestSha256:'0a2847c351b3185b27c319c0f4a1a5257da416236228acb53d13e3db02c6b759',
    runtimeSha:'1d5bb7455c162a65bf06e1b20f392122badfad66',rows:14600,
    totalBytes:PINNED_RAW_BYTES,storedBytes:PINNED_STORED_BYTES,parts:PINNED_PARTS,
    sourceObservedAt:'2026-12-06T10:42:25.698Z',pricingAsOf:'2026-12-06T11:22:14.100Z'},
  source:{identity:{runId:'47640686836',attempt:'1',revision:'4b8d1f81be392735e444c8f64413c273af6d671d'},
    root:'catalog/market-rebuild/v1/georgia/runs/47640686836/1/source/',
    collectionSha256:'529c79fba5114414338da3631f606d58eeda453a450761ed081592bc35e2250a'},
  provider:{identity:{runId:'47616667691',attempt:'1',revision:'42fe569da49a0bee45ace9f80d66a1d5aeb47c30'},
    root:'catalog/market-rebuild/v1/georgia/runs/47616667691/1/source/providers/autopapa_georgia_open/',
    collectionSha256:'5dcc042fd89b45e8740c7295f5daec6947308d76bcfc7ae1edc311f4e888b5bd'},
  targets:['951653','951659','951664','951645','900410','913483'],
});
function checkedPins(input){
  const p=structuredClone(input);need(object(p)&&object(p.generation)&&object(p.source)&&object(p.provider),'pins');
  for(const key of ['generation','source','provider']){
    need(p[key].root===SAVED_FIELD_PINS[key].root,'pin_root');
    const owner=key==='generation'?'owner':'identity';need(same(p[key][owner],SAVED_FIELD_PINS[key][owner]),'pin_owner');
  }
  const g=p.generation;need(g.generationId===SAVED_FIELD_PINS.generation.generationId&&g.runtimeSha===SAVED_FIELD_PINS.generation.runtimeSha
    &&g.rows===14600&&g.sourceObservedAt===SAVED_FIELD_PINS.generation.sourceObservedAt&&g.pricingAsOf===SAVED_FIELD_PINS.generation.pricingAsOf
    &&same(p.targets,SAVED_FIELD_PINS.targets),'pin_scope');
  for(const value of [g.receiptSha256,g.manifestSha256,p.source.collectionSha256,p.provider.collectionSha256])need(SHA.test(value??''),'pin_digest');
  need(natural(g.totalBytes)&&g.totalBytes>0&&g.totalBytes<=PINNED_RAW_BYTES&&natural(g.storedBytes)&&g.storedBytes>0
    &&g.storedBytes<=PINNED_STORED_BYTES&&natural(g.parts)&&g.parts>0&&g.parts<=PINNED_PARTS,'pin_totals');
  // Smaller synthetic totals are accepted only with different fixture hashes.
  // The native receipt always requires its independently recorded exact totals.
  if(g.receiptSha256===SAVED_FIELD_PINS.generation.receiptSha256)need(g.totalBytes===PINNED_RAW_BYTES
    &&g.storedBytes===PINNED_STORED_BYTES&&g.parts===PINNED_PARTS,'native_total_pin');
  return freeze(p);
}
// Fixed quantiles of response sequence, including first/last. This sample is
// explicitly not a replay, completeness proof or a quota for the source.
export function sampledSequences(count){need(natural(count)&&count>0,'response_count');
  return [...new Set([1,Math.ceil(count/4),Math.ceil(count/2),Math.ceil(3*count/4),count])].sort((a,b)=>a-b);}

/** Native entry freezes all pins. Only a verified current receipt can unlock
 * four selected generation files; its SOURCE can unlock the exact provider
 * collection, then only five selected receipts and their immutable raw bodies.
 * The transport has no LIST, HEAD, state, host, supplier, write or retry path. */
export function createGeorgiaSavedFieldReader({environment=process.env,fetcher=fetch,clock=Date.now,pins=SAVED_FIELD_PINS}={}){
  const p=checkedPins(pins),allowed=new Map(),active=new Map(),started=clock();let receipt=null,source=null,collection=null,descriptors=null;
  let totalGets=0,responseBytes=0,bucketMetadataGets=0,objectGetsIncludingAcl=0;const httpStatuses={};
  const authorize=pin=>{need(object(pin)&&typeof pin.key==='string'&&SHA.test(pin.sha256??'')
    &&(pin.bytes===null||natural(pin.bytes)&&pin.bytes<=32*MiB),'object_pin');
    const old=allowed.get(pin.key);need(!old||same(old,pin),'object_pin_changed');allowed.set(pin.key,Object.freeze({...pin}));};
  authorize({key:p.generation.root+'/complete.json',bytes:null,sha256:p.generation.receiptSha256});
  const checkedFetch=async(url,init)=>{
    const u=new URL(url),q=[...u.searchParams],key=u.pathname===BUCKET?null:u.pathname.startsWith(PHYSICAL)?u.pathname.slice(PHYSICAL.length):undefined;
    need(init?.method==='GET'&&init.body===undefined&&init.redirect==='error'&&u.origin==='https://s3.regru.cloud'
      &&!u.username&&!u.password&&!u.hash&&key!==undefined,'readonly_request');
    const token=active.get(key);need(token,'unrequested_key');
    const operation=key===null?q.length===1&&['acl','policy'].includes(q[0][0])&&q[0][1]===''?q[0][0]:null
      :q.length===0?'body':q.length===1&&q[0][0]==='acl'&&q[0][1]===''?'acl':null;
    need(operation!==null&&!token.has(operation),'readonly_request');token.add(operation);
    need(totalGets<MAX_GETS&&clock()-started<MAX_ELAPSED_MS,'request_budget');totalGets++;
    if(key===null)bucketMetadataGets++;else objectGetsIncludingAcl++;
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
  function unlockGeneration(bytes){
    const r=parse(bytes),g=p.generation;need(r.version===1&&r.market==='georgia'&&r.kind==='georgia-private-generation-v1'
      &&same(r.owner,g.owner)&&r.root===g.root&&r.binding?.generationId===g.generationId
      &&r.binding?.generationManifestSha256===g.manifestSha256&&r.binding?.runtimeSha===g.runtimeSha
      &&Array.isArray(r.files)&&same(r.files.map(f=>f.name).sort(),[...generationNames].sort())
      &&r.totalBytes===g.totalBytes&&r.storedBytes===g.storedBytes&&r.files.every(file=>Array.isArray(file.parts))
      &&r.files.reduce((count,file)=>count+file.parts.length,0)===g.parts,'receipt_scope');
    descriptors={receiptSha256:g.receiptSha256,verified:false,files:r.files.length,parts:g.parts,totalBytes:r.totalBytes,storedBytes:r.storedBytes,
      maximumSelectedDecodedBytes:g.totalBytes,selectedDecodedBytes:null,selected:selectedNames.map(name=>{const file=r.files.find(row=>row.name===name);
        return {name,bytes:natural(file?.bytes)?file.bytes:null,partCount:Array.isArray(file?.parts)?file.parts.length:null,
          sha256:SHA.test(file?.sha256??'')?file.sha256:null,maximumBytes:Math.min(fileLimits[name],g.totalBytes)};})};
    const checked=(condition,name,predicate,code='file_scope')=>{if(!condition){descriptors.failure={name,predicate};need(false,code);}};
    const pending=[];let selectedBytes=0;
    for(const name of selectedNames){const file=r.files.find(row=>row.name===name);
      checked(file&&natural(file.bytes)&&file.bytes>0,name,'positive_integer_bytes');
      checked(file.bytes<=Math.min(fileLimits[name],g.totalBytes),name,'decoded_bytes_bound');
      checked(SHA.test(file.sha256??''),name,'sha256');
      checked(Array.isArray(file.parts)&&file.parts.length===Math.ceil(file.bytes/PART),name,'part_count');
      selectedBytes+=file.bytes;
      for(const [index,part]of file.parts.entries()){
        checked(part.key===g.root+'/files/'+name+'/'+index+'-'+part.sha256&&natural(part.bytes)&&part.bytes>0&&part.bytes<=PART
          &&SHA.test(part.sha256??''),name,'part_path_size_sha256','part_scope');
        pending.push({key:part.key,bytes:part.bytes,sha256:part.sha256});
      }
    }
    descriptors.selectedDecodedBytes=selectedBytes;checked(natural(selectedBytes)&&selectedBytes<=g.totalBytes,null,'selected_decoded_total');
    for(const pin of pending)authorize(pin);descriptors.verified=true;receipt=r;
  }
  function authorizeSource(bytes){
    need(receipt&&Buffer.isBuffer(bytes)&&hash(bytes)===receipt.binding.sourceDescriptorSha256,'source_descriptor_pin');
    const s=georgiaProviderPreservingDescriptor(parse(bytes)),ref=s.providerReferences[0];
    need(s.sourceRoot===p.source.root&&same(s.sourceIdentity,p.source.identity)&&s.collection.sha256===p.source.collectionSha256
      &&ref.sourceRoot===p.provider.root&&same(ref.identity,p.provider.identity)&&ref.collectionSha256===p.provider.collectionSha256,'source_scope');
    source=s;authorize({key:p.provider.root+'collection.json',bytes:null,sha256:p.provider.collectionSha256});return structuredClone(s);
  }
  function unlockProvider(bytes){
    const c=parse(bytes);need(source&&c.version===2&&c.kind==='georgia-provider-source-collection-v2'&&c.market==='georgia'
      &&c.sourceId===AUTO&&same(c.identity,p.provider.identity)&&[AUTOPAPA_PROVIDER_SCOPE_SHA256,AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256].includes(c.scopeSha256)
      &&c.captureComplete===true&&c.marketCoverageComplete===false&&c.sourceObservedAt===source.sourceObservedAt
      &&c.sourceStartedAt===source.sourceStartedAt&&c.sourceFinishedAt===source.sourceFinishedAt
      &&c.scopeSha256===source.providers[0].paginationProof.scopeSha256
      &&Array.isArray(c.responses)&&c.responses.length>0&&c.responses.length===source.providers[0].paginationProof.requestCount
      &&same(c.providers?.[0]?.paginationProof,source.providers[0].paginationProof)
      &&c.invocation?.key===p.provider.root+'invocation.json'&&SHA.test(c.invocation.sha256??''),'provider_scope');
    for(const [index,row]of c.responses.entries())need(row.sequence===index+1
      &&row.receipt?.key===p.provider.root+'response-receipts/autopapa-list/'+(index+1)+'.json'
      &&natural(row.receipt.bytes)&&row.receipt.bytes>0&&row.receipt.bytes<=MiB&&SHA.test(row.receipt.sha256??''),'response_reference');
    for(const sequence of sampledSequences(c.responses.length))authorize(c.responses[sequence-1].receipt);collection=c;
  }
  function unlockRaw(bytes,key){
    need(collection,'provider_not_open');const r=parse(bytes),ref=collection.responses[r.sequence-1];
    need(ref?.receipt.key===key&&sampledSequences(collection.responses.length).includes(r.sequence)
      &&r.version===2&&r.kind==='georgia-provider-source-response-v2'&&r.market==='georgia'&&r.sourceId===AUTO
      &&same(r.identity,p.provider.identity)&&r.scopeSha256===collection.scopeSha256
      &&r.invocationSha256===collection.invocation.sha256&&r.previousReceiptSha256===(collection.responses[r.sequence-2]?.receipt.sha256??null)
      &&natural(r.sourcePageNumber)&&r.sourcePageNumber>0&&r.sourcePageNumber<=source.providers[0].pageCount
      &&natural(r.attemptNumber)&&r.attemptNumber>0
      &&same(r.request,{method:'GET',url:autoPapaSourceUrl(r.sourcePageNumber),headersSha256:hash(JSON.stringify(AUTOPAPA_HEADERS)+'\n')})
      &&[r.requestedAt,r.receivedAt,r.parsedAt,collection.sourceStartedAt,collection.sourceFinishedAt].every(iso)
      &&collection.sourceStartedAt<=r.requestedAt&&r.requestedAt<=r.receivedAt&&r.receivedAt<=r.parsedAt&&r.parsedAt<=collection.sourceFinishedAt
      &&Number.isInteger(r.response?.httpStatus)&&r.response.httpStatus>=100&&r.response.httpStatus<=599
      &&typeof r.response.redirected==='boolean'&&['text/html','application/xhtml+xml','application/json','text/plain','application/octet-stream','other','missing'].includes(r.response.contentType)
      &&r.raw?.key===p.provider.root+'raw/autopapa-list/'+r.sequence+'.bin','response_binding');authorize(r.raw);
  }
  const read=async key=>{const pin=allowed.get(key);need(pin&&!active.has(key),'unreferenced_key');active.set(key,new Set());
    try{const value=await reg.read(key);need(value.found===true&&Buffer.isBuffer(value.data)
      &&(pin.bytes===null||value.data.length===pin.bytes)&&hash(value.data)===pin.sha256,'object_checksum');
      if(key===p.generation.root+'/complete.json')unlockGeneration(value.data);
      else if(key===p.provider.root+'collection.json')unlockProvider(value.data);
      else if(key.startsWith(p.provider.root+'response-receipts/'))unlockRaw(value.data,key);
      return value.data;
    }finally{active.delete(key);}};
  return Object.freeze({pins:p,assertPrivateBucket:privacy,read,authorizeSource,
    generationStorage:Object.freeze({root:p.generation.root,assertPrivateBucket:privacy,getBinary:async key=>({data:await read(key)})}),
    selectedFileDescriptors:()=>descriptors?structuredClone(descriptors):null,
    counts:()=>({totalGets,bucketMetadataGets,objectGetsIncludingAcl,responseBytes,httpStatuses:{...httpStatuses}})});
}

const identity=row=>object(row)&&row.market==='georgia'&&[AUTO,MY].includes(row.sourceId)&&/^[1-9]\d{4,31}$/.test(row.sourceOfferId??'')
  &&row.id===hash(row.sourceId+':'+row.sourceOfferId).slice(0,24);
const label=value=>typeof value==='string'&&value.length<=80&&!/[\x00-\x1f<>@]|https?:|\//i.test(value)?value.trim():null;
function scalar(value,field){if(value===null||value===undefined||value==='')return {status:'missing',value:null};
  if(field==='mileageKm')return typeof value==='number'&&Number.isFinite(value)&&value>=0?{status:'known',value}:{status:'invalid',value:null};
  const clean=label(value);return clean?{status:'known',value:clean}:{status:'invalid',value:null};}
function projectedFields(row){return Object.fromEntries(fields.map(field=>[field,scalar(row?.[field],field)]));}
function coverage(rows){
  const output={rows:rows.length,sourceCounts:{},fields:{}};
  for(const row of rows)output.sourceCounts[row.sourceId]=(output.sourceCounts[row.sourceId]??0)+1;
  for(const field of fields){const values=new Map(),statuses={known:0,missing:0,invalid:0},evidence={exact:0,missing:0,ambiguous:0,unrecorded:0,invalid:0};let zero=0;
    for(const row of rows){const s=scalar(row[field],field);statuses[s.status]++;if(field==='mileageKm'&&s.status==='known'&&s.value===0)zero++;
      if(field!=='mileageKm'&&s.status==='known')values.set(s.value,(values.get(s.value)??0)+1);
      const status=row.operational?.semanticEvidence?.[field]?.status;evidence[status===undefined?'unrecorded':['exact','missing','ambiguous'].includes(status)?status:'invalid']++;}
    output.fields[field]={...statuses,...(field==='mileageKm'?{zero,positive:statuses.known-zero}:{values:[...values].sort(([a],[b])=>a.localeCompare(b)).map(([value,count])=>({value,count}))}),semanticEvidence:evidence};
  }return output;
}
export function projectGeorgiaFieldCoverage(rows){need(Array.isArray(rows),'rows');const ids=new Set();
  for(const row of rows){need(identity(row)&&!ids.has(row.id),'row_identity');ids.add(row.id);}return coverage(rows);}

async function verifiedInputs(restored,p){
  const manifestBytes=await fs.readFile(restored.paths['GENERATION.json']),manifest=parse(manifestBytes);
  const sourceBytes=await fs.readFile(restored.paths['SOURCE.json']),source=georgiaProviderPreservingDescriptor(parse(sourceBytes));
  const normalizedBytes=await fs.readFile(restored.paths['NORMALIZED.json']),normalized=parse(normalizedBytes),snapshot=normalized.snapshot,g=p.generation;
  need(hash(manifestBytes)===g.manifestSha256&&manifest.kind==='georgia-local-generation-v1'&&manifest.generationId===g.generationId
    &&manifest.rows===g.rows&&manifest.sourceRows===g.rows&&manifest.sourceObservedAt===g.sourceObservedAt&&manifest.pricingAsOf===g.pricingAsOf
    &&manifest.pricingRuntimeSha===g.runtimeSha&&same(manifest.source,source),'generation_binding');
  for(const [key,name]of [['source','SOURCE.json'],['normalized','NORMALIZED.json'],['query','query.sqlite']]){
    const saved=restored.receipt.files.find(file=>file.name===name),pin=manifest.files?.[key];
    need(pin?.name===name&&pin.bytes===saved.bytes&&pin.sha256===saved.sha256,'manifest_file_binding');
  }
  need(normalized.kind==='georgia-normalized-source-v1'&&normalized.market==='georgia'&&normalized.sourceCollectionSha===p.source.collectionSha256
    &&normalized.sourceSnapshotSha256===manifest.sourceSnapshotSha256&&object(snapshot)&&snapshot.version===1&&snapshot.sourceCount===g.rows
    &&snapshot.updatedAt===g.sourceObservedAt&&digest(snapshot)===normalized.sourceSnapshotSha256&&Array.isArray(snapshot.items)&&snapshot.items.length===g.rows,'normalized_binding');
  return {manifest,source,sourceBytes,rows:snapshot.items,proof:{generationId:g.generationId,manifestSha256:hash(manifestBytes),
    sourceSha256:hash(sourceBytes),normalizedSha256:hash(normalizedBytes),normalizedBytes:normalizedBytes.length,
    querySha256:manifest.files.query.sha256,queryBytes:manifest.files.query.bytes,sourceSnapshotSha256:normalized.sourceSnapshotSha256}};
}

function queryCensus(filename,current,p){
  const db=new DatabaseSync(filename,{readOnly:true,allowExtension:false});
  try{db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');need(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok','query_integrity');
    const meta=JSON.parse(db.prepare("SELECT value FROM metadata WHERE key='manifest'").get()?.value??'null');
    need(meta?.kind==='georgia-query-index-v1'&&meta.layout==='filter-columns-with-separate-payloads-v3'&&meta.rows===p.generation.rows
      &&meta.binding?.generationId===p.generation.generationId&&meta.binding?.sourceCollectionSha===p.source.collectionSha256,'query_binding');
    const normalized=new Map(current.rows.map(row=>[row.id,row])),projections=[],matches=[];let compared=0;
    for(const saved of db.prepare('SELECT c.id,c.body_key,c.transmission_key,c.drive_key,c.mileage_filter,c.mileage_sort,p.projection_json FROM cards c JOIN card_payloads p ON p.id=c.id ORDER BY c.canonical_ordinal').iterate()){
      const row=JSON.parse(saved.projection_json),input=normalized.get(row.id);need(identity(row)&&row.id===saved.id&&input
        &&row.sourceId===input.sourceId&&row.sourceOfferId===input.sourceOfferId,'projection_identity');projections.push(row);compared++;
      if(p.targets.includes(row.sourceOfferId))matches.push({id:row.id,sourceId:row.sourceId,sourceOfferId:row.sourceOfferId,
        normalized:projectedFields(input),projection:projectedFields(row),index:{bodyType:label(saved.body_key),transmission:label(saved.transmission_key),drive:label(saved.drive_key),
          mileageFilter:scalar(saved.mileage_filter,'mileageKm'),mileageSort:scalar(saved.mileage_sort,'mileageKm')}});
    }
    need(compared===p.generation.rows&&db.prepare('SELECT COUNT(*) n FROM cards').get().n===compared
      &&db.prepare('SELECT COUNT(*) n FROM card_payloads').get().n===compared,'query_rows');
    const distributions={};for(const [name,column]of [['bodyType','body_key'],['transmission','transmission_key'],['drive','drive_key']]){
      distributions[name]=db.prepare('SELECT '+column+' value,COUNT(*) count FROM cards GROUP BY '+column+' ORDER BY '+column).all()
        .map(row=>{need(row.value===''||label(row.value)!==null,'query_label');return {value:row.value,count:row.count};});}
    const mileage=db.prepare('SELECT COUNT(*) rows,COUNT(mileage_filter) filterKnown,COUNT(mileage_sort) sortKnown,COALESCE(SUM(mileage_sort=0),0) zero FROM cards').get();
    return {coverage:coverage(projections),index:{rows:compared,keys:distributions,mileage:{...mileage,filterUnknown:compared-mileage.filterKnown,sortUnknown:compared-mileage.sortKnown}},
      targetRows:matches,missingTargetIds:p.targets.filter(id=>!matches.some(row=>row.sourceOfferId===id)),projections:new Map(projections.map(row=>[row.id,row]))};
  }finally{db.close();}
}

/** Diagnostic signals only: nearby kilometre text or a data attribute is not
 * promoted to an authoritative odometer or body value by this observer. */
export function projectGeorgiaRawFieldSignals(row){
  need(object(row?.rawCard)&&typeof row.rawCard.html==='string'&&hash(row.rawCard.html)===row.rawCard.sha256,'raw_card');
  const html=row.rawCard.html,text=html.replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/g,' ').replace(/\s+/g,' ');
  const attributes=[];
  for(const match of html.matchAll(/\b((?:data-|itemprop)[\w-]*)\s*=\s*(["'])(.*?)\2/gi)){
    const name=match[1].toLowerCase(),value=match[3];if(!/mileage|odometer|body|transmission|gear|drive|car.run/.test(name+' '+(name==='itemprop'?value:'')))continue;
    attributes.push({name,valueSha256:hash(value),numericOrUnitValue:/^[\d .,]+(?:km|mi|miles|KMT)?$/.test(value)&&value.length<=40?value:null,
      semanticName:name==='itemprop'&&/^(?:mileageFromOdometer|bodyType|vehicleTransmission|driveWheelConfiguration)$/i.test(value)?value:null});
  }
  const mileageTokens=[...text.matchAll(/\b\d[\d .,]{0,24}\s*(?:km|kms|kilomet(?:er|re)s?|miles?|км)\b/gi)].map(match=>match[0].trim());
  const structured=(row.rawCard.structured??[]).map(value=>({
    mileagePresent:Object.hasOwn(value,'mileageFromOdometer'),mileageValueType:typeof value.mileageFromOdometer?.value,
    mileageValue:typeof value.mileageFromOdometer?.value==='number'?value.mileageFromOdometer.value:
      typeof value.mileageFromOdometer?.value==='string'&&/^[\d ,.]{1,32}$/.test(value.mileageFromOdometer.value)?value.mileageFromOdometer.value:null,
    mileageUnit:label(value.mileageFromOdometer?.unitCode??value.mileageFromOdometer?.unitText),
    bodyType:label(value.bodyType),transmission:label(value.vehicleTransmission),drive:label(value.driveWheelConfiguration)}));
  return {rawCardSha256:row.rawCard.sha256,boundary:row.rawCard.boundary,
    attributeCount:attributes.length,attributes:attributes.slice(0,12),attributeDetailsTruncated:attributes.length>12,
    mileageTokenCount:mileageTokens.length,mileageTokens:mileageTokens.slice(0,6),
    bodyWordTokens:[...new Set((text.match(/\b(?:SUV|sedan|hatchback|wagon|coupe|convertible|cabriolet|minivan|pickup|crossover)\b/gi)??[]).map(value=>value.toLowerCase()))],
    structuredCount:structured.length,structured:structured.slice(0,4),structuredDetailsTruncated:structured.length>4,
    parserFacts:Object.fromEntries(fields.map(field=>{const fact=row.facts?.[field];return [field,{evidenceStatus:fact?.status??'unrecorded',...scalar(fact?.value,field)}];}))};
}

async function sampleSavedLists(reader,current,query){
  const p=reader.pins,c=parse(await reader.read(p.provider.root+'collection.json')),normalized=new Map(current.rows.map(row=>[row.id,row]));
  const result={providerCollectionSha256:p.provider.collectionSha256,totalSavedResponses:c.responses.length,
    selection:'first_quartile_half_third_quartile_last_response',sequences:sampledSequences(c.responses.length),
    fullSourceReplay:false,absenceProvesWholeSourceAbsence:false,pages:[],sampledRows:0,rowsWithMileageSignal:0,rowsWithBodySignal:0,rows:[]};
  for(const sequence of result.sequences){const ref=c.responses[sequence-1],r=parse(await reader.read(ref.receipt.key)),raw=await reader.read(r.raw.key);
    const item={sequence,sourcePageNumber:r.sourcePageNumber,observedAt:r.receivedAt,httpStatus:r.response.httpStatus,
      receiptSha256:ref.receipt.sha256,rawSha256:hash(raw),rawBytes:raw.length,parsed:false};result.pages.push(item);
    if(r.response.httpStatus!==200){item.skippedSavedNon200=true;continue;}
    need(r.response.redirected===false&&['text/html','application/xhtml+xml'].includes(r.response.contentType)&&r.failure===null,'sample_response');
    const page=parseAutoPapaSavedPage(raw,r.request.url);
    const analysis={sourcePageNumber:page.pageNumber,pagination:page.pagination,diagnostics:page.diagnostics,
      rows:page.items.map(row=>({sourceOfferId:row.sourceOfferId,rawRowSha256:digest(row)}))};need(same(analysis,r.analysis),'sample_analysis_changed');
    item.parsed=true;item.rows=page.items.length;item.parserCoverage={};
    for(const field of fields){const counts={exact:0,missing:0,ambiguous:0,unrecorded:0};
      for(const row of page.items){const status=row.facts?.[field]?.status??'unrecorded';need(Object.hasOwn(counts,status),'fact_status');counts[status]++;}item.parserCoverage[field]=counts;}
    item.rowsWithMileageSignal=0;item.rowsWithBodySignal=0;
    for(const [index,row]of page.items.entries()){const signals=projectGeorgiaRawFieldSignals(row),id=hash(AUTO+':'+row.sourceOfferId).slice(0,24),input=normalized.get(id),projection=query.projections.get(id);
      const mileage=signals.mileageTokenCount>0||signals.structured.some(value=>value.mileagePresent)||signals.attributes.some(value=>/mileage|odometer|run/.test(value.name+' '+value.semanticName));
      const body=signals.bodyWordTokens.length>0||signals.structured.some(value=>value.bodyType)||signals.attributes.some(value=>/body/i.test(value.name+' '+value.semanticName));
      result.sampledRows++;if(mileage){result.rowsWithMileageSignal++;item.rowsWithMileageSignal++;}if(body){result.rowsWithBodySignal++;item.rowsWithBodySignal++;}
      if((index<4||p.targets.includes(row.sourceOfferId))&&result.rows.length<MAX_SAMPLE_ROWS)result.rows.push({sequence,sourceOfferId:row.sourceOfferId,id,
        sourceId:AUTO,currentNormalizedPresent:Boolean(input),currentProjectionPresent:Boolean(projection),
        sameObservationAsNormalized:input?.updatedAt===r.receivedAt,signals,normalized:input?projectedFields(input):null,projection:projection?projectedFields(projection):null});
    }
  }return result;
}

export async function readGeorgiaSavedFieldCensus({reader,temporaryRoot=os.tmpdir(),clock=Date.now}={}){
  const p=reader.pins,started=clock(),report={version:1,kind:'georgia-saved-field-census-readonly-v1',completed:false,
    generationId:p.generation.generationId,manifestSha256:p.generation.manifestSha256,receiptSha256:p.generation.receiptSha256,
    scope:{maximumGets:MAX_GETS,maximumElapsedMs:MAX_ELAPSED_MS,maximumResponseBytes:MAX_RESPONSE_BYTES,
      selectedGenerationFiles:selectedNames,maximumDecodedFileBytes:fileLimits,maximumSampledResponses:5,maximumSampleRows:MAX_SAMPLE_ROWS,
      listRequests:0,sourceRequests:0,hostRequests:0,stateReads:0,controlReads:0,remoteWrites:0,
      fullSourceReplay:false,sourceCompleteness:false,marketCoverageComplete:false,publicationAuthority:false}};
  let temporary=null,phase='bucket_privacy';
  try{need((await reader.assertPrivateBucket())?.verified===true,'privacy');phase='current_saved_inputs';
    temporary=await fs.mkdtemp(path.join(temporaryRoot,'georgia-field-census-'));
    const restored=await restorePrivateParserGeneration({market:'georgia',storage:reader.generationStorage,owner:p.generation.owner,
      expectedReceiptSha256:p.generation.receiptSha256,outputDirectory:path.join(temporary,'selected'),names:selectedNames});
    const current=await verifiedInputs(restored,p);reader.authorizeSource(current.sourceBytes);report.inputProof=current.proof;
    phase='normalized_census';report.normalized=projectGeorgiaFieldCoverage(current.rows);
    phase='query_census';const query=queryCensus(restored.paths['query.sqlite'],current,p);
    report.preparedProjection=query.coverage;report.queryIndex=query.index;report.targetRows=query.targetRows;report.missingTargetIds=query.missingTargetIds;
    phase='saved_listing_sample';report.savedListingSample=await sampleSavedLists(reader,current,query);
    phase='final_immutable_check';await reader.read(p.provider.root+'collection.json');await reader.read(p.generation.root+'/complete.json');
    need((await reader.assertPrivateBucket())?.verified===true&&clock()-started<MAX_ELAPSED_MS,'final_privacy');report.completed=true;
  }catch(error){report.failure={phase,errorCode:safe(error)};}
  finally{if(temporary)await fs.rm(temporary,{recursive:true,force:true});}
  report.selectedFileDescriptors=reader.selectedFileDescriptors();
  report.observedAt=new Date(clock()).toISOString();report.elapsedMs=clock()-started;report.requests=reader.counts();return report;
}
export function verifyGeorgiaSavedFieldInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'&&environment.GITHUB_WORKFLOW_REF===WORKFLOW
    &&environment.GITHUB_JOB==='inspect','invocation');
  return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}
export async function georgiaSavedFieldMain({argv=process.argv.slice(2),root=ROOT,environment=process.env,fetcher=fetch,
  output=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
  try{need(argv.length===1&&['--verify','--inspect'].includes(argv[0]),'arguments');const invocation=verifyGeorgiaSavedFieldInvocation({root,environment});
    if(argv[0]==='--verify'){output({version:1,kind:'georgia-saved-field-census-readonly-v1',verified:true});return 0;}
    const reader=createGeorgiaSavedFieldReader({environment,fetcher,pins:SAVED_FIELD_PINS});
    const report=await readGeorgiaSavedFieldCensus({reader});report.invocation=invocation;output(report);return report.completed?0:1;
  }catch(error){output({version:1,kind:'georgia-saved-field-census-readonly-v1',completed:false,errorCode:safe(error)});return 1;}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await georgiaSavedFieldMain();

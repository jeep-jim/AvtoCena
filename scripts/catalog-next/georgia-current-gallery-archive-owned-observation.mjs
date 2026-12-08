import {createHash} from 'node:crypto';
import {parseAutoPapaSavedGallery,isVerifiedAutoPapaGallery} from './georgia-autopapa-gallery.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value),SHA=/^[a-f0-9]{64}$/,PART=8*1024**2;
const need=(value,code)=>{if(!value)throw Error('georgia_current_gallery_archive_'+code);};
const exact=(value,keys)=>object(value)&&Object.keys(value).sort().join(',')===[...keys].sort().join(',');
const order=value=>Array.isArray(value)?value.map(order):object(value)?Object.fromEntries(Object.keys(value).sort().map(key=>[key,order(value[key])])):value;
const same=(a,b)=>JSON.stringify(order(a))===JSON.stringify(order(b));
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const verifiedManifests=new WeakMap(),verifiedJournals=new WeakMap();
const freeze=value=>{if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};

// Already saved by a separately reviewed native observation. Reading these
// existing own bytes confers no capability to reproduce its source/host calls.
export const CURRENT_OWNED_OBSERVATION_PINS=freeze({
  owner:{runId:'47978170341',attempt:'1',revision:'aab34821b795f8006fd9e52a7767b24344109d91'},
  root:'catalog/market-rebuild/v1/georgia/runs/47978170341/1/generation',
  manifestSha256:'a175d43537a4770f0c0ba7ed1f17620f661a15e1cbfb0c6e631efd6f056336dd',
  rawSha256:'5f25ec27cb70c48c8139f659f31cfd0d4490a8e58cfe3c8c53b57785409ae3de',rawBytes:290296,storedBytes:75866,parts:1,
  offerIds:['50439415c87c1577babe20ab','e9d3c1484e17b816f8a8be2a','000500e5797fca7d59fbe502','0009fd3c689e17a9fc151a22'],
  imageCounts:[15,18,17,17],
  inputCapture:{owner:{runId:'47975275844',attempt:'1',revision:'c0c7ed2e59c0491e1bb023cdb3aa6f1a0e712c2d'},
    manifestSha256:'9b6e1df4d8cfb57c98cde382aa6d18ccd348d5888b58c8adc00b7e5a1d775c98',
    rawJournalSha256:'8bd71163f2342f87e22a341ddf1b3cb6bc552876ed292119bbee7c791bb8d9da',rawBytes:30484,storedBytes:11262,parts:1},
});

export function checkedOwnedObservationPins(input){
  const p=structuredClone(input),f=CURRENT_OWNED_OBSERVATION_PINS;
  need(object(p)&&same(p.owner,f.owner)&&p.root===f.root&&same(p.inputCapture,f.inputCapture)
    &&p.parts===1&&[p.manifestSha256,p.rawSha256].every(value=>SHA.test(value??''))
    &&[p.rawBytes,p.storedBytes].every(value=>Number.isSafeInteger(value)&&value>0&&value<=PART)
    &&Array.isArray(p.offerIds)&&p.offerIds.length===4&&new Set(p.offerIds).size===4&&p.offerIds.every(id=>/^[a-f0-9]{24}$/.test(id??''))
    &&Array.isArray(p.imageCounts)&&p.imageCounts.length===4&&p.imageCounts.every(n=>Number.isSafeInteger(n)&&n>0),'owned_pins');
  return freeze(p);
}
export function checkedOwnedObservationManifest(bytes,{pins=CURRENT_OWNED_OBSERVATION_PINS,parent,rows}={}){
  const p=checkedOwnedObservationPins(pins);need(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=PART&&hash(bytes)===p.manifestSha256,'owned_manifest_hash');
  const m=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  need(exact(m,['version','kind','market','owner','parent','inputCapture','selection','targetBindingsSha256','selectedRows','census',
    'observedRows','completed','fullCensus','galleryCoverageComplete','files','observedAt','coverage','sourceRequests','historicalFxRequests',
    'officialFxRequests','pricingCalculations','generationWrites','marketStateWrites','hostCatalogWrites','otherMarketWrites','encyclopediaWrites',
    'deletions','published','publicationAuthority'])
    &&m.version===1&&m.kind==='georgia-private-gallery-host-observation-v1'&&m.market==='georgia'&&same(m.owner,p.owner)
    &&same(m.parent,parent)&&same(m.inputCapture,p.inputCapture)&&m.selection==='exact_failed_first_batch'
    &&m.selectedRows===4&&m.census===rows&&m.observedRows===4&&m.completed===true&&m.fullCensus===false
    &&m.galleryCoverageComplete===false&&m.published===false&&m.publicationAuthority===false&&m.sourceRequests===4
    &&SHA.test(m.targetBindingsSha256??'')&&iso(m.observedAt)
    &&same(m.coverage,{httpStatuses:{'200':4},verifiedGalleryRows:4,verifiedImages:p.imageCounts.reduce((n,v)=>n+v,0),transportFailures:0})
    &&['historicalFxRequests','officialFxRequests','pricingCalculations','generationWrites','marketStateWrites','hostCatalogWrites',
      'otherMarketWrites','encyclopediaWrites','deletions'].every(key=>m[key]===0),'owned_manifest_binding');
  need(Array.isArray(m.files)&&m.files.length===1,'owned_file');const file=m.files[0];
  need(exact(file,['name','bytes','sha256','parts'])&&file.name==='GALLERY_SOURCE.ndjson'
    &&file.bytes===p.rawBytes&&file.sha256===p.rawSha256&&Array.isArray(file.parts)&&file.parts.length===p.parts,'owned_file');
  let stored=0;
  for(const [index,part]of file.parts.entries()){
    need(exact(part,['key','bytes','sha256','encoding','rawBytes','rawSha256'])&&['gzip','identity'].includes(part.encoding)
      &&[part.sha256,part.rawSha256].every(value=>SHA.test(value??''))&&Number.isSafeInteger(part.bytes)&&part.bytes>0&&part.bytes<=PART
      &&part.rawBytes===Math.min(PART,file.bytes-index*PART)&&part.key===p.root+'/files/GALLERY_SOURCE.ndjson/'+index+'-'+part.sha256,'owned_part');
    stored+=part.bytes;
  }
  need(stored===p.storedBytes,'owned_stored_bytes');freeze(m);
  verifiedManifests.set(m,{pinsDigest:digest(order(p)),manifestSha256:hash(bytes),parent:m.parent});return m;
}

/** Pure saved-byte parsing. Only this parser's complete response proof is
 * reported; the old capture's transport is never imported or called. */
export function projectOwnedObservationJournal(raw,{pins=CURRENT_OWNED_OBSERVATION_PINS,manifest,currentRows}={}){
  const p=checkedOwnedObservationPins(pins),authority=verifiedManifests.get(manifest);
  need(authority&&authority.pinsDigest===digest(order(p)),'owned_manifest_authority');
  need(Array.isArray(currentRows),'owned_current_rows');
  need(Buffer.isBuffer(raw)&&raw.length===p.rawBytes&&hash(raw)===p.rawSha256&&raw.at(-1)===10,'owned_raw');
  const lines=new TextDecoder('utf-8',{fatal:true}).decode(raw).slice(0,-1).split('\n');need(lines.length===4,'owned_records');
  const records=lines.map(line=>JSON.parse(line)),targets=[],galleries=[];
  for(const [index,record]of records.entries()){
    need(exact(record,['version','sourceOfferId','offerId','sourceUrl','observedAt','responseUrl','httpStatus','contentType','body'])
      &&record.version===1&&record.offerId===p.offerIds[index]&&record.httpStatus===200&&record.responseUrl===record.sourceUrl
      &&iso(record.observedAt)&&record.observedAt<=manifest.observedAt&&exact(record.body,['bytes','sha256','base64'])
      &&typeof record.body.base64==='string'&&Number.isSafeInteger(record.body.bytes)&&record.body.bytes>0&&record.body.bytes<=4*1024**2,'owned_record');
    const body=Buffer.from(record.body.base64,'base64');need(body.length===record.body.bytes&&body.toString('base64')===record.body.base64
      &&hash(body)===record.body.sha256,'owned_body');
    const gallery=parseAutoPapaSavedGallery({...record,bytes:body,expectedBytes:record.body.bytes,expectedSha256:record.body.sha256});
    need(isVerifiedAutoPapaGallery(gallery)&&gallery.images.length===p.imageCounts[index],'owned_gallery');
    const current=currentRows.find(row=>row.id===record.offerId);
    need(current?.sourceId==='autopapa_georgia_open'&&current.market==='georgia'&&current.sourceOfferId===record.sourceOfferId
      &&hash(current.sourceId+':'+current.sourceOfferId).slice(0,24)===current.id,'owned_current_identity');
    targets.push({sourceOfferId:record.sourceOfferId,offerId:record.offerId,sourceUrl:record.sourceUrl});
    galleries.push({record,gallery,current});
  }
  need(digest(targets)===manifest.targetBindingsSha256,'owned_target_bindings');
  // These verified objects stay in the caller's local process. Its fixed safe
  // projection emits counts, provenance hashes and public IDs, never URLs/raw.
  const result=Object.freeze(galleries.map(({record,gallery,current})=>Object.freeze({record:freeze(record),gallery,current:freeze(structuredClone(current))})));
  verifiedJournals.set(result,freeze({version:1,kind:'georgia-verified-owned-gallery-observation-v1',
    manifestSha256:authority.manifestSha256,rawJournalSha256:hash(raw),rawBytes:raw.length,parent:authority.parent,
    manifest,pins:p,rawFile:manifest.files[0],records:result,
    offerIds:[...p.offerIds],imageCounts:result.map(row=>row.gallery.images.length),
    observedAt:result.map(row=>row.record.observedAt),selectedRows:4,completeSupplierGalleries:true,fullCensus:false,publicationAuthority:false}));
  return result;
}

/** Process-local proof; serialized flags or fabricated arrays have no authority. */
export function ownedObservationJournalProof(value){
  const proof=verifiedJournals.get(value);need(proof,'owned_journal_authority');return proof;
}

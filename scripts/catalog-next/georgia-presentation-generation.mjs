import fs from 'node:fs/promises';
import {constants,createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createInterface} from 'node:readline';
import {gzipSync,gunzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {georgiaPreparedGenerationProof,georgiaSourceDescriptor} from './georgia-generation.mjs';
import {buildGeorgiaQueryIndex,openGeorgiaQuerySemantics} from './georgia-query-index.mjs';
import {isVerifiedAutoPapaGallery,isAutoPapaDecorativeImageUrl} from './georgia-autopapa-gallery.mjs';
import {parseAutoPapaSavedFacts,isVerifiedAutoPapaSavedFacts} from './georgia-autopapa-saved-facts.mjs';
import {verifyGeorgiaHistoricalFx} from './georgia-presentation-fx.mjs';
import {isGeorgiaGalleryAccessChallenge,isVerifiedGeorgiaGallerySelection,isVerifiedGeorgiaGalleryAccessRefusal,exactGeorgiaGalleryQueueResponse} from './georgia-presentation-capture.mjs';
import {RETAINED_GALLERY_FILE,checkedGeorgiaRetainedGalleries} from './georgia-retained-gallery.mjs';
import {preparedCurrencyRateComparison} from '../../apps/web/lib/catalog/prepared-price-comparison.ts';

const SHA=/^[a-f0-9]{64}$/,GEN=/^gen_georgia_[1-9]\d*_1$/,AUTO='autopapa_georgia_open';
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const need=(value,reason)=>{if(!value)throw Error('georgia_presentation_generation_'+reason);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const parentNames=['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','GENERATION.json','NORMALIZED.json',
  'PRICING_CONTEXT.tar.gz','RECONCILIATION.json','RUNTIME_CONTEXT.json','SOURCE.json','details.sqlite','query.sqlite'];
const copyNames=['FILTER_SEMANTICS.json','FX_RECEIPT.json','NORMALIZED.json','PRICING_CONTEXT.tar.gz','RUNTIME_CONTEXT.json','SOURCE.json'];
const names={details:'details.sqlite',query:'query.sqlite',semantics:'FILTER_SEMANTICS.json',fx:'FX_RECEIPT.json',
  context:'RUNTIME_CONTEXT.json',source:'SOURCE.json',normalized:'NORMALIZED.json',reconciliation:'RECONCILIATION.json',
  dispositions:'DISPOSITIONS.ndjson',manifest:'GENERATION.json',pricingContext:'PRICING_CONTEXT.tar.gz',
  presentation:'PRESENTATION.json',gallerySource:'GALLERY_SOURCE.ndjson',retainedGallerySource:RETAINED_GALLERY_FILE};
const statEqual=(a,b)=>a.ino===b.ino&&a.dev===b.dev&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
const rateKeys=['currency','cbrRate','nominal','effectiveRate','rateDate','rateSource'];
const comparisonKeys=['previousEffectiveRate','previousRateDate','rateDelta'];
const offerRatePaths=[['calculationSnapshot','currencyRate'],['savedCalculationPreview','currencyRate'],['deliveredCalculationPreview','currencyRate']];
const galleryJournalFields=['version','sourceOfferId','offerId','sourceUrl','observedAt','responseUrl','httpStatus','contentType'];

async function sealFile(filename){
  const before=await fs.lstat(filename);
  need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1,'file_type');
  const sum=createHash('sha256');let bytes=0;
  for await(const chunk of createReadStream(filename)){sum.update(chunk);bytes+=chunk.length;}
  need(bytes===before.size&&statEqual(before,await fs.lstat(filename)),'file_changed');
  return {name:path.basename(filename),bytes,sha256:sum.digest('hex')};
}
async function checkedPath(filename,pin){
  need(object(pin)&&typeof pin.name==='string'&&path.basename(pin.name)===pin.name&&natural(pin.bytes)&&SHA.test(pin.sha256??''),'file_pin');
  need(path.basename(filename)===pin.name,'file_path');const actual=await sealFile(filename);
  need(same(actual,{name:pin.name,bytes:pin.bytes,sha256:pin.sha256}),'file_checksum');return actual;
}
async function checkedFile(directory,pin){return checkedPath(path.join(directory,pin.name),pin);}
async function writeJson(filename,value){
  await fs.writeFile(filename,JSON.stringify(value),{flag:'wx',mode:0o600});return sealFile(filename);
}
async function readJson(directory,name){return JSON.parse(await fs.readFile(path.join(directory,name),'utf8'));}
async function* lines(filename){
  const stream=createReadStream(filename),reader=createInterface({input:stream,crlfDelay:Infinity});
  try{for await(const line of reader){need(line.length>0,'blank_journal_line');yield line;}}
  finally{reader.close();stream.destroy();}
}
function checkedGalleryJournalRow(line,filter=false){
  const checkedBody=body=>{
    need(object(body)&&same(Object.keys(body).sort(),['base64','bytes','sha256'])
      &&typeof body.base64==='string'&&natural(body.bytes)&&SHA.test(body.sha256??''),'gallery_journal_shape');
    const bytes=Buffer.from(body.base64,'base64');
    need(bytes.toString('base64')===body.base64&&bytes.length===body.bytes&&hash(bytes)===body.sha256,'gallery_journal_body');
  };
  const row=JSON.parse(line),extra=Object.hasOwn(row??{},'attempts')?['attempts']:[];
  if(filter&&row?.errorCode==='gallery_access_challenge')extra.push('errorCode');
  need(object(row)&&same(Object.keys(row).sort(),[...galleryJournalFields,'body',...extra].sort())&&row.version===1,'gallery_journal_shape');
  checkedBody(row.body);
  if(row.errorCode)need(row.httpStatus===200&&isGeorgiaGalleryAccessChallenge(Buffer.from(row.body.base64,'base64')),'challenge_binding');
  if(Object.hasOwn(row,'attempts')){
    need(Array.isArray(row.attempts)&&row.attempts.length>0&&row.attempts.length<=4,'gallery_attempts');
    let observedAt='';
    for(const attempt of row.attempts){
      need(object(attempt)&&same(Object.keys(attempt).sort(),['body','contentType','httpStatus','observedAt','responseUrl'])
        &&iso(attempt.observedAt)&&attempt.observedAt>=observedAt&&attempt.observedAt<=row.observedAt
        &&typeof attempt.responseUrl==='string'&&typeof attempt.contentType==='string'
        &&Number.isInteger(attempt.httpStatus)&&attempt.httpStatus>=0&&attempt.httpStatus<=599
        &&![401,403,404,410,429].includes(attempt.httpStatus),'gallery_attempts');
      checkedBody(attempt.body);observedAt=attempt.observedAt;
    }
  }
  return row;
}
async function* boundGalleryRecords(records,filename){
  const raw=lines(filename)[Symbol.asyncIterator](),fields=galleryJournalFields;
  try{
    for await(const record of records){
      const next=await raw.next();need(!next.done,'gallery_journal_missing');const row=checkedGalleryJournalRow(next.value);
      const extra=Object.hasOwn(row??{},'attempts')?['attempts']:[];
      need(object(record)&&same(Object.keys(record).sort(),[...fields,'body','gallery','errorCode',...extra].sort())
        &&fields.every(field=>record[field]===row[field])&&object(record.body)
        &&same(Object.keys(record.body).sort(),['bytes','sha256'])
        &&record.body.bytes===row.body.bytes&&record.body.sha256===row.body.sha256
        &&same(record.attempts,row.attempts),'gallery_journal_binding');
      let savedFacts=null;
      if(row.httpStatus===200)try{
        const bytes=Buffer.from(row.body.base64,'base64');
        savedFacts=parseAutoPapaSavedFacts({...row,bytes,expectedBytes:row.body.bytes,expectedSha256:row.body.sha256});
        need(isVerifiedAutoPapaSavedFacts(savedFacts)&&savedFacts.offerId===record.offerId
          &&savedFacts.sourceOfferId===record.sourceOfferId&&savedFacts.sourceUrl===record.sourceUrl
          &&savedFacts.observedAt===record.observedAt&&same(savedFacts.body,record.body),'saved_facts_authority');
      }catch(error){need(/^georgia_autopapa_saved_facts_[a-z0-9_]+$/.test(error?.message??''),'saved_facts_parser');}
      yield {record,journalLineSha256:hash(next.value),savedFacts};
    }
    need((await raw.next()).done,'gallery_journal_extra');
  }finally{await raw.return?.();}
}
async function checkedRefusalArchiveParts(sourcePin,generationId){
  const partSize=8*1024*1024,match=/^gen_georgia_([1-9]\d*)_1$/.exec(generationId);
  need(match&&sourcePin.bytes>0&&sourcePin.parts.length===Math.ceil(sourcePin.bytes/partSize),'gallery_refusal_parts');
  const root='catalog/market-rebuild/v1/georgia/runs/'+match[1]+'/1/generation/files/GALLERY_SOURCE.ndjson/';
  const handle=await fs.open(sourcePin.filename,'r');
  try{for(const [index,part] of sourcePin.parts.entries()){
    const length=Math.min(partSize,sourcePin.bytes-index*partSize),raw=Buffer.allocUnsafe(length);let read=0;
    while(read<length){const result=await handle.read(raw,read,length-read,index*partSize+read);need(result.bytesRead>0,'gallery_refusal_parts');read+=result.bytesRead;}
    const packed=gzipSync(raw,{level:6}),encoding=packed.length<raw.length?'gzip':'identity',bytes=encoding==='gzip'?packed:raw;
    need(same(part,{key:root+index+'-'+hash(bytes),bytes:bytes.length,sha256:hash(bytes),encoding,rawBytes:raw.length,rawSha256:hash(raw)}),'gallery_refusal_parts');
  }}finally{await handle.close();}
}
async function checkedRefusalRecords({proof,sourcePin,expected,generationId,coverage,summaries,check}){
  need(proof.census===expected.size&&natural(proof.attemptedRows)&&proof.attemptedRows>0
    &&natural(proof.refusedRows)&&(isVerifiedGeorgiaGallerySelection(proof)?proof.refusedRows===0:proof.refusedRows>0)&&proof.refusedRows<=proof.attemptedRows
    &&natural(proof.unattemptedRows)&&proof.attemptedRows+proof.unattemptedRows===proof.census
    &&natural(proof.sourceRequests)&&proof.sourceRequests>=proof.attemptedRows
    &&proof.historicalFxRequests===1,'gallery_refusal_counts');
  await checkedRefusalArchiveParts(sourcePin,generationId);
  const seen=new Set();let refused=0,requests=0,unavailable=0;
  for await(const line of lines(sourcePin.filename)){
    const row=checkedGalleryJournalRow(line,proof.filterUnverified===true),original=expected.get(row.offerId);
    need(original&&original.sourceOfferId===row.sourceOfferId&&original.sourceUrl===row.sourceUrl
      &&row.responseUrl===row.sourceUrl&&!seen.has(row.offerId)&&iso(row.observedAt)
      &&typeof row.contentType==='string'&&(proof.filterUnverified===true?Number.isInteger(row.httpStatus)&&row.httpStatus>=100&&row.httpStatus<=599:[200,401,403,404,410].includes(row.httpStatus)),'gallery_refusal_record');
    for(const attempt of row.attempts??[])need(attempt.responseUrl===row.sourceUrl&&exactGeorgiaGalleryQueueResponse(attempt),'gallery_refusal_attempt');
    const attemptCount=1+(row.attempts?.length??0);requests+=attemptCount;seen.add(row.offerId);
    if([401,403,429].includes(row.httpStatus)||row.errorCode==='gallery_access_challenge')refused++;
    if(row.httpStatus!==200||row.errorCode)unavailable++;
    summaries.push({offerId:row.offerId,sourceOfferId:row.sourceOfferId,sourceUrl:row.sourceUrl,observedAt:row.observedAt,
      httpStatus:row.httpStatus,body:{bytes:row.body.bytes,sha256:row.body.sha256},attemptCount,journalLineSha256:hash(line),
      galleryComplete:false,gallerySha256:null,imageCount:null});
    if(seen.size%250===0)await check();
  }
  need(seen.size===proof.attemptedRows&&refused===proof.refusedRows&&requests===proof.sourceRequests,'gallery_refusal_counts');
  Object.assign(coverage,{status:isVerifiedGeorgiaGallerySelection(proof)?'selective_refresh':'access_refused',attemptedRows:seen.size,refusedRows:refused,
    unattemptedRows:expected.size-seen.size,httpUnavailableRows:unavailable});
}
const fieldAt=(value,parts)=>parts.reduce((current,key)=>current?.[key],value);
function stripped(value,ratePaths,images=false,drive=false){
  const result=structuredClone(value);
  if(images){delete result.images;delete result.cardImageUrl;}
  if(drive)delete result.drive;
  for(const parts of ratePaths){const rate=fieldAt(result,parts);if(object(rate))for(const key of comparisonKeys)delete rate[key];}
  return result;
}
function enrichRates(value,ratePaths,currentRates,previousRates){
  let changed=0;
  for(const parts of ratePaths){
    const rate=fieldAt(value,parts);if(rate===undefined||rate===null)continue;
    need(object(rate),'rate_shape');const previous=previousRates[rate.currency];if(!previous)continue;
    const current=currentRates[rate.currency];
    need(current&&rateKeys.every(key=>rate[key]===current[key]),'current_rate_binding');
    const comparison=preparedCurrencyRateComparison(current,previous);
    for(const key of comparisonKeys)rate[key]=comparison[key];changed++;
  }
  return changed;
}
function updateImages(row,gallery){
  if(gallery){row.images=structuredClone(gallery.images);row.cardImageUrl=gallery.images[0].url;return;}
  if(Array.isArray(row.images))row.images=row.images.filter(image=>!isAutoPapaDecorativeImageUrl(typeof image==='string'?image:image?.url));
  if(isAutoPapaDecorativeImageUrl(row.cardImageUrl))row.cardImageUrl=row.images?.[0]?.url||'';
}
function applyExactDrive(row,fact){
  if(!fact)return false;
  const current=typeof row.drive==='string'?row.drive.trim().toLowerCase():'';
  need(!current||current===fact.value,'drive_conflict');
  if(current===fact.value)return false;
  row.drive=fact.value;return true;
}
function parentSourceUrl(row){
  const url=row?.operational?.sourceUrl;
  need(typeof url==='string'&&url.length>0,'parent_source_url');return url;
}
function keysFromQuery(db,row){
  return {make:row.make_key,color:row.color_key,fuel:row.fuel_key,bodyType:row.body_key,
    transmission:row.transmission_key,drive:row.drive_key,auctionGrade:row.grade_key,
    filterPowerHp:row.filter_power_hp,modelTerms:db.prepare('SELECT term FROM model_terms WHERE id=? ORDER BY rowid').all(row.id).map(value=>value.term)};
}
function unchangedQueryTables(parent,next,driveFacts){
  const compare=(sql,allowDrive=false)=>{
    const before=parent.prepare(sql).iterate(),after=next.prepare(sql).iterate();
    try{for(;;){const a=before.next(),b=after.next();need(a.done===b.done,'query_table_cardinality');
      if(a.done)break;
      if(!allowDrive||!driveFacts.has(a.value.id)){need(same(a.value,b.value),'query_semantics_changed');continue;}
      const fact=driveFacts.get(a.value.id),left={...a.value},right={...b.value},key=Object.hasOwn(left,'drive_key')?'drive_key':'drive';
      need((left[key]===''||left[key]===fact.value)&&right[key]===fact.value,'query_drive_binding');
      delete left[key];delete right[key];need(same(left,right),'query_semantics_changed');
    }}finally{before.return?.();after.return?.();}
  };
  compare('SELECT * FROM cards ORDER BY id',true);
  compare('SELECT * FROM facet_labels ORDER BY id',true);
  compare('SELECT * FROM model_terms ORDER BY term,id');
  compare('SELECT * FROM city_prices ORDER BY city,id');
}

/** Build a new local presentation-only generation from an authenticated parent.
 * There are no source/FX/pricing/storage capabilities here. Raw response journals
 * and historical FX evidence have already been captured by the native caller.
 * The parent is read-only; GENERATION.json is exposed only after all invariants. */
function authenticatedParentInput({parentDirectory,parentReceipt,expectedParentReference,generationId}){
  const reference=parserMarketStateModel('georgia').validateReference(expectedParentReference);
  need(reference.owner&&SHA.test(reference.receiptSha256??'')&&SHA.test(reference.sourceReceiptSha256??'')
    &&reference.runtimeSha&&iso(reference.pricingAsOf),'parent_reference');
  need(GEN.test(generationId??'')&&generationId!==reference.generationId,'directory_scope');
  const receipt=structuredClone(parentReceipt);
  need(digest(receipt)===reference.receiptSha256&&receipt?.version===1&&receipt.kind==='georgia-private-generation-v1'
    &&receipt.market==='georgia'&&same(receipt.owner,reference.owner)&&receipt.published===false
    &&receipt.liveCatalogWrites===0&&receipt.deletions===0&&Array.isArray(receipt.files)
    &&same(receipt.files.map(file=>file.name).sort(),[...parentNames].sort())
    &&receipt.binding?.generationId===reference.generationId&&receipt.binding.generationManifestSha256===reference.manifestSha256
    &&receipt.binding.runtimeSha===reference.runtimeSha&&receipt.binding.market==='georgia','parent_receipt');
  return {directory:parentDirectory,files:receipt.files,
    paths:Object.fromEntries(receipt.files.map(pin=>[pin.name,path.join(parentDirectory,pin.name)])),
    expected:{...reference,sourceDescriptorSha256:receipt.binding.sourceDescriptorSha256},
    evidence:{parent:reference},enrichment:{version:1,kind:'georgia-saved-presentation-derivative-v1',
      parent:{generationId:reference.generationId,manifestSha256:reference.manifestSha256}}};
}
export async function buildGeorgiaPresentationGeneration({parentDirectory,parentReceipt,expectedParentReference,
  generationId,outputDirectory,galleryRecords,gallerySourceFile,historicalFx,assertAuthority=async()=>{},onProgress=async()=>{}}={}){
  const input=authenticatedParentInput({parentDirectory,parentReceipt,expectedParentReference,generationId});
  return buildPresentationFromVerifiedInput({input,generationId,outputDirectory,galleryRecords,gallerySourceFile,historicalFx,assertAuthority,onProgress});
}

/** An explicitly selected, hash-pinned saved gallery is a partial correction,
 * never a successful full gallery census. The ordinary builder above still
 * requires every eligible AutoPapa row. No provider or pricing capability is
 * available here; unchanged rows retain their real photos (flags are removed).
 */
export async function buildGeorgiaPartialPresentationGeneration({parentDirectory,parentReceipt,expectedParentReference,
  generationId,outputDirectory,galleryRecords,gallerySourceFile,historicalFx,expectedGallery,
  assertAuthority=async()=>{},onProgress=async()=>{}}={}){
  const input=authenticatedParentInput({parentDirectory,parentReceipt,expectedParentReference,generationId});
  need(object(expectedGallery)&&same(Object.keys(expectedGallery).sort(),
    ['sourceId','sourceOfferId','offerId','sourceUrl','observedAt','body','imageCount','gallerySha256'].sort())
    &&expectedGallery.sourceId===AUTO&&/^[1-9]\d*$/.test(expectedGallery.sourceOfferId??'')
    &&expectedGallery.offerId===hash(AUTO+':'+expectedGallery.sourceOfferId).slice(0,24)
    &&typeof expectedGallery.sourceUrl==='string'&&iso(expectedGallery.observedAt)
    &&object(expectedGallery.body)&&same(Object.keys(expectedGallery.body).sort(),['bytes','sha256'])
    &&natural(expectedGallery.body.bytes)&&expectedGallery.body.bytes>0&&SHA.test(expectedGallery.body.sha256??'')
    &&Number.isSafeInteger(expectedGallery.imageCount)&&expectedGallery.imageCount>0
    &&SHA.test(expectedGallery.gallerySha256??''),'partial_target');
  return buildPresentationFromVerifiedInput({input,generationId,outputDirectory,galleryRecords,gallerySourceFile,historicalFx,
    partialGallery:structuredClone(expectedGallery),assertAuthority,onProgress});
}

/** Add only the three display comparison fields to a saved generation. A
 * gallery is not required or implied. A genuine captured refusal may accompany
 * this operation solely to retain its raw evidence under the new generation. */
export async function buildGeorgiaPriceComparisonGeneration({parentDirectory,parentReceipt,expectedParentReference,
  generationId,outputDirectory,historicalFx,galleryAccessRefusal,assertAuthority=async()=>{},onProgress=async()=>{}}={}){
  const input=authenticatedParentInput({parentDirectory,parentReceipt,expectedParentReference,generationId});
  return buildPresentationFromVerifiedInput({input,generationId,outputDirectory,historicalFx,galleryAccessRefusal,
    priceComparisonOnly:true,assertAuthority,onProgress});
}

async function preparedInput({preparedGeneration,pricingContextArchive,context,source,generationId}){
  const proof=georgiaPreparedGenerationProof(preparedGeneration),parent=preparedGeneration.manifest;
  need(generationId===proof.generationId&&parent.presentationEnrichment===undefined,'prepared_identity');
  need(path.isAbsolute(pricingContextArchive)&&path.basename(pricingContextArchive)==='PRICING_CONTEXT.tar.gz'
    &&path.normalize(pricingContextArchive)===pricingContextArchive
    &&await fs.realpath(path.dirname(pricingContextArchive))===path.dirname(pricingContextArchive),'prepared_archive');
  const sourceDescriptor=georgiaSourceDescriptor(source),contextDigest=digest(context),sourceDigest=digest(sourceDescriptor);
  need(context?.receiptSha256===proof.contextReceiptSha256&&digest(context.receipt)===proof.contextReceiptSha256
    &&sourceDigest===proof.sourceDescriptorSha256&&same(parent.source,sourceDescriptor)
    &&context.receipt.sourceBinding.sourceDescriptorSha256===sourceDigest
    &&context.receipt.sourceObservedAt===parent.sourceObservedAt&&context.receipt.pricingAsOf===parent.pricingAsOf,'prepared_context');
  const archive=await sealFile(pricingContextArchive),manifestPin=await sealFile(preparedGeneration.manifestPath);
  need(manifestPin.name==='GENERATION.json'&&manifestPin.sha256===proof.manifestSha256,'prepared_manifest');
  const files=[...Object.values(preparedGeneration.files),manifestPin,archive];
  need(same(files.map(pin=>pin.name).sort(),[...parentNames].sort()),'prepared_files');
  const binding={generationId,manifestSha256:proof.manifestSha256,contextReceiptSha256:proof.contextReceiptSha256};
  return {directory:proof.directory,files,
    paths:{...Object.fromEntries(files.map(pin=>[pin.name,path.join(proof.directory,pin.name)])),
      'PRICING_CONTEXT.tar.gz':pricingContextArchive},
    expected:{generationId,manifestSha256:proof.manifestSha256,runtimeSha:parent.pricingRuntimeSha,
      sourceObservedAt:parent.sourceObservedAt,pricingAsOf:parent.pricingAsOf,sourceRoot:sourceDescriptor.sourceRoot,
      sourceReceiptSha256:sourceDescriptor.sourceCollectionSha,sourceDescriptorSha256:proof.sourceDescriptorSha256,
      sourceSnapshotSha256:parent.sourceSnapshotSha256},
    evidence:{preparedInput:binding},enrichment:{version:1,kind:'georgia-prepared-presentation-completion-v1',preparedInput:binding},
    assertInput:()=>{georgiaPreparedGenerationProof(preparedGeneration);
      need(digest(context)===contextDigest&&digest(georgiaSourceDescriptor(source))===sourceDigest,'prepared_inputs_changed');}};
}

/** Call this before gallery/FX capture. The local result must originate from
 * buildGeorgiaGeneration in this process; serialized or edited results are not
 * fresh completion authority. No private/accepted reference is fabricated. */
export async function verifyGeorgiaPreparedPresentationInput({assertAuthority=async()=>{},...args}={}){
  need(await assertAuthority()!==false,'authority');const input=await preparedInput(args);
  input.assertInput();for(const pin of input.files)await checkedPath(input.paths[pin.name],pin);
  need(await assertAuthority()!==false,'authority');input.assertInput();
  return {...input.enrichment.preparedInput,sourceObservedAt:input.expected.sourceObservedAt,
    pricingAsOf:input.expected.pricingAsOf,pricingContextArchive:input.files.find(pin=>pin.name==='PRICING_CONTEXT.tar.gz')};
}

/** Complete a newly prepared, still unpublished generation before its first
 * private save. Its canonical generation ID is retained; provenance names the
 * local prepared input, not a non-existent private parent or accepted state. */
export async function buildGeorgiaPreparedPresentationGeneration({preparedGeneration,pricingContextArchive,context,source,
  generationId,outputDirectory,galleryRecords,gallerySourceFile,historicalFx,assertAuthority=async()=>{},onProgress=async()=>{}}={}){
  need(await assertAuthority()!==false,'authority');
  const input=await preparedInput({preparedGeneration,pricingContextArchive,context,source,generationId});
  return buildPresentationFromVerifiedInput({input,generationId,outputDirectory,galleryRecords,gallerySourceFile,historicalFx,assertAuthority,onProgress});
}

/** The same display-only transformation for a real, unpublished preparation.
 * Its genuine WeakMap proof and all existing source/context guards still apply. */
export async function buildGeorgiaPreparedPriceComparisonGeneration({preparedGeneration,pricingContextArchive,context,source,
  generationId,outputDirectory,historicalFx,galleryAccessRefusal,retainedGalleries,assertAuthority=async()=>{},onProgress=async()=>{}}={}){
  need(await assertAuthority()!==false,'authority');
  const input=await preparedInput({preparedGeneration,pricingContextArchive,context,source,generationId});
  return buildPresentationFromVerifiedInput({input,generationId,outputDirectory,historicalFx,galleryAccessRefusal,retainedGalleries,
    priceComparisonOnly:true,assertAuthority,onProgress});
}

async function buildPresentationFromVerifiedInput({input,generationId,outputDirectory,galleryRecords,gallerySourceFile,historicalFx,
  galleryAccessRefusal,priceComparisonOnly=false,partialGallery,retainedGalleries,assertAuthority,onProgress}){
  const parentDirectory=input.directory,expected=input.expected;
  need(path.isAbsolute(parentDirectory)&&path.normalize(parentDirectory)===parentDirectory
    &&await fs.realpath(parentDirectory)===parentDirectory&&path.isAbsolute(outputDirectory)
    &&path.normalize(outputDirectory)===outputDirectory&&await fs.realpath(path.dirname(outputDirectory))===path.dirname(outputDirectory)
    &&outputDirectory!==parentDirectory&&!outputDirectory.startsWith(parentDirectory+path.sep)
    &&/^gen_georgia_[1-9]\d*_[1-9]\d*$/.test(generationId??''),'directory_scope');
  const fxProof=structuredClone(historicalFx);
  if(galleryAccessRefusal!==undefined)need(priceComparisonOnly&&(isVerifiedGeorgiaGalleryAccessRefusal(galleryAccessRefusal)
    ||isVerifiedGeorgiaGallerySelection(galleryAccessRefusal)&&retainedGalleries!==undefined)
    &&same(galleryAccessRefusal.historicalFx,fxProof),'gallery_refusal_authority');
  if(retainedGalleries!==undefined)need(priceComparisonOnly&&input.enrichment.kind==='georgia-prepared-presentation-completion-v1'
    &&galleryAccessRefusal!==undefined,'retained_gallery_scope');
  const retained=retainedGalleries===undefined?null:await checkedGeorgiaRetainedGalleries(retainedGalleries,{refusal:galleryAccessRefusal,generationId,
    sourceSnapshotSha256:input.expected.sourceSnapshotSha256});
  const retainedById=new Map(retained?.records.map(record=>[record.offerId,record.gallery])??[]);
  const sourcePin=structuredClone(priceComparisonOnly?galleryAccessRefusal?.gallerySourceFile:gallerySourceFile);
  const check=async()=>{need(await assertAuthority()!==false,'authority');input.assertInput?.();};
  await check();const parentPins={},parentIdentities={};
  for(const pin of input.files){const filename=input.paths[pin.name],before=await fs.lstat(filename);
    parentPins[pin.name]=await checkedPath(input.paths[pin.name],pin);
    need(statEqual(before,await fs.lstat(filename)),'parent_file_changed');parentIdentities[pin.name]=before;}
  const checkParentIdentity=async()=>{for(const [name,identity] of Object.entries(parentIdentities))
    need(statEqual(identity,await fs.lstat(input.paths[name])),'parent_file_changed');};
  need(parentPins['GENERATION.json'].sha256===expected.manifestSha256
    &&parentPins['SOURCE.json'].sha256===expected.sourceDescriptorSha256,'parent_binding');
  const parent=await readJson(parentDirectory,'GENERATION.json');
  need(parent.version===1&&parent.schemaVersion===1&&parent.kind==='georgia-local-generation-v1'&&parent.market==='georgia'
    &&parent.vehicleMarket==='georgia'&&parent.minimumYear===2015&&parent.generationId===expected.generationId
    &&parent.pricingRuntimeSha===expected.runtimeSha&&parent.sourceObservedAt===expected.sourceObservedAt
    &&parent.pricingAsOf===expected.pricingAsOf&&parent.prepared===true&&parent.published===false&&parent.activationAuthorized===false
    &&natural(parent.rows)&&natural(parent.sourceRows)&&parent.rows<=parent.sourceRows&&object(parent.files)
    &&parent.presentationEnrichment===undefined,'parent_manifest');
  for(const pin of Object.values(parent.files))need(same(pin,parentPins[pin.name]),'manifest_file_binding');
  need(same(Object.keys(parent.files).sort(),['details','query','semantics','fx','context','source','normalized','reconciliation','dispositions'].sort()),'manifest_files');
  const source=await readJson(parentDirectory,'SOURCE.json'),fx=await readJson(parentDirectory,'FX_RECEIPT.json');
  const context=await readJson(parentDirectory,'RUNTIME_CONTEXT.json'),reconciliation=await readJson(parentDirectory,'RECONCILIATION.json');
  need(same(source,parent.source)&&source.sourceRoot===expected.sourceRoot&&source.sourceCollectionSha===expected.sourceReceiptSha256
    &&source.sourceObservedAt===expected.sourceObservedAt&&source.sourceCount===parent.sourceRows,'source_binding');
  need(fx.receipt?.market==='georgia'&&fx.receiptSha256===parent.pricingReceiptSha256&&digest(fx.receipt)===fx.receiptSha256
    &&fx.receipt.pricingAsOf===parent.pricingAsOf&&object(fx.receipt.rates),'fx_binding');
  need(context.receiptSha256===parent.contextReceiptSha256&&digest(context.receipt)===context.receiptSha256
    &&same(context.receipt.fxBatch,fx)&&context.receipt.sourceObservedAt===parent.sourceObservedAt
    &&context.receipt.pricingAsOf===parent.pricingAsOf,'context_binding');
  need(same(reconciliation,parent.reconciliation)&&reconciliation.generationId===parent.generationId
    &&reconciliation.sourceRows===parent.sourceRows&&reconciliation.processedRows===parent.sourceRows
    &&reconciliation.admittedRows===parent.rows&&reconciliation.excludedRows+parent.rows===parent.sourceRows
    &&reconciliation.allInputRowsAccountedFor===true,'reconciliation');
  const semantics=openGeorgiaQuerySemantics(await readJson(parentDirectory,'FILTER_SEMANTICS.json'),parent.filterSemanticsSha256);
  need(same(semantics.cityKeys,parent.cityKeys),'city_keys');
  const verifiedFx=verifyGeorgiaHistoricalFx({currentFxBatch:fx,historicalFx:fxProof});
  need(object(verifiedFx?.previousRates),'historical_fx');
  if(sourcePin!==undefined)need(object(sourcePin)&&path.isAbsolute(sourcePin.filename)&&path.normalize(sourcePin.filename)===sourcePin.filename
    &&sourcePin.name==='GALLERY_SOURCE.ndjson'&&natural(sourcePin.bytes)&&SHA.test(sourcePin.sha256??'')
    &&Array.isArray(sourcePin.parts)&&sourcePin.durableReadbackVerified===true,'gallery_source_pin');
  need(priceComparisonOnly||sourcePin!==undefined,'gallery_source_pin');
  const rawIdentity=sourcePin?await fs.lstat(sourcePin.filename):null,rawPin=sourcePin?await sealFile(sourcePin.filename):null;
  if(sourcePin)need(rawPin.bytes===sourcePin.bytes&&rawPin.sha256===sourcePin.sha256,'gallery_source_checksum');
  const checkRawIdentity=async()=>{if(sourcePin)need(statEqual(rawIdentity,await fs.lstat(sourcePin.filename)),'gallery_source_changed');};
  const checkRaw=async()=>{await checkRawIdentity();if(sourcePin)need(same(await sealFile(sourcePin.filename),rawPin),'gallery_source_changed');};
  await checkRawIdentity();
  await check();
  const parentDb=new DatabaseSync(path.join(parentDirectory,'details.sqlite'),{readOnly:true,allowExtension:false});
  const parentQuery=new DatabaseSync(path.join(parentDirectory,'query.sqlite'),{readOnly:true,allowExtension:false});
  let db,ledger,closed=false,ledgerClosed=false,manifestWritten=false;
  try{
    for(const database of [parentDb,parentQuery]){database.exec('PRAGMA trusted_schema=OFF;');
      need(database.prepare('PRAGMA integrity_check').get().integrity_check==='ok','parent_integrity');}
    const queryMetadata=JSON.parse(parentQuery.prepare("SELECT value FROM metadata WHERE key='manifest'").get().value);
    need(same({...queryMetadata,file:parent.files.query},parent.queryIndex)&&queryMetadata.binding.generationId===parent.generationId
      &&queryMetadata.rows===parent.rows,'query_binding');
    need(parentDb.prepare('SELECT COUNT(*) n FROM offers').get().n===parent.sourceRows
      &&parentDb.prepare('SELECT COUNT(*) n FROM offers WHERE admitted=1').get().n===parent.rows
      &&parentDb.prepare('SELECT COUNT(*) n FROM city_ledgers').get().n===parent.sourceRows,'parent_rows');
    const expected=new Map();
    for(const saved of parentDb.prepare('SELECT id,full_json,full_sha256 FROM offers').iterate()){
      need(hash(saved.full_json)===saved.full_sha256,'parent_detail_checksum');const row=JSON.parse(saved.full_json);
      if(row.sourceId===AUTO)expected.set(row.id,{sourceOfferId:row.sourceOfferId,sourceUrl:parentSourceUrl(row)});
    }
    const attempts=new Map(),driveFacts=new Map(),summaries=[],coverage={eligibleRows:expected.size,attemptedRows:0,completeRows:0,retainedRows:0,
      httpUnavailableRows:0,parseFailureRows:0,images:0,galleryComplete:false};
    if(partialGallery){
      const target=expected.get(partialGallery.offerId);
      need(!priceComparisonOnly&&target&&target.sourceOfferId===partialGallery.sourceOfferId
        &&target.sourceUrl===partialGallery.sourceUrl,'partial_parent_target');
      await checkedRefusalArchiveParts(sourcePin,generationId);
    }
    if(priceComparisonOnly){
      Object.assign(coverage,{status:'not_requested',retainedRows:expected.size,unattemptedRows:expected.size});
      if(galleryAccessRefusal)await checkedRefusalRecords({proof:galleryAccessRefusal,sourcePin,expected,generationId,coverage,summaries,check});
    }else{
    for await(const {record,journalLineSha256,savedFacts} of boundGalleryRecords(galleryRecords,sourcePin.filename)){
      const original=expected.get(record?.offerId);
      need(original&&record.sourceOfferId===original.sourceOfferId&&record.sourceUrl===original.sourceUrl&&!attempts.has(record.offerId)
        &&iso(record.observedAt)&&Number.isInteger(record.httpStatus)&&record.httpStatus>=0&&record.httpStatus<=599
        &&object(record.body)&&natural(record.body.bytes)&&SHA.test(record.body.sha256??''),'gallery_record');
      const gallery=record.gallery;
      if(partialGallery)need(gallery&&record.offerId===partialGallery.offerId
        &&record.sourceOfferId===partialGallery.sourceOfferId&&record.sourceUrl===partialGallery.sourceUrl
        &&record.observedAt===partialGallery.observedAt&&same(record.body,partialGallery.body)
        &&gallery.images?.length===partialGallery.imageCount&&gallery.gallerySha256===partialGallery.gallerySha256,
        'partial_record');
      if(gallery){
        need(isVerifiedAutoPapaGallery(gallery)&&gallery.galleryComplete===true&&gallery.sourceId===AUTO
          &&gallery.offerId===record.offerId&&gallery.sourceOfferId===record.sourceOfferId&&gallery.sourceUrl===record.sourceUrl
          &&gallery.observedAt===record.observedAt&&same(gallery.body,record.body)&&record.httpStatus===200
          &&record.errorCode===null,'gallery_authority');
        coverage.completeRows++;coverage.images+=gallery.images.length;
      }else{
        need(typeof record.errorCode==='string'&&/^[a-z][a-z0-9_]{0,119}$/.test(record.errorCode),'gallery_failure');
        coverage.retainedRows++;if(record.httpStatus===200)coverage.parseFailureRows++;else coverage.httpUnavailableRows++;
      }
      const drive=savedFacts?.drive??null;
      if(drive)driveFacts.set(record.offerId,drive);
      const summary={offerId:record.offerId,sourceOfferId:record.sourceOfferId,sourceUrl:record.sourceUrl,observedAt:record.observedAt,
        httpStatus:record.httpStatus,body:structuredClone(record.body),errorCode:record.errorCode,
        attemptCount:1+(record.attempts?.length??0),journalLineSha256,galleryComplete:Boolean(gallery),gallerySha256:gallery?.gallerySha256??null,
        imageCount:gallery?.images.length??null,drive};
      summaries.push(summary);attempts.set(record.offerId,gallery||null);coverage.attemptedRows++;
      if(coverage.attemptedRows%250===0){await check();await onProgress({phase:'georgia_presentation_gallery_verified',...coverage});}
    }
    if(partialGallery){
      need(attempts.size===1&&coverage.completeRows===1,'partial_census');
      Object.assign(coverage,{status:'partial_saved_import',selectedRows:1,retainedRows:expected.size-1,
        unattemptedRows:expected.size-1,galleryComplete:false,fullCensus:false});
    }else{
      need(attempts.size===expected.size,'gallery_census');coverage.galleryComplete=coverage.completeRows===coverage.eligibleRows;
    }
    }
    // The native producer supplies a finished, immutable raw journal. A second
    // seal after consuming its replay catches an overlapping writer or swap.
    await checkRaw();await checkParentIdentity();await check();
    await fs.mkdir(outputDirectory,{mode:0o700});need(await fs.realpath(outputDirectory)===outputDirectory,'output_directory');
    const paths=Object.fromEntries(Object.entries(names).filter(([key])=>(key!=='gallerySource'||sourcePin)
      &&(key!=='retainedGallerySource'||retained)).map(([key,name])=>[key,path.join(outputDirectory,name)]));
    for(const name of copyNames){await fs.copyFile(input.paths[name],path.join(outputDirectory,name),constants.COPYFILE_EXCL);
      await checkedFile(outputDirectory,parentPins[name]);}
    let galleryFile;
    if(sourcePin){await fs.copyFile(sourcePin.filename,paths.gallerySource,constants.COPYFILE_EXCL);
      galleryFile=await sealFile(paths.gallerySource);need(galleryFile.bytes===rawPin.bytes&&galleryFile.sha256===rawPin.sha256,'gallery_copy');}
    let retainedFile;
    if(retained){await fs.copyFile(retained.filename,paths.retainedGallerySource,constants.COPYFILE_EXCL);
      retainedFile=await checkedPath(paths.retainedGallerySource,retained.file);}
    await fs.copyFile(path.join(parentDirectory,'details.sqlite'),paths.details,constants.COPYFILE_EXCL);await fs.chmod(paths.details,0o600);
    db=new DatabaseSync(paths.details,{allowExtension:false});db.exec('PRAGMA trusted_schema=OFF;PRAGMA journal_mode=DELETE;BEGIN;');
    const setOffer=db.prepare('UPDATE offers SET full_json=?,full_sha256=?,projection_json=?,projection_sha256=? WHERE id=?');
    const getCalculation=parentDb.prepare('SELECT json,sha256 FROM calculations WHERE id=?'),setCalculation=db.prepare('UPDATE calculations SET json=?,sha256=? WHERE id=?');
    const getCities=parentDb.prepare('SELECT prices_gzip,sha256 FROM city_ledgers WHERE id=?');
    const hashes=new Map();let changedRateObjects=0,changedGalleryRows=0,changedDriveRows=0,retainedApplied=0,rows=0;
    for(const saved of parentDb.prepare('SELECT * FROM offers ORDER BY id').iterate()){
      need(hash(saved.full_json)===saved.full_sha256&&hash(saved.projection_json)===saved.projection_sha256,'parent_offer_checksum');
      const full=JSON.parse(saved.full_json),projection=JSON.parse(saved.projection_json),oldFull=structuredClone(full),oldProjection=structuredClone(projection);
      need(full.id===saved.id&&projection.id===saved.id,'offer_identity');
      const imagesAllowed=!priceComparisonOnly||retainedById.has(saved.id);
      if(imagesAllowed&&full.sourceId===AUTO){const gallery=retainedById.get(saved.id)??attempts.get(saved.id);
        if(retainedById.has(saved.id)){need(gallery.offerId===full.id&&gallery.sourceOfferId===full.sourceOfferId
          &&gallery.sourceUrl===parentSourceUrl(full),'retained_offer_binding');retainedApplied++;}
        updateImages(full,gallery);updateImages(projection,gallery);
        if(!same(full.images,oldFull.images)||full.cardImageUrl!==oldFull.cardImageUrl)changedGalleryRows++;}
      const drive=driveFacts.get(saved.id),driveAllowed=Boolean(drive);
      const fullDriveChanged=applyExactDrive(full,drive),projectionDriveChanged=applyExactDrive(projection,drive);
      if(driveAllowed)need(full.drive===projection.drive,'drive_projection_binding');
      if(fullDriveChanged||projectionDriveChanged)changedDriveRows++;
      changedRateObjects+=enrichRates(full,offerRatePaths,fx.receipt.rates,verifiedFx.previousRates);
      changedRateObjects+=enrichRates(projection,offerRatePaths,fx.receipt.rates,verifiedFx.previousRates);
      need(same(stripped(full,offerRatePaths,imagesAllowed,driveAllowed),stripped(oldFull,offerRatePaths,imagesAllowed,driveAllowed))
        &&same(stripped(projection,offerRatePaths,imagesAllowed,driveAllowed),stripped(oldProjection,offerRatePaths,imagesAllowed,driveAllowed)),'offer_mutation');
      const fullJson=JSON.stringify(full),projectionJson=JSON.stringify(projection),fullSha=hash(fullJson),projectionSha=hash(projectionJson);
      setOffer.run(fullJson,fullSha,projectionJson,projectionSha,saved.id);
      hashes.set(saved.id,{previousFull:saved.full_sha256,previousProjection:saved.projection_sha256,full:fullSha,projection:projectionSha});
      const calculation=getCalculation.get(saved.id),city=getCities.get(saved.id);
      need(city&&hash(gunzipSync(city.prices_gzip))===city.sha256,'city_checksum');const prices=JSON.parse(gunzipSync(city.prices_gzip));
      if(calculation){
        need(hash(calculation.json)===calculation.sha256,'calculation_checksum');const next=JSON.parse(calculation.json),before=structuredClone(next);
        const changes=enrichRates(next,[['calculation','currencyRate']],fx.receipt.rates,verifiedFx.previousRates);
        if(changes)for(const patch of Object.values(prices.patches))need(!Object.hasOwn(patch,'currencyRate'),'city_rate_override');
        changedRateObjects+=changes;
        need(same(stripped(next,[['calculation','currencyRate']]),stripped(before,[['calculation','currencyRate']])),'calculation_mutation');
        const json=JSON.stringify(next);setCalculation.run(json,hash(json),saved.id);
      }
      rows++;if(rows%250===0){db.exec('COMMIT;BEGIN;');await check();}
    }
    need(rows===parent.sourceRows&&retainedApplied===retainedById.size,'row_cardinality');db.exec('COMMIT;');
    ledger=await fs.open(paths.dispositions,'wx',0o600);const seen=new Set();
    for await(const line of lines(path.join(parentDirectory,'DISPOSITIONS.ndjson'))){
      const row=JSON.parse(line),pin=hashes.get(row.id);
      need(pin&&!seen.has(row.id)&&row.detailSha256===pin.previousFull&&row.projectionSha256===pin.previousProjection,'disposition_binding');
      seen.add(row.id);await ledger.writeFile(JSON.stringify({...row,detailSha256:pin.full,projectionSha256:pin.projection})+'\n');
      if(seen.size%1000===0)await check();
    }
    need(seen.size===parent.sourceRows,'disposition_census');await ledger.sync();await ledger.close();ledgerClosed=true;
    const oldPayloadStatement=parentQuery.prepare('SELECT * FROM card_payloads WHERE id=?');
    const newOfferStatement=db.prepare('SELECT * FROM offers WHERE id=?'),oldProjectionStatement=parentDb.prepare('SELECT projection_json FROM offers WHERE id=?');
    const oldCityStatement=parentQuery.prepare('SELECT * FROM city_prices WHERE city=? AND id=?');
    const queryRows=async function*(){let ordinal=0;
      for(const saved of parentQuery.prepare('SELECT * FROM cards ORDER BY canonical_ordinal').iterate()){
        need(saved.canonical_ordinal===ordinal,'canonical_order');
        const oldPayload=oldPayloadStatement.get(saved.id),offer=newOfferStatement.get(saved.id);
        need(offer&&offer.admitted===1&&offer.canonical_ordinal===ordinal&&oldPayload.projection_json===oldProjectionStatement.get(saved.id).projection_json,'query_offer_binding');
        const oldLocator=JSON.parse(oldPayload.locator_json);
        need(oldLocator.version===1&&oldLocator.file==='details.sqlite'&&oldLocator.id===saved.id&&oldLocator.sha256===hashes.get(saved.id).previousFull,'detail_locator');
        const cityPrices={};
        for(const key of parent.cityKeys){const price=oldCityStatement.get(key,saved.id);
          need(price,'query_city');cityPrices[key]={totalRub:price.filter_rub,ledgerSha256:price.ledger_sha256};}
        const keys=keysFromQuery(parentQuery,saved),drive=driveFacts.get(saved.id);
        if(drive)keys.drive=drive.value;
        yield {projection:JSON.parse(offer.projection_json),keys,canonicalOrdinal:ordinal++,
          detailLocator:{...oldLocator,sha256:offer.full_sha256},frozenPrice:{totalRub:saved.filter_rub,ledgerSha256:oldPayload.price_ledger_sha256},cityPrices};
      }
    };
    const queryIndex=await buildGeorgiaQueryIndex({filename:paths.query,binding:{...queryMetadata.binding,generationId},rows:queryRows(),
      expectedRows:parent.rows,cityKeys:parent.cityKeys,assertAuthority:check});
    need(queryIndex.frozenPricesSha256===parent.queryIndex.frozenPricesSha256,'frozen_prices_changed');
    const nextQuery=new DatabaseSync(paths.query,{readOnly:true,allowExtension:false});
    try{unchangedQueryTables(parentQuery,nextQuery,driveFacts);}finally{nextQuery.close();}
    // No UPDATE has targeted these rows. Compare the actual stored compressed
    // bytes as well, so no normalization of delivery patches can slip through.
    const actualCities=db.prepare('SELECT prices_gzip,sha256 FROM city_ledgers WHERE id=?');
    for(const row of parentDb.prepare('SELECT * FROM city_ledgers').iterate()){
      const actual=actualCities.get(row.id);need(actual&&actual.sha256===row.sha256&&Buffer.from(actual.prices_gzip).equals(row.prices_gzip),'city_ledger_changed');}
    need(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok','details_integrity');db.close();closed=true;
    const nextReconciliation={...reconciliation,generationId};
    const files={...parent.files,details:await sealFile(paths.details),query:queryIndex.file,
      reconciliation:await writeJson(paths.reconciliation,nextReconciliation),dispositions:await sealFile(paths.dispositions)};
    const scope=retained?'price_comparison_with_retained_galleries':priceComparisonOnly?'price_comparison_only':partialGallery?'partial_saved_gallery':undefined;
    const retainedEvidence=retained?{...retained.evidence,file:retainedFile}:undefined;
    const retainedManifest=retainedEvidence?Object.fromEntries(Object.entries(retainedEvidence).filter(([key])=>key!=='records')):undefined;
    const presentation={version:1,kind:'georgia-saved-presentation-evidence-v1',market:'georgia',generationId,
      ...input.evidence,...(scope?{scope}:{}),...(partialGallery?{expectedGallery:partialGallery}:{}),historicalFx:fxProof,
      ...(retainedEvidence?{retainedGalleries:retainedEvidence}:{}),
      gallery:{...(sourcePin?{sourceFile:galleryFile,archiveParts:sourcePin.parts,durableReadbackVerified:true}:{}),
        coverage,records:summaries,...(galleryAccessRefusal?{[isVerifiedGeorgiaGallerySelection(galleryAccessRefusal)?'selection':'accessRefusal']:{kind:galleryAccessRefusal.kind,census:galleryAccessRefusal.census,
          attemptedRows:galleryAccessRefusal.attemptedRows,refusedRows:galleryAccessRefusal.refusedRows,unattemptedRows:galleryAccessRefusal.unattemptedRows,
          sourceRequests:galleryAccessRefusal.sourceRequests,historicalFxRequests:galleryAccessRefusal.historicalFxRequests}}:{})},
      invariants:{sourceObservedAt:parent.sourceObservedAt,pricingAsOf:parent.pricingAsOf,pricingRuntimeSha:parent.pricingRuntimeSha,
        frozenPricesSha256:queryIndex.frozenPricesSha256,sourceRows:parent.sourceRows,admittedRows:parent.rows,
        sourceFilesPreserved:true,cityLedgersPreserved:true,monetaryFieldsPreserved:true,canonicalOrderPreserved:true},
      changes:{galleryRows:changedGalleryRows,driveRows:changedDriveRows,currencyRateObjects:changedRateObjects},published:false};
    files.presentation=await writeJson(paths.presentation,presentation);if(galleryFile)files.gallerySource=galleryFile;
    if(retainedFile)files.retainedGallerySource=retainedFile;
    const manifest={...parent,generationId,queryIndex,files,reconciliation:nextReconciliation,
      presentationEnrichment:{...input.enrichment,...(scope?{scope}:{}),parentFxReceiptSha256:fx.receiptSha256,
        ...(retainedManifest?{retainedGalleries:retainedManifest}:{}),
        normalizedHistoricalRates:verifiedFx.previousRates,gallery:coverage,evidence:files.presentation,...(galleryFile?{gallerySource:galleryFile}:{}),
        monetaryFieldsPreserved:true,cityLedgersPreserved:true,sourceAndPricingDatesPreserved:true}};
    await check();await checkParentIdentity();await checkRaw();
    if(retained)await checkedGeorgiaRetainedGalleries(retained,{refusal:galleryAccessRefusal,generationId,
      sourceSnapshotSha256:parent.sourceSnapshotSha256});
    for(const pin of input.files)await checkedPath(input.paths[pin.name],pin);
    for(const name of copyNames)await checkedFile(outputDirectory,parentPins[name]);
    for(const file of Object.values(files)){await checkedFile(outputDirectory,file);await fs.chmod(path.join(outputDirectory,file.name),0o400);}
    await fs.chmod(paths.pricingContext,0o400);await check();
    const descriptor=await writeJson(paths.manifest,manifest);manifestWritten=true;await fs.chmod(paths.manifest,0o400);
    await onProgress({phase:'georgia_presentation_generation_prepared',generationId,rows:parent.rows,
      manifestSha256:descriptor.sha256,gallery:coverage,driveRows:changedDriveRows,currencyRateObjects:changedRateObjects});
    return {manifest,manifestSha256:descriptor.sha256,manifestPath:paths.manifest,paths,
      files:Object.fromEntries(Object.values(paths).map(filename=>[path.basename(filename),filename])),
      fileDescriptors:files,queryIndex,reconciliation:nextReconciliation,presentation};
  }catch(error){if(manifestWritten)await fs.unlink(path.join(outputDirectory,'GENERATION.json')).catch(()=>{});throw error;}
  finally{if(db&&!closed)db.close();if(ledger&&!ledgerClosed)await ledger.close();parentDb.close();parentQuery.close();}
}

import {conflictPolicy,conflictFields,sellerOnly,clearQuote,verifyNoQuote} from './georgia-conflict-price.mjs';
import fs from 'node:fs/promises';
import {constants,createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createInterface} from 'node:readline';
import {DatabaseSync} from 'node:sqlite';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {buildGeorgiaQueryIndex,openGeorgiaQuerySemantics} from './georgia-query-index.mjs';
import {isVerifiedGeorgiaSavedFieldRecord} from './georgia-saved-fields.mjs';
import {parseAutoPapaSavedFacts,isVerifiedAutoPapaSavedFacts} from './georgia-autopapa-saved-facts.mjs';
import {isGeorgiaGalleryAccessChallenge} from './georgia-presentation-capture.mjs';
import {catalogDisplayGroup} from '../../apps/web/lib/catalog/display-order.ts';
import {catalogPowerBand} from '../../apps/web/lib/catalog/power-mix.ts';

const SHA=/^[a-f0-9]{64}$/,GEN=/^gen_georgia_[1-9]\d*_[1-9]\d*$/,AUTO='autopapa_georgia_open';
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const need=(value,reason)=>{if(!value)throw Error('georgia_field_generation_'+reason);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const empty=value=>value===undefined||value===null||value==='';
const fields=Object.freeze(['mileageKm','bodyType','transmission','drive','powerHp']);
const galleryJournalFields=['version','sourceOfferId','offerId','sourceUrl','observedAt','responseUrl','httpStatus','contentType'];
const fieldKeys={bodyType:'body_key',transmission:'transmission_key',drive:'drive_key',powerHp:'filter_power_hp'};
const queryKeyNames={powerHp:'filterPowerHp'};
const fieldValues={bodyType:['suv','offroad','sedan','hatchback','wagon','minivan','coupe','convertible','pickup','van'],
  transmission:['automatic','manual','cvt','dct'],drive:['fwd','rwd','awd']};
const baseFiles={details:'details.sqlite',query:'query.sqlite',semantics:'FILTER_SEMANTICS.json',fx:'FX_RECEIPT.json',
  context:'RUNTIME_CONTEXT.json',source:'SOURCE.json',normalized:'NORMALIZED.json',reconciliation:'RECONCILIATION.json',
  dispositions:'DISPOSITIONS.ndjson'};
const presentationFiles={presentation:'PRESENTATION.json',gallerySource:'GALLERY_SOURCE.ndjson',retainedGallerySource:'RETAINED_GALLERY_SOURCE.ndjson'};
const archiveName='PRICING_CONTEXT.tar.gz',evidenceName='FIELD_ENRICHMENT.json';
const statEqual=(a,b)=>a.ino===b.ino&&a.dev===b.dev&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
const proofs=new WeakMap();

/** A field derivative may inherit presentation bytes only from one of the two
 * presentation producers which can create an accepted Georgia generation.
 * The prepared-completion variant is bound to the exact unpublished input
 * manifest and context that produced the accepted generation; merely changing
 * the kind string is therefore not sufficient authority. */
export function isGeorgiaFieldPresentationParent({manifest,parentManifestSha256,presentation,
  expectedGenerationId=manifest?.generationId}={}){
  const enrichment=manifest?.presentationEnrichment,files=manifest?.files;
  if(!object(enrichment)||!object(files?.presentation)||!SHA.test(parentManifestSha256??'')
    ||enrichment.version!==1||!['georgia-saved-presentation-derivative-v1','georgia-prepared-presentation-completion-v1'].includes(enrichment.kind)
    ||!same(enrichment.evidence,files.presentation)
    ||enrichment.parentFxReceiptSha256!==manifest.pricingReceiptSha256
    ||enrichment.monetaryFieldsPreserved!==true||enrichment.cityLedgersPreserved!==true
    ||enrichment.sourceAndPricingDatesPreserved!==true)return false;
  if(files.gallerySource&&(!same(enrichment.gallerySource,files.gallerySource)
    ||presentation&&!same(presentation.gallery?.sourceFile,files.gallerySource)))return false;
  if(!files.gallerySource&&enrichment.gallerySource!==undefined)return false;
  if(files.retainedGallerySource){
    if(enrichment.scope!=='price_comparison_with_retained_galleries'
      ||!same(enrichment.retainedGalleries?.file,files.retainedGallerySource)
      ||presentation&&(!same(presentation.retainedGalleries?.file,files.retainedGallerySource)
        ||presentation.scope!=='price_comparison_with_retained_galleries'))return false;
  }else if(enrichment.retainedGalleries!==undefined)return false;
  if(enrichment.kind==='georgia-prepared-presentation-completion-v1'){
    const binding=enrichment.preparedInput;
    if(!object(binding)||!same(Object.keys(binding).sort(),['contextReceiptSha256','generationId','manifestSha256'])
      ||binding.generationId!==expectedGenerationId||binding.contextReceiptSha256!==manifest.contextReceiptSha256
      ||!SHA.test(binding.manifestSha256??'')||binding.manifestSha256===parentManifestSha256
      ||enrichment.parent!==undefined||presentation&&!same(presentation.preparedInput,binding))return false;
  }else if(enrichment.preparedInput!==undefined||!object(enrichment.parent)
    ||!same(Object.keys(enrichment.parent).sort(),['generationId','manifestSha256'])
    ||!GEN.test(enrichment.parent.generationId??'')||!SHA.test(enrichment.parent.manifestSha256??''))return false;
  if(presentation&&(presentation.version!==1||presentation.kind!=='georgia-saved-presentation-evidence-v1'
    ||presentation.market!=='georgia'||presentation.generationId!==expectedGenerationId||presentation.published!==false
    ||!same(enrichment.evidence,files.presentation)
    ||presentation.invariants?.sourceObservedAt!==manifest.sourceObservedAt
    ||presentation.invariants?.pricingAsOf!==manifest.pricingAsOf
    ||presentation.invariants?.pricingRuntimeSha!==manifest.pricingRuntimeSha
    ||presentation.invariants?.frozenPricesSha256!==manifest.queryIndex?.frozenPricesSha256
    ||presentation.invariants?.sourceRows!==manifest.sourceRows||presentation.invariants?.admittedRows!==manifest.rows
    ||presentation.invariants?.monetaryFieldsPreserved!==true||presentation.invariants?.cityLedgersPreserved!==true))return false;
  return true;
}

/** Only the completed local builder issues this capability. Persisted JSON is
 * evidence, not authority to claim that this process checked a generation. */
export function georgiaFieldGenerationProof(value){
  const proof=proofs.get(value);need(proof&&digest(value)===proof.resultSha256,'result_authority');
  return structuredClone(proof);
}
async function sealFile(filename){
  const before=await fs.lstat(filename);
  need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1,'file_type');
  const sum=createHash('sha256');let bytes=0;
  for await(const chunk of createReadStream(filename)){sum.update(chunk);bytes+=chunk.length;}
  need(bytes===before.size&&statEqual(before,await fs.lstat(filename)),'file_changed');
  return {name:path.basename(filename),bytes,sha256:sum.digest('hex')};
}
async function checkedFile(directory,pin){
  need(object(pin)&&typeof pin.name==='string'&&path.basename(pin.name)===pin.name&&natural(pin.bytes)&&SHA.test(pin.sha256??''),'file_pin');
  const actual=await sealFile(path.join(directory,pin.name));
  need(same(actual,{name:pin.name,bytes:pin.bytes,sha256:pin.sha256}),'file_checksum');return actual;
}
async function writeJson(filename,value){
  await fs.writeFile(filename,JSON.stringify(value),{flag:'wx',mode:0o600});return sealFile(filename);
}
const readJson=async(directory,name)=>JSON.parse(await fs.readFile(path.join(directory,name),'utf8'));
async function* lines(filename){
  const stream=createReadStream(filename),reader=createInterface({input:stream,crlfDelay:Infinity});
  try{for await(const line of reader){need(line.length>0,'blank_disposition');yield line;}}
  finally{reader.close();stream.destroy();}
}
function checkedRetainedGalleryWrapper(value){
  const v2=value?.version===2&&value.kind==='georgia-retained-gallery-record-v2',
    expected=v2?['version','kind','mode','listingCoverUrl','origin','parser','observation']:
      ['version','kind','mode','listingCoverUrl','origin','observation'];
  need(object(value)&&same(Object.keys(value).sort(),expected.sort())
    &&(v2||value.version===1&&value.kind==='georgia-retained-gallery-record-v1')
    &&['retained','current_capture'].includes(value.mode)&&typeof value.listingCoverUrl==='string','gallery_journal_wrapper');
  let cover;
  try{cover=new URL(value.listingCoverUrl);}catch{need(false,'gallery_journal_wrapper');}
  need(cover.protocol==='https:'&&cover.hostname==='autopapa.ge'&&!cover.port&&!cover.username&&!cover.password&&!cover.hash
    &&cover.href===value.listingCoverUrl&&/^\/system\/car\/photos\/\d{3}\/\d{3}\/\d{3}\/[^/]+\.(?:jpe?g|png|webp|avif)$/i.test(cover.pathname)
    &&![...cover.searchParams.keys()].some(key=>/token|signature|credential|session|auth/i.test(key)),'gallery_journal_wrapper');
  const origin=value.origin;
  if(origin?.kind==='accepted_generation'){
    need(same(Object.keys(origin).sort(),['kind','reference'])&&object(origin.reference),'gallery_journal_wrapper');
    const reference=parserMarketStateModel('georgia').validateReference(origin.reference);
    need(object(reference.owner)&&SHA.test(reference.receiptSha256??''),'gallery_journal_wrapper');
  }else need(object(origin)&&same(Object.keys(origin).sort(),['gallerySourceSha256','generationId','kind'])
    &&origin.kind==='current_capture'&&GEN.test(origin.generationId??'')&&SHA.test(origin.gallerySourceSha256??''),'gallery_journal_wrapper');
  if(v2){
    const parser=value.parser;
    need(object(parser)&&same(Object.keys(parser).sort(),['format','kind','repairReference','selectionPlanSha256','version'])
      &&parser.version===2&&parser.kind==='autopapa-saved-gallery-v2'
      &&['photo-video-tail-v1','counterless-single-photo-v1'].includes(parser.format)&&SHA.test(parser.selectionPlanSha256??'')
      &&origin.kind==='accepted_generation'&&same(parser.repairReference,origin.reference),'gallery_journal_wrapper');
  }
  return value.observation;
}
function checkedGalleryJournalRow(line){
  const saved=JSON.parse(line),row=saved?.kind==='georgia-retained-gallery-record-v1'
    ||saved?.kind==='georgia-retained-gallery-record-v2'?checkedRetainedGalleryWrapper(saved):saved,
    extra=Object.hasOwn(row??{},'attempts')?['attempts']:[];
  if(row?.errorCode==='gallery_access_challenge')extra.push('errorCode');
  const expected=[...galleryJournalFields,'body',...extra];
  need(object(row)&&same(Object.keys(row).sort(),expected.sort())&&row.version===1,'gallery_journal_shape');
  need(object(row.body)&&same(Object.keys(row.body).sort(),['base64','bytes','sha256'])
    &&typeof row.body.base64==='string'&&natural(row.body.bytes)&&SHA.test(row.body.sha256??''),'gallery_journal_shape');
  const bytes=Buffer.from(row.body.base64,'base64');
  need(bytes.toString('base64')===row.body.base64&&bytes.length===row.body.bytes&&hash(bytes)===row.body.sha256,'gallery_journal_body');
  need(typeof row.sourceOfferId==='string'&&/^[1-9]\d{4,31}$/.test(row.sourceOfferId)
    &&row.offerId===hash(AUTO+':'+row.sourceOfferId).slice(0,24)&&iso(row.observedAt)
    &&Number.isInteger(row.httpStatus)&&row.httpStatus>=100&&row.httpStatus<=599
    &&typeof row.contentType==='string'&&typeof row.sourceUrl==='string'&&row.responseUrl===row.sourceUrl,'gallery_journal_identity');
  if(row.errorCode)need(row.httpStatus===200&&isGeorgiaGalleryAccessChallenge(bytes),'gallery_journal_challenge');
  if(Object.hasOwn(row,'attempts')){
    need(Array.isArray(row.attempts)&&row.attempts.length>0&&row.attempts.length<=4,'gallery_journal_attempts');
    let observedAt='';
    for(const attempt of row.attempts){
      need(object(attempt)&&same(Object.keys(attempt).sort(),['body','contentType','httpStatus','observedAt','responseUrl'])
        &&object(attempt.body)&&same(Object.keys(attempt.body).sort(),['base64','bytes','sha256'])
        &&typeof attempt.body.base64==='string'&&natural(attempt.body.bytes)&&SHA.test(attempt.body.sha256??'')
        &&iso(attempt.observedAt)&&attempt.observedAt>=observedAt&&attempt.observedAt<=row.observedAt
        &&typeof attempt.responseUrl==='string'&&typeof attempt.contentType==='string'&&Number.isInteger(attempt.httpStatus)
        &&attempt.httpStatus>=0&&attempt.httpStatus<=599&&![401,403,404,410,429].includes(attempt.httpStatus),'gallery_journal_attempts');
      const attemptBytes=Buffer.from(attempt.body.base64,'base64');
      need(attemptBytes.toString('base64')===attempt.body.base64&&attemptBytes.length===attempt.body.bytes
        &&hash(attemptBytes)===attempt.body.sha256,'gallery_journal_attempts');
      observedAt=attempt.observedAt;
    }
  }
  return {row,bytes};
}
/** Replays only exact non-monetary drive and horsepower facts from the already sealed gallery
 * journal inherited by a field derivative. Parser failures remain unknown;
 * identity, body and journal hashes are still checked for every visited row. */
export async function readGeorgiaSavedDetailJournal(filename,{expected}={}){
  need(path.isAbsolute(filename)&&path.normalize(filename)===filename&&expected instanceof Map,'gallery_journal_input');
  const drives=new Map(),powers=new Map(),seen=new Set();let rows=0;
  for await(const line of lines(filename)){
    const {row,bytes}=checkedGalleryJournalRow(line),identity=expected.get(row.offerId);
    need(identity&&identity.sourceOfferId===row.sourceOfferId&&identity.sourceUrl===row.sourceUrl&&!seen.has(row.offerId),'gallery_journal_binding');
    seen.add(row.offerId);rows++;
    if(row.httpStatus!==200)continue;
    let saved;
    try{saved=parseAutoPapaSavedFacts({...row,bytes,expectedBytes:row.body.bytes,expectedSha256:row.body.sha256});}
    catch(error){need(/^georgia_autopapa_saved_facts_[a-z0-9_]+$/.test(error?.message??''),'gallery_journal_parser');continue;}
    need(isVerifiedAutoPapaSavedFacts(saved)&&saved.offerId===row.offerId&&saved.sourceOfferId===row.sourceOfferId
      &&saved.sourceUrl===row.sourceUrl&&saved.observedAt===row.observedAt&&same(saved.body,{bytes:row.body.bytes,sha256:row.body.sha256}),
    'gallery_journal_authority');
    const common={offerId:row.offerId,sourceOfferId:row.sourceOfferId,sourceUrl:row.sourceUrl,observedAt:row.observedAt,
      body:structuredClone(saved.body),journalLineSha256:hash(line)};
    if(saved.drive)drives.set(row.offerId,Object.freeze({version:1,kind:'georgia-autopapa-saved-drive-v1',
      ...common,value:saved.drive.value,rawValue:saved.drive.rawValue,source:saved.drive.source}));
    if(saved.powerHp)powers.set(row.offerId,Object.freeze({version:1,kind:'georgia-autopapa-saved-power-hp-v1',
      ...common,value:saved.powerHp.value,rawValue:saved.powerHp.rawValue,source:saved.powerHp.source}));
  }
  return Object.freeze({rows,drives,powers});
}
export async function readGeorgiaFieldJournals(files,paths,expected){
  const journals=[];
  for(const [key,name] of [['gallerySource','GALLERY_SOURCE.ndjson'],['retainedGallerySource','RETAINED_GALLERY_SOURCE.ndjson']]){
    if(!files[key])continue;
    need(files[key].name===name&&typeof paths[name]==='string','gallery_journal_binding');
    const journal=await readGeorgiaSavedDetailJournal(paths[name],{expected});
    need(journal.rows<=expected.size,'gallery_journal_census');
    journals.push(journal);
  }
  const combined=journals.length?mergeGeorgiaSavedDetailJournals(journals):{rows:0,drives:new Map(),powers:new Map()};
  need([...combined.drives,...combined.powers].every(([id])=>expected.has(id)),'gallery_journal_census');
  return combined;
}
export function mergeGeorgiaSavedDetailJournals(journals){
  need(Array.isArray(journals)&&journals.length>0,'gallery_journal_merge_input');
  const drives=new Map(),powers=new Map();let rows=0;
  for(const journal of journals){
    need(object(journal)&&natural(journal.rows)&&journal.drives instanceof Map&&journal.powers instanceof Map,'gallery_journal_merge_input');
    rows+=journal.rows;
    for(const [field,target] of [['drive',drives],['power_hp',powers]]){
      const facts=field==='drive'?journal.drives:journal.powers;
      for(const [id,fact] of facts){
        const previous=target.get(id);
        if(previous)need(previous.value===fact.value,'gallery_journal_'+field+'_conflict');
        else target.set(id,fact);
      }
    }
  }
  return Object.freeze({rows,drives,powers});
}
export async function readGeorgiaSavedDriveJournal(filename,options){
  const detail=await readGeorgiaSavedDetailJournal(filename,options);return Object.freeze({rows:detail.rows,facts:detail.drives});
}
function stripped(row){const copy=structuredClone(row);for(const field of fields)delete copy[field];return copy;}
function keysFromQuery(db,row){
  return {make:row.make_key,color:row.color_key,fuel:row.fuel_key,bodyType:row.body_key,
    transmission:row.transmission_key,drive:row.drive_key,auctionGrade:row.grade_key,filterPowerHp:row.filter_power_hp,
    modelTerms:db.prepare('SELECT term FROM model_terms WHERE id=? ORDER BY rowid').all(row.id).map(value=>value.term)};
}
function compareTables(parent,next,sql,allowed=[],isolated=new Map(),priceKeys=[]){
  const before=parent.prepare(sql).iterate(),after=next.prepare(sql).iterate();
  try{for(;;){const a=before.next(),b=after.next();need(a.done===b.done,'table_cardinality');if(a.done)break;
    for(const key of (isolated.has(a.value.id)?[...allowed,...priceKeys]:allowed)){delete a.value[key];delete b.value[key];}
    need(same(a.value,b.value),'protected_table_changed');}}
  finally{before.return?.();after.return?.();}
}
function checkedRecord(record,{providerCollectionSha256,original,prepared}){
  need(isVerifiedGeorgiaSavedFieldRecord(record),'record_authority');
  const value=structuredClone(record),provenance=value.provenance;
  need(value.version===1&&value.kind==='georgia-verified-saved-field-record-v1'&&value.sourceId===AUTO
    &&value.id===original.id&&value.sourceOfferId===original.sourceOfferId
    &&value.id===hash(AUTO+':'+value.sourceOfferId).slice(0,24)
    &&value.sourceUrl===original.operational?.sourceUrl&&value.sourceUrl===prepared.operational?.sourceUrl
    &&iso(value.observedAt)&&value.observedAt===original.operational?.savedSourceObservedAt
    &&value.observedAt===prepared.operational?.savedSourceObservedAt,'record_identity');
  need(object(provenance)&&provenance.providerCollectionSha256===providerCollectionSha256
    &&Number.isSafeInteger(provenance.sequence)&&provenance.sequence>0
    &&Number.isSafeInteger(provenance.sourcePageNumber)&&provenance.sourcePageNumber>0
    &&['receiptSha256','rawSha256','rawRowSha256','rawCardSha256'].every(key=>SHA.test(provenance[key]??'')),'record_provenance');
  need(object(value.fields)&&same(Object.keys(value.fields).sort(),[...fields].sort()),'record_fields');
  for(const field of fields){const fact=value.fields[field];
    need(object(fact)&&['exact','missing','ambiguous','conflict'].includes(fact.status),'field_status');
    if(fact.status==='exact')need(object(fact.witness)&&(field==='mileageKm'
      ?typeof fact.value==='number'&&Number.isFinite(fact.value)&&fact.value>=0
      :field==='powerHp'?typeof fact.value==='number'&&Number.isFinite(fact.value)&&fact.value>0&&fact.value<=2500
      :fieldValues[field].includes(fact.value)),'field_value');
    else need(fact.value===null,'unknown_value');
  }
  return value;
}
export function georgiaFieldEffectiveFact(record,field,detailFact){
  const fact=record.fields[field];
  if(!['drive','powerHp'].includes(field)||!detailFact)return fact;
  if(fact.status==='exact')need(fact.value===detailFact.value,'detail_'+field+'_conflict');
  if(fact.status==='missing')return {status:'exact',value:detailFact.value,witness:null};
  return fact;
}
function applyFields(full,projection,queryRow,record,detailFacts){
  const decisions={},nextKeys={};
  for(const field of fields){const fact=georgiaFieldEffectiveFact(record,field,detailFacts?.[field]),a=full[field],b=projection[field],key=fieldKeys[field],oldKey=key?queryRow?.[key]:undefined;
    if(fact.status!=='exact'){decisions[field]={outcome:'source_'+fact.status};continue;}
    const overlays=[full.savedCalculationPreview?.parameters,projection.savedCalculationPreview?.parameters];
    const conflictingOverlay=overlays.find(value=>object(value)&&Object.hasOwn(value,field)&&value[field]!==fact.value);
    if(conflictingOverlay){decisions[field]={outcome:'retained_preview_conflict',previewValue:conflictingOverlay[field]??null};continue;}
    if(!empty(a)&&a!==fact.value||!empty(b)&&b!==fact.value){
      decisions[field]={outcome:'retained_existing_conflict',fullValue:a??null,projectionValue:b??null};continue;
    }
    // The accepted pickup classifier may already have a nonempty key even
    // when the projected body is missing. Source SUV is not permission to
    // overwrite that existing key or infer an offroad/pickup classification.
    if(key&&!empty(oldKey)&&oldKey!==fact.value){
      decisions[field]={outcome:'retained_index_conflict',indexValue:oldKey};continue;
    }
    const fillFull=empty(a),fillProjection=empty(b),fillIndex=Boolean(key&&queryRow&&empty(oldKey));
    if(fillFull)full[field]=fact.value;if(fillProjection)projection[field]=fact.value;
    if(key&&queryRow)nextKeys[queryKeyNames[field]??field]=fact.value;
    decisions[field]={outcome:fillFull||fillProjection||fillIndex?'filled':'already_equal',
      fullChanged:fillFull,projectionChanged:fillProjection,indexChanged:fillIndex};
    need(full[field]===fact.value&&projection[field]===fact.value,'field_consistency');
  }
  return {decisions,nextKeys};
}

/** Create a new immutable local derivative using only verified saved-source
 * field capabilities. This function has no source, FX, pricing, remote-storage
 * or publication clients. Original pricing inputs and gallery evidence remain
 * exact bytes; only five public fields and their index/locator proofs may move.
 * Existing known values and keys win over a conflicting source observation. */
export async function buildGeorgiaFieldGeneration({parentDirectory,parentReceipt,expectedParentReference,
  generationId,outputDirectory,fieldRecords,isolateConflicts=false,assertAuthority=async()=>{},onProgress=async()=>{}}={}){
  const reference=structuredClone(parserMarketStateModel('georgia').validateReference(expectedParentReference));
  need(reference.owner&&SHA.test(reference.receiptSha256??'')&&SHA.test(reference.sourceReceiptSha256??'')
    &&reference.runtimeSha&&iso(reference.pricingAsOf),'parent_reference');
  need(GEN.test(generationId??'')&&generationId!==reference.generationId&&path.isAbsolute(parentDirectory)
    &&path.normalize(parentDirectory)===parentDirectory&&await fs.realpath(parentDirectory)===parentDirectory
    &&path.isAbsolute(outputDirectory)&&path.normalize(outputDirectory)===outputDirectory
    &&await fs.realpath(path.dirname(outputDirectory))===path.dirname(outputDirectory)
    &&outputDirectory!==parentDirectory&&!outputDirectory.startsWith(parentDirectory+path.sep),'directory_scope');
  need(fieldRecords&&typeof fieldRecords[Symbol.asyncIterator]==='function'||Array.isArray(fieldRecords),'record_stream');
  const receipt=structuredClone(parentReceipt),root='catalog/market-rebuild/v1/georgia/runs/'+reference.owner.runId+'/'+reference.owner.attempt+'/generation';
  need(digest(receipt)===reference.receiptSha256&&receipt.version===1&&receipt.kind==='georgia-private-generation-v1'
    &&receipt.market==='georgia'&&same(receipt.owner,reference.owner)&&receipt.root===root&&receipt.published===false
    &&receipt.liveCatalogWrites===0&&receipt.deletions===0&&Array.isArray(receipt.files)
    &&new Set(receipt.files.map(pin=>pin.name)).size===receipt.files.length
    &&receipt.binding?.market==='georgia'&&receipt.binding.generationId===reference.generationId
    &&receipt.binding.generationManifestSha256===reference.manifestSha256&&receipt.binding.runtimeSha===reference.runtimeSha,'parent_receipt');
  const knownNames=[...Object.values(baseFiles),...Object.values(presentationFiles),'GENERATION.json',archiveName];
  need(receipt.files.every(pin=>knownNames.includes(pin.name))
    &&[...Object.values(baseFiles),'GENERATION.json',archiveName].every(name=>receipt.files.some(pin=>pin.name===name)),'parent_file_set');
  const check=async()=>need(await assertAuthority()!==false,'authority');await check();
  const pins={},identities={};
  for(const pin of receipt.files){const before=await fs.lstat(path.join(parentDirectory,pin.name));
    pins[pin.name]=await checkedFile(parentDirectory,pin);
    need(statEqual(before,await fs.lstat(path.join(parentDirectory,pin.name))),'parent_file_changed');identities[pin.name]=before;}
  const checkParent=async(full=false)=>{for(const [name,identity] of Object.entries(identities)){
    need(statEqual(identity,await fs.lstat(path.join(parentDirectory,name))),'parent_file_changed');
    if(full)await checkedFile(parentDirectory,pins[name]);}};
  need(pins['GENERATION.json'].sha256===reference.manifestSha256&&pins['SOURCE.json'].sha256===receipt.binding.sourceDescriptorSha256,'parent_binding');
  const parent=await readJson(parentDirectory,'GENERATION.json');
  need(parent.version===1&&parent.schemaVersion===1&&parent.kind==='georgia-local-generation-v1'&&parent.market==='georgia'
    &&parent.vehicleMarket==='georgia'&&parent.minimumYear===2015&&parent.generationId===reference.generationId
    &&parent.pricingRuntimeSha===reference.runtimeSha&&parent.sourceObservedAt===reference.sourceObservedAt
    &&parent.pricingAsOf===reference.pricingAsOf&&parent.prepared===true&&parent.published===false&&parent.activationAuthorized===false
    &&natural(parent.rows)&&natural(parent.sourceRows)&&parent.rows<=parent.sourceRows&&object(parent.files)
    &&parent.fieldEnrichment===undefined,'parent_manifest');
  const manifestFiles={...baseFiles,...Object.fromEntries(Object.entries(presentationFiles).filter(([key])=>Object.hasOwn(parent.files,key)))};
  need(same(Object.keys(parent.files).sort(),Object.keys(manifestFiles).sort())
    &&same(receipt.files.map(pin=>pin.name).sort(),[...Object.values(manifestFiles),'GENERATION.json',archiveName].sort()),'manifest_files');
  for(const [key,name] of Object.entries(manifestFiles))need(parent.files[key]?.name===name&&same(parent.files[key],pins[name]),'manifest_file_binding');
  const source=await readJson(parentDirectory,'SOURCE.json'),fx=await readJson(parentDirectory,'FX_RECEIPT.json'),
    context=await readJson(parentDirectory,'RUNTIME_CONTEXT.json'),reconciliation=await readJson(parentDirectory,'RECONCILIATION.json'),
    normalizedFile=await readJson(parentDirectory,'NORMALIZED.json');
  const normalized=normalizedFile?.snapshot;
  need(same(source,parent.source)&&source.sourceRoot===reference.sourceRoot&&source.sourceCollectionSha===reference.sourceReceiptSha256
    &&source.sourceObservedAt===reference.sourceObservedAt&&source.sourceCount===parent.sourceRows,'source_binding');
  need(fx.receipt?.market==='georgia'&&fx.receiptSha256===parent.pricingReceiptSha256&&digest(fx.receipt)===fx.receiptSha256
    &&fx.receipt.pricingAsOf===parent.pricingAsOf,'fx_binding');
  need(context.receiptSha256===parent.contextReceiptSha256&&digest(context.receipt)===context.receiptSha256
    &&same(context.receipt.fxBatch,fx)&&context.receipt.sourceObservedAt===parent.sourceObservedAt
    &&context.receipt.pricingAsOf===parent.pricingAsOf&&context.receipt.sourceSnapshotSha256===parent.sourceSnapshotSha256,'context_binding');
  need(normalizedFile?.version===1&&normalizedFile.kind==='georgia-normalized-source-v1'&&normalizedFile.market==='georgia'
    &&normalizedFile.sourceCollectionSha===source.sourceCollectionSha&&normalizedFile.sourceSnapshotSha256===parent.sourceSnapshotSha256
    &&normalized?.version===1&&normalized.sourceCount===parent.sourceRows&&Array.isArray(normalized.items)
    &&normalized.items.length===parent.sourceRows&&digest(normalized)===parent.sourceSnapshotSha256,'normalized_binding');
  need(same(reconciliation,parent.reconciliation)&&reconciliation.generationId===parent.generationId
    &&reconciliation.sourceRows===parent.sourceRows&&reconciliation.processedRows===parent.sourceRows
    &&reconciliation.admittedRows===parent.rows&&reconciliation.excludedRows+parent.rows===parent.sourceRows
    &&reconciliation.allInputRowsAccountedFor===true,'reconciliation');
  const semantics=openGeorgiaQuerySemantics(await readJson(parentDirectory,'FILTER_SEMANTICS.json'),parent.filterSemanticsSha256);
  need(same(semantics.cityKeys,parent.cityKeys),'city_keys');
  const providers=source.providerReferences?.filter(value=>value.sourceId===AUTO);
  need(providers?.length===1&&SHA.test(providers[0].collectionSha256??''),'provider_reference');
  const providerCollectionSha256=providers[0].collectionSha256;
  let inheritedPresentation=null;
  if(parent.files.presentation){
    const presentation=await readJson(parentDirectory,'PRESENTATION.json'),enrichment=parent.presentationEnrichment;
    need(isGeorgiaFieldPresentationParent({manifest:parent,parentManifestSha256:reference.manifestSha256,presentation}),
      'presentation_binding');
    inheritedPresentation={generationId:parent.generationId,manifestSha256:reference.manifestSha256,enrichmentSha256:digest(enrichment),
      evidence:parent.files.presentation,...(parent.files.gallerySource?{gallerySource:parent.files.gallerySource}:{}),
      ...(parent.files.retainedGallerySource?{retainedGallerySource:parent.files.retainedGallerySource}:{})};
  }else need(parent.presentationEnrichment===undefined&&!parent.files.gallerySource&&!parent.files.retainedGallerySource,'presentation_binding');
  const originals=new Map();
  for(const row of normalized.items){need(typeof row?.id==='string'&&!originals.has(row.id),'normalized_identity');originals.set(row.id,row);}
  const detailExpected=new Map([...originals.values()].filter(row=>row.sourceId===AUTO).map(row=>[row.id,
    {sourceOfferId:row.sourceOfferId,sourceUrl:row.operational?.sourceUrl}]));
  const journalPaths=Object.fromEntries(['GALLERY_SOURCE.ndjson','RETAINED_GALLERY_SOURCE.ndjson'].map(name=>[name,path.join(parentDirectory,name)]));
  const detailJournal=await readGeorgiaFieldJournals(parent.files,journalPaths,detailExpected);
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
    const eligible=new Map();
    for(const saved of parentDb.prepare('SELECT id,full_json,full_sha256 FROM offers').iterate()){
      need(hash(saved.full_json)===saved.full_sha256,'parent_detail_checksum');const row=JSON.parse(saved.full_json),original=originals.get(saved.id);
      need(original&&row.id===saved.id&&row.sourceId===original.sourceId&&row.sourceOfferId===original.sourceOfferId,'parent_offer_identity');
      if(row.sourceId===AUTO)eligible.set(saved.id,row);
    }
    const records=new Map(),capabilities=[];
    for await(const record of fieldRecords){
      need(eligible.has(record?.id)&&!records.has(record.id),'record_census');
      records.set(record.id,checkedRecord(record,{providerCollectionSha256,original:originals.get(record.id),prepared:eligible.get(record.id)}));
      capabilities.push(record);if(records.size%250===0)await check();
    }
    need(records.size===eligible.size&&records.size>0,'record_census');
    const checkRecords=()=>{for(const record of capabilities)need(isVerifiedGeorgiaSavedFieldRecord(record)&&same(record,records.get(record.id)),'records_changed');};
    checkRecords();await checkParent();await check();
    await fs.mkdir(outputDirectory,{mode:0o700});need(await fs.realpath(outputDirectory)===outputDirectory,'output_directory');
    const paths=Object.fromEntries(Object.entries({...manifestFiles,manifest:'GENERATION.json',pricingContext:archiveName,fieldEnrichment:evidenceName})
      .map(([key,name])=>[key,path.join(outputDirectory,name)]));
    const copied=receipt.files.filter(pin=>!['GENERATION.json','details.sqlite','query.sqlite','RECONCILIATION.json','DISPOSITIONS.ndjson'].includes(pin.name));
    for(const pin of copied){await fs.copyFile(path.join(parentDirectory,pin.name),path.join(outputDirectory,pin.name),constants.COPYFILE_EXCL);
      await checkedFile(outputDirectory,pins[pin.name]);}
    await fs.copyFile(path.join(parentDirectory,'details.sqlite'),paths.details,constants.COPYFILE_EXCL);await fs.chmod(paths.details,0o600);
    db=new DatabaseSync(paths.details,{allowExtension:false});db.exec('PRAGMA trusted_schema=OFF;PRAGMA journal_mode=DELETE;BEGIN;');
    const setOffer=db.prepare('UPDATE offers SET full_json=?,full_sha256=?,projection_json=?,projection_sha256=? WHERE id=?');
    const getQuery=parentQuery.prepare('SELECT * FROM cards WHERE id=?'),hashes=new Map(),updatedKeys=new Map(),summaries=[];
    const isolated=new Map(),adjusted={...reconciliation};
    const coverage={eligibleRows:eligible.size,verifiedRows:records.size,changedRows:0,unchangedRows:0,
      parentPreviewFields:Object.fromEntries(fields.map(field=>[field,{absent:0,explicitNull:0,nonNull:0}])),
      fields:Object.fromEntries(fields.map(field=>[field,{exact:0,missing:0,ambiguous:0,conflict:0,filled:0,already_equal:0,
        retained_existing_conflict:0,retained_index_conflict:0,retained_preview_conflict:0}]))};let rows=0;
    for(const saved of parentDb.prepare('SELECT * FROM offers ORDER BY id').iterate()){
      need(hash(saved.full_json)===saved.full_sha256&&hash(saved.projection_json)===saved.projection_sha256,'parent_offer_checksum');
      const full=JSON.parse(saved.full_json),projection=JSON.parse(saved.projection_json),beforeFull=structuredClone(full),beforeProjection=structuredClone(projection),record=records.get(saved.id);
      need(full.id===saved.id&&projection.id===saved.id,'offer_identity');let decisions=null;
      if(record){const queryRow=getQuery.get(saved.id);need(Boolean(queryRow)===(saved.admitted===1),'query_admission');
        const detailDrive=detailJournal.drives.get(saved.id)??null,detailPowerHp=detailJournal.powers.get(saved.id)??null,
          applied=applyFields(full,projection,queryRow,record,{drive:detailDrive,powerHp:detailPowerHp});decisions=applied.decisions;updatedKeys.set(saved.id,applied.nextKeys);
        for(const field of fields){const counts=coverage.fields[field],fact=record.fields[field],decision=decisions[field];
          counts[fact.status]++;if(!decision.outcome.startsWith('source_'))counts[decision.outcome]++;
          const parameters=beforeFull.savedCalculationPreview?.parameters;
          coverage.parentPreviewFields[field][!object(parameters)||!Object.hasOwn(parameters,field)?'absent':parameters[field]===null?'explicitNull':'nonNull']++;}
        if(isolateConflicts&&conflictFields(decisions).length){
          isolated.set(saved.id,{parameters:[full,projection].map(item=>Object.fromEntries(fields.filter(key=>Object.hasOwn(item.savedCalculationPreview?.parameters??{},key)).map(key=>[key,item.savedCalculationPreview.parameters[key]]))),admitted:Boolean(saved.admitted),seller:Number(full.sellerPriceRub)>0});
          sellerOnly(full);sellerOnly(projection);
          clearQuote(db,saved.id,parent.cityKeys);
        }
        if(isolated.has(saved.id)||Object.values(decisions).some(decision=>decision.outcome==='filled'))coverage.changedRows++;else coverage.unchangedRows++;
      }
      if(isolated.has(saved.id)){sellerOnly(beforeFull);sellerOnly(beforeProjection);}
      need(same(stripped(full),stripped(beforeFull))&&same(stripped(projection),stripped(beforeProjection)),'protected_offer_changed');
      const fullJson=same(full,beforeFull)?saved.full_json:JSON.stringify(full),projectionJson=same(projection,beforeProjection)?saved.projection_json:JSON.stringify(projection),
        fullSha=hash(fullJson),projectionSha=hash(projectionJson);
      if(fullJson!==saved.full_json||projectionJson!==saved.projection_json)setOffer.run(fullJson,fullSha,projectionJson,projectionSha,saved.id);
      const pin={previousFull:saved.full_sha256,previousProjection:saved.projection_sha256,full:fullSha,projection:projectionSha};hashes.set(saved.id,pin);
      if(record)summaries.push({record,...(isolated.has(saved.id)?{conflictParameters:isolated.get(saved.id).parameters}:{}),detailDrive:detailJournal.drives.get(saved.id)??null,
        detailPowerHp:detailJournal.powers.get(saved.id)??null,decisions,hashes:pin});
      rows++;if(rows%250===0){db.exec('COMMIT;BEGIN;');await check();}
    }
    need(rows===parent.sourceRows&&coverage.changedRows+coverage.unchangedRows===eligible.size,'row_cardinality');db.exec('COMMIT;');
    ledger=await fs.open(paths.dispositions,'wx',0o600);const seen=new Set();
    for await(const line of lines(path.join(parentDirectory,'DISPOSITIONS.ndjson'))){
      const row=JSON.parse(line),pin=hashes.get(row.id);
      need(pin&&!seen.has(row.id)&&row.detailSha256===pin.previousFull&&row.projectionSha256===pin.previousProjection,'disposition_binding');
      if(isolated.has(row.id)){
        const state=isolated.get(row.id).seller?'seller_only':'unpriced';
        const countKey=v=>({priced:'pricedRows',seller_only:'sellerOnlyRows',unpriced:'unpricedRows'})[v];
        if(row.admitted&&row.state!==state){
          need(adjusted[countKey(row.state)]>0&&natural(adjusted[countKey(state)]),'conflict_counts');
          adjusted[countKey(row.state)]--;adjusted[countKey(state)]++;
        }
        row.state=state;row.missing=[...new Set([...(row.missing??[]),'manual_parameters_required'])];
      }
      seen.add(row.id);await ledger.writeFile(JSON.stringify({...row,detailSha256:pin.full,projectionSha256:pin.projection})+'\n');
      if(seen.size%1000===0)await check();
    }
    need(seen.size===parent.sourceRows,'disposition_census');await ledger.sync();await ledger.close();ledgerClosed=true;
    const oldPayload=parentQuery.prepare('SELECT * FROM card_payloads WHERE id=?'),newOffer=db.prepare('SELECT * FROM offers WHERE id=?'),
      oldProjection=parentDb.prepare('SELECT projection_json FROM offers WHERE id=?'),oldCity=parentQuery.prepare('SELECT * FROM city_prices WHERE city=? AND id=?');
    const queryRows=async function*(){let ordinal=0;
      for(const saved of parentQuery.prepare('SELECT * FROM cards ORDER BY canonical_ordinal').iterate()){
        need(saved.canonical_ordinal===ordinal,'canonical_order');const payload=oldPayload.get(saved.id),offer=newOffer.get(saved.id);
        need(offer&&offer.admitted===1&&offer.canonical_ordinal===ordinal&&payload.projection_json===oldProjection.get(saved.id).projection_json,'query_offer_binding');
        const locator=JSON.parse(payload.locator_json);
        need(locator.version===1&&locator.file==='details.sqlite'&&locator.id===saved.id&&locator.sha256===hashes.get(saved.id).previousFull,'detail_locator');
        const cityPrices={};for(const key of parent.cityKeys){const price=oldCity.get(key,saved.id);
          need(price,'query_city');cityPrices[key]=isolated.has(saved.id)?{totalRub:null,ledgerSha256:null}:{totalRub:price.filter_rub,ledgerSha256:price.ledger_sha256};}
        yield {projection:JSON.parse(offer.projection_json),keys:{...keysFromQuery(parentQuery,saved),...updatedKeys.get(saved.id)},canonicalOrdinal:ordinal++,
          detailLocator:{...locator,sha256:offer.full_sha256},frozenPrice:isolated.has(saved.id)?{totalRub:null,ledgerSha256:null}:{totalRub:saved.filter_rub,ledgerSha256:payload.price_ledger_sha256},cityPrices};
      }
    };
    const queryIndex=await buildGeorgiaQueryIndex({filename:paths.query,binding:{...queryMetadata.binding,generationId},rows:queryRows(),
      expectedRows:parent.rows,cityKeys:parent.cityKeys,assertAuthority:check});
    const changed=isolated.size>0,policy=changed?conflictPolicy:'fill_missing_preserve_existing_v1';
    need(changed||queryIndex.frozenPricesSha256===parent.queryIndex.frozenPricesSha256,'frozen_prices_changed');
    const nextQuery=new DatabaseSync(paths.query,{readOnly:true,allowExtension:false});
    try{
      compareTables(parentQuery,nextQuery,'SELECT * FROM cards ORDER BY id',['body_key','transmission_key','drive_key','mileage_filter','mileage_sort','filter_power_hp','display_low_power'],isolated,['filter_rub','display_calculated','display_group','display_expensive_price']);
      compareTables(parentQuery,nextQuery,'SELECT * FROM facet_labels ORDER BY id',['bodyType','transmission','drive']);
      compareTables(parentQuery,nextQuery,'SELECT * FROM model_terms ORDER BY term,id');
      compareTables(parentQuery,nextQuery,'SELECT * FROM city_prices ORDER BY city,id',[],isolated,['filter_rub','ledger_sha256']);
      for(const [id,info] of isolated)verifyNoQuote(db,nextQuery,id,parent.cityKeys,info.admitted);
      for(const payload of nextQuery.prepare('SELECT * FROM card_payloads ORDER BY id').iterate()){
        const offer=newOffer.get(payload.id),projection=JSON.parse(payload.projection_json),card=nextQuery.prepare('SELECT * FROM cards WHERE id=?').get(payload.id),
          parentCard=parentQuery.prepare('SELECT * FROM cards WHERE id=?').get(payload.id),
          expectedKeys={...keysFromQuery(parentQuery,parentCard),...updatedKeys.get(payload.id)},
          labels=nextQuery.prepare('SELECT * FROM facet_labels WHERE id=?').get(payload.id),locator=JSON.parse(payload.locator_json);
        need(payload.projection_json===offer.projection_json&&locator.sha256===offer.full_sha256
          &&payload.price_ledger_sha256===(isolated.has(payload.id)?null:oldPayload.get(payload.id).price_ledger_sha256),'query_payload_consistency');
        for(const [field,key] of Object.entries(fieldKeys))if(Object.hasOwn(updatedKeys.get(payload.id)??{},queryKeyNames[field]??field))
          need(card[key]===projection[field]&&(field==='powerHp'||labels[field]===projection[field]),'query_field_consistency');
        const mileage=projection.mileageKm;
        need(card.mileage_filter===(typeof mileage==='number'&&mileage>0?mileage:null)
          &&card.mileage_sort===(typeof mileage==='number'&&mileage>=0?mileage:null)
          &&card.filter_power_hp===expectedKeys.filterPowerHp
          &&card.display_low_power===Number(catalogDisplayGroup(projection)===2?0:catalogPowerBand(projection)==='low'),'field_semantics');
      }
    }finally{nextQuery.close();}
    const getCalc=db.prepare('SELECT * FROM calculations WHERE id=?');let unchangedCalculations=0;
    for(const calc of parentDb.prepare('SELECT * FROM calculations').iterate()){
      if(isolated.has(calc.id))continue;
      need(same(getCalc.get(calc.id),calc),'protected_calculation');unchangedCalculations++;
    }
    need(db.prepare('SELECT COUNT(*) n FROM calculations').get().n===unchangedCalculations,'calculation_census');
    const cities=db.prepare('SELECT prices_gzip,sha256 FROM city_ledgers WHERE id=?');
    for(const row of parentDb.prepare('SELECT * FROM city_ledgers').iterate()){
      if(isolated.has(row.id))continue;
      const actual=cities.get(row.id);need(actual&&actual.sha256===row.sha256&&Buffer.from(actual.prices_gzip).equals(row.prices_gzip),'city_ledger_changed');}
    need(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok','details_integrity');db.close();closed=true;
    const nextReconciliation={...adjusted,generationId},files={...parent.files,details:await sealFile(paths.details),query:queryIndex.file,
      reconciliation:await writeJson(paths.reconciliation,nextReconciliation),dispositions:await sealFile(paths.dispositions)};
    const fieldEvidence={version:1,kind:'georgia-saved-field-evidence-v1',market:'georgia',generationId,parent:reference,
      source:{sourceDescriptorSha256:pins['SOURCE.json'].sha256,sourceCollectionSha256:source.sourceCollectionSha,
        providerCollectionSha256,sourceObservedAt:parent.sourceObservedAt},policy,fields:[...fields],coverage,
      records:summaries,invariants:{sourceObservedAt:parent.sourceObservedAt,pricingAsOf:parent.pricingAsOf,pricingRuntimeSha:parent.pricingRuntimeSha,
        frozenPricesSha256:queryIndex.frozenPricesSha256,sourceRows:parent.sourceRows,admittedRows:parent.rows,
        sourceFilesPreserved:true,pricingInputsPreserved:true,cityLedgersPreserved:!changed,calculationsPreserved:!changed,monetaryFieldsPreserved:!changed,
        galleriesPreserved:true,existingPowerFieldsPreserved:true,sourceConfirmedPowerOnly:true,
        canonicalOrderPreserved:true,mileageZeroFilterSemanticsPreserved:true},published:false};
    files.fieldEnrichment=await writeJson(paths.fieldEnrichment,fieldEvidence);
    const manifest={...parent,generationId,queryIndex,files,reconciliation:nextReconciliation,
      fieldEnrichment:{version:1,kind:'georgia-saved-field-derivative-v1',parent:{generationId:reference.generationId,
        manifestSha256:reference.manifestSha256,receiptSha256:reference.receiptSha256},evidence:files.fieldEnrichment,
        sourceDescriptorSha256:pins['SOURCE.json'].sha256,providerCollectionSha256,policy,inheritedPresentation,
        monetaryFieldsPreserved:!changed,cityLedgersPreserved:!changed,sourceAndPricingDatesPreserved:true,galleriesPreserved:true,pricingInputsPreserved:true}};
    await check();await checkParent(true);checkRecords();
    for(const pin of copied)await checkedFile(outputDirectory,pins[pin.name]);
    for(const pin of Object.values(files)){await checkedFile(outputDirectory,pin);await fs.chmod(path.join(outputDirectory,pin.name),0o400);}
    await fs.chmod(paths.pricingContext,0o400);await check();
    const descriptor=await writeJson(paths.manifest,manifest);manifestWritten=true;await fs.chmod(paths.manifest,0o400);
    await onProgress({phase:'georgia_field_generation_prepared',generationId,rows:parent.rows,manifestSha256:descriptor.sha256,
      eligibleRows:coverage.eligibleRows,changedRows:coverage.changedRows,fields:coverage.fields});
    const result={manifest,manifestSha256:descriptor.sha256,manifestPath:paths.manifest,paths,
      files:Object.fromEntries(Object.values(paths).map(filename=>[path.basename(filename),filename])),fileDescriptors:files,
      queryIndex,reconciliation:nextReconciliation,fieldEvidence};
    proofs.set(result,{version:1,kind:'georgia-field-generation-proof-v1',generationId,directory:outputDirectory,
      manifestSha256:descriptor.sha256,fieldEvidenceSha256:files.fieldEnrichment.sha256,parent:reference,resultSha256:digest(result)});
    return result;
  }catch(error){if(manifestWritten)await fs.unlink(path.join(outputDirectory,'GENERATION.json')).catch(()=>{});throw error;}
  finally{if(db&&!closed)db.close();if(ledger&&!ledgerClosed)await ledger.close();parentDb.close();parentQuery.close();}
}

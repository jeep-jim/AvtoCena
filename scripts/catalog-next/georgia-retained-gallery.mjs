import {conflictPolicy,conflictFields} from './georgia-conflict-price.mjs';
import {verifySavedFieldArchive} from './georgia-field-install.mjs';
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {gunzipSync} from 'node:zlib';
import {calculatedCatalogPrice} from '../../apps/web/lib/catalog/calculated-price.ts';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {createPrivateParserGenerationStorage,parserGenerationRoot} from './parser-market-private-storage.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {GEORGIA_GALLERY_CONCURRENCY,isVerifiedGeorgiaGallerySelection,isVerifiedGeorgiaGalleryAccessRefusal,checkedGeorgiaGalleryTarget,verifiedGeorgiaGalleryRecords} from './georgia-presentation-capture.mjs';
import {parseAutoPapaSavedGallery,isVerifiedAutoPapaGallery} from './georgia-autopapa-gallery.mjs';
import {verifyGeorgiaGalleryInheritance,GEORGIA_GALLERY_EVIDENCE_FILE,GEORGIA_PHOTO_SOURCE_FILE} from './georgia-gallery-derivative.mjs';
import {parseAutoPapaSavedGalleryV2,isVerifiedAutoPapaGalleryV2} from './georgia-autopapa-gallery-v2-controls.mjs';
import {verifyGeorgiaGalleryRepairInheritance,GEORGIA_GALLERY_REPAIR_PRIVATE_FILES} from './georgia-gallery-repair.mjs';
import {GEORGIA_GALLERY_V2_SELECTION_SHA256,checkedGeorgiaGalleryV2ReplayPlan} from './inspect-georgia-gallery-v2-replay.mjs';
import {isGeorgiaFieldPresentationParent,readGeorgiaFieldJournals} from './georgia-field-generation.mjs';

export const RETAINED_GALLERY_FILE='RETAINED_GALLERY_SOURCE.ndjson';
export const RETAINED_GALLERY_READ_FILES=Object.freeze(['GENERATION.json','PRESENTATION.json','NORMALIZED.json',
 'GALLERY_SOURCE.ndjson',RETAINED_GALLERY_FILE,'FIELD_ENRICHMENT.json','details.sqlite','query.sqlite','DISPOSITIONS.ndjson',
 GEORGIA_GALLERY_EVIDENCE_FILE,GEORGIA_PHOTO_SOURCE_FILE]);
// Only the exact repair-v2 branch restores this complete existing private file
// set. Historical V1 branches retain their original smaller read capability.
export const RETAINED_GALLERY_REPAIR_READ_FILES=GEORGIA_GALLERY_REPAIR_PRIVATE_FILES;
const REPAIR_READ_FILES=RETAINED_GALLERY_REPAIR_READ_FILES;
const AUTO='autopapa_georgia_open',SHA=/^[a-f0-9]{64}$/,verified=new WeakMap();
const model=parserMarketStateModel('georgia'),hash=value=>createHash('sha256').update(value).digest('hex');
const digest=value=>hash(JSON.stringify(value)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value,code)=>{if(!value)throw Error('georgia_retained_gallery_'+code);};
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exactKeys=(value,keys)=>object(value)&&same(Object.keys(value).sort(),[...keys].sort());
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const freeze=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
const sameStat=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
const sameIdentity=(a,b)=>object(a)&&object(b)&&model.digest(a)===model.digest(b);
const repairKind='georgia-saved-gallery-repair-v2';
const mediaFields=['photoCount','mediaCount','videoCount','declaredMediaCount','countKind','videoBinding'];
async function repairSelection(){
 return checkedGeorgiaGalleryV2ReplayPlan(JSON.parse(await fs.readFile(new URL('../../.github/operations/catalog-next/georgia-gallery-v2-replay-plan.json',import.meta.url),'utf8')));
}
function checkedParser(parser,plan){
 need(exactKeys(parser,['version','kind','format','selectionPlanSha256','repairReference'])&&parser.version===2
  &&parser.kind==='autopapa-saved-gallery-v2'&&['photo-video-tail-v1','counterless-single-photo-v1'].includes(parser.format)
  &&parser.selectionPlanSha256===GEORGIA_GALLERY_V2_SELECTION_SHA256&&plan&&model.digest(plan)===parser.selectionPlanSha256,'v2_parser');
 const reference=model.validateReference(parser.repairReference),parent=plan.generation;
 need(reference.owner&&SHA.test(reference.receiptSha256??'')&&reference.generationId!==parent.generationId
  &&reference.manifestSha256!==parent.manifestSha256&&reference.receiptSha256!==parent.receiptSha256
  &&['sourceObservedAt','pricingAsOf','runtimeSha','sourceRoot','sourceReceiptSha256'].every(key=>reference[key]===parent[key]),'v2_origin');
 return parser;
}
function checkedV2Origin(parser,origin){
 need(origin?.kind==='accepted_generation'&&sameIdentity(origin.reference,parser.repairReference),'v2_origin');
}
function v2Summary(gallery,parser){return {parser:structuredClone(parser),...Object.fromEntries(mediaFields.map(key=>[key,structuredClone(gallery[key])]))};}

export function georgiaOriginalListingCover(row){
 const candidates=[row?.cardImageUrl,...(Array.isArray(row?.images)?row.images.map(image=>typeof image==='string'?image:image?.url):[])];
 for(const value of candidates){
  if(typeof value!=='string'||/[\x00-\x20\x7f\\]/.test(value))continue;
  try{const url=new URL(value);
   if(url.protocol==='https:'&&url.hostname==='autopapa.ge'&&!url.port&&!url.username&&!url.password&&!url.hash
    &&url.href===value&&/^\/system\/car\/photos\/\d{3}\/\d{3}\/\d{3}\/[^/]+\.(?:jpe?g|png|webp|avif)$/i.test(url.pathname)
    &&![...url.searchParams.keys()].some(key=>/token|signature|credential|session|auth/i.test(key)))return value;
  }catch{}
 }
 return null;
}

async function seal(filename){
 const before=await fs.lstat(filename);need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1,'file_type');
 const sum=createHash('sha256');let bytes=0;
 for await(const part of createReadStream(filename)){sum.update(part);bytes+=part.length;}
 need(bytes===before.size&&sameStat(before,await fs.lstat(filename)),'file_changed');
 return {name:path.basename(filename),bytes,sha256:sum.digest('hex')};
}
async function checkedJson(filename,pin){
 need(same(await seal(filename),{name:pin.name,bytes:pin.bytes,sha256:pin.sha256}),'file_pin');
 const bytes=await fs.readFile(filename);need(bytes.length===pin.bytes&&hash(bytes)===pin.sha256,'file_pin');return JSON.parse(bytes);
}
async function* lines(filename){
 // Keep only one response line in memory. Offsets let a selected gallery be
 // copied later without retaining an entire market's base64 bodies in a Map.
 let pending=Buffer.alloc(0),offset=0;
 for await(const chunk of createReadStream(filename)){
  pending=Buffer.concat([pending,chunk]);let end;
  while((end=pending.indexOf(10))!==-1){
   need(end>0&&end<=32*1024*1024&&pending[end-1]!==13,'raw_line');
   const line=pending.subarray(0,end),position={offset,bytes:end};
   yield {row:JSON.parse(line),position};offset+=end+1;pending=pending.subarray(end+1);
  }
  need(pending.length<=32*1024*1024,'raw_line');
 }
 need(pending.length===0,'raw_line_terminator');
}
async function readPosition(filename,position){
 const handle=await fs.open(filename,'r'),bytes=Buffer.alloc(position.bytes);let read=0;
 try{while(read<bytes.length){const part=await handle.read(bytes,read,bytes.length-read,position.offset+read);
  need(part.bytesRead>0,'raw_position');read+=part.bytesRead;}}
 finally{await handle.close();}
 return JSON.parse(bytes);
}
function rawBody(row){
 need(row&&row.version===1&&typeof row.offerId==='string'&&typeof row.sourceOfferId==='string'
  &&row.offerId===hash(AUTO+':'+row.sourceOfferId).slice(0,24)&&row.responseUrl===row.sourceUrl
  &&iso(row.observedAt)&&typeof row.contentType==='string'&&Number.isInteger(row.httpStatus)
  &&row.body&&natural(row.body.bytes)&&row.body.bytes<=4*1024*1024
  &&SHA.test(row.body.sha256??'')&&typeof row.body.base64==='string','raw_shape');
 const bytes=Buffer.from(row.body.base64,'base64');
 need(bytes.toString('base64')===row.body.base64&&bytes.length===row.body.bytes&&hash(bytes)===row.body.sha256,'raw_hash');
 return bytes;
}
function parsed(row,summary,selection){
 const bytes=rawBody(row);
 need(row.httpStatus===200&&summary.offerId===row.offerId&&summary.sourceOfferId===row.sourceOfferId
  &&summary.sourceUrl===row.sourceUrl&&summary.observedAt===row.observedAt
  &&same(summary.body,{bytes:row.body.bytes,sha256:row.body.sha256}),'record_binding');
 if(summary.parser!==undefined){
  checkedParser(summary.parser,selection);
  const pin=selection.candidates.find(value=>value.offerId===row.offerId);
  need(pin&&pin.sourceOfferId===row.sourceOfferId&&pin.observedAt===row.observedAt&&same(pin.body,summary.body)
   &&pin.journalLineSha256===digest(row)&&pin.format===summary.parser.format,'v2_selection');
  const gallery=parseAutoPapaSavedGalleryV2({...row,bytes,expectedBytes:row.body.bytes,expectedSha256:row.body.sha256});
  need(isVerifiedAutoPapaGalleryV2(gallery)&&!isVerifiedAutoPapaGallery(gallery)
   &&gallery.gallerySha256===summary.gallerySha256&&gallery.images.length===summary.imageCount
   &&['format','photoCount','mediaCount','videoCount','declaredMediaCount','gallerySha256'].every(key=>gallery[key]===pin[key])
   &&mediaFields.every(key=>same(summary[key],gallery[key])),'v2_gallery_pin');
  return gallery;
 }
 const gallery=parseAutoPapaSavedGallery({...row,bytes,expectedBytes:row.body.bytes,expectedSha256:row.body.sha256});
 need(isVerifiedAutoPapaGallery(gallery)&&gallery.gallerySha256===summary.gallerySha256
  &&gallery.images.length===summary.imageCount,'gallery_pin');
 return gallery;
}
function checkedOrigin(origin){
 if(origin?.kind==='accepted_generation'){
  model.validateReference(origin.reference);need(origin.reference.owner&&SHA.test(origin.reference.receiptSha256??''),'origin');
 }else need(origin?.kind==='current_capture'&&/^gen_georgia_[1-9]\d*_1$/.test(origin.generationId??'')
  &&SHA.test(origin.gallerySourceSha256??''),'origin');
 return origin;
}
function summaryFor(row,gallery,mode,cover,origin,parser){
 if(parser!==undefined){need(mode==='retained'&&isVerifiedAutoPapaGalleryV2(gallery),'v2_authority');checkedV2Origin(parser,origin);}
 return {offerId:row.offerId,sourceOfferId:row.sourceOfferId,sourceUrl:row.sourceUrl,observedAt:row.observedAt,
  body:{bytes:row.body.bytes,sha256:row.body.sha256},gallerySha256:gallery.gallerySha256,imageCount:gallery.images.length,
  mode,listingCoverUrl:cover,origin:structuredClone(origin),...(parser===undefined?{}:v2Summary(gallery,parser))};
}

function fieldPresentationInheritance(manifest,reference,byName){
 const value=manifest.fieldEnrichment;
 if(value===undefined){need(!byName.has('FIELD_ENRICHMENT.json'),'field_binding');return null;}
 const isolated=value?.policy===conflictPolicy;
 need(exactKeys(value,['version','kind','parent','evidence','sourceDescriptorSha256','providerCollectionSha256','policy','inheritedPresentation',
  'monetaryFieldsPreserved','cityLedgersPreserved','sourceAndPricingDatesPreserved','galleriesPreserved','pricingInputsPreserved'])
  &&value.version===1&&value.kind==='georgia-saved-field-derivative-v1'&&(isolated||value.policy==='fill_missing_preserve_existing_v1')
  &&value.monetaryFieldsPreserved===!isolated&&value.cityLedgersPreserved===!isolated
  &&['sourceAndPricingDatesPreserved','galleriesPreserved','pricingInputsPreserved']
   .every(key=>value[key]===true),'field_binding');
 const parent=value.parent,inherited=value.inheritedPresentation,enrichment=manifest.presentationEnrichment;
 need(exactKeys(parent,['generationId','manifestSha256','receiptSha256'])&&/^gen_georgia_[1-9]\d*_[1-9]\d*$/.test(parent.generationId??'')
  &&parent.generationId!==reference.generationId&&SHA.test(parent.manifestSha256??'')&&parent.manifestSha256!==reference.manifestSha256
  &&SHA.test(parent.receiptSha256??''),'field_parent_binding');
 const providers=manifest.source?.providerReferences;
 need(manifest.files.fieldEnrichment?.name==='FIELD_ENRICHMENT.json'&&same(value.evidence,manifest.files.fieldEnrichment)
  &&byName.has('FIELD_ENRICHMENT.json')&&byName.has('details.sqlite')&&value.sourceDescriptorSha256===manifest.files.source?.sha256
  &&SHA.test(value.sourceDescriptorSha256??'')&&SHA.test(value.providerCollectionSha256??'')
  &&Array.isArray(providers)&&providers.filter(row=>row?.sourceId===AUTO).length===1
  &&providers.find(row=>row?.sourceId===AUTO).collectionSha256===value.providerCollectionSha256,'field_source_binding');
 const rawKeys=['gallerySource','retainedGallerySource'].filter(key=>manifest.files[key]);
 need(isGeorgiaFieldPresentationParent({manifest,parentManifestSha256:parent.manifestSha256,
  expectedGenerationId:parent.generationId})
  &&exactKeys(inherited,['generationId','manifestSha256','enrichmentSha256','evidence',...rawKeys])
  &&inherited.generationId===parent.generationId&&inherited.manifestSha256===parent.manifestSha256
  &&inherited.enrichmentSha256===digest(enrichment)&&same(inherited.evidence,manifest.files.presentation)
  &&rawKeys.every(key=>same(inherited[key],manifest.files[key])),'field_inherited_binding');
 return {value,parent,inherited,isolated};
}

async function checkedFieldEvidence({field,manifest,reference,restored,byName,oldRows}){
 const evidence=await checkedJson(restored.paths['FIELD_ENRICHMENT.json'],byName.get('FIELD_ENRICHMENT.json'));
 const legacyFields=['mileageKm','bodyType','transmission','drive'],currentFields=[...legacyFields,'powerHp'],
  currentSchema=same(evidence.fields,currentFields);
 need(exactKeys(evidence,['version','kind','market','generationId','parent','source','policy','fields','coverage','records','invariants','published'])
  &&evidence.version===1&&evidence.kind==='georgia-saved-field-evidence-v1'&&evidence.market==='georgia'
  &&evidence.generationId===reference.generationId&&evidence.published===false&&evidence.policy===field.value.policy
  &&(currentSchema||same(evidence.fields,legacyFields)),'field_evidence_binding');
 const parent=model.validateReference(evidence.parent);
 need(same({generationId:parent.generationId,manifestSha256:parent.manifestSha256,receiptSha256:parent.receiptSha256},field.parent)
  &&parent.owner&&['sourceObservedAt','pricingAsOf','runtimeSha','sourceRoot','sourceReceiptSha256'].every(key=>parent[key]===reference[key]),
  'field_parent_binding');
 need(same(evidence.source,{sourceDescriptorSha256:field.value.sourceDescriptorSha256,sourceCollectionSha256:reference.sourceReceiptSha256,
  providerCollectionSha256:field.value.providerCollectionSha256,sourceObservedAt:reference.sourceObservedAt}),'field_source_binding');
 const invariant=evidence.invariants;
 need(invariant?.sourceObservedAt===reference.sourceObservedAt&&invariant.pricingAsOf===reference.pricingAsOf
  &&invariant.pricingRuntimeSha===reference.runtimeSha&&invariant.frozenPricesSha256===manifest.queryIndex.frozenPricesSha256
  &&invariant.sourceRows===manifest.sourceRows&&invariant.admittedRows===manifest.rows
  &&['cityLedgersPreserved','calculationsPreserved','monetaryFieldsPreserved'].every(key=>invariant[key]===!field.isolated)
  &&['sourceFilesPreserved','pricingInputsPreserved',
   'galleriesPreserved','canonicalOrderPreserved','mileageZeroFilterSemanticsPreserved'].every(key=>invariant[key]===true)
  &&(currentSchema?invariant.existingPowerFieldsPreserved===true&&invariant.sourceConfirmedPowerOnly===true
   :invariant.powerFieldsPreserved===true),
  'field_evidence_binding');
 const records=new Map();need(Array.isArray(evidence.records),'field_records');
 const detailDriveSchema=evidence.records.length>0&&Object.hasOwn(evidence.records[0]??{},'detailDrive');
 const detailPowerSchema=evidence.records.length>0&&Object.hasOwn(evidence.records[0]??{},'detailPowerHp');
 need(detailDriveSchema&&(currentSchema?detailPowerSchema:!detailPowerSchema),'field_detail_schema');
 const detailExpected=new Map([...oldRows.values()].filter(row=>row.sourceId===AUTO).map(row=>[row.id,
  {sourceOfferId:row.sourceOfferId,sourceUrl:checkedGeorgiaGalleryTarget(row).sourceUrl}]));
 const detailJournal=await readGeorgiaFieldJournals(manifest.files,restored.paths,detailExpected);
 for(const entry of evidence.records){
  const row=entry?.record,original=oldRows.get(row?.id);
  need(Object.hasOwn(entry??{},'detailDrive')===detailDriveSchema&&Object.hasOwn(entry??{},'detailPowerHp')===detailPowerSchema
   &&exactKeys(entry,['record','detailDrive',...(detailPowerSchema?['detailPowerHp']:[]),'decisions','hashes',
    ...(field.isolated&&conflictFields(entry.decisions).length?['conflictParameters']:[])])
   &&row?.version===1&&row.kind==='georgia-verified-saved-field-record-v1'
   &&row.sourceId===AUTO&&original?.sourceId===AUTO&&row.id===hash(AUTO+':'+row.sourceOfferId).slice(0,24)
   &&row.sourceOfferId===original.sourceOfferId&&row.sourceUrl===checkedGeorgiaGalleryTarget(original).sourceUrl
   &&row.observedAt===original.operational?.savedSourceObservedAt&&row.provenance?.providerCollectionSha256===field.value.providerCollectionSha256
   &&exactKeys(row.fields,currentSchema?currentFields:legacyFields)&&exactKeys(entry.decisions,currentSchema?currentFields:legacyFields)
   &&exactKeys(entry.hashes,['previousFull','previousProjection','full','projection'])
   &&Object.values(entry.hashes).every(value=>SHA.test(value??''))&&!records.has(row.id),'field_records');
  if(detailDriveSchema){const detailDrive=detailJournal.drives.get(row.id)??null;
   need(same(entry.detailDrive,detailDrive),'field_detail_drive');
   if(detailDrive&&row.fields?.drive?.status==='exact')need(row.fields.drive.value===detailDrive.value,'field_detail_drive');
  }
  if(detailPowerSchema){const detailPower=detailJournal.powers.get(row.id)??null;
   need(same(entry.detailPowerHp,detailPower),'field_detail_power');
   if(detailPower&&row.fields?.powerHp?.status==='exact')need(row.fields.powerHp.value===detailPower.value,'field_detail_power');
  }
  records.set(row.id,entry);
 }
 const eligible=[...oldRows.values()].filter(row=>row.sourceId===AUTO).length;
 need(records.size===eligible&&evidence.coverage?.eligibleRows===eligible&&evidence.coverage.verifiedRows===eligible
  &&natural(evidence.coverage.changedRows)&&natural(evidence.coverage.unchangedRows)
  &&evidence.coverage.changedRows+evidence.coverage.unchangedRows===eligible,'field_records');
 return {...field,parentReference:parent,records};
}

function inheritedGalleryParts(presentation,archived,field){
 if(!field)return same(presentation.gallery.archiveParts,archived.parts);
 // FIELD copied the exact raw bytes into its own receipt. The only allowed
 // archive-part difference is the verified immediate parent's owner prefix.
 const root=parserGenerationRoot('georgia',field.parentReference.owner);
 return same(presentation.gallery.archiveParts,archived.parts.map((part,index)=>({...part,
  key:root+'/files/GALLERY_SOURCE.ndjson/'+index+'-'+part.sha256})));
}

async function checkFieldGalleryRows({field,manifest,restored,prior,guard,photoLayer}){
 const filename=restored.paths['details.sqlite'];need(same(await seal(filename),manifest.files.details),'field_details');
 const db=new DatabaseSync(filename,{readOnly:true,allowExtension:false});
 try{
  db.exec('PRAGMA trusted_schema=OFF;');
  need(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok'
   &&db.prepare('SELECT COUNT(*) n FROM offers').get().n===manifest.sourceRows
   &&db.prepare('SELECT COUNT(*) n FROM offers WHERE admitted=1').get().n===manifest.rows,'field_details');
  const get=db.prepare('SELECT id,full_json,full_sha256,projection_json,projection_sha256 FROM offers WHERE id=?'),
   getCities=db.prepare('SELECT prices_gzip,sha256 FROM city_ledgers WHERE id=?');
  let checked=0;
  for(const [id,value]of prior){
   const entry=field.records.get(id),saved=get.get(id);
   need(entry&&saved&&hash(saved.full_json)===saved.full_sha256
    &&hash(saved.projection_json)===saved.projection_sha256,'field_row_binding');
   const inherited=photoLayer?.parentOffer(saved),full=inherited?.full??JSON.parse(saved.full_json),
    projection=inherited?.projection??JSON.parse(saved.projection_json),summary=value.summary;
   need(digest(full)===entry.hashes.full&&digest(projection)===entry.hashes.projection,'field_row_binding');
   need(full.id===id&&projection.id===id&&full.sourceId===AUTO&&full.sourceOfferId===summary.sourceOfferId
    &&full.operational?.sourceUrl===summary.sourceUrl&&full.sourceOfferId===entry.record.sourceOfferId
    &&full.operational.sourceUrl===entry.record.sourceUrl,'field_row_binding');
   need(same(full.images,value.gallery.images)&&full.cardImageUrl===value.gallery.images[0].url,'field_gallery_binding');
   const city=getCities.get(id);need(city,'field_price_binding');
   const bytes=gunzipSync(city.prices_gzip);need(hash(bytes)===city.sha256,'field_price_binding');
   // Use the same saved-quote selector as the generation builder. A legitimate
   // seller preview may have full.totalRub=null and a positive delivered quote.
   const rub=calculatedCatalogPrice(full)||null;
   need(rub===(calculatedCatalogPrice(projection)||null)&&JSON.parse(bytes).baseRub===rub,'field_price_binding');
   if(++checked%250===0)await guard();
  }
 }finally{db.close();}
 need(same(await seal(filename),manifest.files.details),'field_details');
}

/** Read only the current accepted generation's own immutable gallery proof.
 * A FIELD derivative may inherit its parent's presentation metadata, but all
 * raw bytes must be copied under and verified against the accepted receipt. */
async function openAcceptedGeorgiaGalleryArchive({previous,owner,snapshot,directory,assertAuthority}){
 need(typeof assertAuthority==='function','authority');
 if(previous===undefined||previous===null)return null;
 const suppliedSnapshot=snapshot;
 snapshot=freeze(structuredClone(suppliedSnapshot));
 need(Array.isArray(snapshot?.items),'rows');
 const sourceSnapshotSha256=digest(snapshot);
 const currentRows=new Map(snapshot.items.map(row=>[row.id,row]));need(currentRows.size===snapshot.items.length,'rows');
 const reference=freeze(structuredClone(model.validateReference(previous.reference)));
 need(reference.owner&&SHA.test(reference.receiptSha256??'')&&reference.generationId!=='gen_georgia_'+owner.runId+'_'+owner.attempt,'reference');
 const root=parserGenerationRoot('georgia',reference.owner),generationId='gen_georgia_'+owner.runId+'_'+owner.attempt;
 parserGenerationRoot('georgia',owner);
 const guard=async()=>need(await assertAuthority()!==false,'authority');
 const allowed=new Set(RETAINED_GALLERY_READ_FILES);
 let readPrevious=(key,options)=>previous.storage.read(key,options);
 const storage=createPrivateParserGenerationStorage({market:'georgia',owner:reference.owner,storage:{
  market:'georgia',assertPrivateBucket:async()=>{await guard();return previous.storage.assertPrivateBucket();},
  read:async(key,options)=>{
   need(key===root+'/complete.json'||[...allowed].some(name=>key.startsWith(root+'/files/'+name+'/')),'read_scope');
   await guard();return readPrevious(key,options);
  }}});
 need(path.isAbsolute(directory)&&path.normalize(directory)===directory&&await fs.realpath(path.dirname(directory))===path.dirname(directory),'directory');
 await guard();await fs.mkdir(directory,{mode:0o700});
 const metadata=await restorePrivateParserGeneration({market:'georgia',storage,owner:reference.owner,
  expectedReceiptSha256:reference.receiptSha256,outputDirectory:path.join(directory,'metadata'),names:['GENERATION.json']});
 const receipt=metadata.receipt,byName=new Map(receipt.files.map(file=>[file.name,file]));
 const manifest=await checkedJson(metadata.paths['GENERATION.json'],byName.get('GENERATION.json'));
 need(receipt.binding.generationManifestSha256===reference.manifestSha256&&byName.get('GENERATION.json').sha256===reference.manifestSha256
  &&receipt.binding.runtimeSha===reference.runtimeSha&&manifest.version===1&&manifest.schemaVersion===1
  &&manifest.kind==='georgia-local-generation-v1'&&manifest.market==='georgia'&&manifest.generationId===reference.generationId
  &&manifest.pricingRuntimeSha===reference.runtimeSha&&manifest.sourceObservedAt===reference.sourceObservedAt
  &&manifest.pricingAsOf===reference.pricingAsOf&&manifest.source?.sourceRoot===reference.sourceRoot
  &&manifest.source.sourceCollectionSha===reference.sourceReceiptSha256&&natural(manifest.sourceRows)&&natural(manifest.rows),'manifest_binding');
 const repaired=manifest.galleryEnrichment?.version===2&&manifest.galleryEnrichment.kind===repairKind;
 if(repaired){
  for(const name of REPAIR_READ_FILES)allowed.add(name);
  // A cycle keeps its historical V1 read boundary. Only this hash-verified
  // accepted V2 manifest selects the separate, finite repair-file capability.
  if(typeof previous.storage.readGalleryRepair==='function')
   readPrevious=(key,options)=>previous.storage.readGalleryRepair(key,options);
 }
 for(const pin of Object.values(manifest.files??{})){
  const file=byName.get(pin.name);need(file&&same(pin,{name:file.name,bytes:file.bytes,sha256:file.sha256}),'manifest_file');
 }
 const enrichment=manifest.presentationEnrichment;
 if(enrichment===undefined){
  need(!byName.has('PRESENTATION.json')&&!byName.has(RETAINED_GALLERY_FILE),'missing_presentation_binding');
  const verifyUnchanged=async()=>{
   await checkedJson(metadata.paths['GENERATION.json'],byName.get('GENERATION.json'));await guard();
   need(digest(snapshot)===sourceSnapshotSha256&&digest(suppliedSnapshot)===sourceSnapshotSha256,'snapshot_changed');
  };
  await verifyUnchanged();
  return {reference,generationId,sourceSnapshotSha256,currentRows,prior:new Map(),guard,verifyUnchanged};
 }
 need(enrichment.version===1&&['georgia-saved-presentation-derivative-v1','georgia-prepared-presentation-completion-v1'].includes(enrichment.kind)
  &&enrichment.monetaryFieldsPreserved===true&&enrichment.cityLedgersPreserved===true&&enrichment.sourceAndPricingDatesPreserved===true
  &&byName.has('PRESENTATION.json')&&byName.has('NORMALIZED.json')&&same(enrichment.evidence,manifest.files.presentation),'presentation_binding');
 let field=fieldPresentationInheritance(manifest,reference,byName);
 const names=repaired?REPAIR_READ_FILES.filter(name=>name!=='GENERATION.json'):['PRESENTATION.json','NORMALIZED.json',...['GALLERY_SOURCE.ndjson',RETAINED_GALLERY_FILE].filter(name=>byName.has(name)),
  ...(field?['FIELD_ENRICHMENT.json','details.sqlite']:[]),
  ...(field?.isolated?['query.sqlite']:[]),
  ...(manifest.galleryEnrichment?[GEORGIA_GALLERY_EVIDENCE_FILE,GEORGIA_PHOTO_SOURCE_FILE,'DISPOSITIONS.ndjson','query.sqlite']:[])];
 need(names.every(name=>allowed.has(name)),'read_scope');
 const restored=await restorePrivateParserGeneration({market:'georgia',storage,owner:reference.owner,
  expectedReceiptSha256:reference.receiptSha256,outputDirectory:path.join(directory,'proof'),names:[...new Set(names)]});
 need(same(restored.receipt,receipt),'receipt_changed');
 const presentation=await checkedJson(restored.paths['PRESENTATION.json'],byName.get('PRESENTATION.json'));
 if(field?.isolated){
  // The presentation's prices predate conflict isolation. Its exact bytes
  // are pinned by the inherited evidence. Check every current price index
  // and require a cleared quote for each actual conflict before reuse.
  const evidence=await checkedJson(restored.paths['FIELD_ENRICHMENT.json'],byName.get('FIELD_ENRICHMENT.json'));
  // GENERATION.json embeds the identical descriptor. Match its receipt
  // before local replay, without extending the previous archive read scope.
  const source=Buffer.from(JSON.stringify(manifest.source)),filename=path.join(directory,'SOURCE.json');
  need(hash(source)===manifest.files.source.sha256&&source.length===manifest.files.source.bytes,'field_source_binding');
  await fs.writeFile(filename,source,{flag:'wx',mode:0o400});
  await verifySavedFieldArchive({reference,manifest,receipt,paths:{...restored.paths,...metadata.paths,'SOURCE.json':filename}},
   {previous:evidence.parent,candidate:reference},{assertAuthority:guard});
 }
 const normalized=await checkedJson(restored.paths['NORMALIZED.json'],byName.get('NORMALIZED.json')),oldSnapshot=normalized.snapshot;
 need(normalized.version===1&&normalized.kind==='georgia-normalized-source-v1'&&normalized.market==='georgia'
  &&normalized.sourceCollectionSha===reference.sourceReceiptSha256&&normalized.sourceSnapshotSha256===manifest.sourceSnapshotSha256
  &&digest(oldSnapshot)===manifest.sourceSnapshotSha256&&oldSnapshot.version===1&&oldSnapshot.updatedAt===reference.sourceObservedAt
  &&oldSnapshot.sourceCount===manifest.sourceRows&&Array.isArray(oldSnapshot.items)
  &&oldSnapshot.items.length===manifest.sourceRows,'normalized_binding');
 need(presentation.version===1&&presentation.kind==='georgia-saved-presentation-evidence-v1'&&presentation.market==='georgia'
  &&presentation.generationId===(field?field.inherited.generationId:reference.generationId)&&presentation.published===false
  &&presentation.invariants?.sourceObservedAt===reference.sourceObservedAt&&presentation.invariants.pricingAsOf===reference.pricingAsOf
  &&presentation.invariants.pricingRuntimeSha===reference.runtimeSha&&presentation.invariants.sourceRows===manifest.sourceRows
  &&presentation.invariants.admittedRows===manifest.rows&&(field?.isolated?SHA.test(presentation.invariants.frozenPricesSha256??'')
    :presentation.invariants.frozenPricesSha256===manifest.queryIndex.frozenPricesSha256)
  &&['sourceFilesPreserved','cityLedgersPreserved','monetaryFieldsPreserved','canonicalOrderPreserved'].every(key=>presentation.invariants[key]===true)
  &&same(presentation.gallery?.coverage,enrichment.gallery)&&presentation.scope===enrichment.scope,'presentation_binding');
 const oldRows=new Map(oldSnapshot.items.map(row=>[row.id,row]));
 need(oldRows.size===oldSnapshot.items.length&&Array.isArray(snapshot?.items),'rows');
 let photoLayer=null,selection=null;
 if(manifest.galleryEnrichment){
  const paths={...restored.paths,'GENERATION.json':metadata.paths['GENERATION.json']};
  if(repaired){
   const evidence=await checkedJson(paths[GEORGIA_GALLERY_EVIDENCE_FILE],byName.get(GEORGIA_GALLERY_EVIDENCE_FILE));
   selection=checkedGeorgiaGalleryV2ReplayPlan(evidence.selectionPlan);
   photoLayer=await verifyGeorgiaGalleryRepairInheritance({manifest,reference,paths,expectedParentReference:selection.generation,
    selectionPlan:selection,selectionPlanSha256:GEORGIA_GALLERY_V2_SELECTION_SHA256,assertAuthority:guard});
  }else photoLayer=await verifyGeorgiaGalleryInheritance({manifest,reference,paths,assertAuthority:guard});
 }
 if(field)field=await checkedFieldEvidence({field,manifest,reference:photoLayer?.parentReference??reference,restored,byName,oldRows});
 const prior=new Map(),rawSummaries=new Map();
 need(Array.isArray(presentation.gallery.records),'gallery_records');
 for(const summary of presentation.gallery.records){
  if(summary.galleryComplete!==true)continue;
  need(!rawSummaries.has(summary.offerId),'duplicate_gallery');rawSummaries.set(summary.offerId,summary);
 }
 need(rawSummaries.size===presentation.gallery.coverage.completeRows,'gallery_count');
 if(rawSummaries.size){
  need(restored.paths['GALLERY_SOURCE.ndjson']&&same(presentation.gallery.sourceFile,manifest.files.gallerySource)
   &&inheritedGalleryParts(presentation,byName.get('GALLERY_SOURCE.ndjson'),field)
   &&presentation.gallery.durableReadbackVerified===true,'gallery_archive');
  for await(const {row,position} of lines(restored.paths['GALLERY_SOURCE.ndjson'])){
   const summary=rawSummaries.get(row.offerId);if(!summary)continue;
   need(!prior.has(row.offerId),'duplicate_gallery');
   const gallery=parsed(row,summary),old=oldRows.get(row.offerId);
   need(old?.sourceId===AUTO&&old.sourceOfferId===row.sourceOfferId&&checkedGeorgiaGalleryTarget(old).sourceUrl===row.sourceUrl,'old_identity');
   prior.set(row.offerId,{summary,gallery,position,filename:restored.paths['GALLERY_SOURCE.ndjson'],wrapped:false,
    cover:georgiaOriginalListingCover(old),origin:{kind:'accepted_generation',reference}});
  }
  need(prior.size===rawSummaries.size,'gallery_missing');
 }
 const retained=presentation.retainedGalleries;
 if(retained!==undefined){
  need(retained.version===1&&retained.kind==='georgia-accepted-gallery-retention-v1'
   &&retained.sourceSnapshotSha256===manifest.sourceSnapshotSha256
   &&Array.isArray(retained.records)&&retained.records.length>0&&restored.paths[RETAINED_GALLERY_FILE]
   &&natural(retained.retainedRows)&&natural(retained.currentCaptureRows)&&retained.retainedRows+retained.currentCaptureRows===retained.records.length
   &&retained.records.every(row=>['retained','current_capture'].includes(row.mode)&&natural(row.imageCount)&&row.imageCount>0)
   &&retained.records.filter(row=>row.mode==='retained').length===retained.retainedRows
   &&retained.images===retained.records.reduce((sum,row)=>sum+row.imageCount,0)&&retained.sourceRequests===0&&retained.historicalFxRequests===0
   &&same(retained.file,manifest.files.retainedGallerySource)&&same(enrichment.retainedGalleries,{...retained,records:undefined}),
   'retained_binding');
  const summaries=new Map(retained.records.map(row=>[row.offerId,row]));
  need(summaries.size===retained.records.length,'duplicate_gallery');
  const seen=new Set();
  for await(const {row:saved,position} of lines(restored.paths[RETAINED_GALLERY_FILE])){
   const v2=saved?.version===2&&saved.kind==='georgia-retained-gallery-record-v2';
   need(v2||saved?.version===1&&saved.kind==='georgia-retained-gallery-record-v1'&&saved.parser===undefined,'retained_record');
   const row=saved.observation,summary=summaries.get(row?.offerId);
   need(summary&&!seen.has(row.offerId)&&!prior.has(row.offerId)
    &&saved.listingCoverUrl===summary.listingCoverUrl&&saved.mode===summary.mode&&same(saved.origin,summary.origin),'retained_record');
   if(v2){selection??=await repairSelection();checkedParser(saved.parser,selection);checkedV2Origin(saved.parser,saved.origin);
    need(exactKeys(saved,['version','kind','mode','listingCoverUrl','origin','parser','observation'])
     &&exactKeys(summary,['offerId','sourceOfferId','sourceUrl','observedAt','body','gallerySha256','imageCount','mode','listingCoverUrl','origin','parser',...mediaFields])
     &&same(saved.parser,summary.parser)&&saved.mode==='retained','retained_record');}
   else need(summary.parser===undefined,'retained_record');
   const gallery=parsed(row,summary,v2?selection:undefined),old=oldRows.get(row.offerId);
   need(old?.sourceId===AUTO&&old.sourceOfferId===row.sourceOfferId&&checkedGeorgiaGalleryTarget(old).sourceUrl===row.sourceUrl
    &&georgiaOriginalListingCover(old)===saved.listingCoverUrl,'old_identity');
   prior.set(row.offerId,{summary,gallery,position,filename:restored.paths[RETAINED_GALLERY_FILE],wrapped:true,
    cover:saved.listingCoverUrl,origin:checkedOrigin(saved.origin),...(v2?{parser:saved.parser,selection}: {})});seen.add(row.offerId);
  }
  need(seen.size===summaries.size,'retained_missing');
 }else need(enrichment.retainedGalleries===undefined&&!byName.has(RETAINED_GALLERY_FILE),'retained_binding');
 if(field)await checkFieldGalleryRows({field,manifest,restored,prior,guard,photoLayer});
 if(photoLayer){
  need(field,'gallery_field_parent');
  for(const [id,value]of photoLayer.observations){
   if(!value.gallery)continue;
   const old=oldRows.get(id),summary=value.summary;
   need(old?.sourceId===AUTO&&old.sourceOfferId===summary.sourceOfferId
    &&checkedGeorgiaGalleryTarget(old).sourceUrl===summary.sourceUrl,'photo_identity');
   let parser;
   if(isVerifiedAutoPapaGalleryV2(value.gallery)){
    need(repaired&&selection&&summary.parser?.version===2,'v2_authority');
    parser=checkedParser({version:2,kind:'autopapa-saved-gallery-v2',format:value.gallery.format,
     selectionPlanSha256:GEORGIA_GALLERY_V2_SELECTION_SHA256,repairReference:reference},selection);
   }else need(isVerifiedAutoPapaGallery(value.gallery)&&summary.parser===undefined,'gallery_authority');
   prior.set(id,{summary:parser?{...summary,...v2Summary(value.gallery,parser)}:summary,gallery:value.gallery,position:value.position,
    filename:restored.paths[GEORGIA_PHOTO_SOURCE_FILE],wrapped:false,cover:georgiaOriginalListingCover(old),origin:{kind:'accepted_generation',reference},
    ...(parser?{parser,selection}:{})});
  }
 }
 const verifyUnchanged=async()=>{
  for(const name of ['GALLERY_SOURCE.ndjson',RETAINED_GALLERY_FILE].filter(name=>restored.paths[name]))
   need(same(await seal(restored.paths[name]),manifest.files[name==='GALLERY_SOURCE.ndjson'?'gallerySource':'retainedGallerySource']),'file_changed');
  if(field)for(const name of ['PRESENTATION.json','NORMALIZED.json','FIELD_ENRICHMENT.json','details.sqlite']){
   const pin=byName.get(name);need(same(await seal(restored.paths[name]),{name,bytes:pin.bytes,sha256:pin.sha256}),'field_file_changed');
  }
  if(photoLayer)for(const name of [GEORGIA_GALLERY_EVIDENCE_FILE,GEORGIA_PHOTO_SOURCE_FILE,'DISPOSITIONS.ndjson','query.sqlite']){
   const pin=byName.get(name);need(same(await seal(restored.paths[name]),{name,bytes:pin.bytes,sha256:pin.sha256}),'photo_file_changed');
  }
  if(repaired)for(const name of REPAIR_READ_FILES){const pin=byName.get(name),filename=name==='GENERATION.json'?metadata.paths[name]:restored.paths[name];
   need(pin&&same(await seal(filename),{name,bytes:pin.bytes,sha256:pin.sha256}),'repair_file_changed');}
  await guard();need(digest(snapshot)===sourceSnapshotSha256&&digest(suppliedSnapshot)===sourceSnapshotSha256,'snapshot_changed');
 };
 return {reference,generationId,sourceSnapshotSha256,currentRows,prior,guard,verifyUnchanged};
}

// The preparation creates a fresh authority callback for each cycle. Consume
// the verified archive once, only within that same capture and generation.
const scheduledArchives=new WeakMap();
async function acceptedAfterCapture(options){
 const {previous,owner,snapshot,directory,assertAuthority}=options;
 const saved=scheduledArchives.get(assertAuthority);
 scheduledArchives.delete(assertAuthority);
 if(!saved||saved.previous!==previous||saved.owner!==owner||saved.snapshot!==snapshot)
  return openAcceptedGeorgiaGalleryArchive(options);
 const {archive}=saved;
 await archive.guard();
 need(same(archive.reference,model.validateReference(previous.reference))
  &&archive.generationId==='gen_georgia_'+owner.runId+'_'+owner.attempt,'reference');
 await archive.verifyUnchanged();
 need(path.isAbsolute(directory)&&path.normalize(directory)===directory&&await fs.realpath(path.dirname(directory))===path.dirname(directory),'directory');
 await fs.mkdir(directory,{mode:0o700});
 return archive;
}

export function orderGeorgiaGalleryChecks(items,prior){
 const urgent=[],ordinary=[];
 for(const row of items){
  const known=row.sourceId===AUTO&&prior.get(row.id);
  const changed=known&&known.summary.sourceOfferId===row.sourceOfferId
   &&known.summary.sourceUrl===row.operational?.sourceUrl
   &&known.cover!==georgiaOriginalListingCover(row);
  (changed?urgent:ordinary).push(row);
 }
 return [...urgent,...ordinary];
}

// Ownerless callers retain the listing-only scheduling hint.
export async function prioritizeGeorgiaCovers({previous,snapshot,directory,assertAuthority,owner}){
 const reference=model.validateReference(previous.reference);
 const root=parserGenerationRoot('georgia',reference.owner);
 const guard=async()=>need(await assertAuthority()!==false,'authority');
 const storage=createPrivateParserGenerationStorage({market:'georgia',owner:reference.owner,storage:{
  market:'georgia',assertPrivateBucket:async()=>{await guard();return previous.storage.assertPrivateBucket();},
  read:async(key,options)=>{
   need(key===root+'/complete.json'||key.startsWith(root+'/files/NORMALIZED.json/'),'read_scope');
   await guard();return previous.storage.read(key,options);
  }}});
 await guard();
 const restored=await restorePrivateParserGeneration({market:'georgia',storage,owner:reference.owner,
  expectedReceiptSha256:reference.receiptSha256,outputDirectory:directory,names:['NORMALIZED.json']});
 const pin=restored.receipt.files.find(file=>file.name==='NORMALIZED.json');
 need(pin&&restored.receipt.binding.generationManifestSha256===reference.manifestSha256,'manifest_binding');
 const saved=await checkedJson(restored.paths[pin.name],pin);
 need(saved.kind==='georgia-normalized-source-v1'&&saved.market==='georgia'
  &&saved.sourceCollectionSha===reference.sourceReceiptSha256&&saved.snapshot.updatedAt===reference.sourceObservedAt
  &&digest(saved.snapshot)===saved.sourceSnapshotSha256,'normalized_binding');
 const {changed:urgent,fresh,unchanged}=partitionGeorgiaGalleryRefresh(saved.snapshot.items,snapshot.items);
 const ordinary=[...fresh,...unchanged];
 await guard();
 // Listing metadata alone suffices when all changed covers fit in batch one.
 if(owner&&urgent.length>GEORGIA_GALLERY_CONCURRENCY){
  const archive=await openAcceptedGeorgiaGalleryArchive({previous,owner,snapshot,
   directory:path.join(directory,'verified-priority'),assertAuthority});
  await archive.verifyUnchanged();
  scheduledArchives.set(assertAuthority,{archive,previous,owner,snapshot});
  return [...orderGeorgiaGalleryChecks(urgent,archive.prior),...ordinary];
 }
 return [...urgent,...ordinary];
}

// Keep the entire census. Only the order changes, never reuse authority.
function partitionGeorgiaGalleryRefresh(previous,items){
 const prior=new Map(previous.filter(row=>row.sourceId===AUTO).map(row=>[row.id,row]));
 const changed=[],fresh=[],unchanged=[];
 for(const row of items){
  const old=prior.get(row.id);
  if(row.sourceId!==AUTO){unchanged.push(row);continue;}
  if(!old||old.sourceOfferId!==row.sourceOfferId){fresh.push(row);continue;}
  const cover=georgiaOriginalListingCover(row);
  if(!cover||cover!==georgiaOriginalListingCover(old)||row.operational?.sourceUrl!==old.operational?.sourceUrl)
   changed.push(row);
  else unchanged.push(row);
 }
 return {changed,fresh,unchanged};
}

export function orderGeorgiaGalleryRefresh(previous,items){
 const {changed,fresh,unchanged}=partitionGeorgiaGalleryRefresh(previous,items);
 return [...changed,...fresh,...unchanged];
}

/** A current 200 response with incomplete markup, or 404/410, cannot erase an
 * accepted gallery. Stream verified records to the builder, then reject a
 * regression before it writes its output. The accepted catalog stays current;
 * no unavailable response is relabelled as a fresh complete gallery. Complete
 * authoritative galleries still replace older photos without an archive read. */
export async function* checkedGeorgiaRefreshGalleryRecords({previous,owner,snapshot,directory,assertAuthority,gallerySourceFile}={}){
 const incomplete=[];
 for await(const record of verifiedGeorgiaGalleryRecords(gallerySourceFile)){
  if(!record.gallery)incomplete.push(record.offerId);
  yield record;
 }
 if(!incomplete.length||previous===undefined||previous===null)return;
 const archive=await acceptedAfterCapture({previous,owner,snapshot,directory,assertAuthority});
 if(!archive)return;
 for(const id of incomplete)need(!archive.prior.has(id),'unverified_gallery_regression');
 await archive.verifyUnchanged();
}

// Only archived, independently verified gallery records may avoid a new GET.
export async function planGeorgiaGalleryReuse(options){
 const {assertAuthority,previous,owner,snapshot}=options;
 const archive=await openAcceptedGeorgiaGalleryArchive(options);
 await archive.verifyUnchanged();
 const reuseIds=new Set();
 for(const row of snapshot.items){
  const old=archive.prior.get(row.id);
  if(row.sourceId===AUTO&&old?.cover&&old.cover===georgiaOriginalListingCover(row)
   &&old.summary.sourceOfferId===row.sourceOfferId&&old.summary.sourceUrl===row.operational?.sourceUrl)reuseIds.add(row.id);
 }
 const offers=orderGeorgiaGalleryChecks(snapshot.items,archive.prior);
 // Keep a live detail check even on a completely unchanged listing census.
 if(reuseIds.size===offers.filter(row=>row.sourceId===AUTO).length)reuseIds.delete(reuseIds.values().next().value);
 scheduledArchives.set(assertAuthority,{archive,previous,owner,snapshot});
 // REG assigns sessions by position modulo worker count. Pack live requests first.
 return {offers:[...offers.filter(row=>!reuseIds.has(row.id)),...offers.filter(row=>reuseIds.has(row.id))],reuseIds};
}

/** A durably recorded refusal or selective capture authorizes this saved-photo union.
 * Complete current responses retain their own dates; accepted originals keep
 * theirs. All verified galleries are copied
 * into this generation's own immutable archive, so future cleanup is safe. */
export async function retainAcceptedGeorgiaGalleries({previous,refusal,owner,snapshot,directory,assertAuthority}={}){
 need((isVerifiedGeorgiaGalleryAccessRefusal(refusal)||isVerifiedGeorgiaGallerySelection(refusal))&&typeof assertAuthority==='function','refusal_authority');
 const archive=await acceptedAfterCapture({previous,owner,snapshot,directory,assertAuthority});
 if(!archive)return null;
 const {reference,generationId,sourceSnapshotSha256,currentRows,prior,guard,verifyUnchanged}=archive;
 const current=new Map();
 need(same(await seal(refusal.gallerySourceFile.filename),{name:'GALLERY_SOURCE.ndjson',
  bytes:refusal.gallerySourceFile.bytes,sha256:refusal.gallerySourceFile.sha256}),'refusal_file');
 for await(const {row,position} of lines(refusal.gallerySourceFile.filename)){
  rawBody(row);need(!current.has(row.offerId),'duplicate_current');
  const next=currentRows.get(row.offerId),target=next?.sourceId===AUTO?checkedGeorgiaGalleryTarget(next):null;
  need(target&&row.offerId===target.offerId&&row.sourceOfferId===target.sourceOfferId&&row.sourceUrl===target.sourceUrl,'current_identity');
  current.set(row.offerId,{httpStatus:row.httpStatus,challenge:row.errorCode==='gallery_access_challenge',position});
 }
 need(current.size===refusal.attemptedRows,'refusal_count');
 const filename=path.join(directory,RETAINED_GALLERY_FILE),handle=await fs.open(filename,'wx',0o600),records=[],summaries=[];
 let retainedRows=0,currentCaptureRows=0;
 try{
  // A refusal of another detail cannot discard a complete verified current
  // gallery merely because that ID previously had only a listing cover.
  const ids=new Set([...prior.keys(),...[...current].filter(([,row])=>row.httpStatus===200).map(([id])=>id)]);
  let inspected=0;
  for(const id of ids){
   const previousRow=prior.get(id),next=currentRows.get(id);
   if(next?.sourceId!==AUTO||previousRow&&next.sourceOfferId!==previousRow.summary.sourceOfferId)continue;
   // Both inputs are local sealed files. Shared reads and writes remain individually guarded.
   if(inspected++%128===0)await guard();
   let gallery=previousRow?.gallery,origin=previousRow?.origin,mode='retained',row,cover=previousRow?.cover,parser=previousRow?.parser;
   const observed=current.get(id);
   if(observed?.httpStatus===200&&!observed.challenge){
    row=await readPosition(refusal.gallerySourceFile.filename,observed.position);const bytes=rawBody(row);
    need(row.offerId===id&&row.sourceOfferId===next.sourceOfferId&&row.sourceUrl===next.operational.sourceUrl,'current_identity');
    try{gallery=parseAutoPapaSavedGallery({...row,bytes,expectedBytes:bytes.length,expectedSha256:row.body.sha256});}
    catch(error){
     if(previous.excludeUnverifiedGalleries===true&&/^georgia_autopapa_gallery_/.test(error?.message)
       &&!/^georgia_autopapa_gallery_(identity|response_binding|body_pin|input|date)$/.test(error.message))continue;
     throw error;
    }
    if(previous.excludeUnverifiedGalleries===true&&!georgiaOriginalListingCover(next))continue;
    cover=georgiaOriginalListingCover(next);need(cover,'unverified_gallery_regression');
    mode='current_capture';origin={kind:'current_capture',generationId,gallerySourceSha256:refusal.gallerySourceFile.sha256};parser=undefined;
   }else{
    if(previous.excludeUnverifiedGalleries===true&&(!cover||cover!==georgiaOriginalListingCover(next)
      ||next.operational?.sourceUrl!==previousRow?.summary.sourceUrl||observed&&!observed.challenge&&![401,403,429].includes(observed.httpStatus)))continue;
    // A changed listing identity or cover cannot authorize copying old photos,
    // but dropping them is not a safe fallback either. Keep the accepted
    // catalog until a complete current gallery verifies the changed listing.
    need(previousRow&&(!observed||[401,403,404,410].includes(observed.httpStatus)||refusal.filterUnverified===true&&(observed.challenge||observed.httpStatus===429))
     &&next.operational?.sourceUrl===previousRow.summary.sourceUrl,'unverified_gallery_regression_source');
    need(cover,'unverified_gallery_regression_old_cover');
    const nextCover=georgiaOriginalListingCover(next);
    need(nextCover,'unverified_gallery_regression_new_cover');
    // The batch can stop on another listing. Distinguish an unvisited
    // detail from a confirmed refusal or disappearance of this exact ID.
    need(nextCover===cover,!observed?'unverified_gallery_regression_changed_cover_unattempted':
     observed.httpStatus===401?'unverified_gallery_regression_changed_cover_401':
     observed.httpStatus===403?'unverified_gallery_regression_changed_cover_403':
     observed.httpStatus===404?'unverified_gallery_regression_changed_cover_404':'unverified_gallery_regression_changed_cover_410');
    const saved=await readPosition(previousRow.filename,previousRow.position);row=previousRow.wrapped?saved.observation:saved;
    gallery=parsed(row,previousRow.summary,previousRow.selection);
   }
   const summary=summaryFor(row,gallery,mode,cover,origin,parser);
   await handle.writeFile(JSON.stringify(parser?{version:2,kind:'georgia-retained-gallery-record-v2',mode,listingCoverUrl:cover,origin,parser,observation:row}:
    {version:1,kind:'georgia-retained-gallery-record-v1',mode,listingCoverUrl:cover,origin,observation:row})+'\n');
   records.push({gallery,...summary});summaries.push(summary);
   if(mode==='retained')retainedRows++;else currentCaptureRows++;
  }
  await handle.sync();
 }finally{await handle.close();}
 if(!records.length){await fs.unlink(filename);await guard();return null;}
 await verifyUnchanged();
 need(same(await seal(refusal.gallerySourceFile.filename),{name:'GALLERY_SOURCE.ndjson',
  bytes:refusal.gallerySourceFile.bytes,sha256:refusal.gallerySourceFile.sha256}),'refusal_file');
 await fs.chmod(filename,0o400);const file=await seal(filename);
 const evidence={version:1,kind:'georgia-accepted-gallery-retention-v1',previous:reference,sourceSnapshotSha256,file,retainedRows,currentCaptureRows,
  images:summaries.reduce((sum,row)=>sum+row.imageCount,0),sourceRequests:0,historicalFxRequests:0,records:summaries};
 const result=freeze({generationId,sourceSnapshotSha256,filename,file,records,evidence});
 await verifyUnchanged();
 verified.set(result,{refusal,generationId,sourceSnapshotSha256});return result;
}

export async function checkedGeorgiaRetainedGalleries(proof,{refusal,generationId,sourceSnapshotSha256}){
 const authority=verified.get(proof);
 need(authority&&authority.refusal===refusal&&authority.generationId===generationId
  &&SHA.test(sourceSnapshotSha256??'')&&authority.sourceSnapshotSha256===sourceSnapshotSha256
  &&(isVerifiedGeorgiaGalleryAccessRefusal(refusal)||isVerifiedGeorgiaGallerySelection(refusal))&&proof.records.length>0,'proof_authority');
 need(same(await seal(proof.filename),proof.file),'file_changed');
 let selection;
 for(const row of proof.records){
  if(row.parser!==undefined){selection??=await repairSelection();checkedParser(row.parser,selection);checkedV2Origin(row.parser,row.origin);
   need(isVerifiedAutoPapaGalleryV2(row.gallery)&&!isVerifiedAutoPapaGallery(row.gallery)&&row.mode==='retained'
    &&row.gallery.format===row.parser.format&&mediaFields.every(key=>same(row[key],row.gallery[key])),'v2_authority');}
  else need(isVerifiedAutoPapaGallery(row.gallery),'gallery_authority');
  need(row.gallery.gallerySha256===row.gallerySha256&&row.gallery.images.length===row.imageCount,'gallery_authority');
 }
 return proof;
}

import fs from 'node:fs/promises';
import {constants,createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {parserGenerationRoot} from './parser-market-private-storage.mjs';
import {checkedGeorgiaGalleryTarget,exactGeorgiaGalleryQueueResponse,isGeorgiaGalleryAccessChallenge} from './georgia-presentation-capture.mjs';
import {parseAutoPapaSavedGallery,isVerifiedAutoPapaGallery} from './georgia-autopapa-gallery.mjs';
import {checkedGeorgiaGalleryCaptureOrigin,GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY,
  GEORGIA_GALLERY_CAPTURE_MAX_ORIGINS} from './georgia-gallery-capture-origin.mjs';

import {verifyGeorgiaGalleryInheritance} from './georgia-gallery-derivative.mjs';
import {parseAutoPapaSavedGalleryV2,isVerifiedAutoPapaGalleryV2} from './georgia-autopapa-gallery-v2-controls.mjs';

// This separate two-layer repair leaves the historical FIELD-to-photo V1 module
// untouched. The frozen V1 row/capture checks below are repeated for a logical
// reverse bridge; no reconstructed SQLite file hash is asserted.
export const GEORGIA_GALLERY_EVIDENCE_FILE='GALLERY_ENRICHMENT.json';
export const GEORGIA_PHOTO_SOURCE_FILE='PHOTO_GALLERY_SOURCE.ndjson';
export const GEORGIA_GALLERY_REPAIR_PRIVATE_FILES=Object.freeze(['GENERATION.json','details.sqlite','query.sqlite','FILTER_SEMANTICS.json','FX_RECEIPT.json',
  'RECONCILIATION.json','DISPOSITIONS.ndjson','SOURCE.json','NORMALIZED.json','RUNTIME_CONTEXT.json','PRICING_CONTEXT.tar.gz',
  'PRESENTATION.json','GALLERY_SOURCE.ndjson','FIELD_ENRICHMENT.json',GEORGIA_GALLERY_EVIDENCE_FILE,GEORGIA_PHOTO_SOURCE_FILE]);
const AUTO='autopapa_georgia_open',SHA=/^[a-f0-9]{64}$/,GEN=/^gen_georgia_[1-9]\d*_[1-9]\d*$/;
const model=parserMarketStateModel('georgia'),proofs=new WeakMap();
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
// Accepted/prepared state serializes reference keys canonically. Their identity
// is structural; receipt, journal, manifest and offer hashes still pin raw JSON.
const sameIdentity=(a,b)=>object(a)&&object(b)&&model.digest(a)===model.digest(b);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_repair_'+code);};
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const exact=(value,fields)=>object(value)&&same(Object.keys(value).sort(),[...fields].sort());
const statSame=(a,b)=>['dev','ino','size','mtimeMs','ctimeMs'].every(key=>a[key]===b[key]);
const retainedReferenceFields=['sourceObservedAt','pricingAsOf','runtimeSha','sourceRoot','sourceReceiptSha256'];
const imageFields=['images','cardImageUrl'];
const names={manifest:'GENERATION.json',details:'details.sqlite',query:'query.sqlite',dispositions:'DISPOSITIONS.ndjson',
  reconciliation:'RECONCILIATION.json',galleryEnrichment:GEORGIA_GALLERY_EVIDENCE_FILE,photoGallerySource:GEORGIA_PHOTO_SOURCE_FILE};
const replaced=new Set(['GENERATION.json','details.sqlite','query.sqlite','DISPOSITIONS.ndjson','RECONCILIATION.json',GEORGIA_GALLERY_EVIDENCE_FILE]);
const protectedQuery=['cards','facet_labels','model_terms','city_prices','sqlite_stat1'];
const protectedDetails=['calculations','city_ledgers'];
const quote=name=>'"'+name.replaceAll('"','""')+'"';

async function seal(filename){
  const before=await fs.lstat(filename);need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1,'file_type');
  const sum=createHash('sha256');let bytes=0;for await(const chunk of createReadStream(filename)){sum.update(chunk);bytes+=chunk.length;}
  need(bytes===before.size&&statSame(before,await fs.lstat(filename)),'file_changed');
  return {name:path.basename(filename),bytes,sha256:sum.digest('hex')};
}
async function checked(filename,pin,{renamed=false}={}){
  need(object(pin)&&natural(pin.bytes)&&SHA.test(pin.sha256??'')&&typeof pin.name==='string'&&path.basename(pin.name)===pin.name,'file_pin');
  const actual=await seal(filename);need((renamed||actual.name===pin.name)&&actual.bytes===pin.bytes&&actual.sha256===pin.sha256,'file_checksum');return actual;
}
async function writeJson(filename,value){await fs.writeFile(filename,JSON.stringify(value),{flag:'wx',mode:0o600});return seal(filename);}
const readJson=async filename=>JSON.parse(await fs.readFile(filename,'utf8'));
async function* rawLines(filename){
  // Never retain a market's HTML/base64 journal in memory. This bound is on a
  // single existing bounded HTTP response, not on rows or the market census.
  let pending=Buffer.alloc(0),offset=0;
  for await(const chunk of createReadStream(filename)){
    pending=Buffer.concat([pending,chunk]);let end;
    while((end=pending.indexOf(10))!==-1){
      need(end>0&&end<=32*1024**2&&pending[end-1]!==13,'journal_line');
      const bytes=pending.subarray(0,end),line=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
      yield {line,position:{offset,bytes:end}};offset+=end+1;pending=pending.subarray(end+1);
    }
    need(pending.length<=32*1024**2,'journal_line');
  }
  need(pending.length===0,'journal_terminator');
}
function imageState(row){return Object.fromEntries(imageFields.map(key=>[key,Object.hasOwn(row,key)?{present:true,value:structuredClone(row[key])}:{present:false}]));}
function nonImage(row){const value=structuredClone(row);for(const key of imageFields)delete value[key];return value;}
function restoreImages(row,state){
  need(exact(state,imageFields),'image_state');const value=structuredClone(row);
  for(const key of imageFields){const entry=state[key];
    need(entry?.present===true?exact(entry,['present','value']):exact(entry,['present'])&&entry.present===false,'image_state');
    if(entry.present)value[key]=structuredClone(entry.value);else delete value[key];
  }
  return value;
}
function canonical(raw){const value=JSON.parse(raw);need(object(value)&&JSON.stringify(value)===raw,'noncanonical_offer');return value;}
function bridgePart(before,after){return {previousSha256:hash(before),currentSha256:hash(after),
  nonImageSha256:digest(nonImage(JSON.parse(before))),beforeImages:imageState(JSON.parse(before))};}
function oldOffer(raw,part){
  const value=canonical(raw);if(!part)return value;
  need(exact(part,['previousSha256','currentSha256','nonImageSha256','beforeImages'])&&[part.previousSha256,part.currentSha256,part.nonImageSha256].every(value=>SHA.test(value??''))
    &&hash(raw)===part.currentSha256&&digest(nonImage(value))===part.nonImageSha256,'bridge_current');
  const prior=restoreImages(value,part.beforeImages);
  need(digest(prior)===part.previousSha256&&digest(nonImage(prior))===part.nonImageSha256,'bridge_parent');return prior;
}
function queryKeys(db,row){return {make:row.make_key,color:row.color_key,fuel:row.fuel_key,bodyType:row.body_key,
  transmission:row.transmission_key,drive:row.drive_key,auctionGrade:row.grade_key,filterPowerHp:row.filter_power_hp,
  modelTerms:db.prepare('SELECT term FROM model_terms WHERE id=? ORDER BY rowid').all(row.id).map(value=>value.term)};}
function tableHash(db,name){
  const sum=createHash('sha256').update('georgia-photo-protected-table-v1\n'+name+'\n');let rows=0;
  const columns=db.prepare('PRAGMA table_info('+quote(name)+')').all().map(row=>row.name);need(columns.length>0,'table_schema');
  for(const row of db.prepare('SELECT * FROM '+quote(name)+' ORDER BY '+columns.map(quote).join(',')).iterate()){
    sum.update(JSON.stringify(row)+'\n');rows++;
  }
  return {rows,sha256:sum.digest('hex')};
}
function tableSet(db){return db.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all().map(row=>row.name);}
function protectedHashes(db,kind){
  const expected=kind==='query'?['metadata','card_payloads',...protectedQuery]:['offers',...protectedDetails];
  const actual=tableSet(db);need(actual.every(name=>expected.includes(name))&&expected.filter(name=>name!=='sqlite_stat1').every(name=>actual.includes(name)),'table_set');
  return Object.fromEntries((kind==='query'?protectedQuery:protectedDetails).filter(name=>actual.includes(name)).map(name=>[name,tableHash(db,name)]));
}
function journalObservation(line,target,outcomePolicy){
  const row=JSON.parse(line),extra=Object.hasOwn(row??{},'attempts')?['attempts']:[];
  const transport=row?.errorCode==='gallery_transport_failed',challenge=row?.errorCode==='gallery_access_challenge',
    typed=Object.hasOwn(row??{},'transportErrorCode')?['transportErrorCode']:[],
    base=['version','sourceOfferId','offerId','sourceUrl','observedAt',...extra];
  need(exact(row,transport?[...base,'errorCode',...typed]:[...base,'responseUrl','httpStatus','contentType','body',...(challenge?['errorCode']:[])])
    &&row.version===1&&target&&row.offerId===target.offerId&&row.sourceOfferId===target.sourceOfferId&&row.sourceUrl===target.sourceUrl
    &&iso(row.observedAt)&&(!typed.length||transport&&outcomePolicy===GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY
      &&['georgia_gallery_capture_host_request_failed','unrecoverable_transport'].includes(row.transportErrorCode)),'journal_record');
  let bytes=null;
  if(!transport){
    need(row.responseUrl===row.sourceUrl&&Number.isInteger(row.httpStatus)&&row.httpStatus>=100&&row.httpStatus<=599
      &&(!challenge||row.httpStatus===200)&&typeof row.contentType==='string'&&exact(row.body,['bytes','sha256','base64'])
      &&natural(row.body.bytes)&&row.body.bytes<=4*1024**2&&SHA.test(row.body.sha256??'')&&typeof row.body.base64==='string','journal_record');
    bytes=Buffer.from(row.body.base64,'base64');
    need(bytes.toString('base64')===row.body.base64&&bytes.length===row.body.bytes&&hash(bytes)===row.body.sha256,'journal_body');
  }
  if(extra.length){
    need(Array.isArray(row.attempts)&&row.attempts.length>0&&row.attempts.length<=4,'queue_attempts');let previous='';
    for(const attempt of row.attempts){
      need(exact(attempt,['observedAt','responseUrl','httpStatus','contentType','body'])&&iso(attempt.observedAt)
        &&attempt.observedAt>=previous&&attempt.observedAt<=row.observedAt&&attempt.responseUrl===row.sourceUrl
        &&exactGeorgiaGalleryQueueResponse(attempt)&&exact(attempt.body,['bytes','sha256','base64'])
        &&typeof attempt.body.base64==='string','queue_attempts');
      const raw=Buffer.from(attempt.body.base64,'base64');
      need(raw.toString('base64')===attempt.body.base64&&raw.length===attempt.body.bytes&&hash(raw)===attempt.body.sha256,'queue_body');
      previous=attempt.observedAt;
    }
  }
  const accessChallenge=challenge||row.httpStatus===200&&isGeorgiaGalleryAccessChallenge(bytes);
  let gallery=null;
  if(row.httpStatus===200&&!accessChallenge){try{gallery=parseAutoPapaSavedGallery({...row,bytes,expectedBytes:row.body.bytes,expectedSha256:row.body.sha256});}catch(error){
    need(/^georgia_autopapa_gallery_/.test(error?.message??''),'gallery_parser_failure');
  }}
  if(gallery)need(isVerifiedAutoPapaGallery(gallery),'gallery_authority');
  const summary={offerId:row.offerId,sourceOfferId:row.sourceOfferId,sourceUrl:row.sourceUrl,observedAt:row.observedAt,
    httpStatus:row.httpStatus??null,body:row.body?{bytes:row.body.bytes,sha256:row.body.sha256}:null,errorCode:row.errorCode??null,
    transportErrorCode:row.transportErrorCode??null,accessChallenge,
    journalLineSha256:hash(line),attemptCount:1+(row.attempts?.length??0),
    galleryComplete:Boolean(gallery),gallerySha256:gallery?.gallerySha256??null,imageCount:gallery?.images.length??null};
  return {row,gallery,summary};
}
function coverageOf(eligible,records,changedRows,captureComplete){
  const completeRows=records.filter(row=>row.galleryComplete).length,
    unavailableRows=records.filter(row=>[404,410].includes(row.httpStatus)).length,
    transportFailureRows=records.filter(row=>row.errorCode==='gallery_transport_failed').length,
    challengeRows=records.filter(row=>row.accessChallenge).length,
    httpFailureRows=records.filter(row=>row.httpStatus!==null&&![200,404,410].includes(row.httpStatus)).length;
  const fullCensus=captureComplete===true&&records.length===eligible;
  return {eligibleRows:eligible,attemptedRows:records.length,completeRows,unavailableRows,transportFailureRows,challengeRows,httpFailureRows,
    parseFailureRows:records.length-completeRows-unavailableRows-transportFailureRows-challengeRows-httpFailureRows,unattemptedRows:eligible-records.length,
    changedRows,retainedRows:eligible-completeRows,images:records.reduce((sum,row)=>sum+(row.imageCount??0),0),
    fullCensus,galleryCoverageComplete:fullCensus&&completeRows===eligible};
}
function samplesOf(records){
  let maximumImages=0,offerId=null;
  for(const row of records)if(row.galleryComplete&&(row.imageCount>maximumImages||row.imageCount===maximumImages&&row.offerId<offerId)){
    maximumImages=row.imageCount;offerId=row.offerId;
  }
  return {maximumImages,offerId};
}
function capturePrefixTracker(receipt,eligible){
  const wanted=new Set(),seen=new Set(),sum=createHash('sha256'),checks=[];let current=receipt?.originCapture,maximum=0,records=0,bytes=0,depth=0;
  while(current!==undefined){
    need(object(current)&&natural(current.prefixRecords)&&current.prefixRecords>0&&current.prefixRecords<eligible
      &&!seen.has(current)&&++depth<=GEORGIA_GALLERY_CAPTURE_MAX_ORIGINS,'capture_prefix');
    wanted.add(current.prefixRecords);seen.add(current);maximum=Math.max(maximum,current.prefixRecords);current=current.receipt?.originCapture;
  }
  return {append(line){
    if(++records>maximum)return;
    const raw=Buffer.from(line+'\n');sum.update(raw);bytes+=raw.length;
    if(wanted.has(records))checks.push({records,bytes,sha256:sum.copy().digest('hex')});
  },checks};
}
function checkedCapture(receipt,sha256,reference,sourcePin,targets,sourceRows,records,rawPrefixes){
  const eligible=targets.size;
  need(object(receipt)&&Buffer.byteLength(JSON.stringify(receipt))<=8*1024**2
    &&SHA.test(sha256??'')&&digest(receipt)===sha256&&receipt.version===1
    &&receipt.kind==='georgia-private-gallery-capture-v1'&&receipt.market==='georgia'
    &&receipt.scope==='saved_autopapa_full_census_photos_only'&&receipt.sourceTransport==='pinned_reg_host'
    &&sameIdentity(receipt.parent,reference)&&receipt.owner&&receipt.owner.runId!==reference.owner.runId
    &&/^[1-9]\d*$/.test(receipt.owner.runId??'')&&receipt.owner.attempt==='1'&&/^[a-f0-9]{40}$/.test(receipt.owner.revision??'')
    &&receipt.published===false&&receipt.publicationAuthority===false&&natural(receipt.sourceRequests)
    &&receipt.hostSourceRequests===receipt.sourceRequests&&natural(receipt.hostSessions)&&receipt.hostSessions>0
    &&['historicalFxRequests','officialFxRequests','liveCatalogWrites','pricingCalculations','generationWrites',
      'marketStateWrites','hostCatalogRequests','otherMarketWrites','encyclopediaWrites','deletions'].every(key=>receipt[key]===0)
    &&Array.isArray(receipt.files)&&receipt.files.length===1&&receipt.files[0].name==='GALLERY_SOURCE.ndjson'
    &&receipt.files[0].bytes===sourcePin.bytes&&receipt.files[0].sha256===sourcePin.sha256
    &&receipt.census===eligible&&receipt.parentRows===sourceRows&&receipt.nonTargetRows===sourceRows-eligible
    &&receipt.coverage?.attemptedRows===records.length&&receipt.coverage.unattemptedRows===eligible-records.length,'capture_binding');
  const priorities=receipt.priorityOfferIds;
  need(Array.isArray(priorities)&&new Set(priorities).size===priorities.length&&priorities.every(id=>targets.has(id)),'capture_targets');
  const ids=new Set(priorities),ordered=[...priorities.map(id=>targets.get(id)),...[...targets.values()].filter(row=>!ids.has(row.offerId))];
  need(receipt.targetBindingsSha256===digest(ordered),'capture_targets');
  const continued=Object.hasOwn(receipt,'originCapture'),totalRequests=records.reduce((sum,row)=>sum+row.attemptCount,0);
  let inheritedRecords=0;
  if(continued){
    const origin=checkedGeorgiaGalleryCaptureOrigin(receipt.originCapture,{parent:reference,targets:ordered,sourceRows});
    inheritedRecords=origin.prefixRecords;
    need(receipt.outcomePolicy===GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY
      &&!origin.ownerRoots.includes(parserGenerationRoot('georgia',receipt.owner))
      &&receipt.currentSourceRequests===receipt.sourceRequests
      &&receipt.inheritedSourceRequests===origin.inheritedSourceRequests
      &&receipt.totalSourceRequests===totalRequests&&receipt.sourceRequests+receipt.inheritedSourceRequests===totalRequests
      &&receipt.remainingTargetBindingsSha256===origin.remainingTargetBindingsSha256
      &&records.length>=origin.prefixRecords&&records.every((row,index)=>row.offerId===ordered[index]?.offerId)
      &&records.slice(0,origin.prefixRecords).every(row=>![401,403,429].includes(row.httpStatus)&&!row.accessChallenge)
      &&Array.isArray(rawPrefixes)&&rawPrefixes.length===origin.prefixChecks.length,'capture_prefix');
    let requests=0,index=0;
    for(const [offset,row]of records.entries()){
      requests+=row.attemptCount;
      if(offset+1===origin.prefixChecks[index]?.records){
        const expected=origin.prefixChecks[index],actual=rawPrefixes[index++];
        need(actual.records===expected.records&&actual.bytes===expected.bytes&&actual.sha256===expected.sha256
          &&requests===expected.sourceRequests,'capture_prefix');
      }
    }
    need(index===origin.prefixChecks.length,'capture_prefix');
  }else need(receipt.sourceRequests===totalRequests
    &&['outcomePolicy','currentSourceRequests','inheritedSourceRequests','totalSourceRequests','remainingTargetBindingsSha256']
      .every(key=>!Object.hasOwn(receipt,key)),'capture_requests');
  const complete=records.filter(row=>row.galleryComplete).length;
  need(typeof receipt.completed==='boolean'&&receipt.captureComplete===receipt.completed
    &&receipt.fullCensus===receipt.completed&&typeof receipt.transportCloseVerified==='boolean'
    &&(!receipt.completed||receipt.transportCloseVerified)
    &&(receipt.transportCloseVerified?!Object.hasOwn(receipt,'transportCloseErrorCode'):
      /^georgia_gallery_capture_(?:ssh|host)_[a-z_]+$/.test(receipt.transportCloseErrorCode??''))
    &&(!receipt.completed||records.length===eligible&&records.every((row,index)=>continued?
      row.errorCode==='gallery_transport_failed'?index<inheritedRecords||row.transportErrorCode==='georgia_gallery_capture_host_request_failed':
        row.errorCode===null&&!row.accessChallenge&&![401,403,429].includes(row.httpStatus):[200,404,410].includes(row.httpStatus)&&row.errorCode===null&&!row.accessChallenge))
    &&receipt.galleryCoverageComplete===(receipt.completed&&complete===eligible)
    &&(receipt.coverage.verifiedGalleryRows===null||receipt.coverage.verifiedGalleryRows===complete),'capture_coverage');
  return structuredClone(receipt);
}
function invariantValues(parent,protectedTables){return {sourceObservedAt:parent.sourceObservedAt,pricingAsOf:parent.pricingAsOf,
  pricingRuntimeSha:parent.pricingRuntimeSha,sourceRows:parent.sourceRows,admittedRows:parent.rows,
  frozenPricesSha256:parent.queryIndex.frozenPricesSha256,sourceFilesPreserved:true,pricingInputsPreserved:true,
  fieldEvidenceBytesPreserved:true,presentationEvidenceBytesPreserved:true,allNonImageOfferFieldsPreserved:true,
  calculationsPreserved:true,cityLedgersPreserved:true,queryFilterRowsPreserved:true,canonicalOrderPreserved:true,
  protectedTables};}

const repairKind='georgia-saved-gallery-repair-v2',evidenceKind='georgia-saved-gallery-repair-evidence-v2';
const policy='repair_selected_verified_v2_preserve_all_other_fields_v1';
const formats=['photo-video-tail-v1','counterless-single-photo-v1'];
const flags=['allNonImageFieldsPreserved','pricingInputsPreserved','sourceAndPricingDatesPreserved'];
const metadataKeys=['version','kind','parent','fieldParent','evidence','photoSource','coverage','fieldGenerationId','fieldEvidence',
  'inheritedFieldSha256','inheritedPresentationSha256','parentGalleryEvidenceSha256','selectionPlanSha256',...flags];
const evidenceKeys=['version','kind','market','generationId','parent','parentManifest','parentReceipt','parentGalleryEvidence','parentGalleryEvidenceSha256',
  'selectionPlan','selectionPlanSha256','policy','photoSource','coverage','repairCoverage','gallerySamples','records','bridges','invariants',
  'sourceRequests','officialFxRequests','historicalFxRequests','pricingCalculations','published','publicationAuthority'];
const candidateKeys=['offerId','sourceOfferId','observedAt','body','journalLineSha256','format','photoCount','mediaCount','videoCount','declaredMediaCount','gallerySha256'];
const unknownKeys=['offerId','sourceOfferId','observedAt','body','journalLineSha256','httpStatus','v1ParserErrorCode'];
const zeroCounters=['sourceRequests','officialFxRequests','historicalFxRequests','pricingCalculations'];
const freeze=value=>{if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};

/** Structural verification is deliberately separate from the native entry's
 * fixed accepted-parent and selection SHA constants. This pure module has no
 * accepted-state, publication or remote-storage capability. */
export function checkedGeorgiaGalleryRepairSelection(value,{expectedParentReference,selectionPlanSha256}={}){
  const reference=model.validateReference(expectedParentReference);
  need(SHA.test(selectionPlanSha256??'')&&model.digest(value)===selectionPlanSha256
    &&exact(value,['version','kind','market','generation','files','basis','replay','candidates','untouchedUnknowns','constraints'])
    &&value.version===1&&value.kind==='georgia-gallery-v2-replay-plan-v1'&&value.market==='georgia'
    &&sameIdentity(value.generation,reference),'selection_pin');
  need(exact(value.files,['galleryEvidence','photoSource'])&&exact(value.basis,['runId','reportSha256','sourceSha','approvedSourceSha'])
    &&/^[1-9]\d*$/.test(value.basis.runId??'')&&SHA.test(value.basis.reportSha256??'')
    &&['sourceSha','approvedSourceSha'].every(key=>/^[a-f0-9]{40}$/.test(value.basis[key]??'')),'selection_basis');
  for(const [key,name]of [['galleryEvidence',GEORGIA_GALLERY_EVIDENCE_FILE],['photoSource',GEORGIA_PHOTO_SOURCE_FILE]]){
    const pin=value.files[key];need(exact(pin,['name','bytes','sha256'])&&pin.name===name&&natural(pin.bytes)&&pin.bytes>0&&SHA.test(pin.sha256??''),'selection_files');
  }
  const counts=['legacyRows','legacyCompleteRows','legacyRejectedRows','candidateRows','untouchedUnknownRows'];
  need(exact(value.replay,counts)&&counts.every(key=>natural(value.replay[key]))
    &&value.replay.legacyRows===value.replay.legacyCompleteRows+value.replay.legacyRejectedRows
    &&value.replay.legacyRejectedRows===value.replay.candidateRows+value.replay.untouchedUnknownRows
    &&value.replay.candidateRows>0&&Array.isArray(value.candidates)&&Array.isArray(value.untouchedUnknowns)
    &&value.candidates.length===value.replay.candidateRows&&value.untouchedUnknowns.length===value.replay.untouchedUnknownRows,'selection_census');
  const seen=new Set();
  for(const [rows,keys]of [[value.candidates,candidateKeys],[value.untouchedUnknowns,unknownKeys]]){
    let prior='';for(const row of rows){
      need(exact(row,keys)&&typeof row.offerId==='string'&&row.offerId>prior&&!seen.has(row.offerId)
        &&/^[1-9]\d{4,31}$/.test(row.sourceOfferId??'')&&row.offerId===hash(AUTO+':'+row.sourceOfferId).slice(0,24)
        &&iso(row.observedAt)&&SHA.test(row.journalLineSha256??'')
        &&exact(row.body,['bytes','sha256'])&&natural(row.body.bytes)&&row.body.bytes<=4*1024**2&&SHA.test(row.body.sha256??''),'selection_record');
      prior=row.offerId;seen.add(row.offerId);
      if(keys===candidateKeys)need(formats.includes(row.format)&&natural(row.photoCount)&&row.photoCount>0
        &&natural(row.mediaCount)&&natural(row.videoCount)&&row.mediaCount===row.photoCount+row.videoCount&&SHA.test(row.gallerySha256??'')
        &&(row.format==='photo-video-tail-v1'?row.videoCount===1&&row.declaredMediaCount===row.mediaCount:
          row.videoCount===0&&row.photoCount===1&&row.declaredMediaCount===null),'selection_format');
      else need(Number.isInteger(row.httpStatus)&&row.httpStatus>=100&&row.httpStatus<=599
        &&(row.v1ParserErrorCode===null||/^georgia_autopapa_gallery_[a-z_]+$/.test(row.v1ParserErrorCode??'')),'selection_unknown');
    }
  }
  const counters=['sourceRequests','officialFxRequests','pricingCalculations','hostRequests','stateReads','remoteWrites'];
  need(exact(value.constraints,[...counters,'publicationAuthority'])&&counters.every(key=>value.constraints[key]===0)
    &&value.constraints.publicationAuthority===false,'selection_constraints');
  return freeze(structuredClone(value));
}

function selectionAgainstParent(plan,parent,evidence){
  need(same(plan.files.galleryEvidence,parent.files.galleryEnrichment)&&same(plan.files.photoSource,parent.files.photoGallerySource)
    &&evidence.coverage.fullCensus===true&&evidence.coverage.attemptedRows===evidence.coverage.eligibleRows
    &&plan.replay.legacyRows===evidence.records.length&&plan.replay.legacyRows===evidence.coverage.eligibleRows
    &&plan.replay.legacyCompleteRows===evidence.coverage.completeRows
    &&plan.replay.legacyRejectedRows===evidence.records.filter(row=>!row.galleryComplete).length,'selection_parent');
  const records=new Map(evidence.records.map(row=>[row.offerId,row]));need(records.size===evidence.records.length,'selection_parent');
  for(const row of [...plan.candidates,...plan.untouchedUnknowns]){
    const old=records.get(row.offerId);need(old&&!old.galleryComplete&&old.sourceOfferId===row.sourceOfferId&&old.observedAt===row.observedAt
      &&same(old.body,row.body)&&old.journalLineSha256===row.journalLineSha256,'selection_observation');
    if(Object.hasOwn(row,'httpStatus'))need(row.httpStatus===old.httpStatus,'selection_observation');
  }
  return records;
}
function parseSelected(line,selected,target,oldSummary){
  need(hash(line)===selected.journalLineSha256&&oldSummary?.galleryComplete===false,'selected_line');
  const row=JSON.parse(line),body=row.body;
  need(target&&row.offerId===selected.offerId&&row.sourceOfferId===selected.sourceOfferId&&row.observedAt===selected.observedAt
    &&row.offerId===target.offerId&&row.sourceOfferId===target.sourceOfferId&&row.sourceUrl===target.sourceUrl
    &&row.responseUrl===row.sourceUrl&&row.httpStatus===200&&!Object.hasOwn(row,'errorCode')
    &&exact(body,['bytes','sha256','base64'])&&same({bytes:body.bytes,sha256:body.sha256},selected.body),'selected_binding');
  const bytes=Buffer.from(body.base64,'base64');
  need(bytes.toString('base64')===body.base64&&bytes.length===body.bytes&&hash(bytes)===body.sha256
    &&!isGeorgiaGalleryAccessChallenge(bytes),'selected_body');
  const gallery=parseAutoPapaSavedGalleryV2({...row,bytes,expectedBytes:body.bytes,expectedSha256:body.sha256});
  need(isVerifiedAutoPapaGalleryV2(gallery)&&gallery.version===2&&gallery.kind==='autopapa-saved-gallery-v2'
    &&gallery.galleryComplete===true&&gallery.sourceId===AUTO&&gallery.offerId===row.offerId&&gallery.sourceOfferId===row.sourceOfferId
    &&gallery.sourceUrl===row.sourceUrl&&gallery.observedAt===row.observedAt&&same(gallery.body,selected.body)
    &&['format','photoCount','mediaCount','videoCount','declaredMediaCount','gallerySha256'].every(key=>gallery[key]===selected[key]),'selected_authority');
  const summary={...structuredClone(oldSummary),galleryComplete:true,gallerySha256:gallery.gallerySha256,imageCount:gallery.images.length,
    parser:{version:2,kind:gallery.kind,format:gallery.format},photoCount:gallery.photoCount,mediaCount:gallery.mediaCount,
    videoCount:gallery.videoCount,declaredMediaCount:gallery.declaredMediaCount,countKind:gallery.countKind,videoBinding:gallery.videoBinding};
  return {gallery,summary};
}
async function readPosition(filename,position){
  need(position&&natural(position.offset)&&natural(position.bytes)&&position.bytes>0&&position.bytes<=32*1024**2,'source_position');
  const handle=await fs.open(filename,'r');
  try{const bytes=Buffer.alloc(position.bytes);let read=0;
    while(read<bytes.length){const next=await handle.read(bytes,read,bytes.length-read,position.offset+read);need(next.bytesRead>0,'source_position');read+=next.bytesRead;}
    return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  }finally{await handle.close();}
}
function checkedBridges(rows){
  need(Array.isArray(rows),'bridges');const result=new Map();let prior='';
  for(const row of rows){need(exact(row,['id','full','projection'])&&typeof row.id==='string'&&row.id>prior&&!result.has(row.id),'bridge_identity');
    prior=row.id;result.set(row.id,row);}
  return result;
}
function previousRow(row,bridges){const bridge=bridges.get(row.id);return {full:oldOffer(row.full_json,bridge?.full),projection:oldOffer(row.projection_json,bridge?.projection)};}
function applied(row,gallery){return same(row.full.images,gallery.images)&&same(row.projection.images,gallery.images)
  &&row.full.cardImageUrl===gallery.images[0].url&&row.projection.cardImageUrl===gallery.images[0].url;}
function checkTransition(parent,manifest,{repair=false}={}){
  const allowed=new Set(['generationId','files','queryIndex','reconciliation','galleryEnrichment']);
  for(const key of new Set([...Object.keys(parent),...Object.keys(manifest)]))if(!allowed.has(key))need(same(parent[key],manifest[key]),'inherited_manifest_change');
  need(same(manifest.reconciliation,{...parent.reconciliation,generationId:manifest.generationId})
    &&same({...manifest.queryIndex,binding:parent.queryIndex.binding,orderedRowsSha256:parent.queryIndex.orderedRowsSha256,file:parent.files.query},parent.queryIndex)
    &&same(manifest.queryIndex.binding,{...parent.queryIndex.binding,generationId:manifest.generationId})
    &&same(manifest.queryIndex.file,manifest.files.query),'inherited_query_binding');
  const changed=new Set(['details','query','dispositions','reconciliation',...(repair?['galleryEnrichment']:[])]);
  for(const [key,pin]of Object.entries(parent.files))if(!changed.has(key))need(same(pin,manifest.files[key]),'inherited_file_change');
  need(same(Object.keys(manifest.files).sort(),[...Object.keys(parent.files),...(repair?[]:['galleryEnrichment','photoGallerySource'])].sort()),'inherited_file_set');
}
function inheritedV1Envelope(parent,reference,evidence){
  const value=parent.galleryEnrichment,field=evidence.parentManifest,fieldReference=model.validateReference(value?.parent);
  need(exact(value,['version','kind','parent','evidence','photoSource','coverage','fieldGenerationId','fieldEvidence',
    'inheritedFieldSha256','inheritedPresentationSha256',...flags])&&value.version===1&&value.kind==='georgia-saved-gallery-derivative-v1'
    &&value.fieldGenerationId===fieldReference.generationId&&fieldReference.generationId!==reference.generationId
    &&retainedReferenceFields.every(key=>fieldReference[key]===reference[key])&&flags.every(key=>value[key]===true)
    &&same(value.evidence,parent.files.galleryEnrichment)&&same(value.photoSource,parent.files.photoGallerySource),'v1_parent');
  need(exact(evidence,['version','kind','market','generationId','parent','parentManifest','policy','captureReceipt','captureReceiptSha256',
      'photoSource','coverage','gallerySamples','records','bridges','invariants','published','publicationAuthority'])
    &&evidence.version===1&&evidence.kind==='georgia-saved-gallery-evidence-v1'&&evidence.market==='georgia'&&evidence.generationId===reference.generationId
    &&sameIdentity(evidence.parent,fieldReference)&&evidence.policy==='replace_verified_gallery_preserve_all_other_fields_v1'
    &&evidence.published===false&&evidence.publicationAuthority===false&&object(field)&&digest(field)===fieldReference.manifestSha256
    &&field.generationId===fieldReference.generationId&&field.galleryEnrichment===undefined
    &&same(field.fieldEnrichment,parent.fieldEnrichment)&&same(field.presentationEnrichment,parent.presentationEnrichment)
    &&same(value.fieldEvidence,field.files.fieldEnrichment)&&value.inheritedFieldSha256===digest(field.fieldEnrichment)
    &&value.inheritedPresentationSha256===digest(field.presentationEnrichment??null)
    &&same(evidence.photoSource,value.photoSource)&&same(evidence.coverage,value.coverage),'v1_evidence');
  checkTransition(field,parent);return {field,fieldReference,bridges:checkedBridges(evidence.bridges)};
}
function repairCounts(plan,records,bridges){return {selectedRows:plan.candidates.length,changedRows:bridges,
  verifiedV1Rows:plan.replay.legacyCompleteRows,verifiedV2Rows:records.length,untouchedUnknownRows:plan.untouchedUnknowns.length,
  verifiedV2Images:records.reduce((sum,row)=>sum+row.imageCount,0)};}
const repairInvariants=(parent,tables)=>({...invariantValues(parent,tables),changedRowsScope:'immediate_photo_parent'});

export function georgiaGalleryRepairGenerationProof(value){
  const proof=proofs.get(value);need(proof&&proof.resultSha256===digest(value),'result_authority');return structuredClone(proof);
}

function checkedReceipt(receipt,reference,manifest){
  checkedReceiptNames(receipt,reference);
  need(object(receipt)&&digest(receipt)===reference.receiptSha256&&receipt.version===1&&receipt.kind==='georgia-private-generation-v1'
    &&receipt.market==='georgia'&&sameIdentity(receipt.owner,reference.owner)&&receipt.root===parserGenerationRoot('georgia',reference.owner)
    &&receipt.binding?.market==='georgia'&&receipt.binding.generationId===reference.generationId
    &&receipt.binding.generationManifestSha256===reference.manifestSha256&&receipt.binding.runtimeSha===reference.runtimeSha
    &&receipt.binding.sourceDescriptorSha256===manifest.files.source.sha256&&receipt.published===false
    &&receipt.liveCatalogWrites===0&&receipt.deletions===0&&Array.isArray(receipt.files),'receipt');
  const names=[...Object.values(manifest.files).map(pin=>pin.name),'GENERATION.json','PRICING_CONTEXT.tar.gz'].sort();
  need(names.length===16&&new Set(names).size===16&&same(receipt.files.map(pin=>pin.name).sort(),names),'receipt_files');
  for(const pin of Object.values(manifest.files)){
    const row=receipt.files.find(value=>value.name===pin.name);
    need(row&&row.bytes===pin.bytes&&row.sha256===pin.sha256,'receipt_file_binding');
  }
}
function checkedReceiptNames(receipt,reference){
  need(object(receipt)&&digest(receipt)===reference.receiptSha256&&Array.isArray(receipt.files),'receipt');
  const names=receipt.files.map(pin=>pin?.name);
  need(names.length===16&&names.every(name=>typeof name==='string'&&path.basename(name)===name)&&new Set(names).size===16
    &&same([...names].sort(),[...GEORGIA_GALLERY_REPAIR_PRIVATE_FILES].sort()),'receipt_files');
}

/** Prepare one explicit child of a verified V1 photo generation. All selected
 * V2 pages are parsed before any output is created. The caller supplies a
 * reviewed immutable parent/selection pin and a renewable authority guard. */
export async function buildGeorgiaGalleryRepairGeneration({parentDirectory,parentReceipt,expectedParentReference,
  selectionPlan,selectionPlanSha256,generationId,outputDirectory,assertAuthority=async()=>{},onProgress=async()=>{}}={}){
  const reference=model.validateReference(expectedParentReference),plan=checkedGeorgiaGalleryRepairSelection(selectionPlan,{expectedParentReference:reference,selectionPlanSha256});
  need(reference.owner&&SHA.test(reference.receiptSha256??'')&&GEN.test(generationId??'')&&generationId!==reference.generationId,'identity');
  const receipt=structuredClone(parentReceipt);checkedReceiptNames(receipt,reference);
  need(path.isAbsolute(parentDirectory)&&path.normalize(parentDirectory)===parentDirectory&&await fs.realpath(parentDirectory)===parentDirectory
    &&path.isAbsolute(outputDirectory)&&path.normalize(outputDirectory)===outputDirectory&&await fs.realpath(path.dirname(outputDirectory))===path.dirname(outputDirectory)
    &&outputDirectory!==parentDirectory&&!outputDirectory.startsWith(parentDirectory+path.sep),'directory_scope');
  const check=async()=>need(await assertAuthority()!==false,'authority');await check();
  const parentPaths=Object.fromEntries(receipt.files.map(pin=>[pin.name,path.join(parentDirectory,pin.name)])),pins=new Map(),identities=new Map();
  for(const pin of receipt.files){need(!pins.has(pin.name),'duplicate_file');pins.set(pin.name,await checked(parentPaths[pin.name],pin));identities.set(pin.name,await fs.lstat(parentPaths[pin.name]));}
  const checkParent=async(full=false)=>{for(const [name,stat]of identities){need(statSame(stat,await fs.lstat(parentPaths[name])),'parent_changed');if(full)await checked(parentPaths[name],pins.get(name));}};
  const parentRaw=await fs.readFile(parentPaths['GENERATION.json'],'utf8'),parent=JSON.parse(parentRaw),
    evidenceRaw=await fs.readFile(parentPaths[GEORGIA_GALLERY_EVIDENCE_FILE],'utf8'),parentEvidence=JSON.parse(evidenceRaw);
  // Canonical equality is checked against the original bytes. Embedded parsed
  // JSON is never claimed to preserve an arbitrary noncanonical raw hash.
  need(parentRaw===JSON.stringify(parent)&&hash(parentRaw)===reference.manifestSha256
    &&evidenceRaw===JSON.stringify(parentEvidence)&&hash(evidenceRaw)===parent.files.galleryEnrichment.sha256,'parent_canonical');
  checkedReceipt(receipt,reference,parent);
  const old=await verifyGeorgiaGalleryInheritance({manifest:parent,reference,paths:parentPaths,assertAuthority:check});
  const oldRecords=selectionAgainstParent(plan,parent,parentEvidence),prepared=new Map();
  const parentDb=new DatabaseSync(parentPaths['details.sqlite'],{readOnly:true,allowExtension:false}),
    parentQuery=new DatabaseSync(parentPaths['query.sqlite'],{readOnly:true,allowExtension:false});
  let db,query,ledger,outputCreated=false,completed=false;
  try{
    for(const database of [parentDb,parentQuery])database.exec('PRAGMA trusted_schema=OFF;PRAGMA query_only=ON;');
    for(const selected of plan.candidates){
      await check();const observed=old.observations.get(selected.offerId),saved=parentDb.prepare('SELECT full_json FROM offers WHERE id=?').get(selected.offerId);
      need(observed&&!observed.gallery&&saved,'selected_parent');
      const line=await readPosition(parentPaths[GEORGIA_PHOTO_SOURCE_FILE],observed.position),target=checkedGeorgiaGalleryTarget(canonical(saved.full_json));
      prepared.set(selected.offerId,parseSelected(line,selected,target,oldRecords.get(selected.offerId)));
    }
    need(prepared.size===plan.candidates.length,'selected_census');
    await onProgress({phase:'georgia_gallery_repair_selected_verified',selectedRows:prepared.size});
    await checkParent(true);await check();
    const protectedTables={details:protectedHashes(parentDb,'details'),query:protectedHashes(parentQuery,'query')};
    need(same(protectedTables,parentEvidence.invariants.protectedTables),'parent_protected_tables');
    await fs.mkdir(outputDirectory,{mode:0o700});outputCreated=true;
    const paths=Object.fromEntries(receipt.files.map(pin=>[pin.name,path.join(outputDirectory,pin.name)]));
    for(const pin of receipt.files)if(!replaced.has(pin.name)){
      await fs.copyFile(parentPaths[pin.name],paths[pin.name],constants.COPYFILE_EXCL);await checked(paths[pin.name],pins.get(pin.name));
    }
    for(const name of ['details.sqlite','query.sqlite']){await fs.copyFile(parentPaths[name],paths[name],constants.COPYFILE_EXCL);await fs.chmod(paths[name],0o600);}
    db=new DatabaseSync(paths['details.sqlite'],{allowExtension:false});query=new DatabaseSync(paths['query.sqlite'],{allowExtension:false});
    for(const database of [db,query])database.exec('PRAGMA trusted_schema=OFF;PRAGMA journal_mode=DELETE;BEGIN;');
    const get=db.prepare('SELECT * FROM offers WHERE id=?'),put=db.prepare('UPDATE offers SET full_json=?,full_sha256=?,projection_json=?,projection_sha256=? WHERE id=?'),
      getPayload=query.prepare('SELECT * FROM card_payloads WHERE id=?'),putPayload=query.prepare('UPDATE card_payloads SET projection_json=?,locator_json=? WHERE id=?'),bridges=[];
    for(const [id,{gallery}]of prepared){
      need(isVerifiedAutoPapaGalleryV2(gallery),'selected_authority');
      const row=get.get(id),full=canonical(row.full_json),projection=canonical(row.projection_json);
      full.images=structuredClone(gallery.images);full.cardImageUrl=gallery.images[0].url;
      projection.images=structuredClone(gallery.images);projection.cardImageUrl=gallery.images[0].url;
      const fullJson=JSON.stringify(full),projectionJson=JSON.stringify(projection);
      need(same(nonImage(full),nonImage(JSON.parse(row.full_json)))&&same(nonImage(projection),nonImage(JSON.parse(row.projection_json))),'non_image_change');
      if(fullJson!==row.full_json||projectionJson!==row.projection_json){
        bridges.push({id,full:bridgePart(row.full_json,fullJson),projection:bridgePart(row.projection_json,projectionJson)});
        put.run(fullJson,hash(fullJson),projectionJson,hash(projectionJson),id);
        const payload=getPayload.get(id);need(Boolean(payload)===(row.admitted===1),'payload_admission');
        if(payload){const locator=JSON.parse(payload.locator_json);
          need(payload.projection_json===row.projection_json&&locator.version===1&&locator.id===id&&locator.file==='details.sqlite'&&locator.sha256===row.full_sha256,'parent_locator');
          putPayload.run(projectionJson,JSON.stringify({...locator,sha256:hash(fullJson)}),id);}
      }
    }
    for(const database of [db,query])database.exec('COMMIT;');
    const bridgeMap=new Map(bridges.map(row=>[row.id,row]));
    ledger=await fs.open(paths['DISPOSITIONS.ndjson'],'wx',0o600);let dispositionCount=0;
    for await(const {line}of rawLines(parentPaths['DISPOSITIONS.ndjson'])){
      const row=JSON.parse(line),saved=get.get(row.id),bridge=bridgeMap.get(row.id);
      need(JSON.stringify(row)===line&&saved&&row.detailSha256===(bridge?.full.previousSha256??saved.full_sha256)
        &&row.projectionSha256===(bridge?.projection.previousSha256??saved.projection_sha256),'parent_disposition');
      await ledger.writeFile(JSON.stringify({...row,detailSha256:saved.full_sha256,projectionSha256:saved.projection_sha256})+'\n');
      if(++dispositionCount%250===0)await check();
    }
    need(dispositionCount===parent.sourceRows,'disposition_census');await ledger.sync();await ledger.close();ledger=null;
    const metadata=JSON.parse(parentQuery.prepare("SELECT value FROM metadata WHERE key='manifest'").get().value),
      rowsHash=createHash('sha256').update('georgia-query-index-rows-v1\n');
    for(const row of query.prepare('SELECT * FROM cards ORDER BY canonical_ordinal').iterate()){
      const payload=getPayload.get(row.id);rowsHash.update(JSON.stringify([row.id,row.canonical_ordinal,hash(payload.projection_json),digest(queryKeys(query,row)),hash(payload.locator_json)])+'\n');
    }
    const nextMetadata={...metadata,binding:{...metadata.binding,generationId},orderedRowsSha256:rowsHash.digest('hex')};
    query.prepare("UPDATE metadata SET value=? WHERE key='manifest'").run(JSON.stringify(nextMetadata));
    need(same(protectedTables,{details:protectedHashes(db,'details'),query:protectedHashes(query,'query')}),'protected_table_changed');
    for(const database of [db,query])need(database.prepare('PRAGMA integrity_check').get().integrity_check==='ok','sqlite_integrity');
    db.close();db=null;query.close();query=null;
    const reconciliation=await readJson(parentPaths['RECONCILIATION.json']);need(same(reconciliation,parent.reconciliation),'parent_reconciliation');
    const nextReconciliation={...reconciliation,generationId},files={...parent.files,details:await seal(paths['details.sqlite']),query:await seal(paths['query.sqlite']),
      dispositions:await seal(paths['DISPOSITIONS.ndjson']),reconciliation:await writeJson(paths['RECONCILIATION.json'],nextReconciliation)};
    const records=plan.candidates.map(row=>prepared.get(row.offerId).summary),combined=parentEvidence.records.map(row=>prepared.get(row.offerId)?.summary??row),
      coverage=coverageOf(parentEvidence.coverage.eligibleRows,combined,bridges.length,parentEvidence.captureReceipt.captureComplete);
    const evidence={version:2,kind:evidenceKind,market:'georgia',generationId,parent:reference,parentManifest:parent,parentReceipt:receipt,parentGalleryEvidence:parentEvidence,
      parentGalleryEvidenceSha256:parent.files.galleryEnrichment.sha256,selectionPlan:plan,selectionPlanSha256,policy,photoSource:parent.files.photoGallerySource,
      coverage,repairCoverage:repairCounts(plan,records,bridges.length),gallerySamples:samplesOf(combined),records,
      bridges:bridges.sort((a,b)=>a.id.localeCompare(b.id)),invariants:repairInvariants(parent,protectedTables),
      sourceRequests:0,officialFxRequests:0,historicalFxRequests:0,pricingCalculations:0,published:false,publicationAuthority:false};
    files.galleryEnrichment=await writeJson(paths[GEORGIA_GALLERY_EVIDENCE_FILE],evidence);
    const queryIndex={...nextMetadata,file:files.query},prior=parent.galleryEnrichment,
      manifest={...parent,generationId,files,queryIndex,reconciliation:nextReconciliation,galleryEnrichment:{version:2,kind:repairKind,parent:reference,
        fieldParent:prior.parent,evidence:files.galleryEnrichment,photoSource:files.photoGallerySource,coverage,fieldGenerationId:prior.fieldGenerationId,
        fieldEvidence:prior.fieldEvidence,inheritedFieldSha256:prior.inheritedFieldSha256,inheritedPresentationSha256:prior.inheritedPresentationSha256,
        parentGalleryEvidenceSha256:parent.files.galleryEnrichment.sha256,selectionPlanSha256,
        allNonImageFieldsPreserved:true,pricingInputsPreserved:true,sourceAndPricingDatesPreserved:true}};
    await checkParent();await check();for(const pin of Object.values(files))await checked(paths[pin.name],pin);
    const descriptor=await writeJson(paths['GENERATION.json'],manifest),localReference={generationId,manifestSha256:descriptor.sha256,
      ...Object.fromEntries(retainedReferenceFields.map(key=>[key,reference[key]]))};
    await verifyGeorgiaGalleryRepairInheritance({manifest,reference:localReference,paths,expectedParentReference:reference,selectionPlan:plan,selectionPlanSha256,assertAuthority:check});
    for(const filename of Object.values(paths))await fs.chmod(filename,0o400);
    await checkParent();await check();completed=true;
    const result={manifest,manifestSha256:descriptor.sha256,manifestPath:paths['GENERATION.json'],paths,files:paths,fileDescriptors:files,
      queryIndex,reconciliation:nextReconciliation,galleryEvidence:evidence};
    proofs.set(result,{version:2,kind:'georgia-gallery-repair-generation-proof-v2',generationId,directory:outputDirectory,manifestSha256:descriptor.sha256,
      galleryEvidenceSha256:files.galleryEnrichment.sha256,parent:reference,resultSha256:digest(result),selectionPlanSha256});
    return result;
  }finally{
    if(db)db.close();if(query)query.close();if(ledger)await ledger.close();parentDb.close();parentQuery.close();
    if(outputCreated&&!completed)await fs.unlink(path.join(outputDirectory,'GENERATION.json')).catch(()=>{});
  }
}

/** Self-contained proof of exactly two image layers: repair -> accepted V1
 * photo parent -> original FIELD. Old SQLite byte hashes are never fabricated:
 * reverse bridges verify offer hashes, dispositions and ordered query rows. */
export async function verifyGeorgiaGalleryRepairInheritance({manifest,reference,paths,expectedParentReference,
  selectionPlan,selectionPlanSha256,assertAuthority=async()=>{}}={}){
  const check=async()=>need(await assertAuthority()!==false,'authority');await check();
  const parentReference=model.validateReference(expectedParentReference),candidate=model.validateReference(reference),
    plan=checkedGeorgiaGalleryRepairSelection(selectionPlan,{expectedParentReference:parentReference,selectionPlanSha256}),value=manifest?.galleryEnrichment;
  need(exact(value,metadataKeys)&&value.version===2&&value.kind===repairKind&&sameIdentity(value.parent,parentReference)
    &&manifest.generationId===candidate.generationId&&candidate.generationId!==parentReference.generationId
    &&retainedReferenceFields.every(key=>candidate[key]===parentReference[key])&&flags.every(key=>value[key]===true)
    &&value.selectionPlanSha256===selectionPlanSha256&&same(value.evidence,manifest.files?.galleryEnrichment)
    &&same(value.photoSource,manifest.files.photoGallerySource),'inheritance');
  const manifestPin=await seal(paths?.['GENERATION.json']);need(manifestPin.name==='GENERATION.json'&&manifestPin.sha256===candidate.manifestSha256,'manifest_bytes');
  const manifestRaw=await fs.readFile(paths['GENERATION.json'],'utf8');
  need(hash(manifestRaw)===candidate.manifestSha256&&manifestRaw===JSON.stringify(manifest),'manifest_bytes');
  const manifestSnapshot=digest(manifest),identities=new Map();
  await checked(paths['GENERATION.json'],{name:'GENERATION.json',bytes:Buffer.byteLength(manifestRaw),sha256:candidate.manifestSha256});
  identities.set('GENERATION.json',await fs.lstat(paths['GENERATION.json']));
  for(const pin of Object.values(manifest.files)){
    need(paths[pin.name],'inheritance_file');await checked(paths[pin.name],pin);identities.set(pin.name,await fs.lstat(paths[pin.name]));
  }
  const evidenceRaw=await fs.readFile(paths[GEORGIA_GALLERY_EVIDENCE_FILE],'utf8'),evidence=JSON.parse(evidenceRaw),parent=evidence.parentManifest,
    oldEvidence=evidence.parentGalleryEvidence;
  need(evidenceRaw===JSON.stringify(evidence)&&exact(evidence,evidenceKeys)&&evidence.version===2&&evidence.kind===evidenceKind
    &&evidence.market==='georgia'&&evidence.generationId===candidate.generationId&&sameIdentity(evidence.parent,parentReference)
    &&evidence.policy===policy&&zeroCounters.every(key=>evidence[key]===0)&&evidence.published===false&&evidence.publicationAuthority===false
    &&object(parent)&&digest(parent)===parentReference.manifestSha256&&parent.generationId===parentReference.generationId
    &&object(oldEvidence)&&digest(oldEvidence)===parent.files.galleryEnrichment.sha256
    &&evidence.parentGalleryEvidenceSha256===parent.files.galleryEnrichment.sha256&&value.parentGalleryEvidenceSha256===parent.files.galleryEnrichment.sha256
    &&evidence.selectionPlanSha256===selectionPlanSha256&&sameIdentity(evidence.selectionPlan,plan)
    &&same(evidence.photoSource,parent.files.photoGallerySource)&&same(evidence.photoSource,value.photoSource)
    &&same(evidence.coverage,value.coverage),'evidence_binding');
  checkedReceipt(evidence.parentReceipt,parentReference,parent);
  const pricingPin=evidence.parentReceipt.files.find(pin=>pin.name==='PRICING_CONTEXT.tar.gz');
  need(paths[pricingPin.name],'pricing_context');await checked(paths[pricingPin.name],pricingPin);identities.set(pricingPin.name,await fs.lstat(paths[pricingPin.name]));
  need(same(await readJson(paths['SOURCE.json']),manifest.source)&&manifest.source?.sourceRoot===candidate.sourceRoot
    &&manifest.source.sourceCollectionSha===candidate.sourceReceiptSha256&&manifest.pricingRuntimeSha===candidate.runtimeSha
    &&manifest.sourceObservedAt===candidate.sourceObservedAt&&manifest.pricingAsOf===candidate.pricingAsOf,'source_binding');
  const inherited=inheritedV1Envelope(parent,parentReference,oldEvidence),field=inherited.field,fieldReference=inherited.fieldReference,
    oldBridges=inherited.bridges,bridges=checkedBridges(evidence.bridges);
  need(sameIdentity(value.fieldParent,fieldReference)&&value.fieldGenerationId===fieldReference.generationId
    &&same(value.fieldEvidence,parent.files.fieldEnrichment)&&same(value.fieldEvidence,manifest.files.fieldEnrichment)
    &&value.inheritedFieldSha256===digest(parent.fieldEnrichment)&&value.inheritedPresentationSha256===digest(parent.presentationEnrichment??null),'field_binding');
  checkTransition(parent,manifest,{repair:true});
  const oldSummaries=selectionAgainstParent(plan,parent,oldEvidence),selected=new Map(plan.candidates.map(row=>[row.offerId,row]));
  need([...bridges.keys()].every(id=>selected.has(id)),'unselected_photo_change');
  const db=new DatabaseSync(paths['details.sqlite'],{readOnly:true,allowExtension:false}),query=new DatabaseSync(paths['query.sqlite'],{readOnly:true,allowExtension:false});
  const oldRows=new Map(),parentRows=new Map(),currentRows=new Map(),targets=new Map();
  const parentOffer=row=>previousRow(row,bridges),fieldOffer=row=>{
    const before=parentOffer(row);return previousRow({id:row.id,full_json:JSON.stringify(before.full),projection_json:JSON.stringify(before.projection)},oldBridges);};
  try{
    for(const database of [db,query])database.exec('PRAGMA trusted_schema=OFF;PRAGMA query_only=ON;');
    need(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok'&&query.prepare('PRAGMA integrity_check').get().integrity_check==='ok','sqlite_integrity');
    let count=0,admitted=0;
    for(const row of db.prepare('SELECT * FROM offers ORDER BY id').iterate()){
      need(hash(row.full_json)===row.full_sha256&&hash(row.projection_json)===row.projection_sha256,'offer_hash');
      const before=parentOffer(row),original=fieldOffer(row),now={full:canonical(row.full_json),projection:canonical(row.projection_json)};
      need(before.full.id===row.id&&before.projection.id===row.id&&original.full.id===row.id&&original.projection.id===row.id
        &&[0,1].includes(row.admitted)&&row.year===(typeof original.full.year==='number'&&Number.isFinite(original.full.year)?original.full.year:null)
        &&(row.admitted===1?natural(row.canonical_ordinal):row.canonical_ordinal===null),'offer_identity');
      for(const [map,prior]of [[bridges,before],[oldBridges,original]])if(map.has(row.id)){
        const bridge=map.get(row.id);need(prior.full.sourceId===AUTO
          &&(bridge.full.previousSha256!==bridge.full.currentSha256||bridge.projection.previousSha256!==bridge.projection.currentSha256),'empty_bridge');
      }
      oldRows.set(row.id,{fullSha256:digest(original.full),projectionSha256:digest(original.projection)});
      parentRows.set(row.id,{fullSha256:digest(before.full),projectionSha256:digest(before.projection)});
      currentRows.set(row.id,{fullSha256:row.full_sha256,projectionSha256:row.projection_sha256,admitted:row.admitted});
      if(original.full.sourceId===AUTO)targets.set(row.id,checkedGeorgiaGalleryTarget(original.full));
      admitted+=row.admitted;if(++count%250===0)await check();
    }
    need(count===parent.sourceRows&&admitted===parent.rows&&[...oldBridges.keys(),...bridges.keys()].every(id=>currentRows.has(id)),'row_census');
    const fieldEvidence=await readJson(paths['FIELD_ENRICHMENT.json']),fieldIds=new Set();
    need(fieldEvidence.generationId===fieldReference.generationId&&fieldEvidence.kind==='georgia-saved-field-evidence-v1'&&Array.isArray(fieldEvidence.records),'field_inheritance');
    for(const entry of fieldEvidence.records){const id=entry?.record?.id,old=oldRows.get(id);
      need(old&&targets.has(id)&&!fieldIds.has(id)&&entry.hashes?.full===old.fullSha256&&entry.hashes?.projection===old.projectionSha256,'field_hash_bridge');fieldIds.add(id);}
    need(fieldIds.size===targets.size,'field_census');
    const parentDisposition=createHash('sha256'),fieldDisposition=createHash('sha256'),seenDispositions=new Set();
    for await(const {line}of rawLines(paths['DISPOSITIONS.ndjson'])){
      const row=JSON.parse(line),now=currentRows.get(row.id),previous=parentRows.get(row.id),original=oldRows.get(row.id);
      need(JSON.stringify(row)===line&&now&&!seenDispositions.has(row.id)&&row.detailSha256===now.fullSha256&&row.projectionSha256===now.projectionSha256
        &&typeof row.admitted==='boolean'&&Number(row.admitted)===now.admitted,'current_disposition');seenDispositions.add(row.id);
      for(const [sum,prior]of [[parentDisposition,previous],[fieldDisposition,original]])
        sum.update(JSON.stringify({...row,detailSha256:prior.fullSha256,projectionSha256:prior.projectionSha256})+'\n');
    }
    need(seenDispositions.size===parent.sourceRows&&parentDisposition.digest('hex')===parent.files.dispositions.sha256
      &&fieldDisposition.digest('hex')===field.files.dispositions.sha256,'disposition_bridge');
    need(same({...JSON.parse(query.prepare("SELECT value FROM metadata WHERE key='manifest'").get().value),file:manifest.files.query},manifest.queryIndex),'query_metadata');
    const currentOrdered=createHash('sha256').update('georgia-query-index-rows-v1\n'),parentOrdered=createHash('sha256').update('georgia-query-index-rows-v1\n'),
      fieldOrdered=createHash('sha256').update('georgia-query-index-rows-v1\n'),frozenPrices=createHash('sha256').update('georgia-query-index-prices-v1\n');let ordinal=0;
    const getPayload=query.prepare('SELECT * FROM card_payloads WHERE id=?'),getOffer=db.prepare('SELECT * FROM offers WHERE id=?'),getCity=query.prepare('SELECT * FROM city_prices WHERE city=? AND id=?');
    for(const card of query.prepare('SELECT * FROM cards ORDER BY canonical_ordinal').iterate()){
      const payload=getPayload.get(card.id),offer=getOffer.get(card.id),locator=JSON.parse(payload.locator_json),keys=queryKeys(query,card);
      need(offer?.admitted===1&&offer.canonical_ordinal===ordinal&&card.canonical_ordinal===ordinal&&payload.projection_json===offer.projection_json
        &&exact(locator,['version','file','id','sha256'])&&locator.version===1&&locator.file==='details.sqlite'&&locator.id===card.id&&locator.sha256===offer.full_sha256,'query_payload');
      currentOrdered.update(JSON.stringify([card.id,ordinal,hash(payload.projection_json),digest(keys),digest(locator)])+'\n');
      for(const [sum,rows]of [[parentOrdered,parentRows],[fieldOrdered,oldRows]]){const row=rows.get(card.id);
        sum.update(JSON.stringify([card.id,ordinal,row.projectionSha256,digest(keys),digest({...locator,sha256:row.fullSha256})])+'\n');}
      const cities={};for(const city of parent.cityKeys){const row=getCity.get(city,card.id);need(row,'city_coverage');cities[city]={totalRub:row.filter_rub,ledgerSha256:row.ledger_sha256};}
      frozenPrices.update(JSON.stringify([card.id,{totalRub:card.filter_rub,ledgerSha256:payload.price_ledger_sha256},cities])+'\n');if(++ordinal%250===0)await check();
    }
    need(ordinal===parent.rows&&query.prepare('SELECT COUNT(*) n FROM card_payloads').get().n===ordinal
      &&currentOrdered.digest('hex')===manifest.queryIndex.orderedRowsSha256&&parentOrdered.digest('hex')===parent.queryIndex.orderedRowsSha256
      &&fieldOrdered.digest('hex')===field.queryIndex.orderedRowsSha256&&frozenPrices.digest('hex')===field.queryIndex.frozenPricesSha256,'query_hash_bridge');
    const protectedTables={details:protectedHashes(db,'details'),query:protectedHashes(query,'query')};
    need(same(oldEvidence.invariants,invariantValues(field,protectedTables))&&same(evidence.invariants,repairInvariants(parent,protectedTables)),'protected_table_hash');
    const observations=new Map(),combined=[],repaired=new Map(),prefix=capturePrefixTracker(oldEvidence.captureReceipt,targets.size);let index=0;
    for await(const {line,position}of rawLines(paths[GEORGIA_PHOTO_SOURCE_FILE])){
      const id=JSON.parse(line)?.offerId;need(!observations.has(id),'duplicate_observation');
      const observed=journalObservation(line,targets.get(id),oldEvidence.captureReceipt?.outcomePolicy);
      need(same(observed.summary,oldEvidence.records[index++]),'v1_observation');prefix.append(line);
      const row=getOffer.get(id),before=parentOffer(row);
      if(observed.gallery)need(applied(before,observed.gallery),'parent_applied_gallery');else need(!oldBridges.has(id),'parent_unverified_change');
      let next=observed;
      if(selected.has(id)){
        next=parseSelected(line,selected.get(id),targets.get(id),oldSummaries.get(id));
        need(applied({full:canonical(row.full_json),projection:canonical(row.projection_json)},next.gallery),'applied_gallery');repaired.set(id,next.summary);
      }else need(!bridges.has(id),'unselected_photo_change');
      observations.set(id,{summary:next.summary,gallery:next.gallery,position});combined.push(next.summary);
      if(index%250===0)await check();
    }
    need(index===oldEvidence.records.length&&repaired.size===selected.size
      &&[...oldBridges.keys()].every(id=>oldSummaries.get(id)?.galleryComplete),'observation_census');
    need(same(coverageOf(targets.size,oldEvidence.records,oldBridges.size,oldEvidence.captureReceipt.captureComplete),oldEvidence.coverage)
      &&same(samplesOf(oldEvidence.records),oldEvidence.gallerySamples),'v1_coverage');
    checkedCapture(oldEvidence.captureReceipt,oldEvidence.captureReceiptSha256,fieldReference,parent.files.photoGallerySource,targets,field.sourceRows,oldEvidence.records,prefix.checks);
    const records=plan.candidates.map(row=>repaired.get(row.offerId));
    need(same(records,evidence.records)&&same(coverageOf(targets.size,combined,bridges.size,oldEvidence.captureReceipt.captureComplete),evidence.coverage)
      &&same(repairCounts(plan,records,bridges.size),evidence.repairCoverage)&&same(samplesOf(combined),evidence.gallerySamples),'repair_coverage');
    await check();for(const [name,stat]of identities)need(statSame(stat,await fs.lstat(paths[name])),'file_changed');
    need(digest(manifest)===manifestSnapshot,'manifest_changed');
    return Object.freeze({parentReference:structuredClone(fieldReference),parentManifest:structuredClone(field),parentOffer:fieldOffer,
      immediateParentReference:structuredClone(parentReference),immediateParentManifest:structuredClone(parent),
      coverage:structuredClone(evidence.coverage),repairCoverage:structuredClone(evidence.repairCoverage),observations,oldRows});
  }finally{db.close();query.close();}
}

/** Exact saved replacement admission; runtime acceptance remains a separately
 * pinned native-cycle concern. The whole private proof is checked before the
 * caller may transfer the ordinary eight serving files. */
export async function assertGeorgiaGalleryRepairCandidate(saved,replacement,{selectionPlan,selectionPlanSha256,assertAuthority=async()=>{}}={}){
  need(replacement?.version===2&&replacement.kind==='georgia-saved-gallery-repair-install-v2'&&replacement.market==='georgia','replacement');
  const previous=model.validateReference(replacement.previous),candidate=model.validateReference(replacement.candidate),manifest=saved?.manifest,receipt=saved?.receipt,paths=saved?.paths;
  need(candidate.owner&&previous.owner&&candidate.owner.runId!==previous.owner.runId&&candidate.generationId!==previous.generationId
    &&candidate.manifestSha256!==previous.manifestSha256&&candidate.receiptSha256!==previous.receiptSha256
    &&retainedReferenceFields.every(key=>candidate[key]===previous[key])&&sameIdentity(saved?.reference,candidate)
    &&manifest?.generationId===candidate.generationId&&sameIdentity(manifest.galleryEnrichment?.parent,previous),'replacement_reference');
  checkedReceipt(receipt,candidate,manifest);
  for(const pin of receipt.files){need(await assertAuthority()!==false,'authority');await checked(paths[pin.name],pin);}
  await verifyGeorgiaGalleryRepairInheritance({manifest,reference:candidate,paths,expectedParentReference:previous,
    selectionPlan,selectionPlanSha256,assertAuthority});
  need(await assertAuthority()!==false,'authority');return saved;
}


import fs from 'node:fs/promises';
import {constants,createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {parserGenerationRoot} from './parser-market-private-storage.mjs';
import {assertGeorgiaFieldCandidate} from './georgia-field-install.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF} from './georgia-filter-code-scope.mjs';
import {checkedGeorgiaGalleryTarget,exactGeorgiaGalleryQueueResponse,isGeorgiaGalleryAccessChallenge} from './georgia-presentation-capture.mjs';
import {parseAutoPapaSavedGallery,isVerifiedAutoPapaGallery} from './georgia-autopapa-gallery.mjs';
import {checkedGeorgiaGalleryCaptureOrigin,GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY,
  GEORGIA_GALLERY_CAPTURE_MAX_ORIGINS} from './georgia-gallery-capture-origin.mjs';

export const GEORGIA_GALLERY_EVIDENCE_FILE='GALLERY_ENRICHMENT.json';
export const GEORGIA_PHOTO_SOURCE_FILE='PHOTO_GALLERY_SOURCE.ndjson';
const AUTO='autopapa_georgia_open',SHA=/^[a-f0-9]{64}$/,GEN=/^gen_georgia_[1-9]\d*_[1-9]\d*$/;
const model=parserMarketStateModel('georgia'),proofs=new WeakMap();
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
// Accepted/prepared state serializes reference keys canonically. Their identity
// is structural; receipt, journal, manifest and offer hashes still pin raw JSON.
const sameIdentity=(a,b)=>object(a)&&object(b)&&model.digest(a)===model.digest(b);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_derivative_'+code);};
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const exact=(value,fields)=>object(value)&&same(Object.keys(value).sort(),[...fields].sort());
const statSame=(a,b)=>['dev','ino','size','mtimeMs','ctimeMs'].every(key=>a[key]===b[key]);
const retainedReferenceFields=['sourceObservedAt','pricingAsOf','runtimeSha','sourceRoot','sourceReceiptSha256'];
const imageFields=['images','cardImageUrl'];
const names={manifest:'GENERATION.json',details:'details.sqlite',query:'query.sqlite',dispositions:'DISPOSITIONS.ndjson',
  reconciliation:'RECONCILIATION.json',galleryEnrichment:GEORGIA_GALLERY_EVIDENCE_FILE,photoGallerySource:GEORGIA_PHOTO_SOURCE_FILE};
const replaced=new Set(['GENERATION.json','details.sqlite','query.sqlite','DISPOSITIONS.ndjson','RECONCILIATION.json']);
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

export function georgiaGalleryGenerationProof(value){
  const proof=proofs.get(value);need(proof&&proof.resultSha256===digest(value),'result_authority');return structuredClone(proof);
}

/** New local image-only derivative of a verified FIELD parent. No fetch, FX,
 * pricing, remote storage, host or publication capability is available here.
 * Missing/failed observations retain exact accepted photo fields. */
export async function buildGeorgiaGalleryGeneration({parentDirectory,parentReceipt,expectedParentReference,generationId,
  outputDirectory,gallerySourceFile,captureReceipt,captureReceiptSha256,assertAuthority=async()=>{},onProgress=async()=>{}}={}){
  const reference=structuredClone(model.validateReference(expectedParentReference));
  need(reference.owner&&SHA.test(reference.receiptSha256??'')&&GEN.test(generationId??'')&&generationId!==reference.generationId,'identity');
  need(path.isAbsolute(parentDirectory)&&await fs.realpath(parentDirectory)===parentDirectory&&path.normalize(parentDirectory)===parentDirectory
    &&path.isAbsolute(outputDirectory)&&path.normalize(outputDirectory)===outputDirectory
    &&await fs.realpath(path.dirname(outputDirectory))===path.dirname(outputDirectory)
    &&outputDirectory!==parentDirectory&&!outputDirectory.startsWith(parentDirectory+path.sep),'directory_scope');
  const receipt=structuredClone(parentReceipt);need(digest(receipt)===reference.receiptSha256&&Array.isArray(receipt.files),'parent_receipt');
  const check=async()=>need(await assertAuthority()!==false,'authority');await check();
  const parentPaths=Object.fromEntries(receipt.files.map(pin=>[pin.name,path.join(parentDirectory,pin.name)]));
  const pins=new Map(),identities=new Map();
  for(const pin of receipt.files){need(!pins.has(pin.name),'duplicate_file');pins.set(pin.name,await checked(parentPaths[pin.name],pin));
    identities.set(pin.name,await fs.lstat(parentPaths[pin.name]));}
  const checkParent=async(full=false)=>{for(const [name,stat]of identities){need(statSame(stat,await fs.lstat(parentPaths[name])),'parent_changed');if(full)await checked(parentPaths[name],pins.get(name));}};
  const parentRaw=await fs.readFile(parentPaths['GENERATION.json'],'utf8'),parent=JSON.parse(parentRaw);
  need(hash(parentRaw)===reference.manifestSha256&&JSON.stringify(parent)===parentRaw&&parent.galleryEnrichment===undefined
    &&parent.files?.fieldEnrichment?.name==='FIELD_ENRICHMENT.json'&&parent.fieldEnrichment?.kind==='georgia-saved-field-derivative-v1','field_parent');
  const field=await readJson(parentPaths['FIELD_ENRICHMENT.json']);
  // Validate historical FIELD decisions against the actual exact parent before
  // changing any images. This is data verification, not an install invocation.
  await assertGeorgiaFieldCandidate({reference,manifest:parent,receipt,paths:parentPaths},
    {version:1,kind:'georgia-saved-field-install-v1',market:'georgia',previous:field.parent,candidate:reference,
      servingRuntimeSha:GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha},{assertAuthority:check});
  need(gallerySourceFile?.name==='GALLERY_SOURCE.ndjson'&&gallerySourceFile.durableReadbackVerified===true
    &&path.isAbsolute(gallerySourceFile.filename),'journal_input');
  const sourcePin=await checked(gallerySourceFile.filename,gallerySourceFile,{renamed:true});
  const parentDb=new DatabaseSync(parentPaths['details.sqlite'],{readOnly:true,allowExtension:false});
  const parentQuery=new DatabaseSync(parentPaths['query.sqlite'],{readOnly:true,allowExtension:false});
  let db,query,ledger,completed=false,outputCreated=false;
  try{
    for(const database of [parentDb,parentQuery])database.exec('PRAGMA trusted_schema=OFF;PRAGMA query_only=ON;');
    const protectedTables={details:protectedHashes(parentDb,'details'),query:protectedHashes(parentQuery,'query')};
    const targets=new Map();
    for(const row of parentDb.prepare('SELECT * FROM offers ORDER BY id').iterate()){
      const full=canonical(row.full_json),projection=canonical(row.projection_json);
      need(hash(row.full_json)===row.full_sha256&&hash(row.projection_json)===row.projection_sha256
        &&full.id===row.id&&projection.id===row.id,'parent_offer');
      if(full.sourceId===AUTO)targets.set(row.id,checkedGeorgiaGalleryTarget(full));
    }
    await check();await fs.mkdir(outputDirectory,{mode:0o700});outputCreated=true;
    const paths={...Object.fromEntries(receipt.files.map(pin=>[pin.name,path.join(outputDirectory,pin.name)])),
      [GEORGIA_GALLERY_EVIDENCE_FILE]:path.join(outputDirectory,GEORGIA_GALLERY_EVIDENCE_FILE),
      [GEORGIA_PHOTO_SOURCE_FILE]:path.join(outputDirectory,GEORGIA_PHOTO_SOURCE_FILE)};
    for(const pin of receipt.files)if(!replaced.has(pin.name)){
      await fs.copyFile(parentPaths[pin.name],paths[pin.name],constants.COPYFILE_EXCL);await checked(paths[pin.name],pins.get(pin.name));
    }
    for(const name of ['details.sqlite','query.sqlite']){
      await fs.copyFile(parentPaths[name],paths[name],constants.COPYFILE_EXCL);await fs.chmod(paths[name],0o600);
    }
    await fs.copyFile(gallerySourceFile.filename,paths[GEORGIA_PHOTO_SOURCE_FILE],constants.COPYFILE_EXCL);
    const photoPin=await checked(paths[GEORGIA_PHOTO_SOURCE_FILE],sourcePin,{renamed:true});
    db=new DatabaseSync(paths['details.sqlite'],{allowExtension:false});query=new DatabaseSync(paths['query.sqlite'],{allowExtension:false});
    for(const database of [db,query])database.exec('PRAGMA trusted_schema=OFF;PRAGMA journal_mode=DELETE;BEGIN;');
    const get=db.prepare('SELECT * FROM offers WHERE id=?'),put=db.prepare('UPDATE offers SET full_json=?,full_sha256=?,projection_json=?,projection_sha256=? WHERE id=?'),
      getPayload=query.prepare('SELECT * FROM card_payloads WHERE id=?'),putPayload=query.prepare('UPDATE card_payloads SET projection_json=?,locator_json=? WHERE id=?');
    const records=[],bridges=[],seen=new Set(),prefix=capturePrefixTracker(captureReceipt,targets.size);
    for await(const {line}of rawLines(paths[GEORGIA_PHOTO_SOURCE_FILE])){
      const id=JSON.parse(line)?.offerId;need(!seen.has(id),'duplicate_observation');
      const {gallery,summary}=journalObservation(line,targets.get(id),captureReceipt?.outcomePolicy);seen.add(id);records.push(summary);
      prefix.append(line);
      if(gallery){const saved=get.get(id),full=canonical(saved.full_json),projection=canonical(saved.projection_json);
        full.images=structuredClone(gallery.images);full.cardImageUrl=gallery.images[0].url;
        projection.images=structuredClone(gallery.images);projection.cardImageUrl=gallery.images[0].url;
        const fullJson=JSON.stringify(full),projectionJson=JSON.stringify(projection);
        need(same(nonImage(full),nonImage(JSON.parse(saved.full_json)))&&same(nonImage(projection),nonImage(JSON.parse(saved.projection_json))),'non_image_change');
        if(fullJson!==saved.full_json||projectionJson!==saved.projection_json){
          bridges.push({id,full:bridgePart(saved.full_json,fullJson),projection:bridgePart(saved.projection_json,projectionJson)});
          put.run(fullJson,hash(fullJson),projectionJson,hash(projectionJson),id);
          const payload=getPayload.get(id);
          need(Boolean(payload)===(saved.admitted===1),'payload_admission');
          if(payload){const locator=JSON.parse(payload.locator_json);
            need(payload.projection_json===saved.projection_json&&locator.version===1&&locator.file==='details.sqlite'
              &&locator.id===id&&locator.sha256===saved.full_sha256,'parent_locator');
            putPayload.run(projectionJson,JSON.stringify({...locator,sha256:hash(fullJson)}),id);
          }
        }
      }
      if(records.length%250===0){for(const database of [db,query])database.exec('COMMIT;BEGIN;');await check();
        await onProgress({phase:'georgia_gallery_rows',attemptedRows:records.length,eligibleRows:targets.size});}
    }
    for(const database of [db,query])database.exec('COMMIT;');
    const bridgeMap=new Map(bridges.map(row=>[row.id,row]));
    ledger=await fs.open(paths['DISPOSITIONS.ndjson'],'wx',0o600);let dispositions=0;
    for await(const {line}of rawLines(parentPaths['DISPOSITIONS.ndjson'])){
      const row=JSON.parse(line),saved=get.get(row.id);need(JSON.stringify(row)===line&&saved,'parent_disposition');
      const bridge=bridgeMap.get(row.id);
      need(row.detailSha256===(bridge?.full.previousSha256??saved.full_sha256)
        &&row.projectionSha256===(bridge?.projection.previousSha256??saved.projection_sha256),'disposition_binding');
      await ledger.writeFile(JSON.stringify({...row,detailSha256:saved.full_sha256,projectionSha256:saved.projection_sha256})+'\n');dispositions++;
    }
    need(dispositions===parent.sourceRows,'disposition_census');await ledger.sync();await ledger.close();ledger=null;
    const metadata=JSON.parse(parentQuery.prepare("SELECT value FROM metadata WHERE key='manifest'").get().value);
    const rowsHash=createHash('sha256').update('georgia-query-index-rows-v1\n'),oldRowsHash=createHash('sha256').update('georgia-query-index-rows-v1\n');
    for(const row of query.prepare('SELECT * FROM cards ORDER BY canonical_ordinal').iterate()){
      const payload=getPayload.get(row.id),oldPayload=parentQuery.prepare('SELECT * FROM card_payloads WHERE id=?').get(row.id),keys=queryKeys(query,row);
      rowsHash.update(JSON.stringify([row.id,row.canonical_ordinal,hash(payload.projection_json),digest(keys),hash(payload.locator_json)])+'\n');
      oldRowsHash.update(JSON.stringify([row.id,row.canonical_ordinal,hash(oldPayload.projection_json),digest(keys),hash(oldPayload.locator_json)])+'\n');
    }
    need(oldRowsHash.digest('hex')===metadata.orderedRowsSha256,'parent_ordered_rows');
    const nextMetadata={...metadata,binding:{...metadata.binding,generationId},orderedRowsSha256:rowsHash.digest('hex')};
    query.prepare("UPDATE metadata SET value=? WHERE key='manifest'").run(JSON.stringify(nextMetadata));
    need(same(protectedTables,{details:protectedHashes(db,'details'),query:protectedHashes(query,'query')}),'protected_table_changed');
    for(const database of [db,query])need(database.prepare('PRAGMA integrity_check').get().integrity_check==='ok','sqlite_integrity');
    db.close();db=null;query.close();query=null;
    const reconciliation=await readJson(parentPaths['RECONCILIATION.json']);
    need(same(reconciliation,parent.reconciliation),'parent_reconciliation');
    const nextReconciliation={...reconciliation,generationId};
    const files={...parent.files,details:await seal(paths['details.sqlite']),query:await seal(paths['query.sqlite']),
      dispositions:await seal(paths['DISPOSITIONS.ndjson']),reconciliation:await writeJson(paths['RECONCILIATION.json'],nextReconciliation),photoGallerySource:photoPin};
    const capture=checkedCapture(captureReceipt,captureReceiptSha256,reference,photoPin,targets,parent.sourceRows,records,
      prefix.checks);
    const coverage=coverageOf(targets.size,records,bridges.length,capture.captureComplete),evidence={version:1,kind:'georgia-saved-gallery-evidence-v1',market:'georgia',generationId,
      parent:reference,parentManifest:parent,policy:'replace_verified_gallery_preserve_all_other_fields_v1',
      captureReceipt:capture,captureReceiptSha256,photoSource:photoPin,coverage,gallerySamples:samplesOf(records),records,bridges:bridges.sort((a,b)=>a.id.localeCompare(b.id)),
      invariants:invariantValues(parent,protectedTables),published:false,publicationAuthority:false};
    files.galleryEnrichment=await writeJson(paths[GEORGIA_GALLERY_EVIDENCE_FILE],evidence);
    const queryIndex={...nextMetadata,file:files.query},manifest={...parent,generationId,files,queryIndex,reconciliation:nextReconciliation,
      galleryEnrichment:{version:1,kind:'georgia-saved-gallery-derivative-v1',parent:reference,evidence:files.galleryEnrichment,
        photoSource:photoPin,coverage,fieldGenerationId:reference.generationId,fieldEvidence:parent.files.fieldEnrichment,
        inheritedFieldSha256:digest(parent.fieldEnrichment),inheritedPresentationSha256:digest(parent.presentationEnrichment??null),
        allNonImageFieldsPreserved:true,pricingInputsPreserved:true,sourceAndPricingDatesPreserved:true}};
    await checkParent(true);await checked(gallerySourceFile.filename,sourcePin,{renamed:true});await check();
    for(const pin of Object.values(files))await checked(paths[pin.name],pin);
    const descriptor=await writeJson(paths['GENERATION.json'],manifest);
    const referenceForCheck={...reference,generationId,manifestSha256:descriptor.sha256};
    await verifyGeorgiaGalleryInheritance({manifest,reference:referenceForCheck,paths,assertAuthority:check});
    for(const filename of Object.values(paths))await fs.chmod(filename,0o400);
    await checkParent();await check();completed=true;
    const result={manifest,manifestSha256:descriptor.sha256,manifestPath:paths['GENERATION.json'],paths,files:paths,
      fileDescriptors:files,queryIndex,reconciliation:nextReconciliation,galleryEvidence:evidence};
    proofs.set(result,{version:1,kind:'georgia-gallery-generation-proof-v1',generationId,directory:outputDirectory,
      manifestSha256:descriptor.sha256,galleryEvidenceSha256:files.galleryEnrichment.sha256,parent:reference,resultSha256:digest(result)});
    return result;
  }finally{
    if(db)db.close();if(query)query.close();if(ledger)await ledger.close();parentDb.close();parentQuery.close();
    if(outputCreated&&!completed)await fs.unlink(path.join(outputDirectory,'GENERATION.json')).catch(()=>{});
  }
}

/** Self-contained image/FIELD bridge used after private restore and by the next
 * 48h refresh. It requires no request to the predecessor's storage root. */
export async function verifyGeorgiaGalleryInheritance({manifest,reference,paths,assertAuthority=async()=>{}}={}){
  const check=async()=>need(await assertAuthority()!==false,'authority');await check();
  const value=manifest?.galleryEnrichment;
  need(exact(value,['version','kind','parent','evidence','photoSource','coverage','fieldGenerationId','fieldEvidence',
      'inheritedFieldSha256','inheritedPresentationSha256','allNonImageFieldsPreserved','pricingInputsPreserved','sourceAndPricingDatesPreserved'])
    &&value.version===1&&value.kind==='georgia-saved-gallery-derivative-v1'&&manifest.generationId===reference.generationId
    &&value.fieldGenerationId===value.parent?.generationId&&value.parent.generationId!==reference.generationId
    &&same(value.evidence,manifest.files?.galleryEnrichment)&&same(value.photoSource,manifest.files.photoGallerySource)
    &&value.allNonImageFieldsPreserved===true&&value.pricingInputsPreserved===true&&value.sourceAndPricingDatesPreserved===true,'inheritance');
  const parentReference=model.validateReference(value.parent);
  need(retainedReferenceFields.every(key=>parentReference[key]===reference[key]),'inherited_reference');
  for(const key of ['galleryEnrichment','photoGallerySource','fieldEnrichment','details','query','dispositions']){
    const pin=manifest.files[key];need(pin&&paths[pin.name],'inheritance_file');await checked(paths[pin.name],pin);
  }
  const evidence=await readJson(paths[GEORGIA_GALLERY_EVIDENCE_FILE]),parent=evidence.parentManifest;
  need(exact(evidence,['version','kind','market','generationId','parent','parentManifest','policy','captureReceipt','captureReceiptSha256',
      'photoSource','coverage','gallerySamples','records','bridges','invariants','published','publicationAuthority'])
    &&evidence.version===1&&evidence.kind==='georgia-saved-gallery-evidence-v1'&&evidence.market==='georgia'
    &&evidence.generationId===reference.generationId&&sameIdentity(evidence.parent,parentReference)
    &&evidence.policy==='replace_verified_gallery_preserve_all_other_fields_v1'&&evidence.published===false&&evidence.publicationAuthority===false
    &&object(parent)&&digest(parent)===parentReference.manifestSha256&&parent.generationId===parentReference.generationId
    &&parent.galleryEnrichment===undefined&&same(parent.fieldEnrichment,manifest.fieldEnrichment)
    &&same(parent.presentationEnrichment,manifest.presentationEnrichment)&&same(parent.files.fieldEnrichment,manifest.files.fieldEnrichment)
    &&same(value.fieldEvidence,parent.files.fieldEnrichment)&&value.inheritedFieldSha256===digest(parent.fieldEnrichment)
    &&value.inheritedPresentationSha256===digest(parent.presentationEnrichment??null)&&same(evidence.photoSource,value.photoSource)
    &&same(evidence.coverage,value.coverage),'evidence_binding');
  const allowedManifest=new Set(['generationId','files','queryIndex','reconciliation','galleryEnrichment']);
  for(const key of new Set([...Object.keys(parent),...Object.keys(manifest)]))if(!allowedManifest.has(key))need(same(parent[key],manifest[key]),'inherited_manifest_change');
  need(same(manifest.reconciliation,{...parent.reconciliation,generationId:reference.generationId}),'inherited_reconciliation');
  need(same({...manifest.queryIndex,binding:parent.queryIndex.binding,orderedRowsSha256:parent.queryIndex.orderedRowsSha256,
    file:parent.files.query},parent.queryIndex)&&same(manifest.queryIndex.binding,{...parent.queryIndex.binding,generationId:reference.generationId})
    &&same(manifest.queryIndex.file,manifest.files.query),'inherited_query_binding');
  for(const [key,pin]of Object.entries(parent.files))if(!['details','query','dispositions','reconciliation'].includes(key))need(same(pin,manifest.files[key]),'inherited_file_change');
  need(same(Object.keys(manifest.files).sort(),[...Object.keys(parent.files),'galleryEnrichment','photoGallerySource'].sort()),'inherited_file_set');
  need(Array.isArray(evidence.bridges)&&Array.isArray(evidence.records),'evidence_rows');
  const bridges=new Map();let priorId='';
  for(const bridge of evidence.bridges){need(exact(bridge,['id','full','projection'])&&typeof bridge.id==='string'&&bridge.id>priorId&&!bridges.has(bridge.id),'bridge_identity');
    bridges.set(bridge.id,bridge);priorId=bridge.id;}
  const db=new DatabaseSync(paths['details.sqlite'],{readOnly:true,allowExtension:false}),
    query=new DatabaseSync(paths['query.sqlite'],{readOnly:true,allowExtension:false});
  const oldRows=new Map(),targets=new Map(),currentHashes=new Map();
  try{
    db.exec('PRAGMA trusted_schema=OFF;PRAGMA query_only=ON;');need(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok','inheritance_integrity');
    let count=0;
    for(const row of db.prepare('SELECT * FROM offers ORDER BY id').iterate()){
      need(hash(row.full_json)===row.full_sha256&&hash(row.projection_json)===row.projection_sha256,'inheritance_offer_hash');
      const bridge=bridges.get(row.id),full=oldOffer(row.full_json,bridge?.full),projection=oldOffer(row.projection_json,bridge?.projection);
      need(full.id===row.id&&projection.id===row.id&&[0,1].includes(row.admitted)
        &&row.year===(typeof full.year==='number'&&Number.isFinite(full.year)?full.year:null)
        &&(row.admitted===1?natural(row.canonical_ordinal):row.canonical_ordinal===null),'inheritance_offer');
      if(bridge)need(full.sourceId===AUTO&&(bridge.full.previousSha256!==row.full_sha256||bridge.projection.previousSha256!==row.projection_sha256),'empty_bridge');
      oldRows.set(row.id,{fullSha256:digest(full),projectionSha256:digest(projection)});
      currentHashes.set(row.id,{full:row.full_sha256,projection:row.projection_sha256,admitted:row.admitted});
      if(full.sourceId===AUTO)targets.set(row.id,checkedGeorgiaGalleryTarget(full));
      if(++count%250===0)await check();
    }
    need(count===parent.sourceRows&&[...bridges.keys()].every(id=>oldRows.has(id)),'inheritance_census');
    const field=await readJson(paths['FIELD_ENRICHMENT.json']),fieldIds=new Set();
    need(field.generationId===parentReference.generationId&&field.kind==='georgia-saved-field-evidence-v1'&&Array.isArray(field.records),'field_inheritance');
    for(const entry of field.records){const id=entry?.record?.id,old=oldRows.get(id);
      need(old&&targets.has(id)&&!fieldIds.has(id)&&entry.hashes?.full===old.fullSha256&&entry.hashes?.projection===old.projectionSha256,'field_hash_bridge');fieldIds.add(id);}
    need(fieldIds.size===targets.size,'field_census');
    const originalDispositions=createHash('sha256'),dispositionIds=new Set();
    for await(const {line}of rawLines(paths['DISPOSITIONS.ndjson'])){
      const row=JSON.parse(line),old=oldRows.get(row.id),now=currentHashes.get(row.id);
      need(JSON.stringify(row)===line&&old&&!dispositionIds.has(row.id)&&row.detailSha256===now.full&&row.projectionSha256===now.projection
        &&typeof row.admitted==='boolean'&&Number(row.admitted)===now.admitted,'current_disposition');
      dispositionIds.add(row.id);originalDispositions.update(JSON.stringify({...row,detailSha256:old.fullSha256,projectionSha256:old.projectionSha256})+'\n');
    }
    need(dispositionIds.size===parent.sourceRows&&originalDispositions.digest('hex')===parent.files.dispositions.sha256,'parent_dispositions_bridge');
    query.exec('PRAGMA trusted_schema=OFF;PRAGMA query_only=ON;');
    need(query.prepare('PRAGMA integrity_check').get().integrity_check==='ok'
      &&same({...JSON.parse(query.prepare("SELECT value FROM metadata WHERE key='manifest'").get().value),file:manifest.files.query},manifest.queryIndex),'query_integrity');
    const currentRows=createHash('sha256').update('georgia-query-index-rows-v1\n'),originalRows=createHash('sha256').update('georgia-query-index-rows-v1\n'),
      frozenPrices=createHash('sha256').update('georgia-query-index-prices-v1\n');let ordinal=0;
    const getPayload=query.prepare('SELECT * FROM card_payloads WHERE id=?'),getOffer=db.prepare('SELECT * FROM offers WHERE id=?'),
      getCity=query.prepare('SELECT * FROM city_prices WHERE city=? AND id=?');
    for(const card of query.prepare('SELECT * FROM cards ORDER BY canonical_ordinal').iterate()){
      const payload=getPayload.get(card.id),offer=getOffer.get(card.id),old=oldRows.get(card.id),locator=JSON.parse(payload.locator_json),keys=queryKeys(query,card);
      need(offer?.admitted===1&&offer.canonical_ordinal===ordinal&&card.canonical_ordinal===ordinal
        &&payload.projection_json===offer.projection_json&&exact(locator,['version','file','id','sha256'])
        &&locator.version===1&&locator.file==='details.sqlite'&&locator.id===card.id&&locator.sha256===offer.full_sha256,'query_payload');
      currentRows.update(JSON.stringify([card.id,ordinal,hash(payload.projection_json),digest(keys),digest(locator)])+'\n');
      originalRows.update(JSON.stringify([card.id,ordinal,old.projectionSha256,digest(keys),digest({...locator,sha256:old.fullSha256})])+'\n');
      const cities={};for(const city of parent.cityKeys){const row=getCity.get(city,card.id);need(row,'city_coverage');
        cities[city]={totalRub:row.filter_rub,ledgerSha256:row.ledger_sha256};}
      frozenPrices.update(JSON.stringify([card.id,{totalRub:card.filter_rub,ledgerSha256:payload.price_ledger_sha256},cities])+'\n');
      if(++ordinal%250===0)await check();
    }
    need(ordinal===parent.rows&&currentRows.digest('hex')===manifest.queryIndex.orderedRowsSha256
      &&originalRows.digest('hex')===parent.queryIndex.orderedRowsSha256
      &&frozenPrices.digest('hex')===parent.queryIndex.frozenPricesSha256,'query_hash_bridge');
    need(same(evidence.invariants?.protectedTables,{details:protectedHashes(db,'details'),query:protectedHashes(query,'query')}),'protected_table_hash');
    const observations=new Map(),prefix=capturePrefixTracker(evidence.captureReceipt,targets.size);let index=0;
    for await(const {line,position}of rawLines(paths[GEORGIA_PHOTO_SOURCE_FILE])){
      const id=JSON.parse(line)?.offerId;need(!observations.has(id),'duplicate_observation');
      const observed=journalObservation(line,targets.get(id),evidence.captureReceipt?.outcomePolicy);need(same(observed.summary,evidence.records[index++]),'observation_evidence');
      prefix.append(line);
      const saved=db.prepare('SELECT full_json,projection_json FROM offers WHERE id=?').get(id),full=JSON.parse(saved.full_json),projection=JSON.parse(saved.projection_json);
      if(observed.gallery)need(same(full.images,observed.gallery.images)&&same(projection.images,observed.gallery.images)
        &&full.cardImageUrl===observed.gallery.images[0].url&&projection.cardImageUrl===observed.gallery.images[0].url,'applied_gallery');
      else need(!bridges.has(id),'unverified_photo_change');
      observations.set(id,{summary:observed.summary,gallery:observed.gallery,position});
    }
    need(index===evidence.records.length&&[...bridges.keys()].every(id=>observations.get(id)?.gallery),'observation_census');
    need(same(coverageOf(targets.size,evidence.records,bridges.size,evidence.captureReceipt.captureComplete),evidence.coverage)
      &&same(samplesOf(evidence.records),evidence.gallerySamples),'coverage');
    checkedCapture(evidence.captureReceipt,evidence.captureReceiptSha256,parentReference,manifest.files.photoGallerySource,targets,parent.sourceRows,evidence.records,
      prefix.checks);
    need(same(evidence.invariants,invariantValues(parent,evidence.invariants?.protectedTables)),'invariants');
    await check();await checked(paths['details.sqlite'],manifest.files.details);await checked(paths[GEORGIA_PHOTO_SOURCE_FILE],manifest.files.photoGallerySource);
    return Object.freeze({parentReference:structuredClone(parentReference),parentManifest:structuredClone(parent),
      coverage:structuredClone(evidence.coverage),observations,oldRows,
      parentOffer:row=>{const bridge=bridges.get(row.id);return {full:oldOffer(row.full_json,bridge?.full),
        projection:oldOffer(row.projection_json,bridge?.projection)};}});
  }finally{db.close();query.close();}
}

/** Validate a restored candidate before a separately authorized installation.
 * The previous reference is an immutable plan pin; no predecessor archive is
 * needed and this function never writes state or performs external requests. */
export async function assertGeorgiaGalleryCandidate(saved,replacement,{assertAuthority=async()=>{}}={}){
  need(replacement?.version===1&&replacement.kind==='georgia-saved-gallery-install-v1'&&replacement.market==='georgia','replacement');
  const previous=model.validateReference(replacement.previous),candidate=model.validateReference(replacement.candidate);
  need(retainedReferenceFields.every(key=>candidate[key]===previous[key])&&candidate.generationId!==previous.generationId
    &&candidate.manifestSha256!==previous.manifestSha256&&candidate.receiptSha256!==previous.receiptSha256,'replacement_reference');
  const receipt=saved?.receipt,manifest=saved?.manifest,paths=saved?.paths;
  need(object(receipt)&&sameIdentity(saved?.reference,candidate)&&manifest?.generationId===candidate.generationId&&sameIdentity(manifest.galleryEnrichment?.parent,previous)
    &&digest(receipt)===candidate.receiptSha256&&receipt.kind==='georgia-private-generation-v1'&&receipt.version===1&&receipt.market==='georgia'
    &&sameIdentity(receipt.owner,candidate.owner)&&receipt.root==='catalog/market-rebuild/v1/georgia/runs/'+candidate.owner.runId+'/'+candidate.owner.attempt+'/generation'
    &&receipt.binding?.generationId===candidate.generationId&&receipt.binding.generationManifestSha256===candidate.manifestSha256
    &&receipt.binding.runtimeSha===candidate.runtimeSha&&receipt.binding.sourceDescriptorSha256===manifest.files.source.sha256
    &&receipt.published===false&&receipt.liveCatalogWrites===0&&receipt.deletions===0&&Array.isArray(receipt.files),'saved_reference');
  const expected=[...Object.values(manifest.files).map(pin=>pin.name),'GENERATION.json','PRICING_CONTEXT.tar.gz'].sort();
  need(same(receipt.files.map(pin=>pin.name).sort(),expected)&&new Set(expected).size===expected.length,'saved_files');
  for(const pin of receipt.files){need(await assertAuthority()!==false,'authority');await checked(paths[pin.name],pin);}
  const raw=await fs.readFile(paths['GENERATION.json']);need(hash(raw)===candidate.manifestSha256&&same(JSON.parse(raw),manifest),'saved_manifest');
  need(same(await readJson(paths['SOURCE.json']),manifest.source)&&manifest.source.sourceRoot===candidate.sourceRoot
    &&manifest.source.sourceCollectionSha===candidate.sourceReceiptSha256&&manifest.pricingRuntimeSha===candidate.runtimeSha
    &&manifest.sourceObservedAt===candidate.sourceObservedAt&&manifest.pricingAsOf===candidate.pricingAsOf,'saved_source');
  await verifyGeorgiaGalleryInheritance({manifest,reference:candidate,paths,assertAuthority});
  need(await assertAuthority()!==false,'authority');return saved;
}

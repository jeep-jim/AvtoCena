// Versioned read-only replay of the exact control profile independently proved by native48036228454.
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {PINS,SELECTED_FILES,MAX_GETS,MAX_RESPONSE_BYTES,MAX_ELAPSED_MS,MAX_LINE_BYTES,
  createGalleryUnknownReader,verifyGalleryUnknownSources,projectGalleryUnknownArchive}
  from './inspect-georgia-gallery-unknown.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {parseAutoPapaSavedGallery,isVerifiedAutoPapaGallery} from './georgia-autopapa-gallery.mjs';
import {parseAutoPapaSavedGalleryV2,isVerifiedAutoPapaGalleryV2} from './georgia-autopapa-gallery-v2-controls.mjs';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url)),MiB=1024**2,SOURCE='autopapa_georgia_open';
const hash=value=>createHash('sha256').update(value).digest('hex'),same=isDeepStrictEqual;
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_v2_replay_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);for(const child of Object.values(value))freeze(child);}return value;};
const model=parserMarketStateModel('georgia');
export const MARKER='.github/market-runs/georgia-gallery-v2-controls-replay-readonly.json';
export const PLAN='.github/operations/catalog-next/georgia-gallery-v2-replay-plan.json';
export const OPERATION='inspect-georgia-gallery-v2-controls-replay';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-gallery-v2-controls-replay.yml@refs/heads/main';
// Canonical object digest, distinct from the pretty-printed plan file SHA.
export const GEORGIA_GALLERY_V2_SELECTION_SHA256='7dd967c41ec6303d8d7549af6ef8cae28d9ff33436adfd4ca77cee07ec9dfa9f';
export const V2_PARSER_SOURCE=freeze({name:'scripts/catalog-next/georgia-autopapa-gallery-v2-controls.mjs',
  bytes:15638,sha256:'32737ce35755abe5d1292e8237879d8e77f4a610db31754737f6a1e71c23786c'});

export function checkedGeorgiaGalleryV2ReplayPlan(value){
  need(object(value)&&model.digest(value)===GEORGIA_GALLERY_V2_SELECTION_SHA256,'selection_plan');
  return freeze(structuredClone(value));
}
export async function verifyGalleryV2ReplaySources(root=ROOT){
  await verifyGalleryUnknownSources(root);const bytes=await fs.readFile(path.join(root,V2_PARSER_SOURCE.name));
  need(bytes.length===V2_PARSER_SOURCE.bytes&&hash(bytes)===V2_PARSER_SOURCE.sha256,'parser_source');
}
export function verifyGalleryV2ReplayInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'&&environment.GITHUB_JOB==='inspect'
    &&environment.GITHUB_WORKFLOW_REF===WORKFLOW,'invocation');
  return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}
async function* lines(filename){
  let pending=Buffer.alloc(0);const stream=createReadStream(filename);
  try{for await(const chunk of stream){pending=Buffer.concat([pending,chunk]);let at;
    while((at=pending.indexOf(10))!==-1){need(at>0&&at<=MAX_LINE_BYTES,'line_size');const raw=pending.subarray(0,at);pending=pending.subarray(at+1);
      yield new TextDecoder('utf-8',{fatal:true}).decode(raw);}
    need(pending.length<=MAX_LINE_BYTES,'line_size');}need(pending.length===0,'journal_truncated');}
  finally{stream.destroy();}
}
function checkedRecord(line,summary){
  need(object(summary)&&hash(line)===summary.journalLineSha256,'journal_line');const row=JSON.parse(line);
  need(row?.version===1&&row.offerId===summary.offerId&&/^[a-f0-9]{24}$/.test(row.offerId??'')
    &&row.sourceOfferId===summary.sourceOfferId&&/^[1-9]\d{4,31}$/.test(row.sourceOfferId??'')
    &&row.offerId===hash(SOURCE+':'+row.sourceOfferId).slice(0,24)
    &&row.sourceUrl===summary.sourceUrl&&row.responseUrl===row.sourceUrl&&row.observedAt===summary.observedAt
    &&row.httpStatus===summary.httpStatus&&[200,302].includes(row.httpStatus)&&summary.accessChallenge===false
    &&summary.errorCode===null&&summary.transportErrorCode===null&&row.errorCode===undefined
    &&typeof row.contentType==='string'&&object(row.body)&&same({bytes:row.body.bytes,sha256:row.body.sha256},summary.body)
    &&natural(row.body.bytes)&&row.body.bytes<=4*MiB&&typeof row.body.base64==='string','record_binding');
  const bytes=Buffer.from(row.body.base64,'base64');need(bytes.length===row.body.bytes&&hash(bytes)===row.body.sha256
    &&bytes.toString('base64')===row.body.base64,'body_checksum');
  return {row,input:{...row,bytes,expectedBytes:row.body.bytes,expectedSha256:row.body.sha256}};
}
function checkedSelectionRecord(pin,row,summary){
  need(pin&&pin.offerId===row.offerId&&pin.sourceOfferId===row.sourceOfferId&&pin.observedAt===row.observedAt
    &&same(pin.body,summary.body)&&pin.journalLineSha256===summary.journalLineSha256,'selection_record');
}
function parsedV1(input){
  try{const value=parseAutoPapaSavedGallery(input);need(isVerifiedAutoPapaGallery(value),'v1_authority');return {value,errorCode:null};}
  catch(error){need(/^georgia_autopapa_gallery_[a-z_]{2,80}$/.test(error?.message??''),'unexpected_v1_error');return {value:null,errorCode:error.message};}
}
function expectedV1Failure(pin){return pin.httpStatus===302?'georgia_autopapa_gallery_http':
  pin.format==='photo-video-tail-v1'?'georgia_autopapa_gallery_gallery_slides':
  pin.format==='counterless-single-photo-v1'?'georgia_autopapa_gallery_gallery_count':pin.v1ParserErrorCode;}
function safeV2(value){return {version:value.version,kind:value.kind,format:value.format,photoCount:value.photoCount,
  mediaCount:value.mediaCount,videoCount:value.videoCount,declaredMediaCount:value.declaredMediaCount,gallerySha256:value.gallerySha256};}
function replayCandidate(input,pin){
  const result={offerId:pin.offerId,sourceOfferId:pin.sourceOfferId,observedAt:pin.observedAt,body:pin.body,
    journalLineSha256:pin.journalLineSha256,expected:{format:pin.format,photoCount:pin.photoCount,mediaCount:pin.mediaCount,
      videoCount:pin.videoCount,declaredMediaCount:pin.declaredMediaCount,gallerySha256:pin.gallerySha256},
    parserAccepted:false,matchesV3:false,errorCode:null,actual:null};
  let value;
  try{value=parseAutoPapaSavedGalleryV2(input);}
  catch(error){need(/^georgia_autopapa_gallery_v2_[a-z_]{2,80}$/.test(error?.message??''),'unexpected_v2_error');result.errorCode=error.message;return result;}
  need(isVerifiedAutoPapaGalleryV2(value)&&!isVerifiedAutoPapaGallery(value),'v2_authority');
  need(value.sourceId===SOURCE&&value.offerId===input.offerId&&value.sourceOfferId===input.sourceOfferId
    &&value.sourceUrl===input.sourceUrl&&value.observedAt===input.observedAt&&same(value.body,pin.body)
    &&value.galleryComplete===true&&Array.isArray(value.images)&&Array.isArray(value.imageUrls)
    &&same(value.images.map(image=>image.url),value.imageUrls)&&value.photoCount===value.images.length
    &&hash(JSON.stringify(value.imageUrls))===value.gallerySha256,'v2_identity');
  result.parserAccepted=true;result.actual=safeV2(value);
  result.matchesV3=value.version===2&&value.kind==='autopapa-saved-gallery-v2'
    &&Object.entries(result.expected).every(([key,expected])=>same(value[key],expected));
  if(!result.matchesV3)result.errorCode='georgia_gallery_v2_replay_expected_mismatch';return result;
}

/** Pure saved-byte replay. Native callers use only the fixed checked plan and
 * fixed immutable reader. Test pins here do not grant storage or publication
 * authority. Both stream passes use the same restored private files. */
export async function projectGalleryV2Replay({paths,plan,pins=PINS,clock=Date.now,started=clock()}={}){
  need(object(plan)&&Array.isArray(plan.candidates)&&Array.isArray(plan.untouchedUnknowns)
    &&plan.replay?.legacyRows===pins.rows&&plan.replay.legacyCompleteRows===pins.coverage.completeRows
    &&plan.replay.legacyRejectedRows===pins.coverage.retainedRows
    &&plan.replay.candidateRows===plan.candidates.length&&plan.replay.untouchedUnknownRows===plan.untouchedUnknowns.length,'replay_plan');
  // Reuse the unchanged V3 manifest, evidence, raw census and unknown checks.
  const baseline=await projectGalleryUnknownArchive({paths,legacyCandidateIds:new Set(),pins});
  need(clock()-started<MAX_ELAPSED_MS,'deadline');
  const candidates=new Map(plan.candidates.map(row=>[row.offerId,row])),untouched=new Map(plan.untouchedUnknowns.map(row=>[row.offerId,row]));
  need(candidates.size===plan.candidates.length&&untouched.size===plan.untouchedUnknowns.length
    &&[...candidates.keys()].every(id=>!untouched.has(id))
    &&baseline.records.length===candidates.size+untouched.size,'selection_census');
  for(const prior of baseline.records){
    const pin=candidates.get(prior.offerId)??untouched.get(prior.offerId);
    need(pin&&prior.parserAccepted===false&&prior.sourceOfferId===pin.sourceOfferId&&prior.observedAt===pin.observedAt
      &&prior.bodyBytes===pin.body.bytes&&prior.bodySha256===pin.body.sha256&&prior.journalLineSha256===pin.journalLineSha256
      &&(prior.httpStatus===302?prior.parserErrorCode===null&&pin.httpStatus===302:prior.parserErrorCode===expectedV1Failure(pin)),'baseline_selection');
  }
  const evidence=JSON.parse(await fs.readFile(paths['GALLERY_ENRICHMENT.json'])),sum=createHash('sha256'),seen=new Set(),records=[],v1Mismatches=[],reasonCounts={};
  let index=0,totalBytes=0,v1Accepted=0,v1Rejected=0,v1Images=0,unchangedUnknown=0;
  for await(const line of lines(paths['PHOTO_GALLERY_SOURCE.ndjson'])){
    need(clock()-started<MAX_ELAPSED_MS,'deadline');const summary=evidence.records[index++],raw=Buffer.from(line+'\n');sum.update(raw);totalBytes+=raw.length;
    const {row,input}=checkedRecord(line,summary);need(!seen.has(row.offerId),'record_duplicate');seen.add(row.offerId);
    const old=parsedV1(input);
    if(summary.galleryComplete===true){
      if(old.value){v1Accepted++;v1Images+=old.value.images.length;}else v1Rejected++;
      const matches=old.value&&old.value.galleryComplete===true&&old.value.offerId===row.offerId&&old.value.sourceOfferId===row.sourceOfferId
        &&old.value.sourceUrl===row.sourceUrl&&old.value.observedAt===row.observedAt&&same(old.value.body,summary.body)
        &&old.value.images.length===summary.imageCount&&old.value.gallerySha256===summary.gallerySha256
        &&hash(JSON.stringify(old.value.imageUrls))===summary.gallerySha256;
      if(!matches)v1Mismatches.push({offerId:row.offerId,errorCode:old.errorCode??'georgia_gallery_v2_replay_v1_gallery_mismatch'});
      need(!candidates.has(row.offerId)&&!untouched.has(row.offerId),'complete_selection');
    }else{
      if(old.value)v1Accepted++;else v1Rejected++;
      const pin=candidates.get(row.offerId)??untouched.get(row.offerId);checkedSelectionRecord(pin,row,summary);
      if(old.value||old.errorCode!==expectedV1Failure(pin))v1Mismatches.push({offerId:row.offerId,
        errorCode:old.errorCode??'georgia_gallery_v2_replay_v1_unknown_accepted'});
      if(candidates.has(row.offerId))records.push(replayCandidate(input,pin));
      else{need(row.httpStatus===pin.httpStatus,'untouched_status');unchangedUnknown++;}
    }
  }
  need(index===pins.rows&&seen.size===pins.rows&&totalBytes===pins.photoSource.bytes&&sum.digest('hex')===pins.photoSource.sha256
    &&records.length===candidates.size&&unchangedUnknown===untouched.size,'journal_census');
  records.sort((a,b)=>a.offerId.localeCompare(b.offerId));v1Mismatches.sort((a,b)=>a.offerId.localeCompare(b.offerId));
  const accepted=records.filter(row=>row.parserAccepted&&row.matchesV3),rejected=records.filter(row=>!row.parserAccepted),mismatched=records.filter(row=>row.parserAccepted&&!row.matchesV3);
  for(const row of records)if(row.errorCode)reasonCounts[row.errorCode]=(reasonCounts[row.errorCode]??0)+1;
  const passed=v1Mismatches.length===0&&v1Accepted===plan.replay.legacyCompleteRows&&v1Rejected===plan.replay.legacyRejectedRows
    &&v1Images===pins.coverage.images&&accepted.length===plan.replay.candidateRows;
  return {passed,rows:index,legacy:{parserVersion:1,acceptedRows:v1Accepted,rejectedRows:v1Rejected,images:v1Images,
      expectedAcceptedRows:plan.replay.legacyCompleteRows,expectedRejectedRows:plan.replay.legacyRejectedRows,
      mismatchRows:v1Mismatches.length,mismatches:v1Mismatches},
    candidate:{parserVersion:2,selectedRows:candidates.size,acceptedMatchingRows:accepted.length,parserRejectedRows:rejected.length,
      expectedMismatchRows:mismatched.length,acceptedPhotoCount:accepted.reduce((n,row)=>n+row.actual.photoCount,0),reasonCounts},
    untouchedUnknownRows:unchangedUnknown,records,
    limits:{savedBytesOnly:true,legacyV1AuthorityUnchanged:true,v2SerializedTagsAreNotAuthority:true,
      currentAvailabilityProven:false,publicationAuthority:false,inventoryRemovalAuthority:false}};
}

export async function inspectGalleryV2Replay({plan,environment=process.env,fetcher=fetch,clock=Date.now,scratch=os.tmpdir()}={}){
  checkedGeorgiaGalleryV2ReplayPlan(plan);const started=clock();let directory,reader,phase='configuration';
  const report={version:6,kind:'georgia-gallery-v2-controls-replay-readonly-v6',completed:false,passed:false,generationId:PINS.generationId,
    manifestSha256:PINS.manifestSha256,receiptSha256:PINS.receiptSha256,selectionPlanSha256:GEORGIA_GALLERY_V2_SELECTION_SHA256,basis:plan.basis,
    selectedFiles:[{name:'GENERATION.json',sha256:PINS.manifestSha256},PINS.evidence,PINS.photoSource],
    parserSources:{...PINS.parserSources,[V2_PARSER_SOURCE.name]:V2_PARSER_SOURCE.sha256},
    scope:{...plan.constraints,ownImmutableGetsOnly:true,listRequests:0,transportRetries:0,
      maximumGets:MAX_GETS,maximumResponseBytes:MAX_RESPONSE_BYTES,maximumElapsedMs:MAX_ELAPSED_MS}};
  try{
    const disk=await fs.statfs(scratch);need(disk.bavail*disk.bsize>=PINS.photoSource.bytes+PINS.evidence.bytes+128*MiB,'local_disk');
    directory=await fs.mkdtemp(path.join(scratch,'georgia-gallery-v2-replay-'));
    reader=createGalleryUnknownReader({environment,fetcher,clock});phase='restore_selected_immutable';
    const saved=await restorePrivateParserGeneration({market:'georgia',storage:reader,owner:PINS.owner,expectedReceiptSha256:PINS.receiptSha256,
      outputDirectory:path.join(directory,'generation'),names:SELECTED_FILES});
    phase='replay_v1_and_selected_v2';report.analysis=await projectGalleryV2Replay({paths:saved.paths,plan,clock,started});
    need(clock()-started<MAX_ELAPSED_MS,'deadline');report.completed=true;report.passed=report.analysis.passed;
  }catch(error){const message=String(error?.message??'');report.failure={phase,
    errorCode:/^(?:georgia_gallery_v2_replay|georgia_gallery_unknown|parser_generation|parser_storage|parser_market_scope)_[a-z_]{2,100}$/.test(message)
      ?message:'georgia_gallery_v2_replay_unavailable'};}
  finally{if(directory)await fs.rm(directory,{recursive:true,force:true});}
  report.observedAt=new Date(clock()).toISOString();report.elapsedMs=clock()-started;report.requests=reader?.counts()??null;return report;
}
export async function galleryV2ReplayMain({argv=process.argv.slice(2),root=ROOT,environment=process.env,fetcher=fetch,
  output=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
  try{
    need(argv.length===1&&['--verify','--inspect'].includes(argv[0]),'arguments');const invocation=verifyGalleryV2ReplayInvocation({root,environment});
    await verifyGalleryV2ReplaySources(root);const plan=checkedGeorgiaGalleryV2ReplayPlan(JSON.parse(await fs.readFile(path.join(root,PLAN),'utf8')));
    if(argv[0]==='--verify'){output({version:6,kind:'georgia-gallery-v2-controls-replay-readonly-v6',verified:true,
      generationId:PINS.generationId,selectionPlanSha256:GEORGIA_GALLERY_V2_SELECTION_SHA256,selectedGenerationFiles:SELECTED_FILES});return 0;}
    const report=await inspectGalleryV2Replay({plan,environment,fetcher});report.invocation=invocation;output(report);return report.completed&&report.passed?0:1;
  }catch{output({version:6,kind:'georgia-gallery-v2-controls-replay-readonly-v6',completed:false,passed:false,errorCode:'georgia_gallery_v2_replay_unavailable'});return 1;}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await galleryV2ReplayMain();

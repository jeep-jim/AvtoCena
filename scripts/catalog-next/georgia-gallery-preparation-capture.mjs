import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {parserGenerationRoot} from './parser-market-private-storage.mjs';
import {checkedGeorgiaGalleryCaptureOrigin,GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY} from './georgia-gallery-capture-origin.mjs';

const PART=8*1024**2,SHA=/^[a-f0-9]{64}$/;
const model=parserMarketStateModel('georgia');
const need=(ok,code)=>{if(!ok)throw Error('georgia_gallery_preparation_capture_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,names)=>object(value)&&Object.keys(value).length===names.length&&names.every(name=>Object.hasOwn(value,name));
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const same=(a,b)=>model.digest(a)===model.digest(b);
const freeze=value=>{if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value);}return value;};

function continuationBinding(receipt,parent,expectedRows){
 const fields=['outcomePolicy','originCapture','currentSourceRequests','inheritedSourceRequests','totalSourceRequests','remainingTargetBindingsSha256'];
 if(!fields.some(key=>Object.hasOwn(receipt,key)))return receipt.sourceRequests>0;
 try{
  const origin=checkedGeorgiaGalleryCaptureOrigin(receipt.originCapture,{parent,targetRows:expectedRows,
   targetBindingsSha256:receipt.targetBindingsSha256}),fresh=receipt.coverage?.attemptedRows-origin.prefixRecords;
  return fields.every(key=>Object.hasOwn(receipt,key))&&receipt.outcomePolicy===GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY
   &&!origin.ownerRoots.includes(parserGenerationRoot('georgia',receipt.owner))
   &&receipt.currentSourceRequests===receipt.sourceRequests&&receipt.inheritedSourceRequests===origin.inheritedSourceRequests
   &&natural(receipt.totalSourceRequests)&&receipt.totalSourceRequests===receipt.sourceRequests+receipt.inheritedSourceRequests
   &&natural(fresh)&&receipt.sourceRequests>=fresh&&receipt.sourceRequests<=5*fresh
   &&(fresh>0||receipt.files?.[0]?.bytes===origin.prefixRawBytes&&receipt.files?.[0]?.sha256===origin.prefixRawSha256)
   &&natural(receipt.coverage?.attemptedRows)&&receipt.coverage.attemptedRows<=expectedRows
   &&receipt.coverage.unattemptedRows===expectedRows-receipt.coverage.attemptedRows
   &&SHA.test(receipt.remainingTargetBindingsSha256??'');
 }catch{return false;}
}

/** The exact private capture is selected by reviewed source, never by marker
 * payload. Its receipt remains source evidence, not publication authority. */
export function validateGeorgiaGalleryPreparationCaptureReference(value){
 need(exact(value,['owner','manifestSha256','rawJournalSha256','rawBytes','storedBytes','parts'])
  &&SHA.test(value.manifestSha256??'')&&SHA.test(value.rawJournalSha256??'')
  &&natural(value.rawBytes)&&value.rawBytes>0&&natural(value.storedBytes)&&value.storedBytes>0
  &&natural(value.parts)&&value.parts===Math.ceil(value.rawBytes/PART),'reference');
 parserGenerationRoot('georgia',value.owner);
 return freeze(structuredClone(value));
}

/** Restore one pinned raw journal a part at a time. No source HTTP, FX,
 * catalogue, state mutation or generation receipt capability is available. */
export async function restoreGeorgiaGalleryPreparationCapture({capture,parent,expectedRows,storage,outputDirectory,
 assertAuthority=async()=>{},onProgress=async()=>{}}={}){
 capture=validateGeorgiaGalleryPreparationCaptureReference(capture);model.validateReference(parent);
 need(natural(expectedRows)&&expectedRows>0&&path.isAbsolute(outputDirectory)
  &&path.normalize(outputDirectory)===outputDirectory,'arguments');
 const root=parserGenerationRoot('georgia',capture.owner);
 need(root!==parserGenerationRoot('georgia',parent.owner),'owner_scope');
 const guard=async()=>need(await assertAuthority()!==false,'authority');
 await guard();need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');
 const result=await storage.read(root+'/complete.json');
 need(result?.found===true&&Buffer.isBuffer(result.data)&&result.data.length>0&&result.data.length<=PART
  &&hash(result.data)===capture.manifestSha256,'manifest_checksum');
 const receipt=JSON.parse(result.data);
 need(receipt?.version===1&&receipt.kind==='georgia-private-gallery-capture-v1'&&receipt.market==='georgia'
  &&receipt.scope==='saved_autopapa_full_census_photos_only'&&receipt.sourceTransport==='pinned_reg_host'
  &&same(receipt.owner,capture.owner)&&same(receipt.parent,parent)
  &&receipt.parentRows===expectedRows&&receipt.census===expectedRows&&receipt.nonTargetRows===0
  &&typeof receipt.completed==='boolean'&&receipt.captureComplete===receipt.completed&&receipt.fullCensus===receipt.completed
  &&typeof receipt.transportCloseVerified==='boolean'
  &&(receipt.transportCloseVerified?receipt.transportCloseErrorCode===undefined:
   receipt.completed===false&&/^georgia_gallery_capture_(?:ssh|host)_[a-z_]+$/.test(receipt.transportCloseErrorCode??''))
  &&typeof receipt.galleryCoverageComplete==='boolean'&&receipt.published===false&&receipt.publicationAuthority===false
  &&natural(receipt.sourceRequests)&&continuationBinding(receipt,parent,expectedRows)&&receipt.hostSourceRequests===receipt.sourceRequests
  &&receipt.hostSessions===4
  &&['historicalFxRequests','officialFxRequests','liveCatalogWrites','pricingCalculations','generationWrites',
   'marketStateWrites','hostCatalogRequests','otherMarketWrites','encyclopediaWrites','deletions'].every(key=>receipt[key]===0)
  &&SHA.test(receipt.targetBindingsSha256??'')&&Array.isArray(receipt.files)&&receipt.files.length===1,'manifest_binding');
 const file=receipt.files[0];
 need(exact(file,['name','bytes','sha256','parts'])&&file.name==='GALLERY_SOURCE.ndjson'
  &&file.bytes===capture.rawBytes&&file.sha256===capture.rawJournalSha256
  &&Array.isArray(file.parts)&&file.parts.length===capture.parts,'journal_binding');
 let rawBytes=0,storedBytes=0,created=false,handle;
 const sum=createHash('sha256'),filename=path.join(outputDirectory,file.name);
 try{
  await fs.mkdir(outputDirectory,{recursive:false,mode:0o700});created=true;
  need(await fs.realpath(outputDirectory)===outputDirectory,'directory');
  handle=await fs.open(filename,'wx',0o600);
  for(const [index,part]of file.parts.entries()){
   need(exact(part,['key','bytes','sha256','encoding','rawBytes','rawSha256'])
    &&SHA.test(part.sha256??'')&&SHA.test(part.rawSha256??'')&&['identity','gzip'].includes(part.encoding)
    &&natural(part.bytes)&&part.bytes>0&&part.bytes<=PART
    &&part.rawBytes===Math.min(PART,file.bytes-index*PART)
    &&part.key===root+'/files/GALLERY_SOURCE.ndjson/'+index+'-'+part.sha256,'part_binding');
   await guard();const found=await storage.read(part.key);
   need(found?.found===true&&Buffer.isBuffer(found.data)&&found.data.length===part.bytes
    &&hash(found.data)===part.sha256,'part_checksum');
   const raw=part.encoding==='gzip'?gunzipSync(found.data,{maxOutputLength:PART}):found.data;
   need(raw.length===part.rawBytes&&hash(raw)===part.rawSha256,'raw_checksum');
   await guard();await handle.writeFile(raw);sum.update(raw);rawBytes+=raw.length;storedBytes+=found.data.length;
   await onProgress({phase:'restore_gallery_capture',parts:index+1,totalParts:file.parts.length});
  }
  need(rawBytes===capture.rawBytes&&storedBytes===capture.storedBytes&&sum.digest('hex')===capture.rawJournalSha256,'journal_checksum');
  await handle.sync();await handle.close();handle=undefined;
  const before=await fs.lstat(filename);need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size===rawBytes,'journal_file');
  const reread=createHash('sha256');let rereadBytes=0;
  for await(const chunk of createReadStream(filename)){reread.update(chunk);rereadBytes+=chunk.length;}
  const after=await fs.lstat(filename);
  need(rereadBytes===rawBytes&&reread.digest('hex')===capture.rawJournalSha256
   &&['dev','ino','size','mtimeMs','ctimeMs'].every(key=>before[key]===after[key]),'journal_readback');
  await guard();
  return {captureReceipt:freeze(receipt),captureReceiptSha256:capture.manifestSha256,
   gallerySourceFile:freeze({...file,filename,durableReadbackVerified:true})};
 }catch(error){
  if(handle)await handle.close();
  if(created)await fs.rm(outputDirectory,{recursive:true,force:true});
  throw error;
 }
}

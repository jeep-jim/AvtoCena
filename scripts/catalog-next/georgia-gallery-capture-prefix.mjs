import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {exactGeorgiaGalleryQueueResponse,isGeorgiaGalleryAccessChallenge} from './georgia-presentation-capture.mjs';
import {checkedGeorgiaGalleryCaptureOrigin,normalizeGeorgiaGalleryCaptureTargets as normalizedTargets,
  GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY} from './georgia-gallery-capture-origin.mjs';
export {checkedGeorgiaGalleryCaptureOrigin,GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY} from './georgia-gallery-capture-origin.mjs';
import {restoreGeorgiaGalleryPreparationCapture} from './georgia-gallery-preparation-capture.mjs';

const SHA=/^[a-f0-9]{64}$/,verified=new WeakMap();
const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),digest=value=>hash(JSON.stringify(value));
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_capture_prefix_'+code);};
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const freeze=value=>{if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
const sameStat=(a,b)=>['dev','ino','size','mtimeMs','ctimeMs'].every(key=>a[key]===b[key]);
function checkedRecord(row,target,outcomePolicy){
  const attempts=Object.hasOwn(row??{},'attempts')?['attempts']:[],transport=row?.errorCode==='gallery_transport_failed',
    challenge=row?.errorCode==='gallery_access_challenge',typed=Object.hasOwn(row??{},'transportErrorCode')?['transportErrorCode']:[],
    common=['version','sourceOfferId','offerId','sourceUrl','observedAt',...attempts];
  need(exact(row,transport?[...common,'errorCode',...typed]:[...common,'responseUrl','httpStatus','contentType','body',...(challenge?['errorCode']:[])])
    &&row.version===1&&target&&row.offerId===target.offerId&&row.sourceOfferId===target.sourceOfferId
    &&row.sourceUrl===target.sourceUrl&&iso(row.observedAt)
    &&(!typed.length||transport&&outcomePolicy===GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY
      &&['georgia_gallery_capture_host_request_failed','unrecoverable_transport'].includes(row.transportErrorCode)),'record');
  const body=value=>{
    need(exact(value,['bytes','sha256','base64'])&&natural(value.bytes)&&value.bytes<=4*1024**2
      &&SHA.test(value.sha256??'')&&typeof value.base64==='string','body');
    const bytes=Buffer.from(value.base64,'base64');
    need(bytes.length===value.bytes&&bytes.toString('base64')===value.base64&&hash(bytes)===value.sha256,'body');
    return bytes;
  };
  if(!transport){need(row.responseUrl===row.sourceUrl&&Number.isInteger(row.httpStatus)&&row.httpStatus>=100&&row.httpStatus<=599
    &&typeof row.contentType==='string'&&(!challenge||row.httpStatus===200),'response');
    const bytes=body(row.body);need(row.httpStatus!==200||!isGeorgiaGalleryAccessChallenge(bytes),'refused');}
  need(![401,403,429].includes(row.httpStatus)&&!challenge,'refused');
  if(attempts.length){need(Array.isArray(row.attempts)&&row.attempts.length>0&&row.attempts.length<=4,'attempts');let previous='';
    for(const attempt of row.attempts){
      need(exact(attempt,['observedAt','responseUrl','httpStatus','contentType','body'])&&iso(attempt.observedAt)
        &&attempt.observedAt>=previous&&attempt.observedAt<=row.observedAt&&attempt.responseUrl===row.sourceUrl
        &&exactGeorgiaGalleryQueueResponse(attempt),'attempts');body(attempt.body);previous=attempt.observedAt;
    }
  }
  return 1+(row.attempts?.length??0);
}

/** Generic immutable restore; the native continuation plan owns the exact
 * production capture reference and expected 828-row prefix. */
export async function restoreGeorgiaGalleryCapturePrefix({capture,parent,targets,storage,outputDirectory,
  assertAuthority=async()=>{},onProgress=async()=>{}}={}){
  const ordered=normalizedTargets(targets),targetDigest=digest(ordered),guard=async()=>need(await assertAuthority()!==false,'authority');
  let restored;
  try{
    await guard();restored=await restoreGeorgiaGalleryPreparationCapture({capture,parent,expectedRows:ordered.length,storage,
      outputDirectory,assertAuthority:guard,onProgress});
    const receipt=restored.captureReceipt,originCapture={version:1,kind:'georgia-gallery-capture-origin-v1',receipt,
      receiptSha256:restored.captureReceiptSha256,prefixRawBytes:restored.gallerySourceFile.bytes,
      prefixRawSha256:restored.gallerySourceFile.sha256,prefixRecords:receipt.coverage?.attemptedRows};
    const origin=checkedGeorgiaGalleryCaptureOrigin(originCapture,{parent,targets:ordered}),filename=restored.gallerySourceFile.filename;
    const before=await fs.lstat(filename);need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1,'file');
    const sum=createHash('sha256'),checkpoints=new Map(origin.prefixChecks.map(value=>[value.records,value]));
    let pending=Buffer.alloc(0),bytes=0,records=0,requests=0;
    for await(const chunk of createReadStream(filename)){
      pending=Buffer.concat([pending,chunk]);let end;
      while((end=pending.indexOf(10))!==-1){
        need(end>0&&end<=32*1024**2&&pending[end-1]!==13&&records<origin.prefixRecords,'line');
        const line=new TextDecoder('utf-8',{fatal:true}).decode(pending.subarray(0,end));
        requests+=checkedRecord(JSON.parse(line),ordered[records++],receipt.outcomePolicy);
        sum.update(pending.subarray(0,end+1));bytes+=end+1;pending=pending.subarray(end+1);
        const checkpoint=checkpoints.get(records);
        if(checkpoint)need(checkpoint.bytes===bytes&&checkpoint.sha256===sum.copy().digest('hex')
          &&checkpoint.sourceRequests===requests,'ancestor_prefix');
        if(records%128===0){await guard();await onProgress({phase:'verify_gallery_capture_prefix',prefixRecords:records});}
      }
      need(pending.length<=32*1024**2,'line');
    }
    need(pending.length===0&&records===origin.prefixRecords&&requests===origin.inheritedSourceRequests
      &&bytes===origin.prefixRawBytes&&sum.digest('hex')===origin.prefixRawSha256
      &&sameStat(before,await fs.lstat(filename))&&digest(normalizedTargets(targets))===targetDigest,'prefix_binding');
    await guard();const result=freeze({gallerySourceFile:restored.gallerySourceFile,originCapture,
      inheritedSourceRequests:origin.inheritedSourceRequests,prefixRecords:origin.prefixRecords});
    verified.set(result,digest(result));return result;
  }catch(error){if(restored)await fs.rm(outputDirectory,{recursive:true,force:true});throw error;}
}

export function isVerifiedGeorgiaGalleryCapturePrefix(value){
  return object(value)&&verified.has(value)&&verified.get(value)===digest(value);
}

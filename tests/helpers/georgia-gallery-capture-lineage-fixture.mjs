import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {parserGenerationRoot} from '../../scripts/catalog-next/parser-market-private-storage.mjs';

const PART=8*1024**2;
export const galleryFixtureHash=value=>createHash('sha256').update(value).digest('hex');
export const galleryFixtureDigest=value=>galleryFixtureHash(JSON.stringify(value));
export const galleryFixtureOwner=runId=>({runId:String(runId),attempt:'1',revision:'e'.repeat(40)});
export const galleryFixturePolicy='photo-only-best-effort-http-v1';
export function galleryFixtureOrigin(capture){
  return {version:1,kind:'georgia-gallery-capture-origin-v1',receipt:structuredClone(capture.receipt),
    receiptSha256:capture.capture.manifestSha256,prefixRawBytes:capture.file.bytes,
    prefixRawSha256:capture.file.sha256,prefixRecords:capture.receipt.coverage.attemptedRows};
}
export function galleryFixtureRecord(target,index,{status=200,body='<html>explicit offline unknown page</html>',transportErrorCode}={}){
  const observedAt=new Date(Date.UTC(2026,11,8,10,0,index)).toISOString(),base={version:1,...target,observedAt};
  if(transportErrorCode)return {...base,errorCode:'gallery_transport_failed',transportErrorCode};
  const raw=Buffer.from(body);
  return {...base,responseUrl:target.sourceUrl,httpStatus:status,contentType:'text/html',
    body:{bytes:raw.length,sha256:galleryFixtureHash(raw),base64:raw.toString('base64')}};
}
/** Explicit offline bytes and immutable receipts. No production owner, source
 * request, credential, catalogue write or remote storage is used. */
export function galleryFixtureCapture({parent,targets,records,owner,sourceRows=targets.length,originCapture,
  completed=false,galleryCoverageComplete=false,raw,priorityOfferIds=[],objects=new Map()}={}){
  raw=raw??Buffer.from(records.map(row=>JSON.stringify(row)+'\n').join(''));
  const root=parserGenerationRoot('georgia',owner),parts=[];
  for(let offset=0;offset<raw.length;offset+=PART){
    const chunk=raw.subarray(offset,Math.min(offset+PART,raw.length)),bytes=gzipSync(chunk),sha256=galleryFixtureHash(bytes),
      key=root+'/files/GALLERY_SOURCE.ndjson/'+parts.length+'-'+sha256;
    parts.push({key,bytes:bytes.length,sha256,encoding:'gzip',rawBytes:chunk.length,rawSha256:galleryFixtureHash(chunk)});
    objects.set(key,bytes);
  }
  const file={name:'GALLERY_SOURCE.ndjson',bytes:raw.length,sha256:galleryFixtureHash(raw),parts},
    total=records.reduce((sum,row)=>sum+1+(row.attempts?.length??0),0),
    inherited=originCapture?(originCapture.receipt.totalSourceRequests??originCapture.receipt.sourceRequests):0,
    current=total-inherited;
  const receipt={version:1,kind:'georgia-private-gallery-capture-v1',market:'georgia',
    scope:'saved_autopapa_full_census_photos_only',sourceTransport:'pinned_reg_host',owner:structuredClone(owner),
    parent:structuredClone(parent),parentRows:sourceRows,census:targets.length,nonTargetRows:sourceRows-targets.length,
    completed,captureComplete:completed,fullCensus:completed,galleryCoverageComplete,transportCloseVerified:true,
    published:false,publicationAuthority:false,sourceRequests:current,hostSourceRequests:current,hostSessions:4,
    targetBindingsSha256:galleryFixtureDigest(targets),priorityOfferIds,
    ...(originCapture?{outcomePolicy:galleryFixturePolicy,originCapture:structuredClone(originCapture),
      currentSourceRequests:current,inheritedSourceRequests:inherited,totalSourceRequests:total,
      remainingTargetBindingsSha256:galleryFixtureDigest(targets.slice(originCapture.prefixRecords))}:{}),
    historicalFxRequests:0,officialFxRequests:0,liveCatalogWrites:0,pricingCalculations:0,generationWrites:0,
    marketStateWrites:0,hostCatalogRequests:0,otherMarketWrites:0,encyclopediaWrites:0,deletions:0,
    coverage:{attemptedRows:records.length,unattemptedRows:targets.length-records.length,verifiedGalleryRows:null},files:[file]};
  const capture={owner:structuredClone(owner),manifestSha256:'0'.repeat(64),rawJournalSha256:file.sha256,
    rawBytes:file.bytes,storedBytes:parts.reduce((sum,part)=>sum+part.bytes,0),parts:parts.length};
  const commitReceipt=()=>{const bytes=Buffer.from(JSON.stringify(receipt));capture.manifestSha256=galleryFixtureHash(bytes);objects.set(root+'/complete.json',bytes);};
  commitReceipt();
  return {receipt,capture,file,raw,objects,root,commitReceipt};
}

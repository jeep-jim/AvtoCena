import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createInterface} from 'node:readline';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createAndVerifyParserImmutable} from './parser-market-immutable-write.mjs';
import {historicalGeorgiaFxRequest,createGeorgiaHistoricalFx} from './georgia-presentation-fx.mjs';
import {AUTOPAPA_HEADERS} from './georgia-autopapa-html.mjs';
import {parseAutoPapaSavedGallery} from './georgia-autopapa-gallery.mjs';

const PART=8*1024*1024,MAX_BODY=4*1024*1024;
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_presentation_capture_'+code);};
const safe=error=>/^georgia_autopapa_gallery_[a-z_]+$/.test(error?.message??'')?error.message:'gallery_unverified';
const verifiedJournals=new WeakSet();
const savedAccessRefusals=new WeakMap();
const verifiedAccessRefusals=new WeakSet();
const galleryCaptureFailures=new WeakMap();
const freeze=value=>{if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
/** Only this capture's durably retained refusal can supply the already
 * verified historical comparison to the independent price-only completion. */
export function georgiaSavedGalleryAccessRefusal(error){return savedAccessRefusals.get(error)??null;}
export function isVerifiedGeorgiaGalleryAccessRefusal(proof){return verifiedAccessRefusals.has(proof);}
/** A failed census is evidence of incomplete capture, never publication authority. */
export function georgiaGalleryCaptureFailure(error){return galleryCaptureFailures.get(error)??null;}
export const GEORGIA_GALLERY_CONCURRENCY=4;
const QUEUE_SHA='f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4';
const QUEUE_DELAYS=[30000,90000,300000,600000];
export function exactGeorgiaGalleryQueueResponse(record){
  return record?.httpStatus===503&&record.contentType?.split(';')[0].trim().toLowerCase()==='text/html'
    &&record.body?.bytes===189&&record.body.sha256===QUEUE_SHA;
}

export function checkedGeorgiaGalleryTarget(row){
  need(row?.sourceId==='autopapa_georgia_open'&&/^[1-9]\d*$/.test(row.sourceOfferId??'')
    &&row.id===hash(row.sourceId+':'+row.sourceOfferId).slice(0,24),'identity');
  const sourceUrl=row.operational?.sourceUrl??row.sourceUrl;let url;
  try{url=new URL(sourceUrl);}catch{throw Error('georgia_presentation_capture_url');}
  const match=/^\/en\/usd\/[^/]+\/[^/]+\/([1-9]\d{4,31})\/?$/.exec(url.pathname);
  need(url.protocol==='https:'&&url.hostname==='autopapa.ge'&&!url.port&&!url.username&&!url.password&&!url.search&&!url.hash
    &&url.href===sourceUrl&&match?.[1]===row.sourceOfferId,'url');
  return {sourceOfferId:row.sourceOfferId,offerId:row.id,sourceUrl};
}

async function readResponse(response,limit){
  const chunks=[];let bytes=0;
  for await(const chunk of response.body??[]){bytes+=chunk.byteLength;need(bytes<=limit,'body_size');chunks.push(Buffer.from(chunk));}
  return Buffer.concat(chunks,bytes);
}

export async function captureGeorgiaHistoricalComparison({currentFxBatch,directory,assertAuthority=async()=>{},
  request=fetch,now=()=>new Date().toISOString()}){
  need(path.isAbsolute(directory),'configuration');await assertAuthority();
  const fxRequest=historicalGeorgiaFxRequest(currentFxBatch),observedAt=now();
  const response=await request(fxRequest.requestUrl,{method:'GET',headers:{accept:'application/xml,text/xml,*/*','user-agent':'AvtoCenaCatalog/1.0'},
    redirect:'error',credentials:'omit',signal:AbortSignal.timeout(25000)});
  need(!response.redirected,'fx_redirect');const bytes=await readResponse(response,1024*1024);
  await fs.writeFile(path.join(directory,'historical-cbr.xml'),bytes,{flag:'wx',mode:0o600});
  const historicalFx=createGeorgiaHistoricalFx({currentFxBatch,...fxRequest,responseUrl:response.url,httpStatus:response.status,
    contentType:response.headers.get('content-type')??'',observedAt,bytes});
  return {historicalFx,historicalFxRequests:1,sourceRequests:0};
}

/** The journal uses the exact private-generation part format. Complete raw
 * chunks are persisted and read back during capture; parsing starts only after
 * the final chunk is durable. Later savePrivateParserGeneration reuses exactly
 * these immutable bytes, rather than introducing a second source namespace. */
async function openJournal({filename,storage,assertAuthority}){
  const handle=await fs.open(filename,'wx',0o600),sum=createHash('sha256');
  let pending=Buffer.alloc(0),index=0,total=0,finished=false;const parts=[];
  async function save(raw){
    await assertAuthority();const packed=gzipSync(raw,{level:6}),encoding=packed.length<raw.length?'gzip':'identity';
    const bytes=encoding==='gzip'?packed:raw,sha256=hash(bytes),key=storage.root+'/files/GALLERY_SOURCE.ndjson/'+index+'-'+sha256;
    const result=await createAndVerifyParserImmutable({market:'georgia',key,bytes,assertAuthority,
      storage:{read:async name=>{try{return (await storage.getBinary(name)).data;}catch(error){if(error.message==='parser_private_read_missing')return null;throw error;}},
        create:(name,body,condition)=>storage.putBinary(name,body,'application/octet-stream',condition)}});
    need(Buffer.isBuffer(result.data)&&hash(result.data)===sha256,'part_readback');
    const decoded=encoding==='gzip'?gunzipSync(result.data,{maxOutputLength:PART}):result.data;
    need(decoded.equals(raw),'part_decoded_readback');parts.push({key,bytes:bytes.length,sha256,encoding,rawBytes:raw.length,rawSha256:hash(raw)});index++;
  }
  return {async append(record){
    need(!finished,'journal_closed');const bytes=Buffer.from(JSON.stringify(record)+'\n');await handle.writeFile(bytes);sum.update(bytes);total+=bytes.length;
    pending=Buffer.concat([pending,bytes]);while(pending.length>=PART){await save(pending.subarray(0,PART));pending=Buffer.from(pending.subarray(PART));}
  },async finish(){
    need(!finished,'journal_closed');finished=true;try{if(pending.length)await save(pending);await handle.sync();}finally{await handle.close();}
    const result={filename,name:'GALLERY_SOURCE.ndjson',bytes:total,sha256:sum.digest('hex'),parts,durableReadbackVerified:true};
    verifiedJournals.add(result);return result;
  }};
}

export async function captureGeorgiaPresentationSources({offers,currentFxBatch,directory,storage,assertAuthority=async()=>{},
  request=fetch,now=()=>new Date().toISOString(),onProgress=async()=>{},sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
  need(path.isAbsolute(directory)&&Array.isArray(offers),'configuration');
  const targets=checkedTargets(offers);
  // The established presentation path still verifies one historical quote.
  const {historicalFx}=await captureGeorgiaHistoricalComparison({currentFxBatch,directory,assertAuthority,request,now});
  return captureGalleryCensus({targets,directory,storage,assertAuthority,request,now,onProgress,sleep,
    historicalFx,historicalFxRequests:1,stopOnChallenge:false});
}

function checkedTargets(offers){
  const targets=offers.filter(row=>row.sourceId==='autopapa_georgia_open').map(checkedGeorgiaGalleryTarget);
  need(new Set(targets.map(row=>row.offerId)).size===targets.length&&targets.length>0,'census');
  return targets;
}

/** Capture every saved AutoPapa identity without requesting a rate or changing
 * any prepared data. The same immutable raw journal and parser authority are
 * used by the established path. A failed census stays incomplete; it cannot
 * authorize independent price completion or a replacement catalog. */
export async function captureGeorgiaGallerySources({offers,directory,storage,assertAuthority=async()=>{},
  request=fetch,now=()=>new Date().toISOString(),onProgress=async()=>{},sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
  need(path.isAbsolute(directory)&&Array.isArray(offers),'configuration');
  return captureGalleryCensus({targets:checkedTargets(offers),directory,storage,assertAuthority,request,now,onProgress,sleep,
    historicalFx:null,historicalFxRequests:0,stopOnChallenge:true});
}
function accessChallenge(bytes){
  const html=bytes.toString('utf8');
  const title=/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html)?.[1]??'';
  return /just a moment|access denied|captcha|security check|verify (?:you|that)/i.test(title)
    || /<form\b[^>]*\bid\s*=\s*["']challenge-form["']/i.test(html);
}
async function captureGalleryCensus({targets,directory,storage,assertAuthority,request,now,onProgress,sleep,
  historicalFx,historicalFxRequests,stopOnChallenge}){
  const filename=path.join(directory,'GALLERY_SOURCE.ndjson'),journal=await openJournal({filename,storage,assertAuthority});
  const progress={requests:0,completed:0,http200:0,unavailable:0},httpStatuses={};let failure,rawFile,attemptedRows=0,refusedRows=0,challengeRows=0,otherFailure=false;
  try{
    for(let offset=0;offset<targets.length;offset+=GEORGIA_GALLERY_CONCURRENCY){
      await assertAuthority();const batch=targets.slice(offset,offset+GEORGIA_GALLERY_CONCURRENCY);let stopBatch=false;
      const responses=await Promise.all(batch.map(async target=>{
        const attempts=[];
        const observed=(observation,prior)=>({version:1,...target,...observation,...(prior.length?{attempts:prior}:{})});
        for(;;){
          if(stopOnChallenge&&stopBatch&&attempts.length)return observed(attempts.at(-1),attempts.slice(0,-1));
          const observedAt=now();progress.requests++;let observation;
          try{
            const response=await request(target.sourceUrl,{method:'GET',headers:AUTOPAPA_HEADERS,redirect:'error',credentials:'omit',signal:AbortSignal.timeout(25000)});
            need(!response.redirected&&response.url===target.sourceUrl,'redirect');const bytes=await readResponse(response,MAX_BODY);
            observation={observedAt,responseUrl:response.url,httpStatus:response.status,
              contentType:response.headers.get('content-type')??'',body:{bytes:bytes.length,sha256:hash(bytes),base64:bytes.toString('base64')},
              ...(stopOnChallenge&&response.status===200&&accessChallenge(bytes)?{errorCode:'gallery_access_challenge'}:{})};
          }catch(error){return {version:1,...target,observedAt,errorCode:'gallery_transport_failed',...(attempts.length?{attempts}:{})};}
          if(stopOnChallenge&&([401,403,429].includes(observation.httpStatus)||observation.errorCode==='gallery_access_challenge'))stopBatch=true;
          // Reuse the already-reviewed exact queue-full profile. A refusal,
          // generic 503, 429 or changed body never becomes retry authority.
          if(!exactGeorgiaGalleryQueueResponse(observation)||attempts.length>=QUEUE_DELAYS.length||stopOnChallenge&&stopBatch)
            return observed(observation,attempts);
          const delay=QUEUE_DELAYS[attempts.length];attempts.push(observation);
          for(let waited=0;waited<delay;waited+=30000){
            if(stopOnChallenge&&stopBatch)return observed(observation,attempts.slice(0,-1));
            await onProgress({phase:'georgia_gallery_queue_wait',...progress,total:targets.length});
            await sleep(Math.min(30000,delay-waited));await assertAuthority();
          }
        }
      }));
      for(const record of responses){
        await journal.append(record);attemptedRows++;
        if(Number.isInteger(record.httpStatus))httpStatuses[record.httpStatus]=(httpStatuses[record.httpStatus]??0)+1;
        if(record.errorCode==='gallery_access_challenge')challengeRows++;
        if(record.httpStatus===200&&record.errorCode!=='gallery_access_challenge'){progress.http200++;progress.completed++;}
        else if([404,410].includes(record.httpStatus)){progress.unavailable++;progress.completed++;}
        else{
          if([401,403].includes(record.httpStatus))refusedRows++;else otherFailure=true;
          failure??=Error(record.errorCode==='gallery_access_challenge'?'georgia_presentation_capture_challenge':
            record.errorCode?'georgia_presentation_capture_transport':'georgia_presentation_capture_http_status');
        }
      }
      if(progress.requests%100===0||offset+batch.length===targets.length)await onProgress({phase:'georgia_gallery_capture',...progress,total:targets.length});
      // Explicit denial/rate limits and unknown failures stop the batch; the
      // remaining IDs are not silently treated as empty or absent inventory.
      if(failure)throw failure;
    }
  }catch(error){failure=error;}finally{rawFile=await journal.finish();}
  if(failure){
    galleryCaptureFailures.set(failure,freeze({kind:'georgia-incomplete-gallery-capture-v1',census:targets.length,
      attemptedRows,refusedRows,unattemptedRows:targets.length-attemptedRows,sourceRequests:progress.requests,
      historicalFxRequests,gallerySourceFile:rawFile,progress:{...progress},httpStatuses,challengeRows,completed:false}));
    if(historicalFxRequests===1&&failure.message==='georgia_presentation_capture_http_status'&&refusedRows>0&&!otherFailure){
      const proof=freeze({kind:'georgia-saved-gallery-access-refusal-v1',
        census:targets.length,attemptedRows,refusedRows,unattemptedRows:targets.length-attemptedRows,
        sourceRequests:progress.requests,historicalFxRequests:1,historicalFx:structuredClone(historicalFx),
        gallerySourceFile:rawFile});
      verifiedAccessRefusals.add(proof);savedAccessRefusals.set(failure,proof);
    }
    throw failure;
  }
  need(progress.completed===targets.length,'incomplete');await assertAuthority();
  return {gallerySourceFile:rawFile,historicalFx,census:targets.length,sourceRequests:progress.requests,historicalFxRequests,progress};
}

export async function* verifiedGeorgiaGalleryRecords(gallerySourceFile){
  need(gallerySourceFile?.durableReadbackVerified===true&&verifiedJournals.has(gallerySourceFile),'journal_authority');
  const sum=createHash('sha256');let bytes=0;
  for await(const chunk of createReadStream(gallerySourceFile.filename)){sum.update(chunk);bytes+=chunk.length;}
  need(bytes===gallerySourceFile.bytes&&sum.digest('hex')===gallerySourceFile.sha256,'journal_hash');
  for await(const line of createInterface({input:createReadStream(gallerySourceFile.filename),crlfDelay:Infinity})){
    const record=JSON.parse(line);need(record.version===1&&record.body&&[200,404,410].includes(record.httpStatus),'record');
    const raw=Buffer.from(record.body.base64,'base64');need(raw.toString('base64')===record.body.base64
      &&raw.length===record.body.bytes&&hash(raw)===record.body.sha256,'record_hash');
    let gallery=null,errorCode=null;
    if(record.httpStatus===200){
      try{gallery=parseAutoPapaSavedGallery({...record,bytes:raw,expectedBytes:raw.length,expectedSha256:record.body.sha256});}
      catch(error){errorCode=safe(error);}
    }else errorCode='gallery_source_unavailable';
    const {base64:_,...body}=record.body;
    yield {...record,body,gallery,errorCode};
  }
}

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
const filteredJournals=new WeakSet();
const journalOutcomePolicies=new WeakMap();
const journalInheritedRows=new WeakMap();
const savedAccessRefusals=new WeakMap();
const verifiedSelections=new WeakSet();
export function isVerifiedGeorgiaGallerySelection(value){return verifiedSelections.has(value);}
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
export const GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY='photo-only-best-effort-http-v1';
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
  const appendBytes=async bytes=>{
    need(!finished&&bytes instanceof Uint8Array,'journal_closed');await handle.writeFile(bytes);sum.update(bytes);total+=bytes.length;
    pending=Buffer.concat([pending,bytes]);while(pending.length>=PART){await save(pending.subarray(0,PART));pending=Buffer.from(pending.subarray(PART));}
  };
  return {append:record=>appendBytes(Buffer.from(JSON.stringify(record)+'\n')),appendBytes,async finish(){
    need(!finished,'journal_closed');finished=true;try{if(pending.length)await save(pending);await handle.sync();}finally{await handle.close();}
    const result={filename,name:'GALLERY_SOURCE.ndjson',bytes:total,sha256:sum.digest('hex'),parts,durableReadbackVerified:true};
    verifiedJournals.add(result);return result;
  }};
}

export async function captureGeorgiaPresentationSources({offers,reuseIds,excludeUnverifiedGalleries=false,currentFxBatch,directory,storage,assertAuthority=async()=>{},
  request=fetch,now=()=>new Date().toISOString(),onProgress=async()=>{},sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
  need(path.isAbsolute(directory)&&Array.isArray(offers),'configuration');
  const targets=checkedTargets(offers);
  // The established presentation path still verifies one historical quote.
  const {historicalFx}=await captureGeorgiaHistoricalComparison({currentFxBatch,directory,assertAuthority,request,now});
  const selected=reuseIds?targets.filter(row=>!reuseIds.has(row.offerId)):targets;
  need(selected.length>0&&(!reuseIds||excludeUnverifiedGalleries&&targets.length===selected.length+reuseIds.size),'selection');
  return captureGalleryCensus({targets:selected,census:targets.length,directory,storage,assertAuthority,request,now,onProgress,sleep,
    historicalFx,historicalFxRequests:1,excludeUnverifiedGalleries});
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
  request=fetch,now=()=>new Date().toISOString(),onProgress=async()=>{},sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
  outcomePolicy,inheritedPrefix,transportIsOperational,requestBatch,canContinueCapture}={}){
  need(path.isAbsolute(directory)&&Array.isArray(offers),'configuration');
  need(outcomePolicy===undefined||outcomePolicy===GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY,'outcome_policy');
  need(inheritedPrefix===undefined||outcomePolicy===GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY,'prefix_policy');
  need(transportIsOperational===undefined||outcomePolicy===GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY
    &&typeof transportIsOperational==='function','transport_policy');
  need(requestBatch===undefined||outcomePolicy===GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY&&typeof requestBatch==='function','batch_policy');
  need(canContinueCapture===undefined||outcomePolicy===GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY&&typeof canContinueCapture==='function','deadline_policy');
  return captureGalleryCensus({targets:checkedTargets(offers),directory,storage,assertAuthority,request,now,onProgress,sleep,
    historicalFx:null,historicalFxRequests:0,outcomePolicy,inheritedPrefix,transportIsOperational,requestBatch,canContinueCapture});
}
export function isGeorgiaGalleryAccessChallenge(bytes){
  const html=bytes.toString('utf8');
  const title=/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html)?.[1]??'';
  return /just a moment|access denied|^\s*access check\s*$|captcha|security check|verify (?:you|that)/i.test(title)
    || /<form\b[^>]*\bid\s*=\s*["']challenge-form["']/i.test(html);
}
const canonicalTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const sameFile=(a,b)=>['dev','ino','size','mtimeMs','ctimeMs'].every(key=>a[key]===b[key]);
function checkedRawBody(record){
  need(record?.body&&Number.isSafeInteger(record.body.bytes)&&record.body.bytes>=0&&record.body.bytes<=MAX_BODY
    &&typeof record.body.base64==='string','record');
  const raw=Buffer.from(record.body.base64,'base64');
  need(raw.toString('base64')===record.body.base64&&raw.length===record.body.bytes&&hash(raw)===record.body.sha256,'record_hash');
  return raw;
}
/** Prefix identity and raw bytes are rechecked locally before source transport.
 * Native continuation separately supplies the branded private receipt proof.
 * Copying raw bytes retains every prior observation time and serialized row. */
async function checkedInheritedPrefix(prefix,targets){
  if(prefix===undefined)return null;
  const file=prefix?.gallerySourceFile,origin=prefix?.originCapture,count=prefix?.prefixRecords;
  need(file?.durableReadbackVerified===true&&path.isAbsolute(file.filename)&&path.normalize(file.filename)===file.filename
    &&Number.isSafeInteger(count)&&count>0&&count<targets.length&&origin?.prefixRecords===count
    &&origin.prefixRawBytes===file.bytes&&origin.prefixRawSha256===file.sha256
    &&hash(JSON.stringify(origin.receipt))===origin.receiptSha256
    &&origin.receipt.coverage?.attemptedRows===count&&(origin.receipt.totalSourceRequests??origin.receipt.sourceRequests)===prefix.inheritedSourceRequests
    &&Number.isSafeInteger(prefix.inheritedSourceRequests)&&prefix.inheritedSourceRequests>=count,'prefix_descriptor');
  const before=await fs.lstat(file.filename);need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size===file.bytes,'prefix_file');
  const sum=createHash('sha256'),input=createReadStream(file.filename),records=[];let bytes=0,last=-1,requests=0;
  input.on('data',chunk=>{sum.update(chunk);bytes+=chunk.length;last=chunk.at(-1);});
  for await(const line of createInterface({input,crlfDelay:Infinity})){
    need(line.length>0&&line.length<=2*MAX_BODY,'prefix_line');const row=JSON.parse(line),target=targets[records.length];
    need(target&&row.version===1&&row.offerId===target.offerId&&row.sourceOfferId===target.sourceOfferId
      &&row.sourceUrl===target.sourceUrl&&canonicalTime(row.observedAt),'prefix_record');
    const failedTransport=row.errorCode==='gallery_transport_failed';
    if(failedTransport)need(row.httpStatus===undefined&&row.body===undefined&&row.responseUrl===undefined
      &&[undefined,'georgia_gallery_capture_host_request_failed','unrecoverable_transport'].includes(row.transportErrorCode),'prefix_transport');
    else{
      need(row.responseUrl===target.sourceUrl&&Number.isInteger(row.httpStatus)&&row.httpStatus>=100&&row.httpStatus<=599&&!row.errorCode,'prefix_record');
      const raw=checkedRawBody(row);need(![401,403,429].includes(row.httpStatus)&&!(row.httpStatus===200&&isGeorgiaGalleryAccessChallenge(raw)),'prefix_refused');
    }
    const attempts=row.attempts??[];need(Array.isArray(attempts)&&attempts.length<=QUEUE_DELAYS.length,'prefix_attempts');
    for(const attempt of attempts){checkedRawBody(attempt);need(exactGeorgiaGalleryQueueResponse(attempt)
      &&attempt.responseUrl===target.sourceUrl&&canonicalTime(attempt.observedAt),'prefix_attempt');}
    requests+=1+attempts.length;records.push(failedTransport?{errorCode:row.errorCode,transportErrorCode:row.transportErrorCode}:{httpStatus:row.httpStatus});
  }
  need(bytes===file.bytes&&last===10&&sum.digest('hex')===file.sha256&&records.length===count
    &&requests===prefix.inheritedSourceRequests&&sameFile(before,await fs.lstat(file.filename)),'prefix_binding');
  return {file,before,records,sourceRequests:requests};
}
async function captureGalleryCensus({targets,census=targets.length,directory,storage,assertAuthority,request,now,onProgress,sleep,
  historicalFx,historicalFxRequests,excludeUnverifiedGalleries=false,outcomePolicy,inheritedPrefix,transportIsOperational,requestBatch,canContinueCapture}){
  const bestEffort=outcomePolicy===GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY;
  need(!bestEffort||historicalFxRequests===0&&historicalFx===null,'outcome_scope');
  const prefix=await checkedInheritedPrefix(inheritedPrefix,targets);
  const filename=path.join(directory,'GALLERY_SOURCE.ndjson'),journal=await openJournal({filename,storage,assertAuthority});
  const progress={requests:0,completed:0,http200:0,unavailable:0,...(bestEffort?{httpUnverified:0,transportFailed:0}: {})},httpStatuses={};
  let failure,rawFile,attemptedRows=0,refusedRows=0,challengeRows=0,otherFailure=false,prefixRecords=0,inheritedSourceRequests=0;
  const operational=async()=>transportIsOperational===undefined?true:await transportIsOperational()===true;
  const withinBudget=()=>canContinueCapture===undefined||canContinueCapture()===true;
  const issueBatch=async selected=>{
    need(withinBudget(),'source_deadline');
    const requests=selected.map(target=>({url:target.sourceUrl,options:{method:'GET',headers:AUTOPAPA_HEADERS,
      redirect:'error',credentials:'omit',signal:AbortSignal.timeout(25000)}}));
    const pending=await requestBatch(requests);
    need(Array.isArray(pending)&&pending.length===selected.length,'batch_result');
    // The native boundary has already authorized and synchronously dispatched
    // this whole batch. A rejected preflight creates neither a count nor a row.
    progress.requests+=selected.length;
    return pending.map(value=>Promise.resolve(value).then(response=>({response}),error=>({error})));
  };
  const account=(record,transportOperational=true,inherited=false)=>{
    attemptedRows++;
    if(Number.isInteger(record.httpStatus))httpStatuses[record.httpStatus]=(httpStatuses[record.httpStatus]??0)+1;
    if(record.errorCode==='gallery_access_challenge')challengeRows++;
    if(bestEffort&&record.errorCode==='gallery_transport_failed')progress.transportFailed++;
    if(record.httpStatus===200&&record.errorCode!=='gallery_access_challenge'){progress.http200++;progress.completed++;}
    else if([404,410].includes(record.httpStatus)){progress.unavailable++;progress.completed++;}
    else if((bestEffort||excludeUnverifiedGalleries)&&Number.isInteger(record.httpStatus)&&record.httpStatus>=100&&record.httpStatus<=599
      &&![401,403,429].includes(record.httpStatus)&&!record.errorCode){progress.httpUnverified++;progress.completed++;}
    else if(bestEffort&&record.errorCode==='gallery_transport_failed'
      &&(inherited||record.transportErrorCode==='georgia_gallery_capture_host_request_failed'&&transportIsOperational!==undefined&&transportOperational)){
      progress.completed++;
    }else{
      if([401,403].includes(record.httpStatus)||excludeUnverifiedGalleries&&
        (record.httpStatus===429||record.errorCode==='gallery_access_challenge'))refusedRows++;else otherFailure=true;
      failure??=Error(record.errorCode==='gallery_access_challenge'?'georgia_presentation_capture_challenge':
        record.errorCode?'georgia_presentation_capture_transport':'georgia_presentation_capture_http_status');
    }
  };
  try{
    if(prefix){
      await assertAuthority();const sum=createHash('sha256');let bytes=0;
      for await(const chunk of createReadStream(prefix.file.filename)){sum.update(chunk);bytes+=chunk.length;await journal.appendBytes(chunk);}
      need(bytes===prefix.file.bytes&&sum.digest('hex')===prefix.file.sha256
        &&sameFile(prefix.before,await fs.lstat(prefix.file.filename)),'prefix_changed');
      for(const record of prefix.records)account(record,true,true);
      prefixRecords=prefix.records.length;inheritedSourceRequests=prefix.sourceRequests;
      await onProgress({phase:'georgia_gallery_prefix_retained',...progress,inheritedRows:prefixRecords,total:targets.length});
    }
    for(let offset=prefixRecords;offset<targets.length;offset+=GEORGIA_GALLERY_CONCURRENCY){
      await assertAuthority();need(!bestEffort||await operational(),'transport_unavailable');
      need(!bestEffort||withinBudget(),'source_deadline');
      const batch=targets.slice(offset,offset+GEORGIA_GALLERY_CONCURRENCY);let stopBatch=false;
      const initial=requestBatch?await issueBatch(batch):null;
      const responses=await Promise.all(batch.map(async(target,index)=>{
        const attempts=[];
        const observed=(observation,prior)=>({version:1,...target,...observation,...(prior.length?{attempts:prior}:{})});
        for(;;){
          if(stopBatch&&attempts.length)return observed(attempts.at(-1),attempts.slice(0,-1));
          const observedAt=now();let observation,pending;
          if(requestBatch){
            if(attempts.length===0)pending=initial[index];
            else try{[pending]=await issueBatch([target]);}
            catch(error){failure??=error;stopBatch=true;return observed(attempts.at(-1),attempts.slice(0,-1));}
          }else progress.requests++;
          try{
            const outcome=requestBatch?await pending:null;
            if(outcome?.error)throw outcome.error;
            const response=requestBatch?outcome.response:await request(target.sourceUrl,{method:'GET',headers:AUTOPAPA_HEADERS,redirect:'error',credentials:'omit',signal:AbortSignal.timeout(25000)});
            need(!response.redirected&&response.url===target.sourceUrl,'redirect');const bytes=await readResponse(response,MAX_BODY);
            observation={observedAt,responseUrl:response.url,httpStatus:response.status,
              contentType:response.headers.get('content-type')??'',body:{bytes:bytes.length,sha256:hash(bytes),base64:bytes.toString('base64')},
              ...(response.status===200&&isGeorgiaGalleryAccessChallenge(bytes)?{errorCode:'gallery_access_challenge'}:{})};
          }catch(error){return {version:1,...target,observedAt,errorCode:'gallery_transport_failed',
            ...(bestEffort?{transportErrorCode:error?.message==='georgia_gallery_capture_host_request_failed'
              ?error.message:'unrecoverable_transport'}:{}),...(attempts.length?{attempts}:{})};}
          if([401,403,429].includes(observation.httpStatus)||observation.errorCode==='gallery_access_challenge')stopBatch=true;
          if(!exactGeorgiaGalleryQueueResponse(observation)||attempts.length>=QUEUE_DELAYS.length||stopBatch)
            return observed(observation,attempts);
          const delay=QUEUE_DELAYS[attempts.length];attempts.push(observation);
          for(let waited=0;waited<delay;waited+=30000){
            if(bestEffort&&!withinBudget()){failure??=Error('georgia_presentation_capture_source_deadline');stopBatch=true;}
            if(stopBatch)return observed(observation,attempts.slice(0,-1));
            await onProgress({phase:'georgia_gallery_queue_wait',...progress,total:targets.length});
            await sleep(Math.min(30000,delay-waited));await assertAuthority();
          }
        }
      }));
      const transportOperational=!bestEffort||await operational();
      for(const record of responses){await journal.append(record);account(record,transportOperational);}
      if(challengeRows&&failure?.message==='georgia_presentation_capture_http_status')
        failure=Error('georgia_presentation_capture_challenge');
      if(!transportOperational)failure??=Error('georgia_presentation_capture_transport_unavailable');
      if(progress.requests%100===0||offset+batch.length===targets.length)await onProgress({phase:'georgia_gallery_capture',...progress,total:targets.length});
      if(failure)throw failure;
    }
  }catch(error){failure=error;}finally{
    rawFile=await journal.finish();if(excludeUnverifiedGalleries)filteredJournals.add(rawFile);journalOutcomePolicies.set(rawFile,outcomePolicy??null);journalInheritedRows.set(rawFile,prefixRecords);
  }
  const continuation=bestEffort?{outcomePolicy,prefixRecords,inheritedSourceRequests,totalSourceRequests:inheritedSourceRequests+progress.requests}:{};
  if(failure){
    galleryCaptureFailures.set(failure,freeze({kind:'georgia-incomplete-gallery-capture-v1',census:targets.length,
      attemptedRows,refusedRows,unattemptedRows:targets.length-attemptedRows,sourceRequests:progress.requests,
      historicalFxRequests,gallerySourceFile:rawFile,progress:{...progress},httpStatuses,challengeRows,completed:false,...continuation}));
    if(historicalFxRequests===1&&(failure.message==='georgia_presentation_capture_http_status'
       ||excludeUnverifiedGalleries&&failure.message==='georgia_presentation_capture_challenge')&&refusedRows>0&&!otherFailure){
      const proof=freeze({kind:'georgia-saved-gallery-access-refusal-v1',
        census,attemptedRows,refusedRows,unattemptedRows:census-attemptedRows,
        ...(excludeUnverifiedGalleries?{filterUnverified:true}:{}),
        sourceRequests:progress.requests,historicalFxRequests:1,historicalFx:structuredClone(historicalFx),gallerySourceFile:rawFile});
      verifiedAccessRefusals.add(proof);savedAccessRefusals.set(failure,proof);
    }
    throw failure;
  }
  need(progress.completed===targets.length,'incomplete');await assertAuthority();
  if(census>targets.length){
    need(excludeUnverifiedGalleries&&historicalFxRequests===1&&attemptedRows===targets.length&&!refusedRows,'selection');
    const proof=freeze({kind:'georgia-saved-gallery-selection-v1',census,attemptedRows,refusedRows,
      unattemptedRows:census-attemptedRows,filterUnverified:true,sourceRequests:progress.requests,
      historicalFxRequests,historicalFx:structuredClone(historicalFx),gallerySourceFile:rawFile});
    verifiedSelections.add(proof);return proof;
  }
  return {gallerySourceFile:rawFile,historicalFx,census:targets.length,sourceRequests:progress.requests,historicalFxRequests,progress,...continuation};
}

export async function* verifiedGeorgiaGalleryRecords(gallerySourceFile,{outcomePolicy}={}){
  need(gallerySourceFile?.durableReadbackVerified===true&&verifiedJournals.has(gallerySourceFile),'journal_authority');
  const bestEffort=outcomePolicy===GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY;
  need((outcomePolicy===undefined||bestEffort)&&(journalOutcomePolicies.get(gallerySourceFile)??null)===(outcomePolicy??null),'journal_policy');
  const sum=createHash('sha256');let bytes=0;
  for await(const chunk of createReadStream(gallerySourceFile.filename)){sum.update(chunk);bytes+=chunk.length;}
  need(bytes===gallerySourceFile.bytes&&sum.digest('hex')===gallerySourceFile.sha256,'journal_hash');
  let recordIndex=0;
  for await(const line of createInterface({input:createReadStream(gallerySourceFile.filename),crlfDelay:Infinity})){
    const record=JSON.parse(line),inherited=recordIndex++<(journalInheritedRows.get(gallerySourceFile)??0);
    if(bestEffort&&record.errorCode==='gallery_transport_failed'){
      need(record.version===1&&record.body===undefined&&record.httpStatus===undefined
        &&(record.transportErrorCode==='georgia_gallery_capture_host_request_failed'
          ||inherited&&[undefined,'unrecoverable_transport'].includes(record.transportErrorCode)),'record');
      yield {...record,body:null,gallery:null};continue;
    }
    need(record.version===1&&record.body&&(bestEffort||filteredJournals.has(gallerySourceFile)?Number.isInteger(record.httpStatus)&&record.httpStatus>=100&&record.httpStatus<=599
      &&![401,403,429].includes(record.httpStatus)&&record.errorCode===undefined:[200,404,410].includes(record.httpStatus)),'record');
    const raw=checkedRawBody(record);let gallery=null,errorCode=null;
    // An incomplete capture may be inspected, never upgraded to verified
    // photos just because the access page also contains valid listing HTML.
    if(record.httpStatus===200&&(record.errorCode==='gallery_access_challenge'||isGeorgiaGalleryAccessChallenge(raw))){
      errorCode='georgia_autopapa_gallery_challenge';
    }else if(record.httpStatus===200){
      try{gallery=parseAutoPapaSavedGallery({...record,bytes:raw,expectedBytes:raw.length,expectedSha256:record.body.sha256});}
      catch(error){errorCode=safe(error);}
    }else errorCode=[404,410].includes(record.httpStatus)?'gallery_source_unavailable':'gallery_http_unverified';
    const {base64:_,...body}=record.body;
    yield {...record,body,gallery,errorCode};
  }
}

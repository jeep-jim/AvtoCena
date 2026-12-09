// Source-only K1a adapter. It has no CLI, credentials, default transport,
// publisher, state writer or dependency on another market's source.
import {autoApiPage} from '../lib/auto-api-mobilede-client.mjs';
import {safeEuropeStorageDiagnostic,safeEuropeImmutableDiagnostic} from './europe-immutable-write.mjs';
import {
  EUROPE_SOURCE_SCOPE, requireEuropeSource as need, europeSourceBytes,
  europeSourceDigest as digest, europeSourceTimestamp as timestamp,
  europeSourcePositiveInteger as positive, readEuropeSourceJson,
  validateEuropeSourceIdentity, validateEuropeSourceRecord, europeSourceRoot, europeSourceKey,
} from './europe-contract.mjs';

const own = (value,key) => Object.hasOwn(value,key);
const equal = (a,b) => a!==null&&b!==null&&a.equals(b);
function copyDiagnostics(error,cause) {
  const storage = safeEuropeStorageDiagnostic(cause?.storageDiagnostic),immutable = safeEuropeImmutableDiagnostic(cause?.immutableDiagnostic);
  if (storage) Object.defineProperty(error,'storageDiagnostic',{value:storage,enumerable:true});
  if (immutable) Object.defineProperty(error,'immutableDiagnostic',{value:immutable,enumerable:true});
  return error;
}
async function call(code,fn) {
  try { return await fn(); } catch (error) { throw copyDiagnostics(Error('europe_source_'+code),error); }
}
function clock(now) {
  need(typeof now==='function','clock_required');
  let last=-Infinity;
  return ()=>{
    let value;try { value=now(); } catch { throw Error('europe_source_clock_failed'); }
    const ms=timestamp(value);need(ms>=last,'clock_backwards');last=ms;
    return {iso:value,ms};
  };
}
function storageContract(storage,writable=false) {
  need(storage&&typeof storage.read==='function'&&typeof storage.list==='function'
    &&(!writable||typeof storage.create==='function'),'storage_required');
  return storage;
}
async function read(storage,key) {
  const bytes=await call('read_failed',()=>storage.read(key));
  need(bytes===null||bytes instanceof Uint8Array,'read_bytes');
  return bytes===null?null:Buffer.from(bytes);
}
async function createAndReadBack(storage,key,bytes) {
  // A lost acknowledgement is resolved only by the exact stored bytes. Even a
  // reported success is read back; a missing/conflicting result is never retried.
  let writeError,writeAcknowledged=false;
  try { await storage.create(key,Buffer.from(bytes),{ifNoneMatch:'*'}); writeAcknowledged=true; } catch (error) { writeError=error; }
  const stop=(code,readback,cause)=>{
    const original=safeEuropeStorageDiagnostic(writeError?.storageDiagnostic);
    const error=Error('europe_source_'+code),diagnostic=safeEuropeStorageDiagnostic(cause?.storageDiagnostic)??original;
    if(diagnostic)Object.defineProperty(error,'storageDiagnostic',{value:diagnostic,enumerable:true});
    Object.defineProperty(error,'immutableDiagnostic',{value:Object.freeze({phase:readback==='failed'?'readback':'create',
      writeAttempts:1,readbacks:1,writeAcknowledged,readback,
      ...(original?.httpStatus===undefined?{}:{writeHttpStatus:original.httpStatus}),
      ...(original?.transportCode===undefined?{}:{writeTransportCode:original.transportCode})}),enumerable:true});
    throw error;
  };
  let actual;
  try { actual=await read(storage,key); } catch(error) { stop('read_failed','failed',error); }
  if(actual===null)stop('create_readback_missing','absent');
  if(!equal(actual,bytes))stop('create_readback_conflict','conflict');
}
function pageProtocol(payload,page) {
  let parsed;
  try { parsed=autoApiPage(payload,page); } catch { throw Error('europe_source_page_protocol'); }
  need(parsed.next===null||parsed.next===page+1&&positive(parsed.next),'page_sequence');
  return parsed;
}
function record(bytes,identity,kind) {
  return validateEuropeSourceRecord(readEuropeSourceJson(bytes),identity,kind);
}
async function keys(storage,identity) {
  const root=europeSourceRoot(identity),rows=await call('list_failed',()=>storage.list(root));
  need(Array.isArray(rows)&&rows.every(key=>typeof key==='string')&&new Set(rows).size===rows.length,'list_shape');
  const pages=new Set(),receipts=new Set();
  for (const key of rows) {
    need(key.startsWith(root),'foreign_key');
    const suffix=key.slice(root.length);
    if (suffix==='start.json'||suffix==='complete.json') continue;
    const match=/^(pages|page-receipts)\/([1-9]\d*)\.json$/.exec(suffix);
    need(match&&positive(Number(match[2]))&&String(Number(match[2]))===match[2],'source_key');
    (match[1]==='pages'?pages:receipts).add(Number(match[2]));
  }
  need(pages.size===receipts.size&&[...pages].every(page=>receipts.has(page)),'orphan_page');
  for (let page=1;page<=pages.size;page++) need(pages.has(page),'saved_sequence');
  return {names:new Set(rows),pages:pages.size};
}

/** Read each page separately. Only page-number metadata is retained across the
 * loop, not a second in-memory copy of the market. The supplied list adapter must
 * return its whole namespaced listing; no object-store transport is wired here. */
async function saved(storage,identity,tick) {
  const inventory=await keys(storage,identity);
  const startKey=europeSourceKey(identity,'start'),completeKey=europeSourceKey(identity,'complete');
  const startBytes=await read(storage,startKey),completeBytes=await read(storage,completeKey);
  need(inventory.names.has(startKey)===(startBytes!==null)
    &&inventory.names.has(completeKey)===(completeBytes!==null),'listing_read_mismatch');
  if (startBytes===null) {
    need(inventory.names.size===0,'start_missing');
    return {start:null,startBytes:null,complete:null,completeBytes:null,pages:0,count:0,next:1,
      lastReceiptSha256:null,lastRecordedAt:null};
  }
  const start=record(startBytes,identity,'start'),startSha256=digest(startBytes);
  let lastTime=timestamp(start.startedAt),lastReceiptSha256=null,count=0,next=1,lastRecordedAt=start.startedAt;
  need(lastTime<=tick().ms,'saved_future_time');
  for (let page=1;page<=inventory.pages;page++) {
    need(next===page,'saved_sequence');
    const raw=await read(storage,europeSourceKey(identity,'page',page));
    const receiptBytes=await read(storage,europeSourceKey(identity,'receipt',page));
    need(raw!==null&&receiptBytes!==null,'saved_page_missing');
    const receipt=record(receiptBytes,identity,'page'),payload=readEuropeSourceJson(raw);
    const parsed=pageProtocol(payload,page);
    need(receipt.startedAt===start.startedAt&&receipt.observedAt===start.observedAt
      &&receipt.startSha256===startSha256,'saved_start_binding');
    need(receipt.page===page&&receipt.next===parsed.next&&receipt.count===parsed.items.length
      &&receipt.pageBytes===raw.length&&receipt.pageSha256===digest(raw),'saved_page_binding');
    need(receipt.previousReceiptSha256===lastReceiptSha256,'saved_chain');
    count+=parsed.items.length;need(Number.isSafeInteger(count)&&receipt.totalCount===count,'saved_total');
    const time=timestamp(receipt.recordedAt);
    need(time>=lastTime&&time<=tick().ms,'saved_time_order');
    lastTime=time;lastRecordedAt=receipt.recordedAt;lastReceiptSha256=digest(receiptBytes);next=receipt.next;
  }
  let complete=null;
  if (completeBytes!==null) {
    complete=record(completeBytes,identity,'complete');
    need(complete.startedAt===start.startedAt&&complete.observedAt===start.observedAt
      &&complete.startSha256===startSha256,'saved_start_binding');
    need(next===null&&inventory.pages>0&&count>0&&complete.pages===inventory.pages&&complete.count===count
      &&complete.lastReceiptSha256===lastReceiptSha256,'saved_completion');
    const time=timestamp(complete.completedAt);
    need(time>=lastTime&&time<=tick().ms,'saved_time_order');
  }
  return {start,startBytes,complete,completeBytes,pages:inventory.pages,count,next,lastReceiptSha256,lastRecordedAt};
}

function summary(identity,state,status,checkedAt) {
  return {version:2,kind:'europe-source-summary-v2',status,identity,sourceRoot:europeSourceRoot(identity),
    startedAt:state.start?.startedAt??null,observedAt:state.start?.observedAt??null,
    completedAt:state.complete?.completedAt??null,checkedAt,pages:state.pages,count:state.count,nextPage:state.next,
    startSha256:state.startBytes?digest(state.startBytes):null,lastReceiptSha256:state.lastReceiptSha256,
    completeSha256:state.completeBytes?digest(state.completeBytes):null,
    sourceComplete:state.complete!==null,publicationAuthority:false,absenceBasedDeletions:false};
}

/** Read-only progress from the same strict saved-chain verifier used by intake.
 * A paired partial prefix may resume under its exact original identity; it is
 * never a complete source or publication authority. No missing pair is repaired. */
export async function inspectEuropeSourceProgress({identity,storage,now}={}) {
  identity=validateEuropeSourceIdentity(identity);storageContract(storage);
  const tick=clock(now),state=await saved(storage,identity,tick);
  return summary(identity,state,state.complete?'verified_complete':state.start?'verified_partial':'verified_empty',tick().iso);
}

/** Structural source proof only. Legacy v1/2022 or partial snapshots cannot be
 * reused as all-years v2; the caller must pin the expected producer/run/attempt/scope. */
export async function verifyEuropeSavedSource({identity,storage,now}={}) {
  identity=validateEuropeSourceIdentity(identity);storageContract(storage);
  const tick=clock(now),state=await saved(storage,identity,tick);
  need(state.complete!==null,'complete_missing');
  return summary(identity,state,'verified_complete',tick().iso);
}

/** A complete, pinned saved source consumed page by page by preparation.
 * Reports and dates come from these same immutable bytes, never a newer feed. */
export async function openEuropeSavedSource({identity,storage,now}={}) {
  identity=validateEuropeSourceIdentity(identity);storageContract(storage);
  const state=await saved(storage,identity,clock(now));need(state.complete!==null,'complete_missing');
  const complete=Object.freeze(structuredClone(state.complete)),receiptSha256=digest(state.completeBytes);
  const assertComplete=async()=>{
    need(equal(await read(storage,europeSourceKey(identity,'complete')),state.completeBytes),'complete_changed');
    need(equal(await read(storage,europeSourceKey(identity,'start')),state.startBytes),'start_changed');
  };
  return Object.freeze({identity,complete,receiptSha256,sourceObservedAt:complete.completedAt,
    sourceRoot:europeSourceRoot(identity),assertComplete,
    async *rows() {
      await assertComplete();let previous=null,count=0;
      for(let page=1;page<=complete.pages;page++){
        const bytes=await read(storage,europeSourceKey(identity,'page',page));
        const receiptBytes=await read(storage,europeSourceKey(identity,'receipt',page));
        need(bytes!==null&&receiptBytes!==null,'saved_page_missing');
        const receipt=record(receiptBytes,identity,'page'),parsed=pageProtocol(readEuropeSourceJson(bytes),page);
        need(receipt.page===page&&receipt.pageSha256===digest(bytes)&&receipt.pageBytes===bytes.length
          &&receipt.count===parsed.items.length&&receipt.next===parsed.next
          &&receipt.startSha256===complete.startSha256&&receipt.previousReceiptSha256===previous,'saved_page_binding');
        count+=parsed.items.length;need(receipt.totalCount===count,'saved_total');
        previous=digest(receiptBytes);
        for(const row of parsed.items)yield row;
      }
      need(count===complete.count&&previous===complete.lastReceiptSha256,'saved_completion');
      await assertComplete();
    },
  });
}

/** Deadline is a next-unit boundary: no new provider request or completion starts
 * at/after it. An in-flight page and its create-only pair settle before pausing.
 * The future transport/storage adapters must enforce their own I/O deadline;
 * this offline-only module does not pretend it can cancel arbitrary callbacks.
 * assertEnabled must verify the Europe and mobilede_feed owner controls. */
export async function collectEuropeSource({identity,storage,request,assertEnabled,now,deadlineAt}={}) {
  identity=validateEuropeSourceIdentity(identity);storageContract(storage,true);
  need(typeof request==='function'&&typeof assertEnabled==='function','dependencies_required');
  const deadline=timestamp(deadlineAt),tick=clock(now);
  const enabled=async()=>need(await call('controls_failed',()=>assertEnabled())===true,'disabled');
  await enabled();
  let state=await saved(storage,identity,tick);
  if (state.complete) {
    await enabled();return summary(identity,state,'verified_complete',tick().iso);
  }
  await enabled();let current=tick();
  if (current.ms>=deadline) return summary(identity,state,'paused_budget',current.iso);
  if (!state.start) {
    const start={...identity,kind:'europe-source-start-v2',startedAt:current.iso,observedAt:current.iso};
    const bytes=europeSourceBytes(start);validateEuropeSourceRecord(start,identity,'start');
    await createAndReadBack(storage,europeSourceKey(identity,'start'),bytes);
    state={...state,start,startBytes:bytes,lastRecordedAt:start.startedAt};
  }
  for (;;) {
    await enabled();current=tick();
    if (current.ms>=deadline) return summary(identity,state,'paused_budget',current.iso);
    if (state.next===null) {
      need(state.pages>0&&state.count>0,'empty_snapshot');
      const complete={...identity,kind:'europe-source-complete-v2',startedAt:state.start.startedAt,
        observedAt:state.start.observedAt,startSha256:digest(state.startBytes),pages:state.pages,count:state.count,
        lastReceiptSha256:state.lastReceiptSha256,terminalPage:state.pages,terminalNext:null,completedAt:current.iso};
      validateEuropeSourceRecord(complete,identity,'complete');
      await createAndReadBack(storage,europeSourceKey(identity,'complete'),europeSourceBytes(complete));
      // Read every raw page again; a successful write acknowledgement alone
      // cannot turn a corrupted or truncated saved source into ready evidence.
      state=await saved(storage,identity,tick);need(state.complete!==null,'complete_missing');
      await enabled();return summary(identity,state,'verified_complete',tick().iso);
    }
    const page=state.next;
    const descriptor=Object.freeze({platform:EUROPE_SOURCE_SCOPE.platform,endpoint:EUROPE_SOURCE_SCOPE.endpoint,
      params:Object.freeze({page}),
      scopeSha256:identity.scopeSha256,deadlineAt});
    const payload=await call('request_failed',()=>request(descriptor));
    const bytes=europeSourceBytes(payload),parsed=pageProtocol(readEuropeSourceJson(bytes),page);
    const count=state.count+parsed.items.length;need(Number.isSafeInteger(count),'total_overflow');
    need(parsed.next!==null||count>0,'empty_snapshot');
    await enabled();const recordedAt=tick().iso;
    const receipt={...identity,kind:'europe-source-page-v2',startedAt:state.start.startedAt,
      observedAt:state.start.observedAt,startSha256:digest(state.startBytes),page,next:parsed.next,
      count:parsed.items.length,totalCount:count,pageBytes:bytes.length,pageSha256:digest(bytes),
      previousReceiptSha256:state.lastReceiptSha256,recordedAt};
    validateEuropeSourceRecord(receipt,identity,'page');
    const receiptBytes=europeSourceBytes(receipt);
    await createAndReadBack(storage,europeSourceKey(identity,'page',page),bytes);
    await createAndReadBack(storage,europeSourceKey(identity,'receipt',page),receiptBytes);
    state={...state,pages:page,count,next:parsed.next,lastReceiptSha256:digest(receiptBytes),lastRecordedAt:recordedAt};
  }
}

import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gzip,gunzipSync} from 'node:zlib';
import {promisify} from 'node:util';
import {openEuropeSourceDisk} from './europe-source-disk.mjs';
import {verifyEuropeSavedSource} from './europe-intake.mjs';
import {createAndVerifyEuropeImmutable,safeEuropeStorageDiagnostic,safeEuropeImmutableDiagnostic} from './europe-immutable-write.mjs';
import {europeSourceRoot,europeSourceKey,readEuropeSourceJson,
  validateEuropeSourceIdentity,validateEuropeSourceRecord} from './europe-contract.mjs';

export const EUROPE_SOURCE_ARCHIVE_PART_BYTES = 8 * 1024 * 1024;
const PART = EUROPE_SOURCE_ARCHIVE_PART_BYTES,compress = promisify(gzip);
const need = (value,code) => {if (!value) throw Error('europe_source_archive_' + code);};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const SHA = /^[a-f0-9]{64}$/;
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const sameFile = (a,b) => a.ino === b.ino && a.dev === b.dev && a.size === b.size
  && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;
const exact = (value,names) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === names.length && Object.keys(value).every(name => names.includes(name));
const bytes = value => Buffer.from(JSON.stringify(value) + '\n');
const now = () => new Date().toISOString();
const checkedDeadline = value => {
  if (value === undefined) return undefined;
  const result = typeof value === 'string' ? Date.parse(value) : value;
  need(Number.isSafeInteger(result) && result > 0,'deadline');return result;
};
export const europeSourceArchiveKey = identity => europeSourceRoot(identity) + 'PACKED_COMPLETE.json';
const partKey = (identity,index,encoding) => europeSourceRoot(identity) + 'packed/' + index + (encoding === 'gzip' ? '.gz' : '.bin');

function annotate(error,diagnostic) {
  const result = Error(/^europe_[a-z0-9_:-]+$/.test(error?.message ?? '') ? error.message : 'europe_source_archive_operation_failed');
  const storage = safeEuropeStorageDiagnostic(error?.storageDiagnostic),immutable = safeEuropeImmutableDiagnostic(error?.immutableDiagnostic);
  if (storage) result.storageDiagnostic = storage;
  if (immutable) result.immutableDiagnostic = immutable;
  result.archiveDiagnostic = Object.freeze({...diagnostic}); return result;
}
function checkedFileName(name) {
  need(typeof name === 'string' && /^(?:SOURCE_INPUT\.json|start\.json|complete\.json|(?:pages|page-receipts)\/[1-9]\d*\.json)$/.test(name),'file_name');
  return name;
}

/** Validate physical inventory using the unchanged logical source identity and
 * complete SHA. A generation can bind this receipt through its existing
 * SOURCE.json; no new accepted pointer or fake provider receipt is needed. */
export function checkedEuropeSourceArchiveReceipt(value,{identity,expectedSourceReceiptSha256} = {}) {
  identity = validateEuropeSourceIdentity(identity); const root = europeSourceRoot(identity);
  need(exact(value,['version','kind','market','identity','sourceRoot','sourceReceiptSha256','startJson','completeJson','files','parts','rawBytes','storedBytes'])
    && value.version === 1 && value.kind === 'europe-packed-source-v1' && value.market === 'europe'
    && same(validateEuropeSourceIdentity(value.identity),identity) && value.sourceRoot === root,'receipt');
  need(typeof value.startJson === 'string' && typeof value.completeJson === 'string','source_records');
  const startBytes = Buffer.from(value.startJson),completeBytes = Buffer.from(value.completeJson);
  const start = validateEuropeSourceRecord(readEuropeSourceJson(startBytes),identity,'start');
  const complete = validateEuropeSourceRecord(readEuropeSourceJson(completeBytes),identity,'complete');
  need(complete.startSha256 === hash(startBytes) && complete.startedAt === start.startedAt
    && complete.observedAt === start.observedAt && Date.parse(complete.completedAt) >= Date.parse(start.startedAt)
    && value.sourceReceiptSha256 === hash(completeBytes),'source_binding');
  if (expectedSourceReceiptSha256 !== undefined)
    need(SHA.test(expectedSourceReceiptSha256) && value.sourceReceiptSha256 === expectedSourceReceiptSha256,'expected_source');
  need(Array.isArray(value.files) && value.files.length === complete.pages * 2 + 3
    && new Set(value.files.map(file => file.name)).size === value.files.length,'files');
  const expected = new Set(['SOURCE_INPUT.json','start.json','complete.json']);
  for (let page = 1; page <= complete.pages; page++) {
    expected.add('pages/' + page + '.json'); expected.add('page-receipts/' + page + '.json');
  }
  let offset = 0;
  for (const file of value.files) {
    need(exact(file,['name','offset','bytes','sha256']) && expected.has(checkedFileName(file.name))
      && file.offset === offset && Number.isSafeInteger(file.bytes) && file.bytes > 0 && SHA.test(file.sha256 ?? ''),'file');
    offset += file.bytes; need(Number.isSafeInteger(offset),'file_size');
  }
  need(value.files[0].name === 'SOURCE_INPUT.json' && value.rawBytes === offset,'input_order');
  for (const [name,raw] of [['start.json',startBytes],['complete.json',completeBytes]]) {
    const file = value.files.find(file => file.name === name);
    need(file?.bytes === raw.length && file.sha256 === hash(raw),'source_file_binding');
  }
  need(Array.isArray(value.parts) && value.parts.length === Math.ceil(offset / PART),'parts');
  let storedBytes = 0;
  for (const [index,part] of value.parts.entries()) {
    need(exact(part,['key','bytes','sha256','encoding','rawBytes','rawSha256'])
      && ['gzip','identity'].includes(part.encoding) && part.key === partKey(identity,index,part.encoding)
      && Number.isSafeInteger(part.bytes) && part.bytes > 0 && part.bytes <= PART
      && part.rawBytes === Math.min(PART,offset - index * PART) && SHA.test(part.sha256 ?? '') && SHA.test(part.rawSha256 ?? '')
      && (part.encoding === 'identity' ? part.bytes === part.rawBytes : part.bytes < part.rawBytes),'part');
    storedBytes += part.bytes;
  }
  need(Number.isSafeInteger(storedBytes) && value.storedBytes === storedBytes,'stored_size');
  return value;
}

export async function readEuropeSourceArchiveReceipt({identity,storage,expectedSourceReceiptSha256,expectedReceiptSha256,deadlineAt} = {}) {
  deadlineAt = checkedDeadline(deadlineAt);
  need(storage && typeof storage.read === 'function','read_capability');
  const key = europeSourceArchiveKey(identity),raw = await storage.read(key,{deadlineAt});
  need(raw instanceof Uint8Array && raw.length > 0,'complete_missing');
  if (expectedReceiptSha256 !== undefined) need(SHA.test(expectedReceiptSha256) && hash(raw) === expectedReceiptSha256,'receipt_hash');
  let value; try {value = JSON.parse(raw);} catch {throw Error('europe_source_archive_receipt_json');}
  const receipt = checkedEuropeSourceArchiveReceipt(value,{identity,expectedSourceReceiptSha256});
  need(bytes(receipt).equals(Buffer.from(raw)),'receipt_bytes');
  return {receipt,receiptSha256:hash(raw),sourceReceiptSha256:receipt.sourceReceiptSha256,sourceRoot:receipt.sourceRoot,
    physicalObjects:[...receipt.parts.map(part => ({key:part.key,bytes:part.bytes,sha256:part.sha256})),
      {key,bytes:raw.length,sha256:hash(raw)}]};
}

/** Archive verified local K1 bytes without one remote mutation per logical page.
 * At most four 8 MiB raw parts are uploading at once. Every create is conditional;
 * encoded and decoded readback must match before the final receipt can exist. */
export async function saveEuropeSourceArchive({identity,local,storage,assertAuthority,onProgress = async () => {},deadlineAt,clock = now} = {}) {
  let phase = 'local_source',partsCompleted = 0;
  try {
    identity = validateEuropeSourceIdentity(identity);
    deadlineAt = checkedDeadline(deadlineAt);
    need(storage && ['read','create','list'].every(name => typeof storage[name] === 'function')
      && typeof assertAuthority === 'function','capabilities');
    await assertAuthority();
    const opened = await openEuropeSourceDisk({filename:local?.filename,expectedSha256:local?.sha256});
    need(same(opened.identity,identity) && local.directory === path.dirname(local.filename),'local_identity');
    const verified = await verifyEuropeSavedSource({identity,storage:opened.storage,now:clock});
    need(verified.completeSha256 === opened.manifest.summary.completeSha256
      && verified.pages === opened.manifest.summary.pages && verified.count === opened.manifest.summary.count,'local_summary');
    const inputBytes = await fs.readFile(local.filename); need(hash(inputBytes) === local.sha256,'input_changed');
    const startBytes = await opened.storage.read(europeSourceKey(identity,'start'));
    const completeBytes = await opened.storage.read(europeSourceKey(identity,'complete'));
    const files = [{name:'SOURCE_INPUT.json',bytes:inputBytes.length,sha256:local.sha256},
      ...opened.manifest.files.map(file => ({name:checkedFileName(file.name),bytes:file.bytes,sha256:file.sha256}))];
    let totalBytes = 0; for (const file of files) {file.offset = totalBytes;totalBytes += file.bytes;need(Number.isSafeInteger(totalBytes),'local_size');}
    const parts = new Array(Math.ceil(totalBytes / PART));
    let nextPart = 0,used = 0,buffer = Buffer.allocUnsafe(PART),failure;
    const inFlight = new Set();
    const upload = async (raw,index) => {
      const packed = await compress(raw,{level:6}),encoding = packed.length < raw.length ? 'gzip' : 'identity';
      const body = encoding === 'gzip' ? packed : raw,key = partKey(identity,index,encoding);
      const result = await createAndVerifyEuropeImmutable({storage,key,bytes:body,assertAuthority,deadlineAt});
      need(result?.verified === true && result.data instanceof Uint8Array && Buffer.from(result.data).equals(body),'encoded_readback');
      const decoded = encoding === 'gzip' ? gunzipSync(result.data,{maxOutputLength:PART}) : Buffer.from(result.data);
      need(decoded.length === raw.length && hash(decoded) === hash(raw),'decoded_readback');
      parts[index] = {key,bytes:body.length,sha256:hash(body),encoding,rawBytes:raw.length,rawSha256:hash(raw)};
      partsCompleted++;
      if (partsCompleted === 1 || partsCompleted % 25 === 0 || partsCompleted === parts.length)
        await onProgress({phase:'europe_source_archive_parts',parts:partsCompleted,totalParts:parts.length});
    };
    const flush = async () => {
      if (!used) return;
      if (failure) throw failure;
      const raw = used === buffer.length ? buffer : Buffer.from(buffer.subarray(0,used)),index = nextPart++;
      buffer = Buffer.allocUnsafe(PART); used = 0;
      const job = upload(raw,index).catch(error => {failure ??= error;}).finally(() => inFlight.delete(job));
      inFlight.add(job);
      if (inFlight.size >= 4) {await Promise.race(inFlight);if (failure) throw failure;}
    };
    phase = 'parts';
    try {
      for (const file of files) {
        if (failure) throw failure;
        const filename = path.join(local.directory,file.name),handle = await fs.open(filename,constants.O_RDONLY | constants.O_NOFOLLOW);
        try {
          const before = await handle.stat(),digest = createHash('sha256'); let read = 0;
          need(before.isFile() && before.nlink === 1 && before.size === file.bytes,'local_file');
          while (read < file.bytes) {
            const result = await handle.read(buffer,used,Math.min(buffer.length - used,file.bytes - read),read);
            need(result.bytesRead > 0,'local_truncated');
            digest.update(buffer.subarray(used,used + result.bytesRead)); used += result.bytesRead; read += result.bytesRead;
            if (used === buffer.length) await flush();
          }
          need(digest.digest('hex') === file.sha256 && sameFile(before,await handle.stat())
            && sameFile(before,await fs.lstat(filename)),'local_changed');
        } finally {await handle.close();}
      }
      await flush();
    } catch (error) {failure ??= error;}
    await Promise.all(inFlight);
    if (failure) throw failure;
    need(partsCompleted === parts.length && nextPart === parts.length,'parts_incomplete');
    const receipt = checkedEuropeSourceArchiveReceipt({version:1,kind:'europe-packed-source-v1',market:'europe',identity,
      sourceRoot:europeSourceRoot(identity),sourceReceiptSha256:verified.completeSha256,
      startJson:startBytes.toString(),completeJson:completeBytes.toString(),
      files:files.map(file => ({name:file.name,offset:file.offset,bytes:file.bytes,sha256:file.sha256})),parts,
      rawBytes:totalBytes,storedBytes:parts.reduce((sum,part) => sum + part.bytes,0)},
    {identity,expectedSourceReceiptSha256:verified.completeSha256});
    const root = europeSourceRoot(identity),key = europeSourceArchiveKey(identity),expected = new Set([...parts.map(part => part.key),key]);
    phase = 'inventory';
    const inventory = await storage.list(root);
    need(Array.isArray(inventory) && new Set(inventory).size === inventory.length && inventory.every(name => expected.has(name))
      && parts.every(part => inventory.includes(part.key)),'inventory');
    phase = 'complete';
    const body = bytes(receipt);
    await createAndVerifyEuropeImmutable({storage,key,bytes:body,assertAuthority,deadlineAt});
    const saved = await readEuropeSourceArchiveReceipt({identity,storage,expectedSourceReceiptSha256:verified.completeSha256,
      expectedReceiptSha256:hash(body),deadlineAt});
    await assertAuthority();
    await onProgress({phase:'europe_source_archive_complete',pages:verified.pages,rows:verified.count,
      parts:parts.length,rawBytes:totalBytes,storedBytes:receipt.storedBytes});
    return saved;
  } catch (error) {throw annotate(error,{phase,partsCompleted});}
}

/** Restore the exact logical file set, then run the original full K1 verifier.
 * A missing/corrupt part never produces a ready SOURCE_INPUT descriptor. */
export async function restoreEuropeSourceArchive({identity,storage,outputDirectory,expectedSourceReceiptSha256,
  expectedReceiptSha256,assertAuthority = async () => {},onProgress = async () => {},deadlineAt,clock = now} = {}) {
  let phase = 'receipt',partsCompleted = 0,created = false;
  try {
    deadlineAt = checkedDeadline(deadlineAt);
    const saved = await readEuropeSourceArchiveReceipt({identity,storage,expectedSourceReceiptSha256,expectedReceiptSha256,deadlineAt});
    const {receipt} = saved;
    need(path.isAbsolute(outputDirectory) && path.resolve(outputDirectory) === outputDirectory,'output_directory');
    await fs.mkdir(outputDirectory,{mode:0o700}); created = true;
    need(await fs.realpath(outputDirectory) === outputDirectory,'output_directory');
    await fs.mkdir(path.join(outputDirectory,'pages'),{mode:0o700});
    await fs.mkdir(path.join(outputDirectory,'page-receipts'),{mode:0o700});
    let fileIndex = 0,fileWritten = 0,handle,digest;
    phase = 'parts';
    try {
      for (const part of receipt.parts) {
        await assertAuthority();
        const packed = await storage.read(part.key,{deadlineAt});
        need(packed instanceof Uint8Array && packed.length === part.bytes && hash(packed) === part.sha256,'part_hash');
        const raw = part.encoding === 'gzip' ? gunzipSync(packed,{maxOutputLength:PART}) : Buffer.from(packed);
        need(raw.length === part.rawBytes && hash(raw) === part.rawSha256,'part_decoded_hash');
        let consumed = 0;
        while (consumed < raw.length) {
          const file = receipt.files[fileIndex]; need(file,'excess_bytes');
          if (!handle) {handle = await fs.open(path.join(outputDirectory,file.name),constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW,0o400);digest = createHash('sha256');}
          const length = Math.min(raw.length - consumed,file.bytes - fileWritten); let written = 0;
          while (written < length) {
            const result = await handle.write(raw,consumed + written,length - written,fileWritten + written);
            need(result.bytesWritten > 0,'short_write'); written += result.bytesWritten;
          }
          digest.update(raw.subarray(consumed,consumed + length)); consumed += length; fileWritten += length;
          if (fileWritten === file.bytes) {
            need(digest.digest('hex') === file.sha256,'file_hash');await handle.close();handle = null;fileIndex++;fileWritten = 0;
          }
        }
        partsCompleted++;
      }
      need(!handle && fileIndex === receipt.files.length && fileWritten === 0,'restore_incomplete');
    } finally {if (handle) await handle.close();}
    phase = 'source_verification';
    const descriptor = receipt.files[0],filename = path.join(outputDirectory,'SOURCE_INPUT.json');
    const opened = await openEuropeSourceDisk({filename,expectedSha256:descriptor.sha256});
    need(same(opened.identity,validateEuropeSourceIdentity(identity)),'restored_identity');
    const verified = await verifyEuropeSavedSource({identity,storage:opened.storage,now:clock});
    need(verified.completeSha256 === receipt.sourceReceiptSha256,'restored_source');
    const fresh = await readEuropeSourceArchiveReceipt({identity,storage,expectedReceiptSha256:saved.receiptSha256,deadlineAt});
    await assertAuthority();
    await onProgress({phase:'europe_source_archive_restored',pages:verified.pages,rows:verified.count,parts:partsCompleted});
    return {...fresh,local:{filename,sha256:descriptor.sha256,directory:outputDirectory,summary:opened.manifest.summary}};
  } catch (error) {
    if (created) await fs.rm(outputDirectory,{recursive:true,force:true}).catch(() => {});
    throw annotate(error,{phase,partsCompleted});
  }
}

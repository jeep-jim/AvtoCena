import fs from 'node:fs/promises';
import path from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {validateEuropeSourceIdentity,europeSourceRoot,europeSourceTimestamp,readEuropeSourceJson,
  validateEuropeSourceRecord} from './europe-contract.mjs';
import {readEuropeSourceArchiveReceipt,restoreEuropeSourceArchive,europeSourceArchiveKey} from './europe-source-archive.mjs';
import {openEuropeSourceDisk,createEuropeSourceDiskCapture} from './europe-source-disk.mjs';

const SHA = /^[a-f0-9]{64}$/,MAX_SOURCE_AGE_MS = 48 * 3600000;
const need = (value,code) => {if (!value) throw Error('europe_source_reuse_' + code);};
const now = () => new Date().toISOString();

/** An explicitly pinned complete source, independent of the current native
 * generation owner. No discovery, inferred old identity or event rebinding. */
export function validateEuropeCompleteSourceReference(value) {
  need(value && typeof value === 'object' && !Array.isArray(value)
    && isDeepStrictEqual(Object.keys(value).sort(),['archiveReceiptSha256','count','identity','kind','pages','version'])
    && value.version === 1 && value.kind === 'europe-complete-source-reuse-v1'
    && SHA.test(value.archiveReceiptSha256 ?? '')
    && Number.isSafeInteger(value.pages) && value.pages > 0
    && Number.isSafeInteger(value.count) && value.count > 0,'reference');
  return Object.freeze({version:1,kind:'europe-complete-source-reuse-v1',
    identity:validateEuropeSourceIdentity(value.identity),archiveReceiptSha256:value.archiveReceiptSha256,
    pages:value.pages,count:value.count});
}

/** Read only the reviewed immutable archive into this new job's private local
 * workspace. The source keeps its original run/attempt/producer and observed
 * time; the caller creates a separately owned new generation. No provider or
 * source-write capability is accepted or used, even on missing/corrupt input. */
export async function restoreEuropeCompleteSource({reference,storage,outputDirectory,assertAuthority,
  onProgress = async () => {},deadlineAt,clock = now} = {}) {
  reference = validateEuropeCompleteSourceReference(reference);
  need(storage && typeof storage.read === 'function' && typeof assertAuthority === 'function'
    && typeof onProgress === 'function' && typeof clock === 'function','capabilities');
  need(path.isAbsolute(outputDirectory) && path.resolve(outputDirectory) === outputDirectory
    && await fs.realpath(path.dirname(outputDirectory)) === path.dirname(outputDirectory),'directory');
  const deadline = typeof deadlineAt === 'string' ? Date.parse(deadlineAt) : deadlineAt;
  need(Number.isSafeInteger(deadline) && deadline > 0,'deadline');
  let previousTime = -Infinity,observedAt;
  const checkedClock = () => {
    const value = clock(),time = europeSourceTimestamp(value);
    need(time >= previousTime,'clock_backwards');previousTime = time;
    need(time < deadline,'deadline');
    if (observedAt !== undefined) need(time >= observedAt && time - observedAt < MAX_SOURCE_AGE_MS,'source_age');
    return value;
  };
  const identity = reference.identity,sourceRoot = europeSourceRoot(identity),completeKey = europeSourceArchiveKey(identity);
  const permitted = new Set([completeKey]);
  const reader = Object.freeze({async read(key) {
    need(permitted.has(key),'read_scope');checkedClock();
    need(await assertAuthority() !== false,'authority');checkedClock();
    const result = await storage.read(key,{deadlineAt:deadline});checkedClock();return result;
  }});
  const saved = await readEuropeSourceArchiveReceipt({identity,storage:reader,
    expectedReceiptSha256:reference.archiveReceiptSha256,deadlineAt:deadline});
  const complete = validateEuropeSourceRecord(readEuropeSourceJson(Buffer.from(saved.receipt.completeJson)),identity,'complete');
  need(complete.pages === reference.pages && complete.count === reference.count,'source_totals');
  observedAt = europeSourceTimestamp(complete.completedAt);checkedClock();
  for (const part of saved.receipt.parts) permitted.add(part.key);
  const filename = path.join(outputDirectory,'SOURCE_INPUT.json'),inputSha = saved.receipt.files[0].sha256;
  let exists;
  try {exists = await fs.lstat(outputDirectory);} catch (error) {if (error?.code !== 'ENOENT') throw error;}
  let local;
  if (exists) {
    // A retry in this native job may keep a completed local restore. Its exact
    // descriptor must already exist: partial folders are not repaired/resealed.
    need(exists.isDirectory() && !exists.isSymbolicLink() && (exists.mode & 0o077) === 0
      && (process.getuid === undefined || exists.uid === process.getuid()),'directory');
    await openEuropeSourceDisk({filename,expectedSha256:inputSha});
    const capture = await createEuropeSourceDiskCapture({identity,directory:outputDirectory,now:checkedClock});
    need(capture.progress.sourceComplete === true,'local_incomplete');
    local = await capture.seal(capture.progress);
  } else {
    // The wrapper checks fresh authority immediately before every actual GET.
    // restoreEuropeSourceArchive remains the original encoded/decoded/file/chain
    // verifier and removes only its own new partial directory on failure.
    const restored = await restoreEuropeSourceArchive({identity,storage:reader,outputDirectory,
      expectedReceiptSha256:reference.archiveReceiptSha256,expectedSourceReceiptSha256:saved.sourceReceiptSha256,
      onProgress,deadlineAt:deadline,clock:checkedClock});
    local = restored.local;
  }
  const summary = local.summary;
  need(local.sha256 === inputSha && summary?.sourceComplete === true && summary.publicationAuthority === false
    && summary.absenceBasedDeletions === false && summary.sourceRoot === sourceRoot
    && isDeepStrictEqual(validateEuropeSourceIdentity(summary.identity),identity)
    && summary.pages === complete.pages && summary.count === complete.count
    && summary.completeSha256 === saved.sourceReceiptSha256 && summary.completedAt === complete.completedAt
    && summary.startedAt === complete.startedAt && summary.observedAt === complete.observedAt,'local_binding');
  await readEuropeSourceArchiveReceipt({identity,storage:reader,expectedReceiptSha256:reference.archiveReceiptSha256,
    expectedSourceReceiptSha256:saved.sourceReceiptSha256,deadlineAt:deadline});
  need(await assertAuthority() !== false,'authority');checkedClock();
  await onProgress({phase:'europe_source_reused',pages:summary.pages,rows:summary.count,
    sourceRunId:identity.runId,sourceAttempt:identity.attempt,sourceObservedAt:complete.completedAt,
    sourceReceiptSha256:saved.sourceReceiptSha256,archiveReceiptSha256:reference.archiveReceiptSha256,
    providerRequests:0,sourceWrites:0});
  return {identity,summary,local,sourceRoot,sourceReceiptSha256:saved.sourceReceiptSha256,
    archiveReceiptSha256:reference.archiveReceiptSha256,sourceObservedAt:complete.completedAt};
}

import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {signRawGcS3Request} from '../lib/catalog-raw-gc-s3.mjs';
import {RAW_GC_TARGET} from '../lib/catalog-raw-gc.mjs';
import {rawDigest, assertRawPin} from '../lib/catalog-raw-provenance.mjs';
import {validateIntakeArchive} from '../lib/nonjp-intake-archive.mjs';
import {privateOwnerAcl, nonGrantingPolicy} from './private-storage.mjs';

// Native collector133725411783:416 and publisher133752895812:433 verified
// this same archive on 17 November. The publisher later failed with heap OOM.
export const EUROPE_SAVED_ARCHIVE = Object.freeze({market: 'europe', runId: '43989204942', attempt: '1',
  sourceSha: 'e51f589f892babdcd6c1251e1ebb06c6d7c91e6d',
  root: 'catalog/nonjp-intake/v1/europe/43989204942/1',
  manifestSha256: '13d516b30e997c7cd5fa9153eecf8ab52967f3386b8bc3fb9125da9c840ddf5a'});
// Native successful publisher126928413452, run65. Its source writes a
// checkpoint with an exact market manifest and compact 500-row offer chunks.
export const EUROPE_ACCEPTED_GENERATION = Object.freeze({runId: '41925033763',
  sourceSha: '74f3a6201732f592e2934cfdbf3ba3956ece27ce', generationId: 'gen_1793845145952_7914a76f',
  publishedAt: '2026-11-05T03:37:13.604Z', count: 38964,
  sourceCounts: Object.freeze({mobile_de_open: 32151, autoscout_europe_open: 6813})});
const PIN = EUROPE_SAVED_ARCHIVE, GEN = EUROPE_ACCEPTED_GENERATION, MiB = 1024 ** 2;
export const EUROPE_SAVED_INSPECTION_LIMITS = Object.freeze({workMs: 35 * 60000, requestMs: 60000,
  privacyBytes: 64 * 1024, manifestBytes: 4 * MiB, partBytes: 2 * MiB, partWireBytes: 4 * MiB,
  reportBytes: 4 * MiB, lineBytes: 64 * MiB, chunkBytes: 64 * MiB, workers: 4});
const LIMIT = EUROPE_SAVED_INSPECTION_LIMITS, SOURCES = Object.keys(GEN.sourceCounts);
const MANIFEST = PIN.root + '/complete.json';
const PRODUCER_PIN = 'catalog/raw-feed-pins/v1/nonjp-intake-europe-' + PIN.runId + '-1.json';
const GENERATION_ROOT = 'catalog/generations/' + GEN.generationId;
const CHECKPOINT = GENERATION_ROOT + '/publication-checkpoint.json';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const need = (condition, code) => {if (!condition) throw Error('europe_saved_' + code);};
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const natural = value => Number.isSafeInteger(value) && value >= 0;
const iso = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const safeError = error => /^(?:europe_saved|readonly_invocation)_[a-z0-9_]+$/.test(error?.message ?? '')
  ? error.message : 'europe_saved_inspection_failed';
function parse(bytes) {try {return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));}
  catch {throw Error('europe_saved_invalid_json');}}
function verifyPin(pin) {
  need(object(pin) && ['market', 'runId', 'attempt', 'sourceSha', 'root'].every(key => pin[key] === PIN[key])
    && /^[a-f0-9]{64}$/.test(pin.manifestSha256 ?? ''), 'pin');
}
function checkedManifest(value, pin) {
  verifyPin(pin);
  need(value?.owner?.runId === PIN.runId && value.owner.attempt === PIN.attempt
    && value.owner.revision === PIN.sourceSha, 'archive_producer');
  let manifest;
  try {manifest = validateIntakeArchive(value, PIN.root, pin.manifestSha256);}
  catch {throw Error('europe_saved_archive_manifest_integrity');}
  need(manifest.collection.qualityStatus === 'configured_routes_finished', 'archive_collection');
  for (const file of manifest.files) need(file.name === 'report.json'
    || /^(?:raw-)?(?:mobile_de_open|autoscout_europe_open)-[0-9]{6,}\.jsonl$/.test(file.name), 'archive_file_scope');
  need(manifest.files.find(file => file.name === 'report.json').bytes <= LIMIT.reportBytes, 'report_size');
  return manifest;
}
function checkedCheckpoint(value) {
  need(object(value) && value.version === 1 && value.generationId === GEN.generationId
    && value.producerRevision === GEN.sourceSha && value.stage === 'read_models_verified'
    && iso(value.updatedAt) && value.updatedAt <= GEN.publishedAt, 'generation_checkpoint');
  const manifest = value.manifest, entry = manifest?.markets?.europe;
  need(manifest?.version === 2 && manifest.generationId === GEN.generationId && iso(manifest.updatedAt)
    && manifest.updatedAt <= GEN.publishedAt && object(entry) && entry.count === GEN.count
    && iso(entry.updatedAt) && entry.updatedAt <= GEN.publishedAt && Array.isArray(entry.chunks)
    && entry.chunks.length === Math.ceil(GEN.count / 500), 'generation_manifest');
  const keys = entry.chunks.map((chunk, index) => {
    need(chunk === 'chunk-' + String(index + 1).padStart(4, '0'), 'generation_chunk_scope');
    return GENERATION_ROOT + '/offers/europe/' + chunk + '.json';
  });
  return {manifest, entry, keys};
}

/** The established REG SigV4 and private-ACL helpers are reused without
 * broadening the metadata-only GC transport or the frozen Nov16 observer.
 * This capability has no LIST, HEAD, source, write, delete or lease method.
 * Only a checked exact manifest/checkpoint can admit further object keys. */
export function createEuropeSavedSourceReader({environment = process.env, fetcher = globalThis.fetch,
  clock = Date.now, signal, deadlineAt = clock() + LIMIT.workMs, pin = PIN} = {}) {
  verifyPin(pin);
  for (const [key, value] of Object.entries({YC_OBJECT_STORAGE_ENDPOINT: RAW_GC_TARGET.endpoint,
    YC_OBJECT_STORAGE_REGION: 'us-east-1', YC_OBJECT_STORAGE_BUCKET: RAW_GC_TARGET.bucket,
    YC_OBJECT_STORAGE_PREFIX: RAW_GC_TARGET.prefix})) need(environment[key] === value, 'configuration');
  const accessKeyId = environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID, secretAccessKey = environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
  need(typeof accessKeyId === 'string' && /^[A-Za-z0-9_+=./-]{1,256}$/.test(accessKeyId)
    && typeof secretAccessKey === 'string' && secretAccessKey.length > 0 && secretAccessKey.length <= 1024
    && !/[\r\n\x00]/.test(secretAccessKey), 'credentials');
  need(typeof fetcher === 'function' && Number.isSafeInteger(deadlineAt), 'configuration');
  const grants = new Map([[MANIFEST, {remaining: 2, maxBytes: LIMIT.manifestBytes}],
    [PRODUCER_PIN, {remaining: 2, maxBytes: LIMIT.manifestBytes}],
    [CHECKPOINT, {remaining: 2, maxBytes: LIMIT.manifestBytes}]]);
  let owner, policy, privateChecked = false, privacyChecks = 0, archiveBound = false, generationBound = false;
  const stats = {requests: 0, objectGets: 0, objectAclGets: 0, bucketPrivacyGets: 0, responseBytes: 0};
  async function get(key, query, maxBytes, category, expectMissing = false) {
    need(!signal?.aborted && clock() < deadlineAt, 'deadline');
    const controller = new AbortController(); let timedOut = false;
    const abort = () => controller.abort(); signal?.addEventListener('abort', abort, {once: true});
    const timer = setTimeout(() => {timedOut = true; abort();}, Math.min(LIMIT.requestMs, Math.max(1, deadlineAt - clock())));
    const abortable = promise => new Promise((resolve, reject) => {
      const interrupted = () => reject(Error('europe_saved_deadline'));
      controller.signal.addEventListener('abort', interrupted, {once: true});
      Promise.resolve(promise).then(resolve, reject).finally(() => controller.signal.removeEventListener('abort', interrupted));
      if (controller.signal.aborted) interrupted();
    });
    const signed = signRawGcS3Request({method: 'GET', host: new URL(RAW_GC_TARGET.endpoint).host,
      path: '/' + RAW_GC_TARGET.bucket + (key === null ? '' : '/' + RAW_GC_TARGET.prefix + key),
      query, headers: {'accept-encoding': 'identity'}, region: 'us-east-1', accessKeyId, secretAccessKey, at: clock()});
    const url = RAW_GC_TARGET.endpoint + signed.canonicalPath + (signed.canonicalQuery ? '?' + signed.canonicalQuery : '');
    let response, reader;
    try {
      stats.requests++; stats[category]++;
      response = await abortable(fetcher(url, {method: 'GET', headers: signed.headers, credentials: 'omit', redirect: 'error',
        cache: 'no-store', signal: controller.signal}));
      need(response instanceof Response && !response.redirected && (!response.url || response.url === url), 'response_origin');
      need(!controller.signal.aborted && clock() < deadlineAt, 'deadline');
      const absentPolicy = key === null && Object.hasOwn(query, 'policy') && response.status === 404;
      if (expectMissing || response.status === 404 && !absentPolicy) {
        need(response.status === 404, 'absence_changed'); await response.body?.cancel(); return null;
      }
      need(response.status === 200 || absentPolicy, 'http_' + response.status);
      need(['', 'identity'].includes(response.headers.get('content-encoding') || ''), 'response_encoding');
      const length = response.headers.get('content-length');
      need(length === null || /^(?:0|[1-9][0-9]*)$/.test(length) && Number(length) <= maxBytes, 'body_size');
      need(response.body, 'body_missing'); reader = response.body.getReader();
      const chunks = []; let size = 0;
      for (;;) {
        const part = await abortable(reader.read()); need(!controller.signal.aborted && clock() < deadlineAt, 'deadline');
        if (part.done) break;
        size += part.value.byteLength; stats.responseBytes += part.value.byteLength;
        need(size <= maxBytes, 'body_size'); chunks.push(Buffer.from(part.value));
      }
      need(length === null || Number(length) === size, 'body_incomplete');
      return {status: response.status, bytes: Buffer.concat(chunks, size), etag: response.headers.get('etag')};
    } catch (error) {
      controller.abort(); if (reader) {try {void reader.cancel().catch(() => {});} catch {}}
      else {try {void response?.body?.cancel().catch(() => {});} catch {}}
      throw Error(timedOut || signal?.aborted || clock() >= deadlineAt ? 'europe_saved_deadline' : safeError(error));
    } finally {clearTimeout(timer); signal?.removeEventListener('abort', abort); try {reader?.releaseLock();} catch {}}
  }
  return Object.freeze({
    async assertPrivateBucket() {
      need(++privacyChecks <= 2, 'privacy_read_scope'); privateChecked = false;
      const acl = await get(null, {acl: ''}, LIMIT.privacyBytes, 'bucketPrivacyGets'); need(acl, 'bucket_acl');
      let nextOwner, nextPolicy;
      try {nextOwner = privateOwnerAcl(acl.bytes.toString());} catch {throw Error('europe_saved_bucket_acl');}
      const currentPolicy = await get(null, {policy: ''}, LIMIT.privacyBytes, 'bucketPrivacyGets');
      try {nextPolicy = nonGrantingPolicy(currentPolicy?.status, currentPolicy?.bytes.toString() ?? '');}
      catch {throw Error('europe_saved_bucket_policy');}
      need(owner === undefined || owner === nextOwner && policy === nextPolicy, 'privacy_changed');
      owner = nextOwner; policy = nextPolicy; privateChecked = true; return {verified: true};
    },
    bindArchive(value) {
      need(!archiveBound, 'archive_rebind'); const manifest = checkedManifest(value, pin);
      for (const file of manifest.files) for (const part of file.parts) {
        need(!grants.has(part.key), 'duplicate_part'); grants.set(part.key, {remaining: 1, maxBytes: LIMIT.partWireBytes});
      }
      archiveBound = true;
    },
    bindGeneration(value) {
      need(!generationBound, 'generation_rebind');
      for (const key of checkedCheckpoint(value).keys) grants.set(key, {remaining: 2, maxBytes: LIMIT.chunkBytes});
      generationBound = true;
    },
    async read(key) {
      const grant = grants.get(key); need(privateChecked && grant?.remaining > 0, 'read_scope'); grant.remaining--;
      const acl = await get(key, {acl: ''}, LIMIT.privacyBytes, 'objectAclGets');
      if (acl === null) {await get(key, {}, grant.maxBytes, 'objectGets', true); return null;}
      try {need(privateOwnerAcl(acl.bytes.toString()) === owner, 'object_acl');}
      catch {throw Error('europe_saved_object_acl');}
      const result = await get(key, {}, grant.maxBytes, 'objectGets');
      need(result && result.bytes.length > 0 && /^"[^"\x00-\x20\x7f]{1,250}"$/.test(result.etag ?? ''), 'object_changed');
      return result;
    },
    stats: () => ({...stats}),
  });
}

function dates() {return {known: 0, missing: 0, invalid: 0, min: null, max: null};}
function addDate(summary, value) {
  if (value === undefined || value === null || value === '') {summary.missing++; return;}
  if (!iso(value)) {summary.invalid++; return;}
  summary.known++; summary.min = summary.min === null || value < summary.min ? value : summary.min;
  summary.max = summary.max === null || value > summary.max ? value : summary.max;
}
function dateFields() {return Object.fromEntries(['updatedAt', 'firstSeenAt', 'sourceObservedAt',
  'savedSourceObservedAt', 'sourcePublishedAt', 'inventorySourceDate'].map(key => [key, dates()]));}
function originalDates(offer) {return {updatedAt: offer.updatedAt, firstSeenAt: offer.firstSeenAt,
  sourceObservedAt: offer.sourceObservedAt, savedSourceObservedAt: offer.operational?.savedSourceObservedAt,
  sourcePublishedAt: offer.operational?.sourcePublishedAt, inventorySourceDate: offer.inventorySourceDate};}
function addDates(summary, values) {for (const key of Object.keys(summary)) addDate(summary[key], values[key]);}
function offerIdentity(offer, sourceId) {
  need(object(offer) && offer.market === 'europe' && SOURCES.includes(offer.sourceId)
    && (sourceId === undefined || offer.sourceId === sourceId) && typeof offer.id === 'string'
    && offer.id.length > 0 && offer.id.length <= 256 && typeof offer.sourceOfferId === 'string'
    && offer.sourceOfferId.length > 0 && offer.sourceOfferId.length <= 256, 'offer_identity');
}
function decodePart(value, part) {
  need(value?.version === 1 && value.encoding === 'gzip-base64' && value.bytes === part.bytes
    && value.sha256 === part.sha256 && typeof value.payload === 'string'
    && value.payload.length <= LIMIT.partWireBytes, 'part_shape');
  try {
    const compressed = Buffer.from(value.payload, 'base64'); need(compressed.toString('base64') === value.payload, 'part_base64');
    const bytes = gunzipSync(compressed, {maxOutputLength: LIMIT.partBytes});
    need(bytes.length === part.bytes && hash(bytes) === part.sha256, 'part_integrity'); return bytes;
  } catch (error) {throw Error(safeError(error) === 'europe_saved_inspection_failed' ? 'europe_saved_part_integrity' : safeError(error));}
}
function jsonLines(onRow) {
  let pending = Buffer.alloc(0), rows = 0;
  return {
    push(bytes) {
      // A source row may cross both a transport-part and a UTF-8 boundary.
      const data = pending.length ? Buffer.concat([pending, bytes]) : bytes; let start = 0, end;
      while ((end = data.indexOf(10, start)) !== -1) {
        need(end > start && end - start <= LIMIT.lineBytes, 'jsonl_line');
        onRow(parse(data.subarray(start, end))); rows++; start = end + 1;
      }
      pending = Buffer.from(data.subarray(start)); need(pending.length <= LIMIT.lineBytes, 'jsonl_line');
    },
    finish() {need(pending.length === 0, 'jsonl_truncated'); return rows;},
  };
}
async function readObject(storage, key) {
  const result = await storage.read(key);
  need(result === null || result.bytes instanceof Uint8Array && result.bytes.length > 0
    && typeof result.etag === 'string', 'read_result');
  return result === null ? null : {...result, bytes: Buffer.from(result.bytes), sha256: hash(result.bytes), value: parse(result.bytes)};
}
function sameObject(first, last) {return first === null ? last === null : last !== null
  && first.etag === last.etag && first.sha256 === last.sha256 && first.bytes.equals(last.bytes);}
async function workers(items, action) {
  let cursor = 0, failed;
  const jobs = Array.from({length: Math.min(LIMIT.workers, items.length)}, async () => {
    while (!failed && cursor < items.length) {const item = items[cursor++]; try {await action(item);} catch (error) {failed ??= error;}}
  });
  await Promise.all(jobs); if (failed) throw failed;
}
function checkedReport(value, manifest, clock) {
  need(value?.version === 1 && value.market === 'europe' && value.mode === 'source_observations'
    && rawDigest(value) === manifest.reportDigest && iso(value.startedAt) && iso(value.completedAt)
    && value.startedAt <= value.completedAt && Date.parse(value.completedAt) <= clock()
    && value.qualityStatus === 'configured_routes_finished' && Array.isArray(value.partialSources)
    && value.partialSources.length === 0 && Array.isArray(value.sources) && value.sources.length === 2
    && new Set(value.sources.map(row => row?.sourceId)).size === 2, 'report_integrity');
  for (const sourceId of SOURCES) {
    const row = value.sources.find(row => row.sourceId === sourceId);
    need(row?.stopReason === 'source_finished' && row.initialCursor === null && row.cursor === null
      && ['pages', 'listingRows', 'observations', 'detailAttempts', 'duplicates', 'normalizationFailures', 'outsideAge', 'withdrawn']
        .every(key => natural(row[key])), 'report_source');
  }
  return value;
}
function producerPinSummary(record, pin) {
  if (!record) return {availability: 'absent', reusableUnderLegacyPin: false, sha256: null, state: null};
  let value; try {value = assertRawPin(record.value);} catch {throw Error('europe_saved_producer_pin_invalid');}
  need(value.operationId === 'nonjp-intake-europe-' + PIN.runId + '-1'
    && value.owner.runId === PIN.runId && value.owner.attempt === PIN.attempt && value.owner.revision === PIN.sourceSha,
  'producer_pin_identity');
  const bound = value.references.some(row => row.kind === 'nonjp-intake' && row.root === PIN.root && row.sha256 === pin.manifestSha256);
  return {availability: 'present', reusableUnderLegacyPin: bound && ['ready', 'published'].includes(value.state),
    sha256: record.sha256, state: value.state, exactArchiveReferenced: bound};
}

async function inspectArchive({storage, pin, authority, clock}) {
  const first = await readObject(storage, MANIFEST);
  if (!first) {
    need(sameObject(first, await readObject(storage, MANIFEST)), 'archive_manifest_changed');
    return {status: 'manifest_absent', completed: true, completeArchiveVerified: false, restoreCandidate: false,
      sourceObservedAt: null, providerCounts: null};
  }
  const manifest = checkedManifest(first.value, pin); storage.bindArchive(manifest);
  const producer = await readObject(storage, PRODUCER_PIN), pinSummary = producerPinSummary(producer, pin);
  const fileProofs = new Map(); let partCount = 0, decodedBytes = 0;
  async function readFile(file, accept) {
    await authority(); const digest = createHash('sha256'); let size = 0;
    for (const part of file.parts) {
      const result = await readObject(storage, part.key); need(result, 'archive_part_missing');
      const bytes = decodePart(result.value, part); digest.update(bytes); size += bytes.length;
      partCount++; decodedBytes += bytes.length; accept(bytes);
    }
    need(size === file.bytes && digest.digest('hex') === file.sha256, 'archive_file_integrity');
    fileProofs.set(file.name, {name: file.name, bytes: size, sha256: file.sha256, parts: file.parts.length});
  }
  const reportParts = [], reportFile = manifest.files.find(file => file.name === 'report.json');
  await readFile(reportFile, bytes => reportParts.push(bytes));
  const report = checkedReport(parse(Buffer.concat(reportParts)), manifest, clock), providerSummaries = [];
  // Each provider is ordered independently. Only small identity/date/digest
  // records survive a row; complete vehicle objects never accumulate.
  await workers(SOURCES, async sourceId => {
    const seen = new Map(), rawDates = dates();
    let rawPages = 0, rawListingRows = 0, previousNext = null, listingRevisions = 0, detailRevisions = 0;
    const filenames = manifest.files.filter(file => file.name.startsWith(sourceId + '-')
      || file.name.startsWith('raw-' + sourceId + '-')).sort((a, b) => a.name.localeCompare(b.name));
    for (const file of filenames) {
      const raw = file.name.startsWith('raw-');
      const decoder = jsonLines(row => {
        if (raw) {
          need(row?.version === 1 && row.kind === 'source_page' && row.sourceId === sourceId
            && Array.isArray(row.items) && iso(row.observedAt)
            && JSON.stringify(row.cursor ?? null) === JSON.stringify(previousNext), 'raw_page');
          rawPages++; rawListingRows += row.items.length; previousNext = row.nextCursor ?? null;
          addDate(rawDates, row.observedAt); return;
        }
        need(row?.version === 1 && ['listing', 'detail'].includes(row.stage) && row.publicationReady === false, 'observation_row');
        offerIdentity(row.offer, sourceId); const old = seen.get(row.offer.id);
        need(row.stage === 'listing' ? old === undefined : old?.stage === 'listing', 'observation_revision');
        if (row.stage === 'listing') listingRevisions++; else detailRevisions++;
        seen.set(row.offer.id, {stage: row.stage, sha256: rawDigest(row.offer), dates: originalDates(row.offer),
          sourceOfferId: row.offer.sourceOfferId});
      });
      await readFile(file, bytes => decoder.push(bytes)); decoder.finish();
    }
    const expected = report.sources.find(row => row.sourceId === sourceId);
    need(previousNext === null && rawPages === expected.pages && rawListingRows === expected.listingRows
      && seen.size === expected.observations && listingRevisions === expected.observations
      && expected.detailAttempts === listingRevisions && detailRevisions <= expected.detailAttempts, 'archive_counts');
    const originalOfferDates = dateFields(), digest = createHash('sha256');
    for (const [id, value] of [...seen].sort(([a], [b]) => a.localeCompare(b))) {
      digest.update(JSON.stringify({id, sourceOfferId: value.sourceOfferId, sha256: value.sha256}) + '\n');
      addDates(originalOfferDates, value.dates);
    }
    providerSummaries.push({sourceId, uniqueOffers: seen.size, rawPages, rawListingRows, listingRevisions, detailRevisions,
      observationRevisions: listingRevisions + detailRevisions, latestObservationDigest: digest.digest('hex'),
      rawPageObservedAt: rawDates, originalOfferDates});
  });
  need(fileProofs.size === manifest.files.length && decodedBytes === manifest.totalBytes, 'archive_inventory');
  await authority(); need(sameObject(first, await readObject(storage, MANIFEST)), 'archive_manifest_changed');
  need(sameObject(producer, await readObject(storage, PRODUCER_PIN)), 'producer_pin_changed');
  return {status: 'available_verified', completed: true, completeArchiveVerified: true, restoreCandidate: true,
    legacyRestoreAuthorized: false, restoreCandidateMeaning: 'verified_saved_bytes_only',
    currentInventoryVerified: false, publicationAccepted: false, historicalSourceSha: PIN.sourceSha,
    manifestSemanticSha256: pin.manifestSha256, manifestBytesSha256: first.sha256, reportBytesSha256: reportFile.sha256,
    reportSemanticSha256: manifest.reportDigest, sourceStartedAt: report.startedAt, sourceObservedAt: report.completedAt,
    archiveCollectionCompleteFlag: manifest.collection.complete, reportCompletedFlag: typeof report.completed === 'boolean' ? report.completed : null,
    providerCounts: Object.fromEntries(providerSummaries.map(row => [row.sourceId, row.uniqueOffers])),
    providers: providerSummaries.sort((a, b) => a.sourceId.localeCompare(b.sourceId)), producerPin: pinSummary,
    files: fileProofs.size, parts: partCount, decodedBytes,
    fileInventorySha256: rawDigest([...fileProofs.values()].sort((a, b) => a.name.localeCompare(b.name)))};
}

async function inspectGeneration({storage, authority}) {
  const first = await readObject(storage, CHECKPOINT);
  if (!first) {
    need(sameObject(first, await readObject(storage, CHECKPOINT)), 'generation_checkpoint_changed');
    return {status: 'checkpoint_absent', completed: true, generationRowsVerified: false, restoreCandidate: false,
      providerCounts: null, originalOfferDates: null};
  }
  const {manifest, entry, keys} = checkedCheckpoint(first.value); storage.bindGeneration(first.value);
  const ids = new Set(), summaries = new Map(SOURCES.map(sourceId => [sourceId, {sourceId, count: 0, originalOfferDates: dateFields()}]));
  const chunks = [];
  for (const [index, key] of keys.entries()) {
    await authority(); const record = await readObject(storage, key); need(record && Array.isArray(record.value), 'generation_chunk_missing');
    need(record.value.length === Math.min(500, GEN.count - index * 500), 'generation_chunk_count');
    for (const offer of record.value) {
      offerIdentity(offer); need(!ids.has(offer.id), 'generation_duplicate'); ids.add(offer.id);
      const summary = summaries.get(offer.sourceId); summary.count++; addDates(summary.originalOfferDates, originalDates(offer));
    }
    chunks.push({key, bytes: record.bytes.length, sha256: record.sha256, etag: record.etag});
  }
  need(ids.size === GEN.count && SOURCES.every(sourceId => summaries.get(sourceId).count === GEN.sourceCounts[sourceId]), 'generation_source_counts');
  // These old chunk keys are not content-addressed. Re-read every selected
  // Europe chunk and its checkpoint; no sibling market payload is opened.
  await workers(chunks, async before => {
    await authority(); const after = await readObject(storage, before.key);
    need(after && after.bytes.length === before.bytes && after.sha256 === before.sha256 && after.etag === before.etag, 'generation_chunk_changed');
  });
  need(sameObject(first, await readObject(storage, CHECKPOINT)), 'generation_checkpoint_changed');
  return {status: 'accepted_generation_available', completed: true, generationRowsVerified: true, restoreCandidate: true,
    legacyRestoreAuthorized: false, restoreCandidateMeaning: 'verified_saved_bytes_only',
    generationId: GEN.generationId, historicalAcceptanceRunId: GEN.runId, historicalPublishedAt: GEN.publishedAt,
    manifestUpdatedAt: manifest.updatedAt, marketUpdatedAt: entry.updatedAt, checkpointBytesSha256: first.sha256,
    currentInventoryVerified: false, historicalByteIdentityVerified: false,
    historicalByteIdentityNote: 'Native acceptance identifies this generation; old per-chunk acceptance hashes were not exported.',
    providerCounts: Object.fromEntries([...summaries].map(([id, value]) => [id, value.count])), providers: [...summaries.values()],
    count: ids.size, chunks: chunks.length, verifiedBytes: chunks.reduce((sum, item) => sum + item.bytes, 0),
    chunkInventorySha256: rawDigest(chunks.map(({etag, ...row}) => row))};
}

/** Read and verify saved data only. The native entry does not accept pin
 * overrides. The explicit inspector pin permits synthetic offline fixtures. */
export async function inspectEuropeSavedSources({storage, pin = PIN, clock = Date.now, assertAuthority = async () => {}} = {}) {
  verifyPin(pin); let denied = false;
  const authority = async () => {need(!denied, 'authority'); try {need(await assertAuthority() !== false, 'authority');}
    catch (error) {denied = true; throw error;}};
  const report = {version: 1, kind: 'europe-saved-source-inspection-v1', checkedAt: null, passed: false,
    readOnly: true, archive: null, acceptedGeneration: null, providerRequests: 0, sourceRequests: 0, officialFxRequests: 0,
    hostRequests: 0, siteRequests: 0, storageWrites: 0, stateWrites: 0, storageListRequests: 0, storageHeadRequests: 0,
    leaseAcquired: false, readerPinCreated: false, collectionStarted: false, publicationStarted: false,
    currentSourceFreshnessVerified: false, complete2015CoverageVerified: false, withdrawalAuthority: false,
    publicationAuthority: false, legacyRestoreAuthorized: false, retries: 0, errorCode: null};
  try {
    need(storage && ['read', 'bindArchive', 'bindGeneration', 'assertPrivateBucket', 'stats'].every(key => typeof storage[key] === 'function')
      && !storage.writeJson && !storage.delete && !storage.list, 'capability');
    await authority(); need((await storage.assertPrivateBucket())?.verified === true, 'private_bucket');
    for (const [key, inspect] of [['archive', inspectArchive], ['acceptedGeneration', inspectGeneration]]) {
      await authority();
      try {report[key] = await inspect({storage, pin, clock, authority});}
      catch (error) {
        if (denied) throw error;
        report[key] = {status: 'failed', completed: false, restoreCandidate: false, errorCode: safeError(error), providerCounts: null};
      }
    }
    await authority(); need((await storage.assertPrivateBucket())?.verified === true, 'private_bucket');
    report.passed = report.archive?.completed === true && report.acceptedGeneration?.completed === true;
  } catch (error) {report.errorCode = safeError(error);}
  report.checkedAt = new Date(clock()).toISOString(); report.requests = storage?.stats?.() ?? null;
  if (!report.passed) for (const section of ['archive', 'acceptedGeneration']) if (report[section]?.restoreCandidate && report.errorCode)
    report[section] = {...report[section], restoreCandidate: false, finalAuthorityVerified: false};
  return report;
}

export async function observeEuropeSavedSources({environment = process.env, fetcher = globalThis.fetch,
  clock = Date.now, assertAuthority} = {}) {
  const controller = new AbortController(), deadlineAt = clock() + LIMIT.workMs;
  const timer = setTimeout(() => controller.abort(), LIMIT.workMs);
  try {
    const storage = createEuropeSavedSourceReader({environment, fetcher, clock, signal: controller.signal, deadlineAt});
    return await inspectEuropeSavedSources({storage, clock, assertAuthority});
  } finally {clearTimeout(timer); controller.abort();}
}

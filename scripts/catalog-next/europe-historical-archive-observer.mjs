import {createReadOnlyRawGcS3Transport, signRawGcS3Request} from '../lib/catalog-raw-gc-s3.mjs';
import {RAW_GC_TARGET} from '../lib/catalog-raw-gc.mjs';
import {rawDigest} from '../lib/catalog-raw-provenance.mjs';
import {validateIntakeArchive} from '../lib/nonjp-intake-archive.mjs';
import {privateOwnerAcl, nonGrantingPolicy} from './private-storage.mjs';

// Bound to collector133347544382 and publisher133400799198, run77/attempt1.
// Both native logs verified this same archive on 16 November. Present existence
// is unknown until this observer reads it; none of its vehicle parts is read.
export const EUROPE_HISTORICAL_ARCHIVE = Object.freeze({market: 'europe', runId: '43879552529', attempt: '1',
  sourceSha: 'b2fe8f29448dd9ae7cc2ac0525ff55dcf765d38d',
  root: 'catalog/nonjp-intake/v1/europe/43879552529/1',
  manifestSha256: 'f1fc5e1f59a39036053b7530010b5ff18ec3244e41c9ed1daa7a20b4c750ebc5'});
export const EUROPE_HISTORICAL_ARCHIVE_LIMITS = Object.freeze({
  totalTimeoutMs: 90_000, requestTimeoutMs: 20_000, privacyBytes: 64 * 1024,
  manifestBytes: 4 * 1024 ** 2, reportBytes: 4 * 1024 ** 2, reportParts: 2,
  partWireBytes: 4 * 1024 ** 2, maxFiles: 4096, maxGets: 10, objectWireBytes: 20 * 1024 ** 2,
});
const PIN = EUROPE_HISTORICAL_ARCHIVE, LIMITS = EUROPE_HISTORICAL_ARCHIVE_LIMITS;
const MANIFEST = PIN.root + '/complete.json';
const BUCKET = '/' + RAW_GC_TARGET.bucket, PREFIX = BUCKET + '/' + RAW_GC_TARGET.prefix;
const SOURCE_IDS = ['mobile_de_open', 'autoscout_europe_open'];
const COUNTS = ['pages', 'listingRows', 'observations', 'duplicates', 'normalizationFailures',
  'outsideAge', 'withdrawn', 'detailAttempts', 'withImages', 'withNamedTables'];
const need = (condition, code) => {if (!condition) throw Error('europe_archive_' + code);};
const quantity = value => Number.isSafeInteger(value) && value >= 0;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function timestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return null;
  const time = Date.parse(value); return Number.isFinite(time) && new Date(time).toISOString() === value ? value : null;
}
function verifyPin(pin) {
  need(pin && ['market', 'runId', 'attempt', 'sourceSha', 'root'].every(key => pin[key] === PIN[key])
    && /^[a-f0-9]{64}$/.test(pin.manifestSha256 ?? ''), 'pin');
}
function checkedManifest(value, pin) {
  need(value?.owner?.revision === pin.sourceSha && value.owner.runId === pin.runId
    && value.owner.attempt === pin.attempt, 'producer');
  let manifest;
  try {manifest = validateIntakeArchive(value, pin.root, pin.manifestSha256);}
  catch {throw Error('europe_archive_manifest_integrity');}
  need(manifest.files.length <= LIMITS.maxFiles
    && manifest.collection.qualityStatus === 'configured_routes_finished', 'manifest_scope');
  const report = manifest.files.find(file => file.name === 'report.json');
  need(report.bytes <= LIMITS.reportBytes && report.parts.length > 0
    && report.parts.length <= LIMITS.reportParts, 'report_bound');
  return manifest;
}
function safeError(error) {
  const message = error && Object.getOwnPropertyDescriptor(error, 'message')?.value;
  return typeof message === 'string' && /^(?:europe_archive|raw_gc_s3)_[a-z0-9_]+$/.test(message)
    ? message : 'europe_archive_failed';
}
function abortable(promise, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => reject(Error('europe_archive_deadline'));
    signal.addEventListener('abort', abort, {once: true});
    Promise.resolve(promise).then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    if (signal.aborted) abort();
  });
}
async function privacyBody(response, signal) {
  const length = response.headers.get('content-length');
  need(length === null || /^\d+$/.test(length) && Number(length) <= LIMITS.privacyBytes, 'privacy_size');
  need(response.body, 'privacy_body');
  const reader = response.body.getReader(), parts = []; let bytes = 0, finished = false;
  try {
    for (;;) {
      const part = await abortable(reader.read(), signal);
      if (part.done) {finished = true; break;}
      bytes += part.value.byteLength; need(bytes <= LIMITS.privacyBytes, 'privacy_size'); parts.push(Buffer.from(part.value));
    }
    need(length === null || bytes === Number(length), 'privacy_size');
    return new TextDecoder('utf-8', {fatal: true}).decode(Buffer.concat(parts, bytes));
  } finally {if (!finished) {try {void reader.cancel().catch(() => {});} catch {}} reader.releaseLock();}
}

/** GET-only capability. The alternate digest is for synthetic offline fixtures;
 * the native observer below always passes the immutable PIN, never caller data. */
export function createEuropeHistoricalArchiveReader({environment = process.env, fetcher = fetch,
  clock = Date.now, signal, deadlineAt, pin = PIN} = {}) {
  verifyPin(pin);
  need(typeof fetcher === 'function' && typeof clock === 'function' && Number.isSafeInteger(deadlineAt), 'configuration');
  let pending = null, reads = 0, owner = null, privacyVerified = false, bound = false;
  const reportKeys = new Set(), seenParts = new Set();
  const counts = {totalGets: 0, bucketPrivacyGets: 0, objectAclGets: 0, objectGets: 0};
  async function guardedFetch(input, options) {
    const url = input instanceof URL ? input.href : input;
    need(typeof url === 'string' && pending?.url === url && options?.method === 'GET'
      && options.body === undefined && options.redirect === 'error'
      && [undefined, 'omit'].includes(options.credentials) && options.signal && !options.signal.aborted
      && clock() < deadlineAt && counts.totalGets < LIMITS.maxGets, 'request_scope');
    const {category, allowBody = true} = pending; pending = null; counts.totalGets++; counts[category]++;
    const response = await fetcher(input, {...options, credentials: 'omit'});
    if (!allowBody && response?.status !== 404) {
      try {void response?.body?.cancel().catch(() => {});} catch {}
      throw Error('europe_archive_object_acl_changed');
    }
    return response;
  }
  const transport = createReadOnlyRawGcS3Transport({environment, fetchImpl: guardedFetch, now: clock, signal,
    limits: {requests: 2 + LIMITS.reportParts, responseBytes: LIMITS.objectWireBytes}});
  async function privacyGet(key, query, category) {
    need(clock() < deadlineAt && !signal?.aborted, 'deadline');
    const requestSignal = AbortSignal.any([...(signal ? [signal] : []),
      AbortSignal.timeout(Math.max(1, Math.min(LIMITS.requestTimeoutMs, deadlineAt - clock())))]);
    const signed = signRawGcS3Request({method: 'GET', host: new URL(RAW_GC_TARGET.endpoint).host,
      path: key === null ? BUCKET : PREFIX + key, query, body: '', region: 'us-east-1',
      accessKeyId: environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,
      secretAccessKey: environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY, at: clock()});
    const url = RAW_GC_TARGET.endpoint + signed.canonicalPath + '?' + signed.canonicalQuery;
    need(pending === null, 'request_scope'); pending = {url, category}; let response;
    try {
      response = await abortable(guardedFetch(url, {method: 'GET', headers: signed.headers,
        redirect: 'error', credentials: 'omit', signal: requestSignal}), requestSignal);
      need(response instanceof Response && !response.redirected && (!response.url || response.url === url), 'privacy_origin');
      need(response.status === 200 || response.status === 404, 'privacy_http');
      if (response.status === 404 && key !== null) {await response.body?.cancel(); return {status: 404, body: null};}
      return {status: response.status, body: await privacyBody(response, requestSignal)};
    } catch (error) {try {void response?.body?.cancel().catch(() => {});} catch {} throw error;}
    finally {pending = null;}
  }
  async function privateBucket() {
    if (privacyVerified) return;
    const acl = await privacyGet(null, {acl: ''}, 'bucketPrivacyGets');
    need(acl.status === 200, 'bucket_acl');
    try {owner = privateOwnerAcl(acl.body);} catch {throw Error('europe_archive_bucket_acl');}
    const policy = await privacyGet(null, {policy: ''}, 'bucketPrivacyGets');
    try {nonGrantingPolicy(policy.status, policy.body);} catch {throw Error('europe_archive_bucket_policy');}
    privacyVerified = true;
  }
  return Object.freeze({
    stats: () => ({...counts, bucketPrivacyVerified: privacyVerified, transport: transport.stats()}),
    bindManifest(value) {
      need(!bound, 'manifest_rebind'); const manifest = checkedManifest(value, pin);
      for (const part of manifest.files.find(file => file.name === 'report.json').parts) reportKeys.add(part.key);
      bound = true;
    },
    async readJson(key) {
      need(typeof key === 'string' && (key === MANIFEST ? reads < 2
        : bound && reportKeys.has(key) && !seenParts.has(key)), 'read_scope');
      if (key === MANIFEST) reads++; else seenParts.add(key);
      await privateBucket();
      const acl = await privacyGet(key, {acl: ''}, 'objectAclGets');
      if (acl.status === 200) {
        try {need(privateOwnerAcl(acl.body) === owner, 'object_acl');}
        catch {throw Error('europe_archive_object_acl');}
      }
      const url = RAW_GC_TARGET.endpoint + PREFIX + key;
      need(pending === null, 'request_scope'); pending = {url, category: 'objectGets', allowBody: acl.status === 200};
      try {
        const result = await transport.readJson({target: RAW_GC_TARGET, key,
          maxBytes: key === MANIFEST ? LIMITS.manifestBytes : LIMITS.partWireBytes,
          deadline: Math.min(deadlineAt, clock() + LIMITS.requestTimeoutMs)});
        need(!result.found || acl.status === 200, 'object_acl_changed'); return result;
      } finally {pending = null;}
    },
  });
}

function summarizeReport(value, checkedAt) {
  need(value?.version === 1 && value.market === 'europe' && value.mode === 'source_observations'
    && value.qualityStatus === 'configured_routes_finished' && Array.isArray(value.partialSources)
    && value.partialSources.length === 0 && timestamp(value.startedAt) && timestamp(value.completedAt)
    && value.startedAt <= value.completedAt && Date.parse(value.completedAt) <= checkedAt, 'report_shape');
  need(Array.isArray(value.sources) && value.sources.length === SOURCE_IDS.length
    && new Set(value.sources.map(row => row?.sourceId)).size === SOURCE_IDS.length, 'report_sources');
  const sources = SOURCE_IDS.map(sourceId => {
    const row = value.sources.find(source => source?.sourceId === sourceId);
    need(row && row.stopReason === 'source_finished' && COUNTS.every(key => quantity(row[key]))
      && Array.isArray(row.errors), 'report_source_shape');
    return {sourceId, stopReason: row.stopReason, ...Object.fromEntries(COUNTS.map(key => [key, row[key]])),
      recordedErrors: row.errors.length};
  });
  const totalObservations = sources.reduce((sum, row) => sum + row.observations, 0);
  need(quantity(totalObservations), 'report_count');
  return {sourceStartedAt: value.startedAt, sourceCompletedAt: value.completedAt,
    configuredRoutesFinished: true, reportCompletedFlag: typeof value.completed === 'boolean' ? value.completed : null,
    totalObservations, sources};
}

async function readBoundReport(io, manifest) {
  const file = manifest.files.find(row => row.name === 'report.json'), parts = [];
  for (const part of file.parts) {
    const result = await io.readJson(part.key); need(result?.found === true, 'report_part_missing');
    const wire = result.value;
    need(wire?.version === 1 && wire.encoding === 'gzip-base64' && wire.bytes === part.bytes
      && wire.sha256 === part.sha256 && typeof wire.payload === 'string'
      && wire.payload.length <= LIMITS.partWireBytes, 'report_part_shape');
    try {
      const compressed = Buffer.from(wire.payload, 'base64');
      need(compressed.toString('base64') === wire.payload, 'report_part_base64');
      const bytes = gunzipSync(compressed, {maxOutputLength: 2 * 1024 ** 2});
      need(bytes.length === part.bytes && hash(bytes) === part.sha256, 'report_part_integrity'); parts.push(bytes);
    } catch (error) {
      const code = safeError(error); throw Error(code === 'europe_archive_failed' ? 'europe_archive_report_part_integrity' : code);
    }
  }
  const bytes = Buffer.concat(parts);
  need(bytes.length === file.bytes && hash(bytes) === file.sha256, 'report_file_integrity');
  let report;
  try {report = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));}
  catch {throw Error('europe_archive_report_json');}
  // Legacy report.json is pretty-printed. Its actual file hash and the compact
  // parsed reportDigest are two different checks, both retained here.
  need(rawDigest(report) === manifest.reportDigest, 'report_semantic_integrity');
  return report;
}

/** Inspect one supplied read-only capability. No supplier, storage mutation,
 * reader claim, lease or publication helper is imported or called here. */
export async function inspectEuropeHistoricalArchive({io, pin = PIN, clock = Date.now} = {}) {
  const report = {version: 1, kind: 'europe-historical-archive-observation-v1', market: 'europe',
    availabilityScope: 'manifest_report_only', historicalRunId: PIN.runId, historicalAttempt: 1,
    historicalSourceSha: PIN.sourceSha, passed: false, completed: false, status: 'failed', errorCode: null,
    checkedAt: null, manifestAndReportAvailable: false, manifestUnchanged: false, summary: null,
    readOnly: true, providerRequests: 0, siteRequests: 0, hostRequests: 0, storageWrites: 0,
    storageListRequests: 0, storageHeadRequests: 0, leaseAcquired: false, readerPinCreated: false,
    vehiclePayloadPartsRead: 0, completeArchiveRestored: false, currentInventoryVerified: false,
    new2015CoverageVerified: false, collectionStarted: false, publicationStarted: false, retries: 0};
  try {
    verifyPin(pin); const at = clock(); need(Number.isSafeInteger(at) && at > 0, 'clock');
    report.checkedAt = new Date(at).toISOString();
    need(io && typeof io.readJson === 'function' && typeof io.bindManifest === 'function'
      && !io.writeJson && !io.deleteBatch, 'read_port');
    const before = await io.readJson(MANIFEST);
    if (before?.found === false) {report.passed = true; report.completed = true; report.status = 'absent'; return report;}
    need(before?.found === true, 'manifest_missing');
    const manifest = checkedManifest(before.value, pin); io.bindManifest(manifest);
    const saved = await readBoundReport(io, manifest);
    report.summary = summarizeReport(saved, at);
    report.summary.archiveCollectionCompleteFlag = manifest.collection.complete;
    const reportFile = manifest.files.find(file => file.name === 'report.json');
    report.summary.files = {count: manifest.files.length, totalUncompressedBytes: manifest.totalBytes,
      reportBytes: reportFile.bytes, reportParts: reportFile.parts.length,
      rawPageFiles: manifest.files.filter(file => file.name.startsWith('raw-')).length,
      observationFiles: manifest.files.filter(file => file.name !== 'report.json' && !file.name.startsWith('raw-')).length};
    const after = await io.readJson(MANIFEST);
    need(after?.found === true && rawDigest(after.value) === pin.manifestSha256
      && after.etag === before.etag && after.bytes === before.bytes, 'manifest_changed');
    report.manifestUnchanged = true; report.manifestAndReportAvailable = true;
    report.passed = true; report.completed = true; report.status = 'available_manifest_report';
  } catch (error) {report.errorCode = safeError(error);}
  return report;
}

export async function observeEuropeHistoricalArchive({environment = process.env, fetcher = fetch, clock = Date.now} = {}) {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), LIMITS.totalTimeoutMs);
  let io;
  try {
    const started = clock(); need(Number.isSafeInteger(started) && started > 0, 'clock');
    io = createEuropeHistoricalArchiveReader({environment, fetcher, clock, pin: PIN,
      signal: controller.signal, deadlineAt: started + LIMITS.totalTimeoutMs});
    return {...await inspectEuropeHistoricalArchive({io, pin: PIN, clock}), requests: io.stats()};
  } catch (error) {
    const result = await inspectEuropeHistoricalArchive({io: null, clock});
    return {...result, errorCode: safeError(error), requests: io?.stats() ?? null};
  } finally {clearTimeout(timer); controller.abort();}
}
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';

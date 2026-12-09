import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createEuropeRegStorage} from './catalog-next/europe-reg-storage.mjs';
import {createEuropeSourceIdentity, EUROPE_SOURCE_SCOPE, readEuropeSourceJson} from './catalog-next/europe-contract.mjs';
import {checkedEuropeSourceArchiveReceipt, europeSourceArchiveKey} from './catalog-next/europe-source-archive.mjs';
import {restoreEuropeCompleteSource, validateEuropeCompleteSourceReference} from './catalog-next/europe-source-reuse.mjs';
import {openEuropeSourceDisk} from './catalog-next/europe-source-disk.mjs';
import {openEuropeSavedSource} from './catalog-next/europe-intake.mjs';
import {normalizeSavedEuropeOffer} from './catalog-next/europe-offer.mjs';
import {EUROPE_PREPARATION_PIN, verifyEuropePreparationInvocation} from './europe-preparation-state-readonly.mjs';

// One immutable failed preparation, not a configurable source or recovery job.
export const EUROPE_URL_SOURCE_REFERENCE = Object.freeze(validateEuropeCompleteSourceReference({
  version: 1, kind: 'europe-complete-source-reuse-v1',
  identity: createEuropeSourceIdentity({runId: EUROPE_PREPARATION_PIN.runId, attempt: EUROPE_PREPARATION_PIN.attempt,
    producerSha: EUROPE_PREPARATION_PIN.producerSha, scope: EUROPE_SOURCE_SCOPE}),
  archiveReceiptSha256: '897320d02861a5c5d8ff534dc093250e1bd74edd1da1e3aa02a359cf5dc56fbd',
  pages: 5357, count: 107121,
}));
export const EUROPE_URL_DIAGNOSTIC_LIMITS = Object.freeze({workMs: 15 * 60000, requestMs: 20000,
  maxGets: 800, receiptBytes: 64 * 1024 ** 2, reportBytes: 64 * 1024,
  maxShapes: 32, maxCurrencies: 32, windowFirst: 1089, windowLast: 1152});
export const EUROPE_URL_DIAGNOSTIC_REPORT = 'europe-source-url-readonly.json';
const REF = EUROPE_URL_SOURCE_REFERENCE, LIMIT = EUROPE_URL_DIAGNOSTIC_LIMITS;
const RECEIPT = europeSourceArchiveKey(REF.identity);
const ORIGIN = 'https://s3.regru.cloud', BUCKET = '/avtocena-staging-8120751';
const PREFIX = BUCKET + '/migration-staging/full-20261011/';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const errorCodes = new WeakMap();
const failure = code => {const error = Error('europe_source_url_observation_failed'); errorCodes.set(error, code); return error;};
const need = (value, code) => {if (!value) throw failure(code);};
const scalar = value => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';

/** A pure verifier is independently testable with real, synthetic writer
 * receipts. The network observer always passes the fixed reference above. */
export function checkedEuropeUrlArchiveReceipt(raw, reference = REF) {
  try {
    reference = validateEuropeCompleteSourceReference(reference);
    need(raw instanceof Uint8Array && raw.length > 0 && raw.length <= LIMIT.receiptBytes
      && hash(raw) === reference.archiveReceiptSha256, 'archive_receipt');
    const receipt = checkedEuropeSourceArchiveReceipt(readEuropeSourceJson(raw), {identity: reference.identity});
    const complete = readEuropeSourceJson(Buffer.from(receipt.completeJson));
    need(complete.pages === reference.pages && complete.count === reference.count, 'archive_receipt');
    if (reference.archiveReceiptSha256 === REF.archiveReceiptSha256) need(receipt.parts.length === 119
      && receipt.rawBytes === 991197229 && receipt.storedBytes === 225639386, 'archive_receipt');
    return receipt;
  } catch {throw failure('archive_receipt');}
}

function abortable(promise, signal) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, value) => {if (settled) return; settled = true; signal.removeEventListener('abort', abort); fn(value);};
    const abort = () => finish(reject, failure('deadline'));
    signal.addEventListener('abort', abort, {once: true});
    Promise.resolve(promise).then(value => finish(resolve, value), () => finish(reject, failure('read_failed')));
    if (signal.aborted) abort();
  });
}

/** GET-only allowlist. Part paths are admitted only by the exact pinned,
 * structurally verified receipt. No LIST, provider, host, state or lease path. */
export function createEuropeUrlRequestGuard({fetcher, clock = Date.now, deadlineAt} = {}) {
  need(typeof fetcher === 'function' && typeof clock === 'function', 'configuration');
  const started = clock();
  need(Number.isSafeInteger(started) && Number.isSafeInteger(deadlineAt)
    && deadlineAt > started && deadlineAt <= started + LIMIT.workMs, 'deadline');
  const permitted = new Map([[ORIGIN + BUCKET + '?acl=', 'bucketPrivacyGets'],
    [ORIGIN + BUCKET + '?policy=', 'bucketPrivacyGets']]);
  const add = (key, kind) => {
    permitted.set(ORIGIN + PREFIX + key + '?acl=', 'objectAclGets');
    permitted.set(ORIGIN + PREFIX + key, kind);
  };
  add(RECEIPT, 'receiptGets');
  const counts = {gets: 0, bucketPrivacyGets: 0, objectAclGets: 0, receiptGets: 0, partGets: 0};
  let previous = started;
  const check = () => {
    const now = clock(); need(Number.isSafeInteger(now) && now >= previous && now < deadlineAt, 'deadline');
    previous = now; return now;
  };
  return Object.freeze({counts: () => ({...counts}), check,
    authorizeReceipt(raw) {
      check(); const receipt = checkedEuropeUrlArchiveReceipt(raw, REF);
      for (const part of receipt.parts) add(part.key, 'partGets');
      return receipt;
    },
    async fetch(input, options) {
      const now = check();
      need(typeof input === 'string' && permitted.has(input) && options?.method === 'GET'
        && options.body === undefined && options.redirect === 'error'
        && [undefined, 'omit'].includes(options.credentials) && options.signal && !options.signal.aborted, 'request_scope');
      need(counts.gets < LIMIT.maxGets, 'request_limit');
      counts.gets++; counts[permitted.get(input)]++;
      const signal = AbortSignal.any([options.signal, AbortSignal.timeout(Math.min(LIMIT.requestMs, deadlineAt - now))]);
      const response = await abortable(fetcher(input, {...options, credentials: 'omit', signal}), signal);
      need(response instanceof Response && !response.redirected && (!response.url || response.url === input), 'read_failed');
      check(); need(!signal.aborted, 'deadline'); return response;
    }});
}

/** Every emitted value is a closed enum, boolean or count. The input URL,
 * unknown hostname/path, query values, listing IDs and payload never escape. */
export function classifyEuropeSourceUrl(row) {
  const value = row?.data?.url, text = scalar(value), id = scalar(row?.inner_id);
  const result = {valueType: value == null ? 'missing' : typeof value === 'string' ? 'string'
    : typeof value === 'number' ? 'number' : 'other', empty: !text, parseable: false,
  protocol: 'missing', hostname: 'missing', path: 'missing', pathIdMatches: false,
  queryIdMatches: false, queryIdCount: 'zero', hashPresent: false, authPresent: false, portPresent: false,
  identityMatches: /^\d{1,32}$/.test(id) && scalar(row?.data?.inner_id) === id};
  if (!text) return result;
  let url; try {url = new URL(text);} catch {result.protocol = 'unparseable'; return result;}
  result.parseable = true;
  result.protocol = url.protocol === 'https:' ? 'https' : url.protocol === 'http:' ? 'http' : 'other';
  result.hostname = ['suchen.mobile.de', 'www.mobile.de', 'mobile.de', 'm.mobile.de'].includes(url.hostname) ? url.hostname : 'other';
  result.path = url.pathname === '/fahrzeuge/details.html' ? 'fahrzeuge_details_html'
    : url.pathname === '/fahrzeuge/details' ? 'fahrzeuge_details'
    : url.pathname.startsWith('/auto-inserat/') ? 'auto_inserat'
    : url.pathname.startsWith('/wohnmobil-inserat/') ? 'wohnmobil_inserat'
    : url.pathname.startsWith('/motorrad-inserat/') ? 'motorrad_inserat'
    : url.pathname.startsWith('/lkw-inserat/') ? 'lkw_inserat' : 'other';
  result.pathIdMatches = url.pathname.endsWith('/' + id + '.html');
  result.queryIdMatches = url.searchParams.get('id') === id;
  const ids = url.searchParams.getAll('id').length;
  result.queryIdCount = ids === 0 ? 'zero' : ids === 1 ? 'one' : 'multiple';
  result.hashPresent = Boolean(url.hash); result.authPresent = Boolean(url.username || url.password); result.portPresent = Boolean(url.port);
  return result;
}

const counts = () => ({rows: 0, normalizedRows: 0, rejectedRows: 0,
  firstFailureOrdinal: null, firstSourceUrlFailureOrdinal: null,
  errors: {source_url: 0, currency: 0, identity: 0, observed_at: 0, other: 0},
  sourceUrlShapes: [], sourceUrlShapeOverflowRows: 0, currencyErrors: [], currencyOverflowRows: 0});
function countRow(result, row, observedAt, ordinal) {
  result.rows++;
  try {normalizeSavedEuropeOffer(row, observedAt); result.normalizedRows++; return;}
  catch (error) {
    const code = ['source_url', 'currency', 'identity', 'observed_at'].find(name => error?.message === 'europe_offer_' + name) ?? 'other';
    result.rejectedRows++; result.errors[code]++;
    result.firstFailureOrdinal ??= ordinal;
    if (code === 'source_url') {
      result.firstSourceUrlFailureOrdinal ??= ordinal;
      const shape = classifyEuropeSourceUrl(row), key = JSON.stringify(shape);
      const group = result.sourceUrlShapes.find(item => JSON.stringify(item.shape) === key);
      if (group) group.rows++;
      else if (result.sourceUrlShapes.length < LIMIT.maxShapes) result.sourceUrlShapes.push({shape, rows: 1});
      else result.sourceUrlShapeOverflowRows++;
    }
    if (code === 'currency') {
      const value = row?.data?.currency;
      const currency = typeof value === 'string' && /^[A-Z]{3}$/.test(value) ? value : 'other';
      const group = result.currencyErrors.find(item => item.currency === currency);
      if (group) group.rows++;
      else if (result.currencyErrors.length < LIMIT.maxCurrencies) result.currencyErrors.push({currency, rows: 1});
      else result.currencyOverflowRows++;
    }
  }
}

/** Uses the unchanged strict disk + full saved-chain verifier. All rows reach
 * the actual current normalizer; no pricing, exclusion or source admission. */
export async function scanEuropeRestoredSource({restored, clock = Date.now, check = () => {}, onWindow = () => {}} = {}) {
  need(restored?.local && typeof clock === 'function' && typeof check === 'function' && typeof onWindow === 'function', 'configuration');
  check();
  const opened = await openEuropeSourceDisk({filename: restored.local.filename, expectedSha256: restored.local.sha256});
  const source = await openEuropeSavedSource({identity: restored.identity, storage: opened.storage,
    now: () => {check(); return new Date(clock()).toISOString();}});
  const all = counts(), window = counts(); let emitted = false;
  for await (const row of source.rows()) {
    check(); countRow(all, row, source.sourceObservedAt, all.rows + 1);
    if (all.rows >= LIMIT.windowFirst && all.rows <= LIMIT.windowLast) countRow(window, row, source.sourceObservedAt, all.rows);
    if (all.rows === LIMIT.windowLast) {await onWindow(structuredClone(window)); emitted = true;}
  }
  need(all.rows === restored.summary.count && source.complete.count === all.rows, 'scan_count');
  check();
  if (!emitted) await onWindow(structuredClone(window));
  return {all, window, normalizationPassed: all.rejectedRows === 0};
}

const emptyReport = () => ({version: 1, kind: 'europe-source-url-readonly-v1', diagnosticOnly: true,
  observationCompleted: false, status: 'failed', phase: 'starting', sourceReceiptSha256: null, completedAt: null,
  sourcePages: null, sourceRows: null, archiveParts: null, archiveRawBytes: null, archiveStoredBytes: null,
  actualPartBytesVerified: false, sourceChainVerified: false, allSourceRowsScanned: false,
  normalizationPassed: null, window: null, all: null, temporaryFilesRemoved: false,
  requests: {gets: 0, bucketPrivacyGets: 0, objectAclGets: 0, receiptGets: 0, partGets: 0},
  providerRequests: 0, hostRequests: 0, storageWrites: 0, stateReads: 0, stateWrites: 0, leaseRequests: 0,
  sitePublicationVerified: false, releaseAuthority: false});

export async function observeEuropeSourceUrls({environment = process.env, fetcher = globalThis.fetch, clock = Date.now,
  onWindow = () => {}} = {}) {
  const report = emptyReport(); let guard, directory;
  try {
    const deadlineAt = clock() + LIMIT.workMs;
    guard = createEuropeUrlRequestGuard({fetcher, clock, deadlineAt});
    const storage = createEuropeRegStorage({environment, fetcher: guard.fetch, clock});
    report.phase = 'bucket_privacy'; await storage.assertPrivateBucket();
    need(typeof environment.RUNNER_TEMP === 'string' && path.isAbsolute(environment.RUNNER_TEMP)
      && await fs.realpath(environment.RUNNER_TEMP) === environment.RUNNER_TEMP, 'temporary_directory');
    directory = await fs.mkdtemp(path.join(environment.RUNNER_TEMP, 'europe-url-observation-'));
    await fs.chmod(directory, 0o700);
    const reader = Object.freeze({async read(key, options) {
      guard.check(); const raw = await storage.source.read(key, options);
      if (key === RECEIPT) guard.authorizeReceipt(raw);
      return raw;
    }});
    report.phase = 'verified_source_restore';
    // This diagnostic has no mutable authority to acquire. The callback checks
    // its own fixed read budget; restore still checks every original hash/date.
    const restored = await restoreEuropeCompleteSource({reference: REF, storage: reader,
      outputDirectory: path.join(directory, 'source'), assertAuthority: async () => {guard.check(); return true;},
      deadlineAt, clock: () => new Date(clock()).toISOString()});
    Object.assign(report, {sourceReceiptSha256: restored.sourceReceiptSha256, completedAt: restored.summary.completedAt,
      sourcePages: restored.summary.pages, sourceRows: restored.summary.count, archiveParts: 119,
      archiveRawBytes: 991197229, archiveStoredBytes: 225639386, actualPartBytesVerified: true, sourceChainVerified: true});
    report.phase = 'normalizer_scan';
    const result = await scanEuropeRestoredSource({restored, clock, check: guard.check,
      onWindow: async window => {report.window = window; await onWindow({version: 1, kind: 'europe-source-url-window-v1',
        diagnosticOnly: true, actualPartBytesVerified: true, sourceChainVerified: true, window});}});
    Object.assign(report, result, {allSourceRowsScanned: true, observationCompleted: true, status: 'observed', phase: 'scan_complete'});
  } catch (error) {report.errorCode = errorCodes.get(error) ?? 'observation_failed';}
  finally {
    if (directory) {
      try {await fs.rm(directory, {recursive: true, force: true}); report.temporaryFilesRemoved = true;}
      catch {report.status = 'failed'; report.observationCompleted = false; report.errorCode = 'temporary_cleanup';}
    }
  }
  if (guard) report.requests = guard.counts();
  return report;
}

async function main() {
  let report = emptyReport(); report.phase = 'invocation';
  try {
    need(process.argv.length === 3 && ['--verify', '--observe'].includes(process.argv[2]), 'arguments');
    verifyEuropePreparationInvocation();
    if (process.argv[2] === '--verify') {
      process.stdout.write(JSON.stringify({version: 1, kind: 'europe-source-url-invocation-v1', verified: true}) + '\n'); return;
    }
    report = await observeEuropeSourceUrls({onWindow: value => process.stdout.write(JSON.stringify(value) + '\n')});
    verifyEuropePreparationInvocation();
  } catch (error) {report.observationCompleted = false; report.status = 'failed'; report.errorCode = errorCodes.get(error) ?? 'observation_failed';}
  if (process.argv[2] === '--observe') {
    try {
      const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
      need(bytes.length <= LIMIT.reportBytes, 'report_size');
      await fs.writeFile(EUROPE_URL_DIAGNOSTIC_REPORT, bytes, {flag: 'wx', mode: 0o600});
    } catch {report.status = 'failed'; report.observationCompleted = false; report.errorCode = 'report_write_failed';}
  }
  process.stdout.write(JSON.stringify(report) + '\n');
  if (!report.observationCompleted) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main();

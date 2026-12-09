import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createEuropeRegStorage} from './catalog-next/europe-reg-storage.mjs';
import {createEuropeSourceIdentity, EUROPE_SOURCE_SCOPE, readEuropeSourceJson} from './catalog-next/europe-contract.mjs';
import {checkedEuropeSourceArchiveReceipt} from './catalog-next/europe-source-archive.mjs';
import {EUROPE_REG_GENERATION_FILES} from './catalog-next/europe-reg-keys.mjs';

// The completed source remains owned by the first bootstrap. The retry reuses
// that archive but writes its own generation. Neither fixed pin is an input.
export const EUROPE_PREPARATION_PIN = Object.freeze({runId: '48237367830', attempt: '1',
  producerSha: 'f2ddb2624001554a96ee15605cdfc8d5863961e9',
  runtimeSha: 'd507e2cf1b5821d47497023e79150a45ea57a8af'});
export const EUROPE_PREPARATION_GENERATION_PIN = Object.freeze({runId: '48250285356', attempt: '1',
  producerSha: 'e0efeafb0c5d4a0a24d3cc8bcb9d732ff03363eb',
  runtimeSha: 'd507e2cf1b5821d47497023e79150a45ea57a8af'});
const PIN = EUROPE_PREPARATION_PIN;
const GENERATION_PIN = EUROPE_PREPARATION_GENERATION_PIN;
const RUN_ROOT = `catalog/market-rebuild/v1/europe/runs/${PIN.runId}/${PIN.attempt}/`;
export const EUROPE_PREPARATION_GENERATION_ROOT = `catalog/market-rebuild/v1/europe/runs/${GENERATION_PIN.runId}/${GENERATION_PIN.attempt}/generation`;
export const EUROPE_PREPARATION_RECEIPTS = Object.freeze({
  source: RUN_ROOT + 'source/PACKED_COMPLETE.json', generation: EUROPE_PREPARATION_GENERATION_ROOT + '/complete.json'});
export const EUROPE_PREPARATION_INSTALL_FILES = Object.freeze(['GENERATION.json', 'details.sqlite', 'query.sqlite',
  'FILTER_SEMANTICS.json', 'FX_RECEIPT.json', 'RECONCILIATION.json', 'DISPOSITIONS.ndjson']);
export const EUROPE_PREPARATION_LIMITS = Object.freeze({workMs: 120000, requestMs: 20000,
  maxGets: 24, sourceReceiptBytes: 64 * 1024 ** 2, generationReceiptBytes: 8 * 1024 ** 2, reportBytes: 8192});
export const EUROPE_PREPARATION_REPORT = 'europe-preparation-state-readonly.json';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/europe-server-capacity.yml@refs/heads/main';
const ORIGIN = 'https://s3.regru.cloud', BUCKET = '/avtocena-staging-8120751';
const PREFIX = BUCKET + '/migration-staging/full-20261011/';
const PART = 8 * 1024 ** 2, RESERVE = 2 * 1024 ** 3, SHA = /^[a-f0-9]{64}$/;
const identity = createEuropeSourceIdentity({runId: PIN.runId, attempt: PIN.attempt,
  producerSha: PIN.producerSha, scope: EUROPE_SOURCE_SCOPE});
const errorCodes = new WeakMap();
const failure = code => {const error = Error('europe_preparation_observation_failed'); errorCodes.set(error, code); return error;};
const need = (value, code) => {if (!value) throw failure(code);};
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const positive = value => Number.isSafeInteger(value) && value > 0;
const exact = (value, names) => object(value) && Object.keys(value).sort().join(',') === [...names].sort().join(',');
const checkedSum = values => values.reduce((total, value) => {
  need(Number.isSafeInteger(value) && value >= 0 && Number.isSafeInteger(total + value), 'receipt_size');
  return total + value;
}, 0);

function abortable(promise, signal) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return; settled = true; signal.removeEventListener('abort', abort); callback(value);
    };
    const abort = () => finish(reject, failure('deadline'));
    signal.addEventListener('abort', abort, {once: true});
    Promise.resolve(promise).then(value => finish(resolve, value), () => finish(reject, failure('read_failed')));
    if (signal.aborted) abort();
  });
}

/** No LIST, object part, source provider, host, lease or mutable-state request
 * can reach the transport, even if a reused storage method is called in error. */
export function createEuropePreparationRequestGuard({fetcher, clock = Date.now, deadlineAt} = {}) {
  need(typeof fetcher === 'function' && typeof clock === 'function', 'configuration');
  const started = clock();
  need(Number.isSafeInteger(started) && Number.isSafeInteger(deadlineAt)
    && deadlineAt > started && deadlineAt <= started + EUROPE_PREPARATION_LIMITS.workMs, 'deadline');
  const permitted = new Map([[ORIGIN + BUCKET + '?acl=', 'bucketPrivacyGets'],
    [ORIGIN + BUCKET + '?policy=', 'bucketPrivacyGets']]);
  for (const key of Object.values(EUROPE_PREPARATION_RECEIPTS)) {
    permitted.set(ORIGIN + PREFIX + key + '?acl=', 'objectAclGets');
    permitted.set(ORIGIN + PREFIX + key, 'receiptGets');
  }
  const counts = {gets: 0, bucketPrivacyGets: 0, objectAclGets: 0, receiptGets: 0};
  let previous = started;
  return Object.freeze({counts: () => ({...counts}), async fetch(input, options) {
    const now = clock();
    need(Number.isSafeInteger(now) && now >= previous && now < deadlineAt, 'deadline'); previous = now;
    need(typeof input === 'string' && permitted.has(input) && options?.method === 'GET'
      && options.body === undefined && options.redirect === 'error'
      && [undefined, 'omit'].includes(options.credentials) && options.signal && !options.signal.aborted, 'request_scope');
    need(counts.gets < EUROPE_PREPARATION_LIMITS.maxGets, 'request_limit');
    counts.gets++; counts[permitted.get(input)]++;
    const signal = AbortSignal.any([options.signal,
      AbortSignal.timeout(Math.min(EUROPE_PREPARATION_LIMITS.requestMs, deadlineAt - now))]);
    const response = await abortable(fetcher(input, {...options, credentials: 'omit', signal}), signal);
    need(response instanceof Response && !response.redirected && (!response.url || response.url === input), 'read_failed');
    need(clock() < deadlineAt && !signal.aborted, 'deadline');
    return response;
  }});
}

export function summarizeEuropeSourceReceipt(raw) {
  try {
    need(raw instanceof Uint8Array && raw.length > 0 && raw.length <= EUROPE_PREPARATION_LIMITS.sourceReceiptBytes, 'source_receipt_invalid');
    const receipt = checkedEuropeSourceArchiveReceipt(readEuropeSourceJson(raw), {identity});
    const complete = JSON.parse(receipt.completeJson);
    return {completed: true, pages: complete.pages, rows: complete.count, parts: receipt.parts.length,
      rawBytes: receipt.rawBytes, storedBytes: receipt.storedBytes};
  } catch {throw failure('source_receipt_invalid');}
}

/** Receipt descriptors only: no archive-part download or SQLite access. Every
 * saved file/part is checked before summing the seven files the host installs. */
export function summarizeEuropeGenerationReceipt(raw) {
  try {
    need(raw instanceof Uint8Array && raw.length > 0 && raw.length <= EUROPE_PREPARATION_LIMITS.generationReceiptBytes, 'generation_receipt_invalid');
    const receipt = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(raw));
    need(Buffer.from(JSON.stringify(receipt)).equals(Buffer.from(raw)), 'generation_receipt_invalid');
    need(exact(receipt, ['version', 'kind', 'market', 'owner', 'root', 'binding', 'files', 'totalBytes', 'storedBytes',
      'published', 'liveCatalogWrites', 'deletions']) && receipt.version === 1
      && receipt.kind === 'europe-private-generation-v1' && receipt.market === 'europe'
      && receipt.root === EUROPE_PREPARATION_GENERATION_ROOT && receipt.published === false
      && receipt.liveCatalogWrites === 0 && receipt.deletions === 0, 'generation_receipt_invalid');
    need(exact(receipt.owner, ['runId', 'attempt', 'revision']) && receipt.owner.runId === GENERATION_PIN.runId
      && receipt.owner.attempt === GENERATION_PIN.attempt && receipt.owner.revision === GENERATION_PIN.producerSha, 'generation_receipt_invalid');
    const binding = receipt.binding;
    need(exact(binding, ['market', 'generationId', 'runtimeSha', 'sourceDescriptorSha256', 'generationManifestSha256'])
      && binding.market === 'europe' && binding.generationId === `gen_europe_${GENERATION_PIN.runId}_${GENERATION_PIN.attempt}`
      && binding.runtimeSha === GENERATION_PIN.runtimeSha && SHA.test(binding.sourceDescriptorSha256 ?? '')
      && SHA.test(binding.generationManifestSha256 ?? ''), 'generation_receipt_invalid');
    const expectedNames = [...EUROPE_REG_GENERATION_FILES].sort();
    need(Array.isArray(receipt.files) && receipt.files.length === expectedNames.length
      && receipt.files.every((file, index) => file?.name === expectedNames[index]), 'generation_receipt_invalid');
    let partCount = 0;
    for (const file of receipt.files) {
      need(exact(file, ['name', 'bytes', 'sha256', 'parts']) && positive(file.bytes) && SHA.test(file.sha256 ?? '')
        && Array.isArray(file.parts) && file.parts.length === Math.ceil(file.bytes / PART), 'generation_receipt_invalid');
      for (const [index, part] of file.parts.entries()) {
        need(exact(part, ['key', 'bytes', 'sha256', 'encoding', 'rawBytes', 'rawSha256'])
          && SHA.test(part.sha256 ?? '') && SHA.test(part.rawSha256 ?? '') && positive(part.bytes) && part.bytes <= PART
          && ['gzip', 'identity'].includes(part.encoding)
          && part.key === `${receipt.root}/files/${file.name}/${index}-${part.sha256}`
          && part.rawBytes === Math.min(PART, file.bytes - index * PART)
          && (part.encoding === 'gzip' ? part.bytes < part.rawBytes
            : part.bytes === part.rawBytes && part.sha256 === part.rawSha256), 'generation_receipt_invalid');
      }
      if (file.parts.length === 1) need(file.sha256 === file.parts[0].rawSha256, 'generation_receipt_invalid');
      partCount = checkedSum([partCount, file.parts.length]);
    }
    const byName = new Map(receipt.files.map(file => [file.name, file]));
    need(byName.get('SOURCE.json').sha256 === binding.sourceDescriptorSha256
      && byName.get('GENERATION.json').sha256 === binding.generationManifestSha256
      && receipt.totalBytes === checkedSum(receipt.files.map(file => file.bytes))
      && receipt.storedBytes === checkedSum(receipt.files.flatMap(file => file.parts.map(part => part.bytes))), 'generation_receipt_invalid');
    const hostInstallFileBytes = Object.fromEntries(EUROPE_PREPARATION_INSTALL_FILES.map(name => [name, byName.get(name).bytes]));
    const hostInstallBytes = checkedSum(Object.values(hostInstallFileBytes));
    return {completed: true, files: receipt.files.length, parts: partCount, totalBytes: receipt.totalBytes,
      storedBytes: receipt.storedBytes, hostInstallFileBytes, hostInstallBytes,
      requiredFreeBytesBeforeEmptyStage: checkedSum([hostInstallBytes, RESERVE])};
  } catch {throw failure('generation_receipt_invalid');}
}

const emptySource = () => ({completed: null, pages: null, rows: null, parts: null, rawBytes: null, storedBytes: null});
const emptyGeneration = () => ({completed: null, files: null, parts: null, totalBytes: null, storedBytes: null,
  hostInstallFileBytes: Object.fromEntries(EUROPE_PREPARATION_INSTALL_FILES.map(name => [name, null])),
  hostInstallBytes: null, requiredFreeBytesBeforeEmptyStage: null});
const emptyReport = () => ({version: 1, kind: 'europe-preparation-state-readonly-v1', diagnosticOnly: true,
  observationCompleted: false, receiptEvidenceOnly: true, actualPartBytesVerified: false,
  sitePublicationVerified: false, releaseAuthority: false, status: 'failed', phase: 'starting',
  source: emptySource(), generation: emptyGeneration(),
  requests: {gets: 0, bucketPrivacyGets: 0, objectAclGets: 0, receiptGets: 0},
  providerRequests: 0, hostRequests: 0, storageWrites: 0, stateReads: 0, stateWrites: 0, leaseRequests: 0});

export async function observeEuropePreparationState({environment = process.env, fetcher = globalThis.fetch, clock = Date.now} = {}) {
  const report = emptyReport(); let guard;
  try {
    const deadlineAt = clock() + EUROPE_PREPARATION_LIMITS.workMs;
    guard = createEuropePreparationRequestGuard({fetcher, clock, deadlineAt});
    const storage = createEuropeRegStorage({environment, fetcher: guard.fetch, clock});
    report.phase = 'bucket_privacy'; await storage.assertPrivateBucket();
    for (const [name, summarize] of [['source', summarizeEuropeSourceReceipt], ['generation', summarizeEuropeGenerationReceipt]]) {
      report.phase = name + '_receipt';
      const result = await storage.read(EUROPE_PREPARATION_RECEIPTS[name], {deadlineAt});
      report[name] = result.found ? summarize(result.data) : {...report[name], completed: false};
    }
    report.phase = report.generation.completed ? 'generation_receipt_complete'
      : report.source.completed ? 'source_receipt_complete' : 'no_complete_receipts';
    report.status = 'observed'; report.observationCompleted = true;
  } catch (error) {report.errorCode = errorCodes.get(error) ?? 'observation_failed';}
  if (guard) report.requests = guard.counts();
  return report;
}

export function verifyEuropePreparationInvocation({root = ROOT, environment = process.env} = {}) {
  need(environment.GITHUB_REPOSITORY === 'jeep-jim/AvtoCena' && environment.GITHUB_REPOSITORY_ID === '1289722938'
    && environment.GITHUB_REF === 'refs/heads/main' && environment.GITHUB_RUN_ATTEMPT === '1'
    && ['push', 'workflow_dispatch'].includes(environment.GITHUB_EVENT_NAME)
    && environment.GITHUB_WORKFLOW_REF === WORKFLOW && environment.GITHUB_JOB === 'inspect'
    && /^[1-9]\d*$/.test(environment.GITHUB_RUN_ID ?? '') && /^[a-f0-9]{40}$/.test(environment.GITHUB_SHA ?? '')
    && environment.GITHUB_WORKFLOW_SHA === environment.GITHUB_SHA, 'invocation');
  try {
    const git = args => execFileSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', ...args],
      {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 65536});
    need(git(['rev-parse', '--verify', 'HEAD']).trim() === environment.GITHUB_SHA, 'invocation');
    git(['diff', '--quiet', '--no-ext-diff', '--no-textconv', 'HEAD', '--']);
  } catch {throw failure('invocation');}
  return true;
}

async function main() {
  let report = emptyReport(); report.phase = 'invocation';
  try {
    need(process.argv.length === 3 && ['--verify', '--observe'].includes(process.argv[2]), 'arguments');
    verifyEuropePreparationInvocation();
    if (process.argv[2] === '--verify') {
      process.stdout.write(JSON.stringify({version: 1, kind: 'europe-preparation-invocation-v1', verified: true}) + '\n'); return;
    }
    report = await observeEuropePreparationState();
  } catch (error) {report.errorCode = errorCodes.get(error) ?? 'observation_failed';}
  if (process.argv[2] === '--observe') {
    try {
      const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
      need(bytes.length <= EUROPE_PREPARATION_LIMITS.reportBytes, 'report_size');
      await fs.writeFile(EUROPE_PREPARATION_REPORT, bytes, {flag: 'wx', mode: 0o600});
    } catch {report.status = 'failed'; report.observationCompleted = false; report.errorCode = 'report_write_failed';}
  }
  process.stdout.write(JSON.stringify(report) + '\n');
  if (!report.observationCompleted) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main();

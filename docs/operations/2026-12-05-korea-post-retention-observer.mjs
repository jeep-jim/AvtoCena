#!/usr/bin/env node
// One fresh output directory, at most two public GETs, after a verified completed
// native cleanup. Cancelled GC15 without a terminal report is not an input.
// The GC terminal JSON has no run ID: supply its SHA only after checking the native
// run/artifact. This program binds those exact bytes; it does not fetch GitHub.
// Usage: node docs/operations/2026-12-05-korea-post-retention-observer.mjs \
//   --gc-report /absolute/terminal-report.json --gc-report-sha256 SHA256 \
//   --output-dir /absolute/fresh-directory-outside-the-repository
import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {types as utilTypes} from 'node:util';
import {checkedKoreaLiveSearch} from '../../scripts/catalog-next/korea-local-live.mjs';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const PUBLIC_PROOF = fileURLToPath(new URL('./2026-12-05-korea-public-verification.json', import.meta.url));
const PUBLIC_SHA = '350b407567c6a4986b0b15ecffb6d65bedc2485e4b0bea4d808fca011f09ef49';
const ORIGIN = 'https://avtocena.com', CITY = 'Новокузнецк';
const EXPECTED = Object.freeze({
  baselineRuntimeSha: 'a2305966a5144be2aa3410a3826520bc63b785d4',
  servingRuntimeSha: '1d5bb7455c162a65bf06e1b20f392122badfad66',
  calculationVersion: '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90',
  generationId: 'gen_korea_47367462427_1',
  manifestSha256: 'a1f06bbb7222d333a67d185a7e3824f028a215356fcacaf0b6bd29834176bc6d',
  total: 120876, sourceObservedAt: '2026-12-04T06:30:04.800Z',
  pricingAsOf: '2026-12-04T15:53:07.516Z', city: CITY,
});
const SEARCH = '/api/catalog/search?' + new URLSearchParams({market: 'korea', city: CITY, pageSize: '24', page: '1'});
const REQUESTS = Object.freeze([
  {label: 'health', path: '/api/health', maxBytes: 65536, rawFile: 'health.json'},
  {label: 'current_korea_city', path: SEARCH, maxBytes: 4 * 1024 ** 2, rawFile: 'current-korea-search.json'},
]);
const PREFIX = 'korea_post_retention_', TOTAL_MS = 65000, REQUEST_MS = 30000;
const hash = raw => createHash('sha256').update(raw).digest('hex');
const need = (ok, code) => { if (!ok) throw Error(PREFIX + code); };
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const zero = (value, keys) => keys.every(key => value[key] === 0);
const COMMON_ZERO = ['acceptedStateWrites', 'intentStateWrites', 'providerRequests', 'applicationBuilds'];
const safeError = error => /^korea_post_retention_[a-z_]{1,80}$/.test(error?.message ?? '') ? error.message
  : /^korea_local_live_(search|items)$/.test(error?.message ?? '') ? PREFIX + 'search_contract' : PREFIX + 'observation_failed';
const ERROR_NAMES = new Set(['Error', 'TypeError', 'RangeError', 'SyntaxError', 'AbortError', 'TimeoutError', 'AggregateError']);
const TRANSPORT_CODES = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE',
  'ENETUNREACH', 'EHOSTUNREACH', 'ABORT_ERR', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET', 'UND_ERR_ABORTED', 'ERR_TLS_CERT_ALTNAME_INVALID',
  'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'ERR_SSL_WRONG_VERSION_NUMBER']);
const REQUEST_PHASES = new Set(['response_headers', 'response_validation', 'response_body',
  'response_output', 'response_json', 'response_identity']);
// Read only named data properties; never invoke diagnostic getters or serialize an error.
function errorField(value, key) {
  try {
    for (let depth = 0; value !== null && typeof value === 'object' && !utilTypes.isProxy(value) && depth < 3; depth++, value = Object.getPrototypeOf(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor) return Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
    }
  } catch { /* An opaque error still produces an unclassified bounded diagnostic. */ }
}
function failureDiagnostic(error, phase) {
  const describe = value => {
    const name = errorField(value, 'name'), code = errorField(value, 'code');
    return {errorName: ERROR_NAMES.has(name) ? name : 'UnknownError',
      transportCode: TRANSPORT_CODES.has(code) ? code : 'UNCLASSIFIED'};
  };
  const result = {phase: REQUEST_PHASES.has(phase) ? phase : 'unclassified', ...describe(error), causes: [], truncated: false};
  const queue = [{value: error, depth: 0}], seen = new Set();
  while (queue.length && seen.size < 8) {
    const {value, depth} = queue.shift();
    if (utilTypes.isProxy(value)) { result.truncated = true; continue; }
    if (!record(value)) continue;
    if (seen.has(value)) { result.truncated = true; continue; }
    seen.add(value);
    const description = describe(value), children = [], cause = errorField(value, 'cause');
    if (result.transportCode === 'UNCLASSIFIED' && description.transportCode !== 'UNCLASSIFIED') result.transportCode = description.transportCode;
    if (utilTypes.isProxy(cause)) result.truncated = true;
    else if (record(cause)) children.push(cause);
    const errors = description.errorName === 'AggregateError' ? errorField(value, 'errors') : undefined;
    if (utilTypes.isProxy(errors)) result.truncated = true;
    else if (Array.isArray(errors)) {
      if (errors.length > 4) result.truncated = true;
      for (let index = 0; index < Math.min(4, errors.length); index++) {
        const child = errorField(errors, String(index));
        if (utilTypes.isProxy(child)) result.truncated = true;
        else if (record(child)) children.push(child);
      }
    }
    if (!children.length || depth >= 3) {
      if (children.length) result.truncated = true;
      if (value !== error) {
        if (result.causes.length < 4) result.causes.push(description); else result.truncated = true;
      }
    } else for (const child of children) {
      if (seen.size + queue.length < 8) queue.push({value: child, depth: depth + 1}); else result.truncated = true;
    }
  }
  if (queue.length) result.truncated = true;
  return result;
}

function argumentsFrom(argv) {
  const allowed = ['--gc-report', '--gc-report-sha256', '--output-dir'], result = {};
  need(argv.length === 6, 'arguments');
  for (let i = 0; i < argv.length; i += 2) {
    need(allowed.includes(argv[i]) && !Object.hasOwn(result, argv[i]) && argv[i + 1], 'arguments');
    result[argv[i]] = argv[i + 1];
  }
  need(/^[a-f0-9]{64}$/.test(result['--gc-report-sha256']), 'gc_sha256');
  need(path.isAbsolute(result['--gc-report']) && path.isAbsolute(result['--output-dir']), 'absolute_paths');
  return result;
}
async function proof(filename, expectedSha) {
  const handle = await fs.open(filename, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    need(stat.isFile() && stat.size > 0 && stat.size <= 1024 ** 2, 'proof_size');
    const raw = await handle.readFile();
    need(raw.length === stat.size && hash(raw) === expectedSha, 'proof_sha256');
    return JSON.parse(raw.toString('utf8'));
  } finally { await handle.close(); }
}
export function checkedGc(value) {
  need(record(value) && value.version === 1 && value.kind === 'korea-retention-report-v1' && value.market === 'korea'
    && value.completed === true
    && value.pending === 0 && value.leaseReleased === true && value.hostSessionClosed !== false
    && !Object.hasOwn(value, 'errorCode') && zero(value, COMMON_ZERO), 'gc_not_complete');
  need(['collected', 'deletedObjects', 'deletedBytes', 'alreadyAbsentObjects'].every(key => count(value[key])), 'gc_counts');
  const generationCompleted = value.status === 'complete' && value.stage === 'complete';
  const completedBeforeThisRun = !Object.hasOwn(value, 'stage') && value.collected === 0
    && value.completionReceiptsWritten === 0 && value.completionReceiptsReused === 0
    && record(value.enqueue) && value.enqueue.completed === true && value.enqueue.enqueued === 0
    && value.enqueue.pending === 0 && value.enqueue.completedReceiptsSkipped === 2
    && (value.status === 'complete' && value.deletedObjects > 0
      || value.status === 'nothing_to_retire' && value.deletedObjects === 0 && value.deletedBytes === 0);
  need(generationCompleted || completedBeforeThisRun, 'gc_not_complete');
  for (const [key, kind, children, reviewed, extraZero] of [
    ['failedSourceCleanup', 'korea-failed-source-retention-report-v1', 'sources', 'reviewedSources', ['hostWrites']],
    ['abandonedGenerationCleanup', 'korea-abandoned-generation-retention-report-v1', 'generations', 'reviewedGenerations', ['sourceWrites', 'hostWrites']],
  ]) {
    const group = value[key];
    need(record(group) && group.version === 1 && group.kind === kind && group.market === 'korea'
      && group.completed === true && ['complete', 'already_empty'].includes(group.status)
      && group.remainingObjects === 0 && !Object.hasOwn(group, 'errorCode')
      && zero(group, [...COMMON_ZERO, ...extraZero]) && group[reviewed] === 2
      && Array.isArray(group[children]) && group[children].length === 2, 'gc_known_cleanup');
    need(group[children].every(row => record(row) && row.version === 1 && row.kind === kind && row.market === 'korea'
      && row.completed === true && ['complete', 'already_empty'].includes(row.status) && row.remainingObjects === 0
      && !Object.hasOwn(row, 'errorCode') && zero(row, [...COMMON_ZERO, ...extraZero])), 'gc_known_cleanup');
  }
  need(typeof value.finishedAt === 'string' && Number.isFinite(Date.parse(value.finishedAt))
    && Date.parse(value.finishedAt) <= Date.now(), 'gc_finished_at');
  return {kind: value.kind, completed: true, status: value.status,
    ...(Object.hasOwn(value, 'stage') ? {stage: value.stage} : {}), pending: 0,
    leaseReleased: true, finishedAt: value.finishedAt, collected: value.collected,
    deletedObjects: value.deletedObjects, deletedBytes: value.deletedBytes,
    failedSourcesCompleted: value.failedSourceCleanup.sources.length,
    abandonedGenerationsCompleted: value.abandonedGenerationCleanup.generations.length,
    forbiddenCountersZero: true};
}
function checkedPublic(value) {
  need(value?.version === 1 && value.kind === 'korea-public-verification-completion-v1'
    && value.completed === true && value.status === 'public_checks_complete' && value.core?.passed === true
    && value.target?.generationId === EXPECTED.generationId && value.target.manifestSha256 === EXPECTED.manifestSha256
    && value.target.runtimeSha === EXPECTED.baselineRuntimeSha && value.target.rows === EXPECTED.total
    && value.calculationVersion === EXPECTED.calculationVersion
    && value.requestAccounting?.postAcceptancePublicGets === 24, 'public_proof');
  return {sha256: PUBLIC_SHA, priorPublicGetRequests: 24, coreFinishedAt: value.core.finishedAt};
}
function checkedCity(value) {
  checkedKoreaLiveSearch(value, EXPECTED);
  need(value.total === EXPECTED.total && value.page === 1 && value.pageSize === 24 && value.items.length === 24
    && value.preparedKorea.sourceObservedAt === EXPECTED.sourceObservedAt
    && value.preparedKorea.pricingAsOf === EXPECTED.pricingAsOf, 'current_generation');
  let pricedRows = 0;
  for (const row of value.items) {
    const map = row.preparedKoreaCityPrices;
    need(row.preparedKoreaSelection.version === 1 && row.deliveryCity === CITY
      && record(map) && map.version === 1 && map.generationId === EXPECTED.generationId
      && record(map.values) && Object.hasOwn(map.values, CITY) && Object.hasOwn(map.values, 'Москва'), 'city_map');
    const price = map.values[CITY];
    need((price === null || typeof price === 'number' && Number.isFinite(price) && price > 0)
      && (row.totalRub ?? null) === price, 'city_value');
    if (price !== null) pricedRows++;
  }
  need(pricedRows > 0, 'priced_city_coverage');
  return {total: value.total, rows: value.items.length, uniqueRows: new Set(value.items.map(row => row.id)).size,
    minimumYearObserved: Math.min(...value.items.map(row => row.year)), city: CITY,
    savedCityValuesMatched: value.items.length, pricedRows, unknownPriceRows: value.items.length - pricedRows,
    orderedOfferIdsSha256: hash(JSON.stringify(value.items.map(row => row.id))),
    sourceObservedAt: value.preparedKorea.sourceObservedAt, pricingAsOf: value.preparedKorea.pricingAsOf};
}
async function run() {
  let report, output, deadline;
  try {
    const args = argumentsFrom(process.argv.slice(2));
    const gc = checkedGc(await proof(args['--gc-report'], args['--gc-report-sha256']));
    const prior = checkedPublic(await proof(PUBLIC_PROOF, PUBLIC_SHA));
    need(Number.isFinite(Date.parse(prior.coreFinishedAt)) && Date.parse(gc.finishedAt) > Date.parse(prior.coreFinishedAt), 'gc_chronology');
    const requested = path.resolve(args['--output-dir']);
    output = path.join(await fs.realpath(path.dirname(requested)), path.basename(requested));
    const relative = path.relative(await fs.realpath(REPO), output);
    need(relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative), 'output_outside_repository');
    await fs.mkdir(output, {mode: 0o700}); // Atomic once guard: an existing directory always refuses.
    const started = Date.now(); deadline = started + TOTAL_MS;
    report = {version: 1, kind: 'korea-post-retention-public-preservation-v1', passed: false,
      startedAt: new Date(started).toISOString(), expected: EXPECTED,
      prerequisites: {gc: {...gc, sha256: args['--gc-report-sha256']}, preGcPublicProof: prior},
      observerSha256: hash(await fs.readFile(fileURLToPath(import.meta.url))),
      scope: {origin: ORIGIN, method: 'GET', maximumRequests: 2, retries: 0, redirectsFollowed: 0,
        authenticated: false, totalTimeoutMs: TOTAL_MS, perRequestTimeoutMs: REQUEST_MS,
        healthByteLimit: REQUESTS[0].maxBytes, searchByteLimit: REQUESTS[1].maxBytes,
        currentSearchHasPreparedCut: false, repeatsFullPublicSuite: false, rawResponsesLocalOnly: true},
      requests: [], checks: []};
    for (const spec of REQUESTS) {
      const remaining = deadline - Date.now();
      need(report.requests.length < 2 && remaining > 0, 'request_budget');
      const url = new URL(spec.path, ORIGIN), metric = {label: spec.label, path: spec.path,
        status: null, bytes: 0, sha256: null, startedAt: new Date().toISOString()};
      need(url.origin === ORIGIN && !url.username && !url.password && !url.hash
        && !url.searchParams.has('preparedCut'), 'request_scope');
      report.requests.push(metric);
      let response, reader, phase = 'response_headers';
      try {
        response = await fetch(url, {method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store',
          headers: {Accept: 'application/json'}, signal: AbortSignal.timeout(Math.min(REQUEST_MS, remaining))});
        metric.status = response.status;
        phase = 'response_validation';
        need(response.status === 200 && response.url === url.href && !response.redirected, 'response_status');
        need(/^application\/json(?:;|$)/i.test(response.headers.get('content-type') ?? ''), 'response_type');
        need(response.body, 'response_body'); reader = response.body.getReader();
        const chunks = [];
        phase = 'response_body';
        while (true) {
          const next = await reader.read(); if (next.done) break;
          metric.bytes += next.value.byteLength;
          need(metric.bytes <= spec.maxBytes && Date.now() < deadline, 'response_budget');
          chunks.push(Buffer.from(next.value));
        }
        need(metric.bytes > 0, 'response_body');
        const raw = Buffer.concat(chunks, metric.bytes); metric.sha256 = hash(raw); metric.rawFile = spec.rawFile;
        phase = 'response_output';
        await fs.writeFile(path.join(output, spec.rawFile), raw, {mode: 0o600, flag: 'wx'});
        phase = 'response_json';
        const value = JSON.parse(raw.toString('utf8'));
        phase = 'response_identity';
        if (spec.label === 'health') {
          need(value?.ok === true && value.service === 'avtocena-web' && value.releaseSha === EXPECTED.servingRuntimeSha
            && value.calculationVersion === EXPECTED.calculationVersion, 'health_identity');
          report.checks.push({name: 'runtime_and_calculation_preserved', passed: true,
            runtimeSha: value.releaseSha, calculationVersion: value.calculationVersion});
        } else {
          need(response.headers.get('x-avtocena-korea-generation') === EXPECTED.generationId
            && response.headers.get('x-avtocena-korea-manifest') === EXPECTED.manifestSha256, 'generation_headers');
          report.checks.push({name: 'current_generation_and_saved_city_prices_preserved', passed: true,
            generationId: EXPECTED.generationId, manifestSha256: EXPECTED.manifestSha256, ...checkedCity(value)});
        }
      } catch (error) {
        metric.failureDiagnostic = failureDiagnostic(error, phase);
        throw error;
      } finally {
        if (reader) { await reader.cancel().catch(() => {}); reader.releaseLock(); }
        else await response?.body?.cancel().catch(() => {});
        metric.finishedAt = new Date().toISOString(); metric.elapsedMs = Date.parse(metric.finishedAt) - Date.parse(metric.startedAt);
      }
    }
    need(Date.now() <= deadline && report.requests.length === 2 && report.checks.length === 2, 'completion_budget');
    report.passed = true;
  } catch (error) {
    process.exitCode = 1;
    if (report) report.failure = safeError(error);
    else report = {version: 1, kind: 'korea-post-retention-public-preservation-v1', passed: false,
      failure: safeError(error), requests: [], checks: []};
  } finally {
    report.actualGetRequests = report.requests.length; report.finishedAt = new Date().toISOString();
    if (report.startedAt) report.elapsedMs = Date.parse(report.finishedAt) - Date.parse(report.startedAt);
    if (output && report.startedAt) {
      try { await fs.writeFile(path.join(output, 'aggregate.json'), JSON.stringify(report, null, 2) + '\n', {mode: 0o600, flag: 'wx'}); }
      catch { report.passed = false; report.failure = PREFIX + 'report_write'; process.exitCode = 1; }
    }
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await run();

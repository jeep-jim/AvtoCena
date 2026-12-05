import {createHash} from 'node:crypto';
import {types as utilTypes} from 'node:util';
import {signRawGcS3Request} from '../lib/catalog-raw-gc-s3.mjs';
import {privateOwnerAcl, nonGrantingPolicy} from './private-storage.mjs';

/** Stored administration evidence only. The native entry verifies invocation
 * before calling this module. Importing it performs no request or mutation. */
export const EUROPE_ADMIN_STATE_KEYS = Object.freeze({
  controls: 'catalog/operations/collection-controls-v1.json',
  operations: 'catalog/operations/markets/europe.json',
  policy: 'catalog/sources/mobile_de_open.json',
  health: 'catalog/health/mobile_de_open.json',
  scan: 'catalog/scans/mobile_de_open.json',
});
export const EUROPE_ADMIN_STATE_LIMITS = Object.freeze({
  maxRequests: 12, maxObjectGets: 5, totalTimeoutMs: 90_000, requestTimeoutMs: 20_000,
  privacyBytes: 64 * 1024, objectBytes: 1024 * 1024, reportBytes: 32 * 1024,
});
const EXPECTED = Object.freeze({YC_OBJECT_STORAGE_ENDPOINT: 'https://s3.regru.cloud',
  YC_OBJECT_STORAGE_REGION: 'us-east-1', YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751',
  YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/'});
const ORIGIN = EXPECTED.YC_OBJECT_STORAGE_ENDPOINT;
const BUCKET = '/' + EXPECTED.YC_OBJECT_STORAGE_BUCKET;
const PREFIX = BUCKET + '/' + EXPECTED.YC_OBJECT_STORAGE_PREFIX;
const SOURCE_IDS = Object.freeze(['mobile_de_open', 'autoscout_europe_open']);
const STOPS = new Set(['source_finished', 'source_cycle_finished', 'source_changes_finished', 'running',
  'retry_pending', 'collector_error', 'disk_budget', 'budget', 'cursor_loop', 'blocked', 'list_failed',
  'time_budget', 'blocked_detail', 'repeated_page', 'budget_mid_page', 'adapter_missing']);
const TRANSPORT_CODES = new Set(['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND', 'ECONNREFUSED',
  'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET', 'ABORT_ERR']);
const errors = new WeakMap();
const failure = (code, diagnostic = {}) => {
  const error = Error('europe_admin_state_observation_failed'); errors.set(error, {code, ...diagnostic}); return error;
};
const need = (value, code, diagnostic) => {if (!value) throw failure(code, diagnostic);};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) && !utilTypes.isProxy(value);
const own = (value, name) => record(value) && Object.hasOwn(value, name) ? value[name] : undefined;
const bit = value => typeof value === 'boolean' ? value : null;
const quantity = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const enumeration = (value, values) => values.has(value) ? value : null;
const timestamp = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return null;
  const millis = Date.parse(value); if (!Number.isFinite(millis)) return null;
  const canonical = new Date(millis).toISOString();
  return value === canonical || value === canonical.replace('.000Z', 'Z') ? canonical : null;
};
const counts = (row, names) => Object.fromEntries(names.map(name => [name, quantity(own(row, name))]));
const dates = (row, names) => Object.fromEntries(names.map(name => [name, timestamp(own(row, name))]));

function safeTransport(error) {
  const seen = new Set(); let node = error;
  for (let depth = 0; depth < 4 && record(node) && !seen.has(node); depth++) {
    seen.add(node);
    const code = Object.getOwnPropertyDescriptor(node, 'code');
    if (code && Object.hasOwn(code, 'value') && TRANSPORT_CODES.has(code.value)) return code.value;
    const cause = Object.getOwnPropertyDescriptor(node, 'cause');
    node = cause && Object.hasOwn(cause, 'value') ? cause.value : null;
  }
  return 'UNCLASSIFIED';
}
function abortable(promise, signal) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (callback, value) => {if (settled) return; settled = true; signal.removeEventListener('abort', abort); callback(value);};
    const abort = () => finish(reject, failure('deadline'));
    signal.addEventListener('abort', abort, {once: true});
    Promise.resolve(promise).then(value => finish(resolve, value), error => finish(reject, error));
    if (signal.aborted) abort();
  });
}
function cancel(body) {try {void Promise.resolve(body?.cancel()).catch(() => {});} catch {}}

/** The network boundary permits the twelve exact reads in their fixed order.
 * Writes, lists, duplicate reads and foreign URLs fail before fetch is called. */
export function createEuropeAdminStateRequestGuard({fetcher, clock = Date.now, deadlineAt} = {}) {
  need(typeof fetcher === 'function' && typeof clock === 'function' && Number.isSafeInteger(deadlineAt), 'configuration');
  const sequence = [ORIGIN + BUCKET + '?acl=', ORIGIN + BUCKET + '?policy=',
    ...Object.values(EUROPE_ADMIN_STATE_KEYS).flatMap(key => [ORIGIN + PREFIX + key + '?acl=', ORIGIN + PREFIX + key])];
  let index = 0;
  const totals = {totalGets: 0, bucketPrivacyGets: 0, objectAclGets: 0, objectGets: 0};
  return Object.freeze({
    counts: () => ({...totals}),
    async fetch(input, options) {
      need(Number.isSafeInteger(clock()) && clock() < deadlineAt, 'deadline');
      need(typeof input === 'string' && input === sequence[index] && index < sequence.length
        && options?.method === 'GET' && options.body === undefined && options.redirect === 'error'
        && options.credentials === 'omit' && options.signal && !options.signal.aborted, 'request_scope');
      index++; totals.totalGets++;
      if (index <= 2) totals.bucketPrivacyGets++;
      else if (input.endsWith('?acl=')) totals.objectAclGets++; else totals.objectGets++;
      return fetcher(input, options);
    },
  });
}

async function boundedBody(response, limit, signal) {
  const declared = response.headers?.get('content-length');
  if (declared !== null && declared !== undefined) need(/^\d{1,10}$/.test(declared)
    && Number(declared) <= limit, 'content_length');
  need(response.body && typeof response.body.getReader === 'function', 'response_body');
  const reader = response.body.getReader(), parts = []; let bytes = 0, finished = false;
  try {
    for (;;) {
      const part = await abortable(reader.read(), signal);
      if (part.done) {finished = true; break;}
      need(part.value instanceof Uint8Array, 'response_body');
      bytes += part.value.byteLength; need(bytes <= limit, 'body_limit'); parts.push(Buffer.from(part.value));
    }
    if (declared !== null && declared !== undefined && !response.headers?.get('content-encoding'))
      need(bytes === Number(declared), 'content_length');
    return Buffer.concat(parts, bytes);
  } finally {
    if (!finished) {try {void Promise.resolve(reader.cancel()).catch(() => {});} catch {}}
    try {reader.releaseLock();} catch {}
  }
}
function decode(bytes) {try {return new TextDecoder('utf-8', {fatal: true}).decode(bytes);} catch {throw failure('encoding');}}

function controlsSummary(value) {
  need(record(value) && value.version === 1 && quantity(value.revision) !== null
    && (value.updatedAt === null || timestamp(value.updatedAt) !== null)
    && record(value.markets) && record(value.sources) && Array.isArray(value.history) && value.history.length <= 200, 'controls_shape');
  const checkedSwitch = row => {
    need(record(row) && typeof row.enabled === 'boolean'
      && [row.enabledAt, row.disabledAt].every(time => time === null || timestamp(time) !== null), 'controls_shape');
    return {enabled: row.enabled, enabledAt: timestamp(row.enabledAt), disabledAt: timestamp(row.disabledAt)};
  };
  const market = checkedSwitch(own(value.markets, 'europe'));
  const sources = Object.fromEntries(SOURCE_IDS.map(id => {
    const source = checkedSwitch(own(value.sources, id));
    return [id, {...source, allowedByStoredSwitches: market.enabled && source.enabled}];
  }));
  let europeChanges = 0, latestEuropeChangeAt = null;
  for (const row of value.history) {
    need(record(row) && quantity(row.revision) !== null && row.revision <= value.revision
      && timestamp(row.at) !== null && ['market', 'source'].includes(row.scope)
      && typeof row.id === 'string' && row.id.length > 0 && row.id.length <= 128
      && typeof row.enabled === 'boolean', 'controls_history');
    if (row.scope === 'market' && row.id === 'europe' || row.scope === 'source' && SOURCE_IDS.includes(row.id)) {
      europeChanges++; const at = timestamp(row.at);
      if (latestEuropeChangeAt === null || at > latestEuropeChangeAt) latestEuropeChangeAt = at;
    }
  }
  return {revision: value.revision, updatedAt: timestamp(value.updatedAt), market, sources,
    history: {retainedChanges: value.history.length, retainedEuropeChanges: europeChanges, latestEuropeChangeAt},
    runtimePolicyEvaluated: false, workflowStateEvaluated: false};
}
function operationsSummary(value) {
  if (!record(value) || value.version !== 2 || value.market !== 'europe') return {schemaRecognized: false};
  const sourceRowsRecognized = Array.isArray(value.sources) && value.sources.length <= 64
    && value.sources.every(row => record(row) && typeof row.sourceId === 'string' && row.sourceId.length > 0 && row.sourceId.length <= 128);
  const rows = sourceRowsRecognized ? value.sources : [];
  const mobile = rows.filter(row => record(row) && row.sourceId === 'mobile_de_open');
  const source = mobile.length === 1 ? mobile[0] : null;
  return {schemaRecognized: true,
    ...dates(value, ['lastAttemptAt', 'lastCollectionAttempt', 'sourceObservedAt', 'lastCollectionSuccess', 'lastPublicationSuccess']),
    collectionComplete: bit(value.collectionComplete), publishedCount: quantity(value.publishedCount),
    publicationStatus: enumeration(value.publicationStatus, new Set(['published', 'failed'])),
    qualityStatus: enumeration(value.qualityStatus, new Set(['configured_routes_finished', 'partial', 'missing'])),
    sourceRowsRecognized, sourceRows: sourceRowsRecognized ? rows.length : null,
    mobileRows: sourceRowsRecognized ? mobile.length : null, mobile: source ? {required: bit(source.required),
      stopReason: enumeration(source.stopReason, STOPS),
      ...counts(source, ['pages', 'listingRows', 'observations', 'duplicates', 'normalizationFailures', 'outsideAge',
        'withdrawn', 'detailAttempts', 'withImages', 'withNamedTables', 'namedFields', 'sourceReportedCount'])} : null,
    marketSuccessIsMobileSuccess: false};
}
function policySummary(value) {
  if (!record(value) || value.sourceId !== 'mobile_de_open' || value.market !== 'europe') return {schemaRecognized: false};
  return {schemaRecognized: true, enabled: bit(value.enabled), imagesEnabled: bit(value.imagesEnabled),
    accessMode: enumeration(value.accessMode, new Set(['public_json', 'public_html', 'partner_feed'])),
    ...dates(value, ['lastSuccessAt', 'lastErrorAt', 'blockedUntil', 'robotsCheckedAt']),
    ...counts(value, ['maxRequestsPerMinute', 'maxPagesPerRun', 'maxOffersPerRun', 'maxDetailsPerRun', 'consecutiveFailures']),
    lastSuccessMeansCompleteCapture: false};
}
function healthSummary(value) {
  if (!record(value) || typeof value.ok !== 'boolean' || timestamp(value.checkedAt) === null) return {schemaRecognized: false};
  return {schemaRecognized: true, ok: value.ok, blocked: bit(value.blocked), checkedAt: timestamp(value.checkedAt),
    httpStatus: Number.isInteger(value.httpStatus) && value.httpStatus >= 100 && value.httpStatus <= 599 ? value.httpStatus : null,
    freshProviderRequestPerformed: false};
}
function scanSummary(value) {
  if (!record(value) || !['running', 'completed'].includes(value.status)) return {schemaRecognized: false};
  return {schemaRecognized: true, status: value.status, ...dates(value, ['startedAt', 'lastCompletedAt', 'retryAt']),
    ...counts(value, ['pagesProcessed', 'offersSeen']),
    hasCursor: value.cursor === null || value.cursor === '' ? false : typeof value.cursor === 'string' ? true : null};
}
const projections = {controls: controlsSummary, operations: operationsSummary, policy: policySummary, health: healthSummary, scan: scanSummary};

export async function observeEuropeAdminState({environment = process.env, fetcher = fetch, clock = Date.now} = {}) {
  const report = {version: 1, kind: 'europe-admin-state-observation-v1', market: 'europe', sourceId: 'mobile_de_open',
    readOnly: true, storedEvidenceOnly: true, passed: false, completed: false, status: 'failed', phase: 'configuration', errorCode: null,
    startedAt: null, finishedAt: null, bucketPrivacyVerified: false, objects: {},
    requests: {totalGets: 0, bucketPrivacyGets: 0, objectAclGets: 0, objectGets: 0},
    providerRequests: 0, publicSiteRequests: 0, hostRequests: 0, storageWrites: 0, storageListRequests: 0,
    retries: 0, collectionTriggered: false, runtimeChanged: false, providerHealthChecked: false,
    sourceCompleteness: false, marketStateWrites: 0, leaseAcquired: false};
  let guard, totalTimer; const overall = new AbortController();
  try {
    need(typeof fetcher === 'function' && typeof clock === 'function', 'configuration');
    const started = clock(); need(Number.isSafeInteger(started) && started > 0, 'clock');
    report.startedAt = new Date(started).toISOString(); const deadlineAt = started + EUROPE_ADMIN_STATE_LIMITS.totalTimeoutMs;
    for (const [name, value] of Object.entries(EXPECTED)) need(environment?.[name] === value, 'configuration');
    const accessKeyId = environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID, secretAccessKey = environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
    need(typeof accessKeyId === 'string' && /^[A-Za-z0-9_+=./-]{1,256}$/.test(accessKeyId)
      && typeof secretAccessKey === 'string' && secretAccessKey.length > 0 && secretAccessKey.length <= 1024
      && !/[\r\n\x00]/.test(secretAccessKey), 'credentials');
    guard = createEuropeAdminStateRequestGuard({fetcher, clock, deadlineAt});
    totalTimer = setTimeout(() => overall.abort(), EUROPE_ADMIN_STATE_LIMITS.totalTimeoutMs);
    async function request(key, query, limit, statuses, allowBody = true) {
      const now = clock(); need(Number.isSafeInteger(now) && now < deadlineAt && !overall.signal.aborted, 'deadline');
      const local = new AbortController(), timer = setTimeout(() => local.abort(), Math.min(EUROPE_ADMIN_STATE_LIMITS.requestTimeoutMs, deadlineAt - now));
      const signal = AbortSignal.any([local.signal, overall.signal]); let response;
      try {
        const signed = signRawGcS3Request({method: 'GET', host: 's3.regru.cloud', path: key === null ? BUCKET : PREFIX + key,
          query, body: '', region: 'us-east-1', accessKeyId, secretAccessKey, at: now});
        const url = ORIGIN + signed.canonicalPath + (signed.canonicalQuery ? '?' + signed.canonicalQuery : '');
        response = await abortable(guard.fetch(url, {method: 'GET', headers: signed.headers, redirect: 'error', credentials: 'omit', signal}), signal);
        need(!response.redirected && (!response.url || response.url === url), 'redirect_refused');
        need(Number.isInteger(response.status) && response.status >= 100 && response.status <= 599, 'response_shape');
        need(statuses.includes(response.status), 'http_status', {httpStatus: response.status});
        if (!allowBody || response.status === 404 && key !== null) {cancel(response.body); return {status: response.status, bytes: null};}
        const bytes = await boundedBody(response, limit, signal);
        need(clock() < deadlineAt && !signal.aborted, 'deadline');
        return {status: response.status, bytes};
      } catch (error) {
        cancel(response?.body);
        if (errors.has(error)) throw error;
        throw failure(signal.aborted ? 'deadline' : 'transport', {transportCode: signal.aborted ? 'TIMEOUT' : safeTransport(error)});
      } finally {clearTimeout(timer);}
    }
    report.phase = 'bucket_acl';
    const acl = await request(null, {acl: ''}, EUROPE_ADMIN_STATE_LIMITS.privacyBytes, [200]); let owner;
    try {owner = privateOwnerAcl(decode(acl.bytes));} catch {throw failure('bucket_acl');}
    report.phase = 'bucket_policy';
    const policy = await request(null, {policy: ''}, EUROPE_ADMIN_STATE_LIMITS.privacyBytes, [200, 404]);
    try {nonGrantingPolicy(policy.status, decode(policy.bytes));} catch {throw failure('bucket_policy');}
    report.bucketPrivacyVerified = true;
    for (const [name, key] of Object.entries(EUROPE_ADMIN_STATE_KEYS)) {
      const result = {found: null, aclVerified: false, bytes: null, sha256: null, summary: null}; report.objects[name] = result;
      report.phase = name + '_acl';
      const objectAcl = await request(key, {acl: ''}, EUROPE_ADMIN_STATE_LIMITS.privacyBytes, [200, 404]);
      if (objectAcl.status === 200) {
        try {need(privateOwnerAcl(decode(objectAcl.bytes)) === owner, 'object_acl');} catch {throw failure('object_acl');}
        result.aclVerified = true;
      }
      report.phase = name + '_body';
      const object = await request(key, {}, EUROPE_ADMIN_STATE_LIMITS.objectBytes, [200, 404], result.aclVerified);
      if (object.status === 404) {result.found = false; need(name !== 'controls', 'controls_missing'); continue;}
      need(result.aclVerified, 'object_acl_changed'); result.found = true;
      result.bytes = object.bytes.length; result.sha256 = hash(object.bytes);
      let value; try {value = JSON.parse(decode(object.bytes));} catch (error) {if (errors.has(error)) throw error; throw failure('json');}
      need(record(value), 'object_shape'); report.phase = name + '_projection'; result.summary = projections[name](value);
    }
    need(clock() < deadlineAt && !overall.signal.aborted, 'deadline');
    report.passed = true; report.completed = true; report.status = 'observed'; report.phase = 'complete';
  } catch (error) {
    const detail = errors.get(error) ?? {code: 'unclassified'};
    report.errorCode = detail.code;
    if (detail.httpStatus !== undefined) report.httpStatus = detail.httpStatus;
    if (detail.transportCode !== undefined) report.transportCode = detail.transportCode;
  } finally {
    clearTimeout(totalTimer); overall.abort();
    if (guard) report.requests = guard.counts();
    try {const now = clock(); if (Number.isSafeInteger(now) && now > 0) report.finishedAt = new Date(now).toISOString();} catch {}
  }
  need(Buffer.byteLength(JSON.stringify(report)) <= EUROPE_ADMIN_STATE_LIMITS.reportBytes, 'report_size');
  return report;
}

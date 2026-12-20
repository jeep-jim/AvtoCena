import {createHash} from 'node:crypto';
import {signRawGcS3Request} from '../lib/catalog-raw-gc-s3.mjs';
import {privateOwnerAcl, nonGrantingPolicy} from './private-storage.mjs';
import {parseCacheList} from './japan-cache-retention-audit.mjs';

export const DETAIL_REFRESH = Object.freeze({
  version: 1, kind: 'japan-cached-detail-refresh-v1', origin: 'https://avtocena.com',
  endpoint: 'https://s3.regru.cloud', bucket: 'avtocena-staging-8120751', region: 'us-east-1',
  storagePrefix: 'migration-staging/full-20261011/', detailPrefix: 'catalog/partner-cache/ajes/stats/',
  checkpointKey: 'catalog/operations/ajes-cached-detail-refresh/v1/checkpoint.json',
  freshMs: 30 * 60000, dueMs: 6 * 86400000, retentionMs: 7 * 86400000,
  totalMs: 8 * 60000, leaseMs: 10 * 60000, storageMs: 8000, siteMs: 60000,
  storageRequests: 500, responseBytes: 32 * 1024 * 1024, detailBytes: 2 * 1024 * 1024,
  metadataBytes: 256 * 1024, checkpointBytes: 32 * 1024,
  listKeys: 100, listPages: 4, examinations: 100, siteRequests: 20, dailySiteRequests: 100,
  readbackDelays: Object.freeze([0, 1000, 3000, 6000]),
});
const P = DETAIL_REFRESH, sha = value => createHash('sha256').update(value).digest('hex');
export const DETAIL_REFRESH_PROOF_OPERATION = 'japan-cached-detail-refresh-proof-v1';
const POLICY = sha(JSON.stringify(P)), ID = /^[A-Za-z0-9_-]{1,64}$/, RUN = /^[1-9][0-9]{0,19}$/;
const COUNT_KEYS = ['listed', 'examined', 'invalid', 'missing', 'expired', 'fresh', 'notDue', 'due', 'freshReadback', 'unconfirmed'];
const counts = () => Object.fromEntries(COUNT_KEYS.map(key => [key, 0]));
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const integer = value => Number.isSafeInteger(value) && value >= 0;
const exact = (value, keys) => object(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const iso = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const tag = value => typeof value === 'string' && /^"[^"\\\x00-\x20\x7f]{1,250}"$/.test(value);
const wireTag = value => typeof value === 'string' && value !== '*' && /^[^"\\,\x00-\x20\x7f]{1,250}$/.test(value);
const cursor = value => value === null || typeof value === 'string' && value.length > 0 && value.length <= 4096 && !/[\x00-\x1f\x7f]/.test(value);
const fail = code => { throw Error('japan_detail_refresh_' + code); };
const need = (value, code) => { if (!value) fail(code); };
export const safeDetailRefreshError = error => /^japan_detail_refresh_[a-z_]{1,80}$/.test(error?.message ?? '')
  ? error.message : 'japan_detail_refresh_failed';
// Only locally created exchange failures carry telemetry. Never read arbitrary
// error metadata; request ordinals are per transport (storage or website).
const exchangeFailures = new WeakMap();
const storageHeaderTimeouts = new WeakSet();
const STORAGE_READ_ATTEMPTS = 3, STORAGE_READ_BACKOFF_MS = 50;
function copyExchangeFailure(report, field, error) {
  const diagnostic = exchangeFailures.get(error);
  if (diagnostic) report[field] = diagnostic; else delete report[field];
}
function decode(bytes) { try { return new TextDecoder('utf-8', {fatal: true}).decode(bytes); } catch { fail('utf8'); } }
export function existingDetailId(key) {
  if (typeof key !== 'string' || !key.startsWith(P.detailPrefix) || !key.endsWith('.json')) return null;
  const id = key.slice(P.detailPrefix.length, -5); return ID.test(id) ? id : null;
}

/** The source date comes exclusively from the saved response. TIME is fuel,
 * never freshness. A cache key proves a previous detail read, not a human visit. */
export function inspectExistingJapanDetail(bytes, key, at) {
  const id = existingDetailId(key);
  if (!id || !Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > P.detailBytes) return {status: 'invalid'};
  let value; try { value = JSON.parse(decode(bytes)); } catch { return {status: 'invalid'}; }
  if (!object(value) || value.schemaVersion !== 2 || value.stale !== false || ![undefined, false].includes(value.partial)
    || value.page !== 1 || value.pageSize !== 1 || value.received !== 1 || value.rejected !== 0
    || !iso(value.observedAt) || !Array.isArray(value.items) || value.items.length !== 1
    || !object(value.items[0]) || value.items[0].table !== 'stats' || value.items[0].id !== id) return {status: 'invalid'};
  const observedMs = Date.parse(value.observedAt), age = at - observedMs;
  if (!Number.isFinite(at) || age < 0) return {status: 'invalid'};
  const status = age >= P.retentionMs ? 'expired' : age < P.freshMs ? 'fresh' : age < P.dueMs ? 'notDue' : 'due';
  return {status, id, observedAt: value.observedAt, observedMs};
}

function emptyCheckpoint(at) {
  return {version: 1, kind: P.kind, policyHash: POLICY, initializedAt: new Date(at).toISOString(),
    cycleStartedAt: new Date(at).toISOString(), cycleCompletedAt: null,
    nextCursor: null, listingDone: false, pending: [], cycleCounts: counts(), oldestMissedObservedAt: null, holder: null,
    daily: {date: new Date(at).toISOString().slice(0, 10), siteAttempts: 0}};
}
export function parseDetailRefreshCheckpoint(bytes) {
  need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= P.checkpointBytes, 'checkpoint_size');
  let value; try { value = JSON.parse(decode(bytes)); } catch { fail('checkpoint_json'); }
  need(exact(value, ['version', 'kind', 'policyHash', 'initializedAt', 'cycleStartedAt', 'cycleCompletedAt',
    'nextCursor', 'listingDone', 'pending', 'cycleCounts', 'oldestMissedObservedAt', 'holder', 'daily'])
    && value.version === 1 && value.kind === P.kind && value.policyHash === POLICY, 'checkpoint_schema');
  need(iso(value.initializedAt) && iso(value.cycleStartedAt)
    && (value.cycleCompletedAt === null || iso(value.cycleCompletedAt)) && cursor(value.nextCursor)
    && typeof value.listingDone === 'boolean' && Array.isArray(value.pending) && value.pending.length <= P.listKeys
    && value.pending.every(key => existingDetailId(key)) && new Set(value.pending).size === value.pending.length, 'checkpoint_progress');
  need(!value.listingDone || value.nextCursor === null, 'checkpoint_cursor');
  need(value.cycleCompletedAt === null || value.listingDone && value.pending.length === 0, 'checkpoint_completion');
  need(exact(value.cycleCounts, COUNT_KEYS) && Object.values(value.cycleCounts).every(integer), 'checkpoint_counts');
  need(value.oldestMissedObservedAt === null || iso(value.oldestMissedObservedAt), 'checkpoint_age');
  need(value.holder === null || exact(value.holder, ['runId', 'until']) && RUN.test(value.holder.runId) && iso(value.holder.until), 'checkpoint_holder');
  need(exact(value.daily, ['date', 'siteAttempts']) && /^\d{4}-\d\d-\d\d$/.test(value.daily.date)
    && integer(value.daily.siteAttempts) && value.daily.siteAttempts <= P.dailySiteRequests, 'checkpoint_daily_budget');
  return value;
}

/** Fixed capabilities only: GET the private stats cache, CAS one checkpoint,
 * or GET one existing redirect endpoint. Never accepts SQL, a visitor IP, a
 * supplier URL, arbitrary headers, DELETE, or writes to vehicle cache objects. */
export function createDetailRefreshCapabilities({environment = process.env, fetcher = globalThis.fetch, now = Date.now} = {}) {
  const accessKeyId = environment.REGCLOUD_S3_ACCESS_KEY_ID, secretAccessKey = environment.REGCLOUD_S3_SECRET_ACCESS_KEY;
  need(typeof accessKeyId === 'string' && /^[A-Za-z0-9_+=./-]{1,256}$/.test(accessKeyId)
    && typeof secretAccessKey === 'string' && secretAccessKey.length > 0 && secretAccessKey.length <= 1024
    && !/[\r\n\x00]/.test(secretAccessKey), 'credentials');
  const deadline = now() + P.totalMs;
  const allowedDetails = new Map();
  let privacy, storageRequests = 0, responseBytes = 0, siteRequests = 0, checkpointWrites = 0;
  const budget = () => ({storageRequests, responseBytes, siteRequests, checkpointPutAttempts: checkpointWrites,
    remainingMs: Math.max(0, deadline - now()), storageRemaining: P.storageRequests - storageRequests});
  async function exchange(url, options, maxBytes, milliseconds, site = false, operation) {
    const remaining = deadline - now(); need(remaining > 0, 'time_budget');
    if (site) { need(siteRequests < P.siteRequests, 'site_budget'); siteRequests++; }
    else { need(storageRequests < P.storageRequests, 'storage_budget'); storageRequests++; }
    const identity = Object.freeze({operation, method: options.method, requestOrdinal: site ? siteRequests : storageRequests});
    let phase = 'headers';
    const controller = new AbortController(); let timeout;
    const expired = new Promise((_, reject) => { timeout = setTimeout(() => { controller.abort(); reject(Error('japan_detail_refresh_transport_timeout')); }, Math.min(milliseconds, remaining)); });
    let response, reader;
    try {
      const pending = Promise.resolve().then(() => fetcher(url, {...options, signal: controller.signal}));
      pending.then(value => { if (controller.signal.aborted) void value.body?.cancel().catch(() => {}); }, () => {});
      response = await Promise.race([pending, expired]);
      phase = 'response-validation';
      need(!response.redirected && (!response.url || response.url === url), 'response_origin');
      const encoding = response.headers.get('content-encoding');
      need(!encoding || encoding.toLowerCase() === 'identity', 'response_encoding');
      const length = response.headers.get('content-length');
      need(length === null || /^(?:0|[1-9][0-9]*)$/.test(length) && Number(length) <= maxBytes, 'response_size');
      const parts = []; let bytes = 0;
      if (response.body) {
        phase = 'body';
        reader = response.body.getReader();
        while (true) {
          phase = 'body';
          const next = await Promise.race([reader.read(), expired]); if (next.done) break;
          phase = 'response-validation';
          bytes += next.value.byteLength; responseBytes += next.value.byteLength;
          need(bytes <= maxBytes && responseBytes <= P.responseBytes, 'response_size'); parts.push(Buffer.from(next.value));
        }
      }
      phase = 'response-validation';
      need(length === null || bytes === Number(length), 'response_incomplete');
      return {status: response.status, headers: response.headers, bytes: Buffer.concat(parts)};
    } catch (error) {
      const failure = Error(controller.signal.aborted ? 'japan_detail_refresh_transport_timeout' : safeDetailRefreshError(error));
      exchangeFailures.set(failure, Object.freeze({...identity, phase}));
      if (!site && options.method === 'GET' && phase === 'headers' && controller.signal.aborted)
        storageHeaderTimeouts.add(failure);
      throw failure;
    }
    finally { clearTimeout(timeout); controller.abort(); if (reader) { void reader.cancel().catch(() => {}); try { reader.releaseLock(); } catch {} } }
  }
  async function storage(method, key, query = {}, body, headers = {}) {
    need(key === null || key === P.checkpointKey || existingDetailId(key), 'storage_scope');
    need(method === 'GET' || method === 'PUT' && key === P.checkpointKey, 'mutation_scope');
    if (method === 'PUT') {
      need(Buffer.isBuffer(body) && body.length <= P.checkpointBytes
        && (headers['if-none-match'] === '*' || wireTag(headers['if-match'])), 'checkpoint_condition');
      checkpointWrites++;
    }
    const operation = method === 'PUT' ? 'checkpoint-write'
      : key === null ? Object.hasOwn(query, 'acl') ? 'bucket-acl' : Object.hasOwn(query, 'policy') ? 'bucket-policy' : 'inventory-list'
      : key === P.checkpointKey ? Object.hasOwn(query, 'acl') ? 'checkpoint-acl' : 'checkpoint-read'
      : Object.hasOwn(query, 'acl') ? 'detail-acl' : 'detail-read';
    // A cold bucket ACL read can outlast the normal per-request timeout.
    // Keep all writes and all other reads on their original deadlines.
    const timeoutFor = attempt => method === 'GET' && operation === 'bucket-acl'
      ? P.storageMs * (2 ** attempt) : P.storageMs;
    for (let attempt = 0; ; attempt++) {
      const signed = signRawGcS3Request({method, host: 's3.regru.cloud',
        path: '/' + P.bucket + (key === null ? '' : '/' + P.storagePrefix + key), query,
        body: body ?? '', headers: {'accept-encoding': 'identity', ...headers}, region: P.region,
        accessKeyId, secretAccessKey, at: now()});
      try {
        return await exchange(P.endpoint + signed.canonicalPath + (signed.canonicalQuery ? '?' + signed.canonicalQuery : ''),
          {method, headers: signed.headers, ...(body === undefined ? {} : {body}), redirect: 'error', cache: 'no-store'},
          key !== null && key !== P.checkpointKey && Object.keys(query).length === 0 ? P.detailBytes : P.metadataBytes, timeoutFor(attempt), false, operation);
      } catch (error) {
        const pause = (attempt + 1) * STORAGE_READ_BACKOFF_MS;
        // Only a locally observed storage GET header timeout is retryable.
        // Each attempt is charged by exchange against the unchanged budgets.
        // PUT, website GET, body/validation failures and forged errors stop.
        if (method !== 'GET' || !storageHeaderTimeouts.has(error) || attempt + 1 >= STORAGE_READ_ATTEMPTS
          || storageRequests >= P.storageRequests || deadline - now() <= timeoutFor(attempt + 1) + pause) throw error;
        await new Promise(resolve => setTimeout(resolve, pause));
      }
    }
  }
  async function readPrivate(key) {
    need(privacy, 'privacy_required');
    const acl = await storage('GET', key, {acl: ''}); if (acl.status === 404) return {found: false};
    need(acl.status === 200 && privateOwnerAcl(decode(acl.bytes)) === privacy.owner, 'object_private');
    const result = await storage('GET', key); if (result.status === 404) return {found: false};
    need(result.status === 200 && tag(result.headers.get('etag')), 'object_read');
    return {found: true, etag: result.headers.get('etag'), bytes: result.bytes};
  }
  return {
    budget,
    async assertPrivate() {
      const acl = await storage('GET', null, {acl: ''}); need(acl.status === 200, 'bucket_private');
      const owner = privateOwnerAcl(decode(acl.bytes));
      const policy = await storage('GET', null, {policy: ''});
      const policyHash = nonGrantingPolicy(policy.status, decode(policy.bytes));
      need(!privacy || privacy.owner === owner && privacy.policyHash === policyHash, 'bucket_changed');
      privacy = {owner, policyHash};
    },
    readCheckpoint: () => readPrivate(P.checkpointKey),
    async saveCheckpoint(value, previousEtag) {
      need(privacy && (previousEtag === null || tag(previousEtag)), 'checkpoint_condition');
      const bytes = Buffer.from(JSON.stringify(value)); parseDetailRefreshCheckpoint(bytes);
      // Native REG PUT uses the bare opaque ETag; retain quoted GET identity
      // internally and sign precisely the transmitted condition. Never retry 412.
      const result = await storage('PUT', P.checkpointKey, {}, bytes,
        {'content-type': 'application/json', 'x-amz-acl': 'private', ...(previousEtag === null ? {'if-none-match': '*'} : {'if-match': previousEtag.slice(1, -1)})});
      if (result.status === 412) fail('checkpoint_conflict');
      need([200, 201].includes(result.status), 'checkpoint_write');
      const verified = await readPrivate(P.checkpointKey);
      need(verified.found && verified.bytes.equals(bytes), 'checkpoint_readback'); return verified.etag;
    },
    async listDetails(token) {
      need(privacy && cursor(token), 'list_scope');
      const response = await storage('GET', null, {'list-type': '2', prefix: P.storagePrefix + P.detailPrefix,
        'max-keys': String(P.listKeys), 'encoding-type': 'url', ...(token === null ? {} : {'continuation-token': token})});
      need(response.status === 200, 'list_failed');
      try { return parseCacheList(response.bytes, P.detailPrefix, token); } catch { fail('list_schema'); }
    },
    async readDetail(key) {
      const id = existingDetailId(key); need(id, 'detail_scope');
      const saved = await readPrivate(key), detail = saved.found ? inspectExistingJapanDetail(saved.bytes, key, now()) : null;
      if (detail && ['due', 'notDue'].includes(detail.status)) allowedDetails.set(id, detail.observedMs);
      else allowedDetails.delete(id);
      return saved;
    },
    async requestExistingDetail(id) {
      const observed = allowedDetails.get(id), age = now() - observed;
      need(ID.test(id) && Number.isFinite(observed) && age >= P.freshMs && age < P.retentionMs, 'detail_not_observed');
      allowedDetails.delete(id);
      const url = P.origin + '/api/catalog/offer-redirect/ajes-stats-' + encodeURIComponent(id);
      // Bare HTTP GET only. No browser/subresources/cookies, no forwarding/IP
      // headers, no redirects followed and no supplier retry on any outcome.
      const response = await exchange(url, {method: 'GET', headers: {'accept': 'text/html', 'accept-encoding': 'identity'},
        redirect: 'manual', cache: 'no-store'}, 32 * 1024, P.siteMs, true, 'existing-detail-get');
      need(response.status === 308, 'site_response');
      let location; try { location = new URL(response.headers.get('location'), P.origin); } catch { fail('site_location'); }
      const prefix = '/cars/offer/ajes-stats-' + id;
      need(location.origin === P.origin && !location.username && !location.password && !location.search && !location.hash
        && (location.pathname === prefix || location.pathname.startsWith(prefix + '/') && /^[a-z0-9-]+$/.test(location.pathname.slice(prefix.length + 1))), 'site_location');
      const siteAge = response.headers.get('x-avtocena-detail-age');
      return {status: 308, observation: ['recent', 'retained'].includes(siteAge) ? siteAge : 'unknown'};
    },
  };
}

/** A daily sweep with hourly bounded resumes, a persisted page remainder and opaque continuation
 * token. Budgets pause the sweep; they never declare the remaining cache empty. */
export async function runJapanCachedDetailRefresh({invocation, capabilities, environment, fetcher,
  now = Date.now, delay = ms => new Promise(resolve => setTimeout(resolve, ms))} = {}) {
  need(invocation && ['push', 'schedule', 'workflow_dispatch'].includes(invocation.event) && RUN.test(invocation.runId ?? '')
    && /^[a-f0-9]{40}$/.test(invocation.sourceSha ?? ''), 'invocation');
  need(invocation.event !== 'push' ? invocation.operation === P.kind
    : [P.kind, DETAIL_REFRESH_PROOF_OPERATION].includes(invocation.operation), 'operation');
  const proof = invocation.event === 'push' && invocation.operation === DETAIL_REFRESH_PROOF_OPERATION;
  const started = now(), cap = capabilities ?? createDetailRefreshCapabilities({environment, fetcher, now});
  const report = {version: 1, kind: P.kind, controller: invocation.sourceSha, runId: invocation.runId,
    mode: proof ? 'one-existing-detail-proof' : 'daily-sweep',
    startedAt: new Date(started).toISOString(), finishedAt: null, status: 'failed', error: null,
    counts: counts(), siteRequests: 0, leaseAcquired: false, leaseReleased: false, checkpointVerified: false,
    sweep: null, limits: {dueMs: proof ? P.freshMs : P.dueMs, retentionMs: P.retentionMs, siteRequests: proof ? 1 : P.siteRequests, dailySiteRequests: P.dailySiteRequests,
      totalMs: P.totalMs, inventoryPages: P.listPages, examinedPerBatch: P.examinations},
    scope: {existingStatsDetailsOnly: true, directSupplierRequests: 0, supplierAttemptAttribution: 'not_proven',
      applicationMayRequestSupplierAndWriteDetail: true, directVehicleCacheWrites: 0, checkpointWritesPossible: true,
      listCountDirectoryRefreshed: false, fullCatalogCoverageClaimed: false, sharedSupplierQuotaGuaranteed: false}};
  let state, work, etag = null, held = false, pages = 0;
  const guard = () => {
    need(now() - started < P.totalMs, 'time_budget');
    if (held) need(state.holder?.runId === invocation.runId && Date.parse(state.holder.until) > now(), 'lease_expired');
  };
  async function save() { guard(); etag = await cap.saveCheckpoint(state, etag); report.checkpointVerified = true; }
  function add(key, amount = 1) { report.counts[key] += amount; work.cycleCounts[key] += amount; }
  function missed(detail) {
    if (detail.observedAt && (work.oldestMissedObservedAt === null || detail.observedAt < work.oldestMissedObservedAt)) work.oldestMissedObservedAt = detail.observedAt;
  }
  try {
    await cap.assertPrivate();
    const original = await cap.readCheckpoint();
    if (!original.found && invocation.event !== 'push') { report.status = 'uninitialized'; return report; }
    state = original.found ? parseDetailRefreshCheckpoint(original.bytes) : emptyCheckpoint(now());
    etag = original.found ? original.etag : null; need(etag === null || tag(etag), 'checkpoint_etag');
    if (state.holder && Date.parse(state.holder.until) > now()) { report.status = 'lease_busy'; return report; }
    const day = new Date(now()).toISOString().slice(0, 10);
    need(state.daily.date <= day, 'checkpoint_future');
    if (state.daily.date !== day) state.daily = {date: day, siteAttempts: 0};
    work = proof ? emptyCheckpoint(now()) : state;
    if (!proof && state.cycleCompletedAt?.slice(0, 10) === day) { report.status = 'daily_sweep_already_complete'; return report; }
    if (state.daily.siteAttempts >= P.dailySiteRequests) { report.status = 'paused_daily_budget'; return report; }
    if (!proof && state.cycleCompletedAt !== null) Object.assign(state, {cycleStartedAt: new Date(now()).toISOString(), cycleCompletedAt: null,
      nextCursor: null, listingDone: false, pending: [], cycleCounts: counts(), oldestMissedObservedAt: null});
    state.holder = {runId: invocation.runId, until: new Date(now() + P.leaseMs).toISOString()};
    await save(); held = true; report.leaseAcquired = true;
    report.status = 'paused_budget';
    while (true) {
      guard();
      const available = cap.budget?.();
      if (report.counts.examined >= P.examinations || available && (available.remainingMs < 30000 || available.storageRemaining < 12)) break;
      const today = new Date(now()).toISOString().slice(0, 10);
      if (state.daily.date !== today) { need(state.daily.date < today, 'checkpoint_future'); state.daily = {date: today, siteAttempts: 0}; await save(); }
      if (!work.pending.length) {
        if (work.listingDone) { work.cycleCompletedAt = new Date(now()).toISOString(); if (!proof) await save(); report.status = proof ? 'proof_no_due_found' : 'inventory_sweep_completed'; break; }
        if (pages >= P.listPages) break;
        const page = await cap.listDetails(work.nextCursor); pages++;
        need(Array.isArray(page.objects) && page.objects.length <= P.listKeys && typeof page.truncated === 'boolean'
          && (page.truncated ? cursor(page.next) && page.next !== null && page.next !== work.nextCursor : page.next === null), 'list_schema');
        const keys = page.objects.map(row => row.key); need(new Set(keys).size === keys.length, 'list_schema');
        add('listed', keys.length);
        const valid = keys.filter(key => existingDetailId(key)); add('invalid', keys.length - valid.length);
        work.pending = valid; work.nextCursor = page.next; work.listingDone = !page.truncated;
        // Persist the page BEFORE any website request; a crash cannot skip its tail.
        if (!proof) await save(); continue;
      }
      if (report.siteRequests >= (proof ? 1 : P.siteRequests) || state.daily.siteAttempts >= P.dailySiteRequests) break;
      const key = work.pending[0];
      const saved = await cap.readDetail(key); add('examined');
      const detail = saved.found ? inspectExistingJapanDetail(saved.bytes, key, now()) : {status: 'missing'};
      if (detail.status !== 'due' && !(proof && detail.status === 'notDue')) {
        add(detail.status); if (detail.status === 'expired') missed(detail);
        work.pending.shift(); if (!proof) await save(); continue;
      }
      add('due');
      // Reserve our own background budget durably before ordinary ingress GET.
      // This is separate from the application's accounting, not a guarantee of
      // spare supplier quota shared with visitors or other clients.
      state.daily.siteAttempts++; await save(); guard(); report.siteRequests++;
      let confirmed = false, failure;
      try {
        delete report.lastReadback;
        delete report.lastSiteObservation;
        const reply = await cap.requestExistingDetail(detail.id);
        report.lastSiteObservation = ['recent', 'retained'].includes(reply?.observation) ? reply.observation : 'unknown';
        // The website persists asynchronously. Allow a late write on the
        // final existing read only, reserving time for checkpoint and release.
        let reads = 0;
        for (const baseDelay of P.readbackDelays) {
          const spare = cap.budget?.()?.remainingMs;
          const milliseconds = reads === P.readbackDelays.length - 1 && spare >= 90000
            ? baseDelay + 10000 : baseDelay;
          if (milliseconds) { guard(); await delay(milliseconds); }
          guard(); const observed = await cap.readDetail(key);
          const next = observed.found ? inspectExistingJapanDetail(observed.bytes, key, now()) : {status: 'missing'};
          reads++;
          report.lastReadback = {reads, status: next.status, change: !Number.isFinite(next.observedMs) ? 'unknown'
            : next.observedMs === detail.observedMs ? 'unchanged' : next.observedMs > detail.observedMs ? 'newer' : 'older'};
          if (next.status === 'fresh' && next.observedMs > detail.observedMs) { confirmed = true; break; }
        }
        if (!confirmed) fail('fresh_readback_missing');
      } catch (error) { failure = safeDetailRefreshError(error); copyExchangeFailure(report, 'failureDiagnostic', error); }
      work.pending.shift();
      if (confirmed) add('freshReadback'); else { add('unconfirmed'); missed(detail); report.error = failure; report.status = 'stopped_unconfirmed'; }
      await save();
      // A redirect may conceal owner-off, quota/refusal, or retained recovery.
      // No unchanged readback is called success and no second website GET is made.
      if (!confirmed) break;
      if (proof) { report.status = 'proof_fresh_saved'; break; }
    }
  } catch (error) { report.status = 'failed'; report.error = safeDetailRefreshError(error); copyExchangeFailure(report, 'failureDiagnostic', error); }
  finally {
    if (held) {
      try { guard(); state.holder = null; held = false; await save(); report.leaseReleased = true; }
      catch (error) { report.checkpointVerified = false; report.error ??= safeDetailRefreshError(error); copyExchangeFailure(report, 'cleanupFailureDiagnostic', error); if (['inventory_sweep_completed', 'proof_fresh_saved'].includes(report.status)) report.status = 'failed'; }
    }
    work ??= state;
    if (work) report.sweep = {startedAt: work.cycleStartedAt, completedAt: work.cycleCompletedAt,
      inventoryComplete: work.listingDone && work.pending.length === 0,
      pendingInCurrentPage: work.pending.length, moreInventoryPages: !work.listingDone,
      counts: {...work.cycleCounts}, oldestObservedMissedAt: work.oldestMissedObservedAt,
      oldestObservedMissedAgeMs: work.oldestMissedObservedAt === null ? null : Math.max(0, now() - Date.parse(work.oldestMissedObservedAt)),
      unreadBacklogAge: work.pending.length || !work.listingDone ? 'unknown' : null,
      refreshCoverageComplete: !proof && report.error === null && report.checkpointVerified && report.leaseReleased && work.cycleCompletedAt !== null
        && ['unconfirmed', 'expired', 'invalid', 'missing'].every(key => work.cycleCounts[key] === 0),
      continuationPersisted: !proof && report.checkpointVerified};
    report.finishedAt = new Date(now()).toISOString(); report.transport = cap.budget?.() ?? null;
  }
  return report;
}

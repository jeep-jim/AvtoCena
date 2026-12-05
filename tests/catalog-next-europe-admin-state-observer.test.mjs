import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {EUROPE_ADMIN_STATE_KEYS as KEYS, EUROPE_ADMIN_STATE_LIMITS as LIMITS,
  createEuropeAdminStateRequestGuard, observeEuropeAdminState} from '../scripts/catalog-next/europe-admin-state-observer.mjs';

const NOW = Date.parse('2026-12-05T06:00:00.000Z');
const PRIVATE = 'synthetic_PRIVATE_actor_nonce_91b52';
const ORIGIN = 'https://s3.regru.cloud', BUCKET = '/avtocena-staging-8120751';
const PREFIX = BUCKET + '/migration-staging/full-20261011/';
const environment = {YC_OBJECT_STORAGE_ENDPOINT: ORIGIN, YC_OBJECT_STORAGE_REGION: 'us-east-1',
  YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751', YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'synthetic-key', YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: PRIVATE};
const acl = owner => `<AccessControlPolicy><Owner><ID>${owner}</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>${owner}</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>`;
const noPolicy = '<Error><Code>NoSuchBucketPolicy</Code></Error>';
const enabledAt = '2026-11-24T01:07:40.000Z', disabledAt = '2026-11-21T15:27:39.000Z';
const switchValue = enabled => ({enabled, enabledAt, disabledAt, changedBy: PRIVATE});
function fixtures() {
  return {
    controls: {version: 1, revision: 44, updatedAt: enabledAt, markets: {europe: switchValue(true), china: switchValue(false)},
      sources: {mobile_de_open: switchValue(true), autoscout_europe_open: switchValue(true)},
      history: [{revision: 44, at: enabledAt, scope: 'source', id: 'mobile_de_open', enabled: true, actor: PRIVATE},
        {revision: 43, at: disabledAt, scope: 'source', id: 'mobile_de_open', enabled: false, actor: PRIVATE}], privateEmail: PRIVATE},
    operations: {version: 2, market: 'europe', runId: PRIVATE, lastAttemptAt: '2026-11-23T12:59:48.360Z',
      lastCollectionAttempt: '2026-11-22T22:25:21.544Z', lastCollectionSuccess: '2026-11-22T22:25:21.544Z',
      lastPublicationSuccess: '2026-11-23T12:59:48.360Z', sourceObservedAt: '2026-11-22T22:25:21.544Z',
      collectionComplete: true, publicationStatus: 'published', qualityStatus: 'configured_routes_finished', publishedCount: 2880,
      publicationError: PRIVATE, sources: [{sourceId: 'autoscout_europe_open', required: true, observations: 2890, pages: 201,
        stopReason: 'source_finished', errors: [{message: PRIVATE}], sourceUrl: 'https://private.invalid/' + PRIVATE}]},
    policy: {sourceId: 'mobile_de_open', market: 'europe', enabled: true, imagesEnabled: true, accessMode: 'public_json',
      lastSuccessAt: '2026-11-04T18:00:00.000Z', lastErrorAt: '2026-11-21T10:00:00.000Z', blockedUntil: '2026-11-21T11:00:00.000Z',
      maxRequestsPerMinute: 10, maxPagesPerRun: 5, maxOffersPerRun: 5000, maxDetailsPerRun: 500, consecutiveFailures: 3,
      lastError: PRIVATE, listUrl: 'https://private.invalid/' + PRIVATE, robotsUrl: PRIVATE, parserVersion: PRIVATE, lastSuccessfulCursor: PRIVATE},
    health: {ok: false, blocked: true, checkedAt: '2026-11-21T10:00:00.000Z', httpStatus: 403, message: PRIVATE, contentType: PRIVATE},
    scan: {status: 'running', startedAt: '2026-11-04T18:00:00.000Z', lastCompletedAt: '2026-11-05T01:00:00.000Z',
      retryAt: '2026-11-21T10:05:00.000Z', pagesProcessed: 731, offersSeen: 49922, cursor: PRIVATE, scanCycleId: PRIVATE, lastError: PRIVATE},
  };
}
const response = (body, status = 200, headers = {}) => new Response(body, {status, headers});
function setup() {
  const values = fixtures(), requests = [], overrides = new Map(); let now = NOW;
  const fetcher = async (input, options) => {
    const url = new URL(input), key = url.pathname.startsWith(PREFIX) ? url.pathname.slice(PREFIX.length) : null;
    const row = {input, options, key, query: url.search}; requests.push(row);
    assert.equal(options.method, 'GET'); assert.equal(options.redirect, 'error'); assert.equal(options.credentials, 'omit');
    assert.equal(options.body, undefined); assert.match(options.headers.authorization, /^AWS4-HMAC-SHA256 Credential=synthetic-key\//);
    assert.equal(options.signal.aborted, false); assert.equal(url.origin, ORIGIN);
    const custom = overrides.get(url.pathname + url.search);
    if (custom) return custom(row);
    if (key === null) return url.search === '?acl=' ? response(acl('private-owner')) : response(noPolicy, 404);
    const name = Object.keys(KEYS).find(name => KEYS[name] === key); assert.ok(name, 'only fixed object keys');
    if (url.search === '?acl=') return values[name] === null ? response('', 404) : response(acl('private-owner'));
    assert.equal(url.search, '');
    return values[name] === null ? response('', 404) : response(JSON.stringify(values[name]), 200, {'content-type': 'application/json'});
  };
  return {values, requests, overrides, fetcher, clock: () => now, advance: ms => {now += ms;},
    run: () => observeEuropeAdminState({environment, fetcher, clock: () => now})};
}
function noPrivate(report) {
  const text = JSON.stringify(report);
  for (const value of [PRIVATE, 'private-owner', 'private.invalid', 'synthetic-key', 'authorization', 'changedBy', '"actor"',
    '"message"', '"stack"', 'listUrl', 'robotsUrl', 'scanCycleId', 'lastSuccessfulCursor', '"cursor"']) assert.equal(text.includes(value), false, value);
  assert.ok(Buffer.byteLength(text) <= LIMITS.reportBytes);
  for (const name of ['providerRequests', 'publicSiteRequests', 'hostRequests', 'storageWrites', 'storageListRequests', 'retries', 'marketStateWrites'])
    assert.equal(report[name], 0, name);
  for (const name of ['collectionTriggered', 'runtimeChanged', 'providerHealthChecked', 'sourceCompleteness', 'leaseAcquired']) assert.equal(report[name], false, name);
}

test('fixed twelve private reads separate stored switches, market history and legacy mobile status', async () => {
  const f = setup(), report = await f.run();
  assert.equal(report.passed, true); assert.equal(report.completed, true); assert.equal(report.phase, 'complete');
  assert.equal(report.bucketPrivacyVerified, true);
  assert.deepEqual(report.requests, {totalGets: 12, bucketPrivacyGets: 2, objectAclGets: 5, objectGets: 5});
  assert.equal(f.requests.length, 12);
  for (const name of Object.keys(KEYS)) {
    const bytes = Buffer.from(JSON.stringify(f.values[name])), row = report.objects[name];
    assert.equal(row.found, true); assert.equal(row.aclVerified, true); assert.equal(row.bytes, bytes.length);
    assert.equal(row.sha256, createHash('sha256').update(bytes).digest('hex'));
    assert.equal(f.requests.filter(row => row.key === KEYS[name] && row.query === '').length, 1);
  }
  const controls = report.objects.controls.summary;
  assert.deepEqual(controls.sources.mobile_de_open, {enabled: true, enabledAt, disabledAt, allowedByStoredSwitches: true});
  assert.equal(controls.runtimePolicyEvaluated, false); assert.equal(controls.workflowStateEvaluated, false);
  assert.equal(controls.history.retainedEuropeChanges, 2);
  assert.equal(report.objects.operations.summary.mobileRows, 0);
  assert.equal(report.objects.operations.summary.mobile, null);
  assert.equal(report.objects.operations.summary.marketSuccessIsMobileSuccess, false);
  assert.equal(report.objects.policy.summary.lastSuccessMeansCompleteCapture, false);
  assert.equal(report.objects.health.summary.httpStatus, 403);
  assert.equal(report.objects.health.summary.freshProviderRequestPerformed, false);
  assert.equal(report.objects.scan.summary.offersSeen, 49922); assert.equal(report.objects.scan.summary.hasCursor, true);
  noPrivate(report);
});

test('stored disabled market is distinct from an enabled source switch; timestamp and history values remain exact', async () => {
  const f = setup(); f.values.controls.markets.europe.enabled = false;
  const report = await f.run(); assert.equal(report.passed, true);
  assert.equal(report.objects.controls.summary.sources.mobile_de_open.enabled, true);
  assert.equal(report.objects.controls.summary.sources.mobile_de_open.allowedByStoredSwitches, false);
  assert.equal(report.objects.controls.summary.history.latestEuropeChangeAt, enabledAt); noPrivate(report);
});

test('optional absent objects stay unknown without defaults; missing controls fails after its one body GET', async () => {
  const optional = setup(); for (const name of ['operations', 'policy', 'health', 'scan']) optional.values[name] = null;
  const report = await optional.run(); assert.equal(report.passed, true); assert.equal(report.requests.totalGets, 12);
  for (const name of ['operations', 'policy', 'health', 'scan']) assert.deepEqual(report.objects[name],
    {found: false, aclVerified: false, bytes: null, sha256: null, summary: null});
  noPrivate(report);
  const missing = setup(); missing.values.controls = null;
  const failed = await missing.run(); assert.equal(failed.passed, false); assert.equal(failed.errorCode, 'controls_missing');
  assert.equal(failed.requests.totalGets, 4); assert.equal(failed.requests.objectGets, 1); noPrivate(failed);
});

test('configuration and credentials refuse before any network request', async () => {
  for (const changed of [{YC_OBJECT_STORAGE_ENDPOINT: 'https://private.invalid'}, {YC_OBJECT_STORAGE_BUCKET: 'foreign'},
    {YC_OBJECT_STORAGE_PREFIX: 'foreign/'}, {YC_OBJECT_STORAGE_REGION: 'other'},
    {YC_OBJECT_STORAGE_ACCESS_KEY_ID: ''}, {YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: '\n' + PRIVATE}]) {
    let calls = 0;
    const report = await observeEuropeAdminState({environment: {...environment, ...changed}, clock: () => NOW,
      fetcher: async () => {calls++; throw Error(PRIVATE);}});
    assert.equal(calls, 0); assert.equal(report.passed, false); assert.equal(report.requests.totalGets, 0); noPrivate(report);
  }
});

test('network boundary blocks mutation, listing, foreign targets, duplicate reads and request reordering before fetch', async () => {
  let calls = 0;
  const guard = createEuropeAdminStateRequestGuard({fetcher: async () => {calls++; return response('');}, clock: () => NOW, deadlineAt: NOW + 90000});
  const init = {method: 'GET', redirect: 'error', credentials: 'omit', signal: new AbortController().signal};
  const first = ORIGIN + BUCKET + '?acl=';
  for (const [url, options] of [[first, {...init, method: 'PUT'}], [first, {...init, method: 'POST'}],
    [first, {...init, method: 'DELETE'}], [first, {...init, body: ''}], [first, {...init, redirect: 'follow'}],
    [first, {...init, credentials: 'include'}], [ORIGIN + BUCKET + '?list-type=2', init],
    [ORIGIN + PREFIX + KEYS.controls, init], ['https://www.mobile.de/consumer/api/search/srp', init],
    ['https://avtocena.com/api/crm/storage-health', init], [first + '&acl=', init],
    [ORIGIN + PREFIX + 'catalog/operations/markets/china.json', init]]) {
    await assert.rejects(guard.fetch(url, options));
  }
  assert.equal(calls, 0); await guard.fetch(first, init); assert.equal(calls, 1);
  await assert.rejects(guard.fetch(first, init)); assert.equal(calls, 1);
});

test('public or foreign ACL and granting bucket policy stop before object bytes', async () => {
  for (const [target, body, code, calls] of [[BUCKET + '?acl=', '<public>' + PRIVATE + '</public>', 'bucket_acl', 1],
    [BUCKET + '?policy=', JSON.stringify({Version: '2012-10-17', Statement: [{Effect: 'Allow', Principal: '*'}]}), 'bucket_policy', 2],
    [PREFIX + KEYS.controls + '?acl=', acl('foreign-owner'), 'object_acl', 3]]) {
    const f = setup(); f.overrides.set(target, () => response(body)); const report = await f.run();
    assert.equal(report.passed, false); assert.equal(report.errorCode, code); assert.equal(f.requests.length, calls);
    assert.equal(report.requests.objectGets, 0); noPrivate(report);
  }
});

test('ACL absence followed by a created object is unknown, never a private readable body or an implicit retry', async () => {
  const f = setup(); let bodyReads = 0;
  f.overrides.set(PREFIX + KEYS.controls + '?acl=', () => response('', 404));
  f.overrides.set(PREFIX + KEYS.controls, () => ({status: 200, headers: new Headers(), body: {
    getReader() {bodyReads++; throw Error(PRIVATE);}, cancel() {},
  }}));
  const report = await f.run(); assert.equal(report.errorCode, 'object_acl_changed');
  assert.equal(report.passed, false); assert.equal(bodyReads, 0); assert.equal(f.requests.length, 4); noPrivate(report);
});

test('HTTP refusal, redirects and transient transport failure remain single attempts with finite private diagnostics', async () => {
  for (const mode of ['http', 'redirect', 'transport', 'hostile']) {
    const f = setup(); let accessed = 0;
    f.overrides.set(PREFIX + KEYS.controls, () => {
      if (mode === 'http') return response(PRIVATE, 503);
      if (mode === 'redirect') return {status: 200, redirected: true, url: 'https://private.invalid/' + PRIVATE, body: {cancel() {}}};
      if (mode === 'transport') throw Object.assign(Error(PRIVATE), {cause: {code: 'ECONNRESET', message: PRIVATE}});
      const error = {}; Object.defineProperty(error, 'cause', {get() {accessed++; throw Error(PRIVATE);}}); throw error;
    });
    const report = await f.run(); assert.equal(report.passed, false); assert.equal(f.requests.length, 4);
    assert.equal(report.requests.objectGets, 1); assert.equal(accessed, 0); noPrivate(report);
    if (mode === 'http') assert.equal(report.httpStatus, 503);
    if (mode === 'transport') assert.equal(report.transportCode, 'ECONNRESET');
    if (mode === 'hostile') assert.equal(report.transportCode, 'UNCLASSIFIED');
  }
});

test('declared and streamed oversized bodies are rejected without hashing or exporting partial data', async () => {
  for (const mode of ['declared', 'streamed']) {
    const f = setup(); let readerCalls = 0, cancellations = 0;
    const reader = {async read() {readerCalls++; return {done: false, value: new Uint8Array(readerCalls === 1 ? LIMITS.objectBytes : 1)};},
      cancel() {cancellations++;}, releaseLock() {}};
    f.overrides.set(PREFIX + KEYS.controls, () => ({status: 200,
      headers: new Headers(mode === 'declared' ? {'content-length': String(LIMITS.objectBytes + 1)} : {}),
      body: {getReader: () => reader, cancel() {cancellations++;}}}));
    const report = await f.run(); assert.equal(report.passed, false);
    assert.equal(report.errorCode, mode === 'declared' ? 'content_length' : 'body_limit');
    assert.equal(readerCalls, mode === 'declared' ? 0 : 2); assert.ok(cancellations >= 1);
    assert.equal(report.objects.controls.sha256, null); assert.equal(report.requests.objectGets, 1); noPrivate(report);
  }
});

test('bad JSON, missing owner switches and malformed history cannot become defaults or a successful observation', async () => {
  for (const mode of ['json', 'missing', 'history', 'encoding']) {
    const f = setup();
    if (mode === 'json') f.overrides.set(PREFIX + KEYS.controls, () => response('{"private":"' + PRIVATE));
    if (mode === 'encoding') f.overrides.set(PREFIX + KEYS.controls, () => response(new Uint8Array([0xff, 0xfe])));
    if (mode === 'missing') delete f.values.controls.sources.mobile_de_open;
    if (mode === 'history') f.values.controls.history[0].at = PRIVATE;
    const report = await f.run(); assert.equal(report.passed, false); assert.equal(report.objects.controls.summary, null);
    assert.equal(report.requests.totalGets, 4); noPrivate(report);
  }
});

test('unknown free text is null and an uninterpretable source list is not zero mobile rows', async () => {
  const f = setup();
  f.values.operations.publicationStatus = PRIVATE; f.values.operations.qualityStatus = PRIVATE; f.values.operations.sources = {};
  f.values.policy.accessMode = PRIVATE; f.values.policy.maxPagesPerRun = PRIVATE; f.values.health.httpStatus = PRIVATE;
  f.values.scan.status = PRIVATE;
  const report = await f.run(); assert.equal(report.passed, true);
  assert.equal(report.objects.operations.summary.sourceRowsRecognized, false);
  assert.equal(report.objects.operations.summary.mobileRows, null); assert.equal(report.objects.operations.summary.publicationStatus, null);
  assert.equal(report.objects.policy.summary.accessMode, null); assert.equal(report.objects.policy.summary.maxPagesPerRun, null);
  assert.equal(report.objects.health.summary.httpStatus, null); assert.deepEqual(report.objects.scan.summary, {schemaRecognized: false}); noPrivate(report);
  const emptyId = setup(); emptyId.values.operations.sources = [{sourceId: ''}];
  const unknown = await emptyId.run(); assert.equal(unknown.objects.operations.summary.sourceRowsRecognized, false);
  assert.equal(unknown.objects.operations.summary.mobileRows, null); noPrivate(unknown);
});

test('one exact mobile row is reported separately; duplicate mobile rows are ambiguous', async () => {
  const f = setup(); f.values.operations.sources.push({sourceId: 'mobile_de_open', required: true, pages: 9, observations: 81,
    stopReason: 'blocked', errors: [PRIVATE], initialCursor: PRIVATE});
  const report = await f.run(); assert.equal(report.objects.operations.summary.mobile.observations, 81);
  assert.equal(report.objects.operations.summary.mobile.stopReason, 'blocked'); noPrivate(report);
  const duplicate = setup(); duplicate.values.operations.sources = [f.values.operations.sources[1], f.values.operations.sources[1]];
  const ambiguous = await duplicate.run(); assert.equal(ambiguous.objects.operations.summary.mobileRows, 2);
  assert.equal(ambiguous.objects.operations.summary.mobile, null); noPrivate(ambiguous);
});

test('a fetch or body reader ignoring abort still cannot exceed the finite outer request deadline', async t => {
  const original = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', (callback, milliseconds, ...args) =>
    original(callback, milliseconds === LIMITS.totalTimeoutMs ? 80 : milliseconds === LIMITS.requestTimeoutMs ? 10 : milliseconds, ...args));
  for (const mode of ['fetch', 'body']) {
    const f = setup(); let lateResolve, reads = 0;
    f.overrides.set(PREFIX + KEYS.controls, () => mode === 'fetch' ? new Promise(resolve => {lateResolve = resolve;})
      : {status: 200, headers: new Headers(), body: {getReader: () => ({read() {reads++; return new Promise(() => {});}, cancel() {}, releaseLock() {}}), cancel() {}}});
    const report = await f.run(); assert.equal(report.passed, false); assert.equal(report.errorCode, 'deadline');
    assert.equal(f.requests.length, 4); assert.equal(reads, mode === 'body' ? 1 : 0); noPrivate(report);
    if (lateResolve) {lateResolve(response(JSON.stringify(f.values.controls))); await Promise.resolve();}
    assert.equal(f.requests.length, 4, 'late completion cannot start the next read'); assert.equal(report.passed, false);
  }
});

test('shared total deadline refuses the next allowed read without beginning a second attempt', async () => {
  const f = setup();
  f.overrides.set(PREFIX + KEYS.controls, () => {f.advance(LIMITS.totalTimeoutMs); return response(JSON.stringify(f.values.controls));});
  const report = await f.run(); assert.equal(report.errorCode, 'deadline'); assert.equal(report.passed, false);
  assert.equal(f.requests.length, 4); noPrivate(report);
});

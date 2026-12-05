import test from 'node:test';
import assert from 'node:assert/strict';
import {
  observeEuropeAutoApiAccess, EUROPE_AUTOAPI_ACCESS_LIMITS as LIMITS,
} from '../scripts/catalog-next/europe-autoapi-access-observer.mjs';

const KEY = 'synthetic_PRIVATE_autoapi_key_7fa1&?=';
const SECRET = 'private_upstream_value_8eb2';
const valid = () => ({
  mark: { [SECRET]: { model: [`Model_${SECRET}`, 'Other'] } },
  transmission: ['Automatic'], color: ['Blue', 'Black'], body_type: ['Limousine'],
  engine_type: ['Petrol'], full_fuel_type: ['Petrol'],
  ignored_private: { token: SECRET, url: `https://private.invalid/${SECRET}` },
});
const response = (value, { status = 200, headers = {}, url = '', redirected = false } = {}) => {
  const body = typeof value === 'string' || value instanceof Uint8Array ? value : JSON.stringify(value);
  const result = new Response(body, { status, headers: { 'content-type': 'application/json', ...headers } });
  Object.defineProperties(result, { url: { value: url }, redirected: { value: redirected } });
  return result;
};
function deferred() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }
function assertPrivate(report) {
  const text = JSON.stringify(report);
  for (const forbidden of [KEY, encodeURIComponent(KEY), SECRET, 'private.invalid', 'api_key=', '"stack"', '"message"']) {
    assert.equal(text.includes(forbidden), false, forbidden);
  }
  assert.ok(Buffer.byteLength(text) <= LIMITS.maxReportBytes);
  for (const field of ['sourceCompleteness', 'marketCollectionStarted', 'activated', 'listingAccessEstablished',
    'dataFreshnessEstablished', 'subscriptionScopeEstablished']) assert.equal(report[field], false);
  for (const field of ['retries', 'redirectsFollowed', 'listingRequests', 'detailRequests', 'storageReads',
    'storageWrites', 'hostRequests', 'publicSiteRequests', 'publicationWrites', 'sourceMutations',
    'subscriptionWrites', 'purchases']) assert.equal(report[field], 0);
}

test('one fixed authenticated metadata request returns counts only, never an inventory or subscription claim', async () => {
  let requests = 0;
  const report = await observeEuropeAutoApiAccess({ apiKey: KEY, fetchImpl: async (input, init) => {
    requests++;
    const url = new URL(input);
    assert.equal(url.origin, 'https://api1.auto-api.com');
    assert.equal(url.pathname, '/api/v2/mobilede/filters');
    assert.deepEqual([...url.searchParams.keys()], ['api_key']);
    assert.equal(url.searchParams.get('api_key'), KEY);
    assert.equal(url.username, ''); assert.equal(url.password, '');
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'error'); assert.equal(init.credentials, 'omit');
    assert.deepEqual(init.headers, { accept: 'application/json' });
    assert.ok(init.signal instanceof AbortSignal);
    return response(valid(), { url: input });
  } });
  assert.equal(requests, 1); assert.equal(report.providerRequests, 1);
  assert.equal(report.passed, true); assert.equal(report.accepted, true); assert.equal(report.status, 'observed');
  assert.equal(report.errorCode, null); assert.equal(report.http.status, 200); assert.equal(report.bodyComplete, true);
  assert.equal(report.requestScope.apiVersion, 'v2');
  assert.equal(report.http.bytesRead, Buffer.byteLength(JSON.stringify(valid())));
  assert.deepEqual(report.filterCounts, { makes: 1, models: 2, transmissions: 1, colors: 2, bodyTypes: 1, engineTypes: 1, fullFuelTypes: 1 });
  assertPrivate(report);
});

test('invalid keys and configuration fail before any request and never stringify supplied values', async () => {
  let requests = 0, keyConversions = 0;
  const fetchImpl = async () => { requests++; throw Error(SECRET); };
  for (const apiKey of [undefined, null, '', ' \t', 'bad\nkey', 'a'.repeat(4097), 'ключ', { toString() { keyConversions++; return KEY; } }]) {
    const report = await observeEuropeAutoApiAccess({ apiKey, fetchImpl });
    assert.equal(report.errorCode, 'key_missing_or_invalid'); assert.equal(report.providerRequests, 0); assertPrivate(report);
  }
  for (const options of [{ fetchImpl: null }, { now: null }, { signal: {} }]) {
    const report = await observeEuropeAutoApiAccess({ apiKey: KEY, fetchImpl, ...options });
    assert.equal(report.errorCode, 'configuration'); assert.equal(report.providerRequests, 0); assertPrivate(report);
  }
  for (const now of [() => SECRET, () => { throw Error(KEY); }]) {
    const report = await observeEuropeAutoApiAccess({ apiKey: KEY, fetchImpl, now });
    assert.equal(report.errorCode, 'clock'); assert.equal(report.providerRequests, 0); assertPrivate(report);
  }
  assert.equal(requests, 0); assert.equal(keyConversions, 0);
});

test('all refused and failed statuses stop once and cancel without reading or exporting bodies', async () => {
  for (const status of [401, 403, 429, 404, 500, 503]) {
    let requests = 0, reads = 0, cancels = 0;
    const report = await observeEuropeAutoApiAccess({ apiKey: KEY, fetchImpl: async () => {
      requests++;
      return { status, headers: new Headers({ 'content-type': 'application/json' }), body: {
        getReader() { reads++; throw Error(SECRET); }, cancel() { cancels++; throw Error(KEY); },
      } };
    } });
    assert.equal(requests, 1); assert.equal(reads, 0); assert.equal(cancels, 1);
    assert.equal(report.errorCode, [401, 403, 429].includes(status) ? 'access_refused' : 'http_status');
    assert.equal(report.passed, false); assert.equal(report.http.bytesRead, 0); assertPrivate(report);
  }
});

test('redirects and a foreign final URL are rejected without following or reading', async () => {
  for (const options of [{ status: 301 }, { status: 302 }, { redirected: true }, { url: `https://private.invalid/${KEY}` }]) {
    let requests = 0;
    const report = await observeEuropeAutoApiAccess({ apiKey: KEY, fetchImpl: async () => {
      requests++; return response(valid(), options);
    } });
    assert.equal(requests, 1); assert.equal(report.errorCode, 'redirect_refused');
    assert.equal(report.http.bytesRead, 0); assertPrivate(report);
  }
});

test('invalid JSON, malformed filters and HTTP200 provider errors cannot pass', async () => {
  const noColor = valid(); delete noColor.color;
  const cases = [
    [`{"${SECRET}":`, 'json'],
    [[], 'filter_shape'], [{}, 'filter_shape'], [noColor, 'filter_shape'],
    [{ ...valid(), mark: [] }, 'filter_shape'], [{ ...valid(), mark: { BMW: { model: {} } } }, 'filter_shape'],
    [{ ...valid(), color: [SECRET, null] }, 'filter_shape'],
    [{ ...valid(), error: { message: KEY } }, 'provider_error'],
    [{ ...valid(), errors: [SECRET] }, 'provider_error'],
    [{ ...valid(), success: false }, 'provider_error'], [{ ...valid(), status: 'error' }, 'provider_error'],
  ];
  for (const [value, code] of cases) {
    let requests = 0;
    const report = await observeEuropeAutoApiAccess({ apiKey: KEY, fetchImpl: async () => { requests++; return response(value); } });
    assert.equal(requests, 1); assert.equal(report.errorCode, code); assert.equal(report.filterCounts, null); assertPrivate(report);
  }
});

test('non-JSON and declared oversized responses are cancelled before a reader is acquired', async () => {
  for (const [headers, code] of [
    [{ 'content-type': 'text/html' }, 'content_type'],
    [{ 'content-type': 'application/json', 'content-length': String(LIMITS.maxResponseBytes + 1) }, 'body_limit'],
    [{ 'content-type': 'application/json', 'content-length': '-1' }, 'content_length'],
  ]) {
    let readers = 0, cancels = 0;
    const report = await observeEuropeAutoApiAccess({ apiKey: KEY, fetchImpl: async () => ({ status: 200, headers: new Headers(headers),
      body: { getReader() { readers++; throw Error(KEY); }, async cancel() { cancels++; } },
    }) });
    assert.equal(readers, 0); assert.equal(cancels, 1); assert.equal(report.errorCode, code); assertPrivate(report);
  }
});

test('stream bound cancels immediately and retains at most2MiB', async () => {
  let reads = 0, cancels = 0, releases = 0;
  const report = await observeEuropeAutoApiAccess({ apiKey: KEY, fetchImpl: async () => ({
    status: 200, headers: new Headers({ 'content-type': 'application/json' }), body: { getReader: () => ({
      async read() { reads++; return { done: false, value: new Uint8Array(reads === 1 ? LIMITS.maxResponseBytes : 1) }; },
      async cancel() { cancels++; }, releaseLock() { releases++; },
    }) },
  }) });
  assert.equal(report.errorCode, 'body_limit'); assert.equal(reads, 2); assert.equal(cancels, 1); assert.equal(releases, 1);
  assert.equal(report.http.bytesRead, LIMITS.maxResponseBytes + 1); assert.equal(report.http.retainedBytes, LIMITS.maxResponseBytes);
  assert.equal(report.bodyComplete, false); assertPrivate(report);
});

test('transport and body exceptions expose neither messages nor keys and are not retried', async () => {
  for (const thrown of [Error(`failed ${KEY} ${SECRET}`), new Proxy({}, { getPrototypeOf() { throw Error(KEY); } })]) {
    let calls = 0;
    const report = await observeEuropeAutoApiAccess({ apiKey: KEY, fetchImpl: async () => { calls++; throw thrown; } });
    assert.equal(calls, 1); assert.equal(report.errorCode, 'transport'); assertPrivate(report);
  }
  let cancels = 0;
  const report = await observeEuropeAutoApiAccess({ apiKey: KEY, fetchImpl: async () => ({ status: 200,
    headers: new Headers({ 'content-type': 'application/json' }), body: { getReader: () => ({
      async read() { throw Error(`stream ${KEY}`); }, async cancel() { cancels++; }, releaseLock() {},
    }) },
  }) });
  assert.equal(cancels, 1); assert.equal(report.errorCode, 'transport'); assertPrivate(report);
  const invalidUtf8 = await observeEuropeAutoApiAccess({ apiKey: KEY, fetchImpl: async () => response(new Uint8Array([0xc3, 0x28])) });
  assert.equal(invalidUtf8.errorCode, 'encoding'); assertPrivate(invalidUtf8);
});

test('one total deadline bounds stalled fetch and body; late completions cannot mutate reports', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const stage of ['fetch', 'body']) {
    let epoch = Date.parse('2026-12-05T13:00:00Z'), requests = 0, cancels = 0, requestSignal;
    const entered = deferred(), waiting = deferred();
    const operation = observeEuropeAutoApiAccess({ apiKey: KEY, now: () => new Date(epoch).toISOString(), fetchImpl: async (_url, init) => {
      requests++; requestSignal = init.signal;
      if (stage === 'fetch') { entered.resolve(); return waiting.promise; }
      return { status: 200, headers: new Headers({ 'content-type': 'application/json' }), body: { getReader: () => ({
        read() { entered.resolve(); return waiting.promise; }, async cancel() { cancels++; }, releaseLock() {},
      }) } };
    } });
    await entered.promise;
    epoch += LIMITS.totalTimeoutMs; t.mock.timers.tick(LIMITS.totalTimeoutMs);
    const report = await operation, before = JSON.stringify(report);
    assert.equal(report.errorCode, 'timeout'); assert.equal(requestSignal.aborted, true); assert.equal(requests, 1);
    assert.equal(report.elapsedMs, LIMITS.totalTimeoutMs); assertPrivate(report);
    if (stage === 'fetch') waiting.resolve({ body: { async cancel() { cancels++; } } });
    else waiting.resolve({ done: false, value: Buffer.from(SECRET) });
    for (let i = 0; i < 6; i++) await Promise.resolve();
    assert.equal(JSON.stringify(report), before); assert.equal(cancels, 1);
  }
});

test('caller cancellation before request makes zero calls and stalled cancellation terminates once', async () => {
  const before = new AbortController(); before.abort();
  let calls = 0;
  const report = await observeEuropeAutoApiAccess({ apiKey: KEY, signal: before.signal, fetchImpl: async () => { calls++; } });
  assert.equal(report.errorCode, 'cancelled'); assert.equal(calls, 0); assert.equal(report.providerRequests, 0); assertPrivate(report);
  const during = new AbortController(), entered = deferred();
  const operation = observeEuropeAutoApiAccess({ apiKey: KEY, signal: during.signal, fetchImpl: async () => {
    calls++; entered.resolve(); return new Promise(() => {});
  } });
  await entered.promise; during.abort();
  const cancelled = await operation;
  assert.equal(cancelled.errorCode, 'cancelled'); assert.equal(calls, 1); assertPrivate(cancelled);
});

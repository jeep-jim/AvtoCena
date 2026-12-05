import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  checkedEuropeSourceObserverConfig,
  EUROPE_SOURCE_OBSERVER_LIMITS as LIMITS,
  runEuropeSourceObserver,
} from '../scripts/catalog-next/europe-source-observer.mjs';

const config = () => ({ version: 1, purpose: 'access-schema-only', sourceId: 'mobile_de_open', marketSelection: null });
const SECRET = 'synthetic_PRIVATE_nonce_7ac341';
const payload = () => ({ searchResults: { numPages: 2, numResultsTotal: 12, items: [
  { id: 'example-private-id', make: 'Make', model: 'Model', price: { grossAmount: 21000, grossCurrency: 'EUR' },
    attr: { fr: '05/2022', pw: '110 kW (150 PS)', cc: '1498', ml: '12000', ft: 'Benzin' },
    relativeUrl: `/fahrzeuge/details.html?id=example-private-id&token=${SECRET}`, numImages: 9,
    privateCustomer: { email: 'private@example.invalid', authorization: SECRET } },
  { id: 'example-private-id', make: 'Make', model: 'Model', price: { grossAmount: 0 },
    url: `https://private.invalid/${SECRET}`, attr: {} },
  { make: 'Make', model: 'Other', price: { grossAmount: 4000, grossCurrency: 'EUR' } },
] } });
const response = (value, { status = 200, headers = {}, url = '', redirected = false } = {}) => {
  const body = typeof value === 'string' || value instanceof Uint8Array ? value : JSON.stringify(value);
  const result = new Response(body, { status, headers: { 'content-type': 'application/json', ...headers } });
  Object.defineProperties(result, { url: { value: url }, redirected: { value: redirected } });
  return result;
};
function deferred() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }
function noPrivate(report) {
  const text = JSON.stringify(report);
  for (const value of [SECRET, 'example-private-id', 'private@example.invalid', 'private.invalid', 'authorization', '"stack"', '"message"']) {
    assert.equal(text.includes(value), false, `aggregate must not contain ${value}`);
  }
  assert.ok(Buffer.byteLength(text) <= LIMITS.maxReportBytes);
}

test('explicit diagnostic config rejects missing, market-selection, foreign-source and untrusted fields before GET', async () => {
  let requests = 0, getterCalls = 0;
  const getter = config(); Object.defineProperty(getter, 'marketSelection', { enumerable: true, get() { getterCalls++; throw Error(SECRET); } });
  const cases = [undefined, {}, { ...config(), sourceId: 'autoscout_europe_open' }, { ...config(), marketSelection: { years: [2022] } },
    { ...config(), yearFrom: 2022 }, { ...config(), url: `https://private.invalid/${SECRET}` }, getter];
  for (const value of cases) {
    const report = await runEuropeSourceObserver({ config: value, fetcher: async () => { requests++; throw Error('unexpected'); } });
    assert.equal(report.passed, false); assert.equal(report.errorCode, 'configuration');
    assert.equal(report.providerRequests, 0); noPrivate(report);
  }
  assert.equal(requests, 0); assert.equal(getterCalls, 0);
  assert.deepEqual(checkedEuropeSourceObserverConfig(config()), config());
  assert.ok(Object.isFrozen(checkedEuropeSourceObserverConfig(config())));
});

test('one fixed initial SRP GET exports real aggregate shape without selecting a market or following pagination', async () => {
  let requests = 0;
  const body = JSON.stringify(payload());
  const report = await runEuropeSourceObserver({ config: config(), fetcher: async (input, init) => {
    requests++;
    const api = new URL(input), query = new URL(api.searchParams.get('url'));
    assert.equal(api.origin, 'https://www.mobile.de'); assert.equal(api.pathname, '/consumer/api/search/srp');
    assert.deepEqual([...api.searchParams.keys()], ['url']);
    assert.equal(query.origin, 'https://suchen.mobile.de'); assert.equal(query.pathname, '/fahrzeuge/search.html');
    assert.deepEqual(Object.fromEntries(query.searchParams), { isSearchRequest: 'true', vc: 'Car', pageNumber: '1' });
    for (const key of ['fr', 'pw', 'cc', 'dam']) assert.equal(query.searchParams.has(key), false);
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'error'); assert.equal(init.credentials, 'omit');
    assert.equal(init.headers['x-mobile-client'], 'de.mobile.consumer-webapp');
    assert.equal(Object.hasOwn(init.headers, 'authorization'), false); assert.equal(Object.hasOwn(init.headers, 'cookie'), false);
    return response(body, { url: input });
  } });
  assert.equal(requests, 1); assert.equal(report.providerRequests, 1); assert.equal(report.passed, true);
  assert.equal(report.status, 'observed'); assert.equal(report.phase, 'complete');
  assert.equal(report.notMarketSelection, true); assert.equal(report.selectionPolicyApplied, false); assert.equal(report.sourceCompleteness, false);
  assert.equal(report.nextPageRequests, 0); assert.equal(report.vipRequests, 0); assert.equal(report.retries, 0);
  assert.equal(report.storageWrites, 0); assert.equal(report.hostRequests, 0); assert.equal(report.publicationWrites, 0);
  assert.equal(report.sourceShape.reportedNumPages, 2); assert.equal(report.sourceShape.reportedNumResultsTotal, 12);
  assert.deepEqual(report.sourceShape.counts, { rows: 3, objectRows: 3, idRows: 2, uniqueIds: 1, duplicateIds: 1,
    makeRows: 3, modelRows: 3, positivePriceRows: 2, currencyRows: 2, registrationRows: 1,
    powerRows: 1, engineRows: 1, mileageRows: 1, fuelRows: 1, listingUrlRows: 2, sameSourceUrlRows: 1, positiveImageCountRows: 1 });
  assert.equal(report.http.bytesRead, Buffer.byteLength(body)); assert.equal(report.http.retainedBytes, Buffer.byteLength(body));
  assert.equal(report.http.sha256, createHash('sha256').update(body).digest('hex')); noPrivate(report);
});

test('access refusal and redirects terminate after one attempt without reading or bypassing the response', async () => {
  let total = 0, bodyReads = 0;
  for (const status of [401, 403, 429, 302, 503]) {
    const report = await runEuropeSourceObserver({ config: config(), fetcher: async () => {
      total++; return { status, headers: new Headers({ 'content-type': 'text/html' }),
        body: { getReader() { bodyReads++; throw Error(SECRET); } } };
    } });
    assert.equal(report.passed, false); assert.equal(report.providerRequests, 1); assert.equal(report.retries, 0);
    assert.equal(report.errorCode, [401, 403, 429].includes(status) ? 'access_refused' : 'http_status'); noPrivate(report);
  }
  for (const options of [{ redirected: true }, { url: `https://private.invalid/${SECRET}` }]) {
    const report = await runEuropeSourceObserver({ config: config(), fetcher: async () => { total++; return response(payload(), options); } });
    assert.equal(report.errorCode, 'redirect_refused'); assert.equal(report.providerRequests, 1); noPrivate(report);
  }
  assert.equal(total, 7); assert.equal(bodyReads, 0);
});

test('challenge, malformed structure and contradictory first-page totals cannot pass as an observation', async () => {
  const cases = [
    [() => response(`<html>Access denied CAPTCHA ${SECRET}</html>`, { headers: { 'content-type': 'text/html' } }), 'source_challenge'],
    [() => response({ error: { message: `challenge ${SECRET}` } }), 'source_challenge'],
    [() => response({ error: { message: SECRET } }), 'source_error'],
    [() => response(`{"${SECRET}":`), 'json'],
    [() => response({}), 'source_shape'],
    [() => response({ searchResults: { items: [], numResultsTotal: 0 } }), 'pagination_metadata'],
    [() => response({ searchResults: { items: [], numPages: 1, numResultsTotal: 5 } }), 'pagination_metadata'],
    [() => response({ searchResults: { items: [{ id: SECRET }, { id: SECRET }], numPages: 1, numResultsTotal: 1 } }), 'pagination_metadata'],
    [() => response({ searchResults: { items: [], numPages: -1, numResultsTotal: 0 } }), 'pagination_metadata'],
  ];
  for (const [makeResponse, code] of cases) {
    let requests = 0;
    const report = await runEuropeSourceObserver({ config: config(), fetcher: async () => { requests++; return makeResponse(); } });
    assert.equal(requests, 1); assert.equal(report.passed, false); assert.equal(report.errorCode, code);
    assert.equal(report.sourceCompleteness, false); noPrivate(report);
  }
  const empty = await runEuropeSourceObserver({ config: config(), fetcher: async () => response({ searchResults: { items: [], numPages: 0, numResultsTotal: 0 } }) });
  assert.equal(empty.passed, true); assert.equal(empty.sourceCompleteness, false); assert.equal(empty.sourceShape.counts.rows, 0);
});

test('streaming size gate retains at most2MiB and cancels immediately at the crossing chunk', async () => {
  let reads = 0, cancels = 0, releases = 0, requests = 0;
  const reader = { async read() { reads++; return { done: false, value: new Uint8Array(reads === 1 ? LIMITS.maxResponseBytes : 1) }; },
    async cancel() { cancels++; }, releaseLock() { releases++; } };
  const report = await runEuropeSourceObserver({ config: config(), fetcher: async () => {
    requests++; return { status: 200, headers: new Headers({ 'content-type': 'application/json' }), body: { getReader: () => reader } };
  } });
  assert.equal(requests, 1); assert.equal(reads, 2); assert.equal(cancels, 1); assert.equal(releases, 1);
  assert.equal(report.errorCode, 'body_limit'); assert.equal(report.passed, false); assert.equal(report.bodyComplete, false);
  assert.equal(report.http.bytesRead, LIMITS.maxResponseBytes + 1); assert.equal(report.http.retainedBytes, LIMITS.maxResponseBytes);
  assert.equal(report.http.sha256, null); noPrivate(report);
});

test('declared oversized body is refused before obtaining a reader', async () => {
  let readers = 0;
  const report = await runEuropeSourceObserver({ config: config(), fetcher: async () => ({ status: 200,
    headers: new Headers({ 'content-type': 'application/json', 'content-length': String(LIMITS.maxResponseBytes + 1) }),
    body: { getReader() { readers++; throw Error(SECRET); } },
  }) });
  assert.equal(readers, 0); assert.equal(report.errorCode, 'body_limit'); assert.equal(report.phase, 'headers');
  assert.equal(report.http.bytesRead, 0); assert.equal(report.providerRequests, 1); noPrivate(report);
});

test('one total deadline bounds stalled headers and body; late completion cannot mutate the returned report', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const stall of ['headers', 'body']) {
    let epoch = 1796443200000, signal, requests = 0, cancelled = 0;
    const waiting = deferred(), entered = deferred();
    const operation = runEuropeSourceObserver({ config: config(), clock: () => epoch, fetcher: async (_url, init) => {
      requests++; signal = init.signal;
      if (stall === 'headers') { entered.resolve(); return waiting.promise; }
      return { status: 200, headers: new Headers({ 'content-type': 'application/json' }), body: { getReader: () => ({
        read() { entered.resolve(); return waiting.promise; }, async cancel() { cancelled++; }, releaseLock() {},
      }) } };
    } });
    await entered.promise; epoch += LIMITS.totalTimeoutMs; t.mock.timers.tick(LIMITS.totalTimeoutMs);
    const report = await operation, saved = JSON.stringify(report);
    assert.equal(report.errorCode, 'timeout'); assert.equal(report.passed, false); assert.equal(signal.aborted, true);
    assert.equal(report.elapsedMs, LIMITS.totalTimeoutMs); assert.equal(requests, 1);
    assert.equal(report.http.bytesRead, 0); assert.equal(report.http.sha256, null);
    if (stall === 'headers') waiting.resolve(response(payload())); else waiting.resolve({ done: false, value: Buffer.from(SECRET) });
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    assert.equal(JSON.stringify(report), saved); assert.equal(requests, 1);
    assert.equal(cancelled, stall === 'body' ? 1 : 0); noPrivate(report);
  }
});

test('transport diagnostics whitelist data once and never export messages, URLs, headers, getters or Proxy content', async () => {
  const direct = new TypeError(`fetch failed https://private.invalid/${SECRET}`, { cause: Object.assign(new Error(SECRET), { code: 'ENOTFOUND', authorization: SECRET }) });
  const unknown = new TypeError(SECRET, { cause: Object.assign(new Error(SECRET), { code: SECRET }) });
  let traps = 0;
  const opaque = new Proxy({}, { getOwnPropertyDescriptor() { traps++; throw Error(SECRET); }, getPrototypeOf() { traps++; throw Error(SECRET); } });
  const proxied = new TypeError(SECRET, { cause: opaque });
  const getter = new TypeError(SECRET); Object.defineProperty(getter, 'cause', { get() { traps++; throw Error(SECRET); } });
  for (const [error, code] of [[direct, 'ENOTFOUND'], [unknown, 'UNCLASSIFIED'], [proxied, 'UNCLASSIFIED'], [getter, 'UNCLASSIFIED']]) {
    let calls = 0;
    const report = await runEuropeSourceObserver({ config: config(), fetcher: async () => { calls++; throw error; } });
    assert.equal(calls, 1); assert.equal(report.providerRequests, 1); assert.equal(report.errorCode, 'transport');
    assert.deepEqual(report.transport, { errorName: 'TypeError', code }); noPrivate(report);
  }
  assert.equal(traps, 0);
});

const compatibilityConfig = () => ({ version: 2, purpose: 'adapter-request-compatibility',
  sourceId: 'mobile_de_open', marketSelection: null, requestProfile: 'historical-first-shard-2026' });
const historicalAdapterSha256 = 'aaf05f9e5bcad4a0e6426b87a658dee38f32845573cc57cb3ea6365e67a5dd36';

test('the retained refusal prefix identifies a JavaScript challenge without running it or exporting its data', async () => {
  let calls = 0;
  const body = `<html>Please enable JS and disable any ad blocker<script src="https://ct.captcha-delivery.com/c.js"></script> ${SECRET}</html>`;
  const report = await runEuropeSourceObserver({ config: compatibilityConfig(), fetcher: async input => {
    calls++;
    return response(body, { status: 403, headers: { 'content-type': 'text/html' }, url: input });
  } });
  assert.equal(calls, 1);
  assert.equal(report.errorCode, 'access_refused');
  assert.equal(report.refusalMarkers.classification, 'datadome_marker');
  assert.equal(report.refusalMarkers.markers.javascriptRequired, true);
  assert.equal(report.refusalMarkers.markers.challenge, true);
  assert.equal(report.refusalMarkers.causeEstablished, false);
  assert.equal(report.refusalMarkers.accountBlockEstablished, false);
  assert.equal(report.refusalMarkers.inputBodyComplete, true);
  assert.equal(report.refusalDocument.inputBodyComplete, true);
  assert.match(report.refusalDocument.text, /Please enable JS and disable any ad blocker/);
  assert.equal(report.refusalDocument.text.includes(SECRET), false);
  assert.equal(report.refusalDiagnosis.sha256, createHash('sha256').update(body).digest('hex'));
  assert.equal(report.retries, 0);
  assert.equal(report.sourceCompleteness, false);
  noPrivate(report);
});

test('compatibility config accepts only the immutable historical preset and rejects caller-selected access or scope', async () => {
  assert.deepEqual(checkedEuropeSourceObserverConfig(compatibilityConfig()), compatibilityConfig());
  assert.ok(Object.isFrozen(checkedEuropeSourceObserverConfig(compatibilityConfig())));
  let requests = 0, getters = 0;
  const accessor = compatibilityConfig();
  Object.defineProperty(accessor, 'requestProfile', { enumerable: true, get() { getters++; throw Error(SECRET); } });
  const proxy = new Proxy(compatibilityConfig(), { getOwnPropertyDescriptor() { getters++; throw Error(SECRET); } });
  const cases = [
    { ...compatibilityConfig(), version: 1 }, { ...compatibilityConfig(), version: 3 },
    { ...compatibilityConfig(), purpose: 'access-schema-only' },
    { ...compatibilityConfig(), requestProfile: 'historical-first-shard-2027' },
    { ...compatibilityConfig(), requestProfile: null },
    { ...compatibilityConfig(), sourceId: 'autoscout_europe_open' },
    { ...compatibilityConfig(), marketSelection: { years: { min: 2015 } } },
    { ...compatibilityConfig(), yearFrom: 2015 }, { ...compatibilityConfig(), powerKw: [1, 85] },
    { ...compatibilityConfig(), damage: false },
    { ...compatibilityConfig(), url: `https://private.invalid/${SECRET}` },
    { ...compatibilityConfig(), headers: { authorization: SECRET } },
    { ...compatibilityConfig(), adapterSha256: '0'.repeat(64) },
    { ...config(), requestProfile: 'historical-first-shard-2026' }, accessor, proxy,
  ];
  const missing = compatibilityConfig(); delete missing.requestProfile; cases.push(missing);
  for (const value of cases) {
    const report = await runEuropeSourceObserver({ config: value, fetcher: async () => { requests++; throw Error(SECRET); } });
    assert.equal(report.errorCode, 'configuration'); assert.equal(report.passed, false);
    assert.equal(report.providerRequests, 0); noPrivate(report);
  }
  assert.equal(requests, 0); assert.equal(getters, 0);
});

test('compatibility preset reproduces the exact first2026 SRP URL and all historical headers without market authority', async () => {
  let requests = 0;
  const expectedClassic = 'https://suchen.mobile.de/fahrzeuge/search.html?dam=false&isSearchRequest=true&vc=Car&fr=2026%3A2026&pw=1%3A85&pageNumber=1';
  const expectedUrl = 'https://www.mobile.de/consumer/api/search/srp?url=' + encodeURIComponent(expectedClassic);
  // A later clock cannot silently advance this immutable historical request.
  const report = await runEuropeSourceObserver({ config: compatibilityConfig(), clock: () => Date.parse('2031-01-01T00:00:00Z'),
    fetcher: async (input, init) => {
      requests++; assert.equal(input, expectedUrl);
      assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'error');
      assert.equal(init.credentials, 'omit'); assert.equal(init.cache, 'no-store');
      assert.equal(Object.hasOwn(init, 'body'), false); assert.ok(init.signal instanceof AbortSignal);
      assert.deepEqual(init.headers, {
        accept: 'application/json,text/plain,*/*',
        'accept-language': 'de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7',
        'cache-control': 'no-cache', pragma: 'no-cache', referer: 'https://www.mobile.de/',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36',
        'x-mobile-client': 'de.mobile.consumer-webapp',
      });
      return response(payload(), { url: input });
    } });
  assert.equal(requests, 1); assert.equal(report.providerRequests, 1); assert.equal(report.passed, true);
  assert.equal(report.purpose, 'adapter-request-compatibility'); assert.equal(report.subsetDiagnostic, true);
  assert.equal(report.requestProfile, 'historical-first-shard-2026'); assert.equal(report.adapterSha256, historicalAdapterSha256);
  assert.equal(report.notMarketSelection, true); assert.equal(report.selectionPolicyApplied, false); assert.equal(report.sourceCompleteness, false);
  assert.deepEqual(report.requestScope, { method: 'GET', endpoint: 'mobile_consumer_srp', vehicleClass: 'Car', page: 1,
    yearFilterApplied: true, powerFilterApplied: true, engineFilterApplied: false, damageFilterApplied: true });
  assert.deepEqual(report.limits, { maxRequests: 1, maxResponseBytes: 2097152, totalTimeoutMs: 30000, maxReportBytes: 16384 });
  for (const key of ['retries', 'nextPageRequests', 'vipRequests', 'redirectsFollowed', 'storageReads',
    'storageWrites', 'hostRequests', 'publicationWrites', 'sourceMutations']) assert.equal(report[key], 0, key);
  assert.equal(report.configSha256, createHash('sha256').update(JSON.stringify(compatibilityConfig())).digest('hex'));
  assert.equal(report.sourceShape.reportedNumPages, 2); noPrivate(report);
});

test('compatibility refusal, redirect and transport failures never retry or fall back to another body reader', async () => {
  let bodyReads = 0;
  const cases = [
    [() => ({ status: 403, headers: new Headers(), body: { getReader() { bodyReads++; throw Error(SECRET); } } }), 'access_refused'],
    [() => ({ status: 429, headers: new Headers(), body: { getReader() { bodyReads++; throw Error(SECRET); } } }), 'access_refused'],
    [() => ({ status: 302, headers: new Headers({ location: `https://private.invalid/${SECRET}` }),
      body: { getReader() { bodyReads++; throw Error(SECRET); } } }), 'http_status'],
    [() => response(payload(), { redirected: true }), 'redirect_refused'],
    [() => { throw new TypeError(SECRET, { cause: Object.assign(new Error(SECRET), { code: 'ECONNRESET' }) }); }, 'transport'],
  ];
  for (const [reply, code] of cases) {
    let requests = 0;
    const report = await runEuropeSourceObserver({ config: compatibilityConfig(), fetcher: async (_input, init) => {
      requests++; assert.equal(init.redirect, 'error'); assert.equal(init.credentials, 'omit'); return reply();
    } });
    assert.equal(requests, 1); assert.equal(report.errorCode, code); assert.equal(report.passed, false);
    assert.equal(report.providerRequests, 1); assert.equal(report.retries, 0); assert.equal(report.redirectsFollowed, 0);
    assert.equal(report.http.bytesRead, 0); assert.equal(report.subsetDiagnostic, true);
    if ([403, 429].includes(report.http.status)) assert.equal(report.refusalDiagnosis.readStatus, 'reader_unavailable');
    assert.equal(report.requestProfile, 'historical-first-shard-2026'); assert.equal(report.adapterSha256, historicalAdapterSha256);
    assert.equal(report.sourceCompleteness, false); noPrivate(report);
  }
  assert.equal(bodyReads, 2);
});

test('compatibility preset keeps the streaming2MiB and total30second bounds', async t => {
  let requests = 0, reads = 0, cancels = 0;
  const oversized = await runEuropeSourceObserver({ config: compatibilityConfig(), fetcher: async () => {
    requests++; return { status: 200, headers: new Headers({ 'content-type': 'application/json' }), body: { getReader: () => ({
      async read() { reads++; return { done: false, value: new Uint8Array(reads === 1 ? 2097152 : 1) }; },
      async cancel() { cancels++; }, releaseLock() {},
    }) } };
  } });
  assert.equal(oversized.errorCode, 'body_limit'); assert.equal(oversized.http.retainedBytes, 2097152);
  assert.equal(reads, 2); assert.equal(cancels, 1); assert.equal(requests, 1); noPrivate(oversized);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let epoch = Date.parse('2026-12-05T00:00:00Z'), signal;
  const waiting = deferred(), entered = deferred();
  const operation = runEuropeSourceObserver({ config: compatibilityConfig(), clock: () => epoch,
    fetcher: async (_input, init) => { requests++; signal = init.signal; entered.resolve(); return waiting.promise; } });
  await entered.promise; epoch += 30000; t.mock.timers.tick(30000);
  const report = await operation, saved = JSON.stringify(report);
  assert.equal(report.errorCode, 'timeout'); assert.equal(report.elapsedMs, 30000); assert.equal(signal.aborted, true);
  assert.equal(report.subsetDiagnostic, true); assert.equal(report.providerRequests, 1); assert.equal(requests, 2);
  waiting.resolve(response(payload()));
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  assert.equal(JSON.stringify(report), saved); assert.equal(requests, 2); noPrivate(report);
});

test('v1 still sends the original minimal query and retains its original report shape and config digest', async () => {
  let input;
  const report = await runEuropeSourceObserver({ config: config(), fetcher: async value => { input = value; return response(payload()); } });
  assert.equal(input, 'https://www.mobile.de/consumer/api/search/srp?url=' +
    encodeURIComponent('https://suchen.mobile.de/fahrzeuge/search.html?isSearchRequest=true&vc=Car&pageNumber=1'));
  assert.equal(report.purpose, 'access-schema-only');
  for (const key of ['subsetDiagnostic', 'requestProfile', 'adapterSha256']) assert.equal(Object.hasOwn(report, key), false);
  assert.equal(report.configSha256, '41decb1c1ea730bad5ae4c80cb7a8883661ab6b4ad4c9158677fca3b3b45187d');
  assert.deepEqual(report.requestScope, { method: 'GET', endpoint: 'mobile_consumer_srp', vehicleClass: 'Car', page: 1,
    yearFilterApplied: false, powerFilterApplied: false, engineFilterApplied: false, damageFilterApplied: false });
  assert.equal(report.passed, true); assert.equal(report.providerRequests, 1); noPrivate(report);
});

test('v2 refusal diagnoses only finite response markers and never exports body, IP, cookies or header identifiers', async () => {
  const privateTail = ` ${SECRET} https://private.invalid/${SECRET} 203.0.113.7 private@example.invalid`;
  const cases = [
    { status: 403, body: `<title>Just a moment</title><script>window._cf_chl_opt={ray:'${SECRET}'}</script>${privateTail}`,
      server: 'cloudflare', classification: 'cloudflare_challenge', family: 'cloudflare' },
    { status: 403, body: `<h1>Access Denied</h1>Error code: 1020${privateTail}`,
      server: 'cloudflare', classification: 'cloudflare_access_denied', family: 'cloudflare' },
    { status: 403, body: `<h1>Access Denied</h1>Reference #18.example https://errors.edgesuite.net/${SECRET}${privateTail}`,
      server: 'AkamaiGHost', classification: 'akamai_access_denied', family: 'akamai' },
    { status: 401, body: `Permission denied${privateTail}`, server: 'nginx', classification: 'permission_denied', family: 'other' },
    { status: 429, body: JSON.stringify({ error: { message: SECRET, privateUrl: `https://private.invalid/${SECRET}` } }),
      server: null, classification: 'json_error', family: 'missing' },
    { status: 403, body: `Unclassified content${privateTail}`, server: `private-server-${SECRET}`,
      classification: 'unknown', family: 'other' },
    { status: 403, body: Uint8Array.from([255, 254, 65, 66]), server: 'cloudflare', classification: 'unknown', family: 'cloudflare' },
    { status: 403, body: '', server: null, classification: 'unknown', family: 'missing' },
  ];
  for (const row of cases) {
    let requests = 0;
    const bytes = Buffer.from(row.body);
    const headers = { 'content-type': row.classification === 'json_error' ? 'application/json' : 'text/html',
      'set-cookie': `cf_clearance=${SECRET}`, 'cf-ray': SECRET, 'x-request-id': SECRET };
    if (row.server !== null) headers.server = row.server;
    const report = await runEuropeSourceObserver({ config: compatibilityConfig(), fetcher: async (input, init) => {
      requests++; assert.equal(init.credentials, 'omit'); assert.equal(init.redirect, 'error');
      assert.equal(Object.hasOwn(init.headers, 'cookie'), false);
      return response(bytes, { status: row.status, headers, url: input });
    } });
    assert.equal(requests, 1); assert.equal(report.status, 'refused'); assert.equal(report.errorCode, 'access_refused');
    assert.equal(report.http.status, row.status); assert.equal(report.passed, false); assert.equal(report.sourceCompleteness, false);
    assert.equal(report.sourceShape, null); assert.equal(report.http.bytesRead, bytes.length); assert.equal(report.bodyComplete, true);
    assert.deepEqual(report.refusalDiagnosis, { version: 1, maxBodyBytes: 65536, bytesRead: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'), bodyComplete: true, readStatus: 'complete',
      classification: row.classification, serverFamily: row.family });
    assert.equal(report.http.sha256, report.refusalDiagnosis.sha256);
    for (const forbidden of ['203.0.113.7', 'cf_clearance', 'cf-ray', 'x-request-id', 'edgesuite.net', 'Reference #']) {
      assert.equal(JSON.stringify(report).includes(forbidden), false);
    }
    noPrivate(report);
  }
});

test('v2 BYOB refusal read stops at exactly64KiB, hashes only that prefix and cancels without a further read', async () => {
  const prefix = Buffer.from(`Access denied ${SECRET} `.padEnd(65536, 'x'));
  const full = Buffer.concat([prefix, Buffer.from(`Cloudflare /cdn-cgi/challenge-platform/ ${SECRET}`)]);
  const rawResponse = response(full, { status: 403, headers: { 'content-type': 'text/html' } });
  let requests = 0, reads = 0, delivered = 0, cancelled = 0, released = 0;
  const report = await runEuropeSourceObserver({ config: compatibilityConfig(), fetcher: async () => {
    requests++; return { status: 403, headers: rawResponse.headers, body: { getReader(options) {
      assert.deepEqual(options, { mode: 'byob' });
      const realReader = rawResponse.body.getReader(options);
      return { async read(view) {
        reads++; assert.ok(view.byteLength > 0 && view.byteLength <= 8192 && view.byteLength <= 65536 - delivered);
        const part = await realReader.read(view); delivered += part.value?.byteLength ?? 0; return part;
      }, async cancel() { cancelled++; return realReader.cancel(); }, releaseLock() { released++; realReader.releaseLock(); } };
    } } };
  } });
  assert.equal(requests, 1); assert.equal(reads, 8); assert.equal(delivered, 65536); assert.equal(cancelled, 1); assert.equal(released, 1);
  assert.equal(report.status, 'refused'); assert.equal(report.errorCode, 'access_refused'); assert.equal(report.http.bytesRead, 65536);
  assert.equal(report.http.retainedBytes, 65536); assert.equal(report.bodyComplete, false);
  assert.equal(report.refusalMarkers.inputBodyComplete, false);
  assert.equal(report.refusalDocument.inputBodyComplete, false);
  assert.deepEqual(report.refusalDiagnosis, { version: 1, maxBodyBytes: 65536, bytesRead: 65536,
    sha256: createHash('sha256').update(prefix).digest('hex'), bodyComplete: false, readStatus: 'prefix_limit',
    classification: 'permission_denied', serverFamily: 'missing' });
  assert.equal(report.http.sha256, report.refusalDiagnosis.sha256); noPrivate(report);
});

test('v2 unavailable BYOB or a body read error preserves the HTTP refusal and discloses no private exception data', async () => {
  const readError = new TypeError(`https://private.invalid/${SECRET}`, {
    cause: Object.assign(new Error(SECRET), { code: 'UND_ERR_SOCKET', cookie: SECRET }),
  });
  for (const unavailable of [true, false]) {
    let requests = 0, readerCalls = 0, reads = 0, cancelled = 0;
    const report = await runEuropeSourceObserver({ config: compatibilityConfig(), fetcher: async () => {
      requests++; return { status: 403, headers: new Headers({ server: 'cloudflare' }), body: { getReader(options) {
        readerCalls++; assert.deepEqual(options, { mode: 'byob' });
        if (unavailable) throw readError;
        return { async read() { reads++; throw readError; }, async cancel() { cancelled++; }, releaseLock() {} };
      } } };
    } });
    assert.equal(requests, 1); assert.equal(readerCalls, 1); assert.equal(reads, unavailable ? 0 : 1);
    assert.equal(cancelled, unavailable ? 0 : 1); assert.equal(report.http.status, 403);
    assert.equal(report.status, 'refused'); assert.equal(report.errorCode, 'access_refused');
    assert.equal(report.refusalDiagnosis.readStatus, unavailable ? 'reader_unavailable' : 'read_failed');
    assert.equal(report.refusalDiagnosis.classification, 'unknown'); assert.equal(report.refusalDiagnosis.sha256, null);
    assert.equal(report.http.bytesRead, 0); assert.equal(report.sourceCompleteness, false); assert.equal(report.retries, 0);
    assert.deepEqual(report.transport, unavailable ? null : { errorName: 'TypeError', code: 'UND_ERR_SOCKET' });
    noPrivate(report);
  }
});

test('v2 stalled refusal body retains403 and its bounded prefix at30seconds; late bytes cannot alter the report', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let epoch = Date.parse('2026-12-05T00:00:00Z'), requests = 0, reads = 0, cancelled = 0, signal;
  const waiting = deferred(), entered = deferred(), prefix = Buffer.from(`Access denied ${SECRET}`);
  const operation = runEuropeSourceObserver({ config: compatibilityConfig(), clock: () => epoch, fetcher: async (_input, init) => {
    requests++; signal = init.signal;
    return { status: 403, headers: new Headers(), body: { getReader(options) {
      assert.deepEqual(options, { mode: 'byob' });
      return { async read(view) {
        reads++; if (reads === 1) { view.set(prefix); return { done: false, value: view.subarray(0, prefix.length) }; }
        entered.resolve(); return waiting.promise;
      }, async cancel() { cancelled++; }, releaseLock() {} };
    } } };
  } });
  await entered.promise; epoch += 30000; t.mock.timers.tick(30000);
  const report = await operation, saved = JSON.stringify(report);
  assert.equal(signal.aborted, true); assert.equal(cancelled, 1); assert.equal(requests, 1); assert.equal(reads, 2);
  assert.equal(report.status, 'refused'); assert.equal(report.errorCode, 'access_refused'); assert.equal(report.http.status, 403);
  assert.equal(report.elapsedMs, 30000); assert.equal(report.http.bytesRead, prefix.length);
  assert.deepEqual(report.refusalDiagnosis, { version: 1, maxBodyBytes: 65536, bytesRead: prefix.length,
    sha256: createHash('sha256').update(prefix).digest('hex'), bodyComplete: false, readStatus: 'timeout',
    classification: 'permission_denied', serverFamily: 'missing' });
  waiting.resolve({ done: false, value: Buffer.from(`Cloudflare ${SECRET}`) });
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  assert.equal(JSON.stringify(report), saved); assert.equal(requests, 1); assert.equal(reads, 2); noPrivate(report);
});

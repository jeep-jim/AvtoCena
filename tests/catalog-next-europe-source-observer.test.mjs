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

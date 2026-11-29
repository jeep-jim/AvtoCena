import './helpers/server-only-hook.mjs';
import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import * as data from '../apps/web/lib/data';
import {assertCollectionEnabled, currentCollectionControls, clearCollectionControlsCache, CollectionDisabledError} from '../apps/web/lib/catalog/collection-controls';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema';
import {ajesPassword} from '../apps/web/lib/catalog/ajes-settings';
import {reserveAjesRequest} from '../apps/web/lib/catalog/ajes-quota';
import {createAjesClient} from '../apps/web/lib/catalog/ajes-client';

const scoped = data.withObjectStorageReadRetryBudget;
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const epoch = Date.parse('2026-11-29T03:00:00.000Z');

function fixture(t: TestContext, budget = 10_000) {
  const names = ['JSON_STORAGE_DRIVER', 'YC_OBJECT_STORAGE_ENDPOINT', 'YC_OBJECT_STORAGE_REGION',
    'YC_OBJECT_STORAGE_BUCKET', 'YC_OBJECT_STORAGE_ACCESS_KEY_ID', 'YC_OBJECT_STORAGE_SECRET_ACCESS_KEY',
    'YC_OBJECT_STORAGE_REQUEST_TIMEOUT_MS', 'YC_OBJECT_STORAGE_MAX_ATTEMPTS', 'AVTOCENA_INTERACTIVE_READ_BUDGET_MS',
    'AJES_API_PASSWORD', 'AUTH_SECRET', 'NEXTAUTH_SECRET'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, {JSON_STORAGE_DRIVER: 'object', YC_OBJECT_STORAGE_ENDPOINT: 'https://storage.example.invalid',
    YC_OBJECT_STORAGE_REGION: 'test', YC_OBJECT_STORAGE_BUCKET: 'test', YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'test-key',
    YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: 'test-secret', YC_OBJECT_STORAGE_REQUEST_TIMEOUT_MS: '10000',
    YC_OBJECT_STORAGE_MAX_ATTEMPTS: '3', AVTOCENA_INTERACTIVE_READ_BUDGET_MS: String(budget),
    AJES_API_PASSWORD: 'fixture-env-password', AUTH_SECRET: 'fixture-encryption-secret'});
  data.resetJsonStorageForTests();
  clearCollectionControlsCache();
  t.mock.timers.enable({apis: ['Date', 'setTimeout'], now: epoch});
  const mockedSetTimeout = globalThis.setTimeout, mockedClearTimeout = globalThis.clearTimeout;
  const timers = new Map<ReturnType<typeof setTimeout>, number>();
  globalThis.setTimeout = ((fn: (...args: any[]) => void, delay = 0, ...args: any[]) => {
    const handle = mockedSetTimeout(() => { timers.delete(handle); fn(...args); }, delay);
    timers.set(handle, Date.now() + Math.max(1, Number(delay) || 1));
    return handle;
  }) as typeof setTimeout;
  globalThis.clearTimeout = ((handle: ReturnType<typeof setTimeout>) => {
    timers.delete(handle); return mockedClearTimeout(handle);
  }) as typeof clearTimeout;
  const requests: Array<{method: string; key: string; at: number; headers: Headers; signal: AbortSignal; body: unknown}> = [];
  let respond = async (_request: typeof requests[number], _number: number): Promise<Response> => {
    throw Error('unexpected_fixture_fetch');
  };
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://storage.example.invalid', 'only the local storage adapter is allowed');
    const request = {method: init?.method || 'GET', key: decodeURIComponent(url.pathname.replace(/^\/test\//, '')),
      at: Date.now(), headers: new Headers(init?.headers), signal: init!.signal!, body: init?.body};
    requests.push(request);
    return respond(request, requests.length);
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = mockedSetTimeout;
    globalThis.clearTimeout = mockedClearTimeout;
    t.mock.timers.reset();
    data.resetJsonStorageForTests();
    clearCollectionControlsCache();
    for (const name of names) if (previous[name] === undefined) delete process.env[name]; else process.env[name] = previous[name];
  });
  async function settle<T>(promise: Promise<T>): Promise<T> {
    let done = false, result: T | undefined, failure: unknown;
    promise.then(value => { result = value; done = true; }, error => { failure = error; done = true; });
    for (let turn = 0; turn < 100 && !done; turn++) {
      await flush();
      if (done) break;
      if (!timers.size) { await new Promise<void>(resolve => setImmediate(resolve)); continue; }
      const next = Math.min(...timers.values());
      t.mock.timers.tick(Math.max(0, next - Date.now()));
    }
    assert.equal(done, true, 'the bounded fixture must settle');
    if (failure !== undefined) throw failure;
    return result as T;
  }
  return {storage: new data.ObjectJsonStorage(), requests, settle,
    respond: (fn: typeof respond) => { respond = fn; },
    advance: async (ms: number) => { t.mock.timers.tick(ms); await flush(); }};
}

function stalledHeaders(signal: AbortSignal): Promise<Response> {
  return new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('fixture header timeout', 'AbortError')), {once: true});
  });
}

test('AJ scoped read recovers stalled first headers within one budget using a fresh signed GET', async t => {
  const f = fixture(t);
  f.respond(async (request, number) => number === 1 ? stalledHeaders(request.signal)
    : new Response('{"revision":2}', {headers: {etag: '"new"'}}));
  const value = await f.settle(scoped(() => f.storage.readJsonWithMeta('controls.json', null)));
  assert.deepEqual(value, {found: true, value: {revision: 2}, etag: '"new"'});
  assert.equal(f.requests.length, 2);
  assert.equal(Date.now() - epoch, 5125, '4875 ms first attempt + 250 ms backoff; the second returns immediately');
  assert.equal(f.requests[0].signal.aborted, true);
  assert.notEqual(f.requests[0].signal, f.requests[1].signal);
  assert.notEqual(f.requests[0].headers.get('x-amz-date'), f.requests[1].headers.get('x-amz-date'));
  assert.notEqual(f.requests[0].headers.get('authorization'), f.requests[1].headers.get('authorization'));
});

test('two scoped timeouts exhaust one total budget, including backoff, even with a tiny configured budget', async t => {
  const f = fixture(t);
  for (const budget of [10_000, 30, 3, 2, 1]) {
    process.env.AVTOCENA_INTERACTIVE_READ_BUDGET_MS = String(budget);
    f.requests.length = 0;
    f.respond(async request => stalledHeaders(request.signal));
    const start = Date.now();
    await assert.rejects(f.settle(scoped(() => f.storage.readJson('controls.json', null))), /object_storage_GET_unreachable/);
    assert.equal(Date.now() - start, budget);
    assert.equal(f.requests.length, budget === 1 ? 1 : 2);
    assert(f.requests.every(request => request.signal.aborted));
  }
});

test('unscoped GET, scoped HEAD and reads without a total budget retain their previous attempt policy', async t => {
  const f = fixture(t);
  for (const read of [() => f.storage.readJson('large-cache.json', null),
    () => scoped(() => f.storage.readObjectMetadata('metadata.json'))]) {
    f.requests.length = 0;
    f.respond(async request => stalledHeaders(request.signal));
    const start = Date.now();
    await assert.rejects(f.settle(read()), /object_storage_(?:GET|HEAD)_unreachable/);
    assert.equal(f.requests.length, 1, 'the unscoped/HEAD first attempt still receives the full budget');
    assert.equal(Date.now() - start, 10_001, 'the existing zero-delay backoff remains unchanged outside the opt-in');
  }
  process.env.AVTOCENA_INTERACTIVE_READ_BUDGET_MS = '0';
  f.requests.length = 0;
  f.respond(async (request, number) => number === 1 ? stalledHeaders(request.signal) : new Response('{"v":1}'));
  const start = Date.now();
  assert.deepEqual(await f.settle(scoped(() => f.storage.readJson('unbounded.json', null))), {v: 1});
  assert.equal(f.requests.length, 2);
  assert.equal(Date.now() - start, 10_250, 'no bounded env means the original per-request timeout and backoff');
});

test('concurrent unscoped reads do not inherit the scope and nested scopes restore after a thrown callback', async t => {
  const f = fixture(t), byKey = new Map<string, number>();
  f.respond(async request => {
    const count = (byKey.get(request.key) || 0) + 1; byKey.set(request.key, count);
    return count === 1 ? stalledHeaders(request.signal) : new Response('{"fresh":true}');
  });
  const scopedRead = scoped(async () => { await Promise.resolve(); return scoped(() => f.storage.readJson('scoped.json', null)); });
  const unscopedRead = f.storage.readJson('unrelated.json', null);
  const results = await f.settle(Promise.allSettled([scopedRead, unscopedRead]));
  assert.equal(results[0].status, 'fulfilled'); assert.equal(results[1].status, 'rejected');
  assert.equal(byKey.get('scoped.json'), 2); assert.equal(byKey.get('unrelated.json'), 1);
  const original = Error('fixture callback failure');
  assert.throws(() => scoped(() => { throw original; }), error => error === original);
  const after = Date.now();
  await assert.rejects(f.settle(f.storage.readJson('after.json', null)), /object_storage_GET_unreachable/);
  assert.equal(byKey.get('after.json'), 1); assert.equal(Date.now() - after, 10_001);
});

test('conditional revalidation, deletion and the fresh ETag remain authoritative after a transport retry', async t => {
  const f = fixture(t), previous = {found: true, etag: '"previous"', value: {revision: 1}};
  for (const status of [304, 404, 200]) {
    f.requests.length = 0;
    f.respond(async (request, number) => {
      assert.equal(request.headers.get('if-none-match'), '"previous"');
      assert.match(request.headers.get('authorization')!, /SignedHeaders=[^,]*if-none-match/);
      return number === 1 ? stalledHeaders(request.signal) : status === 200
        ? new Response('{"revision":2}', {headers: {etag: '"next"'}}) : new Response(null, {status});
    });
    const result = await f.settle(scoped(() => f.storage.readJsonWithMeta<any>('conditional.json', null, previous)));
    if (status === 304) assert.equal(result, previous);
    else if (status === 404) assert.deepEqual(result, {found: false, value: null});
    else assert.deepEqual(result, {found: true, etag: '"next"', value: {revision: 2}});
    assert.equal(f.requests.length, 2);
  }
});

test('refusals, conflicts, invalid JSON and bounded body limits do not become retryable successes', async t => {
  const f = fixture(t);
  for (const status of [401, 403, 409, 412]) {
    f.requests.length = 0;
    f.respond(async () => new Response('', {status}));
    await assert.rejects(f.settle(scoped(() => f.storage.readJson('denied.json', null))), new RegExp(`object_storage_(?:GET|read)_${status}`));
    assert.equal(f.requests.length, 1);
  }
  f.requests.length = 0; f.respond(async () => new Response('{bad-json'));
  await assert.rejects(f.settle(scoped(() => f.storage.readJson('invalid.json', null))), SyntaxError);
  assert.equal(f.requests.length, 1);
  f.requests.length = 0; f.respond(async () => new Response(new Uint8Array(9)));
  await assert.rejects(f.settle(scoped(() => f.storage.getBinaryBounded('too-large.bin', 8))), /object_storage_response_limit/);
  assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].signal.aborted, true);
});

test('scoped execution does not partition or weaken existing conditional PUT handling', async t => {
  const f = fixture(t);
  f.respond(async (request, number) => {
    assert.equal(request.method, 'PUT');
    assert.equal(request.headers.get('if-match'), '"current"');
    return number === 1 ? stalledHeaders(request.signal) : new Response(null, {status: 204});
  });
  await f.settle(scoped(() => f.storage.writeJson('usage.json', {count: 8}, {ifMatch: '"current"'})));
  assert.equal(f.requests.length, 2); assert.equal(Date.now() - epoch, 40_250, 'the existing JSON upload allowance is unchanged');
  for (const status of [409, 412]) {
    f.requests.length = 0; f.respond(async () => new Response(null, {status}));
    await assert.rejects(f.settle(scoped(() => f.storage.writeJson('usage.json', {count: 8}, {ifMatch: '"current"'}))), data.StorageConflictError);
    assert.equal(f.requests.length, 1);
  }
});

// Evaluate the production dependency object, preserving its real wrappers.
// Only unrelated adapters are replaced; controls, credentials, quota and storage
// below execute their actual code against the same bounded local fetch fixture.
function runtimeDependencies() {
  const source = readFileSync(new URL('../apps/web/lib/catalog/ajes-runtime.ts', import.meta.url), 'utf8');
  const start = source.indexOf('export const ajesClient=createAjesClient(');
  assert(start >= 0);
  const code = stripTypeScriptTypes(source.slice(start).replace('export const ', 'const '), {mode: 'transform'});
  const unused = () => { throw Error('unexpected_fixture_dependency'); };
  const bindings = {createAjesClient: (dependencies: unknown) => dependencies,
    readCalculationIndex: () => null, saveAjesRequestFailure: unused,
    ajesPassword, ajesEndpoint: () => 'https://supplier.example.invalid/api/', readListedDetail: unused,
    findSavedAjesSearch: unused, readSavedListIndex: unused, getJsonStorage: data.getJsonStorage,
    readAjesQueryCache: (storage: data.JsonStorage) => storage.readJson('large-cache.json', null),
    readPreviousJapanPolicyRows: unused, readPreviousTruckPolicyRows: unused,
    heavyVehicleSqlExclusion: unused, readExpandedJapanRows: unused, saveAjesQueryCache: unused,
    assertCollectionEnabled, reserveAjesRequest, withObjectStorageReadRetryBudget: scoped};
  return new Function(...Object.keys(bindings), code + '\nreturn ajesClient;')(...Object.values(bindings));
}

function encryptedPassword(password: string) {
  const key = crypto.createHash('sha256').update('ajes:' + process.env.AUTH_SECRET).digest();
  const iv = Buffer.alloc(12, 7), cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(password, 'utf8'), cipher.final()]);
  return {encryptedPassword: [iv, cipher.getAuthTag(), body].map(value => value.toString('base64')).join('.')};
}

test('runtime dependency opt-in reads the new credential and disabled owner control, leaving query-cache reads unchanged', async t => {
  const f = fixture(t), deps = runtimeDependencies();
  f.respond(async (request, number) => number === 1 ? stalledHeaders(request.signal)
    : new Response(JSON.stringify(encryptedPassword('fixture-current-password')))) ;
  assert.equal(await f.settle(deps.password()), 'fixture-current-password');
  assert.equal(f.requests.length, 2);
  f.requests.length = 0;
  f.respond(async (request, number) => number === 1 ? stalledHeaders(request.signal)
    : new Response(JSON.stringify(defaultCollectionControls())));
  await assert.rejects(f.settle(deps.assertEnabled()), CollectionDisabledError);
  assert.equal(f.requests.length, 2);
  f.requests.length = 0; f.respond(async request => stalledHeaders(request.signal));
  await assert.rejects(f.settle(deps.readQuery('fixture sql')), /object_storage_GET_unreachable/);
  assert.equal(f.requests.length, 1, 'runtime did not opt query-cache reads into the smaller attempt window');
});

test('unreadable credentials never fall back to the env password or call the supplier, and invalid controls/config remain errors', async t => {
  const f = fixture(t), deps = runtimeDependencies(); let supplierCalls = 0;
  const controls = defaultCollectionControls(); controls.sources.ajes_japan_feed.enabled = true;
  f.respond(async request => request.key.includes('collection-controls')
    ? new Response(JSON.stringify(controls)) : stalledHeaders(request.signal));
  const client = createAjesClient({...deps, fetcher: async () => { supplierCalls++; throw Error('unexpected_supplier_call'); }});
  await assert.rejects(f.settle(client.read({table: 'stats', page: 1, pageSize: 24}, '203.0.113.10')), /object_storage_GET_unreachable/);
  assert.equal(supplierCalls, 0);
  assert.equal(f.requests.filter(request => request.key === 'integrations/ajes/config.json').length, 2);
  f.requests.length = 0; f.respond(async () => new Response('{"encryptedPassword":"invalid"}'));
  await assert.rejects(f.settle(deps.password()), /ajes_configuration_unavailable/);
  assert.equal(f.requests.length, 1);
  clearCollectionControlsCache(); f.requests.length = 0; f.respond(async () => new Response('{"version":1}'));
  await assert.rejects(f.settle(deps.assertEnabled()), /invalid_collection_controls/);
  assert.equal(f.requests.length, 1);
});

test('quota recovery uses only the second complete observation for one conditional increment', async t => {
  const f = fixture(t), deps = runtimeDependencies(), hour = String(Math.floor(epoch / 3_600_000));
  let cancelled = 0, puts = 0;
  f.respond(async (request, number) => {
    if (request.method === 'PUT') {
      puts++; assert.equal(request.headers.get('if-match'), '"fresh-usage"');
      assert.deepEqual(JSON.parse(String(request.body)), {buckets: {[hour]: 8}});
      return new Response(null, {status: 204});
    }
    if (number > 1) return new Response(JSON.stringify({buckets: {[hour]: 7}}), {headers: {etag: '"fresh-usage"'}});
    return new Response(new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode('{"buckets":{"old":99')); },
      cancel() { cancelled++; },
    }), {headers: {etag: '"partial-usage"'}});
  });
  await f.settle(deps.reserve('stats'));
  assert.equal(cancelled, 1); assert.equal(puts, 1);
  assert.deepEqual(f.requests.map(request => request.method), ['GET', 'GET', 'PUT']);
});

test('a controls waiter cannot retrofit its scope onto an existing read and shared success does not extend the five-second cache', async t => {
  const f = fixture(t), deps = runtimeDependencies();
  f.respond(async request => stalledHeaders(request.signal));
  const original = currentCollectionControls();
  const waiter = deps.assertEnabled();
  const failed = await f.settle(Promise.allSettled([original, waiter]));
  assert.equal(f.requests.length, 1, 'the unscoped creator owns the single shared read');
  assert.equal(failed[0].status, 'rejected'); assert.equal(failed[1].status, 'rejected');
  assert.equal((failed[0] as PromiseRejectedResult).reason, (failed[1] as PromiseRejectedResult).reason);
  f.requests.length = 0;
  const controls = defaultCollectionControls(); controls.sources.ajes_japan_feed.enabled = true;
  f.respond(async (request, number) => number === 1 ? stalledHeaders(request.signal) : new Response(JSON.stringify(controls)));
  const scopedCreator = deps.assertEnabled();
  const plainWaiter = currentCollectionControls();
  await f.settle(Promise.all([scopedCreator, plainWaiter]));
  assert.equal(f.requests.length, 2, 'the scoped creator owns two attempts; the unscoped waiter adds none');
  await f.advance(4000); await currentCollectionControls();
  assert.equal(f.requests.length, 2);
  await f.advance(1000);
  f.respond(async () => new Response(JSON.stringify(defaultCollectionControls())));
  await assert.rejects(f.settle(deps.assertEnabled()), CollectionDisabledError);
  assert.equal(f.requests.length, 3, 'reading the cached result did not renew its expiry');
});

test('late headers and completed bodies are not accepted after their scoped attempt deadline', async t => {
  const f = fixture(t);
  for (const phase of ['headers', 'body']) {
    f.requests.length = 0;
    f.respond(async (_request, number) => {
      if (number > 1) return new Response('{"fresh":true}', {headers: {etag: '"fresh"'}});
      if (phase === 'headers') {
        t.mock.timers.setTime(Date.now() + 6000);
        return new Response('{"late":true}', {headers: {etag: '"late"'}});
      }
      return new Response(new ReadableStream({pull(controller) {
        // Simulate blocked event-loop work: Date advances before timer callbacks
        // get a turn, so only the absolute post-transfer check can reject it.
        t.mock.timers.setTime(Date.now() + 6000);
        controller.enqueue(new TextEncoder().encode('{"late":true}')); controller.close();
      }}, {highWaterMark: 0}), {headers: {etag: '"late"'}});
    });
    const start = Date.now();
    assert.deepEqual(await f.settle(scoped(() => f.storage.readJsonWithMeta('late.json', null))),
      {found: true, value: {fresh: true}, etag: '"fresh"'});
    assert.equal(f.requests.length, 2); assert.equal(Date.now() - start, 6250);
    assert.equal(f.requests[0].signal.aborted, true);
  }
});

test('signing work cannot start a scoped fetch after the total deadline', async t => {
  const f = fixture(t), original = crypto.createHmac;
  let advanced = false;
  (crypto as any).createHmac = (...args: any[]) => {
    if (!advanced) { advanced = true; t.mock.timers.setTime(Date.now() + 10_000); }
    return (original as any)(...args);
  };
  try {
    await assert.rejects(f.settle(scoped(() => f.storage.readJson('late-signature.json', null))), /object_storage_read_deadline/);
    assert.equal(f.requests.length, 0); assert.equal(Date.now() - epoch, 10_000);
  } finally { crypto.createHmac = original; }
});

test('headers and partial body share the first attempt deadline and only the fresh body and ETag survive', async t => {
  const f = fixture(t); let cancelled = 0;
  f.respond(async (_request, number) => {
    if (number > 1) return new Response('{"revision":3}', {headers: {etag: '"fresh"'}});
    await new Promise(resolve => setTimeout(resolve, 2000));
    return new Response(new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode('{"revision":1')); },
      cancel() { cancelled++; },
    }), {headers: {etag: '"partial"'}});
  });
  const value = await f.settle(scoped(() => f.storage.readJsonWithMeta('controls.json', null)));
  assert.deepEqual(value, {found: true, value: {revision: 3}, etag: '"fresh"'});
  assert.equal(cancelled, 1);
  assert.equal(f.requests.length, 2);
  assert.equal(Date.now() - epoch, 5125, 'headers do not grant the body a second full attempt allowance');
});

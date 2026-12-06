import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import http from 'node:http';
import {setTimeout as wait, setImmediate as nextTurn} from 'node:timers/promises';
import {createPrivateChinaImageStorage, putChinaImageHttps,
  checkedChinaImageStorageFailure} from '../scripts/catalog-next/image-storage.mjs';
import {signRawGcS3Request, signImmutableS3FilePut} from '../scripts/lib/catalog-raw-gc-s3.mjs';

const hash = raw => createHash('sha256').update(raw).digest('hex');
const md5 = raw => createHash('md5').update(raw).digest('hex');
const environment = {YC_OBJECT_STORAGE_ENDPOINT: 'https://s3.regru.cloud', YC_OBJECT_STORAGE_REGION: 'us-east-1',
  YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751', YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'test-key', YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: 'private-master-secret'};
const runtimeSha = 'a'.repeat(40), nonce = 'b'.repeat(32), now = () => Date.parse('2026-11-29T18:00:00Z');
const acl = (owner = 'owner') => `<AccessControlPolicy><Owner><ID>${owner}</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>${owner}</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>`;

async function fixture(t, options = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'china-reg-image-'));
  t.after(() => fs.rm(directory, {recursive: true, force: true}));
  const filename = path.join(directory, 'private-image.tar.gz'), bytes = Buffer.alloc(2 * 1024 * 1024 + 17, 42);
  await fs.writeFile(filename, bytes, {mode: 0o600});
  const descriptor = {name: 'image.tar', bytes: 5000000, sha256: 'c'.repeat(64),
    compressedBytes: bytes.length, compressedSha256: hash(bytes)};
  const physical = '/avtocena-staging-8120751/migration-staging/full-20261011/catalog/market-rebuild/v1/china/code-images/'
    + runtimeSha + '/' + nonce + '/' + descriptor.compressedSha256 + '/image.tar.gz';
  const state = {calls: [], progress: [], object: null, objectOwner: 'owner', authority: 0,
    bucketOwner: 'owner', policy: null, ...options.state};
  const headers = () => ({...state.object.metadata, etag: state.object.etag,
    'content-length': String(state.object.bytes.length), ...state.extraHeaders});
  const fetcher = async (url, request) => {
    const parsed = new URL(url); state.calls.push({url, request});
    assert.equal(parsed.origin, 'https://s3.regru.cloud'); assert.equal(request.redirect, 'error');
    assert.equal(request.cache, 'no-store'); assert(request.signal instanceof AbortSignal);
    assert([physical, '/avtocena-staging-8120751'].includes(parsed.pathname));
    if (parsed.searchParams.has('policy')) return state.policy === null
      ? new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>', {status: 404})
      : new Response(JSON.stringify(state.policy));
    if (parsed.searchParams.has('acl')) {
      if (parsed.pathname === physical && !state.object) return new Response('', {status: 404});
      return new Response(acl(parsed.pathname === physical ? state.objectOwner : state.bucketOwner));
    }
    if (request.method === 'PUT') {
      assert.equal(parsed.pathname, physical); assert.equal(request.duplex, 'half');
      assert.equal(request.headers['if-none-match'], '*'); assert.equal(request.headers['x-amz-acl'], 'private');
      assert.equal(Buffer.isBuffer(request.body), false);
      if (state.conflict) return new Response('', {status: 412});
      const chunks = []; for await (const chunk of request.body) {
        chunks.push(Buffer.from(chunk));
        if (state.onUploadChunk) await state.onUploadChunk({chunkNumber: chunks.length, request});
        if (request.signal.aborted) throw request.signal.reason;
      }
      const raw = Buffer.concat(chunks); assert.deepEqual(raw, bytes);
      assert.equal(request.headers['x-amz-content-sha256'], hash(raw));
      state.object = {bytes: raw, etag: '"' + md5(raw) + '"', metadata: Object.fromEntries(
        Object.entries(request.headers).filter(([name]) => name.startsWith('x-amz-meta-')))};
      if (state.afterPut) await state.afterPut();
      if (state.losePutAcknowledgement) throw Error('private network error with credential-like text');
      return new Response('', {headers: {etag: state.object.etag}});
    }
    if (request.method === 'HEAD') return new Response(null, {status: state.object ? 200 : 404,
      ...(state.object ? {headers: headers()} : {})});
    if (request.method === 'POST') {
      assert.equal(parsed.pathname, '/avtocena-staging-8120751'); assert.equal(parsed.search, '?delete=');
      const exactKey = physical.slice('/avtocena-staging-8120751/'.length);
      assert.equal(request.body, '<?xml version="1.0" encoding="UTF-8"?><Delete><Quiet>false</Quiet><Object><Key>'
        + exactKey + '</Key></Object></Delete>');
      assert.equal(request.headers['content-md5'], createHash('md5').update(request.body).digest('base64'));
      if (!state.keepAfterDelete) state.object = null;
      return new Response('<DeleteResult><Deleted><Key>' + exactKey + '</Key></Deleted></DeleteResult>');
    }
    assert.equal(request.method, 'GET'); assert.equal(parsed.pathname, physical);
    assert.equal(request.headers['if-match'], state.object.etag);
    assert.equal(request.headers['accept-encoding'], 'identity');
    const raw = Buffer.from(state.object.bytes); if (state.corruptReadback) raw[0] ^= 1;
    if (state.readbackRedirect) return {redirected: true, url: 'https://untrusted.invalid/', status: 200, headers: new Headers(headers())};
    return new Response(raw, {headers: headers()});
  };
  const storage = createPrivateChinaImageStorage({runtimeSha, nonce, descriptor, environment, fetcher, now,
    assertAuthority: async () => { state.authority++; if (state.denyAuthority === state.authority) throw Error('lease_lost'); },
    onProgress: row => state.progress.push(row), ...options.factory});
  return {storage, state, filename, descriptor, bytes, physical};
}

test('streamed PUT signature exactly matches the buffered SigV4 digest without changing existing signers', () => {
  const body = Buffer.from('sealed image bytes'), options = {method: 'PUT', host: 's3.regru.cloud', path: '/bucket/owned',
    headers: {'if-none-match': '*', 'x-amz-acl': 'private'}, region: 'us-east-1', accessKeyId: 'test-key',
    secretAccessKey: 'test-secret', at: now()};
  assert.deepEqual(signImmutableS3FilePut({...options, payloadSha256: hash(body)}), signRawGcS3Request({...options, body}));
  assert.equal(signRawGcS3Request({...options, body, payloadSha256: '0'.repeat(64)}).headers['x-amz-content-sha256'], hash(body));
  assert.throws(() => signImmutableS3FilePut({...options, body, payloadSha256: hash(body)}), /immutable_s3_file_put/);
  assert.throws(() => signImmutableS3FilePut({...options, method: 'GET', payloadSha256: hash(body)}), /immutable_s3_file_put/);
});

test('whole immutable image is streamed, owner-checked, fully read back and removed only by its exact scoped cleanup', async t => {
  const {storage, state, filename, descriptor} = await fixture(t);
  await assert.rejects(storage.downloadSource(), /download_order/);
  assert.deepEqual(await storage.stage(filename), {verified: true, bytes: descriptor.compressedBytes, sha256: descriptor.compressedSha256});
  const source = await storage.downloadSource();
  assert.deepEqual(Object.keys(source).sort(), ['amzDate', 'credential', 'etag', 'signature']);
  assert.equal(source.amzDate, '20261129T180000Z'); assert.equal(source.credential, 'test-key/20261129/us-east-1/s3/aws4_request');
  assert.match(source.signature, /^[a-f0-9]{64}$/); assert.match(source.etag, /^"[a-f0-9]{32}"$/);
  assert(!JSON.stringify(source).includes(environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY));
  assert.deepEqual(await storage.cleanup(), {completed: true, removed: 1});
  assert.deepEqual(await storage.cleanup(), {completed: true, removed: 0});
  await assert.rejects(storage.downloadSource(), /download_order/);
  assert.equal(state.calls.filter(row => row.request.method === 'PUT').length, 1);
  assert.equal(state.calls.filter(row => row.request.method === 'POST').length, 1);
  assert.equal(state.object, null); assert(state.authority >= 7);
  for (const row of state.progress) {
    assert.deepEqual(Object.keys(row).sort(), ['bytes', 'elapsedMs', 'expectedBytes', 'phase']);
    assert(Number.isSafeInteger(row.bytes) && row.bytes >= 0 && row.bytes <= descriptor.compressedBytes);
  }
  assert(!JSON.stringify(state.progress).includes('test-key')); assert(!JSON.stringify(state.progress).includes('private-'));
  assert.deepEqual(state.progress.filter(row => row.phase !== 'image_reg_staging').map(row => row.phase),
    ['image_reg_readback', 'image_reg_ready', 'image_reg_cleanup']);
});

test('changed local file, symlink and lost lease prevent image staging mutation', async t => {
  for (const mode of ['hash', 'symlink', 'lease']) {
    const {storage, state, filename} = await fixture(t, {state: mode === 'lease' ? {denyAuthority: 2} : {}});
    let input = filename;
    if (mode === 'hash') await fs.writeFile(filename, Buffer.alloc(2 * 1024 * 1024 + 17, 43));
    if (mode === 'symlink') { input = filename + '.link'; await fs.symlink(filename, input); }
    await assert.rejects(storage.stage(input));
    assert.equal(state.calls.filter(row => row.request.method === 'PUT').length, 0);
    assert.deepEqual(await storage.cleanup(), {completed: true, removed: 0});
  }
});

test('corrupt readback never produces a GET capability but exact owned cleanup remains available', async t => {
  const {storage, state, filename} = await fixture(t, {state: {corruptReadback: true}});
  await assert.rejects(storage.stage(filename), /readback_hash/);
  await assert.rejects(storage.downloadSource(), /download_order/);
  assert.deepEqual(await storage.cleanup(), {completed: true, removed: 1});
  assert.equal(state.object, null);
});

test('a create collision never grants ownership or deletes the preexisting object', async t => {
  const {storage, state, filename} = await fixture(t, {state: {conflict: true}});
  await assert.rejects(storage.stage(filename), /create_failed/);
  assert.deepEqual(await storage.cleanup(), {completed: true, removed: 0});
  assert.equal(state.calls.filter(row => row.request.method === 'POST').length, 0);
});

test('a lost create acknowledgement is reconciled for exact cleanup only after full private readback', async t => {
  const {storage, state, filename} = await fixture(t, {state: {losePutAcknowledgement: true}});
  await assert.rejects(storage.stage(filename), error => error.message === 'china_image_storage_transport');
  assert(state.object);
  await assert.rejects(storage.downloadSource(), /download_order/);
  assert.deepEqual(await storage.cleanup(), {completed: true, removed: 1});
  assert.equal(state.object, null);
  assert.equal(state.calls.filter(row => row.request.method === 'GET' && !new URL(row.url).search).length, 1);
});

test('a progressing upload may exceed five minutes overall because the limit measures idle time', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  let elapsed = 0;
  const {storage, state, filename, descriptor} = await fixture(t, {factory: {now: () => now() + elapsed},
    state: {onUploadChunk: ({request}) => {
      elapsed += 240000; t.mock.timers.tick(240000); assert.equal(request.signal.aborted, false);
    }}});
  const result = await storage.stage(filename);
  assert.equal(result.verified, true); assert.equal(result.bytes, descriptor.compressedBytes);
  assert.equal(elapsed, 720000); assert.equal(state.calls.filter(row => row.request.method === 'PUT').length, 1);
  assert(state.progress.some(row => row.phase === 'image_reg_staging' && row.elapsedMs > 300000));
  assert.equal((await storage.downloadSource()).etag, state.object.etag);
  assert.deepEqual(await storage.cleanup(), {completed: true, removed: 1});
});

test('five minutes without upload progress aborts as timeout and cannot be retried or used for download', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const {storage, state, filename} = await fixture(t, {state: {onUploadChunk: ({request}) => {
    t.mock.timers.tick(300001); assert.equal(request.signal.aborted, true);
  }}});
  await assert.rejects(storage.stage(filename), error => {
    assert.equal(error.message, 'china_image_storage_timeout');
    assert.equal(error.imageStorageFailure.cause, 'TIME_LIMIT');
    assert.equal(error.imageStorageFailure.method, 'PUT');
    return true;
  });
  await assert.rejects(storage.stage(filename), /stage_order/);
  await assert.rejects(storage.downloadSource(), /download_order/);
  assert.equal(state.object, null); assert.equal(state.calls.filter(row => row.request.method === 'PUT').length, 1);
  assert.deepEqual(await storage.cleanup(), {completed: true, removed: 0});
  assert.equal(state.calls.filter(row => row.request.method === 'POST').length, 0);
});

test('a transport failure in the middle of PUT is not retried, grants no download and reconciles confirmed absence', async t => {
  const {storage, state, filename} = await fixture(t, {state: {onUploadChunk: ({chunkNumber, request}) => {
    assert.equal(chunkNumber, 1); assert.equal(request.signal.aborted, false);
    throw Object.assign(Error('private transport detail with authorization material'), {code: 'ECONNRESET'});
  }}});
  await assert.rejects(storage.stage(filename), error => {
    assert.equal(error.message, 'china_image_storage_transport');
    assert.deepEqual(error.imageStorageFailure, {version: 1, kind: 'china-image-storage-failure-v1',
      method: 'PUT', target: 'image', part: 'object', phase: 'headers', cause: 'ECONNRESET'});
    assert.doesNotMatch(JSON.stringify(error), /authorization|private transport/);
    return true;
  });
  await assert.rejects(storage.stage(filename), /stage_order/);
  await assert.rejects(storage.downloadSource(), /download_order/);
  assert.equal(state.object, null); assert.equal(state.calls.filter(row => row.request.method === 'PUT').length, 1);
  assert.deepEqual(await storage.cleanup(), {completed: true, removed: 0});
  assert.equal(state.calls.filter(row => row.request.method === 'POST').length, 0);
  assert.doesNotMatch(JSON.stringify(state.progress), /authorization|ECONNRESET|private transport/);
});

const uploadUrl = 'https://s3.regru.cloud/avtocena-staging-8120751/migration-staging/full-20261011/'
  + 'catalog/market-rebuild/v1/china/code-images/' + runtimeSha + '/' + nonce + '/' + 'c'.repeat(64) + '/image.tar.gz';
const uploadOptions = (body, signal = new AbortController().signal, length = 3 * 1024 * 1024) => ({
  method: 'PUT', redirect: 'error', signal, body,
  headers: {'content-length': String(length), 'content-type': 'application/gzip',
    'if-none-match': '*', 'x-amz-acl': 'private', 'authorization': 'test-only-signature'},
});
async function localUploadServer(t, listener) {
  const server = http.createServer(listener), calls = [];
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const requestImpl = (url, options, callback) => {
    calls.push({url: url.href, options});
    assert.equal(url.href, uploadUrl); assert.equal(options.method, 'PUT');
    assert.equal(options.agent, false); assert.equal(options.maxHeaderSize, 16 * 1024);
    assert.equal(Object.hasOwn(options, 'rejectUnauthorized'), false);
    assert.equal(Object.hasOwn(options, 'checkServerIdentity'), false);
    assert.equal(Object.hasOwn(options, 'timeout'), false);
    return http.request('http://127.0.0.1:' + server.address().port, options, callback);
  };
  return {server, calls, requestImpl};
}

test('native image PUT transmits the exact stream beyond five minutes with the caller idle signal', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const chunk = Buffer.alloc(1024 * 1024, 43), sum = createHash('sha256');
  let received = 0, serverDigest, elapsed = 0, timer;
  const controller = new AbortController(), touch = () => {
    clearTimeout(timer); timer = setTimeout(() => controller.abort(), 300000);
  };
  const fixture = await localUploadServer(t, async (request, response) => {
    assert.equal(request.headers['if-none-match'], '*'); assert.equal(request.headers['x-amz-acl'], 'private');
    assert.equal(request.headers.authorization, 'test-only-signature');
    for await (const bytes of request) { received += bytes.length; sum.update(bytes); }
    serverDigest = sum.digest('hex'); response.writeHead(200, {etag: '"' + 'd'.repeat(32) + '"'}); response.end();
  });
  touch();
  try {
    const body = (async function* () {
      for (let index = 0; index < 3; index++) {
        yield chunk;
        await nextTurn(); elapsed += 240000; t.mock.timers.tick(240000);
        assert.equal(controller.signal.aborted, false); touch();
      }
    })();
    const result = await putChinaImageHttps(uploadUrl, uploadOptions(body, controller.signal), fixture.requestImpl);
    for await (const _ of result.body) {}
    assert.equal(result.status, 200); assert.equal(elapsed, 720000);
    assert.equal(received, chunk.length * 3); assert.equal(serverDigest, hash(Buffer.concat([chunk, chunk, chunk])));
    assert.equal(fixture.calls.length, 1); assert.equal(result.redirected, false); assert.equal(result.url, uploadUrl);
  } finally { clearTimeout(timer); }
});

test('native image PUT respects real socket backpressure instead of buffering the whole image', async t => {
  let produced = 0, received = 0, observedBackpressure = false;
  const chunk = Buffer.alloc(1024 * 1024, 45), total = 32;
  const fixture = await localUploadServer(t, async (request, response) => {
    request.pause(); await wait(30); observedBackpressure = produced < total;
    for await (const bytes of request) received += bytes.length;
    response.end();
  });
  const body = (async function* () { for (let index = 0; index < total; index++) { produced++; yield chunk; } })();
  const result = await putChinaImageHttps(uploadUrl, uploadOptions(body, undefined, chunk.length * total), fixture.requestImpl);
  for await (const _ of result.body) {}
  assert.equal(result.status, 200); assert.equal(received, chunk.length * total);
  assert.equal(observedBackpressure, true); assert.equal(fixture.calls.length, 1);
});

test('early refusal and redirect responses stop the native upload without retry or redirect', async t => {
  for (const status of [412, 302]) {
    const fixture = await localUploadServer(t, (_request, response) => {
      response.writeHead(status, {location: 'https://untrusted.invalid/secret', connection: 'close'}); response.end();
    });
    const body = (async function* () { for (let index = 0; index < 32; index++) yield Buffer.alloc(1024 * 1024, 46); })();
    const result = await putChinaImageHttps(uploadUrl, uploadOptions(body, undefined, 32 * 1024 * 1024), fixture.requestImpl);
    assert.equal(result.status, status); assert.equal(result.redirected, false); assert.equal(fixture.calls.length, 1);
    for await (const _ of result.body) {}
  }
});

test('native upload connection reset and cancellation settle without a replay', async t => {
  const reset = await localUploadServer(t, request => { request.once('data', () => request.socket.destroy()); });
  const body = () => (async function* () { for (let index = 0; index < 32; index++) yield Buffer.alloc(1024 * 1024, 47); })();
  await assert.rejects(putChinaImageHttps(uploadUrl, uploadOptions(body(), undefined, 32 * 1024 * 1024), reset.requestImpl));
  assert.equal(reset.calls.length, 1);
  const controller = new AbortController();
  const aborted = await localUploadServer(t, request => { request.resume(); request.once('end', () => controller.abort()); });
  const small = (async function* () { yield Buffer.alloc(1024, 48); })();
  await assert.rejects(putChinaImageHttps(uploadUrl, uploadOptions(small, controller.signal, 1024), aborted.requestImpl),
    error => error.code === 'ABORT_ERR');
  assert.equal(aborted.calls.length, 1);
});

test('native upload connection refusal is terminal and foreign destinations are rejected before connection', async t => {
  const fixture = await localUploadServer(t, () => {}), port = fixture.server.address().port;
  await new Promise(resolve => fixture.server.close(resolve));
  let calls = 0;
  const requestImpl = (_url, options, callback) => { calls++; return http.request('http://127.0.0.1:' + port, options, callback); };
  const body = () => (async function* () { yield Buffer.alloc(1024, 49); })();
  await assert.rejects(putChinaImageHttps(uploadUrl, uploadOptions(body(), undefined, 1024), requestImpl),
    error => error.code === 'ECONNREFUSED');
  assert.equal(calls, 1);
  for (const url of [uploadUrl.replace('s3.regru.cloud', 'untrusted.invalid'), uploadUrl + '?redirect=1', uploadUrl.replace('/image.tar.gz', '/other')])
    await assert.rejects(putChinaImageHttps(url, uploadOptions(body(), undefined, 1024), requestImpl), /upload_request/);
  assert.equal(calls, 1);
});

test('image transport diagnostics admit only finite data and never evaluate error getters', async t => {
  let evaluated = 0;
  const error = Object.defineProperties({}, {message: {get() { evaluated++; throw Error('private'); }},
    cause: {get() { evaluated++; throw Error('private'); }}, code: {get() { evaluated++; throw Error('private'); }}});
  const {storage, state, filename} = await fixture(t, {state: {onUploadChunk: () => { throw error; }}});
  await assert.rejects(storage.stage(filename), failure => {
    assert.equal(failure.message, 'china_image_storage_transport');
    assert.equal(failure.imageStorageFailure.cause, 'UNKNOWN');
    assert.deepEqual(checkedChinaImageStorageFailure(failure.imageStorageFailure), failure.imageStorageFailure);
    for (const change of [{cause: 'private-url'}, {extra: 'private-secret'}, {method: 'DELETE'}])
      assert.throws(() => checkedChinaImageStorageFailure({...failure.imageStorageFailure, ...change}), /failure_evidence/);
    assert.throws(() => checkedChinaImageStorageFailure(new Proxy(failure.imageStorageFailure, {ownKeys() { evaluated++; return []; }})), /failure_evidence/);
    return true;
  });
  assert.equal(evaluated, 0); assert.equal(state.calls.filter(row => row.request.method === 'PUT').length, 1);
});

test('an unacknowledged creation with different bytes cannot be deleted', async t => {
  const {storage, state, filename} = await fixture(t, {state: {losePutAcknowledgement: true, corruptReadback: true}});
  await assert.rejects(storage.stage(filename), /transport/);
  await assert.rejects(storage.cleanup(), /readback_hash/);
  assert.equal(state.calls.filter(row => row.request.method === 'POST').length, 0);
});

test('changed owner, ETag, metadata, privacy, redirect and byte length fail closed', async t => {
  for (const change of ['owner', 'etag', 'metadata', 'privacy', 'redirect', 'length']) {
    const {storage, state, filename} = await fixture(t);
    if (change === 'redirect') {
      state.readbackRedirect = true; await assert.rejects(storage.stage(filename), /response_origin/); continue;
    }
    await storage.stage(filename);
    if (change === 'owner') state.objectOwner = 'other';
    if (change === 'etag') state.object.etag = '"' + '0'.repeat(32) + '"';
    if (change === 'metadata') state.object.metadata['x-amz-meta-release-nonce'] = 'd'.repeat(32);
    if (change === 'privacy') state.policy = {Version: '2012-10-17', Statement: [{Effect: 'Allow', Principal: '*'}]};
    if (change === 'length') state.extraHeaders = {'content-length': '1'};
    await assert.rejects(storage.downloadSource()); await assert.rejects(storage.cleanup());
    assert.equal(state.calls.filter(row => row.request.method === 'POST').length, 0);
  }
});

test('a successful DeleteObjects receipt alone cannot claim absence', async t => {
  const {storage, filename} = await fixture(t, {state: {keepAfterDelete: true}});
  await storage.stage(filename); await assert.rejects(storage.cleanup(), /delete_unconfirmed/);
});

test('configuration, key binding and general capabilities cannot be redirected', async t => {
  const {descriptor} = await fixture(t);
  for (const patch of [{runtimeSha: '../escape'}, {nonce: 'not-a-nonce'}, {descriptor: {...descriptor, name: 'details.sqlite'}},
    {environment: {...environment, YC_OBJECT_STORAGE_ENDPOINT: 'https://other.invalid'}}]) {
    assert.throws(() => createPrivateChinaImageStorage({runtimeSha, nonce, descriptor, environment,
      assertAuthority: async () => {}, ...patch}), /china_image_storage_/);
  }
});

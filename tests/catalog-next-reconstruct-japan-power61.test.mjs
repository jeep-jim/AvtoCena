import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {PROFILE,LIMIT,OBJECTS,createPower61Reader,collectPower61Reconstruction,validatePower61Inputs,takePower61Credentials} from '../scripts/catalog-next/reconstruct-japan-power61.mjs';
const env={REGCLOUD_S3_ACCESS_KEY_ID:'synthetic_access_key',REGCLOUD_S3_SECRET_ACCESS_KEY:'synthetic_secret_0123456789'};
const now=Date.parse('2026-11-29T16:00:00Z');
const counters=()=>({objectGets:0,acceptedResponseBytes:0,decodedBytes:0});
test('four exact objects bind failed61 runtime and the completed directory slot',()=>{
 assert.equal(PROFILE.runtimeSha,'e4a435f81adbc80c685850be587fd684e1082372');
 assert.equal(PROFILE.runtimeTree,'785121def629bbde740971e047afd83495f1340e');
 assert.equal(PROFILE.directorySqlSha256,'b8ca04002358cc6bc7b5b07e9c660bbefc8b5cf93354f386b5c281ae0c8ec174');
 assert.equal(PROFILE.directoryCacheHash,'3ca7d59547abc601810781b28d23f2e8cd205aeafdae5890737e6c8b19440bcd');
 assert.equal(OBJECTS.length,4);assert.equal(LIMIT.objects,4);
 assert.deepEqual(OBJECTS.map(row=>row.role),['binding','index','editorial','directory']);
 assert.equal(OBJECTS[3].key,'catalog/partner-cache/ajes/queries/directories/completed-models-5.json');
 assert.equal(OBJECTS[3].maxBytes,256*1024);
});
test('four signed GETs use only fixed owned paths and cannot retry or read a fifth object', async () => {
  const calls = [], count = counters();
  const read = createPower61Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: count,
    fetcher: async (url, init) => {
      calls.push({url, init}); return Response.json({fixture: calls.length});
    }});
  for (const row of OBJECTS) assert.deepEqual(await read(row.role), {fixture: calls.length});
  assert.equal(count.objectGets, 4); assert.equal(calls.length, 4);
  for (let index = 0; index < calls.length; index++) {
    const {url, init} = calls[index];
    assert.equal(url.origin, 'https://s3.regru.cloud'); assert.equal(url.search, '');
    assert.equal(decodeURIComponent(url.pathname), '/avtocena-staging-8120751/migration-staging/full-20261011/' + OBJECTS[index].key);
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'error'); assert.equal(init.headers['accept-encoding'], 'identity');
    assert.match(init.headers.authorization, /^AWS4-HMAC-SHA256 Credential=/); assert(init.signal instanceof AbortSignal);
  }
  await assert.rejects(read('editorial'), {code: 'object_limit'});
  assert.equal(calls.length, 4);
});

test('wrong role, missing credentials and non-success transport fail before any alternate read', async () => {
  let calls = 0;
  assert.throws(() => createPower61Reader({environment: {}, deadline: now + LIMIT.totalMs, counters: counters()}), {code: 'configuration_unavailable'});
  const make = status => createPower61Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: counters(),
    fetcher: async () => {calls++; return new Response('PRIVATE_BODY', {status});}});
  const ordered = make(200); await assert.rejects(ordered('editorial'), {code: 'object_limit'}); assert.equal(calls, 0);
  for (const status of [301, 403, 404, 500]) {
    const read = make(status); await assert.rejects(read('binding'), {code: status === 404 ? 'input_missing' : 'transport_unavailable'});
    await assert.rejects(read('binding'), {code: 'object_limit'});
  }
  assert.equal(calls, 4);
});

test('identity, still-compressed gzip and fetch-decoded gzip yield the same bounded JSON', async () => {
  const body = Buffer.from(JSON.stringify({value: 'fixture'})), zipped = gzipSync(body);
  for (const mode of ['identity', 'compressed', 'decoded']) {
    const raw = mode === 'compressed' ? zipped : body, count = counters();
    const headers = {'content-length': String(mode === 'decoded' ? zipped.length : raw.length),
      'content-encoding': mode === 'identity' ? 'identity' : 'gzip'};
    const read = createPower61Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: count,
      fetcher: async () => new Response(raw, {headers})});
    assert.deepEqual(await read('binding'), {value: 'fixture'});
    assert.equal(count.decodedBytes, body.length); assert.equal(count.acceptedResponseBytes, raw.length);
  }
});

test('declared, streamed and gzip decoded caps reject oversized or malformed data', async () => {
  const cases = [
    {raw: '{}', headers: {'content-length': String(LIMIT.bindingBytes + 1)}, code: 'object_limit'},
    {raw: Buffer.alloc(LIMIT.bindingBytes + 1), headers: {}, code: 'object_limit'},
    {raw: gzipSync(Buffer.alloc(LIMIT.bindingBytes + 1, 32)), headers: {'content-encoding': 'gzip'}, code: 'body_invalid'},
    {raw: '{}', headers: {'content-length': '3'}, code: 'body_invalid'},
    {raw: '{}', headers: {'content-encoding': 'br'}, code: 'encoding_invalid'},
    {raw: Buffer.from([0xff, 0xfe]), headers: {}, code: 'body_invalid'},
    {raw: 'PRIVATE_NOT_JSON', headers: {}, code: 'body_invalid'},
  ];
  for (const item of cases) {
    const read = createPower61Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: counters(),
      fetcher: async () => new Response(item.raw, {headers: item.headers})});
    await assert.rejects(read('binding'), {code: item.code});
  }
});

test('header and body stalls stop once at the unchanged thirty-second per-GET deadline', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  for (const stalledBody of [false, true]) {
    let calls = 0, signal;
    const read = createPower61Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: counters(),
      fetcher: async (_url, init) => {calls++; signal = init.signal;
        return stalledBody ? new Response(new ReadableStream({pull: () => new Promise(() => {})})) : new Promise(() => {});
      }});
    const pending = read('binding'), rejected = assert.rejects(pending, {code: 'deadline'});
    await Promise.resolve(); await Promise.resolve(); t.mock.timers.tick(LIMIT.requestMs); await rejected;
    assert.equal(calls, 1); assert.equal(signal.aborted, true);
  }
});


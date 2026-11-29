import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {PROFILE, LIMIT, OBJECTS, bundlePower52Compiler, preparePower52Runtime,
  createPower52Reader, validatePower52Inputs, summarizePower52Sql, collectPower52Reconstruction,
  reconstructJapanPower52, takePower52Credentials} from '../scripts/catalog-next/reconstruct-japan-power52.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const env = {REGCLOUD_S3_ACCESS_KEY_ID: 'synthetic_access_key', REGCLOUD_S3_SECRET_ACCESS_KEY: 'synthetic_secret_0123456789'};
const now = Date.parse('2026-11-29T00:40:00Z');
const counters = () => ({objectGets: 0, acceptedResponseBytes: 0, decodedBytes: 0});
const privateSql = "select id from stats where model_name='PRIVATE_MODEL' and id in ('PRIVATE_ID') limit 0,24";
const fixture = () => {
  const models = {'toyota:fixture': [{year: 2021, values: {powerHp: 150}}]};
  const profile = {...PROFILE, indexDigest: hash(JSON.stringify(models)), sqlSha256: hash(privateSql)};
  return {profile, inputs: {
    binding: {version: 1, release: profile.bindingReleaseSha, digest: profile.indexDigest,
      key: `knowledge/encyclopedia/calculation-indexes/${profile.indexDigest}.json`},
    index: {version: 1, digest: profile.indexDigest, models}, editorial: {revision: 'fixture', entries: {}},
  }};
};
const safe = value => assert.doesNotMatch(JSON.stringify(value), /PRIVATE|synthetic_secret|synthetic_access|authorization|https?:\/\/|"sql"/);

test('production pins and fixed read namespace are exact and finite', () => {
  assert.equal(PROFILE.runtimeSha, 'b2c4ef7cf48e76429e2f818f411420574778785c');
  assert.equal(PROFILE.runtimeTree, '2af965d2337d1d11d98cdc58c018e1fb86f9f0a1');
  assert.equal(PROFILE.sqlSha256, '8c02dacef9faa57f3b69fc2868a9093e73e75ecf226530bc5d7a00e2d5cd1961');
  assert.equal(OBJECTS.length, 3); assert.equal(LIMIT.objects, 3);
  assert.deepEqual(OBJECTS.map(row => row.role), ['binding', 'index', 'editorial']);
  assert.equal(OBJECTS[2].key, 'catalog-editorial/current.json');
  assert.equal(LIMIT.totalMs, 45_000); assert.equal(LIMIT.requestMs, 10_000);
  assert.equal(LIMIT.indexBytes, 256 * 1024 * 1024); assert.equal(LIMIT.editorialBytes, 8 * 1024 * 1024);
  assert(Object.isFrozen(PROFILE) && OBJECTS.every(Object.isFrozen));
});

test('three signed GETs use only fixed owned paths and cannot retry or read a fourth object', async () => {
  const calls = [], count = counters();
  const read = createPower52Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: count,
    fetcher: async (url, init) => {
      calls.push({url, init}); return Response.json({fixture: calls.length});
    }});
  for (const row of OBJECTS) assert.deepEqual(await read(row.role), {fixture: calls.length});
  assert.equal(count.objectGets, 3); assert.equal(calls.length, 3);
  for (let index = 0; index < calls.length; index++) {
    const {url, init} = calls[index];
    assert.equal(url.origin, 'https://s3.regru.cloud'); assert.equal(url.search, '');
    assert.equal(decodeURIComponent(url.pathname), '/avtocena-staging-8120751/migration-staging/full-20261011/' + OBJECTS[index].key);
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'error'); assert.equal(init.headers['accept-encoding'], 'identity');
    assert.match(init.headers.authorization, /^AWS4-HMAC-SHA256 Credential=/); assert(init.signal instanceof AbortSignal);
  }
  await assert.rejects(read('editorial'), {code: 'object_limit'});
  assert.equal(calls.length, 3);
});

test('wrong role, missing credentials and non-success transport fail before any alternate read', async () => {
  let calls = 0;
  assert.throws(() => createPower52Reader({environment: {}, deadline: now + LIMIT.totalMs, counters: counters()}), {code: 'configuration_unavailable'});
  const make = status => createPower52Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: counters(),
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
    const read = createPower52Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: count,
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
    const read = createPower52Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: counters(),
      fetcher: async () => new Response(item.raw, {headers: item.headers})});
    await assert.rejects(read('binding'), {code: item.code});
  }
});

test('header and body stalls stop once at the unchanged ten-second per-GET deadline', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  for (const stalledBody of [false, true]) {
    let calls = 0, signal;
    const read = createPower52Reader({environment: env, now: () => now, deadline: now + LIMIT.totalMs, counters: counters(),
      fetcher: async (_url, init) => {calls++; signal = init.signal;
        return stalledBody ? new Response(new ReadableStream({pull: () => new Promise(() => {})})) : new Promise(() => {});
      }});
    const pending = read('binding'), rejected = assert.rejects(pending, {code: 'deadline'});
    await Promise.resolve(); await Promise.resolve(); t.mock.timers.tick(LIMIT.requestMs); await rejected;
    assert.equal(calls, 1); assert.equal(signal.aborted, true);
  }
});

test('overall deadline refuses another fixed GET and never grants a new 45-second window', async () => {
  let time = now, calls = 0;
  const count = counters(), read = createPower52Reader({environment: env, now: () => time, deadline: now + LIMIT.totalMs, counters: count,
    fetcher: async () => {calls++; return Response.json({ok: true});}});
  await read('binding'); time += LIMIT.totalMs;
  await assert.rejects(read('index'), {code: 'deadline'}); assert.equal(calls, 1);
});

test('immutable index binding requires release, key, declared digest and actual model bytes', () => {
  const {inputs, profile} = fixture();
  assert.deepEqual(validatePower52Inputs(inputs, profile), {index: inputs.index, editorial: inputs.editorial});
  for (const mutate of [
    value => {value.binding.release = '0'.repeat(40);}, value => {value.binding.key = 'PRIVATE_KEY';},
    value => {value.binding.digest = '0'.repeat(64);}, value => {value.index.digest = '0'.repeat(64);},
    value => {value.index.models['toyota:fixture'][0].values.powerHp = 151;},
  ]) {
    const changed = structuredClone(inputs); mutate(changed);
    assert.throws(() => validatePower52Inputs(changed, profile), {code: 'index_binding'});
  }
  for (const editorial of [null, [], {revision: 'x', entries: []}, {entries: {}}])
    assert.throws(() => validatePower52Inputs({...inputs, editorial}, profile), {code: 'editorial_invalid'});
});

test('SQL structure is emitted only after exact hash match and never exposes literals', () => {
  const mismatch = summarizePower52Sql(privateSql);
  assert.equal(mismatch.completed, false); assert.equal(mismatch.status, 'hash_mismatch');
  assert.equal(mismatch.sqlSha256, hash(privateSql)); assert.equal(mismatch.sqlBytes, Buffer.byteLength(privateSql));
  assert.equal(Object.hasOwn(mismatch, 'structure'), false); safe(mismatch);
  const matched = summarizePower52Sql(privateSql, hash(privateSql));
  assert.equal(matched.completed, true); assert.equal(matched.status, 'matched'); assert(matched.structure); safe(matched);
});

test('pure reconstruction uses one validated snapshot and refuses unresolved or directory-dependent plans', async () => {
  const {inputs, profile} = fixture(), calls = [];
  const readObject = async role => {calls.push(role); return inputs[role];};
  const result = await collectPower52Reconstruction({readObject, deadline: now + LIMIT.totalMs, now: () => now,
    compiler: {compile(input) {assert.equal(input.index, inputs.index); assert.equal(input.editorial, inputs.editorial); return {status: 'compiled', sql: privateSql};}}}, profile);
  assert.deepEqual(calls, ['binding', 'index', 'editorial']); assert.equal(result.completed, true); safe(result);
  for (const status of ['plan_unresolved', 'directory_input_required']) {
    const reads = [];
    await assert.rejects(collectPower52Reconstruction({readObject: async role => {reads.push(role); return inputs[role];},
      compiler: {compile: () => ({status})}, deadline: now + LIMIT.totalMs, now: () => now}, profile), {code: status});
    assert.equal(reads.length, 3, 'no fourth metadata or provider read is available');
  }
});

const moduleFixture = (extra = '') => new Map([
  ['apps/web/lib/catalog/ajes-query.ts', `${extra}\nexport const ajesCatalogQuery=p=>({table:'stats',page:1,pageSize:24,powerTo:Number(p.powerTo)});export const ajesQuery=q=>({sql:JSON.stringify(q)});`],
  ['apps/web/lib/catalog/japan-source-selection.ts', 'export const buildJapanPowerCandidatePlan=x=>x;export const resolveJapanLocalSourceSelection=x=>({selection:{version:1,power:x.power}});'],
  ['apps/web/lib/catalog/japan-source-selection-sql.ts', 'export class JapanSourceSelectionTooLarge extends Error {}'],
]);

test('pure module bundle has no process/fetch and rejects external or escaping imports', async () => {
  const sources = moduleFixture('if(typeof process!=="undefined"||typeof fetch!=="undefined")throw Error("unexpected capability");');
  const compiler = await bundlePower52Compiler({files: new Set(sources.keys()), readSource: async file => sources.get(file)});
  const result = compiler.compile({index: null, editorial: {revision: 'fixture', entries: {}}});
  assert.equal(result.status, 'compiled');
  const query = JSON.parse(result.sql); assert.equal(query.sourcePhase, 'k'); assert.equal(query.page, 1); assert.equal(query.pageSize, 24);
  for (const imported of ['node:child_process', 'fs', 'malicious-module', '../../../../outside.ts']) {
    const injected = moduleFixture(`import '${imported}';`);
    await assert.rejects(bundlePower52Compiler({files: new Set(injected.keys()), readSource: async file => injected.get(file)}), {code: 'bundle_unavailable'});
  }
});

test('I/O imports resolve only to denying stubs and source growth is bounded', async () => {
  const sources = moduleFixture("import fs from 'node:fs';fs.readFileSync('PRIVATE_PATH');");
  await assert.rejects(bundlePower52Compiler({files: new Set(sources.keys()), readSource: async file => sources.get(file)}), {code: 'bundle_unavailable'});
  await assert.rejects(bundlePower52Compiler({files: new Set(moduleFixture().keys()), readSource: async () => ' '.repeat(LIMIT.moduleBytes + 1)}), {code: 'bundle_unavailable'});
});

test('unverified checkout refuses before storage access and produces only a closed report', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'power52-pin-'));
  try {
    let fetches = 0;
    await assert.rejects(preparePower52Runtime(directory), {code: 'runtime_pin_mismatch'});
    const result = await reconstructJapanPower52(directory, {environment: env, fetcher: async () => {fetches++; throw Error('PRIVATE_TRANSPORT');}});
    assert.equal(fetches, 0); assert.equal(result.objectGets, 0); assert.equal(result.sourceVerified, false);
    assert.equal(result.status, 'runtime_pin_mismatch'); assert.equal(result.completed, false); safe(result);
    assert.equal(result.supplierRequests, 0); assert.equal(result.hostRequests, 0); assert.equal(result.storageWrites, 0);
  } finally {await rm(directory, {recursive: true, force: true});}
});

test('compiler subprocess environment cannot inherit either real-process credential with an injected environment', async () => {
  const names = ['REGCLOUD_S3_ACCESS_KEY_ID','REGCLOUD_S3_SECRET_ACCESS_KEY'];
  const prior = Object.fromEntries(names.map(name => [name, process.env[name]]));
  try {
    process.env.REGCLOUD_S3_ACCESS_KEY_ID = 'PRIVATE_REAL_ACCESS'; process.env.REGCLOUD_S3_SECRET_ACCESS_KEY = 'PRIVATE_REAL_SECRET';
    const captured = takePower52Credentials(env); assert.deepEqual(captured, env);
    assert(names.every(name => !Object.hasOwn(process.env, name)));
    const result = await promisify(execFile)(process.execPath, ['-e', 'process.stdout.write(JSON.stringify([Object.hasOwn(process.env,"REGCLOUD_S3_ACCESS_KEY_ID"),Object.hasOwn(process.env,"REGCLOUD_S3_SECRET_ACCESS_KEY")]))']);
    assert.deepEqual(JSON.parse(result.stdout), [false, false]);
  } finally {
    for (const name of names) if (prior[name] === undefined) delete process.env[name]; else process.env[name] = prior[name];
  }
});

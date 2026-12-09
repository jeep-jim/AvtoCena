import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {readSavedCount, savedCountShape, SAVED_COUNT_URL, MAX_BYTES, DEADLINE_MS, MARKER_PATH, OPERATION} from '../scripts/catalog-next/japan-saved-count-read.mjs';

const env = {REGCLOUD_S3_ACCESS_KEY_ID:'fixture-access', REGCLOUD_S3_SECRET_ACCESS_KEY:'fixture-secret'};
const now = () => new Date('2026-12-09T17:10:00.000Z');
const stamp = '2026-12-09T16:54:39.500Z';
const evidence = (delta = {}) => ({observedAt:stamp, array:true, length:1, fields:['total'], numeric:{total:'73'}, ...delta});
const response = value => new Response(JSON.stringify(value), {status:200});
const digest = value => createHash('sha256').update(value).digest('hex');
const run = (fetcher, extra = {}) => readSavedCount({env, now, fetcher, ...extra});
const counters = value => {
  assert.equal(value.supplierRequests, 0); assert.equal(value.storageWrites, 0); assert.equal(value.hostCalls, 0);
  assert.equal(value.correlation.queryBound, false);
};

test('one exact signed GET; ignores unrelated target settings and exports only metadata', async () => {
  const body = evidence(); let calls = 0;
  const result = await run(async (url, options) => {
    calls++; assert.equal(url, SAVED_COUNT_URL); assert.equal(new URL(url).search, '');
    assert.equal(options.method, 'GET'); assert.equal(options.redirect, 'error'); assert.equal(options.body, undefined);
    assert(options.signal instanceof AbortSignal); assert.equal(options.headers.host, 's3.regru.cloud');
    assert.match(options.headers.authorization, /^AWS4-HMAC-SHA256 Credential=fixture-access\/20261209\/us-east-1\/s3\/aws4_request, /);
    assert.equal(options.headers['x-amz-content-sha256'], digest(''));
    return response(body);
  }, {env:{...env, YC_OBJECT_STORAGE_ENDPOINT:'https://forbidden.invalid', YC_OBJECT_STORAGE_PREFIX:'other/'}});
  assert.equal(calls, 1); assert.equal(result.storageGetRequests, 1); assert.equal(result.readStatus, 'read'); counters(result);
  assert.equal(result.objectSha256, digest(JSON.stringify(body))); assert.equal(result.objectBytes, Buffer.byteLength(JSON.stringify(body)));
  assert.equal(result.shape.observedAt, stamp); assert.equal(result.shape.array, true); assert.equal(result.shape.length, 1);
  assert.equal(result.correlation.temporalRelation, 'within_failure_window');
  assert.deepEqual(result.shape.fields, [{bytes:5, sha256:digest('total'), category:'total'}]);
  assert.deepEqual(result.shape.numeric, [{bytes:5, sha256:digest('total'), category:'total', valueType:'string', digitsOnly:true, safeInteger:true}]);
  assert(!JSON.stringify(result).includes('fixture-access')); assert(!JSON.stringify(result).includes('fixture-secret'));
});

test('SQL expression labels, commercial numeric values and unexpected strings are never emitted', async () => {
  const privateLabel = "CASE WHEN ID='private-fixture-id' THEN 1 ELSE 0 END";
  const privateNumber = '829371827391827391827391827391';
  const result = await run(async () => response(evidence({fields:[privateLabel, 'ERROR', 'message'], numeric:{total:privateNumber, TAG0:17, tag1:'bad-private-value'}})));
  assert.equal(result.readStatus, 'read'); const text = JSON.stringify(result);
  for (const forbidden of [privateLabel, 'private-fixture-id', privateNumber, 'bad-private-value']) assert(!text.includes(forbidden));
  assert.equal(result.shape.fields[0].sha256, digest(privateLabel)); assert.equal(result.shape.fields[0].category, 'other');
  assert.equal(result.shape.fields[1].category, 'error'); assert.equal(result.shape.fields[2].category, 'message');
  assert.equal(result.shape.numeric[0].safeInteger, false); assert.equal(result.shape.numeric[1].valueType, 'number');
  assert.equal(result.shape.numeric[2].digitsOnly, false); counters(result);
});

test('empty numeric map cannot establish NULL or bind the saved slot to the failed request', async () => {
  const result = await run(async () => response(evidence({fields:['CASE expression'], numeric:{}})));
  assert.equal(result.readStatus, 'read'); assert.deepEqual(result.shape.numeric, []);
  assert.equal(result.correlation.queryBound, false); assert(result.limitations.includes('numeric_absence_does_not_prove_null'));
});

test('timestamp correlation keeps earlier and later observations distinct', async () => {
  for (const [observedAt, relation] of [['2026-12-09T16:53:27.531Z','before_failure_window'], ['2026-12-09T16:54:40.000Z','after_failure_window']]) {
    const result = await run(async () => response(evidence({observedAt})));
    assert.equal(result.correlation.temporalRelation, relation); assert.equal(result.correlation.queryBound, false);
  }
});

test('non-array JSON provider response shape remains a non-array observation', async () => {
  const result = await run(async () => response(evidence({array:false, length:null, fields:['error'], numeric:{}})));
  assert.equal(result.readStatus, 'read'); assert.equal(result.shape.array, false); assert.equal(result.shape.length, null);
});

test('missing credentials never reach fetch', async () => {
  const result = await run(() => { throw Error('must not fetch'); }, {env:{}});
  assert.equal(result.readStatus, 'configuration_unavailable'); assert.equal(result.storageGetRequests, 0); counters(result);
});

for (const [status, expected] of [[404,'missing'], [301,'unavailable'], [403,'unavailable'], [500,'unavailable']]) {
  test(`HTTP ${status} stops after the sole GET without reading or exposing an error body`, async () => {
    let calls = 0, reads = 0, cancelled = 0;
    const result = await run(async () => { calls++; return {status, headers:new Headers(), body:{cancel:async () => {cancelled++;}, getReader:() => {reads++; throw Error();}}}; });
    assert.equal(calls, 1); assert.equal(reads, 0); assert.equal(cancelled, 1); assert.equal(result.readStatus, expected); counters(result);
    assert.equal(result.objectSha256, null);
  });
}

test('network failure is finite, secret-safe and never retried', async () => {
  let calls = 0; const result = await run(async () => {calls++; throw Error('private-network-detail fixture-secret');});
  assert.equal(calls, 1); assert.equal(result.readStatus, 'unavailable'); assert(!JSON.stringify(result).includes('private-network-detail')); counters(result);
});

test('content-length and streamed overflow both stop at the fixed 2MiB acceptance bound', async () => {
  let read = false;
  const declared = await run(async () => ({status:200, headers:new Headers({'content-length':String(MAX_BYTES + 1)}), body:{cancel:async()=>{}, getReader:()=>{read=true;throw Error();}}}));
  assert.equal(declared.readStatus, 'byte_limit'); assert.equal(read, false);
  const streamed = await run(async () => new Response(new Uint8Array(MAX_BYTES + 1)));
  assert.equal(streamed.readStatus, 'byte_limit'); assert.equal(streamed.objectBytes, null); assert.equal(streamed.objectSha256, null);
});

test('large labels above64KiB and an object exactly2MiB remain readable without exporting labels', async () => {
  const small = JSON.stringify(evidence({fields:[''], numeric:{}}));
  const longLabel = 'x'.repeat(MAX_BYTES - Buffer.byteLength(small));
  const body = JSON.stringify(evidence({fields:[longLabel], numeric:{}}));
  assert.equal(Buffer.byteLength(body), MAX_BYTES);
  const result = await run(async () => new Response(body));
  assert.equal(result.readStatus, 'read'); assert.equal(result.objectBytes, MAX_BYTES);
  assert.equal(result.shape.fields[0].bytes, longLabel.length); assert.equal(result.shape.fields[0].sha256, digest(longLabel));
  assert(JSON.stringify(result).length < 2000);
});

test('UTF8/JSON failures expose only the saved object digest and finite status', async () => {
  for (const body of [Buffer.from([0xff]), Buffer.from('private malformed JSON')]) {
    const result = await run(async () => new Response(body)); assert.equal(result.readStatus, 'invalid_json');
    assert.equal(result.objectSha256, digest(body)); assert.equal(result.shape, null); assert(!JSON.stringify(result).includes('private malformed'));
  }
});

test('closed writer schema rejects extra keys and inconsistent shape without echoing input', async () => {
  const invalid = [null, [], evidence({extra:'private'}), evidence({array:false, length:1}), evidence({fields:Array(31).fill('x')}),
    evidence({fields:[123]}), evidence({observedAt:'2026-02-30T16:54:39.500Z'}), evidence({numeric:{secret:'private'}})];
  for (const value of invalid) {
    assert.equal(savedCountShape(value), null);
    const result = await run(async () => response(value)); assert.equal(result.readStatus, 'invalid_shape'); assert.equal(result.shape, null);
  }
});

test('the10s deadline covers a fetch which never responds', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  let calls = 0; const pending = run(() => {calls++;return new Promise(()=>{});});
  t.mock.timers.tick(DEADLINE_MS); const result = await pending;
  assert.equal(calls, 1); assert.equal(result.readStatus, 'deadline'); counters(result);
});

test('the same10s deadline covers a stalled response body and cancels it', async t => {
  t.mock.timers.enable({apis:['setTimeout']}); let started = false, cancelled = false;
  const pending = run(async () => ({status:200, headers:new Headers(), body:{getReader:()=>({read:()=>{started=true;return new Promise(()=>{});}, cancel:async()=>{cancelled=true;}})}}));
  for (let i=0;i<6;i++) await Promise.resolve(); assert.equal(started, true);
  t.mock.timers.tick(DEADLINE_MS); const result = await pending;
  assert.equal(result.readStatus, 'deadline'); assert.equal(cancelled, true); assert.equal(result.objectSha256, null);
});

test('new workflow uses only exact marker push and existing scoped credentials after offline guards', () => {
  const workflow = fs.readFileSync(new URL('../.github/workflows/japan-saved-count-read.yml', import.meta.url), 'utf8');
  assert.equal(OPERATION, 'japan-saved-count-read'); assert(workflow.includes(`paths: [${MARKER_PATH}]`));
  assert(workflow.includes('branches: [main]')); assert(workflow.includes("github.run_attempt == '1'"));
  assert.match(workflow, /permissions:\n  contents: read/); assert.match(workflow, /environment: regcloud-staging/);
  assert(workflow.indexOf('--verify') < workflow.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
  assert(workflow.includes('secrets.REGCLOUD_S3_SECRET_ACCESS_KEY'));
  assert(!/workflow_dispatch:|schedule:|npm |\bssh\b|\bdocker\b|SSH_PRIVATE_KEY|AJES_PASSWORD|actions: write|contents: write/.test(workflow));
  assert(workflow.includes('tests/readonly-marker-invocation.test.mjs'));
});

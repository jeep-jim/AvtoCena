import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {rawDigest} from '../scripts/lib/catalog-raw-provenance.mjs';
import {EUROPE_HISTORICAL_ARCHIVE as PIN, createEuropeHistoricalArchiveReader,
  inspectEuropeHistoricalArchive, observeEuropeHistoricalArchive} from '../scripts/catalog-next/europe-historical-archive-observer.mjs';

const NOW = Date.parse('2026-12-05T12:00:00.000Z'), PRIVATE = 'synthetic-private-material-never-export';
const ORIGIN = 'https://s3.regru.cloud', BUCKET = '/avtocena-staging-8120751';
const PREFIX = BUCKET + '/migration-staging/full-20261011/', KEY = PIN.root + '/complete.json';
const environment = {YC_OBJECT_STORAGE_ENDPOINT: ORIGIN, YC_OBJECT_STORAGE_REGION: 'us-east-1',
  YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751', YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'SYNTHETIC', YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: PRIVATE};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const acl = (owner = 'synthetic-owner') => '<AccessControlPolicy><Owner><ID>' + owner + '</ID></Owner>'
  + '<AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser">'
  + '<ID>' + owner + '</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
function response(value, status = 200, etag = 'synthetic-private-etag') {
  const bytes = typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value);
  return new Response(bytes, {status, headers: {'etag': '"' + etag + '"', 'content-length': String(Buffer.byteLength(bytes))}});
}
function fixture({now = NOW, mutateReport} = {}) {
  const source = (sourceId, observations) => ({sourceId, stopReason: 'source_finished', pages: 1,
    listingRows: observations, observations, duplicates: 0, normalizationFailures: 0, outsideAge: 0,
    withdrawn: 0, detailAttempts: observations, withImages: observations, withNamedTables: observations,
    errors: [{message: PRIVATE}], privateSeller: PRIVATE});
  const report = {version: 1, market: 'europe', mode: 'source_observations',
    startedAt: '2026-11-16T14:01:06.042Z', completedAt: '2026-11-16T14:56:41.207Z',
    qualityStatus: 'configured_routes_finished', partialSources: [],
    sources: [source('mobile_de_open', 30752), source('autoscout_europe_open', 3630)], privateNote: PRIVATE};
  mutateReport?.(report);
  // Actual historical producer used pretty-printed JSON, with no completed flag.
  const bytes = Buffer.from(JSON.stringify(report, null, 2));
  const part = {key: PIN.root + '/files/report.json/0-' + hash(bytes) + '.json', bytes: bytes.length, sha256: hash(bytes)};
  const fakeData = Buffer.from('synthetic vehicle payload deliberately not fetched');
  const dataFile = name => ({name, bytes: fakeData.length, sha256: hash(fakeData), parts: [
    {key: PIN.root + '/files/' + name + '/0-' + hash(fakeData) + '.json', bytes: fakeData.length, sha256: hash(fakeData)}]});
  const files = [{name: 'report.json', bytes: bytes.length, sha256: hash(bytes), parts: [part]},
    dataFile('raw-mobile_de_open-000001.jsonl'), dataFile('mobile_de_open-000001.jsonl')];
  const manifest = {version: 1, kind: 'nonjp-intake', market: 'europe',
    owner: {runId: PIN.runId, attempt: PIN.attempt, revision: PIN.sourceSha}, files,
    reportDigest: rawDigest(report), totalBytes: files.reduce((sum, file) => sum + file.bytes, 0),
    collection: {complete: false, qualityStatus: 'configured_routes_finished'}};
  const values = new Map([[KEY, manifest], [part.key, {version: 1, encoding: 'gzip-base64', bytes: bytes.length,
    sha256: hash(bytes), payload: gzipSync(bytes).toString('base64')}]]);
  const pin = {...PIN, manifestSha256: rawDigest(manifest)}, requests = [], overrides = new Map();
  const fetcher = async (input, options) => {
    const url = new URL(input); assert.equal(url.origin, ORIGIN); assert.equal(options.method, 'GET');
    assert.equal(options.body, undefined); assert.equal(options.redirect, 'error'); assert.equal(options.credentials, 'omit');
    requests.push(url.pathname + url.search);
    const override = overrides.get(url.pathname + url.search); if (override) return override(options);
    if (url.pathname === BUCKET && url.search === '?acl=') return response(acl());
    if (url.pathname === BUCKET && url.search === '?policy=') return response('<Error><Code>NoSuchBucketPolicy</Code></Error>', 404);
    assert.ok(url.pathname.startsWith(PREFIX)); const key = url.pathname.slice(PREFIX.length);
    assert.ok(key === KEY || key === part.key, 'vehicle or unrelated payload fetch');
    if (url.search === '?acl=') return values.has(key) ? response(acl()) : response('', 404);
    assert.equal(url.search, ''); return values.has(key) ? response(values.get(key)) : response('', 404);
  };
  const io = () => createEuropeHistoricalArchiveReader({environment, fetcher, clock: () => now,
    deadlineAt: now + 90000, pin});
  return {manifest, part, report, values, requests, overrides, pin, fetcher, io,
    run: async () => {const reader = io(); return {...await inspectEuropeHistoricalArchive({io: reader, pin, clock: () => now}), requests: reader.stats()};}};
}
function safe(report) {
  const serialized = JSON.stringify(report);
  for (const text of [PRIVATE, 'synthetic-private-etag', 'synthetic-owner', 'gzip-base64', 'payload', 'authorization'])
    assert.equal(serialized.includes(text), false, text);
  for (const field of ['providerRequests', 'siteRequests', 'hostRequests', 'storageWrites', 'storageListRequests',
    'storageHeadRequests', 'vehiclePayloadPartsRead', 'retries']) assert.equal(report[field], 0);
  for (const field of ['leaseAcquired', 'readerPinCreated', 'completeArchiveRestored', 'currentInventoryVerified',
    'new2015CoverageVerified', 'collectionStarted', 'publicationStarted']) assert.equal(report[field], false);
}

test('legacy pretty-printed report verifies both distinct hashes, keeps false historical complete flag and reads metadata only', async () => {
  const f = fixture(); assert.notEqual(f.manifest.reportDigest, f.manifest.files[0].sha256);
  const report = await f.run(); assert.equal(report.passed, true); assert.equal(report.status, 'available_manifest_report');
  assert.equal(report.availabilityScope, 'manifest_report_only'); assert.equal(report.manifestUnchanged, true);
  assert.equal(report.manifestAndReportAvailable, true); assert.equal(report.summary.totalObservations, 34382);
  assert.equal(report.summary.archiveCollectionCompleteFlag, false); assert.equal(report.summary.reportCompletedFlag, null);
  assert.equal(report.summary.sources[0].recordedErrors, 1); assert.equal(report.summary.files.count, 3);
  assert.equal(report.requests.totalGets, 8); assert.equal(report.requests.objectGets, 3);
  assert.equal(report.requests.bucketPrivacyGets, 2); assert.equal(report.requests.objectAclGets, 3);
  assert.deepEqual(f.requests.filter(url => !url.includes('?')), [PREFIX + KEY, PREFIX + f.part.key, PREFIX + KEY]); safe(report);
});

test('present observation date never replaces original November source time', async () => {
  const report = await fixture({now: Date.parse('2026-12-06T08:00:00.000Z')}).run();
  assert.equal(report.checkedAt, '2026-12-06T08:00:00.000Z');
  assert.equal(report.summary.sourceCompletedAt, '2026-11-16T14:56:41.207Z'); safe(report);
});

test('missing manifest404 is a completed absent observation, not an empty vehicle catalogue', async () => {
  const f = fixture(); f.values.delete(KEY); const report = await f.run();
  assert.equal(report.status, 'absent'); assert.equal(report.passed, true); assert.equal(report.completed, true);
  assert.equal(report.manifestAndReportAvailable, false); assert.equal(report.summary, null);
  assert.equal(f.requests.length, 4); safe(report);
});

test('foreign producers and changed pinned manifests stop before report payload reads', async () => {
  for (const mode of ['producer', 'hash']) {
    const f = fixture(); if (mode === 'producer') f.manifest.owner.revision = 'f'.repeat(40);
    else f.manifest.totalBytes++;
    const report = await f.run(); assert.equal(report.passed, false);
    assert.equal(report.errorCode, mode === 'producer' ? 'europe_archive_producer' : 'europe_archive_manifest_integrity');
    assert.equal(f.requests.length, 4); safe(report);
  }
});

test('native observer ignores any caller-provided replacement digest and remains pinned to the real archive', async () => {
  const f = fixture(); const report = await observeEuropeHistoricalArchive({environment, fetcher: f.fetcher,
    clock: () => NOW, pin: f.pin});
  assert.equal(report.passed, false); assert.equal(report.errorCode, 'europe_archive_manifest_integrity');
  assert.equal(f.requests.length, 4); safe(report);
});

test('report missing, malformed gzip/base64 and changed decompressed bytes fail without retry', async () => {
  for (const mode of ['missing', 'gzip', 'base64', 'bytes']) {
    const f = fixture(), value = f.values.get(f.part.key);
    if (mode === 'missing') f.values.delete(f.part.key);
    if (mode === 'gzip') value.payload = Buffer.from(PRIVATE).toString('base64');
    if (mode === 'base64') value.payload += '\n';
    if (mode === 'bytes') value.payload = gzipSync(Buffer.from(PRIVATE)).toString('base64');
    const report = await f.run(); assert.equal(report.passed, false); assert.equal(f.requests.length, 6);
    assert.match(report.errorCode, /^europe_archive_report_part_/); safe(report);
  }
});

test('file-byte and semantic report hashes are independently required', async () => {
  for (const mode of ['file', 'semantic']) {
    const f = fixture(); if (mode === 'file') f.manifest.files[0].sha256 = 'f'.repeat(64);
    else f.manifest.reportDigest = 'f'.repeat(64);
    f.pin.manifestSha256 = rawDigest(f.manifest);
    const report = await f.run(); assert.equal(report.passed, false);
    assert.equal(report.errorCode, mode === 'file' ? 'europe_archive_report_file_integrity' : 'europe_archive_report_semantic_integrity');
    safe(report);
  }
});

test('manifest content, ETag or size changed during the read cannot become available', async () => {
  for (const mode of ['digest', 'etag', 'missing']) {
    const f = fixture(); let calls = 0;
    f.overrides.set(PREFIX + KEY, () => {
      if (++calls === 1) return response(f.manifest);
      if (mode === 'missing') return response('', 404);
      return response(mode === 'digest' ? {...f.manifest, totalBytes: f.manifest.totalBytes + 1} : f.manifest,
        200, mode === 'etag' ? 'changed' : 'synthetic-private-etag');
    });
    const report = await f.run(); assert.equal(report.errorCode, 'europe_archive_manifest_changed');
    assert.equal(report.manifestAndReportAvailable, false); assert.equal(report.passed, false); safe(report);
  }
});

test('reader cannot fetch any unrelated root, vehicle parts, unbound report or duplicate report part', async () => {
  const f = fixture(), io = f.io();
  for (const key of [KEY.replace('/europe/', '/china/'), KEY + '?list-type=2',
    f.manifest.files[1].parts[0].key, f.part.key, 'catalog/manifest.json']) await assert.rejects(io.readJson(key), /read_scope/);
  assert.equal(f.requests.length, 0); await io.readJson(KEY); io.bindManifest(f.manifest);
  await io.readJson(f.part.key); const count = f.requests.length;
  await assert.rejects(io.readJson(f.part.key), /read_scope/);
  await assert.rejects(io.readJson(f.manifest.files[1].parts[0].key), /read_scope/);
  assert.throws(() => io.bindManifest(f.manifest), /manifest_rebind/); assert.equal(f.requests.length, count);
});

test('public bucket policy and foreign object ACL fail before unverified body bytes', async () => {
  for (const [target, body, expected] of [[BUCKET + '?acl=', '<public/>', 'europe_archive_bucket_acl'],
    [BUCKET + '?policy=', JSON.stringify({Version: '2012-10-17', Statement: [{Effect: 'Allow', Principal: '*'}]}), 'europe_archive_bucket_policy'],
    [PREFIX + KEY + '?acl=', acl('foreign'), 'europe_archive_object_acl']]) {
    const f = fixture(); f.overrides.set(target, () => response(body)); const report = await f.run();
    assert.equal(report.errorCode, expected); assert.equal(report.requests.objectGets, 0); safe(report);
  }
});

test('object appearing after missing ACL is rejected before reading its private body', async () => {
  const f = fixture(); let pulled = 0;
  f.overrides.set(PREFIX + KEY + '?acl=', () => response('', 404));
  f.overrides.set(PREFIX + KEY, () => ({status: 200, body: {cancel() {}, getReader() {pulled++; throw Error(PRIVATE);}}}));
  const report = await f.run(); assert.equal(report.passed, false); assert.equal(pulled, 0);
  assert.equal(f.requests.length, 4); safe(report);
});

test('transport errors, malformed JSON and oversized content are sanitized single attempts', async () => {
  for (const mode of ['http', 'error', 'json', 'size']) {
    const f = fixture(); f.overrides.set(PREFIX + KEY, () => {
      if (mode === 'http') return response(PRIVATE, 403);
      if (mode === 'error') throw Error(PRIVATE);
      if (mode === 'json') return response('{"private":"' + PRIVATE);
      return new Response(PRIVATE, {headers: {'content-length': String(4 * 1024 ** 2 + 1)}});
    });
    const report = await f.run(); assert.equal(report.passed, false); assert.equal(f.requests.length, 4); safe(report);
  }
});

test('missing credentials and foreign storage configuration fail before the first request', async () => {
  for (const changed of [{YC_OBJECT_STORAGE_ENDPOINT: 'https://foreign.invalid'}, {YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: ''}]) {
    let calls = 0; const report = await observeEuropeHistoricalArchive({environment: {...environment, ...changed},
      clock: () => NOW, fetcher: async () => {calls++; throw Error(PRIVATE);}});
    assert.equal(calls, 0); assert.equal(report.passed, false); safe(report);
  }
});

test('a report with foreign sources or a future source timestamp is not accepted as this historical snapshot', async () => {
  for (const mode of ['source', 'time']) {
    const f = fixture({mutateReport: report => {
      if (mode === 'source') report.sources[0].sourceId = 'private_other_source';
      else report.completedAt = '2027-01-01T00:00:00.000Z';
    }});
    const report = await f.run(); assert.equal(report.passed, false); assert.equal(report.summary, null); safe(report);
  }
});

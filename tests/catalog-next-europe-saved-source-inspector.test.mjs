import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {rawDigest} from '../scripts/lib/catalog-raw-provenance.mjs';
import {EUROPE_SAVED_ARCHIVE as PIN, EUROPE_ACCEPTED_GENERATION as GEN,
  createEuropeSavedSourceReader, inspectEuropeSavedSources, observeEuropeSavedSources} from '../scripts/catalog-next/europe-saved-source-inspector.mjs';

const PRIVATE = 'synthetic-private-seller-never-export', NOW = Date.parse('2026-12-06T08:00:00.000Z');
const SOURCE_AT = '2026-11-17T01:21:09.549Z', START = '2026-11-17T00:39:20.200Z';
const KEY = PIN.root + '/complete.json', PINKEY = 'catalog/raw-feed-pins/v1/nonjp-intake-europe-' + PIN.runId + '-1.json';
const GENERATION = 'catalog/generations/' + GEN.generationId, CHECKPOINT = GENERATION + '/publication-checkpoint.json';
const ORIGIN = 'https://s3.regru.cloud', BUCKET = '/avtocena-staging-8120751', PREFIX = BUCKET + '/migration-staging/full-20261011/';
const env = {YC_OBJECT_STORAGE_ENDPOINT: ORIGIN, YC_OBJECT_STORAGE_REGION: 'us-east-1',
  YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751', YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'SYNTHETIC', YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: PRIVATE};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const acl = (owner = 'synthetic-owner') => '<AccessControlPolicy><Owner><ID>' + owner + '</ID></Owner><AccessControlList><Grant>'
  + '<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>' + owner
  + '</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
function response(value, status = 200, etag = 'synthetic-private-etag') {
  const body = typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value);
  return new Response(body, {status, headers: {'content-length': String(Buffer.byteLength(body)), etag: '"' + etag + '"'}});
}
function fixture({mutateFiles, generation = false, pinState = 'ready', large = false} = {}) {
  const sources = ['mobile_de_open', 'autoscout_europe_open'];
  const offer = (sourceId, n) => ({id: hash(sourceId + ':' + n).slice(0, 24), sourceId, sourceOfferId: String(n), market: 'europe',
    updatedAt: SOURCE_AT, firstSeenAt: START, operational: {sourcePublishedAt: '2026-11-01T00:00:00.000Z', raw: PRIVATE},
    seller: PRIVATE, ...(large && n === 1 ? {description: '🙂'.repeat(550000)} : {})});
  const report = {version: 1, market: 'europe', mode: 'source_observations', startedAt: START, completedAt: SOURCE_AT,
    qualityStatus: 'configured_routes_finished', partialSources: [], privateNote: PRIVATE,
    sources: sources.map(sourceId => ({sourceId, pages: 1, listingRows: 2, observations: 2, detailAttempts: 2,
      duplicates: 0, normalizationFailures: 0, outsideAge: 0, withdrawn: 0, initialCursor: null, cursor: null, stopReason: 'source_finished'}))};
  const files = new Map([['report.json', Buffer.from(JSON.stringify(report, null, 2))]]);
  for (const sourceId of sources) {
    files.set('raw-' + sourceId + '-000001.jsonl', Buffer.from(JSON.stringify({version: 1, kind: 'source_page', sourceId,
      observedAt: START, cursor: null, nextCursor: null, items: [{privateNote: PRIVATE}, {privateNote: PRIVATE}]}) + '\n'));
    files.set(sourceId + '-000001.jsonl', Buffer.from([1, 2].flatMap(n => ['listing', 'detail'].map(stage =>
      JSON.stringify({version: 1, stage, publicationReady: false, offer: offer(sourceId, n)}))).join('\n') + '\n'));
  }
  mutateFiles?.(files, report);
  const values = new Map(), manifestFiles = [];
  for (const [name, bytes] of files) {
    const parts = [];
    for (let offset = 0, i = 0; offset < bytes.length; offset += 2 * 1024 ** 2, i++) {
      const chunk = bytes.subarray(offset, offset + 2 * 1024 ** 2), sha256 = hash(chunk);
      const key = PIN.root + '/files/' + name + '/' + i + '-' + sha256 + '.json';
      parts.push({key, sha256, bytes: chunk.length});
      values.set(key, {version: 1, encoding: 'gzip-base64', bytes: chunk.length, sha256, payload: gzipSync(chunk).toString('base64')});
    }
    manifestFiles.push({name, bytes: bytes.length, sha256: hash(bytes), parts});
  }
  const parsedReport = JSON.parse(files.get('report.json'));
  const manifest = {version: 1, kind: 'nonjp-intake', market: 'europe',
    owner: {runId: PIN.runId, attempt: PIN.attempt, revision: PIN.sourceSha}, files: manifestFiles,
    reportDigest: rawDigest(parsedReport), totalBytes: manifestFiles.reduce((n, file) => n + file.bytes, 0),
    collection: {complete: false, qualityStatus: 'configured_routes_finished'}};
  const pin = {...PIN, manifestSha256: rawDigest(manifest)}; values.set(KEY, manifest);
  if (pinState) values.set(PINKEY, {version: 1, operationId: 'nonjp-intake-europe-' + PIN.runId + '-1', owner: manifest.owner,
    state: pinState, createdAt: SOURCE_AT, updatedAt: SOURCE_AT, readyAt: SOURCE_AT, releasePolicy: 'published_generation_references',
    references: [{kind: 'nonjp-intake', root: PIN.root, sha256: pin.manifestSha256}],
    ...(pinState === 'abandoned' ? {terminalAt: SOURCE_AT, reason: 'historical_failure'} : {})});
  if (generation) {
    const rows = []; let id = 0;
    for (const [sourceId, count] of Object.entries(GEN.sourceCounts)) for (let i = 0; i < count; i++) rows.push({
      id: hash(sourceId + ':accepted-' + id++).slice(0, 24), sourceId, sourceOfferId: String(id), market: 'europe',
      updatedAt: '2026-11-04T23:07:48.772Z', firstSeenAt: '2026-11-01T00:00:00.000Z',
      operational: {sourcePublishedAt: '2026-11-01T00:00:00.000Z'}, seller: PRIVATE});
    const chunks = [];
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = 'chunk-' + String(chunks.length + 1).padStart(4, '0'); chunks.push(chunk);
      values.set(GENERATION + '/offers/europe/' + chunk + '.json', rows.slice(i, i + 500));
    }
    values.set(CHECKPOINT, {version: 1, generationId: GEN.generationId, producerRevision: GEN.sourceSha,
      stage: 'read_models_verified', updatedAt: GEN.publishedAt, manifest: {version: 2, generationId: GEN.generationId,
        updatedAt: GEN.publishedAt, markets: {europe: {count: GEN.count, chunks, updatedAt: GEN.publishedAt},
          japan: {count: 999999, chunks: ['never-read'], updatedAt: GEN.publishedAt}}}});
  }
  const requests = [], overrides = new Map();
  const fetcher = async (input, options) => {
    const url = new URL(input); assert.equal(url.origin, ORIGIN); assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error'); assert.equal(options.credentials, 'omit'); assert.equal(options.body, undefined);
    assert.equal(options.headers['accept-encoding'], 'identity');
    requests.push(url.pathname + url.search);
    if (overrides.has(url.pathname + url.search)) return overrides.get(url.pathname + url.search)(options);
    if (url.pathname === BUCKET && url.search === '?acl=') return response(acl());
    if (url.pathname === BUCKET && url.search === '?policy=') return response('<Error><Code>NoSuchBucketPolicy</Code></Error>', 404);
    assert.ok(url.pathname.startsWith(PREFIX)); const key = url.pathname.slice(PREFIX.length);
    assert.ok(key === KEY || key === PINKEY || key === CHECKPOINT || key.startsWith(PIN.root + '/files/')
      || key.startsWith(GENERATION + '/offers/europe/'), 'unexpected unrelated read');
    if (url.search === '?acl=') return values.has(key) ? response(acl()) : response('', 404);
    assert.equal(url.search, ''); return values.has(key) ? response(values.get(key)) : response('', 404);
  };
  const storage = () => createEuropeSavedSourceReader({environment: env, fetcher, clock: () => NOW, deadlineAt: NOW + 2100000, pin});
  return {values, manifest, pin, report: parsedReport, requests, overrides, fetcher, storage,
    run: options => inspectEuropeSavedSources({storage: storage(), pin, clock: () => NOW, ...options})};
}
function safe(report) {
  const text = JSON.stringify(report);
  for (const forbidden of [PRIVATE, 'synthetic-private-etag', 'synthetic-owner', 'gzip-base64', 'authorization', 'accepted-'])
    assert.equal(text.includes(forbidden), false, forbidden);
  for (const name of ['providerRequests', 'sourceRequests', 'officialFxRequests', 'hostRequests', 'siteRequests',
    'storageWrites', 'stateWrites', 'storageListRequests', 'storageHeadRequests', 'retries']) assert.equal(report[name], 0);
  for (const name of ['leaseAcquired', 'readerPinCreated', 'collectionStarted', 'publicationStarted',
    'currentSourceFreshnessVerified', 'complete2015CoverageVerified', 'withdrawalAuthority', 'publicationAuthority',
    'legacyRestoreAuthorized']) assert.equal(report[name], false);
}

test('all exact archive parts are decoded and hashed; revisions differ from unique offers and old dates remain old', async () => {
  const f = fixture(), report = await f.run(); safe(report);
  assert.equal(report.passed, true); assert.equal(report.archive.completeArchiveVerified, true);
  assert.equal(report.archive.archiveCollectionCompleteFlag, false); assert.equal(report.archive.reportCompletedFlag, null);
  assert.equal(report.archive.sourceObservedAt, SOURCE_AT); assert.equal(report.checkedAt, '2026-12-06T08:00:00.000Z');
  assert.deepEqual(report.archive.providerCounts, {mobile_de_open: 2, autoscout_europe_open: 2});
  assert.equal(report.archive.decodedBytes, f.manifest.totalBytes); assert.equal(report.archive.parts, 5);
  assert.equal(report.archive.producerPin.reusableUnderLegacyPin, true);
  for (const row of report.archive.providers) {
    assert.equal(row.uniqueOffers, 2); assert.equal(row.observationRevisions, 4); assert.equal(row.rawPages, 1);
    assert.equal(row.originalOfferDates.updatedAt.max, SOURCE_AT); assert.equal(row.originalOfferDates.sourceObservedAt.known, 0);
    assert.equal(row.originalOfferDates.sourceObservedAt.missing, 2);
  }
  assert.equal(report.acceptedGeneration.status, 'checkpoint_absent'); assert.equal(report.acceptedGeneration.providerCounts, null);
  const reads = f.requests.filter(url => !url.includes('?'));
  for (const part of f.manifest.files.flatMap(file => file.parts)) assert.equal(reads.filter(url => url === PREFIX + part.key).length, 1);
});

test('multi-part JSONL and split UTF-8 rows verify without materializing the whole archive', async () => {
  const f = fixture({large: true}), report = await f.run(); safe(report);
  assert.equal(report.passed, true); assert.ok(report.archive.parts > f.manifest.files.length);
  assert.equal(report.archive.decodedBytes, f.manifest.totalBytes);
});

test('a missing historical producer pin stays absent and does not acquire or invent a handoff', async () => {
  for (const pinState of [null, 'abandoned']) {
    const report = await fixture({pinState}).run(); safe(report); assert.equal(report.archive.completeArchiveVerified, true);
    assert.equal(report.archive.producerPin.reusableUnderLegacyPin, false);
    assert.equal(report.archive.producerPin.availability, pinState ? 'present' : 'absent');
    assert.equal(report.archive.legacyRestoreAuthorized, false);
    assert.equal(report.archive.restoreCandidateMeaning, 'verified_saved_bytes_only');
  }
});

test('missing archive404 is separate from an empty inventory and generation inspection still runs', async () => {
  const f = fixture(); f.values.delete(KEY); const report = await f.run(); safe(report);
  assert.equal(report.passed, true); assert.equal(report.archive.status, 'manifest_absent');
  assert.equal(report.archive.restoreCandidate, false); assert.equal(report.archive.providerCounts, null);
  assert.equal(report.acceptedGeneration.status, 'checkpoint_absent');
});

test('manifest ownership and pinned hash must verify before any vehicle payload', async () => {
  for (const kind of ['owner', 'hash']) {
    const f = fixture(); if (kind === 'owner') f.manifest.owner.revision = 'f'.repeat(40); else f.manifest.totalBytes++;
    const report = await f.run(); safe(report); assert.equal(report.archive.restoreCandidate, false);
    assert.match(report.archive.errorCode, /archive_(producer|manifest_integrity)/);
    assert.equal(f.requests.some(url => url.startsWith(PREFIX + PIN.root + '/files/')), false);
  }
});

test('part404, invalid base64, gzip and changed raw bytes are failures, never empty successful candidates', async () => {
  for (const mode of ['missing', 'base64', 'gzip', 'hash']) {
    const f = fixture(), part = f.manifest.files.find(file => file.name.startsWith('mobile_de')).parts[0];
    const value = f.values.get(part.key);
    if (mode === 'missing') f.values.delete(part.key);
    if (mode === 'base64') value.payload += '\n';
    if (mode === 'gzip') value.payload = Buffer.from(PRIVATE).toString('base64');
    if (mode === 'hash') value.payload = gzipSync(Buffer.from(PRIVATE)).toString('base64');
    const report = await f.run(); safe(report); assert.equal(report.passed, false); assert.equal(report.archive.status, 'failed');
    assert.equal(report.archive.providerCounts, null); assert.match(report.archive.errorCode, /(?:archive_part_missing|part_base64|part_integrity)$/);
  }
});

test('file checksum, report semantic digest and content-addressed file scope remain independent checks', async () => {
  for (const mode of ['file', 'semantic', 'scope']) {
    const f = fixture();
    if (mode === 'file') f.manifest.files.find(file => file.name.startsWith('mobile_de')).sha256 = 'e'.repeat(64);
    if (mode === 'semantic') f.manifest.reportDigest = 'e'.repeat(64);
    if (mode === 'scope') {
      const file = f.manifest.files.find(file => file.name.startsWith('mobile_de')); file.name = 'georgia-000001.jsonl';
      file.parts[0].key = PIN.root + '/files/' + file.name + '/0-' + file.parts[0].sha256 + '.json';
    }
    f.pin.manifestSha256 = rawDigest(f.manifest); const report = await f.run(); safe(report);
    assert.equal(report.archive.status, 'failed'); assert.match(report.archive.errorCode, /(?:archive_file_integrity|report_integrity|archive_file_scope)$/);
  }
});

test('unique source counts, listing/detail order, raw cursors and complete JSONL are verified from decoded bytes', async () => {
  for (const mode of ['count', 'duplicate', 'cursor', 'truncated', 'foreign']) {
    const f = fixture({mutateFiles(files, report) {
      const name = 'mobile_de_open-000001.jsonl';
      if (mode === 'count') {report.sources[0].observations++; files.set('report.json', Buffer.from(JSON.stringify(report, null, 2)));}
      if (mode === 'duplicate') files.set(name, Buffer.concat([files.get(name), files.get(name)]));
      if (mode === 'truncated') files.set(name, files.get(name).subarray(0, -1));
      if (mode === 'foreign') files.set(name, Buffer.from(files.get(name).toString().replace('"market":"europe"', '"market":"georgia"')));
      if (mode === 'cursor') {
        const raw = 'raw-mobile_de_open-000001.jsonl'; files.set(raw, Buffer.from(files.get(raw).toString().replace('"cursor":null', '"cursor":"unexpected"')));
      }
    }});
    const report = await f.run(); safe(report); assert.equal(report.archive.status, 'failed');
    assert.match(report.archive.errorCode, /(?:archive_counts|observation_revision|raw_page|jsonl_truncated|offer_identity)$/);
  }
});

test('manifest and producer pin must remain byte- and ETag-stable after full archive verification', async () => {
  for (const key of [KEY, PINKEY]) {
    const f = fixture(); let calls = 0;
    f.overrides.set(PREFIX + key, () => response(f.values.get(key), 200, ++calls === 1 ? 'first' : 'changed'));
    const report = await f.run(); safe(report); assert.equal(report.archive.status, 'failed');
    assert.match(report.archive.errorCode, /(?:archive_manifest_changed|producer_pin_changed)$/);
  }
});

test('accepted generation65 verifies all38964 rows, exact provider counts and all78 chunks twice, excluding siblings', async () => {
  const f = fixture({generation: true}), report = await f.run(); safe(report);
  assert.equal(report.passed, true); assert.equal(report.acceptedGeneration.restoreCandidate, true);
  assert.equal(report.acceptedGeneration.count, GEN.count); assert.equal(report.acceptedGeneration.chunks, 78);
  assert.deepEqual(report.acceptedGeneration.providerCounts, GEN.sourceCounts);
  assert.equal(report.acceptedGeneration.historicalPublishedAt, GEN.publishedAt);
  assert.equal(report.acceptedGeneration.historicalByteIdentityVerified, false);
  assert.equal(report.acceptedGeneration.legacyRestoreAuthorized, false);
  for (const row of report.acceptedGeneration.providers) assert.equal(row.originalOfferDates.updatedAt.max, '2026-11-04T23:07:48.772Z');
  for (let i = 1; i <= 78; i++) assert.equal(f.requests.filter(url => url === PREFIX + GENERATION + '/offers/europe/chunk-'
    + String(i).padStart(4, '0') + '.json').length, 2);
  assert.equal(f.requests.some(url => url.includes('/japan/')), false);
});

test('generation checkpoint cannot substitute another producer, stage, market, arbitrary chunk path or count', async () => {
  for (const mode of ['producer', 'stage', 'count', 'path', 'future']) {
    const f = fixture({generation: true}), checkpoint = f.values.get(CHECKPOINT);
    if (mode === 'producer') checkpoint.producerRevision = 'a'.repeat(40);
    if (mode === 'stage') checkpoint.stage = 'generation_indexes_ready';
    if (mode === 'count') checkpoint.manifest.markets.europe.count--;
    if (mode === 'path') checkpoint.manifest.markets.europe.chunks[0] = '../georgia/chunk-0001';
    if (mode === 'future') checkpoint.manifest.markets.europe.updatedAt = '2026-12-06T08:00:00.000Z';
    const report = await f.run(); safe(report); assert.equal(report.acceptedGeneration.status, 'failed');
    assert.equal(f.requests.some(url => url.includes('/offers/')), false);
  }
});

test('missing, duplicated, wrong-provider and changed generation chunks cannot become accepted restore candidates', async () => {
  for (const mode of ['missing', 'duplicate', 'provider', 'changed']) {
    const f = fixture({generation: true}), key = GENERATION + '/offers/europe/chunk-0001.json';
    if (mode === 'missing') f.values.delete(key);
    if (mode === 'duplicate') f.values.get(key)[1] = f.values.get(key)[0];
    if (mode === 'provider') f.values.get(key)[0].sourceId = 'autopapa_georgia_open';
    if (mode === 'changed') {let calls = 0; f.overrides.set(PREFIX + key, () => response(f.values.get(key), 200, ++calls === 1 ? 'first' : 'changed'));}
    const report = await f.run(); safe(report); assert.equal(report.acceptedGeneration.status, 'failed');
    assert.equal(report.acceptedGeneration.restoreCandidate, false); assert.equal(report.acceptedGeneration.providerCounts, null);
  }
});

test('reader denies unbound, foreign, repeated and non-private reads before unapproved payload access', async () => {
  const f = fixture(), storage = f.storage(), part = f.manifest.files[0].parts[0].key;
  for (const key of [part, KEY.replace('/europe/', '/georgia/'), 'catalog/manifest.json', CHECKPOINT + '?list-type=2',
    GENERATION + '/offers/europe/chunk-0001.json', 'https://mobile.de/']) await assert.rejects(storage.read(key), /read_scope/);
  assert.equal(f.requests.length, 0); await storage.assertPrivateBucket(); await storage.read(KEY); storage.bindArchive(f.manifest);
  await storage.read(part); await assert.rejects(storage.read(part), /read_scope/); assert.throws(() => storage.bindArchive(f.manifest), /archive_rebind/);
  assert.equal(storage.writeJson, undefined); assert.equal(storage.list, undefined); assert.equal(storage.delete, undefined);
});

test('private bucket, object ACL and final privacy changes fail closed without leaking details', async () => {
  for (const mode of ['bucket', 'policy', 'object', 'final']) {
    const f = fixture();
    if (mode === 'bucket') f.overrides.set(BUCKET + '?acl=', () => response('<public/>'));
    if (mode === 'policy') f.overrides.set(BUCKET + '?policy=', () => response({Version: '2012-10-17', Statement: [{Effect: 'Allow', Principal: '*'}]}));
    if (mode === 'object') f.overrides.set(PREFIX + KEY + '?acl=', () => response(acl('foreign')));
    if (mode === 'final') {let calls = 0; f.overrides.set(BUCKET + '?acl=', () => response(acl(++calls === 1 ? 'synthetic-owner' : 'changed')));}
    const report = await f.run(); safe(report); assert.equal(report.passed, false);
    if (mode === 'final') assert.equal(report.archive.restoreCandidate, false);
    else assert.equal(f.requests.some(url => url === PREFIX + KEY), false);
  }
});

test('404 changing to200 after missing ACL is not read or treated as empty', async () => {
  const f = fixture(); f.overrides.set(PREFIX + KEY + '?acl=', () => response('', 404));
  const report = await f.run(); safe(report); assert.equal(report.archive.errorCode, 'europe_saved_absence_changed');
  assert.equal(report.archive.providerCounts, null);
});

test('source authority is checked before I/O, latches failure and does not continue into the other candidate', async () => {
  const f = fixture(); let checks = 0;
  const report = await f.run({assertAuthority: async () => {if (++checks === 4) throw Error('readonly_invocation_git_unverified');}});
  safe(report); assert.equal(report.passed, false); assert.equal(report.errorCode, 'readonly_invocation_git_unverified');
  assert.equal(f.requests.some(url => url.startsWith(PREFIX + GENERATION)), false);
  const empty = fixture(); const denied = await empty.run({assertAuthority: async () => false});
  assert.equal(denied.errorCode, 'europe_saved_authority'); assert.equal(empty.requests.length, 0);
});

test('native observation ignores a synthetic manifest digest supplied by its caller', async () => {
  const f = fixture(); const report = await observeEuropeSavedSources({environment: env, fetcher: f.fetcher, clock: () => NOW, pin: f.pin});
  safe(report); assert.equal(report.archive.errorCode, 'europe_saved_archive_manifest_integrity');
  assert.equal(f.requests.some(url => url.startsWith(PREFIX + PIN.root + '/files/')), false);
});

test('deadline cancels a hanging GET and neither retries nor reports zero inventory', async () => {
  const f = fixture(), controller = new AbortController();
  const fetcher = async () => new Promise(() => {});
  const storage = createEuropeSavedSourceReader({environment: env, fetcher, signal: controller.signal, clock: () => NOW, deadlineAt: NOW + 10000});
  const pending = inspectEuropeSavedSources({storage, pin: f.pin, clock: () => NOW});
  setTimeout(() => controller.abort(), 10); const report = await pending; safe(report);
  assert.equal(report.errorCode, 'europe_saved_deadline'); assert.equal(report.requests.requests, 1); assert.equal(report.archive, null);
});

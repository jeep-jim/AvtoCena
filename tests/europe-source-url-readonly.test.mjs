import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {EUROPE_URL_SOURCE_REFERENCE as PIN, EUROPE_URL_DIAGNOSTIC_LIMITS as LIMIT,
  EUROPE_URL_DIAGNOSTIC_REPORT, checkedEuropeUrlArchiveReceipt, createEuropeUrlRequestGuard,
  classifyEuropeSourceUrl, scanEuropeRestoredSource, observeEuropeSourceUrls}
  from '../scripts/europe-source-url-readonly.mjs';
import {createEuropeSourceDiskCapture} from '../scripts/catalog-next/europe-source-disk.mjs';
import {collectEuropeSource} from '../scripts/catalog-next/europe-intake.mjs';
import {saveEuropeSourceArchive, europeSourceArchiveKey} from '../scripts/catalog-next/europe-source-archive.mjs';
import {restoreEuropeCompleteSource} from '../scripts/catalog-next/europe-source-reuse.mjs';

const CANARY = 'SYNTHETIC_PRIVATE_URL_ID_QUERY_CREDENTIAL_PAYLOAD';
const AT = '2026-12-09T06:42:00.000Z', clock = () => Date.parse(AT), hash = bytes => createHash('sha256').update(bytes).digest('hex');
const environment = {YC_OBJECT_STORAGE_ENDPOINT: 'https://s3.regru.cloud', YC_OBJECT_STORAGE_REGION: 'us-east-1',
  YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751', YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'synthetic-key', YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: CANARY};
const ORIGIN = environment.YC_OBJECT_STORAGE_ENDPOINT, BUCKET = '/avtocena-staging-8120751';
const PREFIX = BUCKET + '/migration-staging/full-20261011/', KEY = europeSourceArchiveKey(PIN.identity);
const acl = () => '<AccessControlPolicy><Owner><ID>' + CANARY + '</ID></Owner><AccessControlList><Grant>'
  + '<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>' + CANARY + '</ID></Grantee>'
  + '<Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const row = (id, extra = {}) => ({inner_id: id, data: {inner_id: id, currency: 'EUR', price_eur: 12000,
  url: 'https://suchen.mobile.de/auto-inserat/synthetic/' + id + '.html', year: 1900, horse_power: 900,
  image_urls: '[]', ...extra}});
let directory, archive, reference, restored, objects;

before(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'europe-url-readonly-'));
  const capture = await createEuropeSourceDiskCapture({identity: PIN.identity, directory: path.join(directory, 'producer'), now: () => AT});
  const rows = Array.from({length: 1200}, (_, i) => row(String(900000000 + i), {privatePayload: CANARY + 'x'.repeat(8000)}));
  rows[0].data.url = ''; rows[0].data.price_eur = null;
  rows[1089].data.url = rows[1089].data.url.replace('/auto-inserat/', '/lkw-inserat/');
  rows[1109].data.url = rows[1109].data.url.replace('/auto-inserat/', '/synthetic-unspecified-section/');
  rows[1102].data.url += '#' + CANARY;
  rows[1116].data.url = rows[1116].data.url.replace('suchen.mobile.de', 'www.mobile.de');
  rows[1152].data.url = rows[1152].data.url.replace('/auto-inserat/', '/lkw-inserat/');
  rows[1152].data.currency = 'GBP';
  rows[1198].data.inner_id = '1';
  rows[1199].data.currency = CANARY;
  const summary = await collectEuropeSource({identity: PIN.identity, storage: capture.storage,
    request: async ({params: {page}}) => ({result: rows.slice((page - 1) * 20, page * 20), meta: {page, next_page: page < 60 ? page + 1 : null}}),
    assertEnabled: async () => true, now: () => AT, deadlineAt: '2026-12-09T07:00:00.000Z'});
  const local = await capture.seal(summary); objects = new Map();
  archive = await saveEuropeSourceArchive({identity: PIN.identity, local, assertAuthority: async () => true, clock: () => AT,
    storage: {read: async key => objects.get(key) ?? null,
      create: async (key, body) => {assert.equal(objects.has(key), false); objects.set(key, Buffer.from(body));},
      list: async prefix => [...objects.keys()].filter(key => key.startsWith(prefix))}});
  reference = {...PIN, archiveReceiptSha256: archive.receiptSha256, pages: summary.pages, count: summary.count};
  const before = [...objects].map(([key, value]) => [key, hash(value)]);
  restored = await restoreEuropeCompleteSource({reference, outputDirectory: path.join(directory, 'restored'),
    assertAuthority: async () => true, clock: () => AT, deadlineAt: '2026-12-09T07:00:00.000Z',
    storage: {read: async key => objects.get(key) ?? null,
      get create() {assert.fail('diagnostic cannot write source');}, get list() {assert.fail('diagnostic cannot list source');}}});
  assert.deepEqual([...objects].map(([key, value]) => [key, hash(value)]), before);
  assert.ok(archive.receipt.parts.length > 1, 'real archive crosses an 8 MiB boundary');
});
after(async () => {if (directory) await fs.rm(directory, {recursive: true, force: true});});

function noPrivate(value) {
  const text = JSON.stringify(value);
  for (const forbidden of [CANARY, '900001102', 'https://', '?id=', '/source/', '/auto-inserat/', 'privatePayload', 'etag', 'nonce'])
    assert.equal(text.toLowerCase().includes(forbidden.toLowerCase()), false, forbidden);
  assert.ok(Buffer.byteLength(text) < LIMIT.reportBytes);
}
const options = () => ({method: 'GET', redirect: 'error', signal: AbortSignal.timeout(1000)});

test('fixed production reference is exact and exposes no selectable provider, source owner or receipt input', () => {
  assert.equal(PIN.identity.runId, '48237367830'); assert.equal(PIN.identity.attempt, '1');
  assert.equal(PIN.identity.producerSha, 'f2ddb2624001554a96ee15605cdfc8d5863961e9');
  assert.equal(PIN.archiveReceiptSha256, '897320d02861a5c5d8ff534dc093250e1bd74edd1da1e3aa02a359cf5dc56fbd');
  assert.equal(PIN.pages, 5357); assert.equal(PIN.count, 107121); assert.ok(Object.isFrozen(PIN));
  assert.equal(EUROPE_URL_DIAGNOSTIC_REPORT, 'europe-source-url-readonly.json');
  assert.equal(LIMIT.workMs, 15 * 60000); assert.equal(LIMIT.requestMs, 20000);
});

test('pure receipt verification reuses exact source bindings and rejects changed identity, totals, bytes or parts', async t => {
  const raw = objects.get(KEY), checked = checkedEuropeUrlArchiveReceipt(raw, reference);
  assert.equal(checked.sourceReceiptSha256, restored.sourceReceiptSha256);
  assert.throws(() => checkedEuropeUrlArchiveReceipt(raw), /^Error: europe_source_url_observation_failed$/);
  for (const [name, mutate] of Object.entries({
    identity: value => {value.identity.producerSha = 'a'.repeat(40);},
    scope: value => {value.identity.scope.minimumYear = 2022;},
    sourceHash: value => {value.sourceReceiptSha256 = 'a'.repeat(64);},
    fileHash: value => {value.files.find(file => file.name === 'complete.json').sha256 = 'a'.repeat(64);},
    offset: value => {value.files[1].offset++;},
    partKey: value => {value.parts[0].key += '/foreign';},
    partSize: value => {value.parts[0].rawBytes++;},
    rawTotal: value => {value.rawBytes++;},
    storedTotal: value => {value.storedBytes++;},
  })) await t.test(name, () => {
    const value = JSON.parse(raw); mutate(value); const changed = Buffer.from(JSON.stringify(value) + '\n');
    assert.throws(() => checkedEuropeUrlArchiveReceipt(changed, {...reference, archiveReceiptSha256: hash(changed)}),
      /^Error: europe_source_url_observation_failed$/);
  });
  for (const changed of [{...reference, count: reference.count + 1}, {...reference, pages: reference.pages + 1}])
    assert.throws(() => checkedEuropeUrlArchiveReceipt(raw, changed), /^Error: europe_source_url_observation_failed$/);
});

test('actual normalizer scans every restored row and emits the exact 64-row window before later currency/identity failures', async () => {
  const windows = [], result = await scanEuropeRestoredSource({restored, clock, onWindow: window => windows.push(window)});
  assert.equal(result.all.rows, 1200); assert.equal(result.all.normalizedRows, 1195); assert.equal(result.all.rejectedRows, 5);
  assert.deepEqual(result.all.errors, {source_url: 2, currency: 2, identity: 1, observed_at: 0, other: 0});
  assert.equal(result.normalizationPassed, false); assert.equal(result.all.firstFailureOrdinal, 1103);
  assert.equal(result.all.firstSourceUrlFailureOrdinal, 1103); assert.equal(windows.length, 1);
  assert.deepEqual(windows[0], result.window); assert.equal(result.window.rows, 64); assert.equal(result.window.rejectedRows, 2);
  assert.equal(result.window.errors.currency, 0); assert.equal(result.window.firstSourceUrlFailureOrdinal, 1103);
  assert.equal(result.window.sourceUrlShapes[0].shape.hostname, 'suchen.mobile.de');
  assert.equal(result.window.sourceUrlShapes[0].shape.path, 'auto_inserat');
  assert.equal(result.window.sourceUrlShapes[0].shape.pathIdMatches, true);
  assert.equal(result.window.sourceUrlShapes[0].shape.hashPresent, true);
  assert.equal(result.window.sourceUrlShapes[1].shape.hostname, 'www.mobile.de');
  assert.deepEqual(result.all.currencyErrors, [{currency: 'GBP', rows: 1}, {currency: 'other', rows: 1}]);
  noPrivate(result); noPrivate(windows);
});

test('a fully valid source reports every row, including old, unknown and unpriced rows, without admission filtering', async () => {
  const capture = await createEuropeSourceDiskCapture({identity: PIN.identity, directory: path.join(directory, 'valid'), now: () => AT});
  const rows = [row('810000001', {year: 1900, horse_power: 900}),
    row('810000002', {year: null, price_eur: null, image_urls: '[]'}), row('810000003', {url: ''})];
  const summary = await collectEuropeSource({identity: PIN.identity, storage: capture.storage,
    request: async () => ({result: rows, meta: {page: 1, next_page: null}}), assertEnabled: async () => true,
    now: () => AT, deadlineAt: '2026-12-09T07:00:00.000Z'});
  const local = await capture.seal(summary), windows = [];
  const result = await scanEuropeRestoredSource({restored: {identity: PIN.identity, local, summary}, clock,
    onWindow: window => windows.push(window)});
  assert.equal(result.all.rows, 3); assert.equal(result.all.normalizedRows, 3); assert.equal(result.all.rejectedRows, 0);
  assert.equal(result.all.firstFailureOrdinal, null); assert.equal(result.normalizationPassed, true);
  assert.deepEqual(result.all.sourceUrlShapes, []); assert.deepEqual(result.all.currencyErrors, []);
  assert.equal(result.window.rows, 0); assert.deepEqual(windows, [result.window]); noPrivate(result);
});

test('the scan never interprets an unverified local page or changed descriptor as valid diagnostic evidence', async () => {
  const filename = path.join(restored.local.directory, 'pages/1.json'), original = await fs.readFile(filename);
  await fs.chmod(filename, 0o600); await fs.writeFile(filename, Buffer.from(CANARY));
  try {
    let emitted = false;
    await assert.rejects(() => scanEuropeRestoredSource({restored, clock, onWindow: () => {emitted = true;}}));
    assert.equal(emitted, false);
  } finally {await fs.writeFile(filename, original); await fs.chmod(filename, 0o400);}
  await assert.rejects(() => scanEuropeRestoredSource({restored: {...restored,
    local: {...restored.local, sha256: '0'.repeat(64)}}, clock}));
});

test('safe URL classification emits only known hosts/path categories and identity flags', () => {
  for (const url of ['https://' + CANARY + '.invalid/' + CANARY + '?id=' + CANARY,
    'https://' + CANARY + ':secret@suchen.mobile.de:444/auto-inserat/' + CANARY + '/11.html#' + CANARY,
    'javascript:' + CANARY, CANARY, '', null]) {
    const result = classifyEuropeSourceUrl(row('11', {url})); noPrivate(result);
    assert.equal(result.identityMatches, true);
    assert.ok(['missing', 'suchen.mobile.de', 'www.mobile.de', 'mobile.de', 'm.mobile.de', 'other'].includes(result.hostname));
  }
  const detail = classifyEuropeSourceUrl(row('11', {url: 'https://suchen.mobile.de/fahrzeuge/details.html?id=11&id=22'}));
  assert.equal(detail.path, 'fahrzeuge_details_html'); assert.equal(detail.queryIdMatches, true); assert.equal(detail.queryIdCount, 'multiple');
});

test('GET-only transport denies every nonfixed source, unverified part, provider, state and mutation before network access', async t => {
  const denied = [
    ['PUT', ORIGIN + PREFIX + KEY], ['POST', ORIGIN + BUCKET + '?delete='], ['HEAD', ORIGIN + PREFIX + KEY],
    ['GET', ORIGIN + BUCKET + '?list-type=2'], ['GET', ORIGIN + PREFIX + KEY + '?versionId=other'],
    ['GET', ORIGIN + PREFIX + KEY.replace('/1/', '/2/')],
    ['GET', ORIGIN + PREFIX + KEY.replace('PACKED_COMPLETE.json', 'packed/0.gz')],
    ['GET', ORIGIN + PREFIX + 'catalog/market-rebuild/v1/europe/accepted.json'],
    ['GET', ORIGIN + PREFIX + 'catalog/market-rebuild/v1/europe/lease.json'],
    ['GET', 'https://api2.auto-api.com/api/v3/mobilede/offers'],
    ['GET', 'https://foreign.invalid' + PREFIX + KEY],
  ];
  for (const [method, url] of denied) await t.test(method + ' blocked target', async () => {
    let calls = 0; const guard = createEuropeUrlRequestGuard({clock, deadlineAt: clock() + LIMIT.workMs,
      fetcher: async () => {calls++; return new Response('');}});
    await assert.rejects(() => guard.fetch(url, {...options(), method}), /^Error: europe_source_url_observation_failed$/);
    assert.equal(calls, 0); assert.equal(guard.counts().gets, 0);
  });
});

test('failed receipt pin does not authorize even a syntactically matching archive part', async () => {
  let calls = 0; const guard = createEuropeUrlRequestGuard({clock, deadlineAt: clock() + LIMIT.workMs,
    fetcher: async () => {calls++; return new Response('');}});
  assert.throws(() => guard.authorizeReceipt(objects.get(KEY)), /^Error: europe_source_url_observation_failed$/);
  await assert.rejects(() => guard.fetch(ORIGIN + PREFIX + archive.receipt.parts[0].key, options()));
  assert.equal(calls, 0);
});

test('allowed private metadata/receipt GETs retain redirect, credentials, total budget and sanitized transport checks', async () => {
  let time = clock(); const calls = [];
  const guard = createEuropeUrlRequestGuard({clock: () => time, deadlineAt: time + LIMIT.workMs,
    fetcher: async (url, opts) => {calls.push(opts); return new Response('', {headers: {etag: CANARY}});}});
  await guard.fetch(ORIGIN + BUCKET + '?acl=', options()); await guard.fetch(ORIGIN + BUCKET + '?policy=', options());
  await guard.fetch(ORIGIN + PREFIX + KEY + '?acl=', options()); await guard.fetch(ORIGIN + PREFIX + KEY, options());
  assert.deepEqual(guard.counts(), {gets: 4, bucketPrivacyGets: 2, objectAclGets: 1, receiptGets: 1, partGets: 0});
  assert.ok(calls.every(opts => opts.credentials === 'omit' && opts.redirect === 'error' && opts.signal));
  for (const changed of [{body: CANARY}, {credentials: 'include'}, {redirect: 'follow'}])
    await assert.rejects(() => guard.fetch(ORIGIN + PREFIX + KEY, {...options(), ...changed}));
  time += LIMIT.workMs; await assert.rejects(() => guard.fetch(ORIGIN + PREFIX + KEY, options()));
  const broken = createEuropeUrlRequestGuard({clock, deadlineAt: clock() + LIMIT.workMs, fetcher: async () => {throw Error(CANARY);}});
  await assert.rejects(() => broken.fetch(ORIGIN + PREFIX + KEY, options()), /^Error: europe_source_url_observation_failed$/);
});

test('request count remains bounded even if repeated reads succeed without useful progress', async () => {
  const guard = createEuropeUrlRequestGuard({clock, deadlineAt: clock() + LIMIT.workMs, fetcher: async () => new Response('')});
  for (let index = 0; index < LIMIT.maxGets; index++) await guard.fetch(ORIGIN + PREFIX + KEY, options());
  await assert.rejects(() => guard.fetch(ORIGIN + PREFIX + KEY, options()), /^Error: europe_source_url_observation_failed$/);
  assert.equal(guard.counts().gets, LIMIT.maxGets);
});

test('fixed observer cleans its own temporary restore on missing or unpinned bytes and never reports normalization success', async t => {
  for (const missing of [true, false]) await t.test(missing ? 'missing' : 'wrong immutable receipt', async () => {
    const before = await fs.readdir(directory), calls = [];
    const report = await observeEuropeSourceUrls({environment: {...environment, RUNNER_TEMP: directory}, clock,
      fetcher: async (url, opts) => {
        calls.push(url); assert.equal(opts.method, 'GET');
        if (url === ORIGIN + BUCKET + '?acl=') return new Response(acl());
        if (url === ORIGIN + BUCKET + '?policy=') return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>', {status: 404});
        assert.ok(url === ORIGIN + PREFIX + KEY || url === ORIGIN + PREFIX + KEY + '?acl=');
        return url.endsWith('?acl=') ? new Response(missing ? '' : acl(), {status: missing ? 404 : 200})
          : new Response(missing ? '' : objects.get(KEY), {status: missing ? 404 : 200, headers: {etag: '"' + CANARY + '"'}});
      }});
    assert.equal(report.observationCompleted, false); assert.equal(report.allSourceRowsScanned, false);
    assert.equal(report.normalizationPassed, null); assert.equal(report.temporaryFilesRemoved, true);
    assert.equal(report.sourceRows, null); assert.equal(report.all, null); assert.equal(calls.length, 4);
    assert.deepEqual(await fs.readdir(directory), before); noPrivate(report);
    for (const name of ['providerRequests', 'hostRequests', 'storageWrites', 'stateReads', 'stateWrites', 'leaseRequests']) assert.equal(report[name], 0);
    assert.equal(report.sitePublicationVerified, false); assert.equal(report.releaseAuthority, false);
  });
});

test('workflow runs built-in tests before credentials and publishes only three named aggregate outputs', async () => {
  const text = await fs.readFile(new URL('../.github/workflows/europe-server-capacity.yml', import.meta.url), 'utf8');
  assert.ok(text.indexOf('tests/europe-source-url-readonly.test.mjs') < text.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
  assert.ok(text.includes('timeout-minutes: 20')); assert.ok(text.includes('990s node scripts/europe-source-url-readonly.mjs --observe'));
  assert.ok(text.includes('            ' + EUROPE_URL_DIAGNOSTIC_REPORT));
  assert.equal(text.includes('AUTO_API_MOBILEDE_KEY'), false); assert.equal(text.includes('path: ${{ runner.temp }}'), false);
});

import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
import {EUROPE_PREPARATION_PIN as PIN, EUROPE_PREPARATION_RECEIPTS as KEYS,
  EUROPE_PREPARATION_GENERATION_PIN as GENERATION_PIN, EUROPE_PREPARATION_GENERATION_ROOT as GENERATION_ROOT,
  EUROPE_PREPARATION_INSTALL_FILES as INSTALL, EUROPE_PREPARATION_LIMITS as LIMITS,
  EUROPE_PREPARATION_REPORT, createEuropePreparationRequestGuard, summarizeEuropeSourceReceipt,
  summarizeEuropeGenerationReceipt, observeEuropePreparationState, verifyEuropePreparationInvocation}
  from '../scripts/europe-preparation-state-readonly.mjs';
import {createEuropeSourceIdentity, EUROPE_SOURCE_SCOPE} from '../scripts/catalog-next/europe-contract.mjs';
import {createEuropeSourceDiskCapture} from '../scripts/catalog-next/europe-source-disk.mjs';
import {collectEuropeSource} from '../scripts/catalog-next/europe-intake.mjs';
import {saveEuropeSourceArchive} from '../scripts/catalog-next/europe-source-archive.mjs';
import {savePrivateEuropeGeneration} from '../scripts/catalog-next/europe-private-generation.mjs';
import {EUROPE_REG_GENERATION_FILES} from '../scripts/catalog-next/europe-reg-keys.mjs';

const CANARY = 'SYNTHETIC_PRIVATE_NONCE_ETAG_CREDENTIAL_PAYLOAD';
const environment = {YC_OBJECT_STORAGE_ENDPOINT: 'https://s3.regru.cloud', YC_OBJECT_STORAGE_REGION: 'us-east-1',
  YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751', YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'synthetic-key', YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: CANARY};
const ORIGIN = environment.YC_OBJECT_STORAGE_ENDPOINT, BUCKET = '/avtocena-staging-8120751';
const PREFIX = BUCKET + '/migration-staging/full-20261011/';
const SOURCE_IDENTITY = createEuropeSourceIdentity({runId: PIN.runId, attempt: PIN.attempt,
  producerSha: PIN.producerSha, scope: EUROPE_SOURCE_SCOPE});
const AT = '2026-12-09T05:40:00.000Z', hash = bytes => createHash('sha256').update(bytes).digest('hex');
const acl = (owner = CANARY) => `<AccessControlPolicy><Owner><ID>${owner}</ID></Owner><AccessControlList><Grant>`
  + `<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>${owner}</ID></Grantee>`
  + '<Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
let directory, sourceBytes, generationBytes, oldGenerationBytes, savedGeneration;

before(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'europe-receipt-observer-'));
  // Use the real source and private-generation writers, with synthetic local
  // data and memory-only storage. No hand-authored successful receipt shape.
  const capture = await createEuropeSourceDiskCapture({identity: SOURCE_IDENTITY, directory: path.join(directory, 'source')});
  const pages = {1: {result: [{inner_id: '1', data: {year: 2022, price_eur: 10000, privateNote: CANARY}},
    {inner_id: '2', data: {year: 1900, power_hp: 700}}], meta: {page: 1, next_page: 2}},
  2: {result: [{inner_id: '3', data: {year: null}}], meta: {page: 2, next_page: null}}};
  const summary = await collectEuropeSource({identity: SOURCE_IDENTITY, storage: capture.storage,
    request: async descriptor => structuredClone(pages[descriptor.params.page]), assertEnabled: async () => true,
    now: () => AT, deadlineAt: '2026-12-09T06:00:00.000Z'});
  const local = await capture.seal(summary), objects = new Map();
  await saveEuropeSourceArchive({identity: SOURCE_IDENTITY, local, assertAuthority: async () => true, clock: () => AT,
    storage: {read: async key => objects.get(key) ?? null,
      create: async (key, body) => {assert.equal(objects.has(key), false); objects.set(key, Buffer.from(body));},
      list: async prefix => [...objects.keys()].filter(key => key.startsWith(prefix))}});
  sourceBytes = objects.get(KEYS.source); assert.ok(sourceBytes);
  const files = {};
  for (const name of EUROPE_REG_GENERATION_FILES) {
    files[name] = path.join(directory, name);
    await fs.writeFile(files[name], name === 'details.sqlite' ? Buffer.alloc(8 * 1024 ** 2 + 17, 7)
      : Buffer.from(JSON.stringify({synthetic: name, privateValue: CANARY})));
  }
  async function writeGeneration(pin) {
    const parts = new Map(), owner = {runId: pin.runId, attempt: pin.attempt, revision: pin.producerSha};
    const stored = await savePrivateEuropeGeneration({owner, files,
      binding: {market: 'europe', generationId: `gen_europe_${pin.runId}_${pin.attempt}`, runtimeSha: pin.runtimeSha,
        sourceDescriptorSha256: hash(await fs.readFile(files['SOURCE.json'])),
        generationManifestSha256: hash(await fs.readFile(files['GENERATION.json']))},
      assertAuthority: async () => true,
      storage: {assertPrivateBucket: async () => ({verified: true}),
        async getBinary(key) {if (!parts.has(key)) throw Error('europe_private_read_missing'); return {data: parts.get(key)};},
        async putBinary(key, body) {assert.equal(parts.has(key), false); parts.set(key, Buffer.from(body));}}});
    return {receipt: stored.receipt, bytes: parts.get(stored.receipt.root + '/complete.json')};
  }
  const current = await writeGeneration(GENERATION_PIN), original = await writeGeneration(PIN);
  generationBytes = current.bytes; savedGeneration = current.receipt; oldGenerationBytes = original.bytes;
  assert.equal(savedGeneration.root + '/complete.json', KEYS.generation);
  assert.ok(generationBytes); assert.ok(oldGenerationBytes);
});
after(async () => {if (directory) await fs.rm(directory, {recursive: true, force: true});});

function fixture({source = sourceBytes, generation = generationBytes, hook} = {}) {
  const objects = new Map([[KEYS.source, source], [KEYS.generation, generation]].filter(([, value]) => value !== null));
  const calls = [];
  const fetcher = async (input, options) => {
    const url = new URL(input), key = url.pathname.startsWith(PREFIX) ? url.pathname.slice(PREFIX.length) : null;
    calls.push({url, key, options});
    assert.equal(options.method, 'GET'); assert.equal(options.redirect, 'error'); assert.equal(options.credentials, 'omit');
    assert.match(options.headers.authorization, /^AWS4-HMAC-SHA256 /);
    const injected = await hook?.({url, key, options}); if (injected) return injected;
    if (url.pathname === BUCKET && url.search === '?acl=') return new Response(acl());
    if (url.pathname === BUCKET && url.search === '?policy=') return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>', {status: 404});
    assert.ok(Object.values(KEYS).includes(key), 'unexpected private read');
    if (url.search === '?acl=') return new Response(objects.has(key) ? acl() : '', {status: objects.has(key) ? 200 : 404});
    assert.equal(url.search, '');
    return new Response(objects.get(key) ?? '', {status: objects.has(key) ? 200 : 404, headers: {etag: '"' + CANARY + '"'}});
  };
  return {fetcher, calls};
}
function privateProjection(report) {
  const text = JSON.stringify(report);
  for (const value of [CANARY, 'https://', '?acl', '/source/', 'sha256', 'rawSha256', 'completeJson', 'producerSha', 'etag', 'nonce'])
    assert.equal(text.toLowerCase().includes(value.toLowerCase()), false, value);
  assert.ok(Buffer.byteLength(text) < LIMITS.reportBytes);
  for (const name of ['providerRequests', 'hostRequests', 'storageWrites', 'stateReads', 'stateWrites', 'leaseRequests']) assert.equal(report[name], 0);
  assert.equal(report.actualPartBytesVerified, false); assert.equal(report.sitePublicationVerified, false);
  assert.equal(report.releaseAuthority, false); assert.equal(report.receiptEvidenceOnly, true);
}
const observe = async options => {
  const f = fixture(options), report = await observeEuropePreparationState({environment, fetcher: f.fetcher});
  privateProjection(report); return {...f, report};
};

test('immutable source and retry-generation pins bind distinct exact roots without changing the original archive identity', () => {
  assert.deepEqual(PIN, {runId: '48237367830', attempt: '1',
    producerSha: 'f2ddb2624001554a96ee15605cdfc8d5863961e9',
    runtimeSha: 'd507e2cf1b5821d47497023e79150a45ea57a8af'});
  assert.deepEqual(GENERATION_PIN, {runId: '48250285356', attempt: '1',
    producerSha: 'e0efeafb0c5d4a0a24d3cc8bcb9d732ff03363eb',
    runtimeSha: 'd507e2cf1b5821d47497023e79150a45ea57a8af'});
  assert.ok(Object.isFrozen(PIN)); assert.ok(Object.isFrozen(GENERATION_PIN)); assert.ok(Object.isFrozen(KEYS));
  assert.equal(GENERATION_ROOT, 'catalog/market-rebuild/v1/europe/runs/48250285356/1/generation');
  assert.deepEqual(KEYS, {
    source: 'catalog/market-rebuild/v1/europe/runs/48237367830/1/source/PACKED_COMPLETE.json',
    generation: 'catalog/market-rebuild/v1/europe/runs/48250285356/1/generation/complete.json'});
  assert.deepEqual(JSON.parse(sourceBytes).identity, SOURCE_IDENTITY);
});

test('two real writer receipts produce aggregate counts and all seven exact install byte sizes in six GETs', async () => {
  const {report, calls} = await observe();
  assert.equal(report.observationCompleted, true); assert.equal(report.status, 'observed');
  assert.equal(report.phase, 'generation_receipt_complete'); assert.equal(report.source.completed, true);
  assert.equal(report.source.pages, 2); assert.equal(report.source.rows, 3);
  assert.equal(EUROPE_REG_GENERATION_FILES.length, 14);
  assert.equal(report.generation.completed, true); assert.equal(report.generation.files, EUROPE_REG_GENERATION_FILES.length);
  assert.ok(report.generation.parts > report.generation.files);
  const expected = Object.fromEntries(INSTALL.map(name => [name, savedGeneration.files.find(file => file.name === name).bytes]));
  assert.deepEqual(report.generation.hostInstallFileBytes, expected);
  assert.equal(report.generation.hostInstallBytes, Object.values(expected).reduce((sum, value) => sum + value, 0));
  assert.equal(report.generation.requiredFreeBytesBeforeEmptyStage, report.generation.hostInstallBytes + 2 * 1024 ** 3);
  assert.ok(report.generation.totalBytes > report.generation.hostInstallBytes);
  assert.deepEqual(report.requests, {gets: 6, bucketPrivacyGets: 2, objectAclGets: 2, receiptGets: 2});
  assert.equal(calls.length, 6);
  assert.deepEqual(calls.map(call => call.url.href).sort(), [ORIGIN + BUCKET + '?acl=', ORIGIN + BUCKET + '?policy=',
    ...Object.values(KEYS).flatMap(key => [ORIGIN + PREFIX + key, ORIGIN + PREFIX + key + '?acl='])].sort());
});

test('a fully valid original-run generation receipt cannot be substituted at the retry receipt key', async () => {
  const original = JSON.parse(oldGenerationBytes);
  assert.equal(original.owner.runId, PIN.runId); assert.equal(original.owner.revision, PIN.producerSha);
  assert.equal(original.root, KEYS.source.replace('/source/PACKED_COMPLETE.json', '/generation'));
  const {report} = await observe({generation: oldGenerationBytes});
  assert.equal(report.observationCompleted, false); assert.equal(report.errorCode, 'generation_receipt_invalid');
  assert.equal(report.source.completed, true); assert.equal(report.generation.completed, null);
  assert.equal(report.generation.hostInstallBytes, null);
});

test('confirmed missing receipts are a successful observation with unknown counts, never an empty feed', async () => {
  const {report} = await observe({source: null, generation: null});
  assert.equal(report.observationCompleted, true); assert.equal(report.phase, 'no_complete_receipts');
  assert.equal(report.source.completed, false); assert.equal(report.generation.completed, false);
  for (const name of ['pages', 'rows', 'parts', 'rawBytes', 'storedBytes']) assert.equal(report.source[name], null);
  assert.equal(report.generation.hostInstallBytes, null);
  assert.ok(Object.values(report.generation.hostInstallFileBytes).every(value => value === null));
});

test('a complete source alone does not infer pricing progress, publication, normalized count or VM bytes', async () => {
  const {report} = await observe({generation: null});
  assert.equal(report.observationCompleted, true); assert.equal(report.phase, 'source_receipt_complete');
  assert.equal(report.source.completed, true); assert.equal(report.generation.completed, false);
  assert.equal(report.generation.hostInstallBytes, null); assert.equal(Object.hasOwn(report.generation, 'rows'), false);
});

test('generation observed after an earlier source absence is not mistaken for an atomic snapshot of both keys', async () => {
  const {report} = await observe({source: null});
  assert.equal(report.observationCompleted, true); assert.equal(report.phase, 'generation_receipt_complete');
  assert.equal(report.source.completed, false); assert.equal(report.generation.completed, true);
});

test('source validator rejects a foreign owner, changed scope, raw size, part key and corrupt completion binding', () => {
  for (const mutate of [value => {value.identity.producerSha = 'a'.repeat(40);},
    value => {value.identity.runId = '48237367831';}, value => {value.identity.attempt = '2';},
    value => {value.identity.scope.year_from = 2022;}, value => {value.rawBytes++;},
    value => {value.parts[0].key = 'private-' + CANARY;}, value => {value.sourceReceiptSha256 = '0'.repeat(64);}]) {
    const value = JSON.parse(sourceBytes); mutate(value);
    assert.throws(() => summarizeEuropeSourceReceipt(Buffer.from(JSON.stringify(value) + '\n')), /^Error: europe_preparation_observation_failed$/);
  }
});

test('every generation identity, file, part, checksum binding and total is verified before seven-file projection', async t => {
  const mutations = {
    version: value => {value.version = true;}, kind: value => {value.kind = CANARY;},
    owner: value => {value.owner.revision = 'a'.repeat(40);}, run: value => {value.owner.runId = '48237367831';},
    attempt: value => {value.owner.attempt = '2';}, root: value => {value.root += '/extra';},
    originalOwner: value => {value.owner = {runId: PIN.runId, attempt: PIN.attempt, revision: PIN.producerSha};},
    originalRoot: value => {
      const oldRoot = KEYS.source.replace('/source/PACKED_COMPLETE.json', '/generation');
      for (const file of value.files) for (const part of file.parts) part.key = part.key.replace(value.root + '/', oldRoot + '/');
      value.root = oldRoot;
    },
    originalGeneration: value => {value.binding.generationId = `gen_europe_${PIN.runId}_${PIN.attempt}`;},
    originalPartRoot: value => {
      for (const file of value.files) for (const part of file.parts) part.key = part.key.replace(GENERATION_PIN.runId, PIN.runId);
    },
    runtime: value => {value.binding.runtimeSha = 'b'.repeat(40);}, generation: value => {value.binding.generationId += '0';},
    sourceHash: value => {value.binding.sourceDescriptorSha256 = '0'.repeat(64);},
    manifestHash: value => {value.binding.generationManifestSha256 = '0'.repeat(64);},
    published: value => {value.published = true;}, writes: value => {value.liveCatalogWrites = 1;},
    missingFile: value => {value.files.pop();}, duplicateFile: value => {value.files[1] = value.files[0];},
    foreignFile: value => {value.files[0].name = '../' + CANARY;}, extraField: value => {value.files[0].private = CANARY;},
    unsafeBytes: value => {value.files[0].bytes = Number.MAX_SAFE_INTEGER + 1;},
    emptyParts: value => {value.files[0].parts = [];}, wrongPartKey: value => {value.files[0].parts[0].key += '0';},
    wrongPartHash: value => {value.files[0].parts[0].sha256 = '0'.repeat(64);},
    missingRawHash: value => {delete value.files[0].parts[0].rawSha256;},
    wrongRawHash: value => {value.files[0].parts[0].rawSha256 = '0'.repeat(64);},
    wrongRawBytes: value => {value.files[0].parts[0].rawBytes++;}, encoding: value => {value.files[0].parts[0].encoding = 'br';},
    zeroPart: value => {value.files[0].parts[0].bytes = 0;}, extraPartField: value => {value.files[0].parts[0].url = CANARY;},
    rawTotal: value => {value.totalBytes++;}, storedTotal: value => {value.storedBytes++;},
  };
  for (const [name, mutate] of Object.entries(mutations)) await t.test(name, async () => {
    const value = JSON.parse(generationBytes); mutate(value);
    const {report} = await observe({generation: Buffer.from(JSON.stringify(value))});
    assert.equal(report.observationCompleted, false); assert.equal(report.phase, 'generation_receipt');
    assert.equal(report.source.completed, true); assert.equal(report.generation.completed, null);
    assert.equal(report.generation.hostInstallBytes, null); assert.equal(report.errorCode, 'generation_receipt_invalid');
  });
});

test('duplicate JSON keys and private invalid JSON never leak into the report or error message', async () => {
  assert.throws(() => summarizeEuropeGenerationReceipt(Buffer.from(generationBytes.toString().replace('{', '{"version":1,'))), /^Error: europe_preparation_observation_failed$/);
  const {report} = await observe({source: Buffer.from(CANARY + ' https://private.invalid/?secret=' + CANARY)});
  assert.equal(report.observationCompleted, false); assert.equal(report.source.completed, null);
  assert.equal(report.errorCode, 'source_receipt_invalid');
});

test('private ACL and deny-only bucket policy checks run before receipt contents', async t => {
  for (const mode of ['bucket-acl', 'bucket-policy', 'object-acl']) await t.test(mode, async () => {
    const {report, calls} = await observe({hook: ({url, key}) => {
      if (mode === 'bucket-acl' && key === null && url.search === '?acl=') return new Response(CANARY);
      if (mode === 'bucket-policy' && url.search === '?policy=') return new Response(JSON.stringify({Version: '2012-10-17', Statement: [{Effect: 'Allow', Resource: CANARY}]}));
      if (mode === 'object-acl' && key !== null && url.search === '?acl=') return new Response(acl('another-owner'));
    }});
    assert.equal(report.observationCompleted, false); assert.equal(report.source.completed, null);
    assert.equal(calls.filter(call => call.key !== null && call.url.search === '').length, 0);
  });
});

test('a read error is unknown/failure rather than confirmed absence, and arbitrary exception contents are discarded', async () => {
  const {report} = await observe({hook: ({key}) => {if (key === KEYS.source) throw Error(CANARY);}});
  assert.equal(report.observationCompleted, false); assert.equal(report.source.completed, null);
  assert.equal(report.errorCode, 'observation_failed');
});

test('network boundary refuses writes, lists, providers, host, mutable state and parts before fetch', async t => {
  const sourceUrl = ORIGIN + PREFIX + KEYS.source;
  const oldGenerationUrl = ORIGIN + PREFIX + KEYS.generation.replace(GENERATION_PIN.runId, PIN.runId);
  const retrySourceUrl = sourceUrl.replace(PIN.runId, GENERATION_PIN.runId);
  const base = {method: 'GET', redirect: 'error', signal: AbortSignal.timeout(1000)};
  const cases = [
    ['PUT', sourceUrl, {...base, method: 'PUT'}], ['POST', sourceUrl, {...base, method: 'POST'}],
    ['DELETE', sourceUrl, {...base, method: 'DELETE'}], ['HEAD', sourceUrl, {...base, method: 'HEAD'}],
    ['body', sourceUrl, {...base, body: 'private'}], ['redirect', sourceUrl, {...base, redirect: 'follow'}],
    ['credentials', sourceUrl, {...base, credentials: 'include'}], ['list', ORIGIN + BUCKET + '?list-type=2', base],
    ['provider', 'https://api2.auto-api.com/api/v3/mobilede/offers', base], ['host', 'https://avtocena.ru/api/health', base],
    ...['lease', 'accepted', 'intent'].map(name => [name, ORIGIN + PREFIX + `catalog/market-rebuild/v1/europe/${name}.json`, base]),
    ['part', sourceUrl.replace('PACKED_COMPLETE.json', 'packed/0.gz'), base],
    ['page', sourceUrl.replace('PACKED_COMPLETE.json', 'pages/1.json'), base],
    ['foreign-run', sourceUrl.replace(PIN.runId, '48237367831'), base], ['query', sourceUrl + '?private=' + CANARY, base],
    ['fragment', sourceUrl + '#private', base], ['acl-query', sourceUrl + '?acl=&private=1', base],
    ['original-generation', oldGenerationUrl, base], ['original-generation-acl', oldGenerationUrl + '?acl=', base],
    ['retry-source', retrySourceUrl, base], ['retry-source-acl', retrySourceUrl + '?acl=', base],
  ];
  for (const [name, url, options] of cases) await t.test(name, async () => {
    let calls = 0; const guard = createEuropePreparationRequestGuard({fetcher: async () => {calls++; return new Response('');}, deadlineAt: Date.now() + 1000});
    await assert.rejects(() => guard.fetch(url, options), /^Error: europe_preparation_observation_failed$/);
    assert.equal(calls, 0); assert.equal(guard.counts().gets, 0);
  });
});

test('fixed total deadline, per-request cancellation and request-count bound are enforced', async () => {
  let now = 1000, calls = 0;
  const guard = createEuropePreparationRequestGuard({clock: () => now, deadlineAt: 2000,
    fetcher: async () => {calls++; return new Response('');}});
  now = 2000;
  await assert.rejects(() => guard.fetch(ORIGIN + BUCKET + '?acl=', {method: 'GET', redirect: 'error', signal: AbortSignal.timeout(1000)}));
  assert.equal(calls, 0);
  const limited = createEuropePreparationRequestGuard({deadlineAt: Date.now() + 10000, fetcher: async () => new Response('')});
  for (let index = 0; index < LIMITS.maxGets; index++) await limited.fetch(ORIGIN + BUCKET + '?acl=', {method: 'GET', redirect: 'error', signal: AbortSignal.timeout(1000)});
  await assert.rejects(() => limited.fetch(ORIGIN + BUCKET + '?acl=', {method: 'GET', redirect: 'error', signal: AbortSignal.timeout(1000)}));
  assert.equal(limited.counts().gets, LIMITS.maxGets);
  const delayed = createEuropePreparationRequestGuard({deadlineAt: Date.now() + 5,
    fetcher: async () => {await pause(30); return new Response('');}});
  await assert.rejects(() => delayed.fetch(ORIGIN + BUCKET + '?acl=', {method: 'GET', redirect: 'error', signal: AbortSignal.timeout(1000)}));
});

test('native invocation binds repository, main, attempt one, workflow, job and clean exact checkout without arbitrary inputs', async () => {
  const root = path.join(directory, 'git'); await fs.mkdir(root);
  const git = args => execFileSync('git', args, {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
  git(['init', '--quiet']); git(['config', 'user.name', 'Synthetic']); git(['config', 'user.email', 'synthetic@example.invalid']);
  await fs.writeFile(path.join(root, 'tracked'), 'synthetic\n'); git(['add', 'tracked']); git(['commit', '--quiet', '-m', 'synthetic']);
  const revision = git(['rev-parse', 'HEAD']).trim();
  const env = {GITHUB_REPOSITORY: 'jeep-jim/AvtoCena', GITHUB_REPOSITORY_ID: '1289722938', GITHUB_REF: 'refs/heads/main',
    GITHUB_RUN_ATTEMPT: '1', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_WORKFLOW_REF: 'jeep-jim/AvtoCena/.github/workflows/europe-server-capacity.yml@refs/heads/main',
    GITHUB_JOB: 'inspect', GITHUB_RUN_ID: '12345678', GITHUB_SHA: revision, GITHUB_WORKFLOW_SHA: revision};
  assert.equal(verifyEuropePreparationInvocation({root, environment: env}), true);
  assert.equal(verifyEuropePreparationInvocation({root, environment: {...env, GITHUB_EVENT_NAME: 'push'}}), true);
  for (const [key, value] of Object.entries({GITHUB_REPOSITORY: 'foreign/repository', GITHUB_REPOSITORY_ID: '1',
    GITHUB_REF: 'refs/heads/branch', GITHUB_RUN_ATTEMPT: '2', GITHUB_EVENT_NAME: 'pull_request', GITHUB_WORKFLOW_REF: 'foreign',
    GITHUB_JOB: 'cycle', GITHUB_RUN_ID: 'bad', GITHUB_SHA: 'a'.repeat(40), GITHUB_WORKFLOW_SHA: 'b'.repeat(40)}))
    assert.throws(() => verifyEuropePreparationInvocation({root, environment: {...env, [key]: value}}), /^Error: europe_preparation_observation_failed$/);
  await fs.writeFile(path.join(root, 'tracked'), 'changed');
  assert.throws(() => verifyEuropePreparationInvocation({root, environment: env}), /^Error: europe_preparation_observation_failed$/);
});

test('CLI without native authority emits only a bounded safe failed report and no stack or private environment', async () => {
  const cwd = path.join(directory, 'cli'); await fs.mkdir(cwd);
  let failure;
  try {execFileSync(process.execPath, [new URL('../scripts/europe-preparation-state-readonly.mjs', import.meta.url).pathname, '--observe'],
    {cwd, encoding: 'utf8', env: {PATH: process.env.PATH, YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: CANARY}, stdio: ['ignore', 'pipe', 'pipe']});}
  catch (error) {failure = error;}
  assert.equal(failure.status, 1); assert.equal(failure.stderr, '');
  const report = JSON.parse(failure.stdout); privateProjection(report);
  assert.equal(report.errorCode, 'invocation'); assert.equal(report.requests.gets, 0);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(cwd, EUROPE_PREPARATION_REPORT))), report);
  assert.equal((await fs.stat(path.join(cwd, EUROPE_PREPARATION_REPORT))).mode & 0o077, 0);
});

test('capacity workflow keeps observer tests before credentials and exports only the separate aggregate artifact', async () => {
  const workflow = await fs.readFile(new URL('../.github/workflows/europe-server-capacity.yml', import.meta.url), 'utf8');
  assert.ok(workflow.indexOf('tests/europe-preparation-state-readonly.test.mjs') < workflow.indexOf('YC_OBJECT_STORAGE_ACCESS_KEY_ID:'));
  assert.ok(workflow.indexOf('europe-preparation-state-readonly.mjs --verify') < workflow.indexOf('YC_OBJECT_STORAGE_ACCESS_KEY_ID:'));
  assert.ok(workflow.includes('150s node scripts/europe-preparation-state-readonly.mjs --observe'));
  assert.ok(workflow.includes('node-version: \'24.22.3\''));
  assert.ok(workflow.includes('europe-server-capacity.jsonl\n            europe-preparation-state-readonly.json'));
  assert.equal(workflow.includes('AUTO_API_'), false); assert.equal(workflow.includes('npm '), false);
});

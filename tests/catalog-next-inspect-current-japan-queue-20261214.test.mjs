import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {materializeReviewedQueueReader,REVIEWED_QUEUE_READER_SOURCE} from './helpers/reviewed-queue-reader-fixture.mjs';
import {TARGET, RELATED_RELEASE_RUN, EXPECTED_RUNTIME, READER_SOURCE, READER_PINS,
  MARKER, OPERATION, WORKFLOW, loadReviewedReader, verifyQueueInvocation,
  projectQueueState, inspectQueueState, queueStateMain}
  from '../scripts/catalog-next/inspect-current-japan-queue-20261214.mjs';

const packageRoot = fileURLToPath(new URL('../', import.meta.url));
// Test-only location override lets the scratch review use unchanged checked-out
// modules. The production entry has no path override in CLI or environment.
const readerDirectory = path.join(packageRoot, 'queue-state-reader');
const hasReviewedCheckout = await fs.stat(path.join(readerDirectory,
  'scripts/catalog-next/inspect-china-daily-46291804670-state.mjs')).then(info => info.isFile(), () => false);
// Ordinary CI reconstructs the immutable reader; the dedicated workflow
// already supplies its full second checkout. Neither path repins production.
assert.equal(REVIEWED_QUEUE_READER_SOURCE,READER_SOURCE);
const configuredRoot=process.env.QUEUE_STATE_TEST_SOURCE_ROOT??(hasReviewedCheckout?readerDirectory:null);
const readerFixture=configuredRoot?null:await materializeReviewedQueueReader(packageRoot);
if(readerFixture)after(()=>readerFixture.cleanup());
const sourceRoot=configuredRoot??readerFixture.directory;
const sha = raw => createHash('sha256').update(raw).digest('hex');
for (const [filename, expected] of Object.entries(READER_PINS))
  assert.equal(sha(await fs.readFile(path.join(sourceRoot, filename))), expected);
const sourceImport = filename => import(pathToFileURL(path.join(sourceRoot, filename)).href);
const old = await sourceImport('scripts/catalog-next/inspect-china-daily-46291804670-state.mjs');
const state = await sourceImport('scripts/catalog-next/china-state.mjs');
const verifier = await sourceImport('scripts/lib/readonly-marker-invocation.mjs');
const reviewed = {createDailyStateReader: old.createDailyStateReader,
  inspectChinaPublicationState: state.inspectChinaPublicationState,
  validateChinaLease: state.validateChinaLease, verifyReadonlyInvocation: verifier.verifyReadonlyInvocation};
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const bytes = value => Buffer.from(JSON.stringify(ordered(value)));
const absent = () => ({found: false, etag: null, sha256: null, value: null});
const observed = value => ({found: true, etag: '"private-etag-canary"', sha256: sha(bytes(value)), value});
const at = '2026-12-14T07:00:00.000Z';
const nonce = 'cafebabedeadbeef'.repeat(2), nextNonce = 'feedfacecafebeef'.repeat(2);
const privateText = 'PRIVATE-CANARY https://commercial.invalid/feed?secret=hidden';
const environment = {YC_OBJECT_STORAGE_ENDPOINT: 'https://s3.regru.cloud', YC_OBJECT_STORAGE_REGION: 'us-east-1',
  YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751', YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'test-access-key', YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: 'private-key-never-print'};
const base = 'https://s3.regru.cloud/avtocena-staging-8120751';
const objectUrl = name => base + '/migration-staging/full-20261011/' + state.CHINA_STATE_KEYS[name];
const owner = runId => runId === TARGET.runId ? {...TARGET} : {runId, attempt: '1', revision: '1'.repeat(40)};
const acl = '<AccessControlPolicy><Owner><ID>owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
function reference(runId) {
  return {market: 'china', generationId: 'gen_china_' + runId + '_1', owner: owner(runId),
    receiptSha256: sha('receipt'), sourceDescriptorSha256: sha('source'), generationManifestSha256: sha('generation'),
    sourceCursor: 555777, sourceObservedAt: '2026-12-14T00:00:00.000Z', runtimeSha: EXPECTED_RUNTIME,
    pricingRuntimeSha: EXPECTED_RUNTIME, imageId: 'sha256:' + '4'.repeat(64)};
}
function proofFor(ref, token, acceptedAt) {
  const receipt = {version: 1, kind: 'china-host-acceptance-v1', release: ref.runtimeSha,
    pricingRuntimeSha: ref.pricingRuntimeSha, generationId: ref.generationId,
    generationManifestSha256: ref.generationManifestSha256, privateGenerationReceiptSha256: ref.receiptSha256,
    sourceDescriptorSha256: ref.sourceDescriptorSha256, imageId: ref.imageId, sourceCursor: ref.sourceCursor,
    sourceObservedAt: ref.sourceObservedAt, nonce: token, acceptedAt, retainedContainerId: '5'.repeat(64),
    privateContext: privateText, browser: {release: ref.runtimeSha, nonce: token, passed: true,
      functionalPassed: true, speedPassed: true, reportSha256: sha('browser'), speedReportSha256: sha('speed'), detailsReportSha256: sha('details')}};
  const raw = Buffer.from(JSON.stringify(receipt));
  return {kind: 'china-accepted-proof-v1', hostReceiptBase64: raw.toString('base64'), hostReceiptSha256: sha(raw)};
}
function fixture(mode = 'resolved', targetAccepted = false) {
  const ref = reference(targetAccepted ? TARGET.runId : '9000'), acceptedAt = '2026-12-14T06:00:00.000Z';
  const initial = {version: 1, kind: 'china-publication-intent-v1', market: 'china', revision: 1,
    nonce, owner: ref.owner, createdAt: '2026-12-14T05:59:00.000Z', candidate: ref,
    previous: absent(), status: 'pending', resolution: null};
  const proof = proofFor(ref, nonce, acceptedAt);
  let accepted = observed({version: 1, kind: 'china-accepted-state-v1', market: 'china', revision: 1,
    current: {...ref, proof}, rollback: null, commit: {nonce, intentSha256: sha(bytes(initial)),
      previousETag: null, previousStateSha256: null, acceptedAt}, pending: null});
  let intent = observed({...initial, status: 'committed', resolution: {kind: 'accepted', at: acceptedAt,
    acceptedETag: accepted.etag, acceptedSha256: accepted.sha256, hostReceiptSha256: proof.hostReceiptSha256}});
  if (['unreserved', 'reserved', 'accepted_needs_finalization', 'unreserved_abort_needs_finalization', 'rollback_needs_evidence'].includes(mode)) {
    const previous = accepted;
    intent = observed({...initial, revision: 2, nonce: nextNonce, owner: owner(TARGET.runId),
      createdAt: '2026-12-14T06:50:00.000Z', candidate: reference(TARGET.runId), previous});
    if (mode === 'reserved') accepted = observed({...previous.value, revision: 2, pending: {nonce: nextNonce,
      intentSha256: sha(bytes(intent.value)), candidateSha256: sha(bytes(intent.value.candidate)), createdAt: intent.value.createdAt}});
    if (mode === 'unreserved_abort_needs_finalization') accepted = observed({...previous.value, revision: 2});
    if (mode === 'rollback_needs_evidence') accepted = observed({...previous.value, revision: 3});
    if (mode === 'accepted_needs_finalization') {
      const acceptedAt = '2026-12-14T06:55:00.000Z';
      accepted = observed({...previous.value, revision: 3,
        current: {...intent.value.candidate, proof: proofFor(intent.value.candidate, nextNonce, acceptedAt)},
        rollback: previous.value.current, pending: null,
        commit: {nonce: nextNonce, intentSha256: sha(bytes(intent.value)), previousETag: previous.etag,
          previousStateSha256: previous.sha256, acceptedAt}});
    }
  }
  if (mode === 'conflict') accepted = observed({...accepted.value, revision: 3});
  if (mode === 'idle') { accepted = absent(); intent = absent(); }
  const lease = observed({version: 1, kind: 'china-market-lease-v1', market: 'china', epoch: 2,
    owner: owner(TARGET.runId), nonce: nextNonce, status: 'held', acquiredAt: '2026-12-14T06:45:00.000Z',
    expiresAt: '2026-12-14T07:15:00.000Z', releasedAt: null});
  return {accepted, intent, lease};
}
function transport(states = fixture(), {badAcl, failure, grantingPolicy} = {}) {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({url, method: init.method});
    if (failure) throw Error(privateText);
    const u = new URL(url), name = Object.keys(state.CHINA_STATE_KEYS).find(key => objectUrl(key) === u.origin + u.pathname);
    if (u.searchParams.has('acl')) return new Response(badAcl && badAcl === name ? acl.replaceAll('owner', 'foreign') : acl,
      {status: name && !states[name].found ? 404 : 200});
    if (u.searchParams.has('policy')) return grantingPolicy
      ? new Response(JSON.stringify({Statement: [{Effect: 'Allow', Principal: '*', Action: 's3:GetObject', Resource: '*'}]}))
      : new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>', {status: 404});
    assert.ok(name); const saved = states[name];
    return saved.found ? new Response(bytes(saved.value), {headers: {etag: saved.etag}}) : new Response('', {status: 404});
  };
  return {calls, fetcher, reader: reviewed.createDailyStateReader({environment, fetcher})};
}
const inspect = wire => inspectQueueState({reviewed, reader: wire.reader, now: () => at});

test('real unchanged reader enforces eight GETs and the report has only sanitized timestamped state', async () => {
  const wire = transport(), report = await inspect(wire);
  assert.deepEqual(Object.keys(wire.reader).sort(), ['assertPrivateBucket', 'counts', 'read']);
  assert.equal(report.stage, 'resolved'); assert.equal(report.resolved, true); assert.equal(report.pending, false);
  assert.equal(report.targetOwnsLease, true); assert.equal(report.expiresAt, '2026-12-14T07:15:00.000Z');
  assert.equal(report.expired, false); assert.equal(report.targetIntent, false); assert.equal(report.runtimeExpected, true);
  assert.equal(report.currentOwnedByTarget, false); assert.equal(report.atomicSnapshot, false);
  assert.equal(report.startedAt, at); assert.equal(report.finishedAt, at);
  assert.equal(report.targetRunId, TARGET.runId); assert.equal(report.relatedReleaseRunId, RELATED_RELEASE_RUN);
  assert.deepEqual(Object.keys(report).sort(), ['version', 'kind', 'targetRunId', 'relatedReleaseRunId', 'atomicSnapshot',
    'completed', 'startedAt', 'finishedAt', 'stage', 'resolved', 'pending', 'targetOwnsLease', 'expiresAt', 'expired',
    'targetIntent', 'currentOwnedByTarget', 'runtimeExpected'].sort());
  assert.deepEqual(wire.reader.counts(), {documentGets: 3, metadataGets: 5, totalGets: 8});
  assert.equal(wire.calls.length, 8); assert(wire.calls.every(row => row.method === 'GET'));
  await assert.rejects(wire.reader.read('accepted')); assert.equal(wire.calls.length, 8);
  const output = JSON.stringify(report);
  for (const secret of [privateText, nonce, nextNonce, 'private-etag-canary', 'hostReceipt', 'sourceCursor',
    'generationId', 'catalog/market-rebuild', 'commercial.invalid', environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY,
    'permitsCancel', 'permitsActivation', 'hostPhase', EXPECTED_RUNTIME]) assert(!output.includes(secret), secret);
});

test('all publication stages remain distinct, including a transition observed across non-atomic reads', async () => {
  for (const stage of ['idle', 'resolved', 'unreserved', 'reserved', 'accepted_needs_finalization',
    'unreserved_abort_needs_finalization', 'rollback_needs_evidence', 'conflict']) {
    const report = await inspect(transport(fixture(stage)));
    assert.equal(report.stage, stage); assert.equal(report.resolved, stage === 'resolved');
    assert.equal(report.pending, !['idle', 'resolved', 'conflict'].includes(stage));
    assert.equal(report.targetIntent, !['idle', 'resolved', 'conflict'].includes(stage));
    assert.equal(report.currentOwnedByTarget, stage === 'accepted_needs_finalization');
    assert.equal(report.runtimeExpected, stage !== 'idle'); assert.equal(report.atomicSnapshot, false);
  }
  const report = await inspect(transport(fixture('resolved', true)));
  assert.equal(report.currentOwnedByTarget, true); assert.equal(report.targetIntent, true);
});

test('owner identity requires exact run, attempt and source; held expiry is not a heartbeat assertion', async () => {
  for (const change of [{runId: '8000'}, {attempt: '2'}, {revision: '2'.repeat(40)}]) {
    const f = fixture('unreserved');
    f.lease = observed({...f.lease.value, owner: {...f.lease.value.owner, ...change}});
    const changedOwner = {...f.intent.value.candidate.owner, ...change};
    f.intent = observed({...f.intent.value, owner: {...f.intent.value.owner, ...change},
      candidate: {...f.intent.value.candidate, owner: changedOwner,
        generationId: 'gen_china_' + changedOwner.runId + '_' + changedOwner.attempt}});
    const report = projectQueueState({...f, startedAt: at, finishedAt: at}, reviewed);
    assert.equal(report.targetOwnsLease, false); assert.equal(report.targetIntent, false);
  }
  const expired = fixture(); expired.lease = observed({...expired.lease.value, expiresAt: '2026-12-14T06:59:00.000Z'});
  const e = await inspect(transport(expired)); assert.equal(e.targetOwnsLease, true); assert.equal(e.expired, true);
  const released = fixture(); released.lease = observed({...released.lease.value, status: 'released', releasedAt: '2026-12-14T06:59:00.000Z'});
  for (const f of [released, {...fixture(), lease: absent()}]) {
    const report = await inspect(transport(f));
    assert.equal(report.targetOwnsLease, false); assert.equal(report.expiresAt, null); assert.equal(report.expired, null);
  }
  assert.throws(() => projectQueueState({...fixture(), startedAt: at, finishedAt: '2026-12-14T06:59:00.000Z'}, reviewed), /clock/);
});

test('existing fence blocks writes, listings, other services, duplicate reads and redirects before transport', async () => {
  let calls = 0; const fence = old.createStateProbeGetFence(async () => { calls++; return new Response(''); });
  const get = {method: 'GET', redirect: 'error'};
  for (const [url, init] of [[objectUrl('accepted'), {...get, method: 'POST'}], [objectUrl('accepted'), {...get, method: 'PUT'}],
    [objectUrl('accepted'), {...get, method: 'DELETE'}], [objectUrl('accepted'), {...get, body: 'payload'}],
    [objectUrl('accepted'), {...get, redirect: 'follow'}], [base + '?list-type=2', get], [base + '/other', get],
    [objectUrl('accepted') + '?acl=&policy=', get], ['https://api.github.com/repos/jeep-jim/AvtoCena', get],
    ['https://avtocena.com/api/health', get], ['https://commercial.invalid/feed', get]])
    await assert.rejects(fence.fetch(url, init), /readonly_request/);
  assert.equal(calls, 0);
  await fence.fetch(objectUrl('accepted'), get);
  await assert.rejects(fence.fetch(objectUrl('accepted'), get), /read_budget/); assert.equal(calls, 1);
});

test('ACL, policy and transport errors stop with no retry; incorrect reported budget cannot become success', async () => {
  const bad = transport(fixture(), {badAcl: 'accepted'});
  await assert.rejects(inspect(bad)); assert.equal(bad.calls.length, 3); assert.equal(bad.reader.counts().documentGets, 0);
  const policy = transport(fixture(), {grantingPolicy: true});
  await assert.rejects(inspect(policy)); assert.equal(policy.calls.length, 2);
  const failed = transport(fixture(), {failure: true});
  await assert.rejects(inspect(failed)); assert.equal(failed.calls.length, 1);
  const wire = transport();
  await assert.rejects(inspectQueueState({reviewed, reader: {...wire.reader,
    counts: () => ({documentGets: 3, metadataGets: 5, totalGets: 9})}, now: () => at}), /read_count/);
  assert.equal(wire.calls.length, 8);
});

async function invocationFixture(run) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'current-queue-state-offline-'));
  const root = path.join(directory, 'repo'), eventPath = path.join(directory, 'event.json');
  const git = args => execFileSync('/usr/bin/git', ['-c', 'user.name=Offline observer fixture',
    '-c', 'user.email=fixture@example.invalid', ...args], {cwd: root, encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']}).trim();
  try {
    await fs.mkdir(path.join(root, '.github/market-runs'), {recursive: true});
    git(['init', '-q', '--initial-branch=main']); await fs.writeFile(path.join(root, 'controller.txt'), 'reviewed\n');
    git(['add', '--all']); git(['commit', '-qm', 'fixture source']); const parent = git(['rev-parse', 'HEAD']);
    await fs.writeFile(path.join(root, MARKER), JSON.stringify({version: 1, operation: OPERATION, approvedSourceSha: parent}));
    git(['add', '--all']); git(['commit', '-qm', 'fixture marker']); const head = git(['rev-parse', 'HEAD']);
    await fs.writeFile(eventPath, JSON.stringify({before: parent, after: head, ref: 'refs/heads/main', created: false, deleted: false, forced: false}));
    await run({root, reviewed, environment: {...environment, GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'push',
      GITHUB_WORKFLOW_REF: WORKFLOW, GITHUB_JOB: 'inspect', GITHUB_REPOSITORY: 'jeep-jim/AvtoCena',
      GITHUB_REPOSITORY_ID: '1289722938', GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ATTEMPT: '1',
      GITHUB_SHA: head, GITHUB_EVENT_PATH: eventPath}});
  } finally { await fs.rm(directory, {recursive: true, force: true}); }
}

test('marker-only first push is required and --verify has no state reads; failure output cannot leak errors', async () => invocationFixture(async profile => {
  assert.equal(verifyQueueInvocation(profile).sourceSha, profile.environment.GITHUB_SHA);
  for (const [key, value] of [['GITHUB_EVENT_NAME', 'workflow_dispatch'], ['GITHUB_EVENT_NAME', 'schedule'],
    ['GITHUB_WORKFLOW_REF', 'other'], ['GITHUB_JOB', 'other'], ['GITHUB_RUN_ATTEMPT', '2']])
    assert.throws(() => verifyQueueInvocation({...profile, environment: {...profile.environment, [key]: value}}));
  const output = []; let calls = 0;
  const args = {...profile, loadReader: async () => reviewed, fetcher: async () => { calls++; throw Error(privateText); },
    now: () => at, output: row => output.push(row)};
  assert.equal(await queueStateMain({...args, argv: ['--verify']}), 0); assert.equal(calls, 0);
  assert.equal(await queueStateMain({...args, argv: ['--inspect']}), 1); assert.equal(calls, 1);
  assert.equal(output[1].errorCode, 'current_queue_state_unavailable'); assert.equal(output[1].atomicSnapshot, false);
  assert.equal(output[1].completed, false); assert.equal(typeof output[1].observedAt, 'string');
  assert(!JSON.stringify(output).includes(privateText));
  assert.equal(await queueStateMain({...args, argv: ['--inspect', '--stop']}), 1); assert.equal(calls, 1);
  await fs.writeFile(path.join(profile.root, 'controller.txt'), 'changed');
  assert.throws(() => verifyQueueInvocation(profile));
}));

test('missing or different immutable reader checkout is rejected before any import or state request', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'current-queue-reader-offline-'));
  try {
    await assert.rejects(loadReviewedReader({root}));
    const directory = path.join(root, 'queue-state-reader'); await fs.mkdir(directory);
    execFileSync('/usr/bin/git', ['init', '-q', '--initial-branch=main'], {cwd: directory});
    execFileSync('/usr/bin/git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
      'commit', '--allow-empty', '-qm', 'wrong reader'], {cwd: directory});
    await assert.rejects(loadReviewedReader({root}), /reader_revision/);
  } finally { await fs.rm(root, {recursive: true, force: true}); }
});

test('workflow has only contents-read, exact full reader checkout and S3-only observation credentials', async () => {
  const raw = await fs.readFile(path.join(packageRoot, '.github/workflows/inspect-current-japan-queue-20261214.yml'), 'utf8');
  assert.match(raw, /^permissions:\n  contents: read\n/m);
  assert.match(raw, new RegExp('ref: ' + READER_SOURCE));
  assert.match(raw, /path: queue-state-reader/); assert.doesNotMatch(raw, /sparse-checkout/);
  assert.doesNotMatch(raw, /actions: write|contents: write|workflow_dispatch|SSH_PRIVATE_KEY|GITHUB_TOKEN|AUTO_API|force-cancel|\/cancel/);
  const secrets = [...raw.matchAll(/secrets\.([A-Z0-9_]+)/g)].map(match => match[1]).sort();
  assert.deepEqual(secrets, ['REGCLOUD_S3_ACCESS_KEY_ID', 'REGCLOUD_S3_SECRET_ACCESS_KEY']);
  assert(raw.indexOf('offline bounds before credentials') < raw.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
});

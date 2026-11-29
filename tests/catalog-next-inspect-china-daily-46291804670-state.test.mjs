import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {CHINA_STATE_KEYS} from '../scripts/catalog-next/china-state.mjs';
import {TARGET_RUN, MARKER, OPERATION, WORKFLOW, createStateProbeGetFence, createDailyStateReader,
  inspectDailyState, projectDailyState, verifyDailyStateInvocation, dailyStateProbeMain}
  from '../scripts/catalog-next/inspect-china-daily-46291804670-state.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const bytes = value => Buffer.from(JSON.stringify(ordered(value)));
const absent = () => ({found: false, etag: null, sha256: null, value: null});
const observed = value => ({found: true, etag: '"private-etag-canary"', sha256: sha(bytes(value)), value});
const now = '2026-11-29T21:00:00.000Z';
const token = 'cafebabedeadbeef'.repeat(2), nextToken = 'feedfacecafebeef'.repeat(2);
const privateText = 'PRIVATE-CANARY https://commercial.invalid/feed?secret=hidden';
const environment = {YC_OBJECT_STORAGE_ENDPOINT: 'https://s3.regru.cloud', YC_OBJECT_STORAGE_REGION: 'us-east-1',
  YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751', YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'test-access-key', YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: 'test-private-key-never-print'};
const base = 'https://s3.regru.cloud/avtocena-staging-8120751';
const objectUrl = name => base + '/migration-staging/full-20261011/' + CHINA_STATE_KEYS[name];
const owner = runId => ({runId, attempt: '1', revision: '1'.repeat(40)});
const acl = '<AccessControlPolicy><Owner><ID>owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';

function reference(runId) {
  return {market: 'china', generationId: 'gen_china_' + runId + '_1', owner: owner(runId),
    receiptSha256: sha('receipt'), sourceDescriptorSha256: sha('source'), generationManifestSha256: sha('generation'),
    sourceCursor: 555777, sourceObservedAt: '2026-11-28T14:00:00.000Z', runtimeSha: '3'.repeat(40),
    pricingRuntimeSha: '6'.repeat(40), imageId: 'sha256:' + '4'.repeat(64)};
}
function fixture(mode = 'resolved', targetAccepted = false) {
  const ref = reference(targetAccepted ? TARGET_RUN : '9000'), acceptedAt = '2026-11-29T18:00:00.000Z';
  const pending = {version: 1, kind: 'china-publication-intent-v1', market: 'china', revision: 1,
    nonce: token, owner: ref.owner, createdAt: '2026-11-29T17:59:00.000Z', candidate: ref,
    previous: absent(), status: 'pending', resolution: null};
  const receipt = {version: 1, kind: 'china-host-acceptance-v1', release: ref.runtimeSha,
    pricingRuntimeSha: ref.pricingRuntimeSha, generationId: ref.generationId,
    generationManifestSha256: ref.generationManifestSha256, privateGenerationReceiptSha256: ref.receiptSha256,
    sourceDescriptorSha256: ref.sourceDescriptorSha256, imageId: ref.imageId, sourceCursor: ref.sourceCursor,
    sourceObservedAt: ref.sourceObservedAt, nonce: token, acceptedAt, retainedContainerId: '5'.repeat(64),
    privateContext: privateText, browser: {release: ref.runtimeSha, nonce: token, passed: true,
      functionalPassed: true, speedPassed: true, reportSha256: sha('browser'), speedReportSha256: sha('speed'), detailsReportSha256: sha('details')}};
  const receiptBytes = Buffer.from(JSON.stringify(receipt));
  const proof = {kind: 'china-accepted-proof-v1', hostReceiptBase64: receiptBytes.toString('base64'), hostReceiptSha256: sha(receiptBytes)};
  let accepted = observed({version: 1, kind: 'china-accepted-state-v1', market: 'china', revision: 1,
    current: {...ref, proof}, rollback: null, commit: {nonce: token, intentSha256: sha(bytes(pending)),
      previousETag: null, previousStateSha256: null, acceptedAt}, pending: null});
  let intent = observed({...pending, status: 'committed', resolution: {kind: 'accepted', at: acceptedAt,
    acceptedETag: accepted.etag, acceptedSha256: accepted.sha256, hostReceiptSha256: proof.hostReceiptSha256}});
  if (mode === 'unreserved' || mode === 'reserved') {
    intent = observed({...pending, revision: 2, nonce: nextToken, owner: owner(TARGET_RUN),
      createdAt: '2026-11-29T20:58:00.000Z', candidate: reference(TARGET_RUN), previous: accepted});
    if (mode === 'reserved') accepted = observed({...accepted.value, revision: 2, pending: {nonce: nextToken,
      intentSha256: sha(bytes(intent.value)), candidateSha256: sha(bytes(intent.value.candidate)), createdAt: intent.value.createdAt}});
  }
  if (mode === 'conflict') accepted = observed({...accepted.value, revision: 3});
  const lease = observed({version: 1, kind: 'china-market-lease-v1', market: 'china', epoch: 2,
    owner: owner(TARGET_RUN), nonce: nextToken, status: 'held', acquiredAt: '2026-11-29T20:55:00.000Z',
    expiresAt: '2026-11-29T21:15:00.000Z', releasedAt: null});
  return {accepted, intent, lease};
}

function transport(states = fixture(), {badAcl, failure} = {}) {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({url, method: init.method});
    if (failure) throw Error(privateText);
    const u = new URL(url), name = Object.keys(CHINA_STATE_KEYS).find(key => objectUrl(key) === u.origin + u.pathname);
    if (u.searchParams.has('acl')) return new Response(badAcl === (name ?? 'bucket') ? acl.replaceAll('owner', 'foreign') : acl,
      {status: name && !states[name].found ? 404 : 200});
    if (u.searchParams.has('policy')) return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>', {status: 404});
    assert.ok(name); const saved = states[name];
    return saved.found ? new Response(bytes(saved.value), {headers: {etag: saved.etag}}) : new Response('', {status: 404});
  };
  return {calls, reader: createDailyStateReader({environment, fetcher})};
}

test('validated snapshot reads exactly three documents and five privacy records, with no mutation capability', async () => {
  const wire = transport(), report = await inspectDailyState({reader: wire.reader, now: () => now});
  assert.deepEqual(Object.keys(wire.reader).sort(), ['assertPrivateBucket', 'counts', 'read']);
  assert.equal(report.publicationStage, 'resolved'); assert.equal(report.leaseOwnerIsTargetRun, true);
  assert.equal(report.acceptedOwnerIsTargetRun, false); assert.equal(report.intentCandidateOwnerIsTargetRun, false);
  assert.equal(report.accepted.hasPendingReservation, false); assert.equal(report.lease.expired, false);
  assert.equal(report.atomicSnapshot, false); assert.equal(report.scope.hostPhaseProven, false);
  assert.equal(report.scope.permitsCancel, false); assert.equal(report.scope.permitsLeaseMutation, false);
  assert.deepEqual(wire.reader.counts(), {documentGets: 3, metadataGets: 5, totalGets: 8});
  assert.equal(wire.calls.length, 8); assert.ok(wire.calls.every(row => row.method === 'GET'));
  await assert.rejects(wire.reader.read('accepted')); assert.equal(wire.calls.length, 8);
  const output = JSON.stringify(report);
  for (const secret of [privateText, token, nextToken, 'private-etag-canary', 'hostReceipt', 'sourceCursor',
    'catalog/market-rebuild', 'commercial.invalid', environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY]) assert.ok(!output.includes(secret), secret);
});

test('reservation, unreserved intent, conflicting reads and target acceptance stay distinct', async () => {
  for (const mode of ['unreserved', 'reserved', 'conflict']) {
    const wire = transport(fixture(mode));
    const report = await inspectDailyState({reader: wire.reader, now: () => now});
    assert.equal(report.publicationStage, mode);
    assert.equal(report.accepted.hasPendingReservation, mode === 'reserved');
    assert.equal(report.intentCandidateOwnerIsTargetRun, mode !== 'conflict');
    assert.equal(report.scope.hostPhaseProven, false); assert.equal(report.scope.permitsRollback, false);
  }
  const states = fixture('resolved', true);
  states.lease.value.expiresAt = '2026-11-29T20:59:00.000Z';
  const report = projectDailyState({...states, startedAt: now, observedAt: now});
  assert.equal(report.acceptedOwnerIsTargetRun, true); assert.equal(report.lease.expired, true);
  assert.equal(report.scope.permitsLeaseMutation, false);
});

test('absence remains observed absence, with no inferred host result', async () => {
  const wire = transport({accepted: absent(), intent: absent(), lease: absent()});
  const report = await inspectDailyState({reader: wire.reader, now: () => now});
  assert.equal(report.publicationStage, 'idle'); assert.equal(report.accepted.hasCurrent, false);
  assert.equal(report.lease.expired, null); assert.equal(report.scope.hostPhaseProven, false);
  assert.equal(wire.calls.length, 8);
});

test('GET fence rejects writes, other objects, lists, redirects, duplicates and mixed queries before transport', async () => {
  let calls = 0; const fence = createStateProbeGetFence(async () => { calls++; return new Response(''); });
  const good = {method: 'GET', redirect: 'error'};
  for (const [url, init] of [[objectUrl('accepted'), {...good, method: 'PUT'}], [objectUrl('accepted'), {...good, method: 'DELETE'}],
    [objectUrl('accepted'), {...good, body: 'payload'}], [objectUrl('accepted'), {...good, redirect: 'follow'}],
    [base + '?list-type=2', good], [base + '/other', good], [objectUrl('accepted') + '?acl=&policy=', good],
    ['https://avtocena.com/api/health', good], [objectUrl('accepted') + '#fragment', good]]) {
    await assert.rejects(fence.fetch(url, init), /readonly_request/);
  }
  assert.equal(calls, 0);
  await fence.fetch(objectUrl('accepted'), good);
  await assert.rejects(fence.fetch(objectUrl('accepted'), good), /read_budget/); assert.equal(calls, 1);
});

test('object ACL refusal and transport failure stop without document read or retry', async () => {
  const denied = transport(fixture(), {badAcl: 'accepted'});
  await assert.rejects(inspectDailyState({reader: denied.reader, now: () => now}), /object_acl/);
  assert.equal(denied.calls.length, 3); assert.equal(denied.reader.counts().documentGets, 0);
  const failed = transport(fixture(), {failure: true});
  await assert.rejects(inspectDailyState({reader: failed.reader, now: () => now}));
  assert.equal(failed.calls.length, 1);
});

async function invocationFixture(run) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'china-daily-state-probe-'));
  const root = path.join(directory, 'repo'), eventPath = path.join(directory, 'event.json');
  const git = args => execFileSync('git', ['-c', 'user.name=State probe fixture', '-c', 'user.email=fixture@example.invalid', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
  try {
    await fs.mkdir(path.join(root, '.github/market-runs'), {recursive: true});
    git(['init', '-q', '--initial-branch=main']); await fs.writeFile(path.join(root, 'controller.txt'), 'reviewed\n');
    git(['add', '--all']); git(['commit', '-qm', 'fixture controller']); const parent = git(['rev-parse', 'HEAD']);
    await fs.writeFile(path.join(root, MARKER), JSON.stringify({version: 1, operation: OPERATION, approvedSourceSha: parent}));
    git(['add', '--all']); git(['commit', '-qm', 'fixture marker']); const head = git(['rev-parse', 'HEAD']);
    await fs.writeFile(eventPath, JSON.stringify({before: parent, after: head, ref: 'refs/heads/main', created: false, deleted: false, forced: false}));
    await run({root, environment: {...environment, GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'push', GITHUB_WORKFLOW_REF: WORKFLOW,
      GITHUB_JOB: 'inspect', GITHUB_REPOSITORY: 'jeep-jim/AvtoCena', GITHUB_REPOSITORY_ID: '1289722938',
      GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ATTEMPT: '1', GITHUB_SHA: head, GITHUB_EVENT_PATH: eventPath}});
  } finally { await fs.rm(directory, {recursive: true, force: true}); }
}

test('marker-only first push is required; verification has no network and failure output is fully redacted', async () => invocationFixture(async profile => {
  assert.equal(verifyDailyStateInvocation(profile).sourceSha, profile.environment.GITHUB_SHA);
  for (const [key, value] of [['GITHUB_EVENT_NAME', 'schedule'], ['GITHUB_EVENT_NAME', 'workflow_dispatch'],
    ['GITHUB_WORKFLOW_REF', 'other'], ['GITHUB_RUN_ATTEMPT', '2']]) {
    assert.throws(() => verifyDailyStateInvocation({...profile, environment: {...profile.environment, [key]: value}}));
  }
  let requests = 0; const output = [], fetcher = async () => { requests++; throw Error(privateText); };
  assert.equal(await dailyStateProbeMain({...profile, argv: ['--verify'], fetcher, output: row => output.push(row)}), 0);
  assert.equal(requests, 0);
  assert.equal(await dailyStateProbeMain({...profile, argv: ['--inspect'], fetcher, output: row => output.push(row)}), 1);
  assert.equal(requests, 1);
  assert.deepEqual(output[1], {version: 1, kind: 'china-daily-state-readonly-v1', targetRunId: TARGET_RUN,
    completed: false, errorCode: 'china_daily_state_probe_unavailable'});
  assert.ok(!JSON.stringify(output).includes(privateText));
}));

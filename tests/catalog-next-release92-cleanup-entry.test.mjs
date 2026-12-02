import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createChinaState, inspectChinaPublicationState} from '../scripts/catalog-next/china-state.mjs';
import {chinaRetentionLeaseOnlyStorage} from '../scripts/catalog-next/china-retention-entry.mjs';
import {RELEASE92_CLEANUP_PINS as P, RELEASE92_CLEANUP_MARKER, RELEASE92_CLEANUP_OPERATION,
  RELEASE92_CLEANUP_CI, RELEASE92_CLEANUP_WORKFLOW, RELEASE92_CLEANUP_REPORT, RELEASE92_CLEANUP_SOURCE_FILES,
  verifyRelease92FrozenSource, verifyRelease92CleanupInvocation, checkedRelease92Publication,
  release92CleanupSafeError, runRelease92Cleanup} from '../scripts/catalog-next/release92-cleanup-entry.mjs';
import {selectionAcceptanceEvidence} from './helpers/selection-state-acceptance-fixture.mjs';
import {miniAcceptanceEvidence} from './helpers/japan-mini-related-count-state-fixture.mjs';
import {selectionUsabilityLiveReport} from './helpers/selection-entry-fixture.mjs';

// Every receipt, ETag, nonce and transport below is synthetic. No production
// state, host request, supplied customer link or live authorization is used.
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const digest = value => hash(JSON.stringify(ordered(value)));
const copy = value => structuredClone(value), empty = () => ({found: false, etag: null, sha256: null, value: null});
const approved = 'a'.repeat(40), marker = 'b'.repeat(40), time = '2026-12-02T10:00:00.000Z';
const acceptedAt = '2026-12-02T09:30:00.000Z';
const originalWindow = {originalJobStartedAt: '2026-12-02T09:19:59Z', originalJobCompletedAt: '2026-12-02T09:48:08Z'};
const environment = () => ({GITHUB_REPOSITORY: P.repository, GITHUB_REPOSITORY_ID: String(P.repositoryId),
  GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ATTEMPT: '1', GITHUB_RUN_ID: '9000', GITHUB_SHA: marker,
  GITHUB_EVENT_NAME: 'push', GITHUB_JOB: 'cleanup', GITHUB_WORKFLOW_REF: P.repository + '/' + RELEASE92_CLEANUP_WORKFLOW + '@refs/heads/main',
  GITHUB_TOKEN: 'synthetic-token', RUNNER_TEMP: '/tmp', JSON_STORAGE_DRIVER: 'object'});
const markerInvocation = () => ({version: 1, event: 'push', sourceSha: marker, approvedSourceSha: approved, markerPath: RELEASE92_CLEANUP_MARKER});
const admission = () => ({...markerInvocation(), ...originalWindow, jobId: '9001', deadlineAt: '2026-12-02T10:28:00.000Z',
  originalArtifact: {id: P.resultArtifact, name: 'china-photo-code-release-result', bytes: P.resultBytes, digest: P.resultDigest},
  frozen: {frozenController: P.controller, frozenTree: P.controllerTree, approvedSourceSha: approved, originalExecutableBytesUnchanged: true},
  frozenControllerCi: {runId: P.requiredCi, sourceSha: P.controller}, focusedCi: {runId: '7001'}, currentCodeCi: {runId: '7002'}});
function gitFixture({head = marker, change = (_args, value) => value} = {}) {
  return args => {
    let value;
    if (args[0] === 'rev-parse') value = args[2] === 'HEAD' ? head + '\n'
      : args[1] === P.controller + '^{tree}' ? P.controllerTree + '\n'
        : args[1] === P.releaseMarker + '^{tree}' ? P.releaseMarkerTree + '\n' : assert.fail('unexpected revision');
    else if (args[0] === 'status' || args[0] === 'merge-base') value = '';
    else if (args[0] === 'cat-file') value = 'tree ' + 'c'.repeat(40) + '\nparent '
      + (args[2] === P.releaseMarker ? P.controller : args[2] === marker ? approved : assert.fail('unexpected parent')) + '\n\nfixture';
    else if (args[0] === 'ls-tree') value = '100644 blob ' + 'c'.repeat(40) + '\t' + args[4] + '\0';
    else if (args[0] === 'diff') {
      const from = args[6], to = args[7];
      value = from === P.controller && to === P.releaseMarker ? 'M\0.github/market-runs/catalog-next-china-photo-release.json\0'
        : from === P.releaseMarker && to === approved ? RELEASE92_CLEANUP_SOURCE_FILES.map(file => 'A\0' + file + '\0').join('')
          : from === approved && to === marker ? 'A\0' + RELEASE92_CLEANUP_MARKER + '\0' : assert.fail('unexpected diff');
    } else assert.fail('unexpected Git operation');
    return change(args, value);
  };
}
const repository = {id: P.repositoryId, full_name: P.repository};
const nativeRun = (id, sha, workflow, number = 1) => ({id: Number(id), run_number: number, run_attempt: 1,
  head_sha: sha, path: workflow, repository: copy(repository), head_repository: copy(repository), head_branch: 'main',
  event: 'push', status: 'completed', conclusion: 'success'});
const nativeJob = (id, run, sha, name) => ({id: Number(id), run_id: Number(run), run_attempt: 1, head_sha: sha, name,
  status: 'completed', conclusion: 'success', started_at: originalWindow.originalJobStartedAt, completed_at: originalWindow.originalJobCompletedAt});
const nativeArtifact = (id, run, sha, name, bytes, digest) => ({id: Number(id), name, size_in_bytes: bytes, digest,
  expired: false, workflow_run: {id: Number(run), head_sha: sha, head_branch: 'main', repository_id: P.repositoryId, head_repository_id: P.repositoryId}});
function nativeFixture(change = () => {}) {
  const documents = new Map([
    ['actions/runs/' + P.releaseRun, nativeRun(P.releaseRun, P.releaseMarker, P.releaseWorkflow, 92)],
    ['actions/jobs/' + P.releaseJob, nativeJob(P.releaseJob, P.releaseRun, P.releaseMarker, 'release')],
    ['actions/artifacts/' + P.resultArtifact, nativeArtifact(P.resultArtifact, P.releaseRun, P.releaseMarker, 'china-photo-code-release-result', P.resultBytes, P.resultDigest)],
    ['actions/runs/' + P.requiredCi, nativeRun(P.requiredCi, P.controller, P.codeCiWorkflow, 182)],
    ['actions/jobs/' + P.requiredCiJob, nativeJob(P.requiredCiJob, P.requiredCi, P.controller, 'verify')],
    ['actions/artifacts/' + P.ciArtifact, nativeArtifact(P.ciArtifact, P.requiredCi, P.controller, 'selection-social-preview-fixtures', P.ciArtifactBytes, P.ciArtifactDigest)],
    ['actions/runs/9000/jobs?filter=latest&per_page=100', {total_count: 1, jobs: [{id: 9001, run_id: 9000, run_attempt: 1,
      head_sha: marker, name: 'cleanup', status: 'in_progress', conclusion: null, started_at: time}]}],
  ]);
  for (const [workflow, id] of [[RELEASE92_CLEANUP_CI, '7001'], [P.codeCiWorkflow, '7002']]) {
    documents.set('actions/workflows/' + path.basename(workflow) + '/runs?branch=main&event=push&head_sha=' + approved + '&per_page=20',
      {total_count: 1, workflow_runs: [nativeRun(id, approved, workflow)]});
    documents.set('actions/runs/' + id + '/jobs?filter=latest&per_page=100',
      {total_count: 1, jobs: [nativeJob(Number(id) + 100, id, approved, 'verify')]});
  }
  change(documents);
  const reads = [];
  const fetcher = async (url, options) => {
    assert.equal(options.redirect, 'error'); assert(options.signal); assert.equal(options.headers.authorization, 'Bearer synthetic-token');
    const prefix = 'https://api.github.com/repos/' + P.repository + '/'; assert(url.startsWith(prefix));
    const key = url.slice(prefix.length); assert(documents.has(key), 'only fixed native reads are allowed'); reads.push(key);
    return new Response(JSON.stringify(documents.get(key)), {status: 200});
  };
  return {documents, reads, fetcher};
}
test('source admission freezes every 127 byte except four additive files and exact named checkpoint docs', () => {
  const proof = verifyRelease92FrozenSource({approvedSourceSha: approved, checkoutSha: marker, git: gitFixture()});
  assert.equal(proof.originalExecutableBytesUnchanged, true);
  const docs = ['AGENTS.md', 'docs/markets/current.md', 'docs/operations/2026-12-02-selection-usability.json', 'docs/operations/2026-12-02-staff-selection-entry.json'];
  assert.doesNotThrow(() => verifyRelease92FrozenSource({approvedSourceSha: approved, checkoutSha: marker, git: gitFixture({change: (args, value) =>
    args[0] === 'diff' && args[6] === P.releaseMarker ? value + docs.map(file => 'M\0' + file + '\0').join('') : value})}));
});
test('changed primitives, extra paths, missing files, wrong ancestors and symlink source cannot be approved', async t => {
  const mutations = {
    primitive: (a, v) => a[0] === 'diff' && a[6] === P.releaseMarker ? v + 'M\0scripts/catalog-next/release-host.py\0' : v,
    extra: (a, v) => a[0] === 'diff' && a[6] === P.releaseMarker ? v + 'A\0scripts/extra.mjs\0' : v,
    missing: (a, v) => a[0] === 'diff' && a[6] === P.releaseMarker ? 'A\0' + RELEASE92_CLEANUP_SOURCE_FILES[0] + '\0' : v,
    alteredBase: (a, v) => a[0] === 'rev-parse' && a[1] === P.controller + '^{tree}' ? '0'.repeat(40) : v,
    dirty: (a, v) => a[0] === 'status' ? ' M scripts/catalog-next/release-host.py' : v,
    symlink: (a, v) => a[0] === 'ls-tree' ? v.replace('100644', '120000') : v,
    nonAncestor: (a, v) => { if (a[0] === 'merge-base') throw Error('not an ancestor'); return v; },
  };
  for (const [name, change] of Object.entries(mutations)) await t.test(name, () =>
    assert.throws(() => verifyRelease92FrozenSource({approvedSourceSha: approved, checkoutSha: marker, git: gitFixture({change})})));
});
test('marker-only attempt1 requires original native release92, CI182 and both exact maintenance-source CIs', async () => {
  const f = nativeFixture();
  const result = await verifyRelease92CleanupInvocation({environment: environment(), git: gitFixture(), now: () => Date.parse(time),
    markerVerifier: input => { assert.equal(input.markerPath, RELEASE92_CLEANUP_MARKER); assert.equal(input.operation, RELEASE92_CLEANUP_OPERATION); return markerInvocation(); }, fetcher: f.fetcher});
  assert.equal(result.originalArtifact.digest, P.resultDigest); assert.equal(result.frozenControllerCi.runId, P.requiredCi);
  assert.equal(result.focusedCi.runId, '7001'); assert.equal(result.currentCodeCi.runId, '7002');
  assert.equal(result.deadlineAt, '2026-12-02T10:28:00.000Z'); assert.equal(f.reads.length, 11);
});
test('foreign/manual/replayed invocation, marker mutation, failed or substituted native authority are refused', async t => {
  for (const [key, value] of Object.entries({GITHUB_REPOSITORY: 'foreign/repo', GITHUB_REF: 'refs/heads/other',
    GITHUB_RUN_ATTEMPT: '2', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_JOB: 'release'})) await t.test(key, async () => {
    await assert.rejects(verifyRelease92CleanupInvocation({environment: {...environment(), [key]: value}, git: gitFixture(),
      markerVerifier: () => assert.fail('invalid invocation cannot read marker'), fetcher: () => assert.fail('no metadata read')}));
  });
  await assert.rejects(verifyRelease92CleanupInvocation({environment: environment(), git: gitFixture({change: (a, v) =>
    a[0] === 'diff' && a[6] === approved ? 'M\0' + RELEASE92_CLEANUP_MARKER + '\0' : v}), markerVerifier: markerInvocation,
  fetcher: () => assert.fail('repeated marker must stop before native authority')}));
  const changes = {
    pendingRelease: d => { d.get('actions/runs/' + P.releaseRun).status = 'in_progress'; },
    differentReleaseAttempt: d => { d.get('actions/runs/' + P.releaseRun).run_attempt = 2; },
    wrongReleaseHead: d => { d.get('actions/runs/' + P.releaseRun).head_sha = approved; },
    foreignRelease: d => { d.get('actions/runs/' + P.releaseRun).head_repository.id = 123; },
    failedOriginalCi: d => { d.get('actions/runs/' + P.requiredCi).conclusion = 'failure'; },
    substitutedArtifact: d => { d.get('actions/artifacts/' + P.resultArtifact).digest = 'sha256:' + '0'.repeat(64); },
    wrongArtifactRun: d => { d.get('actions/artifacts/' + P.ciArtifact).workflow_run.id = 99; },
    expiredArtifact: d => { d.get('actions/artifacts/' + P.resultArtifact).expired = true; },
    failedFocusedCi: d => { d.get('actions/runs/7001/jobs?filter=latest&per_page=100').jobs[0].conclusion = 'failure'; },
    failedCurrentCodeCi: d => { d.get('actions/runs/7002/jobs?filter=latest&per_page=100').jobs[0].conclusion = 'failure'; },
    wrongCurrentJob: d => { d.get('actions/runs/9000/jobs?filter=latest&per_page=100').jobs[0].head_sha = approved; },
  };
  for (const [name, change] of Object.entries(changes)) await t.test(name, async () => {
    const f = nativeFixture(change);
    await assert.rejects(verifyRelease92CleanupInvocation({environment: environment(), git: gitFixture(), markerVerifier: markerInvocation,
      fetcher: f.fetcher, now: () => Date.parse(time)}));
  });
  await assert.rejects(verifyRelease92CleanupInvocation({environment: environment(), git: gitFixture(), markerVerifier: markerInvocation,
    fetcher: nativeFixture().fetcher, now: () => Date.parse(time) + 28 * 60000}), /deadline/);
});

function evidence(reference, nonce, previous) {
  const original = miniAcceptanceEvidence(reference, nonce, previous, ({receipt}) => { receipt.acceptedAt = acceptedAt; });
  const speed = JSON.parse(original.browserSpeedBytes), details = JSON.parse(original.browserDetailsBytes);
  const receipt = JSON.parse(Buffer.from(original.hostReceiptBase64, 'base64'));
  const chassis = selectionUsabilityLiveReport({runtimeSha: reference.runtimeSha, nonce,
    oracleSha256: speed.oracleSha256, generationManifestSha256: reference.generationManifestSha256, checkedAt: speed.checkedAt});
  const raw = Buffer.from(JSON.stringify(chassis));
  Object.assign(details, {selectionUsabilityReportBase64: raw.toString('base64'), selectionUsabilityReportSha256: hash(raw)});
  const browserDetailsBytes = Buffer.from(JSON.stringify(details));
  Object.assign(receipt.browser, {detailsReportSha256: hash(browserDetailsBytes), reportSha256: hash(Buffer.concat([original.browserSpeedBytes, browserDetailsBytes]))});
  const encoded = Buffer.from(JSON.stringify(receipt));
  return {...original, hostReceiptBase64: encoded.toString('base64'), hostReceiptSha256: hash(encoded), browserDetailsBytes};
}
async function originalPublication() {
  const values = new Map(); let sequence = 0;
  const storage = {read: async name => copy(values.get(name) ?? empty()), async compareAndSwap(name, previous, value) {
    assert.equal((values.get(name) ?? empty()).etag, previous.etag);
    values.set(name, {found: true, etag: '"private-synthetic-' + ++sequence + '"', sha256: digest(value), value: copy(value)});
  }};
  const state = createChinaState({storage, now: () => acceptedAt});
  const generationOwner = {runId: '46686695610', attempt: '1', revision: '9d02b537b19ce9f7575cdd020d2d6c072652e586'};
  const reference = {market: 'china', generationId: P.generation, owner: generationOwner, receiptSha256: hash('synthetic source receipt'),
    sourceDescriptorSha256: hash('synthetic source descriptor'), generationManifestSha256: P.manifest, sourceCursor: P.sourceCursor,
    sourceObservedAt: P.sourceObservedAt, pricingRuntimeSha: P.pricingRuntime,
    runtimeSha: '03784d47d85a1e07edfecbb58c6ad8898889cdd3', imageId: 'sha256:0f2fef5f2c432409af036d5fc87a4d70e6f000c30b0536dd7bc2c9ad6f3abdd7'};
  let publication = {accepted: empty(), intent: empty()};
  for (const [index, runtime, image, owner] of [
    [1, reference.runtimeSha, reference.imageId, generationOwner],
    [2, P.retainedRuntime, P.retainedImage, {runId: '46838126461', attempt: '1', revision: '0efc6c95175a13425babe059bc87ec4ad6db7be9'}],
    [3, P.runtime, P.image, {runId: P.releaseRun, attempt: '1', revision: P.releaseMarker}],
  ]) {
    const nonce = String(index).repeat(32), candidate = {...reference, runtimeSha: runtime, imageId: image};
    const lease = await state.acquireLease({previous: await state.read('lease'), owner, nonce, expiresAt: '2026-12-02T10:30:00Z'});
    const staged = await state.reserve({lease, previous: publication.accepted, previousIntent: publication.intent,
      candidate, ...(index > 1 ? {transition: 'code-update'} : {})});
    publication = await state.commit({lease, ...staged, evidence: index === 1
      ? selectionAcceptanceEvidence(candidate, nonce, undefined, ({receipt}) => { receipt.acceptedAt = acceptedAt; })
      : evidence(candidate, nonce, publication.accepted)});
    await state.releaseLease({lease});
  }
  assert.equal(inspectChinaPublicationState(publication).status, 'resolved');
  checkedRelease92Publication(publication, originalWindow);
  return values;
}
const baseline = await originalPublication();
async function fixture() {
  const values = copy(baseline), writes = [], reports = [], calls = []; let sequence = 0, clock = Date.parse(time), timer;
  const f = {values, writes, reports, calls, beforeRead: null, onHost: null, onImage: null, afterWrite: null,
    clock: () => clock, setClock: value => { clock = value; }, heartbeat: () => timer(),
    replace(name, value) { values.set(name, {found: true, etag: '"replacement-private-' + ++sequence + '"', sha256: digest(value), value: copy(value)}); },
    view: () => copy({accepted: values.get('accepted'), intent: values.get('intent')})};
  const storage = {assertPrivateBucket: async () => ({verified: true}), async read(name) { await f.beforeRead?.(name); return copy(values.get(name) ?? empty()); },
    async compareAndSwap(name, previous, value) {
      assert.equal(name, 'lease', 'the maintenance entry can only write lease');
      const observed = values.get(name) ?? empty(); assert.equal(previous.etag, observed.etag); assert.equal(previous.sha256, observed.sha256);
      writes.push({name, value: copy(value)}); f.replace(name, value); await f.afterWrite?.(name, value);
    }};
  f.storage = storage;
  const maintenance = {
    async retireHost(args) {
      calls.push('host'); await args.assertAuthority(); assert.deepEqual(args.acceptedPublication, f.view());
      assert.deepEqual(args.previousAccepted, f.view().intent.value.previous); await f.onHost?.(args);
      return {completed: true, retiredContainers: 1, filesDeleted: 2, freedBytes: 200};
    },
    async retireTerminalAppImage(args) {
      calls.push('image'); await args.assertAuthority(); assert.deepEqual(await args.readState(), f.view());
      const target = args.publication.intent.value.previous.value.rollback;
      const result = {version: 1, kind: 'china-terminal-app-image-cleanup-v1', completed: true, status: 'removed', uncertain: false,
        imagesRemoved: 1, runtimeSha: target.runtimeSha, imageId: target.imageId, witnessSha256: digest(args.publication),
        diskFreeBytesBefore: 100, diskFreeBytesAfter: 200, measuredFreeBytesChange: 100, reason: 'exact_terminal_image'};
      await f.onImage?.(result, args); return result;
    },
  };
  f.maintenance = maintenance;
  const capabilities = {verifyInvocation: async () => admission(), readPlans: async () => ({}), createStorage: async () => storage,
    createMaintenance: args => { assert.equal(args.controllerSha, P.controller); return maintenance; }, begin: async () => {},
    writeReport: async value => { reports.push(copy(value)); }};
  f.args = {root: ROOT, environment: environment(), capabilities, now: () => new Date(clock).toISOString(),
    scheduleHeartbeat: fn => { timer = fn; return () => { timer = () => assert.fail('heartbeat stopped'); }; },
    fetcher: () => assert.fail('offline only')};
  f.run = () => runRelease92Cleanup(f.args); return f;
}
test('completion uses only lease writes and existing witness-derived phases, preserves exact state and emits private-safe fingerprints', async () => {
  const f = await fixture(), before = f.view(), report = await f.run();
  assert.equal(report.completed, true); assert.equal(report.status, 'complete'); assert.equal(report.leaseReleased, true);
  assert.deepEqual(f.calls, ['host', 'image']); assert.deepEqual(f.view(), before);
  assert(f.writes.length >= 2 && f.writes.every(row => row.name === 'lease'));
  assert.deepEqual(report.initialState, report.finalState); assert.equal(report.witnessSha256, report.finalWitnessSha256);
  assert.equal(report.originalIntentOwner.revision, P.releaseMarker); assert.notEqual(before.accepted.value.current.owner.runId, P.releaseRun);
  assert.equal(report.retiredTarget.imageId, before.intent.value.previous.value.rollback.imageId);
  assert(report.lease.freshVerifications > 1); assert.equal(report.lease.nonceSha256, report.leaseRelease.nonceSha256);
  assert.equal(report.leaseRelease.owner.revision, marker);
  const serialized = JSON.stringify(report);
  assert(!serialized.includes(before.intent.value.nonce)); assert(!serialized.includes('private-synthetic'));
  assert(!serialized.includes('hostReceiptBase64')); assert.equal(f.reports.length, 1);
});
test('protected and already-absent image outcomes finish without inventing a removal', async t => {
  for (const status of ['protected', 'already_absent']) await t.test(status, async () => {
    const f = await fixture(); f.onImage = result => Object.assign(result, {status, imagesRemoved: 0,
      diskFreeBytesAfter: 100, measuredFreeBytesChange: 0, reason: status === 'protected' ? 'pinned_image' : 'already_absent'});
    const report = await f.run(); assert.equal(report.completed, true); assert.equal(report.appImageCleanup.imagesRemoved, 0);
  });
});
test('wrong original owner, current/rollback tuple, partial receipt and unresolved publication cannot contact host', async t => {
  const mutations = {
    controllerInsteadOfMarker: v => { v.intent.value.owner.revision = P.controller; },
    wrongRun: v => { v.intent.value.owner.runId = '46838126461'; },
    wrongAttempt: v => { v.intent.value.owner.attempt = '2'; },
    wrongCurrentImage: v => { v.accepted.value.current.imageId = 'sha256:' + '0'.repeat(64); },
    wrongRollback: v => { v.accepted.value.rollback.runtimeSha = '0'.repeat(40); },
    wrongGeneration: v => { v.accepted.value.current.generationManifestSha256 = '0'.repeat(64); },
    missingProof: v => { delete v.accepted.value.current.proof; },
    incomplete: v => { v.intent.value.status = 'pending'; v.intent.value.resolution = null; },
  };
  for (const [name, mutate] of Object.entries(mutations)) await t.test(name, async () => {
    const f = await fixture(), view = f.view(); mutate(view);
    f.replace('accepted', view.accepted.value); f.replace('intent', view.intent.value);
    const report = await f.run(); assert.equal(report.completed, false); assert.deepEqual(f.calls, []);
    assert(f.writes.every(row => row.name === 'lease'));
  });
});
test('foreign held lease, deadline, changed ETag and replaced lease stop before a second phase', async t => {
  await t.test('busy', async () => {
    const f = await fixture(); f.replace('lease', {...f.values.get('lease').value, status: 'held', releasedAt: null, expiresAt: '2026-12-02T10:20:00Z'});
    const report = await f.run(); assert.equal(report.status, 'lease_busy'); assert.equal(report.completed, false);
    assert.deepEqual(f.calls, []); assert.deepEqual(f.writes, []);
  });
  await t.test('deadline', async () => {
    const f = await fixture(); f.onHost = () => f.setClock(Date.parse('2026-12-02T10:28:00.000Z'));
    const report = await f.run(); assert.equal(report.completed, false); assert.deepEqual(f.calls, ['host']);
  });
  await t.test('state-etag', async () => {
    const f = await fixture(); f.onHost = () => { f.values.get('accepted').etag = '"changed-private-etag"'; };
    const report = await f.run(); assert.equal(report.completed, false); assert.deepEqual(f.calls, ['host']);
  });
  await t.test('lease-replaced', async () => {
    const f = await fixture(); f.onHost = () => f.replace('lease', {...f.values.get('lease').value,
      owner: {runId: '9999', attempt: '1', revision: 'd'.repeat(40)}, nonce: 'e'.repeat(32)});
    const report = await f.run(); assert.equal(report.completed, false); assert.equal(report.leaseReleasePending, true);
    assert.deepEqual(f.calls, ['host']); assert.equal(f.writes.filter(row => row.value.status === 'released').length, 0);
  });
});
test('renewal reply or readback past the deadline cannot return host authority', async t => {
  for (const delay of ['renewal-reply', 'renewal-readback']) await t.test(delay, async () => {
    const f = await fixture(), before = f.view(); let renewalWritten = false;
    f.maintenance.retireHost = async args => {
      f.beforeRead = name => {
        if (name === 'intent') f.setClock(Date.parse('2026-12-02T10:11:00.000Z'));
        if (name === 'lease' && renewalWritten && delay === 'renewal-readback')
          f.setClock(Date.parse(admission().deadlineAt));
      };
      f.afterWrite = (_name, value) => {
        if (value.status === 'held') {
          renewalWritten = true;
          if (delay === 'renewal-reply') f.setClock(Date.parse(admission().deadlineAt));
        }
      };
      await args.assertAuthority();
      f.calls.push('host-authority-returned');
      return {completed: true, retiredContainers: 1, filesDeleted: 2, freedBytes: 200};
    };
    const report = await f.run();
    assert.equal(renewalWritten, true); assert.equal(report.completed, false);
    assert.deepEqual(report.failure, {phase: 'host_cleanup', code: 'deadline'});
    assert.deepEqual(f.calls, []); assert.deepEqual(f.view(), before);
    assert.equal(report.leaseReleased, true); assert(f.writes.every(row => row.name === 'lease'));
  });
});
test('host uncertainty or session close failure blocks image cleanup and is never retried', async () => {
  const f = await fixture(); f.onHost = () => { throw Error('synthetic private host path'); };
  const report = await f.run(); assert.equal(report.completed, false); assert.deepEqual(f.calls, ['host']);
  assert.equal(report.hostCleanup.uncertain, true); assert.equal(report.leaseReleased, true);
  assert(!JSON.stringify(report).includes('synthetic private host path'));
});
test('image uncertainty, swapped target/witness or incomplete result never become a completion', async t => {
  const mutations = {
    lostReply: () => { throw Object.assign(Error('private unknown reply'), {appImageCleanup: {version: 1,
      kind: 'china-terminal-app-image-cleanup-v1', completed: false, status: 'pending', uncertain: true, errorCode: 'transport_unknown'}}); },
    currentImage: r => { r.imageId = P.image; }, wrongWitness: r => { r.witnessSha256 = '0'.repeat(64); },
    incomplete: r => { r.completed = false; }, wrongCount: r => { r.imagesRemoved = 2; },
  };
  for (const [name, mutate] of Object.entries(mutations)) await t.test(name, async () => {
    const f = await fixture(); f.onImage = mutate; const report = await f.run();
    assert.equal(report.completed, false); assert.equal(report.status, 'pending'); assert.equal(report.leaseReleased, true);
    assert.deepEqual(f.calls, ['host', 'image']); assert.equal(report.appImageCleanup.completed, false);
    assert(!JSON.stringify(report).includes('private unknown reply'));
  });
});
test('fresh final authority and a confirmed own lease release remain mandatory after removal', async t => {
  await t.test('final-state-changed', async () => {
    const f = await fixture(); f.onImage = () => { f.values.get('intent').etag = '"new-private-intent"'; };
    const report = await f.run(); assert.equal(report.completed, false); assert.equal(report.protectedStateUnchanged, undefined);
  });
  await t.test('release-outcome-unknown', async () => {
    const f = await fixture(); f.afterWrite = (_name, value) => { if (value.status === 'released') {
      f.beforeRead = name => { if (name === 'lease') throw Error('unavailable private readback'); };
      throw Error('lost private reply');
    } };
    const report = await f.run(); assert.equal(report.completed, false); assert.equal(report.leaseReleasePending, true);
  });
  await t.test('lost-reply-confirmed-by-readback', async () => {
    const f = await fixture(); f.afterWrite = (_name, value) => { if (value.status === 'released') throw Error('lost private reply'); };
    const report = await f.run(); assert.equal(report.completed, true); assert.equal(report.leaseReleased, true);
    assert.equal(report.leaseRelease.status, 'released');
  });
});
test('least-capability storage cannot publish and maintenance cannot expose staging', async () => {
  const f = await fixture(), storage = chinaRetentionLeaseOnlyStorage(f.storage);
  assert.throws(() => storage.compareAndSwap('accepted', empty(), {}), /storage_scope/);
  assert.throws(() => storage.compareAndSwap('intent', empty(), {}), /storage_scope/);
  assert.throws(() => storage.read('generation'), /storage_scope/);
  f.maintenance.stageCodeRelease = () => assert.fail('never stage');
  const report = await f.run(); assert.equal(report.completed, false); assert.deepEqual(f.calls, []);
});
test('an existing report or once marker prevents repeat work and append-only evidence is not replaced', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'release92-cleanup-offline-')); t.after(() => fs.rm(root, {recursive: true, force: true}));
  const f = await fixture(); f.args.root = root; delete f.args.capabilities.begin; delete f.args.capabilities.writeReport;
  await fs.writeFile(path.join(root, RELEASE92_CLEANUP_REPORT), 'preserved original bytes\n');
  const report = await f.run(); assert.equal(report.completed, false); assert.deepEqual(f.calls, []); assert.deepEqual(f.writes, []);
  assert.equal(await fs.readFile(path.join(root, RELEASE92_CLEANUP_REPORT), 'utf8'), 'preserved original bytes\n');
});
test('sanitized failures never evaluate accessors or expose arbitrary state/host messages', () => {
  let reads = 0; const error = {};
  Object.defineProperty(error, 'message', {get() { reads++; throw Error('private'); }});
  assert.equal(release92CleanupSafeError(error), 'operation_failed'); assert.equal(reads, 0);
  assert.equal(release92CleanupSafeError(Error('release92_cleanup_changed')), 'changed');
  assert.equal(release92CleanupSafeError(Error('private-owner-url')), 'operation_failed');
});

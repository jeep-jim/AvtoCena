import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {inspectChinaPublicationState} from '../scripts/catalog-next/china-state.mjs';
import {chinaRetentionLeaseOnlyStorage} from '../scripts/catalog-next/china-retention-entry.mjs';
import {RELEASE123_CLEANUP_PINS as P, RELEASE123_CLEANUP_MARKER, RELEASE123_CLEANUP_OPERATION,
  RELEASE123_CLEANUP_CI, RELEASE123_CLEANUP_WORKFLOW, RELEASE123_CLEANUP_REPORT, RELEASE123_CLEANUP_SOURCE_FILES,
  verifyRelease123FrozenSource as actualFrozenSource, verifyRelease123CleanupInvocation as actualInvocation,
  verifyRelease123HistoricalAuthority, checkedRelease123Publication,
  release123CleanupSafeError, runRelease123Cleanup} from '../scripts/catalog-next/release123-cleanup-entry.mjs';
import {GEORGIA_LOCAL_CODE_SCOPE, GEORGIA_LOCAL_TIMING_POLICY} from '../scripts/catalog-next/georgia-local-code-scope.mjs';

// Every receipt, ETag, nonce and transport below is synthetic. No production
// state, host request, supplied customer link or live authorization is used.
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const digest = value => hash(JSON.stringify(ordered(value)));
const copy = value => structuredClone(value), empty = () => ({found: false, etag: null, sha256: null, value: null});
const approved = 'a'.repeat(40), marker = 'b'.repeat(40), time = '2026-12-08T01:00:00.000Z';
const acceptedAt = '2026-12-07T12:25:00.000Z';
const originalWindow = {originalJobStartedAt: '2026-12-07T11:52:58Z', originalJobCompletedAt: '2026-12-07T12:25:20Z'};
const environment = () => ({GITHUB_REPOSITORY: P.repository, GITHUB_REPOSITORY_ID: String(P.repositoryId),
  GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ATTEMPT: '1', GITHUB_RUN_ID: '9000', GITHUB_SHA: marker,
  GITHUB_EVENT_NAME: 'push', GITHUB_JOB: 'cleanup', GITHUB_WORKFLOW_REF: P.repository + '/' + RELEASE123_CLEANUP_WORKFLOW + '@refs/heads/main',
  GITHUB_TOKEN: 'synthetic-token', RUNNER_TEMP: '/tmp', JSON_STORAGE_DRIVER: 'object'});
const markerInvocation = () => ({version: 1, event: 'push', sourceSha: marker, approvedSourceSha: approved, markerPath: RELEASE123_CLEANUP_MARKER});
const admission = () => ({...markerInvocation(), ...originalWindow, jobId: '9001', deadlineAt: '2026-12-08T01:28:00.000Z',
  originalArtifact: {id: P.resultArtifact, name: 'china-photo-code-release-result', bytes: P.resultBytes, digest: P.resultDigest},
  frozen: {frozenController: P.controller, frozenTree: P.controllerTree, approvedSourceSha: approved, unchangedExecutableBytesExcept: ['scripts/catalog-next/release-host.py']},
  frozenControllerCi: {runId: P.requiredCi, sourceSha: P.controller}, focusedCi: {runId: '7001'}, currentCodeCi: {runId: '7002'}});
const hostFile = 'scripts/catalog-next/release-host.py';
// Synthetic source transport, as with Git/HTTP below. The production native CI
// calls --verify-source with the real SHA256 function and real committed bytes.
// This dated entry's unit contract must not repin a future unrelated host file.
const hostBefore = 'synthetic frozen host before', hostAfter = 'synthetic reviewed host after';
const sourceHash = value => value === hostBefore ? P.hostBeforeSha256 : value === hostAfter ? P.hostAfterSha256 : hash(value);
const verifyRelease123FrozenSource = args => actualFrozenSource({...args, sourceHash});
const verifyRelease123CleanupInvocation = args => actualInvocation({...args, sourceHash});

function gitFixture({head = marker, change = (_args, value) => value} = {}) {
  return args => {
    let value;
    if (args[0] === 'rev-parse') value = args[2] === 'HEAD' ? head + '\n'
      : args[1] === P.controller + '^{tree}' ? P.controllerTree + '\n'
        : args[1] === P.releaseMarker + '^{tree}' ? P.releaseMarkerTree + '\n'
          : args[1] === P.baseline + '^{tree}' ? P.baselineTree + '\n' : assert.fail('unexpected revision');
    else if (args[0] === 'show') value = args[1] === P.baseline + ':' + hostFile ? hostBefore
      : args[1] === approved + ':' + hostFile ? hostAfter : assert.fail('unexpected source');
    else if (args[0] === 'status' || args[0] === 'merge-base') value = '';
    else if (args[0] === 'cat-file') value = 'tree ' + 'c'.repeat(40) + '\nparent '
      + (args[2] === P.releaseMarker ? P.controller : args[2] === marker ? approved : assert.fail('unexpected parent')) + '\n\nfixture';
    else if (args[0] === 'ls-tree') value = '100644 blob ' + 'c'.repeat(40) + '\t' + args[4] + '\0';
    else if (args[0] === 'diff') {
      const from = args[6], to = args[7];
      value = from === P.controller && to === P.releaseMarker ? 'M\0.github/market-runs/catalog-next-china-photo-release.json\0'
        : from === P.baseline && to === approved ? RELEASE123_CLEANUP_SOURCE_FILES.map(file => 'A\0' + file + '\0').join('') + 'M\0' + hostFile + '\0'
          : from === approved && to === marker ? 'A\0' + RELEASE123_CLEANUP_MARKER + '\0' : assert.fail('unexpected diff');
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
    ['actions/runs/' + P.releaseRun, nativeRun(P.releaseRun, P.releaseMarker, P.releaseWorkflow, 123)],
    ['actions/jobs/' + P.releaseJob, nativeJob(P.releaseJob, P.releaseRun, P.releaseMarker, 'release')],
    ['actions/artifacts/' + P.resultArtifact, nativeArtifact(P.resultArtifact, P.releaseRun, P.releaseMarker, 'china-photo-code-release-result', P.resultBytes, P.resultDigest)],
    ['actions/runs/' + P.requiredCi, nativeRun(P.requiredCi, P.controller, P.codeCiWorkflow, 338)],
    ['actions/jobs/' + P.requiredCiJob, nativeJob(P.requiredCiJob, P.requiredCi, P.controller, 'verify')],
    ['actions/artifacts/' + P.ciArtifact, nativeArtifact(P.ciArtifact, P.requiredCi, P.controller, 'japan-shared-links-code-evidence', P.ciArtifactBytes, P.ciArtifactDigest)],
    ['actions/runs/9000/jobs?filter=latest&per_page=100', {total_count: 1, jobs: [{id: 9001, run_id: 9000, run_attempt: 1,
      head_sha: marker, name: 'cleanup', status: 'in_progress', conclusion: null, started_at: time}]}],
  ]);
  for (const [workflow, id] of [[RELEASE123_CLEANUP_CI, '7001'], [P.codeCiWorkflow, '7002']]) {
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
test('historical audit remains read-only after artifacts expire and cannot authorize cleanup', async () => {
  const f = nativeFixture();
  const result = await verifyRelease123HistoricalAuthority({environment: environment(), fetcher: f.fetcher});
  assert.equal(result.kind, 'release123-historical-authority-v1');
  assert.equal(result.historicalOnly, true);
  assert.equal(result.permitsCleanup, false);
  assert.equal(result.liveArtifactAdmissionRequired, true);
  assert.equal(result.pinnedArtifactIdentity.digest, P.resultDigest);
  assert.equal(result.frozenControllerCi.pinnedArtifactIdentity.digest, P.ciArtifactDigest);
  assert.deepEqual(f.reads, [
    'actions/runs/' + P.releaseRun,
    'actions/jobs/' + P.releaseJob,
    'actions/runs/' + P.requiredCi,
    'actions/jobs/' + P.requiredCiJob,
  ]);
  assert.equal(f.reads.some(value => value.includes('/artifacts/')), false);
});
test('source admission freezes the baseline except exact C7 host bytes, five additions and named status docs', () => {
  const proof = verifyRelease123FrozenSource({approvedSourceSha: approved, checkoutSha: marker, git: gitFixture()});
  assert.deepEqual(proof.unchangedExecutableBytesExcept, [hostFile]);
  assert.equal(proof.hostAfterSha256, P.hostAfterSha256);
  const docs = ['docs/markets/current.md', 'docs/operations/2026-12-08-code123-image-cleanup.json'];
  assert.doesNotThrow(() => verifyRelease123FrozenSource({approvedSourceSha: approved, checkoutSha: marker, git: gitFixture({change: (args, value) =>
    args[0] === 'diff' && args[6] === P.baseline ? value + docs.map(file => 'M\0' + file + '\0').join('') : value})}));
});
test('changed primitives, extra paths, missing files, wrong ancestors and symlink source cannot be approved', async t => {
  const mutations = {
    primitive: (a, v) => a[0] === 'diff' && a[6] === P.baseline ? v + 'M\0scripts/catalog-next/release-host.py\0' : v,
    extra: (a, v) => a[0] === 'diff' && a[6] === P.baseline ? v + 'A\0scripts/extra.mjs\0' : v,
    missing: (a, v) => a[0] === 'diff' && a[6] === P.baseline ? 'A\0' + RELEASE123_CLEANUP_SOURCE_FILES[0] + '\0' : v,
    changedHost: (a, v) => a[0] === 'show' && a[1] === approved + ':' + hostFile ? v + '# unknown edit' : v,
    historicalEntry: (a, v) => a[0] === 'diff' && a[6] === P.baseline ? v + 'M\0scripts/catalog-next/release92-cleanup-entry.mjs\0' : v,
    alteredBase: (a, v) => a[0] === 'rev-parse' && a[1] === P.controller + '^{tree}' ? '0'.repeat(40) : v,
    dirty: (a, v) => a[0] === 'status' ? ' M scripts/catalog-next/release-host.py' : v,
    symlink: (a, v) => a[0] === 'ls-tree' ? v.replace('100644', '120000') : v,
    nonAncestor: (a, v) => { if (a[0] === 'merge-base') throw Error('not an ancestor'); return v; },
  };
  for (const [name, change] of Object.entries(mutations)) await t.test(name, () =>
    assert.throws(() => verifyRelease123FrozenSource({approvedSourceSha: approved, checkoutSha: marker, git: gitFixture({change})})));
});
test('marker-only attempt1 requires original native CODE123, CI338 and both exact maintenance-source CIs', async () => {
  const f = nativeFixture();
  const result = await verifyRelease123CleanupInvocation({environment: environment(), git: gitFixture(), now: () => Date.parse(time),
    markerVerifier: input => { assert.equal(input.markerPath, RELEASE123_CLEANUP_MARKER); assert.equal(input.operation, RELEASE123_CLEANUP_OPERATION); return markerInvocation(); }, fetcher: f.fetcher});
  assert.equal(result.originalArtifact.digest, P.resultDigest); assert.equal(result.frozenControllerCi.runId, P.requiredCi);
  assert.equal(result.focusedCi.runId, '7001'); assert.equal(result.currentCodeCi.runId, '7002');
  assert.equal(result.deadlineAt, '2026-12-08T01:28:00.000Z'); assert.equal(f.reads.length, 11);
});
test('foreign/manual/replayed invocation, marker mutation, failed or substituted native authority are refused', async t => {
  for (const [key, value] of Object.entries({GITHUB_REPOSITORY: 'foreign/repo', GITHUB_REF: 'refs/heads/other',
    GITHUB_RUN_ATTEMPT: '2', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_JOB: 'release'})) await t.test(key, async () => {
    await assert.rejects(verifyRelease123CleanupInvocation({environment: {...environment(), [key]: value}, git: gitFixture(),
      markerVerifier: () => assert.fail('invalid invocation cannot read marker'), fetcher: () => assert.fail('no metadata read')}));
  });
  await assert.rejects(verifyRelease123CleanupInvocation({environment: environment(), git: gitFixture({change: (a, v) =>
    a[0] === 'diff' && a[6] === approved ? 'M\0' + RELEASE123_CLEANUP_MARKER + '\0' : v}), markerVerifier: markerInvocation,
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
    await assert.rejects(verifyRelease123CleanupInvocation({environment: environment(), git: gitFixture(), markerVerifier: markerInvocation,
      fetcher: f.fetcher, now: () => Date.parse(time)}));
  });
  await assert.rejects(verifyRelease123CleanupInvocation({environment: environment(), git: gitFixture(), markerVerifier: markerInvocation,
    fetcher: nativeFixture().fetcher, now: () => Date.parse(time) + 28 * 60000}), /deadline/);
});

function originalPublication() {
  const observation = (value, tag) => ({found: true, etag: '"private-synthetic-' + tag + '"', sha256: digest(value), value});
  const common = {market: 'china', generationId: P.generation,
    owner: {runId: '47597744314', attempt: '1', revision: '5'.repeat(40)},
    receiptSha256: hash('synthetic receipt'), sourceDescriptorSha256: hash('synthetic source'),
    generationManifestSha256: P.manifest, sourceCursor: P.sourceCursor,
    sourceObservedAt: P.sourceObservedAt, pricingRuntimeSha: P.pricingRuntime};
  function acceptedReference(runtimeSha, imageId, token, previous) {
    const reference = {...common, runtimeSha, imageId};
    const timing = {timingPolicy: GEORGIA_LOCAL_TIMING_POLICY, speedGateRequired: false, speedPassed: null, timingObserved: true};
    const receipt = {version: 1, kind: 'china-host-acceptance-v1', release: runtimeSha, pricingRuntimeSha: P.pricingRuntime,
      generationId: P.generation, generationManifestSha256: P.manifest, privateGenerationReceiptSha256: common.receiptSha256,
      sourceDescriptorSha256: common.sourceDescriptorSha256, sourceCursor: P.sourceCursor, sourceObservedAt: P.sourceObservedAt,
      imageId, nonce: token, acceptedAt, retainedContainerId: 'f'.repeat(64),
      browser: {release: runtimeSha, nonce: token, passed: true, functionalPassed: true,
        ...(previous ? timing : {speedPassed: true}), reportSha256: 'a'.repeat(64),
        speedReportSha256: 'b'.repeat(64), detailsReportSha256: 'c'.repeat(64)},
      ...(previous ? {transition: 'code-update', codeScope: GEORGIA_LOCAL_CODE_SCOPE, acceptancePolicy: GEORGIA_LOCAL_TIMING_POLICY,
        previousAcceptedETag: previous.etag, previousAcceptedStateSha256: previous.sha256,
        retainedRuntimeSha: previous.value.current.runtimeSha, retainedImageId: previous.value.current.imageId,
        georgiaRows: 14600, georgiaTarget: {generationId: 'gen_georgia_123_1', manifestSha256: 'a'.repeat(64)},
        preservedKoreaTarget: {generationId: 'gen_korea_123_1', manifestSha256: 'b'.repeat(64)},
        preservedUaeTarget: {generationId: 'gen_uae_123_1', manifestSha256: 'c'.repeat(64)},
        preservedGreenTarget: {generationId: 'gen_green_123_1', manifestSha256: 'd'.repeat(64)},
        georgiaBundledKnowledge: {version: 1, kind: 'georgia-accepted-bundled-knowledge-v1',
          runtimeSha: '1d5bb7455c162a65bf06e1b20f392122badfad66', runtimeTree: '7cd6380a11f4daf812974b06b44cc3aa0cb81248',
          imageId: previous.value.current.imageId, gitInventorySha256: '1eddf3a52c8c65d9b608e3784389d025750da28123f49c1010d804080775c393',
          receiptSha256: 'd'.repeat(64), files: 250, bytes: 1000, verifiedArchiveFiles: 270, verifiedArchiveBytes: 2000,
          archivesRead: 7, rootFilesystemReadOnly: false, mountOverridesPresent: false, filesystemEqualityVerified: true}} : {})};
    const bytes = Buffer.from(JSON.stringify(receipt));
    return {...reference, proof: {kind: 'china-accepted-proof-v1', hostReceiptBase64: bytes.toString('base64'), hostReceiptSha256: hash(bytes)}};
  }
  function acceptedState(reference, token, previous, intentSha256, revision) {
    return {version: 1, kind: 'china-accepted-state-v1', market: 'china', revision, current: reference,
      rollback: previous?.value.current ?? null, pending: null,
      commit: {nonce: token, intentSha256, previousETag: previous?.etag ?? null,
        previousStateSha256: previous?.sha256 ?? null, acceptedAt}};
  }
  const c6 = acceptedReference(P.targetRuntime, P.targetImage, '1'.repeat(32));
  const first = observation(acceptedState(c6, '1'.repeat(32), null, 'a'.repeat(64), 2), 'c6');
  const c7 = acceptedReference(P.retainedRuntime, P.retainedImage, '2'.repeat(32), first);
  const previous = observation(acceptedState(c7, '2'.repeat(32), first, 'b'.repeat(64), 4), 'c7');
  const current = acceptedReference(P.runtime, P.image, '3'.repeat(32), previous);
  const {proof, ...candidate} = current;
  const intent = {version: 1, kind: 'china-publication-intent-v1', market: 'china', revision: 3,
    nonce: '3'.repeat(32), owner: {runId: P.releaseRun, attempt: '1', revision: P.releaseMarker},
    createdAt: acceptedAt, candidate, previous, transition: 'code-update', status: 'pending', resolution: null};
  const accepted = observation(acceptedState(current, intent.nonce, previous, digest(intent), 6), 'japan');
  intent.status = 'committed';
  intent.resolution = {kind: 'accepted', at: acceptedAt, acceptedETag: accepted.etag,
    acceptedSha256: accepted.sha256, hostReceiptSha256: proof.hostReceiptSha256};
  const savedIntent = observation(intent, 'intent');
  const lease = observation({version: 1, kind: 'china-market-lease-v1', market: 'china', epoch: 3,
    owner: copy(intent.owner), nonce: intent.nonce, status: 'released', acquiredAt: '2026-12-07T12:00:00.000Z',
    expiresAt: '2026-12-07T12:40:00.000Z', releasedAt: acceptedAt}, 'lease');
  const publication = {accepted, intent: savedIntent};
  assert.equal(inspectChinaPublicationState(publication).status, 'resolved');
  checkedRelease123Publication(publication, originalWindow);
  return new Map([['accepted', accepted], ['intent', savedIntent], ['lease', lease]]);
}
const baseline = await originalPublication();
async function fixture() {
  const values = copy(baseline), writes = [], reports = [], calls = []; let sequence = 0, clock = Date.parse(time), timer;
  const f = {values, writes, reports, calls, beforeRead: null, onImage: null, afterWrite: null,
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
    async retireTerminalAppImage(args) {
      calls.push('image'); await args.assertAuthority(); assert.deepEqual(await args.readState(), f.view());
      const target = args.publication.intent.value.previous.value.rollback;
      const result = {version: 1, kind: 'china-terminal-app-image-cleanup-v1', completed: true, status: 'removed', uncertain: false,
        imagesRemoved: 1, runtimeSha: target.runtimeSha, imageId: target.imageId, witnessSha256: digest(args.publication),
        diskFreeBytesBefore: 100, diskFreeBytesAfter: 200, measuredFreeBytesChange: 100, reason: 'exact_terminal_image'};
      await f.onImage?.(result, args); await args.assertAuthority(); return result;
    },
  };
  f.maintenance = maintenance;
  const capabilities = {verifyInvocation: async () => admission(), readPlans: async () => ({}), createStorage: async () => storage,
    createMaintenance: args => { assert.equal(args.controllerSha, approved); return maintenance; }, begin: async () => {},
    writeReport: async value => { reports.push(copy(value)); }};
  f.args = {root: ROOT, environment: environment(), capabilities, now: () => new Date(clock).toISOString(),
    scheduleHeartbeat: fn => { timer = fn; return () => { timer = () => assert.fail('heartbeat stopped'); }; },
    fetcher: () => assert.fail('offline only')};
  f.run = () => runRelease123Cleanup(f.args); return f;
}
test('completion uses only lease writes and the existing witness-derived image phase, preserves exact state and emits private-safe fingerprints', async () => {
  const f = await fixture(), before = f.view(), report = await f.run();
  assert.equal(report.completed, true); assert.equal(report.status, 'complete'); assert.equal(report.leaseReleased, true);
  assert.deepEqual(f.calls, ['image']); assert.deepEqual(f.view(), before);
  assert(f.writes.length >= 2 && f.writes.every(row => row.name === 'lease'));
  assert.deepEqual(report.initialState, report.finalState); assert.equal(report.witnessSha256, report.finalWitnessSha256);
  assert.equal(report.originalIntentOwner.revision, P.releaseMarker);
  assert.equal(report.containerRemovals, 0); assert.equal(report.bulkFileDeletions, 0);
  assert.equal(report.appImageCleanupPending, false); assert.notEqual(before.accepted.value.current.owner.runId, P.releaseRun);
  assert.equal(report.retiredTarget.imageId, before.intent.value.previous.value.rollback.imageId);
  assert(report.lease.freshVerifications > 1); assert.equal(report.lease.nonceSha256, report.leaseRelease.nonceSha256);
  assert.equal(report.leaseRelease.owner.revision, marker);
  const serialized = JSON.stringify(report);
  assert(!serialized.includes(before.intent.value.nonce)); assert(!serialized.includes('private-synthetic'));
  assert(!serialized.includes('hostReceiptBase64')); assert.equal(f.reports.length, 1);
});
test('protected images remain pending; already-absent images finish without inventing a removal', async t => {
  for (const status of ['protected', 'already_absent']) await t.test(status, async () => {
    const f = await fixture(); f.onImage = result => Object.assign(result, {status, imagesRemoved: 0,
      diskFreeBytesAfter: 100, measuredFreeBytesChange: 0, reason: status === 'protected' ? 'pinned_image' : 'already_absent'});
    const report = await f.run(); assert.equal(report.completed, status === 'already_absent');
    assert.equal(report.appImageCleanupPending, status === 'protected');
    assert.equal(report.appImageCleanup.imagesRemoved, 0);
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
test('foreign held lease, deadline, changed ETag and replaced lease cannot authorize or confirm image retirement', async t => {
  await t.test('busy', async () => {
    const f = await fixture(); f.replace('lease', {...f.values.get('lease').value, status: 'held', releasedAt: null, expiresAt: '2026-12-08T01:20:00Z'});
    const report = await f.run(); assert.equal(report.status, 'lease_busy'); assert.equal(report.completed, false);
    assert.deepEqual(f.calls, []); assert.deepEqual(f.writes, []);
  });
  await t.test('deadline', async () => {
    const f = await fixture(); f.onImage = () => f.setClock(Date.parse('2026-12-08T01:28:00.000Z'));
    const report = await f.run(); assert.equal(report.completed, false); assert.deepEqual(f.calls, ['image']);
  });
  await t.test('state-etag', async () => {
    const f = await fixture(); f.onImage = () => { f.values.get('accepted').etag = '"changed-private-etag"'; };
    const report = await f.run(); assert.equal(report.completed, false); assert.deepEqual(f.calls, ['image']);
  });
  await t.test('lease-replaced', async () => {
    const f = await fixture(); f.onImage = () => f.replace('lease', {...f.values.get('lease').value,
      owner: {runId: '9999', attempt: '1', revision: 'd'.repeat(40)}, nonce: 'e'.repeat(32)});
    const report = await f.run(); assert.equal(report.completed, false); assert.equal(report.leaseReleasePending, true);
    assert.deepEqual(f.calls, ['image']); assert.equal(f.writes.filter(row => row.value.status === 'released').length, 0);
  });
});
test('renewal reply or readback past the deadline cannot return host authority', async t => {
  for (const delay of ['renewal-reply', 'renewal-readback']) await t.test(delay, async () => {
    const f = await fixture(), before = f.view(); let renewalWritten = false;
    f.maintenance.retireTerminalAppImage = async args => {
      f.beforeRead = name => {
        if (name === 'intent') f.setClock(Date.parse('2026-12-08T01:11:00.000Z'));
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
      f.calls.push('image-authority-returned');
      return {completed: true, retiredContainers: 1, filesDeleted: 2, freedBytes: 200};
    };
    const report = await f.run();
    assert.equal(renewalWritten, true); assert.equal(report.completed, false);
    assert.deepEqual(report.failure, {phase: 'image_cleanup', code: 'deadline'});
    assert.deepEqual(f.calls, []); assert.deepEqual(f.view(), before);
    assert.equal(report.leaseReleased, true); assert(f.writes.every(row => row.name === 'lease'));
  });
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
    assert.deepEqual(f.calls, ['image']); assert.equal(report.appImageCleanup.completed, false);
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
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'release123-cleanup-offline-')); t.after(() => fs.rm(root, {recursive: true, force: true}));
  const f = await fixture(); f.args.root = root; delete f.args.capabilities.begin; delete f.args.capabilities.writeReport;
  await fs.writeFile(path.join(root, RELEASE123_CLEANUP_REPORT), 'preserved original bytes\n');
  const report = await f.run(); assert.equal(report.completed, false); assert.deepEqual(f.calls, []); assert.deepEqual(f.writes, []);
  assert.equal(await fs.readFile(path.join(root, RELEASE123_CLEANUP_REPORT), 'utf8'), 'preserved original bytes\n');
});
test('sanitized failures never evaluate accessors or expose arbitrary state/host messages', () => {
  let reads = 0; const error = {};
  Object.defineProperty(error, 'message', {get() { reads++; throw Error('private'); }});
  assert.equal(release123CleanupSafeError(error), 'operation_failed'); assert.equal(reads, 0);
  assert.equal(release123CleanupSafeError(Error('release123_cleanup_changed')), 'changed');
  assert.equal(release123CleanupSafeError(Error('private-owner-url')), 'operation_failed');
});
test('an unrecorded result cannot be reported as a completed cleanup', async () => {
  const f = await fixture();
  f.args.capabilities.writeReport = async () => { throw Error('private output failure'); };
  const report = await f.run();
  assert.equal(report.completed, false); assert.equal(report.status, 'pending');
  assert.equal(report.appImageCleanupPending, true); assert.equal(report.leaseReleased, true);
  assert.deepEqual(report.failure, {phase: 'report', code: 'report'});
  assert(!JSON.stringify(report).includes('private output failure'));
  assert.deepEqual(f.calls, ['image']);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {CHINA_STATE_KEYS} from '../scripts/catalog-next/china-state.mjs';
import {MARKER, OPERATION, WORKFLOW, TARGETS, RETAINED_RUNTIME, createFixedGithubControl, createPrivateSnapshots,
  pauseFixedQueue, verifyPauseInvocation, pauseQueueMain} from '../scripts/catalog-next/pause-china-daily-for-japan-20261129.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const bytes = value => Buffer.from(JSON.stringify(ordered(value)));
const copy = value => structuredClone(value);
const absent = () => ({found: false, etag: null, sha256: null, value: null});
const observation = value => ({found: true, etag: '"private-state-etag"', sha256: sha(bytes(value)), value});
const privateText = 'PRIVATE-CANARY https://commercial.invalid/source?secret=hidden';
const token = 'cafebabedeadbeef'.repeat(2), leaseNonce = 'feedfacecafebeef'.repeat(2);
const environment = {GITHUB_TOKEN: 'github-token-canary', YC_OBJECT_STORAGE_ENDPOINT: 'https://s3.regru.cloud',
  YC_OBJECT_STORAGE_REGION: 'us-east-1', YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751',
  YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/', YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'fixture-key',
  YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: 'private-reg-key-canary'};
const acl = '<AccessControlPolicy><Owner><ID>owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';

function stateFixture() {
  const at = '2026-11-29T18:00:00.000Z', previousOwner = {runId: '9000', attempt: '1', revision: '1'.repeat(40)};
  const ref = {market: 'china', generationId: 'gen_china_9000_1', owner: previousOwner,
    receiptSha256: sha('receipt'), sourceDescriptorSha256: sha('source'), generationManifestSha256: sha('generation'),
    sourceCursor: 555777, sourceObservedAt: '2026-11-28T14:00:00.000Z', runtimeSha: RETAINED_RUNTIME,
    pricingRuntimeSha: '6'.repeat(40), imageId: 'sha256:' + '4'.repeat(64)};
  const pending = {version: 1, kind: 'china-publication-intent-v1', market: 'china', revision: 1, nonce: token,
    owner: previousOwner, createdAt: '2026-11-29T17:59:00.000Z', candidate: ref, previous: absent(), status: 'pending', resolution: null};
  const receipt = {version: 1, kind: 'china-host-acceptance-v1', release: ref.runtimeSha,
    pricingRuntimeSha: ref.pricingRuntimeSha, generationId: ref.generationId, generationManifestSha256: ref.generationManifestSha256,
    privateGenerationReceiptSha256: ref.receiptSha256, sourceDescriptorSha256: ref.sourceDescriptorSha256,
    imageId: ref.imageId, sourceCursor: ref.sourceCursor, sourceObservedAt: ref.sourceObservedAt, nonce: token,
    acceptedAt: at, retainedContainerId: '5'.repeat(64), privateContext: privateText,
    browser: {release: ref.runtimeSha, nonce: token, passed: true, functionalPassed: true, speedPassed: true,
      reportSha256: sha('browser'), speedReportSha256: sha('speed'), detailsReportSha256: sha('details')}};
  const raw = Buffer.from(JSON.stringify(receipt));
  const proof = {kind: 'china-accepted-proof-v1', hostReceiptBase64: raw.toString('base64'), hostReceiptSha256: sha(raw)};
  const accepted = observation({version: 1, kind: 'china-accepted-state-v1', market: 'china', revision: 1,
    current: {...ref, proof}, rollback: null, commit: {nonce: token, intentSha256: sha(bytes(pending)),
      previousETag: null, previousStateSha256: null, acceptedAt: at}, pending: null});
  const intent = observation({...pending, status: 'committed', resolution: {kind: 'accepted', at,
    acceptedETag: accepted.etag, acceptedSha256: accepted.sha256, hostReceiptSha256: proof.hostReceiptSha256}});
  const lease = observation({version: 1, kind: 'china-market-lease-v1', market: 'china', epoch: 4,
    owner: {runId: TARGETS.china.id, attempt: '1', revision: TARGETS.china.sha}, nonce: leaseNonce,
    status: 'held', acquiredAt: '2026-11-29T17:53:29.676Z', expiresAt: '2026-11-29T19:10:00.000Z', releasedAt: null});
  return {accepted, intent, lease};
}
function changedPublication(snapshot) {
  const next = copy(snapshot); next.accepted = observation({...next.accepted.value, revision: 2});
  next.intent = observation({...next.intent.value, resolution: {...next.intent.value.resolution,
    acceptedETag: next.accepted.etag, acceptedSha256: next.accepted.sha256}});
  return next;
}

function harness(options = {}) {
  let time = Date.parse('2026-11-29T18:58:00.000Z'), snapshotNumber = -1;
  const baseline = stateFixture(), middle = copy(baseline), last = copy(baseline);
  middle.lease.value.expiresAt = '2026-11-29T19:12:00.000Z'; last.lease.value.expiresAt = '2026-11-29T19:15:00.000Z';
  const states = options.states ?? [baseline, middle, last];
  const calls = [], events = [], posted = {japan: false, china: false}, polls = {japan: 0, china: 0};
  const runPayload = which => {
    let status = which === 'japan' ? 'pending' : 'in_progress', conclusion = null;
    if (posted[which]) {
      polls[which]++;
      if (!(which === 'china' && options.chinaNeverTerminal) && polls[which] > 1) {
        status = 'completed'; conclusion = which === 'china' ? options.chinaConclusion ?? 'cancelled' : 'cancelled';
        events.push(which + '_terminal');
      }
    }
    const target = TARGETS[which], repo = {id: 1289722938, full_name: 'jeep-jim/AvtoCena'};
    return {id: Number(target.id), head_sha: target.sha, event: target.event, run_attempt: 1, head_branch: 'main',
      path: target.workflow, repository: repo, head_repository: repo, status, conclusion,
      created_at: '2026-11-29T17:50:00Z', updated_at: new Date(time).toISOString(), privateText,
      ...(options.runOverrides?.[which] ?? {})};
  };
  const fetcher = async (url, init) => {
    const u = new URL(url); calls.push({url, method: init.method});
    if (u.origin === 'https://s3.regru.cloud') {
      assert.equal(init.method, 'GET');
      if (u.pathname === '/avtocena-staging-8120751' && u.searchParams.has('acl')) {
        snapshotNumber++; events.push('snapshot_' + (snapshotNumber + 1));
      }
      if (options.failSnapshot === snapshotNumber + 1) throw Error(privateText);
      const name = Object.keys(CHINA_STATE_KEYS).find(key => u.pathname.endsWith('/' + CHINA_STATE_KEYS[key]));
      if (u.searchParams.has('acl')) return new Response(acl, {status: name && !states[snapshotNumber][name].found ? 404 : 200});
      if (u.searchParams.has('policy')) return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>', {status: 404});
      assert.ok(name); const saved = states[snapshotNumber][name];
      return saved.found ? new Response(bytes(saved.value), {headers: {etag: saved.etag}}) : new Response('', {status: 404});
    }
    assert.equal(u.origin, 'https://api.github.com');
    const which = Object.keys(TARGETS).find(name => u.pathname.includes('/runs/' + TARGETS[name].id)); assert.ok(which);
    if (init.method === 'POST') {
      assert.ok(u.pathname.endsWith('/cancel')); assert.equal(u.search, '');
      events.push('post_' + which); posted[which] = true;
      if (options.postThrows === which) throw Error(privateText);
      return new Response('', {status: options.postStatus ?? 202});
    }
    assert.equal(init.method, 'GET');
    if (u.pathname.endsWith('/jobs')) {
      assert.equal(which, 'japan'); assert.equal(u.search, '?filter=all&per_page=1');
      events.push(posted.japan ? 'jobs_after_japan' : 'jobs_before_japan');
      const count = posted.japan ? options.jobsAfter ?? 0 : options.jobsBefore ?? 0;
      return Response.json({total_count: count, jobs: count ? [{id: 123}] : []});
    }
    events.push('get_' + which); return Response.json(runPayload(which));
  };
  const clock = () => time;
  const github = createFixedGithubControl({environment, fetcher, clock});
  const snapshot = createPrivateSnapshots({environment, fetcher});
  return {calls, events, polls, states, github, snapshot, clock, run: () => pauseFixedQueue({github, snapshot, clock,
    delay: async ms => { time += ms; events.push('wait_' + ms); }})};
}

test('normal cancel sends exactly Japan then China, waits for terminals, and reads all private post-state without mutation', async () => {
  const h = harness(), result = await h.run();
  assert.equal(result.completed, true); assert.equal(result.status, 'cancelled_waiting_for_lease_expiry');
  assert.equal(result.japanCancelAccepted, true); assert.equal(result.japanTerminalCancelled, true);
  assert.equal(result.chinaCancelAccepted, true); assert.equal(result.chinaTerminalObserved, true);
  assert.equal(result.postTerminalStateRead, true); assert.equal(result.acceptedIntentUnchanged, true);
  assert.equal(result.leaseHolderUnchanged, true); assert.equal(result.leaseReleased, false);
  assert.equal(result.permitsActivation, false); assert.equal(result.permitsLeaseMutation, false); assert.equal(result.hostPhaseProven, false);
  const posts = h.calls.filter(x => x.method === 'POST');
  assert.deepEqual(posts.map(x => x.url), Object.values(TARGETS).map(x => 'https://api.github.com/repos/jeep-jim/AvtoCena/actions/runs/' + x.id + '/cancel'));
  assert.equal(h.calls.filter(x => x.url.startsWith('https://s3.regru.cloud/')).length, 24);
  assert.ok(h.events.indexOf('japan_terminal') < h.events.indexOf('snapshot_2'));
  assert.ok(h.events.indexOf('jobs_after_japan') < h.events.indexOf('snapshot_2'));
  assert.ok(h.events.indexOf('snapshot_2') < h.events.indexOf('post_china'));
  assert.ok(h.events.indexOf('china_terminal') < h.events.indexOf('snapshot_3'));
  assert.ok(h.polls.japan >= 2 && h.polls.china >= 2, 'HTTP202 is not terminal completion');
  const output = JSON.stringify(result);
  for (const secret of [token, leaseNonce, 'private-state-etag', 'hostReceipt', privateText, 'commercial.invalid',
    environment.GITHUB_TOKEN, environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY, 'catalog/market-rebuild']) assert.ok(!output.includes(secret), secret);
});

test('released same holder is reported separately and still never authorizes activation', async () => {
  const states = [stateFixture(), stateFixture(), stateFixture()];
  states[2].lease.value.status = 'released'; states[2].lease.value.releasedAt = '2026-11-29T18:58:09.000Z';
  const result = await harness({states}).run();
  assert.equal(result.status, 'cancelled_state_unchanged'); assert.equal(result.leaseReleased, true);
  assert.equal(result.leaseHolderUnchanged, true); assert.equal(result.permitsActivation, false);
});

test('wrong run identity, attempt, workflow, event, active Japan or existing jobs prevent every POST', async () => {
  for (const options of [{jobsBefore: 1}, ...[
    ['japan', {status: 'in_progress'}], ['japan', {head_sha: '0'.repeat(40)}], ['japan', {run_attempt: 2}],
    ['japan', {path: '.github/workflows/another.yml'}], ['japan', {repository: {id: 1, full_name: 'other/repo'}}],
    ['china', {event: 'push'}], ['china', {status: 'completed', conclusion: 'success'}],
  ].map(([which, value]) => ({runOverrides: {[which]: value}}))]) {
    const h = harness(options), report = await h.run();
    assert.equal(report.completed, false); assert.equal(h.calls.filter(x => x.method === 'POST').length, 0);
  }
});

test('pending publication, target intent and wrong, expired or foreign lease fail initial private guards', async () => {
  for (const mutate of [
    s => { s.accepted.value.pending = {nonce: leaseNonce, intentSha256: sha('intent'), candidateSha256: sha('candidate'), createdAt: '2026-11-29T18:57:00.000Z'}; },
    s => { s.intent.value.owner.runId = TARGETS.china.id; },
    s => { s.lease.value.owner.revision = 'f'.repeat(40); },
    s => { s.lease.value.owner.attempt = '2'; },
    s => { s.lease.value.owner.runId = '9001'; },
    s => { s.lease.value.expiresAt = '2026-11-29T18:57:00.000Z'; },
  ]) {
    const states = [stateFixture()]; mutate(states[0]);
    const h = harness({states}), report = await h.run();
    assert.equal(report.completed, false); assert.equal(h.calls.filter(x => x.method === 'POST').length, 0);
  }
});

test('publication or holder races after Japan cancellation prevent the China POST', async () => {
  for (const change of [s => changedPublication(s), s => { s.lease.value.nonce = 'a'.repeat(32); return s; },
    s => { s.lease.value.epoch++; return s; }]) {
    const baseline = stateFixture(), states = [baseline, change(copy(baseline))];
    const h = harness({states}), report = await h.run();
    assert.deepEqual(h.events.filter(x => x.startsWith('post_')), ['post_japan']);
    assert.equal(report.status, 'stopped_before_china_cancel'); assert.equal(report.chinaCancelRequested, false);
  }
  const h = harness({jobsAfter: 1}), result = await h.run();
  assert.deepEqual(h.events.filter(x => x.startsWith('post_')), ['post_japan']);
  assert.equal(result.errorCode, 'japan_jobs_present');
});

test('post-terminal changed publication or lease requires standard reconciliation, including vanished lease', async () => {
  for (const change of [s => changedPublication(s), s => { s.lease.value.nonce = 'a'.repeat(32); return s; },
    s => { s.lease = absent(); return s; }]) {
    const baseline = stateFixture(), h = harness({states: [baseline, copy(baseline), change(copy(baseline))]}), result = await h.run();
    assert.equal(result.status, 'needs_standard_reconciliation'); assert.equal(result.completed, false);
    assert.equal(result.postTerminalStateRead, true); assert.equal(result.permitsActivation, false);
    assert.equal(h.events.filter(x => x.startsWith('post_')).length, 2);
  }
});

test('natural terminal outcome still gets mandatory state check and is never called cancelled', async () => {
  const h = harness({chinaConclusion: 'success'}), result = await h.run();
  assert.equal(result.chinaConclusion, 'success'); assert.equal(result.postTerminalStateRead, true);
  assert.equal(result.completed, false); assert.equal(result.status, 'needs_standard_reconciliation');
  assert.equal(h.calls.filter(x => x.url.startsWith('https://s3.regru.cloud/')).length, 24);
});

test('ordinary cancellation waits at most five minutes after China POST, never force-cancels or retries', async () => {
  const h = harness({chinaNeverTerminal: true}), start = h.clock(), result = await h.run();
  assert.equal(result.chinaCancelAccepted, true); assert.equal(result.chinaTerminalObserved, false);
  assert.equal(result.postTerminalStateRead, false); assert.equal(result.status, 'needs_standard_reconciliation');
  assert.equal(result.errorCode, 'poll_deadline'); assert.equal(h.clock() - start, 305000);
  assert.equal(h.polls.china, 60); assert.deepEqual(h.events.filter(x => x.startsWith('post_')), ['post_japan', 'post_china']);
  assert.ok(h.calls.every(x => !x.url.includes('force-cancel')));
});

test('uncertain POST and unavailable post-state retain fixed errors without replay or leaking private exception text', async () => {
  for (const options of [{postThrows: 'china'}, {failSnapshot: 3}]) {
    const h = harness(options), report = await h.run();
    assert.equal(report.completed, false); assert.equal(report.status, 'needs_standard_reconciliation');
    assert.equal(report.errorCode, 'observation_or_transport_failed');
    assert.deepEqual(h.events.filter(x => x.startsWith('post_')), ['post_japan', 'post_china']);
    assert.ok(!JSON.stringify(report).includes(privateText));
  }
});

test('API capability allows only fixed runs and single ordered cancel202 calls', async () => {
  const h = harness(); assert.deepEqual(Object.keys(h.github).sort(), ['cancel', 'japanJobsZero', 'readRun']);
  await assert.rejects(h.github.readRun('foreign')); await assert.rejects(h.github.cancel('china'));
  assert.equal(h.calls.length, 0);
  await h.github.cancel('japan'); await assert.rejects(h.github.cancel('japan')); await h.github.cancel('china');
  await assert.rejects(h.github.cancel('china')); assert.equal(h.calls.length, 2);
  const failed = harness({postStatus: 409});
  await assert.rejects(failed.github.cancel('japan')); await assert.rejects(failed.github.cancel('japan'));
  assert.equal(failed.calls.length, 1);
});

test('snapshot capability has exactly three eight-GET reads and no fourth read', async () => {
  const h = harness(); await h.snapshot(); await h.snapshot(); await h.snapshot();
  await assert.rejects(h.snapshot(), /state_snapshot_budget/); assert.equal(h.calls.length, 24);
});

test('fixed main marker verifies without credentials; manual, scheduled and replay invocation cannot control runs', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'fixed-queue-pause-'));
  const root = path.join(directory, 'repo'), eventPath = path.join(directory, 'event.json');
  const git = args => execFileSync('git', ['-c', 'user.name=Pause fixture', '-c', 'user.email=fixture@example.invalid', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
  try {
    await fs.mkdir(path.join(root, '.github/market-runs'), {recursive: true}); git(['init', '-q', '--initial-branch=main']);
    await fs.writeFile(path.join(root, 'controller.txt'), 'reviewed\n'); git(['add', '--all']); git(['commit', '-qm', 'controller']);
    const parent = git(['rev-parse', 'HEAD']);
    await fs.writeFile(path.join(root, MARKER), JSON.stringify({version: 1, operation: OPERATION, approvedSourceSha: parent}));
    git(['add', '--all']); git(['commit', '-qm', 'marker']); const head = git(['rev-parse', 'HEAD']);
    await fs.writeFile(eventPath, JSON.stringify({before: parent, after: head, ref: 'refs/heads/main', created: false, deleted: false, forced: false}));
    const env = {GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'push', GITHUB_WORKFLOW_REF: WORKFLOW, GITHUB_JOB: 'pause',
      GITHUB_REPOSITORY: 'jeep-jim/AvtoCena', GITHUB_REPOSITORY_ID: '1289722938', GITHUB_REF: 'refs/heads/main',
      GITHUB_RUN_ATTEMPT: '1', GITHUB_SHA: head, GITHUB_EVENT_PATH: eventPath};
    assert.equal(verifyPauseInvocation({root, environment: env}).sourceSha, head);
    for (const [key, value] of [['GITHUB_EVENT_NAME', 'schedule'], ['GITHUB_EVENT_NAME', 'workflow_dispatch'],
      ['GITHUB_JOB', 'other'], ['GITHUB_RUN_ATTEMPT', '2']]) {
      assert.throws(() => verifyPauseInvocation({root, environment: {...env, [key]: value}}));
    }
    let requests = 0; const output = [];
    assert.equal(await pauseQueueMain({root, environment: env, argv: ['--verify'],
      fetcher: async () => { requests++; throw Error(privateText); }, output: row => output.push(row)}), 0);
    assert.equal(requests, 0); assert.equal(output[0].verified, true);
  } finally { await fs.rm(directory, {recursive: true, force: true}); }
});

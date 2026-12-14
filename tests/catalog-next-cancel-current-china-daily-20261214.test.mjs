import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {materializeReviewedQueueReader,REVIEWED_QUEUE_READER_SOURCE} from './helpers/reviewed-queue-reader-fixture.mjs';
import {MARKER, OPERATION, WORKFLOW, TARGETS, RETAINED_RUNTIME, OBSERVER_PATH, OBSERVER_SHA256,
  loadCancellationReader, verifyCancelInvocation, checkedFixedRun, createFixedGithubControl,
  createPrivateSnapshots, cancelCurrentDaily, cancelDailyMain}
  from '../scripts/catalog-next/cancel-current-china-daily-20261214.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
// Scratch review only; production has no configurable reader path.
const sourceRoot = process.env.CURRENT_CANCEL_TEST_SOURCE_ROOT ?? root;
const sha = value => createHash('sha256').update(value).digest('hex');
assert.equal(sha(await fs.readFile(path.join(sourceRoot, OBSERVER_PATH))), OBSERVER_SHA256);
const observer = await import(pathToFileURL(path.join(sourceRoot, OBSERVER_PATH)).href);
const hasCheckout = await fs.stat(path.join(root, 'queue-state-reader')).then(s => s.isDirectory(), () => false);
assert.equal(REVIEWED_QUEUE_READER_SOURCE,observer.READER_SOURCE);
const readerFixture=hasCheckout||sourceRoot!==root?null:await materializeReviewedQueueReader(root);
if(readerFixture)after(()=>readerFixture.cleanup());
const readerRoot = hasCheckout ? path.join(root, 'queue-state-reader') : readerFixture?.directory??sourceRoot;
for (const [filename, hash] of Object.entries(observer.READER_PINS))
  assert.equal(sha(await fs.readFile(path.join(readerRoot, filename))), hash);
const old = await import(pathToFileURL(path.join(readerRoot, 'scripts/catalog-next/inspect-china-daily-46291804670-state.mjs')).href);
const state = await import(pathToFileURL(path.join(readerRoot, 'scripts/catalog-next/china-state.mjs')).href);
const verifier = await import(pathToFileURL(path.join(readerRoot, 'scripts/lib/readonly-marker-invocation.mjs')).href);
const reviewed = {createDailyStateReader: old.createDailyStateReader,
  inspectChinaPublicationState: state.inspectChinaPublicationState, validateChinaLease: state.validateChinaLease,
  verifyReadonlyInvocation: verifier.verifyReadonlyInvocation};
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const bytes = value => Buffer.from(JSON.stringify(ordered(value)));
const copy = value => structuredClone(value);
const absent = () => ({found: false, etag: null, sha256: null, value: null});
const observation = value => ({found: true, etag: '"private-etag-canary"', sha256: sha(bytes(value)), value});
const privateText = 'PRIVATE-CANARY https://commercial.invalid/source?secret=hidden';
const nonce = 'cafebabedeadbeef'.repeat(2), leaseNonce = 'feedfacecafebeef'.repeat(2);
const environment = {GITHUB_TOKEN: 'github-token-canary', YC_OBJECT_STORAGE_ENDPOINT: 'https://s3.regru.cloud',
  YC_OBJECT_STORAGE_REGION: 'us-east-1', YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751',
  YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/', YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'fixture-key',
  YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: 'private-reg-key-canary'};
const acl = '<AccessControlPolicy><Owner><ID>owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';

function fixture() {
  const at = '2026-12-14T06:00:00.000Z', owner = {runId: '9000', attempt: '1', revision: '1'.repeat(40)};
  const ref = {market: 'china', generationId: 'gen_china_9000_1', owner,
    receiptSha256: sha('receipt'), sourceDescriptorSha256: sha('source'), generationManifestSha256: sha('generation'),
    sourceCursor: 555777, sourceObservedAt: '2026-12-14T00:00:00.000Z', runtimeSha: RETAINED_RUNTIME,
    pricingRuntimeSha: RETAINED_RUNTIME, imageId: 'sha256:' + '4'.repeat(64)};
  const initial = {version: 1, kind: 'china-publication-intent-v1', market: 'china', revision: 1, nonce,
    owner, createdAt: '2026-12-14T05:59:00.000Z', candidate: ref, previous: absent(), status: 'pending', resolution: null};
  const receipt = {version: 1, kind: 'china-host-acceptance-v1', release: ref.runtimeSha,
    pricingRuntimeSha: ref.pricingRuntimeSha, generationId: ref.generationId, generationManifestSha256: ref.generationManifestSha256,
    privateGenerationReceiptSha256: ref.receiptSha256, sourceDescriptorSha256: ref.sourceDescriptorSha256,
    imageId: ref.imageId, sourceCursor: ref.sourceCursor, sourceObservedAt: ref.sourceObservedAt, nonce,
    acceptedAt: at, retainedContainerId: '5'.repeat(64), privateContext: privateText,
    browser: {release: ref.runtimeSha, nonce, passed: true, functionalPassed: true, speedPassed: true,
      reportSha256: sha('browser'), speedReportSha256: sha('speed'), detailsReportSha256: sha('details')}};
  const raw = Buffer.from(JSON.stringify(receipt));
  const proof = {kind: 'china-accepted-proof-v1', hostReceiptBase64: raw.toString('base64'), hostReceiptSha256: sha(raw)};
  const accepted = observation({version: 1, kind: 'china-accepted-state-v1', market: 'china', revision: 1,
    current: {...ref, proof}, rollback: null, commit: {nonce, intentSha256: sha(bytes(initial)),
      previousETag: null, previousStateSha256: null, acceptedAt: at}, pending: null});
  const intent = observation({...initial, status: 'committed', resolution: {kind: 'accepted', at,
    acceptedETag: accepted.etag, acceptedSha256: accepted.sha256, hostReceiptSha256: proof.hostReceiptSha256}});
  const lease = observation({version: 1, kind: 'china-market-lease-v1', market: 'china', epoch: 4,
    owner: {runId: TARGETS.daily.id, attempt: '1', revision: TARGETS.daily.sha}, nonce: leaseNonce,
    status: 'held', acquiredAt: '2026-12-14T07:20:00.000Z', expiresAt: '2026-12-14T07:40:00.000Z', releasedAt: null});
  return {accepted, intent, lease};
}
function changedPublication(s) {
  s.accepted = observation({...s.accepted.value, revision: 2});
  s.intent = observation({...s.intent.value, resolution: {...s.intent.value.resolution,
    acceptedETag: s.accepted.etag, acceptedSha256: s.accepted.sha256}});
  return s;
}
function runPayload(which, time, overrides = {}) {
  const target = TARGETS[which], repo = {id: 1289722938, full_name: 'jeep-jim/AvtoCena'};
  return {id: Number(target.id), head_sha: target.sha, event: target.event, run_attempt: 1, head_branch: 'main',
    path: target.workflow, repository: repo, head_repository: repo,
    status: which === 'release' ? 'pending' : 'in_progress', conclusion: null,
    created_at: '2026-12-14T05:00:00Z', updated_at: new Date(time).toISOString(), privateText, ...overrides};
}
function harness(options = {}) {
  let time = Date.parse('2026-12-14T07:25:00.000Z'), stateNumber = -1, posted = false, polls = 0;
  const baseline = fixture(), middle = copy(baseline), last = copy(baseline);
  middle.lease.value.expiresAt = '2026-12-14T07:42:00.000Z';
  const states = options.states ?? [baseline, middle, last], calls = [], events = [];
  const runReads = {daily: 0, release: 0};
  const fetcher = async (url, init) => {
    const u = new URL(url); calls.push({url, method: init.method, redirect: init.redirect});
    if (u.origin === 'https://s3.regru.cloud') {
      assert.equal(init.method, 'GET');
      if (u.pathname === '/avtocena-staging-8120751' && u.searchParams.has('acl')) {
        stateNumber++; events.push('snapshot_' + (stateNumber + 1));
      }
      if (options.failSnapshot === stateNumber + 1) throw Error(privateText);
      const name = Object.keys(state.CHINA_STATE_KEYS).find(key => u.pathname.endsWith('/' + state.CHINA_STATE_KEYS[key]));
      if (u.searchParams.has('acl')) return new Response(options.publicAcl ? acl.replace('CanonicalUser', 'Group') : acl,
        {status: name && !states[stateNumber][name].found ? 404 : 200});
      if (u.searchParams.has('policy')) return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>', {status: 404});
      assert.ok(name); const saved = states[stateNumber][name];
      return saved.found ? new Response(bytes(saved.value), {headers: {etag: saved.etag}}) : new Response('', {status: 404});
    }
    assert.equal(u.origin, 'https://api.github.com'); assert.equal(init.redirect, 'error');
    assert.ok(init.signal instanceof AbortSignal);
    const which = Object.keys(TARGETS).find(name => u.pathname.includes('/runs/' + TARGETS[name].id)); assert.ok(which);
    if (init.method === 'POST') {
      assert.equal(which, 'daily'); assert.ok(u.pathname.endsWith('/cancel')); assert.equal(u.search, '');
      posted = true; events.push('post_daily');
      if (options.postThrows) throw Error(privateText);
      return new Response('', {status: options.postStatus ?? 202});
    }
    assert.equal(init.method, 'GET');
    if (u.pathname.endsWith('/jobs')) {
      assert.equal(which, 'release'); assert.equal(u.search, '?filter=all&per_page=1'); events.push('jobs');
      const count = options.jobsAfterRecheck && stateNumber >= 1 ? 1 : options.jobsBefore ?? 0;
      return Response.json({total_count: count, jobs: count ? [{id: 123, privateText}] : []});
    }
    events.push('get_' + which); runReads[which]++;
    let override = options.runOverrides?.[which] ?? {};
    if (options.releaseStartsOnRecheck && which === 'release' && stateNumber >= 1) override = {...override, status: 'in_progress'};
    if (options.expireDuringFinalReads && which === 'daily' && stateNumber >= 1 && !posted) time += 30 * 60000;
    if (which === 'daily' && posted && ++polls > 1 && !options.neverTerminal) {
      override = {...override, status: 'completed', conclusion: options.conclusion ?? 'cancelled'}; events.push('daily_terminal');
    }
    return Response.json(runPayload(which, time, override));
  };
  const clock = () => time, github = createFixedGithubControl({environment, fetcher, clock});
  const snapshot = createPrivateSnapshots({reviewed, environment, fetcher, clock});
  return {calls, events, states, github, snapshot, clock, runReads,
    run: () => cancelCurrentDaily({reviewed, github, snapshot, clock, delay: async ms => { time += ms; }})};
}

test('single daily cancellation after two fresh guards; terminal then third eight-GET state; strict private whitelist', async () => {
  const h = harness(), r = await h.run();
  assert.equal(r.completed, true); assert.equal(r.status, 'cancelled_waiting_for_lease_expiry');
  assert.equal(r.dailyCancelAccepted, true); assert.equal(r.dailyTerminalObserved, true); assert.equal(r.dailyConclusion, 'cancelled');
  assert.equal(r.postTerminalStateRead, true); assert.equal(r.acceptedIntentUnchanged, true); assert.equal(r.leaseHolderUnchanged, true);
  assert.equal(r.atomicSnapshot, false); assert.equal(r.permitsActivation, false); assert.equal(r.permitsLeaseMutation, false); assert.equal(r.hostPhaseProven, false);
  assert.deepEqual(h.calls.filter(x => x.method === 'POST').map(x => x.url), [
    'https://api.github.com/repos/jeep-jim/AvtoCena/actions/runs/49215335746/cancel']);
  assert.equal(h.calls.filter(x => x.url.startsWith('https://s3.regru.cloud/')).length, 24);
  assert.ok(h.events.indexOf('snapshot_2') < h.events.indexOf('post_daily'));
  assert.ok(h.events.indexOf('daily_terminal') < h.events.indexOf('snapshot_3'));
  assert.equal(h.runReads.release, 2, 'M5 is not queried or constrained after daily terminal');
  const output = JSON.stringify(r);
  for (const forbidden of [nonce, leaseNonce, 'private-etag', 'hostReceipt', privateText, 'commercial.invalid',
    environment.GITHUB_TOKEN, environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY, 'catalog/market-rebuild', 'gen_china_', '555777'])
    assert.ok(!output.includes(forbidden), forbidden);
});

test('wrong fixed identities, inactive daily, started M5 or any M5 jobs prevent POST', async () => {
  for (const options of [{jobsBefore: 1}, {releaseStartsOnRecheck: true}, {jobsAfterRecheck: true},
    ...['daily', 'release'].flatMap(which => [
      {head_sha: '0'.repeat(40)}, {run_attempt: 2}, {event: 'workflow_dispatch'}, {head_branch: 'other'},
      {path: '.github/workflows/other.yml'}, {repository: {id: 1, full_name: 'other/repo'}},
      {head_repository: {id: 1, full_name: 'other/repo'}},
      {status: which === 'daily' ? 'completed' : 'in_progress', conclusion: which === 'daily' ? 'success' : null},
    ].map(value => ({runOverrides: {[which]: value}})))]) {
    const h = harness(options), r = await h.run();
    assert.equal(r.completed, false); assert.equal(r.status, 'stopped_before_cancel');
    assert.equal(h.calls.filter(x => x.method === 'POST').length, 0);
  }
});

test('private pending/target/wrong-runtime/lease guards and baseline-recheck identity changes stop cancellation', async () => {
  const mutations = [
    s => { s.accepted.value.pending = {nonce: leaseNonce, intentSha256: sha('i'), candidateSha256: sha('c'), createdAt: '2026-12-14T07:22:00.000Z'}; },
    s => { s.intent.value.owner.runId = TARGETS.daily.id; },
    s => { s.accepted.value.current.runtimeSha = '0'.repeat(40); },
    s => { s.accepted.value.current.owner.runId = TARGETS.daily.id; },
    s => { s.lease.value.owner.revision = 'f'.repeat(40); }, s => { s.lease.value.owner.attempt = '2'; },
    s => { s.lease.value.owner.runId = '9001'; }, s => { s.lease.value.expiresAt = '2026-12-14T07:24:00.000Z'; },
  ];
  for (const mutate of mutations) {
    const s = fixture(); mutate(s); const h = harness({states: [s]}), r = await h.run();
    assert.equal(r.dailyCancelRequested, false); assert.equal(h.calls.filter(x => x.method === 'POST').length, 0);
  }
  for (const change of [changedPublication, s => { s.lease.value.nonce = 'a'.repeat(32); return s; },
    s => { s.lease.value.epoch++; return s; }]) {
    const baseline = fixture(), h = harness({states: [baseline, change(copy(baseline))]}), r = await h.run();
    assert.equal(r.errorCode, 'state_changed'); assert.equal(r.dailyCancelRequested, false);
  }
  const h = harness({expireDuringFinalReads: true}), r = await h.run();
  assert.equal(r.errorCode, 'lease_guard'); assert.equal(r.dailyCancelRequested, false);
});

test('M5 may progress after terminal: changed or released/absent lease is observed without mutation or false authority', async () => {
  for (const change of [changedPublication, s => { s.lease.value.owner = {runId: TARGETS.release.id, attempt: '1', revision: TARGETS.release.sha}; return s; },
    s => { s.lease = absent(); return s; }, s => { s.lease.value.status = 'released'; s.lease.value.releasedAt = '2026-12-14T07:25:02.000Z'; return s; }]) {
    const baseline = fixture(), h = harness({states: [baseline, copy(baseline), change(copy(baseline))]}), r = await h.run();
    assert.equal(r.completed, true); assert.equal(r.postTerminalStateRead, true); assert.equal(r.permitsActivation, false);
    assert.equal(r.permitsLeaseMutation, false); assert.equal(h.calls.filter(x => x.method === 'POST').length, 1);
    assert.equal(h.runReads.release, 2);
    if (!r.leaseHolderUnchanged || !r.acceptedIntentUnchanged) assert.equal(r.status, 'cancelled_state_changed_observed');
  }
  const h = harness({conclusion: 'success'}), r = await h.run();
  assert.equal(r.status, 'natural_terminal_observed'); assert.equal(r.dailyConclusion, 'success'); assert.equal(r.postTerminalStateRead, true);
});

test('uncertain POST never replays; failed post-state remains an incomplete observation with sanitized error', async () => {
  for (const options of [{postThrows: true}, {postStatus: 409}, {failSnapshot: 3}]) {
    const h = harness(options), r = await h.run();
    assert.equal(r.completed, false); assert.equal(r.status, 'needs_standard_reconciliation');
    assert.equal(h.calls.filter(x => x.method === 'POST').length, 1);
    await assert.rejects(h.github.cancelDaily(), /cancel_scope_or_replay/);
    assert.equal(h.calls.filter(x => x.method === 'POST').length, 1); assert.ok(!JSON.stringify(r).includes(privateText));
  }
});

test('terminal poll is bounded by five minutes and sixty polls with no force-cancel or follow-up POST', async () => {
  const h = harness({neverTerminal: true}), at = h.clock(), r = await h.run();
  assert.equal(r.errorCode, 'poll_deadline'); assert.equal(r.dailyTerminalObserved, false); assert.equal(r.postTerminalStateRead, false);
  assert.equal(h.clock() - at, 300000); assert.equal(h.runReads.daily, 62);
  assert.equal(h.calls.filter(x => x.method === 'POST').length, 1);
  assert.equal(h.calls.filter(x => x.url.startsWith('https://api.github.com/') && x.method === 'GET').length, 66);
  assert.ok(h.calls.every(x => !x.url.includes('force-cancel')));
});

test('scope and budgets expose no M5 mutation; snapshots have exactly eight GETs and cannot be repeated a fourth time', async () => {
  const h = harness(); assert.deepEqual(Object.keys(h.github).sort(), ['cancelDaily', 'readRun', 'releaseJobsZero']);
  await assert.rejects(h.github.readRun('foreign')); await assert.rejects(h.github.cancelDaily('release'));
  assert.equal(h.calls.length, 0); await h.snapshot(); await h.snapshot(); await h.snapshot();
  await assert.rejects(h.snapshot(), /state_snapshot_budget/); assert.equal(h.calls.length, 24);
  const bad = harness({publicAcl: true}), r = await bad.run();
  assert.equal(r.dailyCancelRequested, false); assert.equal(bad.calls.filter(x => x.method === 'POST').length, 0);
  const jobs = harness(); await jobs.github.releaseJobsZero(); await jobs.github.releaseJobsZero();
  await assert.rejects(jobs.github.releaseJobsZero(), /github_jobs_budget/); assert.equal(jobs.calls.length, 2);
});

test('GitHub transport rejects redirects, foreign response origin, oversized body, bad JSON and HTTP errors; max66 GET', async () => {
  const cases = [() => new Response('bad', {status: 302}), () => Response.json({}, {status: 403}),
    () => new Response('x'.repeat(128 * 1024 + 1)), () => new Response('not json'),
    () => ({url: 'https://foreign.invalid/', status: 200, body: []}),
    () => ({redirected: true, status: 200, body: []})];
  for (const response of cases) {
    let count = 0;
    const github = createFixedGithubControl({environment, fetcher: async (url, init) => {
      count++; assert.equal(init.redirect, 'error'); assert.ok(init.signal instanceof AbortSignal); return response();
    }});
    await assert.rejects(github.readRun('daily')); assert.equal(count, 1);
  }
  let count = 0;
  const github = createFixedGithubControl({environment, fetcher: async () => {
    count++; return Response.json(runPayload('daily', Date.now()));
  }});
  for (let i = 0; i < 66; i++) await github.readRun('daily');
  await assert.rejects(github.readRun('daily'), /github_read_budget/); assert.equal(count, 66);
  assert.throws(() => checkedFixedRun({}, '__proto__'));
});

test('marker-only exact-source first push verifies before credentials; manual/rerun/foreign invocation fails closed', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'current-daily-cancel-'));
  const repo = path.join(directory, 'repo'), eventPath = path.join(directory, 'event.json');
  const git = args => execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', ...args],
    {cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
  try {
    await fs.mkdir(path.join(repo, '.github/market-runs'), {recursive: true}); git(['init', '-q', '--initial-branch=main']);
    await fs.writeFile(path.join(repo, 'source.txt'), 'reviewed\n'); git(['add', '--all']); git(['commit', '-qm', 'source']);
    const parent = git(['rev-parse', 'HEAD']);
    await fs.writeFile(path.join(repo, MARKER), JSON.stringify({version: 1, operation: OPERATION, approvedSourceSha: parent}));
    git(['add', '--all']); git(['commit', '-qm', 'marker']); const head = git(['rev-parse', 'HEAD']);
    await fs.writeFile(eventPath, JSON.stringify({before: parent, after: head, ref: 'refs/heads/main', created: false, deleted: false, forced: false}));
    const env = {GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'push', GITHUB_WORKFLOW_REF: WORKFLOW, GITHUB_JOB: 'cancel_daily',
      GITHUB_REPOSITORY: 'jeep-jim/AvtoCena', GITHUB_REPOSITORY_ID: '1289722938', GITHUB_REF: 'refs/heads/main',
      GITHUB_RUN_ATTEMPT: '1', GITHUB_SHA: head, GITHUB_EVENT_PATH: eventPath};
    assert.equal(verifyCancelInvocation({root: repo, environment: env, reviewed}).sourceSha, head);
    for (const [key, value] of [['GITHUB_EVENT_NAME', 'workflow_dispatch'], ['GITHUB_EVENT_NAME', 'schedule'],
      ['GITHUB_JOB', 'other'], ['GITHUB_RUN_ATTEMPT', '2'], ['GITHUB_REF', 'refs/heads/other']])
      assert.throws(() => verifyCancelInvocation({root: repo, environment: {...env, [key]: value}, reviewed}));
    let requests = 0; const output = [];
    assert.equal(await cancelDailyMain({root: repo, environment: env, argv: ['--verify'], loadReader: async () => reviewed,
      fetcher: async () => { requests++; throw Error(privateText); }, output: row => output.push(row)}), 0);
    assert.equal(requests, 0); assert.equal(output[0].verified, true);
    assert.equal(await cancelDailyMain({root: repo, environment: env, argv: ['--run', '--target=foreign'], loadReader: async () => reviewed,
      fetcher: async () => { requests++; throw Error(privateText); }, output: row => output.push(row)}), 1);
    assert.equal(requests, 0);
  } finally { await fs.rm(directory, {recursive: true, force: true}); }
});

test('immutable observer loader rejects missing/modified reader; workflow preserves exact C5, scopes and credential placement', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'current-cancel-pins-'));
  try {
    await assert.rejects(loadCancellationReader({root: directory}));
    await fs.mkdir(path.join(directory, 'scripts/catalog-next'), {recursive: true});
    await fs.writeFile(path.join(directory, OBSERVER_PATH), 'throw Error("must not import");');
    await assert.rejects(loadCancellationReader({root: directory}), /observer_hash/);
  } finally { await fs.rm(directory, {recursive: true, force: true}); }
  const workflow = await fs.readFile(path.join(root, '.github/workflows/cancel-current-china-daily-20261214.yml'), 'utf8');
  assert.match(workflow, /ref: 78c3604cd90bf4120a1e3abc3fc99a67448c396e/);
  assert.match(workflow, /path: queue-state-reader/); assert.doesNotMatch(workflow, /sparse-checkout|workflow_dispatch|SSH|force-cancel/);
  assert.match(workflow, /cancel-in-progress: false/); assert.match(workflow, /contents: read/); assert.match(workflow, /actions: write/);
  assert.equal((workflow.match(/secrets\./g) ?? []).length, 2); assert.equal((workflow.match(/github\.token/g) ?? []).length, 1);
  assert.ok(workflow.indexOf(' --verify') < workflow.indexOf('GITHUB_TOKEN:'));
  assert.ok(workflow.includes(MARKER));
});

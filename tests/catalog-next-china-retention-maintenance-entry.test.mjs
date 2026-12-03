import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {setImmediate as turn} from 'node:timers/promises';
import {CHINA_RETENTION_MAINTENANCE as PROFILE, CHINA_RETENTION_MAINTENANCE_TARGET as TARGET,
  checkedChinaRetentionMaintenancePlan, checkedChinaRetentionMaintenanceState,
  verifyChinaRetentionMaintenanceInvocation, runChinaRetentionMaintenance,
  chinaRetentionMaintenanceSafeError} from '../scripts/catalog-next/china-retention-maintenance-entry.mjs';
import {readChinaDailyPlans} from '../scripts/catalog-next/daily-entry.mjs';
import {maintainChinaGenerationGcQueue} from '../scripts/catalog-next/china-generation-gc-queue.mjs';
import {hash, copy, ordered, empty, clock, fixture as gcFixture} from './helpers/catalog-next-gc-fixture.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const sourceSha = '9'.repeat(40), previousSha = '8'.repeat(40);
const bytes = value => Buffer.from(JSON.stringify(ordered(value)));
const digest = value => createHash('sha256').update(value).digest('hex');
const environment = () => ({GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'jeep-jim/AvtoCena',
  GITHUB_REPOSITORY_ID: '1289722938', GITHUB_REF: 'refs/heads/main', GITHUB_WORKFLOW_REF: PROFILE.workflow,
  GITHUB_JOB: 'retain', GITHUB_RUN_ID: '9000', GITHUB_RUN_ATTEMPT: '1', GITHUB_SHA: sourceSha,
  GITHUB_EVENT_NAME: 'push', GITHUB_TOKEN: 'synthetic-token', RUNNER_TEMP: os.tmpdir(), JSON_STORAGE_DRIVER: 'object'});
const invocation = () => ({version: 1, event: 'push', sourceSha, approvedSourceSha: previousSha,
  operation: PROFILE.operation, markerPath: PROFILE.marker});
const complete = () => ({version: 1, kind: 'china-generation-gc-queue-report-v1', market: 'china', mode: 'drain',
  completed: true, status: 'complete', pending: 0, enqueued: 0, collected: 0, pruned: 0, deletedObjects: 0,
  deletedBytes: 0, alreadyAbsentObjects: 0, hostCleanupsCompleted: 0, retiredContainers: 0, filesDeleted: 0,
  freedBytes: 0, otherMarketWrites: 0, encyclopediaWrites: 0, liveCatalogWrites: 0});
const temporary = [];
after(async () => { await Promise.all(temporary.map(root => fs.rm(root, {recursive: true, force: true}))); });
async function directory(prefix) { const root = await fs.mkdtemp(path.join(os.tmpdir(), prefix)); temporary.push(root); return root; }

async function markerFixture(change = () => {}) {
  const root = await directory('china-retention-maintenance-marker-');
  const git = args => execFileSync('/usr/bin/git', ['-c', 'core.hooksPath=/dev/null', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: {PATH: '/usr/bin:/bin'}});
  git(['init', '--quiet']); await fs.writeFile(path.join(root, 'reviewed.txt'), 'reviewed controller\n');
  const commit = () => { git(['add', '.']); git(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    'commit', '--quiet', '-m', 'synthetic source']); return git(['rev-parse', 'HEAD']).trim(); };
  const parent = commit(), marker = {version: 1, operation: PROFILE.operation, approvedSourceSha: parent};
  await fs.mkdir(path.dirname(path.join(root, PROFILE.marker)), {recursive: true});
  await change({root, marker, parent, git});
  await fs.writeFile(path.join(root, PROFILE.marker), JSON.stringify(marker) + '\n');
  const sha = commit(), event = {before: parent, after: sha, ref: 'refs/heads/main', created: false, deleted: false, forced: false};
  const eventPath = path.join(root, 'event.json');
  const save = () => fs.writeFile(eventPath, JSON.stringify(event)); await save();
  const env = {...environment(), GITHUB_SHA: sha, GITHUB_EVENT_PATH: eventPath};
  return {root, marker, parent, sha, event, env, save, git};
}

function absoluteImports(text, sourcePath, overrides = {}) {
  return text.replace(/from\s+(['"])(\.[^'"]+)\1/g, (_all, _quote, specifier) =>
    'from ' + JSON.stringify(overrides[specifier] ?? new URL(specifier, pathToFileURL(sourcePath)).href));
}
let prepared;
async function syntheticAcceptedTemplate() {
  if (prepared) return prepared;
  prepared = (async () => {
    const root = await directory('china-retention-maintenance-fixture-');
    const sharingPath = path.join(ROOT, 'tests/helpers/sharing-restoration-state-fixture.mjs');
    const originalSharing = await fs.readFile(sharingPath, 'utf8');
    assert.equal(originalSharing.split("pricingRuntimeSha:'c'.repeat(40)").length, 2);
    // Use the existing complete synthetic accepted chain, changing only its
    // synthetic pricing identity to the real reviewed plan's pricing identity.
    const sharing = absoluteImports(originalSharing.replace("pricingRuntimeSha:'c'.repeat(40)",
      'pricingRuntimeSha:' + JSON.stringify(TARGET.pricingRuntimeSha)), sharingPath);
    const sharingFile = path.join(root, 'sharing.mjs'); await fs.writeFile(sharingFile, sharing);
    const detailPath = path.join(ROOT, 'tests/helpers/catalog-filter-controls-ui-state-fixture.mjs');
    const detail = absoluteImports(await fs.readFile(detailPath, 'utf8'), detailPath,
      {'./sharing-restoration-state-fixture.mjs': pathToFileURL(sharingFile).href});
    const detailFile = path.join(root, 'detail.mjs'); await fs.writeFile(detailFile, detail);
    const factory = await import(pathToFileURL(detailFile).href);
    const f = await factory.catalogFilterControlsUiStateFixture();
    await f.state.commit({lease: f.lease, ...f.staged,
      evidence: factory.catalogFilterControlsUiEvidence(f.candidate, f.nonce, f.previous.accepted)});
    await f.state.releaseLease({lease: f.lease});
    const view = {accepted: await f.state.read('accepted'), intent: await f.state.read('intent')};
    const current = view.accepted.value.current;
    const target = {...TARGET, ...Object.fromEntries(['runtimeSha', 'imageId', 'generationId', 'generationManifestSha256',
      'pricingRuntimeSha', 'sourceObservedAt', 'sourceCursor'].map(key => [key, current[key]])),
      publicationRunId: f.owner.runId, publicationAttempt: f.owner.attempt, publicationRevision: f.owner.revision};
    const entryPath = path.join(ROOT, 'scripts/catalog-next/china-retention-maintenance-entry.mjs');
    const original = await fs.readFile(entryPath, 'utf8');
    const start = 'export const CHINA_RETENTION_MAINTENANCE_TARGET = Object.freeze(';
    const begin = original.indexOf(start), end = original.indexOf('\n});', begin) + 4;
    assert(begin > 0 && end > begin);
    const rebound = original.slice(0, begin) + start + JSON.stringify(target) + ');' + original.slice(end);
    // Only the compile-time target is rebound to synthetic accepted evidence;
    // every production function body remains byte-identical. There is no
    // production environment/CLI/marker target override.
    assert.equal(rebound.slice(rebound.indexOf('const SHA =')), original.slice(original.indexOf('const SHA =')));
    const moduleFile = path.join(root, 'entry.mjs'); await fs.writeFile(moduleFile, absoluteImports(rebound, entryPath));
    const module = await import(pathToFileURL(moduleFile).href);
    const plans = await readChinaDailyPlans(ROOT);
    module.checkedChinaRetentionMaintenanceState(view, plans);
    return {module, plans, view, precedingView: f.previous, target, time: Date.parse(f.control.now)};
  })();
  return prepared;
}
function queueStore() {
  let current = empty(), sequence = 0;
  const tasks = new Map(), calls = [];
  const stored = value => ({found: true, etag: '"queue-' + ++sequence + '"', sha256: hash(bytes(value)), value: copy(value)});
  return {tasks, calls, current: () => copy(current), assertPrivateBucket: async () => ({verified: true}),
    readQueue: async () => copy(current),
    async compareAndSwapQueue(previous, value) { assert.equal(current.etag, previous.etag); assert.equal(current.sha256, previous.sha256);
      calls.push('queue-cas'); current = stored(value); },
    async readTask(id) { const value = tasks.get(id); return value ? {found: true, etag: value.etag, data: Buffer.from(value.data), size: value.data.length} : {found: false}; },
    async createTask(id, data, condition) { assert.deepEqual(condition, {ifNoneMatch: '*'}); assert(!tasks.has(id));
      calls.push('task-create'); tasks.set(id, {etag: '"task-' + ++sequence + '"', data: Buffer.from(data)}); },
    async deleteTask(id, condition) { const value = tasks.get(id); assert(value); assert.equal(value.etag, condition.expectedETag);
      assert.equal(hash(value.data), condition.expectedSha256); calls.push('task-delete'); tasks.delete(id); return {settled: true, deleted: true}; }};
}
async function fixture(t, {realQueue = false} = {}) {
  const template = await syntheticAcceptedTemplate(), values = new Map(Object.entries(copy(template.view)));
  let sequence = 0, time = template.time, timer;
  const f = {module: template.module, plans: copy(template.plans), target: template.target, writes: [], reads: [], reports: [], hostCalls: [],
    beforeRead: null, afterWrite: null, clock: () => time, setClock: value => { time = value; },
    heartbeat: () => timer(), observed: name => copy(values.get(name) ?? empty())};
  f.replace = (name, value) => values.set(name, {found: true, etag: '"replacement-' + ++sequence + '"', sha256: hash(bytes(value)), value: copy(value)});
  f.setObservation = (name, observation) => values.set(name, copy(observation));
  const storage = {assertPrivateBucket: async () => ({verified: true}),
    async read(name) { f.reads.push(name); await f.beforeRead?.(name); return f.observed(name); },
    async compareAndSwap(name, previous, value) {
      assert.equal(name, 'lease', 'no publication state writes'); const old = f.observed(name);
      assert.equal(old.etag, previous.etag); assert.equal(old.sha256, previous.sha256);
      f.writes.push({name, value: copy(value)}); f.replace(name, value); await f.afterWrite?.(name, value);
    }};
  f.storage = storage;
  f.capabilities = {verifyInvocation: async () => invocation(), readDeadline: async () => new Date(template.time + 28 * 60000).toISOString(),
    readPlans: async () => f.plans, createStorage: async () => storage,
    createRetireHost: input => { assert.equal(input.controllerSha, sourceSha); assert.equal(input.servingPlan.runtimeSha, TARGET.runtimeSha);
      return async args => { await args.assertAuthority(); const view = await args.readState();
        assert.deepEqual(view, {accepted: f.observed('accepted'), intent: f.observed('intent')});
        f.hostCalls.push(args.task.reference.generationId);
        return {completed: true, retiredContainers: 1, filesDeleted: 3, freedBytes: 1234}; }; },
    collectQueue: async input => { await input.assertAuthority(); return complete(); },
    writeReport: async report => { f.reports.push(copy(report)); }};
  f.args = {root: ROOT, environment: environment(), capabilities: f.capabilities, now: () => new Date(time).toISOString(),
    scheduleHeartbeat: fn => { timer = fn; return () => { timer = () => assert.fail('stopped heartbeat'); }; },
    fetcher: () => assert.fail('offline test cannot access network')};
  f.run = () => f.module.runChinaRetentionMaintenance(f.args);
  if (realQueue) {
    f.original = await gcFixture(t); f.queueStorage = queueStore();
    f.original.storage.deletionMode = 'fenced-immutable-reg-v1';
    f.original.storage.deleteExactBatch = async objects => {
      const results = []; for (const object of objects) { await f.original.storage.deleteIfMatch(object.key, {ifMatch: object.etag});
        results.push({key: object.key, status: 'deleted'}); } return {settled: true, results}; };
    const enqueued = await maintainChinaGenerationGcQueue({mode: 'enqueue-only', previousAccepted: f.original.second.accepted,
      acceptedPublication: f.original.third, queueStorage: f.queueStorage, readState: async () => f.original.third,
      assertAuthority: async () => {}, now: () => clock});
    assert.equal(enqueued.pending, 1); f.queueStorage.calls.length = 0;
    f.capabilities.collectQueue = input => maintainChinaGenerationGcQueue({...input, queueStorage: f.queueStorage,
      generationStorage: f.original.storage});
  }
  return f;
}
const deleteCalls = f => f.original.storage.calls.filter(call => call.method === 'delete');

test('fixed target is exact accepted98 plan and cannot be changed by environment or marker fields', async () => {
  const plans = await readChinaDailyPlans(ROOT), selected = checkedChinaRetentionMaintenancePlan(plans);
  assert.equal(selected.runtimeSha, TARGET.runtimeSha); assert.equal(digest(bytes(selected)), TARGET.planCanonicalSha256);
  assert.equal(TARGET.publicationRevision, 'eba9b3ddc206a9f2c3cc5ad4ab811ae3ee9b91b4');
  for (const key of ['runtimeTree', 'runtimeDiffSha256', 'pricingRuntimeSha']) {
    const altered = copy(plans); altered.servingPlans.find(row => row.runtimeSha === TARGET.runtimeSha)[key] = '0'.repeat(key.endsWith('256') ? 64 : 40);
    assert.throws(() => checkedChinaRetentionMaintenancePlan(altered), /target_plan/);
  }
  const extra = copy(plans); extra.servingPlans.find(row => row.runtimeSha === TARGET.runtimeSha).unexpected = true;
  assert.throws(() => checkedChinaRetentionMaintenancePlan(extra), /target_plan/);
  const template = await syntheticAcceptedTemplate();
  assert.throws(() => checkedChinaRetentionMaintenanceState(template.view, plans), /target_state/,
    'synthetic chain cannot pass the actual production pins');
});

test('real marker-only sole-child main push is admitted without any source or storage access', async () => {
  const f = await markerFixture(); const value = await verifyChinaRetentionMaintenanceInvocation({root: f.root, environment: f.env});
  assert.equal(value.sourceSha, f.sha); assert.equal(value.approvedSourceSha, f.parent); assert.equal(value.event, 'push');
  assert.equal(value.operation, PROFILE.operation);
});

test('marker invocation rejects manual, replayed, foreign, dirty and bundled changes', async t => {
  const f = await markerFixture();
  const changes = {manual: {GITHUB_EVENT_NAME: 'workflow_dispatch'}, rerun: {GITHUB_RUN_ATTEMPT: '2'},
    branch: {GITHUB_REF: 'refs/heads/feature'}, repository: {GITHUB_REPOSITORY: 'someone/fork'},
    repositoryId: {GITHUB_REPOSITORY_ID: '99'}, workflow: {GITHUB_WORKFLOW_REF: PROFILE.workflow.replace('main', 'other')},
    job: {GITHUB_JOB: 'daily'}, head: {GITHUB_SHA: '1'.repeat(40)}};
  for (const [name, change] of Object.entries(changes)) await t.test(name, async () => {
    await assert.rejects(verifyChinaRetentionMaintenanceInvocation({root: f.root, environment: {...f.env, ...change}}), /maintenance_(workflow|source|event)/);
  });
  for (const name of ['created', 'forced', 'deleted', 'before', 'after']) await t.test('push-' + name, async () => {
    const g = await markerFixture(); g.event[name] = ['before', 'after'].includes(name) ? '0'.repeat(40) : true; await g.save();
    await assert.rejects(verifyChinaRetentionMaintenanceInvocation({root: g.root, environment: g.env}), /push_transition/);
  });
  for (const [name, change] of Object.entries({extra: ({marker}) => { marker.runtimeSha = TARGET.runtimeSha; },
    operation: ({marker}) => { marker.operation = 'another-operation'; }, parent: ({marker}) => { marker.approvedSourceSha = previousSha; },
    bundled: async ({root}) => fs.writeFile(path.join(root, 'unexpected.txt'), 'not marker-only')})) await t.test(name, async () => {
    const g = await markerFixture(change);
    await assert.rejects(verifyChinaRetentionMaintenanceInvocation({root: g.root, environment: g.env}), /readonly_invocation_(marker_contract|approved_parent|marker_only_diff)/);
  });
  await fs.writeFile(path.join(f.root, 'reviewed.txt'), 'unreviewed\n');
  await assert.rejects(verifyChinaRetentionMaintenanceInvocation({root: f.root, environment: f.env}), /maintenance_source/);
});

test('wrong native deadline metadata and target plan stop before storage and every CAS', async t => {
  for (const scenario of ['metadata', 'expired', 'future-deadline', 'plan']) await t.test(scenario, async () => {
    const f = await fixture(t);
    f.capabilities.createStorage = () => assert.fail('must refuse before storage');
    if (scenario === 'plan') f.plans.servingPlans.find(row => row.runtimeSha === TARGET.runtimeSha).unexpected = true;
    else if (scenario === 'expired') f.capabilities.readDeadline = async () => new Date(f.clock()).toISOString();
    else if (scenario === 'future-deadline') f.capabilities.readDeadline = async () => new Date(f.clock() + 29 * 60000).toISOString();
    else {
      delete f.capabilities.readDeadline;
      f.args.fetcher = async () => new Response(JSON.stringify({total_count: 1, jobs: [{name: 'wrong-job', run_id: 9000,
        head_sha: sourceSha, status: 'in_progress', conclusion: null, started_at: new Date(f.clock()).toISOString()}]}), {status: 200});
    }
    const result = await f.run(); assert.equal(result.completed, false); assert.equal(f.reads.length, 0); assert.equal(f.writes.length, 0);
    assert.equal(result.errorCode, scenario === 'metadata' ? 'deadline_job_name' : scenario === 'plan' ? 'target_plan' : 'deadline');
  });
});

test('exact current pins and committed publication owner are checked before lease acquisition', async t => {
  const template = await syntheticAcceptedTemplate();
  for (const key of ['runtimeSha', 'imageId', 'generationId', 'generationManifestSha256', 'pricingRuntimeSha', 'sourceObservedAt', 'sourceCursor',
    'publicationRunId', 'publicationRevision']) await t.test(key, async () => {
    // A literal-rebound module makes each mismatched expectation independently
    // observable without falsifying any signed/hashed synthetic state proof.
    const original = await fs.readFile(path.join(ROOT, 'scripts/catalog-next/china-retention-maintenance-entry.mjs'), 'utf8');
    const target = {...template.target, [key]: key === 'sourceCursor' ? 999 : key === 'sourceObservedAt' ? '2026-11-28T11:58:00.000Z'
      : key === 'imageId' ? 'sha256:' + 'e'.repeat(64) : key === 'generationId' ? 'gen_china_999_1'
        : key === 'publicationRunId' ? '999' : key.endsWith('Sha256') ? 'e'.repeat(64) : 'e'.repeat(40)};
    const start = original.indexOf('export const CHINA_RETENTION_MAINTENANCE_TARGET = Object.freeze(');
    const end = original.indexOf('\n});', start) + 4;
    const modified = original.slice(0, start) + 'export const CHINA_RETENTION_MAINTENANCE_TARGET = Object.freeze(' + JSON.stringify(target) + ');' + original.slice(end);
    const file = path.join(await directory('china-retention-maintenance-negative-'), 'entry.mjs');
    await fs.writeFile(file, absoluteImports(modified, path.join(ROOT, 'scripts/catalog-next/china-retention-maintenance-entry.mjs')));
    const module = await import(pathToFileURL(file).href), f = await fixture(t);
    const result = await module.runChinaRetentionMaintenance(f.args);
    assert.equal(result.completed, false); assert.equal(f.writes.length, 0); assert.equal(f.hostCalls.length, 0);
    assert(['target_state', 'target_publication', 'target_plan', 'operation_failed'].includes(result.errorCode), JSON.stringify(result));
  });
});

test('valid different accepted runtime, unknown future runtime, unresolved state and nonprivate storage cause zero CAS', async t => {
  for (const scenario of ['valid-prior-runtime', 'unknown-future-runtime', 'unresolved', 'privacy']) await t.test(scenario, async () => {
    const f = await fixture(t);
    if (scenario === 'valid-prior-runtime') {
      const {precedingView} = await syntheticAcceptedTemplate();
      f.setObservation('accepted', precedingView.accepted); f.setObservation('intent', precedingView.intent);
    } else if (scenario === 'unknown-future-runtime') {
      const accepted = f.observed('accepted').value;
      accepted.current.runtimeSha = 'f'.repeat(40);
      f.replace('accepted', accepted); // A new runtime cannot borrow the old accepted proof.
    } else if (scenario === 'unresolved') f.replace('intent', {...f.observed('intent').value, status: 'pending', resolution: null});
    else f.storage.assertPrivateBucket = async () => ({verified: false});
    f.capabilities.collectQueue = () => assert.fail('scope must stop before queue');
    f.capabilities.createRetireHost = () => assert.fail('scope must stop before host capability');
    const result = await f.run(); assert.equal(result.completed, false); assert.equal(f.writes.length, 0);
    assert.equal(result.leaseAcquired, false); assert.equal(result.targetVerifiedBeforeLease, false);
    if (scenario === 'valid-prior-runtime') assert.equal(result.errorCode, 'target_state');
  });
});

test('real retired queue drains under code-update accepted state, preserving all current/rollback and other objects', async t => {
  const f = await fixture(t, {realQueue: true}), before = {accepted: f.observed('accepted'), intent: f.observed('intent')};
  const result = await f.run(); assert.equal(result.completed, true, JSON.stringify(result)); assert.equal(result.status, 'complete');
  assert.equal(result.targetVerifiedBeforeLease, true); assert.equal(result.leaseReleased, true); assert.equal(result.retention.pending, 0);
  assert.equal(result.retention.collected, 1); assert.deepEqual(f.hostCalls, ['gen_china_1001_1']);
  assert(!f.original.storage.objects.has(f.original.completeKey));
  for (const key of f.original.protectedKeys) assert(f.original.storage.objects.has(key), key);
  assert.deepEqual({accepted: f.observed('accepted'), intent: f.observed('intent')}, before);
  assert.deepEqual(f.writes.map(row => row.name), ['lease', 'lease']);
  for (const key of ['supplierRequests', 'sourcePreparations', 'applicationBuilds', 'publicationReservations', 'acceptedStateWrites', 'intentStateWrites'])
    assert.equal(result[key], 0);
  assert.deepEqual(f.reports, [result]);
});

test('protected accepted target is refused by the before-retirement fence', async t => {
  const f = await fixture(t);
  f.capabilities.collectQueue = async input => {
    await assert.rejects(input.beforeCollect({task: {reference: f.observed('accepted').value.current},
      assertAuthority: input.assertAuthority, readState: input.readState}), /protected_target/);
    return {...complete(), completed: false, status: 'paused', pending: 1};
  };
  const result = await f.run(); assert.equal(result.completed, false); assert.equal(result.leaseReleased, true); assert.equal(f.hostCalls.length, 0);
});

test('state change after lease acquisition stops before queue and conditionally releases only own lease', async t => {
  const f = await fixture(t, {realQueue: true}); let changed = false;
  f.afterWrite = async (_name, value) => { if (!changed && value.status === 'held') { changed = true; f.replace('accepted', f.observed('accepted').value); } };
  const result = await f.run(); assert.equal(result.errorCode, 'state_changed'); assert.equal(result.completed, false);
  assert.equal(result.leaseReleased, true); assert.equal(f.hostCalls.length, 0); assert.equal(deleteCalls(f).length, 0); assert.equal(f.queueStorage.calls.length, 0);
});

test('fresh foreign lease blocks acquisition; replacement lease during GC is never released', async t => {
  for (const phase of ['before', 'during']) await t.test(phase, async () => {
    const f = await fixture(t, {realQueue: true});
    const replace = () => f.replace('lease', {version: 1, kind: 'china-market-lease-v1', market: 'china', epoch: 1,
      owner: {runId: '7777', attempt: '1', revision: '7'.repeat(40)}, nonce: 'b'.repeat(32), status: 'held',
      acquiredAt: new Date(f.clock()).toISOString(), expiresAt: new Date(f.clock() + 60000).toISOString(), releasedAt: null});
    if (phase === 'before') replace(); else { const collect = f.capabilities.collectQueue; f.capabilities.collectQueue = input => { replace(); return collect(input); }; }
    const result = await f.run(); assert.equal(result.completed, false); assert.equal(result.status, phase === 'before' ? 'lease_busy' : 'needs_reconciliation');
    assert.equal(f.writes.length, phase === 'before' ? 0 : 1); assert.equal(f.hostCalls.length, 0); assert.equal(deleteCalls(f).length, 0);
    assert.equal(f.observed('lease').value.owner.runId, '7777');
  });
});

test('renewal uses fresh unchanged state and never resets native job deadline', async t => {
  const f = await fixture(t, {realQueue: true}), initial = f.clock(), before = f.queueStorage.current(), collect = f.capabilities.collectQueue;
  f.capabilities.collectQueue = async input => {
    for (const minutes of [8, 16]) { f.setClock(initial + minutes * 60000); await input.assertAuthority(); }
    f.setClock(initial + 28 * 60000); return collect(input);
  };
  const result = await f.run(); assert.equal(result.status, 'deadline', JSON.stringify(result)); assert.equal(result.completed, false);
  assert.equal(result.leaseReleased, true); assert.deepEqual(f.queueStorage.current(), before);
  assert.deepEqual(f.writes.map(row => row.value.status), ['held', 'held', 'held', 'released']);
  assert.equal(f.hostCalls.length, 0); assert.equal(deleteCalls(f).length, 0);
});

test('uncertain exact deletion stays pending, is not retried and never exports raw storage failures', async t => {
  const f = await fixture(t, {realQueue: true}), accepted = f.observed('accepted');
  f.original.storage.afterDelete = async () => { throw Error('private object URL with secret token'); };
  const result = await f.run(); assert.equal(result.completed, false); assert.equal(result.status, 'needs_reconciliation');
  assert.equal(result.leaseReleased, true); assert.equal(result.retention.pending, 1); assert.equal(f.queueStorage.tasks.size, 1);
  assert.equal(deleteCalls(f).length, 1); assert.deepEqual(f.observed('accepted'), accepted);
  assert(!JSON.stringify(result).includes('private object')); assert(!JSON.stringify(result).includes('catalog/market-rebuild'));
});

test('coalesced uncertain heartbeat cannot grant foreground cleanup authority or renewal', async t => {
  const f = await fixture(t); let leaseReads = 0;
  f.capabilities.collectQueue = async input => {
    let finish; const waiting = new Promise(resolve => { finish = resolve; });
    f.beforeRead = async name => { if (name === 'lease') { leaseReads++; await waiting;
      throw Object.assign(Error('china_state_storage_transport'), {stateStorageFailure: {version: 1,
        kind: 'china-state-storage-failure-v1', method: 'GET', target: 'lease', part: 'document', phase: 'headers', attempts: 3, cause: 'ECONNRESET'}}); } };
    f.heartbeat(); f.heartbeat(); f.heartbeat(); await turn(); assert.equal(leaseReads, 1);
    finish(); await turn(); assert.equal(f.writes.length, 1, 'uncertain heartbeat cannot renew');
    f.beforeRead = null; await input.assertAuthority(); return complete();
  };
  const result = await f.run(); assert.equal(result.completed, true, JSON.stringify(result)); assert.equal(result.heartbeatReadUncertainty.observations, 1);
  assert.equal(result.leaseReleased, true); assert.equal(f.writes.length, 2);
});

test('lost lease PUT response uses exact readback without a second acquire', async t => {
  const f = await fixture(t); let lost = false;
  f.afterWrite = async (_name, value) => { if (!lost && value.status === 'held') { lost = true; throw Error('private transport failure'); } };
  const result = await f.run(); assert.equal(result.completed, true); assert.equal(result.leaseReleased, true);
  assert.deepEqual(f.writes.map(row => row.value.status), ['held', 'released']);
  assert(!JSON.stringify(result).includes('private transport'));
});

test('source/build/reserve callbacks and adversarial error payloads cannot extend capability or report', async () => {
  for (const name of ['prepareSource', 'build', 'reserve', 'commit', 'retireTerminalAppImage'])
    await assert.rejects(runChinaRetentionMaintenance({capabilities: {[name]: () => assert.fail()}}), /maintenance_arguments/);
  let reads = 0; const getter = Object.defineProperty({}, 'message', {get() { reads++; throw Error('private'); }});
  const proxy = new Proxy({}, {get() { reads++; throw Error('private'); }, getOwnPropertyDescriptor() { reads++; throw Error('private'); }});
  for (const value of [getter, proxy, Error('china_retention_maintenance_target_state private-token'), Error('https://private.invalid/?token=secret')])
    assert.equal(chinaRetentionMaintenanceSafeError(value), 'operation_failed');
  assert.equal(reads, 0);
});

test('workflow is marker-only, serial and protected, and verifies before step-only storage/SSH credentials', async () => {
  const workflow = await fs.readFile(path.join(ROOT, '.github/workflows/catalog-next-china-retention-maintenance.yml'), 'utf8');
  assert(workflow.includes('paths: [' + PROFILE.marker + ']')); assert(workflow.includes('branches: [main]'));
  assert(!/workflow_dispatch|workflow_run|schedule:|AUTO_API|AJES|SOURCE_TOKEN/.test(workflow));
  assert(workflow.includes('group: catalog-next-china')); assert(workflow.includes('cancel-in-progress: false'));
  assert(workflow.includes('environment: regcloud-staging')); assert(workflow.includes('timeout-minutes: 30'));
  const verify = workflow.indexOf('china-retention-maintenance-entry.mjs --verify'), credentials = workflow.indexOf('SSH_PRIVATE_KEY:');
  assert(verify > 0 && credentials > verify); assert(!workflow.slice(0, verify).includes('secrets.'));
  assert(workflow.includes('GITHUB_TOKEN: ${{ github.token }}')); assert(workflow.includes('--untracked-files') === false);
  assert(workflow.includes('node --import tsx --import ./tests/helpers/offline-fetch.mjs --test tests/catalog-next-china-retention-maintenance-entry.test.mjs'));
  const required = await fs.readFile(path.join(ROOT, '.github/workflows/verify-china-photo-code.yml'), 'utf8');
  const pushPaths = required.slice(required.indexOf('    paths:'), required.indexOf('\npermissions:'));
  for (const name of ['scripts/catalog-next/china-retention-maintenance-entry.mjs',
    '.github/workflows/catalog-next-china-retention-maintenance.yml']) assert(pushPaths.includes('      - ' + name + '\n'), name);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {setImmediate as turn} from 'node:timers/promises';
import {verifyChinaRetentionInvocation, readChinaRetentionDeadline, runChinaRetentionEntry, readChinaRetentionProducerPublication,
  chinaRetentionLeaseOnlyStorage, chinaRetentionSafeError, summarizeChinaRetention,
  CHINA_RETENTION_WORKFLOW, CHINA_RETENTION_PRODUCER} from '../scripts/catalog-next/china-retention-entry.mjs';
import {maintainChinaGenerationGcQueue} from '../scripts/catalog-next/china-generation-gc-queue.mjs';
import {createChinaState} from '../scripts/catalog-next/china-state.mjs';
import {hash, copy, ordered, empty, clock, pricingSha, servingSha, acceptance, fixture as gcFixture}
  from './helpers/catalog-next-gc-fixture.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const sourceSha = '1'.repeat(40), trustedSha = '9'.repeat(40), bytes = value => Buffer.from(JSON.stringify(ordered(value)));
const repository = {id: 1289722938, full_name: 'jeep-jim/AvtoCena'};
const producer = () => ({id: 1003, workflow_id: 4321, path: CHINA_RETENTION_PRODUCER, head_branch: 'main',
  repository: copy(repository), head_repository: copy(repository), status: 'completed', conclusion: 'success',
  run_attempt: 1, event: 'schedule', head_sha: sourceSha});
const environment = () => ({GITHUB_REPOSITORY: repository.full_name, GITHUB_REPOSITORY_ID: String(repository.id),
  GITHUB_REF: 'refs/heads/main', GITHUB_WORKFLOW_REF: CHINA_RETENTION_WORKFLOW, GITHUB_JOB: 'retain',
  GITHUB_RUN_ATTEMPT: '1', GITHUB_RUN_ID: '9000', GITHUB_SHA: trustedSha, GITHUB_EVENT_NAME: 'workflow_run',
  GITHUB_TOKEN: 'synthetic-github-token', RUNNER_TEMP: '/tmp', JSON_STORAGE_DRIVER: 'object'});
const invocation = () => ({version: 1, event: 'workflow_run', sourceSha: trustedSha,
  producer: {runId: '1003', attempt: '1', headSha: sourceSha, workflowId: 4321, event: 'schedule'}});
const event = () => ({action: 'completed', repository: copy(repository), workflow_run: producer()});
const git = args => args[0] === 'rev-parse' ? trustedSha + '\n' : '';
const response = value => new Response(JSON.stringify(value), {status: 200});
const deadline = () => new Date(Date.parse(clock) + 28 * 60000).toISOString();
const jobDocument = () => ({total_count: 1, jobs: [{name: 'retain', run_id: 9000, head_sha: trustedSha,
  status: 'in_progress', conclusion: null, started_at: clock}]});
function queueStore() {
  let current = empty(), sequence = 0;
  const tasks = new Map(), calls = [];
  const stored = value => ({found: true, etag: '"queue-' + ++sequence + '"', sha256: hash(bytes(value)), value: copy(value)});
  return {tasks, calls, current: () => copy(current),
    assertPrivateBucket: async () => ({verified: true}),
    readQueue: async () => copy(current),
    async compareAndSwapQueue(previous, value) {
      assert.equal(current.etag, previous.etag); assert.equal(current.sha256, previous.sha256);
      calls.push('queue-cas'); current = stored(value);
    },
    async readTask(id) { const value = tasks.get(id); return value ? {found: true, etag: value.etag,
      data: Buffer.from(value.data), size: value.data.length} : {found: false}; },
    async createTask(id, data, condition) {
      assert.deepEqual(condition, {ifNoneMatch: '*'}); assert(!tasks.has(id)); calls.push('task-create');
      tasks.set(id, {etag: '"task-' + ++sequence + '"', data: Buffer.from(data)});
    },
    async deleteTask(id, condition) {
      const value = tasks.get(id); assert(value); assert.equal(value.etag, condition.expectedETag);
      assert.equal(hash(value.data), condition.expectedSha256); calls.push('task-delete'); tasks.delete(id);
      return {settled: true, deleted: true};
    }};
}
async function fixture(t, {publicationOwner} = {}) {
  const original = await gcFixture(t), queueStorage = queueStore();
  original.storage.deletionMode = 'fenced-immutable-reg-v1';
  original.storage.deleteExactBatch = async objects => {
    const results = [];
    for (const object of objects) {
      await original.storage.deleteIfMatch(object.key, {ifMatch: object.etag});
      results.push({key: object.key, status: 'deleted'});
    }
    return {settled: true, results};
  };
  const values = new Map(Object.entries(original.second)), writes = [], reads = [], reports = [], hostCalls = [];
  let sequence = 0, time = Date.parse(clock), timer, setup = true;
  const f = {original, queueStorage, values, writes, reads, reports, hostCalls,
    beforeRead: null, afterWrite: null, clock: () => time, setClock: value => { time = value; },
    heartbeat: () => timer(), observed: name => copy(values.get(name) ?? empty())};
  const storage = {
    assertPrivateBucket: async () => ({verified: true}),
    async read(name) { reads.push(name); await f.beforeRead?.(name); return f.observed(name); },
    async compareAndSwap(name, previous, value) {
      if (!setup) assert.equal(name, 'lease', 'maintenance cannot publish or finalize accepted/intent');
      const old = f.observed(name); assert.equal(old.etag, previous.etag); assert.equal(old.sha256, previous.sha256);
      writes.push({name, value: copy(value)});
      values.set(name, {found: true, etag: '"maintenance-' + ++sequence + '"', sha256: hash(bytes(value)), value: copy(value)});
      await f.afterWrite?.(name, value);
    }};
  f.storage = storage;
  f.replace = (name, value) => values.set(name, {found: true, etag: '"replacement-' + ++sequence + '"',
    sha256: hash(bytes(value)), value: copy(value)});
  // A real publication owned by the successful producer, not a hand-edited
  // accepted receipt: the follow-up must bind both data owner and terminal intent.
  const state = createChinaState({storage, now: () => clock});
  const {proof, ...candidate} = original.third.accepted.value.current;
  const publicationLease = await state.acquireLease({previous: empty(), owner: publicationOwner ?? candidate.owner, nonce: 'a'.repeat(32),
    expiresAt: new Date(Date.parse(clock) + 3600000).toISOString()});
  original.third = await state.commit({lease: publicationLease, ...await state.reserve({lease: publicationLease,
    previous: original.second.accepted, previousIntent: original.second.intent, candidate}), evidence: acceptance(candidate)});
  await state.releaseLease({lease: publicationLease});
  values.delete('lease'); reads.length = 0; writes.length = 0; setup = false;
  const servingPlan = {runtimeSha: servingSha, pricingRuntimeSha: pricingSha};
  f.capabilities = {verifyInvocation: async () => invocation(), readDeadline: async () => deadline(),
    readProducerPublication: async () => 'published',
    readPlans: async () => ({pricingPlan: {runtimeSha: pricingSha}, servingPlan, servingPlans: [servingPlan]}),
    createStorage: async () => storage,
    createRetireHost: input => {
      assert.equal(input.controllerSha, trustedSha); assert.equal(input.servingPlan.runtimeSha, servingSha);
      return async args => {
        await args.assertAuthority(); assert.deepEqual(await args.readState(), {accepted: f.observed('accepted'), intent: f.observed('intent')});
        hostCalls.push(args.task.reference.generationId);
        return {completed: true, retiredContainers: 1, filesDeleted: 3, freedBytes: 1234};
      };
    },
    collectQueue: input => maintainChinaGenerationGcQueue({...input, queueStorage, generationStorage: original.storage}),
    writeReport: async report => { reports.push(copy(report)); }};
  f.args = {root: ROOT, environment: environment(), capabilities: f.capabilities, now: () => new Date(time).toISOString(),
    scheduleHeartbeat: fn => { timer = fn; return () => { timer = () => assert.fail('stopped heartbeat'); }; },
    fetcher: () => assert.fail('tests never use network')};
  f.run = () => runChinaRetentionEntry(f.args);
  return f;
}
const complete = () => ({version: 1, kind: 'china-generation-gc-queue-report-v1', market: 'china', mode: 'drain',
  completed: true, status: 'complete', pending: 0, enqueued: 0, collected: 0, pruned: 0, deletedObjects: 0,
  deletedBytes: 0, alreadyAbsentObjects: 0, hostCleanupsCompleted: 0, retiredContainers: 0, filesDeleted: 0,
  freedBytes: 0, otherMarketWrites: 0, encyclopediaWrites: 0, liveCatalogWrites: 0});
const mutationCalls = f => f.original.storage.calls.filter(call => ['put', 'delete'].includes(call.method));

test('follower binds exact successful own daily metadata and executes trusted default SHA, not producer source', async () => {
  const requests = [];
  const actual = await verifyChinaRetentionInvocation({root: ROOT, environment: environment(), event: event(), git,
    fetcher: async (url, options) => { requests.push(url); assert.equal(options.redirect, 'error'); assert(options.signal);
      return response(producer()); }});
  assert.deepEqual(actual, invocation()); assert.notEqual(actual.sourceSha, actual.producer.headSha);
  assert.deepEqual(requests, ['https://api.github.com/repos/jeep-jim/AvtoCena/actions/runs/1003']);
});

test('real trusted-checkout guard ignores inherited Git repository/config overrides and refuses tracked edits', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'china-retention-invocation-'));
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  const command = args => execFileSync('/usr/bin/git', ['-c', 'core.hooksPath=/dev/null', ...args], {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: {PATH: '/usr/bin:/bin'}});
  command(['init', '--quiet']); await fs.writeFile(path.join(root, 'proof.txt'), 'reviewed\n');
  command(['add', 'proof.txt']);
  command(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--quiet', '-m', 'fixture']);
  const ownSha = command(['rev-parse', 'HEAD']).trim();
  const saved = process.env.GIT_DIR;
  try {
    process.env.GIT_DIR = '/synthetic-missing-git-directory';
    const result = await verifyChinaRetentionInvocation({root, environment: {...environment(), GITHUB_SHA: ownSha}, event: event(),
      fetcher: async () => response(producer())});
    assert.equal(result.sourceSha, ownSha);
    await fs.writeFile(path.join(root, 'proof.txt'), 'changed\n');
    await assert.rejects(verifyChinaRetentionInvocation({root, environment: {...environment(), GITHUB_SHA: ownSha}, event: event(),
      fetcher: () => assert.fail('dirty trusted checkout must be rejected before metadata')}), /trusted_checkout/);
  } finally { if (saved === undefined) delete process.env.GIT_DIR; else process.env.GIT_DIR = saved; }
});

test('failed, foreign, replayed and mismatched producer events stop before state or credentials', async t => {
  const changes = {
    failure: x => { x.workflow_run.conclusion = 'failure'; },
    pending: x => { x.workflow_run.status = 'in_progress'; },
    attempt: x => { x.workflow_run.run_attempt = 2; },
    branch: x => { x.workflow_run.head_branch = 'feature'; },
    workflow: x => { x.workflow_run.path = '.github/workflows/another.yml'; },
    foreign: x => { x.workflow_run.head_repository.id = 999; },
    repository: x => { x.repository.full_name = 'someone/fork'; },
    pull_request: x => { x.workflow_run.event = 'pull_request'; },
    action: x => { x.action = 'requested'; },
  };
  for (const [name, change] of Object.entries(changes)) await t.test(name, async () => {
    const value = event(); change(value);
    await assert.rejects(verifyChinaRetentionInvocation({environment: environment(), event: value, git,
      fetcher: () => assert.fail('invalid event cannot access metadata')}), /china_retention_(event|producer)/);
  });
  await assert.rejects(verifyChinaRetentionInvocation({environment: environment(), event: event(), git,
    fetcher: async () => response({...producer(), head_sha: '2'.repeat(40)})}), /producer_metadata/);
  await assert.rejects(verifyChinaRetentionInvocation({environment: environment(), event: event(), git,
    fetcher: async () => response({...producer(), event: 'push'})}), /producer_metadata/);
  await assert.rejects(verifyChinaRetentionInvocation({environment: environment(), event: event(), git: () => sourceSha,
    fetcher: () => assert.fail()}), /trusted_checkout/);
  await assert.rejects(verifyChinaRetentionInvocation({environment: {...environment(), GITHUB_RUN_ATTEMPT: '2'}, event: event(), git}), /workflow/);
});

const producerJobs = ({windowOnly = false, published = true} = {}) => {
  const step = (name, conclusion) => ({name, conclusion, status: 'completed'});
  const job = (name, conclusion = 'success', steps = []) => ({name, conclusion, steps,
    run_id: 1003, run_attempt: 1, head_sha: sourceSha, status: 'completed'});
  return {total_count: 4, jobs: [job('live'), job('contracts'),
    windowOnly ? job('prepare', 'skipped') : job('prepare'),
    windowOnly ? job('refresh', 'skipped') : job('refresh', 'success', [
      step('Replace China data on the current application', published ? 'success' : 'skipped'),
      step('Report current window', published ? 'skipped' : 'success'),
    ])]};
};

test('authenticates exact producer jobs and distinguishes both no-publication paths from publication', async () => {
  for (const [value, expected] of [
    [producerJobs({windowOnly: true}), 'not_due'], [producerJobs({published: false}), 'not_due'], [producerJobs(), 'published'],
  ]) {
    const visited = [];
    const outcome = await readChinaRetentionProducerPublication(invocation().producer, {
      environment: environment(), fetcher: async url => { visited.push(url); return response(value); },
    });
    assert.equal(outcome, expected);
    assert.deepEqual(visited, ['https://api.github.com/repos/jeep-jim/AvtoCena/actions/runs/1003/jobs?filter=latest&per_page=100']);
  }
});

test('missing, replayed, foreign, incomplete or contradictory jobs cannot attest publication', async () => {
  for (const change of [
    value => value.jobs.pop(),
    value => value.jobs[3].run_id++,
    value => value.jobs[3].run_attempt++,
    value => { value.jobs[3].head_sha = trustedSha; },
    value => { value.jobs[3].status = 'in_progress'; },
    value => { value.jobs[3].name = 'prepare'; },
    value => value.jobs[3].steps.pop(),
    value => { value.jobs[3].steps[1].conclusion = 'success'; },
    value => { value.jobs[1].conclusion = 'failure'; },
    value => { value.jobs[3].steps[0].conclusion = 'failure'; },
  ]) {
    const value = producerJobs(); change(value);
    await assert.rejects(readChinaRetentionProducerPublication(invocation().producer, {
      environment: environment(), fetcher: async () => response(value),
    }), /china_retention_producer_jobs/);
  }
});

test('a successful due check without publication records a no-op before any storage or host access', async () => {
  const reports = [];
  const result = await runChinaRetentionEntry({
    root: ROOT, environment: environment(), now: () => clock,
    capabilities: {
      verifyInvocation: async () => invocation(), readDeadline: async () => deadline(),
      readProducerPublication: async () => 'not_due',
      readPlans: () => assert.fail('no-op must not read storage plans'),
      createStorage: () => assert.fail('no-op must not access storage or a lease'),
      createRetireHost: () => assert.fail('no-op must not access the serving host'),
      collectQueue: () => assert.fail('no-op must not drain the retirement queue'),
      writeReport: async report => reports.push(copy(report)),
    },
    scheduleHeartbeat: () => assert.fail('no-op must not start a lease heartbeat'),
    fetcher: () => assert.fail('no additional network requests'),
  });
  assert.equal(result.completed, true);
  assert.equal(result.status, 'no_publication');
  assert.equal(result.producerPublication, 'not_due');
  assert.equal(result.leaseAcquired, false);
  assert.equal(result.leaseReleased, false);
  assert.equal(result.acceptedStateWrites, 0);
  assert.equal(result.intentStateWrites, 0);
  assert.deepEqual(reports, [result]);
});

test('cleanup deadline is the actual own job start plus 28 minutes and is never reset at script admission', async () => {
  const env = environment();
  const result = await readChinaRetentionDeadline({environment: env, now: () => Date.parse(clock) + 7 * 60000,
    fetcher: async (url, options) => {
      assert.equal(url, 'https://api.github.com/repos/jeep-jim/AvtoCena/actions/runs/9000/jobs?filter=latest&per_page=100');
      assert.equal(options.redirect, 'error'); return response(jobDocument());
    }});
  assert.equal(result, deadline());
  await assert.rejects(readChinaRetentionDeadline({environment: env, now: () => Date.parse(deadline()),
    fetcher: async () => response(jobDocument())}), /deadline/);
  for (const field of ['name', 'head_sha', 'run_id', 'status']) {
    const value = jobDocument(); value.jobs[0][field] = 'wrong';
    await assert.rejects(readChinaRetentionDeadline({environment: env, now: () => Date.parse(clock),
      fetcher: async () => response(value)}), /deadline_job/);
  }
});

test('deadline metadata refusals identify a fixed predicate before any storage or cleanup access', async t => {
  const changes = {
    total: value => { value.total_count = 0; },
    list: value => { value.jobs = 'private response content'; },
    count: value => { value.jobs.push({...value.jobs[0]}); },
    record: value => { value.jobs[0] = null; },
    name: value => { value.jobs[0].name = 'private job name'; },
    run: value => { value.jobs[0].run_id = 9001; },
    source: value => { value.jobs[0].head_sha = '2'.repeat(40); },
    status: value => { value.jobs[0].status = 'queued'; },
    conclusion: value => { value.jobs[0].conclusion = 'private conclusion'; },
    started_at: value => { value.jobs[0].started_at = 'private invalid time'; },
    clock: value => { value.jobs[0].started_at = new Date(Date.parse(clock) + 1).toISOString(); },
  };
  for (const [suffix, change] of Object.entries(changes)) await t.test(suffix, async () => {
    const value = jobDocument(), reports = [], requests = [];
    change(value);
    const result = await runChinaRetentionEntry({root: ROOT, environment: environment(), now: () => clock,
      capabilities: {
        verifyInvocation: async () => invocation(),
        readPlans: () => assert.fail('rejected deadline cannot read plans'),
        createStorage: () => assert.fail('rejected deadline cannot access private storage'),
        createRetireHost: () => assert.fail('rejected deadline cannot create host capability'),
        collectQueue: () => assert.fail('rejected deadline cannot access retirement queue'),
        writeReport: async report => { reports.push(copy(report)); },
      },
      scheduleHeartbeat: () => assert.fail('rejected deadline cannot begin lease heartbeat'),
      fetcher: async url => { requests.push(url); return response(value); },
    });
    assert.equal(result.completed, false);
    assert.equal(result.status, 'paused');
    assert.equal(result.errorCode, 'deadline_job_' + suffix);
    assert.deepEqual(result.failure, {phase: 'maintenance', reason: 'deadline_job_' + suffix});
    assert.equal(result.leaseAcquired, false); assert.equal(result.leaseReleased, false);
    for (const name of ['supplierRequests', 'sourcePreparations', 'applicationBuilds',
      'publicationReservations', 'acceptedStateWrites', 'intentStateWrites']) assert.equal(result[name], 0, name);
    assert.equal(result.deadlineAt, undefined);
    assert.equal(requests.length, 1, 'one bounded metadata read, no retries or alternate authority');
    assert.deepEqual(reports, [result]);
    assert(!JSON.stringify(result).includes('private'));
  });
});

test('deadline categories retain the old aggregate and do not admit arbitrary suffixes or messages', () => {
  assert.equal(chinaRetentionSafeError(Error('china_retention_deadline_job')), 'deadline_job');
  assert.equal(chinaRetentionSafeError(Error('china_retention_deadline_job_source')), 'deadline_job_source');
  assert.equal(chinaRetentionSafeError(Error('china_retention_deadline_job_private_payload')), 'operation_failed');
  assert.equal(chinaRetentionSafeError(Error('china_retention_deadline_job_source private token')), 'operation_failed');
});

test('state wrapper exposes only lease CAS and never publication mutations', async () => {
  let writes = 0;
  const storage = chinaRetentionLeaseOnlyStorage({assertPrivateBucket: async () => ({verified: true}), read: async () => empty(),
    compareAndSwap: async () => { writes++; }});
  for (const name of ['accepted', 'intent', 'other']) assert.throws(() => storage.compareAndSwap(name, empty(), {}), /storage_scope/);
  assert.throws(() => storage.read('source'), /storage_scope/);
  await storage.compareAndSwap('lease', empty(), {}); assert.equal(writes, 1);
});

test('real queue drains after accepted producer, preserves current/rollback and never writes accepted or intent', async t => {
  const f = await fixture(t), before = {accepted: f.observed('accepted'), intent: f.observed('intent')};
  const result = await f.run();
  assert.equal(result.completed, true, JSON.stringify(result)); assert.equal(result.status, 'complete'); assert.equal(result.leaseReleased, true);
  assert.equal(result.retention.collected, 1); assert.equal(result.retention.pending, 0);
  assert.deepEqual(f.hostCalls, ['gen_china_1001_1']); assert(!f.original.storage.objects.has(f.original.completeKey));
  for (const key of f.original.protectedKeys) assert(f.original.storage.objects.has(key), key);
  assert.deepEqual({accepted: f.observed('accepted'), intent: f.observed('intent')}, before);
  assert(f.writes.every(row => row.name === 'lease')); assert.equal(f.writes.length, 2);
  for (const key of ['supplierRequests', 'sourcePreparations', 'applicationBuilds', 'publicationReservations', 'acceptedStateWrites', 'intentStateWrites'])
    assert.equal(result[key], 0);
  assert.deepEqual(f.reports, [result]);
});

test('late or no-op producer cannot clean a different accepted publication', async t => {
  for (const key of ['runId', 'headSha', 'attempt']) await t.test(key, async () => {
    const f = await fixture(t);
    if (key === 'attempt') {
      f.capabilities.verifyInvocation = async () => ({...invocation(), producer: {...invocation().producer, attempt: '2'}});
    } else f.capabilities.verifyInvocation = async () => ({...invocation(), producer: {...invocation().producer,
      [key]: key === 'runId' ? '1002' : '7'.repeat(40)}});
    const result = await f.run();
    assert.equal(result.status, key === 'attempt' ? 'paused' : 'superseded');
    assert.equal(result.completed, key !== 'attempt'); assert.equal(mutationCalls(f).length, 0);
    assert.equal(f.queueStorage.calls.length, 0); assert.equal(f.hostCalls.length, 0);
  });
});

test('active foreign lease and expired job deadline cause no cleanup access or publication writes', async t => {
  const f = await fixture(t);
  f.capabilities.collectQueue = () => assert.fail(); f.capabilities.createRetireHost = () => assert.fail();
  f.replace('lease', {version: 1, kind: 'china-market-lease-v1', market: 'china', epoch: 1,
    owner: {runId: '7777', attempt: '1', revision: sourceSha}, nonce: 'b'.repeat(32), status: 'held',
    acquiredAt: clock, expiresAt: new Date(Date.parse(clock) + 60000).toISOString(), releasedAt: null});
  const busy = await f.run(); assert.equal(busy.status, 'lease_busy', JSON.stringify(busy)); assert.equal(f.writes.length, 0);
  const g = await fixture(t); g.capabilities.readDeadline = async () => clock;
  g.capabilities.createStorage = () => assert.fail('expired work cannot access private storage');
  const expired = await g.run(); assert.equal(expired.status, 'deadline'); assert.equal(g.writes.length, 0);
});

test('later terminal publication sharing the same data owner is skipped without retiring anything', async t => {
  const f = await fixture(t, {publicationOwner: {runId: '1004', attempt: '1', revision: sourceSha}});
  assert.equal(f.observed('accepted').value.current.owner.runId, '1003');
  assert.equal(f.observed('intent').value.owner.runId, '1004');
  const result = await f.run(); assert.equal(result.status, 'superseded'); assert.equal(result.leaseReleased, true);
  assert.equal(f.hostCalls.length, 0); assert.equal(f.queueStorage.calls.length, 0); assert.equal(mutationCalls(f).length, 0);
});

test('unresolved or unreviewed accepted state stops before queue and host operations', async t => {
  for (const scenario of ['pending', 'unreviewed']) await t.test(scenario, async () => {
    const f = await fixture(t);
    if (scenario === 'pending') f.replace('intent', {...f.observed('intent').value, status: 'pending', resolution: null});
    else f.capabilities.readPlans = async () => ({pricingPlan: {runtimeSha: pricingSha}, servingPlans: []});
    const result = await f.run(); assert.equal(result.completed, false); assert.equal(f.queueStorage.calls.length, 0);
    assert.equal(f.hostCalls.length, 0); assert.equal(mutationCalls(f).length, 0);
  });
});

test('lease drift during drain prevents the first destructive call and never releases a replacement owner', async t => {
  const f = await fixture(t), collect = f.capabilities.collectQueue;
  f.capabilities.collectQueue = async input => {
    f.replace('lease', {...f.observed('lease').value, owner: {runId: '7777', attempt: '1', revision: sourceSha}});
    return collect(input);
  };
  const result = await f.run();
  assert.equal(result.completed, false); assert.equal(result.status, 'needs_reconciliation');
  assert.equal(result.leaseReleasePending, true); assert.equal(result.leaseReleased, false);
  assert.equal(f.observed('lease').value.owner.runId, '7777'); assert.equal(f.hostCalls.length, 0);
  assert.equal(mutationCalls(f).length, 0); assert.equal(f.writes.length, 1);
});

test('changed accepted ETag during collection is not rebased and current/rollback remain intact', async t => {
  const f = await fixture(t), collect = f.capabilities.collectQueue;
  f.capabilities.collectQueue = async input => {
    f.replace('accepted', f.observed('accepted').value);
    return collect(input);
  };
  const result = await f.run(); assert.equal(result.completed, false); assert.equal(result.errorCode, 'state_changed');
  assert.equal(f.hostCalls.length, 0); assert.equal(mutationCalls(f).length, 0); assert.equal(result.leaseReleased, true);
});

test('deadline reached after admission leaves the real immutable task pending and sends no deletion', async t => {
  const f = await fixture(t), collect = f.capabilities.collectQueue;
  await maintainChinaGenerationGcQueue({mode: 'enqueue-only', queueStorage: f.queueStorage,
    readState: async () => f.original.third, assertAuthority: async () => {}, now: () => clock});
  const before = f.queueStorage.current();
  f.capabilities.collectQueue = async input => {
    for (const minutes of [8, 16]) { f.setClock(Date.parse(clock) + minutes * 60000); await input.assertAuthority(); }
    f.setClock(Date.parse(deadline())); return collect(input);
  };
  const result = await f.run(); assert.equal(result.status, 'deadline'); assert.equal(result.completed, false);
  assert.equal(result.leaseReleased, true); assert.deepEqual(f.queueStorage.current(), before);
  assert.equal(f.hostCalls.length, 0); assert.equal(mutationCalls(f).length, 0);
});

test('unknown object deletion leaves exact resumable work and never changes acceptance', async t => {
  const f = await fixture(t), before = f.observed('accepted');
  f.original.storage.afterDelete = async () => { throw Error('private object URL and token must not escape'); };
  const result = await f.run();
  assert.equal(result.completed, false); assert.equal(result.status, 'needs_reconciliation'); assert.equal(result.leaseReleased, true);
  assert.equal(result.retention.pending, 1); assert.equal(f.queueStorage.tasks.size, 1);
  assert.deepEqual(f.observed('accepted'), before); assert.equal(f.original.storage.calls.filter(row => row.method === 'delete').length, 1);
  assert(!JSON.stringify(result).includes('private object')); assert(!JSON.stringify(result).includes('catalog/market-rebuild'));
});

test('coalesced heartbeat never queues repeated observations while one lease read is pending', async t => {
  const f = await fixture(t);
  f.capabilities.collectQueue = async input => {
    let finish; const waiting = new Promise(resolve => { finish = resolve; }); let reads = 0;
    f.beforeRead = async name => { if (name === 'lease') { reads++; await waiting; } };
    f.heartbeat(); f.heartbeat(); f.heartbeat(); await turn(); assert.equal(reads, 1);
    finish(); await turn(); f.beforeRead = null;
    await input.assertAuthority(); return complete();
  };
  const result = await f.run(); assert.equal(result.completed, true); assert.equal(result.leaseReleased, true);
});

test('typed background GET uncertainty never substitutes for a fresh foreground lease fence', async t => {
  const f = await fixture(t);
  const transport = () => Object.assign(Error('china_state_storage_transport'), {stateStorageFailure: {
    version: 1, kind: 'china-state-storage-failure-v1', method: 'GET', target: 'lease', part: 'document', phase: 'headers', attempts: 3, cause: 'ECONNRESET'}});
  f.capabilities.collectQueue = async input => {
    let first = true;
    f.beforeRead = async name => { if (name === 'lease' && first) { first = false; throw transport(); } };
    f.heartbeat(); await turn();
    assert.equal(first, false); await input.assertAuthority(); return complete();
  };
  const result = await f.run(); assert.equal(result.completed, true);
  assert.equal(result.heartbeatReadUncertainty.observations, 1); assert.equal(result.authorityFailure, undefined);
  const g = await fixture(t);
  g.capabilities.collectQueue = async input => { g.beforeRead = async name => { if (name === 'lease') throw transport(); };
    await input.assertAuthority(); assert.fail('foreground failure cannot grant deletion authority'); };
  const failed = await g.run(); assert.equal(failed.completed, false); assert.equal(failed.leaseReleasePending, true);
  assert.equal(mutationCalls(g).length, 0);
});

test('renewal write ambiguity is not retried and final release cannot use an obsolete lease observation', async t => {
  const f = await fixture(t); let heldWrites = 0;
  f.afterWrite = async (_name, value) => {
    if (value.status !== 'held' || ++heldWrites !== 2) return;
    f.beforeRead = async name => {
      if (name !== 'lease') return;
      f.beforeRead = null;
      throw Object.assign(Error('china_state_storage_response_incomplete'), {stateStorageFailure: {
        version: 1, kind: 'china-state-storage-failure-v1', method: 'GET', target: 'lease',
        part: 'document', phase: 'body', attempts: 3, cause: 'ECONNRESET'}});
    };
    throw Object.assign(Error('china_state_storage_transport'), {
      stateStorageFailure: {version: 1, kind: 'china-state-storage-failure-v1', method: 'PUT', target: 'lease',
        part: 'document', phase: 'headers', attempts: 1, cause: 'ECONNRESET'}});
  };
  f.capabilities.collectQueue = async input => { f.setClock(Date.parse(clock) + 8 * 60000);
    await input.assertAuthority(); assert.fail('unknown renewal cannot permit collection'); };
  const result = await f.run(); assert.equal(result.completed, false); assert.equal(result.leaseReleasePending, true, JSON.stringify(result));
  assert.equal(heldWrites, 2); assert.equal(f.writes.length, 2); assert.equal(mutationCalls(f).length, 0);
});

test('a lost renewal PUT acknowledgement is resolved only by exact readback, without another renewal PUT', async t => {
  const f = await fixture(t); let heldWrites = 0;
  f.afterWrite = async (_name, value) => { if (value.status === 'held' && ++heldWrites === 2) throw Error('private lost PUT reply'); };
  f.capabilities.collectQueue = async input => {
    f.setClock(Date.parse(clock) + 8 * 60000); await input.assertAuthority(); return complete();
  };
  const result = await f.run(); assert.equal(result.completed, true); assert.equal(result.leaseReleased, true);
  assert.equal(heldWrites, 2); assert.equal(f.writes.length, 3); assert(!JSON.stringify(result).includes('private'));
});

test('foreign exception getters and private queue fields cannot enter the aggregate report', () => {
  let accessed = false;
  assert.equal(chinaRetentionSafeError({get message() { accessed = true; return 'secret'; }}), 'operation_failed');
  assert.equal(accessed, false); assert.equal(chinaRetentionSafeError(new Proxy({}, {getOwnPropertyDescriptor() { throw Error('secret'); }})), 'operation_failed');
  const summary = summarizeChinaRetention({...complete(), errors: ['private token'], key: 'private object', url: 'private URL'});
  assert(!JSON.stringify(summary).includes('private'));
  assert.throws(() => summarizeChinaRetention({...complete(), liveCatalogWrites: 1}), /result/);
});

test('workflow isolates cleanup after success, shares writer concurrency and never checks out producer artifact code', async () => {
  const source = await fs.readFile(path.join(ROOT, '.github/workflows/catalog-next-china-retention.yml'), 'utf8');
  assert(source.includes('workflow_run:')); assert(source.includes("workflows: ['China independent daily - accepted source and retained image']"));
  assert(source.includes('types: [completed]')); assert(source.includes('group: catalog-next-china'));
  assert(source.includes('cancel-in-progress: false')); assert(source.includes('timeout-minutes: 30'));
  assert(source.includes('ref: ${{ github.sha }}')); assert(!source.includes('ref: ${{ github.event.workflow_run.head_sha }}'));
  assert(source.includes("github.event.workflow_run.conclusion == 'success'")); assert(source.includes('github.event.workflow_run.run_attempt == 1'));
  assert(source.indexOf('china-retention-entry.mjs --verify') < source.indexOf('SSH_PRIVATE_KEY:'));
  for (const command of ['AUTO_API', '--checkout', 'daily-entry.mjs --run', 'docker build', 'download-artifact', 'workflow_dispatch:', 'schedule:'])
    assert(!source.includes(command), command);
});

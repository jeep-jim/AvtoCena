import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import * as actual from '../scripts/catalog-next/resource-snapshot-post98-entry.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), AT = Date.parse('2026-12-03T03:00:00.000Z');
const sha = value => createHash('sha256').update(value).digest('hex');
const RUNTIME = 'a'.repeat(40), CALCULATION = 'b'.repeat(64);
// Positive tests use a separate temporary module with synthetic compile-time
// identities. Tests never change the production entry or collector on disk.
const moduleRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'post98-resources-bound-fixture-'));
after(() => fs.rmSync(moduleRoot, {recursive: true, force: true}));
const production = actual.POST98_RESOURCE_SNAPSHOT;
const bind = text => text.replaceAll(production.runtime, RUNTIME).replaceAll(production.calculationVersion, CALCULATION);
const inputs = Object.fromEntries([production.inventory, production.knownHosts, production.markerVerifier]
  .map(file => [file, fs.readFileSync(path.join(ROOT, file))]));
inputs[production.inventory] = Buffer.from(bind(inputs[production.inventory].toString()));
for (const [file, bytes] of Object.entries(inputs)) {
  fs.mkdirSync(path.dirname(path.join(moduleRoot, file)), {recursive: true}); fs.writeFileSync(path.join(moduleRoot, file), bytes);
}
const entryPath = path.join(moduleRoot, 'scripts/catalog-next/resource-snapshot-post98-entry.mjs');
fs.mkdirSync(path.dirname(entryPath), {recursive: true});
const actualEntry = fs.readFileSync(path.join(ROOT, 'scripts/catalog-next/resource-snapshot-post98-entry.mjs'), 'utf8');
fs.writeFileSync(entryPath, bind(actualEntry)
  .replace(production.inventorySha256, sha(inputs[production.inventory])));
const unboundEntryPath = path.join(moduleRoot, 'scripts/catalog-next/unbound-resource-fixture.mjs');
fs.writeFileSync(unboundEntryPath, actualEntry.replace("runtime: '" + production.runtime + "'", "runtime: 'UNBOUND_TEST_RUNTIME'")
  .replace("calculationVersion: '" + production.calculationVersion + "'", "calculationVersion: 'UNBOUND_TEST_CALCULATION'"));
const unbound = await import(pathToFileURL(unboundEntryPath));
const {POST98_RESOURCE_SNAPSHOT: P, verifyPost98ResourceSnapshotInvocation: verifyInvocation,
  readPost98ResourceSnapshotHost: readHost, projectPost98ResourceSnapshot: project,
  runPost98ResourceSnapshot: run, post98ResourceSnapshotSafeError: safeError} = await import(pathToFileURL(entryPath));
const original = file => Buffer.from(inputs[file]);
const sources = () => ({inventory: original(P.inventory), knownHosts: original(P.knownHosts)});

function fixture(t, {existingMarker = false, modifySource} = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'post98-resource-snapshot-test-'));
  t.after(() => fs.rmSync(directory, {recursive: true, force: true}));
  const root = path.join(directory, 'repo'), eventPath = path.join(directory, 'event.json'); fs.mkdirSync(root);
  const git = args => execFileSync('/usr/bin/git', ['-c', 'core.hooksPath=/dev/null', '-c', 'user.name=Fixture',
    '-c', 'user.email=fixture@example.invalid', ...args], {cwd: root, encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'], env: {PATH: '/usr/bin:/bin'}}).trim();
  const write = (file, value) => { fs.mkdirSync(path.dirname(path.join(root, file)), {recursive: true}); fs.writeFileSync(path.join(root, file), value); };
  git(['init', '--quiet', '--initial-branch=main']);
  for (const file of [P.inventory, P.knownHosts, P.markerVerifier]) write(file, original(file));
  write('controller.txt', 'reviewed\n');
  if (existingMarker) write(P.marker, JSON.stringify({version: 1, operation: P.operation, approvedSourceSha: '0'.repeat(40)}));
  modifySource?.({root, write});
  const commit = () => { git(['add', '--all']); git(['commit', '--quiet', '-m', 'synthetic fixture']); return git(['rev-parse', 'HEAD']); };
  const parent = commit();
  const environment = {GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: P.repository, GITHUB_REPOSITORY_ID: P.repositoryId,
    GITHUB_REF: 'refs/heads/main', GITHUB_WORKFLOW_REF: P.repository + '/' + P.workflow + '@refs/heads/main',
    GITHUB_JOB: 'observe', GITHUB_EVENT_NAME: 'push', GITHUB_RUN_ATTEMPT: '1', GITHUB_RUN_ID: '123', GITHUB_EVENT_PATH: eventPath};
  const marker = {version: 1, operation: P.operation, approvedSourceSha: parent};
  const push = ({value = marker, extra = false, event = {}} = {}) => {
    write(P.marker, JSON.stringify(value)); if (extra) write('controller.txt', 'bundled code\n');
    environment.GITHUB_SHA = commit();
    fs.writeFileSync(eventPath, JSON.stringify({before: parent, after: environment.GITHUB_SHA, ref: environment.GITHUB_REF,
      created: false, deleted: false, forced: false, ...event}));
  };
  return {root, environment, marker, parent, push, write, git, commit, eventPath};
}
const memory = () => ({MemTotal: 16e9, MemAvailable: 8e9, MemFree: 4e9, Buffers: 1e8, Cached: 3e9,
  SReclaimable: 1e8, Slab: 1e8, SUnreclaim: 0, Shmem: 0, Dirty: 0, SwapTotal: 1e9, SwapFree: 1e9});
const roots = ['root', 'releases', 'docker', 'containerd', 'logs', 'temporary'];
const cpuKeys = ['user', 'nice', 'system', 'idle', 'iowait', 'irq', 'softirq', 'steal'];
const numbers = (keys, value) => Object.fromEntries(keys.map(key => [key, value]));
const pressure = () => ({status: 'ok', some: {avg10: 1, avg60: 2, avg300: 3, totalUsec: 400}, full: null});
const pressures = () => ({cpu: pressure(), memory: pressure(), io: pressure()});
function inventory() {
  const filesystems = () => Object.fromEntries(roots.map(key => [key, {status: 'ok', inodesSupported: true,
    deviceId: 42, totalBytes: 100e9, availableBytes: 39e9, freeBytes: 40e9, totalInodes: 1000, freeInodes: 400, availableInodes: 390}]));
  return {kind: 'regcloud-resource-snapshot-post98-20261203-v1', status: 'observed', measuredAtUtc: new Date(AT).toISOString(),
    mutations: 0, providerRequests: 0, healthRequests: 2, runtimeLockHeld: true, healthAndContainersUnchanged: true,
    health: {ok: true, status: 200, releaseSha: RUNTIME, calculationVersion: CALCULATION}, servingContainerId: 'c'.repeat(64),
    cpu: {status: 'ok', elapsedMs: 1007, beforeTicks: numbers(cpuKeys, 10), afterTicks: numbers(cpuKeys, 20),
      deltaTicks: numbers(cpuKeys, 10), busyPercentExcludingIowait: 75, iowaitPercent: 12.5},
    memoryBefore: memory(), memoryAfter: memory(), filesystemsBefore: filesystems(), filesystemsAfter: filesystems(),
    containers: [{id: 'c'.repeat(64), runtimeSha: RUNTIME, imageId: 'sha256:' + 'd'.repeat(64), running: true,
      oomKilled: false, restartCount: 0,
      cgroup: {status: 'ok', memory: {status: 'ok', currentBytes: 1e9, swapBytes: 0,
        maxBytes: {unlimited: true, value: null},
        statBytes: numbers(['anon', 'file', 'shmem', 'file_mapped', 'inactive_file', 'active_file', 'kernel', 'slab', 'slab_reclaimable'], null),
        events: numbers(['low', 'high', 'max', 'oom', 'oom_kill', 'oom_group_kill'], 0)},
        cpu: {status: 'ok', stat: numbers(['usage_usec', 'user_usec', 'system_usec', 'nr_periods', 'nr_throttled', 'throttled_usec'], 1),
          quotaUsec: null, quotaUnlimited: true, periodUsec: 100000},
        pids: {status: 'ok', current: 12, max: {unlimited: false, value: 100}, events: {max: 0}}, pressure: pressures()},
      initProcessMemory: {status: 'ok', pid: 123, scope: 'container_init_process_only', rssSource: 'proc-smaps-rollup',
        rssBytes: 1e8, pssBytes: 9e7, privateDirtyBytes: 1e7, swapBytes: 0}}], hostPressure: pressures(),
    savedSampler: {status: 'read', sampledAtEpochMs: AT - 86400000, ageMs: 86400000,
      reportedCpuUsedPercent: 5, logicalCores: 4, memory: {total: 10, used: 6, available: 4}, disk: {total: 100, used: 60, available: 40}}};
}
const bytes = value => Buffer.from(JSON.stringify(value));

test('unbound entry refuses before Git, credentials, injected host or output CLI', async () => {
  const environment = new Proxy({}, {get() { assert.fail('unbound preparation must not inspect environment'); }});
  assert.throws(() => unbound.verifyPost98ResourceSnapshotInvocation({environment, root: '/missing'}), /binding/);
  assert.throws(() => unbound.readPost98ResourceSnapshotHost({environment, execute: () => assert.fail()}), /binding/);
  assert.throws(() => unbound.projectPost98ResourceSnapshot(bytes(inventory())), /binding/);
  const result = await unbound.runPost98ResourceSnapshot({environment, now: () => AT,
    verify: () => assert.fail(), readHost: () => assert.fail(), writeReport: () => {}});
  assert.equal(result.errorCode, 'binding'); assert.equal(result.observation, null);
  for (const argument of ['--verify', '--snapshot']) {
    const run = spawnSync(process.execPath, [unboundEntryPath, argument], {cwd: moduleRoot, encoding: 'utf8', timeout: 5000});
    assert.equal(run.status, 1); assert.equal(run.stdout, ''); assert.equal(run.stderr, 'binding\n');
    assert.equal(fs.existsSync(path.join(moduleRoot, P.report)), false);
  }
  assert.equal(sha(fs.readFileSync(path.join(ROOT, production.inventory))), production.inventorySha256);
  if (!/^[a-f0-9]{40}$/.test(production.runtime)) {
    assert.throws(() => actual.verifyPost98ResourceSnapshotInvocation({environment, root: '/missing'}), /binding/);
  }
  const args = spawnSync(process.execPath, [entryPath, '--snapshot', '--expected-runtime=' + RUNTIME],
    {cwd: moduleRoot, encoding: 'utf8', timeout: 5000});
  assert.equal(args.status, 1); assert.equal(args.stderr, 'arguments\n'); assert.equal(args.stdout, '');
});

test('synthetically bound real Git accepts only marker-only parent transitions with frozen source', t => {
  for (const existingMarker of [false, true]) {
    const f = fixture(t, {existingMarker}); f.push(); const result = verifyInvocation({root: f.root, environment: f.environment});
    assert.equal(result.invocation.approvedSourceSha, f.parent); assert.equal(result.invocation.sourceSha, f.environment.GITHUB_SHA);
    assert.equal(result.invocation.runId, '123'); assert.equal(sha(result.inventory), P.inventorySha256);
  }
});

test('bundled changes, caller-chosen identity, wrong parent and forced push cannot contact host', async t => {
  const changes = {
    bundled: () => ({extra: true}), parent: f => ({value: {...f.marker, approvedSourceSha: 'c'.repeat(40)}}),
    callerRuntime: f => ({value: {...f.marker, expectedRuntime: RUNTIME}}),
    operation: f => ({value: {...f.marker, operation: 'cleanup-anything'}}), forced: () => ({event: {forced: true}}),
    transition: () => ({event: {before: 'd'.repeat(40)}}), created: () => ({event: {created: true}}),
  };
  for (const [name, change] of Object.entries(changes)) await t.test(name, async t => {
    const f = fixture(t); f.push(change(f));
    const result = await run({root: f.root, environment: f.environment, now: () => AT,
      readHost: () => assert.fail(), writeReport: () => {}});
    assert.equal(result.errorCode, 'invocation');
  });
});

test('native context, first attempt and clean tracked checkout are mandatory before secrets', async t => {
  const f = fixture(t); f.push();
  for (const [key, value] of [['GITHUB_ACTIONS', 'false'], ['GITHUB_REPOSITORY', 'other/repo'], ['GITHUB_REPOSITORY_ID', '1'],
    ['GITHUB_REF', 'refs/heads/other'], ['GITHUB_WORKFLOW_REF', 'other'], ['GITHUB_JOB', 'release'],
    ['GITHUB_EVENT_NAME', 'workflow_dispatch'], ['GITHUB_RUN_ATTEMPT', '2'], ['GITHUB_SHA', 'e'.repeat(40)]]) {
    const environment = {...f.environment, [key]: value};
    Object.defineProperty(environment, 'SSH_PRIVATE_KEY', {get() { assert.fail('guard before secret'); }});
    const result = await run({root: f.root, environment, now: () => AT, readHost: () => assert.fail(), writeReport: () => {}});
    assert.equal(result.status, 'failed', key);
  }
  f.write('controller.txt', 'uncommitted\n');
  assert.throws(() => verifyInvocation({root: f.root, environment: f.environment}), /source/);
});

test('changed or symlinked collector, host keys and verifier fail before transport', async t => {
  for (const file of [P.inventory, P.knownHosts, P.markerVerifier]) await t.test(file, t => {
    const f = fixture(t, {modifySource: ({write}) => write(file, Buffer.concat([original(file), Buffer.from('\n')]))}); f.push();
    assert.throws(() => verifyInvocation({root: f.root, environment: f.environment}), /source/);
  });
  const f = fixture(t, {modifySource: ({root}) => {
    fs.renameSync(path.join(root, P.inventory), path.join(root, 'copy.py'));
    fs.symlinkSync('../copy.py', path.join(root, P.inventory));
  }}); f.push();
  assert.throws(() => verifyInvocation({root: f.root, environment: f.environment}), /source/);
});

test('one SSH command has pinned stdin, strict host keys, isolated env and finite private pipes', () => {
  const input = sources(), secret = 'synthetic-private-key'; let calls = 0, keyPath, hostsPath;
  const result = readHost({...input, environment: {SSH_PRIVATE_KEY: secret, UNRELATED_SECRET: 'never-pass'}, execute: (command, args, options) => {
    calls++; assert.equal(command, '/usr/bin/ssh');
    for (const option of ['StrictHostKeyChecking=yes', 'IdentitiesOnly=yes', 'ForwardAgent=no', 'ClearAllForwardings=yes',
      'GlobalKnownHostsFile=/dev/null', 'UpdateHostKeys=no']) assert(args.includes(option));
    assert.deepEqual(args.slice(-2), ['root@151.248.113.177', '/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -']);
    keyPath = args[args.indexOf('-i') + 1]; hostsPath = args.find(value => value.startsWith('UserKnownHostsFile=')).slice(19);
    assert.equal(fs.readFileSync(keyPath, 'utf8'), secret + '\n'); assert.equal(fs.statSync(keyPath).mode & 0o777, 0o600);
    assert(fs.readFileSync(hostsPath).equals(input.knownHosts)); assert(options.input.equals(input.inventory));
    assert.deepEqual(options.env, {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'}); assert.equal(options.timeout, 120000);
    assert.equal(options.maxBuffer, 2 * 1024 * 1024); assert.equal(options.killSignal, 'SIGKILL');
    assert.deepEqual(options.stdio, ['pipe', 'pipe', 'pipe']); assert(!JSON.stringify(args).includes(secret));
    return bytes(inventory());
  }});
  assert.equal(calls, 1); assert(result.equals(bytes(inventory())));
  assert.equal(fs.existsSync(keyPath), false); assert.equal(fs.existsSync(hostsPath), false);
});

test('transport, source tampering and byte excess remain private failures with no retry', () => {
  const input = sources(), environment = {SSH_PRIVATE_KEY: 'synthetic-key'}; let calls = 0;
  assert.throws(() => readHost({...input, inventory: Buffer.from('unreviewed'), environment, execute: () => assert.fail()}), /source/);
  assert.throws(() => readHost({...input, environment, execute: () => Buffer.alloc(P.outputBytes + 1)}), /response/);
  let caught;
  try { readHost({...input, environment, execute: () => { calls++; throw Error('private stderr credentials'); }}); } catch (error) { caught = error; }
  assert.equal(calls, 1); assert.equal(safeError(caught), 'transport'); assert(!caught.message.includes('private'));
  assert.equal(safeError({get message() { assert.fail('arbitrary getter'); }}), 'operation_failed');
});

test('projection keeps separate CPU/cgroup/RSS/inode semantics and strips private extras at every depth', () => {
  const value = inventory(); value.credentials = 'private-token'; value.health.secret = 'private-health';
  value.cpu.path = '/private/proc'; value.filesystemsBefore.root.path = '/private/root';
  value.containers[0].Config = {Env: ['private-env']}; value.containers[0].cgroup.path = '/private/cgroup';
  value.containers[0].cgroup.memory.events.extra = 'private-event'; value.containers[0].initProcessMemory.comm = 'private-process';
  value.hostPressure.cpu.some.extra = 'private-psi'; value.savedSampler.secret = 'private-sampler';
  const output = project(bytes(value), {now: () => AT});
  assert.equal(output.cpu.elapsedMs, 1007); assert.equal(output.cpu.busyPercentExcludingIowait, 75);
  assert.equal(output.filesystemsBefore.root.availableInodes, 390);
  assert.equal(output.filesystemsBefore.docker.deviceId, output.filesystemsBefore.root.deviceId);
  assert.equal(output.containers[0].cgroup.memory.currentBytes, 1e9);
  assert.equal(output.containers[0].initProcessMemory.rssBytes, 1e8);
  assert.equal(output.containers[0].initProcessMemory.scope, 'container_init_process_only');
  assert.equal(output.savedSampler.ageMs, 86400000); assert.equal(output.inventorySha256, sha(bytes(value)));
  for (const forbidden of ['private-token', 'private-health', '/private/', 'private-env', 'private-event',
    'private-process', 'private-psi', 'private-sampler']) assert(!JSON.stringify(output).includes(forbidden));
  assert.equal(output.totalAvailableBytes, undefined);
});

test('missing metrics stay explicit and do not become zeroes or claims of total container RSS', () => {
  const value = inventory(); value.cpu = {status: 'counter_regressed', elapsedMs: 1020};
  value.filesystemsBefore.docker = {status: 'unavailable'};
  value.containers[0].cgroup = {status: 'unverified_scope'};
  value.containers[0].initProcessMemory = {status: 'unavailable'};
  value.hostPressure.io = {status: 'unavailable'}; value.savedSampler = {status: 'missing'};
  const result = project(bytes(value), {now: () => AT});
  assert.deepEqual(result.cpu, value.cpu); assert.deepEqual(result.filesystemsBefore.docker, {status: 'unavailable'});
  assert.deepEqual(result.containers[0].cgroup, {status: 'unverified_scope'});
  assert.deepEqual(result.savedSampler, {status: 'missing'});
});

test('wrong runtime, unsafe or inconsistent numbers and lost preservation evidence are refused', async t => {
  const changes = {
    runtime: value => { value.health.releaseSha = 'e'.repeat(40); }, calculation: value => { value.health.calculationVersion = 'e'.repeat(64); },
    serving: value => { value.containers[0].runtimeSha = null; }, duplicate: value => { value.containers.push(value.containers[0]); },
    mutation: value => { value.mutations = 1; }, provider: value => { value.providerRequests = 1; },
    healthCount: value => { value.healthRequests = 1; }, lock: value => { value.runtimeLockHeld = false; },
    changed: value => { value.healthAndContainersUnchanged = false; }, stale: value => { value.measuredAtUtc = new Date(AT - 900000).toISOString(); },
    future: value => { value.measuredAtUtc = new Date(AT + 60001).toISOString(); },
    rssScope: value => { value.containers[0].initProcessMemory.scope = 'container_total'; },
    rssString: value => { value.containers[0].initProcessMemory.rssBytes = 'private'; },
    cpuDelta: value => { value.cpu.deltaTicks.user++; }, cpuPercent: value => { value.cpu.busyPercentExcludingIowait = 90; },
    cpuUnsafe: value => { value.cpu.afterTicks.user = 2 ** 54; },
    inode: value => { value.filesystemsBefore.root.availableInodes = 1001; },
    quota: value => { value.containers[0].cgroup.cpu.quotaUsec = 1; },
    event: value => { value.containers[0].cgroup.memory.events.oom = true; },
    psi: value => { value.hostPressure.cpu.some.avg10 = 101; },
    sampler: value => { value.savedSampler.ageMs = 0; },
  };
  for (const [name, change] of Object.entries(changes)) await t.test(name, () => {
    const value = inventory(); change(value); assert.throws(() => project(bytes(value), {now: () => AT}), /post98_resource_snapshot_/);
  });
  assert.throws(() => project(Buffer.from([0xff]), {now: () => AT}), /response/);
  assert.throws(() => project(Buffer.alloc(P.outputBytes + 1), {now: () => AT}), /response/);
});

test('one receipt binds the marker while explicitly denying history, alert and summed RSS claims', async t => {
  const f = fixture(t); f.push(); const reports = []; let calls = 0;
  const result = await run({root: f.root, environment: f.environment, now: () => AT,
    readHost: checked => { calls++; assert.equal(sha(checked.inventory), P.inventorySha256); return bytes(inventory()); },
    writeReport: data => { assert(data.length <= P.reportBytes); reports.push(JSON.parse(data)); }});
  assert.equal(calls, 1); assert.equal(result.status, 'observed'); assert.deepEqual(reports, [result]);
  assert.equal(result.invocation.approvedSourceSha, f.parent); assert.equal(result.scope.historicalCoverage, false);
  assert.equal(result.scope.cpuSamples, 2); assert.equal(result.scope.nominalCpuWindowMs, 1000);
  assert.equal(result.scope.processRssIsContainerTotal, false); assert.equal(result.scope.cgroupMemoryIsRss, false);
  assert.equal(result.scope.alertsVerified, false); assert.equal(result.scope.sharedFilesystemsMustNotBeSummed, true);
});

test('focused collector tests execute offline under the normal controller test discovery', t => {
  const result = spawnSync('/usr/bin/python3', ['-I', '-B', path.join(ROOT, 'tests/regcloud-resource-snapshot-post98-20261203.test.py')],
    {encoding: 'utf8', timeout: 15000, env: {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'}});
  assert.equal(result.status, 0, result.stderr); assert.match(result.stderr, /OK\s*$/); assert.equal(result.stdout, '');
  t.diagnostic(result.stderr.trim());
});

test('workflow is fixed-marker only and source checks precede any SSH secret mapping', () => {
  const source = fs.readFileSync(path.join(ROOT, P.workflow), 'utf8');
  assert(source.includes(P.marker)); assert(source.includes('fetch-depth: 2')); assert(source.includes('persist-credentials: false'));
  assert(source.includes("github.run_attempt == '1'")); assert(source.includes('timeout-minutes: 10'));
  assert(source.includes('environment: regcloud-staging')); assert(source.includes('contents: read'));
  assert(source.indexOf('--verify') < source.indexOf('SSH_PRIVATE_KEY:'));
  assert(source.includes('tests/catalog-next-resource-snapshot-post98.test.mjs'));
  for (const forbidden of ['workflow_dispatch:', 'schedule:', 'inputs:', 'REGCLOUD_S3', 'docker build', 'npm run build',
    'actions: write', 'EXPECTED_RUNTIME:', 'EXPECTED_CALCULATION:']) assert(!source.includes(forbidden), forbidden);
});

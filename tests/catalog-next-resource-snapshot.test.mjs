import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {RESOURCE_SNAPSHOT as P, verifyResourceSnapshotInvocation, readResourceSnapshotHost,
  projectResourceSnapshot, runResourceSnapshot, resourceSnapshotSafeError} from '../scripts/catalog-next/resource-snapshot-entry.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), AT = Date.parse('2026-12-03T03:00:00.000Z');
const sha = value => createHash('sha256').update(value).digest('hex');
const original = file => execFileSync('/usr/bin/git', ['--no-replace-objects', 'show', 'HEAD:' + file],
  {cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: {PATH: '/usr/bin:/bin'}});
const sources = () => ({inventory: original(P.inventory), knownHosts: original(P.knownHosts)});
function fixture(t, {existingMarker = false, modifySource} = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'resource-snapshot-test-'));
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
function inventory() {
  const id = 'a'.repeat(64), image = 'sha256:' + 'b'.repeat(64);
  return {kind: 'regcloud-resource-inventory-20261126-v1', status: 'observed', measuredAtUtc: new Date(AT).toISOString(),
    mutations: 0, providerRequests: 0, runtimeLockHeld: true, healthAndContainersUnchanged: true,
    health: {ok: true, status: 200, releaseSha: P.runtime, calculationVersion: P.calculationVersion}, servingContainerId: id,
    memoryBefore: memory(), memoryAfter: memory(), diskBefore: {totalBytes: 100e9, freeBytes: 40e9, availableBytes: 39e9},
    diskAfter: {totalBytes: 100e9, freeBytes: 40e9, availableBytes: 39e9},
    storageBytes: {'/opt/avtocena/releases': 10e9, '/var/lib/docker': 20e9, '/var/lib/containerd': 1e9, '/var/log': 1e8, '/tmp': 1e8},
    containers: [{id, runtimeSha: P.runtime, imageId: image, running: true, oomKilled: false, restartCount: 0,
      writableBytes: 1024, rootfsBytes: 1e9, memory: {status: 'ok', currentBytes: 1e9, swapBytes: 0,
        statBytes: {anon: 4e8, file: 5e8, shmem: 0, file_mapped: 1e8, inactive_file: 2e8, active_file: 2e8,
          kernel: null, slab: 1e8, slab_reclaimable: 5e7}}}],
    releaseBytes: [{runtimeSha: P.runtime, allocatedBytes: 10e9}],
    topProcesses: [{pid: 123, rssBytes: 1e9, swapBytes: 0, pssBytes: 9e8, privateDirtyBytes: 1e8, containerIds: [id]}],
    images: [{id: image, runtimeSha: P.runtime, sizeBytes: 1e9, referencedBy: [id]}]};
}
const bytes = value => Buffer.from(JSON.stringify(value));

test('real Git accepts only an exact approved-parent single-marker addition or update with frozen source bytes', t => {
  for (const existingMarker of [false, true]) {
    const f = fixture(t, {existingMarker}); f.push();
    const result = verifyResourceSnapshotInvocation({root: f.root, environment: f.environment});
    assert.equal(result.invocation.approvedSourceSha, f.parent); assert.equal(result.invocation.sourceSha, f.environment.GITHUB_SHA);
    assert.equal(result.invocation.runId, '123'); assert.equal(result.invocation.attempt, '1');
    assert.equal(sha(result.inventory), P.inventorySha256); assert.equal(sha(result.knownHosts), P.knownHostsSha256);
  }
});

test('bundled source changes, unknown marker fields, wrong parents, forced pushes and stale replay fail before host access', async t => {
  const changes = {
    bundled: f => ({extra: true}),
    parent: f => ({value: {...f.marker, approvedSourceSha: 'c'.repeat(40)}}),
    field: f => ({value: {...f.marker, expectedRuntime: 'c'.repeat(40)}}),
    operation: f => ({value: {...f.marker, operation: 'cleanup-anything'}}),
    forced: () => ({event: {forced: true}}),
    transition: () => ({event: {before: 'd'.repeat(40)}}),
  };
  for (const [name, change] of Object.entries(changes)) await t.test(name, async t => {
    const f = fixture(t); f.push(change(f));
    const report = await runResourceSnapshot({root: f.root, environment: f.environment, now: () => AT,
      readHost: () => assert.fail('invalid marker cannot contact host'), writeReport: () => {}});
    assert.equal(report.status, 'failed'); assert.equal(report.errorCode, 'invocation');
  });
  const f = fixture(t); f.push(); f.write('controller.txt', 'later commit\n'); f.environment.GITHUB_SHA = f.commit();
  assert.throws(() => verifyResourceSnapshotInvocation({root: f.root, environment: f.environment}), /invocation/);
});

test('native workflow identity, first attempt and clean checkout are mandatory', async t => {
  const f = fixture(t); f.push();
  for (const [key, value] of [['GITHUB_ACTIONS', 'false'], ['GITHUB_REPOSITORY', 'other/repo'], ['GITHUB_REPOSITORY_ID', '1'],
    ['GITHUB_REF', 'refs/heads/other'], ['GITHUB_WORKFLOW_REF', 'other'], ['GITHUB_JOB', 'release'],
    ['GITHUB_EVENT_NAME', 'workflow_dispatch'], ['GITHUB_RUN_ATTEMPT', '2'], ['GITHUB_SHA', 'e'.repeat(40)]]) {
    const result = await runResourceSnapshot({root: f.root, environment: {...f.environment, [key]: value}, now: () => AT,
      readHost: () => assert.fail('invalid context cannot access credentials or host'), writeReport: () => {}});
    assert.equal(result.status, 'failed', key);
  }
  f.write('controller.txt', 'uncommitted\n');
  assert.throws(() => verifyResourceSnapshotInvocation({root: f.root, environment: f.environment}), /source/);
});

test('a reviewed parent cannot silently replace inventory, host keys or shared marker verifier', async t => {
  for (const file of [P.inventory, P.knownHosts, P.markerVerifier]) await t.test(file, async t => {
    const f = fixture(t, {modifySource: ({write}) => write(file, Buffer.concat([original(file), Buffer.from('\n')]))}); f.push();
    const result = await runResourceSnapshot({root: f.root, environment: f.environment, now: () => AT,
      readHost: () => assert.fail('changed frozen source cannot contact host'), writeReport: () => {}});
    assert.equal(result.errorCode, 'source');
  });
});

test('a symlink cannot supply a pinned executable or host key file', t => {
  const f = fixture(t, {modifySource: ({root}) => {
    fs.renameSync(path.join(root, P.inventory), path.join(root, 'inventory-copy.py'));
    fs.symlinkSync('../../inventory-copy.py', path.join(root, P.inventory));
  }}); f.push();
  assert.throws(() => verifyResourceSnapshotInvocation({root: f.root, environment: f.environment}), /source/);
});

test('SSH uses exactly the frozen stdin program, pinned temporary host keys and bounded private pipes', () => {
  const input = sources(), expected = bytes(inventory()), secret = 'synthetic-private-ssh-key'; let calls = 0, keyPath, hostsPath;
  const actual = readResourceSnapshotHost({...input, environment: {SSH_PRIVATE_KEY: secret, UNRELATED_SECRET: 'private-other'},
    execute: (command, args, options) => {
      calls++; assert.equal(command, '/usr/bin/ssh');
      assert(args.includes('StrictHostKeyChecking=yes')); assert(args.includes('IdentitiesOnly=yes'));
      assert(args.includes('ForwardAgent=no')); assert(args.includes('ClearAllForwardings=yes'));
      assert(args.includes('GlobalKnownHostsFile=/dev/null')); assert(args.includes('UpdateHostKeys=no'));
      assert.deepEqual(args.slice(-2), ['root@151.248.113.177', '/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -']);
      keyPath = args[args.indexOf('-i') + 1]; hostsPath = args.find(x => x.startsWith('UserKnownHostsFile=')).slice(19);
      assert.equal(fs.readFileSync(keyPath, 'utf8'), secret + '\n'); assert.equal(fs.statSync(keyPath).mode & 0o777, 0o600);
      assert(fs.readFileSync(hostsPath).equals(input.knownHosts)); assert(options.input.equals(input.inventory));
      assert.deepEqual(options.env, {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'}); assert.equal(options.timeout, 300000);
      assert.equal(options.maxBuffer, P.outputBytes); assert.equal(options.killSignal, 'SIGKILL');
      assert.deepEqual(options.stdio, ['pipe', 'pipe', 'pipe']); assert(!JSON.stringify(args).includes(secret)); return expected;
    }});
  assert(actual.equals(expected)); assert.equal(calls, 1); assert.equal(fs.existsSync(keyPath), false); assert.equal(fs.existsSync(hostsPath), false);
});

test('source tampering, oversized output and transport failures cannot leak stderr or authorize another command', () => {
  const input = sources(), environment = {SSH_PRIVATE_KEY: 'synthetic-key'};
  assert.throws(() => readResourceSnapshotHost({...input, inventory: Buffer.from('unreviewed'), environment,
    execute: () => assert.fail()}), /source/);
  assert.throws(() => readResourceSnapshotHost({...input, environment, execute: () => Buffer.alloc(P.outputBytes + 1)}), /response/);
  let error; try { readResourceSnapshotHost({...input, environment, execute: () => { throw Error('private transport payload'); }}); }
  catch (value) { error = value; }
  assert.equal(resourceSnapshotSafeError(error), 'transport'); assert(!error.message.includes('private'));
});

test('projection retains numerical evidence and exact runtime while stripping arbitrary private fields at every depth', () => {
  const value = inventory(); value.credentials = 'private-token'; value.health.private = 'private-health';
  value.containers[0].Config = {Env: ['private-env']}; value.containers[0].name = 'private-container';
  value.containers[0].memory.private = 'private-memory'; value.topProcesses[0].comm = 'private-process';
  value.images[0].tags = ['private-tag']; value.releaseBytes[0].path = '/private/path';
  const projected = projectResourceSnapshot(bytes(value), {now: () => AT + 30000});
  assert.equal(projected.runtimeSha, P.runtime); assert.equal(projected.memoryBefore.MemAvailable, 8e9);
  assert.equal(projected.diskAfter.availableBytes, 39e9); assert.equal(projected.containers[0].memory.statBytes.kernel, null);
  assert.equal(projected.inventorySha256, sha(bytes(value))); assert.equal(projected.inventorySourceSha256, P.inventorySha256);
  for (const secret of ['private-token', 'private-health', 'private-env', 'private-container', 'private-memory',
    'private-process', 'private-tag', '/private/path']) assert(!JSON.stringify(projected).includes(secret), secret);
});

test('wrong runtime, pricing identity, missing preservation evidence, old samples and malformed numbers are refused', async t => {
  const cases = {
    runtime: x => { x.health.releaseSha = 'c'.repeat(40); },
    calculation: x => { x.health.calculationVersion = 'c'.repeat(64); },
    serving: x => { x.containers[0].runtimeSha = 'c'.repeat(40); },
    mutations: x => { x.mutations = 1; },
    sourceRequests: x => { x.providerRequests = 1; },
    lock: x => { x.runtimeLockHeld = false; },
    changed: x => { x.healthAndContainersUnchanged = false; },
    stale: x => { x.measuredAtUtc = new Date(AT - 15 * 60000).toISOString(); },
    future: x => { x.measuredAtUtc = new Date(AT + 60001).toISOString(); },
    unknownMemory: x => { delete x.memoryBefore.MemAvailable; },
    badNumber: x => { x.diskAfter.availableBytes = 'private-value'; },
    shape: x => { x.topProcesses = null; },
    overflow: x => { x.images = Array.from({length: 129}, () => x.images[0]); },
  };
  for (const [name, change] of Object.entries(cases)) await t.test(name, () => {
    const value = inventory(); change(value);
    assert.throws(() => projectResourceSnapshot(bytes(value), {now: () => AT}), /resource_snapshot_/);
  });
  assert.throws(() => projectResourceSnapshot(Buffer.from([0xff]), {now: () => AT}), /response/);
  assert.throws(() => projectResourceSnapshot(Buffer.alloc(P.outputBytes + 1), {now: () => AT}), /response/);
});

test('completed report binds the invocation, exposes its limited scope and writes one bounded receipt', async t => {
  const f = fixture(t); f.push(); const reports = []; let calls = 0;
  const result = await runResourceSnapshot({root: f.root, environment: f.environment, now: () => AT,
    readHost: checked => { calls++; assert.equal(sha(checked.inventory), P.inventorySha256); return bytes(inventory()); },
    writeReport: data => { assert(data.length <= P.reportBytes); reports.push(JSON.parse(data)); }});
  assert.equal(calls, 1); assert.equal(result.status, 'observed'); assert.equal(result.mutations, 0); assert.equal(result.providerRequests, 0);
  assert.equal(result.invocation.approvedSourceSha, f.parent); assert.equal(result.scope.historicalCoverage, false);
  assert.equal(result.scope.cpuSampleIncluded, false); assert.equal(result.scope.inodes, false); assert.deepEqual(reports, [result]);
});

test('unexpected host runtime yields only a failed read-only receipt, never an acceptance or another host call', async t => {
  const f = fixture(t); f.push(); const raw = inventory(); raw.health.releaseSha = 'c'.repeat(40); let calls = 0;
  const result = await runResourceSnapshot({root: f.root, environment: f.environment, now: () => AT,
    readHost: () => { calls++; return bytes(raw); }, writeReport: () => {}});
  assert.equal(calls, 1); assert.equal(result.status, 'failed'); assert.equal(result.errorCode, 'runtime');
  assert.equal(result.observation, null); assert.equal(result.mutations, 0);
  assert.equal(resourceSnapshotSafeError({get message() { assert.fail('never evaluate arbitrary error getters'); }}), 'operation_failed');
});

test('workflow exposes only the fixed marker and separates offline source checks from SSH credentials', () => {
  const source = fs.readFileSync(path.join(ROOT, P.workflow), 'utf8');
  assert(source.includes(P.marker)); assert(source.includes('fetch-depth: 2')); assert(source.includes('persist-credentials: false'));
  assert(source.includes("github.run_attempt == '1'")); assert(source.includes('timeout-minutes: 10'));
  assert(source.indexOf('--verify') < source.indexOf('SSH_PRIVATE_KEY:'));
  assert(source.includes('tests/regcloud-resource-inventory-20261126.test.py'));
  for (const forbidden of ['workflow_dispatch:', 'schedule:', 'REGCLOUD_S3', 'docker build', 'public-post-release-verification',
    'regcloud-stopped-layers', 'npm run build', 'actions: write']) assert(!source.includes(forbidden), forbidden);
});

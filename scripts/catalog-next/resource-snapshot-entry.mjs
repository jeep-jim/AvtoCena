import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {types} from 'node:util';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const RESOURCE_SNAPSHOT = Object.freeze({
  repository: 'jeep-jim/AvtoCena', repositoryId: '1289722938',
  workflow: '.github/workflows/catalog-next-resource-snapshot.yml',
  marker: '.github/market-runs/catalog-next-resource-snapshot.json',
  operation: 'observe-post-release95-resources-v1', report: 'catalog-next-resource-snapshot.json',
  runtime: '9171d1b33d5ba543c2ee81b9bd83761a0ef9649a',
  calculationVersion: '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90',
  inventory: 'scripts/regcloud-resource-inventory-20261126.py',
  inventorySha256: 'b2c091ace26e5109e0d8271d506b33b1d9a4b13872089b2db6a716e3a4128b1d',
  knownHosts: 'docs/operations/regcloud-staging-known-hosts',
  knownHostsSha256: 'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c',
  markerVerifier: 'scripts/lib/readonly-marker-invocation.mjs',
  markerVerifierSha256: '734306ad77a3f17e7dd626e6d4677c74154d4d8292e71cb4957ad832532d2307',
  outputBytes: 2 * 1024 * 1024, reportBytes: 256 * 1024, hostTimeoutMs: 300000,
});
const P = RESOURCE_SNAPSHOT, SHA = /^[a-f0-9]{40}$/, HASH = /^[a-f0-9]{64}$/;
const need = (value, code) => { if (!value) throw Error('resource_snapshot_' + code); };
const hash = value => createHash('sha256').update(value).digest('hex');
const integer = value => Number.isSafeInteger(value) && value >= 0;
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const instant = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(value)
  && Number.isFinite(Date.parse(value));
const CODES = new Set(['arguments', 'invocation', 'source', 'credentials', 'transport', 'response', 'report',
  'runtime', 'freshness', 'read_only', 'metrics', 'report_write']);
export function resourceSnapshotSafeError(error) {
  if (!error || typeof error !== 'object' || types.isProxy(error)) return 'operation_failed';
  const message = Object.getOwnPropertyDescriptor(error, 'message')?.value;
  if (typeof message !== 'string') return 'operation_failed';
  const code = message.startsWith('resource_snapshot_') ? message.slice('resource_snapshot_'.length) : '';
  return CODES.has(code) ? code : 'operation_failed';
}
const gitAt = root => args => {
  try { return execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects', '-c', 'core.fsmonitor=false', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000, maxBuffer: 256 * 1024,
      env: {PATH: '/usr/bin:/bin'}}); }
  catch { throw Error('resource_snapshot_source'); }
};
function pinnedFile(root, git, file, expected) {
  const entry = git(['ls-tree', '-z', 'HEAD', '--', file]);
  need(entry.startsWith('100644 blob ') && entry.endsWith('\t' + file + '\0') && entry.split('\0').length === 2, 'source');
  const fd = fs.openSync(path.join(root, file), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const before = fs.fstatSync(fd); need(before.isFile() && before.size > 0 && before.size <= 64 * 1024, 'source');
    const bytes = Buffer.alloc(before.size + 1), length = fs.readSync(fd, bytes, 0, bytes.length, 0), after = fs.fstatSync(fd);
    need(length === before.size && before.dev === after.dev && before.ino === after.ino && before.size === after.size
      && before.mtimeMs === after.mtimeMs, 'source');
    const content = bytes.subarray(0, length);
    need(hash(content) === expected && Buffer.from(git(['show', 'HEAD:' + file])).equals(content), 'source');
    return content;
  } finally { fs.closeSync(fd); }
}

/** A marker can authorize only this fixed read-only snapshot. It cannot choose
 * a host, executable, expected runtime, cleanup target or alternate source. */
export function verifyResourceSnapshotInvocation({root = ROOT, environment = process.env} = {}) {
  need(environment.GITHUB_ACTIONS === 'true' && environment.GITHUB_REPOSITORY === P.repository
    && environment.GITHUB_REPOSITORY_ID === P.repositoryId && environment.GITHUB_REF === 'refs/heads/main'
    && environment.GITHUB_WORKFLOW_REF === P.repository + '/' + P.workflow + '@refs/heads/main'
    && environment.GITHUB_JOB === 'observe' && environment.GITHUB_EVENT_NAME === 'push'
    && environment.GITHUB_RUN_ATTEMPT === '1' && /^[1-9]\d{0,19}$/.test(environment.GITHUB_RUN_ID ?? '')
    && SHA.test(environment.GITHUB_SHA ?? ''), 'invocation');
  const git = gitAt(root);
  need(git(['rev-parse', '--verify', 'HEAD']).trim() === environment.GITHUB_SHA
    && git(['status', '--porcelain', '--untracked-files=no']).trim() === '', 'source');
  pinnedFile(root, git, P.markerVerifier, P.markerVerifierSha256);
  let invocation;
  try { invocation = verifyReadonlyInvocation({root, env: environment, markerPath: P.marker, operation: P.operation}); }
  catch { throw Error('resource_snapshot_invocation'); }
  need(invocation.event === 'push' && invocation.sourceSha === environment.GITHUB_SHA
    && invocation.markerPath === P.marker && SHA.test(invocation.approvedSourceSha ?? ''), 'invocation');
  const inventory = pinnedFile(root, git, P.inventory, P.inventorySha256);
  const knownHosts = pinnedFile(root, git, P.knownHosts, P.knownHostsSha256);
  return {invocation: {...invocation, runId: environment.GITHUB_RUN_ID, attempt: '1'}, inventory, knownHosts};
}

/** The unchanged inventory runs from stdin and only its bounded stdout returns.
 * The child receives no inherited credentials/environment, forwarding or host-key fallback. */
export function readResourceSnapshotHost({inventory, knownHosts, environment = process.env,
  execute = execFileSync} = {}) {
  need(Buffer.isBuffer(inventory) && hash(inventory) === P.inventorySha256
    && Buffer.isBuffer(knownHosts) && hash(knownHosts) === P.knownHostsSha256, 'source');
  const secret = environment.SSH_PRIVATE_KEY;
  need(typeof secret === 'string' && secret.length > 0 && secret.length <= 16384 && !secret.includes('\0'), 'credentials');
  const directory = fs.mkdtempSync(path.join(environment.RUNNER_TEMP || os.tmpdir(), 'resource-snapshot-'));
  try {
    const key = path.join(directory, 'key'), hosts = path.join(directory, 'known-hosts');
    fs.writeFileSync(key, secret + '\n', {flag: 'wx', mode: 0o600});
    fs.writeFileSync(hosts, knownHosts, {flag: 'wx', mode: 0o600});
    const args = ['-F', '/dev/null', '-T', '-i', key, '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes',
      '-o', 'ForwardAgent=no', '-o', 'ClearAllForwardings=yes', '-o', 'StrictHostKeyChecking=yes',
      '-o', 'GlobalKnownHostsFile=/dev/null', '-o', 'UserKnownHostsFile=' + hosts, '-o', 'UpdateHostKeys=no',
      '-o', 'ConnectTimeout=15', '-o', 'ServerAliveInterval=20', '-o', 'ServerAliveCountMax=3',
      'root@151.248.113.177', '/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -'];
    let bytes;
    try { bytes = execute('/usr/bin/ssh', args, {input: inventory, stdio: ['pipe', 'pipe', 'pipe'],
      timeout: P.hostTimeoutMs, killSignal: 'SIGKILL', maxBuffer: P.outputBytes,
      env: {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'}}); }
    catch { throw Error('resource_snapshot_transport'); }
    need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= P.outputBytes, 'response');
    return bytes;
  } finally { fs.rmSync(directory, {recursive: true, force: true}); }
}
function metrics(value, keys, nullable = false) {
  need(record(value), 'metrics');
  return Object.fromEntries(keys.map(key => {
    const number = value[key]; need(integer(number) || nullable && number === null, 'metrics'); return [key, number];
  }));
}
const list = (value, maximum) => { need(Array.isArray(value) && value.length <= maximum, 'metrics'); return value; };
const identity = value => { need(typeof value === 'string' && HASH.test(value), 'metrics'); return value; };
const runtime = value => { need(value === null || typeof value === 'string' && SHA.test(value), 'metrics'); return value; };
const image = value => { need(typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value), 'metrics'); return value; };
function container(value) {
  need(record(value) && typeof value.running === 'boolean' && typeof value.oomKilled === 'boolean', 'metrics');
  let memory = null;
  if (value.memory !== null) {
    need(record(value.memory) && ['ok', 'not_cgroup_v2', 'unavailable'].includes(value.memory.status), 'metrics');
    memory = {status: value.memory.status};
    if (memory.status === 'ok') Object.assign(memory, metrics(value.memory, ['currentBytes', 'swapBytes']),
      {statBytes: metrics(value.memory.statBytes, ['anon', 'file', 'shmem', 'file_mapped', 'inactive_file', 'active_file', 'kernel', 'slab', 'slab_reclaimable'], true)});
  }
  return {id: identity(value.id), runtimeSha: runtime(value.runtimeSha), imageId: image(value.imageId),
    running: value.running, oomKilled: value.oomKilled,
    ...metrics(value, ['restartCount', 'writableBytes', 'rootfsBytes']), memory};
}

/** Re-project only numbers and validated public identities. Unknown fields,
 * names, command lines, environment values and private paths never survive. */
export function projectResourceSnapshot(bytes, {now = Date.now} = {}) {
  need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= P.outputBytes, 'response');
  let value;
  try { value = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes)); }
  catch { throw Error('resource_snapshot_response'); }
  need(record(value) && value.kind === 'regcloud-resource-inventory-20261126-v1' && value.status === 'observed', 'report');
  need(value.mutations === 0 && value.providerRequests === 0 && value.runtimeLockHeld === true
    && value.healthAndContainersUnchanged === true, 'read_only');
  need(instant(value.measuredAtUtc) && now() - Date.parse(value.measuredAtUtc) >= -60000
    && now() - Date.parse(value.measuredAtUtc) < 15 * 60000, 'freshness');
  need(value.health?.ok === true && value.health.status === 200 && value.health.releaseSha === P.runtime
    && value.health.calculationVersion === P.calculationVersion, 'runtime');
  const containers = list(value.containers, 128).map(container), servingContainerId = identity(value.servingContainerId);
  const serving = containers.filter(row => row.id === servingContainerId);
  need(serving.length === 1 && serving[0].running && serving[0].runtimeSha === P.runtime, 'runtime');
  const memoryKeys = ['MemTotal', 'MemAvailable', 'MemFree', 'Buffers', 'Cached', 'SReclaimable',
    'Slab', 'SUnreclaim', 'Shmem', 'Dirty', 'SwapTotal', 'SwapFree'];
  const memoryBefore = metrics(value.memoryBefore, memoryKeys), memoryAfter = metrics(value.memoryAfter, memoryKeys);
  for (const row of [memoryBefore, memoryAfter]) need(row.MemTotal > 0 && row.MemAvailable <= row.MemTotal
    && row.SwapFree <= row.SwapTotal, 'metrics');
  const diskBefore = metrics(value.diskBefore, ['totalBytes', 'availableBytes', 'freeBytes']);
  const diskAfter = metrics(value.diskAfter, ['totalBytes', 'availableBytes', 'freeBytes']);
  for (const row of [diskBefore, diskAfter]) need(row.totalBytes > 0 && row.availableBytes <= row.freeBytes
    && row.freeBytes <= row.totalBytes, 'metrics');
  const roots = {releases: '/opt/avtocena/releases', docker: '/var/lib/docker', containerd: '/var/lib/containerd', logs: '/var/log', temporary: '/tmp'};
  need(record(value.storageBytes), 'metrics');
  const storageBytes = Object.fromEntries(Object.entries(roots).map(([key, source]) => {
    need(integer(value.storageBytes[source]), 'metrics'); return [key, value.storageBytes[source]];
  }));
  const releaseBytes = list(value.releaseBytes, 4096).map(row => {
    need(record(row) && SHA.test(row.runtimeSha ?? ''), 'metrics');
    return {runtimeSha: row.runtimeSha, ...metrics(row, ['allocatedBytes'])};
  });
  const topProcesses = list(value.topProcesses, 24).map(row => ({...metrics(row, ['pid', 'rssBytes', 'swapBytes']),
    ...metrics(row, ['pssBytes', 'privateDirtyBytes'], true), containerIds: list(row.containerIds, 128).map(identity)}));
  const images = list(value.images, 128).map(row => ({id: image(row.id), runtimeSha: runtime(row.runtimeSha),
    ...metrics(row, ['sizeBytes']), referencedBy: list(row.referencedBy, 128).map(identity)}));
  return {measuredAtUtc: value.measuredAtUtc, runtimeSha: P.runtime, calculationVersion: P.calculationVersion,
    runtimeLockHeld: true, healthAndContainersUnchanged: true, servingContainerId,
    memoryBefore, memoryAfter, diskBefore, diskAfter, storageBytes, releaseBytes, containers, topProcesses, images,
    inventorySha256: hash(bytes), inventorySourceSha256: P.inventorySha256};
}

export async function runResourceSnapshot({root = ROOT, environment = process.env, now = Date.now,
  verify = verifyResourceSnapshotInvocation, readHost = readResourceSnapshotHost,
  writeReport = bytes => fs.writeFileSync(path.join(root, P.report), bytes, {flag: 'wx', mode: 0o600})} = {}) {
  const report = {version: 1, kind: 'avtocena-resource-snapshot-v1', status: 'failed', readOnly: true,
    mutations: 0, providerRequests: 0, expectedRuntimeSha: P.runtime,
    scope: {instantaneous: true, historicalCoverage: false, allFilesystems: false, inodes: false,
      cpuSampleIncluded: false, alertsVerified: false}, observation: null};
  try {
    const checked = await verify({root, environment});
    report.invocation = checked.invocation;
    const bytes = await readHost({...checked, environment});
    report.observation = projectResourceSnapshot(bytes, {now}); report.status = 'observed';
  } catch (error) { report.errorCode = resourceSnapshotSafeError(error); }
  report.finishedAt = new Date(now()).toISOString();
  const bytes = Buffer.from(JSON.stringify(report) + '\n'); need(bytes.length <= P.reportBytes, 'report');
  try { await writeReport(bytes); } catch { throw Error('resource_snapshot_report_write'); }
  return report;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length === 3 && ['--verify', '--snapshot'].includes(process.argv[2]), 'arguments');
    if (process.argv[2] === '--verify') {
      const checked = verifyResourceSnapshotInvocation();
      process.stdout.write(JSON.stringify({verified: true, invocation: checked.invocation,
        expectedRuntimeSha: P.runtime, inventorySourceSha256: P.inventorySha256, readOnly: true}) + '\n');
    } else {
      const report = await runResourceSnapshot(); process.stdout.write(JSON.stringify(report) + '\n');
      if (report.status !== 'observed') process.exitCode = 1;
    }
  } catch (error) { process.stderr.write(resourceSnapshotSafeError(error) + '\n'); process.exitCode = 1; }
}

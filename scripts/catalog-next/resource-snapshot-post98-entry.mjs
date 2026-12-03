import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {types} from 'node:util';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const POST98_RESOURCE_SNAPSHOT = Object.freeze({
  repository: 'jeep-jim/AvtoCena', repositoryId: '1289722938',
  workflow: '.github/workflows/catalog-next-resource-snapshot-post98.yml',
  marker: '.github/market-runs/catalog-next-resource-snapshot-post98.json',
  operation: 'observe-post-release98-resources-v1', report: 'catalog-next-resource-snapshot-post98.json',
  runtime: 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64',
  calculationVersion: '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90',
  inventory: 'scripts/regcloud-resource-snapshot-post98-20261203.py',
  inventorySha256: 'fec5c309b2157c7fa1535b8aaa2456edf4500c79ff6adcac503da116aded0a08',
  knownHosts: 'docs/operations/regcloud-staging-known-hosts',
  knownHostsSha256: 'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c',
  markerVerifier: 'scripts/lib/readonly-marker-invocation.mjs',
  markerVerifierSha256: '734306ad77a3f17e7dd626e6d4677c74154d4d8292e71cb4957ad832532d2307',
  outputBytes: 2 * 1024 * 1024, reportBytes: 256 * 1024, hostTimeoutMs: 120000,
});
const P = POST98_RESOURCE_SNAPSHOT, SHA = /^[a-f0-9]{40}$/, HASH = /^[a-f0-9]{64}$/;
const need = (value, code) => { if (!value) throw Error('post98_resource_snapshot_' + code); };
const bound = () => need(SHA.test(P.runtime) && HASH.test(P.calculationVersion), 'binding');
const hash = value => createHash('sha256').update(value).digest('hex');
const integer = value => Number.isSafeInteger(value) && value >= 0;
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const instant = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(value)
  && Number.isFinite(Date.parse(value));
const CODES = new Set(['binding', 'arguments', 'invocation', 'source', 'credentials', 'transport', 'response', 'report',
  'runtime', 'freshness', 'read_only', 'metrics', 'report_write']);
export function post98ResourceSnapshotSafeError(error) {
  if (!error || typeof error !== 'object' || types.isProxy(error)) return 'operation_failed';
  const message = Object.getOwnPropertyDescriptor(error, 'message')?.value;
  if (typeof message !== 'string') return 'operation_failed';
  const code = message.startsWith('post98_resource_snapshot_') ? message.slice('post98_resource_snapshot_'.length) : '';
  return CODES.has(code) ? code : 'operation_failed';
}
const gitAt = root => args => {
  try { return execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects', '-c', 'core.fsmonitor=false', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000, maxBuffer: 256 * 1024,
      env: {PATH: '/usr/bin:/bin'}}); }
  catch { throw Error('post98_resource_snapshot_source'); }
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
export function verifyPost98ResourceSnapshotInvocation({root = ROOT, environment = process.env} = {}) {
  bound();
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
  catch { throw Error('post98_resource_snapshot_invocation'); }
  need(invocation.event === 'push' && invocation.sourceSha === environment.GITHUB_SHA
    && invocation.markerPath === P.marker && SHA.test(invocation.approvedSourceSha ?? ''), 'invocation');
  const inventory = pinnedFile(root, git, P.inventory, P.inventorySha256);
  const knownHosts = pinnedFile(root, git, P.knownHosts, P.knownHostsSha256);
  return {invocation: {...invocation, runId: environment.GITHUB_RUN_ID, attempt: '1'}, inventory, knownHosts};
}

/** The fixed numerical collector runs from stdin and only its bounded stdout returns.
 * The child receives no inherited credentials/environment, forwarding or host-key fallback. */
export function readPost98ResourceSnapshotHost({inventory, knownHosts, environment = process.env,
  execute = execFileSync} = {}) {
  bound();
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
    catch { throw Error('post98_resource_snapshot_transport'); }
    need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= P.outputBytes, 'response');
    return bytes;
  } finally { fs.rmSync(directory, {recursive: true, force: true}); }
}
const MEMORY = ['MemTotal', 'MemAvailable', 'MemFree', 'Buffers', 'Cached', 'SReclaimable',
  'Slab', 'SUnreclaim', 'Shmem', 'Dirty', 'SwapTotal', 'SwapFree'];
const CPU = ['user', 'nice', 'system', 'idle', 'iowait', 'irq', 'softirq', 'steal'];
const ROOT_LABELS = ['root', 'releases', 'docker', 'containerd', 'logs', 'temporary'];
const MEMORY_STAT = ['anon', 'file', 'shmem', 'file_mapped', 'inactive_file', 'active_file', 'kernel', 'slab', 'slab_reclaimable'];
const MEMORY_EVENTS = ['low', 'high', 'max', 'oom', 'oom_kill', 'oom_group_kill'];
const CPU_STAT = ['usage_usec', 'user_usec', 'system_usec', 'nr_periods', 'nr_throttled', 'throttled_usec'];
const percent = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
function metrics(value, keys, nullable = false) {
  need(record(value), 'metrics');
  return Object.fromEntries(keys.map(key => {
    const number = value[key]; need(integer(number) || nullable && number === null, 'metrics'); return [key, number];
  }));
}
const identity = value => { need(typeof value === 'string' && HASH.test(value), 'metrics'); return value; };
const runtime = value => { need(value === null || typeof value === 'string' && SHA.test(value), 'metrics'); return value; };
const image = value => { need(typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value), 'metrics'); return value; };
function status(value, allowed) {
  need(record(value) && allowed.includes(value.status), 'metrics'); return value.status;
}
function memory(value) {
  const row = metrics(value, MEMORY);
  need(row.MemTotal > 0 && row.MemAvailable <= row.MemTotal && row.SwapFree <= row.SwapTotal, 'metrics');
  return row;
}
function filesystems(value) {
  need(record(value), 'metrics');
  return Object.fromEntries(ROOT_LABELS.map(label => {
    const row = value[label], state = status(row, ['ok', 'unavailable']);
    if (state === 'unavailable') return [label, {status: state}];
    const numbers = metrics(row, ['deviceId', 'totalBytes', 'availableBytes', 'freeBytes', 'totalInodes', 'freeInodes', 'availableInodes']);
    need(row.inodesSupported === (numbers.totalInodes > 0)
      && numbers.availableBytes <= numbers.freeBytes && numbers.freeBytes <= numbers.totalBytes
      && numbers.availableInodes <= numbers.freeInodes && numbers.freeInodes <= numbers.totalInodes, 'metrics');
    return [label, {status: state, inodesSupported: row.inodesSupported, ...numbers}];
  }));
}
function cpu(value) {
  const state = status(value, ['ok', 'counter_regressed', 'insufficient_delta']);
  need(integer(value.elapsedMs) && value.elapsedMs > 0, 'metrics');
  if (state !== 'ok') return {status: state, elapsedMs: value.elapsedMs};
  const before = metrics(value.beforeTicks, CPU), after = metrics(value.afterTicks, CPU), delta = metrics(value.deltaTicks, CPU);
  need(CPU.every(key => after[key] >= before[key] && after[key] - before[key] === delta[key]), 'metrics');
  const total = CPU.reduce((sum, key) => sum + delta[key], 0);
  need(integer(total) && total > 0 && percent(value.busyPercentExcludingIowait) && percent(value.iowaitPercent)
    && Math.abs(value.busyPercentExcludingIowait - 100 * (total - delta.idle - delta.iowait) / total) < 1e-9
    && Math.abs(value.iowaitPercent - 100 * delta.iowait / total) < 1e-9, 'metrics');
  return {status: state, elapsedMs: value.elapsedMs, beforeTicks: before, afterTicks: after, deltaTicks: delta,
    busyPercentExcludingIowait: value.busyPercentExcludingIowait, iowaitPercent: value.iowaitPercent};
}
function pressure(value) {
  const state = status(value, ['ok', 'unavailable']);
  if (state !== 'ok') return {status: state};
  const row = input => {
    need(record(input) && ['avg10', 'avg60', 'avg300'].every(key => percent(input[key])) && integer(input.totalUsec), 'metrics');
    return {avg10: input.avg10, avg60: input.avg60, avg300: input.avg300, totalUsec: input.totalUsec};
  };
  return {status: state, some: row(value.some), full: value.full === null ? null : row(value.full)};
}
function pressures(value) {
  need(record(value), 'metrics');
  return Object.fromEntries(['cpu', 'memory', 'io'].map(key => [key, pressure(value[key])]));
}
function limit(value) {
  need(record(value) && typeof value.unlimited === 'boolean'
    && (value.unlimited ? value.value === null : integer(value.value)), 'metrics');
  return {unlimited: value.unlimited, value: value.value};
}
function cgroup(value, running) {
  const state = status(value, ['ok', 'unavailable', 'not_running', 'not_cgroup_v2', 'unverified_scope']);
  need(state !== 'not_running' || !running, 'metrics');
  if (state !== 'ok') return {status: state};
  need(running, 'metrics');
  const memState = status(value.memory, ['ok', 'unavailable']), cpuState = status(value.cpu, ['ok', 'unavailable']);
  const pidState = status(value.pids, ['ok', 'unavailable']);
  const mem = memState === 'ok' ? {status: memState, ...metrics(value.memory, ['currentBytes', 'swapBytes']),
    maxBytes: limit(value.memory.maxBytes), statBytes: metrics(value.memory.statBytes, MEMORY_STAT, true),
    events: metrics(value.memory.events, MEMORY_EVENTS, true)} : {status: memState};
  let cgCpu = {status: cpuState};
  if (cpuState === 'ok') {
    need(typeof value.cpu.quotaUnlimited === 'boolean' && integer(value.cpu.periodUsec) && value.cpu.periodUsec > 0
      && (value.cpu.quotaUnlimited ? value.cpu.quotaUsec === null : integer(value.cpu.quotaUsec)), 'metrics');
    cgCpu = {status: cpuState, stat: metrics(value.cpu.stat, CPU_STAT, true), quotaUsec: value.cpu.quotaUsec,
      quotaUnlimited: value.cpu.quotaUnlimited, periodUsec: value.cpu.periodUsec};
  }
  const pids = pidState === 'ok' ? {status: pidState, ...metrics(value.pids, ['current']),
    max: limit(value.pids.max), events: metrics(value.pids.events, ['max'], true)} : {status: pidState};
  return {status: state, memory: mem, cpu: cgCpu, pids, pressure: pressures(value.pressure)};
}
function initProcessMemory(value, running) {
  const state = status(value, ['ok', 'not_running', 'unavailable']);
  need(state !== 'not_running' || !running, 'metrics');
  if (state !== 'ok') return {status: state};
  need(running && integer(value.pid) && value.pid > 0 && value.pid < 2 ** 31
    && value.scope === 'container_init_process_only' && ['proc-smaps-rollup', 'proc-status-vmrss'].includes(value.rssSource), 'metrics');
  return {status: state, pid: value.pid, scope: value.scope, rssSource: value.rssSource,
    ...metrics(value, ['rssBytes']), ...metrics(value, ['pssBytes', 'privateDirtyBytes', 'swapBytes'], true)};
}
function container(value) {
  need(record(value) && typeof value.running === 'boolean' && typeof value.oomKilled === 'boolean', 'metrics');
  return {id: identity(value.id), runtimeSha: runtime(value.runtimeSha), imageId: image(value.imageId),
    running: value.running, oomKilled: value.oomKilled, ...metrics(value, ['restartCount']),
    cgroup: cgroup(value.cgroup, value.running), initProcessMemory: initProcessMemory(value.initProcessMemory, value.running)};
}
function savedSampler(value, nowMs) {
  const state = status(value, ['read', 'missing', 'unavailable']);
  if (state !== 'read') return {status: state};
  need(integer(value.sampledAtEpochMs) && integer(value.ageMs) && integer(value.logicalCores) && value.logicalCores > 0
    && value.sampledAtEpochMs <= nowMs + 60000 && value.sampledAtEpochMs + value.ageMs <= nowMs + 60000
    && value.sampledAtEpochMs + value.ageMs >= nowMs - 15 * 60000
    && (value.reportedCpuUsedPercent === null || percent(value.reportedCpuUsedPercent)), 'metrics');
  const quantities = input => {
    const row = metrics(input, ['total', 'used', 'available']); need(row.used + row.available === row.total, 'metrics'); return row;
  };
  return {status: state, sampledAtEpochMs: value.sampledAtEpochMs, ageMs: value.ageMs,
    reportedCpuUsedPercent: value.reportedCpuUsedPercent, logicalCores: value.logicalCores,
    memory: quantities(value.memory), disk: quantities(value.disk)};
}

/** Project only validated numeric evidence and public identities. Missing data
 * stays missing; cgroup usage and a single process's RSS are never combined. */
export function projectPost98ResourceSnapshot(bytes, {now = Date.now} = {}) {
  bound();
  need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= P.outputBytes, 'response');
  let value;
  try { value = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes)); }
  catch { throw Error('post98_resource_snapshot_response'); }
  need(record(value) && value.kind === 'regcloud-resource-snapshot-post98-20261203-v1' && value.status === 'observed', 'report');
  need(value.mutations === 0 && value.providerRequests === 0 && value.healthRequests === 2
    && value.runtimeLockHeld === true && value.healthAndContainersUnchanged === true, 'read_only');
  const nowMs = now();
  need(instant(value.measuredAtUtc) && nowMs - Date.parse(value.measuredAtUtc) >= -60000
    && nowMs - Date.parse(value.measuredAtUtc) < 15 * 60000, 'freshness');
  need(value.health?.ok === true && value.health.status === 200 && value.health.releaseSha === P.runtime
    && value.health.calculationVersion === P.calculationVersion, 'runtime');
  need(Array.isArray(value.containers) && value.containers.length > 0 && value.containers.length <= 128, 'metrics');
  const containers = value.containers.map(container), servingContainerId = identity(value.servingContainerId);
  need(new Set(containers.map(row => row.id)).size === containers.length, 'metrics');
  const serving = containers.filter(row => row.id === servingContainerId);
  need(serving.length === 1 && serving[0].running && serving[0].runtimeSha === P.runtime, 'runtime');
  return {measuredAtUtc: value.measuredAtUtc, runtimeSha: P.runtime, calculationVersion: P.calculationVersion,
    runtimeLockHeld: true, healthAndContainersUnchanged: true, healthRequests: 2, servingContainerId,
    cpu: cpu(value.cpu), memoryBefore: memory(value.memoryBefore), memoryAfter: memory(value.memoryAfter),
    filesystemsBefore: filesystems(value.filesystemsBefore), filesystemsAfter: filesystems(value.filesystemsAfter),
    containers, hostPressure: pressures(value.hostPressure), savedSampler: savedSampler(value.savedSampler, nowMs),
    inventorySha256: hash(bytes), inventorySourceSha256: P.inventorySha256};
}

export async function runPost98ResourceSnapshot({root = ROOT, environment = process.env, now = Date.now,
  verify = verifyPost98ResourceSnapshotInvocation, readHost = readPost98ResourceSnapshotHost,
  writeReport = bytes => fs.writeFileSync(path.join(root, P.report), bytes, {flag: 'wx', mode: 0o600})} = {}) {
  const report = {version: 1, kind: 'avtocena-post98-resource-snapshot-v1', status: 'failed', readOnly: true,
    mutations: 0, providerRequests: 0, expectedRuntimeSha: P.runtime,
    scope: {singleSnapshot: true, historicalCoverage: false, allFilesystems: false, fixedFilesystemLabels: ROOT_LABELS,
      sharedFilesystemsMustNotBeSummed: true, inodesWhenAvailable: true, cpuSamples: 2, nominalCpuWindowMs: 1000,
      processRssScope: 'container_init_process_only', processRssIsContainerTotal: false,
      cgroupMemoryIsRss: false, existingSamplerReadOnly: true, alertsVerified: false,
      pressureAndEventCountersAreAlertConfiguration: false}, observation: null};
  try {
    bound();
    const checked = await verify({root, environment});
    report.invocation = checked.invocation;
    const bytes = await readHost({...checked, environment});
    report.observation = projectPost98ResourceSnapshot(bytes, {now}); report.status = 'observed';
  } catch (error) { report.errorCode = post98ResourceSnapshotSafeError(error); }
  report.finishedAt = new Date(now()).toISOString();
  const bytes = Buffer.from(JSON.stringify(report) + '\n'); need(bytes.length <= P.reportBytes, 'report');
  try { await writeReport(bytes); } catch { throw Error('post98_resource_snapshot_report_write'); }
  return report;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    bound();
    need(process.argv.length === 3 && ['--verify', '--snapshot'].includes(process.argv[2]), 'arguments');
    if (process.argv[2] === '--verify') {
      const checked = verifyPost98ResourceSnapshotInvocation();
      process.stdout.write(JSON.stringify({verified: true, invocation: checked.invocation,
        expectedRuntimeSha: P.runtime, inventorySourceSha256: P.inventorySha256, readOnly: true}) + '\n');
    } else {
      const report = await runPost98ResourceSnapshot(); process.stdout.write(JSON.stringify(report) + '\n');
      if (report.status !== 'observed') process.exitCode = 1;
    }
  } catch (error) { process.stderr.write(post98ResourceSnapshotSafeError(error) + '\n'); process.exitCode = 1; }
}

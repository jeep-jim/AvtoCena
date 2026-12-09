import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync, spawnSync} from 'node:child_process';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const PROFILE = Object.freeze({
  marker: '.github/market-runs/staging-lock-bootstrap.json',
  operation: 'observe-restore-staging-lock',
  workflow: '.github/workflows/staging-lock-bootstrap.yml',
  host: 'scripts/catalog-next/staging-lock-bootstrap-host.py',
  hostSha256: '8bf6938416240111371b51f569f2907754b0547779ae3bb97353ff40ab9d5b27',
  config: 'operations/staging-lock/avtocena-staging-prepare.conf',
  configSha256: '6ce72222ba010d3008bca26961a43935e1f861d38b99f6624fc896d3b0778229',
  verifier: 'scripts/lib/readonly-marker-invocation.mjs',
  verifierSha256: '734306ad77a3f17e7dd626e6d4677c74154d4d8292e71cb4957ad832532d2307',
  knownHosts: 'docs/operations/regcloud-staging-known-hosts',
  knownHostsSha256: 'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c',
  runtime: 'd507e2cf1b5821d47497023e79150a45ea57a8af',
  image: 'sha256:0411b94124e3a2dc9eb6235d8670b96e56246c14e0359d92a83228fbb9657d46',
  blockedReleaseRun: '48301528707',
  blockedReleaseReportSha256: 'ac818efe1246818d26229a25de0de912a89ec2dedd0d087b10d653511ce3e245',
});
const need = (value, code) => { if (!value) throw Error('staging_lock_bootstrap_' + code); };
const hash = raw => createHash('sha256').update(raw).digest('hex');
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";

function pinned(root, filename, expected) {
  const git = args => execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects',
    '-c', 'core.fsmonitor=false', ...args], {cwd: root, env: {PATH: '/usr/bin:/bin'},
    stdio: ['ignore', 'pipe', 'pipe'], timeout: 10000, maxBuffer: 256 * 1024});
  const entry = git(['ls-tree', '-z', 'HEAD', '--', filename]).toString('utf8');
  need(entry.startsWith('100644 blob ') && entry.endsWith('\t' + filename + '\0')
    && entry.split('\0').length === 2, 'source');
  const fd = fs.openSync(path.join(root, filename), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const before = fs.fstatSync(fd);
    need(before.isFile() && before.nlink === 1 && before.size > 0 && before.size < 256 * 1024, 'source');
    const raw = fs.readFileSync(fd), after = fs.fstatSync(fd);
    need(['dev', 'ino', 'size', 'mtimeMs', 'ctimeMs'].every(key => before[key] === after[key])
      && raw.equals(git(['show', 'HEAD:' + filename])) && (!expected || hash(raw) === expected), 'source');
    return raw;
  } finally { fs.closeSync(fd); }
}

export function verifyInvocation({root = ROOT, environment = process.env} = {}) {
  need(environment.GITHUB_ACTIONS === 'true' && environment.GITHUB_EVENT_NAME === 'push'
    && environment.GITHUB_WORKFLOW_REF === 'jeep-jim/AvtoCena/' + PROFILE.workflow + '@refs/heads/main'
    && environment.GITHUB_JOB === 'bootstrap', 'invocation');
  const invocation = verifyReadonlyInvocation({root, env: environment,
    markerPath: PROFILE.marker, operation: PROFILE.operation});
  const host = pinned(root, PROFILE.host, PROFILE.hostSha256);
  pinned(root, PROFILE.config, PROFILE.configSha256);
  pinned(root, PROFILE.verifier, PROFILE.verifierSha256);
  const knownHosts = pinned(root, PROFILE.knownHosts, PROFILE.knownHostsSha256);
  for (const filename of [PROFILE.workflow, 'scripts/catalog-next/staging-lock-bootstrap-entry.mjs',
    'tests/staging-lock-bootstrap.test.mjs', 'tests/test_staging_lock_bootstrap.py']) pinned(root, filename);
  return {invocation, host, knownHosts};
}

export function remoteCommand(host) {
  need(Buffer.isBuffer(host) && host.length > 0 && host.length < 128 * 1024
    && hash(host) === PROFILE.hostSha256, 'source');
  const bootstrap = 'import hashlib,sys;raw=sys.stdin.buffer.read(' + (host.length + 1) + ');'
    + 'assert len(raw)==' + host.length + ';assert hashlib.sha256(raw).hexdigest()==' + quote(PROFILE.hostSha256) + ';'
    + 'scope={"__name__":"__fixed_staging_lock_bootstrap__"};'
    + 'exec(compile(raw,"<reviewed-staging-lock-bootstrap>","exec"),scope);sys.exit(scope["host_main"]())';
  return '/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -c ' + quote(bootstrap);
}

export function sshArguments(key, knownHosts, command) {
  return ['-F', '/dev/null', '-T', '-i', key, '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes',
    '-o', 'ForwardAgent=no', '-o', 'StrictHostKeyChecking=yes', '-o', 'UserKnownHostsFile=' + knownHosts,
    '-o', 'GlobalKnownHostsFile=/dev/null', '-o', 'UpdateHostKeys=no', '-o', 'ConnectTimeout=10',
    '-o', 'ClearAllForwardings=yes', '-o', 'ControlMaster=no', '-o', 'ControlPath=none',
    '-o', 'ProxyCommand=none', '-o', 'ProxyJump=none', '-o', 'PermitLocalCommand=no',
    '-o', 'ServerAliveInterval=20', '-o', 'ServerAliveCountMax=2', 'root@151.248.113.177', command];
}

export function checkedReport(value) {
  const keys = ['version', 'kind', 'completed', 'runtime', 'image', 'errorCode', 'errno',
    'stagingBeforeMissing', 'runtimeBeforeMissing', 'bootConfigBeforeMissing',
    'stagingLockCreated', 'bootConfigCreated', 'otherHostFileWrites', 'runtimeChanges', 'dataChanges',
    'supplierRequests', 'serviceCommands', 'processSignals', 'healthPreflight', 'healthBefore', 'healthAfter',
    'runtimeUnchanged', 'stagingLockHeld', 'runtimeLockHeld', 'locksUnchanged', 'runtimeLockPreserved',
    'procBefore', 'procAfter', 'writerQuiescenceVerifiedByThisScript', 'atomicProcSnapshotClaimed'];
  const exact = (row, fields) => row && typeof row === 'object' && !Array.isArray(row)
    && Object.keys(row).sort().join(',') === [...fields].sort().join(',');
  const errors = new Set(['parent_unsafe', 'parent_changed', 'staging_lock_unsafe', 'staging_lock_changed',
    'staging_lock_busy', 'runtime_lock_unsafe', 'runtime_lock_changed', 'runtime_lock_busy', 'runtime_lock_missing',
    'proc_overflow', 'proc_deadline', 'deleted_staging_lock_fd', 'deleted_runtime_lock_fd',
    'different_staging_lock_fd', 'different_runtime_lock_fd', 'proc_inaccessible', 'proc_incomplete', 'root_required',
    'ingress_unsafe', 'runtime_read', 'deadline', 'runtime_binding', 'runtime_health', 'config_unsafe',
    'config_conflict', 'config_changed', 'config_write', 'runtime_changed', 'os_error', 'unexpected_error']);
  const scan = row => exact(row, ['processes', 'threads', 'fds', 'vanished', 'stagingMatches', 'runtimeMatches'])
    && Object.values(row).every(n => Number.isSafeInteger(n) && n >= 0)
    && row.processes >= 1 && row.processes <= 8192 && row.threads >= 1 && row.threads <= 32768
    && row.fds >= 1 && row.fds <= 262144 && row.vanished <= row.processes + row.threads + row.fds
    && row.stagingMatches + row.runtimeMatches <= row.fds;
  need(exact(value, keys) && value.version === 1 && value.kind === 'fixed-staging-lock-bootstrap-v1'
    && value.runtime === PROFILE.runtime && value.image === PROFILE.image && typeof value.completed === 'boolean'
    && [0, 1].includes(value.stagingLockCreated) && [0, 1].includes(value.bootConfigCreated)
    && ['stagingBeforeMissing', 'runtimeBeforeMissing', 'bootConfigBeforeMissing']
      .every(key => value[key] === null || typeof value[key] === 'boolean')
    && ['otherHostFileWrites', 'runtimeChanges', 'dataChanges', 'supplierRequests', 'serviceCommands', 'processSignals']
      .every(key => value[key] === 0)
    && ['healthPreflight', 'healthBefore', 'healthAfter', 'runtimeUnchanged', 'stagingLockHeld',
      'runtimeLockHeld', 'locksUnchanged', 'runtimeLockPreserved'].every(key => typeof value[key] === 'boolean')
    && (value.procBefore === null || scan(value.procBefore)) && (value.procAfter === null || scan(value.procAfter))
    && (value.errno === null || Number.isSafeInteger(value.errno) && value.errno > 0 && value.errno < 4096)
    && (value.errorCode === 'os_error' || value.errno === null)
    && (value.completed ? value.errorCode === null : errors.has(value.errorCode))
    && value.writerQuiescenceVerifiedByThisScript === false && value.atomicProcSnapshotClaimed === false, 'report');
  need((!value.stagingLockCreated || value.stagingBeforeMissing === true && value.runtimeBeforeMissing === false
      && value.healthPreflight === true && scan(value.procBefore) && value.procBefore.stagingMatches === 0)
    && (!value.bootConfigCreated || value.bootConfigBeforeMissing === true && value.healthBefore === true)
    && (!value.runtimeLockHeld || value.stagingLockHeld)
    && (!value.healthBefore || value.healthPreflight && value.stagingLockHeld && value.runtimeLockHeld)
    && (!value.healthAfter || value.healthBefore)
    && (!value.runtimeUnchanged || value.healthAfter)
    && (!value.runtimeLockPreserved || value.locksUnchanged && value.runtimeUnchanged)
    && (!value.locksUnchanged || value.runtimeLockPreserved), 'report');
  if (value.completed) need(value.healthPreflight === true && value.healthBefore === true && value.healthAfter === true
    && value.runtimeUnchanged === true && value.stagingLockHeld === true && value.runtimeLockHeld === true
    && value.runtimeLockPreserved === true && value.locksUnchanged === true && value.runtimeBeforeMissing === false
    && value.stagingBeforeMissing === Boolean(value.stagingLockCreated)
    && value.bootConfigBeforeMissing === Boolean(value.bootConfigCreated)
    && scan(value.procBefore) && scan(value.procAfter) && value.procAfter.stagingMatches >= 1
    && value.procAfter.runtimeMatches >= 1 && value.errorCode === null && value.errno === null, 'report');
  return value;
}

export function execute({host, knownHosts, privateKey, spawnImpl = spawnSync}) {
  need(typeof privateKey === 'string' && privateKey.length > 0 && privateKey.length <= 32768
    && hash(knownHosts) === PROFILE.knownHostsSha256, 'credentials');
  const command = remoteCommand(host), directory = fs.mkdtempSync(path.join(os.tmpdir(), 'staging-lock-bootstrap-'));
  try {
    const key = path.join(directory, 'key'), known = path.join(directory, 'known_hosts');
    fs.writeFileSync(key, privateKey + '\n', {flag: 'wx', mode: 0o600});
    fs.writeFileSync(known, knownHosts, {flag: 'wx', mode: 0o600});
    const result = spawnImpl('/usr/bin/ssh', sshArguments(key, known, command), {
      env: {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'}, input: host, timeout: 80000,
      stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 16384});
    need(!result.error && [0, 1].includes(result.status), 'transport');
    const report = checkedReport(JSON.parse(result.stdout.toString('utf8')));
    need((result.status === 0) === report.completed, 'report');
    return report;
  } finally { fs.rmSync(directory, {recursive: true, force: true}); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    need(process.argv.length === 3 && ['--verify', '--run'].includes(process.argv[2]), 'arguments');
    const privateKey = process.env.SSH_PRIVATE_KEY;
    delete process.env.SSH_PRIVATE_KEY;
    const checked = verifyInvocation();
    const report = process.argv[2] === '--verify' ? {verified: true, invocation: checked.invocation}
      : {invocation: checked.invocation, host: execute({...checked, privateKey})};
    process.stdout.write(JSON.stringify(report) + '\n');
    if (report.host && !report.host.completed) process.exitCode = 1;
  } catch {
    process.stdout.write(JSON.stringify({completed: false, errorCode: 'staging_lock_bootstrap_entry_failed',
      hostOutcome: 'unknown', hostWriteCountersKnown: false}) + '\n');
    process.exitCode = 1;
  }
}

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync, spawnSync} from 'node:child_process';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const PROFILE = Object.freeze({
  marker: '.github/market-runs/runtime-coordination-locks-readonly.json',
  operation: 'observe-fixed-runtime-coordination-locks',
  workflow: '.github/workflows/runtime-coordination-locks-readonly.yml',
  host: 'scripts/catalog-next/runtime-coordination-locks-readonly-host.py',
  hostSha256: 'e1476411ec73b9d995544c499cbca496084e6985d790156c6ec654c7ba808c30',
  verifier: 'scripts/lib/readonly-marker-invocation.mjs',
  verifierSha256: '734306ad77a3f17e7dd626e6d4677c74154d4d8292e71cb4957ad832532d2307',
  knownHosts: 'docs/operations/regcloud-staging-known-hosts',
  knownHostsSha256: 'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c',
});
const need = (value, code) => { if (!value) throw Error('coordination_locks_readonly_' + code); };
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
    && environment.GITHUB_JOB === 'inspect', 'invocation');
  const invocation = verifyReadonlyInvocation({root, env: environment,
    markerPath: PROFILE.marker, operation: PROFILE.operation});
  const host = pinned(root, PROFILE.host, PROFILE.hostSha256);
  pinned(root, PROFILE.verifier, PROFILE.verifierSha256);
  const knownHosts = pinned(root, PROFILE.knownHosts, PROFILE.knownHostsSha256);
  for (const filename of [PROFILE.workflow, 'scripts/catalog-next/runtime-coordination-locks-readonly-entry.mjs',
    'tests/runtime-coordination-locks-readonly.test.mjs', 'tests/test_runtime_coordination_locks_readonly.py'])
    pinned(root, filename);
  return {invocation, host, knownHosts};
}

export function remoteCommand(host) {
  need(Buffer.isBuffer(host) && host.length > 0 && host.length < 128 * 1024
    && hash(host) === PROFILE.hostSha256, 'source');
  const bootstrap = 'import hashlib,sys;raw=sys.stdin.buffer.read(' + (host.length + 1) + ');'
    + 'assert len(raw)==' + host.length + ';assert hashlib.sha256(raw).hexdigest()==' + quote(PROFILE.hostSha256) + ';'
    + 'scope={"__name__":"__fixed_coordination_locks_readonly__"};'
    + 'exec(compile(raw,"<reviewed-coordination-locks-readonly>","exec"),scope);sys.exit(scope["host_main"]())';
  return '/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -c ' + quote(bootstrap);
}

export function sshArguments(key, knownHosts, command) {
  return ['-F', '/dev/null', '-T', '-i', key, '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes',
    '-o', 'ForwardAgent=no', '-o', 'StrictHostKeyChecking=yes', '-o', 'UserKnownHostsFile=' + knownHosts,
    '-o', 'GlobalKnownHostsFile=/dev/null', '-o', 'UpdateHostKeys=no', '-o', 'ConnectTimeout=10',
    '-o', 'ClearAllForwardings=yes', '-o', 'ControlMaster=no', '-o', 'ControlPath=none',
    '-o', 'ProxyCommand=none', '-o', 'ProxyJump=none', '-o', 'PermitLocalCommand=no',
    '-o', 'ServerAliveInterval=10', '-o', 'ServerAliveCountMax=1', 'root@151.248.113.177', command];
}

export function checkedReport(value) {
  const exact = (row, keys) => row && typeof row === 'object' && !Array.isArray(row)
    && Object.keys(row).sort().join(',') === [...keys].sort().join(',');
  const zero = ['fileBodiesRead', 'filesystemWrites', 'lockAcquisitions', 'dockerRequests', 'providerRequests', 'serviceCommands'];
  const reasons = new Set(['verified', 'missing', 'not_regular', 'not_root_owned', 'multiple_links', 'writable_by_others',
    'path_changed', 'parent_changed', 'parent_unsafe', 'permission_denied', 'symlink', 'os_error', 'deadline', 'unexpected_error']);
  const errors = new Set(['observation_incomplete', 'parent_unavailable', 'parent_unsafe', 'parent_changed', 'deadline',
    'unexpected_error', 'close_failed']);
  need(exact(value, ['version', 'kind', 'completed', 'locksReady', 'locks', ...zero,
    'releaseAuthority', 'writerQuiescenceVerified', 'errorCode'])
    && value.version === 1 && value.kind === 'runtime-coordination-locks-readonly-v1'
    && typeof value.completed === 'boolean' && typeof value.locksReady === 'boolean'
    && zero.every(key => value[key] === 0) && value.releaseAuthority === false && value.writerQuiescenceVerified === false
    && (value.completed ? value.errorCode === null : errors.has(value.errorCode))
    && Array.isArray(value.locks) && value.locks.length === 2, 'report');
  for (let index = 0; index < 2; index++) {
    const row = value.locks[index];
    need(exact(row, ['label', 'status', 'reason', 'errno', 'parentStable', 'identityStable', 'regular',
      'rootOwned', 'singleLink', 'writableByOthers']) && row.label === ['runtime_change', 'staging_prepare'][index]
      && ['present', 'missing', 'unsafe', 'changed', 'unavailable'].includes(row.status) && reasons.has(row.reason)
      && (row.errno === null || Number.isSafeInteger(row.errno) && row.errno > 0 && row.errno < 4096)
      && ['parentStable', 'identityStable'].every(key => typeof row[key] === 'boolean')
      && ['regular', 'rootOwned', 'singleLink', 'writableByOthers'].every(key => row[key] === null || typeof row[key] === 'boolean'), 'report');
    if (row.status === 'present') need(row.reason === 'verified' && row.errno === null && row.parentStable && row.identityStable
      && row.regular === true && row.rootOwned === true && row.singleLink === true && row.writableByOthers === false, 'report');
    if (row.status === 'missing') need(row.reason === 'missing' && row.errno === 2 && row.parentStable && row.identityStable
      && ['regular', 'rootOwned', 'singleLink', 'writableByOthers'].every(key => row[key] === null), 'report');
    if (row.status === 'unsafe') need(row.parentStable && row.identityStable && row.errno === null
      && ['not_regular', 'not_root_owned', 'multiple_links', 'writable_by_others'].includes(row.reason), 'report');
  }
  if (value.completed) need(value.locks.every(row => ['present', 'missing', 'unsafe'].includes(row.status)
    && row.parentStable && row.identityStable), 'report');
  need(value.locksReady === (value.completed && value.locks.every(row => row.status === 'present'))
    && Buffer.byteLength(JSON.stringify(value)) <= 4096, 'report');
  return value;
}

export function execute({host, knownHosts, privateKey, spawnImpl = spawnSync}) {
  need(typeof privateKey === 'string' && privateKey.length > 0 && privateKey.length <= 32768
    && Buffer.isBuffer(knownHosts) && hash(knownHosts) === PROFILE.knownHostsSha256, 'credentials');
  const command = remoteCommand(host), directory = fs.mkdtempSync(path.join(os.tmpdir(), 'coordination-locks-readonly-'));
  try {
    const key = path.join(directory, 'key'), known = path.join(directory, 'known_hosts');
    fs.writeFileSync(key, privateKey + '\n', {flag: 'wx', mode: 0o600});
    fs.writeFileSync(known, knownHosts, {flag: 'wx', mode: 0o600});
    const result = spawnImpl('/usr/bin/ssh', sshArguments(key, known, command), {
      env: {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'}, input: host, timeout: 30000,
      stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 8192});
    need(!result.error && [0, 1].includes(result.status) && result.stdout.length <= 4096, 'transport');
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
    process.stdout.write(JSON.stringify({completed: false, errorCode: 'coordination_locks_readonly_entry_failed',
      hostOutcome: 'unknown', releaseAuthority: false}) + '\n');
    process.exitCode = 1;
  }
}

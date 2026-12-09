import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {PROFILE, remoteCommand, sshArguments, checkedReport, verifyInvocation, execute}
  from '../scripts/catalog-next/runtime-coordination-locks-readonly-entry.mjs';

const root = new URL('../', import.meta.url);
const host = fs.readFileSync(new URL(PROFILE.host, root));
const knownHosts = fs.readFileSync(new URL(PROFILE.knownHosts, root));
const digest = raw => createHash('sha256').update(raw).digest('hex');
const row = label => ({label, status: 'present', reason: 'verified', errno: null, parentStable: true,
  identityStable: true, regular: true, rootOwned: true, singleLink: true, writableByOthers: false});
const valid = () => ({version: 1, kind: 'runtime-coordination-locks-readonly-v1', completed: true,
  locksReady: true, locks: [row('runtime_change'), row('staging_prepare')], fileBodiesRead: 0,
  filesystemWrites: 0, lockAcquisitions: 0, dockerRequests: 0, providerRequests: 0, serviceCommands: 0,
  releaseAuthority: false, writerQuiescenceVerified: false, errorCode: null});

test('host bytes and isolated fixed stdin bootstrap are sealed before any SSH', () => {
  assert.equal(digest(host), PROFILE.hostSha256);
  assert.equal(digest(knownHosts), PROFILE.knownHostsSha256);
  assert.match(remoteCommand(host), /^\/usr\/bin\/env -i PATH=\/usr\/bin:\/bin \/usr\/bin\/python3 -I -B -c /);
  assert.match(remoteCommand(host), /__fixed_coordination_locks_readonly__/);
  assert.throws(() => remoteCommand(Buffer.concat([host, Buffer.from('\n')])));
  assert.doesNotMatch(host.toString(), /os\.read\(|flock\(|subprocess|socket|O_CREAT|O_WRONLY|O_RDWR/);
});

test('SSH fixed host has no inherited proxy, agent, command or host-key overrides', () => {
  const args = sshArguments('/fixed/key', '/fixed/known', remoteCommand(host));
  for (const value of ['StrictHostKeyChecking=yes', 'UserKnownHostsFile=/fixed/known', 'ForwardAgent=no',
    'BatchMode=yes', 'IdentitiesOnly=yes', 'ClearAllForwardings=yes', 'ProxyCommand=none', 'ProxyJump=none',
    'PermitLocalCommand=no', 'GlobalKnownHostsFile=/dev/null', 'ControlMaster=no', 'UpdateHostKeys=no'])
    assert.ok(args.includes(value), value);
  assert.equal(args.at(-2), 'root@151.248.113.177');
  assert.equal(args.at(-1), remoteCommand(host));
});

test('known absent is a completed metadata observation, not release readiness', () => {
  const value = valid();
  value.locksReady = false;
  value.locks[1] = {...value.locks[1], status: 'missing', reason: 'missing', errno: 2,
    regular: null, rootOwned: null, singleLink: null, writableByOthers: null};
  assert.equal(checkedReport(value), value);
  assert.throws(() => checkedReport({...value, locksReady: true}));
  value.locks[1].parentStable = false;
  assert.throws(() => checkedReport(value));
});

test('unknown observations never become zero/absent success or publication authority', () => {
  const value = valid();
  assert.equal(checkedReport(value), value);
  for (const key of ['fileBodiesRead', 'filesystemWrites', 'lockAcquisitions', 'dockerRequests', 'providerRequests', 'serviceCommands'])
    assert.throws(() => checkedReport({...value, [key]: 1}));
  for (const key of ['releaseAuthority', 'writerQuiescenceVerified'])
    assert.throws(() => checkedReport({...value, [key]: true}));
  for (const alteration of [{privatePayload: 'CANARY'}, {locks: [value.locks[0]]}, {errorCode: 'arbitrary path'},
    {locks: [value.locks[1], value.locks[0]]}, {completed: false}])
    assert.throws(() => checkedReport({...value, ...alteration}));
  const unknown = structuredClone(value);
  Object.assign(unknown, {completed: false, locksReady: false, errorCode: 'observation_incomplete'});
  Object.assign(unknown.locks[0], {status: 'unavailable', reason: 'permission_denied', errno: 13, identityStable: false});
  assert.equal(checkedReport(unknown), unknown);
  assert.throws(() => checkedReport({...unknown, completed: true, errorCode: null}));
});

test('transport remains bounded and removes only its runner-owned temporary credential files', () => {
  let temporary;
  const report = execute({host, knownHosts, privateKey: 'SYNTHETIC_TEST_KEY', spawnImpl(command, args, options) {
    assert.equal(command, '/usr/bin/ssh');
    assert.equal(options.timeout, 30000);
    assert.equal(options.maxBuffer, 8192);
    assert.deepEqual(options.env, {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'});
    assert.deepEqual(options.input, host);
    const key = args[args.indexOf('-i') + 1]; temporary = path.dirname(key);
    assert.equal(fs.statSync(key).mode & 0o777, 0o600);
    return {status: 0, stdout: Buffer.from(JSON.stringify(valid())), stderr: Buffer.from('PRIVATE_STDERR_CANARY')};
  }});
  assert.equal(report.completed, true);
  assert.equal(fs.existsSync(temporary), false);
  assert.throws(() => execute({host, knownHosts, privateKey: 'SYNTHETIC_TEST_KEY', spawnImpl() {
    return {status: 1, error: Error('PRIVATE_FAILURE_CANARY'), stdout: Buffer.alloc(0)};
  }}), {message: 'coordination_locks_readonly_transport'});
});

test('only one marker commit over its reviewed parent can invoke the fixed inspect job', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'coordination-marker-test-'));
  try {
    const repo = path.join(temp, 'repo'); fs.mkdirSync(repo);
    const git = args => execFileSync('/usr/bin/git', args, {cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
      env: {PATH: '/usr/bin:/bin', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null'}}).trim();
    git(['init', '-q']); git(['config', 'user.name', 'Synthetic test']); git(['config', 'user.email', 'test@example.invalid']);
    for (const filename of [PROFILE.host, PROFILE.verifier, PROFILE.knownHosts, PROFILE.workflow,
      'scripts/catalog-next/runtime-coordination-locks-readonly-entry.mjs',
      'tests/runtime-coordination-locks-readonly.test.mjs', 'tests/test_runtime_coordination_locks_readonly.py']) {
      const dest = path.join(repo, filename); fs.mkdirSync(path.dirname(dest), {recursive: true});
      fs.writeFileSync(dest, fs.readFileSync(new URL(filename, root)));
    }
    git(['add', '.']); git(['commit', '-qm', 'reviewed source']);
    const approved = git(['rev-parse', 'HEAD']);
    const marker = path.join(repo, PROFILE.marker); fs.mkdirSync(path.dirname(marker), {recursive: true});
    fs.writeFileSync(marker, JSON.stringify({version: 1, operation: PROFILE.operation, approvedSourceSha: approved}));
    git(['add', PROFILE.marker]); git(['commit', '-qm', 'marker']);
    const head = git(['rev-parse', 'HEAD']), eventPath = path.join(temp, 'event.json');
    fs.writeFileSync(eventPath, JSON.stringify({before: approved, after: head, ref: 'refs/heads/main',
      created: false, deleted: false, forced: false}));
    const environment = {GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'push', GITHUB_JOB: 'inspect',
      GITHUB_WORKFLOW_REF: 'jeep-jim/AvtoCena/' + PROFILE.workflow + '@refs/heads/main',
      GITHUB_REPOSITORY: 'jeep-jim/AvtoCena', GITHUB_REPOSITORY_ID: '1289722938', GITHUB_REF: 'refs/heads/main',
      GITHUB_RUN_ATTEMPT: '1', GITHUB_SHA: head, GITHUB_EVENT_PATH: eventPath};
    assert.equal(verifyInvocation({root: repo, environment}).invocation.approvedSourceSha, approved);
    for (const change of [{GITHUB_JOB: 'other'}, {GITHUB_EVENT_NAME: 'workflow_dispatch'}, {GITHUB_RUN_ATTEMPT: '2'},
      {GITHUB_REPOSITORY_ID: '1'}, {GITHUB_SHA: approved}, {GITHUB_WORKFLOW_REF: 'foreign'}])
      assert.throws(() => verifyInvocation({root: repo, environment: {...environment, ...change}}));
    fs.appendFileSync(path.join(repo, PROFILE.host), '\n');
    assert.throws(() => verifyInvocation({root: repo, environment}));
  } finally { fs.rmSync(temp, {recursive: true, force: true}); }
});

test('workflow grants only SSH to observation after credential-free guards and exports one bounded report', () => {
  const workflow = fs.readFileSync(new URL(PROFILE.workflow, root), 'utf8');
  assert.ok(workflow.indexOf('node --test') < workflow.indexOf('SSH_PRIVATE_KEY:'));
  assert.match(workflow, /timeout-minutes: 3/);
  assert.equal((workflow.match(/secrets\./g) ?? []).length, 1);
  assert.match(workflow, /path: runtime-coordination-locks-readonly-report\.json/);
  assert.doesNotMatch(workflow, /workflow_dispatch:|REGCLOUD_S3|npm |flock|docker |scp /);
});

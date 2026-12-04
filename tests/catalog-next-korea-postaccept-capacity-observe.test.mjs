import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {KOREA_POSTACCEPT_CAPACITY_OBSERVE as P, verifyKoreaPostacceptCapacityObserveInvocation, readKoreaPostacceptCapacityObserveHost,
  projectKoreaPostacceptCapacityObserve, runKoreaPostacceptCapacityObserve, koreaPostacceptCapacityObserveSafeError} from '../scripts/catalog-next/korea-postaccept-capacity-observe-entry.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), AT = Date.parse('2026-12-04T17:30:00.000Z');
const sha = value => createHash('sha256').update(value).digest('hex');
const original = file => execFileSync('/usr/bin/git', ['--no-replace-objects', 'show', 'HEAD:' + file],
  {cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: {PATH: '/usr/bin:/bin'}});
const sources = () => ({inventory: original(P.inventory), knownHosts: original(P.knownHosts)});
function fixture(t, {existingMarker = false, modifySource} = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'korea-postaccept-capacity-observe-test-'));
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
function inventory() {
  const id = 'a'.repeat(64), image = P.currentImage, mountHash = 'f'.repeat(64);
  return {kind: 'regcloud-resource-inventory-20261126-v1', status: 'observed', measuredAtUtc: new Date(AT).toISOString(),
    mutations: 0, providerRequests: 0, runtimeLockHeld: true, healthAndContainersUnchanged: true, containerStabilityDifferences: [],
    health: {ok: true, status: 200, port: 3005, releaseSha: P.runtime, calculationVersion: P.calculationVersion}, servingContainerId: id,
    nginx: {configurationSha256: 'e'.repeat(64), localPorts: [3005]},
    diskBefore: {totalBytes: 100e9, freeBytes: 40e9, availableBytes: 39e9},
    diskAfter: {totalBytes: 100e9, freeBytes: 40e9, availableBytes: 39e9},
    storageBytes: {'/opt/avtocena/releases': 10e9, '/var/lib/docker': 20e9, '/var/lib/containerd': 1e9, '/var/log': 1e8, '/tmp': 1e8},
    containers: [{id, runtimeSha: P.runtime, imageId: image, configurationSha256: 'c'.repeat(64), running: true,
      oomKilled: false, restartCount: 0, writableBytes: 1024, rootfsBytes: 1e9, volumesFromCount: 0,
      ports: [3005], nginxReferencedPorts: [3005], establishedConnectionsToPort: {'3005': 0},
      mounts: [{type: 'bind', readOnly: true, sourceSha256: mountHash, destinationSha256: 'e'.repeat(64), metrics: false,
        release: {runtimeSha: P.runtime, category: 'china-next', pathSha256: mountHash, attemptHash: '4'.repeat(16)}}],
      dependentContainerIds: [], serviceDefinitionReferences: [{configurationPathSha256: '8'.repeat(64),
        contentSha256: '9'.repeat(64), identityReferences: 2}], nonDefaultNamespace: false, privileged: false}],
    releaseBytes: [{runtimeSha: P.runtime, allocatedBytes: 10e9}],
    localHistory: [{runtimeSha: P.runtime, attemptHash: '4'.repeat(16), mountedBy: [id], proofs: {
      'PLAN.json': {validJson: true, sha256: '1'.repeat(64), bytes: 152, runtimeSha: P.runtime,
        generationId: 'gen_china_123_1', imageId: image, previous: {
          current: {runtimeSha: P.runtime, generationId: 'gen_china_123_1', imageId: image},
          rollback: {runtimeSha: null, generationId: null, imageId: null}}},
      'ROLLED_BACK.json': {validJson: false}}}],
    images: [{id: image, runtimeSha: P.runtime, sizeBytes: 1e9, ownedApplication: true, referencedBy: [id],
      tagCount: 1, digestCount: 0, tagsSha256: '2'.repeat(64), digestsSha256: '3'.repeat(64)},
      {id: P.retainedImage, runtimeSha: P.retainedRuntime, sizeBytes: 1e9, ownedApplication: true, referencedBy: [],
        tagCount: 1, digestCount: 0, tagsSha256: '2'.repeat(64), digestsSha256: '3'.repeat(64)}],
    dockerStorage: [{Type: 'Images', TotalCount: '2', Active: '1', Size: '1.2GB', Reclaimable: '0B (0%)'},
      {Type: 'Containers', TotalCount: 1, Active: 1, Size: '1.024kB', Reclaimable: '0B'},
      {Type: 'Local Volumes', TotalCount: '0', Active: '0', Size: '0B', Reclaimable: '0B (0%)'},
      {Type: 'Build Cache', TotalCount: '2', Active: '0', Size: '31.04MB', Reclaimable: '31.04MB (100%)'}]};
}
const bytes = value => Buffer.from(JSON.stringify(value));

test('real Git accepts only an exact approved-parent single-marker addition or update with frozen source bytes', t => {
  for (const existingMarker of [false, true]) {
    const f = fixture(t, {existingMarker}); f.push();
    const result = verifyKoreaPostacceptCapacityObserveInvocation({root: f.root, environment: f.environment});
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
    const report = await runKoreaPostacceptCapacityObserve({root: f.root, environment: f.environment, now: () => AT,
      readHost: () => assert.fail('invalid marker cannot contact host'), writeReport: () => {}});
    assert.equal(report.status, 'failed'); assert.equal(report.errorCode, 'invocation');
  });
  const f = fixture(t); f.push(); f.write('controller.txt', 'later commit\n'); f.environment.GITHUB_SHA = f.commit();
  assert.throws(() => verifyKoreaPostacceptCapacityObserveInvocation({root: f.root, environment: f.environment}), /invocation/);
});

test('native workflow identity, first attempt and clean checkout are mandatory', async t => {
  const f = fixture(t); f.push();
  for (const [key, value] of [['GITHUB_ACTIONS', 'false'], ['GITHUB_REPOSITORY', 'other/repo'], ['GITHUB_REPOSITORY_ID', '1'],
    ['GITHUB_REF', 'refs/heads/other'], ['GITHUB_WORKFLOW_REF', 'other'], ['GITHUB_JOB', 'release'],
    ['GITHUB_EVENT_NAME', 'workflow_dispatch'], ['GITHUB_RUN_ATTEMPT', '2'], ['GITHUB_SHA', 'e'.repeat(40)]]) {
    const result = await runKoreaPostacceptCapacityObserve({root: f.root, environment: {...f.environment, [key]: value}, now: () => AT,
      readHost: () => assert.fail('invalid context cannot access credentials or host'), writeReport: () => {}});
    assert.equal(result.status, 'failed', key);
  }
  f.write('controller.txt', 'uncommitted\n');
  assert.throws(() => verifyKoreaPostacceptCapacityObserveInvocation({root: f.root, environment: f.environment}), /source/);
});

test('a reviewed parent cannot silently replace inventory, host keys or shared marker verifier', async t => {
  for (const file of [P.inventory, P.knownHosts, P.markerVerifier]) await t.test(file, async t => {
    const f = fixture(t, {modifySource: ({write}) => write(file, Buffer.concat([original(file), Buffer.from('\n')]))}); f.push();
    const result = await runKoreaPostacceptCapacityObserve({root: f.root, environment: f.environment, now: () => AT,
      readHost: () => assert.fail('changed frozen source cannot contact host'), writeReport: () => {}});
    assert.equal(result.errorCode, 'source');
  });
});

test('a symlink cannot supply a pinned executable or host key file', t => {
  const f = fixture(t, {modifySource: ({root}) => {
    fs.renameSync(path.join(root, P.inventory), path.join(root, 'inventory-copy.py'));
    fs.symlinkSync('../../inventory-copy.py', path.join(root, P.inventory));
  }}); f.push();
  assert.throws(() => verifyKoreaPostacceptCapacityObserveInvocation({root: f.root, environment: f.environment}), /source/);
});

test('SSH uses exactly the frozen stdin program, pinned temporary host keys and bounded private pipes', () => {
  const input = sources(), expected = bytes(inventory()), secret = 'synthetic-private-ssh-key'; let calls = 0, keyPath, hostsPath;
  const actual = readKoreaPostacceptCapacityObserveHost({...input, environment: {SSH_PRIVATE_KEY: secret, UNRELATED_SECRET: 'private-other'},
    execute: (command, args, options) => {
      calls++; assert.equal(command, '/usr/bin/ssh');
      assert(args.includes('StrictHostKeyChecking=yes')); assert(args.includes('IdentitiesOnly=yes'));
      assert(args.includes('ForwardAgent=no')); assert(args.includes('ClearAllForwardings=yes'));
      assert(args.includes('GlobalKnownHostsFile=/dev/null')); assert(args.includes('UpdateHostKeys=no'));
      assert.deepEqual(args.slice(-2), ['root@151.248.113.177', '/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -']);
      keyPath = args[args.indexOf('-i') + 1]; hostsPath = args.find(x => x.startsWith('UserKnownHostsFile=')).slice(19);
      assert.equal(fs.readFileSync(keyPath, 'utf8'), secret + '\n'); assert.equal(fs.statSync(keyPath).mode & 0o777, 0o600);
      assert(fs.readFileSync(hostsPath).equals(input.knownHosts)); assert(options.input.equals(input.inventory));
      assert.deepEqual(options.env, {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'}); assert.equal(options.timeout, 270000);
      assert.equal(options.maxBuffer, P.outputBytes); assert.equal(options.killSignal, 'SIGKILL');
      assert.deepEqual(options.stdio, ['pipe', 'pipe', 'pipe']); assert(!JSON.stringify(args).includes(secret)); return expected;
    }});
  assert(actual.equals(expected)); assert.equal(calls, 1); assert.equal(fs.existsSync(keyPath), false); assert.equal(fs.existsSync(hostsPath), false);
});

test('source tampering, oversized output and transport failures cannot leak stderr or authorize another command', () => {
  const input = sources(), environment = {SSH_PRIVATE_KEY: 'synthetic-key'};
  assert.throws(() => readKoreaPostacceptCapacityObserveHost({...input, inventory: Buffer.from('unreviewed'), environment,
    execute: () => assert.fail()}), /source/);
  assert.throws(() => readKoreaPostacceptCapacityObserveHost({...input, environment, execute: () => Buffer.alloc(P.outputBytes + 1)}), /response/);
  let error; try { readKoreaPostacceptCapacityObserveHost({...input, environment, execute: () => { throw Error('private transport payload'); }}); }
  catch (value) { error = value; }
  assert.equal(koreaPostacceptCapacityObserveSafeError(error), 'transport'); assert(!error.message.includes('private'));
});

test('projection retains useful capacity evidence and strips private names, nonce, tags, paths, config and ignored process data', () => {
  const value = inventory(), nonce = 'd'.repeat(32); value.credentials = 'private-token'; value.health.private = 'private-health';
  value.containers[0].Config = {Env: ['private-env']}; value.containers[0].name = 'avtocena-china-next-' + nonce;
  value.containers[0].mounts[0].source = '/private/mount/' + nonce;
  value.containers[0].serviceDefinitionReferences[0].content = 'private-service';
  value.images[0].tags = ['private-tag']; value.releaseBytes[0].path = '/private/path';
  value.localHistory[0].nonce = nonce; value.localHistory[0].proofs['PLAN.json'].mode = 'private-mode';
  value.localHistory[0].proofs['PLAN.json'].previous.current.secret = 'private-previous';
  value.localHistory[0].proofs['ROLLED_BACK.json'].raw = 'private-invalid-proof';
  value.topProcesses = [{comm: 'private-process', cmd: ['private-command']}];
  value.memoryBefore = {secret: 'private-memory'};
  const projected = projectKoreaPostacceptCapacityObserve(bytes(value), {now: () => AT + 30000});
  assert.equal(projected.runtimeSha, P.runtime); assert.equal(projected.diskAfter.availableBytes, 39e9);
  assert.equal(projected.releaseBytes[0].allocatedBytes, 10e9); assert.equal(projected.images[0].ownedApplication, true);
  assert.equal(projected.localHistory[0].proofs['PLAN.json'].sha256, '1'.repeat(64));
  assert.deepEqual(projected.localHistory[0].proofs['ROLLED_BACK.json'], {validJson: false});
  assert.equal(projected.localHistory[0].attemptHash, '4'.repeat(16));
  assert.deepEqual(projected.localHistory[0].proofs['PLAN.json'].previous.rollback,
    {runtimeSha: null, generationId: null, imageId: null});
  assert.equal(projected.dockerStorage[0].totalCount, 2);
  assert.equal(projected.dockerStorage[3].dockerReportedReclaimableDisplay, '31.04MB (100%)');
  assert.equal(projected.inventorySha256, sha(bytes(value))); assert.equal(projected.inventorySourceSha256, P.inventorySha256);
  assert.equal(projected.health.releaseSha, P.runtime); assert.equal(projected.nginx.localPorts[0], 3005);
  for (const secret of ['private-', nonce, 'topProcesses', 'memoryBefore', 'Config', 'Env'])
    assert(!JSON.stringify(projected).includes(secret), secret);
});

test('wrong runtime, changed state, stale samples, impossible metrics and inconsistent reference graphs fail closed', async t => {
  const cases = {
    runtime: x => { x.health.releaseSha = 'c'.repeat(40); },
    currentImage: x => { x.containers[0].imageId = x.images[0].id = 'sha256:' + 'c'.repeat(64); },
    retainedImage: x => { x.images[1].id = 'sha256:' + 'c'.repeat(64); },
    retainedRuntime: x => { x.images[1].runtimeSha = 'c'.repeat(40); },
    missingRetainedImage: x => { x.images.pop(); },
    calculation: x => { x.health.calculationVersion = 'c'.repeat(64); },
    serving: x => { x.containers[0].runtimeSha = 'c'.repeat(40); },
    healthPort: x => { x.health.port = 3006; },
    mutations: x => { x.mutations = 1; },
    sourceRequests: x => { x.providerRequests = 1; },
    lock: x => { x.runtimeLockHeld = false; },
    changed: x => { x.healthAndContainersUnchanged = false; },
    changedComponents: x => { x.containerStabilityDifferences = [{id: 'a'.repeat(64)}]; },
    stale: x => { x.measuredAtUtc = new Date(AT - 15 * 60000).toISOString(); },
    future: x => { x.measuredAtUtc = new Date(AT + 60001).toISOString(); },
    badNumber: x => { x.diskAfter.availableBytes = 'private-value'; },
    overflowBytes: x => { x.diskAfter.availableBytes = Number.MAX_SAFE_INTEGER + 1; },
    freeRelation: x => { x.diskAfter.availableBytes = x.diskAfter.freeBytes + 1; },
    missingRoot: x => { delete x.storageBytes['/tmp']; },
    unknownImageReference: x => { x.images[0].referencedBy = ['c'.repeat(64)]; },
    missingImageReference: x => { x.images[0].referencedBy = []; },
    unknownContainerImage: x => { x.containers[0].imageId = 'sha256:' + 'c'.repeat(64); },
    unknownDependency: x => { x.containers[0].dependentContainerIds = ['c'.repeat(64)]; },
    unknownHistoryMount: x => { x.localHistory[0].mountedBy = ['c'.repeat(64)]; },
    duplicateContainer: x => { x.containers.push({...x.containers[0]}); },
    duplicateImage: x => { x.images.push({...x.images[0]}); },
    duplicateHistory: x => { x.localHistory.push({...x.localHistory[0]}); },
    proofName: x => { x.localHistory[0].proofs['private-file.json'] = {validJson: false}; },
    proofHash: x => { x.localHistory[0].proofs['PLAN.json'].sha256 = 'private'; },
    rawNonce: x => { x.localHistory[0].attemptHash = 'd'.repeat(32); },
    mountHash: x => { x.containers[0].mounts[0].release.pathSha256 = '1'.repeat(64); },
    dockerPrivate: x => { x.dockerStorage[0].Reclaimable = 'private-secret'; },
    dockerCounts: x => { x.dockerStorage[0].Active = '3'; },
    shape: x => { x.localHistory = null; },
    overflow: x => { x.images = Array.from({length: 129}, () => x.images[0]); },
  };
  for (const [name, change] of Object.entries(cases)) await t.test(name, () => {
    const value = inventory(); change(value);
    assert.throws(() => projectKoreaPostacceptCapacityObserve(bytes(value), {now: () => AT}), /korea_postaccept_capacity_observe_/);
  });
  assert.throws(() => projectKoreaPostacceptCapacityObserve(Buffer.from([0xff]), {now: () => AT}), /response/);
  assert.throws(() => projectKoreaPostacceptCapacityObserve(Buffer.alloc(P.outputBytes + 1), {now: () => AT}), /response/);
});

test('completed report binds the invocation, exposes its limited scope and writes one bounded receipt', async t => {
  const f = fixture(t); f.push(); const reports = []; let calls = 0;
  const result = await runKoreaPostacceptCapacityObserve({root: f.root, environment: f.environment, now: () => AT,
    readHost: checked => { calls++; assert.equal(sha(checked.inventory), P.inventorySha256); return bytes(inventory()); },
    writeReport: data => { assert(data.length <= P.reportBytes); reports.push(JSON.parse(data)); }});
  assert.equal(calls, 1); assert.equal(result.status, 'observed'); assert.equal(result.mutations, 0); assert.equal(result.providerRequests, 0);
  assert.equal(result.invocation.approvedSourceSha, f.parent); assert.equal(result.scope.historicalCoverage, false);
  assert.equal(result.scope.perAttemptBytesObserved, false); assert.equal(result.scope.imageSizesAreExclusive, false);
  assert.equal(result.scope.imageStateUnchangedVerified, false); assert.equal(result.scope.referenceListsAreProtectionProof, false);
  assert.equal(result.scope.dockerReportedReclaimableAuthorizesDeletion, false); assert.equal(result.scope.capacityAdmissionPerformed, false);
  assert.equal(result.scope.cleanupPerformed, false); assert.equal(result.scope.privatePublicationAuthorityRead, false);
  assert.equal(result.observation.currentImageId, P.currentImage);
  assert.deepEqual(result.observation.retainedImage, {runtimeSha: P.retainedRuntime, imageId: P.retainedImage, observed: true});
  assert.deepEqual(reports, [result]);
});

test('unexpected host runtime yields only a failed read-only receipt, never an acceptance or another host call', async t => {
  const f = fixture(t); f.push(); const raw = inventory(); raw.health.releaseSha = 'c'.repeat(40); let calls = 0;
  const result = await runKoreaPostacceptCapacityObserve({root: f.root, environment: f.environment, now: () => AT,
    readHost: () => { calls++; return bytes(raw); }, writeReport: () => {}});
  assert.equal(calls, 1); assert.equal(result.status, 'failed'); assert.equal(result.errorCode, 'runtime');
  assert.equal(result.observation, null); assert.equal(result.mutations, 0);
  assert.equal(koreaPostacceptCapacityObserveSafeError({get message() { assert.fail('never evaluate arbitrary error getters'); }}), 'operation_failed');
});

test('the real unchanged Python projection produces compatible bounded mount and history summaries', () => {
  const code = String.raw`
import importlib.util,json,pathlib,sys,tempfile
spec=importlib.util.spec_from_file_location('capacity_inventory',sys.argv[1])
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
value=json.load(sys.stdin);runtime=value['health']['releaseSha'];cid=value['servingContainerId'];image=value['images'][0]['id']
with tempfile.TemporaryDirectory() as directory:
 m.ROOT=pathlib.Path(directory);attempt=m.ROOT/runtime/'china-next'/('d'*32);attempt.mkdir(parents=True)
 row={'Id':cid,'Name':'/avtocena-china-next-'+('d'*32),'Image':image,'Config':{'Env':['SECRET=private-env'],
  'Labels':{'org.opencontainers.image.revision':runtime}},'HostConfig':{'PortBindings':{'3000/tcp':[{'HostPort':'3005'}]}},
  'State':{'Running':True,'Pid':1,'OOMKilled':False},'RestartCount':0,'SizeRw':1024,'SizeRootFs':1000000000,
  'Mounts':[{'Type':'bind','Source':str(attempt/'generation'),'Destination':'/run/private-data','RW':False}]}
 plan={'runtimeSha':runtime,'generationId':'gen_china_123_1','imageId':image,'mode':'code-update',
  'previousAcceptedState':{'current':{'runtimeSha':runtime,'generationId':'gen_china_123_1','imageId':image}},'nonce':'d'*32}
 (attempt/'PLAN.json').write_text(json.dumps(plan));(attempt/'ROLLED_BACK.json').write_text('invalid-private-proof')
 value['containers']=[{**m.container_summary(row,[row],[3005],{}),'serviceDefinitionReferences':[]}]
 value['localHistory']=m.local_history([row])
 print(json.dumps(value))
`;
  const raw = execFileSync('/usr/bin/python3', ['-I', '-B', '-c', code, path.join(ROOT, P.inventory)],
    {input: bytes(inventory()), timeout: 15000, maxBuffer: 65536, stdio: ['pipe', 'pipe', 'pipe'], env: {PATH: '/usr/bin:/bin'}});
  const result = projectKoreaPostacceptCapacityObserve(raw, {now: () => AT});
  assert.equal(result.containers[0].mounts[0].release.category, 'china-next');
  assert.equal(result.localHistory[0].attemptHash, result.containers[0].mounts[0].release.attemptHash);
  assert.equal(result.localHistory[0].proofs['PLAN.json'].previous.rollback.runtimeSha, null);
  assert.deepEqual(result.localHistory[0].proofs['ROLLED_BACK.json'], {validJson: false});
  assert.equal(result.localHistory[0].mountedBy[0], result.servingContainerId);
  for (const secret of ['d'.repeat(32), 'private-env', 'private-data', 'invalid-private-proof'])
    assert(!JSON.stringify(result).includes(secret));
});

test('empty observed references and missing or invalid proofs remain observations, never cleanup approval', async () => {
  const value = inventory(); value.localHistory[0].mountedBy = [];
  value.localHistory[0].proofs = {'PLAN.json': {validJson: false}};
  value.images.push({...value.images[0], id: 'sha256:' + 'c'.repeat(64), referencedBy: []});
  const result = await runKoreaPostacceptCapacityObserve({verify: () => ({invocation: {version: 1}}), now: () => AT,
    readHost: () => bytes(value), writeReport: () => {}});
  assert.equal(result.status, 'observed');
  assert.deepEqual(result.observation.localHistory[0].proofs, {'PLAN.json': {validJson: false}});
  assert.deepEqual(result.observation.images[1].referencedBy, []);
  assert.equal(result.scope.referenceListsAreProtectionProof, false);
  assert.equal(result.scope.cleanupPerformed, false);
  for (const forbidden of ['reclaimableBytes', 'cleanupEligible', 'imagesUnchanged', 'unmounted'])
    assert(!JSON.stringify(result).includes(forbidden));
});

test('verification time reduces the remaining transport budget and an exhausted budget prevents a host call', async () => {
  let clock = 0, calls = 0;
  const result = await runKoreaPostacceptCapacityObserve({now: () => AT, monotonic: () => clock,
    verify: () => { clock = 60000; return {invocation: {version: 1}}; },
    readHost: checked => { calls++; assert.equal(checked.timeoutMs, 240000); return bytes(inventory()); }, writeReport: () => {}});
  assert.equal(result.status, 'observed'); assert.equal(calls, 1);
  clock = 0;
  const expired = await runKoreaPostacceptCapacityObserve({now: () => AT, monotonic: () => clock,
    verify: () => { clock = P.totalTimeoutMs; return {invocation: {version: 1}}; },
    readHost: () => assert.fail('expired verification cannot contact host'), writeReport: () => {}});
  assert.equal(expired.status, 'failed'); assert.equal(expired.errorCode, 'deadline');
  clock = 0;
  const late = await runKoreaPostacceptCapacityObserve({now: () => AT, monotonic: () => clock,
    verify: () => ({invocation: {version: 1}}),
    readHost: () => { clock = P.totalTimeoutMs; return bytes(inventory()); }, writeReport: () => {}});
  assert.equal(late.status, 'failed'); assert.equal(late.errorCode, 'deadline'); assert.equal(late.observation, null);
});

test('report-size overflow fails closed without writing or printing the oversized projection', async () => {
  const value = inventory();
  value.releaseBytes = Array.from({length: 4096}, (_, index) => ({runtimeSha: index.toString(16).padStart(40, '0'), allocatedBytes: 1e9}));
  assert(bytes(value).length < P.outputBytes);
  await assert.rejects(runKoreaPostacceptCapacityObserve({now: () => AT, verify: () => ({invocation: {version: 1}}),
    readHost: () => bytes(value), writeReport: () => assert.fail('oversized projection cannot become an artifact')}),
  /korea_postaccept_capacity_observe_report$/);
});

test('workflow exposes only the fixed marker and separates offline source checks from SSH credentials', () => {
  const source = fs.readFileSync(path.join(ROOT, P.workflow), 'utf8');
  assert(source.includes(P.marker)); assert(source.includes('fetch-depth: 2')); assert(source.includes('persist-credentials: false'));
  assert(source.includes("github.run_attempt == '1'")); assert(source.includes('timeout-minutes: 10'));
  assert(source.indexOf('--verify') < source.indexOf('SSH_PRIVATE_KEY:'));
  assert(source.includes('tests/regcloud-resource-inventory-20261126.test.py'));
  assert.equal((source.match(/\/usr\/bin\/timeout --signal=KILL 300s /g) || []).length, 2);
  assert(source.includes('path: catalog-next-korea-postaccept-capacity-observe.json'));
  assert(!source.includes('path: |'));
  assert.equal(P.runtime, 'a2305966a5144be2aa3410a3826520bc63b785d4');
  assert.equal(P.currentImage, 'sha256:f758a0b73ed5d932b236dbf560dae00931c62e5907ca0b94b00998f031bde540');
  assert.equal(P.retainedRuntime, 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64');
  assert.equal(P.retainedImage, 'sha256:676d941c4efdb8cbdc8ccb4256716ded77d29f475d45f003a1983ecf06521958');
  assert.equal(P.operation, 'observe-korea-postaccept-capacity-v1');
  assert.equal(P.hostTimeoutMs, 270000); assert.equal(P.totalTimeoutMs, 300000);
  for (const forbidden of ['workflow_dispatch:', 'schedule:', 'REGCLOUD_S3', 'docker build', 'public-post-release-verification',
    'regcloud-stopped-layers', 'npm run build', 'actions: write']) assert(!source.includes(forbidden), forbidden);
});

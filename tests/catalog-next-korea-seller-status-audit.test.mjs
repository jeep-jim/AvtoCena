import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {KOREA_SELLER_STATUS_AUDIT as P, SELLER_STATUS_BUCKETS, verifyKoreaSellerStatusAuditInvocation,
  readKoreaSellerStatusAuditHost, projectKoreaSellerStatusAudit, runKoreaSellerStatusAudit,
  koreaSellerStatusAuditSafeError} from '../scripts/catalog-next/korea-seller-status-audit-entry.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const AT = '2026-12-04T16:00:00.000Z';
const now = () => Date.parse(AT);
const clone = value => structuredClone(value);
function metrics() {
  const counts = {rows: P.rows, pricedRows: P.rows - 3, sellerOnlyRows: 3, unpricedRows: 0,
    sellerShapeRows: 3, sellerOnlyShapeMismatchRows: 0, nonNeedsDataSellerRows: 2,
    statusCounts: Object.fromEntries(SELLER_STATUS_BUCKETS.map(key => [key, ['needs_data', 'ready', 'estimated'].includes(key) ? 1 : 0]))};
  return {full: counts, projection: clone(counts), fullProjectionSellerShapeMismatchRows: 0,
    fullProjectionSellerStatusMismatchRows: 0};
}
function response() {
  return {version: 1, kind: 'korea-seller-status-audit-host-v1', status: 'observed', readOnly: true,
    generationId: P.generationId, manifestSha256: P.manifestSha256, pricingRuntimeSha: P.pricingRuntimeSha,
    measuredAtUtc: AT, detailsSha256: 'd'.repeat(64), detailsBytes: 2048000,
    generationLockHeld: true, pointerAndFilesUnchanged: true, fullFileSha256Verified: true,
    activeApplicationObserved: false, renderabilityMeasured: false, mutations: 0, providerRequests: 0,
    networkRequests: 0, metrics: metrics()};
}
const bytes = value => Buffer.from(JSON.stringify(value));
function invocationFixture(t, {changedCollector = false} = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'korea-seller-audit-invocation-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  for (const file of [P.inventory, P.knownHosts, P.markerVerifier]) {
    const filename = path.join(root, file); fs.mkdirSync(path.dirname(filename), {recursive: true});
    fs.writeFileSync(filename, fs.readFileSync(path.join(ROOT, file)));
  }
  if (changedCollector) fs.appendFileSync(path.join(root, P.inventory), '\n# unreviewed\n');
  const git = args => execFileSync('/usr/bin/git', args, {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
  git(['init', '-q']); git(['config', 'user.email', 'fixture@example.invalid']); git(['config', 'user.name', 'Fixture']);
  git(['add', '.']); git(['commit', '-qm', 'Reviewed source']);
  const approvedSourceSha = git(['rev-parse', 'HEAD']);
  fs.mkdirSync(path.dirname(path.join(root, P.marker)), {recursive: true});
  fs.writeFileSync(path.join(root, P.marker), JSON.stringify({version: 1, operation: P.operation, approvedSourceSha}));
  git(['add', P.marker]); git(['commit', '-qm', 'Exact readonly marker']);
  const sourceSha = git(['rev-parse', 'HEAD']), eventPath = path.join(root, 'event.json');
  fs.writeFileSync(eventPath, JSON.stringify({before: approvedSourceSha, after: sourceSha, ref: 'refs/heads/main',
    created: false, deleted: false, forced: false}));
  const environment = {GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: P.repository, GITHUB_REPOSITORY_ID: P.repositoryId,
    GITHUB_REF: 'refs/heads/main', GITHUB_WORKFLOW_REF: P.repository + '/' + P.workflow + '@refs/heads/main',
    GITHUB_JOB: 'audit', GITHUB_EVENT_NAME: 'push', GITHUB_RUN_ATTEMPT: '1', GITHUB_RUN_ID: '12345',
    GITHUB_SHA: sourceSha, GITHUB_EVENT_PATH: eventPath};
  return {root, environment, sourceSha, approvedSourceSha, git};
}

test('the fixed native marker verifies exact committed collector and canonical host pins before credentials', t => {
  const f = invocationFixture(t), checked = verifyKoreaSellerStatusAuditInvocation(f);
  assert.equal(checked.invocation.sourceSha, f.sourceSha);
  assert.equal(checked.invocation.approvedSourceSha, f.approvedSourceSha);
  assert.equal(hash(checked.inventory), P.inventorySha256); assert.equal(hash(checked.knownHosts), P.knownHostsSha256);
  for (const changed of [{GITHUB_REF: 'refs/heads/topic'}, {GITHUB_RUN_ATTEMPT: '2'}, {GITHUB_JOB: 'observe'},
    {GITHUB_EVENT_NAME: 'workflow_dispatch'}, {GITHUB_WORKFLOW_REF: 'other'}, {GITHUB_SHA: 'b'.repeat(40)}]) {
    assert.throws(() => verifyKoreaSellerStatusAuditInvocation({...f, environment: {...f.environment, ...changed}}));
  }
  fs.appendFileSync(path.join(f.root, P.inventory), '\n# local mutation\n');
  assert.throws(() => verifyKoreaSellerStatusAuditInvocation(f), /source/);
});

test('a committed collector substitution cannot use the fixed audit access profile', t => {
  const f = invocationFixture(t, {changedCollector: true});
  assert.throws(() => verifyKoreaSellerStatusAuditInvocation(f), /source/);
});

test('SSH transports only exact stdin bytes, clears credentials/environment and removes local keys on both outcomes', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'korea-seller-audit-ssh-'));
  t.after(() => fs.rmSync(directory, {recursive: true, force: true}));
  const inventory = fs.readFileSync(path.join(ROOT, P.inventory)), knownHosts = fs.readFileSync(path.join(ROOT, P.knownHosts));
  const environment = {RUNNER_TEMP: directory, SSH_PRIVATE_KEY: 'PRIVATE_TEST_KEY', PROVIDER_PASSWORD: 'PRIVATE_PASSWORD'};
  let key;
  const execute = (program, args, options) => {
    assert.equal(program, '/usr/bin/ssh');
    assert.deepEqual(options.env, {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'});
    assert.deepEqual(options.input, inventory); assert.equal(options.timeout, 270000);
    assert.equal(options.maxBuffer, 32768); assert.equal(options.killSignal, 'SIGKILL');
    assert.deepEqual(options.stdio, ['pipe', 'pipe', 'pipe']);
    assert(args.includes('StrictHostKeyChecking=yes')); assert(args.includes('IdentitiesOnly=yes'));
    assert(args.includes('ForwardAgent=no')); assert(args.includes('ClearAllForwardings=yes'));
    assert(args.includes('GlobalKnownHostsFile=/dev/null')); assert(args.includes('UpdateHostKeys=no'));
    assert.equal(args.at(-2), 'root@151.248.113.177');
    assert.equal(args.at(-1), '/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -');
    key = args[args.indexOf('-i') + 1]; assert.equal(fs.readFileSync(key, 'utf8'), 'PRIVATE_TEST_KEY\n');
    assert.equal(fs.statSync(key).mode & 0o777, 0o600);
    assert(!JSON.stringify({args, env: options.env}).includes('PRIVATE'));
    return bytes(response());
  };
  assert.deepEqual(readKoreaSellerStatusAuditHost({inventory, knownHosts, environment, execute}), bytes(response()));
  assert.equal(fs.existsSync(key), false); assert.deepEqual(fs.readdirSync(directory), []);
  assert.throws(() => readKoreaSellerStatusAuditHost({inventory, knownHosts, environment,
    execute: (...args) => { execute(...args); throw Error('PRIVATE host stderr https://secret.invalid'); }}), /transport/);
  assert.equal(fs.existsSync(key), false); assert.deepEqual(fs.readdirSync(directory), []);
  assert.throws(() => readKoreaSellerStatusAuditHost({inventory: Buffer.concat([inventory, Buffer.from('x')]), knownHosts,
    environment, execute: () => assert.fail('Unpinned program cannot reach SSH')}), /source/);
});

test('counts are complete and fixed; saved producer binding never asserts active application or card renderability', () => {
  const projected = projectKoreaSellerStatusAudit(bytes(response()), {now});
  assert.equal(projected.generationId, P.generationId); assert.equal(projected.pricingRuntimeSha, P.pricingRuntimeSha);
  assert.deepEqual(projected.metrics, metrics()); assert.equal(projected.activeApplicationObserved, false);
  assert.equal(projected.renderabilityMeasured, false); assert(!Object.hasOwn(projected, 'runtimeSha'));
  assert.equal(projected.observationSha256, hash(bytes(response())));
});

test('only whitelisted bounded host failure categories survive failed SSH; arbitrary stdout and stderr do not', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'korea-seller-audit-failure-'));
  t.after(() => fs.rmSync(directory, {recursive: true, force: true}));
  const inventory = fs.readFileSync(path.join(ROOT, P.inventory)), knownHosts = fs.readFileSync(path.join(ROOT, P.knownHosts));
  const failure = {version: 1, kind: 'korea-seller-status-audit-host-v1', status: 'failed', readOnly: true,
    phase: 'counting', errorCode: 'korea_seller_audit_deadline', mutations: 0, providerRequests: 0, networkRequests: 0};
  for (const value of [failure, {...failure, rawRecord: 'PRIVATE'}, {...failure, errorCode: 'PRIVATE https://secret.invalid'}]) {
    const report = await runKoreaSellerStatusAudit({now, verify: () => ({invocation: {sourceSha: 'b'.repeat(40)}}),
      readHost: () => readKoreaSellerStatusAuditHost({inventory, knownHosts,
        environment: {RUNNER_TEMP: directory, SSH_PRIVATE_KEY: 'PRIVATE'}, execute: () => {
          const error = Error('PRIVATE stderr'); error.stdout = bytes(value); error.stderr = Buffer.from('PRIVATE'); throw error;
        }}), writeReport: output => assert(!output.toString().includes('PRIVATE'))});
    assert.equal(report.errorCode, 'transport');
    assert.deepEqual(report.hostDiagnostic, value === failure ? {phase: 'counting', errorCode: 'korea_seller_audit_deadline'} : undefined);
  }
});

test('foreign generation, relaxed fences, incomplete counts, stale responses and private fields all refuse', () => {
  for (const change of [value => { value.generationId = 'gen_korea_1_1'; },
    value => { value.manifestSha256 = 'b'.repeat(64); }, value => { value.pricingRuntimeSha = 'b'.repeat(40); },
    value => { value.pointerAndFilesUnchanged = false; }, value => { value.fullFileSha256Verified = false; },
    value => { value.activeApplicationObserved = true; }, value => { value.networkRequests = 1; },
    value => { value.metrics.projection.rows--; }, value => { value.metrics.projection.sellerOnlyRows++; },
    value => { value.metrics.full.statusCounts.ready++; }, value => { value.metrics.full.nonNeedsDataSellerRows = -1; },
    value => { value.metrics.full.statusCounts.secret = 'PRIVATE'; }, value => { value.rawRecord = 'PRIVATE'; },
    value => { value.measuredAtUtc = '2026-12-03T16:00:00Z'; }]) {
    const value = response(); change(value);
    assert.throws(() => projectKoreaSellerStatusAudit(bytes(value), {now}));
  }
  assert.throws(() => projectKoreaSellerStatusAudit(Buffer.alloc(P.outputBytes + 1), {now}), /response/);
});

test('failed authority never contacts host and both failure/success reports remain bounded and sanitized', async () => {
  let writes = [];
  const report = await runKoreaSellerStatusAudit({now, verify: () => { throw Error('PRIVATE token https://secret.invalid'); },
    readHost: () => assert.fail('Rejected authority cannot contact host'), writeReport: value => writes.push(value)});
  assert.equal(report.status, 'failed'); assert.equal(report.observation, null); assert.equal(report.errorCode, 'operation_failed');
  assert.equal(writes.length, 1); assert(!writes[0].toString().includes('PRIVATE'));
  const success = await runKoreaSellerStatusAudit({now, verify: () => ({invocation: {sourceSha: 'b'.repeat(40)}}),
    readHost: () => bytes(response()), writeReport: value => writes.push(value)});
  assert.equal(success.status, 'observed'); assert.equal(success.observation.metrics.full.rows, P.rows);
  assert(writes.every(value => value.length <= P.reportBytes));
  const malicious = new Error(); Object.defineProperty(malicious, 'message', {get() { assert.fail('Getter cannot run'); }});
  assert.equal(koreaSellerStatusAuditSafeError(malicious), 'operation_failed');
});

test('workflow exposes only the fixed marker and SSH secret after offline verification, never collection credentials', () => {
  const workflow = fs.readFileSync(path.join(ROOT, P.workflow), 'utf8');
  assert(workflow.includes('paths: [' + P.marker + ']'));
  assert(!workflow.includes('workflow_dispatch')); assert(!workflow.includes('YC_OBJECT_STORAGE'));
  assert(workflow.indexOf('--verify') < workflow.indexOf('SSH_PRIVATE_KEY:'));
  assert(workflow.includes('permissions:\n  contents: read'));
  assert(workflow.includes('tests/catalog-next-korea-seller-status-audit-host.test.py'));
  assert(workflow.includes("github.run_attempt == '1'"));
});

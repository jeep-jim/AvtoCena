import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {EventEmitter} from 'node:events';
import {PassThrough, Writable} from 'node:stream';
import * as production from '../scripts/catalog-next/korea-code99-image-cleanup-entry.mjs';
import {inspectChinaPublicationState} from '../scripts/catalog-next/china-state.mjs';

const ROOT = new URL('../', import.meta.url).pathname;
const P = production.KOREA_CODE99_IMAGE_CLEANUP;
const hash = raw => createHash('sha256').update(raw).digest('hex');
const HISTORICAL_CONTROLLER = 'fe536c785b4e373cacc6785cb2dcdf8ca16052d3';
// Replay this completed cleanup with its reviewed dependencies, never repin
// the production mutator to a later serving host or publication validator.
async function fixtureSourceBytes(file) {
  const key = ['host', 'state'].find(name => P[name] === file);
  if (!key) return fs.readFile(path.join(ROOT, file));
  const raw = execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects',
    'show', HISTORICAL_CONTROLLER + ':' + file], {cwd: ROOT, timeout: 15000,
    maxBuffer: 2 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
    env: {PATH: '/usr/bin:/bin', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1'}});
  assert.equal(hash(raw), P[key + 'Sha256'], 'historical ' + key);
  return raw;
}
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const digest = value => hash(JSON.stringify(ordered(value)));
const observe = (value, etag) => ({found: true, etag, sha256: digest(value), value});
const absent = () => ({found: false, etag: null, sha256: null, value: null});
const runtimes = {current: 'a'.repeat(40), rollback: 'b'.repeat(40), latestRuntime: 'c'.repeat(40)};
const common = {market: 'china', generationId: P.generation, owner: {runId: '46910850542', attempt: '1', revision: '1'.repeat(40)},
  receiptSha256: '2'.repeat(64), sourceDescriptorSha256: '3'.repeat(64), generationManifestSha256: P.manifest,
  sourceCursor: 1, sourceObservedAt: '2026-12-04T12:00:00.000Z', pricingRuntimeSha: '4'.repeat(40)};
function acceptedReference(runtimeSha, imageId, nonce, previous) {
  const reference = {...structuredClone(common), runtimeSha, imageId};
  const receipt = {version: 1, kind: 'china-host-acceptance-v1', release: runtimeSha,
    pricingRuntimeSha: reference.pricingRuntimeSha, generationId: P.generation, generationManifestSha256: P.manifest,
    privateGenerationReceiptSha256: reference.receiptSha256, sourceDescriptorSha256: reference.sourceDescriptorSha256,
    sourceCursor: reference.sourceCursor, sourceObservedAt: reference.sourceObservedAt, imageId,
    nonce, acceptedAt: '2026-12-04T16:00:00.000Z', retainedContainerId: '5'.repeat(64),
    browser: {release: runtimeSha, nonce, passed: true, functionalPassed: true, speedPassed: true,
      reportSha256: '6'.repeat(64), speedReportSha256: '7'.repeat(64), detailsReportSha256: '8'.repeat(64)}};
  if (previous) Object.assign(receipt, {transition: 'code-update', previousAcceptedETag: '"previous"',
    previousAcceptedStateSha256: '9'.repeat(64), retainedRuntimeSha: previous.runtimeSha, retainedImageId: previous.imageId});
  const bytes = Buffer.from(JSON.stringify(receipt));
  return {...reference, proof: {kind: 'china-accepted-proof-v1', hostReceiptBase64: bytes.toString('base64'), hostReceiptSha256: hash(bytes)}};
}
function fixture() {
  const retained = acceptedReference(runtimes.rollback, P.rollbackImage, 'a'.repeat(32));
  const live = acceptedReference(runtimes.current, P.currentImage, 'b'.repeat(32), retained);
  const previous = observe({version: 1, kind: 'china-accepted-state-v1', market: 'china', revision: 10,
    current: live, rollback: retained, pending: null,
    commit: {nonce: 'b'.repeat(32), intentSha256: 'a'.repeat(64), previousETag: '"previous"',
      previousStateSha256: '9'.repeat(64), acceptedAt: '2026-12-04T16:00:00.000Z'}}, '"before"');
  const accepted = observe({...structuredClone(previous.value), revision: 12}, '"after"');
  const candidate = {...structuredClone(common), runtimeSha: runtimes.latestRuntime, imageId: P.latestImage};
  const rawRollback = Buffer.from(JSON.stringify({version: 1, kind: 'china-host-rollback-v1', nonce: 'c'.repeat(32),
    release: runtimes.latestRuntime, pricingRuntimeSha: candidate.pricingRuntimeSha, generationId: P.generation,
    generationManifestSha256: P.manifest, privateGenerationReceiptSha256: candidate.receiptSha256,
    sourceDescriptorSha256: candidate.sourceDescriptorSha256, imageId: P.latestImage,
    previousAcceptedETag: previous.etag, previousAcceptedStateSha256: previous.sha256,
    rolledBackAt: '2026-12-04T17:08:00.000Z', retainedContainerId: '5'.repeat(64),
    retainedRuntimeSha: runtimes.current, retainedImageId: P.currentImage, retainedRunning: true, ingressRestored: true, candidateRemoved: true}));
  const intent = observe({version: 1, kind: 'china-publication-intent-v1', market: 'china', revision: 1,
    nonce: 'c'.repeat(32), owner: {runId: '47357902355', attempt: '1', revision: '1'.repeat(40)},
    createdAt: '2026-12-04T17:00:00.000Z', candidate, previous, transition: 'code-update', status: 'aborted',
    resolution: {kind: 'rolled_back', at: '2026-12-04T17:09:00.000Z', acceptedETag: accepted.etag,
      acceptedSha256: accepted.sha256, hostReceiptSha256: null,
      rollbackProof: {kind: 'china-rollback-proof-v1', hostRollbackBase64: rawRollback.toString('base64'), hostRollbackSha256: hash(rawRollback)}}}, '"intent"');
  return {accepted, intent, lease: absent()};
}
// Private host bytes cannot be fabricated. Only this in-memory test module maps
// three immutable proof hashes and runtime profiles to synthetic valid fixtures.
const sourceUrl = new URL('../scripts/catalog-next/korea-code99-image-cleanup-entry.mjs', import.meta.url);
const source = await fs.readFile(sourceUrl, 'utf8');
let fixtureSource = source;
for (const key of Object.keys(runtimes)) fixtureSource = fixtureSource.replaceAll(P[key], runtimes[key]);
const base = fixture();
for (const [real, synthetic] of [[P.currentReceiptSha256, base.accepted.value.current.proof.hostReceiptSha256],
  [P.rollbackReceiptSha256, base.accepted.value.rollback.proof.hostReceiptSha256],
  [P.latestRollbackSha256, base.intent.value.resolution.rollbackProof.hostRollbackSha256]]) fixtureSource = fixtureSource.replaceAll(real, synthetic);
fixtureSource = fixtureSource.replace(/from '(\.[^']+)'/g, (_match, relative) => `from '${new URL(relative, sourceUrl).href}'`)
  .replaceAll('import.meta.url', JSON.stringify(sourceUrl.href));
const controller = await import('data:text/javascript;base64,' + Buffer.from(fixtureSource).toString('base64'));
const Q = controller.KOREA_CODE99_IMAGE_CLEANUP, TARGET = controller.KOREA_CODE99_IMAGE_TARGET;
const identity = {planSha256: P.planSha256, inventoryReportSha256: P.inventoryReportSha256, containersPreserved: 4, otherImagesPreserved: 12};
const prepared = () => ({kind: 'korea-code99-image-prepared-v1', ...identity, imagesPlanned: 1, target: structuredClone(TARGET), diskFreeBytesBefore: 100});
const step = () => ({kind: 'korea-code99-image-removed-v1', ...identity, index: 0, imageId: TARGET.id,
  diskFreeBytesBefore: 100, diskFreeBytesAfter: 143, measuredFreeBytesChange: 43});
const result = () => ({kind: 'korea-code99-image-result-v1', ...identity, completed: true, imagesRemoved: [TARGET.id],
  diskFreeBytesBefore: 100, diskFreeBytesAfter: 143, measuredFreeBytesChange: 43, containersDeleted: 0, filesDeleted: 0,
  volumesDeleted: 0, acceptedStateWrites: 0, intentStateWrites: 0, liveRuntimeSha: Q.current, rollbackRuntimeSha: Q.rollback, generationId: P.generation});
const environment = {GITHUB_RUN_ID: '47399999999', GITHUB_RUN_ATTEMPT: '1'};
function harness({onCall, storageHook, start = '2026-12-04T18:00:00.000Z'} = {}) {
  const values = fixture(), writes = [], calls = [], reads = [], reports = []; let sequence = 0, tick = Date.parse(start), closed = 0;
  const storage = {async assertPrivateBucket() { return {verified: true}; },
    async read(name) { reads.push(name); if (storageHook) await storageHook({action: 'read', name, values, writes}); return structuredClone(values[name]); },
    async compareAndSwap(name, previous, value) {
      assert.equal(name, 'lease'); assert.equal(values[name].etag, previous.etag); assert.equal(values[name].sha256, previous.sha256);
      writes.push({name, value: structuredClone(value)}); values[name] = observe(structuredClone(value), '"lease-' + writes.length + '"');
      if (storageHook) await storageHook({action: 'write', name, values, writes});
    }};
  const session = {async call(payload) { calls.push(structuredClone(payload));
    if (onCall) { const value = await onCall({payload, index: sequence, values, writes, advance: ms => { tick += ms; }}); if (value !== undefined) { sequence++; return value; } }
    return [prepared, step, result][sequence++](); },
    async finish() {}, async close() { closed++; return true; }};
  const capabilities = {async verifyInvocation() { return {sourceSha: 'd'.repeat(40), approvedSourceSha: 'e'.repeat(40)}; },
    createStorage() { return storage; }, readSources() { return {host: 'reviewed host', policy: 'reviewed policy', python: 'reviewed collector'}; },
    async openSession() { return session; }, async writeReport(value) { reports.push(structuredClone(value)); }};
  return {values, writes, calls, reads, reports, session, capabilities, closed: () => closed,
    run: () => controller.runKoreaCode99ImageCleanup({environment, capabilities, now: () => new Date(tick).toISOString()})};
}

test('production cannot authorize synthetic private receipts; full resolved fixture uses actual shared validators', () => {
  const view = fixture(); assert.equal(inspectChinaPublicationState(view).status, 'resolved');
  controller.verifyKoreaCode99CleanupPublication(view);
  assert.throws(() => production.verifyKoreaCode99CleanupPublication(view), /korea_code99_image_cleanup_state/);
});
test('wrong accepted revision, receipt, latest candidate, rollback proof, pending and conflicting state refuse', () => {
  for (const mode of ['revision', 'receipt', 'candidate', 'proof', 'pending', 'conflict']) {
    const view = fixture();
    if (mode === 'revision') { view.accepted.value.revision++; view.accepted.sha256 = digest(view.accepted.value);
      view.intent.value.resolution.acceptedSha256 = view.accepted.sha256; view.intent.sha256 = digest(view.intent.value); }
    if (mode === 'receipt') { view.accepted.value.current.proof.hostReceiptSha256 = 'f'.repeat(64); view.accepted.sha256 = digest(view.accepted.value); }
    if (mode === 'candidate') { view.intent.value.candidate.imageId = TARGET.id; view.intent.sha256 = digest(view.intent.value); }
    if (mode === 'proof') { view.intent.value.resolution.rollbackProof.hostRollbackSha256 = 'f'.repeat(64); view.intent.sha256 = digest(view.intent.value); }
    if (mode === 'pending') { view.intent.value.status = 'pending'; view.intent.value.resolution = null; view.intent.sha256 = digest(view.intent.value); }
    if (mode === 'conflict') view.accepted.etag = '"different"';
    assert.throws(() => controller.verifyKoreaCode99CleanupPublication(view), /korea_code99_image_cleanup_|china_state_/, mode);
  }
});
test('real state lease CAS surrounds exactly prepare, one remove, finish and preserves all private records', async () => {
  const h = harness(), before = structuredClone(h.values), report = await h.run();
  assert.equal(report.completed, true); assert.equal(report.leaseRelease, 'released'); assert.equal(h.closed(), 1);
  assert.deepEqual(h.writes.map(row => [row.name, row.value.status]), [['lease', 'held'], ['lease', 'released']]);
  assert.equal(Date.parse(h.writes[0].value.expiresAt) - Date.parse(h.writes[0].value.acquiredAt), 15 * 60000);
  assert.equal(h.calls.length, 3); assert.equal(h.calls[1].action, 'remove'); assert.equal(h.calls[1].index, 0);
  assert.equal(h.calls[2].action, 'finish'); assert.deepEqual(h.calls[0].authority, h.calls[1].authority);
  assert.deepEqual(h.calls[1].authority, h.calls[2].authority);
  assert.deepEqual(h.values.accepted, before.accepted); assert.deepEqual(h.values.intent, before.intent);
  assert(h.reads.filter(name => name === 'accepted').length >= 5);
  assert(!JSON.stringify(report).includes('hostReceiptBase64')); assert(!JSON.stringify(report).includes(h.writes[0].value.nonce));
});
test('an existing unexpired lease prevents SSH and writes', async () => {
  const h = harness(); h.values.lease = observe({version: 1, kind: 'china-market-lease-v1', market: 'china', epoch: 1,
    owner: {runId: '9', attempt: '1', revision: 'f'.repeat(40)}, nonce: 'f'.repeat(32), status: 'held',
    acquiredAt: '2026-12-04T17:59:00.000Z', expiresAt: '2026-12-04T18:10:00.000Z', releasedAt: null}, '"held"');
  const report = await h.run(); assert.equal(report.status, 'lease_busy'); assert.equal(report.completed, false);
  assert.equal(h.calls.length, 0); assert.equal(h.writes.length, 0);
});
test('fresh state drift after prepare blocks removal and releases only its own lease', async () => {
  const h = harness({onCall({index, values}) { if (index === 0) values.intent.etag = '"changed"'; }});
  await assert.rejects(h.run(), /state_changed/); assert.equal(h.calls.length, 1); assert.equal(h.reports[0].leaseRelease, 'released');
  assert.equal(h.writes.length, 2); assert.equal(h.values.intent.etag, '"changed"');
});
test('unknown removal outcome is not retried and its lease remains held until expiry', async () => {
  const h = harness({onCall({index}) { if (index === 1) throw Error('untrusted transport secret'); }});
  await assert.rejects(h.run()); assert.equal(h.calls.length, 2); assert.equal(h.writes.length, 1);
  assert.equal(h.values.lease.value.status, 'held'); assert.equal(h.reports[0].leaseRelease, 'expires');
  assert.equal(h.reports[0].outcomeUncertain, true); assert(!JSON.stringify(h.reports).includes('untrusted'));
});
test('malformed prepare or altered target never grants deletion authority and preserves uncertain lease', async () => {
  for (const mode of ['target', 'extra', 'container', 'hash']) {
    const h = harness({onCall({index}) { if (index !== 0) return; const value = prepared();
      if (mode === 'target') value.target.id = P.latestImage;
      if (mode === 'extra') value.privateLeak = 'must not log';
      if (mode === 'container') value.containersPreserved = 3;
      if (mode === 'hash') value.planSha256 = 'f'.repeat(64); return value; }});
    await assert.rejects(h.run()); assert.equal(h.calls.length, 1); assert.equal(h.writes.length, 1);
    assert.equal(h.reports[0].leaseRelease, 'expires'); assert(!JSON.stringify(h.reports).includes('must not log'));
  }
});
test('known refusal is bounded and releases lease; uncertain failure retains it', async () => {
  for (const uncertain of [false, true]) {
    const h = harness({onCall({index}) { if (index === 1) return {kind: 'korea-code99-image-error-v1', phase: 'remove',
      imagesRemoved: 0, errorCode: 'china_host_docker_transport', uncertain, planSha256: P.planSha256, inventoryReportSha256: P.inventoryReportSha256}; }});
    await assert.rejects(h.run()); assert.equal(h.calls.length, 2);
    assert.equal(h.reports[0].leaseRelease, uncertain ? 'expires' : 'released');
    assert.equal(h.reports[0].hostFailure.errorCode, 'host_failed');
  }
});
test('lost CAS reply resolves by readback without retrying PUT; unconfirmed acquire is owned before release', async () => {
  for (const failedRead of [false, true]) {
    let failRead = false, failed = false;
    const h = harness({storageHook({action, writes}) {
      if (action === 'write' && writes.length === 1) { failRead = failedRead; throw Error('lost PUT reply'); }
      if (action === 'read' && failRead && !failed) { failed = true; throw Error('lost readback'); }
    }});
    if (failedRead) { await assert.rejects(h.run()); assert.equal(h.calls.length, 0); }
    else assert.equal((await h.run()).completed, true);
    assert.deepEqual(h.writes.map(row => row.value.status), ['held', 'released']);
    assert.equal(h.reports[0].leaseRelease, 'released');
  }
});
test('whole operation deadline blocks a second message; lease-only wrapper rejects other state capabilities', async () => {
  const h = harness({onCall({index, advance}) { if (index === 0) advance(P.operationMs + 1); }});
  await assert.rejects(h.run(), /deadline/); assert.equal(h.calls.length, 1);
  const wrapped = production.koreaCode99LeaseOnlyStorage({});
  assert.throws(() => wrapped.compareAndSwap('accepted', null, {}), /lease_write_scope/);
  assert.throws(() => wrapped.compareAndSwap('intent', null, {}), /lease_write_scope/);
  assert.throws(() => wrapped.read('generation'), /lease_read_scope/);
});
test('strict result, step and failure projections cannot conceal extra writes, IDs or private fields', () => {
  assert.deepEqual(controller.checkedKoreaCode99Step(step()), step());
  assert.deepEqual(controller.checkedKoreaCode99Result(result()), result());
  for (const key of ['containersDeleted', 'filesDeleted', 'volumesDeleted', 'acceptedStateWrites', 'intentStateWrites']) {
    const value = result(); value[key] = 1; assert.throws(() => controller.checkedKoreaCode99Result(value));
  }
  for (const mutate of [value => { value.imageId = P.latestImage; }, value => { value.index = 1; },
    value => { value.measuredFreeBytesChange++; }, value => { value.rawPrivate = 'not output'; }]) {
    const value = step(); mutate(value); assert.throws(() => controller.checkedKoreaCode99Step(value));
  }
  assert.throws(() => controller.checkedKoreaCode99Failure({kind: 'korea-code99-image-error-v1', phase: 'remove', imagesRemoved: 0,
    uncertain: false, errorCode: 'private-secret', planSha256: P.planSha256, inventoryReportSha256: P.inventoryReportSha256}, 'remove', 0));
});

function ciFetcher(mutate = () => {}, sha = 'e'.repeat(40)) {
  const requests = [];
  const fetcher = async (url, options) => {
    requests.push(url); assert.equal(options.redirect, 'error'); assert(options.signal);
    let value;
    if (url.includes('/workflows/')) {
      const workflow = '.github/workflows/' + new URL(url).pathname.split('/workflows/')[1].split('/')[0];
      value = {total_count: 1, workflow_runs: [{id: workflow.includes('korea') ? 100 : 200, head_sha: sha, path: workflow,
        repository: {id: 1289722938, full_name: P.repository}, head_repository: {id: 1289722938, full_name: P.repository},
        head_branch: 'main', event: 'push', run_attempt: 1, status: 'completed', conclusion: 'success'}]};
    } else {
      const id = Number(new URL(url).pathname.split('/runs/')[1].split('/')[0]);
      value = {total_count: 1, jobs: [{id: id + 1, run_id: id, run_attempt: 1, head_sha: sha, name: 'verify',
        status: 'completed', conclusion: 'success', started_at: '2026-12-04T18:00:00Z', completed_at: '2026-12-04T18:01:00Z'}]};
    }
    mutate(value); return new Response(JSON.stringify(value), {status: 200});
  };
  return {fetcher, requests, sha};
}
test('both exact-source native CIs and successful verify jobs are required', async () => {
  const f = ciFetcher(), rows = await production.verifyKoreaCode99CleanupCi(f.sha, {environment: {GITHUB_TOKEN: 'offline'}, fetcher: f.fetcher});
  assert.equal(rows.length, 2); assert.equal(f.requests.length, 4);
  assert(rows.some(row => row.workflow.endsWith('catalog-next-korea-ci.yml')));
  assert(rows.some(row => row.workflow.endsWith('verify-china-photo-code.yml')));
  for (const mutate of [value => { if (value.workflow_runs) value.workflow_runs[0].conclusion = 'failure'; },
    value => { if (value.workflow_runs) value.workflow_runs[0].head_sha = 'f'.repeat(40); },
    value => { if (value.workflow_runs) value.workflow_runs[0].run_attempt = 2; },
    value => { if (value.workflow_runs) value.total_count = 2; },
    value => { if (value.jobs) value.jobs[0].name = 'unrelated'; }]) {
    const bad = ciFetcher(mutate); await assert.rejects(production.verifyKoreaCode99CleanupCi(bad.sha,
      {environment: {GITHUB_TOKEN: 'offline'}, fetcher: bad.fetcher}), /cleanup_ci/);
  }
});
test('actual checked-in Python emits the exact fixed plan and passes focused host refusal tests offline', () => {
  const raw = execFileSync('/usr/bin/python3', ['-I', '-B', P.python, '--verify-targets'], {cwd: ROOT, encoding: 'utf8', timeout: 10000});
  assert.deepEqual(JSON.parse(raw), {imagesPlanned: 1, planSha256: P.planSha256, inventoryReportSha256: P.inventoryReportSha256,
    hostSourceSha256: P.hostSha256, policySourceSha256: P.policySha256});
  execFileSync('/usr/bin/python3', ['-I', '-B', 'tests/catalog-next-korea-code99-image-cleanup.test.py'],
    {cwd: ROOT, encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe']});
});
test('all fixed source hashes match the independently reviewed host plan', async () => {
  for (const key of ['python', 'host', 'policy', 'state', 'markerVerifier', 'knownHosts'])
    assert.equal(hash(await fixtureSourceBytes(P[key])), P[key + 'Sha256'], key);
});
test('workflow shares release concurrency and checks Python, Node and native CI before production credentials', async () => {
  const workflow = await fs.readFile(path.join(ROOT, P.workflow), 'utf8');
  assert(workflow.includes('paths: [' + P.marker + ']')); assert(!/workflow_dispatch:|schedule:|inputs:/.test(workflow));
  assert.match(workflow, /group: catalog-next-china\n  cancel-in-progress: false\n  queue: max/);
  assert.match(workflow, /actions: read/); assert.match(workflow, /timeout-minutes: 12/);
  const credentials = workflow.indexOf('SSH_PRIVATE_KEY:');
  assert(workflow.indexOf('python3 -I -B tests/catalog-next-korea-code99-image-cleanup.test.py') < credentials);
  assert(workflow.indexOf('node --test tests/catalog-next-korea-code99-image-cleanup.test.mjs') < credentials);
  assert(workflow.indexOf('korea-code99-image-cleanup-entry.mjs --verify') < credentials);
  assert(!/docker build|workflow_dispatch|contents: write/.test(workflow));
});
test('wrong native job or event is refused before source, credentials and GitHub access', async () => {
  for (const invalid of [{}, {GITHUB_ACTIONS: 'true', GITHUB_JOB: 'other'},
    {GITHUB_ACTIONS: 'true', GITHUB_JOB: 'cleanup', GITHUB_EVENT_NAME: 'workflow_dispatch'}])
    await assert.rejects(production.verifyKoreaCode99CleanupInvocation({environment: invalid, fetcher() { assert.fail(); }}), /invocation/);
});
test('real Git marker-only invocation verifies historical bytes and native CI; dirty, non-marker and successor sources refuse', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'code99-invocation-test-'));
  const git = args => execFileSync('/usr/bin/git', ['-c', 'user.name=Offline test', '-c', 'user.email=offline@example.invalid', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000,
      env: {PATH: '/usr/bin:/bin', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1'}}).trim();
  try {
    const files = [...['python', 'host', 'policy', 'state', 'markerVerifier', 'knownHosts'].map(key => P[key]), P.workflow,
      'scripts/catalog-next/korea-code99-image-cleanup-entry.mjs', 'tests/catalog-next-korea-code99-image-cleanup.test.mjs',
      'tests/catalog-next-korea-code99-image-cleanup.test.py'];
    for (const file of files) { await fs.mkdir(path.dirname(path.join(root, file)), {recursive: true}); await fs.writeFile(path.join(root, file), await fixtureSourceBytes(file)); }
    git(['init', '-q', '-b', 'main']); git(['add', '--', ...files]); git(['commit', '-qm', 'Reviewed implementation']);
    const parent = git(['rev-parse', 'HEAD']);
    await fs.mkdir(path.dirname(path.join(root, P.marker)), {recursive: true});
    await fs.writeFile(path.join(root, P.marker), JSON.stringify({version: 1, operation: P.operation, approvedSourceSha: parent}) + '\n');
    git(['add', '--', P.marker]); git(['commit', '-qm', 'Exact marker']);
    const head = git(['rev-parse', 'HEAD']), eventPath = path.join(root, 'offline-push.json');
    await fs.writeFile(eventPath, JSON.stringify({before: parent, after: head, ref: 'refs/heads/main', created: false, deleted: false, forced: false}));
    const env = {...environment, GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: P.repository, GITHUB_REPOSITORY_ID: P.repositoryId,
      GITHUB_REF: 'refs/heads/main', GITHUB_WORKFLOW_REF: P.repository + '/' + P.workflow + '@refs/heads/main',
      GITHUB_JOB: 'cleanup', GITHUB_EVENT_NAME: 'push', GITHUB_SHA: head, GITHUB_EVENT_PATH: eventPath, GITHUB_TOKEN: 'offline'};
    const ci = ciFetcher(() => {}, parent);
    const invocation = await production.verifyKoreaCode99CleanupInvocation({root, environment: env, fetcher: ci.fetcher});
    assert.equal(invocation.sourceSha, head); assert.equal(invocation.approvedSourceSha, parent); assert.equal(ci.requests.length, 4);
    await fs.appendFile(path.join(root, P.python), '\n# unreviewed\n');
    await assert.rejects(production.verifyKoreaCode99CleanupInvocation({root, environment: env, fetcher() { assert.fail(); }}), /source/);
    await fs.copyFile(path.join(ROOT, P.python), path.join(root, P.python));
    await fs.writeFile(path.join(root, 'extra.txt'), 'unreviewed'); git(['add', '--', 'extra.txt']);
    git(['commit', '--amend', '--no-edit', '-q']);
    const changedHead = git(['rev-parse', 'HEAD']);
    await fs.writeFile(eventPath, JSON.stringify({before: parent, after: changedHead, ref: 'refs/heads/main', created: false, deleted: false, forced: false}));
    await assert.rejects(production.verifyKoreaCode99CleanupInvocation({root, environment: {...env, GITHUB_SHA: changedHead},
      fetcher() { assert.fail(); }}), /marker_only_diff/);
    for (const key of ['host', 'state']) {
      const successor = await fs.readFile(path.join(ROOT, P[key]));
      assert.notEqual(hash(successor), P[key + 'Sha256'], 'current successor ' + key);
      await fs.writeFile(path.join(root, P[key]), successor);
      git(['add', '--', P[key]]); git(['commit', '-qm', 'Unreviewed successor dependency']);
      const successorParent = git(['rev-parse', 'HEAD']);
      await fs.writeFile(path.join(root, P.marker), JSON.stringify({version: 1, operation: P.operation, approvedSourceSha: successorParent}) + '\n');
      git(['add', '--', P.marker]); git(['commit', '-qm', 'Marker cannot authorize successor source']);
      const successorHead = git(['rev-parse', 'HEAD']);
      await fs.writeFile(eventPath, JSON.stringify({before: successorParent, after: successorHead, ref: 'refs/heads/main', created: false, deleted: false, forced: false}));
      await assert.rejects(production.verifyKoreaCode99CleanupInvocation({root, environment: {...env, GITHUB_SHA: successorHead},
        fetcher() { assert.fail('source refusal must precede GitHub access'); }}), /korea_code99_image_cleanup_source$/);
      await fs.writeFile(path.join(root, P[key]), await fixtureSourceBytes(P[key]));
      git(['add', '--', P[key]]); git(['commit', '-qm', 'Restore reviewed historical dependency']);
    }
  } finally { await fs.rm(root, {recursive: true, force: true}); }
});
test('bounded SSH protocol uses the pinned host, strips environment and rejects extra reply data', async () => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'code99-channel-test-'));
  let launch, child, writes = 0;
  const spawnProcess = (...args) => {
    launch = args; child = new EventEmitter(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
    child.kill = signal => { queueMicrotask(() => child.emit('close', 0, signal)); return true; };
    child.stdin = new Writable({write(bytes, _encoding, callback) { writes++; callback();
      queueMicrotask(() => child.stdout.write(JSON.stringify({reply: writes}) + '\n')); },
    final(callback) { callback(); queueMicrotask(() => child.emit('close', 0, null)); }});
    return child;
  };
  try {
    const session = await production.openKoreaCode99CleanupSession({root: ROOT,
      environment: {SSH_PRIVATE_KEY: 'offline-key', RUNNER_TEMP: temporary, OTHER_SECRET: 'do not forward'},
      source: {python: 'print("offline")'}, spawnProcess});
    assert.equal(launch[0], '/usr/bin/ssh'); assert(launch[1].includes('root@151.248.113.177'));
    assert.deepEqual(launch[2].env, {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'});
    assert.deepEqual(await session.call({safe: true}), {reply: 1});
    child.stdout.write('unexpected extra line\n');
    await assert.rejects(session.call({safe: true}), /transport/);
    assert.equal(await session.close(), true);
    assert.deepEqual(await fs.readdir(temporary), []);
  } finally { await fs.rm(temporary, {recursive: true, force: true}); }
});

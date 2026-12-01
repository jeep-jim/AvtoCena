import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createChinaState, inspectChinaPublicationState} from '../scripts/catalog-next/china-state.mjs';
import {EXACT, checkedTargetView, checkedAcceptedOutcome, reconcileExact, publicHealth,
  readAcceptedHostOutcome, verifyInvocation, safeError} from '../scripts/catalog-next/reconcile-accepted-code-46569675646.mjs';
import {selectionAcceptanceEvidence} from './helpers/selection-state-acceptance-fixture.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const copy = value => structuredClone(value);
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const digest = value => hash(JSON.stringify(ordered(value)));
const empty = () => ({found: false, etag: null, sha256: null, value: null});
const recoveryOwner = {runId: '9999999', attempt: '1', revision: 'f'.repeat(40)};
// Unmodified, already public GitHub release83 artifact; separately privacy-reviewed.
// No production host receipt or private browser-details file is in this fixture.
const publicLiveBytes = await readFile(new URL('./fixtures/catalog-next/japan-live-release83.json', import.meta.url));
assert.equal(publicLiveBytes.length, 115921);
assert.equal(hash(publicLiveBytes), EXACT.liveReportSha256);
const publicLive = JSON.parse(publicLiveBytes);

function memoryStore() {
  const values = new Map(), writes = []; let sequence = 0;
  const control = {failFinalize: false, beforeWrite: null};
  const storage = {writes, control,
    async read(name) { return copy(values.get(name) ?? empty()); },
    force(name, value) { values.set(name, {found: true, etag: '"accepted83-test-' + ++sequence + '"', sha256: digest(value), value: copy(value)}); },
    async compareAndSwap(name, previous, value) {
      if (control.beforeWrite) await control.beforeWrite(name, previous, value);
      const actual = await storage.read(name);
      assert.equal(actual.etag, previous.etag, 'exact observed ETag is mandatory');
      assert.equal(actual.sha256, previous.sha256, 'exact observed digest is mandatory');
      if (control.failFinalize && name === 'intent' && value.status === 'committed') throw Error('synthetic interrupted finalization');
      storage.force(name, value); writes.push({name, previous: copy(previous), value: copy(value)});
    }};
  return storage;
}
function reference(old = false) {
  return {market: 'china', generationId: old ? 'gen_china_45349439965_1' : EXACT.generationId,
    owner: {runId: old ? '45349439965' : '46238032535', attempt: '1', revision: '1'.repeat(40)},
    receiptSha256: hash('synthetic-private-generation-receipt:' + old), sourceDescriptorSha256: hash('synthetic-source-descriptor:' + old),
    generationManifestSha256: old ? hash('synthetic-older-manifest') : EXACT.manifestSha256,
    sourceCursor: old ? 100 : EXACT.sourceCursor, sourceObservedAt: EXACT.sourceObservedAt,
    runtimeSha: old ? 'd203af11272e75009a5e8bed3baae5bbb89502a9' : EXACT.previousRuntime,
    pricingRuntimeSha: EXACT.pricingRuntimeSha,
    imageId: old ? 'sha256:09a2712389370bfd1afae7456cf24b31fa313ee1d206203532d64fc5157ac822' : EXACT.previousImage};
}
function acceptedOutcome(intent, change = () => {}) {
  const saved = intent.value, ref = saved.candidate;
  const timing = {timingPolicy: 'japan-functional-observed-timing-v1', speedGateRequired: false, speedPassed: null, timingObserved: true};
  const details = {version: 1, kind: 'japan-code-browser-details-v1', release: EXACT.runtimeSha, nonce: EXACT.nonce,
    passed: true, generationManifestSha256: EXACT.manifestSha256, precedingSpeedReportSha256: EXACT.liveReportSha256,
    countAcceptance: 'japan-source-count-v1', ...timing, retainedChinaOraclePassed: true, unrelatedBrowserBenchmarksExecuted: false,
    oracleSha256: publicLive.oracleSha256, japanReportBase64: publicLiveBytes.toString('base64'), japanReportSha256: EXACT.liveReportSha256};
  const receipt = {version: 1, kind: 'china-host-acceptance-v1', release: ref.runtimeSha, pricingRuntimeSha: ref.pricingRuntimeSha,
    generationId: ref.generationId, generationManifestSha256: ref.generationManifestSha256,
    privateGenerationReceiptSha256: ref.receiptSha256, sourceDescriptorSha256: ref.sourceDescriptorSha256,
    sourceCursor: ref.sourceCursor, sourceObservedAt: ref.sourceObservedAt, imageId: ref.imageId, nonce: EXACT.nonce,
    acceptedAt: '2026-12-01T04:07:42.000Z', retainedContainerId: hash('synthetic-retained-container'),
    transition: 'code-update', codeScope: 'catalog-japan-stability-v1', acceptancePolicy: timing.timingPolicy,
    countAcceptance: 'japan-source-count-v1', previousAcceptedETag: saved.previous.etag,
    previousAcceptedStateSha256: saved.previous.sha256, retainedRuntimeSha: EXACT.previousRuntime, retainedImageId: EXACT.previousImage};
  change({receipt, details});
  const browserDetailsBytes = Buffer.from(JSON.stringify(details));
  receipt.browser = {release: ref.runtimeSha, nonce: receipt.nonce, passed: true, functionalPassed: true,
    ...timing, countAcceptance: 'japan-source-count-v1', speedReportSha256: EXACT.liveReportSha256,
    detailsReportSha256: hash(browserDetailsBytes), reportSha256: hash(Buffer.concat([publicLiveBytes, browserDetailsBytes]))};
  const raw = Buffer.from(JSON.stringify(receipt));
  return {status: 'accepted', hostReceiptBase64: raw.toString('base64'), hostReceiptSha256: hash(raw),
    browserSpeedBase64: publicLiveBytes.toString('base64'), browserDetailsBase64: browserDetailsBytes.toString('base64')};
}
async function fixture({status = 'reserved'} = {}) {
  const storage = memoryStore(); let clock = '2026-12-01T03:30:00.000Z';
  const now = () => clock, state = createChinaState({storage, now});
  let previous = {accepted: empty(), intent: empty()};
  for (const [old, nonce] of [[true, '1'.repeat(32)], [false, '2'.repeat(32)]]) {
    const candidate = reference(old), lease = await state.acquireLease({previous: await state.read('lease'),
      owner: candidate.owner, nonce, expiresAt: '2026-12-01T05:00:00.000Z'});
    const staged = await state.reserve({lease, previous: previous.accepted, previousIntent: previous.intent, candidate});
    const evidence = selectionAcceptanceEvidence(candidate, nonce, undefined, ({receipt}) => { receipt.acceptedAt = clock; });
    previous = await state.commit({lease, ...staged, evidence}); await state.releaseLease({lease});
  }
  clock = '2026-12-01T03:51:08.000Z';
  const originalLease = await state.acquireLease({previous: await state.read('lease'),
    owner: {runId: EXACT.runId, attempt: EXACT.attempt, revision: EXACT.controllerSha}, nonce: EXACT.nonce,
    expiresAt: '2026-12-01T04:20:00.000Z'});
  const {proof, ...data} = previous.accepted.value.current;
  const staged = await state.reserve({lease: originalLease, previous: previous.accepted, previousIntent: previous.intent,
    candidate: {...data, runtimeSha: EXACT.runtimeSha, imageId: EXACT.imageId}, transition: 'code-update'});
  const outcome = acceptedOutcome(staged.intent), evidence = checkedAcceptedOutcome(outcome, staged.intent);
  if (status !== 'reserved') {
    storage.control.failFinalize = status === 'accepted_needs_finalization';
    const operation = state.commit({lease: originalLease, ...staged, evidence});
    if (storage.control.failFinalize) await assert.rejects(operation, /write_not_committed/); else await operation;
    storage.control.failFinalize = false;
  }
  await state.releaseLease({lease: originalLease}); clock = '2026-12-01T04:30:00.000Z'; storage.writes.length = 0;
  const calls = [], observations = [];
  const args = {state, now, owner: recoveryOwner,
    readHostOutcome: async () => { calls.push('recover'); return outcome; },
    health: async () => { calls.push('health'); return {status: 200, runtimeSha: EXACT.runtimeSha, calculationVersion: EXACT.calculationVersion}; },
    onProgress: (phase, value) => observations.push({phase, ...value})};
  return {storage, state, previous, staged, outcome, evidence, args, calls, observations,
    pair: async () => ({accepted: await state.read('accepted'), intent: await state.read('intent')})};
}

test('original83 reserved acceptance commits exact existing candidate and retained generation with real state CAS', async () => {
  const f = await fixture(); assert.equal(checkedTargetView(await f.pair()), 'reserved');
  const result = await reconcileExact(f.args), final = await f.pair();
  assert.equal(result.status, 'resolved'); assert.equal(result.leaseReleased, true);
  assert.equal(inspectChinaPublicationState(final).status, 'resolved');
  assert.deepEqual(final.accepted.value.rollback, f.previous.accepted.value.current);
  const {proof, ...candidate} = final.accepted.value.current;
  assert.deepEqual(candidate, f.staged.intent.value.candidate);
  assert.equal(proof.hostReceiptBase64, f.outcome.hostReceiptBase64);
  assert.equal(final.intent.value.owner.revision, EXACT.controllerSha);
  assert.equal(final.intent.value.nonce, EXACT.nonce);
  assert.deepEqual(f.storage.writes.map(row => row.name), ['lease', 'accepted', 'intent', 'lease']);
  assert.equal(f.calls.filter(x => x === 'recover').length, 1);
  assert.equal(f.calls.filter(x => x === 'health').length, 3);
  assert.equal(result.newPublicationCreated, false); assert.equal(result.newIntentCreated, false);
  assert.equal(result.hostMutations, 0); assert.equal(result.sourceRequests, 0);
});

test('accepted_needs_finalization validates the same real evidence and writes only existing intent and lease', async () => {
  const f = await fixture({status: 'accepted_needs_finalization'}), initial = await f.pair();
  assert.equal(checkedTargetView(initial), 'accepted_needs_finalization');
  const result = await reconcileExact(f.args), final = await f.pair();
  assert.equal(result.acceptedStateWrites, 0); assert.equal(result.intentStateWrites, 1);
  assert.deepEqual(final.accepted, initial.accepted);
  assert.deepEqual(f.storage.writes.map(row => row.name), ['lease', 'intent', 'lease']);
});

test('already committed exact83 verifies authenticated outcome again and is a no-write operation', async () => {
  const f = await fixture({status: 'resolved'}), initial = await f.pair();
  const result = await reconcileExact(f.args);
  assert.equal(result.status, 'already_resolved'); assert.equal(result.leaseAcquired, false);
  assert.deepEqual(await f.pair(), initial); assert.deepEqual(f.storage.writes, []);
  assert.equal(f.calls.filter(x => x === 'recover').length, 1);
  f.args.readHostOutcome = async () => acceptedOutcome(f.staged.intent, ({receipt}) => { receipt.acceptedAt = '2026-12-01T04:07:43.000Z'; });
  await assert.rejects(reconcileExact(f.args), /stored_proof_changed/);
  assert.deepEqual(f.storage.writes, []);
});

test('pending, rollback, missing or extra host outcome cannot write accepted or intent state', async () => {
  for (const outcome of [{status: 'pending'}, {status: 'rolled_back'}, null, {status: 'accepted', invented: true}]) {
    const f = await fixture(), initial = await f.pair(); f.args.readHostOutcome = async () => outcome;
    await assert.rejects(reconcileExact(f.args), /host_outcome/);
    assert.deepEqual(await f.pair(), initial);
    assert.deepEqual(f.storage.writes.map(row => row.name), ['lease', 'lease']);
  }
});

test('real host receipt hash, original public report bytes and every exact predecessor binding are mandatory', async () => {
  const f = await fixture();
  assert.throws(() => checkedAcceptedOutcome({...f.outcome, hostReceiptSha256: '0'.repeat(64)}, f.staged.intent), /host_proof_hash/);
  assert.throws(() => checkedAcceptedOutcome({...f.outcome, browserSpeedBase64: Buffer.from('{}').toString('base64')}, f.staged.intent), /original_live_report/);
  assert.throws(() => checkedAcceptedOutcome({...f.outcome, browserDetailsBase64: Buffer.from('{}').toString('base64')}, f.staged.intent), /report_hashes/);
  for (const [key, value] of [['nonce', 'a'.repeat(32)], ['release', 'a'.repeat(40)], ['imageId', 'sha256:' + 'a'.repeat(64)],
    ['generationManifestSha256', 'a'.repeat(64)], ['retainedRuntimeSha', 'a'.repeat(40)], ['retainedImageId', 'sha256:' + 'a'.repeat(64)],
    ['previousAcceptedETag', '"different"'], ['previousAcceptedStateSha256', 'a'.repeat(64)]]) {
    const bad = acceptedOutcome(f.staged.intent, ({receipt}) => { receipt[key] = value; });
    assert.throws(() => checkedAcceptedOutcome(bad, f.staged.intent), /china_(?:state|exact_accepted_reconcile)_/);
  }
  assert.deepEqual(f.storage.writes, []);
});

test('private details stay genuine and cannot replace original live, calculator scope or retained oracle evidence', async () => {
  const f = await fixture();
  for (const [key, value] of [['passed', false], ['nonce', 'a'.repeat(32)], ['retainedChinaOraclePassed', false],
    ['unrelatedBrowserBenchmarksExecuted', true], ['oracleSha256', 'a'.repeat(64)], ['japanReportBase64', 'e30=']]) {
    assert.throws(() => checkedAcceptedOutcome(acceptedOutcome(f.staged.intent, ({details}) => { details[key] = value; }), f.staged.intent), /browser_binding/);
  }
});

test('original owner, attempt, revision, candidate data or saved previous pair mismatch refuses before a lease write', async () => {
  for (const mutate of [v => { v.owner.runId = '555'; }, v => { v.owner.attempt = '2'; },
    v => { v.owner.revision = 'a'.repeat(40); }, v => { v.nonce = 'a'.repeat(32); },
    v => { v.candidate.imageId = 'sha256:' + 'a'.repeat(64); }, v => { v.candidate.sourceCursor++; }]) {
    const f = await fixture(), changed = copy(f.staged.intent.value); mutate(changed); f.storage.force('intent', changed);
    await assert.rejects(reconcileExact(f.args), /china_(?:state|exact_accepted_reconcile)_/);
    assert.deepEqual(f.storage.writes, []);
  }
  const f = await fixture(); f.storage.force('accepted', {...f.staged.reservation.value, rollback: null});
  await assert.rejects(reconcileExact(f.args), /unrecoverable_state/); assert.deepEqual(f.storage.writes, []);
});

test('active lease and public R6c or changed calculator refuse before any state write', async () => {
  const busy = await fixture(), free = await busy.state.read('lease');
  busy.storage.force('lease', {...free.value, status: 'held', releasedAt: null, expiresAt: '2026-12-01T05:00:00.000Z'});
  await assert.rejects(reconcileExact(busy.args), /lease_busy/); assert.deepEqual(busy.storage.writes, []);
  for (const change of [{runtimeSha: EXACT.previousRuntime}, {calculationVersion: 'a'.repeat(64)}]) {
    const f = await fixture(); f.args.health = async () => ({status: 200, runtimeSha: EXACT.runtimeSha, calculationVersion: EXACT.calculationVersion, ...change});
    await assert.rejects(reconcileExact(f.args), /public_identity/); assert.deepEqual(f.storage.writes, []);
  }
});

test('state or lease race during authenticated recover never overwrites the competing observation', async () => {
  const changed = await fixture();
  changed.args.readHostOutcome = async () => { changed.storage.force('accepted', {...changed.staged.reservation.value, revision: 876}); return changed.outcome; };
  await assert.rejects(reconcileExact(changed.args), /state_changed/);
  assert.equal((await changed.state.read('accepted')).value.revision, 876);
  assert.deepEqual(changed.storage.writes.map(row => row.name), ['lease', 'lease']);
  const lost = await fixture();
  lost.args.readHostOutcome = async () => { const lease = await lost.state.read('lease');
    lost.storage.force('lease', {...lease.value, nonce: 'e'.repeat(32)}); return lost.outcome; };
  await assert.rejects(reconcileExact(lost.args), error => error.message.endsWith('lease_lost') && error.reconciliation.leaseReleasePending === true);
  assert.equal((await lost.state.read('lease')).value.nonce, 'e'.repeat(32));
  assert.deepEqual(lost.storage.writes.map(row => row.name), ['lease']);
});

test('a conflicting accepted CAS fails closed; no retry creates an alternative intent', async () => {
  const f = await fixture();
  f.storage.control.beforeWrite = async (name, previous) => { if (name === 'accepted') f.storage.force('accepted', {...previous.value, revision: 901}); };
  await assert.rejects(reconcileExact(f.args), /china_state_conflict/);
  assert.equal((await f.state.read('accepted')).value.revision, 901);
  assert.deepEqual(f.storage.writes.map(row => row.name), ['lease', 'lease']);
});

test('lease-acquisition CAS race cannot reach the host or release another owner lease', async () => {
  const f = await fixture();
  f.storage.control.beforeWrite = async (name, previous, value) => {
    if (name === 'lease' && value.status === 'held') f.storage.force('lease', {...value, nonce: 'd'.repeat(32)});
  };
  await assert.rejects(reconcileExact(f.args), /china_state_conflict/);
  assert.equal((await f.state.read('lease')).value.nonce, 'd'.repeat(32));
  assert.equal(f.calls.includes('recover'), false); assert.deepEqual(f.storage.writes, []);
});

test('already-resolved no-op still refuses a lease race and final health failure', async () => {
  const f = await fixture({status: 'resolved'});
  f.args.readHostOutcome = async () => { const free = await f.state.read('lease');
    f.storage.force('lease', {...free.value, epoch: free.value.epoch + 1}); return f.outcome; };
  await assert.rejects(reconcileExact(f.args), /lease_lost/); assert.deepEqual(f.storage.writes, []);
  const other = await fixture({status: 'resolved'}); let reads = 0;
  other.args.health = async () => ({status: 200, runtimeSha: ++reads === 3 ? EXACT.previousRuntime : EXACT.runtimeSha,
    calculationVersion: EXACT.calculationVersion});
  await assert.rejects(reconcileExact(other.args), /public_identity/); assert.deepEqual(other.storage.writes, []);
});

test('unconfirmed owned lease release cannot be reported as a completed reconciliation', async () => {
  const f = await fixture();
  f.storage.control.beforeWrite = async (name, previous, value) => {
    if (name === 'lease' && value.status === 'released') throw Error('synthetic release transport failure');
  };
  await assert.rejects(reconcileExact(f.args), error => error.message.endsWith('lease_release_unconfirmed')
    && error.reconciliation.leaseReleased === false && error.reconciliation.leaseReleasePending === true);
  assert.equal(checkedTargetView(await f.pair()), 'resolved');
  assert.equal((await f.state.read('lease')).value.status, 'held');
});

test('interrupted finalization can be resumed from exact committed accepted bytes, without another accepted write', async () => {
  const f = await fixture(); f.storage.control.failFinalize = true;
  await assert.rejects(reconcileExact(f.args), /write_not_committed/);
  assert.equal(checkedTargetView(await f.pair()), 'accepted_needs_finalization');
  f.storage.control.failFinalize = false; f.storage.writes.length = 0;
  assert.equal((await reconcileExact(f.args)).status, 'resolved');
  assert.deepEqual(f.storage.writes.map(row => row.name), ['lease', 'intent', 'lease']);
});

test('public health is a bounded no-redirect R5 read, including service and unchanged calculation identity', async () => {
  const good = {ok: true, service: 'avtocena-web', catalogProjectionParts: 'scoped-v1', releaseSha: EXACT.runtimeSha, calculationVersion: EXACT.calculationVersion};
  assert.equal((await publicHealth(async (url, options) => { assert.equal(url, 'https://avtocena.com/api/health');
    assert.equal(options.redirect, 'error'); assert.equal(options.cache, 'no-store'); return new Response(JSON.stringify(good)); })).runtimeSha, EXACT.runtimeSha);
  await assert.rejects(publicHealth(async () => new Response(JSON.stringify({...good, releaseSha: EXACT.previousRuntime}))), /public_identity/);
  await assert.rejects(publicHealth(async () => new Response(JSON.stringify({...good, service: 'unrelated'}))), /public_service/);
  await assert.rejects(publicHealth(async () => new Response('x'.repeat(65537))), /public_health_bound/);
  await assert.rejects(publicHealth(async () => { const response = new Response(JSON.stringify(good));
    Object.defineProperty(response, 'url', {value: 'https://other.invalid/api/health'}); return response; }), /public_health/);
});

test('authenticated transport performs only exact recover and verified read-only close', async () => {
  const f = await fixture(), calls = [];
  const session = {async call(method, params) { calls.push({method, params}); return f.outcome; },
    async close() { calls.push({method: 'close'}); return {closed: true, readOnly: true}; }};
  assert.equal(await readAcceptedHostOutcome(session), f.outcome);
  assert.deepEqual(calls, [{method: 'recover', params: {runtimeSha: EXACT.runtimeSha, nonce: EXACT.nonce}}, {method: 'close'}]);
  await assert.rejects(readAcceptedHostOutcome({...session, close: async () => ({closed: true, readOnly: false})}), /host_not_read_only/);
});

test('bounded summaries never disclose raw host receipts or private browser details', async () => {
  const f = await fixture(), result = await reconcileExact(f.args), output = JSON.stringify({result, observations: f.observations});
  assert.equal(output.includes(f.outcome.hostReceiptBase64), false);
  assert.equal(output.includes(f.outcome.browserDetailsBase64), false);
  assert.equal(output.includes('hostReceiptBase64'), false); assert.equal(output.includes('browserDetailsBase64'), false);
  assert.ok(output.includes(f.outcome.hostReceiptSha256)); assert.ok(output.includes(EXACT.liveReportSha256));
  const fail = await fixture(); fail.args.readHostOutcome = async () => { throw Error('private credential or URL must not escape'); };
  await assert.rejects(reconcileExact(fail.args), error => error.message === 'china_exact_accepted_reconcile_unverified');
});

test('error projection accepts only finite known codes and never executes getters or Proxy traps', async () => {
  const generic = 'china_exact_accepted_reconcile_unverified'; let accesses = 0;
  const accessor = Object.defineProperty({}, 'message', {get() { accesses++; return 'china_state_conflict'; }});
  const proxy = new Proxy(Error('china_state_conflict'), {
    get() { accesses++; throw Error('unexpected getter'); },
    getOwnPropertyDescriptor() { accesses++; throw Error('unexpected descriptor trap'); },
    getPrototypeOf() { accesses++; throw Error('unexpected prototype trap'); },
  });
  for (const error of [Error('china_state_secret_canary'), Error('china_host_secret_canary'),
    Error('readonly_invocation_secret_canary'), accessor, proxy, {message: {toString() { accesses++; return 'china_state_conflict'; }}}])
    assert.equal(safeError(error), generic);
  assert.equal(safeError(Error('china_state_conflict')), 'china_state_conflict');
  assert.equal(safeError(Error('china_exact_accepted_reconcile_host_proof_hash')), 'china_exact_accepted_reconcile_host_proof_hash');
  for (const error of [accessor, proxy, Error('china_state_secret_canary')]) {
    const f = await fixture(); f.args.readHostOutcome = async () => { throw error; };
    await assert.rejects(reconcileExact(f.args), actual => actual.message === generic);
    assert.deepEqual(f.storage.writes.map(row => row.name), ['lease', 'lease']);
  }
  assert.equal(accesses, 0);
});

test('new operational entry is marker-only, serialized, credential-free before contracts and cannot invoke publication or cleanup', async () => {
  const source = await readFile(new URL('../scripts/catalog-next/reconcile-accepted-code-46569675646.mjs', import.meta.url), 'utf8');
  const workflow = await readFile(new URL('../.github/workflows/china-reconcile-accepted-code-46569675646.yml', import.meta.url), 'utf8');
  assert.deepEqual([...source.matchAll(/session\.call\('([^']+)'/g)].map(m => m[1]), ['recover']);
  for (const forbidden of ['state.reserve(', 'state.reserveSavedIntent(', 'state.abortReserved(', 'state.finalizeRollback(',
    'state.abandonUnreserved(', 'runCodeCycle(', 'stageCodeRelease(', 'retireHost(', 'session.call(\'init\'', 'session.call(\'switch\''])
    assert.equal(source.includes(forbidden), false, forbidden);
  assert.match(source, /verifyReadonlyInvocation\(\{root: ROOT/);
  assert.match(source, /operation: 'reconcile-exact-accepted-code-46569675646'/);
  assert.match(workflow, /paths: \[\.github\/market-runs\/china-reconcile-accepted-code-46569675646\.json\]/);
  assert.match(workflow, /group: catalog-next-china\n  cancel-in-progress: false\n  queue: max/);
  assert.match(workflow, /environment: regcloud-staging/); assert.match(workflow, /persist-credentials: false/);
  assert.match(workflow, /node-version: '24\.22\.3'/); assert.match(workflow, /github\.run_attempt == '1'/);
  assert.ok(workflow.indexOf('without credentials') < workflow.indexOf('SSH_PRIVATE_KEY:'));
  assert.equal(workflow.includes('workflow_dispatch:'), false);
  assert.equal(workflow.includes('catalog-next/china-photo-release.json'), false);
  assert.throws(() => verifyInvocation({GITHUB_EVENT_NAME: 'workflow_dispatch'}), /workflow/);
  assert.throws(() => verifyInvocation({GITHUB_EVENT_NAME: 'push', GITHUB_WORKFLOW_REF: 'wrong', GITHUB_JOB: 'reconcile'}), /workflow/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createChinaState, CHINA_STATE_KEYS, inspectChinaPublicationState} from '../scripts/catalog-next/china-state.mjs';
import {runChinaDailyCycle, chinaDailyIsDue} from '../scripts/catalog-next/daily-controller.mjs';
import {chinaDailyControlFailure, chinaDailyFailureError} from '../scripts/catalog-next/daily-failure-diagnostic.mjs';
import {maintainChinaGenerationGcQueue} from '../scripts/catalog-next/china-generation-gc-queue.mjs';
import {fixture as generationFixture, candidate as generationCandidate, pricingSha}
  from './helpers/catalog-next-gc-fixture.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const digest = value => hash(JSON.stringify(ordered(value)));
const copy = value => JSON.parse(JSON.stringify(value));
const empty = () => ({found: false, etag: null, sha256: null, value: null});
const firstAt = '2026-11-23T12:00:00.000Z', nextAt = '2026-11-24T12:00:00.000Z';
const firstNonce = 'a'.repeat(32), nextNonce = 'b'.repeat(32);
const owner = id => ({runId: String(1000 + id), attempt: '1', revision: '1'.repeat(40)});
const plan = {version: 1, market: 'china', minimumYear: 2014, runtimeSha: '2'.repeat(40)};
function candidate(id = 1) {
  return {market: 'china', generationId: `gen_china_${owner(id).runId}_1`, owner: owner(id),
    receiptSha256: hash('receipt' + id), sourceDescriptorSha256: hash('source' + id), generationManifestSha256: hash('generation' + id),
    sourceCursor: id * 100, sourceObservedAt: id === 1 ? '2026-11-23T11:00:00.000Z' : '2026-11-24T11:00:00.000Z',
    runtimeSha: '3'.repeat(40), pricingRuntimeSha: plan.runtimeSha, imageId: 'sha256:' + '4'.repeat(64)};
}
function acceptance(reference, nonce, at) {
  const browserSpeedBytes = Buffer.from(JSON.stringify({release: reference.runtimeSha, passed: true, browserPassed: true, speedGuard: {passed: true}}));
  const browserDetailsBytes = Buffer.from(JSON.stringify({kind: 'china-browser-details-v1', release: reference.runtimeSha,
    nonce, passed: true, generationManifestSha256: reference.generationManifestSha256, precedingSpeedReportSha256: hash(browserSpeedBytes)}));
  const raw = Buffer.from(JSON.stringify({version: 1, kind: 'china-host-acceptance-v1', release: reference.runtimeSha,
    pricingRuntimeSha: reference.pricingRuntimeSha, generationId: reference.generationId,
    generationManifestSha256: reference.generationManifestSha256, privateGenerationReceiptSha256: reference.receiptSha256,
    sourceDescriptorSha256: reference.sourceDescriptorSha256, sourceCursor: reference.sourceCursor,
    sourceObservedAt: reference.sourceObservedAt, imageId: reference.imageId, nonce, acceptedAt: at, retainedContainerId: '5'.repeat(64),
    browser: {release: reference.runtimeSha, nonce, passed: true, functionalPassed: true, speedPassed: true,
      speedReportSha256: hash(browserSpeedBytes), detailsReportSha256: hash(browserDetailsBytes),
      reportSha256: hash(Buffer.concat([browserSpeedBytes, browserDetailsBytes]))}}));
  return {hostReceiptBase64: raw.toString('base64'), hostReceiptSha256: hash(raw), browserSpeedBytes, browserDetailsBytes};
}
function acceptedReference(sourceObservedAt, acceptedAt = sourceObservedAt) {
  const reference = {...candidate(1), sourceObservedAt}, proof = acceptance(reference, firstNonce, acceptedAt);
  return {...reference, proof: {kind: 'china-accepted-proof-v1', hostReceiptBase64: proof.hostReceiptBase64,
    hostReceiptSha256: proof.hostReceiptSha256}};
}
function rollback(intent, at) {
  const ref = intent.value.candidate, previous = intent.value.previous.value.current;
  const raw = Buffer.from(JSON.stringify({version: 1, kind: 'china-host-rollback-v1', release: ref.runtimeSha,
    pricingRuntimeSha: ref.pricingRuntimeSha, generationId: ref.generationId, generationManifestSha256: ref.generationManifestSha256,
    privateGenerationReceiptSha256: ref.receiptSha256, sourceDescriptorSha256: ref.sourceDescriptorSha256, imageId: ref.imageId,
    nonce: intent.value.nonce, previousAcceptedETag: intent.value.previous.etag, previousAcceptedStateSha256: intent.value.previous.sha256,
    rolledBackAt: at, retainedContainerId: '5'.repeat(64), retainedRuntimeSha: previous.runtimeSha, retainedImageId: previous.imageId,
    retainedRunning: true, ingressRestored: true, candidateRemoved: true}));
  return {hostRollbackBase64: raw.toString('base64'), hostRollbackSha256: hash(raw)};
}
function memoryStorage() {
  let sequence = 0;
  const objects = new Map(), writes = [];
  const storage = {objects, writes, rejectWrite: null,
    async assertPrivateBucket() { return {verified: true}; },
    async read(name) { assert.ok(Object.hasOwn(CHINA_STATE_KEYS, name)); return copy(objects.get(name) ?? empty()); },
    async compareAndSwap(name, previous, value) {
      assert.ok(Object.hasOwn(CHINA_STATE_KEYS, name));
      writes.push({name, previous: copy(previous), value: copy(value)});
      if (storage.rejectWrite?.(name, value)) throw Error('fixture_lost_transport');
      const old = objects.get(name) ?? empty();
      if (old.etag !== previous.etag || old.found !== previous.found) throw Error('fixture_conflict');
      objects.set(name, {found: true, etag: '"native-' + ++sequence + '"', sha256: digest(value), value: copy(value)});
    },
    force(name, value) { objects.set(name, {found: true, etag: '"foreign-' + ++sequence + '"', sha256: digest(value), value: copy(value)}); },
  };
  return storage;
}
async function seed() {
  const storage = memoryStorage(), state = createChinaState({storage, now: () => firstAt});
  const lease = await state.acquireLease({previous: empty(), owner: owner(1), nonce: firstNonce, expiresAt: '2026-11-23T13:00:00Z'});
  const reserved = await state.reserve({lease, previous: empty(), previousIntent: empty(), candidate: candidate(1)});
  const first = await state.commit({lease, ...reserved, evidence: acceptance(candidate(1), firstNonce, firstAt)});
  await state.releaseLease({lease});
  return {storage, first};
}
function prepared(previous, id = 2) {
  const ref = candidate(id);
  return {version: 1, completed: true, published: false, liveCatalogWrites: 0, encyclopediaWrites: 0,
    calculatorFormulaChanges: 0, deletions: 0, runtime: {runtimeSha: plan.runtimeSha},
    sourceInput: {kind: 'accepted-generation', generationId: previous.generationId, owner: previous.owner,
      receiptSha256: previous.receiptSha256, sourceDescriptorSha256: previous.sourceDescriptorSha256,
      runtimeSha: previous.runtimeSha, pricingRuntimeSha: previous.pricingRuntimeSha,
      sourceCursor: previous.sourceCursor, sourceObservedAt: previous.sourceObservedAt},
    source: {sourceCursor: ref.sourceCursor, sourceObservedAt: ref.sourceObservedAt, sourceDescriptorSha256: ref.sourceDescriptorSha256,
      supplierLatestVerified: true, reconciliation: {sourceRows: 20}},
    pricing: {runtimeSha: plan.runtimeSha, generationId: ref.generationId,
      generationManifestSha256: ref.generationManifestSha256, sourceDescriptorSha256: ref.sourceDescriptorSha256},
    privateGeneration: {owner: ref.owner, generationId: ref.generationId, receiptSha256: ref.receiptSha256,
      generationManifestSha256: ref.generationManifestSha256, sourceDescriptorSha256: ref.sourceDescriptorSha256}};
}
async function fixture() {
  const {storage, first} = await seed(), events = [];
  let clock = nextAt, tick, stopped = false;
  const args = {runtimeRoot: '/unused-local-fixture', runnerTemp: '/unused-local-fixture', plan,
    invocation: {version: 1, sourceSha: owner(2).revision}, owner: owner(2), storage, nonce: nextNonce,
    now: () => clock, scheduleHeartbeat(fn) { tick = fn; return () => { stopped = true; }; },
    async prepare(input) {
      events.push('prepare'); assert.equal(input.sourceSelection.kind, 'accepted-generation');
      assert.deepEqual(input.sourceSelection.generation, first.accepted.value.current);
      await input.assertAuthority(); return prepared(input.sourceSelection.generation);
    },
    async stageRelease(input) {
      events.push('stage'); assert.deepEqual(input.candidate, candidate(2));
      const before = await storage.read('accepted'); assert.equal(before.value.pending, null);
      assert.equal(before.value.current.generationId, candidate(1).generationId);
      await input.assertAuthority();
      return {candidate: input.candidate,
        async activate({intent, reservation, assertAuthority}) {
          events.push('activate'); await assertAuthority();
          const current = await storage.read('accepted'); assert.equal(current.etag, reservation.etag);
          assert.equal(current.value.pending.nonce, nextNonce); assert.equal(intent.value.status, 'pending');
          return {kind: 'accepted', evidence: acceptance(input.candidate, nextNonce, clock)};
        },
        async close() { events.push('close'); },
      };
    },
    async recoverRelease() { events.push('recover'); return null; },
  };
  return {storage, first, args, events, clock: value => { clock = value; }, tick: () => tick(), stopped: () => stopped};
}

test('daily cycle uses accepted source, reserves before activation and reuses the accepted image', async () => {
  const f = await fixture();
  f.args.retirePreviousHost = async () => assert.fail('there is no displaced rollback deployment');
  const result = await runChinaDailyCycle(f.args);
  assert.equal(result.status, 'accepted'); assert.equal(result.published, true); assert.equal(result.applicationBuilds, 0);
  assert.equal(result.hostCleanupBeforeReserve, undefined);
  assert.equal(result.acceptedGenerationId, candidate(2).generationId);
  assert.deepEqual(f.events, ['prepare', 'stage', 'activate', 'close']); assert.equal(f.stopped(), true);
  const accepted = await f.storage.read('accepted'), intent = await f.storage.read('intent'), lease = await f.storage.read('lease');
  assert.equal(accepted.value.current.imageId, f.first.accepted.value.current.imageId);
  assert.equal(accepted.value.current.runtimeSha, f.first.accepted.value.current.runtimeSha);
  assert.equal(accepted.value.current.pricingRuntimeSha, plan.runtimeSha);
  assert.deepEqual(accepted.value.rollback, f.first.accepted.value.current);
  assert.equal(inspectChinaPublicationState({accepted, intent}).status, 'resolved');
  assert.equal(lease.value.status, 'released');
  assert.deepEqual([...f.storage.objects.keys()].sort(), ['accepted', 'intent', 'lease']);
  assert.equal(JSON.stringify(result).includes('hostReceiptBase64'), false);
});

test('missing real accepted state or missing release hooks cannot start preparation', async () => {
  const f = await fixture(); f.args.storage = memoryStorage();
  await assert.rejects(runChinaDailyCycle(f.args), error => error.message === 'china_daily_accepted_source_required' && error.report.published === false);
  assert.deepEqual(f.events, []); assert.equal((await f.args.storage.read('accepted')).found, false);
  await assert.rejects(runChinaDailyCycle({...f.args, stageRelease: undefined}), /china_daily_capabilities/);
  assert.deepEqual(f.events, []);
});

test('preparation failure leaves the prior pointer and source intact and sanitizes the public error', async () => {
  const f = await fixture(); f.args.prepare = async () => { throw Error('credential=private_supplier_value'); };
  await assert.rejects(runChinaDailyCycle(f.args), error => error.message === 'china_daily_failed'
    && error.report.published === false && !JSON.stringify(error.report).includes('private_supplier_value'));
  assert.deepEqual(await f.storage.read('accepted'), f.first.accepted);
  assert.deepEqual(await f.storage.read('intent'), f.first.intent); assert.deepEqual(f.events, []);
});

test('a changed accepted ETag during preparation prevents staging and is never rebased', async () => {
  const f = await fixture(), prepare = f.args.prepare;
  f.args.prepare = async args => { const output = await prepare(args);
    f.storage.force('accepted', {...f.first.accepted.value, revision: 99}); return output; };
  await assert.rejects(runChinaDailyCycle(f.args), error => error.message === 'china_daily_state_changed'
    && error.report.status === 'needs_reconciliation');
  assert.deepEqual(f.events, ['prepare']); assert.equal((await f.storage.read('accepted')).value.revision, 99);
  assert.equal(f.storage.writes.filter(row => row.name === 'intent').length, 2, 'only the first seeded acceptance intent was written');
});

test('actual host rollback after activation failure restores the old pointer, without fabricating success', async () => {
  const f = await fixture(); let pending;
  f.args.retireTerminalAppImage = async () => assert.fail('a data-generation rollback cannot delete its reused application image');
  f.args.stageRelease = async ({candidate: ref}) => ({candidate: ref,
    async activate({intent}) { pending = intent; f.events.push('activate'); throw Error('connection_lost'); },
    async close() { f.events.push('close'); },
  });
  f.args.recoverRelease = async () => { f.events.push('recover'); assert.equal(f.events.at(-2), 'close');
    return {kind: 'rolled_back', evidence: rollback(pending, nextAt)}; };
  await assert.rejects(runChinaDailyCycle(f.args), error => error.report.status === 'rolled_back' && error.report.published === false);
  const accepted = await f.storage.read('accepted'), intent = await f.storage.read('intent');
  assert.deepEqual(accepted.value.current, f.first.accepted.value.current); assert.equal(accepted.value.pending, null);
  assert.equal(intent.value.resolution.kind, 'rolled_back');
});

test('lost activation response commits only the actual retained host acceptance and exact browser bytes', async () => {
  const f = await fixture(); let evidence;
  f.args.stageRelease = async ({candidate: ref}) => ({candidate: ref,
    async activate() { evidence = acceptance(ref, nextNonce, nextAt); throw Error('connection_lost_after_accept'); },
    async close() { f.events.push('close'); },
  });
  f.args.recoverRelease = async () => ({kind: 'accepted', evidence});
  const result = await runChinaDailyCycle(f.args);
  assert.equal(result.status, 'accepted'); assert.equal(result.recovered, true); assert.equal(result.published, true);
  assert.equal((await f.storage.read('accepted')).value.current.proof.hostReceiptSha256, evidence.hostReceiptSha256);
});

test('a close response failure after committed acceptance reports the persisted outcome instead of a false rollback', async () => {
  const f = await fixture(), stage = f.args.stageRelease;
  f.args.stageRelease = async input => ({...await stage(input), async close() { throw Error('close_response_lost'); }});
  const result = await runChinaDailyCycle(f.args);
  assert.equal(result.status, 'accepted'); assert.equal(result.published, true); assert.equal(result.recovered, true);
  assert.equal(result.leaseReleased, true);
  assert.equal((await f.storage.read('accepted')).value.current.generationId, candidate(2).generationId);
  assert.equal(f.events.includes('recover'), false, 'the complete accepted state already carries the verified real proof');
});

test('unresolved host outcome keeps the reservation protected and prevents a second source refresh', async () => {
  const f = await fixture(), state = createChinaState({storage: f.storage, now: () => nextAt});
  const lease = await state.acquireLease({previous: await state.read('lease'), owner: owner(9), nonce: 'c'.repeat(32), expiresAt: '2026-11-24T13:00:00Z'});
  const reserved = await state.reserve({lease, previous: f.first.accepted, previousIntent: f.first.intent, candidate: candidate(9)});
  await state.releaseLease({lease});
  await assert.rejects(runChinaDailyCycle(f.args), error => error.message === 'china_daily_pending_host_outcome'
    && error.report.status === 'needs_reconciliation' && error.report.protectedGenerations === 2);
  assert.ok(f.events.every(event => event === 'recover')); assert.equal(f.events.includes('prepare'), false);
  assert.deepEqual(await f.storage.read('accepted'), reserved.reservation);
  assert.equal((await f.storage.read('intent')).value.status, 'pending');
});

test('real accepted-state with interrupted intent finalization is repaired before any new daily work', async () => {
  const f = await fixture(), state = createChinaState({storage: f.storage, now: () => nextAt});
  const lease = await state.acquireLease({previous: await state.read('lease'), owner: owner(2), nonce: nextNonce, expiresAt: '2026-11-24T13:00:00Z'});
  const reserved = await state.reserve({lease, previous: f.first.accepted, previousIntent: f.first.intent, candidate: candidate(2)});
  f.storage.rejectWrite = (name, value) => name === 'intent' && value.status === 'committed';
  await assert.rejects(state.commit({lease, ...reserved, evidence: acceptance(candidate(2), nextNonce, nextAt)}), /write_not_committed/);
  f.storage.rejectWrite = null; await state.releaseLease({lease});
  const result = await runChinaDailyCycle({...f.args, owner: owner(3), nonce: 'd'.repeat(32)});
  assert.equal(result.status, 'not_due'); assert.equal(result.recovered, true); assert.equal(result.published, false);
  assert.deepEqual(f.events, []); assert.equal((await f.storage.read('intent')).value.status, 'committed');
});

test('not_due keeps the committed witness and never enters pre-reserve host or image cleanup or source preparation', async () => {
  const f = await fixture(), state = createChinaState({storage: f.storage, now: () => nextAt});
  for (const id of [2, 3]) {
    const nonce = String(id).repeat(32);
    const lease = await state.acquireLease({previous: await state.read('lease'), owner: owner(id), nonce,
      expiresAt: '2026-11-24T13:00:00.000Z'});
    const reserved = await state.reserve({lease, previous: await state.read('accepted'),
      previousIntent: await state.read('intent'), candidate: candidate(id)});
    await state.commit({lease, ...reserved, evidence: acceptance(candidate(id), nonce, nextAt)});
    await state.releaseLease({lease});
  }
  const publication = {accepted: await state.read('accepted'), intent: await state.read('intent')};
  assert.equal(publication.intent.value.status, 'committed');
  assert.ok(publication.intent.value.previous.value.rollback);
  assert.equal(chinaDailyIsDue(publication.accepted.value.current, nextAt), false);
  f.storage.writes.length = 0;
  const result = await runChinaDailyCycle({...f.args, owner: owner(4), nonce: '4'.repeat(32),
    retirePreviousHost: async () => assert.fail('not_due cannot attempt host cleanup'),
    retireTerminalAppImage: async () => assert.fail('not_due cannot attempt app-image cleanup'),
    prepare: async () => assert.fail('not_due cannot read a source'),
  });
  assert.equal(result.status, 'not_due'); assert.equal(result.published, false); assert.equal(result.sourcePrepared, false);
  assert.equal(result.hostCleanupBeforeReserve, undefined); assert.equal(result.leaseReleased, true);
  assert.equal(result.appImageCleanup, undefined); assert.equal(result.appImageCleanupBeforeReserve, undefined);
  assert.deepEqual(f.events, []);
  assert.deepEqual({accepted: await state.read('accepted'), intent: await state.read('intent')}, publication);
  assert.equal(f.storage.writes.filter(row => row.name === 'accepted' || row.name === 'intent').length, 0);
});

function pendingQueueStorage() {
  let queue = empty(), sequence = 0;
  const tasks = new Map();
  const encode = value => Buffer.from(JSON.stringify(ordered(value)));
  return {
    tasks,
    assertPrivateBucket: async () => ({verified: true}),
    readQueue: async () => copy(queue),
    async compareAndSwapQueue(previous, value) {
      assert.equal(previous.etag, queue.etag); assert.equal(previous.sha256, queue.sha256);
      queue = {found: true, etag: '"queue-' + ++sequence + '"', sha256: hash(encode(value)), value: copy(value)};
    },
    async readTask(id) {
      const value = tasks.get(id);
      return value ? {found: true, etag: value.etag, data: Buffer.from(value.data), size: value.data.length} : {found: false};
    },
    async createTask(id, data, condition) {
      assert.deepEqual(condition, {ifNoneMatch: '*'}); assert(!tasks.has(id));
      tasks.set(id, {etag: '"task-' + ++sequence + '"', data: Buffer.from(data)});
    },
    async deleteTask(id, condition) {
      const value = tasks.get(id); assert(value);
      assert.equal(condition.expectedETag, value.etag); assert.equal(condition.expectedSha256, hash(value.data));
      tasks.delete(id); return {settled: true, deleted: true};
    },
    current: () => copy(queue),
  };
}

async function pendingRetentionFixture(t) {
  const generation = await generationFixture(t), storage = memoryStorage(), queueStorage = pendingQueueStorage();
  let clock = nextAt, runs = 0, publications = 0;
  const state = createChinaState({storage, now: () => clock});
  async function publish(reference) {
    const nonce = String(++publications).repeat(32), lease = await state.acquireLease({previous: await state.read('lease'),
      owner: owner(900 + publications), nonce, expiresAt: new Date(Date.parse(clock) + 3600000).toISOString()});
    const result = await state.commit({lease, ...await state.reserve({lease, previous: await state.read('accepted'),
      previousIntent: await state.read('intent'), candidate: reference}), evidence: acceptance(reference, nonce, clock)});
    await state.releaseLease({lease}); return result;
  }
  const references = [generation.reference, ...[1002, 1003].map(id => ({...generationCandidate(id),
    sourceObservedAt: '2026-11-24T11:00:00.000Z'}))];
  for (const reference of references) await publish(reference);
  const publication = {accepted: await state.read('accepted'), intent: await state.read('intent')};
  assert.equal(chinaDailyIsDue(publication.accepted.value.current, clock), false);
  const f = {generation, storage, state, queueStorage, references, publication, publish, drains: 0, hosts: 0,
    advance: milliseconds => { clock = new Date(Date.parse(clock) + milliseconds).toISOString(); }};
  const collect = input => maintainChinaGenerationGcQueue({...input, queueStorage, generationStorage: generation.storage,
    now: () => clock, beforeCollect: async input => {
      await input.assertAuthority(); f.hosts++;
      assert.equal((await state.read('lease')).value.status, 'held');
      return {completed: true, retiredContainers: 0, filesDeleted: 0, freedBytes: 0};
    }});
  f.args = {runtimeRoot: '/unused-local-fixture', runnerTemp: '/unused-local-fixture', plan: {...plan, runtimeSha: pricingSha},
    invocation: {version: 1, sourceSha: owner(1).revision}, storage, now: () => clock, scheduleHeartbeat: () => () => {},
    prepare: async () => assert.fail('pending retention must not read the supplier'),
    stageRelease: async () => assert.fail('pending retention must not stage a publication'),
    recoverRelease: async () => assert.fail('the accepted fixture is already resolved'),
    retirePreviousHost: async () => assert.fail('not_due must not enter pre-reserve host retirement'),
    retireTerminalAppImage: async () => assert.fail('not_due must not enter application-image cleanup'),
    resumeCleanup: input => collect({...input, mode: 'enqueue-only'}),
    afterAccepted: ({previousAccepted, accepted, intent, cleanupReason, ...input}) => {
      f.drains++; assert.equal(cleanupReason, 'not_due');
      return collect({...input, previousAccepted, acceptedPublication: {accepted, intent}, mode: 'drain',
        deadlineAt: new Date(Date.parse(clock) + 20 * 60000).toISOString()});
    },
  };
  f.run = extra => runChinaDailyCycle({...f.args, owner: owner(200 + ++runs), nonce: String(runs).repeat(32), ...extra});
  storage.writes.length = 0;
  return f;
}

test('not_due resumes an uncertain real queue deletion on the next run and preserves current, rollback and unrelated data', async t => {
  const f = await pendingRetentionFixture(t), protectedObjects = f.generation.protectedKeys
    .map(key => { const value = f.generation.storage.objects.get(key); return [key, {...value, data: Buffer.from(value.data)}]; });
  let loseResponse = true;
  f.generation.storage.afterDelete = async () => { if (loseResponse) { loseResponse = false; throw Error('lost response'); } };
  const first = await f.run();
  assert.equal(first.status, 'not_due'); assert.equal(first.published, false); assert.equal(first.sourcePrepared, false);
  assert.equal(first.retention.status, 'needs_reconciliation'); assert.equal(first.retention.pending, 1);
  assert.equal(first.retention.completed, false); assert.equal(first.leaseReleased, true); assert.equal(f.drains, 1);
  const originalTask = f.queueStorage.current().value.items[0].id;
  assert(f.queueStorage.tasks.has(originalTask)); assert.equal(first.deletions, 0);
  assert.equal(f.generation.storage.calls.filter(row => row.method === 'delete').length, 1);
  f.advance(60000);
  const second = await f.run();
  assert.equal(second.status, 'not_due'); assert.equal(second.published, false); assert.equal(second.sourcePrepared, false);
  assert.equal(second.retention.completed, true); assert.equal(second.retention.pending, 0);
  assert.equal(second.retention.alreadyAbsentObjects, 1); assert(second.retention.deletedObjects > 0);
  assert.equal(second.deletions, second.retention.deletedObjects); assert.equal(second.leaseReleased, true);
  assert.equal(f.drains, 2); assert.equal(f.queueStorage.tasks.size, 0);
  assert.equal(f.generation.storage.calls.filter(row => row.method === 'delete' && row.key === f.generation.completeKey).length, 1);
  assert.deepEqual(f.generation.protectedKeys.map(key => [key, f.generation.storage.objects.get(key)]), protectedObjects);
  assert.deepEqual({accepted: await f.state.read('accepted'), intent: await f.state.read('intent')}, f.publication);
  assert(f.storage.writes.every(row => row.name === 'lease'));
  const reads = f.generation.storage.calls.length, hosts = f.hosts;
  const third = await f.run();
  assert.equal(third.retentionResume.pending, 0); assert.equal(third.retention, undefined);
  assert.equal(f.drains, 2); assert.equal(f.hosts, hosts); assert.equal(f.generation.storage.calls.length, reads);
});

test('not_due never retires a queued generation that became current or rollback again', async t => {
  for (const protection of ['current', 'rollback']) {
    const f = await pendingRetentionFixture(t);
    await f.run({afterAccepted: undefined});
    const originalTask = f.queueStorage.current().value.items[0].id;
    await f.publish(f.references[0]);
    if (protection === 'rollback') await f.publish(f.references[1]);
    const before = {accepted: await f.state.read('accepted'), intent: await f.state.read('intent')};
    assert.equal(before.accepted.value[protection].generationId, f.references[0].generationId);
    const objects = new Map([...f.generation.storage.objects].map(([key, value]) => [key, {...value, data: Buffer.from(value.data)}]));
    f.storage.writes.length = 0;
    const result = await f.run();
    assert.equal(result.status, 'not_due'); assert.equal(result.retention.completed, false);
    assert.equal(result.retention.errorCode, 'china_gc_queue_generation_protected');
    assert.equal(f.hosts, 0); assert.equal(result.deletions, 0); assert(f.queueStorage.tasks.has(originalTask));
    assert.deepEqual(f.generation.storage.objects, objects);
    assert.deepEqual({accepted: await f.state.read('accepted'), intent: await f.state.read('intent')}, before);
    assert(f.storage.writes.every(row => row.name === 'lease')); assert.equal(result.leaseReleased, true);
  }
});

test('not_due stops real collection when accepted-state or lease authority changes after the retirement fence', async t => {
  for (const changed of ['accepted', 'lease']) {
    const f = await pendingRetentionFixture(t);
    f.generation.storage.afterRetirement = async () => {
      const observation = await f.storage.read(changed);
      f.storage.force(changed, changed === 'accepted' ? observation.value : {
        ...observation.value, epoch: observation.value.epoch + 1, owner: owner(999), nonce: 'e'.repeat(32)});
    };
    const result = await f.run();
    assert.equal(result.status, 'not_due'); assert.equal(result.retention.completed, false);
    assert.match(result.retention.errorCode, /state_changed|lease_lost/);
    assert.equal(result.retention.pending, 1); assert.equal(result.deletions, 0);
    assert.equal(f.generation.storage.calls.filter(row => row.method === 'delete').length, 0);
    assert.equal(f.queueStorage.tasks.size, 1); assert.equal(f.drains, 1);
    if (changed === 'lease') {
      assert.equal(result.leaseReleasePending, true);
      assert.equal((await f.storage.read('lease')).value.owner.runId, owner(999).runId);
      assert.equal((await f.storage.read('lease')).value.status, 'held');
    } else assert.equal(result.leaseReleased, true);
  }
});

test('not_due skips cleanup when the queue is empty, unknown or its witness preflight failed', async () => {
  for (const retained of [
    {completed: true, status: 'remembered', witnessRemembered: true, pending: 0},
    {completed: false, status: 'paused', witnessRemembered: false, pending: 2, errorCode: 'china_gc_queue_storage_transport'},
    {completed: true, status: 'remembered', witnessRemembered: false, pending: 2},
    {completed: true, status: 'remembered', witnessRemembered: true},
  ]) {
    const f = await fixture(); f.clock(firstAt);
    const result = await runChinaDailyCycle({...f.args,
      resumeCleanup: async () => ({market: 'china', ...retained}),
      afterAccepted: async () => assert.fail('unconfirmed or empty queue must not start cleanup')});
    assert.equal(result.status, 'not_due'); assert.equal(result.retention, undefined);
    assert.equal(result.sourcePrepared, false); assert.equal(result.leaseReleased, true); assert.deepEqual(f.events, []);
  }
});

test('heartbeat renews the exact lease observation during preparation and later commit uses its new ETag', async () => {
  const f = await fixture(), prepare = f.args.prepare;
  f.args.prepare = async args => {
    const output = await prepare(args);
    f.clock('2026-11-24T12:08:00Z'); f.tick(); await args.assertAuthority(); return output;
  };
  const result = await runChinaDailyCycle(f.args);
  assert.equal(result.status, 'accepted');
  const leases = f.storage.writes.filter(row => row.name === 'lease');
  assert.equal(leases.length, 5, 'seed acquire/release plus daily acquire/renew/release');
  assert.equal(leases.at(-2).value.expiresAt, '2026-11-24T12:23:00.000Z');
  assert.notEqual(leases.at(-1).previous.etag, leases.at(-2).previous.etag);
  assert.equal(leases.at(-1).value.epoch, leases.at(-2).value.epoch);
});

const dailyHeartbeatFacts = (extra = {}) => ({version: 1, kind: 'china-state-storage-failure-v1', method: 'GET',
  target: 'lease', part: 'document', phase: 'headers', attempts: 3, cause: 'TIME_LIMIT', ...extra});
function dailyHeartbeatFailure(facts = dailyHeartbeatFacts(), code = facts.phase === 'body'
  ? 'china_state_storage_response_incomplete' : 'china_state_storage_transport') {
  const error = Error(code); error.stateStorageFailure = facts;
  error.cause = Error('private://credential-canary'); return error;
}
const dailyNextTurn = () => new Promise(resolve => setImmediate(resolve));
const publicationWrites = f => f.storage.writes.filter(row => row.name === 'accepted' || row.name === 'intent').length;

test('only a typed background lease read miss can recover, and a fresh foreground fence precedes source work', async t => {
  for (const part of ['acl', 'document']) for (const phase of ['headers', 'body']) for (const background of [false, true])
    await t.test(`${part}/${phase}/${background ? 'background' : 'foreground'}`, async () => {
      const f = await fixture(), read = f.storage.read.bind(f.storage), prepare = f.args.prepare;
      const facts = dailyHeartbeatFacts({part, phase}), beforeWrites = publicationWrites(f), fresh = [];
      let armed = false, failed = false;
      f.storage.read = async name => {
        if (armed && name === 'lease') { armed = false; failed = true; throw dailyHeartbeatFailure(facts); }
        const value = await read(name); if (failed) fresh.push(name); return value;
      };
      f.args.prepare = async input => {
        armed = true;
        if (background) { f.tick(); await dailyNextTurn(); }
        await input.assertAuthority();
        assert.equal(fresh[0], 'lease'); assert(fresh.includes('accepted') && fresh.includes('intent'));
        return prepare(input);
      };
      if (background) {
        const report = await runChinaDailyCycle(f.args);
        assert.equal(report.status, 'accepted'); assert.equal(report.published, true); assert.equal(report.leaseReleased, true);
        assert.deepEqual(report.heartbeatReadUncertainty, {observations: 1, lastFailure: facts});
        assert.equal(report.failureDiagnostic, undefined); assert(!JSON.stringify(report).includes('credential-canary'));
      } else {
        await assert.rejects(runChinaDailyCycle(f.args), error => {
          assert.equal(error.report.published, false); assert.equal(error.report.heartbeatReadUncertainty, undefined);
          assert.equal(error.report.failureDiagnostic.phase, 'foreground-lease-read');
          assert.deepEqual(error.report.failureDiagnostic.stateStorageFailure, facts);
          assert(!JSON.stringify(error.report).includes('credential-canary')); return true;
        });
        assert.equal(publicationWrites(f), beforeWrites);
        assert.deepEqual(await read('accepted'), f.first.accepted); assert.deepEqual(await read('intent'), f.first.intent);
        assert(!f.events.includes('stage') && !f.events.includes('activate'));
      }
      assert.equal(f.stopped(), true);
    });
});

test('background uncertainty cannot authorize an outage, changed owner/ETag/state, released or expired lease', async t => {
  for (const drift of ['outage', 'etag', 'hash', 'owner', 'nonce', 'released', 'expired', 'accepted', 'intent'])
    await t.test(drift, async () => {
      const f = await fixture(), read = f.storage.read.bind(f.storage), prepare = f.args.prepare;
      const beforeWrites = publicationWrites(f); let armed = false, outage = false;
      f.storage.read = async name => {
        if ((armed || outage) && name === 'lease') { armed = false; throw dailyHeartbeatFailure(); }
        return read(name);
      };
      f.args.prepare = async input => {
        armed = true; f.tick(); await dailyNextTurn();
        const observed = await read('lease');
        if (drift === 'outage') outage = true;
        else if (drift === 'expired') f.clock(new Date(Date.parse(observed.value.expiresAt) + 1).toISOString());
        else if (drift === 'accepted' || drift === 'intent') f.storage.force(drift, (await read(drift)).value);
        else if (drift === 'etag') f.storage.objects.set('lease', {...observed, etag: '"foreign-etag"'});
        else if (drift === 'hash') f.storage.objects.set('lease', {...observed, sha256: 'f'.repeat(64)});
        else f.storage.force('lease', {...observed.value,
          ...(drift === 'owner' ? {owner: owner(999)} : drift === 'nonce' ? {nonce: 'e'.repeat(32)}
            : {status: 'released', releasedAt: nextAt})});
        return prepare(input);
      };
      await assert.rejects(runChinaDailyCycle(f.args), error => {
        assert.equal(error.report.published, false);
        assert.deepEqual(error.report.heartbeatReadUncertainty, {observations: 1, lastFailure: dailyHeartbeatFacts()});
        assert(error.report.failureDiagnostic); return true;
      });
      assert.equal(publicationWrites(f), beforeWrites);
      assert(!f.events.includes('stage') && !f.events.includes('activate')); assert.equal(f.stopped(), true);
    });
});

test('unproved or non-readonly background failures remain fatal even when a later read could succeed', async t => {
  for (const [name, facts, code] of [
    ['unknown', dailyHeartbeatFacts({cause: 'UNKNOWN'}), 'china_state_storage_transport'],
    ['PUT', dailyHeartbeatFacts({method: 'PUT', attempts: 1}), 'china_state_storage_transport'],
    ['private field', {...dailyHeartbeatFacts(), url: 'private://credential-canary'}, 'china_state_storage_transport'],
    ['ACL privacy', dailyHeartbeatFacts({part: 'acl'}), 'china_state_object_acl'],
  ]) await t.test(name, async () => {
    const f = await fixture(), read = f.storage.read.bind(f.storage), prepare = f.args.prepare;
    const beforeWrites = publicationWrites(f); let armed = false;
    f.storage.read = async key => {
      if (armed && key === 'lease') { armed = false; throw dailyHeartbeatFailure(facts, code); }
      return read(key);
    };
    f.args.prepare = async input => { armed = true; f.tick(); await dailyNextTurn(); return prepare(input); };
    await assert.rejects(runChinaDailyCycle(f.args), error => {
      assert.equal(error.report.heartbeatReadUncertainty, undefined);
      assert.equal(error.report.failureDiagnostic.phase, 'background-lease-read');
      assert(!JSON.stringify(error.report).includes('credential-canary')); return true;
    });
    assert.equal(publicationWrites(f), beforeWrites); assert(!f.events.includes('stage'));
  });
});

test('a renewal PUT with unavailable readback stays fatal and release failure is reported separately', async t => {
  for (const part of ['document', 'acl']) await t.test(part, async () => {
    const f = await fixture(), read = f.storage.read.bind(f.storage), write = f.storage.compareAndSwap.bind(f.storage);
    const prepare = f.args.prepare, beforeWrites = publicationWrites(f), facts = dailyHeartbeatFacts({part});
    let failReadback = false, renewalWrites = 0;
    f.storage.compareAndSwap = async (name, previous, value) => {
      await write(name, previous, value);
      if (name === 'lease' && value.status === 'held' && previous.value?.status === 'held'
        && value.expiresAt !== previous.value.expiresAt) { renewalWrites++; failReadback = true; }
    };
    f.storage.read = async name => {
      if (name === 'lease' && failReadback) { failReadback = false; throw dailyHeartbeatFailure(facts); }
      return read(name);
    };
    f.args.prepare = async input => {
      f.clock('2026-11-24T12:08:00.000Z'); f.tick(); await dailyNextTurn(); return prepare(input);
    };
    await assert.rejects(runChinaDailyCycle(f.args), error => {
      assert.equal(error.report.published, false); assert.equal(error.report.heartbeatReadUncertainty, undefined);
      assert.equal(error.report.failureDiagnostic.phase, 'lease-renewal');
      assert.deepEqual(error.report.failureDiagnostic.stateStorageFailure, facts);
      assert.equal(error.report.leaseReleasePending, true); assert.equal(error.report.leaseReleased, undefined);
      assert.equal(error.report.leaseReleaseFailure.phase, 'lease-release');
      assert.equal(error.report.leaseReleaseFailure.code, 'china_state_conflict'); return true;
    });
    assert.equal(renewalWrites, 1); assert.equal((await read('lease')).value.expiresAt, '2026-11-24T12:23:00.000Z');
    assert.equal(publicationWrites(f), beforeWrites); assert(!f.events.includes('stage'));
  });
});

test('heartbeat ticks coalesce before queueing behind a foreground source guard', async () => {
  const f = await fixture(), read = f.storage.read.bind(f.storage), prepare = f.args.prepare;
  let probing = false, block = false, reads = 0, entered, release;
  const waiting = new Promise(resolve => { entered = resolve; }), held = new Promise(resolve => { release = resolve; });
  f.storage.read = async name => {
    if (probing && name === 'lease') { reads++; if (block) { block = false; entered(); await held; } }
    return read(name);
  };
  f.args.prepare = async input => {
    probing = true; block = true;
    const foreground = input.assertAuthority(); await waiting;
    for (let i = 0; i < 6; i++) f.tick();
    assert.equal(reads, 1); release(); await foreground; await dailyNextTurn();
    assert.equal(reads, 2, 'six ticks enqueue one background read');
    f.tick(); await dailyNextTurn(); assert.equal(reads, 3);
    probing = false; return prepare(input);
  };
  const report = await runChinaDailyCycle(f.args);
  assert.equal(report.status, 'accepted'); assert.equal(report.leaseReleased, true); assert.equal(f.stopped(), true);
});

test('preparation control facts survive the outer cycle without raw supplier errors', async () => {
  const f = await fixture(), beforeWrites = publicationWrites(f);
  f.args.prepare = async () => { throw chinaDailyControlFailure(dailyHeartbeatFailure(), 'authority'); };
  await assert.rejects(runChinaDailyCycle(f.args), error => {
    assert.equal(error.report.failureDiagnostic.phase, 'preparation-control');
    assert.equal(error.report.failureDiagnostic.controlOrigin, 'authority');
    assert.deepEqual(error.report.failureDiagnostic.stateStorageFailure, dailyHeartbeatFacts());
    assert.equal(error.report.leaseReleased, true); assert(!JSON.stringify(error.report).includes('credential-canary'));
    return true;
  });
  assert.equal(publicationWrites(f), beforeWrites);
});

test('an exhausted private generation read remains fatal and retains its separate preparation-storage facts', async () => {
  const f = await fixture(), beforeWrites = publicationWrites(f);
  const facts = {version: 1, kind: 'china-generation-storage-failure-v1', method: 'GET', target: 'generation',
    part: 'object', phase: 'headers', attempts: 3, cause: 'ECONNRESET'};
  f.args.prepare = async () => {
    const error = Error('china_generation_storage_transport'); error.generationStorageFailure = facts;
    error.cause = Error('private://credential-canary'); throw chinaDailyFailureError(error, 'preparation-storage');
  };
  await assert.rejects(runChinaDailyCycle(f.args), error => {
    assert.equal(error.report.sourcePrepared, false); assert.equal(error.report.published, false);
    assert.equal(error.report.errorCode, 'china_generation_storage_transport');
    assert.equal(error.report.failureDiagnostic.phase, 'preparation-storage');
    assert.deepEqual(error.report.failureDiagnostic.generationStorageFailure, facts);
    assert.equal(error.report.heartbeatReadUncertainty, undefined);
    assert.equal(error.report.leaseReleased, true); assert(!JSON.stringify(error.report).includes('credential-canary'));
    return true;
  });
  assert.equal(publicationWrites(f), beforeWrites); assert(!f.events.includes('stage'));
});

test('a failed lease release preserves completed acceptance and reports only bounded release facts', async () => {
  const f = await fixture(), read = f.storage.read.bind(f.storage); let releasing = false;
  f.args.scheduleHeartbeat = () => () => { releasing = true; };
  f.storage.read = async name => {
    if (releasing && name === 'lease') throw dailyHeartbeatFailure();
    return read(name);
  };
  const report = await runChinaDailyCycle(f.args);
  assert.equal(report.status, 'accepted'); assert.equal(report.completed, true); assert.equal(report.published, true);
  assert.equal(report.leaseReleasePending, true); assert.equal(report.leaseReleased, undefined);
  assert.equal(report.failureDiagnostic, undefined);
  assert.deepEqual(report.leaseReleaseFailure, {version: 1, kind: 'china-daily-failure-v1',
    phase: 'lease-release', code: 'china_state_storage_transport', stateStorageFailure: dailyHeartbeatFacts()});
  assert(!JSON.stringify(report).includes('credential-canary'));
});

test('a source refreshed after midnight covers the delayed schedule but is due at the next 21:00 window', () => {
  const accepted = acceptedReference('2026-11-25T17:34:57.542Z', '2026-11-25T19:24:32.246Z');
  for (const [at, due] of [
    ['2026-11-25T19:24:32.246Z', false],
    ['2026-11-25T22:59:01.000Z', false], // Delayed run: 26 November, 05:59 Krasnoyarsk.
    ['2026-11-26T13:59:59.999Z', false],
    ['2026-11-26T14:00:00.000Z', true],
    ['2026-11-26T14:00:00.001Z', true],
  ]) assert.equal(chinaDailyIsDue(accepted, at), due, at);
});

test('source observations on the 21:00 boundary cover that window and local midnight does not start another', () => {
  const accepted = acceptedReference('2026-11-25T14:00:00.000Z');
  for (const [at, due] of [
    ['2026-11-25T14:00:00.000Z', false],
    ['2026-11-25T14:00:00.001Z', false],
    ['2026-11-25T16:59:59.999Z', false],
    ['2026-11-25T17:00:00.000Z', false], // Local midnight remains inside the same window.
    ['2026-11-26T13:59:59.999Z', false],
    ['2026-11-26T14:00:00.000Z', true],
  ]) assert.equal(chinaDailyIsDue(accepted, at), due, at);
  const beforeBoundary = acceptedReference('2026-11-26T13:59:59.999Z');
  assert.equal(chinaDailyIsDue(beforeBoundary, '2026-11-26T13:59:59.999Z'), false);
  assert.equal(chinaDailyIsDue(beforeBoundary, '2026-11-26T14:00:00.000Z'), true);
});

test('21:00 daily windows continue through month, year and leap-day boundaries', () => {
  for (const [sourceAt, beforeBoundary, boundary] of [
    ['2026-11-30T14:05:00Z', '2026-12-01T13:59:59.999Z', '2026-12-01T14:00:00Z'],
    ['2026-12-31T14:05:00Z', '2027-01-01T13:59:59.999Z', '2027-01-01T14:00:00Z'],
    ['2027-02-28T14:05:00Z', '2027-03-01T13:59:59.999Z', '2027-03-01T14:00:00Z'],
    ['2028-02-28T14:05:00Z', '2028-02-29T13:59:59.999Z', '2028-02-29T14:00:00Z'],
    ['2028-02-29T14:05:00Z', '2028-03-01T13:59:59.999Z', '2028-03-01T14:00:00Z'],
  ]) {
    const accepted = acceptedReference(sourceAt);
    assert.equal(chinaDailyIsDue(accepted, beforeBoundary), false, beforeBoundary);
    assert.equal(chinaDailyIsDue(accepted, boundary), true, boundary);
  }
  assert.equal(chinaDailyIsDue(acceptedReference('2026-11-25T14:00:00Z'), '2026-12-25T14:00:00Z'), true);
});

test('daily freshness uses the source window rather than acceptance and rejects invalid clock ordering', () => {
  // On first publication the source was still from 24 November, even though
  // acceptance happened at lunchtime on 25 November. The 21:00 local schedule
  // must refresh that older feed rather than misclassify it as already fresh.
  const justAccepted = acceptedReference('2026-11-24T10:22:41.417Z', '2026-11-25T05:38:49.555Z');
  assert.equal(chinaDailyIsDue(justAccepted,'2026-11-25T14:00:00Z'),true);
  assert.throws(()=>chinaDailyIsDue(justAccepted,'2026-11-24T16:59:59Z'),/clock_before_acceptance/);
  // A valid accepted receipt cannot precede its source observation: malformed
  // source chronology is rejected by receipt validation before the due check.
  const futureSource = acceptedReference('2026-11-26T14:00:00Z', '2026-11-26T13:00:00Z');
  assert.throws(() => chinaDailyIsDue(futureSource, '2026-11-26T13:30:00Z'), /china_state_host_binding/);
});

test('a live foreign lease skips daily work without mutation', async () => {
  const f = await fixture(), state = createChinaState({storage: f.storage, now: () => nextAt});
  await state.acquireLease({previous: await state.read('lease'), owner: owner(9), nonce: 'e'.repeat(32), expiresAt: '2026-11-24T13:00:00Z'});
  const count = f.storage.writes.length, result = await runChinaDailyCycle(f.args);
  assert.equal(result.status, 'lease_busy'); assert.equal(result.published, false);
  assert.equal(f.storage.writes.length, count); assert.deepEqual(f.events, []);
});

test('a fresh scheduled window skips preparation while an explicit manual cycle still publishes through the normal gates', async () => {
  const f = await fixture();
  await runChinaDailyCycle(f.args);
  const prior = await f.storage.read('accepted'), events = [], nonce = 'f'.repeat(32);
  assert.equal(chinaDailyIsDue(prior.value.current, nextAt), false);
  const args = {...f.args, owner: owner(4), nonce,
    async prepare(input) {
      events.push('prepare');
      assert.deepEqual(input.sourceSelection.generation, prior.value.current);
      await input.assertAuthority(); return prepared(input.sourceSelection.generation, 4);
    },
    async stageRelease(input) {
      events.push('stage'); assert.deepEqual(input.candidate, candidate(4));
      assert.deepEqual(await f.storage.read('accepted'), prior);
      await input.assertAuthority();
      return {candidate: input.candidate,
        async activate({intent, reservation, assertAuthority}) {
          events.push('activate'); await assertAuthority();
          assert.equal((await f.storage.read('accepted')).etag, reservation.etag);
          assert.equal(intent.value.nonce, nonce);
          return {kind: 'accepted', evidence: acceptance(input.candidate, nonce, nextAt)};
        },
        async close() { events.push('close'); },
      };
    },
  };
  const scheduled = await runChinaDailyCycle({...args, owner: owner(3), nonce: 'e'.repeat(32), trigger: 'schedule'});
  assert.equal(scheduled.status, 'not_due'); assert.equal(scheduled.published, false);
  assert.equal(scheduled.sourcePrepared, false); assert.equal(scheduled.leaseReleased, true);
  assert.deepEqual(events, []); assert.deepEqual(await f.storage.read('accepted'), prior);
  const manual = await runChinaDailyCycle({...args, trigger: 'manual'});
  assert.equal(manual.status, 'accepted'); assert.equal(manual.published, true);
  assert.equal(manual.leaseReleased, true); assert.equal(manual.applicationBuilds, 0);
  assert.deepEqual(events, ['prepare', 'stage', 'activate', 'close']);
  const current = (await f.storage.read('accepted')).value;
  assert.equal(current.current.generationId, candidate(4).generationId);
  assert.equal(current.current.runtimeSha, prior.value.current.runtimeSha);
  assert.equal(current.current.imageId, prior.value.current.imageId);
  assert.deepEqual(current.rollback, prior.value.current);
});

test('a queued manual catch-up rechecks the accepted source under its lease after the scheduled cycle finishes', async () => {
  const f = await fixture(), invocation = {...f.args.invocation, event: 'push'};
  assert.equal(chinaDailyIsDue(f.first.accepted.value.current, nextAt), true);
  const queued = {...f.args, invocation, owner: owner(3), nonce: 'e'.repeat(32), trigger: 'manual', onlyIfDue: true,
    prepare: async () => assert.fail('the queued catch-up must not collect an already refreshed source'),
    stageRelease: async () => assert.fail('the queued catch-up must not stage a duplicate generation')};
  const automatic = await runChinaDailyCycle({...f.args, trigger: 'schedule'});
  assert.equal(automatic.status, 'accepted');
  const fresh = await f.storage.read('accepted'), writes = f.storage.writes.length, before = copy(invocation);
  const catchUp = await runChinaDailyCycle(queued);
  assert.equal(catchUp.status, 'not_due'); assert.equal(catchUp.onlyIfDue, true);
  assert.equal(catchUp.sourcePrepared, false); assert.equal(catchUp.published, false); assert.equal(catchUp.leaseReleased, true);
  assert.deepEqual(await f.storage.read('accepted'), fresh); assert.deepEqual(invocation, before);
  assert.deepEqual(f.storage.writes.slice(writes).map(row => row.name), ['lease', 'lease']);
  assert.deepEqual(f.events, ['prepare', 'stage', 'activate', 'close']);
});

test('a due manual catch-up follows the ordinary preparation reservation activation and acceptance once', async () => {
  const f = await fixture(), invocation = {...f.args.invocation, event: 'push'}, prepare = f.args.prepare;
  const report = await runChinaDailyCycle({...f.args, invocation, trigger: 'manual', onlyIfDue: true,
    prepare: async input => { assert.equal(input.invocation, invocation); assert.equal(input.invocation.event, 'push'); return prepare(input); }});
  assert.equal(report.status, 'accepted'); assert.equal(report.onlyIfDue, true); assert.equal(report.published, true);
  assert.equal(report.sourcePrepared, true); assert.equal(report.leaseReleased, true); assert.equal(report.applicationBuilds, 0);
  assert.deepEqual(f.events, ['prepare', 'stage', 'activate', 'close']);
  const accepted = (await f.storage.read('accepted')).value;
  assert.equal(accepted.current.generationId, candidate(2).generationId);
  assert.deepEqual(accepted.rollback, f.first.accepted.value.current);
  assert.equal(accepted.current.runtimeSha, f.first.accepted.value.current.runtimeSha);
  assert.equal(accepted.current.imageId, f.first.accepted.value.current.imageId);
});

test('a prepared result with the wrong predecessor or unverified fresh source cannot reach release staging', async () => {
  for (const mutate of [value => { value.sourceInput.receiptSha256 = 'a'.repeat(64); },
    value => { value.source.supplierLatestVerified = false; }, value => { value.source.sourceCursor = 1; }]) {
    const f = await fixture(), prepare = f.args.prepare;
    f.args.prepare = async args => { const output = await prepare(args); mutate(output); return output; };
    await assert.rejects(runChinaDailyCycle(f.args), /source_predecessor|source_not_complete/);
    assert.deepEqual(f.events, ['prepare']); assert.deepEqual(await f.storage.read('accepted'), f.first.accepted);
  }
});

test('cleanup runs after committed acceptance under the current lease and a failure cannot undo publication', async () => {
  const f = await fixture(); let attempts = 0;
  f.args.afterAccepted = async ({previousAccepted, accepted, intent, readState, assertAuthority}) => {
    attempts++; assert.deepEqual(previousAccepted, f.first.accepted);
    assert.equal(accepted.value.current.generationId, candidate(2).generationId); assert.equal(intent.value.status, 'committed');
    assert.equal((await f.storage.read('lease')).value.status, 'held');
    await assertAuthority(); assert.deepEqual(await readState(), {accepted, intent});
    const error = Error('china_gc_delete_outcome_unknown');
    error.report = {status: 'needs_reconciliation', uncertainKey: 'private-object-must-not-be-logged'}; throw error;
  };
  const result = await runChinaDailyCycle(f.args);
  assert.equal(result.status, 'accepted'); assert.equal(result.published, true); assert.equal(attempts, 1);
  assert.deepEqual(result.retention, {completed: false, status: 'needs_reconciliation', errorCode: 'china_gc_delete_outcome_unknown'});
  assert.ok(!JSON.stringify(result).includes('private-object')); assert.equal(result.leaseReleased, true);
});

test('host container-retirement failure is reported after commit without cancelling the accepted data or private cleanup', async () => {
  const f = await fixture(), stage = f.args.stageRelease; let gc = false;
  f.args.stageRelease = async input => ({...await stage(input), async afterCommit({accepted, assertAuthority}) {
    await assertAuthority(); assert.equal(accepted.value.current.generationId, candidate(2).generationId); throw Error('host_cleanup_failure');
  }});
  f.args.afterAccepted = async () => { gc = true; return {market: 'china', completed: true, status: 'no_previous_rollback', deletedObjects: 0}; };
  const result = await runChinaDailyCycle(f.args);
  assert.equal(result.published, true); assert.equal(result.hostCleanupPending, true); assert.equal(gc, true);
  assert.equal((await f.storage.read('accepted')).value.current.generationId, candidate(2).generationId);
});

test('preparation records the old cleanup witness first but cleanup transport failure is not a source refresh gate', async () => {
  const f = await fixture();
  f.args.resumeCleanup = async ({readState, assertAuthority}) => {
    f.events.push('enqueue'); await assertAuthority();
    assert.deepEqual(await readState(), f.first); assert.equal((await f.storage.read('lease')).value.status, 'held');
    return {market: 'china', completed: false, status: 'paused', witnessRemembered: false,
      errorCode: 'china_gc_queue_storage_transport'};
  };
  f.args.afterAccepted = async ({assertAuthority}) => {
    f.events.push('drain'); await assertAuthority();
    return {market: 'china', completed: true, status: 'complete', witnessRemembered: true,
      pending: 0, collected: 1, filesDeleted: 2, freedBytes: 512};
  };
  const result = await runChinaDailyCycle(f.args);
  assert.equal(result.published, true); assert.equal(result.retentionResume.completed, false);
  assert.equal(result.retentionResume.witnessRemembered, false);
  assert.equal(result.retentionResume.errorCode, 'china_gc_queue_storage_transport');
  assert.deepEqual(f.events, ['enqueue', 'prepare', 'stage', 'activate', 'close', 'drain']);
  assert.deepEqual(result.retention, {status: 'complete', completed: true, witnessRemembered: true,
    collected: 1, pending: 0, filesDeleted: 2, freedBytes: 512});
  assert.ok(!JSON.stringify(result).includes('private-cleanup'));
});

async function dailyImageCleanupFixture() {
  const f = await fixture(); await runChinaDailyCycle(f.args);
  const previous = await f.storage.read('accepted'), nonce = 'c'.repeat(32);
  f.events.length = 0; f.storage.writes.length = 0;
  f.args = {...f.args, owner: owner(3), nonce, trigger: 'manual',
    async prepare(input) {
      f.events.push('prepare'); await input.assertAuthority(); assert.deepEqual(input.sourceSelection.generation, previous.value.current);
      return prepared(input.sourceSelection.generation, 3);
    },
    async stageRelease(input) {
      f.events.push('stage'); await input.assertAuthority(); assert.deepEqual(input.candidate, candidate(3));
      return {candidate: input.candidate,
        async activate({assertAuthority}) { f.events.push('activate'); await assertAuthority();
          return {kind: 'accepted', evidence: acceptance(input.candidate, nonce, nextAt)}; },
        async afterCommit({assertAuthority}) { f.events.push('retire'); await assertAuthority();
          return {completed: true, retiredContainers: 1, filesDeleted: 2, freedBytes: 256}; },
        async close() { f.events.push('close'); },
      };
    }};
  return {...f, previous};
}
function protectedImageReport(publication) {
  const target = publication.intent.value.previous.value.rollback;
  return {version: 1, kind: 'china-terminal-app-image-cleanup-v1', completed: true, status: 'protected', uncertain: false,
    imagesRemoved: 0, runtimeSha: target.runtimeSha, imageId: target.imageId, witnessSha256: digest(publication),
    diskFreeBytesBefore: 4096, diskFreeBytesAfter: 4096, measuredFreeBytesChange: 0, reason: 'current_or_rollback'};
}

test('daily terminal image phase uses its committed witness after closing the host and protects the reused image', async () => {
  const f = await dailyImageCleanupFixture(); let calls = 0;
  f.args.retireTerminalAppImage = async input => {
    calls++; f.events.push('image'); assert.equal(f.events.at(-2), 'close');
    assert.equal((await f.storage.read('lease')).value.status, 'held'); await input.assertAuthority();
    assert.deepEqual(await input.readState(), input.publication);
    assert.equal(inspectChinaPublicationState(input.publication).status, 'resolved');
    const target = input.publication.intent.value.previous.value.rollback;
    assert.equal(target.imageId, input.publication.accepted.value.current.imageId);
    assert.equal(target.imageId, input.publication.accepted.value.rollback.imageId);
    return protectedImageReport(input.publication);
  };
  f.args.afterAccepted = async ({assertAuthority}) => {
    f.events.push('retention'); await assertAuthority();
    return {market: 'china', completed: true, status: 'complete', deletedObjects: 0};
  };
  const result = await runChinaDailyCycle(f.args);
  assert.equal(result.status, 'accepted'); assert.equal(result.published, true); assert.equal(calls, 1);
  assert.deepEqual(f.events, ['prepare', 'stage', 'activate', 'retire', 'close', 'image', 'retention']);
  assert.equal(result.appImageCleanup.status, 'protected'); assert.equal(result.appImageCleanup.imagesRemoved, 0);
  assert.equal(result.appImageCleanupPending, undefined); assert.equal(result.leaseReleased, true);
  assert.equal(result.applicationBuilds, 0); assert.equal(result.encyclopediaWrites, 0); assert.equal(result.otherMarketWrites, 0);
  assert.equal(result.deletions, 0);
});

test('daily acceptance and private retention survive a separate image cleanup failure or uncertain primary close', async () => {
  for (const failure of ['cleanup', 'close']) {
    const f = await dailyImageCleanupFixture(); let calls = 0, retained = 0;
    const stage = f.args.stageRelease;
    if (failure === 'close') f.args.stageRelease = async input => ({...await stage(input),
      async close() { throw Error('private-close-output'); }});
    f.args.retireTerminalAppImage = async () => { calls++; throw Error('private-image-output'); };
    f.args.afterAccepted = async ({assertAuthority}) => { retained++; await assertAuthority();
      return {market: 'china', completed: true, status: 'complete', deletedObjects: 0}; };
    const result = await runChinaDailyCycle(f.args);
    assert.equal(result.status, 'accepted'); assert.equal(result.published, true); assert.equal(result.completed, true);
    assert.equal(result.appImageCleanupPending, true); assert.equal(result.appImageCleanup.completed, false);
    assert.equal(result.appImageCleanup.status, 'pending'); assert.equal(result.leaseReleased, true);
    assert.equal(retained, 1); assert.equal(calls, failure === 'close' ? 0 : 1);
    assert.equal(JSON.stringify(result).includes('private-'), false);
    assert.equal((await f.storage.read('accepted')).value.current.generationId, candidate(3).generationId);
  }
});

test('daily initial publication with no displaced rollback has no application-image cleanup call', async () => {
  const f = await fixture();
  f.args.retireTerminalAppImage = async () => assert.fail('no eligible terminal image witness');
  const result = await runChinaDailyCycle(f.args);
  assert.equal(result.status, 'accepted'); assert.equal(result.appImageCleanup, undefined);
  assert.equal(result.appImageCleanupBeforeReserve, undefined);
});

test('China 67: suspend and recheck authority once after a sustained connection outage', async t => {
  for (const mode of ['recover', 'intent', 'outage', 'changed', 'expired', 'denied']) await t.test(mode, async t => {
    const f = await fixture(), prepare = f.args.prepare, read = f.storage.read.bind(f.storage);
    let armed = false, pauses = 0, failures = 0;
    const before = publicationWrites(f);
    f.storage.read = async name => {
      if (armed && name === (mode === 'intent' ? 'intent' : 'lease')) {
        failures++;
        armed = mode === 'outage';
        throw dailyHeartbeatFailure(dailyHeartbeatFacts({target:name, part:'acl', cause:'UND_ERR_CONNECT_TIMEOUT'}),
          mode === 'denied' ? 'china_state_object_acl' : 'china_state_storage_transport');
      }
      return read(name);
    };
    f.args.prepare = async input => {
      const timer = t.mock.method(globalThis, 'setTimeout', (resolve, ms) => {
        assert.equal(ms, 30000); pauses++;
        const observed = f.storage.objects.get('lease');
        if (mode === 'changed') f.storage.objects.set('lease', {...observed, etag:'"foreign"'});
        if (mode === 'expired') f.clock(new Date(Date.parse(observed.value.expiresAt)+1).toISOString());
        resolve();
      });
      armed = true;
      try { await input.assertAuthority(); } finally { timer.mock.restore(); armed = false; }
      return prepare(input);
    };
    if (['recover','intent'].includes(mode)) assert.equal((await runChinaDailyCycle(f.args)).status,'accepted');
    else {
      await assert.rejects(runChinaDailyCycle(f.args));
      assert.equal(publicationWrites(f), before);
    }
    assert.equal(pauses, mode === 'denied' ? 0 : 1);
    assert.equal(failures, mode === 'outage' ? 2 : 1);
  });
});

test('68 can stage only against the pinned predecessor, pricing plan and original daily window', async () => {
  const {china68ForWindow} = await import('../scripts/catalog-next/daily-controller.mjs');
  const {default:r} = await import('../scripts/catalog-next/china-prepared-68.json', {with:{type:'json'}});
  const at = '2026-12-16T18:00:00.000Z';
  const current = {...r.sourceInput, imageId: 'sha256:' + '4'.repeat(64)}; delete current.kind;
  const candidate = china68ForWindow(current, r.runtime, at);
  assert.equal(candidate.privateGeneration.generationId, 'gen_china_49798671540_1');
  assert.equal(candidate.published, false);
  for (const key of ['generationId','receiptSha256','runtimeSha'])
    assert.equal(china68ForWindow({...current,[key]:'other'},r.runtime,at), null);
  for (const key of Object.keys(r.runtime))
    assert.equal(china68ForWindow(current,{...r.runtime,[key]:'other'},at), null);
  for (const when of ['2026-12-16T16:00:00.000Z','2026-12-17T14:00:00.000Z'])
    assert.equal(china68ForWindow(current,r.runtime,when), null);
  assert.throws(() => china68ForWindow({...current,sourceCursor:0},r.runtime,at), /source_predecessor/);
});

test('separate preparation cannot publish, switch host, or repeat collection in the activation queue',async()=>{
  const f=await fixture(), prep=memoryStorage();
  const storage={assertPrivateBucket:f.storage.assertPrivateBucket,
    read:k=>k==='lease'?prep.read(k):f.storage.read(k),
    compareAndSwap:(k,...args)=>{assert.equal(k,'lease');return prep.compareAndSwap(k,...args);}};
  const prior=await f.storage.read('lease');
  const result=await runChinaDailyCycle({...f.args,storage,preparationOnly:true});
  assert.equal(result.status,'prepared');assert.equal(result.published,false);
  assert.equal(result.leaseReleased,true);
  assert.deepEqual(await f.storage.read('lease'),prior);
  assert.deepEqual(f.events,['prepare']);
  const handoff={...result,prepared:prepared(f.first.accepted.value.current)};
  const accepted=await runChinaDailyCycle({...f.args,handoff,prepare:async()=>assert.fail('second collection')});
  assert.equal(accepted.status,'accepted');
  assert.deepEqual(f.events,['prepare','stage','activate','close']);
});

test('a changed publication or a mismatched preparation cannot be activated',async()=>{
  for(const bad of ['parentAccepted','parentIntent','owner']){
    const f=await fixture();
    const handoff={status:'prepared',parentAccepted:f.first.accepted.sha256,parentIntent:f.first.intent.sha256,
      prepared:prepared(f.first.accepted.value.current)};
    if(bad==='owner')handoff.prepared.privateGeneration.owner=owner(3);
    else handoff[bad]='e'.repeat(64);
    await assert.rejects(runChinaDailyCycle({...f.args,handoff}),/prepared_parent_changed|prepared_binding/);
    assert.deepEqual(f.events,[]);
    assert.deepEqual(await f.storage.read('accepted'),f.first.accepted);
  }
});

test('preparation error never reconciles host state or triggers retirement',async()=>{
  const f=await fixture();
  await assert.rejects(runChinaDailyCycle({...f.args,preparationOnly:true,
    prepare:async()=>{throw Error('china_prepare_fixture');},
    retirePreviousHost:async()=>assert.fail('retirement in preparation')}),/china_prepare_fixture/);
  assert.deepEqual(f.events,[]);
  assert.deepEqual(await f.storage.read('accepted'),f.first.accepted);
});

for(const timing of ['during','pending','queued'])test('private collection survives a verified site-only switch: '+timing,async()=>{
  const f=await fixture(), prep=memoryStorage(), original=f.first.accepted.value.current;
  const storage={assertPrivateBucket:f.storage.assertPrivateBucket,
    read:k=>k==='lease'?prep.read(k):f.storage.read(k),
    compareAndSwap:(k,...args)=>{assert.equal(k,'lease');return prep.compareAndSwap(k,...args);}};
  const code={...candidate(),runtimeSha:'7'.repeat(40),imageId:'sha256:'+'8'.repeat(64)};
  let finish;
  async function install(){
    const state=createChinaState({storage:f.storage,now:()=>nextAt}),nonce='c'.repeat(32);
    const lease=await state.acquireLease({previous:await state.read('lease'),owner:owner(3),nonce,expiresAt:'2026-11-24T13:00:00Z'});
    const reservation=await state.reserve({lease,previous:f.first.accepted,previousIntent:f.first.intent,candidate:code,transition:'code-update'});
    finish=async()=>{
    const evidence=acceptance(code,nonce,nextAt);
    const raw=Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(evidence.hostReceiptBase64,'base64')),
      transition:'code-update',previousAcceptedETag:f.first.accepted.etag,previousAcceptedStateSha256:f.first.accepted.sha256,
      retainedRuntimeSha:original.runtimeSha,retainedImageId:original.imageId}));
    await state.commit({lease,...reservation,evidence:{...evidence,hostReceiptBase64:raw.toString('base64'),hostReceiptSha256:hash(raw)}});
    await state.releaseLease({lease});
    };
  }
  const result=await runChinaDailyCycle({...f.args,storage,preparationOnly:true,async prepare({assertAuthority}){
    if(timing!=='queued')await install();
    await assertAuthority();
    if(timing==='during')await finish();
    await assertAuthority();
    return prepared(original);
  }});
  if(timing==='queued')await install();
  if(timing!=='during')await finish();
  const handoff={...result,prepared:prepared(original)};
  if(timing==='during'){
  assert.equal(result.parentAccepted,(await f.storage.read('accepted')).sha256);
  assert.equal(result.sourceParentAccepted,f.first.accepted.sha256);
  for(const sourceParentAccepted of [undefined,hash("wrong")]){
    await assert.rejects(runChinaDailyCycle({...f.args,handoff:{...handoff,sourceParentAccepted}}),/source_predecessor/);
    assert.deepEqual(f.events,[]);
  }
  }else{
    assert.equal(result.parentAccepted,f.first.accepted.sha256);
    assert.equal(result.awaitingSiteCommit===true,timing==='pending');
    for(const bad of [{parentIntent:hash('changed')},{preparationStamp:undefined},{parentAccepted:hash('wrong')},
      {awaitingSiteCommit:timing!=='pending'},{sourceParentAccepted:f.first.accepted.sha256}]){
      await assert.rejects(runChinaDailyCycle({...f.args,handoff:{...handoff,...bad}}),/prepared_parent_changed/);
      assert.deepEqual(f.events,[]);
    }
  }
  const installed=await runChinaDailyCycle({...f.args,handoff,prepare:async()=>assert.fail('recollection'),
    stageRelease:async({candidate:next})=>{
      assert.deepEqual(next,{...candidate(2),runtimeSha:code.runtimeSha,imageId:code.imageId});
      return {candidate:next,async activate({assertAuthority}){
        await assertAuthority();return {kind:'accepted',evidence:acceptance(next,nextNonce,nextAt)};
      },async close(){}};
    }});
  assert.equal(installed.status,'accepted');
  const accepted=(await f.storage.read('accepted')).value;
  assert.equal(accepted.current.runtimeSha,code.runtimeSha);
  assert.equal(accepted.rollback.imageId,code.imageId);
});

test('queued preparation never follows a replacement of China data',async()=>{
  const f=await fixture(),prep=memoryStorage();
  const storage={assertPrivateBucket:f.storage.assertPrivateBucket,
    read:k=>k==='lease'?prep.read(k):f.storage.read(k),
    compareAndSwap:(k,...args)=>{assert.equal(k,'lease');return prep.compareAndSwap(k,...args);}};
  const result=await runChinaDailyCycle({...f.args,storage,preparationOnly:true});
  const handoff={...result,prepared:prepared(f.first.accepted.value.current)};
  assert.ok(result.preparationStamp);
  await runChinaDailyCycle({...f.args,nonce:'d'.repeat(32),stageRelease:async({candidate:next})=>({
    candidate:next,async activate(){return {kind:'accepted',evidence:acceptance(next,'d'.repeat(32),nextAt)};},async close(){}
  })});
  const accepted=await f.storage.read('accepted');
  assert.equal((await runChinaDailyCycle({...f.args,handoff})).status,'not_due');
  await assert.rejects(runChinaDailyCycle({...f.args,handoff,trigger:'manual',nonce:'e'.repeat(32)}),/prepared_parent_changed/);
  assert.deepEqual(await f.storage.read('accepted'),accepted);
});

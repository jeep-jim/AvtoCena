import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const RUN_ID = '52474414565';
const STAGED_SHA256 = '1002e21451bf6034ae5f3b1c9e1689257b6c9eb92ae9f0d8997dcd50a5a1ccb5';
const iso = value => typeof value === 'string' && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString() === value;
const id = value => typeof value === 'string' && /^gen_china_[1-9]\d{0,19}_[1-9]\d{0,5}$/.test(value);
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const need = (condition, code) => assert.ok(condition, 'china_registry_audit_' + code);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export function auditChinaRegistryRetirement({staged, before, after, host, queue, observedAt}) {
  const {proposed, legacyPrecondition, web} = staged;
  need(staged.kind === 'china-registry-migration-stage-v1' && staged.status === 'staged' &&
    staged.cutoverAuthorized === false && staged.deletionPermitted === false, 'staged_record');
  const required = [proposed.current.generationId, proposed.rollback.generationId,
    legacyPrecondition.current, legacyPrecondition.rollback];
  need(required.every(id) && new Set(required).size === 4 && Array.isArray(staged.protectedGenerationIds) &&
    staged.protectedGenerationIds.every(id) && required.every(generation => staged.protectedGenerationIds.includes(generation)),
  'staged_protection');
  need(before?.inspection === 'resolved' && before.pending === false && before.intentStatus === 'aborted'
    && before.leaseStatus === 'released' && before.current === legacyPrecondition.current &&
    before.rollback === legacyPrecondition.rollback && before.binding?.accepted === legacyPrecondition.acceptedFingerprint
    && before.binding?.intent === legacyPrecondition.intentFingerprint && hash(before.binding?.lease)
    && Array.isArray(before.protected) && before.protected.every(id)
    && [before.current, before.rollback].every(generation => before.protected.includes(generation)), 'native_binding');
  assert.deepEqual(after, before, 'china_registry_audit_native_changed');

  need(host?.kind === 'china-host-cutover-bindings-v1' && Array.isArray(host.references) &&
    host.references.length > 1 && host.references.length <= 100, 'host_shape');
  for (const ref of host.references) {
    need(id(ref.generationId) && hash(ref.manifestSha256) && ref.readOnly === true &&
      typeof ref.active === 'boolean' && typeof ref.running === 'boolean' &&
      typeof ref.imagePresent === 'boolean', 'host_reference');
  }
  const active = host.references.filter(ref => ref.active);
  const sameMount = (ref, target) => ref.generationId === target.generationId &&
    ref.manifestSha256 === target.generationManifestSha256 && ref.webReleaseSha === web.releaseSha &&
    ref.imageId === web.imageId && ref.storageLayout === 'verified' && ref.imagePresent;
  need(active.length === 1 && active[0].running && sameMount(active[0], proposed.current), 'active_mount');
  need(host.references.some(ref => !ref.active && sameMount(ref, proposed.rollback)), 'rollback_mount');

  need(typeof queue?.queuePresent === 'boolean' && Array.isArray(queue.tasks) &&
    (queue.queuePresent ? Number.isSafeInteger(queue.revision) && queue.revision > 0
      : queue.revision === null && queue.tasks.length === 0), 'queue_shape');
  const protectedIds = new Set([...staged.protectedGenerationIds, ...before.protected,
    ...host.references.map(ref => ref.generationId)]);
  const protectedPending = [], pendingOutsideProtection = [], collected = [];
  const seen = new Set();
  for (const task of queue.tasks) {
    const {generationId, phase} = task;
    need(id(generationId) && !seen.has(generationId) && ['pending', 'collected'].includes(phase), 'queue_task');
    seen.add(generationId);
    if (phase === 'collected') collected.push(generationId);
    else if (protectedIds.has(generationId)) protectedPending.push(generationId);
    else pendingOutsideProtection.push(generationId);
  }
  need(iso(observedAt), 'clock');
  return {version:1,kind:'china-registry-retirement-audit-v1',status:'observed',observedAt,
    active:proposed.current.generationId,rollback:proposed.rollback.generationId,
    nativeCurrent:before.current,nativeRollback:before.rollback,protectedGenerationIds:[...protectedIds].sort(),
    queuePresent:queue.queuePresent,queueRevision:queue.revision,
    protectedPending:protectedPending.sort(),pendingOutsideProtection:pendingOutsideProtection.sort(),
    collected:collected.sort(),stateWrites:0,cutoverAuthorized:false,deletionPermitted:false};
}

export function fetchChinaRegistryAuditObject(url, options, fetcher = fetch) {
  need(options?.method === 'GET' && new URL(url).origin === 'https://s3.regru.cloud', 'readonly');
  return fetcher(url, {...options, redirect:'error'});
}

async function readJson(filename) {
  const raw = await readFile(filename);
  need(raw.length > 0 && raw.length <= 128 * 1024, 'input_size');
  return JSON.parse(raw);
}

async function run(args) {
  need(args.length === 3, 'arguments');
  const [{captureChinaNativeSnapshot},{createPrivateChinaRegistryStageStorage},
    {createChinaGenerationGcQueueStorage,observeChinaGenerationGcQueue}] = await Promise.all([
    import('./china-cutover-evidence.mjs'),import('./private-storage.mjs'),import('./china-generation-gc-queue.mjs'),
  ]);
  const storage = createPrivateChinaRegistryStageStorage({runId:RUN_ID,fetcher:fetchChinaRegistryAuditObject});
  need((await storage.assertPrivateBucket())?.verified === true, 'privacy');
  const staged = await storage.read();
  need(Buffer.isBuffer(staged.data) && digest(staged.data) === STAGED_SHA256, 'staged_digest');
  const queue = createChinaGenerationGcQueueStorage({fetcher:fetchChinaRegistryAuditObject,
    assertAuthority:() => { throw new Error('china_registry_audit_readonly'); }});
  const [before, host, inventory] = await Promise.all([readJson(args[0]),readJson(args[1]),
    observeChinaGenerationGcQueue({assertPrivateBucket:queue.assertPrivateBucket,
      readQueue:queue.readQueue,readTask:queue.readTask})]);
  const report = auditChinaRegistryRetirement({staged:JSON.parse(staged.data),before,host,queue:inventory,
    after:await captureChinaNativeSnapshot(),observedAt:new Date().toISOString()});
  await writeFile(args[2], JSON.stringify({...report,stagedSha256:STAGED_SHA256})+'\n', {flag:'wx',mode:0o600});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).catch(error => {
    console.error(/^china_(?:registry_audit|gc_queue|private_storage|state)_[a-z_]+$/.test(error.message)
      ? error.message : 'china_registry_audit_failed');
    process.exitCode = 1;
  });
}

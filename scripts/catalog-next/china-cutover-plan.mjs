import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {CHINA_CUTOVER_52333824895, CHINA_CUTOVER_52474414565} from './china-cutover-evidence.mjs';
import {readChinaLivePublicationPair} from './china-live-publication-pair.mjs';

const generation = /^gen_china_[1-9]\d*_[1-9]\d*$/;
const digest = /^[a-f0-9]{64}$/;
const profiles = Object.freeze({
  [CHINA_CUTOVER_52333824895.activeId]: CHINA_CUTOVER_52333824895,
  [CHINA_CUTOVER_52474414565.activeId]: CHINA_CUTOVER_52474414565,
});
const legacyCurrent = 'gen_china_51359439114_1';
const legacyRollback = 'gen_china_51118319801_1';
const timestamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString() === value;

function checkedArchive(archive, reference, kind) {
  assert.ok(archive?.kind === kind && archive.completed === true && archive.storageWrites === 0
    && archive.filesVerified === 8 && archive.sqliteVerified === 2
    && archive.generationId === reference.generationId && archive.rows === reference.rows
    && archive.sourceObservedAt === reference.sourceObservedAt
    && archive.manifestSha256 === reference.generationManifestSha256
    && archive.receiptSha256 === reference.receiptSha256, 'archive_binding');
}

/** Construct the proposed pair and its protected closure from authenticated
 * workflow archives. A later writer must re-read REG and the host under its
 * own authority, then condition its transition on these exact observations. */
export function buildChinaRegistryMigrationPlan({publication, witness, activeArchive, rollbackArchive}) {
  const {status, ...pair} = publication ?? {};
  const profile = Object.hasOwn(profiles, pair.active?.generationId) ? profiles[pair.active.generationId] : null;
  assert.ok(profile && status === 'observed'
    && readChinaLivePublicationPair('CHINA_PUBLICATION_PAIR ' + JSON.stringify(pair), {
      generationId: profile.activeId, manifest: profile.activeManifest,
    }).status === 'observed'
    && pair.webReleaseSha === profile.activeRelease && pair.webImageId === profile.activeImage, 'publication_binding');
  assert.deepEqual(pair.active, {
    generationId: profile.activeId,
    generationManifestSha256: profile.activeManifest,
    receiptSha256: profile.activeReceipt,
    sourceDescriptorSha256: profile.activeDescriptor,
    runtimeSha: profile.activeRuntime,
    sourceObservedAt: profile.activeObservedAt,
    sourceCursor: profile.activeCursor,
    owner: profile.activeOwner,
    rows: profile.activeRows,
  }, 'publication_binding');
  assert.deepEqual(pair.rollback, {
    generationId: profile.previousId,
    generationManifestSha256: profile.previousManifest,
    receiptSha256: profile.previousReceipt,
    sourceDescriptorSha256: profile.previousDescriptor,
    runtimeSha: profile.previousRuntime,
    sourceObservedAt: profile.previousObservedAt,
    sourceCursor: profile.previousCursor,
    owner: profile.previousOwner,
    rows: profile.previousRows,
  }, 'publication_binding');
  checkedArchive(activeArchive, pair.active, 'china-active-storage-verification-v1');
  checkedArchive(rollbackArchive, pair.rollback, profile.previousArchiveKind ?? 'china-rollback-storage-verification-v1');
  if (profile.previousArchiveKind === 'china-active-storage-verification-v1')
    assert.ok(rollbackArchive.cutoverAuthorized === false && rollbackArchive.deletionPermitted === false, 'archive_binding');
  assert.ok(activeArchive.cutoverAuthorized === false && activeArchive.deletionPermitted === false, 'active_archive_authority');

  const legacy = witness?.native;
  assert.ok(witness?.kind === 'china-cutover-evidence-v1' && witness.stateWrites === 0
    && witness.cutoverAuthorized === false && witness.deletionPermitted === false
    && timestamp(witness.observedAt) && Date.parse(witness.observedAt) >= Date.parse(pair.observedAt)
    && legacy?.current === legacyCurrent && legacy.rollback === legacyRollback
    && legacy.inspection === 'resolved' && legacy.intentStatus === 'aborted' && legacy.leaseStatus === 'released'
    && legacy.pending === false && digest.test(legacy.binding?.accepted ?? '') && digest.test(legacy.binding?.intent ?? ''),
  'legacy_binding');
  assert.ok(witness.active?.active === true && witness.active.running === true
    && witness.active.readOnly === true && witness.active.imagePresent === true
    && witness.active.generationId === pair.active.generationId
    && witness.active.manifestSha256 === pair.active.generationManifestSha256
    && witness.active.webReleaseSha === pair.webReleaseSha && witness.active.imageId === pair.webImageId
    && witness.predecessor?.generationId === pair.rollback.generationId
    && witness.predecessor.manifestSha256 === pair.rollback.generationManifestSha256
    && witness.predecessor.archiveReceiptSha256 === pair.rollback.receiptSha256
    && Array.isArray(witness.predecessor.retained) && witness.predecessor.retained.some(ref =>
      ref?.active === false && ref.readOnly === true && ref.imagePresent === true
      && ref.generationId === pair.rollback.generationId && ref.manifestSha256 === pair.rollback.generationManifestSha256
      && ref.webReleaseSha === pair.webReleaseSha && ref.imageId === pair.webImageId), 'host_binding');

  const required = [legacy.current, legacy.rollback, pair.active.generationId, pair.rollback.generationId];
  assert.ok(new Set(required).size === 4
    && Array.isArray(legacy.protected) && legacy.protected.includes(legacy.current) && legacy.protected.includes(legacy.rollback)
    && Array.isArray(witness.protectedGenerationIds) && witness.protectedGenerationIds.length <= 100
    && witness.protectedGenerationIds.every(id => typeof id === 'string' && generation.test(id))
    && [...required, ...legacy.protected].every(id => witness.protectedGenerationIds.includes(id)), 'protection_closure');

  return {
    version: 1,
    kind: 'china-registry-migration-plan-v1',
    market: 'china',
    legacyPrecondition: {current: legacy.current, rollback: legacy.rollback,
      acceptedFingerprint: legacy.binding.accepted, intentFingerprint: legacy.binding.intent},
    proposed: {current: pair.active, rollback: pair.rollback},
    web: {releaseSha: pair.webReleaseSha, imageId: pair.webImageId, observedAt: witness.observedAt},
    protectedGenerationIds: [...new Set(witness.protectedGenerationIds)].sort(),
    counts: {current: pair.active.rows, rollback: pair.rollback.rows},
    requiresFreshHostReadback: true,
    requiresLease: true,
    requiresConditionalWrites: true,
    cutoverAuthorized: false,
    deletionPermitted: false,
  };
}

async function run(args) {
  assert.equal(args.length, 5, 'arguments');
  const [publication, witness, activeArchive, rollbackArchive] = await Promise.all(
    args.slice(0, 4).map(async file => {
      const contents = await readFile(file);
      assert.ok(contents.length <= 128 * 1024, 'input_size');
      return JSON.parse(contents);
    }));
  const plan = buildChinaRegistryMigrationPlan({publication, witness, activeArchive, rollbackArchive});
  await writeFile(args[4], JSON.stringify(plan) + '\n', {mode: 0o600, flag: 'wx'});
  console.log(JSON.stringify({kind: plan.kind, current: plan.proposed.current.generationId,
    rollback: plan.proposed.rollback.generationId, protectedCount: plan.protectedGenerationIds.length,
    cutoverAuthorized: plan.cutoverAuthorized, deletionPermitted: plan.deletionPermitted}));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).catch(error => {
    const safe = new Set(['arguments', 'input_size', 'publication_binding', 'archive_binding',
      'active_archive_authority', 'legacy_binding', 'host_binding', 'protection_closure']);
    console.error(safe.has(error.message) ? error.message : 'china_registry_migration_plan_failed');
    process.exitCode = 1;
  });
}

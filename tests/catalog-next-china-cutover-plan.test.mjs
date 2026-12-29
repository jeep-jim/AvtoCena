import test from 'node:test';
import assert from 'node:assert/strict';
import {CHINA_CUTOVER_52333824895 as p} from '../scripts/catalog-next/china-cutover-evidence.mjs';
import {buildChinaRegistryMigrationPlan} from '../scripts/catalog-next/china-cutover-plan.mjs';

const legacyCurrent = 'gen_china_51359439114_1', legacyRollback = 'gen_china_51118319801_1';
function fixture() {
  const active = {generationId:p.activeId,generationManifestSha256:p.activeManifest,receiptSha256:p.activeReceipt,
    sourceDescriptorSha256:p.activeDescriptor,runtimeSha:p.activeRuntime,sourceObservedAt:p.activeObservedAt,
    sourceCursor:p.activeCursor,owner:structuredClone(p.activeOwner),rows:p.activeRows};
  const rollback = {generationId:p.previousId,generationManifestSha256:p.previousManifest,receiptSha256:p.previousReceipt,
    sourceDescriptorSha256:p.previousDescriptor,runtimeSha:p.previousRuntime,sourceObservedAt:p.previousObservedAt,
    sourceCursor:p.previousCursor,owner:structuredClone(p.previousOwner),rows:p.previousRows};
  const publication = {version:1,kind:'china-live-publication-pair-v1',market:'china',status:'observed',
    webReleaseSha:p.activeRelease,webImageId:p.activeImage,observedAt:'2026-12-28T18:25:00.000Z',active,rollback,deletionPermitted:false};
  const host = (ref, isActive) => ({active:isActive,running:isActive,readOnly:true,
    imagePresent:true,generationId:ref.generationId,manifestSha256:ref.generationManifestSha256,
    webReleaseSha:p.activeRelease,imageId:p.activeImage});
  const witness = {kind:'china-cutover-evidence-v1',stateWrites:0,cutoverAuthorized:false,deletionPermitted:false,
    observedAt:'2026-12-28T19:08:00.000Z',native:{current:legacyCurrent,rollback:legacyRollback,pending:false,
      inspection:'resolved',intentStatus:'aborted',leaseStatus:'released',protected:[legacyCurrent,legacyRollback],
      binding:{accepted:'a'.repeat(64),intent:'b'.repeat(64)}},active:host(active,true),
    predecessor:{generationId:p.previousId,manifestSha256:p.previousManifest,archiveReceiptSha256:p.previousReceipt,
      retained:[host(rollback,false)]},protectedGenerationIds:[legacyCurrent,legacyRollback,p.activeId,p.previousId,'gen_china_123456_2']};
  const archive = (ref,kind) => ({kind,completed:true,storageWrites:0,filesVerified:8,sqliteVerified:2,
    generationId:ref.generationId,rows:ref.rows,sourceObservedAt:ref.sourceObservedAt,
    manifestSha256:ref.generationManifestSha256,receiptSha256:ref.receiptSha256});
  return {publication,witness,activeArchive:{...archive(active,'china-active-storage-verification-v1'),
    cutoverAuthorized:false,deletionPermitted:false},rollbackArchive:archive(rollback,'china-rollback-storage-verification-v1')};
}

test('keeps both registry pairs and any additional protected generation in a read-only proposal', () => {
  const f=fixture(), plan=buildChinaRegistryMigrationPlan(f);
  assert.deepEqual(plan.proposed,{current:f.publication.active,rollback:f.publication.rollback});
  assert.deepEqual(plan.protectedGenerationIds,f.witness.protectedGenerationIds.toSorted());
  assert.equal(plan.legacyPrecondition.acceptedFingerprint,'a'.repeat(64));
  assert.equal(plan.legacyPrecondition.intentFingerprint,'b'.repeat(64));
  assert.equal(plan.cutoverAuthorized,false);
  assert.equal(plan.deletionPermitted,false);
  for(const field of ['requiresFreshHostReadback','requiresLease','requiresConditionalWrites'])assert.equal(plan[field],true);
});

const invalid = [
  ['substituted archive', f=>{f.activeArchive.receiptSha256='f'.repeat(64)}, /archive_binding/],
  ['wrong archive role', f=>{f.rollbackArchive.kind=f.activeArchive.kind}, /archive_binding/],
  ['incomplete restore', f=>{f.rollbackArchive.sqliteVerified=1}, /archive_binding/],
  ['active authority in input', f=>{f.activeArchive.deletionPermitted=true}, /active_archive_authority/],
  ['unfinished legacy writer', f=>{f.witness.native.pending=true}, /legacy_binding/],
  ['unbound legacy fingerprint', f=>{delete f.witness.native.binding.intent}, /legacy_binding/],
  ['wrong active pricing runtime', f=>{f.publication.active.runtimeSha='a'.repeat(40)}, /publication_binding/],
  ['wrong rollback pricing runtime', f=>{f.publication.rollback.runtimeSha='a'.repeat(40)}, /publication_binding/],
  ['wrong rollback cursor below active', f=>{f.publication.rollback.sourceCursor-=1}, /publication_binding/],
  ['wrong active date in pair and archive', f=>{
    f.publication.active.sourceObservedAt=f.activeArchive.sourceObservedAt='2026-12-28T17:03:00.000Z';
  }, /publication_binding/],
  ['wrong rollback date in pair and archive', f=>{
    f.publication.rollback.sourceObservedAt=f.rollbackArchive.sourceObservedAt='2026-12-27T14:59:00.000Z';
  }, /publication_binding/],
  ['wrong active count in pair and archive', f=>{
    f.publication.active.rows=f.activeArchive.rows=p.activeRows+1;
  }, /publication_binding/],
  ['wrong rollback count in pair and archive', f=>{
    f.publication.rollback.rows=f.rollbackArchive.rows=p.previousRows+1;
  }, /publication_binding/],
  ['readback predates publication', f=>{f.witness.observedAt='2026-12-28T18:24:59.999Z'}, /legacy_binding/],
  ['writable current mount', f=>{f.witness.active.readOnly=false}, /host_binding/],
  ['retained image missing', f=>{f.witness.predecessor.retained[0].imagePresent=false}, /host_binding/],
  ['old rollback omitted', f=>{f.witness.protectedGenerationIds=f.witness.protectedGenerationIds.filter(x=>x!==legacyRollback)}, /protection_closure/],
  ['rollback source rewound', f=>{f.publication.rollback.sourceCursor=p.activeCursor+1}, /publication_binding/],
];
for(const [label, alter, error] of invalid) test('rejects ' + label, () => {
  const f=fixture(); alter(f);
  assert.throws(() => buildChinaRegistryMigrationPlan(f),error);
});

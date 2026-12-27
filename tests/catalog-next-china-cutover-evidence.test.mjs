import assert from 'node:assert/strict';
import test from 'node:test';
import {bindChinaCutoverEvidence} from '../scripts/catalog-next/china-cutover-evidence.mjs';

function fixture() {
  const current = 'gen_china_51359439114_1';
  const activeId = 'gen_china_51984003330_1';
  const previous = 'gen_china_51953799444_1';
  const retained = 'gen_china_51889640742_1';
  const manifestSha256 = '4a6d0167307d201e0db709f8e089617fa907eb458a6e4e9cfb49fae042b0117f';
  const old = {current, rollback: 'gen_china_51300000000_1', pending: false,
    intentStatus: 'aborted', leaseStatus: 'released', inspection: 'resolved',
    protected: ['gen_china_51300000000_1', current],
    binding: {accepted: 'a'.repeat(64), intent: 'b'.repeat(64), lease: 'c'.repeat(64)}};
  const mount = (generationId, active, running, digest = 'd'.repeat(64)) =>
    ({generationId, active, running, manifestSha256: digest, readOnly: true, imagePresent: true,
      imageId: 'sha256:' + 'e'.repeat(64), webReleaseSha: 'f'.repeat(40)});
  return {
    before: old, after: structuredClone(old),
    host: {kind: 'china-host-cutover-bindings-v1', references: [
      mount(activeId, true, true), mount(previous, false, false, manifestSha256), mount(retained, false, true),
    ]},
    archive: {kind: 'china-rollback-storage-verification-v1', completed: true,
      generationId: previous, manifestSha256, filesVerified: 8, sqliteVerified: 2, rows: 226773, storageWrites: 0,
      receiptSha256: '78916e881eeeb6008e0497bbdb47389e658ddbef359f6b13ec302b526ba5c5ff'},
  };
}

test('binds live and old native references without granting cutover or deletion', () => {
  const result = bindChinaCutoverEvidence(fixture());
  assert.equal(result.active.generationId, 'gen_china_51984003330_1');
  assert.deepEqual(result.protectedGenerationIds, ['gen_china_51300000000_1', 'gen_china_51359439114_1',
    'gen_china_51889640742_1', 'gen_china_51953799444_1', 'gen_china_51984003330_1']);
  assert.equal(result.cutoverAuthorized, false);
  assert.equal(result.deletionPermitted, false);
});

test('rejects any mid-observation native change or unfinished intent', () => {
  const changed = fixture();
  changed.after.binding.lease = 'd'.repeat(64);
  assert.throws(() => bindChinaCutoverEvidence(changed), /changed during host observation/);
  const held = fixture();
  held.before.leaseStatus = held.after.leaseStatus = 'held';
  assert.throws(() => bindChinaCutoverEvidence(held), /known settled predecessor/);
});

test('requires the verified predecessor archive, its host manifest and a retained image', () => {
  const badArchive = fixture();
  badArchive.archive.generationId = badArchive.host.references[0].generationId;
  assert.throws(() => bindChinaCutoverEvidence(badArchive), /archive proof/);
  const hostMismatch = fixture();
  hostMismatch.host.references[1].manifestSha256 = '0'.repeat(64);
  assert.throws(() => bindChinaCutoverEvidence(hostMismatch), /retained, verified image/);
  const removedImage = fixture();
  removedImage.host.references[1].imagePresent = false;
  assert.throws(() => bindChinaCutoverEvidence(removedImage), /retained, verified image/);
});

test('fails closed if serving moved or a mount is writable', () => {
  const moved = fixture();
  moved.host.references[0].generationId = 'gen_china_1_1';
  assert.throws(() => bindChinaCutoverEvidence(moved), /active China mount changed/);
  const writeable = fixture();
  writeable.host.references[0].readOnly = false;
  assert.throws(() => bindChinaCutoverEvidence(writeable), /invalid host mount binding/);
});

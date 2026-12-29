import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {bindChinaCutoverEvidence, verifyChina52474414565Inputs, CHINA_CUTOVER_52121925920,
  CHINA_CUTOVER_52333824895, CHINA_CUTOVER_52474414565} from '../scripts/catalog-next/china-cutover-evidence.mjs';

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


function acceptedFixture() {
  const value = fixture();
  const p = CHINA_CUTOVER_52121925920;
  Object.assign(value.host.references[0], {
    generationId: p.activeId, manifestSha256: p.activeManifest, webReleaseSha: p.activeRelease,
  });
  Object.assign(value.host.references[1], {
    generationId: p.previousId, manifestSha256: p.previousManifest, storageLayout: 'verified',
  });
  Object.assign(value.archive, {
    generationId: p.previousId, manifestSha256: p.previousManifest, receiptSha256: p.previousReceipt,
    sourceObservedAt: p.previousObservedAt, rows: p.previousRows,
  });
  return value;
}

test('post-publication witness binds exact 52121925920 bytes and independently restored predecessor', () => {
  const result = bindChinaCutoverEvidence(acceptedFixture(), '52121925920');
  assert.equal(result.active.generationId, 'gen_china_52121925920_1');
  assert.equal(result.predecessor.generationId, 'gen_china_51984003330_1');
  assert.equal(result.cutoverAuthorized, false);
  assert.equal(result.deletionPermitted, false);
  assert.equal(result.stateWrites, 0);
});

test('post-publication witness rejects different active bytes, stale rows and native alias for the prior live mount', () => {
  const changed = acceptedFixture();
  changed.host.references[0].manifestSha256 = 'a'.repeat(64);
  assert.throws(() => bindChinaCutoverEvidence(changed, '52121925920'), /active China mount changed/);
  const stale = acceptedFixture();
  stale.archive.sourceObservedAt = '2026-12-27T16:00:00.000Z';
  assert.throws(() => bindChinaCutoverEvidence(stale, '52121925920'), /archive proof/);
  const alias = acceptedFixture();
  alias.host.references[1].storageLayout = 'native-receipt';
  assert.throws(() => bindChinaCutoverEvidence(alias, '52121925920'), /retained, verified image/);
});


test('the follow-up uses the immutable accepted report and only observes after restoring the actual predecessor', async () => {
  const workflow = await readFile(new URL('../.github/workflows/china-cutover-evidence-52121925920.yml',
    import.meta.url), 'utf8');
  assert.match(workflow, /runs\/52121925920/);
  assert.match(workflow, /artifacts\/17986622111/);
  assert.match(workflow, /github\.run_attempt == '1'/);
  assert.doesNotMatch(workflow, /actions: write|contents: write|workflow_dispatch|lease.*acquire/);
  const restore = workflow.indexOf('node --import tsx scripts/catalog-next/china-rollback-storage-52121925920.mjs');
  const host = workflow.indexOf('< scripts/operations/china-cutover-host.py');
  const bind = workflow.indexOf('china-cutover-evidence.mjs bind-52121925920');
  assert.ok(restore >= 0 && restore < host && host < bind);
});

test('the 52333824895 witness requires both exact mounts, the web image and an independent rollback restore', () => {
  const value = fixture();
  const p = CHINA_CUTOVER_52333824895;
  Object.assign(value.host.references[0], {
    generationId: p.activeId, manifestSha256: p.activeManifest, webReleaseSha: p.activeRelease, imageId: p.activeImage,
  });
  Object.assign(value.host.references[1], {
    generationId: p.previousId, manifestSha256: p.previousManifest, webReleaseSha: p.activeRelease,
    imageId: p.activeImage, storageLayout: 'verified',
  });
  Object.assign(value.archive, {
    generationId: p.previousId, manifestSha256: p.previousManifest, receiptSha256: p.previousReceipt,
    sourceObservedAt: p.previousObservedAt, rows: p.previousRows,
  });
  const result = bindChinaCutoverEvidence(value, '52333824895');
  assert.deepEqual(result.protectedGenerationIds, [...new Set([...value.before.protected, p.activeId, p.previousId, 'gen_china_51889640742_1'])].sort());
  assert.equal(result.cutoverAuthorized, false);
  assert.equal(result.deletionPermitted, false);
  for (const ref of value.host.references.slice(0, 2)) {
    const original = ref.imageId;
    ref.imageId = 'sha256:' + '9'.repeat(64);
    assert.throws(() => bindChinaCutoverEvidence(value, '52333824895'), /active China mount changed|retained, verified image/);
    ref.imageId = original;
  }
});

test('the 52333824895 workflow authenticates both publication receipts before read-only checks', async () => {
  const workflow = await readFile(new URL('../.github/workflows/china-cutover-evidence-52333824895.yml', import.meta.url), 'utf8');
  assert.match(workflow, /runs\/52333824895/);
  assert.match(workflow, /artifacts\/18077385075/);
  assert.match(workflow, /catalog-next-china-live-pair\.json/);
  assert.match(workflow, /\.deletionPermitted == false/);
  assert.match(workflow, /github\.run_attempt == '1'/);
  assert.doesNotMatch(workflow, /actions: write|contents: write|workflow_dispatch|lease.*acquire/);
  const receipt = workflow.indexOf('catalog-next-china-live-pair.json');
  const restore = workflow.indexOf('node --import tsx scripts/catalog-next/china-rollback-storage-52121925920.mjs 52333824895');
  const host = workflow.indexOf('< scripts/operations/china-cutover-host.py');
  const bind = workflow.indexOf('china-cutover-evidence.mjs bind-52333824895');
  assert.ok(receipt > 0 && receipt < restore && restore < host && host < bind);
});

test('active archive witness binds the exact producer and existing rollback proof before immutable restore', async () => {
  const workflow = await readFile(new URL('../.github/workflows/china-active-archive-52333824895.yml', import.meta.url), 'utf8');
  const p = CHINA_CUTOVER_52333824895;
  assert.equal(p.activeId, 'gen_china_' + p.activeOwner.runId + '_' + p.activeOwner.attempt);
  for (const value of [p.activeManifest, p.activeReceipt, p.activeDescriptor, p.previousReceipt])
    assert.ok(workflow.includes(value));
  assert.match(workflow, /artifacts\/18077385075/);
  assert.match(workflow, /artifacts\/18077064775/);
  assert.match(workflow, /github\.run_attempt == '1'/);
  assert.doesNotMatch(workflow, /actions: write|contents: write|workflow_dispatch|SSH_PRIVATE_KEY/);
  assert.ok(workflow.indexOf('sha256sum -c') < workflow.indexOf('52333824895-active'));
});

function latestWitness() {
  const value = fixture();
  const p = CHINA_CUTOVER_52474414565;
  Object.assign(value.host.references[0], {generationId: p.activeId, manifestSha256: p.activeManifest,
    webReleaseSha: p.activeRelease, imageId: p.activeImage});
  Object.assign(value.host.references[1], {generationId: p.previousId, manifestSha256: p.previousManifest,
    webReleaseSha: p.activeRelease, imageId: p.activeImage, storageLayout: 'verified'});
  Object.assign(value.archive, {kind: 'china-active-storage-verification-v1', generationId: p.previousId,
    manifestSha256: p.previousManifest, receiptSha256: p.previousReceipt, sourceObservedAt: p.previousObservedAt,
    rows: p.previousRows, cutoverAuthorized: false, deletionPermitted: false});
  return value;
}

test('a restored former active archive can prove the same immutable generation as rollback', () => {
  const value = latestWitness();
  const result = bindChinaCutoverEvidence(value, '52474414565');
  assert.equal(result.active.generationId, 'gen_china_52474414565_1');
  assert.equal(result.predecessor.generationId, 'gen_china_52333824895_1');
  assert.equal(result.stateWrites, 0);
  assert.equal(result.deletionPermitted, false);
  for (const change of [{cutoverAuthorized: true}, {deletionPermitted: true}, {storageWrites: 1},
    {receiptSha256: '0'.repeat(64)}, {generationId: 'gen_china_52121925920_1'}]) {
    const changed = structuredClone(value);
    Object.assign(changed.archive, change);
    assert.throws(() => bindChinaCutoverEvidence(changed, '52474414565'), /archive proof/);
  }
  value.host.references[1].running = true;
  value.host.references[1].imagePresent = false;
  assert.throws(() => bindChinaCutoverEvidence(value, '52474414565'), /retained, verified image/);
});

test('checks the complete emitted pair and successful daily receipt before archive or host access', () => {
  const p = CHINA_CUTOVER_52474414565;
  const reference = role => ({generationId: p[role + 'Id'], generationManifestSha256: p[role + 'Manifest'],
    receiptSha256: p[role + 'Receipt'], sourceDescriptorSha256: p[role + 'Descriptor'],
    runtimeSha: p[role + 'Runtime'], sourceObservedAt: p[role + 'ObservedAt'],
    sourceCursor: p[role + 'Cursor'], rows: p[role + 'Rows'], owner: p[role + 'Owner']});
  const value = {
    publication: {version: 1, kind: 'china-live-publication-pair-v1', market: 'china',
      webReleaseSha: p.activeRelease, webImageId: p.activeImage, observedAt: '2026-12-29T09:19:11.899Z',
      active: reference('active'), rollback: reference('previous'), deletionPermitted: false, status: 'observed'},
    report: {market: 'china', generationId: p.activeId, rows: p.activeRows, sourceObservedAt: p.activeObservedAt,
      published: true, completed: true}, previousArchive: latestWitness().archive,
  };
  verifyChina52474414565Inputs(value);
  for (const modify of [
    v => { v.publication.active.owner.revision = 'c'.repeat(40); },
    v => { v.publication.rollback.sourceCursor--; },
    v => { v.publication.deletionPermitted = true; },
    v => { v.publication.webImageId = 'sha256:' + '4'.repeat(64); },
    v => { v.report.published = false; },
    v => { v.previousArchive.receiptSha256 = 'a'.repeat(64); },
  ]) {
    const changed = structuredClone(value);
    modify(changed);
    assert.throws(() => verifyChina52474414565Inputs(changed), /evidence does not match|did not confirm|archive proof/);
  }
});

test('the 52474414565 witness never initiates publication or restoration of an already restored archive', async () => {
  const workflow = await readFile(new URL('../.github/workflows/china-cutover-evidence-52474414565.yml', import.meta.url), 'utf8');
  assert.match(workflow, /verify_archive 52474414565 f5f2ad8496c823103fc5b7ff964122e119fae9f3 18130499935/);
  assert.match(workflow, /verify_archive 52403174154 8d39c70def7eb1d5a1b6aa7eb864e0c1440a5acf 18094284948/);
  assert.match(workflow, /github\.run_attempt == '1'/);
  assert.doesNotMatch(workflow, /actions: write|contents: write|workflow_dispatch|china-live\.sh publish|registry-stage/);
  const hashes = workflow.indexOf('sha256sum -c');
  const verify = workflow.indexOf('china-cutover-evidence.mjs" verify-52474414565');
  const restore = workflow.indexOf('china-rollback-storage-52121925920.mjs 52474414565-active');
  const host = workflow.indexOf('< scripts/operations/china-cutover-host.py');
  const bind = workflow.indexOf('china-cutover-evidence.mjs bind-52474414565');
  assert.ok(hashes >= 0 && hashes < verify && verify < restore && restore < host && host < bind);
});

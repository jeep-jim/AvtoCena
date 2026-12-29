import assert from 'node:assert/strict';
import test from 'node:test';
import {auditChinaRegistryRetirement, fetchChinaRegistryAuditObject} from '../scripts/catalog-next/china-registry-retirement-audit.mjs';

const native = 'gen_china_51359439114_1', oldRollback = 'gen_china_51118319801_1',
  active = 'gen_china_52474414565_1', rollback = 'gen_china_52333824895_1',
  extraMount = 'gen_china_51984003330_1', other = 'gen_china_51889640742_1';
const a = 'a'.repeat(64), b = 'b'.repeat(64), c = 'c'.repeat(64);
const web = {releaseSha: 'd'.repeat(40), imageId:'sha256:' + c};
const refs = [native, oldRollback, active, rollback].sort();

function fixture() {
  const staged = {kind:'china-registry-migration-stage-v1', status:'staged', web,
    proposed:{current:{generationId:active,generationManifestSha256:a},
      rollback:{generationId:rollback,generationManifestSha256:b}},
    legacyPrecondition:{current:native,rollback:oldRollback,acceptedFingerprint:a,intentFingerprint:b},
    protectedGenerationIds:refs, cutoverAuthorized:false,deletionPermitted:false};
  const before = {inspection:'resolved',pending:false,intentStatus:'aborted',leaseStatus:'released',
    binding:{accepted:a,intent:b,lease:c},current:native,rollback:oldRollback,protected:[native,oldRollback]};
  const mount = (generationId, manifestSha256, isActive) => ({generationId,manifestSha256,
    webReleaseSha:web.releaseSha,imageId:web.imageId,storageLayout:'verified',
    readOnly:true,running:isActive,active:isActive,imagePresent:true});
  const host = {kind:'china-host-cutover-bindings-v1',references:[
    mount(active,a,true),mount(rollback,b,false),mount(extraMount,c,false)]};
  return {...structuredClone({staged,before,after:before,host}),observedAt:'2026-12-29T11:24:00.000Z',
    queue:{queuePresent:true,revision:5,tasks:[
      {generationId:active,phase:'pending'},{generationId:oldRollback,phase:'pending'},
      {generationId:extraMount,phase:'pending'},{generationId:other,phase:'pending'},
      {generationId:'gen_china_123456789_1',phase:'collected'}]}};
}

test('audit counts a candidate outside the observed closure without granting deletion', () => {
  const r = auditChinaRegistryRetirement(fixture());
  assert.deepEqual(r.protectedGenerationIds, [...refs, extraMount].sort());
  assert.deepEqual(r.protectedPending, [active, oldRollback, extraMount].sort());
  assert.deepEqual(r.pendingOutsideProtection, [other]);
  assert.deepEqual(r.collected, ['gen_china_123456789_1']);
  assert.equal(r.cutoverAuthorized,false);
  assert.equal(r.deletionPermitted,false);
  assert.equal(r.stateWrites,0);
});

test('a new native intent or lease change invalidates the audit', () => {
  const p = fixture(); p.after = structuredClone(p.after); p.after.pending = true;
  assert.throws(() => auditChinaRegistryRetirement(p), /native_changed/);
  p.after.pending = false; p.after.binding.lease = a;
  assert.throws(() => auditChinaRegistryRetirement(p), /native_changed/);
  const q = fixture(); q.before.intentStatus = 'committed';
  assert.throws(() => auditChinaRegistryRetirement(q), /native_binding/);
});

test('the staged pair and fresh host references cannot be substituted or made writable', () => {
  const staged = fixture(); staged.staged.protectedGenerationIds = refs.filter(generation => generation !== rollback);
  assert.throws(() => auditChinaRegistryRetirement(staged), /staged_protection/);
  const b = fixture(); b.host.references[1].generationId = other;
  assert.throws(() => auditChinaRegistryRetirement(b), /rollback_mount/);
  const c = fixture(); c.host.references[0].readOnly = false;
  assert.throws(() => auditChinaRegistryRetirement(c), /host_reference/);
  const d = fixture(); d.host.references[0].imageId = 'sha256:' + a;
  assert.throws(() => auditChinaRegistryRetirement(d), /active_mount/);
});

test('an absent queue is distinguished from an unfinished checkpoint', () => {
  const f = fixture();
  f.queue = {queuePresent:false,revision:null,tasks:[]};
  const r = auditChinaRegistryRetirement(f);
  assert.equal(r.queuePresent,false);
  assert.equal(r.queueRevision,null);
  assert.deepEqual(r.protectedPending,[]);
  assert.deepEqual(r.pendingOutsideProtection,[]);
  assert.deepEqual(r.collected,[]);
});

test('the storage transport allows exact-origin GET only and rejects redirects', async () => {
  const calls = [];
  const fetcher = async (...args) => calls.push(args);
  const url = 'https://s3.regru.cloud/approved-key';
  assert.throws(() => fetchChinaRegistryAuditObject(url,{method:'PUT'},fetcher), /readonly/);
  assert.throws(() => fetchChinaRegistryAuditObject('https://example.invalid/key',{method:'GET'},fetcher), /readonly/);
  await fetchChinaRegistryAuditObject(url,{method:'GET',redirect:'follow'},fetcher);
  assert.deepEqual(calls,[[url,{method:'GET',redirect:'error'}]]);
});

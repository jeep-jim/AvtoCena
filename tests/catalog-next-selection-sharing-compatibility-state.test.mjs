import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectChinaPublicationState,validateChinaGenerationReference}
  from '../scripts/catalog-next/china-state.mjs';
import {SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF,SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME,
  SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE} from '../scripts/catalog-next/selection-sharing-compatibility-code-scope.mjs';
import {selectionCompatibilityStateFixture,selectionCompatibilityAcceptanceEvidence,
  selectionCompatibilityStateHash as hash,SELECTION_COMPATIBILITY_STATE_EXPIRES_AT}
  from './helpers/selection-sharing-compatibility-state-fixture.mjs';
const observations=async state=>({accepted:await state.read('accepted'),intent:await state.read('intent'),lease:await state.read('lease')});

test('sharing successor admission binds exact R2 runtime/image and preserves its original accepted code receipt',async()=>{
  const f=await selectionCompatibilityStateFixture();
  assert.equal(f.current.runtimeSha,SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME);
  assert.equal(f.current.imageId,SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE);
  const retainedReceipt=JSON.parse(Buffer.from(f.first.accepted.value.current.proof.hostReceiptBase64,'base64'));
  assert.equal(retainedReceipt.release,SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME);
  assert.equal(retainedReceipt.retainedRuntimeSha,'88a17d804fb049477d893d69d79defe70b928dd5');
  assert.equal(retainedReceipt.countAcceptance,'japan-source-count-v1');
  const reference={...f.candidate,proof:{kind:'china-accepted-proof-v1',
    hostReceiptBase64:f.evidence.hostReceiptBase64,hostReceiptSha256:f.evidence.hostReceiptSha256}};
  assert.doesNotThrow(()=>validateChinaGenerationReference(reference,{requireAccepted:true}));
  for(const change of [
    (ref,r)=>{ref.runtimeSha=r.release='d'.repeat(40);},
    (ref,r)=>{ref.runtimeSha=r.release=SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME;},
    (_ref,r)=>{r.retainedRuntimeSha='88a17d804fb049477d893d69d79defe70b928dd5';},
    (_ref,r)=>{r.retainedImageId='sha256:'+hash('wrong retained image');},
  ]){
    const bad=structuredClone(reference),receipt=JSON.parse(Buffer.from(bad.proof.hostReceiptBase64,'base64'));
    change(bad,receipt);const bytes=Buffer.from(JSON.stringify(receipt));
    bad.proof.hostReceiptBase64=bytes.toString('base64');bad.proof.hostReceiptSha256=hash(bytes);
    assert.throws(()=>validateChinaGenerationReference(bad,{requireAccepted:true}),/count_acceptance_scope/);
  }
});

test('successor keeps sealed nonce/live evidence, code-only generation invariants and exact R2 rollback',async()=>{
  const f=await selectionCompatibilityStateFixture(),before=await observations(f.state),writes=f.writes.length;
  for(const change of [
    ({speed})=>{speed.nonce='d'.repeat(32);},
    ({speed})=>{speed.generationManifestSha256='e'.repeat(64);},
    ({speed})=>{speed.kind='catalog-japan-browser-v1';},
    ({speed})=>{speed.checks.cases.pop();},
    ({speed})=>{speed.checks.cases[0].title='BMW MINI';},
    ({speed})=>{speed.directSupplierApiRequests=1;},
    ({speed})=>{speed.unrelatedBrowserBenchmarksExecuted=true;},
    ({receipt})=>{receipt.retainedImageId='sha256:'+hash('wrong rollback image');},
  ]){
    await assert.rejects(f.state.commit({lease:f.lease,...f.staged,
      evidence:selectionCompatibilityAcceptanceEvidence(f.candidate,f.nonce,f.first.accepted,change)}));
    assert.equal(f.writes.length,writes);assert.deepEqual(await observations(f.state),before);
  }
  const completed=await f.state.commit({lease:f.lease,...f.staged,evidence:f.evidence});
  assert.equal(inspectChinaPublicationState(completed).status,'resolved');
  assert.equal(completed.accepted.value.current.runtimeSha,SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF.runtimeSha);
  assert.deepEqual(completed.accepted.value.rollback,f.first.accepted.value.current);
  for(const key of ['market','generationId','owner','generationManifestSha256','receiptSha256','sourceDescriptorSha256',
    'sourceCursor','sourceObservedAt','pricingRuntimeSha'])assert.deepEqual(completed.accepted.value.current[key],f.current[key],key);
  assert.equal(completed.accepted.value.current.proof.hostReceiptSha256,f.evidence.hostReceiptSha256);
  assert.equal(completed.accepted.value.pending,null);
  assert.equal(f.writes.slice(writes).filter(row=>row.name==='accepted').length,1);
  await f.state.releaseLease({lease:f.lease});assert.equal((await f.state.read('lease')).value.status,'released');
});

test('successor reconciliation does not repeat acceptance and retains CAS/lease guards',async t=>{
  for(const kind of ['reservation','expiry'])await t.test(kind,async()=>{
    const f=await selectionCompatibilityStateFixture();
    if(kind==='reservation')await f.storage.compareAndSwap('accepted',f.staged.reservation,
      {...f.staged.reservation.value,revision:f.staged.reservation.value.revision+1});
    else f.control.now='2026-11-28T13:01:00Z';
    const before=await observations(f.state),writes=f.writes.length;
    await assert.rejects(f.state.commit({lease:f.lease,...f.staged,evidence:f.evidence}),
      kind==='reservation'?/conflict/:/lease_not_active/);
    assert.deepEqual(await observations(f.state),before);assert.equal(f.writes.length,writes);
  });
  const f=await selectionCompatibilityStateFixture(),writes=f.writes.length;
  f.control.beforeWrite=async(name,_previous,value)=>{if(name==='intent'&&value.status==='committed')throw Error('synthetic interruption');};
  await assert.rejects(f.state.commit({lease:f.lease,...f.staged,evidence:f.evidence}),/write_not_committed/);
  const accepted=await f.state.read('accepted'),intent=await f.state.read('intent');
  assert.equal(inspectChinaPublicationState({accepted,intent}).status,'accepted_needs_finalization');
  assert.deepEqual(accepted.value.rollback,f.first.accepted.value.current);
  f.control.beforeWrite=null;await f.state.releaseLease({lease:f.lease});
  const lease=await f.state.acquireLease({previous:await f.state.read('lease'),owner:f.owner,nonce:'d'.repeat(32),
    expiresAt:SELECTION_COMPATIBILITY_STATE_EXPIRES_AT});
  await assert.rejects(f.state.finalize({lease:f.lease,accepted,intent}),/conflict/);
  const done=await f.state.finalize({lease,accepted,intent});
  assert.equal(inspectChinaPublicationState({accepted,intent:done}).status,'resolved');
  assert.deepEqual(await f.state.read('accepted'),accepted);
  assert.equal(f.writes.slice(writes).filter(row=>row.name==='accepted').length,1);
  await f.state.releaseLease({lease});
});

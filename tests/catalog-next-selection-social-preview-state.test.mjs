import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectChinaPublicationState,validateChinaGenerationReference}
  from '../scripts/catalog-next/china-state.mjs';
import {SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF,SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME,
  SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE} from '../scripts/catalog-next/selection-social-preview-code-scope.mjs';
import {selectionPreviewStateFixture,selectionPreviewAcceptanceEvidence,selectionPreviewStateHash as hash,SELECTION_PREVIEW_STATE_EXPIRES_AT}
  from './helpers/selection-social-preview-state-fixture.mjs';

const acceptedReference=f=>({...f.candidate,proof:{kind:'china-accepted-proof-v1',
  hostReceiptBase64:f.evidence.hostReceiptBase64,hostReceiptSha256:f.evidence.hostReceiptSha256}});
const observations=async state=>({accepted:await state.read('accepted'),intent:await state.read('intent'),lease:await state.read('lease')});

test('selection preview state admits the exact runtime with the verified retained MINI/count runtime image and sealed host bytes',async()=>{
  const f=await selectionPreviewStateFixture(),reference=acceptedReference(f);
  assert.equal(f.current.runtimeSha,SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME);
  assert.equal(f.current.imageId,SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE);
  assert.doesNotThrow(()=>validateChinaGenerationReference(reference,{requireAccepted:true}));
  const before=await observations(f.state),writes=f.writes.length;
  for(const [label,change,expected] of [
    ['unknown runtime',(ref,r)=>{ref.runtimeSha=r.release='d'.repeat(40);},/count_acceptance_scope/],
    ['old MINI runtime relabelled',(ref,r)=>{ref.runtimeSha=r.release=SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME;},/count_acceptance_scope/],
    ['wrong retained runtime',(_ref,r)=>{r.retainedRuntimeSha='e'.repeat(40);},/count_acceptance_scope/],
    ['wrong retained image',(_ref,r)=>{r.retainedImageId='sha256:'+hash('wrong retained');},/count_acceptance_scope/],
    ['wrong candidate image',(_ref,r)=>{r.imageId='sha256:'+hash('wrong candidate');},/host_binding/],
  ]){
    const changed=structuredClone(reference),receipt=JSON.parse(Buffer.from(changed.proof.hostReceiptBase64,'base64'));
    change(changed,receipt);const bytes=Buffer.from(JSON.stringify(receipt));
    changed.proof.hostReceiptBase64=bytes.toString('base64');changed.proof.hostReceiptSha256=hash(bytes);
    assert.throws(()=>validateChinaGenerationReference(changed,{requireAccepted:true}),expected,label);
  }
  await assert.rejects(f.state.commit({lease:f.lease,...f.staged,evidence:{...f.evidence,hostReceiptSha256:hash('wrong bytes')}}),/proof_bytes/);
  assert.equal(f.writes.length,writes);assert.deepEqual(await observations(f.state),before);
});

test('selection preview commit rejects unbound live count, identity, viewport, nonce and scope evidence before CAS',async()=>{
  const f=await selectionPreviewStateFixture(),before=await observations(f.state),writes=f.writes.length;
  for(const [label,change,expected] of [
    ['legacy report',({speed})=>{speed.kind='catalog-japan-browser-v1';},/speed_report_binding/],
    ['wrong source label',({speed})=>{speed.checks.cases[0].title='BMW MINI';},/japan_mini_related_count_live_binding/],
    ['count absent',({speed})=>{speed.checks.cases[0].dom.countLabel='';},/japan_mini_related_count_live_binding/],
    ['false exact count',({speed})=>{speed.checks.cases[0].dom.exactCount=1234;},/japan_mini_related_count_live_binding/],
    ['lost raw source identity',({speed})=>{speed.checks.cases[0].api.sourceMake='MINI';},/japan_mini_related_count_live_binding/],
    ['wrong stock scope',({speed})=>{speed.checks.cases[0].dom.stockAllHref='/cars?market=japan';},/japan_mini_related_count_live_binding/],
    ['one viewport',({speed})=>{speed.checks.cases.pop();},/japan_mini_related_count_live_binding/],
    ['source fetch claimed',({speed})=>{speed.directSupplierApiRequests=1;},/japan_mini_related_count_live_binding/],
    ['calculation claimed',({speed})=>{speed.japanPreviewCalculationRequests=1;},/japan_mini_related_count_live_binding/],
    ['response substitution',({speed})=>{speed.checks.responseSubstitution=true;},/japan_mini_related_count_live_binding/],
    ['unrelated live work',({speed})=>{speed.unrelatedBrowserBenchmarksExecuted=true;},/japan_mini_related_count_live_binding/],
    ['nonce changed',({speed})=>{speed.nonce='c'.repeat(32);},/speed_report_binding/],
    ['retained image changed',({receipt})=>{receipt.retainedImageId='sha256:'+hash('wrong image');},/count_acceptance_scope/],
  ]){
    await assert.rejects(f.state.commit({lease:f.lease,...f.staged,
      evidence:selectionPreviewAcceptanceEvidence(f.candidate,f.nonce,f.first.accepted,change)}),expected,label);
    assert.equal(f.writes.length,writes,label);assert.deepEqual(await observations(f.state),before,label);
  }
  const completed=await f.state.commit({lease:f.lease,...f.staged,evidence:f.evidence});
  assert.equal(inspectChinaPublicationState(completed).status,'resolved');
  assert.equal(completed.accepted.value.current.runtimeSha,SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF.runtimeSha);
  assert.deepEqual(completed.accepted.value.rollback,f.first.accepted.value.current);
  for(const key of ['market','generationId','owner','generationManifestSha256','receiptSha256','sourceDescriptorSha256',
    'sourceCursor','sourceObservedAt','pricingRuntimeSha'])assert.deepEqual(completed.accepted.value.current[key],f.current[key],key);
  assert.equal(completed.accepted.value.current.proof.hostReceiptSha256,f.evidence.hostReceiptSha256);
  assert.equal(completed.accepted.value.pending,null);
  assert.equal(f.writes.slice(writes).filter(row=>row.name==='accepted').length,1);
  await f.state.releaseLease({lease:f.lease});assert.equal((await f.state.read('lease')).value.status,'released');
});

test('selection preview reconciliation finalizes sealed acceptance without repeating live observations or accepted-state CAS',async()=>{
  const f=await selectionPreviewStateFixture(),writes=f.writes.length;
  f.control.beforeWrite=async(name,_previous,value)=>{if(name==='intent'&&value.status==='committed')throw Error('synthetic interruption');};
  await assert.rejects(f.state.commit({lease:f.lease,...f.staged,evidence:f.evidence}),/write_not_committed/);
  const accepted=await f.state.read('accepted'),intent=await f.state.read('intent');
  assert.equal(inspectChinaPublicationState({accepted,intent}).status,'accepted_needs_finalization');
  assert.equal(accepted.value.current.proof.hostReceiptSha256,f.evidence.hostReceiptSha256);
  assert.deepEqual(accepted.value.rollback,f.first.accepted.value.current);
  f.control.beforeWrite=null;await f.state.releaseLease({lease:f.lease});
  const lease=await f.state.acquireLease({previous:await f.state.read('lease'),owner:f.owner,nonce:'c'.repeat(32),expiresAt:SELECTION_PREVIEW_STATE_EXPIRES_AT});
  await assert.rejects(f.state.finalize({lease:f.lease,accepted,intent}),/conflict/);
  const done=await f.state.finalize({lease,accepted,intent});
  assert.equal(inspectChinaPublicationState({accepted,intent:done}).status,'resolved');
  assert.deepEqual(await f.state.read('accepted'),accepted);
  assert.equal(f.writes.slice(writes).filter(row=>row.name==='accepted').length,1);
  await f.state.releaseLease({lease});
});

test('selection preview commit preserves conditional reservation and lease expiry boundaries',async t=>{
  for(const kind of ['reservation','expiry'])await t.test(kind,async()=>{
    const f=await selectionPreviewStateFixture();
    if(kind==='reservation')await f.storage.compareAndSwap('accepted',f.staged.reservation,
      {...f.staged.reservation.value,revision:f.staged.reservation.value.revision+1});
    else f.control.now='2026-11-28T13:01:00Z';
    const before=await observations(f.state),writes=f.writes.length;
    await assert.rejects(f.state.commit({lease:f.lease,...f.staged,evidence:f.evidence}),kind==='reservation'?/conflict/:/lease_not_active/);
    assert.deepEqual(await observations(f.state),before);assert.equal(f.writes.length,writes);
  });
});

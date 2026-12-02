import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectChinaPublicationState,validateChinaGenerationReference}
  from '../scripts/catalog-next/china-state.mjs';
import {SHARING_RESTORATION_EXACT_SOURCE_PROOF,SHARING_RESTORATION_RETAINED_RUNTIME,
  SHARING_RESTORATION_RETAINED_IMAGE} from '../scripts/catalog-next/sharing-restoration-code-scope.mjs';
import {sharingRestorationStateFixture,sharingRestorationAcceptanceEvidence,
  sharingRestorationStateHash as hash,SHARING_RESTORATION_STATE_EXPIRES_AT}
  from './helpers/sharing-restoration-state-fixture.mjs';
const observations=async state=>({accepted:await state.read('accepted'),intent:await state.read('intent'),lease:await state.read('lease')});

test('sharing restoration admission binds exact R4 runtime/image and preserves its original accepted code receipt',async()=>{
  const f=await sharingRestorationStateFixture();
  assert.equal(f.current.runtimeSha,SHARING_RESTORATION_RETAINED_RUNTIME);
  assert.equal(f.current.imageId,SHARING_RESTORATION_RETAINED_IMAGE);
  const retainedReceipt=JSON.parse(Buffer.from(f.first.accepted.value.current.proof.hostReceiptBase64,'base64'));
  assert.equal(retainedReceipt.release,SHARING_RESTORATION_RETAINED_RUNTIME);
  assert.equal(retainedReceipt.retainedRuntimeSha,'d3d505fcd969a6a0d984def99bc4f71c2a43d210');
  assert.deepEqual(f.first.accepted.value.rollback,f.r2Accepted.accepted.value.current);
  const r2Receipt=JSON.parse(Buffer.from(f.r2Accepted.accepted.value.current.proof.hostReceiptBase64,'base64'));
  assert.equal(r2Receipt.retainedRuntimeSha,'88a17d804fb049477d893d69d79defe70b928dd5');
  assert.equal(retainedReceipt.countAcceptance,'japan-source-count-v1');
  const reference={...f.candidate,proof:{kind:'china-accepted-proof-v1',
    hostReceiptBase64:f.evidence.hostReceiptBase64,hostReceiptSha256:f.evidence.hostReceiptSha256}};
  assert.doesNotThrow(()=>validateChinaGenerationReference(reference,{requireAccepted:true}));
  for(const change of [
    (ref,r)=>{ref.runtimeSha=r.release='d'.repeat(40);},
    (ref,r)=>{ref.runtimeSha=r.release=SHARING_RESTORATION_RETAINED_RUNTIME;},
    (_ref,r)=>{r.retainedRuntimeSha='88a17d804fb049477d893d69d79defe70b928dd5';},
    (_ref,r)=>{r.retainedImageId='sha256:'+hash('wrong retained image');},
  ]){
    const bad=structuredClone(reference),receipt=JSON.parse(Buffer.from(bad.proof.hostReceiptBase64,'base64'));
    change(bad,receipt);const bytes=Buffer.from(JSON.stringify(receipt));
    bad.proof.hostReceiptBase64=bytes.toString('base64');bad.proof.hostReceiptSha256=hash(bytes);
    assert.throws(()=>validateChinaGenerationReference(bad,{requireAccepted:true}),/count_acceptance_scope/);
  }
});

test('successor keeps sealed nonce/live evidence, code-only generation invariants and exact R4 rollback',async()=>{
  const f=await sharingRestorationStateFixture(),before=await observations(f.state),writes=f.writes.length;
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
      evidence:sharingRestorationAcceptanceEvidence(f.candidate,f.nonce,f.first.accepted,change)}));
    assert.equal(f.writes.length,writes);assert.deepEqual(await observations(f.state),before);
  }
  const completed=await f.state.commit({lease:f.lease,...f.staged,evidence:f.evidence});
  assert.equal(inspectChinaPublicationState(completed).status,'resolved');
  assert.equal(completed.accepted.value.current.runtimeSha,SHARING_RESTORATION_EXACT_SOURCE_PROOF.runtimeSha);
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
    const f=await sharingRestorationStateFixture();
    if(kind==='reservation')await f.storage.compareAndSwap('accepted',f.staged.reservation,
      {...f.staged.reservation.value,revision:f.staged.reservation.value.revision+1});
    else f.control.now='2026-11-28T13:01:00Z';
    const before=await observations(f.state),writes=f.writes.length;
    await assert.rejects(f.state.commit({lease:f.lease,...f.staged,evidence:f.evidence}),
      kind==='reservation'?/conflict/:/lease_not_active/);
    assert.deepEqual(await observations(f.state),before);assert.equal(f.writes.length,writes);
  });
  const f=await sharingRestorationStateFixture(),writes=f.writes.length;
  f.control.beforeWrite=async(name,_previous,value)=>{if(name==='intent'&&value.status==='committed')throw Error('synthetic interruption');};
  await assert.rejects(f.state.commit({lease:f.lease,...f.staged,evidence:f.evidence}),/write_not_committed/);
  const accepted=await f.state.read('accepted'),intent=await f.state.read('intent');
  assert.equal(inspectChinaPublicationState({accepted,intent}).status,'accepted_needs_finalization');
  assert.deepEqual(accepted.value.rollback,f.first.accepted.value.current);
  f.control.beforeWrite=null;await f.state.releaseLease({lease:f.lease});
  const lease=await f.state.acquireLease({previous:await f.state.read('lease'),owner:f.owner,nonce:'d'.repeat(32),
    expiresAt:SHARING_RESTORATION_STATE_EXPIRES_AT});
  await assert.rejects(f.state.finalize({lease:f.lease,accepted,intent}),/conflict/);
  const done=await f.state.finalize({lease,accepted,intent});
  assert.equal(inspectChinaPublicationState({accepted,intent:done}).status,'resolved');
  assert.deepEqual(await f.state.read('accepted'),accepted);
  assert.equal(f.writes.slice(writes).filter(row=>row.name==='accepted').length,1);
  await f.state.releaseLease({lease});
});

test('failed restoration restores exact R4 current and preserves its R2 rollback only with a bound host rollback receipt',async()=>{
 const f=await sharingRestorationStateFixture(),before=await observations(f.state),writes=f.writes.length;
 const receipt={version:1,kind:'china-host-rollback-v1',nonce:f.nonce,release:f.candidate.runtimeSha,
  pricingRuntimeSha:f.candidate.pricingRuntimeSha,generationId:f.candidate.generationId,
  generationManifestSha256:f.candidate.generationManifestSha256,privateGenerationReceiptSha256:f.candidate.receiptSha256,
  sourceDescriptorSha256:f.candidate.sourceDescriptorSha256,imageId:f.candidate.imageId,
  previousAcceptedETag:f.first.accepted.etag,previousAcceptedStateSha256:f.first.accepted.sha256,
  rolledBackAt:'2026-11-28T12:00:01.000Z',retainedContainerId:hash('synthetic retained container'),
  retainedRuntimeSha:f.current.runtimeSha,retainedImageId:f.current.imageId,
  retainedRunning:true,ingressRestored:true,candidateRemoved:true};
 const evidence=changes=>{const raw=Buffer.from(JSON.stringify({...receipt,...changes}));return{hostRollbackBase64:raw.toString('base64'),hostRollbackSha256:hash(raw)};};
 for(const changes of [{retainedRuntimeSha:'d3d505fcd969a6a0d984def99bc4f71c2a43d210'},
  {retainedImageId:'sha256:'+hash('wrong retained image')},{nonce:'f'.repeat(32)},
  {generationManifestSha256:'e'.repeat(64)},{candidateRemoved:false},{ingressRestored:false},{retainedRunning:false}]){
  await assert.rejects(f.state.abortReserved({lease:f.lease,...f.staged,evidence:evidence(changes)}));
  assert.equal(f.writes.length,writes);assert.deepEqual(await observations(f.state),before);
 }
 const done=await f.state.abortReserved({lease:f.lease,...f.staged,evidence:evidence({})});
 assert.deepEqual(done.accepted.value.current,f.first.accepted.value.current);
 assert.deepEqual(done.accepted.value.rollback,f.r2Accepted.accepted.value.current);
 assert.equal(done.accepted.value.pending,null);assert.equal(done.intent.value.resolution.kind,'rolled_back');
 assert.equal(inspectChinaPublicationState(done).status,'resolved');
 await f.state.releaseLease({lease:f.lease});
});

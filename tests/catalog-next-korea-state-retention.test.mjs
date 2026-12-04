import test from 'node:test';
import assert from 'node:assert/strict';
import {koreaStateFixture,koreaTestReference,KOREA_TEST_TIME} from './fixtures/catalog-next-korea-state-fixture.mjs';
import {KOREA_STATE_KEYS,koreaStateBytes,koreaStateDigest,validateKoreaGenerationReference} from '../scripts/catalog-next/korea-state.mjs';
import {koreaRefreshDecision} from '../scripts/catalog-next/korea-cadence.mjs';
import {enqueueKoreaRetention,maintainKoreaRetention,KOREA_RETENTION_QUEUE} from '../scripts/catalog-next/korea-retention.mjs';

test('48 elapsed hours cross a month boundary; repricing and unresolved intent do not reset source age',()=>{
  const current=koreaTestReference(101,{sourceObservedAt:KOREA_TEST_TIME,pricingAsOf:'2027-01-02T23:29:00.000Z'});
  assert.deepEqual(koreaRefreshDecision({accepted:{current},now:'2027-01-01T23:30:00.000Z'}),
    {due:false,reason:'not_due',dueAt:'2027-01-02T23:30:00.000Z'});
  assert.deepEqual(koreaRefreshDecision({accepted:{current},now:'2027-01-02T23:30:00.000Z'}),
    {due:true,reason:'source_due',dueAt:'2027-01-02T23:30:00.000Z'});
  assert.equal(koreaRefreshDecision({accepted:{current},intent:{status:'prepared'},now:'2027-01-03T00:00:00.000Z'}).reason,'reconcile_intent');
  assert.throws(()=>koreaRefreshDecision({accepted:{current},now:'2026-12-30T00:00:00.000Z'}),/observation/);
});

test('state accepts a lost write acknowledgement only after exact stored bytes read back; never retries the mutation',async()=>{
  const f=koreaStateFixture();f.hooks.afterWrite=()=>{throw Error('synthetic_ack_lost');};
  const lease=await f.lease();const result=await f.publish(lease,koreaTestReference());
  assert.equal(result.completed,true);assert.equal(result.accepted.value.current.generationId,'gen_korea_101_1');
  assert.deepEqual(f.mutations().map(row=>row.key),[KOREA_STATE_KEYS.lease,KOREA_STATE_KEYS.intent,KOREA_STATE_KEYS.accepted,KOREA_STATE_KEYS.intent]);
  assert.equal((await f.state.read('intent')).value.status,'committed');f.assertForeign();
});

test('a failed fresh lease read preserves only validated storage diagnosis and never releases or writes on that failure',async()=>{
  const f=koreaStateFixture(),lease=await f.lease(),writes=f.mutations().length;
  for(const outcome of [{httpStatus:403,attempts:1},{transportCode:'ECONNRESET',attempts:3},{transportCode:'TIMEOUT',attempts:6}]){
    const diagnostic={method:'GET',area:'lease',...outcome};
    const upstream=Object.assign(Error('private-url credential body'),{cause:Error('private cause'),storageDiagnostic:diagnostic});
    let reads=0;f.hooks.beforeRead=key=>{assert.equal(key,KOREA_STATE_KEYS.lease);reads++;throw upstream;};
    await assert.rejects(()=>f.state.assertLease(lease),error=>{
      assert.equal(error.message,'korea_state_read_failed');assert.equal(error.cause,undefined);
      assert.deepEqual(error.storageDiagnostic,diagnostic);assert.notEqual(error.storageDiagnostic,diagnostic);
      assert.equal(Object.isFrozen(error.storageDiagnostic),true);assert.doesNotMatch(JSON.stringify(error),/private|credential|body/);return true;
    });
    assert.equal(reads,1);assert.equal(f.mutations().length,writes);
  }
  for(const diagnostic of [
    {method:'GET',area:'lease',attempts:1,httpStatus:403,key:'private key'},
    {method:'GET',area:'lease',attempts:1,transportCode:'private-code'},
    {method:'GET',area:'lease',attempts:1,transportCode:{toString:()=> 'TIMEOUT',key:'private key'}},
    {method:'GET',area:'lease',attempts:7,httpStatus:503},
    {method:'GET',area:'controls',attempts:4,httpStatus:503},
    {method:'PUT',area:'lease',attempts:4,httpStatus:503},
  ]){
    f.hooks.beforeRead=()=>{throw Object.assign(Error('private-detail'),{storageDiagnostic:diagnostic});};
    await assert.rejects(()=>f.state.assertLease(lease),error=>{
      assert.equal(error.message,'korea_state_read_failed');assert.equal(error.storageDiagnostic,undefined);return true;
    });
  }
  assert.equal(f.mutations().length,writes);f.assertForeign();
});

test('a missing write readback fails without repeating the write or accepting another generation',async()=>{
  const f=koreaStateFixture(),lease=await f.lease();
  const intent=await f.state.reserve({lease,previousAccepted:await f.state.read('accepted'),candidate:koreaTestReference(),nonce:'b'.repeat(32)});
  f.hooks.beforeWrite=key=>{if(key===KOREA_STATE_KEYS.accepted)throw Error('synthetic_write_did_not_arrive');};
  await assert.rejects(()=>f.state.commit({lease,intent,verification:{verified:true,...koreaTestReference()}}),/write_not_committed/);
  assert.equal((await f.state.read('accepted')).found,false);
  assert.equal((await f.state.read('intent')).value.status,'prepared');
  assert.equal(f.mutations().filter(row=>row.key===KOREA_STATE_KEYS.accepted).length,1);
});

test('busy lease is not overwritten and an expired owner cannot publish after a replacement lease',async()=>{
  const f=koreaStateFixture(),first=await f.lease();
  const intent=await f.state.reserve({lease:first,previousAccepted:await f.state.read('accepted'),candidate:koreaTestReference(),nonce:'c'.repeat(32)});
  const count=f.mutations().length;await assert.rejects(()=>f.lease(102),/lease_busy/);assert.equal(f.mutations().length,count);
  f.advance(11*60000);const second=await f.lease(102);assert.equal(second.value.epoch,2);
  await assert.rejects(()=>f.state.commit({lease:first,intent,verification:{verified:true,...koreaTestReference()}}),/lease_lost/);
  assert.equal((await f.state.read('accepted')).found,false);f.assertForeign();
});

test('local publication before remote CAS is recovered by a fresh lease and verified mirror; fresh source cannot overwrite unresolved intent',async()=>{
  const f=koreaStateFixture(),first=await f.lease(),candidate=koreaTestReference();
  const intent=await f.state.reserve({lease:first,previousAccepted:await f.state.read('accepted'),candidate,nonce:'d'.repeat(32)});
  f.advance(11*60000);const lease=await f.lease(102);
  await assert.rejects(async()=>f.state.reserve({lease,previousAccepted:await f.state.read('accepted'),candidate:koreaTestReference(103),nonce:'e'.repeat(32)}),/unresolved_intent/);
  let verified=0;
  const pending=await f.state.reconcile({lease,intent,readPublished:async()=>null,verifyPublished:async()=>{verified++;}});
  assert.equal(pending.status,'activation_pending');assert.equal(verified,0);assert.equal((await f.state.read('accepted')).found,false);
  const result=await f.state.reconcile({lease,intent,readPublished:async()=>({current:{generationId:candidate.generationId,manifestSha256:candidate.manifestSha256}}),
    verifyPublished:async({reference})=>{verified++;assert.deepEqual(reference,candidate);return {verified:true,...candidate};}});
  assert.equal(result.completed,true);assert.equal(verified,1);assert.deepEqual(result.accepted.value.current,candidate);
  assert.equal(result.accepted.value.rollback,null);assert.equal(result.intent.value.status,'committed');f.assertForeign();
});

test('accepted CAS followed by expired lease leaves a recoverable prepared intent; readback verifies before resolution',async()=>{
  const f=koreaStateFixture(),first=await f.lease(),candidate=koreaTestReference();
  const intent=await f.state.reserve({lease:first,previousAccepted:await f.state.read('accepted'),candidate,nonce:'d'.repeat(32)});
  f.hooks.afterWrite=key=>{if(key===KOREA_STATE_KEYS.accepted)f.advance(11*60000);};
  await assert.rejects(()=>f.state.commit({lease:first,intent,verification:{verified:true,...candidate}}),/lease_expired/);
  assert.equal((await f.state.read('accepted')).value.current.generationId,candidate.generationId);
  assert.equal((await f.state.read('intent')).value.status,'prepared');f.hooks.afterWrite=null;
  const lease=await f.lease(102),acceptedBefore=f.bytes('accepted');
  await assert.rejects(()=>f.state.reconcile({lease,intent,readPublished:async()=>({current:candidate}),verifyPublished:async()=>({verified:false})}),/publication_unverified/);
  const result=await f.state.reconcile({lease,intent,readPublished:async()=>({current:candidate}),verifyPublished:async()=>({verified:true,...candidate})});
  assert.equal(result.completed,true);assert.deepEqual(f.bytes('accepted'),acceptedBefore);
  assert.equal(f.mutations().filter(row=>row.key===KOREA_STATE_KEYS.accepted).length,1);
});

test('rollback may select only the retained verified generation and preserves the outgoing current',async()=>{
  const f=koreaStateFixture(),lease=await f.lease();await f.publish(lease,koreaTestReference(101));await f.publish(lease,koreaTestReference(102));
  const previousAccepted=await f.state.read('accepted'),intent=await f.state.rollback({lease,previousAccepted,nonce:'e'.repeat(32)});
  const result=await f.state.commit({lease,intent,verification:{verified:true,...koreaTestReference(101)}});
  assert.deepEqual(result.accepted.value.current,koreaTestReference(101));assert.deepEqual(result.accepted.value.rollback,koreaTestReference(102));
  await assert.rejects(()=>f.state.reserve({lease,previousAccepted:result.accepted,candidate:koreaTestReference(103),nonce:'f'.repeat(32),transition:'rollback'}),/rollback_reference/);
});

async function retired(){
  const f=koreaStateFixture(),lease=await f.lease();await f.publish(lease,koreaTestReference(101));await f.publish(lease,koreaTestReference(102));
  const published=await f.publish(lease,koreaTestReference(103));
  const queued=await enqueueKoreaRetention({state:f.state,storage:f.storage,lease,...published});assert.equal(queued.enqueued,1);
  return {f,lease,published};
}
const collected=reference=>({completed:true,generationId:reference.generationId,manifestSha256:reference.manifestSha256,deletedObjects:7,deletedBytes:1234,alreadyAbsentObjects:2});

test('separate cleanup selects only the obsolete generation and protects current, rollback and both report/source roots',async()=>{
  const {f,lease,published}=await retired(),acceptedBefore=f.bytes('accepted'),intentBefore=f.bytes('intent');let calls=0;
  const result=await maintainKoreaRetention({state:f.state,lease,storage:f.storage,readPinnedGenerations:async()=>[],
    collectGeneration:async({reference,witness,assertUnreferenced})=>{
      calls++;assert.equal(reference.generationId,'gen_korea_101_1');assert.deepEqual(witness.publication.accepted,published.accepted);
      const protectedState=await assertUnreferenced();assert.deepEqual(protectedState.generationIds,['gen_korea_103_1','gen_korea_102_1']);
      assert.deepEqual(protectedState.sourceRoots,[koreaTestReference(103).sourceRoot,koreaTestReference(102).sourceRoot]);return collected(reference);
    }});
  assert.equal(calls,1);assert.equal(result.completed,true);assert.equal(result.pending,0);assert.equal(result.collected,1);assert.equal(result.deletedObjects,7);
  assert.deepEqual(f.bytes('accepted'),acceptedBefore);assert.deepEqual(f.bytes('intent'),intentBefore);f.assertForeign();
});

test('uncertain cleanup leaves its queue witness and accepted bytes intact; a later follower resumes actual collection',async()=>{
  const {f,lease}=await retired(),acceptedBefore=f.bytes('accepted'),queueBefore=f.bytes(KOREA_RETENTION_QUEUE);
  const first=await maintainKoreaRetention({state:f.state,lease,storage:f.storage,readPinnedGenerations:async()=>[],
    collectGeneration:async()=>({completed:false,errorCode:'outcome_unknown'})});
  assert.equal(first.status,'needs_reconciliation');assert.equal(first.pending,1);assert.deepEqual(f.bytes(KOREA_RETENTION_QUEUE),queueBefore);
  assert.deepEqual(f.bytes('accepted'),acceptedBefore);
  const second=await maintainKoreaRetention({state:f.state,lease,storage:f.storage,readPinnedGenerations:async()=>[],collectGeneration:async({reference,assertUnreferenced})=>{
    await assertUnreferenced();return {...collected(reference),deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:9};}});
  assert.equal(second.completed,true);assert.equal(second.pending,0);assert.equal(second.alreadyAbsentObjects,9);assert.deepEqual(f.bytes('accepted'),acceptedBefore);
});

test('an active reader pin and a pending publication protect an otherwise obsolete generation before the collector runs',async()=>{
  const {f,lease}=await retired();let calls=0;
  const run=pinned=>maintainKoreaRetention({state:f.state,lease,storage:f.storage,readPinnedGenerations:async()=>pinned,
    collectGeneration:async({reference})=>{calls++;return collected(reference);}});
  let result=await run(['gen_korea_101_1']);assert.equal(result.errorCode,'korea_retention_protected');assert.equal(calls,0);
  await f.state.reserve({lease,previousAccepted:await f.state.read('accepted'),candidate:koreaTestReference(101),nonce:'9'.repeat(32)});
  result=await run([]);assert.equal(result.errorCode,'korea_retention_protected');assert.equal(calls,0);
});

test('queue write failure is cleanupPending only and cannot undo newly accepted Korea',async()=>{
  const f=koreaStateFixture(),lease=await f.lease();await f.publish(lease,koreaTestReference(101));await f.publish(lease,koreaTestReference(102));
  const published=await f.publish(lease,koreaTestReference(103)),acceptedBefore=f.bytes('accepted');
  f.hooks.beforeWrite=key=>{if(key===KOREA_RETENTION_QUEUE)throw Error('synthetic_queue_transport');};
  const failed=await enqueueKoreaRetention({state:f.state,lease,storage:f.storage,...published});
  assert.equal(failed.completed,false);assert.equal(failed.cleanupPending,true);assert.equal(failed.acceptedStateWrites,0);assert.deepEqual(f.bytes('accepted'),acceptedBefore);
  f.hooks.beforeWrite=null;const resumed=await enqueueKoreaRetention({state:f.state,lease,storage:f.storage,...published});
  assert.equal(resumed.completed,true);assert.equal(resumed.pending,1);assert.equal(resumed.enqueued,1);
});

test('state rejects foreign scope, corrupted canonical bytes and invalid immutable references before writes',async()=>{
  const f=koreaStateFixture();await assert.rejects(()=>f.state.read('china'),/scope/);
  assert.throws(()=>validateKoreaGenerationReference({...koreaTestReference(),generationId:'gen_china_101_1'}),/generation_id/);
  assert.throws(()=>validateKoreaGenerationReference({...koreaTestReference(),sourceRoot:'catalog/market-rebuild/v1/china/runs/101/1/source/'}),/source_root/);
  assert.throws(()=>validateKoreaGenerationReference({...koreaTestReference(),owner:{runId:'999',attempt:'1',revision:'a'.repeat(40)}}),/generation_owner/);
  const lease=await f.lease(),row=f.objects.get(KOREA_STATE_KEYS.lease);row.data=Buffer.from(JSON.stringify(lease.value)+'\n');
  await assert.rejects(()=>f.state.assertLease(lease),/canonical_document/);assert.equal(f.mutations().length,1);f.assertForeign();
});

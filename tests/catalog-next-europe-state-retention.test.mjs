import test from 'node:test';
import assert from 'node:assert/strict';
import {europeStateFixture,europeTestReference,EUROPE_TEST_TIME} from './fixtures/catalog-next-europe-state-fixture.mjs';
import {EUROPE_STATE_KEYS,europeStateBytes,europeStateDigest,validateEuropeGenerationReference} from '../scripts/catalog-next/europe-state.mjs';
import {europeRefreshDecision} from '../scripts/catalog-next/europe-cadence.mjs';
import {enqueueEuropeRetention,maintainEuropeRetention,EUROPE_RETENTION_QUEUE} from '../scripts/catalog-next/europe-retention.mjs';

test('48 elapsed hours cross a month boundary; repricing and unresolved intent do not reset source age',()=>{
  const current=europeTestReference(101,{sourceObservedAt:EUROPE_TEST_TIME,pricingAsOf:'2027-01-02T23:29:00.000Z'});
  assert.deepEqual(europeRefreshDecision({accepted:{current},now:'2027-01-01T23:30:00.000Z'}),
    {due:false,reason:'not_due',dueAt:'2027-01-02T23:30:00.000Z'});
  assert.deepEqual(europeRefreshDecision({accepted:{current},now:'2027-01-02T23:30:00.000Z'}),
    {due:true,reason:'source_due',dueAt:'2027-01-02T23:30:00.000Z'});
  assert.equal(europeRefreshDecision({accepted:{current},intent:{status:'prepared'},now:'2027-01-03T00:00:00.000Z'}).reason,'reconcile_intent');
  assert.throws(()=>europeRefreshDecision({accepted:{current},now:'2026-12-30T00:00:00.000Z'}),/observation/);
});

test('state accepts a lost write acknowledgement only after exact stored bytes read back; never retries the mutation',async()=>{
  const f=europeStateFixture();f.hooks.afterWrite=()=>{throw Error('synthetic_ack_lost');};
  const lease=await f.lease();const result=await f.publish(lease,europeTestReference());
  assert.equal(result.completed,true);assert.equal(result.accepted.value.current.generationId,'gen_europe_101_1');
  assert.deepEqual(f.mutations().map(row=>row.key),[EUROPE_STATE_KEYS.lease,EUROPE_STATE_KEYS.intent,EUROPE_STATE_KEYS.accepted,EUROPE_STATE_KEYS.intent]);
  assert.equal((await f.state.read('intent')).value.status,'committed');f.assertForeign();
});

test('a failed fresh lease read preserves only validated storage diagnosis and never releases or writes on that failure',async()=>{
  const f=europeStateFixture(),lease=await f.lease(),writes=f.mutations().length;
  for(const outcome of [{httpStatus:403,attempts:1},{transportCode:'ECONNRESET',attempts:3},{transportCode:'TIMEOUT',attempts:6}]){
    const diagnostic={method:'GET',area:'lease',...outcome};
    const upstream=Object.assign(Error('private-url credential body'),{cause:Error('private cause'),storageDiagnostic:diagnostic});
    let reads=0;f.hooks.beforeRead=key=>{assert.equal(key,EUROPE_STATE_KEYS.lease);reads++;throw upstream;};
    await assert.rejects(()=>f.state.assertLease(lease),error=>{
      assert.equal(error.message,'europe_state_read_failed');assert.equal(error.cause,undefined);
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
      assert.equal(error.message,'europe_state_read_failed');assert.equal(error.storageDiagnostic,undefined);return true;
    });
  }
  assert.equal(f.mutations().length,writes);f.assertForeign();
});

const leaseReadFailure=httpStatus=>Object.assign(Error('private upstream error'),{
  storageDiagnostic:{method:'GET',area:'lease',httpStatus,attempts:httpStatus===403?1:6},
});

test('a transient REG read before and after lease release allows exactly one conditional PUT',async()=>{
  const f=europeStateFixture(),lease=await f.lease();
  let reads=0;
  f.hooks.beforeRead=key=>{
    assert.equal(key,EUROPE_STATE_KEYS.lease);
    reads++;
    if(reads===1||reads===3)throw leaseReadFailure(502);
  };
  f.hooks.afterWrite=()=>{throw Error('synthetic_ack_lost');};
  const released=await f.state.releaseLease({lease});
  assert.equal(reads,4);
  assert.equal(released.value.status,'released');
  assert.equal(released.value.epoch,lease.value.epoch);
  assert.deepEqual(released.value.owner,lease.value.owner);
  assert.equal(released.value.nonce,lease.value.nonce);
  assert.deepEqual(f.mutations().map(row=>row.key),[EUROPE_STATE_KEYS.lease,EUROPE_STATE_KEYS.lease]);
  f.assertForeign();
});

test('lease release stops on refusal, persistent read failure, or a replacement owner',async()=>{
  for(const [status,replaced,expectedReads,expected] of [
    [403,false,1,/read_failed/],
    [502,false,2,/read_failed/],
    [502,true,2,/lease_lost/],
  ]){
    const f=europeStateFixture(),lease=await f.lease(),writes=f.mutations().length;
    let reads=0;
    f.hooks.beforeRead=key=>{
      reads++;
      if(replaced&&reads===2){
        const value={...lease.value,epoch:lease.value.epoch+1,owner:{...lease.value.owner,runId:'102'}};
        f.objects.set(key,{etag:'"other-owner"',data:europeStateBytes(value)});
        return;
      }
      throw leaseReadFailure(status);
    };
    await assert.rejects(f.state.releaseLease({lease}),expected);
    assert.equal(reads,expectedReads);
    assert.equal(f.mutations().length,writes);
    f.assertForeign();
  }
});

test('an uncommitted release cannot become success after its bounded readback retry',async()=>{
  const f=europeStateFixture(),lease=await f.lease();
  let reads=0;
  f.hooks.beforeRead=()=>{if(++reads===2)throw leaseReadFailure(502);};
  f.hooks.beforeWrite=()=>{throw Error('synthetic_write_did_not_arrive');};
  await assert.rejects(f.state.releaseLease({lease}),/write_not_committed/);
  assert.equal(reads,3);
  assert.equal(f.mutations().length,2);
  assert.equal((await f.state.read('lease')).value.status,'held');
  f.assertForeign();
});

test('a missing write readback fails without repeating the write or accepting another generation',async()=>{
  const f=europeStateFixture(),lease=await f.lease();
  const intent=await f.state.reserve({lease,previousAccepted:await f.state.read('accepted'),candidate:europeTestReference(),nonce:'b'.repeat(32)});
  f.hooks.beforeWrite=key=>{if(key===EUROPE_STATE_KEYS.accepted)throw Error('synthetic_write_did_not_arrive');};
  await assert.rejects(()=>f.state.commit({lease,intent,verification:{verified:true,...europeTestReference()}}),/write_not_committed/);
  assert.equal((await f.state.read('accepted')).found,false);
  assert.equal((await f.state.read('intent')).value.status,'prepared');
  assert.equal(f.mutations().filter(row=>row.key===EUROPE_STATE_KEYS.accepted).length,1);
});

test('busy lease is not overwritten and an expired owner cannot publish after a replacement lease',async()=>{
  const f=europeStateFixture(),first=await f.lease();
  const intent=await f.state.reserve({lease:first,previousAccepted:await f.state.read('accepted'),candidate:europeTestReference(),nonce:'c'.repeat(32)});
  const count=f.mutations().length;await assert.rejects(()=>f.lease(102),/lease_busy/);assert.equal(f.mutations().length,count);
  f.advance(11*60000);const second=await f.lease(102);assert.equal(second.value.epoch,2);
  await assert.rejects(()=>f.state.commit({lease:first,intent,verification:{verified:true,...europeTestReference()}}),/lease_lost/);
  assert.equal((await f.state.read('accepted')).found,false);f.assertForeign();
});

test('local publication before remote CAS is recovered by a fresh lease and verified mirror; fresh source cannot overwrite unresolved intent',async()=>{
  const f=europeStateFixture(),first=await f.lease(),candidate=europeTestReference();
  const intent=await f.state.reserve({lease:first,previousAccepted:await f.state.read('accepted'),candidate,nonce:'d'.repeat(32)});
  f.advance(11*60000);const lease=await f.lease(102);
  await assert.rejects(async()=>f.state.reserve({lease,previousAccepted:await f.state.read('accepted'),candidate:europeTestReference(103),nonce:'e'.repeat(32)}),/unresolved_intent/);
  let verified=0;
  const pending=await f.state.reconcile({lease,intent,readPublished:async()=>null,verifyPublished:async()=>{verified++;}});
  assert.equal(pending.status,'activation_pending');assert.equal(verified,0);assert.equal((await f.state.read('accepted')).found,false);
  const result=await f.state.reconcile({lease,intent,readPublished:async()=>({current:{generationId:candidate.generationId,manifestSha256:candidate.manifestSha256}}),
    verifyPublished:async({reference})=>{verified++;assert.deepEqual(reference,candidate);return {verified:true,...candidate};}});
  assert.equal(result.completed,true);assert.equal(verified,1);assert.deepEqual(result.accepted.value.current,candidate);
  assert.equal(result.accepted.value.rollback,null);assert.equal(result.intent.value.status,'committed');f.assertForeign();
});

test('accepted CAS followed by expired lease leaves a recoverable prepared intent; readback verifies before resolution',async()=>{
  const f=europeStateFixture(),first=await f.lease(),candidate=europeTestReference();
  const intent=await f.state.reserve({lease:first,previousAccepted:await f.state.read('accepted'),candidate,nonce:'d'.repeat(32)});
  f.hooks.afterWrite=key=>{if(key===EUROPE_STATE_KEYS.accepted)f.advance(11*60000);};
  await assert.rejects(()=>f.state.commit({lease:first,intent,verification:{verified:true,...candidate}}),/lease_expired/);
  assert.equal((await f.state.read('accepted')).value.current.generationId,candidate.generationId);
  assert.equal((await f.state.read('intent')).value.status,'prepared');f.hooks.afterWrite=null;
  const lease=await f.lease(102),acceptedBefore=f.bytes('accepted');
  await assert.rejects(()=>f.state.reconcile({lease,intent,readPublished:async()=>({current:candidate}),verifyPublished:async()=>({verified:false})}),/publication_unverified/);
  const result=await f.state.reconcile({lease,intent,readPublished:async()=>({current:candidate}),verifyPublished:async()=>({verified:true,...candidate})});
  assert.equal(result.completed,true);assert.deepEqual(f.bytes('accepted'),acceptedBefore);
  assert.equal(f.mutations().filter(row=>row.key===EUROPE_STATE_KEYS.accepted).length,1);
});

test('rollback may select only the retained verified generation and preserves the outgoing current',async()=>{
  const f=europeStateFixture(),lease=await f.lease();await f.publish(lease,europeTestReference(101));await f.publish(lease,europeTestReference(102));
  const previousAccepted=await f.state.read('accepted'),intent=await f.state.rollback({lease,previousAccepted,nonce:'e'.repeat(32)});
  const result=await f.state.commit({lease,intent,verification:{verified:true,...europeTestReference(101)}});
  assert.deepEqual(result.accepted.value.current,europeTestReference(101));assert.deepEqual(result.accepted.value.rollback,europeTestReference(102));
  await assert.rejects(()=>f.state.reserve({lease,previousAccepted:result.accepted,candidate:europeTestReference(103),nonce:'f'.repeat(32),transition:'rollback'}),/rollback_reference/);
});

async function retired(){
  const f=europeStateFixture(),lease=await f.lease();await f.publish(lease,europeTestReference(101));await f.publish(lease,europeTestReference(102));
  const published=await f.publish(lease,europeTestReference(103));
  const queued=await enqueueEuropeRetention({state:f.state,storage:f.storage,lease,...published});assert.equal(queued.enqueued,1);
  return {f,lease,published};
}
const collected=reference=>({completed:true,generationId:reference.generationId,manifestSha256:reference.manifestSha256,deletedObjects:7,deletedBytes:1234,alreadyAbsentObjects:2});

test('separate cleanup selects only the obsolete generation and protects current, rollback and both report/source roots',async()=>{
  const {f,lease,published}=await retired(),acceptedBefore=f.bytes('accepted'),intentBefore=f.bytes('intent');let calls=0;
  const result=await maintainEuropeRetention({state:f.state,lease,storage:f.storage,readPinnedGenerations:async()=>[],
    collectGeneration:async({reference,witness,assertUnreferenced})=>{
      calls++;assert.equal(reference.generationId,'gen_europe_101_1');assert.deepEqual(witness.publication.accepted,published.accepted);
      const protectedState=await assertUnreferenced();assert.deepEqual(protectedState.generationIds,['gen_europe_103_1','gen_europe_102_1']);
      assert.deepEqual(protectedState.sourceRoots,[europeTestReference(103).sourceRoot,europeTestReference(102).sourceRoot]);return collected(reference);
    }});
  assert.equal(calls,1);assert.equal(result.completed,true);assert.equal(result.pending,0);assert.equal(result.collected,1);assert.equal(result.deletedObjects,7);
  assert.deepEqual(f.bytes('accepted'),acceptedBefore);assert.deepEqual(f.bytes('intent'),intentBefore);f.assertForeign();
});

test('uncertain cleanup leaves its queue witness and accepted bytes intact; a later follower resumes actual collection',async()=>{
  const {f,lease}=await retired(),acceptedBefore=f.bytes('accepted'),queueBefore=f.bytes(EUROPE_RETENTION_QUEUE);
  const first=await maintainEuropeRetention({state:f.state,lease,storage:f.storage,readPinnedGenerations:async()=>[],
    collectGeneration:async()=>({completed:false,errorCode:'outcome_unknown'})});
  assert.equal(first.status,'needs_reconciliation');assert.equal(first.pending,1);assert.deepEqual(f.bytes(EUROPE_RETENTION_QUEUE),queueBefore);
  assert.deepEqual(f.bytes('accepted'),acceptedBefore);
  const second=await maintainEuropeRetention({state:f.state,lease,storage:f.storage,readPinnedGenerations:async()=>[],collectGeneration:async({reference,assertUnreferenced})=>{
    await assertUnreferenced();return {...collected(reference),deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:9};}});
  assert.equal(second.completed,true);assert.equal(second.pending,0);assert.equal(second.alreadyAbsentObjects,9);assert.deepEqual(f.bytes('accepted'),acceptedBefore);
});

test('an active reader pin and a pending publication protect an otherwise obsolete generation before the collector runs',async()=>{
  const {f,lease}=await retired();let calls=0;
  const run=pinned=>maintainEuropeRetention({state:f.state,lease,storage:f.storage,readPinnedGenerations:async()=>pinned,
    collectGeneration:async({reference})=>{calls++;return collected(reference);}});
  let result=await run(['gen_europe_101_1']);assert.equal(result.errorCode,'europe_retention_protected');assert.equal(calls,0);
  await f.state.reserve({lease,previousAccepted:await f.state.read('accepted'),candidate:europeTestReference(101),nonce:'9'.repeat(32)});
  result=await run([]);assert.equal(result.errorCode,'europe_retention_protected');assert.equal(calls,0);
});

test('queue write failure is cleanupPending only and cannot undo newly accepted Europe',async()=>{
  const f=europeStateFixture(),lease=await f.lease();await f.publish(lease,europeTestReference(101));await f.publish(lease,europeTestReference(102));
  const published=await f.publish(lease,europeTestReference(103)),acceptedBefore=f.bytes('accepted');
  f.hooks.beforeWrite=key=>{if(key===EUROPE_RETENTION_QUEUE)throw Error('synthetic_queue_transport');};
  const failed=await enqueueEuropeRetention({state:f.state,lease,storage:f.storage,...published});
  assert.equal(failed.completed,false);assert.equal(failed.cleanupPending,true);assert.equal(failed.acceptedStateWrites,0);assert.deepEqual(f.bytes('accepted'),acceptedBefore);
  f.hooks.beforeWrite=null;const resumed=await enqueueEuropeRetention({state:f.state,lease,storage:f.storage,...published});
  assert.equal(resumed.completed,true);assert.equal(resumed.pending,1);assert.equal(resumed.enqueued,1);
});

test('failed retention preserves bounded transport diagnosis while rejecting private error material',async()=>{
  const f=europeStateFixture(),lease=await f.lease();
  await f.publish(lease,europeTestReference(101));await f.publish(lease,europeTestReference(102));
  const published=await f.publish(lease,europeTestReference(103));
  await enqueueEuropeRetention({state:f.state,storage:f.storage,lease,...published});
  const accepted=f.bytes('accepted'),intent=f.bytes('intent');
  for(const [error,code,diagnostic] of [
    [Object.assign(Error('europe_storage_transport'),{storageDiagnostic:{method:'GET',area:'storage',attempts:3,transportCode:'ECONNRESET'}}),
      'europe_storage_transport',{method:'GET',area:'storage',attempts:3,transportCode:'ECONNRESET'}],
    [Object.assign(Error('PRIVATE host key body'),{storageDiagnostic:{method:'GET',area:'storage',attempts:3,transportCode:'TIMEOUT',key:'PRIVATE'}}),
      'europe_retention_operation_failed',undefined],
  ]){
    const result=await maintainEuropeRetention({state:f.state,storage:f.storage,lease,readPinnedGenerations:async()=>[],
      collectGeneration:async()=>{throw error;}});
    assert.equal(result.completed,false);assert.equal(result.pending,1);assert.equal(result.stage,'generation_collection');
    assert.equal(result.errorCode,code);assert.deepEqual(result.storageDiagnostic,diagnostic);
    assert.doesNotMatch(JSON.stringify(result),/PRIVATE|host key|body/);
    assert.deepEqual(f.bytes('accepted'),accepted);assert.deepEqual(f.bytes('intent'),intent);
  }
});

test('state rejects foreign scope, corrupted canonical bytes and invalid immutable references before writes',async()=>{
  const f=europeStateFixture();await assert.rejects(()=>f.state.read('china'),/scope/);
  assert.throws(()=>validateEuropeGenerationReference({...europeTestReference(),generationId:'gen_china_101_1'}),/generation_id/);
  assert.throws(()=>validateEuropeGenerationReference({...europeTestReference(),sourceRoot:'catalog/market-rebuild/v1/china/runs/101/1/source/'}),/source_root/);
  assert.throws(()=>validateEuropeGenerationReference({...europeTestReference(),owner:{runId:'999',attempt:'1',revision:'a'.repeat(40)}}),/generation_owner/);
  const lease=await f.lease(),row=f.objects.get(EUROPE_STATE_KEYS.lease);row.data=Buffer.from(JSON.stringify(lease.value)+'\n');
  await assert.rejects(()=>f.state.assertLease(lease),/canonical_document/);assert.equal(f.mutations().length,1);f.assertForeign();
});

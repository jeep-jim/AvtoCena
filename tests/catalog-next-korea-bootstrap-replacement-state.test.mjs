import test from 'node:test';
import assert from 'node:assert/strict';
import {koreaStateFixture,koreaTestReference,KOREA_TEST_TIME} from './fixtures/catalog-next-korea-state-fixture.mjs';
import {KOREA_STATE_KEYS,koreaStateBytes} from '../scripts/catalog-next/korea-state.mjs';

const reference=(run,extra={})=>koreaTestReference(run,{
  sourceRoot:'catalog/market-rebuild/v1/korea/runs/100/1/source/',sourceReceiptSha256:'a'.repeat(64),
  runtimeSha:'b'.repeat(40),receiptSha256:String(run%10).repeat(64),
  owner:{runId:String(run),attempt:'1',revision:'a'.repeat(40)},...extra,
});
async function setup(){
  const f=koreaStateFixture(),oldLease=await f.lease(101),expectedCandidate=reference(101);
  const intent=await f.state.reserve({lease:oldLease,previousAccepted:await f.state.read('accepted'),
    candidate:expectedCandidate,nonce:'d'.repeat(32)});
  await f.state.releaseLease({lease:oldLease});
  const lease=await f.lease(102),candidate=reference(102),nonce='e'.repeat(32);
  return {f,args:{lease,intent,candidate,nonce,expectedCandidate}};
}
const accepted=value=>({version:1,kind:'korea-accepted-v1',market:'korea',revision:1,acceptedAt:KOREA_TEST_TIME,
  publicationNonce:'d'.repeat(32),current:value,rollback:null});

test('bootstrap replacement performs one intent CAS and preserves the exact predecessor through commit',async()=>{
  const {f,args}=await setup(),before=f.mutations().length,leaseBefore=f.bytes('lease');
  const intent=await f.state.replacePreparedBootstrap(args);
  assert.deepEqual(f.mutations().slice(before),[{op:'write',key:KOREA_STATE_KEYS.intent,condition:{ifMatch:args.intent.etag}}]);
  assert.equal((await f.state.read('accepted')).found,false);
  assert.deepEqual(f.bytes('lease'),leaseBefore);
  assert.equal(intent.value.status,'prepared');assert.equal(intent.value.revision,args.intent.value.revision+1);
  assert.deepEqual(intent.value.candidate,args.candidate);assert.deepEqual(intent.value.supersededCandidate,args.expectedCandidate);
  assert.deepEqual(intent.value.owner,args.lease.value.owner);assert.equal(intent.value.leaseNonce,args.lease.value.nonce);
  assert.equal(intent.value.leaseEpoch,args.lease.value.epoch);assert.equal(intent.value.nonce,args.nonce);
  assert.deepEqual(intent.value.previous,args.intent.value.previous);
  const committed=await f.state.commit({lease:args.lease,intent,verification:{verified:true,...args.candidate}});
  assert.deepEqual(committed.accepted.value.current,args.candidate);assert.equal(committed.accepted.value.rollback,null);
  assert.deepEqual((await f.state.read('intent')).value.supersededCandidate,args.expectedCandidate);
  assert.equal(committed.intent.value.status,'committed');f.assertForeign();
});

test('a lost replacement acknowledgement settles by exact readback; a missing write is never replayed',async t=>{
  await t.test('exact replacement bytes exist',async()=>{
    const {f,args}=await setup(),before=f.mutations().length;
    f.hooks.afterWrite=key=>{if(key===KOREA_STATE_KEYS.intent)throw Error('acknowledgement_lost');};
    const result=await f.state.replacePreparedBootstrap(args);
    assert.deepEqual(result.value.candidate,args.candidate);assert.equal(f.mutations().length,before+1);
    assert.equal((await f.state.read('accepted')).found,false);
  });
  await t.test('write did not arrive',async()=>{
    const {f,args}=await setup(),before=f.mutations().length,oldBytes=f.bytes('intent');
    f.hooks.beforeWrite=key=>{if(key===KOREA_STATE_KEYS.intent)throw Error('write_not_arrived');};
    await assert.rejects(()=>f.state.replacePreparedBootstrap(args),/write_not_committed/);
    assert.equal(f.mutations().length,before+1);assert.deepEqual(f.bytes('intent'),oldBytes);
    assert.equal((await f.state.read('accepted')).found,false);
  });
});

test('replacement refuses a wrong predecessor and an intent with a stale ETag',async t=>{
  await t.test('wrong immutable predecessor',async()=>{
    const {f,args}=await setup(),before=f.mutations().length;
    await assert.rejects(()=>f.state.replacePreparedBootstrap({...args,
      expectedCandidate:{...args.expectedCandidate,manifestSha256:'9'.repeat(64)}}),/bootstrap_predecessor/);
    assert.equal(f.mutations().length,before);
  });
  await t.test('same intent bytes under another ETag',async()=>{
    const {f,args}=await setup(),before=f.mutations().length;
    f.put('intent',args.intent.value);
    await assert.rejects(()=>f.state.replacePreparedBootstrap(args),/intent_changed/);
    assert.equal(f.mutations().length,before);
  });
  await t.test('intent changes after initial exact read',async()=>{
    const {f,args}=await setup(),before=f.mutations().length;let reads=0;
    f.hooks.beforeRead=key=>{if(key===KOREA_STATE_KEYS.intent&&++reads===2)f.put('intent',args.intent.value);};
    await assert.rejects(()=>f.state.replacePreparedBootstrap(args),/intent_changed/);
    assert.equal(f.mutations().length,before);
  });
});

test('accepted state is required absent again immediately before replacement',async t=>{
  for(const late of [false,true])await t.test(late?'accepted appears during checks':'accepted already exists',async()=>{
    const {f,args}=await setup(),before=f.mutations().length;let reads=0;
    if(late)f.hooks.beforeRead=key=>{if(key===KOREA_STATE_KEYS.accepted&&++reads===2)f.put('accepted',accepted(args.expectedCandidate));};
    else f.put('accepted',accepted(args.expectedCandidate));
    await assert.rejects(()=>f.state.replacePreparedBootstrap(args),/accepted_changed/);
    assert.equal(f.mutations().length,before);assert.deepEqual(f.bytes('intent'),koreaStateBytes(args.intent.value));
  });
});

test('replacement binds full immutable references to the identical source, runtime and fresh owner',async t=>{
  const cases=[
    ['source root',{sourceRoot:'catalog/market-rebuild/v1/korea/runs/999/1/source/'}],
    ['source receipt',{sourceReceiptSha256:'9'.repeat(64)}],
    ['source observation',{sourceObservedAt:'2027-01-01T00:00:00.000Z'}],
    ['runtime',{runtimeSha:'c'.repeat(40)}],
    ['missing private receipt',{receiptSha256:undefined}],
    ['missing source receipt',{sourceReceiptSha256:undefined}],
    ['missing source root',{sourceRoot:undefined}],
    ['missing runtime',{runtimeSha:undefined}],
    ['missing owner',{owner:undefined}],
    ['another owner',{generationId:'gen_korea_103_1',owner:{runId:'103',attempt:'1',revision:'a'.repeat(40)}}],
  ];
  for(const [name,change]of cases)await t.test(name,async()=>{
    const {f,args}=await setup(),before=f.mutations().length;
    await assert.rejects(()=>f.state.replacePreparedBootstrap({...args,candidate:{...args.candidate,...change}}),/bootstrap_/);
    assert.equal(f.mutations().length,before);
  });
  await t.test('same generation',async()=>{
    const {f,args}=await setup(),before=f.mutations().length;
    await assert.rejects(()=>f.state.replacePreparedBootstrap({...args,candidate:args.expectedCandidate}),/bootstrap_generation/);
    assert.equal(f.mutations().length,before);
  });
});

test('expired, lost and reused publication authority cannot replace a prepared bootstrap',async t=>{
  await t.test('lease expires',async()=>{
    const {f,args}=await setup(),before=f.mutations().length;f.advance(11*60000);
    await assert.rejects(()=>f.state.replacePreparedBootstrap(args),/lease_expired/);assert.equal(f.mutations().length,before);
  });
  await t.test('lease changes during checks',async()=>{
    const {f,args}=await setup(),before=f.mutations().length;let reads=0;
    f.hooks.beforeRead=key=>{if(key===KOREA_STATE_KEYS.lease&&++reads===2)f.put('lease',{...args.lease.value,nonce:'f'.repeat(32)});};
    await assert.rejects(()=>f.state.replacePreparedBootstrap(args),/lease_lost/);assert.equal(f.mutations().length,before);
  });
  await t.test('publication nonce reused',async()=>{
    const {f,args}=await setup(),before=f.mutations().length;
    await assert.rejects(()=>f.state.replacePreparedBootstrap({...args,nonce:args.intent.value.nonce}),/bootstrap_authority/);
    assert.equal(f.mutations().length,before);
  });
  await t.test('lease nonce reused',async()=>{
    const {f,args}=await setup();await f.state.releaseLease({lease:args.lease});
    const lease=await f.lease(102,args.intent.value.leaseNonce),before=f.mutations().length;
    await assert.rejects(()=>f.state.replacePreparedBootstrap({...args,lease}),/bootstrap_authority/);
    assert.equal(f.mutations().length,before);
  });
});

test('a replaced bootstrap must resume its saved intent and refuses a second replacement',async()=>{
  const {f,args}=await setup(),intent=await f.state.replacePreparedBootstrap(args);
  await f.state.releaseLease({lease:args.lease});const lease=await f.lease(103),before=f.mutations().length;
  await assert.rejects(()=>f.state.replacePreparedBootstrap({lease,intent,candidate:reference(103),
    expectedCandidate:args.candidate,nonce:'f'.repeat(32)}),/bootstrap_already_replaced/);
  assert.equal(f.mutations().length,before);
  const resumed=await f.state.reconcile({lease,intent,readPublished:async()=>({current:args.candidate}),
    verifyPublished:async()=>({verified:true,...args.candidate})});
  assert.equal(resumed.completed,true);assert.equal(resumed.published,true);
  assert.deepEqual(resumed.intent.value.supersededCandidate,args.expectedCandidate);f.assertForeign();
});

test('the optional predecessor cannot be loaded on a rollback or nonbootstrap intent',async t=>{
  for(const transition of ['rollback','publish'])await t.test(transition,async()=>{
    const {f,args}=await setup();
    const previous=transition==='rollback'?args.intent.value.previous:(f.put('accepted',accepted(args.expectedCandidate)),await f.state.read('accepted'));
    f.put('intent',{...args.intent.value,owner:args.lease.value.owner,candidate:args.candidate,
      supersededCandidate:args.expectedCandidate,transition,previous});
    await assert.rejects(()=>f.state.read('intent'),/bootstrap_intent/);
  });
});

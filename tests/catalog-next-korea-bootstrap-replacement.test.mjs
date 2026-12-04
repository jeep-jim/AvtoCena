import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {koreaStateFixture} from './fixtures/catalog-next-korea-state-fixture.mjs';
import {KOREA_STATE_KEYS,koreaStateDigest} from '../scripts/catalog-next/korea-state.mjs';
import {KOREA_REJECTED_BOOTSTRAP,KOREA_REJECTED_SELLER_BOOTSTRAP,KOREA_BOOTSTRAP_PRICE_AUDIT,isRejectedKoreaBootstrap,
  checkedKoreaBootstrapReplacement,checkedKoreaBootstrapHost,replaceRejectedKoreaBootstrap} from '../scripts/catalog-next/korea-bootstrap-replacement.mjs';
import {checkedKoreaLocalTarget} from '../scripts/catalog-next/korea-local-code-scope.mjs';

async function fixture({seller=false}={}){
  const f=koreaStateFixture(),audit=KOREA_BOOTSTRAP_PRICE_AUDIT;
  const oldOwner={runId:'47286666889',attempt:'1',revision:'535b27298a0f155db7bafb6bba410fb3467e8101'};
  let old={...KOREA_REJECTED_BOOTSTRAP,owner:oldOwner,sourceObservedAt:audit.sourceObservedAt,
    pricingAsOf:'2026-12-04T07:17:20.394Z',sourceRoot:'catalog/market-rebuild/v1/korea/runs/47272826473/1/source/',
    sourceReceiptSha256:audit.sourceReceiptSha256,runtimeSha:audit.runtimeSha,receiptSha256:'d'.repeat(64)};
  const prior=await f.state.acquireLease({previous:await f.state.read('lease'),owner:oldOwner,nonce:'1'.repeat(32),
    expiresAt:new Date(Date.parse(f.now())+600000).toISOString()});
  const first=structuredClone(old),accepted=await f.state.read('accepted');
  let intent=await f.state.reserve({lease:prior,previousAccepted:accepted,candidate:old,nonce:'2'.repeat(32)});
  await f.state.releaseLease({lease:prior});
  if(seller){
    const secondOwner={runId:'47326853981',attempt:'1',revision:'cf0d013602ccb329b7aef58e7a600ff2f0fe5e89'};
    const secondLease=await f.state.acquireLease({previous:await f.state.read('lease'),owner:secondOwner,nonce:'8'.repeat(32),
      expiresAt:new Date(Date.parse(f.now())+600000).toISOString()});
    const second={...old,...KOREA_REJECTED_SELLER_BOOTSTRAP,owner:secondOwner,receiptSha256:'7'.repeat(64)};
    intent=await f.state.replacePreparedBootstrap({lease:secondLease,intent,candidate:second,nonce:'9'.repeat(32),expectedCandidate:old});
    await f.state.releaseLease({lease:secondLease});old=second;
  }
  const lease=await f.lease(999,'3'.repeat(32)),next={...old,generationId:'gen_korea_999_1',manifestSha256:'e'.repeat(64),
    receiptSha256:'f'.repeat(64),owner:lease.value.owner,pricingAsOf:'2026-12-04T11:00:00.000Z'};
  const plan=JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/korea-serving-plan.json',import.meta.url)));
  const observed={pointer:{version:1,kind:'korea-local-accepted-v1',market:'korea',current:{generationId:old.generationId,manifestSha256:old.manifestSha256},rollback:null}};
  const prepared={reference:next,sourceRows:120880,rows:120876,paths:{},
    manifest:{reconciliation:{paidPriceVerifiedRows:120876,belowLegacyThresholdRows:1,sellerOnlyRows:36444,sellerStatusVerifiedRows:36444}}};
  const events=[],hooks={observe:null,prepare:null};let observedCount=0;
  const options={accepted,intent,plan,state:f.state,lease,nonce:'4'.repeat(32),run:async fn=>fn(),
    assertAuthority:async()=>{await f.state.assertLease(lease);},
    observeDormant:async()=>{events.push('host');await hooks.observe?.(++observedCount);return structuredClone(observed);},
    prepare:async args=>{events.push('prepare');assert.deepEqual(args,{sourceReference:plan.bootstrapSourceArchive});
      await hooks.prepare?.();return structuredClone(prepared);},onProgress:value=>events.push(value.phase)};
  f.events.length=0;return {f,first,old,next,prepared,observed,events,hooks,options};
}

test('the audited seller replacement reuses only source4 and retains gen7 plus its exact gen5 ancestor',async()=>{
  const x=await fixture({seller:true}),result=await replaceRejectedKoreaBootstrap(x.options);
  assert.deepEqual(result.intent.value.supersededCandidate,x.old);assert.deepEqual(result.intent.value.supersededAncestor,x.first);
  assert.deepEqual(result.intent.value.candidate,x.next);assert.equal((await x.f.state.read('accepted')).found,false);
  assert.deepEqual(x.f.mutations().map(row=>row.key),[KOREA_STATE_KEYS.intent]);
  assert.deepEqual(x.events,['host','korea_bootstrap_seller_replacement_started','prepare','host','korea_bootstrap_seller_replacement_prepared']);
  assert.equal(result.intent.value.candidate.sourceObservedAt,x.old.sourceObservedAt);x.f.assertForeign();
});

test('seller replacement refuses absent or inconsistent saved-status verification before any intent change',async t=>{
  for(const failure of ['missing','mismatch','invalid_count','price'])await t.test(failure,async()=>{
    const x=await fixture({seller:true}),before=Buffer.from(x.f.bytes('intent')),counts=x.prepared.manifest.reconciliation;
    if(failure==='missing')delete counts.sellerStatusVerifiedRows;
    if(failure==='mismatch')counts.sellerStatusVerifiedRows--;
    if(failure==='invalid_count')counts.sellerOnlyRows=counts.sellerStatusVerifiedRows=-1;
    if(failure==='price')counts.belowLegacyThresholdRows=0;
    await assert.rejects(()=>replaceRejectedKoreaBootstrap(x.options),/replacement_(seller_status|price)_verification/);
    assert.deepEqual(x.f.bytes('intent'),before);assert.equal(x.f.mutations().length,0);
    assert.deepEqual(x.observed.pointer.current,KOREA_REJECTED_SELLER_BOOTSTRAP);x.f.assertForeign();
  });
});

test('seller replacement rejects altered audited lineage, source or runtime without preparation capability',async t=>{
  for(const failure of ['missing_predecessor','ancestor_hash','ancestor_owner','candidate_hash','candidate_owner','third','source','runtime'])await t.test(failure,async()=>{
    const x=await fixture({seller:true}),input=structuredClone({accepted:x.options.accepted,intent:x.options.intent,plan:x.options.plan});
    const value=input.intent.value;
    if(failure==='missing_predecessor')delete value.supersededCandidate;
    if(failure==='ancestor_hash')value.supersededCandidate.manifestSha256='a'.repeat(64);
    if(failure==='ancestor_owner')value.supersededCandidate.owner.revision='b'.repeat(40);
    if(failure==='candidate_hash')value.candidate.manifestSha256='c'.repeat(64);
    if(failure==='candidate_owner')value.candidate.owner.revision=value.owner.revision='d'.repeat(40);
    if(failure==='third')value.supersededAncestor=structuredClone(x.first);
    if(failure==='source')input.plan.bootstrapSourceArchive.archiveReceiptSha256='e'.repeat(64);
    if(failure==='runtime')input.plan.runtimeSha='f'.repeat(40);
    await assert.rejects(()=>replaceRejectedKoreaBootstrap({...x.options,...input}),/^Error: korea_/);
    assert.equal(x.events.length,0);assert.equal(x.f.mutations().length,0);x.f.assertForeign();
  });
});

test('only the audited bootstrap is rebuilt from its complete archive before one intent CAS; source/accepted bytes are unchanged',async()=>{
  const x=await fixture(),result=await replaceRejectedKoreaBootstrap(x.options);
  assert.deepEqual(result.intent.value.supersededCandidate,x.old);assert.deepEqual(result.intent.value.candidate,x.next);
  assert.equal(result.intent.value.status,'prepared');assert.equal((await x.f.state.read('accepted')).found,false);
  assert.deepEqual(x.f.mutations().map(row=>row.key),[KOREA_STATE_KEYS.intent]);
  assert.deepEqual(x.events,['host','korea_bootstrap_price_replacement_started','prepare','host','korea_bootstrap_price_replacement_prepared']);
  assert.equal(result.intent.value.candidate.sourceObservedAt,x.old.sourceObservedAt);
  x.f.assertForeign();
  await assert.rejects(()=>replaceRejectedKoreaBootstrap({...x.options,intent:result.intent}),/replacement_intent/);
  assert.equal(x.events.filter(value=>value==='prepare').length,1);
});

test('preparation failure and missing real price verification leave the exact old intent and dormant pointer intact',async t=>{
  for(const failure of ['prepare','rows','price verification','boundary'])await t.test(failure,async()=>{
    const x=await fixture(),before=Buffer.from(x.f.bytes('intent'));
    if(failure==='prepare')x.hooks.prepare=()=>{throw Error('synthetic_prepare_failure');};
    if(failure==='rows')x.prepared.rows--;
    if(failure==='price verification')delete x.prepared.manifest.reconciliation.paidPriceVerifiedRows;
    if(failure==='boundary')x.prepared.manifest.reconciliation.belowLegacyThresholdRows=0;
    await assert.rejects(()=>replaceRejectedKoreaBootstrap(x.options),/synthetic_prepare_failure|replacement_counts|replacement_price_verification/);
    assert.deepEqual(x.f.bytes('intent'),before);assert.equal(x.f.mutations().length,0);
    assert.deepEqual(x.observed.pointer.current,KOREA_REJECTED_BOOTSTRAP);
  });
});

test('an intervening intent, host pointer or lease change refuses replacement after expensive preparation',async t=>{
  for(const failure of ['intent','host','lease'])await t.test(failure,async()=>{
    const x=await fixture();x.hooks.prepare=()=>{
      if(failure==='intent')x.f.put('intent',{...x.options.intent.value,nonce:'5'.repeat(32)});
      if(failure==='host')x.observed.pointer.current={generationId:'gen_korea_998_1',manifestSha256:'6'.repeat(64)};
      if(failure==='lease')x.f.advance(11*60000);
    };
    await assert.rejects(()=>replaceRejectedKoreaBootstrap(x.options),/intent_changed|replacement_host|lease_expired/);
    assert.equal(x.f.mutations().length,0);
  });
});

test('different audit source, runtime or prepared predecessor has no preparation or state write capability',async t=>{
  for(const failure of ['manifest','generation','owner','source receipt','runtime','archive','accepted'])await t.test(failure,async()=>{
    const x=await fixture(),input=structuredClone({accepted:x.options.accepted,intent:x.options.intent,plan:x.options.plan});
    if(failure==='manifest')input.intent.value.candidate.manifestSha256='1'.repeat(64);
    if(failure==='generation')input.intent.value.candidate.generationId='gen_korea_777_1';
    if(failure==='owner')input.intent.value.candidate.owner.revision='7'.repeat(40);
    if(failure==='source receipt')input.intent.value.candidate.sourceReceiptSha256='2'.repeat(64);
    if(failure==='runtime')input.plan.runtimeSha='3'.repeat(40);
    if(failure==='archive')input.plan.bootstrapSourceArchive.archiveReceiptSha256='4'.repeat(64);
    if(failure==='accepted')input.accepted={found:true,value:{current:x.next}};
    assert.throws(()=>checkedKoreaBootstrapReplacement(input),/^Error: korea_/);
    await assert.rejects(()=>replaceRejectedKoreaBootstrap({...x.options,...input}),/^Error: korea_/);
    assert.equal(x.events.length,0);assert.equal(x.f.mutations().length,0);
  });
});

test('code release refuses the known bad generation and replacement host cannot have a live rollback or third pointer',()=>{
  for(const rejected of [KOREA_REJECTED_BOOTSTRAP,KOREA_REJECTED_SELLER_BOOTSTRAP]){
    assert.equal(isRejectedKoreaBootstrap(rejected),true);
    for(const manifestSha256 of [rejected.manifestSha256,'a'.repeat(64)])
      assert.throws(()=>checkedKoreaLocalTarget({...rejected,manifestSha256}),/rejected_price_generation/);
  }
  const next={generationId:'gen_korea_999_1',manifestSha256:'b'.repeat(64)};
  assert.deepEqual(checkedKoreaLocalTarget(next),next);
  for(const pointer of [null,{current:next,rollback:null},{current:KOREA_REJECTED_BOOTSTRAP,rollback:next}])
    assert.throws(()=>checkedKoreaBootstrapHost({pointer},KOREA_REJECTED_BOOTSTRAP),/replacement_host/);
});

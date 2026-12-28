import test from 'node:test';
import assert from 'node:assert/strict';
import {KOREA_PRICING_REPAIR,koreaPricingRepairSource,selectKoreaPricingRepair} from '../scripts/catalog-next/korea-pricing-runtime-repair.mjs';

const plan={market:'korea',minimumYear:2015,runtimeSha:'a2305966a5144be2aa3410a3826520bc63b785d4',runtimeTree:'947dad15da4855adca29bf1f51def9a2024992c7'};
const current={generationId:'gen_korea_51973845879_1',manifestSha256:'a28f696d6f954776de529a326a0f887ad75c7236d7d3cc40b917a7d972d956ff'};
const now=Date.parse('2026-12-28T19:27:00.000Z');

test('only the reviewed correction on the original Korea pricing runtime may reuse the exact failed source', () => {
  const repaired=selectKoreaPricingRepair(plan);
  assert.deepEqual(repaired,{...plan,...KOREA_PRICING_REPAIR});
  const source=koreaPricingRepairSource(repaired,current,now);
  assert.equal(source.identity.runId,'52350669438');
  assert.equal(source.identity.producerSha,'29e18809b0d9ea00878f465aac716e4e8796b689');
  assert.equal(source.pages,6040);
  assert.equal(source.count,120785);
  for (const invalid of [{...plan,market:'europe'},{...plan,runtimeTree:'0'.repeat(40)},{...plan,preparationBinding:{}}])
    assert.equal(selectKoreaPricingRepair(invalid),invalid);
  assert.equal(koreaPricingRepairSource(plan,current,now),undefined);
  assert.equal(koreaPricingRepairSource(repaired,{...current,generationId:'gen_korea_1234_1'},now),undefined);
  assert.equal(koreaPricingRepairSource(repaired,{...current,manifestSha256:'0'.repeat(64)},now),undefined);
  assert.equal(koreaPricingRepairSource(repaired,current,Date.parse('2026-12-30T17:45:21.000Z')),undefined);
  assert.equal(koreaPricingRepairSource(repaired,current,Date.parse('2026-12-28T19:12:02.210Z')),undefined);
});

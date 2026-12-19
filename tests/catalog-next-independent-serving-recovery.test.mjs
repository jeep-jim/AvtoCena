import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readChinaDailyPlans,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readKoreaPlans} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans} from '../scripts/catalog-next/uae-prepare.mjs';
import {readEuropePlans} from '../scripts/catalog-next/europe-prepare.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const previous='9c045ef7a64c26c87da07f2534c66087c259b57d';
const candidate='fd6f3efb8aab42784b608cf2eacc06f75da5d81d';
const readers={georgia:readGeorgiaCyclePlans,green:readGreenCyclePlans,korea:readKoreaPlans,
 uae:readUaePlans,europe:readEuropePlans};

for(const [market,read] of Object.entries(readers)){
 test(market+' independent data plan accepts the reviewed 9c045ef7 to fd6f3efb transition',async()=>{
  const {servingRuntimeShas:history}=await read(root);
  const at=history.indexOf(previous);
  assert.ok(at>=0);
  assert.equal(history[at+1],candidate);
  assert.equal(new Set(history).size,history.length);
 });
}
test('China daily selection retains the live pricing binding across the catalog release and rollback',async()=>{
 const plans=await readChinaDailyPlans(root);
 const old=selectChinaDailyServingPlan(plans,previous);
 const next=selectChinaDailyServingPlan(plans,candidate);
 assert.equal(next.retainedRuntime,old.runtimeSha);
 for(const field of ['pricingRuntimeSha','pricingRuntimeTree','source','encyclopedia']){
  assert.ok(Object.hasOwn(old,field));
  assert.deepEqual(next[field],old[field]);
 }
 assert.throws(()=>selectChinaDailyServingPlan(plans,'0'.repeat(40)),/accepted_runtime/);
 assert.deepEqual(selectChinaDailyServingPlan(plans,previous),old);
});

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
const candidate='860c0cf9ddda8c40e043bc1dac346bf4618e8401';
const readers={georgia:readGeorgiaCyclePlans,green:readGreenCyclePlans,korea:readKoreaPlans,
 uae:readUaePlans,europe:readEuropePlans};

for(const [market,read] of Object.entries(readers)){
 test(market+' independent data plan accepts the reviewed 9c045ef7 to 860c0cf9 transition',async()=>{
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

test('only the verified interface tree is eligible, without calculator changes or a partial AJ witness',async()=>{
 const scope=await import('../scripts/catalog-next/catalog-recovery-scope.mjs');
 const plan=selectChinaDailyServingPlan(await readChinaDailyPlans(root),candidate);
 const witness=scope.JAPAN_NATIONAL_KNOWLEDGE_WITNESS;
 assert.equal(scope.japanNationalReleaseBindingReady(),true);
 assert.equal(scope.japanNationalKnowledgeWitnessPassed(witness,plan),true);
 assert.equal(plan.runtimeTree,'97111d09b4e86cb2a692b7438b855fe84cbced40');
 assert.equal(plan.runtimeFiles.length,77);
 assert.equal(plan.runtimeFiles.some(p=>p.startsWith('apps/web/lib/encyclopedia/')),false);
 assert.equal(witness.cases,400);
 for(const patch of [{cases:399},{runtimeSha:previous},{runtimeTree:'84ae2b923effd73913d008d62e012a4fb3061661'}])
  assert.equal(scope.japanNationalKnowledgeWitnessPassed({...witness,...patch},plan),false);
 for(const patch of [{runtimeTree:'84ae2b923effd73913d008d62e012a4fb3061661'},
   {runtimeFiles:[...plan.runtimeFiles,'apps/web/lib/encyclopedia/calculation-index.ts']},
   {runtimeFiles:plan.runtimeFiles.filter(p=>p!=='apps/web/lib/catalog/japan-projection-ready.ts')},
   {retainedRuntime:candidate},{runtimeSha:previous}]){
  assert.equal(scope.isJapanNationalProfile({...plan,...patch}),false);
 }
});

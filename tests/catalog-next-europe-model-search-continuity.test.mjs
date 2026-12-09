import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {plan} from './helpers/europe-model-search-fixture.mjs';
import {EUROPE_MODEL_SEARCH_RETAINED_SERVING_PLAN as retained,EUROPE_MODEL_SEARCH_EUROPE_SERVING_PLAN as europe,europeModelSearchBindingReady}
  from '../scripts/catalog-next/europe-model-search-code-scope.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF as sibling} from '../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
import {EUROPE_LOCAL_RETAINED_SERVING_PLAN as beforeEurope} from '../scripts/catalog-next/europe-local-code-scope.mjs';
import {unwrapEuropeServingPlan} from '../scripts/catalog-next/europe-serving-continuity.mjs';
import {readKoreaPlans,koreaServingObservationParameters} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans,uaeServingObservationParameters} from '../scripts/catalog-next/uae-prepare.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {readEuropePlans,europeServingObservationParameters,checkedEuropeServingRuntimeObservation} from '../scripts/catalog-next/europe-prepare.mjs';
import {readChinaDailyPlans,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
const ROOT=fileURLToPath(new URL('../',import.meta.url)),directoryName='.github/operations/catalog-next';
const rejectedOldJapan='69cdca83705f61b76d8a11062b68b2cba996a710';
const readers={korea:readKoreaPlans,uae:readUaePlans,green:readGreenCyclePlans,georgia:readGeorgiaCyclePlans,europe:readEuropePlans};
const check=(market,values)=>market==='korea'?koreaServingObservationParameters(values).runtimeShas
  :market==='uae'?uaeServingObservationParameters(values).runtimeShas
  :market==='europe'?(europeServingObservationParameters(values).runtimeShas??values)
  :checkedParserServingRuntimeChoices(market,{runtimeSha:values[0]},values);
async function fixture(t){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'model-search-continuity-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const directory=path.join(root,directoryName);await fs.mkdir(directory,{recursive:true});
  for(const name of await fs.readdir(path.join(ROOT,directoryName)))if(name.endsWith('.json'))
    await fs.copyFile(path.join(ROOT,directoryName,name),path.join(directory,name));
  const write=value=>fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(value));
  await write(retained);const baseline=Object.fromEntries(await Promise.all(Object.entries(readers).map(async([market,read])=>[market,await read(root)])));
  return {root,write,baseline};
}

test('all five data cycles preserve their exact preparation plans across the reviewed search successor',async t=>{
  const f=await fixture(t);await f.write(plan);
  if(!europeModelSearchBindingReady()){
    for(const read of Object.values(readers))await assert.rejects(()=>read(f.root),/serving_plan_binding|plan_binding/);
    return;
  }
  assert.deepEqual(unwrapEuropeServingPlan(plan),{servingCodePlan:beforeEurope,europeServingCodePlan:plan,europeServingPlans:[europe,retained,plan]});
  for(const [market,read] of Object.entries(readers)){
    const next=await read(f.root),old=f.baseline[market],chain=[...old.servingRuntimeShas,plan.runtimeSha];
    assert.deepEqual(next.plan,old.plan,market+' preparation');assert.deepEqual(next.servingRuntimeShas,chain,market+' observation');
    assert.deepEqual(check(market,chain),chain);assert.equal(chain.at(-2),retained.runtimeSha);assert.equal(chain.filter(sha=>sha===sibling.runtimeSha).length,1);
    if(market==='korea'||market==='uae'){assert.deepEqual(next.codePlan,old.codePlan);assert.deepEqual(next.inheritedServingCodePlan,beforeEurope);}
    if(market==='green'||market==='georgia')assert.deepEqual(next.preparationPlan,old.preparationPlan);
    if(market==='europe'){
      assert.deepEqual(next.codePlan,europe);assert.deepEqual(next.servingCodePlan,plan);
      for(const runtimeSha of chain)assert.equal(checkedEuropeServingRuntimeObservation({version:1,kind:'europe-host-observation-v1',runtimeSha},chain),runtimeSha);
      assert.throws(()=>checkedEuropeServingRuntimeObservation({version:1,kind:'europe-host-observation-v1',runtimeSha:rejectedOldJapan},chain),/serving_runtime_observation/);
    }
  }
});

test('a sibling Japan runtime, missing predecessor or changed pricing tuple cannot enter the new data history',async t=>{
  const f=await fixture(t);
  for(const [market,old] of Object.entries(f.baseline)){
    const prefix=old.servingRuntimeShas,chain=[...prefix,plan.runtimeSha];
    const invalid=[chain.toReversed(),[...chain,plan.runtimeSha],[...prefix,sibling.runtimeSha,plan.runtimeSha],
      ...prefix.map((_,i)=>chain.filter((_,j)=>j!==i))];
    for(const values of invalid)if(market!=='europe'||values.length!==1)
      assert.throws(()=>check(market,values),/serving_runtime_choices/,market);
  }
  for(const delta of [{runtimeTree:'0'.repeat(40)},{runtimeFiles:[]},{retainedRuntime:beforeEurope.runtimeSha},
    {countAcceptance:'lower-bound'},{pricingRuntimeSha:plan.runtimeSha},{pricingRuntimeTree:'e'.repeat(40)},
    {encyclopedia:{changed:true}},{minimumYear:null}]){
    await f.write({...plan,...delta});
    for(const read of Object.values(readers))await assert.rejects(()=>read(f.root),/serving_plan_binding|plan_binding/);
  }
});

test('China daily retains every previous profile and the original pricing baseline',async t=>{
  const f=await fixture(t),old=await readChinaDailyPlans(f.root);await f.write(plan);
  if(!europeModelSearchBindingReady()){
    await assert.rejects(()=>readChinaDailyPlans(f.root),/serving|profile|scope/);return;
  }
  const next=await readChinaDailyPlans(f.root);
  assert.deepEqual(next.pricingPlan,old.pricingPlan);
  assert.deepEqual(next.servingPlans.filter(row=>row.runtimeSha!==plan.runtimeSha),old.servingPlans);
  assert.deepEqual(next.servingPlans.filter(row=>row.runtimeSha===plan.runtimeSha),[plan]);
  assert.deepEqual(selectChinaDailyServingPlan(next,retained.runtimeSha),retained);
  assert.deepEqual(selectChinaDailyServingPlan(next,plan.runtimeSha),plan);
  assert.deepEqual(selectChinaDailyServingPlan(next,europe.runtimeSha),europe);
  assert.throws(()=>selectChinaDailyServingPlan(next,rejectedOldJapan),/accepted_runtime|serving_runtime|serving_plan/);
});

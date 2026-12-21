import * as recoveryNational from '../scripts/catalog-next/catalog-recovery-scope.mjs';
import * as acceptedRecoveryNational from '../scripts/catalog-next/catalog-budget-recovery-accepted-scope.mjs';
import * as firstResults from '../scripts/catalog-next/japan-first-results-scope.mjs';
import * as lifecycleNational from '../scripts/catalog-next/japan-lifecycle-scope.mjs';
import * as successorNational from '../scripts/catalog-next/japan-national-successor-scope.mjs';
import * as initialNational from '../scripts/catalog-next/japan-national-initial-scope.mjs';
import {isJapanNationalProfile} from '../scripts/catalog-next/japan-national-code-scope.mjs';
import {isCatalogIdentityProfile} from '../scripts/catalog-next/catalog-identity-code-scope.mjs';
import {checkoutManagementPreparation} from '../scripts/catalog-next/management-preparation-runtime.mjs';
import {isJapanDriveCompleteProfile} from '../scripts/catalog-next/japan-drive-complete-code-scope.mjs';
import {isJapanDriveSpeedProfile} from '../scripts/catalog-next/japan-drive-speed-code-scope.mjs';
import {isCatalogAwdProfile} from '../scripts/catalog-next/catalog-brand-model-awd-code-scope.mjs';
import {isCatalogBrandModelProfile} from '../scripts/catalog-next/catalog-brand-model-code-scope.mjs';
import {isCatalogRailProfile} from '../scripts/catalog-next/catalog-rail-code-scope.mjs';
import {isCatalogRecoveryProfile} from '../scripts/catalog-next/catalog-recovery-code-scope.mjs';
import {isEuropeModelSearchSpeedProfile} from '../scripts/catalog-next/europe-model-search-speed-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {plan} from './helpers/europe-model-search-fixture.mjs';
import {EUROPE_MODEL_SEARCH_RETAINED_SERVING_PLAN as retained,EUROPE_MODEL_SEARCH_EUROPE_SERVING_PLAN as europe,europeModelSearchBindingReady,isEuropeModelSearchProfile}
  from '../scripts/catalog-next/europe-model-search-code-scope.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF as sibling,isJapanDrivePageFillEuropeProfile,verifyJapanDrivePageFillEuropeReviewedSource} from '../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
import {EUROPE_LOCAL_RETAINED_SERVING_PLAN as beforeEurope} from '../scripts/catalog-next/europe-local-code-scope.mjs';
import {unwrapEuropeServingPlan} from '../scripts/catalog-next/europe-serving-continuity.mjs';
import {readKoreaPlans,koreaServingObservationParameters} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans,uaeServingObservationParameters} from '../scripts/catalog-next/uae-prepare.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {readEuropePlans,europeServingObservationParameters,checkedEuropeServingRuntimeObservation} from '../scripts/catalog-next/europe-prepare.mjs';
import {readChinaDailyPlans,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
import {isEuropeLocalProfile} from '../scripts/catalog-next/europe-code-family.mjs';
import {JAPAN_DRIVE_RETAINED_SERVING_PLAN as recommendationsPlan} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {verifyGeorgiaRecommendationsReviewedSource} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';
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

const command=(cwd,args)=>execFileSync('/usr/bin/git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']});
async function shallowCheckout(t,market,depthOverride){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'model-search-shallow-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const origin=path.join(root,'origin');await fs.mkdir(origin);command(origin,['init','--quiet']);
  command(origin,['config','user.name','Fixture']);command(origin,['config','user.email','fixture@example.invalid']);
  const commit=async name=>{await fs.writeFile(path.join(origin,name),name+'\n');command(origin,['add',name]);command(origin,['commit','--quiet','-m',name]);return command(origin,['rev-parse','HEAD']).trim();};
  const pricing=await commit('pricing'),pricingTree=command(origin,['rev-parse',pricing+'^{tree}']).trim();
  const shared=await commit('shared'),recommendations=await commit('recommendations'),drive=await commit('drive'),count=await commit('count'),
    savedEurope=await commit('europe'),combined=await commit('combined'),search=await commit('search');
  const title={korea:'Korea',uae:'Uae',europe:'Europe'}[market],name='checkout'+title+'Runtime';
  const raw=await fs.readFile(path.join(ROOT,'scripts/catalog-next/'+market+'-prepare.mjs'),'utf8');
  const start=raw.indexOf('export async function '+name+'('),end=raw.indexOf('\nexport async function seal'+title+'File',start);
  assert(start>=0&&end>start);let body=raw.slice(start,end).replace('export async function ','async function ');
  if(depthOverride){
    // Alter only the historical bd4 branch exercised below. The separate
    // exact speed sibling has its own acquisition depth and remains untouched.
    const branch=market==='europe'
      ?/if\(isEuropeModelSearchProfile\(servingCodePlan\)\)\{[\s\S]*?\n  }/.exec(body)?.[0]
      :"isEuropeModelSearchProfile(publishedServingCodePlan)?'--depth=7'";
    assert(branch);assert.equal(body.split(branch).length,2);
    assert.equal(branch.split("'--depth=7'").length,2);
    body=body.replace(branch,branch.replace("'--depth=7'",`'--depth=${depthOverride}'`));
  }
  const directory=path.join(root,market+'-runtime-'+pricing),fetches=[];
  const alias=new Map([[plan.runtimeSha,search],[retained.runtimeSha,combined],[europe.runtimeSha,savedEurope],
    [beforeEurope.runtimeSha,count],[recommendationsPlan.runtimeSha,recommendations],[recommendationsPlan.retainedRuntime,shared]]);
  const unchanged=()=>{assert.equal(command(directory,['rev-parse','HEAD']).trim(),pricing);assert.equal(command(directory,['status','--porcelain']),'');};
  const execute=async(bin,args,options)=>{
    assert.equal(bin,'/usr/bin/git');let mapped=args;
    if(args.includes('fetch')){
      assert([pricing,plan.runtimeSha].includes(args.at(-1)));
      fetches.push({ref:args.at(-1),depth:args.find(value=>value.startsWith('--depth='))});
      mapped=args.map(value=>value==='https://github.com/jeep-jim/AvtoCena.git'?'file://'+origin:alias.get(value)??value);
    }
    return {stdout:command(options.cwd,mapped)};
  };
  // Use the real unchanged parent guards against real shallow Git histories.
  // Stop at their subsequent tree check: this is checkout acquisition evidence,
  // never synthetic proof of the reviewed production source bytes.
  const parentGuard=async(verify,checkedPlan,git)=>{
    const reachedTree=Error('parent_verified');
    try{
      await verify({plan:checkedPlan,git:async args=>{
        if(args[0]==='rev-parse')throw reachedTree;
        assert.deepEqual(args,['rev-list','--parents','-n','1',checkedPlan.runtimeSha]);
        let out=await git(args.map(value=>alias.get(value)??value));
        for(const [runtime,fixture]of alias)out=out.replaceAll(fixture,runtime);
        return out;
      }});assert.fail('source verifier must reach its next tree gate');
    }catch(error){if(error!==reachedTree)throw error;}
  };
  let checked=false;
  const verifyPublished=async({git,plan:received})=>{
    assert.equal(received,plan);unchanged();
    assert.equal((await git(['rev-list','--parents','-n','1',search])).trim(),search+' '+combined);
    await parentGuard(verifyJapanDrivePageFillEuropeReviewedSource,retained,git);
    for(const [child,parent]of [[savedEurope,count],[count,drive],[drive,recommendations]])
      assert.equal((await git(['rev-list','--parents','-n','1',child])).trim(),child+' '+parent);
    await parentGuard(verifyGeorgiaRecommendationsReviewedSource,recommendationsPlan,git);checked=true;
  };
  const context={fs,path,execute,recoveryNational,acceptedRecoveryNational,firstResults,lifecycleNational,successorNational,
  checkoutManagementPreparation:async options=>{const value=await checkoutManagementPreparation(options);assert.equal(value,null,'historical checkout must not activate a new producer');return value;},systemPath:process.env.PATH,initialNational,isJapanNationalProfile,isCatalogIdentityProfile,isJapanDriveCompleteProfile,isJapanDriveSpeedProfile,isCatalogAwdProfile,isCatalogBrandModelProfile,isCatalogRailProfile,isCatalogRecoveryProfile,isEuropeModelSearchSpeedProfile,isEuropeModelSearchProfile,isJapanDrivePageFillEuropeProfile,isEuropeLocalProfile,
    isGreenLocalProfile:()=>false,isGeorgiaLocalProfile:()=>false,
    verifyEuropeLocalPricingProjection:market==='europe'?async()=>unchanged():verifyPublished,
    verifyEuropeModelSearchPricingProjection:verifyPublished,
    need:(value,code)=>{if(!value)throw Error(market+'_prepare_'+code);},
    ['read'+title+'Plans']:async()=>({plan:{runtimeSha:pricing,runtimeTree:pricingTree},codePlan:{},servingCodePlan:plan,
      inheritedServingCodePlan:{runtimeSha:pricing},greenServingPlan:null}),
    ['verify'+title+'LocalReviewedSource']:async()=>unchanged(),
    ...(market==='europe'?{}:{['verify'+title+'LocalPricingProjection']:async()=>unchanged()})};
  const run=vm.runInNewContext(body+'\n'+name,context);
  if(depthOverride)await assert.rejects(run({root:ROOT,runnerTemp:root,install:false}),
    depthOverride===2?/japan_drive_page_fill_europe_direct_parent/:/georgia_recommendations_direct_parent/);
  else assert.equal((await run({root:ROOT,runnerTemp:root,install:false})).directory,directory);
  assert.equal(checked,!depthOverride);unchanged();
  assert.deepEqual(fetches,[{ref:pricing,depth:'--depth=2'},{ref:plan.runtimeSha,depth:'--depth='+(depthOverride??7)}]);
}
for(const market of ['korea','uae','europe']){
  test(market+' fresh shallow checkout preserves every inherited source parent and the pricing worktree',t=>shallowCheckout(t,market));
  test(market+' two-commit checkout refuses the combined parent at its shallow boundary',t=>shallowCheckout(t,market,2));
  test(market+' six-commit checkout still refuses the oldest required recommendations parent',t=>shallowCheckout(t,market,6));
}

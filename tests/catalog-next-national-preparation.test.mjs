import {writeMarketPlans} from './helpers/market-plan-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {mkdirSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {managementPreparationPlan,selectManagementPreparationPlan,isManagementPreparationPlan,
  chinaPreparationReferenceCompatible,chinaAcceptedPreparationReference,chinaPreparationTransitionPassed,
  verifyManagementPreparationCheckout} from '../scripts/catalog-next/management-preparation-runtime.mjs';
import {JAPAN_NATIONAL_RETAINED_SERVING_PLAN as parent,JAPAN_NATIONAL_EXACT_SOURCE_PROOF as proof,
  JAPAN_NATIONAL_CODE_PATHS as files,JAPAN_NATIONAL_PRICING_DIFF as pricingDiff,
  JAPAN_NATIONAL_PRICING_FILES as pricingFiles,japanNationalReleaseBindingReady}
  from '../scripts/catalog-next/japan-national-code-scope.mjs';
import {JAPAN_NATIONAL_RETAINED_SERVING_PLAN as identity,JAPAN_NATIONAL_RUNTIME as initialRuntime}
  from '../scripts/catalog-next/japan-national-initial-scope.mjs';
import {readChinaDailyPlans,checkoutChinaDailyRuntimes,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';

const serving={...parent,...Object.fromEntries(['runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime']
  .map(key=>[key,proof[key]])),runtimeFiles:[...files],pricingToServingDiffSha256:pricingDiff,pricingToServingFiles:[...pricingFiles]};
const directory=new URL('../.github/operations/catalog-next/',import.meta.url);
const historical=Object.fromEntries(await Promise.all(['china','europe','korea','uae'].map(async market=>
  [market,JSON.parse(await fs.readFile(new URL(market+(market==='china'?'-plan.json':'-serving-plan.json'),directory)))])));

test('the successor retains the initial national producer until each of the four running apps changes',async t=>{
  assert.equal(japanNationalReleaseBindingReady(),true);
  assert.equal(parent.runtimeSha,initialRuntime);
  for(const old of Object.values(historical)){
    const before=JSON.stringify(old);
    const initialPrior=selectManagementPreparationPlan(old,parent,identity.runtimeSha);
    assert.equal(initialPrior.runtimeSha,identity.runtimeSha);
    assert.deepEqual(initialPrior,managementPreparationPlan(old,identity));
    const prior=selectManagementPreparationPlan(old,serving,parent.runtimeSha);
    assert.equal(prior.runtimeSha,parent.runtimeSha);
    assert.deepEqual(prior,managementPreparationPlan(old,parent));
    const next=selectManagementPreparationPlan(old,serving,proof.runtimeSha);
    assert.equal(next.runtimeSha,proof.runtimeSha);
    assert.equal(next.runtimeTree,proof.runtimeTree);
    assert.equal(next.preparationBinding.historicalRuntimeSha,old.runtimeSha);
    assert.equal(next.preparationBinding.reviewedManifestSha256,proof.manifestSha256);
    assert.ok(isManagementPreparationPlan(prior)&&isManagementPreparationPlan(next));
    assert.equal(isManagementPreparationPlan({...next,preparationBinding:prior.preparationBinding}),false);
    assert.equal(isManagementPreparationPlan({...next,runtimeTree:prior.runtimeTree}),false);
    assert.equal(selectManagementPreparationPlan(old,{...serving,runtimeTree:prior.runtimeTree},proof.runtimeSha),old);
    assert.equal(selectManagementPreparationPlan(old,serving,'f'.repeat(40)),old);
    assert.equal(JSON.stringify(old),before);
  }
  const plan=managementPreparationPlan(historical.europe,serving);
  const unrelated=await fs.mkdtemp(path.join(os.tmpdir(),'identity-unverified-'));
  t.after(()=>fs.rm(unrelated,{recursive:true,force:true}));
  execFileSync('git',['init','-q',unrelated]);
  execFileSync('git',['-C',unrelated,'-c','user.name=Fixture','-c','user.email=test@example.invalid',
    'commit','-qm','Unrelated checkout','--allow-empty']);
  await assert.rejects(verifyManagementPreparationCheckout(unrelated,plan),/management_preparation_checkout/);
});

test('China data-only adoption accepts the four reviewed price origins only on the same successor image',()=>{
  const old=historical.china,plan=managementPreparationPlan(old,serving),priorPlan=managementPreparationPlan(old,parent);
  assert.equal(plan.runtimeSha,proof.runtimeSha);
  const next={runtimeSha:proof.runtimeSha,pricingRuntimeSha:proof.runtimeSha,generationId:'gen_china_2_1',imageId:'sha256:'+'7'.repeat(64)};
  for(const pricingRuntimeSha of [old.runtimeSha,identity.runtimeSha,parent.runtimeSha,proof.runtimeSha]){
    const previous={...next,pricingRuntimeSha,generationId:'gen_china_1_1'};
    assert.ok(chinaAcceptedPreparationReference(previous,old));
    assert.ok(chinaPreparationReferenceCompatible(previous,plan));
    assert.ok(chinaPreparationTransitionPassed(previous,next,plan));
    for(const patch of [{runtimeSha:parent.runtimeSha},{pricingRuntimeSha:parent.runtimeSha},
      {imageId:'sha256:'+'9'.repeat(64)},{generationId:previous.generationId}])
      assert.equal(chinaPreparationTransitionPassed(previous,{...next,...patch},plan),false);
    assert.equal(chinaPreparationTransitionPassed({...previous,runtimeSha:parent.runtimeSha},next,plan),false);
  }
  assert.equal(chinaAcceptedPreparationReference({...next,runtimeSha:parent.runtimeSha},old),false);
  assert.equal(chinaPreparationReferenceCompatible({...next,pricingRuntimeSha:identity.retainedRuntime},plan),false);
  assert.equal(chinaPreparationReferenceCompatible({...next,runtimeSha:parent.runtimeSha,pricingRuntimeSha:identity.runtimeSha},priorPlan),true);
  assert.equal(chinaAcceptedPreparationReference({...next,pricingRuntimeSha:'9'.repeat(40)},old),false);
  assert.equal(chinaPreparationReferenceCompatible({...next,runtimeSha:parent.runtimeSha},priorPlan),false);
  assert.equal(chinaPreparationReferenceCompatible(next,{...plan,runtimeTree:parent.runtimeTree}),false);
});

test('Japan national rollout checks out independent producer and serving roots for both images before the running image is known',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'identity-prep-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const plans=path.join(root,'.github/operations/catalog-next');
  await fs.cp(directory,plans,{recursive:true,dereference:true});
  await writeMarketPlans(path.join(plans,'china-code-serving-plan.json'),JSON.stringify(serving));
  const planSet=await readChinaDailyPlans(root),worktrees=new Map();
  const result=await checkoutChinaDailyRuntimes({root,runnerTemp:root,git(args){
    if(args[0]==='worktree'){mkdirSync(args[3]);worktrees.set(args[3],args[4]);}
    else assert.equal(args[0],'fetch');
  }});
  assert.equal(result.preparationRuntimeSha,proof.runtimeSha);
  assert.equal(result.pricingRuntimeSha,historical.china.runtimeSha);
  for(const runtimeSha of [parent.runtimeSha,proof.runtimeSha]){
    const servingPlan=selectChinaDailyServingPlan(planSet,runtimeSha);
    const selected=selectManagementPreparationPlan(planSet.pricingPlan,servingPlan,runtimeSha);
    assert.equal(selected.runtimeSha,runtimeSha);
    const producer=path.join(root,'china-runtime-'+runtimeSha);
    assert.equal(worktrees.get(producer),runtimeSha);
    assert.equal(worktrees.get(result.servingRoots[runtimeSha]),runtimeSha);
    assert.notEqual(producer,result.servingRoots[runtimeSha]);
    assert.equal(await fs.readlink(path.join(producer,'node_modules')),path.join(root,'node_modules'));
  }
});

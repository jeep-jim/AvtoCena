import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {managementPreparationPlan,selectManagementPreparationPlan,isManagementPreparationPlan,
  chinaPreparationTransitionPassed,chinaPreparationReferenceCompatible,chinaAcceptedPreparationReference,
  checkoutManagementPreparation} from '../scripts/catalog-next/management-preparation-runtime.mjs';
import {JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF as proof,JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN as retained,
  JAPAN_DRIVE_COMPLETE_CODE_PATHS as files,JAPAN_DRIVE_COMPLETE_PRICING_DIFF as pricingDiff,
  JAPAN_DRIVE_COMPLETE_PRICING_FILES as pricingFiles,japanDriveCompleteReleaseBindingReady}
  from '../scripts/catalog-next/japan-drive-complete-code-scope.mjs';
import {runChinaDailyCycle} from '../scripts/catalog-next/daily-controller.mjs';
import {runChinaDailyEntry} from '../scripts/catalog-next/daily-entry.mjs';
import {createChinaState,inspectChinaPublicationState} from '../scripts/catalog-next/china-state.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const copy = value => JSON.parse(JSON.stringify(value));
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key,ordered(value[key])])) : value;
const digest = value => hash(JSON.stringify(ordered(value)));
const serving = {...retained,...Object.fromEntries(['runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime'].map(key => [key,proof[key]])),
  runtimeFiles:[...files],pricingToServingDiffSha256:pricingDiff,pricingToServingFiles:[...pricingFiles]};
const historical = Object.fromEntries(await Promise.all(['china','europe','korea','uae'].map(async market =>
  [market,JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/' + market
    + (market === 'china' ? '-plan.json' : '-serving-plan.json'),import.meta.url),'utf8'))])));
const active = () => assert.equal(japanDriveCompleteReleaseBindingReady(),true,
  'Future producer integration requires the actual reviewed, released knowledge binding');

test('required catalog-next CI also replays the independent five-case host producer admission suite',() => {
  const run=spawnSync('python3',['-I','-B',fileURLToPath(new URL('./catalog-next-management-preparation-host.test.py',import.meta.url))],
    {encoding:'utf8',timeout:20000,maxBuffer:64*1024});
  assert.equal(run.status,0,run.stderr);assert.match(run.stderr,/Ran 5 tests/);assert.match(run.stderr,/\nOK\n/);
});

test('four markets keep accepted lineage immutable and select new preparation only for the observed serving successor',() => {
  active();
  for (const old of Object.values(historical)) {
    const before = JSON.stringify(old), codeBefore = JSON.stringify(serving);
    assert.equal(selectManagementPreparationPlan(old,serving,retained.runtimeSha),old);
    assert.equal(selectManagementPreparationPlan(old,serving,'a'.repeat(40)),old);
    const next = selectManagementPreparationPlan(old,serving,proof.runtimeSha);
    assert.equal(next.runtimeSha,proof.runtimeSha); assert.equal(next.runtimeTree,proof.runtimeTree);
    assert.equal(next.preparationBinding.historicalRuntimeSha,old.runtimeSha);
    assert.equal(next.preparationBinding.historicalRuntimeTree,old.runtimeTree);
    assert.equal(next.preparationBinding.reviewedManifestSha256,proof.manifestSha256);
    assert.equal(isManagementPreparationPlan(next),true);
    assert.deepEqual(next.encyclopedia,old.encyclopedia); assert.equal(next.minimumYear,old.minimumYear);
    assert.equal(JSON.stringify(old),before); assert.equal(JSON.stringify(serving),codeBefore);
  }
  assert.equal(serving.pricingRuntimeSha,historical.china.runtimeSha);
});

test('unreviewed profiles and modified producer bindings cannot start a checkout',async () => {
  active(); let calls = 0;
  const old = historical.europe, badServing = {...serving,runtimeTree:'b'.repeat(40)};
  assert.equal(managementPreparationPlan(old,badServing),old);
  assert.equal(await checkoutManagementPreparation({git:async () => { calls++; },runnerTemp:'/unused',plan:old,servingPlan:badServing}),null);
  assert.equal(calls,0);
  assert.throws(() => managementPreparationPlan({...old,runtimeSha:'c'.repeat(40)},serving),/historical_plan/);
  const next = managementPreparationPlan(old,serving);
  for (const patch of [{runtimeSha:'d'.repeat(40)},{runtimeTree:'e'.repeat(40)},{minimumYear:2014},
    {runtimeFiles:[]},{encyclopedia:{}},{preparationBinding:{...next.preparationBinding,reviewedManifestSha256:'0'.repeat(64)}}])
    assert.equal(isManagementPreparationPlan({...next,...patch}),false);
});

test('UAE next-feed producer carries the accepted 4000 USD freight lineage without moving the refresh interval',() => {
  active();
  const freight = {...historical.uae,runtimeSha:'782f8ad661f1f2ba383231acf6600a404f5340f8',
    runtimeTree:'70288738b33335f8b4bf94f39580b06f24aa116a'};
  const next = selectManagementPreparationPlan(freight,serving,proof.runtimeSha);
  assert.equal(next.preparationBinding.historicalRuntimeSha,freight.runtimeSha);
  assert.equal(next.intervalHours,48); assert.equal(isManagementPreparationPlan(next),true);
  assert.equal(selectManagementPreparationPlan(freight,serving,retained.runtimeSha),freight);
});

test('China permits only exact old-to-reviewed or reviewed-to-reviewed data transitions on the same serving image',() => {
  active(); const plan = managementPreparationPlan(historical.china,serving);
  const previous = {runtimeSha:proof.runtimeSha,pricingRuntimeSha:historical.china.runtimeSha,
    imageId:'sha256:' + '1'.repeat(64),generationId:'gen_china_1_1'};
  const candidate = {...previous,pricingRuntimeSha:proof.runtimeSha,generationId:'gen_china_2_1'};
  assert.equal(chinaPreparationTransitionPassed(previous,candidate,plan),true);
  assert.equal(chinaPreparationTransitionPassed({...previous,pricingRuntimeSha:proof.runtimeSha},candidate,plan),true);
  for (const patch of [{runtimeSha:retained.runtimeSha},{pricingRuntimeSha:'a'.repeat(40)},{imageId:'sha256:'+'2'.repeat(64)},
    {generationId:previous.generationId}]) assert.equal(chinaPreparationTransitionPassed(previous,{...candidate,...patch},plan),false);
  assert.equal(chinaPreparationReferenceCompatible({...previous,runtimeSha:retained.runtimeSha},plan),false);
  assert.equal(chinaAcceptedPreparationReference(candidate,historical.china),true);
  assert.equal(chinaAcceptedPreparationReference({...candidate,runtimeSha:retained.runtimeSha},historical.china),false);
  assert.equal(chinaAcceptedPreparationReference(previous,historical.china),true);
});

const empty = () => ({found:false,etag:null,sha256:null,value:null});
const owner = id => ({runId:String(1000+id),attempt:'1',revision:'1'.repeat(40)});
const firstAt = '2026-12-09T12:00:00.000Z',nextAt = '2026-12-11T12:00:00.000Z';
function reference(id,pricingRuntimeSha) {
  return {market:'china',generationId:`gen_china_${owner(id).runId}_1`,owner:owner(id),
    receiptSha256:hash('receipt'+id),sourceDescriptorSha256:hash('source'+id),generationManifestSha256:hash('generation'+id),
    sourceCursor:id*100,sourceObservedAt:id===1?firstAt:nextAt,runtimeSha:proof.runtimeSha,pricingRuntimeSha,imageId:'sha256:'+'4'.repeat(64)};
}
function evidence(ref,nonce,at) {
  const browserSpeedBytes=Buffer.from(JSON.stringify({release:ref.runtimeSha,passed:true,browserPassed:true,speedGuard:{passed:true}}));
  const browserDetailsBytes=Buffer.from(JSON.stringify({kind:'china-browser-details-v1',release:ref.runtimeSha,nonce,passed:true,
    generationManifestSha256:ref.generationManifestSha256,precedingSpeedReportSha256:hash(browserSpeedBytes)}));
  const raw=Buffer.from(JSON.stringify({version:1,kind:'china-host-acceptance-v1',release:ref.runtimeSha,pricingRuntimeSha:ref.pricingRuntimeSha,
    generationId:ref.generationId,generationManifestSha256:ref.generationManifestSha256,privateGenerationReceiptSha256:ref.receiptSha256,
    sourceDescriptorSha256:ref.sourceDescriptorSha256,sourceCursor:ref.sourceCursor,sourceObservedAt:ref.sourceObservedAt,imageId:ref.imageId,
    nonce,acceptedAt:at,retainedContainerId:'5'.repeat(64),browser:{release:ref.runtimeSha,nonce,passed:true,functionalPassed:true,speedPassed:true,
      speedReportSha256:hash(browserSpeedBytes),detailsReportSha256:hash(browserDetailsBytes),reportSha256:hash(Buffer.concat([browserSpeedBytes,browserDetailsBytes]))}}));
  return {hostReceiptBase64:raw.toString('base64'),hostReceiptSha256:hash(raw),browserSpeedBytes,browserDetailsBytes};
}
async function seeded(pricingRuntimeSha) {
  const objects=new Map();let sequence=0;
  const storage={async assertPrivateBucket(){return {verified:true};},async read(name){return copy(objects.get(name)??empty());},
    async compareAndSwap(name,previous,value){const old=objects.get(name)??empty();assert.equal(old.etag,previous.etag);
      objects.set(name,{found:true,etag:'"fixture-'+ ++sequence +'"',sha256:digest(value),value:copy(value)});}};
  const state=createChinaState({storage,now:()=>firstAt}),nonce='a'.repeat(32),initial=reference(1,pricingRuntimeSha);
  const lease=await state.acquireLease({previous:empty(),owner:owner(1),nonce,expiresAt:'2026-12-09T13:00:00Z'});
  const reserved=await state.reserve({lease,previous:empty(),previousIntent:empty(),candidate:initial});
  const first=await state.commit({lease,...reserved,evidence:evidence(initial,nonce,firstAt)});
  await state.releaseLease({lease});return {storage,first};
}

for (const start of ['historical','reviewed']) test('real China state cycle preserves source/rollback evidence across '+start+' producer transition',async () => {
  active();const plan=managementPreparationPlan(historical.china,serving),next=reference(2,plan.runtimeSha);
  const {storage,first}=await seeded(start==='historical'?historical.china.runtimeSha:plan.runtimeSha);
  const previous=first.accepted.value.current,nonce='b'.repeat(32);let preparations=0,stages=0,network=0;
  const realFetch=globalThis.fetch;globalThis.fetch=async()=>{network++;throw Error('fixture_network_forbidden');};
  try {
    const result=await runChinaDailyCycle({runtimeRoot:'/unused',runnerTemp:'/unused',plan,
      invocation:{version:1,sourceSha:owner(2).revision},owner:owner(2),storage,nonce,now:()=>nextAt,scheduleHeartbeat:()=>()=>{},
      async prepare(args){preparations++;assert.deepEqual(args.sourceSelection.generation,previous);await args.assertAuthority();
        return {version:1,completed:true,published:false,liveCatalogWrites:0,encyclopediaWrites:0,calculatorFormulaChanges:0,deletions:0,
          runtime:{runtimeSha:plan.runtimeSha},sourceInput:{kind:'accepted-generation',...Object.fromEntries(['generationId','owner','receiptSha256',
            'sourceDescriptorSha256','runtimeSha','pricingRuntimeSha','sourceCursor','sourceObservedAt'].map(key=>[key,previous[key]]))},
          source:{sourceCursor:next.sourceCursor,sourceObservedAt:next.sourceObservedAt,sourceDescriptorSha256:next.sourceDescriptorSha256,supplierLatestVerified:true},
          pricing:{runtimeSha:plan.runtimeSha,generationId:next.generationId,generationManifestSha256:next.generationManifestSha256,sourceDescriptorSha256:next.sourceDescriptorSha256},
          privateGeneration:{owner:next.owner,generationId:next.generationId,receiptSha256:next.receiptSha256,
            generationManifestSha256:next.generationManifestSha256,sourceDescriptorSha256:next.sourceDescriptorSha256}};},
      async stageRelease(args){stages++;assert.deepEqual(args.candidate,next);assert.equal(chinaPreparationTransitionPassed(previous,next,plan),true);
        assert.equal((await storage.read('accepted')).value.pending,null);
        return {candidate:next,async activate({reservation,assertAuthority}){await assertAuthority();
          assert.equal((await storage.read('accepted')).etag,reservation.etag);return {kind:'accepted',evidence:evidence(next,nonce,nextAt)};},async close(){}};},
      async recoverRelease(){assert.fail('no pending operation');}});
    assert.equal(result.status,'accepted');assert.equal(preparations,1);assert.equal(stages,1);assert.equal(network,0);
    const accepted=await storage.read('accepted'),intent=await storage.read('intent');
    assert.equal(accepted.value.current.pricingRuntimeSha,plan.runtimeSha);
    assert.equal(accepted.value.current.imageId,previous.imageId);assert.equal(accepted.value.current.runtimeSha,previous.runtimeSha);
    assert.deepEqual(accepted.value.rollback,previous);assert.equal(inspectChinaPublicationState({accepted,intent}).status,'resolved');
    assert.equal((await storage.read('lease')).value.status,'released');
  } finally {globalThis.fetch=realFetch;}
});

test('China production entry verifies actual serving health before starting a new producer and passes separate historical and preparation plans',async t => {
  active();const root=await fs.mkdtemp(path.join(os.tmpdir(),'management-entry-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const plans=path.join(root,'.github/operations/catalog-next'),temporary=path.join(root,'runner');
  await fs.cp(new URL('../.github/operations/catalog-next',import.meta.url),plans,{recursive:true});
  await fs.writeFile(path.join(plans,'china-code-serving-plan.json'),JSON.stringify(serving));
  const preparationRoot=path.join(temporary,'china-runtime-'+proof.runtimeSha);
  const servingRoot=path.join(temporary,'china-serving-runtime-'+proof.runtimeSha);
  await fs.mkdir(preparationRoot,{recursive:true});await fs.mkdir(servingRoot,{recursive:true});
  const {storage}=await seeded(historical.china.runtimeSha);const calls=[];let healthy=false;
  const args={root,environment:{RUNNER_TEMP:temporary,JSON_STORAGE_DRIVER:'object',GITHUB_RUN_ID:'1002',GITHUB_RUN_ATTEMPT:'1'},
    capabilities:{verifyInvocation:async()=>({version:1,event:'schedule',sourceSha:owner(2).revision}),verifyBaselines:()=>{},
      createStorage:()=>storage,verifyServingHealth:async sha=>{calls.push('health');assert.equal(sha,proof.runtimeSha);
        if(!healthy)throw Error('china_daily_release_health_identity');},
      runtimeGit:directory=>args=>{assert.equal(directory,preparationRoot);
        return args[0]==='rev-parse'?(args[1]==='HEAD'?proof.runtimeSha:proof.runtimeTree)+'\n':'';},
      verifyCompatibility:async args=>{calls.push('compatibility');assert.equal(args.pricingPlan.runtimeSha,historical.china.runtimeSha);
        assert.equal(args.servingPlan.runtimeSha,proof.runtimeSha);},
      createRelease:args=>{calls.push('release');assert.equal(args.pricingPlan.runtimeSha,historical.china.runtimeSha);
        assert.equal(args.preparationPlan.runtimeSha,proof.runtimeSha);assert.equal(args.servingRoot,servingRoot);
        const forbidden=()=>assert.fail('not_due must not publish or retire');
        return {stageRelease:forbidden,recoverRelease:forbidden,retireHost:forbidden,retireTerminalAppImage:forbidden};},
      readDeadline:async()=>{throw Error('fixture_no_job_metadata');},
      runCycle:async args=>{calls.push('cycle');assert.equal(args.runtimeRoot,preparationRoot);assert.equal(args.plan.runtimeSha,proof.runtimeSha);
        return {version:1,kind:'china-daily-cycle-v1',market:'china',completed:true,published:false,status:'not_due'};}}};
  await assert.rejects(runChinaDailyEntry(args),/health_identity/);assert.deepEqual(calls,['health']);
  calls.length=0;healthy=true;assert.equal((await runChinaDailyEntry(args)).status,'not_due');
  assert.deepEqual(calls,['health','compatibility','release','cycle']);
});

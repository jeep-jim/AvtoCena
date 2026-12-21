import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readChinaDailyPlans,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readKoreaPlans} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans} from '../scripts/catalog-next/uae-prepare.mjs';
import {readEuropePlans} from '../scripts/catalog-next/europe-prepare.mjs';
import {japanNationalProtectedPathExceptions,requiresCollectionLinkReview} from '../scripts/catalog-next/build-release-image.mjs';
import {europeLocalPricingExceptions} from '../scripts/catalog-next/europe-code-family.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const previous='9c045ef7a64c26c87da07f2534c66087c259b57d';
const accepted='6721b3804bb3d0d5d5668678f90fc0f8b518bab3';
const candidate='f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296';
const readers={georgia:readGeorgiaCyclePlans,green:readGreenCyclePlans,korea:readKoreaPlans,
 uae:readUaePlans,europe:readEuropePlans};

for(const [market,read] of Object.entries(readers)){
 test(market+' independent data plan accepts the reviewed 9c045ef7 to 6721b380 to f6bfb1bf transition',async()=>{
  const {servingRuntimeShas:history}=await read(root);
  const at=history.indexOf(previous);
  assert.ok(at>=0);
  assert.equal(history[at+1],accepted);
  assert.equal(history[at+2],candidate);
  assert.equal(new Set(history).size,history.length);
 });
}
test('China daily selection retains the live pricing binding across the catalog release and rollback',async()=>{
 const plans=await readChinaDailyPlans(root);
 const old=selectChinaDailyServingPlan(plans,previous);
 const live=selectChinaDailyServingPlan(plans,accepted);
 const next=selectChinaDailyServingPlan(plans,candidate);
 assert.equal(live.retainedRuntime,old.runtimeSha);
 assert.equal(next.retainedRuntime,live.runtimeSha);
 for(const field of ['pricingRuntimeSha','pricingRuntimeTree','source','encyclopedia']){
  assert.ok(Object.hasOwn(old,field));
  assert.deepEqual(live[field],old[field]);
  assert.deepEqual(next[field],old[field]);
 }
 assert.throws(()=>selectChinaDailyServingPlan(plans,'0'.repeat(40)),/accepted_runtime/);
 assert.deepEqual(selectChinaDailyServingPlan(plans,previous),old);
});

test('only the verified interface and source-evidence tree is eligible with its complete AJ witness',async()=>{
 const scope=await import('../scripts/catalog-next/catalog-recovery-scope.mjs');
 const plan=selectChinaDailyServingPlan(await readChinaDailyPlans(root),candidate);
 const witness=scope.JAPAN_NATIONAL_KNOWLEDGE_WITNESS;
 assert.equal(scope.japanNationalReleaseBindingReady(),true);
 assert.equal(scope.japanNationalKnowledgeWitnessPassed(witness,plan),true);
 assert.equal(plan.runtimeTree,'95a2c454a1f502fb2257e433a6efc13f0f7772e9');
 assert.equal(plan.runtimeDiffSha256,'342e37c00ef7c8125643c7659b1c66eeb9ec6a8cbb37b69d1760e22a2b58eb4d');
 assert.equal(plan.pricingToServingDiffSha256,'d6eb0c5cb9429b23a51dfd841f8a4685a7798e75d91eeb158b81f13ebf44e0d2');
 assert.deepEqual(plan.runtimeFiles,[
  'apps/web/app/(public)/cars/page.tsx',
  'apps/web/components/catalog/JapanCatalogLoading.tsx',
  'tests/japan-catalog-streaming-shell.test.ts']);
 assert.equal(requiresCollectionLinkReview(plan),false);
 for (const runtimeSha of [previous,'0'.repeat(40)])
  assert.equal(requiresCollectionLinkReview({...plan,runtimeSha}),false);
 assert.deepEqual(plan.runtimeFiles.filter(p=>p.startsWith('apps/web/lib/encyclopedia/')),[]);
 assert.equal(witness.cases,403);
 assert.deepEqual(japanNationalProtectedPathExceptions(plan,{lifecycleReview:true,
   reviewedPanel:['apps/web/components/site/CollectionControls.tsx']}),[
   'apps/web/components/site/CollectionControls.tsx']);
 assert.deepEqual(europeLocalPricingExceptions(plan),[]);
 for(const patch of [{cases:402},{cases:401},{runtimeSha:accepted},{runtimeTree:'84ae2b923effd73913d008d62e012a4fb3061661'}])
  assert.equal(scope.japanNationalKnowledgeWitnessPassed({...witness,...patch},plan),false);
 for(const patch of [{runtimeTree:'84ae2b923effd73913d008d62e012a4fb3061661'},
   {runtimeFiles:[...plan.runtimeFiles,'apps/web/lib/encyclopedia/calculation-index.ts']},
   ...['apps/web/app/(public)/cars/page.tsx','apps/web/components/catalog/JapanCatalogLoading.tsx',
    'tests/japan-catalog-streaming-shell.test.ts']
    .map(file=>({runtimeFiles:plan.runtimeFiles.filter(path=>path!==file)})),
   {retainedRuntime:candidate},{runtimeSha:previous}]){
  assert.equal(scope.isJapanNationalProfile({...plan,...patch}),false);
 }

 const acceptedScope=await import('../scripts/catalog-next/catalog-budget-recovery-accepted-scope.mjs');
 const acceptedPlan=selectChinaDailyServingPlan(await readChinaDailyPlans(root),accepted);
 const acceptedWitness=acceptedScope.JAPAN_NATIONAL_KNOWLEDGE_WITNESS;
 assert.equal(acceptedScope.japanNationalKnowledgeWitnessPassed(acceptedWitness,acceptedPlan),true);
 assert.equal(acceptedPlan.runtimeTree,'24b3d471dcc0119df1150dc9a52d028f0e8d931d');
 assert.equal(acceptedPlan.runtimeDiffSha256,'19cb0bd185dd71d7c78c5dbab918d37f9c7454569166f03ca7b4d61a53e18df4');
 assert.equal(acceptedPlan.runtimeFiles.length,90);
 assert.equal(acceptedWitness.cases,402);
 assert.equal(requiresCollectionLinkReview(acceptedPlan),true);
 assert.deepEqual(japanNationalProtectedPathExceptions(acceptedPlan,{lifecycleReview:true,
   reviewedPanel:['apps/web/components/site/CollectionControls.tsx']}),[
   'apps/web/lib/encyclopedia/calculation-evidence.ts',
   'apps/web/lib/encyclopedia/calculation-index.ts',
   'apps/web/components/site/CollectionControls.tsx']);
 assert.deepEqual(europeLocalPricingExceptions(acceptedPlan),[
   'apps/web/lib/encyclopedia/calculation-evidence.ts',
   'apps/web/lib/encyclopedia/calculation-index.ts']);
});

test('All detached market hosts and runtime guards use the current reviewed catalog revision',async()=>{
 const {readFile}=await import('node:fs/promises');
 for(const [file,count] of [["scripts/catalog-next/catalog-brand-model-code-scope.mjs",3],["scripts/catalog-next/check-photo-runtime-tests.mjs",1],["scripts/catalog-next/europe-data-host.py",1],["scripts/catalog-next/parser-market-data-host.py",1],["scripts/catalog-next/runtime-checkout-fetch.mjs",2],["scripts/catalog-next/uae-data-host.py",1]]){
  const source=await readFile(new URL('../'+file,import.meta.url),'utf8');
  assert.equal(source.split("'"+candidate+"'").length-1,count,file);
 }
});

test('release host binds the Japan streaming successor to the exact accepted parent without pricing or panel changes',()=>{
 const script=String.raw`
import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1])
host=importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)
plan={**host.JAPAN_RECOVERY_EXACT_SOURCE_PROOF,
 'runtimeFiles':host.JAPAN_RECOVERY_ALLOWED_PATHS,
 'codeScope':host.JAPAN_STABILITY_CODE_SCOPE,
 'acceptancePolicy':host.JAPAN_OBSERVED_TIMING_POLICY}
print(json.dumps({
 'runtime':host.JAPAN_RECOVERY_RUNTIME,
 'parent':host.JAPAN_RECOVERY_RETAINED_RUNTIME,
 'binding':host.japan_recovery_binding_ready(),
 'knowledge':host.japan_recovery_knowledge_witness_passed(host.JAPAN_RECOVERY_KNOWLEDGE_WITNESS,plan),
 'release':host.japan_recovery_release_binding_ready(),
 'panel':host.japan_combined_panel_paths(plan),
 'pricingProjection':host.JAPAN_RECOVERY_PROJECTED_PRICING_PATHS,
}))`;
 const result=spawnSync('python3',['-I','-B','-c',script,
  fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
  {encoding:'utf8',timeout:20000});
 assert.equal(result.status,0,result.stderr);
 assert.deepEqual(JSON.parse(result.stdout),{
  runtime:candidate,parent:accepted,binding:true,knowledge:true,release:true,
  panel:[],pricingProjection:[],
 });
});

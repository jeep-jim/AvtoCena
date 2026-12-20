import {test} from 'node:test';
import assert from 'node:assert/strict';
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
const candidate='6721b3804bb3d0d5d5668678f90fc0f8b518bab3';
const readers={georgia:readGeorgiaCyclePlans,green:readGreenCyclePlans,korea:readKoreaPlans,
 uae:readUaePlans,europe:readEuropePlans};

for(const [market,read] of Object.entries(readers)){
 test(market+' independent data plan accepts the reviewed 9c045ef7 to 6721b380 transition',async()=>{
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

test('only the verified interface and source-evidence tree is eligible with its complete AJ witness',async()=>{
 const scope=await import('../scripts/catalog-next/catalog-recovery-scope.mjs');
 const plan=selectChinaDailyServingPlan(await readChinaDailyPlans(root),candidate);
 const witness=scope.JAPAN_NATIONAL_KNOWLEDGE_WITNESS;
 assert.equal(scope.japanNationalReleaseBindingReady(),true);
 assert.equal(scope.japanNationalKnowledgeWitnessPassed(witness,plan),true);
 assert.equal(plan.runtimeTree,'24b3d471dcc0119df1150dc9a52d028f0e8d931d');
 assert.equal(plan.runtimeDiffSha256,'19cb0bd185dd71d7c78c5dbab918d37f9c7454569166f03ca7b4d61a53e18df4');
 assert.equal(plan.pricingToServingDiffSha256,'082bb82adae52a051913f8c69f59ff4283c5e65ac7ff225bf28d209a21ab97ec');
 assert.equal(plan.runtimeFiles.length,90);
 assert.ok(plan.runtimeFiles.includes('apps/web/components/site/CollectionControls.tsx'));
 assert.equal(requiresCollectionLinkReview(plan),true);
 for (const runtimeSha of [previous,'0'.repeat(40)])
  assert.equal(requiresCollectionLinkReview({...plan,runtimeSha}),false);
 for(const path of ['apps/web/components/catalog/PriceTrend.tsx','tests/georgia-price-trend-render.test.ts'])
  assert.ok(plan.runtimeFiles.includes(path));
 assert.deepEqual(plan.runtimeFiles.filter(p=>p.startsWith('apps/web/lib/encyclopedia/')),
  ['apps/web/lib/encyclopedia/calculation-evidence.ts','apps/web/lib/encyclopedia/calculation-index.ts']);
 assert.ok(plan.runtimeFiles.includes('tests/encyclopedia-power-volume-consistency.test.ts'));
 assert.equal(witness.cases,402);
 assert.deepEqual(japanNationalProtectedPathExceptions(plan,{lifecycleReview:true,
   reviewedPanel:['apps/web/components/site/CollectionControls.tsx']}),[
   'apps/web/lib/encyclopedia/calculation-evidence.ts',
   'apps/web/lib/encyclopedia/calculation-index.ts',
   'apps/web/components/site/CollectionControls.tsx']);
 assert.deepEqual(europeLocalPricingExceptions(plan),[
   'apps/web/lib/encyclopedia/calculation-evidence.ts',
   'apps/web/lib/encyclopedia/calculation-index.ts']);
 for(const patch of [{cases:401},{cases:400},{runtimeSha:previous},{runtimeTree:'84ae2b923effd73913d008d62e012a4fb3061661'}])
  assert.equal(scope.japanNationalKnowledgeWitnessPassed({...witness,...patch},plan),false);
 for(const patch of [{runtimeTree:'84ae2b923effd73913d008d62e012a4fb3061661'},
   {runtimeFiles:[...plan.runtimeFiles,'apps/web/lib/encyclopedia/calculation-index.ts']},
   {runtimeFiles:plan.runtimeFiles.filter(p=>p!=='apps/web/lib/catalog/japan-projection-ready.ts')},
   ...['apps/web/lib/catalog/mercedes-g-discovery.ts','apps/web/lib/catalog/japan-awd-summary.ts',
    'tests/japan-filtered-observation-publication.test.ts','tests/mercedes-g-discovery.test.ts']
    .map(file=>({runtimeFiles:plan.runtimeFiles.filter(path=>path!==file)})),
   {retainedRuntime:candidate},{runtimeSha:previous}]){
  assert.equal(scope.isJapanNationalProfile({...plan,...patch}),false);
 }
});

test('All detached market hosts and runtime guards use the current reviewed catalog revision',async()=>{
 const {readFile}=await import('node:fs/promises');
 for(const [file,count] of [["scripts/catalog-next/catalog-brand-model-code-scope.mjs",3],["scripts/catalog-next/check-photo-runtime-tests.mjs",1],["scripts/catalog-next/europe-data-host.py",1],["scripts/catalog-next/parser-market-data-host.py",1],["scripts/catalog-next/runtime-checkout-fetch.mjs",2],["scripts/catalog-next/uae-data-host.py",1]]){
  const source=await readFile(new URL('../'+file,import.meta.url),'utf8');
  assert.equal(source.split("'"+candidate+"'").length-1,count,file);
 }
});

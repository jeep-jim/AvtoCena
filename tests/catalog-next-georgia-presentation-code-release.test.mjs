import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF as exact,GEORGIA_PRESENTATION_RETAINED_IMAGE as image,
 GEORGIA_PRESENTATION_RETAINED_SERVING_PLAN as retained,GEORGIA_PRESENTATION_PRICING_ORIGINALS,
 georgiaPresentationBindingReady,isGeorgiaPresentationProfile} from '../scripts/catalog-next/georgia-presentation-code-scope.mjs';
import {isGeorgiaLocalProfile,georgiaLocalSourceProofPassed,georgiaLocalPricingProofPassed,georgiaLocalReceipt,
 GEORGIA_LOCAL_EXACT_SOURCE_PROOF,GEORGIA_LOCAL_RETAINED_IMAGE,georgiaLocalProtectedExceptions} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {checkedCatalogCodeScope} from '../scripts/catalog-next/photo-code-scope.mjs';
import {georgiaLocalFixtureProofPassed,GEORGIA_FIXTURE_SCREENSHOTS} from '../scripts/catalog-next/georgia-local-code-browser.mjs';
import {readChinaDailyPlans,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
// The C5 contract remains frozen when the active plan advances to C6.
import {GEORGIA_UI_RETAINED_SERVING_PLAN as frozenC5} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
const plan=structuredClone(frozenC5);

test('presentation successor binds three exact display files and preserves the independently valid C4 predecessor',()=>{
 assert.equal(georgiaPresentationBindingReady(),true);assert.equal(isGeorgiaPresentationProfile(plan),true);
 assert.equal(isGeorgiaLocalProfile(plan),true);assert.equal(isGeorgiaLocalProfile(retained),true);
 assert.equal(checkedCatalogCodeScope(plan),'catalog-georgia-local-v1');
 assert.equal(plan.retainedRuntime,retained.runtimeSha);assert.deepEqual(georgiaLocalProtectedExceptions(plan),[]);
 assert.equal(georgiaLocalSourceProofPassed(exact,plan),true);
 assert.equal(georgiaLocalSourceProofPassed(GEORGIA_LOCAL_EXACT_SOURCE_PROOF,retained),true);
 assert.equal(georgiaLocalSourceProofPassed(exact,retained),false);
 assert.equal(georgiaLocalSourceProofPassed(GEORGIA_LOCAL_EXACT_SOURCE_PROOF,plan),false);
 for(const change of [{runtimeSha:'f'.repeat(40)},{runtimeTree:'e'.repeat(40)},{retainedRuntime:retained.retainedRuntime},
  {runtimeDiffSha256:'d'.repeat(64)},{runtimeFiles:retained.runtimeFiles},{runtimeFiles:[]},
  {runtimeFiles:[...plan.runtimeFiles,'apps/web/lib/data.ts']},{acceptancePolicy:'unbound'},{countAcceptance:'unbound'}]){
  assert.equal(isGeorgiaLocalProfile({...plan,...change}),false);assert.throws(()=>checkedCatalogCodeScope({...plan,...change}));
 }
});

test('daily selection keeps accepted C4 and every existing predecessor before candidate acceptance',async()=>{
 const plans=await readChinaDailyPlans(new URL('..',import.meta.url).pathname);
 for(const runtime of [plan.runtimeSha,retained.runtimeSha,retained.retainedRuntime])
  assert.equal(selectChinaDailyServingPlan(plans,runtime).runtimeSha,runtime);
 assert.equal(new Set(plans.servingPlans.map(p=>p.runtimeSha)).size,plans.servingPlans.length);
});

test('new image fixtures cannot borrow old C4 evidence, changed screenshots or wrong reviewed source',()=>{
 const fixture={version:1,kind:'georgia-local-fixtures-v1',mode:'controlled-runtime-fixture',
  runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,reviewedManifestSha256:exact.manifestSha256,
  passed:true,reportSha256:'a'.repeat(64),cases:6,screenshots:GEORGIA_FIXTURE_SCREENSHOTS.map(name=>({name,sha256:'b'.repeat(64),bytes:100}))};
 assert.equal(georgiaLocalFixtureProofPassed(fixture,plan),true);
 for(const change of [{runtimeSha:retained.runtimeSha},{reviewedManifestSha256:GEORGIA_LOCAL_EXACT_SOURCE_PROOF.manifestSha256},
  {cases:5},{passed:false},{screenshots:fixture.screenshots.slice(1)}])assert.equal(georgiaLocalFixtureProofPassed({...fixture,...change},plan),false);
});

test('saved pricing proof requires unchanged accepted pricing bytes and the original pricing ancestry',()=>{
 const projection={version:1,kind:'georgia-presentation-pricing-projection-v1',retainedRuntime:retained.runtimeSha,runtimeSha:plan.runtimeSha,
  reviewedManifestSha256:exact.manifestSha256,originalPricingFiles:GEORGIA_PRESENTATION_PRICING_ORIGINALS,
  ...Object.fromEntries(['acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
   'uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved'].map(k=>[k,true]))};
 const proof={runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,pricingRuntimeSha:retained.pricingRuntimeSha,
  pricingRuntimeTree:retained.pricingRuntimeTree,protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,
  retainedPricingToServingDiffSha256:retained.pricingToServingDiffSha256,georgiaLocalPricingProjection:projection};
 assert.equal(georgiaLocalPricingProofPassed(proof,plan),true);
 for(const change of [{pricingRuntimeSha:plan.runtimeSha},{protectedPricingPathsUnchanged:true},{otherProtectedPricingPathsUnchanged:false},
  {retainedPricingToServingDiffSha256:'e'.repeat(64)}])assert.equal(georgiaLocalPricingProofPassed({...proof,...change},plan),false);
 for(const change of [{acceptedPricingPathsUnchanged:false},{encyclopediaBytesPreserved:false},{originalPricingFiles:{}},
  {retainedRuntime:retained.retainedRuntime},{kind:'georgia-local-pricing-projection-v1'}])
  assert.equal(georgiaLocalPricingProofPassed({...proof,georgiaLocalPricingProjection:{...projection,...change}},plan),false);
});

test('C5 acceptance requires actual C4 retained image while historical C4 still requires B5',()=>{
 const common={transition:'code-update',codeScope:'catalog-georgia-local-v1',acceptancePolicy:'georgia-functional-observed-timing-v1'};
 const current={...common,release:plan.runtimeSha,retainedRuntimeSha:retained.runtimeSha,retainedImageId:image};
 const old={...common,release:retained.runtimeSha,retainedRuntimeSha:retained.retainedRuntime,retainedImageId:GEORGIA_LOCAL_RETAINED_IMAGE};
 assert.equal(georgiaLocalReceipt(current),true);assert.equal(georgiaLocalReceipt(old),true);
 for(const bad of [{...current,retainedImageId:old.retainedImageId},{...old,retainedImageId:image},
  {...current,retainedRuntimeSha:old.retainedRuntimeSha},{...current,release:'f'.repeat(40)}])assert.equal(georgiaLocalReceipt(bad),false);
});

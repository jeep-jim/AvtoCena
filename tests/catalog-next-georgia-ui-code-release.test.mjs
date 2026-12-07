import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {GEORGIA_UI_EXACT_SOURCE_PROOF as exact,GEORGIA_UI_REVIEWED_FILES as files,
 GEORGIA_UI_RETAINED_IMAGE as image,GEORGIA_UI_RETAINED_SERVING_PLAN as retained,
 GEORGIA_UI_PRICING_ORIGINALS,GEORGIA_UI_FIXTURE_FLAGS,georgiaUiBindingReady,isGeorgiaUiProfile} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import {GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF as c5,GEORGIA_PRESENTATION_RETAINED_IMAGE as c4Image,
 isGeorgiaPresentationProfile} from '../scripts/catalog-next/georgia-presentation-code-scope.mjs';
import {GEORGIA_FILTER_RETAINED_SERVING_PLAN as frozenC6} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {isGeorgiaLocalProfile,georgiaLocalSourceProofPassed,georgiaLocalPricingProofPassed,
 georgiaLocalReceipt,georgiaLocalProtectedExceptions,georgiaLocalRetainedServingPlan,
 georgiaLocalExactSourceProof,georgiaLocalCodePaths} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {georgiaLocalFixtureProofPassed,GEORGIA_FIXTURE_SCREENSHOTS} from '../scripts/catalog-next/georgia-local-code-browser.mjs';
import {checkedCatalogCodeScope} from '../scripts/catalog-next/photo-code-scope.mjs';
import {readChinaDailyPlans,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));
// C6 remains independently verifiable after the active serving plan advances.
const plan=structuredClone(frozenC6);
const preserved=['acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
 'uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved'];
function pricing(){return {runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
 pricingRuntimeSha:retained.pricingRuntimeSha,pricingRuntimeTree:retained.pricingRuntimeTree,
 protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,
 retainedPricingToServingDiffSha256:retained.pricingToServingDiffSha256,
 georgiaLocalPricingProjection:{version:1,kind:'georgia-ui-pricing-projection-v1',retainedRuntime:retained.runtimeSha,
  runtimeSha:plan.runtimeSha,reviewedManifestSha256:exact.manifestSha256,originalPricingFiles:GEORGIA_UI_PRICING_ORIGINALS,
  ...Object.fromEntries(preserved.map(key=>[key,true]))}};}

test('C6 UI profile binds only its exact reviewed files and the independently valid accepted C5 predecessor',()=>{
 assert.equal(georgiaUiBindingReady(),true);assert.equal(isGeorgiaUiProfile(plan),true);
 assert.equal(isGeorgiaPresentationProfile(retained),true);assert.equal(isGeorgiaLocalProfile(plan),true);
 assert.equal(checkedCatalogCodeScope(plan),'catalog-georgia-local-v1');
 assert.equal(plan.retainedRuntime,retained.runtimeSha);assert.deepEqual(georgiaLocalProtectedExceptions(plan),[]);
 assert.deepEqual(georgiaLocalRetainedServingPlan(plan),retained);assert.deepEqual(georgiaLocalExactSourceProof(plan),exact);
 assert.deepEqual(georgiaLocalCodePaths(plan),files.map(row=>row.path));
 assert.equal(georgiaLocalSourceProofPassed(exact,plan),true);assert.equal(georgiaLocalSourceProofPassed(c5,retained),true);
 assert.equal(georgiaLocalSourceProofPassed(c5,plan),false);assert.equal(georgiaLocalSourceProofPassed(exact,retained),false);
 for(const change of [{runtimeSha:'f'.repeat(40)},{runtimeTree:'e'.repeat(40)},{retainedRuntime:retained.retainedRuntime},
  {runtimeDiffSha256:'d'.repeat(64)},{runtimeFiles:retained.runtimeFiles},{runtimeFiles:[]},
  {runtimeFiles:[...plan.runtimeFiles,plan.runtimeFiles[0]]},{runtimeFiles:[...plan.runtimeFiles,'apps/web/lib/data.ts']},
  {acceptancePolicy:'unbound'},{countAcceptance:'unbound'}]){
  assert.equal(isGeorgiaLocalProfile({...plan,...change}),false);assert.throws(()=>checkedCatalogCodeScope({...plan,...change}));
 }
});

test('C6 daily selection retains C5, C4, Green and every original closed predecessor without a data reprepare',async()=>{
 const plans=await readChinaDailyPlans(root);
 for(const runtime of [plan.runtimeSha,retained.runtimeSha,retained.retainedRuntime])
  assert.equal(selectChinaDailyServingPlan(plans,runtime).runtimeSha,runtime);
 assert.equal(new Set(plans.servingPlans.map(p=>p.runtimeSha)).size,plans.servingPlans.length);
 assert.deepEqual(plan.source,retained.source);assert.deepEqual(plan.encyclopedia,retained.encyclopedia);
 assert.equal(plan.pricingRuntimeSha,retained.pricingRuntimeSha);assert.equal(plan.pricingRuntimeTree,retained.pricingRuntimeTree);
 assert.throws(()=>selectChinaDailyServingPlan(plans,'f'.repeat(40)));
});

test('C6 pricing proof preserves accepted formulas and original pricing ancestry without borrowing C5 evidence',()=>{
 const proof=pricing();assert.equal(georgiaLocalPricingProofPassed(proof,plan),true);
 for(const change of [{pricingRuntimeSha:plan.runtimeSha},{protectedPricingPathsUnchanged:true},{otherProtectedPricingPathsUnchanged:false},
  {retainedPricingToServingDiffSha256:'e'.repeat(64)}])assert.equal(georgiaLocalPricingProofPassed({...proof,...change},plan),false);
 for(const change of [{...Object.fromEntries(preserved.map(key=>[key,false]))},{originalPricingFiles:{}},
  {retainedRuntime:retained.retainedRuntime},{kind:'georgia-presentation-pricing-projection-v1'},
  {reviewedManifestSha256:c5.manifestSha256}])
  assert.equal(georgiaLocalPricingProofPassed({...proof,georgiaLocalPricingProjection:{...proof.georgiaLocalPricingProjection,...change}},plan),false);
});

test('C6 acceptance requires actual C5 image while historical C5 still requires its C4 image',()=>{
 const common={transition:'code-update',codeScope:'catalog-georgia-local-v1',acceptancePolicy:'georgia-functional-observed-timing-v1'};
 const current={...common,release:plan.runtimeSha,retainedRuntimeSha:retained.runtimeSha,retainedImageId:image};
 const old={...common,release:retained.runtimeSha,retainedRuntimeSha:retained.retainedRuntime,retainedImageId:c4Image};
 assert.equal(georgiaLocalReceipt(current),true);assert.equal(georgiaLocalReceipt(old),true);
 for(const bad of [{...current,retainedImageId:c4Image},{...old,retainedImageId:image},
  {...current,retainedRuntimeSha:old.retainedRuntimeSha},{...current,release:'f'.repeat(40)}])assert.equal(georgiaLocalReceipt(bad),false);
});

test('Python host uses the same exact C6 source, pricing, receipt and image identities',()=>{
 const script=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
v=json.load(sys.stdin);p=v['plan'];old=v['retained']
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=forbidden
assert m.GEORGIA_UI_EXACT_SOURCE_PROOF==v['exact'] and m.GEORGIA_UI_REVIEWED_FILES==v['files']
assert m.GEORGIA_UI_PRICING_ORIGINALS==v['originals'] and m.GEORGIA_UI_RETAINED_IMAGE==v['image']
assert m.georgia_ui_plan(p) and m.georgia_local_plan(p) and m.georgia_presentation_plan(old)
assert m.georgia_local_source_passed(v['exact'],p) and not m.georgia_local_source_passed(m.GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF,p)
assert m.georgia_local_pricing_passed(v['pricing'],p)
for key,value in [('runtimeSha','f'*40),('runtimeTree','e'*40),('retainedRuntime',old['retainedRuntime']),('runtimeFiles',[]),('countAcceptance','unbound')]:
 assert not m.georgia_local_plan(dict(p,**{key:value})),key
common=dict(transition='code-update',codeScope=m.GEORGIA_LOCAL_CODE_SCOPE,acceptancePolicy=m.GEORGIA_LOCAL_TIMING_POLICY)
receipt=dict(common,release=p['runtimeSha'],retainedRuntimeSha=old['runtimeSha'],retainedImageId=v['image'])
assert m.georgia_receipt_identity(receipt)
assert not m.georgia_receipt_identity(dict(receipt,retainedImageId=m.GEORGIA_PRESENTATION_RETAINED_IMAGE))
assert m.georgia_profile_retained_image(p)==v['image']
print(json.dumps(dict(passed=True,hostRequests=0,writes=0)))`;
 const result=spawnSync('python3',['-I','-B','-c',script,root+'/scripts/catalog-next/release-host.py'],{encoding:'utf8',timeout:20000,
  input:JSON.stringify({plan,retained,exact,files,image,originals:GEORGIA_UI_PRICING_ORIGINALS,pricing:pricing()})});
 assert.equal(result.status,0,result.stderr||result.stdout);assert.deepEqual(JSON.parse(result.stdout),{passed:true,hostRequests:0,writes:0});
});

test('C6 requires every actual UI proof and cannot borrow six-case C5 fixture acceptance',()=>{
 const fixture={version:1,kind:'georgia-local-fixtures-v1',mode:'controlled-runtime-fixture',
  runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,reviewedManifestSha256:exact.manifestSha256,
  passed:true,reportSha256:'a'.repeat(64),cases:6,screenshots:GEORGIA_FIXTURE_SCREENSHOTS.map(name=>({name,sha256:'b'.repeat(64),bytes:100})),
  ...Object.fromEntries(GEORGIA_UI_FIXTURE_FLAGS.map(key=>[key,true]))};
 assert.equal(georgiaLocalFixtureProofPassed(fixture,plan),true);
 for(const key of GEORGIA_UI_FIXTURE_FLAGS){
  const missing={...fixture};delete missing[key];assert.equal(georgiaLocalFixtureProofPassed(missing,plan),false);
  assert.equal(georgiaLocalFixtureProofPassed({...fixture,[key]:false},plan),false);
 }
 for(const change of [{runtimeSha:retained.runtimeSha},{reviewedManifestSha256:c5.manifestSha256},{cases:5},
  {screenshots:fixture.screenshots.slice(1)}])assert.equal(georgiaLocalFixtureProofPassed({...fixture,...change},plan),false);
});

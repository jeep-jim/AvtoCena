import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import * as search from '../scripts/catalog-next/europe-model-search-code-scope.mjs';
import * as family from '../scripts/catalog-next/europe-code-family.mjs';
import * as historical from '../scripts/catalog-next/europe-local-code-scope.mjs';
import * as future from '../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
import {plan,pricingProof} from './helpers/europe-model-search-fixture.mjs';
import {plan as futurePlan} from './helpers/japan-drive-page-fill-europe-fixture.mjs';
import {checkedCatalogCodeScope} from '../scripts/catalog-next/photo-code-scope.mjs';
import {servingPricingCompatibilityPassed} from '../scripts/catalog-next/serving-compatibility.mjs';
import {runChinaCodeCycle} from '../scripts/catalog-next/code-controller.mjs';
import {EUROPE_MODEL_SEARCH_RUNTIME_TEST_FILES} from '../scripts/catalog-next/check-photo-runtime-tests.mjs';
import {projectEuropeModelSearchDailyRelease,EUROPE_MODEL_SEARCH_DAILY_RETAINED_SHA256}
  from './helpers/europe-daily-release-projection.mjs';
const ROOT=fileURLToPath(new URL('../',import.meta.url));
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const exact=search.EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF,retained=search.EUROPE_MODEL_SEARCH_RETAINED_SERVING_PLAN;

test('every reviewed model search, saved-edit and recommendation unit file remains mandatory in the native gate',()=>{
  assert.deepEqual(EUROPE_MODEL_SEARCH_RUNTIME_TEST_FILES,
    search.EUROPE_MODEL_SEARCH_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(name)));
  assert.equal(EUROPE_MODEL_SEARCH_RUNTIME_TEST_FILES.length,22);
});

test('new installer dispatch preserves every retained byte outside its three exact family hunks',()=>{
  const source=fs.readFileSync(new URL('../scripts/catalog-next/daily-release.mjs',import.meta.url),'utf8');
  assert.equal(hash(projectEuropeModelSearchDailyRelease(source)),EUROPE_MODEL_SEARCH_DAILY_RETAINED_SHA256);
  assert.throws(()=>projectEuropeModelSearchDailyRelease(source.replace(
    'if(codeUpdate&&isEuropeModelSearchProfile(servingPlan))checkedEuropeModelSearchAcceptedPredecessor(prior.current);',
    'if(false)checkedEuropeModelSearchAcceptedPredecessor(prior.current);')),/model-search installer delta must match/);
});

test('new search authority is separate from accepted d507 and the reviewed Japan 575 profile',()=>{
  assert.equal(historical.isEuropeLocalProfile(search.EUROPE_MODEL_SEARCH_EUROPE_SERVING_PLAN),true);
  assert.equal(future.isJapanDrivePageFillEuropeProfile(retained),true);
  assert.equal(family.isEuropeLocalProfile(retained),true);assert.equal(family.isEuropeLocalProfile(futurePlan),true);
  assert.deepEqual(future.JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN,search.EUROPE_MODEL_SEARCH_EUROPE_SERVING_PLAN);
  assert.equal(future.JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_IMAGE,'sha256:0411b94124e3a2dc9eb6235d8670b96e56246c14e0359d92a83228fbb9657d46');
  assert.equal(historical.isEuropeLocalProfile(plan),false);assert.equal(future.isJapanDrivePageFillEuropeProfile(plan),false);
  const ready=search.europeModelSearchBindingReady();
  assert.equal(search.isEuropeModelSearchProfile(plan),ready);assert.equal(family.isEuropeLocalProfile(plan),ready);
  assert.equal(search.europeModelSearchSourceProofPassed(exact,plan),ready);
  assert.equal(servingPricingCompatibilityPassed(pricingProof(),plan),ready);
  if(!ready){assert.equal(exact.runtimeSha,'0'.repeat(40));assert.equal(exact.files,0);return;}
  assert.equal(hash(JSON.stringify(search.EUROPE_MODEL_SEARCH_REVIEWED_FILES)),exact.manifestSha256);
  assert.equal(checkedCatalogCodeScope(plan),historical.EUROPE_LOCAL_CODE_SCOPE);
  assert.deepEqual(family.europeLocalCodePaths(plan),plan.runtimeFiles);
  assert.deepEqual(family.europeLocalExactSourceProof(plan),exact);
  assert.deepEqual(family.europeLocalServingHistory(plan),[search.EUROPE_MODEL_SEARCH_EUROPE_SERVING_PLAN,retained,plan]);
  assert.deepEqual(family.europeLocalPricingExceptions(plan),search.EUROPE_MODEL_SEARCH_PROJECTED_PRICING_PATHS);
  assert.equal(family.europeLocalRetainedImage(plan),search.EUROPE_MODEL_SEARCH_RETAINED_IMAGE);
});

test('candidate source, protected projection and exact parent reject foreign or partial evidence',()=>{
  const invalid=[{runtimeSha:futurePlan.runtimeSha},{runtimeTree:'1'.repeat(40)},{runtimeDiffSha256:'0'.repeat(64)},
    {retainedRuntime:retained.retainedRuntime},{runtimeFiles:[]},{runtimeFiles:[...plan.runtimeFiles,...plan.runtimeFiles]},
    {countAcceptance:'lower-bound'},{acceptancePolicy:'japan-functional-observed-timing-v1'}];
  for(const delta of invalid)assert.equal(search.isEuropeModelSearchProfile({...plan,...delta}),false);
  assert.equal(search.europeModelSearchSourceProofPassed({...exact,foreign:true},plan),false);
  assert.equal(search.europeModelSearchSourceProofPassed(historical.EUROPE_LOCAL_EXACT_SOURCE_PROOF,plan),false);
  for(const field of ['acceptedPricingProjectionPreserved','formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
    'uaePricingUnchanged','greenPricingUnchanged','georgiaPricingUnchanged','encyclopediaBytesPreserved','europePricingUnchanged']){
    const value=pricingProof();value.europeLocalPricingProjection[field]=false;
    assert.equal(search.europeModelSearchPricingProofPassed(value,plan),false,field);
  }
  for(const mutate of [v=>v.europeLocalPricingProjection.projectedPricingFiles.pop(),
    v=>v.europeLocalPricingProjection.projectedPricingFiles[0].projectionSha256='0'.repeat(64),
    v=>v.europeLocalPricingProjection.projectedPricingFiles=v.europeLocalPricingProjection.projectedPricingFiles.filter(row=>row.path!=='apps/web/lib/catalog/editorial.ts'),
    v=>v.europeLocalPricingProjection.projectedPricingFiles.find(row=>row.path==='apps/web/lib/catalog/editorial.ts').beforeSha256='0'.repeat(64),
    v=>v.europeLocalPricingProjection.acceptedPricingPathsUnchanged=true,v=>v.pricingToServingFiles.pop(),
    v=>v.retainedPricingToServingDiffSha256='0'.repeat(64),v=>v.europeLocalPricingProjection.retainedPricingProjection.runtimeSha=retained.retainedRuntime]){
    const value=pricingProof();mutate(value);assert.equal(search.europeModelSearchPricingProofPassed(value,plan),false);
  }
  const current={runtimeSha:retained.runtimeSha,imageId:search.EUROPE_MODEL_SEARCH_RETAINED_IMAGE,
    pricingRuntimeSha:retained.pricingRuntimeSha,proof:{kind:'china-accepted-proof-v1'}};
  if(search.europeModelSearchReleaseBindingReady())assert.equal(search.checkedEuropeModelSearchAcceptedPredecessor(current),current);
  else assert.throws(()=>search.checkedEuropeModelSearchAcceptedPredecessor(current),/accepted_parent_unbound/);
  for(const delta of [{runtimeSha:retained.retainedRuntime},{imageId:historical.EUROPE_LOCAL_RETAINED_IMAGE},
    {pricingRuntimeSha:plan.runtimeSha},{proof:{kind:'other'}}])
    assert.throws(()=>search.checkedEuropeModelSearchAcceptedPredecessor({...current,...delta}),/accepted_parent/);
});

test('an unfinished or malformed source binding cannot reach private state or host capabilities',async()=>{
  let touched=0;const forbidden=()=>{touched++;throw Error('unreviewed candidate reached capability');};
  await assert.rejects(runChinaCodeCycle({plan:{...plan,runtimeTree:'0'.repeat(40)},imageId:'sha256:'+'1'.repeat(64),nonce:'2'.repeat(32),
    invocation:{version:1,sourceSha:'3'.repeat(40)},owner:{revision:'3'.repeat(40)},storage:{assertPrivateBucket:forbidden},
    stageCodeRelease:forbidden,recoverRelease:forbidden}),/profile|code_scope|plan|identity/);
  assert.equal(touched,0);
});

test('isolated reviewed binding exercises positive guards and refuses widened authority before source IO',()=>{
  // Synthetic source bytes are used only to exercise pure validator branches;
  // no synthetic authority is installed into the real module or release plan.
  const script=String.raw`import vm from 'node:vm';import fs from 'node:fs';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import * as frozen from './scripts/catalog-next/europe-model-search-binding.mjs';
import * as prior from './scripts/catalog-next/europe-local-code-scope.mjs';
import * as japan from './scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
import * as projection from './scripts/catalog-next/europe-model-search-pricing-projection.mjs';
import {pricingProof} from './tests/helpers/europe-model-search-fixture.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const before={...projection.EUROPE_MODEL_SEARCH_PRICING_BASELINES,'apps/web/components/catalog/VehicleModelSearch.tsx':'b'.repeat(64)};
const rows=Object.keys(before).sort().map(path=>({path,beforeMode:'100644',beforeSha256:before[path],afterMode:'100644',afterSha256:'c'.repeat(64)}));
const exact={version:1,kind:'europe-model-search-source-v1',retainedRuntime:frozen.EUROPE_MODEL_SEARCH_RETAINED_RUNTIME,runtimeSha:'a'.repeat(40),
 runtimeTree:'d'.repeat(40),runtimeDiffSha256:'e'.repeat(64),manifestSha256:hash(JSON.stringify(rows)),files:rows.length};
const retained=frozen.EUROPE_MODEL_SEARCH_RETAINED_SERVING_PLAN;
const binding={...frozen,EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF:exact,EUROPE_MODEL_SEARCH_RUNTIME:exact.runtimeSha,
 EUROPE_MODEL_SEARCH_REVIEWED_FILES:rows,EUROPE_MODEL_SEARCH_ALLOWED_PATHS:rows.map(r=>r.path),
 EUROPE_MODEL_SEARCH_RETAINED_IMAGE:null,
 EUROPE_MODEL_SEARCH_PRICING_FILES:[...new Set([...retained.pricingToServingFiles,...rows.map(r=>r.path)])].sort(),EUROPE_MODEL_SEARCH_PRICING_DIFF:'f'.repeat(64)};
async function load(values){const context=vm.createContext({Buffer}),imports={'node:crypto':{createHash},'./europe-local-code-scope.mjs':prior,
 './europe-model-search-binding.mjs':values,'./europe-model-search-pricing-projection.mjs':projection,
 './japan-drive-page-fill-europe-code-scope.mjs':japan};
 const module=new vm.SourceTextModule(fs.readFileSync('scripts/catalog-next/europe-model-search-code-scope.mjs','utf8'),{context});
 await module.link(name=>{assert(Object.hasOwn(imports,name),name);const exports=imports[name];return new vm.SyntheticModule(Object.keys(exports),function(){for(const key of Object.keys(exports))this.setExport(key,exports[key]);},{context});});
 await module.evaluate();return module.namespace;}
const s=await load(binding),plan={...retained,...Object.fromEntries(['runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime'].map(k=>[k,exact[k]])),runtimeFiles:rows.map(r=>r.path),
 pricingToServingFiles:binding.EUROPE_MODEL_SEARCH_PRICING_FILES,pricingToServingDiffSha256:binding.EUROPE_MODEL_SEARCH_PRICING_DIFF};
assert.equal(s.europeModelSearchBindingReady(),true);assert.equal(s.isEuropeModelSearchProfile(plan),true);
assert.equal(s.europeModelSearchReleaseBindingReady(),false);
assert.throws(()=>s.checkedEuropeModelSearchAcceptedPredecessor({runtimeSha:retained.runtimeSha,imageId:'sha256:'+'9'.repeat(64),
 pricingRuntimeSha:retained.pricingRuntimeSha,proof:{kind:'china-accepted-proof-v1'}}),/accepted_parent_unbound/);
assert.equal(s.europeModelSearchSourceProofPassed(Object.fromEntries(Object.entries(exact).reverse()),plan),true);
const proof=pricingProof();Object.assign(proof,{runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,pricingToServingFiles:plan.pricingToServingFiles,pricingToServingDiffSha256:plan.pricingToServingDiffSha256});
Object.assign(proof.europeLocalPricingProjection,{runtimeSha:plan.runtimeSha,reviewedManifestSha256:exact.manifestSha256,projectedPricingFiles:projection.europeModelSearchPricingProjectionRecords(rows)});
assert.equal(s.europeModelSearchPricingProofPassed(proof,plan),true);
for(const delta of [{runtimeSha:'0'.repeat(40)},{runtimeTree:'0'.repeat(40)},{files:0},{extra:true}]){
 const invalid=await load({...binding,EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF:{...exact,...delta}});assert.equal(invalid.europeModelSearchBindingReady(),false);}
for(const delta of [{EUROPE_MODEL_SEARCH_ALLOWED_PATHS:[...rows.map(r=>r.path),'arbitrary.ts']},
 {EUROPE_MODEL_SEARCH_PRICING_ORIGINALS:{...binding.EUROPE_MODEL_SEARCH_PRICING_ORIGINALS,'apps/web/components/catalog/VehicleModelSearch.tsx':'b'.repeat(64)}},
 {EUROPE_MODEL_SEARCH_PRICING_FILES:plan.pricingToServingFiles.slice(1)}])assert.equal((await load({...binding,...delta})).europeModelSearchBindingReady(),false);
let io=0;await assert.rejects(s.verifyEuropeModelSearchReviewedSource({plan:{...plan,runtimeFiles:[]},git:()=>{io++;throw Error('source IO');}}),/reviewed_release/);assert.equal(io,0);
console.log('PASS');`;
  const result=spawnSync('node',['--experimental-vm-modules','--input-type=module','-e',script],{cwd:ROOT,encoding:'utf8',timeout:20000});
  assert.equal(result.status,0,result.stderr||result.stdout);assert.equal(result.stdout.trim(),'PASS');
});

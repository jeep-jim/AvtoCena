import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as domain from '../scripts/catalog-next/market-names-code-scope.mjs';
import * as accepted from '../scripts/catalog-next/catalog-budget-recovery-accepted-scope.mjs';
import * as family from '../scripts/catalog-next/europe-code-family.mjs';
import {japanLifecycleFor} from '../scripts/catalog-next/japan-first-results-select.mjs';
import {checkedCatalogCodeScope} from '../scripts/catalog-next/photo-code-scope.mjs';
import {isManagementPreparationRuntime} from '../scripts/catalog-next/management-preparation-runtime.mjs';
import {japanNationalProtectedPathExceptions} from '../scripts/catalog-next/build-release-image.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
const plan=domain.MARKET_NAMES_SERVING_PLAN;
const receipt={release:plan.runtimeSha,transition:'code-update',acceptancePolicy:plan.acceptancePolicy,codeScope:plan.codeScope,
  retainedRuntimeSha:domain.JAPAN_NATIONAL_RETAINED_RUNTIME,retainedImageId:domain.JAPAN_NATIONAL_RETAINED_IMAGE};

test('catalog successor binds the exact reviewed model filters',()=>{
  assert.equal(domain.japanNationalBindingReady(),true);
  assert.equal(domain.japanNationalReleaseBindingReady(),true);
  assert.equal(domain.isJapanNationalProfile(plan),true);
  assert.equal(plan.retainedRuntime,accepted.JAPAN_NATIONAL_RUNTIME);
  assert.equal(plan.runtimeFiles.length,14);
  assert.deepEqual(plan.runtimeFiles,domain.JAPAN_NATIONAL_REVIEWED_FILES.map(row=>row.path));
  assert.equal(japanLifecycleFor(plan.runtimeSha),domain);
  assert.equal(family.isEuropeLocalProfile(plan),true);
  assert.deepEqual(family.europeLocalRetainedServingPlan(plan),domain.JAPAN_NATIONAL_RETAINED_SERVING_PLAN);
  assert.equal(checkedCatalogCodeScope(plan),domain.JAPAN_SUCCESSOR_CODE_SCOPE);
  assert.equal(isManagementPreparationRuntime(plan.runtimeSha),true);
  assert.deepEqual(japanNationalProtectedPathExceptions(plan,{lifecycleReview:true}),
    []);
  assert.equal(domain.japanNationalReceipt(receipt),true);
  for(const changed of [{runtimeSha:'0'.repeat(40)},{retainedRuntime:'0'.repeat(40)},
    {runtimeFiles:[...plan.runtimeFiles,'apps/web/lib/encyclopedia/engine.ts']},{acceptancePolicy:'observed'}])
    assert.equal(domain.isJapanNationalProfile({...plan,...changed}),false);
  assert.equal(domain.japanNationalReceipt({...receipt,retainedImageId:'sha256:'+'0'.repeat(64)}),false);
});

test('Python host independently binds the same plan, retained image and protected exception',()=>{
  const script=String.raw`import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
p,r=json.load(sys.stdin)
candidate=dict(p,mode='code-update',japanCandidateWarmupPolicy=m.JAPAN_CANDIDATE_WARMUP_POLICY)
assert m.japan_candidate_policy(candidate) and m.japan_observed_timing(candidate)
assert m.checked_japan_stability_image_files(p['runtimeFiles'],True,p['retainedRuntime']) == set(p['runtimeFiles'])
assert not m.japan_candidate_policy(dict(candidate,acceptancePolicy='wrong'))
for source in (m.japan_shared_links_family_source,m.japan_drive_family_source,m.europe_family_source):
    assert source(p) == m.MARKET_NAMES_EXACT_SOURCE_PROOF
out=dict(binding=m.market_names_binding_ready(),release=m.market_names_release_binding_ready(),
 profile=m.market_names_plan(p),combined=m.japan_combined_plan(p),europe=m.europe_local_plan(p),
 receipt=m.market_names_receipt(r),panels=m.japan_combined_panel_paths(p),
 calculation=m.CHINA_PRODUCER_VERSIONS.get(p['runtimeSha']))
print(json.dumps(out))`;
  const result=spawnSync('python3',['-I','-B','-c',script,ROOT+'scripts/catalog-next/release-host.py'],{
    cwd:ROOT,encoding:'utf8',timeout:20000,input:JSON.stringify([plan,receipt])});
  assert.equal(result.status,0,result.stderr||result.stdout);
  assert.deepEqual(JSON.parse(result.stdout),{binding:true,release:true,profile:true,combined:true,europe:true,receipt:true,
    panels:[],
    calculation:'b089065d9d6d642f2c28c47e80c90d7b334d175a841bba74f69151d60ff90ddd'});
});

test('release workflow keeps marker isolation, global install serialization and rollback-safe image build',()=>{
  const workflow=readFileSync(new URL('../.github/workflows/catalog-next-china-photo-release.yml',import.meta.url),'utf8');
  assert.match(workflow,/\.github\/market-runs\/market-names-release\.json/);
  assert.match(workflow,/group: catalog-next-site-install\n\s+cancel-in-progress: false/);
  assert.equal(workflow.split('prepareSelectedCodePlan').length-1,2);
  assert.doesNotMatch(workflow.slice(0,workflow.indexOf('\n  release:')),/prepareSelectedCodePlan/);
  assert.match(workflow,/steps\.photo_scope\.outputs\.scope == 'catalog-market-names-v1'/);
  assert.doesNotMatch(workflow,/cancel-in-progress: true/);
  const entry=readFileSync(new URL('../scripts/catalog-next/code-entry.mjs',import.meta.url),'utf8');
  assert.match(entry,/markerPath:MARKET_NAMES_MARKER/);
  assert.match(entry,/activate-market-names/);
  assert.match(entry,/await fs\.writeFile\(path\.join\(root,'\.github\/operations\/catalog-next\/china-code-serving-plan\.json'\)/);
});

test('accepted 6721 image from run 50680504632 is the parent, never its rollback',()=>{
 const current={market:'china',runtimeSha:plan.retainedRuntime,proof:{kind:'china-accepted-proof-v1'},
  imageId:'sha256:b05d313732a47d2274b34528216e700b73cb7f68b2e577babf6408c9688336c4'};
 assert.equal(domain.japanNationalCodeProducerPassed(plan,current),true);
 assert.equal(domain.japanNationalCodeProducerPassed(plan,{...current,imageId:accepted.JAPAN_NATIONAL_RETAINED_IMAGE}),false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as domain from '../scripts/catalog-next/encyclopedia-domain-code-scope.mjs';
import * as accepted from '../scripts/catalog-next/catalog-budget-recovery-accepted-scope.mjs';
import * as family from '../scripts/catalog-next/europe-code-family.mjs';
import {japanLifecycleFor} from '../scripts/catalog-next/japan-first-results-select.mjs';
import {checkedCatalogCodeScope} from '../scripts/catalog-next/photo-code-scope.mjs';
import {isManagementPreparationRuntime} from '../scripts/catalog-next/management-preparation-runtime.mjs';
import {japanNationalProtectedPathExceptions} from '../scripts/catalog-next/build-release-image.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
const plan=domain.ENCYCLOPEDIA_DOMAIN_SERVING_PLAN;
const receipt={release:plan.runtimeSha,transition:'code-update',codeScope:plan.codeScope,
  retainedRuntimeSha:domain.JAPAN_NATIONAL_RETAINED_RUNTIME,retainedImageId:domain.JAPAN_NATIONAL_RETAINED_IMAGE};

test('encyclopedia successor is bound to the exact accepted runtime and one reviewed policy change',()=>{
  assert.equal(domain.japanNationalBindingReady(),true);
  assert.equal(domain.japanNationalReleaseBindingReady(),true);
  assert.equal(domain.isJapanNationalProfile(plan),true);
  assert.equal(plan.retainedRuntime,accepted.JAPAN_NATIONAL_RUNTIME);
  assert.deepEqual(plan.runtimeFiles,[
    'apps/web/lib/encyclopedia/calculation-index.ts',
    'tests/encyclopedia-power-volume-consistency.test.ts',
  ]);
  assert.equal(japanLifecycleFor(plan.runtimeSha),domain);
  assert.equal(family.isEuropeLocalProfile(plan),true);
  assert.deepEqual(family.europeLocalRetainedServingPlan(plan),domain.JAPAN_NATIONAL_RETAINED_SERVING_PLAN);
  assert.equal(checkedCatalogCodeScope(plan),domain.JAPAN_SUCCESSOR_CODE_SCOPE);
  assert.equal(isManagementPreparationRuntime(plan.runtimeSha),true);
  assert.deepEqual(japanNationalProtectedPathExceptions(plan,{lifecycleReview:true}),
    ['apps/web/lib/encyclopedia/calculation-index.ts']);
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
out=dict(binding=m.encyclopedia_domain_binding_ready(),release=m.encyclopedia_domain_release_binding_ready(),
 profile=m.encyclopedia_domain_plan(p),combined=m.japan_combined_plan(p),europe=m.europe_local_plan(p),
 receipt=m.encyclopedia_domain_receipt(r),panels=m.japan_combined_panel_paths(p),
 calculation=m.CHINA_PRODUCER_VERSIONS.get(p['runtimeSha']))
print(json.dumps(out))`;
  const result=spawnSync('python3',['-I','-B','-c',script,ROOT+'scripts/catalog-next/release-host.py'],{
    cwd:ROOT,encoding:'utf8',timeout:20000,input:JSON.stringify([plan,receipt])});
  assert.equal(result.status,0,result.stderr||result.stdout);
  assert.deepEqual(JSON.parse(result.stdout),{binding:true,release:true,profile:true,combined:true,europe:true,receipt:true,
    panels:['apps/web/lib/encyclopedia/calculation-index.ts'],
    calculation:'758920f41e1d44920be5918c257159675aa3e6f8d065ba4f275e688a5a3601b6'});
});

test('release workflow keeps marker isolation, global install serialization and rollback-safe image build',()=>{
  const workflow=readFileSync(new URL('../.github/workflows/catalog-next-china-photo-release.yml',import.meta.url),'utf8');
  assert.match(workflow,/\.github\/market-runs\/encyclopedia-domain-release\.json/);
  assert.match(workflow,/group: catalog-next-site-install\n\s+cancel-in-progress: false/);
  assert.equal(workflow.split('prepareSelectedCodePlan').length-1,2);
  assert.doesNotMatch(workflow.slice(0,workflow.indexOf('\n  release:')),/prepareSelectedCodePlan/);
  assert.match(workflow,/steps\.photo_scope\.outputs\.scope == 'catalog-encyclopedia-domain-v1'/);
  assert.doesNotMatch(workflow,/cancel-in-progress: true/);
  const entry=readFileSync(new URL('../scripts/catalog-next/code-entry.mjs',import.meta.url),'utf8');
  assert.match(entry,/markerPath:ENCYCLOPEDIA_MARKER/);
  assert.match(entry,/activate-encyclopedia-domain/);
  assert.match(entry,/await fs\.writeFile\(path\.join\(root,'\.github\/operations\/catalog-next\/china-code-serving-plan\.json'\)/);
});

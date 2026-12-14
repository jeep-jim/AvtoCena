// Pure release-contract fixtures. These tests never produce native evidence,
// image receipts or production acceptance; the bound witness came from the
// separately executed native producer on the clean successor commit.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {managementPreparationPlan,verifyManagementPreparationSource} from '../scripts/catalog-next/management-preparation-runtime.mjs';
import {fileURLToPath} from 'node:url';
import * as successor from '../scripts/catalog-next/japan-national-successor-scope.mjs';
import * as retained from '../scripts/catalog-next/japan-national-code-scope.mjs';
import {isExactJapanStabilityScope,japanObservedTimingRequired} from '../scripts/catalog-next/japan-stability-code-scope.mjs';
const exact=successor.JAPAN_NATIONAL_EXACT_SOURCE_PROOF;
const plan={...successor.JAPAN_NATIONAL_RETAINED_SERVING_PLAN,
 ...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,exact[key]])),
 runtimeFiles:successor.JAPAN_NATIONAL_CODE_PATHS,pricingToServingFiles:successor.JAPAN_NATIONAL_PRICING_FILES,
 pricingToServingDiffSha256:successor.JAPAN_NATIONAL_PRICING_DIFF,
 codeScope:'catalog-japan-stability-v1',acceptancePolicy:'japan-functional-observed-timing-v1'};
const prior=successor.JAPAN_NATIONAL_RETAINED_SERVING_PLAN;
const witness=successor.JAPAN_NATIONAL_KNOWLEDGE_WITNESS;

test('the exact count successor binds its actual 191-case native witness and preserves the accepted e0f profile',()=>{
 assert.ok(successor.japanNationalBindingReady());assert.ok(successor.japanNationalReleaseBindingReady());
 assert.ok(successor.isJapanNationalProfile(plan));assert.ok(retained.isJapanNationalProfile(prior));
 assert.equal(plan.runtimeSha,'c8781a790678f8fe0483fb57acf5b34833fcc793');
 assert.equal(plan.retainedRuntime,'e0f2adac391f7ef09c0fb468a051154cfaf75671');
 assert.equal(plan.runtimeFiles.length,7);assert.equal(retained.isJapanNationalProfile(plan),false);
 assert.equal(successor.isJapanNationalProfile(prior),false);
 assert.equal(prior.acceptancePolicy,'europe-functional-observed-timing-v1');
 assert.ok(retained.japanNationalKnowledgeWitnessPassed(retained.JAPAN_NATIONAL_KNOWLEDGE_WITNESS,prior));
 assert.ok(successor.japanNationalKnowledgeWitnessPassed(witness,plan));
 assert.equal(witness.cases,191);assert.equal(witness.testFiles.length,28);assert.equal(Object.keys(witness.testInputHashes).length,33);
 assert.equal(witness.reportSha256,'283b0e21b564b5e95a081f077119dc558849dd2c52a1370ac1b562cb2f53ae17');
 assert.ok(witness.testFiles.includes('tests/ajes-count-unavailable.test.ts'));
 assert.ok(witness.testFiles.includes('tests/japan-count-lifecycle.test.ts'));
 assert.deepEqual(witness.sourceHashes,Object.fromEntries(successor.JAPAN_NATIONAL_REVIEWED_FILES.map(row=>[row.path,row.afterSha256])));
 assert.equal(successor.JAPAN_NATIONAL_REVIEWED_FILES.filter(row=>row.beforeMode===null).length,0);
});

test('the successor admits only its exact Japan policy, source identity and complete bound native witness',()=>{
 assert.ok(isExactJapanStabilityScope(plan));assert.ok(japanObservedTimingRequired(plan));
 for(const patch of [{runtimeSha:'f'.repeat(40)},{runtimeTree:'f'.repeat(40)},{retainedRuntime:'f'.repeat(40)},
  {runtimeDiffSha256:'f'.repeat(64)},{runtimeFiles:plan.runtimeFiles.slice(1)},{countAcceptance:{passed:true}},
  {acceptancePolicy:'europe-functional-observed-timing-v1'},{codeScope:'catalog-europe-local-v1'}])
  assert.equal(successor.isJapanNationalProfile({...plan,...patch}),false,JSON.stringify(patch));
 for(const change of [v=>{v.runtimeSha=prior.runtimeSha;},v=>{v.cases=173;},v=>{v.passed=false;},v=>{v.reportSha256='f'.repeat(64);},
  v=>{v.testFiles.pop();},v=>{delete v.sourceHashes[Object.keys(v.sourceHashes)[0]];},v=>{v.producerHashes[Object.keys(v.producerHashes)[0]]='f'.repeat(64);}]){
  const bad=structuredClone(witness);change(bad);assert.equal(successor.japanNationalKnowledgeWitnessPassed(bad,plan),false);
 }
 assert.equal(successor.japanNationalKnowledgeWitnessPassed({passed:true,cases:191},plan),false);
});

test('the real host validator uses Japan timing and retains all five snapshot targets and the exact parent image',()=>{
 const python=String.raw`import copy, importlib.util, json, sys
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);host=importlib.util.module_from_spec(spec);spec.loader.exec_module(host)
v=json.load(sys.stdin);plan=v['plan'];prior=v['prior']
assert host.japan_national_plan(prior)
assert host.japan_national_successor_knowledge_witness_passed(v['witness'],plan)
plan.update(mode='code-update',servingCalculationVersion=host.CALCULATION,controllerSha='a'*40,
 privateGenerationReceiptSha256='b'*64,sourceDescriptorSha256='c'*64,generationId='gen_china_100_1',
 imageId='sha256:'+'d'*64,previousAcceptedETag='"synthetic"',previousAcceptedStateSha256='e'*64,
 previousAcceptedState={'current':{'runtimeSha':host.JAPAN_NATIONAL_SUCCESSOR_RETAINED_RUNTIME,'imageId':host.JAPAN_NATIONAL_SUCCESSOR_RETAINED_IMAGE}},
 codeSourcePlanSha256='f'*64,codeSourceOracleSha256='a'*64,nonce='e'*32,generationManifestSha256='f'*64,
 europeTarget={'generationId':'gen_europe_123_1','manifestSha256':'1'*64},
 preservedKoreaTarget={'generationId':'gen_korea_123_1','manifestSha256':'2'*64},
 preservedUaeTarget={'generationId':'gen_uae_123_1','manifestSha256':'3'*64},
 preservedGreenTarget={'generationId':'gen_green_123_1','manifestSha256':'4'*64},
 preservedGeorgiaTarget={'generationId':'gen_georgia_123_1','manifestSha256':'5'*64})
plan['files']=[{'name':name,'bytes':1,'sha256':plan['generationManifestSha256'] if name=='GENERATION.json' else
 '32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59' if name=='accepted-speed-baseline.json' else 'b'*64,
 'compressedBytes':1,'compressedSha256':'c'*64} for name in host.described_files(plan)]
def forbidden(*args,**kwargs):raise AssertionError('external IO forbidden in validator fixture')
def refused(value):
 try:host.validate_plan(value)
 except host.ReleaseError:return
 raise AssertionError('modified successor plan was accepted')
with patch.object(host,'accepted_predecessor',return_value=({}, {}, b'')),patch.object(host,'docker',side_effect=forbidden),patch.object(host,'health',side_effect=forbidden),patch.object(host.subprocess,'run',side_effect=forbidden),patch.object(host.socket,'create_connection',side_effect=forbidden):
 assert host.japan_observed_timing(plan)
 assert not host.europe_observed_timing(plan)
 assert host.europe_observed_timing(dict(prior,mode='code-update'))
 host.validate_plan(plan)
 assert host.checked_japan_stability_image_files(plan['runtimeFiles'],True,plan['retainedRuntime'],None)==host.JAPAN_NATIONAL_SUCCESSOR_CODE_FILES
 for key in ('europeTarget','preservedKoreaTarget','preservedUaeTarget','preservedGreenTarget','preservedGeorgiaTarget'):
  bad=copy.deepcopy(plan);del bad[key];refused(bad)
  bad=copy.deepcopy(plan);bad[key]['manifestSha256']='invalid';refused(bad)
 for field,badValue in (('runtimeSha','f'*40),('imageId','sha256:'+'f'*64)):
  bad=copy.deepcopy(plan);bad['previousAcceptedState']['current'][field]=badValue;refused(bad)
 for change in ({'runtimeSha':'f'*40},{'runtimeTree':'f'*40},{'runtimeDiffSha256':'f'*64},
  {'acceptancePolicy':host.EUROPE_LOCAL_TIMING_POLICY},{'countAcceptance':host.JAPAN_SOURCE_COUNT_POLICY}):refused(dict(plan,**change))
 for files in (plan['runtimeFiles'][:-1],plan['runtimeFiles']+['apps/web/lib/catalog/offer-quality.ts']):
  try:host.checked_japan_stability_image_files(files,True,plan['retainedRuntime'],None)
  except host.ReleaseError:pass
  else:raise AssertionError('wrong source files accepted')
 print(json.dumps({'passed':True,'targets':5,'scopeFiles':7,'timing':'japan'}))`;
 const result=spawnSync('python3',['-I','-B','-c',python,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
  {encoding:'utf8',input:JSON.stringify({plan,prior,witness}),timeout:20000});
 assert.equal(result.status,0,result.stderr||result.stdout);
 assert.deepEqual(JSON.parse(result.stdout),{passed:true,targets:5,scopeFiles:7,timing:'japan'});
});


test('each retained market preparation reconstructs the exact Japan successor policy before source verification',async()=>{
 assert.equal(successor.JAPAN_SUCCESSOR_CODE_SCOPE,plan.codeScope);
 assert.equal(successor.JAPAN_SUCCESSOR_TIMING_POLICY,plan.acceptancePolicy);
 for(const filename of ['china-plan.json','europe-serving-plan.json','korea-serving-plan.json','uae-serving-plan.json']){
  const historical=JSON.parse(readFileSync(new URL('../.github/operations/catalog-next/'+filename,import.meta.url),'utf8'));
  const candidate=managementPreparationPlan(historical,plan);
  const enteredSource=new Error('immutable-source-read-boundary');let calls=0;
  await assert.rejects(verifyManagementPreparationSource({plan:candidate,git:async args=>{
   calls++;assert.deepEqual(args,['rev-list','--parents','-n','1',plan.runtimeSha]);throw enteredSource;
  }}),error=>error===enteredSource,filename);
  assert.equal(calls,1,filename);
 }
});

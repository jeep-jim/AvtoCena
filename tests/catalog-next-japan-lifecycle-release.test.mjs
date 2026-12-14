import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {readEuropePlans,europeServingObservationParameters} from '../scripts/catalog-next/europe-prepare.mjs';
import {readKoreaPlans,koreaServingObservationParameters} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans,uaeServingObservationParameters} from '../scripts/catalog-next/uae-prepare.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';
// Pure release-contract fixtures. These tests never produce native evidence,
// image receipts or production acceptance; the bound witness came from the
// separately executed native producer on the clean successor commit.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {managementPreparationPlan,verifyManagementPreparationSource} from '../scripts/catalog-next/management-preparation-runtime.mjs';
import {fileURLToPath} from 'node:url';
import * as successor from '../scripts/catalog-next/japan-lifecycle-scope.mjs';
import * as retained from '../scripts/catalog-next/japan-national-successor-scope.mjs';
import {isExactJapanStabilityScope,japanObservedTimingRequired} from '../scripts/catalog-next/japan-stability-code-scope.mjs';
const exact=successor.JAPAN_NATIONAL_EXACT_SOURCE_PROOF;
const plan={...successor.JAPAN_NATIONAL_RETAINED_SERVING_PLAN,
 ...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,exact[key]])),
 runtimeFiles:successor.JAPAN_NATIONAL_CODE_PATHS,pricingToServingFiles:successor.JAPAN_NATIONAL_PRICING_FILES,
 pricingToServingDiffSha256:successor.JAPAN_NATIONAL_PRICING_DIFF,
 codeScope:'catalog-japan-stability-v1',acceptancePolicy:'japan-functional-observed-timing-v1'};
const prior=successor.JAPAN_NATIONAL_RETAINED_SERVING_PLAN;
const witness=successor.JAPAN_NATIONAL_KNOWLEDGE_WITNESS;

test('the exact lifecycle successor binds its actual renewal witness and preserves the accepted c878 profile',()=>{
 assert.ok(successor.japanNationalBindingReady());assert.ok(successor.japanNationalReleaseBindingReady());
 assert.ok(successor.isJapanNationalProfile(plan));assert.ok(retained.isJapanNationalProfile(prior));
 assert.equal(plan.runtimeSha,'b9dc51dc64dfb92e3230a2bf984d99f0b5b6301d');
 assert.equal(plan.retainedRuntime,'c8781a790678f8fe0483fb57acf5b34833fcc793');
 assert.equal(plan.runtimeFiles.length,25);assert.equal(retained.isJapanNationalProfile(plan),false);
 assert.equal(successor.isJapanNationalProfile(prior),false);
  assert.equal(successor.isJapanNationalProfile({...plan,runtimeSha:'d0e857bc69feb20ae8e552f4cd8a72baf1be95c3'}),false,'the unaccepted R3 is not the durable successor');
 assert.equal(successor.isJapanNationalProfile({...plan,runtimeSha:'3a7f8bce5018d7efc18fc30c2d3f6fc1f090c1a9'}),false,'the cancelled unaccepted runtime is not another serving profile');
 assert.equal(prior.acceptancePolicy,'japan-functional-observed-timing-v1');
 assert.ok(retained.japanNationalKnowledgeWitnessPassed(retained.JAPAN_NATIONAL_KNOWLEDGE_WITNESS,prior));
 assert.ok(successor.japanNationalKnowledgeWitnessPassed(witness,plan));
 assert.equal(witness.cases,338);assert.equal(witness.testFiles.length,37);assert.equal(Object.keys(witness.testInputHashes).length,42);
 assert.equal(witness.reportSha256,'4d57ace541b99e1d70661aa723be7f9f8e9da5aa1a7848db8bd2e2caff491b18');
 assert.ok(witness.testFiles.includes('tests/japan-awd-renewal.test.ts'));
  assert.ok(witness.testFiles.includes('tests/japan-awd-durable.test.ts'));
  for(const file of successor.JAPAN_NATIONAL_CODE_PATHS.filter(file=>file.startsWith('tests/')&&file.endsWith('.test.ts')))
   assert.ok(witness.testFiles.includes(file),'every changed native test is executed by the bound producer: '+file);
 assert.ok(witness.testFiles.includes('tests/ajes-count-unavailable.test.ts'));
 assert.ok(witness.testFiles.includes('tests/japan-count-lifecycle.test.ts'));
 assert.deepEqual(witness.sourceHashes,Object.fromEntries(successor.JAPAN_NATIONAL_REVIEWED_FILES.map(row=>[row.path,row.afterSha256])));
 assert.deepEqual(successor.JAPAN_NATIONAL_REVIEWED_FILES.filter(row=>row.beforeMode===null).map(row=>row.path),["apps/web/lib/catalog/japan-awd-persistence.ts","apps/web/lib/catalog/japan-awd-renewal.ts","tests/japan-awd-durable.test.ts","tests/japan-awd-renewal.test.ts","tests/japan-count-list-recovery.test.ts","tests/japan-count-mounted-recovery.test.ts"]);
});

test('the successor admits only its exact Japan policy, source identity and complete bound native witness',()=>{
 assert.ok(isExactJapanStabilityScope(plan));assert.ok(japanObservedTimingRequired(plan));
 for(const patch of [{runtimeSha:'f'.repeat(40)},{runtimeTree:'f'.repeat(40)},{retainedRuntime:'f'.repeat(40)},
  {runtimeDiffSha256:'f'.repeat(64)},{runtimeFiles:plan.runtimeFiles.slice(1)},{countAcceptance:{passed:true}},
  {acceptancePolicy:'europe-functional-observed-timing-v1'},{codeScope:'catalog-europe-local-v1'}])
  assert.equal(successor.isJapanNationalProfile({...plan,...patch}),false,JSON.stringify(patch));
 for(const change of [v=>{v.runtimeSha=prior.runtimeSha;},v=>{v.cases=191;},v=>{v.passed=false;},v=>{v.reportSha256='f'.repeat(64);},
  v=>{v.testFiles.pop();},v=>{delete v.sourceHashes[Object.keys(v.sourceHashes)[0]];},v=>{v.producerHashes[Object.keys(v.producerHashes)[0]]='f'.repeat(64);}]){
  const bad=structuredClone(witness);change(bad);assert.equal(successor.japanNationalKnowledgeWitnessPassed(bad,plan),false);
 }
 assert.equal(successor.japanNationalKnowledgeWitnessPassed({passed:true,cases:209},plan),false);
});

test('the real host validator uses Japan timing and retains all five snapshot targets and the exact parent image',()=>{
 const python=String.raw`import copy, importlib.util, json, sys
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);host=importlib.util.module_from_spec(spec);spec.loader.exec_module(host)
v=json.load(sys.stdin);plan=v['plan'];prior=v['prior']
assert host.japan_national_successor_plan(prior)
assert host.japan_lifecycle_knowledge_witness_passed(v['witness'],plan)
plan.update(mode='code-update',servingCalculationVersion=host.CALCULATION,controllerSha='a'*40,
 privateGenerationReceiptSha256='b'*64,sourceDescriptorSha256='c'*64,generationId='gen_china_100_1',
 imageId='sha256:'+'d'*64,previousAcceptedETag='"synthetic"',previousAcceptedStateSha256='e'*64,
 previousAcceptedState={'current':{'runtimeSha':host.JAPAN_LIFECYCLE_RETAINED_RUNTIME,'imageId':host.JAPAN_LIFECYCLE_RETAINED_IMAGE}},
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
 for wrong in ('0'*64,'not-a-digest',None):
  invalid=dict(v['witness'],reportSha256=wrong)
  with patch.object(host,'JAPAN_LIFECYCLE_KNOWLEDGE_WITNESS',invalid):
   assert not host.japan_lifecycle_release_binding_ready()
 assert not host.europe_observed_timing(dict(prior,mode='code-update'))
 assert host.japan_candidate_policy(dict(plan,japanCandidateWarmupPolicy=host.JAPAN_CANDIDATE_WARMUP_POLICY))
 assert not host.japan_candidate_policy(dict(plan,japanCandidateWarmupPolicy='unreviewed'))
 host.validate_plan(plan)
 assert host.checked_japan_stability_image_files(plan['runtimeFiles'],True,plan['retainedRuntime'],None)==host.JAPAN_LIFECYCLE_CODE_FILES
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
 print(json.dumps({'passed':True,'targets':5,'scopeFiles':8,'timing':'japan'}))`;
 const result=spawnSync('python3',['-I','-B','-c',python,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
  {encoding:'utf8',input:JSON.stringify({plan,prior,witness}),timeout:20000});
 assert.equal(result.status,0,result.stderr||result.stdout);
 assert.deepEqual(JSON.parse(result.stdout),{passed:true,targets:5,scopeFiles:8,timing:'japan'});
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


test('the lifecycle runtime extends only the complete retained market chains and preserves their independent source plans',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'japan-lifecycle-plans-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const relative='.github/operations/catalog-next',directory=path.join(root,relative);
 await fs.mkdir(directory,{recursive:true});
 const source=fileURLToPath(new URL('../'+relative+'/',import.meta.url));
 for(const name of await fs.readdir(source))if(name.endsWith('.json'))await fs.copyFile(path.join(source,name),path.join(directory,name));
 const write=value=>fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(value));
 const readers={europe:readEuropePlans,korea:readKoreaPlans,uae:readUaePlans,green:readGreenCyclePlans,georgia:readGeorgiaCyclePlans};
 const check=(market,choices)=>market==='europe'?europeServingObservationParameters(choices).runtimeShas
  :market==='korea'?koreaServingObservationParameters(choices).runtimeShas
  :market==='uae'?uaeServingObservationParameters(choices).runtimeShas
  :checkedParserServingRuntimeChoices(market,{runtimeSha:choices[0]},choices);
 await write(prior);
 const baseline={};for(const [market,read]of Object.entries(readers))baseline[market]=await read(root);
 await write(plan);
 const chains={};
 for(const [market,read]of Object.entries(readers)){
  const actual=await read(root),previous=baseline[market];
  assert.deepEqual(actual.servingRuntimeShas,[...previous.servingRuntimeShas,plan.runtimeSha],market);
  assert.deepEqual(actual.plan,previous.plan,market);
  if(actual.codePlan)assert.deepEqual(actual.codePlan,previous.codePlan,market);
  if(actual.preparationPlan)assert.deepEqual(actual.preparationPlan,previous.preparationPlan,market);
  chains[market]=actual.servingRuntimeShas;
  assert.deepEqual(check(market,chains[market]),chains[market]);
  for(const bad of [chains[market].slice(1),chains[market].slice(0,-2).concat(plan.runtimeSha),
   [...chains[market],'f'.repeat(40)],chains[market].toReversed()])
   assert.throws(()=>check(market,bad),/serving_runtime_choices/,market);
 }
 const python=String.raw`import importlib.util,json,sys,pathlib,tempfile
from unittest.mock import patch
v=json.load(sys.stdin)
for market,choices in v['chains'].items():
 filename=market+'-data-host.py' if market in ('europe','korea','uae') else 'parser-market-data-host.py'
 spec=importlib.util.spec_from_file_location('life_'+market,str(pathlib.Path(sys.argv[1])/'scripts/catalog-next'/filename));m=importlib.util.module_from_spec(spec)
 with patch.object(sys,'argv',[filename,market] if market in ('green','georgia') else [filename]):spec.loader.exec_module(m)
 assert m.JAPAN_LIFECYCLE_RUNTIME==v['runtime']
 def runtime(sha):return dict(release=sha,port=3004,container='c'*64)
 def forbidden(*a,**k):raise AssertionError('invalid choices reached host IO')
 with tempfile.TemporaryDirectory(prefix='life-observe-') as temp,patch.object(m,'ROOT',pathlib.Path(temp)/'absent'):
  for chain in (choices[:-1],choices):
   with patch.object(m,'running_runtime',return_value=runtime(chain[-1])):
    assert m.Session().observe(dict(runtimeShas=chain))['runtimeSha']==chain[-1]
  for bad in (choices[1:],choices[:-2]+[v['runtime']],choices+['f'*40],choices[::-1]):
   with patch.object(m,'running_runtime',side_effect=forbidden):
    try:m.Session().observe(dict(runtimeShas=bad))
    except RuntimeError:pass
    else:raise AssertionError('partial chain admitted')
print(json.dumps({'passed':True,'markets':len(v['chains'])}))`;
 const result=spawnSync('python3',['-I','-B','-c',python,fileURLToPath(new URL('../',import.meta.url))],
  {encoding:'utf8',input:JSON.stringify({chains,runtime:plan.runtimeSha}),timeout:20000,maxBuffer:16384});
 assert.equal(result.status,0,result.stderr||result.stdout);
 assert.deepEqual(JSON.parse(result.stdout),{passed:true,markets:5});
});

import {projectGeorgiaDailyRelease} from './helpers/georgia-daily-release-projection.mjs';
import * as accepted from '../scripts/catalog-next/japan-chassis-fixture-compatibility-code-scope.mjs';
import {japanChassisFixtureCompatibilityPlan,japanChassisFixtureCompatibilityFixtureProof} from './helpers/japan-chassis-fixture-compatibility-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as scope from '../scripts/catalog-next/japan-chassis-public-dto-code-scope.mjs';
import * as historical from '../scripts/catalog-next/japan-chassis-reliability-code-scope.mjs';
import * as recovery from '../scripts/catalog-next/japan-chassis-source-recovery-code-scope.mjs';
import {japanChassisSourceRecoveryPlan,japanChassisSourceRecoveryFixtureProof}
  from './helpers/japan-chassis-source-recovery-fixture.mjs';
import * as family from '../scripts/catalog-next/selection-usability-code-scope.mjs';
import * as gates from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {selectionSocialPreviewFixtureProofPassed,readSelectionSocialPreviewFixtures}
  from '../scripts/catalog-next/selection-social-preview-browser.mjs';
import {checkedJapanChassisReliabilityFixture} from '../scripts/catalog-next/japan-chassis-reliability-browser.mjs';
import {selectionUsabilityPlan,selectionEntryPlan,selectionUsabilityFixtureProof,selectionEntryFixtureProof}
  from './helpers/selection-entry-fixture.mjs';
import {japanChassisReliabilityPlan,japanChassisReliabilityFixtureProof,chassisReliabilityHash as hash}
  from './helpers/japan-chassis-reliability-fixture.mjs';
import {japanChassisPublicDtoPlan,japanChassisPublicDtoFixtureProof,japanChassisPublicDtoBrowserReport}
  from './helpers/japan-chassis-public-dto-fixture.mjs';
import {writeChassisReliabilityAggregateFixture} from './helpers/japan-chassis-reliability-aggregate-fixture.mjs';

// The reviewed image diagnostic adds no release authority. Removing exactly
// its import and forwarding block must reproduce the unchanged installer seal.
function withoutReviewedImageDiagnostic(source) {
  const additions = [
    ["import {createPrivateChinaImageStorage, checkedChinaImageStorageFailure} from './image-storage.mjs';",
      "import {createPrivateChinaImageStorage} from './image-storage.mjs';"],
    ["      try {\n        const descriptor = error && typeof error === 'object' && !types.isProxy(error)\n          ? Object.getOwnPropertyDescriptor(error, 'imageStorageFailure') : undefined;\n        if (descriptor && Object.hasOwn(descriptor, 'value'))\n          failure.imageStorageFailure = checkedChinaImageStorageFailure(descriptor.value);\n      } catch {}\n", ''],
  ];
  for (const [added, original] of additions) {
    assert.equal(source.split(added).length, 2, 'exact reviewed image diagnostic');
    source = source.replace(added, original);
  }
  return source;
}

test('public DTO successor binds accepted release94 directly and preserves every historical source and all 17 policy values',async()=>{
  const next=japanChassisPublicDtoPlan(),previous=japanChassisFixtureCompatibilityPlan();
  const historicalPlans=[selectionUsabilityPlan(),selectionEntryPlan(),japanChassisReliabilityPlan(),japanChassisSourceRecoveryPlan(),previous];
  assert.equal(scope.japanChassisPublicDtoBindingReady(),true,'unbound source must never pass native CI');
  assert.equal(next.retainedRuntime,previous.runtimeSha);
  assert.equal(scope.JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE,'sha256:b3b80497bfeae86ee3bae64416121e3dbda4463336b7af0164fa2160cdce57bf');
  assert.equal(hash(JSON.stringify(scope.JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES)),scope.JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF.manifestSha256);
  for(const required of ['apps/web/lib/catalog/storage.ts','apps/web/lib/catalog/types.ts','apps/web/lib/catalog/japan-observed-chassis.ts',
    'tests/japan-observed-chassis.test.ts','tests/browser/dealer-selection.mjs','tests/browser/japan-chassis-reliability-fixture.tsx',
    'tests/browser/japan-chassis-reliability.mjs','tests/helpers/japan-chassis-public-offers.ts'])
    assert(scope.JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS.includes(required),required);
  for(const row of scope.JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES){
    const prior=accepted.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REVIEWED_FILES.find(old=>old.path===row.path);
    if(prior){assert.equal(row.beforeMode,prior.afterMode,row.path);assert.equal(row.beforeSha256,prior.afterSha256,row.path);}
  }
  assert.equal(scope.isJapanChassisPublicDtoProfile(next),true);
  for(const plan of historicalPlans)assert.equal(scope.isJapanChassisPublicDtoProfile(plan),false);
  assert.equal(accepted.isJapanChassisFixtureCompatibilityProfile(previous),true);
  assert.equal(accepted.isJapanChassisFixtureCompatibilityProfile(next),false);
  const frozen={
    'japan-chassis-reliability-code-scope.mjs':'d60b9756d209b5a1eeb3da557a8e8976dcb6799c06ee6b56b026eb8802541ec5',
    'japan-chassis-source-recovery-code-scope.mjs':'4ccb5f2bfdd17d7733ba2939f175dcad0743ae8681f7ab2b93a200881b79b00f',
    'japan-chassis-fixture-compatibility-code-scope.mjs':'bb409097a573d9d1679825448e62666006181aa16869fc0aaf57eb65a9c3ba43',
    'japan-mini-related-count-live.mjs':'abd5882a0186524a8182da4bff74f7df9d744cc143670bed4886c3ef7655875e',
    'selection-usability-live.mjs':'d4206ee53fc27b7c256ce0edf4a064307c719d95e205222b3dc16cf2a96d5772',
    'japan-chassis-reliability-live.mjs':'d4b7a1779977ca56c5e33f02a6c2be75a9586f2722157e8232129cc382948022',
    // Shared installer includes the reviewed independent Korea, UAE and Green branches.
    'daily-release.mjs':'fb968a98b1a0dd1da1811688e322d185ec1017cc90ae502dde9c5398f630b705',
  };
  for(const [name,expected]of Object.entries(frozen)) {
    const source=await fs.readFile(new URL('../scripts/catalog-next/'+name,import.meta.url),'utf8');
    assert.equal(hash(name==='daily-release.mjs'?withoutReviewedImageDiagnostic(projectGeorgiaDailyRelease(source).toString('utf8')):source),expected,name);
  }
  const policies=Object.keys(gates).filter(name=>name.endsWith('Required'));
  assert.equal(policies.length,17);
  for(const plan of [...historicalPlans,next])for(const name of policies)
    assert.equal(gates[name](plan),!['japanExactCountRequired','japanSourceBoundedIncrementalRequired'].includes(name),name);
  for(const plan of [japanChassisReliabilityPlan(),japanChassisSourceRecoveryPlan(),previous,next])
    assert.equal(family.isJapanChassisReliabilityFamilyProfile(plan),true);
  assert.equal(family.isJapanChassisReliabilityFamilyProfile(selectionEntryPlan()),false);
  assert.deepEqual(gates.japanStabilityCompatibilityPaths(next),
    [...new Set([...gates.japanStabilityCompatibilityPaths(previous),...scope.JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS])].sort());
  assert.equal(family.selectionSocialPreviewFamilySourceProofPassed(scope.JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF,next),true);
  for(const [source,plan]of [[accepted.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF,previous],
    [historical.JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF,japanChassisReliabilityPlan()],
    [recovery.JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF,japanChassisSourceRecoveryPlan()]]){
    assert.equal(family.selectionSocialPreviewFamilySourceProofPassed(source,plan),true);
    assert.equal(family.selectionSocialPreviewFamilySourceProofPassed(source,next),false);
  }
});

test('wrong source tuples, obsolete predecessors and missing public DTO/projection/fixture paths cannot fall back to historical gates',async()=>{
  let reads=0;const git=async()=>{reads++;throw Error('unexpected Git access');};
  const mutations=[p=>p.runtimeSha='a'.repeat(40),p=>p.runtimeSha=japanChassisFixtureCompatibilityPlan().runtimeSha,
    p=>p.retainedRuntime=selectionEntryPlan().runtimeSha,p=>p.runtimeSha=japanChassisReliabilityPlan().runtimeSha,
    p=>p.runtimeSha=japanChassisSourceRecoveryPlan().runtimeSha,
    p=>p.retainedRuntime=japanChassisSourceRecoveryPlan().runtimeSha,
    p=>p.runtimeTree='b'.repeat(40),p=>p.runtimeDiffSha256='c'.repeat(64),
    p=>p.retainedRuntime=japanChassisReliabilityPlan().runtimeSha,p=>p.retainedRuntime=family.SELECTION_ENTRY_RETAINED_RUNTIME,
    p=>delete p.runtimeFiles,p=>p.runtimeFiles=[],p=>p.runtimeFiles.push(p.runtimeFiles[0]),
    p=>p.runtimeFiles.push('packages/engine/unreviewed.ts'),p=>p.acceptancePolicy='changed',p=>delete p.countAcceptance,
    p=>p.codeScope='changed',...scope.JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS.map(name=>p=>p.runtimeFiles=p.runtimeFiles.filter(row=>row!==name))];
  for(const change of mutations){
    const plan=japanChassisPublicDtoPlan();change(plan);
    assert.equal(scope.isJapanChassisPublicDtoProfile(plan),false);
    assert.equal(family.isJapanChassisReliabilityFamilyProfile(plan),false);
    assert.equal(family.isSelectionSocialPreviewFamilyProfile(plan),false);
    assert.equal(gates.isExactJapanStabilityScope(plan),false);
    await assert.rejects(scope.verifyJapanChassisPublicDtoReviewedSource({git,plan}),/reviewed_release/);
  }
  assert.equal(reads,0);
  for(const key of Object.keys(scope.JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF)){
    const proof={...scope.JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF};delete proof[key];
    assert.equal(scope.japanChassisPublicDtoSourceProofPassed(proof,japanChassisPublicDtoPlan()),false,key);
  }
  assert.equal(scope.japanChassisPublicDtoSourceProofPassed({...scope.JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF,extra:true},japanChassisPublicDtoPlan()),false);
  await assert.rejects(scope.verifyJapanChassisPublicDtoReviewedSource({plan:japanChassisPublicDtoPlan(),git:async()=>''}),/regular_file/);
});

test('public DTO successor keeps exactly all eleven existing reports and their sealed browser requirements',()=>{
  const next=japanChassisPublicDtoPlan(),proof=japanChassisPublicDtoFixtureProof();
  for(const [plan,fixture,counts]of [
    [selectionUsabilityPlan(),selectionUsabilityFixtureProof(),[9,60,69]],
    [selectionEntryPlan(),selectionEntryFixtureProof(),[10,70,73]],
    [japanChassisReliabilityPlan(),japanChassisReliabilityFixtureProof(),[11,82,77]],
    [japanChassisSourceRecoveryPlan(),japanChassisSourceRecoveryFixtureProof(),[11,82,77]],
    [japanChassisFixtureCompatibilityPlan(),japanChassisFixtureCompatibilityFixtureProof(),[11,82,77]],
    [next,proof,[11,82,77]],
  ]){
    assert.equal(selectionSocialPreviewFixtureProofPassed(fixture,plan),true);
    assert.deepEqual([Object.keys(fixture.reports).length,Object.values(fixture.reports).reduce((n,r)=>n+r.caseCount,0),
      Object.values(fixture.reports).reduce((n,r)=>n+r.screenshotCount,0)],counts);
  }
  assert.deepEqual(proof.reports,japanChassisReliabilityFixtureProof().reports);
  for(const name of Object.keys(proof.reports)){
    const bad=structuredClone(proof);delete bad.reports[name];
    assert.equal(selectionSocialPreviewFixtureProofPassed(bad,next),false,name);
  }
  const browser=japanChassisPublicDtoBrowserReport();
  assert.equal(checkedJapanChassisReliabilityFixture(browser,next),browser);
  for(const [index,row]of browser.cases.entries())for(const key of Object.keys(row.checks)){
    const bad=structuredClone(browser);bad.cases[index].checks[key]=false;
    assert.throws(()=>checkedJapanChassisReliabilityFixture(bad,next),undefined,row.id+':'+key);
  }
  assert.throws(()=>checkedJapanChassisReliabilityFixture(browser,japanChassisReliabilityPlan()),/japan_chassis_reliability_fixture_report/);
});

test('independent Python binds new full image and minimal Host identities without repinning historical profiles',()=>{
  const source=String.raw`import copy,importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);p=d['plan'];proof=d['proof']
assert h.JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF==d['source'] and h.JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES==d['rows']
assert h.japan_chassis_public_dto_binding_ready() and h.japan_chassis_public_dto_plan(p)
assert h.selection_social_preview_family_source_proof_passed(d['source'],p)
assert h.selection_social_preview_fixture_proof_passed(proof,p)
for old in d['historical']:
 assert h.selection_social_preview_family_source_proof_passed(old['source'],old['plan'])
 assert h.selection_social_preview_fixture_proof_passed(old['proof'],old['plan'])
 assert not h.japan_chassis_public_dto_identity(old['plan'])
assert h.japan_chassis_fixture_compatibility_plan(d['accepted']['plan'])
assert h.selection_social_preview_family_source_proof_passed(d['accepted']['source'],d['accepted']['plan'])
assert h.selection_social_preview_fixture_proof_passed(d['accepted']['proof'],d['accepted']['plan'])
assert not h.japan_chassis_public_dto_identity(d['accepted']['plan'])
assert h.japan_chassis_reliability_plan(d['historical'][-2]['plan'])
assert h.japan_chassis_source_recovery_plan(d['historical'][-1]['plan'])
assert h.JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF==d['historical'][-1]['source']
minimal={key:value for key,value in p.items() if key!='runtimeFiles'}
assert h.selection_social_preview_family_host_plan(minimal)
assert not h.japan_chassis_public_dto_plan(minimal)
assert not h.selection_social_preview_family_source_proof_passed(d['source'],minimal)
for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime','acceptancePolicy','countAcceptance','codeScope'):
 bad={**p,key:'changed'}
 assert not h.japan_chassis_public_dto_plan(bad) and not h.selection_social_preview_family_host_plan(bad)
 assert not h.selection_social_preview_family_source_proof_passed(d['source'],bad)
for files in (None,[],[0],p['runtimeFiles']+[p['runtimeFiles'][0]],p['runtimeFiles']+['unreviewed.ts'],*([name for name in p['runtimeFiles'] if name!=removed] for removed in p['runtimeFiles'])):
 bad={**p,'runtimeFiles':files}
 assert not h.selection_social_preview_family_host_plan(bad)
 assert not h.selection_social_preview_family_source_proof_passed(d['source'],bad)
for name in proof['reports']:
 bad=copy.deepcopy(proof);del bad['reports'][name];assert not h.selection_social_preview_fixture_proof_passed(bad,p)
for key,value in [('caseCount',11),('caseCount',True),('screenshotCount',3),('bytes',0),('sha256',''),('screenshotManifestSha256','')]:
 bad=copy.deepcopy(proof);bad['reports']['chassisReliability'][key]=value;assert not h.selection_social_preview_fixture_proof_passed(bad,p)
for key in d['source']:
 bad=dict(d['source']);bad[key]=None;assert not h.japan_chassis_public_dto_source_proof_passed(bad,p)
print('exact public DTO tuple, accepted 1b7 and historical c07/4aa and all eleven reports verified')`;
  const result=spawnSync('python3',['-I','-B','-c',source,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],{
    input:JSON.stringify({plan:japanChassisPublicDtoPlan(),proof:japanChassisPublicDtoFixtureProof(),
      source:scope.JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF,rows:scope.JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES,
      accepted:{plan:japanChassisFixtureCompatibilityPlan(),source:accepted.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF,proof:japanChassisFixtureCompatibilityFixtureProof()},
      historical:[{plan:selectionUsabilityPlan(),source:family.SELECTION_USABILITY_EXACT_SOURCE_PROOF,proof:selectionUsabilityFixtureProof()},
        {plan:selectionEntryPlan(),source:family.SELECTION_ENTRY_EXACT_SOURCE_PROOF,proof:selectionEntryFixtureProof()},
        {plan:japanChassisReliabilityPlan(),source:historical.JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF,proof:japanChassisReliabilityFixtureProof()},
        {plan:japanChassisSourceRecoveryPlan(),source:recovery.JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF,proof:japanChassisSourceRecoveryFixtureProof()}]}),
    encoding:'utf8',timeout:15000});
  assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/historical c07\/4aa and all eleven reports verified/);
});

test('actual aggregate reader seals eleven on-disk reports for the new tuple and rejects changed PNG bytes',async t=>{
  const runtimeRoot=await fs.mkdtemp(path.join(os.tmpdir(),'chassis-public-dto-reader-'));
  t.after(()=>fs.rm(runtimeRoot,{recursive:true,force:true}));
  const plan=japanChassisPublicDtoPlan(),fixture=await writeChassisReliabilityAggregateFixture(runtimeRoot,plan);
  const read=()=>readSelectionSocialPreviewFixtures({runtimeRoot,plan});
  const proof=await read();
  assert.equal(Object.keys(proof.reports).length,11);
  assert.equal(Object.values(proof.reports).reduce((sum,row)=>sum+row.caseCount,0),82);
  assert.equal(Object.values(proof.reports).reduce((sum,row)=>sum+row.screenshotCount,0),77);
  const original=await fs.readFile(fixture.pngPath),changed=Buffer.from(original);changed[changed.length-1]^=1;
  await fs.writeFile(fixture.pngPath,changed);await assert.rejects(read,/screenshot_bytes/);
  await fs.writeFile(fixture.pngPath,original);
  fixture.report.screenshots[0].bytes++;
  await fs.writeFile(fixture.reportPath,JSON.stringify(fixture.report));await assert.rejects(read,/screenshot_length/);
});

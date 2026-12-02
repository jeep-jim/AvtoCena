import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as scope from '../scripts/catalog-next/japan-chassis-reliability-code-scope.mjs';
import * as family from '../scripts/catalog-next/selection-usability-code-scope.mjs';
import * as gates from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {selectionSocialPreviewFixtureProofPassed} from '../scripts/catalog-next/selection-social-preview-browser.mjs';
import {checkedStaffSelectionEntryFixture} from '../scripts/catalog-next/selection-usability-browser.mjs';
import {selectionUsabilityPlan,selectionEntryPlan,selectionUsabilityFixtureProof,selectionEntryFixtureProof,
  staffSelectionEntryReport} from './helpers/selection-entry-fixture.mjs';
import {japanChassisReliabilityPlan,japanChassisReliabilityFixtureProof,chassisReliabilityHash as hash}
  from './helpers/japan-chassis-reliability-fixture.mjs';

test('chassis reliability admits only its exact source and accepted cf1a image with the same 17 policies',()=>{
  const next=japanChassisReliabilityPlan(),entry=selectionEntryPlan(),usability=selectionUsabilityPlan();
  assert.equal(scope.japanChassisReliabilityBindingReady(),true,'native runtime and complete reviewed bytes must be bound');
  assert.equal(scope.JAPAN_CHASSIS_RELIABILITY_RETAINED_RUNTIME,'cf1a2c03a1b36a46e7784aed801223fd161279fb');
  assert.equal(scope.JAPAN_CHASSIS_RELIABILITY_RETAINED_IMAGE,'sha256:00f48577c52c64a707b49b574e127e1eabf755bc1ebaee117a431c0bb026e23b');
  assert.equal(next.retainedRuntime,entry.runtimeSha);
  assert.equal(family.SELECTION_ENTRY_EXACT_SOURCE_PROOF.manifestSha256,'f1e4b463dec7a95416150be731e7572ebbb3b50710fdd49c56654bc11fc8f993');
  assert.equal(hash(JSON.stringify(family.SELECTION_ENTRY_REVIEWED_FILES)),family.SELECTION_ENTRY_EXACT_SOURCE_PROOF.manifestSha256);
  assert.equal(hash(JSON.stringify(scope.JAPAN_CHASSIS_RELIABILITY_REVIEWED_FILES)),scope.JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF.manifestSha256);
  assert.equal(scope.isJapanChassisReliabilityProfile(next),true);
  assert.equal(scope.isJapanChassisReliabilityProfile(entry),false);
  assert.equal(family.isSelectionEntryProfile(next),false);
  assert.equal(family.isSelectionEntryProfile(entry),true);
  assert.equal(family.isSelectionEntryFamilyProfile(next),true);
  assert.equal(family.isSelectionEntryFamilyProfile(entry),true);
  assert.equal(family.isSelectionEntryFamilyProfile(usability),false);
  const policies=Object.keys(gates).filter(name=>name.endsWith('Required'));
  assert.equal(policies.length,17);
  for(const name of policies)for(const plan of [usability,entry,next])
    assert.equal(gates[name](plan),!['japanExactCountRequired','japanSourceBoundedIncrementalRequired'].includes(name),name);
  assert.deepEqual(gates.japanStabilityCompatibilityPaths(next),
    [...new Set([...gates.japanStabilityCompatibilityPaths(entry),...scope.JAPAN_CHASSIS_RELIABILITY_CODE_PATHS])].sort());
  for(const [plan,proof]of [[usability,family.SELECTION_USABILITY_EXACT_SOURCE_PROOF],
    [entry,family.SELECTION_ENTRY_EXACT_SOURCE_PROOF],[next,scope.JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF]])
    assert.equal(family.selectionSocialPreviewFamilySourceProofPassed(proof,plan),true);
  assert.equal(family.selectionSocialPreviewFamilySourceProofPassed(family.SELECTION_ENTRY_EXACT_SOURCE_PROOF,next),false);
});

test('near tuples, partial files, wrong predecessors and policy fallbacks cannot admit the successor',async()=>{
  let reads=0;const git=async()=>{reads++;throw Error('unexpected Git access');};
  for(const change of [p=>p.runtimeSha='a'.repeat(40),p=>p.runtimeTree='b'.repeat(40),p=>p.runtimeDiffSha256='c'.repeat(64),
    p=>p.retainedRuntime=family.SELECTION_ENTRY_RETAINED_RUNTIME,p=>delete p.runtimeFiles,p=>p.runtimeFiles=[],
    p=>p.runtimeFiles.pop(),p=>p.runtimeFiles.push(p.runtimeFiles[0]),p=>p.runtimeFiles.push('packages/engine/unreviewed.ts'),
    p=>p.acceptancePolicy='changed',p=>delete p.countAcceptance,p=>p.codeScope='changed']){
    const plan=japanChassisReliabilityPlan();change(plan);
    assert.equal(scope.isJapanChassisReliabilityProfile(plan),false);
    assert.equal(family.isSelectionEntryFamilyProfile(plan),false);
    assert.equal(family.isSelectionSocialPreviewFamilyProfile(plan),false);
    assert.equal(gates.isExactJapanStabilityScope(plan),false);
    await assert.rejects(scope.verifyJapanChassisReliabilityReviewedSource({git,plan}),/reviewed_release/);
  }
  assert.equal(reads,0);
  for(const key of Object.keys(scope.JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF)){
    const proof={...scope.JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF};delete proof[key];
    assert.equal(scope.japanChassisReliabilitySourceProofPassed(proof,japanChassisReliabilityPlan()),false,key);
  }
  assert.equal(scope.japanChassisReliabilitySourceProofPassed({...scope.JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF,extra:true},japanChassisReliabilityPlan()),false);
  await assert.rejects(scope.verifyJapanChassisReliabilityReviewedSource({plan:japanChassisReliabilityPlan(),git:async()=>''}),/regular_file/);
});

test('historical nine and ten reports remain exact; the new source requires all eleven and preserves staff entry',()=>{
  const old=selectionUsabilityPlan(),entry=selectionEntryPlan(),next=japanChassisReliabilityPlan();
  for(const [plan,proof,counts]of [
    [old,selectionUsabilityFixtureProof(),[9,60,69]],
    [entry,selectionEntryFixtureProof(),[10,70,73]],
    [next,japanChassisReliabilityFixtureProof(),[11,82,77]],
  ]){
    assert.equal(selectionSocialPreviewFixtureProofPassed(proof,plan),true);
    assert.deepEqual([Object.keys(proof.reports).length,Object.values(proof.reports).reduce((n,r)=>n+r.caseCount,0),
      Object.values(proof.reports).reduce((n,r)=>n+r.screenshotCount,0)],counts);
  }
  assert.equal(selectionSocialPreviewFixtureProofPassed(japanChassisReliabilityFixtureProof(entry),entry),false);
  assert.equal(selectionSocialPreviewFixtureProofPassed(selectionEntryFixtureProof(next),next),false);
  const staff=staffSelectionEntryReport(next);assert.equal(checkedStaffSelectionEntryFixture(staff,next),staff);
  for(const name of Object.keys(japanChassisReliabilityFixtureProof().reports)){
    const proof=japanChassisReliabilityFixtureProof();delete proof.reports[name];
    assert.equal(selectionSocialPreviewFixtureProofPassed(proof,next),false,name);
  }
  for(const [key,value]of [['contract','selection-filter-usability-browser-v1'],['caseCount',11],['screenshotCount',3],
    ['bytes',0],['sha256',''],['screenshotManifestSha256','']]){
    const proof=japanChassisReliabilityFixtureProof();proof.reports.chassisReliability[key]=value;
    assert.equal(selectionSocialPreviewFixtureProofPassed(proof,next),false,key);
  }
});

test('independent Python preserves the historical profiles and rejects incomplete new Host or image identities',()=>{
  const source=String.raw`import copy,importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);p=d['plan'];proof=d['proof']
assert h.JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF==d['source'] and h.JAPAN_CHASSIS_RELIABILITY_REVIEWED_FILES==d['rows']
assert h.japan_chassis_reliability_binding_ready() and h.japan_chassis_reliability_plan(p)
assert h.selection_social_preview_family_source_proof_passed(d['source'],p)
assert h.selection_social_preview_fixture_proof_passed(proof,p)
for prefix in ('entry','usability'):
 old=d[prefix+'Plan'];old_source=d[prefix+'Source'];old_proof=d[prefix+'Proof']
 assert h.selection_social_preview_family_source_proof_passed(old_source,old)
 assert h.selection_social_preview_fixture_proof_passed(old_proof,old)
 assert not h.japan_chassis_reliability_identity(old)
minimal={key:value for key,value in p.items() if key!='runtimeFiles'}
assert h.selection_social_preview_family_host_plan(minimal)
assert not h.japan_chassis_reliability_plan(minimal)
assert not h.selection_social_preview_family_source_proof_passed(d['source'],minimal)
for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime','acceptancePolicy','countAcceptance','codeScope'):
 bad={**p,key:'changed'}
 assert not h.japan_chassis_reliability_plan(bad) and not h.selection_social_preview_family_host_plan(bad)
 assert not h.selection_social_preview_family_source_proof_passed(d['source'],bad)
for files in (None,[],[0],p['runtimeFiles'][:-1],p['runtimeFiles']+[p['runtimeFiles'][0]],p['runtimeFiles']+['unreviewed.ts']):
 bad={**p,'runtimeFiles':files}
 assert not h.selection_social_preview_family_host_plan(bad)
 assert not h.selection_social_preview_family_source_proof_passed(d['source'],bad)
for name in proof['reports']:
 bad=copy.deepcopy(proof);del bad['reports'][name];assert not h.selection_social_preview_fixture_proof_passed(bad,p)
for key,value in [('caseCount',11),('caseCount',True),('screenshotCount',3),('bytes',0),('sha256',''),('screenshotManifestSha256','')]:
 bad=copy.deepcopy(proof);bad['reports']['chassisReliability'][key]=value;assert not h.selection_social_preview_fixture_proof_passed(bad,p)
for key in d['source']:
 bad=dict(d['source']);bad[key]=None;assert not h.japan_chassis_reliability_source_proof_passed(bad,p)
print('exact chassis source and historical nine/ten report contracts verified')`;
  const result=spawnSync('python3',['-I','-B','-c',source,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],{
    input:JSON.stringify({plan:japanChassisReliabilityPlan(),proof:japanChassisReliabilityFixtureProof(),
      source:scope.JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF,rows:scope.JAPAN_CHASSIS_RELIABILITY_REVIEWED_FILES,
      entryPlan:selectionEntryPlan(),entrySource:family.SELECTION_ENTRY_EXACT_SOURCE_PROOF,entryProof:selectionEntryFixtureProof(),
      usabilityPlan:selectionUsabilityPlan(),usabilitySource:family.SELECTION_USABILITY_EXACT_SOURCE_PROOF,usabilityProof:selectionUsabilityFixtureProof()}),
    encoding:'utf8',timeout:15000});
  assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/historical nine\/ten report contracts verified/);
});

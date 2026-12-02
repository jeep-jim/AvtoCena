import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as scope from '../scripts/catalog-next/japan-chassis-fixture-compatibility-code-scope.mjs';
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
import {japanChassisFixtureCompatibilityPlan,japanChassisFixtureCompatibilityFixtureProof,japanChassisFixtureCompatibilityBrowserReport}
  from './helpers/japan-chassis-fixture-compatibility-fixture.mjs';
import {writeChassisReliabilityAggregateFixture} from './helpers/japan-chassis-reliability-aggregate-fixture.mjs';

test('fixture compatibility admits only its native cumulative tuple and preserves c07/4aa and all 17 policy values',async()=>{
  const next=japanChassisFixtureCompatibilityPlan(),old=japanChassisReliabilityPlan(),uninstalled=japanChassisSourceRecoveryPlan(),entry=selectionEntryPlan();
  assert.equal(scope.japanChassisFixtureCompatibilityBindingReady(),true,'unbound source must never pass native CI');
  assert.equal(next.retainedRuntime,entry.runtimeSha);
  assert.notEqual(next.retainedRuntime,old.runtimeSha,'the rolled-back candidate is not an accepted predecessor');
  assert.notEqual(next.retainedRuntime,uninstalled.runtimeSha,'the failed-CI candidate is not an accepted predecessor');
  assert.equal(scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS.length,19);
  assert.deepEqual(scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS,[...recovery.JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS,'tests/ajes-catalog-progressive.test.ts'].sort());
  for(const oldRow of recovery.JAPAN_CHASSIS_SOURCE_RECOVERY_REVIEWED_FILES)
    assert.deepEqual(scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REVIEWED_FILES.find(row=>row.path===oldRow.path),oldRow,'all eighteen prior before/after source bindings stay exact');
  assert.equal(scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE,'sha256:00f48577c52c64a707b49b574e127e1eabf755bc1ebaee117a431c0bb026e23b');
  assert.equal(hash(JSON.stringify(scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REVIEWED_FILES)),scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF.manifestSha256);
  for(const required of historical.JAPAN_CHASSIS_RELIABILITY_REQUIRED_PATHS)
    assert(scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS.includes(required),required);
  for(const required of ['apps/web/lib/catalog/ajes-chassis-parser.ts','apps/web/lib/catalog/ajes-client.ts',
    'apps/web/lib/catalog/ajes-read-receipt.ts','apps/web/lib/catalog/ajes-request-diagnostic.ts','tests/japan-chassis-parser.test.ts'])
    assert(scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS.includes(required),required);
  assert.equal(scope.isJapanChassisFixtureCompatibilityProfile(next),true);
  assert.equal(scope.isJapanChassisFixtureCompatibilityProfile(old),false);
  assert.equal(scope.isJapanChassisFixtureCompatibilityProfile(uninstalled),false);
  assert.equal(recovery.isJapanChassisSourceRecoveryProfile(uninstalled),true);
  assert.equal(recovery.isJapanChassisSourceRecoveryProfile(next),false);
  assert.equal(historical.isJapanChassisReliabilityProfile(old),true);
  assert.equal(historical.isJapanChassisReliabilityProfile(next),false);
  assert.equal(hash(await fs.readFile(new URL('../scripts/catalog-next/japan-chassis-reliability-code-scope.mjs',import.meta.url))),
    'd60b9756d209b5a1eeb3da557a8e8976dcb6799c06ee6b56b026eb8802541ec5');
  assert.equal(hash(await fs.readFile(new URL('../scripts/catalog-next/japan-chassis-source-recovery-code-scope.mjs',import.meta.url))),
    '4ccb5f2bfdd17d7733ba2939f175dcad0743ae8681f7ab2b93a200881b79b00f');
  const policies=Object.keys(gates).filter(name=>name.endsWith('Required'));
  assert.equal(policies.length,17);
  for(const plan of [selectionUsabilityPlan(),entry,old,uninstalled,next])for(const name of policies)
    assert.equal(gates[name](plan),!['japanExactCountRequired','japanSourceBoundedIncrementalRequired'].includes(name),name);
  for(const plan of [old,uninstalled,next])assert.equal(family.isJapanChassisReliabilityFamilyProfile(plan),true);
  assert.equal(family.isJapanChassisReliabilityFamilyProfile(entry),false);
  assert.deepEqual(gates.japanStabilityCompatibilityPaths(next),
    [...new Set([...gates.japanStabilityCompatibilityPaths(entry),...scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS])].sort());
  assert.equal(family.selectionSocialPreviewFamilySourceProofPassed(scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF,next),true);
  assert.equal(family.selectionSocialPreviewFamilySourceProofPassed(historical.JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF,old),true);
  assert.equal(family.selectionSocialPreviewFamilySourceProofPassed(historical.JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF,next),false);
  assert.equal(family.selectionSocialPreviewFamilySourceProofPassed(recovery.JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF,uninstalled),true);
  assert.equal(family.selectionSocialPreviewFamilySourceProofPassed(recovery.JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF,next),false);
});

test('wrong source tuples, c07/4aa predecessors and missing parser/loader/diagnostic/fixture paths cannot fall back to historical gates',async()=>{
  let reads=0;const git=async()=>{reads++;throw Error('unexpected Git access');};
  const mutations=[p=>p.runtimeSha='a'.repeat(40),p=>p.runtimeSha=japanChassisReliabilityPlan().runtimeSha,
    p=>p.runtimeSha=japanChassisSourceRecoveryPlan().runtimeSha,
    p=>p.retainedRuntime=japanChassisSourceRecoveryPlan().runtimeSha,
    p=>p.runtimeTree='b'.repeat(40),p=>p.runtimeDiffSha256='c'.repeat(64),
    p=>p.retainedRuntime=japanChassisReliabilityPlan().runtimeSha,p=>p.retainedRuntime=family.SELECTION_ENTRY_RETAINED_RUNTIME,
    p=>delete p.runtimeFiles,p=>p.runtimeFiles=[],p=>p.runtimeFiles.push(p.runtimeFiles[0]),
    p=>p.runtimeFiles.push('packages/engine/unreviewed.ts'),p=>p.acceptancePolicy='changed',p=>delete p.countAcceptance,
    p=>p.codeScope='changed',...scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS.map(name=>p=>p.runtimeFiles=p.runtimeFiles.filter(row=>row!==name))];
  for(const change of mutations){
    const plan=japanChassisFixtureCompatibilityPlan();change(plan);
    assert.equal(scope.isJapanChassisFixtureCompatibilityProfile(plan),false);
    assert.equal(family.isJapanChassisReliabilityFamilyProfile(plan),false);
    assert.equal(family.isSelectionSocialPreviewFamilyProfile(plan),false);
    assert.equal(gates.isExactJapanStabilityScope(plan),false);
    await assert.rejects(scope.verifyJapanChassisFixtureCompatibilityReviewedSource({git,plan}),/reviewed_release/);
  }
  assert.equal(reads,0);
  for(const key of Object.keys(scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF)){
    const proof={...scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF};delete proof[key];
    assert.equal(scope.japanChassisFixtureCompatibilitySourceProofPassed(proof,japanChassisFixtureCompatibilityPlan()),false,key);
  }
  assert.equal(scope.japanChassisFixtureCompatibilitySourceProofPassed({...scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF,extra:true},japanChassisFixtureCompatibilityPlan()),false);
  await assert.rejects(scope.verifyJapanChassisFixtureCompatibilityReviewedSource({plan:japanChassisFixtureCompatibilityPlan(),git:async()=>''}),/regular_file/);
});

test('fixture-compatible successor keeps exactly all eleven existing reports and their sealed browser requirements',()=>{
  const next=japanChassisFixtureCompatibilityPlan(),proof=japanChassisFixtureCompatibilityFixtureProof();
  for(const [plan,fixture,counts]of [
    [selectionUsabilityPlan(),selectionUsabilityFixtureProof(),[9,60,69]],
    [selectionEntryPlan(),selectionEntryFixtureProof(),[10,70,73]],
    [japanChassisReliabilityPlan(),japanChassisReliabilityFixtureProof(),[11,82,77]],
    [japanChassisSourceRecoveryPlan(),japanChassisSourceRecoveryFixtureProof(),[11,82,77]],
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
  const browser=japanChassisFixtureCompatibilityBrowserReport();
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
assert h.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF==d['source'] and h.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REVIEWED_FILES==d['rows']
assert h.japan_chassis_fixture_compatibility_binding_ready() and h.japan_chassis_fixture_compatibility_plan(p)
assert h.selection_social_preview_family_source_proof_passed(d['source'],p)
assert h.selection_social_preview_fixture_proof_passed(proof,p)
for old in d['historical']:
 assert h.selection_social_preview_family_source_proof_passed(old['source'],old['plan'])
 assert h.selection_social_preview_fixture_proof_passed(old['proof'],old['plan'])
 assert not h.japan_chassis_fixture_compatibility_identity(old['plan'])
assert h.japan_chassis_reliability_plan(d['historical'][-2]['plan'])
assert h.japan_chassis_source_recovery_plan(d['historical'][-1]['plan'])
assert h.JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF==d['historical'][-1]['source']
minimal={key:value for key,value in p.items() if key!='runtimeFiles'}
assert h.selection_social_preview_family_host_plan(minimal)
assert not h.japan_chassis_fixture_compatibility_plan(minimal)
assert not h.selection_social_preview_family_source_proof_passed(d['source'],minimal)
for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime','acceptancePolicy','countAcceptance','codeScope'):
 bad={**p,key:'changed'}
 assert not h.japan_chassis_fixture_compatibility_plan(bad) and not h.selection_social_preview_family_host_plan(bad)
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
 bad=dict(d['source']);bad[key]=None;assert not h.japan_chassis_fixture_compatibility_source_proof_passed(bad,p)
print('exact fixture-compatible tuple, historical c07/4aa and all eleven reports verified')`;
  const result=spawnSync('python3',['-I','-B','-c',source,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],{
    input:JSON.stringify({plan:japanChassisFixtureCompatibilityPlan(),proof:japanChassisFixtureCompatibilityFixtureProof(),
      source:scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF,rows:scope.JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REVIEWED_FILES,
      historical:[{plan:selectionUsabilityPlan(),source:family.SELECTION_USABILITY_EXACT_SOURCE_PROOF,proof:selectionUsabilityFixtureProof()},
        {plan:selectionEntryPlan(),source:family.SELECTION_ENTRY_EXACT_SOURCE_PROOF,proof:selectionEntryFixtureProof()},
        {plan:japanChassisReliabilityPlan(),source:historical.JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF,proof:japanChassisReliabilityFixtureProof()},
        {plan:japanChassisSourceRecoveryPlan(),source:recovery.JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF,proof:japanChassisSourceRecoveryFixtureProof()}]}),
    encoding:'utf8',timeout:15000});
  assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/historical c07\/4aa and all eleven reports verified/);
});

test('actual aggregate reader seals eleven on-disk reports for the new tuple and rejects changed PNG bytes',async t=>{
  const runtimeRoot=await fs.mkdtemp(path.join(os.tmpdir(),'chassis-recovery-reader-'));
  t.after(()=>fs.rm(runtimeRoot,{recursive:true,force:true}));
  const plan=japanChassisFixtureCompatibilityPlan(),fixture=await writeChassisReliabilityAggregateFixture(runtimeRoot,plan);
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

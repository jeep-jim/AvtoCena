import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as scope from '../scripts/catalog-next/selection-usability-code-scope.mjs';
import * as gates from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {checkedStaffSelectionEntryFixture} from '../scripts/catalog-next/selection-usability-browser.mjs';
import {selectionSocialPreviewFixtureProofPassed} from '../scripts/catalog-next/selection-social-preview-browser.mjs';
import {selectionUsabilityPlan,selectionEntryPlan,selectionUsabilityFixtureProof,selectionEntryFixtureProof,
  staffSelectionEntryReport,selectionEntryHash as hash} from './helpers/selection-entry-fixture.mjs';
const copy=value=>structuredClone(value);

test('staff entry is an exact additive successor with every historical policy and pricing path retained',()=>{
  const old=selectionUsabilityPlan(),next=selectionEntryPlan();
  assert.equal(scope.selectionEntryBindingReady(),true,'native source and accepted predecessor image must be bound');
  assert.equal(scope.SELECTION_ENTRY_RETAINED_RUNTIME,'1fb5f54ff219af88c59ef3bef20f40825fd2ec56');
  assert.equal(scope.SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha,scope.SELECTION_ENTRY_RETAINED_RUNTIME);
  assert.equal(scope.SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeTree,'13149934c8ed78f578afa9c271c8eb773e14d491');
  assert.equal(scope.SELECTION_USABILITY_EXACT_SOURCE_PROOF.manifestSha256,'3a3f5c8fec5d592bbf2f2b62079f42bff7ed78206d35a1f8ac7028198e1af68a');
  assert.equal(hash(JSON.stringify(scope.SELECTION_USABILITY_REVIEWED_FILES)),scope.SELECTION_USABILITY_EXACT_SOURCE_PROOF.manifestSha256);
  assert.equal(hash(JSON.stringify(scope.SELECTION_ENTRY_REVIEWED_FILES)),scope.SELECTION_ENTRY_EXACT_SOURCE_PROOF.manifestSha256);
  assert.equal(scope.isSelectionUsabilityProfile(old),true);
  assert.equal(scope.isSelectionUsabilityProfile(next),false);
  assert.equal(scope.isSelectionEntryProfile(old),false);
  assert.equal(scope.isSelectionEntryProfile(next),true);
  for(const p of [old,next])assert.equal(scope.isSelectionUsabilityFamilyProfile(p),true);
  const names=Object.keys(gates).filter(name=>name.endsWith('Required'));assert.equal(names.length,17);
  for(const name of names){
    assert.equal(gates[name](old),!['japanExactCountRequired','japanSourceBoundedIncrementalRequired'].includes(name),name);
    assert.equal(gates[name](next),gates[name](old),name);
  }
  assert.deepEqual(gates.japanStabilityCompatibilityPaths(next),
    [...new Set([...gates.japanStabilityCompatibilityPaths(old),...scope.SELECTION_ENTRY_CODE_PATHS])].sort());
  assert.equal(scope.selectionSocialPreviewFamilySourceProofPassed(scope.SELECTION_USABILITY_EXACT_SOURCE_PROOF,old),true);
  assert.equal(scope.selectionSocialPreviewFamilySourceProofPassed(scope.SELECTION_ENTRY_EXACT_SOURCE_PROOF,next),true);
  assert.equal(scope.selectionSocialPreviewFamilySourceProofPassed(scope.SELECTION_USABILITY_EXACT_SOURCE_PROOF,next),false);
  assert.equal(scope.selectionSocialPreviewFamilySourceProofPassed(scope.SELECTION_ENTRY_EXACT_SOURCE_PROOF,old),false);
});

test('near tuples, old predecessors, incomplete files and policy fallbacks never admit staff entry or touch Git',async()=>{
  let calls=0;const git=async()=>{calls++;throw Error('unexpected Git access');};
  for(const edit of [p=>p.runtimeSha='a'.repeat(40),p=>p.runtimeTree='b'.repeat(40),p=>p.runtimeDiffSha256='c'.repeat(64),
    p=>p.retainedRuntime=scope.SELECTION_USABILITY_RETAINED_RUNTIME,p=>p.runtimeFiles=[],p=>p.runtimeFiles.pop(),
    p=>p.runtimeFiles.push(p.runtimeFiles[0]),p=>p.runtimeFiles.push('packages/engine/unreviewed.ts'),
    p=>p.acceptancePolicy='changed',p=>delete p.countAcceptance,p=>p.codeScope='changed']){
    const p=selectionEntryPlan();edit(p);
    assert.equal(scope.isSelectionEntryProfile(p),false);
    assert.equal(scope.isSelectionUsabilityFamilyProfile(p),false);
    assert.equal(scope.isSelectionSocialPreviewFamilyProfile(p),false);
    assert.equal(gates.isExactJapanStabilityScope(p),false);
    await assert.rejects(scope.verifySelectionEntryReviewedSource({git,plan:p}),/reviewed_release/);
  }
  assert.equal(calls,0);
  for(const key of Object.keys(scope.SELECTION_ENTRY_EXACT_SOURCE_PROOF))
    assert.equal(scope.selectionEntrySourceProofPassed({...scope.SELECTION_ENTRY_EXACT_SOURCE_PROOF,[key]:undefined},selectionEntryPlan()),false,key);
  assert.equal(scope.selectionEntrySourceProofPassed({...scope.SELECTION_ENTRY_EXACT_SOURCE_PROOF,extra:true},selectionEntryPlan()),false);
});

test('old 1fb5 requires exactly nine reports while staff entry requires all ten sealed reports',()=>{
  const old=selectionUsabilityPlan(),next=selectionEntryPlan();
  assert.equal(selectionSocialPreviewFixtureProofPassed(selectionUsabilityFixtureProof(),old),true);
  assert.equal(selectionSocialPreviewFixtureProofPassed(selectionEntryFixtureProof(),next),true);
  assert.equal(selectionSocialPreviewFixtureProofPassed(selectionEntryFixtureProof(old),old),false);
  assert.equal(selectionSocialPreviewFixtureProofPassed(selectionUsabilityFixtureProof(next),next),false);
  for(const [proof,counts]of [[selectionUsabilityFixtureProof(),[9,60,69]],[selectionEntryFixtureProof(),[10,70,73]]]){
    assert.deepEqual([Object.keys(proof.reports).length,Object.values(proof.reports).reduce((n,r)=>n+r.caseCount,0),
      Object.values(proof.reports).reduce((n,r)=>n+r.screenshotCount,0)],counts);
  }
  for(const name of Object.keys(selectionEntryFixtureProof().reports)){
    const p=selectionEntryFixtureProof();delete p.reports[name];assert.equal(selectionSocialPreviewFixtureProofPassed(p,next),false,name);
  }
  for(const edit of [p=>p.reports.staffEntry.contract='selection-navigation-browser-v1',p=>p.reports.staffEntry.caseCount=9,
    p=>p.reports.staffEntry.screenshotCount=3,p=>p.reports.staffEntry.bytes=0,p=>p.reports.staffEntry.sha256='',
    p=>p.reports.staffEntry.screenshotManifestSha256='',p=>p.runtimeSha=old.runtimeSha,p=>p.offlineFixtures=false]){
    const p=selectionEntryFixtureProof();edit(p);assert.equal(selectionSocialPreviewFixtureProofPassed(p,next),false);
  }
});

test('staff entry requires actual staff paths, native history propagation, both widths and permission absence',()=>{
  const p=selectionEntryPlan(),report=staffSelectionEntryReport();
  assert.equal(checkedStaffSelectionEntryFixture(report,p),report);
  assert.throws(()=>checkedStaffSelectionEntryFixture(staffSelectionEntryReport(selectionUsabilityPlan()),selectionUsabilityPlan()));
  for(const width of [390,1440])for(const role of ['owner','manager']){
    const checks=report.cases.find(row=>row.id===role+'-same-page-'+width).checks;
    for(const key of ['catalogAnchoredWithoutBottomClamp','sameHashReentryAnchored','nativeHistoryStateRetained',
      'searchParamsObservedByDealerLink','ownDealerEventOnly','draftTitleAndTextRetained'])assert.equal(checks[key],true,key);
  }
  for(const [index,row]of report.cases.entries())for(const key of Object.keys(row.checks))for(const value of [false,undefined,'true']){
    const bad=staffSelectionEntryReport();if(value===undefined)delete bad.cases[index].checks[key];else bad.cases[index].checks[key]=value;
    assert.throws(()=>checkedStaffSelectionEntryFixture(bad,p),undefined,row.id+':'+key);
  }
  for(const edit of [r=>r.cases.pop(),r=>r.cases[1]=copy(r.cases[0]),r=>r.cases[0].width=1440,
    r=>r.cases[0].checks.extra=true,r=>r.source.runtimeSha='a'.repeat(40),r=>r.source.runtimeTreeSha='b'.repeat(40),
    r=>r.workingTreeClean=false,r=>r.routerTransport='live',r=>r.authTransport='owner-only',r=>r.liveProductionTested=true,
    r=>r.pageErrors.push('error'),r=>r.externalRequests.push('external'),r=>r.finishedAt='invalid',r=>r.extra=true,
    r=>r.screenshots.pop(),r=>r.screenshots[1]=copy(r.screenshots[0]),r=>r.screenshots[0].path='../outside.png',
    r=>r.screenshots[0].height=900,r=>r.screenshots[0].width=1200,r=>r.screenshots[0].bytes=0,r=>r.screenshots[0].sha256='']){
    const bad=staffSelectionEntryReport();edit(bad);assert.throws(()=>checkedStaffSelectionEntryFixture(bad,p));
  }
});

test('independent Python preserves old nine-report admission and strictly binds successor identity/files/ten reports',()=>{
  const script=String.raw`import copy,importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);p=d['plan'];proof=d['proof'];old=d['oldPlan']
assert h.SELECTION_ENTRY_EXACT_SOURCE_PROOF==d['source'] and h.SELECTION_ENTRY_REVIEWED_FILES==d['rows']
assert h.selection_entry_binding_ready() and h.selection_entry_plan(p)
assert h.selection_social_preview_family_source_proof_passed(d['source'],p)
assert h.selection_social_preview_fixture_proof_passed(proof,p)
assert h.selection_usability_plan(old) and not h.selection_entry_plan(old)
assert h.selection_social_preview_family_source_proof_passed(d['oldSource'],old)
assert h.selection_social_preview_fixture_proof_passed(d['oldProof'],old)
assert not h.selection_social_preview_fixture_proof_passed({**proof,'runtimeSha':old['runtimeSha'],'runtimeTree':old['runtimeTree']},old)
minimal={key:value for key,value in p.items() if key!='runtimeFiles'}
assert h.selection_social_preview_family_host_plan(minimal)
assert not h.selection_entry_plan(minimal)
assert not h.selection_social_preview_family_source_proof_passed(d['source'],minimal)
for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime','acceptancePolicy','countAcceptance','codeScope'):
 bad=dict(p);bad[key]='changed'
 assert not h.selection_entry_plan(bad) and not h.selection_social_preview_family_host_plan(bad)
 assert not h.selection_social_preview_family_source_proof_passed(d['source'],bad)
for files in (None,[],[0],p['runtimeFiles'][:-1],p['runtimeFiles']+[p['runtimeFiles'][0]],p['runtimeFiles']+['unreviewed.ts']):
 bad={**p,'runtimeFiles':files}
 assert not h.selection_social_preview_family_host_plan(bad)
 assert not h.selection_social_preview_family_source_proof_passed(d['source'],bad)
for name in proof['reports']:
 bad=copy.deepcopy(proof);del bad['reports'][name];assert not h.selection_social_preview_fixture_proof_passed(bad,p)
for key,value in [('caseCount',9),('caseCount',True),('screenshotCount',3),('bytes',0),('sha256',''),('screenshotManifestSha256','')]:
 bad=copy.deepcopy(proof);bad['reports']['staffEntry'][key]=value;assert not h.selection_social_preview_fixture_proof_passed(bad,p)
for key in d['source']:
 bad=dict(d['source']);bad[key]=None;assert not h.selection_entry_source_proof_passed(bad,p)
print('exact successor and immutable nine-report predecessor verified')`;
  const result=spawnSync('python3',['-I','-B','-c',script,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],{
    input:JSON.stringify({plan:selectionEntryPlan(),proof:selectionEntryFixtureProof(),source:scope.SELECTION_ENTRY_EXACT_SOURCE_PROOF,
      rows:scope.SELECTION_ENTRY_REVIEWED_FILES,oldPlan:selectionUsabilityPlan(),oldProof:selectionUsabilityFixtureProof(),
      oldSource:scope.SELECTION_USABILITY_EXACT_SOURCE_PROOF}),encoding:'utf8',timeout:15000});
  assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/immutable nine-report predecessor verified/);
});

test('the frozen live observers and daily/pricing authorities stay byte-identical',()=>{
  for(const [file,digest]of [
    ['scripts/catalog-next/japan-mini-related-count-live.mjs','abd5882a0186524a8182da4bff74f7df9d744cc143670bed4886c3ef7655875e'],
    ['scripts/catalog-next/selection-usability-live.mjs','d4206ee53fc27b7c256ce0edf4a064307c719d95e205222b3dc16cf2a96d5772'],
    ['scripts/catalog-next/sharing-restoration-code-scope.mjs','739e533794a5a704b5def82b5a7f8fcb20acb4b9478c7cf9816a4ad0d1c8cea8'],
    ['.github/operations/catalog-next/china-serving-plan.json','26e993646f565e9f9dc86248d0689272024e1c845e26f3c6b83941844a60b56c'],
    ['.github/operations/catalog-next/china-plan.json','06b9c5ce7d6c51c15eca61aeb10c24278d0870bf50420bd75e94270b412c2409'],
  ])assert.equal(hash(readFileSync(new URL('../'+file,import.meta.url))),digest,file);
});

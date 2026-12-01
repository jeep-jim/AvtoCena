import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as gates from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import * as scope from '../scripts/catalog-next/selection-sharing-compatibility-code-scope.mjs';
import * as old from '../scripts/catalog-next/selection-social-preview-code-scope.mjs';
import {selectionSocialPreviewFixtureProofPassed} from '../scripts/catalog-next/selection-social-preview-browser.mjs';
import {selectionPreviewPlan,selectionPreviewFixtureProof} from './helpers/selection-social-preview-fixture.mjs';
import {selectionCompatibilityPlan,selectionCompatibilityFixtureProof} from './helpers/selection-sharing-compatibility-fixture.mjs';
const root=new URL('../',import.meta.url),hash=value=>createHash('sha256').update(value).digest('hex');

test('sharing compatibility preserves immutable R2 source and the accepted pricing/daily plans',async()=>{
  for(const [file,digest] of [
    ['scripts/catalog-next/selection-social-preview-code-scope.mjs','17c9560f3e3f755c306f6bafd5ca0b7ca8ed091ff2f4ea490bb76d811659b431'],
    ['.github/operations/catalog-next/china-serving-plan.json','26e993646f565e9f9dc86248d0689272024e1c845e26f3c6b83941844a60b56c'],
    ['.github/operations/catalog-next/china-plan.json','06b9c5ce7d6c51c15eca61aeb10c24278d0870bf50420bd75e94270b412c2409'],
  ])assert.equal(hash(await fs.readFile(new URL(file,root))),digest,file);
  assert(old.isSelectionSocialPreviewProfile(selectionPreviewPlan()));
  assert.equal(scope.SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME,old.SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF.runtimeSha);
  assert.equal(scope.SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE,
    'sha256:ab2de51d116da6a8a09b4fa2fdc8e3b284d7ab17e5a6ae004911ed3d2ac0cc64');
  assert.equal(scope.isSelectionSharingCompatibilityProfile(selectionPreviewPlan()),false);
  assert(scope.isSelectionSocialPreviewFamilyProfile(selectionPreviewPlan()));
  assert(scope.selectionSocialPreviewFamilySourceProofPassed(old.SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF,selectionPreviewPlan()));
});

test('exact successor inherits all seventeen R2 requirements and pricing compatibility without broader path grants',()=>{
  const plan=selectionCompatibilityPlan(),retained=selectionPreviewPlan();
  assert(scope.selectionSharingCompatibilityBindingReady(),'exact reviewed successor must be frozen before admission');
  assert(gates.isExactJapanStabilityScope(plan));
  const names=Object.keys(gates).filter(name=>name.endsWith('Required'));assert.equal(names.length,17);
  for(const name of names)assert.equal(gates[name](plan),gates[name](retained),name);
  const compatibility=gates.japanStabilityCompatibilityPaths(plan);
  assert.deepEqual(compatibility,[...new Set([...gates.japanStabilityCompatibilityPaths(retained),...plan.runtimeFiles])].sort());
  assert.equal(hash(JSON.stringify(scope.SELECTION_SHARING_COMPATIBILITY_REVIEWED_FILES)),
    scope.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF.manifestSha256);
  assert(scope.selectionSocialPreviewFamilySourceProofPassed(scope.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF,plan));
  assert.equal(old.isSelectionSocialPreviewProfile(plan),false);
  assert.equal(scope.selectionSocialPreviewFamilySourceProofPassed(old.SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF,plan),false);
});

test('unbound, changed, duplicate and unreviewed successor identities cannot reach Git source verification',async()=>{
  let calls=0;const git=async()=>{calls++;throw Error('unexpected Git');};
  for(const change of [p=>p.runtimeSha=null,p=>p.runtimeSha='a'.repeat(40),p=>p.runtimeTree='b'.repeat(40),
    p=>p.runtimeDiffSha256='c'.repeat(64),p=>p.retainedRuntime=old.SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME,
    p=>p.runtimeFiles=[],p=>p.runtimeFiles.push(p.runtimeFiles[0]),p=>p.runtimeFiles.push('packages/engine/index.ts'),
    p=>p.acceptancePolicy='changed',p=>delete p.countAcceptance]){
    const plan=selectionCompatibilityPlan();change(plan);
    assert.equal(scope.isSelectionSharingCompatibilityProfile(plan),false);
    assert.equal(gates.isExactJapanStabilityScope(plan),false);
    await assert.rejects(scope.verifySelectionSharingCompatibilityReviewedSource({git,plan}),/reviewed_release/);
  }
  assert.equal(calls,0);
  for(const key of Object.keys(scope.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF))
    assert.equal(scope.selectionSharingCompatibilitySourceProofPassed(
      {...scope.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF,[key]:undefined},selectionCompatibilityPlan()),false,key);
});

test('six reports remain mandatory, old eight-case receipts stay valid only for R2, and delivery claims remain absent',()=>{
  const plan=selectionCompatibilityPlan(),proof=selectionCompatibilityFixtureProof();
  assert(selectionSocialPreviewFixtureProofPassed(proof,plan));
  assert(selectionSocialPreviewFixtureProofPassed(selectionPreviewFixtureProof(),selectionPreviewPlan()));
  assert.equal(selectionSocialPreviewFixtureProofPassed(selectionPreviewFixtureProof(plan),plan),false);
  assert.equal(selectionSocialPreviewFixtureProofPassed(selectionCompatibilityFixtureProof(selectionPreviewPlan()),selectionPreviewPlan()),false);
  for(const name of Object.keys(proof.reports)){
    const bad=structuredClone(proof);delete bad.reports[name];
    assert.equal(selectionSocialPreviewFixtureProofPassed(bad,plan),false,name);
  }
  for(const change of [p=>p.realMessengerDeliveryTested=true,p=>p.offlineFixtures=false,p=>p.externalRequests=1,
    p=>p.reports.social.caseCount=8,p=>p.reports.clipboard.screenshotCount=1,p=>p.runtimeSha=plan.retainedRuntime]){
    const bad=structuredClone(proof);change(bad);assert.equal(selectionSocialPreviewFixtureProofPassed(bad,plan),false);
  }
});

test('independent Python mirrors the exact successor and preserves old R2 source/fixture authority',()=>{
  const script=`import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);p=d['plan'];proof=d['proof'];old=d['retained']
assert h.selection_social_preview_source_proof_passed(h.SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF,old)
assert h.selection_social_preview_fixture_proof_passed(d['retainedProof'],old)
assert h.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF==d['source']
assert h.SELECTION_SHARING_COMPATIBILITY_REVIEWED_FILES==d['rows']
assert h.selection_sharing_compatibility_binding_ready()
assert h.selection_sharing_compatibility_source_proof_passed(d['source'],p)
assert h.selection_social_preview_family_source_proof_passed(d['source'],p)
assert h.selection_social_preview_fixture_proof_passed(proof,p)
assert not h.selection_social_preview_source_proof_passed(d['source'],p)
for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime','acceptancePolicy','countAcceptance'):
 bad=dict(p);bad[key]='changed'
 assert not h.selection_sharing_compatibility_source_proof_passed(d['source'],bad)
for files in ([],p['runtimeFiles'][:-1],p['runtimeFiles']+[p['runtimeFiles'][0]],p['runtimeFiles']+['packages/engine/index.ts']):
 bad=dict(p);bad['runtimeFiles']=files
 assert not h.selection_sharing_compatibility_source_proof_passed(d['source'],bad)
for name in proof['reports']:
 bad=json.loads(json.dumps(proof));del bad['reports'][name]
 assert not h.selection_social_preview_fixture_proof_passed(bad,p)
bad=json.loads(json.dumps(proof));bad['reports']['social']['caseCount']=8
assert not h.selection_social_preview_fixture_proof_passed(bad,p)
for key,value in [('externalRequests',False),('pageErrors',1),('offlineFixtures',False),('realMessengerDeliveryTested',True)]:
 bad=dict(proof);bad[key]=value
 assert not h.selection_social_preview_fixture_proof_passed(bad,p)
print('exact successor and historical R2 verified')`;
  const result=spawnSync('python3',['-I','-B','-c',script,fileURLToPath(new URL('scripts/catalog-next/release-host.py',root))],{
    input:JSON.stringify({plan:selectionCompatibilityPlan(),proof:selectionCompatibilityFixtureProof(),
      retained:selectionPreviewPlan(),retainedProof:selectionPreviewFixtureProof(),
      source:scope.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF,rows:scope.SELECTION_SHARING_COMPATIBILITY_REVIEWED_FILES}),
    encoding:'utf8',timeout:15000});
  assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/historical R2 verified/);
});

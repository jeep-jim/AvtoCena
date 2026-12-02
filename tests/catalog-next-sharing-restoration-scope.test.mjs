import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as gates from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import * as scope from '../scripts/catalog-next/sharing-restoration-code-scope.mjs';
import * as r4 from '../scripts/catalog-next/selection-sharing-compatibility-code-scope.mjs';
import * as r2 from '../scripts/catalog-next/selection-social-preview-code-scope.mjs';
import {selectionSocialPreviewFixtureProofPassed} from '../scripts/catalog-next/selection-social-preview-browser.mjs';
import {selectionPreviewPlan,selectionPreviewFixtureProof} from './helpers/selection-social-preview-fixture.mjs';
import {selectionCompatibilityPlan,selectionCompatibilityFixtureProof} from './helpers/selection-sharing-compatibility-fixture.mjs';
import {sharingRestorationPlan,sharingRestorationFixtureProof} from './helpers/sharing-restoration-browser-fixture.mjs';
const root=new URL('../',import.meta.url),hash=value=>createHash('sha256').update(value).digest('hex');

test('restoration leaves accepted R4 and R2 source contracts and pricing/daily plans byte-identical',async()=>{
 for(const [file,digest] of [
  ['scripts/catalog-next/selection-sharing-compatibility-code-scope.mjs','f5abee07b02b90fbe234edac781e3e9890beec85cb87be35a626dbe8d2d75acb'],
  ['scripts/catalog-next/selection-social-preview-code-scope.mjs','17c9560f3e3f755c306f6bafd5ca0b7ca8ed091ff2f4ea490bb76d811659b431'],
  ['.github/operations/catalog-next/china-serving-plan.json','26e993646f565e9f9dc86248d0689272024e1c845e26f3c6b83941844a60b56c'],
  ['.github/operations/catalog-next/china-plan.json','06b9c5ce7d6c51c15eca61aeb10c24278d0870bf50420bd75e94270b412c2409'],
 ])assert.equal(hash(await fs.readFile(new URL(file,root))),digest,file);
 assert.equal(scope.SHARING_RESTORATION_RETAINED_RUNTIME,r4.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF.runtimeSha);
 assert.equal(scope.SHARING_RESTORATION_RETAINED_IMAGE,'sha256:45f64992e507bd8dc8a87e30a12cebbf324e10253a1a580be29119d820f6d76c');
 for(const [proof,plan] of [[r4.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF,selectionCompatibilityPlan()],
  [r2.SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF,selectionPreviewPlan()]]){
  assert.equal(scope.isSharingRestorationProfile(plan),false);
  assert(scope.isSelectionSocialPreviewFamilyProfile(plan));
  assert(scope.selectionSocialPreviewFamilySourceProofPassed(proof,plan));
 }
});

test('exact restoration inherits all seventeen R4 requirements and only its reviewed additional paths',()=>{
 const plan=sharingRestorationPlan(),retained=selectionCompatibilityPlan();
 assert(scope.sharingRestorationBindingReady(),'exact restoration source must be frozen before admission');
 assert(gates.isExactJapanStabilityScope(plan));
 const names=Object.keys(gates).filter(name=>name.endsWith('Required'));assert.equal(names.length,17);
 for(const name of names)assert.equal(gates[name](plan),gates[name](retained),name);
 assert.deepEqual(gates.japanStabilityCompatibilityPaths(plan),[...new Set([...gates.japanStabilityCompatibilityPaths(retained),...plan.runtimeFiles])].sort());
 assert.equal(hash(JSON.stringify(scope.SHARING_RESTORATION_REVIEWED_FILES)),scope.SHARING_RESTORATION_EXACT_SOURCE_PROOF.manifestSha256);
 assert(scope.selectionSocialPreviewFamilySourceProofPassed(scope.SHARING_RESTORATION_EXACT_SOURCE_PROOF,plan));
 assert.equal(r4.isSelectionSharingCompatibilityProfile(plan),false);
 assert.equal(scope.selectionSocialPreviewFamilySourceProofPassed(r4.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF,plan),false);
});

test('unbound, altered and broadened restoration identities fail before any Git access',async()=>{
 let calls=0;const git=async()=>{calls++;throw Error('unexpected Git');};
 for(const change of [p=>p.runtimeSha=null,p=>p.runtimeSha='a'.repeat(40),p=>p.runtimeTree='b'.repeat(40),
  p=>p.runtimeDiffSha256='c'.repeat(64),p=>p.retainedRuntime=r4.SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME,
  p=>p.runtimeFiles=[],p=>p.runtimeFiles.push(p.runtimeFiles[0]),p=>p.runtimeFiles.push('packages/engine/index.ts'),
  p=>p.acceptancePolicy='changed',p=>delete p.countAcceptance,p=>p.codeScope='changed']){
  const plan=sharingRestorationPlan();change(plan);assert.equal(scope.isSharingRestorationProfile(plan),false);
  assert.equal(gates.isExactJapanStabilityScope(plan),false);
  await assert.rejects(scope.verifySharingRestorationReviewedSource({git,plan}),/reviewed_release/);
 }
 assert.equal(calls,0);
 for(const key of Object.keys(scope.SHARING_RESTORATION_EXACT_SOURCE_PROOF))assert.equal(scope.sharingRestorationSourceProofPassed(
  {...scope.SHARING_RESTORATION_EXACT_SOURCE_PROOF,[key]:undefined},sharingRestorationPlan()),false,key);
 assert.equal(scope.sharingRestorationSourceProofPassed({...scope.SHARING_RESTORATION_EXACT_SOURCE_PROOF,extra:true},sharingRestorationPlan()),false);
});

test('seven restoration reports cannot be substituted by accepted six-report receipts',()=>{
 const plan=sharingRestorationPlan(),proof=sharingRestorationFixtureProof();
 assert(selectionSocialPreviewFixtureProofPassed(proof,plan));
 assert(selectionSocialPreviewFixtureProofPassed(selectionCompatibilityFixtureProof(),selectionCompatibilityPlan()));
 assert(selectionSocialPreviewFixtureProofPassed(selectionPreviewFixtureProof(),selectionPreviewPlan()));
 assert.equal(selectionSocialPreviewFixtureProofPassed(selectionCompatibilityFixtureProof(plan),plan),false);
 assert.equal(selectionSocialPreviewFixtureProofPassed(sharingRestorationFixtureProof(selectionCompatibilityPlan()),selectionCompatibilityPlan()),false);
 for(const name of Object.keys(proof.reports)){
  const bad=structuredClone(proof);delete bad.reports[name];assert.equal(selectionSocialPreviewFixtureProofPassed(bad,plan),false,name);
 }
 for(const change of [p=>p.realMessengerDeliveryTested=true,p=>p.offlineFixtures=false,p=>p.externalRequests=1,
  p=>p.reports.social.contract='selection-social-preview-http-v1',p=>p.reports.social.screenshotCount=0,
  p=>p.reports.offerSharing.caseCount=7,p=>p.reports.offerSharing.screenshotCount=0,p=>p.runtimeSha=plan.retainedRuntime]){
  const bad=structuredClone(proof);change(bad);assert.equal(selectionSocialPreviewFixtureProofPassed(bad,plan),false);
 }
});

test('independent Python requires exact restoration source and seven reports while accepting unchanged historical contracts',()=>{
 const script=String.raw`import copy,importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);p=d['plan'];proof=d['proof']
for plan,source,fixture in d['old']:
 assert h.selection_social_preview_family_source_proof_passed(source,plan)
 assert h.selection_social_preview_fixture_proof_passed(fixture,plan)
assert h.SHARING_RESTORATION_EXACT_SOURCE_PROOF==d['source']
assert h.SHARING_RESTORATION_REVIEWED_FILES==d['rows']
assert h.sharing_restoration_binding_ready()
assert h.sharing_restoration_source_proof_passed(d['source'],p)
assert h.selection_social_preview_fixture_proof_passed(proof,p)
for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime','acceptancePolicy','countAcceptance','codeScope'):
 bad=dict(p);bad[key]='changed';assert not h.sharing_restoration_source_proof_passed(d['source'],bad)
for files in ([],p['runtimeFiles'][:-1],p['runtimeFiles']+[p['runtimeFiles'][0]],p['runtimeFiles']+['packages/engine/index.ts']):
 bad=dict(p);bad['runtimeFiles']=files;assert not h.sharing_restoration_source_proof_passed(d['source'],bad)
for name in proof['reports']:
 bad=copy.deepcopy(proof);del bad['reports'][name];assert not h.selection_social_preview_fixture_proof_passed(bad,p)
for name,field,value in [('social','contract','selection-social-preview-http-v1'),('social','screenshotCount',0),('offerSharing','caseCount',7),('offerSharing','screenshotCount',0),('offerSharing','caseCount',True)]:
 bad=copy.deepcopy(proof);bad['reports'][name][field]=value;assert not h.selection_social_preview_fixture_proof_passed(bad,p)
for key,value in [('externalRequests',False),('pageErrors',1),('offlineFixtures',False),('realMessengerDeliveryTested',True)]:
 bad=dict(proof);bad[key]=value;assert not h.selection_social_preview_fixture_proof_passed(bad,p)
print('exact restoration and historical R4/R2 verified')`;
 const result=spawnSync('python3',['-I','-B','-c',script,fileURLToPath(new URL('scripts/catalog-next/release-host.py',root))],{
  input:JSON.stringify({plan:sharingRestorationPlan(),proof:sharingRestorationFixtureProof(),
   old:[[selectionCompatibilityPlan(),r4.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF,selectionCompatibilityFixtureProof()],
    [selectionPreviewPlan(),r2.SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF,selectionPreviewFixtureProof()]],
   source:scope.SHARING_RESTORATION_EXACT_SOURCE_PROOF,rows:scope.SHARING_RESTORATION_REVIEWED_FILES}),encoding:'utf8',timeout:15000});
 assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/historical R4\/R2 verified/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as gates from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import * as scope from '../scripts/catalog-next/selection-social-preview-code-scope.mjs';
import {selectionSocialPreviewFixtureProofPassed} from '../scripts/catalog-next/selection-social-preview-browser.mjs';
import {JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF, JAPAN_MINI_RELATED_COUNT_CODE_PATHS,
  isJapanMiniRelatedCountProfile} from '../scripts/catalog-next/japan-mini-related-count-code-scope.mjs';
import {selectionPreviewPlan, selectionPreviewFixtureProof} from './helpers/selection-social-preview-fixture.mjs';
const root = new URL('../', import.meta.url);
const read = file => fs.readFile(new URL(file, root));
const hash = value => createHash('sha256').update(value).digest('hex');
const retained = {...JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF, runtimeFiles:[...JAPAN_MINI_RELATED_COUNT_CODE_PATHS],
  codeScope:'catalog-japan-stability-v1',acceptancePolicy:'japan-functional-observed-timing-v1',countAcceptance:'japan-source-count-v1'};

test('selection preview is an exact successor of accepted MINI and retains historical source, live and daily authorities', async () => {
  for (const [file, digest] of [
    ['scripts/catalog-next/japan-mini-related-count-code-scope.mjs','bf575b2b89d43c40ff2d0c65d1a3ce7b50edcec0f01a061dd73aa1bdfd06a378'],
    ['scripts/catalog-next/japan-mini-related-count-browser.mjs','2f7c57907a8da6c89bf1c7ec8e56567809dd74d6ceb654992bc4cdb27c5f66bf'],
    ['scripts/catalog-next/japan-mini-related-count-live.mjs','abd5882a0186524a8182da4bff74f7df9d744cc143670bed4886c3ef7655875e'],
    ['scripts/catalog-next/selection-city-sharing-code-scope.mjs','232355c9306ca809b9e7b86a63ada14fe031d3116135706af94ca19ab0c6b64d'],
    ['scripts/catalog-next/selection-city-sharing-browser.mjs','3aabaf29bbea51a3bbaa0948c4fd5ec621ffc283d59f0139d13a5c617085fc3b'],
    ['.github/operations/catalog-next/china-serving-plan.json','26e993646f565e9f9dc86248d0689272024e1c845e26f3c6b83941844a60b56c'],
    ['.github/operations/catalog-next/china-plan.json','06b9c5ce7d6c51c15eca61aeb10c24278d0870bf50420bd75e94270b412c2409'],
  ]) assert.equal(hash(await read(file)), digest, file);
  assert(isJapanMiniRelatedCountProfile(retained));
  assert.equal(scope.SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME, retained.runtimeSha);
  assert.equal(scope.SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME, '88a17d804fb049477d893d69d79defe70b928dd5');
  assert.equal(scope.SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE,
    'sha256:b9cac54f7dca00d2e98af0c01f60d94a294193f946ca8df30fe055575d4ec129');
  assert.equal(scope.isSelectionSocialPreviewProfile(retained), false);
});

test('selection preview keeps all seventeen admission requirements and inherited pricing compatibility', () => {
  const plan = selectionPreviewPlan();
  assert(scope.selectionSocialPreviewBindingReady(), 'final reviewed runtime binding required');
  assert(gates.isExactJapanStabilityScope(plan));
  const names = Object.keys(gates).filter(name => name.endsWith('Required'));
  assert.equal(names.length, 17);
  for (const name of names) assert.equal(gates[name](plan), gates[name](retained), name);
  const compatibility = gates.japanStabilityCompatibilityPaths(plan);
  for (const file of [...gates.japanStabilityCompatibilityPaths(retained), ...plan.runtimeFiles]) assert(compatibility.includes(file), file);
  assert(scope.selectionSocialPreviewSourceProofPassed(scope.SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, plan));
  assert.equal(hash(JSON.stringify(scope.SELECTION_SOCIAL_PREVIEW_REVIEWED_FILES)), scope.SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF.manifestSha256);
  const removed = scope.SELECTION_SOCIAL_PREVIEW_REVIEWED_FILES.find(row => row.path === 'apps/web/app/(public)/s/[token]/page.tsx');
  assert(removed && removed.beforeMode === '100644' && /^[a-f0-9]{64}$/.test(removed.beforeSha256));
  assert.equal(removed.afterMode, null); assert.equal(removed.afterSha256, null);
  assert(scope.SELECTION_SOCIAL_PREVIEW_CODE_PATHS.includes('apps/web/app/(public)/s/[token]/route.ts'));
});

test('selection preview rejects altered runtime, source proof and path grants before Git access', async () => {
  let calls = 0; const git = async () => { calls++; throw Error('unexpected Git'); };
  for (const mutate of [p=>p.runtimeSha='d'.repeat(40),p=>p.runtimeTree='e'.repeat(40),p=>p.runtimeDiffSha256='f'.repeat(64),
    p=>p.retainedRuntime=retained.retainedRuntime,p=>p.acceptancePolicy='changed',p=>delete p.countAcceptance,
    p=>p.runtimeFiles.push('packages/engine/src/index.ts'),p=>p.runtimeFiles.push(p.runtimeFiles[0]),p=>p.runtimeFiles.pop()]) {
    const bad=selectionPreviewPlan(); mutate(bad);
    assert.equal(scope.isSelectionSocialPreviewProfile(bad),false);
    assert.equal(gates.isExactJapanStabilityScope(bad),false);
    await assert.rejects(scope.verifySelectionSocialPreviewReviewedSource({git,plan:bad}),/reviewed_release/);
  }
  for (const key of Object.keys(scope.SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF))
    assert.equal(scope.selectionSocialPreviewSourceProofPassed({...scope.SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF,[key]:undefined},selectionPreviewPlan()),false,key);
  assert.equal(calls,0);
});

test('new and retained fixture reports are independently mandatory; offline proof never claims messenger delivery', () => {
  const plan=selectionPreviewPlan(), valid=selectionPreviewFixtureProof();
  assert(selectionSocialPreviewFixtureProofPassed(valid,plan));
  for (const name of Object.keys(valid.reports)) {
    const missing=selectionPreviewFixtureProof(); delete missing.reports[name];
    assert.equal(selectionSocialPreviewFixtureProofPassed(missing,plan),false,name);
  }
  for (const mutate of [p=>p.reports.social.caseCount--,p=>p.reports.clipboard.screenshotCount--,
    p=>p.reports.social.contract='dealer-selection-sharing-browser-v1',p=>p.offlineFixtures=false,
    p=>p.externalRequests=1,p=>p.externalRequests=false,p=>p.pageErrors=1,p=>p.realMessengerDeliveryTested=true,
    p=>p.runtimeSha=retained.runtimeSha,p=>p.reports.city.bytes=0,p=>p.reports.sharing.sha256='invalid',
    p=>p.reports.unreviewed=p.reports.social]) {
    const bad=selectionPreviewFixtureProof(); mutate(bad);
    assert.equal(selectionSocialPreviewFixtureProofPassed(bad,plan),false);
  }
});

test('independent Python agrees on exact source/fixture authority and retained MINI profile', () => {
  const script=`import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);p=d['plan'];proof=d['proof']
assert h.japan_mini_related_count_source_proof_passed(h.JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF,d['retained'])
assert h.selection_social_preview_binding_ready()
assert h.selection_social_preview_source_proof_passed(h.SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF,p)
assert h.selection_social_preview_fixture_proof_passed(proof,p)
for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime','countAcceptance','acceptancePolicy'):
 bad=dict(p);bad[key]='changed'
 assert not h.selection_social_preview_source_proof_passed(h.SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF,bad)
for name in proof['reports']:
 bad=json.loads(json.dumps(proof));del bad['reports'][name]
 assert not h.selection_social_preview_fixture_proof_passed(bad,p)
for key,value in [('externalRequests',False),('pageErrors',1),('offlineFixtures',False),('realMessengerDeliveryTested',True)]:
 bad=dict(proof);bad[key]=value
 assert not h.selection_social_preview_fixture_proof_passed(bad,p)
print(json.dumps({'retainedMini':True,'bound':True,'negativeCasesPassed':True}))`;
  const result=spawnSync('python3',['-I','-B','-c',script,fileURLToPath(new URL('scripts/catalog-next/release-host.py',root))],
    {input:JSON.stringify({plan:selectionPreviewPlan(),proof:selectionPreviewFixtureProof(),retained}),encoding:'utf8',timeout:15000});
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(JSON.parse(result.stdout),{retainedMini:true,bound:true,negativeCasesPassed:true});
});

test('both workflow paths bind the new fixture matrix before publication while preserving live scope and native tests', async () => {
  for (const filename of ['verify-china-photo-code.yml','catalog-next-china-photo-release.yml']) {
    const text=String(await read('.github/workflows/'+filename));
    assert(text.includes("'selection_social_preview_required=' + isSelectionSocialPreviewProfile(plan)"));
    assert(text.includes("if: steps.photo_scope.outputs.selection_social_preview_required == 'true'"));
    for (const name of ['prepared-china-detail-city','dealer-selection','japan-mini-related-count','selection-social-preview','dealer-selection-share-fallback'])
      assert(text.includes('node tests/browser/'+name+'.mjs'),name);
    assert(text.includes('node scripts/catalog-next/selection-social-preview-browser.mjs '));
    assert(text.includes('name: selection-social-preview-fixtures'));
    const steps=text.split(/\n      - /);
    const diagnostics=steps.filter(step=>step.startsWith('name: Preserve dealer-selection failure screenshots\n'));
    assert.equal(diagnostics.length,1,filename+': exactly one dealer diagnostic upload');
    const diagnostic=diagnostics[0];
    assert(diagnostic.includes("if: failure() && (steps.photo_scope.outputs.japan_mini_related_count_required == 'true' || steps.photo_scope.outputs.selection_social_preview_required == 'true')"));
    assert(diagnostic.includes('uses: actions/upload-artifact@v4'));
    assert(diagnostic.includes('name: dealer-selection-failure-screenshots'));
    assert(diagnostic.includes('path: ${{ runner.temp }}/china-serving-runtime-*/artifacts/dealer-selection/*.png'));
    assert(diagnostic.includes('if-no-files-found: ignore'));
    assert(diagnostic.includes('retention-days: 7'));
    assert.equal(diagnostic.includes('continue-on-error:'),false);
    // Dealer screenshots are diagnostics, not part of either sealed success proof.
    for(const name of ['japan-mini-related-count-fixtures','selection-social-preview-fixtures']){
      const uploads=steps.filter(step=>step.includes('\n          name: '+name+'\n'));
      assert.equal(uploads.length,1,filename+': '+name);
      assert(uploads[0].includes('/artifacts/dealer-selection/*.json'));
      assert.equal(uploads[0].includes('/artifacts/dealer-selection/*.png'),false);
    }
    for (const name of ['japan-sanctions-guide','catalog-load-more','catalog-navigation-recovery','home-count','mobile-filter-overlays',
      'sticky-catalog','catalog-sidebar-check','crm-mobile-layout','qr-gallery-preview','review-management','site-chat','cookie-notice'])
      assert(text.includes('node tests/browser/'+name+'.mjs'),name);
    if (filename.startsWith('catalog-next')) assert(text.indexOf('node scripts/catalog-next/selection-social-preview-browser.mjs ')
      < text.indexOf('name: Build the verified source and check its image roundtrip'));
  }
  const native=String(await read('scripts/catalog-next/check-photo-runtime-tests.mjs'));
  assert(native.includes('SELECTION_SOCIAL_PREVIEW_REVIEWED_FILES'));
  for (const name of ['catalog-presentation','catalog-display-identity','catalog-encyclopedia-identity-master','offer-share','short-share','short-share-browser','dealer-selection-share'])
    assert(native.includes("'tests/"+name+".test.ts'"),name);
  const daily=String(await read('scripts/catalog-next/daily-release.mjs'));
  assert(daily.includes('isJapanMiniRelatedCountProfile(servingPlan) || isSelectionSocialPreviewProfile(servingPlan)'));
  assert(daily.includes("'scripts/catalog-next/japan-mini-related-count-live.mjs'"));
  assert(daily.includes('&& !isSelectionSocialPreviewProfile(servingPlan)'));
  assert.equal(daily.includes('selection-social-preview-live.mjs'),false);
});

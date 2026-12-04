import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as scope from '../scripts/catalog-next/catalog-filter-controls-ui-code-scope.mjs';
import * as accepted from '../scripts/catalog-next/japan-detail-filter-stability-code-scope.mjs';
import * as family from '../scripts/catalog-next/selection-usability-code-scope.mjs';
import * as gates from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {runChinaCodeCycle} from '../scripts/catalog-next/code-controller.mjs';
import {selectionSocialPreviewFixtureProofPassed} from '../scripts/catalog-next/selection-social-preview-browser.mjs';
import {japanDetailFilterStabilityPlan,japanDetailFilterStabilityFixtureProof} from './helpers/japan-detail-filter-stability-fixture.mjs';
import {catalogFilterControlsUiPlan,catalogFilterControlsUiFixtureProof} from './helpers/catalog-filter-controls-ui-fixture.mjs';
import {KOREA_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/korea-local-code-scope.mjs';
const hash=raw=>createHash('sha256').update(raw).digest('hex');

test('UI controls bind eight reviewed paths and the accepted97 image while preserving all historical policy and fixture requirements',async()=>{
  const next=catalogFilterControlsUiPlan(),previous=japanDetailFilterStabilityPlan();
  assert.equal(scope.catalogFilterControlsUiBindingReady(),true,'native source binding is mandatory before required CI');
  assert.equal(scope.CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE,'sha256:214db439c58f4dd7b7ac649c408fad142adbaa23c5f2293c8f05ec0205c31227');
  assert.equal(next.retainedRuntime,previous.runtimeSha);
  assert.equal(scope.CATALOG_FILTER_CONTROLS_UI_CODE_PATHS.length,8);
  for(const name of ['tests/browser/model-suggestions.mjs','tests/browser/model-search-controls.mjs'])
    assert(scope.CATALOG_FILTER_CONTROLS_UI_REQUIRED_PATHS.includes(name));
  assert.deepEqual(scope.CATALOG_FILTER_CONTROLS_UI_REQUIRED_PATHS,scope.CATALOG_FILTER_CONTROLS_UI_CODE_PATHS);
  assert.equal(hash(JSON.stringify(scope.CATALOG_FILTER_CONTROLS_UI_REVIEWED_FILES)),scope.CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF.manifestSha256);
  assert.equal(scope.isCatalogFilterControlsUiProfile(next),true);
  assert.equal(scope.isCatalogFilterControlsUiProfile(previous),false);
  assert.equal(accepted.isJapanDetailFilterStabilityProfile(previous),true);
  assert.equal(accepted.isJapanDetailFilterStabilityProfile(next),false);
  assert.equal(hash(await fs.readFile(new URL('../scripts/catalog-next/japan-detail-filter-stability-code-scope.mjs',import.meta.url))),
    'adc3a1b39eeb01419848cd661e764d8e18c5b08174a8406b064c54dcb86f8b76');
  const policies=Object.keys(gates).filter(name=>name.endsWith('Required'));
  assert.equal(policies.length,17);
  for(const plan of [previous,next])for(const name of policies)
    assert.equal(gates[name](plan),!['japanExactCountRequired','japanSourceBoundedIncrementalRequired'].includes(name),name);
  assert.deepEqual(gates.japanStabilityCompatibilityPaths(next),
    [...new Set([...gates.japanStabilityCompatibilityPaths(previous),...scope.CATALOG_FILTER_CONTROLS_UI_CODE_PATHS])].sort());
  for(const plan of [previous,next])assert.equal(family.isCatalogFilterPersistenceFamilyProfile(plan),true);
  assert.equal(family.isJapanChassisReliabilityFamilyProfile(next),true);
  assert.equal(family.selectionSocialPreviewFamilySourceProofPassed(scope.CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF,next),true);
  assert.equal(family.selectionSocialPreviewFamilySourceProofPassed(accepted.JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF,next),false);
  const proof=catalogFilterControlsUiFixtureProof();
  assert.deepEqual(proof.reports,japanDetailFilterStabilityFixtureProof().reports);
  assert.equal(selectionSocialPreviewFixtureProofPassed(proof,next),true);
  assert.deepEqual([Object.keys(proof.reports).length,Object.values(proof.reports).reduce((n,row)=>n+row.caseCount,0),
    Object.values(proof.reports).reduce((n,row)=>n+row.screenshotCount,0)],[11,82,77]);
  for(const name of Object.keys(proof.reports)){
    const bad=structuredClone(proof);delete bad.reports[name];assert.equal(selectionSocialPreviewFixtureProofPassed(bad,next),false,name);
  }
});

test('altered UI runtime identity, source paths and policy cannot reach Git, storage, staging or recovery',async()=>{
  const forbidden=()=>assert.fail('invalid UI source must not reach a capability');
  for(const change of [p=>p.runtimeSha='a'.repeat(40),p=>p.runtimeTree='b'.repeat(40),p=>p.runtimeDiffSha256='c'.repeat(64),
    p=>p.retainedRuntime='d'.repeat(40),p=>p.codeScope='changed',p=>p.acceptancePolicy='changed',p=>delete p.countAcceptance,
    p=>p.runtimeFiles=[],p=>p.runtimeFiles.push(p.runtimeFiles[0]),p=>p.runtimeFiles.push('packages/engine/unreviewed.ts'),
    ...scope.CATALOG_FILTER_CONTROLS_UI_CODE_PATHS.map(name=>p=>p.runtimeFiles=p.runtimeFiles.filter(value=>value!==name))]){
    const plan=catalogFilterControlsUiPlan();change(plan);
    assert.equal(scope.isCatalogFilterControlsUiProfile(plan),false);
    assert.equal(gates.isExactJapanStabilityScope(plan),false);
    assert.equal(family.isCatalogFilterPersistenceFamilyProfile(plan),false);
    await assert.rejects(scope.verifyCatalogFilterControlsUiReviewedSource({plan,git:forbidden}),/reviewed_release/);
  }
  const plan=structuredClone(KOREA_LOCAL_RETAINED_SERVING_PLAN);
  const revision='a'.repeat(40);
  for(const mutation of [{runtimeTree:'e'.repeat(40)},{runtimeSha:'f'.repeat(40)}])
    await assert.rejects(runChinaCodeCycle({plan:{...plan,...mutation},imageId:'sha256:'+'f'.repeat(64),
      invocation:{version:1,sourceSha:revision},owner:{revision},storage:{assertPrivateBucket:forbidden},
      stageCodeRelease:forbidden,recoverRelease:forbidden}),/china_code_catalog_filter_controls_ui_profile/);
});

test('UI source rejects unbound retained images and non-direct runtime parents before blob reads',async()=>{
  const raw=await fs.readFile(new URL('../scripts/catalog-next/catalog-filter-controls-ui-code-scope.mjs',import.meta.url),'utf8');
  const unbound=await import('data:text/javascript;base64,'+Buffer.from(raw.replace(
    /^export const CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE = .*;$/m,
    "export const CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE = '__ACCEPTED_RELEASE97_IMAGE_REQUIRED__';")).toString('base64'));
  assert.equal(unbound.catalogFilterControlsUiBindingReady(),false);
  await assert.rejects(unbound.verifyCatalogFilterControlsUiReviewedSource({plan:catalogFilterControlsUiPlan(),git:()=>assert.fail('unbound Git')}),/reviewed_release/);
  for(const parent of ['', 'a'.repeat(40), scope.CATALOG_FILTER_CONTROLS_UI_RETAINED_RUNTIME+' '+'b'.repeat(40)]){
    let calls=0;
    await assert.rejects(scope.verifyCatalogFilterControlsUiReviewedSource({plan:catalogFilterControlsUiPlan(),git:async args=>{
      assert.deepEqual(args,['rev-list','--parents','-n','1',scope.CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF.runtimeSha]);
      calls++;return scope.CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF.runtimeSha+' '+parent;
    }}),/direct_parent/);
    assert.equal(calls,1);
  }
});

test('independent Python preserves old7362 and requires the same exact UI source, full file list and retained image',()=>{
  const source=String.raw`import copy,importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);p=d['plan'];proof=d['fixture'];old=d['previous']
assert h.CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF==d['source'] and h.CATALOG_FILTER_CONTROLS_UI_REVIEWED_FILES==d['rows']
assert h.CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE==d['retainedImage']
assert h.catalog_filter_controls_ui_binding_ready() and h.catalog_filter_controls_ui_plan(p)
assert h.selection_social_preview_family_source_proof_passed(d['source'],p)
assert h.selection_social_preview_fixture_proof_passed(proof,p)
assert h.japan_detail_filter_stability_plan(old['plan']) and h.selection_social_preview_fixture_proof_passed(old['fixture'],old['plan'])
assert h.selection_social_preview_family_source_proof_passed(old['source'],old['plan'])
assert not h.selection_social_preview_family_source_proof_passed(old['source'],p)
minimal={k:v for k,v in p.items() if k!='runtimeFiles'}
assert h.selection_social_preview_family_host_plan(minimal) and not h.catalog_filter_controls_ui_plan(minimal)
for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime','acceptancePolicy','countAcceptance','codeScope'):
 bad={**p,key:'changed'};assert not h.catalog_filter_controls_ui_plan(bad) and not h.selection_social_preview_family_host_plan(bad)
for files in (None,[],[0],p['runtimeFiles']+[p['runtimeFiles'][0]],p['runtimeFiles']+['unreviewed.ts'],*([name for name in p['runtimeFiles'] if name!=removed] for removed in p['runtimeFiles'])):
 bad={**p,'runtimeFiles':files};assert not h.selection_social_preview_family_host_plan(bad)
for name in proof['reports']:
 bad=copy.deepcopy(proof);del bad['reports'][name];assert not h.selection_social_preview_fixture_proof_passed(bad,p)
for key in d['source']:
 bad=dict(d['source']);bad[key]=None;assert not h.catalog_filter_controls_ui_source_proof_passed(bad,p)
h.CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE='__ACCEPTED_RELEASE97_IMAGE_REQUIRED__'
assert not h.catalog_filter_controls_ui_binding_ready() and not h.catalog_filter_controls_ui_plan(p)
assert not h.selection_social_preview_family_host_plan(minimal)
assert h.japan_detail_filter_stability_plan(old['plan'])
print('exact UI source and historical7362 remain independent')`;
  const result=spawnSync('python3',['-I','-B','-c',source,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],{
    input:JSON.stringify({plan:catalogFilterControlsUiPlan(),fixture:catalogFilterControlsUiFixtureProof(),
      source:scope.CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF,rows:scope.CATALOG_FILTER_CONTROLS_UI_REVIEWED_FILES,
      retainedImage:scope.CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE,previous:{plan:japanDetailFilterStabilityPlan(),
        fixture:japanDetailFilterStabilityFixtureProof(),source:accepted.JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF}}),encoding:'utf8',timeout:15000});
  assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/exact UI source and historical7362 remain independent/);
});

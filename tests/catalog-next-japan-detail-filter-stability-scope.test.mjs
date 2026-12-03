import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as scope from '../scripts/catalog-next/japan-detail-filter-stability-code-scope.mjs';
import * as accepted from '../scripts/catalog-next/japan-chassis-public-dto-code-scope.mjs';
import * as family from '../scripts/catalog-next/selection-usability-code-scope.mjs';
import * as gates from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {runChinaCodeCycle} from '../scripts/catalog-next/code-controller.mjs';
import {japanChassisPublicDtoPlan,japanChassisPublicDtoFixtureProof} from './helpers/japan-chassis-public-dto-fixture.mjs';
import {japanChassisFixtureCompatibilityPlan} from './helpers/japan-chassis-fixture-compatibility-fixture.mjs';
import {japanDetailFilterStabilityPlan,japanDetailFilterStabilityFixtureProof} from './helpers/japan-detail-filter-stability-fixture.mjs';
import {readSelectionSocialPreviewFixtures,selectionSocialPreviewFixtureProofPassed} from '../scripts/catalog-next/selection-social-preview-browser.mjs';
import {writeChassisReliabilityAggregateFixture} from './helpers/japan-chassis-reliability-aggregate-fixture.mjs';
const hash=raw=>createHash('sha256').update(raw).digest('hex');

test('detail/filter binding requires the exact accepted69 image, predecessor source, ten reviewed paths and all 17 unchanged policies',async()=>{
  const next=japanDetailFilterStabilityPlan(),previous=japanChassisPublicDtoPlan();
  assert.equal(scope.japanDetailFilterStabilityBindingReady(),true,'actual accepted96 image must be bound before native CI');
  assert.match(scope.JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE,/^sha256:[a-f0-9]{64}$/);
  assert.equal(next.retainedRuntime,previous.runtimeSha);
  assert.equal(scope.JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS.length,10);
  assert.equal(hash(JSON.stringify(scope.JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES)),scope.JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF.manifestSha256);
  assert.equal(scope.isJapanDetailFilterStabilityProfile(next),true);
  assert.equal(scope.isJapanDetailFilterStabilityProfile(previous),false);
  assert.equal(accepted.isJapanChassisPublicDtoProfile(previous),true);
  assert.equal(accepted.isJapanChassisPublicDtoProfile(next),false);
  assert.equal(hash(await fs.readFile(new URL('../scripts/catalog-next/japan-chassis-public-dto-code-scope.mjs',import.meta.url))),
    '610d9b2c7e07e37a1b66ccfae5595d94b35d73069d786a6fa3329809e31e6008','historical public DTO profile remains frozen');
  const policies=Object.keys(gates).filter(name=>name.endsWith('Required'));
  assert.equal(policies.length,17);
  for(const plan of [japanChassisFixtureCompatibilityPlan(),previous,next])for(const name of policies)
    assert.equal(gates[name](plan),!['japanExactCountRequired','japanSourceBoundedIncrementalRequired'].includes(name),name);
  assert.deepEqual(gates.japanStabilityCompatibilityPaths(next),
    [...new Set([...gates.japanStabilityCompatibilityPaths(previous),...scope.JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS])].sort());
  assert.equal(family.isJapanChassisReliabilityFamilyProfile(next),true);
  assert.equal(family.selectionSocialPreviewFamilySourceProofPassed(scope.JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF,next),true);
  assert.equal(family.selectionSocialPreviewFamilySourceProofPassed(accepted.JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF,next),false);
});

test('unknown successor tuples, policies and source paths fail before any Git or controller storage capability',async()=>{
  let reads=0;const git=async()=>{reads++;throw Error('unexpected Git capability');};
  for(const change of [p=>p.runtimeSha='a'.repeat(40),p=>p.runtimeTree='b'.repeat(40),p=>p.runtimeDiffSha256='c'.repeat(64),
    p=>p.retainedRuntime=japanChassisFixtureCompatibilityPlan().runtimeSha,p=>p.retainedRuntime='d'.repeat(40),
    p=>p.codeScope='changed',p=>p.acceptancePolicy='changed',p=>delete p.countAcceptance,
    p=>p.runtimeFiles=[],p=>p.runtimeFiles.push(p.runtimeFiles[0]),p=>p.runtimeFiles.push('packages/engine/unreviewed.ts'),
    ...scope.JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS.map(name=>p=>p.runtimeFiles=p.runtimeFiles.filter(value=>value!==name))]){
    const plan=japanDetailFilterStabilityPlan();change(plan);
    assert.equal(scope.isJapanDetailFilterStabilityProfile(plan),false);
    assert.equal(gates.isExactJapanStabilityScope(plan),false);
    assert.equal(family.isSelectionSocialPreviewFamilyProfile(plan),false);
    await assert.rejects(scope.verifyJapanDetailFilterStabilityReviewedSource({plan,git}),/reviewed_release/);
  }
  assert.equal(reads,0);
  const plan=JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/china-retained-detail-filter-serving-plan.json',import.meta.url)));
  const revision='a'.repeat(40),forbidden=()=>assert.fail('invalid successor cannot contact storage, stage or recover');
  await assert.rejects(runChinaCodeCycle({plan:{...plan,runtimeTree:'e'.repeat(40)},imageId:'sha256:'+'f'.repeat(64),
    invocation:{version:1,sourceSha:revision},owner:{revision},storage:{assertPrivateBucket:forbidden},
    stageCodeRelease:forbidden,recoverRelease:forbidden}),/china_code_japan_detail_filter_stability_profile/);
});

test('an unbound retained image never authorizes a source proof',async()=>{
  const raw=await fs.readFile(new URL('../scripts/catalog-next/japan-detail-filter-stability-code-scope.mjs',import.meta.url),'utf8');
  const unbound=await import('data:text/javascript;base64,'+Buffer.from(raw.replace(
    /^export const JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE = .*;$/m,
    "export const JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE = '__ACCEPTED_RELEASE96_IMAGE_REQUIRED__';")).toString('base64'));
  assert.equal(unbound.japanDetailFilterStabilityBindingReady(),false);
  assert.equal(unbound.isJapanDetailFilterStabilityProfile(japanDetailFilterStabilityPlan()),false);
  await assert.rejects(unbound.verifyJapanDetailFilterStabilityReviewedSource({plan:japanDetailFilterStabilityPlan(),git:()=>assert.fail('unbound Git')}),/reviewed_release/);
});

test('a non-direct parent cannot reach before/after blob verification',async()=>{
  assert.equal(scope.japanDetailFilterStabilityBindingReady(),true);
  let calls=0;
  for(const parents of ['',scope.JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF.runtimeSha+' '+'a'.repeat(40),
    scope.JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF.runtimeSha+' '+scope.JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME+' '+'b'.repeat(40)])
    await assert.rejects(scope.verifyJapanDetailFilterStabilityReviewedSource({plan:japanDetailFilterStabilityPlan(),git:async args=>{
      assert.deepEqual(args,['rev-list','--parents','-n','1',scope.JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF.runtimeSha]);calls++;return parents;
    }}),/direct_parent/);
  assert.equal(calls,3);
});

test('sealed browser admission remains eleven reports, 82 cases and 77 screenshots and rejects altered artifact bytes',async t=>{
  const plan=japanDetailFilterStabilityPlan(),proof=japanDetailFilterStabilityFixtureProof();
  assert.equal(selectionSocialPreviewFixtureProofPassed(proof,plan),true);
  assert.deepEqual(proof.reports,japanChassisPublicDtoFixtureProof().reports);
  for(const name of Object.keys(proof.reports)){
    const bad=structuredClone(proof);delete bad.reports[name];assert.equal(selectionSocialPreviewFixtureProofPassed(bad,plan),false,name);
  }
  const runtimeRoot=await fs.mkdtemp(path.join(os.tmpdir(),'detail-filter-sealed-fixture-'));
  t.after(()=>fs.rm(runtimeRoot,{recursive:true,force:true}));
  const fixture=await writeChassisReliabilityAggregateFixture(runtimeRoot,plan);
  const read=()=>readSelectionSocialPreviewFixtures({runtimeRoot,plan});const result=await read();
  assert.deepEqual([Object.keys(result.reports).length,Object.values(result.reports).reduce((n,r)=>n+r.caseCount,0),
    Object.values(result.reports).reduce((n,r)=>n+r.screenshotCount,0)],[11,82,77]);
  const original=await fs.readFile(fixture.pngPath),changed=Buffer.from(original);changed[changed.length-1]^=1;
  await fs.writeFile(fixture.pngPath,changed);await assert.rejects(read,/screenshot_bytes/);
});

test('independent Python requires the same exact tuple, bound image, complete file list and unchanged predecessor proof',()=>{
  const source=String.raw`import copy,importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);p=d['plan'];proof=d['proof'];old=d['previous']
assert h.JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF==d['source'] and h.JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES==d['rows']
assert h.JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE==d['retainedImage']
assert h.japan_detail_filter_stability_binding_ready() and h.japan_detail_filter_stability_plan(p)
assert h.selection_social_preview_family_source_proof_passed(d['source'],p)
assert h.selection_social_preview_fixture_proof_passed(proof,p)
assert h.japan_chassis_public_dto_plan(old['plan']) and h.selection_social_preview_fixture_proof_passed(old['proof'],old['plan'])
assert h.selection_social_preview_family_source_proof_passed(old['source'],old['plan'])
assert not h.selection_social_preview_family_source_proof_passed(old['source'],p)
minimal={k:v for k,v in p.items() if k!='runtimeFiles'}
assert h.selection_social_preview_family_host_plan(minimal) and not h.japan_detail_filter_stability_plan(minimal)
for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime','acceptancePolicy','countAcceptance','codeScope'):
 bad={**p,key:'changed'};assert not h.japan_detail_filter_stability_plan(bad) and not h.selection_social_preview_family_host_plan(bad)
for files in (None,[],[0],p['runtimeFiles']+[p['runtimeFiles'][0]],p['runtimeFiles']+['unreviewed.ts'],*([name for name in p['runtimeFiles'] if name!=removed] for removed in p['runtimeFiles'])):
 bad={**p,'runtimeFiles':files};assert not h.selection_social_preview_family_host_plan(bad)
for name in proof['reports']:
 bad=copy.deepcopy(proof);del bad['reports'][name];assert not h.selection_social_preview_fixture_proof_passed(bad,p)
for key in d['source']:
 bad=dict(d['source']);bad[key]=None;assert not h.japan_detail_filter_stability_source_proof_passed(bad,p)
h.JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE='__ACCEPTED_RELEASE96_IMAGE_REQUIRED__'
assert not h.japan_detail_filter_stability_binding_ready() and not h.japan_detail_filter_stability_plan(p)
assert not h.selection_social_preview_family_host_plan(minimal)
assert h.japan_chassis_public_dto_plan(old['plan'])
print('exact successor and unchanged public DTO mirror passed without external IO')`;
  const result=spawnSync('python3',['-I','-B','-c',source,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],{
    input:JSON.stringify({plan:japanDetailFilterStabilityPlan(),proof:japanDetailFilterStabilityFixtureProof(),
      source:scope.JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF,rows:scope.JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES,
      retainedImage:scope.JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE,previous:{plan:japanChassisPublicDtoPlan(),
        proof:japanChassisPublicDtoFixtureProof(),source:accepted.JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF}}),encoding:'utf8',timeout:15000});
  assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/unchanged public DTO mirror passed/);
});

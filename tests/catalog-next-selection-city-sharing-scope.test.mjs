import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as gates from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import * as successor from '../scripts/catalog-next/selection-city-sharing-code-scope.mjs';
import {selectionCitySharingFixtureProofPassed} from '../scripts/catalog-next/selection-city-sharing-browser.mjs';
import {japanSanctionsUiSourceProofPassed, JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF}
  from '../scripts/catalog-next/japan-sanctions-ui-code-scope.mjs';

const root = new URL('../', import.meta.url);
const read = file => fs.readFile(new URL(file, root));
const json = async file => JSON.parse(await read(file));
const hash = raw => createHash('sha256').update(raw).digest('hex');
const frozenFile = 'tests/fixtures/catalog-next/release81-serving-plans.json';
const frozen = await json(frozenFile), accepted = frozen.servingPlans[1];
const retainedPlans = await json('tests/fixtures/catalog-next/release83-serving-plans.json');
const plan = retainedPlans.servingPlans[1];
// Neither R3 nor R4 was accepted. Only the current exact profile includes all
// native and browser harness repairs; earlier bindings are not retained.
const nativeRepairs = ['tests/catalog-editable-power-scenario.test.ts', 'tests/japan-ui-completion.test.ts'];
const crmFixtureRepair = 'tests/browser/crm-mobile-layout.mjs';
const unacceptedR4 = {...plan,
  runtimeSha:'f5292c58c4351b6e62984993b64e9756eee051f5',
  runtimeTree:'068ca38ab8ffd3587e0ef83b455399e6cfe33a07',
  runtimeDiffSha256:'85b31c62848213dca705e32fd285203832595c31ad111dbedf50dc1bfef94046',
  runtimeFiles:plan.runtimeFiles.filter(name => name !== crmFixtureRepair),
};
const unacceptedR3 = {...unacceptedR4,
  runtimeSha:'4927ff9985e491745b9f8fa91719695d3785d2df',
  runtimeTree:'27a3abc8b4df383ca3bd6d5b16c9ef89bca555a0',
  runtimeDiffSha256:'653413ced82422882e69acc58b81feccfd57855e1d356b21375f1d1b6541252d',
  runtimeFiles:unacceptedR4.runtimeFiles.filter(name => !nativeRepairs.includes(name)),
};

test('accepted release81 and all six historical exact source helpers remain immutable', async () => {
  assert.equal(hash(await read(frozenFile)), 'abe8d95d92ca8abced5fce75bb3a16600866e8ecf1de80dc716a6296cd267459');
  assert.equal(accepted.runtimeSha, successor.SELECTION_CITY_SHARING_RETAINED_RUNTIME);
  assert.equal(japanSanctionsUiSourceProofPassed(JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF, accepted), true);
  for (const [name, digest] of Object.entries({
    'japan-sanctions-ui-code-scope.mjs':'79c2e014c9d9d2faebfeeaad4c78b636c753db66d3557bf324cc1b9b69862cf4',
    'strict-numeric-count-ui-code-scope.mjs':'836afcb96c6f51c322c2d9f3f636d852f8486bc08f4c318ac1c6974a21a33f05',
    'numeric-count-ui-code-scope.mjs':'9378187382ac779ab0118e737d9c30ed0748d5587a376150c6c0e36c47e26cd8',
    'cookie-notice-code-scope.mjs':'08c10cd014bbf928b10a3becb6a958d5439e89c17706d83d1abb5a15b762eddd',
    'japan-ui-photo-code-scope.mjs':'7c574509293605abc059241354a15f3c34d33e21c0df7916859a95bbef013fa4',
    'privacy-ui-code-scope.mjs':'955277cc42722d24991cdefb55f584240e075574ac93f60eb76cc1f0ee64d6c1',
  })) assert.equal(hash(await read('scripts/catalog-next/' + name)), digest, name);
});

test('accepted seventeen-gate vector is retained; only exact and bounded census gates are false', () => {
  const names = Object.keys(gates).filter(name => name.endsWith('Required'));
  assert.equal(names.length, 17);
  const falseFlags = new Set(['japanExactCountRequired', 'japanSourceBoundedIncrementalRequired']);
  for (const name of names) assert.equal(gates[name](accepted), !falseFlags.has(name), name);
  if (successor.selectionCitySharingBindingReady()) {
    assert.equal(gates.isExactJapanStabilityScope(plan), true);
    for (const name of names) assert.equal(gates[name](plan), gates[name](accepted), name);
    assert(gates.japanStabilityCompatibilityPaths(accepted).every(name => gates.japanStabilityCompatibilityPaths(plan).includes(name)));
  } else {
    assert.equal(gates.isExactJapanStabilityScope(plan), false);
    for (const name of names) assert.throws(() => gates[name](plan), /scope/);
  }
});

test('plans retain exact accepted6c and pricing/source identities; unknown successor bindings block', async () => {
  assert.deepEqual(await json('.github/operations/catalog-next/china-plan.json'), frozen.pricingPlan);
  assert.deepEqual(retainedPlans.servingPlans[0], accepted);
  for (const key of ['source', 'encyclopedia', 'pricingRuntimeSha', 'pricingRuntimeTree', 'codeScope', 'acceptancePolicy', 'countAcceptance'])
    assert.deepEqual(plan[key], accepted[key], key);
  assert.equal(plan.retainedRuntime, accepted.runtimeSha);
  const proof = successor.SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF;
  if (successor.selectionCitySharingBindingReady()) {
    assert(successor.selectionCitySharingSourceProofPassed(proof, plan));
    assert.equal(hash(JSON.stringify(successor.SELECTION_CITY_SHARING_REVIEWED_FILES)), proof.manifestSha256);
    assert(Object.isFrozen(successor.SELECTION_CITY_SHARING_REVIEWED_FILES));
    assert(successor.SELECTION_CITY_SHARING_REVIEWED_FILES.every(row => Object.isFrozen(row)));
    assert.equal(proof.files, plan.runtimeFiles.length);
    assert.deepEqual(plan.runtimeFiles, successor.SELECTION_CITY_SHARING_CODE_PATHS);
    for (const name of [...nativeRepairs, crmFixtureRepair]) assert(plan.runtimeFiles.includes(name), name);
  } else {
    for (const key of ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'manifestSha256', 'files']) assert.equal(proof[key], null, key);
    for (const key of ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'pricingToServingDiffSha256']) assert.equal(plan[key], null, key);
    assert.deepEqual(successor.SELECTION_CITY_SHARING_REVIEWED_FILES, []);
    assert.equal(successor.selectionCitySharingSourceProofPassed(proof, plan), false);
  }
});

test('unknown, altered and historical source proofs cannot authorize successor Git reads', async () => {
  let calls = 0;
  const git = async () => { calls++; throw Error('unexpected_git'); };
  await assert.rejects(successor.verifySelectionCitySharingReviewedSource({git, plan:{...plan, runtimeSha:null}}), /reviewed_release/);
  assert.equal(unacceptedR3.runtimeFiles.length, 14);
  assert.equal(unacceptedR4.runtimeFiles.length, 16);
  for (const unaccepted of [unacceptedR3, unacceptedR4]) {
    assert.equal(successor.isSelectionCitySharingProfile(unaccepted), false);
    assert.equal(gates.isExactJapanStabilityScope(unaccepted), false);
    assert.equal(successor.selectionCitySharingSourceProofPassed(successor.SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF, unaccepted), false);
    await assert.rejects(successor.verifySelectionCitySharingReviewedSource({git, plan:unaccepted}), /reviewed_release/);
  }
  assert.equal(calls, 0);
  assert.equal(successor.isSelectionCitySharingProfile(accepted), false);
  assert.equal(successor.selectionCitySharingSourceProofPassed(JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF, plan), false);
  assert.equal(selectionCitySharingFixtureProofPassed({passed:true}, plan), false);
  for (const key of Object.keys(successor.SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF)) {
    const proof = {...successor.SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF, [key]:undefined};
    assert.equal(successor.selectionCitySharingSourceProofPassed(proof, plan), false, key);
  }
});

test('Python host independently retains release81 admission and rejects incomplete successor authority', async () => {
  const source = `import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('selection_host',sys.argv[1]); host=importlib.util.module_from_spec(spec); spec.loader.exec_module(host)
data=json.load(sys.stdin); old=data['old']; plan=data['plan']
assert host.checked_japan_stability_image_files(old['runtimeFiles'],True,old['retainedRuntime'],old['countAcceptance'])==host.JAPAN_SANCTIONS_UI_CODE_FILES
assert host.japan_sanctions_ui_source_proof_passed(host.JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF,old)
assert host.selection_city_sharing_binding_ready()==data['bound']
assert not host.selection_city_sharing_source_proof_passed(host.JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF,plan)
assert not host.selection_city_sharing_fixture_proof_passed({'passed':True},plan)
for unaccepted in data['unaccepted']:
 assert not host.selection_city_sharing_source_proof_passed(host.SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF,unaccepted)
 try: host.checked_japan_stability_image_files(unaccepted['runtimeFiles'],True,unaccepted['retainedRuntime'],unaccepted['countAcceptance'])
 except host.ReleaseError: pass
 else: raise AssertionError('unaccepted prior runtime admitted')
if data['bound']:
 assert host.checked_japan_stability_image_files(plan['runtimeFiles'],True,plan['retainedRuntime'],plan['countAcceptance'])==host.SELECTION_CITY_SHARING_CODE_FILES
 assert host.selection_city_sharing_source_proof_passed(host.SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF,plan)
else:
 try: host.checked_japan_stability_image_files(plan['runtimeFiles'],True,plan['retainedRuntime'],plan['countAcceptance'])
 except host.ReleaseError: pass
 else: raise AssertionError('unbound admitted')
print(json.dumps({'historicalPassed':True,'successorBound':data['bound'],'incompleteRejected':True}))
`;
  const result = spawnSync('python3', ['-c', source, fileURLToPath(new URL('scripts/catalog-next/release-host.py', root))],
    {input:JSON.stringify({old:accepted, plan, unaccepted:[unacceptedR3,unacceptedR4], bound:successor.selectionCitySharingBindingReady()}), encoding:'utf8', timeout:15000});
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {historicalPassed:true, successorBound:successor.selectionCitySharingBindingReady(), incompleteRejected:true});
});

test('both workflows require exact-runtime feature evidence before publishing and preserve inherited browser journeys', async () => {
  for (const filename of ['verify-china-photo-code.yml', 'catalog-next-china-photo-release.yml']) {
    const source = String(await read('.github/workflows/' + filename));
    assert(source.includes("'selection_city_sharing_required=' + isSelectionCitySharingProfile(plan)"));
    assert(source.includes("if: steps.photo_scope.outputs.selection_city_sharing_required == 'true'"));
    assert(source.includes('cd "$RUNNER_TEMP/china-serving-runtime-$SELECTION_RUNTIME_SHA"'));
    assert(source.includes('node tests/browser/prepared-china-detail-city.mjs\n'));
    assert(source.includes('node tests/browser/dealer-selection.mjs\n'));
    assert(source.includes('node scripts/catalog-next/selection-city-sharing-browser.mjs '));
    for (const journey of ['japan-sanctions-guide', 'catalog-load-more', 'catalog-navigation-recovery', 'home-count',
      'mobile-filter-overlays', 'sticky-catalog', 'catalog-sidebar-check', 'crm-mobile-layout', 'qr-gallery-preview',
      'review-management', 'site-chat', 'cookie-notice']) assert(source.includes('node tests/browser/' + journey + '.mjs'), journey);
    assert.equal((source.match(/\|\| isSelectionCitySharingProfile\(plan\)/g) || []).length, 4);
    assert(source.includes('name: selection-city-sharing-ui-fixtures'));
    if (filename.startsWith('catalog-next')) assert(source.indexOf('node scripts/catalog-next/selection-city-sharing-browser.mjs ')
      < source.indexOf('name: Build the verified source and check its image roundtrip'));
  }
});

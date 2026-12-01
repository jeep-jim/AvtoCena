import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as scope from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {JAPAN_UI_PHOTO_RETAINED_RUNTIME, JAPAN_UI_PHOTO_RETAINED_IMAGE, JAPAN_UI_PHOTO_CODE_PATHS,
  JAPAN_UI_PHOTO_REVIEWED_FILES, JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF,
  isJapanUiPhotoProfile, japanUiPhotoSourceProofPassed, verifyJapanUiPhotoReviewedSource}
  from '../scripts/catalog-next/japan-ui-photo-code-scope.mjs';
import {PRIVACY_UI_CODE_PATHS, PRIVACY_UI_EXACT_SOURCE_PROOF, PRIVACY_UI_RETAINED_RUNTIME,
  PRIVACY_UI_PROTECTED_EXCEPTIONS, privacyUiSourceProofPassed} from '../scripts/catalog-next/privacy-ui-code-scope.mjs';
import {CHINA_PROTECTED_PRICING_PATHS} from '../scripts/catalog-next/serving-compatibility.mjs';
import {selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const plan = () => ({codeScope: scope.JAPAN_STABILITY_CODE_SCOPE,
  retainedRuntime: JAPAN_UI_PHOTO_RETAINED_RUNTIME, runtimeFiles: [...JAPAN_UI_PHOTO_CODE_PATHS],
  acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY,
  ...Object.fromEntries(['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].map(key => [key, JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF[key]]))});

test('reviewed planning continuity retains accepted release71 and the unaccepted UI/photo candidate', async () => {
  const plans = JSON.parse(await fs.readFile(new URL('./fixtures/catalog-next/reviewed-ui-photo-plans-2f381.json', import.meta.url), 'utf8'));
  plans.servingPlan = plans.servingPlans.find(value => value.runtimeSha === plans.servingPlan.runtimeSha);
  const historical = JSON.parse(await fs.readFile(new URL('./fixtures/catalog-next/release71-serving-plans.json', import.meta.url), 'utf8'));
  const accepted = historical.servingPlans.find(value => value.runtimeSha === JAPAN_UI_PHOTO_RETAINED_RUNTIME);
  assert.deepEqual(plans.servingPlan, accepted);
  assert.deepEqual(plans.pricingPlan, historical.pricingPlan);
  assert.equal(plans.servingPlans.length, 2);
  assert.equal(selectChinaDailyServingPlan(plans, accepted.runtimeSha), plans.servingPlan);
  const next = plans.servingPlans.find(value => value !== plans.servingPlan);
  assert.equal(japanUiPhotoSourceProofPassed(JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF, next), true);
  assert.equal(selectChinaDailyServingPlan(plans, next.runtimeSha), next);
  for (const key of ['source', 'encyclopedia', 'pricingRuntimeSha', 'pricingRuntimeTree']) assert.deepEqual(next[key], accepted[key]);
  assert.deepEqual(next.runtimeFiles, JAPAN_UI_PHOTO_CODE_PATHS);
  assert(next.pricingToServingFiles.every(name => scope.japanStabilityCompatibilityPaths(next).includes(name)
    || accepted.pricingToServingFiles.includes(name)));
  for (const unknown of ['0'.repeat(40), PRIVACY_UI_RETAINED_RUNTIME])
    assert.throws(() => selectChinaDailyServingPlan(plans, unknown), /accepted_runtime/);
});

test('the exact UI/photo delta inherits every functional and pricing guard and adds RUB display proof', () => {
  const value = plan();
  assert.equal(JAPAN_UI_PHOTO_RETAINED_RUNTIME, 'e7934c27983331cb51dca5aa1917341bbdca9732');
  assert.equal(JAPAN_UI_PHOTO_RETAINED_IMAGE, 'sha256:dc3bbd030f879fa5c0f15aa4f6c825af309f3c60636d2cad4030ec52e4b2b3fd');
  assert(JAPAN_UI_PHOTO_CODE_PATHS.length > 0);
  assert.deepEqual(JAPAN_UI_PHOTO_CODE_PATHS, [...new Set(JAPAN_UI_PHOTO_CODE_PATHS)].sort());
  assert.equal(isJapanUiPhotoProfile(value), true);
  for (const name of ['isExactJapanStabilityScope', 'japanObservedTimingRequired', 'japanPowerOrderRequired',
    'japanSourceNamesRequired', 'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired',
    'japanSourceCountRequired', 'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired',
    'japanSourceSelectionRequired', 'japanNumericCountRequired', 'japanAdmittedPricingRequired', 'japanRubPriceDisplayRequired'])
    assert.equal(scope[name](value), true, name);
  assert.equal(scope.japanExactCountRequired(value), false);
  assert.equal(scope.japanSourceBoundedIncrementalRequired(value), false);
  const historical = {...value, retainedRuntime: PRIVACY_UI_RETAINED_RUNTIME, runtimeFiles: [...PRIVACY_UI_CODE_PATHS],
    ...Object.fromEntries(['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].map(key => [key, PRIVACY_UI_EXACT_SOURCE_PROOF[key]]))};
  assert.equal(privacyUiSourceProofPassed(PRIVACY_UI_EXACT_SOURCE_PROOF, historical), true);
  assert.equal(scope.japanRubPriceDisplayRequired(historical), false);
  assert.equal(PRIVACY_UI_CODE_PATHS.length, 88); assert.equal(PRIVACY_UI_PROTECTED_EXCEPTIONS.length, 7);
  assert(scope.japanStabilityCompatibilityPaths(historical).every(name => scope.japanStabilityCompatibilityPaths(value).includes(name)));
  for (const name of value.runtimeFiles)
    assert.equal(scope.isExactJapanStabilityScope({...value, runtimeFiles: value.runtimeFiles.filter(file => file !== name)}), false);
  for (const patch of [{retainedRuntime: PRIVACY_UI_RETAINED_RUNTIME}, {acceptancePolicy: undefined},
    {countAcceptance: undefined}, {runtimeFiles: [...value.runtimeFiles, value.runtimeFiles[0]]},
    {runtimeFiles: [...value.runtimeFiles, 'apps/web/app/(crm)/api/crm/leads/route.ts']}])
    assert.equal(scope.isExactJapanStabilityScope({...value, ...patch}), false);
});

test('every new source blob is reviewed and no CRM, data, pricing, backend or supplier exception is granted', async () => {
  assert.equal(JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF.files, JAPAN_UI_PHOTO_REVIEWED_FILES.length);
  assert.equal(JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF.manifestSha256, hash(JSON.stringify(JAPAN_UI_PHOTO_REVIEWED_FILES)));
  assert.equal(hash(await fs.readFile(new URL('../scripts/catalog-next/privacy-ui-code-scope.mjs', import.meta.url))),
    '955277cc42722d24991cdefb55f584240e075574ac93f60eb76cc1f0ee64d6c1');
  for (const row of JAPAN_UI_PHOTO_REVIEWED_FILES) {
    assert(row.path.startsWith('apps/web/components/catalog/') || row.path.startsWith('tests/'), row.path);
    assert(!CHINA_PROTECTED_PRICING_PATHS.some(prefix => row.path === prefix || row.path.startsWith(prefix + '/')), row.path);
    assert(!row.path.startsWith('apps/web/app/') && !row.path.startsWith('apps/web/lib/'), row.path);
    for (const side of ['before', 'after']) {
      const mode = row[side + 'Mode'], digest = row[side + 'Sha256'];
      assert(mode === null && digest === null || ['100644', '100755'].includes(mode) && /^[a-f0-9]{64}$/.test(digest), row.path);
    }
    assert.notEqual(row.beforeSha256, row.afterSha256, row.path);
  }
});

test('JS and host reject substituted source, widened paths, incomplete policy and resealed proof', () => {
  const value = plan(), expected = JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF;
  const cases = [{plan: value, proof: expected, expected: true}];
  for (const key of Object.keys(expected)) {
    const missing = structuredClone(expected); delete missing[key]; cases.push({plan: value, proof: missing, expected: false});
    const changed = structuredClone(expected); changed[key] = typeof changed[key] === 'number' ? changed[key] + 1 : String(changed[key]) + 'x';
    cases.push({plan: value, proof: changed, expected: false});
  }
  cases.push({plan: value, proof: {...expected, protectedPathExceptions: PRIVACY_UI_PROTECTED_EXCEPTIONS}, expected: false});
  for (const patch of [{runtimeSha: 'a'.repeat(40)}, {runtimeTree: 'a'.repeat(40)}, {runtimeDiffSha256: 'a'.repeat(64)},
    {retainedRuntime: PRIVACY_UI_RETAINED_RUNTIME}, {runtimeFiles: [...value.runtimeFiles, 'apps/web/lib/auth.ts']},
    {acceptancePolicy: undefined}, {countAcceptance: undefined}]) cases.push({plan: {...value, ...patch}, proof: expected, expected: false});
  for (const row of cases) assert.equal(japanUiPhotoSourceProofPassed(row.proof, row.plan), row.expected);
  const result = spawnSync('python3', ['-I', '-B', '-c', String.raw`
import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host','scripts/catalog-next/release-host.py')
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
rows=json.load(sys.stdin)
print(json.dumps({'results':[m.japan_ui_photo_source_proof_passed(row['proof'],row['plan']) for row in rows],
 'files':sorted(m.JAPAN_UI_PHOTO_CODE_FILES),'proof':m.JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF,
 'retained':m.JAPAN_UI_PHOTO_RETAINED,'image':m.JAPAN_UI_PHOTO_RETAINED_IMAGE}))
`], {cwd: root, input: JSON.stringify(cases), encoding: 'utf8', maxBuffer: 1024 * 1024});
  assert.equal(result.status, 0, result.stderr);
  const actual = JSON.parse(result.stdout);
  assert.deepEqual(actual.results, cases.map(row => row.expected)); assert.deepEqual(actual.files, JAPAN_UI_PHOTO_CODE_PATHS);
  assert.deepEqual(actual.proof, expected); assert.equal(actual.retained, JAPAN_UI_PHOTO_RETAINED_RUNTIME);
  assert.equal(actual.image, JAPAN_UI_PHOTO_RETAINED_IMAGE);
});

test('unknown revision is rejected before reading source and same-path unreviewed bytes are rejected', async () => {
  await assert.rejects(verifyJapanUiPhotoReviewedSource({plan: {...plan(), runtimeSha: 'a'.repeat(40)},
    git: () => assert.fail('unreviewed source read')}), /japan_ui_photo_reviewed_release/);
  const first = JAPAN_UI_PHOTO_REVIEWED_FILES[0], side = first.beforeSha256 === null ? 'after' : 'before';
  await assert.rejects(verifyJapanUiPhotoReviewedSource({plan: plan(), git: async args => {
    if (args[0] === 'ls-tree') return args[2] === JAPAN_UI_PHOTO_RETAINED_RUNTIME && first.beforeSha256 === null
      ? Buffer.alloc(0) : Buffer.from(first[side + 'Mode'] + ' blob ' + '1'.repeat(40) + '\t' + first.path + '\0');
    if (args[0] === 'show') return Buffer.from('changed outside reviewed bytes');
    assert.fail('unexpected git request');
  }}), /japan_ui_photo_reviewed_bytes/);
});

test('the same required workflows run runtime counter/privacy journeys and stronger photo recovery proof', async () => {
  for (const name of ['verify-china-photo-code.yml', 'catalog-next-china-photo-release.yml']) {
    const source = await fs.readFile(new URL('../.github/workflows/' + name, import.meta.url), 'utf8');
    assert(source.includes("'privacy_ui_required=' + (isPrivacyUiProfile(plan) || isJapanUiPhotoProfile(plan) || isCookieNoticeProfile(plan) || isNumericCountUiProfile(plan) || isStrictNumericCountUiProfile(plan) || isJapanSanctionsUiProfile(plan) || isSelectionCitySharingProfile(plan) || isJapanMiniRelatedCountProfile(plan) || isSelectionSocialPreviewProfile(plan))"));
    assert(source.includes('{recoveryRequired: isJapanUiPhotoProfile(plan) || isCookieNoticeProfile(plan) || isNumericCountUiProfile(plan) || isStrictNumericCountUiProfile(plan) || isJapanSanctionsUiProfile(plan) || isSelectionCitySharingProfile(plan) || isJapanMiniRelatedCountProfile(plan) || isSelectionSocialPreviewProfile(plan)}'));
    assert(source.includes('cd "$RUNNER_TEMP/china-serving-runtime-$PRIVACY_RUNTIME_SHA"'));
    assert(source.includes('name: privacy-counter-ui-fixtures'));
    for (const journey of ['catalog-sidebar-check', 'crm-mobile-layout', 'qr-gallery-preview', 'review-management', 'site-chat'])
      assert(source.includes('node tests/browser/' + journey + '.mjs'));
  }
});

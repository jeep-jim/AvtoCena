import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import * as scope from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {STRICT_NUMERIC_COUNT_UI_RETAINED_RUNTIME, STRICT_NUMERIC_COUNT_UI_RETAINED_IMAGE,
  STRICT_NUMERIC_COUNT_UI_CODE_PATHS, STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES, STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF,
  isStrictNumericCountUiProfile, strictNumericCountUiSourceProofPassed, verifyStrictNumericCountUiReviewedSource}
  from '../scripts/catalog-next/strict-numeric-count-ui-code-scope.mjs';
import {NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF, NUMERIC_COUNT_UI_CODE_PATHS, NUMERIC_COUNT_UI_RETAINED_RUNTIME,
  numericCountUiSourceProofPassed} from '../scripts/catalog-next/numeric-count-ui-code-scope.mjs';
import {CHINA_PROTECTED_PRICING_PATHS} from '../scripts/catalog-next/serving-compatibility.mjs';
import {selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
import {japanPriceSortFixtureReportFlags} from './browser/japan-price-sort.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const plan = () => ({version: 1, market: 'china', minimumYear: 2014,
  codeScope: scope.JAPAN_STABILITY_CODE_SCOPE, retainedRuntime: STRICT_NUMERIC_COUNT_UI_RETAINED_RUNTIME,
  runtimeFiles: [...STRICT_NUMERIC_COUNT_UI_CODE_PATHS], acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY,
  countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY,
  ...Object.fromEntries(['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].map(key => [key, STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF[key]]))});
const previousPlan = () => ({...plan(), retainedRuntime: NUMERIC_COUNT_UI_RETAINED_RUNTIME,
  runtimeFiles: [...NUMERIC_COUNT_UI_CODE_PATHS],
  ...Object.fromEntries(['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].map(key => [key, NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF[key]]))});

test('strict numeric display advances only from accepted release78 and retains its original base plan and fixed pricing', async () => {
  const raw = await fs.readFile(new URL('./fixtures/catalog-next/release78-serving-plans.json', import.meta.url));
  assert.equal(hash(raw), '6d5b1e5cd59beec7e8161ef7bd806c0d3d558474a3f61a08f73268b21a861b84');
  const frozen = JSON.parse(raw), accepted = frozen.servingPlans.find(value => value.runtimeSha === STRICT_NUMERIC_COUNT_UI_RETAINED_RUNTIME);
  assert(accepted); assert.equal(numericCountUiSourceProofPassed(NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF, accepted), true);
  const release79 = JSON.parse(await fs.readFile(new URL('./fixtures/catalog-next/release79-serving-plans.json', import.meta.url)));
  const active = {...release79, servingPlan: release79.servingPlans[0]};
  assert.deepEqual(active.pricingPlan, frozen.pricingPlan);
  assert.deepEqual(active.servingPlan, accepted);
  assert.equal(active.servingPlans.length, 2);
  const next = active.servingPlans.find(value => value !== active.servingPlan);
  assert.equal(strictNumericCountUiSourceProofPassed(STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF, next), true);
  assert.equal(selectChinaDailyServingPlan(active, accepted.runtimeSha), active.servingPlan);
  assert.equal(selectChinaDailyServingPlan(active, next.runtimeSha), next);
  for (const key of ['source', 'encyclopedia', 'pricingRuntimeSha', 'pricingRuntimeTree']) assert.deepEqual(next[key], accepted[key]);
  assert.equal(next.pricingToServingDiffSha256, '8fe49f58b03abf39ad508cc8e28a13c32b2ba7fac272e6783294bb274b200992');
  assert(next.pricingToServingFiles.every(name => scope.japanStabilityCompatibilityPaths(next).includes(name)
    || accepted.pricingToServingFiles.includes(name)));
  for (const unknown of ['0'.repeat(40), NUMERIC_COUNT_UI_RETAINED_RUNTIME])
    assert.throws(() => selectChinaDailyServingPlan(active, unknown), /accepted_runtime/);
});

test('strict successor inherits every functional requirement and activates only its own numeric-label capability', () => {
  assert.equal(STRICT_NUMERIC_COUNT_UI_RETAINED_RUNTIME, NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.runtimeSha);
  assert.equal(STRICT_NUMERIC_COUNT_UI_RETAINED_IMAGE, 'sha256:abb4b54d222a6894f4644c0de09c683f39b7a6b032251111fa2156e6dcc4f3cb');
  assert.equal(isStrictNumericCountUiProfile(plan()), true);
  for (const name of ['isExactJapanStabilityScope', 'japanObservedTimingRequired', 'japanPowerOrderRequired',
    'japanSourceNamesRequired', 'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired',
    'japanSourceCountRequired', 'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired',
    'japanSourceSelectionRequired', 'japanNumericCountRequired', 'japanNumericLabelOnlyRequired',
    'japanAdmittedPricingRequired', 'japanRubPriceDisplayRequired']) assert.equal(scope[name](plan()), true, name);
  assert.equal(scope.japanExactCountRequired(plan()), false);
  assert.equal(scope.japanSourceBoundedIncrementalRequired(plan()), false);
  assert.equal(scope.japanNumericLabelOnlyRequired(previousPlan()), false);
  assert.equal(japanPriceSortFixtureReportFlags(plan()).japanNumericLabelOnlyRequired, true);
  assert.equal(japanPriceSortFixtureReportFlags(previousPlan()).japanNumericLabelOnlyRequired, undefined);
  assert(scope.japanStabilityCompatibilityPaths(previousPlan()).every(name => scope.japanStabilityCompatibilityPaths(plan()).includes(name)));
  for (const missing of STRICT_NUMERIC_COUNT_UI_CODE_PATHS)
    assert.equal(scope.isExactJapanStabilityScope({...plan(), runtimeFiles: STRICT_NUMERIC_COUNT_UI_CODE_PATHS.filter(name => name !== missing)}), false);
  assert.throws(() => scope.japanNumericLabelOnlyRequired({...plan(), runtimeFiles: []}), /scope/);
});

test('strict manifest binds fourteen reviewed UI and test blobs without changing prior proofs or protected pricing paths', async () => {
  const expected = STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF;
  assert.equal(expected.files, 14); assert.equal(expected.files, STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES.length);
  assert.equal(expected.manifestSha256, hash(JSON.stringify(STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES)));
  assert.deepEqual(STRICT_NUMERIC_COUNT_UI_CODE_PATHS, [...new Set(STRICT_NUMERIC_COUNT_UI_CODE_PATHS)].sort());
  for (const row of STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES) {
    assert(!CHINA_PROTECTED_PRICING_PATHS.some(prefix => row.path === prefix || row.path.startsWith(prefix + '/')), row.path);
    assert(!/^(?:data|\.github)\//.test(row.path), row.path);
    assert(/^(?:apps\/web\/(?:components|lib\/catalog)|tests)\//.test(row.path), row.path);
    for (const side of ['before', 'after']) {
      assert.equal(row[side + 'Mode'], '100644'); assert.match(row[side + 'Sha256'], /^[a-f0-9]{64}$/);
    }
    assert.notEqual(row.beforeSha256, row.afterSha256, row.path);
  }
  const old = JSON.parse(await fs.readFile(new URL('./fixtures/catalog-next/release78-serving-plans.json', import.meta.url)));
  assert.equal(numericCountUiSourceProofPassed(NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF, old.servingPlans[1]), true);
  assert.equal(strictNumericCountUiSourceProofPassed(NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF, plan()), false);
  assert.equal(numericCountUiSourceProofPassed(expected, old.servingPlans[1]), false);
});

test('strict source proof rejects changed identities, old proofs and unreviewed bytes before authorization', async () => {
  const expected = STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF;
  assert.equal(strictNumericCountUiSourceProofPassed(expected, plan()), true);
  for (const key of Object.keys(expected)) {
    assert.equal(strictNumericCountUiSourceProofPassed({...expected, [key]: null}, plan()), false, key);
    const missing = {...expected}; delete missing[key];
    assert.equal(strictNumericCountUiSourceProofPassed(missing, plan()), false, key);
  }
  assert.equal(strictNumericCountUiSourceProofPassed({...expected, protectedPathExceptions: []}, plan()), false);
  for (const key of ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'])
    assert.equal(strictNumericCountUiSourceProofPassed(expected, {...plan(), [key]: '0'.repeat(key === 'runtimeDiffSha256' ? 64 : 40)}), false, key);
  for (const changed of [{runtimeFiles: []}, {runtimeFiles: [...STRICT_NUMERIC_COUNT_UI_CODE_PATHS, STRICT_NUMERIC_COUNT_UI_CODE_PATHS[0]]},
    {countAcceptance: 'japan-source-bounded-incremental-v1'}, {acceptancePolicy: undefined}])
    assert.equal(strictNumericCountUiSourceProofPassed(expected, {...plan(), ...changed}), false);
  await assert.rejects(verifyStrictNumericCountUiReviewedSource({plan: previousPlan(), git: () => assert.fail('unreviewed source read')}), /reviewed_release/);
  const first = STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES[0];
  await assert.rejects(verifyStrictNumericCountUiReviewedSource({plan: plan(), git: async args => {
    if (args[0] === 'ls-tree') return Buffer.from(first.beforeMode + ' blob ' + '1'.repeat(40) + '\t' + first.path + '\0');
    if (args[0] === 'show') return Buffer.from('unreviewed bytes');
    assert.fail('unexpected source read');
  }}), /reviewed_bytes/);
});

test('both required workflows propagate strict display capability through exact and price fixtures while retaining full gate groups', async () => {
  for (const name of ['verify-china-photo-code.yml', 'catalog-next-china-photo-release.yml']) {
    const source = await fs.readFile(new URL('../.github/workflows/' + name, import.meta.url), 'utf8');
    assert(source.includes("'numeric_label_only_required=' + japanNumericLabelOnlyRequired(plan)"));
    assert.equal(source.split('CATALOG_JAPAN_NUMERIC_LABEL_ONLY_REQUIRED:').length - 1, 2);
    assert(source.includes('numericLabelOnly:japanNumericLabelOnlyRequired(plan)'));
    assert(source.includes("'numeric_count_ui_required=' + (isNumericCountUiProfile(plan) || isStrictNumericCountUiProfile(plan) || isJapanSanctionsUiProfile(plan) || isSelectionCitySharingProfile(plan) || isJapanMiniRelatedCountProfile(plan) || isSelectionSocialPreviewProfile(plan))"));
    assert(source.includes('{recoveryRequired: isJapanUiPhotoProfile(plan) || isCookieNoticeProfile(plan) || isNumericCountUiProfile(plan) || isStrictNumericCountUiProfile(plan) || isJapanSanctionsUiProfile(plan) || isSelectionCitySharingProfile(plan) || isJapanMiniRelatedCountProfile(plan) || isSelectionSocialPreviewProfile(plan)}'));
    for (const journey of ['catalog-load-more', 'catalog-navigation-recovery', 'home-count', 'mobile-filter-overlays', 'sticky-catalog',
      'catalog-sidebar-check', 'crm-mobile-layout', 'qr-gallery-preview', 'review-management', 'site-chat', 'cookie-notice'])
      assert(source.includes('node tests/browser/' + journey + '.mjs'), journey);
  }
  const release = await fs.readFile(new URL('../scripts/catalog-next/daily-release.mjs', import.meta.url), 'utf8');
  assert(release.includes("CATALOG_JAPAN_NUMERIC_LABEL_ONLY_REQUIRED: japanNumericLabelOnlyRequired(servingPlan) ? '1' : '0'"));
  assert(release.includes("'japan_numeric_label_only_binding'"));
});

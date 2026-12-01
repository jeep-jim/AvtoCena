import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs/promises';
import * as scope from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {PRIVACY_UI_CODE_PATHS, PRIVACY_UI_RETAINED_RUNTIME, PRIVACY_UI_RETAINED_IMAGE,
  PRIVACY_UI_REVIEWED_FILES, PRIVACY_UI_PROTECTED_EXCEPTIONS, PRIVACY_UI_EXACT_SOURCE_PROOF,
  isPrivacyUiProfile, privacyUiSourceProofPassed, verifyPrivacyUiReviewedSource}
  from '../scripts/catalog-next/privacy-ui-code-scope.mjs';
import {CHINA_PROTECTED_PRICING_PATHS} from '../scripts/catalog-next/serving-compatibility.mjs';
import {selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const plan = () => ({codeScope: scope.JAPAN_STABILITY_CODE_SCOPE,
  retainedRuntime: PRIVACY_UI_RETAINED_RUNTIME, runtimeFiles: [...PRIVACY_UI_CODE_PATHS],
  acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY,
  ...Object.fromEntries(['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].map(key => [key, PRIVACY_UI_EXACT_SOURCE_PROOF[key]]))});

test('historical daily continuity retains the complete accepted cf0 plan while binding the exact privacy/UI successor', async () => {
  const plans = JSON.parse(await fs.readFile(new URL('./fixtures/catalog-next/release71-serving-plans.json', import.meta.url), 'utf8'));
  plans.servingPlan = plans.servingPlans.find(value => value.runtimeSha === plans.servingPlan.runtimeSha);
  const historical = JSON.parse(await fs.readFile(new URL('./fixtures/catalog-next/release70-serving-plans.json', import.meta.url), 'utf8'));
  const accepted = historical.servingPlans.find(value => value.runtimeSha === PRIVACY_UI_RETAINED_RUNTIME);
  assert.deepEqual(plans.servingPlan, accepted);
  assert.deepEqual(plans.pricingPlan, historical.pricingPlan);
  assert.equal(plans.servingPlans.length, 2);
  assert.equal(selectChinaDailyServingPlan(plans, accepted.runtimeSha), plans.servingPlan);
  const next = plans.servingPlans.find(value => value !== plans.servingPlan);
  assert.equal(privacyUiSourceProofPassed(PRIVACY_UI_EXACT_SOURCE_PROOF, next), true);
  assert.equal(selectChinaDailyServingPlan(plans, next.runtimeSha), next);
  assert.deepEqual(next.source, accepted.source);
  assert.deepEqual(next.encyclopedia, accepted.encyclopedia);
  assert.equal(next.pricingRuntimeSha, accepted.pricingRuntimeSha);
  assert.equal(next.pricingRuntimeTree, accepted.pricingRuntimeTree);
  assert.deepEqual(next.runtimeFiles, PRIVACY_UI_CODE_PATHS);
  assert(next.pricingToServingFiles.every(path => scope.japanStabilityCompatibilityPaths(next).includes(path)
    || accepted.pricingToServingFiles.includes(path)));
  assert.throws(() => selectChinaDailyServingPlan(plans, '0'.repeat(40)), /accepted_runtime/);
});

test('the owner privacy/UI delta keeps every inherited Japan gate and the exact accepted predecessor', () => {
  const value = plan();
  assert.equal(PRIVACY_UI_RETAINED_RUNTIME, 'cf0f5c07cb33ca77d9ef3f0129d1ffb8cf1dcc11');
  assert.equal(PRIVACY_UI_RETAINED_IMAGE, 'sha256:b8c94846facce7815ab17ef960fef81e16309d233bd4cfe4c1618490dadfb096');
  assert(PRIVACY_UI_CODE_PATHS.length > 0);
  assert.deepEqual(PRIVACY_UI_CODE_PATHS, [...new Set(PRIVACY_UI_CODE_PATHS)].sort());
  assert.equal(isPrivacyUiProfile(value), true);
  for (const name of ['isExactJapanStabilityScope', 'japanObservedTimingRequired', 'japanPowerOrderRequired',
    'japanSourceNamesRequired', 'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired',
    'japanSourceCountRequired', 'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired',
    'japanSourceSelectionRequired', 'japanNumericCountRequired', 'japanAdmittedPricingRequired'])
    assert.equal(scope[name](value), true, name);
  assert.equal(scope.japanExactCountRequired(value), false);
  assert.equal(scope.japanSourceBoundedIncrementalRequired(value), false);
  const historical = {...value, retainedRuntime: scope.JAPAN_STABILITY_CATALOG_UI_RETAINED_RUNTIME,
    runtimeFiles: [...scope.JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS]};
  assert(scope.japanStabilityCompatibilityPaths(historical).every(name => scope.japanStabilityCompatibilityPaths(value).includes(name)));
  assert.equal(isPrivacyUiProfile(historical), false);
  for (const file of PRIVACY_UI_CODE_PATHS) assert.equal(scope.isExactJapanStabilityScope({...value,
    runtimeFiles: value.runtimeFiles.filter(name => name !== file)}), false, file);
  for (const patch of [{retainedRuntime: historical.retainedRuntime}, {acceptancePolicy: undefined},
    {countAcceptance: undefined}, {runtimeFiles: [...value.runtimeFiles, value.runtimeFiles[0]]},
    {runtimeFiles: [...value.runtimeFiles, 'apps/web/lib/auth.ts']}])
    assert.equal(scope.isExactJapanStabilityScope({...value, ...patch}), false);
});

test('source exceptions are exact reviewed regular blobs and cannot cover pricing, data or arbitrary CRM edits', () => {
  assert.equal(PRIVACY_UI_EXACT_SOURCE_PROOF.files, PRIVACY_UI_REVIEWED_FILES.length);
  assert.equal(PRIVACY_UI_EXACT_SOURCE_PROOF.manifestSha256,
    createHash('sha256').update(JSON.stringify(PRIVACY_UI_REVIEWED_FILES)).digest('hex'));
  assert.deepEqual(PRIVACY_UI_PROTECTED_EXCEPTIONS, PRIVACY_UI_CODE_PATHS.filter(name =>
    name.startsWith('apps/web/app/(crm)/') || name.startsWith('apps/web/components/site/')));
  for (const row of PRIVACY_UI_REVIEWED_FILES) {
    assert(!CHINA_PROTECTED_PRICING_PATHS.some(prefix => row.path === prefix || row.path.startsWith(prefix + '/')), row.path);
    for (const side of ['before', 'after']) {
      const mode = row[side + 'Mode'], digest = row[side + 'Sha256'];
      assert(mode === null && digest === null || ['100644', '100755'].includes(mode) && /^[a-f0-9]{64}$/.test(digest), row.path);
    }
    assert.notEqual(row.beforeSha256, row.afterSha256, row.path);
  }
});

test('JS and host Python reject a resealed, widened, historical or substituted privacy source receipt', () => {
  const value = plan(), expected = PRIVACY_UI_EXACT_SOURCE_PROOF;
  const cases = [{plan: value, proof: expected, expected: true}];
  for (const key of Object.keys(expected)) {
    const missing = structuredClone(expected); delete missing[key]; cases.push({plan: value, proof: missing, expected: false});
    const changed = structuredClone(expected); changed[key] = Array.isArray(changed[key]) ? [...changed[key], 'apps/web/lib/auth.ts']
      : typeof changed[key] === 'number' ? changed[key] + 1 : String(changed[key]) + 'x';
    cases.push({plan: value, proof: changed, expected: false});
  }
  cases.push({plan: value, proof: {...expected, ignored: true}, expected: false});
  for (const patch of [{runtimeSha: 'a'.repeat(40)}, {runtimeTree: 'a'.repeat(40)},
    {runtimeDiffSha256: 'a'.repeat(64)}, {retainedRuntime: scope.JAPAN_STABILITY_CATALOG_UI_RETAINED_RUNTIME},
    {runtimeFiles: [...value.runtimeFiles, 'apps/web/lib/auth.ts']}, {acceptancePolicy: undefined}, {countAcceptance: undefined}])
    cases.push({plan: {...value, ...patch}, proof: expected, expected: false});
  for (const row of cases) assert.equal(privacyUiSourceProofPassed(row.proof, row.plan), row.expected);
  const child = spawnSync('python3', ['-I', '-B', '-c', String.raw`
import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host','scripts/catalog-next/release-host.py')
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
rows=json.load(sys.stdin)
print(json.dumps({'results':[m.privacy_ui_source_proof_passed(row['proof'],row['plan']) for row in rows],
 'files':sorted(m.PRIVACY_UI_CODE_FILES),'exceptions':m.PRIVACY_UI_PROTECTED_EXCEPTIONS,
 'proof':m.PRIVACY_UI_EXACT_SOURCE_PROOF}))
`], {cwd: root, input: JSON.stringify(cases), encoding: 'utf8', maxBuffer: 1024 * 1024});
  assert.equal(child.status, 0, child.stderr || child.stdout);
  const actual = JSON.parse(child.stdout);
  assert.deepEqual(actual.results, cases.map(row => row.expected));
  assert.deepEqual(actual.files, PRIVACY_UI_CODE_PATHS);
  assert.deepEqual(actual.exceptions, PRIVACY_UI_PROTECTED_EXCEPTIONS);
  assert.deepEqual(actual.proof, expected);
});

test('an unreviewed revision fails before source access, and a same-path byte change is rejected', async () => {
  await assert.rejects(verifyPrivacyUiReviewedSource({plan: {...plan(), runtimeSha: 'a'.repeat(40)},
    git: () => assert.fail('unreviewed revision must not be read')}), /privacy_ui_reviewed_release/);
  const first = PRIVACY_UI_REVIEWED_FILES[0];
  const side = first.beforeSha256 === null ? 'after' : 'before';
  await assert.rejects(verifyPrivacyUiReviewedSource({plan: plan(), git: async args => {
    if (args[0] === 'ls-tree') return args[2] === PRIVACY_UI_RETAINED_RUNTIME && first.beforeSha256 === null
      ? Buffer.alloc(0) : Buffer.from(first[side + 'Mode'] + ' blob ' + '1'.repeat(40) + '\t' + first.path + '\0');
    if (args[0] === 'show') return Buffer.from('changed outside reviewed bytes');
    assert.fail('unexpected git request');
  }}), /privacy_ui_reviewed_bytes/);
});

test('verification and release require all five existing privacy/UI browser journeys on the exact runtime', async () => {
  for (const file of ['verify-china-photo-code.yml', 'catalog-next-china-photo-release.yml']) {
    const source = await fs.readFile(new URL('../.github/workflows/' + file, import.meta.url), 'utf8');
    assert(source.includes("'privacy_ui_required=' + (isPrivacyUiProfile(plan) || isJapanUiPhotoProfile(plan) || isCookieNoticeProfile(plan) || isNumericCountUiProfile(plan) || isStrictNumericCountUiProfile(plan) || isJapanSanctionsUiProfile(plan) || isSelectionCitySharingProfile(plan) || isJapanMiniRelatedCountProfile(plan) || isSelectionSocialPreviewProfile(plan))"));
    const name = '      - name: Verify counter styling and retired analytics removal in existing browser journeys';
    const index = source.indexOf(name); assert(index > 0);
    const step = source.slice(index, source.indexOf('\n      - ', index + name.length));
    assert(step.includes("if: steps.photo_scope.outputs.privacy_ui_required == 'true'"));
    assert(step.includes('set -euo pipefail'));
    assert(step.includes('cd "$RUNNER_TEMP/china-serving-runtime-$PRIVACY_RUNTIME_SHA"'));
    assert(step.includes('export CHROMIUM_PATH="$CHROME_BIN"'));
    for (const journey of ['catalog-sidebar-check', 'crm-mobile-layout', 'qr-gallery-preview', 'review-management', 'site-chat'])
      assert(step.includes('node tests/browser/' + journey + '.mjs'), file + ':' + journey);
    assert(!step.includes('|| true') && !step.includes('continue-on-error'));
    assert(source.includes('name: privacy-counter-ui-fixtures'));
    assert(source.includes('artifacts/mobile-filter-local-chromium/*.png'));
    if (file === 'catalog-next-china-photo-release.yml')
      assert(index < source.indexOf('      - name: Build the verified source and check its image roundtrip'));
  }
});

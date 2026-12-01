import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as scope from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {NUMERIC_COUNT_UI_RETAINED_RUNTIME, NUMERIC_COUNT_UI_RETAINED_IMAGE, NUMERIC_COUNT_UI_CODE_PATHS,
  NUMERIC_COUNT_UI_REVIEWED_FILES, NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF,
  isNumericCountUiProfile, numericCountUiSourceProofPassed, verifyNumericCountUiReviewedSource}
  from '../scripts/catalog-next/numeric-count-ui-code-scope.mjs';
import {COOKIE_NOTICE_EXACT_SOURCE_PROOF, COOKIE_NOTICE_CODE_PATHS, COOKIE_NOTICE_RETAINED_RUNTIME,
  cookieNoticeSourceProofPassed} from '../scripts/catalog-next/cookie-notice-code-scope.mjs';
import {CHINA_PROTECTED_PRICING_PATHS} from '../scripts/catalog-next/serving-compatibility.mjs';
import {readChinaDailyPlans, selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const bound = NUMERIC_COUNT_UI_CODE_PATHS.length > 0;
const plan = () => ({version: 1, market: 'china', minimumYear: 2014,
  codeScope: scope.JAPAN_STABILITY_CODE_SCOPE, retainedRuntime: NUMERIC_COUNT_UI_RETAINED_RUNTIME,
  runtimeFiles: [...NUMERIC_COUNT_UI_CODE_PATHS], acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY,
  countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY,
  ...Object.fromEntries(['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].map(key => [key, NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF[key]]))});
const historicalPlan = () => ({...plan(), retainedRuntime: COOKIE_NOTICE_RETAINED_RUNTIME,
  runtimeFiles: [...COOKIE_NOTICE_CODE_PATHS],
  ...Object.fromEntries(['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].map(key => [key, COOKIE_NOTICE_EXACT_SOURCE_PROOF[key]]))});

test('numeric-only UI keeps accepted release77 authorization and advances plans only as a coordinated successor', async () => {
  const raw = await fs.readFile(new URL('./fixtures/catalog-next/release77-serving-plans.json', import.meta.url));
  assert.equal(hash(raw), '95168ca0a29cb52bc776d3fc825b4d6504a65aec969c581abbb7192dbe9f3342');
  const historical = JSON.parse(raw), accepted = historical.servingPlans.find(value => value.runtimeSha === NUMERIC_COUNT_UI_RETAINED_RUNTIME);
  assert(accepted); assert.equal(cookieNoticeSourceProofPassed(COOKIE_NOTICE_EXACT_SOURCE_PROOF, accepted), true);
  const frozen = JSON.parse(await fs.readFile(new URL('./fixtures/catalog-next/release78-serving-plans.json', import.meta.url)));
  const plans = {pricingPlan: frozen.pricingPlan, servingPlan: frozen.servingPlans[0], servingPlans: frozen.servingPlans};
  assert.deepEqual(plans.pricingPlan, historical.pricingPlan);
  assert.equal(plans.servingPlans.length, 2);
  if (!bound) {
    assert.deepEqual(plans.servingPlans, historical.servingPlans);
    assert.equal(selectChinaDailyServingPlan(plans, accepted.runtimeSha), plans.servingPlans[1]);
    return;
  }
  assert.deepEqual(plans.servingPlan, accepted, 'the accepted code plan becomes the base without rewriting its original transition');
  const next = plans.servingPlans.find(value => value !== plans.servingPlan);
  assert.equal(numericCountUiSourceProofPassed(NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF, next), true);
  assert.equal(selectChinaDailyServingPlan(plans, accepted.runtimeSha), plans.servingPlan);
  assert.equal(selectChinaDailyServingPlan(plans, next.runtimeSha), next);
  for (const key of ['source', 'encyclopedia', 'pricingRuntimeSha', 'pricingRuntimeTree']) assert.deepEqual(next[key], accepted[key]);
  assert(next.pricingToServingFiles.every(name => scope.japanStabilityCompatibilityPaths(next).includes(name)
    || accepted.pricingToServingFiles.includes(name)));
  for (const unknown of ['0'.repeat(40), COOKIE_NOTICE_RETAINED_RUNTIME])
    assert.throws(() => selectChinaDailyServingPlan(plans, unknown), /accepted_runtime/);
});

test('numeric-only source remains closed until exact binding and inherits every accepted functional gate', () => {
  assert.equal(NUMERIC_COUNT_UI_RETAINED_RUNTIME, COOKIE_NOTICE_EXACT_SOURCE_PROOF.runtimeSha);
  assert.equal(NUMERIC_COUNT_UI_RETAINED_IMAGE, 'sha256:fab9d166f88050113d33b6a52e617a75055eb9de41c2fea5cfb1117d83bb39bf');
  assert.equal(cookieNoticeSourceProofPassed(COOKIE_NOTICE_EXACT_SOURCE_PROOF, historicalPlan()), true);
  assert.deepEqual(NUMERIC_COUNT_UI_CODE_PATHS, [...new Set(NUMERIC_COUNT_UI_CODE_PATHS)].sort());
  if (!bound) {
    for (const key of ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'manifestSha256'])
      assert.equal(NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF[key], null);
    assert.equal(NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.files, 0);
    assert.equal(isNumericCountUiProfile(plan()), false);
    assert.equal(scope.isExactJapanStabilityScope(plan()), false);
    assert.throws(() => scope.japanRubPriceDisplayRequired(plan()), /scope/);
    return;
  }
  assert.equal(isNumericCountUiProfile(plan()), true);
  for (const name of ['isExactJapanStabilityScope', 'japanObservedTimingRequired', 'japanPowerOrderRequired',
    'japanSourceNamesRequired', 'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired',
    'japanSourceCountRequired', 'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired',
    'japanSourceSelectionRequired', 'japanNumericCountRequired', 'japanAdmittedPricingRequired', 'japanRubPriceDisplayRequired'])
    assert.equal(scope[name](plan()), true, name);
  assert.equal(scope.japanExactCountRequired(plan()), false);
  assert.equal(scope.japanSourceBoundedIncrementalRequired(plan()), false);
  assert(scope.japanStabilityCompatibilityPaths(historicalPlan()).every(name => scope.japanStabilityCompatibilityPaths(plan()).includes(name)));
  for (const missing of NUMERIC_COUNT_UI_CODE_PATHS)
    assert.equal(scope.isExactJapanStabilityScope({...plan(), runtimeFiles: NUMERIC_COUNT_UI_CODE_PATHS.filter(name => name !== missing)}), false);
});

test('numeric-only manifest cannot rewrite accepted cookie or pricing authorization', async () => {
  for (const [name, digest] of [
    ['cookie-notice-code-scope.mjs', '08c10cd014bbf928b10a3becb6a958d5439e89c17706d83d1abb5a15b762eddd'],
    ['privacy-ui-code-scope.mjs', '955277cc42722d24991cdefb55f584240e075574ac93f60eb76cc1f0ee64d6c1'],
    ['japan-ui-photo-code-scope.mjs', '7c574509293605abc059241354a15f3c34d33e21c0df7916859a95bbef013fa4'],
  ]) assert.equal(hash(await fs.readFile(new URL('../scripts/catalog-next/' + name, import.meta.url))), digest);
  if (bound) {
    assert.equal(NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.files, 16);
    assert(NUMERIC_COUNT_UI_CODE_PATHS.includes('tests/browser/catalog-sidebar-check.mjs'));
    assert.equal(NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.files, NUMERIC_COUNT_UI_REVIEWED_FILES.length);
    assert.equal(NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.manifestSha256, hash(JSON.stringify(NUMERIC_COUNT_UI_REVIEWED_FILES)));
  }
  for (const row of NUMERIC_COUNT_UI_REVIEWED_FILES) {
    assert(!CHINA_PROTECTED_PRICING_PATHS.some(prefix => row.path === prefix || row.path.startsWith(prefix + '/')), row.path);
    assert(!/^(?:data|\.github)\//.test(row.path), row.path);
    for (const side of ['before', 'after']) assert(row[side + 'Mode'] === null && row[side + 'Sha256'] === null
      || ['100644', '100755'].includes(row[side + 'Mode']) && /^[a-f0-9]{64}$/.test(row[side + 'Sha256']), row.path);
    assert.notEqual(row.beforeSha256, row.afterSha256, row.path);
  }
});

test('JS and host reject unbound, partial, widened and substituted numeric-only proof', () => {
  const value = plan(), expected = NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF;
  const cases = [{plan: value, proof: expected, expected: bound}];
  for (const staleProof of [{version: 1, kind: 'numeric-count-ui-source-v1',
    retainedRuntime: '70369b89422f8c32cb0e1c46b74248610be1dec2',
    runtimeSha: '4c448c4740f5d3aba53f8c2263971ae26db0b1f9',
    runtimeTree: 'e9e987a529d1682d350181a291f8654d5df57ead',
    runtimeDiffSha256: 'a80b53c00e1de2a6a1db229448b7ff9ff67a3b45f22db688768ab0c3d5c55def',
    manifestSha256: 'a947c94091bc34c803d7005c01822e27bbc6b7fd82fe1bc8132c46f1ee72d9b0', files: 15},
  {version: 1, kind: 'numeric-count-ui-source-v1',
    retainedRuntime: '70369b89422f8c32cb0e1c46b74248610be1dec2',
    runtimeSha: '737980f3336f1a55dfcca21d75421c4471f6e26a',
    runtimeTree: '40a91f9262bfb040833a931d8571f710400c892e',
    runtimeDiffSha256: 'b611ce2a7c44796880414e74e2adb15957c95fe39dcc649a6266e8fe561c9a2b',
    manifestSha256: 'fdc2cc351d9e5cf60f8d5b90e8ad56b118cd20ec12643880eeb74f0467ff1198', files: 15},
  {version: 1, kind: 'numeric-count-ui-source-v1',
    retainedRuntime: '70369b89422f8c32cb0e1c46b74248610be1dec2',
    runtimeSha: '663d171eb450ec9a8652d4b31267abf4117581a4',
    runtimeTree: '88c81dcda5bd310d8c9b2bdf9cc27d5d25f3d40a',
    runtimeDiffSha256: 'f5f23b5e4a31757f8f99d5aaeff3243c3980c3b215c7d851d4591de967053ead',
    manifestSha256: 'dd2dfaa61b6cdbf4dd88ed20990a1683bccce9ee176d28147865e4332c0a168e', files: 15}]) {
    const stalePlan = {...value, ...Object.fromEntries(['runtimeSha', 'runtimeTree', 'runtimeDiffSha256']
      .map(key => [key, staleProof[key]]))};
    const originalStalePlan = {...stalePlan,
      runtimeFiles: value.runtimeFiles.filter(path => path !== 'tests/browser/catalog-sidebar-check.mjs')};
    cases.push({plan: stalePlan, proof: staleProof, expected: false},
      {plan: value, proof: staleProof, expected: false}, {plan: stalePlan, proof: expected, expected: false},
      {plan: originalStalePlan, proof: staleProof, expected: false}, {plan: originalStalePlan, proof: expected, expected: false});
  }
  for (const key of Object.keys(expected)) {
    const missing = {...expected}; delete missing[key]; cases.push({plan: value, proof: missing, expected: false});
    cases.push({plan: value, proof: {...expected, [key]: typeof expected[key] === 'number' ? expected[key] + 1 : String(expected[key]) + 'x'}, expected: false});
  }
  for (const patch of [{runtimeSha: 'a'.repeat(40)}, {runtimeTree: 'a'.repeat(40)}, {runtimeDiffSha256: 'a'.repeat(64)},
    {retainedRuntime: COOKIE_NOTICE_RETAINED_RUNTIME}, {runtimeFiles: [...value.runtimeFiles, 'apps/web/lib/catalog/ajes-client.ts']},
    {runtimeFiles: [...value.runtimeFiles, 'apps/web/app/(crm)/api/crm/leads/route.ts']},
    {acceptancePolicy: undefined}, {countAcceptance: undefined}]) cases.push({plan: {...value, ...patch}, proof: expected, expected: false});
  for (const missing of NUMERIC_COUNT_UI_CODE_PATHS)
    cases.push({plan: {...value, runtimeFiles: value.runtimeFiles.filter(name => name !== missing)}, proof: expected, expected: false});
  cases.push({plan: value, proof: {...expected, protectedPathExceptions: []}, expected: false},
    {plan: historicalPlan(), proof: expected, expected: false}, {plan: value, proof: COOKIE_NOTICE_EXACT_SOURCE_PROOF, expected: false});
  for (const row of cases) assert.equal(numericCountUiSourceProofPassed(row.proof, row.plan), row.expected);
  const result = spawnSync('python3', ['-I', '-B', '-c', String.raw`
import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host','scripts/catalog-next/release-host.py')
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
rows=json.load(sys.stdin)
print(json.dumps({'results':[m.numeric_count_ui_source_proof_passed(row['proof'],row['plan']) for row in rows],
 'ready':m.numeric_count_ui_binding_ready(),'files':sorted(m.NUMERIC_COUNT_UI_CODE_FILES),
 'proof':m.NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF,'retained':m.NUMERIC_COUNT_UI_RETAINED,'image':m.NUMERIC_COUNT_UI_RETAINED_IMAGE}))
`], {cwd: root, input: JSON.stringify(cases), encoding: 'utf8', maxBuffer: 1024 * 1024});
  assert.equal(result.status, 0, result.stderr);
  const actual = JSON.parse(result.stdout);
  assert.deepEqual(actual.results, cases.map(row => row.expected)); assert.equal(actual.ready, bound);
  assert.deepEqual(actual.files, NUMERIC_COUNT_UI_CODE_PATHS); assert.deepEqual(actual.proof, expected);
  assert.equal(actual.retained, NUMERIC_COUNT_UI_RETAINED_RUNTIME); assert.equal(actual.image, NUMERIC_COUNT_UI_RETAINED_IMAGE);
});

test('unknown numeric-only source rejects before reads and same-path unreviewed bytes cannot pass', async () => {
  for (const runtimeSha of ['a'.repeat(40), '4c448c4740f5d3aba53f8c2263971ae26db0b1f9',
    '737980f3336f1a55dfcca21d75421c4471f6e26a', '663d171eb450ec9a8652d4b31267abf4117581a4'])
    await assert.rejects(verifyNumericCountUiReviewedSource({plan: {...plan(), runtimeSha},
      git: () => assert.fail('unreviewed or stale source read')}), /numeric_count_ui_reviewed_release/);
  if (!bound) {
    await assert.rejects(verifyNumericCountUiReviewedSource({plan: plan(), git: () => assert.fail('unbound source read')}), /numeric_count_ui_reviewed_release/);
    return;
  }
  const first = NUMERIC_COUNT_UI_REVIEWED_FILES[0], side = first.beforeSha256 === null ? 'after' : 'before';
  await assert.rejects(verifyNumericCountUiReviewedSource({plan: plan(), git: async args => {
    if (args[0] === 'ls-tree') return args[2] === NUMERIC_COUNT_UI_RETAINED_RUNTIME && first.beforeSha256 === null
      ? Buffer.alloc(0) : Buffer.from(first[side + 'Mode'] + ' blob ' + '1'.repeat(40) + '\t' + first.path + '\0');
    if (args[0] === 'show') return Buffer.from('changed outside reviewed bytes');
    assert.fail('unexpected source read');
  }}), /numeric_count_ui_reviewed_bytes/);
});

test('required CI and publication keep cookie, privacy, counter and photo recovery gates for the new profile', async () => {
  for (const name of ['verify-china-photo-code.yml', 'catalog-next-china-photo-release.yml']) {
    const source = await fs.readFile(new URL('../.github/workflows/' + name, import.meta.url), 'utf8');
    assert(source.includes("'privacy_ui_required=' + (isPrivacyUiProfile(plan) || isJapanUiPhotoProfile(plan) || isCookieNoticeProfile(plan) || isNumericCountUiProfile(plan) || isStrictNumericCountUiProfile(plan) || isJapanSanctionsUiProfile(plan) || isSelectionCitySharingProfile(plan) || isJapanMiniRelatedCountProfile(plan) || isSelectionSocialPreviewProfile(plan))"));
    assert(source.includes("'cookie_notice_required=' + (isCookieNoticeProfile(plan) || isNumericCountUiProfile(plan) || isStrictNumericCountUiProfile(plan) || isJapanSanctionsUiProfile(plan) || isSelectionCitySharingProfile(plan) || isJapanMiniRelatedCountProfile(plan) || isSelectionSocialPreviewProfile(plan))"));
    assert(source.includes("'numeric_count_ui_required=' + (isNumericCountUiProfile(plan) || isStrictNumericCountUiProfile(plan) || isJapanSanctionsUiProfile(plan) || isSelectionCitySharingProfile(plan) || isJapanMiniRelatedCountProfile(plan) || isSelectionSocialPreviewProfile(plan))"));
    assert(source.includes('{recoveryRequired: isJapanUiPhotoProfile(plan) || isCookieNoticeProfile(plan) || isNumericCountUiProfile(plan) || isStrictNumericCountUiProfile(plan) || isJapanSanctionsUiProfile(plan) || isSelectionCitySharingProfile(plan) || isJapanMiniRelatedCountProfile(plan) || isSelectionSocialPreviewProfile(plan)}'));
    for (const journey of ['catalog-sidebar-check', 'crm-mobile-layout', 'qr-gallery-preview', 'review-management', 'site-chat', 'cookie-notice'])
      assert(source.includes('node tests/browser/' + journey + '.mjs'));
    for (const group of [{title: 'Verify numeric-only count, append, home and mobile flows on the exact runtime',
      required: 'numeric_count_ui_required', sha: 'NUMERIC_UI_SHA', failed: 'numericFixturesFailed',
      journeys: ['catalog-load-more', 'catalog-navigation-recovery', 'home-count', 'mobile-filter-overlays', 'sticky-catalog']},
    {title: 'Verify counter styling and retired analytics removal in existing browser journeys',
      required: 'privacy_ui_required', sha: 'PRIVACY_RUNTIME_SHA', failed: 'privacyFixturesFailed',
      journeys: ['catalog-sidebar-check', 'crm-mobile-layout', 'qr-gallery-preview', 'review-management', 'site-chat']}]) {
      const stepIndex = source.indexOf('      - name: ' + group.title);
      assert(stepIndex >= 0, group.title);
      const step = source.slice(stepIndex).split('\n      - name:')[0];
      assert(step.includes("if: steps.photo_scope.outputs." + group.required + " == 'true'"));
      assert(step.includes('cd "$RUNNER_TEMP/china-serving-runtime-$' + group.sha + '"'));
      assert(step.includes('set -euo pipefail'));
      assert.doesNotMatch(step, /continue-on-error/);
      if (name === 'catalog-next-china-photo-release.yml')
        assert(source.indexOf('      - name: Publish the code with existing China bytes and automatic rollback') > stepIndex);
      const fixtures = group.journeys.map(journey => 'tests/browser/' + journey + '.mjs');
      const aggregation = step.slice(step.indexOf('          ' + group.failed + '=0')).replace(/^ {10}/gm, '').trim();
      assert.equal(aggregation, [group.failed + '=0',
        ...fixtures.map(fixture => 'node ' + fixture + ' || ' + group.failed + '=1'),
        'exit "$' + group.failed + '"'].join('\n'));
      for (const failures of [[], ...fixtures.map(fixture => [fixture]), fixtures]) {
        const result = spawnSync('bash', ['-c', String.raw`
set -euo pipefail
node() {
  printf '%s\n' "$1"
  case " $BROWSER_FIXTURE_FAILURES " in
    *" $1 "*) return 17 ;;
  esac
  return 0
}
` + aggregation], {encoding: 'utf8', timeout: 5000,
          env: {PATH: process.env.PATH, BROWSER_FIXTURE_FAILURES: failures.join(' ')}});
        assert.equal(result.status, failures.length ? 1 : 0, name + ': ' + group.title + ': ' + result.stderr);
        assert.deepEqual(result.stdout.trim().split('\n'), fixtures, name + ': every fixture must run even after a failure');
      }
    }
    assert(source.includes('node --import tsx tests/browser/ajes-pagination.mjs'));
    assert(source.includes('node --import tsx "$GITHUB_WORKSPACE/tests/browser/ajes-pagination.mjs"'));
    assert(source.includes('name: numeric-only-counter-ui-fixtures'));
    if (name === 'verify-china-photo-code.yml') {
      assert(source.includes('      - scripts/catalog-next/numeric-count-ui-code-scope.mjs'));
      assert(source.includes('      - tests/fixtures/catalog-next/release77-serving-plans.json'));
    }
  }
});

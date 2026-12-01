import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as scope from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {COOKIE_NOTICE_RETAINED_RUNTIME, COOKIE_NOTICE_RETAINED_IMAGE, COOKIE_NOTICE_CODE_PATHS,
  COOKIE_NOTICE_REVIEWED_FILES, COOKIE_NOTICE_EXACT_SOURCE_PROOF, COOKIE_NOTICE_PRICING_READ_RECOVERY_PATHS,
  isCookieNoticeProfile, cookieNoticeSourceProofPassed, verifyCookieNoticeReviewedSource}
  from '../scripts/catalog-next/cookie-notice-code-scope.mjs';
import {JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF, JAPAN_UI_PHOTO_CODE_PATHS, JAPAN_UI_PHOTO_RETAINED_RUNTIME, JAPAN_UI_PHOTO_REVIEWED_FILES}
  from '../scripts/catalog-next/japan-ui-photo-code-scope.mjs';
import {CHINA_PROTECTED_PRICING_PATHS} from '../scripts/catalog-next/serving-compatibility.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const bound = COOKIE_NOTICE_CODE_PATHS.length > 0;
const plan = () => ({codeScope: scope.JAPAN_STABILITY_CODE_SCOPE,
  retainedRuntime: COOKIE_NOTICE_RETAINED_RUNTIME, runtimeFiles: [...COOKIE_NOTICE_CODE_PATHS],
  acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY,
  ...Object.fromEntries(['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].map(key => [key, COOKIE_NOTICE_EXACT_SOURCE_PROOF[key]]))});
const uiPlan = () => ({...plan(), retainedRuntime: JAPAN_UI_PHOTO_RETAINED_RUNTIME,
  runtimeFiles: [...JAPAN_UI_PHOTO_CODE_PATHS],
  ...Object.fromEntries(['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].map(key => [key, JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF[key]]))});

test('cookie source stays fail-closed until complete binding, then inherits every Japan UI/photo gate', () => {
  if (!bound) {
    assert.equal(COOKIE_NOTICE_RETAINED_RUNTIME, null); assert.equal(COOKIE_NOTICE_RETAINED_IMAGE, null);
    for (const key of ['retainedRuntime', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'manifestSha256'])
      assert.equal(COOKIE_NOTICE_EXACT_SOURCE_PROOF[key], null);
    assert.equal(COOKIE_NOTICE_EXACT_SOURCE_PROOF.files, 0);
    assert.equal(isCookieNoticeProfile(plan()), false);
    assert.equal(scope.isExactJapanStabilityScope(plan()), false);
    assert.throws(() => scope.japanRubPriceDisplayRequired(plan()), /scope/);
  } else {
    assert.equal(isCookieNoticeProfile(plan()), true);
    assert.equal(COOKIE_NOTICE_EXACT_SOURCE_PROOF.files, COOKIE_NOTICE_REVIEWED_FILES.length);
    assert.equal(COOKIE_NOTICE_EXACT_SOURCE_PROOF.manifestSha256, hash(JSON.stringify(COOKIE_NOTICE_REVIEWED_FILES)));
    assert.match(COOKIE_NOTICE_RETAINED_IMAGE, /^sha256:[a-f0-9]{64}$/);
    for (const name of ['isExactJapanStabilityScope', 'japanObservedTimingRequired', 'japanPowerOrderRequired',
      'japanSourceNamesRequired', 'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired',
      'japanSourceCountRequired', 'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired',
      'japanSourceSelectionRequired', 'japanNumericCountRequired', 'japanAdmittedPricingRequired', 'japanRubPriceDisplayRequired'])
      assert.equal(scope[name](plan()), true, name);
    assert.equal(scope.japanExactCountRequired(plan()), false);
    assert.equal(scope.japanSourceBoundedIncrementalRequired(plan()), false);
    assert(scope.japanStabilityCompatibilityPaths(uiPlan()).every(name => scope.japanStabilityCompatibilityPaths(plan()).includes(name)));
  }
  assert.equal(scope.japanRubPriceDisplayRequired(uiPlan()), true);
  assert.equal(isCookieNoticeProfile(uiPlan()), false);
});

test('pricing read recovery keeps every original cookie blob and protected path unchanged', async () => {
  for (const [name, digest] of [
    ['privacy-ui-code-scope.mjs', '955277cc42722d24991cdefb55f584240e075574ac93f60eb76cc1f0ee64d6c1'],
    ['japan-ui-photo-code-scope.mjs', '7c574509293605abc059241354a15f3c34d33e21c0df7916859a95bbef013fa4'],
  ]) assert.equal(hash(await fs.readFile(new URL('../scripts/catalog-next/' + name, import.meta.url))), digest);
  const originalPaths = [...new Set([...JAPAN_UI_PHOTO_CODE_PATHS, 'apps/web/components/legal/CookieNotice.tsx', 'apps/web/app/(public)/layout.tsx',
    'apps/web/lib/cookie-notice.ts', 'tests/cookie-notice.test.ts',
    'tests/browser/cookie-notice-fixture.tsx', 'tests/browser/cookie-notice.mjs'])].sort();
  assert.deepEqual(COOKIE_NOTICE_PRICING_READ_RECOVERY_PATHS, [
    'apps/web/lib/catalog/ajes-admitted-pricing.ts', 'apps/web/lib/catalog/ajes-client.ts',
    'apps/web/lib/catalog/ajes-critical-read.ts', 'tests/ajes-pricing-read-recovery.test.ts',
  ]);
  const allowed = new Set([...originalPaths, ...COOKIE_NOTICE_PRICING_READ_RECOVERY_PATHS]);
  if (bound) {
    assert.deepEqual(COOKIE_NOTICE_CODE_PATHS, [...allowed].sort());
    assert.equal(COOKIE_NOTICE_CODE_PATHS.length, 25);
    const original = COOKIE_NOTICE_REVIEWED_FILES.filter(row => originalPaths.includes(row.path));
    assert.deepEqual(original.map(row => row.path), originalPaths);
    assert.equal(original.length, 21);
    assert.equal(hash(JSON.stringify(original)), '13b63d52092ccfc5db28b4e52ff48b97e32ec7699dc88f2000643c7ea2eab224');
    const followupRaw = await fs.readFile(new URL('./fixtures/catalog-next/cookie-ui-photo-followup-f732615.json', import.meta.url));
    assert.equal(hash(followupRaw), '22009bf3565ff1c7662fc65ae02a9d10c4ca60faa1dd972ac9507036c578c43f');
    const followup = JSON.parse(followupRaw);
    assert.equal(followup.kind, 'cookie-ui-photo-reviewed-followup-v1');
    assert.equal(followup.baseRuntimeSha, 'd950ae6d8bbb61a76018e5dfadb98471395a9076');
    assert.equal(followup.baseRuntimeTree, '166e76d203c81057f86413ede0547cb265fe6563');
    assert.equal(followup.runtimeSha, 'f732615c11b75220d6d40e1de36c9412d7382491');
    assert.equal(followup.runtimeTree, 'c385d3869f9cda647485ddd76eb4433ff565fcea');
    assert.equal(followup.gitDiffSha256, 'ff39b49511e3d8dcfd493e7c7f8abc0d891301be515504228ca545bc29635d16');
    assert.deepEqual(followup.files.map(row => row.path), [
      'apps/web/components/catalog/CatalogCard.tsx', 'tests/browser/catalog-photo-retry-fixture.tsx',
      'tests/browser/catalog-photo-retry.mjs', 'tests/browser/cookie-notice-fixture.tsx', 'tests/browser/cookie-notice.mjs',
    ]);
    // The failed release72 remains historical. Only its three explicitly
    // reviewed follow-up blobs may differ; its other twelve UI blobs are exact.
    let unchangedUi = 0, followedUi = 0;
    for (const original of JAPAN_UI_PHOTO_REVIEWED_FILES) {
      const actual = COOKIE_NOTICE_REVIEWED_FILES.find(row => row.path === original.path);
      const reviewed = followup.files.find(row => row.path === original.path);
      if (!reviewed) { assert.deepEqual(actual, original); unchangedUi++; continue; }
      assert.equal(reviewed.beforeMode, original.afterMode);
      assert.equal(reviewed.beforeSha256, original.afterSha256);
      assert.deepEqual(actual, {...original, afterMode: reviewed.afterMode, afterSha256: reviewed.afterSha256});
      followedUi++;
    }
    assert.equal(unchangedUi, 12); assert.equal(followedUi, 3);
    for (const reviewed of followup.files) {
      const actual = COOKIE_NOTICE_REVIEWED_FILES.find(row => row.path === reviewed.path);
      assert.equal(actual.afterMode, reviewed.afterMode);
      assert.equal(actual.afterSha256, reviewed.afterSha256);
    }
  }
  for (const row of COOKIE_NOTICE_REVIEWED_FILES) {
    assert(allowed.has(row.path), row.path);
    assert(!CHINA_PROTECTED_PRICING_PATHS.some(prefix => row.path === prefix || row.path.startsWith(prefix + '/')), row.path);
    for (const side of ['before', 'after']) assert(row[side + 'Mode'] === null && row[side + 'Sha256'] === null
      || ['100644', '100755'].includes(row[side + 'Mode']) && /^[a-f0-9]{64}$/.test(row[side + 'Sha256']), row.path);
    assert.notEqual(row.beforeSha256, row.afterSha256, row.path);
  }
});

test('the exact pricing read successor authorizes only four reviewed blobs beyond unchanged f732 UI', async () => {
  const raw = await fs.readFile(new URL('./fixtures/catalog-next/cookie-pricing-read-followup-20261130.json', import.meta.url));
  assert.equal(hash(raw), '1bd6791e1aa6510b740ad9d5e6eeacf39524d692c42be33bd0418c2187288433');
  const followup = JSON.parse(raw);
  assert.equal(followup.version, 1);
  assert.equal(followup.kind, 'cookie-pricing-read-reviewed-followup-v1');
  assert.equal(followup.baseRuntimeSha, 'f732615c11b75220d6d40e1de36c9412d7382491');
  assert.equal(followup.baseRuntimeTree, 'c385d3869f9cda647485ddd76eb4433ff565fcea');
  assert.equal(followup.runtimeSha, COOKIE_NOTICE_EXACT_SOURCE_PROOF.runtimeSha);
  assert.equal(followup.runtimeTree, COOKIE_NOTICE_EXACT_SOURCE_PROOF.runtimeTree);
  assert.equal(followup.gitDiffSha256, '11cfb9cd892a5449f86f7a4749309eed2380e3bf3f86d780d974c242b3f89a7c');
  assert.equal(followup.files.length, 4);
  assert.deepEqual(followup.files.map(row => row.path), COOKIE_NOTICE_PRICING_READ_RECOVERY_PATHS);
  assert.deepEqual(followup.files, COOKIE_NOTICE_REVIEWED_FILES.filter(row => COOKIE_NOTICE_PRICING_READ_RECOVERY_PATHS.includes(row.path)));
  assert.notEqual(followup.baseRuntimeSha, followup.runtimeSha);
});

test('JS and Python reject partial or substituted cookie authorization without borrowing historical proof', () => {
  const expected = COOKIE_NOTICE_EXACT_SOURCE_PROOF, value = plan();
  const cases = [{plan: value, proof: expected, expected: bound}];
  for (const key of Object.keys(expected)) {
    const missing = {...expected}; delete missing[key]; cases.push({plan: value, proof: missing, expected: false});
    cases.push({plan: value, proof: {...expected, [key]: typeof expected[key] === 'number' ? expected[key] + 1 : String(expected[key]) + 'x'}, expected: false});
  }
  for (const patch of [{runtimeSha: 'a'.repeat(40)}, {runtimeTree: 'a'.repeat(40)}, {runtimeDiffSha256: 'a'.repeat(64)},
    {retainedRuntime: 'a'.repeat(40)}, {runtimeFiles: [...value.runtimeFiles, 'apps/web/components/site/CollectionControls.tsx']},
    {acceptancePolicy: undefined}, {countAcceptance: undefined}]) cases.push({plan: {...value, ...patch}, proof: expected, expected: false});
  for (const missing of COOKIE_NOTICE_PRICING_READ_RECOVERY_PATHS)
    cases.push({plan: {...value, runtimeFiles: value.runtimeFiles.filter(name => name !== missing)}, proof: expected, expected: false});
  cases.push({plan: value, proof: {...expected, protectedPathExceptions: []}, expected: false},
    {plan: uiPlan(), proof: expected, expected: false}, {plan: value, proof: JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF, expected: false});
  for (const row of cases) assert.equal(cookieNoticeSourceProofPassed(row.proof, row.plan), row.expected);
  const result = spawnSync('python3', ['-I', '-B', '-c', String.raw`
import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host','scripts/catalog-next/release-host.py')
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
rows=json.load(sys.stdin)
print(json.dumps({'results':[m.cookie_notice_source_proof_passed(row['proof'],row['plan']) for row in rows],
 'ready':m.cookie_notice_binding_ready(),'files':sorted(m.COOKIE_NOTICE_CODE_FILES),
 'proof':m.COOKIE_NOTICE_EXACT_SOURCE_PROOF,'retained':m.COOKIE_NOTICE_RETAINED,'image':m.COOKIE_NOTICE_RETAINED_IMAGE}))
`], {cwd: root, input: JSON.stringify(cases), encoding: 'utf8', maxBuffer: 1024 * 1024});
  assert.equal(result.status, 0, result.stderr);
  const actual = JSON.parse(result.stdout);
  assert.deepEqual(actual.results, cases.map(row => row.expected)); assert.equal(actual.ready, bound);
  assert.deepEqual(actual.files, COOKIE_NOTICE_CODE_PATHS); assert.deepEqual(actual.proof, expected);
  assert.equal(actual.retained, COOKIE_NOTICE_RETAINED_RUNTIME); assert.equal(actual.image, COOKIE_NOTICE_RETAINED_IMAGE);
});

test('unbound or unknown cookie revision rejects before any source read', async () => {
  await assert.rejects(verifyCookieNoticeReviewedSource({plan: {...plan(), runtimeSha: 'a'.repeat(40)},
    git: () => assert.fail('unreviewed cookie source read')}), /cookie_notice_reviewed_release/);
  if (!bound) await assert.rejects(verifyCookieNoticeReviewedSource({plan: plan(),
    git: () => assert.fail('unbound cookie source read')}), /cookie_notice_reviewed_release/);
});

test('required CI and release run exact-runtime cookie browser proof before image build and host contact', async () => {
  for (const file of ['verify-china-photo-code.yml', 'catalog-next-china-photo-release.yml']) {
    const source = await fs.readFile(new URL('../.github/workflows/' + file, import.meta.url), 'utf8');
    assert(source.includes("'cookie_notice_required=' + (isCookieNoticeProfile(plan) || isNumericCountUiProfile(plan) || isStrictNumericCountUiProfile(plan) || isJapanSanctionsUiProfile(plan) || isSelectionCitySharingProfile(plan) || isJapanMiniRelatedCountProfile(plan) || isSelectionSocialPreviewProfile(plan))"));
    const invocation = 'node tests/browser/cookie-notice.mjs';
    const position = source.indexOf(invocation); assert(position > 0);
    const start = source.lastIndexOf('\n      - ', position), end = source.indexOf('\n      - ', position);
    const step = source.slice(start, end);
    assert(step.includes("if: steps.photo_scope.outputs.cookie_notice_required == 'true'"));
    assert(step.includes('set -euo pipefail') && step.includes('cd "$RUNNER_TEMP/china-serving-runtime-'));
    assert(step.includes('COOKIE_NOTICE_REPORT=') && step.includes('COOKIE_NOTICE_ARTIFACT_DIR='));
    assert(!step.includes('|| true') && !step.includes('continue-on-error'));
    for (const suffix of ['--build', '--run']) {
      const action = source.indexOf('scripts/catalog-next/code-entry.mjs ' + suffix);
      if (action >= 0) assert(position < action, file + ':' + suffix);
    }
    assert(source.includes('name: functional-cookie-notice-fixture'));
    assert(source.includes('if-no-files-found: error'));
    if (file === 'verify-china-photo-code.yml') {
      for (const name of [...COOKIE_NOTICE_PRICING_READ_RECOVERY_PATHS,
        'tests/fixtures/catalog-next/cookie-pricing-read-followup-20261130.json'])
        assert(source.includes('      - ' + name + '\n'), 'required CI trigger: ' + name);
      assert(source.includes('node --import tsx scripts/catalog-next/check-photo-runtime-tests.mjs'));
    }
  }
});

import {JAPAN_SANCTIONS_UI_CODE_PATHS, JAPAN_SANCTIONS_UI_RETAINED_RUNTIME, JAPAN_SANCTIONS_UI_REVIEWED_FILES} from '../scripts/catalog-next/japan-sanctions-ui-code-scope.mjs';
import {STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES} from '../scripts/catalog-next/strict-numeric-count-ui-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {checkPhotoRuntimeTests, PHOTO_COMMON_TEST_FILES, JAPAN_RECOVERY_TEST_FILES,JAPAN_COMPLETION_TEST_FILES,JAPAN_COMPLETION_V2_TEST_FILES,JAPAN_USABILITY_TEST_FILES,CRM_CHINA_TEST_FILES,JAPAN_PAGINATION_TEST_FILES,
  JAPAN_SOURCE_PRICE_ORDER_TEST_FILES,JAPAN_SOURCE_PRICE_CANDIDATE_TEST_FILES,JAPAN_PIPELINE_FAILURE_TEST_FILES} from '../scripts/catalog-next/check-photo-runtime-tests.mjs';
import * as runtimeChecks from '../scripts/catalog-next/check-photo-runtime-tests.mjs';
import {COOKIE_NOTICE_CODE_PATHS, COOKIE_NOTICE_RETAINED_RUNTIME, COOKIE_NOTICE_REVIEWED_FILES}
  from '../scripts/catalog-next/cookie-notice-code-scope.mjs';
import {NUMERIC_COUNT_UI_CODE_PATHS, NUMERIC_COUNT_UI_RETAINED_RUNTIME, NUMERIC_COUNT_UI_REVIEWED_FILES}
  from '../scripts/catalog-next/numeric-count-ui-code-scope.mjs';
import {PRIVACY_UI_REVIEWED_FILES} from '../scripts/catalog-next/privacy-ui-code-scope.mjs';
import {JAPAN_UI_PHOTO_REVIEWED_FILES} from '../scripts/catalog-next/japan-ui-photo-code-scope.mjs';
import {CRM_CHINA_CODE_SCOPE, CRM_CHINA_CODE_PATHS, CRM_CHINA_RETAINED_RUNTIME} from '../scripts/catalog-next/crm-china-code-scope.mjs';
import {CRM_JAPAN_PHOTO_CODE_SCOPE, CRM_JAPAN_PHOTO_CODE_PATHS} from '../scripts/catalog-next/crm-japan-photo-code-scope.mjs';
import {JAPAN_PAGINATION_CODE_SCOPE,JAPAN_PAGINATION_CODE_PATHS,JAPAN_PAGINATION_RETAINED_RUNTIME} from '../scripts/catalog-next/japan-pagination-code-scope.mjs';
import {CHINA_RUNTIME_TEST_FILES} from '../scripts/catalog-next/check-runtime-tests.mjs';
import {JAPAN_STABILITY_CODE_SCOPE,JAPAN_STABILITY_SOURCE_PRICE_ORDER_CODE_PATHS,JAPAN_STABILITY_SOURCE_PRICE_CANDIDATE_CODE_PATHS,
  JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,JAPAN_SOURCE_COUNT_POLICY,JAPAN_OBSERVED_TIMING_POLICY,
  JAPAN_STABILITY_PIPELINE_FAILURE_CODE_PATHS, JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_PATHS,
  JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_PATHS, JAPAN_STABILITY_BODY_EVIDENCE_CODE_PATHS,
  JAPAN_STABILITY_CATALOG_UI_CODE_PATHS, JAPAN_STABILITY_CATALOG_UI_RETAINED_RUNTIME, JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS}
  from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {CHINA_PHOTO_CODE_PATHS, CHINA_PHOTO_JAPAN_CODE_PATHS, JAPAN_RECOVERY_CODE_PATHS,
  JAPAN_RECOVERY_RETAINED_RUNTIME,JAPAN_COMPLETION_CODE_PATHS,JAPAN_COMPLETION_RETAINED_RUNTIME,JAPAN_COMPLETION_V2_CODE_PATHS,JAPAN_USABILITY_CODE_PATHS,JAPAN_USABILITY_RETAINED_RUNTIME} from '../scripts/catalog-next/photo-code-scope.mjs';

const aj = ['tests/ajes-japan-only.test.ts', 'tests/ajes-first.test.ts', 'tests/ajes-last.test.ts'];
const power = ['tests/japan-pw-first.test.ts', 'tests/japan-pw-results.test.ts', 'tests/japan-pw-additional.test.ts'];
async function fixture(t, profile = false) {
  const combined = profile === true, usability=profile==='catalog-japan-usability-v1', completionV2=profile==='catalog-japan-completion-v2',
    completion=profile==='catalog-japan-completion-v1'||completionV2||usability,
    japan = profile === 'catalog-japan-recovery-v1'||completion;
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'china-photo-tests-'));
  t.after(() => fs.rm(directory, {recursive: true, force: true}));
  const runtimeRoot = path.join(directory, 'runtime');
  await fs.mkdir(path.join(runtimeRoot, 'tests/helpers'), {recursive: true});
  await fs.mkdir(path.join(runtimeRoot, 'apps/web'), {recursive: true});
  const files = [...new Set([...PHOTO_COMMON_TEST_FILES, ...CHINA_RUNTIME_TEST_FILES, ...aj,
    ...(combined ? power : []), ...(usability?JAPAN_USABILITY_TEST_FILES:completionV2?JAPAN_COMPLETION_V2_TEST_FILES:completion?JAPAN_COMPLETION_TEST_FILES:japan ? JAPAN_RECOVERY_TEST_FILES : [])])];
  for (const name of files) await fs.writeFile(path.join(runtimeRoot, name), 'export const fixtureValue = 1;\n');
  const production = path.join(runtimeRoot, 'apps/web/untouched.ts');
  await fs.writeFile(production, 'original runtime bytes\n');
  await fs.writeFile(path.join(runtimeRoot, 'tests/helpers/offline-fetch.mjs'), 'original offline guard\n');
  const git = args => execFileSync('/usr/bin/git', args, {cwd: runtimeRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
  git(['init', '--quiet']); git(['add', '.']);
  const commit = () => git(['-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', 'commit', '--quiet', '--no-gpg-sign', '-m', 'fixture']);
  commit();
  const plan = {version: 1, market: 'china', codeScope: japan ? profile : combined ? 'catalog-photo-japan-power-v1' : 'catalog-photo-recovery-v1',
    runtimeFiles: [...(usability?JAPAN_USABILITY_CODE_PATHS:completionV2?JAPAN_COMPLETION_V2_CODE_PATHS:completion?JAPAN_COMPLETION_CODE_PATHS:japan ? JAPAN_RECOVERY_CODE_PATHS : combined ? CHINA_PHOTO_JAPAN_CODE_PATHS : CHINA_PHOTO_CODE_PATHS)],
    ...(japan ? {retainedRuntime: usability?JAPAN_USABILITY_RETAINED_RUNTIME:completion?JAPAN_COMPLETION_RETAINED_RUNTIME:JAPAN_RECOVERY_RETAINED_RUNTIME} : {})};
  const refreshPlan = () => Object.assign(plan, {runtimeSha: git(['rev-parse', 'HEAD']).trim(), runtimeTree: git(['rev-parse', 'HEAD^{tree}']).trim()});
  refreshPlan();
  const filename = path.join(runtimeRoot, aj[0]);
  await fs.writeFile(filename, 'export const fixtureValue = 2;\n');
  const patchPath = path.join(directory, 'reviewed.patch');
  await fs.writeFile(patchPath, git(['diff', '--binary', 'HEAD', '--', aj[0]]));
  git(['restore', '--source=HEAD', '--worktree', '--', aj[0]]);
  return {directory, runtimeRoot, files, plan, filename, production, git, patchPath, commit, refreshPlan};
}

test('photo-only runs the complete common and fixed union while the reviewed patch is applied, then restores exact bytes', async t => {
  const f = await fixture(t), events = [];
  // An untracked test cannot join the source-pinned test set through a glob.
  await fs.writeFile(path.join(f.runtimeRoot, 'tests/ajes-unreviewed.test.ts'), 'must never execute\n');
  const expected = [...new Set([...PHOTO_COMMON_TEST_FILES, ...CHINA_RUNTIME_TEST_FILES, ...aj])].sort();
  const result = await checkPhotoRuntimeTests({...f, onProgress: event => events.push(event), runTests: async input => {
    assert.equal(input.runtimeRoot, f.runtimeRoot); assert.deepEqual(input.files, expected);
    assert.equal(await fs.readFile(f.filename, 'utf8'), 'export const fixtureValue = 2;\n');
    assert.equal(await fs.readFile(f.production, 'utf8'), 'original runtime bytes\n');
    return 0;
  }});
  assert.equal(result.passed, true); assert.equal(result.runtimeRestored, true);
  assert.deepEqual(result.testFiles, expected);
  assert.ok(events.length >= 2); assert.ok(events.every(event => JSON.stringify(event.testFiles) === JSON.stringify(expected)));
  assert.equal(await fs.readFile(f.filename, 'utf8'), 'export const fixtureValue = 1;\n');
  assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
  assert.equal(await fs.readFile(path.join(f.runtimeRoot, 'tests/ajes-unreviewed.test.ts'), 'utf8'), 'must never execute\n');
});

for (const profile of ['historical24', 'candidate28', 'candidate28_missing'])
test('source-price native test selection retains historical suite and requires candidate regression: ' + profile, async t => {
  const f = await fixture(t), candidate = profile !== 'historical24';
  const required = candidate ? JAPAN_SOURCE_PRICE_CANDIDATE_TEST_FILES : JAPAN_SOURCE_PRICE_ORDER_TEST_FILES;
  for (const filename of required) {
    await fs.mkdir(path.dirname(path.join(f.runtimeRoot, filename)), {recursive: true});
    try { await fs.writeFile(path.join(f.runtimeRoot, filename), 'export const fixtureValue = 1;\n', {flag: 'wx'}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  f.git(['add', '.']); f.commit(); f.refreshPlan();
  Object.assign(f.plan, {codeScope: JAPAN_STABILITY_CODE_SCOPE,
    retainedRuntime: JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    acceptancePolicy: JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: JAPAN_SOURCE_COUNT_POLICY,
    runtimeFiles: [...(candidate ? JAPAN_STABILITY_SOURCE_PRICE_CANDIDATE_CODE_PATHS : JAPAN_STABILITY_SOURCE_PRICE_ORDER_CODE_PATHS)]});
  if (profile === 'candidate28_missing') {
    f.git(['rm', 'tests/japan-known-power-query.test.ts']); f.commit(); f.refreshPlan();
  }
  let calls = 0;
  const operation = () => checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'must-not-open'), runTests: async ({files}) => {
    calls++;
    assert.deepEqual(files, [...new Set([...required, ...aj])].sort());
    assert.equal(files.includes('tests/japan-known-power-query.test.ts'), candidate);
    for (const retained of JAPAN_SOURCE_PRICE_ORDER_TEST_FILES) assert.ok(files.includes(retained));
    return 0;
  }});
  if (profile === 'candidate28_missing') await assert.rejects(operation(), /china_photo_runtime_tests_test_missing/);
  else assert.equal((await operation()).compatibilityPatchApplied, false);
  assert.equal(calls, profile === 'candidate28_missing' ? 0 : 1);
});

for (const [scope, paths] of [[CRM_CHINA_CODE_SCOPE, CRM_CHINA_CODE_PATHS], [CRM_JAPAN_PHOTO_CODE_SCOPE, CRM_JAPAN_PHOTO_CODE_PATHS]])
for (const outcome of ['success', 'failure', 'missing_status']) test('CRM native suite preserves accepted 077 assertions: ' + scope + '/' + outcome, async t => {
  const f = await fixture(t, 'catalog-japan-completion-v2');
  for (const filename of CRM_CHINA_TEST_FILES) {
    await fs.mkdir(path.dirname(path.join(f.runtimeRoot, filename)), {recursive: true});
    try { await fs.writeFile(path.join(f.runtimeRoot, filename), 'export const fixtureValue = 1;\n', {flag: 'wx'}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  f.git(['add', '.']); f.commit(); f.refreshPlan();
  Object.assign(f.plan, {codeScope: scope, retainedRuntime: CRM_CHINA_RETAINED_RUNTIME, runtimeFiles: [...paths]});
  if (outcome === 'missing_status') { f.git(['rm', 'tests/china-catalog-status.test.ts']); f.commit(); f.refreshPlan(); }
  let calls = 0;
  const operation = () => checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'must-not-open'), runTests: async ({files}) => {
    calls++;
    assert.deepEqual(files, [...new Set([...CRM_CHINA_TEST_FILES, ...aj])].sort());
    assert.ok(files.includes('tests/ajes-empty-page-validation.test.ts'));
    assert.ok(files.includes('tests/catalog-collection-controls.test.ts'));
    assert.ok(files.includes('tests/catalog-photo-retry.test.ts'));
    assert.ok(!files.includes('tests/ajes-power-page.test.ts'), 'b25 tests cannot enter an accepted077 CRM candidate');
    return outcome === 'failure' ? 1 : 0;
  }});
  if (outcome === 'success') assert.equal((await operation()).compatibilityPatchApplied, false);
  else await assert.rejects(operation(), outcome === 'failure' ? /china_photo_runtime_tests_failed/ : /china_photo_runtime_tests_test_missing/);
  assert.equal(calls, outcome === 'missing_status' ? 0 : 1);
});

for (const failure of ['nonzero', 'throw', 'progress'])
  test('photo-only propagates ' + failure + ' and restores the patched test bytes', async t => {
    const f = await fixture(t); let called = false;
    await assert.rejects(checkPhotoRuntimeTests({...f,
      onProgress: () => { if (failure === 'progress') throw Error('fixture_progress_failure'); },
      runTests: async ({files}) => {
        called = true; assert.ok(files.includes('tests/photo-proxy.test.ts'));
        assert.equal(await fs.readFile(f.filename, 'utf8'), 'export const fixtureValue = 2;\n');
        if (failure === 'throw') throw Error('fixture_runner_failure');
        return 1;
      },
    }), failure === 'nonzero' ? /china_runtime_tests_failed/ : /fixture_(?:progress|runner)_failure/);
    assert.equal(called, failure !== 'progress');
    assert.equal(await fs.readFile(f.filename, 'utf8'), 'export const fixtureValue = 1;\n');
    assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
  });

test('combined runs all common and PW tests without opening or applying a compatibility patch', async t => {
  const f = await fixture(t, true), expected = [...new Set([...PHOTO_COMMON_TEST_FILES, ...aj, ...power])].sort();
  const result = await checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'does-not-exist'), runTests: async ({files}) => {
    assert.deepEqual(files, expected);
    assert.equal(await fs.readFile(f.filename, 'utf8'), 'export const fixtureValue = 1;\n');
    assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
    return 0;
  }});
  assert.equal(result.compatibilityPatchApplied, false); assert.equal(result.passed, true);
  assert.deepEqual(result.testFiles, expected); assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
});

for(const scope of ['catalog-japan-recovery-v1','catalog-japan-completion-v1','catalog-japan-completion-v2','catalog-japan-usability-v1'])
test(scope+' runs native retained China, all changed tests and the reviewed AJ suite without a compatibility patch', async t => {
  const f = await fixture(t, scope), events = [];
  await fs.writeFile(path.join(f.runtimeRoot, 'tests/ajes-unreviewed.test.ts'), 'must never execute\n');
  const expected = [...new Set([...(scope==='catalog-japan-usability-v1'?JAPAN_USABILITY_TEST_FILES:scope==='catalog-japan-completion-v2'?JAPAN_COMPLETION_V2_TEST_FILES:scope==='catalog-japan-completion-v1'?JAPAN_COMPLETION_TEST_FILES:JAPAN_RECOVERY_TEST_FILES), ...aj])].sort();
  for (const file of [...CHINA_RUNTIME_TEST_FILES, ...PHOTO_COMMON_TEST_FILES,
    ...JAPAN_RECOVERY_CODE_PATHS.filter(name => name.startsWith('tests/')),
    'tests/ajes-count-progressive.test.ts', 'tests/japan-drive-sql-budget.test.ts',
    'tests/japan-owner-exclusions.test.ts', 'tests/japan-stepwgn-owner-power.test.ts',
    ...(['catalog-japan-completion-v1','catalog-japan-completion-v2','catalog-japan-usability-v1'].includes(scope)?['tests/japan-catalog-city.test.ts','tests/selection-city-persistence.test.ts']:[]),
    ...(['catalog-japan-completion-v2','catalog-japan-usability-v1'].includes(scope)?['tests/ajes-empty-page-validation.test.ts']:[]),
    ...(scope==='catalog-japan-usability-v1'?JAPAN_USABILITY_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.ts$/.test(name)):[])]) {
    assert.ok(expected.includes(file), 'required native assertion file: ' + file);
  }
  const result = await checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'does-not-exist'),
    onProgress: event => events.push(event), runTests: async ({files}) => {
      assert.deepEqual(files, expected);
      assert.equal(await fs.readFile(f.filename, 'utf8'), 'export const fixtureValue = 1;\n');
      assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
      return 0;
    }});
  assert.equal(result.compatibilityPatchApplied, false); assert.equal(result.passed, true);
  assert.deepEqual(result.testFiles, expected);
  assert.ok(events.length >= 2 && events.every(event => event.compatibilityPatchApplied === false));
  assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
});

const catalogUiMandatory = {
  missing_count_display: 'tests/ajes-count-display.test.ts',
  missing_brand_navigation: 'tests/catalog-brand-navigation.test.ts',
  missing_prior_body: 'tests/japan-body-evidence.test.ts',
  missing_prior_literal: 'tests/japan-literal-source-selection.test.ts',
  missing_prior_critical: 'tests/ajes-critical-read-recovery.test.ts',
};
const cookiePricingReadMandatory = {
  missing_pricing_recovery: 'tests/ajes-pricing-read-recovery.test.ts',
  missing_prior_critical: 'tests/ajes-critical-read-recovery.test.ts',
  missing_admitted_pricing: 'tests/ajes-admitted-pricing.test.ts',
  missing_count_context: 'tests/ajes-count-pricing-context.test.ts',
  missing_cookie: 'tests/cookie-notice.test.ts',
  missing_price_display: 'tests/catalog-japan-price-display.test.ts',
  missing_photo_recovery: 'tests/catalog-photo-retry.test.ts',
};
const numericUiMandatory = {...cookiePricingReadMandatory,
  missing_count_display: 'tests/ajes-count-display.test.ts',
  missing_filter_rail: 'tests/catalog-japan-filter-rail.test.ts',
};
for (const outcome of (NUMERIC_COUNT_UI_CODE_PATHS.length > 0
  ? ['success', 'failure', ...Object.keys(numericUiMandatory)] : ['unbound']))
test('numeric-only UI requires its native regressions and every accepted prior gate: ' + outcome, async t => {
  const f = await fixture(t, 'catalog-japan-completion-v2');
  const changedTests = [...PRIVACY_UI_REVIEWED_FILES, ...JAPAN_UI_PHOTO_REVIEWED_FILES,
    ...COOKIE_NOTICE_REVIEWED_FILES, ...NUMERIC_COUNT_UI_REVIEWED_FILES]
    .filter(row => row.afterSha256 !== null && /^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(row.path)).map(row => row.path);
  const required = [...new Set([...runtimeChecks.JAPAN_ADMITTED_PRICING_TEST_FILES, ...changedTests])].sort();
  assert(Object.values(numericUiMandatory).every(name => required.includes(name)));
  for (const filename of required) {
    await fs.mkdir(path.dirname(path.join(f.runtimeRoot, filename)), {recursive: true});
    try { await fs.writeFile(path.join(f.runtimeRoot, filename), 'export const fixtureValue = 1;\n', {flag: 'wx'}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  f.git(['add', '.']); f.commit(); f.refreshPlan();
  Object.assign(f.plan, {codeScope: JAPAN_STABILITY_CODE_SCOPE,
    retainedRuntime: NUMERIC_COUNT_UI_RETAINED_RUNTIME, runtimeFiles: [...NUMERIC_COUNT_UI_CODE_PATHS],
    acceptancePolicy: JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: JAPAN_SOURCE_COUNT_POLICY});
  const missing = numericUiMandatory[outcome];
  if (missing) { f.git(['rm', missing]); f.commit(); f.refreshPlan(); }
  let calls = 0;
  const operation = () => checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'must-not-open'), runTests: async ({files}) => {
    calls++;
    assert.deepEqual(files, [...new Set([...required, ...aj])].sort());
    assert(Object.values(numericUiMandatory).every(name => files.includes(name)));
    return outcome === 'failure' ? 1 : 0;
  }});
  if (outcome === 'unbound') await assert.rejects(operation(), /scope/);
  else if (missing) await assert.rejects(operation(), /china_photo_runtime_tests_test_missing/);
  else if (outcome === 'failure') await assert.rejects(operation(), /china_photo_runtime_tests_failed/);
  else {
    const result = await operation();
    assert.equal(result.passed, true); assert.equal(result.compatibilityPatchApplied, false);
    assert.equal(result.runtimeRestored, true);
  }
  assert.equal(calls, missing || outcome === 'unbound' ? 0 : 1);
  assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
});
const sanctionsMandatory = {...numericUiMandatory,
  missing_sanctions_guide: 'tests/japan-sanctions-guide.test.ts',
  missing_strict_source_count: 'tests/ajes-source-count-display.test.ts'};
for (const outcome of ['success', 'failure', 'missing_sanctions_guide', 'missing_strict_source_count'])
test('sanctions UI requires its own, strict numeric and all earlier native regressions: ' + outcome, async t => {
  const f = await fixture(t, 'catalog-japan-completion-v2');
  const changedTests = [...PRIVACY_UI_REVIEWED_FILES, ...JAPAN_UI_PHOTO_REVIEWED_FILES,
    ...COOKIE_NOTICE_REVIEWED_FILES, ...NUMERIC_COUNT_UI_REVIEWED_FILES, ...STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES, ...JAPAN_SANCTIONS_UI_REVIEWED_FILES]
    .filter(row => row.afterSha256 !== null && /^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(row.path)).map(row => row.path);
  const required = [...new Set([...runtimeChecks.JAPAN_ADMITTED_PRICING_TEST_FILES, ...changedTests])].sort();
  assert(Object.values(sanctionsMandatory).every(name => required.includes(name)));
  for (const filename of required) {
    await fs.mkdir(path.dirname(path.join(f.runtimeRoot, filename)), {recursive: true});
    try { await fs.writeFile(path.join(f.runtimeRoot, filename), 'export const fixtureValue = 1;\n', {flag: 'wx'}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  f.git(['add', '.']); f.commit(); f.refreshPlan();
  Object.assign(f.plan, {codeScope: JAPAN_STABILITY_CODE_SCOPE,
    retainedRuntime: JAPAN_SANCTIONS_UI_RETAINED_RUNTIME, runtimeFiles: [...JAPAN_SANCTIONS_UI_CODE_PATHS],
    acceptancePolicy: JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: JAPAN_SOURCE_COUNT_POLICY});
  const missing = sanctionsMandatory[outcome];
  if (missing) { f.git(['rm', missing]); f.commit(); f.refreshPlan(); }
  let calls = 0;
  const operation = () => checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'must-not-open'), runTests: async ({files}) => {
    calls++;
    assert.deepEqual(files, [...new Set([...required, ...aj])].sort());
    assert(Object.values(sanctionsMandatory).every(name => files.includes(name)));
    return outcome === 'failure' ? 1 : 0;
  }});
  if (outcome === 'unbound') await assert.rejects(operation(), /scope/);
  else if (missing) await assert.rejects(operation(), /china_photo_runtime_tests_test_missing/);
  else if (outcome === 'failure') await assert.rejects(operation(), /china_photo_runtime_tests_failed/);
  else {
    const result = await operation();
    assert.equal(result.passed, true); assert.equal(result.compatibilityPatchApplied, false);
    assert.equal(result.runtimeRestored, true);
  }
  assert.equal(calls, missing || outcome === 'unbound' ? 0 : 1);
  assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
});
for (const outcome of ['success', 'failure', ...Object.keys(cookiePricingReadMandatory)])
test('cookie pricing read recovery requires its regression and every prior native gate: ' + outcome, async t => {
  const f = await fixture(t, 'catalog-japan-completion-v2');
  const changedTests = [...PRIVACY_UI_REVIEWED_FILES, ...JAPAN_UI_PHOTO_REVIEWED_FILES, ...COOKIE_NOTICE_REVIEWED_FILES]
    .filter(row => row.afterSha256 !== null && /^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(row.path)).map(row => row.path);
  const required = [...new Set([...runtimeChecks.JAPAN_ADMITTED_PRICING_TEST_FILES, ...changedTests])].sort();
  assert(Object.values(cookiePricingReadMandatory).every(name => required.includes(name)));
  for (const filename of required) {
    await fs.mkdir(path.dirname(path.join(f.runtimeRoot, filename)), {recursive: true});
    try { await fs.writeFile(path.join(f.runtimeRoot, filename), 'export const fixtureValue = 1;\n', {flag: 'wx'}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  f.git(['add', '.']); f.commit(); f.refreshPlan();
  Object.assign(f.plan, {codeScope: JAPAN_STABILITY_CODE_SCOPE,
    retainedRuntime: COOKIE_NOTICE_RETAINED_RUNTIME, runtimeFiles: [...COOKIE_NOTICE_CODE_PATHS],
    acceptancePolicy: JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: JAPAN_SOURCE_COUNT_POLICY});
  const missing = cookiePricingReadMandatory[outcome];
  if (missing) { f.git(['rm', missing]); f.commit(); f.refreshPlan(); }
  let calls = 0;
  const operation = () => checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'must-not-open'), runTests: async ({files}) => {
    calls++;
    assert.deepEqual(files, [...new Set([...required, ...aj])].sort());
    assert(Object.values(cookiePricingReadMandatory).every(name => files.includes(name)));
    return outcome === 'failure' ? 1 : 0;
  }});
  if (missing) await assert.rejects(operation(), /china_photo_runtime_tests_test_missing/);
  else if (outcome === 'failure') await assert.rejects(operation(), /china_photo_runtime_tests_failed/);
  else {
    const result = await operation();
    assert.equal(result.passed, true); assert.equal(result.compatibilityPatchApplied, false);
    assert.equal(result.runtimeRestored, true);
  }
  assert.equal(calls, missing ? 0 : 1);
  assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
});
for (const outcome of ['success', 'failure', 'missing_admission', 'missing_count_context'])
test('admitted pricing retains all UI/native gates and requires its new regressions: ' + outcome, async t => {
  const f = await fixture(t, 'catalog-japan-completion-v2');
  const required = runtimeChecks.JAPAN_ADMITTED_PRICING_TEST_FILES;
  assert(Object.isFrozen(required));
  assert(runtimeChecks.JAPAN_CATALOG_UI_TEST_FILES.every(file => required.includes(file)));
  assert(JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name))
    .every(file => required.includes(file)));
  for (const filename of required) {
    await fs.mkdir(path.dirname(path.join(f.runtimeRoot, filename)), {recursive: true});
    try { await fs.writeFile(path.join(f.runtimeRoot, filename), 'export const fixtureValue = 1;\n', {flag: 'wx'}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  f.git(['add', '.']); f.commit(); f.refreshPlan();
  Object.assign(f.plan, {codeScope: JAPAN_STABILITY_CODE_SCOPE,
    retainedRuntime: JAPAN_STABILITY_CATALOG_UI_RETAINED_RUNTIME,
    runtimeFiles: [...JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS],
    acceptancePolicy: JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: JAPAN_SOURCE_COUNT_POLICY});
  const missing = outcome === 'missing_admission' ? 'tests/ajes-admitted-pricing.test.ts'
    : outcome === 'missing_count_context' ? 'tests/ajes-count-pricing-context.test.ts' : null;
  if (missing) { f.git(['rm', missing]); f.commit(); f.refreshPlan(); }
  let calls = 0;
  const operation = () => checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'must-not-open'), runTests: async ({files}) => {
    calls++; assert.deepEqual(files, [...new Set([...required, ...aj])].sort());
    return outcome === 'failure' ? 1 : 0;
  }});
  if (missing) await assert.rejects(operation(), /china_photo_runtime_tests_test_missing/);
  else if (outcome === 'failure') await assert.rejects(operation(), /china_photo_runtime_tests_failed/);
  else {
    const result = await operation();
    assert.equal(result.passed, true); assert.equal(result.compatibilityPatchApplied, false);
    assert.equal(result.runtimeRestored, true);
  }
  assert.equal(calls, missing ? 0 : 1);
  assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
});
for (const outcome of ['success', 'failure', ...Object.keys(catalogUiMandatory)])
test('catalog UI narrow delta retains the full R6 native suite: ' + outcome, async t => {
  const f = await fixture(t, 'catalog-japan-completion-v2');
  const required = runtimeChecks.JAPAN_CATALOG_UI_TEST_FILES;
  const preceding = runtimeChecks.JAPAN_BODY_EVIDENCE_TEST_FILES;
  assert(Object.isFrozen(required));
  assert(preceding.every(file => required.includes(file)));
  assert(JAPAN_STABILITY_CATALOG_UI_CODE_PATHS.filter(name => /^tests\/[^/]+\.test\.ts$/.test(name))
    .every(file => required.includes(file)));
  for (const filename of required) {
    await fs.mkdir(path.dirname(path.join(f.runtimeRoot, filename)), {recursive: true});
    try { await fs.writeFile(path.join(f.runtimeRoot, filename), 'export const fixtureValue = 1;\n', {flag: 'wx'}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  f.git(['add', '.']); f.commit(); f.refreshPlan();
  Object.assign(f.plan, {codeScope: JAPAN_STABILITY_CODE_SCOPE,
    retainedRuntime: JAPAN_STABILITY_CATALOG_UI_RETAINED_RUNTIME,
    runtimeFiles: [...JAPAN_STABILITY_CATALOG_UI_CODE_PATHS],
    acceptancePolicy: JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: JAPAN_SOURCE_COUNT_POLICY});
  const missing = catalogUiMandatory[outcome];
  if (missing) { f.git(['rm', missing]); f.commit(); f.refreshPlan(); }
  let calls = 0;
  const operation = () => checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'must-not-open'), runTests: async ({files}) => {
    calls++;
    assert.deepEqual(files, [...new Set([...required, ...aj])].sort());
    assert(Object.values(catalogUiMandatory).every(file => files.includes(file)));
    return outcome === 'failure' ? 1 : 0;
  }});
  if (missing) await assert.rejects(operation(), /china_photo_runtime_tests_test_missing/);
  else if (outcome === 'failure') await assert.rejects(operation(), /china_photo_runtime_tests_failed/);
  else {
    const result = await operation();
    assert.equal(result.passed, true); assert.equal(result.compatibilityPatchApplied, false);
    assert.equal(result.runtimeRestored, true);
  }
  assert.equal(calls, missing ? 0 : 1);
  assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
});

for(const scope of ['catalog-japan-recovery-v1','catalog-japan-completion-v1','catalog-japan-completion-v2','catalog-japan-usability-v1'])
for (const failure of ['nonzero', 'throw', 'progress'])
  test(scope+' propagates ' + failure + ' without reporting a false native success', async t => {
    const f = await fixture(t, scope), events = []; let calls = 0;
    await assert.rejects(checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'does-not-exist'),
      onProgress: event => { events.push(event); if (failure === 'progress') throw Error('fixture_progress_failure'); },
      runTests: async () => { calls++; if (failure === 'throw') throw Error('fixture_runner_failure'); return 1; }}),
    failure === 'nonzero' ? /china_photo_runtime_tests_failed/ : /fixture_(?:runner|progress)_failure/);
    assert.equal(calls, failure === 'progress' ? 0 : 1);
    assert.equal(events.some(event => event.passed === true), false);
    assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
  });

for(const scope of ['catalog-japan-recovery-v1','catalog-japan-completion-v1','catalog-japan-completion-v2','catalog-japan-usability-v1'])
for (const missing of ['tests/japan-source-power.test.ts', 'tests/home-japan-preview.test.ts',
  'tests/catalog-next-query-index.test.ts', 'tests/ajes-count-progressive.test.ts'])
  test(scope+' refuses missing required native test ' + missing, async t => {
    const f = await fixture(t, scope);
    f.git(['rm', '--', missing]); f.commit(); f.refreshPlan(); let calls = 0;
    await assert.rejects(checkPhotoRuntimeTests({...f, runTests: async () => { calls++; return 0; }}), /china_photo_runtime_tests_test_missing/);
    assert.equal(calls, 0);
  });

for(const scope of ['catalog-japan-recovery-v1','catalog-japan-completion-v1','catalog-japan-completion-v2','catalog-japan-usability-v1'])
test(scope+' refuses a different retained base before invoking native tests', async t => {
  const f = await fixture(t, scope); let calls = 0;
  await assert.rejects(checkPhotoRuntimeTests({...f, plan: {...f.plan, retainedRuntime: '0'.repeat(40)},
    runTests: async () => { calls++; return 0; }}), /china_photo_scope_retained_runtime/);
  assert.equal(calls, 0);
});

test('completion v2 cannot omit its new empty-page regression from the immutable source',async t=>{
  const f=await fixture(t,'catalog-japan-completion-v2');
  f.git(['rm','--','tests/ajes-empty-page-validation.test.ts']);f.commit();f.refreshPlan();let calls=0;
  await assert.rejects(checkPhotoRuntimeTests({...f,runTests:async()=>{calls++;return 0;}}),/china_photo_runtime_tests_test_missing/);
  assert.equal(calls,0);
});

for (const failure of ['nonzero', 'throw']) test('combined propagates ' + failure + ' without a false success report', async t => {
  const f = await fixture(t, true), events = [];
  await assert.rejects(checkPhotoRuntimeTests({...f, onProgress: event => events.push(event), runTests: async () => {
    if (failure === 'throw') throw Error('fixture_runner_failure');
    return 1;
  }}), failure === 'throw' ? /fixture_runner_failure/ : /china_photo_runtime_tests_failed/);
  assert.equal(events.some(event => event.passed === true), false);
  assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
});

for (const missing of ['aj-group', 'pw-group', 'one-reviewed-pw', 'common'])
  test('missing ' + missing + ' fails before patching or invoking tests', async t => {
    const f = await fixture(t, true);
    const remove = missing === 'aj-group' ? aj : missing === 'pw-group' ? power
      : missing === 'one-reviewed-pw' ? ['tests/japan-pw-first.test.ts'] : ['tests/photo-proxy.test.ts'];
    f.git(['rm', '--', ...remove]); f.commit(); f.refreshPlan();
    let calls = 0;
    await assert.rejects(checkPhotoRuntimeTests({...f, runTests: async () => { calls++; return 0; }}),
      /china_photo_runtime_tests_(?:aj_tests_missing|power_tests_missing|test_missing)/);
    assert.equal(calls, 0); assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
  });

test('unknown scopes, missing scope, relabelled file sets, wrong source and dirty checkout cannot reach tests', async t => {
  const f = await fixture(t); let calls = 0;
  const runTests = async () => { calls++; return 0; };
  for (const codeScope of [undefined, 'caller-chosen-scope'])
    await assert.rejects(checkPhotoRuntimeTests({...f, plan: {...f.plan, codeScope}, runTests}), /china_photo_runtime_tests_scope/);
  await assert.rejects(checkPhotoRuntimeTests({...f, plan: {...f.plan, codeScope: 'catalog-photo-japan-power-v1'}, runTests}), /china_photo_scope_files/);
  await assert.rejects(checkPhotoRuntimeTests({...f, plan: {...f.plan, runtimeSha: '0'.repeat(40)}, runTests}), /china_runtime_tests_identity/);
  await fs.writeFile(f.production, 'pre-existing edit\n');
  await assert.rejects(checkPhotoRuntimeTests({...f, runTests}), /china_runtime_tests_git_failed/);
  assert.equal(calls, 0); assert.equal(await fs.readFile(f.production, 'utf8'), 'pre-existing edit\n');
  assert.equal(await fs.readFile(f.filename, 'utf8'), 'export const fixtureValue = 1;\n');
});

for (const scope of [false, 'catalog-japan-recovery-v1','catalog-japan-completion-v1','catalog-japan-completion-v2'])
test('a test cannot change production bytes and receive a passing result, and its edit is not erased: ' + scope, async t => {
  const f = await fixture(t, scope);
  await assert.rejects(checkPhotoRuntimeTests({...f, runTests: async () => {
    await fs.writeFile(f.production, 'unexpected runtime edit\n'); return 0;
  }}), /china_runtime_tests_git_failed/);
  assert.equal(await fs.readFile(f.filename, 'utf8'), 'export const fixtureValue = 1;\n');
  assert.equal(await fs.readFile(f.production, 'utf8'), 'unexpected runtime edit\n');
});


for(const missing of JAPAN_USABILITY_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.ts$/.test(name)))
test('usability source cannot omit its reviewed native regression '+missing,async t=>{
 const f=await fixture(t,'catalog-japan-usability-v1');
 f.git(['rm','--',missing]);f.commit();f.refreshPlan();let calls=0;
 await assert.rejects(checkPhotoRuntimeTests({...f,runTests:async()=>{calls++;return 0;}}),/china_photo_runtime_tests_test_missing/);
 assert.equal(calls,0);
});

for(const outcome of ['success','failure','missing_refill','missing_crm','missing_photo'])
test('pagination24 retains all a5ca native guards and makes changed tests mandatory: '+outcome,async t=>{
  const f=await fixture(t,'catalog-japan-completion-v2');
  for(const filename of JAPAN_PAGINATION_TEST_FILES){
    await fs.mkdir(path.dirname(path.join(f.runtimeRoot,filename)),{recursive:true});
    try{await fs.writeFile(path.join(f.runtimeRoot,filename),'export const fixtureValue = 1;\n',{flag:'wx'});}
    catch(error){if(error.code!=='EEXIST')throw error;}
  }
  f.git(['add','.']);f.commit();f.refreshPlan();
  Object.assign(f.plan,{codeScope:JAPAN_PAGINATION_CODE_SCOPE,retainedRuntime:JAPAN_PAGINATION_RETAINED_RUNTIME,runtimeFiles:[...JAPAN_PAGINATION_CODE_PATHS]});
  const missing={missing_refill:'tests/ajes-filtered-page.test.ts',missing_crm:'tests/china-catalog-status.test.ts',missing_photo:'tests/catalog-photo-retry.test.ts'}[outcome];
  if(missing){f.git(['rm',missing]);f.commit();f.refreshPlan();}
  let calls=0;
  const operation=()=>checkPhotoRuntimeTests({...f,patchPath:path.join(f.directory,'must-not-open'),runTests:async({files})=>{
    calls++;assert.deepEqual(files,[...new Set([...JAPAN_PAGINATION_TEST_FILES,...aj])].sort());
    for(const filename of CRM_CHINA_TEST_FILES)assert.ok(files.includes(filename));
    for(const filename of JAPAN_PAGINATION_CODE_PATHS.filter(name=>/^tests\/[^/]+\.test\.ts$/.test(name)))assert.ok(files.includes(filename));
    assert.ok(!files.includes('tests/ajes-power-page.test.ts'));
    return outcome==='failure'?1:0;
  }});
  if(outcome==='success')assert.equal((await operation()).compatibilityPatchApplied,false);
  else await assert.rejects(operation(),outcome==='failure'?/china_photo_runtime_tests_failed/:/china_photo_runtime_tests_test_missing/);
  assert.equal(calls,missing?0:1);
});

for (const missing of [null, 'tests/ajes-catalog-failure-diagnostic.test.ts', 'tests/japan-source-selection-completeness.test.ts'])
test('pipeline observation keeps diagnostic and prior completeness tests mandatory: ' + (missing || 'success'), async t => {
  const f = await fixture(t, 'catalog-japan-completion-v2');
  for (const filename of JAPAN_PIPELINE_FAILURE_TEST_FILES) {
    await fs.mkdir(path.dirname(path.join(f.runtimeRoot, filename)), {recursive: true});
    try { await fs.writeFile(path.join(f.runtimeRoot, filename), 'export const fixtureValue = 1;\n', {flag: 'wx'}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  f.git(['add', '.']); f.commit(); f.refreshPlan();
  Object.assign(f.plan, {codeScope: JAPAN_STABILITY_CODE_SCOPE,
    retainedRuntime: JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    runtimeFiles: [...JAPAN_STABILITY_PIPELINE_FAILURE_CODE_PATHS],
    acceptancePolicy: JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: JAPAN_SOURCE_COUNT_POLICY});
  if (missing) { f.git(['rm', missing]); f.commit(); f.refreshPlan(); }
  let calls = 0;
  const operation = () => checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'must-not-open'), runTests: async ({files}) => {
    calls++; assert.deepEqual(files, [...new Set([...JAPAN_PIPELINE_FAILURE_TEST_FILES, ...aj])].sort());
    return 0;
  }});
  if (missing) await assert.rejects(operation(), /china_photo_runtime_tests_test_missing/);
  else assert.equal((await operation()).compatibilityPatchApplied, false);
  assert.equal(calls, missing ? 0 : 1);
});

for (const outcome of ['success', 'failure', 'missing_http', 'missing_ssr', 'missing_pipeline', 'missing_completeness', 'missing_receipt'])
test('HTTP receipt successor retains the native pipeline, source and SSR checks: ' + outcome, async t => {
  const f = await fixture(t, 'catalog-japan-completion-v2');
  for (const filename of JAPAN_PIPELINE_FAILURE_TEST_FILES) {
    await fs.mkdir(path.dirname(path.join(f.runtimeRoot, filename)), {recursive: true});
    try { await fs.writeFile(path.join(f.runtimeRoot, filename), 'export const fixtureValue = 1;\n', {flag: 'wx'}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  f.git(['add', '.']); f.commit(); f.refreshPlan();
  Object.assign(f.plan, {codeScope: JAPAN_STABILITY_CODE_SCOPE,
    retainedRuntime: JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    runtimeFiles: [...JAPAN_STABILITY_PIPELINE_FAILURE_CODE_PATHS,
      'apps/web/lib/catalog/ajes-read-receipt.ts', 'apps/web/lib/catalog/ajes-ssr-read-evidence.ts',
      'tests/ajes-ssr-read-evidence.test.ts'].sort(),
    acceptancePolicy: JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: JAPAN_SOURCE_COUNT_POLICY});
  const mandatory = {
    missing_http: 'tests/ajes-http-failure-diagnostic.test.ts',
    missing_ssr: 'tests/ajes-ssr-read-evidence.test.ts',
    missing_pipeline: 'tests/ajes-catalog-failure-diagnostic.test.ts',
    missing_completeness: 'tests/japan-source-selection-completeness.test.ts',
    missing_receipt: 'tests/ajes-read-receipt.test.ts',
  }, missing = mandatory[outcome];
  if (missing) { f.git(['rm', missing]); f.commit(); f.refreshPlan(); }
  let calls = 0;
  const operation = () => checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'must-not-open'), runTests: async ({files}) => {
    calls++;
    assert.deepEqual(files, [...new Set([...runtimeChecks.JAPAN_HTTP_FAILURE_TEST_FILES, ...aj])].sort());
    assert(JAPAN_PIPELINE_FAILURE_TEST_FILES.every(file => files.includes(file)));
    assert(Object.values(mandatory).every(file => files.includes(file)));
    return outcome === 'failure' ? 1 : 0;
  }});
  if (missing) await assert.rejects(operation(), /china_photo_runtime_tests_test_missing/);
  else if (outcome === 'failure') await assert.rejects(operation(), /china_photo_runtime_tests_failed/);
  else {
    const result = await operation();
    assert.equal(result.passed, true);
    assert.equal(result.compatibilityPatchApplied, false);
    assert.equal(result.runtimeRestored, true);
  }
  assert.equal(calls, missing ? 0 : 1);
});

const storageRetryMandatory = {
  missing_retry: 'tests/ajes-storage-read-retry.test.ts',
  missing_regcloud: 'tests/regcloud-storage-compatibility.test.ts',
  missing_fairness: 'tests/storage-read-fairness.test.ts',
  missing_performance: 'tests/performance-regression.test.ts',
  missing_receipt: 'tests/ajes-read-receipt.test.ts',
};
for (const outcome of ['success', 'failure', ...Object.keys(storageRetryMandatory)])
test('storage read retry successor requires shared-storage neighbors and prior native checks: ' + outcome, async t => {
  const f = await fixture(t, 'catalog-japan-completion-v2');
  const expected = [...new Set([...runtimeChecks.JAPAN_HTTP_FAILURE_TEST_FILES,
    ...Object.values(storageRetryMandatory), ...aj])].sort();
  for (const filename of expected) {
    await fs.mkdir(path.dirname(path.join(f.runtimeRoot, filename)), {recursive: true});
    try { await fs.writeFile(path.join(f.runtimeRoot, filename), 'export const fixtureValue = 1;\n', {flag: 'wx'}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  f.git(['add', '.']); f.commit(); f.refreshPlan();
  Object.assign(f.plan, {codeScope: JAPAN_STABILITY_CODE_SCOPE,
    retainedRuntime: JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    runtimeFiles: [...JAPAN_STABILITY_PIPELINE_FAILURE_CODE_PATHS,
      'apps/web/lib/catalog/ajes-read-receipt.ts', 'apps/web/lib/catalog/ajes-ssr-read-evidence.ts',
      'tests/ajes-ssr-read-evidence.test.ts', 'apps/web/lib/data.ts',
      'apps/web/lib/catalog/ajes-runtime.ts', 'tests/ajes-storage-read-retry.test.ts'].sort(),
    acceptancePolicy: JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: JAPAN_SOURCE_COUNT_POLICY});
  const missing = storageRetryMandatory[outcome];
  if (missing) { f.git(['rm', missing]); f.commit(); f.refreshPlan(); }
  let calls = 0;
  const operation = () => checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'must-not-open'), runTests: async ({files}) => {
    calls++;
    assert.deepEqual(files, expected);
    assert.deepEqual(files, [...new Set([...runtimeChecks.JAPAN_STORAGE_READ_RETRY_TEST_FILES, ...aj])].sort());
    assert(runtimeChecks.JAPAN_HTTP_FAILURE_TEST_FILES.every(file => files.includes(file)));
    for (const name of ['tests/catalog-collection-controls.test.ts', 'tests/ajes-retired-tables.test.ts',
      'tests/ajes-disabled-response.test.ts', 'tests/ajes-read-receipt.test.ts']) assert(files.includes(name));
    return outcome === 'failure' ? 1 : 0;
  }});
  if (missing) await assert.rejects(operation(), /china_photo_runtime_tests_test_missing/);
  else if (outcome === 'failure') await assert.rejects(operation(), /china_photo_runtime_tests_failed/);
  else {
    const result = await operation();
    assert.equal(result.passed, true);
    assert.equal(result.compatibilityPatchApplied, false);
    assert.equal(result.runtimeRestored, true);
  }
  assert.equal(calls, missing ? 0 : 1);
  assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
  assert.equal(await fs.readFile(f.production, 'utf8'), 'original runtime bytes\n');
});


for (const outcome of ['success', 'failure', 'missing_critical', 'missing_prior_ssr'])
test('critical-read recovery explicitly requires the new native regression and every HTTP52 check: ' + outcome, async t => {
  const f = await fixture(t, 'catalog-japan-completion-v2');
  const required = runtimeChecks.JAPAN_CRITICAL_READ_RECOVERY_TEST_FILES;
  const added = 'tests/ajes-critical-read-recovery.test.ts';
  assert.deepEqual(required.filter(file => !runtimeChecks.JAPAN_HTTP_FAILURE_TEST_FILES.includes(file)), [added]);
  assert(runtimeChecks.JAPAN_HTTP_FAILURE_TEST_FILES.every(file => required.includes(file)));
  for (const filename of required) {
    await fs.mkdir(path.dirname(path.join(f.runtimeRoot, filename)), {recursive: true});
    try { await fs.writeFile(path.join(f.runtimeRoot, filename), 'export const fixtureValue = 1;\n', {flag: 'wx'}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  f.git(['add', '.']); f.commit(); f.refreshPlan();
  Object.assign(f.plan, {codeScope: JAPAN_STABILITY_CODE_SCOPE,
    retainedRuntime: JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    runtimeFiles: [...JAPAN_STABILITY_CRITICAL_READ_RECOVERY_CODE_PATHS],
    acceptancePolicy: JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: JAPAN_SOURCE_COUNT_POLICY});
  const missing = {missing_critical: added, missing_prior_ssr: 'tests/ajes-ssr-read-evidence.test.ts'}[outcome];
  if (missing) { f.git(['rm', missing]); f.commit(); f.refreshPlan(); }
  let calls = 0;
  const operation = () => checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'must-not-open'), runTests: async ({files}) => {
    calls++;
    assert.deepEqual(files, [...new Set([...required, ...aj])].sort());
    assert(runtimeChecks.JAPAN_HTTP_FAILURE_TEST_FILES.every(file => files.includes(file)));
    assert(files.includes(added));
    return outcome === 'failure' ? 1 : 0;
  }});
  if (missing) await assert.rejects(operation(), /china_photo_runtime_tests_test_missing/);
  else if (outcome === 'failure') await assert.rejects(operation(), /china_photo_runtime_tests_failed/);
  else {
    const result = await operation();
    assert.equal(result.passed, true);
    assert.equal(result.compatibilityPatchApplied, false);
    assert.equal(result.runtimeRestored, true);
  }
  assert.equal(calls, missing ? 0 : 1);
  assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
});

const literalRestoreMandatory = {
  missing_literal: 'tests/japan-literal-source-selection.test.ts',
  missing_models: 'tests/model-directory-markets.test.ts',
  missing_filtered: 'tests/ajes-filtered-page.test.ts',
  missing_ajes_models: 'tests/ajes-model-loader.test.ts',
  missing_critical: 'tests/ajes-critical-read-recovery.test.ts',
  missing_prior_ssr: 'tests/ajes-ssr-read-evidence.test.ts',
};
for (const outcome of ['success', 'failure', ...Object.keys(literalRestoreMandatory)])
test('literal-source restoration requires model, literal and every preceding native check: ' + outcome, async t => {
  const f = await fixture(t, 'catalog-japan-completion-v2');
  const required = runtimeChecks.JAPAN_LITERAL_SOURCE_SELECTION_TEST_FILES;
  const preceding = runtimeChecks.JAPAN_CRITICAL_READ_RECOVERY_TEST_FILES;
  assert.deepEqual(required.filter(file => !preceding.includes(file)),
    ['tests/japan-literal-source-selection.test.ts', 'tests/model-directory-markets.test.ts']);
  assert(preceding.every(file => required.includes(file)));
  for (const filename of required) {
    await fs.mkdir(path.dirname(path.join(f.runtimeRoot, filename)), {recursive: true});
    try { await fs.writeFile(path.join(f.runtimeRoot, filename), 'export const fixtureValue = 1;\n', {flag: 'wx'}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  f.git(['add', '.']); f.commit(); f.refreshPlan();
  Object.assign(f.plan, {codeScope: JAPAN_STABILITY_CODE_SCOPE,
    retainedRuntime: JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    runtimeFiles: [...JAPAN_STABILITY_LITERAL_SOURCE_SELECTION_CODE_PATHS],
    acceptancePolicy: JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: JAPAN_SOURCE_COUNT_POLICY});
  const missing = literalRestoreMandatory[outcome];
  if (missing) { f.git(['rm', missing]); f.commit(); f.refreshPlan(); }
  let calls = 0;
  const operation = () => checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'must-not-open'), runTests: async ({files}) => {
    calls++;
    assert.deepEqual(files, [...new Set([...required, ...aj])].sort());
    assert(preceding.every(file => files.includes(file)));
    assert(Object.values(literalRestoreMandatory).every(file => files.includes(file)));
    return outcome === 'failure' ? 1 : 0;
  }});
  if (missing) await assert.rejects(operation(), /china_photo_runtime_tests_test_missing/);
  else if (outcome === 'failure') await assert.rejects(operation(), /china_photo_runtime_tests_failed/);
  else {
    const result = await operation();
    assert.equal(result.passed, true);
    assert.equal(result.compatibilityPatchApplied, false);
    assert.equal(result.runtimeRestored, true);
  }
  assert.equal(calls, missing ? 0 : 1);
  assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
});

const bodyEvidenceMandatory = {
  missing_body: 'tests/japan-body-evidence.test.ts',
  missing_pickup_markets: 'tests/catalog-pickup-markets.test.ts',
  missing_source_page: 'tests/ajes-source-selection-page.test.ts',
  missing_prior_literal: 'tests/japan-literal-source-selection.test.ts',
  missing_prior_critical: 'tests/ajes-critical-read-recovery.test.ts',
};
for (const outcome of ['success', 'failure', ...Object.keys(bodyEvidenceMandatory)])
test('body evidence requires its native regression and every preceding native check: ' + outcome, async t => {
  const f = await fixture(t, 'catalog-japan-completion-v2');
  const required = runtimeChecks.JAPAN_BODY_EVIDENCE_TEST_FILES;
  const preceding = runtimeChecks.JAPAN_LITERAL_SOURCE_SELECTION_TEST_FILES;
  assert(Object.isFrozen(required));
  assert.deepEqual(required.filter(file => !preceding.includes(file)),
    ['tests/catalog-pickup-markets.test.ts', 'tests/japan-body-evidence.test.ts']);
  assert(preceding.every(file => required.includes(file)));
  for (const filename of required) {
    await fs.mkdir(path.dirname(path.join(f.runtimeRoot, filename)), {recursive: true});
    try { await fs.writeFile(path.join(f.runtimeRoot, filename), 'export const fixtureValue = 1;\n', {flag: 'wx'}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  f.git(['add', '.']); f.commit(); f.refreshPlan();
  Object.assign(f.plan, {codeScope: JAPAN_STABILITY_CODE_SCOPE,
    retainedRuntime: JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME,
    runtimeFiles: [...JAPAN_STABILITY_BODY_EVIDENCE_CODE_PATHS],
    acceptancePolicy: JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: JAPAN_SOURCE_COUNT_POLICY});
  const missing = bodyEvidenceMandatory[outcome];
  if (missing) { f.git(['rm', missing]); f.commit(); f.refreshPlan(); }
  let calls = 0;
  const operation = () => checkPhotoRuntimeTests({...f, patchPath: path.join(f.directory, 'must-not-open'), runTests: async ({files}) => {
    calls++;
    assert.deepEqual(files, [...new Set([...required, ...aj])].sort());
    assert(preceding.every(file => files.includes(file)));
    assert(Object.values(bodyEvidenceMandatory).every(file => files.includes(file)));
    return outcome === 'failure' ? 1 : 0;
  }});
  if (missing) await assert.rejects(operation(), /china_photo_runtime_tests_test_missing/);
  else if (outcome === 'failure') await assert.rejects(operation(), /china_photo_runtime_tests_failed/);
  else {
    const result = await operation();
    assert.equal(result.passed, true);
    assert.equal(result.compatibilityPatchApplied, false);
    assert.equal(result.runtimeRestored, true);
  }
  assert.equal(calls, missing ? 0 : 1);
  assert.equal(f.git(['diff', '--name-only', 'HEAD', '--']), '');
});

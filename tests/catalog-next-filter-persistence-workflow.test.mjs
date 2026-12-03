import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const names = ['verify-china-photo-code.yml', 'catalog-next-china-photo-release.yml'];
const workflows = await Promise.all(names.map(name => fs.readFile(new URL('.github/workflows/' + name, root), 'utf8')));
const verificationName = 'Verify catalog filter persistence on the exact follow-up runtime';
const artifactName = 'Preserve exact catalog filter persistence browser evidence';
function oneStep(text, name) {
  const found = text.split(/\n      - /).filter(step => step.startsWith('name: ' + name + '\n'));
  assert.equal(found.length, 1, name);
  return found[0];
}
function reportVerifierSource(step) {
  const source = step.split("node --input-type=module <<'JS_FILTER_REPORT'\n")[1]?.split('\n          JS_FILTER_REPORT')[0];
  assert(source, 'inline report verifier is mandatory');
  const plain = source.replace(/^ {10}/gm, '');
  const start = plain.indexOf('function verifyFilterPersistenceReport(');
  const end = plain.indexOf('\nconst plan =', start);
  assert(start >= 0 && end > start);
  return plain.slice(start, end);
}

test('both workflows gate the exact runtime before build/host and preserve separate JSON/PNG evidence', () => {
  for (const [index, text] of workflows.entries()) {
    const step = oneStep(text, verificationName), artifact = oneStep(text, artifactName);
    assert(text.includes("'filter_persistence_required=' + isCatalogFilterPersistenceFamilyProfile(plan)"), names[index]);
    assert(text.includes("import {isCatalogFilterPersistenceFamilyProfile} from './scripts/catalog-next/selection-usability-code-scope.mjs'"));
    assert(step.includes("if: steps.photo_scope.outputs.filter_persistence_required == 'true'"));
    for (const key of ['LIVE_ORIGIN', 'FILTER_PERSISTENCE_BASELINE_SOURCE', 'FILTER_PERSISTENCE_BUILD_ONLY'])
      assert(step.includes(key + ": ''"), key);
    assert(step.includes('FILTER_PERSISTENCE_OUT: artifacts/catalog-filter-persistence'));
    assert(step.includes('set -euo pipefail'));
    assert(step.includes('assert(isCatalogFilterPersistenceFamilyProfile(plan));'));
    const driver = step.indexOf('node tests/browser/catalog-filter-persistence.mjs');
    const sourceCheck = step.indexOf('verifyRuntimeTestsCheckout(path.join(');
    const runtimeCwd = step.indexOf('cd "$RUNNER_TEMP/china-serving-runtime-$FILTER_RUNTIME_SHA"');
    assert(sourceCheck >= 0 && driver > sourceCheck);
    assert(runtimeCwd >= 0 && driver > runtimeCwd);
    assert(step.indexOf('verifyRuntimeTestsCheckout(runtimeRoot, plan);') > driver);
    assert(step.indexOf('cd "$GITHUB_WORKSPACE"') > driver);
    assert(step.includes('verifyFilterPersistenceReport(report, plan, sourceHashes);'));
    assert(step.includes("createHash('sha256').update(fs.readFileSync(path.join(runtimeRoot, file)))"));
    for (const file of ['apps/web/app/(public)/layout.tsx', 'apps/web/components/catalog/CatalogFilterDisclosure.tsx',
      'apps/web/components/catalog/CatalogFilters.tsx', 'apps/web/components/layout/OverlayBackHistory.tsx',
      'tests/browser/catalog-filter-persistence-fixture.tsx', 'tests/browser/catalog-filter-persistence.mjs']) assert(step.includes("'" + file + "'"), file);
    assert(step.includes('assert.equal(png.readUInt32BE(16), row.width);'));
    assert(step.includes('assert.equal(png.readUInt32BE(20), 900);'));
    assert.equal(step.includes('continue-on-error:'), false);
    assert.equal(/\|\|\s*(?:true|:)|secrets\.|SSH_PRIVATE_KEY|--run|--build/.test(step), false);
    assert.equal(text.split('node tests/browser/catalog-filter-persistence.mjs').length - 1, 1);
    const before = text.slice(0, text.indexOf(step));
    assert(before.includes('scripts/catalog-next/code-entry.mjs --checkout'));
    assert(before.includes('scripts/catalog-next/code-entry.mjs --verify'));
    if (index === 0) assert(before.includes('scripts/catalog-next/check-photo-runtime-tests.mjs'));
    assert(before.includes('node tests/browser/dealer-selection.mjs'));
    assert(before.includes('node scripts/catalog-next/selection-social-preview-browser.mjs'));
    assert(before.includes('playwright@1.55.0'));
    assert(artifact.includes("if: always() && steps.photo_scope.outputs.filter_persistence_required == 'true'"));
    assert(artifact.includes('name: catalog-filter-persistence-fixtures'));
    assert(artifact.includes('${{ runner.temp }}/china-serving-runtime-*/artifacts/catalog-filter-persistence/results.json'));
    assert(artifact.includes('${{ runner.temp }}/china-serving-runtime-*/artifacts/catalog-filter-persistence/*.png'));
    assert.equal(oneStep(text, 'Preserve exact selection social-preview and clipboard evidence').includes('catalog-filter-persistence'), false);
    if (index === 1) for (const name of ['Build the verified source and check its image roundtrip',
      'Restore the exact previously built combined image and repeat its isolated roundtrip',
      'Publish the code with existing China bytes and automatic rollback'])
      assert(text.indexOf(step) < text.indexOf(oneStep(text, name)), name);
  }
  const triggers = workflows[0].split('\npermissions:')[0];
  for (const path of ['.github/operations/catalog-next/china-retained-public-dto-serving-plan.json',
    'scripts/catalog-next/japan-detail-filter-stability-*.mjs', 'tests/helpers/japan-detail-filter-stability-*.mjs', 'tests/browser/catalog-filter-persistence*',
    'tests/ajes-empty-detail-validation.test.ts', 'tests/offer-url-ajes-identity.test.ts']) assert(triggers.includes('- ' + path), path);
  assert.equal(reportVerifierSource(oneStep(workflows[0], verificationName)), reportVerifierSource(oneStep(workflows[1], verificationName)));
});

test('the executed report verifier rejects incomplete, stale, baseline and externally contaminated browser evidence', () => {
  const plan = {runtimeSha: 'a'.repeat(40)};
  const sourceHashes = Object.fromEntries(['layout', 'disclosure', 'filters', 'history', 'fixture', 'driver'].map(file => [file, 'b'.repeat(64)]));
  const common = ['market-change-keeps-panel', 'second-parameter-keeps-values-results-city', 'same-query-results-refresh-keeps-panel', 'streamed-replacement-gap-preserves-disclosure-history'];
  const mobile = ['nested-model-gap-retains-outer-step-and-explicit-back', 'explicit-close-reopen-back-and-scroll', 'back-during-streamed-gap-remains-closed', 'explicit-close-wins-late-response'];
  const valid = () => ({mode: 'offline-fixture', passed: true, baselineCatalogFiltersSha256: null,
    sourceSha: plan.runtimeSha, sourceHashes: {...sourceHashes}, pageErrors: [], externalRequests: [],
    cases: [[390, false], [390, true], [1440, false], [1440, true]].map(([width, dealer]) => ({width, dealer,
      passed: true, apiRequestCount: width === 390 ? 2 : 0,
      checks: [...common, ...(width === 390 ? mobile : ['desktop-sidebar-and-scroll-preserved']), 'fresh-page-and-dealer-context-start-closed']}))});
  const mutations = [
    report => report.passed = false,
    report => report.mode = 'build-only',
    report => report.baselineCatalogFiltersSha256 = 'c'.repeat(64),
    report => report.sourceSha = 'd'.repeat(40),
    report => report.sourceHashes.history = 'e'.repeat(64),
    report => delete report.sourceHashes.fixture,
    report => report.pageErrors.push('page error'),
    report => report.externalRequests.push('https://invalid.example/'),
    report => report.cases.pop(),
    report => report.cases[1] = structuredClone(report.cases[0]),
    report => report.cases[0].dealer = 'false',
    report => report.cases[2].width = 1280,
    report => report.cases[0].passed = false,
    report => report.cases[0].apiRequestCount = -1,
    report => report.cases[0].checks.splice(report.cases[0].checks.indexOf('nested-model-gap-retains-outer-step-and-explicit-back'), 1),
    report => report.cases[2].checks.splice(report.cases[2].checks.indexOf('desktop-sidebar-and-scroll-preserved'), 1),
  ];
  for (const text of workflows) {
    const verify = new Function('assert', reportVerifierSource(oneStep(text, verificationName)) + ';return verifyFilterPersistenceReport;')(assert);
    assert.doesNotThrow(() => verify(valid(), plan, sourceHashes));
    for (const mutate of mutations) {
      const report = valid(); mutate(report);
      assert.throws(() => verify(report, plan, sourceHashes), mutate.toString());
    }
  }
});

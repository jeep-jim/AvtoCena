import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as scope from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {CHINA_PROTECTED_PRICING_PATHS, JAPAN_ADMITTED_PRICING_EXPORT_ONLY_PROOF,
  servingPricingCompatibilityPassed} from '../scripts/catalog-next/serving-compatibility.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const plan = () => ({codeScope: scope.JAPAN_STABILITY_CODE_SCOPE,
  retainedRuntime: scope.JAPAN_STABILITY_CATALOG_UI_RETAINED_RUNTIME,
  runtimeFiles: [...scope.JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS],
  acceptancePolicy: scope.JAPAN_OBSERVED_TIMING_POLICY, countAcceptance: scope.JAPAN_SOURCE_COUNT_POLICY,
  runtimeSha: '1'.repeat(40), runtimeTree: '2'.repeat(40), pricingRuntimeSha: '3'.repeat(40), pricingRuntimeTree: '4'.repeat(40),
  pricingToServingDiffSha256: '5'.repeat(64), pricingToServingFiles: [JAPAN_ADMITTED_PRICING_EXPORT_ONLY_PROOF.file]});
const proof = value => ({version: 1, kind: 'china-serving-pricing-compatibility-v1',
  ...Object.fromEntries(['runtimeSha', 'runtimeTree', 'pricingRuntimeSha', 'pricingRuntimeTree',
    'pricingToServingDiffSha256', 'pricingToServingFiles'].map(key => [key, structuredClone(value[key])])),
  protectedPricingPathsUnchanged: false, otherProtectedPricingPathsUnchanged: true,
  sharedPricingExportOnly: {...JAPAN_ADMITTED_PRICING_EXPORT_ONLY_PROOF}, typeOnlyChecks: []});

test('the exact 37-path admitted successor preserves the complete historical UI contract', () => {
  const value = plan(), files = scope.JAPAN_STABILITY_ADMITTED_PRICING_CODE_PATHS;
  assert.equal(scope.JAPAN_STABILITY_CATALOG_UI_CODE_PATHS.length, 24);
  assert.equal(files.length, 37); assert(Object.isFrozen(files));
  assert.deepEqual(files, [...new Set(files)].sort());
  assert(scope.JAPAN_STABILITY_CATALOG_UI_CODE_PATHS.every(file => files.includes(file)));
  for (const name of ['isExactJapanStabilityScope', 'japanObservedTimingRequired', 'japanPowerOrderRequired',
    'japanSourceNamesRequired', 'japanBrandDirectoryRequired', 'japanPriceSortRequired', 'japanLiteralFamilyRequired',
    'japanSourceCountRequired', 'japanA4Power160ContinuationRequired', 'japanSourcePriceOrderRequired',
    'japanSourceSelectionRequired', 'japanNumericCountRequired', 'japanAdmittedPricingRequired'])
    assert.equal(scope[name](value), true, name);
  assert.equal(scope.japanExactCountRequired(value), false);
  assert.equal(scope.japanSourceBoundedIncrementalRequired(value), false);
  const prior = {...value, runtimeFiles: [...scope.JAPAN_STABILITY_CATALOG_UI_CODE_PATHS]};
  assert.equal(scope.isExactJapanStabilityScope(prior), true);
  assert.equal(scope.japanAdmittedPricingRequired(prior), false);
  assert.equal(scope.japanNumericCountRequired(prior), true);
  assert.deepEqual(scope.japanStabilityCompatibilityPaths(value),
    [...new Set([...scope.japanStabilityCompatibilityPaths(prior), ...files])].sort());
  for (const file of files) assert.equal(scope.isExactJapanStabilityScope({...value,
    runtimeFiles: files.filter(name => name !== file)}), false, file);
  for (const patch of [{runtimeFiles: [...files, files[0]]}, {runtimeFiles: [...files, 'packages/engine/src/index.ts']},
    {retainedRuntime: scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME},
    {acceptancePolicy: undefined}, {countAcceptance: undefined}]) assert.equal(scope.isExactJapanStabilityScope({...value, ...patch}), false);
});

test('JS and Python bind the exact export proof and refuse historical, widened and mismatched receipts', () => {
  const value = plan(), good = proof(value), cases = [];
  const add = (name, edit, expected = false) => {
    const row = {name, plan: structuredClone(value), proof: structuredClone(good), expected}; edit(row); cases.push(row);
  };
  add('exact full plan', () => {}, true);
  add('bound image receipt omits source-plan-only diff fields', row => {
    delete row.plan.pricingToServingDiffSha256; delete row.plan.pricingToServingFiles;
  }, true);
  add('legacy unchanged', row => { row.plan.runtimeFiles = [...scope.JAPAN_STABILITY_CATALOG_UI_CODE_PATHS];
    row.proof = {protectedPricingPathsUnchanged: true}; }, true);
  add('legacy cannot borrow exception', row => { row.plan.runtimeFiles = [...scope.JAPAN_STABILITY_CATALOG_UI_CODE_PATHS]; });
  add('new cannot claim every path unchanged', row => { row.proof = {protectedPricingPathsUnchanged: true}; });
  add('new cannot retain blanket true with exact proof', row => { row.proof.protectedPricingPathsUnchanged = true; });
  add('legacy cannot attach exception to true', row => { row.plan.runtimeFiles = [...scope.JAPAN_STABILITY_CATALOG_UI_CODE_PATHS]; row.proof.protectedPricingPathsUnchanged = true; });
  add('other protected flag missing', row => { delete row.proof.otherProtectedPricingPathsUnchanged; });
  add('other protected change', row => { row.proof.otherProtectedPricingPathsUnchanged = false; });
  add('another protected file', row => { row.proof.pricingToServingFiles.push('apps/web/lib/catalog/rates.ts'); });
  add('protected directory child', row => { row.proof.pricingToServingFiles.push('packages/engine/src/index.ts'); });
  add('duplicate file', row => { row.proof.pricingToServingFiles.push(row.proof.pricingToServingFiles[0]); });
  add('missing shared file', row => { row.proof.pricingToServingFiles = []; });
  add('missing proof', row => { delete row.proof.sharedPricingExportOnly; });
  add('extra export-proof field', row => { row.proof.sharedPricingExportOnly.otherExport = true; });
  for (const [key, entry] of Object.entries(JAPAN_ADMITTED_PRICING_EXPORT_ONLY_PROOF))
    add('fixed export field ' + key, row => { row.proof.sharedPricingExportOnly[key] = typeof entry === 'number' ? entry + 1
      : typeof entry === 'boolean' ? !entry : entry + 'x'; });
  for (const key of ['runtimeSha', 'runtimeTree', 'pricingRuntimeSha', 'pricingRuntimeTree', 'pricingToServingDiffSha256'])
    add('identity ' + key, row => { row.proof[key] = 'a'.repeat(key.endsWith('Sha256') ? 64 : 40); });
  add('missing plan tree', row => { delete row.plan.runtimeTree; });
  add('unreviewed profile', row => { row.plan.runtimeFiles.push('apps/web/lib/catalog/extra.ts'); });
  add('wrong predecessor', row => { row.plan.retainedRuntime = scope.JAPAN_STABILITY_SOURCE_PRICE_ORDER_RETAINED_RUNTIME; });
  add('missing observed policy', row => { delete row.plan.acceptancePolicy; });
  add('missing count policy', row => { delete row.plan.countAcceptance; });
  add('null expected list', row => { row.plan.pricingToServingFiles = null; });
  add('object expected list', row => { row.plan.pricingToServingFiles = {}; });
  add('nonstring expected list', row => { row.plan.pricingToServingFiles = [1]; });
  add('null proof', row => { row.proof = null; });
  add('null plan', row => { row.plan = null; });
  add('nonboolean flag', row => { row.proof.otherProtectedPricingPathsUnchanged = 1; });
  add('nonboolean origin marker', row => { row.proof.sharedPricingExportOnly.originalBytesRetained = 1; });
  for (const row of cases) assert.equal(servingPricingCompatibilityPassed(row.proof, row.plan), row.expected, row.name);
  const result = spawnSync('python3', ['-I', '-B', '-c', String.raw`
import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host','scripts/catalog-next/release-host.py')
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
rows=json.load(sys.stdin)
v=rows[0]['plan']
assert m.checked_japan_stability_image_files(v['runtimeFiles'],True,v['retainedRuntime'],v['countAcceptance'])==m.JAPAN_STABILITY_ADMITTED_PRICING_CODE_FILES
print(json.dumps({'results':[m.serving_pricing_compatibility_passed(row['proof'],row['plan']) for row in rows],
 'files':sorted(m.JAPAN_STABILITY_ADMITTED_PRICING_CODE_FILES), 'proof':m.JAPAN_ADMITTED_PRICING_EXPORT_ONLY_PROOF,
 'protected':list(m.CHINA_PROTECTED_PRICING_PATHS)}))
`], {cwd: root, input: JSON.stringify(cases), encoding: 'utf8', maxBuffer: 1024 * 1024});
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const actual = JSON.parse(result.stdout);
  assert.deepEqual(actual.results, cases.map(row => row.expected));
  assert.deepEqual(actual.files, value.runtimeFiles);
  assert.deepEqual(actual.proof, JAPAN_ADMITTED_PRICING_EXPORT_ONLY_PROOF);
  assert.deepEqual(actual.protected, CHINA_PROTECTED_PRICING_PATHS);
});

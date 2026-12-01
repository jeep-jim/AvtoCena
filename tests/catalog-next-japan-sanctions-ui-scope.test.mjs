import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as scope from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {JAPAN_SANCTIONS_UI_RETAINED_RUNTIME, JAPAN_SANCTIONS_UI_RETAINED_IMAGE,
  JAPAN_SANCTIONS_UI_CODE_PATHS, JAPAN_SANCTIONS_UI_REVIEWED_FILES, JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF,
  isJapanSanctionsUiProfile, japanSanctionsUiSourceProofPassed, verifyJapanSanctionsUiReviewedSource}
  from '../scripts/catalog-next/japan-sanctions-ui-code-scope.mjs';
import {STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF, strictNumericCountUiSourceProofPassed}
  from '../scripts/catalog-next/strict-numeric-count-ui-code-scope.mjs';
import {selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
import {CHINA_PROTECTED_PRICING_PATHS} from '../scripts/catalog-next/serving-compatibility.mjs';

const hash = raw => createHash('sha256').update(raw).digest('hex');
const frozenPath = new URL('./fixtures/catalog-next/release79-serving-plans.json', import.meta.url);
const frozen = JSON.parse(await fs.readFile(frozenPath));
const accepted = frozen.servingPlans.find(plan => plan.runtimeSha === JAPAN_SANCTIONS_UI_RETAINED_RUNTIME);
const candidatePlan = () => ({...accepted, retainedRuntime: JAPAN_SANCTIONS_UI_RETAINED_RUNTIME,
  runtimeFiles: [...JAPAN_SANCTIONS_UI_CODE_PATHS],
  ...Object.fromEntries(['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].map(key => [key, JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF[key]]))});

test('release79 plans and all earlier exact source proof modules remain frozen', async () => {
  assert.equal(hash(await fs.readFile(frozenPath)), '0514798789baacd56947c475fca2433e3ad37af9f1fda94e7adbdeb64d7cd221');
  assert(accepted);
  assert.equal(strictNumericCountUiSourceProofPassed(STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF, accepted), true);
  assert.equal(accepted.runtimeSha, 'd203af11272e75009a5e8bed3baae5bbb89502a9');
  assert.equal(JAPAN_SANCTIONS_UI_RETAINED_IMAGE, 'sha256:09a2712389370bfd1afae7456cf24b31fa313ee1d206203532d64fc5157ac822');
  for (const [file, digest] of Object.entries({
    'strict-numeric-count-ui-code-scope.mjs': '836afcb96c6f51c322c2d9f3f636d852f8486bc08f4c318ac1c6974a21a33f05',
    'numeric-count-ui-code-scope.mjs': '9378187382ac779ab0118e737d9c30ed0748d5587a376150c6c0e36c47e26cd8',
    'cookie-notice-code-scope.mjs': '08c10cd014bbf928b10a3becb6a958d5439e89c17706d83d1abb5a15b762eddd',
    'japan-ui-photo-code-scope.mjs': '7c574509293605abc059241354a15f3c34d33e21c0df7916859a95bbef013fa4',
    'privacy-ui-code-scope.mjs': '955277cc42722d24991cdefb55f584240e075574ac93f60eb76cc1f0ee64d6c1',
  })) assert.equal(hash(await fs.readFile(new URL('../scripts/catalog-next/' + file, import.meta.url))), digest, file);
});

test('historical release79 keeps all sixteen gates and does not claim the sanctions capability', () => {
  const falseFlags = new Set(['japanExactCountRequired', 'japanSourceBoundedIncrementalRequired']);
  const prior = Object.keys(scope).filter(name => name.endsWith('Required') && name !== 'japanSanctionsUiRequired');
  assert.equal(prior.length, 16);
  for (const name of prior) assert.equal(scope[name](accepted), !falseFlags.has(name), name);
  for (const name of prior) assert.equal(scope[name](candidatePlan()), scope[name](accepted), name);
  assert.equal(scope.japanSanctionsUiRequired(candidatePlan()), true);
  assert.equal(isJapanSanctionsUiProfile(candidatePlan()), true);
  assert(scope.japanStabilityCompatibilityPaths(accepted).every(name => scope.japanStabilityCompatibilityPaths(candidatePlan()).includes(name)));
  assert.equal(scope.japanSanctionsUiRequired(accepted), false);
  assert.equal(isJapanSanctionsUiProfile(accepted), false);
  assert.equal(japanSanctionsUiSourceProofPassed(STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF, accepted), false);
});

test('exact sanctions source rejects changed identities, missing paths, old proofs and unreviewed blobs', async () => {
  const expected = JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF;
  assert.equal(expected.runtimeSha, '6c0abce91fd092c3d556149ead931d9b41d1430f');
  assert.equal(japanSanctionsUiSourceProofPassed(expected, candidatePlan()), true);
  for (const key of Object.keys(expected)) {
    assert.equal(japanSanctionsUiSourceProofPassed({...expected, [key]: null}, candidatePlan()), false, key);
    const missing = {...expected}; delete missing[key];
    assert.equal(japanSanctionsUiSourceProofPassed(missing, candidatePlan()), false, key);
  }
  assert.equal(japanSanctionsUiSourceProofPassed({...expected, extra: true}, candidatePlan()), false);
  for (const key of ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'])
    assert.equal(japanSanctionsUiSourceProofPassed(expected, {...candidatePlan(), [key]: '0'.repeat(key === 'runtimeDiffSha256' ? 64 : 40)}), false, key);
  for (const name of JAPAN_SANCTIONS_UI_CODE_PATHS) {
    const missing = {...candidatePlan(), runtimeFiles: JAPAN_SANCTIONS_UI_CODE_PATHS.filter(path => path !== name)};
    assert.equal(scope.isExactJapanStabilityScope(missing), false, name);
    assert.throws(() => scope.japanSanctionsUiRequired(missing), /scope/);
  }
  for (const change of [{runtimeFiles: []}, {runtimeFiles: [...JAPAN_SANCTIONS_UI_CODE_PATHS, JAPAN_SANCTIONS_UI_CODE_PATHS[0]]},
    {countAcceptance: 'japan-source-bounded-incremental-v1'}, {acceptancePolicy: undefined}])
    assert.equal(japanSanctionsUiSourceProofPassed(expected, {...candidatePlan(), ...change}), false);
  assert.equal(japanSanctionsUiSourceProofPassed(STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF, candidatePlan()), false);
  assert.equal(strictNumericCountUiSourceProofPassed(expected, accepted), false);
  await assert.rejects(verifyJapanSanctionsUiReviewedSource({plan: accepted, git: () => assert.fail('historical source read')}), /reviewed_release/);
  const first = JAPAN_SANCTIONS_UI_REVIEWED_FILES[0];
  await assert.rejects(verifyJapanSanctionsUiReviewedSource({plan: candidatePlan(), git: async args => {
    if (args[0] === 'ls-tree') return Buffer.from(first.beforeMode + ' blob ' + '1'.repeat(40) + '\t' + first.path + '\0');
    if (args[0] === 'show') return Buffer.from('unreviewed bytes');
    assert.fail('unexpected source read');
  }}), /reviewed_bytes/);
});

test('eleven-file manifest admits only the requested UI and tests, preserving pricing and source logic', () => {
  const expected = JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF;
  assert.equal(expected.files, 11);
  assert.equal(expected.files, JAPAN_SANCTIONS_UI_REVIEWED_FILES.length);
  assert.equal(expected.manifestSha256, 'b62579393032add02ecccdaccb26cb67846b433840e76dfb69a1e6cc16a09793');
  assert.equal(expected.manifestSha256, hash(JSON.stringify(JAPAN_SANCTIONS_UI_REVIEWED_FILES)));
  assert.deepEqual(JAPAN_SANCTIONS_UI_CODE_PATHS, [...new Set(JAPAN_SANCTIONS_UI_CODE_PATHS)].sort());
  for (const row of JAPAN_SANCTIONS_UI_REVIEWED_FILES) {
    assert(!CHINA_PROTECTED_PRICING_PATHS.some(prefix => row.path === prefix || row.path.startsWith(prefix + '/')), row.path);
    assert(!/^(?:data|\.github|packages)\//.test(row.path), row.path);
    assert(row.path.startsWith('apps/web/components/catalog/') || row.path.startsWith('tests/')
      || ['apps/web/app/(public)/cars/offer/[id]/page.tsx', 'apps/web/lib/catalog/japan-sanctions-display.ts',
        'apps/web/lib/catalog/japan-sanctions-reference.ts'].includes(row.path), row.path);
    assert.equal(row.afterMode, '100644'); assert.match(row.afterSha256, /^[a-f0-9]{64}$/);
    if (row.beforeSha256 === null) assert.equal(row.beforeMode, null);
    else { assert.equal(row.beforeMode, '100644'); assert.match(row.beforeSha256, /^[a-f0-9]{64}$/); }
    assert.notEqual(row.beforeSha256, row.afterSha256, row.path);
  }
});

test('frozen release81 plans retain accepted release79 and advance only its UI code with unchanged source and pricing', async () => {
  const historical = JSON.parse(await fs.readFile(new URL('./fixtures/catalog-next/release81-serving-plans.json', import.meta.url)));
  const active = {...historical, servingPlan: historical.servingPlans[0]};
  assert.deepEqual(active.pricingPlan, frozen.pricingPlan);
  assert.deepEqual(active.servingPlan, accepted);
  assert.equal(active.servingPlans.length, 2);
  const next = active.servingPlans.find(plan => plan !== active.servingPlan);
  assert.equal(japanSanctionsUiSourceProofPassed(JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF, next), true);
  for (const key of ['source', 'encyclopedia', 'pricingRuntimeSha', 'pricingRuntimeTree', 'codeScope', 'acceptancePolicy', 'countAcceptance'])
    assert.deepEqual(next[key], accepted[key]);
  assert.equal(next.pricingToServingDiffSha256, 'b432a49b0739ffd317a33c920c0af467b69aadbf32efb8f17a774508a5c292ce');
  assert.equal(next.pricingToServingFiles.length, 283);
  assert(next.pricingToServingFiles.every(name => scope.japanStabilityCompatibilityPaths(next).includes(name)
    || accepted.pricingToServingFiles.includes(name)));
  assert.equal(selectChinaDailyServingPlan(active, accepted.runtimeSha), active.servingPlan);
  assert.equal(selectChinaDailyServingPlan(active, next.runtimeSha), next);
  assert.throws(() => selectChinaDailyServingPlan(active, '0'.repeat(40)), /accepted_runtime/);
});

test('both mandatory workflows keep inherited journeys and require the exact runtime real Chromium sanctions matrix', async () => {
  for (const name of ['verify-china-photo-code.yml', 'catalog-next-china-photo-release.yml']) {
    const source = await fs.readFile(new URL('../.github/workflows/' + name, import.meta.url), 'utf8');
    assert(source.includes("'sanctions_ui_required=' + japanSanctionsUiRequired(plan)"));
    assert(source.includes("if: steps.photo_scope.outputs.sanctions_ui_required == 'true'"));
    assert(source.includes('cd "$RUNNER_TEMP/china-serving-runtime-$SANCTIONS_UI_SHA"'));
    assert(source.includes('node tests/browser/japan-sanctions-guide.mjs\n'));
    assert(!source.includes('japan-sanctions-guide.mjs --build-only'));
    assert(source.includes('checkedJapanSanctionsUiFixture(JSON.parse(fs.readFileSync('));
    assert(source.includes('name: japan-sanctions-guide-ui-fixtures'));
    assert(source.includes('|| isStrictNumericCountUiProfile(plan) || isJapanSanctionsUiProfile(plan)'));
    for (const journey of ['catalog-load-more', 'catalog-navigation-recovery', 'home-count', 'mobile-filter-overlays',
      'sticky-catalog', 'catalog-sidebar-check', 'crm-mobile-layout', 'qr-gallery-preview', 'review-management', 'site-chat', 'cookie-notice'])
      assert(source.includes('node tests/browser/' + journey + '.mjs'), journey);
    assert.equal(source.split('CATALOG_JAPAN_NUMERIC_LABEL_ONLY_REQUIRED:').length - 1, 2);
  }
  const release = await fs.readFile(new URL('../scripts/catalog-next/daily-release.mjs', import.meta.url), 'utf8');
  assert(release.includes("CATALOG_JAPAN_SANCTIONS_UI_REQUIRED: japanSanctionsUiRequired(servingPlan) ? '1' : '0'"));
  assert(release.includes('japanSanctionsUiRequired(servingPlan) ? japanSanctionsUiAcceptancePassed(japan)'));
  assert(release.includes("CATALOG_JAPAN_NUMERIC_LABEL_ONLY_REQUIRED: japanNumericLabelOnlyRequired(servingPlan) ? '1' : '0'"));
});

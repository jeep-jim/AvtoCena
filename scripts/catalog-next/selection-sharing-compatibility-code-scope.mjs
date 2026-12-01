import {isSelectionSocialPreviewProfile, selectionSocialPreviewSourceProofPassed, verifySelectionSocialPreviewReviewedSource} from './selection-social-preview-code-scope.mjs';
import {createHash} from 'node:crypto';

/** Exact owner-requested sharing-compatibility successor of accepted R2.
 * Frozen eight-file sharing delta; all unbound identities fail closed.
 * Reviewed source bytes are pinned independently. Historical profiles remain immutable. */
export const SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME = 'd3d505fcd969a6a0d984def99bc4f71c2a43d210';
export const SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE = 'sha256:ab2de51d116da6a8a09b4fa2fdc8e3b284d7ab17e5a6ae004911ed3d2ac0cc64';
// Exact before/after bytes of the independently reviewed, frozen successor.
export const SELECTION_SHARING_COMPATIBILITY_REQUIRED_PATHS = Object.freeze([
  "apps/web/app/robots.txt/route.ts",
  "apps/web/components/dealers/DealerSelectionShare.tsx",
  "apps/web/lib/dealers/selection-clipboard.ts",
  "tests/browser/dealer-selection-share-fallback.mjs",
  "tests/browser/dealer-selection.mjs",
  "tests/dealer-selection-clipboard.test.ts",
  "tests/helpers/selection-social-preview-fixture.mjs",
  "tests/selection-social-preview.test.ts"
]);
export const SELECTION_SHARING_COMPATIBILITY_REVIEWED_FILES = Object.freeze([
  {
    "path": "apps/web/app/robots.txt/route.ts",
    "beforeMode": "100644",
    "beforeSha256": "61d48803947bd808adb851939daeaf2d350055094c0dfa85a11a141d6fc971b5",
    "afterMode": "100644",
    "afterSha256": "059a042d1c4358144905f47648a21197865b17147f1ae33cb953c77068c699a7"
  },
  {
    "path": "apps/web/components/dealers/DealerSelectionShare.tsx",
    "beforeMode": "100644",
    "beforeSha256": "ac8ab4f06f5361c2af250cf8cf968dc3bf610314def82849af8302d936d2ae55",
    "afterMode": "100644",
    "afterSha256": "dae25fc22167ede9fd1a4ebc51e1804453711105ad1d79181cdbe04ba14fc95a"
  },
  {
    "path": "apps/web/lib/dealers/selection-clipboard.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "fe1d643a661564add722cea368cf1bcdb97e2639d43742db4157c60daa12ae2a"
  },
  {
    "path": "tests/browser/dealer-selection-share-fallback.mjs",
    "beforeMode": "100644",
    "beforeSha256": "47b6f7f14a77d0310e6f098ed857e97880b341044d8d1d61acffa8869b05b6fb",
    "afterMode": "100644",
    "afterSha256": "c70546a05995fc4f5e11f723f1bcde970dc4566ce2ad8f34ad7ad9ec85b6bac8"
  },
  {
    "path": "tests/browser/dealer-selection.mjs",
    "beforeMode": "100644",
    "beforeSha256": "f294380e905669245ac0d6049121d79e5c6e9fbad7645db25ea79e8516cdabd7",
    "afterMode": "100644",
    "afterSha256": "071ce8861f81c56b54644bfd1a813fe561b507c8f944a8785ce1e1d5a0bf5a37"
  },
  {
    "path": "tests/dealer-selection-clipboard.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "58ecd10ed996b123a819ba838b33ed4bf466fd673a0d3c98885bc880ed907223",
    "afterMode": "100644",
    "afterSha256": "27a08a8cf5f2ba802864ece2ffd3f0a9df83c8199f00c3a649a0e4ee979216cc"
  },
  {
    "path": "tests/helpers/selection-social-preview-fixture.mjs",
    "beforeMode": "100644",
    "beforeSha256": "cd87334a4f239c32554b905e4d07f272dbd08b02fc77e96525d64f66820d6e16",
    "afterMode": "100644",
    "afterSha256": "9777daf374310dd3a151f88902c47f47c157213810797396c229d967e752fa15"
  },
  {
    "path": "tests/selection-social-preview.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "a11a5d65f5997030622d7f9a68cfb13a9ffb5e4dbdb7c762caffe867b46215cd",
    "afterMode": "100644",
    "afterSha256": "54777a5b2b0fde8797672f6fc1706d7cbeb371e7edcc8261deda4c270fe7b458"
  }
].map(row => Object.freeze(row)));
export const SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF = Object.freeze({
  "version": 1,
  "kind": "selection-sharing-compatibility-source-v1",
  "retainedRuntime": "d3d505fcd969a6a0d984def99bc4f71c2a43d210",
  "runtimeSha": "c9f9e7f4a98e78c3ba9a6415f30dbcc2f0a1100f",
  "runtimeTree": "7687716839286fe9edbbd5f146de2ab7bf8795a0",
  "runtimeDiffSha256": "ed56dc49c1ca12d9f7924738ab45d2461e5e09489ac4f7e7b5273d61b1cf9dab",
  "manifestSha256": "cc5293e94e8dadd5f673b9587b64336abe9f9859acc21d38f025896548896f7d",
  "files": 8
});
export const SELECTION_SHARING_COMPATIBILITY_CODE_PATHS = Object.freeze(
  SELECTION_SHARING_COMPATIBILITY_REVIEWED_FILES.map(row => row.path).sort());
const hash = raw => createHash('sha256').update(raw).digest('hex');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const safePath = value => typeof value === 'string' && value.length > 0 && !value.startsWith('/')
  && !/[\x00-\x1f\x7f\\]/.test(value) && !value.split('/').some(part => ['', '.', '..'].includes(part));
const need = (value, code) => { if (!value) throw Error('selection_sharing_compatibility_' + code); };

export function selectionSharingCompatibilityBindingReady() {
  const proof = SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF;
  const rows = SELECTION_SHARING_COMPATIBILITY_REVIEWED_FILES, paths = SELECTION_SHARING_COMPATIBILITY_CODE_PATHS;
  return revision(SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME)
    && /^sha256:[a-f0-9]{64}$/.test(SELECTION_SHARING_COMPATIBILITY_RETAINED_IMAGE)
    && proof.version === 1 && proof.kind === 'selection-sharing-compatibility-source-v1'
    && proof.retainedRuntime === SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME
    && revision(proof.runtimeSha) && proof.runtimeSha !== proof.retainedRuntime && revision(proof.runtimeTree)
    && digest(proof.runtimeDiffSha256) && digest(proof.manifestSha256)
    && Number.isSafeInteger(proof.files) && proof.files > 0 && proof.files >= SELECTION_SHARING_COMPATIBILITY_REQUIRED_PATHS.length
    && rows.length === proof.files && paths.length === rows.length && new Set(paths).size === paths.length
    && same(rows.map(row => row.path), paths)
    && SELECTION_SHARING_COMPATIBILITY_REQUIRED_PATHS.every(path => paths.includes(path))
    && rows.every(row => object(row)
      && same(Object.keys(row).sort(), ['afterMode', 'afterSha256', 'beforeMode', 'beforeSha256', 'path'])
      && safePath(row.path) && (row.afterMode === null && row.afterSha256 === null
        || ['100644', '100755'].includes(row.afterMode) && digest(row.afterSha256))
      && (row.beforeMode === null && row.beforeSha256 === null
        || ['100644', '100755'].includes(row.beforeMode) && digest(row.beforeSha256))
      && (row.beforeMode !== row.afterMode || row.beforeSha256 !== row.afterSha256))
    && hash(JSON.stringify(rows)) === proof.manifestSha256;
}

export function isSelectionSharingCompatibilityProfile(plan) {
  return selectionSharingCompatibilityBindingReady()
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === SELECTION_SHARING_COMPATIBILITY_RETAINED_RUNTIME
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].every(key => plan[key] === SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF[key])
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && Array.isArray(plan.runtimeFiles) && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), SELECTION_SHARING_COMPATIBILITY_CODE_PATHS);
}

export function selectionSharingCompatibilitySourceProofPassed(proof, plan) {
  const expected = SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF;
  return isSelectionSharingCompatibilityProfile(plan) && object(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => Object.hasOwn(proof, key) && same(proof[key], value))
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifySelectionSharingCompatibilityReviewedSource({git, plan}) {
  need(selectionSharingCompatibilitySourceProofPassed(SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  for (const row of SELECTION_SHARING_COMPATIBILITY_REVIEWED_FILES) {
    for (const [prefix, revision] of [['before', plan.retainedRuntime], ['after', plan.runtimeSha]]) {
      const entry = String(await git(['ls-tree', '-z', revision, '--', ':(literal)' + row.path]));
      if (row[prefix + 'Sha256'] === null) {
        need(row[prefix + 'Mode'] === null && entry === '', 'absent_file');
      } else {
        need(['100644', '100755'].includes(row[prefix + 'Mode'])
          && entry.startsWith(row[prefix + 'Mode'] + ' blob ') && entry.endsWith('\t' + row.path + '\0')
          && entry.split('\0').length === 2, 'regular_file');
        need(hash(await git(['show', revision + ':' + row.path])) === row[prefix + 'Sha256'], 'reviewed_bytes');
      }
    }
  }
  return SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF;
}

// Family dispatch is additive. The accepted R2 module, bindings and verifier remain unchanged.
export const isSelectionSocialPreviewFamilyProfile = plan =>
  isSelectionSocialPreviewProfile(plan) || isSelectionSharingCompatibilityProfile(plan);
export const selectionSocialPreviewFamilySourceProofPassed = (proof, plan) =>
  isSelectionSharingCompatibilityProfile(plan) ? selectionSharingCompatibilitySourceProofPassed(proof, plan)
    : selectionSocialPreviewSourceProofPassed(proof, plan);
export const verifySelectionSocialPreviewFamilyReviewedSource = options =>
  isSelectionSharingCompatibilityProfile(options.plan) ? verifySelectionSharingCompatibilityReviewedSource(options)
    : verifySelectionSocialPreviewReviewedSource(options);

import {isSelectionSocialPreviewFamilyProfile as isSelectionSocialPreviewProfile, selectionSocialPreviewFamilySourceProofPassed as selectionSocialPreviewSourceProofPassed, verifySelectionSocialPreviewFamilyReviewedSource as verifySelectionSocialPreviewReviewedSource} from './selection-sharing-compatibility-code-scope.mjs';
import {createHash} from 'node:crypto';

/** Exact owner-requested historical sharing restoration after accepted R4.
 * Frozen source delta; all unbound identities fail closed.
 * Reviewed source bytes are pinned independently. Historical profiles remain immutable. */
export const SHARING_RESTORATION_RETAINED_RUNTIME = 'c9f9e7f4a98e78c3ba9a6415f30dbcc2f0a1100f';
export const SHARING_RESTORATION_RETAINED_IMAGE = 'sha256:45f64992e507bd8dc8a87e30a12cebbf324e10253a1a580be29119d820f6d76c';
// Exact before/after bytes of the independently reviewed, frozen successor.
export const SHARING_RESTORATION_REQUIRED_PATHS = Object.freeze([
  "apps/web/app/(public)/s/[token]/page.tsx",
  "apps/web/app/(public)/s/[token]/route.ts",
  "apps/web/components/catalog/InlineOfferParameters.tsx",
  "apps/web/components/catalog/ShareLinkButton.tsx",
  "apps/web/components/dealers/DealerSelectionShare.tsx",
  "apps/web/lib/catalog/offer-share.ts",
  "apps/web/lib/catalog/short-share-document.ts",
  "apps/web/lib/catalog/short-share-page.ts",
  "apps/web/lib/catalog/short-share.ts",
  "apps/web/lib/dealers/selection-clipboard.ts",
  "tests/browser/dealer-selection-share-fallback.mjs",
  "tests/browser/dealer-selection.mjs",
  "tests/browser/offer-share-fixture.tsx",
  "tests/browser/offer-share.mjs",
  "tests/browser/selection-social-preview.mjs",
  "tests/catalog-reference-share-context.test.ts",
  "tests/dealer-selection-clipboard.test.ts",
  "tests/dealer-selection-share.test.ts",
  "tests/helpers/selection-social-preview-fixture.mjs",
  "tests/offer-share.test.ts",
  "tests/selection-social-preview.test.ts",
  "tests/short-share.test.ts"
]);
export const SHARING_RESTORATION_REVIEWED_FILES = Object.freeze([
  {
    "path": "apps/web/app/(public)/s/[token]/page.tsx",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "e7c009b4814116712479069d204c21ece65ce40d9b4fd6f5fc9f836c5671d483"
  },
  {
    "path": "apps/web/app/(public)/s/[token]/route.ts",
    "beforeMode": "100644",
    "beforeSha256": "9ad303a6d14a882b490a5560904a2f3575745dc7b283a8dfef1a5a218855cb83",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/components/catalog/InlineOfferParameters.tsx",
    "beforeMode": "100644",
    "beforeSha256": "fdaaa06036f52e690013fb5313e4bd0d89f9c08d55223ce3749d128be0cb50b5",
    "afterMode": "100644",
    "afterSha256": "e19312fb46af5f7e28466e521ba905607dfc0514b660fc4824198c876ce0ac94"
  },
  {
    "path": "apps/web/components/catalog/ShareLinkButton.tsx",
    "beforeMode": "100644",
    "beforeSha256": "3eabe16d87c6a6f36d4f541abed2051dffb2dcf590e935fdb7b544d6e7b9d542",
    "afterMode": "100644",
    "afterSha256": "325e599b9bb0f6d7c86f36457f720970521e43a9bf4a712b0c5a96635b50b7a4"
  },
  {
    "path": "apps/web/components/dealers/DealerSelectionShare.tsx",
    "beforeMode": "100644",
    "beforeSha256": "dae25fc22167ede9fd1a4ebc51e1804453711105ad1d79181cdbe04ba14fc95a",
    "afterMode": "100644",
    "afterSha256": "a5eb9d3b5ab115b8c45baa3fb0df7a789caf070aec992ff865ad881d2db2d3e6"
  },
  {
    "path": "apps/web/lib/catalog/offer-share.ts",
    "beforeMode": "100644",
    "beforeSha256": "8095d32b5c15b7dac38f626b121a371d2bf0ce9d0b1cf034f8981a76eb4ce20e",
    "afterMode": "100644",
    "afterSha256": "e1152aa4a50f4373bd006a3d2d96b7faa3f79a9530eb4867451327470cf60081"
  },
  {
    "path": "apps/web/lib/catalog/short-share-document.ts",
    "beforeMode": "100644",
    "beforeSha256": "b2e810b1653d62af3f2d908f7fbb53f67f7e26f41553feb3b28f006c91a4ef84",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/lib/catalog/short-share-page.ts",
    "beforeMode": "100644",
    "beforeSha256": "6c9704205d2968d6b927e64cf58cfc19bb41eaccb0543d9e2d2b507d5ef6f629",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/lib/catalog/short-share.ts",
    "beforeMode": "100644",
    "beforeSha256": "afebd612bf0866db4d4f3917dd41d3f1f2331f0d793b21154f2a8b90758a966a",
    "afterMode": "100644",
    "afterSha256": "a20c4be26cef93097fc69772ba5cd549e7b00306860804b82bb5aaac44dfcbe5"
  },
  {
    "path": "apps/web/lib/dealers/selection-clipboard.ts",
    "beforeMode": "100644",
    "beforeSha256": "fe1d643a661564add722cea368cf1bcdb97e2639d43742db4157c60daa12ae2a",
    "afterMode": "100644",
    "afterSha256": "396e110fb9eaec333796692232725cb288806ddf53393a49a86bf5f81efbf064"
  },
  {
    "path": "tests/browser/dealer-selection-share-fallback.mjs",
    "beforeMode": "100644",
    "beforeSha256": "c70546a05995fc4f5e11f723f1bcde970dc4566ce2ad8f34ad7ad9ec85b6bac8",
    "afterMode": "100644",
    "afterSha256": "a0fc5f37a83b8dedfc46b4232d6445217d6ec24cb77c1598fe13eba359c69fd4"
  },
  {
    "path": "tests/browser/dealer-selection.mjs",
    "beforeMode": "100644",
    "beforeSha256": "071ce8861f81c56b54644bfd1a813fe561b507c8f944a8785ce1e1d5a0bf5a37",
    "afterMode": "100644",
    "afterSha256": "65c0c5800c1578262d9d8ec561e0482847892b0458e270b7037dde6d0d706051"
  },
  {
    "path": "tests/browser/offer-share-fixture.tsx",
    "beforeMode": "100644",
    "beforeSha256": "78fb292123985f080f2f6283ba7b08bd03987c24bceab1a840abfefef1217c61",
    "afterMode": "100644",
    "afterSha256": "0270023b043823e701618739a62decb7fca991baa7ba4ab52edeb404abe5795c"
  },
  {
    "path": "tests/browser/offer-share.mjs",
    "beforeMode": "100644",
    "beforeSha256": "4010f006b66a8d291860898d34a1772878da897da691b413c7a91af10978b606",
    "afterMode": "100644",
    "afterSha256": "49cafc065ce5298d359a286e370ca96439e48554079ef5525e609ce76f7a9fe6"
  },
  {
    "path": "tests/browser/selection-social-preview.mjs",
    "beforeMode": "100644",
    "beforeSha256": "e0a079e74d44bbfea3c42a1b466fa60395e13fa8dfe587895b826c7a226f120b",
    "afterMode": "100644",
    "afterSha256": "27038bd7b48566bcb678abcc98f00d1bb3ce3d51e82e2b9f67f799352f424c97"
  },
  {
    "path": "tests/catalog-reference-share-context.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "1f3c82aa5e8d37f7ad82a65cb67d74f79f075e2c92497b99803a832020aa7e5a",
    "afterMode": "100644",
    "afterSha256": "5e19928fc1920261adc3a1dd6ceae5fb2d5f55bf4d1b46cac714ab7089a3d80c"
  },
  {
    "path": "tests/dealer-selection-clipboard.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "27a08a8cf5f2ba802864ece2ffd3f0a9df83c8199f00c3a649a0e4ee979216cc",
    "afterMode": "100644",
    "afterSha256": "1d79223cd773913298cc33bdea56c822f0055938cff51b28775f30e8bf89b663"
  },
  {
    "path": "tests/dealer-selection-share.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "86d13fac396914039a3b6c494a4ab216522cfa52e13b6159362841143b8bafc3",
    "afterMode": "100644",
    "afterSha256": "e072ff7204435b66c3177aba4db0992a460e6c6fd32a34ad90f7e162ad3059ee"
  },
  {
    "path": "tests/helpers/selection-social-preview-fixture.mjs",
    "beforeMode": "100644",
    "beforeSha256": "9777daf374310dd3a151f88902c47f47c157213810797396c229d967e752fa15",
    "afterMode": "100644",
    "afterSha256": "7e399f14b3e5601024cff108f86c2e331e54b2729b23ce723b283caea8b002fe"
  },
  {
    "path": "tests/offer-share.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "aabb635f6d1b0fcc3fbf745e6effe042ea7a559ca0a06e0fa7a912432881a26d",
    "afterMode": "100644",
    "afterSha256": "fdf5a17eb48d1d4e96f0dca77bfdf3cad546d376f3aa551c50b16f291b5c2aa3"
  },
  {
    "path": "tests/selection-social-preview.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "54777a5b2b0fde8797672f6fc1706d7cbeb371e7edcc8261deda4c270fe7b458",
    "afterMode": "100644",
    "afterSha256": "e83feedbab0cece526d0e0278b065cec60a4153226aa36148946d8c681440d81"
  },
  {
    "path": "tests/short-share.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "19a002fe9b1ada17f894885ff7a332ace30dd29f9e8718adb33223387191503d",
    "afterMode": "100644",
    "afterSha256": "27e8cfc62f3f4c9cc2b69be752d9b18d5d87569b08fc5cedf7c74a2d9b58fdf3"
  }
]);
export const SHARING_RESTORATION_EXACT_SOURCE_PROOF = Object.freeze({
  "version": 1,
  "kind": "sharing-restoration-source-v1",
  "retainedRuntime": "c9f9e7f4a98e78c3ba9a6415f30dbcc2f0a1100f",
  "runtimeSha": "03784d47d85a1e07edfecbb58c6ad8898889cdd3",
  "runtimeTree": "e9edb150789f4588e80d476d99f7cc98743cb0a8",
  "runtimeDiffSha256": "3b88ff6d715448c69556e74cdfee97df920b88fe5ca7366506148a505cd002af",
  "manifestSha256": "fa386b56bc9e4d37892a7a18f8a0178bd7c17b67fe52fc4584974978b03b73b2",
  "files": 22
});
export const SHARING_RESTORATION_CODE_PATHS = Object.freeze(
  SHARING_RESTORATION_REVIEWED_FILES.map(row => row.path).sort());
const hash = raw => createHash('sha256').update(raw).digest('hex');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const safePath = value => typeof value === 'string' && value.length > 0 && !value.startsWith('/')
  && !/[\x00-\x1f\x7f\\]/.test(value) && !value.split('/').some(part => ['', '.', '..'].includes(part));
const need = (value, code) => { if (!value) throw Error('sharing_restoration_' + code); };

export function sharingRestorationBindingReady() {
  const proof = SHARING_RESTORATION_EXACT_SOURCE_PROOF;
  const rows = SHARING_RESTORATION_REVIEWED_FILES, paths = SHARING_RESTORATION_CODE_PATHS;
  return revision(SHARING_RESTORATION_RETAINED_RUNTIME)
    && /^sha256:[a-f0-9]{64}$/.test(SHARING_RESTORATION_RETAINED_IMAGE)
    && proof.version === 1 && proof.kind === 'sharing-restoration-source-v1'
    && proof.retainedRuntime === SHARING_RESTORATION_RETAINED_RUNTIME
    && revision(proof.runtimeSha) && proof.runtimeSha !== proof.retainedRuntime && revision(proof.runtimeTree)
    && digest(proof.runtimeDiffSha256) && digest(proof.manifestSha256)
    && Number.isSafeInteger(proof.files) && proof.files > 0 && proof.files >= SHARING_RESTORATION_REQUIRED_PATHS.length
    && rows.length === proof.files && paths.length === rows.length && new Set(paths).size === paths.length
    && same(rows.map(row => row.path), paths)
    && SHARING_RESTORATION_REQUIRED_PATHS.every(path => paths.includes(path))
    && rows.every(row => object(row)
      && same(Object.keys(row).sort(), ['afterMode', 'afterSha256', 'beforeMode', 'beforeSha256', 'path'])
      && safePath(row.path) && (row.afterMode === null && row.afterSha256 === null
        || ['100644', '100755'].includes(row.afterMode) && digest(row.afterSha256))
      && (row.beforeMode === null && row.beforeSha256 === null
        || ['100644', '100755'].includes(row.beforeMode) && digest(row.beforeSha256))
      && (row.beforeMode !== row.afterMode || row.beforeSha256 !== row.afterSha256))
    && hash(JSON.stringify(rows)) === proof.manifestSha256;
}

export function isSharingRestorationProfile(plan) {
  return sharingRestorationBindingReady()
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === SHARING_RESTORATION_RETAINED_RUNTIME
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].every(key => plan[key] === SHARING_RESTORATION_EXACT_SOURCE_PROOF[key])
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && Array.isArray(plan.runtimeFiles) && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), SHARING_RESTORATION_CODE_PATHS);
}

export function sharingRestorationSourceProofPassed(proof, plan) {
  const expected = SHARING_RESTORATION_EXACT_SOURCE_PROOF;
  return isSharingRestorationProfile(plan) && object(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => Object.hasOwn(proof, key) && same(proof[key], value))
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifySharingRestorationReviewedSource({git, plan}) {
  need(sharingRestorationSourceProofPassed(SHARING_RESTORATION_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  for (const row of SHARING_RESTORATION_REVIEWED_FILES) {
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
  return SHARING_RESTORATION_EXACT_SOURCE_PROOF;
}

// Additive dispatch preserves both accepted predecessor modules and their exact receipts.
export const isSelectionSocialPreviewFamilyProfile = plan =>
  isSelectionSocialPreviewProfile(plan) || isSharingRestorationProfile(plan);
export const selectionSocialPreviewFamilySourceProofPassed = (proof, plan) =>
  isSharingRestorationProfile(plan) ? sharingRestorationSourceProofPassed(proof, plan)
    : selectionSocialPreviewSourceProofPassed(proof, plan);
export const verifySelectionSocialPreviewFamilyReviewedSource = options =>
  isSharingRestorationProfile(options.plan) ? verifySharingRestorationReviewedSource(options)
    : verifySelectionSocialPreviewReviewedSource(options);

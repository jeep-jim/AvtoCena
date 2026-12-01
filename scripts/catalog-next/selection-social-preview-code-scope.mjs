import {createHash} from 'node:crypto';

/** Exact owner-requested selection social-preview successor of accepted MINI/count runtime.
 * Reviewed source bytes are pinned independently. Historical profiles remain immutable. */
export const SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME = '88a17d804fb049477d893d69d79defe70b928dd5';
export const SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE = 'sha256:b9cac54f7dca00d2e98af0c01f60d94a294193f946ca8df30fe055575d4ec129';
// Exact before/after bytes, including the reviewed replacement of page.tsx with route.ts.
export const SELECTION_SOCIAL_PREVIEW_REQUIRED_PATHS = Object.freeze([
  "apps/web/app/(public)/api/dealers/social-image/[asset]/route.ts",
  "apps/web/app/(public)/s/[token]/page.tsx",
  "apps/web/app/(public)/s/[token]/route.ts",
  "apps/web/components/dealers/DealerSelectionShare.tsx",
  "apps/web/lib/catalog/short-share-document.ts",
  "apps/web/lib/catalog/short-share-page.ts",
  "apps/web/lib/catalog/short-share.ts",
  "apps/web/lib/catalog/social-image.ts",
  "apps/web/lib/dealers/selection-share-server.ts",
  "apps/web/lib/dealers/social-preview-assets.ts",
  "tests/browser/dealer-selection-share-fallback-fixture.tsx",
  "tests/browser/dealer-selection-share-fallback.mjs",
  "tests/browser/selection-social-preview.mjs",
  "tests/catalog-reference-share-context.test.ts",
  "tests/dealer-selection-clipboard.test.ts",
  "tests/dealer-selection-share.test.ts",
  "tests/helpers/selection-social-preview-fixture.mjs",
  "tests/selection-social-preview.test.ts"
]);
export const SELECTION_SOCIAL_PREVIEW_REVIEWED_FILES = Object.freeze([
  {
    "path": "apps/web/app/(public)/api/dealers/social-image/[asset]/route.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "c1c790e8581e5cbd30cc4c7a7bc62455931906933b2bbd3786be6936877a97ed"
  },
  {
    "path": "apps/web/app/(public)/s/[token]/page.tsx",
    "beforeMode": "100644",
    "beforeSha256": "e7c009b4814116712479069d204c21ece65ce40d9b4fd6f5fc9f836c5671d483",
    "afterMode": null,
    "afterSha256": null
  },
  {
    "path": "apps/web/app/(public)/s/[token]/route.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "9ad303a6d14a882b490a5560904a2f3575745dc7b283a8dfef1a5a218855cb83"
  },
  {
    "path": "apps/web/components/dealers/DealerSelectionShare.tsx",
    "beforeMode": "100644",
    "beforeSha256": "3f6ce316f07b139d04be9d0ca3afacf9dfddad0d91f2d65113b545db1dba2c0b",
    "afterMode": "100644",
    "afterSha256": "ac8ab4f06f5361c2af250cf8cf968dc3bf610314def82849af8302d936d2ae55"
  },
  {
    "path": "apps/web/lib/catalog/short-share-document.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "b2e810b1653d62af3f2d908f7fbb53f67f7e26f41553feb3b28f006c91a4ef84"
  },
  {
    "path": "apps/web/lib/catalog/short-share-page.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "6c9704205d2968d6b927e64cf58cfc19bb41eaccb0543d9e2d2b507d5ef6f629"
  },
  {
    "path": "apps/web/lib/catalog/short-share.ts",
    "beforeMode": "100644",
    "beforeSha256": "5df3b2bcf9a0c491cb318599fe51101a8f873bebcf7b65390dde0cf23820de88",
    "afterMode": "100644",
    "afterSha256": "afebd612bf0866db4d4f3917dd41d3f1f2331f0d793b21154f2a8b90758a966a"
  },
  {
    "path": "apps/web/lib/catalog/social-image.ts",
    "beforeMode": "100644",
    "beforeSha256": "2046408e230c070b14a855ad2d8e2998ed4c30378849d3002c4ca8b754df729d",
    "afterMode": "100644",
    "afterSha256": "07cddc8353a69780a74e2add7851a01909356b7e2fcd5c3c0e7be5f639bde4ac"
  },
  {
    "path": "apps/web/lib/dealers/selection-share-server.ts",
    "beforeMode": "100644",
    "beforeSha256": "26fdb29acdebf4916f12555604a0bdf70b45a6b2de13ae7cb2db17af8d8d8999",
    "afterMode": "100644",
    "afterSha256": "f623a9fe27b3a1ad2b615878b64262bd689bc2009a4bfa054a46b8b497a7d7c9"
  },
  {
    "path": "apps/web/lib/dealers/social-preview-assets.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "f8c49c7a2d4cfe9f5419194144e1f037b312f68d5fea60c0024c5e908f416aba"
  },
  {
    "path": "tests/browser/dealer-selection-share-fallback-fixture.tsx",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "0290057c01e457b21b2e36edd1dbf060c2574083594224ac969b41e13d7ce683"
  },
  {
    "path": "tests/browser/dealer-selection-share-fallback.mjs",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "47b6f7f14a77d0310e6f098ed857e97880b341044d8d1d61acffa8869b05b6fb"
  },
  {
    "path": "tests/browser/selection-social-preview.mjs",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "e0a079e74d44bbfea3c42a1b466fa60395e13fa8dfe587895b826c7a226f120b"
  },
  {
    "path": "tests/catalog-reference-share-context.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "5e19928fc1920261adc3a1dd6ceae5fb2d5f55bf4d1b46cac714ab7089a3d80c",
    "afterMode": "100644",
    "afterSha256": "1f3c82aa5e8d37f7ad82a65cb67d74f79f075e2c92497b99803a832020aa7e5a"
  },
  {
    "path": "tests/dealer-selection-clipboard.test.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "58ecd10ed996b123a819ba838b33ed4bf466fd673a0d3c98885bc880ed907223"
  },
  {
    "path": "tests/dealer-selection-share.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "c2fed981329174ad37a4faadcb191f3c54cb125b033700778c169caaa06bc971",
    "afterMode": "100644",
    "afterSha256": "86d13fac396914039a3b6c494a4ab216522cfa52e13b6159362841143b8bafc3"
  },
  {
    "path": "tests/helpers/selection-social-preview-fixture.mjs",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "cd87334a4f239c32554b905e4d07f272dbd08b02fc77e96525d64f66820d6e16"
  },
  {
    "path": "tests/selection-social-preview.test.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "a11a5d65f5997030622d7f9a68cfb13a9ffb5e4dbdb7c762caffe867b46215cd"
  }
].map(row => Object.freeze(row)));
export const SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF = Object.freeze({
  "version": 1,
  "kind": "selection-social-preview-source-v1",
  "retainedRuntime": "88a17d804fb049477d893d69d79defe70b928dd5",
  "runtimeSha": "d3d505fcd969a6a0d984def99bc4f71c2a43d210",
  "runtimeTree": "9439507a9d0ce68e8572a45f72d5b7e9150d913f",
  "runtimeDiffSha256": "3036732592bd97d990886c8663e1ba1d630e234e5a3a028bdf55efb60021c386",
  "manifestSha256": "f98d282d716955e382834224033134a7428cb162f528b33eda040854f84c02e0",
  "files": 18
});
export const SELECTION_SOCIAL_PREVIEW_CODE_PATHS = Object.freeze(
  SELECTION_SOCIAL_PREVIEW_REVIEWED_FILES.map(row => row.path).sort());
const hash = raw => createHash('sha256').update(raw).digest('hex');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const safePath = value => typeof value === 'string' && value.length > 0 && !value.startsWith('/')
  && !/[\x00-\x1f\x7f\\]/.test(value) && !value.split('/').some(part => ['', '.', '..'].includes(part));
const need = (value, code) => { if (!value) throw Error('selection_social_preview_' + code); };

export function selectionSocialPreviewBindingReady() {
  const proof = SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF;
  const rows = SELECTION_SOCIAL_PREVIEW_REVIEWED_FILES, paths = SELECTION_SOCIAL_PREVIEW_CODE_PATHS;
  return revision(SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME)
    && /^sha256:[a-f0-9]{64}$/.test(SELECTION_SOCIAL_PREVIEW_RETAINED_IMAGE)
    && proof.version === 1 && proof.kind === 'selection-social-preview-source-v1'
    && proof.retainedRuntime === SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME
    && revision(proof.runtimeSha) && proof.runtimeSha !== proof.retainedRuntime && revision(proof.runtimeTree)
    && digest(proof.runtimeDiffSha256) && digest(proof.manifestSha256)
    && Number.isSafeInteger(proof.files) && proof.files > 0 && proof.files >= SELECTION_SOCIAL_PREVIEW_REQUIRED_PATHS.length
    && rows.length === proof.files && paths.length === rows.length && new Set(paths).size === paths.length
    && same(rows.map(row => row.path), paths)
    && SELECTION_SOCIAL_PREVIEW_REQUIRED_PATHS.every(path => paths.includes(path))
    && rows.every(row => object(row)
      && same(Object.keys(row).sort(), ['afterMode', 'afterSha256', 'beforeMode', 'beforeSha256', 'path'])
      && safePath(row.path) && (row.afterMode === null && row.afterSha256 === null
        || ['100644', '100755'].includes(row.afterMode) && digest(row.afterSha256))
      && (row.beforeMode === null && row.beforeSha256 === null
        || ['100644', '100755'].includes(row.beforeMode) && digest(row.beforeSha256))
      && (row.beforeMode !== row.afterMode || row.beforeSha256 !== row.afterSha256))
    && hash(JSON.stringify(rows)) === proof.manifestSha256;
}

export function isSelectionSocialPreviewProfile(plan) {
  return selectionSocialPreviewBindingReady()
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === SELECTION_SOCIAL_PREVIEW_RETAINED_RUNTIME
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].every(key => plan[key] === SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF[key])
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && Array.isArray(plan.runtimeFiles) && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), SELECTION_SOCIAL_PREVIEW_CODE_PATHS);
}

export function selectionSocialPreviewSourceProofPassed(proof, plan) {
  const expected = SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF;
  return isSelectionSocialPreviewProfile(plan) && object(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => Object.hasOwn(proof, key) && same(proof[key], value))
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifySelectionSocialPreviewReviewedSource({git, plan}) {
  need(selectionSocialPreviewSourceProofPassed(SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  for (const row of SELECTION_SOCIAL_PREVIEW_REVIEWED_FILES) {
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
  return SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF;
}

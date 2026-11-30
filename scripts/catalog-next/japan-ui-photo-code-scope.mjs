import {createHash} from 'node:crypto';

/** Exact UI/photo successor of accepted release 71. The accepted privacy
 * profile remains immutable. No protected-path exception is granted here. */
export const JAPAN_UI_PHOTO_RETAINED_RUNTIME = 'e7934c27983331cb51dca5aa1917341bbdca9732';
export const JAPAN_UI_PHOTO_RETAINED_IMAGE = 'sha256:dc3bbd030f879fa5c0f15aa4f6c825af309f3c60636d2cad4030ec52e4b2b3fd';
// Exact reviewed GitHub commit; every before/after regular blob is fixed.
export const JAPAN_UI_PHOTO_REVIEWED_FILES = Object.freeze([
  {
    "path": "apps/web/components/catalog/CatalogCard.tsx",
    "beforeMode": "100644",
    "beforeSha256": "e154fb9b25b5f7f8845aee3ed72ebfa138105da5585d2e177dfae139680c8801",
    "afterMode": "100644",
    "afterSha256": "b315547acc5a94a94056d679e2e497272e5fe860e4b58888aac77435dac49f5b"
  },
  {
    "path": "apps/web/components/catalog/CatalogCover.tsx",
    "beforeMode": "100644",
    "beforeSha256": "0eab7a3bb5da222a4c4aef2c0f10ab582c0ded9374021667b2b0565e904021fb",
    "afterMode": "100644",
    "afterSha256": "963928c921d4475cc9f3e61bc379b4666d1a034cd1190fae8133cd7e5f1b0aa6"
  },
  {
    "path": "apps/web/components/catalog/MarketResultCount.tsx",
    "beforeMode": "100644",
    "beforeSha256": "503e5c3f839c4bc7185dcc88ece59510a65827ebb8d2a521e191bc9cd0ac9046",
    "afterMode": "100644",
    "afterSha256": "198e09ac98c4caea83ab41a12dd5db5b4ed37790e614e6ba1fdffbdad79837f8"
  },
  {
    "path": "apps/web/components/catalog/PhotoBrowser.tsx",
    "beforeMode": "100644",
    "beforeSha256": "c3b1d4bb424389b5b536960c134aa99b2a9206f8e5b31f4a75fed142663f6edd",
    "afterMode": "100644",
    "afterSha256": "54902b64d836008151af4245d76210dba1300014d0e0ce4bf3ad734e407f57bf"
  },
  {
    "path": "apps/web/components/catalog/RecoverablePhoto.tsx",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "59444063e58a7a0746b92648c99268f57c600b316ef89f9ecc8af5fbd591dc7d"
  },
  {
    "path": "apps/web/components/catalog/SellerPrice.tsx",
    "beforeMode": "100644",
    "beforeSha256": "a95c137e87a1353e03f6ab33cceaa9aebc683fcee486bb8f1676e580cfb94e28",
    "afterMode": "100644",
    "afterSha256": "786e7ffe7f43e4ba46c58cfd21a4c26c2bfaec08eff9c88e8ce1ca845f6d79e6"
  },
  {
    "path": "apps/web/components/catalog/VehicleGallery.tsx",
    "beforeMode": "100644",
    "beforeSha256": "c2ea2b8ba17f2f311aedcb16259109708a1efbe127ef755ec22ea4be05d071ff",
    "afterMode": "100644",
    "afterSha256": "5055dbee70898f14f9e5e81165e357f3b23c8cb0c04103683ef3e96db6bca115"
  },
  {
    "path": "apps/web/components/catalog/catalog-sidebar.css",
    "beforeMode": "100644",
    "beforeSha256": "d092eb5fd4da027446e7ed16bf6296b92d14711fb1dcaa6b498ffcb7c7669298",
    "afterMode": "100644",
    "afterSha256": "d957ff2a67618916bb882726174f3b6adac6ac5a139421353392ca573772bc60"
  },
  {
    "path": "apps/web/components/catalog/protected-photo-retry.ts",
    "beforeMode": "100644",
    "beforeSha256": "9258cfb987f0687022cf0de3f4bc29ad4ef802f80147b08d84f541bf972f1489",
    "afterMode": "100644",
    "afterSha256": "5e66816cf6213ffca164ef9bc5fac5304df1211981d4d88864ef7bbcfd9ccbc6"
  },
  {
    "path": "tests/browser/catalog-photo-retry-fixture.tsx",
    "beforeMode": "100644",
    "beforeSha256": "a18fbecf9af2839b0f3a86a421a267ea0f3c4f4963c4661a302921cb395cd6f3",
    "afterMode": "100644",
    "afterSha256": "423b2a576266cf0a7202b7d329daf553867ff78686d32e2efedf5f1129af02ff"
  },
  {
    "path": "tests/browser/catalog-photo-retry.mjs",
    "beforeMode": "100644",
    "beforeSha256": "abdd0b6545f4b6580d13ba2d5021b5bd696ff033cf35c894b0b4d235f9c240b5",
    "afterMode": "100644",
    "afterSha256": "1b158df0b8225f95de4b269d7ee366241704108ea645c66e4fb619dcbc125d9e"
  },
  {
    "path": "tests/browser/catalog-sidebar-check.mjs",
    "beforeMode": "100644",
    "beforeSha256": "0b48cdaa704f09fb1f399ef691602556a46413b3a764788b65b467db32c80c12",
    "afterMode": "100644",
    "afterSha256": "b8d546790ae5758f2f447f3216803a3cbd0ad179f9975541d8b4b87fc4d29a2c"
  },
  {
    "path": "tests/browser/catalog-sidebar-fixture.tsx",
    "beforeMode": "100644",
    "beforeSha256": "9b301e8358f601ffe007f8e95551c313aa4959b3943fc87bcd38849b12b9abf1",
    "afterMode": "100644",
    "afterSha256": "c5004c9af601d2a07d8529b38fbfedf70d69519d9de89fc16e93247454ee237c"
  },
  {
    "path": "tests/catalog-japan-price-display.test.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "8f071f12fa54536d2408e4b0f32f5567b60a29420d475f5e6de6e549fe4bc063"
  },
  {
    "path": "tests/catalog-photo-retry.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "67050beb4450fcdac88d4002b0efefff72e2f2596b57745cbfc8e1309aca356d",
    "afterMode": "100644",
    "afterSha256": "c8ecc4282f3dfefd74f01c374402f4e739265aeb148f4dbf19842051d82db249"
  }
].map(row => Object.freeze(row)));
export const JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF = Object.freeze({
  "version": 1,
  "kind": "japan-ui-photo-source-v1",
  "retainedRuntime": "e7934c27983331cb51dca5aa1917341bbdca9732",
  "runtimeSha": "2f38102fd1c46e480684805ec879626c70e6eaa2",
  "runtimeTree": "7de11790c6654c4d1e067bfb6e78816f230d581e",
  "runtimeDiffSha256": "166dadb8708b3e61f213f9364d9442233cd5acc5f117feb47f293162e9d9816c",
  "manifestSha256": "44a17db6e76ac306dfe33ebccdec40b1820074c8731bfebef168b6173f2ab9b2",
  "files": 15
});
export const JAPAN_UI_PHOTO_CODE_PATHS = Object.freeze(JAPAN_UI_PHOTO_REVIEWED_FILES.map(row => row.path).sort());
const hash = raw => createHash('sha256').update(raw).digest('hex');
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const need = (value, code) => { if (!value) throw Error('japan_ui_photo_' + code); };

export function isJapanUiPhotoProfile(plan) {
  return plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === JAPAN_UI_PHOTO_RETAINED_RUNTIME
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && JAPAN_UI_PHOTO_CODE_PATHS.length > 0 && Array.isArray(plan.runtimeFiles)
    && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), JAPAN_UI_PHOTO_CODE_PATHS);
}

export function japanUiPhotoSourceProofPassed(proof, plan) {
  const expected = JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF;
  return isJapanUiPhotoProfile(plan) && expected.version === 1
    && proof !== null && typeof proof === 'object' && !Array.isArray(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => same(proof[key], value))
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifyJapanUiPhotoReviewedSource({git, plan}) {
  need(japanUiPhotoSourceProofPassed(JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  need(JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF.files === JAPAN_UI_PHOTO_REVIEWED_FILES.length
    && hash(JSON.stringify(JAPAN_UI_PHOTO_REVIEWED_FILES)) === JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF.manifestSha256,
  'reviewed_manifest');
  for (const row of JAPAN_UI_PHOTO_REVIEWED_FILES) {
    for (const [prefix, revision] of [['before', plan.retainedRuntime], ['after', plan.runtimeSha]]) {
      const entry = String(await git(['ls-tree', '-z', revision, '--', ':(literal)' + row.path]));
      if (row[prefix + 'Sha256'] === null) {
        need(row[prefix + 'Mode'] === null && entry === '', 'absent_file');
      } else {
        need(['100644', '100755'].includes(row[prefix + 'Mode'])
          && entry.startsWith(row[prefix + 'Mode'] + ' blob ') && entry.endsWith('\t' + row.path + '\0')
          && entry.split('\0').length === 2, 'regular_file');
        const bytes = await git(['show', revision + ':' + row.path]);
        need(hash(bytes) === row[prefix + 'Sha256'], 'reviewed_bytes');
      }
    }
  }
  return JAPAN_UI_PHOTO_EXACT_SOURCE_PROOF;
}

import {createHash} from 'node:crypto';

/** Exact combined UI/photo, functional-cookie and pricing-read recovery delta
 * from accepted release71. The original 21 UI/cookie blobs remain unchanged.
 * The unaccepted UI candidate is reviewed source ancestry only. Its immutable
 * 15-file proof is retained alongside the six new cookie blobs; no protected
 * exception or accepted-state promotion is granted to that failed candidate. */
export const COOKIE_NOTICE_RETAINED_RUNTIME = 'e7934c27983331cb51dca5aa1917341bbdca9732';
export const COOKIE_NOTICE_RETAINED_IMAGE = 'sha256:dc3bbd030f879fa5c0f15aa4f6c825af309f3c60636d2cad4030ec52e4b2b3fd';
export const COOKIE_NOTICE_PRICING_READ_RECOVERY_PATHS = Object.freeze([
  'apps/web/lib/catalog/ajes-admitted-pricing.ts',
  'apps/web/lib/catalog/ajes-client.ts',
  'apps/web/lib/catalog/ajes-critical-read.ts',
  'tests/ajes-pricing-read-recovery.test.ts',
]);
export const COOKIE_NOTICE_REVIEWED_FILES = Object.freeze([
  {
    "path": "apps/web/app/(public)/layout.tsx",
    "beforeMode": "100644",
    "beforeSha256": "0c16dc9c83c7fcb40587a13f7abd80a63dcbb6aaabb7db324b2b43658283f4ba",
    "afterMode": "100644",
    "afterSha256": "f211fde009e183c7121b0fe3f43de752dc48dd3d2bd4921912eed0d06d13aeba"
  },
  {
    "path": "apps/web/components/catalog/CatalogCard.tsx",
    "beforeMode": "100644",
    "beforeSha256": "e154fb9b25b5f7f8845aee3ed72ebfa138105da5585d2e177dfae139680c8801",
    "afterMode": "100644",
    "afterSha256": "f8fbf12cae608c858526c9090f9f97540fb90adf5f7e5b613f9b00e337c8eff7"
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
    "path": "apps/web/components/legal/CookieNotice.tsx",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "44abf0cfc7de618e8ea9492ad239f44c9aa905189ad9b94a6418e9c86f428556"
  },
  {
    "path": "apps/web/lib/catalog/ajes-admitted-pricing.ts",
    "beforeMode": "100644",
    "beforeSha256": "e7e85e907a944738065615def5399e8476995905efc2e17981f21eb4b41dba57",
    "afterMode": "100644",
    "afterSha256": "f4cde3bc8ac552097775dbec5ee06d8aac17a301e1f0cd44ad8a8d318abd4731"
  },
  {
    "path": "apps/web/lib/catalog/ajes-client.ts",
    "beforeMode": "100644",
    "beforeSha256": "b4b54caef0a970efd9a2ef19bcb6dd61939e0eb2256392417851fd06f09d6b6f",
    "afterMode": "100644",
    "afterSha256": "2f5c40ee6cd9cbb674a845b0e2f17c1817f9cedde45c2c661f36d2615faeca24"
  },
  {
    "path": "apps/web/lib/catalog/ajes-critical-read.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "a42e9417ee58f18425dee75f6020bcac214163bb18a1442435a4c1b827c5bf8b"
  },
  {
    "path": "apps/web/lib/cookie-notice.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "17ec7f8dd7799783d621aa392f285ead3887c0ffbb8f25bbc95660cf2327db51"
  },
  {
    "path": "tests/ajes-pricing-read-recovery.test.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "7ff70da558caaac060fe100c95f43f2d55fafe01685ea492cbb5d34bed717191"
  },
  {
    "path": "tests/browser/catalog-photo-retry-fixture.tsx",
    "beforeMode": "100644",
    "beforeSha256": "a18fbecf9af2839b0f3a86a421a267ea0f3c4f4963c4661a302921cb395cd6f3",
    "afterMode": "100644",
    "afterSha256": "ead5091b6e1b941030be9fc80916f598ea54ef92673134e3a4b9b29793cdf37c"
  },
  {
    "path": "tests/browser/catalog-photo-retry.mjs",
    "beforeMode": "100644",
    "beforeSha256": "abdd0b6545f4b6580d13ba2d5021b5bd696ff033cf35c894b0b4d235f9c240b5",
    "afterMode": "100644",
    "afterSha256": "f8613d3da33070988f8526ef03708acac1403cd17dba9bc98bb4a7eb9ff8b827"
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
    "path": "tests/browser/cookie-notice-fixture.tsx",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "2d3b665a7b57a4d29f3d9cbea6aa4653c305e1825695d35b83d1a9bc1b5006bd"
  },
  {
    "path": "tests/browser/cookie-notice.mjs",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "1d6bd02e702d94946bdf06aeb45e00d3b2a091296feddd93ddc99fddacc5c96d"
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
  },
  {
    "path": "tests/cookie-notice.test.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "02e4b576a38706bad12ecac3a2f4da95a272908c486f8988d5113d5cd67aaf8d"
  }
].map(row => Object.freeze(row)));
export const COOKIE_NOTICE_EXACT_SOURCE_PROOF = Object.freeze({
  "version": 1,
  "kind": "cookie-notice-source-v1",
  "retainedRuntime": "e7934c27983331cb51dca5aa1917341bbdca9732",
  "runtimeSha": "70369b89422f8c32cb0e1c46b74248610be1dec2",
  "runtimeTree": "a4d2beabb2c6a547ad851de2130873103330b8df",
  "runtimeDiffSha256": "e65efe3f92a3af4ccc954ae93af7cc28a3912b315fd185c667c047a0a3661430",
  "manifestSha256": "cb7838458757973c0f89040fbe84846339c3ba959c4023db768e2feb3ee49ee0",
  "files": 25
});
export const COOKIE_NOTICE_CODE_PATHS = Object.freeze(COOKIE_NOTICE_REVIEWED_FILES.map(row => row.path).sort());
const hash = raw => createHash('sha256').update(raw).digest('hex');
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const need = (value, code) => { if (!value) throw Error('cookie_notice_' + code); };

export function isCookieNoticeProfile(plan) {
  const expected = COOKIE_NOTICE_EXACT_SOURCE_PROOF;
  return revision(COOKIE_NOTICE_RETAINED_RUNTIME)
    && typeof COOKIE_NOTICE_RETAINED_IMAGE === 'string' && /^sha256:[a-f0-9]{64}$/.test(COOKIE_NOTICE_RETAINED_IMAGE)
    && revision(expected.runtimeSha) && revision(expected.runtimeTree)
    && digest(expected.runtimeDiffSha256) && digest(expected.manifestSha256)
    && expected.retainedRuntime === COOKIE_NOTICE_RETAINED_RUNTIME
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === COOKIE_NOTICE_RETAINED_RUNTIME
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && COOKIE_NOTICE_CODE_PATHS.length > 0 && Array.isArray(plan.runtimeFiles)
    && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), COOKIE_NOTICE_CODE_PATHS);
}

export function cookieNoticeSourceProofPassed(proof, plan) {
  const expected = COOKIE_NOTICE_EXACT_SOURCE_PROOF;
  return isCookieNoticeProfile(plan) && expected.version === 1
    && proof !== null && typeof proof === 'object' && !Array.isArray(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => same(proof[key], value))
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifyCookieNoticeReviewedSource({git, plan}) {
  need(cookieNoticeSourceProofPassed(COOKIE_NOTICE_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  need(COOKIE_NOTICE_EXACT_SOURCE_PROOF.files === COOKIE_NOTICE_REVIEWED_FILES.length
    && hash(JSON.stringify(COOKIE_NOTICE_REVIEWED_FILES)) === COOKIE_NOTICE_EXACT_SOURCE_PROOF.manifestSha256,
  'reviewed_manifest');
  for (const row of COOKIE_NOTICE_REVIEWED_FILES) {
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
  return COOKIE_NOTICE_EXACT_SOURCE_PROOF;
}

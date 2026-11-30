import {createHash} from 'node:crypto';

/** A separately reviewed numeric-only vehicle-counter UI successor of release77.
 * The accepted cookie/pricing proof stays immutable. This exact successor authorizes
 * only the reviewed UI and test blobs below; no supplier or pricing exception exists. */
export const NUMERIC_COUNT_UI_RETAINED_RUNTIME = '70369b89422f8c32cb0e1c46b74248610be1dec2';
export const NUMERIC_COUNT_UI_RETAINED_IMAGE = 'sha256:fab9d166f88050113d33b6a52e617a75055eb9de41c2fea5cfb1117d83bb39bf';
export const NUMERIC_COUNT_UI_REVIEWED_FILES = Object.freeze([
  {
    "path": "apps/web/app/(public)/results/results-impl.tsx",
    "beforeMode": "100644",
    "beforeSha256": "e8b8bd39ce51398aa9cd0b916e067a6f391dda1fffad0b04adfbba86fb99789d",
    "afterMode": "100644",
    "afterSha256": "ed02dee88bbad28766d42ef712511634a07e827620ea8e33008e0ba29815bf9b"
  },
  {
    "path": "apps/web/components/catalog/CatalogCountLabel.tsx",
    "beforeMode": "100644",
    "beforeSha256": "fe614e1cc872527cf1b0decc777f783361dc775abb9c929e8fe41483cd97a621",
    "afterMode": "100644",
    "afterSha256": "7d22f0561bd112f6a44c25c5973c4c00140a50d310857323ee55eb5214420f50"
  },
  {
    "path": "apps/web/components/catalog/CatalogFilters.tsx",
    "beforeMode": "100644",
    "beforeSha256": "574d0597a66a2e8fb87ad0fe82c85649e03d9d459d59d16b3426ff81dd99f6e3",
    "afterMode": "100644",
    "afterSha256": "142ef98ccc06392deae4b9cba53671c95b7737c3590a735f93c2e31be5cc88ee"
  },
  {
    "path": "apps/web/components/catalog/CatalogLoadMore.tsx",
    "beforeMode": "100644",
    "beforeSha256": "2e1eca061ad54bfca3a088322e85e5e582b1993917de7f18f0b92f853f2ad631",
    "afterMode": "100644",
    "afterSha256": "3d6beaa1d888cf196c1c204856247cd9087cfc6014d9cb2dbd9c16624c108956"
  },
  {
    "path": "apps/web/components/catalog/DealerGreenCatalog.tsx",
    "beforeMode": "100644",
    "beforeSha256": "fe8d742d250d83c65ca1cc0df054eaa75d5a1f97f17292738aa1cf0367ffb05c",
    "afterMode": "100644",
    "afterSha256": "99e862ef31dc8288ad4965a868089bb22fda2b3c546d9daabe88d2e2107da710"
  },
  {
    "path": "apps/web/components/catalog/JapanCatalogCount.tsx",
    "beforeMode": "100644",
    "beforeSha256": "ed8dacb3d83f2c0289b7d0146622b1a64634673041da9d1e8e937d0b71da4576",
    "afterMode": "100644",
    "afterSha256": "b805f303baf22d0961858e99f4f320049d794b9e157b8c510e419ce2f3e9f005"
  },
  {
    "path": "apps/web/components/home/HomePageClient.tsx",
    "beforeMode": "100644",
    "beforeSha256": "7876f966e50cd652b6c89d555a8d76044a179b09f6dc3c01e329846ae78f42f8",
    "afterMode": "100644",
    "afterSha256": "69c695b69ac50c69be12d42b68528d5577ea77c23d861f425b19742963e01fbb"
  },
  {
    "path": "tests/ajes-count-display.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "ae5f4702bd33f0bd0bc534f145f2a8c473e8c86cfc997e76ce61ffbaf331dd63",
    "afterMode": "100644",
    "afterSha256": "49eb870cbbf8b6d32ad9b307493576e8d759bee2029dd064136eb50ed1b197c3"
  },
  {
    "path": "tests/browser/ajes-pagination.mjs",
    "beforeMode": "100644",
    "beforeSha256": "a677c0fba0a8bfd8a60440d4e1dc317f632ee3fde2296e097f1acfb1c0edbb0c",
    "afterMode": "100644",
    "afterSha256": "1b35f789129503b795c3483557796a9efdf4159169b04c0dbf392ed572af8f22"
  },
  {
    "path": "tests/browser/catalog-load-more.mjs",
    "beforeMode": "100644",
    "beforeSha256": "f1ef4e9cc37e0e4abda5030275143ab0251358148c9aa2b89798bd5f8071f88a",
    "afterMode": "100644",
    "afterSha256": "c6687aadf632bae2d9e4cdd0da20c58e393b55f1809979911e9d9e5c5aa2fcf5"
  },
  {
    "path": "tests/browser/catalog-navigation-recovery.mjs",
    "beforeMode": "100644",
    "beforeSha256": "d3f19bb657613e6b0641388c7c753e0041a69dd98d35bffb05f763d58a03369d",
    "afterMode": "100644",
    "afterSha256": "b01f1811a0f325d8ab3b34da5ae78c61d73ab78ac603d2b5c31ed27cbc1e0360"
  },
  {
    "path": "tests/browser/catalog-sidebar-check.mjs",
    "beforeMode": "100644",
    "beforeSha256": "b8d546790ae5758f2f447f3216803a3cbd0ad179f9975541d8b4b87fc4d29a2c",
    "afterMode": "100644",
    "afterSha256": "c7c67f9dc3dfbf15b2d20f40db7f45e9ec3aa34a3f9a77e7bcc98b8dbefef0eb"
  },
  {
    "path": "tests/browser/home-count.mjs",
    "beforeMode": "100644",
    "beforeSha256": "0ee9d48f4a2dd83033c3b8a274527b3ec49ad5f60518441f46337f71591bec9e",
    "afterMode": "100644",
    "afterSha256": "a1dad9ab12f46a03272c4ea3580347a24b6de97c120725309e9b23e8a7819102"
  },
  {
    "path": "tests/browser/mobile-filter-overlays.mjs",
    "beforeMode": "100644",
    "beforeSha256": "77eb3cc45232d85ae4beba293a3be71bf0cd1aa8c7c8a2830e588205d1b68625",
    "afterMode": "100644",
    "afterSha256": "a219edd431b2f63d508ef8a76c1ce3cecfa935f921b833c586456a615a076296"
  },
  {
    "path": "tests/browser/sticky-catalog.mjs",
    "beforeMode": "100644",
    "beforeSha256": "1526b62b6c2ec253fb0cb8449f5a728e9e573aace739273f603dff6622e12af3",
    "afterMode": "100644",
    "afterSha256": "b408111457e57472f82cd256589bef058bfd57e057eac5ce8487530d1a73329e"
  },
  {
    "path": "tests/catalog-japan-filter-rail.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "f626c345f3fec496a20beaeae494f979ae3199e7eb32d2600c0c90e7b829684c",
    "afterMode": "100644",
    "afterSha256": "12d9025b455a764774a5355eb8764858ad78a14d3c72a3e4f5a4b51d1852b768"
  }
].map(row => Object.freeze(row)));
export const NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF = Object.freeze({
  "version": 1,
  "kind": "numeric-count-ui-source-v1",
  "retainedRuntime": "70369b89422f8c32cb0e1c46b74248610be1dec2",
  "runtimeSha": "eddcd5564093a8982bf07e935167db91a887d5d1",
  "runtimeTree": "547fc5391153013a69241664671c64a3f3f1d0f2",
  "runtimeDiffSha256": "c933f95b15c5a98a6ca259ae953541a87b4cd85d5f22537f827c399794fd1f19",
  "manifestSha256": "d70154a0fcdc6bbf65a6ef86fdaf84f57f23ef109a5df1300bc8e868abbb97eb",
  "files": 16
});
export const NUMERIC_COUNT_UI_CODE_PATHS = Object.freeze(NUMERIC_COUNT_UI_REVIEWED_FILES.map(row => row.path).sort());
const hash = raw => createHash('sha256').update(raw).digest('hex');
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const need = (value, code) => { if (!value) throw Error('numeric_count_ui_' + code); };

export function isNumericCountUiProfile(plan) {
  const expected = NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF;
  return revision(NUMERIC_COUNT_UI_RETAINED_RUNTIME)
    && typeof NUMERIC_COUNT_UI_RETAINED_IMAGE === 'string' && /^sha256:[a-f0-9]{64}$/.test(NUMERIC_COUNT_UI_RETAINED_IMAGE)
    && revision(expected.runtimeSha) && revision(expected.runtimeTree)
    && digest(expected.runtimeDiffSha256) && digest(expected.manifestSha256)
    && expected.retainedRuntime === NUMERIC_COUNT_UI_RETAINED_RUNTIME
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === NUMERIC_COUNT_UI_RETAINED_RUNTIME
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && NUMERIC_COUNT_UI_CODE_PATHS.length > 0 && Array.isArray(plan.runtimeFiles)
    && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), NUMERIC_COUNT_UI_CODE_PATHS);
}

export function numericCountUiSourceProofPassed(proof, plan) {
  const expected = NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF;
  return isNumericCountUiProfile(plan) && expected.version === 1
    && proof !== null && typeof proof === 'object' && !Array.isArray(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => same(proof[key], value))
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifyNumericCountUiReviewedSource({git, plan}) {
  need(numericCountUiSourceProofPassed(NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  need(NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.files === NUMERIC_COUNT_UI_REVIEWED_FILES.length
    && hash(JSON.stringify(NUMERIC_COUNT_UI_REVIEWED_FILES)) === NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.manifestSha256,
  'reviewed_manifest');
  for (const row of NUMERIC_COUNT_UI_REVIEWED_FILES) {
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
  return NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF;
}

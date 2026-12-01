import {createHash} from 'node:crypto';

/** Exact owner-requested successor of accepted release81.
 * Bound to the verified seventeen-file R5 source manifest. Missing or changed
 * identities must fail before image building or any host contact. */
export const SELECTION_CITY_SHARING_RETAINED_RUNTIME = '6c0abce91fd092c3d556149ead931d9b41d1430f';
export const SELECTION_CITY_SHARING_RETAINED_IMAGE = 'sha256:4851c70cff38995ee68c767e008c8398a3f40c9d87c1226b738a31833b10b97b';
export const SELECTION_CITY_SHARING_REQUIRED_PATHS = Object.freeze([
  'apps/web/app/(public)/cars/offer/[id]/page.tsx',
  'apps/web/components/catalog/JapanSanctionsGuide.tsx',
  'apps/web/components/dealers/DealerSelectionShare.tsx',
  'apps/web/components/layout/RoutePreloader.tsx',
  'apps/web/lib/catalog/prepared-china-detail-city.ts',
  'apps/web/lib/catalog/short-share.ts',
  'tests/browser/crm-mobile-layout.mjs',
  'tests/browser/dealer-selection.mjs',
  'tests/browser/japan-sanctions-guide-fixture.tsx',
  'tests/browser/japan-sanctions-guide.mjs',
  'tests/browser/prepared-china-detail-city-fixture.tsx',
  'tests/browser/prepared-china-detail-city.mjs',
  'tests/catalog-editable-power-scenario.test.ts',
  'tests/dealer-selection-share.test.ts',
  'tests/japan-sanctions-guide.test.ts',
  'tests/japan-ui-completion.test.ts',
  'tests/prepared-china-detail-city.test.ts',
]);
export const SELECTION_CITY_SHARING_REVIEWED_FILES = Object.freeze([
  {
    "path": "apps/web/app/(public)/cars/offer/[id]/page.tsx",
    "beforeMode": "100644",
    "beforeSha256": "abae376e77bbb132fca80ed81ee2d1e6cb6d94b2feab24aeeed6266c02fb1415",
    "afterMode": "100644",
    "afterSha256": "71707f8975929041a11083ba4c353d3e3b6986813897b5c353e80836f51564e0"
  },
  {
    "path": "apps/web/components/catalog/JapanSanctionsGuide.tsx",
    "beforeMode": "100644",
    "beforeSha256": "a592a21b97fdd5fab74536b4aff0a9f9e28c1ff4ee2ec5de88cd33aa3d9ca4f2",
    "afterMode": "100644",
    "afterSha256": "19dc5e8b0997ceb9c942027adfc8342ddd926701d8ea1075a1cd5bcf0977633a"
  },
  {
    "path": "apps/web/components/dealers/DealerSelectionShare.tsx",
    "beforeMode": "100644",
    "beforeSha256": "53a2bc24d77e7fc93b5ab3d0db60a3327b0fa94758bd0f59d38936e3b1672c6f",
    "afterMode": "100644",
    "afterSha256": "3f6ce316f07b139d04be9d0ca3afacf9dfddad0d91f2d65113b545db1dba2c0b"
  },
  {
    "path": "apps/web/components/layout/RoutePreloader.tsx",
    "beforeMode": "100644",
    "beforeSha256": "c8e96dfaf70d345069fd7e485798474af0f494a314aa6f29da2f6eff9e401305",
    "afterMode": "100644",
    "afterSha256": "756b361bc181d6a1510e1df1c0910003c3232a67a48795010139acb0da6bbca7"
  },
  {
    "path": "apps/web/lib/catalog/prepared-china-detail-city.ts",
    "beforeMode": "100644",
    "beforeSha256": "e50eeda3079dd123e360dfde3da0a54eb1c640b0b5a949e4e72b9884c5c1247b",
    "afterMode": "100644",
    "afterSha256": "608b1b6bef439d87e81a6166944f2c915ce02aea5b46476ccd7b4801d722c50c"
  },
  {
    "path": "apps/web/lib/catalog/short-share.ts",
    "beforeMode": "100644",
    "beforeSha256": "7793193a3901c464f8dde8c0d7451d93092001091b1cde06b3b73c41005e9c60",
    "afterMode": "100644",
    "afterSha256": "5df3b2bcf9a0c491cb318599fe51101a8f873bebcf7b65390dde0cf23820de88"
  },
  {
    "path": "tests/browser/crm-mobile-layout.mjs",
    "beforeMode": "100644",
    "beforeSha256": "05a3a5ddfd980f3c74033e1d8f1bdc73f2648b6841efad57f602d1c5fa777b96",
    "afterMode": "100644",
    "afterSha256": "ca76497033838fad9de86c0ad9d9b6248034a8d41552d152feea330eb4a80590"
  },
  {
    "path": "tests/browser/dealer-selection.mjs",
    "beforeMode": "100644",
    "beforeSha256": "2178d5069e3b376c5ce0994781e82b434f113631f929c0e17bf597f14db11b5d",
    "afterMode": "100644",
    "afterSha256": "f294380e905669245ac0d6049121d79e5c6e9fbad7645db25ea79e8516cdabd7"
  },
  {
    "path": "tests/browser/japan-sanctions-guide-fixture.tsx",
    "beforeMode": "100644",
    "beforeSha256": "b6cd3aac805f7c67a21af0be96ad7c16188ee4a9c5103a2918f2592fa9649d12",
    "afterMode": "100644",
    "afterSha256": "7dad60ea2650d6378f5273fac4b7cf7825c9ab4fdc4ca44f5ca911923a31fa7c"
  },
  {
    "path": "tests/browser/japan-sanctions-guide.mjs",
    "beforeMode": "100644",
    "beforeSha256": "b8eb898442ceb59867885e7b0f34e5f23bc7013062726573ce1e2ee337fbdee0",
    "afterMode": "100644",
    "afterSha256": "9985182d7b56a6daddff5ce3e3524cffbbfc2673d48b773cc38926daf5804b4e"
  },
  {
    "path": "tests/browser/prepared-china-detail-city-fixture.tsx",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "21c199fba5ac596ddef1070fe981dba1750b8a3f56b2487bccdb9c6a95bd2f5e"
  },
  {
    "path": "tests/browser/prepared-china-detail-city.mjs",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "b0fc85a99919de1ec9d45e313f4e4d55f113c65a82c3c3dc9a53c797415ccefc"
  },
  {
    "path": "tests/catalog-editable-power-scenario.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "dc92cfd40fc1579112bdf1061125b1e6bffecae08fe2ec4681fc330b829c3b29",
    "afterMode": "100644",
    "afterSha256": "78a81b7ffb94ef8a83cdc5e1a14170b538395e2ba856f9c9262b90293d72ea9d"
  },
  {
    "path": "tests/dealer-selection-share.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "fcd65f986b27fe7acad42b7f3c6f54906b11e1177b65d4406e2ab1942c3d5797",
    "afterMode": "100644",
    "afterSha256": "c2fed981329174ad37a4faadcb191f3c54cb125b033700778c169caaa06bc971"
  },
  {
    "path": "tests/japan-sanctions-guide.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "200e34370efcab0dc8c69fcae746bd12872e26d95abd15e488337043ee888e7e",
    "afterMode": "100644",
    "afterSha256": "86d9bd50074de8312e94f8f7319cff27c0adb1b80aa106511cd901c0a011aa36"
  },
  {
    "path": "tests/japan-ui-completion.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "bb032a95f1a51b276075f66b513e52537ac34880262a166df07802aa7862b113",
    "afterMode": "100644",
    "afterSha256": "b1278eed3c13643d85f630475c71436f49d3f5e1f88db98620b49da9e1eba118"
  },
  {
    "path": "tests/prepared-china-detail-city.test.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "e591bdda477685949c320845fe8d308ff316de1b378e12ab05a63429f4b2d304"
  }
].map(row => Object.freeze(row)));
export const SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF = Object.freeze({
  "version": 1,
  "kind": "selection-city-sharing-source-v1",
  "retainedRuntime": "6c0abce91fd092c3d556149ead931d9b41d1430f",
  "runtimeSha": "27558a99671fadc349669e9b4ad2e1010fbb6dd0",
  "runtimeTree": "228bf40f83fe88edb0b623e9331e8604e2a7e04f",
  "runtimeDiffSha256": "ab6ba750203bae4e7f1887c2b169984bf0adfcdb3c8d2204aa6c8fe2ecc9ac33",
  "manifestSha256": "cc46faf4fbd76eeafc7c6c753cafc07e5544772658c44aaf772c308d375fd7ee",
  "files": 17
});
export const SELECTION_CITY_SHARING_CODE_PATHS = Object.freeze(
  SELECTION_CITY_SHARING_REVIEWED_FILES.map(row => row.path).sort());
export const SELECTION_CITY_SHARING_FIXTURES = Object.freeze({
  city: Object.freeze({script: 'tests/browser/prepared-china-detail-city.mjs',
    report: 'artifacts/prepared-china-detail-city/results.json', contract: 'prepared-china-detail-city-browser-v1'}),
  sharing: Object.freeze({script: 'tests/browser/dealer-selection.mjs',
    report: 'artifacts/dealer-selection/results.json', contract: 'dealer-selection-sharing-browser-v1'}),
});
const hash = raw => createHash('sha256').update(raw).digest('hex');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const safePath = value => typeof value === 'string' && value.length > 0 && !value.startsWith('/')
  && !/[\x00-\x1f\x7f\\]/.test(value) && !value.split('/').some(part => ['', '.', '..'].includes(part));
const need = (value, code) => { if (!value) throw Error('selection_city_sharing_' + code); };

export function selectionCitySharingBindingReady() {
  const proof = SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF;
  const rows = SELECTION_CITY_SHARING_REVIEWED_FILES, paths = SELECTION_CITY_SHARING_CODE_PATHS;
  return revision(SELECTION_CITY_SHARING_RETAINED_RUNTIME)
    && /^sha256:[a-f0-9]{64}$/.test(SELECTION_CITY_SHARING_RETAINED_IMAGE)
    && proof.version === 1 && proof.kind === 'selection-city-sharing-source-v1'
    && proof.retainedRuntime === SELECTION_CITY_SHARING_RETAINED_RUNTIME
    && revision(proof.runtimeSha) && proof.runtimeSha !== proof.retainedRuntime && revision(proof.runtimeTree)
    && digest(proof.runtimeDiffSha256) && digest(proof.manifestSha256)
    && Number.isSafeInteger(proof.files) && proof.files >= SELECTION_CITY_SHARING_REQUIRED_PATHS.length
    && rows.length === proof.files && paths.length === rows.length && new Set(paths).size === paths.length
    && same(rows.map(row => row.path), paths)
    && SELECTION_CITY_SHARING_REQUIRED_PATHS.every(path => paths.includes(path))
    && rows.every(row => object(row)
      && same(Object.keys(row).sort(), ['afterMode', 'afterSha256', 'beforeMode', 'beforeSha256', 'path'])
      && safePath(row.path) && ['100644', '100755'].includes(row.afterMode) && digest(row.afterSha256)
      && (row.beforeMode === null && row.beforeSha256 === null
        || ['100644', '100755'].includes(row.beforeMode) && digest(row.beforeSha256))
      && (row.beforeMode !== row.afterMode || row.beforeSha256 !== row.afterSha256))
    && hash(JSON.stringify(rows)) === proof.manifestSha256;
}

export function isSelectionCitySharingProfile(plan) {
  return selectionCitySharingBindingReady()
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === SELECTION_CITY_SHARING_RETAINED_RUNTIME
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].every(key => plan[key] === SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF[key])
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && Array.isArray(plan.runtimeFiles) && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), SELECTION_CITY_SHARING_CODE_PATHS);
}

export function selectionCitySharingSourceProofPassed(proof, plan) {
  const expected = SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF;
  return isSelectionCitySharingProfile(plan) && object(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => Object.hasOwn(proof, key) && same(proof[key], value))
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifySelectionCitySharingReviewedSource({git, plan}) {
  need(selectionCitySharingSourceProofPassed(SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  for (const row of SELECTION_CITY_SHARING_REVIEWED_FILES) {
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
  return SELECTION_CITY_SHARING_EXACT_SOURCE_PROOF;
}

import {createHash} from 'node:crypto';

/** Exact owner-requested MINI presentation and related-market count successor of accepted R5.
 * Reviewed source bytes are pinned independently. Historical profiles remain immutable. */
export const JAPAN_MINI_RELATED_COUNT_RETAINED_RUNTIME = '27558a99671fadc349669e9b4ad2e1010fbb6dd0';
export const JAPAN_MINI_RELATED_COUNT_RETAINED_IMAGE = 'sha256:be0ce5d72a55eb2d19e656129547746e08f7bf953dd9de50db0b46b81ca6c887';
export const JAPAN_MINI_RELATED_COUNT_REQUIRED_PATHS = Object.freeze([
  "apps/web/app/(public)/cars/offer/[id]/page.tsx",
  "apps/web/app/api/catalog/recommendations/data.ts",
  "apps/web/components/catalog/RelatedOffersView.tsx",
  "apps/web/components/catalog/recommendation-types.ts",
  "apps/web/lib/catalog/display-identity.ts",
  "apps/web/lib/catalog/encyclopedia-identity-master.ts",
  "apps/web/lib/catalog/japan-mini-presentation.ts",
  "apps/web/lib/catalog/offer-url.ts",
  "apps/web/lib/catalog/presentation.ts",
  "tests/browser/japan-mini-related-count-fixture.tsx",
  "tests/browser/japan-mini-related-count.mjs",
  "tests/japan-mini-presentation.test.ts",
  "tests/japan-recommendations.test.ts",
  "tests/offer-navigation-performance.test.ts"
]);
export const JAPAN_MINI_RELATED_COUNT_REVIEWED_FILES = Object.freeze([
  {
    "path": "apps/web/app/(public)/cars/offer/[id]/page.tsx",
    "beforeMode": "100644",
    "beforeSha256": "71707f8975929041a11083ba4c353d3e3b6986813897b5c353e80836f51564e0",
    "afterMode": "100644",
    "afterSha256": "2d11c368ac6a216799d2922d29deb758d9937a93521bdd84608f5c56268b3417"
  },
  {
    "path": "apps/web/app/api/catalog/recommendations/data.ts",
    "beforeMode": "100644",
    "beforeSha256": "e9654e1173999ad3565b11eee86f7814b10101efea366b44cf349453f5704e3e",
    "afterMode": "100644",
    "afterSha256": "a7692091c1b0025e90a09c08068211c22745cc1a65c0bc8d9dc60f170c547ef6"
  },
  {
    "path": "apps/web/components/catalog/RelatedOffersView.tsx",
    "beforeMode": "100644",
    "beforeSha256": "be823c431a3de4deed67b8368a1ec2427dbd167419ef7f28d820307c0f4dc529",
    "afterMode": "100644",
    "afterSha256": "d158dc990511cfc9e98a9d628cf76f6075261b95f50739871770520b5552ec1a"
  },
  {
    "path": "apps/web/components/catalog/recommendation-types.ts",
    "beforeMode": "100644",
    "beforeSha256": "3353ae0610cd777155d548cd6e22c6c6a0115ee01a62bbab77b520b90e3cd158",
    "afterMode": "100644",
    "afterSha256": "537e3ef21d11ac78b36c22fd8f5ce65f4ff95651238c14071c06be93a146f4b1"
  },
  {
    "path": "apps/web/lib/catalog/display-identity.ts",
    "beforeMode": "100644",
    "beforeSha256": "7175d4f19b6e701e86fc6e12dbe3b3d28ef522e75cba084f8c82bafcc2e4416f",
    "afterMode": "100644",
    "afterSha256": "47b1560400108f1ef051284ed6886e3b98d5d78955d75c7974ee00e7f02e904f"
  },
  {
    "path": "apps/web/lib/catalog/encyclopedia-identity-master.ts",
    "beforeMode": "100644",
    "beforeSha256": "3d05e44194ba4e45168e6dbbabd732e483908a7389bc3e7acfca7003e4b26cd5",
    "afterMode": "100644",
    "afterSha256": "ed2f7ac4d2b35f002f25b55c9b138adf93ee41783406942df280837f7bac4997"
  },
  {
    "path": "apps/web/lib/catalog/japan-mini-presentation.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "b24294f0e1b17fbbc3a76e64089c1ede093a165ac75f1d0bfda35d092a31aa28"
  },
  {
    "path": "apps/web/lib/catalog/offer-url.ts",
    "beforeMode": "100644",
    "beforeSha256": "5ef758d40ba42d0d4ba7b0c47c256c32fbe8d2ee2f7a923a8303ded90493de97",
    "afterMode": "100644",
    "afterSha256": "6da86177f5a39dc247ed6c91e91437f38370a9cefbd6ae0195763b8e42bc9161"
  },
  {
    "path": "apps/web/lib/catalog/presentation.ts",
    "beforeMode": "100644",
    "beforeSha256": "226df44a48f33952a8c2226b90f00762cd1e95bd3c4d31ac580a47e9dc030e0a",
    "afterMode": "100644",
    "afterSha256": "512109a47594be2d3a6a3e5179df02165114e4aebaecdd47c0132c9f297424c4"
  },
  {
    "path": "tests/browser/japan-mini-related-count-fixture.tsx",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "ffbe4720fb46afe6593a8a388885688dc2c0585995b2850c0be38f81b3735b9f"
  },
  {
    "path": "tests/browser/japan-mini-related-count.mjs",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "57a0734f9c5a05f3278f03bfc618a6003d9f73774f2a406a40f9565382f01fbf"
  },
  {
    "path": "tests/japan-mini-presentation.test.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "6e1edbe3bd5b52af605fb8cb1ffc34567ca32470684b038cf75317616f8eb31a"
  },
  {
    "path": "tests/japan-recommendations.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "df76b5c8f4197de188d3c97538f80a26c8e30e669ee54da90ced5cfd35061455",
    "afterMode": "100644",
    "afterSha256": "ce41955934466d2b71f9b4fe5772fe9058137e1428b384ea11cc770f69f9c27d"
  },
  {
    "path": "tests/offer-navigation-performance.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "c7b74eb2c860330abd8d5fbe7311928df5d76b964f0fac2f579bef62e9895e0e",
    "afterMode": "100644",
    "afterSha256": "4639fd65c2b33b3e6705c82bb67744b1ea011087eb3ffdd7fe740c67cd062694"
  }
].map(row => Object.freeze(row)));
export const JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF = Object.freeze({
  "version": 1,
  "kind": "japan-mini-related-count-source-v1",
  "retainedRuntime": "27558a99671fadc349669e9b4ad2e1010fbb6dd0",
  "runtimeSha": "88a17d804fb049477d893d69d79defe70b928dd5",
  "runtimeTree": "14696ea1093f0526458ccc4bf61cdfad0720132d",
  "runtimeDiffSha256": "99594c8ef202447af04630f97012d39c0a2e5efefe43456872b28da3f26a6578",
  "manifestSha256": "3b9113671655c36ea2a5b2a4c3da00bd65eec049a87089a3704848d77a395bf0",
  "files": 14
});
export const JAPAN_MINI_RELATED_COUNT_CODE_PATHS = Object.freeze(
  JAPAN_MINI_RELATED_COUNT_REVIEWED_FILES.map(row => row.path).sort());
const hash = raw => createHash('sha256').update(raw).digest('hex');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const safePath = value => typeof value === 'string' && value.length > 0 && !value.startsWith('/')
  && !/[\x00-\x1f\x7f\\]/.test(value) && !value.split('/').some(part => ['', '.', '..'].includes(part));
const need = (value, code) => { if (!value) throw Error('japan_mini_related_count_' + code); };

export function japanMiniRelatedCountBindingReady() {
  const proof = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF;
  const rows = JAPAN_MINI_RELATED_COUNT_REVIEWED_FILES, paths = JAPAN_MINI_RELATED_COUNT_CODE_PATHS;
  return revision(JAPAN_MINI_RELATED_COUNT_RETAINED_RUNTIME)
    && /^sha256:[a-f0-9]{64}$/.test(JAPAN_MINI_RELATED_COUNT_RETAINED_IMAGE)
    && proof.version === 1 && proof.kind === 'japan-mini-related-count-source-v1'
    && proof.retainedRuntime === JAPAN_MINI_RELATED_COUNT_RETAINED_RUNTIME
    && revision(proof.runtimeSha) && proof.runtimeSha !== proof.retainedRuntime && revision(proof.runtimeTree)
    && digest(proof.runtimeDiffSha256) && digest(proof.manifestSha256)
    && Number.isSafeInteger(proof.files) && proof.files >= JAPAN_MINI_RELATED_COUNT_REQUIRED_PATHS.length
    && rows.length === proof.files && paths.length === rows.length && new Set(paths).size === paths.length
    && same(rows.map(row => row.path), paths)
    && JAPAN_MINI_RELATED_COUNT_REQUIRED_PATHS.every(path => paths.includes(path))
    && rows.every(row => object(row)
      && same(Object.keys(row).sort(), ['afterMode', 'afterSha256', 'beforeMode', 'beforeSha256', 'path'])
      && safePath(row.path) && ['100644', '100755'].includes(row.afterMode) && digest(row.afterSha256)
      && (row.beforeMode === null && row.beforeSha256 === null
        || ['100644', '100755'].includes(row.beforeMode) && digest(row.beforeSha256))
      && (row.beforeMode !== row.afterMode || row.beforeSha256 !== row.afterSha256))
    && hash(JSON.stringify(rows)) === proof.manifestSha256;
}

export function isJapanMiniRelatedCountProfile(plan) {
  return japanMiniRelatedCountBindingReady()
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === JAPAN_MINI_RELATED_COUNT_RETAINED_RUNTIME
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].every(key => plan[key] === JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF[key])
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && Array.isArray(plan.runtimeFiles) && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), JAPAN_MINI_RELATED_COUNT_CODE_PATHS);
}

export function japanMiniRelatedCountSourceProofPassed(proof, plan) {
  const expected = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF;
  return isJapanMiniRelatedCountProfile(plan) && object(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => Object.hasOwn(proof, key) && same(proof[key], value))
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifyJapanMiniRelatedCountReviewedSource({git, plan}) {
  need(japanMiniRelatedCountSourceProofPassed(JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  for (const row of JAPAN_MINI_RELATED_COUNT_REVIEWED_FILES) {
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
  return JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF;
}

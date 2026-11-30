import {createHash} from 'node:crypto';

/** A separately reviewed digits-only display successor of accepted release78.
 * Every earlier numeric/cookie/pricing proof stays immutable. This exact successor authorizes
 * only the reviewed UI and test blobs below; no supplier or pricing exception exists. */
export const STRICT_NUMERIC_COUNT_UI_RETAINED_RUNTIME = 'eddcd5564093a8982bf07e935167db91a887d5d1';
export const STRICT_NUMERIC_COUNT_UI_RETAINED_IMAGE = 'sha256:abb4b54d222a6894f4644c0de09c683f39b7a6b032251111fa2156e6dcc4f3cb';
export const STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES = Object.freeze([
  {
    "path": "apps/web/components/catalog/CatalogContent.tsx",
    "beforeMode": "100644",
    "beforeSha256": "1d6e2a4f04293d87be2c177fb3d8ffe8a3918348d61a4fa607eb0e98fbe22484",
    "afterMode": "100644",
    "afterSha256": "9f3ab6dbe59593abb7d2b4fcdb735f319fcc6b22cca8012e1e2a42073ffd7368"
  },
  {
    "path": "apps/web/components/catalog/CatalogCountLabel.tsx",
    "beforeMode": "100644",
    "beforeSha256": "7d22f0561bd112f6a44c25c5973c4c00140a50d310857323ee55eb5214420f50",
    "afterMode": "100644",
    "afterSha256": "3c7e3d4c5186a8e879a9829ee5dd779e6e468e2f1dbde30f6e466cb7bb274877"
  },
  {
    "path": "apps/web/components/catalog/CatalogFilters.tsx",
    "beforeMode": "100644",
    "beforeSha256": "142ef98ccc06392deae4b9cba53671c95b7737c3590a735f93c2e31be5cc88ee",
    "afterMode": "100644",
    "afterSha256": "113fdb4536641cbbd87bd72a7216f77ff75bbe0945d6d24c246531fed78d93f0"
  },
  {
    "path": "apps/web/components/catalog/JapanRailFrame.tsx",
    "beforeMode": "100644",
    "beforeSha256": "7ea011960fa1d33f1da3052534bdd73c2f51c0470035881d1ba228a5617ec278",
    "afterMode": "100644",
    "afterSha256": "74b32d886b7ce2e278e00faa05df7306f3f143ffefebafac699a5db5395dedcd"
  },
  {
    "path": "apps/web/components/dealers/DealerOfferMarkets.tsx",
    "beforeMode": "100644",
    "beforeSha256": "090b12143d702aab35290fe30a3b353183b2e44192b7c79ae36e5a19dbc46970",
    "afterMode": "100644",
    "afterSha256": "83f5b5fefb361dc21caeec7fe17e305c0703cc08e0a6ede7ae0dc08aac54a273"
  },
  {
    "path": "apps/web/components/home/HomePageClient.tsx",
    "beforeMode": "100644",
    "beforeSha256": "69c695b69ac50c69be12d42b68528d5577ea77c23d861f425b19742963e01fbb",
    "afterMode": "100644",
    "afterSha256": "04ce7897dadb99dfc61012992682376fd64fbcc38651c5fbfea26b9ca56d9b74"
  },
  {
    "path": "apps/web/lib/catalog/ajes-count-display.ts",
    "beforeMode": "100644",
    "beforeSha256": "472c109ecf14a50859a2752f3910ecf3853fc9b75ff84c1aa9b05b9bffa661ae",
    "afterMode": "100644",
    "afterSha256": "b4f004f4bd4488b7d1731055e2cad82cf77486e61407738be449dc45365d9db9"
  },
  {
    "path": "tests/ajes-count-display.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "49eb870cbbf8b6d32ad9b307493576e8d759bee2029dd064136eb50ed1b197c3",
    "afterMode": "100644",
    "afterSha256": "d321a917beddeac545cc8be5ecbf0b96f84c78bdde325ed3b36abcceb97e3b22"
  },
  {
    "path": "tests/ajes-source-count-display.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "25bce0abfa63cdf71d84058b9e455281f7a560db7bdfb485981fed6996ce6bae",
    "afterMode": "100644",
    "afterSha256": "af07de20d881a7253f2134d1973dee566c43ed13ca52ab468df3600f194a9ffa"
  },
  {
    "path": "tests/browser/home-count.mjs",
    "beforeMode": "100644",
    "beforeSha256": "a1dad9ab12f46a03272c4ea3580347a24b6de97c120725309e9b23e8a7819102",
    "afterMode": "100644",
    "afterSha256": "1ad28e28b839aad4ac33e1742e319f590c1415fae826fc616d32ac2c65d69593"
  },
  {
    "path": "tests/browser/mobile-filter-overlays.mjs",
    "beforeMode": "100644",
    "beforeSha256": "a219edd431b2f63d508ef8a76c1ce3cecfa935f921b833c586456a615a076296",
    "afterMode": "100644",
    "afterSha256": "4a801c5c9d2a0d848b3137c2f3960b67a07e206a89ba21b2b81df366eb254b51"
  },
  {
    "path": "tests/catalog-japan-filter-rail.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "12d9025b455a764774a5355eb8764858ad78a14d3c72a3e4f5a4b51d1852b768",
    "afterMode": "100644",
    "afterSha256": "a5e29c255b11ce9bb4330c9906342d6f5dd9db40d557dd025307dcf2f49929a1"
  },
  {
    "path": "tests/encyclopedia-directory-aliases.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "0817949b31d40392514d9d7ae4686b01f835545b771de569c3cb4f1fa87ee909",
    "afterMode": "100644",
    "afterSha256": "8c3064963483fc9159ef308c605cdd56213a8e6984740ae589c7c83e25d8dee5"
  },
  {
    "path": "tests/japan-rail-visibility.test.ts",
    "beforeMode": "100644",
    "beforeSha256": "bb7040ae753b5af0d0aee77c75cabb2f4ac0c7f8fd177fdbadfe46830b2b6fe1",
    "afterMode": "100644",
    "afterSha256": "b5a20cefebd674e318bf6fc8eaf917946fff6d9f710d7de3ba8f060c2818a920"
  }
].map(row => Object.freeze(row)));
// Each identity and blob was reviewed against the accepted release78 runtime.
export const STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF = Object.freeze({
  version: 1, kind: 'strict-numeric-count-ui-source-v1',
  retainedRuntime: 'eddcd5564093a8982bf07e935167db91a887d5d1',
  runtimeSha: "d203af11272e75009a5e8bed3baae5bbb89502a9",
  runtimeTree: "32c53007789fc8c684d585c037c9d830a5d332a2",
  runtimeDiffSha256: "3ccdf2f6b1d2c79bef063c281eeecf1e148339abb277ca2f77472dab3ba93831",
  manifestSha256: "e64ab6756cf1c99afb4772c1614e765bf6debd327af66bb5332dd93a77432d06",
  files: 14,
});
export const STRICT_NUMERIC_COUNT_UI_CODE_PATHS = Object.freeze(STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES.map(row => row.path).sort());
const hash = raw => createHash('sha256').update(raw).digest('hex');
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const need = (value, code) => { if (!value) throw Error('strict_numeric_count_ui_' + code); };

export function isStrictNumericCountUiProfile(plan) {
  const expected = STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF;
  return revision(STRICT_NUMERIC_COUNT_UI_RETAINED_RUNTIME)
    && typeof STRICT_NUMERIC_COUNT_UI_RETAINED_IMAGE === 'string' && /^sha256:[a-f0-9]{64}$/.test(STRICT_NUMERIC_COUNT_UI_RETAINED_IMAGE)
    && revision(expected.runtimeSha) && revision(expected.runtimeTree)
    && digest(expected.runtimeDiffSha256) && digest(expected.manifestSha256)
    && expected.retainedRuntime === STRICT_NUMERIC_COUNT_UI_RETAINED_RUNTIME
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === STRICT_NUMERIC_COUNT_UI_RETAINED_RUNTIME
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && STRICT_NUMERIC_COUNT_UI_CODE_PATHS.length > 0 && Array.isArray(plan.runtimeFiles)
    && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), STRICT_NUMERIC_COUNT_UI_CODE_PATHS);
}

export function strictNumericCountUiSourceProofPassed(proof, plan) {
  const expected = STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF;
  return isStrictNumericCountUiProfile(plan) && expected.version === 1
    && proof !== null && typeof proof === 'object' && !Array.isArray(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => same(proof[key], value))
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifyStrictNumericCountUiReviewedSource({git, plan}) {
  need(strictNumericCountUiSourceProofPassed(STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  need(STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.files === STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES.length
    && hash(JSON.stringify(STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES)) === STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF.manifestSha256,
  'reviewed_manifest');
  for (const row of STRICT_NUMERIC_COUNT_UI_REVIEWED_FILES) {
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
  return STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF;
}

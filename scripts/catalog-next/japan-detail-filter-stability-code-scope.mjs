import {createHash} from 'node:crypto';

// Exact detail/cache/URL and filter-disclosure successor of release96. Historical bindings stay frozen.
// Retained image accepted by release96 run47036355498, frozen audit
// SHA256 0ead73251cdbc0f52cdecc20fe0e43d41ce43f2d026f203c478d458a652dd746.
// Native source and before/after bytes are independently reviewed and frozen. Incomplete identities fail closed.
export const JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME = '69b4e127f79fd0428259a26bf9f84c42ebe91ce3';
export const JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE = 'sha256:13e8e88602d0d72d5dcafb74c960c09435175f0bef03f010604c9a45fce82321';
export const JAPAN_DETAIL_FILTER_STABILITY_REQUIRED_PATHS = Object.freeze(["apps/web/app/(public)/layout.tsx","apps/web/components/catalog/CatalogFilterDisclosure.tsx","apps/web/components/catalog/CatalogFilters.tsx","apps/web/components/layout/OverlayBackHistory.tsx","apps/web/lib/catalog/ajes-client.ts","apps/web/lib/catalog/offer-url.ts","tests/ajes-empty-detail-validation.test.ts","tests/browser/catalog-filter-persistence-fixture.tsx","tests/browser/catalog-filter-persistence.mjs","tests/offer-url-ajes-identity.test.ts"]);
export const JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES = Object.freeze([{"path":"apps/web/app/(public)/layout.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"f211fde009e183c7121b0fe3f43de752dc48dd3d2bd4921912eed0d06d13aeba","afterSha256":"ec62ffc260c02b0ece7319c054df89d0db56e509927117e632424901101c72e3"},{"path":"apps/web/components/catalog/CatalogFilterDisclosure.tsx","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"585c4bc9a86f2e284b6b90f2bc79f16e9ae11b54ca4a40b43591cab4f7e7cbeb"},{"path":"apps/web/components/catalog/CatalogFilters.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"bfe6a08ac9748b2a3d56c2a495404d4a10606d7393b0b5701ecf7a927fe67376","afterSha256":"ca5e5259f8bd650a2fb1a26dd9ab4355051bf15851b4bc366360dac319c298ca"},{"path":"apps/web/components/layout/OverlayBackHistory.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"184ec9a22b24c2c4bc95f3318c462a381d5ea88c819673cc6f110ae765a120fd","afterSha256":"bf5f32504b5b739c291fe0d466d3d73e25d465de2b66bb515b9835ca2d7ebdd9"},{"path":"apps/web/lib/catalog/ajes-client.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"0ee3e9fe0ef6d534ddf6f1cf583d97b130bdcbb72c30374bd295008852532c11","afterSha256":"f4abe1df4ca9db1bec0b6f0330e547e9097a8d25203bdc496a3ddcbf4a958aec"},{"path":"apps/web/lib/catalog/offer-url.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"6da86177f5a39dc247ed6c91e91437f38370a9cefbd6ae0195763b8e42bc9161","afterSha256":"19112119de5e63ba2325252f55ac98b9f6b4b44c40f5dad499c3f06d157166de"},{"path":"tests/ajes-empty-detail-validation.test.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"c3334c444c01f945d578e37789b8d73d1680ca869179d62ca4cdf77dc9a06683"},{"path":"tests/browser/catalog-filter-persistence-fixture.tsx","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"82061977bed37e6f60b1577f80261672db2456a81032a0602eb07eae46befc73"},{"path":"tests/browser/catalog-filter-persistence.mjs","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"0a6d01c65b611723eb0a2cc37c4b9e09266ce11155afac754b6927f55274aca7"},{"path":"tests/offer-url-ajes-identity.test.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"04b74d69a8f94a7160bccaddc9eaa4fa18b3a067e68a58c7f46448288a77b78d"}]);
export const JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF = Object.freeze({"version":1,"kind":"japan-detail-filter-stability-source-v1","retainedRuntime":"69b4e127f79fd0428259a26bf9f84c42ebe91ce3","runtimeSha":"526932038401abbc502b7fb6312cc49cfcf87d62","runtimeTree":"ba22540ca00f97b9421a57b02766e23246a0a927","runtimeDiffSha256":"dd848e0123cc7b4addf8af40b5e1625abff5ed4f9c1e05715479aa0bbe2ead29","manifestSha256":"aadb82c077c6b9c7e25e3325057509c40f7f2613c2bae6ae2ec326a54c4e2d87","files":10});
export const JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS = Object.freeze(
  JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES.map(row => row.path).sort());

const hash = raw => createHash('sha256').update(raw).digest('hex');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const safePath = value => typeof value === 'string' && value.length > 0 && !value.startsWith('/')
  && !/[\x00-\x1f\x7f\\]/.test(value) && !value.split('/').some(part => ['', '.', '..'].includes(part));
const need = (value, code) => { if (!value) throw Error('japan_detail_filter_stability_' + code); };

export function japanDetailFilterStabilityBindingReady() {
  const proof = JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF;
  const rows = JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES, paths = JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS;
  return object(proof) && revision(JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME)
    && /^sha256:[a-f0-9]{64}$/.test(JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE)
    && same(Object.keys(proof).sort(), ['files','kind','manifestSha256','retainedRuntime','runtimeDiffSha256','runtimeSha','runtimeTree','version'])
    && proof.version === 1 && proof.kind === 'japan-detail-filter-stability-source-v1'
    && proof.retainedRuntime === JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME
    && revision(proof.runtimeSha) && proof.runtimeSha !== proof.retainedRuntime && revision(proof.runtimeTree)
    && digest(proof.runtimeDiffSha256) && digest(proof.manifestSha256)
    && Number.isSafeInteger(proof.files) && proof.files >= JAPAN_DETAIL_FILTER_STABILITY_REQUIRED_PATHS.length
    && rows.length === proof.files && paths.length === rows.length && new Set(paths).size === paths.length
    && same(rows.map(row => row.path), paths)
    && JAPAN_DETAIL_FILTER_STABILITY_REQUIRED_PATHS.every(path => paths.includes(path))
    && rows.every(row => object(row)
      && same(Object.keys(row).sort(), ['afterMode','afterSha256','beforeMode','beforeSha256','path'])
      && safePath(row.path) && (row.afterMode === null && row.afterSha256 === null
        || ['100644','100755'].includes(row.afterMode) && digest(row.afterSha256))
      && (row.beforeMode === null && row.beforeSha256 === null
        || ['100644','100755'].includes(row.beforeMode) && digest(row.beforeSha256))
      && (row.beforeMode !== row.afterMode || row.beforeSha256 !== row.afterSha256))
    && hash(JSON.stringify(rows)) === proof.manifestSha256;
}

export function isJapanDetailFilterStabilityProfile(plan) {
  return japanDetailFilterStabilityBindingReady()
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === JAPAN_DETAIL_FILTER_STABILITY_RETAINED_RUNTIME
    && ['runtimeSha','runtimeTree','runtimeDiffSha256'].every(key => plan[key] === JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF[key])
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && Array.isArray(plan.runtimeFiles) && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS);
}

export function japanDetailFilterStabilitySourceProofPassed(proof, plan) {
  const expected = JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF;
  return isJapanDetailFilterStabilityProfile(plan) && object(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => Object.hasOwn(proof, key) && same(proof[key], value))
    && ['runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifyJapanDetailFilterStabilityReviewedSource({git, plan}) {
  need(japanDetailFilterStabilitySourceProofPassed(JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()
    === plan.runtimeSha + ' ' + plan.retainedRuntime, 'direct_parent');
  for (const row of JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES) {
    for (const [prefix, revision] of [['before', plan.retainedRuntime], ['after', plan.runtimeSha]]) {
      const entry = String(await git(['ls-tree','-z',revision,'--',':(literal)' + row.path]));
      if (row[prefix + 'Sha256'] === null) {
        need(row[prefix + 'Mode'] === null && entry === '', 'absent_file');
      } else {
        need(['100644','100755'].includes(row[prefix + 'Mode'])
          && entry.startsWith(row[prefix + 'Mode'] + ' blob ') && entry.endsWith('\t' + row.path + '\0')
          && entry.split('\0').length === 2, 'regular_file');
        need(hash(await git(['show',revision + ':' + row.path])) === row[prefix + 'Sha256'], 'reviewed_bytes');
      }
    }
  }
  return JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF;
}

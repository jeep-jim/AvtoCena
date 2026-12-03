import {createHash} from 'node:crypto';

// Exact UI-only successor of accepted release97. Historical profiles remain unchanged.
// The retained image comes from accepted release97 run47050546456.
// Exact sibling of the uninstalled f976 candidate; eight reviewed paths include explicit model Apply/cancel fixtures.
export const CATALOG_FILTER_CONTROLS_UI_RETAINED_RUNTIME = '7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622';
export const CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE = 'sha256:214db439c58f4dd7b7ac649c408fad142adbaa23c5f2293c8f05ec0205c31227';
export const CATALOG_FILTER_CONTROLS_UI_REQUIRED_PATHS = Object.freeze(["apps/web/components/catalog/CatalogFilterUiEnhancer.tsx","apps/web/components/catalog/CatalogFilters.tsx","apps/web/components/catalog/VehicleModelSearch.tsx","apps/web/components/catalog/catalog-sidebar.css","tests/browser/catalog-filter-controls-fixture.tsx","tests/browser/catalog-filter-controls.mjs","tests/browser/model-search-controls.mjs","tests/browser/model-suggestions.mjs"]);
export const CATALOG_FILTER_CONTROLS_UI_REVIEWED_FILES = Object.freeze([{"path":"apps/web/components/catalog/CatalogFilterUiEnhancer.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"5b7d76a4f9072f2e6e3b8821fd039192aa3cbc78dd32c7ec016924dc668269de","afterSha256":"4cf4f590d4eff8aaccba34625a6aa23ceaed10c3c13e106da1b8339c35883f54"},{"path":"apps/web/components/catalog/CatalogFilters.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"ca5e5259f8bd650a2fb1a26dd9ab4355051bf15851b4bc366360dac319c298ca","afterSha256":"c38c0880ab8643662babe19e0c0df1b2021c2b6daff4e52593b7d8fb9fadafcd"},{"path":"apps/web/components/catalog/VehicleModelSearch.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"e99063b42e93443ec39196e9a3ee13d8920458b9d2105a135e4402af31ff18e6","afterSha256":"ae143501a90ba7c21fc93d4be779226c1faf55e7c2b80b090b95ffde7ec3a9a9"},{"path":"apps/web/components/catalog/catalog-sidebar.css","beforeMode":"100644","afterMode":"100644","beforeSha256":"53446bc4653aad9598be894e0c553d6041cf0d5608c2ec4dd9a14b0b98ff20b1","afterSha256":"1eb08897cb20b14777026a41155378426e15a766244d559672b2b583b0d45d2e"},{"path":"tests/browser/catalog-filter-controls-fixture.tsx","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"886d7ee122d7864a5e9094cf3c0d4f87d3a24ddf53f4324bb3178fb96242879f"},{"path":"tests/browser/catalog-filter-controls.mjs","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"5b68bd4f0d8c2c991ce25f1f95661cca235b4f7bf91ee0252c15926d2d23a017"},{"path":"tests/browser/model-search-controls.mjs","beforeMode":"100644","afterMode":"100644","beforeSha256":"73206d4875316eae9c8d8a3ab83fcb02d3c603f454ba460cb58832ddec117bf9","afterSha256":"8c090e00d4baa5ea6f2bff1129c622a075d1b3752f5185b61d8c0b0d61edc7e5"},{"path":"tests/browser/model-suggestions.mjs","beforeMode":"100644","afterMode":"100644","beforeSha256":"ec9b154d8776c74b744b0925937fd1b87a19c8049cca8e709fc3e78362610ec0","afterSha256":"cd646e6b835283517e3df45b4b6753f0572842c949b3f6982f5e4789ea71ff8d"}]);
export const CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF = Object.freeze({"version":1,"kind":"catalog-filter-controls-ui-source-v1","retainedRuntime":"7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622","runtimeSha":"e0d734068d3a9f9a4226f37274ad9b559e5f0d64","runtimeTree":"105a853720cf186816b3a8704401cbd1390734a2","runtimeDiffSha256":"f520ae7486021f68cd59a7aa82d2967780bce3ed19e752b20b6d26dec26f5c12","manifestSha256":"2c6368bbcb1296a00e84da7e6dae3caf95f19a5728a042c9e505efeb300a8241","files":8});
export const CATALOG_FILTER_CONTROLS_UI_CODE_PATHS = Object.freeze(
  CATALOG_FILTER_CONTROLS_UI_REVIEWED_FILES.map(row => row.path).sort());

const hash = raw => createHash('sha256').update(raw).digest('hex');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const safePath = value => typeof value === 'string' && value.length > 0 && !value.startsWith('/')
  && !/[\x00-\x1f\x7f\\]/.test(value) && !value.split('/').some(part => ['', '.', '..'].includes(part));
const need = (value, code) => { if (!value) throw Error('catalog_filter_controls_ui_' + code); };

export function catalogFilterControlsUiBindingReady() {
  const proof = CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF;
  const rows = CATALOG_FILTER_CONTROLS_UI_REVIEWED_FILES, paths = CATALOG_FILTER_CONTROLS_UI_CODE_PATHS;
  return object(proof) && revision(CATALOG_FILTER_CONTROLS_UI_RETAINED_RUNTIME)
    && /^sha256:[a-f0-9]{64}$/.test(CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE)
    && same(Object.keys(proof).sort(), ['files','kind','manifestSha256','retainedRuntime','runtimeDiffSha256','runtimeSha','runtimeTree','version'])
    && proof.version === 1 && proof.kind === 'catalog-filter-controls-ui-source-v1'
    && proof.retainedRuntime === CATALOG_FILTER_CONTROLS_UI_RETAINED_RUNTIME
    && revision(proof.runtimeSha) && proof.runtimeSha !== proof.retainedRuntime && revision(proof.runtimeTree)
    && digest(proof.runtimeDiffSha256) && digest(proof.manifestSha256)
    && Number.isSafeInteger(proof.files) && proof.files > 0 && CATALOG_FILTER_CONTROLS_UI_REQUIRED_PATHS.length > 0
    && proof.files >= CATALOG_FILTER_CONTROLS_UI_REQUIRED_PATHS.length
    && rows.length === proof.files && paths.length === rows.length && new Set(paths).size === paths.length
    && same(rows.map(row => row.path), paths)
    && CATALOG_FILTER_CONTROLS_UI_REQUIRED_PATHS.every(path => paths.includes(path))
    && rows.every(row => object(row)
      && same(Object.keys(row).sort(), ['afterMode','afterSha256','beforeMode','beforeSha256','path'])
      && safePath(row.path) && (row.afterMode === null && row.afterSha256 === null
        || ['100644','100755'].includes(row.afterMode) && digest(row.afterSha256))
      && (row.beforeMode === null && row.beforeSha256 === null
        || ['100644','100755'].includes(row.beforeMode) && digest(row.beforeSha256))
      && (row.beforeMode !== row.afterMode || row.beforeSha256 !== row.afterSha256))
    && hash(JSON.stringify(rows)) === proof.manifestSha256;
}

export function isCatalogFilterControlsUiProfile(plan) {
  return catalogFilterControlsUiBindingReady()
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === CATALOG_FILTER_CONTROLS_UI_RETAINED_RUNTIME
    && ['runtimeSha','runtimeTree','runtimeDiffSha256'].every(key => plan[key] === CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF[key])
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && Array.isArray(plan.runtimeFiles) && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), CATALOG_FILTER_CONTROLS_UI_CODE_PATHS);
}

export function catalogFilterControlsUiSourceProofPassed(proof, plan) {
  const expected = CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF;
  return isCatalogFilterControlsUiProfile(plan) && object(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => Object.hasOwn(proof, key) && same(proof[key], value))
    && ['runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifyCatalogFilterControlsUiReviewedSource({git, plan}) {
  need(catalogFilterControlsUiSourceProofPassed(CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  need(String(await git(['rev-list','--parents','-n','1',plan.runtimeSha])).trim()
    === plan.runtimeSha + ' ' + plan.retainedRuntime, 'direct_parent');
  for (const row of CATALOG_FILTER_CONTROLS_UI_REVIEWED_FILES) {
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
  return CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF;
}

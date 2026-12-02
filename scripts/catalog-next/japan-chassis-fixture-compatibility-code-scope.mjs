import {createHash} from 'node:crypto';

// Additive exact fixture-loader successor of the uninstalled 4aa candidate; the accepted predecessor remains cf1a.
// Native source and before/after bytes are independently reviewed and frozen. Incomplete identities fail closed.
export const JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_RUNTIME = 'cf1a2c03a1b36a46e7784aed801223fd161279fb';
export const JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE = 'sha256:00f48577c52c64a707b49b574e127e1eabf755bc1ebaee117a431c0bb026e23b';
export const JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REQUIRED_PATHS = Object.freeze(["apps/web/components/catalog/CatalogCard.tsx","apps/web/components/catalog/CatalogChassisContext.tsx","apps/web/components/catalog/CatalogChassisSelect.tsx","apps/web/components/catalog/CatalogSelectionContext.tsx","apps/web/lib/catalog/ajes-chassis-directory.ts","apps/web/lib/catalog/ajes-chassis-parser.ts","apps/web/lib/catalog/ajes-chassis-protocol.ts","apps/web/lib/catalog/ajes-client.ts","apps/web/lib/catalog/ajes-read-receipt.ts","apps/web/lib/catalog/ajes-request-diagnostic.ts","apps/web/lib/catalog/japan-observed-chassis.ts","tests/ajes-catalog-progressive.test.ts","tests/browser/japan-chassis-reliability-fixture.tsx","tests/browser/japan-chassis-reliability.mjs","tests/japan-chassis-corpus.test.ts","tests/japan-chassis-directory.test.ts","tests/japan-chassis-parser.test.ts","tests/japan-chassis-route-integration.test.ts","tests/japan-observed-chassis.test.ts"]);
export const JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REVIEWED_FILES = Object.freeze([{"path":"apps/web/components/catalog/CatalogCard.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"f8fbf12cae608c858526c9090f9f97540fb90adf5f7e5b613f9b00e337c8eff7","afterSha256":"0087df24ecb3bfc44a295c44ceaa7fc481ddbe10ee3d11cd8cc219cb1718a783"},{"path":"apps/web/components/catalog/CatalogChassisContext.tsx","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"2be6ee1f0a12c6ef53b57f04722c2f7510ab6921e734f2afcf226a5e159903e4"},{"path":"apps/web/components/catalog/CatalogChassisSelect.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"602f03d5bce780055c8413b225e179c452ab1552056bdd7e88d81aed86c2a163","afterSha256":"5d18a436c19abee6bc3ca0c91a79751109c797ee83543cf60fdb3378c8406d06"},{"path":"apps/web/components/catalog/CatalogSelectionContext.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"84cb22329e7c9f5ebd5941ba52a0abc43246b04f0da7b152393fa28697d07458","afterSha256":"b00d3bedc048f348e8499afbb9e8084b5524abe82f86350f3a645b57f032236e"},{"path":"apps/web/lib/catalog/ajes-chassis-directory.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"3e148cb956e94deec7c7407d61b02693764c80633b2e015b4f79ed6ad8131b6b","afterSha256":"bdf08a5497c0d47c72d49b67e12a102a437944b73867c437839051156313ddc7"},{"path":"apps/web/lib/catalog/ajes-chassis-parser.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"fdcf3a60da66ce8a6b8174bed101b25d2a058b0b4c0d9c87fe4a5eb2ffc9c318"},{"path":"apps/web/lib/catalog/ajes-chassis-protocol.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"42c59cdf4454620ade2a96381ab97915c058039bf3a8af24634346cd9f7afae0","afterSha256":"9e954ea1678361c404fca887c38e023174e81b3d40d7a757278a17c1287597df"},{"path":"apps/web/lib/catalog/ajes-client.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"5940ac82aeb2970db7b143d3dbe4ee0b0509cc30a41a3fb2f1df3cb7722fbb9c","afterSha256":"0ee3e9fe0ef6d534ddf6f1cf583d97b130bdcbb72c30374bd295008852532c11"},{"path":"apps/web/lib/catalog/ajes-read-receipt.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"9caa4e473d54b2bd14b95846027cb0600428836ccaf2830d1107aec0c776123f","afterSha256":"f4c1ed44d58476072e10f83031424e4677538572ae032e4eded0188eaa489b41"},{"path":"apps/web/lib/catalog/ajes-request-diagnostic.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"3e40f2495ef523084d6644e1f0d93caec3a4c9f31262c4bae2bf776d3096ae0b","afterSha256":"b762e9c9f1f24fdbcb81a9c0a225d9a385bce03a90acc8b0c9a8c1fb15210150"},{"path":"apps/web/lib/catalog/japan-observed-chassis.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"b365b9c0d12dc82df29170a05fef812554d9efe3b991fd6b2b897aa0d4491236"},{"path":"tests/ajes-catalog-progressive.test.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"c6879e080911f1305ab01feb7227eb0ad4fb477933b69a48ef626588a5e177b2","afterSha256":"e82833c018df8cb666d2b71d0cd27a4701e133112e2eb5c6a596137e29589b7f"},{"path":"tests/browser/japan-chassis-reliability-fixture.tsx","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"bef179ddecf512687acbd955dc7e1df9c8caccd1c7447bdb89b67c0291d12ca2"},{"path":"tests/browser/japan-chassis-reliability.mjs","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"958d249878237f484fdff9759e000cbae5c81139d81fc3af0375dc7802e18ea7"},{"path":"tests/japan-chassis-corpus.test.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"38126b0d5592315fdd6eab38f8ed7135f1195343b3d2fb60f4ed93bf242c5bae"},{"path":"tests/japan-chassis-directory.test.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"a40754c996b7285c4e0c331ffbc592fe46bc4a3f9738cc19c77715d5ce55322b","afterSha256":"b5a9f3cc7e2ef3075a560475a33a2fb7b8b3041789d24a12779a6a7899fe8d02"},{"path":"tests/japan-chassis-parser.test.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"88d961da5b46a07de6ac2f3cb194d306d430e15219cc6b5c7ad35ac43530372e"},{"path":"tests/japan-chassis-route-integration.test.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"a64a31ed23903b53400739ab6c9879a58e4ea73031a3c9203f092518d568d21b"},{"path":"tests/japan-observed-chassis.test.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"d2540815668448c84cc79b108b6325c17c21b4fc44caef8866b3444e65c2bb6f"}]);
export const JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF = Object.freeze({"version":1,"kind":"japan-chassis-fixture-compatibility-source-v1","retainedRuntime":"cf1a2c03a1b36a46e7784aed801223fd161279fb","runtimeSha":"1b7b6e655026b840f0ed9e1947c60bfd8218c9b4","runtimeTree":"439789eb36ef69d88f471f4bef110c084d393e5a","runtimeDiffSha256":"223e50b897ea5d9cb32b854fc2b8651418d84aaef442eabd5db2cb3eeb76ae21","manifestSha256":"324230428ee6b1a5f585721162c7b95cb0ac4fb4184a63ae172d45bdfc7c1951","files":19});
export const JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS = Object.freeze(
  JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REVIEWED_FILES.map(row => row.path).sort());

const hash = raw => createHash('sha256').update(raw).digest('hex');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const safePath = value => typeof value === 'string' && value.length > 0 && !value.startsWith('/')
  && !/[\x00-\x1f\x7f\\]/.test(value) && !value.split('/').some(part => ['', '.', '..'].includes(part));
const need = (value, code) => { if (!value) throw Error('japan_chassis_fixture_compatibility_' + code); };

export function japanChassisFixtureCompatibilityBindingReady() {
  const proof = JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF;
  const rows = JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REVIEWED_FILES, paths = JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS;
  return object(proof) && revision(JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_RUNTIME)
    && /^sha256:[a-f0-9]{64}$/.test(JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE)
    && same(Object.keys(proof).sort(), ['files','kind','manifestSha256','retainedRuntime','runtimeDiffSha256','runtimeSha','runtimeTree','version'])
    && proof.version === 1 && proof.kind === 'japan-chassis-fixture-compatibility-source-v1'
    && proof.retainedRuntime === JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_RUNTIME
    && revision(proof.runtimeSha) && proof.runtimeSha !== proof.retainedRuntime && revision(proof.runtimeTree)
    && digest(proof.runtimeDiffSha256) && digest(proof.manifestSha256)
    && Number.isSafeInteger(proof.files) && proof.files >= JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REQUIRED_PATHS.length
    && rows.length === proof.files && paths.length === rows.length && new Set(paths).size === paths.length
    && same(rows.map(row => row.path), paths)
    && JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REQUIRED_PATHS.every(path => paths.includes(path))
    && rows.every(row => object(row)
      && same(Object.keys(row).sort(), ['afterMode','afterSha256','beforeMode','beforeSha256','path'])
      && safePath(row.path) && (row.afterMode === null && row.afterSha256 === null
        || ['100644','100755'].includes(row.afterMode) && digest(row.afterSha256))
      && (row.beforeMode === null && row.beforeSha256 === null
        || ['100644','100755'].includes(row.beforeMode) && digest(row.beforeSha256))
      && (row.beforeMode !== row.afterMode || row.beforeSha256 !== row.afterSha256))
    && hash(JSON.stringify(rows)) === proof.manifestSha256;
}

export function isJapanChassisFixtureCompatibilityProfile(plan) {
  return japanChassisFixtureCompatibilityBindingReady()
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_RUNTIME
    && ['runtimeSha','runtimeTree','runtimeDiffSha256'].every(key => plan[key] === JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF[key])
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && Array.isArray(plan.runtimeFiles) && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS);
}

export function japanChassisFixtureCompatibilitySourceProofPassed(proof, plan) {
  const expected = JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF;
  return isJapanChassisFixtureCompatibilityProfile(plan) && object(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => Object.hasOwn(proof, key) && same(proof[key], value))
    && ['runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifyJapanChassisFixtureCompatibilityReviewedSource({git, plan}) {
  need(japanChassisFixtureCompatibilitySourceProofPassed(JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  for (const row of JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_REVIEWED_FILES) {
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
  return JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF;
}

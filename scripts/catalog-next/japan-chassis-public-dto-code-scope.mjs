import {createHash} from 'node:crypto';

// Exact public DTO successor of accepted release94. Historical source and receipt bindings stay frozen.
// Native source and before/after bytes are independently reviewed and frozen. Incomplete identities fail closed.
export const JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_RUNTIME = '1b7b6e655026b840f0ed9e1947c60bfd8218c9b4';
export const JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE = 'sha256:b3b80497bfeae86ee3bae64416121e3dbda4463336b7af0164fa2160cdce57bf';
export const JAPAN_CHASSIS_PUBLIC_DTO_REQUIRED_PATHS = Object.freeze(["apps/web/lib/catalog/japan-observed-chassis.ts","apps/web/lib/catalog/storage.ts","apps/web/lib/catalog/types.ts","tests/browser/japan-chassis-reliability-fixture.tsx","tests/browser/japan-chassis-reliability.mjs","tests/helpers/japan-chassis-public-offers.ts","tests/japan-observed-chassis.test.ts"]);
export const JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES = Object.freeze([{"path":"apps/web/lib/catalog/japan-observed-chassis.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"b365b9c0d12dc82df29170a05fef812554d9efe3b991fd6b2b897aa0d4491236","afterSha256":"e9f231c700cab9f524ae6c47b1cbb428aa9b9dcdf57c7c6435337d60a27ef9ce"},{"path":"apps/web/lib/catalog/storage.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"8fc413c77b2141689791ce8155b04db476981a118a65c3d3f98a855181523e74","afterSha256":"c870c5df287bba315a20bd6a195ff3e4b74b233e6ca6428db9c643c5c5d7a587"},{"path":"apps/web/lib/catalog/types.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"bdc269049056adbe000190ba49f673e155f5407822de8251b217ae23d1751f16","afterSha256":"d9e3a5de98aaaa9a4fc2c0665123ad100b1ec36bbe179401fd5189eb6b4199b9"},{"path":"tests/browser/japan-chassis-reliability-fixture.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"bef179ddecf512687acbd955dc7e1df9c8caccd1c7447bdb89b67c0291d12ca2","afterSha256":"cc4c7a2fc9a7dd3d17be78218cd727d3c8832d060c4639c695c1f2a29c6f800b"},{"path":"tests/browser/japan-chassis-reliability.mjs","beforeMode":"100644","afterMode":"100644","beforeSha256":"958d249878237f484fdff9759e000cbae5c81139d81fc3af0375dc7802e18ea7","afterSha256":"aaa6cbaa53e3b6606c14708ceeb73e5df60ee6ce9f80f18e41592d98dd1627c7"},{"path":"tests/helpers/japan-chassis-public-offers.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"a196c24227c9603f461947fb2214c944ef0246c1912598f07e49432e6fa01c37"},{"path":"tests/japan-observed-chassis.test.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"d2540815668448c84cc79b108b6325c17c21b4fc44caef8866b3444e65c2bb6f","afterSha256":"752527fff343a0f9bf03b0a7ed8a512e3ed6a41674ecabe990cf3957922896cf"}]);
export const JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF = Object.freeze({"version":1,"kind":"japan-chassis-public-dto-source-v1","retainedRuntime":"1b7b6e655026b840f0ed9e1947c60bfd8218c9b4","runtimeSha":"9171d1b33d5ba543c2ee81b9bd83761a0ef9649a","runtimeTree":"2ff28e4af54110e2ade95b939e9ca18db2ffedd0","runtimeDiffSha256":"1658de7c44a09b1c246ca7dcaddfd21bd08a7d915312f275c71c902875798417","manifestSha256":"645bc454e6df67be5890f811e07e071361fc6cae8a83c10288f8190b5b40a9e6","files":7});
export const JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS = Object.freeze(
  JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES.map(row => row.path).sort());

const hash = raw => createHash('sha256').update(raw).digest('hex');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const safePath = value => typeof value === 'string' && value.length > 0 && !value.startsWith('/')
  && !/[\x00-\x1f\x7f\\]/.test(value) && !value.split('/').some(part => ['', '.', '..'].includes(part));
const need = (value, code) => { if (!value) throw Error('japan_chassis_public_dto_' + code); };

export function japanChassisPublicDtoBindingReady() {
  const proof = JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF;
  const rows = JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES, paths = JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS;
  return object(proof) && revision(JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_RUNTIME)
    && /^sha256:[a-f0-9]{64}$/.test(JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE)
    && same(Object.keys(proof).sort(), ['files','kind','manifestSha256','retainedRuntime','runtimeDiffSha256','runtimeSha','runtimeTree','version'])
    && proof.version === 1 && proof.kind === 'japan-chassis-public-dto-source-v1'
    && proof.retainedRuntime === JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_RUNTIME
    && revision(proof.runtimeSha) && proof.runtimeSha !== proof.retainedRuntime && revision(proof.runtimeTree)
    && digest(proof.runtimeDiffSha256) && digest(proof.manifestSha256)
    && Number.isSafeInteger(proof.files) && proof.files >= JAPAN_CHASSIS_PUBLIC_DTO_REQUIRED_PATHS.length
    && rows.length === proof.files && paths.length === rows.length && new Set(paths).size === paths.length
    && same(rows.map(row => row.path), paths)
    && JAPAN_CHASSIS_PUBLIC_DTO_REQUIRED_PATHS.every(path => paths.includes(path))
    && rows.every(row => object(row)
      && same(Object.keys(row).sort(), ['afterMode','afterSha256','beforeMode','beforeSha256','path'])
      && safePath(row.path) && (row.afterMode === null && row.afterSha256 === null
        || ['100644','100755'].includes(row.afterMode) && digest(row.afterSha256))
      && (row.beforeMode === null && row.beforeSha256 === null
        || ['100644','100755'].includes(row.beforeMode) && digest(row.beforeSha256))
      && (row.beforeMode !== row.afterMode || row.beforeSha256 !== row.afterSha256))
    && hash(JSON.stringify(rows)) === proof.manifestSha256;
}

export function isJapanChassisPublicDtoProfile(plan) {
  return japanChassisPublicDtoBindingReady()
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_RUNTIME
    && ['runtimeSha','runtimeTree','runtimeDiffSha256'].every(key => plan[key] === JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF[key])
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && Array.isArray(plan.runtimeFiles) && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS);
}

export function japanChassisPublicDtoSourceProofPassed(proof, plan) {
  const expected = JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF;
  return isJapanChassisPublicDtoProfile(plan) && object(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => Object.hasOwn(proof, key) && same(proof[key], value))
    && ['runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifyJapanChassisPublicDtoReviewedSource({git, plan}) {
  need(japanChassisPublicDtoSourceProofPassed(JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  for (const row of JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES) {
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
  return JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF;
}

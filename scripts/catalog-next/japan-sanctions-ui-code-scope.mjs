import {createHash} from 'node:crypto';

/** Separate owner-requested sanctions presentation successor of accepted release79.
 * The reviewed Git identity and every before/after blob are pinned below.
 * All earlier source proofs remain immutable; no supplier, pricing or admission exception exists. */
export const JAPAN_SANCTIONS_UI_RETAINED_RUNTIME = 'd203af11272e75009a5e8bed3baae5bbb89502a9';
export const JAPAN_SANCTIONS_UI_RETAINED_IMAGE = 'sha256:09a2712389370bfd1afae7456cf24b31fa313ee1d206203532d64fc5157ac822';
export const JAPAN_SANCTIONS_UI_REVIEWED_FILES = Object.freeze([
  {
    "path": "apps/web/app/(public)/cars/offer/[id]/page.tsx",
    "beforeMode": "100644",
    "beforeSha256": "dd74211f6b1e8f083e87044beeff05535aa613f39e44bdcb2d5005af32d22cf9",
    "afterMode": "100644",
    "afterSha256": "abae376e77bbb132fca80ed81ee2d1e6cb6d94b2feab24aeeed6266c02fb1415"
  },
  {
    "path": "apps/web/components/catalog/AuctionCardPrice.tsx",
    "beforeMode": "100644",
    "beforeSha256": "7f50ade27a2954a082287e21adffa5930bce6390bc687cc8c4c5f98dd1eb05a0",
    "afterMode": "100644",
    "afterSha256": "11ea19621800ce4af07d8d0a584aae3f9657acaef5ffc2d25f93b8270269a523"
  },
  {
    "path": "apps/web/components/catalog/InlineOfferParameters.tsx",
    "beforeMode": "100644",
    "beforeSha256": "e5ba982341a215ced9d8e507bd11cfc0a6824632b90c463182aadf5e39e3313b",
    "afterMode": "100644",
    "afterSha256": "fdaaa06036f52e690013fb5313e4bd0d89f9c08d55223ce3749d128be0cb50b5"
  },
  {
    "path": "apps/web/components/catalog/JapanAuctionBadges.tsx",
    "beforeMode": "100644",
    "beforeSha256": "54263bfd9718c1ed7b2e39bb30ac34e8c630db6bc545eb56fa3a3693fbcbd55d",
    "afterMode": "100644",
    "afterSha256": "1ccc20c15ea0d3e04c3801950ad92a4249f14cdd37efec28caef7b97f442fa6f"
  },
  {
    "path": "apps/web/components/catalog/JapanSanctionsGuide.tsx",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "a592a21b97fdd5fab74536b4aff0a9f9e28c1ff4ee2ec5de88cd33aa3d9ca4f2"
  },
  {
    "path": "apps/web/components/catalog/SellerPrice.tsx",
    "beforeMode": "100644",
    "beforeSha256": "786e7ffe7f43e4ba46c58cfd21a4c26c2bfaec08eff9c88e8ce1ca845f6d79e6",
    "afterMode": "100644",
    "afterSha256": "97e012721a138156cbf25f2b14d36c554270aa5c50ae8147473728bb462e5554"
  },
  {
    "path": "apps/web/lib/catalog/japan-sanctions-display.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "08c71c28cf8311e6f6ff6a37650fbeb5bdbee7e5c86596e554f99f3ef56b2d28"
  },
  {
    "path": "apps/web/lib/catalog/japan-sanctions-reference.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "59933277ad54419eb2866bd25a66ce88750042f7cdeddaf361961a74caa08a58"
  },
  {
    "path": "tests/browser/japan-sanctions-guide-fixture.tsx",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "b6cd3aac805f7c67a21af0be96ad7c16188ee4a9c5103a2918f2592fa9649d12"
  },
  {
    "path": "tests/browser/japan-sanctions-guide.mjs",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "266c694bf0b2d57acd89b3971c1f8b1c7efbcb3ceb2ccb2d42d799a15a923785"
  },
  {
    "path": "tests/japan-sanctions-guide.test.ts",
    "beforeMode": null,
    "beforeSha256": null,
    "afterMode": "100644",
    "afterSha256": "200e34370efcab0dc8c69fcae746bd12872e26d95abd15e488337043ee888e7e"
  }
].map(row => Object.freeze(row)));
// Independently reviewed exact successor; every earlier proof remains immutable.
export const JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF = Object.freeze({
  version: 1, kind: 'japan-sanctions-ui-source-v1',
  retainedRuntime: 'd203af11272e75009a5e8bed3baae5bbb89502a9',
  runtimeSha: "199f2ecbd145bf54f85714fdcec78de0b0d02b40",
  runtimeTree: "1736799c57aa34818685db569df21bf743125341",
  runtimeDiffSha256: "09c3ebe6e2ed5256dbc6f4bd6125714ee059edc1f9c09a6b6b6fed5445a7a093",
  manifestSha256: "2b7db9e90e24dfb6a2d7b00a0fd00bf014923e8c93e216b4198b5207d07a5e8b",
  files: 11,
});
export const JAPAN_SANCTIONS_UI_CODE_PATHS = Object.freeze(JAPAN_SANCTIONS_UI_REVIEWED_FILES.map(row => row.path).sort());
const hash = raw => createHash('sha256').update(raw).digest('hex');
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const need = (value, code) => { if (!value) throw Error('japan_sanctions_ui_' + code); };

export function isJapanSanctionsUiProfile(plan) {
  const expected = JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF;
  return revision(JAPAN_SANCTIONS_UI_RETAINED_RUNTIME)
    && typeof JAPAN_SANCTIONS_UI_RETAINED_IMAGE === 'string' && /^sha256:[a-f0-9]{64}$/.test(JAPAN_SANCTIONS_UI_RETAINED_IMAGE)
    && revision(expected.runtimeSha) && revision(expected.runtimeTree)
    && digest(expected.runtimeDiffSha256) && digest(expected.manifestSha256)
    && expected.retainedRuntime === JAPAN_SANCTIONS_UI_RETAINED_RUNTIME
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === JAPAN_SANCTIONS_UI_RETAINED_RUNTIME
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && JAPAN_SANCTIONS_UI_CODE_PATHS.length > 0 && Array.isArray(plan.runtimeFiles)
    && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), JAPAN_SANCTIONS_UI_CODE_PATHS);
}

export function japanSanctionsUiSourceProofPassed(proof, plan) {
  const expected = JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF;
  return isJapanSanctionsUiProfile(plan) && expected.version === 1
    && proof !== null && typeof proof === 'object' && !Array.isArray(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => same(proof[key], value))
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifyJapanSanctionsUiReviewedSource({git, plan}) {
  need(japanSanctionsUiSourceProofPassed(JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  need(JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF.files === JAPAN_SANCTIONS_UI_REVIEWED_FILES.length
    && hash(JSON.stringify(JAPAN_SANCTIONS_UI_REVIEWED_FILES)) === JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF.manifestSha256,
  'reviewed_manifest');
  for (const row of JAPAN_SANCTIONS_UI_REVIEWED_FILES) {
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
  return JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF;
}

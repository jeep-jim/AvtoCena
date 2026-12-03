import {isCatalogFilterControlsUiProfile, catalogFilterControlsUiSourceProofPassed,
  verifyCatalogFilterControlsUiReviewedSource} from './catalog-filter-controls-ui-code-scope.mjs';
import {isJapanDetailFilterStabilityProfile, japanDetailFilterStabilitySourceProofPassed,
  verifyJapanDetailFilterStabilityReviewedSource} from './japan-detail-filter-stability-code-scope.mjs';
import {isJapanChassisPublicDtoProfile, japanChassisPublicDtoSourceProofPassed,
  verifyJapanChassisPublicDtoReviewedSource} from './japan-chassis-public-dto-code-scope.mjs';
import {isJapanChassisFixtureCompatibilityProfile, japanChassisFixtureCompatibilitySourceProofPassed,
  verifyJapanChassisFixtureCompatibilityReviewedSource} from './japan-chassis-fixture-compatibility-code-scope.mjs';
import {isSharingRestorationProfile, isSelectionSocialPreviewFamilyProfile as isSelectionSocialPreviewProfile, selectionSocialPreviewFamilySourceProofPassed as selectionSocialPreviewSourceProofPassed, verifySelectionSocialPreviewFamilyReviewedSource as verifySelectionSocialPreviewReviewedSource} from './sharing-restoration-code-scope.mjs';
import {createHash} from 'node:crypto';
import {isJapanChassisSourceRecoveryProfile, japanChassisSourceRecoverySourceProofPassed,
  verifyJapanChassisSourceRecoveryReviewedSource} from './japan-chassis-source-recovery-code-scope.mjs';
import {isJapanChassisReliabilityProfile, japanChassisReliabilitySourceProofPassed,
  verifyJapanChassisReliabilityReviewedSource} from './japan-chassis-reliability-code-scope.mjs';

/** Exact owner-requested selection navigation, filters and preview follow-up after accepted restoration.
 * Frozen source delta; all unbound identities fail closed.
 * Reviewed source bytes are pinned independently. Historical profiles remain immutable. */
export const SELECTION_USABILITY_RETAINED_RUNTIME = '03784d47d85a1e07edfecbb58c6ad8898889cdd3';
export const SELECTION_USABILITY_RETAINED_IMAGE = 'sha256:0f2fef5f2c432409af036d5fc87a4d70e6f000c30b0536dd7bc2c9ad6f3abdd7';
// Exact before/after bytes of the independently reviewed, frozen successor.
export const SELECTION_USABILITY_REQUIRED_PATHS = Object.freeze(["apps/web/app/(public)/s/[token]/page.tsx","apps/web/app/api/catalog/source-chassis/route.ts","apps/web/components/catalog/BrandLogoRail.tsx","apps/web/components/catalog/CatalogChassisSelect.tsx","apps/web/components/catalog/CatalogFilterUiEnhancer.tsx","apps/web/components/catalog/CatalogFilters.tsx","apps/web/components/catalog/MobileCatalogDropdowns.css","apps/web/components/catalog/ShareLinkButton.tsx","apps/web/components/catalog/catalog-sidebar.css","apps/web/components/dealers/DealerBrowsingContext.tsx","apps/web/components/dealers/DealerProfileContent.tsx","apps/web/components/dealers/DealerSelectionShare.tsx","apps/web/components/dealers/StartDealerSelection.tsx","apps/web/components/layout/PublicRouteScroll.tsx","apps/web/components/layout/RoutePreloader.tsx","apps/web/components/ui/useShareStatus.ts","apps/web/lib/catalog/ajes-catalog.ts","apps/web/lib/catalog/ajes-chassis-directory.ts","apps/web/lib/catalog/ajes-chassis-protocol.ts","apps/web/lib/catalog/ajes-client.ts","apps/web/lib/catalog/ajes-query-cache.ts","apps/web/lib/catalog/ajes-query.ts","apps/web/lib/catalog/ajes-read-receipt.ts","apps/web/lib/catalog/ajes-request-diagnostic.ts","apps/web/lib/catalog/filter-scroll.ts","apps/web/lib/catalog/japan-chassis-options.ts","apps/web/lib/catalog/offer-metadata.ts","apps/web/lib/catalog/social-image.ts","tests/browser/selection-filter-usability-fixture.tsx","tests/browser/selection-filter-usability.mjs","tests/browser/selection-navigation-fixture.tsx","tests/browser/selection-navigation.mjs","tests/catalog-filter-scroll.test.ts","tests/dealer-selection-share.test.ts","tests/helpers/selection-social-preview-fixture.mjs","tests/japan-chassis-directory.test.ts"]);
export const SELECTION_USABILITY_REVIEWED_FILES = Object.freeze([{"path":"apps/web/app/(public)/s/[token]/page.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"e7c009b4814116712479069d204c21ece65ce40d9b4fd6f5fc9f836c5671d483","afterSha256":"9a8775a388d0878720de77158da2b3c086def7fe5a2961b85572dca92f39a2f8"},{"path":"apps/web/app/api/catalog/source-chassis/route.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"c78aeb6677ed012637709c29ccf11f443ce3911312ddace6b320dc04f500884e"},{"path":"apps/web/components/catalog/BrandLogoRail.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"d318a0084801800ba0209124604519247fa01e7b0cb80257dbfb80dbdb815d56","afterSha256":"cb421a9b2346df03a5ae1119e8cc0e7c86cdfb49a1455331fb7931a0082845b2"},{"path":"apps/web/components/catalog/CatalogChassisSelect.tsx","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"602f03d5bce780055c8413b225e179c452ab1552056bdd7e88d81aed86c2a163"},{"path":"apps/web/components/catalog/CatalogFilterUiEnhancer.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"f3ded125fd8f80d1c17160ea858b6b329e04cb84865f2ba2c2af54dff9b0802c","afterSha256":"5b7d76a4f9072f2e6e3b8821fd039192aa3cbc78dd32c7ec016924dc668269de"},{"path":"apps/web/components/catalog/CatalogFilters.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"113fdb4536641cbbd87bd72a7216f77ff75bbe0945d6d24c246531fed78d93f0","afterSha256":"bfe6a08ac9748b2a3d56c2a495404d4a10606d7393b0b5701ecf7a927fe67376"},{"path":"apps/web/components/catalog/MobileCatalogDropdowns.css","beforeMode":"100644","afterMode":"100644","beforeSha256":"55a8a85c7c435503bb9aa1033a146f5956ded68e794f518a2a03d794bc4641ae","afterSha256":"3688b210ef39267867ae8d151cc882bbaf0db189f5b1a8bd92fef7d2b3c8da87"},{"path":"apps/web/components/catalog/ShareLinkButton.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"325e599b9bb0f6d7c86f36457f720970521e43a9bf4a712b0c5a96635b50b7a4","afterSha256":"78c6915b287d53376085ffb1ca471450e0201fdf46502d3d5049d85ef9330a83"},{"path":"apps/web/components/catalog/catalog-sidebar.css","beforeMode":"100644","afterMode":"100644","beforeSha256":"d957ff2a67618916bb882726174f3b6adac6ac5a139421353392ca573772bc60","afterSha256":"53446bc4653aad9598be894e0c553d6041cf0d5608c2ec4dd9a14b0b98ff20b1"},{"path":"apps/web/components/dealers/DealerBrowsingContext.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"49ef1519472219d114a5686b03cb2eefab2e08b085fbe95895b436833b472a91","afterSha256":"2af999b676a8b3d3dda798db153cbea1b0eab78da343feae12f1d2448ef2e84a"},{"path":"apps/web/components/dealers/DealerProfileContent.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"22c186ecf0714fbe14537f28888f6a87d1fe0b3753f67aef0ecb77605f67ad11","afterSha256":"d6711dc0d8a91b538fb4817ccc1c112d3d41b1dbd27dfcc20271efbd23eb2acf"},{"path":"apps/web/components/dealers/DealerSelectionShare.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"a5eb9d3b5ab115b8c45baa3fb0df7a789caf070aec992ff865ad881d2db2d3e6","afterSha256":"2351cb465b4968e878680aadb385b48e243492a2ca2e5a8346c9efe88993c8d8"},{"path":"apps/web/components/dealers/StartDealerSelection.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"1f36e4f85dac6b3a1abff88a2db61b4fb9ad704bf211eefe5250551dc15f5619","afterSha256":"9c9c79584539ff8bf2d12aa9d85cdfbea8714cc5caa1d2ab516b29b5031efb4d"},{"path":"apps/web/components/layout/PublicRouteScroll.tsx","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"b7a6a218898557143e16442d4d902751e94b0d5bd5e9215f08eadab782e8adbc"},{"path":"apps/web/components/layout/RoutePreloader.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"756b361bc181d6a1510e1df1c0910003c3232a67a48795010139acb0da6bbca7","afterSha256":"1895672ab7c989daea4b9bfadb3c3971dc6b8c2d427d2182127ee20e05bcb266"},{"path":"apps/web/components/ui/useShareStatus.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"193d0f4b5e5315961dcaba4a0d1a5b0920328b6384fa974e80185ddefcec7f4e"},{"path":"apps/web/lib/catalog/ajes-catalog.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"19d10c4753194d650a3249add8af7fe93ec63d2b02e0d29094fdde812c990762","afterSha256":"df024f761c24611532d19168dd7dcf339428d54bc2edcc17a6c42fcf784e48af"},{"path":"apps/web/lib/catalog/ajes-chassis-directory.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"3e148cb956e94deec7c7407d61b02693764c80633b2e015b4f79ed6ad8131b6b"},{"path":"apps/web/lib/catalog/ajes-chassis-protocol.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"42c59cdf4454620ade2a96381ab97915c058039bf3a8af24634346cd9f7afae0"},{"path":"apps/web/lib/catalog/ajes-client.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"2f5c40ee6cd9cbb674a845b0e2f17c1817f9cedde45c2c661f36d2615faeca24","afterSha256":"5940ac82aeb2970db7b143d3dbe4ee0b0509cc30a41a3fb2f1df3cb7722fbb9c"},{"path":"apps/web/lib/catalog/ajes-query-cache.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"f7ffea24387f89ac019c7cef149ee0d30f3aed704d19c57d553c97277063c215","afterSha256":"683aabe20ff4624814953e93133fbe8e9771d446046773fe27bed638f4e1438f"},{"path":"apps/web/lib/catalog/ajes-query.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"62eeb81502bb1d606b61b2d410b86a8ab3dcec8a92b635f01cd721dcf83ac729","afterSha256":"3ed88e159948ec0c825f34a7c21bcf92d92faa53dad308e0406383aee07a1191"},{"path":"apps/web/lib/catalog/ajes-read-receipt.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"2413f972378270060f490e917e5c7df29746fd10f92c008b045838bb538b183e","afterSha256":"9caa4e473d54b2bd14b95846027cb0600428836ccaf2830d1107aec0c776123f"},{"path":"apps/web/lib/catalog/ajes-request-diagnostic.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"172d2b0dc343a66d25472841220dfe4db6dfb34f79f53c95d4a553fd2933f8dc","afterSha256":"3e40f2495ef523084d6644e1f0d93caec3a4c9f31262c4bae2bf776d3096ae0b"},{"path":"apps/web/lib/catalog/filter-scroll.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"f0f8685b9df8c6d81807cad709681842137c32d593f204e29a1e6f8bb3236f8b","afterSha256":"011d1800852f3af830a1b7dcd8878ef2e93052fa0f1f9472d2c434c05e8730e2"},{"path":"apps/web/lib/catalog/japan-chassis-options.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"1dd49d67e11bd695dcd10f4247d43eb94963dda8b3771d117ef29155a30b0f73"},{"path":"apps/web/lib/catalog/offer-metadata.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"99b98616f4ba0f1eb6fa574aa4a900b40d160f6225a293c4bbdf17c5ebe32e45","afterSha256":"43c19ce1def163ef3db702237ada1d314b5a3a0c0f12d5a6ddb147d3dce26392"},{"path":"apps/web/lib/catalog/social-image.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"07cddc8353a69780a74e2add7851a01909356b7e2fcd5c3c0e7be5f639bde4ac","afterSha256":"75c229183c8823bc0564e2c258c2e3fa1c448b7f2c5db3048ed9cc551803fb0d"},{"path":"tests/browser/selection-filter-usability-fixture.tsx","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"0795ee757afcac05de69fd6813f601f1339dd5ac4dc7b3d4c863f62d391fe787"},{"path":"tests/browser/selection-filter-usability.mjs","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"71812ce0924665a181a24093a237b042b450995dccf6f9d05a34dc44d50a097b"},{"path":"tests/browser/selection-navigation-fixture.tsx","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"a352fea93754a02561648d65ab7ae800f1858ca61ee141587588f94404201497"},{"path":"tests/browser/selection-navigation.mjs","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"f26d01657cfbfc31a3ed77a4066c144b9e17b4c2c5bad22d16fca5631b0c03b9"},{"path":"tests/catalog-filter-scroll.test.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"916b2b75c2815fda0c4f4d9bc7e5a434e3ece2af24b96f54c3c12cee8cca23b0","afterSha256":"089c5409a59fcef0c6b978ebe3fed088fdd51cebdd6981aa307dbe7f8ee58a9f"},{"path":"tests/dealer-selection-share.test.ts","beforeMode":"100644","afterMode":"100644","beforeSha256":"e072ff7204435b66c3177aba4db0992a460e6c6fd32a34ad90f7e162ad3059ee","afterSha256":"770a6c74befd1c7376c7ddbafcef8f968670bed8a7036bb64e3851251309903b"},{"path":"tests/helpers/selection-social-preview-fixture.mjs","beforeMode":"100644","afterMode":"100644","beforeSha256":"7e399f14b3e5601024cff108f86c2e331e54b2729b23ce723b283caea8b002fe","afterSha256":"5b601080731fffd85e048ee5e57c5635ea1c589c7f143cbe6e908f6007cd02d1"},{"path":"tests/japan-chassis-directory.test.ts","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"a40754c996b7285c4e0c331ffbc592fe46bc4a3f9738cc19c77715d5ce55322b"}]);
export const SELECTION_USABILITY_EXACT_SOURCE_PROOF = Object.freeze({"version":1,"kind":"selection-usability-source-v1","retainedRuntime":"03784d47d85a1e07edfecbb58c6ad8898889cdd3","runtimeSha":"1fb5f54ff219af88c59ef3bef20f40825fd2ec56","runtimeTree":"13149934c8ed78f578afa9c271c8eb773e14d491","runtimeDiffSha256":"4e4ef78ac492f170a7d787f0597e5b36d604e797da4360a3602805cac8b8fe8d","manifestSha256":"3a3f5c8fec5d592bbf2f2b62079f42bff7ed78206d35a1f8ac7028198e1af68a","files":36});
export const SELECTION_USABILITY_CODE_PATHS = Object.freeze(
  SELECTION_USABILITY_REVIEWED_FILES.map(row => row.path).sort());
const hash = raw => createHash('sha256').update(raw).digest('hex');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const safePath = value => typeof value === 'string' && value.length > 0 && !value.startsWith('/')
  && !/[\x00-\x1f\x7f\\]/.test(value) && !value.split('/').some(part => ['', '.', '..'].includes(part));
const need = (value, code) => { if (!value) throw Error('selection_usability_' + code); };

export function selectionUsabilityBindingReady() {
  const proof = SELECTION_USABILITY_EXACT_SOURCE_PROOF;
  const rows = SELECTION_USABILITY_REVIEWED_FILES, paths = SELECTION_USABILITY_CODE_PATHS;
  return revision(SELECTION_USABILITY_RETAINED_RUNTIME)
    && /^sha256:[a-f0-9]{64}$/.test(SELECTION_USABILITY_RETAINED_IMAGE)
    && proof.version === 1 && proof.kind === 'selection-usability-source-v1'
    && proof.retainedRuntime === SELECTION_USABILITY_RETAINED_RUNTIME
    && revision(proof.runtimeSha) && proof.runtimeSha !== proof.retainedRuntime && revision(proof.runtimeTree)
    && digest(proof.runtimeDiffSha256) && digest(proof.manifestSha256)
    && Number.isSafeInteger(proof.files) && proof.files > 0 && proof.files >= SELECTION_USABILITY_REQUIRED_PATHS.length
    && rows.length === proof.files && paths.length === rows.length && new Set(paths).size === paths.length
    && same(rows.map(row => row.path), paths)
    && SELECTION_USABILITY_REQUIRED_PATHS.every(path => paths.includes(path))
    && rows.every(row => object(row)
      && same(Object.keys(row).sort(), ['afterMode', 'afterSha256', 'beforeMode', 'beforeSha256', 'path'])
      && safePath(row.path) && (row.afterMode === null && row.afterSha256 === null
        || ['100644', '100755'].includes(row.afterMode) && digest(row.afterSha256))
      && (row.beforeMode === null && row.beforeSha256 === null
        || ['100644', '100755'].includes(row.beforeMode) && digest(row.beforeSha256))
      && (row.beforeMode !== row.afterMode || row.beforeSha256 !== row.afterSha256))
    && hash(JSON.stringify(rows)) === proof.manifestSha256;
}

export function isSelectionUsabilityProfile(plan) {
  return selectionUsabilityBindingReady()
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === SELECTION_USABILITY_RETAINED_RUNTIME
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].every(key => plan[key] === SELECTION_USABILITY_EXACT_SOURCE_PROOF[key])
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && Array.isArray(plan.runtimeFiles) && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), SELECTION_USABILITY_CODE_PATHS);
}

export function selectionUsabilitySourceProofPassed(proof, plan) {
  const expected = SELECTION_USABILITY_EXACT_SOURCE_PROOF;
  return isSelectionUsabilityProfile(plan) && object(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => Object.hasOwn(proof, key) && same(proof[key], value))
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifySelectionUsabilityReviewedSource({git, plan}) {
  need(selectionUsabilitySourceProofPassed(SELECTION_USABILITY_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  for (const row of SELECTION_USABILITY_REVIEWED_FILES) {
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
  return SELECTION_USABILITY_EXACT_SOURCE_PROOF;
}

// Exact native staff-entry successor and independently accepted predecessor image.
// Historical usability source, manifest and receipt authority remain unchanged.
export const SELECTION_ENTRY_RETAINED_RUNTIME = '1fb5f54ff219af88c59ef3bef20f40825fd2ec56';
export const SELECTION_ENTRY_RETAINED_IMAGE = "sha256:b5dccf068d69fce0e8d03855f92c9150269a7c91126f42ac18566987889f4442";
export const SELECTION_ENTRY_REQUIRED_PATHS = Object.freeze([
  'apps/web/components/crm/CrmLiveAlerts.tsx',
  'apps/web/components/dealers/DealerSelectionShare.tsx',
  'tests/browser/staff-selection-entry-fixture.tsx',
  'tests/browser/staff-selection-entry.mjs',
]);
export const SELECTION_ENTRY_REVIEWED_FILES = Object.freeze([{"path":"apps/web/components/crm/CrmLiveAlerts.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"f236cc468c2a29be15bd1045d0fe24d1320c8fb018f246f717cec9cf52a4ae53","afterSha256":"c484185e2ae0d9cdd29888265ac9637245d0a38309035b1aa4ca10a26eb4143c"},{"path":"apps/web/components/dealers/DealerSelectionShare.tsx","beforeMode":"100644","afterMode":"100644","beforeSha256":"2351cb465b4968e878680aadb385b48e243492a2ca2e5a8346c9efe88993c8d8","afterSha256":"0b16dfc6b922e7b87c80ae2d4217f18bb2aea9ab0a15d59fa37d7845a0aa72c6"},{"path":"tests/browser/staff-selection-entry-fixture.tsx","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"c5f9aba27b3e26d42b7ba4ed1d5a9370322a17c5d575ca324c90c0bdeda1e6bc"},{"path":"tests/browser/staff-selection-entry.mjs","beforeMode":null,"afterMode":"100644","beforeSha256":null,"afterSha256":"038b9bbe395b4c29cca5f934ebfab12eef925c33688033e3b619188cf3f87d60"}]);
export const SELECTION_ENTRY_EXACT_SOURCE_PROOF = Object.freeze({"version":1,"kind":"staff-selection-entry-source-v1","retainedRuntime":"1fb5f54ff219af88c59ef3bef20f40825fd2ec56","runtimeSha":"cf1a2c03a1b36a46e7784aed801223fd161279fb","runtimeTree":"6f625ea7ef274b0562f917ba4c963b52181a87c2","runtimeDiffSha256":"6c0ad219cfd5da4bd2a816b7ea01264dc5462b431668e34435f98a56b4a1f44b","manifestSha256":"f1e4b463dec7a95416150be731e7572ebbb3b50710fdd49c56654bc11fc8f993","files":4});
export const SELECTION_ENTRY_CODE_PATHS = Object.freeze(
  SELECTION_ENTRY_REVIEWED_FILES.map(row => row.path).sort());

export function selectionEntryBindingReady() {
  const proof = SELECTION_ENTRY_EXACT_SOURCE_PROOF;
  const rows = SELECTION_ENTRY_REVIEWED_FILES, paths = SELECTION_ENTRY_CODE_PATHS;
  return revision(SELECTION_ENTRY_RETAINED_RUNTIME)
    && /^sha256:[a-f0-9]{64}$/.test(SELECTION_ENTRY_RETAINED_IMAGE)
    && proof.version === 1 && proof.kind === 'staff-selection-entry-source-v1'
    && proof.retainedRuntime === SELECTION_ENTRY_RETAINED_RUNTIME
    && revision(proof.runtimeSha) && proof.runtimeSha !== proof.retainedRuntime && revision(proof.runtimeTree)
    && digest(proof.runtimeDiffSha256) && digest(proof.manifestSha256)
    && Number.isSafeInteger(proof.files) && proof.files > 0 && proof.files >= SELECTION_ENTRY_REQUIRED_PATHS.length
    && rows.length === proof.files && paths.length === rows.length && new Set(paths).size === paths.length
    && same(rows.map(row => row.path), paths)
    && SELECTION_ENTRY_REQUIRED_PATHS.every(path => paths.includes(path))
    && rows.every(row => object(row)
      && same(Object.keys(row).sort(), ['afterMode', 'afterSha256', 'beforeMode', 'beforeSha256', 'path'])
      && safePath(row.path) && (row.afterMode === null && row.afterSha256 === null
        || ['100644', '100755'].includes(row.afterMode) && digest(row.afterSha256))
      && (row.beforeMode === null && row.beforeSha256 === null
        || ['100644', '100755'].includes(row.beforeMode) && digest(row.beforeSha256))
      && (row.beforeMode !== row.afterMode || row.beforeSha256 !== row.afterSha256))
    && hash(JSON.stringify(rows)) === proof.manifestSha256;
}

export function isSelectionEntryProfile(plan) {
  return selectionEntryBindingReady()
    && plan?.codeScope === 'catalog-japan-stability-v1'
    && plan.retainedRuntime === SELECTION_ENTRY_RETAINED_RUNTIME
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256'].every(key => plan[key] === SELECTION_ENTRY_EXACT_SOURCE_PROOF[key])
    && plan.acceptancePolicy === 'japan-functional-observed-timing-v1'
    && plan.countAcceptance === 'japan-source-count-v1'
    && Array.isArray(plan.runtimeFiles) && new Set(plan.runtimeFiles).size === plan.runtimeFiles.length
    && same([...plan.runtimeFiles].sort(), SELECTION_ENTRY_CODE_PATHS);
}

export function selectionEntrySourceProofPassed(proof, plan) {
  const expected = SELECTION_ENTRY_EXACT_SOURCE_PROOF;
  return isSelectionEntryProfile(plan) && object(proof)
    && Object.keys(proof).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => Object.hasOwn(proof, key) && same(proof[key], value))
    && ['runtimeSha', 'runtimeTree', 'runtimeDiffSha256', 'retainedRuntime'].every(key => plan[key] === expected[key]);
}

export async function verifySelectionEntryReviewedSource({git, plan}) {
  need(selectionEntrySourceProofPassed(SELECTION_ENTRY_EXACT_SOURCE_PROOF, plan), 'reviewed_release');
  for (const row of SELECTION_ENTRY_REVIEWED_FILES) {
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
  return SELECTION_ENTRY_EXACT_SOURCE_PROOF;
}

export const isJapanChassisReliabilityFamilyProfile = plan =>
  isJapanChassisReliabilityProfile(plan) || isJapanChassisSourceRecoveryProfile(plan) || isJapanChassisFixtureCompatibilityProfile(plan) || isJapanChassisPublicDtoProfile(plan) || isJapanDetailFilterStabilityProfile(plan) || isCatalogFilterControlsUiProfile(plan);
export const isCatalogFilterPersistenceFamilyProfile = plan =>
  isJapanDetailFilterStabilityProfile(plan) || isCatalogFilterControlsUiProfile(plan);
export const isSelectionEntryFamilyProfile = plan =>
  isSelectionEntryProfile(plan) || isJapanChassisReliabilityFamilyProfile(plan);
export const isSelectionUsabilityFamilyProfile = plan =>
  isSelectionUsabilityProfile(plan) || isSelectionEntryFamilyProfile(plan);

// Additive dispatch preserves both accepted predecessor modules and their exact receipts.
export const isSelectionSocialPreviewFamilyProfile = plan =>
  isSelectionSocialPreviewProfile(plan) || isSelectionUsabilityFamilyProfile(plan);
export const selectionSocialPreviewFamilySourceProofPassed = (proof, plan) =>
  isCatalogFilterControlsUiProfile(plan) ? catalogFilterControlsUiSourceProofPassed(proof, plan)
    : isJapanDetailFilterStabilityProfile(plan) ? japanDetailFilterStabilitySourceProofPassed(proof, plan)
    : isJapanChassisPublicDtoProfile(plan) ? japanChassisPublicDtoSourceProofPassed(proof, plan)
    : isJapanChassisFixtureCompatibilityProfile(plan) ? japanChassisFixtureCompatibilitySourceProofPassed(proof, plan)
    : isJapanChassisSourceRecoveryProfile(plan) ? japanChassisSourceRecoverySourceProofPassed(proof, plan)
    : isJapanChassisReliabilityProfile(plan) ? japanChassisReliabilitySourceProofPassed(proof, plan)
    : isSelectionEntryProfile(plan) ? selectionEntrySourceProofPassed(proof, plan)
    : isSelectionUsabilityProfile(plan) ? selectionUsabilitySourceProofPassed(proof, plan)
    : selectionSocialPreviewSourceProofPassed(proof, plan);
export const verifySelectionSocialPreviewFamilyReviewedSource = options =>
  isCatalogFilterControlsUiProfile(options.plan) ? verifyCatalogFilterControlsUiReviewedSource(options)
    : isJapanDetailFilterStabilityProfile(options.plan) ? verifyJapanDetailFilterStabilityReviewedSource(options)
    : isJapanChassisPublicDtoProfile(options.plan) ? verifyJapanChassisPublicDtoReviewedSource(options)
    : isJapanChassisFixtureCompatibilityProfile(options.plan) ? verifyJapanChassisFixtureCompatibilityReviewedSource(options)
    : isJapanChassisSourceRecoveryProfile(options.plan) ? verifyJapanChassisSourceRecoveryReviewedSource(options)
    : isJapanChassisReliabilityProfile(options.plan) ? verifyJapanChassisReliabilityReviewedSource(options)
    : isSelectionEntryProfile(options.plan) ? verifySelectionEntryReviewedSource(options)
    : isSelectionUsabilityProfile(options.plan) ? verifySelectionUsabilityReviewedSource(options)
    : verifySelectionSocialPreviewReviewedSource(options);

export const isRestoredSharingFamilyProfile = plan => isSharingRestorationProfile(plan) || isSelectionUsabilityFamilyProfile(plan);

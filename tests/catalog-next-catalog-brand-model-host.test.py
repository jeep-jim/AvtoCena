"""Synthetic, offline host guards. No report here is production acceptance."""
import base64
import copy
import importlib.util
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('catalog_brand_model_host', ROOT / 'scripts/catalog-next/release-host.py')
host = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(host)


def node_json(code, value=None):
    result = subprocess.run(['node', '--input-type=module', '-e', code], cwd=ROOT,
                            input=json.dumps(value), text=True, capture_output=True, timeout=30)
    if result.returncode:
        raise AssertionError(result.stderr or result.stdout)
    return json.loads(result.stdout)


FIXTURE_JS = r"""
import * as child from './scripts/catalog-next/catalog-brand-model-code-scope.mjs';
import {plan as parent,pricingProof as parentPricing,promote as parentPromote} from './tests/helpers/catalog-rail-fixture.mjs';
import {nativeMetadata,driveLive,sharedLive} from './tests/helpers/japan-drive-page-fill-europe-fixture.mjs';
import {CATALOG_RAIL_EXACT_SOURCE_PROOF as old} from './scripts/catalog-next/catalog-rail-code-scope.mjs';
const exact=child.CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF;
const plan={...child.CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN,
 ...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,exact[key]])),
 runtimeFiles:child.CATALOG_BRAND_MODEL_CODE_PATHS,
 pricingToServingDiffSha256:child.CATALOG_BRAND_MODEL_PRICING_DIFF,
 pricingToServingFiles:child.CATALOG_BRAND_MODEL_PRICING_FILES};
const flags=Object.fromEntries(['formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged',
 'greenPricingUnchanged','georgiaPricingUnchanged','europePricingUnchanged','encyclopediaBytesPreserved'].map(key=>[key,true]));
const previous=parentPricing();
const pricing={version:1,kind:'china-serving-pricing-compatibility-v1',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
 pricingRuntimeSha:plan.pricingRuntimeSha,pricingRuntimeTree:plan.pricingRuntimeTree,
 pricingToServingDiffSha256:plan.pricingToServingDiffSha256,pricingToServingFiles:plan.pricingToServingFiles,
 retainedPricingToServingDiffSha256:parent.pricingToServingDiffSha256,
 protectedPricingPathsUnchanged:false,otherProtectedPricingPathsUnchanged:true,
 europeLocalPricingProjection:{version:1,kind:'catalog-uae-freight-pricing-v1',retainedRuntime:parent.runtimeSha,
  runtimeSha:plan.runtimeSha,reviewedManifestSha256:exact.manifestSha256,
  originalPricingFiles:child.CATALOG_BRAND_MODEL_PRICING_ORIGINALS,retainedPricingProjection:previous.europeLocalPricingProjection,
  retainedSourceManifestSha256:old.manifestSha256,acceptedPricingProjectionPreserved:true,
  acceptedPricingPathsUnchanged:false,uaePricingUnchanged:false,uaeFreight:child.UAE_FREIGHT_CHANGE,...flags}};
const replacements=new Map([[old.runtimeSha,exact.runtimeSha],[old.runtimeTree,exact.runtimeTree],[old.manifestSha256,exact.manifestSha256]]);
function promote(value){
 if(typeof value==='string')return replacements.get(value)??value;
 if(Array.isArray(value))return value.map(promote);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,row])=>[key,promote(row)]));
 return value;
}
console.log(JSON.stringify({plan,parent,pricing,previous,exact,
 constants:{rows:child.CATALOG_BRAND_MODEL_REVIEWED_FILES,retained:child.CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN,
  image:child.CATALOG_BRAND_MODEL_RETAINED_IMAGE,releaseReady:child.CATALOG_BRAND_MODEL_RELEASE_READY,
  sourceHashes:child.CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES},
 japanFixture:promote(parentPromote(nativeMetadata.fixtures.japan)),europeFixture:promote(parentPromote(nativeMetadata.fixtures.europe)),
 drive:promote(parentPromote(driveLive())),shared:promote(parentPromote(sharedLive())),
 js:{profile:child.isCatalogBrandModelProfile(plan),pricing:child.catalogBrandModelPricingProofPassed(pricing,plan)}}));
"""


class CatalogBrandModelHost(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixture = node_json(FIXTURE_JS)

    def setUp(self):
        self.data = copy.deepcopy(self.fixture)
        self.plan = self.data['plan']

    def test_exact_js_python_authorities_and_historical_profiles(self):
        f, constants = self.data, self.data['constants']
        self.assertEqual(f['js'], {'profile': True, 'pricing': True})
        self.assertEqual(host.CATALOG_BRAND_MODEL_EXACT_SOURCE_PROOF, f['exact'])
        self.assertEqual(host.CATALOG_BRAND_MODEL_REVIEWED_FILES, constants['rows'])
        self.assertEqual(host.CATALOG_BRAND_MODEL_RETAINED_SERVING_PLAN, constants['retained'])
        self.assertEqual(host.CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES, constants['sourceHashes'])
        self.assertEqual([row['path'] for row in constants['rows']], ['apps/web/components/catalog/InlineOfferParameters.tsx','apps/web/components/catalog/vehicle-age-display.ts','apps/web/components/crm/settings/CalculationEnginePreview.tsx','apps/web/lib/catalog/market-logistics.ts','tests/market-logistics-usd.test.ts','tests/vehicle-age-display.test.ts'])
        self.assertEqual(host.CATALOG_BRAND_MODEL_PROJECTED_PRICING_PATHS, ('apps/web/lib/catalog/market-logistics.ts',))
        self.assertEqual(len(host.CATALOG_RAIL_REVIEWED_FILES), 18)
        # Keep the reviewed path set explicit, including the Japanese API and its regression tests.
        self.assertEqual([row['path'] for row in host.CATALOG_RAIL_REVIEWED_FILES], [
            'apps/web/app/(public)/api/catalog/search/route.ts',
            'apps/web/components/catalog/BrandLogoRail.tsx',
            'apps/web/components/catalog/CatalogBrandSelectionContext.tsx',
            'apps/web/components/catalog/CatalogFilters.tsx',
            'apps/web/components/catalog/CatalogSelectionContext.tsx',
            'apps/web/lib/catalog/ajes-settings.ts',
            'apps/web/lib/catalog/brand-navigation.ts',
            'apps/web/lib/catalog/brand-rail-scroll.ts',
            'docs/operations/2026-12-10-brand-rail-local-review.md',
            'roadmap.md',
            'tests/ajes-census.test.ts',
            'tests/ajes-critical-read-recovery.test.ts',
            'tests/browser/catalog-brand-rail-fixture.tsx',
            'tests/browser/catalog-brand-rail.mjs',
            'tests/catalog-brand-rail-interactions.test.ts',
            'tests/catalog-filter-followup.test.ts',
            'tests/catalog-market-page-boundary.test.ts',
            'tests/japan-model-directory-metadata.test.ts',
        ])
        self.assertEqual(len(constants['sourceHashes']), 8)
        self.assertFalse(host.CATALOG_BRAND_MODEL_CODE_FILES & set(host.CATALOG_RECOVERY_PRICING_ORIGINALS))
        self.assertFalse(hasattr(host, 'CATALOG_BRAND_MODEL_PRICING_BASELINE'))
        self.assertFalse(hasattr(host, 'CATALOG_BRAND_MODEL_PROJECTED_PRICING_FILES'))
        self.assertIs(constants['releaseReady'], True)
        self.assertEqual(constants['image'], 'sha256:4b3664d8bac30e5243a5ca5e3a5dc272fbc4abca061646c1339ed309bd58ba75')
        self.assertIs(host.CATALOG_BRAND_MODEL_RELEASE_READY, True)
        self.assertEqual(host.CATALOG_BRAND_MODEL_RETAINED_IMAGE, constants['image'])
        self.assertTrue(host.catalog_brand_model_release_binding_ready())
        self.assertTrue(host.catalog_brand_model_binding_ready())
        for check in (host.catalog_brand_model_plan, host.europe_local_plan, host.japan_drive_family_plan,
                      host.japan_shared_links_family_plan):
            self.assertTrue(check(self.plan), check.__name__)
        self.assertTrue(host.catalog_rail_plan(f['parent']))
        self.assertTrue(host.europe_local_plan(f['parent']))
        self.assertFalse(host.catalog_recovery_plan(self.plan))
        self.assertFalse(host.catalog_brand_model_plan(f['parent']))
        self.assertEqual(host.europe_family_source(f['parent']), host.CATALOG_RAIL_EXACT_SOURCE_PROOF)
        self.assertEqual(host.europe_family_source(self.plan), f['exact'])
        self.assertEqual(host.japan_drive_family_source(self.plan), f['exact'])
        self.assertEqual(host.japan_shared_links_family_source(self.plan), f['exact'])

    def test_wrong_scope_files_parent_and_source_proof_fail_closed(self):
        self.assertTrue(host.europe_local_source_passed(self.data['exact'], self.plan))
        for delta in ({'runtimeSha': '0' * 40}, {'runtimeSha': '3ea6a2d5fbadc3fba6f10f09817f456062408d05'},
                      {'runtimeTree': '1' * 40}, {'runtimeDiffSha256': '0' * 64},
                      {'retainedRuntime': host.CATALOG_RECOVERY_RETAINED}, {'runtimeFiles': []},
                      {'runtimeFiles': self.plan['runtimeFiles'] * 2}, {'countAcceptance': None},
                      {'codeScope': host.JAPAN_STABILITY_CODE_SCOPE}, {'acceptancePolicy': 'approximate'}):
            with self.subTest(delta=delta):
                self.assertFalse(host.catalog_brand_model_plan({**self.plan, **delta}))
        for value in (host.CATALOG_RECOVERY_EXACT_SOURCE_PROOF, {**self.data['exact'], 'extra': True},
                      {**self.data['exact'], 'version': True}, {**self.data['exact'], 'files': True}):
            self.assertFalse(host.europe_local_source_passed(value, self.plan))
        for delta in ({'afterMode': '100755'}, {'beforeSha256': '0' * 64}, {'path': '../escape'}, {'extra': True}):
            with patch.dict(host.CATALOG_BRAND_MODEL_REVIEWED_FILES[0], delta):
                self.assertFalse(host.catalog_brand_model_binding_ready())

    def test_disabled_release_and_unknown_parent_image_stop_before_host_io(self):
        # Controlled validator inputs only. Current pins use offline predecessor fixture; patched
        # variants exercise the two independent closed-binding guards.
        self.assertTrue(host.catalog_brand_model_release_binding_ready())
        receipt = {'release': self.plan['runtimeSha'], 'transition': 'code-update', 'codeScope': self.plan['codeScope'],
                   'acceptancePolicy': self.plan['acceptancePolicy'], 'retainedRuntimeSha': self.plan['retainedRuntime'],
                   'retainedImageId': host.CATALOG_BRAND_MODEL_RETAINED_IMAGE}
        self.assertTrue(host.catalog_brand_model_receipt(receipt))
        for delta in ({'retainedRuntimeSha': host.CATALOG_RECOVERY_RETAINED}, {'countAcceptance': None},
                      {'retainedImageId': None}, {'retainedImageId': 'sha256:' + '0' * 64}, {'transition': 'generation-update'}):
            self.assertFalse(host.catalog_brand_model_receipt({**receipt, **delta}))
        plan = {**self.plan, **self.targets(), 'mode': 'code-update'}
        for ready, image in ((False, None), (False, host.CATALOG_BRAND_MODEL_RETAINED_IMAGE),
                             (True, None), (True, 'sha256:' + '0' * 64), (True, 'invalid')):
            with self.subTest(ready=ready, image_missing=image is None), \
                 patch.object(host, 'CATALOG_BRAND_MODEL_RELEASE_READY', ready), \
                 patch.object(host, 'CATALOG_BRAND_MODEL_RETAINED_IMAGE', image), \
                 patch.object(host, 'docker', side_effect=AssertionError('host IO forbidden')), \
                 patch.object(host, 'health', side_effect=AssertionError('host IO forbidden')), \
                 patch.object(host.socket, 'create_connection', side_effect=AssertionError('network forbidden')):
                self.assertFalse(host.catalog_brand_model_release_binding_ready())
                self.assertFalse(host.catalog_brand_model_receipt(receipt))
                with self.assertRaisesRegex(host.ReleaseError, 'catalog_brand_model_parent_acceptance_unbound'):
                    host.validate_plan(plan)
        with self.assertRaisesRegex(host.ReleaseError, 'catalog_brand_model_parent'):
            host.validate_plan({**plan, 'previousAcceptedState': {'current': {'runtimeSha': '0' * 40}}})
        for image in (None, 'sha256:' + '0' * 64, 'sha256:' + '1' * 64):
            with self.subTest(wrong_parent_image=image), \
                 patch.object(host, 'docker', side_effect=AssertionError('host IO forbidden')), \
                 patch.object(host, 'health', side_effect=AssertionError('host IO forbidden')), \
                 patch.object(host.socket, 'create_connection', side_effect=AssertionError('network forbidden')):
                with self.assertRaisesRegex(host.ReleaseError, 'europe_retained_image'):
                    host.validate_plan({**plan, 'previousAcceptedState': {'current': {
                        'runtimeSha': host.CATALOG_BRAND_MODEL_RETAINED_RUNTIME, 'imageId': image}}})
        self.assertIs(host.CATALOG_BRAND_MODEL_RELEASE_READY, True)
        self.assertEqual(host.CATALOG_BRAND_MODEL_RETAINED_IMAGE, receipt['retainedImageId'])

    def test_pricing_projection_requires_the_rail_chain_and_exact_uae_freight_exception(self):
        good = self.data['pricing']
        self.assertTrue(host.europe_local_pricing_passed(good, self.plan))
        self.assertTrue(host.catalog_rail_pricing_passed(self.data['previous'], self.data['parent']))
        self.assertFalse(host.catalog_brand_model_pricing_passed(self.data['previous'], self.plan))
        changes = []
        for error in ({'market':'china'},{'beforeUsd':2999},{'afterUsd':3000},{'currency':'AED'},{'afterSha256':'8'*64},{'extra':1}):
            value = copy.deepcopy(good)
            value['europeLocalPricingProjection']['uaeFreight'].update(error)
            changes.append(value)
        for field in ('formulasUnchanged', 'chinaPricingUnchanged', 'koreaPricingUnchanged', 'uaePricingUnchanged',
                      'greenPricingUnchanged', 'georgiaPricingUnchanged', 'europePricingUnchanged', 'encyclopediaBytesPreserved',
                      'acceptedPricingProjectionPreserved', 'acceptedPricingPathsUnchanged'):
            value = copy.deepcopy(good)
            value['europeLocalPricingProjection'][field] = not value['europeLocalPricingProjection'][field]
            changes.append(value)
        for field in ('retainedPricingProjection', 'originalPricingFiles', 'acceptedPricingPathsUnchanged'):
            value = copy.deepcopy(good)
            value['europeLocalPricingProjection'].pop(field)
            changes.append(value)
        value = copy.deepcopy(good)
        value['europeLocalPricingProjection']['retainedPricingProjection']['retainedPricingProjection']['retainedPricingProjection']['europeProjection']['formulasUnchanged'] = False
        changes.append(value)
        for projected in (None, [], [{'path': 'scripts/catalog-next/korea-query-semantics.mjs'}]):
            value = copy.deepcopy(good)
            value['europeLocalPricingProjection']['projectedPricingFiles'] = projected
            changes.append(value)
        for delta in ({'protectedPricingPathsUnchanged': True}, {'retainedPricingToServingDiffSha256': '0' * 64},
                      {'pricingToServingFiles': []}, {'sharedPricingExportOnly': True}, {'version': True}):
            changes.append({**good, **delta})
        values = [good, *changes]
        observed = [host.europe_local_pricing_passed(value, self.plan) for value in values]
        self.assertEqual(observed, [True] + [False] * len(changes))
        js = node_json("""import fs from 'node:fs';import {catalogBrandModelPricingProofPassed as check}
from './scripts/catalog-next/catalog-brand-model-code-scope.mjs';const v=JSON.parse(fs.readFileSync(0,'utf8'));
console.log(JSON.stringify(v.values.map(p=>check(p,v.plan))));""", {'values': values, 'plan': self.plan})
        self.assertEqual(observed, js)

    def fixture_proof(self):
        return {'version': 1, 'kind': 'catalog-brand-model-fixtures-v1', 'runtimeSha': self.plan['runtimeSha'],
                'runtimeTree': self.plan['runtimeTree'], 'reviewedManifestSha256': self.data['exact']['manifestSha256'],
                'passed': True, 'railCases': 20, 'railViewports': [390, 1440], 'railReportSha256': 'a' * 64,
                'sourceHashes': self.data['constants']['sourceHashes']}

    def test_actual_browser_proof_shape_is_exact_and_js_python_checks_agree(self):
        good = self.fixture_proof()
        values = [good, None, {}, True]
        for delta in ({'passed': False}, {'runtimeSha': self.plan['retainedRuntime']}, {'runtimeTree': '0' * 40},
                      {'reviewedManifestSha256': '0' * 64}, {'railCases': 19}, {'railCases': True},
                      {'railViewports': [1440, 390]}, {'railReportSha256': '0' * 64},
                      {'modelSuggestionsStdoutSha256': None}, {'sourceHashes': {}}, {'modelScreenshots': []},
                      {'modelViewports': [390, 1440]}, {'buildOnly': True}):
            values.append({**good, **delta})
        for delta in ({'apps/web/components/catalog/BrandLogoRail.tsx': '0' * 64},
                      {'scripts/catalog-next/korea-query-semantics.mjs': 'a' * 64}):
            value = copy.deepcopy(good)
            value['sourceHashes'].update(delta)
            values.append(value)
        for key in good:
            value = copy.deepcopy(good)
            value.pop(key)
            values.append(value)
        observed = [host.catalog_brand_model_fixture_passed(value, self.plan) for value in values]
        self.assertEqual(observed, [True] + [False] * (len(values) - 1))
        self.assertFalse(host.catalog_brand_model_fixture_passed(good, self.data['parent']))
        js = node_json("""import fs from 'node:fs';import {catalogBrandModelFixtureProofPassed as check}
from './scripts/catalog-next/catalog-brand-model-code-browser.mjs';const v=JSON.parse(fs.readFileSync(0,'utf8'));
console.log(JSON.stringify(v.values.map(p=>check(p,v.plan))));""", {'values': values, 'plan': self.plan})
        self.assertEqual(observed, js)

    def test_inherited_japan_and_europe_fixtures_require_child_source_binding(self):
        self.assertTrue(host.japan_drive_page_fill_europe_fixture_passed(self.data['japanFixture'], self.plan))
        self.assertTrue(host.europe_local_fixture_passed(self.data['europeFixture'], self.plan))
        for name, check in (('japanFixture', host.japan_drive_page_fill_europe_fixture_passed),
                            ('europeFixture', host.europe_local_fixture_passed)):
            value = copy.deepcopy(self.data[name])
            value['reviewedManifestSha256'] = host.CATALOG_RECOVERY_EXACT_SOURCE_PROOF['manifestSha256']
            self.assertFalse(check(value, self.plan))

    def test_unknown_japan_counts_and_authentic_embedded_reports_are_preserved(self):
        good = self.data['drive']
        plan = {**self.plan, 'nonce': good['nonce'], 'generationManifestSha256': good['generationManifestSha256']}
        oracle = good['oracleSha256']
        self.assertFalse(host.japan_drive_scalar_count_live(plan))
        self.assertTrue(host.japan_drive_live_passed(good, plan, oracle))
        for change in (lambda value: value['queries'][0].update(total=24),
                       lambda value: value['browserObservations'][0].update(countLabel='24'),
                       lambda value: value['browserObservations'][0].update(marketTotal='41'),
                       lambda value: value['continuation'].update(retainedPrefix=False),
                       lambda value: value['continuation'].update(rows=47),
                       lambda value: value.update(release=self.plan['retainedRuntime'])):
            value = copy.deepcopy(good)
            change(value)
            self.assertFalse(host.japan_drive_live_passed(value, plan, oracle))
        details = {}
        for name, report in (('japanDrive', good), ('japanSharedLinks', self.data['shared'])):
            raw = json.dumps(report, ensure_ascii=False, separators=(',', ':')).encode()
            details.update({name + 'Required': True, name + 'Report': base64.b64encode(raw).decode(),
                            name + 'ReportSha256': host.sha(raw)})
        self.assertTrue(host.japan_drive_page_fill_europe_live_evidence_passed(details, plan, oracle))
        for name in details:
            value = dict(details)
            value.pop(name)
            self.assertFalse(host.japan_drive_page_fill_europe_live_evidence_passed(value, plan, oracle))

    @staticmethod
    def targets():
        return {'europeTarget': {'generationId': 'gen_europe_123_1', 'manifestSha256': '1' * 64},
                **{'preserved' + label + 'Target': {'generationId': 'gen_' + market + '_456_1', 'manifestSha256': '2' * 64}
                   for label, market in (('Korea', 'korea'), ('Uae', 'uae'), ('Green', 'green'), ('Georgia', 'georgia'))}}

    def test_europe_model_recommendations_and_all_saved_state_contracts_remain_required(self):
        plan = {**self.plan, **self.targets(), 'nonce': 'b' * 32, 'generationManifestSha256': 'c' * 64}
        report = {'version': 1, 'kind': 'europe-local-browser-v1', 'codeScope': host.EUROPE_LOCAL_CODE_SCOPE,
                  'timingPolicy': host.EUROPE_LOCAL_TIMING_POLICY, 'speedGateRequired': False, 'speedPassed': None, 'timingObserved': True,
                  'passed': True, 'release': plan['runtimeSha'], 'nonce': plan['nonce'], 'generationManifestSha256': plan['generationManifestSha256'],
                  'oracleSha256': 'd' * 64, **self.targets(), 'allPhotosPassed': True, 'galleryImageCount': 4, 'galleryViewports': [390, 1440],
                  'productionMutations': 0, 'directSupplierApiRequests': 0, 'unexpectedRequests': 0, 'apiRequests': 10, 'siteRequests': 100, 'elapsedMs': 22000,
                  **{key: True for key in ('catalogPassed', 'filterPassed', 'paginationPassed', 'sameCityDetailPassed',
                                           'identityPassed', 'readOnlyBrowserFence', 'generationPinnedPassed')},
                  'modelSearchRequired': True, 'modelSearchPassed': True, 'modelSearchCases': [
                      {'query': query, 'total': total, 'matchedRows': min(24, total), 'identitySha256': digest * 64}
                      for query, total, digest in [('Yaris Cross', 12, 'a'), ('ярис кросс', 12, 'a'), ('Cross', 286, 'b'),
                                                   ('кросс', 286, 'b'), ('Yaris', 48, 'c'), ('ярис', 48, 'c')]],
                  'recommendationsRequired': True, 'recommendationsPassed': True,
                  'recommendationCounts': {'sameModel': 4, 'marketRows': 4, 'crossMarketGroups': 0, 'crossMarketRows': 0,
                                           'marketTotal': 107121, 'partial': True},
                  'detailClickAttempts': 3, 'detailHttpResponses': 3, 'detailHttpFailures': 0, 'backNavigationPassed': True}
        common = {'listTotalRub': 1000000, 'galleryImageCount': 4, 'viewports': [390, 1440], 'parametersPassed': True,
                  'galleryPassed': True, 'navigationPassed': True, 'backPassed': True}
        report['detailWitnesses'] = {'version': 1, 'kind': 'europe-saved-detail-witnesses-v1', 'candidateLimit': 3, 'cases': [
            {**common, 'state': 'restored_saved_quote', 'identitySha256': '1' * 64, 'versionSha256': 'a' * 64,
             'draftSha256': 'b' * 64, 'ledgerSha256': 'c' * 64, 'ledgerRows': 4, 'displayedTotalRub': 1100000},
            {**common, 'state': 'restored_saved_edit_requires_quote', 'identitySha256': '2' * 64, 'versionSha256': 'd' * 64,
             'draftSha256': 'e' * 64, 'ledgerSha256': None, 'ledgerRows': 0, 'displayedTotalRub': None},
            {**common, 'state': 'pristine', 'identitySha256': '3' * 64, 'versionSha256': None,
             'draftSha256': None, 'ledgerSha256': None, 'ledgerRows': 0, 'displayedTotalRub': 1000000}]}
        self.assertTrue(host.europe_live_passed(report, plan, 'd' * 64))
        for field in ('modelSearchRequired', 'modelSearchPassed', 'modelSearchCases', 'recommendationsRequired',
                      'recommendationsPassed', 'recommendationCounts', 'detailWitnesses'):
            value = copy.deepcopy(report)
            value.pop(field)
            self.assertFalse(host.europe_live_passed(value, plan, 'd' * 64), field)
        for index, delta in ((0, {'ledgerSha256': None}), (1, {'displayedTotalRub': 1000000}),
                             (2, {'displayedTotalRub': 1100000}), (2, {'state': 'restored_saved_quote'})):
            value = copy.deepcopy(report)
            value['detailWitnesses']['cases'][index].update(delta)
            self.assertFalse(host.europe_live_passed(value, plan, 'd' * 64))

    def test_existing_read_only_europe_mount_is_retained_without_new_mounts(self):
        plan = {**self.plan, 'mode': 'code-update'}
        markets = [('korea', host.KOREA_LOCAL_ROOT, host.KOREA_LOCAL_MOUNT), ('uae', host.UAE_LOCAL_ROOT, host.UAE_LOCAL_MOUNT),
                   ('green', host.GREEN_LOCAL_ROOT, host.GREEN_LOCAL_MOUNT), ('georgia', host.GEORGIA_LOCAL_ROOT, host.GEORGIA_LOCAL_MOUNT),
                   ('europe', host.EUROPE_LOCAL_ROOT, host.EUROPE_LOCAL_MOUNT)]
        env = {'CATALOG_' + name.upper() + '_LOCAL_ROOT': mount for name, _, mount in markets}
        mounts = [{'Destination': mount, 'Source': str(root), 'Type': 'bind', 'RW': False} for _, root, mount in markets]
        binds = [str(root) + ':' + mount + ':ro' for _, root, mount in markets]
        candidate = [key + '=' + value for key, value in env.items()]
        with patch.object(host, 'assert_europe_preserved_targets', return_value=None):
            self.assertEqual(host.add_europe_local_mount(plan, env, mounts, binds, candidate), (binds, candidate))
            changed = copy.deepcopy(mounts)
            changed[-1]['RW'] = True
            with self.assertRaisesRegex(host.ReleaseError, 'europe_retained_mount'):
                host.add_europe_local_mount(plan, env, changed, binds, candidate)


if __name__ == '__main__':
    unittest.main()

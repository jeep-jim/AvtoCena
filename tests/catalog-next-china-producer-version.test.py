"""Run the host's actual candidate environment checks with in-memory China manifests."""
import copy
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('china_producer_host',
    Path(__file__).resolve().parents[1] / 'scripts/catalog-next/release-host.py')
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)
HISTORICAL = '64c6338e0db23c8999096bceefbf113c0136fe15'
IDENTITY = host.CATALOG_IDENTITY_RUNTIME
NATIONAL = host.JAPAN_NATIONAL_RUNTIME
# Reproduce in detached checkouts with node scripts/catalog-calculation-version.mjs
VERSIONS = {
    HISTORICAL: 'cef1bfb496a996ce5318deafb078e641336773606a0254f3e8c6bb197192dee8',
    IDENTITY: '753a670fa57511bf7180f783fa6b3c712fa7d7cc21115fbaf7562f081e187b4e',
    NATIONAL: '1de31dd185db7b45c8b388ff8fcdcf1eeb4ba1e898cc877f4bd23ae5ac37b4a0',
}


def fixture(old=HISTORICAL, new=NATIONAL):
    proof = host.JAPAN_NATIONAL_EXACT_SOURCE_PROOF if new == NATIONAL else host.CATALOG_IDENTITY_EXACT_SOURCE_PROOF
    previous = {'runtimeSha': new, 'imageId': 'sha256:' + '4' * 64,
                'pricingRuntimeSha': old, 'generationId': 'gen_china_1001_1'}
    plan = {**previous, 'mode': 'generation-update', 'market': 'china', 'retainedRuntime': new,
            'runtimeTree': proof['runtimeTree'], 'runtimeDiffSha256': proof['runtimeDiffSha256'],
            'pricingRuntimeSha': new, 'generationId': 'gen_china_1002_1'}
    def manifest(ref, receipt):
        producer = ref['pricingRuntimeSha']
        shared = {'market': 'china', 'generationId': ref['generationId'], 'calculationVersion': VERSIONS[producer],
                  'pricingReceiptSha256': receipt * 64}
        return {**shared, 'runtimeSha': producer, 'prepared': True,
                'queryIndex': {'binding': {**shared, 'encyclopediaSha256': '6' * 64}}}
    env = {'AVTOCENA_RELEASE_SHA': new, 'AVTOCENA_CALCULATION_VERSION': host.CALCULATION,
           'AVTOCENA_BUILD_CALCULATION_VERSION': VERSIONS[old], 'CATALOG_CHINA_LOCAL_RUNTIME_SHA': old,
           'CATALOG_KOREA_LOCAL_RUNTIME_SHA': 'a' * 40, 'CATALOG_CHINA_LOCAL_MANIFEST_SHA256': '1' * 64}
    return plan, previous, manifest(previous, '1'), manifest(plan, '2'), env


class ChinaProducerTests(unittest.TestCase):
    def test_verified_adoption_only_changes_candidate_producer_and_build(self):
        self.assertEqual(host.CHINA_PRODUCER_VERSIONS, VERSIONS)
        for old, new in ((HISTORICAL, IDENTITY), (HISTORICAL, NATIONAL), (IDENTITY, NATIONAL)):
            with self.subTest(old=old, new=new):
                args = fixture(old, new)
                before = copy.deepcopy(args)
                actual = host.china_generation_environment(*args)
                self.assertEqual(args, before)
                self.assertEqual(list(actual), list(args[-1]))
                self.assertEqual(actual, {**args[-1], 'CATALOG_CHINA_LOCAL_RUNTIME_SHA': new,
                    'AVTOCENA_BUILD_CALCULATION_VERSION': VERSIONS[new]})

    def test_subsequent_daily_keeps_strict_equality(self):
        for new in (IDENTITY, NATIONAL):
            args = fixture(new, new)
            self.assertEqual(host.china_generation_environment(*args), args[-1])
            for index, field in ((2, 'calculationVersion'), (3, 'calculationVersion'), (4, 'AVTOCENA_BUILD_CALCULATION_VERSION')):
                broken = copy.deepcopy(args)
                broken[index][field] = 'f' * 64
                with self.assertRaisesRegex(host.ReleaseError, 'data_only_calculation_version'):
                    host.china_generation_environment(*broken)

    def test_wrong_scope_plan_predecessor_or_runtime_rejected(self):
        for index, changes in enumerate((
                {'market': 'europe', 'mode': 'code-update', 'runtimeSha': IDENTITY, 'imageId': 'sha256:' + '9' * 64,
                 'pricingRuntimeSha': '1' * 40, 'runtimeTree': 'a' * 40, 'runtimeDiffSha256': 'b' * 64,
                 'generationId': 'gen_china_1001_1', 'retainedRuntime': IDENTITY},
                {'runtimeSha': IDENTITY, 'pricingRuntimeSha': '3' * 40, 'imageId': 'sha256:' + '8' * 64},
                {'runtimeSha': NATIONAL, 'calculationVersion': VERSIONS[NATIONAL], 'prepared': False},
                {'runtimeSha': HISTORICAL, 'calculationVersion': VERSIONS[HISTORICAL], 'market': 'korea'},
                {'CATALOG_CHINA_LOCAL_RUNTIME_SHA': NATIONAL, 'AVTOCENA_BUILD_CALCULATION_VERSION': VERSIONS[NATIONAL],
                 'AVTOCENA_RELEASE_SHA': IDENTITY, 'AVTOCENA_CALCULATION_VERSION': VERSIONS[HISTORICAL]})):
            for name, value in changes.items():
                with self.subTest(index=index, name=name):
                    args = fixture()
                    args[index][name] = value
                    with self.assertRaises(host.ReleaseError):
                        host.china_generation_environment(*args)

    def test_unbound_release_or_missing_or_forged_binding_rejected(self):
        with patch.object(host, 'japan_national_release_binding_ready', lambda: False):
            with self.assertRaises(host.ReleaseError):
                host.china_generation_environment(*fixture())
        for index in (2, 3):
            for key, value in (('market', 'uae'), ('generationId', 'gen_china_999_1'),
                               ('encyclopediaSha256', '7' * 64), ('pricingReceiptSha256', '4' * 64),
                               ('calculationVersion', 'f' * 64), ('calculationVersion', None)):
                with self.subTest(index=index, key=key):
                    args = fixture()
                    args[index]['queryIndex']['binding'][key] = value
                    with self.assertRaises(host.ReleaseError):
                        host.china_generation_environment(*args)
            args = fixture()
            del args[index]['queryIndex']
            with self.assertRaises(host.ReleaseError):
                host.china_generation_environment(*args)

    def test_forging_matching_versions_on_both_sides_is_insufficient(self):
        args = fixture()
        for manifest in args[2:4]:
            manifest['calculationVersion'] = manifest['queryIndex']['binding']['calculationVersion'] = 'd' * 64
        args[-1]['AVTOCENA_BUILD_CALCULATION_VERSION'] = 'd' * 64
        with self.assertRaises(host.ReleaseError):
            host.china_generation_environment(*args)


if __name__ == '__main__':
    unittest.main()

"""Run the host's actual candidate environment checks with in-memory China manifests."""
import base64
import copy
import importlib.util
import json
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('china_producer_host',
    Path(__file__).resolve().parents[1] / 'scripts/catalog-next/release-host.py')
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)
HISTORICAL = '64c6338e0db23c8999096bceefbf113c0136fe15'
IDENTITY = host.CATALOG_IDENTITY_RUNTIME
INITIAL = host.JAPAN_NATIONAL_INITIAL_RUNTIME
NATIONAL = host.JAPAN_NATIONAL_RUNTIME
SUCCESSOR = host.JAPAN_NATIONAL_SUCCESSOR_RUNTIME
RECOVERY = host.JAPAN_RECOVERY_RUNTIME
ACCEPTED = "6721b3804bb3d0d5d5668678f90fc0f8b518bab3"
FIRST = host.JAPAN_FIRST_RESULTS_RUNTIME
LIFECYCLE = host.JAPAN_LIFECYCLE_RUNTIME
# Reproduce in detached checkouts with node scripts/catalog-calculation-version.mjs
VERSIONS = {
    host.MARKET_NAMES_RUNTIME: "b089065d9d6d642f2c28c47e80c90d7b334d175a841bba74f69151d60ff90ddd",
    host.ENCYCLOPEDIA_DOMAIN_RUNTIME: "758920f41e1d44920be5918c257159675aa3e6f8d065ba4f275e688a5a3601b6",
    ACCEPTED: "36abcb9941483637e45dff2502c9cc7e63161b4ac6c5b3051944d01390ec41f1",
    RECOVERY: '36abcb9941483637e45dff2502c9cc7e63161b4ac6c5b3051944d01390ec41f1',
    HISTORICAL: 'cef1bfb496a996ce5318deafb078e641336773606a0254f3e8c6bb197192dee8',
    IDENTITY: '753a670fa57511bf7180f783fa6b3c712fa7d7cc21115fbaf7562f081e187b4e',
    INITIAL: '1de31dd185db7b45c8b388ff8fcdcf1eeb4ba1e898cc877f4bd23ae5ac37b4a0',
    NATIONAL: '612e00c4d649f26813d23116886f294213192a4f919977a73d496a17a799745c',
    SUCCESSOR: '60f9350b6577c9a92bee52ef590cc9922853e8190e360a8d7db509a6ef465063',
    FIRST: '22404a011593099b494f83b562b10480f2255e711290e65af898c5ef20758fda',
    LIFECYCLE: '22404a011593099b494f83b562b10480f2255e711290e65af898c5ef20758fda',
}


def fixture(old=HISTORICAL, new=NATIONAL):
    proof = {ACCEPTED: host._JAPAN_RECOVERY_ACCEPTED_EXACT_SOURCE_PROOF, RECOVERY: host.JAPAN_RECOVERY_EXACT_SOURCE_PROOF, FIRST: host.JAPAN_FIRST_RESULTS_EXACT_SOURCE_PROOF, LIFECYCLE: host.JAPAN_LIFECYCLE_EXACT_SOURCE_PROOF, SUCCESSOR: host.JAPAN_NATIONAL_SUCCESSOR_EXACT_SOURCE_PROOF,
             NATIONAL: host.JAPAN_NATIONAL_EXACT_SOURCE_PROOF, INITIAL: host.JAPAN_NATIONAL_INITIAL_EXACT_SOURCE_PROOF,
             IDENTITY: host.CATALOG_IDENTITY_EXACT_SOURCE_PROOF}[new]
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
    def test_recovery_host_requires_exact_evidence_producer_and_all_cases(self):
        plan = json.loads((Path(__file__).resolve().parents[1] /
                           'scripts/catalog-next/recovery/candidate.json').read_text())
        self.assertEqual(host.japan_combined_panel_paths(plan), [])
        self.assertEqual(host.japan_combined_panel_paths(host.JAPAN_RECOVERY_RETAINED_SERVING_PLAN), [])
        self.assertEqual(host.japan_combined_panel_paths({**plan, 'runtimeTree': '0'*40}), [])
        self.assertEqual(host.japan_combined_panel_paths({**plan, 'runtimeDiffSha256': '0'*64}), [])
        witness = copy.deepcopy(host.JAPAN_RECOVERY_KNOWLEDGE_WITNESS)
        check = host.japan_recovery_knowledge_witness_passed
        self.assertTrue(check(witness, plan))
        self.assertFalse(check({**witness, 'cases': 401}, plan))
        producers = witness['producerHashes']
        producers['scripts/catalog-next/japan-first_results-runtime-evidence.mjs'] = producers.pop(
            'scripts/catalog-next/japan-lifecycle-runtime-evidence.mjs')
        self.assertFalse(check(witness, plan))

    def test_retained_japan_image_accepts_data_only_and_authenticates_previous_receipt(self):
        from unittest.mock import patch
        for runtime in (LIFECYCLE, FIRST, RECOVERY):
            plan, prior, *_ = fixture(HISTORICAL, runtime)
            state = dict(version=1, kind='china-accepted-state-v1', market='china', revision=2, pending=None,
                         current=prior, commit=dict(nonce='a'*32, acceptedAt='fixture'))
            plan.update(version=1, servingCalculationVersion=host.CALCULATION, controllerSha='b'*40, nonce='c'*32,
                        privateGenerationReceiptSha256='d'*64, sourceDescriptorSha256='e'*64,
                        previousAcceptedETag='"fixture"', previousAcceptedState=state,
                        previousAcceptedStateSha256=host.canonical_sha(state), generationManifestSha256='f'*64)
            plan['files']=[dict(name=name, bytes=1, compressedBytes=1, compressedSha256='c'*64,
                sha256=plan['generationManifestSha256'] if name=='GENERATION.json' else
                '32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59' if name=='accepted-speed-baseline.json'
                else 'b'*64) for name in host.described_files(plan)]
            with patch.object(host,'accepted_reference_receipt',return_value=(state['commit'],b'')) as receipt:
                host.validate_plan(plan)
                receipt.assert_called_once_with(prior)
                for key,bad in (('runtimeTree','a'*40),('runtimeDiffSha256','a'*64),('imageId','sha256:'+'b'*64),
                                ('retainedRuntime',HISTORICAL),('pricingRuntimeSha','f'*40),('mode','code-update'),
                                ('generationId',prior['generationId']),('codeScope',host.JAPAN_STABILITY_CODE_SCOPE),
                                ('acceptancePolicy','unreviewed'),('codeImageStorageProof',{}),
                                ('previousAcceptedStateSha256','0'*64),('japanCandidateWarmupPolicy','unknown')):
                    with self.subTest(runtime=runtime,key=key), self.assertRaises(host.ReleaseError):
                        host.validate_plan({**plan,key:bad})

    def test_verified_adoption_only_changes_candidate_producer_and_build(self):
        self.assertEqual(host.CHINA_PRODUCER_VERSIONS, VERSIONS)
        for old, new in ((HISTORICAL, IDENTITY), (HISTORICAL, INITIAL), (IDENTITY, INITIAL),
                         (HISTORICAL, NATIONAL), (IDENTITY, NATIONAL), (INITIAL, NATIONAL),
                         (HISTORICAL, SUCCESSOR), (IDENTITY, SUCCESSOR), (INITIAL, SUCCESSOR), (NATIONAL, SUCCESSOR),
                         (HISTORICAL, LIFECYCLE), (IDENTITY, LIFECYCLE), (INITIAL, LIFECYCLE),
                         (NATIONAL, LIFECYCLE), (SUCCESSOR, LIFECYCLE), (LIFECYCLE, FIRST), (HISTORICAL, FIRST), (FIRST, ACCEPTED), (ACCEPTED, ACCEPTED), (ACCEPTED, RECOVERY), (FIRST, RECOVERY), (HISTORICAL, RECOVERY)):
            with self.subTest(old=old, new=new):
                args = fixture(old, new)
                before = copy.deepcopy(args)
                actual = host.china_generation_environment(*args)
                self.assertEqual(args, before)
                self.assertEqual(list(actual), list(args[-1]))
                self.assertEqual(actual, {**args[-1], 'CATALOG_CHINA_LOCAL_RUNTIME_SHA': new,
                    'AVTOCENA_BUILD_CALCULATION_VERSION': VERSIONS[new]})

    def test_subsequent_daily_keeps_strict_equality(self):
        for new in (IDENTITY, INITIAL, NATIONAL, SUCCESSOR, LIFECYCLE):
            args = fixture(new, new)
            self.assertEqual(host.china_generation_environment(*args), args[-1])
            for index, field in ((2, 'calculationVersion'), (3, 'calculationVersion'), (4, 'AVTOCENA_BUILD_CALCULATION_VERSION')):
                broken = copy.deepcopy(args)
                broken[index][field] = 'f' * 64
                with self.assertRaisesRegex(host.ReleaseError, 'data_only_calculation_version'):
                    host.china_generation_environment(*broken)

    def test_code_only_successors_preserve_mounted_producer_and_original_image_comparison(self):
        current = json.loads((Path(__file__).resolve().parents[1] /
                              '.github/operations/catalog-next/china-code-serving-plan.json').read_text())
        historical = copy.deepcopy(host.JAPAN_NATIONAL_SUCCESSOR_RETAINED_SERVING_PLAN)
        successor = copy.deepcopy(host.JAPAN_LIFECYCLE_RETAINED_SERVING_PLAN)
        for image, parent, runtime, accepted_image, producers in (
                (historical, INITIAL, NATIONAL, host.JAPAN_NATIONAL_RETAINED_IMAGE, (HISTORICAL, IDENTITY, INITIAL)),
                (successor, NATIONAL, SUCCESSOR, host.JAPAN_NATIONAL_SUCCESSOR_RETAINED_IMAGE,
                 (HISTORICAL, IDENTITY, INITIAL, NATIONAL)),
                (current, host.JAPAN_RECOVERY_RETAINED_RUNTIME, host.JAPAN_RECOVERY_RUNTIME, host.JAPAN_RECOVERY_RETAINED_IMAGE,
                 (HISTORICAL, IDENTITY, INITIAL, NATIONAL, SUCCESSOR, LIFECYCLE, FIRST)),
                (host.JAPAN_FIRST_RESULTS_RETAINED_SERVING_PLAN, SUCCESSOR, LIFECYCLE, host.JAPAN_LIFECYCLE_RETAINED_IMAGE,
                 (HISTORICAL, IDENTITY, INITIAL, NATIONAL, SUCCESSOR))):
            self.assertEqual(image['retainedRuntime'], parent)
            self.assertEqual(image['runtimeSha'], runtime)
            self.assertEqual(image['pricingRuntimeSha'], HISTORICAL)
            for producer in producers:
                with self.subTest(runtime=runtime, producer=producer):
                    _, previous, mounted, _, env = fixture(producer,
                        FIRST if parent == host.JAPAN_RECOVERY_RETAINED_RUNTIME else parent)
                    previous['runtimeSha'] = parent
                    previous['imageId'] = accepted_image
                    mounted['queryIndex']['binding']['encyclopediaSha256'] = (
                        '66cc4ce64e0469daad2991251f88887dcd3a07cc26510ca1b58696bcea348a3c')
                    plan = {**image, 'mode': 'code-update', 'generationId': previous['generationId'],
                            'pricingRuntimeSha': producer}
                    self.assertTrue(host.china_code_image_pricing_matches(plan, image, previous))
                    self.assertEqual(host.china_generation_environment(plan, previous, mounted, mounted, env), env)
                    for change in ({'runtimeSha': IDENTITY}, {'imageId': host.JAPAN_NATIONAL_INITIAL_RETAINED_IMAGE},
                                   {'pricingRuntimeSha': runtime}):
                        bad = {**previous, **change}
                        self.assertFalse(host.china_code_image_pricing_matches(plan, image, bad))
                        with self.assertRaises(host.ReleaseError):
                            host.china_generation_environment(plan, bad, mounted, mounted, env)
                    for change in ({'runtimeTree': 'f' * 40}, {'pricingRuntimeSha': runtime}, {'runtimeFiles': []}):
                        self.assertFalse(host.china_code_image_pricing_matches(plan, {**image, **change}, previous))
                    for key in ('calculationVersion', 'encyclopediaSha256', 'pricingReceiptSha256'):
                        forged = copy.deepcopy(mounted)
                        forged['queryIndex']['binding'][key] = 'e' * 64
                        with self.assertRaises(host.ReleaseError):
                            host.china_generation_environment(plan, previous, forged, forged, env)

    def test_initial_accepted_receipt_remains_valid_only_for_its_own_parent(self):
        accepted = host.JAPAN_NATIONAL_PARENT_ACCEPTANCE
        shared = {'pricingRuntimeSha': IDENTITY, 'imageId': accepted['imageId'],
                  'generationId': accepted['acceptedGenerationId'],
                  'generationManifestSha256': accepted['generationManifestSha256'],
                  'sourceDescriptorSha256': 'b' * 64, 'sourceCursor': 123, 'sourceObservedAt': '2026-12-12T20:00:00Z'}
        reference = {**shared, 'market': 'china', 'runtimeSha': INITIAL, 'receiptSha256': 'a' * 64}
        receipt = {**shared, 'version': 1, 'kind': 'china-host-acceptance-v1', 'nonce': '1' * 32,
                   'privateGenerationReceiptSha256': reference['receiptSha256'], 'acceptedAt': '2026-12-12T22:00:00Z',
                   'release': INITIAL, 'transition': 'code-update', 'codeScope': host.EUROPE_LOCAL_CODE_SCOPE,
                   'acceptancePolicy': host.EUROPE_LOCAL_TIMING_POLICY, 'retainedRuntimeSha': IDENTITY,
                   'retainedImageId': host.JAPAN_NATIONAL_INITIAL_RETAINED_IMAGE}
        for market in ('europe', 'georgia', 'green', 'uae', 'korea'):
            key = 'europeTarget' if market == 'europe' else 'preserved' + market.title() + 'Target'
            receipt[key] = {'generationId': 'gen_' + market + '_123_1', 'manifestSha256': 'c' * 64}
        def attach(value):
            raw = host.json_bytes(value)
            reference['proof'] = {'kind': 'china-accepted-proof-v1', 'hostReceiptBase64': base64.b64encode(raw).decode(),
                                  'hostReceiptSha256': host.sha(raw)}
            return raw
        raw = attach(receipt)
        self.assertEqual(host.accepted_reference_receipt(reference), (receipt, raw))
        state = {'version': 1, 'kind': 'china-accepted-state-v1', 'market': 'china', 'revision': 1,
                 'pending': None, 'current': reference, 'commit': {k: receipt[k] for k in ('nonce', 'acceptedAt')}}
        plan = {**shared, 'mode': 'code-update', 'runtimeSha': NATIONAL, 'retainedRuntime': INITIAL,
                'nonce': '2' * 32, 'imageId': 'sha256:' + '9' * 64, 'previousAcceptedETag': '"etag"',
                'previousAcceptedState': state, 'previousAcceptedStateSha256': host.canonical_sha(state),
                'privateGenerationReceiptSha256': reference['receiptSha256']}
        self.assertEqual(host.accepted_predecessor(plan), (reference, receipt, raw))
        for change in ({'retainedRuntimeSha': INITIAL}, {'retainedImageId': accepted['imageId']}):
            attach({**receipt, **change})
            with self.assertRaisesRegex(host.ReleaseError, 'europe_code_receipt'):
                host.accepted_reference_receipt(reference)

    def test_accepted_6721_receipt_keeps_its_exact_europe_scope_after_successor(self):
        receipt = {
            'release': host._JAPAN_RECOVERY_ACCEPTED_RUNTIME,
            'transition': 'code-update',
            'codeScope': host.JAPAN_STABILITY_CODE_SCOPE,
            'acceptancePolicy': host.JAPAN_OBSERVED_TIMING_POLICY,
            'retainedRuntimeSha': host._JAPAN_RECOVERY_ACCEPTED_RETAINED_RUNTIME,
            'retainedImageId': host._JAPAN_RECOVERY_ACCEPTED_RETAINED_IMAGE,
        }
        self.assertTrue(host._japan_recovery_accepted_receipt(receipt))
        self.assertTrue(host.japan_combined_receipt(receipt))
        self.assertFalse(host._japan_recovery_accepted_receipt(
            {**receipt, 'retainedRuntimeSha': host.JAPAN_RECOVERY_RUNTIME}))
        self.assertFalse(host._japan_recovery_accepted_receipt(
            {**receipt, 'retainedImageId': host.JAPAN_RECOVERY_RETAINED_IMAGE}))
        self.assertFalse(host._japan_recovery_accepted_receipt({**receipt, 'countAcceptance': {}}))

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
        with patch.object(host, 'japan_national_successor_release_binding_ready', lambda: False):
            with self.assertRaises(host.ReleaseError):
                host.china_generation_environment(*fixture(NATIONAL, SUCCESSOR))
        with patch.object(host, 'japan_lifecycle_release_binding_ready', lambda: False):
            with self.assertRaises(host.ReleaseError):
                host.china_generation_environment(*fixture(SUCCESSOR, LIFECYCLE))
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

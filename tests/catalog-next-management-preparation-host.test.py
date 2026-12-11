"""Exact future producer admission. Only in-memory fixture receipts are used.

The existing receipt verifier is replaced with a fixture return at its boundary;
the actual predecessor state/hash/image/generation/lineage guards run unchanged.
No network, Docker, supplier, host path or process is contacted.
"""
import copy
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('management_preparation_host',
    Path(__file__).resolve().parents[1] / 'scripts/catalog-next/release-host.py')
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)


class ManagementPreparationHostTests(unittest.TestCase):
    def fixture(self, reviewed=False):
        self.assertTrue(host.japan_drive_complete_release_binding_ready())
        runtime = host.JAPAN_DRIVE_COMPLETE_RUNTIME
        reference = {'runtimeSha': runtime,
            'pricingRuntimeSha': runtime if reviewed else host.JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN['pricingRuntimeSha'],
            'imageId': 'sha256:' + '4' * 64, 'generationId': 'gen_china_1001_1'}
        receipt = {'nonce': 'a' * 32, 'acceptedAt': '2026-12-09T12:00:00.000Z'}
        state = {'version': 1, 'kind': 'china-accepted-state-v1', 'market': 'china', 'revision': 1,
            'pending': None, 'current': reference, 'commit': {'nonce': receipt['nonce'], 'acceptedAt': receipt['acceptedAt']}}
        plan = {'mode': 'generation-update', 'runtimeSha': runtime, 'pricingRuntimeSha': runtime,
            'runtimeTree': host.JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF['runtimeTree'],
            'runtimeDiffSha256': host.JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF['runtimeDiffSha256'],
            'imageId': reference['imageId'], 'generationId': 'gen_china_1002_1', 'retainedRuntime': runtime,
            'nonce': 'b' * 32, 'previousAcceptedState': state,
            'previousAcceptedETag': '"fixture"', 'previousAcceptedStateSha256': host.canonical_sha(state)}
        return reference, receipt, plan

    def admit(self, plan, receipt):
        with patch.object(host, 'accepted_reference_receipt', lambda reference: (copy.deepcopy(receipt), b'fixture')):
            return host.accepted_predecessor(plan)

    def test_exact_old_to_reviewed_and_reviewed_to_reviewed_preserve_the_original_state(self):
        for reviewed in (False, True):
            with self.subTest(reviewed=reviewed):
                reference, receipt, plan = self.fixture(reviewed)
                before = copy.deepcopy(plan)
                self.assertTrue(host.management_preparation_transition(plan, reference))
                self.assertEqual(self.admit(plan, receipt)[0], reference)
                self.assertEqual(plan, before)

    def test_first_transition_rejects_changed_image_code_tree_diff_and_unknown_producer(self):
        for key, value in [('imageId', 'sha256:' + '5' * 64), ('runtimeSha', 'a' * 40),
                ('runtimeTree', 'b' * 40), ('runtimeDiffSha256', 'c' * 64),
                ('pricingRuntimeSha', 'd' * 40), ('generationId', 'gen_china_1001_1')]:
            with self.subTest(key=key):
                reference, receipt, plan = self.fixture()
                plan[key] = value
                with self.assertRaises(host.ReleaseError):
                    self.admit(plan, receipt)

    def test_unbound_or_count_profile_never_admits_a_new_producer(self):
        reference, receipt, plan = self.fixture()
        with patch.object(host, 'japan_drive_complete_release_binding_ready', lambda: False):
            self.assertFalse(host.management_preparation_transition(plan, reference))
            with self.assertRaises(host.ReleaseError):
                self.admit(plan, receipt)
        with patch.object(host, 'JAPAN_DRIVE_COMPLETE_MODE', 'knowledge-and-count-v6'):
            self.assertFalse(host.management_preparation_transition(plan, reference))
            with self.assertRaises(host.ReleaseError):
                self.admit(plan, receipt)

    def test_code_only_publication_cannot_use_the_data_producer_exception(self):
        reference, receipt, plan = self.fixture()
        plan['mode'] = 'code-update'
        plan['runtimeSha'] = 'f' * 40
        plan['imageId'] = 'sha256:' + '6' * 64
        with self.assertRaisesRegex(host.ReleaseError, 'code_only_identity'):
            self.admit(plan, receipt)

    def test_predecessor_hash_and_commit_remain_mandatory(self):
        reference, receipt, plan = self.fixture()
        plan['previousAcceptedState']['current']['pricingRuntimeSha'] = 'e' * 40
        with self.assertRaisesRegex(host.ReleaseError, 'predecessor_state_hash'):
            self.admit(plan, receipt)
        plan['previousAcceptedStateSha256'] = host.canonical_sha(plan['previousAcceptedState'])
        with self.assertRaisesRegex(host.ReleaseError, 'data_only_identity'):
            self.admit(plan, receipt)
        reference, receipt, plan = self.fixture()
        plan['previousAcceptedState']['commit']['nonce'] = 'd' * 32
        plan['previousAcceptedStateSha256'] = host.canonical_sha(plan['previousAcceptedState'])
        with self.assertRaisesRegex(host.ReleaseError, 'predecessor_commit'):
            self.admit(plan, receipt)


if __name__ == '__main__':
    unittest.main()

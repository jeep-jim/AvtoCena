import importlib.util
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    'china_cutover_host',
    Path(__file__).resolve().parents[1] / 'scripts/operations/china-cutover-host.py',
)
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)


class MountOverlapTest(unittest.TestCase):
    def test_native_inventory_keeps_china_paths_and_parents_but_ignores_unrelated_release_volumes(self):
        with TemporaryDirectory() as tmp:
            base = Path(tmp).resolve()
            native = base / 'releases'
            release = native / ('a' * 40)
            generation = release / 'china-next' / ('b' * 32) / 'generation'
            generation.mkdir(parents=True)
            outside = base / 'unrelated'
            outside.mkdir()
            alias = outside / 'native-data'
            alias.symlink_to(generation, target_is_directory=True)
            with patch.object(host, 'NATIVE_ROOT', native):
                for relevant in (base, native, release, generation, generation / 'query.sqlite', alias):
                    self.assertTrue(host.overlaps_native_generations(relevant))
                unrelated = release / 'app-settings'
                unrelated.mkdir()
                self.assertFalse(host.overlaps_native_generations(unrelated))
                self.assertFalse(host.overlaps_native_generations(outside))
                self.assertFalse(host.overlaps_native_generations(Path('relative')))

    def test_native_layout_requires_exact_bound_path_and_cannot_substitute_for_active_mount(self):
        with TemporaryDirectory() as tmp:
            base = Path(tmp).resolve()
            verified, native = base / 'verified', base / 'releases'
            release, nonce = 'a' * 40, 'b' * 32
            labels = {'avtocena.china.nonce': nonce}
            env = {'AVTOCENA_RELEASE_SHA': release, 'CATALOG_CHINA_LOCAL_GENERATION_DIR': host.MOUNT}
            retained = native / release / 'china-next' / nonce / 'generation'
            retained.mkdir(parents=True)
            live = verified / 'gen_china_1_1'
            live.mkdir(parents=True)
            alias = verified / 'gen_china_2_1'
            alias.symlink_to(retained, target_is_directory=True)
            with patch.object(host, 'ROOT', verified), patch.object(host, 'NATIVE_ROOT', native):
                self.assertEqual(host.mount_layout(retained, env, labels, False), 'native')
                self.assertEqual(host.mount_layout(live, env, labels, True), 'verified')
                with self.assertRaisesRegex(host.ObservationError, '^active_source_path$'):
                    host.mount_layout(retained, env, labels, True)
                self.assertEqual(host.mount_layout(retained, env, {}, False), 'native-receipt')
                with self.assertRaisesRegex(host.ObservationError, '^native_nonce_conflict$'):
                    host.mount_layout(retained, env, {'avtocena.china.nonce': 'c' * 32}, False)
                with self.assertRaisesRegex(host.ObservationError, '^verified_source_alias$'):
                    host.mount_layout(alias, env, labels, False)

    def test_retained_clone_needs_the_matching_existing_native_acceptance(self):
        release, nonce, pricing = 'a' * 40, 'b' * 32, 'c' * 40
        identity = {'nonce': nonce, 'generationId': 'gen_china_1_1',
                    'generationManifestSha256': 'd' * 64, 'pricingRuntimeSha': pricing}
        image = 'sha256:' + 'e' * 64
        plan = dict(identity, runtimeSha=release, imageId=image)
        accepted = dict(identity, release=release, kind='china-host-acceptance-v1', version=1,
                        imageId=image, browser={'passed': True})
        source = Path('/opt/avtocena/releases') / release / 'china-next' / nonce / 'generation'
        with patch.object(host, 'native_identity', return_value=(release, nonce)), \
                patch.object(Path, 'stat', return_value=type('RootStat', (), {'st_uid': 0, 'st_mode': 0o700})()):
            with patch.object(host, 'sha256_file', side_effect=[('', plan), ('', accepted)]):
                host.verify_retained_native_receipt(source, 'gen_china_1_1', 'd' * 64, pricing)
            with patch.object(host, 'sha256_file', side_effect=[('', plan), ('', dict(accepted, nonce='f' * 32))]):
                with self.assertRaisesRegex(host.ObservationError, '^native_acceptance_binding$'):
                    host.verify_retained_native_receipt(source, 'gen_china_1_1', 'd' * 64, pricing)

    def test_ambiguous_proxy_binding_has_a_fixed_failure_reason(self):
        def container(id):
            return {'Id': id, 'State': {'Running': True},
                    'NetworkSettings': {'Ports': {'3000/tcp': [{'HostPort': '3001'}]}}}

        self.assertEqual(host.container_at_port([container('one')], '3001'), 'one')
        with self.assertRaisesRegex(host.ObservationError, '^proxy_container_count$'):
            host.container_at_port([container('one'), container('two')], '3001')

    def test_resolves_aliases_and_protects_ancestor_mounts(self):
        with TemporaryDirectory() as tmp:
            base = Path(tmp).resolve()
            root = base / 'verified'
            generation = root / 'gen_china_1_1'
            generation.mkdir(parents=True)
            (base / 'alias').symlink_to(generation, target_is_directory=True)
            self.assertTrue(host.overlaps_root(base, root))
            self.assertTrue(host.overlaps_root(generation, root))
            self.assertTrue(host.overlaps_root(base / 'alias', root))
            self.assertTrue(host.overlaps_root(base / 'alias' / 'details.sqlite', root))
            self.assertFalse(host.overlaps_root(base / 'unrelated', root))
            self.assertFalse(host.overlaps_root(Path('relative'), root))


if __name__ == '__main__':
    unittest.main()

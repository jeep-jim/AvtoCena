import importlib.util
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

spec = importlib.util.spec_from_file_location(
    'china_cutover_host',
    Path(__file__).resolve().parents[1] / 'scripts/operations/china-cutover-host.py',
)
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)


class MountOverlapTest(unittest.TestCase):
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

import ast
import contextlib
import hashlib
import io
import json
import os
import pathlib
import subprocess
import tempfile
import textwrap
import unittest

workflow = pathlib.Path('.github/workflows/reg-storage-growth.yml')
host_code = workflow.read_text().split("<<'PY'\n", 1)[1].split('\n          PY',1)[0]
tree = ast.parse(textwrap.dedent(host_code))
inventory = next(node for node in tree.body if isinstance(node,ast.FunctionDef) and node.name == 'verified_china_usage')
scope = {'json':json,'os':os,'subprocess':subprocess}
exec(compile(ast.Module(body=[inventory],type_ignores=[]),'storage-inventory','exec'),scope)


class VerifiedChinaUsage(unittest.TestCase):
    def read_report(self, root, mounts=(), running=()):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            scope['verified_china_usage'](str(root),set(mounts),set(running))
        return json.loads(out.getvalue().splitlines()[-1])['chinaVerifiedStorage']

    def test_allocations_and_container_references_are_read_only_evidence(self):
        with tempfile.TemporaryDirectory() as temp:
            root = pathlib.Path(temp)
            for suffix in (1,2,3):
                gen = root / f'gen_china_{suffix}_1'
                gen.mkdir()
                gen.joinpath('GENERATION.json').write_text(json.dumps({'market':'china','generationId':gen.name}))
                gen.joinpath('data').write_bytes(b'x' * 16384)
            (root / 'gen_china_4_1').symlink_to(root / 'gen_china_1_1')
            (root / 'unclassified').mkdir()
            active = str(root / 'gen_china_1_1' / 'data')
            stopped = str(root / 'gen_china_2_1')
            report = self.read_report(root,[active,stopped],[active])
            self.assertTrue(report['observed'])
            self.assertFalse(report['deletionPermitted'])
            self.assertGreater(report['totalBytes'],0)
            rows = report['generations']
            self.assertEqual([r['generationId'] for r in rows],[f'gen_china_{i}_1' for i in (1,2,3)])
            self.assertEqual([(r['containerReference'],r['runningContainerReference']) for r in rows],
                             [(True,True),(True,False),(False,False)])
            for row in rows:
                path = root / row['generationId']
                self.assertGreater(row['allocatedBytes'],0)
                self.assertEqual(row['manifestSha256'],hashlib.sha256((path / 'GENERATION.json').read_bytes()).hexdigest())
                self.assertTrue((path / 'data').is_file())

    def test_missing_root_does_not_turn_into_an_empty_success(self):
        with tempfile.TemporaryDirectory() as temp:
            self.assertEqual(self.read_report(pathlib.Path(temp) / 'absent'),
                             {'observed':False,'deletionPermitted':False,'totalBytes':None,'generations':[]})


if __name__ == '__main__':
    unittest.main()

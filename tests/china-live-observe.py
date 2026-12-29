import ast
import contextlib
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import stat
import tempfile
import unittest
from unittest.mock import Mock


SCRIPT = Path(__file__).resolve().parents[1] / 'scripts/catalog-next/china-live.py'
TREE = ast.parse(SCRIPT.read_text())
OBSERVE = next(node for node in TREE.body if isinstance(node, ast.If)
               and ast.unparse(node.test) == "mode == 'observe'"
               and any(isinstance(child, ast.Name) and child.id == 'healthy' for child in ast.walk(node)))
RECHECK = [node for node in TREE.body if isinstance(node, ast.FunctionDef)
           and node.name == 'assert_observed_mount']


class ChinaLiveObservationTest(unittest.TestCase):
    def run_probe(self, change_during_health=None, fail_health=False, lock_busy=False):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            conf = base / 'nginx.conf'
            old = 'proxy_pass http://127.0.0.1:3001;\n'
            conf.write_text(old)
            prev = base / 'generation'
            prev.mkdir()
            manifest = prev / 'GENERATION.json'
            manifest.write_text('{"market":"china"}')
            digest = hashlib.sha256(manifest.read_bytes()).hexdigest()
            port, release, container_id, image = '3001', '1' * 40, '2' * 64, 'sha256:' + '3' * 64
            mount = '/run/avtocena-china-generation'
            app = {'Id': container_id, 'Image': image, 'State': {'Running': True}}
            current = {**app, 'NetworkSettings': {'Ports': {'3000/tcp': [{'HostPort': port}]}},
                       'Mounts': [{'Destination': mount, 'Source': str(prev), 'Type': 'bind', 'RW': False}]}
            change = Mock()
            readbacks = []

            def health(command):
                change.close.assert_called_once_with()
                self.assertEqual(readbacks, [])
                self.assertEqual(command[-1], 'http://127.0.0.1:3001/api/health')
                if change_during_health == 'proxy':
                    conf.write_text(old.replace('3001', '3002'))
                if change_during_health == 'manifest':
                    manifest.write_text('{}')
                if change_during_health == 'mount':
                    current['Mounts'][0]['Source'] = str(base / 'new-generation')
                if fail_health:
                    raise subprocess.CalledProcessError(22, 'curl')
                return json.dumps({'ok': True, 'releaseSha': release})

            @contextlib.contextmanager
            def observation_lock():
                if lock_busy:
                    raise BlockingIOError('rotation in progress')
                readbacks.append('locked')
                yield
                readbacks.append('unlocked')

            def docker(*args):
                self.assertEqual(readbacks, ['locked'])
                self.assertEqual(args, ('inspect', container_id))
                return json.dumps([current])

            values = {'mode': 'observe', 'conf': conf, 'old': old, 'port': port, 'prev': prev, 'app': app,
                      'sha': release, 'image': image, 'mount': mount, 'change': change, 'observation_lock': observation_lock,
                      'docker': docker, 'json': json, 'hashlib': hashlib, 'Path': Path,
                      'sp': Mock(check_output=health, CalledProcessError=subprocess.CalledProcessError),
                      'sys': Mock(), 'source_ref': Mock(), 'observed': Mock(return_value=1_800_000_000),
                      'window': lambda stamp: 20832, 'env': {'CATALOG_CHINA_LOCAL_MANIFEST_SHA256': digest},
                      'prior': {'generationId': 'gen_china_123_1', 'source': {'sourceObservedAt': '2026-12-28T17:02:09.647Z'},
                                'runtimeSha': '4' * 40, 'rows': 2}}
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                exec(compile(ast.Module(body=[*RECHECK, OBSERVE], type_ignores=[]), str(SCRIPT), 'exec'), values)
            return json.loads(output.getvalue())

    def test_stable_snapshot_reports_health_and_exact_mount(self):
        report = self.run_probe()
        self.assertTrue(report['webHealthy'])
        self.assertEqual(report['generationId'], 'gen_china_123_1')
        self.assertEqual(report['rows'], 2)
        self.assertFalse(self.run_probe(fail_health=True)['webHealthy'])

    def test_same_web_release_cannot_attest_a_changed_mount(self):
        for changed in ('proxy', 'mount', 'manifest'):
            with self.subTest(changed=changed):
                with self.assertRaisesRegex(ValueError, 'china_observed_mount_changed'):
                    self.run_probe(change_during_health=changed)

    def test_busy_publication_lock_cannot_attest_old_mount(self):
        with self.assertRaises(BlockingIOError):
            self.run_probe(lock_busy=True)

    def test_probe_never_creates_the_lock_and_shares_it_only_with_readers(self):
        lock_code = next(node for node in TREE.body if isinstance(node, ast.FunctionDef)
                         and node.name == 'observation_lock')
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / 'existing.lock'
            values = {'os': os, 'stat': stat, 'fcntl': fcntl, 'CHANGE_LOCK': path}
            exec(compile(ast.Module(body=[lock_code], type_ignores=[]), str(SCRIPT), 'exec'), values)
            open_for_observation = values['observation_lock']
            with self.assertRaises(FileNotFoundError):
                open_for_observation()
            self.assertFalse(path.exists())
            path.write_text('unchanged')
            with open_for_observation(), open_for_observation():
                self.assertEqual(path.read_text(), 'unchanged')
            with path.open('r+b') as writer:
                fcntl.flock(writer, fcntl.LOCK_EX | fcntl.LOCK_NB)
                with self.assertRaises(BlockingIOError):
                    open_for_observation()
            self.assertEqual(path.read_text(), 'unchanged')


if __name__ == '__main__':
    unittest.main()

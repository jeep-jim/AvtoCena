import contextlib
import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'scripts/regcloud-resource-snapshot-post98-20261203.py'
spec = importlib.util.spec_from_file_location('post98_resources', SOURCE)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
RUNTIME, CALCULATION, CID = 'a' * 40, 'b' * 64, 'c' * 64


def row():
    return {'id': CID, 'imageId': 'sha256:' + 'd' * 64, 'runtimeSha': RUNTIME, 'running': True,
            'pid': 123, 'startedAt': '2026-12-03T03:00:00.000000000Z', 'paused': False,
            'restarting': False, 'dead': False, 'restartCount': 0, 'oomKilled': False, 'loopbackTcpPorts': [3000]}


def health():
    return {'port': 3000, 'status': 200, 'ok': True, 'releaseSha': RUNTIME, 'calculationVersion': CALCULATION}


class Post98ResourceTests(unittest.TestCase):
    def test_unbound_preparation_refuses_before_any_host_access_and_cli_is_safe(self):
        with patch.object(m, 'EXPECTED_RUNTIME', 'UNBOUND_TEST_RUNTIME'), \
                patch.object(m.os, 'open', side_effect=AssertionError('no host reads')):
            with self.assertRaisesRegex(RuntimeError, '^post98_resources_binding$'):
                m.observe()
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder, 'unbound.py')
            source.write_text(SOURCE.read_text().replace("EXPECTED_RUNTIME = '" + m.EXPECTED_RUNTIME + "'",
                                                        "EXPECTED_RUNTIME = 'UNBOUND_TEST_RUNTIME'"))
            result = subprocess.run([sys.executable, '-I', '-B', str(source)], capture_output=True, timeout=5)
        self.assertEqual(result.returncode, 1)
        report = json.loads(result.stdout)
        self.assertEqual(report['error'], 'post98_resources_binding')
        self.assertEqual(report['phase'], 'binding')
        self.assertEqual(result.stderr, b'')

    def test_bounded_reader_rejects_symlink_nonregular_and_oversized_files(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder, 'data'); target.write_bytes(b'numeric')
            self.assertEqual(m.bounded(target, 7), b'numeric')
            with self.assertRaisesRegex(RuntimeError, 'file_shape'):
                m.bounded(target, 6)
            link = Path(folder, 'link'); link.symlink_to(target)
            with self.assertRaises(OSError):
                m.bounded(link)
            fifo = Path(folder, 'fifo'); os.mkfifo(fifo)
            with self.assertRaisesRegex(RuntimeError, 'file_shape'):
                m.bounded(fifo)

    def test_command_stream_and_deadline_caps_kill_only_the_owned_child(self):
        result = m.command([sys.executable, '-I', '-B', '-c',
                            'import os,json;print(json.dumps(dict(os.environ)))'])
        self.assertEqual(json.loads(result), {'PATH': '/usr/bin:/bin', 'LANG': 'C', 'LC_CTYPE': 'C.UTF-8'})
        with self.assertRaisesRegex(RuntimeError, '^post98_resources_command_size$'):
            m.command([sys.executable, '-c', 'print("x"*1000)'], limit=32)
        with self.assertRaisesRegex(RuntimeError, '^post98_resources_command_deadline$'):
            m.command([sys.executable, '-c', 'import time;time.sleep(20)'], seconds=0.03)
        with self.assertRaisesRegex(RuntimeError, '^post98_resources_command$'):
            m.command([sys.executable, '-c', 'import sys;sys.stderr.write("private-secret");sys.exit(1)'])

    def test_cpu_uses_delta_excluding_guest_and_labels_regression_or_no_progress(self):
        first = dict.fromkeys(m.CPU_KEYS, 10)
        second = dict(first, user=30, idle=70, iowait=30)
        value = m.cpu_delta(first, second, 1017)
        self.assertEqual(value['elapsedMs'], 1017)
        self.assertEqual(value['busyPercentExcludingIowait'], 20)
        self.assertEqual(value['iowaitPercent'], 20)
        self.assertEqual(m.cpu_delta(first, first, 1000), {'status': 'insufficient_delta', 'elapsedMs': 1000})
        self.assertEqual(m.cpu_delta(first, dict(first, idle=9), 1000)['status'], 'counter_regressed')
        with patch.object(m, 'bounded', return_value=b'cpu 1 2 3 4 5 6 7 8 999 888\ncpu0 0\n'):
            self.assertEqual(list(m.cpu_counters().values()), list(range(1, 9)))
        for invalid in [True, 0, -1]:
            with self.assertRaises(RuntimeError):
                m.cpu_delta(first, second, invalid)
        with self.assertRaises(RuntimeError):
            m.cpu_delta(dict.fromkeys(m.CPU_KEYS, 0), dict.fromkeys(m.CPU_KEYS, m.MAX_INTEGER), 1000)

    def test_fixed_filesystems_preserve_shared_device_identity_without_summing(self):
        fake = types.SimpleNamespace(f_blocks=100, f_frsize=4096, f_bavail=20, f_bfree=25,
                                     f_files=1000, f_ffree=300, f_favail=299)
        with patch.object(m.os, 'statvfs', return_value=fake) as calls, \
                patch.object(m.os, 'stat', return_value=types.SimpleNamespace(st_dev=42)):
            result = m.filesystems()
        self.assertEqual(set(result), set(m.ROOTS))
        self.assertEqual(calls.call_count, 6)
        self.assertTrue(all(value['deviceId'] == 42 and value['availableBytes'] == 20 * 4096 for value in result.values()))
        self.assertEqual(result['root']['availableInodes'], 299)
        self.assertFalse(any(key in result for key in ('total', 'sum', 'path')))
        with patch.object(m.os, 'statvfs', side_effect=FileNotFoundError('private path')):
            self.assertTrue(all(value == {'status': 'unavailable'} for value in m.filesystems().values()))

    def test_selected_docker_metadata_never_requests_environment_commands_or_names(self):
        raw = dict(row(), ports={'3000/tcp': [{'HostIp': '127.0.0.1', 'HostPort': '3000'}]},
                   Config={'Env': ['private-token']}, Name='private-name')
        with patch.object(m, 'command', return_value=json.dumps(raw).encode()) as call:
            result = m.containers([CID])
        self.assertEqual(result, [row()])
        self.assertEqual(call.call_args.args[0], ['/usr/bin/docker', 'inspect', '--format', m.INSPECT_FORMAT, CID])
        for forbidden in ('.Config.Env', '.Config.Cmd', '.Name', '.Mounts', '.Args', '.HostConfig.Binds'):
            self.assertNotIn(forbidden, m.INSPECT_FORMAT)
        self.assertIn('.NetworkSettings.Ports', m.INSPECT_FORMAT)
        self.assertNotIn('.HostConfig.PortBindings', m.INSPECT_FORMAT)
        self.assertNotIn('private', json.dumps(result))
        with patch.object(m, 'command', return_value=('\n'.join(f'{value:064x}' for value in range(129))).encode()):
            with self.assertRaisesRegex(RuntimeError, 'containers'):
                m.identities()

    def test_serving_requires_effective_tcp_ipv4_loopback_binding(self):
        real_containers = m.containers
        cases = [('3000/udp', '127.0.0.1', False), ('3000/tcp', '192.0.2.123', False),
                 ('3000/tcp', '::', False), ('3000/tcp', '', False),
                 ('3000/tcp', '127.0.0.1', True), ('3000/tcp', '0.0.0.0', True)]
        for endpoint, address, allowed in cases:
            with self.subTest(endpoint=endpoint, address=address), self.observation_context() as context, \
                    patch.object(m.subprocess, 'Popen', side_effect=AssertionError('no real command')), \
                    patch.object(m.http.client, 'HTTPConnection', side_effect=AssertionError('no network')), \
                    patch.object(m, 'containers', wraps=real_containers), \
                    patch.object(m, 'command', return_value=json.dumps(dict(row(), ports={
                        endpoint: [{'HostIp': address, 'HostPort': '3000'}]})).encode()) as command:
                if allowed:
                    result = m.observe()
                    self.assertEqual(result['servingContainerId'], CID)
                    self.assertEqual(context['health_calls'].call_count, 2)
                    self.assertNotIn('loopbackTcpPorts', json.dumps(result))
                    self.assertNotIn('HostIp', json.dumps(result))
                else:
                    with self.assertRaisesRegex(RuntimeError, '^post98_resources_serving$'):
                        m.observe()
                    self.assertEqual(context['health_calls'].call_count, 1)
                    self.assertEqual(context['cpu'].call_count, 0)
                self.assertTrue(all(call.args[0][:3] == ['/usr/bin/docker', 'inspect', '--format']
                                    for call in command.call_args_list))

    def test_health_only_calls_fixed_local_get_and_wrong_runtime_stops_before_metrics(self):
        request = []
        class Connection:
            def __init__(self, host, port, timeout):
                request.append((host, port, timeout))
            def request(self, method, target, headers):
                request.append((method, target, headers))
            def getresponse(self):
                return types.SimpleNamespace(status=200, read=lambda limit: json.dumps({
                    'ok': True, 'releaseSha': 'e' * 40, 'calculationVersion': CALCULATION}).encode())
            def close(self):
                request.append('closed')
        with self.observation_context() as context, patch.object(m.http.client, 'HTTPConnection', Connection), \
                patch.object(m, 'health', wraps=context['original_health']), \
                patch.object(m, 'identities', side_effect=AssertionError('no Docker after wrong health')):
            with self.assertRaisesRegex(RuntimeError, 'runtime'):
                m.observe()
        self.assertEqual(request[0], ('127.0.0.1', 3000, 12))
        self.assertEqual(request[1][0:2], ('GET', '/api/health'))
        self.assertEqual(request[-1], 'closed')
        self.assertEqual(len(request), 3)

    @contextlib.contextmanager
    def observation_context(self):
        with tempfile.TemporaryDirectory() as folder, contextlib.ExitStack() as stack:
            lock = Path(folder, 'lock'); lock.write_bytes(b'')
            original_health = m.health
            def add(name, **kwargs):
                return stack.enter_context(patch.object(m, name, **kwargs))
            add('EXPECTED_RUNTIME', new=RUNTIME); add('EXPECTED_CALCULATION', new=CALCULATION)
            add('LOCK', new=lock); stack.enter_context(patch.object(m.sys, 'argv', ['collector']))
            add('bounded', return_value=b'proxy_pass http://127.0.0.1:3000;\n')
            health_calls = add('health', return_value=health())
            add('identities', return_value=[CID]); add('containers', return_value=[row()])
            cpu = add('cpu_counters', side_effect=[dict.fromkeys(m.CPU_KEYS, 10), dict.fromkeys(m.CPU_KEYS, 20)])
            sleep = stack.enter_context(patch.object(m.time, 'sleep'))
            stack.enter_context(patch.object(m.time, 'monotonic', side_effect=[10, 11.002]))
            add('memory', return_value={key: 1024 for key in m.MEMORY_KEYS})
            add('filesystems', return_value={key: {'status': 'unavailable'} for key in m.ROOTS})
            add('cgroup', return_value={'status': 'unavailable'})
            add('init_process_memory', return_value={'status': 'unavailable'})
            add('pressure', return_value={'status': 'unavailable'})
            add('sampler', return_value={'status': 'missing'})
            yield {'lock': lock, 'health_calls': health_calls, 'cpu': cpu, 'sleep': sleep, 'original_health': original_health}

    def test_snapshot_keeps_lock_and_exact_health_before_after_without_writes(self):
        with self.observation_context() as context:
            def checked_health(_):
                fd = os.open(context['lock'], os.O_RDONLY)
                try:
                    with self.assertRaises(BlockingIOError):
                        m.fcntl.flock(fd, m.fcntl.LOCK_EX | m.fcntl.LOCK_NB)
                finally:
                    os.close(fd)
                return health()
            context['health_calls'].side_effect = checked_health
            result = m.observe()
            self.assertEqual(context['health_calls'].call_count, 2)
            self.assertEqual(context['cpu'].call_count, 2)
            context['sleep'].assert_called_once_with(1)
            fd = os.open(context['lock'], os.O_RDONLY)
            try:
                m.fcntl.flock(fd, m.fcntl.LOCK_EX | m.fcntl.LOCK_NB)
            finally:
                os.close(fd)
        self.assertEqual(result['status'], 'observed')
        self.assertEqual(result['cpu']['elapsedMs'], 1002)
        self.assertEqual((result['mutations'], result['providerRequests'], result['healthRequests']), (0, 0, 2))
        self.assertEqual(result['containers'][0]['initProcessMemory'], {'status': 'unavailable'})

    def test_lock_busy_and_changed_container_or_health_never_return_observed(self):
        with self.observation_context() as context:
            fd = os.open(context['lock'], os.O_RDONLY)
            try:
                m.fcntl.flock(fd, m.fcntl.LOCK_EX | m.fcntl.LOCK_NB)
                with self.assertRaisesRegex(RuntimeError, 'lock_busy'):
                    m.observe()
                self.assertEqual(context['health_calls'].call_count, 0)
            finally:
                os.close(fd)
        with self.observation_context(), patch.object(m, 'containers', side_effect=[[row()], [dict(row(), pid=456)]]):
            with self.assertRaisesRegex(RuntimeError, 'containers_changed'):
                m.observe()
        with self.observation_context() as context:
            context['health_calls'].side_effect = [health(), dict(health(), releaseSha='e' * 40)]
            with self.assertRaisesRegex(RuntimeError, 'ingress_changed'):
                m.observe()

    def test_cgroup_is_container_scoped_and_missing_fields_remain_nullable(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder); directory = root / ('docker-' + CID + '.scope'); directory.mkdir()
            files = {'memory.current': '1000', 'memory.swap.current': '0', 'memory.max': 'max',
                     'memory.stat': 'anon 500\nfile 400\nprivate_extra 123\n', 'memory.events': 'oom 2\noom_kill 1\n',
                     'cpu.max': 'max 100000', 'cpu.stat': 'usage_usec 800\nnr_throttled 3\n',
                     'pids.current': '4', 'pids.max': '99', 'pids.events': 'max 0'}
            for name, content in files.items():
                (directory / name).write_text(content)
            original = m.bounded
            binding = ('0::/docker-' + CID + '.scope\n').encode()
            def read(path, limit=65536):
                return binding if str(path) == '/proc/123/cgroup' else original(path, limit)
            with patch.object(m, 'CGROUP_ROOT', root), patch.object(m, 'bounded', side_effect=read):
                result = m.cgroup(row())
            self.assertEqual(result['memory']['currentBytes'], 1000)
            self.assertEqual(result['memory']['maxBytes'], {'value': None, 'unlimited': True})
            self.assertIsNone(result['memory']['statBytes']['kernel'])
            self.assertEqual(result['memory']['events']['oom_kill'], 1)
            self.assertEqual(result['cpu']['stat']['nr_throttled'], 3)
            self.assertEqual(result['pressure']['cpu'], {'status': 'unavailable'})
            self.assertNotIn('private_extra', json.dumps(result))
            with patch.object(m, 'CGROUP_ROOT', root), patch.object(m, 'bounded', return_value=b'0::/\n') as read:
                self.assertEqual(m.cgroup(row()), {'status': 'unverified_scope'})
                self.assertEqual(read.call_count, 1)
            with patch.object(m, 'CGROUP_ROOT', root), patch.object(m, 'bounded', return_value=b'0::/../../secret\n'):
                with self.assertRaisesRegex(RuntimeError, 'cgroup_path'):
                    m.cgroup_path(123)
            with patch.object(m, 'cgroup_path', side_effect=[(binding, directory), (b'changed', directory)]):
                with self.assertRaisesRegex(RuntimeError, 'cgroup_changed'):
                    m.cgroup(row())

    def test_process_rss_is_init_only_and_rollup_failure_uses_vmrss_without_inventing_pss(self):
        status = b'Name:\tprivate-process\nVmRSS: 20 kB\nVmSwap: 2 kB\n'
        rollup = b'Rss: 19 kB\nPss: 15 kB\nPrivate_Dirty: 10 kB\nSwap: 1 kB\n'
        with patch.object(m, 'bounded', side_effect=[status, rollup]) as reads:
            value = m.init_process_memory(row())
        self.assertEqual([str(call.args[0]) for call in reads.call_args_list], ['/proc/123/status', '/proc/123/smaps_rollup'])
        self.assertEqual(value['scope'], 'container_init_process_only')
        self.assertEqual(value['rssSource'], 'proc-smaps-rollup')
        self.assertEqual(value['rssBytes'], 19 * 1024)
        self.assertNotIn('private-process', json.dumps(value))
        with patch.object(m, 'bounded', side_effect=[status, PermissionError('private path')]):
            fallback = m.init_process_memory(row())
        self.assertEqual(fallback['rssBytes'], 20 * 1024)
        self.assertEqual(fallback['rssSource'], 'proc-status-vmrss')
        self.assertIsNone(fallback['pssBytes'])
        self.assertEqual(m.init_process_memory(dict(row(), running=False)), {'status': 'not_running'})

    def test_psi_and_saved_sampler_are_numeric_signals_not_monitoring_history(self):
        with patch.object(m, 'bounded', return_value=b'some avg10=0.10 avg60=1.20 avg300=2.30 total=400\n'):
            pressure = m.pressure('fixed-placeholder')
        self.assertEqual(pressure['some']['totalUsec'], 400)
        self.assertIsNone(pressure['full'])
        with patch.object(m, 'bounded', return_value=b'some avg10=NaN avg60=0 avg300=0 total=1\n'):
            self.assertEqual(m.pressure('fixed-placeholder'), {'status': 'unavailable'})
        sample = {'version': 1, 'sampledAt': 1000, 'cpu': {'usedPercent': 0.4, 'cores': 4},
                  'memory': {'total': 10, 'used': 6, 'available': 4},
                  'disk': {'total': 100, 'used': 60, 'available': 40}, 'private': 'do-not-export'}
        with patch.object(m, 'bounded', return_value=json.dumps(sample).encode()):
            result = m.sampler(86401000)
            self.assertEqual(m.sampler(999), {'status': 'unavailable'})
        self.assertEqual(result['ageMs'], 86400000)
        self.assertNotIn('private', json.dumps(result))
        with patch.object(m, 'bounded', side_effect=FileNotFoundError):
            self.assertEqual(m.sampler(1000), {'status': 'missing'})


if __name__ == '__main__':
    unittest.main()

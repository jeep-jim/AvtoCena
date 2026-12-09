import importlib.util
import contextlib
import copy
import hashlib
import json
import os
from pathlib import Path
import tempfile
import time
import sys
import unittest
from unittest.mock import patch

path = Path(__file__).resolve().parents[1] / 'scripts/catalog-next/japan-drive-constant-probe-host-contract.py'
spec = importlib.util.spec_from_file_location('probe_contract', path)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


def frame(**changes):
    return json.dumps({'version': 1, 'id': 1, 'method': m.METHOD, 'params': {}, **changes}).encode()


def container():
    return {'id': 'a' * 64, 'image': m.ACCEPTED_IMAGE, 'running': True, 'privileged': False,
            'ports': {'3000/tcp': [{'HostIp': '127.0.0.1', 'HostPort': '3001'}]}, 'revision': m.ACCEPTED_RUNTIME,
            'source': 'https://github.com/jeep-jim/AvtoCena', 'application': 'web',
            'mountDestinations': ['/app/data', '/app/catalog-korea', None]}


def runtime_result():
    return {'version': 1, 'kind': 'japan-drive-constant-capability-runtime-v1', 'runtimeSha': m.ACCEPTED_RUNTIME,
            'querySha256': m.QUERY_SHA256, 'startedAt': '2026-12-09T12:00:00.000Z', 'finishedAt': '2026-12-09T12:00:01.000Z',
            'completed': True, 'passed': True, 'status': 'verified', 'reason': None,
            'checks': dict.fromkeys(['s', 'm', 'u', 'h', 'b', 'q', 'l', 'c', 'lm', 'lz', 'ps', 'pk', 'di'], True), 'syntheticRows': 3,
            'physicalTableReferences': 0, 'sourceRowsRead': 0, 'sourceCacheReads': 0, 'otherStorageWrites': 0, 'localFileWrites': 0,
            'sharedPersistentUsage': True, 'sharedInstalledProcessCooldown': False, 'sharedInstalledProcessQueue': False,
            'counters': {'providerRequests': 1, 'storageGetRequests': 3, 'storagePutRequests': 1, 'storageResponseBytes': 3000, 'storageResponseBytesExact': True,
                         'usageReservationCalls': 1, 'usageCasAttempts': 1, 'usageCasConfirmed': 1,
                         'providerBodyBytesRead': 180, 'providerBodyBytesExact': True, 'providerHttpStatus': 200,
                         'blockedIoAttempts': 0, 'seedConfigReads': 0, 'blockedFilesystemAttempts': 0}}


class HostFixture:
    def __init__(self):
        self.events, self.held = [], False
        self.row = container()
        self.answer = runtime_result()
        self.error_at = None
        self.after_changed = False

    @contextlib.contextmanager
    def lock(self):
        self.events.append('lock')
        if self.error_at == 'lock':
            raise m.ProbeRefused('runtime_lock')
        self.held = True
        try:
            yield
        finally:
            self.events.append('unlock')
            self.held = False

    def ingress(self):
        assert self.held
        self.events.append('ingress')
        return b'proxy_pass http://127.0.0.1:3001;\n' if self.error_at != 'ingress' else b'proxy_pass http://unbound;'

    def active_container(self, port, deadline):
        assert self.held and port == 3001
        self.events.append('container')
        return copy.deepcopy(self.row)

    def container(self, identity, port, deadline):
        assert self.held and identity == 'a' * 64 and port == 3001
        self.events.append('container')
        value = copy.deepcopy(self.row)
        if self.after_changed:
            value['image'] = 'sha256:' + '0' * 64
        return value

    def health(self, port, deadline):
        assert self.held and port == 3001
        self.events.append('health')
        if self.error_at == 'health':
            raise m.ProbeRefused('runtime_health')

    def execute(self, identity, program, peer, deadline):
        assert self.held and self.events[-1] == 'health' and peer == '8.8.8.8'
        self.events.append('execute')
        if self.error_at == 'execute':
            raise RuntimeError('PRIVATE_HOST_ERROR')
        raw = m.encoded(self.answer)
        return (0 if self.answer.get('completed') else 1), raw


def adapter(fixture):
    program = b'// synthetic reviewed program'
    class OfflineAdapter(m.FixedHostAdapter):
        def run(self, peer):
            assert isinstance(self.io, HostFixture)
            with patch.object(m, 'EXECUTION_ENABLED', True):
                return super().run(peer)
    with patch.object(m, 'EXPECTED_PROGRAM_SHA256', hashlib.sha256(program).hexdigest()):
        return OfflineAdapter(program, hashlib.sha256(program).hexdigest(), io=fixture)


class HostContractTest(unittest.TestCase):
    def test_actual_sshd_peer_only(self):
        # Synthetic protocol fixtures; none of these addresses are contacted.
        self.assertEqual(m.ssh_peer({'SSH_CONNECTION': '8.8.8.8 50000 151.248.113.177 22'}), '8.8.8.8')
        self.assertEqual(m.ssh_peer({'SSH_CONNECTION': '2606:4700:4700::1111 50000 151.248.113.177 22'}), '2606:4700:4700::1111')
        with self.assertRaises(m.ProbeRefused):
            m.ssh_peer({'AJES_DIAG_IP': '8.8.8.8'})

    def test_missing_private_reserved_and_forged_chains_refuse(self):
        for value in ['', '8.8.8.8', '1.2.3.4,8.8.8.8 50000 151.248.113.177 22',
                      '8.8.8.8 0 151.248.113.177 22', '8.8.8.8 65536 151.248.113.177 22',
                      '8.8.8.8 50000 151.248.113.177 22\n']:
            with self.assertRaises(m.ProbeRefused):
                m.ssh_peer({'SSH_CONNECTION': value})
        for address in ['127.0.0.1', '10.1.2.3', '192.0.2.1', '100.64.0.1', '224.0.0.1', '::1', 'fc00::1', 'fe80::1']:
            with self.assertRaises(m.ProbeRefused):
                m.ssh_peer({'SSH_CONNECTION': address + ' 50000 151.248.113.177 22'})

    def test_protocol_never_accepts_caller_ip_sql_endpoint_or_shell(self):
        self.assertEqual(m.fixed_frame(frame())['method'], m.METHOD)
        for params in [{'ip': '8.8.8.8'}, {'sql': 'select 1'}, {'endpoint': 'http://example.invalid'},
                       {'container': 'other'}, {'command': 'sh'}, {'table': 'stats'}]:
            with self.assertRaises(m.ProbeRefused):
                m.fixed_frame(frame(params=params))
        for change in [{'version': True}, {'id': True}, {'method': 'run'}, {'extra': True}]:
            with self.assertRaises(m.ProbeRefused):
                m.fixed_frame(frame(**change))

    def test_ambiguous_oversize_or_malformed_frame_refuses(self):
        for raw in [b'x' * 1025, b'\xff', b'{}', b'[]',
                    b'{"version":1,"id":1,"method":"x","params":{},"params":{}}']:
            with self.assertRaises(m.ProbeRefused):
                m.fixed_frame(raw)

    def test_execution_disabled_and_attempt_not_reused(self):
        p = m.FixedProbeProtocol({'SSH_CONNECTION': '8.8.8.8 50000 151.248.113.177 22'})
        with patch.object(m, 'EXECUTION_ENABLED', False):
            with self.assertRaisesRegex(m.ProbeRefused, '^execution_disabled$'):
                p.accept(frame())
        with self.assertRaisesRegex(m.ProbeRefused, '^already_attempted$'):
            p.accept(frame())
        self.assertEqual(p.accept(frame(id=2, method='close')), {'closed': True, 'providerRequests': 0})
        with self.assertRaisesRegex(m.ProbeRefused, '^closed$'):
            p.accept(frame())

    def test_known_refusal_stop_has_no_peer_rotation_or_clock_guess(self):
        self.assertTrue(m.known_refusal_blocks(100, 101))
        self.assertFalse(m.known_refusal_blocks(100, 100))
        self.assertFalse(m.known_refusal_blocks(100, None))
        with self.assertRaises(m.ProbeRefused):
            m.known_refusal_blocks(100, 'later')

    def test_enabled_protocol_passes_only_the_sshd_peer_to_one_fixed_operation(self):
        io = HostFixture()
        p = m.FixedProbeProtocol({'SSH_CONNECTION': '8.8.8.8 50000 151.248.113.177 22'}, host=adapter(io))
        with patch.object(m, 'EXECUTION_ENABLED', True):
            result = p.accept(frame())
            self.assertTrue(result['completed'])
            self.assertEqual(result['providerRequests'], 1)
            with self.assertRaisesRegex(m.ProbeRefused, '^already_attempted$'):
                p.accept(frame())
            self.assertEqual(p.accept(frame(id=2, method='close')), {'closed': True, 'providerRequests': 1})
        self.assertEqual(io.events.count('execute'), 1)

    def test_cdd_image_and_receipt_are_concrete_but_execution_remains_dormant(self):
        self.assertEqual(m.ACCEPTED_RUNTIME, 'cddbf8b56612f71b4a18f55417adde16704109ad')
        self.assertEqual(m.ACCEPTED_IMAGE, 'sha256:97c51cdbbb1543d18f05f8ab7ac36dbc772d653b73c28ef27600b773b6793693')
        self.assertIs(type(m.EXECUTION_ENABLED), bool)
        self.assertNotIn('Config.Env', m.INSPECT_FORMAT)
        io = HostFixture(); program = b'// disabled'
        with patch.object(m, 'EXECUTION_ENABLED', False), patch.object(m, 'EXPECTED_PROGRAM_SHA256', hashlib.sha256(program).hexdigest()):
            result = m.FixedHostAdapter(program, hashlib.sha256(program).hexdigest(), io=io).run('8.8.8.8')
        self.assertEqual(result['errorCode'], 'execution_disabled')
        self.assertEqual(io.events, [])

    def test_actual_exclusive_flock_refuses_contention_and_symlinks_without_creating_a_lock(self):
        with tempfile.TemporaryDirectory() as directory:
            lock = Path(directory) / 'lock'
            lock.write_bytes(b'')
            lock.chmod(0o600)
            original = m.os.fstat
            # CI's temporary file is runner-owned; the production uid0 predicate
            # stays unchanged. The actual open/O_NOFOLLOW/flock calls run here.
            def root_stat(fd):
                info = original(fd)
                return type('LockStat', (), dict(st_mode=info.st_mode, st_uid=0, st_nlink=info.st_nlink))()
            with patch.object(m.os, 'fstat', side_effect=root_stat):
                with m.existing_lock(lock):
                    with self.assertRaisesRegex(m.ProbeRefused, '^runtime_lock$'):
                        with m.existing_lock(lock):
                            self.fail('second lock admitted')
                alias = Path(directory) / 'alias'
                alias.symlink_to(lock)
                with self.assertRaises(m.ProbeRefused):
                    with m.existing_lock(alias):
                        self.fail('symlink admitted')
            missing = Path(directory) / 'missing'
            with self.assertRaises(m.ProbeRefused):
                with m.existing_lock(missing):
                    self.fail('missing lock created')
            self.assertFalse(missing.exists())

    def test_binding_and_health_are_verified_under_lock_before_and_after_one_node_process(self):
        f = HostFixture()
        result = adapter(f).run('8.8.8.8')
        self.assertTrue(result['completed'])
        self.assertEqual(result['providerRequests'], 1)
        self.assertTrue(result['usageWritesMayHaveOccurred'])
        self.assertTrue(result['bindingVerifiedBefore'] and result['bindingVerifiedAfter'])
        self.assertEqual(f.events, ['lock', 'ingress', 'container', 'health', 'execute', 'ingress', 'container', 'health', 'unlock'])
        self.assertNotIn('8.8.8.8', json.dumps(result))
        self.assertNotIn('a' * 64, json.dumps(result))

    def test_wrong_ingress_image_runtime_health_or_code_mount_stops_before_node(self):
        for mutate in [lambda f: setattr(f, 'error_at', 'lock'), lambda f: setattr(f, 'error_at', 'ingress'),
                       lambda f: setattr(f, 'error_at', 'health'), lambda f: f.row.update(image='sha256:' + '0' * 64),
                       lambda f: f.row.update(revision='69cdca83705f61b76d8a11062b68b2cba996a710'),
                       lambda f: f.row.update(privileged=True), lambda f: f.row.update(running=False),
                       lambda f: f.row.update(mountDestinations=['/app/node_modules', None]),
                       lambda f: f.row.update(mountDestinations=['/app', None])]:
            f = HostFixture(); mutate(f)
            result = adapter(f).run('8.8.8.8')
            self.assertFalse(result['completed'])
            self.assertNotIn('execute', f.events)
            self.assertFalse(result['nodeStarted'])
            self.assertEqual(result['providerRequests'], 0)
            self.assertFalse(result['usageWritesMayHaveOccurred'])

    def test_changed_binding_after_execution_retains_real_attempt_and_usage(self):
        f = HostFixture(); f.after_changed = True
        result = adapter(f).run('8.8.8.8')
        self.assertFalse(result['completed'])
        self.assertEqual(result['errorCode'], 'runtime_binding')
        self.assertTrue(result['nodeStarted'] and result['nodeExited'])
        self.assertEqual(result['providerRequests'], 1)
        self.assertTrue(result['usageWritesMayHaveOccurred'])

    def test_unknown_process_failure_does_not_invent_zero_attempts_or_echo_private_error(self):
        f = HostFixture(); f.error_at = 'execute'
        result = adapter(f).run('8.8.8.8')
        self.assertFalse(result['completed'])
        self.assertIsNone(result['providerRequests'])
        self.assertTrue(result['usageWritesMayHaveOccurred'])
        self.assertNotIn('PRIVATE', json.dumps(result))

    def test_known_active_refusal_stops_before_host_or_configuration_read(self):
        f = HostFixture()
        with patch.object(m, 'KNOWN_REFUSED_UNTIL_MS', 9999999999999):
            result = adapter(f).run('8.8.8.8')
        self.assertEqual(result['errorCode'], 'known_refusal')
        self.assertEqual(f.events, [])
        self.assertEqual(result['providerRequests'], 0)

    def test_node_result_rejects_private_fields_false_write_claims_and_malformed_time(self):
        for mutate in [lambda r: r.update(raw='PRIVATE'), lambda r: r['checks'].update(sql='PRIVATE'),
                       lambda r: r['counters'].update(usageCasConfirmed=0), lambda r: r.update(sourceCacheReads=1),
                       lambda r: r.update(startedAt='2026-99-09T12:00:00.000Z')]:
            value = runtime_result(); mutate(value)
            with self.assertRaises(m.ProbeRefused):
                m.runtime_report(m.encoded(value))
        with self.assertRaises(m.ProbeRefused):
            m.runtime_report(b'{}' * 8193)

    def test_program_mutation_and_repeat_are_refused(self):
        with self.assertRaisesRegex(m.ProbeRefused, '^program_binding$'):
            m.FixedHostAdapter(b'changed', '0' * 64, io=HostFixture())
        f = HostFixture(); host = adapter(f)
        host.run('8.8.8.8')
        with self.assertRaisesRegex(m.ProbeRefused, '^already_attempted$'):
            host.run('8.8.8.8')

    def test_real_pipe_pump_preserves_stdin_and_bounds_output_without_echoing_child_errors(self):
        with patch.object(m, 'DOCKER', sys.executable):
            code, raw = m.bounded_command([sys.executable, '-c', 'import sys; data=sys.stdin.buffer.read(); sys.stdout.buffer.write(data)'],
                                         payload=b'fixed-pipe', deadline=time.monotonic() + 3)
            self.assertEqual((code, raw), (0, b'fixed-pipe'))
            with self.assertRaisesRegex(m.ProbeRefused, '^node_output$'):
                m.bounded_command([sys.executable, '-c', 'print("SYNTHETIC_PRIVATE"*1000)'],
                                  deadline=time.monotonic() + 3, max_stdout=32)
            with self.assertRaisesRegex(m.ProbeRefused, '^host_deadline$'):
                m.bounded_command([sys.executable, '-c', 'import time; time.sleep(5)'], deadline=time.monotonic() + 0.1)

    def test_docker_exec_contains_no_peer_or_native_credentials_in_arguments(self):
        captured = {}
        def command(args, **options):
            captured.update(args=args, **options)
            return 1, b'{}'
        with patch.object(m, 'bounded_command', side_effect=command):
            m.SystemHostIo().execute('a' * 64, b'// fixed public bundle', '8.8.8.8', time.monotonic() + 20)
        self.assertNotIn('8.8.8.8', ' '.join(captured['args']))
        self.assertNotIn('AJES_API_PASSWORD', ' '.join(captured['args']))
        self.assertIn(b'const __constantProbeSshPeer="8.8.8.8";', captured['payload'])
        self.assertIn('/usr/local/bin/node', captured['args'])
        self.assertIn('--no-addons', captured['args'])


if __name__ == '__main__':
    unittest.main()

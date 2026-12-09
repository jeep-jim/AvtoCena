import importlib.util
import contextlib
import errno
import copy
import hashlib
import json
import os
from pathlib import Path
import tempfile
import time
import sys
import subprocess
import unittest
from unittest.mock import patch

path = Path(__file__).resolve().parents[1] / 'scripts/catalog-next/japan-count-transport-host-contract.py'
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
    def step(method):
        return {'method': method, 'started': True, 'attempted': True, 'valid': True, 'reason': None, 'httpStatus': 200,
                'bodyBytesRead': 18, 'bodyBytesExact': True, 'requestLineBytes': 4560 if method == 'GET' else 61,
                'requestBodyBytes': 0 if method == 'GET' else m.FIXED_ENCODED_SQL_BYTES,
                'ordinaryTotal': 101, 'observedAt': '2026-12-09T12:00:01.000Z',
                'responseShape': {'classification': 'array', 'phase': None, 'code': None, 'rootKind': 'array', 'rowCount': 1, 'wireBytes': 18, 'decodedBytes': None},
                'objectError': None}
    return {'version': 1, 'kind': 'japan-count-transport-runtime-v1', 'runtimeSha': m.ACCEPTED_RUNTIME,
            'startedAt': '2026-12-09T12:00:00.000Z', 'finishedAt': '2026-12-09T12:00:02.000Z',
            'completed': True, 'passed': True, 'status': 'observed', 'reason': None,
            'query': {'querySha256': m.FIXED_QUERY, 'queryBytes': m.FIXED_QUERY_BYTES, 'encodedSqlParameterBytes': m.FIXED_ENCODED_SQL_BYTES},
            'endpointId': 'aj_endpoint_2', 'steps': [step('GET'), step('POST')], 'postTransportObserved': True, 'ordinaryTotalsEqual': True,
            'awdCountEstablished': False, 'productionCapabilityActivated': False, 'sourceRowsExported': 0, 'sourceCacheReads': 0,
            'sourceCacheWrites': 0, 'otherStorageWrites': 0, 'localFileWrites': 0, 'sharedPersistentUsage': True,
            'sharedInstalledProcessCooldown': False, 'sharedInstalledProcessQueue': False,
            'counters': {'providerRequests': 2, 'providerGetRequests': 1, 'providerPostRequests': 1,
                         'storageGetRequests': 6, 'storagePutRequests': 2, 'storageResponseBytes': 9000, 'storageResponseBytesExact': True,
                         'usageReservationCalls': 2, 'usageCasAttempts': 2, 'usageCasConfirmed': 2,
                         'blockedIoAttempts': 0, 'seedConfigReads': 0, 'blockedFilesystemAttempts': 0}}


def refused_result(method='GET'):
    value = runtime_result()
    value.update(completed=False, passed=False, status='refused', reason='request_timeout', postTransportObserved=False, ordinaryTotalsEqual=None)
    for index in range(0 if method == 'GET' else 1, 2):
        step = value['steps'][index]
        active = index == (0 if method == 'GET' else 1)
        step.update(started=active, attempted=active, valid=False, reason='request_timeout' if active else None,
                    httpStatus=None, bodyBytesRead=0, ordinaryTotal=None, observedAt=None,
                    requestLineBytes=step['requestLineBytes'] if active else None,
                    requestBodyBytes=m.FIXED_ENCODED_SQL_BYTES if active and index == 1 else 0,
                    responseShape={'classification': 'unobserved', 'phase': None, 'code': None, 'rootKind': None, 'rowCount': None, 'wireBytes': None, 'decodedBytes': None})
    if method == 'GET':
        value['counters'].update(providerRequests=1, providerPostRequests=0, storagePutRequests=1, usageReservationCalls=1, usageCasAttempts=1, usageCasConfirmed=1)
    return value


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
            raise m.RuntimeLockRefused('acquire', 'busy', errno.EWOULDBLOCK)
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
        p = m.FixedCountProtocol({'SSH_CONNECTION': '8.8.8.8 50000 151.248.113.177 22'})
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
        p = m.FixedCountProtocol({'SSH_CONNECTION': '8.8.8.8 50000 151.248.113.177 22'}, host=adapter(io))
        with patch.object(m, 'EXECUTION_ENABLED', True):
            result = p.accept(frame())
            self.assertTrue(result['completed'])
            self.assertEqual(result['providerRequests'], 2)
            with self.assertRaisesRegex(m.ProbeRefused, '^already_attempted$'):
                p.accept(frame())
            self.assertEqual(p.accept(frame(id=2, method='close')), {'closed': True, 'providerRequests': 2})
        self.assertEqual(io.events.count('execute'), 1)

    def test_d507_image_and_receipt_are_concrete_and_execution_gate_is_preserved(self):
        self.assertEqual(m.ACCEPTED_RUNTIME, 'd507e2cf1b5821d47497023e79150a45ea57a8af')
        self.assertEqual(m.ACCEPTED_IMAGE, 'sha256:0411b94124e3a2dc9eb6235d8670b96e56246c14e0359d92a83228fbb9657d46')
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
                    with self.assertRaisesRegex(m.RuntimeLockRefused, '^runtime_lock$') as failure:
                        with m.existing_lock(lock):
                            self.fail('second lock admitted')
                    self.assertEqual(failure.exception.detail, {'stage': 'acquire', 'reason': 'busy', 'errno': errno.EWOULDBLOCK})
                alias = Path(directory) / 'alias'
                alias.symlink_to(lock)
                with self.assertRaises(m.RuntimeLockRefused) as failure:
                    with m.existing_lock(alias):
                        self.fail('symlink admitted')
                self.assertEqual(failure.exception.detail, {'stage': 'open', 'reason': 'symlink', 'errno': errno.ELOOP})
            missing = Path(directory) / 'missing'
            with self.assertRaises(m.RuntimeLockRefused) as failure:
                with m.existing_lock(missing):
                    self.fail('missing lock created')
            self.assertEqual(failure.exception.detail, {'stage': 'open', 'reason': 'missing', 'errno': errno.ENOENT})
            self.assertFalse(missing.exists())

    def test_lock_metadata_admission_is_unchanged_and_failure_is_finite(self):
        for changes, reason in [({'st_mode': 0o040600}, 'not_regular'), ({'st_uid': 10}, 'not_root_owned'),
                                ({'st_nlink': 2}, 'not_single_link'), ({'st_mode': 0o100622}, 'writable_by_others')]:
            info = type('LockStat', (), dict(st_mode=0o100600, st_uid=0, st_nlink=1) | changes)()
            with self.subTest(reason=reason), patch.object(m.os, 'open', return_value=77) as opened, \
                 patch.object(m.os, 'fstat', return_value=info), patch.object(m.os, 'close') as closed, \
                 patch.object(m.fcntl, 'flock') as flock:
                with self.assertRaises(m.RuntimeLockRefused) as failure:
                    with m.existing_lock():
                        self.fail('unsafe metadata admitted')
                self.assertEqual(failure.exception.detail, {'stage': 'metadata', 'reason': reason, 'errno': None})
                opened.assert_called_once_with(m.LOCK, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
                closed.assert_called_once_with(77)
                flock.assert_not_called()

    def test_lock_os_errors_report_stage_and_number_without_private_messages(self):
        info = type('LockStat', (), dict(st_mode=0o100600, st_uid=0, st_nlink=1))()
        cases = [('open', errno.EACCES, 'permission_denied'), ('stat', errno.EIO, 'other_os_error'),
                 ('acquire', errno.EACCES, 'permission_denied'), ('acquire', errno.ENOSYS, 'unsupported'),
                 ('acquire', errno.ENOLCK, 'other_os_error'), ('held', errno.EIO, 'other_os_error')]
        for stage, number, reason in cases:
            error = OSError(number, 'SYNTHETIC_PRIVATE_PATH')
            with self.subTest(stage=stage, number=number), patch.object(m.os, 'open', return_value=77) as opened, \
                 patch.object(m.os, 'fstat', return_value=info) as stated, patch.object(m.os, 'close'), \
                 patch.object(m.fcntl, 'flock') as flock:
                if stage == 'open': opened.side_effect = error
                if stage == 'stat': stated.side_effect = error
                if stage == 'acquire': flock.side_effect = error
                with self.assertRaises(m.RuntimeLockRefused) as failure:
                    with m.existing_lock():
                        if stage == 'held': raise error
                        self.fail('failing lock admitted')
                self.assertEqual(failure.exception.detail, {'stage': stage, 'reason': reason, 'errno': number})
                self.assertNotIn('PRIVATE', json.dumps(failure.exception.detail))
                if stage in ['acquire', 'held']:
                    flock.assert_called_once_with(77, m.fcntl.LOCK_EX | m.fcntl.LOCK_NB)

    def test_lock_failure_is_metadata_only_before_node_and_js_python_schema_agree(self):
        f = HostFixture(); f.error_at = 'lock'
        report = adapter(f).run('8.8.8.8')
        self.assertEqual(report['guardStage'], 'lock')
        self.assertEqual(report['lockFailure'], {'stage': 'acquire', 'reason': 'busy', 'errno': errno.EWOULDBLOCK})
        self.assertFalse(report['nodeStarted'] or report['lockAcquired'])
        self.assertEqual(report['providerRequests'], 0)
        self.assertEqual(report['hostFileWrites'], 0)
        cases = []
        for stage, reasons in m.LOCK_FAILURE_REASONS.items():
            for reason in reasons:
                cases.append(({'stage': stage, 'reason': reason, 'errno': None if stage == 'metadata' else 5}, True))
        cases += [(None, True), ({'stage': 'open', 'reason': 'PRIVATE', 'errno': 5}, False),
                  ({'stage': 'PRIVATE', 'reason': 'other_os_error', 'errno': 5}, False),
                  ({'stage': ['open'], 'reason': 'missing', 'errno': 2}, False),
                  ({'stage': 'open', 'reason': ['missing'], 'errno': 2}, False),
                  ({'stage': 'metadata', 'reason': 'not_regular', 'errno': 2}, False),
                  ({'stage': 'open', 'reason': 'missing', 'errno': True}, False),
                  ({'stage': 'open', 'reason': 'missing', 'errno': 4096}, False),
                  ({'stage': 'open', 'reason': 'missing', 'errno': 2, 'path': 'PRIVATE'}, False)]
        values = []
        for detail, expected in cases:
            try:
                m.checked_lock_failure(detail)
                accepted = True
            except m.ProbeRefused:
                accepted = False
            self.assertEqual(accepted, expected)
            values.append(dict(report, lockFailure=detail))
        script = """
import fs from 'node:fs';
const {boundFixedHostReport}=await import(process.argv[1]);
const values=JSON.parse(fs.readFileSync(0,'utf8'));
process.stdout.write(JSON.stringify(values.map(value=>{try{boundFixedHostReport(value,value.programSha256);return true;}catch{return false;}})));
"""
        source = (Path(__file__).resolve().parents[1] / 'scripts/catalog-next/japan-count-transport.mjs').as_uri()
        result = subprocess.run(['node', '--input-type=module', '-e', script, source], input=json.dumps(values),
                                text=True, capture_output=True, timeout=15)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), [expected for _, expected in cases])

    def test_binding_and_health_are_verified_under_lock_before_and_after_one_node_process(self):
        f = HostFixture()
        result = adapter(f).run('8.8.8.8')
        self.assertTrue(result['completed'])
        self.assertEqual(result['providerRequests'], 2)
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
        self.assertEqual(result['providerRequests'], 2)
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
        for mutate in [lambda r: r.update(raw='PRIVATE'), lambda r: r['steps'][0]['responseShape'].update(sql='PRIVATE'),
                       lambda r: r['counters'].update(usageCasConfirmed=0), lambda r: r.update(sourceCacheWrites=1),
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
        self.assertIn(b'const __transportCountSshPeer="8.8.8.8";', captured['payload'])
        self.assertIn('/usr/local/bin/node', captured['args'])
        self.assertIn('--no-addons', captured['args'])


def runtime_parity_cases():
    cases = [('ordinary_pair_valid', runtime_result(), True)]
    changed = runtime_result()
    changed['steps'][1]['ordinaryTotal'] = 102
    changed['ordinaryTotalsEqual'] = False
    cases.append(('totals_changed_method_still_observed', changed, True))
    zero = runtime_result()
    for step in zero['steps']:
        step['ordinaryTotal'] = 0
    cases.append(('ordinary_zero_not_awd_zero', zero, True))
    cases += [('get_timeout_stops', refused_result('GET'), True), ('post_timeout_no_retry', refused_result('POST'), True)]
    disabled = refused_result('GET')
    disabled.update(reason='source_disabled', endpointId=None)
    disabled['steps'][0] = copy.deepcopy(disabled['steps'][1])
    disabled['steps'][0]['method'] = 'GET'
    disabled['counters'].update({key: 0 for key in m.COUNTER_KEYS - {'storageResponseBytesExact'}})
    cases.append(('disabled_before_get', disabled, True))
    quota = copy.deepcopy(disabled)
    quota.update(reason='quota_busy')
    quota['steps'][0].update(started=True, reason='quota_busy')
    quota['counters'].update(usageReservationCalls=1, usageCasAttempts=8, storagePutRequests=8, storageGetRequests=8)
    cases.append(('quota_conflicts_no_get', quota, True))
    rotated = refused_result('POST')
    rotated.update(reason='configuration_changed')
    rotated['steps'][1].update(attempted=False, reason='configuration_changed', requestLineBytes=None, requestBodyBytes=0)
    rotated['counters'].update(providerRequests=1, providerPostRequests=0, usageReservationCalls=1, usageCasAttempts=1,
                                usageCasConfirmed=1, storagePutRequests=1)
    cases.append(('changed_credential_stops_before_post_quota', rotated, True))
    object_response = None
    for method in ['GET', 'POST']:
        for category in ['query_missing', 'sql_invalid', 'auth', 'quota', 'visitor', 'method_unsupported', 'internal', 'unclassified']:
            obj = refused_result(method)
            obj['reason'] = 'invalid_response'
            step = obj['steps'][0 if method == 'GET' else 1]
            step.update(reason='invalid_response', httpStatus=200, bodyBytesRead=55,
                        responseShape={'classification': 'object', 'phase': 'page_shape', 'code': 'root_not_array',
                                       'rootKind': 'object', 'rowCount': None, 'wireBytes': 55, 'decodedBytes': 55},
                        objectError={'knownKeys': {'error': True, 'message': False, 'code': False}, 'category': category})
            cases.append((method + '_object_' + category, obj, True))
            object_response = obj
    unknown = copy.deepcopy(object_response)
    unknown['steps'][1]['objectError']['knownKeys']['error'] = False
    cases.append(('unknown_object_without_known_keys', unknown, True))
    for label, mutation in [
        ('extra_root', lambda r: r.update(raw='PRIVATE')),
        ('extra_query', lambda r: r['query'].update(sql='PRIVATE')),
        ('false_awd', lambda r: r.update(awdCountEstablished=True)),
        ('false_activation', lambda r: r.update(productionCapabilityActivated=True)),
        ('exact_total_invented', lambda r: r.update(exactTotal=101)),
        ('wrong_runtime', lambda r: r.update(runtimeSha='0' * 40)),
        ('wrong_query', lambda r: r['query'].update(querySha256='0' * 64)),
        ('wrong_query_size', lambda r: r['query'].update(queryBytes=1)),
        ('wrong_encoded_size', lambda r: r['query'].update(encodedSqlParameterBytes=1)),
        ('unknown_endpoint', lambda r: r.update(endpointId='aj_endpoint_3')),
        ('private_endpoint', lambda r: r.update(endpointId='http://PRIVATE')),
        ('null_endpoint_after_attempt', lambda r: r.update(endpointId=None)),
        ('get_method_changed', lambda r: r['steps'][0].update(method='POST')),
        ('post_method_changed', lambda r: r['steps'][1].update(method='GET')),
        ('get_not_valid', lambda r: r['steps'][0].update(valid=False)),
        ('get_not_started', lambda r: r['steps'][0].update(started=False)),
        ('post_not_started', lambda r: r['steps'][1].update(started=False)),
        ('post_not_attempted', lambda r: r['steps'][1].update(attempted=False)),
        ('get_body_added', lambda r: r['steps'][0].update(requestBodyBytes=1)),
        ('post_body_missing', lambda r: r['steps'][1].update(requestBodyBytes=0)),
        ('post_body_wrong', lambda r: r['steps'][1].update(requestBodyBytes=1)),
        ('extra_step', lambda r: r['steps'][1].update(raw='PRIVATE')),
        ('extra_shape', lambda r: r['steps'][1]['responseShape'].update(raw='PRIVATE')),
        ('private_reason', lambda r: r.update(reason='PRIVATE')),
        ('third_request', lambda r: r['counters'].update(providerRequests=3)),
        ('second_get', lambda r: r['counters'].update(providerGetRequests=2)),
        ('second_post', lambda r: r['counters'].update(providerPostRequests=2)),
        ('quota_not_reserved', lambda r: r['counters'].update(usageReservationCalls=1)),
        ('quota_not_confirmed', lambda r: r['counters'].update(usageCasConfirmed=1)),
        ('quota_too_many_retries', lambda r: r['counters'].update(usageCasAttempts=17)),
        ('private_counter', lambda r: r['counters'].update(sql='PRIVATE')),
        ('bool_counter', lambda r: r['counters'].update(providerRequests=True)),
        ('unsafe_total', lambda r: r['steps'][1].update(ordinaryTotal=9007199254740992)),
        ('bool_total', lambda r: r['steps'][1].update(ordinaryTotal=True)),
        ('string_total', lambda r: r['steps'][1].update(ordinaryTotal='101')),
        ('negative_total', lambda r: r['steps'][1].update(ordinaryTotal=-1)),
        ('inexact_valid_body', lambda r: r['steps'][1].update(bodyBytesExact=False)),
        ('old_receipt', lambda r: r['steps'][1].update(observedAt='2026-12-09T11:59:00.000Z')),
        ('future_receipt', lambda r: r['steps'][1].update(observedAt='2026-12-09T13:00:00.000Z')),
        ('false_equal_totals', lambda r: r.update(ordinaryTotalsEqual=False)),
        ('source_cache_write', lambda r: r.update(sourceCacheWrites=1)),
        ('source_rows_export', lambda r: r.update(sourceRowsExported=1)),
        ('bool_zero_write', lambda r: r.update(sourceRowsExported=False)),
        ('bad_clock', lambda r: r.update(finishedAt='2026-12-09T11:00:00.000Z')),
    ]:
        bad = runtime_result()
        mutation(bad)
        cases.append((label, bad, False))
    for label, mutation in [
        ('post_reserved_after_failed_get', lambda r: r['counters'].update(usageReservationCalls=2)),
        ('post_started_after_failed_get', lambda r: r['steps'][1].update(started=True, reason='request_timeout')),
        ('method_claim_after_timeout', lambda r: r.update(postTransportObserved=True)),
    ]:
        bad = refused_result('GET')
        mutation(bad)
        cases.append((label, bad, False))
    for label, mutation in [
        ('raw_error', lambda e: e.update(raw='PRIVATE')),
        ('private_category', lambda e: e.update(category='PRIVATE')),
        ('private_key', lambda e: e['knownKeys'].update(PRIVATE=True)),
        ('key_not_boolean', lambda e: e['knownKeys'].update(error=1)),
        ('category_without_known_key', lambda e: e.update(category='auth', knownKeys={'error': False, 'message': False, 'code': False})),
    ]:
        bad = copy.deepcopy(object_response)
        mutation(bad['steps'][1]['objectError'])
        cases.append((label, bad, False))
    for reason in ['process_failed', 'process_deadline', 'process_output']:
        fatal = {'version': 1, 'kind': 'japan-count-transport-fatal-v1', 'reason': reason,
                 'providerRequests': None, 'usageWritesMayHaveOccurred': True}
        cases.append((reason, fatal, True))
        cases.append((reason + '_invented_zero', dict(fatal, providerRequests=0), False))
    return cases


class TransportRuntimeContractTest(unittest.TestCase):
    def test_closed_runtime_schema_matches_javascript_for_success_refusals_and_forged_metadata(self):
        cases = runtime_parity_cases()
        observed = []
        for label, value, expected in cases:
            with self.subTest(label=label):
                try:
                    self.assertEqual(m.runtime_report(m.encoded(value)), value)
                    accepted = True
                except m.ProbeRefused as error:
                    self.assertEqual(str(error), 'node_output')
                    accepted = False
                self.assertEqual(accepted, expected)
                observed.append(accepted)
        script = """
import fs from 'node:fs';
const {boundFixedRuntimeReport}=await import(process.argv[1]);
const values=JSON.parse(fs.readFileSync(0,'utf8'));
process.stdout.write(JSON.stringify(values.map(value=>{try{boundFixedRuntimeReport(value);return true;}catch{return false;}})));
"""
        source = (Path(__file__).resolve().parents[1] / 'scripts/catalog-next/japan-count-transport-runtime.mjs').as_uri()
        result = subprocess.run(['node', '--input-type=module', '-e', script, source], input=json.dumps([v for _, v, _ in cases]),
                                text=True, capture_output=True, timeout=15)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), observed)


if __name__ == '__main__':
    unittest.main()



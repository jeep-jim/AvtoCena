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

path = Path(__file__).resolve().parents[1] / 'scripts/catalog-next/japan-drive-atomic-count-host-contract.py'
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
    h = 'd' * 64
    query = {key: h for key in m.HASH_KEYS}
    query.update(runtimeSha=m.ACCEPTED_RUNTIME, indexDigest=m.INDEX_DIGEST, witnessQueryHash=m.WITNESS_SHA256,
                 queryBytes=800, encodedSqlParameterBytes=1000, countQueryBytes=600, countEncodedSqlParameterBytes=700,
                 requestLineForApiPathConstant=1037, physicalTableReferences=2, statementCount=1, listingRowsReturned=0,
                 schemaFieldCount=12, annualBodyKeys=0, annualMassKeys=0, annualPickupKeys=0, registryMakes=1,
                 sourceSchemaGuardMode='observed-or-ambiguous-default-v1', sourceBodyTypeMode='observed-column',
                 sourceVehicleCategoryMode='observed-column', schemaCaseEvidence='exact-wire-v2', schemaContractSha256=None,
                 schemaNativeAdmissionObserved=True)
    return {'version': 1, 'kind': 'japan-drive-atomic-count-runtime-v1', 'runtimeSha': m.ACCEPTED_RUNTIME,
            'startedAt': '2026-12-09T12:00:00.000Z', 'finishedAt': '2026-12-09T12:00:02.000Z',
            'completed': True, 'passed': True, 'status': 'exact', 'reason': None, 'exactTotal': 37,
            'observedAt': '2026-12-09T12:00:01.000Z', 'scopeStable': True, 'query': query,
            'evidence': {'indexDigest': m.INDEX_DIGEST, 'indexRawSha256': m.INDEX_RAW_SHA256, 'indexBytes': m.INDEX_BYTES,
                         'editorialRevisionSha256': h, 'editorialRawSha256': h, 'sourceReviewSha256': h,
                         'priorConstantReceiptSha256': m.PRIOR_CONSTANT_RECEIPT_SHA256},
            'aggregate': {'sourceTotal': 100, 'matchedTotal': 37, 'uncoveredTotal': 0, 'validIdTotal': 100,
                          'distinctIdTotal': 100, 'constantsSha256': h, 'uncoveredDomain': 0, 'uncoveredBody': 0, 'uncoveredMass': 0},
            'capabilityChecks': dict.fromkeys(m.CHECKS, True), 'capabilityEstablished': True,
            'diagnosticOnly': True, 'productionCapabilityActivated': False,
            'responseShape': {'classification': 'array', 'phase': None, 'code': None, 'rootKind': 'array',
                              'rowCount': 1, 'wireBytes': 180, 'decodedBytes': None},
            'providerObservation': {'endpointId': 'aj_endpoint_2', 'objectError': None, 'errorEnvelope': None},
            'schemaObservations': [{'pageSize': 48, 'sourceQueryHash': h, 'objectKeySha256': h,
                                    'cachedQueryMatched': True, 'nativeMetadataEligible': True, 'fieldCount': 36,
                                    'knownFieldCount': 12, 'caseEvidence': 'exact-wire-v2', 'nativeAdmissionObserved': True,
                                    'fieldsSha256': h, 'requiredPresence': dict.fromkeys(m.REQUIRED_FIELDS, True)}],
            'physicalTableReferences': 2, 'databaseRowsScanned': None, 'sourceRowsExported': 0,
            'sourceCacheWrites': 0, 'otherStorageWrites': 0, 'localFileWrites': 0,
            'sharedPersistentUsage': True, 'sharedInstalledProcessCooldown': False, 'sharedInstalledProcessQueue': False,
            'counters': {'providerRequests': 1, 'providerPostRequests': 1, 'providerRequestBodyBytes': 1000, 'storageGetRequests': 6, 'storagePutRequests': 1,
                         'storageResponseBytes': 9000, 'storageResponseBytesExact': True, 'usageReservationCalls': 1,
                         'usageCasAttempts': 1, 'usageCasConfirmed': 1, 'providerBodyBytesRead': 180,
                         'providerBodyBytesExact': True, 'providerHttpStatus': 200, 'blockedIoAttempts': 0,
                         'seedConfigReads': 0, 'indexReads': 3, 'indexBytesRead': 3 * m.INDEX_BYTES,
                         'blockedFilesystemAttempts': 0, 'sourceCacheReads': 1, 'editorialReads': 2, 'requestLineBytes': 1100}}


def refused_result():
    value = runtime_result()
    value.update(completed=False, passed=False, status='refused', reason='schema_unknown', exactTotal=None,
                 observedAt=None, scopeStable=False, query=None, evidence=None, aggregate=None,
                 capabilityChecks=None, capabilityEstablished=False, schemaObservations=[], physicalTableReferences=None)
    value['responseShape'] = {'classification': 'unobserved', 'phase': None, 'code': None, 'rootKind': None,
                              'rowCount': None, 'wireBytes': None, 'decodedBytes': None}
    value['providerObservation'] = {'endpointId': None, 'objectError': None, 'errorEnvelope': None}
    value['counters'].update({key: 0 for key in m.COUNTER_KEYS -
                             {'storageResponseBytesExact', 'providerBodyBytesExact', 'providerHttpStatus', 'requestLineBytes'}})
    value['counters'].update(providerHttpStatus=None, requestLineBytes=None)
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
            self.assertEqual(result['providerRequests'], 1)
            with self.assertRaisesRegex(m.ProbeRefused, '^already_attempted$'):
                p.accept(frame())
            self.assertEqual(p.accept(frame(id=2, method='close')), {'closed': True, 'providerRequests': 1})
        self.assertEqual(io.events.count('execute'), 1)

    def test_code136_image_receipt_are_exact_and_disabled_policy_still_refuses(self):
        self.assertEqual(m.ACCEPTED_RUNTIME, '5750359b0f5b04584f96d239fce4158cd2a4a863')
        self.assertEqual(m.ACCEPTED_IMAGE, 'sha256:4c38d1587bcd93b8443f4db21bba6b1a41140b97ce1df56921f197def154a5f5')
        self.assertEqual(m.ACCEPTED_RECEIPT, '4b62aebc0140202fe61091f9c8840d322c1e911c177e3e044fdd4ff126d870aa')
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
        source = (Path(__file__).resolve().parents[1] / 'scripts/catalog-next/japan-drive-atomic-count.mjs').as_uri()
        result = subprocess.run(['node', '--input-type=module', '-e', script, source], input=json.dumps(values),
                                text=True, capture_output=True, timeout=15)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), [expected for _, expected in cases])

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
        for mutate in [lambda r: r.update(raw='PRIVATE'), lambda r: r['capabilityChecks'].update(sql='PRIVATE'),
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
        self.assertIn(b'const __atomicCountSshPeer="8.8.8.8";', captured['payload'])
        self.assertIn('/usr/local/bin/node', captured['args'])
        self.assertIn('--no-addons', captured['args'])


def runtime_parity_cases():
    cases = [('exact', runtime_result(), True), ('refused_before_source', refused_result(), True)]
    empty = runtime_result()
    empty['aggregate'].update(sourceTotal=0, matchedTotal=0, validIdTotal=0, distinctIdTotal=0, constantsSha256=None)
    empty['exactTotal'] = 0
    cases.append(('proved_empty', empty, True))
    for reason in ['coverage_unknown', 'duplicate_identity', 'witness_failed']:
        value = runtime_result()
        value.update(passed=False, exactTotal=None, status='unproven', reason=reason)
        if reason == 'coverage_unknown':
            value['aggregate'].update(uncoveredTotal=2, uncoveredDomain=1, uncoveredBody=1)
        elif reason == 'duplicate_identity':
            value['aggregate']['distinctIdTotal'] = 99
        else:
            value['capabilityChecks']['q'] = False
            value['capabilityEstablished'] = False
        cases.append((reason, value, True))
    legacy = runtime_result()
    legacy['query'].update(schemaCaseEvidence='legacy-folded-contract-v1', schemaContractSha256=m.SCHEMA_CONTRACT_SHA256,
                            sourceBodyTypeMode='ambiguity-default', sourceVehicleCategoryMode='ambiguity-default')
    cases.append(('legacy_contract_guarded', legacy, True))
    invalid_response = refused_result()
    invalid_response.update(reason='invalid_response')
    invalid_response['counters'].update(providerRequests=1, providerPostRequests=1, providerRequestBodyBytes=1000, providerHttpStatus=200, providerBodyBytesRead=2,
                                        usageReservationCalls=1, usageCasAttempts=1, usageCasConfirmed=1)
    invalid_response['providerObservation']['endpointId'] = 'aj_endpoint_2'
    invalid_response['responseShape'].update(classification='empty_array', phase='aggregate_shape', code='count_row_count',
                                              rootKind='array', rowCount=0, wireBytes=2, decodedBytes=2)
    cases.append(('synthetic_empty_array_is_not_proved_zero', invalid_response, True))
    for category in ['query_missing', 'sql_invalid', 'auth', 'quota', 'visitor', 'method_unsupported', 'internal', 'unclassified']:
        object_error = copy.deepcopy(invalid_response)
        object_error['responseShape'].update(classification='object', phase='page_shape', code='root_not_array', rootKind='object', rowCount=None)
        object_error['providerObservation']['objectError'] = {'knownKeys': {'error': True, 'message': False, 'code': False}, 'category': category}
        cases.append(('object_error_' + category, object_error, True))
    encrypted_error = copy.deepcopy(object_error)
    encrypted_error['providerObservation']['errorEnvelope'] = {
        'algorithm': 'RSA-OAEP-SHA256', 'keySha256': m.ERROR_KEY_SHA256, 'ciphertext': 'A' * 512}
    cases.append(('fixed_recipient_ciphertext_only_error', encrypted_error, True))
    for label, change in [
        ('envelope_raw_value', lambda e: e.update(raw='SYNTHETIC_PRIVATE')),
        ('envelope_unknown_recipient', lambda e: e.update(keySha256='f' * 64)),
        ('envelope_wrong_algorithm', lambda e: e.update(algorithm='RSA-OAEP-SHA1')),
        ('envelope_short_ciphertext', lambda e: e.update(ciphertext='A' * 511)),
        ('envelope_long_ciphertext', lambda e: e.update(ciphertext='A' * 513)),
        ('envelope_invalid_base64', lambda e: e.update(ciphertext='A' * 511 + '_')),
        ('envelope_base64_padding', lambda e: e.update(ciphertext='A' * 511 + '=')),
        ('envelope_base64_whitespace', lambda e: e.update(ciphertext='A' * 511 + '\n')),
        ('envelope_nonstring', lambda e: e.update(ciphertext=['A' * 512])),
        ('envelope_missing_key', lambda e: e.pop('keySha256')),
    ]:
        bad = copy.deepcopy(encrypted_error)
        change(bad['providerObservation']['errorEnvelope'])
        cases.append((label, bad, False))
    for label, change in [
        ('envelope_missing_slot', lambda r: r['providerObservation'].pop('errorEnvelope')),
        ('envelope_without_error_key', lambda r: r['providerObservation']['objectError']['knownKeys'].update(error=False)),
        ('envelope_without_error_summary', lambda r: r['providerObservation'].update(objectError=None)),
        ('envelope_false_completion', lambda r: r.update(completed=True)),
    ]:
        bad = copy.deepcopy(encrypted_error)
        change(bad)
        cases.append((label, bad, False))
    bad = runtime_result()
    bad['providerObservation']['errorEnvelope'] = copy.deepcopy(encrypted_error['providerObservation']['errorEnvelope'])
    cases.append(('envelope_on_successful_aggregate', bad, False))
    for label, change in [
        ('private_error_value', lambda e: e.update(raw='SYNTHETIC_PRIVATE')),
        ('private_error_category', lambda e: e.update(category='SYNTHETIC_PRIVATE')),
        ('private_error_key', lambda e: e['knownKeys'].update(PRIVATE=True)),
        ('error_key_not_bool', lambda e: e['knownKeys'].update(error=1)),
        ('error_key_missing', lambda e: e['knownKeys'].pop('message')),
        ('category_without_key', lambda e: e.update(category='auth', knownKeys={'error': False, 'message': False, 'code': False})),
    ]:
        bad = copy.deepcopy(object_error)
        change(bad['providerObservation']['objectError'])
        cases.append((label, bad, False))
    for label, change in [
        ('object_without_summary', lambda r: r['providerObservation'].update(objectError=None)),
        ('object_without_request', lambda r: r['counters'].update(providerRequests=0, providerPostRequests=0, providerRequestBodyBytes=0)),
        ('object_non_success', lambda r: r['counters'].update(providerHttpStatus=403)),
    ]:
        bad = copy.deepcopy(object_error)
        change(bad)
        cases.append((label, bad, False))
    for reason in ['process_failed', 'process_deadline', 'process_output']:
        cases.append((reason, {'version': 1, 'kind': 'japan-drive-atomic-count-fatal-v1', 'reason': reason,
                               'providerRequests': None, 'usageWritesMayHaveOccurred': True}, True))
    mutations = [
        ('extra_raw', lambda r: r.update(raw='SYNTHETIC_PRIVATE')),
        ('private_reason', lambda r: r.update(reason='SYNTHETIC_PRIVATE')),
        ('status_object', lambda r: r.update(status={})),
        ('wrong_runtime', lambda r: r.update(runtimeSha='0' * 40)),
        ('capability_activated', lambda r: r.update(productionCapabilityActivated=True)),
        ('pretended_scan_count', lambda r: r.update(databaseRowsScanned=100)),
        ('source_rows_exported', lambda r: r.update(sourceRowsExported=1)),
        ('source_write', lambda r: r.update(sourceCacheWrites=1)),
        ('unreserved_source', lambda r: r['counters'].update(usageCasConfirmed=0)),
        ('repeated_source', lambda r: r['counters'].update(providerRequests=2)),
        ('wrong_post_count', lambda r: r['counters'].update(providerPostRequests=0)),
        ('wrong_post_body_bytes', lambda r: r['counters'].update(providerRequestBodyBytes=999)),
        ('bool_counter', lambda r: r['counters'].update(providerRequests=True)),
        ('unsafe_counter', lambda r: r['counters'].update(indexReads=9007199254740992)),
        ('extra_counter', lambda r: r['counters'].update(sql='SYNTHETIC_PRIVATE')),
        ('too_many_cache_reads', lambda r: r['counters'].update(sourceCacheReads=3)),
        ('too_many_index_bytes', lambda r: r['counters'].update(indexBytesRead=3 * (m.INDEX_BYTES + 1) + 1)),
        ('inexact_body', lambda r: r['counters'].update(providerBodyBytesExact=False)),
        ('wrong_index', lambda r: r['query'].update(indexDigest='0' * 64)),
        ('wrong_witness', lambda r: r['query'].update(witnessQueryHash='0' * 64)),
        ('raw_query', lambda r: r['query'].update(sql='SYNTHETIC_PRIVATE')),
        ('wrong_source_review', lambda r: r['evidence'].update(sourceReviewSha256='0' * 64)),
        ('wrong_index_bytes', lambda r: r['evidence'].update(indexBytes=m.INDEX_BYTES + 1)),
        ('wrong_prior_receipt', lambda r: r['evidence'].update(priorConstantReceiptSha256='0' * 64)),
        ('counter_hash', lambda r: r['aggregate'].update(constantsSha256='0' * 64)),
        ('uncovered_sum', lambda r: r['aggregate'].update(uncoveredDomain=1)),
        ('false_exact_with_duplicates', lambda r: r['aggregate'].update(distinctIdTotal=99)),
        ('false_exact_with_witness', lambda r: r['capabilityChecks'].update(q=False)),
        ('private_witness', lambda r: r['capabilityChecks'].update(sql='SYNTHETIC_PRIVATE')),
        ('extra_response_shape', lambda r: r['responseShape'].update(raw='SYNTHETIC_PRIVATE')),
        ('private_provider_endpoint', lambda r: r['providerObservation'].update(endpointId='http://SYNTHETIC_PRIVATE')),
        ('unknown_provider_endpoint', lambda r: r['providerObservation'].update(endpointId='aj_endpoint_3')),
        ('missing_provider_endpoint', lambda r: r['providerObservation'].update(endpointId=None)),
        ('extra_provider_observation', lambda r: r['providerObservation'].update(ip='SYNTHETIC_PRIVATE')),
        ('false_object_summary', lambda r: r['providerObservation'].update(objectError={'knownKeys': {'error': True, 'message': False, 'code': False}, 'category': 'auth'})),
        ('bad_response_phase', lambda r: r['responseShape'].update(phase='private', code='private')),
        ('shape_object', lambda r: r['responseShape'].update(classification={})),
        ('false_empty_shape', lambda r: r['responseShape'].update(classification='empty_array')),
        ('duplicate_schema_width', lambda r: r['schemaObservations'].append(copy.deepcopy(r['schemaObservations'][0]))),
        ('schema_private_field', lambda r: r['schemaObservations'][0]['requiredPresence'].update(PRIVATE=True)),
        ('schema_ineligible_claim', lambda r: r['schemaObservations'][0].update(cachedQueryMatched=False)),
        ('schema_wrong_bool', lambda r: r['schemaObservations'][0]['requiredPresence'].update(ID='SYNTHETIC_PRIVATE')),
        ('clock_reversed', lambda r: r.update(finishedAt='2026-12-09T11:59:59.000Z')),
        ('old_count', lambda r: r.update(observedAt='2026-12-09T10:00:00.000Z')),
    ]
    for label, mutation in mutations:
        row = runtime_result()
        mutation(row)
        cases.append((label, row, False))
    for field in ['sourceBodyTypeMode', 'sourceVehicleCategoryMode']:
        bad = copy.deepcopy(legacy)
        bad['query'][field] = 'observed-column'
        cases.append(('legacy_optional_' + field, bad, False))
    for field, value in [('providerRequests', 0), ('usageWritesMayHaveOccurred', False)]:
        fatal = {'version': 1, 'kind': 'japan-drive-atomic-count-fatal-v1', 'reason': 'process_deadline',
                 'providerRequests': None, 'usageWritesMayHaveOccurred': True}
        fatal[field] = value
        cases.append(('fatal_unknown_' + field, fatal, False))
    return cases


class AtomicRuntimeContractTest(unittest.TestCase):
    def test_closed_runtime_schema_and_javascript_counterpart_agree(self):
        cases = runtime_parity_cases()
        actual = []
        for label, value, expected in cases:
            with self.subTest(label=label):
                try:
                    self.assertEqual(m.runtime_report(m.encoded(value)), value)
                    accepted = True
                except m.ProbeRefused as error:
                    self.assertEqual(str(error), 'node_output')
                    accepted = False
                self.assertEqual(accepted, expected)
                actual.append(accepted)
        script = """
import fs from 'node:fs';
const {boundFixedRuntimeReport}=await import(process.argv[1]);
const rows=JSON.parse(fs.readFileSync(0,'utf8'));
process.stdout.write(JSON.stringify(rows.map(row=>{try{boundFixedRuntimeReport(row);return true;}catch{return false;}})));
"""
        source = (Path(__file__).resolve().parents[1] / 'scripts/catalog-next/japan-drive-atomic-count-runtime.mjs').as_uri()
        result = subprocess.run(['node', '--input-type=module', '-e', script, source],
                                input=json.dumps([row for _, row, _ in cases]), text=True, capture_output=True, timeout=15)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), actual)

    def test_fatal_deadline_preserves_unknown_attempt_after_node_started(self):
        f = HostFixture()
        f.answer = {'version': 1, 'kind': 'japan-drive-atomic-count-fatal-v1', 'reason': 'process_deadline',
                    'providerRequests': None, 'usageWritesMayHaveOccurred': True}
        result = adapter(f).run('8.8.8.8')
        self.assertFalse(result['completed'])
        self.assertEqual(result['errorCode'], 'node_failed')
        self.assertTrue(result['nodeStarted'] and result['nodeExited'] and result['bindingVerifiedAfter'])
        self.assertIsNone(result['providerRequests'])
        self.assertTrue(result['usageWritesMayHaveOccurred'])
        self.assertEqual(f.events.count('execute'), 1)

    def test_mount_and_port_reordering_passes_without_masking_real_content_changes(self):
        for change in [None, 'mount', 'port']:
            with self.subTest(change=change):
                f = HostFixture()
                f.row['ports']['3000/tcp'].append({'HostIp': '0.0.0.0', 'HostPort': '3001'})
                original = f.container
                def reordered(identity, port, deadline):
                    value = original(identity, port, deadline)
                    value['mountDestinations'] = list(reversed(value['mountDestinations'][:-1])) + [None]
                    value['ports']['3000/tcp'].reverse()
                    if change == 'mount':
                        value['mountDestinations'][0] = '/app/SYNTHETIC_PRIVATE_CHANGE'
                    if change == 'port':
                        value['ports']['3000/tcp'][0]['extra'] = 'SYNTHETIC_PRIVATE_CHANGE'
                    return value
                f.container = reordered
                result = adapter(f).run('8.8.8.8')
                self.assertEqual(result['passed'], change is None)
                self.assertEqual(result['bindingVerifiedAfter'], change is None)
                self.assertEqual(result['guardStage'], 'complete' if change is None else 'after_container_compare')
                self.assertEqual(result['bindingChanges'], {key: key == ('mountDestinations' if change == 'mount' else 'ports')
                                                          and change is not None for key in m.CONTAINER_FIELDS})
                self.assertEqual(result['providerRequests'], 1)
                self.assertEqual(f.events.count('execute'), 1)
                self.assertNotIn('SYNTHETIC_PRIVATE', json.dumps(result))


if __name__ == '__main__':
    unittest.main()

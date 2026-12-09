import base64
import contextlib
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
import unittest
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[1] / 'scripts/europe-service-disk-capacity.py'
spec = importlib.util.spec_from_file_location('europe_service_disk_capacity', SCRIPT)
observer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(observer)
CANARY = 'PRIVATE_service_credential_name_never_in_public'


class FakeProcess:
    def __init__(self, data=b'', code=0, keep_open=False):
        reader, writer = os.pipe()
        self.stdout = os.fdopen(reader, 'rb', buffering=0)
        self.stdin = None
        if data:
            os.write(writer, data)
        self.writer = writer if keep_open else None
        if not keep_open:
            os.close(writer)
        self.code = code
        self.returncode = None
        self.killed = False
    def poll(self):
        return self.returncode
    def wait(self, timeout):
        if self.returncode is None:
            self.returncode = self.code
        return self.returncode
    def kill(self):
        self.killed = True
        self.returncode = -9
        if self.writer is not None:
            os.close(self.writer)
            self.writer = None


class LocalFilesystem(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        for parent in observer.PARENTS:
            (self.root / parent.lstrip('/')).mkdir(parents=True, exist_ok=True)
        self.real_open = os.open
        self.open_calls = []
    @contextlib.contextmanager
    def mapped_root(self):
        def open_at(path, flags, *args, **kwargs):
            self.open_calls.append((path, flags))
            return self.real_open(self.root if path == '/' else path, flags, *args, **kwargs)
        with patch.object(observer.os, 'open', side_effect=open_at):
            yield
    def deadline(self):
        return time.monotonic() + 10
    def du_fixture(self, pin, deadline):
        names = observer.children(pin, deadline)
        return b''.join(b'4096\t./' + name + b'\0' for name in names) + b'16384\t.\0'


class MetadataSafety(LocalFilesystem):
    def test_fourth_parent_is_exact_www_root_without_arbitrary_descendant_access(self):
        self.assertEqual(observer.PARENTS, ('/opt', '/var', '/var/lib', '/var/www'))
        (self.root / 'var/www' / CANARY).write_bytes(b'body must not be read')
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=self.du_fixture), \
                patch('builtins.open', side_effect=AssertionError('file body')):
            private = observer.observe_parent('/var/www', self.deadline())
        self.assertTrue(private['complete'])
        self.assertEqual(private['parent'], '/var/www')
        self.assertEqual(private['entries'][0]['name'], CANARY)
        self.assertNotIn(CANARY, json.dumps(observer.public_parent(private)))
        with patch.object(observer.os, 'open', side_effect=AssertionError('arbitrary descendant')):
            with self.assertRaises(observer.ObservationError):
                observer.pin_parent('/var/www/private')

    def test_exact_parents_and_every_ancestor_open_without_following_links(self):
        with self.mapped_root():
            pin = observer.pin_parent('/var/lib')
            try:
                self.assertTrue(observer.parent_stable(pin))
            finally:
                os.close(pin['fd'])
        self.assertTrue(all(flags == observer.DIRECTORY_FLAGS for _, flags in self.open_calls))
        with patch.object(observer.os, 'open', side_effect=AssertionError('arbitrary parent')):
            with self.assertRaises(observer.ObservationError):
                observer.pin_parent('/var/lib/private')

    def test_parent_and_ancestor_symlinks_never_start_du(self):
        for target in (self.root / 'var/lib', self.root / 'opt'):
            target.rmdir()
            target.symlink_to(self.root)
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=AssertionError('symlink traversal')):
            for path in ('/opt', '/var/lib'):
                result = observer.observe_parent(path, self.deadline())
                self.assertEqual(result['status'], 'symlink')
                self.assertIsNone(observer.public_parent(result)['duAllocatedBytes'])

    def test_private_child_metadata_includes_all_requested_fields_without_opening_bodies(self):
        target = self.root / 'opt' / CANARY
        target.write_bytes(b'PRIVATE_BODY')
        (self.root / 'opt/link').symlink_to('/outside/private-target')
        os.mkfifo(self.root / 'opt/pipe')
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=self.du_fixture), \
                patch('builtins.open', side_effect=AssertionError('body read')):
            private = observer.observe_parent('/opt', self.deadline())
        self.assertTrue(private['complete'])
        entries = {row['name']: row for row in private['entries']}
        self.assertEqual(entries['link']['before']['type'], 'symlink')
        self.assertEqual(entries['pipe']['before']['type'], 'fifo')
        self.assertEqual(entries[CANARY]['before']['type'], 'regular')
        self.assertEqual(base64.b64decode(entries[CANARY]['nameBase64']), CANARY.encode())
        for key in ('sizeBytes', 'allocatedBytes', 'links', 'mtimeNs', 'inode', 'device'):
            self.assertIsInstance(entries[CANARY]['before'][key], int)
        self.assertNotIn(CANARY, json.dumps(observer.public_parent(private)))
        self.assertNotIn('PRIVATE_BODY', json.dumps(private))

    def test_sparse_size_and_allocated_blocks_remain_distinct(self):
        target = self.root / 'opt/sparse'
        with target.open('wb') as stream:
            stream.truncate(4 * 1024 * 1024)
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=self.du_fixture):
            private = observer.observe_parent('/opt', self.deadline())
        info = private['entries'][0]['before']
        self.assertEqual(info['sizeBytes'], 4 * 1024 * 1024)
        self.assertLess(info['allocatedBytes'], info['sizeBytes'])

    def test_discovered_child_names_never_become_command_arguments(self):
        (self.root / 'opt' / (CANARY + '\n--files0-from=secret')).write_bytes(b'fixture')
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=self.du_fixture):
            private = observer.observe_parent('/opt', self.deadline())
        self.assertTrue(private['complete'])
        public = observer.public_parent(private)
        self.assertNotIn(CANARY, json.dumps(public))
        self.assertNotIn('--files0', json.dumps(public))

    def test_parent_replacement_makes_totals_unknown(self):
        (self.root / 'opt' / CANARY).write_bytes(b'x')
        def replace(pin, deadline):
            result = self.du_fixture(pin, deadline)
            (self.root / 'opt').rename(self.root / 'retired')
            (self.root / 'opt').mkdir()
            return result
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=replace):
            private = observer.observe_parent('/opt', self.deadline())
        self.assertEqual(private['status'], 'unstable')
        self.assertFalse(private['complete'])
        self.assertIsNone(observer.public_parent(private)['duAllocatedBytes'])

    def test_child_replacement_is_reported_privately_and_invalidates_totals(self):
        target = self.root / 'opt' / CANARY
        target.write_bytes(b'old')
        def replace(pin, deadline):
            raw = self.du_fixture(pin, deadline)
            target.unlink()
            target.write_bytes(b'replacement longer')
            return raw
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=replace):
            private = observer.observe_parent('/opt', self.deadline())
        self.assertFalse(private['complete'])
        self.assertEqual(private['entries'][0]['status'], 'unstable')
        self.assertIsNone(observer.public_parent(private)['duAllocatedBytes'])

    def test_directory_enumeration_and_du_rows_have_separate_bounds(self):
        for index in range(3):
            (self.root / 'opt' / str(index)).touch()
        with self.mapped_root(), patch.object(observer, 'ROW_LIMIT', 3), \
                patch.object(observer, 'run_du', side_effect=AssertionError('overbound du')):
            private = observer.observe_parent('/opt', self.deadline())
        self.assertEqual(private['status'], 'row_bound')
        self.assertIsNone(observer.public_parent(private)['totalDirectChildren'])
        with patch.object(observer, 'ROW_LIMIT', 1):
            with self.assertRaisesRegex(observer.ObservationError, 'row_bound'):
                observer.parse_du(b'1\t./a\0' + b'2\t.\0')

    def test_missing_or_permission_denied_parent_has_unknown_size_and_count(self):
        (self.root / 'opt').rmdir()
        with self.mapped_root():
            private = observer.observe_parent('/opt', self.deadline())
        public = observer.public_parent(private)
        self.assertEqual(public['status'], 'missing')
        self.assertIsNone(public['duAllocatedBytes'])
        self.assertIsNone(public['totalDirectChildren'])
        with patch.object(observer, 'pin_parent', side_effect=PermissionError(CANARY)):
            private = observer.observe_parent('/opt', self.deadline())
        self.assertEqual(private['status'], 'unavailable')
        self.assertNotIn(CANARY, json.dumps(observer.public_parent(private)))

    def test_failed_partial_du_preserves_private_metadata_but_no_public_size(self):
        (self.root / 'opt' / CANARY).write_bytes(b'x')
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=observer.ObservationError('command_failed')):
            private = observer.observe_parent('/opt', self.deadline())
        self.assertEqual(private['entries'][0]['name'], CANARY)
        self.assertEqual(private['status'], 'command_failed')
        self.assertIsNone(observer.public_parent(private)['duAllocatedBytes'])
        self.assertNotIn(CANARY, json.dumps(observer.public_parent(private)))

    def test_unmatched_or_missing_du_child_never_means_zero(self):
        (self.root / 'opt' / CANARY).touch()
        with self.mapped_root(), patch.object(observer, 'run_du', return_value=b'999\t./unexpected\0' + b'1000\t.\0'):
            private = observer.observe_parent('/opt', self.deadline())
        self.assertFalse(private['complete'])
        self.assertEqual(private['entries'][0]['status'], 'du_not_listed')
        self.assertIsNone(private['entries'][0]['duAllocatedBytes'])
        self.assertNotIn('unexpected', json.dumps(observer.public_parent(private)))


class CommandBoundaries(LocalFilesystem):
    def capture(self, process):
        with self.mapped_root():
            pin = observer.pin_parent('/opt')
        try:
            with patch.object(observer.subprocess, 'Popen', return_value=process) as popen:
                value = observer.run_du(pin, self.deadline())
                return value, popen.call_args
        finally:
            os.close(pin['fd'])

    def test_fixed_du_argv_environment_and_fd_only_cwd(self):
        value, args = self.capture(FakeProcess(b'100\t.\0'))
        self.assertEqual(value, b'100\t.\0')
        self.assertEqual(args.args, (observer.DU_COMMAND,))
        self.assertEqual(args.kwargs['env'], observer.COMMAND_ENV)
        self.assertEqual(args.kwargs['stdin'], subprocess.DEVNULL)
        self.assertEqual(args.kwargs['stderr'], subprocess.DEVNULL)
        self.assertFalse(args.kwargs['shell'])
        self.assertEqual(args.kwargs['cwd'], '/proc/self/fd/' + str(args.kwargs['pass_fds'][0]))
        self.assertEqual(len(args.kwargs['pass_fds']), 1)

    def test_unexpected_parent_or_operation_has_no_subprocess_capability(self):
        with patch.object(observer.subprocess, 'Popen', side_effect=AssertionError('unexpected subprocess')):
            with self.assertRaises(observer.ObservationError):
                observer.run_du({'path': '/private', 'fd': 0}, self.deadline())
            with self.assertRaises(observer.ObservationError):
                observer.run_process('delete', 0, self.deadline())

    def test_nonzero_output_and_stderr_are_not_a_valid_partial_observation(self):
        with self.assertRaisesRegex(observer.ObservationError, '^command_failed$'):
            self.capture(FakeProcess(b'100\t./' + CANARY.encode() + b'\0', code=1))

    def test_stdout_limit_kills_only_own_process(self):
        process = FakeProcess(b'x' * 33, keep_open=True)
        with patch.object(observer, 'DU_OUTPUT_LIMIT', 32):
            with self.assertRaisesRegex(observer.ObservationError, '^output_bound$'):
                self.capture(process)
        self.assertTrue(process.killed)

    def test_timeout_kills_owned_child_without_retry(self):
        process = FakeProcess(keep_open=True)
        with patch.object(observer, 'DU_SECONDS', 0.02):
            with self.assertRaisesRegex(observer.ObservationError, '^timeout$'):
                self.capture(process)
        self.assertTrue(process.killed)

    def test_global_deadline_forbids_subprocess_and_metadata(self):
        with patch.object(observer.subprocess, 'Popen', side_effect=AssertionError('late process')):
            with self.assertRaisesRegex(observer.ObservationError, '^deadline$'):
                observer.run_process('du', 0, time.monotonic() - 1)
        with patch.object(observer, 'pin_parent', side_effect=AssertionError('late metadata')):
            result = observer.observe_parent('/var', time.monotonic() - 1)
        self.assertEqual(result['status'], 'deadline')

    def test_parser_handles_filename_newlines_tabs_and_rejects_deep_or_duplicate_paths(self):
        name = b'private\n\tname'
        self.assertEqual(observer.parse_du(b'2\t./' + name + b'\0' + b'3\t.\0')[name], 2)
        for data in (b'1\t./deep/file\0' + b'2\t.\0', b'1\t.\0' * 2, b'-1\t.\0',
                     b'9007199254740992\t.\0', b'12\t.', b'12\t/private\0'):
            with self.subTest(data=data), self.assertRaises(observer.ObservationError):
                observer.parse_du(data)


class EncryptionSafety(LocalFilesystem):
    @classmethod
    def setUpClass(cls):
        cls.crypto_temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.crypto_temp.cleanup)
        cls.crypto_dir = Path(cls.crypto_temp.name)
        cls.test_key = cls.crypto_dir / 'test-only-key.pem'
        cls.test_cert = cls.crypto_dir / 'test-only-cert.pem'
        subprocess.run(['/usr/bin/openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
                        '-subj', '/CN=Ephemeral metadata observer unit test', '-keyout', str(cls.test_key),
                        '-out', str(cls.test_cert)], check=True, stdin=subprocess.DEVNULL,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=30, env=observer.COMMAND_ENV)
        cert = cls.test_cert.read_bytes()
        cls.cert_base64 = base64.b64encode(cert).decode('ascii')
        cls.cert_sha256 = hashlib.sha256(cert).hexdigest()

    @contextlib.contextmanager
    def ephemeral_recipient(self):
        with patch.object(observer, 'CERTIFICATE_BASE64', self.cert_base64), \
                patch.object(observer, 'CERTIFICATE_SHA256', self.cert_sha256):
            yield

    def decrypt(self, data):
        result = subprocess.run(['/usr/bin/openssl', 'cms', '-decrypt', '-binary', '-inform', 'DER',
                                 '-recip', str(self.test_cert), '-inkey', str(self.test_key)], input=data,
                                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True, timeout=15,
                                env=observer.COMMAND_ENV)
        return result.stdout

    def test_actual_cms_roundtrip_preserves_private_metadata_and_uses_fixed_memfd_recipient(self):
        plaintext = json.dumps({'names': [CANARY, 'line\nname'], 'mtimeNs': 1780000000123456789}).encode()
        actual_popen = subprocess.Popen
        with self.ephemeral_recipient(), patch.object(observer.subprocess, 'Popen', wraps=actual_popen) as seen:
            ciphertext = observer.encrypt_payload(plaintext, self.deadline())
        self.assertEqual(self.decrypt(ciphertext), plaintext)
        self.assertNotIn(CANARY.encode(), ciphertext)
        args = seen.call_args
        self.assertEqual(args.args[0][:-1], observer.CMS_PREFIX)
        self.assertEqual(args.args[0][-1], '/proc/self/fd/' + str(args.kwargs['pass_fds'][0]))
        self.assertEqual(args.kwargs['env']['OPENSSL_CONF'], '/dev/null')
        self.assertEqual(args.kwargs['stderr'], subprocess.DEVNULL)
        self.assertEqual(args.kwargs['stdin'], subprocess.PIPE)
        self.assertEqual(len(args.kwargs['pass_fds']), 1)
        self.assertFalse(args.kwargs['shell'])

    def test_embedded_production_certificate_has_exact_approved_digest(self):
        self.assertEqual(observer.CERTIFICATE_SHA256, 'e42c315d5772335d5ffe32e2f8da221a7a3c40f1e898550fa272da7555e79cad')
        self.assertEqual(hashlib.sha256(observer.recipient_certificate()).hexdigest(), observer.CERTIFICATE_SHA256)

    def test_changed_certificate_stops_before_collecting_names(self):
        output = io.StringIO()
        with patch.object(observer, 'CERTIFICATE_BASE64', base64.b64encode(b'wrong certificate').decode()), \
                patch.object(observer, 'observe_parent', side_effect=AssertionError('private collection before recipient')), \
                contextlib.redirect_stdout(output):
            code = observer.main()
        rows = [json.loads(line) for line in output.getvalue().splitlines()]
        self.assertEqual(code, 1)
        self.assertEqual(rows[-1]['errorCode'], 'certificate_changed')
        self.assertFalse(rows[-1]['encrypted'])

    def test_payload_bound_stops_before_memfd_or_process(self):
        with patch.object(observer, 'PRIVATE_LIMIT', 3), \
                patch.object(observer.os, 'memfd_create', side_effect=AssertionError('unbounded payload')):
            with self.assertRaisesRegex(observer.ObservationError, 'payload_bound'):
                observer.encrypt_payload(b'1234', self.deadline())

    def test_main_public_success_has_no_names_and_decrypts_the_complete_private_json(self):
        for parent in ('opt', 'var/lib'):
            (self.root / parent / CANARY).write_bytes(b'not read')
        output = io.StringIO()
        with self.mapped_root(), self.ephemeral_recipient(), patch.object(observer, 'run_du', side_effect=self.du_fixture), \
                patch('builtins.open', side_effect=AssertionError('file body')), \
                patch.object(observer.os, 'unlink', side_effect=AssertionError('host deletion')), \
                contextlib.redirect_stdout(output):
            code = observer.main()
        raw = output.getvalue()
        self.assertEqual(code, 0)
        self.assertNotIn(CANARY, raw)
        self.assertNotIn('not read', raw)
        rows = [json.loads(line) for line in raw.splitlines()]
        self.assertEqual(len(rows), 7)
        self.assertEqual(rows[0]['parents'], ['/opt', '/var', '/var/lib', '/var/www'])
        self.assertEqual(rows[0]['maximumDuCommands'], 4)
        self.assertEqual(tuple(rows[0][key] for key in ('overallTimeoutSeconds', 'encryptionBudgetSeconds',
                                                      'duTimeoutSeconds', 'duOutputLimit', 'maximumRowsPerParent')),
                         (180, 15, 60, 128 * 1024, 256))
        encrypted = next(row for row in rows if row['event'] == 'service_disk_encrypted')
        ciphertext = base64.b64decode(encrypted['ciphertextBase64'], validate=True)
        self.assertEqual(hashlib.sha256(ciphertext).hexdigest(), encrypted['ciphertextSha256'])
        private = json.loads(self.decrypt(ciphertext))
        self.assertEqual([row['parent'] for row in private['parents']], list(observer.PARENTS))
        self.assertTrue(any(entry['name'] == CANARY for row in private['parents'] for entry in row['entries']))
        self.assertTrue(all(not row['cleanupAuthority'] and not row['releaseAuthority'] for row in rows))
        self.assertEqual(rows[-1]['diskWrites'], 0)
        self.assertTrue(rows[-1]['inventoryComplete'])

    def test_partial_inventory_stays_private_and_unknown_without_plaintext_fallback(self):
        (self.root / 'opt' / CANARY).touch()
        output = io.StringIO()
        with self.mapped_root(), self.ephemeral_recipient(), \
                patch.object(observer, 'run_du', side_effect=observer.ObservationError('command_failed')), \
                contextlib.redirect_stdout(output):
            code = observer.main()
        raw = output.getvalue()
        self.assertEqual(code, 0)
        self.assertNotIn(CANARY, raw)
        rows = [json.loads(line) for line in raw.splitlines()]
        self.assertFalse(rows[-1]['inventoryComplete'])
        self.assertTrue(all(row['duAllocatedBytes'] is None for row in rows if row['event'] == 'service_disk_parent'))
        private = json.loads(self.decrypt(base64.b64decode(next(row['ciphertextBase64'] for row in rows if row['event'] == 'service_disk_encrypted'))))
        self.assertTrue(any(entry['name'] == CANARY for row in private['parents'] for entry in row['entries']))

    def test_encryption_exception_never_prints_collected_names_or_exception_text(self):
        (self.root / 'opt' / CANARY).touch()
        output = io.StringIO()
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=self.du_fixture), \
                patch.object(observer, 'encrypt_payload', side_effect=RuntimeError(CANARY)), \
                contextlib.redirect_stdout(output):
            code = observer.main()
        raw = output.getvalue()
        self.assertEqual(code, 1)
        self.assertNotIn(CANARY, raw)
        rows = [json.loads(line) for line in raw.splitlines()]
        self.assertFalse(any(row['event'] == 'service_disk_encrypted' for row in rows))
        self.assertEqual(rows[-1]['errorCode'], 'unavailable')
        self.assertFalse(rows[-1]['encrypted'])

    def test_encryption_stdout_is_bounded_and_certificate_memfd_is_sealed(self):
        def check(operation, fd, deadline, plaintext):
            self.assertEqual(operation, 'encrypt')
            with self.assertRaises(OSError):
                os.write(fd, b'mutation')
            return b'0' * 33
        with self.ephemeral_recipient(), patch.object(observer, 'CIPHER_LIMIT', 32), \
                patch.object(observer, 'run_process', side_effect=check):
            with self.assertRaisesRegex(observer.ObservationError, 'encryption_failed'):
                observer.encrypt_payload(b'private', self.deadline())

    def test_actual_cms_large_input_uses_bounded_bidirectional_pipes(self):
        plaintext = (CANARY.encode() + b'\n') * 7000
        with self.ephemeral_recipient():
            ciphertext = observer.encrypt_payload(plaintext, self.deadline())
        self.assertGreater(len(plaintext), 128 * 1024)
        self.assertEqual(self.decrypt(ciphertext), plaintext)

    def test_actual_cms_stdout_limit_stops_without_returning_partial_ciphertext(self):
        with self.ephemeral_recipient(), patch.object(observer, 'CIPHER_LIMIT', 16):
            with self.assertRaisesRegex(observer.ObservationError, '^output_bound$'):
                observer.encrypt_payload(b'private payload', self.deadline())


if __name__ == '__main__':
    unittest.main()

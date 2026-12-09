import contextlib
import importlib.util
import io
import json
import os
from pathlib import Path
import stat
import subprocess
import tempfile
import time
import unittest
from unittest.mock import patch


SCRIPT = Path(__file__).resolve().parents[1] / 'scripts/europe-disk-cache-capacity.py'
spec = importlib.util.spec_from_file_location('europe_disk_cache_capacity', SCRIPT)
observer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(observer)


class FakeProcess:
    def __init__(self, data=b'', exit_code=0, keep_open=False):
        read_fd, write_fd = os.pipe()
        self.stdout = os.fdopen(read_fd, 'rb', buffering=0)
        if data:
            os.write(write_fd, data)
        self.writer = write_fd if keep_open else None
        if not keep_open:
            os.close(write_fd)
        self.returncode = None
        self.exit_code = exit_code
        self.killed = False

    def poll(self):
        return self.returncode

    def wait(self, timeout):
        if self.returncode is None:
            self.returncode = self.exit_code
        return self.returncode

    def kill(self):
        self.killed = True
        self.returncode = -9
        if self.writer is not None:
            os.close(self.writer)
            self.writer = None


class FixedFilesystem(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.base = Path(self.temporary.name)
        for path in (*observer.ROOT_PATHS, *observer.CACHE_PATHS):
            (self.base / path.lstrip('/')).mkdir(parents=True, exist_ok=True)
        self.real_open = os.open
        self.calls = []

    @contextlib.contextmanager
    def mapped_root(self):
        def open_at(path, flags, *args, **kwargs):
            self.calls.append((path, flags, kwargs.get('dir_fd')))
            return self.real_open(self.base if path == '/' else path, flags, *args, **kwargs)
        with patch.object(observer.os, 'open', side_effect=open_at):
            yield

    def deadline(self):
        return time.monotonic() + 10

    def root_output(self):
        return b''.join(str(10000 + index).encode() + b'\t' + path.encode() + b'\0'
                        for index, path in enumerate(observer.ROOT_PATHS))


class DirectorySafety(FixedFilesystem):
    def test_all_fixed_ancestors_open_without_following_symlinks_or_file_bodies(self):
        with self.mapped_root(), patch('builtins.open', side_effect=AssertionError('file body read')):
            pin = observer.pin_directory('/var/cache/apt/archives')
            try:
                self.assertTrue(observer.directory_stable(pin))
                self.assertEqual(pin['device'], self.base.stat().st_dev)
            finally:
                os.close(pin['fd'])
        self.assertTrue(self.calls)
        self.assertTrue(all(flags == observer.DIRECTORY_FLAGS for _, flags, _ in self.calls))
        self.assertTrue(all(flags & os.O_NOFOLLOW and flags & os.O_DIRECTORY for _, flags, _ in self.calls))

    def test_unknown_path_cannot_open_a_directory(self):
        with patch.object(observer.os, 'open', side_effect=AssertionError('unexpected open')):
            with self.assertRaises(observer.ObservationError):
                observer.pin_directory('/root/private-secret')

    def test_leaf_and_ancestor_symlinks_never_reach_du(self):
        target = self.base / 'root/.npm'
        target.rmdir()
        target.symlink_to(self.base / 'root/.cache')
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=AssertionError('symlink traversal')):
            result = observer.observe_cache('/root/.npm', self.deadline(), self.base.stat().st_dev)
        self.assertEqual(result['status'], 'symlink')
        self.assertIsNone(result['allocatedBytes'])
        target.unlink()
        (self.base / 'root/.cache').rmdir()
        (self.base / 'root').rmdir()
        (self.base / 'root').symlink_to(self.base / 'home')
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=AssertionError('ancestor traversal')):
            result = observer.observe_cache('/root/.cache', self.deadline(), self.base.stat().st_dev)
        self.assertEqual(result['status'], 'symlink')
        self.assertIsNone(result['allocatedBytes'])

    def test_missing_and_non_directory_are_unknown_not_zero(self):
        target = self.base / 'root/.npm'
        target.rmdir()
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=AssertionError('absent traversal')):
            result = observer.observe_cache('/root/.npm', self.deadline(), self.base.stat().st_dev)
        self.assertEqual(result['status'], 'missing')
        self.assertIsNone(result['allocatedBytes'])
        target.write_bytes(b'private payload')
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=AssertionError('file body')):
            result = observer.observe_cache('/root/.npm', self.deadline(), self.base.stat().st_dev)
        self.assertEqual(result['status'], 'not_directory')
        self.assertIsNone(result['allocatedBytes'])

    def test_permission_error_is_bounded_unknown_without_exception_text(self):
        with patch.object(observer, 'pin_directory', side_effect=observer.ObservationError('unavailable')):
            result = observer.observe_cache('/root/.cache', self.deadline(), 1)
        self.assertEqual(result['status'], 'unavailable')
        self.assertFalse(result['measurementComplete'])
        self.assertIsNone(result['allocatedBytes'])

    def test_replaced_directory_cannot_publish_its_old_measurement(self):
        target = self.base / 'root/.cache'
        def replacement(path, pin, deadline):
            self.assertEqual(path, '/root/.cache')
            target.rename(self.base / 'root/old-cache')
            target.mkdir()
            return b'8192\t.\0'
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=replacement):
            result = observer.observe_cache('/root/.cache', self.deadline(), self.base.stat().st_dev)
        self.assertEqual(result['status'], 'unstable')
        self.assertIsNone(result['allocatedBytes'])

    def test_same_path_cache_aggregation_has_no_cleanup_authority(self):
        with self.mapped_root(), patch.object(observer, 'run_du', return_value=b'8192\t.\0'):
            result = observer.observe_cache('/root/.cache', self.deadline(), self.base.stat().st_dev)
        self.assertTrue(result['measurementComplete'])
        self.assertTrue(result['sameFilesystemAsRoot'])
        self.assertEqual(result['allocatedBytes'], 8192)
        self.assertIsNone(result['logicalBytes'])
        self.assertTrue(result['nonAdditive'])
        self.assertFalse(result['atomicSnapshot'])


class DuBoundaries(FixedFilesystem):
    def call(self, path, process):
        with self.mapped_root():
            pin = observer.pin_directory(path)
        try:
            with patch.object(observer.subprocess, 'Popen', return_value=process) as popen:
                result = observer.run_du(path, pin, self.deadline())
                invocation = popen.call_args
                return result, invocation
        finally:
            os.close(pin['fd'])

    def test_fixed_root_and_cache_argv_with_empty_stdin_no_shell_and_no_environment_secrets(self):
        for path, expected, data in [('/', observer.ROOT_COMMAND, b'100\t/\0'),
                                     ('/root/.cache', observer.CACHE_COMMAND, b'200\t.\0')]:
            with self.subTest(path=path), patch.dict(os.environ, {'SECRET_API_KEY': 'never-inherit'}):
                result, invocation = self.call(path, FakeProcess(data))
                self.assertEqual(result, data)
                self.assertEqual(invocation.args, (expected,))
                kw = invocation.kwargs
                self.assertEqual(kw['env'], {'LC_ALL': 'C', 'LANG': 'C', 'PATH': '/usr/bin:/bin'})
                self.assertEqual(kw['stdin'], subprocess.DEVNULL)
                self.assertEqual(kw['stderr'], subprocess.DEVNULL)
                self.assertFalse(kw['shell'])
                self.assertTrue(kw['close_fds'])
                self.assertEqual(kw['cwd'], '/proc/self/fd/' + str(kw['pass_fds'][0]))
                self.assertEqual(len(kw['pass_fds']), 1)

    def test_arbitrary_path_or_mismatched_pin_cannot_start_a_process(self):
        with patch.object(observer.subprocess, 'Popen', side_effect=AssertionError('unknown command')):
            for path, pin in [('/secrets', {'path': '/secrets'}),
                              ('/root/.npm', {'path': '/home'})]:
                with self.assertRaises(observer.ObservationError):
                    observer.run_du(path, pin, self.deadline())

    def test_nonzero_exit_discards_plausible_partial_sizes(self):
        with self.assertRaisesRegex(observer.ObservationError, 'command_failed'):
            self.call('/', FakeProcess(b'123\t/\0', exit_code=1))

    def test_stdout_bound_terminates_only_owned_child(self):
        process = FakeProcess(b'1' * 33, keep_open=True)
        with patch.object(observer, 'OUTPUT_LIMIT', 32):
            with self.assertRaisesRegex(observer.ObservationError, 'output_bound'):
                self.call('/', process)
        self.assertTrue(process.killed)

    def test_command_timeout_does_not_retry_and_reaps_owned_child(self):
        process = FakeProcess(keep_open=True)
        with patch.object(observer, 'ROOT_SECONDS', 0.02):
            with self.assertRaisesRegex(observer.ObservationError, 'timeout'):
                self.call('/', process)
        self.assertTrue(process.killed)

    def test_cache_has_its_own_timeout_and_cleanup_exit_race_stays_unknown(self):
        process = FakeProcess(keep_open=True)
        original_kill = process.kill
        def exited_during_kill():
            original_kill()
            raise ProcessLookupError('private child diagnostic')
        process.kill = exited_during_kill
        with patch.object(observer, 'CACHE_SECONDS', 0.02):
            with self.assertRaisesRegex(observer.ObservationError, '^timeout$'):
                self.call('/root/.cache', process)
        self.assertTrue(process.killed)

    def test_overall_deadline_forbids_new_processes(self):
        with patch.object(observer.subprocess, 'Popen', side_effect=AssertionError('late command')):
            with self.assertRaisesRegex(observer.ObservationError, 'deadline'):
                observer.run_du('/', {'path': '/', 'fd': 12}, time.monotonic() - 1)

    def test_spawn_error_never_exposes_error_message(self):
        with self.mapped_root():
            pin = observer.pin_directory('/')
        try:
            with patch.object(observer.subprocess, 'Popen', side_effect=OSError('private-token-123')):
                with self.assertRaisesRegex(observer.ObservationError, '^unavailable$'):
                    observer.run_du('/', pin, self.deadline())
        finally:
            os.close(pin['fd'])


class DuParsing(FixedFilesystem):
    def test_root_parser_filters_discovered_private_names_and_newline_injection(self):
        raw = self.root_output() + b'300\t/root/private-key\0' + b'900\t/private\n123\t/root\0'
        result = observer.parse_du(raw, True)
        self.assertEqual(set(result), set(observer.ROOT_PATHS))
        self.assertNotIn('private', json.dumps(result))

    def test_cache_parser_accepts_only_dot_and_exact_single_record(self):
        self.assertEqual(observer.parse_du(b'4096\t.\0', False), {'.': 4096})
        for raw in [b'4096\t/root/.cache\0', b'1\t.\0' + b'2\tprivate\0', b'4096\t.\n']:
            with self.assertRaises(observer.ObservationError):
                observer.parse_du(raw, False)

    def test_duplicates_bad_numbers_truncation_and_row_bound_fail_closed(self):
        for raw in [b'1\t/\0' + b'2\t/\0', b'-1\t/\0', b'9007199254740992\t/\0',
                    b'1\t/usr\0', b'123\t/', b'junk\0']:
            with self.subTest(raw=raw), self.assertRaises(observer.ObservationError):
                observer.parse_du(raw, True)
        with patch.object(observer, 'ROOT_ROW_LIMIT', 1):
            with self.assertRaises(observer.ObservationError):
                observer.parse_du(b'1\t/usr\0' + b'2\t/\0', True)

    def test_one_failed_root_pass_invalidates_all_present_root_totals(self):
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=observer.ObservationError('command_failed')):
            rows, _ = observer.observe_root(self.deadline())
        self.assertEqual(len(rows), len(observer.ROOT_PATHS))
        self.assertTrue(all(row['allocatedBytes'] is None and not row['measurementComplete'] for row in rows))

    def test_missing_root_output_row_is_unknown_without_invented_zero(self):
        raw = b'100\t/\0'
        with self.mapped_root(), patch.object(observer, 'run_du', return_value=raw):
            rows, _ = observer.observe_root(self.deadline())
        root = next(row for row in rows if row['path'] == '/')
        other = next(row for row in rows if row['path'] == '/usr')
        self.assertEqual(root['allocatedBytes'], 100)
        self.assertEqual(other['status'], 'invalid_output')
        self.assertIsNone(other['allocatedBytes'])

    def test_a_different_root_filesystem_is_not_counted_as_zero(self):
        real_pin = observer.pin_directory
        def changed_device(path):
            value = real_pin(path)
            if path == '/usr':
                value['device'] += 1
            return value
        with self.mapped_root(), patch.object(observer, 'pin_directory', side_effect=changed_device), \
                patch.object(observer, 'run_du', return_value=self.root_output()):
            rows, _ = observer.observe_root(self.deadline())
        result = next(row for row in rows if row['path'] == '/usr')
        self.assertEqual(result['status'], 'other_filesystem')
        self.assertFalse(result['sameFilesystemAsRoot'])
        self.assertIsNone(result['allocatedBytes'])


class SwapMetadata(FixedFilesystem):
    def test_sparse_swap_logical_and_allocated_sizes_remain_distinct_without_body_reads(self):
        target = self.base / 'swap.img'
        with target.open('wb') as stream:
            stream.truncate(8 * 1024 * 1024)
        before = target.stat()
        with self.mapped_root(), patch('builtins.open', side_effect=AssertionError('file read')), \
                patch.object(observer, 'run_du', side_effect=AssertionError('swap du')):
            result = observer.observe_swap('/swap.img', self.deadline(), self.base.stat().st_dev)
        self.assertEqual(result['logicalBytes'], 8 * 1024 * 1024)
        self.assertEqual(result['allocatedBytes'], before.st_blocks * 512)
        self.assertLess(result['allocatedBytes'], result['logicalBytes'])
        self.assertTrue(result['measurementComplete'])

    def test_missing_swap_has_unknown_sizes(self):
        with self.mapped_root():
            result = observer.observe_swap('/swapfile', self.deadline(), self.base.stat().st_dev)
        self.assertEqual(result['status'], 'missing')
        self.assertIsNone(result['allocatedBytes'])
        self.assertIsNone(result['logicalBytes'])

    def test_swap_symlink_fifo_and_hardlink_are_not_eligible_measurements(self):
        target = self.base / 'swap.img'
        secret = self.base / 'private-file'
        secret.write_bytes(b'credential-private-contents')
        for kind in ['symlink', 'fifo', 'hardlink']:
            with self.subTest(kind=kind):
                if kind == 'symlink':
                    target.symlink_to(secret)
                elif kind == 'fifo':
                    os.mkfifo(target)
                else:
                    os.link(secret, target)
                with self.mapped_root():
                    result = observer.observe_swap('/swap.img', self.deadline(), self.base.stat().st_dev)
                self.assertEqual(result['status'], {'symlink': 'symlink', 'fifo': 'not_regular', 'hardlink': 'hardlink'}[kind])
                self.assertIsNone(result['allocatedBytes'])
                self.assertNotIn('credential', json.dumps(result))
                target.unlink()

    def test_swap_metadata_change_is_not_an_exact_size(self):
        target = self.base / 'swap.img'
        target.write_bytes(b'fixture')
        real_stat = os.stat
        calls = 0
        def changing(path, *args, **kwargs):
            nonlocal calls
            if path == 'swap.img':
                calls += 1
                if calls == 2:
                    target.write_bytes(b'changed fixture')
            return real_stat(path, *args, **kwargs)
        with self.mapped_root(), patch.object(observer.os, 'stat', side_effect=changing):
            result = observer.observe_swap('/swap.img', self.deadline(), self.base.stat().st_dev)
        self.assertEqual(result['status'], 'unstable')
        self.assertIsNone(result['allocatedBytes'])


class AggregateProtocol(FixedFilesystem):
    def test_main_emits_only_fixed_safe_paths_and_metadata_with_six_commands_at_most(self):
        seen = []
        def run(path, pin, deadline):
            seen.append(path)
            return self.root_output() + b'1234\t/secret-directory\0' if path == '/' else b'4096\t.\0'
        output = io.StringIO()
        with self.mapped_root(), patch.object(observer, 'run_du', side_effect=run), \
                patch('builtins.open', side_effect=AssertionError('payload read')), \
                patch.object(observer.os, 'unlink', side_effect=AssertionError('deletion')), \
                patch.object(observer.os, 'chmod', side_effect=AssertionError('filesystem mutation')), \
                contextlib.redirect_stdout(output):
            observer.main()
        raw = output.getvalue()
        rows = [json.loads(line) for line in raw.splitlines()]
        self.assertNotIn('secret', raw)
        self.assertEqual(seen, ['/', *observer.CACHE_PATHS])
        self.assertEqual(len(rows), 2 + len(observer.ROOT_PATHS) + len(observer.CACHE_PATHS) + len(observer.SWAP_PATHS))
        self.assertTrue(all(row['readOnly'] and row['inventoryOnly'] for row in rows))
        self.assertTrue(all(not row['releaseAuthority'] and not row['cleanupAuthority'] for row in rows))
        self.assertEqual(rows[-1]['unknownMeasurements'], 2)
        self.assertFalse(rows[-1]['inventoryComplete'])
        for field in ['fileBodyReads', 'fileWrites', 'deletions', 'providerRequests', 'dockerMutations']:
            self.assertEqual(rows[-1][field], 0)
        emitted_paths = {row['path'] for row in rows if row['event'] == 'disk_cache_path'}
        self.assertEqual(emitted_paths, set((*observer.ROOT_PATHS, *observer.CACHE_PATHS, *observer.SWAP_PATHS)))

    def test_expired_global_budget_produces_unknown_rows_without_new_commands(self):
        output = io.StringIO()
        with patch.object(observer, 'OVERALL_SECONDS', 0), \
                patch.object(observer, 'run_du', side_effect=AssertionError('late du')), \
                patch.object(observer, 'pin_directory', side_effect=AssertionError('late metadata')), \
                contextlib.redirect_stdout(output):
            observer.main()
        rows = [json.loads(line) for line in output.getvalue().splitlines()]
        paths = [row for row in rows if row['event'] == 'disk_cache_path']
        self.assertTrue(all(row['status'] == 'deadline' and row['allocatedBytes'] is None for row in paths))
        self.assertFalse(rows[-1]['withinDeadline'])


if __name__ == '__main__':
    unittest.main()

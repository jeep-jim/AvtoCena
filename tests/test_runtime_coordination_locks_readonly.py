import errno
import importlib.util
import io
import json
import os
from pathlib import Path
import stat
import tempfile
import types
import unittest
from unittest import mock

SOURCE = Path(__file__).resolve().parents[1] / 'scripts/catalog-next/runtime-coordination-locks-readonly-host.py'
spec = importlib.util.spec_from_file_location('coordination_locks_readonly', SOURCE)
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)


class FixedLocalIO:
    """Real inode/FD checks in an isolated test tree; no production paths open."""
    def __init__(self, root):
        self.root, self.fds, self.calls = root, set(), []
        self.before_stat = self.before_open = self.after_fstat = None

    @staticmethod
    def root_owned_fixture(info):
        # The executor's temporary files belong to its unprivileged UID. Map
        # that test owner to the fixed production root UID; inode/type/mode,
        # link count and timestamps remain actual filesystem observations.
        fields = {name: getattr(info, name) for name in dir(info) if name.startswith('st_')}
        fields['st_uid'] = 0
        return types.SimpleNamespace(**fields)

    def open(self, name, flags, *, dir_fd=None):
        assert name in ('/', 'run', 'lock', *[row[1] for row in host.LOCKS])
        assert not flags & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND)
        assert flags & os.O_NOFOLLOW and flags & os.O_NONBLOCK and flags & os.O_CLOEXEC
        self.calls.append(('open', name))
        if self.before_open:
            self.before_open(name)
        fd = os.open(self.root if name == '/' else name, flags, dir_fd=dir_fd)
        self.fds.add(fd)
        return fd

    def stat(self, name, *, dir_fd, follow_symlinks):
        assert follow_symlinks is False
        assert name in ('run', 'lock', *[row[1] for row in host.LOCKS])
        self.calls.append(('stat', name))
        if self.before_stat:
            self.before_stat(name)
        return self.root_owned_fixture(os.stat(name, dir_fd=dir_fd, follow_symlinks=False))

    def fstat(self, fd):
        assert fd in self.fds
        info = self.root_owned_fixture(os.fstat(fd))
        return self.after_fstat(info) if self.after_fstat else info

    def close(self, fd):
        os.close(fd)
        self.fds.remove(fd)


class ReadonlyTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='coordination-locks-test-')
        self.root = Path(self.temp.name)
        (self.root / 'run/lock').mkdir(parents=True)
        (self.root / 'run').chmod(0o755)
        self.folder = self.root / 'run/lock'
        self.folder.chmod(0o1777)
        self.io = FixedLocalIO(self.root)
        self.runtime = self.folder / host.LOCKS[0][1]
        self.staging = self.folder / host.LOCKS[1][1]
        for filename in (self.runtime, self.staging):
            filename.write_bytes(b'PRIVATE_CONTENT_CANARY_must_not_be_read')
            filename.chmod(0o600)

    def tearDown(self):
        self.assertEqual(self.io.fds, set(), 'every owned descriptor is closed')
        self.temp.cleanup()

    def observe(self):
        value = host.observe(self.io)
        raw = json.dumps(value)
        self.assertLess(len(raw), host.MAX_OUTPUT_BYTES)
        self.assertNotIn('PRIVATE_CONTENT_CANARY', raw)
        self.assertNotIn(str(self.root), raw)
        self.assertNotIn('/run/', raw)
        for key in ('fileBodiesRead', 'filesystemWrites', 'lockAcquisitions', 'dockerRequests',
                    'providerRequests', 'serviceCommands'):
            self.assertEqual(value[key], 0)
        self.assertFalse(value['releaseAuthority'])
        self.assertFalse(value['writerQuiescenceVerified'])
        return value

    def test_both_real_files_are_observed_without_reading_bodies_or_acquiring_locks(self):
        with mock.patch.object(os, 'read', side_effect=AssertionError('body read')):
            value = self.observe()
        self.assertTrue(value['completed'])
        self.assertTrue(value['locksReady'])
        self.assertEqual([row['status'] for row in value['locks']], ['present', 'present'])
        self.assertEqual([x[1] for x in self.io.calls if x[0] == 'open'],
                         ['/', 'run', 'lock', host.LOCKS[0][1], host.LOCKS[1][1]])

    def test_missing_staging_is_successful_observation_not_ready(self):
        self.staging.unlink()
        value = self.observe()
        self.assertTrue(value['completed'])
        self.assertFalse(value['locksReady'])
        self.assertEqual(value['locks'][1]['status'], 'missing')
        self.assertEqual(value['locks'][1]['errno'], errno.ENOENT)

    def test_both_missing_are_observed_without_creating_files(self):
        self.staging.unlink(); self.runtime.unlink()
        value = self.observe()
        self.assertTrue(value['completed'])
        self.assertEqual([row['status'] for row in value['locks']], ['missing', 'missing'])
        self.assertEqual(list(self.folder.iterdir()), [])

    def test_symlink_file_is_unsafe_and_never_followed(self):
        self.runtime.unlink(); self.runtime.symlink_to('/PRIVATE_TARGET_CANARY')
        value = self.observe()
        self.assertEqual(value['locks'][0]['reason'], 'not_regular')
        self.assertNotIn(('open', self.runtime.name), self.io.calls)

    def test_fifo_is_metadata_only_and_never_opened(self):
        self.runtime.unlink(); os.mkfifo(self.runtime, 0o600)
        value = self.observe()
        self.assertEqual(value['locks'][0]['status'], 'unsafe')
        self.assertNotIn(('open', self.runtime.name), self.io.calls)

    def test_hard_link_is_observed_unsafe(self):
        os.link(self.runtime, self.folder / 'unread-canary')
        self.assertEqual(self.observe()['locks'][0]['reason'], 'multiple_links')

    def test_writable_lock_is_observed_unsafe(self):
        self.runtime.chmod(0o666)
        value = self.observe()
        self.assertEqual(value['locks'][0]['reason'], 'writable_by_others')
        self.assertTrue(value['completed'])
        self.assertFalse(value['locksReady'])

    def test_parent_symlink_is_refused_without_following(self):
        self.folder.rename(self.root / 'held')
        self.folder.symlink_to(self.root / 'held', target_is_directory=True)
        value = self.observe()
        self.assertFalse(value['completed'])
        self.assertEqual(value['errorCode'], 'parent_unsafe')

    def test_missing_parent_remains_unknown_not_two_absent_locks(self):
        self.folder.rename(self.root / 'held')
        value = self.observe()
        self.assertFalse(value['completed'])
        self.assertEqual(value['errorCode'], 'parent_unavailable')
        self.assertTrue(all(row['status'] == 'unavailable' for row in value['locks']))

    def test_existing_file_permission_error_is_unknown_and_sanitized(self):
        def denied(name):
            if name == self.runtime.name:
                raise PermissionError(errno.EACCES, 'PRIVATE_ERROR_CANARY', '/PRIVATE_PATH')
        self.io.before_open = denied
        value = self.observe()
        self.assertFalse(value['completed'])
        self.assertEqual(value['locks'][0]['reason'], 'permission_denied')
        self.assertNotIn('PRIVATE', json.dumps(value))

    def test_file_removed_between_stat_and_open_is_unknown(self):
        def remove(name):
            if name == self.runtime.name:
                self.runtime.unlink()
        self.io.before_open = remove
        value = self.observe()
        self.assertEqual(value['locks'][0]['status'], 'unavailable')
        self.assertFalse(value['completed'])

    def test_same_name_replacement_while_second_lock_is_read_is_detected(self):
        changed = False
        def replace(name):
            nonlocal changed
            if name == self.staging.name and not changed:
                changed = True
                self.runtime.rename(self.folder / 'old')
                self.runtime.write_bytes(b'other'); self.runtime.chmod(0o600)
        self.io.before_stat = replace
        value = self.observe()
        self.assertFalse(value['completed'])
        self.assertEqual(value['locks'][0]['status'], 'changed')
        self.assertEqual(value['locks'][0]['reason'], 'path_changed')

    def test_missing_file_appears_before_final_boundary(self):
        self.runtime.unlink()
        created = False
        def appear(name):
            nonlocal created
            if name == self.staging.name and not created:
                created = True
                self.runtime.write_bytes(b'new'); self.runtime.chmod(0o600)
        self.io.before_stat = appear
        value = self.observe()
        self.assertFalse(value['completed'])
        self.assertEqual(value['locks'][0]['status'], 'changed')

    def test_parent_inode_replacement_is_detected(self):
        changed = False
        def replace(name):
            nonlocal changed
            if name == self.staging.name and not changed:
                changed = True
                self.folder.rename(self.root / 'old-lock')
                self.folder.mkdir(); self.folder.chmod(0o1777)
        self.io.before_stat = replace
        value = self.observe()
        self.assertFalse(value['completed'])
        self.assertTrue(all(row['reason'] == 'parent_changed' for row in value['locks']))

    def test_nonroot_parent_is_refused(self):
        def changed(info):
            fields = {name: getattr(info, name) for name in dir(info) if name.startswith('st_')}
            if stat.S_ISDIR(info.st_mode):
                fields['st_uid'] = 1000
            return types.SimpleNamespace(**fields)
        self.io.after_fstat = changed
        value = self.observe()
        self.assertFalse(value['completed'])
        self.assertIn(value['errorCode'], ('parent_changed', 'parent_unsafe'))

    def test_fstat_failure_closes_even_first_parent_descriptor(self):
        def failure(_info):
            raise OSError(errno.EIO, 'PRIVATE_CANARY')
        self.io.after_fstat = failure
        value = self.observe()
        self.assertFalse(value['completed'])
        self.assertEqual(value['errorCode'], 'parent_unavailable')

    def test_deadline_stops_before_next_lock_and_closes_descriptors(self):
        def expired(name):
            if name == self.runtime.name:
                raise host.Refused('deadline')
        self.io.before_open = expired
        value = self.observe()
        self.assertEqual(value['errorCode'], 'deadline')
        self.assertNotIn(('open', self.staging.name), self.io.calls)

    def test_public_entry_emits_only_the_bounded_schema(self):
        value = self.observe()
        sink = types.SimpleNamespace(buffer=io.BytesIO())
        with mock.patch.object(host, 'observe', return_value=value), mock.patch.object(host.sys, 'stdout', sink):
            self.assertEqual(host.host_main(), 0)
        self.assertEqual(json.loads(sink.buffer.getvalue()), value)


if __name__ == '__main__':
    unittest.main()

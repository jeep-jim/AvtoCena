import contextlib
import fcntl
import importlib.util
import os
from pathlib import Path
import stat
import tempfile
import time
import unittest
from unittest.mock import patch

SOURCE = Path(__file__).resolve().parents[1] / 'scripts/catalog-next/runtime-lock-bootstrap-host.py'
spec = importlib.util.spec_from_file_location('runtime_lock_bootstrap', SOURCE)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class BootstrapTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.lock = self.root / 'avtocena-runtime-change.lock'
        self.config = self.root / 'avtocena-runtime-change.conf'
        self.stack = contextlib.ExitStack()
        self.addCleanup(self.temp.cleanup)
        self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.object(m, 'LOCK', str(self.lock)))
        self.stack.enter_context(patch.object(m, 'BOOT_CONFIG', str(self.config)))
        self.stack.enter_context(patch.object(m, 'ROOT_UID', os.geteuid()))
        self.stack.enter_context(patch.object(m.os, 'getegid', return_value=os.geteuid()))
        self.stack.enter_context(patch.object(m, 'parent_directory', side_effect=self.parents))
        self.snapshot = self.stack.enter_context(patch.object(m, 'runtime_snapshot', return_value={'runtime': m.RUNTIME}))
        self.scanner = self.stack.enter_context(patch.object(m, 'scan_lock_fds', side_effect=lambda expected, _: {
            'processes': 1, 'threads': 1, 'fds': 1, 'vanished': 0, 'matching': 1 if expected is not None else 0}))

    def parents(self, filename):
        fd = os.open(self.root, m.OPEN | os.O_DIRECTORY)
        return [(fd, None, None)]

    def test_creates_only_two_files_and_existing_valid_second_run_is_noop(self):
        original_open, writes = os.open, []
        def record_open(filename, flags, *args, **kwargs):
            if flags & (os.O_CREAT | os.O_TRUNC | os.O_WRONLY | os.O_RDWR):
                writes.append((filename, flags))
            return original_open(filename, flags, *args, **kwargs)
        with patch.object(m.os, 'open', side_effect=record_open):
            report = m.run()
        self.assertTrue(report['completed'], report)
        self.assertEqual((report['lockCreated'], report['bootConfigCreated']), (1, 1))
        self.assertEqual([row[0] for row in writes], [self.lock.name, self.config.name])
        self.assertTrue(all(flags & os.O_EXCL and flags & os.O_NOFOLLOW and not flags & os.O_TRUNC for _, flags in writes))
        self.assertEqual(stat.S_IMODE(self.lock.stat().st_mode), 0o600)
        self.assertEqual(stat.S_IMODE(self.config.stat().st_mode), 0o644)
        self.assertEqual(self.lock.read_bytes(), b'')
        self.assertEqual(self.config.read_bytes(), m.BOOT_BYTES)
        self.assertEqual(m.BOOT_BYTES, (SOURCE.parents[2] / 'operations/runtime-lock/avtocena-runtime-change.conf').read_bytes())
        before = [(p.stat().st_ino, p.stat().st_mtime_ns, p.read_bytes()) for p in (self.lock, self.config)]
        self.assertEqual(self.snapshot.call_count, 2)
        self.assertEqual(self.scanner.call_count, 2)
        self.assertIsNone(self.scanner.call_args_list[0].args[0])
        report2 = m.run()
        self.assertTrue(report2['completed'], report2)
        self.assertEqual((report2['lockCreated'], report2['bootConfigCreated']), (0, 0))
        self.assertEqual(before, [(p.stat().st_ino, p.stat().st_mtime_ns, p.read_bytes()) for p in (self.lock, self.config)])

    def test_busy_existing_inode_refuses_without_truncating_or_creating_config(self):
        self.lock.write_bytes(b'preserved')
        fd = os.open(self.lock, os.O_RDONLY)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            report = m.run()
        finally:
            os.close(fd)
        self.assertFalse(report['completed'])
        self.assertEqual(self.lock.read_bytes(), b'preserved')
        self.assertFalse(self.config.exists())
        self.assertEqual((report['lockCreated'], report['bootConfigCreated']), (0, 0))

    def test_symlink_hardlink_and_writable_existing_locks_refuse(self):
        other = self.root / 'other'
        other.write_bytes(b'preserved')
        for kind in ('symlink', 'hardlink', 'writable'):
            with self.subTest(kind=kind):
                if kind == 'symlink':
                    self.lock.symlink_to(other)
                elif kind == 'hardlink':
                    os.link(other, self.lock)
                else:
                    self.lock.write_bytes(b'original')
                    self.lock.chmod(0o666)
                report = m.run()
                self.assertFalse(report['completed'])
                self.assertEqual(report['errorCode'], 'lock_unsafe')
                self.assertFalse(self.config.exists())
                self.assertEqual(other.read_bytes(), b'preserved')
                self.lock.unlink()

    def test_conflicting_config_refuses_before_any_creation(self):
        self.config.write_bytes(b'other existing config\n')
        report = m.run()
        self.assertFalse(report['completed'])
        self.assertFalse(self.lock.exists())
        self.assertEqual(self.config.read_bytes(), b'other existing config\n')

    def test_deleted_fd_before_refuses_and_after_leaves_honest_partial_files(self):
        self.scanner.side_effect = m.Refused('deleted_lock_fd')
        report = m.run()
        self.assertEqual(report['errorCode'], 'deleted_lock_fd')
        self.assertFalse(self.lock.exists())
        self.assertFalse(self.config.exists())
        self.scanner.side_effect = [{'fds': 0}, m.Refused('deleted_lock_fd')]
        report = m.run()
        self.assertFalse(report['completed'])
        self.assertEqual((report['lockCreated'], report['bootConfigCreated']), (1, 1))
        self.assertTrue(self.lock.exists())
        self.assertEqual(self.config.read_bytes(), m.BOOT_BYTES)

    def test_changed_runtime_after_creation_does_not_unlink_new_shared_inode(self):
        self.snapshot.side_effect = [{'runtime': m.RUNTIME}, {'runtime': 'changed'}]
        report = m.run()
        self.assertEqual(report['errorCode'], 'runtime_changed')
        self.assertTrue(self.lock.exists())
        self.assertTrue(self.config.exists())
        self.assertFalse(report['runtimeUnchanged'])

    def test_concurrent_config_creation_is_never_overwritten(self):
        def concurrent(*_):
            self.config.write_bytes(b'concurrent')
            return {'fds': 0}
        self.scanner.side_effect = concurrent
        report = m.run()
        self.assertFalse(report['completed'])
        self.assertEqual((report['lockCreated'], report['bootConfigCreated']), (1, 0))
        self.assertEqual(self.config.read_bytes(), b'concurrent')

    def test_two_directory_chains_root_descriptors_are_checked_without_stat_none(self):
        left, right = self.parents(str(self.lock)), self.parents(str(self.config))
        try:
            m.parents_unchanged(left + right)
        finally:
            for fd, _, _ in left + right:
                os.close(fd)


class ProcScanTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.fds = self.root / '7/task/7/fd'
        self.fds.mkdir(parents=True)
        self.patch = patch.object(m, 'PROC', str(self.root))
        self.patch.start()
        self.addCleanup(self.patch.stop)
        self.pid_patch = patch.object(m.os, 'getpid', return_value=7)
        self.pid_patch.start()
        self.addCleanup(self.pid_patch.stop)

    def test_exact_deleted_name_refuses_without_reading_target_contents(self):
        (self.fds / '3').symlink_to(m.LOCK + ' (deleted)')
        with self.assertRaisesRegex(m.Refused, '^deleted_lock_fd$'):
            m.scan_lock_fds(None, time.monotonic() + 10)

    def test_similarly_named_unrelated_fd_is_not_dumped_or_rejected(self):
        (self.fds / '3').symlink_to(m.LOCK + '.other (deleted)')
        result = m.scan_lock_fds(None, time.monotonic() + 10)
        self.assertEqual(result['fds'], 1)
        self.assertEqual(result['matching'], 0)

    def test_inaccessible_and_overflow_fail_closed(self):
        with patch.object(m.os, 'scandir', side_effect=PermissionError(13, 'private')):
            with self.assertRaisesRegex(m.Refused, '^proc_inaccessible$'):
                m.scan_lock_fds(None, time.monotonic() + 10)
        (self.fds / '3').symlink_to('/unrelated')
        with patch.object(m, 'MAX_FDS', 0):
            with self.assertRaisesRegex(m.Refused, '^proc_overflow$'):
                m.scan_lock_fds(None, time.monotonic() + 10)


class RuntimeTests(unittest.TestCase):
    def test_fixed_runtime_image_and_health_are_required(self):
        row = {'Id': 'a' * 64, 'ImageID': m.IMAGE, 'State': 'running', 'Labels': {
            'org.opencontainers.image.revision': m.RUNTIME,
            'org.opencontainers.image.source': 'https://github.com/jeep-jim/AvtoCena', 'avtocena.application': 'web'},
            'Ports': [{'PrivatePort': 3000, 'PublicPort': 3001, 'IP': '127.0.0.1', 'Type': 'tcp'}]}
        health = {'ok': True, 'releaseSha': m.RUNTIME, 'calculationVersion': m.CALCULATION}
        with tempfile.TemporaryDirectory() as temporary:
            ingress = Path(temporary) / 'ingress'
            ingress.write_bytes(b'proxy_pass http://127.0.0.1:3001;\n')
            with patch.object(m, 'INGRESS', str(ingress)), patch.object(m, 'ROOT_UID', os.geteuid()):
                with patch.object(m, 'json_get', side_effect=[[row], health]) as reads:
                    result = m.runtime_snapshot(time.monotonic() + 10)
                    self.assertEqual(result['runtime'], m.RUNTIME)
                    self.assertEqual(result['image'], m.IMAGE)
                    self.assertEqual(reads.call_count, 2)
                with patch.object(m, 'json_get', side_effect=[[{**row, 'ImageID': 'wrong'}], health]):
                    with self.assertRaisesRegex(m.Refused, '^runtime_binding$'):
                        m.runtime_snapshot(time.monotonic() + 10)
                with patch.object(m, 'json_get', side_effect=[[row], {**health, 'releaseSha': 'wrong'}]):
                    with self.assertRaisesRegex(m.Refused, '^runtime_health$'):
                        m.runtime_snapshot(time.monotonic() + 10)


if __name__ == '__main__':
    unittest.main()

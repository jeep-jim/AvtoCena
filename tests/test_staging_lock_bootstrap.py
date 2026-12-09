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

SOURCE = Path(__file__).resolve().parents[1] / 'scripts/catalog-next/staging-lock-bootstrap-host.py'
spec = importlib.util.spec_from_file_location('staging_lock_bootstrap', SOURCE)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


def scan_result(expected, _):
    return {'processes': 1, 'threads': 1, 'fds': 2, 'vanished': 0,
            'stagingMatches': 1 if expected['staging'] is not None else 0,
            'runtimeMatches': 1 if expected['runtime'] is not None else 0}


class BootstrapTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.staging = self.root / 'avtocena-staging-prepare.lock'
        self.runtime = self.root / 'avtocena-runtime-change.lock'
        self.config = self.root / 'avtocena-staging-prepare.conf'
        self.runtime_config = self.root / 'avtocena-runtime-change.conf'
        self.runtime.write_bytes(b'existing runtime lock')
        self.runtime_config.write_bytes(b'existing runtime boot configuration')
        self.stack = contextlib.ExitStack()
        self.addCleanup(self.temp.cleanup)
        self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.object(m, 'STAGING_LOCK', str(self.staging)))
        self.stack.enter_context(patch.object(m, 'RUNTIME_LOCK', str(self.runtime)))
        self.stack.enter_context(patch.object(m, 'BOOT_CONFIG', str(self.config)))
        self.stack.enter_context(patch.object(m, 'ROOT_UID', os.geteuid()))
        self.stack.enter_context(patch.object(m.os, 'getegid', return_value=os.geteuid()))
        self.stack.enter_context(patch.object(m, 'parent_directory', side_effect=self.parents))
        self.snapshot = self.stack.enter_context(patch.object(m, 'runtime_snapshot', return_value={'runtime': m.RUNTIME}))
        self.scanner = self.stack.enter_context(patch.object(m, 'scan_lock_fds', side_effect=scan_result))

    def parents(self, filename):
        fd = os.open(self.root, m.OPEN | os.O_DIRECTORY)
        return [(fd, None, None)]

    def retained(self):
        return [(p.stat().st_ino, p.stat().st_mtime_ns, stat.S_IMODE(p.stat().st_mode), p.read_bytes())
                for p in (self.runtime, self.runtime_config)]

    def test_creates_only_staging_and_config_existing_safe_second_run_is_noop(self):
        original_open, writes, retained = os.open, [], self.retained()
        def record_open(filename, flags, *args, **kwargs):
            if flags & (os.O_CREAT | os.O_TRUNC | os.O_WRONLY | os.O_RDWR):
                writes.append((filename, flags))
            return original_open(filename, flags, *args, **kwargs)
        with patch.object(m.os, 'open', side_effect=record_open):
            report = m.run()
        self.assertTrue(report['completed'], report)
        self.assertEqual((report['stagingBeforeMissing'], report['runtimeBeforeMissing'], report['bootConfigBeforeMissing']),
                         (True, False, True))
        self.assertEqual((report['stagingLockCreated'], report['bootConfigCreated']), (1, 1))
        self.assertEqual([row[0] for row in writes], [self.staging.name, self.config.name])
        self.assertTrue(all(flags & os.O_EXCL and flags & os.O_NOFOLLOW and not flags & os.O_TRUNC for _, flags in writes))
        self.assertEqual(stat.S_IMODE(self.staging.stat().st_mode), 0o600)
        self.assertEqual(stat.S_IMODE(self.config.stat().st_mode), 0o644)
        self.assertEqual(self.staging.read_bytes(), b'')
        self.assertEqual(self.config.read_bytes(), m.BOOT_BYTES)
        self.assertEqual(m.BOOT_BYTES, (SOURCE.parents[2] / 'operations/staging-lock/avtocena-staging-prepare.conf').read_bytes())
        before = [(p.stat().st_ino, p.stat().st_mtime_ns, p.read_bytes()) for p in (self.staging, self.config)]
        self.assertEqual(self.snapshot.call_count, 3)
        self.assertEqual(self.scanner.call_count, 2)
        self.assertEqual(self.scanner.call_args_list[0].args[0], {'staging': None, 'runtime': m.identity(self.runtime.stat())})
        report2 = m.run()
        self.assertTrue(report2['completed'], report2)
        self.assertEqual((report2['stagingBeforeMissing'], report2['runtimeBeforeMissing'], report2['bootConfigBeforeMissing']),
                         (False, False, False))
        self.assertEqual((report2['stagingLockCreated'], report2['bootConfigCreated']), (0, 0))
        self.assertEqual(before, [(p.stat().st_ino, p.stat().st_mtime_ns, p.read_bytes()) for p in (self.staging, self.config)])
        self.assertEqual(retained, self.retained())

    def test_runtime_missing_is_observed_and_is_never_recreated(self):
        self.runtime.unlink()
        report = m.run()
        self.assertEqual(report['errorCode'], 'runtime_lock_missing')
        self.assertEqual((report['stagingBeforeMissing'], report['runtimeBeforeMissing']), (True, True))
        self.assertFalse(self.runtime.exists())
        self.assertFalse(self.staging.exists())
        self.assertFalse(self.config.exists())
        self.assertEqual((report['stagingLockCreated'], report['bootConfigCreated']), (0, 0))
        self.snapshot.assert_not_called()

    def test_real_contention_refuses_without_overwrite_and_retains_partial_new_staging(self):
        for label, target in (('staging', self.staging), ('runtime', self.runtime)):
            with self.subTest(label=label):
                if label == 'staging':
                    target.write_bytes(b'preserved staging')
                fd = os.open(target, os.O_RDONLY)
                try:
                    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    report = m.run()
                finally:
                    os.close(fd)
                self.assertFalse(report['completed'])
                self.assertEqual(report['errorCode'], label + '_lock_busy')
                self.assertFalse(self.config.exists())
                self.assertEqual(report['bootConfigCreated'], 0)
                if label == 'staging':
                    self.assertEqual(self.staging.read_bytes(), b'preserved staging')
                    self.assertEqual(report['stagingLockCreated'], 0)
                    self.staging.unlink()
                else:
                    self.assertEqual(self.runtime.read_bytes(), b'existing runtime lock')
                    self.assertEqual(report['stagingLockCreated'], 1)
                    self.assertTrue(self.staging.exists())

    def test_both_locks_reject_symlink_hardlink_and_writable_existing_files(self):
        other = self.root / 'other'
        other.write_bytes(b'preserved')
        for label, target in (('staging', self.staging), ('runtime', self.runtime)):
            for kind in ('symlink', 'hardlink', 'writable'):
                with self.subTest(label=label, kind=kind):
                    if target.exists() or target.is_symlink():
                        target.unlink()
                    if kind == 'symlink':
                        target.symlink_to(other)
                    elif kind == 'hardlink':
                        os.link(other, target)
                    else:
                        target.write_bytes(b'original')
                        target.chmod(0o666)
                    report = m.run()
                    self.assertFalse(report['completed'])
                    self.assertEqual(report['errorCode'], label + '_lock_unsafe')
                    self.assertFalse(self.config.exists())
                    self.assertEqual(other.read_bytes(), b'preserved')
                    target.unlink()
            if label == 'runtime':
                target.write_bytes(b'existing runtime lock')

    def test_conflicting_config_refuses_before_any_creation(self):
        self.config.write_bytes(b'other existing config\n')
        report = m.run()
        self.assertFalse(report['completed'])
        self.assertFalse(self.staging.exists())
        self.assertEqual(self.config.read_bytes(), b'other existing config\n')
        self.assertEqual((report['stagingLockCreated'], report['bootConfigCreated']), (0, 0))

    def test_deleted_fd_before_refuses_and_after_keeps_honest_partial_files(self):
        for label in ('staging', 'runtime'):
            with self.subTest(label=label):
                self.scanner.side_effect = m.Refused('deleted_' + label + '_lock_fd')
                report = m.run()
                self.assertEqual(report['errorCode'], 'deleted_' + label + '_lock_fd')
                self.assertFalse(self.staging.exists())
                self.assertFalse(self.config.exists())
        self.scanner.side_effect = [scan_result({'staging': None, 'runtime': (1, 2)}, None),
                                    m.Refused('deleted_runtime_lock_fd')]
        report = m.run()
        self.assertFalse(report['completed'])
        self.assertEqual((report['stagingLockCreated'], report['bootConfigCreated']), (1, 1))
        self.assertTrue(self.staging.exists())
        self.assertEqual(self.config.read_bytes(), m.BOOT_BYTES)
        self.assertFalse(report['healthAfter'])

    def test_runtime_health_must_match_preflight_and_locked_before_after(self):
        same = {'runtime': m.RUNTIME}
        for phase, snapshots, creations in [('preflight', m.Refused('runtime_health'), (0, 0)),
                                            ('locked_before', [same, {'runtime': 'changed'}], (1, 0)),
                                            ('locked_after', [same, same, {'runtime': 'changed'}], (1, 1))]:
            with self.subTest(phase=phase):
                self.snapshot.side_effect = snapshots
                report = m.run()
                self.assertEqual(report['errorCode'], 'runtime_health' if phase == 'preflight' else 'runtime_changed')
                self.assertEqual((report['stagingLockCreated'], report['bootConfigCreated']), creations)
                self.assertEqual(self.staging.exists(), bool(creations[0]))
                self.assertEqual(self.config.exists(), bool(creations[1]))
                self.assertFalse(report['runtimeUnchanged'])
                for p in (self.staging, self.config):
                    if p.exists(): p.unlink()

    def test_concurrent_staging_or_config_creation_is_never_overwritten(self):
        for target, expected in ((self.staging, (0, 0)), (self.config, (1, 0))):
            with self.subTest(target=target.name):
                def concurrent(prior, deadline):
                    target.write_bytes(b'concurrent')
                    return scan_result(prior, deadline)
                self.scanner.side_effect = concurrent
                report = m.run()
                self.assertFalse(report['completed'])
                self.assertEqual((report['stagingLockCreated'], report['bootConfigCreated']), expected)
                self.assertEqual(target.read_bytes(), b'concurrent')
                for p in (self.staging, self.config):
                    if p.exists(): p.unlink()

    def test_changed_runtime_inode_after_scan_refuses_before_staging_creation(self):
        old = os.open(self.runtime, os.O_RDONLY)
        try:
            def replace(prior, deadline):
                self.runtime.unlink()
                self.runtime.write_bytes(b'replaced elsewhere')
                return scan_result(prior, deadline)
            self.scanner.side_effect = replace
            report = m.run()
        finally:
            os.close(old)
        self.assertEqual(report['errorCode'], 'runtime_lock_changed')
        self.assertFalse(self.staging.exists())
        self.assertFalse(self.config.exists())
        self.assertFalse(report['runtimeLockPreserved'])
        self.assertEqual(self.runtime.read_bytes(), b'replaced elsewhere')

    def test_acquisition_order_and_both_locked_health_snapshots(self):
        events, snapshot_number = [], 0
        actual_acquire = m.acquire_lock
        def acquire(fd, label):
            events.append(label)
            actual_acquire(fd, label)
        def snapshot(_):
            nonlocal snapshot_number
            snapshot_number += 1
            events.append('health' + str(snapshot_number))
            if snapshot_number == 1:
                self.assertFalse(self.staging.exists())
            else:
                for target in (self.staging, self.runtime):
                    fd = os.open(target, os.O_RDONLY)
                    try:
                        with self.assertRaises(BlockingIOError):
                            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    finally:
                        os.close(fd)
            return {'runtime': m.RUNTIME}
        self.snapshot.side_effect = snapshot
        with patch.object(m, 'acquire_lock', side_effect=acquire):
            report = m.run()
        self.assertTrue(report['completed'], report)
        self.assertEqual(events, ['health1', 'staging', 'runtime', 'health2', 'health3'])
        for target in (self.staging, self.runtime):
            fd = os.open(target, os.O_RDONLY)
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            finally:
                os.close(fd)

    def test_combined_directory_chains_skip_root_tuples_without_stat_none(self):
        left, right = self.parents(str(self.staging)), self.parents(str(self.config))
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
        self.expected = {'staging': None, 'runtime': (1, 2)}

    def test_both_exact_deleted_names_refuse_without_reading_contents(self):
        for label, filename in (('staging', m.STAGING_LOCK), ('runtime', m.RUNTIME_LOCK)):
            with self.subTest(label=label):
                (self.fds / '3').symlink_to(filename + ' (deleted)')
                with self.assertRaisesRegex(m.Refused, '^deleted_' + label + '_lock_fd$'):
                    m.scan_lock_fds(self.expected, time.monotonic() + 10)
                (self.fds / '3').unlink()

    def test_similarly_named_unrelated_fds_are_not_dumped_or_rejected(self):
        (self.fds / '3').symlink_to(m.STAGING_LOCK + '.other (deleted)')
        (self.fds / '4').symlink_to(m.RUNTIME_LOCK + '.other (deleted)')
        result = m.scan_lock_fds(self.expected, time.monotonic() + 10)
        self.assertEqual(result['fds'], 2)
        self.assertEqual((result['stagingMatches'], result['runtimeMatches']), (0, 0))

    def test_both_exact_names_require_the_observed_inode(self):
        staging, runtime = self.root / 'staging', self.root / 'runtime'
        staging.touch()
        runtime.touch()
        (self.fds / '3').symlink_to(staging)
        (self.fds / '4').symlink_to(runtime)
        expected = {'staging': m.identity(staging.stat()), 'runtime': m.identity(runtime.stat())}
        with patch.object(m, 'STAGING_LOCK', str(staging)), patch.object(m, 'RUNTIME_LOCK', str(runtime)):
            result = m.scan_lock_fds(expected, time.monotonic() + 10)
            self.assertEqual((result['stagingMatches'], result['runtimeMatches']), (1, 1))
            for label in ('staging', 'runtime'):
                with self.subTest(label=label):
                    with self.assertRaisesRegex(m.Refused, '^different_' + label + '_lock_fd$'):
                        m.scan_lock_fds({**expected, label: (0, 0)}, time.monotonic() + 10)

    def test_inaccessible_and_overflow_fail_closed(self):
        with patch.object(m.os, 'scandir', side_effect=PermissionError(13, 'private')):
            with self.assertRaisesRegex(m.Refused, '^proc_inaccessible$'):
                m.scan_lock_fds(self.expected, time.monotonic() + 10)
        (self.fds / '3').symlink_to('/unrelated')
        with patch.object(m, 'MAX_FDS', 0):
            with self.assertRaisesRegex(m.Refused, '^proc_overflow$'):
                m.scan_lock_fds(self.expected, time.monotonic() + 10)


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

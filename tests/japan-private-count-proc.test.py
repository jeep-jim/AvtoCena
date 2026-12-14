import copy
import importlib.util
import json
import pathlib
import unittest

SOURCE = pathlib.Path(__file__).resolve().parents[1] / 'scripts/diagnostics/japan-private-count-proc.py'
SPEC = importlib.util.spec_from_file_location('private_count_proc', SOURCE)
M = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(M)


def stat(pid, state, threads, start):
    fields = ['0'] * 44
    fields[0], fields[17], fields[19] = state, str(threads), str(start)
    return (str(pid) + ' (PRIVATE process label) ' + ' '.join(fields) + '\n').encode()


def syscall(number, fd=7):
    return (str(number) + ' 0x' + format(fd, 'x') + ' 0xdeadbeef 0x1000 0x0 0x0 0x0 0xabcdef 0x123456\n').encode()


class Fixture:
    def __init__(self):
        self.identity = {'containerId': 'c' * 64, 'imageId': 'sha256:' + 'a' * 64,
                         'runtimeSha': 'b' * 40, 'nonce': 'd' * 32, 'initPid': 31415926, 'port': 3005}
        self.parent, self.worker = 31415926, 31415927
        self.group = '/system.slice/docker-' + self.identity['containerId'] + '.scope'
        self.binds = ['/srv/PRIVATE_CHINA/gen:/' + 'run/avtocena-china-generation:ro',
                      '/srv/PRIVATE_EUROPE:/run/avtocena-europe-catalog:ro',
                      '/srv/PRIVATE_KNOWLEDGE.json:/app/data/knowledge/encyclopedia/calculation-v1.json:ro']
        self.files, self.task_names, self.links, self.hooks, self.calls = {}, {}, {}, {}, {}
        self.operations = []
        self.t, self.cost = 0.0, 0.00001
        self.add_process(self.parent, [('S', self.parent)])
        self.add_process(self.worker, [('D', self.worker), ('S', 31415928), ('R', 31415929)])
        self.files['/sys/fs/cgroup' + self.group + '/cgroup.procs'] = (str(self.parent) + '\n' + str(self.worker) + '\n').encode()
        self.set_fd('ext4', '/run/avtocena-china-generation/query.sqlite')

    def clock(self):
        return self.t

    def add_process(self, pid, tasks):
        base = '/proc/' + str(pid)
        self.task_names[pid] = [str(tid) for _, tid in tasks]
        self.files[base + '/cgroup'] = ('0::' + self.group + '\n').encode()
        self.files[base + '/stat'] = stat(pid, tasks[0][0], len(tasks), pid + 100)
        for state, tid in tasks:
            path = base + '/task/' + str(tid)
            self.files[path + '/cgroup'] = self.files[base + '/cgroup']
            self.files[path + '/stat'] = stat(tid, state, len(tasks), tid + 100)
            self.files[path + '/wchan'] = b'io_schedule\n' if state == 'D' else b'ep_poll\n'
            self.files[path + '/syscall'] = syscall(0) if state == 'D' else syscall(232)

    def set_fd(self, fs, target, tid=None):
        for selected_tid in [str(tid)] if tid is not None else self.task_names[self.worker]:
            base = '/proc/' + str(self.worker) + '/task/' + selected_tid
            self.files[base + '/fdinfo/7'] = b'pos: 0\nflags: 0100000\nmnt_id: 31\nino: 900719\n'
            self.files[base + '/mountinfo'] = ('31 20 8:1 /PRIVATE_ROOT /run/avtocena-china-generation ro - '
                                              + fs + ' PRIVATE_SERVER:/PRIVATE_SOURCE rw\n').encode()
            self.links[(self.worker, int(selected_tid), 7)] = target

    def touch(self, kind, key):
        self.t += self.cost
        self.operations.append((kind, key))
        self.calls[(kind, key)] = self.calls.get((kind, key), 0) + 1
        return self.calls[(kind, key)]

    def read(self, path, limit):
        number = self.touch('read', path)
        raw = self.files[path]
        hook = self.hooks.get(('read', path))
        if hook:
            raw = hook(raw, number)
        return raw[:limit + 1]

    def tasks(self, pid, limit):
        number = self.touch('tasks', pid)
        result = list(self.task_names[pid])
        hook = self.hooks.get(('tasks', pid))
        return hook(result, number) if hook else result

    def link(self, pid, tid, fd):
        number = self.touch('link', (pid, tid, fd))
        result = self.links[(pid, tid, fd)]
        hook = self.hooks.get(('link', (pid, tid, fd)))
        return hook(result, number) if hook else result

    def bind(self):
        return M.jpc_bind(self.identity, self.binds, backend=self, clock=self.clock)

    def snapshot(self, seal=None):
        if seal is None:
            seal = self.bind()
        self.calls = {}
        return M.jpc_snapshot(seal, backend=self, clock=self.clock)


class Tests(unittest.TestCase):
    def test_bound_leaders_threads_and_exact_fd_file_label_without_private_output(self):
        f = Fixture()
        result = f.snapshot()
        self.assertEqual(result['state'], 'read')
        self.assertEqual(result['leaders']['observed'], 2)
        self.assertEqual(result['leaders']['states']['D'], 1)
        self.assertEqual(result['threads']['observed'], 4)
        self.assertEqual(result['threads']['states']['S'], 2)
        self.assertEqual(result['threads']['states']['R'], 1)
        self.assertEqual(result['fileLabels']['china_query'], 1)
        self.assertEqual(result['filesystemKinds']['block_fs'], 1)
        self.assertEqual(result['syscallKinds']['read'], 1)
        self.assertEqual(result['syscallKinds']['poll'], 1)
        self.assertEqual(result['observations'][0], {'state': 'D', 'waitCategory': 'io_wait',
                         'syscallKind': 'read', 'filesystemKind': 'block_fs', 'fileLabel': 'china_query'})
        encoded = json.dumps(result)
        self.assertLess(len(encoded), 4096)
        for private in ['PRIVATE', '31415926', '31415927', 'deadbeef', 'abcdef', '/proc/', '/srv/', 'c' * 64, 'd' * 32]:
            self.assertNotIn(private, encoded)
        self.assertTrue(all(kind != 'read' or str(key).startswith(('/proc/', '/sys/fs/cgroup/')) for kind, key in f.operations))
        self.assertFalse(any(kind == 'read' and str(key).endswith(('.sqlite', '.json')) for kind, key in f.operations))

    def test_network_fs_and_generic_wait_remain_separate_evidence(self):
        f = Fixture()
        f.set_fd('nfs4', '/run/avtocena-europe-catalog/generations/gen_europe_12_1/details.sqlite')
        result = f.snapshot()
        self.assertEqual(result['filesystemKinds']['network_fs'], 1)
        self.assertEqual(result['waitCategories']['io_wait'], 1)
        self.assertEqual(result['fileLabels']['europe_details'], 1)
        f = Fixture()
        f.set_fd('overlay', '/tmp/PRIVATE/query.sqlite')
        result = f.snapshot()
        self.assertEqual(result['filesystemKinds']['overlay'], 1)
        self.assertEqual(result['fileLabels']['unknown'], 1)

    def test_file_labels_require_exact_validated_bind_and_exact_filename(self):
        for target, expected in [('/srv/PRIVATE_CHINA/gen/details.sqlite', 'china_details'),
                                 ('/srv/PRIVATE_KNOWLEDGE.json', 'calculation'),
                                 ('/run/avtocena-china-generation/query.sqlite-wal', 'unknown'),
                                 ('/run/avtocena-china-generation/query.sqlite (deleted)', 'unknown'),
                                 ('/run/avtocena-china-generation/../query.sqlite', 'unknown')]:
            f = Fixture()
            f.set_fd('ext4', target)
            self.assertEqual(f.snapshot()['fileLabels'][expected], 1)
        f = Fixture()
        f.binds = ['/srv/OTHER:/run/unrelated:ro']
        self.assertEqual(f.snapshot()['fileLabels']['unknown'], 1)

    def test_bind_rejects_wrong_identity_and_pid_reuse_after_first_cgroup(self):
        for field, value in [('containerId', 'z' * 64), ('initPid', True), ('port', 0), ('nonce', 'PRIVATE')]:
            f = Fixture()
            f.identity[field] = value
            self.assertIsNone(f.bind())
        f = Fixture()
        f.binds[0] = f.binds[0][:-2] + 'rw'
        self.assertIsNone(f.bind())
        f = Fixture()
        key = '/proc/' + str(f.parent) + '/cgroup'
        f.hooks[('read', key)] = lambda raw, n: raw if n == 1 else b'0::/OTHER_PRIVATE_CGROUP\n'
        self.assertIsNone(f.bind())

    def test_process_and_thread_identity_changes_discard_whole_snapshot(self):
        for target in ['init', 'member', 'thread', 'membership']:
            f = Fixture()
            seal = f.bind()
            if target == 'init':
                key = '/proc/' + str(f.parent) + '/stat'
                f.hooks[('read', key)] = lambda raw, n: raw if n < 3 else stat(f.parent, 'S', 1, 999)
            elif target == 'member':
                key = '/proc/' + str(f.worker) + '/cgroup'
                f.hooks[('read', key)] = lambda raw, n: raw if n == 1 else b'0::/OTHER_PRIVATE_CGROUP\n'
            elif target == 'thread':
                key = '/proc/' + str(f.worker) + '/task/31415928/stat'
                f.hooks[('read', key)] = lambda raw, n: raw if n == 1 else stat(31415928, 'S', 3, 999)
            else:
                f.hooks[('tasks', f.worker)] = lambda value, n: value if n == 1 else value[:-1]
            self.assertEqual(f.snapshot(seal)['state'], 'unavailable', target)

    def test_fd_inode_target_syscall_and_mount_changes_discard_snapshot(self):
        for target in ['inode', 'target', 'syscall', 'mount']:
            f = Fixture()
            if target == 'inode':
                key = '/proc/' + str(f.worker) + '/task/' + str(f.worker) + '/fdinfo/7'
                f.hooks[('read', key)] = lambda raw, n: raw if n == 1 else raw.replace(b'900719', b'900720')
            elif target == 'target':
                f.hooks[('link', (f.worker, f.worker, 7))] = lambda value, n: value if n == 1 else '/PRIVATE_OTHER'
            elif target == 'syscall':
                key = '/proc/' + str(f.worker) + '/task/' + str(f.worker) + '/syscall'
                f.hooks[('read', key)] = lambda raw, n: raw if n == 1 else syscall(0, 8)
            else:
                key = '/proc/' + str(f.worker) + '/task/' + str(f.worker) + '/mountinfo'
                f.hooks[('read', key)] = lambda raw, n: raw if n == 1 else raw.replace(b'ext4', b'nfs4')
            self.assertEqual(f.snapshot()['state'], 'unavailable', target)

    def test_fd_lookup_uses_the_selected_thread_table_and_mount_namespace(self):
        f = Fixture()
        f.add_process(f.worker, [('S', f.worker), ('D', 31415928), ('R', 31415929)])
        f.set_fd('ext4', '/run/avtocena-china-generation/query.sqlite')
        f.set_fd('nfs4', '/run/avtocena-europe-catalog/generations/gen_europe_12_1/details.sqlite', tid=31415928)
        result = f.snapshot()
        self.assertEqual(result['state'], 'read')
        self.assertEqual(result['observations'][0], {'state': 'D', 'waitCategory': 'io_wait',
                         'syscallKind': 'read', 'filesystemKind': 'network_fs', 'fileLabel': 'europe_details'})
        self.assertEqual(result['fileLabels']['china_query'], 0)
        self.assertFalse(any(kind == 'read' and str(key).endswith(('/fdinfo/7', '/mountinfo'))
                             and '/task/31415928/' not in str(key) for kind, key in f.operations))

    def test_deadline_and_oversized_proc_fields_fail_closed_without_raw_error(self):
        f = Fixture()
        seal = f.bind()
        f.cost = .1
        result = f.snapshot(seal)
        self.assertEqual(result['state'], 'unavailable')
        self.assertLessEqual(result['procReads'], 3)
        f = Fixture()
        f.files['/proc/' + str(f.worker) + '/task/' + str(f.worker) + '/wchan'] = b'PRIVATE' * 100
        result = f.snapshot()
        self.assertEqual(result['state'], 'unavailable')
        self.assertNotIn('PRIVATE', json.dumps(result))

    def test_thread_and_detail_caps_are_independent(self):
        f = Fixture()
        tasks = [('D', f.worker)] + [('D', 31416000 + n) for n in range(10)]
        f.add_process(f.worker, tasks)
        f.set_fd('ext4', '/run/avtocena-china-generation/query.sqlite')
        result = f.snapshot()
        self.assertEqual(result['state'], 'read')
        self.assertEqual(result['diagnosedThreads'], 8)
        self.assertEqual(result['uninspectedWaiters'], 4)
        self.assertEqual(len(result['observations']), 8)
        self.assertLess(len(json.dumps(result)), 4096)
        self.assertLessEqual(result['procReads'], 512)
        self.assertLessEqual(result['procBytes'], 262144)
        f = Fixture()
        f.add_process(f.worker, [('S', f.worker)] + [('S', 31416000 + n) for n in range(64)])
        self.assertEqual(f.snapshot()['state'], 'unavailable')

    def test_aggregate_byte_and_operation_limits_do_not_issue_an_extra_read(self):
        f = Fixture()
        path = '/proc/' + str(f.parent) + '/stat'
        f.files[path] = b'x' * 65536
        io = M._JpcBudget(f, f.clock, 250)
        for _ in range(3):
            self.assertEqual(len(io.read(path, 65536)), 65536)
        with self.assertRaises(M._JpcInvalid):
            io.read(path, 65536)
        self.assertEqual(io.bytes, 262144)
        before = len(f.operations)
        with self.assertRaises(M._JpcInvalid):
            io.read(path)
        self.assertEqual(len(f.operations), before)
        f = Fixture()
        io = M._JpcBudget(f, f.clock, 250)
        f.files[path] = b''
        for _ in range(512):
            io.read(path)
        with self.assertRaises(M._JpcInvalid):
            io.read(path)
        self.assertEqual(io.reads, 512)
        self.assertEqual(len(f.operations), 512)

    def test_malformed_seal_and_syscall_are_unavailable_and_zero_wchan_is_unknown(self):
        f = Fixture()
        seal = f.bind()
        for key, value in [('startTicks', True), ('binds', (('/srv/../OTHER', '/run/known'),))]:
            altered = copy.deepcopy(seal)
            altered[key] = value
            self.assertEqual(f.snapshot(altered)['state'], 'unavailable')
        f = Fixture()
        task = '/proc/' + str(f.worker) + '/task/' + str(f.worker)
        f.files[task + '/wchan'] = b'0\n'
        f.files[task + '/syscall'] = b'-1 0xabcdef 0x123456\n'
        result = f.snapshot()
        self.assertEqual(result['state'], 'read')
        self.assertEqual(result['waitCategories']['unavailable'], 1)
        self.assertEqual(result['waitCategories']['running'], 0)
        self.assertEqual(result['syscallKinds']['no_syscall'], 1)
        f.files[task + '/syscall'] = b'-1 PRIVATE invalid\n'
        self.assertEqual(f.snapshot()['state'], 'unavailable')

    def test_proc_permission_failure_is_sanitized_and_does_not_expand_access(self):
        f = Fixture()
        def denied(raw, n):
            raise PermissionError('PRIVATE_ERROR /srv/SECRET token=PRIVATE')
        key = '/proc/' + str(f.worker) + '/task/' + str(f.worker) + '/syscall'
        f.hooks[('read', key)] = denied
        result = f.snapshot()
        self.assertEqual(result['state'], 'read')
        self.assertEqual(result['syscallKinds']['unavailable'], 1)
        self.assertEqual(result['fileLabels']['unavailable'], 1)
        self.assertNotIn('PRIVATE', json.dumps(result))
        self.assertFalse(any(kind == 'link' for kind, _ in f.operations))

    def test_unknown_wait_and_syscall_are_not_invented_classifications(self):
        f = Fixture()
        task = '/proc/' + str(f.worker) + '/task/' + str(f.worker)
        f.files[task + '/wchan'] = b'private_unrecognized_symbol\n'
        f.files[task + '/syscall'] = syscall(9999)
        result = f.snapshot()
        self.assertEqual(result['waitCategories']['other'], 1)
        self.assertEqual(result['syscallKinds']['other'], 1)
        self.assertEqual(result['fileLabels']['not_applicable'], 2)
        self.assertNotIn('private_unrecognized_symbol', json.dumps(result))

    def test_verbatim_embedding_has_no_entrypoint_and_same_sanitized_contract(self):
        namespace = {'__name__': 'embedded_host_test', 'EXISTING_HOST_VALUE': 77}
        exec(compile(SOURCE.read_bytes(), 'embedded-private-proc', 'exec'), namespace)
        self.assertEqual(namespace['EXISTING_HOST_VALUE'], 77)
        f = Fixture()
        seal = namespace['jpc_bind'](f.identity, f.binds, backend=f, clock=f.clock)
        result = namespace['jpc_snapshot'](seal, backend=f, clock=f.clock)
        self.assertEqual(result['state'], 'read')
        self.assertEqual(result['fileLabels']['china_query'], 1)


if __name__ == '__main__':
    unittest.main()

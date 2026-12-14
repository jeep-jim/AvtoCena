"""Bounded proc-only observations for an independently verified private candidate.

No CLI, network, subprocess, signal, container command, database read or write.
The host owns Docker image/env/mount/restart verification and must keep its
ordinary guards before/after each call. A private seal is never an artifact.
"""
import os as _jpc_os
import re as _jpc_re
import stat as _jpc_stat
import time as _jpc_time

JPC_KIND = 'japan-private-count-proc-v1'
JPC_STATES = ('R', 'S', 'D', 'Z', 'T', 't', 'X', 'I', 'P')
JPC_WAITS = ('running', 'io_wait', 'page_wait', 'writeback', 'rpc', 'nfs', 'cifs', 'fuse', 'futex', 'poll', 'other', 'unavailable')
JPC_CALLS = ('running', 'no_syscall', 'read', 'write', 'sync', 'metadata', 'open', 'wait', 'poll', 'network', 'other', 'unavailable')
JPC_FS = ('block_fs', 'network_fs', 'overlay', 'fuse', 'tmpfs', 'other', 'unknown', 'not_applicable', 'unavailable')
JPC_MARKETS = ('china', 'korea', 'europe', 'uae', 'green', 'georgia')
JPC_FILES = tuple(m + '_' + kind for m in JPC_MARKETS for kind in ('query', 'details')) + ('calculation', 'unknown', 'not_applicable', 'unavailable')
# Linux x86-64 ABI only; the host already requires image Architecture=amd64.
JPC_SYSCALLS = {0: ('read', 0), 17: ('read', 0), 19: ('read', 0), 295: ('read', 0), 327: ('read', 0),
                1: ('write', 0), 18: ('write', 0), 20: ('write', 0), 74: ('sync', 0), 75: ('sync', 0),
                5: ('metadata', 0), 257: ('open', None), 262: ('metadata', None), 332: ('metadata', None),
                202: ('wait', None), 7: ('poll', None), 23: ('poll', None), 232: ('poll', None),
                270: ('poll', None), 271: ('poll', None), 281: ('poll', None),
                42: ('network', None), 45: ('network', None), 47: ('network', None)}
JPC_WAIT_SYMBOLS = {'0': 'unavailable', 'io_schedule': 'io_wait', 'folio_wait_bit_common': 'page_wait',
                    'wait_on_page_bit_common': 'page_wait', 'folio_wait_writeback': 'writeback',
                    'wait_on_page_writeback': 'writeback', 'rpc_wait_bit_killable': 'rpc',
                    'rpc_wait_for_completion_task': 'rpc', 'nfs_wait_bit_killable': 'nfs',
                    'cifs_wait_bit_killable': 'cifs', 'request_wait_answer': 'fuse',
                    'futex_wait_queue': 'futex', 'futex_wait_queue_me': 'futex',
                    'do_epoll_wait': 'poll', 'ep_poll': 'poll', 'do_poll': 'poll'}


class _JpcInvalid(Exception):
    pass


def _jpc_need(value):
    if not value:
        raise _JpcInvalid()


def _jpc_uint(value, maximum=2**53 - 1):
    _jpc_need(isinstance(value, str) and bool(_jpc_re.fullmatch(r'[0-9]{1,20}', value)))
    result = int(value)
    _jpc_need(result <= maximum)
    return result


def _jpc_path(value):
    _jpc_need(isinstance(value, str) and 1 < len(value) <= 4096 and value.startswith('/')
              and all(part not in ('', '.', '..') for part in value[1:].split('/'))
              and not any(ord(c) < 32 or ord(c) == 127 for c in value))
    return value


class _JpcProc:
    """Only fixed proc paths; no followed final links or application file opens."""
    @staticmethod
    def _open(path, directory=False):
        _jpc_path(path)
        parts = path[1:].split('/')
        _jpc_need(parts[0] in ('proc', 'sys'))
        if parts[0] == 'sys':
            _jpc_need(parts[:3] == ['sys', 'fs', 'cgroup'] and parts[-1] == 'cgroup.procs')
        fd = _jpc_os.open('/' + parts[0], _jpc_os.O_RDONLY | _jpc_os.O_DIRECTORY | _jpc_os.O_NOFOLLOW)
        try:
            for index, part in enumerate(parts[1:]):
                last = index == len(parts) - 2
                flags = _jpc_os.O_RDONLY | _jpc_os.O_NOFOLLOW | _jpc_os.O_NONBLOCK
                if not last or directory:
                    flags |= _jpc_os.O_DIRECTORY
                child = _jpc_os.open(part, flags, dir_fd=fd)
                _jpc_os.close(fd)
                fd = child
            return fd
        except BaseException:
            _jpc_os.close(fd)
            raise

    def read(self, path, limit):
        _jpc_need(bool(_jpc_re.fullmatch(r'/proc/[1-9][0-9]{0,9}/(?:stat|cgroup|task/[1-9][0-9]{0,9}/(?:stat|cgroup|wchan|syscall|mountinfo|fdinfo/[0-9]{1,10}))', path))
                  or path.startswith('/sys/fs/cgroup/') and path.endswith('/cgroup.procs'))
        fd = self._open(path)
        try:
            _jpc_need(_jpc_stat.S_ISREG(_jpc_os.fstat(fd).st_mode))
            raw = bytearray()
            while len(raw) <= limit:
                part = _jpc_os.read(fd, min(4096, limit + 1 - len(raw)))
                if not part:
                    break
                raw.extend(part)
            return bytes(raw)
        finally:
            _jpc_os.close(fd)

    def tasks(self, pid, limit):
        fd = self._open('/proc/' + str(pid) + '/task', directory=True)
        try:
            result = []
            with _jpc_os.scandir(fd) as entries:
                for entry in entries:
                    result.append(entry.name)
                    _jpc_need(len(result) <= limit)
            return result
        finally:
            _jpc_os.close(fd)

    def link(self, pid, tid, number):
        fd = self._open('/proc/' + str(pid) + '/task/' + str(tid) + '/fd', directory=True)
        try:
            return _jpc_os.readlink(str(number), dir_fd=fd)
        finally:
            _jpc_os.close(fd)


class _JpcBudget:
    def __init__(self, backend, clock, budget_ms):
        _jpc_need(type(budget_ms) is int and 1 <= budget_ms <= 250)
        self.backend, self.clock = backend, clock
        self.start = clock()
        self.end = self.start + budget_ms / 1000
        self.reads, self.bytes = 0, 0

    def check(self):
        _jpc_need(self.clock() < self.end and self.reads <= 512 and self.bytes <= 262144)

    def _before(self):
        self.check()
        _jpc_need(self.reads < 512)
        self.reads += 1

    def read(self, path, limit=8192):
        remaining = 262144 - self.bytes
        _jpc_need(remaining > 0)
        # Reserve one byte for oversize detection without exceeding the total cap.
        cap = min(limit, remaining - 1)
        self._before()
        raw = self.backend.read(path, cap)
        _jpc_need(isinstance(raw, bytes))
        self.bytes += len(raw)
        self.check()
        _jpc_need(len(raw) <= cap)
        return raw

    def tasks(self, pid):
        _jpc_need(262144 - self.bytes >= 650)
        self._before()
        names = self.backend.tasks(pid, 64)
        _jpc_need(isinstance(names, list) and 0 < len(names) <= 64)
        _jpc_need(all(isinstance(v, str) and _jpc_re.fullmatch(r'[1-9][0-9]{0,9}', v) for v in names))
        self.bytes += sum(len(v) for v in names)
        self.check()
        _jpc_need(len(set(names)) == len(names))
        return tuple(sorted(int(v) for v in names))

    def link(self, pid, tid, number):
        _jpc_need(262144 - self.bytes >= 4096)
        self._before()
        value = self.backend.link(pid, tid, number)
        _jpc_need(isinstance(value, str) and len(value.encode('utf8')) <= 4096)
        self.bytes += len(value.encode('utf8'))
        self.check()
        return value

    def elapsed(self):
        return max(0, round((self.clock() - self.start) * 1000))


def _jpc_stat_row(raw):
    text = raw.decode('utf8', 'strict')
    split = text.rfind(')')
    _jpc_need(split > 0)
    fields = text[split + 1:].split()
    _jpc_need(len(fields) >= 20 and fields[0] in JPC_STATES)
    return {'state': fields[0], 'threads': _jpc_uint(fields[17], 64), 'start': _jpc_uint(fields[19])}


def _jpc_identity(value):
    keys = {'containerId', 'imageId', 'runtimeSha', 'nonce', 'initPid', 'port'}
    _jpc_need(isinstance(value, dict) and set(value) == keys)
    for key, regex in [('containerId', r'[a-f0-9]{64}'), ('imageId', r'sha256:[a-f0-9]{64}'),
                       ('runtimeSha', r'[a-f0-9]{40}'), ('nonce', r'[a-f0-9]{32}')]:
        _jpc_need(isinstance(value[key], str) and bool(_jpc_re.fullmatch(regex, value[key])))
    _jpc_need(type(value['initPid']) is int and 0 < value['initPid'] < 2**31
              and type(value['port']) is int and 0 < value['port'] <= 65535)
    return dict(value)


def _jpc_binds(binds):
    _jpc_need(isinstance(binds, (list, tuple)) and 0 < len(binds) <= 32)
    result = []
    for value in binds:
        _jpc_need(isinstance(value, str) and len(value) <= 8192)
        parts = value.split(':')
        _jpc_need(len(parts) == 3 and parts[2] == 'ro')
        result.append((_jpc_path(parts[0]), _jpc_path(parts[1])))
    _jpc_need(len(set(dst for _, dst in result)) == len(result))
    return tuple(result)


def _jpc_group(raw, cid):
    value = raw.decode('ascii', 'strict').strip()
    _jpc_need(value.startswith('0::/') and '\n' not in value)
    relative = _jpc_path(value[3:])
    _jpc_need(relative.endswith('/docker-' + cid + '.scope') or relative.endswith('/' + cid))
    return relative


def _jpc_check_init(io, seal):
    identity = _jpc_identity(seal['identity'])
    base = '/proc/' + str(identity['initPid'])
    _jpc_need(_jpc_group(io.read(base + '/cgroup'), identity['containerId']) == seal['cgroup'])
    _jpc_need(_jpc_stat_row(io.read(base + '/stat'))['start'] == seal['startTicks'])
    _jpc_need(_jpc_group(io.read(base + '/cgroup'), identity['containerId']) == seal['cgroup'])


def jpc_bind(identity, binds, *, backend=None, clock=_jpc_time.monotonic, budget_ms=250):
    """Private one-time seal after verified Docker identity. Never serialize it."""
    try:
        io = _JpcBudget(backend or _JpcProc(), clock, budget_ms)
        identity = _jpc_identity(identity)
        _jpc_need(_jpc_os.uname().machine == 'x86_64')
        mounts = _jpc_binds(binds)
        base = '/proc/' + str(identity['initPid'])
        group = _jpc_group(io.read(base + '/cgroup'), identity['containerId'])
        start = _jpc_stat_row(io.read(base + '/stat'))['start']
        seal = {'identity': identity, 'cgroup': group, 'startTicks': start, 'binds': mounts}
        _jpc_check_init(io, seal)
        return seal
    except Exception:
        return None


def _jpc_call(raw):
    text = raw.decode('ascii', 'strict').strip()
    if text == 'running':
        return 'running', None
    parts = text.split()
    _jpc_need(len(parts) in (3, 9))
    if parts[0] == '-1':
        _jpc_need(len(parts) == 3 and all(_jpc_re.fullmatch(r'(?:0x[0-9a-fA-F]{1,16}|[0-9]{1,20})', v) for v in parts[1:]))
        return 'no_syscall', None
    number = _jpc_uint(parts[0], 10000)
    _jpc_need(len(parts) == 9 and all(_jpc_re.fullmatch(r'(?:0x[0-9a-fA-F]{1,16}|[0-9]{1,20})', v) for v in parts[1:]))
    kind, arg = JPC_SYSCALLS.get(number, ('other', None))
    fd = int(parts[1 + arg], 16 if parts[1 + arg].startswith('0x') else 10) if arg is not None else None
    _jpc_need(fd is None or 0 <= fd < 2**31)
    return kind, fd


def _jpc_fdinfo(raw):
    values = {}
    for line in raw.decode('ascii', 'strict').splitlines():
        fields = line.split()
        if fields and fields[0] in ('mnt_id:', 'ino:'):
            _jpc_need(len(fields) == 2 and fields[0] not in values)
            values[fields[0]] = _jpc_uint(fields[1])
    _jpc_need(set(values) == {'mnt_id:', 'ino:'})
    return values


def _jpc_mounts(raw):
    result = {}
    lines = raw.decode('utf8', 'strict').splitlines()
    _jpc_need(0 < len(lines) <= 128)
    for line in lines:
        left, right = line.split(' - ')
        fields, tail = left.split(), right.split()
        _jpc_need(len(fields) >= 6 and len(tail) == 3)
        number = _jpc_uint(fields[0])
        _jpc_need(number not in result)
        fs = tail[0]
        result[number] = ('network_fs' if fs in ('nfs', 'nfs4', 'cifs', 'smb3') else
                          'block_fs' if fs in ('ext2', 'ext3', 'ext4', 'xfs', 'btrfs', 'zfs') else
                          'overlay' if fs == 'overlay' else 'tmpfs' if fs == 'tmpfs' else
                          'fuse' if fs == 'fuse' or fs.startswith('fuse.') else 'other')
    return result


def _jpc_file_label(target, binds):
    # Exact file names under actual verified readonly binds, never basename-only.
    labels = set()
    for src, dst in binds:
        translated = target if target == dst or target.startswith(dst + '/') else (
            dst + target[len(src):] if target == src or target.startswith(src + '/') else None)
        if translated is None:
            continue
        if dst == '/app/data/knowledge/encyclopedia/calculation-v1.json' and translated == dst:
            labels.add('calculation')
        if dst == '/run/avtocena-china-generation':
            match = _jpc_re.fullmatch(_jpc_re.escape(dst) + r'/(query|details)\.sqlite', translated)
            if match:
                labels.add('china_' + match[1])
        for market in JPC_MARKETS[1:]:
            if dst == '/run/avtocena-' + market + '-catalog':
                match = _jpc_re.fullmatch(_jpc_re.escape(dst) + '/generations/gen_' + market + r'_[1-9][0-9]*_[1-9][0-9]*/(query|details)\.sqlite', translated)
                if match:
                    labels.add(market + '_' + match[1])
    _jpc_need(len(labels) <= 1)
    return next(iter(labels)) if labels else 'unknown'


def jpc_snapshot(seal, *, backend=None, clock=_jpc_time.monotonic, budget_ms=250):
    """Sanitized non-atomic observations; any detected identity change fails closed."""
    io = None
    try:
        io = _JpcBudget(backend or _JpcProc(), clock, budget_ms)
        _jpc_need(isinstance(seal, dict) and set(seal) == {'identity', 'cgroup', 'startTicks', 'binds'})
        _jpc_need(type(seal['startTicks']) is int and 0 <= seal['startTicks'] < 2**53)
        _jpc_need(isinstance(seal['binds'], tuple) and 0 < len(seal['binds']) <= 32)
        _jpc_need(all(isinstance(pair, tuple) and len(pair) == 2 for pair in seal['binds']))
        _jpc_need(_jpc_binds([src + ':' + dst + ':ro' for src, dst in seal['binds']]) == seal['binds'])
        _jpc_need(_jpc_os.uname().machine == 'x86_64')
        _jpc_check_init(io, seal)
        cid = seal['identity']['containerId']
        group = _jpc_group(('0::' + seal['cgroup']).encode(), cid)
        members_path = '/sys/fs/cgroup' + group + '/cgroup.procs'
        members_raw = io.read(members_path, 4096)
        members = tuple(sorted(_jpc_uint(v, 2**31 - 1) for v in members_raw.decode('ascii').splitlines()))
        _jpc_need(0 < len(members) <= 8 and len(set(members)) == len(members) and members[0] > 0
                  and seal['identity']['initPid'] in members)
        leaders, threads, task_sets, rows, mounts_raw = {}, {}, {}, [], {}
        for pid in members:
            base = '/proc/' + str(pid)
            _jpc_need(_jpc_group(io.read(base + '/cgroup'), cid) == group)
            leader = _jpc_stat_row(io.read(base + '/stat'))
            tasks = io.tasks(pid)
            _jpc_need(pid in tasks and len(tasks) == leader['threads'] and len(rows) + len(tasks) <= 64)
            leaders[pid], task_sets[pid] = leader, tasks
            for tid in tasks:
                task = base + '/task/' + str(tid)
                _jpc_need(_jpc_group(io.read(task + '/cgroup'), cid) == group)
                row = _jpc_stat_row(io.read(task + '/stat'))
                _jpc_need(tid != pid or row['start'] == leader['start'])
                threads[(pid, tid)] = row
                rows.append((pid, tid, task, row['state']))
        candidates = sorted((r for r in rows if r[3] == 'D' or r[3] == 'S' and r[0] == r[1]),
                            key=lambda r: (r[3] != 'D', r[0], r[1]))
        selected = candidates[:8]
        waits, calls = dict.fromkeys(JPC_WAITS, 0), dict.fromkeys(JPC_CALLS, 0)
        files, filesystems = dict.fromkeys(JPC_FILES, 0), dict.fromkeys(JPC_FS, 0)
        observations = []
        for pid, tid, task, observed_state in selected:
            try:
                symbol = io.read(task + '/wchan', 256).decode('ascii', 'strict').strip()
                _jpc_need(bool(_jpc_re.fullmatch(r'[a-zA-Z0-9_]{1,128}', symbol)))
                wait = JPC_WAIT_SYMBOLS.get(symbol, 'other')
            except PermissionError:
                wait = 'unavailable'
            try:
                syscall = io.read(task + '/syscall', 1024)
                kind, number = _jpc_call(syscall)
            except PermissionError:
                syscall, kind, number = None, 'unavailable', None
            fs_kind = file_kind = 'unavailable' if kind == 'unavailable' else 'not_applicable'
            if number is not None:
                mounts_raw[task] = io.read(task + '/mountinfo', 65536)
                mount = _jpc_mounts(mounts_raw[task])
                info_path = task + '/fdinfo/' + str(number)
                info = _jpc_fdinfo(io.read(info_path, 4096))
                target = io.link(pid, tid, number)
                fs_kind = mount.get(info['mnt_id:'], 'unknown')
                file_kind = _jpc_file_label(target, seal['binds'])
                _jpc_need(io.link(pid, tid, number) == target and _jpc_fdinfo(io.read(info_path, 4096)) == info)
            if syscall is not None:
                _jpc_need(io.read(task + '/syscall', 1024) == syscall)
            waits[wait] += 1
            calls[kind] += 1
            filesystems[fs_kind] += 1
            files[file_kind] += 1
            observations.append({'state': observed_state, 'waitCategory': wait, 'syscallKind': kind,
                                 'filesystemKind': fs_kind, 'fileLabel': file_kind})
        for pid in members:
            base = '/proc/' + str(pid)
            _jpc_need(io.tasks(pid) == task_sets[pid])
            for tid in task_sets[pid]:
                task = base + '/task/' + str(tid)
                _jpc_need(_jpc_stat_row(io.read(task + '/stat'))['start'] == threads[(pid, tid)]['start'])
                _jpc_need(_jpc_group(io.read(task + '/cgroup'), cid) == group)
                if task in mounts_raw:
                    _jpc_need(io.read(task + '/mountinfo', 65536) == mounts_raw[task])
            after = _jpc_stat_row(io.read(base + '/stat'))
            _jpc_need(after['start'] == leaders[pid]['start'] and after['threads'] == leaders[pid]['threads'])
            _jpc_need(_jpc_group(io.read(base + '/cgroup'), cid) == group)
        _jpc_need(tuple(sorted(_jpc_uint(v, 2**31 - 1) for v in io.read(members_path, 4096).decode('ascii').splitlines())) == members)
        _jpc_check_init(io, seal)
        io.check()
        return {'version': 1, 'kind': JPC_KIND, 'state': 'read', 'atomic': False, 'elapsedMs': io.elapsed(),
                'procReads': io.reads, 'procBytes': io.bytes,
                'leaders': {'observed': len(leaders), 'states': {k: sum(v['state'] == k for v in leaders.values()) for k in JPC_STATES}},
                'threads': {'observed': len(threads), 'states': {k: sum(v['state'] == k for v in threads.values()) for k in JPC_STATES}},
                'diagnosedThreads': len(selected), 'uninspectedWaiters': sum(r[3] in ('D', 'S') for r in rows) - len(selected),
                'waitCategories': waits, 'syscallKinds': calls, 'filesystemKinds': filesystems, 'fileLabels': files,
                'observations': observations}
    except Exception:
        return {'version': 1, 'kind': JPC_KIND, 'state': 'unavailable',
                'elapsedMs': io.elapsed() if io is not None else 0,
                'procReads': io.reads if io is not None else 0, 'procBytes': io.bytes if io is not None else 0}

"""Observe two fixed coordination-file identities; never acquire or create them.

No file bodies, process/service state, Docker, network, or publication authority.
Presence is a metadata observation, not proof that a writer is idle or a release
may proceed. The normal publisher must independently acquire its own locks.
"""
import errno
import json
import os
import signal
import stat
import sys

LOCKS = (('runtime_change', 'avtocena-runtime-change.lock'),
         ('staging_prepare', 'avtocena-staging-prepare.lock'))
OPEN = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC
HOST_SECONDS = 10
MAX_OUTPUT_BYTES = 4096


class Refused(Exception):
    def __init__(self, code, number=None):
        super().__init__(code)
        self.code, self.number = code, number


def identity(info):
    return (info.st_dev, info.st_ino, info.st_mode, info.st_uid,
            info.st_gid, info.st_nlink, info.st_size, info.st_mtime_ns, info.st_ctime_ns)


def directory_identity(info):
    # An unrelated directory entry may change while these two files remain
    # stable; bind the parent inode/owner/mode, not its entry count or mtime.
    return info.st_dev, info.st_ino, info.st_mode, info.st_uid, info.st_gid


def os_reason(error):
    number = error.errno if type(error.errno) is int and 0 < error.errno < 4096 else None
    reason = {errno.ENOENT: 'missing', errno.EACCES: 'permission_denied',
              errno.EPERM: 'permission_denied', errno.ELOOP: 'symlink'}.get(number, 'os_error')
    return reason, number


def empty_row(label):
    return {'label': label, 'status': 'unavailable', 'reason': 'unexpected_error', 'errno': None,
            'parentStable': False, 'identityStable': False, 'regular': None,
            'rootOwned': None, 'singleLink': None, 'writableByOthers': None}


def parent_chain(io):
    opened = []
    try:
        fd = io.open('/', OPEN | os.O_DIRECTORY)
        opened.append((fd, None, None, None))
        opened[-1] = (fd, None, None, directory_identity(io.fstat(fd)))
        for name in ('run', 'lock'):
            previous = fd
            before = io.stat(name, dir_fd=previous, follow_symlinks=False)
            if not stat.S_ISDIR(before.st_mode):
                raise Refused('parent_unsafe')
            fd = io.open(name, OPEN | os.O_DIRECTORY, dir_fd=previous)
            opened.append((fd, previous, name, None))
            opened[-1] = (fd, previous, name, directory_identity(io.fstat(fd)))
            if directory_identity(before) != opened[-1][3]:
                raise Refused('parent_changed')
        for fd, _, name, _ in opened:
            info = io.fstat(fd)
            if not (stat.S_ISDIR(info.st_mode) and info.st_uid == 0
                    and (not info.st_mode & 0o022 or name == 'lock' and info.st_mode & stat.S_ISVTX)):
                raise Refused('parent_unsafe')
        return opened
    except BaseException:
        for fd, _, _, _ in reversed(opened):
            io.close(fd)
        raise


def stable_parents(io, opened):
    for fd, parent, name, expected in opened:
        if directory_identity(io.fstat(fd)) != expected:
            return False
        if parent is not None and directory_identity(io.stat(name, dir_fd=parent, follow_symlinks=False)) != expected:
            return False
    return True


def named_stat(io, parent, name):
    try:
        return io.stat(name, dir_fd=parent, follow_symlinks=False)
    except FileNotFoundError:
        return None


def observe_lock(io, opened, label, name):
    row, fd, before = empty_row(label), None, None
    parent = opened[-1][0]
    try:
        before = named_stat(io, parent, name)
        if before is None:
            row.update(status='missing', reason='missing', errno=errno.ENOENT,
                       identityStable=named_stat(io, parent, name) is None)
        else:
            row.update(regular=stat.S_ISREG(before.st_mode), rootOwned=before.st_uid == 0,
                       singleLink=before.st_nlink == 1, writableByOthers=bool(before.st_mode & 0o022))
            if row['regular']:
                fd = io.open(name, OPEN, dir_fd=parent)
                descriptor_before = io.fstat(fd)
                descriptor_after = io.fstat(fd)
                after = named_stat(io, parent, name)
                row['identityStable'] = (after is not None and identity(before) == identity(descriptor_before)
                                         == identity(descriptor_after) == identity(after))
            else:
                after = named_stat(io, parent, name)
                row['identityStable'] = after is not None and identity(before) == identity(after)
            unsafe = next((reason for condition, reason in (
                (row['regular'], 'not_regular'), (row['rootOwned'], 'not_root_owned'),
                (row['singleLink'], 'multiple_links'), (not row['writableByOthers'], 'writable_by_others'))
                if not condition), None)
            row.update(status='unsafe' if unsafe else 'present', reason=unsafe or 'verified')
        row['parentStable'] = stable_parents(io, opened)
        if not row['parentStable']:
            row.update(status='changed', reason='parent_changed')
        elif not row['identityStable']:
            row.update(status='changed', reason='path_changed')
    except OSError as error:
        reason, number = os_reason(error)
        # An ENOENT during open/recheck follows an observed existing file; it
        # cannot become a successful assertion that the lock was absent.
        row.update(status='unavailable', reason=reason, errno=number, identityStable=False)
    except Refused as error:
        if error.code == 'deadline':
            raise
        row.update(status='unavailable', reason=error.code, errno=error.number, identityStable=False)
    except Exception:
        row.update(status='unavailable', reason='unexpected_error', identityStable=False)
    finally:
        if fd is not None:
            io.close(fd)
    return row, before


def observe(io=os):
    report = {'version': 1, 'kind': 'runtime-coordination-locks-readonly-v1', 'completed': False,
              'locksReady': False, 'locks': [empty_row(label) for label, _ in LOCKS],
              'fileBodiesRead': 0, 'filesystemWrites': 0, 'lockAcquisitions': 0,
              'dockerRequests': 0, 'providerRequests': 0, 'serviceCommands': 0,
              'releaseAuthority': False, 'writerQuiescenceVerified': False, 'errorCode': None}
    opened = []
    try:
        opened = parent_chain(io)
        observations = [observe_lock(io, opened, label, name) for label, name in LOCKS]
        report['locks'] = [row for row, _ in observations]
        for (_, name), (row, before) in zip(LOCKS, observations):
            if row['status'] not in ('present', 'missing', 'unsafe'):
                continue
            after = named_stat(io, opened[-1][0], name)
            if not (before is None and after is None or before is not None and after is not None
                    and identity(before) == identity(after)):
                row.update(status='changed', reason='path_changed', identityStable=False)
        # Preserve one shared parent boundary for both observations.
        if not stable_parents(io, opened):
            for row in report['locks']:
                row.update(status='changed', reason='parent_changed', parentStable=False)
        report['completed'] = all(row['status'] in ('present', 'missing', 'unsafe')
                                  and row['identityStable'] and row['parentStable'] for row in report['locks'])
        report['locksReady'] = report['completed'] and all(row['status'] == 'present' for row in report['locks'])
        if not report['completed']:
            report['errorCode'] = 'observation_incomplete'
    except OSError as error:
        reason, number = os_reason(error)
        report['errorCode'] = 'parent_unavailable'
        for row in report['locks']:
            row.update(reason=reason, errno=number)
    except Refused as error:
        report['errorCode'] = error.code
        for row in report['locks']:
            row.update(reason=error.code, errno=error.number)
    except Exception:
        report['errorCode'] = 'unexpected_error'
    finally:
        for fd, _, _, _ in reversed(opened):
            try:
                io.close(fd)
            except OSError:
                report.update(completed=False, locksReady=False, errorCode='close_failed')
    return report


def host_main():
    def expired(_signal, _frame):
        raise Refused('deadline')
    previous = signal.signal(signal.SIGALRM, expired)
    signal.setitimer(signal.ITIMER_REAL, HOST_SECONDS)
    try:
        report = observe()
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, previous)
    raw = (json.dumps(report, separators=(',', ':'), allow_nan=False) + '\n').encode('ascii')
    if len(raw) > MAX_OUTPUT_BYTES:
        return 1
    sys.stdout.buffer.write(raw)
    return 0 if report['completed'] else 1


if __name__ == '__main__':
    sys.exit(host_main())

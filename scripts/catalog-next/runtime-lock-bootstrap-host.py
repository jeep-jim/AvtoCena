"""Fixed two-file maintenance. No release, data, process or service mutation.

Requires externally observed writer quiescence. /proc observations are bounded
and are not an atomic proof against arbitrary concurrent root/fd transfers.
"""
import errno
import fcntl
import hashlib
import http.client
import json
import os
import re
import socket
import stat
import sys
import time
import urllib.parse

RUNTIME = 'd507e2cf1b5821d47497023e79150a45ea57a8af'
IMAGE = 'sha256:0411b94124e3a2dc9eb6235d8670b96e56246c14e0359d92a83228fbb9657d46'
CALCULATION = '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'
LOCK = '/run/lock/avtocena-runtime-change.lock'
BOOT_CONFIG = '/etc/tmpfiles.d/avtocena-runtime-change.conf'
BOOT_BYTES = b'f! /run/lock/avtocena-runtime-change.lock 0600 root root - -\n'
INGRESS = '/etc/nginx/conf.d/avtocena-prepare.conf'
PROC = '/proc'
ROOT_UID = 0
MAX_PROCESSES, MAX_THREADS, MAX_FDS = 8192, 32768, 262144
OPEN = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC


class Refused(Exception):
    pass


def need(value, code):
    if not value:
        raise Refused(code)


def identity(info):
    return info.st_dev, info.st_ino


def regular(info, code):
    need(stat.S_ISREG(info.st_mode) and info.st_uid == ROOT_UID
         and info.st_nlink == 1 and not info.st_mode & 0o022, code)


def bounded_read(fd, limit, code):
    before = os.fstat(fd)
    regular(before, code)
    need(0 <= before.st_size <= limit, code)
    raw = os.read(fd, limit + 1)
    after = os.fstat(fd)
    need(len(raw) == before.st_size and len(raw) <= limit
         and (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns, before.st_ctime_ns)
         == (after.st_dev, after.st_ino, after.st_size, after.st_mtime_ns, after.st_ctime_ns), code)
    return raw


def parent_directory(filename):
    """Pin each root-owned parent without following symlinks; create no dirs."""
    opened = []
    fd = os.open('/', OPEN | os.O_DIRECTORY)
    opened.append((fd, None, None))
    try:
        current = ''
        for part in filename.split('/')[1:-1]:
            current += '/' + part
            child = os.open(part, OPEN | os.O_DIRECTORY, dir_fd=fd)
            opened.append((child, fd, part))
            info = os.fstat(child)
            need(info.st_uid == ROOT_UID and stat.S_ISDIR(info.st_mode)
                 and (not info.st_mode & 0o022
                      or current == '/run/lock' and info.st_mode & stat.S_ISVTX), 'parent_unsafe')
            fd = child
        return opened
    except BaseException:
        for item, _, _ in reversed(opened):
            os.close(item)
        raise


def parents_unchanged(opened):
    for fd, parent, name in opened:
        if parent is None:
            continue
        need(identity(os.fstat(fd)) == identity(os.stat(name, dir_fd=parent, follow_symlinks=False)),
             'parent_changed')


def named_identity(parent, name, code):
    try:
        info = os.stat(name, dir_fd=parent, follow_symlinks=False)
    except FileNotFoundError:
        return None
    regular(info, code)
    return identity(info)


def lock_unchanged(fd, parent):
    info = os.fstat(fd)
    regular(info, 'lock_unsafe')
    need(identity(info) == named_identity(parent, os.path.basename(LOCK), 'lock_unsafe'), 'lock_changed')
    return identity(info)


def bounded_names(path, limit):
    result = []
    with os.scandir(path) as entries:
        for row in entries:
            if row.name.isascii() and row.name.isdecimal():
                result.append(row.name)
                need(len(result) <= limit, 'proc_overflow')
    return result


def scan_lock_fds(expected, deadline):
    """Read fd link metadata only; never open/dump other fd contents or cmdlines.

    Threads are included because a thread can have its own fd table. A vanished
    entry is counted, not called inaccessible; all other OS errors refuse. PID/
    fd churn remains a stated limit, and this does not replace writer quiescence.
    """
    counts = {'processes': 0, 'threads': 0, 'fds': 0, 'vanished': 0, 'matching': 0}
    stop = min(deadline, time.monotonic() + 12)
    try:
        pids = bounded_names(PROC, MAX_PROCESSES)
        need(str(os.getpid()) in pids, 'proc_incomplete')
        counts['processes'] = len(pids)
        for pid in pids:
            need(time.monotonic() < stop, 'proc_deadline')
            try:
                tids = bounded_names(PROC + '/' + pid + '/task', MAX_THREADS)
            except FileNotFoundError:
                counts['vanished'] += 1
                continue
            for tid in tids:
                counts['threads'] += 1
                need(counts['threads'] <= MAX_THREADS, 'proc_overflow')
                base = PROC + '/' + pid + '/task/' + tid + '/fd'
                try:
                    names = bounded_names(base, MAX_FDS)
                except FileNotFoundError:
                    counts['vanished'] += 1
                    continue
                for name in names:
                    need(time.monotonic() < stop, 'proc_deadline')
                    counts['fds'] += 1
                    need(counts['fds'] <= MAX_FDS, 'proc_overflow')
                    try:
                        target = os.readlink(base + '/' + name)
                        need(len(target) <= 4096, 'proc_overflow')
                        if target == LOCK + ' (deleted)':
                            raise Refused('deleted_lock_fd')
                        if target == LOCK:
                            counts['matching'] += 1
                            need(expected is not None and identity(os.stat(base + '/' + name)) == expected,
                                 'different_lock_fd')
                    except FileNotFoundError:
                        counts['vanished'] += 1
        return counts
    except OSError:
        raise Refused('proc_inaccessible') from None


class DockerConnection(http.client.HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(self.timeout)
        self.sock.connect('/var/run/docker.sock')


def json_get(connection, path, deadline, limit):
    try:
        connection.request('GET', path, headers={'Host': 'avtocena.com', 'Accept': 'application/json',
                                                'Connection': 'close', 'Cache-Control': 'no-cache'})
        response = connection.getresponse()
        need(response.status == 200, 'runtime_read')
        raw = bytearray()
        while True:
            remaining = deadline - time.monotonic()
            need(remaining > 0, 'deadline')
            connection.sock and connection.sock.settimeout(min(5, remaining))
            chunk = response.read(min(8192, limit + 1 - len(raw)))
            if not chunk:
                break
            raw.extend(chunk)
            need(len(raw) <= limit, 'runtime_read')
        return json.loads(raw)
    except (ValueError, UnicodeError, http.client.HTTPException):
        raise Refused('runtime_read') from None
    finally:
        connection.close()


def runtime_snapshot(deadline):
    fd = os.open(INGRESS, OPEN)
    try:
        raw = bounded_read(fd, 1024 * 1024, 'ingress_unsafe')
    finally:
        os.close(fd)
    matches = re.findall(rb'(?m)^\s*proxy_pass http://127\.0\.0\.1:(\d+);\s*$', raw)
    need(len(matches) == 1 and 3000 <= int(matches[0]) < 4000, 'ingress_unsafe')
    port = int(matches[0])
    filters = {'status': ['running'], 'publish': [str(port)], 'ancestor': [IMAGE]}
    suffix = urllib.parse.quote(json.dumps(filters, separators=(',', ':')), safe='')
    rows = json_get(DockerConnection('localhost', timeout=5), '/containers/json?all=0&filters=' + suffix,
                    deadline, 1024 * 1024)
    need(isinstance(rows, list) and len(rows) == 1, 'runtime_binding')
    row = rows[0]
    need(isinstance(row, dict) and re.fullmatch(r'[a-f0-9]{64}', row.get('Id', ''))
         and row.get('ImageID') == IMAGE and row.get('State') == 'running', 'runtime_binding')
    labels = row.get('Labels', {})
    need(labels.get('org.opencontainers.image.revision') == RUNTIME
         and labels.get('org.opencontainers.image.source') == 'https://github.com/jeep-jim/AvtoCena'
         and labels.get('avtocena.application') == 'web', 'runtime_binding')
    need(any(p.get('PrivatePort') == 3000 and p.get('PublicPort') == port
             and p.get('IP') in ('127.0.0.1', '0.0.0.0') and p.get('Type') == 'tcp'
             for p in row.get('Ports', []) if isinstance(p, dict)), 'runtime_binding')
    health = json_get(http.client.HTTPConnection('127.0.0.1', port, timeout=5), '/api/health', deadline, 65536)
    need(isinstance(health, dict) and health.get('ok') is True and health.get('releaseSha') == RUNTIME
         and health.get('calculationVersion') == CALCULATION, 'runtime_health')
    return {'ingressSha256': hashlib.sha256(raw).hexdigest(), 'containerId': row['Id'],
            'image': IMAGE, 'runtime': RUNTIME, 'port': port, 'calculationVersion': CALCULATION}


def existing_config(parent):
    try:
        fd = os.open(os.path.basename(BOOT_CONFIG), OPEN, dir_fd=parent)
    except FileNotFoundError:
        return False
    try:
        need(bounded_read(fd, len(BOOT_BYTES), 'config_unsafe') == BOOT_BYTES, 'config_conflict')
        need(identity(os.fstat(fd)) == named_identity(parent, os.path.basename(BOOT_CONFIG), 'config_unsafe'),
             'config_changed')
    finally:
        os.close(fd)
    return True


def run():
    report = {'version': 1, 'kind': 'fixed-runtime-lock-bootstrap-v1', 'completed': False,
              'runtime': RUNTIME, 'image': IMAGE, 'errorCode': None, 'errno': None,
              'lockCreated': 0, 'bootConfigCreated': 0, 'otherHostFileWrites': 0,
              'runtimeChanges': 0, 'dataChanges': 0, 'supplierRequests': 0,
              'serviceCommands': 0, 'processSignals': 0, 'healthBefore': False, 'healthAfter': False,
              'runtimeUnchanged': False, 'lockHeld': False, 'procBefore': None, 'procAfter': None,
              'writerQuiescenceVerifiedByThisScript': False, 'atomicProcSnapshotClaimed': False}
    opened, lock_fd = [], None
    deadline = time.monotonic() + 55
    try:
        need(os.geteuid() == ROOT_UID and os.getegid() == ROOT_UID, 'root_required')
        lock_dirs = parent_directory(LOCK)
        opened.extend(lock_dirs)
        config_dirs = parent_directory(BOOT_CONFIG)
        opened.extend(config_dirs)
        lock_parent, config_parent = lock_dirs[-1][0], config_dirs[-1][0]
        before = runtime_snapshot(deadline)
        report['healthBefore'] = True
        config_present = existing_config(config_parent)
        prior = named_identity(lock_parent, os.path.basename(LOCK), 'lock_unsafe')
        report['procBefore'] = scan_lock_fds(prior, deadline)
        parents_unchanged(opened)
        if prior is None:
            previous_umask = os.umask(0o077)
            try:
                lock_fd = os.open(os.path.basename(LOCK), OPEN | os.O_CREAT | os.O_EXCL, 0o600,
                                  dir_fd=lock_parent)
                report['lockCreated'] = 1
            finally:
                os.umask(previous_umask)
        else:
            lock_fd = os.open(os.path.basename(LOCK), OPEN, dir_fd=lock_parent)
            need(identity(os.fstat(lock_fd)) == prior, 'lock_changed')
        fcntl.flock(lock_fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        report['lockHeld'] = True
        current = lock_unchanged(lock_fd, lock_parent)
        if not config_present:
            previous_umask = os.umask(0o022)
            try:
                fd = os.open(os.path.basename(BOOT_CONFIG), os.O_WRONLY | os.O_CREAT | os.O_EXCL
                             | os.O_NOFOLLOW | os.O_CLOEXEC, 0o644, dir_fd=config_parent)
                report['bootConfigCreated'] = 1
            finally:
                os.umask(previous_umask)
            try:
                need(os.write(fd, BOOT_BYTES) == len(BOOT_BYTES), 'config_write')
                os.fsync(fd)
            finally:
                os.close(fd)
            os.fsync(config_parent)
        need(existing_config(config_parent), 'config_missing')
        report['procAfter'] = scan_lock_fds(current, deadline)
        need(report['procAfter']['matching'] >= 1, 'proc_incomplete')
        after = runtime_snapshot(deadline)
        report['healthAfter'] = True
        need(before == after, 'runtime_changed')
        report['runtimeUnchanged'] = True
        parents_unchanged(opened)
        need(lock_unchanged(lock_fd, lock_parent) == current, 'lock_changed')
        report['completed'] = True
    except Refused as error:
        report['errorCode'] = str(error)
    except OSError as error:
        report['errorCode'] = 'os_error'
        report['errno'] = error.errno if type(error.errno) is int and 0 < error.errno < 4096 else None
    except Exception:
        report['errorCode'] = 'unexpected_error'
    finally:
        if lock_fd is not None:
            os.close(lock_fd)
        for fd, _, _ in reversed(opened):
            os.close(fd)
    # Never unlink/overwrite a newly created file on a later failure: another
    # process may already have opened it. The explicit counters retain partial work.
    return report


def host_main():
    report = run()
    sys.stdout.write(json.dumps(report, sort_keys=True, separators=(',', ':')) + '\n')
    return 0 if report['completed'] else 1


if __name__ == '__main__':
    sys.exit(host_main())

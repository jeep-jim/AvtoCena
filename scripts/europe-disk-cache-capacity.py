#!/usr/bin/env python3
"""Bounded metadata-only allocation observations, never cleanup authority.

Directory totals overlap and must not be added. GNU du counts allocated blocks,
does not follow symlinks and stays on each starting directory's filesystem.
The observation is not an atomic snapshot of every descendant. No discovered
child name, subprocess diagnostic, environment value or file body is emitted.
"""
import datetime
import errno
import json
import os
import selectors
import stat
import subprocess
import sys
import time


ROOT_PATHS = ('/', '/usr', '/home', '/root', '/var', '/opt', '/tmp', '/boot', '/etc', '/srv')
CACHE_PATHS = ('/root/.cache', '/root/.npm', '/var/cache/apt/archives',
               '/var/cache', '/var/lib/apt/lists')
SWAP_PATHS = ('/swap.img', '/swapfile')
ROOT_COMMAND = ('/usr/bin/du', '-x', '-B1', '-P', '--null', '--max-depth=1', '--', '/')
CACHE_COMMAND = ('/usr/bin/du', '-x', '-B1', '-P', '--null', '-s', '--', '.')
COMMAND_ENV = {'LC_ALL': 'C', 'LANG': 'C', 'PATH': '/usr/bin:/bin'}
ROOT_SECONDS = 60
CACHE_SECONDS = 15
OVERALL_SECONDS = 150
REAP_SECONDS = 1
OUTPUT_LIMIT = 65536
ROOT_ROW_LIMIT = 256
MAX_BYTES = 9007199254740991
DIRECTORY_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC
ERRORS = frozenset(('missing', 'symlink', 'not_directory', 'not_regular', 'hardlink',
                    'unavailable', 'unstable', 'timeout', 'deadline', 'output_bound',
                    'command_failed', 'invalid_output', 'other_filesystem'))


class ObservationError(Exception):
    def __init__(self, code):
        self.code = code if code in ERRORS else 'unavailable'
        super().__init__(self.code)


def identity(info):
    return (info.st_dev, info.st_ino, info.st_mode, info.st_uid, info.st_gid,
            info.st_nlink, info.st_size, info.st_mtime_ns, info.st_ctime_ns)


def pin_directory(path):
    """Open only a fixed directory, refusing every symlink ancestor by dirfd."""
    if path not in set(ROOT_PATHS) | set(CACHE_PATHS):
        raise ObservationError('unavailable')
    fd = None
    try:
        fd = os.open('/', DIRECTORY_FLAGS)
        chain = [identity(os.fstat(fd))]
        for component in path.split('/')[1:]:
            if not component:
                continue
            before = os.stat(component, dir_fd=fd, follow_symlinks=False)
            if stat.S_ISLNK(before.st_mode):
                raise ObservationError('symlink')
            if not stat.S_ISDIR(before.st_mode):
                raise ObservationError('not_directory')
            next_fd = os.open(component, DIRECTORY_FLAGS, dir_fd=fd)
            after = os.fstat(next_fd)
            if identity(before) != identity(after):
                os.close(next_fd)
                raise ObservationError('unstable')
            os.close(fd)
            fd = next_fd
            chain.append(identity(after))
        return {'path': path, 'fd': fd, 'chain': tuple(chain), 'device': os.fstat(fd).st_dev}
    except Exception as error:
        if fd is not None:
            os.close(fd)
        if isinstance(error, ObservationError):
            raise
        if isinstance(error, FileNotFoundError):
            raise ObservationError('missing') from None
        if isinstance(error, OSError) and error.errno == errno.ELOOP:
            raise ObservationError('symlink') from None
        raise ObservationError('unavailable') from None


def directory_stable(pin):
    fresh = None
    try:
        fresh = pin_directory(pin['path'])
        return (fresh['chain'] == pin['chain']
                and identity(os.fstat(pin['fd'])) == pin['chain'][-1])
    except (ObservationError, OSError):
        return False
    finally:
        if fresh is not None:
            os.close(fresh['fd'])


def require_time(deadline):
    if time.monotonic() >= deadline:
        raise ObservationError('deadline')


def run_du(path, pin, deadline):
    """One fixed du process, bounded output/time, no shell or inherited secrets.

Cache du runs at '.' in the already opened exact directory. Using its fd as
cwd prevents a replaced pathname or ancestor from redirecting the traversal.
Only the observer's own du process may be terminated on timeout/output limit.
"""
    if path not in ('/', *CACHE_PATHS) or pin.get('path') != path:
        raise ObservationError('unavailable')
    require_time(deadline)
    argv = ROOT_COMMAND if path == '/' else CACHE_COMMAND
    limit = ROOT_SECONDS if path == '/' else CACHE_SECONDS
    expires = min(deadline, time.monotonic() + limit)
    process = None
    selector = None
    try:
        process = subprocess.Popen(argv, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                   stderr=subprocess.DEVNULL, shell=False, close_fds=True,
                                   cwd='/proc/self/fd/' + str(pin['fd']), pass_fds=(pin['fd'],),
                                   env=dict(COMMAND_ENV))
        selector = selectors.DefaultSelector()
        selector.register(process.stdout, selectors.EVENT_READ)
        output = bytearray()
        while True:
            remaining = expires - time.monotonic()
            if remaining <= 0:
                raise ObservationError('deadline' if time.monotonic() >= deadline else 'timeout')
            if not selector.select(min(remaining, 0.25)):
                continue
            chunk = os.read(process.stdout.fileno(), min(16384, OUTPUT_LIMIT + 1 - len(output)))
            if not chunk:
                break
            output.extend(chunk)
            if len(output) > OUTPUT_LIMIT:
                raise ObservationError('output_bound')
        remaining = expires - time.monotonic()
        if remaining <= 0:
            raise ObservationError('deadline' if time.monotonic() >= deadline else 'timeout')
        if process.wait(timeout=remaining) != 0:
            raise ObservationError('command_failed')
        return bytes(output)
    except subprocess.TimeoutExpired:
        raise ObservationError('deadline' if time.monotonic() >= deadline else 'timeout') from None
    except OSError:
        raise ObservationError('unavailable') from None
    finally:
        if selector is not None:
            selector.close()
        if process is not None:
            if process.poll() is None:
                try:
                    process.kill()
                except OSError:
                    # A du process may exit between poll and kill. Never
                    # replace a bounded unknown result with raw diagnostics.
                    pass
                try:
                    process.wait(timeout=REAP_SECONDS)
                except (subprocess.TimeoutExpired, OSError):
                    pass
            if process.stdout is not None:
                process.stdout.close()


def parse_du(raw, root):
    if not isinstance(raw, bytes) or len(raw) > OUTPUT_LIMIT or not raw.endswith(b'\0'):
        raise ObservationError('invalid_output')
    records = raw[:-1].split(b'\0')
    if len(records) > (ROOT_ROW_LIMIT if root else 1):
        raise ObservationError('invalid_output')
    allowed = {path.encode(): path for path in ROOT_PATHS} if root else {b'.': '.'}
    result = {}
    for record in records:
        parts = record.split(b'\t', 1)
        if len(parts) != 2:
            raise ObservationError('invalid_output')
        size, name = parts
        if name not in allowed:
            if root:
                continue
            raise ObservationError('invalid_output')
        if not size or len(size) > 16 or not size.isdigit() or int(size) > MAX_BYTES:
            raise ObservationError('invalid_output')
        path = allowed[name]
        if path in result:
            raise ObservationError('invalid_output')
        result[path] = int(size)
    if ('/' if root else '.') not in result:
        raise ObservationError('invalid_output')
    return result


def row(path, group, status, *, allocated=None, logical=None, same_filesystem=None):
    if path not in (*ROOT_PATHS, *CACHE_PATHS, *SWAP_PATHS):
        raise ObservationError('unavailable')
    return {'path': path, 'group': group, 'status': status, 'measurementComplete': status == 'ok',
            'allocatedBytes': allocated if status == 'ok' else None,
            'logicalBytes': logical if status == 'ok' else None,
            'sameFilesystemAsRoot': same_filesystem, 'nonAdditive': True,
            'atomicSnapshot': False, 'contentsVerified': False}


def observe_root(deadline):
    pins, failures = {}, {}
    try:
        for path in ROOT_PATHS:
            try:
                require_time(deadline)
                pins[path] = pin_directory(path)
            except ObservationError as error:
                failures[path] = error.code
        device = pins['/']['device'] if '/' in pins else None
        try:
            if '/' not in pins:
                raise ObservationError(failures.get('/', 'unavailable'))
            sizes = parse_du(run_du('/', pins['/'], deadline), True)
            failure = None
        except ObservationError as error:
            sizes, failure = {}, error.code
        rows = []
        for path in ROOT_PATHS:
            pin = pins.get(path)
            same = pin['device'] == device if pin is not None and device is not None else None
            status = failures.get(path) or failure
            if status is None:
                if not directory_stable(pin):
                    status = 'unstable'
                elif not same:
                    status = 'other_filesystem'
                elif path not in sizes:
                    status = 'invalid_output'
                else:
                    status = 'ok'
            rows.append(row(path, 'root_summary', status, allocated=sizes.get(path), same_filesystem=same))
        return rows, device
    finally:
        for pin in pins.values():
            os.close(pin['fd'])


def observe_cache(path, deadline, root_device):
    pin = None
    try:
        if path not in CACHE_PATHS:
            raise ObservationError('unavailable')
        require_time(deadline)
        pin = pin_directory(path)
        size = parse_du(run_du(path, pin, deadline), False)['.']
        if not directory_stable(pin):
            raise ObservationError('unstable')
        return row(path, 'cache_candidate', 'ok', allocated=size,
                   same_filesystem=pin['device'] == root_device if root_device is not None else None)
    except ObservationError as error:
        return row(path, 'cache_candidate', error.code)
    finally:
        if pin is not None:
            os.close(pin['fd'])


def observe_swap(path, deadline, root_device):
    pin = None
    try:
        if path not in SWAP_PATHS:
            raise ObservationError('unavailable')
        require_time(deadline)
        pin = pin_directory('/')
        first = os.stat(path[1:], dir_fd=pin['fd'], follow_symlinks=False)
        if stat.S_ISLNK(first.st_mode):
            raise ObservationError('symlink')
        if not stat.S_ISREG(first.st_mode):
            raise ObservationError('not_regular')
        if first.st_nlink != 1:
            raise ObservationError('hardlink')
        second = os.stat(path[1:], dir_fd=pin['fd'], follow_symlinks=False)
        if identity(first) != identity(second) or not directory_stable(pin):
            raise ObservationError('unstable')
        if not (0 <= first.st_size <= MAX_BYTES and 0 <= first.st_blocks * 512 <= MAX_BYTES):
            raise ObservationError('unavailable')
        return row(path, 'swap_metadata', 'ok', logical=first.st_size, allocated=first.st_blocks * 512,
                   same_filesystem=first.st_dev == root_device if root_device is not None else None)
    except FileNotFoundError:
        return row(path, 'swap_metadata', 'missing')
    except ObservationError as error:
        return row(path, 'swap_metadata', error.code)
    except OSError:
        return row(path, 'swap_metadata', 'unavailable')
    finally:
        if pin is not None:
            os.close(pin['fd'])


def emit(event, **data):
    print(json.dumps({'event': event, 'version': 1, 'readOnly': True, 'inventoryOnly': True,
                      'releaseAuthority': False, 'cleanupAuthority': False, **data}, sort_keys=True), flush=True)


def main():
    started = time.monotonic()
    deadline = started + OVERALL_SECONDS
    emit('disk_cache_scope', kind='europe-disk-cache-capacity-v1', rootPaths=list(ROOT_PATHS),
         cachePaths=list(CACHE_PATHS), swapPaths=list(SWAP_PATHS), sameFilesystemTraversal=True,
         symlinksFollowed=False, maximumCommands=1 + len(CACHE_PATHS), outputLimitPerCommand=OUTPUT_LIMIT,
         rootTimeoutSeconds=ROOT_SECONDS, cacheTimeoutSeconds=CACHE_SECONDS,
         overallTimeoutSeconds=OVERALL_SECONDS, childTerminationGraceSeconds=REAP_SECONDS)
    rows, device = observe_root(deadline)
    for item in rows:
        emit('disk_cache_path', **item)
    for path in CACHE_PATHS:
        item = observe_cache(path, deadline, device)
        rows.append(item)
        emit('disk_cache_path', **item)
    for path in SWAP_PATHS:
        item = observe_swap(path, deadline, device)
        rows.append(item)
        emit('disk_cache_path', **item)
    unknown = [item for item in rows if not item['measurementComplete']]
    emit('disk_cache_complete', completed=True, measurements=len(rows),
         knownMeasurements=len(rows) - len(unknown), unknownMeasurements=len(unknown),
         inventoryComplete=not unknown, nonAdditive=True, atomicSnapshot=False,
         withinDeadline=time.monotonic() <= deadline, elapsedSeconds=round(time.monotonic() - started, 3),
         at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
         fileBodyReads=0, fileWrites=0, deletions=0, providerRequests=0, dockerMutations=0)


if __name__ == '__main__':
    if len(sys.argv) != 1:
        emit('disk_cache_complete', completed=False, inventoryComplete=False, errorCode='arguments_forbidden')
        sys.exit(1)
    main()

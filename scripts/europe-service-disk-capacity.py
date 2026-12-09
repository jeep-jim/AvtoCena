#!/usr/bin/env python3
"""Encrypt bounded service-directory metadata; public output never names children."""
import base64
import datetime
import errno
import fcntl
import hashlib
import json
import os
import selectors
import stat
import subprocess
import sys
import time

PARENTS = ('/opt', '/var', '/var/lib', '/var/www')
DU_COMMAND = ('/usr/bin/du', '-x', '-B1', '-P', '--null', '-a', '--max-depth=1', '--', '.')
CMS_PREFIX = ('/usr/bin/openssl', 'cms', '-encrypt', '-binary', '-outform', 'DER',
              '-aes-256-cbc', '-recip')
COMMAND_ENV = {'LC_ALL': 'C', 'LANG': 'C', 'PATH': '/usr/bin:/bin', 'OPENSSL_CONF': '/dev/null'}
CERTIFICATE_SHA256 = 'e42c315d5772335d5ffe32e2f8da221a7a3c40f1e898550fa272da7555e79cad'
CERTIFICATE_BASE64 = 'LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUVTVENDQXJHZ0F3SUJBZ0lVTG5aakZiNkI0MzgvY3RFWkxVZmRQWERWZjNzd0RRWUpLb1pJaHZjTkFRRUwKQlFBd05ERXlNREFHQTFVRUF3d3BRWFowYjBObGJtRWdZbTkxYm1SbFpDQmthWE5ySUcxbGRHRmtZWFJoSURJdwpNall0TVRJdE1Ea3dIaGNOTWpZeE1qQTVNRGcxTkRVNVdoY05Nall4TWpFeU1EZzFORFU1V2pBME1USXdNQVlEClZRUUREQ2xCZG5SdlEyVnVZU0JpYjNWdVpHVmtJR1JwYzJzZ2JXVjBZV1JoZEdFZ01qQXlOaTB4TWkwd09UQ0MKQWFJd0RRWUpLb1pJaHZjTkFRRUJCUUFEZ2dHUEFEQ0NBWW9DZ2dHQkFMRkR0TXhIYVcwN3NTVzA2aUNKY0dDSwpDMFUrQkNPMXV0NmNTZUNDemZyVHhpZlN0RVI3bGt5dWlZdEI2RUFBKzBsZWlzeVRNdVJaeG9ZMFF2anpJNjgyCkx1S21STWxxNTVWS2Y2c2VaL0lZSUs4RW0vSEZCRGZBalE5SVR1eFJ5dkJFbjFIbkJqcTM4SmlaR2E1NEY0NXMKSW5pQWhXWWo0V081U3JBRjIvWmRXMVJ6cm9pMy9PaUtuQ1BOSWJYbC9nVTJrdlphQXZJaFZmTU1YaGFyaUF6QQpjY3VpbGhubHlMODRxcFJwRHdTMmlDUzhVdElOaUpZeEdmaGRwUWJ0UytwUTRFdXNHdDY2WXhtYTc1K0NXSmlmCjlXaGZ0cngyL1c3ZXNHait3MkpWMlJiT1VXVGlyRExGNENSdllTMzhwNHlwOW1vTmYwL3pWbFc4QXFpdjdNS2cKTGw5b3Bhdk8vaVNlOG5WNnVTUmVzcDZuVEM5YkRwZnBjUWQyNUU1T3lvQ1pVZXVFek5Ra25vTWZIdE5pNnZOMwpreWcyL3VPcGtxc0ZacnBKVmtwZVZjVlNoNUdBMVNmb0Fmejl5Zm15d21aTHFYZTl5RUhWTjEwd25nWkdwalB6Cnp5ME1XVnlBYktsL3hKNjhOUVVmWDBpNjZGR0RkaDlJdVh4K1VWUEppd0lEQVFBQm8xTXdVVEFkQmdOVkhRNEUKRmdRVW1vNmRyK0xwWFV4TjdCWnFlMk1iRm5DTUY4b3dId1lEVlIwakJCZ3dGb0FVbW82ZHIrTHBYVXhON0JacQplMk1iRm5DTUY4b3dEd1lEVlIwVEFRSC9CQVV3QXdFQi96QU5CZ2txaGtpRzl3MEJBUXNGQUFPQ0FZRUFUaTBqCmlkMVArMUx1aG41YS9xVFVnZjFFbU4wYXE4SjNsajMvcWlySXdoNkx6Yjh4WmRYaXBCRysya3pFdWJFNTFPeDUKck1NdVFLU2h0S01zeHVTY0hGQi9wQVpLaHF2YlF3dmdXaEJQalk3SDdNQUw4TGM2U2NmcEVpaDU1MGRSRDlBOQpRRDNaelJsaThrQnRxV3h3WEwya3ViMlc5N1Ixa0ErTWJER2RKWUx1aWFyYUpQQVgycHRlcnlNZC9aOU8zN21lCmV0V0R2NmVzY2xMQ3hpSWJ1YkNIMGpSNHhFejBQNG1HVHZPejZLYXN0dUxpK2M3TjMrdFJHOFVabnNRNE5nOEgKbGpMV0NwQWlUaVQzSlJaaDVIM2RYbHB0RFBCa0dPdm9XTTBQRVMycXFWY2xFUUFWa3VSV0tHdVZMaVEwVkdvawphd3JqQk5QSlFkNzZWcGp5MnhpSThZekE2cFdGRDYvQ2VyOUlXQ1BLNVBKOW0xRS8rOTJGbnJBaHl2SzJscDJwCnZVTmVucFdwRlJZbXRDNHU1QVB3clJLUVRsSytHMm9QaWhQc0hjMTZiNEdlaHZsOXBqa3FsY2VYaVJZL1RTWEIKUEY0ckF0R2EvY0JBTzNLUjBYL2dCSnZMQmU2SVFoNk05WlFWTS9aWTM5SDlpRlJDblFXdlRIYUxYQWRCCi0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0K'
DIRECTORY_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC
# Linux memfd/fcntl ABI; some Python builds omit these symbolic constants.
ADD_SEALS = getattr(fcntl, 'F_ADD_SEALS', 1033)
RECIPIENT_SEALS = (getattr(fcntl, 'F_SEAL_SEAL', 1) | getattr(fcntl, 'F_SEAL_SHRINK', 2)
                   | getattr(fcntl, 'F_SEAL_GROW', 4) | getattr(fcntl, 'F_SEAL_WRITE', 8))
DU_SECONDS = 60
ENCRYPT_SECONDS = 15
OVERALL_SECONDS = 180
REAP_SECONDS = 1
DU_OUTPUT_LIMIT = 128 * 1024
ROW_LIMIT = 256
PRIVATE_LIMIT = 2 * 1024 * 1024
CIPHER_LIMIT = PRIVATE_LIMIT + 65536
MAX_BYTES = 9007199254740991
ERRORS = frozenset(('missing', 'symlink', 'not_directory', 'unavailable', 'unstable',
                    'deadline', 'timeout', 'output_bound', 'row_bound', 'invalid_output',
                    'command_failed', 'certificate_changed', 'payload_bound', 'encryption_failed'))

class ObservationError(Exception):
    def __init__(self, code):
        self.code = code if code in ERRORS else 'unavailable'
        super().__init__(self.code)

def require_time(deadline):
    if time.monotonic() >= deadline:
        raise ObservationError('deadline')

def metadata(info):
    mode = info.st_mode
    kind = next((name for check, name in (
        (stat.S_ISREG, 'regular'), (stat.S_ISDIR, 'directory'), (stat.S_ISLNK, 'symlink'),
        (stat.S_ISFIFO, 'fifo'), (stat.S_ISSOCK, 'socket'), (stat.S_ISBLK, 'block'),
        (stat.S_ISCHR, 'character')) if check(mode)), 'other')
    return {'type': kind, 'mode': mode, 'sizeBytes': info.st_size, 'allocatedBytes': info.st_blocks * 512,
            'links': info.st_nlink, 'mtimeNs': info.st_mtime_ns, 'ctimeNs': info.st_ctime_ns,
            'inode': info.st_ino, 'device': info.st_dev}

def pin_parent(path):
    if path not in PARENTS:
        raise ObservationError('unavailable')
    fd = None
    try:
        fd = os.open('/', DIRECTORY_FLAGS)
        chain = [metadata(os.fstat(fd))]
        for component in path.split('/')[1:]:
            before = os.stat(component, dir_fd=fd, follow_symlinks=False)
            if stat.S_ISLNK(before.st_mode):
                raise ObservationError('symlink')
            if not stat.S_ISDIR(before.st_mode):
                raise ObservationError('not_directory')
            new_fd = os.open(component, DIRECTORY_FLAGS, dir_fd=fd)
            after = metadata(os.fstat(new_fd))
            if metadata(before) != after:
                os.close(new_fd)
                raise ObservationError('unstable')
            os.close(fd)
            fd = new_fd
            chain.append(after)
        return {'path': path, 'fd': fd, 'chain': chain}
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

def parent_stable(pin):
    fresh = None
    try:
        fresh = pin_parent(pin['path'])
        return fresh['chain'] == pin['chain'] and metadata(os.fstat(pin['fd'])) == pin['chain'][-1]
    except (ObservationError, OSError):
        return False
    finally:
        if fresh is not None:
            os.close(fresh['fd'])

def child_name(name):
    raw = os.fsencode(name)
    if not raw or raw in (b'.', b'..') or b'/' in raw or b'\0' in raw or len(raw) > 255:
        raise ObservationError('invalid_output')
    return raw

def children(pin, deadline):
    result = []
    try:
        with os.scandir(pin['fd']) as entries:
            for entry in entries:
                require_time(deadline)
                result.append(child_name(entry.name))
                # du's parent summary is the remaining one of 256 rows.
                if len(result) >= ROW_LIMIT:
                    raise ObservationError('row_bound')
    except OSError:
        raise ObservationError('unavailable') from None
    return sorted(result)

def child_metadata(pin, name):
    try:
        value = metadata(os.stat(name, dir_fd=pin['fd'], follow_symlinks=False))
        if not (0 <= value['sizeBytes'] <= MAX_BYTES and 0 <= value['allocatedBytes'] <= MAX_BYTES):
            raise ObservationError('unavailable')
        return value, None
    except FileNotFoundError:
        return None, 'missing'
    except (OSError, ObservationError):
        return None, 'unavailable'

def run_process(operation, fd, deadline, plaintext=None):
    """Only two fixed programs; all private stdout/stderr remains unprinted."""
    require_time(deadline)
    if operation == 'du' and plaintext is None:
        argv, cwd, limit, seconds = DU_COMMAND, '/proc/self/fd/' + str(fd), DU_OUTPUT_LIMIT, DU_SECONDS
    elif operation == 'encrypt' and isinstance(plaintext, bytes) and 0 < len(plaintext) <= PRIVATE_LIMIT:
        argv, cwd, limit, seconds = (*CMS_PREFIX, '/proc/self/fd/' + str(fd)), '/', CIPHER_LIMIT, ENCRYPT_SECONDS
    else:
        raise ObservationError('unavailable')
    expires = min(deadline, time.monotonic() + seconds)
    process = selector = None
    try:
        process = subprocess.Popen(argv, cwd=cwd, pass_fds=(fd,), close_fds=True, shell=False,
                                   env=dict(COMMAND_ENV), stdin=subprocess.PIPE if plaintext is not None else subprocess.DEVNULL,
                                   stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        selector = selectors.DefaultSelector()
        os.set_blocking(process.stdout.fileno(), False)
        selector.register(process.stdout, selectors.EVENT_READ, 'output')
        offset = 0
        if plaintext is not None:
            os.set_blocking(process.stdin.fileno(), False)
            selector.register(process.stdin, selectors.EVENT_WRITE, 'input')
        output = bytearray()
        while selector.get_map():
            remaining = expires - time.monotonic()
            if remaining <= 0:
                raise ObservationError('deadline' if time.monotonic() >= deadline else 'timeout')
            for key, _ in selector.select(min(remaining, 0.25)):
                if key.data == 'input':
                    try:
                        offset += os.write(process.stdin.fileno(), plaintext[offset:offset + 16384])
                    except BlockingIOError:
                        continue
                    except BrokenPipeError:
                        raise ObservationError('command_failed') from None
                    if offset == len(plaintext):
                        selector.unregister(process.stdin)
                        process.stdin.close()
                else:
                    try:
                        chunk = os.read(process.stdout.fileno(), min(16384, limit + 1 - len(output)))
                    except BlockingIOError:
                        continue
                    if not chunk:
                        selector.unregister(process.stdout)
                        continue
                    output.extend(chunk)
                    if len(output) > limit:
                        raise ObservationError('output_bound')
        remaining = expires - time.monotonic()
        if remaining <= 0:
            raise ObservationError('deadline' if time.monotonic() >= deadline else 'timeout')
        if process.wait(timeout=remaining) != 0:
            raise ObservationError('command_failed')
        if plaintext is not None and offset != len(plaintext):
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
                    pass
                try:
                    process.wait(timeout=REAP_SECONDS)
                except (subprocess.TimeoutExpired, OSError):
                    pass
            for stream in (process.stdin, process.stdout):
                if stream is not None and not stream.closed:
                    stream.close()

def run_du(pin, deadline):
    if pin.get('path') not in PARENTS:
        raise ObservationError('unavailable')
    return run_process('du', pin['fd'], deadline)

def parse_du(raw):
    if not isinstance(raw, bytes) or not raw or len(raw) > DU_OUTPUT_LIMIT or not raw.endswith(b'\0'):
        raise ObservationError('invalid_output')
    records = raw[:-1].split(b'\0')
    if len(records) > ROW_LIMIT:
        raise ObservationError('row_bound')
    result = {}
    for record in records:
        parts = record.split(b'\t', 1)
        if len(parts) != 2:
            raise ObservationError('invalid_output')
        size, path = parts
        if not size or len(size) > 16 or not size.isdigit() or int(size) > MAX_BYTES:
            raise ObservationError('invalid_output')
        if path == b'.':
            name = b'.'
        elif path.startswith(b'./'):
            name = child_name(path[2:])
        else:
            raise ObservationError('invalid_output')
        if name in result:
            raise ObservationError('invalid_output')
        result[name] = int(size)
    if b'.' not in result:
        raise ObservationError('invalid_output')
    return result

def observe_parent(path, deadline):
    if path not in PARENTS:
        raise ObservationError('unavailable')
    private = {'parent': path, 'complete': False, 'status': 'unavailable', 'entries': [],
               'parentBefore': None, 'parentAfter': None, 'duAllocatedBytes': None,
               'duComplete': False, 'enumerationComplete': False, 'nonAdditive': True, 'atomicSnapshot': False}
    pin = None
    try:
        require_time(deadline)
        pin = pin_parent(path)
        private['parentBefore'] = pin['chain'][-1]
        names = children(pin, deadline)
        before = {name: child_metadata(pin, name) for name in names}
        private['enumerationComplete'] = True
        private['entries'] = [{'name': os.fsdecode(name), 'nameBase64': base64.b64encode(name).decode('ascii'),
                              'before': before[name][0], 'after': None, 'stable': False,
                              'sameFilesystemAsParent': None, 'status': before[name][1] or 'unavailable',
                              'duAllocatedBytes': None} for name in names]
        try:
            totals = parse_du(run_du(pin, deadline))
            du_error = None
        except ObservationError as error:
            totals, du_error = {}, error.code
        after = {name: child_metadata(pin, name) for name in names}
        names_after = children(pin, deadline)
        private['parentAfter'] = metadata(os.fstat(pin['fd']))
        stable = names == names_after and parent_stable(pin)
        private['duComplete'] = du_error is None
        private['duAllocatedBytes'] = totals.get(b'.') if du_error is None else None
        private['unmatchedDuRows'] = [base64.b64encode(name).decode('ascii') for name in totals if name != b'.' and name not in before]
        for name, entry in zip(names, private['entries']):
            first, first_error = before[name]
            last, last_error = after[name]
            same = first is not None and first == last
            same_fs = first['device'] == private['parentBefore']['device'] if first is not None else None
            status = first_error or last_error or ('unstable' if not same or not stable else du_error)
            if status is None and not same_fs:
                status = 'other_filesystem'
            if status is None and name not in totals:
                status = 'du_not_listed'
            status = status or 'ok'
            entry.update(after=last, stable=same, sameFilesystemAsParent=same_fs,
                         status=status, duAllocatedBytes=totals.get(name) if status == 'ok' else None)
        private['complete'] = stable and du_error is None and not private['unmatchedDuRows'] and all(row['status'] == 'ok' for row in private['entries'])
        private['status'] = 'ok' if private['complete'] else du_error or ('unstable' if not stable else 'partial')
    except ObservationError as error:
        private['status'] = error.code
    except OSError:
        private['status'] = 'unavailable'
    finally:
        if pin is not None:
            os.close(pin['fd'])
    return private

def public_parent(private):
    """Projection deliberately cannot include names, inodes or arbitrary errors."""
    if private.get('parent') not in PARENTS:
        raise ObservationError('unavailable')
    complete = private['complete'] is True
    entries = private['entries']
    status = private['status'] if private['status'] in ERRORS | {'ok', 'partial'} else 'unavailable'
    known = sum(row.get('status') == 'ok' for row in entries)
    types = {kind: sum(row.get('before', {}).get('type') == kind for row in entries if row.get('before') is not None)
             for kind in ('regular', 'directory', 'symlink', 'fifo', 'socket', 'block', 'character', 'other')}
    return {'parent': private['parent'], 'measurementComplete': complete, 'status': status,
            'duAllocatedBytes': private['duAllocatedBytes'] if complete else None,
            'childrenEnumerationComplete': private['enumerationComplete'],
            'totalDirectChildren': len(entries) if private['enumerationComplete'] else None,
            'directChildrenObserved': len(entries), 'knownChildren': known, 'unknownChildren': len(entries) - known,
            'typeCounts': types, 'nonAdditive': True, 'atomicSnapshot': False}

def recipient_certificate():
    try:
        value = base64.b64decode(CERTIFICATE_BASE64, validate=True)
    except Exception:
        raise ObservationError('certificate_changed') from None
    if len(value) > 16384 or hashlib.sha256(value).hexdigest() != CERTIFICATE_SHA256:
        raise ObservationError('certificate_changed')
    return value

def encrypt_payload(plaintext, deadline):
    if not isinstance(plaintext, bytes) or not 0 < len(plaintext) <= PRIVATE_LIMIT:
        raise ObservationError('payload_bound')
    require_time(deadline)
    cert = recipient_certificate()
    fd = None
    try:
        fd = os.memfd_create('europe-service-inventory-recipient', os.MFD_CLOEXEC | os.MFD_ALLOW_SEALING)
        offset = 0
        while offset < len(cert):
            require_time(deadline)
            written = os.write(fd, cert[offset:])
            if written <= 0:
                raise ObservationError('encryption_failed')
            offset += written
        os.lseek(fd, 0, os.SEEK_SET)
        fcntl.fcntl(fd, ADD_SEALS, RECIPIENT_SEALS)
        result = run_process('encrypt', fd, deadline, plaintext)
        if not result or len(result) > CIPHER_LIMIT or result[0] != 0x30:
            raise ObservationError('encryption_failed')
        return result
    except OSError:
        raise ObservationError('encryption_failed') from None
    finally:
        if fd is not None:
            os.close(fd)

def emit(event, **data):
    print(json.dumps({'event': event, 'version': 1, 'readOnly': True, 'inventoryOnly': True,
                      'releaseAuthority': False, 'cleanupAuthority': False, **data}, sort_keys=True), flush=True)

def main():
    started = time.monotonic()
    deadline = started + OVERALL_SECONDS
    emit('service_disk_scope', parents=list(PARENTS), recipientCertificateSha256=CERTIFICATE_SHA256,
         maximumDuCommands=4, maximumEncryptionCommands=1, duTimeoutSeconds=DU_SECONDS,
         overallTimeoutSeconds=OVERALL_SECONDS, encryptionBudgetSeconds=ENCRYPT_SECONDS,
         duOutputLimit=DU_OUTPUT_LIMIT, maximumRowsPerParent=ROW_LIMIT, symlinksFollowed=False)
    try:
        # Validate the embedded recipient before collecting any private name.
        recipient_certificate()
        private = {'version': 1, 'kind': 'europe-service-disk-private-v1',
                   'recipientCertificateSha256': CERTIFICATE_SHA256, 'parents': [],
                   'atomicSnapshot': False, 'cleanupAuthority': False, 'releaseAuthority': False}
        for path in PARENTS:
            value = observe_parent(path, deadline - ENCRYPT_SECONDS)
            private['parents'].append(value)
            emit('service_disk_parent', **public_parent(value))
        private['observedAt'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
        plaintext = json.dumps(private, ensure_ascii=True, separators=(',', ':')).encode('ascii')
        ciphertext = encrypt_payload(plaintext, deadline)
        emit('service_disk_encrypted', kind='europe-service-disk-cms-v1',
             recipientCertificateSha256=CERTIFICATE_SHA256, format='CMS-DER-AES-256-CBC',
             ciphertextBase64=base64.b64encode(ciphertext).decode('ascii'),
             ciphertextSha256=hashlib.sha256(ciphertext).hexdigest(), ciphertextBytes=len(ciphertext),
             plaintextBytes=len(plaintext), observedAt=private['observedAt'])
        emit('service_disk_complete', completed=True, encrypted=True,
             inventoryComplete=all(row['complete'] for row in private['parents']),
             unknownParents=sum(not row['complete'] for row in private['parents']),
             elapsedSeconds=round(time.monotonic() - started, 3), withinDeadline=time.monotonic() <= deadline,
             fileBodyReads=0, diskWrites=0, deletions=0, providerRequests=0, dockerMutations=0)
        return 0
    except Exception as error:
        code = error.code if isinstance(error, ObservationError) else 'unavailable'
        emit('service_disk_complete', completed=False, encrypted=False, inventoryComplete=False,
             errorCode=code, recipientCertificateSha256=CERTIFICATE_SHA256)
        return 1

if __name__ == '__main__':
    if len(sys.argv) != 1:
        emit('service_disk_complete', completed=False, encrypted=False, inventoryComplete=False, errorCode='arguments_forbidden')
        sys.exit(1)
    sys.exit(main())

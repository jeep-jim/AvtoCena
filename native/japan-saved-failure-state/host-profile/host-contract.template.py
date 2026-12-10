"""Single fixed diagnostic under the accepted-runtime lock.

The authenticated bootstrap alone supplies its own sshd environment and the
hash-bound Node program. Wire input never chooses an IP, SQL, URL or command.
This candidate remains dormant until its reviewed source enables execution.
"""
import contextlib
import datetime
import errno
import fcntl
import hashlib
import http.client
import ipaddress
import json
import os
from pathlib import Path
import re
import selectors
import signal
import stat
import subprocess
import sys
import time

METHOD = 'japan_saved_failure_state_v1'
EXECUTION_ENABLED = False
ACCEPTED_RUNTIME = '4f8010b44e0f49dc1baa23ea083b2b37a5ce0b60'
ACCEPTED_IMAGE = None
CALCULATION = '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'
ACCEPTED_RECEIPT = None
KNOWN_REFUSED_UNTIL_MS = None
SCOPE_SHA256 = None
EXPECTED_PROGRAM_SHA256 = None
MAX_FRAME_BYTES = 1024
MAX_REPORT_BYTES = 16384
HOST_SECONDS = 60
CONFIG = Path('/etc/nginx/conf.d/avtocena-prepare.conf')
LOCK = Path('/run/lock/avtocena-runtime-change.lock')
DOCKER = '/usr/bin/docker'
DOCKER_HOST = '--host=unix:///var/run/docker.sock'
SHA64 = re.compile(r'[a-f0-9]{64}')


class ProbeRefused(Exception):
    pass


def need(value, code):
    if not value:
        raise ProbeRefused(code)


def ssh_peer(environment):
    """Return a private peer value; never include it in an output or exception."""
    raw = environment.get('SSH_CONNECTION', '')
    need(isinstance(raw, str) and len(raw) <= 256 and raw.isascii()
         and not re.search(r'[\x00-\x1f\x7f]', raw), 'ssh_peer_missing')
    parts = raw.split(' ')
    need(len(parts) == 4 and all(parts), 'ssh_peer_invalid')
    try:
        peer, server = ipaddress.ip_address(parts[0]), ipaddress.ip_address(parts[2])
    except ValueError:
        raise ProbeRefused('ssh_peer_invalid') from None
    need('%' not in parts[0] and '%' not in parts[2], 'ssh_peer_invalid')
    need(peer.is_global and not peer.is_multicast and not peer.is_reserved
         and not peer.is_loopback and not peer.is_link_local and not peer.is_unspecified,
         'ssh_peer_not_global')
    need(all(re.fullmatch(r'[1-9][0-9]{0,4}', port) and 1 <= int(port) <= 65535
             for port in (parts[1], parts[3])), 'ssh_peer_invalid')
    need(not server.is_unspecified and not server.is_multicast, 'ssh_peer_invalid')
    return str(peer)


def fixed_frame(raw):
    need(isinstance(raw, bytes) and 0 < len(raw) <= MAX_FRAME_BYTES, 'frame_size')
    def unique_object(pairs):
        out = {}
        for key, value in pairs:
            need(key not in out, 'frame_shape')
            out[key] = value
        return out
    try:
        value = json.loads(raw.decode('utf-8', errors='strict'), object_pairs_hook=unique_object)
    except (UnicodeError, ValueError, TypeError):
        raise ProbeRefused('frame_shape') from None
    need(isinstance(value, dict) and set(value) == {'version', 'id', 'method', 'params'}
         and type(value['version']) is int and value['version'] == 1
         and type(value['id']) is int and value['params'] == {} and isinstance(value['params'], dict),
         'frame_shape')
    need((value['id'], value['method']) in ((1, METHOD), (2, 'close')), 'method')
    return value


def known_refusal_blocks(now_ms, refused_until_ms):
    """A known active refusal is a stop, never permission to choose another peer."""
    need(type(now_ms) is int and now_ms >= 0, 'clock')
    need(refused_until_ms is None or type(refused_until_ms) is int and refused_until_ms >= 0, 'refusal_state')
    return refused_until_ms is not None and now_ms < refused_until_ms


class FixedCountProtocol:
    def __init__(self, sshd_environment, host=None, clock_ms=None):
        self._peer = ssh_peer(sshd_environment)
        self._attempted = False
        self._closed = False
        self._host = host
        self._clock_ms = clock_ms or (lambda: int(time.time() * 1000))
        self._provider_requests = 0

    def accept(self, raw):
        need(not self._closed, 'closed')
        value = fixed_frame(raw)
        if value['method'] == 'close':
            need(self._attempted, 'sequence')
            self._closed = True
            return {'closed': True, 'providerRequests': self._provider_requests}
        need(not self._attempted, 'already_attempted')
        self._attempted = True
        need(EXECUTION_ENABLED and isinstance(ACCEPTED_RUNTIME, str) and isinstance(ACCEPTED_IMAGE, str),
             'execution_disabled')
        need(not known_refusal_blocks(self._clock_ms(), KNOWN_REFUSED_UNTIL_MS), 'known_refusal')
        need(self._host is not None, 'host_adapter_unbound')
        self._provider_requests = 0
        result = self._host.run(self._peer)
        self._provider_requests = result['providerRequests']
        return result


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def encoded(value):
    return (json.dumps(value, separators=(',', ':'), ensure_ascii=True, allow_nan=False) + '\n').encode('ascii')


def unique_json(raw):
    def pairs(items):
        result = {}
        for key, value in items:
            need(key not in result, 'node_output')
            result[key] = value
        return result
    try:
        return json.loads(raw.decode('utf8', errors='strict'), object_pairs_hook=pairs,
                          parse_constant=lambda _: (_ for _ in ()).throw(ProbeRefused('node_output')))
    except (ValueError, UnicodeError, TypeError):
        raise ProbeRefused('node_output') from None


def backend(raw):
    need(isinstance(raw, bytes) and 0 < len(raw) <= 1024 * 1024, 'ingress_scope')
    found = re.findall(rb'(?m)^\s*proxy_pass http://127\.0\.0\.1:(\d+);\s*$', raw)
    need(len(found) == 1 and 3000 <= int(found[0]) < 4000, 'ingress_scope')
    return int(found[0])


LOCK_FAILURE_REASONS = {
    'open': {'missing', 'permission_denied', 'symlink', 'other_os_error'},
    'stat': {'other_os_error'},
    'metadata': {'not_regular', 'not_root_owned', 'not_single_link', 'writable_by_others'},
    'acquire': {'busy', 'permission_denied', 'unsupported', 'other_os_error'},
    'held': {'other_os_error'},
}


def checked_lock_failure(value):
    if value is None:
        return None
    need(isinstance(value, dict) and set(value) == {'stage', 'reason', 'errno'}
         and isinstance(value['stage'], str) and value['stage'] in LOCK_FAILURE_REASONS
         and isinstance(value['reason'], str) and value['reason'] in LOCK_FAILURE_REASONS[value['stage']]
         and (value['errno'] is None or type(value['errno']) is int and 0 < value['errno'] < 4096)
         and (value['stage'] != 'metadata' or value['errno'] is None), 'node_output')
    return value


class RuntimeLockRefused(ProbeRefused):
    def __init__(self, stage, reason, number=None):
        super().__init__('runtime_lock')
        self.detail = checked_lock_failure({'stage': stage, 'reason': reason, 'errno': number})


def lock_os_failure(stage, error):
    number = error.errno if type(error.errno) is int and 0 < error.errno < 4096 else None
    reason = 'other_os_error'
    if stage == 'open':
        reason = {errno.ENOENT: 'missing', errno.EACCES: 'permission_denied', errno.EPERM: 'permission_denied',
                  errno.ELOOP: 'symlink'}.get(number, reason)
    elif stage == 'acquire':
        reason = {errno.EAGAIN: 'busy', errno.EWOULDBLOCK: 'busy', errno.EACCES: 'permission_denied',
                  errno.EPERM: 'permission_denied', errno.ENOSYS: 'unsupported', errno.EOPNOTSUPP: 'unsupported'}.get(number, reason)
    return RuntimeLockRefused(stage, reason, number)


@contextlib.contextmanager
def existing_lock(path=LOCK):
    fd, stage = None, 'open'
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
        stage = 'stat'
        info = os.fstat(fd)
        # Preserve the same admission predicates; expose only a fixed reason.
        for allowed, reason in [(stat.S_ISREG(info.st_mode), 'not_regular'), (info.st_uid == 0, 'not_root_owned'),
                                (info.st_nlink == 1, 'not_single_link'), (not info.st_mode & 0o022, 'writable_by_others')]:
            if not allowed:
                raise RuntimeLockRefused('metadata', reason)
        stage = 'acquire'
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        stage = 'held'
        yield
    except OSError as error:
        raise lock_os_failure(stage, error) from None
    finally:
        if fd is not None:
            os.close(fd)


@contextlib.contextmanager
def host_deadline():
    def expired(_signum, _frame):
        raise ProbeRefused('host_deadline')
    previous = signal.getsignal(signal.SIGALRM)
    signal.signal(signal.SIGALRM, expired)
    signal.setitimer(signal.ITIMER_REAL, HOST_SECONDS)
    try:
        yield
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, previous)


def bounded_command(args, *, payload=b'', deadline, max_stdout=65536, max_stderr=8192):
    """No shell; bounded pipes. Child diagnostics are consumed but never echoed."""
    need(isinstance(args, list) and args and args[0] == DOCKER, 'host_command')
    child = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                             env={'PATH': '/usr/bin:/bin', 'LANG': 'C.UTF-8'}, start_new_session=True)
    out, err = bytearray(), 0
    offset = 0
    selector = selectors.DefaultSelector()
    try:
        for stream, event in ((child.stdout, selectors.EVENT_READ), (child.stderr, selectors.EVENT_READ)):
            os.set_blocking(stream.fileno(), False)
            selector.register(stream, event)
        if payload:
            os.set_blocking(child.stdin.fileno(), False)
            selector.register(child.stdin, selectors.EVENT_WRITE)
        else:
            child.stdin.close()
        while selector.get_map():
            remaining = deadline - time.monotonic()
            need(remaining > 0, 'host_deadline')
            for key, _ in selector.select(min(remaining, 0.25)):
                stream = key.fileobj
                if stream is child.stdin:
                    try:
                        written = os.write(stream.fileno(), payload[offset:offset + 65536])
                    except BrokenPipeError:
                        written = 0
                    need(written > 0, 'node_failed')
                    offset += written
                    if offset == len(payload):
                        selector.unregister(stream)
                        stream.close()
                else:
                    data = os.read(stream.fileno(), 8192)
                    if not data:
                        selector.unregister(stream)
                        stream.close()
                    elif stream is child.stdout:
                        need(len(out) + len(data) <= max_stdout, 'node_output')
                        out.extend(data)
                    else:
                        err += len(data)
                        need(err <= max_stderr, 'node_output')
        return child.wait(timeout=max(0.01, deadline - time.monotonic())), bytes(out)
    except BaseException:
        try:
            os.killpg(child.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        child.wait(timeout=2)
        raise
    finally:
        selector.close()
        for stream in (child.stdin, child.stdout, child.stderr):
            if stream and not stream.closed:
                stream.close()


INSPECT_FORMAT = ('{"id":{{json .Id}},"image":{{json .Image}},"running":{{json .State.Running}},'
                  '"privileged":{{json .HostConfig.Privileged}},"ports":{{json .HostConfig.PortBindings}},'
                  '"revision":{{json (index .Config.Labels "org.opencontainers.image.revision")}},'
                  '"source":{{json (index .Config.Labels "org.opencontainers.image.source")}},'
                  '"application":{{json (index .Config.Labels "avtocena.application")}},'
                  '"mountDestinations":[{{range .Mounts}}{{json .Destination}},{{end}}null]}')


CONTAINER_FIELDS = ('id', 'image', 'running', 'privileged', 'ports',
                    'revision', 'source', 'application', 'mountDestinations')


def canonical_container(value):
    """Preserve projection contents; only unordered list positions may differ."""
    need(isinstance(value, dict) and set(value) == set(CONTAINER_FIELDS), 'runtime_binding')
    ports = value['ports']
    need(isinstance(ports, dict), 'runtime_binding')
    canonical_ports = {}
    for key, rows in ports.items():
        need(isinstance(key, str) and (rows is None or isinstance(rows, list)), 'runtime_binding')
        if rows is None:
            canonical_ports[key] = None
            continue
        need(all(isinstance(row, dict) for row in rows), 'runtime_binding')
        pairs = [(json.dumps(row, sort_keys=True, separators=(',', ':'), ensure_ascii=True, allow_nan=False), row)
                 for row in rows]
        need(len({key for key, _ in pairs}) == len(pairs), 'runtime_binding')
        canonical_ports[key] = [row for _, row in sorted(pairs, key=lambda pair: pair[0])]
    mounts = value['mountDestinations']
    need(isinstance(mounts, list) and len(mounts) <= 64 and mounts and mounts[-1] is None
         and all(isinstance(row, str) and row.startswith('/') and '\x00' not in row for row in mounts[:-1])
         and len(set(mounts[:-1])) == len(mounts) - 1, 'runtime_binding')
    return {**value, 'ports': canonical_ports, 'mountDestinations': sorted(mounts[:-1]) + [None]}


def checked_container(value, port):
    value = canonical_container(value)
    need(isinstance(value['id'], str) and SHA64.fullmatch(value['id']) and value['image'] == ACCEPTED_IMAGE
         and value['running'] is True and value['privileged'] is False and value['revision'] == ACCEPTED_RUNTIME
         and value['source'] == 'https://github.com/jeep-jim/AvtoCena' and value['application'] == 'web', 'runtime_binding')
    ports = value['ports']
    need(isinstance(ports, dict) and isinstance(ports.get('3000/tcp'), list)
         and any(isinstance(row, dict) and row.get('HostPort') == str(port)
                 and row.get('HostIp') in ('127.0.0.1', '0.0.0.0') for row in ports['3000/tcp']), 'runtime_binding')
    mounts = value['mountDestinations']
    protected = ['/app/node_modules', '/app/apps/web/node_modules', '/app/apps/web/.next',
                 '/app/apps/web/server.js', '/usr/local/bin', '/usr/local/lib/node_modules']
    for destination in mounts[:-1]:
        target = os.path.normpath(destination)
        need(not any(target == item or target.startswith(item + '/') or item.startswith(target.rstrip('/') + '/')
                     for item in protected), 'runtime_binding')
    return value


class SystemHostIo:
    def lock(self):
        return existing_lock()

    def ingress(self):
        fd = os.open(CONFIG, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
        try:
            before = os.fstat(fd)
            need(stat.S_ISREG(before.st_mode) and before.st_uid == 0 and before.st_nlink == 1
                 and not before.st_mode & 0o022 and before.st_size <= 1024 * 1024, 'ingress_scope')
            with os.fdopen(fd, 'rb', closefd=False) as stream:
                raw = stream.read(1024 * 1024 + 1)
            after = os.fstat(fd)
            need((before.st_ino, before.st_size, before.st_mtime_ns) ==
                 (after.st_ino, after.st_size, after.st_mtime_ns), 'ingress_scope')
            backend(raw)
            return raw
        finally:
            os.close(fd)

    def active_container(self, port, deadline):
        args = [DOCKER, DOCKER_HOST, 'container', 'ls', '--no-trunc', '--filter', 'status=running',
                '--filter', 'publish=' + str(port), '--filter', 'ancestor=' + ACCEPTED_IMAGE, '--format', '{{.ID}}']
        code, raw = bounded_command(args, deadline=min(deadline, time.monotonic() + 5), max_stdout=4096)
        ids = raw.decode('ascii', errors='strict').splitlines()
        need(code == 0 and len(ids) == 1 and SHA64.fullmatch(ids[0]), 'runtime_binding')
        return self.container(ids[0], port, deadline)

    def container(self, identity, port, deadline):
        need(isinstance(identity, str) and SHA64.fullmatch(identity), 'runtime_binding')
        code, raw = bounded_command([DOCKER, DOCKER_HOST, 'container', 'inspect', '--format', INSPECT_FORMAT, identity],
                                    deadline=min(deadline, time.monotonic() + 5))
        need(code == 0, 'runtime_binding')
        # The adapter validates this projection before use. Returning the parsed
        # values here permits finite changed-field diagnostics without exporting them.
        return unique_json(raw)

    def health(self, port, deadline):
        need(3000 <= port < 4000 and deadline > time.monotonic(), 'runtime_health')
        connection = http.client.HTTPConnection('127.0.0.1', port, timeout=min(5, deadline - time.monotonic()))
        try:
            connection.request('GET', '/api/health', headers={'Host': 'avtocena.com', 'Accept': 'application/json',
                                                            'Cache-Control': 'no-cache', 'Connection': 'close'})
            response = connection.getresponse()
            raw = response.read(65537)
            need(response.status == 200 and len(raw) <= 65536, 'runtime_health')
            value = unique_json(raw)
            need(isinstance(value, dict) and value.get('ok') is True and value.get('releaseSha') == ACCEPTED_RUNTIME
                 and value.get('calculationVersion') == CALCULATION, 'runtime_health')
        finally:
            connection.close()

    def execute(self, identity, program, peer, deadline):
        need(SHA64.fullmatch(identity) and isinstance(program, bytes) and len(program) <= 2 * 1024 * 1024,
             'runtime_binding')
        # Both values originate on this host. Neither is a protocol parameter.
        budget = min(50000, int((deadline - time.monotonic()) * 1000) - 1500)
        need(budget >= 1000, 'host_deadline')
        prefix = ('const __savedFailureSshPeer=' + json.dumps(peer) + ';\n'
                  'const __savedFailureProcessBudgetMs=' + str(budget) + ';\n').encode('ascii')
        args = [DOCKER, DOCKER_HOST, 'exec', '--interactive', '--workdir', '/app',
                '--env', 'NODE_OPTIONS=', '--env', 'NODE_PATH=', '--env', 'NODE_NO_WARNINGS=1',
                identity, '/usr/local/bin/node', '--no-addons', '-']
        return bounded_command(args, payload=prefix + program, deadline=deadline, max_stdout=8192)


# Closed saved-failure output projection. Used unchanged by host and runner.
RUNTIME_KEYS = {'version','kind','runtimeSha','startedAt','finishedAt','completed','passed','reason','records','counters',
                'sourceRowsExported','rawSqlExported','peerExported','credentialValuesExported',
                'failureMetadataMutation','ttlPolicyMutation','productionCapabilityActivated'}
COUNTER_KEYS = {'storageReads','wireBytes','acceptedBytes','blockedIoAttempts','providerRequests','quotaReservations',
                'storageWrites','objectListings','filesystemReads','filesystemWrites','blockedFilesystemAttempts'}
RECORD_KEYS = {'slot','checkedAt','readError','readStatus','readBytes','recordSha256','present','schemaValid','kind','page',
               'pageSize','outcome','startedAt','finishedAt','httpStatus','providerCode','sqlBytes','sqlSha256',
               'ageMs','ttlMs','expiresAt','active'}
REASONS = {'already_attempted','profile_pending','peer','runtime_binding','configuration_unavailable','scope_refused',
           'object_read_failed','filesystem_scope'}
READ_ERRORS = {'scope_refused','storage_status','response_too_large','response_encoding','response_size',
               'storage_timeout','storage_transport','record_invalid'}
OUTCOMES = {'visitor_restricted','client_ip_missing','not_configured','request_failed','request_timeout','connect_timeout',
            'invalid_response','empty_response','response_too_large','identity_mismatch','query_too_large',
            'quota_exhausted','quota_busy','local_busy','source_disabled','market_not_supported','operation_failed','other'}
KINDS = {'list','detail','count','models','makes','colors','census','chassis'}


def report_integer(value, maximum=9007199254740991, minimum=0):
    return type(value) is int and minimum <= value <= maximum


def report_exact(value, keys):
    return isinstance(value, dict) and set(value) == keys


def report_hash(value):
    return isinstance(value, str) and SHA64.fullmatch(value) is not None


def report_time(value):
    if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z', value):
        return None
    try:
        parsed = datetime.datetime.fromisoformat(value.replace('Z', '+00:00'))
        delta = parsed - datetime.datetime(1970, 1, 1, tzinfo=datetime.timezone.utc)
        return (delta.days * 86400 + delta.seconds) * 1000 + delta.microseconds // 1000
    except (ValueError, OverflowError):
        return None


def runtime_report(raw):
    need(isinstance(raw, bytes) and 0 < len(raw) <= 8192, 'node_output')
    value = unique_json(raw)
    if isinstance(value, dict) and value.get('kind') == 'japan-saved-failure-fatal-v1':
        need(report_exact(value, {'version','kind','reason','providerRequests','usageWritesMayHaveOccurred'})
             and type(value['version']) is int and value['version'] == 1
             and value['reason'] in {'process_failed','process_deadline','process_output'}
             and type(value['providerRequests']) is int and value['providerRequests'] == 0
             and value['usageWritesMayHaveOccurred'] is False, 'node_output')
        return value
    need(report_exact(value, RUNTIME_KEYS) and type(value['version']) is int and value['version'] == 1
         and value['kind'] == 'japan-saved-failure-runtime-v1' and value['runtimeSha'] == ACCEPTED_RUNTIME, 'node_output')
    started, finished = report_time(value['startedAt']), report_time(value['finishedAt'])
    need(started is not None and finished is not None and finished >= started
         and type(value['completed']) is bool and value['passed'] is value['completed']
         and (value['reason'] is None if value['completed'] else value['reason'] in REASONS), 'node_output')
    for key in ('sourceRowsExported','credentialValuesExported'):
        need(type(value[key]) is int and value[key] == 0, 'node_output')
    for key in ('rawSqlExported','peerExported','failureMetadataMutation','ttlPolicyMutation','productionCapabilityActivated'):
        need(value[key] is False, 'node_output')
    counters = value['counters']
    need(report_exact(counters, COUNTER_KEYS) and all(report_integer(n) for n in counters.values())
         and counters['storageReads'] <= 2 and counters['acceptedBytes'] <= 131072
         and counters['acceptedBytes'] <= counters['wireBytes'], 'node_output')
    need(all(counters[key] == 0 for key in ('providerRequests','quotaReservations','storageWrites','objectListings',
                                            'filesystemReads','filesystemWrites')), 'node_output')
    records = value['records']
    need(isinstance(records, list) and len(records) <= 2, 'node_output')
    for index, row in enumerate(records):
        need(report_exact(row, RECORD_KEYS) and row['slot'] == ('latest_stats','stats_count')[index], 'node_output')
        checked = report_time(row['checkedAt'])
        need(checked is not None and started <= checked <= finished and type(row['schemaValid']) is bool
             and (row['readError'] is None or row['readError'] in READ_ERRORS)
             and (row['readStatus'] is None or report_integer(row['readStatus'],599,100))
             and report_integer(row['readBytes']) and (row['recordSha256'] is None or report_hash(row['recordSha256']))
             and (row['present'] is None or type(row['present']) is bool), 'node_output')
        for key, maximum in (('page',1000000),('pageSize',500)):
            need(row[key] is None or report_integer(row[key],maximum,1), 'node_output')
        need(row['kind'] is None or row['kind'] in KINDS, 'node_output')
        need(row['outcome'] is None or isinstance(row['outcome'], str)
             and (row['outcome'] in OUTCOMES or re.fullmatch(r'http_[1-5]\d\d',row['outcome'])), 'node_output')
        need(row['httpStatus'] is None or report_integer(row['httpStatus'],599,100), 'node_output')
        need(row['providerCode'] is None or isinstance(row['providerCode'],str)
             and re.fullmatch(r'(bot|ban)\d{0,12}',row['providerCode']), 'node_output')
        need(row['sqlBytes'] is None or report_integer(row['sqlBytes'],65536), 'node_output')
        need(row['sqlSha256'] is None or report_hash(row['sqlSha256']), 'node_output')
        need((row['sqlBytes'] is None) == (row['sqlSha256'] is None), 'node_output')
        for key in ('startedAt','finishedAt','expiresAt'):
            need(row[key] is None or report_time(row[key]) is not None, 'node_output')
        if row['ageMs'] is not None:
            need(report_integer(row['ageMs'],minimum=-9007199254740991) and row['finishedAt'] is not None
                 and row['ttlMs'] == (300000 if row['outcome']=='visitor_restricted' else 30000)
                 and row['expiresAt'] is not None and row['ageMs'] == checked-report_time(row['finishedAt'])
                 and report_time(row['expiresAt']) == report_time(row['finishedAt'])+row['ttlMs']
                 and (row['active'] is None if row['ageMs'] < 0 else type(row['active']) is bool
                      and row['active'] == (row['ageMs'] < row['ttlMs'])), 'node_output')
        else:
            need(row['ttlMs'] is None and row['expiresAt'] is None and row['active'] is None, 'node_output')
        if row['present'] is True:
            need(row['readError'] is None and row['readStatus']==200 and row['readBytes']<=65536
                 and report_hash(row['recordSha256']), 'node_output')
        elif row['present'] is False:
            need(row['readError'] is None and row['readStatus']==404 and row['readBytes']<=65536
                 and row['recordSha256'] is None, 'node_output')
        else:
            need(row['readError'] in READ_ERRORS, 'node_output')
        if row['present'] is not True:
            need(row['schemaValid'] is False and all(row[key] is None for key in
                 ('kind','page','pageSize','outcome','startedAt','finishedAt','httpStatus','providerCode','sqlBytes','sqlSha256',
                  'ageMs','ttlMs','expiresAt','active')), 'node_output')
        if row['schemaValid']:
            need(row['present'] is True and row['kind'] in KINDS and (row['slot']!='stats_count' or row['kind']=='count')
                 and row['page'] is not None and row['pageSize'] is not None and row['startedAt'] is not None
                 and row['finishedAt'] is not None and report_time(row['finishedAt']) >= report_time(row['startedAt'])
                 and row['outcome'] is not None and row['sqlSha256'] is not None, 'node_output')
    need(sum(row['readBytes'] for row in records) <= counters['wireBytes'], 'node_output')
    if value['completed']:
        need(len(records)==2 and counters['storageReads']==2 and all(row['readError'] is None for row in records)
             and counters['blockedIoAttempts']==0 and counters['blockedFilesystemAttempts']==0, 'node_output')
    if value['reason']=='profile_pending':
        need(not records and all(n==0 for n in counters.values()), 'node_output')
    return value

HOST_ERRORS = {'execution_disabled', 'runtime_lock', 'ingress_scope', 'runtime_binding', 'runtime_health', 'host_command', 'host_deadline',
               'node_failed', 'node_output', 'known_refusal', 'program_binding'}


class FixedHostAdapter:
    def __init__(self, program, program_sha256, io=None):
        need(isinstance(program, bytes) and 0 < len(program) <= 2 * 1024 * 1024
             and isinstance(program_sha256, str) and SHA64.fullmatch(program_sha256)
             and digest(program) == program_sha256 == EXPECTED_PROGRAM_SHA256, 'program_binding')
        self.program, self.program_sha256, self.io = program, program_sha256, io or SystemHostIo()
        self.attempted = False

    def run(self, peer):
        need(not self.attempted, 'already_attempted')
        self.attempted = True
        result = {'version': 1, 'kind': 'japan-saved-failure-host-v1', 'completed': False, 'passed': False,
                  'errorCode': None, 'runtimeSha': ACCEPTED_RUNTIME, 'imageId': ACCEPTED_IMAGE,
                  'acceptedReceiptSha256': ACCEPTED_RECEIPT, 'scopeSha256': SCOPE_SHA256,
                  'programSha256': self.program_sha256, 'peerSource': 'sshd-SSH_CONNECTION', 'peerExported': False,
                  'knownRefusalScope': 'two-fixed-saved-failure-objects-no-provider', 'knownRefusedUntilMs': KNOWN_REFUSED_UNTIL_MS,
                  'lockAcquired': False, 'lockFailure': None, 'bindingVerifiedBefore': False, 'bindingVerifiedAfter': False,
                  'guardStage': 'execution_gate', 'bindingChanges': None,
                  'containerIdentitySha256': None, 'ingressSha256': None, 'nodeStarted': False, 'nodeExited': False,
                  'providerRequests': 0, 'usageWritesMayHaveOccurred': False, 'runtime': None,
                  'hostReads': {'ingress': 0, 'containerProjection': 0, 'health': 0}, 'hostFileWrites': 0,
                  'leaseOperations': 0, 'publicationOperations': 0}
        deadline = time.monotonic() + HOST_SECONDS
        try:
            need(EXECUTION_ENABLED, 'execution_disabled')
            need(not known_refusal_blocks(int(time.time() * 1000), KNOWN_REFUSED_UNTIL_MS), 'known_refusal')
            result['guardStage'] = 'lock'
            with host_deadline(), self.io.lock():
                result['lockAcquired'] = True
                result['guardStage'] = 'before_ingress'
                result['hostReads']['ingress'] += 1; ingress = self.io.ingress()
                port = backend(ingress)
                result['guardStage'] = 'before_container_read'
                result['hostReads']['containerProjection'] += 1
                container = self.io.active_container(port, deadline)
                result['guardStage'] = 'before_container_check'
                container = checked_container(container, port)
                result['guardStage'] = 'before_health'
                result['hostReads']['health'] += 1; self.io.health(port, deadline)
                result['bindingVerifiedBefore'] = True
                result['containerIdentitySha256'], result['ingressSha256'] = digest(container['id'].encode()), digest(ingress)
                result['nodeStarted'], result['providerRequests'], result['usageWritesMayHaveOccurred'] = True, 0, False
                result['guardStage'] = 'node_execute'
                code, raw = self.io.execute(container['id'], self.program, peer, deadline)
                result['nodeExited'] = True
                result['guardStage'] = 'node_report'
                parsed = runtime_report(raw); result['runtime'] = parsed
                if parsed['kind'] == 'japan-saved-failure-runtime-v1':
                    result['providerRequests'] = parsed['counters']['providerRequests']
                    result['usageWritesMayHaveOccurred'] = False
                    need(code == (0 if parsed['completed'] else 1), 'node_failed')
                else:
                    need(code == 1, 'node_failed')
                result['guardStage'] = 'after_ingress'
                result['hostReads']['ingress'] += 1; need(self.io.ingress() == ingress, 'ingress_scope')
                result['guardStage'] = 'after_container_read'
                result['hostReads']['containerProjection'] += 1
                after = self.io.container(container['id'], port, deadline)
                result['guardStage'] = 'after_container_check'
                after = canonical_container(after)
                result['bindingChanges'] = {key: after[key] != container[key] for key in CONTAINER_FIELDS}
                after = checked_container(after, port)
                result['guardStage'] = 'after_container_compare'
                need(after == container, 'runtime_binding')
                result['guardStage'] = 'after_health'
                result['hostReads']['health'] += 1; self.io.health(port, deadline)
                result['bindingVerifiedAfter'] = True
                result['guardStage'] = 'complete'
                result['completed'] = parsed.get('completed') is True
                result['passed'] = parsed.get('passed') is True
                if not result['completed']:
                    result['errorCode'] = 'node_failed'
        except BaseException as error:
            result['errorCode'] = str(error) if isinstance(error, ProbeRefused) and str(error) in HOST_ERRORS else 'host_failed'
            if isinstance(error, RuntimeLockRefused):
                result['lockFailure'] = checked_lock_failure(error.detail)
        need(result['lockFailure'] is None or result['errorCode'] == 'runtime_lock', 'node_output')
        need(len(encoded(result)) <= MAX_REPORT_BYTES, 'node_output')
        return result


def host_main(program, program_sha256, sshd_environment):
    host = FixedHostAdapter(program, program_sha256)
    protocol = FixedCountProtocol(sshd_environment, host=host)
    sys.stdout.buffer.write(encoded({'version': 1, 'kind': 'japan-saved-failure-ready-v1',
                                     'programSha256': program_sha256, 'executionEnabled': EXECUTION_ENABLED}))
    sys.stdout.buffer.flush()
    for expected in (1, 2):
        raw = sys.stdin.buffer.readline(MAX_FRAME_BYTES + 1)
        try:
            need(raw.endswith(b'\n') and fixed_frame(raw)['id'] == expected, 'sequence')
            value = protocol.accept(raw)
            response = {'id': expected, 'ok': True, 'result': value}
        except ProbeRefused as error:
            code = str(error) if str(error) in {'execution_disabled', 'known_refusal', 'already_attempted',
                   'closed', 'sequence', 'frame_size', 'frame_shape', 'method', 'host_adapter_unbound'} else 'protocol_refused'
            response = {'id': expected, 'ok': False, 'error': code}
        sys.stdout.buffer.write(encoded(response)); sys.stdout.buffer.flush()
    need(protocol._closed, 'sequence')

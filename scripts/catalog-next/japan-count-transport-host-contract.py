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

METHOD = 'japan_count_transport_v1'
EXECUTION_ENABLED = True
ACCEPTED_RUNTIME = 'd507e2cf1b5821d47497023e79150a45ea57a8af'
ACCEPTED_IMAGE = 'sha256:0411b94124e3a2dc9eb6235d8670b96e56246c14e0359d92a83228fbb9657d46'
CALCULATION = '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'
ACCEPTED_RECEIPT = '46fadf86c7a89f04c999efec20410fd87f34f6fd523e0d824f7e3f1cf799c9c9'
KNOWN_REFUSED_UNTIL_MS = 1796799317540
SCOPE_SHA256 = '228f93ab7d1c62502498a8bfca9e3e2f3c23fdbe8b154c74123f31a1bb65bad6'
EXPECTED_PROGRAM_SHA256 = '04e0a988c7fadb34b8f0ecc643ec42f419640096cbdbfe5a1d149f7c9e7933c4'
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
        self._provider_requests = None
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
        prefix = ('const __transportCountSshPeer=' + json.dumps(peer) + ';\n'
                  'const __transportCountProcessBudgetMs=' + str(budget) + ';\n').encode('ascii')
        args = [DOCKER, DOCKER_HOST, 'exec', '--interactive', '--workdir', '/app',
                '--env', 'NODE_OPTIONS=', '--env', 'NODE_PATH=', '--env', 'NODE_NO_WARNINGS=1',
                identity, '/usr/local/bin/node', '--no-addons', '-']
        return bounded_command(args, payload=prefix + program, deadline=deadline, max_stdout=8192)


FIXED_QUERY = 'c67f816e676d6615764642df8051e222d615555cc8524f2322d7025a11fd88e0'
FIXED_QUERY_BYTES = 3517
FIXED_ENCODED_SQL_BYTES = 4481
RUNTIME_KEYS = {'version', 'kind', 'runtimeSha', 'startedAt', 'finishedAt', 'completed', 'passed', 'status', 'reason',
                'query', 'endpointId', 'steps', 'postTransportObserved', 'ordinaryTotalsEqual', 'awdCountEstablished',
                'productionCapabilityActivated', 'sourceRowsExported', 'sourceCacheReads', 'sourceCacheWrites',
                'otherStorageWrites', 'localFileWrites', 'sharedPersistentUsage', 'sharedInstalledProcessCooldown',
                'sharedInstalledProcessQueue', 'counters'}
COUNTER_KEYS = {'providerRequests', 'providerGetRequests', 'providerPostRequests', 'storageGetRequests', 'storagePutRequests',
                'storageResponseBytes', 'storageResponseBytesExact', 'usageReservationCalls', 'usageCasAttempts',
                'usageCasConfirmed', 'blockedIoAttempts', 'seedConfigReads', 'blockedFilesystemAttempts'}
STEP_KEYS = {'method', 'started', 'attempted', 'valid', 'reason', 'httpStatus', 'bodyBytesRead', 'bodyBytesExact',
             'requestLineBytes', 'requestBodyBytes', 'ordinaryTotal', 'observedAt', 'responseShape', 'objectError'}
REASONS = {'client_ip_missing', 'not_configured', 'configuration_unavailable', 'quota_busy', 'quota_invalid', 'quota_exhausted',
           'visitor_restricted', 'invalid_response', 'connect_timeout', 'request_timeout', 'query_too_large', 'response_too_large',
           'empty_response', 'request_failed', 'source_disabled', 'provider_http', 'already_attempted', 'peer', 'runtime_binding',
           'scope_refused', 'query_binding', 'configuration_changed', 'get_unverified', 'post_unverified', 'operation_failed'}
SHAPE_PHASES = {'decode': {'gzip_invalid', 'json_invalid'}, 'page_shape': {'root_not_array', 'row_limit_exceeded', 'row_not_object'},
                'aggregate_shape': {'total_invalid', 'count_row_count', 'make_name_missing'},
                'empty_confirmation': {'count_unavailable', 'count_unverified'}, 'http_status': {'non_success_status'}}


def report_integer(value, maximum=9007199254740991):
    return (type(value) is int or type(value) is float and value.is_integer()) and 0 <= value <= maximum


def report_exact(value, keys):
    return isinstance(value, dict) and set(value) == set(keys)


def report_hash(value):
    return isinstance(value, str) and SHA64.fullmatch(value) is not None


def report_time(value):
    if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z', value):
        return None
    try:
        return datetime.datetime.fromisoformat(value.replace('Z', '+00:00'))
    except ValueError:
        return None


def runtime_report(raw):
    try:
        return checked_runtime_report(raw)
    except (TypeError, KeyError, ValueError, OverflowError):
        raise ProbeRefused('node_output') from None


def checked_runtime_report(raw):
    need(isinstance(raw, bytes) and 0 < len(raw) <= 8192, 'node_output')
    value = unique_json(raw)
    need(isinstance(value, dict), 'node_output')
    if value.get('kind') == 'japan-count-transport-fatal-v1':
        need(report_exact(value, {'version', 'kind', 'reason', 'providerRequests', 'usageWritesMayHaveOccurred'})
             and report_integer(value['version']) and value['version'] == 1
             and value['reason'] in ('process_failed', 'process_deadline', 'process_output')
             and value['providerRequests'] is None and value['usageWritesMayHaveOccurred'] is True, 'node_output')
        return value
    need(report_exact(value, RUNTIME_KEYS), 'node_output')
    started, finished = (report_time(value[key]) for key in ['startedAt', 'finishedAt'])
    need(report_integer(value['version']) and value['version'] == 1 and value['kind'] == 'japan-count-transport-runtime-v1'
         and value['runtimeSha'] == ACCEPTED_RUNTIME and all(type(value[key]) is bool for key in ['completed', 'passed', 'postTransportObserved'])
         and value['status'] in ('observed', 'refused')
         and (value['reason'] is None or isinstance(value['reason'], str) and value['reason'] in REASONS)
         and started is not None and finished is not None and 0 <= (finished - started).total_seconds() <= 60
         and value['awdCountEstablished'] is False and value['productionCapabilityActivated'] is False
         and all(report_integer(value[key]) and value[key] == 0 for key in ['sourceRowsExported', 'sourceCacheReads', 'sourceCacheWrites', 'otherStorageWrites', 'localFileWrites'])
         and value['sharedPersistentUsage'] is True and value['sharedInstalledProcessCooldown'] is False
         and value['sharedInstalledProcessQueue'] is False, 'node_output')
    q = value['query']
    need(report_exact(q, {'querySha256', 'queryBytes', 'encodedSqlParameterBytes'}) and q['querySha256'] == FIXED_QUERY
         and q['queryBytes'] == FIXED_QUERY_BYTES and q['encodedSqlParameterBytes'] == FIXED_ENCODED_SQL_BYTES
         and report_integer(q['queryBytes'], 6000) and q['queryBytes'] > 0
         and report_integer(q['encodedSqlParameterBytes'], 6000) and q['encodedSqlParameterBytes'] >= q['queryBytes'], 'node_output')
    c = value['counters']
    need(report_exact(c, COUNTER_KEYS) and all(report_integer(c[key]) for key in COUNTER_KEYS - {'storageResponseBytesExact'}), 'node_output')
    need(c['providerRequests'] <= 2 and c['providerGetRequests'] <= 1 and c['providerPostRequests'] <= 1
         and c['providerRequests'] == c['providerGetRequests'] + c['providerPostRequests']
         and c['providerRequests'] <= c['usageReservationCalls'] <= 2
         and c['usageCasAttempts'] <= 8 * c['usageReservationCalls'] and c['usageCasConfirmed'] <= c['usageReservationCalls']
         and c['providerRequests'] <= c['usageCasConfirmed'] <= c['usageCasAttempts']
         and c['storageGetRequests'] + c['storagePutRequests'] <= 128 and c['storagePutRequests'] <= c['usageCasAttempts']
         and c['usageCasConfirmed'] <= c['storagePutRequests'] and c['storageResponseBytes'] <= 128 * (512 * 1024 + 1)
         and type(c['storageResponseBytesExact']) is bool and c['blockedIoAttempts'] <= 128
         and c['seedConfigReads'] <= 8 and c['blockedFilesystemAttempts'] <= 32, 'node_output')
    need(isinstance(value['steps'], list) and len(value['steps']) == 2, 'node_output')
    for index, step in enumerate(value['steps']):
        need(report_exact(step, STEP_KEYS) and step['method'] == ('GET' if index == 0 else 'POST')
             and all(type(step[key]) is bool for key in ['started', 'attempted', 'valid', 'bodyBytesExact'])
             and (step['reason'] is None or isinstance(step['reason'], str) and step['reason'] in REASONS)
             and (step['httpStatus'] is None or report_integer(step['httpStatus'], 599) and step['httpStatus'] >= 100)
             and report_integer(step['bodyBytesRead'], 2 * 1024 * 1024 + 1)
             and step['bodyBytesExact'] == (step['bodyBytesRead'] <= 2 * 1024 * 1024)
             and (step['requestLineBytes'] is None or report_integer(step['requestLineBytes'], 2 * 1024 * 1024) and step['requestLineBytes'] > 0)
             and report_integer(step['requestBodyBytes'], 6000)
             and (step['ordinaryTotal'] is None or report_integer(step['ordinaryTotal']))
             and (step['observedAt'] is None or report_time(step['observedAt']) is not None)
             and step['requestBodyBytes'] == (q['encodedSqlParameterBytes'] if step['attempted'] and index == 1 else 0)
             and (not step['attempted'] or step['started'])
             and (step['requestLineBytes'] is not None if step['attempted'] else step['requestLineBytes'] is None)
             and (not step['valid'] or step['attempted'])
             and (step['reason'] is None if not step['started'] or step['valid'] else isinstance(step['reason'], str) and step['reason'] in REASONS), 'node_output')
        shape = step['responseShape']
        need(report_exact(shape, {'classification', 'phase', 'code', 'rootKind', 'rowCount', 'wireBytes', 'decodedBytes'})
             and shape['classification'] in ('unobserved', 'empty_array', 'array', 'object', 'scalar', 'non_json', 'compressed_invalid', 'http_failure')
             and (shape['phase'] is None and shape['code'] is None or isinstance(shape['phase'], str) and shape['phase'] in SHAPE_PHASES
                  and isinstance(shape['code'], str) and shape['code'] in SHAPE_PHASES[shape['phase']])
             and shape['rootKind'] in (None, 'array', 'object', 'string', 'number', 'boolean', 'null')
             and all(shape[key] is None or report_integer(shape[key], 2 * 1024 * 1024) for key in ['rowCount', 'wireBytes', 'decodedBytes'])
             and (shape['rowCount'] is None or shape['rootKind'] == 'array'), 'node_output')
        if shape['classification'] == 'empty_array':
            need(shape['rootKind'] == 'array' and shape['rowCount'] == 0, 'node_output')
        if shape['classification'] == 'object':
            need(shape['rootKind'] == 'object', 'node_output')
        if shape['classification'] == 'scalar':
            need(shape['rootKind'] in ('string', 'number', 'boolean', 'null'), 'node_output')
        if shape['classification'] == 'non_json':
            need(shape['phase'] == 'decode' and shape['code'] == 'json_invalid', 'node_output')
        error = step['objectError']
        if error is not None:
            need(report_exact(error, {'knownKeys', 'category'}) and report_exact(error['knownKeys'], {'error', 'message', 'code'})
                 and all(type(item) is bool for item in error['knownKeys'].values())
                 and error['category'] in ('query_missing', 'sql_invalid', 'auth', 'quota', 'visitor', 'method_unsupported', 'internal', 'unclassified')
                 and (error['category'] == 'unclassified' or any(error['knownKeys'].values()))
                 and step['attempted'] and not step['valid'] and step['httpStatus'] is not None and 200 <= step['httpStatus'] < 300
                 and shape['classification'] == 'object' and shape['phase'] == 'page_shape' and shape['code'] == 'root_not_array', 'node_output')
        else:
            need(shape['classification'] != 'object', 'node_output')
        if step['valid']:
            observed = report_time(step['observedAt'])
            need(step['httpStatus'] is not None and 200 <= step['httpStatus'] < 300 and step['bodyBytesExact']
                 and step['ordinaryTotal'] is not None and observed is not None and started <= observed <= finished
                 and shape['classification'] == 'array' and shape['rootKind'] == 'array' and shape['rowCount'] == 1
                 and step['objectError'] is None, 'node_output')
        else:
            need(step['ordinaryTotal'] is None and step['observedAt'] is None, 'node_output')
        if not step['attempted']:
            need(step['httpStatus'] is None and step['bodyBytesRead'] == 0 and step['bodyBytesExact']
                 and shape['classification'] == 'unobserved' and all(shape[key] is None for key in ['phase', 'code', 'rootKind', 'rowCount', 'wireBytes', 'decodedBytes'])
                 and step['objectError'] is None, 'node_output')
    get, post = value['steps']
    need(c['providerRequests'] == sum(step['attempted'] for step in value['steps'])
         and c['providerGetRequests'] == int(get['attempted']) and c['providerPostRequests'] == int(post['attempted'])
         and (not post['started'] or get['valid'])
         and c['usageReservationCalls'] <= sum(step['started'] for step in value['steps'])
         and (value['endpointId'] is None if c['providerRequests'] == 0 else value['endpointId'] in ('aj_endpoint_1', 'aj_endpoint_2'))
         and value['completed'] == (value['reason'] is None and get['valid'] and post['valid'])
         and value['passed'] == value['completed'] and value['postTransportObserved'] == value['completed']
         and (type(value['ordinaryTotalsEqual']) is bool and value['ordinaryTotalsEqual'] == (get['ordinaryTotal'] == post['ordinaryTotal'])
              if value['completed'] else value['ordinaryTotalsEqual'] is None), 'node_output')
    if value['completed']:
        need(value['status'] == 'observed' and c['providerRequests'] == c['usageReservationCalls'] == c['usageCasConfirmed'] == 2
             and c['blockedIoAttempts'] == c['blockedFilesystemAttempts'] == 0 and c['storageResponseBytesExact'], 'node_output')
    else:
        need(value['status'] == 'refused' and isinstance(value['reason'], str) and value['reason'] in REASONS, 'node_output')
    need(len(encoded(value)) - 1 <= 8192, 'node_output')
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
        result = {'version': 1, 'kind': 'japan-count-transport-host-v1', 'completed': False, 'passed': False,
                  'errorCode': None, 'runtimeSha': ACCEPTED_RUNTIME, 'imageId': ACCEPTED_IMAGE,
                  'acceptedReceiptSha256': ACCEPTED_RECEIPT, 'scopeSha256': SCOPE_SHA256,
                  'programSha256': self.program_sha256, 'peerSource': 'sshd-SSH_CONNECTION', 'peerExported': False,
                  'knownRefusalScope': 'reviewed-operation-evidence-only', 'knownRefusedUntilMs': KNOWN_REFUSED_UNTIL_MS,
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
                result['nodeStarted'], result['providerRequests'], result['usageWritesMayHaveOccurred'] = True, None, True
                result['guardStage'] = 'node_execute'
                code, raw = self.io.execute(container['id'], self.program, peer, deadline)
                result['nodeExited'] = True
                result['guardStage'] = 'node_report'
                parsed = runtime_report(raw); result['runtime'] = parsed
                if parsed['kind'] == 'japan-count-transport-runtime-v1':
                    result['providerRequests'] = parsed['counters']['providerRequests']
                    result['usageWritesMayHaveOccurred'] = parsed['counters']['usageCasAttempts'] > 0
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
    sys.stdout.buffer.write(encoded({'version': 1, 'kind': 'japan-count-transport-ready-v1',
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

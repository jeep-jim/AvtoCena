"""Single fixed diagnostic under the accepted-runtime lock.

The authenticated bootstrap alone supplies its own sshd environment and the
hash-bound Node program. Wire input never chooses an IP, SQL, URL or command.
This candidate remains dormant until its reviewed source enables execution.
"""
import contextlib
import datetime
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

METHOD = 'japan_drive_constant_capability_v1'
EXECUTION_ENABLED = True
ACCEPTED_RUNTIME = 'cddbf8b56612f71b4a18f55417adde16704109ad'
ACCEPTED_IMAGE = 'sha256:97c51cdbbb1543d18f05f8ab7ac36dbc772d653b73c28ef27600b773b6793693'
CALCULATION = '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'
ACCEPTED_RECEIPT = '1a5b9ec474fbe019a6257b2dfe7ca40d0d869503f74eae4fdcf06131e8e40c89'
KNOWN_REFUSED_UNTIL_MS = None
QUERY_SHA256 = '31fd34a2565a445610a6e950d9e0a8bf1c0dd357aea1c07a7d42f88e3cb44cd2'
EXPECTED_PROGRAM_SHA256 = '07463426aaa9bd7e3b4ec8cfbdc3add171d8d080e372ef7ec81fd271cf2c3c28'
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


class FixedProbeProtocol:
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


@contextlib.contextmanager
def existing_lock(path=LOCK):
    fd = None
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
        info = os.fstat(fd)
        need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
             and not info.st_mode & 0o022, 'runtime_lock')
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            raise ProbeRefused('runtime_lock') from None
        yield
    except OSError:
        raise ProbeRefused('runtime_lock') from None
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


def checked_container(value, port):
    need(isinstance(value, dict) and set(value) == {'id', 'image', 'running', 'privileged', 'ports',
         'revision', 'source', 'application', 'mountDestinations'}, 'runtime_binding')
    need(isinstance(value['id'], str) and SHA64.fullmatch(value['id']) and value['image'] == ACCEPTED_IMAGE
         and value['running'] is True and value['privileged'] is False and value['revision'] == ACCEPTED_RUNTIME
         and value['source'] == 'https://github.com/jeep-jim/AvtoCena' and value['application'] == 'web', 'runtime_binding')
    ports = value['ports']
    need(isinstance(ports, dict) and isinstance(ports.get('3000/tcp'), list)
         and any(isinstance(row, dict) and row.get('HostPort') == str(port)
                 and row.get('HostIp') in ('127.0.0.1', '0.0.0.0') for row in ports['3000/tcp']), 'runtime_binding')
    mounts = value['mountDestinations']
    need(isinstance(mounts, list) and len(mounts) <= 64 and mounts and mounts[-1] is None
         and all(isinstance(row, str) and row.startswith('/') and '\x00' not in row for row in mounts[:-1]), 'runtime_binding')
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
        return checked_container(unique_json(raw), port)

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
        prefix = ('const __constantProbeSshPeer=' + json.dumps(peer) + ';\n'
                  'const __constantProbeProcessBudgetMs=' + str(budget) + ';\n').encode('ascii')
        args = [DOCKER, DOCKER_HOST, 'exec', '--interactive', '--workdir', '/app',
                '--env', 'NODE_OPTIONS=', '--env', 'NODE_PATH=', '--env', 'NODE_NO_WARNINGS=1',
                identity, '/usr/local/bin/node', '--no-addons', '-']
        return bounded_command(args, payload=prefix + program, deadline=deadline, max_stdout=8192)


RUNTIME_KEYS = {'version', 'kind', 'runtimeSha', 'querySha256', 'startedAt', 'finishedAt', 'completed', 'passed',
                'status', 'reason', 'checks', 'syntheticRows', 'physicalTableReferences', 'sourceRowsRead', 'sourceCacheReads',
                'otherStorageWrites', 'localFileWrites', 'sharedPersistentUsage', 'sharedInstalledProcessCooldown',
                'sharedInstalledProcessQueue', 'counters'}
COUNTER_KEYS = {'providerRequests', 'storageGetRequests', 'storagePutRequests', 'storageResponseBytes', 'storageResponseBytesExact', 'usageReservationCalls',
                'usageCasAttempts', 'usageCasConfirmed', 'providerBodyBytesRead', 'providerBodyBytesExact', 'providerHttpStatus',
                'blockedIoAttempts', 'seedConfigReads', 'blockedFilesystemAttempts'}
REASONS = {'client_ip_missing', 'not_configured', 'configuration_unavailable', 'quota_busy', 'quota_invalid', 'quota_exhausted',
           'visitor_restricted', 'invalid_response', 'connect_timeout', 'request_timeout', 'query_too_large', 'response_too_large',
           'empty_response', 'request_failed', 'constant_probe_already_attempted', 'source_disabled', 'provider_http',
           'runtime_binding', 'already_attempted', 'peer', 'scope_refused'}


def runtime_report(raw):
    need(isinstance(raw, bytes) and 0 < len(raw) <= 8192, 'node_output')
    value = unique_json(raw)
    need(isinstance(value, dict), 'node_output')
    if value.get('kind') == 'japan-drive-constant-capability-fatal-v1':
        need(set(value) == {'version', 'kind', 'reason', 'providerRequests', 'usageWritesMayHaveOccurred'}
             and type(value['version']) is int and value['version'] == 1
             and value['reason'] in {'process_failed', 'process_deadline', 'process_output'}
             and value['providerRequests'] is None and value['usageWritesMayHaveOccurred'] is True, 'node_output')
        return value
    need(set(value) == RUNTIME_KEYS and type(value['version']) is int and value['version'] == 1
         and value['kind'] == 'japan-drive-constant-capability-runtime-v1' and value['runtimeSha'] == ACCEPTED_RUNTIME
         and value['querySha256'] == QUERY_SHA256 and type(value['completed']) is bool and type(value['passed']) is bool
         and value['syntheticRows'] == 3 and all(type(value[key]) is int and value[key] == 0 for key in
         ['physicalTableReferences', 'sourceRowsRead', 'sourceCacheReads', 'otherStorageWrites', 'localFileWrites'])
         and value['sharedPersistentUsage'] is True and value['sharedInstalledProcessCooldown'] is False
         and value['sharedInstalledProcessQueue'] is False, 'node_output')
    for key in ['startedAt', 'finishedAt']:
        need(isinstance(value[key], str) and re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z', value[key]), 'node_output')
    try:
        started = datetime.datetime.fromisoformat(value['startedAt'].replace('Z', '+00:00'))
        finished = datetime.datetime.fromisoformat(value['finishedAt'].replace('Z', '+00:00'))
    except ValueError:
        raise ProbeRefused('node_output') from None
    need(0 <= (finished - started).total_seconds() <= 60, 'node_output')
    counters = value['counters']
    need(isinstance(counters, dict) and set(counters) == COUNTER_KEYS, 'node_output')
    need(all(type(counters[key]) is int and counters[key] >= 0 for key in COUNTER_KEYS - {'providerBodyBytesExact', 'storageResponseBytesExact', 'providerHttpStatus'}), 'node_output')
    need(counters['providerRequests'] <= 1 and counters['usageReservationCalls'] <= 1
         and 0 <= counters['usageCasConfirmed'] <= min(1, counters['usageCasAttempts']) <= 8
         and counters['usageCasAttempts'] <= 8 and counters['storageGetRequests'] + counters['storagePutRequests'] <= 128
         and counters['storageResponseBytes'] <= 128 * (512 * 1024 + 1) and type(counters['storageResponseBytesExact']) is bool
         and counters['providerBodyBytesRead'] <= 2 * 1024 * 1024 + 1
         and type(counters['providerBodyBytesExact']) is bool and (counters['providerHttpStatus'] is None or
         type(counters['providerHttpStatus']) is int and 100 <= counters['providerHttpStatus'] <= 599)
         and counters['blockedIoAttempts'] <= 128 and counters['seedConfigReads'] <= 4 and counters['blockedFilesystemAttempts'] <= 32,
         'node_output')
    if value['completed']:
        checks = value['checks']
        need(isinstance(checks, dict) and set(checks) == {'s', 'm', 'u', 'h', 'b', 'q', 'l', 'c', 'lm', 'lz', 'ps', 'pk', 'di'}
             and all(type(row) is bool for row in checks.values()) and value['passed'] == all(checks.values())
             and value['reason'] is None and value['status'] == ('verified' if value['passed'] else 'unsupported')
             and counters['providerRequests'] == 1 and counters['usageReservationCalls'] == 1 and counters['usageCasConfirmed'] == 1
             and counters['blockedIoAttempts'] == 0 and counters['blockedFilesystemAttempts'] == 0
             and counters['providerBodyBytesExact'] is True and counters['storageResponseBytesExact'] is True
             and 200 <= counters['providerHttpStatus'] < 300, 'node_output')
    else:
        need(value['checks'] is None and value['passed'] is False and value['status'] == 'refused'
             and value['reason'] in REASONS, 'node_output')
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
        result = {'version': 1, 'kind': 'japan-drive-constant-capability-host-v1', 'completed': False, 'passed': False,
                  'errorCode': None, 'runtimeSha': ACCEPTED_RUNTIME, 'imageId': ACCEPTED_IMAGE,
                  'acceptedReceiptSha256': ACCEPTED_RECEIPT, 'querySha256': QUERY_SHA256,
                  'programSha256': self.program_sha256, 'peerSource': 'sshd-SSH_CONNECTION', 'peerExported': False,
                  'knownRefusalScope': 'reviewed-operation-evidence-only', 'knownRefusedUntilMs': KNOWN_REFUSED_UNTIL_MS,
                  'lockAcquired': False, 'bindingVerifiedBefore': False, 'bindingVerifiedAfter': False,
                  'containerIdentitySha256': None, 'ingressSha256': None, 'nodeStarted': False, 'nodeExited': False,
                  'providerRequests': 0, 'usageWritesMayHaveOccurred': False, 'runtime': None,
                  'hostReads': {'ingress': 0, 'containerProjection': 0, 'health': 0}, 'hostFileWrites': 0,
                  'leaseOperations': 0, 'publicationOperations': 0}
        deadline = time.monotonic() + HOST_SECONDS
        try:
            need(EXECUTION_ENABLED, 'execution_disabled')
            need(not known_refusal_blocks(int(time.time() * 1000), KNOWN_REFUSED_UNTIL_MS), 'known_refusal')
            with host_deadline(), self.io.lock():
                result['lockAcquired'] = True
                result['hostReads']['ingress'] += 1; ingress = self.io.ingress()
                port = backend(ingress)
                result['hostReads']['containerProjection'] += 1
                container = checked_container(self.io.active_container(port, deadline), port)
                result['hostReads']['health'] += 1; self.io.health(port, deadline)
                result['bindingVerifiedBefore'] = True
                result['containerIdentitySha256'], result['ingressSha256'] = digest(container['id'].encode()), digest(ingress)
                result['nodeStarted'], result['providerRequests'], result['usageWritesMayHaveOccurred'] = True, None, True
                code, raw = self.io.execute(container['id'], self.program, peer, deadline)
                result['nodeExited'] = True
                parsed = runtime_report(raw); result['runtime'] = parsed
                if parsed['kind'] == 'japan-drive-constant-capability-runtime-v1':
                    result['providerRequests'] = parsed['counters']['providerRequests']
                    result['usageWritesMayHaveOccurred'] = parsed['counters']['usageCasAttempts'] > 0
                    need(code == (0 if parsed['completed'] else 1), 'node_failed')
                else:
                    need(code == 1, 'node_failed')
                result['hostReads']['ingress'] += 1; need(self.io.ingress() == ingress, 'ingress_scope')
                result['hostReads']['containerProjection'] += 1
                after = checked_container(self.io.container(container['id'], port, deadline), port)
                need(after == container, 'runtime_binding')
                result['hostReads']['health'] += 1; self.io.health(port, deadline)
                result['bindingVerifiedAfter'] = True
                result['completed'] = parsed.get('completed') is True
                result['passed'] = parsed.get('passed') is True
                if not result['completed']:
                    result['errorCode'] = 'node_failed'
        except BaseException as error:
            result['errorCode'] = str(error) if isinstance(error, ProbeRefused) and str(error) in HOST_ERRORS else 'host_failed'
        need(len(encoded(result)) <= MAX_REPORT_BYTES, 'node_output')
        return result


def host_main(program, program_sha256, sshd_environment):
    host = FixedHostAdapter(program, program_sha256)
    protocol = FixedProbeProtocol(sshd_environment, host=host)
    sys.stdout.buffer.write(encoded({'version': 1, 'kind': 'japan-drive-constant-capability-ready-v1',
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

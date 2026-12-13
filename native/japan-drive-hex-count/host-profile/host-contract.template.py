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

METHOD = 'japan_drive_group_count_v1'
EXECUTION_ENABLED = False
DIAGNOSTIC_AGGREGATE_WEIGHT_ENABLED = False
ACCEPTED_RUNTIME = '5750359b0f5b04584f96d239fce4158cd2a4a863'
ACCEPTED_IMAGE = None
CALCULATION = '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'
ACCEPTED_RECEIPT = None
KNOWN_REFUSED_UNTIL_MS = None
SCOPE_SHA256 = None
EXPECTED_PROGRAM_SHA256 = None
MAX_FRAME_BYTES = 1024
MAX_REPORT_BYTES = 16384
HOST_SECONDS = 1200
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
        budget = min(1185000, int((deadline - time.monotonic()) * 1000) - 1500)
        need(budget >= 1000, 'host_deadline')
        prefix = ('const __groupCountSshPeer=' + json.dumps(peer) + ';\n'
                  'const __groupCountProcessBudgetMs=' + str(budget) + ';\n').encode('ascii')
        args = [DOCKER, DOCKER_HOST, 'exec', '--interactive', '--workdir', '/app',
                '--env', 'NODE_OPTIONS=', '--env', 'NODE_PATH=', '--env', 'NODE_NO_WARNINGS=1',
                identity, '/usr/local/bin/node', '--no-addons', '-']
        return bounded_command(args, payload=prefix + program, deadline=deadline, max_stdout=8192)


# Closed output boundary; embedded into the separate fixed host template.
RUNTIME_KEYS = {'version','kind','runtimeSha','startedAt','finishedAt','completed','passed','reason','scopeStable',
                'observation','snapshot','schema','responseShape','providerDiagnostic','knownFailures','counters','sourceRowsExported','sourceCacheWrites',
                'applicationWrites','hostFileWrites','sharedPersistentUsage','sharedInstalledProcessCooldown',
                'sharedInstalledProcessQueue','productionCapabilityActivated'}
COUNTER_KEYS = {'chassisReads','chassisBytesRead','providerRequests','providerPostRequests','providerRequestBodyBytes','providerBytes','decodedBytes',
                'storageReads','storageWrites','usageReservationCalls','usageCasAttempts','usageCasConfirmed',
                'blockedIoAttempts','editorialReads','knownFailureReads','fxReads','seedConfigReads','indexReads',
                'indexBytesRead','blockedFilesystemAttempts','sourceCacheReads'}
OBSERVATION_KEYS = {'version','kind','runtimeSha','startedAt','finishedAt','completed','passed','status','reason','phase',
                    'compilerDiagnostic',
                    'query','exactTotal','sourceTotal','diagnosticAggregateWeight','groupRows','unknownGroups','unknownWeight','knownWeight','observedAt',
                    'sourceReceipt','sourceRowsExported','sourceCacheWrites','applicationWrites','productionCapabilityActivated'}
REASONS = {'chassis_missing','chassis_changed','already_attempted','profile_pending','peer','runtime_binding','configuration_unavailable','editorial_missing',
           'failure_metadata','known_refusal','index_unavailable','stored_currency_unavailable','evidence_changed','scope_refused',
           'filesystem_scope','index_changed','operation_failed','compiler_unavailable','compiler_input','compiler_constraint_fields',
           'compiler_editorial_specifications','schema_unavailable','binding','unsupported_filter',
           'ordinary_dictionary_observed','group_cap','response_bytes','aggregate_shape','aggregate_integer','aggregate_overflow','cohort_key','cohort_dimensions',
           'cohort_encoding','identity_or_finish','editorial_identity','group_key_prefix','rollup_missing','rollup_shape',
           'rollup_incomplete','currency','client_ip_missing','not_configured','quota_busy','quota_invalid','quota_exhausted',
           'visitor_restricted','invalid_response','connect_timeout','request_timeout','query_too_large','response_too_large',
           'empty_response','request_failed','source_disabled','provider_http'}
SHAPE_PHASES = {'decode':{'gzip_invalid','json_invalid'},'page_shape':{'root_not_array','row_limit_exceeded','row_not_object'},
                'aggregate_shape':{'total_invalid','count_row_count','make_name_missing'},
                'empty_confirmation':{'count_unavailable','count_unverified'},'http_status':{'non_success_status'}}


def report_integer(value, maximum=9007199254740991):
    return (type(value) is int or type(value) is float and value.is_integer()) and 0 <= value <= maximum


def report_exact(value, keys):
    return isinstance(value, dict) and set(value) == set(keys)


def report_hash(value):
    return isinstance(value, str) and SHA64.fullmatch(value) is not None


def report_time(value):
    if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z',value):
        return None
    try:
        return datetime.datetime.fromisoformat(value.replace('Z','+00:00'))
    except ValueError:
        return None


def runtime_report(raw):
    try:
        return checked_runtime_report(raw)
    except (TypeError,KeyError,ValueError,OverflowError):
        raise ProbeRefused('node_output') from None


def checked_runtime_report(raw):
    need(isinstance(raw,bytes) and 0 < len(raw) <= 8192,'node_output')
    value=unique_json(raw)
    need(isinstance(value,dict),'node_output')
    if value.get('kind')=='japan-drive-group-count-fatal-v1':
        need(report_exact(value,{'version','kind','reason','providerRequests','usageWritesMayHaveOccurred'})
             and value['version']==1 and type(value['version']) is int
             and value['reason'] in {'process_failed','process_deadline','process_output'}
             and value['providerRequests'] is None and value['usageWritesMayHaveOccurred'] is True,'node_output')
        return value
    need(report_exact(value,RUNTIME_KEYS|({"dictionary"} if "dictionary" in value else set())) and value['version']==1 and type(value['version']) is int
         and value['kind']=='japan-drive-group-count-runtime-v1' and value['runtimeSha']==ACCEPTED_RUNTIME
         and all(type(value[key]) is bool for key in ['completed','passed','scopeStable'])
         and value['reason'] in REASONS|{None},'node_output')
    started,finished=(report_time(value[key]) for key in ['startedAt','finishedAt'])
    need(started is not None and finished is not None and 0 <= (finished-started).total_seconds() <= 1200,'node_output')
    need(all(report_integer(value[key]) and value[key]==0 for key in ['sourceRowsExported','sourceCacheWrites','applicationWrites','hostFileWrites'])
         and value['sharedPersistentUsage'] is True and value['sharedInstalledProcessCooldown'] is False
         and value['sharedInstalledProcessQueue'] is False and value['productionCapabilityActivated'] is False,'node_output')
    c=value['counters']
    need(report_exact(c,COUNTER_KEYS) and all(report_integer(c[key]) for key in COUNTER_KEYS-{'providerBytes','decodedBytes'})
         and c['providerRequests']<=(96 if 'dictionary' in value else 1) and c['providerPostRequests']==c['providerRequests']
         and c['providerRequestBodyBytes']<=262144
         and all(c[key] is None or report_integer(c[key],524288) for key in ['providerBytes','decodedBytes'])
         and c['storageReads']+c['storageWrites']<=1800 and c['usageReservationCalls']<=96
         and c['usageCasConfirmed']<=min(c['usageReservationCalls'],c['usageCasAttempts']) and c['usageCasAttempts']<=768
         and c['editorialReads']<=2 and c['knownFailureReads']<=2 and c['fxReads']<=1
         and c['seedConfigReads']<=8 and c['indexReads']<=3 and c['chassisReads']<=c['indexReads'] and c['indexBytesRead']+c['chassisBytesRead']<=3*134217728 and c['sourceCacheReads']<=2,'node_output')
    known=value['knownFailures']
    need(isinstance(known,list) and len(known)<=min(2,c['knownFailureReads']),'node_output')
    slots=set()
    for item in known:
        need(report_exact(item,{'slot','outcome','finishedAt','checkedAt','expiresAt','samePeer','applies','remainingMs'})
             and item['slot'] in {'table','count'} and item['slot'] not in slots
             and isinstance(item['outcome'],str) and (item['outcome'] in REASONS or re.fullmatch(r'http_[45]\d\d',item['outcome']))
             and all(type(item[key]) is bool for key in ['samePeer','applies'])
             and item['applies']==(item['samePeer'] or item['outcome']=='quota_exhausted')
             and report_integer(item['remainingMs'],300000),'node_output')
        slots.add(item['slot'])
        failure_at,checked_at,expires_at=(report_time(item[key]) for key in ['finishedAt','checkedAt','expiresAt'])
        duration=300000 if item['outcome']=='visitor_restricted' else 30000
        need(failure_at is not None and checked_at is not None and expires_at is not None
             and failure_at<=checked_at and started<=checked_at<=finished
             and expires_at==failure_at+datetime.timedelta(milliseconds=duration)
             and item['remainingMs']==max(0,round((expires_at-checked_at).total_seconds()*1000)),'node_output')
        if item['applies'] and item['remainingMs']>0:
            need(value['reason']=='known_refusal' and c['providerRequests']==0 and c['usageReservationCalls']==0,'node_output')
    if value['reason']=='known_refusal':
        need(any(item['applies'] and item['remainingMs']>0 for item in known),'node_output')
    s=value['snapshot']
    if s is not None:
        need(report_exact(s,{'indexDigest','bytes','rawSha256','editorialRevisionSha256','editorialSha256','epoch'})
             and all(report_hash(s[key]) for key in set(s)-{'bytes'}) and report_integer(s['bytes'],134217728) and s['bytes']>0,'node_output')
    schema=value['schema']
    if schema is not None:
        need(report_exact(schema,{'observations','fieldCount','fieldsSha256','bodyTypePresent','vehicleCategoryPresent','fuelPresent'})
             and report_integer(schema['observations'],2) and schema['observations']>0
             and report_integer(schema['fieldCount'],128) and schema['fieldCount']>=15 and report_hash(schema['fieldsSha256'])
             and all(type(schema[key]) is bool for key in ['bodyTypePresent','vehicleCategoryPresent','fuelPresent']),'node_output')
    shape=value['responseShape']
    if shape is not None:
        need(report_exact(shape,{'phase','code','rootKind','rowCount','wireBytes','decodedBytes'})
             and shape['phase'] in SHAPE_PHASES and shape['code'] in SHAPE_PHASES[shape['phase']]
             and shape['rootKind'] in {None,'array','object','string','number','boolean','null'}
             and all(shape[key] is None or report_integer(shape[key],524288) for key in ['rowCount','wireBytes','decodedBytes']),'node_output')
    diagnostic=value['providerDiagnostic']
    if diagnostic is not None:
        need(report_exact(diagnostic,{'wireSha256','httpStatus','classification','rootKind','rowCount','decodedBytes','decodedSha256','html','markers','objectError'})
             and report_hash(diagnostic['wireSha256']) and report_hash(diagnostic['decodedSha256'])
             and report_integer(diagnostic['httpStatus'],599) and diagnostic['httpStatus']>=100
             and diagnostic['classification'] in {'array','empty_array','object','scalar','non_json'}
             and diagnostic['rootKind'] in {None,'array','object','string','number','boolean','null'}
             and (diagnostic['rowCount'] is None or report_integer(diagnostic['rowCount'],524288))
             and report_integer(diagnostic['decodedBytes'],524288) and diagnostic['decodedBytes']==c['decodedBytes']
             and type(diagnostic['html']) is bool and c['providerRequests']>=1,'node_output')
        markers=diagnostic['markers']
        flags={'gzip','sqlSyntax','unknownColumn','unsupportedQuery','accessRefusal','credentialError','shortBotOrBan'}
        if markers is not None:
            need(report_exact(markers,{'inspectedBytes','truncated','stop'}|flags)
                 and report_integer(markers['inspectedBytes'],4096) and type(markers['truncated']) is bool
                 and markers['stop'] in {'complete','byte_limit','read_limit','time_limit','deadline','read_error','no_body'}
                 and markers['truncated']==(markers['stop'] not in {'complete','no_body'})
                 and all(type(markers[key]) is bool for key in flags),'node_output')
        obj=diagnostic['objectError']
        if obj is not None:
            need(report_exact(obj,{'knownKeys','category'}) and report_exact(obj['knownKeys'],{'error','message','code'})
                 and all(type(v) is bool for v in obj['knownKeys'].values())
                 and obj['category'] in {'unclassified','query_missing','sql_invalid','sql_or_access','auth','quota','visitor','method_unsupported','internal'}
                 and diagnostic['classification']=='object','node_output')
    o=value['observation']
    d=value.get('dictionary')
    if 'dictionary' in value:
        need(report_exact(d,{'weights','laneGroups','requestedQueryHash','baseTotal','knownPower','unknownPower','phase','lane','page','queryHash','encodedBytes','sourceTotal','exactTotal','pages','groups','coverageHash','error'})
          and o is None and value['scopeStable'] is True and s is not None and schema is not None
          and not any(schema[k] for k in ['bodyTypePresent','vehicleCategoryPresent','fuelPresent'])
          and d['phase'] in {'prepare','accepted','read','done'}
          and d['lane'] in {None,'facets','facetsWeight','total','invalid','width','invalid1','invalid6','invalid11','invalid16','invalid21','invalid26','invalid31','invalid36','invalid41','invalid46','invalid51','invalid56','invalid61','codes','chassis','markedWeight','chassisWeight','spellingWeight','spelling','textWeight','text','annualWeight','annual','editedWeight','edited'}
          and report_integer(d['page'],96) and report_integer(d['encodedBytes'],262144)
          and (d['queryHash'] is None or report_hash(d['queryHash']))
          and (d['sourceTotal'] is None or report_integer(d['sourceTotal']))
          and isinstance(d['weights'],dict) and set(d['weights']) <= {'facetsWeight','invalid','width','invalid1','invalid6','invalid11','invalid16','fallbackWeight','markedWeight','chassisWeight','chassisGrouped','spellingGrouped','textGrouped','annualGrouped','spellingWeight','textWeight','annualWeight','editedWeight'}
          and all(d['sourceTotal'] is not None and report_integer(w,d['sourceTotal']) for w in d['weights'].values())
          and all(not value['completed'] or k not in {'invalid','invalid1','invalid11'} or w==0 for k,w in d['weights'].items())
          and report_integer(d['pages'],96) and d['pages']<=c['providerRequests']<=d['pages']+1
          and d['requestedQueryHash']=='5364b6a4ff3515b22b12a5cc519295296d022c5508e0f33f2e395af56be1fd7a'
          and report_integer(d['groups'],24000) and d['pages']<=d['groups']<=250*d['pages']
          and type(d['laneGroups']) is dict and set(d['laneGroups']) <= {'total','invalid','width','invalid1','invalid11',
              'codes','chassis','markedWeight','chassisWeight','spellingWeight','spelling','textWeight','text',
              'facetsWeight','facets','annualWeight','annual','editedWeight','edited'}
          and all(report_integer(n,d['groups']) and n>0 for n in d['laneGroups'].values())
          and all(n==1 for lane,n in d['laneGroups'].items() if lane.endswith('Weight') or lane in {'total','width','invalid','invalid1','invalid11'})
          and sum(d['laneGroups'].values())==d['groups'] and sum((n+249)//250 for n in d['laneGroups'].values())<=d['pages']
          and c['providerRequests']<=c['usageCasConfirmed']<=c['usageReservationCalls']<=c['providerRequests']+1
          and (d['phase']=='done')==value['completed'],'node_output')
        if value['completed']:
            need(value['passed'] is True and value['reason'] is None and d['error'] is None
              and d['lane'] is not None and d['page']>=1 and report_hash(d['queryHash']) and report_hash(d['coverageHash'])
              and report_integer(d['sourceTotal']) and report_integer(d['baseTotal'],d['sourceTotal'])
              and all(report_integer(d[k],d['baseTotal']) for k in ['exactTotal','knownPower','unknownPower'])
              and d['knownPower']+d['unknownPower']==d['exactTotal']
              and (d['sourceTotal']==0 and d['pages']==1 and d['laneGroups']=={'total':1} or d['sourceTotal']>0
                   and {'total','invalid','width','invalid1','invalid11','codes','spellingWeight','textWeight','facetsWeight','annualWeight'}<=set(d['laneGroups'])
                   and 'facetsWeight' in d['weights'] and (d['weights']['facetsWeight']>0)==('facets' in d['laneGroups'])
                   and d['laneGroups'].get('facets',0)<=d['weights']['facetsWeight'])
              and d['pages']==c['providerRequests']==c['usageReservationCalls']==c['usageCasConfirmed']
              and c['blockedIoAttempts']==c['blockedFilesystemAttempts']==0
              and c['indexReads']==c['chassisReads']==3 and c['chassisBytesRead']>0 and c['indexBytesRead']==3*s['bytes']
              and c['providerRequestBodyBytes']==d['encodedBytes']>0 and c['editorialReads']==2
              and diagnostic is not None and diagnostic['httpStatus']==200 and diagnostic['classification']=='array'
              and shape is None and diagnostic['rowCount']>=1,'node_output')
        else:
            need(all(d[k] is None for k in ['exactTotal','baseTotal','knownPower','unknownPower','coverageHash'])
              and d['error'] in ['awd_deadline','awd_facet_missing','awd_facet_membership','awd_facet_unproven','awd_facet_weight','awd_facet_baseline',
               'ajes_drive_dictionary_null_pw','ajes_drive_dictionary_type_pw','ajes_drive_dictionary_long_pw','ajes_drive_dictionary_identity_pw',
               'ajes_drive_dictionary_chassis_key','ajes_drive_dictionary_facet_weight','ajes_drive_dictionary_annual_membership','local_busy','ajes_drive_dictionary_null_id', 'ajes_drive_dictionary_type_id', 'ajes_drive_dictionary_long_id', 'ajes_drive_dictionary_identity_id', 'ajes_drive_dictionary_null_marka_name', 'ajes_drive_dictionary_type_marka_name', 'ajes_drive_dictionary_long_marka_name', 'ajes_drive_dictionary_identity_marka_name', 'ajes_drive_dictionary_null_model_name', 'ajes_drive_dictionary_type_model_name', 'ajes_drive_dictionary_long_model_name', 'ajes_drive_dictionary_identity_model_name', 'ajes_drive_dictionary_null_grade', 'ajes_drive_dictionary_type_grade', 'ajes_drive_dictionary_long_grade', 'ajes_drive_dictionary_identity_grade', 'ajes_drive_dictionary_null_kuzov', 'ajes_drive_dictionary_type_kuzov', 'ajes_drive_dictionary_long_kuzov', 'ajes_drive_dictionary_identity_kuzov', 'ajes_drive_dictionary_null_priv', 'ajes_drive_dictionary_type_priv', 'ajes_drive_dictionary_long_priv', 'ajes_drive_dictionary_identity_priv', 'ajes_drive_dictionary_null_status', 'ajes_drive_dictionary_type_status', 'ajes_drive_dictionary_long_status', 'ajes_drive_dictionary_identity_status', 'ajes_drive_dictionary_null_kpp', 'ajes_drive_dictionary_type_kpp', 'ajes_drive_dictionary_long_kpp', 'ajes_drive_dictionary_identity_kpp', 'ajes_drive_dictionary_null_time', 'ajes_drive_dictionary_type_time', 'ajes_drive_dictionary_long_time', 'ajes_drive_dictionary_identity_time', 'ajes_drive_dictionary_aggregate', 'ajes_drive_dictionary_ajes_drive_dictionary_', 'ajes_drive_dictionary_ajes_japan_feed', 'ajes_drive_dictionary_annual', 'ajes_drive_dictionary_awd', 'ajes_drive_dictionary_binary_key_id', 'ajes_drive_dictionary_binary_key_marka_name', 'ajes_drive_dictionary_binary_key_model_name', 'ajes_drive_dictionary_binary_key_grade', 'ajes_drive_dictionary_binary_key_kuzov', 'ajes_drive_dictionary_binary_key_priv', 'ajes_drive_dictionary_binary_key_kpp', 'ajes_drive_dictionary_binary_key_time', 'ajes_drive_dictionary_binary_key_status', 'ajes_drive_dictionary_binary_key_pw', 'ajes_drive_dictionary_binary_key_color', 'ajes_drive_dictionary_cbr', 'ajes_drive_dictionary_chassis', 'ajes_drive_dictionary_code_literal', 'ajes_drive_dictionary_codes', 'ajes_drive_dictionary_count', 'ajes_drive_dictionary_coverage_order', 'ajes_drive_dictionary_drive', 'ajes_drive_dictionary_duplicate', 'ajes_drive_dictionary_edited', 'ajes_drive_dictionary_editor_identity', 'ajes_drive_dictionary_fwd', 'ajes_drive_dictionary_hex', 'ajes_drive_dictionary_id', 'ajes_drive_dictionary_identity', 'ajes_drive_dictionary_incomplete', 'ajes_drive_dictionary_invalid', 'ajes_drive_dictionary_japan', 'ajes_drive_dictionary_lane', 'ajes_drive_dictionary_length', 'ajes_drive_dictionary_make', 'ajes_drive_dictionary_marka_name', 'ajes_drive_dictionary_model', 'ajes_drive_dictionary_model_name', 'ajes_drive_dictionary_negative', 'ajes_drive_dictionary_neutral', 'ajes_drive_dictionary_noncanonical_ids', 'ajes_drive_dictionary_null', 'ajes_drive_dictionary_number', 'ajes_drive_dictionary_object', 'ajes_drive_dictionary_overflow', 'ajes_drive_dictionary_page', 'ajes_drive_dictionary_page_size', 'ajes_drive_dictionary_partition_coverage', 'ajes_drive_dictionary_positive', 'ajes_drive_dictionary_rwd', 'ajes_drive_dictionary_shape', 'ajes_drive_dictionary_sort', 'ajes_drive_dictionary_source_coverage', 'ajes_drive_dictionary_stats', 'ajes_drive_dictionary_string', 'ajes_drive_dictionary_table', 'ajes_drive_dictionary_text', 'ajes_drive_dictionary_total', 'ajes_drive_dictionary_transmission', 'ajes_drive_dictionary_two_wheel', 'ajes_drive_dictionary_up', 'ajes_drive_dictionary_weight', 'ajes_drive_dictionary_year', 'awd_age', 'awd_coverage', 'awd_limit', 'awd_query', 'awd_receipt', 'awd_rows', 'awd_size', 'connect_timeout', 'empty_response', 'invalid_response', 'not_configured', 'operation_failed', 'provider_http', 'query_too_large', 'quota_busy', 'quota_exhausted', 'quota_invalid', 'request_failed', 'request_timeout', 'response_too_large', 'source_disabled', 'unsupported', 'visitor_restricted']
              and value['reason']=='operation_failed','node_output')
    if DIAGNOSTIC_AGGREGATE_WEIGHT_ENABLED and d is None:
        need(value['completed'] is False and value['passed'] is False,'node_output')
        if value['reason']=='ordinary_dictionary_observed':
            need(o is not None and value['scopeStable'] is True and o.get('reason')==value['reason'],'node_output')
    if o is not None:
        need(report_exact(o,OBSERVATION_KEYS) and o['version']==1 and type(o['version']) is int
             and o['kind']=='japan-drive-group-count-observation-v1' and o['runtimeSha']==ACCEPTED_RUNTIME
             and all(type(o[key]) is bool for key in ['completed','passed']) and o['status'] in {'exact','refused'}
             and o['reason'] in REASONS|{None} and o['phase'] in {'prepare','native_read','cohort_validation','complete'}
             and all(report_integer(o[key]) and o[key]==0 for key in ['sourceRowsExported','sourceCacheWrites','applicationWrites'])
             and o['productionCapabilityActivated'] is False and value['scopeStable'] is True and s is not None and schema is not None,'node_output')
        os,of=(report_time(o[key]) for key in ['startedAt','finishedAt'])
        need(os is not None and of is not None and started<=os<=of<=finished,'node_output')
        need(all(o[key] is None or report_integer(o[key]) for key in ['exactTotal','sourceTotal','unknownWeight','knownWeight','diagnosticAggregateWeight'])
             and all(o[key] is None or report_integer(o[key],500) for key in ['groupRows','unknownGroups'])
             and (o['observedAt'] is None or report_time(o['observedAt']) is not None),'node_output')
        compiler=o['compilerDiagnostic']
        if compiler is not None:
            need(report_exact(compiler,{'version','code','guard','structure'}) and compiler['version']==1
                 and type(compiler['version']) is int and type(compiler['guard']) is int
                 and (compiler['code'],compiler['guard']) in {('ready',0),('input',1),('input',3),
                    ('constraint_fields',2),('editorial_specifications',4)},'node_output')
            structure=compiler['structure']
            counts={'modelBuckets','facts','astraYearZeroBuckets','astraYearZeroFacts','ignoredAstraFacts','otherFacts',
                    'legacyUnsupportedConstraintFacts','astraUnsupportedConstraintFacts','otherUnsupportedConstraintFacts',
                    'editorialEntries','japanEditorialEntries','visibleJapanEditorialEntries',
                    'legacyUnsupportedEditorialEntries','forcedNativeEditorialEntries','unsupportedEditorialEntries',
                    'invalidDriveEntries','invalidBodyEntries'}
            need(report_exact(structure,counts|{'indexPresent','constraints','specifications'})
                 and type(structure['indexPresent']) is bool and all(report_integer(structure[k]) for k in counts),'node_output')
            fields={'fuel','powertrainKind','engineCc','powerHp','powerKw','icePowerKw','power30MinKw','transmission',
                    'drive','bodyType','engineCode','grossVehicleWeightKg','generation','chassisCode',
                    'motorPeakKw','batteryKwh','astraIdentity','other'}
            specs={'drive','bodyType','transmission','color','powerHp','powerDataSource','powerDataConfidence','other'}
            need(report_exact(structure['constraints'],fields) and report_exact(structure['specifications'],specs)
                 and all(report_integer(v) for v in structure['constraints'].values())
                 and all(report_integer(v) for v in structure['specifications'].values()),'node_output')
            need(structure['astraYearZeroFacts']+structure['otherFacts']==structure['facts']
                 and structure['ignoredAstraFacts']<=structure['astraYearZeroFacts']
                 and structure['astraYearZeroBuckets']<=structure['modelBuckets']
                 and structure['legacyUnsupportedConstraintFacts']==structure['astraUnsupportedConstraintFacts']+structure['otherUnsupportedConstraintFacts']
                 and structure['astraUnsupportedConstraintFacts']<=structure['ignoredAstraFacts']
                 and structure['otherUnsupportedConstraintFacts']<=structure['facts']-structure['ignoredAstraFacts']
                 and structure['legacyUnsupportedConstraintFacts']<=structure['facts']
                 and structure['visibleJapanEditorialEntries']<=structure['japanEditorialEntries']<=structure['editorialEntries']
                 and all(structure[k]<=structure['visibleJapanEditorialEntries'] for k in ['legacyUnsupportedEditorialEntries',
                    'forcedNativeEditorialEntries','unsupportedEditorialEntries','invalidDriveEntries','invalidBodyEntries']),'node_output')
            if compiler['code']=='ready':
                need(structure['indexPresent'] and structure['otherUnsupportedConstraintFacts']==0
                     and structure['unsupportedEditorialEntries']==0,'node_output')
            elif compiler['code']=='constraint_fields':
                need(structure['otherUnsupportedConstraintFacts']>0 and o['reason']=='compiler_constraint_fields','node_output')
            elif compiler['code']=='editorial_specifications':
                need(structure['unsupportedEditorialEntries']>0 and o['reason']=='compiler_editorial_specifications','node_output')
            else:
                need(o['reason']=='compiler_input','node_output')
        if o['reason'] in {'compiler_input','compiler_constraint_fields','compiler_editorial_specifications'}:
            need(compiler is not None and o['query'] is None and c['providerRequests']==0,'node_output')
        q=o['query']
        if q is not None:
            need(report_exact(q,{'sha256','bytes','encodedBytes'}) and report_hash(q['sha256'])
                 and report_integer(q['bytes'],8*1024*1024) and 0<q['bytes']<=q['encodedBytes']
                 and report_integer(q['encodedBytes'],8*1024*1024)
                 and compiler is not None and compiler['code']=='ready','node_output')
        r=o['sourceReceipt']
        if r is not None:
            need(report_exact(r,{'sha256','queryHash','table','kind','page','pageSize','stage','outcome','supplierAttempted','reason','observedAt'})
                 and report_hash(r['sha256']) and report_hash(r['queryHash']) and r['table']=='stats' and r['kind']=='count'
                 and r['page']==1 and type(r['page']) is int and r['pageSize']==500 and type(r['pageSize']) is int
                 and r['stage'] in {'query','access','storage','supplier','empty_verification','cooldown','queue'}
                 and r['outcome'] in {'fresh','stale','partial','unavailable'} and type(r['supplierAttempted']) is bool
                 and (r['reason'] in REASONS|{None} or isinstance(r['reason'],str) and re.fullmatch(r'http_[45]\d\d',r['reason']))
                 and (r['observedAt'] is None or report_time(r['observedAt']) is not None)
                 and q is not None and r['queryHash']==q['sha256'],'node_output')
        if DIAGNOSTIC_AGGREGATE_WEIGHT_ENABLED:
            need(o['completed'] is False and o['passed'] is False
                 and o['exactTotal'] is None and o['sourceTotal'] is None,'node_output')
            if o['diagnosticAggregateWeight'] is None:
                need(all(o[k] is None for k in ['knownWeight','unknownWeight','unknownGroups']),'node_output')
            else:
                need(all(report_integer(o[k]) for k in ['knownWeight','unknownWeight','unknownGroups','groupRows'])
                     and o['knownWeight']+o['unknownWeight']==o['diagnosticAggregateWeight']
                     and o['unknownGroups']<=o['groupRows'] and o['unknownWeight']>=o['unknownGroups']
                     and (o['unknownGroups']==0)==(o['unknownWeight']==0)
                     and (o['groupRows']==o['unknownGroups'])==(o['knownWeight']==0),'node_output')
        if o['diagnosticAggregateWeight'] is not None or o['reason']=='ordinary_dictionary_observed':
            need(DIAGNOSTIC_AGGREGATE_WEIGHT_ENABLED and o['completed'] is False and o['passed'] is False
                 and o['status']=='refused' and o['reason']==value['reason']=='ordinary_dictionary_observed' and o['phase']=='cohort_validation'
                 and o['groupRows'] is not None and 1<=o['groupRows']<=500
                 and o['diagnosticAggregateWeight'] is not None and o['diagnosticAggregateWeight']>=o['groupRows']
                 and q is not None and c['providerRequestBodyBytes']==q['encodedBytes']
                 and r is not None and r['stage']=='supplier'
                 and r is not None and r['outcome']=='fresh' and r['supplierAttempted'] is True
                 and r['observedAt']==o['observedAt'] and o['observedAt'] is not None
                 and c['providerRequests']==c['usageReservationCalls']==c['usageCasConfirmed']==1
                 and c['blockedIoAttempts']==c['blockedFilesystemAttempts']==0,'node_output')
        if o['completed']:
            need(o['passed'] is True and o['status']=='exact' and o['reason'] is None and o['phase']=='complete'
                 and all(o[key] is not None for key in ['exactTotal','sourceTotal','groupRows','unknownGroups','unknownWeight','knownWeight','observedAt'])
                 and o['exactTotal']<=o['sourceTotal'] and o['knownWeight']+o['unknownWeight']==o['sourceTotal']
                 and o['unknownGroups']<o['groupRows'] and r is not None and r['outcome']=='fresh'
                 and r['supplierAttempted'] is True and r['observedAt']==o['observedAt'] and c['providerRequests']==1,'node_output')
        else:
            need(o['passed'] is False and o['status']=='refused' and o['reason'] in REASONS and o['exactTotal'] is None,'node_output')
    if value['completed'] and d is None:
        need(value['passed'] is True and value['scopeStable'] is True and o is not None and o['completed'] is True
             and c['providerRequests']==1 and c['usageReservationCalls']==1 and c['usageCasConfirmed']==1
             and c['blockedIoAttempts']==c['blockedFilesystemAttempts']==0,'node_output')
    elif not value['completed']:
        need(value['passed'] is False and value['reason'] in REASONS,'node_output')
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
        result = {'version': 1, 'kind': 'japan-drive-group-count-host-v1', 'completed': False, 'passed': False,
                  'errorCode': None, 'runtimeSha': ACCEPTED_RUNTIME, 'imageId': ACCEPTED_IMAGE,
                  'acceptedReceiptSha256': ACCEPTED_RECEIPT, 'scopeSha256': SCOPE_SHA256,
                  'programSha256': self.program_sha256, 'peerSource': 'sshd-SSH_CONNECTION', 'peerExported': False,
                  'knownRefusalScope': 'current-bounded-failure-metadata-before-request', 'knownRefusedUntilMs': KNOWN_REFUSED_UNTIL_MS,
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
                if parsed['kind'] == 'japan-drive-group-count-runtime-v1':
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
    sys.stdout.buffer.write(encoded({'version': 1, 'kind': 'japan-drive-group-count-ready-v1',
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

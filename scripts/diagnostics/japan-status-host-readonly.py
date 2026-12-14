#!/usr/bin/env python3
"""Fixed M4 incident observation: reads only; never emits raw logs, queries or IPs."""
import collections
import datetime as dt
import hashlib
import http.client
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

START = dt.datetime(2026, 12, 14, 4, 39, tzinfo=dt.timezone.utc)
END = dt.datetime(2026, 12, 14, 4, 44, tzinfo=dt.timezone.utc)
ROUTE = '/api/catalog/japan-drive-status'
CANDIDATE = 'avtocena-china-next-c8781a790678-32b9780a'
RUNTIME = 'c8781a790678f8fe0483fb57acf5b34833fcc793'
RETAINED = 'e0f2adac391f7ef09c0fb468a051154cfaf75671'
NONCE = '32b9780afb17eb8fd0934041fd0211ad'
CONFIG = '/etc/nginx/conf.d/avtocena-prepare.conf'
DEADLINE = time.monotonic() + 85

class ProbeDeadline(BaseException):
    pass

def expire(*_):
    raise ProbeDeadline()
ERROR_KINDS = ('upstream timed out', 'connect() failed', 'upstream prematurely closed',
               'no live upstreams', 'worker_connections are not enough', 'upstream sent too big header')


def need(value, code):
    if not value:
        raise RuntimeError(code)


def read_file(filename, limit=65536, tail=False):
    fd = os.open(filename, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        before = os.fstat(fd)
        need(stat.S_ISREG(before.st_mode), 'not_regular')
        truncated = before.st_size > limit
        if tail and truncated:
            os.lseek(fd, before.st_size - limit, os.SEEK_SET)
        raw = os.read(fd, limit + 1)
        if not tail:
            need(len(raw) <= limit, 'file_limit')
        elif truncated:
            raw = raw.split(b'\n', 1)[-1]
        return raw[:limit], truncated
    finally:
        os.close(fd)


def command(args, seconds=10, limit=1024 * 1024):
    # No shell. Even stderr is bounded and remains private to category extraction.
    need(time.monotonic() < DEADLINE, 'deadline')
    p = subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                         stderr=subprocess.STDOUT, env={'PATH': '/usr/sbin:/usr/bin:/sbin:/bin', 'LANG': 'C'})
    watch = selectors.DefaultSelector()
    try:
        watch.register(p.stdout, selectors.EVENT_READ)
        until = min(DEADLINE, time.monotonic() + seconds)
        parts, count = [], 0
        while watch.get_map():
            remain = until - time.monotonic()
            need(remain > 0, 'command_timeout')
            ready = watch.select(remain)
            need(ready, 'command_timeout')
            raw = os.read(p.stdout.fileno(), min(16384, limit + 1 - count))
            if not raw:
                watch.unregister(p.stdout)
                break
            parts.append(raw)
            count += len(raw)
            need(count <= limit, 'command_output_limit')
        code = p.wait(timeout=max(0.01, until - time.monotonic()))
        return code, b''.join(parts).decode('utf-8', 'replace')
    finally:
        watch.close()
        if p.poll() is None:
            p.kill()
        p.wait(timeout=2)
        p.stdout.close()


def safe_read(work):
    try:
        return work()
    except FileNotFoundError:
        return {'status': 'absent'}
    except Exception:
        return {'status': 'unavailable'}


def instant(value):
    return value.astimezone(dt.timezone.utc).isoformat().replace('+00:00', 'Z')


def log_time(line):
    try:
        match = re.match(r'(\d{4}/\d\d/\d\d \d\d:\d\d:\d\d)', line)
        if match:
            # Nginx error times have no offset; Python uses the host local zone.
            return dt.datetime.strptime(match[1], '%Y/%m/%d %H:%M:%S').astimezone(dt.timezone.utc)
        match = re.search(r'\[(\d\d/[A-Za-z]{3}/\d{4}:\d\d:\d\d:\d\d [+-]\d{4})\]', line)
        if match:
            return dt.datetime.strptime(match[1], '%d/%b/%Y:%H:%M:%S %z').astimezone(dt.timezone.utc)
        match = re.match(r'(\d{10}(?:\.\d+)?) ', line)
        if match:
            return dt.datetime.fromtimestamp(float(match[1]), dt.timezone.utc)
    except (ValueError, OverflowError):
        pass
    return None


def log_row(line):
    when = log_time(line)
    if when is None or not START <= when < END:
        return None
    request = re.search(r'"(?:GET|HEAD) ([^ ]{1,8192}) HTTP/[0-9.]+"', line)
    perf = re.match(r'^\d{10}(?:\.\d+)? ([^ ]+) ([1-5]\d\d) ([0-9.]+) ([0-9.]+|-)$', line)
    path = request[1] if request else perf[1] if perf else None
    if path is None or path.split('?', 1)[0] != ROUTE:
        return None
    status_match = re.search(r'"(?:GET|HEAD) [^ ]+ HTTP/[0-9.]+" ([1-5]\d\d)(?: |$)', line)
    status_code = int(status_match[1]) if status_match else int(perf[2]) if perf else None
    times = {}
    for label, pattern in (('requestSeconds', r'(?:request_time|rt)[=:]"?([0-9]+(?:\.[0-9]+)?)'),
                           ('upstreamSeconds', r'(?:upstream_response_time|urt)[=:]"?([0-9]+(?:\.[0-9]+)?)')):
        match = re.search(pattern, line)
        if match:
            value = float(match[1])
            if 0 <= value <= 86400:
                times[label] = value
    if perf:
        for label, value in (('requestSeconds', perf[3]), ('upstreamSeconds', perf[4])):
            if re.fullmatch(r'[0-9]+(?:\.[0-9]+)?', value) and 0 <= float(value) <= 86400:
                times[label] = float(value)
    error_text = line[:request.start()] if request else ''
    phases = []
    if 'upstream timed out' in error_text:
        for label, phrase in (('connect', 'while connecting to upstream'),
                              ('response_headers', 'while reading response header from upstream'),
                              ('response_body', 'while reading upstream'),
                              ('send_request', 'while sending request to upstream')):
            if phrase in error_text:
                phases.append(label)
        if not phases:
            phases.append('unspecified')
    return when, status_code, [kind for kind in ERROR_KINDS if kind in error_text], times, phases


def observe_log(filename):
    raw, truncated = read_file(filename, 2 * 1024 * 1024, tail=True)
    minutes, statuses, errors = collections.Counter(), collections.Counter(), collections.Counter()
    timestamps, durations, oversized = [], collections.defaultdict(list), 0
    timeout_phases = collections.Counter()
    for line in raw.decode('utf-8', 'replace').splitlines():
        if len(line) > 16384:
            oversized += 1
            continue
        row = log_row(line)
        if row is None:
            continue
        when, status_code, kinds, timings, phases = row
        timestamps.append(instant(when))
        minutes[instant(when)[:16]] += 1
        if status_code is not None:
            statuses[str(status_code)] += 1
        errors.update(kinds)
        timeout_phases.update(phases)
        for key, value in timings.items():
            durations[key].append(value)
    return {'status': 'read', 'bytesInspected': len(raw), 'tailTruncated': truncated,
            'oversizedLinesIgnored': oversized, 'matchingRows': len(timestamps),
            'firstAtUtc': min(timestamps) if timestamps else None, 'lastAtUtc': max(timestamps) if timestamps else None,
            'minutesUtc': dict(sorted(minutes.items())), 'httpStatuses': dict(statuses), 'errorCategories': dict(errors),
            'upstreamTimeoutPhases': dict(timeout_phases),
            'timings': {key: {'samples': len(values), 'minimum': min(values), 'maximum': max(values)}
                        for key, values in durations.items()}}


def nginx_observation(config):
    # Do not execute nginx -t/-T: config tests can create/open configured paths.
    declarations = lambda value: {key: sorted(set(re.findall(r'(?m)^\s*' + key + r'\s+([0-9]+(?:ms|[smhdwy])?)\s*;', value)))
          for key in ('proxy_connect_timeout', 'proxy_read_timeout', 'proxy_send_timeout')}
    return {'status': 'read', 'configSha256': hashlib.sha256(config).hexdigest(),
            'configuredVhostTimeouts': declarations(config.decode('utf-8', 'replace')),
            'loadedConfigurationVerified': False, 'nginxCommandExecuted': False,
            'vhostAccessLogOff': bool(re.search(rb'(?m)^\s*access_log\s+off\s*;', config)),
            'note': 'Declared on-disk directives; absent values are not inferred defaults.'}


def kernel_oom():
    code, text = command(['/usr/bin/journalctl', '-k', '--since', '2026-12-14 04:39:00 UTC',
        '--until', '2026-12-14 04:44:00 UTC', '--utc', '--no-pager', '-o', 'short-iso'], seconds=12)
    need(code == 0, 'journal_unavailable')
    lines = text.splitlines()
    patterns = {'oomKill': r'oom-kill|oom_kill', 'outOfMemory': r'out of memory', 'killedProcess': r'Killed process'}
    return {'status': 'read', 'bytesInspected': len(text.encode()),
            'categories': {key: sum(bool(re.search(pattern, line, re.I)) for line in lines) for key, pattern in patterns.items()}}


def candidate_state():
    fmt = ('{"name":{{json .Name}},"runtimeSha":{{json (index .Config.Labels "org.opencontainers.image.revision")}},'
           '"nonce":{{json (index .Config.Labels "avtocena.china.nonce")}},"running":{{json .State.Running}},'
           '"oomKilled":{{json .State.OOMKilled}},"restartCount":{{json .RestartCount}},'
           '"exitCode":{{json .State.ExitCode}},"startedAt":{{json .State.StartedAt}},"finishedAt":{{json .State.FinishedAt}}}')
    code, text = command(['/usr/bin/docker', 'inspect', '--format', fmt, CANDIDATE], seconds=8, limit=32768)
    if code != 0:
        # A read failure is not evidence of absence. Confirm absent with exact name inventory.
        code, names = command(['/usr/bin/docker', 'ps', '-a', '--format', '{{.Names}}'], seconds=8, limit=32768)
        need(code == 0, 'container_inventory_unavailable')
        return {'status': 'absent' if CANDIDATE not in names.splitlines() else 'unavailable',
                'historicalCpuAvailable': False}
    value = json.loads(text)
    need(value.get('name') == '/' + CANDIDATE and value.get('runtimeSha') == RUNTIME
         and value.get('nonce') == NONCE, 'candidate_identity_mismatch')
    out = {'status': 'present', 'historicalCpuAvailable': False}
    for key in ('running', 'oomKilled'):
        need(type(value.get(key)) is bool, 'candidate_shape')
        out[key] = value[key]
    for key in ('restartCount', 'exitCode'):
        need(type(value.get(key)) is int and 0 <= value[key] < 2**31, 'candidate_shape')
        out[key] = value[key]
    for key in ('startedAt', 'finishedAt'):
        need(isinstance(value.get(key), str) and re.fullmatch(r'[0-9TZ:.-]{1,40}', value[key]), 'candidate_shape')
        out[key] = value[key]
    return out


def current_health(config):
    ports = re.findall(rb'(?m)^\s*proxy_pass http://127\.0\.0\.1:(\d+);\s*$', config)
    need(len(ports) == 1 and 1 <= int(ports[0]) <= 65535, 'ingress_shape')
    conn = http.client.HTTPConnection('127.0.0.1', int(ports[0]), timeout=8)
    try:
        conn.request('GET', '/api/health', headers={'Host': 'avtocena.com', 'Connection': 'close'})
        response = conn.getresponse()
        raw = response.read(32769)
        need(len(raw) <= 32768, 'health_limit')
        if response.status != 200:
            return {'status': 'read', 'httpStatus': response.status, 'ok': False}
        value = json.loads(raw)
        need(isinstance(value, dict), 'health_shape')
        out = {'status': 'read', 'httpStatus': response.status, 'ok': value.get('ok') is True}
        for key in ('releaseSha', 'calculationVersion'):
            v = value.get(key)
            if isinstance(v, str) and re.fullmatch(r'[a-f0-9]{40}|[a-f0-9]{64}', v):
                out[key] = v
        out['matchesRetainedRuntime'] = out.get('releaseSha') == RETAINED
        return out
    finally:
        conn.close()


def current_resources():
    raw, _ = read_file('/proc/meminfo', 32768)
    mem = {}
    for name in ('MemTotal', 'MemAvailable', 'MemFree', 'SwapTotal', 'SwapFree', 'Cached', 'SReclaimable'):
        match = re.search(rb'(?m)^' + name.encode() + rb':\s*(\d+) kB$', raw)
        if match:
            mem[name + 'Bytes'] = int(match[1]) * 1024
    load, _ = read_file('/proc/loadavg', 1024)
    parts = load.decode().split()
    need(len(parts) >= 4 and all(re.fullmatch(r'\d+(?:\.\d+)?', p) for p in parts[:3]), 'load_shape')
    pressure = {}
    for kind in ('cpu', 'memory', 'io'):
        def read_pressure():
            raw, _ = read_file('/proc/pressure/' + kind, 4096)
            groups = {}
            for line in raw.decode().splitlines():
                fields = line.split()
                if fields and fields[0] in ('some', 'full'):
                    groups[fields[0]] = {k: float(v) if k != 'total' else int(v) for k, v in
                        (part.split('=', 1) for part in fields[1:]) if k in ('avg10', 'avg60', 'avg300', 'total')
                        and re.fullmatch(r'\d+(?:\.\d+)?', v)}
            return {'status': 'read', 'groups': groups}
        pressure[kind] = safe_read(read_pressure)
    return {'status': 'read', 'scope': 'current-only-no-historical-cpu-inference', 'memory': mem,
            'loadAverage': [float(v) for v in parts[:3]], 'pressure': pressure,
            'savedIndexSize': {'status': 'not_observed', 'reason': 'no_fixed_verified_host_path'}}


def observe():
    need(len(sys.argv) == 1, 'arguments')
    config, _ = read_file(CONFIG, 1024 * 1024)
    logs = ['/var/log/nginx/error.log', '/var/log/nginx/error.log.1', '/var/log/nginx/access.log', '/var/log/nginx/access.log.1']
    for m in re.finditer(rb'(?m)^\s*(?:access_log|error_log)\s+(/var/log/nginx/[A-Za-z0-9_.-]{1,100})', config):
        value = m[1].decode()
        if value not in logs and len(logs) < 8:
            logs.append(value)
    report = {'version': 1, 'kind': 'japan-m4-status-host-readonly-v1', 'readOnly': True,
              'hostMutations': 0, 'providerRequests': 0, 'catalogRequests': 0, 'healthRequestsMaximum': 1,
              'windowStartUtc': instant(START), 'windowEndUtcExclusive': instant(END), 'route': ROUTE,
              'candidateRuntime': RUNTIME, 'retainedRuntime': RETAINED,
              'hostUtcOffsetMinutes': int(dt.datetime.now().astimezone().utcoffset().total_seconds() / 60),
              'nginx': safe_read(lambda: nginx_observation(config)),
              'logs': {('error_current', 'error_rotated', 'access_current', 'access_rotated')[i] if i < 4 else 'configured_log_' + str(i + 1): safe_read(lambda p=p: observe_log(p)) for i, p in enumerate(logs)},
              'kernel': safe_read(kernel_oom), 'candidate': safe_read(candidate_state),
              'currentHealth': safe_read(lambda: current_health(config)), 'currentResources': safe_read(current_resources)}
    after, _ = read_file(CONFIG, 1024 * 1024)
    report['ingressBytesUnchangedDuringRead'] = config == after
    report['finishedAtUtc'] = instant(dt.datetime.now(dt.timezone.utc))
    return report


if __name__ == '__main__':
    signal.signal(signal.SIGALRM, expire)
    signal.alarm(90)
    try:
        result = observe()
    except (Exception, ProbeDeadline):
        result = {'version': 1, 'kind': 'japan-m4-status-host-readonly-v1', 'readOnly': True,
                  'hostMutations': 0, 'providerRequests': 0, 'status': 'unavailable'}
    signal.alarm(0)
    raw = json.dumps(result, ensure_ascii=True, separators=(',', ':')).encode()
    if len(raw) > 65536:
        raw = b'{"version":1,"kind":"japan-m4-status-host-readonly-v1","status":"output_limit"}'
    sys.stdout.buffer.write(raw + b'\n')

#!/usr/bin/env python3
"""One bounded numeric snapshot. No inventory/history scan or host mutation."""
import datetime as dt
import fcntl
import http.client
import json
import math
import os
from pathlib import Path
import re
import selectors
import signal
import stat
import subprocess
import sys
import time

EXPECTED_RUNTIME = 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64'
EXPECTED_CALCULATION = '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'
KIND = 'regcloud-resource-snapshot-post98-20261203-v1'
LOCK = Path('/run/lock/avtocena-runtime-change.lock')
INGRESS = Path('/etc/nginx/conf.d/avtocena-prepare.conf')
SAMPLER = Path('/opt/avtocena/metrics/resources.json')
CGROUP_ROOT = Path('/sys/fs/cgroup')
ROOTS = {'root': '/', 'releases': '/opt/avtocena/releases', 'docker': '/var/lib/docker',
         'containerd': '/var/lib/containerd', 'logs': '/var/log', 'temporary': '/tmp'}
MEMORY_KEYS = ('MemTotal', 'MemAvailable', 'MemFree', 'Buffers', 'Cached', 'SReclaimable',
               'Slab', 'SUnreclaim', 'Shmem', 'Dirty', 'SwapTotal', 'SwapFree')
CPU_KEYS = ('user', 'nice', 'system', 'idle', 'iowait', 'irq', 'softirq', 'steal')
MEMORY_STAT = ('anon', 'file', 'shmem', 'file_mapped', 'inactive_file', 'active_file', 'kernel', 'slab', 'slab_reclaimable')
MEMORY_EVENTS = ('low', 'high', 'max', 'oom', 'oom_kill', 'oom_group_kill')
SHA = re.compile(r'[a-f0-9]{40}')
HASH = re.compile(r'[a-f0-9]{64}')
MAX_INTEGER = 2**53 - 1
MAX_CONTAINERS = 128
PHASE = 'binding'
ERROR_CODES = {'binding', 'arguments', 'file_shape', 'file_changed', 'command_deadline', 'command_size',
               'command', 'ingress', 'health', 'runtime', 'containers', 'container_shape', 'container_binding',
               'numeric', 'memory', 'filesystem', 'cpu', 'pressure', 'cgroup_path', 'cgroup_changed',
               'rss', 'sampler', 'serving', 'containers_changed', 'ingress_changed', 'deadline', 'output_size', 'lock_busy'}
# Docker returns only this selected metadata. Never request Config, Env, Cmd,
# mounts, image configuration, logs, service definitions or application rows.
INSPECT_FORMAT = ('{"id":{{json .Id}},"imageId":{{json .Image}},'
                  '"runtimeSha":{{json (index .Config.Labels "org.opencontainers.image.revision")}},'
                  '"running":{{json .State.Running}},"pid":{{json .State.Pid}},'
                  '"startedAt":{{json .State.StartedAt}},"paused":{{json .State.Paused}},'
                  '"restarting":{{json .State.Restarting}},"dead":{{json .State.Dead}},'
                  '"restartCount":{{json .RestartCount}},"oomKilled":{{json .State.OOMKilled}},'
                  '"ports":{{json .NetworkSettings.Ports}}}')


def need(value, code):
    if not value:
        raise RuntimeError('post98_resources_' + code)


def bound():
    need(SHA.fullmatch(EXPECTED_RUNTIME) and HASH.fullmatch(EXPECTED_CALCULATION), 'binding')


def number(value):
    return type(value) is int and 0 <= value <= MAX_INTEGER


def bounded(path, limit=65536):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        before = os.fstat(fd)
        need(stat.S_ISREG(before.st_mode) and 0 <= before.st_size <= limit, 'file_shape')
        parts, size = [], 0
        while size <= limit:
            part = os.read(fd, min(16384, limit + 1 - size))
            if not part:
                break
            parts.append(part)
            size += len(part)
        after = os.fstat(fd)
        need(size <= limit and (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns) ==
             (after.st_dev, after.st_ino, after.st_size, after.st_mtime_ns), 'file_changed')
        return b''.join(parts)
    finally:
        os.close(fd)


def command(args, seconds=12, limit=256 * 1024):
    process = subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                               stderr=subprocess.DEVNULL, env={'PATH': '/usr/bin:/bin', 'LANG': 'C'})
    watch = selectors.DefaultSelector()
    try:
        watch.register(process.stdout, selectors.EVENT_READ)
        deadline, parts, size = time.monotonic() + seconds, [], 0
        while watch.get_map():
            remaining = deadline - time.monotonic()
            need(remaining > 0, 'command_deadline')
            ready = watch.select(remaining)
            need(ready, 'command_deadline')
            part = os.read(process.stdout.fileno(), min(16384, limit + 1 - size))
            if not part:
                watch.unregister(process.stdout)
                break
            size += len(part)
            need(size <= limit, 'command_size')
            parts.append(part)
        need(process.wait(timeout=max(0.01, deadline - time.monotonic())) == 0, 'command')
        return b''.join(parts)
    finally:
        watch.close()
        if process.poll() is None:
            process.kill()
        process.wait(timeout=2)
        process.stdout.close()


def health(ingress):
    matches = re.findall(rb'(?m)^\s*proxy_pass http://127\.0\.0\.1:(\d+);\s*$', ingress)
    need(len(matches) == 1 and 1 <= int(matches[0]) <= 65535, 'ingress')
    port = int(matches[0])
    connection = http.client.HTTPConnection('127.0.0.1', port, timeout=12)
    try:
        connection.request('GET', '/api/health', headers={'Host': 'avtocena.com', 'Connection': 'close'})
        response = connection.getresponse()
        raw = response.read(65537)
        need(response.status == 200 and len(raw) <= 65536, 'health')
        value = json.loads(raw)
        need(value.get('ok') is True and value.get('releaseSha') == EXPECTED_RUNTIME and
             value.get('calculationVersion') == EXPECTED_CALCULATION, 'runtime')
        return {'port': port, 'status': 200, 'ok': True, 'releaseSha': EXPECTED_RUNTIME,
                'calculationVersion': EXPECTED_CALCULATION}
    finally:
        connection.close()


def identities():
    values = command(['/usr/bin/docker', 'ps', '-aq', '--no-trunc'], limit=16384).decode().split()
    need(0 < len(values) <= MAX_CONTAINERS and len(set(values)) == len(values)
         and all(HASH.fullmatch(value) for value in values), 'containers')
    return sorted(values)


def containers(ids):
    raw = command(['/usr/bin/docker', 'inspect', '--format', INSPECT_FORMAT, *ids])
    rows = []
    for line in raw.splitlines():
        value = json.loads(line)
        need(isinstance(value, dict) and HASH.fullmatch(value.get('id', ''))
             and re.fullmatch(r'sha256:[a-f0-9]{64}', value.get('imageId', '')), 'container_shape')
        need(all(type(value.get(key)) is bool for key in ('running', 'paused', 'restarting', 'dead', 'oomKilled'))
             and number(value.get('pid')) and number(value.get('restartCount')), 'container_shape')
        need(value['running'] is False or 0 < value['pid'] < 2**31, 'container_shape')
        need(isinstance(value.get('startedAt'), str) and re.fullmatch(r'[0-9TZ:.-]{1,40}', value['startedAt']), 'container_shape')
        runtime = value.get('runtimeSha')
        value['runtimeSha'] = runtime if isinstance(runtime, str) and SHA.fullmatch(runtime) else None
        port_values = value.get('ports') or {}
        need(isinstance(port_values, dict) and len(port_values) <= 64, 'container_shape')
        loopback_tcp_ports = []
        for endpoint, bindings in port_values.items():
            match = re.fullmatch(r'([0-9]{1,5})/(tcp|udp|sctp)', endpoint)
            need(match and 1 <= int(match[1]) <= 65535, 'container_shape')
            need(bindings is None or isinstance(bindings, list) and len(bindings) <= 16, 'container_shape')
            for binding in bindings or []:
                need(isinstance(binding, dict), 'container_shape')
                port = binding.get('HostPort')
                host_ip = binding.get('HostIp')
                need(isinstance(port, str) and re.fullmatch(r'[0-9]{1,5}', port) and 1 <= int(port) <= 65535, 'container_shape')
                need(isinstance(host_ip, str) and len(host_ip) <= 45, 'container_shape')
                # Health connects specifically to IPv4 loopback over TCP. Do not
                # infer IPv4 reachability from IPv6, empty or requested bindings.
                if match[2] == 'tcp' and host_ip in ('127.0.0.1', '0.0.0.0'):
                    loopback_tcp_ports.append(int(port))
        # Discard even the selected Docker response's unknown fields and IPs.
        rows.append({key: value[key] for key in ('id', 'imageId', 'runtimeSha', 'running', 'pid',
                     'startedAt', 'paused', 'restarting', 'dead', 'restartCount', 'oomKilled')}
                    | {'loopbackTcpPorts': sorted(set(loopback_tcp_ports))})
    need(len(rows) == len(ids) and {row['id'] for row in rows} == set(ids), 'container_binding')
    return sorted(rows, key=lambda row: row['id'])


def kib(raw):
    values = {}
    for line in raw.decode('utf-8').splitlines():
        match = re.fullmatch(r'([A-Za-z_()]+):\s+(\d+)\s*kB', line)
        if match:
            value = int(match[2]) * 1024
            need(number(value), 'numeric')
            values[match[1]] = value
    return values


def memory():
    values = kib(bounded('/proc/meminfo'))
    need(all(key in values for key in MEMORY_KEYS), 'memory')
    return {key: values[key] for key in MEMORY_KEYS}


def filesystems():
    result = {}
    for label, path in ROOTS.items():
        try:
            value, device = os.statvfs(path), os.stat(path).st_dev
            fields = {'deviceId': device, 'totalBytes': value.f_blocks * value.f_frsize,
                      'availableBytes': value.f_bavail * value.f_frsize, 'freeBytes': value.f_bfree * value.f_frsize,
                      'totalInodes': value.f_files, 'freeInodes': value.f_ffree, 'availableInodes': value.f_favail}
            need(all(number(x) for x in fields.values()), 'numeric')
            need(0 <= fields['availableBytes'] <= fields['freeBytes'] <= fields['totalBytes']
                 and 0 <= fields['availableInodes'] <= fields['freeInodes'] <= fields['totalInodes'], 'filesystem')
            result[label] = {'status': 'ok', 'inodesSupported': fields['totalInodes'] > 0, **fields}
        except (OSError, RuntimeError):
            result[label] = {'status': 'unavailable'}
    return result


def cpu_counters():
    line = bounded('/proc/stat').decode().splitlines()[0].split()
    need(len(line) >= 9 and line[0] == 'cpu' and all(value.isdigit() for value in line[1:9]), 'cpu')
    values = dict(zip(CPU_KEYS, map(int, line[1:9])))
    need(all(number(value) for value in values.values()), 'numeric')
    return values


def cpu_delta(first, second, elapsed_ms):
    need(number(elapsed_ms) and elapsed_ms > 0, 'cpu')
    need(all(number(first.get(key)) and number(second.get(key)) for key in CPU_KEYS), 'cpu')
    if any(second[key] < first[key] for key in CPU_KEYS):
        return {'status': 'counter_regressed', 'elapsedMs': elapsed_ms}
    delta = {key: second[key] - first[key] for key in CPU_KEYS}
    total = sum(delta.values())
    need(number(total), 'cpu')
    if total == 0:
        return {'status': 'insufficient_delta', 'elapsedMs': elapsed_ms}
    return {'status': 'ok', 'elapsedMs': elapsed_ms, 'beforeTicks': first, 'afterTicks': second,
            'deltaTicks': delta, 'busyPercentExcludingIowait': 100 * (total - delta['idle'] - delta['iowait']) / total,
            'iowaitPercent': 100 * delta['iowait'] / total}


def pressure(path):
    try:
        result = {}
        for line in bounded(path, 4096).decode().splitlines():
            cells = line.split()
            need(cells[0] in ('some', 'full') and len(cells) == 5 and cells[0] not in result, 'pressure')
            fields = dict(cell.split('=', 1) for cell in cells[1:])
            need(set(fields) == {'avg10', 'avg60', 'avg300', 'total'}, 'pressure')
            averages = {key: float(fields[key]) for key in ('avg10', 'avg60', 'avg300')}
            need(all(math.isfinite(value) and 0 <= value <= 100 for value in averages.values())
                 and fields['total'].isdigit() and number(int(fields['total'])), 'pressure')
            result[cells[0]] = {**averages, 'totalUsec': int(fields['total'])}
        need('some' in result, 'pressure')
        return {'status': 'ok', 'some': result['some'], 'full': result.get('full')}
    except (OSError, ValueError, IndexError, RuntimeError):
        return {'status': 'unavailable'}


def integer_file(path):
    value = bounded(path, 128).decode().strip()
    need(value.isdigit() and number(int(value)), 'numeric')
    return int(value)


def limit_file(path):
    value = bounded(path, 128).decode().strip()
    if value == 'max':
        return {'value': None, 'unlimited': True}
    need(value.isdigit() and number(int(value)), 'numeric')
    return {'value': int(value), 'unlimited': False}


def counter_file(path, keys):
    values = {}
    for line in bounded(path, 32768).decode().splitlines():
        key, value = line.split()
        if key in keys:
            need(key not in values and value.isdigit() and number(int(value)), 'numeric')
            values[key] = int(value)
    return {key: values.get(key) for key in keys}


def cgroup_path(pid):
    raw = bounded(Path('/proc', str(pid), 'cgroup'), 16384)
    matches = re.findall(rb'^0::(/[^\n]*)$', raw, re.M)
    if len(matches) != 1:
        return raw, None
    relative = Path(matches[0].decode())
    need('..' not in relative.parts and '\x00' not in str(relative), 'cgroup_path')
    root = CGROUP_ROOT.resolve(strict=True)
    path = (root / str(relative).lstrip('/')).resolve(strict=True)
    need(path == root or root in path.parents, 'cgroup_path')
    return raw, path


def cgroup(row):
    if not row['running']:
        return {'status': 'not_running'}
    try:
        before, directory = cgroup_path(row['pid'])
        if directory is None:
            return {'status': 'not_cgroup_v2'}
        if not any(part in (row['id'], 'docker-' + row['id'] + '.scope') for part in directory.parts):
            return {'status': 'unverified_scope'}
        sections = {}
        try:
            sections['memory'] = {'status': 'ok', 'currentBytes': integer_file(directory / 'memory.current'),
              'swapBytes': integer_file(directory / 'memory.swap.current'), 'maxBytes': limit_file(directory / 'memory.max'),
              'statBytes': counter_file(directory / 'memory.stat', MEMORY_STAT),
              'events': counter_file(directory / 'memory.events', MEMORY_EVENTS)}
        except (OSError, ValueError, RuntimeError):
            sections['memory'] = {'status': 'unavailable'}
        try:
            quota = bounded(directory / 'cpu.max', 128).decode().split()
            need(len(quota) == 2 and quota[1].isdigit() and 0 < int(quota[1]) <= MAX_INTEGER
                 and (quota[0] == 'max' or quota[0].isdigit() and number(int(quota[0]))), 'numeric')
            sections['cpu'] = {'status': 'ok', 'stat': counter_file(directory / 'cpu.stat',
              ('usage_usec', 'user_usec', 'system_usec', 'nr_periods', 'nr_throttled', 'throttled_usec')),
              'quotaUsec': None if quota[0] == 'max' else int(quota[0]), 'quotaUnlimited': quota[0] == 'max', 'periodUsec': int(quota[1])}
        except (OSError, ValueError, RuntimeError):
            sections['cpu'] = {'status': 'unavailable'}
        try:
            sections['pids'] = {'status': 'ok', 'current': integer_file(directory / 'pids.current'),
              'max': limit_file(directory / 'pids.max'), 'events': counter_file(directory / 'pids.events', ('max',))}
        except (OSError, ValueError, RuntimeError):
            sections['pids'] = {'status': 'unavailable'}
        sections['pressure'] = {name: pressure(directory / (name + '.pressure')) for name in ('cpu', 'memory', 'io')}
        after, after_directory = cgroup_path(row['pid'])
        need(before == after and directory == after_directory, 'cgroup_changed')
        return {'status': 'ok', **sections}
    except (OSError, ValueError):
        return {'status': 'unavailable'}


def init_process_memory(row):
    if not row['running']:
        return {'status': 'not_running'}
    try:
        values = kib(bounded(Path('/proc', str(row['pid']), 'status')))
        try:
            rollup = kib(bounded(Path('/proc', str(row['pid']), 'smaps_rollup')))
        except OSError:
            rollup = {}
        rss = rollup.get('Rss', values.get('VmRSS'))
        need(number(rss), 'rss')
        return {'status': 'ok', 'pid': row['pid'], 'scope': 'container_init_process_only',
                'rssSource': 'proc-smaps-rollup' if 'Rss' in rollup else 'proc-status-vmrss',
                'rssBytes': rss, 'pssBytes': rollup.get('Pss'), 'privateDirtyBytes': rollup.get('Private_Dirty'),
                'swapBytes': rollup.get('Swap', values.get('VmSwap'))}
    except (OSError, ValueError, RuntimeError):
        return {'status': 'unavailable'}


def sampler(now_ms):
    try:
        value = json.loads(bounded(SAMPLER, 32768))
        need(value.get('version') == 1 and number(value.get('sampledAt')) and value['sampledAt'] <= now_ms, 'sampler')
        cpu, mem, disk = (value.get(key) for key in ('cpu', 'memory', 'disk'))
        used = cpu.get('usedPercent')
        need((used is None or type(used) in (int, float) and math.isfinite(used) and 0 <= used <= 100)
             and number(cpu.get('cores')) and cpu['cores'] > 0, 'sampler')
        for row in (mem, disk):
            need(all(number(row.get(key)) for key in ('total', 'used', 'available'))
                 and row['used'] + row['available'] == row['total'], 'sampler')
        return {'status': 'read', 'sampledAtEpochMs': value['sampledAt'], 'ageMs': now_ms - value['sampledAt'],
                'reportedCpuUsedPercent': used, 'logicalCores': cpu['cores'],
                'memory': {key: mem[key] for key in ('total', 'used', 'available')},
                'disk': {key: disk[key] for key in ('total', 'used', 'available')}}
    except FileNotFoundError:
        return {'status': 'missing'}
    except (OSError, ValueError, TypeError, AttributeError, RuntimeError):
        return {'status': 'unavailable'}


def observe():
    global PHASE
    bound()
    need(len(sys.argv) == 1, 'arguments')
    descriptor = os.open(LOCK, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        need(stat.S_ISREG(os.fstat(descriptor).st_mode), 'file_shape')
        try:
            fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise RuntimeError('post98_resources_lock_busy') from None
        PHASE = 'health_before'
        ingress = bounded(INGRESS)
        before_health = health(ingress)
        PHASE = 'containers_before'
        ids = identities()
        rows = containers(ids)
        serving = [row for row in rows if row['running'] and before_health['port'] in row['loopbackTcpPorts']]
        need(len(serving) == 1 and serving[0]['runtimeSha'] == EXPECTED_RUNTIME, 'serving')
        measured = dt.datetime.now(dt.timezone.utc).isoformat().replace('+00:00', 'Z')
        PHASE = 'cpu_window'
        first = cpu_counters()
        started = time.monotonic()
        time.sleep(1)
        second = cpu_counters()
        elapsed = round((time.monotonic() - started) * 1000)
        cpu = cpu_delta(first, second, elapsed)
        PHASE = 'numeric_metrics'
        memory_before, disk_before = memory(), filesystems()
        metrics = [{key: row[key] for key in ('id', 'imageId', 'runtimeSha', 'running', 'restartCount', 'oomKilled')}
                   | {'cgroup': cgroup(row), 'initProcessMemory': init_process_memory(row)} for row in rows]
        host_pressure = {name: pressure(Path('/proc/pressure', name)) for name in ('cpu', 'memory', 'io')}
        saved_sampler = sampler(round(time.time() * 1000))
        memory_after, disk_after = memory(), filesystems()
        PHASE = 'health_after'
        need(containers(ids) == rows and identities() == ids, 'containers_changed')
        need(bounded(INGRESS) == ingress and health(ingress) == before_health, 'ingress_changed')
        return {'kind': KIND, 'status': 'observed', 'measuredAtUtc': measured,
                'mutations': 0, 'providerRequests': 0, 'healthRequests': 2, 'runtimeLockHeld': True,
                'healthAndContainersUnchanged': True, 'health': before_health, 'servingContainerId': serving[0]['id'],
                'cpu': cpu, 'memoryBefore': memory_before, 'memoryAfter': memory_after,
                'filesystemsBefore': disk_before, 'filesystemsAfter': disk_after,
                'containers': metrics, 'hostPressure': host_pressure, 'savedSampler': saved_sampler}
    finally:
        os.close(descriptor)


if __name__ == '__main__':
    try:
        bound()  # An unbound preparation cannot acquire a lock or read the host.
        signal.signal(signal.SIGALRM, lambda *_: (_ for _ in ()).throw(RuntimeError('post98_resources_deadline')))
        signal.alarm(90)
        result = observe()
        raw = json.dumps(result, separators=(',', ':'), allow_nan=False)
        need(len(raw.encode()) <= 2 * 1024 * 1024, 'output_size')
        print(raw, flush=True)
    except Exception as error:
        code = str(error)
        safe = code if code in {'post98_resources_' + value for value in ERROR_CODES} else 'post98_resources_unavailable'
        print(json.dumps({'kind': KIND, 'status': 'failed', 'phase': PHASE, 'error': safe,
                          'mutations': 0, 'providerRequests': 0}), flush=True)
        sys.exit(1)
    finally:
        signal.alarm(0)

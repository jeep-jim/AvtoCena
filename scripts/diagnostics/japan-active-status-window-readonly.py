#!/usr/bin/env python3
"""Draft: bounded five-minute c878 window; never authorizes publication.

No shell, subprocess, process signal, container exec, inspector, catalog route,
supplier request, log read, host write, lease or restart. All socket requests
are GET. Private Docker/proc identities are kept only in memory.
"""
import datetime as dt
import errno
import http.client
import io
import json
import math
import os
import re
import selectors
import socket
import stat
import sys
import time
from urllib.parse import urlencode

RUNTIME = 'c8781a790678f8fe0483fb57acf5b34833fcc793'
CONFIG = '/etc/nginx/conf.d/avtocena-prepare.conf'
DOCKER_SOCKET = '/var/run/docker.sock'
DOCKER_LIST = '/containers/json?' + urlencode({'all': '0', 'filters': json.dumps({
    'label': ['org.opencontainers.image.revision=' + RUNTIME]}, separators=(',', ':'))})
WINDOW_SECONDS = 300
SAMPLE_SECONDS = 10
SAMPLE_LIMIT = 30
HEALTH_SLOTS = frozenset((0, 10, 20))
FRAME_LIMIT = 4096
STREAM_LIMIT = 128 * 1024
KIND = 'japan-active-status-window-v1'
PROCESS_STATES = ('R', 'S', 'D', 'Z', 'T', 't', 'X', 'I', 'P')
CPU_KEYS = ('usage_usec', 'user_usec', 'system_usec', 'nr_periods', 'nr_throttled',
            'throttled_usec', 'nr_bursts', 'burst_usec')
MEMORY_KEYS = ('anon', 'file', 'kernel', 'kernel_stack', 'pagetables', 'sock',
               'shmem', 'file_mapped', 'file_dirty', 'file_writeback', 'slab')
EVENT_KEYS = ('low', 'high', 'max', 'oom', 'oom_kill', 'oom_group_kill')


class Unavailable(Exception):
    pass


class NotServing(Exception):
    pass


class IdentityChanged(Exception):
    pass


class TargetLost(Exception):
    pass


class WindowDeadline(Exception):
    pass


class InvalidSample(Exception):
    pass


def need(value):
    if not value:
        raise Unavailable()


def stamp():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def read_file(filename, limit=65536, directory=None):
    fd = os.open(filename, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
    try:
        need(stat.S_ISREG(os.fstat(fd).st_mode))
        raw = os.read(fd, limit + 1)
        need(len(raw) <= limit)
        return raw
    finally:
        os.close(fd)


def open_cgroup(relative):
    # Kernel-supplied path must still stay under the fixed cgroup mount.
    parts = relative.split('/')
    need(relative.startswith('/') and all(re.fullmatch(r'[A-Za-z0-9_.-]{1,200}', p)
                                         and p not in ('.', '..') for p in parts[1:]))
    fd = os.open('/sys/fs/cgroup', os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        for part in parts[1:]:
            nxt = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = nxt
        return fd
    except Exception:
        os.close(fd)
        raise


def integer(value):
    need(isinstance(value, str) and bool(re.fullmatch(r'[0-9]{1,20}', value)))
    return int(value)


def counters(raw, allowed):
    result = {}
    for line in raw.decode('ascii').splitlines():
        parts = line.split()
        if len(parts) == 2 and parts[0] in allowed:
            need(parts[0] not in result)
            result[parts[0]] = integer(parts[1])
    need(result)
    return result


def pressure(raw):
    result = {}
    for line in raw.decode('ascii').splitlines():
        parts = line.split()
        need(len(parts) == 5 and parts[0] in ('some', 'full') and parts[0] not in result)
        pairs = dict(p.split('=', 1) for p in parts[1:])
        need(set(pairs) == {'avg10', 'avg60', 'avg300', 'total'})
        values = {'total': integer(pairs['total'])}
        for key in ('avg10', 'avg60', 'avg300'):
            need(bool(re.fullmatch(r'[0-9]{1,3}(?:\.[0-9]{1,6})?', pairs[key])))
            value = float(pairs[key])
            need(math.isfinite(value) and 0 <= value <= 100)
            values[key] = value
        result[parts[0]] = values
    need('some' in result)
    return result


class MemorySocket:
    def __init__(self, raw):
        self.raw = raw

    def makefile(self, *_args, **_kwargs):
        return io.BytesIO(self.raw)


def get_json(address, target, limit, deadline, clock=time.monotonic):
    """GET with a total 2-second socket deadline, including headers/body.

    Reads through Connection: close; http.client only parses already bounded
    in-memory bytes. No redirect, cookie, auth, retry or arbitrary destination.
    """
    docker = address == DOCKER_SOCKET
    need((docker and (target == DOCKER_LIST or re.fullmatch(r'/containers/[a-f0-9]{64}/json', target)))
         or (isinstance(address, tuple) and address[0] == '127.0.0.1'
             and type(address[1]) is int and 1 <= address[1] <= 65535 and target == '/api/health'))
    until = min(deadline, clock() + 2)
    need(until > clock())
    family = socket.AF_UNIX if docker else socket.AF_INET
    sock = socket.socket(family, socket.SOCK_STREAM)
    watch = selectors.DefaultSelector()
    raw = bytearray()
    try:
        sock.setblocking(False)
        result = sock.connect_ex(address)
        need(result in (0, errno.EINPROGRESS, errno.EWOULDBLOCK, errno.EALREADY))
        watch.register(sock, selectors.EVENT_WRITE)

        def ready():
            remaining = until - clock()
            if remaining <= 0 or not watch.select(remaining):
                raise TimeoutError()

        ready()
        need(sock.getsockopt(socket.SOL_SOCKET, socket.SO_ERROR) == 0)
        request = ('GET ' + target + ' HTTP/1.1\r\nHost: '
                   + ('localhost' if docker else 'avtocena.com')
                   + '\r\nConnection: close\r\nAccept: application/json\r\n\r\n').encode('ascii')
        sent = 0
        while sent < len(request):
            ready()
            try:
                size = sock.send(request[sent:])
            except BlockingIOError:
                continue
            need(size > 0)
            sent += size
        watch.modify(sock, selectors.EVENT_READ)
        while True:
            ready()
            try:
                part = sock.recv(min(16384, limit + 8193 - len(raw)))
            except BlockingIOError:
                continue
            if not part:
                break
            raw.extend(part)
            need(len(raw) <= limit + 8192)
            end = raw.find(b'\r\n\r\n')
            need((end < 0 and len(raw) <= 8192) or 0 <= end <= 8192)
        response = http.client.HTTPResponse(MemorySocket(bytes(raw)))
        response.begin()
        body = response.read(limit + 1)
        need(len(body) <= limit and 100 <= response.status <= 599)
        if response.status != 200:
            return response.status, None
        need((response.getheader('Content-Type') or '').split(';', 1)[0].lower() == 'application/json')
        return response.status, json.loads(body)
    finally:
        watch.close()
        sock.close()


def ingress(raw):
    ports = re.findall(rb'(?m)^\s*proxy_pass http://127\.0\.0\.1:(\d+);\s*$', raw)
    need(len(ports) == 1 and 1 <= int(ports[0]) <= 65535)
    return int(ports[0])


def target_inspection(value, container_id, port):
    need(isinstance(value, dict) and value.get('Id') == container_id)
    config, state, host = value.get('Config', {}), value.get('State', {}), value.get('HostConfig', {})
    labels = config.get('Labels', {})
    nonce = labels.get('avtocena.china.nonce')
    need(labels.get('org.opencontainers.image.revision') == RUNTIME
         and isinstance(nonce, str) and bool(re.fullmatch(r'[a-f0-9]{32}', nonce))
         and value.get('Name') == '/avtocena-china-next-' + RUNTIME[:12] + '-' + nonce[:8]
         and state.get('Running') is True and state.get('Paused') is False and state.get('Restarting') is False
         and type(state.get('Pid')) is int and 0 < state['Pid'] < 2**31
         and isinstance(state.get('StartedAt'), str) and bool(re.fullmatch(r'[0-9TZ:.-]{1,40}', state['StartedAt']))
         and host.get('NetworkMode') == 'bridge'
         and host.get('PortBindings') == {'3000/tcp': [{'HostIp': '127.0.0.1', 'HostPort': str(port)}]})
    return container_id, state['Pid'], state['StartedAt'], nonce


def bind_target(deadline, reader=read_file, get=get_json):
    config = reader(CONFIG)
    port = ingress(config)
    status, listed = get(DOCKER_SOCKET, DOCKER_LIST, 131072, deadline)
    need(status == 200 and isinstance(listed, list) and len(listed) <= 8)
    matches = []
    for row in listed:
        need(isinstance(row, dict) and isinstance(row.get('Id'), str)
             and bool(re.fullmatch(r'[a-f0-9]{64}', row['Id'])))
        if any(isinstance(p, dict) and p.get('IP') == '127.0.0.1' and p.get('PublicPort') == port
               and p.get('PrivatePort') == 3000 and p.get('Type') == 'tcp' for p in row.get('Ports', [])):
            matches.append(row['Id'])
    if not matches:
        raise NotServing()
    need(len(matches) == 1)
    container_id = matches[0]
    status, value = get(DOCKER_SOCKET, '/containers/' + container_id + '/json', 262144, deadline)
    need(status == 200)
    identity = target_inspection(value, container_id, port)
    raw = reader('/proc/' + str(identity[1]) + '/cgroup', 8192)
    rows = raw.decode('ascii').splitlines()
    need(len(rows) == 1 and rows[0].startswith('0::/'))
    relative = rows[0][3:]
    need(relative.endswith('/docker-' + container_id + '.scope') or relative.endswith('/' + container_id))
    start_ticks = process_stat(reader('/proc/' + str(identity[1]) + '/stat', 8192))['startTicks']
    return {'config': config, 'port': port, 'identity': identity, 'relative': relative, 'startTicks': start_ticks}


def same_target(bound, deadline, reader=read_file, get=get_json):
    if reader(CONFIG) != bound['config']:
        raise IdentityChanged()
    status, value = get(DOCKER_SOCKET, '/containers/' + bound['identity'][0] + '/json', 262144, deadline)
    if status == 404:
        raise TargetLost()
    need(status == 200)
    if isinstance(value, dict) and value.get('Id') == bound['identity'][0] and value.get('State', {}).get('Running') is False:
        raise TargetLost()
    identity = target_inspection(value, bound['identity'][0], bound['port'])
    if identity != bound['identity']:
        raise IdentityChanged()
    check_bound_process(bound, reader)


def check_bound_process(bound, reader=read_file):
    if reader(CONFIG) != bound['config']:
        raise IdentityChanged()
    base = '/proc/' + str(bound['identity'][1])
    try:
        group = reader(base + '/cgroup', 8192).decode('ascii').strip()
        start_ticks = process_stat(reader(base + '/stat', 8192))['startTicks']
    except FileNotFoundError:
        raise TargetLost() from None
    if group != '0::' + bound['relative'] or start_ticks != bound['startTicks']:
        raise IdentityChanged()
    if reader(CONFIG) != bound['config']:
        raise IdentityChanged()


def process_stat(raw):
    text = raw.decode('utf-8', 'replace')
    end = text.rfind(')')
    need(end > 0)
    fields = text[end + 1:].split()
    need(len(fields) >= 22 and fields[0] in PROCESS_STATES)
    return {'state': fields[0], 'userTicks': integer(fields[11]), 'systemTicks': integer(fields[12]),
            'threads': integer(fields[17]), 'startTicks': integer(fields[19])}


def process_summary(raw, relative, reader=read_file):
    members = raw.decode('ascii').splitlines()
    need(0 < len(members) <= 128 and len(set(members)) == len(members)
         and all(re.fullmatch(r'[1-9][0-9]{0,9}', p) for p in members))
    states = {key: 0 for key in PROCESS_STATES}
    result = {'observed': 0, 'vanished': 0, 'threads': 0, 'userTicks': 0, 'systemTicks': 0,
              'clockTicksPerSecond': int(os.sysconf('SC_CLK_TCK')), 'states': states}
    for member in members:
        try:
            base = '/proc/' + member
            need(reader(base + '/cgroup', 8192).decode('ascii').strip() == '0::' + relative)
            row = process_stat(reader(base + '/stat', 8192))
            # A reused process identifier cannot be added as the old process.
            after = process_stat(reader(base + '/stat', 8192))
            need(after['startTicks'] == row['startTicks'])
            # Reuse between the first cgroup read and the first stat can make
            # both stat reads agree on a different process. Recheck membership
            # before attributing any of its counters to the bound cgroup.
            need(reader(base + '/cgroup', 8192).decode('ascii').strip() == '0::' + relative)
            states[row['state']] += 1
            result['observed'] += 1
            for key in ('threads', 'userTicks', 'systemTicks'):
                result[key] += row[key]
        except FileNotFoundError:
            result['vanished'] += 1
    return result


def optional(work):
    try:
        return {'state': 'read', 'values': work()}
    except WindowDeadline:
        raise
    except Exception:
        return {'state': 'unavailable'}


def resources(fd, bound, reader=read_file):
    get = lambda name, limit=65536: reader(name, limit, directory=fd)
    result = {'cpu': optional(lambda: counters(get('cpu.stat'), CPU_KEYS)),
              'memory': optional(lambda: {'currentBytes': integer(get('memory.current').decode().strip()),
                  'stat': counters(get('memory.stat'), MEMORY_KEYS), 'events': counters(get('memory.events'), EVENT_KEYS)}),
              'pressure': {kind: optional(lambda k=kind: pressure(get(k + '.pressure', 4096)))
                           for kind in ('cpu', 'memory', 'io')},
              'processes': optional(lambda: process_summary(get('cgroup.procs', 4096), bound['relative'], reader))}
    return result


def health(port, deadline, get=get_json, clock=time.monotonic):
    start = clock()
    result = {'state': 'unavailable'}
    try:
        status, value = get(('127.0.0.1', port), '/api/health', 32768, deadline)
        result['httpStatus'] = status
        if status == 200 and isinstance(value, dict) and value.get('ok') is True and value.get('releaseSha') == RUNTIME:
            result.update(state='healthy', releaseSha=RUNTIME)
        elif status == 200:
            result['state'] = 'identity_mismatch'
        else:
            result['state'] = 'http_error'
    except TimeoutError:
        result['state'] = 'timeout'
    except Exception:
        pass
    result['elapsedMs'] = round(max(0, clock() - start) * 1000)
    return result


def valid(value):
    if not value:
        raise InvalidSample()


def exact(value, keys):
    valid(type(value) is dict and set(value) == set(keys))


def number(value, maximum=2**53 - 1):
    valid(type(value) is int and 0 <= value <= maximum)


def numeric_map(value, keys, required=False):
    valid(type(value) is dict and bool(value) and set(value) <= set(keys))
    if required:
        valid(set(value) == set(keys))
    for entry in value.values():
        number(entry)


def checked_optional(value, checker):
    valid(type(value) is dict)
    if value.get('state') == 'unavailable':
        exact(value, ('state',))
    else:
        exact(value, ('state', 'values'))
        valid(value['state'] == 'read')
        checker(value['values'])


def checked_pressure(value):
    valid(type(value) is dict and 'some' in value and set(value) <= {'some', 'full'})
    for item in value.values():
        exact(item, ('avg10', 'avg60', 'avg300', 'total'))
        number(item['total'])
        for key in ('avg10', 'avg60', 'avg300'):
            valid(type(item[key]) in (int, float) and math.isfinite(item[key]) and 0 <= item[key] <= 100)


def checked_memory(value):
    exact(value, ('currentBytes', 'stat', 'events'))
    number(value['currentBytes'])
    numeric_map(value['stat'], MEMORY_KEYS)
    numeric_map(value['events'], EVENT_KEYS)


def checked_processes(value):
    keys = ('observed', 'vanished', 'threads', 'userTicks', 'systemTicks', 'clockTicksPerSecond')
    exact(value, (*keys, 'states'))
    for key in keys:
        number(value[key])
    numeric_map(value['states'], PROCESS_STATES, required=True)
    valid(0 < value['observed'] + value['vanished'] <= 128
          and value['clockTicksPerSecond'] > 0 and sum(value['states'].values()) == value['observed'])


def checked_resources(value):
    exact(value, ('cpu', 'memory', 'pressure', 'processes'))
    checked_optional(value['cpu'], lambda item: numeric_map(item, CPU_KEYS))
    checked_optional(value['memory'], checked_memory)
    exact(value['pressure'], ('cpu', 'memory', 'io'))
    for item in value['pressure'].values():
        checked_optional(item, checked_pressure)
    checked_optional(value['processes'], checked_processes)


def checked_health(value, slot):
    valid(type(value) is dict)
    if slot not in HEALTH_SLOTS:
        exact(value, ('state',))
        valid(value['state'] == 'not_scheduled')
        return
    state = value.get('state')
    if state == 'healthy':
        exact(value, ('state', 'elapsedMs', 'httpStatus', 'releaseSha'))
        valid(value['httpStatus'] == 200 and value['releaseSha'] == RUNTIME)
    elif state == 'http_error':
        exact(value, ('state', 'elapsedMs', 'httpStatus'))
        number(value['httpStatus'], 599)
        valid(value['httpStatus'] >= 100 and value['httpStatus'] != 200)
    else:
        exact(value, ('state', 'elapsedMs'))
        valid(state in ('timeout', 'unavailable'))
    number(value['elapsedMs'])


def checked_frame(value):
    common = ('kind', 'version', 'frame', 'runtimeSha', 'timestamp', 'elapsedMs')
    valid(type(value) is dict and value.get('kind') == KIND and value.get('version') == 1
          and value.get('runtimeSha') == RUNTIME)
    valid(type(value.get('timestamp')) is str and bool(re.fullmatch(
        r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z', value['timestamp'])))
    number(value['elapsedMs'])
    if value.get('frame') == 'start':
        exact(value, (*common, 'targetState', 'windowMs', 'sampleIntervalMs', 'maxSamples',
                      'maxHealthRequests', 'loadedNginxConfig', 'hostMutations', 'providerRequests', 'catalogRequests'))
        valid(value['targetState'] in ('bound', 'not_serving', 'unavailable')
              and value['windowMs'] == WINDOW_SECONDS * 1000 and value['sampleIntervalMs'] == SAMPLE_SECONDS * 1000
              and value['maxSamples'] == SAMPLE_LIMIT and value['maxHealthRequests'] == len(HEALTH_SLOTS)
              and value['loadedNginxConfig'] == 'not_observed'
              and value['hostMutations'] == value['providerRequests'] == value['catalogRequests'] == 0)
    elif value.get('frame') == 'sample':
        exact(value, (*common, 'ordinal', 'slot', 'resources', 'health'))
        number(value['ordinal'], SAMPLE_LIMIT)
        number(value['slot'], SAMPLE_LIMIT - 1)
        valid(value['ordinal'] > 0 and value['elapsedMs'] < WINDOW_SECONDS * 1000)
        checked_resources(value['resources'])
        checked_health(value['health'], value['slot'])
    else:
        exact(value, (*common, 'reason', 'samples', 'healthAttempts', 'skippedSlots', 'discardedAttempts'))
        valid(value['frame'] == 'end' and value['reason'] in ('slots_complete', 'deadline', 'identity_changed',
              'target_lost', 'observation_unavailable', 'not_serving', 'invalid_sample'))
        number(value['samples'], SAMPLE_LIMIT)
        number(value['healthAttempts'], len(HEALTH_SLOTS))
        number(value['skippedSlots'], SAMPLE_LIMIT)
        number(value['discardedAttempts'], 1)


class JsonlWriter:
    def __init__(self, output):
        self.output = output
        self.bytes = 0
        self.frames = 0

    def emit(self, value):
        # Every private datum has been reduced to the fixed schema before output.
        checked_frame(value)
        line = json.dumps(value, separators=(',', ':'), allow_nan=False) + '\n'
        size = len(line.encode('utf-8'))
        valid(size <= FRAME_LIMIT and self.bytes + size <= STREAM_LIMIT and self.frames < SAMPLE_LIMIT + 2)
        self.output.write(line)
        self.output.flush()
        self.bytes += size
        self.frames += 1


def observe(output, clock=time.monotonic, sleep=time.sleep, reader=read_file, get=get_json,
            open_group=open_cgroup, close_group=os.close, timestamp=stamp):
    entered = clock()
    deadline = entered + WINDOW_SECONDS
    writer = JsonlWriter(output)
    bound = None
    fd = None
    samples = health_attempts = skipped = discarded = 0
    reason = 'observation_unavailable'

    def checkpoint():
        if clock() >= deadline:
            raise WindowDeadline()

    def timed_read(*args, **kwargs):
        checkpoint()
        value = reader(*args, **kwargs)
        checkpoint()
        return value

    def timed_get(address, target, limit, socket_deadline):
        checkpoint()
        value = get(address, target, limit, min(socket_deadline, deadline))
        checkpoint()
        return value

    def base(frame):
        return {'kind': KIND, 'version': 1, 'frame': frame, 'runtimeSha': RUNTIME,
                'timestamp': timestamp(), 'elapsedMs': round(max(0, clock() - entered) * 1000)}

    try:
        try:
            # Discovery is part of the same window, with at most four seconds of socket work.
            bound = bind_target(min(deadline, entered + 4), timed_read, timed_get)
            checkpoint()
            fd = open_group(bound['relative'])
            checkpoint()
            check_bound_process(bound, timed_read)
            target_state = 'bound'
        except NotServing:
            target_state, reason = 'not_serving', 'not_serving'
        except WindowDeadline:
            target_state, reason = 'unavailable', 'deadline'
        except Exception:
            target_state = 'unavailable'
        start = base('start')
        start.update(targetState=target_state, windowMs=WINDOW_SECONDS * 1000,
                     sampleIntervalMs=SAMPLE_SECONDS * 1000, maxSamples=SAMPLE_LIMIT,
                     maxHealthRequests=len(HEALTH_SLOTS), loadedNginxConfig='not_observed',
                     hostMutations=0, providerRequests=0, catalogRequests=0)
        writer.emit(start)
        if target_state == 'bound':
            initialized = clock()
            last_attempt = None
            reason = 'slots_complete'
            for slot in range(SAMPLE_LIMIT):
                in_flight = False
                try:
                    checkpoint()
                    scheduled = initialized + slot * SAMPLE_SECONDS
                    wait = min(scheduled, deadline) - clock()
                    if wait > 0:
                        sleep(wait)
                    checkpoint()
                    now = clock()
                    # No catch-up burst, no health catch-up, and no extra samples after a slow read.
                    if now >= scheduled + SAMPLE_SECONDS or (last_attempt is not None and now < last_attempt + SAMPLE_SECONDS):
                        skipped += 1
                        continue
                    last_attempt = now
                    in_flight = True
                    sample = base('sample')
                    same_target(bound, deadline, timed_read, timed_get)
                    sample.update(ordinal=samples + 1, slot=slot, resources=resources(fd, bound, timed_read))
                    checkpoint()
                    if slot in HEALTH_SLOTS:
                        health_attempts += 1
                        sample['health'] = health(bound['port'], deadline, timed_get, clock)
                        if sample['health']['state'] == 'identity_mismatch':
                            raise IdentityChanged()
                    else:
                        sample['health'] = {'state': 'not_scheduled'}
                    # An ingress rollback or reused PID during capture invalidates this frame,
                    # but never erases the verified frames already flushed to the runner.
                    check_bound_process(bound, timed_read)
                    checkpoint()
                    checked_frame(sample)
                    writer.emit(sample)
                    samples += 1
                    in_flight = False
                except WindowDeadline:
                    reason = 'deadline'
                    discarded += int(in_flight)
                    break
                except IdentityChanged:
                    reason = 'identity_changed'
                    discarded += int(in_flight)
                    break
                except TargetLost:
                    reason = 'target_lost'
                    discarded += int(in_flight)
                    break
                except InvalidSample:
                    reason = 'invalid_sample'
                    discarded += int(in_flight)
                    break
                except (BrokenPipeError, OSError) as error:
                    if isinstance(error, BrokenPipeError):
                        raise
                    reason = 'observation_unavailable'
                    discarded += int(in_flight)
                    break
                except Exception:
                    reason = 'observation_unavailable'
                    discarded += int(in_flight)
                    break
        end = base('end')
        end.update(reason=reason, samples=samples, healthAttempts=health_attempts,
                   skippedSlots=skipped, discardedAttempts=discarded)
        writer.emit(end)
    finally:
        if fd is not None:
            close_group(fd)


if __name__ == '__main__':
    try:
        observe(sys.stdout)
    except Exception:
        # The runner keeps the validated prefix; never export an exception or private data.
        sys.exit(1)



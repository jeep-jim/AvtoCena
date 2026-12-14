import ast
import importlib.util
import io
import json
from pathlib import Path
import unittest
from unittest.mock import patch

SOURCE = Path(__file__).resolve().parents[1] / 'scripts/diagnostics/japan-active-status-window-readonly.py'
spec = importlib.util.spec_from_file_location('window_probe', SOURCE)
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)
IDENTITY = '7' * 64
NONCE = 'a' * 32
PID = '987654321'
RELATIVE = '/system.slice/docker-' + IDENTITY + '.scope'
CONFIG = b'  proxy_pass http://127.0.0.1:3017;\n'


def stat_line(ticks=177):
    fields = ['0'] * 25
    fields[0], fields[11], fields[12], fields[17], fields[19] = 'R', '12', '3', '9', str(ticks)
    return (PID + ' (PRIVATE_COMM_NAME) ' + ' '.join(fields)).encode()


class Fixture:
    def __init__(self):
        self.now = 0
        self.calls = []
        self.reads = []
        self.health_times = []
        self.closed = []
        self.samples = []
        self.flushes = []
        self.config = CONFIG
        self.start_ticks = 177
        self.container_pid = int(PID)
        self.not_serving = self.bad_revision = self.target_lost = False
        self.fail_health = set()
        self.inspect_delay = 0
        self.on_read = lambda name: None
        self.on_sample = lambda sample: None
        fixture = self

        class Output(io.StringIO):
            def write(self, value):
                result = super().write(value)
                frame = json.loads(value)
                if frame['frame'] == 'sample':
                    fixture.samples.append(frame)
                    fixture.on_sample(frame)
                return result

            def flush(self):
                fixture.flushes.append(self.getvalue())
                super().flush()

        self.output = Output()

    def clock(self):
        return self.now

    def sleep(self, seconds):
        self.assert_flushed()
        self.now += seconds

    def assert_flushed(self):
        assert self.flushes and self.flushes[-1] == self.output.getvalue()

    def get(self, address, target, limit, deadline):
        self.calls.append((self.now, address, target, limit, deadline))
        if target == p.DOCKER_LIST:
            if self.not_serving:
                return 200, []
            return 200, [{'Id': IDENTITY, 'Ports': [{'IP': '127.0.0.1', 'PublicPort': 3017, 'PrivatePort': 3000, 'Type': 'tcp'}]}]
        if target.endswith('/json'):
            self.now += self.inspect_delay
            if self.target_lost:
                return 404, None
            return 200, {'Id': IDENTITY, 'Name': '/avtocena-china-next-' + p.RUNTIME[:12] + '-' + NONCE[:8],
                'Config': {'Env': ['PRIVATE_ENV=NEVER_EXPORT'], 'Labels': {'org.opencontainers.image.revision':
                    'f' * 40 if self.bad_revision else p.RUNTIME, 'avtocena.china.nonce': NONCE}},
                'State': {'Running': True, 'Paused': False, 'Restarting': False, 'Pid': self.container_pid,
                          'StartedAt': '2026-12-14T05:00:00.000000000Z'},
                'HostConfig': {'NetworkMode': 'bridge', 'PortBindings': {'3000/tcp': [{'HostIp': '127.0.0.1', 'HostPort': '3017'}]}}}
        assert target == '/api/health' and address == ('127.0.0.1', 3017)
        self.health_times.append(self.now)
        if len(self.health_times) in self.fail_health:
            self.now += 2
            raise TimeoutError('PRIVATE_HTTP_FAILURE')
        return 200, {'ok': True, 'releaseSha': p.RUNTIME, 'private': 'PRIVATE_HEALTH_DATA'}

    def read(self, name, limit=65536, directory=None):
        self.reads.append((self.now, name))
        self.on_read(name)
        if name == p.CONFIG:
            return self.config
        if name == '/proc/' + PID + '/cgroup':
            return ('0::' + RELATIVE + '\n').encode()
        if name == '/proc/' + PID + '/stat':
            return stat_line(self.start_ticks)
        assert directory == 42
        if name == 'cpu.stat':
            return b'usage_usec 1000\nuser_usec 900\nsystem_usec 100\nnr_periods 90\nnr_throttled 3\nthrottled_usec 50\nPRIVATE_METRIC 5\n'
        if name == 'memory.current':
            return b'1048576\n'
        if name == 'memory.stat':
            return b'anon 900000\nfile 148576\n'
        if name == 'memory.events':
            return b'low 0\nhigh 0\nmax 0\noom 0\noom_kill 0\n'
        if name.endswith('.pressure'):
            return b'some avg10=1.25 avg60=2.00 avg300=3.00 total=123\nfull avg10=0.00 avg60=0.00 avg300=0.00 total=0\n'
        if name == 'cgroup.procs':
            return (PID + '\n').encode()
        raise AssertionError('unapproved read')

    def run(self):
        p.observe(self.output, clock=self.clock, sleep=self.sleep, reader=self.read, get=self.get,
                  open_group=lambda relative: 42 if relative == RELATIVE else self.fail(), close_group=self.closed.append,
                  timestamp=lambda: '2026-12-14T06:00:00.000Z')
        self.assert_flushed()
        return [json.loads(line) for line in self.output.getvalue().splitlines()]

    def fail(self):
        raise AssertionError('unapproved cgroup')


class Tests(unittest.TestCase):
    def test_streams_thirty_samples_before_later_work_with_exact_health_budget(self):
        f = Fixture()
        f.fail_health = {1, 3}
        frames = f.run()
        self.assertEqual(len(frames), 32)
        self.assertEqual([item['slot'] for item in f.samples], list(range(30)))
        self.assertEqual([item['elapsedMs'] for item in f.samples], list(range(0, 300000, 10000)))
        self.assertEqual(f.health_times, [0, 100, 200])
        self.assertEqual(frames[-1]['healthAttempts'], 3)
        self.assertEqual(frames[-1]['reason'], 'slots_complete')
        self.assertEqual(sum(target != '/api/health' for _, _, target, _, _ in f.calls), 32)
        self.assertEqual(f.closed, [42])
        self.assertEqual(len(f.flushes), 32)
        self.assertTrue(all(len(line.encode()) + 1 <= p.FRAME_LIMIT for line in f.output.getvalue().splitlines()))
        self.assertLessEqual(len(f.output.getvalue().encode()), p.STREAM_LIMIT)
        for private in ('PRIVATE', IDENTITY, NONCE, PID, '127.0.0.1', '3017', '/proc/', '/sys/', 'avtocena-china-next'):
            self.assertNotIn(private, f.output.getvalue())

    def test_rollback_during_capture_discards_only_unverified_frame_preserves_flushed_prefix(self):
        f = Fixture()
        def rollback(name):
            if name == 'cpu.stat' and len(f.samples) == 2:
                f.config = CONFIG.replace(b'3017', b'3018')
        f.on_read = rollback
        frames = f.run()
        self.assertEqual([item['slot'] for item in f.samples], [0, 1])
        self.assertEqual(frames[-1]['reason'], 'identity_changed')
        self.assertEqual(frames[-1]['discardedAttempts'], 1)
        self.assertEqual(frames[-1]['healthAttempts'], 1)
        self.assertTrue(f.output.getvalue().startswith(f.flushes[2]))
        self.assertEqual(f.now, 20)

    def test_pid_reuse_container_restart_and_removed_target_stop_without_retargeting(self):
        for kind, reason in [('start_ticks', 'identity_changed'), ('pid', 'identity_changed'), ('removed', 'target_lost')]:
            with self.subTest(kind=kind):
                f = Fixture()
                def change(_sample):
                    if kind == 'start_ticks': f.start_ticks = 178
                    elif kind == 'pid': f.container_pid += 1
                    else: f.target_lost = True
                f.on_sample = change
                frames = f.run()
                self.assertEqual(len(f.samples), 1)
                self.assertEqual(frames[-1]['reason'], reason)
                self.assertEqual(len(f.health_times), 1)
                self.assertEqual(sum(target == p.DOCKER_LIST for _, _, target, _, _ in f.calls), 1)

    def test_failed_initial_identity_never_reads_metrics_or_health(self):
        for absent in (False, True):
            f = Fixture()
            f.not_serving, f.bad_revision = absent, not absent
            frames = f.run()
            self.assertEqual(frames[0]['targetState'], 'not_serving' if absent else 'unavailable')
            self.assertEqual(len(f.samples), 0)
            self.assertEqual(f.health_times, [])
            self.assertEqual(f.closed, [])
            self.assertFalse(any(name == 'cpu.stat' for _, name in f.reads))

    def test_member_pid_reused_after_first_cgroup_read_cannot_attribute_foreign_stats(self):
        base = '/proc/' + PID
        reads = []
        first_group = ('0::' + RELATIVE + '\n').encode()
        foreign_group = b'0::/foreign-private-cgroup\n'
        # Both stat reads belong to the replacement PID and therefore agree.
        # The original membership read alone cannot attribute those counters.
        sequence = [(base + '/cgroup', first_group), (base + '/stat', stat_line(178)),
                    (base + '/stat', stat_line(178)), (base + '/cgroup', foreign_group)]
        def reused_reader(name, _limit):
            expected, raw = sequence[len(reads)]
            self.assertEqual(name, expected)
            reads.append(name)
            return raw
        result = p.optional(lambda: p.process_summary((PID + '\n').encode(), RELATIVE, reused_reader))
        self.assertEqual(result, {'state': 'unavailable'})
        self.assertEqual(reads, [name for name, _ in sequence])
        self.assertNotIn('foreign-private-cgroup', json.dumps(result))

    def test_global_deadline_includes_binding_and_stops_all_further_io(self):
        f = Fixture()
        f.on_read = lambda _name: setattr(f, 'now', 300)
        frames = f.run()
        self.assertEqual(frames[-1]['reason'], 'deadline')
        self.assertEqual(len(f.reads), 1)
        self.assertEqual(f.calls, [])
        f = Fixture()
        def stalled_read(name):
            if name == 'cpu.stat' and len(f.samples) == 1:
                f.now = 300
        f.on_read = stalled_read
        frames = f.run()
        self.assertEqual(frames[-1]['reason'], 'deadline')
        self.assertEqual(len(f.samples), 1)
        self.assertEqual(len(f.health_times), 1)
        self.assertEqual(f.now, 300)
        self.assertTrue(all(at < 300 for at, _ in f.reads))
        self.assertTrue(all(at < 300 for at, *_ in f.calls))

    def test_missed_slots_do_not_burst_or_catch_up_health(self):
        f = Fixture()
        def delay(name):
            if name == 'cpu.stat' and len(f.samples) == 9:
                f.now += 25
        f.on_read = delay
        frames = f.run()
        self.assertNotIn(10, [sample['slot'] for sample in f.samples])
        self.assertEqual(f.health_times, [0, 200])
        self.assertGreater(frames[-1]['skippedSlots'], 0)
        times = [sample['elapsedMs'] for sample in f.samples]
        self.assertTrue(all(right - left >= 10000 for left, right in zip(times, times[1:])))
        self.assertLessEqual(len(f.samples), 30)
        self.assertLess(f.now, 300)

    def test_private_unknown_nonfinite_and_oversized_values_are_never_flushed(self):
        f = Fixture()
        frames = f.run()
        original = frames[1]
        for mutate in (lambda row: row.update(private='/proc/private'),
                       lambda row: row['resources']['cpu']['values'].update(private=1),
                       lambda row: row['resources']['pressure']['cpu']['values']['some'].update(avg10=float('nan')),
                       lambda row: row['resources']['cpu']['values'].update(usage_usec=2**53)):
            row = json.loads(json.dumps(original))
            mutate(row)
            output = io.StringIO()
            with self.assertRaises(p.InvalidSample):
                p.JsonlWriter(output).emit(row)
            self.assertEqual(output.getvalue(), '')
        output = io.StringIO()
        with patch.object(p, 'FRAME_LIMIT', 128), self.assertRaises(p.InvalidSample):
            p.JsonlWriter(output).emit(original)
        self.assertEqual(output.getvalue(), '')

    def test_two_second_socket_deadline_covers_dribbling_headers_and_global_remaining(self):
        for remaining in (2, 0.75):
            now, sent, closed = [0], [], []
            class FakeSocket:
                def setblocking(self, _value): pass
                def connect_ex(self, _address): return 0
                def getsockopt(self, *_args): return 0
                def send(self, value): sent.append(value); return len(value)
                def recv(self, _size): return b'H'
                def close(self): closed.append('socket')
            class FakeSelector:
                def register(self, *_args): pass
                def modify(self, *_args): pass
                def select(self, timeout): now[0] += min(0.1, timeout); return [True]
                def close(self): closed.append('selector')
            with patch.object(p.socket, 'socket', return_value=FakeSocket()), \
                 patch.object(p.selectors, 'DefaultSelector', return_value=FakeSelector()):
                with self.assertRaises(TimeoutError):
                    p.get_json(('127.0.0.1', 3017), '/api/health', 32768, remaining, clock=lambda: now[0])
            self.assertEqual(now[0], remaining)
            self.assertTrue(b''.join(sent).startswith(b'GET /api/health HTTP/1.1\r\n'))
            self.assertEqual(sorted(closed), ['selector', 'socket'])

    def test_destinations_and_source_have_no_mutating_or_catalog_capability(self):
        with patch.object(p.socket, 'socket', side_effect=AssertionError('no socket allowed')):
            for address, target in [(('127.0.0.1', 3017), '/api/catalog/search'),
                                    (('198.51.100.1', 3017), '/api/health'),
                                    (p.DOCKER_SOCKET, '/containers/' + IDENTITY + '/kill'),
                                    (p.DOCKER_SOCKET, '/containers/json?all=1')]:
                with self.assertRaises(p.Unavailable):
                    p.get_json(address, target, 100, 99999999999)
        tree = ast.parse(SOURCE.read_text())
        self.assertFalse({node.name for node in ast.walk(tree) if isinstance(node, ast.alias)} & {'subprocess', 'signal'})
        forbidden = {'system', 'popen', 'kill', 'killpg', 'execv', 'execve', 'write_text', 'write_bytes', 'mkdir', 'unlink', 'rename', 'remove'}
        self.assertFalse({node.attr for node in ast.walk(tree) if isinstance(node, ast.Attribute)} & forbidden)
        self.assertNotIn('/var/log/', SOURCE.read_text())
        self.assertEqual((p.WINDOW_SECONDS, p.SAMPLE_LIMIT, p.SAMPLE_SECONDS, p.HEALTH_SLOTS), (300, 30, 10, {0, 10, 20}))


if __name__ == '__main__':
    unittest.main()

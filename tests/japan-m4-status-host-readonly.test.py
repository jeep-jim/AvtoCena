import datetime as dt
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
SOURCE = HERE / 'japan-status-host-readonly.py'
if not SOURCE.exists():
    SOURCE = HERE.parent / 'scripts/diagnostics/japan-status-host-readonly.py'
spec = importlib.util.spec_from_file_location('probe', SOURCE)
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)


class ProbeTests(unittest.TestCase):
    def test_status_access_line_does_not_export_query_ip_or_cookie(self):
        line = '198.51.100.200 - - [14/Dec/2026:04:41:30 +0000] "GET /api/catalog/japan-drive-status?ticket=PRIVATE_TICKET HTTP/1.1" 504 123 "SECRET_COOKIE" rt=120.169 urt=120.000\n'
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'access'; f.write_text(line)
            result = p.observe_log(str(f))
        text = json.dumps(result)
        self.assertEqual(result['matchingRows'], 1)
        self.assertEqual(result['httpStatuses'], {'504': 1})
        self.assertEqual(result['timings']['requestSeconds']['maximum'], 120.169)
        for private in ('PRIVATE_TICKET', '198.51.100.200', 'SECRET_COOKIE', '?ticket=', 'HTTP/1.1'):
            self.assertNotIn(private, text)

    def test_closed_window_and_exact_route(self):
        for stamp, route in [('04:38:59', p.ROUTE), ('04:44:00', p.ROUTE), ('04:41:00', '/api/catalog/search'),
                             ('04:41:00', p.ROUTE + '/other')]:
            line = f'host - - [14/Dec/2026:{stamp} +0000] "GET {route}?ticket=secret HTTP/1.1" 200 0'
            self.assertIsNone(p.log_row(line))

    def test_perf_timing_format(self):
        epoch = dt.datetime(2026, 12, 14, 4, 41, tzinfo=dt.timezone.utc).timestamp()
        row = p.log_row(f'{epoch} {p.ROUTE}?ticket=secret 504 120.169 120.000')
        self.assertEqual(row[1], 504)
        self.assertEqual(row[3], {'requestSeconds': 120.169, 'upstreamSeconds': 120.0})

    def test_vhost_timeout_read_cannot_execute_nginx_or_other_commands(self):
        with patch.object(p, 'command', side_effect=AssertionError('command forbidden')):
            result = p.nginx_observation(b'  proxy_read_timeout 120s;\n  proxy_send_timeout 120s;\n  access_log off;\n')
        self.assertFalse(result['nginxCommandExecuted'])
        self.assertEqual(result['configuredVhostTimeouts']['proxy_read_timeout'], ['120s'])

    def test_candidate_absence_requires_successful_inventory(self):
        with patch.object(p, 'command', side_effect=[(1, 'SECRET_FAILURE'), (0, 'another-container\n')]):
            self.assertEqual(p.candidate_state()['status'], 'absent')
        with patch.object(p, 'command', side_effect=[(1, 'SECRET_FAILURE'), (1, 'SECRET_FAILURE')]):
            self.assertEqual(p.safe_read(p.candidate_state), {'status': 'unavailable'})

    def test_no_raw_exception_echo(self):
        self.assertEqual(p.safe_read(lambda: (_ for _ in ()).throw(RuntimeError('PRIVATE_SECRET'))), {'status': 'unavailable'})

    def test_error_route_filter_and_timezone(self):
        # Convert known UTC instant to the test executor's local wall time as Nginx would.
        stamp = dt.datetime(2026, 12, 14, 4, 42, tzinfo=dt.timezone.utc).astimezone().strftime('%Y/%m/%d %H:%M:%S')
        line = f'{stamp} [error] 1#1: upstream timed out while reading response header from upstream, client: 198.51.100.1, request: "GET {p.ROUTE}?ticket=PRIVATE HTTP/1.1"'
        row = p.log_row(line)
        self.assertEqual(row[2], ['upstream timed out'])
        self.assertEqual(row[4], ['response_headers'])
        self.assertEqual(p.instant(row[0]), '2026-12-14T04:42:00Z')


if __name__ == '__main__':
    unittest.main()

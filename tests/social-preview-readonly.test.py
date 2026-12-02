import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('social_preview_readonly', ROOT / 'scripts/diagnostics/social-preview-readonly.py')
observer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(observer)

class SocialPreviewReadonlyTests(unittest.TestCase):
    def test_access_projects_only_finite_classes_and_status_counts(self):
        now = datetime(2026, 12, 2, 7, tzinfo=timezone.utc)
        token = 'A' * 16
        line = f'198.51.100.44 - - [02/Dec/2026:06:59:58 +0000] "GET /s/{token}?private=PRIVATE_QUERY HTTP/1.1" 429 123 "PRIVATE_REFERER" "TelegramBot (like TwitterBot) PRIVATE_AGENT"'
        report = observer.access_summary([line, line.replace('06:59:58', '01:59:58'), 'unrecognized PRIVATE_RAW'], now)
        self.assertEqual(report['groups'], [{'agentClass': 'telegram', 'routeClass': 'short_link', 'status': 429, 'count': 1}])
        self.assertEqual(report['parsedInWindow'], 1)
        self.assertEqual(report['outsideWindow'], 1)
        self.assertEqual(report['unparsedLines'], 1)
        encoded = json.dumps(report)
        for secret in [token, '198.51.100.44', 'PRIVATE_', '/s/', 'TelegramBot']:
            self.assertNotIn(secret, encoded)

    def test_route_boundaries_do_not_include_crm_or_arbitrary_media(self):
        self.assertEqual(observer.route('/api/dealers/fixture/media/12345678-1234-1234-1234-123456789abc?format=jpeg'), 'dealer_image')
        self.assertEqual(observer.route('/api/dealers/social-image/banner.jpg'), 'dealer_image')
        for path in ['/s/not-valid', '/api/crm/dealers/fixture/media/x', '/api/dealers/fixture/media/not-valid', '/login']:
            self.assertEqual(observer.route(path), 'other')
        self.assertEqual(observer.agent('TelegramBot (like TwitterBot)'), 'telegram')
        self.assertEqual(observer.agent('MAX synthetic'), 'max_label')

    def test_error_aggregation_drops_addresses_targets_and_error_details(self):
        now = datetime(2026, 12, 2, 7, tzinfo=timezone.utc)
        lines = [
            '2026/12/02 06:59:58 [error] limiting requests, client: 198.51.100.44, request: "GET /s/AAAAAAAAAAAAAAAA HTTP/1.1", PRIVATE_VALUE',
            '2026/12/02 01:00:00 [error] upstream timed out PRIVATE_OLD',
            'unrecognized PRIVATE_UNKNOWN',
        ]
        # Nginx writes error stamps in the server timezone; this fixture is UTC.
        old = os.environ.get('TZ')
        os.environ['TZ'] = 'UTC'
        import time
        time.tzset()
        try:
            result = observer.error_summary(lines, now)
        finally:
            if old is None:
                os.environ.pop('TZ', None)
            else:
                os.environ['TZ'] = old
            time.tzset()
        self.assertEqual(result['linesInWindow'], 1)
        self.assertEqual(result['categories']['limiting requests'], 1)
        self.assertEqual(result['publicRouteCategories']['limiting requests'], 1)
        self.assertNotIn('PRIVATE_', json.dumps(result))
        self.assertNotIn('198.51.100.44', json.dumps(result))

    def test_config_reports_known_policy_values_without_raw_config(self):
        raw = b'''# PRIVATE_COMMENT
map $http_user_agent $ac_catalog_robot { default 0; ~*(TelegramBot|TwitterBot) 0; ~*(bot|crawler) 1; }
map $http_user_agent $ac_social_preview_budget { default ""; ~*(TelegramBot|TwitterBot) $binary_remote_addr; }
limit_req_zone $ac_social_preview_budget zone=avtocena_social_previews:1m rate=60r/m;
server {
 server_name avtocena.com www.avtocena.com;
 access_log off;
 limit_req zone=avtocena_social_previews burst=12 nodelay;
 limit_conn avtocena_social_connections 4;
 limit_req_status 429;
 proxy_buffering on;
 proxy_cache off;
 proxy_cache_valid 200 1m;
 proxy_read_timeout 120s;
 proxy_set_header Authorization PRIVATE_SECRET;
}
'''
        result = observer.config_summary(raw)
        self.assertTrue(result['telegramInSocialMap'])
        self.assertTrue(result['telegramExcludedFromCatalogRobotMap'])
        self.assertTrue(result['socialKeyUsesConnectionAddress'])
        self.assertEqual(result['socialRate'], '60r/m')
        self.assertEqual(result['socialConnectionLimit'], 4)
        self.assertEqual(result['socialBurst'], 12)
        self.assertEqual(result['proxyCacheValidity'], ['200 1m'])
        self.assertTrue(result['someAccessLogOff'])
        self.assertFalse(result['someAccessLogEnabled'])
        self.assertFalse(result['runningWorkerConfigurationIndependentlyProven'])
        self.assertNotIn('PRIVATE_', json.dumps(result))

    def test_log_read_is_byte_and_line_bounded_and_does_not_change_file(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'access.log'
            original = b'ignored-prefix\n' + b'record\n' * 100
            path.write_bytes(original)
            before = path.stat()
            with patch.object(observer, 'MAX_LOG_BYTES', 100), patch.object(observer, 'MAX_LOG_LINES', 5):
                lines, info = observer.bounded_tail(path)
            self.assertEqual(len(lines), 5)
            self.assertTrue(info['bounded'])
            self.assertLessEqual(info['sampledBytes'], 100)
            self.assertEqual(path.read_bytes(), original)
            self.assertEqual(path.stat().st_mtime_ns, before.st_mtime_ns)

    def test_log_read_rejects_symlinks_and_fifo_without_waiting(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / 'target'; target.write_text('PRIVATE_DATA')
            link = Path(folder) / 'link'; link.symlink_to(target)
            fifo = Path(folder) / 'fifo'; os.mkfifo(fifo)
            for path in [link, fifo, Path(folder) / 'missing']:
                lines, info = observer.bounded_tail(path)
                self.assertEqual(lines, [])
                self.assertFalse(info['available'])

    def test_config_command_is_fixed_and_overflow_is_terminated(self):
        native = subprocess.Popen
        seen = []
        def fixture_popen(argv, **kwargs):
            seen.append(argv)
            return native([sys.executable, '-c', 'import os;os.write(1,b"x"*100000);'], **kwargs)
        with patch.object(observer.subprocess, 'Popen', fixture_popen), patch.object(observer, 'MAX_CONFIG_BYTES', 1024):
            self.assertIsNone(observer.read_config())
        self.assertEqual(seen, [['/usr/sbin/nginx', '-T']])

if __name__ == '__main__':
    unittest.main()

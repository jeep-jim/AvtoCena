import importlib.util
import json
from pathlib import Path
import socket
import ssl
import subprocess
import sys
import unittest
from unittest.mock import MagicMock, patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('social_preview_tls', ROOT / 'scripts/diagnostics/social-preview-tls-readonly.py')
observer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(observer)


class SocialPreviewTlsReadonlyTests(unittest.TestCase):
    def test_dns_summary_omits_addresses_and_filters_private_networks(self):
        raw = json.dumps({'v4': [observer.EXPECTED_ORIGIN_V4, '127.0.0.1'], 'v6': ['::1']}).encode()
        with patch.object(observer, 'dns_stdout', return_value=(raw, None)):
            addresses, report = observer.read_dns()
        self.assertEqual(addresses, {'v4': [observer.EXPECTED_ORIGIN_V4], 'v6': []})
        self.assertEqual(report['ipv4Count'], 2)
        self.assertEqual(report['ipv6Count'], 1)
        self.assertEqual(report['nonPublicAddressesExcluded'], 2)
        self.assertFalse(report['ipv4MatchesKnownOrigin'])
        for address in [observer.EXPECTED_ORIGIN_V4, '127.0.0.1', '::1']:
            self.assertNotIn(address, json.dumps(report))

    def test_failed_or_malformed_dns_issues_no_connections(self):
        for raw in [b'{"errorNumber": -3}', b'PRIVATE_INVALID', b'{"v4": ["invalid"], "v6": []}', b'{"v4": ["::1"], "v6": []}']:
            with patch.object(observer, 'dns_stdout', return_value=(raw, None)), patch.object(observer, 'handshake') as contact:
                report = observer.observe()
                self.assertFalse(report['dns']['resolved'])
                self.assertEqual(report['tlsHandshakeAttempts'], 0)
                contact.assert_not_called()
                self.assertNotIn('PRIVATE_', json.dumps(report))

    def test_only_one_address_per_family_and_two_modes_are_contacted(self):
        addresses = {'v4': ['1.1.1.1', '8.8.8.8'], 'v6': ['2606:4700:4700::1111', '2001:4860:4860::8888']}
        with patch.object(observer, 'read_dns', return_value=(addresses, {'resolved': True})), patch.object(observer, 'handshake', return_value={'connected': False}) as contact:
            report = observer.observe()
        self.assertEqual(contact.call_count, 4)
        self.assertEqual([call.args for call in contact.call_args_list], [
            ('1.1.1.1', socket.AF_INET, 'default'), ('1.1.1.1', socket.AF_INET, 'TLS1.2'),
            ('2606:4700:4700::1111', socket.AF_INET6, 'default'), ('2606:4700:4700::1111', socket.AF_INET6, 'TLS1.2')])
        self.assertEqual(report['httpRequests'], 0)
        self.assertEqual(report['retries'], 0)
        self.assertFalse(report['actualTelegramBackendIdentityVerified'])

    def test_tls_uses_strict_chain_hostname_and_no_http(self):
        class Connection:
            def __enter__(self): return self
            def __exit__(self, *args): pass
            def getpeercert(self): return {'notBefore': 'Nov 1 00:00:00 2026 GMT', 'notAfter': 'Jan 1 00:00:00 2027 GMT'}
            def version(self): return 'TLSv1.2'
            def selected_alpn_protocol(self): return 'http/1.1'
        class Raw:
            def __init__(self): self.timeouts = []; self.destination = None
            def __enter__(self): return self
            def __exit__(self, *args): pass
            def settimeout(self, value): self.timeouts.append(value)
            def connect(self, value): self.destination = value
        class Context:
            check_hostname = False
            verify_mode = ssl.CERT_NONE
            def set_alpn_protocols(self, value): self.alpn = value
            def wrap_socket(self, raw, server_hostname):
                self.hostname = server_hostname
                return Connection()
        raw, context = Raw(), Context()
        with patch.object(observer.ssl, 'create_default_context', return_value=context), patch.object(observer.socket, 'socket', return_value=raw):
            report = observer.handshake('1.1.1.1', socket.AF_INET, 'TLS1.2')
        self.assertTrue(context.check_hostname)
        self.assertEqual(context.verify_mode, ssl.CERT_REQUIRED)
        self.assertEqual(context.hostname, 'avtocena.com')
        self.assertEqual(context.minimum_version, ssl.TLSVersion.TLSv1_2)
        self.assertEqual(context.maximum_version, ssl.TLSVersion.TLSv1_2)
        self.assertEqual(raw.destination, ('1.1.1.1', 443))
        self.assertTrue(all(0 < value <= 5 for value in raw.timeouts))
        self.assertTrue(report['certificateChainVerified'])
        self.assertTrue(report['hostnameVerified'])
        self.assertEqual(report['httpRequests'], 0)
        self.assertTrue(report['tcpConnected'])
        self.assertTrue(report['tlsStarted'])
        self.assertNotIn('failurePhase', report)

    def test_tcp_timeout_is_distinct_from_tls_timeout(self):
        for failure in ['tcp_connect', 'tls_handshake']:
            raw = MagicMock()
            raw.__enter__.return_value = raw
            context = MagicMock()
            if failure == 'tcp_connect':
                raw.connect.side_effect = TimeoutError('PRIVATE_ADDRESS')
            else:
                context.wrap_socket.side_effect = TimeoutError('PRIVATE_CERTIFICATE')
            with patch.object(observer.ssl, 'create_default_context', return_value=context), patch.object(observer.socket, 'socket', return_value=raw):
                report = observer.handshake('1.1.1.1', socket.AF_INET, 'default')
            self.assertFalse(report['connected'])
            self.assertEqual(report['failurePhase'], failure)
            self.assertEqual(report['errorClass'], 'timeout')
            self.assertEqual(report['tcpConnected'], failure == 'tls_handshake')
            self.assertEqual(report['tlsStarted'], failure == 'tls_handshake')
            self.assertIn('tcpConnectSeconds', report)
            self.assertEqual('tlsHandshakeSeconds' in report, failure == 'tls_handshake')
            self.assertNotIn('PRIVATE_', json.dumps(report))
            self.assertNotIn('1.1.1.1', json.dumps(report))

    def test_connection_errors_do_not_print_raw_exception_or_retry(self):
        with patch.object(observer.ssl, 'create_default_context', side_effect=OSError(101, 'PRIVATE_RAW_IP')) as contact:
            result = observer.handshake('1.1.1.1', socket.AF_INET, 'default')
        self.assertEqual(contact.call_count, 1)
        self.assertEqual(result['errorClass'], 'connection')
        self.assertEqual(result['errorNumber'], 101)
        self.assertNotIn('PRIVATE_', json.dumps(result))
        self.assertNotIn('1.1.1.1', json.dumps(result))

    def test_dns_process_has_fixed_target_and_byte_deadline_bounds(self):
        original = subprocess.Popen
        commands = []
        def process(command, **kwargs):
            commands.append(command)
            return original([sys.executable, '-I', '-B', '-c', "print('x' * 4097)"], **kwargs)
        with patch.object(observer.subprocess, 'Popen', side_effect=process):
            raw, error = observer.dns_stdout()
        self.assertIsNone(raw)
        self.assertEqual(error, 'byte_limit')
        self.assertEqual(commands, [['/usr/bin/python3', '-I', '-B', '-c', observer.DNS_CODE]])
        self.assertIn("socket.getaddrinfo('avtocena.com',443", observer.DNS_CODE)
        self.assertNotIn('getaddrinfo(sys.argv', observer.DNS_CODE)
        def slow(command, **kwargs):
            return original([sys.executable, '-I', '-B', '-c', 'import time;time.sleep(1)'], **kwargs)
        with patch.object(observer.subprocess, 'Popen', side_effect=slow), patch.object(observer, 'DNS_TIMEOUT_SECONDS', .05):
            raw, error = observer.dns_stdout()
        self.assertIsNone(raw)
        self.assertEqual(error, 'deadline')


if __name__ == '__main__':
    unittest.main()

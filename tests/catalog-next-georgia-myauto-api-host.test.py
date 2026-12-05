import hashlib
import importlib.util
import io
import json
from pathlib import Path
import unittest

file = Path(__file__).resolve().parents[1] / 'scripts/catalog-next/georgia-myauto-api-host.py'
spec = importlib.util.spec_from_file_location('myauto_api_host', file)
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)


class HostTests(unittest.TestCase):
    def test_fixed_diagnostic_get_retains_first_status_body_and_encoding_without_following_or_retrying(self):
        for status in (200, 301, 401, 403, 429, 503):
            with self.subTest(status=status):
                calls = []
                class Response:
                    length = 0
                    def getheader(self, name):
                        return {'content-type': 'application/json; charset=UTF-8', 'content-encoding': 'gzip'}.get(name)
                    def getheaders(self):
                        return [('Location', 'https://foreign.invalid/PRIVATE_NEXT'), ('Set-Cookie', 'PRIVATE_COOKIE')]
                    def read(self, maximum): return bytes([31, 139, 8, 0, 255, 10])
                Response.status = status
                class Connection:
                    def __init__(self, hostname, port, timeout): calls.append((hostname, port, timeout))
                    def request(self, method, target, headers): calls.append((method, target, headers))
                    def getresponse(self): return Response()
                    def close(self): calls.append('closed')
                meta, body = host.observe_source('myauto_georgia_list', Connection)
                self.assertEqual(calls[0], ('api2.myauto.ge', 443, 25))
                self.assertEqual(calls[1], ('GET', '/en/products?TypeID=0&ForRent=0&Mans=&ProdYearFrom=2015&CurrencyID=3&MileageType=1&Page=1', host.HEADERS))
                self.assertEqual(len(calls), 3)
                self.assertEqual(meta['httpStatus'], status)
                self.assertEqual(meta['contentType'], 'application/json')
                self.assertEqual(meta['contentEncoding'], 'gzip')
                self.assertEqual(meta['locations'], ['https://foreign.invalid/PRIVATE_NEXT'])
                self.assertEqual(body, bytes([31, 139, 8, 0, 255, 10]))
                self.assertEqual(meta['bodySha256'], hashlib.sha256(body).hexdigest())
                self.assertNotIn('PRIVATE_COOKIE', json.dumps(meta))
                self.assertFalse({'authorization', 'cookie'} & {name.lower() for name in calls[1][2]})

    def test_one_attempt_only_including_failures_and_no_caller_url_or_other_source_capability(self):
        commands = [
            {'id': 1, 'method': 'observe', 'params': {'sourceId': 'autopapa_georgia_open'}},
            {'id': 2, 'method': 'observe', 'params': {'sourceId': 'myauto_georgia_list', 'url': 'https://foreign.invalid'}},
            {'id': 3, 'method': 'observe', 'params': {'sourceId': 'myauto_georgia_list'}},
            {'id': 4, 'method': 'observe', 'params': {'sourceId': 'myauto_georgia_list'}},
            {'id': 5, 'method': 'close', 'params': {}},
        ]
        calls = []
        def failure(source):
            calls.append(source)
            raise host.ObservationError('georgia_myauto_api_host_request_failed')
        output = io.BytesIO()
        status = host.serve(io.BytesIO(b''.join((json.dumps(c)+'\n').encode() for c in commands)), output, failure)
        self.assertEqual(status, 0)
        rows = [json.loads(line) for line in output.getvalue().splitlines()]
        self.assertEqual(rows[0], {'version': 1, 'kind': 'georgia-myauto-api-host-ready-v1'})
        self.assertEqual(calls, ['myauto_georgia_list'])
        self.assertEqual(rows[-1]['result'], {'closed': True, 'attemptedSources': ['myauto_georgia_list']})
        self.assertIn('already_attempted', rows[-2]['error'])

    def test_empty_http_body_is_a_real_zero_byte_frame_without_source_decoding(self):
        class Response:
            status = 200
            length = 0
            def getheader(self, name): return None
            def getheaders(self): return []
            def read(self, maximum): return b''
        class Connection:
            def __init__(self, *args, **kwargs): pass
            def request(self, *args, **kwargs): pass
            def getresponse(self): return Response()
            def close(self): pass
        metadata, body = host.observe_source('myauto_georgia_list', Connection)
        self.assertEqual(body, b'')
        self.assertEqual(metadata['bodyBytes'], 0)
        self.assertEqual(metadata['bodySha256'], hashlib.sha256(b'').hexdigest())
        self.assertEqual(metadata['contentEncoding'], 'missing')

    def test_unverified_targets_and_transport_errors_cannot_expose_exception_or_credential_text(self):
        class Connection:
            def __init__(self, *args, **kwargs): raise RuntimeError('PRIVATE_ADDRESS_TOKEN')
        with self.assertRaisesRegex(host.ObservationError, '^georgia_myauto_api_host_request_failed$'):
            host.observe_source('myauto_georgia_list', Connection)
        with self.assertRaisesRegex(host.ObservationError, '_source$'):
            host.observe_source('https://foreign.invalid', Connection)
        self.assertEqual(set(host.SOURCES), {'myauto_georgia_list'})


if __name__ == '__main__':
    unittest.main()

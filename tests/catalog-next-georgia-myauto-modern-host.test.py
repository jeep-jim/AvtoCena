import hashlib
import importlib.util
import io
import json
from pathlib import Path
import unittest

file = Path(__file__).resolve().parents[1] / 'scripts/catalog-next/georgia-myauto-modern-host.py'
spec = importlib.util.spec_from_file_location('myauto_modern_host', file)
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)


class HostTests(unittest.TestCase):
    def test_four_exact_ordinary_gets_with_verified_tls_and_no_redirect_cookie_or_retry(self):
        calls = []
        class Response:
            status = 302
            length = 0
            def getheader(self, name): return 'text/html; charset=UTF-8' if name == 'content-type' else None
            def getheaders(self): return [('Location', 'https://evil.invalid/login?private=VALUE'), ('Set-Cookie', 'PRIVATE_COOKIE')]
            def read(self, maximum): return b'PRIVATE_RESPONSE'
        class Connection:
            def __init__(self, hostname, port, timeout): calls.append((hostname, port, timeout))
            def request(self, method, target, headers): calls.append((method, target, headers))
            def getresponse(self): return Response()
            def close(self): calls.append('closed')
        for index, (resource_id, target) in enumerate(host.RESOURCES.items()):
            meta, body = host.observe_resource(resource_id, Connection)
            self.assertEqual(calls[index * 3], ('myauto.ge', 443, 25))
            self.assertEqual(calls[index * 3 + 1], ('GET', target, host.HEADERS))
            self.assertEqual(meta['resourceSequence'], index + 1)
            self.assertEqual(meta['requestUrl'], 'https://myauto.ge' + target)
            self.assertEqual(meta['sourceId'], 'myauto_georgia_list')
            self.assertEqual(meta['bodySha256'], hashlib.sha256(body).hexdigest())
            self.assertEqual(meta['locations'], ['https://evil.invalid/login?private=VALUE'])
            self.assertNotIn('PRIVATE_COOKIE', json.dumps(meta))
        self.assertEqual(len(calls), 12)
        self.assertEqual(host.HEADERS['accept-encoding'], 'identity')

    def test_protocol_allows_each_resource_in_order_once_including_failed_attempts(self):
        commands = [
            {'id': 1, 'method': 'observe', 'params': {'resourceId': 'main-script'}},
            {'id': 2, 'method': 'observe', 'params': {'resourceId': 'search-document', 'url': 'https://evil.invalid'}},
            {'id': 3, 'method': 'observe', 'params': {'resourceId': 'search-document'}},
            {'id': 4, 'method': 'observe', 'params': {'resourceId': 'search-document'}},
            {'id': 5, 'method': 'observe', 'params': {'resourceId': 'runtime-script'}},
            {'id': 6, 'method': 'observe', 'params': {'resourceId': 'vendor-script'}},
            {'id': 7, 'method': 'observe', 'params': {'resourceId': 'main-script'}},
            {'id': 8, 'method': 'observe', 'params': {'resourceId': 'main-script'}},
            {'id': 9, 'method': 'close', 'params': {}},
        ]
        calls = []
        def failure(resource):
            calls.append(resource)
            raise host.ObservationError('georgia_myauto_modern_host_request_failed')
        output = io.BytesIO()
        self.assertEqual(host.serve(io.BytesIO(b''.join((json.dumps(c)+'\n').encode() for c in commands)), output, failure), 0)
        rows = [json.loads(line) for line in output.getvalue().splitlines()]
        self.assertEqual(calls, list(host.RESOURCES))
        self.assertEqual(rows[-1]['result'], {'closed': True, 'attemptedResources': list(host.RESOURCES)})
        self.assertIn('resource_order', rows[1]['error'])
        self.assertIn('already_attempted', rows[-2]['error'])

    def test_body_overflow_incomplete_http_and_private_exception_text_fail_without_success_framing(self):
        class Response:
            status = 200
            length = 0
            def getheader(self, name): return None
            def getheaders(self): return []
            def read(self, maximum): return b'x' * maximum
        class Connection:
            def __init__(self, *args, **kwargs): pass
            def request(self, *args, **kwargs): pass
            def getresponse(self): return Response()
            def close(self): pass
        old = host.MAX_BODY
        try:
            host.MAX_BODY = 16
            with self.assertRaisesRegex(host.ObservationError, '_response_size$'):
                host.observe_resource('search-document', Connection)
            Response.read = lambda self, maximum: b'partial'
            Response.length = 100
            with self.assertRaisesRegex(host.ObservationError, '_response_incomplete$'):
                host.observe_resource('search-document', Connection)
        finally:
            host.MAX_BODY = old
        class Broken:
            def __init__(self, *args, **kwargs): raise RuntimeError('PRIVATE_ADDRESS_TOKEN')
        with self.assertRaisesRegex(host.ObservationError, '^georgia_myauto_modern_host_request_failed$'):
            host.observe_resource('search-document', Broken)
        with self.assertRaisesRegex(host.ObservationError, '_source$'):
            host.observe_resource('https://myauto.ge/api/products', Broken)

    def test_python_resource_scope_matches_actual_javascript_literal_scope(self):
        text = (file.parent / 'georgia-myauto-modern-scope.mjs').read_text()
        for resource_id, target in host.RESOURCES.items():
            self.assertIn("resourceId:'" + resource_id + "'", text)
            self.assertIn("url:'https://myauto.ge" + target + "'", text)
        self.assertEqual(len(host.RESOURCES), 4)
        self.assertIn('yearFrom=2015', host.RESOURCES['search-document'])
        self.assertNotIn('year_from', host.RESOURCES['search-document'])


if __name__ == '__main__':
    unittest.main()

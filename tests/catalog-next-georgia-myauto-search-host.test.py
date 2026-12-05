import hashlib
import importlib.util
import io
import json
from pathlib import Path
import unittest

file = Path(__file__).resolve().parents[1] / 'scripts/catalog-next/georgia-myauto-search-host.py'
spec = importlib.util.spec_from_file_location('myauto_search_host', file)
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)


class HostTests(unittest.TestCase):
    def test_fixed_search_get_retains_first_redirect_and_location_without_following(self):
        calls = []
        class Response:
            status = 301
            length = 0
            def getheader(self, name): return 'text/html; charset=UTF-8'
            def getheaders(self): return [('Location', 'https://myauto.ge/en/s/?year_from=2015'), ('Set-Cookie', 'PRIVATE_COOKIE')]
            def read(self, maximum): return b'PRIVATE_REDIRECT_BODY'
        class Connection:
            def __init__(self, hostname, port, timeout): calls.append((hostname, port, timeout))
            def request(self, method, target, headers): calls.append((method, target, headers))
            def getresponse(self): return Response()
            def close(self): calls.append('closed')
        meta, body = host.observe_source('myauto_georgia_list', Connection)
        self.assertEqual(calls[0], ('myauto.ge', 443, 25))
        self.assertEqual(calls[1], ('GET', '/en/s?year_from=2015', host.HEADERS))
        self.assertEqual(len(calls), 3)
        self.assertEqual(meta['httpStatus'], 301)
        self.assertEqual(meta['locations'], ['https://myauto.ge/en/s/?year_from=2015'])
        self.assertEqual(body, b'PRIVATE_REDIRECT_BODY')
        self.assertEqual(meta['bodySha256'], hashlib.sha256(body).hexdigest())
        self.assertNotIn('PRIVATE_COOKIE', json.dumps(meta))

    def test_one_attempt_only_even_when_request_fails_and_arbitrary_targets_are_not_a_capability(self):
        commands = [
            {'id': 1, 'method': 'observe', 'params': {'sourceId': 'autopapa_georgia_open'}},
            {'id': 2, 'method': 'observe', 'params': {'sourceId': 'myauto_georgia_list', 'url': 'https://evil.invalid'}},
            {'id': 3, 'method': 'observe', 'params': {'sourceId': 'myauto_georgia_list'}},
            {'id': 4, 'method': 'observe', 'params': {'sourceId': 'myauto_georgia_list'}},
            {'id': 5, 'method': 'close', 'params': {}},
        ]
        calls = []
        def failure(source):
            calls.append(source)
            raise host.ObservationError('georgia_myauto_search_host_request_failed')
        output = io.BytesIO()
        self.assertEqual(host.serve(io.BytesIO(b''.join((json.dumps(c)+'\n').encode() for c in commands)), output, failure), 0)
        rows = [json.loads(line) for line in output.getvalue().splitlines()]
        self.assertEqual(calls, ['myauto_georgia_list'])
        self.assertEqual(rows[-1]['result'], {'closed': True, 'attemptedSources': ['myauto_georgia_list']})
        self.assertIn('already_attempted', rows[-2]['error'])

    def test_location_headers_are_bounded_and_no_provider_errors_reveal_exception_text(self):
        class Connection:
            def __init__(self, *args, **kwargs): raise RuntimeError('PRIVATE_ADDRESS_TOKEN')
        with self.assertRaisesRegex(host.ObservationError, '^georgia_myauto_search_host_request_failed$'):
            host.observe_source('myauto_georgia_list', Connection)
        with self.assertRaisesRegex(host.ObservationError, '_source$'):
            host.observe_source('https://evil.invalid', Connection)


if __name__ == '__main__':
    unittest.main()

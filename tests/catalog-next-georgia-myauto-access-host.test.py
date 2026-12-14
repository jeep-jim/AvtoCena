import copy
import gzip
import hashlib
import http.client
import importlib.util
import io
import json
import pathlib
import socket
import unittest
from unittest.mock import patch

ROOT = pathlib.Path(__file__).resolve().parents[1]


def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts/catalog-next" / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


host = load("myauto_access", "georgia-myauto-access-host.py")
historical = load("myauto_once", "georgia-myauto-api-host.py")


def body(page=1):
    return json.dumps({"statusCode": 1, "statusMessage": "statusSuccess",
                      "data": {"items": [{"title": "PRIVATE_TITLE", "phone": "PRIVATE_PHONE"}, {"url": "https://private.invalid/PRIVATE_TOKEN"}],
                               "meta": {"current_page": page, "per_page": 2, "last_page": 6, "total": 12}},
                      "next_url": "https://untrusted.invalid/PRIVATE_NEXT"}).encode()


class Connection:
    def __init__(self, raw=None, status=200, mime="application/json", encoding="identity", failure=None, remaining=0):
        self.raw = body() if raw is None else raw
        self.status, self.mime, self.encoding, self.failure, self.length = status, mime, encoding, failure, remaining
        self.requests, self.read_limits, self.closed = [], [], False

    def request(self, method, target, headers):
        self.requests.append((method, target, headers))
        if self.failure:
            raise self.failure

    def getresponse(self):
        return self

    def getheader(self, name):
        if name == "content-type":
            return self.mime
        if name == "content-encoding":
            return self.encoding
        raise AssertionError("unexpected header")

    def read(self, limit):
        self.read_limits.append(limit)
        return self.raw

    def close(self):
        self.closed = True


class AccessTest(unittest.TestCase):
    def observe(self, page=1, **options):
        connection = Connection(**options)
        targets = []

        def factory(hostname, port, timeout):
            targets.append((hostname, port, timeout))
            return connection

        observed = host.observe(page, connection_factory=factory)
        self.assertEqual(targets, [("api2.myauto.ge", 443, 25)])
        self.assertEqual(len(connection.requests), 1)
        self.assertEqual(connection.requests[0], ("GET", host.TARGET + str(page), historical.HEADERS))
        self.assertTrue(connection.closed)
        self.assertNotRegex(json.dumps(observed), r"PRIVATE_|untrusted\.invalid|private\.invalid")
        self.assertEqual(observed["page"], page)
        self.assertLessEqual(observed["startedAt"], observed["observedAt"])
        return observed, connection

    def test_same_official_endpoint_and_headers_with_numeric_metadata_only(self):
        self.assertEqual((host.HOST, host.TARGET + "1"), historical.SOURCES["myauto_georgia_list"])
        for page in (1, 6):
            raw = body(page)
            observed, connection = self.observe(page, raw=raw)
            self.assertEqual(observed["outcome"], "listing_response")
            self.assertEqual(observed["listing"], {"rows": 2, "total": 12, "perPage": 2, "currentPage": page, "lastPage": 6})
            self.assertEqual(observed["bodySha256"], hashlib.sha256(raw).hexdigest())
            self.assertEqual(observed["bodyBytes"], len(raw))
            self.assertEqual(connection.read_limits, [host.MAX_BODY + 1])

    def test_denial_redirect_and_error_each_consume_one_request_without_following(self):
        for status, outcome in ((401, "unauthorized"), (403, "forbidden"), (429, "rate_limited"),
                                (302, "redirect_not_followed"), (503, "http_not_successful")):
            observed, _ = self.observe(raw=b"PRIVATE_AUTH_TEXT", status=status)
            self.assertEqual(observed["httpStatus"], status)
            self.assertEqual(observed["outcome"], outcome)
            self.assertIsNone(observed["listing"])

    def test_http_200_does_not_alone_establish_a_listing(self):
        good = json.loads(body())
        bad_page = copy.deepcopy(good)
        bad_page["data"]["meta"]["current_page"] = 6
        bad_count = copy.deepcopy(good)
        bad_count["data"]["items"].pop()
        false_status = copy.deepcopy(good)
        false_status["statusCode"] = True
        for raw in (b"PRIVATE_LOGIN_HTML", b'{"statusCode":0,"statusMessage":"PRIVATE_AUTH"}',
                    json.dumps(bad_page).encode(), json.dumps(bad_count).encode(), json.dumps(false_status).encode()):
            observed, _ = self.observe(raw=raw)
            self.assertEqual(observed["outcome"], "unexpected_response")
            self.assertIsNone(observed["listing"])

    def test_gzip_is_bounded_and_no_other_encoding_is_claimed_as_verified(self):
        observed, _ = self.observe(raw=gzip.compress(body()), encoding="gzip")
        self.assertEqual(observed["outcome"], "listing_response")
        for raw, encoding in ((b"PRIVATE_BAD_GZIP", "gzip"), (body(), "br"), (body(), "PRIVATE_ENCODING")):
            observed, _ = self.observe(raw=raw, encoding=encoding)
            self.assertEqual(observed["outcome"], "unexpected_response")
        with patch.object(host, "MAX_BODY", 256):
            observed, _ = self.observe(raw=gzip.compress(b" " * 257), encoding="gzip")
            self.assertEqual(observed["outcome"], "unexpected_response")

    def test_transport_failure_timeout_and_incomplete_body_are_finite_and_not_retried(self):
        for failure, outcome in ((TimeoutError("PRIVATE_TIMEOUT"), "request_timeout"),
                                 (OSError("PRIVATE_TRANSPORT"), "transport_error"),
                                 (http.client.IncompleteRead(b"PRIVATE_PARTIAL"), "response_incomplete")):
            observed, _ = self.observe(failure=failure)
            self.assertEqual(observed["outcome"], outcome)
            self.assertFalse(observed["bodyComplete"])
            self.assertIsNone(observed["bodySha256"])
        observed, _ = self.observe(remaining=1)
        self.assertEqual(observed["outcome"], "response_incomplete")
        with patch.object(host, "MAX_BODY", 10):
            observed, _ = self.observe(raw=b"x" * 11)
            self.assertEqual(observed["outcome"], "response_too_large")

    def test_only_fixed_pages_are_admitted_and_the_program_has_no_host_mutation(self):
        for page in (0, 2, 5, 7, "1", "6", True, "https://private.invalid"):
            with self.assertRaisesRegex(ValueError, "myauto_access_page"):
                host.observe(page, connection_factory=lambda *_a, **_k: self.fail("must not connect"))
        with patch.object(host, "observe", return_value={"synthetic": True}) as observe, patch.object(host.sys, "stdout", io.StringIO()) as output:
            self.assertEqual(host.host_main(6), 0)
            self.assertEqual(json.loads(output.getvalue()), {"synthetic": True})
            observe.assert_called_once_with(6)


if __name__ == "__main__":
    with patch.object(socket, "create_connection", side_effect=AssertionError("external network forbidden")):
        unittest.main()

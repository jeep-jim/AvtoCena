import hashlib
import io
import json
from pathlib import Path
import runpy
import unittest

V = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/catalog-next/georgia-autopapa-source-host.py"))


def metadata(page, body=b"PRIVATE_RAW\x00\xff\n", status=200):
    return {"sourceId": "autopapa_georgia_open", "pageNumber": page,
        "requestUrl": "https://autopapa.ge" + V["QUERY_PREFIX"] + str(page), "httpStatus": status, "contentType": "text/html",
        "bodyBytes": len(body), "bodySha256": hashlib.sha256(body).hexdigest()}


def params(page, previous=None):
    return {"pageNumber": page, "previousBodySha256": previous["bodySha256"] if previous else None,
        "previousMetadataSha256": hashlib.sha256((json.dumps(previous, separators=(",", ":")) + "\n").encode("ascii")).hexdigest() if previous else None}


def command(index, method, value):
    return (json.dumps({"id": index, "method": method, "params": value}) + "\n").encode()


def decode(data):
    stream, values = io.BytesIO(data), []
    while True:
        line = stream.readline()
        if not line:
            return values
        row = json.loads(line)
        body = stream.read(row.get("result", {}).get("bodyBytes", 0))
        values.append((row, body))


class Tests(unittest.TestCase):
    def test_fixed_existing2015_query_headers_and_exact_body(self):
        calls = []
        body = b"PRIVATE_RAW\x00\xff\n"

        class Response:
            status = 403
            length = 0

            def getheader(self, name):
                return "text/html; charset=UTF-8"

            def read(self, maximum):
                self.maximum = maximum
                return body

        class Connection:
            def __init__(self, host, port, timeout):
                calls.append((host, port, timeout))

            def request(self, method, target, headers):
                calls.append((method, target, headers))

            def getresponse(self):
                return Response()

            def close(self):
                calls.append("close")

        row, raw = V["request_page"](1, Connection)
        self.assertEqual(raw, body)
        self.assertEqual(row, metadata(1, body, 403))
        self.assertEqual(calls, [("autopapa.ge", 443, 25), ("GET", V["QUERY_PREFIX"] + "1", V["HEADERS"]), "close"])

    def test1515_sequential_pages_have_no_pagequota_and_are_digest_bound(self):
        commands, previous = [], None
        for page in range(1, 1516):
            commands.append(command(page, "getPage", params(page, previous)))
            previous = metadata(page)
        commands.append(command(1516, "close", {}))
        calls, output = [], io.BytesIO()

        def request(page):
            calls.append(page)
            return metadata(page), b"PRIVATE_RAW\x00\xff\n"

        self.assertEqual(V["serve"](io.BytesIO(b"".join(commands)), output, request), 0)
        self.assertEqual(calls, list(range(1, 1516)))
        rows = decode(output.getvalue())
        self.assertTrue(all(body == b"PRIVATE_RAW\x00\xff\n" for _, body in rows[1:-1]))
        self.assertEqual(rows[-1][0]["result"], {"closed": True, "attemptedPages": 1515})

    def test_gaps_repeat_foreign_url_and_changed_previous_digest_never_issue_get(self):
        first = metadata(1)
        for value in [params(3, first), params(1, first), {**params(2, first), "url": "https://evil.invalid"},
            {**params(2, first), "previousMetadataSha256": "0" * 64}]:
            calls, output = [], io.BytesIO()

            def request(page):
                calls.append(page)
                return metadata(page), b"PRIVATE_RAW\x00\xff\n"

            V["serve"](io.BytesIO(command(1, "getPage", params(1)) + command(2, "getPage", value) + command(3, "close", {})), output, request)
            self.assertEqual(calls, [1])
            self.assertFalse(decode(output.getvalue())[2][0]["ok"])

    def test_redirect_refusal_and_uncertain_failure_consume_attempt_and_stop_all_later_source_requests(self):
        for status in [301, 403, 429, None]:
            calls, output = [], io.BytesIO()

            def request(page):
                calls.append(page)
                if status is None:
                    raise V["SourceError"]("georgia_autopapa_host_request_failed")
                return metadata(page, status=status), b"PRIVATE_RAW\x00\xff\n"

            V["serve"](io.BytesIO(command(1, "getPage", params(1)) + command(2, "getPage", params(2, metadata(1, status=status or 200)))
                + command(3, "close", {})), output, request)
            self.assertEqual(calls, [1])
            self.assertFalse(decode(output.getvalue())[2][0]["ok"])


if __name__ == "__main__":
    unittest.main()

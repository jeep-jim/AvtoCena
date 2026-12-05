import hashlib
import io
import json
from pathlib import Path
import runpy
import unittest

V = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/catalog-next/georgia-autopapa-provider-host.py"))
BODY = b"PRIVATE_RAW\x00\xff\n"


def metadata(page, attempt, sequence, status=200, body=BODY):
    return {"sourceId": "autopapa_georgia_open", "pageNumber": page, "attemptNumber": attempt, "requestSequence": sequence,
        "requestUrl": "https://autopapa.ge" + V["QUERY_PREFIX"] + str(page), "httpStatus": status, "contentType": "text/html",
        "bodyBytes": len(body), "bodySha256": hashlib.sha256(body).hexdigest()}


def params(page, attempt=1, sequence=1, previous=None):
    return {"pageNumber": page, "attemptNumber": attempt, "requestSequence": sequence,
        "previousBodySha256": previous["bodySha256"] if previous else None,
        "previousMetadataSha256": hashlib.sha256(V["encoded"](previous)).hexdigest() if previous else None}


def command(index, method, value):
    return V["encoded"]({"id": index, "method": method, "params": value})


def decode(data):
    stream, values = io.BytesIO(data), []
    while True:
        line = stream.readline()
        if not line:
            return values
        row = json.loads(line)
        body = stream.read(row.get("result", {}).get("bodyBytes", 0))
        values.append((row, body))


class TimedCommands:
    def __init__(self, entries):
        self.entries = iter(entries)
        self.now = 0

    def readline(self, _maximum):
        try:
            self.now, value = next(self.entries)
            return value
        except StopIteration:
            return b""


class Tests(unittest.TestCase):
    def test_fixed2015_get_returns_raw_error_bytes_without_follow_decode_cookie_or_auth(self):
        calls = []

        class Response:
            status = 503
            length = 0

            def getheader(self, name):
                return "text/html; charset=UTF-8"

            def read(self, maximum):
                self.maximum = maximum
                return BODY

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
        expected = metadata(1, 1, 1, 503)
        del expected["attemptNumber"], expected["requestSequence"]
        self.assertEqual(raw, BODY)
        self.assertEqual(row, expected)
        self.assertEqual(calls, [("autopapa.ge", 443, 25), ("GET", V["QUERY_PREFIX"] + "1", V["HEADERS"]), "close"])

    def test_503_504_200_retries_same_page_after_30_90_seconds_then_advances_once(self):
        statuses = [503, 504, 200, 200]
        values = [metadata(1, 1, 1, 503), metadata(1, 2, 2, 504), metadata(1, 3, 3), metadata(2, 1, 4)]
        rows = [(0, command(1, "getPage", params(1))), (30, command(2, "getPage", params(1, 2, 2, values[0]))),
            (120, command(3, "getPage", params(1, 3, 3, values[1]))), (121, command(4, "getPage", params(2, 1, 4, values[2]))),
            (122, command(5, "close", {}))]
        source, output, calls = TimedCommands(rows), io.BytesIO(), []

        def request(page):
            calls.append(page)
            return metadata(page, 1, 1, statuses[len(calls) - 1]), BODY

        self.assertEqual(V["serve"](source, output, request, lambda: source.now), 0)
        self.assertEqual(calls, [1, 1, 1, 2])
        result = decode(output.getvalue())
        self.assertEqual([row["result"] for row, _ in result[1:-1]], values)
        self.assertTrue(all(body == BODY for _, body in result[1:-1]))
        self.assertEqual(result[-1][0]["result"], {"closed": True, "attemptedRequests": 4})

    def test_early_retry_wrong_attempt_wrong_page_or_bad_digest_cannot_issue_second_get(self):
        first = metadata(1, 1, 1, 503)
        for time_at, value in [(29.99, params(1, 2, 2, first)), (30, params(1, 3, 2, first)), (30, params(2, 1, 2, first)),
            (30, {**params(1, 2, 2, first), "previousMetadataSha256": "0" * 64}),
            (30, {**params(1, 2, 2, first), "url": "https://evil.invalid"})]:
            source = TimedCommands([(0, command(1, "getPage", params(1))), (time_at, command(2, "getPage", value)), (31, command(3, "close", {}))])
            output, calls = io.BytesIO(), []

            def request(page):
                calls.append(page)
                return first, BODY

            V["serve"](source, output, request, lambda: source.now)
            self.assertEqual(calls, [1])
            self.assertFalse(decode(output.getvalue())[2][0]["ok"])

    def test_502_third_attempt_exhausts_and_does_not_allow_a_fourth_attempt(self):
        first, second, third = metadata(1, 1, 1, 502), metadata(1, 2, 2, 502), metadata(1, 3, 3, 502)
        source = TimedCommands([(0, command(1, "getPage", params(1))), (30, command(2, "getPage", params(1, 2, 2, first))),
            (120, command(3, "getPage", params(1, 3, 3, second))), (500, command(4, "getPage", params(1, 4, 4, third))),
            (501, command(5, "close", {}))])
        output, calls = io.BytesIO(), []

        def request(page):
            calls.append(page)
            return first, BODY

        V["serve"](source, output, request, lambda: source.now)
        self.assertEqual(calls, [1, 1, 1])
        self.assertFalse(decode(output.getvalue())[4][0]["ok"])
        self.assertEqual(decode(output.getvalue())[-1][0]["result"]["attemptedRequests"], 3)

    def test_refusal_redirect_and_uncertain_transport_failure_are_terminal(self):
        for status in [301, 403, 429, 500, None]:
            first = metadata(1, 1, 1, status or 200)
            source = TimedCommands([(0, command(1, "getPage", params(1))), (500, command(2, "getPage", params(1, 2, 2, first))),
                (501, command(3, "close", {}))])
            output, calls = io.BytesIO(), []

            def request(page):
                calls.append(page)
                if status is None:
                    raise V["SourceError"]("georgia_autopapa_provider_host_request_failed")
                return first, BODY

            V["serve"](source, output, request, lambda: source.now)
            self.assertEqual(calls, [1])
            self.assertFalse(decode(output.getvalue())[2][0]["ok"])

    def test1501_successful_pages_have_no_capture_quota(self):
        commands, previous = [], None
        for page in range(1, 1502):
            commands.append(command(page, "getPage", params(page, 1, page, previous)))
            previous = metadata(page, 1, page)
        commands.append(command(1502, "close", {}))
        calls, output = [], io.BytesIO()

        def request(page):
            calls.append(page)
            return metadata(page, 1, page), BODY

        self.assertEqual(V["serve"](io.BytesIO(b"".join(commands)), output, request, lambda: 0), 0)
        self.assertEqual(calls, list(range(1, 1502)))
        self.assertEqual(decode(output.getvalue())[-1][0]["result"], {"closed": True, "attemptedRequests": 1501})


if __name__ == "__main__":
    unittest.main()

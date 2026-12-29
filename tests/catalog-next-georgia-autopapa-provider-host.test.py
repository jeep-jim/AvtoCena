import hashlib
import http.client
import io
import json
from pathlib import Path
import runpy
import socket
import ssl
import subprocess
import sys
import unittest
from unittest.mock import call, patch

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

    def test_host_queue_get_has_one_longer_bounded_deadline_and_no_hidden_retry(self):
        calls = []

        class SlowConnection:
            def __init__(self, host, port, timeout):
                calls.append((host, port, timeout))

            def request(self, method, target, headers):
                calls.append((method, target, headers))

            def getresponse(self):
                raise TimeoutError("private test message")

            def close(self):
                calls.append("close")

        timer = V["signal"].ITIMER_REAL
        with patch.object(V["signal"], "setitimer") as alarm:
            with self.assertRaisesRegex(V["SourceError"], "^georgia_autopapa_provider_host_request_timeout$"):
                V["request_page"](1300, SlowConnection, retry_profile=V["QUEUE_RETRY_PROFILE"])
            self.assertEqual(alarm.call_args_list, [call(timer, 75), call(timer, 0)])
        self.assertEqual(calls, [("autopapa.ge", 443, 75), ("GET", V["QUERY_PREFIX"] + "1300", V["HEADERS"]), "close"])

    def test_host_get_exposes_only_safe_transport_codes_and_closes_without_retry(self):
        cases = (
            (socket.gaierror("private DNS detail"), "request_dns"),
            (ssl.SSLError("private TLS detail"), "request_tls"),
            (http.client.RemoteDisconnected("private HTTP detail"), "request_closed"),
            (ConnectionResetError("private socket detail"), "request_reset"),
            (http.client.IncompleteRead(b"private body", 10), "response_incomplete"),
            (RuntimeError("private implementation detail"), "request_failed"),
        )
        for failure, code in cases:
            with self.subTest(code=code):
                calls = []

                class Connection:
                    def __init__(self, host, port, timeout):
                        calls.append("open")

                    def request(self, method, target, headers):
                        calls.append(method)

                    def getresponse(self):
                        raise failure

                    def close(self):
                        calls.append("close")

                with self.assertRaisesRegex(V["SourceError"], f"^georgia_autopapa_provider_host_{code}$"):
                    V["request_page"](1, Connection)
                self.assertEqual(calls, ["open", "GET", "close"])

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

    def queue_fixture(self):
        # One explicit isolated literal substitution; the actual private error
        # body and production policy bytes are neither read nor changed.
        body = b"EXPLICIT OFFLINE PYTHON QUEUE FIXTURE".ljust(189, b".")
        filename = Path(__file__).resolve().parents[1] / "scripts/catalog-next/georgia-autopapa-provider-host.py"
        text = filename.read_text()
        known = "f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4"
        self.assertEqual(text.count(known), 1)
        namespace = {"__name__": "explicit_offline_queue_profile"}
        exec(compile(text.replace(known, hashlib.sha256(body).hexdigest()), "<isolated-offline-queue-policy>", "exec"), namespace)
        self.assertEqual(filename.read_text(), text)
        return namespace, body

    def test_closed_profile_flag_and_ready_shape_are_exact_and_legacy_remains_unchanged(self):
        self.assertIsNone(V["retry_profile_from_args"]([]))
        self.assertEqual(V["retry_profile_from_args"]([V["QUEUE_PROFILE_FLAG"]]), V["QUEUE_RETRY_PROFILE"])
        for args in [["--retry-profile=unknown"], [V["QUEUE_PROFILE_FLAG"], "--attempts=99"], [V["QUEUE_PROFILE_FLAG"], V["QUEUE_PROFILE_FLAG"]]]:
            with self.assertRaises(V["SourceError"]):
                V["retry_profile_from_args"](args)
        filename = str(Path(__file__).resolve().parents[1] / "scripts/catalog-next/georgia-autopapa-provider-host.py")
        for args in [[], [V["QUEUE_PROFILE_FLAG"]], ["--retry-profile=unknown"]]:
            result = subprocess.run([sys.executable, "-I", "-B", filename, *args], input=b"", capture_output=True, timeout=5)
            if args == ["--retry-profile=unknown"]:
                self.assertEqual(result.returncode, 2)
                self.assertEqual(result.stdout, b"")
            else:
                expected = {"version": 2, "kind": V["READY_KIND"]}
                if args:
                    expected["retryProfile"] = V["QUEUE_RETRY_PROFILE"]
                self.assertEqual(result.returncode, 1)
                self.assertEqual(json.loads(result.stdout), expected)

    def test_queue_profile_accepts_fifth_success_but_exhaustion_and_default_never_allow_extra_get(self):
        for profile, final_status, permitted in [(V["QUEUE_RETRY_PROFILE"], 200, 5), (V["QUEUE_RETRY_PROFILE"], 503, 5), (None, 503, 3)]:
            namespace, body = self.queue_fixture()
            values = [metadata(1, i + 1, i + 1, final_status if i == permitted - 1 else 503, body) for i in range(permitted)]
            times = [0, 30, 120, 420, 1020]
            rows = [(times[i], command(i + 1, "getPage", params(1, i + 1, i + 1, values[i - 1] if i else None))) for i in range(permitted)]
            extra = final_status != 200
            if extra:
                rows.append((2000, command(permitted + 1, "getPage", params(1, permitted + 1, permitted + 1, values[-1]))))
            rows.append((2001, command(permitted + (2 if extra else 1), "close", {})))
            source, output, calls = TimedCommands(rows), io.BytesIO(), []

            def request(page):
                calls.append(page)
                return values[len(calls) - 1], body

            self.assertEqual(namespace["serve"](source, output, request, lambda: source.now, retry_profile=profile), 0)
            result = decode(output.getvalue())
            self.assertEqual(calls, [1] * permitted)
            self.assertEqual([r["result"] for r, _ in result[1:permitted + 1]], values)
            if extra:
                self.assertEqual(result[-2][0]["error"], "georgia_autopapa_provider_host_already_failed")
            self.assertEqual(result[-1][0]["result"]["attemptedRequests"], permitted)

    def test_queue_profile_mixed_generic_or_refusal_response_on_fourth_attempt_is_retained_then_terminal(self):
        for status, mime, changed_body in [(502, "text/html", False), (503, "text/plain", False), (503, "text/html", True), (401, "text/html", False), (403, "text/html", False)]:
            namespace, body = self.queue_fixture()
            last_body = b"different body" if changed_body else body
            values = [metadata(1, i + 1, i + 1, status if i == 3 else 503, last_body if i == 3 else body) for i in range(4)]
            values[-1]["contentType"] = mime
            rows = [(when, command(i + 1, "getPage", params(1, i + 1, i + 1, values[i - 1] if i else None))) for i, when in enumerate([0, 30, 120, 420])]
            rows.extend([(2000, command(5, "getPage", params(1, 5, 5, values[-1]))), (2001, command(6, "close", {}))])
            source, output, calls = TimedCommands(rows), io.BytesIO(), []

            def request(page):
                calls.append(page)
                return values[len(calls) - 1], last_body if len(calls) == 4 else body

            namespace["serve"](source, output, request, lambda: source.now, retry_profile=namespace["QUEUE_RETRY_PROFILE"])
            result = decode(output.getvalue())
            self.assertEqual(calls, [1, 1, 1, 1])
            self.assertEqual(result[4][0]["result"], values[-1])
            self.assertEqual(result[5][0]["error"], "georgia_autopapa_provider_host_already_failed")

    def test_queue_profile_rejects_early_three_hundred_and_six_hundred_second_retry(self):
        for permitted, early in [(3, 419.999), (4, 1019.999)]:
            namespace, body = self.queue_fixture()
            values = [metadata(1, i + 1, i + 1, 503, body) for i in range(permitted)]
            rows = [(when, command(i + 1, "getPage", params(1, i + 1, i + 1, values[i - 1] if i else None))) for i, when in enumerate([0, 30, 120, 420][:permitted])]
            rows.extend([(early, command(permitted + 1, "getPage", params(1, permitted + 1, permitted + 1, values[-1]))), (2000, command(permitted + 2, "close", {}))])
            source, output, calls = TimedCommands(rows), io.BytesIO(), []

            def request(page):
                calls.append(page)
                return values[len(calls) - 1], body

            namespace["serve"](source, output, request, lambda: source.now, retry_profile=namespace["QUEUE_RETRY_PROFILE"])
            self.assertEqual(calls, [1] * permitted)
            self.assertEqual(decode(output.getvalue())[-2][0]["error"], "georgia_autopapa_provider_host_retry_delay")


if __name__ == "__main__":
    unittest.main()

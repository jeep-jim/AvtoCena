import hashlib
import io
import json
from pathlib import Path
import runpy
import unittest

MODULE = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/catalog-next/georgia-myauto-redirect-host.py"))
ORIGINAL = MODULE["ORIGINAL_URL"]


def metadata(sequence=1, status=301, locations=None, body=b"PRIVATE_RAW\x00\xff\n"):
    return {"sourceId": "myauto_georgia_list", "sequence": sequence, "requestUrl": ORIGINAL if sequence == 1 else "https://myauto.ge/en",
        "httpStatus": status, "contentType": "text/html", "locations": ["https://myauto.ge/en"] if locations is None else locations,
        "bodyBytes": len(body), "bodySha256": hashlib.sha256(body).hexdigest()}


def follow_params(row):
    return {"initialBodySha256": row["bodySha256"],
        "initialMetadataSha256": hashlib.sha256(json.dumps(row, separators=(",", ":")).encode("ascii") + b"\n").hexdigest()}


def command(index, method, params=None):
    return (json.dumps({"id": index, "method": method, "params": {} if params is None else params}) + "\n").encode()


def decode(data):
    stream = io.BytesIO(data)
    rows = []
    while True:
        line = stream.readline()
        if not line:
            return rows
        row = json.loads(line)
        body = stream.read(row.get("result", {}).get("bodyBytes", 0))
        rows.append((row, body))


class HostTests(unittest.TestCase):
    def test_fixed_get_preserves_raw_and_all_location_values_without_following(self):
        calls = []
        body = b"PRIVATE_RAW\x00\xff\n"

        class Response:
            status = 301
            length = 0

            def getheader(self, name):
                return "text/html; charset=UTF-8" if name == "content-type" else None

            def getheaders(self):
                return [("location", "https://myauto.ge/en"), ("set-cookie", "PRIVATE_COOKIE"), ("Location", "/en")]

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

        row, raw = MODULE["get_response"](ORIGINAL, 1, Connection)
        self.assertEqual(raw, body)
        self.assertEqual(row["locations"], ["https://myauto.ge/en", "/en"])
        self.assertEqual(row["bodySha256"], hashlib.sha256(body).hexdigest())
        self.assertEqual(calls[0], ("www.myauto.ge", 443, 25))
        self.assertEqual(calls[1], ("GET", "/en/main", MODULE["HEADERS"]))
        self.assertEqual(calls[2], "close")
        self.assertNotIn("PRIVATE_COOKIE", json.dumps(row))

    def test_observed_canonical_target_is_derived_from_first_response_only(self):
        body = b"PRIVATE_RAW\x00\xff\n"
        first = metadata(body=body)
        calls = []

        def request(url, step):
            calls.append((url, step))
            return (first if step == 1 else metadata(2, 200, [], body)), body

        output = io.BytesIO()
        result = MODULE["serve"](io.BytesIO(command(1, "initial") + command(2, "follow", follow_params(first)) + command(3, "close")), output, request)
        self.assertEqual(result, 0)
        self.assertEqual(calls, [(ORIGINAL, 1), ("https://myauto.ge/en", 2)])
        rows = decode(output.getvalue())
        self.assertEqual(rows[1][1], body)
        self.assertEqual(rows[2][1], body)
        self.assertEqual(rows[3][0]["result"], {"closed": True, "attemptedSteps": ["initial", "follow"]})

    def test_location_policy_rejects_auth_cookies_bypass_cross_domain_queries_and_ambiguous_urls(self):
        for location in ["http://myauto.ge/en", "https://evil.invalid/en", "https://api2.myauto.ge/en/products", "https://u:p@myauto.ge/en",
            "https://myauto.ge:443/en", "/en?token=PRIVATE", "/en#PRIVATE", "/en/%2e%2e/login", "/en/../login",
            "https://myauto.ge/\\evil", "/en/login", "/cdn-cgi/challenge", "/en/account", ORIGINAL,
            "/en/authentication", "/en/authenticate", "/en/sign_in", "/en/sign-up", "/en/register", "/en/PRIVATE_UNKNOWN_PATH",
            " https://myauto.ge/en", "https://myauto.ge/en\r\nCookie:PRIVATE", "https://MYAUTO.ge/en"]:
            with self.subTest(location=location):
                with self.assertRaises(MODULE["RedirectError"]):
                    MODULE["redirect_target"](301, location)
        for location, result in [("/en", "https://www.myauto.ge/en"), ("https://myauto.ge/en", "https://myauto.ge/en"),
            ("//myauto.ge/en/", "https://myauto.ge/en/")]:
            self.assertEqual(MODULE["redirect_target"](302, location), result)

    def test_no_follow_after_refusal_missing_ambiguous_or_rejected_location(self):
        for status, locations in [(403, ["/en"]), (429, ["/en"]), (301, []), (301, ["/en", "/ru"]), (301, ["/en?token=PRIVATE"])]:
            with self.subTest(status=status, locations=locations):
                first = metadata(status=status, locations=locations)
                calls = []
                output = io.BytesIO()

                def request(url, step):
                    calls.append(step)
                    return first, b"PRIVATE_RAW\x00\xff\n"

                MODULE["serve"](io.BytesIO(command(1, "initial") + command(2, "follow", follow_params(first)) + command(3, "close")), output, request)
                self.assertEqual(calls, [1])
                self.assertFalse(decode(output.getvalue())[2][0]["ok"])

    def test_no_caller_url_third_get_or_changed_first_response_binding(self):
        first = metadata()
        for commands in [[command(1, "initial", {"url": "https://evil.invalid"})],
            [command(1, "initial"), command(2, "follow", {**follow_params(first), "url": "https://evil.invalid"})],
            [command(1, "initial"), command(2, "follow", {**follow_params(first), "initialMetadataSha256": "0" * 64})],
            [command(1, "initial"), command(2, "follow", follow_params(first)), command(3, "follow", follow_params(first))]]:
            calls = []
            output = io.BytesIO()

            def request(url, step):
                calls.append(step)
                return first if step == 1 else metadata(2, 302, ["/ru"]), b"PRIVATE_RAW\x00\xff\n"

            MODULE["serve"](io.BytesIO(b"".join(commands) + command(len(commands) + 1, "close")), output, request)
            self.assertFalse(decode(output.getvalue())[-2][0]["ok"])
            self.assertLessEqual(len(calls), 2)

    def test_request_failure_consumes_attempt_and_never_leaks_exception(self):
        calls = []

        def request(url, step):
            calls.append(step)
            raise MODULE["RedirectError"]("georgia_myauto_host_request_failed")

        output = io.BytesIO()
        MODULE["serve"](io.BytesIO(command(1, "initial") + command(2, "initial") + command(3, "close")), output, request)
        self.assertEqual(calls, [1])
        self.assertEqual(decode(output.getvalue())[1][0]["error"], "georgia_myauto_host_request_failed")


if __name__ == "__main__":
    unittest.main()

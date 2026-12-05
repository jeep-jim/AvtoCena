import hashlib
import io
import json
from pathlib import Path
import runpy
import unittest


MODULE = runpy.run_path(str(Path(__file__).resolve().parents[1] /
    "scripts/catalog-next/georgia-source-observation-host.py"))


class Response:
    def __init__(self, body, status=200, content_type="text/html; charset=utf-8", incomplete=False):
        self.body, self.status, self.content_type = body, status, content_type
        self.length = len(body) + (1 if incomplete else 0)

    def getheader(self, key):
        if key != "content-type":
            raise AssertionError("the transport must not inspect another response header")
        return self.content_type

    def read(self, limit):
        raw = self.body[:limit]
        self.length -= len(raw)
        return raw


class HostObservationTests(unittest.TestCase):
    def observe(self, source_id, body, status=200, content_type="text/html", failure=False, incomplete=False):
        events = []
        response = Response(body, status, content_type, incomplete)

        class Connection:
            def __init__(self, host, port, timeout):
                events.append(("connect", host, port, timeout))

            def request(self, method, target, headers):
                events.append(("request", method, target, headers))
                if failure:
                    raise OSError("PRIVATE_TRANSPORT_FAILURE")

            def getresponse(self):
                return response

            def close(self):
                events.append(("close",))

        try:
            result = MODULE["observe_source"](source_id, connection_factory=Connection)
        except Exception as error:
            return error, events
        return result, events

    def test_one_get_to_each_exact_listing_preserves_301_302_403_and_binary_bytes(self):
        for source_id, expected in MODULE["SOURCES"].items():
            for status in [200, 301, 302, 403]:
                with self.subTest(source=source_id, status=status):
                    body = b"\xff\x00PRIVATE_RESPONSE\n{not json}\r\n"
                    (metadata, raw), events = self.observe(source_id, body, status)
                    self.assertEqual(raw, body)
                    self.assertEqual(metadata["httpStatus"], status)
                    self.assertEqual(metadata["bodyBytes"], len(body))
                    self.assertEqual(metadata["bodySha256"], hashlib.sha256(body).hexdigest())
                    self.assertEqual(events, [
                        ("connect", expected[0], 443, 25),
                        ("request", "GET", expected[1], MODULE["HEADERS"]), ("close",),
                    ])
                    self.assertFalse({"cookie", "authorization", "proxy-authorization"} & set(events[1][3]))

    def test_transport_failure_consumes_one_request_and_never_exposes_its_message(self):
        error, events = self.observe("myauto_georgia_list", b"", failure=True)
        self.assertEqual(str(error), "georgia_observation_host_request_failed")
        self.assertEqual(len([event for event in events if event[0] == "request"]), 1)
        self.assertEqual(events[-1], ("close",))

    def test_truncated_response_cannot_be_mistaken_for_a_complete_raw_body(self):
        error, events = self.observe("myauto_georgia_list", b"partial", incomplete=True)
        self.assertEqual(str(error), "georgia_observation_host_response_incomplete")
        self.assertEqual(events[-1], ("close",))

    def test_unknown_content_type_is_bounded_and_empty_body_is_preserved(self):
        (metadata, raw), _ = self.observe("autopapa_georgia_open", b"", 204,
            "application/PRIVATE_HEADER; secret=PRIVATE_VALUE")
        self.assertEqual(metadata["contentType"], "other")
        self.assertEqual(metadata["bodyBytes"], 0)
        self.assertEqual(raw, b"")
        self.assertNotIn("PRIVATE", json.dumps(metadata))

    def serve(self, commands, failures=()):
        observed = []

        def observe(source_id):
            observed.append(source_id)
            if source_id in failures:
                raise MODULE["ObservationError"]("georgia_observation_host_request_failed")
            raw = (b"\xff\x00PRIVATE_" + source_id.encode() + b"\n")
            return {"sourceId": source_id, "httpStatus": 403, "contentType": "text/html",
                "bodyBytes": len(raw), "bodySha256": hashlib.sha256(raw).hexdigest()}, raw

        stream = io.BytesIO(b"".join(json.dumps(row).encode() + b"\n" for row in commands))
        output = io.BytesIO()
        exit_code = MODULE["serve"](stream, output, observe=observe)
        output.seek(0)
        rows = []
        while raw := output.readline():
            row = json.loads(raw)
            if row.get("ok") and "bodyBytes" in row.get("result", {}):
                row["body"] = output.read(row["result"]["bodyBytes"])
            rows.append(row)
        return exit_code, rows, observed

    def test_protocol_frames_exact_bytes_and_counts_each_source_once_including_failures(self):
        for failures in [(), ("myauto_georgia_list",)]:
            with self.subTest(failures=failures):
                code, rows, observed = self.serve([
                    {"id": 1, "method": "observe", "params": {"sourceId": "myauto_georgia_list"}},
                    {"id": 2, "method": "observe", "params": {"sourceId": "myauto_georgia_list"}},
                    {"id": 3, "method": "observe", "params": {"sourceId": "autopapa_georgia_open"}},
                    {"id": 4, "method": "close", "params": {}},
                ], failures)
                self.assertEqual(code, 0)
                self.assertEqual(rows[0], {"version": 1, "kind": MODULE["READY_KIND"]})
                self.assertEqual(rows[2]["error"], "georgia_observation_host_already_attempted")
                self.assertEqual(observed, list(MODULE["SOURCES"]))
                self.assertEqual(rows[-1]["result"], {"closed": True, "attemptedSources": observed})
                for row in rows:
                    if "body" in row:
                        self.assertEqual(hashlib.sha256(row["body"]).hexdigest(), row["result"]["bodySha256"])

    def test_no_method_url_headers_or_other_source_can_expand_the_capability(self):
        for method, params in [
            ("upload", {}), ("publish", {}), ("retire", {}), ("pins", {}),
            ("observe", {"sourceId": "myauto_georgia_list", "url": "https://unvisited.invalid/"}),
            ("observe", {"sourceId": "myauto_georgia_list", "headers": {"cookie": "PRIVATE"}}),
            ("observe", {"sourceId": "dubai_open"}), ("observe", {"sourceId": []}),
        ]:
            with self.subTest(method=method, params=params):
                code, rows, observed = self.serve([
                    {"id": 1, "method": method, "params": params},
                    {"id": 2, "method": "close", "params": {}},
                ])
                self.assertEqual(code, 0)
                self.assertFalse(rows[1]["ok"])
                self.assertEqual(observed, [])
                self.assertNotIn("PRIVATE", json.dumps(rows))

    def test_program_has_no_filesystem_or_shell_write_capability(self):
        source = Path(__file__).resolve().parents[1] / "scripts/catalog-next/georgia-source-observation-host.py"
        text = source.read_text()
        for fragment in ["subprocess", "os.system", "sqlite", "docker", "nginx", "open(", "requests.", "urllib"]:
            self.assertNotIn(fragment, text)


if __name__ == "__main__":
    unittest.main()

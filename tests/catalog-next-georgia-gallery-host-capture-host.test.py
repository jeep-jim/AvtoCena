import ast
import copy
import hashlib
import io
import json
from pathlib import Path
import runpy
import signal
import unittest


SOURCE = Path(__file__).resolve().parents[1] / "scripts/catalog-next/georgia-gallery-host-capture-host.py"
MODULE = runpy.run_path(str(SOURCE))
PREFIX = "georgia_gallery_capture_host_"


def target(source_id):
    return {
        "sourceOfferId": source_id,
        "offerId": hashlib.sha256(("autopapa_georgia_open:" + source_id).encode("ascii")).hexdigest()[:24],
        "sourceUrl": "https://autopapa.ge/en/usd/toyota/prius/" + source_id,
    }


ALL_TARGETS = [target(str(900410 + index)) for index in range(16)]
TARGETS = ALL_TARGETS[::4]
BINDING = {
    "version": 1, "kind": "georgia-gallery-host-capture-targets-v1",
    "parent": MODULE["PARENT"], "census": len(ALL_TARGETS),
    "targetBindingsSha256": hashlib.sha256(json.dumps(ALL_TARGETS, separators=(",", ":")).encode()).hexdigest(),
    "workerIndex": 0, "workers": 4, "targets": ALL_TARGETS,
}
BINDING_SHA = hashlib.sha256(json.dumps(BINDING, separators=(",", ":")).encode()).hexdigest()

def close_receipt(attempted):
    return {"closed": True, "attemptedRequests": len(attempted),
            "attemptedOfferIdsSha256": hashlib.sha256(json.dumps(attempted, separators=(",", ":")).encode("ascii")).hexdigest()}


class Response:
    def __init__(self, body, status=200, content_type="text/html; charset=utf-8", incomplete=False):
        self.body, self.status, self.content_type = body, status, content_type
        self.length = len(body) + (1 if incomplete else 0)
        self.headers_read = []

    def getheader(self, key):
        self.headers_read.append(key)
        if key != "content-type":
            raise AssertionError("the observer must not use cookies, redirects or arbitrary response headers")
        return self.content_type

    def read(self, limit):
        raw = self.body[:limit]
        self.length -= len(raw)
        return raw


class GalleryHostCaptureTests(unittest.TestCase):
    def assert_rejected_binding(self, binding, code=None):
        output, observed = io.BytesIO(), []
        if isinstance(binding.get("targets"), list):
            binding["targetBindingsSha256"] = hashlib.sha256(json.dumps(binding["targets"], separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()
        with self.assertRaises(MODULE["ObservationError"]) as context:
            MODULE["serve"](io.BytesIO(b""), output, binding, BINDING_SHA,
                            observe=lambda item: observed.append(item))
        self.assertTrue(str(context.exception).startswith(PREFIX))
        if code is not None:
            self.assertEqual(str(context.exception), PREFIX + code)
        self.assertEqual(output.getvalue(), b"")
        self.assertEqual(observed, [])

    def observe(self, body, status=200, content_type="text/html", failure=None, incomplete=False, item=None):
        events = []
        response = Response(body, status, content_type, incomplete)
        item = item or TARGETS[0]

        class Connection:
            def __init__(self, host, port, timeout):
                events.append(("connect", host, port, timeout))
                if failure == "connect":
                    raise OSError("PRIVATE_CONNECTION_FAILURE https://private.invalid/credential")

            def request(self, method, path, headers):
                events.append(("request", method, path, headers))
                if failure == "request":
                    raise OSError("PRIVATE_REQUEST_FAILURE Authorization: private")
                if failure == "timeout":
                    raise TimeoutError("PRIVATE_TIMEOUT")

            def getresponse(self):
                if failure == "response":
                    raise OSError("PRIVATE_RESPONSE_FAILURE")
                return response

            def close(self):
                events.append(("close",))
                if failure == "close":
                    raise OSError("PRIVATE_CLOSE_FAILURE")

        previous_handler = signal.getsignal(signal.SIGALRM)
        try:
            result = MODULE["observe_target"](item, connection_factory=Connection)
        except Exception as error:
            result = error
        self.assertEqual(signal.getsignal(signal.SIGALRM), previous_handler)
        self.assertEqual(signal.getitimer(signal.ITIMER_REAL), (0.0, 0.0))
        return result, events, response

    def serve(self, commands, failures=(), unexpected_failure=False, binding=None, raw=None):
        observed = []

        def observe(item):
            observed.append(item["offerId"])
            if item["offerId"] in failures:
                raise MODULE["ObservationError"](PREFIX + "request_failed")
            if unexpected_failure:
                raise RuntimeError("PRIVATE_EXCEPTION_WITH_CREDENTIAL")
            body = b"\xff\x00PRIVATE_RAW\n{\"id\":999,\"ok\":true}\n" + item["offerId"].encode()
            return {
                "offerId": item["offerId"], "sourceOfferId": item["sourceOfferId"],
                "requestUrl": item["sourceUrl"], "httpStatus": 403,
                "contentType": "text/html", "bodyBytes": len(body),
                "bodySha256": hashlib.sha256(body).hexdigest(),
            }, body

        incoming = raw if raw is not None else b"".join(json.dumps(row).encode() + b"\n" for row in commands)
        output = io.BytesIO()
        code = MODULE["serve"](io.BytesIO(incoming), output, binding or BINDING, BINDING_SHA, observe=observe)
        output.seek(0)
        rows = []
        while line := output.readline():
            row = json.loads(line)
            if row.get("ok") and "bodyBytes" in row.get("result", {}):
                row["body"] = output.read(row["result"]["bodyBytes"])
                self.assertEqual(len(row["body"]), row["result"]["bodyBytes"])
            rows.append(row)
        return code, rows, observed

    def test_exact_full_census_parent_and_worker_binding_are_required(self):
        self.assertEqual(MODULE["checked_binding"](copy.deepcopy(BINDING)), TARGETS)
        mutations = [
            lambda value: value.update(version=True),
            lambda value: value.update(version=2),
            lambda value: value.update(kind="georgia-gallery-capture-v1"),
            lambda value: value.update(parent={"generationId": "foreign", "manifestSha256": "0" * 64}),
            lambda value: value.update(credential="PRIVATE"),
            lambda value: value.update(targets=value["targets"][:3]),
            lambda value: value.update(targets=value["targets"] + [target("900414")]),
            lambda value: value.update(targets={}),
            lambda value: value["targets"].__setitem__(3, value["targets"][0]),
            lambda value: value["targets"][0].update(offerId="f" * 24),
            lambda value: value["targets"][0].update(sourceOfferId=900410),
            lambda value: value["targets"][0].update(headers={"cookie": "PRIVATE"}),
        ]
        for index, mutate in enumerate(mutations):
            with self.subTest(mutation=index):
                binding = copy.deepcopy(BINDING)
                mutate(binding)
                self.assert_rejected_binding(binding)

    def test_foreign_origin_url_identity_auth_query_fragment_and_control_characters_are_rejected(self):
        urls = [
            "http://autopapa.ge/en/usd/toyota/prius/900410",
            "https://unvisited.invalid/en/usd/toyota/prius/900410",
            "https://autopapa.ge.evil.invalid/en/usd/toyota/prius/900410",
            "https://autopapa.ge:443/en/usd/toyota/prius/900410",
            "https://PRIVATE@autopapa.ge/en/usd/toyota/prius/900410",
            "https://autopapa.ge/en/usd/toyota/prius/900411",
            "https://autopapa.ge/en/usd",
            "https://autopapa.ge/en/usd/toyota/prius/900410?token=PRIVATE",
            "https://autopapa.ge/en/usd/toyota/prius/900410#PRIVATE",
            "https://autopapa.ge/en/usd/toyota/prius/900410\nPRIVATE",
            "https://autopapa.ge\\PRIVATE/en/usd/toyota/prius/900410",
            "https://[invalid/en/usd/toyota/prius/900410",
        ]
        for url in urls:
            with self.subTest(url=url):
                binding = copy.deepcopy(BINDING)
                binding["targets"][0]["sourceUrl"] = url
                self.assert_rejected_binding(binding, "target")

    def test_non_ascii_source_identifiers_are_rejected_with_typed_error(self):
        binding = copy.deepcopy(BINDING)
        binding["targets"][0]["sourceOfferId"] = "9\u0660\u0660\u0664\u0661\u0660"
        self.assert_rejected_binding(binding, "target")

    def test_ready_receipt_binds_the_full_target_table(self):
        code, rows, observed = self.serve([{"id": 1, "method": "close", "params": {}}])
        self.assertEqual(code, 0)
        self.assertEqual(rows[0], {"version": 1, "kind": MODULE["READY_KIND"], "bindingSha256": BINDING_SHA})
        self.assertEqual(rows[-1]["result"], close_receipt([]))
        self.assertEqual(observed, [])
        for invalid_sha in ["", "A" * 64, "0" * 63, None, "PRIVATE"]:
            with self.subTest(binding_sha=invalid_sha):
                output = io.BytesIO()
                with self.assertRaisesRegex(MODULE["ObservationError"], PREFIX + "binding$"):
                    MODULE["serve"](io.BytesIO(), output, BINDING, invalid_sha)
                self.assertEqual(output.getvalue(), b"")

    def test_one_plain_get_to_each_bound_detail_preserves_403_redirects_and_binary_body(self):
        expected_headers = {
            "accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
            "accept-language": "en-US,en;q=0.9,ka;q=0.8",
            "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150 Safari/537.36",
        }
        self.assertEqual(MODULE["HEADERS"], expected_headers)
        for item in TARGETS:
            for status in [200, 301, 302, 307, 308, 403, 404, 410, 503]:
                with self.subTest(offer=item["offerId"], status=status):
                    body = b"\xff\x00PRIVATE_RESPONSE\n{not JSON}\r\n"
                    result, events, response = self.observe(body, status, item=item)
                    metadata, raw = result
                    self.assertEqual(metadata, {
                        "offerId": item["offerId"], "sourceOfferId": item["sourceOfferId"],
                        "requestUrl": item["sourceUrl"], "httpStatus": status,
                        "contentType": "text/html", "bodyBytes": len(body),
                        "bodySha256": hashlib.sha256(body).hexdigest(),
                    })
                    self.assertEqual(raw, body)
                    self.assertEqual(events, [
                        ("connect", "autopapa.ge", 443, 25),
                        ("request", "GET", "/en/usd/toyota/prius/" + item["sourceOfferId"], expected_headers),
                        ("close",),
                    ])
                    self.assertEqual(response.headers_read, ["content-type"])
                    self.assertFalse({"cookie", "authorization", "proxy-authorization"} & set(events[1][3]))

    def test_transport_errors_make_one_attempt_close_connection_and_hide_private_messages(self):
        for failure in ["connect", "request", "response", "timeout"]:
            with self.subTest(failure=failure):
                result, events, _ = self.observe(b"", failure=failure)
                self.assertIsInstance(result, MODULE["ObservationError"])
                self.assertEqual(str(result), PREFIX + "request_failed")
                self.assertEqual(len([row for row in events if row[0] == "connect"]), 1)
                self.assertEqual(len([row for row in events if row[0] == "request"]), 0 if failure == "connect" else 1)
                if failure != "connect":
                    self.assertEqual(events[-1], ("close",))
                self.assertNotIn("PRIVATE", str(result))
        result, events, _ = self.observe(b"good", failure="close")
        self.assertEqual(result[1], b"good")
        self.assertEqual(events[-1], ("close",))

    def test_incomplete_or_oversized_body_cannot_be_reported_as_a_complete_response(self):
        result, events, _ = self.observe(b"partial", incomplete=True)
        self.assertEqual(str(result), PREFIX + "response_incomplete")
        self.assertEqual(events[-1], ("close",))
        result, events, _ = self.observe(b"x" * (MODULE["MAX_BODY"] + 1))
        self.assertEqual(str(result), PREFIX + "response_size")
        self.assertEqual(events[-1], ("close",))
        result, _, _ = self.observe(b"x" * MODULE["MAX_BODY"])
        self.assertEqual(result[0]["bodyBytes"], MODULE["MAX_BODY"])

    def test_invalid_http_status_or_non_bytes_body_is_rejected(self):
        for status in [0, 99, 600, 999, "403", True, 403.0, None]:
            with self.subTest(status=status):
                result, events, _ = self.observe(b"body", status=status)
                self.assertEqual(str(result), PREFIX + "status")
                self.assertEqual(events[-1], ("close",))
        result, _, _ = self.observe(bytearray(b"body"))
        self.assertEqual(str(result), PREFIX + "response_size")

    def test_content_type_is_sanitized_and_empty_response_is_preserved(self):
        for content_type, expected in [
            (" TeXt/HTML ; charset=utf-8", "text/html"),
            ("application/json", "application/json"),
            ("application/PRIVATE_TYPE; secret=PRIVATE", "other"),
            (None, "missing"),
            ("", "missing"),
        ]:
            with self.subTest(content_type=content_type):
                result, _, response = self.observe(b"", 204, content_type)
                metadata, raw = result
                self.assertEqual(metadata["contentType"], expected)
                self.assertEqual(metadata["bodyBytes"], 0)
                self.assertEqual(metadata["bodySha256"], hashlib.sha256(b"").hexdigest())
                self.assertEqual(raw, b"")
                self.assertNotIn("PRIVATE", json.dumps(metadata))
                self.assertEqual(response.headers_read, ["content-type"])

    def test_protocol_observes_only_four_bound_targets_once_and_frames_exact_bytes(self):
        commands = [
            {"id": index + 1, "method": "observe", "params": {"offerId": item["offerId"]}}
            for index, item in enumerate(TARGETS)
        ]
        commands.extend([
            {"id": 5, "method": "observe", "params": {"offerId": TARGETS[0]["offerId"]}},
            {"id": 6, "method": "close", "params": {}},
        ])
        code, rows, observed = self.serve(commands)
        self.assertEqual(code, 0)
        self.assertEqual(observed, [item["offerId"] for item in TARGETS])
        self.assertEqual(rows[5]["error"], PREFIX + "already_attempted")
        self.assertEqual(rows[-1]["result"], close_receipt(observed))
        for index, row in enumerate(rows[1:5]):
            self.assertEqual(row["id"], index + 1)
            self.assertTrue(row["ok"])
            self.assertEqual(row["result"]["httpStatus"], 403)
            self.assertEqual(row["result"]["offerId"], TARGETS[index]["offerId"])
            self.assertIn(b"\n{\"id\":999,\"ok\":true}\n", row["body"])
            self.assertEqual(hashlib.sha256(row["body"]).hexdigest(), row["result"]["bodySha256"])
        self.assertNotIn("completed", rows[-1]["result"])
        self.assertNotIn("galleryCoverageComplete", rows[-1]["result"])

    def test_failed_attempt_is_consumed_and_cannot_be_retried(self):
        first, second = TARGETS[:2]
        code, rows, observed = self.serve([
            {"id": 1, "method": "observe", "params": {"offerId": first["offerId"]}},
            {"id": 2, "method": "observe", "params": {"offerId": first["offerId"]}},
            {"id": 3, "method": "observe", "params": {"offerId": second["offerId"]}},
            {"id": 4, "method": "close", "params": {}},
        ], failures=[first["offerId"]])
        self.assertEqual(code, 0)
        self.assertEqual(rows[1]["error"], PREFIX + "request_failed")
        self.assertEqual(rows[2]["error"], PREFIX + "already_attempted")
        self.assertEqual(observed, [first["offerId"], second["offerId"]])
        self.assertEqual(rows[-1]["result"], close_receipt(observed))

    def test_methods_foreign_ids_headers_cookies_and_retry_options_cannot_expand_capability(self):
        first = TARGETS[0]["offerId"]
        forbidden = [
            ("fetch", {"url": TARGETS[0]["sourceUrl"]}),
            ("upload", {}), ("publish", {}), ("retire", {}), ("execute", {}),
            ("observe", {"offerId": target("919999")["offerId"]}),
            ("observe", {"offerId": first, "sourceUrl": "https://unvisited.invalid/"}),
            ("observe", {"offerId": first, "headers": {"cookie": "PRIVATE"}}),
            ("observe", {"offerId": first, "cookie": "PRIVATE"}),
            ("observe", {"offerId": first, "authorization": "PRIVATE"}),
            ("observe", {"offerId": first, "proxy": "https://unvisited.invalid/"}),
            ("observe", {"offerId": first, "retries": 5}),
            ("observe", {"offerId": first, "redirect": "follow"}),
            ("observe", {"offerId": first, "method": "POST"}),
            ("observe", {"offerId": []}), ("observe", {"offerId": None}),
            ("close", {"retries": 5}),
        ]
        for method, params in forbidden:
            with self.subTest(method=method, params=params):
                code, rows, observed = self.serve([
                    {"id": 1, "method": method, "params": params},
                    {"id": 2, "method": "close", "params": {}},
                ])
                self.assertEqual(code, 0)
                self.assertFalse(rows[1]["ok"])
                self.assertTrue(rows[1]["error"].startswith(PREFIX))
                self.assertEqual(observed, [])
                self.assertNotIn("PRIVATE", json.dumps(rows))
                self.assertEqual(rows[-1]["result"], close_receipt([]))

    def test_sequence_and_command_shape_fail_before_any_observation(self):
        bad_commands = [
            {"id": 2, "method": "observe", "params": {"offerId": TARGETS[0]["offerId"]}},
            {"id": True, "method": "observe", "params": {"offerId": TARGETS[0]["offerId"]}},
            {"id": 1, "method": "observe", "params": {"offerId": TARGETS[0]["offerId"]}, "headers": {}},
            {"method": "observe", "params": {"offerId": TARGETS[0]["offerId"]}},
            {"id": 1, "method": "observe", "params": {}},
        ]
        for command in bad_commands:
            with self.subTest(command=command):
                code, rows, observed = self.serve([command])
                self.assertEqual(code, 1)
                self.assertFalse(rows[1]["ok"])
                self.assertEqual(observed, [])
        for raw in [b'{"PRIVATE":', b"PRIVATE not JSON\n", b"x" * (MODULE["MAX_COMMAND"] + 1) + b"\n"]:
            with self.subTest(raw_length=len(raw)):
                code, rows, observed = self.serve([], raw=raw)
                self.assertEqual(code, 1)
                self.assertTrue(all(row.get("ok") is False for row in rows[1:]))
                self.assertEqual(observed, [])
                self.assertNotIn("PRIVATE", json.dumps(rows))

    def test_unexpected_observer_failure_is_sanitized_and_terminates_without_later_requests(self):
        code, rows, observed = self.serve([
            {"id": 1, "method": "observe", "params": {"offerId": TARGETS[0]["offerId"]}},
            {"id": 2, "method": "observe", "params": {"offerId": TARGETS[1]["offerId"]}},
        ], unexpected_failure=True)
        self.assertEqual(code, 1)
        self.assertEqual(observed, [TARGETS[0]["offerId"]])
        self.assertEqual(rows[-1], {"id": 1, "ok": False, "error": PREFIX + "protocol"})
        self.assertNotIn("PRIVATE", json.dumps(rows))

    def test_host_program_has_no_filesystem_shell_storage_or_environment_capability(self):
        tree = ast.parse(SOURCE.read_text())
        imports = []
        calls = []
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                imports.extend(item.name for item in node.names)
            elif isinstance(node, ast.ImportFrom):
                imports.append(node.module)
            elif isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
                calls.append(node.func.id)
        self.assertEqual(set(imports), {"hashlib", "http.client", "json", "re", "signal", "sys", "urllib.parse"})
        self.assertFalse({"open", "exec", "eval", "compile", "__import__"} & set(calls))
        for forbidden in ["subprocess", "os.system", "os.environ", "sqlite", "docker", "nginx", "REG_STORAGE", "S3_SECRET"]:
            self.assertNotIn(forbidden, SOURCE.read_text())

    def test_worker_shards_cover_every_target_once_and_reject_other_shards(self):
        shards = []
        for worker in range(4):
            binding = copy.deepcopy(BINDING)
            binding["workerIndex"] = worker
            shard = MODULE["checked_binding"](binding)
            self.assertEqual(shard, ALL_TARGETS[worker::4])
            shards.extend(row["offerId"] for row in shard)
            other = ALL_TARGETS[(worker + 1) % 4]["offerId"]
            code, rows, seen = self.serve([
                {"id": 1, "method": "observe", "params": {"offerId": other}},
                {"id": 2, "method": "close", "params": {}},
            ], binding=binding)
            self.assertEqual(rows[1]["error"], PREFIX + "target")
            self.assertEqual(seen, [])
        self.assertEqual(len(shards), len(ALL_TARGETS))
        self.assertEqual(set(shards), {row["offerId"] for row in ALL_TARGETS})

    def test_no_target_quota_and_exact_table_digest(self):
        binding = copy.deepcopy(BINDING)
        binding["targets"] = [target(str(910000 + index)) for index in range(137)]
        binding["census"] = len(binding["targets"])
        binding["targetBindingsSha256"] = hashlib.sha256(json.dumps(binding["targets"], separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()
        union = []
        for worker in range(4):
            binding["workerIndex"] = worker
            union.extend(MODULE["checked_binding"](binding))
        self.assertEqual(len(union), 137)
        binding["targetBindingsSha256"] = "0" * 64
        with self.assertRaisesRegex(MODULE["ObservationError"], PREFIX + "target_digest"):
            MODULE["checked_binding"](binding)

    def test_retry_requires_hash_exact_queue_response_and_stops_after_five_attempts(self):
        # Explicit synthetic queue fixture: substitute only the reviewed body hash
        # in test function globals; production code retains its fixed real hash.
        body = b"OFFLINE QUEUE FIXTURE".ljust(189, b".")
        namespace = MODULE["queue_response"].__globals__
        original = namespace["QUEUE_SHA"]
        namespace["QUEUE_SHA"] = hashlib.sha256(body).hexdigest()
        self.addCleanup(namespace.__setitem__, "QUEUE_SHA", original)
        observed = []
        def observe(item):
            observed.append(item["offerId"])
            return {"offerId": item["offerId"], "sourceOfferId": item["sourceOfferId"],
                    "requestUrl": item["sourceUrl"], "httpStatus": 503, "contentType": "text/html",
                    "bodyBytes": len(body), "bodySha256": hashlib.sha256(body).hexdigest()}, body
        commands = [{"id": index + 1, "method": "observe", "params": {"offerId": TARGETS[0]["offerId"]}} for index in range(6)]
        commands.append({"id": 7, "method": "close", "params": {}})
        output = io.BytesIO()
        code = MODULE["serve"](io.BytesIO(b"".join(json.dumps(row).encode() + b"\n" for row in commands)),
                               output, BINDING, BINDING_SHA, observe=observe)
        self.assertEqual(code, 0)
        self.assertEqual(len(observed), 5)
        self.assertIn((PREFIX + "already_attempted").encode(), output.getvalue())
        sample = observe(TARGETS[0])[0]
        for patch in [{"httpStatus": 403}, {"httpStatus": 429}, {"contentType": "text/plain"},
                      {"bodyBytes": 188}, {"bodySha256": "0" * 64}]:
            self.assertFalse(MODULE["queue_response"]({**sample, **patch}))

    def test_full_14600_census_closes_each_3650_id_shard_with_a_bounded_exact_receipt(self):
        all_targets = [target(str(920000 + index)) for index in range(14600)]
        binding = copy.deepcopy(BINDING)
        binding["targets"], binding["census"] = all_targets, len(all_targets)
        binding["targetBindingsSha256"] = hashlib.sha256(json.dumps(all_targets, separators=(",", ":")).encode()).hexdigest()
        total = 0
        for worker in range(4):
            binding["workerIndex"] = worker
            shard = MODULE["checked_binding"](binding)
            self.assertEqual(len(shard), 3650)
            commands = [{"id": index + 1, "method": "observe", "params": {"offerId": row["offerId"]}}
                        for index, row in enumerate(shard)]
            commands.append({"id": len(shard) + 1, "method": "close", "params": {}})
            code, rows, seen = self.serve(commands, binding=binding)
            self.assertEqual(code, 0)
            self.assertEqual(rows[-1]["result"], close_receipt(seen))
            self.assertEqual(len(seen), 3650)
            self.assertLess(len(json.dumps(rows[-1]).encode()), 8192)
            total += len(seen)
        self.assertEqual(total, 14600)

    def test_empty_worker_shard_has_count_zero_and_sha_of_empty_id_array(self):
        binding = copy.deepcopy(BINDING)
        binding["targets"] = [ALL_TARGETS[0]]
        binding["census"] = 1
        binding["workerIndex"] = 3
        binding["targetBindingsSha256"] = hashlib.sha256(json.dumps(binding["targets"], separators=(",", ":")).encode()).hexdigest()
        self.assertEqual(MODULE["checked_binding"](binding), [])
        code, rows, seen = self.serve([{"id": 1, "method": "close", "params": {}}], binding=binding)
        self.assertEqual(code, 0)
        self.assertEqual(rows[-1]["result"], close_receipt([]))
        self.assertEqual(seen, [])


if __name__ == "__main__":
    unittest.main()

"""Offline supervisor gates using the actual pinned Node and real descendants.

The test bundle performs no source/storage/network operation. Its stubborn
child makes EOF, signal, and deadline cleanup observable at the OS boundary.
"""
import hashlib
import copy
import importlib.util
import json
import os
import pathlib
import select
import shutil
import signal
import subprocess
import sys
import time
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
HOST = ROOT / "scripts/catalog-next/georgia-complete-source-host.py"
spec = importlib.util.spec_from_file_location("georgia_source_supervisor", HOST)
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)


def encoded(value):
    return (json.dumps(value, separators=(",", ":")) + "\n").encode()


def sha(value):
    return hashlib.sha256(value).hexdigest()


def binding_for(bodies):
    identity = {"runId": "909", "attempt": "1", "revision": "b" * 40}
    return {"version": 1, "identity": identity,
            "invocation": {"version": 1, "event": "push", "sourceSha": identity["revision"],
                           "approvedSourceSha": "a" * 40, "markerPath": host.MARKER},
            "workflow": host.WORKFLOW, "job": "collect", "operation": host.OPERATION,
            "nodeVersion": host.NODE_VERSION, "sourceManifestSha256": "c" * 64,
            "files": [{"name": name, "bytes": len(body), "sha256": sha(body)}
                      for name, body in zip(host.NAMES, bodies)]}


def autopapa_cycle_binding(binding):
    revision = binding["identity"]["revision"]
    return {**binding, "version": 2, "captureMode": "autopapa-only-v1", "workflow": host.CYCLE_WORKFLOW,
            "job": "cycle", "operation": host.CYCLE_OPERATION, "files": binding["files"][:3],
            "invocation": {"version": 1, "event": "schedule", "sourceSha": revision,
                           "approvedSourceSha": revision, "action": "cycle"}}


class ContractTests(unittest.TestCase):
    def setUp(self):
        self.binding = binding_for([b"x"] * 4)
        self.package = sha(encoded(self.binding))

    def test_package_rejects_foreign_workflow_paths_and_reruns(self):
        for field, value in [("workflow", "foreign"), ("job", "publish"), ("operation", "arbitrary")]:
            changed = {**self.binding, field: value}
            with self.assertRaises(host.SourceError):
                host.validate_binding(changed)
        changed = {**self.binding, "files": [dict(row) for row in self.binding["files"]]}
        changed["files"][1]["name"] = "../worker.mjs"
        with self.assertRaises(host.SourceError):
            host.validate_binding(changed)
        changed = {**self.binding, "identity": {**self.binding["identity"], "attempt": "2"}}
        with self.assertRaises(host.SourceError):
            host.validate_binding(changed)

    def test_native_nonce_reply_is_exact_and_one_use(self):
        request = {"kind": "authorize", "sequence": 1, "nonce": "d" * 64, "sourceId": None,
                   "identity": self.binding["identity"], "packageSha256": self.package}
        host.authority_request(request, self.binding, self.package, 0, set())
        with self.assertRaises(host.SourceError):
            host.authority_request(request, self.binding, self.package, 0, {request["nonce"]})
        reply = {"kind": "authority", "sequence": 1, "nonce": request["nonce"], "identity": request["identity"],
                 "packageSha256": self.package, "allowed": True, "checkedAt": "2026-12-06T03:00:00.000Z"}
        host.authority_reply(reply, request, self.binding, self.package)
        for field, value in [("sequence", 2), ("nonce", "e" * 64), ("allowed", False), ("packageSha256", "f" * 64)]:
            with self.assertRaises(host.SourceError):
                host.authority_reply({**reply, field: value}, request, self.binding, self.package)
        with self.assertRaises(host.SourceError):
            host.authority_reply(reply, None, self.binding, self.package)

    def test_cycle_finalize_never_has_a_capture_profile(self):
        changed = {**self.binding, "workflow": host.CYCLE_WORKFLOW, "job": "cycle", "operation": host.CYCLE_OPERATION,
                   "invocation": {"version": 1, "event": "schedule", "sourceSha": self.binding["identity"]["revision"],
                                  "approvedSourceSha": self.binding["identity"]["revision"], "action": "cycle"}}
        host.validate_binding(changed)
        changed["invocation"]["action"] = "finalize"
        with self.assertRaises(host.SourceError):
            host.validate_binding(changed)

    def test_private_lease_capability_is_cycle_only_and_bound_to_actual_owner(self):
        pin = {"owner": self.binding["identity"], "epoch": 7, "nonce": "e" * 32}
        with self.assertRaises(host.SourceError):
            host.validate_cycle_lease(self.binding, pin)
        host.validate_cycle_lease(self.binding, None)
        cycle = {**self.binding, "workflow": host.CYCLE_WORKFLOW}
        host.validate_cycle_lease(cycle, pin)
        for changed in (None, {**pin, "epoch": 0}, {**pin, "owner": {**pin["owner"], "runId": "910"}},
                        {**pin, "nonce": "not-a-native-lease"}, {**pin, "extra": True}):
            with self.assertRaises(host.SourceError):
                host.validate_cycle_lease(cycle, changed)

    def test_native_ack_timestamp_is_an_exact_current_response_field(self):
        self.assertTrue(host.iso("2026-12-06T03:00:00.000Z"))
        for value in (None, 123, "2026-12-06", "2026-13-06T03:00:00.000Z", "2026-12-06T03:00:00Z"):
            self.assertFalse(host.iso(value))

    def test_autopapa_profile_has_exact_three_files_and_no_myauto_or_lease_authority(self):
        value = {**self.binding, "workflow": host.AUTOPAPA_WORKFLOW, "operation": host.AUTOPAPA_OPERATION,
                 "invocation": {**self.binding["invocation"], "markerPath": host.AUTOPAPA_MARKER},
                 "files": self.binding["files"][:3]}
        host.validate_binding(value)
        host.validate_cycle_lease(value, None)
        with self.assertRaises(host.SourceError):
            host.validate_cycle_lease(value, {"owner": value["identity"], "epoch": 1, "nonce": "a" * 32})
        with self.assertRaises(host.SourceError):
            host.validate_binding({**value, "files": self.binding["files"]})
        with self.assertRaises(host.SourceError):
            host.validate_binding({**value, "invocation": self.binding["invocation"]})
        package = sha(encoded(value))
        request = {"kind": "authorize", "sequence": 1, "nonce": "d" * 64, "sourceId": host.IDS[0],
                   "identity": value["identity"], "packageSha256": package}
        host.authority_request(request, value, package, 0, set())
        with self.assertRaises(host.SourceError):
            host.authority_request({**request, "sourceId": host.IDS[1]}, value, package, 0, set())

    def test_autopapa_cycle_has_strict_v2_mode_three_files_and_required_owner_lease(self):
        value = autopapa_cycle_binding(self.binding)
        host.validate_binding(value)
        pin = {"owner": value["identity"], "epoch": 7, "nonce": "fa" * 16}
        host.validate_cycle_lease(value, pin)
        for change in ({"version": 1}, {"version": 3}, {"captureMode": "full"}, {"workflow": host.AUTOPAPA_WORKFLOW},
                       {"job": "collect"}, {"operation": host.AUTOPAPA_OPERATION}, {"files": self.binding["files"]},
                       {"invocation": {**value["invocation"], "action": "finalize"}}):
            with self.subTest(change=list(change)):
                with self.assertRaises(host.SourceError):
                    host.validate_binding({**value, **change})
        missing = copy.deepcopy(value)
        del missing["captureMode"]
        with self.assertRaises(host.SourceError):
            host.validate_binding(missing)
        for invalid in (None, {**pin, "epoch": 0}, {**pin, "owner": {**pin["owner"], "runId": "910"}}):
            with self.assertRaises(host.SourceError):
                host.validate_cycle_lease(value, invalid)
        package = sha(encoded(value))
        request = {"kind": "authorize", "sequence": 1, "nonce": "d" * 64, "sourceId": host.IDS[0],
                   "identity": value["identity"], "packageSha256": package}
        host.authority_request(request, value, package, 0, set())
        host.authority_request({**request, "sourceId": None}, value, package, 0, set())
        with self.assertRaises(host.SourceError):
            host.authority_request({**request, "sourceId": host.IDS[1]}, value, package, 0, set())


class ActualSupervisorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        node_path = pathlib.Path(shutil.which("node")).resolve()
        version = subprocess.check_output([str(node_path), "--version"], env={"PATH": "/usr/bin:/bin"})
        if version != (host.NODE_VERSION + "\n").encode():
            raise AssertionError("the native gate requires the exact pinned Node runtime")
        node = node_path.read_bytes()
        worker = b'''import readline from 'node:readline';import {spawn} from 'node:child_process';
const input=readline.createInterface({input:process.stdin});
input.once('line',line=>{const start=JSON.parse(line);const c=spawn('/usr/bin/python3',['-I','-B','-c','import signal,time;signal.signal(signal.SIGTERM,signal.SIG_IGN);print("ready",flush=True);time.sleep(60)'],{stdio:['ignore','pipe','ignore']});c.stdout.once('data',()=>{process.stdout.write(JSON.stringify({kind:'progress',value:{identity:start.binding.identity,packageSha256:start.packageSha256,workerPid:process.pid,descendantPid:c.pid,leaseSupplied:!!start.cycleLease,files:start.binding.files.length}})+'\\n');});setInterval(()=>{},1000);});
'''
        cls.bodies = [node, worker, b"# synthetic only\n", b"# synthetic only\n"]
        cls.binding = binding_for(cls.bodies)
        cls.package = sha(encoded(cls.binding))

    def readrow(self, process):
        self.assertTrue(select.select([process.stdout], [], [], 15)[0], "bounded protocol output")
        line = process.stdout.readline()
        self.assertTrue(line, "expected a protocol frame before EOF")
        return json.loads(line)

    def lifecycle(self, mode, autopapa=False, autopapa_cycle=False):
        binding, bodies = self.binding, self.bodies
        if autopapa_cycle:
            binding, bodies = autopapa_cycle_binding(binding), bodies[:3]
        elif autopapa:
            binding = {**binding, "workflow": host.AUTOPAPA_WORKFLOW, "operation": host.AUTOPAPA_OPERATION,
                       "invocation": {**binding["invocation"], "markerPath": host.AUTOPAPA_MARKER}, "files": binding["files"][:3]}
            bodies = bodies[:3]
        package = sha(encoded(binding))
        process = subprocess.Popen([sys.executable, "-I", "-B", str(HOST)], stdin=subprocess.PIPE,
                                   stdout=subprocess.PIPE, stderr=subprocess.PIPE, env={"PATH": "/usr/bin:/bin"})
        try:
            process.stdin.write(encoded({"kind": "package", "binding": binding, "packageSha256": package}))
            for body in bodies:
                process.stdin.write(body)
            process.stdin.flush()
            self.assertEqual(self.readrow(process)["kind"], "ready")
            start = {"kind": "start", "packageSha256": package,
                     "credentials": {"accessKeyId": "offline-access", "secretAccessKey": "OFFLINE_PRIVATE_TEST_SECRET"},
                     "budgetMs": 1500 if mode == "deadline" else 30000}
            if autopapa_cycle:
                start["cycleLease"] = {"owner": binding["identity"], "epoch": 7, "nonce": "fa" * 16}
            process.stdin.write(encoded(start))
            process.stdin.write(encoded({"kind": "liveness", "sequence": 1, "identity": binding["identity"], "packageSha256": package}))
            process.stdin.flush()
            progress = self.readrow(process)
            self.assertEqual(progress["kind"], "progress")
            self.assertEqual(progress["value"]["leaseSupplied"], autopapa_cycle)
            self.assertEqual(progress["value"]["files"], 3 if autopapa or autopapa_cycle else 4)
            pids = [progress["value"][name] for name in ["workerPid", "descendantPid"]]
            started = time.monotonic()
            if mode == "eof":
                process.stdin.close()
            elif mode == "signal":
                process.send_signal(signal.SIGTERM)
            result = self.readrow(process)
            process.wait(timeout=8)
            self.assertEqual(result["kind"], "failure")
            self.assertEqual(process.returncode, 1)
            self.assertEqual(result["cleanup"], {"workerExited": True, "descendantsReaped": True, "temporaryDirectoryRemoved": True})
            self.assertLess(time.monotonic() - started, 8)
            self.assertNotIn("OFFLINE_PRIVATE_TEST_SECRET", json.dumps(result))
            for pid in pids:
                with self.assertRaises(ProcessLookupError):
                    os.kill(pid, 0)
        finally:
            if process.poll() is None:
                process.terminate()
                process.wait(timeout=8)
            for stream in (process.stdin, process.stdout, process.stderr):
                if not stream.closed:
                    stream.close()

    def test_upstream_eof_reaps_node_and_term_ignoring_descendant(self):
        self.lifecycle("eof")

    def test_sigterm_reaps_node_and_term_ignoring_descendant(self):
        self.lifecycle("signal")

    def test_hard_deadline_reaps_node_and_term_ignoring_descendant(self):
        self.lifecycle("deadline")

    def test_autopapa_three_file_eof_reaps_node_and_term_ignoring_descendant(self):
        self.lifecycle("eof", autopapa=True)

    def test_autopapa_cycle_passes_private_lease_and_reaps_after_upstream_eof(self):
        self.lifecycle("eof", autopapa_cycle=True)

    def test_autopapa_cycle_passes_private_lease_and_reaps_after_deadline(self):
        self.lifecycle("deadline", autopapa_cycle=True)


if __name__ == "__main__":
    unittest.main()

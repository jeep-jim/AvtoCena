"""Offline transport regression tests for the two fixed REG observers."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


HELPER = Path(__file__).resolve().parents[1] / "scripts/operations/observe-reg-catalog.sh"
FAKE_SSH = r"""
import json
import os
from pathlib import Path
import sys
log = Path(os.environ["REG_READ_CALLS"])
attempt = len(log.read_text().splitlines()) + 1 if log.exists() else 1
with log.open("a") as stream:
    stream.write(json.dumps([sys.argv[1:], sys.stdin.read()]) + "\n")
case = os.environ["REG_READ_CASE"]
if case == "host_key":
    print("Host key verification failed.", file=sys.stderr)
    sys.exit(255)
if case == "remote_exit":
    print("remote observer failed", file=sys.stderr)
    sys.exit(17)
if case in ("reset", "exhausted", "partial") and (attempt == 1 or case == "exhausted"):
    print("kex_exchange_identification: read: Connection reset by peer", file=sys.stderr)
    if case == "partial":
        print('{"stale":true}')
    sys.exit(255)
print('{"observed":true}')
"""


class RegObserverTransportTest(unittest.TestCase):
    def observe(self, mode, scenario):
        with tempfile.TemporaryDirectory(prefix="reg-observer-test-") as directory:
            root = Path(directory)
            program_root = root / "scripts" / "catalog-next"
            program_root.mkdir(parents=True)
            (program_root / "china-live.py").write_text("china observer test input")
            (program_root / "aleado-live-observe.py").write_text("aleado observer test input")
            ssh = root / "ssh"
            ssh.write_text(f"#!{sys.executable}\n" + FAKE_SSH)
            ssh.chmod(0o700)
            calls = root / "calls.jsonl"
            env = dict(os.environ, REG_READ_CASE=scenario, REG_READ_CALLS=str(calls),
                       RUNNER_TEMP=str(root), PATH=f"{root}:{os.environ['PATH']}")
            result = subprocess.run(["bash", str(HELPER), mode, "key", "known-hosts", "root@192.0.2.1"],
                                    cwd=root, env=env, capture_output=True, text=True, timeout=10)
            trace = [json.loads(line) for line in calls.read_text().splitlines()]
            self.assertFalse(list(root.glob("reg-observer.*")))
            return result, trace

    def test_reset_retries_the_same_china_observer_once(self):
        result, trace = self.observe("china", "reset")
        self.assertEqual(result.returncode, 0)
        self.assertEqual(json.loads(result.stdout), {"observed": True})
        self.assertEqual(len(trace), 2)
        self.assertEqual(trace[0], trace[1])
        self.assertEqual(trace[0][0][-1], "timeout 75 python3 -I - observe")
        self.assertIn("StrictHostKeyChecking=yes", trace[0][0])
        self.assertEqual(trace[0][1], "china observer test input")

    def test_successful_aleado_observer_runs_once(self):
        result, trace = self.observe("aleado", "ok")
        self.assertEqual(result.returncode, 0)
        self.assertEqual(len(trace), 1)
        self.assertEqual(trace[0][0][-1], "timeout 75 python3 -I -")
        self.assertEqual(trace[0][1], "aleado observer test input")

    def test_exhaustion_preserves_transport_failure(self):
        result, trace = self.observe("china", "exhausted")
        self.assertEqual(result.returncode, 255)
        self.assertEqual(len(trace), 2)
        self.assertEqual(result.stdout, "")
        self.assertIn("Connection reset", result.stderr)

    def test_application_error_host_key_failure_and_partial_output_are_not_retried(self):
        for scenario, status in (("remote_exit", 17), ("host_key", 255), ("partial", 255)):
            with self.subTest(scenario=scenario):
                result, trace = self.observe("aleado", scenario)
                self.assertEqual(result.returncode, status)
                self.assertEqual(len(trace), 1)
                self.assertEqual(result.stdout, "")


if __name__ == "__main__":
    unittest.main()

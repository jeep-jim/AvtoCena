"""Exercise the production transport with a local fake SSH client."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


HELPER = Path(__file__).resolve().parents[1] / "scripts/operations/aleado-ssh-once.sh"
FAKE_SSH = r"""
import json, os, pathlib, sys
args = sys.argv[1:]
log = pathlib.Path(os.environ["AVTO_FAKE_LOG"])
kind = "master" if "-fNT" in args else "command"
old = [json.loads(line) for line in log.read_text().splitlines()] if log.exists() else []
with log.open("a") as output:
    output.write(json.dumps({"kind":kind,"args":args}) + "\n")
scenario = os.environ["AVTO_FAKE_SCENARIO"]
if kind == "master":
    if scenario == "unreachable" or (scenario == "timeout_crlf" and not old):
        sys.stderr.write("ssh: connect to host 192.0.2.1 port 22: Connection timed out\r\n")
        sys.exit(255)
    if scenario == "identity":
        print("Host key verification failed.", file=sys.stderr)
        sys.exit(255)
    if (scenario == "closed" and not old) or scenario == "persistent":
        print("Connection closed by 192.0.2.1 port 22", file=sys.stderr)
        sys.exit(255)
    sys.exit(0)
print(sys.stdin.read(), end="")
sys.exit(255 if scenario == "remote_failure" else 0)
"""


class TransportTest(unittest.TestCase):
    def run_transport(self, scenario):
        with tempfile.TemporaryDirectory(prefix="aleado-transport-test-") as directory:
            root = Path(directory)
            ssh = root / "ssh"
            ssh.write_text(f"#!{sys.executable}\n" + FAKE_SSH)
            ssh.chmod(0o700)
            delay = root / "sleep"
            delay.write_text("#!/bin/sh\nexit 0\n")
            delay.chmod(0o700)
            script = root / "script.py"
            script.write_text("test payload\n")
            log = root / "transport.jsonl"
            env = dict(os.environ, PATH=str(root) + ":" + os.environ["PATH"],
                       AVTO_FAKE_LOG=str(log), AVTO_FAKE_SCENARIO=scenario,
                       RUNNER_TEMP=str(root))
            outcome = root / "outputs"
            env["ALEADO_RETRY_OUTPUT"] = str(outcome)
            execution = subprocess.run(
                ["bash", str(HELPER), "root@192.0.2.1", str(root / "known-hosts"), str(root / "key"), str(script)],
                env=env, capture_output=True, text=True, timeout=10,
            )
            if scenario == "unreachable":
                self.assertEqual(outcome.read_text(), "retry=true\n")
            else:
                self.assertFalse(outcome.exists())
            self.assertFalse(any(root.glob("aleado-ssh.*")))
            return execution, [json.loads(line) for line in log.read_text().splitlines()]

    def test_connection_closed_before_remote_command_is_retried(self):
        result, calls = self.run_transport("closed")
        self.assertEqual(result.returncode, 0)
        self.assertEqual([call["kind"] for call in calls], ["master", "master", "command"])
        self.assertEqual(result.stdout, "test payload\n")
        self.assertIn("StrictHostKeyChecking=yes", calls[0]["args"])
        self.assertIn("ProxyCommand=false", calls[-1]["args"])

    def test_exhaustion_finishes_without_remote_command(self):
        result, calls = self.run_transport("persistent")
        self.assertEqual(result.returncode, 255)
        self.assertEqual([call["kind"] for call in calls], ["master"] * 5)
        self.assertIn("Connection closed", result.stderr)

    def test_timeout_crlf_before_command(self):
        result, calls = self.run_transport("timeout_crlf")
        self.assertEqual(result.returncode, 0)
        self.assertEqual([call["kind"] for call in calls], ["master", "master", "command"])

    def test_defer_only_without_command(self):
        result,calls=self.run_transport("unreachable")
        self.assertEqual(result.returncode,0)
        self.assertEqual([call["kind"] for call in calls],["master"]*5)

    def test_host_key_error_is_not_retried(self):
        result, calls = self.run_transport("identity")
        self.assertEqual(result.returncode, 255)
        self.assertEqual([call["kind"] for call in calls], ["master"])
        self.assertIn("Host key verification failed", result.stderr)

    def test_remote_command_failure_never_resends_payload(self):
        result, calls = self.run_transport("remote_failure")
        self.assertEqual(result.returncode, 255)
        self.assertEqual([call["kind"] for call in calls], ["master", "command"])
        self.assertEqual(result.stdout, "test payload\n")


if __name__ == "__main__":
    unittest.main()

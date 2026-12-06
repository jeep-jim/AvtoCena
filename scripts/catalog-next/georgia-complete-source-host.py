"""Sealed, foreground Georgia source worker on the already pinned REG host.

Only the profile's three or four exact files enter a private temporary directory. The Node executable
is the native runner's verified binary; there is no host install, shell, npm,
catalog operation, detached worker, or caller-selected path/command. Every
authority frame is bound to the real native invocation and a one-use nonce.
"""
import ctypes
import datetime
import errno
import hashlib
import json
import os
import re
import select
import shutil
import signal
import subprocess
import sys
import tempfile
import time

NAMES = ("node", "worker.mjs", "autopapa.py", "myauto.py")
LIMITS = (192 * 1024 * 1024, 2 * 1024 * 1024, 128 * 1024, 128 * 1024)
IDS = ("autopapa_georgia_open", "myauto_georgia_list")
NODE_VERSION = "v24.22.3"
MAX_MS = 330 * 60 * 1000
MAX_LINE = 65536
WORKFLOW = "jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-complete-source.yml@refs/heads/main"
MARKER = ".github/market-runs/catalog-next-georgia-complete-source.json"
OPERATION = "collect-complete-georgia-saved-source-v1"
CYCLE_WORKFLOW = "jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-cycle.yml@refs/heads/main"
CYCLE_MARKER = ".github/market-runs/catalog-next-georgia-cycle.json"
CYCLE_OPERATION = "cycle-georgia-saved-catalog-v1"
AUTOPAPA_WORKFLOW = "jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-autopapa-source.yml@refs/heads/main"
AUTOPAPA_MARKER = ".github/market-runs/catalog-next-georgia-autopapa-source.json"
AUTOPAPA_OPERATION = "collect-georgia-autopapa-saved-source-v1"
AUTOPAPA_CYCLE_MODE = "autopapa-only-v1"
ENVIRONMENT = {"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"}


class SourceError(Exception):
    pass


def need(value, code):
    if not value:
        raise SourceError("georgia_host_source_" + code)


def exact(value, keys):
    return type(value) is dict and set(value) == set(keys)


def digest(value, size=64):
    return type(value) is str and re.fullmatch("[a-f0-9]{" + str(size) + "}", value) is not None


def positive(value):
    return type(value) is int and 0 < value <= 9007199254740991


def encoded(value):
    return json.dumps(value, separators=(",", ":"), ensure_ascii=False).encode("utf-8") + b"\n"


def send(row):
    raw = encoded(row)
    need(len(raw) <= MAX_LINE, "output_size")
    sys.stdout.buffer.write(raw)
    sys.stdout.buffer.flush()


def is_autopapa_cycle(value):
    return type(value) is dict and value.get("version") == 2 and value.get("captureMode") == AUTOPAPA_CYCLE_MODE and value.get("workflow") == CYCLE_WORKFLOW


def is_autopapa(value):
    return type(value) is dict and (value.get("workflow") == AUTOPAPA_WORKFLOW or is_autopapa_cycle(value))


def validate_binding(value):
    provider_cycle = type(value) is dict and value.get("version") == 2
    need(exact(value, ["version", *(["captureMode"] if provider_cycle else []), "identity", "invocation", "workflow", "job", "operation", "nodeVersion", "sourceManifestSha256", "files"])
         and (value["version"] == 1 or provider_cycle and is_autopapa_cycle(value))
         and value["nodeVersion"] == NODE_VERSION and digest(value["sourceManifestSha256"]), "binding")
    owner, invocation = value["identity"], value["invocation"]
    need(exact(owner, ["runId", "attempt", "revision"]) and type(owner["runId"]) is str
         and re.fullmatch("[1-9][0-9]*", owner["runId"]) is not None and owner["attempt"] == "1"
         and digest(owner["revision"], 40), "identity")
    need(type(invocation) is dict and invocation.get("version") == 1 and invocation.get("sourceSha") == owner["revision"]
         and digest(invocation.get("approvedSourceSha"), 40), "native_binding")
    autopapa_source = value["workflow"] == AUTOPAPA_WORKFLOW
    if value["workflow"] == WORKFLOW or autopapa_source:
        need(value["job"] == "collect" and value["operation"] == (AUTOPAPA_OPERATION if autopapa_source else OPERATION)
             and exact(invocation, ["version", "event", "sourceSha", "approvedSourceSha", "markerPath"])
             and invocation["event"] == "push" and invocation["approvedSourceSha"] != invocation["sourceSha"]
             and invocation["markerPath"] == (AUTOPAPA_MARKER if autopapa_source else MARKER), "native_binding")
    else:
        need(value["workflow"] == CYCLE_WORKFLOW and value["job"] == "cycle" and value["operation"] == CYCLE_OPERATION
             and invocation.get("action") == "cycle", "cycle_binding")
        if invocation.get("event") == "schedule":
            need(exact(invocation, ["version", "event", "sourceSha", "approvedSourceSha", "action"])
                 and invocation["approvedSourceSha"] == invocation["sourceSha"], "cycle_binding")
        elif invocation.get("event") == "workflow_dispatch":
            need(exact(invocation, ["version", "event", "sourceSha", "approvedSourceSha", "markerPath", "action"])
                 and invocation["markerPath"] is None and invocation["approvedSourceSha"] == invocation["sourceSha"], "cycle_binding")
        else:
            need(invocation.get("event") == "push" and exact(invocation, ["version", "event", "sourceSha", "approvedSourceSha", "markerPath", "action"])
                 and invocation["markerPath"] == CYCLE_MARKER and invocation["approvedSourceSha"] != invocation["sourceSha"], "cycle_binding")
    files = value["files"]
    need(type(files) is list and len(files) == (3 if is_autopapa(value) else 4), "files")
    for index, file in enumerate(files):
        need(exact(file, ["name", "bytes", "sha256"]) and file["name"] == NAMES[index]
             and positive(file["bytes"]) and file["bytes"] <= LIMITS[index] and digest(file["sha256"]), "files")
    return value


def validate_cycle_lease(binding, value):
    if binding["workflow"] != CYCLE_WORKFLOW:
        need(value is None, "cycle_lease_forbidden")
        return
    need(exact(value, ["owner", "epoch", "nonce"]) and value["owner"] == binding["identity"]
         and positive(value["epoch"]) and digest(value["nonce"], 32), "cycle_lease_binding")


def iso(value):
    if type(value) is not str or re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z", value) is None:
        return False
    try:
        return datetime.datetime.strptime(value, "%Y-%m-%dT%H:%M:%S.%fZ").isoformat(timespec="milliseconds") + "Z" == value
    except ValueError:
        return False


class Reader:
    def __init__(self, fd):
        self.fd, self.buffer = fd, bytearray()

    def more(self, deadline):
        while True:
            remaining = deadline - time.monotonic()
            need(remaining > 0, "bootstrap_timeout")
            if select.select([self.fd], [], [], min(0.25, remaining))[0]:
                raw = os.read(self.fd, 65536)
                need(raw, "eof")
                self.buffer.extend(raw)
                return

    def line(self, deadline):
        while b"\n" not in self.buffer:
            need(len(self.buffer) <= MAX_LINE, "input_size")
            self.more(deadline)
        end = self.buffer.index(10) + 1
        need(end <= MAX_LINE, "input_size")
        raw = bytes(self.buffer[:end])
        del self.buffer[:end]
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            raise SourceError("georgia_host_source_protocol") from None

    def part(self, remaining, deadline):
        if not self.buffer:
            self.more(deadline)
        length = min(remaining, len(self.buffer), 65536)
        raw = bytes(self.buffer[:length])
        del self.buffer[:length]
        return raw


def copy_files(reader, binding, directory, deadline):
    for index, file in enumerate(binding["files"]):
        target = os.path.join(directory, NAMES[index])
        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW
        fd = os.open(target, flags, 0o600)
        try:
            with os.fdopen(fd, "wb") as output:
                remaining = file["bytes"]
                while remaining:
                    raw = reader.part(remaining, deadline)
                    output.write(raw)
                    remaining -= len(raw)
                output.flush()
            actual = hashlib.sha256()
            with open(target, "rb") as retained:
                for raw in iter(lambda: retained.read(65536), b""):
                    actual.update(raw)
            need(actual.hexdigest() == file["sha256"], "file_digest")
            os.chmod(target, 0o500 if index == 0 else 0o400)
        except Exception:
            try:
                os.close(fd)
            except OSError:
                pass
            raise


def subreaper():
    libc = ctypes.CDLL(None, use_errno=True)
    need(libc.prctl(36, 1, 0, 0, 0) == 0, "subreaper")  # Linux PR_SET_CHILD_SUBREAPER


def group_exists(group):
    try:
        os.killpg(group, 0)
        return True
    except ProcessLookupError:
        return False


def terminate_and_reap(child):
    if child is None:
        return True
    group = child.pid
    for sig, seconds in [(signal.SIGTERM, 2.0), (signal.SIGKILL, 3.0)]:
        try:
            os.killpg(group, sig)
        except ProcessLookupError:
            pass
        until = time.monotonic() + seconds
        while time.monotonic() < until:
            try:
                child.poll()
                while True:
                    pid, _ = os.waitpid(-1, os.WNOHANG)
                    if pid == 0:
                        break
            except ChildProcessError:
                if not group_exists(group):
                    return True
            time.sleep(0.02)
    return False


def signal_failure(_signum, _frame):
    raise SourceError("georgia_host_source_signal_or_deadline")


def authority_request(row, binding, package_sha, sequence, nonces):
    source_ids = IDS[:1] if is_autopapa(binding) else IDS
    need(exact(row, ["kind", "sequence", "nonce", "sourceId", "identity", "packageSha256"])
         and row["kind"] == "authorize" and positive(row["sequence"]) and row["sequence"] == sequence + 1
         and digest(row["nonce"]) and row["nonce"] not in nonces and row["sourceId"] in (None, *source_ids)
         and row["identity"] == binding["identity"] and row["packageSha256"] == package_sha, "authority_request")


def authority_reply(row, pending, binding, package_sha):
    need(pending is not None and exact(row, ["kind", "sequence", "nonce", "identity", "packageSha256", "allowed", "checkedAt"])
         and row["kind"] == "authority" and row["sequence"] == pending["sequence"] and row["nonce"] == pending["nonce"]
         and row["identity"] == binding["identity"] and row["packageSha256"] == package_sha
         and row["allowed"] is True and iso(row["checkedAt"]), "authority_response")


def supervise(child, reader, binding, package_sha, deadline):
    sequence, nonces, pending, pending_at, result = 0, set(), None, None, None
    liveness_sequence, last_liveness = 0, time.monotonic()
    out = bytearray()
    stdout = child.stdout.fileno()
    os.set_blocking(stdout, False)
    while True:
        need(time.monotonic() < deadline, "deadline")
        # A liveness frame can only prevent process termination. It never
        # grants source/write authority or replaces a one-use native reply.
        need(time.monotonic() - last_liveness < 20, "native_channel_timeout")
        need(pending_at is None or time.monotonic() - pending_at < 30, "authority_timeout")
        ready = select.select([reader.fd, stdout], [], [], 0.25)[0]
        if reader.fd in ready:
            raw = os.read(reader.fd, 65536)
            need(raw, "eof")
            reader.buffer.extend(raw)
        while b"\n" in reader.buffer:
            end = reader.buffer.index(10) + 1
            need(end <= MAX_LINE, "input_size")
            row = json.loads(bytes(reader.buffer[:end]).decode("utf-8"))
            del reader.buffer[:end]
            if row.get("kind") == "liveness":
                need(exact(row, ["kind", "sequence", "identity", "packageSha256"])
                     and positive(row["sequence"]) and row["sequence"] == liveness_sequence + 1
                     and row["identity"] == binding["identity"] and row["packageSha256"] == package_sha, "liveness")
                liveness_sequence, last_liveness = row["sequence"], time.monotonic()
                continue
            authority_reply(row, pending, binding, package_sha)
            child.stdin.write(encoded(row))
            child.stdin.flush()
            pending, pending_at = None, None
        need(len(reader.buffer) <= MAX_LINE, "input_size")
        if stdout in ready:
            raw = os.read(stdout, 65536)
            if not raw:
                need(not out and result is not None and pending is None, "worker_closed")
                code = child.wait(timeout=10)
                need(code == (0 if result.get("passed") is True else 1), "worker_exit")
                return result
            out.extend(raw)
        while b"\n" in out:
            end = out.index(10) + 1
            need(end <= MAX_LINE, "output_size")
            row = json.loads(bytes(out[:end]).decode("utf-8"))
            del out[:end]
            need(result is None, "output_after_result")
            if row.get("kind") == "authorize":
                need(pending is None, "authority_pending")
                authority_request(row, binding, package_sha, sequence, nonces)
                sequence = row["sequence"]
                nonces.add(row["nonce"])
                pending, pending_at = row, time.monotonic()
                send(row)
            elif row.get("kind") == "progress":
                need(exact(row, ["kind", "value"]) and type(row["value"]) is dict
                     and row["value"].get("identity") == binding["identity"]
                     and row["value"].get("packageSha256") == package_sha, "progress")
                send(row)
            else:
                need(pending is None and exact(row, ["kind", "value"]) and row["kind"] == "worker_result"
                     and type(row["value"]) is dict and row["value"].get("identity") == binding["identity"]
                     and row["value"].get("packageSha256") == package_sha and type(row["value"].get("passed")) is bool,
                     "worker_result")
                result = row["value"]
                deadline = min(deadline, time.monotonic() + 10)
        need(len(out) <= MAX_LINE, "output_size")


def main():
    directory, child, result, error, package_sha = None, None, None, None, None
    cleanup = {"workerExited": False, "descendantsReaped": False, "temporaryDirectoryRemoved": False}
    for sig in (signal.SIGTERM, signal.SIGINT, signal.SIGHUP, signal.SIGALRM):
        signal.signal(sig, signal_failure)
    signal.setitimer(signal.ITIMER_REAL, 240)
    try:
        os.umask(0o077)
        reader = Reader(sys.stdin.fileno())
        deadline = time.monotonic() + 180
        initial = reader.line(deadline)
        need(exact(initial, ["kind", "binding", "packageSha256"]) and initial["kind"] == "package"
             and digest(initial["packageSha256"]), "package")
        binding, package_sha = validate_binding(initial["binding"]), initial["packageSha256"]
        need(hashlib.sha256(encoded(binding)).hexdigest() == package_sha, "package_digest")
        directory = tempfile.mkdtemp(prefix="avtocena-georgia-source-", dir="/tmp")
        need(os.path.realpath(directory) == directory and (os.stat(directory).st_mode & 0o777) == 0o700, "directory")
        copy_files(reader, binding, directory, deadline)
        node = os.path.join(directory, "node")
        version = subprocess.run([node, "--version"], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                 stderr=subprocess.DEVNULL, cwd=directory, env=ENVIRONMENT, timeout=10, check=True)
        need(version.stdout == (NODE_VERSION + "\n").encode("ascii"), "node_version")
        send({"kind": "ready", "packageSha256": package_sha, "nodeVersion": NODE_VERSION,
              "nodeSha256": binding["files"][0]["sha256"], "bundleSha256": binding["files"][1]["sha256"]})
        start = reader.line(time.monotonic() + 30)
        start_keys = ["kind", "packageSha256", "credentials", "budgetMs"]
        if binding["workflow"] == CYCLE_WORKFLOW:
            start_keys.append("cycleLease")
        need(exact(start, start_keys) and start["kind"] == "start"
             and start["packageSha256"] == package_sha and positive(start["budgetMs"]) and start["budgetMs"] <= MAX_MS, "start")
        validate_cycle_lease(binding, start.get("cycleLease"))
        credentials = start["credentials"]
        need(exact(credentials, ["accessKeyId", "secretAccessKey"]) and type(credentials["accessKeyId"]) is str
             and re.fullmatch("[A-Za-z0-9_+=./-]{1,256}", credentials["accessKeyId"]) is not None
             and type(credentials["secretAccessKey"]) is str and 0 < len(credentials["secretAccessKey"]) <= 1024
             and not any(c in credentials["secretAccessKey"] for c in "\r\n\x00"), "credentials")
        subreaper()
        deadline = time.monotonic() + start["budgetMs"] / 1000
        signal.setitimer(signal.ITIMER_REAL, start["budgetMs"] / 1000)
        child = subprocess.Popen([node, os.path.join(directory, "worker.mjs"), "--host-worker"],
                                 stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                 cwd=directory, env=ENVIRONMENT, start_new_session=True)
        private_start = {"kind": "start", "binding": binding, "packageSha256": package_sha,
                         "credentials": credentials, "budgetMs": start["budgetMs"]}
        if binding["workflow"] == CYCLE_WORKFLOW:
            private_start["cycleLease"] = start["cycleLease"]
        child.stdin.write(encoded(private_start))
        child.stdin.flush()
        result = supervise(child, reader, binding, package_sha, deadline)
    except SourceError as cause:
        error = str(cause)
    except Exception:
        error = "georgia_host_source_supervisor_failed"
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        for sig in (signal.SIGTERM, signal.SIGINT, signal.SIGHUP):
            signal.signal(sig, signal.SIG_IGN)
        try:
            reaped = terminate_and_reap(child)
            cleanup["workerExited"] = child is None or child.poll() is not None
            cleanup["descendantsReaped"] = reaped
            need(reaped and cleanup["workerExited"], "reaping_failed")
            if directory is not None:
                shutil.rmtree(directory)
            cleanup["temporaryDirectoryRemoved"] = directory is None or not os.path.lexists(directory)
            need(cleanup["temporaryDirectoryRemoved"], "cleanup_failed")
        except Exception:
            error = "georgia_host_source_cleanup_failed"
    try:
        if error is not None:
            send({"kind": "failure", "error": error, "packageSha256": package_sha, "cleanup": cleanup})
            return 1
        send({"kind": "result", "value": result, "packageSha256": package_sha, "cleanup": cleanup})
        return 0 if result["passed"] else 1
    except Exception:
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

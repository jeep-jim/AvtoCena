"""Read the accepted Aleado sections from the active REG web process."""

import fcntl
import json
import os
import re
import stat
import subprocess
import time
from pathlib import Path

ROOT = Path("/var/lib/avtocena-aleado")
PROXY = Path("/etc/nginx/conf.d/avtocena-prepare.conf")
MOUNT = "/run/avtocena-japan/current.sqlite"
LIMIT = 512 * 1024


class PublicSectionError(ValueError):
    pass


def require(condition):
    if not condition:
        raise ValueError("invalid Aleado observation")


def private_file(path, limit):
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as source:
        info = os.fstat(source.fileno())
        require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_size <= limit)
        data = source.read(limit + 1)
    require(len(data) <= limit)
    return data


def running_web(port):
    listing = subprocess.check_output(["docker", "ps", "-q"], timeout=10).decode().split()
    require(0 < len(listing) <= 100 and all(re.fullmatch(r"[a-f0-9]{12,64}", item) for item in listing))
    rows = json.loads(subprocess.check_output(["docker", "inspect", *listing], timeout=10))
    container, = [row for row in rows if any(
        binding.get("HostPort") == port
        for group in row["NetworkSettings"]["Ports"].values()
        for binding in group or []
    )]
    require(container["State"]["Running"])
    environment = container["Config"]["Env"]
    require("JAPAN_CATALOG_PROVIDER=aleado" in environment)
    release, = [item.removeprefix("AVTOCENA_RELEASE_SHA=") for item in environment
                if item.startswith("AVTOCENA_RELEASE_SHA=")]
    require(re.fullmatch(r"[a-f0-9]{40}", release))
    mount, = [item for item in container["Mounts"] if item["Destination"] == MOUNT]
    require(mount["Type"] == "bind" and mount["RW"] is False)
    database = Path(mount["Source"])
    require(database.parent.parent == ROOT and database.resolve(strict=True) == database and database.is_file())
    return container["Id"], release, database.parent / "section-times.json"


def site_json(path):
    response = subprocess.check_output([
        "curl", "-fsS", "--noproxy", "*", "--proto", "=https", "--max-time", "8",
        "--max-filesize", str(LIMIT), "--resolve", "avtocena.com:443:127.0.0.1",
        "--header", "Accept: application/json", "https://avtocena.com" + path,
    ], stderr=subprocess.DEVNULL, timeout=10)
    require(len(response) <= LIMIT)
    return json.loads(response)


def live_total(name, stock):
    try:
        value = site_json("/api/catalog/search?market=japan&stock=" + stock)
    except (OSError, ValueError, subprocess.SubprocessError):
        raise PublicSectionError(f"Aleado {name} public request failed") from None

    if not isinstance(value, dict):
        raise PublicSectionError(f"Aleado {name} public response invalid")
    total, items = value.get("total"), value.get("items")
    minimum = 0 if name == "trades" else 1
    prefix = "aleado-" + name + "-"
    if not (value.get("ok") is True and value.get("provider") == "aleado"
            and value.get("countIncomplete", False) is False and value.get("partial", False) is False
            and type(total) is int and total >= minimum
            and isinstance(items, list) and len(items) <= total and bool(items) == bool(total)
            and all(isinstance(row, dict) and isinstance(row.get("id"), str)
                    and row["id"].startswith(prefix) for row in items)):
        raise PublicSectionError(f"Aleado {name} public response invalid")
    return total

def observe():
    require(ROOT.resolve(strict=True) == ROOT)
    fd = os.open(ROOT / "import.lock", os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as lock:
        info = os.fstat(lock.fileno())
        require(stat.S_ISREG(info.st_mode) and info.st_uid == 0)
        try:
            fcntl.flock(lock, fcntl.LOCK_SH | fcntl.LOCK_NB)
        except BlockingIOError:
            return {"kind": "aleado-live-observation-v1", "status": "busy"}
        config = private_file(PROXY, 65536)
        port, = re.findall(rb"(?m)^\s*proxy_pass http://127\.0\.0\.1:(\d+);\s*$", config)
        port = port.decode()
        active = running_web(port)
        _, release, receipt = active
        original = private_file(receipt, 4096)
        times = json.loads(original)
        require(isinstance(times, dict))
        require(all(key in ("trades", "sold") and type(at) is int and 0 < at <= int(time.time())
                    for key, at in times.items()))
        require(site_json("/api/health")["releaseSha"] == release)
        sections = {
            name: {"publishedAt": times.get(name), "rows": live_total(name, stock)}
            for name, stock in (("trades", "trades"), ("sold", "auction"))
        }
        require(private_file(PROXY, 65536) == config and
                running_web(port) == active and private_file(receipt, 4096) == original)
        return {"kind": "aleado-live-observation-v1", "status": "observed",
                "provider": "aleado", "releaseSha": release, "sections": sections}


if __name__ == "__main__":
    try:
        print(json.dumps(observe(), separators=(",", ":")))
    except PublicSectionError as error:
        raise SystemExit(str(error)) from None
    except (OSError, ValueError, KeyError, AttributeError, TypeError, subprocess.SubprocessError):
        raise SystemExit("Aleado public observation unavailable") from None

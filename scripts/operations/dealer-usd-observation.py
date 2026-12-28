"""Read-only diagnostics for the deployed ProFinance USD reader."""

import json
import re
import subprocess
import sys
from pathlib import Path

PROXY = Path("/etc/nginx/conf.d/avtocena-prepare.conf")
HOST = "avtocena.com"
HEALTH = "https://avtocena.com/api/health"
MAX_HEALTH = 65536

# The same endpoint, User-Agent, SID match and USD ticker as the deployed reader.
# Never emit provider bytes, the session identifier or captured quote values.
SOURCE_PROBE = r"""
const widget = 'https://jq.profinance.ru/html/htmlquotes/';
const headers = {'User-Agent': 'Mozilla/5.0 (compatible; AvtoCena/1.0; +https://avtocena.com)'};
const signal = AbortSignal.timeout(12000);

async function responseText(url, init) {
  const response = await fetch(url, {...init, redirect:'manual', signal});
  if (!response.ok) {
    await response.body?.cancel();
    return {httpStatus: response.status};
  }
  const reader = response.body.getReader();
  const parts = [];
  let length = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > 512 * 1024) throw Error('response_size');
      parts.push(Buffer.from(part.value));
    }
    return {text: Buffer.concat(parts, length).toString('utf8')};
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function hasUsdQuote(text) {
  return text.split('\n').some(line => {
    const values = new Map(line.split(';').flatMap(part => {
      const delimiter = part.indexOf('=');
      return delimiter < 0 ? [] : [[part.slice(0, delimiter), part.slice(delimiter + 1)]];
    }));
    const price = values.get('LP') ?? '';
    const value = Math.abs(Number(price));
    return values.get('TICK') === 'USDRUB' && values.get('S') === 'USD/RUB'
      && /^\d{2}:\d{2}:\d{2}$/.test(values.get('T') ?? '')
      && /^[+-]?\d+(?:\.\d+)?$/.test(price) && value >= 1 && value <= 1000;
  });
}

let phase = 'session';
try {
  const session = await responseText(widget + 'site.jsp', {headers});
  const sid = session.text?.match(/qtable\.htm\?SID=([a-zA-Z0-9]{1,64})&/)?.[1];
  if (session.httpStatus) {
    console.log(JSON.stringify({phase, status:'http_error', httpStatus: session.httpStatus}));
  } else if (!sid) {
    console.log(JSON.stringify({phase, status:'session_marker_missing'}));
  } else {
    phase = 'quote';
    const result = await responseText(widget + 'q', {
      method:'POST', headers:{...headers,'Content-Type':'text/plain;charset=UTF-8'},
      body:'1;SID=' + sid + ';LP=;NCHL=;NCHPL=;SP=;S=USDRUB;\n',
    });
    if (result.httpStatus) {
      console.log(JSON.stringify({phase, status:'http_error', httpStatus: result.httpStatus}));
    } else {
      console.log(JSON.stringify({phase, status:hasUsdQuote(result.text) ? 'received' : 'usd_quote_missing'}));
    }
  }
} catch (error) {
  const known = new Set(['ENOTFOUND','EAI_AGAIN','ECONNRESET','ECONNREFUSED','ETIMEDOUT',
    'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_SOCKET','CERT_HAS_EXPIRED',
    'UNABLE_TO_VERIFY_LEAF_SIGNATURE','ERR_TLS_CERT_ALTNAME_INVALID']);
  const code = error?.cause?.code;
  const status = signal.aborted ? 'timeout' : error.message === 'response_size' ? 'response_size'
    : known.has(code) ? code : 'transport_error';
  console.log(JSON.stringify({phase, status}));
}
"""


def health(*, local=False):
    command = ["curl", "--silent", "--show-error", "--noproxy", "*", "--proto", "=https",
               "--connect-timeout", "4", "--max-time", "8", "--max-filesize", str(MAX_HEALTH),
               "--write-out", "\n%{http_code}"]
    if local:
        command += ["--resolve", HOST + ":443:127.0.0.1"]
    reply = subprocess.run([*command, HEALTH], capture_output=True, timeout=12, check=False)
    if reply.returncode:
        reason = {6: "dns", 7: "connect", 28: "timeout", 35: "tls", 60: "tls_certificate"}
        return {"status": reason.get(reply.returncode, "transport_error")}
    body, _, code = reply.stdout.rpartition(b"\n")
    status = int(code)
    if status != 200:
        return {"status": "http_error", "httpStatus": status}
    value = json.loads(body)
    release = value.get("releaseSha", "")
    if value.get("ok") is not True or not re.fullmatch(r"[a-f0-9]{40}", release):
        return {"status": "invalid_health"}
    return {"status": "ok", "releaseSha": release}


def active_container(config, release):
    port, = re.findall(rb"(?m)^\s*proxy_pass http://127\.0\.0\.1:(\d+);\s*$", config)
    ids = subprocess.check_output(["docker", "ps", "-q"], timeout=8).decode().split()
    if not 0 < len(ids) <= 100 or not all(re.fullmatch(r"[a-f0-9]{12,64}", item) for item in ids):
        raise ValueError("container inventory")
    containers = json.loads(subprocess.check_output(["docker", "inspect", *ids], timeout=8))
    container, = [item for item in containers if any(
        binding.get("HostPort") == port.decode()
        for bindings in item["NetworkSettings"]["Ports"].values()
        for binding in bindings or []
    )]
    if not container["State"]["Running"] or "AVTOCENA_RELEASE_SHA=" + release not in container["Config"]["Env"]:
        raise ValueError("active release changed")
    return container["Id"]


def observe(mode):
    if mode == "edge":
        return {"edge": health()}
    production = health(local=True)
    report = {"production": production, "source": {"status": "not_observed"}}
    if production["status"] != "ok":
        return report
    config = PROXY.read_bytes()
    release = production["releaseSha"]
    container = active_container(config, release)
    data = subprocess.check_output(["docker", "exec", "-i", container, "node", "--input-type=module", "-"],
                                   input=SOURCE_PROBE.encode(), stderr=subprocess.DEVNULL, timeout=20)
    if PROXY.read_bytes() != config or active_container(config, release) != container:
        raise ValueError("active release changed")
    report["source"] = json.loads(data)
    return report


if __name__ == "__main__":
    try:
        args = sys.argv[1:]
        if args not in (["edge"], ["production"]):
            raise ValueError("observation mode")
        result = observe(args[0])
        print(json.dumps({"kind": "dealer-usd-observation-v1", **result}, separators=(",", ":")))
    except (ValueError, KeyError, TypeError, OSError, subprocess.SubprocessError):
        print(json.dumps({"kind": "dealer-usd-observation-v1", "status": "observation_unavailable"}))
        raise SystemExit(1) from None

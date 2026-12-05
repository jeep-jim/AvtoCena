"""One fixed MyAuto listing API diagnostic GET. No host catalog capability.

Executed from the controller's exact reviewed bytes over pinned SSH. Bodies
leave this process as unparsed binary frames and are retained privately by the
controller before the existing observer can inspect their structure.
"""
import hashlib
import http.client
import json
import signal
import sys


MAX_BODY = 32 * 1024 * 1024
MAX_COMMAND = 2048
TIMEOUT_SECONDS = 25
READY_KIND = "georgia-myauto-api-host-ready-v1"
HEADERS = {
    "accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
    "accept-language": "en-US,en;q=0.9,ka;q=0.8",
    "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150 Safari/537.36",
}
SOURCES = {"myauto_georgia_list": ("api2.myauto.ge", "/en/products?TypeID=0&ForRent=0&Mans=&ProdYearFrom=2015&CurrencyID=3&MileageType=1&Page=1")}
CONTENT_TYPES = frozenset([
    "text/html", "application/xhtml+xml", "application/json",
    "application/ld+json", "text/plain", "application/octet-stream",
])


class ObservationError(Exception):
    pass


def need(condition, code):
    if not condition:
        raise ObservationError("georgia_myauto_api_host_" + code)


def exact(value, fields):
    return type(value) is dict and set(value) == set(fields)


def content_type(value):
    value = value.split(";", 1)[0].strip().lower() if type(value) is str else ""
    return value if value in CONTENT_TYPES else "other" if value else "missing"


def content_encoding(value):
    value = value.strip().lower() if type(value) is str else ""
    return value if value in ("identity", "gzip", "br", "deflate", "zstd") else "other" if value else "missing"


def deadline(_signum, _frame):
    raise TimeoutError("observation deadline")


def observe_source(source_id, connection_factory=http.client.HTTPSConnection):
    """No redirects, retry, proxy, cookies, authentication or body decoding."""
    need(type(source_id) is str and source_id in SOURCES, "source")
    host, target = SOURCES[source_id]
    connection = None
    previous_handler = signal.signal(signal.SIGALRM, deadline)
    signal.setitimer(signal.ITIMER_REAL, TIMEOUT_SECONDS)
    try:
        # HTTPSConnection uses the default verified TLS context. No environment
        # proxy, cookie jar or authentication handler exists in this transport.
        connection = connection_factory(host, 443, timeout=TIMEOUT_SECONDS)
        connection.request("GET", target, headers=dict(HEADERS))
        response = connection.getresponse()
        status = response.status
        need(type(status) is int and 100 <= status <= 599, "status")
        mime = content_type(response.getheader("content-type"))
        encoding = content_encoding(response.getheader("content-encoding"))
        locations = [value for name, value in response.getheaders() if name.lower() == "location"]
        need(len(locations) <= 4 and all(type(value) is str and len(value) <= 8192
             and all(ord(ch) >= 32 and ord(ch) != 127 for ch in value) for value in locations), "locations")
        raw = response.read(MAX_BODY + 1)
        need(type(raw) is bytes and len(raw) <= MAX_BODY, "response_size")
        need(getattr(response, "length", None) in (None, 0), "response_incomplete")
        return {
            "sourceId": source_id,
            "httpStatus": status,
            "contentType": mime,
            "contentEncoding": encoding,
            "locations": locations,
            "bodyBytes": len(raw),
            "bodySha256": hashlib.sha256(raw).hexdigest(),
        }, raw
    except ObservationError:
        raise
    except Exception:
        raise ObservationError("georgia_myauto_api_host_request_failed") from None
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, previous_handler)
        if connection is not None:
            try:
                connection.close()
            except Exception:
                pass


def send(output, value, body=b""):
    output.write(json.dumps(value, separators=(",", ":")).encode("ascii") + b"\n")
    if body:
        output.write(body)
    output.flush()


def serve(input_stream, output_stream, observe=observe_source):
    send(output_stream, {"version": 1, "kind": READY_KIND})
    sequence = 0
    attempted = []
    while True:
        raw = input_stream.readline(MAX_COMMAND + 1)
        if not raw:
            return 1
        request_id = None
        try:
            need(len(raw) <= MAX_COMMAND and raw.endswith(b"\n"), "command_size")
            command = json.loads(raw.decode("utf-8"))
            need(exact(command, ["id", "method", "params"]), "command")
            request_id = command["id"]
            need(type(request_id) is int and request_id == sequence + 1, "sequence")
            sequence = request_id
            method, params = command["method"], command["params"]
            if method == "close":
                need(exact(params, []), "params")
                send(output_stream, {"id": request_id, "ok": True,
                    "result": {"closed": True, "attemptedSources": attempted}})
                return 0
            need(method == "observe" and exact(params, ["sourceId"]), "method")
            source_id = params["sourceId"]
            need(type(source_id) is str and source_id in SOURCES, "source")
            need(source_id not in attempted, "already_attempted")
            # An unsuccessful request consumes its one permitted attempt too.
            attempted.append(source_id)
            metadata, body = observe(source_id)
            send(output_stream, {"id": request_id, "ok": True, "result": metadata}, body)
        except ObservationError as error:
            send(output_stream, {"id": request_id, "ok": False, "error": str(error)})
        except Exception:
            send(output_stream, {"id": request_id, "ok": False,
                "error": "georgia_myauto_api_host_protocol"})
            return 1


if __name__ == "__main__":
    raise SystemExit(serve(sys.stdin.buffer, sys.stdout.buffer))

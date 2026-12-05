"""Fixed public AutoPapa GET transport for a physical provider child capture.

The controller retains each binary response before deciding whether to advance
the observed next chain or retry a transient 502/503/504. This process never
parses the body. It independently limits retries to three HTTP attempts, checks
the prior response digests and enforces 30/90 second monotonic delays. No host
catalog operation, redirects, authentication, cookies or proxy exists here.
"""
import hashlib
import http.client
import json
import signal
import sys
import time


MAX_BODY = 32 * 1024 * 1024
MAX_COMMAND = 2048
MAX_INTEGER = 9007199254740991
TIMEOUT_SECONDS = 25
READY_KIND = "georgia-autopapa-provider-host-ready-v2"
HOST = "autopapa.ge"
QUERY_PREFIX = "/en/usd/search?order=date_desc&s%5Byear_from%5D=2015&show_comments=1&page="
HEADERS = {
    "accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
    "accept-language": "en-US,en;q=0.9,ka;q=0.8",
    "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150 Safari/537.36",
}
CONTENT_TYPES = frozenset(["text/html", "application/xhtml+xml", "application/json", "text/plain", "application/octet-stream"])
TRANSIENT_STATUSES = frozenset([502, 503, 504])
RETRY_DELAYS = (30, 90)


class SourceError(Exception):
    pass


def need(value, code):
    if not value:
        raise SourceError("georgia_autopapa_provider_host_" + code)


def exact(value, keys):
    return type(value) is dict and set(value) == set(keys)


def positive(value):
    return type(value) is int and 0 < value <= MAX_INTEGER


def encoded(value):
    return json.dumps(value, separators=(",", ":")).encode("ascii") + b"\n"


def deadline(_signum, _frame):
    raise TimeoutError("source deadline")


def request_page(page, connection_factory=http.client.HTTPSConnection):
    need(positive(page), "page")
    target = QUERY_PREFIX + str(page)
    previous_handler = signal.signal(signal.SIGALRM, deadline)
    signal.setitimer(signal.ITIMER_REAL, TIMEOUT_SECONDS)
    connection = None
    try:
        connection = connection_factory(HOST, 443, timeout=TIMEOUT_SECONDS)
        connection.request("GET", target, headers=dict(HEADERS))
        response = connection.getresponse()
        status = response.status
        need(type(status) is int and 100 <= status <= 599, "status")
        mime = str(response.getheader("content-type") or "").split(";", 1)[0].strip().lower()
        mime = mime if mime in CONTENT_TYPES else "other" if mime else "missing"
        body = response.read(MAX_BODY + 1)
        need(type(body) is bytes and len(body) <= MAX_BODY, "response_size")
        need(getattr(response, "length", None) in (None, 0), "response_incomplete")
        return {"sourceId": "autopapa_georgia_open", "pageNumber": page, "requestUrl": "https://" + HOST + target,
            "httpStatus": status, "contentType": mime, "bodyBytes": len(body), "bodySha256": hashlib.sha256(body).hexdigest()}, body
    except SourceError:
        raise
    except Exception:
        raise SourceError("georgia_autopapa_provider_host_request_failed") from None
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, previous_handler)
        if connection is not None:
            try:
                connection.close()
            except Exception:
                pass


def send(output, row, body=b""):
    output.write(encoded(row))
    output.write(body)
    output.flush()


def serve(input_stream, output_stream, request=request_page, monotonic=time.monotonic):
    send(output_stream, {"version": 2, "kind": READY_KIND})
    sequence, attempted_requests, last, failed, received_at = 0, 0, None, False, None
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
            need(positive(request_id) and request_id == sequence + 1, "sequence")
            sequence = request_id
            method, params = command["method"], command["params"]
            if method == "close":
                need(exact(params, []), "params")
                send(output_stream, {"id": request_id, "ok": True, "result": {"closed": True, "attemptedRequests": attempted_requests}})
                return 0
            need(method == "getPage" and exact(params, ["pageNumber", "attemptNumber", "requestSequence", "previousBodySha256", "previousMetadataSha256"]), "method")
            need(not failed, "already_failed")
            need(positive(params["pageNumber"]) and positive(params["attemptNumber"]) and positive(params["requestSequence"])
                and params["requestSequence"] == attempted_requests + 1, "request_sequence")
            if attempted_requests == 0:
                need(params["pageNumber"] == 1 and params["attemptNumber"] == 1, "page_sequence")
                need(params["previousBodySha256"] is None and params["previousMetadataSha256"] is None, "binding")
            else:
                need(last is not None, "previous_response")
                need(params["previousBodySha256"] == last["bodySha256"]
                    and params["previousMetadataSha256"] == hashlib.sha256(encoded(last)).hexdigest(), "binding")
                if last["httpStatus"] == 200:
                    need(params["pageNumber"] == last["pageNumber"] + 1 and params["attemptNumber"] == 1, "page_sequence")
                else:
                    need(last["httpStatus"] in TRANSIENT_STATUSES and last["attemptNumber"] < 3, "previous_response")
                    need(params["pageNumber"] == last["pageNumber"] and params["attemptNumber"] == last["attemptNumber"] + 1, "retry_sequence")
                    need(monotonic() - received_at >= RETRY_DELAYS[last["attemptNumber"] - 1], "retry_delay")
            attempted_requests += 1
            failed = True
            response, body = request(params["pageNumber"])
            last = {"sourceId": response["sourceId"], "pageNumber": params["pageNumber"], "attemptNumber": params["attemptNumber"],
                "requestSequence": attempted_requests, "requestUrl": response["requestUrl"], "httpStatus": response["httpStatus"],
                "contentType": response["contentType"], "bodyBytes": response["bodyBytes"], "bodySha256": response["bodySha256"]}
            received_at = monotonic()
            failed = last["httpStatus"] != 200 and not (last["httpStatus"] in TRANSIENT_STATUSES and last["attemptNumber"] < 3)
            send(output_stream, {"id": request_id, "ok": True, "result": last}, body)
        except SourceError as error:
            send(output_stream, {"id": request_id, "ok": False, "error": str(error)})
        except Exception:
            send(output_stream, {"id": request_id, "ok": False, "error": "georgia_autopapa_provider_host_protocol"})
            return 1


if __name__ == "__main__":
    raise SystemExit(serve(sys.stdin.buffer, sys.stdout.buffer))

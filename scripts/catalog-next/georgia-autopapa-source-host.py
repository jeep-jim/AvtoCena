"""Sequential ordinary public AutoPapa listing GETs, no host catalog APIs.

Only the fixed existing English/USD/2015 query is available. Controller must
retain and verify a page before its digest-bound next-page command. This host
does not parse HTML, follow redirects, use cookies/auth/proxies or retry GETs.
"""
import hashlib
import http.client
import json
import signal
import sys

MAX_BODY = 32 * 1024 * 1024
MAX_COMMAND = 2048
TIMEOUT_SECONDS = 25
READY_KIND = "georgia-autopapa-source-host-ready-v1"
HOST = "autopapa.ge"
QUERY_PREFIX = "/en/usd/search?order=date_desc&s%5Byear_from%5D=2015&show_comments=1&page="
HEADERS = {
    "accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
    "accept-language": "en-US,en;q=0.9,ka;q=0.8",
    "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150 Safari/537.36",
}
CONTENT_TYPES = frozenset(["text/html", "application/xhtml+xml", "application/json", "text/plain", "application/octet-stream"])


class SourceError(Exception):
    pass


def need(value, code):
    if not value:
        raise SourceError("georgia_autopapa_host_" + code)


def exact(value, keys):
    return type(value) is dict and set(value) == set(keys)


def deadline(_signum, _frame):
    raise TimeoutError("source deadline")


def request_page(page, connection_factory=http.client.HTTPSConnection):
    need(type(page) is int and 0 < page <= 9007199254740991, "page")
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
        raise SourceError("georgia_autopapa_host_request_failed") from None
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, previous_handler)
        if connection is not None:
            try:
                connection.close()
            except Exception:
                pass


def send(output, row, body=b""):
    output.write(json.dumps(row, separators=(",", ":")).encode("ascii") + b"\n")
    output.write(body)
    output.flush()


def serve(input_stream, output_stream, request=request_page):
    send(output_stream, {"version": 1, "kind": READY_KIND})
    sequence, attempted_pages, last, failed = 0, 0, None, False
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
                send(output_stream, {"id": request_id, "ok": True, "result": {"closed": True, "attemptedPages": attempted_pages}})
                return 0
            need(method == "getPage" and exact(params, ["pageNumber", "previousBodySha256", "previousMetadataSha256"]), "method")
            need(not failed, "already_failed")
            need(type(params["pageNumber"]) is int and params["pageNumber"] == attempted_pages + 1, "page_sequence")
            if attempted_pages == 0:
                need(params["previousBodySha256"] is None and params["previousMetadataSha256"] is None, "binding")
            else:
                need(last is not None and last["httpStatus"] == 200, "previous_response")
                expected = hashlib.sha256(json.dumps(last, separators=(",", ":")).encode("ascii") + b"\n").hexdigest()
                need(params["previousBodySha256"] == last["bodySha256"] and params["previousMetadataSha256"] == expected, "binding")
            attempted_pages += 1
            failed = True
            last, body = request(attempted_pages)
            failed = last["httpStatus"] != 200
            send(output_stream, {"id": request_id, "ok": True, "result": last}, body)
        except SourceError as error:
            send(output_stream, {"id": request_id, "ok": False, "error": str(error)})
        except Exception:
            send(output_stream, {"id": request_id, "ok": False, "error": "georgia_autopapa_host_protocol"})
            return 1


if __name__ == "__main__":
    raise SystemExit(serve(sys.stdin.buffer, sys.stdout.buffer))

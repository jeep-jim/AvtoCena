"""Fixed public AutoPapa GET transport for a physical provider child capture.

The controller retains each binary response before deciding whether to advance
the observed next chain or retry a transient 502/503/504. This process never
parses the body. The default profile independently limits retries to three HTTP
attempts and 30/90 second delays. One fixed profile permits five attempts only
after the exact known queue-full response, with 30/90/300/600 second monotonic
delays. No host catalog operation, redirects, authentication, cookies or proxy
exists here.
"""
import hashlib
import http.client
import json
import signal
import socket
import ssl
import sys
import time
from functools import partial


MAX_BODY = 32 * 1024 * 1024
MAX_COMMAND = 2048
MAX_INTEGER = 9007199254740991
TIMEOUT_SECONDS = 25
# The host queue profile allows a slow public page to finish in one GET.
# Its controller and frame watchdogs must outlive this whole-request alarm.
HOST_TIMEOUT_SECONDS = 75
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
QUEUE_RETRY_PROFILE = "autopapa-exact-queue-full-v1"
QUEUE_PROFILE_FLAG = "--retry-profile=" + QUEUE_RETRY_PROFILE
QUEUE_RETRY_DELAYS = (30, 90, 300, 600)
QUEUE_BODY_SHA256 = "f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4"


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


def checked_retry_profile(value):
    need(value is None or value == QUEUE_RETRY_PROFILE, "retry_profile")
    return value


def retry_profile_from_args(args):
    need(args == [] or args == [QUEUE_PROFILE_FLAG], "retry_profile")
    return QUEUE_RETRY_PROFILE if args else None


def retry_policy(response, profile):
    # These digests describe the exact bytes returned by request_page. This is
    # a restrictive next-command gate, not parsing or an autonomous HTTP retry.
    if (profile == QUEUE_RETRY_PROFILE and response["httpStatus"] == 503
            and response["contentType"] == "text/html" and response["bodyBytes"] == 189
            and response["bodySha256"] == QUEUE_BODY_SHA256):
        return 5, QUEUE_RETRY_DELAYS
    return 3, RETRY_DELAYS


def deadline(_signum, _frame):
    raise TimeoutError("source deadline")


def request_page(page, connection_factory=http.client.HTTPSConnection, *, retry_profile=None):
    need(positive(page), "page")
    timeout = HOST_TIMEOUT_SECONDS if checked_retry_profile(retry_profile) == QUEUE_RETRY_PROFILE else TIMEOUT_SECONDS
    target = QUERY_PREFIX + str(page)
    previous_handler = signal.signal(signal.SIGALRM, deadline)
    signal.setitimer(signal.ITIMER_REAL, timeout)
    connection = None
    try:
        connection = connection_factory(HOST, 443, timeout=timeout)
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
    except socket.gaierror:
        raise SourceError("georgia_autopapa_provider_host_request_dns") from None
    except ssl.SSLError:
        raise SourceError("georgia_autopapa_provider_host_request_tls") from None
    except TimeoutError:
        raise SourceError("georgia_autopapa_provider_host_request_timeout") from None
    except http.client.RemoteDisconnected:
        raise SourceError("georgia_autopapa_provider_host_request_closed") from None
    except ConnectionResetError:
        raise SourceError("georgia_autopapa_provider_host_request_reset") from None
    except http.client.IncompleteRead:
        raise SourceError("georgia_autopapa_provider_host_response_incomplete") from None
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


def serve(input_stream, output_stream, request=None, monotonic=time.monotonic, *, retry_profile=None):
    checked_retry_profile(retry_profile)
    if request is None:
        request = partial(request_page, retry_profile=retry_profile)
    ready = {"version": 2, "kind": READY_KIND}
    if retry_profile is not None:
        ready["retryProfile"] = retry_profile
    send(output_stream, ready)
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
                    maximum, delays = retry_policy(last, retry_profile)
                    need(last["httpStatus"] in TRANSIENT_STATUSES and last["attemptNumber"] < maximum, "previous_response")
                    need(params["pageNumber"] == last["pageNumber"] and params["attemptNumber"] == last["attemptNumber"] + 1, "retry_sequence")
                    need(monotonic() - received_at >= delays[last["attemptNumber"] - 1], "retry_delay")
            attempted_requests += 1
            failed = True
            response, body = request(params["pageNumber"])
            last = {"sourceId": response["sourceId"], "pageNumber": params["pageNumber"], "attemptNumber": params["attemptNumber"],
                "requestSequence": attempted_requests, "requestUrl": response["requestUrl"], "httpStatus": response["httpStatus"],
                "contentType": response["contentType"], "bodyBytes": response["bodyBytes"], "bodySha256": response["bodySha256"]}
            received_at = monotonic()
            maximum, _delays = retry_policy(last, retry_profile)
            failed = last["httpStatus"] != 200 and not (last["httpStatus"] in TRANSIENT_STATUSES and last["attemptNumber"] < maximum)
            send(output_stream, {"id": request_id, "ok": True, "result": last}, body)
        except SourceError as error:
            send(output_stream, {"id": request_id, "ok": False, "error": str(error)})
        except Exception:
            send(output_stream, {"id": request_id, "ok": False, "error": "georgia_autopapa_provider_host_protocol"})
            return 1


if __name__ == "__main__":
    try:
        profile = retry_profile_from_args(sys.argv[1:])
    except SourceError:
        raise SystemExit(2) from None
    raise SystemExit(serve(sys.stdin.buffer, sys.stdout.buffer, retry_profile=profile))

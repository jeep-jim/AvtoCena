"""One original MyAuto GET and at most one observed canonical redirect GET.

No caller-selected URL is accepted. The follow target is retained in memory
from the first HTTP response, not reconstructed by the controller. Both raw
response bodies and Location metadata travel only in the private SSH frame.
"""
import hashlib
import http.client
import json
import re
import signal
import sys
from urllib.parse import urljoin, urlsplit

MAX_BODY = 32 * 1024 * 1024
MAX_COMMAND = 2048
TIMEOUT_SECONDS = 25
READY_KIND = "georgia-myauto-redirect-host-ready-v1"
ORIGINAL_URL = "https://www.myauto.ge/en/main"
HEADERS = {
    "accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
    "accept-language": "en-US,en;q=0.9,ka;q=0.8",
    "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150 Safari/537.36",
}
CONTENT_TYPES = frozenset(["text/html", "application/xhtml+xml", "application/json",
    "application/ld+json", "text/plain", "application/octet-stream"])


class RedirectError(Exception):
    pass


def need(condition, code):
    if not condition:
        raise RedirectError("georgia_myauto_host_" + code)


def exact(value, fields):
    return type(value) is dict and set(value) == set(fields)


def redirect_target(status, location):
    """Ordinary canonical navigation only. No credentials or access challenge."""
    need(status in (301, 302, 303, 307, 308), "redirect_status")
    need(type(location) is str and 0 < len(location) <= 4096, "redirect_location")
    need(re.fullmatch(r"[\x21-\x7e]+", location) is not None and "\\" not in location, "redirect_characters")
    # Reject fragments/queries and encoding before URL normalization can hide
    # a token, dot segment, alternative separator or nonstandard authority.
    need(not any(value in location for value in ("?", "#", "%")), "redirect_components")
    need(re.search(r"(?:^|/)\.{1,2}(?:/|$)", location) is None, "redirect_path")
    if re.match(r"^[a-z][a-z0-9+.-]*:", location, re.I):
        need(re.match(r"^https://(?:www\.)?myauto\.ge(?:/|$)", location) is not None, "redirect_origin")
    if location.startswith("//"):
        need(re.match(r"^//(?:www\.)?myauto\.ge(?:/|$)", location) is not None, "redirect_origin")
    target = urlsplit(urljoin(ORIGINAL_URL, location))
    need(target.scheme == "https" and target.netloc in ("www.myauto.ge", "myauto.ge")
        and target.hostname in ("www.myauto.ge", "myauto.ge") and not target.port
        and not target.username and not target.password and not target.query and not target.fragment, "redirect_origin")
    target_path = target.path or "/"
    need(re.fullmatch(r"/[A-Za-z0-9/_-]*", target_path) is not None and "//" not in target_path, "redirect_path")
    # Only canonical forms of the original English public landing route.
    # Unknown routes remain private evidence, including every auth spelling.
    need(target_path in ("/", "/en", "/en/", "/en/main", "/en/main/"), "redirect_access_path")
    result = "https://" + target.netloc + target_path
    need(result != ORIGINAL_URL, "redirect_loop")
    return result


def deadline(_signum, _frame):
    raise TimeoutError("source deadline")


def get_response(url, sequence, connection_factory=http.client.HTTPSConnection):
    need(sequence in (1, 2), "sequence")
    if sequence == 1:
        need(url == ORIGINAL_URL, "request_scope")
    else:
        need(redirect_target(301, url) == url, "request_scope")
    target = urlsplit(url)
    previous_handler = signal.signal(signal.SIGALRM, deadline)
    signal.setitimer(signal.ITIMER_REAL, TIMEOUT_SECONDS)
    connection = None
    try:
        connection = connection_factory(target.hostname, 443, timeout=TIMEOUT_SECONDS)
        connection.request("GET", target.path, headers=dict(HEADERS))
        response = connection.getresponse()
        status = response.status
        need(type(status) is int and 100 <= status <= 599, "status")
        mime = str(response.getheader("content-type") or "").split(";", 1)[0].strip().lower()
        mime = mime if mime in CONTENT_TYPES else "other" if mime else "missing"
        locations = [value for name, value in response.getheaders() if name.lower() == "location"]
        # Preserve all duplicate values privately. Ambiguous Location cannot
        # authorize a follow, but the first response is still retained exactly.
        need(len(locations) <= 16 and all(type(value) is str and len(value) <= 4096 for value in locations), "location_size")
        raw = response.read(MAX_BODY + 1)
        need(type(raw) is bytes and len(raw) <= MAX_BODY, "response_size")
        need(getattr(response, "length", None) in (None, 0), "response_incomplete")
        return {"sourceId": "myauto_georgia_list", "sequence": sequence, "requestUrl": url,
            "httpStatus": status, "contentType": mime, "locations": locations,
            "bodyBytes": len(raw), "bodySha256": hashlib.sha256(raw).hexdigest()}, raw
    except RedirectError:
        raise
    except Exception:
        raise RedirectError("georgia_myauto_host_request_failed") from None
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
    output.write(body)
    output.flush()


def serve(input_stream, output_stream, request=get_response):
    send(output_stream, {"version": 1, "kind": READY_KIND})
    sequence = 0
    attempted = []
    initial = None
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
                send(output_stream, {"id": request_id, "ok": True, "result": {"closed": True, "attemptedSteps": attempted}})
                return 0
            if method == "initial":
                need(exact(params, []) and not attempted, "initial_scope")
                attempted.append("initial")
                metadata, body = request(ORIGINAL_URL, 1)
                initial = metadata
            elif method == "follow":
                need(exact(params, ["initialBodySha256", "initialMetadataSha256"]), "follow_scope")
                need(attempted == ["initial"] and initial is not None, "follow_state")
                expected = hashlib.sha256(json.dumps(initial, separators=(",", ":")).encode("ascii") + b"\n").hexdigest()
                need(params["initialBodySha256"] == initial["bodySha256"] and params["initialMetadataSha256"] == expected, "follow_binding")
                need(len(initial["locations"]) == 1, "redirect_location")
                url = redirect_target(initial["httpStatus"], initial["locations"][0])
                attempted.append("follow")
                metadata, body = request(url, 2)
            else:
                raise RedirectError("georgia_myauto_host_method")
            send(output_stream, {"id": request_id, "ok": True, "result": metadata}, body)
        except RedirectError as error:
            send(output_stream, {"id": request_id, "ok": False, "error": str(error)})
        except Exception:
            send(output_stream, {"id": request_id, "ok": False, "error": "georgia_myauto_host_protocol"})
            return 1


if __name__ == "__main__":
    raise SystemExit(serve(sys.stdin.buffer, sys.stdout.buffer))

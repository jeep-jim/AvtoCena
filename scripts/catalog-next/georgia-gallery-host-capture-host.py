"""All exact saved gallery URLs, captured from four disjoint host workers.

The reviewed controller binds this table before Python starts. Commands name
only one of its disjoint IDs. No source discovery, redirects, cookies, proxy,
storage credential, host catalog API or filesystem writer is present.
"""
import hashlib
import http.client
import json
import re
import signal
import sys
from urllib.parse import urlsplit

MAX_BODY = 4 * 1024 * 1024
MAX_COMMAND = 2048
TIMEOUT_SECONDS = 25
READY_KIND = "georgia-gallery-host-capture-ready-v1"
PARENT = {"generationId": "gen_georgia_47780624586_1",
          "manifestSha256": "017f9130f93045f906c19f486704bf27b7d8332f34c31102a817c93873a07910"}
QUEUE_SHA = "f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4"
WORKERS = 4
HEADERS = {
    "accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
    "accept-language": "en-US,en;q=0.9,ka;q=0.8",
    "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150 Safari/537.36",
}
CONTENT_TYPES = frozenset([
    "text/html", "application/xhtml+xml", "application/json", "application/ld+json",
    "text/plain", "application/octet-stream",
])


class ObservationError(Exception):
    pass


def need(value, code):
    if not value:
        raise ObservationError("georgia_gallery_capture_host_" + code)


def exact(value, fields):
    return type(value) is dict and set(value) == set(fields)


def live_parent(binding):
    pin = globals().get("LIVE_PARENT_SHA256")
    parent = binding["parent"]
    fields = ["kind", "generationId", "manifestSha256", "receiptSha256",
              "runId", "revision", "collectionSha256", "providerSha256", "census", "targetsSha256"]
    if type(parent) is not dict:
        return False
    if parent.get("kind") == "georgia-replay-gallery-v1":
        fields += ["sourceDescriptorSha256", "sourceRunId", "sourceRevision"]
        if (not exact(parent, fields) or any(type(parent[key]) is not str for key in fields[-3:])
                or parent["sourceRunId"] == parent["runId"]
                or not re.fullmatch(r"[1-9][0-9]*", parent["sourceRunId"])
                or not re.fullmatch(r"[a-f0-9]{40}", parent["sourceRevision"])
                or not re.fullmatch(r"[a-f0-9]{64}", parent["sourceDescriptorSha256"])):
            return False
    elif parent.get("kind") != "georgia-live-gallery-v1":
        return False
    return (type(pin) is str and exact(parent, fields)
            and parent["census"] == binding["census"] and parent["targetsSha256"] == binding["targetBindingsSha256"]
            and hashlib.sha256(json.dumps(parent, separators=(",", ":"), ensure_ascii=False).encode("utf-8")).hexdigest() == pin)


def checked_binding(binding):
    need(exact(binding, ["version", "kind", "parent", "census", "targetBindingsSha256", "workerIndex", "workers", "targets"])
         and type(binding["version"]) is int and binding["version"] == 1
         and binding["kind"] == "georgia-gallery-host-capture-targets-v1"
         and (live_parent(binding) or binding["parent"] == PARENT)
         and type(binding["workers"]) is int and binding["workers"] == WORKERS
         and type(binding["workerIndex"]) is int and 0 <= binding["workerIndex"] < WORKERS, "binding")
    targets = binding["targets"]
    need(type(targets) is list and type(binding["census"]) is int and binding["census"] > 0
         and len(targets) == binding["census"], "targets")
    need(hashlib.sha256(json.dumps(targets, separators=(",", ":"), ensure_ascii=False).encode("utf-8")).hexdigest()
         == binding["targetBindingsSha256"], "target_digest")
    seen_ids, seen_urls = set(), set()
    for target in targets:
        need(exact(target, ["sourceOfferId", "offerId", "sourceUrl"]), "target")
        source_id, offer_id, url = target["sourceOfferId"], target["offerId"], target["sourceUrl"]
        need(type(source_id) is str and re.fullmatch(r"[1-9][0-9]{4,31}", source_id)
             and offer_id == hashlib.sha256(("autopapa_georgia_open:" + source_id).encode("ascii")).hexdigest()[:24]
             and type(url) is str and len(url) <= 2048 and not re.search(r"[\x00-\x20\x7f\\]", url), "target")
        try:
            parsed = urlsplit(url)
        except ValueError:
            raise ObservationError("georgia_gallery_capture_host_target") from None
        match = re.fullmatch(r"/en/usd/[^/]+/[^/]+/([1-9][0-9]{4,31})/?", parsed.path)
        need(parsed.scheme == "https" and parsed.netloc == "autopapa.ge" and not parsed.query and not parsed.fragment
             and match is not None and match[1] == source_id and offer_id not in seen_ids and url not in seen_urls, "target")
        seen_ids.add(offer_id)
        seen_urls.add(url)
    return [target for index, target in enumerate(targets) if index % WORKERS == binding["workerIndex"]]


def queue_response(metadata):
    return metadata.get("httpStatus") == 503 and metadata.get("contentType") == "text/html" \
        and metadata.get("bodyBytes") == 189 and metadata.get("bodySha256") == QUEUE_SHA


def deadline(_signum, _frame):
    raise TimeoutError("observation deadline")


def observe_target(target, connection_factory=http.client.HTTPSConnection):
    connection = None
    previous_handler = signal.signal(signal.SIGALRM, deadline)
    signal.setitimer(signal.ITIMER_REAL, TIMEOUT_SECONDS)
    try:
        connection = connection_factory("autopapa.ge", 443, timeout=TIMEOUT_SECONDS)
        connection.request("GET", urlsplit(target["sourceUrl"]).path, headers=dict(HEADERS))
        response = connection.getresponse()
        status = response.status
        need(type(status) is int and 100 <= status <= 599, "status")
        mime = str(response.getheader("content-type") or "").split(";", 1)[0].strip().lower()
        mime = mime if mime in CONTENT_TYPES else "other" if mime else "missing"
        body = response.read(MAX_BODY + 1)
        need(type(body) is bytes and len(body) <= MAX_BODY, "response_size")
        need(getattr(response, "length", None) in (None, 0), "response_incomplete")
        return {"offerId": target["offerId"], "sourceOfferId": target["sourceOfferId"], "requestUrl": target["sourceUrl"],
                "httpStatus": status, "contentType": mime, "bodyBytes": len(body),
                "bodySha256": hashlib.sha256(body).hexdigest()}, body
    except ObservationError:
        raise
    except Exception:
        raise ObservationError("georgia_gallery_capture_host_request_failed") from None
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


def serve(input_stream, output_stream, binding, binding_sha, observe=observe_target):
    targets = checked_binding(binding)
    need(type(binding_sha) is str and re.fullmatch(r"[a-f0-9]{64}", binding_sha), "binding")
    by_id = {target["offerId"]: target for target in targets}
    send(output_stream, {"version": 1, "kind": READY_KIND, "bindingSha256": binding_sha})
    sequence, attempted, counts, prior = 0, [], {}, {}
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
                                    "result": {"closed": True, "attemptedRequests": len(attempted),
                                               "attemptedOfferIdsSha256": hashlib.sha256(json.dumps(
                                                   attempted, separators=(",", ":")).encode("ascii")).hexdigest()}})
                return 0
            need(method == "observe" and exact(params, ["offerId"]), "method")
            offer_id = params["offerId"]
            need(type(offer_id) is str and offer_id in by_id, "target")
            count = counts.get(offer_id, 0)
            need(count == 0 or count < 5 and queue_response(prior.get(offer_id, {})), "already_attempted")
            counts[offer_id] = count + 1
            prior.pop(offer_id, None)
            attempted.append(offer_id)
            metadata, body = observe(by_id[offer_id])
            prior[offer_id] = metadata
            send(output_stream, {"id": request_id, "ok": True, "result": metadata}, body)
        except ObservationError as error:
            send(output_stream, {"id": request_id, "ok": False, "error": str(error)})
        except Exception:
            send(output_stream, {"id": request_id, "ok": False,
                                "error": "georgia_gallery_capture_host_protocol"})
            return 1


if __name__ == "__main__":
    raise SystemExit(serve(sys.stdin.buffer, sys.stdout.buffer, BOUND_CAPTURE, BOUND_CAPTURE_SHA256))

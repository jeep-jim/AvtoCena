"""One fixed MyAuto access observation; no catalog, files or publication.

The reviewed controller may request page 1, then page 6 after a verified page 1.
Each process performs at most one GET. Only bounded aggregate metadata leaves
the process; response text, offer fields, headers and credentials never do.
"""
import datetime
import hashlib
import http.client
import json
import signal
import sys
import zlib

MAX_BODY = 32 * 1024 * 1024
TIMEOUT_SECONDS = 25
HOST = "api2.myauto.ge"
TARGET = "/en/products?TypeID=0&ForRent=0&Mans=&ProdYearFrom=2015&CurrencyID=3&MileageType=1&Page="
HEADERS = {
    "accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
    "accept-language": "en-US,en;q=0.9,ka;q=0.8",
    "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150 Safari/537.36",
}
MIME = frozenset(("text/html", "application/xhtml+xml", "application/json", "application/ld+json", "text/plain", "application/octet-stream"))
ENCODINGS = frozenset(("identity", "gzip", "br", "deflate", "zstd"))


def timestamp():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def category(value, choices, mime=False):
    value = value.split(";", 1)[0].strip().lower() if type(value) is str and mime else value.strip().lower() if type(value) is str else ""
    return value if value in choices else "other" if value else "missing"


def listing_metadata(raw, page, encoding):
    if encoding == "gzip":
        decoder = zlib.decompressobj(16 + zlib.MAX_WBITS)
        raw = decoder.decompress(raw, MAX_BODY + 1)
        if len(raw) > MAX_BODY or not decoder.eof or decoder.unconsumed_tail or decoder.unused_data:
            return None
    elif encoding not in ("identity", "missing"):
        return None
    value = json.loads(raw.decode("utf-8"))
    if type(value) is not dict or value.get("statusCode") != 1 or type(value.get("statusCode")) is not int or value.get("statusMessage") != "statusSuccess":
        return None
    data = value.get("data")
    if type(data) is not dict or type(data.get("items")) is not list or type(data.get("meta")) is not dict:
        return None
    rows, meta = data["items"], data["meta"]
    total, per, current, last = (meta.get(key) for key in ("total", "per_page", "current_page", "last_page"))
    if not all(type(number) is int and 0 <= number <= 9007199254740991 for number in (total, per, current, last)):
        return None
    if per < 1 or current != page or current > last or last != max(1, (total + per - 1) // per):
        return None
    expected = total - (current - 1) * per if current == last else per
    if expected < 0 or len(rows) != expected or not all(type(row) is dict for row in rows):
        return None
    return {"rows": len(rows), "total": total, "perPage": per, "currentPage": current, "lastPage": last}


def deadline(_signum, _frame):
    raise TimeoutError()


def observe(page, connection_factory=http.client.HTTPSConnection, clock=timestamp):
    if type(page) is not int or page not in (1, 6):
        raise ValueError("myauto_access_page")
    report = {"version": 1, "kind": "georgia-myauto-access-http-v1", "page": page,
              "startedAt": clock(), "observedAt": None, "requestAttempted": False,
              "httpStatus": None, "contentType": None, "contentEncoding": None,
              "bodyComplete": False, "bodyBytes": None, "bodySha256": None,
              "listing": None, "outcome": "transport_error"}
    connection = None
    previous = signal.signal(signal.SIGALRM, deadline)
    signal.setitimer(signal.ITIMER_REAL, TIMEOUT_SECONDS)
    try:
        # Default verified TLS, no proxy or cookie jar, no authentication,
        # redirects, retries, alternate host or response-selected URL.
        connection = connection_factory(HOST, 443, timeout=TIMEOUT_SECONDS)
        report["requestAttempted"] = True
        connection.request("GET", TARGET + str(page), headers=dict(HEADERS))
        response = connection.getresponse()
        status = response.status
        if type(status) is not int or not 100 <= status <= 599:
            return report
        report["httpStatus"] = status
        report["contentType"] = category(response.getheader("content-type"), MIME, True)
        report["contentEncoding"] = category(response.getheader("content-encoding"), ENCODINGS)
        raw = response.read(MAX_BODY + 1)
        if type(raw) is not bytes or len(raw) > MAX_BODY:
            report["outcome"] = "response_too_large"
            return report
        if getattr(response, "length", None) not in (None, 0):
            report["outcome"] = "response_incomplete"
            return report
        report.update(bodyComplete=True, bodyBytes=len(raw), bodySha256=hashlib.sha256(raw).hexdigest())
        if status != 200:
            report["outcome"] = {401: "unauthorized", 403: "forbidden", 429: "rate_limited"}.get(status,
                "redirect_not_followed" if 300 <= status < 400 else "http_not_successful")
            return report
        report["outcome"] = "unexpected_response"
        if report["contentType"] == "application/json":
            try:
                report["listing"] = listing_metadata(raw, page, report["contentEncoding"])
            except (ValueError, UnicodeError, zlib.error, RecursionError):
                pass
        if report["listing"] is not None:
            report["outcome"] = "listing_response"
        return report
    except TimeoutError:
        report["outcome"] = "request_timeout"
        return report
    except http.client.IncompleteRead:
        report["outcome"] = "response_incomplete"
        return report
    except Exception:
        report["outcome"] = "transport_error"
        return report
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, previous)
        if connection is not None:
            try:
                connection.close()
            except Exception:
                pass
        report["observedAt"] = clock()


def host_main(page):
    print(json.dumps(observe(page), ensure_ascii=True, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    # Only the SHA-bound bootstrap chooses the reviewed fixed page.
    sys.exit(2)

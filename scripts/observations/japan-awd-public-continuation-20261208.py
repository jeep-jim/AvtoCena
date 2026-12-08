#!/usr/bin/env python3
"""One real desktop AWD append after reviewed release acceptance; never runs on import."""
import asyncio
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import sys
import time
from urllib.parse import parse_qs, urlencode, urljoin, urlsplit, unquote

ORIGIN = "https://avtocena.com"
CITY = "Новокузнецк"
RELEASE = "8f04ee098658b4c0930f3c47e69a23040a8af462"
# Root binds the actual accepted successor run before enabling this observer.
ACCEPTED_RELEASE_RUN_ID = 48101083273
CALCULATION = "4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90"
URL = ORIGIN + "/cars/japan?" + urlencode({"drive": "awd", "sort": "totalRub", "city": CITY})
HERE = Path(os.environ.get("AVTOCENA_PUBLIC_OBSERVATION_OUTPUT", "/tmp/japan-awd-public-continuation-evidence"))
CHROME_BINARY = os.environ.get("AVTOCENA_PUBLIC_CHROME_BIN", "/usr/bin/google-chrome")
ID = re.compile(r"^ajes-[a-z0-9]+-[a-zA-Z0-9_-]+$")
ALLOWED_APIS = {"/api/catalog/search", "/api/catalog/brand-counts", "/api/catalog/models",
                "/api/catalog/colors", "/api/catalog/source-models", "/api/catalog/source-chassis"}


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def ids_digest(ids):
    return digest(json.dumps(ids, ensure_ascii=False, separators=(",", ":")).encode())


def need(value, code):
    if not value:
        raise ValueError("japan_browser_" + code)


def write_private(file, raw):
    fd = os.open(str(file), os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as output:
        output.write(raw)


def checked_catalog_url(raw, page=1):
    parsed = urlsplit(urljoin(ORIGIN, raw))
    q = parse_qs(parsed.query, keep_blank_values=True)
    need(parsed.scheme == "https" and parsed.netloc == "avtocena.com" and not parsed.fragment, "catalog_origin")
    need(parsed.path == "/cars/japan" or parsed.path == "/cars" and q.get("market") == ["japan"], "catalog_path")
    need(q.get("drive") == ["awd"] and q.get("city") == [CITY] and q.get("sort") == ["totalRub"], "query_preserved")
    need(q.get("page", ["1"]) == [str(page)] and not any(q.get(key) for key in ["make", "model", "chassis"]), "page_selection")
    need(set(q) <= {"market", "drive", "sort", "city", "page", "after"}, "query_keys")
    return q


async def observe():
    need(type(ACCEPTED_RELEASE_RUN_ID) is int and ACCEPTED_RELEASE_RUN_ID > 0, "acceptance_binding")
    from playwright.async_api import async_playwright
    need(os.environ.get("GITHUB_REPOSITORY_ID") == "1289722938"
         and os.environ.get("GITHUB_REF") == "refs/heads/work/japan-drive-public-continuation-20261208"
         and os.environ.get("GITHUB_EVENT_NAME") == "push"
         and os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
         and re.fullmatch(r"[a-f0-9]{40}", os.environ.get("GITHUB_SHA", "")) is not None, "invocation")
    HERE.mkdir(parents=True, exist_ok=True, mode=0o700)
    started_at = datetime.now(timezone.utc).isoformat()
    write_private(HERE / "attempt-started.json", json.dumps({"release": RELEASE, "startedAt": started_at}).encode())
    started = time.monotonic()
    deadline = started + 240
    report = {"version": 1, "kind": "japan-awd-real-desktop-append-v1", "expectedRelease": RELEASE,
              "acceptedReleaseRunId": ACCEPTED_RELEASE_RUN_ID, "invocation": {"runId": os.environ["GITHUB_RUN_ID"], "runAttempt": 1, "headSha": os.environ["GITHUB_SHA"]}, "startedAt": started_at, "city": CITY, "drive": "awd", "sort": "totalRub",
              "viewport": {"width": 1280, "height": 1000}, "passed": False,
              "siteRequests": 0, "apiRequests": 0, "maximumSiteRequests": 240, "maximumApiRequests": 20,
              "blocked": {"external": 0, "image": 0, "method": 0, "api": 0, "budget": 0},
              "mutatingRequestsSent": 0, "directSupplierRequests": 0, "authUsed": False, "syntheticVisitorIpUsed": False,
              "clicks": 0, "retries": 0, "browserObservations": [], "screenshots": [], "health": [],
              "javascriptErrors": 0, "imagesObserved": False,
              "sourceHashes": {"CatalogLoadMore.tsx": "d14b4146b314ccd19545766d2f525972f95bdc7e46587ea5127303a21a74942e",
                               "AjesCatalog.tsx": "ed4fe424f42ef21fe24b8bddf12e35274082e4d1839e7814d7a5c60ed1849156",
                               "catalog-load-more-action.tsx": "41b6c6ce7a71681686fd5eb3ba16f36aa669a31c64a9fcb61d3d623045cf0750"}}
    phase = "initial"
    browser = None
    page = None
    budget_exceeded = False

    def remaining(limit=20000):
        need(not budget_exceeded and time.monotonic() < deadline, "budget")
        return max(1, min(limit, int((deadline - time.monotonic()) * 1000)))

    def count_request(api):
        nonlocal budget_exceeded
        if time.monotonic() >= deadline or report["siteRequests"] >= 240 or api and report["apiRequests"] >= 20:
            budget_exceeded = True
            return False
        report["siteRequests"] += 1
        if api:
            report["apiRequests"] += 1
        return True

    async def screenshot(label):
        raw = await page.screenshot(full_page=True, timeout=remaining(15000))
        need(raw[:8] == b"\x89PNG\r\n\x1a\n", "screenshot")
        width, height = struct.unpack(">II", raw[16:24])
        need(len(raw) <= 16 * 1024 ** 2 and width == 1280 and 1000 <= height <= 32000, "screenshot_size")
        write_private(HERE / (label + ".png"), raw)
        report["screenshots"].append({"name": label + ".png", "sha256": digest(raw), "bytes": len(raw), "width": width, "height": height})

    async def checks(playwright):
        nonlocal browser, page, phase, budget_exceeded
        browser = await playwright.chromium.launch(headless=True, executable_path=CHROME_BINARY,
                                                  args=["--no-sandbox", "--disable-dev-shm-usage"])
        context = await browser.new_context(viewport={"width": 1280, "height": 1000},
                                            service_workers="block", color_scheme="light")
        await context.add_init_script("if(location.origin==='https://avtocena.com')localStorage.setItem('avtocena_theme','light')")

        async def route_request(route):
            request = route.request
            url = urlsplit(request.url)
            query = parse_qs(url.query)
            api = url.path.startswith("/api/")
            reason = None
            if url.scheme != "https" or url.netloc != "avtocena.com":
                reason = "external"
            elif request.method not in {"GET", "HEAD"}:
                reason = "method"
            elif request.resource_type == "image":
                reason = "image"
            elif api and not (url.path in ALLOWED_APIS and query.get("market") == ["japan"]):
                reason = "api"
            elif not count_request(api):
                reason = "budget"
            if reason:
                report["blocked"][reason] += 1
                await route.abort("blockedbyclient")
            else:
                await route.continue_()

        await context.route("**/*", route_request)

        async def health(label):
            need(count_request(True), "budget")
            response = await context.request.get(ORIGIN + "/api/health", timeout=remaining(15000), max_redirects=0, max_retries=0)
            raw = await response.body()
            need(response.status == 200 and len(raw) <= 65536, "health_http")
            value = json.loads(raw)
            need(value.get("ok") is True and value.get("releaseSha") == RELEASE and value.get("calculationVersion") == CALCULATION, "health_binding")
            report["health"].append({"label": label, "releaseSha": RELEASE, "calculationVersion": CALCULATION, "sha256": digest(raw)})

        phase = "health_before"
        await health(phase)
        page = await context.new_page()
        page.set_default_timeout(20000)
        page.set_default_navigation_timeout(90000)

        def page_error(_):
            report["javascriptErrors"] += 1

        page.on("pageerror", page_error)
        phase = "first_navigation"
        response = await page.goto(URL, wait_until="domcontentloaded", timeout=remaining(90000))
        need(response is not None and response.status == 200, "catalog_http")
        checked_catalog_url(page.url)
        await page.wait_for_function("() => document.querySelector('button[aria-label=\"Открыть фильтры\"]')?.disabled === false", timeout=remaining())
        list_selector = "main.ac-ajes-catalog [data-catalog-loaded-count]"
        await page.wait_for_function("selector => document.querySelector(selector)?.getAttribute('data-catalog-loaded-count') === '24'", arg=list_selector, timeout=remaining(90000))
        catalogue = page.locator(list_selector).first

        async def observed(label, expected):
            checked_catalog_url(page.url)
            need(await catalogue.get_attribute("data-catalog-loaded-count") == str(expected), "loaded_count")
            cards = catalogue.locator("article.ac-catalog-card")
            need(await cards.count() == expected, "card_count")
            data = await cards.evaluate_all("nodes => nodes.map(node => ({href:node.querySelector('a[href*=\"/cars/offer/\"]')?.getAttribute('href'), drive:node.querySelector('[data-japan-drive]')?.getAttribute('data-japan-drive')}))")
            ids = []
            for row in data:
                parsed = urlsplit(urljoin(ORIGIN, row.get("href") or ""))
                match = re.match(r"^/cars/offer/([^/]+)(?:/[^/]+)?$", parsed.path)
                need(parsed.scheme == "https" and parsed.netloc == "avtocena.com" and match is not None, "card_href")
                identifier = unquote(match.group(1))
                need(ID.fullmatch(identifier) and row.get("drive") == "awd", "card_classification")
                need(parse_qs(parsed.query).get("city", [CITY]) == [CITY], "card_city")
                ids.append(identifier)
            need(len(set(ids)) == expected, "duplicate")
            form = page.locator("form.ac-catalog-filter-panel")
            await form.wait_for(state="visible", timeout=remaining())
            values = await form.evaluate("form => {const p=new FormData(form);return Object.fromEntries(['market','drive','make','model','chassis'].map(k=>[k,p.get(k)]))}")
            need(values.get("market") == "japan" and values.get("drive") == "awd" and not any(values.get(k) for k in ["make", "model", "chassis"]), "filter_state")
            city = form.locator(".ac-catalog-city-filter button").first
            await page.wait_for_function("city => {const b=document.querySelector('form.ac-catalog-filter-panel .ac-catalog-city-filter button');return b?.getAttribute('aria-label')==='Выбрать город. Сейчас: '+city}", arg=CITY, timeout=remaining(10000))
            need((await city.inner_text()).strip() == CITY, "city_control")
            failure_texts = ["Показаны сохранённые автомобили.", "Полный список пока недоступен."]
            for text in failure_texts:
                matches = catalogue.get_by_text(text, exact=False)
                for index in range(await matches.count()):
                    need(not await matches.nth(index).is_visible(), "visible_source_error")
            for alert in await catalogue.locator('[role="alert"]').all():
                need(not await alert.is_visible(), "visible_alert")
            retry = catalogue.get_by_role("button", name="Повторить", exact=True)
            for index in range(await retry.count()):
                need(not await retry.nth(index).is_visible(), "retry_visible")
            report["browserObservations"].append({"label": label, "rows": expected, "uniqueRows": len(set(ids)),
                                                   "idsSha256": ids_digest(ids), "allAwdChips": True, "cityPreserved": True,
                                                   "drivePreserved": True, "visibleSourceError": False, "visibleRetry": False})
            return ids

        phase = "first_page"
        first_ids = await observed("before_append", 24)
        await screenshot("before-append-24")
        more = catalogue.locator("a.ac-catalog-more[href]")
        need(await more.count() == 1 and await more.is_visible(), "more_control")
        next_query = checked_catalog_url(await more.get_attribute("href"), page=2)
        need(len(next_query.get("after", [])) == 1, "next_cursor")
        after = next_query["after"][0]
        before_url = page.url

        def is_second_response(response):
            parsed = urlsplit(response.url)
            query = parse_qs(parsed.query)
            return parsed.scheme == "https" and parsed.netloc == "avtocena.com" and parsed.path == "/api/catalog/search" and query.get("market") == ["japan"] and query.get("drive") == ["awd"] and query.get("city") == [CITY] and query.get("sort") == ["totalRub"] and query.get("page") == ["2"] and query.get("after") == [after]

        phase = "actual_append_click"
        async with page.expect_response(is_second_response, timeout=remaining(90000)) as actual_response:
            report["clicks"] += 1
            await more.click(timeout=remaining())
        response = await actual_response.value
        raw = await response.body()
        need(response.status == 200 and len(raw) <= 4 * 1024 ** 2, "append_http")
        value = json.loads(raw)
        rows = value.get("items")
        need(value.get("ok") is True and value.get("page") == 2 and isinstance(rows, list) and len(rows) == 24, "append_shape")
        need(value.get("stale") is not True and value.get("interrupted") is not True
             and value.get("error") in (None, False, 0, "")
             and value.get("reason") in (None, False, 0, ""), "append_fallback")
        need(value.get("total") is None and value.get("sourceScopeComplete") is False, "count_scope")
        need(all(row.get("market") == "japan" and row.get("drive") == "awd" for row in rows), "append_classification")
        report["appendResponse"] = {"httpStatus": response.status, "sha256": digest(raw), "bytes": len(raw), "rows": len(rows),
                                    "total": value.get("total"), "sourceScopeComplete": value.get("sourceScopeComplete"),
                                    "partial": value.get("partial") is True, "stale": value.get("stale") is True,
                                    "interrupted": value.get("interrupted") is True, "hasMore": value.get("hasMore"),
                                    "nextCursorSha256": digest(value["nextCursor"].encode()) if isinstance(value.get("nextCursor"), str) else None}
        await page.wait_for_function("selector => document.querySelector(selector)?.getAttribute('data-catalog-loaded-count') === '48'", arg=list_selector, timeout=remaining(90000))
        phase = "appended_page"
        combined = await observed("after_append", 48)
        need(page.url == before_url and combined[:24] == first_ids, "append_preserved")
        need(combined[24:] == [row.get("id") for row in rows], "actual_response_binding")
        report["uniqueCombinedRows"] = len(set(combined))
        # This broad AWD observation expects more results after its first 48.
        next_more = catalogue.locator("a.ac-catalog-more[href]")
        report["nextContinuationAvailable"] = await next_more.count() == 1 and await next_more.is_visible()
        need(report["nextContinuationAvailable"], "next_continuation")
        next_cursor = value.get("nextCursor")
        need(value.get("hasMore") is True and isinstance(next_cursor, str) and bool(next_cursor), "next_continuation_response")
        next_query = checked_catalog_url(await next_more.get_attribute("href"), page=3)
        need(next_query.get("after") == [next_cursor], "next_continuation_binding")
        await screenshot("after-append-48")
        phase = "health_after"
        await health(phase)
        await context.close()
        need(report["javascriptErrors"] == 0 and not budget_exceeded, "browser_errors")
        report["passed"] = True

    try:
        async with async_playwright() as playwright:
            try:
                await asyncio.wait_for(checks(playwright), timeout=240)
            except Exception as error:
                report["passed"] = False
                code = str(error)
                report["failure"] = {"phase": phase, "code": code if re.fullmatch(r"japan_browser_[a-z_]+", code) else "japan_browser_operation_failed"}
            finally:
                if browser is not None:
                    try:
                        await asyncio.wait_for(browser.close(), timeout=5)
                    except Exception:
                        pass
    finally:
        report["elapsedMs"] = round((time.monotonic() - started) * 1000)
        report["finishedAt"] = datetime.now(timezone.utc).isoformat()
        write_private(HERE / "report.json", (json.dumps(report, ensure_ascii=False, indent=2) + "\n").encode())
    return report


if __name__ == "__main__":
    if sys.argv[1:] != ["--run-after-reviewed-release-acceptance"]:
        print(json.dumps({"prepared": True, "executed": False, "expectedRelease": RELEASE, "acceptedReleaseRunId": ACCEPTED_RELEASE_RUN_ID, "maximumSiteRequests": 240, "maximumApiRequests": 20}))
    else:
        try:
            result = asyncio.run(observe())
            print(json.dumps(result, ensure_ascii=False))
            sys.exit(0 if result["passed"] else 1)
        except Exception:
            print("japan_browser_not_started_or_report_write_failed", file=sys.stderr)
            sys.exit(1)

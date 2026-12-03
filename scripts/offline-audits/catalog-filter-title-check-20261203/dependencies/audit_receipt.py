#!/usr/bin/env python3
"""Offline audit of the fixed live-filter observer. Never opens a network socket.

Exit 0 means the saved evidence is internally verified, not that UI requirements
passed. Functional outcome, visibility findings and late-RSC coverage are separate.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import pathlib
import re
import stat
import zipfile
from datetime import datetime, timezone

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent
EXPECTED_SHA256 = "f2eeebcd2a1f85afea99bf8655f481dacce2b52d5d2bc7eba1e113c1c374d079"
REPOSITORY_ID = 1289722938
REPOSITORY = "jeep-jim/AvtoCena"
KIND = "catalog-filter-live-after-release97-v1"
MAX_ARCHIVE = 64 * 1024 * 1024
MAX_PNG = 8 * 1024 * 1024
MAX_REPORT = 65536
SHA256 = re.compile(r"^[a-f0-9]{64}$")
PNG_NAME = re.compile(r"^(390|1440)-(selected|finished|failure)\.png$")
STEPS = [
    "Check out exact observer source",
    "Set up pinned Node",
    "Verify one-shot source before browser tooling or site reads",
    "Check observer syntax and offline guards",
    "Install only existing CI browser tooling",
    "Observe two anonymous China UI cases only after exact runtime health",
    "Preserve bounded report and viewport screenshots",
]
LIMITS = dict(healthBytes=65536, healthMs=30000, totalMs=300000,
              caseMs=120000, actionMs=30000, requests=200, observedRequests=512,
              catalogRequests=12, apiRequests=12, staticRequests=160,
              decodedBytes=33554432, reportBytes=65536)


class AuditError(Exception):
    pass


def require(condition, code):
    if not condition:
        raise AuditError(code)


def digest(value):
    return hashlib.sha256(value).hexdigest()


def integer(value, minimum=0, maximum=2**53 - 1):
    return type(value) is int and minimum <= value <= maximum


def number(value, minimum=0):
    return type(value) in (int, float) and math.isfinite(value) and value >= minimum


def is_hash(value):
    return isinstance(value, str) and bool(SHA256.fullmatch(value))


def stamp(value):
    if not isinstance(value, str) or len(value) > 40:
        return False
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).utcoffset() is not None
    except ValueError:
        return False


def json_bytes(raw):
    def pairs(items):
        result = {}
        for key, value in items:
            require(key not in result, "duplicate_json_key")
            result[key] = value
        return result
    def constant(_value):
        raise AuditError("nonfinite_json_value")
    try:
        return json.loads(raw.decode("utf-8", "strict"), object_pairs_hook=pairs,
                          parse_constant=constant)
    except (ValueError, UnicodeError, RecursionError) as error:
        raise AuditError("invalid_json") from error


def bounded_file(filename, cap):
    path = pathlib.Path(filename)
    require(path.is_file() and not path.is_symlink(), "input_not_regular_file")
    require(path.stat().st_size <= cap, "input_too_large")
    with path.open("rb") as stream:
        raw = stream.read(cap + 1)
    require(len(raw) <= cap, "input_too_large")
    return raw


def expected_source():
    raw = bounded_file(ROOT / "expected-source.json", MAX_REPORT)
    require(digest(raw) == EXPECTED_SHA256, "expected_source_changed")
    return json_bytes(raw)


def binding(value, expected, run_id):
    require(isinstance(value, dict), "binding_missing")
    want = {key: expected[key] for key in
            ("controllerSha", "runtimeSha", "runtimeParent", "runtimeTree", "branch")}
    want.update(runId=str(run_id), attempt=1, runNumber=1, scopeVerified=True)
    require(all(value.get(key) == val for key, val in want.items()), "binding_mismatch")


def native_metadata(run, jobs, artifacts, expected, run_id):
    require(integer(run_id, 1), "run_id_argument")
    require(isinstance(run, dict) and run.get("id") == run_id, "native_run_id")
    require(run.get("head_sha") == expected["controllerSha"] and
            run.get("head_branch") == expected["branch"] and
            run.get("path") == expected["workflow"], "native_source")
    require(run.get("event") == "push" and run.get("run_number") == 1 and
            run.get("run_attempt") == 1, "native_invocation")
    require(run.get("repository", {}).get("id") == REPOSITORY_ID and
            run.get("repository", {}).get("full_name") == REPOSITORY, "native_repository")
    require(run.get("status") == "completed" and
            run.get("conclusion") in ("success", "failure", "cancelled", "timed_out", "skipped"),
            "native_run_not_terminal")
    require(isinstance(jobs, dict) and isinstance(jobs.get("jobs"), list) and
            jobs.get("total_count") == len(jobs["jobs"]) == 1, "native_jobs_incomplete")
    job = jobs["jobs"][0]
    require(job.get("run_id") == run_id and job.get("run_attempt") == 1 and
            job.get("head_sha") == expected["controllerSha"] and
            job.get("head_branch") == expected["branch"] and job.get("name") == "observe",
            "native_job_binding")
    require(job.get("status") == "completed", "native_job_not_terminal")
    steps = job.get("steps")
    require(isinstance(steps, list), "native_steps_missing")
    selected = [step for step in steps if step.get("name") in STEPS]
    require(len({step.get("name") for step in selected}) == len(selected), "duplicate_native_step")
    require([step["name"] for step in selected] ==
            [name for name in STEPS if any(step["name"] == name for step in selected)], "native_step_order")
    require(isinstance(artifacts, dict) and isinstance(artifacts.get("artifacts"), list),
            "native_artifacts_missing")
    rows = artifacts["artifacts"]
    require("total_count" not in artifacts or artifacts["total_count"] == len(rows),
            "native_artifact_list_incomplete")
    require(len(rows) <= 1, "unexpected_native_artifacts")
    artifact = rows[0] if rows else None
    if artifact:
        require(artifact.get("name") == expected["artifactName"] and
                artifact.get("expired") is False and integer(artifact.get("id"), 1),
                "native_artifact_identity")
        owner = artifact.get("workflow_run", {})
        require(owner.get("id") == run_id and owner.get("repository_id") == REPOSITORY_ID and
                owner.get("head_repository_id") == REPOSITORY_ID and
                owner.get("head_branch") == expected["branch"] and
                owner.get("head_sha") == expected["controllerSha"], "native_artifact_owner")
        require(integer(artifact.get("size_in_bytes"), 1, MAX_ARCHIVE) and
                isinstance(artifact.get("digest"), str) and
                artifact["digest"].startswith("sha256:") and is_hash(artifact["digest"][7:]),
                "native_artifact_digest_missing")
    safe = {"runId": run_id, "workflowId": run.get("workflow_id"), "event": "push",
            "runNumber": 1, "attempt": 1, "headSha": expected["controllerSha"],
            "branch": expected["branch"], "runConclusion": run["conclusion"],
            "jobId": job.get("id"), "jobConclusion": job.get("conclusion"),
            "runnerAllocated": integer(job.get("runner_id"), 1),
            "knownSteps": [{key: step.get(key) for key in ("name", "number", "status", "conclusion")}
                           for step in selected],
            "rawPushPayloadCollected": False,
            "pushCreatedAndBeforeEvidence": "Attested by the frozen source guard and its bound successful preflight, not re-read from a raw push payload."}
    return safe, job, artifact


def verify_log(raw, expected, run_id, report):
    require(len(raw) <= 16 * 1024 * 1024, "job_log_too_large")
    try:
        text = raw.decode("utf-8", "strict")
    except UnicodeError as error:
        raise AuditError("job_log_not_utf8") from error
    verified, summaries = [], []
    for line in text.splitlines():
        # Native job logs prepend UTC timestamps. Do not parse command scripts,
        # arbitrary objects or exception text; only these two exact JSON prefixes.
        for prefix, target in [(' {"version":1,"verified":true,', verified),
                               (' {"kind":"' + KIND + '","functionalPassed":', summaries)]:
            value = line if line.startswith(prefix[1:]) else line[line.find(prefix) + 1:] if prefix in line else None
            if value is not None:
                try:
                    target.append(json_bytes(value.encode()))
                except AuditError:
                    pass
    require(len(verified) == 1, "preflight_log_receipt_missing_or_duplicate")
    binding(verified[0], expected, run_id)
    require(len(summaries) == 1, "final_log_receipt_missing_or_duplicate")
    summary = summaries[0]
    require(summary.get("runtimeSha") == expected["runtimeSha"] and
            summary.get("functionalPassed") == report.get("functionalPassed") and
            summary.get("cases") == len(report.get("cases", [])) and
            summary.get("visibility") == report.get("visibilityAssessment", {}).get("requirementStatus"),
            "final_log_receipt_mismatch")
    return {"bytes": len(raw), "sha256": digest(raw), "preflightBindingVerified": True,
            "finalSummaryMatchesReport": True, "rawLogExported": False}


def read_archive(raw, artifact):
    require(len(raw) == artifact["size_in_bytes"], "archive_size_mismatch")
    require("sha256:" + digest(raw) == artifact["digest"], "archive_digest_mismatch")
    decoded, image_bytes = [], {}
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            entries = archive.infolist()
            names = [entry.filename for entry in entries]
            require(1 <= len(entries) <= 7 and len(set(names)) == len(names), "archive_entry_set")
            require("results.json" in names and all(name == "results.json" or PNG_NAME.fullmatch(name)
                    for name in names), "archive_unexpected_or_unsafe_path")
            for entry in entries:
                cap = MAX_REPORT if entry.filename == "results.json" else MAX_PNG
                require(not entry.is_dir() and not stat.S_ISLNK(entry.external_attr >> 16) and
                        not entry.flag_bits & 1 and entry.compress_type in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED)
                        and 0 <= entry.file_size <= cap, "archive_entry_bounds")
            require(archive.testzip() is None, "archive_crc")
            report_bytes = archive.read("results.json")
            report = json_bytes(report_bytes)
            for name in sorted(names):
                if name == "results.json":
                    continue
                data = archive.read(name)
                require(data.startswith(b"\x89PNG\r\n\x1a\n"), "screenshot_not_png")
                width = int(PNG_NAME.fullmatch(name).group(1))
                try:
                    with Image.open(io.BytesIO(data)) as image:
                        require(image.format == "PNG" and image.size == (width, 900), "screenshot_geometry")
                        image.verify()
                    with Image.open(io.BytesIO(data)) as image:
                        image.load()  # Full pixel decode, not only signature/header inspection.
                        mode = image.mode
                except AuditError:
                    raise
                except Exception as error:
                    raise AuditError("screenshot_decode") from error
                decoded.append({"file": name, "bytes": len(data), "sha256": digest(data),
                                "width": width, "height": 900, "mode": mode, "fullyDecoded": True,
                                "visuallyReviewedByAuditTool": False})
                image_bytes[name] = data
    except AuditError:
        raise
    except (zipfile.BadZipFile, OSError, RuntimeError, ValueError) as error:
        raise AuditError("archive_invalid_or_crc") from error
    return report, image_bytes, {"artifactId": artifact["id"], "bytes": len(raw),
        "sha256": digest(raw), "matchesNativeSizeAndDigest": True, "crcPassed": True,
        "reportBytes": len(report_bytes), "reportSha256": digest(report_bytes), "pngs": decoded}


def safe_error(value):
    if not isinstance(value, dict):
        return None
    return {"stage": value.get("stage") if isinstance(value.get("stage"), str) and
            re.fullmatch(r"[a-z0-9_]{1,80}", value["stage"]) else None,
            "code": value.get("code") if isinstance(value.get("code"), str) and
            re.fullmatch(r"filter_live_[a-z_]{1,80}", value["code"]) else None,
            "timeout": value.get("timeout") is True}


def checked_snapshot(row, width, stage):
    require(isinstance(row, dict), "snapshot_missing")
    require(row.get("stage") == stage and row.get("sameDocument") is True and
            row.get("formVisible") is True and row.get("busy") is False and
            row.get("market") == "china" and row.get("make") == ("BMW" if stage else "") and
            row.get("model") == ("X3" if stage == 2 else "") and row.get("cityMatches") is True and
            row.get("headingMatches") is True and integer(row.get("cards"), 1) and
            row.get("cards") == row.get("loadedCount") and row.get("cardTitlesMatch") is True and
            row.get("cardLinksPresent") is True and is_hash(row.get("cardOrderSha256")) and
            row.get("retained") is False and row.get("unavailable") is False,
            "settled_snapshot_contract")
    require(row.get("viewportWidth") == width and row.get("viewportHeight") == 900,
            "snapshot_viewport")
    require((row.get("mobilePanelCount") == 1 and row.get("bodyFixed") is True) if width == 390 else
            (row.get("sidebarVisible") is True and row.get("bodyFixed") is False), "snapshot_panel_state")
    require(number(row.get("effectiveScrollY")) and number(row.get("windowScrollY")), "snapshot_scroll")


def checked_network(value, passed):
    require(isinstance(value, dict), "network_missing")
    counters = ("observed", "sent", "decodedBytes", "completedDataResponses", "completedRscResponses",
                "pendingDataRequests", "pendingRscRequests")
    require(all(integer(value.get(key)) for key in counters), "network_counter")
    methods, scopes, blocked = value.get("sentMethods"), value.get("sentByScope"), value.get("blocked")
    require(isinstance(methods, dict) and set(methods) == {"GET", "HEAD"} and
            all(integer(n) for n in methods.values()) and sum(methods.values()) == value["sent"],
            "network_read_only_sent_methods")
    require(isinstance(scopes, dict) and set(scopes) == {"catalog", "api", "static"} and
            all(integer(n) for n in scopes.values()) and sum(scopes.values()) == value["sent"],
            "network_scope_counters")
    require(isinstance(blocked, dict) and all(isinstance(key, str) and re.fullmatch(r"[a-z_]{1,50}", key)
            and integer(n) for key, n in blocked.items()) and
            value["observed"] == value["sent"] + sum(blocked.values()), "network_observed_bookkeeping")
    require(value["completedRscResponses"] <= value["completedDataResponses"] and
            value["pendingRscRequests"] <= value["pendingDataRequests"], "network_rsc_bookkeeping")
    if passed:
        require(value.get("failure") is None and value["sent"] <= 200 and value["observed"] <= 512 and
                value["decodedBytes"] <= LIMITS["decodedBytes"] and scopes["catalog"] <= 12 and
                scopes["api"] <= 12 and scopes["static"] <= 160, "network_pass_budget_or_failure")
    return {key: value[key] for key in counters} | {"sentMethods": methods, "sentByScope": scopes,
            "blocked": blocked, "failure": None if value.get("failure") is None else safe_error({"code": value["failure"]}),
            "decodedByteBudgetIsThresholdNotHardMaximum": True,
            "decodedThresholdExceeded": value["decodedBytes"] > LIMITS["decodedBytes"]}


def visibility_case(entry):
    observations = entry.get("visibility", [])
    closed = entry.get("closedObservations", [])
    require(isinstance(observations, list) and len(observations) <= 2 and
            isinstance(closed, list) and len(closed) <= 2, "observation_arrays")
    require(len({row.get("label") for row in observations}) == len(observations), "duplicate_visibility_label")
    require(len({row.get("label") for row in closed}) == len(closed), "duplicate_close_label")
    gaps, findings, close_evidence, samples = [], [], [], []
    for row in observations:
        require(row.get("label") in ("brand", "model") and integer(row.get("samples"), 0, 2400) and
                integer(row.get("visibleSamples"), 0, row["samples"]) and type(row.get("truncated")) is bool and
                type(row.get("lastVisible")) is bool and number(row.get("elapsedMs")) and
                isinstance(row.get("gaps"), list) and len(row["gaps"]) <= 64 and
                isinstance(row.get("nodeIds"), list) and len(row["nodeIds"]) <= 64,
                "visibility_shape")
        require(all(integer(node_id, 1) for node_id in row["nodeIds"]), "visibility_node_id")
        require(row.get("noGapObserved") == (not row["gaps"] and not row["truncated"]) and
                row.get("occlusionMeasured") is False, "visibility_claim")
        require(row["truncated"] or row["samples"] == 0 or row["gaps"] or
                (row["visibleSamples"] == row["samples"] and row["lastVisible"] is True),
                "visibility_samples_contradict_gap_claim")
        previous = 0
        for gap in row["gaps"]:
            require(isinstance(gap, dict) and number(gap.get("fromMs")) and number(gap.get("toMs")) and
                    previous <= gap["fromMs"] <= gap["toMs"] <= row["elapsedMs"], "visibility_gap_range")
            previous = gap["toMs"]
            gaps.append({"selection": row["label"], **gap, "durationMs": gap["toMs"] - gap["fromMs"]})
        if row["gaps"]:
            findings.append({"width": 390, "selection": row["label"], "kind": "observed_outer_panel_dom_gap"})
        if row["truncated"]:
            findings.append({"width": 390, "selection": row["label"], "kind": "visibility_observation_truncated"})
        samples.append({key: row[key] for key in ("label", "samples", "visibleSamples", "elapsedMs", "truncated", "lastVisible", "noGapObserved")})
    for row in closed:
        require(row.get("label") in ("button", "back") and integer(row.get("samples"), 0, 2400) and
                type(row.get("truncated")) is bool and type(row.get("lastVisible")) is bool and
                type(row.get("reopenedAfterAbsent")) is bool and number(row.get("elapsedMs")), "closed_shape")
        complete = (row["truncated"] is False and row["samples"] > 0 and
                    number(row.get("firstAbsentAtMs")) and row["firstAbsentAtMs"] <= row["elapsedMs"])
        # On an interrupted case the raw passive window can lack derived evidence.
        # Such a window is retained as incomplete rather than upgraded to coverage.
        derived = "observationComplete" in row
        if derived:
            require(row["observationComplete"] is bool(complete), "closed_completeness_claim")
            at = row.get("atClose")
            require(isinstance(at, dict) and all(integer(at.get(key)) for key in
                    ("pendingDataRequests", "pendingRscRequests", "completedDataResponses", "completedRscResponses")),
                    "closed_request_counters")
            require(at["pendingRscRequests"] <= at["pendingDataRequests"] and
                    at["completedRscResponses"] <= at["completedDataResponses"], "closed_rsc_counters")
            require(type(row.get("lateCompletionObserved")) is bool and
                    type(row.get("lateRscCompletionObserved")) is bool and
                    (not row["lateRscCompletionObserved"] or row["lateCompletionObserved"]), "late_completion_shape")
            covered = bool(complete and not row["lastVisible"] and not row["reopenedAfterAbsent"] and
                           at["pendingRscRequests"] > 0 and row["lateRscCompletionObserved"])
            require(row.get("closeDuringPendingRscCovered") is covered, "pending_rsc_coverage_claim")
        else:
            covered = False
        if not derived or not complete:
            findings.append({"width": 390, "close": row["label"], "kind": "closed_window_coverage_incomplete"})
        close_evidence.append({"label": row["label"], "samples": row["samples"], "truncated": row["truncated"],
            "windowComplete": bool(derived and complete), "lastVisible": row["lastVisible"],
            "reopenedAfterAbsent": row["reopenedAfterAbsent"], "atClose": row.get("atClose"),
            "lateCompletionObserved": row.get("lateCompletionObserved"),
            "lateRscCompletionObserved": row.get("lateRscCompletionObserved"),
            "closeDuringPendingRscCovered": covered})
    if entry.get("passed") is True:
        for label in ("button", "back"):
            if not any(row.get("label") == label for row in closed):
                findings.append({"width": 390, "close": label, "kind": "closed_window_coverage_incomplete"})
    covered = (entry.get("passed") is True and len(observations) == 2 and all(
        any(row.get("label") == label and row["samples"] > 0 and not row["truncated"] for row in observations)
        for label in ("brand", "model")))
    status = ("followup_needed_observed_panel_gap" if gaps else "coverage_incomplete" if not covered or findings
              else "no_gap_observed_with_sampling_limits")
    return {"requirementStatus": status, "continuousVisibilityProven": False,
            "samples": samples, "observedGaps": gaps, "findings": findings,
            "closeWindows": close_evidence,
            "gapMeaning": "Every observed gap remains a UX finding, even if the panel is open after settling. No duration threshold converts it to success.",
            "samplingLimit": "No observed gap is not proof of continuous painted visibility or visibility behind an intentional nested picker."}


def report_evidence(report, expected, run_id, images, job):
    require(isinstance(report, dict) and report.get("version") == 1 and report.get("kind") == KIND,
            "report_identity")
    binding(report.get("binding"), expected, run_id)
    require(report.get("sourceHashes") == expected["sourceHashes"], "report_source_hashes")
    require(type(report.get("passed")) is bool and report.get("functionalPassed") is report["passed"],
            "functional_flag")
    require(report.get("responseSubstitution") is False and report.get("driverRetries") == 0 and
            report.get("directSupplierApiRequests") == 0 and report.get("productionMutationRequestsSent") == 0 and
            report.get("authenticatedSessions") == 0, "read_only_report_contract")
    require(stamp(report.get("startedAtUtc")) and stamp(report.get("finishedAtUtc")), "report_times")
    scenario = report.get("scenario", {})
    require(all(scenario.get(key) == val for key, val in dict(market="china", make="BMW", model="X3",
            city="Новокузнецк", widths=[390, 1440], height=900, fixedSelections=2).items()), "scenario_mismatch")
    limits = report.get("limits", {})
    require(all(limits.get(key) == val for key, val in LIMITS.items()) and
            limits.get("requestAndDecodedByteBudgetsApplyPerCase") is True and
            limits.get("maxAllowedSiteRequestsIncludingHealth") == 404 and
            limits.get("decodedByteBudgetThresholdIncludingHealth") == 67371008,
            "limits_mismatch")
    rows = report.get("cases")
    require(isinstance(rows, list) and len(rows) <= 2 and
            [row.get("width") for row in rows] == [390, 1440][:len(rows)], "case_order")
    health = report.get("health")
    require(isinstance(health, list) and len(health) <= 4 and
            [row.get("phase") for row in health] ==
            ["before-390", "after-390", "before-1440", "after-1440"][:len(health)], "health_order")
    for row in health:
        require(row.get("status") == 200 and row.get("releaseSha") == expected["runtimeSha"] and
                integer(row.get("bytes"), 1, 65536) and is_hash(row.get("bodySha256")) and
                stamp(row.get("capturedAtUtc")), "health_binding")
    claimed_screens = []
    cases = []
    for index, entry in enumerate(rows):
        width, passed = entry["width"], entry.get("passed")
        require(type(passed) is bool and entry.get("height") == 900, "case_shape")
        require(len(health) >= 2 * index + 1, "case_started_without_health")
        require(stamp(entry.get("startedAtUtc")) and stamp(entry.get("finishedAtUtc")), "case_times")
        screens = entry.get("screenshots")
        require(isinstance(screens, list) and len(screens) <= 3 and len(set(screens)) == len(screens) and
                all(isinstance(name, str) and PNG_NAME.fullmatch(name) and name.startswith(str(width) + "-")
                    for name in screens), "case_screenshot_list")
        claimed_screens.extend(screens)
        network = checked_network(entry.get("network"), passed)
        steps = entry.get("steps")
        require(isinstance(steps, list) and len(steps) <= 12, "case_steps")
        settled = []
        closures = []
        for step in steps:
            name = step.get("name")
            if name in ("settled-0", "settled-1", "settled-2"):
                stage = int(name[-1]); checked_snapshot(step.get("snapshot"), width, stage)
                snapshot = step["snapshot"]
                settled.append({"stage": stage, "formVisible": True, "sidebarVisible": snapshot.get("sidebarVisible"),
                    "sameDocument": True, "make": snapshot["make"], "model": snapshot["model"],
                    "cards": snapshot["cards"], "cardOrderSha256": snapshot["cardOrderSha256"],
                    "bodyFixed": snapshot["bodyFixed"], "effectiveScrollY": snapshot["effectiveScrollY"],
                    "headerBottom": snapshot.get("headerBottom"), "sidebarScrollTop": snapshot.get("sidebarScrollTop")})
            elif name in ("explicit-close-button", "explicit-close-back"):
                require(width == 390 and number(step.get("expectedScrollY")) and number(step.get("actualScrollY")) and
                        number(step.get("absoluteDelta")) and step["absoluteDelta"] < 3 and
                        abs(step["absoluteDelta"] - abs(step["actualScrollY"] - step["expectedScrollY"])) < 1e-8 and
                        step.get("valuesPreserved") is True and step.get("resultsOrderPreserved") is True,
                        "close_scroll_or_values")
                closures.append(dict(step))
            elif name == "desktop-manual-dropdown-close":
                require(width == 1440 and step.get("sidebarVisible") is True and
                        step.get("filterValuesPreserved") is True, "desktop_explicit_close")
            else:
                raise AuditError("unexpected_functional_step")
        if passed:
            require(entry.get("initialCookies") == 0 and entry.get("documentStatus") == 200 and
                    entry.get("pageErrors") == [] and entry.get("selectionPreconditionFailed") is False and
                    not entry.get("error"), "case_pass_contradiction")
            require([item["stage"] for item in settled][:3] == [0, 1, 2], "two_settled_changes_missing")
            require(all(any(value.get("stage") == stage and value.get("status") == 200 and
                        value.get("kind") == "rsc" and value.get("contentType") == "text/x-component"
                        for value in entry.get("rsc", [])) for stage in (1, 2)), "real_rsc_evidence_missing")
            require(set(screens) == {f"{width}-selected.png", f"{width}-finished.png"}, "success_screenshots_missing")
            if width == 390:
                names = [step["name"] for step in steps]
                require(names.count("explicit-close-button") == names.count("explicit-close-back") == 1 and
                        names.index("explicit-close-button") < names.index("explicit-close-back") and
                        "settled-2" in names[names.index("explicit-close-button") + 1:names.index("explicit-close-back")],
                        "manual_close_reopen_back_missing")
                require(entry.get("openingScroll", {}).get("requestedWheelDeltaY") == 900 and
                        number(entry["openingScroll"].get("actualScrollY"), 100), "opening_scroll_evidence")
            else:
                require(any(step.get("name") == "desktop-manual-dropdown-close" for step in steps),
                        "desktop_manual_close_missing")
        cases.append({"width": width, "height": 900, "functionalPassed": passed,
            "settledCheckpoints": settled, "explicitClosures": closures, "network": network,
            "selectionPreconditionFailed": entry.get("selectionPreconditionFailed") is True,
            "pageErrorCount": len(entry.get("pageErrors", [])), "error": safe_error(entry.get("error")),
            "screenshots": screens, "rscStagesObserved": sorted({row.get("stage") for row in entry.get("rsc", [])
                if row.get("stage") in (0, 1, 2)}),
            "canonicalRedirectsObserved": [{key: item.get(key) for key in ("stage", "status", "kind")}
                                           for item in entry.get("redirects", [])]})
    require(len(claimed_screens) == len(set(claimed_screens)) and set(claimed_screens) == set(images),
            "artifact_screenshot_set_mismatch")
    mobile = rows[0] if rows else {"passed": False}
    visibility = visibility_case(mobile)
    declared = report.get("visibilityAssessment", {})
    require(declared.get("continuousVisibilityProven") is False and
            declared.get("requirementStatus") == visibility["requirementStatus"], "visibility_summary_claim")
    expected_findings = {(row.get("kind"), row.get("selection"), row.get("close")) for row in visibility["findings"]}
    actual_findings = {(row.get("kind"), row.get("selection"), row.get("close")) for row in declared.get("findings", [])}
    require(expected_findings == actual_findings, "visibility_findings_mismatch")
    for close in visibility["closeWindows"]:
        for step in cases[0]["explicitClosures"]:
            if step["name"] == "explicit-close-" + close["label"]:
                require(step.get("lateCompletionObserved") == close["lateCompletionObserved"] and
                        step.get("lateRscCompletionObserved") == close["lateRscCompletionObserved"], "close_step_telemetry_mismatch")
    if report["passed"]:
        require(len(rows) == 2 and all(row["passed"] for row in rows) and len(health) == 4 and
                not report.get("error"), "complete_functional_claim")
        selected = {step.get("name"): step for step in job["steps"]}
        require(all(selected.get(name, {}).get("conclusion") == "success" for name in STEPS),
                "native_step_success_missing")
    else:
        require(report.get("error") or any(not row["passed"] for row in rows), "failure_reason_missing")
    return {"functionalPassed": report["passed"], "cases": cases, "health": health,
            "visibility": visibility, "error": safe_error(report.get("error")),
            "startedAtUtc": report["startedAtUtc"], "finishedAtUtc": report["finishedAtUtc"],
            "platform": "Google Chrome; 390px mobile viewport/touch emulation and 1440px desktop. No physical iOS/Android device or virtual keyboard claim.",
            "incidentalRequestCountsAreNotAcceptanceCriteria": True,
            "scrollInvariant": "Absolute difference between captured effective scroll and restored scroll is below 3px. 900 is a requested wheel delta, not an asserted actual position."}


def audit_saved(run_id, run, jobs, artifacts, archive=None, job_log=None, expected=None):
    expected = expected or expected_source()
    result = {"schemaVersion": 1, "kind": "live-filter-saved-receipt-audit-v1",
        "auditedAtUtc": datetime.now(timezone.utc).isoformat(),
        "evidenceIntegrityPassed": False, "functionalPassed": None,
        "continuousVisibilityProven": False, "outcome": "unverified_evidence",
        "issues": [], "actualNetworkCallsByAuditor": 0,
        "expectedSourceManifestSha256": EXPECTED_SHA256,
        "source": {key: expected[key] for key in ("controllerSha", "controllerTree", "runtimeSha", "runtimeParent", "runtimeTree",
                                                 "preparationManifestSha256", "preparationPeerReviewSha256", "nativeSourceProofSha256")},
        "limitations": ["Audit uses saved native metadata, log and downloaded ZIP only; it never opens the site or retries the observer.",
                        "A functional pass does not remove an observed visibility gap or prove continuous painted visibility.",
                        "Late-close coverage is only the actual completed untruncated window; absence of an in-flight RSC is not a functional failure.",
                        "Decoded PNGs still need a human/visual review of the real 390px and 1440px layouts.",
                        "Source/event provenance and actual release97 acceptance are separate; this audit does not activate a workflow or accept a release."]}
    extracted = {}
    try:
        metadata, job, artifact = native_metadata(run, jobs, artifacts, expected, run_id)
        result["native"] = metadata
        if not artifact:
            require(archive is None, "archive_without_native_metadata")
            result["outcome"] = "no_observer_artifact_available"
            result["issues"].append("no_artifact_no_ui_conclusion")
            return result, extracted
        require(archive is not None, "actual_archive_not_provided")
        report, extracted, archive_evidence = read_archive(archive, artifact)
        result["archive"] = archive_evidence
        observation = report_evidence(report, expected, run_id, extracted, job)
        result["observation"] = observation
        result["functionalPassed"] = observation["functionalPassed"]
        require(job_log is not None, "actual_job_log_not_provided")
        result["jobLog"] = verify_log(job_log, expected, run_id, report)
        result["evidenceIntegrityPassed"] = True
        visibility = observation["visibility"]["requirementStatus"]
        result["outcome"] = ("functional_failure_observed" if not observation["functionalPassed"] else
            "functional_pass_with_observed_visibility_gaps" if visibility == "followup_needed_observed_panel_gap" else
            "functional_pass_with_incomplete_visibility_coverage" if visibility == "coverage_incomplete" else
            "functional_pass_no_gap_observed_sampling_limited")
    except AuditError as error:
        result["issues"].append(str(error))
    except Exception:
        # Exception messages can contain private input paths/URLs. Keep originals
        # private and expose only a fixed failure code for a follow-up diagnosis.
        result["issues"].append("offline_audit_input_or_processing_failure")
    return result, extracted


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run-id", required=True, type=int)
    parser.add_argument("--run", required=True)
    parser.add_argument("--jobs", required=True)
    parser.add_argument("--artifacts", required=True)
    parser.add_argument("--archive")
    parser.add_argument("--job-log")
    parser.add_argument("--output", required=True)
    parser.add_argument("--extract-images")
    args = parser.parse_args()
    metadata = {key: bounded_file(getattr(args, key), 4 * 1024 * 1024) for key in ("run", "jobs", "artifacts")}
    archive = bounded_file(args.archive, MAX_ARCHIVE) if args.archive else None
    log = bounded_file(args.job_log, 16 * 1024 * 1024) if args.job_log else None
    result, images = audit_saved(args.run_id, *(json_bytes(metadata[key]) for key in ("run", "jobs", "artifacts")),
                                 archive=archive, job_log=log)
    result["inputMetadata"] = {key: {"bytes": len(raw), "sha256": digest(raw)} for key, raw in metadata.items()}
    # Decoded images can be reviewed even when later report/log checks fail.
    if args.extract_images and images:
        dest = pathlib.Path(args.extract_images)
        dest.mkdir(parents=True, exist_ok=False)
        for name, raw in images.items():
            with (dest / name).open("xb") as stream:
                stream.write(raw)
    output = pathlib.Path(args.output)
    with output.open("x", encoding="utf-8") as stream:
        json.dump(result, stream, ensure_ascii=False, indent=2)
        stream.write("\n")
    print(json.dumps({"evidenceIntegrityPassed": result["evidenceIntegrityPassed"],
                      "functionalPassed": result["functionalPassed"], "outcome": result["outcome"],
                      "issueCodes": result["issues"]}))
    return 0 if result["evidenceIntegrityPassed"] else 2


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (AuditError, OSError, ValueError):
        print(json.dumps({"evidenceIntegrityPassed": False, "issueCodes": ["offline_audit_cli_input_rejected"]}))
        raise SystemExit(2)

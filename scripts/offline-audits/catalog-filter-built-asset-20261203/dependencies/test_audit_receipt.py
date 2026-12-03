"""Synthetic saved-input tests. No real site, native run, or screenshot evidence."""
import copy
import io
import json
import socket
import unittest
import zipfile
from unittest.mock import patch

from PIL import Image

import audit_receipt as audit

RUN_ID = 47059999999  # Synthetic only, never presented as an actual run.
STAMP = "2026-12-03T07:00:00.000Z"
EXPECTED = audit.expected_source()


def source_binding():
    return {key: EXPECTED[key] for key in ("controllerSha", "runtimeSha", "runtimeParent", "runtimeTree", "branch")} | {
        "runId": str(RUN_ID), "attempt": 1, "runNumber": 1, "scopeVerified": True}


def settled(width, stage):
    return {"name": "settled-" + str(stage), "snapshot": {
        "stage": stage, "sameDocument": True, "formVisible": True, "sidebarVisible": True,
        "busy": False, "market": "china", "make": "BMW" if stage else "", "model": "X3" if stage == 2 else "",
        "cityMatches": True, "headingMatches": True, "cards": 24, "loadedCount": 24,
        "cardTitlesMatch": True, "cardLinksPresent": True, "cardOrderSha256": "a" * 64,
        "retained": False, "unavailable": False, "viewportWidth": width, "viewportHeight": 900,
        "mobilePanelCount": 1 if width == 390 else 0, "bodyFixed": width == 390,
        "effectiveScrollY": 942 if width == 390 else 0, "windowScrollY": 0,
        "headerBottom": 64, "sidebarScrollTop": 0}}


def visible_window(label):
    return {"label": label, "samples": 12, "visibleSamples": 12, "gaps": [], "nodeIds": [1],
        "lastVisible": True, "truncated": False, "elapsedMs": 100, "noGapObserved": True,
        "metric": "outer_panel_viewport_geometry_and_visible_style", "occlusionMeasured": False}


def closed_window(label):
    return {"label": label, "samples": 5, "firstAbsentAtMs": 10, "reopenedAfterAbsent": False,
        "lastVisible": False, "truncated": False, "elapsedMs": 33, "observationComplete": True,
        "atClose": {"pendingDataRequests": 0, "pendingRscRequests": 0,
                    "completedDataResponses": 10, "completedRscResponses": 4},
        "lateCompletionObserved": False, "lateRscCompletionObserved": False,
        "closeDuringPendingRscCovered": False}


def close_step(label):
    return {"name": "explicit-close-" + label, "expectedScrollY": 942, "actualScrollY": 943,
            "absoluteDelta": 1, "valuesPreserved": True, "resultsOrderPreserved": True,
            "lateCompletionObserved": False, "lateRscCompletionObserved": False}


def case(width):
    row = {"width": width, "height": 900, "startedAtUtc": STAMP, "finishedAtUtc": STAMP,
        "passed": True, "initialCookies": 0, "documentStatus": 200,
        "steps": [settled(width, 0), settled(width, 1), settled(width, 2), settled(width, 2)],
        "visibility": [visible_window("brand"), visible_window("model")] if width == 390 else [],
        "closedObservations": [closed_window("button"), closed_window("back")] if width == 390 else [],
        "selectionPreconditionFailed": False, "pageErrors": [],
        "rsc": [{"stage": stage, "status": 200, "kind": "rsc", "contentType": "text/x-component", "finishedAtUtc": STAMP}
                for stage in (1, 2)], "redirects": [{"stage": 1, "status": 307, "kind": "canonical_redirect"}],
        "apiResponses": [], "screenshots": [f"{width}-selected.png", f"{width}-finished.png"],
        "network": {"maxStage": 2, "observed": 43, "sent": 30, "sentByScope": {"catalog": 6, "api": 3, "static": 21},
            "blocked": {"image_out_of_scope": 10, "prefetch": 2, "auth": 1}, "sentMethods": {"GET": 30, "HEAD": 0},
            "decodedBytes": 600000, "completedDataResponses": 12, "completedRscResponses": 6,
            "pendingDataRequests": 0, "pendingRscRequests": 0, "failure": None}}
    if width == 390:
        row["openingScroll"] = {"requestedWheelDeltaY": 900, "actualScrollY": 942}
        row["steps"] += [close_step("button"), settled(width, 2), close_step("back")]
    else:
        row["steps"] += [settled(width, 2), {"name": "desktop-manual-dropdown-close", "sidebarVisible": True, "filterValuesPreserved": True}]
    return row


def report():
    return {"version": 1, "kind": audit.KIND, "startedAtUtc": STAMP, "finishedAtUtc": STAMP,
        "passed": True, "functionalPassed": True, "binding": source_binding(),
        "sourceHashes": dict(EXPECTED["sourceHashes"]), "responseSubstitution": False, "driverRetries": 0,
        "directSupplierApiRequests": 0, "productionMutationRequestsSent": 0, "authenticatedSessions": 0,
        "scenario": {"market": "china", "make": "BMW", "model": "X3", "city": "Новокузнецк",
                     "widths": [390, 1440], "height": 900, "fixedSelections": 2},
        "limits": dict(audit.LIMITS) | {"requestAndDecodedByteBudgetsApplyPerCase": True,
            "maxAllowedSiteRequestsIncludingHealth": 404, "decodedByteBudgetThresholdIncludingHealth": 67371008},
        "health": [{"phase": phase, "status": 200, "releaseSha": EXPECTED["runtimeSha"],
                    "capturedAtUtc": STAMP, "bytes": 110, "bodySha256": "b" * 64}
                   for phase in ("before-390", "after-390", "before-1440", "after-1440")],
        "cases": [case(390), case(1440)], "visibilityAssessment": {
            "continuousVisibilityProven": False, "findings": [],
            "requirementStatus": "no_gap_observed_with_sampling_limits"}}


def png(width):
    out = io.BytesIO()
    # A synthetic solid image only tests decode/geometry. It is not a UI proof.
    Image.new("RGB", (width, 900), (20, 50, 80)).save(out, "PNG")
    return out.getvalue()


PNGS = {390: png(390), 1440: png(1440)}


def zipped(value, changes=None, compression=zipfile.ZIP_DEFLATED):
    files = {"results.json": json.dumps(value, separators=(",", ":")).encode()}
    for row in value["cases"]:
        for name in row["screenshots"]:
            files[name] = PNGS[row["width"]]
    if changes:
        changes(files)
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", compression=compression) as archive:
        for name, data in files.items():
            archive.writestr(name, data)
    return out.getvalue()


def native(archive, success=True):
    run = {"id": RUN_ID, "head_sha": EXPECTED["controllerSha"], "head_branch": EXPECTED["branch"],
        "path": EXPECTED["workflow"], "event": "push", "run_number": 1, "run_attempt": 1,
        "repository": {"id": audit.REPOSITORY_ID, "full_name": audit.REPOSITORY},
        "status": "completed", "conclusion": "success" if success else "failure", "workflow_id": 123456789}
    steps = [{"name": name, "number": i + 2, "status": "completed", "conclusion": "success"}
             for i, name in enumerate(audit.STEPS)]
    if not success:
        steps[5]["conclusion"] = "failure"
    jobs = {"total_count": 1, "jobs": [{"id": 987654321, "run_id": RUN_ID, "run_attempt": 1,
        "head_sha": EXPECTED["controllerSha"], "head_branch": EXPECTED["branch"], "name": "observe",
        "status": "completed", "conclusion": run["conclusion"], "runner_id": 123, "steps": steps}]}
    artifacts = {"total_count": 1, "artifacts": [{"id": 123456, "name": EXPECTED["artifactName"],
        "expired": False, "size_in_bytes": len(archive), "digest": "sha256:" + audit.digest(archive),
        "workflow_run": {"id": RUN_ID, "repository_id": audit.REPOSITORY_ID, "head_repository_id": audit.REPOSITORY_ID,
                         "head_branch": EXPECTED["branch"], "head_sha": EXPECTED["controllerSha"]}}]}
    return run, jobs, artifacts


def log(value):
    preflight = {"version": 1, "verified": True} | source_binding()
    final = {"kind": audit.KIND, "functionalPassed": value["functionalPassed"], "cases": len(value["cases"]),
             "runtimeSha": EXPECTED["runtimeSha"], "visibility": value["visibilityAssessment"]["requirementStatus"]}
    return (STAMP + " " + json.dumps(preflight, separators=(",", ":")) + "\n" + STAMP + " " +
            json.dumps(final, separators=(",", ":")) + "\n").encode()


def perform(value=None, archive_changes=None):
    value = value or report()
    archive = zipped(value, archive_changes)
    run, jobs, artifacts = native(archive, value["passed"])
    return audit.audit_saved(RUN_ID, run, jobs, artifacts, archive=archive, job_log=log(value))


class AuditTests(unittest.TestCase):
    def setUp(self):
        self.no_network = patch.object(socket, "socket", side_effect=AssertionError("offline_test_network_forbidden"))
        self.no_network.start()

    def tearDown(self):
        self.no_network.stop()

    def test_functional_positive_decodes_all_images_and_is_sampling_limited(self):
        result, images = perform()
        self.assertTrue(result["evidenceIntegrityPassed"], result)
        self.assertTrue(result["functionalPassed"])
        self.assertFalse(result["continuousVisibilityProven"])
        self.assertEqual(result["outcome"], "functional_pass_no_gap_observed_sampling_limited")
        self.assertEqual(len(images), 4)
        self.assertTrue(all(row["fullyDecoded"] for row in result["archive"]["pngs"]))
        self.assertTrue(all(not row["closeDuringPendingRscCovered"]
                            for row in result["observation"]["visibility"]["closeWindows"]))
        self.assertEqual(result["observation"]["cases"][0]["explicitClosures"][0]["actualScrollY"], 943)

    def test_gap_remains_ux_finding_with_functional_pass(self):
        value = report(); window = value["cases"][0]["visibility"][0]
        window.update(gaps=[{"fromMs": 10, "toMs": 65}], noGapObserved=False, visibleSamples=8, nodeIds=[1, 2])
        value["visibilityAssessment"].update(requirementStatus="followup_needed_observed_panel_gap",
            findings=[{"width": 390, "selection": "brand", "kind": "observed_outer_panel_dom_gap"}])
        result, _ = perform(value)
        self.assertTrue(result["evidenceIntegrityPassed"], result)
        self.assertTrue(result["functionalPassed"])
        self.assertEqual(result["outcome"], "functional_pass_with_observed_visibility_gaps")
        self.assertEqual(result["observation"]["visibility"]["observedGaps"][0]["durationMs"], 55)

    def test_truncation_and_missing_closed_window_are_incomplete_not_failure(self):
        for change, finding in [
            (lambda value: value["cases"][0]["visibility"][1].update(truncated=True, noGapObserved=False),
             {"width": 390, "selection": "model", "kind": "visibility_observation_truncated"}),
            (lambda value: value["cases"][0]["closedObservations"].pop(),
             {"width": 390, "close": "back", "kind": "closed_window_coverage_incomplete"}),
        ]:
            with self.subTest(finding=finding):
                value = report(); change(value)
                value["visibilityAssessment"].update(requirementStatus="coverage_incomplete", findings=[finding])
                result, _ = perform(value)
                self.assertTrue(result["evidenceIntegrityPassed"], result)
                self.assertTrue(result["functionalPassed"])
                self.assertEqual(result["outcome"], "functional_pass_with_incomplete_visibility_coverage")

    def test_only_completed_untruncated_actual_late_rsc_window_claims_coverage(self):
        value = report(); window = value["cases"][0]["closedObservations"][0]
        window["atClose"].update(pendingDataRequests=1, pendingRscRequests=1)
        window.update(lateCompletionObserved=True, lateRscCompletionObserved=True, closeDuringPendingRscCovered=True)
        value["cases"][0]["steps"][4].update(lateCompletionObserved=True, lateRscCompletionObserved=True)
        result, _ = perform(value)
        self.assertTrue(result["evidenceIntegrityPassed"], result)
        self.assertTrue(result["observation"]["visibility"]["closeWindows"][0]["closeDuringPendingRscCovered"])
        window.update(truncated=True, observationComplete=False)  # Stale covered=true must be rejected.
        value["visibilityAssessment"].update(requirementStatus="coverage_incomplete", findings=[
            {"width": 390, "close": "button", "kind": "closed_window_coverage_incomplete"}])
        result, _ = perform(value)
        self.assertIn("pending_rsc_coverage_claim", result["issues"])
        window["closeDuringPendingRscCovered"] = False
        result, _ = perform(value)
        self.assertTrue(result["evidenceIntegrityPassed"], result)
        self.assertFalse(result["observation"]["visibility"]["closeWindows"][0]["closeDuringPendingRscCovered"])

    def test_missing_after_settle_panel_or_changed_values_never_accepted_as_pass(self):
        for key, val in [("formVisible", False), ("make", "Toyota"), ("bodyFixed", False),
                         ("sameDocument", False), ("cardTitlesMatch", False)]:
            with self.subTest(key=key):
                value = report(); value["cases"][0]["steps"][1]["snapshot"][key] = val
                result, _ = perform(value)
                self.assertFalse(result["evidenceIntegrityPassed"])

    def test_scroll_invariant_and_back_reopen_sequence(self):
        value = report(); value["cases"][0]["steps"][4].update(actualScrollY=945, absoluteDelta=3)
        result, _ = perform(value); self.assertIn("close_scroll_or_values", result["issues"])
        value = report(); value["cases"][0]["steps"].pop(5)
        result, _ = perform(value); self.assertIn("manual_close_reopen_back_missing", result["issues"])

    def test_request_counts_can_vary_and_canonical_redirect_is_allowed(self):
        value = report(); network = value["cases"][1]["network"]
        network.update(sent=25, observed=38); network["sentMethods"]["GET"] = 25
        network["sentByScope"].update(api=1, static=18)
        value["cases"][1]["redirects"] = []
        result, _ = perform(value)
        self.assertTrue(result["evidenceIntegrityPassed"], result)
        network["sentMethods"]["POST"] = 1
        result, _ = perform(value); self.assertIn("network_read_only_sent_methods", result["issues"])

    def test_health_stop_before_catalog_is_preserved_without_png_requirement(self):
        value = report(); value.update(passed=False, functionalPassed=False, health=[], cases=[],
            error={"stage": "health_before_390", "code": "filter_live_health_runtime"})
        value["visibilityAssessment"]["requirementStatus"] = "coverage_incomplete"
        result, images = perform(value)
        self.assertTrue(result["evidenceIntegrityPassed"], result)
        self.assertFalse(result["functionalPassed"])
        self.assertEqual(result["outcome"], "functional_failure_observed")
        self.assertEqual(images, {})

    def test_actual_precondition_failure_retains_partial_report(self):
        value = report(); value.update(passed=False, functionalPassed=False, health=value["health"][:2],
            cases=value["cases"][:1], error={"stage": "health_after_390", "code": "filter_live_case_failed"})
        mobile = value["cases"][0]
        mobile.update(passed=False, selectionPreconditionFailed=True, steps=mobile["steps"][:1], visibility=[],
            closedObservations=[], screenshots=["390-failure.png"],
            error={"stage": "brand_precondition", "code": "filter_live_ui_or_availability", "timeout": True})
        value["visibilityAssessment"]["requirementStatus"] = "coverage_incomplete"
        result, images = perform(value)
        self.assertTrue(result["evidenceIntegrityPassed"], result)
        self.assertFalse(result["functionalPassed"])
        self.assertEqual(set(images), {"390-failure.png"})
        self.assertTrue(result["observation"]["cases"][0]["selectionPreconditionFailed"])

    def test_run_attempt_source_job_and_artifact_owner_mismatches_rejected(self):
        value = report(); archive = zipped(value)
        for mutate, expected_code in [
            (lambda run, jobs, artifacts: run.update(run_attempt=2), "native_invocation"),
            (lambda run, jobs, artifacts: run.update(head_sha="f" * 40), "native_source"),
            (lambda run, jobs, artifacts: jobs["jobs"][0].update(run_id=1), "native_job_binding"),
            (lambda run, jobs, artifacts: artifacts["artifacts"][0]["workflow_run"].update(head_sha="f" * 40), "native_artifact_owner"),
        ]:
            with self.subTest(code=expected_code):
                run, jobs, artifacts = native(archive); mutate(run, jobs, artifacts)
                result, _ = audit.audit_saved(RUN_ID, run, jobs, artifacts, archive, log(value))
                self.assertIn(expected_code, result["issues"])

    def test_exact_runtime_hash_health_and_native_log_binding_are_required(self):
        for mutate, code in [
            (lambda value: value["sourceHashes"].update({next(iter(value["sourceHashes"])): "f" * 64}), "report_source_hashes"),
            (lambda value: value["health"][0].update(releaseSha="f" * 40), "health_binding"),
            (lambda value: value["cases"][1].update(rsc=[]), "real_rsc_evidence_missing"),
            (lambda value: value["visibilityAssessment"].update(continuousVisibilityProven=True), "visibility_summary_claim"),
            (lambda value: value["cases"][0]["visibility"][0].update(visibleSamples=11), "visibility_samples_contradict_gap_claim"),
        ]:
            with self.subTest(code=code):
                value = report(); mutate(value); result, _ = perform(value)
                self.assertIn(code, result["issues"])
        value = report(); archive = zipped(value); run, jobs, artifacts = native(archive)
        result, _ = audit.audit_saved(RUN_ID, run, jobs, artifacts, archive, b"no verified preflight\n")
        self.assertIn("preflight_log_receipt_missing_or_duplicate", result["issues"])

    def test_digest_crc_unsafe_paths_missing_screens_and_bad_pixels_rejected(self):
        value = report(); archive = zipped(value); run, jobs, artifacts = native(archive)
        altered = archive[:-1] + bytes([archive[-1] ^ 1])
        result, _ = audit.audit_saved(RUN_ID, run, jobs, artifacts, altered, log(value))
        self.assertIn("archive_digest_mismatch", result["issues"])
        for change, code in [
            (lambda files: files.update({"../private.txt": b"PRIVATE_CANARY"}), "archive_unexpected_or_unsafe_path"),
            (lambda files: files.pop("390-selected.png"), "artifact_screenshot_set_mismatch"),
            (lambda files: files.update({"390-selected.png": b"PRIVATE_CANARY"}), "screenshot_not_png"),
            (lambda files: files.update({"390-selected.png": PNGS[1440]}), "screenshot_geometry"),
        ]:
            with self.subTest(code=code):
                result, _ = perform(value, change); self.assertIn(code, result["issues"])
                self.assertNotIn("PRIVATE_CANARY", json.dumps(result))
        stored = zipped(value, compression=zipfile.ZIP_STORED)
        position = stored.index(b"catalog-filter-live-after-release97-v1")
        corrupt = stored[:position] + b"X" + stored[position + 1:]
        run, jobs, artifacts = native(corrupt)  # Match digest to isolate ZIP CRC rejection.
        result, _ = audit.audit_saved(RUN_ID, run, jobs, artifacts, corrupt, log(value))
        self.assertEqual(result["issues"], ["archive_crc"])

    def test_duplicate_json_and_no_artifact_are_not_successful_evidence(self):
        result, _ = perform(archive_changes=lambda files: files.update({"results.json": b'{"version":1,"version":1}'}))
        self.assertIn("duplicate_json_key", result["issues"])
        archive = zipped(report()); run, jobs, _ = native(archive, False)
        jobs["jobs"][0].update(runner_id=0, steps=[])
        result, images = audit.audit_saved(RUN_ID, run, jobs, {"total_count": 0, "artifacts": []})
        self.assertFalse(result["evidenceIntegrityPassed"])
        self.assertIsNone(result["functionalPassed"])
        self.assertEqual(result["outcome"], "no_observer_artifact_available")
        self.assertEqual(images, {})


if __name__ == "__main__":
    unittest.main()

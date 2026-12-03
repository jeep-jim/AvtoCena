#!/usr/bin/env python3
"""Audit this saved diagnostic only. No network, browser or source mutations.

Reuse the frozen receipt verifier without editing it. The adapter changes only
its expected source manifest/kind in memory and validates the added diagnostics.
"""
import copy
import hashlib
import importlib.util
import json
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent
BASE = ROOT.parent
RUN = 47057898581
EXPECTED_SHA = "eeaf1340950fc2c14b7b2cd152a52c4a138cc75a9de8cf1f6eacbaff51ebfe2f"
AUDITOR_SHA = "78d2cd7ca17bd7b1a14002bcb20b7c74311620508c13098d4c644e1bf32988ce"
AUDITOR = BASE / "filter-live-after-release97-receipt-audit/audit_receipt.py"
METHODS = set("GET HEAD POST PUT PATCH DELETE OPTIONS TRACE CONNECT OTHER".split())
RESOURCES = set("Document Stylesheet Image Media Font Script TextTrack XHR Fetch Prefetch EventSource WebSocket Manifest SignedExchange Ping CSPViolationReport Preflight Other Unknown".split())
QUERY_KEYS = set("market make model city _rsc scope countOnly page pageSize v".split())
PATHS = {"/api/autobot", "/manifest.json", "/model-directory.5cb0bd0b5c60ebbd.json",
         "/favicon.ico", "/favicon-dark.ico", "/favicon-light.ico", "/favicon-round-v3.ico",
         "/apple-touch-icon.png", "/apple-touch-icon-dark.png", "/apple-touch-icon-light.png"}
DESCRIPTOR_KEYS = set("requestOrdinal selectionStage blockedScope classifierScope classifierAllows classifierFatal budgetBlocked alreadyFailed method resourceType sameOrigin urlParseable pathnameSha256 pathnameUtf8Bytes knownPublicPathname queryParameterCount queryKeyNames queryKeyNamesSha256".split())


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def require(ok, code):
    if not ok:
        raise ValueError(code)


def integer(value, lower=0):
    return type(value) is int and value >= lower


def is_hash(value):
    return isinstance(value, str) and re.fullmatch(r"[0-9a-f]{64}", value) is not None


def descriptor(value, network, first=False):
    require(isinstance(value, dict) and set(value) == DESCRIPTOR_KEYS, "diagnostic_exact_keys")
    require(integer(value["requestOrdinal"], 1) and value["requestOrdinal"] <= network["observed"]
            and type(value["selectionStage"]) is int and value["selectionStage"] in (0, 1, 2), "diagnostic_ordinal")
    require(all(type(value[key]) is bool for key in ("classifierAllows", "classifierFatal", "budgetBlocked", "alreadyFailed", "urlParseable")), "diagnostic_bool")
    require(all(isinstance(value[key], str) and re.fullmatch(r"[a-z_]{1,50}", value[key])
                for key in ("blockedScope", "classifierScope")), "diagnostic_scope")
    require(value["method"] in METHODS and value["resourceType"] in RESOURCES, "diagnostic_enum")
    if value["urlParseable"]:
        require(type(value["sameOrigin"]) is bool and is_hash(value["pathnameSha256"])
                and integer(value["pathnameUtf8Bytes"], 1) and integer(value["queryParameterCount"])
                and is_hash(value["queryKeyNamesSha256"]), "diagnostic_parsed_shape")
        names = value["queryKeyNames"]
        require(names is None or isinstance(names, list) and all(type(key) is str and key in QUERY_KEYS for key in names)
                and names == sorted(set(names)) and len(names) <= value["queryParameterCount"], "diagnostic_query_keys")
        if value["queryParameterCount"] == 0:
            require(names == [] and value["queryKeyNamesSha256"] == sha(b""), "diagnostic_empty_query")
        known = value["knownPublicPathname"]
        require(known is None or known in PATHS and value["sameOrigin"] is True
                and sha(known.encode()) == value["pathnameSha256"]
                and len(known.encode()) == value["pathnameUtf8Bytes"], "diagnostic_public_literal")
    else:
        require(all(value[key] is None for key in ("sameOrigin", "pathnameSha256", "pathnameUtf8Bytes",
                "knownPublicPathname", "queryParameterCount", "queryKeyNames", "queryKeyNamesSha256")), "diagnostic_unparsed_shape")
    require(value["blockedScope"] == ("budget" if value["budgetBlocked"] else value["classifierScope"]), "diagnostic_blocked_scope")
    if first:
        require(not value["alreadyFailed"] and (value["budgetBlocked"] or value["classifierFatal"]), "first_failure_predicate")
        expected = "filter_live_request_budget" if value["budgetBlocked"] else "filter_live_blocked_" + value["blockedScope"]
        require(network["failure"] == expected, "first_failure_latch")
    return copy.deepcopy(value)


def diagnostics(report):
    require(report.get("diagnostic") == {"kind": "blocked_request_scope_only", "maxFirstBlockedSamplesPerCase": 8,
            "firstFailureRetainedSeparately": True, "rawUrlsOrQueryValuesRecorded": False,
            "permissionAndFatalSemanticsUnchanged": True}, "diagnostic_contract")
    result = []
    for row in report["cases"]:
        net = row["network"]
        samples = net.get("blockedRequestSamples")
        require(isinstance(samples, list) and len(samples) == min(8, sum(net["blocked"].values())), "diagnostic_sample_count")
        checked = [descriptor(item, net) for item in samples]
        require([item["requestOrdinal"] for item in checked] == sorted({item["requestOrdinal"] for item in checked}), "diagnostic_sample_order")
        require(type(net.get("blockedRequestSamplesTruncated")) is bool
                and net["blockedRequestSamplesTruncated"] == (sum(net["blocked"].values()) > 8), "diagnostic_sample_truncation")
        first = descriptor(net["firstFailureRequest"], net, True) if net.get("firstFailureRequest") is not None else None
        result.append({"width": row["width"], "firstBlockedSamples": checked,
                       "blockedSamplesTruncated": net["blockedRequestSamplesTruncated"], "firstFailureRequest": first,
                       "blockedSampleTruncationIsSeparateFromPanelSampling": True})
    return result


def main():
    require(sha(AUDITOR.read_bytes()) == AUDITOR_SHA, "frozen_auditor_changed")
    expected_raw = (ROOT / "expected-source.json").read_bytes()
    require(sha(expected_raw) == EXPECTED_SHA, "expected_source_changed")
    expected = json.loads(expected_raw)
    spec = importlib.util.spec_from_file_location("frozen_live_filter_auditor", AUDITOR)
    verifier = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(verifier)
    # Deliberate diagnostic identity binding; no acceptance predicates change.
    verifier.KIND = "catalog-filter-scope-diagnostic-v1"
    verifier.EXPECTED_SHA256 = EXPECTED_SHA
    private = ROOT / "private"
    read = lambda name: (private / name).read_bytes()
    parsed = lambda name: verifier.json_bytes(read(name))
    native = parsed("native-commit.json")
    require(sha(read("native-commit.json")) == expected["nativeSourceProofSha256"], "native_source_pin")
    require(native["sha"] == expected["controllerSha"] and native["tree"]["sha"] == expected["controllerTree"]
            and [item["sha"] for item in native["parents"]] == [expected["runtimeSha"]], "native_source_tuple")
    repo = BASE / "filter-scope-diagnostic-7362"
    additions = json.loads((BASE / "filter-scope-diagnostic-preparation/file-manifest.json").read_text())["files"]
    added_paths = {item["path"] for item in additions}
    require(sha((BASE / "filter-scope-diagnostic-preparation/file-manifest.json").read_bytes())
            == expected["preparationManifestSha256"], "reviewed_manifest_pin")
    require(sha((BASE / "filter-scope-diagnostic-independent-review/independent-review.json").read_bytes())
            == expected["preparationPeerReviewSha256"], "peer_review_pin")
    for path, digest in expected["sourceHashes"].items():
        raw = (repo / path).read_bytes() if path in added_paths else subprocess.check_output(
            ["git", "show", expected["runtimeSha"] + ":" + path], cwd=repo)
        require(sha(raw) == digest, "exact_source_hash_mismatch")
    result, images = verifier.audit_saved(RUN, parsed("run.json"), parsed("jobs.json"), parsed("artifacts.json"),
                    read("artifact.zip"), read("job.log"), expected)
    require(result["evidenceIntegrityPassed"], "saved_receipt_integrity_failed")
    report = parsed("results.json")
    require(sha(read("results.json")) == result["archive"]["reportSha256"], "separate_report_matches_zip")
    result["diagnostics"] = diagnostics(report)
    first = result["diagnostics"][0]["firstFailureRequest"]
    path = "/api/catalog/rates"
    require(first["sameOrigin"] is True and first["method"] == "GET" and first["resourceType"] == "XHR"
            and first["queryParameterCount"] == 0 and first["pathnameUtf8Bytes"] == len(path.encode())
            and first["pathnameSha256"] == sha(path.encode()), "fixed_actual_path_mapping")
    source_paths = ("apps/web/lib/catalog/public-rates-client.ts", "apps/web/app/(public)/api/catalog/rates/route.ts")
    sources = []
    for source_path in source_paths:
        raw = subprocess.check_output(["git", "show", expected["runtimeSha"] + ":" + source_path], cwd=repo)
        sources.append({"path": source_path, "bytes": len(raw), "sha256": sha(raw)})
    result["firstFailureSourceMapping"] = {"runtimeSha": expected["runtimeSha"], "pathname": path,
        "pathnameUtf8Bytes": len(path.encode()), "pathnameSha256": sha(path.encode()), "match": True,
        "sourceFiles": sources, "attribution": "Bound only to this run's first-failure descriptor; the original observer run did not record its rejected path."}
    result["kind"] = "live-filter-denied-scope-saved-receipt-audit-v1"
    result["adapter"] = {"frozenAuditorSha256": AUDITOR_SHA, "sourceManifestSha256": EXPECTED_SHA,
        "changedInMemory": ["expected source manifest", "report kind"], "frozenAuditorModified": False,
        "functionalAndVisibilityPredicatesChanged": False, "additionalValidation": "Exact diagnostic shape, privacy enums, cap, first-failure latch and fixed source-path hash mapping."}
    result["source"]["all12HashesVerifiedAgainstExactSource"] = True
    result["visualReview"] = {"file": "390-failure.png", "reviewed": True,
        "observations": ["Outer mobile filter panel is open in this frame.", "China and Novokuznetsk are selected.",
                         "Make and model remain unselected.", "This single frame does not establish persistence across parameter changes."],
        "desktopImageAvailable": False}
    out = ROOT / "audit-result.json"
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    for name, raw in images.items():
        require((ROOT / "decoded-images" / name).read_bytes() == raw, "decoded_image_matches_zip")
    print(json.dumps({"integrity": result["evidenceIntegrityPassed"], "functional": result["functionalPassed"],
        "issues": result["issues"], "firstFailurePath": path, "auditSha256": sha(out.read_bytes())}))


if __name__ == "__main__":
    main()

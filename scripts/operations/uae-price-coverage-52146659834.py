"""Compare the exact active and rollback UAE SQLite snapshots without changing either."""

from collections import Counter
from contextlib import closing
import fcntl
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import stat

ROOT = Path("/opt/avtocena/catalog-uae")
LOCK = Path("/run/lock/avtocena-uae-generation.lock")
CURRENT = {"generationId": "gen_uae_52146659834_1",
           "manifestSha256": "28819fca79f4fb3af59c7f9de1437054d32fe42fa77d2e930623ab59899e0cea"}
ROLLBACK = {"generationId": "gen_uae_51815805664_1",
            "manifestSha256": "83ee22a2a65431c58b45ced9886aaf026d7253196624cc2e3355b828eb03b6b4"}
FIELDS = ("year", "engineCc", "powerHp", "powerKw", "thirtyMinutePowerKw",
          "utilizationPowerKw", "icePowerKw", "fuel", "powertrainKind", "sourcePrice")
MISSING = {"missing_engine_cc", "missing_year", "missing_power_hp", "missing_peak_power",
           "missing_utilization_power_kw", "missing_certified_30min_kw", "missing_ice_power_kw"}
PRICE = "CAST(json_extract(projection_json,'$.totalRub') AS REAL)"
SELLER = "CAST(json_extract(projection_json,'$.sellerPriceRub') AS REAL)"


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def checked_file(path, maximum):
    info = path.lstat()
    require(path.resolve(strict=True) == path and stat.S_ISREG(info.st_mode)
            and info.st_uid == 0 and 0 < info.st_size <= maximum, "unsafe_file")
    return info


def digest(path, maximum):
    info = checked_file(path, maximum)
    with path.open("rb") as entry:
        value = hashlib.file_digest(entry, "sha256").hexdigest()
    after = checked_file(path, maximum)
    require((info.st_ino, info.st_size, info.st_mtime_ns)
            == (after.st_ino, after.st_size, after.st_mtime_ns), "file_changed")
    return value


def generation(reference):
    folder = ROOT / "generations" / reference["generationId"]
    manifest_path = folder / "GENERATION.json"
    require(digest(manifest_path, 256 * 1024) == reference["manifestSha256"], "manifest_binding")
    manifest = json.loads(manifest_path.read_bytes())
    require(manifest["kind"] == "uae-local-generation-v1" and manifest["market"] == "uae"
            and manifest["generationId"] == reference["generationId"] and manifest["prepared"] is True,
            "generation_identity")
    path = folder / "details.sqlite"
    require(manifest["files"]["details"]["name"] == path.name and
            digest(path, 1024 ** 3) == manifest["files"]["details"]["sha256"], "details_binding")
    context = folder / "RUNTIME_CONTEXT.json"
    require(digest(context, 1024 ** 2) == manifest["files"]["context"]["sha256"], "context_binding")
    receipt = json.loads(context.read_bytes())["receipt"]
    inputs = {row["file"]: row["sha256"] for row in receipt["files"]}
    return manifest, path, inputs


def coverage(db):
    total, priced, seller = db.execute(
        f"SELECT count(*),sum(CASE WHEN {PRICE}>0 THEN 1 ELSE 0 END),"
        f"sum(CASE WHEN coalesce({PRICE},0)<=0 AND {SELLER}>0 THEN 1 ELSE 0 END) FROM offers"
    ).fetchone()
    return {"rows": total, "priced": priced, "sellerOnly": seller, "unpriced": total - priced - seller}


def present(value):
    return value is not None and value != "" and value != 0


def transition_report(previous, current):
    moved, lost, changed, new_missing = Counter(), Counter(), Counter(), Counter()
    for offer_id, old_text in previous.execute(f"SELECT id,full_json FROM offers WHERE {PRICE}>0"):
        row = current.execute(f"SELECT {PRICE},{SELLER},full_json FROM offers WHERE id=?", (offer_id,)).fetchone()
        if row is None:
            moved["absent"] += 1
            continue
        total, seller, text = row
        if (total or 0) > 0:
            moved["priced"] += 1
            continue
        moved["sellerOnly" if (seller or 0) > 0 else "unpriced"] += 1
        old, new = json.loads(old_text), json.loads(text)
        for field in FIELDS:
            before, after = old.get(field), new.get(field)
            if present(before) and not present(after):
                lost[field] += 1
            if before != after:
                changed[field] += 1
        snapshot = new.get("calculationSnapshot") or {}
        missing = {reason for reason in (snapshot.get("missing") or []) if isinstance(reason, str)}
        for reason in missing:
            new_missing[reason if reason in MISSING else "other"] += 1
        if not missing:
            new_missing["no_recorded_code"] += 1
    return {"previouslyPricedTransitions": dict(moved), "changedNormalizedFields": dict(changed),
            "lostNormalizedFields": dict(lost), "currentMissingCalculationCodes": dict(new_missing)}


def observe():
    lock = os.open(LOCK, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
    try:
        info = os.fstat(lock)
        require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1, "unsafe_lock")
        fcntl.flock(lock, fcntl.LOCK_SH | fcntl.LOCK_NB)
        pointer_path = ROOT / "accepted.json"
        checked_file(pointer_path, 4096)
        initial = pointer_path.read_bytes()
        pointer = json.loads(initial)
        require(pointer["kind"] == "uae-local-accepted-v1" and pointer["market"] == "uae"
                and pointer["current"] == CURRENT and pointer["rollback"] == ROLLBACK, "accepted_pair_changed")
        old_manifest, old_path, old_inputs = generation(ROLLBACK)
        new_manifest, new_path, new_inputs = generation(CURRENT)
        with (closing(sqlite3.connect(old_path.as_uri() + "?mode=ro&immutable=1", uri=True)) as old,
              closing(sqlite3.connect(new_path.as_uri() + "?mode=ro&immutable=1", uri=True)) as new):
            old.execute("PRAGMA query_only=ON")
            new.execute("PRAGMA query_only=ON")
            old_coverage, new_coverage = coverage(old), coverage(new)
            for manifest, counts in [(old_manifest, old_coverage), (new_manifest, new_coverage)]:
                require(counts["rows"] == manifest["rows"] and
                        counts["priced"] == manifest["reconciliation"]["pricedRows"], "coverage_binding")
            transitions = transition_report(old, new)
        require(sum(transitions["previouslyPricedTransitions"].values()) == old_coverage["priced"], "transition_binding")
        require(pointer_path.read_bytes() == initial, "accepted_pair_changed")
        changed_inputs = {name for name in old_inputs.keys() | new_inputs.keys()
                          if old_inputs.get(name) != new_inputs.get(name)}
        known_inputs = {"data/catalog-editorial/current.json": "editorial",
                        "data/markets/markets.json": "market_settings"}
        return {"status": "observed", "oldGeneration": ROLLBACK["generationId"],
                "currentGeneration": CURRENT["generationId"], "oldCoverage": old_coverage,
                "currentCoverage": new_coverage,
                "pricingRuntimeChanged": old_manifest["pricingRuntimeSha"] != new_manifest["pricingRuntimeSha"],
                "changedFrozenInputCount": len(changed_inputs),
                "changedKnownInputs": [label for name, label in known_inputs.items() if name in changed_inputs],
                **transitions}
    finally:
        os.close(lock)


if __name__ == "__main__":
    try:
        print(json.dumps({"kind": "uae-price-coverage-v1", **observe()}, separators=(",", ":")))
    except (ValueError, KeyError, TypeError, OSError, sqlite3.Error) as error:
        bounded = {"unsafe_lock", "unsafe_file", "file_changed", "manifest_binding", "generation_identity",
                   "details_binding", "context_binding", "accepted_pair_changed", "coverage_binding", "transition_binding"}
        reason = "lock_busy" if isinstance(error, BlockingIOError) else str(error) if str(error) in bounded else "observation_unavailable"
        print(json.dumps({"kind": "uae-price-coverage-v1", "status": "failed", "reason": reason}))
        raise SystemExit(1) from None

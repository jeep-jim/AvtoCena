import hashlib
import json
import runpy
from pathlib import Path
import sqlite3
import unittest
from tempfile import TemporaryDirectory
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/operations/uae-price-coverage-52146659834.py"
PROBE = runpy.run_path(str(SCRIPT))


def database(db, rows):
    db.execute("CREATE TABLE offers(id TEXT PRIMARY KEY, full_json TEXT, projection_json TEXT)")
    db.executemany("INSERT INTO offers VALUES (?,?,?)", [
        (key, json.dumps(detail), json.dumps(view)) for key, detail, view in rows
    ])
    return db


class UaePriceCoverage(unittest.TestCase):
    def test_accepts_the_serving_layout_without_the_private_context_file(self):
        generation = PROBE["generation"]
        with TemporaryDirectory() as temporary:
            root = Path(temporary)
            identity = "gen_uae_1234_1"
            folder = root / "generations" / identity
            folder.mkdir(parents=True)
            details = folder / "details.sqlite"
            details.write_bytes(b"local saved detail fixture")
            manifest = folder / "GENERATION.json"
            sha = lambda path: hashlib.sha256(path.read_bytes()).hexdigest()
            manifest.write_text(json.dumps({
                "kind": "uae-local-generation-v1", "market": "uae", "generationId": identity,
                "prepared": True, "files": {"details": {"name": details.name, "sha256": sha(details)}},
                "contextReceiptSha256": "a" * 64,
            }))
            ref = {"generationId": identity, "manifestSha256": sha(manifest)}
            with patch.dict(generation.__globals__, {"ROOT": root, "digest": lambda path, limit: sha(path)}):
                actual, result = generation(ref)
                self.assertEqual(result, details)
                self.assertEqual(actual["generationId"], identity)
                details.write_bytes(b"changed")
                with self.assertRaisesRegex(ValueError, "details_binding"):
                    generation(ref)


    def test_tracks_same_ids_and_keeps_absence_separate_from_unpriced(self):
        old, new = sqlite3.connect(":memory:"), sqlite3.connect(":memory:")
        try:
            database(old, [
                ("a", {"powerHp": 120}, {"totalRub": 1000}),
                ("b", {"engineCc": 1600}, {"totalRub": 1000}),
                ("c", {}, {"totalRub": 1000}),
                ("d", {}, {"sellerPriceRub": 700}),
            ])
            database(new, [
                ("a", {"powerHp": None, "calculationSnapshot": {"missing": ["missing_power_hp", "free text"]}},
                 {"sellerPriceRub": 700}),
                ("c", {"calculationSnapshot": {"missing": None}}, {}),
                ("d", {}, {"totalRub": 800}),
            ])
            self.assertEqual(PROBE["coverage"](old), {"rows": 4, "priced": 3, "sellerOnly": 1, "unpriced": 0})
            self.assertEqual(PROBE["coverage"](new), {"rows": 3, "priced": 1, "sellerOnly": 1, "unpriced": 1})
            report = PROBE["transition_report"](old, new)
            self.assertEqual(report["previouslyPricedTransitions"], {"sellerOnly": 1, "absent": 1, "unpriced": 1})
            self.assertEqual(report["lostNormalizedFields"], {"powerHp": 1})
            self.assertEqual(report["currentMissingCalculationCodes"],
                             {"missing_power_hp": 1, "other": 1, "no_recorded_code": 1})
            self.assertNotIn("free text", json.dumps(report))
        finally:
            old.close()
            new.close()


if __name__ == "__main__":
    unittest.main()

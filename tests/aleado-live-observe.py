import runpy
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
observe = runpy.run_path(str(ROOT / "scripts/catalog-next/aleado-live-observe.py"))


class AleadoObserverTest(unittest.TestCase):
    def test_public_stock_names_match_aleado_offer_names(self):
        requests = []

        def site_json(path):
            requests.append(path)
            name = "sold" if path.endswith("stock=auction") else "trades"
            return {"provider": "aleado", "total": 900, "items": [{"id": "aleado-" + name + "-1"}]}

        live_total = observe["live_total"]
        with patch.dict(live_total.__globals__, {"site_json": site_json}):
            self.assertEqual(live_total("sold", "auction"), 900)
            self.assertEqual(live_total("trades", "trades"), 900)
        self.assertEqual(requests, [
            "/api/catalog/search?market=japan&stock=auction",
            "/api/catalog/search?market=japan&stock=trades",
        ])

    def test_foreign_provider_zero_results_and_foreign_offers_are_unavailable(self):
        live_total = observe["live_total"]
        valid = {"provider": "aleado", "total": 42, "items": [{"id": "aleado-trades-1"}]}
        for change in ({"provider": "aj"}, {"total": 0}, {"items": [{"id": "legacy-id"}]}):
            with self.subTest(change=change), patch.dict(
                live_total.__globals__, {"site_json": lambda _: {**valid, **change}}
            ):
                with self.assertRaises(ValueError):
                    live_total("trades", "trades")

    def test_probe_keeps_only_canonical_public_json_routes(self):
        site_json = observe["site_json"]
        with patch.object(observe["subprocess"], "check_output", return_value=b'{"ok":true}') as public:
            self.assertEqual(site_json("/api/health"), {"ok": True})
        args = public.call_args.args[0]
        self.assertIn("avtocena.com:443:127.0.0.1", args)
        self.assertNotIn("--location", args)
        self.assertIn("https://avtocena.com/api/health", args)
        self.assertIn("--max-filesize", args)


if __name__ == "__main__":
    unittest.main()

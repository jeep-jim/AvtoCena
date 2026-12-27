import json
import runpy
import subprocess
import unittest
from pathlib import Path

PROBE = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/operations/dealer-usd-observation.py"))
PRELUDE = r"""
const responses = JSON.parse(process.argv[2]);
let requests = 0;
globalThis.fetch = async (url, init) => {
  const reply = responses[requests++];
  if (!reply || url !== 'https://jq.profinance.ru/html/htmlquotes/' + reply.path
      || (init.method || 'GET') !== reply.method || init.redirect !== 'manual') throw Error('unexpected request');
  if (init.method === 'POST' && init.body !== '1;SID=FixtureSession;LP=;NCHL=;NCHPL=;SP=;S=USDRUB;\n') {
    throw Error('wrong quote payload');
  }
  return new Response(reply.body, {status:reply.status});
};
"""


def session(body="qtable.htm?SID=FixtureSession&", status=200):
    return {"path": "site.jsp", "method": "GET", "body": body, "status": status}


def quote(body):
    return {"path": "q", "method": "POST", "body": body, "status": 200}


class DealerUsdObservation(unittest.TestCase):
    def run_fixture(self, *responses):
        result = subprocess.check_output(["node", "--input-type=module", "-", json.dumps(responses)],
                                         input=PRELUDE + PROBE["SOURCE_PROBE"], text=True, timeout=5)
        self.assertNotIn("FixtureSession", result)
        self.assertNotIn("81.858", result)
        return json.loads(result)

    def test_parses_the_provider_response_without_printing_it(self):
        result = self.run_fixture(session(), quote("TICK=USDRUB;S=USD/RUB;T=18:12:00;LP=-81.858;"))
        self.assertEqual(result, {"phase": "quote", "status": "received"})

    def test_separates_session_http_refusal_and_markup_changes(self):
        self.assertEqual(self.run_fixture(session("", 503)),
                         {"phase": "session", "status": "http_error", "httpStatus": 503})
        self.assertEqual(self.run_fixture(session("<html>no quote frame</html>")),
                         {"phase": "session", "status": "session_marker_missing"})

    def test_other_ticker_does_not_establish_usd_quote_freshness(self):
        result = self.run_fixture(session(), quote("TICK=EURRUB;S=EUR/RUB;T=18:12:00;LP=81.858;"))
        self.assertEqual(result, {"phase": "quote", "status": "usd_quote_missing"})


if __name__ == "__main__":
    unittest.main()

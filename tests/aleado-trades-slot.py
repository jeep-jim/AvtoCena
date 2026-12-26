import ast
import datetime as dt
import json
from pathlib import Path
import tempfile
import textwrap
import unittest

workflow = Path('.github/workflows/aleado-japan-cycle.yml').read_text()
host_source = workflow.split("<<'CHECK'\n", 1)[1].split('\n          CHECK', 1)[0]
tree = ast.parse(textwrap.dedent(host_source))
guard = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == 'trades_already_published')
scope = {'json': json}
exec(compile(ast.Module(body=[guard], type_ignores=[]), '<aleado-slot>', 'exec'), scope)


def stamp(iso):
    return int(dt.datetime.fromisoformat(iso).timestamp())


class AleadoTradesSlot(unittest.TestCase):
    def setUp(self):
        root = self.enterContext(tempfile.TemporaryDirectory())
        self.receipt = Path(root) / 'section-times.json'
        self.due = scope['trades_already_published']

    def test_duplicate_is_refused_until_the_next_daily_slot(self):
        self.receipt.write_text(json.dumps({'trades': stamp('2026-12-26T05:13:00+07:00')}))
        self.assertTrue(self.due(self.receipt, stamp('2026-12-27T04:59:59+07:00')))
        self.assertFalse(self.due(self.receipt, stamp('2026-12-27T05:00:00+07:00')))

    def test_missing_trades_receipt_leaves_original_bootstrap_behaviour(self):
        now = stamp('2026-12-27T05:19:00+07:00')
        self.assertFalse(self.due(self.receipt, now))
        self.receipt.write_text(json.dumps({'sold': now - 10}))
        self.assertFalse(self.due(self.receipt, now))

    def test_uncertain_receipt_cannot_authorize_a_second_fetch(self):
        now = stamp('2026-12-27T05:19:00+07:00')
        for value in (True, 'yesterday', now + 1, 0):
            with self.subTest(value=value):
                self.receipt.write_text(json.dumps({'trades': value}))
                with self.assertRaises(ValueError):
                    self.due(self.receipt, now)


if __name__ == '__main__':
    unittest.main()

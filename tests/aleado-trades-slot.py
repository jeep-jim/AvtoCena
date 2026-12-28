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
guard_names = {'sold_already_published', 'trades_already_published', 'reviewed_web_reader'}
guards = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in guard_names]
scope = {'json': json}
exec(compile(ast.Module(body=guards, type_ignores=[]), '<aleado-slot>', 'exec'), scope)


def stamp(iso):
    return int(dt.datetime.fromisoformat(iso).timestamp())


class AleadoTradesSlot(unittest.TestCase):
    def setUp(self):
        root = self.enterContext(tempfile.TemporaryDirectory())
        self.receipt = Path(root) / 'section-times.json'
        self.due = scope['trades_already_published']

    def test_sold_receipt_rollover(self):
        due = scope['sold_already_published']
        self.assertFalse(due(self.receipt, stamp('2026-12-28T03:00:00+00:00')))
        self.receipt.write_text(json.dumps({'sold': stamp('2026-12-20T03:00:00+00:00')}))
        for at, expected in [('2026-12-31T17:59:59',True),('2026-12-31T18:00:00',False),('2027-01-14T18:00:00',False)]:
            self.assertEqual(due(self.receipt,stamp(at+'+00:00')),expected)
        self.receipt.write_text('{"sold":null}')
        with self.assertRaises(ValueError):
            due(self.receipt,stamp('2026-12-28T03:00:00+00:00'))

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


class AleadoReaderAdmission(unittest.TestCase):
    def test_verified_live_reader_and_its_rollback_are_admitted(self):
        reviewed = scope['reviewed_web_reader']
        for sha in (
            '61c95691298392332cf16987bd7a3d09f3595689',
            'f9b2af5f42fe98c222592dcd06eec601e203e534',
            'eef58928b89550c8a9e935441e91538d3191971f',
            '583fe72e081b42f4358b4c6a2e95bac7f0b5ac11',
            '1cf2a3d8b9c5a7c3c285d18ed8a03a71000274b1',
            'b074442b85a9a7efcd00d7d21daf8617d810e58d',
            '318a46d56d2589db8210427aa581473da73370a5',
            'd082325924a10f159f6aae3a3c0c58ef813e5d6c',
            'a96c7914679b4256b33f5b3474be6b85bf2cbea3',
            '36a04a9611c4389a112ba30e25991dcf8e37acbf',
            '758a17a9032348772ae8b12b82efb301177f2769',
            'cc34bda98c52cc922a8ac9f48625d53c34655fd8',
            '58b9f63171b221e52104981a0bb839db1f784260',
        ):
            with self.subTest(sha=sha):
                self.assertTrue(reviewed(sha))
                self.assertFalse(reviewed(sha[:-1]))
                different_last_digit = '1' if sha[-1] == '0' else '0'
                self.assertFalse(reviewed(sha[:-1] + different_last_digit))

    def test_host_calls_the_reader_gate_before_rates_and_supplier_access(self):
        check = next(node for node in tree.body if isinstance(node, ast.Assert)
                     and isinstance(node.msg, ast.Constant) and node.msg.value == 'unreviewed Aleado web reader')
        rates = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == 'rates')
        self.assertEqual(ast.unparse(check.test), 'reviewed_web_reader(sha)')
        self.assertLess(check.lineno, rates.lineno)


if __name__ == '__main__':
    unittest.main()

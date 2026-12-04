import copy
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import signal
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

SOURCE = Path(__file__).resolve().parents[1] / 'scripts/korea-seller-status-audit-20261204.py'


class AuditTests(unittest.TestCase):
    def setUp(self):
        spec = importlib.util.spec_from_file_location('korea_seller_audit_fixture', SOURCE)
        self.audit = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.audit)
        self.temporary = tempfile.TemporaryDirectory(prefix='korea-seller-status-audit-')
        self.addCleanup(self.temporary.cleanup)
        self.audit.ROOT = Path(self.temporary.name) / 'catalog'
        self.audit.LOCK = Path(self.temporary.name) / 'lock'
        self.audit.OWNER_UID = os.getuid()
        self.audit.EXPECTED_ROWS = 5
        self.audit.LOCK.touch(mode=0o600)
        self.folder = self.audit.ROOT / 'generations' / self.audit.GENERATION
        self.folder.mkdir(parents=True)
        for folder in (self.audit.ROOT, self.folder.parent, self.folder):
            folder.chmod(0o755)
        self.database = self.folder / 'details.sqlite'
        db = sqlite3.connect(self.database)
        db.execute('CREATE TABLE offers(id TEXT PRIMARY KEY,full_json TEXT,projection_json TEXT)')
        for index, (price, seller, status) in enumerate([(1200000, None, 'ready'), (None, 780000, 'needs_data'),
                                                       (None, 32500, 'estimated'), (None, 32500, 'ready'),
                                                       (None, None, 'needs_currency_rate')]):
            full = {'id': 'PRIVATE-ID-' + str(index), 'sourceOfferId': 'PRIVATE-LOT',
                    'url': 'https://private.invalid/PRIVATE-TOKEN', 'private': {'text': 'SECRET-RECORD'},
                    'totalRub': price, 'sellerPriceRub': seller, 'calculationStatus': status,
                    'catalogPricingMode': 'seller' if price is None else None}
            projection = {key: value for key, value in full.items() if key in
                          ('id', 'totalRub', 'sellerPriceRub', 'calculationStatus', 'catalogPricingMode')}
            db.execute('INSERT INTO offers VALUES(?,?,?)', (str(index), json.dumps(full), json.dumps(projection)))
        db.commit()
        db.close()
        self.database.chmod(0o400)
        self.seal()

    def seal(self, transform=lambda value: None):
        raw = self.database.read_bytes()
        value = {'version': 1, 'kind': 'korea-local-generation-v1', 'market': 'korea', 'minimumYear': 2015,
                 'generationId': self.audit.GENERATION, 'pricingRuntimeSha': self.audit.PRICING_RUNTIME,
                 'rows': 5, 'source': {'identity': {'provider': 'auto_api_encar', 'scope': {'year_from': 2015}}},
                 'reconciliation': {'admittedRows': 5, 'pricedRows': 1, 'sellerOnlyRows': 3, 'unpricedRows': 1},
                 'files': {'details': {'name': 'details.sqlite', 'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest()}}}
        transform(value)
        manifest = self.folder / 'GENERATION.json'
        if manifest.exists():
            manifest.chmod(0o600)
        manifest.write_text(json.dumps(value))
        manifest.chmod(0o400)
        self.audit.MANIFEST_SHA256 = hashlib.sha256(manifest.read_bytes()).hexdigest()
        self.pointer = self.audit.ROOT / 'accepted.json'
        self.pointer.write_text(json.dumps({'version': 1, 'kind': 'korea-local-accepted-v1', 'market': 'korea',
                                           'current': {'generationId': self.audit.GENERATION,
                                                       'manifestSha256': self.audit.MANIFEST_SHA256}, 'rollback': None}))
        self.pointer.chmod(0o600)

    def test_real_sqlite_full_counts_statuses_and_no_private_output(self):
        result = self.audit.observe()
        for axis in ('full', 'projection'):
            counts = result['metrics'][axis]
            self.assertEqual([counts[key] for key in ('rows', 'pricedRows', 'sellerOnlyRows', 'unpricedRows')], [5, 1, 3, 1])
            self.assertEqual(counts['statusCounts']['needs_data'], 1)
            self.assertEqual(counts['statusCounts']['estimated'], 1)
            self.assertEqual(counts['statusCounts']['ready'], 1)
            self.assertEqual(counts['nonNeedsDataSellerRows'], 2)
        self.assertFalse(result['activeApplicationObserved'])
        self.assertFalse(result['renderabilityMeasured'])
        self.assertEqual(result['metrics']['fullProjectionSellerStatusMismatchRows'], 0)
        self.assertLess(len(json.dumps(result).encode()), self.audit.OUTPUT_BYTES)
        for private in ('PRIVATE', 'SECRET', 'https://', 'sourceOfferId', 'url'):
            self.assertNotIn(private, json.dumps(result))

    def test_projection_status_mismatch_and_unknown_status_stay_fixed_counts(self):
        self.database.chmod(0o600)
        with sqlite3.connect(self.database) as db:
            row = json.loads(db.execute("SELECT projection_json FROM offers WHERE id='2'").fetchone()[0])
            row['calculationStatus'] = 'PRIVATE-STATUS-https://secret.invalid'
            db.execute("UPDATE offers SET projection_json=? WHERE id='2'", (json.dumps(row),))
        self.database.chmod(0o400)
        self.seal()
        result = self.audit.observe()
        self.assertEqual(result['metrics']['projection']['statusCounts']['other'], 1)
        self.assertEqual(result['metrics']['fullProjectionSellerStatusMismatchRows'], 1)
        self.assertNotIn('PRIVATE', json.dumps(result))

    def test_wrong_pointer_runtime_and_full_file_hash_refuse(self):
        original = self.pointer.read_text()
        self.pointer.write_text(original.replace(self.audit.GENERATION, 'gen_korea_1_1'))
        with self.assertRaisesRegex(RuntimeError, 'pointer'):
            self.audit.observe()
        self.pointer.write_text(original)
        self.seal(lambda value: value.update(pricingRuntimeSha='b' * 40))
        with self.assertRaisesRegex(RuntimeError, 'manifest'):
            self.audit.observe()
        self.seal()
        self.database.chmod(0o600)
        raw = bytearray(self.database.read_bytes())
        raw[-1] ^= 1
        self.database.write_bytes(raw)
        self.database.chmod(0o400)
        with self.assertRaisesRegex(RuntimeError, 'checksum'):
            self.audit.observe()

    def test_symlinks_and_writable_details_refuse(self):
        self.database.chmod(0o600)
        with self.assertRaisesRegex(RuntimeError, 'file_size'):
            self.audit.observe()
        self.database.chmod(0o400)
        real = self.database.with_suffix('.private')
        self.database.rename(real)
        self.database.symlink_to(real)
        with self.assertRaises(OSError):
            self.audit.observe()

    def test_pointer_and_database_changes_during_query_refuse(self):
        original = self.audit.scan_counts
        def changed_pointer(*args):
            result = original(*args)
            self.pointer.write_text(self.pointer.read_text() + ' ')
            return result
        with patch.object(self.audit, 'scan_counts', changed_pointer):
            with self.assertRaisesRegex(RuntimeError, 'pointer_changed'):
                self.audit.observe()
        def changed_database(*args):
            result = original(*args)
            self.database.chmod(0o600)
            with self.database.open('ab') as stream:
                stream.write(b'x')
            self.database.chmod(0o400)
            return result
        with patch.object(self.audit, 'scan_counts', changed_database):
            with self.assertRaisesRegex(RuntimeError, 'file_changed'):
                self.audit.observe()

    def test_readonly_authorizer_refuses_mutations_attach_and_unbounded_columns(self):
        raw = self.database.read_bytes()
        fd = os.open(self.database, os.O_RDONLY)
        try:
            db = self.audit.open_database(fd, time.monotonic() + 10)
            try:
                for sql in ("DELETE FROM offers", "UPDATE offers SET full_json='{}'", "ATTACH ':memory:' AS other",
                            'PRAGMA query_only=OFF', 'SELECT id FROM offers'):
                    with self.assertRaises(sqlite3.DatabaseError):
                        db.execute(sql)
            finally:
                db.close()
        finally:
            os.close(fd)
        self.assertEqual(self.database.read_bytes(), raw)

    def test_complete_count_reconciliation_and_original_deadline_required(self):
        self.audit.EXPECTED_ROWS = 6
        fd = os.open(self.database, os.O_RDONLY)
        try:
            with self.assertRaisesRegex(RuntimeError, 'row_count'):
                self.audit.scan_counts(fd, time.monotonic() + 10)
            with self.assertRaisesRegex(RuntimeError, 'deadline'):
                self.audit.scan_counts(fd, time.monotonic() - 1)
        finally:
            os.close(fd)
        self.audit.EXPECTED_ROWS = 5
        self.seal(lambda value: value['reconciliation'].update(sellerOnlyRows=2))
        with self.assertRaisesRegex(RuntimeError, 'reconciliation'):
            self.audit.observe()

    def test_hard_alarm_terminates_blocked_work_and_errors_never_export_text(self):
        code = ("import importlib.util,time; s=importlib.util.spec_from_file_location('audit'," + repr(str(SOURCE)) + ");"
                "m=importlib.util.module_from_spec(s);s.loader.exec_module(m);m.run_bounded(lambda:time.sleep(10),0.1)")
        started = time.monotonic()
        result = subprocess.run([sys.executable, '-I', '-B', '-c', code], capture_output=True, timeout=3)
        self.assertEqual(result.returncode, -signal.SIGALRM)
        self.assertLess(time.monotonic() - started, 3)
        self.assertEqual(result.stdout, b'')
        self.assertEqual(self.audit.safe_error(RuntimeError('https://secret.invalid/PRIVATE')), 'korea_seller_audit_failed')


if __name__ == '__main__':
    unittest.main()

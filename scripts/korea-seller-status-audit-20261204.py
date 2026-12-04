#!/usr/bin/env python3
"""Fixed saved-gen7 status counts; no application, source or network requests."""
import datetime as dt
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import signal
import sqlite3
import stat
import sys
import time

ROOT = Path('/opt/avtocena/catalog-korea')
LOCK = Path('/run/lock/avtocena-korea-generation.lock')
OWNER_UID = 0
GENERATION = 'gen_korea_47326853981_1'
MANIFEST_SHA256 = '62facbed91747ae5c061c63bb9fcd7eaa851fc15ef7f9be78e756fea90af81e2'
PRICING_RUNTIME = 'a2305966a5144be2aa3410a3826520bc63b785d4'
EXPECTED_ROWS = 120876
KIND = 'korea-seller-status-audit-host-v1'
WORK_SECONDS, HARD_SECONDS, OUTPUT_BYTES = 230, 240, 16384
STATUSES = ('needs_data', 'ready', 'estimated', 'auction_start', 'calculated',
            'needs_currency_rate', 'needs_power_data', 'needs_utilization_power',
            'needs_customs_data', 'preliminary_power_pending')
BUCKETS = STATUSES + ('missing', 'other')
HASH = re.compile(r'[a-f0-9]{64}')
PHASE = 'binding'
CODES = {'binding', 'arguments', 'directory', 'file', 'file_size', 'file_changed',
         'lock_busy', 'pointer', 'pointer_changed', 'manifest', 'descriptor',
         'checksum', 'sqlite', 'row_shape', 'row_count', 'reconciliation', 'deadline', 'output_size'}


def need(value, code):
    if not value:
        raise RuntimeError('korea_seller_audit_' + code)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def bound():
    need(re.fullmatch(r'gen_korea_[1-9]\d*_[1-9]\d*', GENERATION)
         and HASH.fullmatch(MANIFEST_SHA256) and re.fullmatch(r'[a-f0-9]{40}', PRICING_RUNTIME)
         and type(EXPECTED_ROWS) is int and EXPECTED_ROWS > 0, 'binding')


def directory(path):
    value = path.lstat()
    need(stat.S_ISDIR(value.st_mode) and value.st_uid == OWNER_UID
         and stat.S_IMODE(value.st_mode) in (0o555, 0o755), 'directory')


def identity(value):
    need(stat.S_ISREG(value.st_mode) and value.st_uid == OWNER_UID and value.st_nlink == 1, 'file')
    return (value.st_dev, value.st_ino, value.st_size, value.st_mtime_ns, value.st_ctime_ns, value.st_mode)


def read_small(path, maximum, modes):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC)
    try:
        before = os.fstat(fd)
        need(stat.S_IMODE(before.st_mode) in modes and 0 < before.st_size <= maximum, 'file_size')
        stamp = identity(before)
        raw = bytearray()
        while len(raw) <= maximum:
            part = os.read(fd, min(65536, maximum + 1 - len(raw)))
            if not part:
                break
            raw.extend(part)
        need(len(raw) == before.st_size and identity(os.fstat(fd)) == stamp
             and identity(path.lstat()) == stamp, 'file_changed')
        return bytes(raw), stamp
    finally:
        os.close(fd)


def read_binding():
    for folder in (ROOT, ROOT / 'generations', ROOT / 'generations' / GENERATION):
        directory(folder)
    raw, pointer_identity = read_small(ROOT / 'accepted.json', 4096, (0o400, 0o600))
    value = json.loads(raw)
    need(isinstance(value, dict) and set(value) == {'version', 'kind', 'market', 'current', 'rollback'}
         and value['version'] == 1 and value['kind'] == 'korea-local-accepted-v1' and value['market'] == 'korea'
         and value['current'] == {'generationId': GENERATION, 'manifestSha256': MANIFEST_SHA256}, 'pointer')
    rollback = value['rollback']
    need(rollback is None or isinstance(rollback, dict) and set(rollback) == {'generationId', 'manifestSha256'}
         and isinstance(rollback['generationId'], str) and re.fullmatch(r'gen_korea_[1-9]\d*_[1-9]\d*', rollback['generationId'])
         and rollback['generationId'] != GENERATION and isinstance(rollback['manifestSha256'], str)
         and HASH.fullmatch(rollback['manifestSha256']), 'pointer')
    manifest_raw, manifest_identity = read_small(ROOT / 'generations' / GENERATION / 'GENERATION.json',
                                                1024 * 1024, (0o400, 0o444))
    manifest = json.loads(manifest_raw)
    need(digest(manifest_raw) == MANIFEST_SHA256 and isinstance(manifest, dict)
         and manifest.get('version') == 1 and manifest.get('kind') == 'korea-local-generation-v1'
         and manifest.get('market') == 'korea' and manifest.get('minimumYear') == 2015
         and manifest.get('generationId') == GENERATION and manifest.get('pricingRuntimeSha') == PRICING_RUNTIME
         and type(manifest.get('rows')) is int and manifest['rows'] == EXPECTED_ROWS
         and manifest.get('reconciliation', {}).get('admittedRows') == EXPECTED_ROWS
         and manifest.get('source', {}).get('identity', {}).get('provider') == 'auto_api_encar'
         and manifest.get('source', {}).get('identity', {}).get('scope', {}).get('year_from') == 2015, 'manifest')
    descriptor = manifest.get('files', {}).get('details')
    need(isinstance(descriptor, dict) and descriptor.get('name') == 'details.sqlite'
         and type(descriptor.get('bytes')) is int and 0 < descriptor['bytes'] <= 2**53 - 1
         and isinstance(descriptor.get('sha256'), str) and HASH.fullmatch(descriptor['sha256']), 'descriptor')
    return {'pointerBytes': raw, 'pointerIdentity': pointer_identity, 'manifestBytes': manifest_raw,
            'manifestIdentity': manifest_identity, 'descriptor': descriptor, 'reconciliation': manifest['reconciliation']}


# SQLite returns only fixed categories/booleans, never JSON, identifiers, prices
# or text from a listing. Every row is counted; there is no sampled-row limit.
def query_sql():
    decoded = []
    for prefix, column in (('f', 'full_json'), ('p', 'projection_json')):
        decoded.append("json_type(" + column + ") AS " + prefix + "object")
        for key, suffix in (('totalRub', 'total'), ('sellerPriceRub', 'seller'),
                            ('catalogPricingMode', 'mode'), ('calculationStatus', 'status')):
            decoded += ["json_type(" + column + ",'$." + key + "') AS " + prefix + suffix + "type",
                        "json_extract(" + column + ",'$." + key + "') AS " + prefix + suffix]
    result = ["fobject='object' AND pobject='object'"]
    for prefix in ('f', 'p'):
        result += ["(" + prefix + "totaltype IS NULL OR " + prefix + "totaltype IN ('null','integer','real')) AND ("
                   + prefix + "sellertype IS NULL OR " + prefix + "sellertype IN ('null','integer','real'))",
                   "CASE WHEN " + prefix + "total>0 THEN 0 WHEN " + prefix + "seller>0 THEN 1 ELSE 2 END",
                   "CASE WHEN " + prefix + "total IS NULL AND " + prefix + "seller>0 AND " + prefix + "mode='seller' THEN 1 ELSE 0 END",
                   "CASE WHEN " + prefix + "statustype IS NULL OR " + prefix + "statustype='null' THEN 'missing' WHEN "
                   + prefix + "statustype='text' AND " + prefix + "status IN (" + ','.join('?' for _ in STATUSES)
                   + ") THEN " + prefix + "status ELSE 'other' END"]
    result.append('fstatustype IS pstatustype AND fstatus IS pstatus')
    return 'WITH decoded AS (SELECT ' + ','.join(decoded) + ' FROM offers) SELECT ' + ','.join(result) + ' FROM decoded'


def open_database(fd, deadline):
    connection = sqlite3.connect('file:/proc/self/fd/' + str(fd) + '?mode=ro&immutable=1', uri=True, timeout=1)
    try:
        connection.enable_load_extension(False)
        connection.execute('PRAGMA trusted_schema=OFF')
        connection.execute('PRAGMA query_only=ON')
        connection.execute('PRAGMA temp_store=MEMORY')
        def authorize(action, first, second, database, origin):
            if action == sqlite3.SQLITE_SELECT:
                return sqlite3.SQLITE_OK
            if action == sqlite3.SQLITE_READ and first == 'offers' and second in ('full_json', 'projection_json') and database == 'main' and origin in (None, 'decoded'):
                return sqlite3.SQLITE_OK
            if action == sqlite3.SQLITE_FUNCTION and second in ('json_type', 'json_extract'):
                return sqlite3.SQLITE_OK
            return sqlite3.SQLITE_DENY
        connection.set_authorizer(authorize)
        connection.set_progress_handler(lambda: time.monotonic() >= deadline, 1000)
        return connection
    except BaseException:
        connection.close()
        raise


def scan_counts(fd, deadline):
    result = {axis: {'rows': 0, 'pricedRows': 0, 'sellerOnlyRows': 0, 'unpricedRows': 0,
                     'sellerShapeRows': 0, 'sellerOnlyShapeMismatchRows': 0, 'nonNeedsDataSellerRows': 0,
                     'statusCounts': {key: 0 for key in BUCKETS}} for axis in ('full', 'projection')}
    result.update(fullProjectionSellerShapeMismatchRows=0, fullProjectionSellerStatusMismatchRows=0)
    connection = open_database(fd, deadline)
    try:
        for row in connection.execute(query_sql(), STATUSES + STATUSES):
            need(time.monotonic() < deadline, 'deadline')
            need(len(row) == 10 and row[0] == 1 and row[1] == 1 and row[5] == 1, 'row_shape')
            for axis, offset in (('full', 1), ('projection', 5)):
                valid, category, shaped, status_key = row[offset:offset + 4]
                need(valid == 1 and category in (0, 1, 2) and shaped in (0, 1) and status_key in BUCKETS, 'row_shape')
                counts = result[axis]
                counts['rows'] += 1
                need(counts['rows'] <= EXPECTED_ROWS, 'row_count')
                counts[('pricedRows', 'sellerOnlyRows', 'unpricedRows')[category]] += 1
                counts['sellerShapeRows'] += shaped
                counts['sellerOnlyShapeMismatchRows'] += int(category == 1 and not shaped)
                if shaped:
                    counts['statusCounts'][status_key] += 1
                    counts['nonNeedsDataSellerRows'] += int(status_key != 'needs_data')
            result['fullProjectionSellerShapeMismatchRows'] += int(row[3] != row[7])
            result['fullProjectionSellerStatusMismatchRows'] += int((row[3] or row[7]) and not row[9])
    except sqlite3.Error:
        need(time.monotonic() < deadline, 'deadline')
        need(False, 'sqlite')
    finally:
        connection.close()
    need(all(result[axis]['rows'] == EXPECTED_ROWS for axis in ('full', 'projection')), 'row_count')
    return result


def observe():
    global PHASE
    bound()
    deadline = time.monotonic() + WORK_SECONDS
    lock = os.open(LOCK, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC)
    fd = None
    try:
        identity(os.fstat(lock))
        try:
            fcntl.flock(lock, fcntl.LOCK_SH | fcntl.LOCK_NB)
        except BlockingIOError:
            need(False, 'lock_busy')
        PHASE = 'binding_before'
        binding = read_binding()
        descriptor = binding['descriptor']
        filename = ROOT / 'generations' / GENERATION / 'details.sqlite'
        fd = os.open(filename, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC)
        info = os.fstat(fd)
        before = identity(info)
        need(stat.S_IMODE(info.st_mode) in (0o400, 0o444) and info.st_size == descriptor['bytes'], 'file_size')
        need(identity(filename.lstat()) == before, 'file_changed')
        PHASE = 'file_checksum'
        checksum = hashlib.sha256()
        while True:
            need(time.monotonic() < deadline, 'deadline')
            part = os.read(fd, 4 * 1024 * 1024)
            if not part:
                break
            checksum.update(part)
        need(checksum.hexdigest() == descriptor['sha256'], 'checksum')
        need(identity(os.fstat(fd)) == before and identity(filename.lstat()) == before, 'file_changed')
        PHASE = 'counting'
        metrics = scan_counts(fd, deadline)
        for key in ('pricedRows', 'sellerOnlyRows', 'unpricedRows'):
            need(type(binding['reconciliation'].get(key)) is int and metrics['projection'][key] == binding['reconciliation'][key], 'reconciliation')
        PHASE = 'binding_after'
        need(time.monotonic() < deadline, 'deadline')
        need(identity(os.fstat(fd)) == before and identity(filename.lstat()) == before, 'file_changed')
        need(read_binding() == binding, 'pointer_changed')
        return {'version': 1, 'kind': KIND, 'status': 'observed', 'readOnly': True,
                'generationId': GENERATION, 'manifestSha256': MANIFEST_SHA256, 'pricingRuntimeSha': PRICING_RUNTIME,
                'measuredAtUtc': dt.datetime.now(dt.timezone.utc).isoformat().replace('+00:00', 'Z'),
                'detailsSha256': descriptor['sha256'], 'detailsBytes': descriptor['bytes'],
                'generationLockHeld': True, 'pointerAndFilesUnchanged': True, 'fullFileSha256Verified': True,
                'activeApplicationObserved': False, 'renderabilityMeasured': False,
                'mutations': 0, 'providerRequests': 0, 'networkRequests': 0, 'metrics': metrics}
    finally:
        if fd is not None:
            os.close(fd)
        os.close(lock)


def run_bounded(work, seconds=HARD_SECONDS):
    # SIG_DFL terminates even a blocked C/SQLite call; the SSH wrapper separately
    # bounds transport time. Cooperative checks use the earlier single deadline.
    previous = signal.signal(signal.SIGALRM, signal.SIG_DFL)
    signal.setitimer(signal.ITIMER_REAL, seconds)
    try:
        return work()
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, previous)


def safe_error(error):
    value = str(error)
    return value if value in {'korea_seller_audit_' + code for code in CODES} else 'korea_seller_audit_failed'


if __name__ == '__main__':
    try:
        bound()
        need(len(sys.argv) == 1, 'arguments')
        result = run_bounded(observe)
        raw = json.dumps(result, separators=(',', ':'), allow_nan=False)
        need(len(raw.encode()) <= OUTPUT_BYTES, 'output_size')
        print(raw, flush=True)
    except Exception as error:
        print(json.dumps({'version': 1, 'kind': KIND, 'status': 'failed', 'readOnly': True,
                          'phase': PHASE, 'errorCode': safe_error(error), 'mutations': 0,
                          'providerRequests': 0, 'networkRequests': 0}), flush=True)
        sys.exit(1)

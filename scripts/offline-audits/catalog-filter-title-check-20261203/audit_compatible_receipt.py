#!/usr/bin/env python3
"""Offline adapter. Integrity, functional outcome and visibility stay separate."""
import argparse
import hashlib
import importlib.util
import io
import json
import pathlib
import subprocess
import zipfile
from datetime import datetime

ROOT = pathlib.Path(__file__).resolve().parent
EXPECTED_SHA = 'b08f881842e33792cc908d52e3a9cb6d4b71c63d2210271e35f712f71ac20819'
BASE_SHA = '78d2cd7ca17bd7b1a14002bcb20b7c74311620508c13098d4c644e1bf32988ce'
DIAGNOSTIC_SHA = 'b16db626c6d52f8a7d60d9ea75b647c1576e36c4d6215e7d854e5be5ab52a77a'
FAILURE_SNAPSHOT_SHA = 'ae9b2526946c47edbc707674d563b06befd3450220d829b4fdb8b94cc81a3b7d'
KIND = 'catalog-filter-title-check-v1'
DIAGNOSTIC_CONTRACT = dict(kind='blocked_request_scope_only', maxFirstBlockedSamplesPerCase=8,
    firstFailureRetainedSeparately=True, rawUrlsOrQueryValuesRecorded=False,
    allowedNetworkSetUnchangedExceptBuiltModelDirectory=True, expectedAuxiliaryGetRequestsRemainBlocked=True)
AUX_PATHS = ('/api/catalog/rates', '/api/autobot', '/api/catalog/saved-previews')
MANDATORY = {'audit_compatible_receipt.py', 'expected-source.json', 'source-manifest.json',
    'native-source.json', 'native-file-proof.json', 'peer-review.json', 'source-preflight.json',
    'adapter-checks.json', 'check_adapter.py', 'dependencies/audit_receipt.py',
    'dependencies/audit_diagnostic_receipt.py', 'dependencies/test_audit_receipt.py',
    'dependencies/expected-source.json', 'historical-core-validation.json', 'historical-core-tests.log',
    'accepted-build-evidence.json', 'compatibility-parent-freeze.json', 'built-asset-parent-freeze.json', 'source-binding-checks.json', 'check_source_binding.py',
    'failure_snapshot_audit.py', 'failure-snapshot-schema.json', 'check_failure_snapshot.py', 'failure-snapshot-checks.json'}


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def require(ok, code):
    if not ok:
        raise ValueError(code)


def load(name, filename, digest):
    path = ROOT / filename
    require(sha(path.read_bytes()) == digest, 'immutable_dependency_changed')
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def verifiers():
    base = load('compatible_frozen_core', 'dependencies/audit_receipt.py', BASE_SHA)
    diagnostic = load('compatible_frozen_diagnostic', 'dependencies/audit_diagnostic_receipt.py', DIAGNOSTIC_SHA)
    # Exact generated public asset label follows accepted release97 build evidence.
    diagnostic.PATHS = (diagnostic.PATHS - {'/model-directory.5cb0bd0b5c60ebbd.json'}) | {'/model-directory.ee5c872e91274308.json'}
    # Only identities/schema/public label change; functional/visibility predicates are unchanged.
    base.KIND, base.EXPECTED_SHA256 = KIND, EXPECTED_SHA
    return base, diagnostic


def source_preflight(repo):
    base, _ = verifiers()
    raw = (ROOT / 'expected-source.json').read_bytes()
    require(sha(raw) == EXPECTED_SHA, 'expected_source_changed')
    e = base.json_bytes(raw)
    git = lambda *args: subprocess.check_output(['git', *args], cwd=repo)
    native = base.json_bytes((ROOT / 'native-source.json').read_bytes())
    manifest = base.json_bytes((ROOT / 'source-manifest.json').read_bytes())
    proof = base.json_bytes((ROOT / 'native-file-proof.json').read_bytes())
    for field, filename in [('preparationManifestSha256', 'source-manifest.json'),
            ('preparationPeerReviewSha256', 'peer-review.json'), ('nativeSourceProofSha256', 'native-source.json')]:
        require(sha((ROOT / filename).read_bytes()) == e[field], 'source_evidence_pin')
    require(native['sha'] == e['controllerSha'] and native['tree']['sha'] == e['controllerTree']
        and [p['sha'] for p in native['parents']] == [e['runtimeSha']], 'native_source_tuple')
    for rev, tree, parent in [(e['controllerSha'], e['controllerTree'], e['runtimeSha']),
                             (e['runtimeSha'], e['runtimeTree'], e['runtimeParent'])]:
        require(git('show', '-s', '--format=%T%n%P', rev).decode().splitlines() == [tree, parent], 'git_source_tuple')
    paths = sorted(row['path'] for row in manifest['files'])
    require(len(paths) == 3 and manifest['baseRuntimeSha'] == e['runtimeSha'] and
        manifest['futureObserverSoleParent'] == e['runtimeSha'], 'source_manifest_scope')
    require(sorted(git('diff', '--name-status', e['runtimeSha'], e['controllerSha']).decode().splitlines())
        == sorted('A\t' + p for p in paths), 'exact_three_additions')
    require(proof['sha'] == e['controllerSha'] and proof['tree'] == e['controllerTree'] and
        proof['soleParent'] == e['runtimeSha'] and proof['reviewedManifestSha256'] == e['preparationManifestSha256']
        and sorted((r['path'], r['status'], r['sha']) for r in proof['files']) ==
        sorted((r['path'], 'added', r['gitBlobSha']) for r in manifest['files']), 'native_file_proof')
    require(len(e['sourceHashes']) == 13 and set(paths) <= set(e['sourceHashes']), 'source_hash_set')
    for path, expected_hash in e['sourceHashes'].items():
        data = git('show', e['controllerSha'] + ':' + path)
        require(sha(data) == expected_hash, 'exact_source_hash')
        if path not in paths:
            require(data == git('show', e['runtimeSha'] + ':' + path), 'runtime_source_changed')
    for row in manifest['files']:
        data = git('show', e['controllerSha'] + ':' + row['path'])
        require(len(data) == row['bytes'] and sha(data) == row['sha256'] and
            hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest() == row['gitBlobSha'], 'source_blob')
    return e, {'kind': 'title_check_observer_source_preflight', 'passed': True,
        'controllerSha': e['controllerSha'], 'controllerTree': e['controllerTree'],
        'soleParent': e['runtimeSha'], 'exactAdditions': paths, 'sourceHashesVerified': 13,
        'runtimeApplicationFilesChanged': False, 'siteRequests': 0}


def diagnostic_evidence(report, helper):
    require(report.get('diagnostic') == DIAGNOSTIC_CONTRACT, 'compatible_diagnostic_contract')
    result = []
    for row in report['cases']:
        net = row['network']
        total = sum(net['blocked'].values())
        samples = net.get('blockedRequestSamples')
        require(isinstance(samples, list) and len(samples) == min(8, total), 'diagnostic_sample_count')
        checked = [helper.descriptor(item, net) for item in samples]
        ordinals = [v['requestOrdinal'] for v in checked]
        require(ordinals == sorted(set(ordinals)), 'diagnostic_sample_order')
        require(type(net.get('blockedRequestSamplesTruncated')) is bool and
            net['blockedRequestSamplesTruncated'] == (total > 8), 'diagnostic_sample_truncation')
        first = helper.descriptor(net['firstFailureRequest'], net, True) if net.get('firstFailureRequest') is not None else None
        failure = net.get('failure')
        request_failure = isinstance(failure, str) and (failure == 'filter_live_request_budget' or failure.startswith('filter_live_blocked_'))
        require((first is not None) == request_failure, 'request_failure_descriptor_latch')
        if first:
            for value in checked:
                if value['requestOrdinal'] < first['requestOrdinal']:
                    require(not value['alreadyFailed'] and not value['budgetBlocked'] and not value['classifierFatal'], 'earlier_failure_hidden')
                elif value['requestOrdinal'] == first['requestOrdinal']:
                    require(value == first, 'first_failure_sample_disagrees')
                else:
                    require(value['alreadyFailed'], 'later_sample_failure_latch')
        mappings = []
        for value in checked + ([first] if first and first not in checked else []):
            if value['classifierScope'] != 'auxiliary':
                continue
            path = next((p for p in AUX_PATHS if sha(p.encode()) == value['pathnameSha256']), None)
            require(path is not None and value['pathnameUtf8Bytes'] == len(path.encode()) and
                value['sameOrigin'] is True and value['method'] == 'GET' and value['resourceType'] in ('Fetch', 'XHR') and
                value['classifierAllows'] is False and value['classifierFatal'] is False, 'auxiliary_descriptor_scope')
            if path.endswith('/saved-previews'):
                require(value['queryParameterCount'] == 1 and value['queryKeyNames'] is None and
                    value['queryKeyNamesSha256'] == sha(b'3:ids\n'), 'auxiliary_saved_preview_key')
            else:
                require(value['queryParameterCount'] == 0, 'auxiliary_unexpected_query')
            mappings.append({'requestOrdinal': value['requestOrdinal'], 'pathname': path,
                'blockedScope': value['blockedScope'], 'requestContinued': False,
                'basis': 'Exact source path hash and bounded descriptor; query values remain absent.'})
        result.append({'width': row['width'], 'firstBlockedSamples': checked,
            'blockedSamplesTruncated': net['blockedRequestSamplesTruncated'], 'firstFailureRequest': first,
            'observedAuxiliaryPathMappings': mappings, 'blockedSampleTruncationIsSeparateFromPanelSampling': True})
    return result


def audit_saved(run_id, run, jobs, artifacts, archive, job_log, expected):
    base, diagnostic = verifiers()
    result, images = base.audit_saved(run_id, run, jobs, artifacts, archive, job_log, expected)
    result['kind'] = 'title-check-live-filter-saved-receipt-audit-v1'
    result['adapter'] = {'baseSha256': BASE_SHA, 'diagnosticHelperSha256': DIAGNOSTIC_SHA,
        'expectedSourceSha256': EXPECTED_SHA, 'functionalAndVisibilityPredicatesChanged': False,
        'priorFrozenFilesModified': False, 'firstFailurePathAssumed': False,
        'failureSnapshotHelperSha256': FAILURE_SNAPSHOT_SHA}
    if result['evidenceIntegrityPassed']:
        try:
            with zipfile.ZipFile(io.BytesIO(archive)) as z:
                report = base.json_bytes(z.read('results.json'))
            result['diagnostics'] = diagnostic_evidence(report, diagnostic)
            failure = load('title_check_failure_snapshot', 'failure_snapshot_audit.py', FAILURE_SNAPSHOT_SHA)
            result['failureReadiness'] = failure.audit_failure_snapshots(report)
        except (ValueError, base.AuditError) as error:
            result['evidenceIntegrityPassed'] = False
            result['functionalPassed'] = None
            result['outcome'] = 'unverified_evidence'
            result['issues'].append(str(error))
    result['limitations'].append('Optional rates, Autobot and saved-preview GETs remain blocked; live FX/chat/saved-preview behavior is not verified. Bounded descriptors do not expose every blocked request or saved-preview ids values.')
    return result, images


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('repo', 'freeze-sha256', 'run', 'jobs', 'artifacts', 'output'):
        parser.add_argument('--' + key, required=True)
    parser.add_argument('--run-id', type=int, required=True)
    parser.add_argument('--archive')
    parser.add_argument('--job-log')
    parser.add_argument('--extract-images')
    args = parser.parse_args()
    base, _ = verifiers()
    freeze_raw = base.bounded_file(ROOT / 'FREEZE.json', 65536)
    require(sha(freeze_raw) == args.freeze_sha256, 'external_freeze_pin')
    freeze = base.json_bytes(freeze_raw)
    names = [row['file'] for row in freeze['files']]
    require(set(names) >= MANDATORY and len(names) == len(set(names)), 'freeze_required_files')
    for row in freeze['files']:
        name = pathlib.PurePosixPath(row['file'])
        require(not name.is_absolute() and '..' not in name.parts, 'freeze_path')
        data = base.bounded_file(ROOT / str(name), 4 * 1024 * 1024)
        require(len(data) == row['bytes'] and sha(data) == row['sha256'], 'frozen_file_changed')
    expected, source = source_preflight(args.repo)
    metadata = {key: base.bounded_file(getattr(args, key), 4 * 1024 * 1024) for key in ('run', 'jobs', 'artifacts')}
    parsed = {key: base.json_bytes(raw) for key, raw in metadata.items()}
    require(freeze['kind'] == 'pre_activation_title_check_receipt_freeze' and
        datetime.fromisoformat(freeze['frozenAtUtc'].replace('Z', '+00:00')) <
        datetime.fromisoformat(parsed['run']['created_at'].replace('Z', '+00:00')), 'freeze_must_precede_run')
    archive = base.bounded_file(args.archive, base.MAX_ARCHIVE) if args.archive else None
    log = base.bounded_file(args.job_log, 16 * 1024 * 1024) if args.job_log else None
    result, images = audit_saved(args.run_id, parsed['run'], parsed['jobs'], parsed['artifacts'], archive, log, expected)
    result['sourceVerification'] = source
    result['freezeSha256'] = args.freeze_sha256
    result['inputMetadata'] = {key: {'bytes': len(raw), 'sha256': sha(raw)} for key, raw in metadata.items()}
    if args.extract_images and images:
        dest = pathlib.Path(args.extract_images)
        dest.mkdir(parents=True, exist_ok=False)
        for name, raw in images.items():
            with (dest / name).open('xb') as stream:
                stream.write(raw)
    with pathlib.Path(args.output).open('x', encoding='utf-8') as stream:
        json.dump(result, stream, ensure_ascii=False, indent=2)
        stream.write('\n')
    print(json.dumps({key: result[key] for key in ('evidenceIntegrityPassed', 'functionalPassed', 'outcome', 'issues')}))
    return 0 if result['evidenceIntegrityPassed'] else 2


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except (ValueError, OSError, KeyError, subprocess.CalledProcessError):
        print(json.dumps({'evidenceIntegrityPassed': False, 'issues': ['compatible_audit_cli_input_rejected']}))
        raise SystemExit(2)

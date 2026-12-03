"""Narrow title-check source/integration probes; synthetic inputs are never UI evidence."""
import ast
import copy
import hashlib
import importlib
import json
import pathlib
import socket
import sys
from unittest.mock import patch
import audit_compatible_receipt as audit

ROOT = pathlib.Path(__file__).resolve().parent
PARENT = ROOT.parent / 'filter-built-asset-receipt-audit'
repo = pathlib.Path(sys.argv[1])
expected, preflight = audit.source_preflight(repo)
(ROOT / 'source-preflight.json').write_text(json.dumps(preflight, indent=2) + '\n')
assert preflight['sourceHashesVerified'] == 13
assert expected['controllerSha'] == '0a57a2ed948648be46ce1819d4a99a36d5f54e3f'
assert expected['sourceHashes']['apps/web/components/catalog/CatalogCard.tsx'] == '0087df24ecb3bfc44a295c44ceaa7fc481ddbe10ee3d11cd8cc219cb1718a783'

# Wrong observer bytes fail before any Git or receipt read.
wrong = copy.deepcopy(expected)
wrong['controllerSha'] = 'c7961e5b29e3889ce8a39acf1ee3107058dfc045'
wrong_raw = json.dumps(wrong).encode()
original_read = pathlib.Path.read_bytes
def read(path):
    return wrong_raw if path == ROOT / 'expected-source.json' else original_read(path)
with patch.object(pathlib.Path, 'read_bytes', read), patch.object(audit.subprocess, 'check_output', side_effect=AssertionError('unexpected_git_read')):
    try:
        audit.source_preflight(repo)
    except ValueError as error:
        source_rejection = str(error)
        assert source_rejection == 'expected_source_changed'
    else:
        raise AssertionError('wrong_source_accepted')

# Functional/native/archive/visibility logic is the unchanged frozen core.
# Every adapter function restores byte-equivalent AST after only declared changes.
old_code = (PARENT / 'audit_compatible_receipt.py').read_text()
assert hashlib.sha256(old_code.encode()).hexdigest() == '2627ffd61f3bdf967cec1ae65b0d45c8b6bd0f2e6e39f3f1438b385140b69be8'
current_code = (ROOT / 'audit_compatible_receipt.py').read_text()
for before, after in [('title_check_observer_source_preflight', 'built_asset_observer_source_preflight'),
        ('title-check-live-filter-saved-receipt-audit-v1', 'built-asset-live-filter-saved-receipt-audit-v1'),
        ('pre_activation_title_check_receipt_freeze', 'pre_activation_built_asset_receipt_freeze'),
        ("len(e['sourceHashes']) == 13", "len(e['sourceHashes']) == 12"),
        ("'sourceHashesVerified': 13", "'sourceHashesVerified': 12"),
        ("'priorFrozenFilesModified': False, 'firstFailurePathAssumed': False,\n        'failureSnapshotHelperSha256': FAILURE_SNAPSHOT_SHA}",
         "'priorFrozenFilesModified': False, 'firstFailurePathAssumed': False}"),
        ("            failure = load('title_check_failure_snapshot', 'failure_snapshot_audit.py', FAILURE_SNAPSHOT_SHA)\n            result['failureReadiness'] = failure.audit_failure_snapshots(report)\n", '')]:
    assert before in current_code, before
    current_code = current_code.replace(before, after)
functions = lambda code: {n.name: ast.dump(n, include_attributes=False) for n in ast.parse(code).body if isinstance(n, ast.FunctionDef)}
assert functions(old_code) == functions(current_code), 'unexpected_adapter_predicate_delta'

# Use fixture factories only, not the historical unittest matrix.
sys.path.insert(0, str(ROOT / 'dependencies'))
f = importlib.import_module('test_audit_receipt')
f.audit, f.EXPECTED = audit.verifiers()[0], expected
from failure_snapshot_audit import PREDICATES

def fresh_report():
    value = f.report()
    value['diagnostic'] = dict(audit.DIAGNOSTIC_CONTRACT)
    for row in value['cases']:
        net = row['network']
        net.update(observed=net['sent'], blocked={}, blockedRequestSamples=[],
            blockedRequestSamplesTruncated=False, firstFailureRequest=None)
    return value

def perform(value):
    archive = f.zipped(value)
    run, jobs, artifacts = f.native(archive, value['passed'])
    return audit.audit_saved(f.RUN_ID, run, jobs, artifacts, archive, f.log(value), expected)

with patch.object(socket, 'socket', side_effect=AssertionError('offline_probe_network_forbidden')):
    passed, pngs = perform(fresh_report())
    assert passed['evidenceIntegrityPassed'] is True and passed['functionalPassed'] is True, passed['issues']
    assert passed['failureReadiness'] == [] and len(pngs) == 4
    assert passed['continuousVisibilityProven'] is False
    assert not any(w['closeDuringPendingRscCovered'] for w in passed['observation']['visibility']['closeWindows'])

    failed = fresh_report()
    failed.update(passed=False, functionalPassed=False, health=failed['health'][:2], cases=failed['cases'][:1],
        error=dict(stage='health_after_390', code='filter_live_case_failed'))
    mobile = failed['cases'][0]
    mobile.update(passed=False, steps=mobile['steps'][:2], closedObservations=[], screenshots=['390-failure.png'],
        error=dict(stage='model_change', code='filter_live_ui_or_availability', timeout=True),
        failureSnapshot=dict(version=1, available=True, selectionStage=2,
            predicates={k:True for k in PREDICATES},
            counts=dict(cards=24, loadedCount=24, mobilePanelCount=1, titlesUnique=24,
                titlesMissing=0, titlesDuplicate=0, titlesEmpty=0, titlesMatching=24), failedPredicates=[]))
    failed['visibilityAssessment']['requirementStatus'] = 'coverage_incomplete'
    preserved, images = perform(failed)
    assert preserved['evidenceIntegrityPassed'] is True and preserved['functionalPassed'] is False, preserved['issues']
    assert preserved['outcome'] == 'functional_failure_observed' and len(images) == 1
    assert preserved['failureReadiness'][0]['snapshot']['failedPredicates'] == []
    assert preserved['failureReadiness'][0]['functionalOutcomeChanged'] is False

    invalid = fresh_report()
    invalid['cases'][0]['steps'][1]['snapshot']['cardTitlesMatch'] = False
    rejected, _ = perform(invalid)
    assert rejected['evidenceIntegrityPassed'] is False
    assert rejected['issues'], 'missing_title_rejection'

prior = json.loads((ROOT / 'adapter-checks.json').read_text())
assert prior['reusedFrozenCoreTests'] == 13 and prior['adapterCheckCount'] == 16
checks = dict(schemaVersion=1, kind='narrow_title_check_source_binding_and_integration', passed=True,
    sourceHashesVerified=13, exactAdditions=3, actualSiteOrNativeEvidence=False,
    positiveChecks=['exact_native_source_and_CatalogCard_binding', 'synthetic_success_preserves_all_existing_gates',
        'synthetic_failure_with_all_readiness_true_stays_failure'],
    negativeChecks=[dict(name='wrong_source', code=source_rejection),
        dict(name='false_card_title_on_claimed_success', codes=rejected['issues'])],
    adapterFunctionsRestoredToPriorAst=sorted(functions(old_code)),
    permittedAdapterChanges=['Pinned source/report/freeze identity and 13-source count',
        'Hash-pinned bounded failure snapshot validator and separate output projection'],
    functionalAndVisibilityCoreSha256=audit.BASE_SHA, diagnosticCoreSha256=audit.DIAGNOSTIC_SHA,
    failureSnapshotHelperSha256=audit.FAILURE_SNAPSHOT_SHA, expectedSourceSha256=audit.EXPECTED_SHA,
    priorFreezeSha256='8fefec3f9a0dcdd5387f8af809bb6d8dc68e41be7c99f0cc05dbb5e607f9e435',
    reusedPriorCoreTests=13, reusedPriorAdapterChecks=16, priorMatricesRerun=False,
    siteRequests=0, providerRequests=0, nativeWrites=0)
(ROOT / 'source-binding-checks.json').write_text(json.dumps(checks, indent=2) + '\n')
print(json.dumps(dict(passed=True, sourceHashes=13, positiveChecks=3, negativeChecks=2,
    originalAdapterFunctionsRestored=len(checks['adapterFunctionsRestoredToPriorAst']), priorMatricesRerun=False)))

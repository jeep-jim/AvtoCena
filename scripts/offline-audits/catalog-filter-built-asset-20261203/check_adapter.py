"""Synthetic saved-input checks only; no browser or network evidence."""
import copy
import contextlib
import importlib
import io
import json
import pathlib
import socket
import sys
import unittest
from unittest.mock import patch

import audit_compatible_receipt as adapter

ROOT = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / 'dependencies'))
fixtures = importlib.import_module('test_audit_receipt')
log = io.StringIO()
with patch.object(socket, 'socket', side_effect=AssertionError('network_forbidden')):
    historical = unittest.TextTestRunner(stream=log, verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(fixtures.AuditTests))
assert historical.wasSuccessful() and historical.testsRun == 13
(ROOT / 'reused-core-tests.log').write_text(log.getvalue())
base, helper = adapter.verifiers()
fixtures.audit = base
fixtures.EXPECTED = base.json_bytes((ROOT / 'expected-source.json').read_bytes())


def descriptor(path, scope='auxiliary', ordinal=1):
    return dict(requestOrdinal=ordinal, selectionStage=0, blockedScope=scope, classifierScope=scope,
        classifierAllows=False, classifierFatal=False, budgetBlocked=False, alreadyFailed=False,
        method='GET', resourceType='Fetch' if scope == 'auxiliary' else 'Image', sameOrigin=True,
        urlParseable=True, pathnameSha256=adapter.sha(path.encode()), pathnameUtf8Bytes=len(path.encode()),
        knownPublicPathname=None, queryParameterCount=0, queryKeyNames=[], queryKeyNamesSha256=adapter.sha(b''))


def report():
    value = fixtures.report()
    value['diagnostic'] = dict(adapter.DIAGNOSTIC_CONTRACT)
    for row in value['cases']:
        net = row['network']
        net['blocked'] = dict(image_out_of_scope=9, prefetch=2, auth=1, auxiliary=1)
        net['blockedRequestSamples'] = [descriptor('/api/catalog/rates')] + [
            descriptor('/blocked-photo.png', 'image_out_of_scope', i) for i in range(2, 9)]
        net['blockedRequestSamplesTruncated'] = True
        net['firstFailureRequest'] = None
    return value


def perform(value):
    archive = fixtures.zipped(value)
    native = fixtures.native(archive, value['passed'])
    with patch.object(socket, 'socket', side_effect=AssertionError('network_forbidden')):
        return adapter.audit_saved(fixtures.RUN_ID, *native, archive, fixtures.log(value), fixtures.EXPECTED)[0]


checks = []
positive = perform(report())
assert positive['evidenceIntegrityPassed'] and positive['functionalPassed']
checks.append(dict(name='compatible_positive_four_decoded_pngs', passed=True))
assert len(positive['archive']['pngs']) == 4 and positive['continuousVisibilityProven'] is False

gap = report()
gap['cases'][0]['visibility'][0].update(gaps=[dict(fromMs=10, toMs=65)], visibleSamples=9, noGapObserved=False)
gap['visibilityAssessment'].update(requirementStatus='followup_needed_observed_panel_gap',
    findings=[dict(width=390, selection='brand', kind='observed_outer_panel_dom_gap')])
r = perform(gap)
assert r['evidenceIntegrityPassed'] and r['functionalPassed'] and r['outcome'] == 'functional_pass_with_observed_visibility_gaps'
checks.append(dict(name='functional_pass_does_not_remove_gap', passed=True))

truncated = report()
truncated['cases'][0]['visibility'][0].update(truncated=True, noGapObserved=False)
truncated['visibilityAssessment'].update(requirementStatus='coverage_incomplete',
    findings=[dict(width=390, selection='brand', kind='visibility_observation_truncated')])
r = perform(truncated)
assert r['evidenceIntegrityPassed'] and r['functionalPassed'] and r['outcome'] == 'functional_pass_with_incomplete_visibility_coverage'
checks.append(dict(name='truncation_stays_incomplete', passed=True))

def rejected(name, mutate, full=True):
    value = report()
    mutate(value)
    if full:
        result = perform(value)
        assert not result['evidenceIntegrityPassed'], name
        code = result['issues'][-1]
    else:
        try:
            adapter.diagnostic_evidence(value, helper)
        except ValueError as error:
            code = str(error)
        else:
            raise AssertionError(name)
    checks.append(dict(name=name, rejected=True, code=code))

sample = lambda r: r['cases'][0]['network']['blockedRequestSamples'][0]
rejected('unknown_secret_field', lambda r: sample(r).update(secret='synthetic-private-placeholder'))
rejected('unapproved_literal', lambda r: sample(r).update(knownPublicPathname='/private'))
rejected('unapproved_query_name', lambda r: sample(r).update(queryParameterCount=1, queryKeyNames=['ids']))
rejected('sample_truncation_false_claim', lambda r: r['cases'][0]['network'].update(blockedRequestSamplesTruncated=False))
rejected('auxiliary_cannot_be_continued', lambda r: sample(r).update(classifierAllows=True))
rejected('auxiliary_cannot_be_fatal_by_classification', lambda r: sample(r).update(classifierFatal=True))
rejected('auxiliary_unknown_path', lambda r: sample(r).update(pathnameSha256=adapter.sha(b'/other'), pathnameUtf8Bytes=6))
rejected('auxiliary_unexpected_query', lambda r: sample(r).update(queryParameterCount=1, queryKeyNames=['v'], queryKeyNamesSha256=adapter.sha(b'1:v\n')))
rejected('missing_first_request_failure', lambda r: r['cases'][0]['network'].update(failure='filter_live_blocked_unrelated'), full=False)
rejected('old_false_diagnostic_contract', lambda r: r['diagnostic'].update(permissionAndFatalSemanticsUnchanged=True))
rejected('missing_functional_close', lambda r: r['cases'][0]['steps'].__setitem__(slice(None), [s for s in r['cases'][0]['steps'] if s['name'] != 'explicit-close-button']))
rejected('unobserved_late_rsc_cannot_be_claimed', lambda r: r['cases'][0]['closedObservations'][0].update(closeDuringPendingRscCovered=True))

# Valid redacted saved-preview evidence is source-bound; ids values are absent.
saved = report()
sample(saved).update(pathnameSha256=adapter.sha(b'/api/catalog/saved-previews'), pathnameUtf8Bytes=len(b'/api/catalog/saved-previews'),
    queryParameterCount=1, queryKeyNames=None, queryKeyNamesSha256=adapter.sha(b'3:ids\n'))
assert perform(saved)['evidenceIntegrityPassed']
checks.append(dict(name='saved_preview_key_redacted_and_blocked', passed=True))

result = dict(schemaVersion=1, kind='synthetic_offline_adapter_checks', reusedFrozenCoreTests=13,
    reusedCorePassed=True, adapterChecks=checks, adapterCheckCount=len(checks),
    baseSha256=adapter.BASE_SHA, diagnosticHelperSha256=adapter.DIAGNOSTIC_SHA,
    sourceManifestSha256=adapter.EXPECTED_SHA, actualSiteOrWorkflowEvidence=False,
    actualNetworkCalls=0, priorFrozenFilesModified=False)
(ROOT / 'adapter-checks.json').write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps({'core':13, 'adapter':len(checks), 'passed':True}))

"""Narrow synthetic schema/privacy checks. No browser, source or network use."""
import copy
import hashlib
import json
import pathlib
from failure_snapshot_audit import PREDICATES, checked_snapshot, audit_failure_snapshots

ROOT = pathlib.Path(__file__).resolve().parent
def sample():
    return dict(version=1, available=True, selectionStage=2,
        predicates={k:True for k in PREDICATES},
        counts=dict(cards=24, loadedCount=24, mobilePanelCount=1, titlesUnique=24,
            titlesMissing=0, titlesDuplicate=0, titlesEmpty=0, titlesMatching=24),
        failedPredicates=[])

checks=[]
def passed(name):
    checks.append(dict(name=name, passed=True))
def rejected(name, mutate, outer=False):
    value = sample()
    if outer:
        value = dict(cases=[dict(width=390,passed=False,network=dict(maxStage=2),failureSnapshot=value)])
    mutate(value)
    try:
        (audit_failure_snapshots(value) if outer else checked_snapshot(value,2))
    except ValueError as error:
        checks.append(dict(name=name,rejected=True,code=str(error)))
    else:
        raise AssertionError(name)

assert checked_snapshot(sample(),2)==sample()
passed('all_readiness_true_does_not_rewrite_later_failure')
missing=sample();missing['predicates']['cardTitlesMatch']=False;missing['counts']['titlesMatching']=22
missing['failedPredicates']=['cardTitlesMatch'];assert checked_snapshot(missing,2)==missing
passed('false_title_predicate_retained_with_bounded_counts')
unknown=sample();unknown['predicates']['sameDocument']=None;assert checked_snapshot(unknown,2)==unknown
passed('uncaptured_document_identity_stays_unknown')
for reason in ('timeout','unavailable'):
    value=dict(version=1,available=False,selectionStage=2,reason=reason)
    assert checked_snapshot(value,2)==value
passed('unavailable_capture_has_no_fabricated_predicates')
assert audit_failure_snapshots(dict(cases=[dict(width=390,passed=True)]))==[]
passed('successful_case_has_no_failure_snapshot')
unknown_count=sample();unknown_count['counts']['loadedCount']=None
unknown_count['predicates'].update(loadedCountMatches=False,countsWithinBounds=False)
unknown_count['failedPredicates']=['loadedCountMatches','countsWithinBounds']
assert checked_snapshot(unknown_count,2)==unknown_count
passed('out_of_bounds_or_missing_count_is_null_not_fabricated')

rejected('raw_text_field',lambda r:r.update(rawTitle='synthetic-private-text'))
rejected('false_list_hides_failure',lambda r:r['predicates'].update(formVisible=False))
rejected('null_unapproved_predicate',lambda r:r['predicates'].update(cardTitlesMatch=None))
rejected('unbounded_count',lambda r:r['counts'].update(cards=1000001))
rejected('boolean_is_not_count',lambda r:r['counts'].update(cards=True))
rejected('wrong_selection_stage',lambda r:r.update(selectionStage=1))
rejected('wrong_count_completeness',lambda r:r['counts'].update(loadedCount=None))
rejected('wrong_title_partition',lambda r:r['counts'].update(titlesUnique=23))
rejected('false_matching_claim',lambda r:r['counts'].update(titlesMatching=22))
rejected('unavailable_with_values',lambda r:r.update(available=False,reason='timeout'))
rejected('failure_snapshot_missing',lambda r:r['cases'][0].pop('failureSnapshot'),outer=True)
rejected('failure_snapshot_on_success',lambda r:r['cases'][0].update(passed=True),outer=True)

report=dict(schemaVersion=1,kind='synthetic_failure_snapshot_schema_checks',passed=True,
    helperSha256=hashlib.sha256((ROOT/'failure_snapshot_audit.py').read_bytes()).hexdigest(),
    schemaSha256=hashlib.sha256((ROOT/'failure-snapshot-schema.json').read_bytes()).hexdigest(),
    checks=checks,positiveChecks=sum(c.get('passed') is True for c in checks),
    negativeChecks=sum(c.get('rejected') is True for c in checks),
    actualSiteOrNativeEvidence=False,networkCalls=0,previousMatricesRerun=False)
(ROOT/'failure-snapshot-checks.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:report[k] for k in ('passed','positiveChecks','negativeChecks','previousMatricesRerun')}))

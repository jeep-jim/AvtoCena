"""Only the successor identity and exact public asset-label delta are checked."""
import ast
import copy
import hashlib
import json
import pathlib
from unittest.mock import patch

import audit_compatible_receipt as audit

ROOT = pathlib.Path(__file__).resolve().parent
PARENT = ROOT.parent / 'filter-live-compatible-receipt-audit'
repo = ROOT.parent / 'maintenance-controller'
expected, source = audit.source_preflight(repo)
(ROOT / 'source-preflight.json').write_text(json.dumps(source, indent=2) + '\n')
base, helper = audit.verifiers()
new = '/model-directory.ee5c872e91274308.json'
old = '/model-directory.5cb0bd0b5c60ebbd.json'
assert new in helper.PATHS and old not in helper.PATHS
value = dict(requestOrdinal=1, selectionStage=1, blockedScope='budget', classifierScope='static',
    classifierAllows=True, classifierFatal=False, budgetBlocked=True, alreadyFailed=False,
    method='GET', resourceType='XHR', sameOrigin=True, urlParseable=True,
    pathnameSha256=audit.sha(new.encode()), pathnameUtf8Bytes=len(new.encode()),
    knownPublicPathname=new, queryParameterCount=0, queryKeyNames=[], queryKeyNamesSha256=audit.sha(b''))
assert helper.descriptor(value, {'observed':1}) == value
stale = copy.deepcopy(value)
stale.update(knownPublicPathname=old, pathnameSha256=audit.sha(old.encode()), pathnameUtf8Bytes=len(old.encode()))
try:
    helper.descriptor(stale, {'observed':1})
except ValueError as error:
    old_rejection = str(error)
    assert old_rejection == 'diagnostic_public_literal'
else:
    raise AssertionError('old_public_asset_label_accepted')

# Wrong observer provenance must fail before Git reads or any saved-result audit.
wrong = copy.deepcopy(expected)
wrong['controllerSha'] = '39021778983ac358ec33ac6e306903ac41cb2466'
wrong_raw = json.dumps(wrong).encode()
original_read = pathlib.Path.read_bytes
def read(path):
    return wrong_raw if path == ROOT / 'expected-source.json' else original_read(path)
with patch.object(pathlib.Path, 'read_bytes', read):
    try:
        audit.source_preflight(repo)
    except ValueError as error:
        source_rejection = str(error)
        assert source_rejection == 'expected_source_changed'
    else:
        raise AssertionError('wrong_source_accepted')

# Compare predicate bodies after only the declared output identity substitutions.
old_code = (PARENT / 'audit_compatible_receipt.py').read_text()
assert hashlib.sha256(old_code.encode()).hexdigest() == '01d854ad9578158f22665883adfb74d63c4f461dcecebd06e1d746b8a8496f70'
for before, after in [('compatible_observer_source_preflight','built_asset_observer_source_preflight'),
        ('compatible-live-filter-saved-receipt-audit-v1','built-asset-live-filter-saved-receipt-audit-v1'),
        ('pre_activation_compatible_receipt_freeze','pre_activation_built_asset_receipt_freeze')]:
    old_code = old_code.replace(before, after)
functions = lambda code: {node.name:ast.dump(node, include_attributes=False) for node in ast.parse(code).body if isinstance(node, ast.FunctionDef)}
previous, current = functions(old_code), functions((ROOT / 'audit_compatible_receipt.py').read_text())
unchanged = sorted(name for name in previous if name != 'verifiers')
assert all(previous[name] == current[name] for name in unchanged)
prior_checks = json.loads((ROOT / 'adapter-checks.json').read_text())
assert prior_checks['reusedFrozenCoreTests'] == 13 and prior_checks['adapterCheckCount'] == 16
result = dict(schemaVersion=1, kind='narrow_built_asset_source_binding_checks', passed=True,
    positiveExactSource=True, positiveNewPublicLabel=True,
    negatives=[dict(name='old_asset_public_label', rejected=True, code=old_rejection),
               dict(name='wrong_observer_source', rejected=True, code=source_rejection)],
    unchangedPredicateFunctionNames=unchanged, onlyVerifierDelta='Exact known-public asset label replacement.',
    reusedPriorCoreTests=13, reusedPriorAdapterChecks=16, priorMatricesRerun=False,
    priorFreezeSha256='3cedd517c39485388ee92edfddb80a7f93a7fc6f6cdba8f27852855d522324a9',
    sourceManifestSha256=audit.EXPECTED_SHA, siteRequests=0, providerRequests=0, nativeWrites=0)
(ROOT / 'source-binding-checks.json').write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps({'passed':True, 'sourceHashes':12, 'negativeBindings':2, 'oldMatricesRerun':False,
    'unchangedPredicateFunctions':len(unchanged)}))

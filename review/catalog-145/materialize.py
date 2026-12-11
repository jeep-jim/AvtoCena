#!/usr/bin/env python3
"""Offline, fail-closed materializer for the exact reviewed successor of release 144."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
MANIFEST_HASH = '1ab429ec478f3c522ac57a0dae4718430e61928ba7ef1f388300baf079112bb5'
PLAN = '.github/operations/catalog-next/china-code-serving-plan.json'
SCRIPTS = 'scripts/catalog-next/'
BINDING = SCRIPTS + 'catalog-identity-binding.mjs'
SCOPE = SCRIPTS + 'catalog-identity-code-scope.mjs'
HOST = SCRIPTS + 'release-host.py'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def blob(data):
    return hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()


def require(test, reason):
    if not test:
        raise ValueError(reason)


def unique(pairs):
    require(len(dict(pairs)) == len(pairs), 'duplicate JSON member')
    return dict(pairs)


def decode(raw):
    return json.loads(raw, object_pairs_hook=unique)


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def checked(path, expected):
    require(path.is_file() and not path.is_symlink(), 'missing or symlinked ' + path.name)
    raw = path.read_bytes()
    require(sha(raw) == expected, 'SHA-256 mismatch for ' + path.name)
    return raw


def parent_receipt(args, manifest, plan):
    require(re.fullmatch('[0-9a-f]{64}', args.sha256 or ''), 'trusted raw receipt SHA-256 required')
    raw = checked(args.receipt, args.sha256)
    report = decode(raw)
    parent = manifest['retainedRuntime']
    expected = dict(version=1, kind='china-code-cycle-v1', market='china', status='accepted',
                    completed=True, published=True, leaseReleased=True, retentionPreserved=True,
                    runtimeSha=parent, acceptedRuntimeSha=parent, retainedRuntime=manifest['previousRuntime'],
                    codeScope=plan['codeScope'], acceptancePolicy=plan['acceptancePolicy'],
                    sourceRequests=0, generationRestores=0, priceCalculations=0,
                    generationWrites=0, encyclopediaWrites=0, otherMarketWrites=0, deletions=0)
    for key, value in expected.items():
        require(type(report.get(key)) is type(value) and report[key] == value, 'receipt mismatch: ' + key)
    require(report.get('pricingRuntimeSha', plan['pricingRuntimeSha']) == plan['pricingRuntimeSha'], 'pricing changed')
    image = report['imageId']
    require(re.fullmatch(r'sha256:[0-9a-f]{64}', image) and image != 'sha256:' + '0'*64, 'image ID')
    generation = report['acceptedGenerationId']
    require(re.fullmatch(r'gen_china_[a-zA-Z0-9_-]+', generation), 'generation ID')
    digest = report['generationManifestSha256']
    require(re.fullmatch(r'[0-9a-f]{64}', digest) and digest != '0'*64, 'generation manifest')
    return dict(runtimeSha=parent, imageId=image, reportSha256=sha(raw),
                generationManifestSha256=digest, acceptedGenerationId=generation)


def bind(texts, receipt):
    def replace(file, old, new):
        require(texts[file].count(old) == 1, 'expected one reviewed pin in ' + file)
        if receipt is not None:
            texts[file] = texts[file].replace(old, new, 1)
    image = receipt['imageId'] if receipt else None
    digest = receipt['reportSha256'] if receipt else None
    for name, old, new in [('RELEASE_READY', False, True), ('RETAINED_IMAGE', None, image),
                           ('PARENT_ACCEPTANCE', None, receipt)]:
        prefix = 'CATALOG_IDENTITY_' + name
        value = 'Object.freeze(' + encode(new) + ')' if type(new) is dict else encode(new)
        replace(BINDING, 'export const '+prefix+'='+encode(old)+';', 'export const '+prefix+'='+value+';')
        replace(HOST, '\n'+prefix+' = '+repr(old)+'\n', '\n'+prefix+' = '+repr(new)+'\n')
    for file in [SCOPE, HOST]:
        replace(file, "'parent_receipt_required'", repr(digest))


def verify_profile(texts, plan, native, proof, receipt):
    # Only after every source byte matches the trusted manifest. Import no live entry point.
    env = {'__name__':'catalog_offline_review', '__file__':HOST}
    exec(compile(texts[HOST], HOST, 'exec'), env)
    require(env['japan_drive_complete_release_binding_ready'](), 'predecessor profile')
    require(env['catalog_identity_plan'](plan), 'successor profile')
    require(env['catalog_identity_pricing_passed'](proof, plan), 'pricing witness')
    witness = env['CATALOG_IDENTITY_KNOWLEDGE_WITNESS']
    require(env['catalog_identity_knowledge_witness_passed'](witness, plan), 'native witness')
    report = decode(native)
    require(witness['reportSha256'] == sha(native) and witness['cases'] == 89, 'native report hash')
    for key in ('runtimeSha','runtimeTree','reviewedManifestSha256','sourceHashes','testFiles','testInputHashes','producerHashes'):
        require(report[key] == witness[key], 'native input: ' + key)
    require(report['typecheckExitCode'] == 0 and report['offlineFetchGuard'] is True
            and report['worktreeVerifiedBeforeAndAfter'] is True and report['passed'] is True
            and len(report['cases']) == 89 and all(row['status']=='passed' for row in report['cases'])
            and report['summary'] == dict(tests=89,passed=89,failed=0,skipped=0,todo=0,cancelled=0), 'native results')
    require(not env['japan_drive_scalar_count_live'](plan) and 'countAcceptance' not in plan, 'unexpected count claim')
    require(env['CATALOG_IDENTITY_PARENT_ACCEPTANCE'] == receipt, 'accepted parent')
    require(bool(env['catalog_identity_release_binding_ready']()) == (receipt is not None), 'activation state')
    for key in ('RELEASE_READY','PARENT_ACCEPTANCE','RETAINED_IMAGE','EXACT_SOURCE_PROOF','KNOWLEDGE_WITNESS'):
        name = 'CATALOG_IDENTITY_' + key
        val = env[name]
        encoded = 'Object.freeze('+encode(val)+')' if isinstance(val,dict) else encode(val)
        require('export const '+name+'='+encoded+';' in texts[BINDING], 'JS/host disagreement: '+key)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--base-root', type=Path, help='optional local checkout of the exact base, read only')
    ap.add_argument('--verify-only', action='store_true')
    ap.add_argument('--receipt', type=Path)
    ap.add_argument('--sha256', help='independently verified SHA-256 of the original 144 report bytes')
    ap.add_argument('--output', type=Path, help='new publication-inputs.json, never overwritten')
    args = ap.parse_args()
    if args.verify_only:
        require(not any((args.receipt,args.sha256,args.output)), 'verify-only cannot bind or write')
    else:
        require(all((args.receipt,args.sha256,args.output)), 'provide --receipt --sha256 --output')
    manifest = decode(checked(HERE/'review-manifest.json', MANIFEST_HASH))
    inputs = manifest['files']
    require(len({r['path'] for r in inputs}) == len(inputs) == 37, '37 reviewed paths required')
    texts = {}
    for row in inputs:
        path = row['path']
        raw = checked(ROOT/path, row['draftSha256'])
        require(blob(raw) == row['draftBlobSha'], 'draft Git blob: '+path)
        texts[path] = raw.decode('utf8')
        if args.base_root:
            base = args.base_root/path
            if row['baseSha256'] is None:
                require(not base.exists() and not base.is_symlink(), 'new path exists: '+path)
            else:
                require(blob(checked(base, row['baseSha256'])) == row['baseBlobSha'], 'base Git blob: '+path)
    reports = {n:checked(HERE/n,h) for n,h in manifest['evidenceSha256'].items()}
    plan = decode(texts[PLAN])
    bind(texts, None)
    native, proof = reports['native-report.json'], decode(reports['pricing-proof.json'])
    verify_profile(texts, plan, native, proof, None)
    if args.verify_only:
        print('Verified 37 draft files and 89 native cases. Release binding is disabled.')
        return
    receipt = parent_receipt(args, manifest, plan)
    bind(texts, receipt)
    verify_profile(texts, plan, native, proof, receipt)
    changed = {r['path'] for r in inputs if sha(texts[r['path']].encode()) != r['draftSha256']}
    require(changed == {BINDING,SCOPE,HOST}, 'only three approved receipt bindings may change')
    rows = []
    for row in inputs:
        path = row['path']
        raw = texts[path].encode()
        rows.append(dict(path=path,baseSha256=row['baseSha256'],afterSha256=sha(raw),bytes=len(raw),content=texts[path]))
    payload = dict(baseController=manifest['baseController'],runtimeSha=manifest['runtimeSha'],mode=manifest['mode'],
                   sourceRequests=0,published=False,files=rows)
    raw = (encode(payload)+'\n').encode()
    with args.output.open('xb') as out:
        out.write(raw)
    print('Bound 37 entries. Output SHA-256', sha(raw))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError) as error:
        sys.exit('review refused: '+str(error))


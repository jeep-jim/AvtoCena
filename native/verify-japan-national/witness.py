#!/usr/bin/env python3
"""Generate an isolated, read-only CI branch delta. No network, no git writes."""
import sys,json,re
from pathlib import Path
here=Path(__file__).resolve().parent
src=here/'src'
dest=here/'witness'
workflow='.github/workflows/verify-chassis-witness.yml'
parent='a10b2aed9dc8f2c60e80c7004515a24b66ed441d'
def swap(s):
    return (s.replace('catalog-identity','japan-national').replace('catalog_identity','japan_national')
       .replace('CatalogIdentity','JapanNational').replace('catalogIdentity','japanNational')
       .replace('CATALOG_IDENTITY','JAPAN_NATIONAL').replace('chassis-and-japan-drive','japan-national-drive')
       .replace('catalog-chassis-drive-','japan-national-drive-'))
def generate(sha,tree,branch='ci/japan-national-witness-20261212'):
    assert re.fullmatch('[a-f0-9]{40}',sha) and re.fullmatch('[a-f0-9]{40}',tree) and sha!=parent
    assert re.fullmatch('ci/japan-national-witness-[a-z0-9-]+',branch)
    plan=json.loads((src/'.github/operations/catalog-next/china-code-serving-plan.json').read_text())
    assert plan['runtimeSha']==parent
    old='scripts/catalog-next/catalog-identity-runtime-evidence.mjs'
    producer=swap((src/old).read_text()).replace(plan['retainedRuntime'],parent)
    producer=producer.replace('const KNOWLEDGE_TEST_FILES=Object.freeze([',"""const KNOWLEDGE_TEST_FILES=Object.freeze([
 'tests/japan-awd-dictionary-transport.test.ts','tests/japan-awd-observation.test.ts',
 'tests/japan-awd-tail.test.ts',""").replace('const REQUIRED_CASES=[',"""const REQUIRED_CASES=[
 'national count is closed over the native client, with no listing or persistent source write',
 'coalesces a burst, never labels the first 24 as the countrywide total, expires from first receipt',
 'real 24/48 LIST and direct last, previous, next cover every admitted row once',
 'a changed LIST with extra admitted rows cannot be clamped to a stale last page',
 'countOnly publishes only the broad AWD count without a scalar or applying it to other filters',
 'SSR streams a late drive count and bound last link without repeating the LIST or losing the delivery city',""")
    template=swap((here/'base'/workflow).read_text()).replace('ci/chassis-witness-20261212',branch)
    template=template.replace(parent,sha).replace(plan['retainedRuntime'],parent)
    template=template.replace('cef8b972f2a8d8e71e890d555f20962d72f1c7a5fc619d4b0268591924fe9f42',plan['pricingToServingDiffSha256'])
    template=template.replace('git diff --check HEAD^ HEAD',f"""test "$(git rev-parse 'HEAD^{{tree}}')" = '{tree}'
          test "$(git rev-parse 'HEAD^^{{tree}}')" = '{plan["runtimeTree"]}'
          git diff --check HEAD^ HEAD""")
    template=template.replace('chassis-drive-evidence','japan-national-drive-evidence').replace('Japan chassis reader','Japan national AWD counter')
    for name,content in [(swap(old),producer),(workflow.replace('chassis','japan-national'),template)]:
        destfile=dest/name
        destfile.parent.mkdir(exist_ok=True,parents=True)
        destfile.write_text(content)
        print(destfile)
if __name__=='__main__': generate(*sys.argv[1:])

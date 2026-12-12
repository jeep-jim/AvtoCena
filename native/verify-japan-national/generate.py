#!/usr/bin/env python3
"""Produce a source-only successor controller from inspected parent + actual witness + accepted parent receipt.
No repository writes, Git operations or network. Use the current checked source tree as input.
"""
import os,json,re,hashlib,sys,subprocess,tempfile,importlib.util
sys.dont_write_bytecode=True
from pathlib import Path
from witness import swap,src,here,parent
def need(v,msg):
    if not v: raise ValueError(msg)
def compact(x):return json.dumps(x,separators=(',',':'),ensure_ascii=False)
def hashbytes(x):return hashlib.sha256(x).hexdigest()
def digest(x):return hashbytes(compact(x).encode())
def load(path):return json.loads(path.read_text())
def sha(s,n=64):return isinstance(s,str) and re.fullmatch('[a-f0-9]{%d}'%n,s) and s!='0'*n
def change(s,a,b,count=1):
    need(s.count(a)==count,(a,s.count(a),count))
    return s.replace(a,b)
def replacegroup(s,pat,fn,num=1):
    ret,n=re.subn(pat,fn,s,flags=re.M)
    need(n==num,(pat,n,num))
    return ret
def shift(s):
    return (swap(s).replace('japan-drive-complete','catalog-identity').replace('JAPAN_DRIVE_COMPLETE','CATALOG_IDENTITY')
        .replace('japanDriveComplete','catalogIdentity').replace('JapanDriveComplete','CatalogIdentity')
        .replace('japan_drive_complete','catalog_identity'))
def js(s):return swap(s).replace('identityTitle','nationalDrive')
base='scripts/catalog-next/'
planfile='.github/operations/catalog-next/china-code-serving-plan.json'
def script(x):return (src/base/x).read_text()
def accepted(p,prior):
    raw=p.read_bytes()
    row=json.loads(raw)
    need(row['version']==1 and row['kind']=='china-code-cycle-v1' and row['market']=='china','wrong_report')
    need(row['status']=='accepted' and all(row[k] is True for k in ['completed','published','leaseReleased','retentionPreserved']),'parent_not_accepted')
    need(row.get('acceptedRuntimeSha')==row['runtimeSha']==parent and row['retainedRuntime']==prior['retainedRuntime'],'runtime_mismatch')
    need(row.get('codeScope')==prior['codeScope'] and row['acceptancePolicy']==prior['acceptancePolicy'],'wrong_scope')
    need(not row.get('hostCleanupPending') and not row.get('appImageCleanupPending') and
         all(row[k]['completed'] is True for k in ['hostCleanupBeforeReserve','appImageCleanupBeforeReserve','hostCleanup','appImageCleanup']),'pending_cleanup')
    timing=row['serverTiming']
    need(row['timingObserved'] is True and timing['timingObserved'] is True and timing['release']==parent
         and timing['timingPolicy']==prior['acceptancePolicy'] and timing['kind']=='europe-server-timing-observation-v1'
         and timing['baselineSha256']=='32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59','timing_missing')
    need(row['imageId']!=parentdata()['PARENT_ACCEPTANCE']['imageId'],'unchanged_image')
    need(all(type(row.get(k)) is int and row[k]==0 for k in ['sourceRequests','generationRestores','priceCalculations','generationWrites','encyclopediaWrites','otherMarketWrites','deletions']),'generation_mutation')
    need(sha(row['generationManifestSha256']) and re.fullmatch(r'gen_china_\d+_\d+',row['acceptedGenerationId']),'invalid_generation')
    need(row['imageId'].startswith('sha256:') and sha(row['imageId'][7:]),'invalid_image')
    return {**{k:row[k] for k in ['runtimeSha','imageId','generationManifestSha256','acceptedGenerationId']},'reportSha256':hashbytes(raw)}
VERIFIED_EVIDENCE={
  "e77a48cdd042e7185588a9a064f9f1a7372edb1b": {
    "native-report.json": "f70a8cf1039c8431ebe3660a10b6e509f7a617c2a298584a9dc05fa2bf73e5a0",
    "plan-inputs.json": "e0770f3b59f2c027d83c294e47684872bf3ab4be118298f832e09f86b34a6e86",
    "reviewed.json": "1800664c137a7b708714c2fe484483c8bccedbc23fa99d4496ea5f2e2725f11c",
    "witness.json": "258c188c28a72cbd432b18859a397961f5e09affed105c77bda1a77c3d3e8226"
  },
  "4fb48f538c58ecdff7d749635331248bdebef480": {
    "native-report.json": "8e872384cc9b03c3e25a19880c994bb7ecc984041e479ff6f79d4246e2246a0c",
    "plan-inputs.json": "7e45f4baca4e89099967348fb3542811afd90bf9f57b40af5c23e1e16dc3aeb9",
    "reviewed.json": "ff368092e5bf4de258a87d0cb7c41faa25a6aa9c211c2ca700137a00c7a69489",
    "witness.json": "5df25d2369f0ea67053d18672d8f9de788aa2496b14792106164ec4397e77721"
  },
  "49a661c6f17428f8d897658f616abb84959ca942": {
    "native-report.json": "bc5a9bcc595f4e6020a9e5f0826f8194f37c4a4249c7b4d011f8619f0df671d3",
    "plan-inputs.json": "6126df472ae2ef5e22ca53f2a0511d5ea586afb7aa3f2c3cffeca4c9d396a464",
    "reviewed.json": "e0538cd211fefb52340d33855921b107b92136d19217bb20511db06880a1c879",
    "witness.json": "9d956f98d6f970d2ee56204f6eb3da6d5c08daebe548c2799da3721ff70c199a"
  },
  "099b0bdd69ed97b6cfd8e98a969c2fcd2b5c6607": {
    "native-report.json": "be0db7c0ffadb21a2abd541fa13aef6a1a51dfe6faa72c4df53db990d75a9a61",
    "plan-inputs.json": "ee8f1facfff676e4f1bba40068fef73db023bcd28eec9a019a0ef4807a663565",
    "reviewed.json": "940a182a1be9faf46b17907c64dd422c6e5700f3098756d580fc352334378aa9",
    "witness.json": "d35beac2861e052672c39eba4c39da484f24714b714f7783bde8cdee95d277f3"
  }
}
def evidence(e,prior):
    inputs=load(e/'plan-inputs.json')
    pins=VERIFIED_EVIDENCE.get(inputs['runtimeSha'])
    need(pins and all(hashbytes((e/name).read_bytes())==digest for name,digest in pins.items()),'unreviewed_evidence')
    need(set(inputs)==set('retainedRuntime runtimeSha runtimeTree runtimeDiffSha256 runtimeFiles pricingRuntimeSha pricingRuntimeTree pricingToServingDiffSha256 pricingToServingFiles'.split()),'extra_fields')
    need(inputs['retainedRuntime']==prior['runtimeSha']==parent and all(inputs[k]==prior[k] for k in ['pricingRuntimeSha','pricingRuntimeTree']),'base_changed')
    need(sha(inputs['runtimeSha'],40) and sha(inputs['runtimeTree'],40) and sha(inputs['runtimeDiffSha256']) and sha(inputs['pricingToServingDiffSha256']),'invalid_hash')
    candidate={**prior,**inputs}
    witness=load(e/'witness.json')
    report=load(e/'native-report.json')
    rows=load(e/'reviewed.json')
    need(inputs['runtimeFiles']==[row['path'] for row in rows]==sorted({row['path'] for row in rows}),'paths')
    reviewed=['apps/web/app/api/catalog/japan-drive-status/route.ts', 'apps/web/components/catalog/AjesCatalog.tsx', 'apps/web/components/catalog/CatalogLoadMore.tsx', 'apps/web/lib/catalog/ajes-catalog.ts', 'apps/web/lib/catalog/ajes-client.ts', 'apps/web/lib/catalog/ajes-drive-dictionary.ts', 'apps/web/lib/catalog/japan-awd-delivery.ts', 'apps/web/lib/catalog/japan-awd-engine.ts', 'apps/web/lib/catalog/japan-awd-observation.ts', 'apps/web/lib/catalog/japan-awd-summary.ts', 'apps/web/lib/catalog/japan-awd-tail.ts', 'apps/web/lib/encyclopedia/shared-chassis-drive.ts', 'tests/ajes-catalog-count-continuation.test.ts', 'tests/ajes-catalog-failure-diagnostic.test.ts', 'tests/ajes-count-progressive.test.ts', 'tests/ajes-count-unavailable.test.ts', 'tests/ajes-empty-page-validation.test.ts', 'tests/ajes-japan-only.test.ts', 'tests/ajes-source-count.test.ts', 'tests/browser/japan-local-pages.mjs', 'tests/japan-awd-dictionary-transport.test.ts', 'tests/japan-awd-observation.test.ts', 'tests/japan-awd-tail.test.ts', 'tests/japan-drive-visible-pricing.test.ts', 'tests/japan-source-power.test.ts']
    extended=sorted(reviewed+['tests/ajes-catalog-progressive.test.ts'])
    expires=sorted(extended+['apps/web/components/catalog/JapanCatalogCount.tsx'])
    need(inputs['runtimeFiles'] in (reviewed,extended,expires),'unexpected_path_review_required')
    need(inputs['pricingToServingFiles']==sorted(set(prior['pricingToServingFiles'])|set(inputs['runtimeFiles'])),'pricing_diff_paths')
    need(witness['reviewedManifestSha256']==digest(rows) and witness['reportSha256']==hashbytes((e/'native-report.json').read_bytes()),'report_hash')
    need(witness['passed'] is True and witness['cases']>=(143 if inputs['runtimeFiles']==expires else 141 if inputs['runtimeFiles']==extended else 140) and witness['sourceHashes']=={r['path']:r['afterSha256'] for r in rows},'incomplete_witness')
    need(witness['runtimeSha']==candidate['runtimeSha'] and witness['runtimeTree']==candidate['runtimeTree'],'wrong_runtime')
    need(len(witness['testFiles'])==22 and len(witness['testInputHashes'])==27,'missing_tests')
    need(report['summary']==dict(tests=witness['cases'],passed=witness['cases'],failed=0,cancelled=0,skipped=0,todo=0),'invalid_summary')
    for name in [base+'japan-national-runtime-evidence.mjs',base+'knowledge-test-reporter.mjs']:
        need(hashbytes(((here/'witness' if 'japan-national' in name else src)/name).read_bytes())==witness['producerHashes'][name],'producer_mismatch')
    need(all(report[k]==witness[k] for k in ('runtimeSha','runtimeTree','reviewedManifestSha256','sourceHashes','testFiles','testInputHashes','producerHashes','passed')),'inconsistent_report')
    need(report['retainedRuntime']==parent and witness['kind']=='japan-national-drive-fixtures-v1','wrong_report')
    need(len(report['cases'])==witness['cases'] and all(row['status']=='passed' for row in report['cases']),'incomplete_report')
    need(report['typecheckExitCode']==0 and report['offlineFetchGuard'] and report['worktreeVerifiedBeforeAndAfter'],'missing_validation')
    return candidate,rows,witness
def parentdata():
    fields={}
    for line in script('catalog-identity-binding.mjs').splitlines():
        if line.startswith('export const '):
            k,v=line.split('=',1)
            fields[k.split('CATALOG_IDENTITY_')[1]]=json.loads(v[:-1].removeprefix('Object.freeze(').removesuffix(')'))
    return fields
def bind(prior,candidate,rows,witness,receipt):
    old=parentdata()
    proof={'version':1,'kind':'japan-national-drive-source-v1',**{k:candidate[k] for k in ['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256']},'manifestSha256':digest(rows),'files':len(rows)}
    need(old['RUNTIME']==prior['runtimeSha']==receipt['runtimeSha'],'predecessor')
    fixtures=old['FIXTURE_SOURCE_HASHES'].copy()
    for row in rows:
        if row['path'] in fixtures:
            need(fixtures[row['path']]==row['beforeSha256'],'unexpected_fixture')
            fixtures[row['path']]=row['afterSha256']
    return dict(MODE='japan-national-drive',RUNTIME=candidate['runtimeSha'],RETAINED_RUNTIME=parent,
        RELEASE_READY=True,RETAINED_IMAGE=receipt['imageId'],EXACT_SOURCE_PROOF=proof,ALLOWED_PATHS=candidate['runtimeFiles'],
        REVIEWED_FILES=rows,PRICING_FILES=candidate['pricingToServingFiles'],PRICING_DIFF=candidate['pricingToServingDiffSha256'],
        RETAINED_SERVING_PLAN=prior,FIXTURE_SOURCE_HASHES=fixtures,PROTECTED_SOURCE_ENTRIES=old['PROTECTED_SOURCE_ENTRIES'],
        KNOWLEDGE_WITNESS=witness,PARENT_ACCEPTANCE=receipt)
def bindjs(data):
    result='// Independently reproduced single-parent source and native Japan AWD evidence.\n'
    for k,v in data.items():
        val=compact(v)
        if isinstance(v,(list,dict)): val='Object.freeze('+val+')'
        result+='export const JAPAN_NATIONAL_'+k+'='+val+';\n'
    return result
def chproj(b):return [row for row in b['REVIEWED_FILES'] if row['path'].startswith('apps/web/lib/encyclopedia/')]
def pricingpaths(b):return [row['path'] for row in chproj(b)]
def swapcounts(s,b):
    return (s.replace(parentdata()['PARENT_ACCEPTANCE']['reportSha256'],b['PARENT_ACCEPTANCE']['reportSha256'])
        .replace('value.cases===122','value.cases==='+str(b['KNOWLEDGE_WITNESS']['cases'])).replace('===19','===22').replace('===24','===27')
        .replace("value['cases'] == 122","value['cases'] == "+str(b['KNOWLEDGE_WITNESS']['cases'])).replace("value['testFiles']) == 19","value['testFiles']) == 22")
        .replace("value['testFiles'])) == 19","value['testFiles'])) == 22").replace("value['testInputHashes']) == 24","value['testInputHashes']) == 27"))
def scope(b):
    s=swapcounts(shift(script('catalog-identity-code-scope.mjs')),b)
    s=replacegroup(s,r'^(export const JAPAN_NATIONAL_PROJECTED_PRICING_PATHS=Object.freeze\().*$',lambda m:m[1]+compact(pricingpaths(b))+');')
    s=replacegroup(s,r"^(    &&same\(rows.filter\(row=>row.path.startsWith\('apps/web/lib/encyclopedia/'\)\),).*",lambda m:m[1]+compact(chproj(b))+')')
    s=change(s,"      ['apps/web/lib/encyclopedia/calculation-index.ts'])","      [])")
    s=replacegroup(s,r'^(    &&same\(JAPAN_NATIONAL_CODE_PATHS,)\[.*$',lambda m:m[1]+compact(b['ALLOWED_PATHS'])+')')
    s=replacegroup(s,r"    if\(file==='apps/web/lib/encyclopedia/calculation-index.ts'\)\{\n.*\n.*\n    \}else need\(before===after,'pricing_bytes'\);",lambda m:"    need(before===after,'pricing_bytes');")
    return s


def duplicate(s,pat,count=1,conv=swap):
    return replacegroup(s,pat,lambda m:conv(m[0])+m[0],count)
def host(b,s):
    block=s[s.index('def catalog_identity_binding_ready():'):s.index('def europe_model_search_live_passed(report):')]
    new=swapcounts(shift(block),b)
    new=replacegroup(new,r"^(        and JAPAN_NATIONAL_ALLOWED_PATHS == ).*$",lambda m:m[1]+repr(b['ALLOWED_PATHS'])+' '+chr(92))
    constants='# Exact Japan national count successor of the installed chassis release.\n'
    for k,v in b.items():constants+='JAPAN_NATIONAL_'+k+' = '+repr(v)+'\n'
    constants+="JAPAN_NATIONAL_CODE_FILES = {row['path'] for row in JAPAN_NATIONAL_REVIEWED_FILES}\n"
    constants+="JAPAN_NATIONAL_PROJECTED_PRICING_PATHS = "+repr(tuple(pricingpaths(b)))+'\n'
    constants+="JAPAN_NATIONAL_CHASSIS_PROJECTION = "+repr(chproj(b))+'\n'
    constants+="JAPAN_NATIONAL_PRICING_ORIGINALS = CATALOG_IDENTITY_PRICING_ORIGINALS\n\n"
    s=duplicate(s,r'^    if catalog_identity_identity\(plan\):return .*\n',6)
    s=duplicate(s,r'^    if plan.get\(\'runtimeSha\'\) == CATALOG_IDENTITY_RUNTIME:\n(?:        .*\n){8}',conv=shift)
    s=duplicate(s,r'^        if catalog_identity_identity\(plan\):\n(?:            .*\n){2}')
    s=duplicate(s,r'^        if scope == EUROPE_LOCAL_CODE_SCOPE and catalog_identity_identity\(self.plan\):\n *required_code_files=.*\n')
    s=duplicate(s,r'^        elif catalog_identity_identity\(self.plan\):\n(?:            .*\n){2}')
    s=s.replace('CATALOG_IDENTITY_RUNTIME,JAPAN_DRIVE_COMPLETE_RUNTIME,','JAPAN_NATIONAL_RUNTIME,CATALOG_IDENTITY_RUNTIME,JAPAN_DRIVE_COMPLETE_RUNTIME,')
    for tok in ['catalog_identity_identity(plan) or japan_drive_complete_identity','catalog_identity_plan(plan) or japan_drive_complete_plan','catalog_identity_identity(self.plan) or japan_drive_complete_identity', 'catalog_identity_receipt(receipt) or japan_drive_complete_receipt']:
        need(tok in s,tok)
        s=s.replace(tok,swap(tok.split(' or ')[0])+' or '+tok)
    sub='CATALOG_IDENTITY_EXACT_SOURCE_PROOF if catalog_identity_identity(plan) else '
    s=change(s,sub,swap(sub)+sub,4)
    return change(s,block,block+constants+new)
def datahost(b,name,s):
    s=change(s,"CATALOG_IDENTITY_RUNTIME = '"+parent+"'", "CATALOG_IDENTITY_RUNTIME = '"+parent+"'\nJAPAN_NATIONAL_RUNTIME = '"+b['RUNTIME']+"'")
    if name.startswith('europe-'):
        tag='            speed_successor = historical'
        s=change(s,tag,"""            national_successor = identity_title_successor + (JAPAN_NATIONAL_RUNTIME,)
            japan_national = (re.fullmatch(r'[a-f0-9]{40}',JAPAN_NATIONAL_RUNTIME) and JAPAN_NATIONAL_RUNTIME not in identity_title_successor
                              and JAPAN_NATIONAL_RUNTIME != '0'*40 and params['runtimeShas'] == list(national_successor))
"""+tag)
        s=change(s,'allowed = identity_title_successor','allowed = national_successor if japan_national else identity_title_successor')
    elif name.startswith('parser-'):
        s=replacegroup(s,r'^(        catalog_identity = .*\n)',lambda m:m[1]+"""        japan_national = (re.fullmatch(r'[a-f0-9]{40}',JAPAN_NATIONAL_RUNTIME) and JAPAN_NATIONAL_RUNTIME != '0'*40
                          and allowed == list(catalog_identity_chain + (JAPAN_NATIONAL_RUNTIME,)))
""")
        s=s.replace(' or catalog_identity)',' or catalog_identity or japan_national)')
        a="             and ('runtimeShas' not in params or CATALOG_IDENTITY_RUNTIME not in allowed or catalog_identity or japan_national)\n"
        s=change(s,a,a+"             and ('runtimeShas' not in params or JAPAN_NATIONAL_RUNTIME not in allowed or japan_national)\n")
    else:
        prefix=name.split('-')[0].upper()+'_REVIEWED_'
        s=replacegroup(s,r'^('+prefix+r'CATALOG_IDENTITY_SERVING_CHAIN = .*\n)',lambda m:m[1]+prefix+'JAPAN_NATIONAL_SERVING_CHAIN = '+prefix+'CATALOG_IDENTITY_SERVING_CHAIN + (JAPAN_NATIONAL_RUNTIME,)\n')
        s=duplicate(s,r'^            catalog_identity = .*\n')
        s=change(s,'allowed = '+prefix+'CATALOG_IDENTITY_SERVING_CHAIN','allowed = '+prefix+'JAPAN_NATIONAL_SERVING_CHAIN if japan_national else '+prefix+'CATALOG_IDENTITY_SERVING_CHAIN')
        s=replacegroup(s,r'(count = )(\d+)( if catalog_identity else )',lambda m:m[1]+str(int(m[2])+1)+' if japan_national else '+m[2]+m[3])
    return s
def dispatch(s):
    s=duplicate(s,r"^import \* as identityTitle .*\n",conv=js)
    s=re.sub(r'identityTitle\.[a-zA-Z]+\((?:plan|args\.plan)\)\?identityTitle\.[^:\n]+:',lambda m:js(m[0])+m[0],s)
    s=s.replace('identityTitle.catalogIdentityIdentity(plan)||','nationalDrive.japanNationalIdentity(plan)||identityTitle.catalogIdentityIdentity(plan)||')
    s=s.replace('||identityTitle.isCatalogIdentityProfile(plan);','||identityTitle.isCatalogIdentityProfile(plan)||nationalDrive.isJapanNationalProfile(plan);')
    s=s.replace('||identityTitle.catalogIdentityReceipt(value);','||identityTitle.catalogIdentityReceipt(value)||nationalDrive.japanNationalReceipt(value);')
    pat='  current?.runtimeSha===identityTitle.CATALOG_IDENTITY_RETAINED_RUNTIME\n    ?identityTitle.checkedCatalogIdentityAcceptedPredecessor(current)\n'
    s=s.replace(pat,js(pat)+'    :'+pat.strip(' ') )
    pat='  if(identityTitle.isCatalogIdentityProfile(plan))return [...europeLocalServingHistory(identityTitle.CATALOG_IDENTITY_RETAINED_SERVING_PLAN),plan];\n'
    s=s.replace(pat,js(pat)+pat)
    return s
def preparation(s):
    block=s[s.index('import {CATALOG_IDENTITY_MODE'):s.index(" from './catalog-identity-code-scope.mjs';")+len(" from './catalog-identity-code-scope.mjs';")]
    s=change(s,block,swap(block)+'\n'+block)
    block=s[s.index('const identity = {'):s.index('const profile = sha')]
    newer=swap(block).replace('const identity =','const national =').replace('knowledge.ready()','identity.ready()').replace('knowledge.proof.','identity.proof.').replace('knowledge.matches(','identity.matches(')
    s=change(s,block,block+newer)
    s=change(s,'[identity,knowledge].find','[national,identity,knowledge].find')
    p='  if (profile(candidate.runtimeSha) === identity'
    s=change(s,p,"""  if (profile(candidate.runtimeSha) === national && observedRuntimeSha === identity.proof.runtimeSha)
    return managementPreparationPlan(plan,national.retained);
"""+p)
    p='  if (profile(preparationPlan.runtimeSha) === identity)'
    s=change(s,p,"""  if (profile(preparationPlan.runtimeSha) === national) plans.push(managementPreparationPlan(plan,national.retained));
"""+p)
    return change(s,'    || entry === identity && reference.pricingRuntimeSha','    || entry === national && reference.pricingRuntimeSha === identity.proof.runtimeSha\n    || entry === identity && reference.pricingRuntimeSha')
def market(n,s):
    s=duplicate(s,r"^import \{[^\n]+ from './catalog-identity-code-scope.mjs';\n")
    if n=='europe-serving-continuity.mjs':
        s=change(s,'  if(isCatalogIdentityProfile(publishedPlan)','  if(isJapanNationalProfile(publishedPlan)&&history.length===10\n    ||isCatalogIdentityProfile(publishedPlan)')
        return change(s,'||!isCatalogIdentityProfile(publishedPlan)','||!isJapanNationalProfile(publishedPlan)&&!isCatalogIdentityProfile(publishedPlan)')
    if n=='europe-prepare.mjs':
        s=duplicate(s,r'^  const identityTitleSuccessor=.*\n',conv=js)
        s=s.replace('!identityTitleSuccessor&&','!nationalDriveSuccessor&&!identityTitleSuccessor&&')
        s=s.replace('=identityTitleSuccessor||','=nationalDriveSuccessor||identityTitleSuccessor||')
        s=replacegroup(s,r'(servingRuntimeShas:)(identityTitleSuccessor\n    \?\[.*\]\n)',lambda m:m[1]+m[2].replace('identityTitleSuccessor','nationalDriveSuccessor').replace('publishedServingCodePlan.runtimeSha','JAPAN_NATIONAL_RETAINED_SERVING_PLAN.runtimeSha,publishedServingCodePlan.runtimeSha')+'    :'+m[2])
        s=duplicate(s,r'^  if\(Array.isArray\(runtimeShas\)&&runtimeShas.length===9.*\n(?:    .*\n){2}  }\n',conv=lambda a:swap(a).replace('===9','===10').replace('[8]','[9]').replace('[7]','[8]'))
        s=replacegroup(s,r'^  if\(isCatalogIdentityProfile\(servingCodePlan\)\)\{\n(?:    .*\n){3}',lambda m:swap(m[0]).replace('--depth=13','--depth=14')+'  } else '+m[0].lstrip())
    if n in ['korea-prepare.mjs','uae-prepare.mjs']:
        size=20 if n.startswith('korea') else 19
        s=change(s,'runtimeShas.length <= '+str(size),'runtimeShas.length <= '+str(size+1))
        s=duplicate(s,r'^  if\(runtimeShas.at\(-1\)===CATALOG_IDENTITY_EXACT_SOURCE_PROOF.runtimeSha\)\{\n(?:    .*\n){3}  }\n',conv=lambda a:swap(a).replace('==='+str(size),'==='+str(size+1)))
        p="isCatalogIdentityProfile(publishedServingCodePlan)?'--depth=13':"
        s=change(s,p,swap(p).replace('13','14')+p)
    if n=='parser-market-cycle.mjs':
        s=change(s,"choices.length<=(market==='georgia'?17:18)","choices.length<=(market==='georgia'?18:19)")
        s=duplicate(s,r'^ if\(choices.at\(-1\)===CATALOG_IDENTITY_EXACT_SOURCE_PROOF.runtimeSha\)\{\n(?:  .*\n){3} }\n',conv=lambda a:swap(a).replace('17:18','18:19'))
    if n in ['georgia-cycle-entry.mjs','green-cycle-entry.mjs']:
        p='...(catalogIdentityBindingReady()?[CATALOG_IDENTITY_EXACT_SOURCE_PROOF.runtimeSha]:[]),'
        s=change(s,p,p+swap(p))
    return s


def dispatch2(n,s):
    if n in ['catalog-brand-model-code-scope.mjs','europe-code-family.mjs','japan-drive-page-fill-code-family.mjs']:
        return dispatch(s)
    if n=='management-preparation-runtime.mjs':return preparation(s)
    if n=='japan-drive-live.mjs':return s
    if n in ['europe-serving-continuity.mjs','europe-prepare.mjs','korea-prepare.mjs','uae-prepare.mjs','green-cycle-entry.mjs','georgia-cycle-entry.mjs','parser-market-cycle.mjs']:
        return market(n,s)
    s=duplicate(s,r"^import \{[^\n]+ from './catalog-identity-code-scope.mjs';\n")
    if n=='build-release-image.mjs':
        s=duplicate(s,r"^  const chassisReview = .*\n  if\(chassisReview\) .*\n",conv=lambda a:swap(a).replace('chassisReview','nationalReview'))
        s=change(s,'  const exceptions = chassisReview','  const exceptions = nationalReview ? JAPAN_NATIONAL_PROJECTED_PRICING_PATHS : chassisReview')
        return change(s,'    ...(chassisReview ?','    ...(nationalReview ? {protectedPathExceptions: [...JAPAN_NATIONAL_PROJECTED_PRICING_PATHS]}\n      : chassisReview ?')
    if n=='check-photo-runtime-tests.mjs':
        s=change(s,'...(isCatalogIdentityProfile(plan)?CATALOG_IDENTITY_CODE_PATHS:[])','...(isJapanNationalProfile(plan)?JAPAN_NATIONAL_CODE_PATHS:[]),\n        ...(isJapanNationalProfile(plan)||isCatalogIdentityProfile(plan)?CATALOG_IDENTITY_CODE_PATHS:[])')
        return s.replace('...(isCatalogIdentityProfile(plan)||','...(isJapanNationalProfile(plan)||isCatalogIdentityProfile(plan)||')
    if n=='code-controller.mjs':
        return duplicate(s,r"^  if\(plan.runtimeSha===CATALOG_IDENTITY_RUNTIME\)\{\n(?:    .*\n){2}  }\n")
    return replacegroup(s,r'catalogIdentityBindingReady\(\)&&[a-zA-Z?.]*runtimeSha===CATALOG_IDENTITY_RUNTIME\|\|',lambda m:swap(m[0])+m[0],3 if n=='europe-local-live.mjs' else 1)
def wfchange(s):
    return swap(s).replace('identity_required','national_required').replace('IDENTITY_RUNTIME_SHA','NATIONAL_RUNTIME_SHA').replace('native chassis, knowledge and Japan drive','national Japan AWD, chassis and knowledge').replace('tests/catalog-next-identity-','tests/catalog-next-national-')
def workflow(s):
    s=duplicate(s,r"^          import \{isCatalogIdentityProfile,.*\n",conv=wfchange)
    s=duplicate(s,r"^          fs.appendFileSync\(process.env.GITHUB_OUTPUT, 'identity_required=.*\n",conv=wfchange)
    s=duplicate(s,r"^      - name: Replay the reviewed native chassis, knowledge and Japan drive evidence\n(?:.*\n){13}",conv=wfchange)
    if 'scripts/catalog-next/catalog-identity-*.mjs' in s:s=duplicate(s,r"^      - scripts/catalog-next/catalog-identity-\*\.mjs\n      - tests/catalog-next-identity-\*\.test.mjs\n",conv=wfchange)
    return s
def controllerwf(s):
    s=wfchange(s).replace('ci/chassis-controller-20261212','ci/japan-national-controller-20261212')
    s=s.replace('Review chassis and drive controller','Review Japan national drive controller')
    s=s.replace('tests/catalog-next-national-*.test.mjs','tests/catalog-next-national-*.test.mjs tests/catalog-next-identity-*.test.mjs')
    s=s.replace("tampered.europeLocalPricingProjection.chassisReaderProjection[0].afterSha256","tampered.europeLocalPricingProjection.reviewedManifestSha256")
    s=s.replace("proof['europeLocalPricingProjection']['chassisReaderProjection'][0]['afterSha256']","proof['europeLocalPricingProjection']['reviewedManifestSha256']")
    return s
def nationaltests(b):
    s=shift((src/'tests/catalog-next-identity-release.test.mjs').read_text()).replace('native chassis, knowledge and Japan drive','national Japan AWD, chassis and knowledge')
    s=s.replace('identity witness rejects','national witness rejects').replace('cases,122','cases,'+str(b['KNOWLEDGE_WITNESS']['cases']))
    s=s.replace('cases:122','cases:'+str(b['KNOWLEDGE_WITNESS']['cases'])).replace('history.length,9','history.length,10')
    common=[f for f in parentdata()['ALLOWED_PATHS'] if f in b['ALLOWED_PATHS']]
    changed=[f for f in b['ALLOWED_PATHS'] if f in b['FIXTURE_SOURCE_HASHES']]
    s=change(s,'assert.deepEqual(changed.map(row=>row.path),[]);','assert.deepEqual(changed.map(row=>row.path),'+compact(changed)+');')
    s=replacegroup(s,r'^  \["apps/web/lib/catalog/management-knowledge.*$',lambda m:'  '+compact(common)+');')
    s=replacegroup(s,r'^( assert.deepEqual\(family.europeLocalPricingExceptions\(plan\),).*$',lambda m:m[1]+compact(pricingpaths(b))+');')
    s=replacegroup(s,r'^( assert.deepEqual\(child.JAPAN_NATIONAL_REVIEWED_FILES.filter\(.*?\)\),).*$',lambda m:m[1]+compact(chproj(b))+');')
    s=s.replace("identity live acceptance retains accepted143 drive, append, Back and timing checks without claiming an exact count","national acceptance refuses historical drive observations without a proven total")
    s=s.replace("assert.equal(japanDriveScalarCountLiveRuntime(plan.runtimeSha),false);","")
    s=s.replace('assert.ok(japanDrivePageFillEuropeLiveEvidencePassed(evidence(shared,drive),binding));','assert.equal(japanDrivePageFillEuropeLiveEvidencePassed(evidence(shared,drive),binding),false);')
    s=s.replace("assert not m.japan_drive_scalar_count_live(plan)","").replace("assert not getattr(m,'japan_drive_grouped_count_live',lambda p:False)(plan)","")
    s=s.replace('cases.map((_,index)=>index===0)','cases.map(()=>false)')
    return s.replace("required CI and release each replay","national CI and release each replay")
def generate(b,candidate,dest,live=None):
    files={}
    files[planfile]=json.dumps(candidate,indent=2,ensure_ascii=False)+'\n'
    files[base+'japan-national-binding.mjs']=bindjs(b)
    files[base+'japan-national-code-scope.mjs']=scope(b)
    files[base+'japan-national-runtime-evidence.mjs']=(here/'witness'/base/'japan-national-runtime-evidence.mjs').read_text()
    for n in ['build-release-image','catalog-brand-model-code-scope','check-photo-runtime-tests','code-controller','europe-code-family','europe-local-code-browser','europe-local-live','europe-prepare','europe-serving-continuity','georgia-cycle-entry','green-cycle-entry','japan-drive-code-browser','japan-drive-page-fill-code-family','japan-drive-page-fill-europe-code-browser','korea-prepare','management-preparation-runtime','parser-market-cycle','uae-prepare','japan-drive-live']:
        files[base+n+'.mjs']=dispatch2(n+'.mjs',script(n+'.mjs'))
    for n in ['korea','uae','europe','parser-market']:
        name=n+'-data-host.py'
        files[base+name]=datahost(b,name,script(name))
    files[base+'release-host.py']=host(b,script('release-host.py'))
    if live:
        for name in ['japan-drive-live.mjs','japan-drive-code-browser.mjs','release-host.py']:
            prior=files[base+name]
            files[base+name]=live(name,prior)
            need(prior!=files[base+name],'missing_acceptance:'+name)
    for n in ['verify-china-photo-code','catalog-next-china-photo-release']:
        f='.github/workflows/'+n+'.yml'
        files[f]=workflow((src/f).read_text())
    for n in ['europe-continuity','europe-model-search-continuity']:
        f='tests/catalog-next-'+n+'.test.mjs'
        s=(src/f).read_text()
        files[f]=duplicate(s,r"^import \{isCatalogIdentityProfile\} from .*\n").replace('systemPath:process.env.PATH,isCatalogIdentityProfile','systemPath:process.env.PATH,isJapanNationalProfile,isCatalogIdentityProfile')
    f='tests/catalog-next-japan-drive-live-city.test.mjs'
    files[f]=change((src/f).read_text(),
        " assert.equal(calls.filter(line=>line.includes('checkedJapanSharedLinksCardHref(')).length,3);",
        """ const cards=calls.filter(line=>line.includes('checkedJapanSharedLinksCardHref('));
 assert.equal(cards.filter(line=>!line.includes('national_tail_identity')).length,3);
 assert.equal(cards.filter(line=>line.includes('national_tail_identity')).length,1);""")
    files['tests/catalog-next-national-release.test.mjs']=nationaltests(b)
    files['tests/catalog-next-national-preparation.test.mjs']=swap((src/'tests/catalog-next-identity-preparation.test.mjs').read_text()).replace('an identity controller retains the knowledge producer','the national controller retains the chassis producer').replace('on the same identity image','on the same national image').replace('China checks out independent producer','Japan national rollout checks out independent producer')
    for name,s in files.items():
        need(not (src/name).exists() or (src/name).read_text()!=s or name.endswith('japan-drive-live.mjs'),'unchanged:'+name)
        p=dest/name
        p.parent.mkdir(parents=True,exist_ok=True)
        p.write_text(s)
        if name.endswith('.py'):compile(s,name,'exec')
        if name.endswith('.mjs'):subprocess.run(['node','--check',str(p)],check=True)
        if name.endswith('.yml'):
            import yaml
            yaml.safe_load(s)
    name='.github/workflows/verify-japan-national-controller.yml'
    ci=here/'review'/name
    ci.parent.mkdir(parents=True,exist_ok=True)
    ci.write_text(controllerwf((here/'base'/name.replace('japan-national','chassis')).read_text()))
    print('Generated',len(files),'controller files under',dest)
def main():
    import argparse
    cmd=argparse.ArgumentParser(description=__doc__)
    cmd.add_argument('evidence',type=Path)
    cmd.add_argument('report',type=Path)
    cmd.add_argument('adapter',nargs='?',default='/tmp/avbrowser/bindings.py')
    cmd.add_argument('--daily',type=Path,help='Accepted China daily artifact, required for the new producer')
    args=cmd.parse_args()
    prior=load(src/planfile)
    candidate,rows,witness=evidence(args.evidence,prior)
    receipt=accepted(args.report,prior)
    old=parentdata()['PARENT_ACCEPTANCE']
    origin=None
    if args.daily:
        import producer
        origin=producer.receipt(args.daily)
        ref=origin['reference']
        report=load(args.report)
        need(receipt['acceptedGenerationId']==ref['generationId'] and all(report[k]==ref[k]
                for k in ['generationManifestSha256','sourceCursor','sourceObservedAt']),'daily_and_parent_mismatch')
    else:
        need(all(receipt[k]==old[k] for k in ['generationManifestSha256','acceptedGenerationId']),
            'changed_generation_requires_daily_artifact')
    b=bind(prior,candidate,rows,witness,receipt)
    spec=importlib.util.spec_from_file_location('browser',args.adapter)
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
    out=here/'out'
    need(not out.exists(),'existing_output_requires_review')
    with tempfile.TemporaryDirectory(prefix='pending-',dir=here) as tmp:
        staged=Path(tmp)/'controller'
        generate(b,candidate,staged,mod.transform)
        if origin:
            producer.patch(origin,staged,staged)
            subprocess.run(['node','--test','tests/catalog-next-reviewed-generation.test.mjs'],cwd=staged,check=True)
        staged.rename(out)
    print('Final offline controller files:',sum(1 for p in out.rglob('*') if p.is_file()),'at',out)
if __name__=='__main__':main()

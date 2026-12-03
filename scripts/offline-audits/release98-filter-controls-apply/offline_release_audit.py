#!/usr/bin/env python3
"""Read-only independent release98 auditor. No production or supplier requests.

The lost historical auditor is not reconstructed byte for byte. This new auditor
checks native run/job/log/artifact provenance, exact Git source, all 17 frozen
policies, actual fixture bytes and PNG decoding, image/source/pricing binding,
nonce/oracle/generation cross-binding, the original MINI + N BOX + FIT sequence,
and exported retention/cleanup/lease evidence. The additional filter artifact
requires its own independent source/report/PNG proof. Private authority is not exported.
"""
import argparse,base64,copy,datetime,hashlib,io,json,os,pathlib,re,stat,subprocess,sys,tempfile,zipfile
from PIL import Image
import filter_fixture_audit as filter_audit
import controls_fixture_audit as controls_audit
import criteria_binding

BASE=pathlib.Path(__file__).resolve().parent
CONTROLLER='84b41cb08dad0879a845fb5ec928c9180125c8fd'
CI_BINDING=json.loads((BASE/'ci-binding.json').read_bytes()) if (BASE/'ci-binding.json').is_file() else {}
CI_RUN=CI_BINDING.get('runId')
CI_NUMBER=CI_BINDING.get('runNumber')
BINDING=json.loads((BASE/'release98-binding.json').read_bytes())
MARKER=BINDING.get('markerSha')
MARKER_TREE=BINDING.get('markerTree')
RUNTIME='e0d734068d3a9f9a4226f37274ad9b559e5f0d64'
RUNTIME_TREE='105a853720cf186816b3a8704401cbd1390734a2'
RETAINED='7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622'
RETAINED_IMAGE='sha256:214db439c58f4dd7b7ac649c408fad142adbaa23c5f2293c8f05ec0205c31227'
RUN=BINDING.get('runId')
CALC='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'
EXPECTED_GENERATION=BINDING.get('generation')
FROZEN_MANIFEST_SHA='bc080981ab70e291afe29a594b580ad911354ec2f779256e99dfcad558eedb59'
JS_SHA='9f0e7f7077d8afe0a301199480a6b1c87befdc36d98852f8949c3563445ee48b'
NATIVE_BASELINE_SHA=BINDING.get('nativeBaselineSha256')
FROZEN_SOURCE=BASE/'frozen-source'
CORE_FILES={'offline_release_audit.py','audit-evidence.mjs','frozen-source-manifest.json','recover_sources.py',
 'finalize_invocation.py','verify_required_ci.py','verify_ci_fixture.mjs','native-baseline-template.json',
 'test-audit-evidence.mjs','test_offline_release_audit.py','test_criteria_and_controls.py','README.md',
 'filter_fixture_audit.py','test_filter_fixture_audit.py','controls_fixture_audit.py',
 'criteria_binding.py','bind_ci_invocation.py','prepare_release_invocation.py'}
class Rejected(Exception):pass
def need(x,code):
 if not x:raise Rejected(code)
def digest(b):return hashlib.sha256(b).hexdigest()
def raw(p):return pathlib.Path(p).read_bytes()
def js(p):return json.loads(raw(p))
def stamp(x):
 need(isinstance(x,str),'timestamp_type')
 try:return datetime.datetime.fromisoformat(x.replace('Z','+00:00')).timestamp()
 except ValueError:raise Rejected('timestamp_parse')
def integer(x):return type(x) is int and x>=0
def sha(x):return isinstance(x,str) and re.fullmatch('[a-f0-9]{64}',x) is not None
def git(repo,*args):
 p=subprocess.run(['git','--no-optional-locks','--no-replace-objects','-c','core.fsmonitor=false','-C',str(repo),*args],stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=45)
 need(p.returncode==0,'git_read_failed');return p.stdout
def freeze_check():
 mraw=raw(BASE/'frozen-source-manifest.json');need(digest(mraw)==FROZEN_MANIFEST_SHA,'frozen_manifest_changed')
 m=json.loads(mraw);need(m['sourceSha']==CONTROLLER,'frozen_source_identity')
 for p,h in m['files'].items():
  f=FROZEN_SOURCE/p;need(f.is_file() and not f.is_symlink() and digest(raw(f))==h,'frozen_source_file_changed')
 need(digest(raw(BASE/'audit-evidence.mjs'))==JS_SHA,'frozen_auditor_changed')
 return len(m['files'])
def validate_final_freeze(expected_hash):
 need(BINDING.get('ready') is True,'invocation_unbound')
 need(set(BINDING)=={'version','kind','ready','controllerSha','runtimeSha','runNumber','attempt','markerSha','markerTree','runId','nativeBaselineSha256','generation','frozenBeforeEvaluatingOutcome'},'binding_keys')
 need(BINDING['version']==1 and BINDING['kind']=='release98-invocation-binding-v1' and BINDING['controllerSha']==CONTROLLER
  and BINDING['runtimeSha']==RUNTIME and BINDING['runNumber']==98 and BINDING['attempt']==1
  and BINDING['frozenBeforeEvaluatingOutcome'] is True,'binding_identity')
 need(all(isinstance(x,str) and re.fullmatch('[a-f0-9]{40}',x) for x in [MARKER,MARKER_TREE]) and type(RUN) is int and RUN>0,'binding_native_identity')
 need(sha(NATIVE_BASELINE_SHA) and digest(raw(BASE/'frozen-native-baseline.json'))==NATIVE_BASELINE_SHA,'frozen_native_baseline_changed')
 g=EXPECTED_GENERATION
 need(isinstance(g,dict) and set(g)=={'generationId','generationManifestSha256','sourceObservedAt','sourceCursor'}
  and re.fullmatch('gen_china_[1-9][0-9]*_[1-9][0-9]*',g['generationId']) is not None and sha(g['generationManifestSha256'])
  and integer(g['sourceCursor']),'generation_binding');stamp(g['sourceObservedAt'])
 native=js(BASE/'frozen-native-baseline.json');ci=native['requiredCi'];counts=ci['controllerTests']
 need(type(CI_RUN) is int and CI_RUN>0 and type(CI_NUMBER) is int and CI_NUMBER>194,'ci_binding_prepared')
 need(native['controllerSha']==CONTROLLER and ci['runId']==CI_RUN and ci['headSha']==CONTROLLER and ci['conclusion']=='success','ci_binding')
 stamp(ci['completedAt'])
 need(set(counts)=={'tests','pass','fail','cancelled','skipped','todo'} and all(integer(x) for x in counts.values())
  and counts['fail']==counts['cancelled']==counts['todo']==0 and counts['tests']==counts['pass']+counts['skipped'],'ci_test_counts')
 need(sha(expected_hash),'final_freeze_hash_required')
 frozen_raw=raw(BASE/'FREEZE.json');need(digest(frozen_raw)==expected_hash,'final_freeze_changed');f=json.loads(frozen_raw)
 need(f['version']==1 and f['kind']=='release98-auditor-freeze-v1' and f['ready'] is True and f['frozenBeforeEvaluatingOutcome'] is True
  and f['controllerSha']==CONTROLLER and f['runtimeSha']==RUNTIME and f['markerSha']==MARKER and f['markerTree']==MARKER_TREE
  and f['runId']==RUN and f['runNumber']==98 and f['attempt']==1,'final_freeze_identity')
 mandatory={'offline_release_audit.py','audit-evidence.mjs','frozen-source-manifest.json','frozen-native-baseline.json','release98-binding.json',
  'PREPARED.json','native-baseline-template.json','required-ci-proof.json'}
 need(mandatory<=set(f['files']),'final_freeze_files')
 for name,h in f['files'].items():
  need(isinstance(name,str) and pathlib.PurePosixPath(name).name==name and sha(h),'final_freeze_path')
  need(digest(raw(BASE/name))==h,'final_frozen_file_changed')
 need(sha(f['preparedCoreSha256']) and digest(raw(BASE/'PREPARED.json'))==f['preparedCoreSha256'],'prepared_core_changed')
 prepared=js(BASE/'PREPARED.json')
 need(prepared['controllerSha']==CONTROLLER and prepared['runtimeSha']==RUNTIME and prepared['readyForInvocationBinding'] is True,'prepared_core_identity')
 need(CORE_FILES|{'CRITERIA.json','ci-binding.json','required-ci-proof.json'}<=set(prepared['files']),'prepared_core_files')
 criteria,initial_ci=criteria_binding.validate_ci_binding(BASE,prepared['criteriaSha256'],prepared['ciBindingSha256'],CORE_FILES)
 need(initial_ci['runId']==CI_RUN and initial_ci['runNumber']==CI_NUMBER,'final_ci_invocation_binding')
 ci_proof=js(BASE/'required-ci-proof.json')
 need(ci_proof['criteriaSha256']==prepared['criteriaSha256'] and ci_proof['ciBindingSha256']==prepared['ciBindingSha256'],'final_ci_criteria_binding')
 for name,h in prepared['files'].items():
  need(name in f['files'] and h==f['files'][name],'prepared_core_not_preserved')
 initial=native['initialNativeRun']
 need(initial['id']==RUN and initial['run_number']==98 and initial['run_attempt']==1 and initial['head_sha']==MARKER
  and initial['head_branch']=='main' and initial['event']=='push' and initial['conclusion'] is None
  and initial['status'] in ['queued','in_progress','requested','pending','waiting'],'initial_native_binding')
 need(stamp(prepared['preparedAt'])<stamp(initial['created_at'])<=stamp(initial['updated_at'])<=stamp(f['frozenAt']),'initial_native_freeze_time')
 need(native['release98ExpectedStepSequence']==js(BASE/'native-baseline-template.json')['release98ExpectedStepSequence'],'prepared_step_sequence')
 need(digest(raw(BASE/'required-ci-proof.json'))==ci['proofSha256'],'ci_proof_changed')
 return f
def source_check(repo,require_marker=True):
 plan=js(FROZEN_SOURCE/'.github/operations/catalog-next/china-code-serving-plan.json')
 need(plan['runtimeSha']==RUNTIME and plan['runtimeTree']==RUNTIME_TREE and plan['retainedRuntime']==RETAINED,'plan_identity')
 header=git(repo,'cat-file','commit',RUNTIME).split(b'\n\n',1)[0].decode().splitlines()
 need([x for x in header if x.startswith('parent ')]==['parent '+RETAINED],'runtime_sole_parent')
 need(git(repo,'rev-parse',RUNTIME+'^{tree}').decode().strip()==RUNTIME_TREE,'runtime_tree')
 changed=sorted(x for x in git(repo,'diff','--no-ext-diff','--no-textconv','--no-renames','--name-only','-z',RETAINED,RUNTIME).decode().split('\0') if x)
 need(changed==sorted(plan['runtimeFiles']) and len(changed)==8,'runtime_paths')
 diff=git(repo,'diff','--binary','--full-index','--no-ext-diff','--no-renames',RETAINED,RUNTIME)
 need(digest(diff)==plan['runtimeDiffSha256'],'runtime_diff_hash')
 prep_raw=git(repo,'show',CONTROLLER+':docs/operations/catalog-filter-controls-20261203/model-apply-source-preparation.json')
 need(digest(prep_raw)=='534e8fef1011d55809d79b0c152e9a9b3015f02eff1545a06112992058625df7','source_preparation_bytes')
 prep=json.loads(prep_raw)
 need(prep['runtimeSha']==RUNTIME and prep['parentSha']==RETAINED and prep['treeSha']==RUNTIME_TREE
  and prep['runtimeDiffSha256']==plan['runtimeDiffSha256'],'source_preparation_identity')
 need(len(prep['files'])==8 and sorted(row['path'] for row in prep['files'])==changed,'source_preparation_scope')
 for row in prep['files']:
  for side,ref in [('before',RETAINED),('after',RUNTIME)]:
   entry=git(repo,'ls-tree','-z',ref,'--',':(literal)'+row['path']).decode()
   if row[side+'Sha256'] is None:need(entry=='','source_absence')
   else:
    need(entry.startswith(row[side+'Mode']+' blob ') and entry.endswith('\t'+row['path']+'\0') and entry.count('\0')==1,'source_mode')
    need(digest(git(repo,'show',ref+':'+row['path']))==row[side+'Sha256'],'source_blob')
 pricing_diff=git(repo,'diff','--binary','--full-index','--no-ext-diff','--no-renames',plan['pricingRuntimeSha'],RUNTIME)
 need(digest(pricing_diff)==plan['pricingToServingDiffSha256'],'pricing_diff')
 pricing_paths=sorted(x for x in git(repo,'diff','--no-ext-diff','--no-textconv','--no-renames','--name-only','-z',plan['pricingRuntimeSha'],RUNTIME).decode().split('\0') if x)
 need(pricing_paths==sorted(plan['pricingToServingFiles']) and len(pricing_paths)==359,'pricing_paths')
 filter_audit.verify_runtime_sources(repo)
 controls_audit.verify_runtime_sources(repo)
 if not require_marker:return plan
 # Native API commit + compare + marker are captured before outcome evaluation.
 review=js(BASE/'frozen-native-baseline.json')['markerNativeReview']
 commit,compare,marker=review['commit'],review['compare'],review['marker']
 need(review['passed'] is True and commit['sha']==MARKER and commit['tree']['sha']==MARKER_TREE
  and [x['sha'] for x in commit['parents']]==[CONTROLLER],'native_marker_parent')
 need(len(compare['files'])==1 and compare['files'][0]['filename']=='.github/market-runs/catalog-next-china-photo-release.json'
  and compare['files'][0]['status']=='modified','native_marker_diff')
 need(compare['baseSha']==CONTROLLER and compare['headSha']==MARKER and compare['totalCommits']==1,'native_marker_compare')
 need(marker=={'version':1,'operation':'activate-china-photo-code','approvedSourceSha':CONTROLLER},'native_marker_json')
 return plan
def native_check(run,jobs,artifacts):
 need(run['id']==RUN and run['run_number']==98 and run['run_attempt']==1 and run['head_sha']==MARKER
  and run['head_branch']=='main' and run['event']=='push' and run['status']=='completed' and run['conclusion']=='success'
  and run['path']=='.github/workflows/catalog-next-china-photo-release.yml','native_run')
 need(run['repository']['id']==1289722938 and run['repository']['full_name']=='jeep-jim/AvtoCena','native_repository')
 need(jobs.get('total_count',len(jobs['jobs']))==1 and len(jobs['jobs'])==1,'native_job_count')
 job=jobs['jobs'][0]
 need(job['run_id']==RUN and job['head_sha']==MARKER and job['run_attempt']==1 and job['name']=='release'
  and job['status']=='completed' and job['conclusion']=='success','native_job')
 baseline=js(BASE/'frozen-native-baseline.json')['release98ExpectedStepSequence']
 expected=[(x['name'],x['conclusion']) for x in baseline]
 observed=[(x['name'],x['conclusion']) for x in job['steps']]
 need(observed==expected,'native_step_sequence')
 need(stamp(run['created_at'])<=stamp(job['started_at'])<=stamp(job['completed_at']),'native_time')
 need(stamp(js(BASE/'frozen-native-baseline.json')['requiredCi']['completedAt'])<stamp(run['created_at']),'ci_precedes_release')
 for a in artifacts['artifacts']:
  if a['name'] in ['china-photo-code-release-result','selection-social-preview-fixtures',filter_audit.ARTIFACT_NAME,controls_audit.ARTIFACT_NAME]:
   w=a['workflow_run']
   need(w['id']==RUN and w['head_sha']==MARKER and w['head_branch']=='main' and w['repository_id']==1289722938
    and w['head_repository_id']==1289722938 and a['expired'] is False,'artifact_native_binding')
 return job
def artifact(artifacts,name):
 values=[x for x in artifacts['artifacts'] if x['name']==name]
 need(len(values)==1,'artifact_unique');return values[0]
def unpack_checked(zippath,meta,dest):
 b=raw(zippath)
 need(len(b)==meta['size_in_bytes'] and meta['digest']=='sha256:'+digest(b),'artifact_bytes')
 with zipfile.ZipFile(io.BytesIO(b)) as z:
  infos=z.infolist();need(0<len(infos)<=300 and len({x.filename for x in infos})==len(infos),'zip_entries')
  need(sum(x.file_size for x in infos)<=256*1024*1024 and z.testzip() is None,'zip_crc_size')
  for x in infos:
   p=pathlib.PurePosixPath(x.filename);mode=x.external_attr>>16
   need(not x.is_dir() and not p.is_absolute() and all(y not in ['','..','.'] for y in p.parts)
    and '\\' not in x.filename and not stat.S_ISLNK(mode),'zip_path')
   need(x.file_size<=32*1024*1024,'zip_file_size')
   out=dest/p;out.parent.mkdir(parents=True,exist_ok=True);out.write_bytes(z.read(x))
 return {'id':meta['id'],'sha256':digest(b),'bytes':len(b),'files':len(infos)}
def find_json(root,name):
 found=list(root.rglob(name));need(len(found)==1,'report_unique_'+name);return found[0],js(found[0])
def directory_independent(r,kind,scope,runtime,nonce_hash,oracle,manifest,start,end,require_gs6=False):
 keys={'version','kind','codeScope','runtimeSha','nonceSha256','oracleSha256','generationManifestSha256','startedAt','finishedAt','passed','readOnly','responseSubstitution','productionMutations','directSupplierApiRequests','publicRequests','redirectResponses','checks'}
 need(set(r)==keys and r['version']==1 and r['kind']==kind and r['codeScope']=='catalog-japan-stability-v1','py_directory_schema')
 need(r['runtimeSha']==runtime and r['nonceSha256']==nonce_hash and r['oracleSha256']==oracle
  and r['generationManifestSha256']==manifest,'py_directory_binding')
 need(r['passed'] is True and r['readOnly'] is True and r['responseSubstitution'] is False
  and r['productionMutations']==0 and r['directSupplierApiRequests']==0 and r['publicRequests']==4 and r['redirectResponses']==0,'py_directory_boundaries')
 a,b=stamp(r['startedAt']),stamp(r['finishedAt'])
 need(start<=a<=b<=end and b-a<=125,'py_directory_time')
 c=r['checks'];need(set(c)=={'scope','health','directory','warmMatches'} and c['scope']==scope and c['warmMatches'] is True,'py_directory_checks')
 need(len(c['health'])==2 and len(c['directory'])==2,'py_directory_reads')
 for index,h in enumerate(c['health']):
  need(set(h)=={'phase','status','releaseSha','calculationVersion','capturedAt','bodySha256'}
   and h['phase']==['before','after'][index] and h['status']==200 and h['releaseSha']==runtime and h['calculationVersion']==CALC
   and sha(h['bodySha256']),'py_directory_health')
 for index,d in enumerate(c['directory']):
  dk={'phase','status','bodySha256','responseBytes','codesCount','codesSha256','observedAt','capturedAt','stale','complete'}
  if require_gs6:dk.add('requiredCodePresent')
  need(set(d)==dk and d['phase']==['first','warm'][index] and d['status']==200 and sha(d['bodySha256']) and sha(d['codesSha256'])
   and integer(d['responseBytes']) and 0<d['responseBytes']<=262144 and integer(d['codesCount']) and 0<d['codesCount']<=5000
   and d['stale'] is False and d['complete'] is True,'py_directory_row')
  need(0<=stamp(d['capturedAt'])-stamp(d['observedAt'])<1800 and 0<=b-stamp(d['observedAt'])<1800,'py_directory_freshness')
  if require_gs6:need(d['requiredCodePresent'] is True,'py_fit_gs6')
 first,warm=c['directory'];need(all(first[k]==warm[k] for k in ['codesCount','codesSha256','observedAt']),'py_directory_warm')
 order=[a,stamp(c['health'][0]['capturedAt']),stamp(first['capturedAt']),stamp(warm['capturedAt']),stamp(c['health'][1]['capturedAt']),b]
 need(order==sorted(order),'py_directory_order')
def independent_reports(aggregate,job):
 _,c=find_json(aggregate,'catalog-next-china-photo-release-report.json')
 _,m=find_json(aggregate,'catalog-next-japan-mini-related-count-live.json')
 _,n=find_json(aggregate,'catalog-next-selection-usability-live.json')
 _,f=find_json(aggregate,'catalog-next-japan-chassis-reliability-live.json')
 start,end=stamp(job['started_at']),stamp(job['completed_at'])
 need(re.fullmatch('[a-f0-9]{32}',m['nonce']) is not None,'py_nonce')
 nh=digest(m['nonce'].encode());oracle=m['oracleSha256'];manifest=c['generationManifestSha256'];runtime=c['runtimeSha']
 need(sha(oracle) and sha(manifest),'py_hashes')
 need(c['serverTiming']['nonce']==m['nonce'] and c['serverTiming']['release']==runtime==m['release'],'py_timing_binding')
 need(m['generationManifestSha256']==manifest and len(m['checks']['cases'])==2,'py_mini_binding')
 for idx,row in enumerate(m['checks']['cases']):
  need(row['viewport']=={'width':[390,1440][idx],'height':850} and row['title']=='MINI' and row['documentStatus']==200
   and row['pathPreserved'] is True and row['passed'] is True,'py_mini_case')
  api,dom=row['api'],row['dom'];summary=api['sourceCountSummary']
  need(integer(summary['total']) and integer(api['stockTotal']),'py_mini_count_types')
  total=summary['total']+api['stockTotal']
  need(dom['displayTotal']==total and dom['sourceTotal']==summary['total'] and dom['stockTotal']==api['stockTotal']
   and dom['exactCount'] is None and dom['numericOnly'] is True and dom['previewMatchesApi'] is True
   and dom['previewIdsSha256']==api['previewIdsSha256'],'py_mini_count_math')
  need(re.sub(r'\s','',dom['countLabel'])==str(total),'py_mini_numeric_label')
 directory_independent(n,'selection-usability-live-v1','japan-honda-n-box-chassis',runtime,nh,oracle,manifest,start,end)
 directory_independent(f,'japan-chassis-reliability-live-v1','japan-honda-fit-chassis',runtime,nh,oracle,manifest,start,end,True)
 need(start<=stamp(m['checkedAt'])<=stamp(n['startedAt'])<=stamp(n['finishedAt'])<=stamp(f['startedAt'])<=stamp(f['finishedAt'])<=stamp(c['finishedAt'])<=end,'py_live_order')
 return {'passed':True,'independentMiniArithmetic':True,'independentFourReadDirectories':True,'independentOrdering':True,'nonceSha256':nh},c
def native_log_check(logpath,cycle):
 text=raw(logpath).decode('utf-8');clean=re.sub(r'\x1b\[[0-9;]*[A-Za-z]','',text)
 rows=[]
 for line in clean.splitlines():
  line=re.sub(r'^\d{4}-\d\d-\d\dT\S+Z\s+','',line)
  if not line.startswith('{'):continue
  try:j=json.loads(line)
  except ValueError:continue
  if isinstance(j,dict) and j.get('kind')=='china-code-cycle-v1':rows.append(j)
 need(rows and all(j==cycle for j in rows),'native_log_cycle_binding')
 counts=js(BASE/'frozen-native-baseline.json')['requiredCi']['controllerTests']
 stripped='\n'.join(re.sub(r'^\d{4}-\d\d-\d\dT\S+Z\s+','',line) for line in clean.splitlines())
 pattern=r'^ℹ tests '+str(counts['tests'])+r'\nℹ suites \d+\n'+r'\n'.join('ℹ '+key+' '+str(counts[key]) for key in ['pass','fail','cancelled','skipped','todo'])+'$'
 need(re.search(pattern,stripped,re.M) is not None,'release_controller_tests')
 need(RUNTIME in clean,'release_log_runtime')
 return {'sha256':digest(raw(logpath)),'cycleCopies':len(rows),'controllerTests':counts['tests'],'controllerPass':counts['pass'],'controllerSkipped':counts['skipped']}
def decode_pngs(root):
 imgs=list(root.rglob('*.png'));need(len(imgs)==77,'png_count')
 for p in imgs:
  with Image.open(p) as im:need(im.format=='PNG','png_format');im.verify()
  with Image.open(p) as im:im.load();need(im.width>0 and im.height>0,'png_dimensions')
 return len(imgs)
def main():
 parser=argparse.ArgumentParser()
 parser.add_argument('--repo',required=True)
 parser.add_argument('--preflight',action='store_true')
 parser.add_argument('--source-preflight',action='store_true')
 parser.add_argument('--freeze-sha256')
 for k in ['run','jobs','artifacts','log','aggregate-zip','fixtures-zip','filter-fixtures-zip','controls-fixtures-zip','output']:parser.add_argument('--'+k)
 a=parser.parse_args();frozen=freeze_check()
 if a.source_preflight:
  source_check(a.repo,require_marker=False)
  print(json.dumps({'passed':True,'kind':'release98-source-preflight-v1','controller':CONTROLLER,'runtime':RUNTIME,'sourceFiles':8,'frozenFiles':frozen,'invocationBound':False}));return
 frozen_identity=validate_final_freeze(a.freeze_sha256);plan=source_check(a.repo)
 if a.preflight:
  print(json.dumps({'passed':True,'kind':'release98-bound-source-preflight-v1','controller':CONTROLLER,'marker':MARKER,'runtime':RUNTIME,'sourceFiles':8,'frozenFiles':frozen}));return
 need(all(getattr(a,k.replace('-','_')) for k in ['run','jobs','artifacts','log','aggregate-zip','fixtures-zip','filter-fixtures-zip','controls-fixtures-zip','output']),'required_inputs')
 run,jobs,artifacts=js(a.run),js(a.jobs),js(a.artifacts);job=native_check(run,jobs,artifacts)
 need(stamp(frozen_identity['frozenAt'])<stamp(job['completed_at']),'freeze_after_outcome')
 with tempfile.TemporaryDirectory(prefix='release98-offline-audit-') as temp:
  t=pathlib.Path(temp);agg=t/'aggregate';fix=t/'fixtures';filter_root=t/'filter-fixtures';controls_root=t/'controls-fixtures'
  agg_meta=unpack_checked(a.aggregate_zip,artifact(artifacts,'china-photo-code-release-result'),agg)
  fixture_meta=unpack_checked(a.fixtures_zip,artifact(artifacts,'selection-social-preview-fixtures'),fix)
  need(fixture_meta['files']==90,'fixture_file_count');pngs=decode_pngs(fix)
  filter_meta=unpack_checked(a.filter_fixtures_zip,artifact(artifacts,filter_audit.ARTIFACT_NAME),filter_root)
  need(filter_meta['files']==5,'filter_fixture_file_count')
  filter_proof=filter_audit.verify_filter_fixture(filter_root)
  controls_meta=unpack_checked(a.controls_fixtures_zip,artifact(artifacts,controls_audit.ARTIFACT_NAME),controls_root)
  need(controls_meta['files']==5,'controls_fixture_file_count')
  controls_proof=controls_audit.verify_controls_fixture(controls_root)
  independent,cycle=independent_reports(agg,job);logmeta=native_log_check(a.log,cycle)
  inp={'plan':plan,'generation':EXPECTED_GENERATION,'retainedImage':RETAINED_IMAGE,'startedAt':job['started_at'],'completedAt':job['completed_at'],
   'aggregateRoot':str(agg),'fixtureRoot':str(fix),'fixtureRuntimeRoot':str(fix/('china-serving-runtime-'+RUNTIME))}
  inp_file=t/'input.json';inp_file.write_text(json.dumps(inp))
  p=subprocess.run(['node',str(BASE/'audit-evidence.mjs'),str(inp_file)],stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=60)
  need(p.returncode==0,'pure_validator_rejected')
  try:evidence=json.loads(p.stdout)
  except ValueError:raise Rejected('pure_validator_output')
  need(evidence.get('passed') is True,'evidence_failed')
  result={'version':1,'kind':'catalog-filter-controls-release98-audit-v1','passed':True,'historicalAuditorRecovered':False,
   'frozenSource':CONTROLLER,'frozenSourceManifestSha256':FROZEN_MANIFEST_SHA,'pureAuditorSha256':JS_SHA,
   'pythonAuditorSha256':digest(raw(__file__)),'frozenNativeBaselineSha256':NATIVE_BASELINE_SHA,'finalFreezeSha256':a.freeze_sha256,
   'runId':RUN,'runNumber':98,'attempt':1,'jobId':job['id'],'markerSha':MARKER,'markerTree':MARKER_TREE,
   'controllerSha':CONTROLLER,'runtimeSha':RUNTIME,'runtimeTree':RUNTIME_TREE,'nativeConclusion':'success',
   'actualAggregate':agg_meta,'actualFixture':fixture_meta,'fullyDecodedPngs':pngs,'nativeLog':logmeta,
   'actualFilterFixture':filter_meta,'filterFixture':filter_proof,
   'actualControlsFixture':controls_meta,'controlsFixture':controls_proof,'totalFullyDecodedPngs':pngs+filter_proof['fullyDecodedPngs']+controls_proof['fullyDecodedPngs'],
   'independentPython':independent,'evidence':evidence,'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
   'limits':evidence['limits']}
  out=pathlib.Path(a.output);need(not out.exists(),'output_already_exists');out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
  print(json.dumps({'passed':True,'runId':RUN,'output':str(out),'sha256':digest(raw(out))}))
if __name__=='__main__':
 try:main()
 except Rejected as e:print(json.dumps({'passed':False,'errorCode':str(e)}));sys.exit(1)
 except (filter_audit.FilterRejected,controls_audit.ControlsRejected,criteria_binding.CriteriaRejected) as e:print(json.dumps({'passed':False,'errorCode':str(e)}));sys.exit(1)
 except Exception as e:print(json.dumps({'passed':False,'errorCode':'audit_exception','type':type(e).__name__}));sys.exit(1)


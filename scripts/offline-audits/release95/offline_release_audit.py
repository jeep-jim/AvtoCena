#!/usr/bin/env python3
"""Read-only recovered release95 auditor. No production or supplier requests.

The lost historical auditor is not reconstructed byte for byte. This new auditor
checks native run/job/log/artifact provenance, exact Git source, all 17 frozen
policies, actual fixture bytes and PNG decoding, image/source/pricing binding,
nonce/oracle/generation cross-binding, the original MINI + N BOX + FIT sequence,
and exported retention/cleanup/lease evidence. Private authority is not exported.
"""
import argparse,base64,copy,datetime,hashlib,io,json,os,pathlib,re,stat,subprocess,sys,tempfile,zipfile
from PIL import Image

BASE=pathlib.Path(__file__).resolve().parent
CONTROLLER='0ed5fa0f807aa1771dcc11b4950768dcd724a0fc'
MARKER='6170870d5fe27c80b60416a4bfbc149fe0248811'
MARKER_TREE='3bdbddfb18845d486716bcfea636db0a7d17d463'
RUNTIME='9171d1b33d5ba543c2ee81b9bd83761a0ef9649a'
RUNTIME_TREE='2ff28e4af54110e2ade95b939e9ca18db2ffedd0'
RETAINED='1b7b6e655026b840f0ed9e1947c60bfd8218c9b4'
RETAINED_IMAGE='sha256:b3b80497bfeae86ee3bae64416121e3dbda4463336b7af0164fa2160cdce57bf'
RUN=47027276596
CALC='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'
EXPECTED_GENERATION={'generationId':'gen_china_46910850542_1','generationManifestSha256':'74cee5d0744e21417c312a54a1383dbe0486e99d567ff98698bc789c51d72fa6','sourceObservedAt':'2026-12-02T16:25:40.464Z','sourceCursor':13502909}
FROZEN_MANIFEST_SHA='94c881743aa6acae7cfd408624c7498a355f68a3ce7705498d761199f8960bd3'
JS_SHA='fbd690f1f1e0735e8dd9fc2165fdf3e9f5ae9694431a9fe6474b9dbf462144c1'
NATIVE_BASELINE_SHA='6b6b59d1f02e22feaa496de6ab71daa02bfdcd87e2eab3d67ac3310556683918'
FROZEN_SOURCE=BASE/'frozen-source'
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
 need(digest(raw(BASE/'frozen-native-baseline.json'))==NATIVE_BASELINE_SHA,'frozen_native_baseline_changed')
 return len(m['files'])
def source_check(repo):
 plan=js(FROZEN_SOURCE/'.github/operations/catalog-next/china-code-serving-plan.json')
 need(plan['runtimeSha']==RUNTIME and plan['runtimeTree']==RUNTIME_TREE and plan['retainedRuntime']==RETAINED,'plan_identity')
 header=git(repo,'cat-file','commit',RUNTIME).split(b'\n\n',1)[0].decode().splitlines()
 need([x for x in header if x.startswith('parent ')]==['parent '+RETAINED],'runtime_sole_parent')
 need(git(repo,'rev-parse',RUNTIME+'^{tree}').decode().strip()==RUNTIME_TREE,'runtime_tree')
 changed=sorted(x for x in git(repo,'diff','--no-ext-diff','--no-textconv','--no-renames','--name-only','-z',RETAINED,RUNTIME).decode().split('\0') if x)
 need(changed==sorted(plan['runtimeFiles']) and len(changed)==7,'runtime_paths')
 diff=git(repo,'diff','--binary','--full-index','--no-ext-diff','--no-renames',RETAINED,RUNTIME)
 need(digest(diff)==plan['runtimeDiffSha256'],'runtime_diff_hash')
 prep=json.loads(git(repo,'show',CONTROLLER+':docs/operations/2026-12-02-japan-chassis-public-dto.json'))
 for row in prep['nativeSource']['files']:
  for side,ref in [('before',RETAINED),('after',RUNTIME)]:
   entry=git(repo,'ls-tree','-z',ref,'--',':(literal)'+row['path']).decode()
   if row[side+'Sha256'] is None:need(entry=='','source_absence')
   else:
    need(entry.startswith(row[side+'Mode']+' blob ') and entry.endswith('\t'+row['path']+'\0') and entry.count('\0')==1,'source_mode')
    need(digest(git(repo,'show',ref+':'+row['path']))==row[side+'Sha256'],'source_blob')
 pricing_diff=git(repo,'diff','--binary','--full-index','--no-ext-diff','--no-renames',plan['pricingRuntimeSha'],RUNTIME)
 need(digest(pricing_diff)==plan['pricingToServingDiffSha256'],'pricing_diff')
 pricing_paths=sorted(x for x in git(repo,'diff','--no-ext-diff','--no-textconv','--no-renames','--name-only','-z',plan['pricingRuntimeSha'],RUNTIME).decode().split('\0') if x)
 need(pricing_paths==sorted(plan['pricingToServingFiles']),'pricing_paths')
 # Native API commit + compare + marker were independently captured before push.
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
 need(run['id']==RUN and run['run_number']==95 and run['run_attempt']==1 and run['head_sha']==MARKER
  and run['head_branch']=='main' and run['event']=='push' and run['status']=='completed' and run['conclusion']=='success'
  and run['path']=='.github/workflows/catalog-next-china-photo-release.yml','native_run')
 need(run['repository']['id']==1289722938 and run['repository']['full_name']=='jeep-jim/AvtoCena','native_repository')
 need(jobs.get('total_count',len(jobs['jobs']))==1 and len(jobs['jobs'])==1,'native_job_count')
 job=jobs['jobs'][0]
 need(job['run_id']==RUN and job['head_sha']==MARKER and job['run_attempt']==1 and job['name']=='release'
  and job['status']=='completed' and job['conclusion']=='success','native_job')
 baseline=js(BASE/'frozen-native-baseline.json')['release94Job']['stepSequence']
 expected=[(x['name'],x['conclusion']) for x in baseline]
 observed=[(x['name'],x['conclusion']) for x in job['steps']]
 need(observed==expected,'native_step_sequence')
 need(stamp(run['created_at'])<=stamp(job['started_at'])<=stamp(job['completed_at']),'native_time')
 need(stamp(js(BASE/'frozen-native-baseline.json')['ci190']['completedAt'])<stamp(run['created_at']),'ci_precedes_release')
 for a in artifacts['artifacts']:
  if a['name'] in ['china-photo-code-release-result','selection-social-preview-fixtures']:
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
 need('ℹ tests 3024' in clean and 'ℹ pass 2993' in clean and 'ℹ fail 0' in clean and 'ℹ skipped 31' in clean,'release_controller_tests')
 need(RUNTIME in clean,'release_log_runtime')
 return {'sha256':digest(raw(logpath)),'cycleCopies':len(rows),'controllerTests':3024,'controllerPass':2993,'controllerSkipped':31}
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
 for k in ['run','jobs','artifacts','log','aggregate-zip','fixtures-zip','output']:parser.add_argument('--'+k)
 a=parser.parse_args();frozen=freeze_check();plan=source_check(a.repo)
 if a.preflight:
  print(json.dumps({'passed':True,'kind':'recovered-release95-source-preflight-v1','controller':CONTROLLER,'marker':MARKER,'runtime':RUNTIME,'sourceFiles':7,'frozenFiles':frozen}));return
 need(all(getattr(a,k.replace('-','_')) for k in ['run','jobs','artifacts','log','aggregate-zip','fixtures-zip','output']),'required_inputs')
 run,jobs,artifacts=js(a.run),js(a.jobs),js(a.artifacts);job=native_check(run,jobs,artifacts)
 with tempfile.TemporaryDirectory(prefix='release95-offline-audit-') as temp:
  t=pathlib.Path(temp);agg=t/'aggregate';fix=t/'fixtures'
  agg_meta=unpack_checked(a.aggregate_zip,artifact(artifacts,'china-photo-code-release-result'),agg)
  fixture_meta=unpack_checked(a.fixtures_zip,artifact(artifacts,'selection-social-preview-fixtures'),fix)
  need(fixture_meta['files']==90,'fixture_file_count');pngs=decode_pngs(fix)
  independent,cycle=independent_reports(agg,job);logmeta=native_log_check(a.log,cycle)
  inp={'plan':plan,'generation':EXPECTED_GENERATION,'retainedImage':RETAINED_IMAGE,'startedAt':job['started_at'],'completedAt':job['completed_at'],
   'aggregateRoot':str(agg),'fixtureRoot':str(fix),'fixtureRuntimeRoot':str(fix/('china-serving-runtime-'+RUNTIME))}
  inp_file=t/'input.json';inp_file.write_text(json.dumps(inp))
  p=subprocess.run(['node',str(BASE/'audit-evidence.mjs'),str(inp_file)],stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=60)
  need(p.returncode==0,'pure_validator_rejected')
  try:evidence=json.loads(p.stdout)
  except ValueError:raise Rejected('pure_validator_output')
  need(evidence.get('passed') is True,'evidence_failed')
  result={'version':1,'kind':'recovered-japan-public-dto-release95-audit-v1','passed':True,'historicalAuditorRecovered':False,
   'frozenSource':CONTROLLER,'frozenSourceManifestSha256':FROZEN_MANIFEST_SHA,'pureAuditorSha256':JS_SHA,
   'pythonAuditorSha256':digest(raw(__file__)),'frozenNativeBaselineSha256':NATIVE_BASELINE_SHA,
   'runId':RUN,'runNumber':95,'attempt':1,'jobId':job['id'],'markerSha':MARKER,'markerTree':MARKER_TREE,
   'controllerSha':CONTROLLER,'runtimeSha':RUNTIME,'runtimeTree':RUNTIME_TREE,'nativeConclusion':'success',
   'actualAggregate':agg_meta,'actualFixture':fixture_meta,'fullyDecodedPngs':pngs,'nativeLog':logmeta,
   'independentPython':independent,'evidence':evidence,'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
   'limits':evidence['limits']}
  out=pathlib.Path(a.output);need(not out.exists(),'output_already_exists');out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
  print(json.dumps({'passed':True,'runId':RUN,'output':str(out),'sha256':digest(raw(out))}))
if __name__=='__main__':
 try:main()
 except Rejected as e:print(json.dumps({'passed':False,'errorCode':str(e)}));sys.exit(1)
 except Exception as e:print(json.dumps({'passed':False,'errorCode':'audit_exception','type':type(e).__name__}));sys.exit(1)


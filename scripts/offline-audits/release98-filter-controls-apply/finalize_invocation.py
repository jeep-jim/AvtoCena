#!/usr/bin/env python3
"""Bind a pre-reviewed release98 auditor once, before a native run is terminal.

Only local public audit data is written. No network client or Git mutation exists.
Raw native inputs remain outside the git-safe package; their hashes are recorded.
"""
import argparse,copy,datetime,hashlib,json,pathlib,re,subprocess,sys
import offline_release_audit as a

MARKER_PATH='.github/market-runs/catalog-next-china-photo-release.json'
def serialize(v):return (json.dumps(v,ensure_ascii=False,indent=2)+'\n').encode()
def rev(v):return isinstance(v,str) and re.fullmatch('[a-f0-9]{40}',v) is not None
def check_generation(g):
 a.need(isinstance(g,dict) and set(g)=={'generationId','generationManifestSha256','sourceObservedAt','sourceCursor'}
  and isinstance(g['generationId'],str) and re.fullmatch('gen_china_[1-9][0-9]*_[1-9][0-9]*',g['generationId']) is not None
  and a.sha(g['generationManifestSha256']) and a.integer(g['sourceCursor']),'generation_binding')
 a.stamp(g['sourceObservedAt'])
def check_ci(ci):
 a.need(ci['version']==1 and ci['kind']=='release98-required-ci-proof-v1' and ci['passed'] is True
  and type(a.CI_RUN) is int and a.CI_RUN>0 and type(a.CI_NUMBER) is int and a.CI_NUMBER>194
  and ci['controllerSha']==a.CONTROLLER and ci['runtimeSha']==a.RUNTIME and ci['runId']==a.CI_RUN
  and ci['runNumber']==a.CI_NUMBER and ci['attempt']==1 and ci['nativeConclusion']=='success'
  and ci['steps']==54 and ci['successfulSteps']==47 and ci['skippedSteps']==7,'ci_proof_binding')
 a.stamp(ci['completedAt'])
 for counts in [ci['controllerTests'],ci['runtimeTests']]:
  a.need(set(counts)=={'tests','pass','fail','cancelled','skipped','todo'} and all(a.integer(v) for v in counts.values())
   and counts['tests']>0 and counts['tests']==counts['pass']+counts['skipped']
   and counts['fail']==counts['cancelled']==counts['todo']==0,'ci_proof_tests')
 a.need(ci['controllerTests']['skipped']==31 and ci['runtimeTests']['skipped']==0,'ci_proof_skips')
 f=ci['fixture'];z=ci['actualFixtureArchive']
 a.need(f['passed'] is True and f['runtimeSha']==a.RUNTIME and f['runtimeTree']==a.RUNTIME_TREE
  and f['reports']==11 and f['cases']==82 and f['pngs']==77 and ci['fullyDecodedPngs']==77
  and z['files']==90 and a.sha(z['sha256']) and z['bytes']>0 and a.sha(f['fixtureProofSha256']),'ci_proof_fixture')
 q=ci['filterFixture'];qz=ci['actualFilterFixtureArchive']
 a.need(q['version']==1 and q['kind']=='catalog-filter-persistence-offline-proof-v1' and q['passed'] is True
  and q['runtimeSha']==a.RUNTIME and q['runtimeTree']==a.RUNTIME_TREE and q['sourceHashes']==a.filter_audit.SOURCE_HASHES
  and q['sourceFiles']==6 and q['cases']==4 and q['checks']==30 and q['fullyDecodedPngs']==4
  and q['pageErrors']==q['externalRequests']==0 and len(q['localFixtureApiRequests'])==4
  and all(a.integer(n) and n<=9007199254740991 for n in q['localFixtureApiRequests'])
  and a.sha(q['reportSha256']) and ci['totalFullyDecodedPngs']==85,'ci_filter_proof')
 a.need(qz['files']==5 and a.sha(qz['sha256']) and a.integer(qz['bytes']) and qz['bytes']>0,'ci_filter_archive')
 rows=q['screenshots'];names=a.filter_audit.PNG_NAMES
 a.need(len(rows)==4 and len({r['name'] for r in rows})==4 and {r['name'] for r in rows}==set(names)
  and all((r['width'],r['height'])==names[r['name']] and a.sha(r['sha256']) and a.integer(r['bytes']) and r['bytes']>0 for r in rows),'ci_filter_pngs')
 v=ci['controlsFixture'];vz=ci['actualControlsFixtureArchive']
 a.need(v['version']==1 and v['kind']=='catalog-filter-controls-offline-proof-v1' and v['passed'] is True
  and v['runtimeSha']==a.RUNTIME and v['runtimeTree']==a.RUNTIME_TREE and v['sourceHashes']==a.controls_audit.SOURCE_HASHES
  and v['sourceFiles']==8 and v['cases']==4 and v['checks']==44 and v['fullyDecodedPngs']==4
  and v['pageErrors']==v['externalRequests']==0 and len(v['localFixtureApiRequests'])==4
  and all(type(n) is int and 0<=n<=200 for n in v['localFixtureApiRequests']) and a.sha(v['reportSha256'])
  and v['limitations']==a.controls_audit.LIMITATIONS,'ci_controls_proof')
 a.need(vz['files']==5 and a.sha(vz['sha256']) and a.integer(vz['bytes']) and vz['bytes']>0,'ci_controls_archive')
 names=a.controls_audit.PNG_NAMES;rows=v['screenshots']
 a.need(len(rows)==4 and len({r['name'] for r in rows})==4 and {r['name'] for r in rows}==set(names)
  and all((r['width'],r['height'])==names[r['name']] and a.sha(r['sha256']) and a.integer(r['bytes']) and r['bytes']>0 for r in rows),'ci_controls_pngs')
 a.need(a.sha(ci['criteriaSha256']) and a.sha(ci['ciBindingSha256']),'ci_criteria_hashes')
 a.need(set(ci['inputHashes'])=={'run','jobs','artifacts','log','fixtures-zip','filter-fixtures-zip','controls-fixtures-zip'}
  and all(a.sha(v) for v in ci['inputHashes'].values()) and ci['inputHashes']['fixtures-zip']==z['sha256']
  and ci['inputHashes']['filter-fixtures-zip']==qz['sha256'] and ci['inputHashes']['controls-fixtures-zip']==vz['sha256'],'ci_proof_inputs')
def check_native(commit,compare,marker_raw,run,ci,now):
 marker=json.loads(marker_raw)
 a.need(marker=={'version':1,'operation':'activate-china-photo-code','approvedSourceSha':a.CONTROLLER}
  and type(marker['version']) is int,'marker_json')
 marker_sha=commit['sha'];tree=commit['tree']['sha']
 a.need(rev(marker_sha) and rev(tree) and [x['sha'] for x in commit['parents']]==[a.CONTROLLER],'marker_parent')
 files=compare['files']
 a.need(compare['base_commit']['sha']==a.CONTROLLER and compare['merge_base_commit']['sha']==a.CONTROLLER
  and compare['total_commits']==1 and len(compare['commits'])==1 and compare['commits'][0]['sha']==marker_sha
  and compare['status']=='ahead','marker_compare')
 blob=hashlib.sha1(b'blob '+str(len(marker_raw)).encode()+b'\0'+marker_raw).hexdigest()
 a.need(len(files)==1 and files[0]['filename']==MARKER_PATH and files[0]['status']=='modified'
  and files[0]['sha']==blob,'marker_diff_bytes')
 a.need(type(run['id']) is int and run['id']>0 and run['run_number']==98 and run['run_attempt']==1
  and run['head_sha']==marker_sha and run['head_branch']=='main' and run['event']=='push'
  and run['path']=='.github/workflows/catalog-next-china-photo-release.yml'
  and run['repository']['id']==1289722938 and run['repository']['full_name']=='jeep-jim/AvtoCena','initial_native_run')
 a.need(run['status'] in ['queued','in_progress','requested','pending','waiting'] and run['conclusion'] is None,'native_outcome_already_known')
 a.need(a.stamp(ci['completedAt'])<a.stamp(run['created_at'])<=a.stamp(run['updated_at'])<=a.stamp(now),'initial_native_time')
 return {'passed':True,'commit':{'sha':marker_sha,'tree':{'sha':tree},'parents':[{'sha':a.CONTROLLER}]},
  'compare':{'baseSha':a.CONTROLLER,'headSha':marker_sha,'totalCommits':1,'files':[{'filename':MARKER_PATH,'status':'modified','sha':blob}]},
  'marker':marker,'markerFileSha256':a.digest(marker_raw)}

def main():
 p=argparse.ArgumentParser()
 for name in ['repo','prepared-sha256','commit','compare','marker','run','generation']:p.add_argument('--'+name,required=True)
 x=p.parse_args();a.need(not (a.BASE/'FREEZE.json').exists(),'already_frozen')
 a.need(a.BINDING['ready'] is False,'already_bound')
 prepared_raw=a.raw(a.BASE/'PREPARED.json');a.need(a.sha(x.prepared_sha256) and a.digest(prepared_raw)==x.prepared_sha256,'prepared_digest')
 prepared=json.loads(prepared_raw)
 a.need(prepared['kind']=='release98-prepared-core-v1' and prepared['controllerSha']==a.CONTROLLER
  and prepared['runtimeSha']==a.RUNTIME and prepared['readyForInvocationBinding'] is True,'prepared_identity')
 a.need(a.CORE_FILES|{'CRITERIA.json','ci-binding.json','required-ci-proof.json'}<=set(prepared['files']),'prepared_core_files')
 a.criteria_binding.validate_ci_binding(a.BASE,prepared['criteriaSha256'],prepared['ciBindingSha256'],a.CORE_FILES)
 for name,h in prepared['files'].items():
  a.need(pathlib.PurePosixPath(name).name==name and a.sha(h) and a.digest(a.raw(a.BASE/name))==h,'prepared_core_changed')
 a.freeze_check();a.source_check(x.repo,require_marker=False)
 ci=a.js(a.BASE/'required-ci-proof.json');check_ci(ci)
 a.need(ci['criteriaSha256']==prepared['criteriaSha256'] and ci['ciBindingSha256']==prepared['ciBindingSha256'],'finalizer_ci_criteria_binding')
 commit,compare,run,generation=a.js(x.commit),a.js(x.compare),a.js(x.run),a.js(x.generation)
 now=datetime.datetime.now(datetime.timezone.utc).isoformat();check_generation(generation)
 a.need(a.stamp(prepared['preparedAt'])<a.stamp(run['created_at']),'core_prepared_after_run')
 review=check_native(commit,compare,a.raw(x.marker),run,ci,now)
 baseline=a.js(a.BASE/'native-baseline-template.json')
 a.need(baseline['controllerSha']==a.CONTROLLER and baseline['markerNativeReview'] is None,'baseline_template')
 baseline['markerNativeReview']=review
 baseline['requiredCi']={'runId':ci['runId'],'headSha':a.CONTROLLER,'conclusion':'success','completedAt':ci['completedAt'],
  'controllerTests':ci['controllerTests'],'runtimeTests':ci['runtimeTests'],'proofSha256':a.digest(a.raw(a.BASE/'required-ci-proof.json'))}
 baseline['initialNativeRun']={k:run[k] for k in ['id','run_number','run_attempt','head_sha','head_branch','event','status','conclusion','created_at','updated_at']}
 baseline['initialNativeInputHashes']={k:a.digest(a.raw(getattr(x,k))) for k in ['commit','compare','marker','run','generation']}
 binding=copy.deepcopy(a.BINDING)
 binding.update(ready=True,markerSha=review['commit']['sha'],markerTree=review['commit']['tree']['sha'],runId=run['id'],
  generation=generation,nativeBaselineSha256=a.digest(serialize(baseline)),frozenBeforeEvaluatingOutcome=True)
 # These two files are explicit unbound placeholders. The immutable template and
 # PREPARED manifest are never overwritten. FREEZE is always created exclusively.
 (a.BASE/'frozen-native-baseline.json').write_bytes(serialize(baseline))
 (a.BASE/'release98-binding.json').write_bytes(serialize(binding))
 names=set(prepared['files'])|{'PREPARED.json','frozen-native-baseline.json','release98-binding.json','required-ci-proof.json'}
 frozen={'version':1,'kind':'release98-auditor-freeze-v1','ready':True,'frozenBeforeEvaluatingOutcome':True,
  'frozenAt':now,'controllerSha':a.CONTROLLER,'runtimeSha':a.RUNTIME,'markerSha':binding['markerSha'],
  'markerTree':binding['markerTree'],'runId':run['id'],'runNumber':98,'attempt':1,
  'preparedCoreSha256':x.prepared_sha256,'files':{k:a.digest(a.raw(a.BASE/k)) for k in sorted(names)},
  'scope':'Same17 policies and original native/image/source/pricing/11 reports/82 cases/77 PNG/90 files/live/cleanup/lease predicates; exact runtimee0d734/retained7362; independent persistence5files/6source/4cases/30checks/4PNG and controls5files/8source/4cases/44checks/4PNG; nativeCI54/release48.',
  'historical95':'Frozen95 unchanged. Native failure95 retained; its root cause remains unproven.',
  'historical97':'Frozen97 and accepted7362 receipt unchanged; retained image214d is bound from its actual accepted evidence.'}
 with (a.BASE/'FREEZE.json').open('xb') as f:f.write(serialize(frozen))
 frozen_sha=a.digest(a.raw(a.BASE/'FREEZE.json'))
 result=subprocess.run([sys.executable,str(a.BASE/'offline_release_audit.py'),'--repo',x.repo,'--preflight','--freeze-sha256',frozen_sha],stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=60)
 a.need(result.returncode==0,'final_preflight_rejected')
 print(json.dumps({'passed':True,'runId':run['id'],'markerSha':binding['markerSha'],'frozenAt':now,'freezeSha256':frozen_sha,
  'bindingSha256':a.digest(a.raw(a.BASE/'release98-binding.json')),'nativeBaselineSha256':binding['nativeBaselineSha256']}))
if __name__=='__main__':
 try:main()
 except (a.Rejected,a.criteria_binding.CriteriaRejected) as e:print(json.dumps({'passed':False,'errorCode':str(e)}));sys.exit(1)
 except Exception as e:print(json.dumps({'passed':False,'errorCode':'finalize_exception','type':type(e).__name__}));sys.exit(1)

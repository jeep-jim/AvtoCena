#!/usr/bin/env python3
"""Verify actual required CI metadata, logs and uploaded fixture ZIP, offline."""
import argparse,datetime,json,pathlib,re,subprocess,sys,tempfile
import offline_release_audit as a

RUN=a.CI_RUN
def test_summaries(text):
 clean=re.sub(r'\x1b\[[0-9;]*[A-Za-z]','',text)
 clean='\n'.join(re.sub(r'^\d{4}-\d\d-\d\dT\S+Z\s+','',x) for x in clean.splitlines())
 pattern=r'^ℹ tests (\d+)\nℹ suites \d+\nℹ pass (\d+)\nℹ fail (\d+)\nℹ cancelled (\d+)\nℹ skipped (\d+)\nℹ todo (\d+)$'
 rows=[dict(zip(['tests','pass','fail','cancelled','skipped','todo'],map(int,x))) for x in re.findall(pattern,clean,re.M)]
 a.need(len(rows)==2,'ci_test_summaries')
 for row in rows:
  a.need(row['tests']>0 and row['tests']==row['pass']+row['skipped'] and row['fail']==row['cancelled']==row['todo']==0,'ci_test_result')
 a.need(rows[0]['skipped']==31 and rows[1]['skipped']==0,'ci_test_skips')
 a.need(a.RUNTIME in clean,'ci_runtime_log')
 return rows

def main():
 p=argparse.ArgumentParser()
 for key in ['repo','run','jobs','artifacts','log','fixtures-zip','filter-fixtures-zip','controls-fixtures-zip','criteria-sha256','ci-binding-sha256','output']:p.add_argument('--'+key,required=True)
 x=p.parse_args();criteria,initial_ci=a.criteria_binding.validate_ci_binding(a.BASE,x.criteria_sha256,x.ci_binding_sha256,a.CORE_FILES);a.freeze_check();a.source_check(x.repo,require_marker=False)
 run,jobs,artifacts=a.js(x.run),a.js(x.jobs),a.js(x.artifacts)
 a.need(type(RUN) is int and RUN>0 and type(a.CI_NUMBER) is int and a.CI_NUMBER>194,'ci_not_prepared')
 a.need(run['id']==RUN and run['run_number']==a.CI_NUMBER and run['run_attempt']==1 and run['head_sha']==a.CONTROLLER
  and run['head_branch']=='main' and run['event']=='push' and run['status']=='completed' and run['conclusion']=='success'
  and run['path']=='.github/workflows/verify-china-photo-code.yml','ci_native_run')
 a.need(run['created_at']==initial_ci['initialRun']['created_at'] and a.stamp(initial_ci['boundAt'])<a.stamp(jobs['jobs'][0]['completed_at']),'ci_initial_terminal_chain')
 a.need(run['repository']['id']==1289722938 and run['repository']['full_name']=='jeep-jim/AvtoCena','ci_native_repository')
 a.need(jobs['total_count']==1 and len(jobs['jobs'])==1,'ci_native_job_count');job=jobs['jobs'][0]
 a.need(job['run_id']==RUN and job['head_sha']==a.CONTROLLER and job['run_attempt']==1 and job['name']=='verify'
  and job['status']=='completed' and job['conclusion']=='success','ci_native_job')
 expected=a.js(a.BASE/'native-baseline-template.json')['ciExpectedStepSequence']
 a.need([{'name':s['name'],'conclusion':s['conclusion']} for s in job['steps']]==expected,'ci_native_steps')
 a.need(all(s['status']=='completed' for s in job['steps']),'ci_native_step_status')
 a.need(a.stamp(run['created_at'])<=a.stamp(job['started_at'])<=a.stamp(job['completed_at']),'ci_native_time')
 counts=test_summaries(a.raw(x.log).decode())
 meta=a.artifact(artifacts,'selection-social-preview-fixtures')
 filter_meta=a.artifact(artifacts,a.filter_audit.ARTIFACT_NAME)
 controls_meta=a.artifact(artifacts,a.controls_audit.ARTIFACT_NAME)
 for item in [meta,filter_meta,controls_meta]:
  w=item['workflow_run']
  a.need(w['id']==RUN and w['head_sha']==a.CONTROLLER and w['head_branch']=='main' and w['repository_id']==1289722938
   and w['head_repository_id']==1289722938 and item['expired'] is False,'ci_native_artifact')
 with tempfile.TemporaryDirectory(prefix='release98-ci-offline-audit-') as temp:
  root=pathlib.Path(temp);sealed_root=root/'sealed';filter_root=root/'filter';controls_root=root/'controls'
  archive=a.unpack_checked(x.fixtures_zip,meta,sealed_root)
  a.need(archive['files']==90,'ci_fixture_files');pngs=a.decode_pngs(sealed_root)
  r=subprocess.run(['node',str(a.BASE/'verify_ci_fixture.mjs'),str(sealed_root)],stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=60)
  a.need(r.returncode==0,'ci_native_fixture_validator');fixture=json.loads(r.stdout);a.need(fixture['passed'] is True,'ci_fixture_result')
  filter_archive=a.unpack_checked(x.filter_fixtures_zip,filter_meta,filter_root)
  a.need(filter_archive['files']==5,'ci_filter_files')
  filter_proof=a.filter_audit.verify_filter_fixture(filter_root)
  controls_archive=a.unpack_checked(x.controls_fixtures_zip,controls_meta,controls_root)
  a.need(controls_archive['files']==5,'ci_controls_files');controls_proof=a.controls_audit.verify_controls_fixture(controls_root)
  hashes={k:a.digest(a.raw(getattr(x,k.replace('-','_')))) for k in ['run','jobs','artifacts','log','fixtures-zip','filter-fixtures-zip','controls-fixtures-zip']}
  result={'version':1,'kind':'release98-required-ci-proof-v1','passed':True,'controllerSha':a.CONTROLLER,'runtimeSha':a.RUNTIME,
   'criteriaSha256':x.criteria_sha256,'ciBindingSha256':x.ci_binding_sha256,
   'runId':RUN,'runNumber':a.CI_NUMBER,'attempt':1,'jobId':job['id'],'nativeConclusion':'success','completedAt':job['completed_at'],
   'steps':len(expected),'successfulSteps':sum(s['conclusion']=='success' for s in expected),'skippedSteps':sum(s['conclusion']=='skipped' for s in expected),
   'controllerTests':counts[0],'runtimeTests':counts[1],'actualFixtureArchive':archive,'fullyDecodedPngs':pngs,
   'actualFilterFixtureArchive':filter_archive,'filterFixture':filter_proof,'actualControlsFixtureArchive':controls_archive,'controlsFixture':controls_proof,
   'totalFullyDecodedPngs':pngs+filter_proof['fullyDecodedPngs']+controls_proof['fullyDecodedPngs'],
   'fixture':fixture,'inputHashes':hashes,'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat()}
  out=pathlib.Path(x.output)
  with out.open('x') as f:f.write(json.dumps(result,indent=2)+'\n')
  print(json.dumps({'passed':True,'runId':RUN,'controllerTests':counts[0],'runtimeTests':counts[1],'fixture':fixture,
   'filterCases':filter_proof['cases'],'filterChecks':filter_proof['checks'],'filterPngs':filter_proof['fullyDecodedPngs'],
   'controlsCases':controls_proof['cases'],'controlsChecks':controls_proof['checks'],'controlsPngs':controls_proof['fullyDecodedPngs'],'output':str(out),'sha256':a.digest(a.raw(out))}))
if __name__=='__main__':
 try:main()
 except a.Rejected as e:print(json.dumps({'passed':False,'errorCode':str(e)}));sys.exit(1)
 except (a.filter_audit.FilterRejected,a.controls_audit.ControlsRejected,a.criteria_binding.CriteriaRejected) as e:print(json.dumps({'passed':False,'errorCode':str(e)}));sys.exit(1)
 except Exception as e:print(json.dumps({'passed':False,'errorCode':'ci_audit_exception','type':type(e).__name__}));sys.exit(1)

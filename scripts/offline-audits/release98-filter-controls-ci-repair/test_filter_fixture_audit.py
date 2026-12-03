#!/usr/bin/env python3
"""Actual required-CI filter artifact positive and adversarial proof probes.

CI proves preparation, not release98 acceptance. Private inputs are read only;
only a sanitized regression summary may be written. No prior runtime artifact
is relabelled as evidence for this candidate.
"""
import argparse,copy,datetime,hashlib,json,pathlib,shutil,tempfile,zipfile
from PIL import Image
import filter_fixture_audit as f
import offline_release_audit as a

def read(path):return json.loads(pathlib.Path(path).read_bytes())
def main():
 p=argparse.ArgumentParser()
 for name in ['repo','fixtures-zip','artifacts','run','jobs','output']:p.add_argument('--'+name,required=True)
 args=p.parse_args();run,jobs,artifacts=read(args.run),read(args.jobs),read(args.artifacts)
 assert type(a.CI_RUN) is int and a.CI_RUN>0 and type(a.CI_NUMBER) is int and a.CI_NUMBER>193
 assert run['id']==a.CI_RUN and run['run_number']==a.CI_NUMBER and run['run_attempt']==1 and run['head_sha']==a.CONTROLLER
 assert run['head_branch']=='main' and run['event']=='push' and run['path']=='.github/workflows/verify-china-photo-code.yml'
 assert run['status']=='completed' and run['conclusion']=='success' and run['repository']['id']==1289722938
 assert run['repository']['full_name']=='jeep-jim/AvtoCena'
 assert len(jobs['jobs'])==1 and jobs['total_count']==1
 job=jobs['jobs'][0]
 assert job['run_id']==a.CI_RUN and job['head_sha']==a.CONTROLLER and job['run_attempt']==1
 assert job['name']=='verify' and job['status']=='completed' and job['conclusion']=='success'
 meta=a.artifact(artifacts,f.ARTIFACT_NAME);archive=pathlib.Path(args.fixtures_zip).read_bytes();archive_sha=f.digest(archive)
 assert meta['expired'] is False and meta['size_in_bytes']==len(archive) and meta['digest']=='sha256:'+archive_sha
 binding=meta['workflow_run']
 assert binding['id']==a.CI_RUN and binding['head_sha']==a.CONTROLLER and binding['head_branch']=='main'
 assert binding['repository_id']==binding['head_repository_id']==1289722938
 f.verify_runtime_sources(args.repo)
 probes=[]
 def reject(name,fn,code):
  try:fn()
  except f.FilterRejected as error:
   assert str(error)==code,(name,str(error),code)
   probes.append({'name':name,'rejectedWith':code});return
  raise AssertionError('accepted negative probe: '+name)
 with tempfile.TemporaryDirectory(prefix='filter97-regression-') as temporary:
  temp=pathlib.Path(temporary);actual_root=temp/'actual-ci-filter'
  archive_proof=a.unpack_checked(args.fixtures_zip,meta,actual_root);assert archive_proof['files']==5
  actual=f.verify_filter_fixture(actual_root);positive=actual_root/f.ARTIFACT_PREFIX
  original=f.strict_json((positive/'results.json').read_bytes())
  def mutate(name,change,code):
   report=copy.deepcopy(original);change(report);reject(name,lambda:f.validate_report(report),code)
  mutate('unknown-report-key',lambda r:r.update(unreviewed=True),'filter_report_schema')
  mutate('missing-report-key',lambda r:r.pop('pageErrors'),'filter_report_schema')
  mutate('build-only',lambda r:r.update(mode='build-only'),'filter_report_result')
  mutate('failed-report',lambda r:r.update(passed=False),'filter_report_result')
  mutate('nonboolean-report-pass',lambda r:r.update(passed=1),'filter_report_result')
  mutate('old-runtime',lambda r:r.update(sourceSha='69b4e127f79fd0428259a26bf9f84c42ebe91ce3'),'filter_source_binding')
  first=next(iter(f.SOURCE_HASHES))
  mutate('missing-source-hash',lambda r:r['sourceHashes'].pop(first),'filter_source_binding')
  mutate('extra-source-hash',lambda r:r['sourceHashes'].update(unreviewed='a'*64),'filter_source_binding')
  mutate('changed-source-hash',lambda r:r['sourceHashes'].update({first:'b'*64}),'filter_source_binding')
  mutate('baseline-source',lambda r:r.update(baselineCatalogFiltersSha256='c'*64),'filter_baseline_not_allowed')
  mutate('page-error',lambda r:r['pageErrors'].append('synthetic'),'filter_page_errors')
  mutate('external-request',lambda r:r['externalRequests'].append('https://invalid.example/'),'filter_external_requests')
  mutate('missing-case',lambda r:r['cases'].pop(),'filter_case_count')
  mutate('extra-case',lambda r:r['cases'].append(copy.deepcopy(r['cases'][0])),'filter_case_count')
  mutate('duplicate-case',lambda r:r['cases'].__setitem__(1,copy.deepcopy(r['cases'][0])),'filter_case_identity_result')
  mutate('reordered-cases',lambda r:r['cases'].reverse(),'filter_case_identity_result')
  mutate('nonboolean-dealer',lambda r:r['cases'][0].update(dealer=0),'filter_case_identity_result')
  mutate('failed-case',lambda r:r['cases'][0].update(passed=False),'filter_case_identity_result')
  mutate('nonboolean-case-pass',lambda r:r['cases'][0].update(passed=1),'filter_case_identity_result')
  mutate('string-width',lambda r:r['cases'][0].update(width='390'),'filter_case_identity_result')
  mutate('unknown-case-key',lambda r:r['cases'][0].update(unreviewed=True),'filter_case_schema')
  mutate('boolean-local-api-count',lambda r:r['cases'][2].update(apiRequestCount=False),'filter_local_api_count')
  mutate('negative-local-api-count',lambda r:r['cases'][0].update(apiRequestCount=-1),'filter_local_api_count')
  mutate('fractional-local-api-count',lambda r:r['cases'][0].update(apiRequestCount=1.5),'filter_local_api_count')
  for check in f.COMMON_CHECKS+f.MOBILE_CHECKS+[f.CONTEXT_CHECK]:
   mutate('missing-'+check,lambda r,c=check:r['cases'][0]['checks'].remove(c),'filter_case_checks')
  mutate('missing-desktop-preservation',lambda r:r['cases'][2]['checks'].remove('desktop-sidebar-and-scroll-preserved'),'filter_case_checks')
  mutate('extra-check',lambda r:r['cases'][0]['checks'].append('synthetic'),'filter_case_checks')
  mutate('check-order',lambda r:r['cases'][0]['checks'].reverse(),'filter_case_checks')
  reject('duplicate-json-key',lambda:f.strict_json(b'{"passed":true,"passed":false}'),'filter_duplicate_json_key')
  reject('nonfinite-json-number',lambda:f.strict_json(b'{"value":NaN}'),'filter_json_constant')
  def file_probe(name,change,code):
   root=temp/name;shutil.copytree(positive,root);change(root)
   reject(name,lambda:f.verify_filter_directory(root),code)
  file_probe('missing-png',lambda root:(root/'390-public-open.png').unlink(),'filter_file_matrix')
  file_probe('extra-failure-png',lambda root:(root/'390-public-failure.png').write_bytes((root/'390-public-open.png').read_bytes()),'filter_file_matrix')
  file_probe('missing-json',lambda root:(root/'results.json').unlink(),'filter_file_matrix')
  file_probe('corrupt-png',lambda root:(root/'390-public-open.png').write_bytes(b'not PNG'),'filter_png_decode')
  file_probe('wrong-png-dimensions',lambda root:Image.new('RGB',(391,900)).save(root/'390-public-open.png'),'filter_png_dimensions')
  file_probe('symlink-png',lambda root:((root/'390-public-open.png').unlink(),(root/'390-public-open.png').symlink_to(positive/'390-public-open.png')),'filter_symlink')
  canonical=temp/'synthetic-canonical-layout'
  shutil.copytree(positive,canonical/f.ARTIFACT_PREFIX)
  (canonical/'unexpected.json').write_text('{}')
  reject('extra-artifact-file',lambda:f.verify_filter_fixture(canonical),'filter_archive_file_matrix')
  wrong=temp/'synthetic-wrong-prefix';shutil.copytree(positive,wrong/'other-runtime/artifacts/catalog-filter-persistence')
  reject('wrong-artifact-prefix',lambda:f.verify_filter_fixture(wrong),'filter_archive_file_matrix')
  result={'version':1,'kind':'release98-filter-auditor-regression-v1','passed':True,
   'nativeCiOnly':True,'release98Acceptance':False,
   'actualCi':{'runId':a.CI_RUN,'runNumber':a.CI_NUMBER,'headSha':a.CONTROLLER,'jobId':job['id'],'artifactId':meta['id'],
    'archiveBytes':len(archive),'archiveSha256':archive_sha,'archiveFiles':5,'positiveDirectoryFiles':5},
   'actualPositive':actual,'negativeProbes':len(probes),'probes':probes,
   'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat()}
  output=pathlib.Path(args.output)
  with output.open('x') as file:file.write(json.dumps(result,indent=2)+'\n')
  print(json.dumps({'passed':True,'nativeCiOnly':True,'cases':actual['cases'],'checks':actual['checks'],
   'fullyDecodedPngs':actual['fullyDecodedPngs'],'negativeProbes':len(probes),'outputSha256':f.digest(output.read_bytes())}))

if __name__=='__main__':main()

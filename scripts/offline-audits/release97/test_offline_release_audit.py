#!/usr/bin/env python3
"""Independent negative probes against privately downloaded actual release94.
The historical positive is not a result for release97. No raw values are emitted.
"""
import argparse,copy,json,pathlib,tempfile
import offline_release_audit as a
def main():
 p=argparse.ArgumentParser()
 for name in ['aggregate','jobs','artifacts','fixtures-zip','output']:p.add_argument('--'+name,required=True)
 x=p.parse_args();aggregate=pathlib.Path(x.aggregate);jobs=a.js(x.jobs);job=jobs['jobs'][0]
 a.need(job['run_id']==46910338217 and job['conclusion']=='success','historical94_job')
 a.independent_reports(aggregate,job)
 _,cycle=a.find_json(aggregate,'catalog-next-china-photo-release-report.json')
 _,mini=a.find_json(aggregate,'catalog-next-japan-mini-related-count-live.json')
 _,fit=a.find_json(aggregate,'catalog-next-japan-chassis-reliability-live.json')
 expected=dict(kind='japan-chassis-reliability-live-v1',scope='japan-honda-fit-chassis',runtime=cycle['runtimeSha'],
  nonce_hash=a.digest(mini['nonce'].encode()),oracle=mini['oracleSha256'],manifest=cycle['generationManifestSha256'],
  start=a.stamp(job['started_at']),end=a.stamp(job['completed_at']),require_gs6=True)
 cases=[
  ('request budget',lambda r:r.update(publicRequests=5)),
  ('response substitution',lambda r:r.update(responseSubstitution=True)),
  ('nonce mismatch',lambda r:r.update(nonceSha256='0'*64)),
  ('oracle mismatch',lambda r:r.update(oracleSha256='0'*64)),
  ('generation mismatch',lambda r:r.update(generationManifestSha256='0'*64)),
  ('FIT GS6 absent',lambda r:r['checks']['directory'][0].update(requiredCodePresent=False)),
  ('partial directory',lambda r:r['checks']['directory'][0].update(complete=False)),
  ('stale directory',lambda r:r['checks']['directory'][0].update(stale=True)),
  ('warm hash mismatch',lambda r:r['checks']['directory'][1].update(codesSha256='0'*64)),
  ('health runtime mismatch',lambda r:r['checks']['health'][1].update(releaseSha='0'*40)),
  ('read time ordering',lambda r:r['checks']['health'][0].update(capturedAt=job['completed_at'])),
  ('empty codes',lambda r:r['checks']['directory'][0].update(codesCount=0)),
 ]
 results=[]
 for name,mutate in cases:
  r=copy.deepcopy(fit);mutate(r);failed=False
  try:a.directory_independent(r,**expected)
  except a.Rejected:failed=True
  a.need(failed,'negative_probe_not_rejected');results.append({'name':name,'rejected':True})
 with tempfile.TemporaryDirectory(prefix='release94-offline-probes-') as t:
  root=pathlib.Path(t);meta=a.artifact(a.js(x.artifacts),'selection-social-preview-fixtures')
  a.need(meta['id']==15626265147 and meta['workflow_run']['id']==46910338217,'historical_fixture_identity')
  archive=a.unpack_checked(x.fixtures_zip,meta,root);a.need(archive['files']==90,'historical_file_count')
  a.decode_pngs(root)
 result={'kind':'recovered-release-python-negative-probes-v1','passed':True,
  'historical94IndependentPython':True,'actual94ZipAndPng':True,'negativeCasesRejected':len(results),'results':results}
 with pathlib.Path(x.output).open('x') as out:out.write(json.dumps(result,indent=2)+'\n')
 print(json.dumps({'passed':True,'negativeCasesRejected':len(results),'actual94ZipAndPng':True}))
if __name__=='__main__':main()

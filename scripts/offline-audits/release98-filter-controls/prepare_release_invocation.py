#!/usr/bin/env python3
"""Seal the already frozen criteria and actual successful CI proof before a release marker."""
import argparse,datetime,json,pathlib,sys
import offline_release_audit as a
import criteria_binding as c
from finalize_invocation import check_ci
def main():
 p=argparse.ArgumentParser()
 for name in ['criteria-sha256','ci-binding-sha256','repo']:p.add_argument('--'+name,required=True)
 p.add_argument('--evidence',action='append',default=[]);x=p.parse_args()
 criteria,binding=c.validate_ci_binding(a.BASE,x.criteria_sha256,x.ci_binding_sha256,a.CORE_FILES)
 a.freeze_check();a.source_check(x.repo,require_marker=False);ci=a.js(a.BASE/'required-ci-proof.json');check_ci(ci)
 a.need(ci['criteriaSha256']==x.criteria_sha256 and ci['ciBindingSha256']==x.ci_binding_sha256,'prepared_ci_freeze_binding')
 names=set(criteria['files'])|{'CRITERIA.json','ci-binding.json','required-ci-proof.json'}
 for name in x.evidence:
  a.need(pathlib.PurePosixPath(name).name==name and name not in ['PREPARED.json','FREEZE.json','release98-binding.json','frozen-native-baseline.json'],'prepared_evidence_path');names.add(name)
 result={'version':1,'kind':'release98-prepared-core-v1','controllerSha':a.CONTROLLER,'runtimeSha':a.RUNTIME,
  'preparedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'readyForInvocationBinding':True,
  'criteriaSha256':x.criteria_sha256,'ciBindingSha256':x.ci_binding_sha256,
  'files':{name:a.digest(a.raw(a.BASE/name)) for name in sorted(names)}}
 with (a.BASE/'PREPARED.json').open('xb') as out:out.write(c.serialize(result))
 print(json.dumps({'passed':True,'preparedSha256':a.digest(a.raw(a.BASE/'PREPARED.json')),'files':len(names),'ciRunId':binding['runId']}))
if __name__=='__main__':
 try:main()
 except (a.Rejected,c.CriteriaRejected) as e:print(json.dumps({'passed':False,'errorCode':str(e)}));sys.exit(1)
 except Exception as e:print(json.dumps({'passed':False,'errorCode':'prepare_exception','type':type(e).__name__}));sys.exit(1)

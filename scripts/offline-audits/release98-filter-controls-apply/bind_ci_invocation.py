#!/usr/bin/env python3
"""Bind only a nonterminal initial required-CI run to an externally pinned pre-CI freeze."""
import argparse,datetime,json,sys
import offline_release_audit as a
import criteria_binding as c
def main():
 p=argparse.ArgumentParser();p.add_argument('--criteria-sha256',required=True);p.add_argument('--run',required=True);p.add_argument('--repo',required=True);x=p.parse_args()
 criteria=c.validate_criteria(a.BASE,x.criteria_sha256,a.CORE_FILES);a.freeze_check();a.source_check(x.repo,require_marker=False)
 run=a.js(x.run);now=datetime.datetime.now(datetime.timezone.utc).isoformat();r=c.check_initial(run,criteria,now)
 r['repository']={k:run['repository'][k] for k in ['id','full_name']}
 b={'version':1,'kind':'release98-initial-ci-binding-v1','ready':True,'controllerSha':a.CONTROLLER,'runtimeSha':a.RUNTIME,
  'criteriaSha256':x.criteria_sha256,'runId':run['id'],'runNumber':run['run_number'],'attempt':1,'initialRun':r,
  'initialRunInputSha256':a.digest(a.raw(x.run)),'boundAt':now}
 with (a.BASE/'ci-binding.json').open('xb') as out:out.write(c.serialize(b))
 h=a.digest(a.raw(a.BASE/'ci-binding.json'));c.validate_ci_binding(a.BASE,x.criteria_sha256,h,a.CORE_FILES)
 print(json.dumps({'passed':True,'runId':run['id'],'runNumber':run['run_number'],'criteriaSha256':x.criteria_sha256,'ciBindingSha256':h,'boundAt':now}))
if __name__=='__main__':
 try:main()
 except (a.Rejected,c.CriteriaRejected) as e:print(json.dumps({'passed':False,'errorCode':str(e)}));sys.exit(1)
 except Exception as e:print(json.dumps({'passed':False,'errorCode':'ci_binding_exception','type':type(e).__name__}));sys.exit(1)

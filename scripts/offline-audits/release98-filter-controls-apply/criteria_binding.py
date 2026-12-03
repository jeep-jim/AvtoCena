"""Pre-CI immutable criteria and one-time initial native CI binding, without IO side effects."""
import datetime,hashlib,json,pathlib,re
CONTROLLER='84b41cb08dad0879a845fb5ec928c9180125c8fd'
RUNTIME='e0d734068d3a9f9a4226f37274ad9b559e5f0d64'
REQUIREMENTS={'policies':17,'ciSteps':54,'releaseSteps':48,'sealedReports':11,'sealedCases':82,'sealedPngs':77,'sealedFiles':90,
 'persistenceSourceFiles':6,'persistenceCases':4,'persistenceChecks':30,'persistencePngs':4,'persistenceFiles':5,
 'controlsSourceFiles':8,'controlsCases':4,'controlsChecks':44,'controlsPngs':4,'controlsFiles':5}
class CriteriaRejected(Exception):pass
def need(v,c):
 if not v:raise CriteriaRejected(c)
def digest(b):return hashlib.sha256(b).hexdigest()
def sha(v):return isinstance(v,str) and re.fullmatch('[a-f0-9]{64}',v) is not None
def stamp(v):
 need(type(v) is str,'criteria_timestamp_type')
 try:
  t=datetime.datetime.fromisoformat(v.replace('Z','+00:00'));need(t.tzinfo is not None,'criteria_timestamp_zone');return t.timestamp()
 except ValueError:raise CriteriaRejected('criteria_timestamp_parse')
def serialize(v):return (json.dumps(v,ensure_ascii=False,indent=2)+'\n').encode()
def read_pinned(base,name,h):
 p=base/name;need(sha(h) and p.is_file() and not p.is_symlink(),'criteria_file')
 raw=p.read_bytes();need(digest(raw)==h,'criteria_bytes_changed');return json.loads(raw)
def validate_criteria(base,expected_hash,core_files):
 c=read_pinned(pathlib.Path(base),'CRITERIA.json',expected_hash)
 need(c['version']==1 and c['kind']=='release98-pre-ci-criteria-v1' and c['readyForCiBinding'] is True
  and c['controllerSha']==CONTROLLER and c['runtimeSha']==RUNTIME and c['requirements']==REQUIREMENTS,'criteria_identity')
 stamp(c['frozenAt']);need(set(c['files'])==set(core_files),'criteria_core_matrix')
 for name,h in c['files'].items():
  need(pathlib.PurePosixPath(name).name==name and sha(h),'criteria_core_path')
  p=pathlib.Path(base)/name;need(p.is_file() and not p.is_symlink() and digest(p.read_bytes())==h,'criteria_core_changed')
 return c
def check_initial(run,criteria,now):
 need(type(run['id']) is int and run['id']>0 and type(run['run_number']) is int and run['run_number']>194
  and type(run['run_attempt']) is int and run['run_attempt']==1 and run['workflow_id']==430265946
  and run['head_sha']==CONTROLLER and run['head_branch']=='main' and run['event']=='push'
  and run['path']=='.github/workflows/verify-china-photo-code.yml'
  and run['repository']['id']==1289722938 and run['repository']['full_name']=='jeep-jim/AvtoCena','ci_initial_identity')
 need(run['status'] in ['queued','in_progress','requested','pending','waiting'] and run['conclusion'] is None,'ci_initial_outcome_known')
 need(stamp(criteria['frozenAt'])<stamp(run['created_at'])<=stamp(run['updated_at'])<=stamp(now),'ci_initial_time')
 return {k:run[k] for k in ['id','run_number','run_attempt','workflow_id','head_sha','head_branch','event','path','status','conclusion','created_at','updated_at','repository']}
def validate_ci_binding(base,criteria_hash,binding_hash,core_files):
 c=validate_criteria(base,criteria_hash,core_files);b=read_pinned(pathlib.Path(base),'ci-binding.json',binding_hash)
 need(set(b)=={'version','kind','ready','controllerSha','runtimeSha','criteriaSha256','runId','runNumber','attempt','initialRun','initialRunInputSha256','boundAt'},'ci_binding_keys')
 need(b['version']==1 and b['kind']=='release98-initial-ci-binding-v1' and b['ready'] is True and b['controllerSha']==CONTROLLER
  and b['runtimeSha']==RUNTIME and b['criteriaSha256']==criteria_hash and sha(b['initialRunInputSha256']),'ci_binding_identity')
 r=b['initialRun'];check_initial(r,c,b['boundAt'])
 need(b['runId']==r['id'] and b['runNumber']==r['run_number'] and b['attempt']==r['run_attempt'],'ci_binding_run')
 return c,b

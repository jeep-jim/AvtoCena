import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const hostPath = fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url));
const plan = JSON.parse(readFileSync(new URL('../.github/operations/catalog-next/china-code-serving-plan.json',import.meta.url),'utf8'));
const prelude = String.raw`import copy,html,importlib.util,json,os,sys,tempfile
from pathlib import Path
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
plan=json.load(sys.stdin)
plan.update(mode='code-update',controllerSha='a'*40,imageId='sha256:'+'b'*64,nonce='c'*32,japanCandidateWarmupPolicy=m.JAPAN_CANDIDATE_WARMUP_POLICY)
def refused(fn):
 try:fn()
 except m.ReleaseError:return
 raise AssertionError('unsafe candidate action accepted')
def forbidden(*args,**kwargs):raise AssertionError('external IO forbidden')
`;
function python(body) {
  const result=spawnSync('python3',['-I','-B','-c',prelude+body,hostPath],
    {input:JSON.stringify(plan),encoding:'utf8',timeout:20000,maxBuffer:32768});
  assert.equal(result.status,0,result.stderr||result.stdout);
  return JSON.parse(result.stdout);
}

test('the exact accepted 6721 host plan retains its candidate policy after a successor is registered',()=>{
  const result=python(String.raw`
accepted={**m._JAPAN_RECOVERY_ACCEPTED_EXACT_SOURCE_PROOF,
 'codeScope':m.JAPAN_STABILITY_CODE_SCOPE,
 'acceptancePolicy':m.JAPAN_OBSERVED_TIMING_POLICY,
 'japanCandidateWarmupPolicy':m.JAPAN_CANDIDATE_WARMUP_POLICY}
assert 'runtimeFiles' not in accepted
assert m._japan_recovery_accepted_identity(accepted)
assert m.japan_combined_identity(accepted)
assert m.japan_candidate_policy(accepted)
with patch.object(m,'JAPAN_RECOVERY_KNOWLEDGE_WITNESS',{}):
 assert not m.japan_recovery_release_binding_ready()
 assert m._accepted_recovery_producer_ready()
 assert m.japan_candidate_policy(accepted)
with patch.object(m,'JAPAN_RECOVERY_REVIEWED_FILES',[]):
 assert not m.japan_recovery_release_binding_ready()
 assert m.japan_candidate_policy(accepted)
for name,bad in [('_JAPAN_RECOVERY_ACCEPTED_REVIEWED_FILES',[]),
                 ('_JAPAN_RECOVERY_ACCEPTED_KNOWLEDGE_WITNESS',{}),
                 ('_JAPAN_RECOVERY_ACCEPTED_PARENT_ACCEPTANCE',{}),
                 ('_JAPAN_RECOVERY_ACCEPTED_RELEASE_READY',False)]:
 with patch.object(m,name,bad):
  assert not m._accepted_recovery_producer_ready()
  assert not m.japan_candidate_policy(accepted)
accepted_plan={**accepted,'runtimeFiles':m._JAPAN_RECOVERY_ACCEPTED_ALLOWED_PATHS}
assert m._japan_recovery_accepted_plan(accepted_plan)
assert m.japan_combined_plan(accepted_plan)
assert m.europe_local_plan(accepted_plan)
assert m.europe_family_source(accepted) == m._JAPAN_RECOVERY_ACCEPTED_EXACT_SOURCE_PROOF
assert m.europe_family_retained_image(accepted) == m._JAPAN_RECOVERY_ACCEPTED_RETAINED_IMAGE
assert m.japan_drive_family_source(accepted) == m._JAPAN_RECOVERY_ACCEPTED_EXACT_SOURCE_PROOF
assert m.japan_shared_links_family_source(accepted) == m._JAPAN_RECOVERY_ACCEPTED_EXACT_SOURCE_PROOF
assert m.checked_japan_stability_image_files(
 m._JAPAN_RECOVERY_ACCEPTED_ALLOWED_PATHS,True,
 m._JAPAN_RECOVERY_ACCEPTED_RETAINED_RUNTIME,None
) == set(m._JAPAN_RECOVERY_ACCEPTED_ALLOWED_PATHS)
fixture={'version':1,'kind':'catalog-brand-model-fixtures-v1',
 'runtimeSha':accepted_plan['runtimeSha'],'runtimeTree':accepted_plan['runtimeTree'],
 'reviewedManifestSha256':m._JAPAN_RECOVERY_ACCEPTED_EXACT_SOURCE_PROOF['manifestSha256'],
 'passed':True,'railCases':20,'railViewports':[390,1440],
 'railReportSha256':'1'*64,'sourceHashes':m._JAPAN_RECOVERY_ACCEPTED_FIXTURE_SOURCE_HASHES}
assert m._japan_recovery_accepted_fixture_passed(fixture,accepted_plan)
changed_fixture=dict(fixture,reviewedManifestSha256='0'*64)
assert not m._japan_recovery_accepted_fixture_passed(changed_fixture,accepted_plan)
with patch.object(m,'_japan_recovery_accepted_pricing_passed',return_value=True) as pricing:
 assert m.europe_local_pricing_passed({},accepted_plan)
 assert m.serving_pricing_compatibility_passed({},accepted_plan)
 assert pricing.call_count==2
without_policy=dict(accepted);del without_policy['japanCandidateWarmupPolicy']
assert m._japan_recovery_accepted_identity(without_policy)
assert not m.japan_candidate_policy(without_policy)
for field,value in [('retainedRuntime','0'*40),('runtimeSha','0'*40),('runtimeTree','0'*40),
                    ('runtimeDiffSha256','0'*64),('codeScope','unknown-scope'),
                    ('acceptancePolicy','unknown-policy')]:
 changed=dict(accepted);changed[field]=value
 assert not m._japan_recovery_accepted_identity(changed)
 assert not m.japan_combined_identity(changed)
 assert not m.japan_candidate_policy(changed)
changed=dict(accepted);changed['countAcceptance']='unknown-count'
assert not m._japan_recovery_accepted_identity(changed)
assert not m.japan_combined_identity(changed)
assert not m.japan_candidate_policy(changed)
changed=dict(accepted);changed['japanCandidateWarmupPolicy']='unknown-warmup'
assert m._japan_recovery_accepted_identity(changed)
assert not m.japan_candidate_policy(changed)
print(json.dumps({'passed':True,'runtimeSha':accepted['runtimeSha'],'unknownPlansRejected':True}))
`);
  assert.deepEqual(result,{passed:true,runtimeSha:'6721b3804bb3d0d5d5668678f90fc0f8b518bab3',unknownPlansRejected:true});
});

test('the host embeds only the exact reviewed candidate helper bytes',()=>{
  const source=readFileSync(hostPath,'utf8');
  const block=readFileSync(new URL('../scripts/catalog-next/japan-candidate-warmup-host.py',import.meta.url),'utf8');
  const prefix='# BEGIN EXACT C6 JAPAN CANDIDATE WARMUP\n',suffix='# END EXACT C6 JAPAN CANDIDATE WARMUP\n';
  assert.equal(source.split(prefix).length,2);assert.equal(source.split(suffix).length,2);
  assert.equal(source.split(prefix)[1].split(suffix)[0],block);
  const proc=readFileSync(new URL('../scripts/diagnostics/japan-private-count-proc.py',import.meta.url),'utf8');
  const procStart='# BEGIN EXACT C6 PRIVATE PROC OBSERVER fae7e06f561cd85f4c4534a5f17cd0a6939496bd89237a8b0bc7406beb1eb498\n';
  assert.equal(source.split(procStart).length,2);
  assert.equal(source.split(procStart)[1].split('# END EXACT C6 PRIVATE PROC OBSERVER\n')[0],proc);
});

test('fixed private SSR/count/LIST proxy only the authenticated global SSH peer, with finite transport deadlines',()=>{
  const result=python(String.raw`
class Sock:
 def settimeout(self,seconds):assert 0<seconds<=45
class Response:
 status=200
 def __init__(self,kind):self.closed=False;self.kind=kind
 def getheader(self,name,default=None):return ('text/html' if self.kind=='ssr' else 'application/json') if name=='Content-Type' else default
 def isclosed(self):return self.closed
 def read1(self,limit):assert 0<limit<=65536;self.closed=True;return b'<html>fixture</html>' if self.kind=='ssr' else b'{}'
observed=[];selected=None
class Connection:
 def __init__(self,hostname,port,timeout):
  assert hostname=='127.0.0.1' and port==3004 and timeout==m.JAPAN_CANDIDATE_HTTP_SECONDS[selected]
  self.sock=Sock()
 def request(self,method,route,headers):
  assert method=='GET' and headers['Host']=='avtocena.com' and headers['X-Real-IP']=='8.8.8.8'
  assert not any(k.lower() in ('cookie','authorization','x-forwarded-for') for k in headers)
  observed.append((selected,route))
 def getresponse(self):return Response(selected)
 def close(self):pass
with patch.object(m.http.client,'HTTPConnection',Connection),patch.dict(os.environ,{'SSH_CONNECTION':'8.8.8.8 1234 151.248.113.177 22'},clear=True):
 for selected in ('ssr','count','list'):
  raw,record=m.japan_candidate_http(3004,m.japan_candidate_route('combined',selected),selected)
  assert raw and record['httpStatus']==200 and record['bytes']==len(raw)
 for value in ('','8.8.8.8','not-an-ip 1 2 3','127.0.0.1 1 2 3','10.0.0.1 1 2 3'):
  os.environ['SSH_CONNECTION']=value
  refused(lambda:m.japan_candidate_http(3004,m.japan_candidate_route('base','count'),'count'))
 os.environ['SSH_CONNECTION']='8.8.8.8 1234 151.248.113.177 22'
 for port,route in ((3000,m.japan_candidate_route('base','count')),(3004,'https://avtocena.com/api/catalog/search'),(3004,'/api/catalog/search?market=japan&clientIp=8.8.4.4')):
  refused(lambda:m.japan_candidate_http(port,route,'count'))
assert len(observed)==3
assert m.JAPAN_CANDIDATE_HTTP_SECONDS=={'ssr':45,'count':15,'list':30}
print(json.dumps({'passed':True,'fixedRoutes':3,'invalidPeers':5}))
`);
  assert.deepEqual(result,{passed:true,fixedRoutes:3,invalidPeers:5});
});

test('ordinary SSR HTTP200 errors, stale/partial content and visitor refusal never become a warmup wait',()=>{
  const result=python(String.raw`
receipt={'kind':'list','table':'stats','outcome':'fresh'}
evidence={'version':1,'page':1,'afterSha256':m.sha(b''),'receipts':[receipt],'omitted':0}
def document(extra='',value=None):
 annotation=html.escape(json.dumps(value or evidence),quote=True)
 return ('<html><main class="ac-catalog-page ac-ajes-catalog" data-japan-source-receipts="'+annotation+'" '+extra+'></main></html>').encode()
m.japan_candidate_ssr(document())
for attr in ('data-japan-result-error="client_ip_missing"','data-japan-refresh-required="true"','data-japan-result-partial="true"','data-japan-result-stale="true"'):
 refused(lambda:m.japan_candidate_ssr(document(attr)))
for change in ({'omitted':1},{'page':2},{'afterSha256':'f'*64},{'receipts':[]},{'receipts':[dict(receipt,reason='visitor_restricted')]}):
 refused(lambda:m.japan_candidate_ssr(document(value=dict(evidence,**change))))
refused(lambda:m.japan_candidate_ssr(b'<main>error</main>'))
refused(lambda:m.japan_candidate_ssr(document()+document()))
print(json.dumps({'passed':True,'refused':11}))
`);
  assert.deepEqual(result,{passed:true,refused:11});
});

test('candidate start and ingress switch require the new policy and a sealed proof from the same unchanged private process',()=>{
  const result=python(String.raw`
row={'Id':'d'*64,'Image':plan['imageId'],'Config':{'Env':[]},'HostConfig':{},'Mounts':[],
 'State':{'Pid':123,'StartedAt':'2026-12-14T01:00:00Z','Running':True},'RestartCount':0}
identity=m.canonical_sha(m.protected_identity(row))
h=m.Host.__new__(m.Host);h.plan=dict(plan);del h.plan['japanCandidateWarmupPolicy']
refused(h.start)
with tempfile.TemporaryDirectory() as directory:
 h=m.Host.__new__(m.Host);h.initialize_session(plan);h.directory=Path(directory);h.functional_passed=True;h.timing_observed=True
 h.verify_candidate=lambda:copy.deepcopy(row)
 h.old_port=3000;h.port=3004;h.original=b'proxy_pass http://127.0.0.1:3000;'
 changes=[];h.replace_config=lambda before,after:changes.append((before,after))
 refused(lambda:h.switch())
 refused(lambda:h.switch({'japanCandidateWarmupSha256':'f'*64}))
 refused(lambda:h.japan_candidate({'step':'read_base'}))
 refused(lambda:h.japan_candidate({'step':'start_combined','clientIp':'8.8.8.8'}))
 checked=m.japan_candidate_time()
 def count(lane):
  total=98 if lane=='base' else 71
  summary={'total':total,'observedAt':checked,'stale':False,'upperBound':False}
  result={'url':m.japan_candidate_route(lane,'count'),'httpStatus':200,'mimeCategory':'json','bodySha256':'e'*64,
   'checkedAt':checked,'total':total,'countIncomplete':False,'itemRows':0,'countSummary':summary,'probes':1}
  if lane=='combined':result['requestedQueryHash']=m.JAPAN_COMBINED_QUERY_HASH
  return result
 def lane(name):
  c=count(name)
  return {'queryHash':m.japan_candidate_query_hash(name),'ssr':{'httpStatus':200,'mimeCategory':'html','bodySha256':'f'*64,'bytes':100},'count':c,
   'list':{'queryHash':m.japan_candidate_query_hash(name),'rows':24 if name=='base' else 10,'idsSha256':'1'*64,
    'total':c['total'],'countSummary':c['countSummary'],'hasMore':True,'nextCursorSha256':'2'*64,
    'pageCount':5 if name=='base' else None,'lastCursorSha256':'3'*64 if name=='base' else None,
    'classificationPassed':True,'sourceScopeComplete':True,'reads':2,'complete':True}}
 proof={'version':1,'kind':'japan-candidate-warmup-v1','policy':m.JAPAN_CANDIDATE_WARMUP_POLICY,'runtimeSha':plan['runtimeSha'],
  'controllerSha':plan['controllerSha'],'imageId':plan['imageId'],'nonceSha256':m.sha(plan['nonce'].encode()),'candidateSha256':identity,
  'startedAt':checked,'checkedAt':checked,'elapsedMs':0,'passed':True,'base':lane('base'),'combined':lane('combined'),
  'ingressSwitched':False,'postSwitchAcceptanceRequired':True}
 h.japan_candidate_proof=proof
 h.japan_candidate_state={'candidateSha256':identity,'started':m.time.monotonic(),'samples':[],'procSeal':None}
 count_reads=[]
 def fixed_count(port,route,kind):
  assert port==3004 and kind=='count'
  lane_name='combined' if route==m.japan_candidate_route('combined','count') else 'base'
  assert route==m.japan_candidate_route(lane_name,'count')
  expected=proof[lane_name]['count'];count_reads.append(lane_name)
  value={'ok':True,'total':expected['total'],'countSummary':expected['countSummary'],'countIncomplete':False,'items':[],
   'requestedQueryHash':m.japan_candidate_query_hash(lane_name)}
  return m.json_bytes(value),{'httpStatus':200,'mimeCategory':'json','bodySha256':'e'*64,'bytes':100}
 m.japan_candidate_http=fixed_count
 target=h.directory/'JAPAN_CANDIDATE_WARMUP.json';target.write_bytes(m.json_bytes(proof))
 # Scratch fixtures are owned by the runner, while production regular() keeps
 # its unchanged root-ownership check. This fixture isolates proof continuity.
 def fixture_regular(filename,maximum=None):
  assert filename==target and filename.is_file() and (maximum is None or filename.stat().st_size<=maximum)
 m.regular=fixture_regular
 args={'japanCandidateWarmupSha256':m.canonical_sha(proof)}
 refused(lambda:h.switch({'japanCandidateWarmupSha256':'4'*64}))
 row['State']['Pid']=124;refused(lambda:h.switch(args));row['State']['Pid']=123
 target.write_bytes(m.json_bytes(dict(proof,passed=False)));refused(lambda:h.switch(args));target.write_bytes(m.json_bytes(proof))
 assert changes==[]
 result=h.switch(args)
 assert result['switched'] is True and len(changes)==1 and b'127.0.0.1:3004;' in changes[0][1]
 assert h.japan_candidate_switch_sha==args['japanCandidateWarmupSha256']
 assert count_reads==['combined','base']
 refused(lambda:h.japan_candidate({'step':'seal'}))
 h.japan_candidate_switch_sha=None;refused(lambda:h.accept({}))
print(json.dumps({'passed':True,'switches':1,'publicChecksStillRequired':True}))
`);
  assert.deepEqual(result,{passed:true,switches:1,publicChecksStillRequired:true});
});

test('optional self alarm cannot replace the gate error during cleanup and restores the remaining outer timer',()=>{
  const result=python(String.raw`
original=object()
for cleanup_alarm in (False,True):
 for outcome in ('value','ordinary_error','deadline','control'):
  handlers=[];timers=[];fired=[False];clock=[100.0]
  def tick():clock[0]+=0.01;return clock[0]
  def set_timer(which,seconds):
   assert which==m.signal.ITIMER_REAL
   timers.append(seconds)
   if cleanup_alarm and seconds==0 and not fired[0]:
    fired[0]=True;raise m._JapanCandidateOptionalDeadline()
  def operation():
   if outcome=='ordinary_error':raise RuntimeError('private-error-must-not-escape')
   if outcome=='deadline':raise m._JapanCandidateOptionalDeadline()
   if outcome=='control':raise m.ReleaseError('china_host_terminated')
   return {'bounded':'value'}
  with patch.object(m.signal,'getitimer',return_value=(42.0,0.0)),patch.object(m.signal,'getsignal',return_value=original),\
       patch.object(m.signal,'signal',side_effect=lambda _,handler:handlers.append(handler)),\
       patch.object(m.signal,'setitimer',side_effect=set_timer),patch.object(m.time,'monotonic',side_effect=tick):
   if outcome=='control':
    try:m.japan_candidate_optional(operation)
    except m.ReleaseError as error:assert str(error)=='china_host_terminated'
    else:raise AssertionError('control signal swallowed')
   else:
    value=m.japan_candidate_optional(operation)
    assert value==({'bounded':'value'} if outcome=='value' and not cleanup_alarm else None)
  assert handlers[-1] is original and 0<timers[-1]<42.0
print(json.dumps({'passed':True,'cases':8}))
`);
  assert.deepEqual(result,{passed:true,cases:8});
});

test('a failed private HTTP keeps bounded unavailable observations before outer cleanup without masking the gate error',()=>{
  const result=python(String.raw`
row={'Id':'d'*64,'Image':plan['imageId'],'Config':{'Env':[]},'HostConfig':{},'Mounts':[],
 'State':{'Pid':123,'StartedAt':'2026-12-14T01:00:00Z','Running':True},'RestartCount':0}
h=m.Host.__new__(m.Host);h.initialize_session(plan);h.functional_passed=True;h.port=3004;h.spec={'HostConfig':{'Binds':[]}}
h.verify_candidate=lambda:copy.deepcopy(row)
def unavailable(*args,**kwargs):raise RuntimeError('private/path and raw error must not escape')
def failed_http(*args,**kwargs):raise m.ReleaseError('china_host_japan_candidate_http_deadline')
with patch.object(m,'jpc_bind',return_value=None),patch.object(m,'jpc_snapshot',side_effect=unavailable),\
     patch.object(m,'japan_candidate_http',side_effect=failed_http):
 try:h.japan_candidate({'step':'start_combined'})
 except m.ReleaseError as error:assert str(error)=='china_host_japan_candidate_http_deadline'
 else:raise AssertionError('failed HTTP accepted')
record=h.japan_candidate_failure
assert record['errorCode']=='china_host_japan_candidate_http_deadline' and record['ingressSwitched'] is False
assert [row['phase'] for row in record['samples']]==['before','failed']
assert all(row['state']=='unavailable' and row['observation'] is None for row in record['samples'])
assert 'private/path' not in json.dumps(record) and plan['nonce'] not in json.dumps(record)
assert h.switched is False and h.accepted is False and m.signal.getitimer(m.signal.ITIMER_REAL)==(0.0,0.0)
print(json.dumps({'passed':True,'samples':len(record['samples']),'sourceErrorPreserved':True}))
`);
  assert.deepEqual(result,{passed:true,samples:2,sourceErrorPreserved:true});
});

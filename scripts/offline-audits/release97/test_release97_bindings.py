#!/usr/bin/env python3
"""Synthetic binding negatives; no synthetic object is publication evidence."""
import argparse,hashlib,json,pathlib,tempfile
import offline_release_audit as a
import finalize_invocation as f

def seed():
 marker=f.serialize({'version':1,'operation':'activate-china-photo-code','approvedSourceSha':a.CONTROLLER})
 blob=hashlib.sha1(b'blob '+str(len(marker)).encode()+b'\0'+marker).hexdigest()
 commit={'sha':'1'*40,'tree':{'sha':'2'*40},'parents':[{'sha':a.CONTROLLER}]}
 compare={'base_commit':{'sha':a.CONTROLLER},'merge_base_commit':{'sha':a.CONTROLLER},'total_commits':1,
  'commits':[{'sha':commit['sha']}],'status':'ahead','files':[{'filename':f.MARKER_PATH,'status':'modified','sha':blob}]}
 run={'id':999999,'run_number':97,'run_attempt':1,'head_sha':commit['sha'],'head_branch':'main','event':'push',
  'path':'.github/workflows/catalog-next-china-photo-release.yml','repository':{'id':1289722938,'full_name':'jeep-jim/AvtoCena'},
  'status':'in_progress','conclusion':None,'created_at':'2026-12-03T05:00:00Z','updated_at':'2026-12-03T05:00:01Z'}
 counts={'tests':100,'pass':69,'fail':0,'cancelled':0,'skipped':31,'todo':0}
 ci={'version':1,'kind':'release97-required-ci-proof-v1','passed':True,'controllerSha':a.CONTROLLER,'runtimeSha':a.RUNTIME,
  'runId':a.CI_RUN,'runNumber':a.CI_NUMBER,'attempt':1,'nativeConclusion':'success','completedAt':'2026-12-03T04:59:00Z',
  'steps':52,'successfulSteps':45,'skippedSteps':7,'controllerTests':counts,
  'runtimeTests':{**counts,'pass':100,'skipped':0},'fixture':{'passed':True,'runtimeSha':a.RUNTIME,'runtimeTree':a.RUNTIME_TREE,
   'reports':11,'cases':82,'pngs':77,'fixtureProofSha256':'a'*64},'fullyDecodedPngs':77,
  'actualFixtureArchive':{'files':90,'sha256':'b'*64,'bytes':100},
  'filterFixture':{'version':1,'kind':'catalog-filter-persistence-offline-proof-v1','passed':True,
   'runtimeSha':a.RUNTIME,'runtimeTree':a.RUNTIME_TREE,'sourceHashes':dict(a.filter_audit.SOURCE_HASHES),
   'sourceFiles':6,'cases':4,'checks':30,'fullyDecodedPngs':4,'pageErrors':0,'externalRequests':0,
   'localFixtureApiRequests':[2,2,0,0],'reportSha256':'d'*64,
   'screenshots':[{'name':name,'width':size[0],'height':size[1],'sha256':'e'*64,'bytes':100}
    for name,size in a.filter_audit.PNG_NAMES.items()]},
  'actualFilterFixtureArchive':{'files':5,'sha256':'b'*64,'bytes':100},'totalFullyDecodedPngs':81,
  'inputHashes':dict.fromkeys(['run','jobs','artifacts','log','fixtures-zip','filter-fixtures-zip'],'b'*64)}
 return commit,compare,marker,run,ci,'2026-12-03T05:00:02Z'

def rejection(call,label,results):
 try:call()
 except a.Rejected as e:results.append({'name':label,'rejected':True,'errorCode':str(e)});return
 raise AssertionError('negative_not_rejected:'+label)

def set_binding(root,binding):
 a.BASE=root;a.BINDING=binding;a.MARKER=binding['markerSha'];a.MARKER_TREE=binding['markerTree'];a.RUN=binding['runId']
 a.EXPECTED_GENERATION=binding['generation'];a.NATIVE_BASELINE_SHA=binding['nativeBaselineSha256']

def freeze_seed(root):
 c,co,m,r,ci,now=seed();review=f.check_native(c,co,m,r,ci,now)
 template={'release97ExpectedStepSequence':[{'name':'synthetic step','conclusion':'success'}]}
 baseline={'controllerSha':a.CONTROLLER,'release97ExpectedStepSequence':template['release97ExpectedStepSequence'],
  'markerNativeReview':review,'initialNativeRun':r,'requiredCi':{'runId':a.CI_RUN,'headSha':a.CONTROLLER,'conclusion':'success',
  'completedAt':ci['completedAt'],'controllerTests':ci['controllerTests'],'proofSha256':a.digest(f.serialize(ci))}}
 gen={'generationId':'gen_china_1_1','generationManifestSha256':'c'*64,'sourceObservedAt':'2026-12-03T04:00:00Z','sourceCursor':1}
 binding={'version':1,'kind':'release97-invocation-binding-v1','ready':True,'controllerSha':a.CONTROLLER,'runtimeSha':a.RUNTIME,
  'runNumber':97,'attempt':1,'markerSha':c['sha'],'markerTree':c['tree']['sha'],'runId':r['id'],
  'nativeBaselineSha256':a.digest(f.serialize(baseline)),'generation':gen,'frozenBeforeEvaluatingOutcome':True}
 for name in a.CORE_FILES:(root/name).write_bytes(b'synthetic binding fixture\n')
 for name,data in [('native-baseline-template.json',template),('frozen-native-baseline.json',baseline),('release97-binding.json',binding),('required-ci-proof.json',ci)]:
  (root/name).write_bytes(f.serialize(data))
 prepared={'controllerSha':a.CONTROLLER,'runtimeSha':a.RUNTIME,'readyForInvocationBinding':True,'preparedAt':'2026-12-03T04:58:00Z',
  'files':{name:a.digest(a.raw(root/name)) for name in a.CORE_FILES}}
 (root/'PREPARED.json').write_bytes(f.serialize(prepared))
 frozen={'version':1,'kind':'release97-auditor-freeze-v1','ready':True,'frozenBeforeEvaluatingOutcome':True,'frozenAt':now,
  'controllerSha':a.CONTROLLER,'runtimeSha':a.RUNTIME,'markerSha':c['sha'],'markerTree':c['tree']['sha'],'runId':r['id'],
  'runNumber':97,'attempt':1,'preparedCoreSha256':a.digest(a.raw(root/'PREPARED.json')),
  'files':{x.name:a.digest(x.read_bytes()) for x in root.iterdir()}}
 (root/'FREEZE.json').write_bytes(f.serialize(frozen));set_binding(root,binding)
 return binding,baseline,frozen,a.digest(a.raw(root/'FREEZE.json'))

def main():
 p=argparse.ArgumentParser();p.add_argument('--output',required=True);args=p.parse_args();results=[]
 f.check_native(*seed());f.check_ci(seed()[4])
 native_cases=[
  ('wrong marker parent',lambda c,co,m,r,ci:c['parents'][0].update(sha='3'*40)),
  ('second marker parent',lambda c,co,m,r,ci:c['parents'].append({'sha':'3'*40})),
  ('extra marker path',lambda c,co,m,r,ci:co['files'].append(dict(co['files'][0]))),
  ('wrong marker blob',lambda c,co,m,r,ci:co['files'][0].update(sha='3'*40)),
  ('wrong compare base',lambda c,co,m,r,ci:co['base_commit'].update(sha='3'*40)),
  ('wrong compare head',lambda c,co,m,r,ci:co['commits'][0].update(sha='3'*40)),
  ('wrong native head',lambda c,co,m,r,ci:r.update(head_sha='3'*40)),
  ('native rerun',lambda c,co,m,r,ci:r.update(run_attempt=2)),
  ('wrong native run number',lambda c,co,m,r,ci:r.update(run_number=95)),
  ('foreign native repository',lambda c,co,m,r,ci:r['repository'].update(id=1)),
  ('non-push invocation',lambda c,co,m,r,ci:r.update(event='workflow_dispatch')),
  ('already successful native outcome',lambda c,co,m,r,ci:r.update(status='completed',conclusion='success')),
  ('already failed native outcome',lambda c,co,m,r,ci:r.update(status='completed',conclusion='failure')),
  ('CI completed after release',lambda c,co,m,r,ci:ci.update(completedAt='2026-12-03T05:00:03Z')),
 ]
 for label,mutate in native_cases:
  c,co,m,r,ci,now=seed();mutate(c,co,m,r,ci)
  rejection(lambda:f.check_native(c,co,m,r,ci,now),label,results)
 for label,mutate in [('foreign CI head',lambda c:c.update(controllerSha='3'*40)),('failed CI proof',lambda c:c.update(nativeConclusion='failure')),
  ('failed controller tests',lambda c:c['controllerTests'].update(fail=1)),('partial PNG proof',lambda c:c.update(fullyDecodedPngs=76)),
  ('different fixture counts',lambda c:c['fixture'].update(cases=81)),
  ('different filter source',lambda c:c['filterFixture']['sourceHashes'].update({'apps/web/components/catalog/CatalogFilters.tsx':'f'*64})),
  ('missing filter case',lambda c:c['filterFixture'].update(cases=3)),
  ('missing filter check',lambda c:c['filterFixture'].update(checks=29)),
  ('filter external requests',lambda c:c['filterFixture'].update(externalRequests=1)),
  ('filter page error',lambda c:c['filterFixture'].update(pageErrors=1)),
  ('filter duplicate screenshot',lambda c:c['filterFixture']['screenshots'].__setitem__(1,dict(c['filterFixture']['screenshots'][0]))),
  ('filter extra archive file',lambda c:c['actualFilterFixtureArchive'].update(files=6)),
  ('filter archive hash mismatch',lambda c:c['inputHashes'].update({'filter-fixtures-zip':'f'*64}))]:
  ci=seed()[4];mutate(ci);rejection(lambda:f.check_ci(ci),label,results)
 originals={k:getattr(a,k) for k in ['BASE','BINDING','MARKER','MARKER_TREE','RUN','EXPECTED_GENERATION','NATIVE_BASELINE_SHA']}
 try:
  with tempfile.TemporaryDirectory(prefix='release97-binding-positive-') as t:
   b,n,fr,h=freeze_seed(pathlib.Path(t));a.validate_final_freeze(h)
  cases=[('unbound invocation','binding',lambda b:b.update(ready=False)),
   ('wrong bound runtime','binding',lambda b:b.update(runtimeSha='3'*40)),
   ('wrong bound controller','binding',lambda b:b.update(controllerSha='3'*40)),
   ('wrong bound attempt','binding',lambda b:b.update(attempt=2)),
   ('missing external freeze hash','hash',lambda h:None),('wrong external freeze hash','hash',lambda h:'0'*64),
   ('changed frozen core file','file',lambda root:(root/'audit-evidence.mjs').write_bytes(b'changed')),
   ('changed native baseline','file',lambda root:(root/'frozen-native-baseline.json').write_bytes(b'changed')),
   ('wrong frozen marker tree','freeze',lambda fr:fr.update(markerTree='3'*40)),
   ('wrong frozen run number','freeze',lambda fr:fr.update(runNumber=95)),
   ('changed prepared core binding','freeze',lambda fr:fr.update(preparedCoreSha256='0'*64))]
  for label,kind,mutate in cases:
   with tempfile.TemporaryDirectory(prefix='release97-binding-negative-') as t:
    root=pathlib.Path(t);b,n,fr,h=freeze_seed(root)
    if kind=='binding':mutate(b);set_binding(root,b)
    elif kind=='hash':h=mutate(h)
    elif kind=='file':mutate(root)
    else:mutate(fr);(root/'FREEZE.json').write_bytes(f.serialize(fr));h=a.digest(a.raw(root/'FREEZE.json'))
    rejection(lambda:a.validate_final_freeze(h),label,results)
 finally:
  for k,v in originals.items():setattr(a,k,v)
 output={'version':1,'kind':'release97-binding-regression-probes-v1','passed':True,'syntheticBindingPositive':True,
  'syntheticObjectsAreNotReleaseEvidence':True,'negativeCasesRejected':len(results),'results':results}
 with pathlib.Path(args.output).open('x') as out:out.write(json.dumps(output,indent=2)+'\n')
 print(json.dumps({'passed':True,'negativeCasesRejected':len(results),'syntheticBindingPositive':True}))
if __name__=='__main__':main()

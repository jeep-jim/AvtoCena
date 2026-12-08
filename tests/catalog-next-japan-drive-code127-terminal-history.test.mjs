import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const hostFile = fileURLToPath(new URL('../scripts/catalog-next/release-host.py', import.meta.url));
// Exact public CODE127/run48035574742 artifact16157559251 JSON bytes and the
// approved 8539 serving plan, gzip-compressed to keep this fixture self-contained.
// No Git history, network, native checkout, image archive, or downloaded code is
// needed by early CI. Private state/nonces, Docker, and host filesystem are synthetic.
const fixture = {"image":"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","storage":"H4sIAAAAAAACA7VTwW7bMAy99yuKnNdMlCiJ6rEYBuy69QcoiWqMJnZgO8WKov8+2snW9AN2IuRHPsnvPb7d3N5uXmScuqHf3N/Cl+X83PVVD5uy63q+6w78JHfTPIxLfYHN2rN+/bG2TTu2PtxXsojExYlBSZRIALmSJJOakVrAFykheGSHOQZ0nFoDh9GEWH2VM28Z+tY9/Vop1zcI61TiaK0EbGCBjA2lIAVPzTBSK0mboLJvyWTPJUcOVFuFRC6eWcdhmL9PH6wO0XgkSNoV9LElcGH0UiN5DFpStsFFo2isLWCo1rvGtYmxIuTOrMc9z20YDwvjvutPv7/yoQY8gwfuuybT/H80mqWfH15nmZTc+uRMMGBW8NQfuTxL/YsCxATkwdsVnoeZ9/8wdIQJIJyx8dTP3UFUpuXJPhKJoey4BGuLF1VIdVMJqhWI5JCLWL7k4TL7OIoswzlGCGArKknKBL56cMa3QmhirYXICqNtn4a/da1deZQtqpcpqCZ6PcZgSkpELrPTAORMVWOREvqmxieVVtSbGLlRTqZcqHnUFL/ItVbWEplr8CptGYJmoaWCTNGn0pxB8BHb4hlAMw5sKrFk1DSqOsTYSijqJZJ17Wo3fkqR7jh/cAOGaGO0DkUZm7fFgUZBVY2tSswNvdMoJ0Cq4IhFmJQ11pAohHrROZ+6fZVRCd/0+Gl5NzZtYXvOpgJ11F9bGjeD1j2/tukz9Ph6XL3qhu2SKO56Get26vk47YZ5lnGry64D7zfvN38AK0SYwygEAAA=","serving":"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"};
const harness = String.raw`import base64,copy,gzip,importlib.util,json,os,pathlib,stat,sys,tempfile,types
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
case=sys.argv[2]
code127=True
fixture=json.load(sys.stdin)
image_receipt_raw=gzip.decompress(base64.b64decode(fixture['image']))
storage_raw=gzip.decompress(base64.b64decode(fixture['storage']))
serving_raw=gzip.decompress(base64.b64decode(fixture['serving']))
assert len(image_receipt_raw)==60841 and m.sha(image_receipt_raw)=='1467277234e157f52c318acca47fde7bf453c9c9148d138aeea88487d69866d1'
assert m.sha(storage_raw)=='3ad5d761903b60e756df9e3cd411aa3160d488c217c9f0d30a1482c47826ed19'
assert m.sha(serving_raw)=='b63a5c6bdfe3dd2e0fb9f5b5d8b410a2ac1a3cac8d58685dee410d5a1bbdb0e5'
image_receipt=json.loads(image_receipt_raw);storage_proof=json.loads(storage_raw);serving=json.loads(serving_raw)
assert m.canonical_sha(serving)==m.JAPAN_DRIVE_CODE127_SERVING_PLAN_SHA256
assert m.JAPAN_DRIVE_CODE127_APPROVED_SOURCE_SHA=='8539356dbc21f531a143b409c262c42b74cab799'
assert m.JAPAN_DRIVE_CODE127_OWNER=={'runId':'48035574742','attempt':'1','revision':'d75abd012909dcd27c3f745c4c83f9fd577742e7'}
assert image_receipt['georgiaLocalReviewedSource']==m.JAPAN_DRIVE_CODE127_SOURCE_PROOF
assert image_receipt['runtimeFiles']==serving['runtimeFiles'] and len(image_receipt['runtimeFiles'])==128
assert storage_proof['imageReceiptSha256']==m.sha(image_receipt_raw)
# Model the next active, direct-f0 candidate without changing the historical
# constants. No test grants deployment permission to the failed CODE127 image.
m.JAPAN_DRIVE_EXACT_SOURCE_PROOF={**m.JAPAN_DRIVE_EXACT_SOURCE_PROOF,
 'runtimeSha':'7'*40,'runtimeTree':'8'*40,'runtimeDiffSha256':'9'*64}
assert m.japan_drive_binding_ready()
active_japan_profile=copy.deepcopy(m.JAPAN_DRIVE_EXACT_SOURCE_PROOF)
rollback=True
if case=='strict_deploy':case='already_absent'
def forbidden(*a,**k):raise AssertionError('external I/O forbidden')
def refused(fn,part=None):
 try:fn()
 except m.ReleaseError as error:
  if part is not None:assert part in str(error),str(error)
 else:raise AssertionError('required refusal')
def obs(value,name):
 return {'found':True,'etag':'"'+name+'"','sha256':m.canonical_sha(value),'value':copy.deepcopy(value)}
policy=pathlib.Path(sys.argv[1]).parent.parent/'regcloud-release-retention.py'
policy_raw=policy.read_bytes()
assert m.sha(policy_raw)==m.APP_IMAGE_RETENTION_POLICY_SHA256
with tempfile.TemporaryDirectory() as temp:
 root=pathlib.Path(temp);root.chmod(0o700);m.BASE=root/'releases';m.BASE.mkdir(mode=0o700)
 m.CONFIG=root/'nginx';m.CONFIG.write_bytes(b'location / {\n proxy_pass http://127.0.0.1:3004;\n}\n')
 original_ingress=m.CONFIG.read_bytes()
 locks={}
 for name in ('avtocena-staging-prepare','avtocena-runtime-change'):
  locks['/run/lock/'+name+'.lock']=root/(name+'.lock');locks['/run/lock/'+name+'.lock'].write_bytes(b'')
 real_open=m.os.open
 m.os.open=lambda name,*a,**kw:real_open(locks.get(str(name),name),*a,**kw)
 real_fstat=m.os.fstat;lock_inodes={(p.stat().st_dev,p.stat().st_ino) for p in locks.values()}
 def fstat(fd):
  value=real_fstat(fd)
  if (value.st_dev,value.st_ino) in lock_inodes:
   return types.SimpleNamespace(**{key:0 if key=='st_uid' else getattr(value,key) for key in dir(value) if key.startswith('st_')})
  return value
 m.os.fstat=fstat
 def regular(p,maximum=None):
  value=p.lstat()
  m.need(p.resolve().is_relative_to(root) and stat.S_ISREG(value.st_mode) and value.st_nlink==1 and not p.is_symlink(),'fixture_regular')
  if maximum is not None:m.need(value.st_size<=maximum,'fixture_size')
  return value
 m.regular=regular
 m.private_directory=lambda p:m.need(p.resolve().is_relative_to(root) and p.is_dir() and not p.stat().st_mode&0o022,'fixture_directory')
 m.subprocess.run=forbidden
 retained_runtime=image_receipt['retainedRuntime'] if code127 else 'b'*40
 m.health=lambda port,runtime:m.need(port==3004 and runtime==retained_runtime,'fixture_health')
 pricing=image_receipt['pricingRuntimeSha'] if code127 else 'c'*40
 baseline='32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59'
 def write(p,raw):
  p.write_bytes(raw);p.chmod(0o400)
 def rewrite(p,raw):
  p.chmod(0o600);write(p,raw)
 def descriptor(name,raw):
  return {'name':name,'bytes':len(raw),'sha256':baseline if name=='accepted-speed-baseline.json' else m.sha(raw),
   'compressedBytes':len(raw)+10,'compressedSha256':'d'*64}
 def deployment(runtime,image,run,nonce,previous=None,failed=False,source=None):
  directory=m.BASE/runtime/'china-next'/nonce;directory.mkdir(mode=0o700,parents=True)
  for p in (directory.parent.parent,directory.parent):p.chmod(0o700)
  (directory/'generation').mkdir(mode=0o700)
  generation={'version':1,'kind':'china-local-generation-v1','market':'china','generationId':'gen_china_'+str(run)+'_1',
   'runtimeSha':pricing,'prepared':True,'rows':10,'source':{'cursor':run,'sourceObservedAt':'2026-11-26T00:00:00Z'}}
  if source is not None:generation=copy.deepcopy(source['generation'])
  raw=m.json_bytes(generation);manifest_sha=m.sha(raw)
  mode='code-update' if failed else 'generation-update' if previous else None
  plan={'version':1,'market':'china','retainedRuntime':previous['value']['current']['runtimeSha'] if previous else m.RETAINED,
   'runtimeSha':runtime,'pricingRuntimeSha':pricing,'runtimeTree':'d'*40,'controllerSha':'e'*40,'runtimeDiffSha256':'f'*64,
   'servingCalculationVersion':m.CALCULATION,'generationId':generation['generationId'],'generationManifestSha256':manifest_sha,
   'privateGenerationReceiptSha256':source['reference']['receiptSha256'] if source else m.sha(('receipt'+str(run)).encode()),
   'sourceDescriptorSha256':source['reference']['sourceDescriptorSha256'] if source else m.sha(('source'+str(run)).encode()),
   'imageId':image,'nonce':nonce}
  if mode:
   plan.update(mode=mode,previousAcceptedState=copy.deepcopy(previous['value']),previousAcceptedETag=previous['etag'],
    previousAcceptedStateSha256=previous['sha256'])
  if failed:plan.update(codeScope=m.PHOTO_CODE_SCOPE,codeSourcePlanSha256=m.sha((source['directory']/'PLAN.json').read_bytes()),
    codeSourceOracleSha256=m.sha((source['directory']/'acceptance.json').read_bytes()))
  if failed and code127:
   # Actual old runtime/build bytes; only the private state/nonce/data records are synthetic.
   plan.update(runtimeTree=image_receipt['runtimeTree'],runtimeDiffSha256=image_receipt['runtimeDiffSha256'],
    controllerSha='d75abd012909dcd27c3f745c4c83f9fd577742e7',codeScope='catalog-georgia-local-v1',
    acceptancePolicy='georgia-functional-observed-timing-v1',codeImageStorageProof=copy.deepcopy(storage_proof),
    georgiaTarget={'generationId':'gen_georgia_124_1','manifestSha256':'a'*64},
    preservedGreenTarget={'generationId':'gen_green_124_1','manifestSha256':'a'*64},
    preservedKoreaTarget={'generationId':'gen_korea_100_1','manifestSha256':'b'*64},
    preservedUaeTarget={'generationId':'gen_uae_100_1','manifestSha256':'c'*64},
    georgiaBundledKnowledge={'version':1,'kind':'georgia-accepted-bundled-knowledge-v1',
     'runtimeSha':m.GEORGIA_BUNDLED_RUNTIME,'runtimeTree':m.GEORGIA_BUNDLED_RUNTIME_TREE,
     'imageId':m.JAPAN_DRIVE_CODE127_RETAINED_IMAGE,
     'gitInventorySha256':m.GEORGIA_BUNDLED_GIT_INVENTORY_SHA256,'receiptSha256':'a'*64,
     'files':250,'bytes':250,'verifiedArchiveFiles':270,'verifiedArchiveBytes':270,'archivesRead':7,
     'rootFilesystemReadOnly':False,'mountOverridesPresent':False,'filesystemEqualityVerified':True})
  files={}
  for name in m.described_files(plan):
   files[name]=image_receipt_raw if failed and code127 and name=='image-receipt.json' else raw if name=='GENERATION.json' else ('immutable '+str(run)+' '+name).encode()
   write((directory/'generation' if name in m.GENERATION_FILES else directory)/name,files[name])
  plan['files']=[descriptor(name,content) for name,content in files.items()]
  if failed and code127:
   # The large archive is already retired; preserve its genuine descriptor without creating it.
   archive=next(row for row in plan['files'] if row['name']=='image.tar')
   archive.update(bytes=image_receipt['bytes'],sha256=image_receipt['sha256'])
  plan_raw=m.json_bytes(plan);write(directory/'PLAN.json',plan_raw)
  if failed and code127:
   refused(lambda:m.validate_plan(plan),'georgia_code_identity')
   refused(lambda:m.validate_plan({**plan,'terminal_japan_drive':True}),'georgia_code_identity')
   refused(lambda:m.validate_terminal_rollback_plan(plan),'japan_code127_terminal_history_owner')
  else:m.validate_plan(plan)
  reference={'market':'china','generationId':generation['generationId'],
   'owner':copy.deepcopy(source['reference']['owner']) if source else {'runId':str(run),'attempt':'1','revision':runtime},
   'receiptSha256':plan['privateGenerationReceiptSha256'],'sourceDescriptorSha256':plan['sourceDescriptorSha256'],
   'generationManifestSha256':manifest_sha,'sourceCursor':generation['source']['cursor'],
   'sourceObservedAt':generation['source']['sourceObservedAt'],'runtimeSha':runtime,'pricingRuntimeSha':pricing,'imageId':image}
  if not failed:
   speed=m.json_bytes({'release':runtime,'passed':True,'browserPassed':True,'speedGuard':{'passed':True}})
   detail=m.json_bytes({'kind':'china-browser-details-v1','release':runtime,'nonce':nonce,'passed':True,
    'generationManifestSha256':manifest_sha,'precedingSpeedReportSha256':m.sha(speed)})
   write(directory/'BROWSER_SPEED.json',speed);write(directory/'BROWSER_DETAILS.json',detail)
   receipt={'version':1,'kind':'china-host-acceptance-v1','release':runtime,'pricingRuntimeSha':pricing,'imageId':image,
    'generationId':reference['generationId'],'generationManifestSha256':manifest_sha,
    'privateGenerationReceiptSha256':reference['receiptSha256'],'sourceDescriptorSha256':reference['sourceDescriptorSha256'],
    'sourceCursor':reference['sourceCursor'],'sourceObservedAt':reference['sourceObservedAt'],'nonce':nonce,
    'acceptedAt':'2026-11-26T01:00:00Z','retainedContainerId':'0'*64,
    'browser':{'release':runtime,'nonce':nonce,'passed':True,'functionalPassed':True,'speedPassed':True,
     'reportSha256':m.sha(speed+detail),'speedReportSha256':m.sha(speed),'detailsReportSha256':m.sha(detail)}}
   if previous:receipt.update(retainedImageId=previous['value']['current']['imageId'])
   receipt_raw=m.json_bytes(receipt);write(directory/'ACCEPTED.json',receipt_raw)
   reference['proof']={'kind':'china-accepted-proof-v1','hostReceiptBase64':base64.b64encode(receipt_raw).decode(),
    'hostReceiptSha256':m.sha(receipt_raw)}
  return {'reference':reference,'directory':directory,'nonce':nonce,'plan':plan,'generation':generation}
 image_a='sha256:f46f9894861ebc10842cd8713612782c0facbec0782120f39d098841c1ce5c60';image_b=m.JAPAN_DRIVE_CODE127_RETAINED_IMAGE
 image_f=image_receipt['imageId'] if code127 else 'sha256:'+'3'*64
 if case=='shared_image':image_a=image_b
 a=deployment('eaf038b01410a29b6f209473ce8eec7b06fd3130',image_a,101,'1'*32)
 b=deployment(retained_runtime,image_b,102,'2'*32)
 # An already accepted historical B and its rollback A; the new C is the exact
 # successor whose plan/private intent bind this complete observation.
 previous={'version':1,'kind':'china-accepted-state-v1','market':'china','revision':3,'current':b['reference'],
  'rollback':a['reference'],'pending':None,'commit':{'nonce':b['nonce'],'acceptedAt':'2026-11-26T01:00:00Z','intentSha256':'4'*64}}
 previous=obs(previous,'before')
 target=deployment(image_receipt['runtimeSha'] if code127 else 'f'*40,image_f,102,'4'*32,previous,True,b) if rollback else a
 current=b if rollback else deployment(retained_runtime,image_b,103,'3'*32,previous)
 candidate=copy.deepcopy(target['reference'] if rollback else current['reference']);candidate.pop('proof',None)
 pending={'version':1,'kind':'china-publication-intent-v1','market':'china','revision':4,
  'owner':copy.deepcopy(m.JAPAN_DRIVE_CODE127_OWNER),'createdAt':'2026-11-26T01:00:00Z',
  'nonce':target['nonce'] if rollback else current['nonce'],'candidate':candidate,'previous':previous,'status':'pending','resolution':None}
 if rollback:
  pending['transition']='code-update'
  receipt={'version':1,'kind':'china-host-rollback-v1','release':candidate['runtimeSha'],'nonce':target['nonce'],
   'pricingRuntimeSha':pricing,'generationId':candidate['generationId'],'generationManifestSha256':candidate['generationManifestSha256'],
   'privateGenerationReceiptSha256':candidate['receiptSha256'],'sourceDescriptorSha256':candidate['sourceDescriptorSha256'],
   'imageId':candidate['imageId'],'previousAcceptedETag':previous['etag'],'previousAcceptedStateSha256':previous['sha256'],
   'retainedRuntimeSha':b['reference']['runtimeSha'],'retainedImageId':b['reference']['imageId'],
   'retainedContainerId':'5'*64,'rolledBackAt':'2026-11-26T01:00:00Z',
   'retainedRunning':True,'candidateRemoved':True,'ingressRestored':True}
  rollback_raw=m.json_bytes(receipt);write(target['directory']/'ROLLED_BACK.json',rollback_raw)
  cleanup={'version':1,'kind':'china-failed-code-bulk-cleanup-v1','runtimeSha':candidate['runtimeSha'],'nonce':target['nonce'],
   'planSha256':m.file_sha(target['directory']/'PLAN.json'),'rollbackSha256':m.sha(rollback_raw),
   'completed':True,'protectedDeploymentsPreserved':True,'imagesDeleted':0,'directoriesDeleted':0}
  write(target['directory']/'FAILED_CODE_CLEANUP.json',m.json_bytes(cleanup))
  state={**previous['value'],'revision':5,'pending':None}
  accepted=obs(state,'accepted')
  intent={**pending,'status':'aborted','resolution':{'kind':'rolled_back','at':'2026-11-26T01:00:00Z',
   'acceptedETag':accepted['etag'],'acceptedSha256':accepted['sha256'],'hostReceiptSha256':None,
   'rollbackProof':{'kind':'china-rollback-proof-v1','hostRollbackBase64':base64.b64encode(rollback_raw).decode(),
    'hostRollbackSha256':m.sha(rollback_raw)}}}
  protected=[b,a]
 else:
  state={'version':1,'kind':'china-accepted-state-v1','market':'china','revision':5,'current':current['reference'],
   'rollback':b['reference'],'pending':None,'commit':{'nonce':current['nonce'],'acceptedAt':'2026-11-26T01:00:00Z',
    'intentSha256':m.canonical_sha(pending),'previousETag':previous['etag'],'previousStateSha256':previous['sha256']}}
  accepted=obs(state,'accepted')
  intent={**pending,'status':'committed','resolution':{'kind':'accepted','at':'2026-11-26T01:00:00Z',
   'acceptedETag':accepted['etag'],'acceptedSha256':accepted['sha256'],
   'hostReceiptSha256':current['reference']['proof']['hostReceiptSha256']}}
  protected=[current,b]
 publication={'accepted':accepted,'intent':obs(intent,'intent')}
 original_publication=copy.deepcopy(publication)
 if code127:
  refused(lambda:m.read_outcome({'runtimeSha':target['reference']['runtimeSha'],'nonce':target['nonce']},verify_current=False),'georgia_code_identity')
 for file in target['plan']['files']:
  if file['name'] in m.HOST_BULK_FILES:
   (target['directory'] if file['name']=='image.tar' else target['directory']/'generation').joinpath(file['name']).unlink()
 def container(ref,nonce,identity,port,running=True):
  return {'Id':identity,'Image':ref['imageId'],'Config':{'Labels':{'avtocena.china.nonce':nonce},
   'Env':['AVTOCENA_RELEASE_SHA='+ref['runtimeSha'],'AVTOCENA_CALCULATION_VERSION='+m.CALCULATION,
    'CATALOG_CHINA_LOCAL_RUNTIME_SHA='+ref['pricingRuntimeSha'],'CATALOG_CHINA_LOCAL_MANIFEST_SHA256='+ref['generationManifestSha256'],
    'CATALOG_CHINA_LOCAL_GENERATION_DIR='+m.GENERATION_MOUNT]},
   'HostConfig':{'PortBindings':{'3000/tcp':[{'HostPort':str(port)}]}},
   'Mounts':[{'Source':str(m.BASE/ref['runtimeSha']/'china-next'/nonce/'generation'),'Destination':m.GENERATION_MOUNT,'Type':'bind','RW':False}],
   'State':{'Running':running,'Pid':100 if running else 0,'StartedAt':'2026-11-26T01:00:00Z'},'RestartCount':0}
 containers={}
 for index,item in enumerate(protected):
  identity=str(index+5)*64
  containers[identity]=container(item['reference'],item['nonce'],identity,3004+index)
 def image(ref):
  return {'Id':ref['imageId'],'Os':'linux','Architecture':'amd64','Size':900000000,
   'Config':{'Labels':{'org.opencontainers.image.revision':ref['runtimeSha'],
    'org.opencontainers.image.source':'https://github.com/jeep-jim/AvtoCena','avtocena.application':'web'}},
   'RepoTags':['avtocena-china-runtime:'+ref['runtimeSha']+'-'+'e'*12],
   'RepoDigests':['avtocena-china-runtime@'+ref['imageId']]}
 images={item['reference']['imageId']:image(item['reference']) for item in [a,b,target]}
 deletes=[];free=[1000]
 def docker(method,url,*args,**kwargs):
  if method=='GET' and url=='/containers/json?all=1':return [{'Id':key} for key in containers]
  if method=='GET' and url.startswith('/containers/'):return copy.deepcopy(containers[url.split('/')[2]])
  if method=='GET' and url=='/images/json?all=1':return [{'Id':key} for key in images]
  if method=='GET' and url.startswith('/images/'):
   key=url.split('/')[2]
   if key not in images:raise m.ReleaseError('china_host_docker_http_404')
   value=copy.deepcopy(images[key])
   if case=='wrong_id' and key==target['reference']['imageId']:value['Id']='sha256:'+'9'*64
   return value
  if method=='DELETE':
   expected='/images/'+target['reference']['imageId']+'?force=false&noprune=true'
   assert url==expected,(method,url);deletes.append(url);assert len(deletes)==1
   if case!='delete_unconfirmed':
    del images[target['reference']['imageId']];free[0]+=37
   if case=='delete_lost':raise m.ReleaseError('china_host_docker_http_500')
   return [{'Deleted':target['reference']['imageId']}]
  raise AssertionError('unapproved Docker request: '+method+' '+url)
 m.docker=docker
 m.os.statvfs=lambda _:types.SimpleNamespace(f_bavail=free[0],f_frsize=1)
 target_id=target['reference']['imageId']
 if case=='already_absent':images.pop(target_id)
 if case=='stopped_container':
  ref=target['reference'];identity='7'*64
  containers[identity]=container(ref,'9'*32,identity,3009,False)
 if case=='legacy_tag':images[target_id]['RepoTags']=['avtocena-regcloud:legacy']
 if case=='missing_labels':images[target_id]['Config']['Labels']={}
 if case=='extra_digest':images[target_id]['RepoDigests'].append('unrelated@sha256:'+'8'*64)
 if case=='pinned_image':images[target_id]['Config']['Labels']['org.opencontainers.image.revision']='a182cd21b21ecf612b63613d263e5bdd817ea4c0'
 if case=='bulk_remains':write(target['directory']/'generation'/'details.sqlite',b'not retired')
 if case=='missing_proof':(target['directory']/('ROLLED_BACK.json' if rollback else 'ACCEPTED.json')).unlink()
 if case=='never_reserved':
  intent['status']='aborted';intent['resolution']={'kind':'never_reserved','acceptedETag':accepted['etag'],
   'acceptedSha256':accepted['sha256'],'hostReceiptSha256':None};publication['intent']=obs(intent,'intent')
 if case=='unresolved':
  intent['status']='pending';intent['resolution']=None;publication['intent']=obs(intent,'intent')
 historical_refusals={'runtime','tree','diff','image','controller','pricing','retained','receipt','receipt_bytes',
  'receipt_files','nonce','rollback','rollback_release','rollback_manifest','rollback_raw','unexpected_accepted',
  'cleanup','protected_receipt','protected_generation','owner_run','owner_attempt','owner_revision','approved_parent'}
 if code127 and case in historical_refusals:
  if case in ('runtime','tree','diff','image','controller','pricing','retained','receipt','nonce'):
   plan=copy.deepcopy(target['plan'])
   fields={'runtime':'runtimeSha','tree':'runtimeTree','diff':'runtimeDiffSha256','image':'imageId',
    'controller':'controllerSha','pricing':'pricingRuntimeSha','retained':'retainedRuntime','nonce':'nonce'}
   if case=='receipt':
    plan['codeImageStorageProof']['imageReceiptSha256']='e'*64
    next(row for row in plan['files'] if row['name']=='image-receipt.json')['sha256']='e'*64
   else:
    key=fields[case];plan[key]='sha256:'+'e'*64 if case=='image' else 'e'*(64 if case=='diff' else 32 if case=='nonce' else 40)
   rewrite(target['directory']/'PLAN.json',m.json_bytes(plan))
  elif case in ('receipt_bytes','receipt_files'):
   changed=image_receipt_raw+b' ' if case=='receipt_bytes' else m.json_bytes({**image_receipt,'runtimeFiles':image_receipt['runtimeFiles'][:-1]})
   rewrite(target['directory']/'image-receipt.json',changed)
  elif case in ('rollback','rollback_release','rollback_manifest'):
   value=json.loads((target['directory']/'ROLLED_BACK.json').read_bytes())
   key={'rollback':'nonce','rollback_release':'release','rollback_manifest':'generationManifestSha256'}[case]
   value[key]='e'*(32 if key=='nonce' else 40 if key=='release' else 64)
   rewrite(target['directory']/'ROLLED_BACK.json',m.json_bytes(value))
  elif case=='rollback_raw':rewrite(target['directory']/'ROLLED_BACK.json',(target['directory']/'ROLLED_BACK.json').read_bytes()+b' ')
  elif case=='unexpected_accepted':write(target['directory']/'ACCEPTED.json',b'{}')
  elif case=='cleanup':
   value=json.loads((target['directory']/'FAILED_CODE_CLEANUP.json').read_bytes());value['planSha256']='e'*64
   rewrite(target['directory']/'FAILED_CODE_CLEANUP.json',m.json_bytes(value))
  elif case=='approved_parent':
   plan=copy.deepcopy(target['plan']);plan['controllerSha']='8539356dbc21f531a143b409c262c42b74cab799'
   rewrite(target['directory']/'PLAN.json',m.json_bytes(plan))
  elif case in ('owner_run','owner_attempt','owner_revision'):
   key={'owner_run':'runId','owner_attempt':'attempt','owner_revision':'revision'}[case]
   intent['owner'][key]='2' if key!='revision' else 'e'*40
   publication['intent']=obs(intent,'intent');original_publication=copy.deepcopy(publication)
  elif case=='protected_receipt':rewrite(b['directory']/'ACCEPTED.json',(b['directory']/'ACCEPTED.json').read_bytes()+b' ')
  elif case=='protected_generation':rewrite(b['directory']/'generation'/'GENERATION.json',(b['directory']/'generation'/'GENERATION.json').read_bytes()+b' ')
 params={'action':'prepare','publication':publication,'currentState':copy.deepcopy(publication),
  'policySource':policy_raw.decode(),'policySourceSha256':m.sha(policy_raw)}
 if case in ('wrong_id','bulk_remains','missing_proof','unresolved') or code127 and case in historical_refusals:
  refused(lambda:m.TerminalAppImageCleanup(params))
  assert not deletes
 else:
  cleanup=m.TerminalAppImageCleanup(params)
  try:
   prepared=cleanup.prepared()
   skips={'already_absent':('already_absent','already_absent'),'stopped_container':('protected','container_reference'),
    'shared_image':('protected','current_or_rollback'),'pinned_image':('protected','pinned_image'),
    'legacy_tag':('protected','ineligible_image'),'missing_labels':('protected','ineligible_image'),
    'extra_digest':('protected','ineligible_image'),'never_reserved':('not_applicable','no_terminal_image')}
   if case in skips:
    assert (prepared['status'],prepared['reason'])==skips[case],prepared
    assert prepared['completed'] and prepared['imagesRemoved']==0 and not deletes
   else:
    assert prepared['kind']=='china-terminal-app-image-prepared-v1',prepared
    assert prepared['imageId']==target_id and prepared['runtimeSha']==target['reference']['runtimeSha']
    assert prepared['witnessSha256']==m.canonical_sha(publication)
    remove={'action':'remove','publication':publication,'currentState':copy.deepcopy(publication)}
    if case=='authority_changed':
     remove['currentState']['accepted']['etag']='"new"'
     refused(lambda:cleanup.remove(remove),'authority_changed');assert not deletes
    elif case=='tag_drift':
     images[target_id]['RepoTags'].append('foreign:now')
     refused(lambda:cleanup.remove(remove),'app_image_changed');assert not deletes
    elif case=='new_container':
     identity='8'*64;containers[identity]=container(target['reference'],'9'*32,identity,3011,False)
     refused(lambda:cleanup.remove(remove),'container_changed');assert not deletes
    elif case=='proof_drift':
     file=target['directory']/'PLAN.json';file.chmod(0o600);file.write_bytes(file.read_bytes()+b' ')
     refused(lambda:cleanup.remove(remove),'proof_changed');assert not deletes
    elif code127 and case=='receipt_drift':
     file=target['directory']/'image-receipt.json';file.chmod(0o600);file.write_bytes(file.read_bytes()+b' ')
     refused(lambda:cleanup.remove(remove),'proof_changed');assert not deletes
    elif case in ('delete_lost','delete_unconfirmed'):
     refused(lambda:cleanup.remove(remove))
     pending_report=cleanup.pending();assert pending_report['completed'] is False and pending_report['uncertain'] is True
     assert pending_report['errorCode']=='delete_not_confirmed' and len(deletes)==1
     if case=='delete_lost':
      cleanup.close()
      retried=m.TerminalAppImageCleanup(params)
      try:
       result=retried.prepared()
       assert result['status']=='already_absent' and result['imagesRemoved']==0 and result['measuredFreeBytesChange']==0
       assert len(deletes)==1
      finally:retried.close()
    else:
     result=cleanup.remove(remove)
     assert result['completed'] and result['imagesRemoved']==1 and result['status']=='removed'
     assert result['diskFreeBytesBefore']==1000 and result['diskFreeBytesAfter']==1037
     assert result['measuredFreeBytesChange']==37 and len(deletes)==1
     assert target_id not in images
     refused(lambda:cleanup.remove(remove),'sequence')
  finally:cleanup.close()
 assert m.CONFIG.read_bytes()==original_ingress
 assert publication==original_publication or case in ('never_reserved','unresolved')
 for item in protected:
  assert (item['directory']/'PLAN.json').exists() and (item['directory']/'ACCEPTED.json').exists()
  assert (item['directory']/'generation'/'details.sqlite').exists()
 assert (target['directory']/'PLAN.json').exists() and (target['directory']/'generation'/'GENERATION.json').exists()
 if code127:
  assert m.JAPAN_DRIVE_EXACT_SOURCE_PROOF==active_japan_profile
  refused(lambda:m.validate_plan(target['plan']),'georgia_code_identity')
 print(json.dumps({'case':sys.argv[2],'passed':True,'deletes':len(deletes)}))
`;

const scenarios = ['already_absent','strict_deploy','success','runtime','tree','diff','image','controller','pricing','retained',
  'receipt','receipt_bytes','receipt_files','nonce','rollback','rollback_release','rollback_manifest','rollback_raw','unexpected_accepted',
  'cleanup','protected_receipt','protected_generation','owner_run','owner_attempt','owner_revision','approved_parent',
  'stopped_container','authority_changed','proof_drift','receipt_drift','new_container','bulk_remains','missing_proof',
  'delete_lost','delete_unconfirmed'];
for (const scenario of scenarios) {
  test('terminal Japan CODE127 history: ' + scenario, {timeout: 30000}, () => {
    const result = spawnSync('python3', ['-I', '-B', '-c', harness, hostFile, scenario],
      {input: JSON.stringify(fixture), encoding: 'utf8', timeout: 25000});
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const report = JSON.parse(result.stdout);
    assert.equal(report.passed, true);
    assert.equal(report.deletes, ['success','delete_lost','delete_unconfirmed'].includes(scenario) ? 1 : 0,
      'only the exact candidate image can receive a non-force DELETE');
  });
}
